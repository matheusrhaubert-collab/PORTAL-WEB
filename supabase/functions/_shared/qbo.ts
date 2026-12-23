// QuickBooks Online — peças comuns das funções qbo-auth, qbo-invoice e
// qbo-webhook (21/11/2026, migration 318).
//
// Secrets (Supabase > Project Settings > Edge Functions > Secrets):
//   QBO_CLIENT_ID, QBO_CLIENT_SECRET   chaves do app em developer.intuit.com
//   QBO_ENVIRONMENT                    "sandbox" (padrão) ou "production"
//   QBO_WEBHOOK_VERIFIER               Verifier Token da tela Webhooks do app
//   QBO_PORTAL_URL                     (opcional) pra onde voltar depois de conectar
//
// A conexão (realm + tokens) mora em public.qbo_connection (linha única, sem
// acesso pelo navegador — só service_role). O refresh token do QuickBooks
// GIRA: cada renovação devolve um novo, que é gravado na hora.

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
export function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

export const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
export const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
export const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
export const CLIENT_ID = Deno.env.get("QBO_CLIENT_ID") || "";
export const CLIENT_SECRET = Deno.env.get("QBO_CLIENT_SECRET") || "";
export const QBO_ENV = (Deno.env.get("QBO_ENVIRONMENT") || "sandbox").toLowerCase() === "production" ? "production" : "sandbox";
export const API_BASE = QBO_ENV === "production" ? "https://quickbooks.api.intuit.com" : "https://sandbox-quickbooks.api.intuit.com";
export const TOKEN_URL = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
export const AUTH_URL = "https://appcenter.intuit.com/connect/oauth2";
export const REVOKE_URL = "https://developer.api.intuit.com/v2/oauth2/tokens/revoke";
export const MINOR = "75";
export const REDIRECT_URI = `${SUPABASE_URL}/functions/v1/qbo-auth`;

const svcHeaders = () => ({ apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" });

// ---------- banco (service role) ----------
export async function dbGet(path: string): Promise<any[]> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: svcHeaders() });
  if (!r.ok) throw new Error(`banco: ${r.status} ${await r.text()}`);
  return await r.json();
}
export async function dbRpc(name: string, body: unknown): Promise<any> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, { method: "POST", headers: svcHeaders(), body: JSON.stringify(body || {}) });
  if (!r.ok) throw new Error(`banco (${name}): ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
// 03/12: escrever em tabela (bank_deposits, account_payers) — só service role
export async function dbInsert(table: string, row: Record<string, unknown>, upsertOn?: string): Promise<any[]> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}${upsertOn ? `?on_conflict=${upsertOn}` : ""}`, {
    method: "POST",
    headers: { ...svcHeaders(), Prefer: (upsertOn ? "resolution=ignore-duplicates," : "") + "return=representation" },
    body: JSON.stringify(row),
  });
  if (!r.ok) throw new Error(`banco (${table}): ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : [];
}
export async function dbPatch(path: string, row: Record<string, unknown>): Promise<void> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method: "PATCH", headers: { ...svcHeaders(), Prefer: "return=minimal" }, body: JSON.stringify(row) });
  if (!r.ok) throw new Error(`banco (${path}): ${r.status} ${await r.text()}`);
}
export async function dbUpsertConnection(row: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/qbo_connection?on_conflict=id`, {
    method: "POST",
    headers: { ...svcHeaders(), Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ id: 1, ...row, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(`banco (qbo_connection): ${r.status} ${await r.text()}`);
}
export async function getConnection(): Promise<any | null> {
  const rows = await dbGet("qbo_connection?id=eq.1&select=*");
  return rows[0] || null;
}

// ---------- quem chamou ----------
export async function callerAdmin(req: Request): Promise<{ ok: boolean; userId: string | null }> {
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return { ok: false, userId: null };
  const u = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${jwt}` } });
  if (!u.ok) return { ok: false, userId: null };
  const user = await u.json();
  const a = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_admin`, {
    method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" }, body: "{}",
  });
  const isAdmin = a.ok ? await a.json() : false;
  return { ok: isAdmin === true, userId: user && user.id ? String(user.id) : null };
}

// ---------- HMAC ----------
export async function hmacSha256(key: string, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data)));
}
export function toHex(b: Uint8Array): string { return Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join(""); }
export function toB64(b: Uint8Array): string { let s = ""; b.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); }
export function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ---------- tokens ----------
function basicAuth() { return "Basic " + btoa(`${CLIENT_ID}:${CLIENT_SECRET}`); }
export async function tokenRequest(params: Record<string, string>): Promise<any> {
  const r = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Authorization: basicAuth(), Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`QuickBooks (token): ${r.status} ${t.slice(0, 300)}`);
  return JSON.parse(t);
}
export function tokenRow(tok: any): Record<string, unknown> {
  const agora = Date.now();
  return {
    access_token: tok.access_token,
    access_expires_at: new Date(agora + (Number(tok.expires_in) || 3600) * 1000).toISOString(),
    refresh_token: tok.refresh_token,
    refresh_expires_at: tok.x_refresh_token_expires_in ? new Date(agora + Number(tok.x_refresh_token_expires_in) * 1000).toISOString() : null,
  };
}
async function freshToken(conn: any, force = false): Promise<string> {
  const vence = conn.access_expires_at ? new Date(conn.access_expires_at).getTime() : 0;
  if (!force && conn.access_token && vence - Date.now() > 120000) return conn.access_token;
  if (!conn.refresh_token) throw new Error("QuickBooks não está conectado.");
  const tok = await tokenRequest({ grant_type: "refresh_token", refresh_token: conn.refresh_token });
  const row = tokenRow(tok);
  await dbUpsertConnection({ ...row, last_error: null });
  Object.assign(conn, row);
  return String(row.access_token);
}

