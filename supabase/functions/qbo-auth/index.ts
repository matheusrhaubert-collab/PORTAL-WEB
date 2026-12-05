// Edge Function: qbo-auth — conectar / desconectar o QuickBooks Online da fábrica.
//
// Matt, 21/11/2026: "vamos fazer 1 e 2 então" (invoice + link de pagamento do
// QuickBooks saindo do portal, e baixa automática do pagamento).
//
// Esta função é também o REDIRECT URI do app na Intuit:
//   https://<projeto>.supabase.co/functions/v1/qbo-auth
// Por isso é publicada SEM verificação de JWT (supabase/config.toml): o
// retorno da Intuit chega sem login. As ações (POST) conferem admin aqui dentro.
//
//   POST { action: "start" }        admin → { url } (tela de autorização da Intuit)
//   GET  ?code=…&realmId=…&state=…  retorno da Intuit → grava tokens → volta pro portal
//   POST { action: "status" }       admin → { connected, environment, company_name, … }
//   POST { action: "disconnect" }   admin → revoga e apaga os tokens
//
// O `state` é assinado (HMAC com o client secret) e vale 15 minutos — ninguém
// de fora consegue amarrar outra empresa do QuickBooks ao portal.
// Publicar: dois cliques em publicar-funcao-quickbooks.bat

import {
  AUTH_URL, CLIENT_ID, CLIENT_SECRET, QBO_ENV, REDIRECT_URI, REVOKE_URL, SERVICE, SUPABASE_URL,
  callerAdmin, corsHeaders, dbUpsertConnection, getConnection, hmacSha256, json, qbo, sameString, toHex, tokenRequest, tokenRow,
} from "../_shared/qbo.ts";

const PORTAL_URL = Deno.env.get("QBO_PORTAL_URL") || "https://portal.legnocabinets.com/portal.html";
const SCOPE = "com.intuit.quickbooks.accounting";

function volta(params: Record<string, string>) {
  const u = new URL(PORTAL_URL);
  Object.keys(params).forEach((k) => u.searchParams.set(k, params[k]));
  return new Response(null, { status: 302, headers: { Location: u.toString() } });
}
async function assina(base: string) { return toHex(await hmacSha256(CLIENT_SECRET, base)); }

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if (!SUPABASE_URL || !SERVICE) return json(500, { error: "Configuração do projeto incompleta." });
    if (!CLIENT_ID || !CLIENT_SECRET) {
      if (req.method === "GET") return volta({ qbo: "error", msg: "QBO_CLIENT_ID / QBO_CLIENT_SECRET não configurados" });
      return json(500, { error: "QBO_CLIENT_ID / QBO_CLIENT_SECRET não configurados nos secrets.", code: "no_keys" });
    }

    // ---------- retorno da Intuit ----------
    if (req.method === "GET") {
      const q = new URL(req.url).searchParams;
      if (q.get("error")) return volta({ qbo: "error", msg: q.get("error_description") || q.get("error") || "erro" });
      const code = q.get("code") || "", realm = q.get("realmId") || "", state = q.get("state") || "";
      const [ts, uid, sig] = state.split(".");
      if (!code || !realm || !ts || !uid || !sig) return volta({ qbo: "error", msg: "retorno incompleto" });
      if (!sameString(sig, await assina(`${ts}.${uid}`)) || Date.now() - Number(ts) > 15 * 60 * 1000) {
        return volta({ qbo: "error", msg: "pedido de conexão expirado — tente de novo" });
      }
      const tok = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: REDIRECT_URI });
      const conn: any = { realm_id: realm, ...tokenRow(tok) };
      await dbUpsertConnection({
        ...conn, environment: QBO_ENV, connected_by: uid, connected_at: new Date().toISOString(),
        company_name: null, item_id: null, last_error: null,
      });
      try {
        const info = await qbo(conn, "GET", `companyinfo/${realm}`);
        const nome = info && info.CompanyInfo && info.CompanyInfo.CompanyName;
        if (nome) await dbUpsertConnection({ company_name: String(nome) });
      } catch (_e) { /* o nome é só enfeite */ }
      return volta({ qbo: "connected" });
    }

    // ---------- ações do portal (admin) ----------
    const quem = await callerAdmin(req);
    if (!quem.ok || !quem.userId) return json(403, { error: "Só o administrador." });
    const body = await req.json().catch(() => ({}));
    const action = body && body.action;

    if (action === "start") {
      const base = `${Date.now()}.${quem.userId}`;
      const u = new URL(AUTH_URL);
      u.searchParams.set("client_id", CLIENT_ID);
      u.searchParams.set("response_type", "code");
      u.searchParams.set("scope", SCOPE);
      u.searchParams.set("redirect_uri", REDIRECT_URI);
      u.searchParams.set("state", `${base}.${await assina(base)}`);
      return json(200, { url: u.toString(), environment: QBO_ENV, redirect_uri: REDIRECT_URI });
    }
    if (action === "status") {
      const c = await getConnection();
      return json(200, {
        connected: !!(c && c.refresh_token && c.realm_id), environment: QBO_ENV,
        company_name: c ? c.company_name : null, connected_at: c ? c.connected_at : null, last_error: c ? c.last_error : null,
      });
    }
    if (action === "disconnect") {
      const c = await getConnection();
      if (c && c.refresh_token) {
        try {
          await fetch(REVOKE_URL, {
            method: "POST",
            headers: { Authorization: "Basic " + btoa(`${CLIENT_ID}:${CLIENT_SECRET}`), Accept: "application/json", "Content-Type": "application/json" },
            body: JSON.stringify({ token: c.refresh_token }),
          });
        } catch (_e) { /* apaga do nosso lado de qualquer jeito */ }
      }
      await dbUpsertConnection({ access_token: null, refresh_token: null, access_expires_at: null, refresh_expires_at: null, realm_id: null, company_name: null, item_id: null });
      return json(200, { ok: true });
    }
    return json(400, { error: "action inválida." });
  } catch (e) {
    const msg = (e as Error).message || String(e);
    if (req.method === "GET") return volta({ qbo: "error", msg: msg.slice(0, 180) });
    return json(500, { error: msg });
  }
});
