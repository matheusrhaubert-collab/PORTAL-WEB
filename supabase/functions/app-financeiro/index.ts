// Edge Function: app-financeiro — tela Financeiro e sininho do app do celular (22/12/2026, migration 426).
//
//   POST { action:"chave" }                          admin → chave pública do sininho (cria na 1ª vez)
//   POST { action:"teste", endpoint }                admin → toca o sininho nesse celular
//   POST { action:"pagamentos", invoice?, qbo_id? }  admin → pagamentos ligados à invoice, LIDOS do QuickBooks
//   POST { action:"abrir", deposit_id, account_id? } admin → invoices em aberto do cliente + sugestão
//   POST { action:"confirmar", deposit_id, linhas, account_id?, outro? }  admin → LANÇA no QuickBooks
//   POST { action:"ja_lancado", deposit_id }         admin → some da lista, não lança nada
//   POST { action:"envia" } + x-legno-cron           banco → manda os avisos novos pros celulares
//   POST { action:"zelle", id_token, avisos:[…] }    script do Gmail → guarda cada aviso da Regions
//
// REGRA DO MATT (22/12): o pagamento entra EXATAMENTE nas invoices escolhidas; nunca
// "usar o dinheiro de uma invoice pra pagar a mais antiga". Por isso: nada é lançado sem
// o toque em Confirmar; a soma das linhas tem que ser igual ao Zelle no centavo (sem
// sobra = sem crédito solto); mesmo nº de confirmação nunca entra 2x; e depois de lançar
// confere que nenhuma outra invoice do cliente mudou. O portal se atualiza LENDO o
// QuickBooks (syncInvoices), nunca gravando o pago por conta própria.

import { ANON, SERVICE, SUPABASE_URL, callerAdmin, corsHeaders, dbGet, dbInsert, dbPatch, dbRpc, getConnection, json, qbo, qboInvoice, qboQuery, qboStr, r2q, sameString, syncInvoices } from "../_shared/qbo.ts";
import { manda, novaChaveVapid } from "./webpush.ts";

