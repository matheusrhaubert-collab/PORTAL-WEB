// Edge Function: qbo-invoice — invoices do QuickBooks dos pedidos do portal.
//
//   POST { order_ids }                         admin → cria a invoice da PASTA (ou acrescenta pedidos
//                                              novos na invoice ainda não paga da pasta) e devolve o link
//   POST { action:"update", order_ids }        admin/dono/gerente/financeiro → refaz as linhas conforme a
//                                              forma de pagamento escolhida (desconto; 50/50 = 2 invoices)
//   POST { action:"sync", order_ids }          admin → relê saldos no QuickBooks e dá baixa (reserva do webhook)
//   POST { action:"pay", order_ids, part?, ref?, date? }
//                                              admin → registra o pagamento NO QuickBooks (Receive payment)
//                                              part: "auto" (o que falta) | "deposit" | "balance" | "full"
//   POST { action:"void", order_ids }          admin/rotina → anula as invoices (Void) e devolve o pedido
//                                              pro projeto (Lost "não pagou") — só sem nenhum pagamento
//   POST { action:"remind", order_ids }        admin/rotina → o QuickBooks reenvia a invoice por e-mail
//
// Regras (Matt, 02–03/12):
//  * Numeração = a do QuickBooks (AutoDocNumber). Cliente = a LOJA (accounts.qbo_customer_id).
//  * VENDA DIRETA (23/12, migration 429): só a loja de Clermont (account_direct_sale). A invoice sai pro
//    cliente final escolhido na tela (body.direct = { customer_id, sales: { pedido: valor } }), pelo preço
//    de VENDA (orders.sale_net_total); price_net_total segue sendo o de fábrica. Só o administrador gera.
//  * Uma invoice por PASTA. Pedido novo numa pasta com invoice NÃO paga entra nela; paga → invoice nova.
//  * Plano TOTAL: 1 invoice, com a linha "Payment discount" (Zelle/wire e/ou antecipado).
//  * Plano 50/50: 2 invoices — entrada (vence hoje) e saldo (vence em 15 dias). Sem desconto.
//  * Tax: toda linha TAX; o QuickBooks aplica a isenção do cliente. O tax de volta vai pro pedido (372).
// Nada é gravado direto: RPCs da 318/371/372/373 (só service_role).

import {
  SERVICE, SUPABASE_URL, callerAdmin, callerService, corsHeaders, dbGet, dbRpc, dbUpsertConnection, getConnection, json, qbo, qboQuery, qboStr,
  qboInvoice, qboReceivePayment, qboSendInvoice, qboVoidInvoice, syncInvoices,
} from "../_shared/qbo.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const r2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100;
const numPedido = (o: any) => (Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, "0") : String(o.id).slice(0, 8));
const hoje = (mais = 0) => { const d = new Date(Date.now() + mais * 86400000); return d.toISOString().slice(0, 10); };
const PRAZO_SALDO_DIAS = 15;
const COLS = "id,factory_number,po_name,client_name,account_id,client_user_id,status,source_project_id,price_list_total,price_net_total,sale_net_total,invoice_customer_id,invoice_customer_name,tax_pct,tax_amount,invoice_total,invoice_number,qbo_invoice_id,qbo_balance_invoice_id,payment_link,pay_plan,pay_method,pay_discount_amount,pay_deposit_at,paid_at,qbo_paid_at,finance_released_at,amount_paid";

