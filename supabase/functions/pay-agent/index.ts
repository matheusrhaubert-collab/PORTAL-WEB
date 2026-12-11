// Edge Function: pay-agent — o AGENTE DE PAGAMENTOS (03/12/2026, migration 373).
//
// Lê os avisos de depósito do banco (Zelle/wire — hoje o e-mail "We deposited your payment" da Regions),
// descobre de quem é (pagadores conhecidos da loja / razão social), acha a(s) invoice(s) do QuickBooks em
// aberto que batem com o valor e dá baixa — registra o pagamento NO QuickBooks; o portal recebe a baixa
// pela mesma RPC do webhook. Dúvida = não mexe: deixa "sugerido" pra fábrica escolher.
//
//   POST { action:"ingest", text, subject?, email_id?, received_at? }  admin/rotina → processa um aviso
//   POST { action:"resolve", deposit_id, order_ids, learn? }          admin → a fábrica escolhe os pedidos
//   POST { action:"ignore", deposit_id, note? }                       admin → não é pagamento de pedido
//   POST { action:"daily" }                                           rotina → lembretes 7/20 e Void aos 30
//   POST { action:"settings", test_mode?, auto_void? }                admin → liga/desliga
//
// MODO TESTE (pay_agent_settings.test_mode, padrão LIGADO): nunca dá baixa sozinho — tudo vira "sugerido".
// Gmail: a leitura automática da caixa entra depois (ingest recebe o texto; a rotina do Gmail chama ingest).

