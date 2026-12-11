// Edge Function: qbo-webhook — o QuickBooks avisa quando uma invoice ou um
// pagamento muda; aqui a gente relê o saldo da invoice e dá BAIXA no pedido
// (nível 2: "baixa do pagamento no sistema").
//
// Endereço pra cadastrar no app da Intuit (Webhooks):
//   https://<projeto>.supabase.co/functions/v1/qbo-webhook
// Marcar as entidades Invoice e Payment. Secret: QBO_WEBHOOK_VERIFIER (o
// Verifier Token que aparece na mesma tela — um pra Development, outro pra
// Production). Publicada SEM verificação de JWT (a Intuit não manda login);
// a prova de que veio da Intuit é a assinatura: header `intuit-signature` =
// base64(HMAC-SHA256(corpo cru, verifier token)).
//
// Formato: a Intuit está trocando o formato antigo ({ eventNotifications })
// pelo CloudEvents (lista de eventos, type "qbo.invoice.updated.v1"). Aceita
// os dois. O aviso é "magro" (só id) — o saldo vem de uma leitura da invoice.
//
// Só mexe em pedido que já tem qbo_invoice_id (criado pelo portal). Pedido
// pago = paid_at preenchido; LIBERAR A PRODUÇÃO continua sendo da fábrica.
// Responde 200 na hora e trabalha depois (a Intuit espera poucos segundos).

import { dbGet, dbRpc, getConnection, hmacSha256, qbo, sameString, syncInvoices, toB64 } from "../_shared/qbo.ts";

const VERIFIER = Deno.env.get("QBO_WEBHOOK_VERIFIER") || "";

type Evento = { entidade: string; id: string; realm: string; operacao: string };

function leEventos(payload: any): Evento[] {
  const out: Evento[] = [];
  if (Array.isArray(payload)) {                       // CloudEvents
    for (const ev of payload) {
      const tipo = String((ev && ev.type) || "");     // qbo.invoice.updated.v1
      const partes = tipo.split(".");
      const id = ev && (ev.intuitentityid ?? ev.intuitEntityId ?? (ev.data && (ev.data.id ?? ev.data.Id)));
      const realm = ev && (ev.intuitaccountid ?? ev.intuitAccountId ?? ev.realmid ?? ev.realmId);
      if (partes.length >= 3 && id != null) out.push({ entidade: partes[1].toLowerCase(), id: String(id), realm: String(realm || ""), operacao: partes[2].toLowerCase() });
    }
  } else if (payload && Array.isArray(payload.eventNotifications)) {   // formato antigo
    for (const n of payload.eventNotifications) {
      const ents = (n && n.dataChangeEvent && n.dataChangeEvent.entities) || [];
      for (const e of ents) {
        if (e && e.id != null) out.push({ entidade: String(e.name || "").toLowerCase(), id: String(e.id), realm: String((n && n.realmId) || ""), operacao: String(e.operation || "").toLowerCase() });
      }
    }
  }
  return out;
}

async function processa(eventos: Evento[]) {
  const conn = await getConnection();
  if (!conn || !conn.realm_id || !conn.refresh_token) return;
  const meus = eventos.filter((e) => !e.realm || e.realm === String(conn.realm_id));
  const invoices = new Set<string>();
  for (const e of meus) {
    if (e.operacao.startsWith("delete")) continue;
    if (e.entidade === "invoice") invoices.add(e.id);
    else if (e.entidade === "payment") {
      try {
        const p = await qbo(conn, "GET", `payment/${e.id}`);
        const linhas = (p && p.Payment && p.Payment.Line) || [];
        for (const l of linhas) for (const t of (l.LinkedTxn || [])) if (t && t.TxnType === "Invoice" && t.TxnId != null) invoices.add(String(t.TxnId));
      } catch (err) { console.error("[qbo-webhook] payment", e.id, (err as Error).message); }
    }
  }
  if (!invoices.size) return;
  // só as invoices que o portal criou
  const lista = Array.from(invoices).filter((x) => /^[0-9]+$/.test(x));
  if (!lista.length) return;
  // 03/12 (373): também a invoice do SALDO do 50/50
  const nossos = await dbGet(`orders?or=(qbo_invoice_id.in.(${lista.join(",")}),qbo_balance_invoice_id.in.(${lista.join(",")}))&select=qbo_invoice_id,qbo_balance_invoice_id`);
  const conhecidas = new Set<string>();
  nossos.forEach((o: any) => { if (o.qbo_invoice_id) conhecidas.add(String(o.qbo_invoice_id)); if (o.qbo_balance_invoice_id) conhecidas.add(String(o.qbo_balance_invoice_id)); });
  for (const id of lista) {
    if (!conhecidas.has(id)) continue;
    try {
      const r = await qbo(conn, "GET", `invoice/${id}`);
      const inv = r && r.Invoice;
      if (inv) await dbRpc("qbo_apply_payment", { p_invoice_id: id, p_balance: Number(inv.Balance) || 0 });
    } catch (err) { console.error("[qbo-webhook] invoice", id, (err as Error).message); }
  }
}