async function emailDoDono(userId: string | null): Promise<string | null> {
  if (!userId) return null;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${userId}`, { headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } });
    if (!r.ok) return null;
    const u = await r.json();
    return u && u.email ? String(u.email) : null;
  } catch (_e) { return null; }
}

// 03/12 (Matt: "colocar esse cadastro no cadastro do dealer, pra sempre dar match"): o cliente do
// QuickBooks é escolhido À MÃO no cadastro da loja (action link_customer). Nunca cria cliente sozinho.
async function clienteDaLoja(_conn: any, acc: any, _email: string | null): Promise<string> {
  if (acc.qbo_customer_id) return String(acc.qbo_customer_id);
  throw new Error(`A loja "${acc.trade_name || acc.legal_name || ""}" ainda não está ligada a um cliente do QuickBooks. Abra o cadastro da loja (My company › People) e escolha o cliente do QuickBooks.`);
}

// item da linha = "Custom Cabinetry" (o que a Legno já usa). Não cria item.
const ITEM_NOME = "Custom Cabinetry";
async function itemCabinets(conn: any): Promise<string> {
  if (conn.item_id) return String(conn.item_id);
  const achou = await qboQuery(conn, `select Id, Name from Item where Name = '${qboStr(ITEM_NOME)}'`);
  const id = achou.Item && achou.Item[0] ? String(achou.Item[0].Id) : "";
  if (!id) throw new Error(`Não achei o item "${ITEM_NOME}" no QuickBooks.`);
  await dbUpsertConnection({ item_id: id });
  conn.item_id = id;
  return id;
}

// líquido de fábrica de cada pedido: o congelado no pedido; pedido antigo sem a foto → order_factory_net (331)
async function calculaLiquidos(orders: any[]) {
  for (const o of orders) {
    if (o.sale_net_total != null) { o._liq = Number(o.sale_net_total); continue; }   // venda direta (429)
    if (o.price_net_total != null) { o._liq = Number(o.price_net_total); continue; }
    let v: number | null = null;
    try { const r = await dbRpc("order_factory_net", { p_order: o.id }); v = r == null ? null : Number(r); } catch (_e) { v = null; }
    o._liq = v != null && isFinite(v) ? v : (r2((Number(o.invoice_total) || 0) - (Number(o.tax_amount) || 0)) || Number(o.price_list_total) || 0);
  }
}
const ehSplit = (orders: any[]) => orders.some((o) => o.pay_plan === "split");

// linhas da invoice: modo "full" (valor cheio + desconto), "dep" (metade) ou "bal" (o resto)
function montaLinhas(orders: any[], itemId: string, modo: "full" | "dep" | "bal"): any[] {
  const linhas: any[] = orders.map((o) => {
    const liq = r2(Number(o._liq) || 0);
    const metade = r2(liq / 2);
    const v = modo === "full" ? liq : modo === "dep" ? metade : r2(liq - metade);
    const pre = modo === "dep" ? "50% deposit — " : modo === "bal" ? "50% balance — " : "";
    return {
      DetailType: "SalesItemLineDetail", Amount: v,
      Description: `${pre}Order ${numPedido(o)}${o.po_name ? " — " + o.po_name : ""}`.slice(0, 3900),
      SalesItemLineDetail: { ItemRef: { value: itemId }, Qty: 1, UnitPrice: v, TaxCodeRef: { value: "TAX" } },
    };
  });
  // 11/12 (invoice 870): o 50/50 com Zelle/wire também tem desconto (regra do Matt, 22/11) — antes só o
  // plano total levava a linha e o QuickBooks cobrava o valor cheio. No 50/50 o desconto é dividido
  // metade na entrada, o resto no saldo.
  const desc = r2(orders.reduce((t, o) => t + (Number(o.pay_discount_amount) || 0), 0));
  const descDep = r2(desc / 2);
  const d = modo === "full" ? desc : modo === "dep" ? descDep : r2(desc - descDep);
  if (d > 0) linhas.push({ DetailType: "DiscountLineDetail", Amount: d, Description: modo === "full" ? "Payment discount" : "Payment discount (50%)", DiscountLineDetail: { PercentBased: false } });
  return linhas;
}
const taxDe = (inv: any) => r2(Number(inv && inv.TxnTaxDetail && inv.TxnTaxDetail.TotalTax) || 0);

// grava no pedido o tax que o QuickBooks calculou (somando entrada + saldo no 50/50), dividido pelo valor
async function gravaTax(orders: any[], taxTotal: number) {
  const bases = orders.map((o) => r2((Number(o._liq) || 0) - (Number(o.pay_discount_amount) || 0)));
  const soma = bases.reduce((t, b) => t + b, 0);
  let resto = r2(taxTotal);
  for (let i = 0; i < orders.length; i++) {
    const t = i === orders.length - 1 ? r2(resto) : (soma > 0 ? r2(taxTotal * bases[i] / soma) : 0);
    resto = r2(resto - t);
    try { await dbRpc("qbo_set_order_tax", { p_order: orders[i].id, p_tax: t, p_total: r2(bases[i] + t) }); } catch (_e) { return; }
  }
}

async function criaInvoice(conn: any, customerId: string, email: string | null, linhas: any[], orders: any[], due?: string, nota?: string): Promise<any> {
  const inv: any = {
    CustomerRef: { value: customerId }, AutoDocNumber: true, Line: linhas,
    ApplyTaxAfterDiscount: true,   // 22/12 (Matt): tax sobre o valor de venda JÁ COM o desconto
    AllowOnlineCreditCardPayment: true, AllowOnlineACHPayment: true,
    PrivateNote: `${nota ? nota + " — " : ""}Legno portal — ${orders.map(numPedido).join(", ")}`.slice(0, 3900),
  };
  if (due) inv.DueDate = due;
  if (email) inv.BillEmail = { Address: email };
  let r: any;
  try { r = await qbo(conn, "POST", "invoice", inv); }
  catch (e) {
    if (!/AutoDocNumber|DocNumber/i.test((e as Error).message || "")) throw e;
    delete inv.AutoDocNumber;
    r = await qbo(conn, "POST", "invoice", inv);
  }
  // 22/12 (invoices 864, 876 e 881): o QuickBooks às vezes CRIA a invoice sem calcular o tax e só calcula
  // quando ela é regravada. Veio zero = regrava as mesmas linhas uma vez. Cliente isento continua zero.
  if (taxDe(r.Invoice) === 0) {
    try { return await trocaLinhas(conn, r.Invoice, linhas); }
    catch (e) { console.error("[qbo-invoice] tax zerado", r.Invoice && r.Invoice.DocNumber, (e as Error).message); }
  }
  return r.Invoice;
}
// mensagem pro cliente na invoice do 50/50 (entrada agora, saldo antes da coleta) — sai na invoice e no link
async function poeMemo50(conn: any, inv: any, split: boolean): Promise<any> {
  const tot = r2(Number(inv && inv.TotalAmt) || 0);
  const dep = r2(tot / 2);
  const memo = split && tot > 0
    ? `Payment plan 50/50: deposit of $${dep.toFixed(2)} due now to start production; remaining $${r2(tot - dep).toFixed(2)} due before pickup.`
    : "";
  const atual = String((inv && inv.CustomerMemo && inv.CustomerMemo.value) || "");
  if (atual === memo || (!memo && !/^Payment plan 50\/50/.test(atual))) return inv;
  const r = await qbo(conn, "POST", "invoice", { Id: String(inv.Id), SyncToken: String(inv.SyncToken), sparse: true, CustomerMemo: { value: memo } });
  return r && r.Invoice ? r.Invoice : inv;
}
async function trocaLinhas(conn: any, inv: any, linhas: any[], due?: string): Promise<any> {
  const body: any = { Id: String(inv.Id), SyncToken: String(inv.SyncToken), sparse: true, Line: linhas, ApplyTaxAfterDiscount: true };
  if (due) body.DueDate = due;
  const r = await qbo(conn, "POST", "invoice", body);
  return r && r.Invoice ? r.Invoice : inv;
}

// VENDA DIRETA (429): a loja está na lista? Confere o que veio da tela e grava no pedido antes da invoice.
async function lojaDireta(accountId: string): Promise<boolean> {
  return (await dbGet(`account_direct_sale?account_id=eq.${accountId}&select=account_id`)).length > 0;
}
async function gravaVendaDireta(conn: any, orders: any[], direct: any, clienteDaInvoice: string | null): Promise<void> {
  const falta = orders.filter((o) => o.sale_net_total == null || !o.invoice_customer_id);
  if (!direct) {
    if (falta.length) throw new Error("Venda direta: escolha o cliente e confira o preço de venda antes de gerar a invoice.");
    return;
  }
  const cid = String(direct.customer_id || "").replace(/[^0-9]/g, "");
  if (!cid) throw new Error("Escolha o cliente do QuickBooks que recebe a invoice.");
  if (clienteDaInvoice && clienteDaInvoice !== cid) throw new Error("A invoice desta pasta é de outro cliente do QuickBooks.");
  const vendas = orders.map((o) => r2(Number(direct.sales && direct.sales[o.id])));
  if (vendas.some((v) => !(v > 0))) throw new Error("Confira o preço de venda de cada pedido.");
  const r = await qbo(conn, "GET", `customer/${cid}`);
  if (!r || !r.Customer || r.Customer.Active === false) throw new Error("Cliente não encontrado no QuickBooks.");
  const nome = String(r.Customer.DisplayName || "");
  await dbRpc("qbo_set_direct_sale", { p_orders: orders.map((o) => o.id), p_sales: vendas, p_customer: cid, p_name: nome });
  orders.forEach((o, i) => { o.sale_net_total = vendas[i]; o.invoice_customer_id = cid; o.invoice_customer_name = nome; });
}
// Deixa as invoices do QuickBooks do jeito da forma de pagamento escolhida (total ou 50/50) e com TODOS
// os pedidos do grupo. `principal` = invoice que o grupo já tem (ou null pra criar).
async function refazGrupo(conn: any, orders: any[], principalId: string | null) {
  await calculaLiquidos(orders);
  const lojaId = orders[0].account_id;
  const acc = (await dbGet(`accounts?id=eq.${lojaId}&select=id,trade_name,legal_name,billing_email,phone,billing_line1,billing_line2,billing_city,billing_state,billing_zip,billing_country,qbo_customer_id`))[0];
  if (!acc) throw new Error("Loja do pedido não encontrada.");
  let email: string | null, customerId: string;
  const direta = orders.some((o) => o.sale_net_total != null);
  if (direta) {
    // invoice pro cliente final: o e-mail é o do cadastro dele no QuickBooks, nunca o da loja
    const cids = Array.from(new Set(orders.map((o) => o.invoice_customer_id || "")));
    if (cids.length !== 1 || !cids[0] || orders.some((o) => o.sale_net_total == null)) throw new Error("Venda direta: falta o cliente ou o preço de venda de algum pedido.");
    customerId = cids[0];
    const cr = await qbo(conn, "GET", `customer/${customerId}`);
    email = (cr && cr.Customer && cr.Customer.PrimaryEmailAddr && cr.Customer.PrimaryEmailAddr.Address) || null;
  } else {
    email = (acc.billing_email && String(acc.billing_email).trim()) || await emailDoDono(orders[0].client_user_id);
    customerId = await clienteDaLoja(conn, acc, email);
  }
  const itemId = await itemCabinets(conn);
  const ids = orders.map((o) => o.id);
  const split = ehSplit(orders);

  // 11/12 (Matt: "50/50 não deve criar 2 invoices. É a mesma invoice com pagamento em 2 etapas,
  // isso é fundamental"): SEMPRE uma invoice só, com o valor inteiro já com o desconto. No 50/50 a
  // invoice leva a mensagem com a entrada e o saldo; a entrada é um pagamento PARCIAL dela.
  const linhasPri = montaLinhas(orders, itemId, "full");
  let pri = principalId ? await qboInvoice(conn, principalId) : null;
  pri = pri ? await trocaLinhas(conn, pri, linhasPri, split ? hoje() : undefined)
    : await criaInvoice(conn, customerId, email, linhasPri, orders, hoje(), split ? "50/50" : "");
  pri = await poeMemo50(conn, pri, split);
  const priLink = (await qboInvoice(conn, String(pri.Id)))?.InvoiceLink || null;
  await dbRpc("qbo_apply_invoice", { p_orders: ids, p_invoice_id: String(pri.Id), p_doc: pri.DocNumber || null, p_link: priLink, p_balance: Number(pri.Balance) || 0 });

  // saldo do 50/50
  const balId = Array.from(new Set(orders.map((o) => o.qbo_balance_invoice_id).filter(Boolean)))[0] || null;
  const bal: any = null; const balLink: string | null = null;
  if (balId) {
    // invoice do saldo antiga (o 50/50 fazia 2 invoices até 11/12): anula e desliga
    try { await qboVoidInvoice(conn, String(balId)); } catch (_e) { /* já anulada */ }
    await dbRpc("qbo_set_balance_invoice", { p_orders: ids, p_invoice_id: null, p_doc: null, p_link: null, p_balance: null });
  }
  await gravaTax(orders, taxDe(pri) + (bal ? taxDe(bal) : 0));
  const esperado = r2(orders.reduce((t, o) => t + (Number(o._liq) || 0) - (Number(o.pay_discount_amount) || 0), 0));
  return {
    invoice_id: String(pri.Id), doc_number: pri.DocNumber || null, link: priLink,
    balance_invoice_id: bal ? String(bal.Id) : null, balance_doc_number: bal ? bal.DocNumber || null : null, balance_link: balLink,
    total: r2((Number(pri.TotalAmt) || 0) + (bal ? Number(bal.TotalAmt) || 0 : 0)), tax: r2(taxDe(pri) + (bal ? taxDe(bal) : 0)),
    balance: Number(pri.Balance) || 0, expected: esperado, email,
    link_warning: priLink ? null : (email ? "O QuickBooks não devolveu link de pagamento (confira se o QuickBooks Payments está ativo)." : (direta ? "O cliente está sem e-mail no QuickBooks: ele não gera o link de pagamento." : "Sem e-mail na loja: o QuickBooks não gera o link de pagamento.")),
  };
}

const temPagamento = (o: any) => !!(o.paid_at || o.qbo_paid_at || o.pay_deposit_at || Number(o.amount_paid) > 0);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const servico = callerService(req);
    const quem = servico ? { ok: true, userId: null } : await callerAdmin(req);
    const body = await req.json().catch(() => null);
    const acao = (body && body.action) || "create";
    // "update" também pode vir do dono do pedido / dono-gerente-financeiro da loja (janela Pay)
    // 04/12: "create" também pelo dealer (dono do pedido / dono-gerente-financeiro da loja) — conferido mais abaixo
    if (!quem.ok && !((acao === "update" || acao === "create") && quem.userId)) return json(403, { error: "Só o administrador." });

    // ---------- clientes do QuickBooks: buscar e ligar à loja (só admin) ----------
    if (acao === "customers" || acao === "link_customer" || acao === "unlink_customer") {
      if (!quem.ok) return json(403, { error: "Só o administrador." });
      const c0 = await getConnection();
      if (!c0 || !c0.refresh_token || !c0.realm_id) return json(409, { error: "QuickBooks não está conectado.", code: "not_connected" });
      if (acao === "customers") {
        const q = String((body && body.q) || "").trim();
        // 08/12 (Matt: "puxar dropdown com todos os customers"): sem busca = TODOS os clientes
        // ativos, de 1000 em 1000 (até 10.000); a tela filtra enquanto digita.
        let lista: any[] = [];
        if (!q) {
          for (let pos = 1; pos <= 10000; pos += 1000) {
            const rp = await qboQuery(c0, `select Id, DisplayName, CompanyName, PrimaryEmailAddr, Active from Customer orderby DisplayName startposition ${pos} maxresults 1000`);
            const pg = rp.Customer || [];
            lista = lista.concat(pg);
            if (pg.length < 1000) break;
          }
        } else {
          const r = await qboQuery(c0, `select Id, DisplayName, CompanyName, PrimaryEmailAddr, Active from Customer where DisplayName like '%${qboStr(q)}%' orderby DisplayName maxresults 50`);
          lista = r.Customer || [];
        }
        if (q && !lista.length) { const r2 = await qboQuery(c0, `select Id, DisplayName, CompanyName, PrimaryEmailAddr, Active from Customer where CompanyName like '%${qboStr(q)}%' maxresults 50`); lista = r2.Customer || []; }
        return json(200, { customers: lista.map((x: any) => ({ id: String(x.Id), name: x.DisplayName, company: x.CompanyName || null, email: x.PrimaryEmailAddr ? x.PrimaryEmailAddr.Address : null })) });
      }
      const acc = String((body && body.account_id) || "");
      if (!UUID.test(acc)) return json(400, { error: "account_id inválido." });
      if (acao === "unlink_customer") { await dbRpc("qbo_link_customer", { p_account: acc, p_customer: "", p_name: "" }); return json(200, { ok: true }); }
      const cid = String((body && body.customer_id) || "").replace(/[^0-9]/g, "");
      if (!cid) return json(400, { error: "customer_id inválido." });
      const r = await qbo(c0, "GET", `customer/${cid}`);
      if (!r || !r.Customer) return json(404, { error: "Cliente não encontrado no QuickBooks." });
      await dbRpc("qbo_link_customer", { p_account: acc, p_customer: cid, p_name: String(r.Customer.DisplayName || "") });
      return json(200, { ok: true, customer: { id: cid, name: r.Customer.DisplayName } });
    }
    const ids: string[] = Array.isArray(body && body.order_ids) ? body.order_ids.filter((x: unknown) => typeof x === "string" && UUID.test(x as string)) : [];
    if (!ids.length || ids.length > 60) return json(400, { error: "order_ids inválido." });

    const conn = await getConnection();
    if (!conn || !conn.refresh_token || !conn.realm_id) return json(409, { error: "QuickBooks não está conectado.", code: "not_connected" });

    let orders = await dbGet(`orders?id=in.(${ids.join(",")})&select=${COLS}`);
    if (orders.length !== ids.length) return json(404, { error: "Pedido não encontrado." });

    if (!quem.ok) {
      for (const o of orders) {
        if (o.client_user_id === quem.userId) continue;
        const m = o.account_id ? await dbGet(`account_members?user_id=eq.${quem.userId}&account_id=eq.${o.account_id}&active=eq.true&role=in.(owner,manager,finance)&select=id`) : [];
        if (!m.length) return json(403, { error: "Pedido de outra conta." });
      }
    }

    // ---------- refaz conforme a forma de pagamento ----------
    if (acao === "update") {
      const invIds = Array.from(new Set(orders.map((o) => o.qbo_invoice_id || "")));
      if (invIds.length !== 1 || !invIds[0]) return json(400, { error: "Esses pedidos não têm (a mesma) invoice no QuickBooks." });
      // o grupo é a invoice inteira (todos os pedidos dela)
      orders = await dbGet(`orders?qbo_invoice_id=eq.${encodeURIComponent(invIds[0])}&select=${COLS}`);
      // 11/12 (870): pagamento lançado SÓ no portal (amount_paid) não trava refazer a invoice — o que
      // trava é pagamento que já está no QuickBooks (a invoice lá com qualquer valor recebido).
      if (orders.some((o) => o.paid_at || o.qbo_paid_at || o.pay_deposit_at)) return json(400, { error: "Já tem pagamento nessa invoice: não muda mais." });
      for (const id of Array.from(new Set(orders.flatMap((o) => [o.qbo_invoice_id, o.qbo_balance_invoice_id]).filter(Boolean))) as string[]) {
        const iq = await qboInvoice(conn, id);
        if (iq && r2(Number(iq.TotalAmt) || 0) - r2(Number(iq.Balance) || 0) > 0.005) return json(400, { error: `A invoice ${iq.DocNumber || id} já tem pagamento no QuickBooks: não muda mais.` });
      }
      const r = await refazGrupo(conn, orders, invIds[0]);
      return json(200, { ok: true, updated: true, ...r });
    }

    // ---------- relê saldos (reserva do webhook) ----------
    if (acao === "sync") {
      const inv = orders.flatMap((o) => [o.qbo_invoice_id, o.qbo_balance_invoice_id]).filter(Boolean);
      const feitos = await syncInvoices(conn, inv as string[]);
      return json(200, { ok: true, invoices: feitos });
    }

    // ---------- registra o pagamento no QuickBooks ----------
    if (acao === "pay") {
      const part = String(body.part || "auto");
      const alvo: string[] = [];
      for (const o of orders) {
        if (part === "deposit" || part === "auto" || part === "full") if (o.qbo_invoice_id) alvo.push(o.qbo_invoice_id);
        if (part === "balance" || part === "full" || (part === "auto" && o.pay_deposit_at)) if (o.qbo_balance_invoice_id) alvo.push(o.qbo_balance_invoice_id);
      }
      const unicos = Array.from(new Set(alvo));
      if (!unicos.length) return json(400, { error: "Esses pedidos não têm invoice no QuickBooks." });
      const itens: { invoiceId: string; amount: number }[] = [];
      let cliente = "";
      for (const id of unicos) {
        const inv = await qboInvoice(conn, id);
        if (!inv || !(Number(inv.Balance) > 0)) continue;
        cliente = cliente || String(inv.CustomerRef && inv.CustomerRef.value);
        // 11/12: 50/50 numa invoice só — "deposit" (ou "auto" sem entrada) paga só o que falta pra 50%
        let v = Number(inv.Balance);
        const dela = orders.filter((o) => o.qbo_invoice_id === String(inv.Id) && !o.qbo_balance_invoice_id);
        if (dela.some((o) => o.pay_plan === "split") && (part === "deposit" || (part === "auto" && !dela.some((o) => o.pay_deposit_at)))) {
          const tot = r2(Number(inv.TotalAmt) || 0);
          v = r2(v - (tot - r2(tot / 2)));
          if (!(v > 0)) continue;   // entrada já paga
        }
        itens.push({ invoiceId: String(inv.Id), amount: v });
      }
      if (!itens.length) { const f = await syncInvoices(conn, unicos); return json(200, { ok: true, nothing: true, invoices: f }); }
      const payId = await qboReceivePayment(conn, cliente, itens, { date: body.date || undefined, ref: body.ref || undefined, note: "Legno portal" });
      const feitos = await syncInvoices(conn, unicos);
      return json(200, { ok: true, payment_id: payId, amount: r2(itens.reduce((t, i) => t + i.amount, 0)), invoices: feitos });
    }

    // ---------- deixa o QuickBooks igual ao pagamento lançado à mão no portal ----------
    // 11/12 (Matt: "você pode atualizar o QuickBooks quando eu lanço manual?"). O alvo é o total
    // lançado no portal (soma de amount_paid de TODOS os pedidos da invoice, lido do banco). Lança no
    // QuickBooks só a DIFERENÇA entre esse alvo e o que o QuickBooks já tem pago — rodar 2 vezes não
    // lança 2 vezes. Nunca tira pagamento do QuickBooks: se lá tem mais pago que no portal, só avisa.
    if (acao === "pay_to") {
      // 23/12 (428): não existe mais pagamento digitado no portal; o caminho é só QuickBooks → portal
      return json(410, { error: "O portal é um espelho do QuickBooks: lance o pagamento lá." });
      if (!quem.ok) return json(403, { error: "Só o administrador." });
      const invIds = Array.from(new Set(orders.flatMap((o) => [o.qbo_invoice_id, o.qbo_balance_invoice_id]).filter(Boolean))) as string[];
      if (!invIds.length) return json(200, { ok: true, nothing: true, reason: "sem invoice no QuickBooks" });
      const principais = Array.from(new Set(orders.map((o) => o.qbo_invoice_id).filter(Boolean))) as string[];
      const todos = await dbGet(`orders?qbo_invoice_id=in.(${principais.map(encodeURIComponent).join(",")})&select=id,amount_paid`);
      const alvoPago = r2(todos.reduce((t: number, o: any) => t + (Number(o.amount_paid) || 0), 0));
      const invs: any[] = [];
      for (const id of [...principais, ...invIds.filter((x) => !principais.includes(x))]) { const inv = await qboInvoice(conn, id); if (inv) invs.push(inv); }
      const jaPago = r2(invs.reduce((t, i) => t + (Number(i.TotalAmt) || 0) - (Number(i.Balance) || 0), 0));
      let falta = r2(alvoPago - jaPago);
      if (falta < -0.005) return json(200, { ok: true, nothing: true, warning: `O QuickBooks já tem $${jaPago.toFixed(2)} pago, mais que o lançado no portal ($${alvoPago.toFixed(2)}). Nada foi mudado lá.` });
      if (falta <= 0.005) return json(200, { ok: true, nothing: true, reason: "o QuickBooks já estava igual", paid_qbo: jaPago });
      const itens: { invoiceId: string; amount: number }[] = [];
      let cliente = "";
      for (const inv of invs) {
        const b = r2(Number(inv.Balance) || 0);
        if (!(b > 0) || !(falta > 0.005)) continue;
        const v = r2(Math.min(b, falta));
        cliente = cliente || String(inv.CustomerRef && inv.CustomerRef.value);
        itens.push({ invoiceId: String(inv.Id), amount: v });
        falta = r2(falta - v);
      }
      if (!itens.length) return json(200, { ok: true, nothing: true, reason: "invoice já quitada no QuickBooks" });
      const payId = await qboReceivePayment(conn, cliente, itens, { date: body.date || undefined, ref: body.ref || undefined, note: "Legno portal — manual payment" });
      const feitos = await syncInvoices(conn, invIds);
      return json(200, { ok: true, payment_id: payId, amount: r2(itens.reduce((t, i) => t + i.amount, 0)), left_over: falta > 0.005 ? falta : 0, invoices: feitos });
    }

    // ---------- anula (30 dias sem pagamento) ----------
    if (acao === "void") {
      const out: any[] = [];
      const invs = new Set<string>();
      for (const o of orders) {
        if (temPagamento(o) || o.finance_released_at) { out.push({ id: o.id, skip: "tem pagamento ou liberação" }); continue; }
        if (o.qbo_invoice_id) invs.add(o.qbo_invoice_id);
        if (o.qbo_balance_invoice_id) invs.add(o.qbo_balance_invoice_id);
      }
      // 23/12: com o espelho (428) o pago parcial só existe no QuickBooks. Tem qualquer valor pago lá = não anula.
      const comPago = new Set<string>();
      for (const id of Array.from(invs)) {
        const iq = await qboInvoice(conn, id);
        if (iq && r2(Number(iq.TotalAmt) || 0) - r2(Number(iq.Balance) || 0) > 0.005) { comPago.add(id); invs.delete(id); out.push({ invoice: id, skip: "tem pagamento no QuickBooks" }); }
      }
      for (const id of invs) { try { await qboVoidInvoice(conn, id); } catch (e) { out.push({ invoice: id, error: (e as Error).message }); } }
      for (const o of orders) {
        if (temPagamento(o) || o.finance_released_at || comPago.has(o.qbo_invoice_id) || comPago.has(o.qbo_balance_invoice_id)) continue;
        const r = await dbRpc("qbo_drop_unpaid_order", { p_order: o.id });
        out.push({ id: o.id, result: r });
      }
      return json(200, { ok: true, voided: Array.from(invs), orders: out });
    }

    // ---------- lembrete (o QuickBooks reenvia a invoice) ----------
    if (acao === "remind") {
      const invs = new Set<string>();
      for (const o of orders) { if (o.qbo_invoice_id && !temPagamento(o)) invs.add(o.qbo_invoice_id); if (o.qbo_balance_invoice_id && o.pay_deposit_at && !o.paid_at) invs.add(o.qbo_balance_invoice_id); }
      for (const id of invs) await qboSendInvoice(conn, id);
      if (body.mark === "reminder7" || body.mark === "reminder20") await dbRpc("qbo_mark_order", { p_orders: ids, p_what: body.mark, p_value: null });
      return json(200, { ok: true, sent: Array.from(invs) });
    }

    // ---------- cria / acrescenta (a invoice da pasta) ----------
    // 10/12 (migration 403, Matt: "não fui eu que criei essa invoice, não sei quem"): grava quem gerou
    const marca = async (lista: string[]) => {
      if (!quem.userId || !lista.length) return;
      try { await dbRpc("qbo_set_invoice_creator", { p_orders: lista, p_user: quem.userId }); } catch (_e) { /* sem a 403 */ }
    };
    if (orders.some((o) => !["approved", "paid", "delivered"].includes(o.status))) return json(400, { error: "A invoice só sai de pedido já aprovado." });
    // 23/12 (430): mostruário / assistência / protótipo não tem cobrança. Sem a 430 a consulta falha e segue.
    try { if ((await dbGet(`orders?id=in.(${ids.join(",")})&no_charge_type=not.is.null&select=id`)).length) return json(400, { error: "Tem pedido marcado como sem cobrança (mostruário, assistência ou protótipo). Ele não entra em invoice." }); } catch (_e) { /* sem a 430 */ }
    const lojas = Array.from(new Set(orders.map((o) => o.account_id || "")));
    if (lojas.length !== 1 || !lojas[0]) return json(400, { error: "Os pedidos precisam estar na mesma loja (e nenhum sem loja)." });
    // 03/12 (Matt: "pra gerar invoice tem que estar na pasta"): todos na MESMA pasta (a do pedido, 367, ou a do projeto)
    {
      let fo: any[] = [];
      try { fo = await dbGet(`orders?id=in.(${ids.join(",")})&select=id,client_folder,source_project_id`); } catch (_e) { fo = orders.map((o) => ({ id: o.id, client_folder: null, source_project_id: o.source_project_id })); }
      const pids = fo.map((x) => x.source_project_id).filter(Boolean);
      const pj = pids.length ? await dbGet(`user_projects?id=in.(${pids.join(",")})&select=id,client_folder`) : [];
      const pjF: Record<string, string> = {}; pj.forEach((x: any) => { pjF[x.id] = x.client_folder || ""; });
      const pastas = new Set(fo.map((x) => String(x.client_folder || pjF[x.source_project_id] || "").trim()));
      if (pastas.has("")) return json(400, { error: "Coloque os pedidos numa pasta antes de gerar a invoice (a invoice é feita por pasta)." });
      if (pastas.size > 1) return json(400, { error: "Os pedidos estão em pastas diferentes. A invoice é feita por pasta." });
    }
    const direta = await lojaDireta(lojas[0]);
    if (direta && !quem.ok) return json(403, { error: "Nesta loja a invoice vai direto pro cliente final: quem gera é a fábrica." });
    if (!direta && body.direct) return json(400, { error: "Venda direta só na loja da fábrica." });
    const jaTem = Array.from(new Set(orders.map((o) => o.qbo_invoice_id).filter(Boolean))) as string[];
    if (jaTem.length > 1) return json(400, { error: "Esses pedidos já estão em invoices diferentes no QuickBooks." });
    if (jaTem.length === 1) {
      // pedidos novos entram na invoice da pasta — se ela ainda não tem nenhum pagamento (regra A, 03/12)
      const grupo = await dbGet(`orders?qbo_invoice_id=eq.${encodeURIComponent(jaTem[0])}&select=${COLS}`);
      const novos = orders.filter((o) => !o.qbo_invoice_id);
      if (!novos.length) {
        const inv = await qboInvoice(conn, jaTem[0]);
        if (inv) {
          await dbRpc("qbo_apply_invoice", { p_orders: grupo.map((o: any) => o.id), p_invoice_id: String(inv.Id), p_doc: inv.DocNumber || null, p_link: inv.InvoiceLink || null, p_balance: Number(inv.Balance) || 0 });
          await syncInvoices(conn, [jaTem[0], ...grupo.map((o: any) => o.qbo_balance_invoice_id).filter(Boolean)]);
          return json(200, { ok: true, existing: true, invoice_id: String(inv.Id), doc_number: inv.DocNumber || null, link: inv.InvoiceLink || null, total: Number(inv.TotalAmt) || 0, tax: taxDe(inv), balance: Number(inv.Balance) || 0, expected: null });
        }
      }
      if (grupo.some(temPagamento)) {
        // a da pasta já tem pagamento: os novos saem numa invoice nova só deles
        if (direta) await gravaVendaDireta(conn, novos, body.direct, null);
        const r = await refazGrupo(conn, novos, null);
        await marca(novos.map((o: any) => o.id));
        return json(200, { ok: true, new_invoice_for_new_orders: true, ...r });
      }
      if (direta) await gravaVendaDireta(conn, novos, body.direct, (grupo.find((o: any) => o.invoice_customer_id) || {}).invoice_customer_id || null);
      const todos = [...grupo, ...novos];
      // os novos herdam a forma de pagamento escolhida pro grupo (o desconto vem de order_choose_payment)
      const r = await refazGrupo(conn, todos, jaTem[0]);
      await marca(novos.map((o: any) => o.id));
      return json(200, { ok: true, added: novos.length, ...r });
    }
    if (direta) await gravaVendaDireta(conn, orders, body.direct, null);
    const r = await refazGrupo(conn, orders, null);
    await marca(orders.map((o: any) => o.id));
    return json(200, { ok: true, ...r });
  } catch (e) {
    const msg = (e as Error).message || String(e);
    try { await dbUpsertConnection({ last_error: msg.slice(0, 400) }); } catch (_e) { /* só registro */ }
    return json(500, { error: msg });
  }
});