import {
  SUPABASE_URL, SERVICE, callerAdmin, callerService, corsHeaders, dbGet, dbInsert, dbPatch, getConnection, json,
  qboInvoice, qboReceivePayment, r2q, syncInvoices,
} from "../_shared/qbo.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUFIXOS = /\b(LLC|L L C|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LTD|THE|GROUP)\b/g;
export function chaveNome(s: string): string {
  return String(s || "").toUpperCase().replace(SUFIXOS, " ").replace(/[^A-Z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

// ---------- leitura do aviso ----------
export type Aviso = { amount: number; payer: string; confirmation: string | null; source: "zelle" | "wire" | "other" };
export function leAviso(texto: string, assunto = ""): Aviso | null {
  const t = String(texto || "").replace(/\s+/g, " ");
  // Regions / Zelle: "We have successfully deposited the $1,150.00 payment from OLIVER ... LLC (confirmation number 6718849837)"
  let m = t.match(/deposited the \$([\d,]+\.\d{2}) payment from (.+?) \(confirmation number ([A-Za-z0-9]+)\)/i);
  if (m) return { amount: Number(m[1].replace(/,/g, "")), payer: m[2].trim(), confirmation: m[3], source: /wire/i.test(assunto) ? "wire" : "zelle" }; // aviso da Regions = Zelle (o logo é imagem)
  // genérico: "You received $X from NAME" (Zelle de outros bancos)
  m = t.match(/received \$([\d,]+\.\d{2}) from ([A-Z0-9][^.,(\n]{2,80})/i);
  if (m) {
    const c = t.match(/confirmation (?:number|code|#)[:\s]*([A-Za-z0-9]+)/i);
    return { amount: Number(m[1].replace(/,/g, "")), payer: m[2].trim(), confirmation: c ? c[1] : null, source: /wire/i.test(t + assunto) ? "wire" : "zelle" };
  }
  return null;
}
async function leAvisoComIA(texto: string, assunto: string): Promise<Aviso | null> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return null;
  const prompt = `Extract the bank deposit from this bank notification e-mail. Answer ONLY JSON: {"amount": number, "payer": "name of who sent the money", "confirmation": "bank confirmation/reference number or null", "kind": "zelle"|"wire"|"other"}. If it is NOT a notice of money received, answer {"amount": 0}.\n\nSUBJECT: ${assunto}\n\n${String(texto).slice(0, 6000)}`;
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0 } }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const txt = j?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const o = JSON.parse(txt);
    if (!(Number(o.amount) > 0) || !o.payer) return null;
    return { amount: r2q(Number(o.amount)), payer: String(o.payer).trim(), confirmation: o.confirmation ? String(o.confirmation) : null, source: o.kind === "wire" ? "wire" : o.kind === "zelle" ? "zelle" : "other" };
  } catch (_e) { return null; }
}

// ---------- invoices em aberto ----------
type Unidade = { invoiceId: string; account: string; open: number; orders: string[]; papel: "full" | "deposit" | "balance" };
async function unidadesAbertas(): Promise<Unidade[]> {
  const rows = await dbGet("orders?or=(qbo_invoice_id.not.is.null,qbo_balance_invoice_id.not.is.null)&paid_at=is.null&qbo_paid_at=is.null&select=id,account_id,qbo_invoice_id,qbo_balance,qbo_balance_invoice_id,qbo_balance_due,pay_deposit_at,pay_plan,invoice_total&limit=2000");
  // 11/12: 50/50 numa invoice só — enquanto a entrada não foi paga, o valor esperado é o que falta pra 50%
  const tot50 = new Map<string, number>();
  for (const o of rows) if (o.qbo_invoice_id && !o.qbo_balance_invoice_id && o.pay_plan === "split" && !o.pay_deposit_at)
    tot50.set(String(o.qbo_invoice_id), r2q((tot50.get(String(o.qbo_invoice_id)) || 0) + (Number(o.invoice_total) || 0)));
  const mapa = new Map<string, Unidade>();
  for (const o of rows) {
    if (o.qbo_invoice_id && !(o.qbo_balance_invoice_id && o.pay_deposit_at) && Number(o.qbo_balance) > 0) {
      const k = String(o.qbo_invoice_id);
      const t50 = !o.qbo_balance_invoice_id ? tot50.get(k) : undefined;
      const dep50 = t50 ? r2q(Number(o.qbo_balance) - (t50 - r2q(t50 / 2))) : 0;
      const u = mapa.get(k) || (dep50 > 0
        ? { invoiceId: k, account: o.account_id, open: dep50, orders: [], papel: "deposit" as const }
        : { invoiceId: k, account: o.account_id, open: r2q(Number(o.qbo_balance)), orders: [], papel: o.qbo_balance_invoice_id ? "deposit" as const : "full" as const });
      u.orders.push(o.id); mapa.set(k, u);
    }
    if (o.qbo_balance_invoice_id && Number(o.qbo_balance_due) > 0) {
      const k = String(o.qbo_balance_invoice_id);
      const u = mapa.get(k) || { invoiceId: k, account: o.account_id, open: r2q(Number(o.qbo_balance_due)), orders: [], papel: "balance" };
      u.orders.push(o.id); mapa.set(k, u);
    }
  }
  return Array.from(mapa.values());
}

// lojas que esse pagador pode ser: pagadores conhecidos + razão social / nome fantasia
async function lojasDoPagador(payer: string): Promise<string[]> {
  const k = chaveNome(payer);
  if (!k) return [];
  const conhecidos = await dbGet(`account_payers?payer_key=eq.${encodeURIComponent(k)}&select=account_id`);
  const set = new Set<string>(conhecidos.map((x: any) => x.account_id));
  if (!set.size) {
    const accs = await dbGet("accounts?status=neq.rejected&select=id,legal_name,trade_name&limit=5000");
    for (const a of accs) {
      const ks = [chaveNome(a.legal_name || ""), chaveNome(a.trade_name || "")].filter((x) => x.length >= 4);
      if (ks.some((x) => x === k)) set.add(a.id);
    }
  }
  return Array.from(set);
}

// combinações de invoices da mesma loja que somam exatamente o valor (até 12 invoices)
export function combinacoes(us: { open: number }[], valor: number, max = 12): number[][] {
  const n = Math.min(us.length, max); const out: number[][] = [];
  const alvo = Math.round(valor * 100);
  for (let mask = 1; mask < (1 << n); mask++) {
    let s = 0; const idx: number[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) { s += Math.round(us[i].open * 100); idx.push(i); }
    if (s === alvo) { out.push(idx); if (out.length > 3) break; }
  }
  return out;
}

async function decide(aviso: Aviso) {
  const todas = await unidadesAbertas();
  const lojas = await lojasDoPagador(aviso.payer);
  const daLoja = lojas.length === 1 ? todas.filter((u) => u.account === lojas[0]) : [];
  const candidatos = (lojas.length ? todas.filter((u) => lojas.includes(u.account)) : todas.filter((u) => Math.abs(u.open - aviso.amount) < 0.005)).slice(0, 20);
  if (lojas.length === 1 && daLoja.length) {
    const combos = combinacoes(daLoja, aviso.amount);
    if (combos.length === 1) return { tipo: "certo" as const, account: lojas[0], unidades: combos[0].map((i) => daLoja[i]), candidatos, motivo: "Valor e pagador conferem." };
    if (combos.length > 1) return { tipo: "duvida" as const, account: lojas[0], unidades: [], candidatos, motivo: "Mais de uma combinação de invoices dá esse valor." };
    return { tipo: "duvida" as const, account: lojas[0], unidades: [], candidatos, motivo: "Pagador conhecido, mas o valor não bate com as invoices em aberto (pagamento parcial?)." };
  }
  if (lojas.length > 1) return { tipo: "duvida" as const, account: null, unidades: [], candidatos, motivo: "Esse pagador está ligado a mais de uma loja." };
  return { tipo: candidatos.length ? "duvida" as const : "nada" as const, account: null, unidades: [], candidatos, motivo: candidatos.length ? "Pagador desconhecido; invoices com o mesmo valor listadas." : "Pagador desconhecido e nenhuma invoice com esse valor." };
}

async function aplica(unidades: Unidade[], aviso: { amount: number; confirmation: string | null; received_at?: string | null }) {
  const conn = await getConnection();
  if (!conn || !conn.refresh_token) throw new Error("QuickBooks não está conectado.");
  // agrupa por cliente do QuickBooks (normalmente um só)
  const porCliente = new Map<string, { invoiceId: string; amount: number }[]>();
  let resto = r2q(aviso.amount);
  for (const u of unidades) {
    const inv = await qboInvoice(conn, u.invoiceId);
    if (!inv || !(Number(inv.Balance) > 0)) continue;
    const v = Math.min(Number(inv.Balance), resto);
    if (!(v > 0)) break;
    resto = r2q(resto - v);
    const c = String(inv.CustomerRef && inv.CustomerRef.value);
    porCliente.set(c, [...(porCliente.get(c) || []), { invoiceId: String(inv.Id), amount: r2q(v) }]);
  }
  const pagamentos: string[] = [];
  for (const [cliente, itens] of porCliente) {
    pagamentos.push(await qboReceivePayment(conn, cliente, itens, { date: aviso.received_at ? String(aviso.received_at).slice(0, 10) : undefined, ref: aviso.confirmation || undefined, note: "Legno portal — agente de pagamentos" }));
  }
  await syncInvoices(conn, unidades.map((u) => u.invoiceId));
  const orderIds = unidades.flatMap((u) => u.orders);
  if (aviso.confirmation && orderIds.length) {
    await fetch(`${SUPABASE_URL}/rest/v1/rpc/qbo_mark_order`, { method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_orders: orderIds, p_what: "confirmation", p_value: aviso.confirmation }) });
  }
  return { pagamentos, orderIds };
}