// ---------- API do QuickBooks ----------
export class QboError extends Error {
  status: number; detalhe: string;
  constructor(msg: string, status: number, detalhe: string) { super(msg); this.status = status; this.detalhe = detalhe; }
}
export async function qbo(conn: any, method: string, path: string, body?: unknown): Promise<any> {
  if (!conn || !conn.realm_id) throw new Error("QuickBooks não está conectado.");
  const url = `${API_BASE}/v3/company/${conn.realm_id}/${path}${path.includes("?") ? "&" : "?"}minorversion=${MINOR}`;
  const faz = async (token: string) => fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let r = await faz(await freshToken(conn));
  if (r.status === 401) r = await faz(await freshToken(conn, true));
  const t = await r.text();
  if (!r.ok) {
    let msg = t.slice(0, 400);
    try {
      const f = JSON.parse(t); const e = f && f.Fault && f.Fault.Error && f.Fault.Error[0];
      if (e) msg = [e.Message, e.Detail].filter(Boolean).join(" — ");
    } catch (_e) { /* texto cru */ }
    // intuit_tid (recomendado pela Intuit): id da chamada pro suporte deles achar o erro; vai na mensagem e no log
    const tid = r.headers.get("intuit_tid") || "";
    if (tid) { msg += ` (intuit_tid ${tid})`; console.error(`QBO ${method} ${path.split("?")[0]} ${r.status} intuit_tid=${tid}`); }
    throw new QboError(`QuickBooks: ${msg}`, r.status, t.slice(0, 1200));
  }
  return t ? JSON.parse(t) : null;
}
export async function qboQuery(conn: any, sql: string): Promise<any> {
  const r = await qbo(conn, "GET", `query?query=${encodeURIComponent(sql)}`);
  return (r && r.QueryResponse) || {};
}
// texto dentro de aspas simples numa consulta do QuickBooks
export function qboStr(s: string): string { return String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'"); }

// ---------- 03/12: pagamentos completos (migration 373) ----------
export const r2q = (v: number) => Math.round((Number(v) || 0) * 100) / 100;
// chamada da rotina (pg_cron / agente) com a chave de serviço
export function callerService(req: Request): boolean {
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  return !!SERVICE && jwt === SERVICE;
}
export async function qboInvoice(conn: any, id: string): Promise<any | null> {
  const r = await qbo(conn, "GET", `invoice/${id}?include=invoiceLink`);
  return r && r.Invoice ? r.Invoice : null;
}
// Anula (Void) — a invoice fica no QuickBooks com o número, valor zero, marcada como anulada.
export async function qboVoidInvoice(conn: any, id: string): Promise<void> {
  const inv = await qboInvoice(conn, id);
  if (!inv) return;
  await qbo(conn, "POST", "invoice?operation=void", { Id: String(inv.Id), SyncToken: String(inv.SyncToken) });
}
// Manda a invoice por e-mail pelo próprio QuickBooks (lembrete). Usa o BillEmail da invoice.
export async function qboSendInvoice(conn: any, id: string): Promise<void> {
  await qbo(conn, "POST", `invoice/${id}/send`);
}
// Registra UM pagamento aplicado em uma ou mais invoices (como o "Receive payment" marcando várias).
// itens = [{ invoiceId, amount }]. Devolve o Id do Payment.
export async function qboReceivePayment(conn: any, customerId: string, itens: { invoiceId: string; amount: number }[], opts: { date?: string; ref?: string; note?: string } = {}): Promise<string> {
  const total = r2q(itens.reduce((t, i) => t + i.amount, 0));
  const body: any = {
    CustomerRef: { value: customerId },
    TotalAmt: total,
    Line: itens.filter((i) => i.amount > 0).map((i) => ({ Amount: r2q(i.amount), LinkedTxn: [{ TxnId: String(i.invoiceId), TxnType: "Invoice" }] })),
  };
  if (opts.date) body.TxnDate = opts.date;
  if (opts.ref) body.PaymentRefNum = String(opts.ref).slice(0, 21);
  if (opts.note) body.PrivateNote = String(opts.note).slice(0, 3900);
  const r = await qbo(conn, "POST", "payment", body);
  return String(r && r.Payment && r.Payment.Id);
}
// TAX DO QUICKBOOKS NO PEDIDO (10/12): invoice 868 com tax $0 no QuickBooks aparecia no portal com o
// tax ESTIMADO (7%) e a diferença virava "Pago $463,27". Toda conferência grava em cada pedido da
// invoice (invoice única, não 50/50) o tax do QuickBooks repartido pelo valor e o total = valor + tax.
// 23/12 (428, ESPELHO): o total também é o do QuickBooks (TotalAmt), repartido pelo valor de cada pedido.
const r2s = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
async function acertaTaxDaInvoice(inv: any): Promise<void> {
  try {
    const peds = await dbGet(`orders?qbo_invoice_id=eq.${encodeURIComponent(String(inv.Id))}&qbo_balance_invoice_id=is.null&select=id,price_net_total,sale_net_total,pay_plan,pay_discount_amount,amount_paid,tax_amount,invoice_total&order=id`);
    if (!peds.length) return;
    const tax = r2s(Number(inv.TxnTaxDetail && inv.TxnTaxDetail.TotalTax) || 0);
    const bases = peds.map((o: any) => r2s((Number(o.sale_net_total ?? o.price_net_total) || 0) - (Number(o.pay_discount_amount) || 0)));
    const soma = bases.reduce((t: number, b: number) => t + b, 0);
    const total = r2s(Number(inv.TotalAmt) || 0);
    let resto = tax, restoT = total;
    for (let i = 0; i < peds.length; i++) {
      const t = i === peds.length - 1 ? r2s(resto) : (soma > 0 ? r2s(tax * bases[i] / soma) : 0);
      resto = r2s(resto - t);
      const tot = i === peds.length - 1 ? r2s(restoT) : (soma > 0 ? r2s(total * bases[i] / soma) : 0);
      restoT = r2s(restoT - tot);
      if (peds[i].tax_amount != null && Number(peds[i].tax_amount) === t && Number(peds[i].invoice_total) === tot) continue;
      await dbRpc("qbo_set_order_tax", { p_order: peds[i].id, p_tax: t, p_total: tot });
    }
  } catch (e) { console.error("[qbo] tax da invoice", inv && inv.Id, (e as Error).message); }
}
// Relê as invoices e dá baixa no portal (mesma RPC do webhook).
export async function syncInvoices(conn: any, ids: string[], tolera = false): Promise<any[]> {
  const out: any[] = [];
  for (const id of Array.from(new Set(ids.filter(Boolean)))) {
    let inv: any = null;
    // na rotina, uma invoice com problema (apagada no QuickBooks) não pode parar as outras
    try { inv = await qboInvoice(conn, id); } catch (e) { if (!tolera) throw e; console.error("[qbo] invoice", id, (e as Error).message); }
    if (!inv) continue;
    if (!(Number(inv.TotalAmt) > 0)) { console.error("[qbo] invoice", id, "anulada/zerada no QuickBooks: não mexe no pedido"); continue; }
    await acertaTaxDaInvoice(inv);   // total e tax primeiro: o pago é total − saldo
    await dbRpc("qbo_apply_payment", { p_invoice_id: String(inv.Id), p_balance: Number(inv.Balance) || 0 });
    out.push({ invoice_id: String(inv.Id), doc_number: inv.DocNumber || null, balance: Number(inv.Balance) || 0, total: Number(inv.TotalAmt) || 0 });
  }
  return out;
}