async function config(): Promise<any> {
  const c = (await dbGet("app_push_config?id=eq.1&select=*"))[0];
  if (!c) throw new Error("Falta rodar a migration 426.");
  return c;
}
async function vapid(): Promise<{ publica: string; privada: JsonWebKey }> {
  let c = await config();
  if (!c.vapid_public || !c.vapid_private) {
    const n = await novaChaveVapid();
    await dbPatch("app_push_config?id=eq.1&vapid_public=is.null", { vapid_public: n.publica, vapid_private: n.privada });
    c = await config();   // se 2 celulares pediram juntos, vale a que ficou gravada
  }
  return { publica: c.vapid_public, privada: c.vapid_private };
}
async function toca(subs: any[], dados: unknown): Promise<number> {
  const v = await vapid(); let ok = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      const st = await manda(s, dados, v);
      if (st >= 200 && st < 300) ok++;
      else if (st === 404 || st === 410) await fetch(`${SUPABASE_URL}/rest/v1/app_push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: "DELETE", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } });
      else console.error("[app-financeiro] push", st);
    } catch (e) { console.error("[app-financeiro] push", (e as Error).message); }
  }));
  return ok;
}

// equipe da fábrica (admin ou conta do ERP): só liga e testa o sininho (migration 434)
async function callerEquipe(req: Request): Promise<boolean> {
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return false;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/eh_equipe`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" }, body: "{}" });
  return r.ok && await r.json() === true;
}

async function pagamentos(qboId: string, numero: string) {
  const conn = await getConnection();
  if (!conn || !conn.refresh_token) return { ok: false, motivo: "QuickBooks não está conectado no portal." };
  let inv: any = null;
  if (/^\d+$/.test(qboId)) { const r = await qbo(conn, "GET", `invoice/${qboId}`); inv = r && r.Invoice; }
  else if (numero) {
    const r = await qboQuery(conn, `select * from Invoice where DocNumber = '${qboStr(numero)}'`);
    const l = (r && r.Invoice) || [];
    if (l.length > 1) return { ok: false, motivo: "O QuickBooks tem mais de uma invoice com esse número." };
    inv = l[0];
  }
  if (!inv) return { ok: false, motivo: "Não achei essa invoice no QuickBooks." };
  const ids = Array.from(new Set((inv.LinkedTxn || []).filter((t: any) => t.TxnType === "Payment").map((t: any) => String(t.TxnId))));
  const lista: any[] = [];
  for (const id of ids) {
    const r = await qbo(conn, "GET", `payment/${id}`); const p = r && r.Payment;
    if (!p) continue;
    let v = 0;
    for (const l of (p.Line || [])) if ((l.LinkedTxn || []).some((t: any) => t.TxnType === "Invoice" && String(t.TxnId) === String(inv.Id))) v += Number(l.Amount) || 0;
    lista.push({ data: p.TxnDate, valor: Math.round(v * 100) / 100, total: Number(p.TotalAmt) || 0, ref: p.PaymentRefNum || null, nota: p.PrivateNote || null });
  }
  lista.sort((a, b) => String(a.data).localeCompare(String(b.data)));
  return { ok: true, total: Number(inv.TotalAmt) || 0, saldo: Number(inv.Balance) || 0, cliente: inv.CustomerRef && inv.CustomerRef.name, pagamentos: lista };
}

// ---------- Zelle: ler, sugerir, confirmar ----------
export type Inv = { id: string; doc: string; data: string; total: number; tax: number; saldo: number };
type Linha = { id: string; valor: number };

export function leRegions(texto: string): { valor: number; pagador: string; conf: string } | null {
  const m = String(texto || "").replace(/\s+/g, " ").match(/deposited the \$([\d,]+\.\d{2}) payment from (.+?),? \(confirmation number ([A-Za-z0-9]+)\)/i);
  return m ? { valor: Number(m[1].replace(/,/g, "")), pagador: m[2].trim(), conf: m[3] } : null;
}

// Mesma regra pra todas as invoices da combinação; só sugere quando existe UMA combinação.
export function sugere(valor: number, invs: Inv[]): { linhas: Linha[]; regra: string } | null {
  const l = invs.slice(0, 14);
  const cheia = (i: Inv) => Math.abs(i.saldo - i.total) < 0.005;
  const regras: [string, (i: Inv) => number][] = [
    ["Valor total em aberto", (i) => i.saldo],
    ["50% do total", (i) => cheia(i) ? i.total / 2 : 0],
    ["Total sem o tax", (i) => cheia(i) && i.tax > 0 ? i.total - i.tax : 0],
    ["50% sem o tax", (i) => cheia(i) && i.tax > 0 ? (i.total - i.tax) / 2 : 0],
  ];
  for (const [regra, f] of regras) {
    const v = l.map(f); const achou: number[][] = [];
    for (let m = 1; m < (1 << l.length) && achou.length < 2; m++) {
      let soma = 0, vale = true; const idx: number[] = [];
      for (let i = 0; i < l.length && vale; i++) if (m & (1 << i)) { if (!(v[i] > 0) || idx.length >= 6) vale = false; soma += v[i]; idx.push(i); }
      if (vale && Math.abs(soma - valor) < 0.0075) achou.push(idx);
    }
    if (achou.length > 1) return null;
    if (achou.length === 1) {
      const linhas = achou[0].map((i) => ({ id: l[i].id, valor: r2q(v[i]) }));
      const dif = r2q(valor - linhas.reduce((t, x) => t + x.valor, 0));
      linhas[linhas.length - 1].valor = r2q(linhas[linhas.length - 1].valor + dif);
      return { linhas, regra };
    }
  }
  return null;
}

async function abertas(conn: any, cliente: string): Promise<Inv[]> {
  const r = await qboQuery(conn, `select * from Invoice where CustomerRef = '${qboStr(cliente)}' and Balance > '0' orderby TxnDate desc maxresults 200`);
  return (r.Invoice || []).map((i: any) => ({ id: String(i.Id), doc: String(i.DocNumber || i.Id), data: i.TxnDate, total: Number(i.TotalAmt) || 0, tax: Number(i.TxnTaxDetail && i.TxnTaxDetail.TotalTax) || 0, saldo: Number(i.Balance) || 0 }));
}
async function contexto(body: any) {
  if (!/^[0-9a-f-]{36}$/i.test(String(body.deposit_id || ""))) throw new Error("Depósito inválido.");
  const dep = (await dbGet(`bank_deposits?id=eq.${body.deposit_id}&select=*`))[0];
  if (!dep) throw new Error("Depósito não encontrado.");
  // venda direta (429): "loja:cliente" = invoice da loja da fábrica no nome do cliente final
  const [contaId, cliDireto] = String(body.account_id || dep.account_id || "").split(":");
  if (contaId && !/^[0-9a-f-]{36}$/i.test(String(contaId))) throw new Error("Loja inválida.");
  const conta = contaId ? (await dbGet(`accounts?id=eq.${contaId}&select=id,trade_name,legal_name,qbo_customer_id,qbo_customer_name`))[0] : null;
  if (conta && cliDireto) {
    const c = (await clientesDiretos(contaId)).find((x) => x.cliente === cliDireto);
    if (!c) throw new Error("Cliente inválido.");
    conta.qbo_customer_id = c.cliente; conta.qbo_customer_name = c.nome; conta.direto = true;
  }
  return { dep, conta };
}
// clientes finais que já receberam invoice direta da fábrica (loja de Clermont)
async function clientesDiretos(conta?: string): Promise<{ id: string; cliente: string; nome: string }[]> {
  const l = await dbGet(`orders?invoice_customer_id=not.is.null${conta ? `&account_id=eq.${conta}` : ""}&select=account_id,invoice_customer_id,invoice_customer_name&limit=2000`);
  const m = new Map<string, { id: string; cliente: string; nome: string }>();
  for (const o of l) m.set(`${o.account_id}:${o.invoice_customer_id}`, { id: `${o.account_id}:${o.invoice_customer_id}`, cliente: String(o.invoice_customer_id), nome: String(o.invoice_customer_name || o.invoice_customer_id) });
  return Array.from(m.values()).sort((a, b) => a.nome.localeCompare(b.nome));
}
const pendente = (d: any) => d.status === "suggested" || d.status === "unmatched";

async function abrir(body: any) {
  const { dep, conta } = await contexto(body);
  if (!pendente(dep)) return { ok: false, motivo: "Este Zelle já foi resolvido." };
  const lojas = async () => [...(await dbGet("accounts?qbo_customer_id=not.is.null&select=id,trade_name,legal_name&order=trade_name")).map((a: any) => ({ id: a.id, nome: a.trade_name || a.legal_name })), ...(await clientesDiretos()).map((c) => ({ id: c.id, nome: c.nome }))];
  if (!conta) return { ok: true, escolher_loja: await lojas() };
  if (!conta.qbo_customer_id) { const d = await clientesDiretos(conta.id); if (d.length) return { ok: true, escolher_loja: d.map((c) => ({ id: c.id, nome: c.nome })) }; }
  if (!conta.qbo_customer_id) return { ok: false, motivo: `A loja ${conta.trade_name || conta.legal_name} não está ligada a um cliente do QuickBooks. Ligue em My company › People.` };
  const conn = await getConnection();
  if (!conn || !conn.refresh_token) return { ok: false, motivo: "QuickBooks não está conectado no portal." };
  const invoices = await abertas(conn, conta.qbo_customer_id);
  return { ok: true, loja: conta.direto ? conta.qbo_customer_name : conta.trade_name || conta.legal_name, account_id: conta.direto ? `${conta.id}:${conta.qbo_customer_id}` : conta.id, cliente: conta.qbo_customer_name, invoices, sugestao: sugere(Number(dep.amount), invoices) };
}

// ESPELHO POR INVOICE (22/12, Matt: "o portal deve ser um espelho do QuickBooks"). O pago digitado à
// mão no portal (amount_paid) esconde o QuickBooks. Depois que o Zelle entra lá, solta a baixa manual
// SÓ da invoice confirmada, e só se o QuickBooks já tem pelo menos o que estava digitado (5 centavos
// de folga por arredondamento). Tem menos = não mexe e avisa. 50/50 antigo de 2 invoices fica fora.
async function soltaManual(l: { id: string; doc: string; pagoQb: number }, depId: string, avisos: string[]): Promise<void> {
  const peds = await dbGet(`orders?qbo_invoice_id=eq.${l.id}&select=id,factory_number,amount_paid,paid_at,qbo_balance_invoice_id`);
  const mao = peds.filter((o: any) => Number(o.amount_paid) > 0);
  if (!mao.length) return;
  const soma = r2q(mao.reduce((t: number, o: any) => t + Number(o.amount_paid), 0));
  if (peds.some((o: any) => o.qbo_balance_invoice_id)) { avisos.push(`Invoice ${l.doc}: 50/50 antigo com 2 invoices, o portal continua com o valor digitado.`); return; }
  if (l.pagoQb < soma - 0.05) { avisos.push(`Invoice ${l.doc}: o portal tem $${soma.toFixed(2)} digitado e o QuickBooks tem $${r2q(l.pagoQb).toFixed(2)}. O portal passa a seguir o QuickBooks quando o resto entrar.`); return; }
  // guarda como estava antes de soltar
  const d = (await dbGet(`bank_deposits?id=eq.${depId}&select=reason`))[0];
  const antes = `Portal antes, invoice ${l.doc}: ` + mao.map((o: any) => `${o.factory_number}=$${Number(o.amount_paid).toFixed(2)}${o.paid_at ? " pago " + o.paid_at : ""}`).join(", ");
  await dbPatch(`bank_deposits?id=eq.${depId}`, { reason: [d && d.reason, antes].filter(Boolean).join(" | ") });
  for (const o of mao) await dbPatch(`orders?id=eq.${o.id}&amount_paid=eq.${o.amount_paid}`, { amount_paid: null, paid_at: null });
}

async function confirmar(body: any, userId: string | null) {
  const { dep, conta } = await contexto(body);
  if (!pendente(dep)) return { ok: false, motivo: "Este Zelle já foi resolvido." };
  if (!conta || !conta.qbo_customer_id) return { ok: false, motivo: "Escolha a loja." };
  const valor = r2q(Number(dep.amount));
  const linhas: Linha[] = (Array.isArray(body.linhas) ? body.linhas : []).map((l: any) => ({ id: String(l.id), valor: r2q(Number(l.valor)) })).filter((l: Linha) => l.valor !== 0);
  if (!linhas.length || linhas.some((l) => !/^\d+$/.test(l.id) || !(l.valor > 0)) || new Set(linhas.map((l) => l.id)).size !== linhas.length) return { ok: false, motivo: "Confira os valores das invoices." };
  if (r2q(linhas.reduce((t, l) => t + l.valor, 0)) !== valor) return { ok: false, motivo: "A soma das invoices tem que ser igual ao Zelle." };
  const conn = await getConnection();
  if (!conn || !conn.refresh_token) return { ok: false, motivo: "QuickBooks não está conectado no portal." };
  const cliente = String(conta.qbo_customer_id);

  // reserva: 2 toques (ou 2 celulares) nunca lançam 2x. Reserva parada há mais de 5 min é liberada.
  const velho = new Date(Date.now() - 5 * 60000).toISOString();
  const rs = await fetch(`${SUPABASE_URL}/rest/v1/bank_deposits?id=eq.${dep.id}&status=in.(suggested,unmatched)&or=(confirmando_em.is.null,confirmando_em.lt.${velho})`, {
    method: "PATCH", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify({ confirmando_em: new Date().toISOString() }) });
  if (!rs.ok) throw new Error("banco: " + (await rs.text()).slice(0, 200));
  if (!(await rs.json()).length) return { ok: false, motivo: "Este Zelle já está sendo lançado. Atualize a tela." };
  const solta = () => dbPatch(`bank_deposits?id=eq.${dep.id}`, { confirmando_em: null });

  const dia = String(dep.received_at || new Date().toISOString());
  const data = new Date(dia).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  let pagId = "", antes: Inv[] = [];
  const doCliente = async () => (await qboQuery(conn, `select * from Payment where CustomerRef = '${qboStr(cliente)}' and TxnDate >= '${new Date(new Date(data).getTime() - 7 * 86400000).toISOString().slice(0, 10)}' maxresults 500`)).Payment || [];
  try {
    antes = await abertas(conn, cliente);
    for (const l of linhas) {
      const i = antes.find((x) => x.id === l.id);
      if (!i) { await solta(); return { ok: false, motivo: "Uma das invoices não está mais em aberto. Atualize a tela." }; }
      if (l.valor > i.saldo + 0.004) { await solta(); return { ok: false, motivo: `A invoice ${i.doc} só tem $${i.saldo.toFixed(2)} em aberto.` }; }
    }
    const ja = await doCliente();
    const mesmo = dep.confirmation && ja.find((p: any) => String(p.PaymentRefNum || "") === String(dep.confirmation).slice(0, 21));
    if (mesmo) { await solta(); return { ok: false, ja: true, motivo: "Este Zelle (mesmo número de confirmação) já está lançado no QuickBooks." }; }
    const igual = ja.find((p: any) => Math.abs(Number(p.TotalAmt) - valor) < 0.005 && !p.PaymentRefNum);
    const outroRef = ja.find((p: any) => Math.abs(Number(p.TotalAmt) - valor) < 0.005);
    if ((igual || outroRef) && !body.outro) { await solta(); const p = igual || outroRef; return { ok: false, parecido: true, motivo: `O QuickBooks já tem um pagamento de $${valor.toFixed(2)} deste cliente, de ${String(p.TxnDate).split("-").reverse().join("/")}. Pode ser este mesmo Zelle.` }; }
  } catch (e) { await solta(); throw e; }   // nada foi lançado ainda

  try {
    const r = await qbo(conn, "POST", "payment", {
      CustomerRef: { value: cliente }, TotalAmt: valor, TxnDate: data, PaymentRefNum: dep.confirmation ? String(dep.confirmation).slice(0, 21) : undefined,
      PrivateNote: `Zelle ${dep.payer || ""} - confirmado no app Financeiro`,
      Line: linhas.map((l) => ({ Amount: l.valor, LinkedTxn: [{ TxnId: l.id, TxnType: "Invoice" }] })),
    });
    pagId = String((r && r.Payment && r.Payment.Id) || "");
    if (!pagId) throw new Error("O QuickBooks não devolveu o pagamento.");
  } catch (e) {
    // pode ter caído a rede DEPOIS de lançar: procura pelo número antes de liberar outra tentativa
    let achou: any = null, leu = false;
    try { achou = dep.confirmation && (await doCliente()).find((p: any) => String(p.PaymentRefNum || "") === String(dep.confirmation).slice(0, 21)); leu = true; } catch (_e) { /* sem rede */ }
    if (!achou) {
      if (leu) await solta();
      return { ok: false, motivo: (leu ? "O QuickBooks não aceitou: " : "Não sei se o QuickBooks lançou. Confira lá antes de tentar de novo. ") + (e as Error).message };
    }
    pagId = String(achou.Id);
  }

  await dbPatch(`bank_deposits?id=eq.${dep.id}`, { status: "resolved", account_id: conta.id, invoice_ids: linhas.map((l) => l.id), qbo_payment_id: pagId, reason: null, decided_by: userId, decided_at: new Date().toISOString() });
  // daqui pra frente o dinheiro JÁ está lançado: problema vira aviso, nunca "tente de novo"
  const avisos: string[] = []; let saldos: any[] = [], pedidos: any[] = [];
  try {
    const dep2 = new Map((await abertas(conn, cliente)).map((i) => [i.id, i.saldo]));
    saldos = linhas.map((l) => { const i = antes.find((x) => x.id === l.id)!; return { doc: i.doc, valor: l.valor, saldo: dep2.get(l.id) ?? 0, certo: r2q(i.saldo - l.valor) }; });
    for (const x of saldos) if (Math.abs(x.saldo - x.certo) > 0.004) avisos.push(`Confira a invoice ${x.doc}: o saldo no QuickBooks ficou $${x.saldo.toFixed(2)}.`);
    for (const i of antes) if (!linhas.some((l) => l.id === i.id) && Math.abs((dep2.get(i.id) ?? 0) - i.saldo) > 0.004) avisos.push(`A invoice ${i.doc} também mudou no QuickBooks. Confira.`);
  } catch (e) { avisos.push("Lançado, mas não consegui conferir os saldos: " + (e as Error).message); }
  try {
    const sel = `orders?qbo_invoice_id=in.(${linhas.map((l) => l.id).join(",")})&select=id,factory_number,qbo_invoice_id,status,finance_released_at`;
    pedidos = await dbGet(sel);
    const noPortal = new Set(pedidos.map((o) => String(o.qbo_invoice_id)));
    for (const l of linhas) if (noPortal.has(l.id)) {
      const inv = await qboInvoice(conn, l.id);
      if (inv) await soltaManual({ id: l.id, doc: String(inv.DocNumber || l.id), pagoQb: r2q(Number(inv.TotalAmt) - Number(inv.Balance)) }, dep.id, avisos);
    }
    await syncInvoices(conn, Array.from(noPortal));
    pedidos = noPortal.size ? await dbGet(sel) : [];
    const fora = linhas.filter((l) => !noPortal.has(l.id)).map((l) => antes.find((i) => i.id === l.id)!.doc);
    if (fora.length) avisos.push(`Invoice ${fora.join(", ")}: lançada no QuickBooks, mas o portal não está ligado a ela, então lá não atualiza sozinho.`);
    if (pedidos.length) {
      await dbPatch(`bank_deposits?id=eq.${dep.id}`, { order_ids: pedidos.map((o) => o.id) });
      if (dep.confirmation) await dbRpc("qbo_mark_order", { p_orders: pedidos.map((o) => o.id), p_what: "confirmation", p_value: dep.confirmation });
    }
  } catch (e) { avisos.push("Lançado no QuickBooks. O portal atualiza sozinho em até 10 minutos."); console.error("[app-financeiro] sync", (e as Error).message); }
  if (body.account_id && !dep.account_id && dep.payer) {
    try { await dbInsert("account_payers", { account_id: conta.id, payer_name: dep.payer, payer_key: await dbRpc("payer_key", { p: dep.payer }), source: "learned", created_by: userId }, "account_id,payer_key"); } catch (_e) { /* já existe */ }
  }
  const presos = pedidos.filter((o) => !o.finance_released_at && (o.status === "approved" || o.status === "paid"));
  return { ok: true, saldos, avisos, liberar: presos.map((o) => ({ id: o.id, n: o.factory_number })) };
}

// O script do Gmail prova quem é com o ID token do Google (sem senha nem chave guardada nele):
// tem que ser a conta que recebe os e-mails do sales@ e sempre o MESMO script (aud da 1ª chamada).
const CONTA_GMAIL = "matheusrhaubert@gmail.com";
async function contaDoScript(idToken: string): Promise<boolean> {
  if (!idToken) return false;
  const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!r.ok) return false;
  const t = await r.json();
  if (t.email !== CONTA_GMAIL || String(t.email_verified) !== "true" || !t.aud || !/^(https:\/\/)?accounts\.google\.com$/.test(String(t.iss || ""))) return false;
  const c = await config(); const aud = "aud:" + t.aud;
  if (!String(c.email_token).startsWith("aud:")) { await dbPatch("app_push_config?id=eq.1", { email_token: aud }); return true; }
  return sameString(String(c.email_token), aud);
}