async function aprende(accountId: string, payer: string, quem: string | null) {
  const k = chaveNome(payer);
  if (!k || !accountId) return;
  try { await dbInsert("account_payers", { account_id: accountId, payer_name: payer, payer_key: k, source: "learned", created_by: quem }, "account_id,payer_key"); } catch (_e) { /* já existe */ }
}

async function chamaQboInvoice(body: unknown) {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/qbo-invoice`, { method: "POST", headers: { Authorization: `Bearer ${SERVICE}`, apikey: SERVICE, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const t = await r.text();
  try { return JSON.parse(t); } catch (_e) { return { error: t.slice(0, 300) }; }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const servico = callerService(req);
    const quem = servico ? { ok: true, userId: null } : await callerAdmin(req);
    if (!quem.ok) return json(403, { error: "Só o administrador." });
    const body = await req.json().catch(() => ({}));
    const acao = String(body.action || "");
    const cfg = (await dbGet("pay_agent_settings?id=eq.1&select=*"))[0] || { test_mode: true, auto_void: true };

    if (acao === "settings") {
      const up: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof body.test_mode === "boolean") up.test_mode = body.test_mode;
      if (typeof body.auto_void === "boolean") up.auto_void = body.auto_void;
      await dbPatch("pay_agent_settings?id=eq.1", up);
      return json(200, { ok: true, ...cfg, ...up });
    }

    if (acao === "ingest") {
      const texto = String(body.text || ""); const assunto = String(body.subject || "");
      if (!texto) return json(400, { error: "Sem texto do aviso." });
      if (body.email_id) {
        const ja = await dbGet(`bank_deposits?email_id=eq.${encodeURIComponent(String(body.email_id))}&select=id,status`);
        if (ja.length) return json(200, { ok: true, duplicate: true, deposit: ja[0] });
      }
      const aviso = leAviso(texto, assunto) || await leAvisoComIA(texto, assunto);
      if (!aviso) return json(200, { ok: true, not_a_deposit: true });
      if (aviso.confirmation) {
        const ja = await dbGet(`bank_deposits?source=eq.${aviso.source}&confirmation=eq.${encodeURIComponent(aviso.confirmation)}&select=id,status`);
        if (ja.length) return json(200, { ok: true, duplicate: true, deposit: ja[0] });
      }
      const d = await decide(aviso);
      const auto = d.tipo === "certo" && !cfg.test_mode && !body.dry_run;
      let aplicado: any = null; let status = d.tipo === "certo" ? (cfg.test_mode ? "suggested" : "auto") : d.tipo === "duvida" ? "suggested" : "unmatched";
      let motivo = d.motivo + (d.tipo === "certo" && cfg.test_mode ? " (modo teste: só sugerido)" : "");
      if (auto) {
        try { aplicado = await aplica(d.unidades, { ...aviso, received_at: body.received_at || null }); }
        catch (e) { status = "suggested"; motivo = "Falhou ao dar baixa no QuickBooks: " + (e as Error).message; }
      }
      const sugeridas = d.tipo === "certo" ? d.unidades : [];
      const row = {
        source: aviso.source, email_id: body.email_id || null, confirmation: aviso.confirmation, amount: aviso.amount, payer: aviso.payer,
        account_id: d.account, received_at: body.received_at || new Date().toISOString(), subject: assunto || null, status: body.dry_run ? "test" : status,
        invoice_ids: (aplicado ? d.unidades : sugeridas).map((u) => u.invoiceId), order_ids: (aplicado ? aplicado.orderIds : sugeridas.flatMap((u) => u.orders)),
        candidates: d.candidatos.map((u) => ({ invoice_id: u.invoiceId, account_id: u.account, open: u.open, orders: u.orders, role: u.papel })), reason: motivo,
      };
      const ins = body.dry_run ? [row] : await dbInsert("bank_deposits", row);
      return json(200, { ok: true, aviso, decision: d.tipo, status: row.status, reason: motivo, deposit: ins[0] });
    }

    if (acao === "resolve" || acao === "ignore") {
      if (!UUID.test(String(body.deposit_id || ""))) return json(400, { error: "deposit_id inválido." });
      const dep = (await dbGet(`bank_deposits?id=eq.${body.deposit_id}&select=*`))[0];
      if (!dep) return json(404, { error: "Depósito não encontrado." });
      if (dep.status === "auto" || dep.status === "resolved") return json(400, { error: "Esse depósito já foi aplicado." });
      if (acao === "ignore") {
        await dbPatch(`bank_deposits?id=eq.${dep.id}`, { status: "ignored", reason: body.note || dep.reason, decided_by: quem.userId, decided_at: new Date().toISOString() });
        return json(200, { ok: true, ignored: true });
      }
      const ids: string[] = Array.isArray(body.order_ids) ? body.order_ids.filter((x: string) => UUID.test(x)) : [];
      if (!ids.length) return json(400, { error: "Escolha os pedidos." });
      const todas = await unidadesAbertas();
      const unidades = todas.filter((u) => u.orders.some((o) => ids.includes(o)));
      if (!unidades.length) return json(400, { error: "Esses pedidos não têm invoice em aberto no QuickBooks." });
      const r = await aplica(unidades, { amount: Number(dep.amount), confirmation: dep.confirmation, received_at: dep.received_at });
      const conta = unidades[0].account;
      if (body.learn !== false) await aprende(conta, dep.payer, quem.userId);
      await dbPatch(`bank_deposits?id=eq.${dep.id}`, { status: "resolved", account_id: conta, invoice_ids: unidades.map((u) => u.invoiceId), order_ids: r.orderIds, decided_by: quem.userId, decided_at: new Date().toISOString() });
      return json(200, { ok: true, resolved: true, orders: r.orderIds });
    }

    if (acao === "daily") {
      // pedidos aprovados com invoice no QuickBooks e NENHUM pagamento
      const rows = await dbGet("orders?qbo_invoice_id=not.is.null&paid_at=is.null&qbo_paid_at=is.null&pay_deposit_at=is.null&finance_released_at=is.null&pickup_released_at=is.null&select=id,qbo_invoice_id,qbo_invoice_date,pay_reminder7_at,pay_reminder20_at&limit=2000");
      const porInv = new Map<string, any[]>();
      for (const o of rows) porInv.set(String(o.qbo_invoice_id), [...(porInv.get(String(o.qbo_invoice_id)) || []), o]);
      const hojeMs = Date.now(); const out: any[] = [];
      for (const [inv, ped] of porInv) {
        const data = ped.map((o) => o.qbo_invoice_date).filter(Boolean).sort()[0];
        if (!data) continue;
        const dias = Math.floor((hojeMs - new Date(data + "T12:00:00Z").getTime()) / 86400000);
        const ids = ped.map((o) => o.id);
        if (dias >= 30) {
          if (cfg.auto_void && !cfg.test_mode) out.push({ inv, dias, acao: "void", r: await chamaQboInvoice({ action: "void", order_ids: ids }) });
          else out.push({ inv, dias, acao: "void_pendente" });
        } else if (dias >= 20 && !ped.some((o) => o.pay_reminder20_at)) {
          out.push({ inv, dias, acao: "lembrete20", r: await chamaQboInvoice({ action: "remind", order_ids: ids, mark: "reminder20" }) });
        } else if (dias >= 7 && !ped.some((o) => o.pay_reminder7_at)) {
          out.push({ inv, dias, acao: "lembrete7", r: await chamaQboInvoice({ action: "remind", order_ids: ids, mark: "reminder7" }) });
        }
      }
      return json(200, { ok: true, feitos: out });
    }

    return json(400, { error: "Ação desconhecida." });
  } catch (e) {
    return json(500, { error: (e as Error).message || String(e) });
  }
});