// CONFERÊNCIA AUTOMÁTICA (10/12, migration 401): o banco (pg_cron) chama aqui a
// cada 10 minutos com o header x-legno-cron = chave de public.qbo_cron_key.
// Relê no QuickBooks o saldo de toda invoice do portal ainda não paga — MENOS pedido com
// pagamento lançado à mão (Matt, 10/12: "quando eu lanço manual não olhe o QuickBooks") — e dá baixa
// (qbo_apply_payment) — o gatilho da 379 marca 50% pago e libera a produção.
// Não depende do aviso da Intuit nem de alguém estar com a Central aberta.
async function conferencia(): Promise<{ invoices: number; updated: number }> {
  const conn = await getConnection();
  if (!conn || !conn.realm_id || !conn.refresh_token) throw new Error("QuickBooks não conectado");
  const abertos = await dbGet("orders?qbo_paid_at=is.null&paid_at=is.null&and=(or(amount_paid.is.null,amount_paid.lte.0),or(qbo_invoice_id.not.is.null,qbo_balance_invoice_id.not.is.null))&select=qbo_invoice_id,qbo_balance_invoice_id,qbo_balance,pay_deposit_at&limit=500");
  const ids = new Set<string>();
  abertos.forEach((o: any) => {
    // entrada do 50/50 já paga: só falta a invoice do saldo
    if (o.qbo_invoice_id && !(o.qbo_balance_invoice_id && o.pay_deposit_at)) ids.add(String(o.qbo_invoice_id));
    if (o.qbo_balance_invoice_id) ids.add(String(o.qbo_balance_invoice_id));
  });
  const lista = Array.from(ids).filter((x) => /^[0-9]+$/.test(x));
  const antes = new Map<string, number>();
  abertos.forEach((o: any) => { if (o.qbo_invoice_id) antes.set(String(o.qbo_invoice_id), Number(o.qbo_balance)); });
  const feitos = await syncInvoices(conn, lista);
  const mudou = feitos.filter((f: any) => !antes.has(f.invoice_id) || antes.get(f.invoice_id) !== Number(f.balance)).length;
  return { invoices: lista.length, updated: mudou };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("ok", { status: 200 });
  const chaveCron = req.headers.get("x-legno-cron");
  if (chaveCron) {
    try {
      const k = await dbGet("qbo_cron_key?id=eq.1&select=key");
      if (!k.length || !sameString(chaveCron, String(k[0].key))) return new Response("bad key", { status: 401 });
    } catch (e) { return new Response("key check failed", { status: 500 }); }
    try {
      const r = await conferencia();
      await dbRpc("qbo_cron_log", { p_invoices: r.invoices, p_updated: r.updated, p_error: null }).catch(() => null);
      return new Response(JSON.stringify(r), { status: 200, headers: { "content-type": "application/json" } });
    } catch (e) {
      const msg = (e as Error).message || String(e);
      console.error("[qbo-webhook] conferência", msg);
      await dbRpc("qbo_cron_log", { p_invoices: null, p_updated: null, p_error: msg.slice(0, 500) }).catch(() => null);
      return new Response("erro: " + msg, { status: 500 });
    }
  }
  const corpo = await req.text();
  if (!VERIFIER) { console.error("[qbo-webhook] QBO_WEBHOOK_VERIFIER não configurado"); return new Response("no verifier", { status: 500 }); }
  const assinatura = req.headers.get("intuit-signature") || "";
  const esperado = toB64(await hmacSha256(VERIFIER, corpo));
  if (!assinatura || !sameString(assinatura, esperado)) return new Response("bad signature", { status: 401 });

  let eventos: Evento[] = [];
  try { eventos = leEventos(JSON.parse(corpo)); } catch (_e) { return new Response("ok", { status: 200 }); }
  const trabalho = processa(eventos).catch((e) => console.error("[qbo-webhook]", (e as Error).message));
  // responde já; termina o trabalho em segundo plano quando o ambiente deixa
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt && typeof rt.waitUntil === "function") rt.waitUntil(trabalho); else await trabalho;
  return new Response("ok", { status: 200 });
});