async function guardaZelle(a: any): Promise<boolean> {
  const z = leRegions(a.text);
  if (!z) return true;   // não é aviso de depósito
  const conta = await dbRpc("app_conta_do_pagador", { p_nome: z.pagador });
  await dbRpc("app_guarda_zelle", { p_email: String(a.email_id || ""), p_conf: z.conf, p_valor: z.valor, p_pagador: z.pagador, p_conta: conta || null, p_em: a.received_at || new Date().toISOString(), p_assunto: String(a.subject || "").slice(0, 200) });
  return true;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const acao = String(body.action || "");

    if (acao === "envia") {
      const c = await config();
      if (!sameString(req.headers.get("x-legno-cron") || "", String(c.cron_key))) return json(401, { error: "chave" });
      const subs = await dbRpc("app_push_alvos", {});
      let equipe = subs || [];   // lote novo vai pra equipe toda; pagamento, Zelle e pedido SÓ pro administrador
      try { equipe = await dbRpc("app_push_alvos_equipe", {}) || equipe; } catch (e) { console.error("[app-financeiro] falta a 434", (e as Error).message); }
      if (!(subs || []).length && !equipe.length) return json(200, { ok: true, avisos: 0 });
      const avisos = await dbRpc("app_avisos_pega", {});
      for (const a of avisos || []) await toca(a.tipo === "lote" ? equipe : (subs || []), { titulo: a.titulo, texto: a.texto || "", tag: "aviso-" + a.id, tipo: a.tipo });
      return json(200, { ok: true, avisos: (avisos || []).length });
    }

    if (acao === "zelle") {
      if (!await contaDoScript(String(body.id_token || ""))) return json(401, { error: "Conta do Google não reconhecida." });
      const feitos: string[] = [];
      for (const a of (Array.isArray(body.avisos) ? body.avisos : []).slice(0, 50)) {
        try { if (await guardaZelle(a)) feitos.push(String(a.email_id)); } catch (e) { console.error("[app-financeiro] zelle", (e as Error).message); }
      }
      return json(200, { ok: true, feitos });
    }

    const quem = await callerAdmin(req);
    if (!quem.ok && !(["chave", "teste"].includes(acao) && quem.userId && await callerEquipe(req))) return json(403, { error: "Só o administrador." });
    if (acao === "chave") return json(200, { ok: true, chave: (await vapid()).publica });
    if (acao === "teste") {
      const subs = await dbGet(`app_push_subs?endpoint=eq.${encodeURIComponent(String(body.endpoint || ""))}&user_id=eq.${quem.userId}&select=*`);
      if (!subs.length) return json(400, { error: "Este celular ainda não ligou o sininho." });
      const n = await toca(subs, { titulo: "Sininho ligado", texto: quem.ok ? "Você vai receber aqui pagamento, pedido e lote novo." : "Você vai receber aqui cada lote novo.", tag: "teste", tipo: "teste" });
      return json(200, { ok: n > 0, enviados: n });
    }
    if (acao === "pagamentos") return json(200, await pagamentos(String(body.qbo_id || ""), String(body.invoice || "").trim()));
    if (acao === "abrir") return json(200, await abrir(body));
    if (acao === "confirmar") return json(200, await confirmar(body, quem.userId));
    if (acao === "ja_lancado") {
      const { dep } = await contexto(body);
      await dbPatch(`bank_deposits?id=eq.${dep.id}&status=in.(suggested,unmatched)`, { status: "ignored", reason: "Marcado no app: já estava lançado", decided_by: quem.userId, decided_at: new Date().toISOString() });
      return json(200, { ok: true });
    }
    return json(400, { error: "Ação desconhecida." });
  } catch (e) {
    return json(500, { error: (e as Error).message || String(e) });
  }
});
