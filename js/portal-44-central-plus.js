// ============================================================
// CENTRAL DE PEDIDOS — etiqueta/ambiente/obra na linha, liberar na linha,
// preço tabela/desconto/líquido, PERDIDOS, MAPA das obras e REDE (coluna LOJA)
// (20/11/2026, Etapa 3; migrations 306–308)
// ============================================================
// Matt, 20/11: "quero que na central de pedidos o pedido entre já com o
// cadastro dele pra todos os pedidos, ele só digita o nome do PO que ele
// deseja, ambiente e endereço da obra. quero um mapa em uma aba separada
// mostrando todas as obras com pinos com legendas por status. Quero eu como
// administrador fábrica... ver um campo novo LOJA com cada loja cadastrada.
// quero que na central ele libere o pedido com botão na própria central...
// 'nome da etiqueta (que é o PO que vai aparecer na etiqueta...)'. quero que
// o preço mostre de fábrica tabela e valor com desconto e valor em % do
// desconto aplicado." + "acrescenta perdido (motivos)".
//
// O QUE ACRESCENTA NA CENTRAL (a de pastas, modo central do portal-09):
//   1. Embaixo de cada pedido da pasta aberta: Nome da etiqueta (PO) ·
//      Ambiente · Endereço da obra (com sugestão enquanto digita) — grava ao
//      sair do campo — e TABELA | DESCONTO % | COM DESCONTO. Pedido pendente
//      ganha o botão "Liberar pra fábrica" (aprova na hora; o cadastro vem da
//      empresa, só exige etiqueta e endereço).
//   2. Aba PERDIDOS + "Marcar como perdido" (com motivo) em cada projeto ou
//      pasta em construção; "Reabrir" na aba Perdidos.
//   3. Aba MAPA: um pino por obra, cor pela etapa, legenda clicável.
//   4. Aba LOJAS (quem tem algo abaixo: fábrica, distribuidor, dono com
//      equipe): todos os pedidos que eu enxergo, com a coluna LOJA, filtros e
//      os 3 preços. Admin libera produção/coleta na própria linha.
//
// NÃO EDITA o portal-09: embrulha cuAfterRender (desenho), cuRows (tira os
// perdidos das outras abas) e mpLoad (zera os caches daqui). po_name JÁ é o
// que sai na etiqueta (erp/js/machine-export.js e etiqueta-modulo.js).
// Endereço → coordenada e sugestões: Photon (OpenStreetMap, grátis, sem
// chave). Mapa: Leaflet (CDN, baixado só ao abrir a aba).
//
// EM TESTE: CX_SO_ADMIN = true (só administrador). Liberar: false — e a
// Central unificada do portal-09 também precisa estar liberada (CU_SO_ADMIN).
// Sem a migration 306 este arquivo não faz nada, sem barulho.
//
// Carregado depois do portal-43.

// 30/11 (Matt: "segura a invoice automática, já tenho a numeração do QuickBooks
// e não quero recomeçar"): true = o portal NÃO gera mais número INV-… nem invoice
// HTML. A fábrica sobe o PDF do QuickBooks (com o número dele) e cola o link de
// pagamento. Botão QB (criar invoice no QuickBooks) e escolha de forma com
// desconto (Pay) ficam desligados. Voltar ao automático: false.
const CX_INVOICE_MANUAL = true;
const CX_SO_ADMIN = false; // 23/11: LIBERADO pros dealers (Matt: "libera a central order e my company pros dealers")
const CX_PHOTON = 'https://photon.komoot.io/api/';
const CX_LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet';
const CX_STAGES = ['wait', 'pay', 'prod', 'ready', 'done'];
const CX_NET_STAGES = ['build', 'wait', 'pay', 'prod', 'ready', 'done'];
const CX_COLORS = { build: '#a8a29a', wait: '#c58a2b', pay: '#7b6fd0', prod: '#2d7fc1', ready: '#12a37f', done: '#6b7280' };
const cxState = {
  off: false, view: '', extra: {}, extraFor: '', extraBusy: false, lost: {}, lostLoaded: false, lostBusy: false,
  acc: null, accLoaded: false, sug: {}, sugTimer: null, saving: {}, msg: {}, scope: null, scopeBusy: false,
  net: { fab: false, own: false, hoje: false, periodo: '', gstatus: '', loja: '', user: '', cliente: '', cli: '', etapa: 'build', q: '' }, netInit: false, colScroll: {}, accNames: {}, totalsFor: -1, colQ: { loja: '', user: '', cliente: '', cli: '' }, colOpen: '', draft: {}, hasNet: null, mapEl: null, map: null, mapLayer: null, mapHide: {}, geoBusy: false
};

function cxOn() {
  if (cxState.off) return false;
  if (!CX_SO_ADMIN) return true;
  return window.LEGNO_IS_ADMIN === true || (typeof mpAdminCache !== 'undefined' && mpAdminCache === true);
}
function cxAdmin() { return window.LEGNO_IS_ADMIN === true || (typeof mpAdminCache !== 'undefined' && mpAdminCache === true); }

const CX_TXT = {
  pt: {
    po: 'Nome da etiqueta (PO)', po_ph: 'como você quer achar na obra', room: 'Ambiente', room_ph: 'Cozinha, Master bath…', addr: 'Endereço da obra', addr_ph: 'rua, número, cidade, estado',
    list: 'Tabela', disc: 'Desconto', net: 'Com desconto', release: 'Liberar pra fábrica', releasing: 'Liberando…',
    need: 'Preencha o nome da etiqueta e o endereço da obra pra liberar.', confirm: 'Liberar o pedido "{po}" pra fábrica? Depois de liberado ele não pode mais ser alterado.',
    saved: 'salvo', released: 'Pedido liberado pra fábrica.', frozen: 'preço congelado na aprovação',
    t_lost: 'Perdidos', t_map: 'Mapa', t_net: 'Lojas',
    lost_mark: 'Marcar como perdido', lost_reopen: 'Reabrir projeto', lost_info: 'Perdido em {d} — {r}', lost_empty: 'Nenhum projeto perdido.',
    sv_title: 'Loja e PO do projeto', sv_hint: 'Projeto feito pela fábrica precisa ficar numa loja.', sv_store: 'Loja', sv_pick: '— escolha a loja —', sv_po: 'Nome da PO (sai na etiqueta)', sv_ok: 'Salvar', sv_cancel: 'Cancelar', sv_need: 'Escolha a loja e digite o nome da PO.', mv_change: 'trocar loja', mv_all: 'Passar os {n} pedidos desta lista pra…', mv_new: '+ Nova loja…', mv_new_q: 'Nome da nova loja (ex.: Legno Distribuição Orlando):', mv_confirm: 'Passar {n} pedido(s) pra "{loja}"?', s_build: 'Projeto em construção', tag_proj: 'projeto', est: 'est.', est_tip: 'Valor estimado do projeto (ainda não é pedido)', s_wait: 'Aguardando aprovação', s_pay: 'Aguardando liberação', s_prod: 'Em produção', s_ready: 'Liberado pra coleta', s_done: 'Entregue',
    map_none: 'Nenhuma obra com endereço localizado ainda.', map_locate: 'Localizar {n} endereço(s) no mapa', map_locating: 'Localizando… {i}/{n}', map_missing: '{n} pedido(s) sem endereço', loading: 'Carregando…',
    map_fail: 'Não deu pra carregar o mapa (sem internet pro mapa?).', open: 'Abrir pedido',
    c_no: 'Nº', c_store: 'Loja', c_po: 'Etiqueta (PO)', c_room: 'Ambiente', c_city: 'Obra', c_stage: 'Etapa', c_date: 'Data', c_who: 'Quem',
    col_factory: 'Fábrica', col_dealer: 'Dealer', col_seller: 'Vendedor', col_client: 'PO', col_cli: 'Cliente', no_po: '— sem PO —', col_all: 'Todos', col_find: 'buscar…', back_folders: '‹ Minhas pastas', today: 'Atualizados hoje', today_at: 'hoje', fl_all: 'Todos', fl_7: 'Últimos 7 dias', fl_30: 'Últimos 30 dias', fl_asc: 'Ordenar ↑', fl_desc: 'Ordenar ↓', fl_clear: 'Limpar filtros', lay_pastas: 'Ver por pastas', lay_lista: 'Ver lista numerada', c_item: 'Projeto / PO', col_pick: 'escolha à esquerda', matriz: 'Matriz', no_client: '— sem cliente —', f_all_stores: 'Todas as lojas', f_all_stages: 'Todas as etapas', f_search: 'Buscar PO, ambiente, endereço…', no_store: '— sem loja —', net_none: 'Nenhum pedido.',
    rel_prod: 'Liberar produção', rel_pick: 'Liberar coleta', rel_prod_q: 'Liberar o pedido {n} pra PRODUÇÃO?', rel_pick_q: 'Liberar o pedido {n} pra COLETA?', rel_done: 'Marcar entregue', rel_done_q: 'Marcar o pedido {n} como ENTREGUE (coletado)?\n\nEle sai de "Pronto pra coleta" e vai pra Entregue.', totals: '{n} pedido(s) · tabela {l} · com desconto {v}', fab_net: 'Fábrica c/ desc.', sale: 'Venda ao cliente', sum: 'Total ({n})'
  },
  en: {
    po: 'Label name (PO)', po_ph: 'how you will find it on site', room: 'Room', room_ph: 'Kitchen, Master bath…', addr: 'Job site address', addr_ph: 'street, number, city, state',
    list: 'List', disc: 'Discount', net: 'Net', release: 'Release to factory', releasing: 'Releasing…',
    need: 'Fill in the label name and the job site address to release.', confirm: 'Release order "{po}" to the factory? Once released it can no longer be changed.',
    saved: 'saved', released: 'Order released to the factory.', frozen: 'price frozen at approval',
    t_lost: 'Lost', t_map: 'Map', t_net: 'Stores',
    lost_mark: 'Mark as lost', lost_reopen: 'Reopen project', lost_info: 'Lost on {d} — {r}', lost_empty: 'No lost projects.',
    sv_title: 'Project store and PO', sv_hint: 'A project made by the factory must belong to a store.', sv_store: 'Store', sv_pick: '— choose the store —', sv_po: 'PO name (goes on the label)', sv_ok: 'Save', sv_cancel: 'Cancel', sv_need: 'Choose the store and type the PO name.', mv_change: 'change store', mv_all: 'Move the {n} orders in this list to…', mv_new: '+ New store…', mv_new_q: 'Name of the new store (e.g. Legno Distribution Orlando):', mv_confirm: 'Move {n} order(s) to "{loja}"?', s_build: 'Project in design', tag_proj: 'project', est: 'est.', est_tip: 'Estimated project value (not an order yet)', s_wait: 'Waiting approval', s_pay: 'Waiting release', s_prod: 'In production', s_ready: 'Ready for pickup', s_done: 'Delivered',
    map_none: 'No job site located yet.', map_locate: 'Locate {n} address(es) on the map', map_locating: 'Locating… {i}/{n}', map_missing: '{n} order(s) with no address', loading: 'Loading…',
    map_fail: 'Could not load the map.', open: 'Open order',
    c_no: 'No.', c_store: 'Store', c_po: 'Label (PO)', c_room: 'Room', c_city: 'Job site', c_stage: 'Stage', c_date: 'Date', c_who: 'Who',
    col_factory: 'Factory', col_dealer: 'Dealer', col_seller: 'Salesperson', col_client: 'PO', col_cli: 'Client', no_po: '— no PO —', col_all: 'All', col_find: 'search…', back_folders: '‹ My folders', today: 'Updated today', today_at: 'today', fl_all: 'All', fl_7: 'Last 7 days', fl_30: 'Last 30 days', fl_asc: 'Sort ↑', fl_desc: 'Sort ↓', fl_clear: 'Clear filters', lay_pastas: 'View as folders', lay_lista: 'View numbered list', c_item: 'Project / PO', col_pick: 'pick on the left', matriz: 'Headquarters', no_client: '— no client —', f_all_stores: 'All stores', f_all_stages: 'All stages', f_search: 'Search PO, room, address…', no_store: '— no store —', net_none: 'No orders.',
    rel_prod: 'Release production', rel_pick: 'Release pickup', rel_prod_q: 'Release order {n} to PRODUCTION?', rel_pick_q: 'Release order {n} for PICKUP?', rel_done: 'Mark delivered', rel_done_q: 'Mark order {n} as DELIVERED (picked up)?\n\nIt leaves "Ready for pickup" and goes to Delivered.', totals: '{n} order(s) · list {l} · net {v}', fab_net: 'Factory net', sale: 'Client price', sum: 'Total ({n})'
  },
  es: {
    po: 'Nombre de etiqueta (PO)', po_ph: 'cómo lo encontrará en la obra', room: 'Ambiente', room_ph: 'Cocina, baño principal…', addr: 'Dirección de la obra', addr_ph: 'calle, número, ciudad, estado',
    list: 'Lista', disc: 'Descuento', net: 'Con descuento', release: 'Liberar a fábrica', releasing: 'Liberando…',
    need: 'Complete el nombre de etiqueta y la dirección de la obra para liberar.', confirm: '¿Liberar el pedido "{po}" a la fábrica? Después no se puede modificar.',
    saved: 'guardado', released: 'Pedido liberado a la fábrica.', frozen: 'precio congelado en la aprobación',
    t_lost: 'Perdidos', t_map: 'Mapa', t_net: 'Tiendas',
    lost_mark: 'Marcar como perdido', lost_reopen: 'Reabrir proyecto', lost_info: 'Perdido el {d} — {r}', lost_empty: 'Ningún proyecto perdido.',
    sv_title: 'Tienda y PO del proyecto', sv_hint: 'Un proyecto hecho por la fábrica debe pertenecer a una tienda.', sv_store: 'Tienda', sv_pick: '— elija la tienda —', sv_po: 'Nombre de la PO (va en la etiqueta)', sv_ok: 'Guardar', sv_cancel: 'Cancelar', sv_need: 'Elija la tienda y escriba el nombre de la PO.', mv_change: 'cambiar tienda', mv_all: 'Pasar los {n} pedidos de esta lista a…', mv_new: '+ Nueva tienda…', mv_new_q: 'Nombre de la nueva tienda:', mv_confirm: '¿Pasar {n} pedido(s) a "{loja}"?', s_build: 'Proyecto en desarrollo', tag_proj: 'proyecto', est: 'est.', est_tip: 'Valor estimado del proyecto (aún no es pedido)', s_wait: 'Esperando aprobación', s_pay: 'Esperando liberación', s_prod: 'En producción', s_ready: 'Listo para retiro', s_done: 'Entregado',
    map_none: 'Ninguna obra ubicada todavía.', map_locate: 'Ubicar {n} dirección(es) en el mapa', map_locating: 'Ubicando… {i}/{n}', map_missing: '{n} pedido(s) sin dirección', loading: 'Cargando…',
    map_fail: 'No se pudo cargar el mapa.', open: 'Abrir pedido',
    c_no: 'Nº', c_store: 'Tienda', c_po: 'Etiqueta (PO)', c_room: 'Ambiente', c_city: 'Obra', c_stage: 'Etapa', c_date: 'Fecha', c_who: 'Quién',
    col_factory: 'Fábrica', col_dealer: 'Dealer', col_seller: 'Vendedor', col_client: 'PO', col_cli: 'Cliente', no_po: '— sin PO —', col_all: 'Todos', col_find: 'buscar…', back_folders: '‹ Mis carpetas', today: 'Actualizados hoy', today_at: 'hoy', fl_all: 'Todos', fl_7: 'Últimos 7 días', fl_30: 'Últimos 30 días', fl_asc: 'Ordenar ↑', fl_desc: 'Ordenar ↓', fl_clear: 'Limpiar filtros', lay_pastas: 'Ver por carpetas', lay_lista: 'Ver lista numerada', c_item: 'Proyecto / PO', col_pick: 'elija a la izquierda', matriz: 'Matriz', no_client: '— sin cliente —', f_all_stores: 'Todas las tiendas', f_all_stages: 'Todas las etapas', f_search: 'Buscar PO, ambiente, dirección…', no_store: '— sin tienda —', net_none: 'Ningún pedido.',
    rel_prod: 'Liberar producción', rel_pick: 'Liberar retiro', rel_prod_q: '¿Liberar el pedido {n} a PRODUCCIÓN?', rel_pick_q: '¿Liberar el pedido {n} para RETIRO?', rel_done: 'Marcar entregado', rel_done_q: '¿Marcar el pedido {n} como ENTREGADO (retirado)?\n\nSale de "Listo para retiro" y pasa a Entregado.', totals: '{n} pedido(s) · lista {l} · con descuento {v}', fab_net: 'Fábrica c/ desc.', sale: 'Venta al cliente', sum: 'Total ({n})'
  }
};
// ORIGEM DO PEDIDO (27/11, migration 352, Matt: "preciso uma coluna a mais em orders, mostrando
// LEGNO STUDIO ou PROMOB"). Pedido PROMOB = orders.order_type 'promob' (importado do XML, portal-52).
Object.assign(CX_TXT.pt, { c_origin: 'Origem' }); Object.assign(CX_TXT.en, { c_origin: 'Source' }); Object.assign(CX_TXT.es, { c_origin: 'Origen' });
const CX_ORIGENS = { studio: 'LEGNO STUDIO', promob: 'PROMOB' };
function cxOrigem(o) { return o && o.order_type === 'promob' ? 'promob' : 'studio'; }
function cxOrigemHtml(o) { const k = cxOrigem(o); return '<span class="cx-orig cx-orig-' + k + '">' + CX_ORIGENS[k] + '</span>'; }
function cxLang() { try { const l = (typeof I18n !== 'undefined' && I18n.getLanguage) ? I18n.getLanguage() : 'en'; return CX_TXT[l] ? l : 'en'; } catch (e) { return 'en'; } }
function cT(k, vars) {
  let s = CX_TXT[cxLang()][k]; if (s == null) s = CX_TXT.en[k]; if (s == null) s = k;
  if (vars) Object.keys(vars).forEach((v) => { s = s.split('{' + v + '}').join(vars[v] == null ? '' : vars[v]); });
  return s;
}
function cEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function cMoney(v) { return '$' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function cDate(d) { if (!d) return '—'; const x = new Date(d); return isNaN(x) ? '—' : x.toLocaleDateString(cxLang() === 'pt' ? 'pt-BR' : cxLang() === 'es' ? 'es' : 'en-US', { year: '2-digit', month: 'short', day: '2-digit' }); }
function cxMe() { return (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : null; }
// VENDEDOR SÓ VÊ O PREÇO FINAL (21/11, Matt: "o vendedor não pode enxergar
// nenhuma margem, ele só vê o preço final"): pra cxSeller() nenhuma coluna de
// tabela, desconto, líquido de fábrica, tax ou total da invoice — só UMA
// coluna "Client price" (o._v = custo da loja × margem dele + extras). Nunca
// mostrar pra vendedor: o._l, o._d, o._n, o._tx, o._it, % de margem.
function cxSeller() { return typeof isSellerAccount === 'function' && isSellerAccount(); }
// STATUS COLORIDO do pedido (etiquetas .mp-chip do css/style.css, as do painel
// antigo): wait = Waiting approval · pay = Waiting release · prod = Scheduled
// (liberado, sem lote) → In Production (em lote) [+ barra Packing n%] → Packed ·
// release pickup (tudo embalado) · ready = Ready for pickup · done = Completed.
function cxProdInfo(o) {
  const s = cxState.scope || {};
  const t = (s.track || {})[o.id]; const pc = (s.pieces || {})[o.id];
  let pct = null; let tip = '';
  if (pc && Number(pc.total) > 0 && Number(pc.feitas) > 0) { pct = Math.min(1, Number(pc.feitas) / Number(pc.total)); tip = Math.min(Number(pc.feitas), Number(pc.total)) + '/' + Number(pc.total); }
  else if (t && Number(t.n_volumes) > 0 && Number(t.n_embalados) > 0) { pct = Math.min(1, Number(t.n_embalados) / Number(t.n_volumes)); tip = Number(t.n_embalados) + '/' + Number(t.n_volumes); }
  const embalado = (t && Number(t.n_volumes) > 0 && Number(t.n_embalados) === Number(t.n_volumes)) || (pc && Number(pc.total) > 0 && Number(pc.feitas) >= Number(pc.total));
  return { lote: !!(t && t.batch_code), pct, tip, embalado: !!embalado };
}
// Nº DO LOTE (22/11, Matt: "eu quero saber número do lote quando entrar em
// lote"): etiqueta LT-… ao lado do status e na ficha do ▾. Só pra fábrica.
function cxLoteDe(o) { const t = ((cxState.scope || {}).track || {})[o.id]; return (t && t.batch_code) || ''; }
// 22/11 (Matt: "deixa o lote só quando abrir a tela pra baixo"): o nº do lote
// NÃO vai mais ao lado do status — fica só na linha "Lote" do ▾.
// COLETADO SEM PAGAR (23/12, Matt: "um aviso bem grande... COLETADO, em caixa alta e vermelho, pra saber que
// o pagamento está pendente mesmo"). Todos veem, dealer também (Matt, 23/12).
function cxColetadoDevendo(o) { return !!o && !o._proj && o.status === 'delivered' && o._s === 'ready' && !cxInvTeste(o); }
function cxColetadoHtml(n, tot, classe) {
  const L = cxLang();
  const rot = { pt: 'COLETADO', es: 'RETIRADO' }[L] || 'PICKED UP';
  const tip = { pt: 'Já saiu da fábrica e o pagamento está pendente', es: 'Ya salió de la fábrica y el pago está pendiente' }[L] || 'Left the factory with payment pending';
  return '<span class="' + (classe || '') + '" title="' + cEsc(tip) + '" style="display:inline-block;color:#d00000;font-size:20px;line-height:1.1;font-weight:800;letter-spacing:.5px;white-space:nowrap;vertical-align:middle;background:none;border:0;padding:0;max-width:none;overflow:visible">'
    + cEsc(rot) + (tot > n ? ' <span style="font-size:13px">' + n + '/' + tot + '</span>' : '') + '</span>';
}
function cxStatusHtml(o) {
  const L = cxLang();
  const nc = o && o.no_charge_type ? ' <span class="mp-chip" style="background:#ece7f5;color:#4b3a78" title="' + cEsc(ncT('tip')) + '">' + cEsc(ncT(o.no_charge_type)) + '</span>' : '';
  // coletado mas com saldo (03/12): continua em Factory Orders com o selo certo
  let h = cxColetadoDevendo(o) ? cxColetadoHtml(1, 1) : o && o.status === 'delivered' && o._s === 'ready'
    ? '<span class="mp-chip pr-ready" title="' + cEsc({ pt: 'Coletado, mas a invoice ainda tem saldo', es: 'Retirado, pero la factura aún tiene saldo' }[L] || 'Picked up, but the invoice still has a balance') + '">' + cEsc({ pt: 'Coletado · saldo aberto', es: 'Retirado · saldo pendiente' }[L] || 'Picked up · balance due') + '</span>'
    : cxStatusHtml0(o);
  h += nc;
  // COLETA com fotos/rubrica/PDF (migration 383, app do celular)
  const pk = o && cxState.scope && cxState.scope.pickups && cxState.scope.pickups[o.id];
  if (pk) h += ' <button type="button" class="cx-pkbtn" data-pickup="' + cEsc(pk.id) + '" title="' + cEsc(({ pt: 'Coleta: fotos, rubrica e PDF', es: 'Retiro: fotos, firma y PDF' }[L] || 'Pickup: photos, signature and PDF')) + '">📷</button>';
  return h;
}
function cxStatusHtml0(o) {
  const L = (k, alt) => { try { if (typeof mpT === 'function') { const v = mpT(k); if (v && v !== 'mp.' + k) return v; } } catch (e) { /* cai no texto local */ } return alt; };
  const chip = (cls, rot, tip) => '<span class="mp-chip ' + cls + '"' + (tip ? ' title="' + cEsc(tip) + '"' : '') + '>' + cEsc(rot) + '</span>';
  if (o._s === 'wait') return chip('st-proposal', cT('s_wait'));
  if (o._s === 'pay') return chip('pr-waiting cx-ch-pay', cT('s_pay'));
  if (o._s === 'done') return chip('pr-done', L('pr_done', cT('s_done')));
  if (o._s === 'ready') return chip('pr-ready', L('pr_ready', cT('s_ready')));
  const p = cxProdInfo(o);
  if (p.embalado) return chip('pr-packed', L('pr_packed', 'Packed · release pickup'));
  if (!p.lote && p.pct == null) return chip('pr-scheduled', L('pr_scheduled', 'Scheduled'));
  const n = p.pct == null ? 0 : Math.max(1, Math.min(100, Math.round(p.pct * 100)));
  return chip('pr-in_prod', L('pr_in_prod', cT('s_prod')))
    + (p.pct == null ? '' : '<span class="mp-chip pr-packing" title="' + cEsc(p.tip) + '">' + cEsc(L('pr_packing', 'Packing')) + ' <span class="mp-pack-bar"><i style="width:' + n + '%"></i></span> ' + n + '%</span>');
}
// BRECHA (03/12, Matt: "liberei coleta antes do pagamento final do Toledo e o pedido saiu do factory
// orders e o saldo devedor baixou, mesmo sem pagar"): pedido entregue/coletado COM invoice e ainda com
// saldo continua em Factory Orders (etapa 'ready'); só vai pra Delivered depois de pago. Pedido antigo
// sem invoice nenhuma segue como antes.
// INVOICE DE TESTE (22/12, Matt: "essa de 16 mil da Legno Home foi teste, esquece ela, deixa como está,
// só não mostra como pendente"): não conta como saldo em aberto em lugar nenhum. O pedido não muda.
const CX_INV_TESTE = ['INV-000005'];
function cxInvTeste(o) { return !!o && CX_INV_TESTE.indexOf(String(o.invoice_number || '')) >= 0; }
function cxSaldoAberto(o) {
  if (cxInvTeste(o)) return false;
  if (!o || o._proj || o.paid_at || o.qbo_paid_at) return false;
  if (!(o.invoice_number || o.qbo_invoice_id || o.invoice_path)) return false;
  const tot = o._it != null ? Number(o._it) : (o.invoice_total != null ? Number(o.invoice_total) : null);
  if (!(tot > 0)) return false;
  return cxPagoDe(o) < tot - 0.005;
}
function cxStage(o) {
  if (o.status === 'delivered') return cxSaldoAberto(o) ? 'ready' : 'done';
  if (o.status === 'submitted') return 'wait';
  if (o.pickup_released_at) return 'ready';
  if (o.finance_released_at) return 'prod';
  return 'pay';
}

// ---------- dados extras dos MEUS pedidos (colunas da migration 306) ----------
async function cxLoadExtra() {
  const ids = Object.keys(mpState.ordersById || {});
  const chave = ids.length + ':' + ids.slice(0, 3).join(',') + ':' + mpState.loadSeq;
  if (cxState.extraBusy || cxState.extraFor === chave) return;
  cxState.extraBusy = true;
  const extra = {};
  try {
    if (!ids.length) { // sem pedido nenhum: só confere se as colunas da 306 existem
      const probe = await supabaseClient.from('orders').select('id, room_name').limit(1);
      if (probe.error) throw probe.error;
    }
    for (let i = 0; i < ids.length; i += 150) {
      const { data, error } = await supabaseClient.from('orders')
        .select('id, room_name, jobsite_lat, jobsite_lng, price_list_total, price_discount_pct, price_net_total, account_id').in('id', ids.slice(i, i + 150));
      if (error) throw error;
      (data || []).forEach((r) => { extra[r.id] = r; });
    }
    if (!cxState.accLoaded) {
      cxState.accLoaded = true;
      try {
        const { data: card } = await supabaseClient.rpc('my_account_card');
        cxState.accRole = card ? card.role : null;
        if (card && ['owner', 'manager', 'finance'].includes(card.role)) {
          const { data: a } = await supabaseClient.from('accounts').select('id, trade_name, legal_name, phone, billing_email, factory_discount_pct, status').eq('id', card.id).maybeSingle();
          cxState.acc = a || null;
        } else cxState.acc = card ? { id: card.id, trade_name: card.trade_name, legal_name: card.legal_name, _semDesconto: true } : null;
      } catch (e) { cxState.acc = null; }
    }
    cxState.extra = extra; cxState.extraFor = chave;
  } catch (e) {
    // 08/12 (caso Toledo): antes QUALQUER erro aqui desligava a Central nova pro login
    // (voltava a tela antiga, sem pastas de pedido nem Importar PROMOB). Agora só desliga
    // quando falta a coluna da 306; outro erro fica no console e a Central segue.
    const msg = (e && e.message) || String(e);
    console.error('[Central] cxLoadExtra:', msg, e);
    if (/room_name|column .* does not exist/i.test(msg)) cxState.off = true;
    else { cxState.extra = extra; cxState.extraFor = chave; }
  }
  cxState.extraBusy = false;
  if (!cxState.off && typeof mpRender === 'function') mpRender();
}
async function cxLoadLost() {
  if (cxState.lostBusy || cxState.lostLoaded) return;
  cxState.lostBusy = true;
  const lost = {};
  try {
    const { data, error } = await supabaseClient.from('user_projects').select('id, lost_at, lost_reason, lost_note')
      .eq('client_user_id', cxMe()).not('lost_at', 'is', null);
    if (error) throw error;
    (data || []).forEach((r) => { lost[r.id] = r; });
  } catch (e) { /* sem a coluna: nenhum perdido */ }
  const mudou = Object.keys(lost).length !== Object.keys(cxState.lost).length;
  cxState.lost = lost; cxState.lostLoaded = true; cxState.lostBusy = false;
  if ((mudou || cxState.view === 'lost') && typeof mpRender === 'function') mpRender();
}

// ---------- faixa embaixo de cada pedido ----------
function cxPrice(o) {
  const x = cxState.extra[o.id] || {};
  if (x.price_list_total != null) return { list: Number(x.price_list_total), disc: Number(x.price_discount_pct || 0), net: Number(x.price_net_total || 0), frozen: true };
  const t = mpState.totals[o.id];
  if (t == null) return null;
  const d = cxState.acc && !cxState.acc._semDesconto ? Number(cxState.acc.factory_discount_pct || 0) : 0;
  return { list: Number(t), disc: d, net: Math.round(Number(t) * (1 - d / 100) * 100) / 100, frozen: false };
}
function cxPriceHtml(o) {
  if (cxSeller() || o.order_type === 'cutting_list') return '';
  if (cxState.acc && cxState.acc._semDesconto && !(cxState.extra[o.id] || {}).price_list_total) return '';
  const p = cxPrice(o);
  if (!p) return '';
  return '<div class="cx-price"' + (p.frozen ? ' title="' + cEsc(cT('frozen')) + '"' : '') + '><span>' + cEsc(cT('list')) + ' <b>' + cEsc(cMoney(p.list)) + '</b></span>'
    + '<span>' + cEsc(cT('disc')) + ' <b>' + p.disc + '%</b></span><span class="cx-net">' + cEsc(cT('net')) + ' <b>' + cEsc(cMoney(p.net)) + '</b></span></div>';
}
function cxStripHtml(o) {
  const x = cxState.extra[o.id] || {};
  const meu = o.client_user_id ? o.client_user_id === cxMe() : true;
  const edita = meu && o.status === 'submitted' && o.order_type !== 'cutting_list' && !(typeof isRetailClientAccount === 'function' && isRetailClientAccount());
  const msg = cxState.msg[o.id] ? '<span class="cx-st ' + (cxState.msg[o.id].err ? 'err' : 'ok') + '">' + cEsc(cxState.msg[o.id].t) + '</span>' : '';
  if (!edita) {
    const partes = [o.po_name, x.room_name, o.delivery_address].filter((v) => String(v || '').trim());
    const pr = cxPriceHtml(o);
    if (!partes.length && !pr) return '';
    return '<div class="cx-strip ro" data-cx-order="' + cEsc(o.id) + '"><div class="cx-ro">' + partes.map((v, i) => '<span' + (i === 0 ? ' class="cx-po"' : '') + '>' + cEsc(v) + '</span>').join('<i>·</i>') + '</div>' + pr + '</div>';
  }
  const dr = cxState.draft[o.id] || {};
  const f = (k, v, rot, ph, extra) => '<label class="cx-f cx-' + k + '"><span>' + cEsc(rot) + '</span><input type="text" data-cx-f="' + k + '" value="' + cEsc(dr[k] != null ? dr[k] : (v || '')) + '" placeholder="' + cEsc(ph) + '" autocomplete="off"' + (extra || '') + '></label>';
  return '<div class="cx-strip" data-cx-order="' + cEsc(o.id) + '">'
    + f('po_name', o.po_name, cT('po'), cT('po_ph'), ' maxlength="60"') + f('room_name', x.room_name, cT('room'), cT('room_ph'), ' maxlength="60"')
    + f('delivery_address', o.delivery_address, cT('addr'), cT('addr_ph'), ' list="cx-dl-' + cEsc(o.id) + '"') + '<datalist id="cx-dl-' + cEsc(o.id) + '"></datalist>'
    + cxPriceHtml(o)
    + '<div class="cx-go"><button type="button" data-cx="release" data-id="' + cEsc(o.id) + '"' + (cxState.saving[o.id] ? ' disabled' : '') + '>' + cEsc(cxState.saving[o.id] === 'rel' ? cT('releasing') : cT('release')) + '</button>' + msg + '</div></div>';
}

// ---------- abas extras + decoração (roda depois de cada desenho da Central) ----------
function cxHasNetwork() { return cxAdmin() || cxState.hasNet === true; }
// barato (2 RPCs, uma vez): tem loja abaixo de mim ou colega na empresa?
async function cxLoadNetFlag() {
  if (cxState.hasNet !== null) return;
  cxState.hasNet = false;
  try {
    const tr = await supabaseClient.rpc('account_tree');
    const tm = await supabaseClient.rpc('account_team');
    (tr.data || []).forEach((a) => { cxState.accNames[a.id] = a.trade_name || a.legal_name || ''; });
    const lojas = (tr.data || []).filter((a) => a.kind !== 'factory').length;
    // 08/12 (caso Toledo): dealer SOZINHO na loja também usa a lista nova (pastas dos
    // pedidos PROMOB, Importar PROMOB, invoice da pasta). Antes só quem tinha loja
    // abaixo ou colega na equipe; a loja de uma pessoa só caía na tabela antiga.
    cxState.hasNet = lojas >= 1 || (tm.data || []).length > 1;
  } catch (e) { cxState.hasNet = false; }
  if (typeof mpRender === 'function' && typeof mpState !== 'undefined' && mpState.central) mpRender();
}
function cxNetSel() { const f = cxState.net; return !!(f.fab || f.loja || f.user || f.cliente || f.cli); }
function cxDecorate(folders) {
  if (!cxOn() || typeof mpState === 'undefined' || !mpState.central) return;
  const box = (typeof mpBox === 'function') ? mpBox() : document.getElementById('po-mp-v2');
  if (!box) return;
  cxCss();
  if (cxState.extraFor === '' || Object.keys(mpState.ordersById || {}).some((id) => !(id in cxState.extra))) cxLoadExtra();
  if (!cxState.lostLoaded) cxLoadLost();
  if (cxState.hasNet === null) cxLoadNetFlag();

  // abas: Delivered tinha sido escondida em 20/11 ("esse do primeiro filtro pode
  // tirar") e VOLTOU em 23/11 (Matt: "coloca mais uma aba de entregues. faltou eles").
  const tabs = box.querySelector('.cu-tabs');
  if (tabs && !tabs.querySelector('[data-cx="view"]')) {
    const nLost = (cxLostNaRede() && cxState.scope && cxState.scope.lostRows) ? cxState.scope.lostRows.length : Object.keys(cxState.lost).length;
    // n = contador no mesmo círculo cinza das outras abas (.cu-n) — 23/11, Matt: "mantém o padrão"
    const b = (v, rot, n) => '<button type="button" class="mp-tab cu-tab cx-tab' + (cxState.view === v ? ' is-on' : '') + '" data-cx="view" data-v="' + v + '">' + cEsc(rot) + (n == null ? '' : ' <span class="cu-n">' + n + '</span>') + '</button>';
    tabs.insertAdjacentHTML('beforeend', b('lost', cT('t_lost'), nLost) + b('map', cT('t_map')));
    if (cxState.view) tabs.querySelectorAll('[data-act="ctab"]').forEach((el) => el.classList.remove('is-on'));
  }

  // faixa por pedido (pasta aberta)
  box.querySelectorAll('.cu-order[data-order]').forEach((el) => {
    const o = mpState.ordersById[el.dataset.order];
    if (!o || (el.nextElementSibling && el.nextElementSibling.classList.contains('cx-strip'))) return;
    const html = cxStripHtml(o);
    if (html) el.insertAdjacentHTML('afterend', html);
  });

  // ▾ no fim de cada linha da aba PERDIDOS (23/11, Matt: "coloca a seta no
  // final da barra dos perdidos pra abrir pra baixo também como nas outras").
  // O clique sobe pra linha, que já abre/fecha (mesmo gesto de clicar nela).
  if (cxState.view === 'lost') {
    box.querySelectorAll('tr.mp-row').forEach((tr) => {
      const td = tr.querySelector('td.mp-c-menu') || tr.lastElementChild;
      if (!td || td.querySelector('.cx-more')) return;
      const ab = tr.classList.contains('is-open');
      td.insertAdjacentHTML('beforeend', '<button type="button" class="cx-more cx-more-lost' + (ab ? ' is-on' : '') + '" title="' + cEsc(odT(ab ? 'less' : 'more')) + '" aria-label="' + cEsc(odT('more')) + '">' + (ab ? '▴' : '▾') + '</button>');
    });
  }

  // "Marcar como perdido" / "Reabrir" nos projetos em construção
  box.querySelectorAll('.mp-exp-box.cu-build').forEach((el) => {
    if (el.nextElementSibling && el.nextElementSibling.classList.contains('cx-lostbar')) return;
    const exp = el.closest('tr.mp-exp');
    const row = exp ? exp.previousElementSibling : null;
    const f = row && typeof mpFolderByKey === 'function' ? mpFolderByKey(row.dataset.k) : null;
    if (!f || !(f.lista || []).length) return;
    const ids = f.lista.map((p) => p.id);
    const perdido = cxState.view === 'lost';
    let info = '';
    if (perdido) {
      const l = cxState.lost[ids[0]] || {};
      const motivo = (window.LegnoMinhaEmpresa && window.LegnoMinhaEmpresa.motivo) ? window.LegnoMinhaEmpresa.motivo(l.lost_reason) : (l.lost_reason || '');
      info = '<span class="hint">' + cEsc(cT('lost_info', { d: cDate(l.lost_at), r: motivo })) + (l.lost_note ? ' — “' + cEsc(l.lost_note) + '”' : '') + '</span>';
    }
    el.insertAdjacentHTML('afterend', '<div class="cx-lostbar">' + info + '<button type="button" class="secondary" data-cx="' + (perdido ? 'reopen' : 'lost') + '" data-ids="' + cEsc(ids.join(',')) + '" data-nome="' + cEsc(f.titulo || '') + '">'
      + cEsc(cT(perdido ? 'lost_reopen' : 'lost_mark')) + '</button></div>');
  });

  // ÁRVORE NA PRÓPRIA CENTRAL (20/11, Matt: "quero colocar a aba store na
  // própria aba central. subir os 2 preços, desconto e nome da loja. a árvore
  // só enxerga do seu nível pra baixo"). Em cima da lista: Fábrica › Dealer ›
  // Vendedor › Cliente final. Nada escolhido = as MINHAS pastas (com as
  // colunas Loja/Tabela/Desconto/Com desconto); escolheu um nível = a lista de
  // pedidos daquele nível pra baixo, no lugar das pastas.
  // ADMIN = FÁBRICA: abre vendo TUDO de todas as lojas, o mais recente em cima
  // (20/11, Matt: "eu como administrador quero ver os projetos atualizados hoje
  // por todos os lojistas, porque como eu sou fábrica eu enxergo tudo"). As
  // pastas da conta dele ficam em "‹ Minhas pastas".
  // Vale pra QUALQUER nível que tenha algo abaixo (20/11, Matt: "essa regra serve
  // pra qualquer nível, desde que o nível só enxergue dele pra baixo"): o
  // distribuidor abre vendo as lojas dele, o dono da loja vê a equipe. O corte
  // é do banco (visible_user_ids / account_tree), não desta tela.
  if (cxHasNetwork() && !cxState.netInit) { cxState.netInit = true; cxState.net.fab = true; }
  const comArvore = cxHasNetwork() && cxState.view !== 'map' && cxState.view !== 'lost';
  // ADMIN nunca vê "as pastas dele": só o total de todos (20/11, Matt: "só com 144
  // projetos do matheus, eles precisam zerar e pro administrador só deve aparecer
  // o total de todos"). O que ainda está no login dele aparece em Dealer › sem loja.
  if (cxAdmin()) { cxState.net.own = false; cxState.net.fab = true; }
  const lista = comArvore && (cxNetSel() || cxAdmin());
  if (comArvore) {
    if (!cxState.scope && !cxState.scopeBusy) cxLoadScope(false);
    const bar = box.querySelector('.cu-bar');
    if (bar && !box.querySelector('#cx-tree')) {
      bar.insertAdjacentHTML('beforebegin', '<div id="cx-tree">' + (cxState.scope ? cxTreeCols() : '<p class="hint">' + cEsc(cT('loading')) + '</p>') + '</div>');
      ['loja', 'user', 'cliente'].forEach(cxColFilter);
      box.querySelectorAll('#cx-tree .cx-col-b').forEach((el) => { const k = el.getAttribute('data-cx-colb') || 'fab'; if (cxState.colScroll[k]) el.scrollTop = cxState.colScroll[k]; });
    }
    if (lista) {
      // abas normais acompanham a lista: marcada a que bate com o filtro e, pro admin, com a contagem de todo mundo
      const f = cxState.net; const marcada = { '': 'all', build: 'build', _orders: 'prod', done: 'done' }[f.etapa];
      const base = cxState.scope ? cxState.scope.orders.filter((o) => (!f.loja || (o.account_id || '_') === f.loja) && (!f.user || o.client_user_id === f.user) && (!f.cliente || cxClienteKey(o) === f.cliente)) : null;
      const conta = { all: (o) => true, build: (o) => o._s === 'build', prod: (o) => ['wait', 'pay', 'prod', 'ready'].includes(o._s), done: (o) => o._s === 'done' };
      box.querySelectorAll('[data-act="ctab"]').forEach((el) => {
        const t = el.dataset.tab;
        el.classList.toggle('is-on', marcada === t);
        const n = el.querySelector('.cu-n');
        if (n && conta[t]) n.textContent = base ? base.filter(conta[t]).length : '…'; // nunca a contagem só da conta de quem olha
      });
    }
  } else if (cxHasNetwork() && (cxNetSel() || cxAdmin())) {
    // Abas PERDIDOS / MAPA (23/11, Matt: "quando tô na pasta lost as outras
    // abas ficam com numeração de projetos errada"): sem a árvore na tela as
    // contagens caíam no número da lista filtrada (os perdidos). Mesma conta
    // de cima, só não marca nenhuma aba (a marcada é Perdidos/Mapa).
    if (!cxState.scope && !cxState.scopeBusy) cxLoadScope(false);
    const f = cxState.net;
    const base = cxState.scope ? cxState.scope.orders.filter((o) => (!f.loja || (o.account_id || '_') === f.loja) && (!f.user || o.client_user_id === f.user) && (!f.cliente || cxClienteKey(o) === f.cliente)) : null;
    const conta = { all: (o) => true, build: (o) => o._s === 'build', prod: (o) => ['wait', 'pay', 'prod', 'ready'].includes(o._s), done: (o) => o._s === 'done' };
    box.querySelectorAll('[data-act="ctab"]').forEach((el) => {
      const n = el.querySelector('.cu-n');
      if (n && conta[el.dataset.tab]) n.textContent = base ? base.filter(conta[el.dataset.tab]).length : '…';
    });
  }
  try { cxAddCols(box, folders); } catch (e) { console.warn('[central+] colunas', e); }

  // painel do mapa / lista da árvore no lugar da tabela
  const perdidosNaRede = cxState.view === 'lost' && cxLostNaRede();
  const painel = cxState.view === 'map' || lista || perdidosNaRede;
  box.querySelectorAll('.mp-table-wrap, .mp-empty').forEach((el) => { if (!el.closest('#cx-panel')) el.style.display = painel ? 'none' : ''; });
  if (cxState.view === 'lost' && !box.querySelector('.mp-table-wrap')) { const e = box.querySelector('.mp-empty'); if (e) e.textContent = cT('lost_empty'); }
  if (painel) {
    if (!cxState.scope && !cxState.scopeBusy) cxLoadScope(false);
    let p = box.querySelector('#cx-panel');
    if (!p) { p = document.createElement('div'); p.id = 'cx-panel'; box.appendChild(p); }
    if (cxState.view === 'map') cxRenderMap(p); else if (perdidosNaRede) cxRenderLost(p); else cxRenderNet(p);
  }
}
// Colunas LOJA | TABELA | DESCONTO | COM DESCONTO na lista de pastas.
function cxAddCols(box, folders) {
  const tabela = box.querySelector('.mp-table-wrap > table.mp-table:not(.cx-table)');
  if (!tabela || tabela.dataset.cxCols) return;
  tabela.dataset.cxCols = '1';
  const preco = !cxSeller();
  // valores dos pedidos ainda sem a foto do preço (uma busca por carga)
  if (preco && cxState.totalsFor !== mpState.loadSeq && typeof cuEnsureTotals === 'function') {
    cxState.totalsFor = mpState.loadSeq;
    const falta = Object.values(mpState.ordersById || {}).filter((o) => o.order_type !== 'cutting_list' && mpState.totals[o.id] == null);
    if (falta.length) cuEnsureTotals(falta);
  }
  const hr = tabela.querySelector('thead tr');
  if (!hr || hr.children.length < 6) return;
  const th = (t, r) => '<th' + (r ? ' class="cx-r"' : '') + '>' + cEsc(t) + '</th>';
  hr.children[1].insertAdjacentHTML('afterend', th(cT('c_store')));
  if (preco) hr.children[5].insertAdjacentHTML('afterend', th(cT('list'), 1) + th(cT('disc'), 1) + th(cT('net'), 1));
  const porChave = {}; (folders || []).forEach((f) => { porChave[f.key] = f; });
  const minha = cxState.acc ? (cxState.acc.trade_name || cxState.acc.legal_name || '') : '';
  tabela.querySelectorAll('tbody > tr.mp-row').forEach((tr) => {
    const f = porChave[tr.dataset.k];
    let loja = minha, l = null, n = null, d = null;
    if (f && f.kind === 'orders') {
      let sl = 0, sn = 0, tem = false, falta = false;
      (f.orders || []).forEach((o) => {
        const x = cxState.extra[o.id] || {};
        if (x.account_id && cxState.accNames[x.account_id]) loja = cxState.accNames[x.account_id];
        if (o.order_type === 'cutting_list') return;
        const p = cxPrice(o);
        if (!p) { falta = true; return; }
        tem = true; sl += p.list; sn += p.net;
      });
      if (tem && !falta) { l = sl; n = sn; d = sl > 0 ? Math.round((1 - sn / sl) * 1000) / 10 : 0; }
    }
    if (tr.children[1]) tr.children[1].insertAdjacentHTML('afterend', '<td class="cx-loja">' + (loja ? cEsc(loja) : '—') + '</td>');
    if (preco && tr.children[5]) tr.children[5].insertAdjacentHTML('afterend',
      '<td class="cx-r">' + (l != null ? cEsc(cMoney(l)) : '—') + '</td><td class="cx-r">' + (d != null ? d + '%' : '—') + '</td><td class="cx-r"><b>' + (n != null ? cEsc(cMoney(n)) : '—') + '</b></td>');
  });
  const nCols = hr.children.length;
  tabela.querySelectorAll('tbody > tr.mp-exp > td[colspan]').forEach((td) => { td.setAttribute('colspan', nCols); });
}

// ---------- REDE / MAPA: todos os pedidos que eu enxergo ----------
// CORRIDA COM A ATUALIZAÇÃO AUTOMÁTICA (18/12, Matt: "liberei rapidinho um atrás do outro e às vezes ele
// volta como se não tivesse liberado"). A leitura da Central leva alguns segundos; se ela começou ANTES de
// uma gravação (liberar, pagar, pasta…) e termina DEPOIS, trazia os dados velhos e desenhava por cima.
// Toda gravação no banco por esta página soma cxGravSeq; leitura que viu o número mudar é descartada e refeita.
let cxGravSeq = 0;
function cxVigiaGravacoes() {
  const sb = typeof supabaseClient !== 'undefined' ? supabaseClient : null;
  if (!sb || sb.__cxVigia) return;
  sb.__cxVigia = true;
  const bump = () => { cxGravSeq += 1; };
  const from0 = sb.from.bind(sb);
  sb.from = function () {
    const q = from0.apply(null, arguments);
    ['update', 'insert', 'upsert', 'delete'].forEach((m) => {
      if (typeof q[m] !== 'function') return;
      const f = q[m].bind(q);
      q[m] = function () { bump(); const r = f.apply(null, arguments); return r; };
    });
    return q;
  };
  // RPC que grava (as de leitura que a própria Central usa não entram, senão a leitura se descartaria sozinha)
  const rpc0 = sb.rpc.bind(sb);
  const LEITURA = /^(account_tree|account_team|my_account_card|my_people|admin_people|factory_|portal_order_|qbo_status|order_factory_net|account_tax_exempt_ok|can_|get_|my_promob|order_terms_parties|client_proposal_public|is_admin|eh_equipe|visible_user_ids)/;
  sb.rpc = function (nome) { if (!LEITURA.test(String(nome || ''))) bump(); return rpc0.apply(null, arguments); };
  if (sb.functions && typeof sb.functions.invoke === 'function') {
    const inv0 = sb.functions.invoke.bind(sb.functions);
    sb.functions.invoke = function () { bump(); return inv0.apply(null, arguments); };
  }
}
async function cxLoadScope(force) {
  if (cxState.scopeBusy || (cxState.scope && !force)) return;
  cxVigiaGravacoes();
  cxState.scopeBusy = true;
  const seq0 = cxGravSeq;
  const s = { orders: [], accounts: [], team: {}, users: 0 };
  try {
    const sb = supabaseClient;
    let od = await sb.from('orders')
      .select('id, client_user_id, account_id, status, order_type, po_name, client_name, client_email, room_name, delivery_address, jobsite_lat, jobsite_lng, price_list_total, price_discount_pct, price_net_total, factory_number, project_number, source_project_id, submitted_at, approved_at, finance_released_at, pickup_released_at, delivered_at')
      .in('status', ['submitted', 'approved', 'paid', 'delivered']).order('submitted_at', { ascending: false }).limit(3000);
    if (od.error) { // sem a migration 313 (project_number): mesma consulta sem a coluna
      od = await sb.from('orders')
      .select('id, client_user_id, account_id, status, order_type, po_name, client_name, client_email, room_name, delivery_address, jobsite_lat, jobsite_lng, price_list_total, price_discount_pct, price_net_total, factory_number, source_project_id, submitted_at, approved_at, finance_released_at, pickup_released_at, delivered_at')
      .in('status', ['submitted', 'approved', 'paid', 'delivered']).order('submitted_at', { ascending: false }).limit(3000);
    }
    if (od.error) throw od.error;
    s.orders = (od.data || []).filter((o) => o.order_type !== 'cutting_list');
    // PASTA DO PEDIDO (30/11, Matt: "pedido do promob quero poder colocar em uma pasta"):
    // pedido sem projeto no portal guarda a pasta em orders.client_folder (migration 367).
    // Sem a 367 a consulta falha e nada muda.
    try {
      const fo = await sb.from('orders').select('id, client_folder').not('client_folder', 'is', null).limit(5000);
      if (!fo.error) { const fm = {}; (fo.data || []).forEach((r) => { fm[r.id] = r.client_folder; }); s.orders.forEach((o) => { o.client_folder = fm[o.id] || null; }); s.ordFolderOk = true; }
    } catch (e) { /* sem a 367 */ }
    // 50% PAGO (379): data que dá início ao prazo quando ainda não houve liberação
    try {
      const fh = await sb.from('orders').select('id, pay_half_at, pay_deposit_at, paid_at, qbo_paid_at').or('pay_half_at.not.is.null,pay_deposit_at.not.is.null,paid_at.not.is.null,qbo_paid_at.not.is.null').limit(5000);
      if (!fh.error) { const hm = {}; (fh.data || []).forEach((r) => { hm[r.id] = r; }); s.orders.forEach((o) => { const r = hm[o.id]; if (r) { o.pay_half_at = r.pay_half_at; if (!o.pay_deposit_at) o.pay_deposit_at = r.pay_deposit_at; if (!o.paid_at) o.paid_at = r.paid_at; if (!o.qbo_paid_at) o.qbo_paid_at = r.qbo_paid_at; } }); }
    } catch (e) { /* sem a 379 */ }
    const contP = cxLeContatos();   // 01/01: cliente do Business Center ligado a cada projeto
    const tr = await sb.rpc('account_tree'); s.accounts = tr.error ? [] : (tr.data || []);
    const tm = await sb.rpc('account_team'); (tm.error ? [] : (tm.data || [])).forEach((m) => { s.team[m.user_id] = m; });
    s.users = new Set(s.orders.map((o) => o.client_user_id)).size;
    // tabela dos pedidos ainda sem a foto do preço
    const falta = s.orders.filter((o) => o.price_list_total == null).map((o) => o.id);
    const soma = {};
    for (let i = 0; i < falta.length && i < 2000; i += 100) {
      const { data } = await sb.from('order_items').select('order_id, total_price').in('order_id', falta.slice(i, i + 100));
      (data || []).forEach((it) => { soma[it.order_id] = (soma[it.order_id] || 0) + Number(it.total_price || 0); });
    }
    const desc = {}; s.accounts.forEach((a) => { if (a.factory_discount_pct != null) desc[a.id] = Number(a.factory_discount_pct); });
    s.orders.forEach((o) => {
      if (o.price_list_total != null) { o._l = Number(o.price_list_total); o._d = Number(o.price_discount_pct || 0); o._n = Number(o.price_net_total || 0); }
      else { o._l = soma[o.id] || 0; o._d = desc[o.account_id] != null ? desc[o.account_id] : null; o._n = o._d != null ? Math.round(o._l * (1 - o._d / 100) * 100) / 100 : null; }
      o._s = cxStage(o);
    });
    // PROJETOS EM CONSTRUÇÃO de todo mundo que eu enxergo (20/11, Matt: "tenho
    // certeza que tem mais usuários fazendo projetos e não estou vendo") —
    // entram na árvore e na lista como etapa "Projeto em construção". Ficam
    // fora: projeto que já virou pedido, arquivado e perdido.
    try {
      const PB = 'id, client_user_id, name, client_folder, client_info, cached_value_usd, frozen_order_id, archived_at, updated_at';
      let pr = await sb.from('user_projects').select(PB + ', lost_at, lost_reason, lost_note, account_id, po_name, project_number').order('updated_at', { ascending: false }).limit(5000);
      if (pr.error) pr = await sb.from('user_projects').select(PB + ', lost_at, lost_reason, lost_note, account_id, po_name').order('updated_at', { ascending: false }).limit(5000);
      if (pr.error) pr = await sb.from('user_projects').select(PB + ', lost_at').order('updated_at', { ascending: false }).limit(5000);
      if (pr.error) pr = await sb.from('user_projects').select(PB).order('updated_at', { ascending: false }).limit(5000);
      const porId = {}, porPedido = {};
      (pr.data || []).forEach((p) => { porId[p.id] = p; if (p.frozen_order_id) porPedido[p.frozen_order_id] = p; });
      s.orders.forEach((o) => { const pj = porPedido[o.id] || porId[o.source_project_id]; /* 03/12: pasta do PEDIDO (367) vale sobre a do projeto */ o._folder = o.client_folder || (pj && pj.client_folder ? pj.client_folder : ''); o._pname = pj ? (pj.name || '') : ''; });
      (pr.data || []).forEach((p) => {
        // PERDIDOS (23/11, Matt: "quero uma coluna por motivo... e que mostre os
        // dados certinhos porque estão todos em branco — valores, cliente,
        // usuário, loja"): entram com a marca _lost, passam pelo mesmo preço e
        // nome dos outros e no fim saem pra s.lostRows (aba Perdidos).
        if (p.frozen_order_id || (p.archived_at && !p.lost_at)) return;
        const m = s.team[p.client_user_id];
        s.orders.push({
          _lost: p.lost_at ? { at: p.lost_at, reason: p.lost_reason || '', note: p.lost_note || '' } : null,
          _proj: true, _folder: p.client_folder || '', _pname: p.name || '', id: 'proj:' + p.id,
          // "PREÇO DE" do projeto (portal-47, client_info.price_user_id): o preço da linha segue essa pessoa (29/11)
          _pu: (p.client_info && p.client_info.price_user_id) || null, client_user_id: p.client_user_id, account_id: p.account_id || (m ? m.account_id : null), _pid: p.id, _po: p.po_name || '', project_number: p.project_number || null, status: 'project',
          po_name: p.name, client_name: (p.client_info && p.client_info.name) || p.client_folder || '', room_name: '',
          delivery_address: (p.client_info && p.client_info.address) || '', jobsite_lat: null, jobsite_lng: null,
          submitted_at: p.updated_at, _l: Number(p.cached_value_usd) || 0, _d: null, _n: null, _s: 'build',
          _old: !!(p.updated_at && new Date(p.updated_at).getTime() < Date.now() - CX_INATIVO_DIAS * 86400000)
        });
      });
    } catch (e2) { /* sem projetos: só pedidos */ }
    try { await cxLoadPricing(s, desc); } catch (e4) { /* fica só a tabela */ }
    s.orders.forEach((o) => { if (!o._proj) o._s = cxStage(o); }); // 03/12: com invoice/pagamento carregados (saldo aberto segura em Factory Orders)
    // COLETAS do app do celular (migration 383): pedido -> coleta
    try {
      const pk = await sb.from('order_pickups').select('*').order('picked_at', { ascending: false }).limit(3000);
      if (!pk.error) { s.pickups = {}; s.pickupsById = {}; (pk.data || []).forEach((p) => { s.pickupsById[p.id] = p; (p.order_ids || []).forEach((id) => { if (!s.pickups[id]) s.pickups[id] = p; }); }); }
    } catch (e) { /* sem a 383 */ }
    // e-mail de quem não está em nenhuma empresa (cliente, contractor)
    s.emails = {};
    try {
      const semNome = Array.from(new Set(s.orders.map((o) => o.client_user_id))).filter((u) => u && !(s.team[u] && s.team[u].email));
      for (let i = 0; i < semNome.length; i += 150) {
        const { data } = await sb.from('user_profiles').select('user_id, email, role').in('user_id', semNome.slice(i, i + 150));
        (data || []).forEach((r) => { s.emails[r.user_id] = r; });
      }
    } catch (e3) { /* fica o começo do id */ }
    // NOME DA EMPRESA no lugar do e-mail (22/11, Matt: "onde aparece o email
    // troque pelo nome da companhia. tanto no filtro quanto na tela de ordens
    // e projetos"). Ordem: empresa do cadastro da pessoa (person_records) →
    // loja, se ela é a dona → nome de loja do perfil → e-mail (cxUserLabel).
    // Duas pessoas com a mesma empresa: as que não são donas levam o começo
    // do e-mail junto, pra dar pra diferenciar. Ver cxUserName.
    s.nomes = {};
    try {
      const todos = Array.from(new Set(s.orders.map((o) => o.client_user_id).concat(Object.keys(s.team)))).filter(Boolean);
      const cad = {}, perfil = {};
      for (let i = 0; i < todos.length; i += 150) {
        const parte = todos.slice(i, i + 150);
        try { const r1 = await sb.from('person_records').select('user_id, company_name').in('user_id', parte); (r1.data || []).forEach((r) => { cad[r.user_id] = r; }); } catch (eA) { /* sem a 321 */ }
        try { const r2 = await sb.from('user_profiles').select('user_id, email, store_name').in('user_id', parte); (r2.data || []).forEach((r) => { perfil[r.user_id] = r; }); } catch (eB) { /* sem leitura */ }
      }
      const limpa = (v) => String(v || '').trim();
      const bruto = {}, dono = {};
      todos.forEach((u) => {
        const m = s.team[u];
        const acc = m && m.role === 'owner' ? (s.accounts || []).find((a) => a.id === m.account_id) : null;
        dono[u] = !!acc;
        bruto[u] = limpa(cad[u] && cad[u].company_name) || (acc ? limpa(acc.trade_name || acc.legal_name) : '') || limpa(perfil[u] && perfil[u].store_name);
      });
      const grupos = {};
      todos.forEach((u) => { if (bruto[u]) (grupos[bruto[u].toLowerCase()] = grupos[bruto[u].toLowerCase()] || []).push(u); });
      todos.forEach((u) => {
        if (!bruto[u]) return;
        const g = grupos[bruto[u].toLowerCase()];
        const temDono = g.some((x) => dono[x]);
        const email = limpa((s.team[u] && s.team[u].email) || (perfil[u] && perfil[u].email) || (s.emails[u] && s.emails[u].email));
        s.nomes[u] = (g.length > 1 && (!temDono || !dono[u]) && email) ? bruto[u] + ' · ' + email.split('@')[0] : bruto[u];
      });
    } catch (e5) { /* fica o e-mail */ }
    // PRODUÇÃO E EMBALAGEM por pedido (21/11, Matt: "antes mostrava bem melhor
    // os status, era mais colorido, mostrava como estava indo a embalagem"):
    // as mesmas RPCs do painel antigo (portal-09) — lote, volumes embalados e
    // peças apontadas. Sem resposta (RPC ausente ou pedido que não é meu) o
    // pedido liberado aparece como "Scheduled".
    s.track = {}; s.pieces = {};
    try {
      const lib = s.orders.filter((o) => !o._proj && ['approved', 'paid'].includes(o.status)).map((o) => o.id);
      for (let i = 0; i < lib.length; i += 200) {
        const parte = lib.slice(i, i + 200);
        const [tr, pc] = await Promise.all([
          sb.rpc('portal_order_tracking', { p_order_ids: parte }).then((r) => r, () => ({ error: true })),
          sb.rpc('portal_order_pieces_progress', { p_order_ids: parte }).then((r) => r, () => ({ error: true }))
        ]);
        if (tr && !tr.error) (tr.data || []).forEach((r) => { s.track[r.order_id] = r; });
        if (pc && !pc.error) (pc.data || []).forEach((r) => { s.pieces[r.order_id] = r; });
      }
    } catch (e4) { /* sem acompanhamento: fica Scheduled */ }
    s.orders.forEach((o) => { o._t = o._proj ? o.submitted_at : (o.delivered_at || o.pickup_released_at || o.finance_released_at || o.approved_at || o.submitted_at); });
    s.orders.sort((a, b) => String(b._t || '').localeCompare(String(a._t || '')));
    // ARQUIVADO POR INATIVIDADE (21/11, Matt: "30 dias sem mexer qualquer
    // usuário, coloca como arquivado"): projeto em construção sem salvar há
    // CX_INATIVO_DIAS sai da lista (e das contagens da árvore). Nada é gravado
    // no banco: salvar o projeto de novo traz ele de volta sozinho. O link
    // "Arquivados por inatividade (n)" no rodapé troca a lista pra eles.
    Object.assign(s, await contP);
    s.lostRows = s.orders.filter((o) => o._lost); s.orders = s.orders.filter((o) => !o._lost);
    s.live = s.orders.filter((o) => !o._old); s.old = s.orders.filter((o) => o._old);
    s.orders = cxState.verInativos && s.old.length ? s.old : s.live;
    if (!s.old.length) cxState.verInativos = false;
    s.users = new Set(s.orders.map((o) => o.client_user_id)).size;
    // 18/12: alguém gravou enquanto esta leitura rodava → ela está velha: descarta e lê de novo
    if (cxGravSeq !== seq0 && cxState.scope) { cxState.scopeBusy = false; setTimeout(() => cxLoadScope(true), 400); return; }
    cxState.scope = s;
  } catch (e) { cxState.scope = { orders: [], accounts: [], team: {}, users: 0, err: (e && e.message) || String(e) }; }
  cxState.scopeBusy = false;
  if (typeof mpRender === 'function' && typeof mpState !== 'undefined' && mpState.central) mpRender();
}
// CLIENTE DO BUSINESS CENTER (01/01, Matt: "o nome do contato que está no Business Center, pras coisas
// ficarem linkadas"): vem de site_lead_projetos (contato × projeto), a mesma ligação da ficha de lá.
// O RLS decide quem vê: admin todos, vendedor só os clientes dele, dealer nada (coluna vazia).
async function cxLeContatos() {
  const out = { contatos: {}, contP: {} };
  const tudo = async (tab, cols, ord) => {
    let r = [];
    for (let i = 0; i < 10; i++) {   // o Supabase devolve no máximo 1000 por vez
      let q = supabaseClient.from(tab).select(cols); ord.forEach((c) => { q = q.order(c); });
      const x = await q.range(i * 1000, i * 1000 + 999);
      if (x.error) throw x.error;
      r = r.concat(x.data || []); if ((x.data || []).length < 1000) break;
    }
    return r;
  };
  try {
    const [ls, lk] = await Promise.all([tudo('site_leads', 'id, nome, empresa, principal_id, responsavel, status', ['id']), tudo('site_lead_projetos', 'lead_id, project_id', ['project_id', 'lead_id'])]);
    const m = {}; ls.forEach((l) => { m[l.id] = l; });
    const dono = (l) => (l && l.principal_id && m[l.principal_id]) || l;
    ls.forEach((l) => {   // repetido conta como o principal, que herda o nome se veio sem
      const d = dono(l), c = out.contatos[d.id] || (out.contatos[d.id] = { id: d.id, nome: d.nome || '', empresa: d.empresa || '', vend: d.responsavel || '', fora: d.status === 'spam' || d.status === 'descartado' });
      if (!c.nome) c.nome = l.nome || ''; if (!c.empresa) c.empresa = l.empresa || '';
    });
    lk.forEach((x) => { const d = dono(m[x.lead_id]); if (!d) return; const a = out.contP[x.project_id] || (out.contP[x.project_id] = []); if (!a.includes(d.id)) a.push(d.id); });
  } catch (e) { /* sem a 456 ou sem acesso: a coluna fica vazia */ }
  return out;
}
const CT_TXT = {
  pt: { add: '+ cliente', add_t: 'Ligar esta pasta a um contato do Business Center', abre: 'Abrir no Business Center', menu: 'Cliente (Business Center)', tit: 'De qual cliente é a pasta "{p}"?', ph: 'Buscar pessoa ou empresa…', sug: 'Parecidos com o nome da pasta', todos: 'Todos os contatos', nada: 'Nenhum contato com esse nome. Crie em Business Center › + Novo contato.', c: 'Cancelar', tira: 'Tirar o cliente', vend: 'vendedor', err: 'Não gravou: ' },
  es: { add: '+ cliente', add_t: 'Vincular esta carpeta a un contacto del Business Center', abre: 'Abrir en Business Center', menu: 'Cliente (Business Center)', tit: '¿De qué cliente es la carpeta "{p}"?', ph: 'Buscar persona o empresa…', sug: 'Parecidos al nombre de la carpeta', todos: 'Todos los contactos', nada: 'Ningún contacto con ese nombre. Créelo en Business Center › + Novo contato.', c: 'Cancelar', tira: 'Quitar el cliente', vend: 'vendedor', err: 'No se guardó: ' },
  en: { add: '+ client', add_t: 'Link this folder to a Business Center contact', abre: 'Open in Business Center', menu: 'Client (Business Center)', tit: 'Which client does folder "{p}" belong to?', ph: 'Search person or company…', sug: 'Similar to the folder name', todos: 'All contacts', nada: 'No contact with that name. Create it in Business Center › + Novo contato.', c: 'Cancel', tira: 'Remove client', vend: 'salesperson', err: 'Not saved: ' }
};
function ctT(k) { return (CT_TXT[cxLang()] || CT_TXT.en)[k]; }
function cxContatosDe(itens) {
  const s = cxState.scope || {}, ids = [];
  itens.forEach((o) => ((s.contP || {})[cxFPid(o)] || []).forEach((id) => { if (!ids.includes(id)) ids.push(id); }));
  return ids.map((id) => (s.contatos || {})[id]).filter(Boolean);
}
function cxFolderContHtml(k, itens) {
  const cs = cxContatosDe(itens), c = cs[0];
  if (c) {
    const n = c.nome || c.empresa || '—', tip = cs.map((x) => [x.nome, x.empresa].filter(Boolean).join(' · ') + (x.vend ? ' (' + ctT('vend') + ': ' + x.vend + ')' : '')).join('\n') + '\n' + ctT('abre');
    return '<button type="button" class="cx-fcont" data-cx="fcont" data-id="' + cEsc(c.id) + '" title="' + cEsc(tip) + '">' + cEsc(n) + (cs.length > 1 ? ' +' + (cs.length - 1) : '') + '</button>';
  }
  return cxAdmin() && !cxSemPasta(k) && itens.some(cxFPid) ? '<button type="button" class="cx-fcont cx-fcont-0" data-cx="fcontadd" data-k="' + cEsc(k) + '" title="' + cEsc(ctT('add_t')) + '">' + cEsc(ctT('add')) + '</button>' : '<span></span>';
}
// liga TODOS os projetos da pasta ao contato escolhido (e solta o de antes); só admin
function cxPedeContato(k) {
  const s = cxState.scope, itens = s.orders.filter((o) => cxFolderKey(o) === k); if (!itens.length) return;
  const pasta = itens[0]._folder || '', pids = [...new Set(itens.map(cxFPid).filter(Boolean))], atuais = cxContatosDe(itens).map((c) => c.id);
  const sem = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const pal = sem(pasta).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^(the|and|apartments?|kitchen|bath|closet|custom|home|legno)$/.test(w));
  const nota = (c) => { const t = sem(c.nome + ' ' + c.empresa).split(/[^a-z0-9]+/); return pal.filter((w) => t.includes(w)).length; };
  const todos = Object.values(s.contatos || {}).filter((c) => (c.nome || c.empresa) && (!c.fora || atuais.includes(c.id))).sort((a, b) => (a.nome || a.empresa).localeCompare(b.nome || b.empresa));
  document.getElementById('cx-ct')?.remove();
  const ov = document.createElement('div'); ov.id = 'cx-ct';
  ov.style.cssText = 'position:fixed;inset:0;z-index:6000;background:rgba(0,0,0,.35);overflow-y:auto;display:flex';
  ov.innerHTML = '<div style="background:#fff;border-radius:10px;padding:18px 20px;width:min(480px,92vw);margin:auto;box-shadow:0 10px 40px rgba(0,0,0,.25);font-size:14px;color:#222;box-sizing:border-box">'
    + '<h3 style="margin:0 0 10px;font-size:16px">' + cEsc(ctT('tit').replace('{p}', () => pasta)) + '</h3><input id="cx-ct-q" type="search" autocomplete="off" placeholder="' + cEsc(ctT('ph')) + '" style="width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #bbb;border-radius:6px;font-size:14px">'
    + '<div id="cx-ct-ls" style="max-height:330px;overflow:auto;margin-top:6px;border:1px solid #eee;border-radius:6px"></div><p id="cx-ct-e" style="color:#b3261e;margin:8px 0 0"></p>'
    + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">' + (atuais.length ? '<button type="button" id="cx-ct-0" style="margin-right:auto;color:#555;background:#fff;border:1px solid #ccc;border-radius:6px;padding:7px 12px;cursor:pointer">' + cEsc(ctT('tira')) + '</button>' : '')
    + '<button type="button" id="cx-ct-c" style="color:#333;background:#fff;border:1px solid #ccc;border-radius:6px;padding:7px 14px;cursor:pointer">' + cEsc(ctT('c')) + '</button></div></div>';
  document.body.appendChild(ov);
  const q = ov.querySelector('#cx-ct-q'), ls = ov.querySelector('#cx-ct-ls');
  const fim = () => { ov.remove(); document.removeEventListener('keydown', tecla, true); };
  const tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fim(); } };
  document.addEventListener('keydown', tecla, true);
  const lin = (c) => '<button type="button" data-ct="' + cEsc(c.id) + '" style="display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #f1eee9;border-radius:0;margin:0;background:' + (atuais.includes(c.id) ? '#eef4f0' : '#fff') + ';color:#222;padding:8px 10px;font-size:14px;cursor:pointer"><b>' + cEsc(c.nome || c.empresa) + '</b>' + (c.nome && c.empresa ? ' <span style="color:#766f64">' + cEsc(c.empresa) + '</span>' : '') + '</button>';
  const tit = (t) => '<div style="padding:6px 10px;font-size:12px;color:#766f64;background:#faf8f4">' + cEsc(t) + '</div>';
  const desenha = () => {
    const b = sem(q.value.trim()); let h = '';
    if (!b) {
      const sg = todos.filter((c) => nota(c) > 0).sort((a, c) => nota(c) - nota(a)).slice(0, 4);
      h = (sg.length ? tit(ctT('sug')) + sg.map(lin).join('') + tit(ctT('todos')) : '') + todos.filter((c) => !sg.includes(c)).map(lin).join('');
    } else h = todos.filter((c) => sem(c.nome + ' ' + c.empresa).includes(b)).map(lin).join('');
    ls.innerHTML = h || '<div style="padding:9px 10px;color:#766f64">' + cEsc(ctT('nada')) + '</div>';
  };
  const grava = async (id) => {
    ov.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    const t = () => supabaseClient.from('site_lead_projetos');
    let r = id ? await t().upsert(pids.map((p) => ({ lead_id: id, project_id: p })), { onConflict: 'lead_id,project_id', ignoreDuplicates: true }) : { error: null };
    if (!r.error && (!id || atuais.some((x) => x !== id))) { let d = t().delete().in('project_id', pids); if (id) d = d.neq('lead_id', id); r = await d; }
    const novo = await cxLeContatos(); if (cxState.scope) Object.assign(cxState.scope, novo);
    mpRender();
    if (r.error) { ov.querySelectorAll('button').forEach((x) => { x.disabled = false; }); ov.querySelector('#cx-ct-e').textContent = ctT('err') + r.error.message; return; }
    fim();
  };
  desenha(); q.oninput = desenha; setTimeout(() => q.focus(), 30);
  ls.onclick = (e) => { const b = e.target.closest('[data-ct]'); if (b) grava(b.getAttribute('data-ct')); };
  ov.querySelector('#cx-ct-c').onclick = fim;
  const z = ov.querySelector('#cx-ct-0'); if (z) z.onclick = () => grava(null);
}
// Toda linha que a tela pode ter aberta: a lista + os perdidos.
function cxAllRows() { const s = cxState.scope; return s ? (s.orders || []).concat(s.lostRows || []) : []; }
function cxStoreName(o) {
  const a = (cxState.scope.accounts || []).find((x) => x.id === o.account_id);
  return a ? (a.trade_name || a.legal_name || '—') : cT('no_store');
}
function cxHoje(d) { if (!d) return false; const x = new Date(d), h = new Date(); return x.getFullYear() === h.getFullYear() && x.getMonth() === h.getMonth() && x.getDate() === h.getDate(); }
function cxQuando(d) {
  if (!d) return '—';
  if (!cxHoje(d)) return cEsc(cDate(d));
  return '<b class="cx-hoje">' + cEsc(cT('today_at')) + ' ' + new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '</b>';
}
const CX_INATIVO_DIAS = 30;
function cxNetRows() {
  const s = cxState.scope; const f = cxState.net; const q = String((typeof mpState !== 'undefined' && mpState.q) || '').trim().toLowerCase();
  return s.orders.filter((o) => {
    if (f.loja && (o.account_id || '_') !== f.loja) return false;
    if (f.user && o.client_user_id !== f.user) return false;
    if (f.origem && !o._proj && cxOrigem(o) !== f.origem) return false;
    if (f.cli && cxCliNomeKey(o) !== f.cli) return false;
    if (f.cliente && cxClienteKey(o) !== f.cliente) return false;
    if (f.etapa === '_orders') { if (!['wait', 'pay', 'prod', 'ready'].includes(o._s)) return false; }
    else if (f.etapa && o._s !== f.etapa) return false;
    if (f.periodo === 'hoje' && !cxHoje(o._t)) return false;
    if ((f.periodo === '7' || f.periodo === '30') && !(o._t && new Date(o._t).getTime() >= Date.now() - Number(f.periodo) * 86400000)) return false;
    if (!q) return true;
    return [o.po_name, o.room_name, o.delivery_address, o.client_name, o._folder, o.invoice_number, cxStoreName(o), o.factory_number].concat(cxContatosDe([o]).map((c) => c.nome + ' ' + c.empresa)).some((v) => String(v || '').toLowerCase().includes(q));
  });
}
// 4ª coluna do filtro = PO (21/11, Matt: "trocar por PO, não client"). Projeto
// em construção: PO do projeto (_po); po_name dele é o nome do projeto.
function cxPoNome(o) { return String((o._proj ? o._po : o.po_name) || '').trim(); }
// CLIENTE (28/11, Matt: "acrescenta depois de vendedor uma aba pra cliente também, pra todos os usuários
// poderem filtrar por cliente"): nome do cliente do pedido / do projeto (client_info.name).
function cxCliNome(o) { return String(o.client_name || '').trim(); }
function cxCliNomeKey(o) { return cxCliNome(o).toLowerCase() || '_'; }
function cxClienteKey(o) { return cxPoNome(o).toLowerCase() || '_'; }
function cxUserLabel(uid, orders) {
  const m = cxState.scope.team[uid];
  if (m && m.email) return m.email;
  const pf = (cxState.scope.emails || {})[uid];
  if (pf && pf.email) return pf.email;
  const o = (orders || []).find((x) => x.client_user_id === uid && x.client_email);
  return o ? o.client_email : String(uid || '').slice(0, 8);
}
// Nome que aparece na tela pra uma pessoa: a EMPRESA dela (scope.nomes, ver
// cxLoadScope) e, sem empresa cadastrada, o e-mail de sempre.
function cxUserName(uid, orders) {
  const n = ((cxState.scope && cxState.scope.nomes) || {})[uid];
  return n || cxUserLabel(uid, orders);
}
// E-mail só quando o nome mostrado é a empresa (pra linha de baixo/dica).
function cxUserMail(uid, orders) {
  const n = ((cxState.scope && cxState.scope.nomes) || {})[uid];
  return n ? cxUserLabel(uid, orders) : '';
}
// ÁRVORE LADO A LADO (20/11, Matt: "mostrar a árvore lado a lado: FÁBRICA
// MATRIZ (depois pode haver centrais) — DEALER (mesma coisa que distribuidor)
// — VENDEDOR (contractor, arquiteto ou vendedor do dealer) — e cliente
// final"). Quatro colunas; clicar numa linha filtra as colunas à direita e a
// lista de pedidos de baixo. Clicar de novo solta o filtro.
function cxTreeCols() {
  const s = cxState.scope; const f = cxState.net;
  const val = (l) => l.reduce((a, o) => a + (o._n != null ? o._n : (o._l || 0)), 0);
  const item = (c, v, nome, sub, lista, on) => '<button type="button" class="cx-ci' + (on ? ' on' : '') + '" data-cx="col" data-c="' + c + '" data-v="' + cEsc(v) + '">'
    + '<span class="cx-ci-n">' + cEsc(nome) + (sub ? '<small>' + cEsc(sub) + '</small>' : '') + '</span><span class="cx-ci-q"><b>' + lista.length + '</b>' + (cxSeller() ? '' : '<small>' + cEsc(cMoney(val(lista))) + '</small>') + '</span></button>';
  // ÁRVORE COMPACTA (20/11, Matt: "troca toda essa altura só pela altura do
  // preto, e ao clicar no dealer aí abre a dropbox"): cada nível é UMA linha
  // com o que está escolhido; clicar abre a lista (com a lupa) por cima da tela.
  const col = (tit, corpo, n, busca, sel) => {
    const aberto = busca && cxState.colOpen === busca;
    const txt = sel ? sel.nome : (n ? cT('col_all') + ' (' + n + ')' : '—');
    return '<div class="cx-col cx-dd' + (aberto ? ' open' : '') + (sel ? ' has' : '') + '" data-cx-dd="' + (busca || '') + '">'
      + '<button type="button" class="cx-dd-btn" data-cx="ddopen" data-c="' + (busca || '') + '"' + (n ? '' : ' disabled') + '><span class="cx-dd-l">' + cEsc(tit) + '</span>'
      + '<span class="cx-dd-v">' + cEsc(txt) + '</span>' + (sel && sel.q ? '<span class="cx-dd-q">' + sel.q + '</span>' : '') + '<i class="cx-dd-a">▾</i></button>'
      + '<div class="cx-dd-pop"><label class="cx-col-s"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'
      + '<input type="search" data-cx-colq="' + busca + '" placeholder="' + cEsc(cT('col_find')) + '" value="' + cEsc(cxState.colQ[busca] || '') + '" autocomplete="off"></label>'
      + '<div class="cx-col-b" data-cx-colb="' + (busca || '') + '">' + corpo + '</div></div></div>';
  };
  const qtd = (lista) => '<b>' + lista.length + '</b>' + (cxSeller() ? '' : ' <small>' + cEsc(cMoney(val(lista))) + '</small>');
  let selLoja = null, selUser = null, selCli = null;
  const vazio = '<p class="hint cx-col-e">← ' + cEsc(cT('col_pick')) + '</p>';

  // 1) fábrica (matriz; as centrais entram aqui quando existirem)
  const fabricas = s.accounts.filter((a) => a.kind === 'factory');
  const fabNome = (fabricas[0] && (fabricas[0].trade_name || fabricas[0].legal_name)) || 'Legno';
  const c1 = (fabricas.length ? fabricas : [{ id: 'f', trade_name: 'Legno' }]).map((a) => item('fab', a.id, a.trade_name || a.legal_name || 'Legno', cT('matriz'), s.orders, cxState.net.fab && !f.loja)).join('');

  // 2) dealers (lojista e distribuidor são o mesmo nível)
  const porLoja = {}; s.orders.forEach((o) => { const k = o.account_id || '_'; (porLoja[k] = porLoja[k] || []).push(o); });
  // 21/11 (Matt: "tá mostrando dealers que estão dentro dos dealers conforme a
  // árvore"): loja SUSPENSA (o dono virou vendedor de outra loja em My company ›
  // People) ou recusada só aparece se ainda tiver algum projeto/pedido nela.
  const lojaViva = (a) => !['suspended', 'rejected'].includes(a.status) || (porLoja[a.id] || []).length > 0;
  const dealers = s.accounts.filter((a) => a.kind !== 'factory' && a.status !== 'draft' && lojaViva(a))
    .sort((a, b) => (porLoja[b.id] || []).length - (porLoja[a.id] || []).length || String(a.trade_name || a.legal_name || '').localeCompare(String(b.trade_name || b.legal_name || '')));
  // quem só enxerga UM dealer (o próprio lojista): ele já vem aberto, mostrando
  // tudo; clicar num vendedor afunila, clicar no dealer de novo volta pra tudo
  const unico = dealers.length === 1 && !porLoja._ ? dealers[0].id : '';
  const lojaSel = f.loja || unico;
  let c2 = dealers.map((a) => item('loja', a.id, a.trade_name || a.legal_name || '—', [a.billing_city, a.billing_state].filter(Boolean).join(', '), porLoja[a.id] || [], lojaSel === a.id)).join('');
  if (porLoja._) c2 += item('loja', '_', cT('no_store'), '', porLoja._, f.loja === '_');
  if (lojaSel) { const a = dealers.find((x) => x.id === lojaSel); selLoja = { nome: a ? (a.trade_name || a.legal_name || '—') : cT('no_store'), q: qtd(porLoja[lojaSel] || []) }; }

  // 3) vendedores do dealer escolhido (quem fez pedido + a equipe cadastrada)
  let c3 = vazio, nV = null;
  if (lojaSel) {
    const daLoja = porLoja[lojaSel] || [];
    const porUser = {}; daLoja.forEach((o) => { (porUser[o.client_user_id] = porUser[o.client_user_id] || []).push(o); });
    if (lojaSel !== '_') Object.keys(s.team).forEach((uid) => { if (s.team[uid].account_id === lojaSel && s.team[uid].active && !porUser[uid]) porUser[uid] = []; });
    const uids = Object.keys(porUser).sort((a, b) => porUser[b].length - porUser[a].length);
    nV = uids.length;
    const PAPEL = { pt: { owner: 'dono', manager: 'gerente', seller: 'vendedor', finance: 'financeiro' }, en: { owner: 'owner', manager: 'manager', seller: 'salesperson', finance: 'finance' }, es: { owner: 'dueño', manager: 'gerente', seller: 'vendedor', finance: 'finanzas' } }[cxLang()];
    const papel = (uid) => { const m = s.team[uid]; if (m) return PAPEL[m.role] || ''; const pf = (s.emails || {})[uid]; return pf ? (pf.role || '') : ''; };
    c3 = uids.map((uid) => item('user', uid, cxUserName(uid, daLoja), [papel(uid), cxUserMail(uid, daLoja)].filter(Boolean).join(' · '), porUser[uid], f.user === uid)).join('') || vazio;
    if (f.user) selUser = { nome: cxUserName(f.user, daLoja), q: qtd(porUser[f.user] || []) };
  }

  // 4) CLIENTE — de todos os pedidos/projetos que eu enxergo (afunila por dealer/vendedor se escolhidos)
  let cCli = '', nCli = null, selCliN = null;
  {
    const base = s.orders.filter((o) => (!f.loja || (o.account_id || '_') === f.loja) && (!f.user || o.client_user_id === f.user));
    const por = {}; const nome = {};
    base.forEach((o) => { const k = cxCliNomeKey(o); (por[k] = por[k] || []).push(o); if (!nome[k]) nome[k] = cxCliNome(o) || cT('no_client'); });
    const ks = Object.keys(por).sort((a, b) => (a === '_') - (b === '_') || nome[a].localeCompare(nome[b]));
    nCli = ks.length;
    cCli = ks.map((k) => item('cli', k, nome[k], '', por[k], f.cli === k)).join('');
    if (f.cli && por[f.cli]) selCliN = { nome: nome[f.cli], q: qtd(por[f.cli]) };
  }
  // 5) PO do pedido (projeto: PO do projeto) do dealer / vendedor / cliente escolhido
  let c4 = vazio, nC = null;
  if (lojaSel) {
    const base = s.orders.filter((o) => (o.account_id || '_') === lojaSel && (!f.user || o.client_user_id === f.user) && (!f.cli || cxCliNomeKey(o) === f.cli));
    const porCli = {}; const nomeCli = {};
    base.forEach((o) => { const k = cxClienteKey(o); (porCli[k] = porCli[k] || []).push(o); if (!nomeCli[k]) nomeCli[k] = cxPoNome(o) || cT('no_po'); });
    const ks = Object.keys(porCli).sort((a, b) => porCli[b].length - porCli[a].length || nomeCli[a].localeCompare(nomeCli[b]));
    nC = ks.length;
    c4 = ks.map((k) => item('cliente', k, nomeCli[k], '', porCli[k], f.cliente === k)).join('') || vazio;
    if (f.cliente && porCli[f.cliente]) selCli = { nome: nomeCli[f.cliente], q: qtd(porCli[f.cliente]) };
  }
  const fabOn = !f.own && !f.loja;
  return '<div class="cx-cols">'
    + '<div class="cx-col cx-dd cx-dd-fab' + (fabOn ? ' on' : '') + '"><button type="button" class="cx-dd-btn" data-cx="col" data-c="fab" data-v="f"><span class="cx-dd-l">' + cEsc(cT('col_factory')) + '</span>'
      + '<span class="cx-dd-v">' + cEsc(fabNome) + '</span><span class="cx-dd-q">' + qtd(s.orders) + '</span></button></div>'
    + col(cT('col_dealer'), c2 || vazio, dealers.length + (porLoja._ ? 1 : 0), 'loja', selLoja)
    + col(cT('col_seller'), c3, nV, 'user', selUser) + col(cT('col_cli'), cCli || vazio, nCli, 'cli', selCliN) + col(cT('col_client'), c4, nC, 'cliente', selCli) + '</div>';
}
// esconde as linhas da coluna que não batem com a lupa (sem redesenhar: o foco fica no campo)
function cxColFilter(chave) {
  const q = String(cxState.colQ[chave] || '').trim().toLowerCase();
  document.querySelectorAll('.cx-cols .cx-col-b[data-cx-colb="' + chave + '"] .cx-ci').forEach((el) => {
    el.style.display = (!q || el.classList.contains('on') || el.querySelector('.cx-ci-n').textContent.toLowerCase().includes(q)) ? '' : 'none';
  });
}
// TROCAR A LOJA DO PEDIDO — só admin (20/11, Matt: "eu como administrador
// quero poder passar esses pedidos sem loja pra uma loja — nem que eu crie uma
// distribuição de fábrica. deveria trocar de forma bem simples"). Clicar na
// loja da linha abre a lista de lojas; "+ Nova loja…" cria uma na hora (ativa,
// embaixo da fábrica). Na barra da lista dá pra passar TODOS os pedidos
// filtrados de uma vez. Projeto em construção não tem loja própria: segue a
// do usuário. O preço já congelado de pedido aprovado não muda.
function cxStoreOptions(atual, titulo) {
  const s = cxState.scope;
  const lojas = s.accounts.filter((a) => a.kind !== 'factory' && a.status !== 'draft' && a.status !== 'rejected' && (a.status !== 'suspended' || a.id === atual))
    .sort((a, b) => String(a.trade_name || a.legal_name || '').localeCompare(String(b.trade_name || b.legal_name || '')));
  return (titulo ? '<option value="">' + cEsc(titulo) + '</option>' : '')
    + lojas.map((a) => '<option value="' + cEsc(a.id) + '"' + (atual === a.id ? ' selected' : '') + '>' + cEsc(a.trade_name || a.legal_name || '—') + '</option>').join('')
    + '<option value="_"' + (!titulo && !atual ? ' selected' : '') + '>' + cEsc(cT('no_store')) + '</option><option value="__new">' + cEsc(cT('mv_new')) + '</option>';
}
async function cxMoveOrders(ids, destino) {
  const s = cxState.scope;
  if (!cxAdmin() || !s || !ids.length || !destino) return;
  let accId = destino === '_' ? null : destino;
  let nome = destino === '_' ? cT('no_store') : (cxState.accNames[destino] || '');
  try {
    if (destino === '__new') {
      nome = (prompt(cT('mv_new_q')) || '').trim();
      if (!nome) return mpRender();
      const fab = s.accounts.find((a) => a.kind === 'factory');
      const { data, error } = await supabaseClient.from('accounts')
        .insert({ kind: 'dealer', status: 'active', parent_account_id: fab ? fab.id : null, trade_name: nome }).select('id, kind, status, trade_name, parent_account_id').single();
      if (error) throw error;
      accId = data.id;
      s.accounts.push(Object.assign({ members: 0, factory_discount_pct: 0 }, data));
      cxState.accNames[accId] = nome;
    } else if (!confirm(cT('mv_confirm', { n: ids.length, loja: nome }))) return mpRender();   // 21/11: confirma SEMPRE (antes só com 2+)
    const pedidos = ids.filter((x) => !String(x).startsWith('proj:'));
    const projetos = ids.filter((x) => String(x).startsWith('proj:')).map((x) => String(x).slice(5));
    for (let i = 0; i < pedidos.length; i += 100) {
      const parte = pedidos.slice(i, i + 100);
      const { data, error } = await supabaseClient.from('orders').update({ account_id: accId }).in('id', parte).select('id');
      if (error) throw error;
      const ok = new Set((data || []).map((r) => r.id));
      s.orders.forEach((o) => { if (ok.has(o.id)) { o.account_id = accId; if (cxState.extra[o.id]) cxState.extra[o.id].account_id = accId; } });
    }
    // projeto (migration 310): a loja fica no próprio projeto e o pedido criado dele herda
    for (let i = 0; i < projetos.length; i += 100) {
      const parte = projetos.slice(i, i + 100);
      const { data, error } = await supabaseClient.from('user_projects').update({ account_id: accId }).in('id', parte).select('id');
      if (error) throw error;
      const ok = new Set((data || []).map((r) => 'proj:' + r.id));
      if (ok.size < parte.length && !ok.size) throw new Error(typeof I18n !== 'undefined' ? I18n.t('project.update_blocked') : 'blocked');
      s.orders.forEach((o) => { if (ok.has(o.id)) o.account_id = accId; });
    }
    const f = cxState.net; // a lista segue o pedido: fica na loja de destino
    if (f.loja) { f.loja = accId || '_'; f.user = ''; f.cliente = ''; f.cli = ''; }
  } catch (e) { alert((e && e.message) || String(e)); }
  mpRender();
}
// LISTA NUMERADA: um pedido/projeto por linha, o NÚMERO como primeira
// referência — projeto em construção = P0000123 (migration 313); pedido =
// número de fábrica, com o P de origem pequeno embaixo. 20/11, Matt: "por que
// não criar uma numeração com projetos de design, com P0000001... quando vira
// pedido aprovado ele ganha o número do pedido de fábrica" + "fica mais limpo
// e organizado". principal = true: é a lista da tela (títulos ordenam/filtram);
// false: itens de dentro de uma pasta.

// VALOR DE FÁBRICA COM DESCONTO + VENDA AO CLIENTE dos PROJETOS (21/11, Matt:
// "na aba projetos eu quero ver o valor fábrica já com desconto e valor de
// venda do cliente, pra ele ter mais controle dos pedidos dele e de seus
// vendedores"). Mesma conta do getDisplayPrice (portal-05), mas com a
// configuração do DEALER dono de cada linha (vendedor herda do dealer):
// custo = tabela − desconto + extras de custo; venda = custo × (1+margem) +
// extras de margem. Linha do próprio usuário usa getDisplayPrice direto.
// Extras de outro dealer só aparecem se o RLS deixar ler (migration 314 = admin).
async function cxLoadPricing(s, descConta) {
  const sb = supabaseClient;
  // 30/11: a linha "minha" usa os getters do portal — relê a config do banco antes
  if (typeof ensurePricingConfigFresh === 'function') { try { await ensurePricingConfigFresh(); } catch (e) { /* segue */ } }
  const meuId = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : null;
  const prof = {};
  const busca = async (ids) => {
    ids = ids.filter((u) => u && !prof[u]);
    for (let i = 0; i < ids.length; i += 150) {
      const CAMPOS = 'user_id, role, parent_dealer_user_id, resale_margin_pct, factory_discount_pct';
      let { data, error } = await sb.from('user_profiles').select(CAMPOS + ', seller_margin_pct').in('user_id', ids.slice(i, i + 150));
      if (error) ({ data, error } = await sb.from('user_profiles').select(CAMPOS).in('user_id', ids.slice(i, i + 150)));   // sem a migration 320
      if (error) break;
      (data || []).forEach((r) => { prof[r.user_id] = r; });
    }
  };
  await busca(Array.from(new Set(s.orders.map((o) => o.client_user_id).concat(s.orders.map((o) => o._pu).filter(Boolean)))));
  await busca(Array.from(new Set(Object.values(prof).map((r) => r.parent_dealer_user_id).filter(Boolean))));
  const dono = (uid) => { const r = prof[uid]; return r && r.role === 'vendedor' && r.parent_dealer_user_id ? r.parent_dealer_user_id : uid; };
  const donos = Array.from(new Set(s.orders.map((o) => dono(o.client_user_id)).filter(Boolean)));
  const extras = {};
  for (let i = 0; i < donos.length; i += 150) {
    const { data, error } = await sb.from('dealer_pricing_extras').select('*').in('dealer_user_id', donos.slice(i, i + 150));
    if (error) break;
    (data || []).forEach((x) => { (extras[x.dealer_user_id] = extras[x.dealer_user_id] || []).push(x); });
  }
  // MARGEM POR VENDEDOR (migration 320): vendedor com margem própria usa a dele
  const mgVend = (uid) => { const r = prof[uid]; return r && r.role === 'vendedor' && r.seller_margin_pct != null ? Number(r.seller_margin_pct) : null; };
  const aplica = (base, tab, lista) => (typeof applyPricingExtras === 'function') ? applyPricingExtras(base, tab, lista) : base;
  const r2 = (v) => Math.round(v * 100) / 100;
  s.orders.forEach((o) => {
    if (!o._proj) {
      // PEDIDO: líquido de fábrica já congelado; venda = líquido × (1+margem) + extras de margem da loja
      const tab = Number(o._l) || 0;
      const liq = o._n != null ? Number(o._n) : tab;
      if (o._n == null) { o._n = tab; o._d = 0; } // pedido sem loja/desconto: fábrica = tabela (era '—')
      const d = dono(o.client_user_id);
      const meu = meuId && (d === meuId || o.client_user_id === meuId);
      const mv = o.client_user_id === meuId ? null : mgVend(o.client_user_id);   // a minha já vem certa no getResaleMarginPct
      const mg = mv != null ? mv : meu && typeof getResaleMarginPct === 'function' ? (Number(getResaleMarginPct()) || 0) : (Number((prof[d] || {}).resale_margin_pct) || 0);
      const exM = meu && typeof resolveDealerPricingExtras === 'function' ? resolveDealerPricingExtras('margem') : (extras[d] || []).filter((x) => x.side === 'margem');
      o._v = r2(aplica(mg > 0 ? liq * (1 + mg / 100) : liq, tab, exM));
      return;
    }
    const tab = Number(o._l) || 0;
    // ATUALIZAR PREÇOS (29/11, Matt: "mudei a margem em Pessoas pra esse dealer e
    // preciso que o preço seja atualizado"): projeto com "Preço de" usa a config
    // DESSA pessoa (vendedor = desconto do dealer pai + margem dele), não a do dono.
    const quem = o._pu && o._pu !== meuId && prof[o._pu] ? o._pu : o.client_user_id;
    const d = dono(quem);
    const meu = meuId && quem === o.client_user_id && (d === meuId || o.client_user_id === meuId);
    const mvP = quem === meuId ? null : mgVend(quem);
    if (meu && typeof computeCustoBase === 'function' && typeof getDisplayPrice === 'function') {
      o._n = r2(computeCustoBase(tab));
      o._v = mvP != null && typeof resolveDealerPricingExtras === 'function'
        ? r2(aplica(o._n * (1 + mvP / 100), tab, resolveDealerPricingExtras('margem')))
        : r2(getDisplayPrice(tab));
      o._d = tab > 0 ? Math.round((1 - o._n / tab) * 1000) / 10 : 0;
      return;
    }
    const pd = prof[d] || {};
    const pct = pd.factory_discount_pct != null ? Number(pd.factory_discount_pct) : (descConta[o.account_id] != null ? descConta[o.account_id] : 0);
    const ex = extras[d] || [];
    const custo = aplica(tab * (1 - pct / 100), tab, ex.filter((x) => x.side === 'custo'));
    const mg = mvP != null ? mvP : (Number(pd.resale_margin_pct) || 0);
    const venda = aplica(mg > 0 ? custo * (1 + mg / 100) : custo, tab, ex.filter((x) => x.side === 'margem'));
    o._d = pct; o._n = r2(custo); o._v = r2(venda);
  });
  cxAplicaValorManual(s);
  // INVOICE/TAX/PAGAMENTO (migration 316) — sem ela, tax fica "—" e os botões não aparecem
  s.invOk = false;
  try { const r = await sb.rpc('factory_sales_tax_pct'); if (!r.error) { s.taxPct = r.data == null ? null : Number(r.data); s.invOk = true; } } catch (e) { /* 316 não rodou */ }
  if (s.invOk) {
    const ids = s.orders.filter((o) => !o._proj).map((o) => o.id);
    const porId = {}; s.orders.forEach((o) => { porId[o.id] = o; });
    for (let i = 0; i < ids.length; i += 150) {
      const { data, error } = await sb.from('orders').select('id, tax_pct, tax_amount, invoice_total, invoice_issued_at, invoice_number, invoice_path, payment_link, receipt_path, receipt_uploaded_at, paid_at').in('id', ids.slice(i, i + 150));
      if (error) { s.invOk = false; break; }
      (data || []).forEach((r) => { Object.assign(porId[r.id], r); });
    }
    // valor pago (migration 375) — sem ela, fica só pago/não pago
    s.paidOk = false;
    for (let i = 0; s.invOk && i < ids.length; i += 150) {
      const { data, error } = await sb.from('orders').select('id, amount_paid').in('id', ids.slice(i, i + 150));
      if (error) break;
      s.paidOk = true;
      (data || []).forEach((r) => { porId[r.id].amount_paid = r.amount_paid; });
    }
  }
  // PAGAMENTO (migration 330): condições da fábrica + escolha de cada pedido. Sem a 330, s.payOk = false.
  s.payOk = false; s.payTerms = null;
  if (s.invOk) {
    try {
      const rt = await sb.rpc('factory_payment_terms');
      if (!rt.error) {
        s.payTerms = rt.data || {}; s.payOk = true;
        const ids2 = s.orders.filter((o) => !o._proj).map((o) => o.id); const porId2 = {}; s.orders.forEach((o) => { porId2[o.id] = o; });
        for (let i = 0; i < ids2.length; i += 150) {
          const { data, error } = await sb.from('orders').select('id, pay_method, pay_discount_pct, pay_discount_amount, pay_early').in('id', ids2.slice(i, i + 150));
          if (error) { s.payOk = false; break; }
          (data || []).forEach((r) => { Object.assign(porId2[r.id], r); });
        }
        // plano (total × 50/50) e entrada paga — migration 333; sem ela tudo segue como 'total'
        s.planOk = false;
        if (s.payOk) for (let i = 0; i < ids2.length; i += 150) {
          const { data, error } = await sb.from('orders').select('id, pay_plan, pay_deposit_at').in('id', ids2.slice(i, i + 150));
          if (error) break;
          s.planOk = true; (data || []).forEach((r) => { Object.assign(porId2[r.id], r); });
        }
      }
    } catch (e) { /* 330 não rodou */ }
  }
  // SEM COBRANÇA (430): mostruário / assistência / protótipo. Sem a 430, ncOk = false e o menu não aparece.
  s.ncOk = false;
  try {
    const rn = await sb.from('orders').select('id, no_charge_type, no_charge_at').not('no_charge_type', 'is', null).limit(5000);
    if (!rn.error) { s.ncOk = true; const nm = {}; (rn.data || []).forEach((r) => { nm[r.id] = r; }); s.orders.forEach((o) => { if (nm[o.id]) Object.assign(o, nm[o.id]); }); }
  } catch (e) { /* 430 não rodou */ }
  s.orders.forEach((o) => { if (!o._proj) cxCalcTax(o, s); });
  // QUICKBOOKS (migration 318): s.qbo = undefined (318 não rodou) | null (não é
  // admin) | { connected, environment, company_name, … }. As colunas qbo_* dos
  // pedidos vêm numa consulta separada pra não derrubar a de cima sem a 318.
  s.qbo = undefined;
  try { const r = await sb.rpc('qbo_status'); if (!r.error) s.qbo = r.data || null; } catch (e) { /* 318 não rodou */ }
  if (s.qbo !== undefined && s.invOk) {
    const ids = s.orders.filter((o) => !o._proj).map((o) => o.id);
    const porId = {}; s.orders.forEach((o) => { porId[o.id] = o; });
    for (let i = 0; i < ids.length; i += 150) {
      const { data, error } = await sb.from('orders').select('id, qbo_invoice_id, qbo_doc_number, qbo_balance, qbo_paid_at').in('id', ids.slice(i, i + 150));
      if (error) break;
      (data || []).forEach((r) => { Object.assign(porId[r.id], r); });
    }
    // 23/12 (429): VENDA DIRETA — loja da fábrica (Clermont). Sem a 429: segue sem.
    for (let i = 0; i < ids.length; i += 150) {
      const r429 = await sb.from('orders').select('id, sale_net_total, invoice_customer_id, invoice_customer_name').in('id', ids.slice(i, i + 150));
      if (r429.error) break;
      (r429.data || []).forEach((r) => { if (porId[r.id]) Object.assign(porId[r.id], r); });
    }
    if (cxAdmin()) { const rd = await sb.from('account_direct_sale').select('account_id'); s.direta = new Set(rd.error ? [] : (rd.data || []).map((r) => r.account_id)); }
    // 03/12 (migration 373): 50/50 com 2 invoices — saldo, link do saldo, datas. Sem a 373: segue sem.
    for (let i = 0; i < ids.length; i += 150) {
      const r373 = await sb.from('orders').select('id, qbo_balance_invoice_id, qbo_balance_doc_number, qbo_balance_link, qbo_balance_due, qbo_invoice_date, bank_confirmation').in('id', ids.slice(i, i + 150));
      if (r373.error) break;
      (r373.data || []).forEach((r) => { if (porId[r.id]) Object.assign(porId[r.id], r); });
    }
  }
}
// tax do pedido: congelado na invoice; senão isento (tax exemption válido) = 0; senão alíquota da fábrica
function cxIsento(o, s) {
  const a = (s.accounts || []).find((x) => x.id === o.account_id);
  return !!(a && a.tax_exempt_status === 'valid' && a.tax_exempt_valid_until && String(a.tax_exempt_valid_until) >= new Date().toISOString().slice(0, 10));
}
// VALORES CONGELADOS DEPOIS DA INVOICE (03/12, Matt: "depois que subi uma invoice os valores não podem
// mudar mais… alterar os antigos de forma administrativa e pontual"). Pedido com invoice manual grava
// valor base / tax / total do jeito que está na tela; a migration 374 impede mudar depois, só pela
// RPC admin_set_order_values (✎ no valor base, administrador).
async function cxCongelaValores(lista) {
  const sb = supabaseClient;
  for (const o of lista || []) {
    if (!o || o._proj || !o.invoice_path || o.qbo_invoice_id || o.tax_amount != null || o._it == null || o._tx == null) continue;
    const net = Math.round((Number(o._it) - Number(o._tx)) * 100) / 100;
    const patch = { tax_amount: Number(o._tx), tax_pct: net > 0 ? Math.round(Number(o._tx) / net * 100000) / 1000 : 0, invoice_total: Number(o._it) };
    if (o.price_net_total == null) Object.assign(patch, { price_list_total: net, price_discount_pct: 0, price_net_total: net });
    try { const { error } = await sb.from('orders').update(patch).eq('id', o.id); if (!error) Object.assign(o, patch); } catch (e) { /* 374 não rodou ou sem permissão */ }
  }
}
function cxAjustaValores(o) {
  if (!cxAdmin() || !o || o._proj) return;
  // venda direta (429): aqui gravaria a venda por cima do preço de fábrica. O valor é o da invoice, no QuickBooks
  if (o.sale_net_total != null) return alert({ pt: 'Venda direta: o valor é o da invoice no QuickBooks. Mude lá e o portal acompanha.', es: 'Venta directa: el valor es el de la factura en QuickBooks. Cámbielo allí y el portal lo sigue.' }[cxLang()] || 'Direct sale: the amount is the QuickBooks invoice. Change it there and the portal follows.');
  document.getElementById('cx-ordval')?.remove();
  const L = { pt: ['Ajustar valores do pedido', 'Valor base', 'Tax', 'Total da invoice', 'Salvar', 'Cancelar', 'Os valores ficam congelados; só o administrador muda por aqui.'], es: ['Ajustar valores del pedido', 'Valor base', 'Impuesto', 'Total de la factura', 'Guardar', 'Cancelar', 'Los valores quedan congelados; solo el administrador los cambia aquí.'] }[cxLang()] || ['Adjust order values', 'Base amount', 'Tax', 'Invoice total', 'Save', 'Cancel', 'Values are frozen; only an admin can change them here.'];
  const base0 = cxBase(o), tax0 = Number(o._tx) || 0;
  const ov = document.createElement('div');
  ov.id = 'cx-ordval';
  ov.style.cssText = 'position:fixed;inset:0;z-index:5000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center';
  const inp = (id, v) => '<input id="' + id + '" type="number" step="0.01" min="0" value="' + (v == null ? '' : Number(v).toFixed(2)) + '" style="width:100%;box-sizing:border-box;padding:8px;border:1px solid #ccc;border-radius:6px;margin-bottom:12px;text-align:right">';
  ov.innerHTML = '<div style="background:#fff;border-radius:10px;padding:20px 22px;width:min(380px,92vw);box-shadow:0 10px 40px rgba(0,0,0,.25);font-size:14px;color:#222">'
    + '<h3 style="margin:0 0 4px;font-size:17px">' + cEsc(L[0]) + ' ' + cEsc(o.factory_number != null ? String(o.factory_number).padStart(5, '0') : '') + '</h3>'
    + '<div style="color:#777;font-size:12px;margin-bottom:14px">' + cEsc(L[6]) + '</div>'
    + '<label style="display:block;font-weight:600;margin-bottom:4px">' + cEsc(L[1]) + '</label>' + inp('cx-ov-n', base0)
    + '<label style="display:block;font-weight:600;margin-bottom:4px">' + cEsc(L[2]) + '</label>' + inp('cx-ov-t', tax0)
    + '<div style="display:flex;justify-content:space-between;font-weight:700;margin:4px 0 8px"><span>' + cEsc(L[3]) + '</span><span id="cx-ov-tot"></span></div>'
    + '<div id="cx-ov-err" style="color:#b3261e;font-size:12px;min-height:16px"></div>'
    + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">'
    + '<button type="button" id="cx-ov-c" class="cx-mini" style="color:#333;background:#fff;border:1px solid #ccc">' + cEsc(L[5]) + '</button>'
    + '<button type="button" id="cx-ov-s" class="cx-mini" style="color:#fff;background:#2f6f4f;border-color:#2f6f4f">' + cEsc(L[4]) + '</button></div></div>';
  document.body.appendChild(ov);
  const $ = (id) => document.getElementById(id);
  const tot = () => { const n = Number($('cx-ov-n').value) || 0, t = Number($('cx-ov-t').value) || 0; $('cx-ov-tot').textContent = cMoney(Math.round((n + t) * 100) / 100); };
  $('cx-ov-n').oninput = tot; $('cx-ov-t').oninput = tot; tot();
  $('cx-ov-c').onclick = () => ov.remove();
  $('cx-ov-s').onclick = async () => {
    const n = Number($('cx-ov-n').value), t = Number($('cx-ov-t').value);
    if (!(n >= 0) || !(t >= 0)) { $('cx-ov-err').textContent = '?'; return; }
    const btn = $('cx-ov-s'); btn.disabled = true;
    const { data, error } = await supabaseClient.rpc('admin_set_order_values', { p_order: o.id, p_net: n, p_tax: t });
    if (error) { btn.disabled = false; $('cx-ov-err').textContent = /admin_set_order_values/.test(error.message || '') ? 'Rode a migration 374.' : error.message; return; }
    Object.assign(o, data || {}, { price_list_total: o.price_list_total == null ? n : o.price_list_total });
    o._n = Number(o.price_net_total); o._tx = Number(o.tax_amount); o._it = Number(o.invoice_total);
    ov.remove();
    mpRender();
  };
}
function cxCalcTax(o, s) {
  const net = o._n != null ? Number(o._n) : (Number(o._l) || 0);
  o._ex = false;
  if (o.tax_amount != null) { o._tx = Number(o.tax_amount); o._it = o.invoice_total != null ? Number(o.invoice_total) : net + o._tx; o._ex = cxIsento(o, s); return; } // 18/12: 'isento' só com tax exemption válido (tax 0 por outro motivo mostra $0.00)
  if (cxIsento(o, s)) { o._ex = true; o._tx = 0; o._it = net; return; }
  if (s.taxPct == null) { o._tx = null; o._it = net; return; }
  o._tx = Math.round(net * s.taxPct) / 100; o._it = Math.round((net + o._tx) * 100) / 100;
}
// COLUNA TAX da aba Orders (02/12, Matt: "não posso colocar um valor sem a tax… tem que bater com o
// QuickBooks"). Com invoice no QuickBooks = o tax que o QuickBooks calculou (gravado no pedido pela
// qbo-invoice / 372). Sem invoice lá ainda = estimativa do portal, marcada "est." (vira o valor do
// QuickBooks quando a invoice nasce; se diferir, vale o do QuickBooks).
// VALOR BASE antes do tax (03/12, Matt: "preciso valor base aqui antes do tax")
function cxBase(o) {
  if (!o || o._proj) return null;
  if (o._it != null) return Number(o._it) - (Number(o._tx) || 0);
  return o._n != null ? Number(o._n) : null;
}
// ---------- PEDIDO SEM COBRANÇA (23/12, migration 430) ----------
// Matt: "mostruário, assistência ou protótipo, ambos zeram a cobrança, e entra como liberado automático.
// isso só administrador mesmo!". Grava só pela RPC admin_set_no_charge. O valor de fábrica (_n) fica: é o custo.
const NC_TXT = {
  pt: { showroom: 'Mostruário', service: 'Assistência', prototype: 'Protótipo', tip: 'sem cobrança', menu: 'Sem cobrança…', menu_on: 'Sem cobrança: {t}…', t: 'Pedido sem cobrança', sub: 'Zera a cobrança e libera a produção na hora. A coleta libera sozinha quando tudo estiver apontado.', apr: 'Este pedido está aguardando aprovação: ele também vai ser aprovado agora.', off: 'Voltar a cobrar', save: 'Confirmar', cancel: 'Cancelar', pick: 'Escolha o tipo.', off_ok: 'O pedido voltou a cobrar, mas continua liberado: já entrou em lote ou já saiu da fábrica.', foot: 'Pedidos sem cobrança', rt: 'Sem cobrança por mês', rs: 'Valor de fábrica dos pedidos que não foram cobrados.', mes: 'Mês', tot: 'Total', none: 'Nenhum pedido sem cobrança ainda.', close: 'Fechar' },
  en: { showroom: 'Showroom', service: 'Service', prototype: 'Prototype', tip: 'no charge', menu: 'No charge…', menu_on: 'No charge: {t}…', t: 'No-charge order', sub: 'Sets the charge to zero and releases production now. Pickup is released once everything is scanned.', apr: 'This order is waiting approval: it will also be approved now.', off: 'Charge again', save: 'Confirm', cancel: 'Cancel', pick: 'Choose the type.', off_ok: 'The order is charged again but stays released: it is already in a batch or has left the factory.', foot: 'No-charge orders', rt: 'No-charge by month', rs: 'Factory value of orders that were not charged.', mes: 'Month', tot: 'Total', none: 'No no-charge orders yet.', close: 'Close' },
  es: { showroom: 'Muestrario', service: 'Asistencia', prototype: 'Prototipo', tip: 'sin cobro', menu: 'Sin cobro…', menu_on: 'Sin cobro: {t}…', t: 'Pedido sin cobro', sub: 'Pone el cobro en cero y libera la producción ahora. El retiro se libera solo cuando todo esté escaneado.', apr: 'Este pedido espera aprobación: también se aprobará ahora.', off: 'Volver a cobrar', save: 'Confirmar', cancel: 'Cancelar', pick: 'Elija el tipo.', off_ok: 'El pedido vuelve a cobrarse, pero sigue liberado: ya entró en lote o ya salió.', foot: 'Pedidos sin cobro', rt: 'Sin cobro por mes', rs: 'Valor de fábrica de los pedidos que no se cobraron.', mes: 'Mes', tot: 'Total', none: 'Aún no hay pedidos sin cobro.', close: 'Cerrar' }
};
const NC_TIPOS = ['service', 'showroom', 'prototype'];
function ncT(k) { return (NC_TXT[cxLang()] || NC_TXT.en)[k] || k; }
function cxNcPode(o) { const s = cxState.scope || {}; return !!(s.ncOk && cxAdmin() && o && !o._proj && !cxInvTeste(o) && !(o.invoice_number || o.qbo_invoice_id || o.invoice_path || o.paid_at || o.qbo_paid_at || o.pay_deposit_at)); }
function cxNcJanela(html) {
  document.getElementById('cx-nc')?.remove();
  const ov = document.createElement('div');
  ov.id = 'cx-nc';
  ov.style.cssText = 'position:fixed;inset:0;z-index:5000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;padding:12px';
  ov.innerHTML = '<div style="background:#fff;border-radius:10px;padding:20px 22px;width:min(440px,94vw);max-height:90vh;overflow:auto;box-sizing:border-box;box-shadow:0 10px 40px rgba(0,0,0,.25);font-size:14px;color:#222">' + html + '</div>';
  document.body.appendChild(ov);
  return ov;
}
function cxSemCobranca(id) {
  const s = cxState.scope; const o = s && s.orders.find((x) => x.id === id);
  if (!o || !cxNcPode(o)) return;
  const n = Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : '';
  const branco = 'color:#333;background:#fff;border:1px solid #ccc', verde = 'color:#fff;background:#2f6f4f;border-color:#2f6f4f';
  const ov = cxNcJanela('<h3 style="margin:0 0 4px;font-size:17px">' + cEsc(ncT('t')) + '</h3><div style="margin-bottom:10px"><b>' + cEsc(n) + '</b> ' + cEsc(o.po_name || '') + '</div>'
    + '<div style="color:#777;font-size:12px;margin-bottom:12px">' + cEsc(ncT('sub')) + (o.status === 'submitted' ? '<br><b style="color:#8a5a00">' + cEsc(ncT('apr')) + '</b>' : '') + '</div>'
    + NC_TIPOS.map((t) => '<label style="display:flex;gap:8px;align-items:center;padding:10px;border:1px solid #ddd;border-radius:8px;margin-bottom:8px;cursor:pointer"><input type="radio" name="cx-nc-t" value="' + t + '"' + (o.no_charge_type === t ? ' checked' : '') + ' style="width:auto;margin:0"> ' + cEsc(ncT(t)) + '</label>').join('')
    + '<div data-e style="color:#b3261e;font-size:12px;min-height:18px"></div><div style="display:flex;gap:8px;margin-top:6px">'
    + (o.no_charge_type ? '<button type="button" data-off class="cx-mini" style="' + branco + ';color:#b3261e">' + cEsc(ncT('off')) + '</button>' : '')
    + '<span style="flex:1"></span><button type="button" data-c class="cx-mini" style="' + branco + '">' + cEsc(ncT('cancel')) + '</button><button type="button" data-s class="cx-mini" style="' + verde + '">' + cEsc(ncT('save')) + '</button></div>');
  const err = ov.querySelector('[data-e]');
  const grava = async (tipo) => {
    ov.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    const { data, error } = await supabaseClient.rpc('admin_set_no_charge', { p_order: id, p_type: tipo });
    if (error) { ov.querySelectorAll('button').forEach((b) => { b.disabled = false; }); err.textContent = error.message; return; }
    ov.remove();
    if (!tipo && data && data.finance_released_at) alert(ncT('off_ok'));
    cxState.scope = null; if (typeof mpLoad === 'function') mpLoad();
  };
  ov.querySelector('[data-c]').onclick = () => ov.remove();
  ov.querySelector('[data-s]').onclick = () => { const r = ov.querySelector('input[name="cx-nc-t"]:checked'); if (!r) { err.textContent = ncT('pick'); return; } if (r.value === o.no_charge_type) return ov.remove(); grava(r.value); };
  const off = ov.querySelector('[data-off]'); if (off) off.onclick = () => grava(null);
}
// quanto custou por mês (valor de fábrica), pela data em que foi marcado
function cxNcResumo() {
  const s = cxState.scope; if (!s || !cxAdmin()) return;
  const vis = new Set(), l = [].concat(s.live || [], s.orders || [], s.old || []).filter((o) => o && !o._proj && o.no_charge_type && !vis.has(o.id) && vis.add(o.id));
  const m = {};
  l.forEach((o) => { const d = new Date(o.no_charge_at || o.approved_at || Date.now()); const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); const g = m[k] = m[k] || { q: 0 }; g[o.no_charge_type] = (g[o.no_charge_type] || 0) + (Number(o._n) || 0); g.q++; });
  const loc = { pt: 'pt-BR', es: 'es' }[cxLang()] || 'en-US', c = 'padding:7px 4px;border-bottom:1px solid #eee;text-align:right;', e = 'text-align:left';
  const ov = cxNcJanela('<h3 style="margin:0 0 4px;font-size:17px">' + cEsc(ncT('rt')) + '</h3><div style="color:#777;font-size:12px;margin-bottom:12px">' + cEsc(ncT('rs')) + '</div>'
    + (l.length ? '<table style="width:100%;border-collapse:collapse;font-size:13px"><tr style="font-size:12px;color:#777"><th style="' + c + e + '">' + cEsc(ncT('mes')) + '</th>' + NC_TIPOS.map((t) => '<th style="' + c + '">' + cEsc(ncT(t)) + '</th>').join('') + '<th style="' + c + '">' + cEsc(ncT('tot')) + '</th></tr>'
      + Object.keys(m).sort().reverse().map((k) => '<tr><td style="' + c + e + '">' + cEsc(new Date(Number(k.slice(0, 4)), Number(k.slice(5)) - 1, 1).toLocaleDateString(loc, { month: 'short', year: 'numeric' })) + ' (' + m[k].q + ')</td>' + NC_TIPOS.map((t) => '<td style="' + c + '">' + (m[k][t] ? cEsc(cMoney(m[k][t])) : '—') + '</td>').join('') + '<td style="' + c + 'font-weight:700">' + cEsc(cMoney(NC_TIPOS.reduce((x, t) => x + (m[k][t] || 0), 0))) + '</td></tr>').join('') + '</table>'
      : '<div style="color:#777">' + cEsc(ncT('none')) + '</div>')
    + '<div style="text-align:right;margin-top:14px"><button type="button" data-c class="cx-mini" style="color:#333;background:#fff;border:1px solid #ccc">' + cEsc(ncT('close')) + '</button></div>');
  ov.querySelector('[data-c]').onclick = () => ov.remove();
}
// ---------- VENDA DIRETA DA LOJA DA FÁBRICA (23/12, migration 429) ----------
// Matt: a Legno manda a invoice direto pro cliente da loja de Clermont, com o preço de VENDA; "o spread
// fica todo da loja"; "outras revendas isso não funciona, é bem específico da Legno Home". Só as lojas de
// account_direct_sale. orders.sale_net_total = venda sem tax; price_net_total segue sendo o de fábrica.
const VD_TXT = {
  pt: { t: 'Invoice direto pro cliente', sub: 'A Legno fatura o cliente final. O spread fica todo da loja.', cli: 'Cliente no QuickBooks', busca: 'Digite pra buscar', load: 'Buscando os clientes no QuickBooks…', none: 'Nenhum cliente com esse nome. Crie no QuickBooks e clique em ↻.', ped: 'Pedido', fab: 'Fábrica', venda: 'Venda sem tax', spread: 'Spread da loja', tot: 'Total', tax: 'O tax é calculado pelo QuickBooks em cima da venda.', go: 'Gerar invoice', cancel: 'Cancelar', e_cli: 'Escolha o cliente.', e_val: 'Confira o preço de venda de cada pedido.', low: 'A venda está abaixo do preço de fábrica. Gerar mesmo assim?', nomail: 'sem e-mail', n_fab: 'fábrica', n_loja: 'loja', n_disc: 'desc. pagto', nota: 'direto pro cliente' },
  en: { t: 'Invoice straight to the client', sub: 'Legno bills the end client. The whole spread belongs to the store.', cli: 'QuickBooks customer', busca: 'Type to search', load: 'Loading QuickBooks customers…', none: 'No customer with that name. Create it in QuickBooks and click ↻.', ped: 'Order', fab: 'Factory', venda: 'Sale before tax', spread: 'Store spread', tot: 'Total', tax: 'QuickBooks calculates the tax on the sale price.', go: 'Create invoice', cancel: 'Cancel', e_cli: 'Choose the customer.', e_val: 'Check the sale price of each order.', low: 'The sale is below the factory price. Create it anyway?', nomail: 'no e-mail', n_fab: 'factory', n_loja: 'store', n_disc: 'pay disc.', nota: 'direct to client' },
  es: { t: 'Factura directa al cliente', sub: 'Legno factura al cliente final. Todo el spread queda para la tienda.', cli: 'Cliente en QuickBooks', busca: 'Escriba para buscar', load: 'Buscando los clientes en QuickBooks…', none: 'Ningún cliente con ese nombre. Créelo en QuickBooks y haga clic en ↻.', ped: 'Pedido', fab: 'Fábrica', venda: 'Venta sin impuesto', spread: 'Spread de la tienda', tot: 'Total', tax: 'QuickBooks calcula el impuesto sobre la venta.', go: 'Generar factura', cancel: 'Cancelar', e_cli: 'Elija el cliente.', e_val: 'Revise el precio de venta de cada pedido.', low: 'La venta está por debajo del precio de fábrica. ¿Generar igual?', nomail: 'sin e-mail', n_fab: 'fábrica', n_loja: 'tienda', n_disc: 'desc. pago', nota: 'directo al cliente' }
};
function vdT(k) { return (VD_TXT[cxLang()] || VD_TXT.en)[k] || k; }
function cxEhDireta(o) { const s = cxState.scope || {}; return !!(o && !o._proj && s.direta && s.direta.has(o.account_id)); }
// o que fica pra loja: venda − desconto de pagamento − preço de fábrica
function cxSpread(o) { return Math.round(((Number(o.sale_net_total) || 0) - (Number(o.pay_discount_amount) || 0) - (Number(o.price_net_total != null ? o.price_net_total : o._n) || 0)) * 100) / 100; }
function cxNotaDireta(ped) {
  const fab = ped.reduce((t, o) => t + (Number(o.price_net_total != null ? o.price_net_total : o._n) || 0), 0);
  const desc = ped.reduce((t, o) => t + (Number(o.pay_discount_amount) || 0), 0);
  const sp = ped.reduce((t, o) => t + cxSpread(o), 0);
  const cli = [...new Set(ped.map((o) => o.invoice_customer_name).filter(Boolean))].join(', ');
  const l = [vdT('nota'), vdT('n_fab') + ' ' + cMoney(fab)];
  if (desc > 0.004) l.push(vdT('n_disc') + ' −' + cMoney(desc));
  return '<div class="cx-dnote" title="' + cEsc(cli) + '">' + l.map(cEsc).join('<br>') + '<br><b style="color:' + (sp < 0 ? '#b3261e' : '#2f6f4f') + '">' + cEsc(vdT('n_loja') + ' ' + cMoney(sp)) + '</b></div>';
}
// janela: cliente do QuickBooks + preço de venda de cada pedido. Promise<{customer_id, sales}|null>
function cxVendaDireta(ped) {
  return new Promise((resolve) => {
    document.getElementById('cx-vd')?.remove();
    const novos = ped.filter((o) => !o.qbo_invoice_id);
    const jaCli = (ped.find((o) => o.qbo_invoice_id && o.invoice_customer_id) || {}).invoice_customer_id || null;
    let lista = [], sel = null;
    const ov = document.createElement('div');
    ov.id = 'cx-vd';
    ov.style.cssText = 'position:fixed;inset:0;z-index:5000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;padding:12px';
    const cel = 'padding:7px 6px;border-bottom:1px solid #eee;';
    ov.innerHTML = '<div style="background:#fff;border-radius:10px;padding:20px 22px;width:min(620px,96vw);max-height:92vh;overflow:auto;box-sizing:border-box;box-shadow:0 10px 40px rgba(0,0,0,.25);font-size:14px;color:#222">'
      + '<h3 style="margin:0 0 4px;font-size:17px">' + cEsc(vdT('t')) + '</h3><div style="color:#777;font-size:12px;margin-bottom:14px">' + cEsc(vdT('sub')) + '</div>'
      + '<label for="cx-vd-q" style="display:block;font-weight:600;margin-bottom:4px">' + cEsc(vdT('cli')) + '</label>'
      + '<div style="display:flex;gap:6px"><input id="cx-vd-q" type="text" autocomplete="off" placeholder="' + cEsc(vdT('busca')) + '" style="flex:1;min-width:0;box-sizing:border-box;padding:8px;border:1px solid #ccc;border-radius:6px"><button type="button" id="cx-vd-r" class="cx-mini" style="color:#333;background:#fff;border:1px solid #ccc" title="QuickBooks">↻</button></div>'
      + '<div id="cx-vd-l" style="border:1px solid #eee;border-radius:6px;margin:6px 0 14px;height:150px;overflow:auto"></div>'
      + '<table style="width:100%;border-collapse:collapse"><thead><tr style="font-size:12px;color:#777;text-align:right"><th style="' + cel + 'text-align:left">' + cEsc(vdT('ped')) + '</th><th style="' + cel + '">' + cEsc(vdT('fab')) + '</th><th style="' + cel + '">' + cEsc(vdT('venda')) + '</th><th style="' + cel + '">' + cEsc(vdT('spread')) + '</th></tr></thead><tbody>'
      + novos.map((o) => '<tr style="text-align:right"><td style="' + cel + 'text-align:left"><b>' + cEsc(o.factory_number != null ? String(o.factory_number).padStart(5, '0') : '') + '</b> ' + cEsc(o.po_name || o._pname || '') + '</td><td style="' + cel + '">' + cEsc(cMoney(Number(o._n) || 0)) + '</td>'
        + '<td style="' + cel + '"><input type="number" step="0.01" min="0" data-vd="' + cEsc(o.id) + '" value="' + (Number(o.sale_net_total != null ? o.sale_net_total : o._v) || 0).toFixed(2) + '" style="width:112px;box-sizing:border-box;padding:6px;border:1px solid #ccc;border-radius:6px;text-align:right"></td><td style="' + cel + '" data-vds="' + cEsc(o.id) + '"></td></tr>').join('')
      + '</tbody><tfoot><tr style="text-align:right;font-weight:700"><td style="' + cel + 'text-align:left">' + cEsc(vdT('tot')) + '</td><td style="' + cel + '" id="cx-vd-tf"></td><td style="' + cel + '" id="cx-vd-tv"></td><td style="' + cel + '" id="cx-vd-ts"></td></tr></tfoot></table>'
      + '<div style="color:#777;font-size:12px;margin-top:8px">' + cEsc(vdT('tax')) + '</div><div id="cx-vd-e" style="color:#b3261e;font-size:12px;min-height:18px;margin-top:4px"></div>'
      + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button type="button" id="cx-vd-c" class="cx-mini" style="color:#333;background:#fff;border:1px solid #ccc">' + cEsc(vdT('cancel')) + '</button><button type="button" id="cx-vd-s" class="cx-mini" style="color:#fff;background:#2f6f4f;border-color:#2f6f4f">' + cEsc(vdT('go')) + '</button></div></div>';
    document.body.appendChild(ov);
    const $ = (id) => document.getElementById(id);
    const val = (o) => Math.round((Number(ov.querySelector('[data-vd="' + o.id + '"]').value) || 0) * 100) / 100;
    const conta = () => {
      let f = 0, v = 0;
      novos.forEach((o) => { const n = Number(o._n) || 0, x = val(o); f += n; v += x; const c = ov.querySelector('[data-vds="' + o.id + '"]'); c.textContent = cMoney(Math.round((x - n) * 100) / 100); c.style.color = x < n ? '#b3261e' : '#2f6f4f'; });
      $('cx-vd-tf').textContent = cMoney(f); $('cx-vd-tv').textContent = cMoney(v); $('cx-vd-ts').textContent = cMoney(Math.round((v - f) * 100) / 100);
      return { f, v };
    };
    const desenha = () => {
      const q = $('cx-vd-q').value.trim().toLowerCase();
      const l = lista.filter((c) => (jaCli ? c.id === String(jaCli) : sel && sel.name.toLowerCase() === q) || (!jaCli && (!q || (c.name + ' ' + (c.company || '') + ' ' + (c.email || '')).toLowerCase().includes(q)))).slice(0, 80);
      $('cx-vd-l').innerHTML = l.length ? l.map((c) => '<div role="button" tabindex="0" data-c="' + cEsc(c.id) + '" style="padding:7px 10px;cursor:pointer;border-bottom:1px solid #f3f3f3' + (sel && sel.id === c.id ? ';background:#e5f1ea;font-weight:600' : '') + '">' + (sel && sel.id === c.id ? '✓ ' : '') + cEsc(c.name) + ' <small style="color:#888;font-weight:400">' + cEsc(c.email || vdT('nomail')) + '</small></div>').join('')
        : '<div style="padding:10px;color:#777">' + cEsc(vdT('none')) + '</div>';
    };
    const carrega = async (forca) => {
      $('cx-vd-l').innerHTML = '<div style="padding:10px;color:#777">' + cEsc(vdT('load')) + '</div>';
      try {
        if (forca || !cxState.qbClientes) cxState.qbClientes = (await cxQbCall('qbo-invoice', { action: 'customers' })).customers || [];
        if (!document.body.contains(ov)) return;
        lista = cxState.qbClientes;
        if (jaCli) sel = lista.find((c) => c.id === String(jaCli)) || null;
        desenha();
      } catch (e) { if (document.body.contains(ov)) { $('cx-vd-l').innerHTML = ''; $('cx-vd-e').textContent = (e && e.message) || String(e); } }
    };
    const escolhe = (el) => { const d = el && el.closest('[data-c]'); if (!d) return; sel = lista.find((c) => c.id === d.dataset.c) || null; $('cx-vd-e').textContent = ''; desenha(); };
    $('cx-vd-l').onclick = (e) => escolhe(e.target);
    $('cx-vd-l').onkeydown = (e) => { if (e.key === 'Enter') escolhe(e.target); };
    $('cx-vd-q').oninput = () => { if (!jaCli) sel = null; desenha(); };
    $('cx-vd-r').onclick = () => carrega(true);
    ov.querySelectorAll('[data-vd]').forEach((i) => { i.oninput = conta; });
    const fim = (v) => { ov.remove(); resolve(v); };
    $('cx-vd-c').onclick = () => fim(null);
    $('cx-vd-s').onclick = () => {
      if (!sel) { $('cx-vd-e').textContent = vdT('e_cli'); return; }
      if (novos.some((o) => !(val(o) > 0))) { $('cx-vd-e').textContent = vdT('e_val'); return; }
      if (novos.some((o) => val(o) < (Number(o._n) || 0) - 0.004) && !confirm(vdT('low'))) return;
      const sales = {}; novos.forEach((o) => { sales[o.id] = val(o); });
      fim({ customer_id: sel.id, customer_name: sel.name, sales });
    };
    conta(); carrega(false);
  });
}
// DESCONTO DE PAGAMENTO À VISTA (10/12, Matt: "uma obs dizendo o valor original e o valor já com
// desconto escolhido pelo cliente, pra eu consultar se o cliente já adicionou os descontos ou não").
// Embaixo do Valor base: "orig. $6.618,22 · −6% Zelle + antecipado" quando o cliente escolheu;
// "sem desconto" (cinza) quando a invoice existe e nenhum desconto foi escolhido.
// 10/12 (Matt: "deve mostrar o valor tabela também e o valor total de desconto"):
// tabela → desconto de fábrica (PROMOB ou fábrica) → desconto de pagamento → base, com o desconto TOTAL.
function cxDescNotaHtml(list) {
  const ped = (list || []).filter((o) => o && !o._proj);
  if (!ped.length) return '';
  const lg = cxLang();
  if (ped.some((o) => o.no_charge_type)) {   // 430: mostra o que custou; os outros da pasta seguem a conta normal
    const gr = ped.filter((o) => o.no_charge_type), outros = ped.filter((o) => !o.no_charge_type);
    return (outros.length ? cxDescNotaHtml(outros) : '') + (cxSeller() ? '' : '<div class="cx-dnote">' + cEsc(ncT('tip')) + '<br>' + cEsc(vdT('n_fab') + ' ' + cMoney(gr.reduce((t, o) => t + (Number(o._n) || 0), 0))) + '</div>');
  }
  if (ped.every((o) => o.sale_net_total != null)) return cxNotaDireta(ped);
  const L = { pt: { tab: 'tabela', fab: 'fábrica', ant: 'antec.', tot: 'desc. total', sem: 'sem desc. pagto' },
              es: { tab: 'tabla', fab: 'fábrica', ant: 'antic.', tot: 'desc. total', sem: 'sin desc. pago' },
              en: { tab: 'list', fab: 'factory', ant: 'prepaid', tot: 'total disc.', sem: 'no pay disc.' } }[lg] || null;
  const T = L || { tab: 'list', fab: 'factory', ant: 'prepaid', tot: 'total disc.', sem: 'no pay disc.' };
  const lista = ped.reduce((t, o) => t + (Number(o._l) || 0), 0);
  const base = ped.reduce((t, o) => t + (Number(cxBase(o)) || 0), 0);
  const descPag = ped.reduce((t, o) => t + (Number(o.pay_discount_amount) || 0), 0);
  const partes = [];
  const dFab = [...new Set(ped.map((o) => Number(o._d) || 0).filter((v) => v > 0))];
  if (dFab.length) {
    const promob = ped.every((o) => o.order_type === 'promob'); 
    partes.push((dFab.length === 1 ? '−' + dFab[0] + '%' : '−' + cMoney(ped.reduce((t, o) => t + ((Number(o._l) || 0) - (Number(o._n) || 0)), 0))) + ' ' + (promob ? 'PROMOB' : T.fab));
  }
  if (descPag > 0.004) {
    const pcts = [...new Set(ped.filter((o) => Number(o.pay_discount_amount) > 0).map((o) => Number(o.pay_discount_pct) || 0))];
    const mets = [...new Set(ped.filter((o) => Number(o.pay_discount_amount) > 0).map((o) => o.pay_method).filter(Boolean))];
    const met = mets.map((m) => ({ zelle: 'Zelle', wire: 'Wire', link: 'QuickBooks' }[m] || m)).join('/');
    const cedo = ped.some((o) => Number(o.pay_discount_amount) > 0 && o.pay_early);
    partes.push((pcts.length === 1 ? '−' + pcts[0] + '%' : '−' + cMoney(descPag)) + (met ? ' ' + met : '') + (cedo ? ' + ' + T.ant : ''));
  } else if (ped.some((o) => o.invoice_number || o.qbo_invoice_id)) partes.push(T.sem);
  if (!(lista > 0) && !partes.length) return '';
  const totDesc = lista > 0 && base > 0 ? lista - base : descPag;
  const pctTot = lista > 0 && totDesc > 0 ? Math.round(totDesc / lista * 1000) / 10 : 0;
  // 10/12 (2ª): em 3 linhas curtas (numa linha só a coluna alargava e a Central rolava pro lado)
  const linhas = [];
  if (lista > 0) linhas.push(T.tab + ' ' + cMoney(lista));
  partes.forEach((x) => linhas.push(x));   // um desconto por linha (estreito)
  if (totDesc > 0.004) linhas.push(T.tot + ' −' + cMoney(totDesc) + (pctTot ? ' (' + pctTot + '%)' : ''));
  // 11/12 (invoice 870, Matt: "é 3 ou 6?"): desconto de pagamento escolhido que NÃO está no total da
  // invoice (base = líquido sem ele) — avisa em vermelho em vez de deixar parecer aplicado.
  const liqSum = ped.reduce((t, o) => t + (Number(o._n) || 0), 0);
  const naoAplicado = descPag > 0.004 && base > 0 && liqSum > 0 && Math.abs(base - liqSum) < 0.02;
  if (naoAplicado) linhas.push(({ pt: '⚠ desc. pagto NÃO está na invoice', es: '⚠ desc. pago NO está en la factura' }[lg]) || '⚠ pay disc. NOT in invoice');
  return '<div class="cx-dnote' + (descPag > 0.004 && !naoAplicado ? ' cx-dnote-ok' : '') + '" title="' + cEsc(linhas.join(' · ')) + '">' + linhas.map((x) => /^⚠/.test(x) ? '<b style="color:#b3261e">' + cEsc(x) + '</b>' : cEsc(x)).join('<br>') + '</div>';
}
function cxBaseSum(itens) { return itens.reduce((t, o) => t + (Number(cxBase(o)) || 0), 0); }
function cxBaseTh() { return '<th class="cx-r">' + cEsc(({ pt: 'Valor base', es: 'Valor base' })[cxLang()] || 'Base amount') + '</th>'; }
function cxTaxCell(o) {
  if (!o || o._proj) return '—';
  const v = o._tx;
  if ((o.qbo_invoice_id || o.invoice_path) && o.tax_amount != null) return Number(o.tax_amount) > 0 || !o._ex ? (cxAdmin() && o.qbo_invoice_id && !(Number(o.tax_amount) > 0) && !o.no_charge_type ? '<span title="' + cEsc(pvT('zero')) + '" style="color:#b3261e">⚠ </span>' : '') + cEsc(cMoney(Number(o.tax_amount))) : '<small class="cx-est">' + cEsc(ivT('exempt')) + '</small>';
  if (o._ex) return '<small class="cx-est" title="' + cEsc(ivT('tax_est')) + '">' + cEsc(ivT('exempt')) + ' · est.</small>';
  return v != null ? '<span class="cx-est" title="' + cEsc(ivT('tax_est')) + '">' + cEsc(cMoney(v)) + '</span>' : '—'; // 03/12: sem o "est." escrito (desalinhava a coluna); estimativa = cinza + dica
}
// colunas de preço: aba Projetos = fábrica c/ desconto + venda; resto = tabela/desconto/líquido
// 21/11 (2ª): Matt quer as DUAS colunas em todas as abas — fábrica com desconto à esquerda, venda ao cliente (markup do lojista) ao lado.
function cxSoProj() { return !(cxState.net && cxState.net.etapa === '_orders'); }
function cxSel() { return cxState.sel || (cxState.sel = new Set()); }
function cxPrecoThs(th, soProj) {
  return soProj ? th('net', cT('fab_net'), 1) + th('v', cT('sale'), 1)
    : th('l', cT('list'), 1) + '<th class="cx-r">' + cEsc(cT('disc')) + '</th>' + th('net', cT('net'), 1)
      + '<th class="cx-r' + (cxAdmin() ? ' cx-taxh" data-cx="taxrate" title="' + cEsc(ivT('set_rate')) : '') + '">' + cEsc(ivT('tax')) + (cxState.scope && cxState.scope.taxPct != null ? ' ' + cxState.scope.taxPct + '%' : '') + '</th>'
      + th('it', ivT('inv_total'), 1);
}
// linha de TOTAL embaixo, em negrito, nas mesmas colunas (21/11, Matt)
function cxSomaTds(itens, soProj) {
  const soma = (k) => itens.reduce((t, o) => t + (Number(o[k]) || 0), 0);
  return soProj
    ? '<td class="cx-r">' + cEsc(cMoney(itens.reduce((t, o) => t + (o._n != null ? o._n : (o._l || 0)), 0))) + '</td><td class="cx-r">' + cEsc(cMoney(soma('_v'))) + '</td>'
    : '<td class="cx-r">' + cEsc(cMoney(soma('_l'))) + '</td><td></td><td class="cx-r">' + cEsc(cMoney(itens.reduce((t, o) => t + (o._n != null ? o._n : (o._l || 0)), 0))) + '</td>'
      + '<td class="cx-r">' + cEsc(cMoney(soma('_tx'))) + '</td><td class="cx-r">' + cEsc(cMoney(soma('_it'))) + '</td>';
}
// PASTA NA LISTA (21/11, Matt: "antes eu tinha funções da pasta dos projetos...
// a pasta deveria existir com os projetos dentro, uma linha a mais, com
// somatório só da pasta, e lá embaixo somatório de tudo (cuidar pra não
// duplicar)"). Na lista corrida da tela, os itens da MESMA pasta do MESMO
// usuário ficam juntos embaixo de uma linha da pasta: nome, quantidade,
// somatório só dela e o menu ⋯ com as funções da pasta. A linha da pasta NÃO
// entra no total de baixo (ele soma só os itens). Clique na linha recolhe/abre.
// 22/11 (Matt: "quem não tem pasta cria um 'sem pasta' pra manter tudo igual,
// vale pra todas as abas"): item sem pasta entra na pasta "Sem pasta" do
// próprio login — chave "<user>|" (nome vazio). É só agrupamento de TELA: nada
// é gravado, e ela não tem o menu ⋯ (renomear/compartilhar não fazem sentido).
function cxFolderKey(o) { return o ? String(o.client_user_id) + '|' + (o._folder || '') : ''; }
function cxSemPasta(k) { return String(k || '').slice(-1) === '|'; }
function cxFolderClosed() { return cxState.foldClosed || (cxState.foldClosed = new Set()); }
// 21/11 (Matt: "não gostei da seleção... prefiro colocar esse botão na pasta e
// com a pasta ele funciona com tudo que tiver dentro"): as caixinhas saíram;
// na aba Orders a linha da pasta tem Invoice (n) e QB (n) = todos os pedidos
// da pasta que estão na lista (os ainda "submitted" ficam de fora).
function cxFolderOrders(k) { return cxNetRows().filter((o) => cxFolderKey(o) === k && !o._proj && o.status !== 'submitted'); }
// PACKING DA PASTA (23/11, Matt: "coloca o somatório do packing na pasta pra
// ver o andamento do projeto todo"): peças apontadas / peças de TODOS os
// pedidos da pasta que já estão em lote (mesma fonte da barra de cada linha,
// s.pieces). Pedido em lote com 0 apontadas entra no total.
// ABRIR A PASTA ABRE OS PEDIDOS DELA; fechar recolhe tudo (23/12, Matt). Dá pra recolher um pedido só no ▴.
// O grupo "sem pasta" não abre as fichas: pode ter dezenas de pedidos soltos.
function cxPastaPedidos(k, abrir) {
  const ab = cxOrdOpen();
  if (!abrir) { ((cxState.scope || {}).orders || []).forEach((o) => { if (!o._proj && cxFolderKey(o) === k) ab.delete(o.id); }); cxNetRows().forEach((o) => { if (!o._proj && cxFolderKey(o) === k) ab.delete(o.id); }); return; }
  if (cxSemPasta(k)) return;
  cxNetRows().forEach((o) => {
    if (o._proj || cxFolderKey(o) !== k) return;
    ab.add(o.id);
    if (o.source_project_id) cxProjCardLoad(o.source_project_id);
  });
}
function cxFolderPackHtml(itens) {
  // coletado devendo (23/12): antes de olhar as peças — pasta sem lote também tem que avisar
  {
    const reais = itens.filter((o) => !o._proj), dev = reais.filter(cxColetadoDevendo);
    if (dev.length) {
      const resto = reais.filter((o) => o.status !== 'delivered');
      return ' ' + cxColetadoHtml(reais.length - resto.length, reais.length, 'cx-fpack') + (resto.length ? cxFolderPackHtml(resto) : '');
    }
  }
  const pcs = (cxState.scope || {}).pieces || {};
  let tot = 0, fei = 0;
  itens.forEach((o) => {
    if (o._proj) return;
    const pc = pcs[o.id]; const t = pc ? Number(pc.total) || 0 : 0;
    if (t <= 0) return;
    // entregue / liberado pra coleta = pronto, mesmo com peça de lote substituído sem apontar (L0021 + complemento L0026, 01/12)
    if (o._s === 'done' || o._s === 'ready') { tot += t; fei += t; return; }
    tot += t; fei += Math.min(t, Number(pc.feitas) || 0);
  });
  if (tot <= 0) return '';
  const n = fei <= 0 ? 0 : Math.max(1, Math.min(100, Math.round((fei / tot) * 100)));
  // 15/12 (Matt: "não aparece nada liberado pra coleta mesmo 100% e pagos"): 100% não é mais
  // "Embalando" — vira "Embalado" e, com a coleta liberada em todos, "Liberado pra coleta".
  const peds = itens.filter((o) => !o._proj && (pcs[o.id] && Number(pcs[o.id].total) > 0));
  const Lx = (k, alt) => { try { if (typeof mpT === 'function') { const v = mpT(k); if (v && v !== 'mp.' + k) return v; } } catch (e) { /* local */ } return alt; };
  // 17/12 (Matt: "esse já tá coletado, já deu baixa no ERP, mas aqui não atualizou"): pasta com tudo
  // COLETADO (status delivered) não pode dizer "Pronto pra coleta" — com saldo aberto o pedido fica
  // em 'ready' (regra de 03/12), mas o selo da pasta tem que mostrar que já saiu da fábrica.
  if (peds.length && peds.every((o) => o.status === 'delivered')) {
    const LG = cxLang();
    const saldo = peds.some((o) => o._s === 'ready');
    const rot = saldo ? ({ pt: 'Coletado · saldo aberto', es: 'Retirado · saldo pendiente' }[LG] || 'Picked up · balance due') : ({ pt: 'Coletado', es: 'Retirado' }[LG] || 'Picked up');
    return ' <span class="mp-chip ' + (saldo ? 'pr-ready' : 'pr-done') + ' cx-fpack">' + cEsc(rot) + '</span>';
  }
  if (peds.length && peds.every((o) => o._s === 'ready' || o._s === 'done')) return ' <span class="mp-chip pr-ready cx-fpack">' + cEsc(Lx('pr_ready', cT('s_ready'))) + '</span>';
  if (n >= 100) return ' <span class="mp-chip pr-packed cx-fpack" title="' + fei + '/' + tot + '">' + cEsc(cxColT('embalado')) + '</span>';
  let rot = 'Packing';
  try { if (typeof mpT === 'function') { const v = mpT('pr_packing'); if (v && v !== 'mp.pr_packing') rot = v; } } catch (e) { /* texto local */ }
  return ' <span class="mp-chip pr-packing cx-fpack" title="' + fei + '/' + tot + '">' + cEsc(rot) + ' <span class="mp-pack-bar"><i style="width:' + n + '%"></i></span> ' + n + '%</span>';
}
// LIBERAR COLETA DA PASTA (15/12): pedidos da pasta 100% embalados e pagos
const CX_COL_TXT = {
  pt: { embalado: 'Embalado', btn: 'Liberar coleta ({n})', q: 'Liberar MANUALMENTE pra COLETA os {n} pedido(s) da pasta "{p}"?\n\nA coleta sai sozinha quando o pedido está 100% pago e 100% apontado. Estes ainda não estão:', falta_pag: 'falta pagamento', falta_apt: 'apontadas {a} de {b}', sem_lote: 'sem peças em lote', auto: 'Liberada sozinha: 100% pago e 100% apontado' },
  en: { embalado: 'Packed', btn: 'Release pickup ({n})', q: 'MANUALLY release the {n} order(s) of folder "{p}" for PICKUP?\n\nPickup is released automatically when the order is 100% paid and 100% scanned. These are not yet:', falta_pag: 'payment missing', falta_apt: '{a} of {b} parts scanned', sem_lote: 'no parts in a batch', auto: 'Released automatically: 100% paid and 100% scanned' },
  es: { embalado: 'Embalado', btn: 'Liberar retiro ({n})', q: '¿Liberar MANUALMENTE para RETIRO los {n} pedido(s) de la carpeta "{p}"?\n\nEl retiro se libera solo cuando el pedido está 100% pagado y 100% registrado. Estos todavía no:', falta_pag: 'falta pago', falta_apt: '{a} de {b} piezas registradas', sem_lote: 'sin piezas en lote', auto: 'Liberado solo: 100% pagado y 100% registrado' }
};
function cxColT(k, v) {
  let l = 'en'; try { l = cxLang(); } catch (e) { /* en */ }
  let t = (CX_COL_TXT[String(l).slice(0, 2)] || CX_COL_TXT.en)[k] || CX_COL_TXT.en[k] || k;
  Object.keys(v || {}).forEach((x) => { t = t.split('{' + x + '}').join(String(v[x])); });
  return t;
}
function cxPagoTotal(o) {
  if (o.no_charge_type) return true;   // 430: não tem o que pagar
  if (o.paid_at || o.qbo_paid_at) return true;
  const it = Number(o._it) || 0;
  return it > 0 && cxPagoDe(o) >= it - 0.005;
}
// 15/12 (2ª versão): 100% pago + 100% apontado = a coleta sai SOZINHA (migration 418).
// O botão da pasta é a liberação MANUAL dos que ainda não estão — todos em produção sem coleta.
function cxProntosColeta(itens) {
  return (itens || []).filter((o) => !o._proj && o._s === 'prod');
}
// o que falta pra coleta sair sozinha ('' = nada)
function cxFaltaColeta(o) {
  const out = [];
  if (!cxPagoTotal(o)) out.push(cxColT('falta_pag'));
  const pc = ((cxState.scope || {}).pieces || {})[o.id];
  const tot = pc ? Number(pc.total) || 0 : 0, fei = pc ? Number(pc.feitas) || 0 : 0;
  if (tot <= 0) out.push(cxColT('sem_lote'));
  else if (fei < tot) out.push(cxColT('falta_apt', { a: fei, b: tot }));
  return out.join(', ');
}
async function cxFolderReleasePick(k) {
  if (!cxAdmin()) return;
  const s = cxState.scope; if (!s) return;
  const itens = (s.orders || []).filter((o) => cxFolderKey(o) === k);
  const lista = cxProntosColeta(itens);
  if (!lista.length) return;
  const num = (o) => (Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : (o.po_name || ''));
  const det = lista.map((o) => '• ' + num(o) + ' — ' + (cxFaltaColeta(o) || '✓')).join('\n');
  if (!confirm(cxColT('q', { n: lista.length, p: itens[0]._folder || '' }) + '\n' + det)) return;
  const agora = new Date().toISOString();
  const patch = { pickup_released_at: agora, pickup_released_by: cxMe() };
  const { data, error } = await supabaseClient.from('orders').update(patch).in('id', lista.map((o) => o.id)).is('pickup_released_at', null).select('id'); // 18/12: não regrava quem já estava liberado
  if (error) { alert(error.message); return; }
  const ok = new Set((data || []).map((r) => r.id));
  lista.forEach((o) => { if (ok.has(o.id)) { Object.assign(o, patch); o._s = cxStage(o); } });
  if (ok.size < lista.length) alert((lista.length - ok.size) + ' pedido(s) já estavam liberados (ou sem permissão) — não mudaram.');
  mpRender();
}
function cxGerTxt() { return { pt: 'Gerar invoice', es: 'Generar factura' }[cxLang()] || 'Create invoice'; }
// pedidos aguardando aprovação desta pasta que ESTE login pode aprovar (dono, equipe ou admin; nunca o vendedor)
function cxPendentesDaPasta(k, itens) {
  if (cxSeller()) return [];
  const s = cxState.scope || {};
  const lista = itens || (s.orders || []).filter((o) => cxFolderKey(o) === k);   // todos os pedidos (cxNetRows só tem os da aba aberta)
  return lista.filter((o) => !o._proj && o.status === 'submitted' && (cxAdmin() || o.client_user_id === cxMe() || (s.team && s.team[o.client_user_id])));
}
// botão na coluna "Próxima etapa" do pedido aguardando aprovação (05/12)
function cxGerInvBtnDoPedido(o) {
  if (!o || o._proj || o.status !== 'submitted' || !(cxState.scope || {}).invOk) return '';
  const k = cxFolderKey(o);
  if (!cxPendentesDaPasta(k).some((x) => x.id === o.id)) return '';
  if (cxSemPasta(k)) return ' <button type="button" class="cx-mini" data-cx="fsetfold" data-k="' + cEsc(k) + '" title="' + cEsc(ivT('need_folder')) + '">📁 ' + cEsc(ivT('need_folder_btn')) + '</button>';
  return ' <button type="button" class="cx-mini cx-mini-go" data-cx="fgerinv" data-k="' + cEsc(k) + '">' + cEsc(cxGerTxt()) + '</button>';
}
async function cxGerarInvoicePasta(k) {
  const s = cxState.scope; if (!s) return;
  const L = cxLang();
  const tx = (o) => o[L] || o.en;
  const pend = cxPendentesDaPasta(k).map((o) => s.orders.find((x) => x.id === o.id) || o);
  // venda direta (429): cliente e preço de venda ANTES de aprovar; cancelou = nada muda
  let direto = null;
  if (pend.some(cxEhDireta)) {
    direto = await cxVendaDireta((s.orders || []).filter((o) => cxFolderKey(o) === k && !o._proj && !o.no_charge_type && (o.status !== 'submitted' || pend.includes(o))));
    if (!direto) return;
  }
  if (pend.length) {
    // endereço de entrega é obrigatório pra aprovar: pergunta UMA vez pros que não têm
    let addr = '';
    if (pend.some((o) => !String(o.delivery_address || '').trim())) {
      addr = String(prompt(tx({ pt: 'Endereço de entrega (obra) destes pedidos:', es: 'Dirección de entrega (obra) de estos pedidos:', en: 'Delivery (job site) address for these orders:' })) || '').trim();
      if (!addr) return;
    }
    const nomePasta = (pend[0] && pend[0]._folder) || '';
    if (!confirm(tx({ pt: 'Gerar a invoice da pasta "' + nomePasta + '"?\n\nOs pedidos que estão aguardando aprovação vão ser enviados pra fábrica (aceite dos Termos na próxima tela) e a invoice é criada pra você pagar.',
      es: '¿Generar la factura de la carpeta "' + nomePasta + '"?\n\nLos pedidos en espera de aprobación se enviarán a la fábrica (aceptación de los Términos en la próxima pantalla) y se creará la factura para pagar.',
      en: 'Create the invoice for folder "' + nomePasta + '"?\n\nOrders waiting approval will be sent to the factory (you accept the Terms on the next screen) and the invoice is created for you to pay.' }))) return;
    if (window.LegnoOrderTerms) {
      const ac = await LegnoOrderTerms.ask({ ref: nomePasta || pend[0].po_name || '', owner: pend[0].client_user_id || null });
      if (!ac) return;
      try { await LegnoOrderTerms.record(pend.map((o) => o.id), ac); } catch (e) { return alert((e && e.message) || String(e)); }
    }
    const agora = new Date().toISOString();
    for (const o of pend) {
      const upd = { status: 'approved', approved_at: agora };
      if (addr && !String(o.delivery_address || '').trim()) upd.delivery_address = addr;
      const { data, error } = await supabaseClient.from('orders').update(upd).eq('id', o.id).eq('status', 'submitted').select('id, status, account_id, price_net_total, price_list_total, price_discount_pct, delivery_address');
      if (error) return alert(error.message);
      if (!data || !data.length) return alert(typeof I18n !== 'undefined' ? I18n.t('project.update_blocked') : 'blocked');
      Object.assign(o, data[0]);
    }
  }
  const ids = (s.orders || []).filter((o) => cxFolderKey(o) === k && !o._proj && !o.no_charge_type && (o.status !== 'submitted' || pend.some((p) => p.id === o.id))).map((o) => o.id);
  ids.forEach((id) => { const o = s.orders.find((x) => x.id === id); const p = pend.find((x) => x.id === id); if (o && p) Object.assign(o, { status: p.status, account_id: p.account_id, price_net_total: p.price_net_total, delivery_address: p.delivery_address }); });
  cxState.qbConfirmado = true; cxState.qbDireto = direto;
  try { await cxQbAction('qbgroup', ids); } finally { cxState.qbConfirmado = false; cxState.qbDireto = null; cxState.scope = null; if (typeof mpLoad === 'function') mpLoad(); }
}
function cxFolderRowHtml(k, itens, soProj, preco, enx) {
  const s0 = cxState.scope || {};
  const ped = soProj || !s0.invOk ? [] : itens.filter((o) => !o._proj && o.status !== 'submitted' && !o.no_charge_type);   // 430: sem cobrança fica fora da invoice
  const fb = (a, rot, ok) => '<button type="button" class="cx-mini' + (ok ? ' cx-mini-ok' : '') + '" data-cx="' + a + '" data-k="' + cEsc(k) + '" title="' + cEsc(ivT('folder_tip', { n: ped.length })) + '">' + cEsc(rot) + ' (' + ped.length + ')</button>';
  // 03/12 (Matt: "no lugar do QB, Gerar invoice; depois a invoice fica ali; um botão só do admin pra invoice manual/trocar"):
  //   tem invoice em todos → "Invoice 853 ✓" (abre o PDF / a invoice); sem invoice → admin vê "Gerar invoice"
  //   (QuickBooks conectado = cria lá; senão abre a janela manual); dealer não vê nada até existir.
  //   ✎ (só admin) = colocar invoice manual ou trocar.
  const fInvBtns = () => {
    const ns = [...new Set(ped.map((o) => o.invoice_number).filter(Boolean))];
    const todas = ped.every((o) => o.invoice_number || o.qbo_invoice_id);
    const adm = cxAdmin();
    const gerTxt = { pt: 'Gerar invoice', es: 'Generar factura' }[cxLang()] || 'Create invoice';
    const manTit = { pt: 'Colocar invoice manual / trocar invoice (administrador)', es: 'Poner factura manual / cambiar factura (administrador)' }[cxLang()] || 'Add manual invoice / replace invoice (admin)';
    let h = '';
    // 10/12 (migration 403): pasta com invoice + pedido que entrou depois sem invoice. Nunca "Gerar invoice"
    // de novo aqui; o admin liga o pedido à invoice existente (quando já acrescentou o valor no QuickBooks).
    const comInv = ped.filter((o) => o.invoice_number || o.qbo_invoice_id);
    if (!todas && comInv.length) {
      const n0 = comInv[0].invoice_number || comInv[0].qbo_doc_number || comInv[0].qbo_invoice_id;
      h += fb('finv', ivT('inv') + ' ' + n0, false);
      if (adm) h += ' <button type="button" class="cx-mini cx-mini-go" data-cx="flinkinv" data-k="' + cEsc(k) + '">' + cEsc(({ pt: 'Ligar à invoice ', es: 'Vincular a la factura ' }[cxLang()] || 'Link to invoice ') + n0) + '</button>';
      return h;
    }
    if (todas) h += fb('finv', ivT('inv') + ' ' + (ns.join(', ') || '') + ' ✓', true);
    else if (adm) h += fb(s0.qbo && s0.qbo.connected && !ped.some((o) => o.invoice_number && !o.qbo_invoice_id) ? 'fqb' : 'finvman', gerTxt, false);
    // 04/12 (Matt: "é o próprio cliente que gera a invoice"): dealer (dono/gerente/financeiro, nunca o vendedor)
    // gera a invoice da pasta no QuickBooks; a função confere loja, pasta e pedido aprovado
    else if (!cxSeller() && !ns.length && !ped.some((o) => o.invoice_number && !o.qbo_invoice_id)) h += fb('fqb', gerTxt, false);
    else if (ns.length) h += fb('finv', ivT('inv') + ' ' + ns.join(', '), false);
    if (adm) h += '<button type="button" class="cx-mini" data-cx="finvman" data-k="' + cEsc(k) + '" title="' + cEsc(manTit) + '" style="color:#555">✎</button>';
    return h;
  };
  // 05/12 (Matt, pedido em Waiting approval: "nessa fase não deveria aparecer pro cliente gerar invoice
  // e depois pagar"): pasta com pedido AGUARDANDO APROVAÇÃO mostra "Gerar invoice" pro dealer — aceita os
  // Termos, aprova os pedidos e cria a invoice no QuickBooks num passo só (cxGerarInvoicePasta).
  const pend = soProj || !s0.invOk ? [] : cxPendentesDaPasta(k, itens);
  const fbtns = pend.length && !cxSemPasta(k) ? '<button type="button" class="cx-mini cx-mini-go" data-cx="fgerinv" data-k="' + cEsc(k) + '">' + cEsc(cxGerTxt()) + ' (' + (pend.length + ped.length) + ')</button>'
    : (!ped.length && !pend.length) ? '' : cxSemPasta(k) ? '<button type="button" class="cx-mini" data-cx="fsetfold" data-k="' + cEsc(k) + '" title="' + cEsc(ivT('need_folder')) + '">📁 ' + cEsc(ivT('need_folder_btn')) + '</button>' : fInvBtns();
  const semPasta = cxSemPasta(k);
  const nCol = cxAdmin() ? cxProntosColeta(itens).length : 0;
  const relCol = nCol ? '<button type="button" class="cx-mini" data-cx="frelpick" data-k="' + cEsc(k) + '" style="margin-right:6px" title="' + cEsc(cxColT('auto')) + '">' + cEsc(cxColT('btn', { n: nCol })) + '</button>' : '';
  // situação da PROPOSTA do cliente na pasta (15/12): não enviada / enviada / vista / aprovada…
  let propSt = '';
  try {
    if (!semPasta && window.LegnoPropostaCliente && LegnoPropostaCliente.folderStatusHtml) {
      const h = LegnoPropostaCliente.folderStatusHtml(itens.map(cxFPid));
      if (h) propSt = '<span class="cx-fprop" style="margin-right:6px">' + h + '</span>';
    }
  } catch (e) { propSt = ''; }
  const nome = semPasta ? (typeof I18n !== 'undefined' ? I18n.t('fav.folder_none') : 'No folder') : itens[0]._folder;
  const fechada = cxFolderClosed().has(k);
  const meus = itens[0].client_user_id === cxMe();
  const T = (key) => (typeof I18n !== 'undefined' ? I18n.t(key) : key);
  // 28/11 (Matt: "dá uma alinhada geral nesse dropdown, deixar mais espaçado"):
  // ícone único por item via CSS (data-v), emoji do texto sai; grupos com linha.
  const semEmoji = (t) => String(t || '').replace(/^[\s\u2000-\u3300\uD83C-\uDBFF\uDC00-\uDFFF\uFE0F\u200D✕×]+/, '');
  const it = (v, rot, cls) => '<button type="button" class="cx-fmi' + (cls ? ' ' + cls : '') + '" data-cx="fact" data-v="' + v + '" data-k="' + cEsc(k) + '">' + cEsc(semEmoji(rot)) + '</button>';
  const grupo = (html) => html ? '<div class="cx-fgrp">' + html + '</div>' : '';
  // 24/11 (Matt: "habilita pra todos administradores"): admin tem as mesmas opções do dono
  const adm = cxAdmin();
  const podeProposta = (meus || adm) && itens.some((o) => o._proj) && typeof generateClientProposalPDF === 'function' && (typeof canGenerateProposal !== 'function' || canGenerateProposal());
  // pedido também conta como projeto (projeto de origem) — antes pasta só com pedidos não mostrava o Plano técnico
  const temProj = itens.some((o) => cxFPid(o));
  // as opções de antes (menu da pasta do Meus Projetos) + Plano técnico da pasta toda
  const menu = cxState.fmenu !== k ? '' : '<div class="cx-fmenu">'
    // documentos
    + grupo((podeProposta ? it('proposal', T('fav.folder_proposal_btn')) : '')
      + (temProj && typeof generateProjectTechPlan === 'function' ? it('techplan', fdT('techplan')) : '')
      + ((meus || adm) && temProj && typeof generateOrGetView3DLink === 'function' ? it('links3d', fdT('links3d')) : '')
      + (cxAdmin() && temProj && typeof mpFolderBudget === 'function' ? it('budget', T('mp.budget_btn')) : '')
      + ((meus || adm) && !cxSeller() && window.LegnoAtualizaPrecos && itens.some((o) => o._proj) ? it('prices', window.LegnoAtualizaPrecos.t('menu_pasta')) : ''))
    // organizar
    + grupo((adm && temProj ? it('contato', ctT('menu')) : '') + (meus ? it('share', T('fav.folder_share_btn')) : '')
      + (adm && itens.some((o) => o._proj && o._pid) ? it('transfer', cxTrT('folder_btn')) : '')
      + it('rename', T('fav.folder_rename_btn'))
      // Arquivar saiu do menu (28/11, Matt: "oculta o arquivar" — o Perdido com motivo faz esse papel)
      + '')
    // risco — PASTA PERDIDA (23/11, Matt: "coloca lost na pasta toda"): todos os projetos em construção da pasta, um motivo só
    + grupo(((cxAdmin() || meus) && window.LegnoMinhaEmpresa && itens.some((o) => o._proj) ? it('lost', fdT('lost'), 'is-danger') : '')
      + ((meus || adm) ? it('delete', T('fav.folder_delete_btn'), 'is-danger') : '')) + '</div>';
  // ⋯ na PONTA DIREITA da linha da pasta (28/11, Matt: "deixa esses 3 botões na direita da linha")
  const dots = semPasta ? '' : '<button type="button" class="cx-fdots" data-cx="fmenu" data-k="' + cEsc(k) + '" aria-label="menu">⋯</button>' + menu;
  return '<tr class="cx-frow' + (fechada ? ' is-closed' : '') + (semPasta ? ' cx-frow-0' : '') + '" data-cx="ftoggle" data-k="' + cEsc(k) + '">'
    + '<td colspan="' + (enx ? 7 : 4) + '" class="cx-fname"><div class="cx-fl' + (itens.every((o) => o._proj) ? '' : ' cx-fl-p') + '"><span class="cx-fchev">' + (fechada ? '▸' : '▾') + '</span><span>📁</span><span class="cx-fnm" title="' + cEsc(nome) + '"><b>' + cEsc(nome) + '</b></span> <span class="cx-fn">' + itens.length + '</span>'
    // duas pastas com o mesmo nome (de logins diferentes) se distinguem pelo dono
    // nome do DEALER (loja) na pasta (03/12, Matt: "preciso o nome do dealer na pasta pra me localizar olhando geral")
    + (() => { let lj = ''; try { lj = cxState.scope && cxState.scope.accounts ? cxStoreName(itens[0]) : ''; } catch (e) { lj = ''; } return lj && lj !== '—' ? ' <span class="cx-fstore" title="' + cEsc(lj) + '">' + cEsc(lj) + '</span>' : ' <span class="cx-fstore cx-fstore-0"></span>'; })()
    + (() => { const q = String(cxUserName(itens[0].client_user_id, itens) || '').split('@')[0]; return ' <span class="cx-fquem" title="' + cEsc(q) + '">' + cEsc(q) + '</span>'; })()
    + cxFolderContHtml(k, itens) + '<span>' + cxFolderPackHtml(itens) + '<span class="cx-fstatus hint" data-fst="' + cEsc(k) + '"></span></span></div></td>'
    + (enx ? '<td class="cx-facts cx-facts-l"><div class="cx-fgrid"><span>' + fbtns + '</span><span>' + relCol + '</span><span>' + propSt + '</span></div></td>' + (preco ? '<td class="cx-r">' + cEsc(cMoney(cxBaseSum(itens))) + cxDescNotaHtml(itens) + '</td><td class="cx-r">' + cEsc(cMoney(itens.reduce((t, o) => t + (Number(o._tx) || 0), 0))) + '</td><td class="cx-r">' + cEsc(cMoney(itens.reduce((t, o) => t + (Number(o._it) || 0), 0))) + cxNotaEscolher(itens) + '</td>' : cxSeller() ? '<td class="cx-r">' + cEsc(cMoney(itens.reduce((t, o) => t + (Number(o._v) || 0), 0))) + '</td>' : '') + '<td colspan="2" class="cx-fpay">' + cxFolderPayHtml(k, ped) + '</td><td class="cx-fend">' + dots + '</td></tr>'
      : (preco ? cxSomaTds(itens, soProj) : cxSeller() ? '<td class="cx-r">' + cEsc(cMoney(itens.reduce((t, o) => t + (Number(o._v) || 0), 0))) + '</td>' : '') + '<td colspan="3" class="cx-facts">' + relCol + propSt + fbtns + '</td><td class="cx-fend">' + dots + '</td></tr>');
}
// textos só desta parte (pasta na lista)
const FD_TXT = {
  pt: { links3d: 'Links do 3D (todos os projetos)', l3_head: 'Visualização 3D', l3_done: '{n} link(s) copiado(s) e salvo(s) no arquivo "{arq}". É só colar na mensagem pro cliente.', l3_fail: 'Não saiu:', l3_none: 'Esta pasta não tem projeto.', techplan: 'Plano técnico (todos os projetos)', tp_confirm: 'Gerar o plano técnico dos {n} projeto(s) da pasta "{pasta}"?\n\nCada projeto é aberto no editor e no fim sai UM PDF só, com índice na primeira página. Depois você volta pra cá.', tp_prog: 'Plano técnico {i}/{n} — {nome}', tp_done: 'Plano técnico: {ok} de {n} gerado(s).', tp_fail: 'Não saiu:', tp_none: 'Esta pasta não tem projeto pra gerar o plano técnico.', busy: 'Já tem uma geração em andamento.' },
  en: { links3d: '3D links (all projects)', l3_head: '3D view', l3_done: '{n} link(s) copied and saved to "{arq}". Just paste them in the message to the client.', l3_fail: 'Not generated:', l3_none: 'This folder has no project.', techplan: 'Technical plan (all projects)', tp_confirm: 'Generate the technical plan for the {n} project(s) in folder "{pasta}"?\n\nEach project opens in the editor and at the end you get ONE PDF with an index on the first page. Then you come back here.', tp_prog: 'Technical plan {i}/{n} — {nome}', tp_done: 'Technical plan: {ok} of {n} generated.', tp_fail: 'Not generated:', tp_none: 'This folder has no project to generate the technical plan.', busy: 'A generation is already running.' },
  es: { links3d: 'Links del 3D (todos los proyectos)', l3_head: 'Vista 3D', l3_done: '{n} link(s) copiado(s) y guardado(s) en "{arq}". Solo pégalos en el mensaje al cliente.', l3_fail: 'No salió:', l3_none: 'Esta carpeta no tiene proyecto.', techplan: 'Plano técnico (todos los proyectos)', tp_confirm: '¿Generar el plano técnico de los {n} proyecto(s) de la carpeta "{pasta}"?\n\nCada proyecto se abre en el editor y al final sale UN solo PDF, con índice en la primera página. Luego vuelves aquí.', tp_prog: 'Plano técnico {i}/{n} — {nome}', tp_done: 'Plano técnico: {ok} de {n} generado(s).', tp_fail: 'No salió:', tp_none: 'Esta carpeta no tiene proyecto para generar el plano técnico.', busy: 'Ya hay una generación en curso.' }
};
Object.assign(FD_TXT.pt, { lost: '✕ Pasta perdida — motivo' });
Object.assign(FD_TXT.en, { lost: '✕ Lost folder — reason' });
Object.assign(FD_TXT.es, { lost: '✕ Carpeta perdida — motivo' });
function fdT(k, vars) {
  let lang = 'en';
  try { lang = cxLang(); } catch (e) { /* en */ }
  let t = (FD_TXT[String(lang).slice(0, 2)] || FD_TXT.en)[k] || FD_TXT.en[k] || k;
  Object.keys(vars || {}).forEach((v) => { t = t.split('{' + v + '}').join(String(vars[v])); });
  return t;
}
// projetos COMPLETOS da pasta (linha inteira do banco) — serve pra pasta minha
// e pra de outro login que eu enxergo (admin / dealer vendo a equipe)
// id do projeto da linha: linha de projeto (_pid) ou pedido (projeto de origem)
function cxFPid(o) { return (o && (o._pid || (!o._proj && o.source_project_id))) || null; }
async function cxFolderProjects(itens) {
  const ids = Array.from(new Set(itens.map(cxFPid).filter(Boolean)));
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const { data, error } = await supabaseClient.from('user_projects').select('*').in('id', ids.slice(i, i + 50));
    if (error) throw error;
    (data || []).forEach((r) => { r._fullRow = true; out.push(r); });
  }
  return out.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true }));
}
// PLANO TÉCNICO DA PASTA TODA (21/11, Matt: "proposta, plano técnico, aí pega
// todos os projetos"). O plano técnico precisa da cena 3D do projeto, então
// cada projeto é aberto no editor (mesmo caminho do Orçamento da pasta e do
// PDF de desenhos do pedido), gera o PDF de sempre (um por projeto) e no fim o
// editor volta como estava e a tela volta pra Central. Projeto enviado abre
// como rascunho sem vínculo (não grava nada nele).
let cxFolderTpRunning = false;
// LINKS DO 3D DA PASTA TODA (14/12, Matt: "gera um arquivo que eu copie todos
// os links de visualização pra enviar pro cliente, com nome do projeto e link,
// e evitar de fazer um por um"). Mesmo link do "Ver em 3D" de cada projeto
// (generateOrGetView3DLink, portal-09 — gera o código se ainda não tem, sem
// validade). Sai um texto "Projeto / link" por projeto: vai pra área de
// transferência E baixa um .txt com o nome da pasta.
async function cxFolderLinks3D(nome, lista) {
  cxState.fmenu = '';
  if (!lista || !lista.length) { alert(fdT('l3_none')); return; }
  const linhas = [nome + ' — ' + fdT('l3_head'), ''];
  const falhas = [];
  let n = 0;
  for (const row of lista) {
    try {
      const { link } = await generateOrGetView3DLink(row);
      linhas.push(String(row.name || '').trim() || row.id, link, '');
      n++;
    } catch (e) { falhas.push((row.name || row.id) + ' — ' + ((e && e.message) || String(e))); }
  }
  const texto = linhas.join('\n').trim() + '\n';
  const arq = ('3D links - ' + nome).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) + '.txt';
  if (n) {
    try { await navigator.clipboard.writeText(texto); } catch (e) { /* o arquivo baixa igual */ }
    try {
      const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = arq;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) { /* ficou só na área de transferência */ }
  }
  if (typeof mpRender === 'function') mpRender();
  alert((n ? fdT('l3_done', { n, arq }) : '') + (falhas.length ? (n ? '\n\n' : '') + fdT('l3_fail') + '\n' + falhas.join('\n') : ''));
}
// ficha técnica de cada módulo do projeto ABERTO no editor (slot → mesmo formato de order_items)
async function cxFolderModuleSpecs() {
  if (typeof trkModuleSpecRows !== 'function' || typeof projectSlots === 'undefined') return null;
  try {
    const lista = (projectSlots || []).filter((sl) => sl && sl.module && !sl.module.visual_only);
    const itens = lista.map((sl) => ({
      width_mm: sl.width_mm, height_mm: sl.height_mm, depth_mm: sl.depth_mm,
      breakdown: (sl.result && sl.result.breakdown) || [], layout: sl._layoutGeometry || null,
      selected_colors: sl.selectedColors || [], led_configs: sl.ledConfigs || {},
      module_description: (sl.module && sl.module.description) || null
    }));
    if (typeof trkLoadLotes === 'function') { try { await trkLoadLotes(); } catch (e) { /* ficha sem lote */ } }
    const cores = typeof trkColorsFor === 'function' ? await trkColorsFor(itens) : new Map();
    const out = new Map();
    for (let i = 0; i < lista.length; i++) {
      const it = itens[i];
      let sw = null, se = null;
      try { if (typeof trkModuleSwatches === 'function') sw = await trkModuleSwatches(it, cores); } catch (e) { /* sem amostra */ }
      try { if (typeof trkModuleSeals === 'function') se = trkModuleSeals(it, cores); } catch (e) { /* sem selo */ }
      out.set(lista[i].id, { rows: trkModuleSpecRows(it, cores), swatches: sw, seals: se });
    }
    return out;
  } catch (e) { console.warn('[plano técnico da pasta] ficha dos módulos', e); return null; }
}
async function cxFolderTechPlans(nome, lista) {
  if (cxFolderTpRunning) { alert(fdT('busy')); return; }
  if (!lista.length) { alert(fdT('tp_none')); return; }
  if (!confirm(fdT('tp_confirm', { n: lista.length, pasta: nome }))) return;
  if (typeof projectSlots !== 'undefined' && projectSlots.length && typeof projectDirty !== 'undefined' && projectDirty
    && !confirm(typeof I18n !== 'undefined' ? I18n.t('proposal.client_confirm_unsaved') : 'Unsaved changes — continue?')) return;
  cxFolderTpRunning = true;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let aviso = document.getElementById('cx-ftoast');
  if (!aviso) { aviso = document.createElement('div'); aviso.id = 'cx-ftoast'; document.body.appendChild(aviso); }
  aviso.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:5000;background:#2f2a24;color:#fff;padding:10px 16px;border-radius:10px;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,.3)';
  const abertoAntes = (typeof loadedProjectFavorite !== 'undefined' && loadedProjectFavorite && loadedProjectFavorite.id) ? loadedProjectFavorite.id : null;
  const falhas = []; let ok = 0;
  // UM PDF só, com índice na 1ª página (22/11) — ver ptFinishCombined (portal-14)
  const comb = typeof ptFinishCombined === 'function' ? { sections: [] } : null;
  try {
    for (let i = 0; i < lista.length; i++) {
      const row = lista[i];
      aviso.textContent = fdT('tp_prog', { i: i + 1, n: lista.length, nome: row.name || '' });
      try {
        if (typeof projectDirty !== 'undefined') projectDirty = false;
        const r = await restoreFavoriteProject(row, !row.frozen_order_id);
        if (!r || !r.ok) throw (r && r.error) || new Error('load');
        if (typeof projectWaitInteriorsReady === 'function') await projectWaitInteriorsReady();
        if (typeof trkWaitProjectScene === 'function') await trkWaitProjectScene(); else await sleep(3500);
        // ESPECIFICAÇÃO TÉCNICA (30/11, Matt: "uma página com especificação técnica por pedido, não precisa mostrar
        // os módulos, só as cores selecionadas e geral"): troca a folha por módulo (24/11) por UMA página por projeto
        const spec = (typeof ptPrepareSpecSheet === 'function') ? await ptPrepareSpecSheet() : null;
        const saiu = await generateProjectTechPlan(Object.assign({ projectName: row.name || nome, rethrow: true },
          comb ? { combine: comb } : {}, spec ? { specSheet: spec } : {}));
        if (saiu === false) throw new Error(fdT('busy'));
        ok++;
        if (!comb) await sleep(700);   // modo antigo (um PDF por projeto): deixa o download terminar
      } catch (err) {
        falhas.push((row.name || row.id) + ' — ' + ((err && err.message) || String(err)));
      }
    }
  } finally {
    try {
      if (typeof projectDirty !== 'undefined') projectDirty = false;
      if (abertoAntes) {
        const { data } = await supabaseClient.from('user_projects').select('*').eq('id', abertoAntes).single();
        if (data) await restoreFavoriteProject(data, true);
      } else if (typeof resetProject === 'function') { projectSlots = []; resetProject(); }
    } catch (e) { console.error('[plano técnico da pasta] reabrir:', e); }
    try { if (comb && comb.sections.length) ptFinishCombined(comb, { folder: nome }); } catch (e) { console.error('[plano técnico da pasta] índice:', e); falhas.push('PDF — ' + ((e && e.message) || String(e))); }
    try { const btn = document.querySelector('.portal-tab-btn[data-tab="po-tab-my-orders"]'); if (btn) btn.click(); } catch (e) { /* fica no editor */ }
    cxFolderTpRunning = false;
    aviso.remove();
  }
  alert(fdT('tp_done', { ok, n: lista.length }) + (falhas.length ? '\n\n' + fdT('tp_fail') + '\n' + falhas.join('\n') : ''));
}
// ==========================================================================
// PASSAR PROJETO / PASTA PRA OUTRO USUÁRIO (15/12, migration 417 — Matt: "faço
// a primeira versão, mas o projeto é do vendedor; ele precisa acessar e ver o
// status. Só admin."). RPC admin_transfer_projects: troca o dono e a loja,
// marca o valor pra recalcular com o preço do novo dono e TRAVA o valor da
// proposta já enviada (projeto sem valor manual ganha o valor da proposta).
// Projeto que já virou pedido não muda.
// ==========================================================================
const CX_TR_TXT = {
  pt: { folder_btn: 'Passar a pasta para outro usuário…', proj_btn: 'Passar para…', tit: 'Passar para outro usuário', busca: 'Buscar por nome, e-mail ou loja', nenhum: 'Ninguém encontrado.', atual: 'dono atual',
    q: 'Passar {o} ({n} projeto(s)) para {u}?\n\n• O projeto some da sua lista e aparece pra ele (você continua vendo como administrador).\n• A loja passa a ser a dele.\n• O valor de fábrica é recalculado com o preço dele.\n• Valor manual e proposta já enviada NÃO mudam — projeto sem valor manual que já teve proposta fica com o valor da proposta.',
    ped: '\n\n{n} pedido(s) da pasta já foram pra fábrica e continuam como estão.', ok: '{n} projeto(s) passado(s) para {u}.', trava: '{n} ficaram com o valor da proposta enviada.', frz: '{n} já viraram pedido e não mudaram.', mig: 'Falta rodar a migration 417 no Supabase.', nada: 'Não há projeto em construção pra passar.', cancelar: 'Cancelar' },
  en: { folder_btn: 'Transfer folder to another user…', proj_btn: 'Transfer to…', tit: 'Transfer to another user', busca: 'Search by name, email or store', nenhum: 'No one found.', atual: 'current owner',
    q: 'Transfer {o} ({n} project(s)) to {u}?\n\n• It leaves your list and shows up for them (you still see it as admin).\n• The store becomes theirs.\n• The factory price is recalculated with their pricing.\n• Manual price and proposals already sent do NOT change — a project without a manual price that already had a proposal keeps the proposal price.',
    ped: '\n\n{n} order(s) in the folder already went to the factory and stay as they are.', ok: '{n} project(s) transferred to {u}.', trava: '{n} kept the price of the proposal sent.', frz: '{n} already became orders and did not change.', mig: 'Migration 417 must be run in Supabase.', nada: 'There is no project in design to transfer.', cancelar: 'Cancel' },
  es: { folder_btn: 'Pasar la carpeta a otro usuario…', proj_btn: 'Pasar a…', tit: 'Pasar a otro usuario', busca: 'Buscar por nombre, correo o tienda', nenhum: 'No se encontró a nadie.', atual: 'dueño actual',
    q: '¿Pasar {o} ({n} proyecto(s)) a {u}?\n\n• Sale de tu lista y aparece para él (sigues viéndolo como administrador).\n• La tienda pasa a ser la de él.\n• El valor de fábrica se recalcula con su precio.\n• El valor manual y la propuesta ya enviada NO cambian — un proyecto sin valor manual que ya tuvo propuesta queda con el valor de la propuesta.',
    ped: '\n\n{n} pedido(s) de la carpeta ya fueron a fábrica y quedan como están.', ok: '{n} proyecto(s) pasado(s) a {u}.', trava: '{n} quedaron con el valor de la propuesta enviada.', frz: '{n} ya son pedidos y no cambiaron.', mig: 'Falta ejecutar la migration 417 en Supabase.', nada: 'No hay proyecto en diseño para pasar.', cancelar: 'Cancelar' }
};
function cxTrT(k, v) {
  let l = 'en'; try { l = cxLang(); } catch (e) { /* en */ }
  let t = (CX_TR_TXT[String(l).slice(0, 2)] || CX_TR_TXT.en)[k] || CX_TR_TXT.en[k] || k;
  Object.keys(v || {}).forEach((x) => { t = t.split('{' + x + '}').join(String(v[x])); });
  return t;
}
function cxTransferir(ids, rotulo, nPedidos, donoAtual) {
  if (!cxAdmin()) return;
  ids = Array.from(new Set((ids || []).filter(Boolean)));
  if (!ids.length) { alert(cxTrT('nada')); return; }
  const s = cxState.scope || {};
  const team = s.team || {};
  const pessoas = Object.keys(team).filter((u) => team[u] && team[u].active !== false).map((u) => {
    const m = team[u];
    const loja = (cxState.accNames || {})[m.account_id] || '';
    const nome = cxUserName(u, []);
    const mail = m.email || '';
    return { u, nome: nome || mail, mail: mail !== nome ? mail : '', loja, txt: [nome, mail, loja].join(' ').toLowerCase() };
  }).sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
  const ov = document.createElement('div');
  ov.id = 'cx-tr-ov';
  ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(20,16,12,.45);display:flex;align-items:center;justify-content:center';
  ov.innerHTML = '<div style="background:#fff;border-radius:10px;width:min(520px,94vw);max-height:84vh;display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.25);font:13px/1.4 system-ui,sans-serif;color:#2b2520">'
    + '<div style="padding:14px 16px 8px"><b style="font-size:16px">' + cEsc(cxTrT('tit')) + '</b><div class="hint" style="margin-top:2px">' + cEsc(rotulo) + ' · ' + ids.length + '</div>'
    + '<input type="text" id="cx-tr-q" placeholder="' + cEsc(cxTrT('busca')) + '" style="width:100%;box-sizing:border-box;margin-top:10px;padding:7px 9px;border:1px solid #d6cdc1;border-radius:6px;font:inherit"></div>'
    + '<div id="cx-tr-l" style="overflow:auto;padding:0 8px 8px;flex:1;min-height:120px"></div>'
    + '<div style="padding:10px 16px;border-top:1px solid #eee;text-align:right"><button type="button" class="secondary" data-tr="x">' + cEsc(cxTrT('cancelar')) + '</button></div></div>';
  document.body.appendChild(ov);
  const lista = ov.querySelector('#cx-tr-l');
  const desenha = () => {
    const q = String(ov.querySelector('#cx-tr-q').value || '').trim().toLowerCase();
    const f = pessoas.filter((p) => !q || p.txt.includes(q)).slice(0, 200);
    lista.innerHTML = f.length ? f.map((p) => '<div data-tr-u="' + cEsc(p.u) + '" style="padding:8px 10px;border-radius:6px;cursor:' + (p.u === donoAtual ? 'default;opacity:.5' : 'pointer') + ';display:flex;gap:8px;align-items:baseline" onmouseover="this.style.background=\'#f4efe8\'" onmouseout="this.style.background=\'\'">'
      + '<b>' + cEsc(p.nome) + '</b>' + (p.mail ? '<span class="hint">' + cEsc(p.mail) + '</span>' : '')
      + '<span class="hint" style="margin-left:auto">' + cEsc(p.u === donoAtual ? cxTrT('atual') : p.loja) + '</span></div>').join('')
      : '<div class="hint" style="padding:10px">' + cEsc(cxTrT('nenhum')) + '</div>';
  };
  desenha();
  ov.querySelector('#cx-tr-q').addEventListener('input', desenha);
  ov.querySelector('#cx-tr-q').focus();
  ov.addEventListener('pointerdown', (ev) => ev.stopPropagation(), true);   // clicar fora não fecha (regra do Matt)
  ov.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    if (ev.target.closest('[data-tr="x"]')) { ov.remove(); return; }
    const linha = ev.target.closest('[data-tr-u]');
    if (!linha) return;
    const u = linha.getAttribute('data-tr-u');
    if (u === donoAtual) return;
    const p = pessoas.find((x) => x.u === u);
    const quem = p ? p.nome + (p.loja ? ' (' + p.loja + ')' : '') : u;
    if (!confirm(cxTrT('q', { o: rotulo, n: ids.length, u: quem }) + (nPedidos ? cxTrT('ped', { n: nPedidos }) : ''))) return;
    try {
      const { data, error } = await supabaseClient.rpc('admin_transfer_projects', { p_ids: ids, p_user: u });
      if (error) throw new Error(/admin_transfer_projects|schema cache|does not exist/i.test(error.message || '') ? cxTrT('mig') : error.message);
      ov.remove();
      const d = data || {};
      alert([cxTrT('ok', { n: d.moved || 0, u: quem }), d.price_locked ? cxTrT('trava', { n: d.price_locked }) : '', d.skipped_frozen ? cxTrT('frz', { n: d.skipped_frozen }) : ''].filter(Boolean).join('\n'));
      cxState.fmenu = null; cxState.scope = null;
      if (typeof mpLoad === 'function') mpLoad(); else if (typeof mpRender === 'function') mpRender();
    } catch (e) { alert((e && e.message) || String(e)); }
  });
}
async function cxFolderAction(v, k) {
  const itens = cxNetRows().filter((o) => cxFolderKey(o) === k);
  if (!itens.length || cxSemPasta(k)) return;
  const nome = itens[0]._folder;
  let stEl = null;
  document.querySelectorAll('.cx-fstatus').forEach((el) => { if (el.getAttribute('data-fst') === k) stEl = el; });
  if (v === 'contato') return cxPedeContato(k);
  if (v === 'share') return shareProjectFolder(nome);
  if (v === 'transfer') {
    const ids = itens.filter((o) => o._proj && o._pid).map((o) => o._pid);
    return cxTransferir(ids, '📁 ' + nome, itens.length - ids.length, itens[0].client_user_id);
  }
  if (v === 'invrep') { cxState.fmenu = ''; const s = cxState.scope; const ped = cxFolderOrders(k).map((o) => s.orders.find((x) => x.id === o.id)).filter(Boolean); if (typeof mpRender === 'function') mpRender(); return ped.length ? cxInvoiceManual(ped, true) : undefined; }
  if (v === 'lost') {
    // só os projetos EM CONSTRUÇÃO da pasta (pedido enviado não é "perdido");
    // a janela de motivo é a mesma do projeto (portal-43), uma vez pra todos.
    const ids = itens.filter((o) => o._proj && o._pid).map((o) => o._pid);
    const api = window.LegnoMinhaEmpresa;
    if (!api || !ids.length) return;
    try {
      const ok = await api.marcarPerdido(ids, nome + ' (' + ids.length + ')');
      if (ok) { cxState.lostLoaded = false; cxState.scope = null; cxState.fmenu = ''; if (typeof mpLoad === 'function') mpLoad(); }
    } catch (e) { alert((e && e.message) || String(e)); }
    return;
  }
  let lista;
  try { lista = await cxFolderProjects(itens); } catch (e) { alert((e && e.message) || String(e)); return; }
  // PASTA SÓ DE PEDIDOS (PROMOB, orders.client_folder — 03/12, Matt: "não dá simplesmente pra deletar a pasta"):
  // excluir = desfazer a pasta (os pedidos vão pra "Sem pasta", nada é apagado); renomear = troca o nome nos pedidos.
  const ordFol = itens.filter((o) => !o._proj && o.client_folder === nome);
  if (ordFol.length && !lista.length && (v === 'delete' || v === 'rename')) {
    const L = cxLang();
    let novo = null;
    if (v === 'delete') {
      const q = { pt: 'Excluir a pasta "{p}"?\n\nOs {n} pedido(s) dela vão pra "Sem pasta". Nenhum pedido é apagado.', es: '¿Eliminar la carpeta "{p}"?\n\nSus {n} pedido(s) pasan a "Sin carpeta". No se borra ningún pedido.' }[L] || 'Delete folder "{p}"?\n\nIts {n} order(s) go to "No folder". No order is deleted.';
      if (!confirm(q.replace('{p}', nome).replace('{n}', ordFol.length))) return;
    } else {
      const r = prompt(typeof I18n !== 'undefined' ? I18n.t('fav.folder_rename_prompt') : 'New folder name', nome);
      if (r === null) return;
      novo = r.trim().slice(0, 80);
      if (!novo || novo === nome) return;
    }
    try {
      const ids = ordFol.map((o) => o.id);
      const { data, error } = await supabaseClient.from('orders').update({ client_folder: novo }).in('id', ids).select('id');
      if (error) throw error;
      if (!data || data.length < ids.length) throw new Error(({ pt: 'Só {a} de {b} pedido(s) foram alterados (permissão).', es: 'Solo {a} de {b} pedido(s) se cambiaron (permiso).' }[L] || 'Only {a} of {b} order(s) changed (permission).').replace('{a}', (data || []).length).replace('{b}', ids.length));
    } catch (e) { alert((e && e.message) || String(e)); }
    cxState.fmenu = null; cxState.scope = null; if (typeof mpLoad === 'function') mpLoad();
    return;
  }
  if (v === 'rename') { await renameProjectFolder(nome, lista); cxState.scope = null; if (typeof mpLoad === 'function') mpLoad(); return; }
  if (v === 'delete') return deleteProjectFolder(nome, lista);
  if (v === 'prices') { if (window.LegnoAtualizaPrecos) window.LegnoAtualizaPrecos.abrir(lista, nome); return; }
  if (v === 'proposal') {
    const pend = lista.filter((p) => !p.frozen_order_id);
    if (window.LegnoPropostaCliente && pend.length) {
      const sug = {}, nomes = {};
      pend.forEach((p) => { const o = (itens || []).find((x) => x._proj && x._pid === p.id); sug[p.id] = o ? (o._vSug != null ? o._vSug : o._v) : (Number(p.cached_value_usd) || 0); nomes[p.id] = p.name || ''; });
      const o0 = (itens || [])[0] || {};
      return LegnoPropostaCliente.abrir({ pids: pend.map((p) => p.id), pasta: nome, sugeridos: sug, nomes, loja: cxStoreName(o0), vendedor: String(cxUserName(o0.client_user_id, itens) || ''), cliente: o0.client_name || '' });
    }
    return generateClientProposalPDF(nome, pend, stEl);
  }
  if (v === 'techplan') return cxFolderTechPlans(nome, lista);
  if (v === 'links3d') return cxFolderLinks3D(nome, lista);
  if (v === 'budget') return mpFolderBudget({ nome, lista }, stEl);
  if (v === 'archive') return mpArchive({ nome, lista, arquivada: lista.length > 0 && lista.every((p) => p.archived_at) });
}
function cxTotalRow(itens, antes, depois, soProj) {
  const precos = cxSomaTds(itens, soProj);
  return '<tfoot><tr class="cx-tot"><td colspan="' + antes + '">' + cEsc(cT('sum', { n: itens.length })) + '</td>' + precos + (depois > 1 ? '<td colspan="' + (depois - 1) + '"></td>' : '') + (depois ? '<td></td>' : '') + '</tr></tfoot>';
}
// 21/11: clicar na linha do projeto abre o cartão dele EMBAIXO (como era nas
// pastas: abrir no editor, 3D, compartilhar, renomear, pasta…). O cartão vem
// da lista antiga (mpAttachCards, portal-09) — só existe pros MEUS projetos;
// projeto de outra conta (admin/dealer vendo a equipe) mostra só "Abrir no editor".
function cxProjOpen() { return cxState.projOpen || (cxState.projOpen = new Set()); }
// CARTÃO DO PROJETO na linha aberta (21/11, Matt: "antes tinha vários botões,
// além da telinha do projeto, pode colocar isso novamente"). Projeto MEU usa o
// cartão de sempre (mpAttachCards troca este pelo da lista antiga). Projeto de
// OUTRA conta (admin / dealer vendo a equipe) não tem cartão na lista antiga,
// então monta um aqui com a imagem e os mesmos botões: abrir, renomear,
// duplicar (a cópia nasce na MINHA conta, mesma loja), compartilhar, 3D, pasta.
// Excluir fica só com o dono. Gravar no projeto dos outros depende do RLS
// (admin: migration 315; dealer: vendedores dele, migration 265).
function cxProjCardHtml(o, doPedido) {
  const c = (cxState.projCard || (cxState.projCard = {}))[o._pid];
  const T = (k, v) => (typeof I18n !== 'undefined' ? I18n.t(k, v) : k);
  const src = c && (c.ai_preview_url || c.thumbnail_data_url);
  const bt = (a, rot, prim) => '<button type="button"' + (prim ? '' : ' class="secondary"') + ' data-cx="pj" data-a="' + a + '" data-id="' + cEsc(o.id) + '">' + cEsc(rot) + '</button>';
  return '<div class="cx-pcard">'
    + (src ? '<img class="cx-pimg" alt="" src="' + cEsc(src) + '" data-cx="pj" data-a="zoom" data-id="' + cEsc(o.id) + '" data-pid="' + cEsc(o._pid || '') + '">' : '<div class="cx-pimg cx-pimg-0">' + (c ? '' : '…') + '</div>')
    + '<div class="cx-pbody"><b>' + cEsc(o._pname || o.po_name || '') + '</b>'
    + '<div class="hint">' + cEsc([cxPnum(o.project_number), o._folder ? '📁 ' + o._folder : '', cxUserName(o.client_user_id, [o])].filter(Boolean).join(' · ')) + '</div>'
    + '<div class="cx-pacts">' + bt('open', T('project.load_btn'), 1) + (doPedido ? '' : bt('rename', T('fav.rename_btn'))) + bt('dup', T('fav.duplicate_btn')) + bt('share', T('project.share_btn')) + bt('v3d', T('fav.view3d_btn')) + (doPedido ? '' : bt('folder', T('fav.folder_btn')))
      // EXCLUIR PROJETO (22/11, Matt: "quero deletar uns projetos"): dono ou admin, só projeto que NÃO virou pedido.
      + (!doPedido && cxAdmin() && o._pid ? bt('transfer', cxTrT('proj_btn')) : '')
      + (!doPedido && (cxAdmin() || o.client_user_id === cxMe()) ? '<button type="button" class="secondary" style="color:#9a2b1e;border-color:#d9b3ad" data-cx="pj" data-a="del" data-id="' + cEsc(o.id) + '">' + cEsc(odT('pdel_btn')) + '</button>' : '') + '</div>'
    + '</div></div>';
}
async function cxProjCardLoad(pid) {
  const cache = cxState.projCard || (cxState.projCard = {});
  if (cache[pid]) return;
  cache[pid] = { loading: true };
  try {
    const { data } = await supabaseClient.from('user_projects').select('id, name, thumbnail_data_url, ai_preview_url').eq('id', pid).maybeSingle();
    cache[pid] = data || { sumiu: true };
  } catch (e) { cache[pid] = { sumiu: true }; }
  const noPedido = cxState.scope && (cxState.scope.orders || []).some((o) => !o._proj && o.source_project_id === pid && cxOrdOpen().has(o.id));
  if (cxProjOpen().has(pid) || noPedido) { mpRender(); if (typeof mpAttachCards === 'function') mpAttachCards(); }
}
// PROJETO DE ORIGEM NA LINHA DO PEDIDO (22/11, Matt: "preciso dessa tela no
// orders, como eu abro o projeto pra visualização?"): o ▾ do pedido mostra o
// mesmo cartão do projeto (imagem + abrir / duplicar / compartilhar / 3D) do
// projeto que virou o pedido (orders.source_project_id). O projeto está
// congelado pelo pedido: abrir é pra VER; pra mexer, Duplicar. Renomear e Pasta
// ficam de fora. Pedido sem projeto de origem (New Quote) ou com o projeto
// apagado não mostra nada.

// ============================================================================
// CARTÃO DE ETAPAS (28/11, Matt: "vamos dividir esse box horizontal em 4 partes
// horizontais: galeria - projeto - factory order - delivered, e aí vamos
// trabalhar com os botões de cada uma" + "estendida ao máximo horizontalmente").
// Um cartão só pro projeto e pro pedido: cada parte tem cabeçalho (nº da etapa,
// título, selo) e os SEUS botões; etapa que ainda não chegou fica apagada com
// uma frase. Os botões são os de sempre (data-cx pj / sendfab / lost / inv… /
// openorder / termsview / rcpdf / backproj / delorder / relprod / relpick /
// reldone) — as ações não mudaram. Projeto enviado não se exclui (só voltando
// pra design).
// ============================================================================
const LC_TXT = {
  pt: { proj: 'Projeto', ped: 'Pedido de fábrica', ent: 'Entrega', em_design: 'Em design', enviado: 'Enviado', nao_env: 'Não enviado',
    ped_vazio: 'Quando o projeto estiver pronto, envie pra fábrica. O pedido, a invoice e o pagamento aparecem aqui.',
    ent_vazio: 'Produção, embalagem e coleta aparecem aqui depois da liberação.', ent_espera: 'Aguardando liberação da produção.',
    pedido: 'Pedido', cliente: 'Cliente', ambiente: 'Ambiente', obra: 'Obra', atualizado: 'Atualizado',
    embalagem: 'Embalagem', lote: 'Lote', coleta: 'Liberado pra coleta', entregue: 'Entregue', em_prod: 'Em produção', pronto: 'Pronto pra coleta',
    abrir: 'Abrir no editor', ver: 'Ver projeto', perdido: 'Perdido', sem_proj: 'Pedido sem projeto no portal', enviado_em: 'Enviado' },
  en: { proj: 'Project', ped: 'Factory order', ent: 'Delivery', em_design: 'In design', enviado: 'Sent', nao_env: 'Not sent',
    ped_vazio: 'When the project is ready, send it to the factory. The order, invoice and payment show up here.',
    ent_vazio: 'Production, packing and pickup show up here after release.', ent_espera: 'Waiting for production release.',
    pedido: 'Order', cliente: 'Client', ambiente: 'Room', obra: 'Job site', atualizado: 'Updated',
    embalagem: 'Packing', lote: 'Batch', coleta: 'Released for pickup', entregue: 'Delivered', em_prod: 'In production', pronto: 'Ready for pickup',
    abrir: 'Open in editor', ver: 'View project', perdido: 'Lost', sem_proj: 'Order without a portal project', enviado_em: 'Sent' },
  es: { proj: 'Proyecto', ped: 'Pedido de fábrica', ent: 'Entrega', em_design: 'En diseño', enviado: 'Enviado', nao_env: 'No enviado',
    ped_vazio: 'Cuando el proyecto esté listo, envíalo a la fábrica. El pedido, la factura y el pago aparecen aquí.',
    ent_vazio: 'Producción, embalaje y retiro aparecen aquí después de la liberación.', ent_espera: 'Esperando la liberación de la producción.',
    pedido: 'Pedido', cliente: 'Cliente', ambiente: 'Ambiente', obra: 'Obra', atualizado: 'Actualizado',
    embalagem: 'Embalaje', lote: 'Lote', coleta: 'Liberado para retiro', entregue: 'Entregado', em_prod: 'En producción', pronto: 'Listo para retiro',
    abrir: 'Abrir en el editor', ver: 'Ver proyecto', perdido: 'Perdido', sem_proj: 'Pedido sin proyecto en el portal', enviado_em: 'Enviado' }
};
function lcT(k) { const l = (typeof I18n !== 'undefined' && I18n.getLanguage) ? I18n.getLanguage() : 'en'; return (LC_TXT[l] || LC_TXT.en)[k] || LC_TXT.en[k] || k; }
function lcData(v) { if (!v) return ''; const d = new Date(v); return isNaN(d) ? '' : d.toLocaleDateString(); }
function cxCartaoEtapas(o) {
  const ehProj = !!o._proj;
  const id = cEsc(o.id);
  const preco = !cxSeller();
  const T = (k, v) => (typeof I18n !== 'undefined' ? I18n.t(k, v) : k);
  const pid = ehProj ? o._pid : (o.source_project_id || null);
  const pc = pid ? (cxState.projCard || {})[pid] : null;
  if (pid && !pc) setTimeout(() => { try { cxProjCardLoad(pid); } catch (e) { /* sem foto */ } }, 0);
  const temProj = !!pid && !(pc && pc.sumiu);
  const src = pc && (pc.ai_preview_url || pc.thumbnail_data_url);
  const kv = (k, v) => (v == null || v === '' ? '' : '<span>' + cEsc(k) + '</span><b>' + v + '</b>');
  const pj = (a, rot, cls) => '<button type="button" class="lc-b' + (cls ? ' ' + cls : '') + '" data-cx="pj" data-a="' + a + '" data-id="' + id + '">' + cEsc(rot) + '</button>';
  const cx = (a, rot, cls) => '<button type="button" class="lc-b' + (cls ? ' ' + cls : '') + '" data-cx="' + a + '" data-id="' + id + '">' + cEsc(rot) + '</button>';
  const hd = (n, tit, estado, selo, seloCls) => '<div class="lc-hd"><span class="lc-dot ' + estado + '">' + (estado === 'ok' ? '✓' : n) + '</span>' + cEsc(tit) + (selo ? '<span class="lc-st ' + (seloCls || '') + '">' + selo + '</span>' : '') + '</div>';
  const quem = cxUserName(o.client_user_id, [o]);
  const pnum = cxPnum(o.project_number);
  const fnum = Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : '';

  // ---- galeria (portal-54 põe as setas/tela cheia no img.cx-pimg[data-pid])
  const gal = '<div class="lc-gal">' + (src
    ? '<img class="cx-pimg" alt="" src="' + cEsc(src) + '" data-pid="' + cEsc(pid) + '">'
    : '<div class="lc-gal0">' + (pid && !pc ? '…' : '<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="#b3a996" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15l5-5 4 4 3-3 6 6"/></svg>') + '</div>') + '</div>';

  // ---- 1 projeto
  const nome = (pc && pc.name) || o._pname || o.po_name || '';
  const sub = [pnum, o._folder ? '📁 ' + o._folder : '', quem ? String(quem).split('@')[0] : ''].filter(Boolean).map(cEsc).join(' · ');
  const dono = cxAdmin() || o.client_user_id === cxMe();
  let projBtns;
  // 28/11 (Matt: "ficou muito poluído… um botão com documentos, outro com os comandos, deixa só
  // de fora o abrir no editor"): 3 botões. Os menus flutuantes moram no portal-56.
  const MN = window.LegnoCartaoMenu;
  if (MN) {
    // tira o emoji que vem no texto do botão antigo ("🖥 Ver em 3D", "📁 Pasta"…): o ícone já está no menu
    const semEmoji = (x) => String(x || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
    const it = (k, txt, attrs, cls, cor) => '<button type="button" class="lcm-i' + (cls ? ' ' + cls : '') + '" ' + attrs + '>' + MN.ico(k, cor) + '<span class="lcm-tx">' + cEsc(semEmoji(txt)) + '</span></button>';
    const pjA = (a) => 'data-cx="pj" data-a="' + a + '" data-id="' + id + '"';
    const grp = (tit, h) => h ? '<div class="lcm-g">' + (tit ? '<div class="lcm-h">' + cEsc(tit) + '</div>' : '') + h + '</div>' : '';
    const L = { pt: ['Cliente', 'Projeto', 'Organizar'], en: ['Client', 'Project', 'Organize'], es: ['Cliente', 'Proyecto', 'Organizar'] }[(typeof I18n !== 'undefined' && I18n.getLanguage && I18n.getLanguage()) || 'en'] || ['Client', 'Project', 'Organize'];
    let acoes = '';
    if (ehProj) {
      acoes = grp(L[0], window.LegnoPropostaCliente ? it('send', MN.t('prop'), 'data-cx="cprop" data-id="' + id + '"') : '')
        + grp(L[1], it('cube', T('fav.view3d_btn'), pjA('v3d'))
          + (window.LegnoAtualizaPrecos && (dono || cxAdmin()) && !cxSeller() ? it('pay', window.LegnoAtualizaPrecos.t('menu_proj'), 'data-atp="' + cEsc(o._pid) + '"') : ''))
        + grp(L[2], it('rename', T('fav.rename_btn'), pjA('rename')) + it('dup', T('fav.duplicate_btn'), pjA('dup')) + it('folder', T('fav.folder_btn'), pjA('folder')) + it('share', T('project.share_btn'), pjA('share')))
        + grp('', (window.LegnoMinhaEmpresa && dono ? it('lost', lcT('perdido'), 'data-cx="lost" data-ids="' + cEsc(o._pid) + '" data-nome="' + cEsc(nome) + '"', 'is-danger', '#a3352b') : '')
          + (dono ? it('trash', T('fav.delete_btn'), pjA('del'), 'is-danger', '#a3352b') : ''));
    } else if (temProj) {
      acoes = grp(L[1], it('cube', T('fav.view3d_btn'), pjA('v3d')))
        + grp(L[2], it('dup', T('fav.duplicate_btn'), pjA('dup')) + it('share', T('project.share_btn'), pjA('share')));
    } else if (dono && !cxSeller()) {
      // pedido sem projeto (PROMOB): só a pasta (30/11)
      acoes = grp(L[2], it('folder', T('fav.folder_btn'), 'data-cx="ofolder" data-id="' + id + '"'));
    }
    MN.acoes[id] = acoes;
    const pst = window.LegnoPropostaCliente && LegnoPropostaCliente.info && pid ? LegnoPropostaCliente.info(pid) : null;
    const dot = !pst ? '' : '<i class="lcm-dot" style="background:' + (pst.accepted_at ? '#2f8a4a' : pst.responded_at ? '#c0392b' : '#d39a2c') + '"></i>';
    const car = '<svg class="lcm-car" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
    const docsB = '<button type="button" class="lc-b lc-mb" data-lcm="docs" data-id="' + id + '" data-pid="' + cEsc(pid || '') + '" data-oid="" data-folder="' + cEsc(o._folder || '') + '" data-terms="" data-scope="proj">'
      + MN.ico('doc') + cEsc(MN.t('docs')) + dot + car + '</button>';
    const actsB = acoes ? '<button type="button" class="lc-b lc-mb" data-lcm="acts" data-id="' + id + '" aria-label="' + cEsc(MN.t('acts')) + '">' + cEsc(MN.t('acts')) + car + '</button>' : '';
    projBtns = (ehProj ? pj('open', lcT('abrir'), 'pri') : temProj ? pj('open', lcT('ver')) : '') + docsB + actsB;
  } else if (ehProj) {
    projBtns = pj('open', lcT('abrir'), 'pri') + (window.LegnoPropostaCliente ? cx('cprop', LegnoPropostaCliente.label(), 'go') : '') + pj('rename', T('fav.rename_btn')) + pj('dup', T('fav.duplicate_btn')) + pj('share', T('project.share_btn')) + pj('v3d', T('fav.view3d_btn')) + pj('folder', T('fav.folder_btn'))
      + (window.LegnoMinhaEmpresa && dono ? '<button type="button" class="lc-b lc-red" data-cx="lost" data-ids="' + cEsc(o._pid) + '" data-nome="' + cEsc(nome) + '">' + cEsc(lcT('perdido')) + '</button>' : '')
      + (dono ? pj('del', T('fav.delete_btn'), 'lc-red') : '');
  } else {
    projBtns = (temProj ? pj('open', lcT('ver')) + pj('dup', T('fav.duplicate_btn')) + pj('share', T('project.share_btn')) + pj('v3d', T('fav.view3d_btn')) : '');
  }
  const sec1 = '<div class="lc-sec">' + hd(1, lcT('proj'), ehProj ? 'on' : 'ok', cEsc(ehProj ? lcT('em_design') : lcT('enviado')), ehProj ? '' : 'green')
    + '<div><div class="lc-ttl">' + cEsc(nome || '—') + '</div>' + (sub ? '<div class="lc-sub">' + sub + '</div>' : '') + (!temProj && !ehProj ? '<div class="lc-sub">' + cEsc(lcT('sem_proj')) + '</div>' : '') + '</div>'
    + '<div class="lc-kv">' + kv(lcT('cliente'), cEsc(o.client_name || '')) + kv(lcT('ambiente'), cEsc(o.room_name || '')) + kv(lcT('obra'), cEsc(o.delivery_address || ''))
    + (ehProj ? kv(lcT('atualizado'), cEsc(lcData(o._t))) : '') + '</div>'
    + (o._old && ehProj ? '<div class="lc-sub">' + cEsc(odT('old_hint').replace('{n}', CX_INATIVO_DIAS)) + '</div>' : '')
    // documentos da proposta do cliente: agora dentro do botão Documentos (portal-56, 28/11)
    + (!window.LegnoCartaoMenu && window.LegnoPropostaCliente && pid ? LegnoPropostaCliente.docsHtml(pid) : '')
    + '<div class="lc-btns">' + projBtns + '</div></div>';

  // ---- 2 pedido de fábrica
  let sec2;
  if (ehProj) {
    // 07/12 (Matt: pedido do vendedor voltou pra projeto e o dealer ficou sem "Send to factory"):
    // dono/gerente da loja do projeto também envia (banco: migration 395). Vendedor continua sem enviar.
    const podeEnviar = cxAdmin() || (o.client_user_id === cxMe() && !cxSeller()) || cxDealerDoPedido(o);
    sec2 = '<div class="lc-sec lc-off">' + hd(2, lcT('ped'), '', cEsc(lcT('nao_env')))
      + '<div class="lc-vazio">' + cEsc(lcT('ped_vazio')) + '</div>'
      + '<div class="lc-btns">' + (podeEnviar ? cx('sendfab', sfT('btn'), 'go') : '') + '</div></div>';
  } else {
    const val = !preco ? '' : kv(cT('list'), cEsc(cMoney(o._l))) + kv(cT('disc'), o._d != null ? o._d + '%' : '—') + kv(cT('net'), o._n != null ? cEsc(cMoney(o._n)) : '—')
      + kv(ivT('tax'), o._ex ? cEsc(ivT('exempt')) : o._tx != null ? cEsc(cMoney(o._tx)) : '—')
      + '<div class="lc-tot"><span>' + cEsc(ivT('inv_total')) + '</span><span class="lc-big">' + (o._it != null ? cEsc(cMoney(o._it)) : '—') + '</span>' + cxNotaEscolher([o]) + (o.status !== 'submitted' && !cxSeller() ? ' ' + cxPagSelo(o) : '') + '</div>';
    const relprod = cxAdmin() && o._s === 'pay' ? cx('relprod', cT('rel_prod'), 'go') : '';
    // 28/11 (Matt: "pedidos de fábrica, o quadro 2 também vai ter botões Documentos e Ações"):
    // próxima etapa (admin) + Documentos + Ações; invoice, pagamento, comprovante, QB, abrir, voltar e excluir no menu.
    let pedMenu = '';
    if (MN) {
      const sOk = (cxState.scope || {});
      const semE = (x) => String(x || '').replace(/^[^\p{L}\p{N}$]+/u, '').trim();
      const it2 = (k, txt, attrs, cls, cor) => '<button type="button" class="lcm-i' + (cls ? ' ' + cls : '') + '" ' + attrs + '>' + MN.ico(k, cor) + '<span class="lcm-tx">' + cEsc(semE(txt)) + '</span></button>';
      const ca = (a) => 'data-cx="' + a + '" data-id="' + id + '"';
      const grp2 = (tit, h) => h ? '<div class="lcm-g">' + (tit ? '<div class="lcm-h">' + cEsc(tit) + '</div>' : '') + h + '</div>' : '';
      const GT = { pt: ['Pagamento', 'Invoice', 'Pedido'], en: ['Payment', 'Invoice', 'Order'], es: ['Pago', 'Factura', 'Pedido'] }[cxLang()] || ['Payment', 'Invoice', 'Order'];
      const temInv2 = sOk.invOk && o.status !== 'submitted' && !cxSeller() && !o.no_charge_type;
      const pago2 = !!(o.paid_at || o.qbo_paid_at);
      let gPag = '', gInv = '', gPed = '';
      if (temInv2) {
        if (!pago2 && cxPodePagar(o)) gPag += it2('pay', pyT('btn') + (o.pay_method ? ' · ' + pyT(o.pay_method).split(' (')[0] : ''), ca('payopen'));
        else if (!pago2 && o.payment_link) gPag += it2('pay', ivT('pay'), ca('paylink'));
        if (o.receipt_path) gPag += it2('check', ivT('rcpt_ok'), ca('rcptview'), '', '#2f6b3a');
        if (!pago2 && !cxSeller()) gPag += it2('clip', o.receipt_path ? ivT('rcpt') + ' ↻' : ivT('rcpt'), ca('rcpt'));
        if (cxAdmin()) gPag += it2('link', pgT(o.payment_link ? 'link_ed' : 'link_new'), ca('setlink'));
        gInv += it2('doc', o.invoice_number ? ivT('inv') + ' ' + o.invoice_number : ivT('inv'), ca('inv'));
        // 03/12: invoice do QuickBooks só pela pasta; aqui só "mover pra outra pasta" (separar fase)
        if ((cxAdmin() || o.client_user_id === cxMe()) && !(o.paid_at || o.qbo_paid_at || o.pay_deposit_at)) gInv += it2('folder', (typeof I18n !== 'undefined' ? I18n.t('fav.folder_btn') : 'Folder'), 'data-cx="ofolder" data-id="' + id + '"');
      }
      gPed += it2('eye', odT('open'), ca('openorder'));
      if (cxNcPode(o)) gPed += it2('check', o.no_charge_type ? ncT('menu_on').replace('{t}', ncT(o.no_charge_type)) : ncT('menu'), ca('nocharge'), '', o.no_charge_type ? '#2f6b3a' : undefined);
      if (cxPodeVoltar(o)) gPed += it2('rename', (typeof I18n !== 'undefined' ? I18n.t('my_orders.back_to_project') : 'Back to project'), ca('backproj'));
      const gDel = cxPodeExcluir(o) ? it2('trash', odT('del_btn'), ca('delorder'), 'is-danger', '#a3352b') : '';
      const acoesPed = grp2(GT[0], gPag) + grp2(GT[1], gInv) + grp2(GT[2], gPed) + grp2('', gDel);
      MN.acoes['o:' + id] = acoesPed;
      const car2 = '<svg class="lcm-car" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
      const termos2 = window.LegnoOrderTerms && o.status !== 'submitted' && !cxSeller() ? '1' : '';
      pedMenu = '<button type="button" class="lc-b lc-mb" data-lcm="docs" data-id="o:' + id + '" data-pid="" data-oid="' + id + '" data-folder="" data-scope="ped" data-terms="' + termos2 + '" data-inv="' + (temInv2 ? cEsc(o.invoice_number || '-') : '') + '" data-rcpt="' + (temInv2 && o.receipt_path ? '1' : '') + '" data-promob="' + (o.order_type === 'promob' && !cxSeller() ? '1' : '') + '">' + MN.ico('doc') + cEsc(MN.t('docs')) + car2 + '</button>'
        + (acoesPed ? '<button type="button" class="lc-b lc-mb" data-lcm="acts" data-id="o:' + id + '">' + cEsc(MN.t('acts')) + car2 + '</button>' : '');
    }
    const pedBtns = MN ? relprod + pedMenu : relprod + (cxInvBtns(o) || '')
      + (MN ? '' : cx('openorder', odT('open') + ' →'))
      // ↩ desfazer o envio (pedido volta a ser projeto em design) mora no quadro do PEDIDO (28/11, Matt)
      + (!MN && cxPodeVoltar(o) ? cx('backproj', '↩ ' + (typeof I18n !== 'undefined' ? I18n.t('my_orders.back_to_project') : 'Back to project')) : '')
      + (!MN && window.LegnoOrderTerms && o.status !== 'submitted' && !cxSeller() ? cx('termsview', LegnoOrderTerms.label()) : '')
      + (!MN && cxPodeExcluir(o) ? cx('delorder', odT('del_btn'), 'lc-red lc-end') : '');
    const enviadoEm = o.submitted_at ? lcT('enviado_em') + ' ' + lcData(o.submitted_at) : '';
    sec2 = '<div class="lc-sec">' + hd(2, lcT('ped'), o._s === 'wait' || o._s === 'pay' ? 'on' : 'ok', cxStatusHtml(o), 'lc-stx')
      + '<div><div class="lc-ttl"' + (cxMotivoNaoExclui(o) ? ' title="' + cEsc(cxMotivoNaoExclui(o)) + '"' : '') + '>' + cEsc(lcT('pedido')) + ' ' + cEsc(fnum || '—') + '</div><div class="lc-sub">' + cEsc([o.po_name, enviadoEm].filter(Boolean).join(' · ')) + '</div></div>'
      + (val ? '<div class="lc-kv lc-kv2">' + val + '</div>' : '')
      + '<div class="lc-btns">' + pedBtns + '</div></div>';   // motivo de não excluir = dica no nº do pedido (cabia mal na altura fixa)
  }

  // ---- 3 entrega
  let sec3;
  const naProd = !ehProj && ['prod', 'ready', 'done'].includes(o._s);
  if (!naProd) {
    sec3 = '<div class="lc-sec lc-off">' + hd(3, lcT('ent'), '', '') + '<div class="lc-vazio">' + cEsc(ehProj ? lcT('ent_vazio') : lcT('ent_espera')) + '</div></div>';
  } else {
    const pi = cxProdInfo(o);
    const selo = cxColetadoDevendo(o) ? cxColetadoHtml(1, 1).replace('font-size:20px', 'font-size:13px') : o._s === 'done' ? cEsc(lcT('entregue')) : o._s === 'ready' ? cEsc(lcT('pronto')) : cEsc(lcT('em_prod'));
    const bar = pi.pct != null ? '<div class="lc-bar"><i style="width:' + Math.round(pi.pct * 100) + '%"></i></div>' : '';
    const libera = !cxAdmin() ? '' : o._s === 'prod' ? cx('relpick', cT('rel_pick'), pi.embalado ? 'go' : '') : o._s === 'ready' && o.status !== 'delivered' ? cx('reldone', cT('rel_done'), 'go') : '';
    sec3 = '<div class="lc-sec">' + hd(3, lcT('ent'), o._s === 'done' ? 'ok' : 'on', selo, o._s === 'done' ? 'green' : 'amber')
      + '<div class="lc-kv">' + kv(lcT('embalagem'), pi.pct != null ? Math.round(pi.pct * 100) + '%' + (pi.tip ? ' · ' + cEsc(pi.tip) : '') : '—')
      + (cxAdmin() && cxLoteDe(o) ? kv(lcT('lote'), cEsc(cxLoteDe(o))) : '')
      + (o.pickup_released_at ? kv(lcT('coleta'), cEsc(lcData(o.pickup_released_at))) : '')
      + (o.delivered_at ? kv(lcT('entregue'), cEsc(lcData(o.delivered_at))) : '') + '</div>' + bar
      + '<div class="lc-btns">' + libera + (cxPodeRecibo(o) ? cx('rcpdf', odT('rc_btn'), 'ok') : '') + '</div></div>';
  }
  return '<div class="lc-card">' + gal + sec1 + sec2 + sec3 + '</div>';
}
// VALOR MANUAL DO CLIENTE (28/11, migration 356): user_projects.client_price
// substitui o valor de venda sugerido (o._v) do projeto e do pedido que saiu dele.
// o._vSug guarda o sugerido (a janela da proposta mostra os dois).
function cxAplicaValorManual(s) {
  const m = cxState.cpMap;
  if (!m) {
    if (!cxState.cpBusy) {
      cxState.cpBusy = true;
      supabaseClient.from('user_projects').select('id, client_price').not('client_price', 'is', null).limit(5000).then((r) => {
        cxState.cpMap = {}; cxState.cpBusy = false;
        ((r && r.data) || []).forEach((x) => { cxState.cpMap[x.id] = Number(x.client_price); });
        if (Object.keys(cxState.cpMap).length && typeof mpRender === 'function') { cxAplicaValorManual(s); mpRender(); }
      }, () => { cxState.cpMap = {}; cxState.cpBusy = false; });
    }
    return;
  }
  (s.orders || []).forEach((o) => {
    const pid = o._proj ? o._pid : o.source_project_id;
    if (o._vSug == null) o._vSug = o._v;
    o._v = pid && m[pid] > 0 ? m[pid] : o._vSug;
  });
}
window.LegnoCentralValorManual = function (mapa) {
  cxState.cpMap = Object.assign(cxState.cpMap || {}, mapa || {});
  Object.keys(mapa || {}).forEach((k) => { if (!(mapa[k] > 0)) delete cxState.cpMap[k]; });
  if (cxState.scope) cxAplicaValorManual(cxState.scope);
  if (typeof mpRender === 'function') mpRender();
};
// ESCOLHER PASTA COM BUSCA (04/12, Matt: "quando estou colocando o nome da pasta quero que busque as
// pastas conforme vou escrevendo"). Substitui os prompt() de pasta: campo + lista das pastas que o
// DONO já tem (projetos e pedidos), filtrada a cada letra. Clique/Enter na lista = essa pasta;
// Enter sem escolher = o que foi digitado (pasta nova). Devolve Promise<string|null> (null = cancelou).
window.legnoPedePasta = async function legnoPedePasta(opts) {
  opts = opts || {};
  const L = (typeof cxLang === 'function' ? cxLang() : ((typeof I18n !== 'undefined' && I18n.lang) || 'en'));
  const TX = { pt: { t: 'Pasta', ph: 'Digite pra buscar ou criar…', nova: 'Nova pasta', none: 'Nenhuma pasta com esse nome', ok: 'OK', c: 'Cancelar', sem: 'Sem pasta' },
    es: { t: 'Carpeta', ph: 'Escriba para buscar o crear…', nova: 'Nueva carpeta', none: 'Ninguna carpeta con ese nombre', ok: 'OK', c: 'Cancelar', sem: 'Sin carpeta' } }[String(L).slice(0, 2)]
    || { t: 'Folder', ph: 'Type to search or create…', nova: 'New folder', none: 'No folder with that name', ok: 'OK', c: 'Cancel', sem: 'No folder' };
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const nomes = new Set((opts.lista || []).filter(Boolean));
  try {
    const sb = typeof supabaseClient !== 'undefined' ? supabaseClient : null;
    let dono = opts.dono;
    if (!dono && sb) { const u = await sb.auth.getUser(); dono = u && u.data && u.data.user && u.data.user.id; }
    if (sb && dono) {
      const [p, o] = await Promise.all([
        sb.from('user_projects').select('client_folder').eq('client_user_id', dono).not('client_folder', 'is', null).limit(2000),
        sb.from('orders').select('client_folder').eq('client_user_id', dono).not('client_folder', 'is', null).limit(2000)
      ]);
      ((p && p.data) || []).concat((o && o.data) || []).forEach((r) => { if (r.client_folder) nomes.add(String(r.client_folder)); });
    }
  } catch (e) { /* sem banco: fica com a lista recebida */ }
  const todas = [...nomes].sort((a, b) => a.localeCompare(b));
  const sem = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return new Promise((resolve) => {
    document.getElementById('lg-pasta')?.remove();
    const ov = document.createElement('div');
    ov.id = 'lg-pasta';
    ov.style.cssText = 'position:fixed;inset:0;z-index:6000;background:rgba(0,0,0,.35);display:flex;align-items:flex-start;justify-content:center;padding-top:12vh';
    ov.innerHTML = '<div style="background:#fff;border-radius:10px;padding:18px 20px;width:min(440px,92vw);box-shadow:0 10px 40px rgba(0,0,0,.25);font-size:14px;color:#222">'
      + '<h3 style="margin:0 0 10px;font-size:16px">' + esc(opts.titulo || TX.t) + '</h3>'
      + '<input id="lg-pasta-in" type="text" autocomplete="off" maxlength="80" placeholder="' + esc(TX.ph) + '" style="width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #bbb;border-radius:6px;font-size:14px">'
      + '<div id="lg-pasta-ls" style="max-height:280px;overflow:auto;margin-top:6px;border:1px solid #eee;border-radius:6px"></div>'
      + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">'
      + (opts.permiteVazio ? '<button type="button" id="lg-pasta-0" style="margin-right:auto;color:#555;background:#fff;border:1px solid #ccc;border-radius:6px;padding:7px 12px;cursor:pointer">' + esc(TX.sem) + '</button>' : '')
      + '<button type="button" id="lg-pasta-c" style="color:#333;background:#fff;border:1px solid #ccc;border-radius:6px;padding:7px 14px;cursor:pointer">' + esc(TX.c) + '</button>'
      + '<button type="button" id="lg-pasta-ok" style="color:#fff;background:#2f6f4f;border:1px solid #2f6f4f;border-radius:6px;padding:7px 16px;cursor:pointer">' + esc(TX.ok) + '</button></div></div>';
    document.body.appendChild(ov);
    const inp = ov.querySelector('#lg-pasta-in'), ls = ov.querySelector('#lg-pasta-ls');
    let itens = [], ativo = -1;
    const fim = (v) => { ov.remove(); document.removeEventListener('keydown', esc_, true); resolve(v); };
    const esc_ = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fim(null); } };
    document.addEventListener('keydown', esc_, true);
    const desenha = () => {
      const q = sem(inp.value.trim());
      itens = todas.filter((n) => !q || sem(n).includes(q))
        .sort((a, b) => (sem(a).startsWith(q) ? 0 : 1) - (sem(b).startsWith(q) ? 0 : 1) || a.localeCompare(b));
      const exato = todas.some((n) => sem(n) === q);
      const linhas = itens.map((n, i) => '<div data-i="' + i + '" style="padding:7px 10px;cursor:pointer;' + (i === ativo ? 'background:#eef4f0;' : '') + (n === opts.atual ? 'font-weight:600;' : '') + '">📁 ' + esc(n) + '</div>');
      if (q && !exato) linhas.push('<div data-nova="1" style="padding:7px 10px;cursor:pointer;color:#2f6f4f;border-top:1px solid #eee">+ ' + esc(TX.nova) + ': <b>' + esc(inp.value.trim()) + '</b></div>');
      if (!linhas.length) linhas.push('<div style="padding:7px 10px;color:#999">' + esc(TX.none) + '</div>');
      ls.innerHTML = linhas.join('');
    };
    inp.value = opts.atual || '';
    desenha();
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
    inp.oninput = () => { ativo = -1; desenha(); };
    inp.onkeydown = (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); ativo = Math.min(itens.length - 1, ativo + 1); desenha(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); ativo = Math.max(-1, ativo - 1); desenha(); }
      else if (e.key === 'Enter') { e.preventDefault(); fim(ativo >= 0 ? itens[ativo] : inp.value.trim().slice(0, 80)); }
    };
    ls.onmousedown = (e) => {
      const d = e.target.closest('[data-i],[data-nova]'); if (!d) return;
      e.preventDefault();
      fim(d.hasAttribute('data-nova') ? inp.value.trim().slice(0, 80) : itens[Number(d.getAttribute('data-i'))]);
    };
    ov.querySelector('#lg-pasta-ok').onclick = () => fim(inp.value.trim().slice(0, 80));
    ov.querySelector('#lg-pasta-c').onclick = () => fim(null);
    const z = ov.querySelector('#lg-pasta-0'); if (z) z.onclick = () => fim('');
  });
};
// Pasta de pedido SEM projeto no portal (PROMOB) — 30/11. Grava orders.client_folder (367).
// PASTA COM INVOICE NÃO RECEBE PEDIDO NOVO (10/12, migration 403 — Matt: "não deve deixar incluir
// se a invoice já estiver gerada"). Devolve o número da invoice da pasta (do mesmo dono) ou ''.
function cxInvoiceDaPasta(dono, nome, exceto) {
  const s = cxState.scope || {};
  const n = String(nome || '').trim();
  if (!n) return '';
  const todos = [].concat(s.live || s.orders || [], s.old || []);
  const o = todos.find((x) => x && !x._proj && x.id !== exceto && x.client_user_id === dono && String(x._folder || '').trim() === n && (x.invoice_number || x.qbo_invoice_id));
  return o ? String(o.invoice_number || o.qbo_doc_number || o.qbo_invoice_id) : '';
}
function cxMsgPastaComInvoice(nome, inv) {
  return ({ pt: 'A pasta "' + nome + '" já tem a invoice ' + inv + '. Não dá pra colocar pedido novo nela — use uma pasta nova (ex.: "' + nome + ' 2").',
    es: 'La carpeta "' + nome + '" ya tiene la factura ' + inv + '. No se puede agregar un pedido nuevo — use una carpeta nueva (ej.: "' + nome + ' 2").' }[cxLang()])
    || ('Folder "' + nome + '" already has invoice ' + inv + '. New orders cannot be added to it — use a new folder (e.g. "' + nome + ' 2").');
}
async function cxOrderFolder(id) {
  const T = (k, v) => (typeof I18n !== 'undefined' ? I18n.t(k, v) : k);
  const s = cxState.scope; const o = s && s.orders.find((x) => x.id === id);
  if (!o) return;
  const L = { pt: ['Pastas que você já tem', 'Rode a migration 367 no Supabase pra usar pasta em pedido sem projeto.'], en: ['Folders you already have', 'Run migration 367 in Supabase to use folders on orders without a project.'], es: ['Carpetas que ya tienes', 'Ejecuta la migración 367 en Supabase para usar carpetas en pedidos sin proyecto.'] }[cxLang()] || [];
  const ja = [...new Set(s.orders.filter((x) => x.client_user_id === o.client_user_id && x._folder).map((x) => x._folder))].sort().slice(0, 20);
  const atual = o._folder || '';
  // 03/12: a invoice é da pasta — pedido que já está numa invoice do QuickBooks não troca de pasta por aqui
  if (o.qbo_invoice_id) return alert({ pt: 'Este pedido já está na invoice ' + (o.invoice_number || o.qbo_invoice_id) + ' do QuickBooks. Separe as fases em pastas ANTES de gerar a invoice.', es: 'Este pedido ya está en la factura ' + (o.invoice_number || o.qbo_invoice_id) + ' de QuickBooks. Separe las fases en carpetas ANTES de generar la factura.' }[cxLang()] || ('This order is already on QuickBooks invoice ' + (o.invoice_number || o.qbo_invoice_id) + '. Split the phases into folders BEFORE creating the invoice.'));
  const resp = await window.legnoPedePasta({ titulo: T('fav.folder_prompt'), atual, dono: o.client_user_id, lista: ja, permiteVazio: true });
  if (resp === null) return;
  const novo = resp.trim().slice(0, 80);
  if (novo === atual) return;
  { const inv = !o.invoice_number && novo ? cxInvoiceDaPasta(o.client_user_id, novo, o.id) : ''; if (inv) return alert(cxMsgPastaComInvoice(novo, inv)); }
  try {
    const { data, error } = await supabaseClient.from('orders').update({ client_folder: novo || null }).eq('id', id).select('id');
    if (error) { if (/pasta_com_invoice/.test(error.message || '')) return alert(String(error.message).replace(/^.*pasta_com_invoice:\s*/, '')); if (/client_folder/.test(error.message || '')) return alert(L[1]); throw error; }
    if (!data || !data.length) throw new Error(T('project.update_blocked'));
    o.client_folder = novo || null; o._folder = novo;
    cxState.scope = null;
    mpRender();
    if (typeof mpLoad === 'function') mpLoad();
  } catch (err) { alert((err && err.message) || String(err)); }
}
function cxNumTxt(n) { return String(n == null ? '' : n).replace(/<[^>]*>/g, '').trim(); }
function cxOrdProj(o) {
  if (!o || o._proj || !o.source_project_id) return null;
  const c = (cxState.projCard || {})[o.source_project_id];
  if (c && c.sumiu) return null;
  const px = o._pproxy || (o._pproxy = { id: o.id, _pid: o.source_project_id, client_user_id: o.client_user_id });
  px._pname = (c && c.name) || o._pname || o.po_name || ''; px.po_name = o.po_name; px.project_number = o.project_number; px._folder = o._folder; px.account_id = o.account_id;
  return px;
}
async function cxProjAction(a, o) {
  if (a === 'transfer') return cxTransferir([o._pid], o._pname || o.po_name || '', 0, o.client_user_id);
  const T = (k, v) => (typeof I18n !== 'undefined' ? I18n.t(k, v) : k);
  const proj = o._row || (o._row = { id: o._pid, name: o._pname, client_folder: o._folder || null, client_user_id: o.client_user_id });
  const full = async () => { await fetchProjectFullRow(proj); return proj; }; // sempre relê (24/11: versão velha na memória apagava o salvo)
  try {
    if (a === 'zoom') { const c = (cxState.projCard || {})[o._pid]; const src = c && (c.ai_preview_url || c.thumbnail_data_url); if (src && typeof openGalleryLightbox === 'function') openGalleryLightbox(src); return; }
    if (a === 'del') {
      // Só projeto NÃO enviado (frozen_order_id vazio — o delete repete o filtro).
      // Projeto de OUTRA conta: o admin precisa da migration 327; sem ela o banco
      // devolve 0 linhas e a tela avisa. Não tem volta: fotos realistas e
      // imagens de referência vão junto (cascade).
      const meu = o.client_user_id === cxMe();
      const dono = cxUserName(o.client_user_id, [o]) || '';
      if (!confirm(odT(meu ? 'pdel_q' : 'pdel_q_outro').replace('{nome}', o._pname || '').replace('{dono}', dono))) return;
      const { data, error } = await supabaseClient.from('user_projects').delete().eq('id', o._pid).is('frozen_order_id', null).select('id');
      if (error) throw error;
      if (!data || !data.length) return alert(odT(meu ? 'pdel_frozen' : 'pdel_327'));
      cxProjOpen().delete(o._pid);
      cxState.scope = null;
      if (typeof loadProjectFavoritesList === 'function') loadProjectFavoritesList();
      if (typeof mpLoad === 'function') mpLoad();
      return;
    }
    if (a === 'open') {
      await full();
      // 28/11 (Matt: "no orders, ao abrir o projeto ele vem aberto, podendo editar
      // tudo... deve entrar travado depois que foi pra produção"): projeto que já
      // virou pedido abre no modo SÓ LEITURA (openFrozenProjectReadOnly, portal-09):
      // olhar, medir, plano técnico e 3D; qualquer alteração é desfeita.
      const doPedido = !o._proj;
      if ((proj.frozen_order_id || doPedido) && typeof openFrozenProjectReadOnly === 'function') {
        if (!proj.frozen_order_id) proj.frozen_order_id = o.id;
        return openFrozenProjectReadOnly(proj);
      }
      return restoreFavoriteProject(proj);
    }
    if (a === 'share') { await full(); await shareProjectFavorite(proj); return; }
    if (a === 'v3d') { await full(); await view3DFavoriteProject(proj); return; }
    if (a === 'rename' || a === 'folder') {
      const atual = a === 'rename' ? (o._pname || '') : (o._folder || '');
      const resp = a === 'rename' ? prompt(T('project.name_prompt'), atual)
        : await window.legnoPedePasta({ titulo: T('fav.folder_prompt'), atual, dono: o.client_user_id, permiteVazio: true });
      if (resp === null) return;
      const novo = resp.trim().slice(0, a === 'rename' ? 120 : 80);
      if (novo === atual || (a === 'rename' && !novo)) return;
      const upd = a === 'rename' ? { name: novo, updated_at: new Date().toISOString() } : { client_folder: novo || null };
      const { data, error } = await supabaseClient.from('user_projects').update(upd).eq('id', o._pid).select('id');
      if (error) throw error;
      if (!data || !data.length) throw new Error(T('project.update_blocked'));
      if (a === 'rename') { o._pname = novo; o.po_name = novo; proj.name = novo; } else { o._folder = novo; proj.client_folder = novo || null; }
      // ATUALIZA NA HORA (28/11, Matt: "renomeei o projeto mas não atualizou
      // enquanto não dei F5"): a lista é montada de novo a partir da cópia da
      // Central (cxState.scope) e do cartão (projCard) — os dois ainda tinham o
      // nome antigo. Corrige o cartão e relê a lista do banco.
      const card = (cxState.projCard || {})[o._pid];
      if (card) { if (a === 'rename') card.name = novo; else card.client_folder = novo || null; }
      cxState.scope = null;
      mpRender();
      if (typeof mpLoad === 'function') mpLoad();
      return;
    }
    if (a === 'dup') {
      const novoNome = (prompt(T('fav.duplicate_name_prompt'), (o._pname || '') + T('fav.duplicate_name_suffix')) || '').trim();
      if (!novoNome) return;
      await full();
      const p = proj; const dup = { client_user_id: cxMe(), name: novoNome, slots: p.slots, wall_width_mm: p.wall_width_mm, wall_shape: p.wall_shape, wall_widths_mm: p.wall_widths_mm };
      ['wall_segments', 'floor_texture', 'geometria', 'bancada', 'thumbnail_data_url', 'ai_preview_url', 'cached_value_usd', 'client_folder', 'client_info', 'account_id'].forEach((k) => { if (p[k] != null) dup[k] = p[k]; });
      let r = await supabaseClient.from('user_projects').insert(dup).select('id');
      if (r.error && /account_id|client_info|bancada|geometria|floor_texture/.test(r.error.message || '')) { ['account_id', 'client_info', 'bancada', 'geometria', 'floor_texture'].forEach((k) => delete dup[k]); r = await supabaseClient.from('user_projects').insert(dup).select('id'); }
      if (r.error) throw r.error;
      cxState.scope = null;
      if (typeof loadProjectFavoritesList === 'function') loadProjectFavoritesList();
      if (typeof mpLoad === 'function') mpLoad();
      return;
    }
  } catch (e) { alert((e && e.message) || String(e)); }
}
function cxPnum(n) { return n ? 'P' + String(Number(n)).padStart(7, '0') : ''; }
function cxNumVal(o) { return o._proj ? (Number(o.project_number) || 0) : (Number(o.factory_number) || 0); }
const OD_TXT = {
  pt: { back_qbo: 'ATENÇÃO: a invoice deste pedido no QuickBooks NÃO é apagada — cancele lá à mão.', back_inv: 'A invoice {n} deste pedido é CANCELADA junto (o número não é reaproveitado).', pay_col: 'Pagamento', next: 'Próxima etapa', more: 'Mais informações', less: 'Recolher', seller: 'Vendedor', client: 'Cliente', room: 'Ambiente', addr: 'Endereço da obra', prices: 'Valores', tools: 'Invoice e pagamento', open: 'Abrir pedido', paid: 'Pago ✓', rcpt_sent: 'Comprovante enviado', no_link: 'sem link', lost_btn: '✕ Projeto perdido — motivo', old_link: 'Arquivados por inatividade ({n})', old_back: '← Voltar aos ativos ({n} arquivados)', old_hint: 'Arquivado: {n} dias sem alteração. Abrir e salvar o projeto traz ele de volta.', del_btn: '✕ Excluir pedido', del_all: 'Excluir meus pedidos aguardando aprovação desta lista ({n})', del_q: 'Excluir o pedido {no}{po} de {v}?\n\nNão dá pra desfazer. O projeto de origem (se existir) volta a ficar editável.', del_all_q: 'Excluir {n} pedido(s) AGUARDANDO APROVAÇÃO desta lista, total {v}?\n\nNão dá pra desfazer. Os projetos de origem voltam a ficar editáveis.\n\nPra confirmar, digite {n}:', del_none: 'Nenhum pedido foi excluído — ele já foi aprovado ou não é seu.', del_done: '{n} pedido(s) excluído(s).', del_lote: 'Pra excluir: tire o pedido do lote {lote} no ERP (Lotes › {lote} › ✕ ao lado do pedido). Depois o botão Excluir aparece aqui.', del_inv: 'Este pedido tem invoice, link de pagamento ou comprovante — não pode ser excluído por aqui.', del_fim: 'Pedido com coleta liberada ou entregue não pode ser excluído por aqui.', del_aprov: 'ATENÇÃO: este pedido JÁ FOI APROVADO.', del_pago: 'Está marcado como PAGO.', pdel_btn: '✕ Excluir', pdel_q: 'Excluir o projeto "{nome}"?\n\nNão dá pra desfazer. As fotos realistas e imagens de referência dele vão junto.', pdel_q_outro: 'ATENÇÃO: este projeto é de OUTRA CONTA ({dono}).\n\nExcluir o projeto "{nome}" do cliente?\n\nNão dá pra desfazer. As fotos realistas e imagens de referência dele vão junto.', pdel_frozen: 'Nada foi excluído: este projeto já virou pedido (ou não existe mais).', pdel_327: 'O banco não deixou: o projeto é de outra conta (ou já virou pedido). Pra fábrica poder excluir projeto de outra conta, rode a migration 327 no Supabase.', rc_btn: 'Recibo de coleta (PDF)', rc_title: 'Recibo de coleta', rc_order: 'Pedido', rc_sum: '{n} peças conferidas e apontadas — de {de} até {ate}.', rc_piece: 'Peça', rc_dims: 'Medidas', rc_color: 'Cor', rc_code: 'Etiqueta', rc_when: 'Apontada em', rc_avulsas: 'Peças avulsas', rc_decl: 'Declaro que recebi as {n} peças listadas acima, conferidas no ato da coleta.', rc_name: 'Nome de quem retirou', rc_sign: 'Assinatura', rc_date: 'Data e hora da coleta', rc_plate: 'Documento / placa do veículo', rc_none: 'Este pedido não tem peças em lote.', rc_falta: 'Ainda faltam {n} peça(s) sem apontamento — o recibo só sai com tudo apontado.', rc_329: 'Pra gerar o recibo falta rodar a migration 329 no Supabase.', lote: 'Lote', back_326: 'O banco não deixou: o pedido é de outra conta (ou já foi aprovado). Pra fábrica poder voltar pedido de outra conta, rode a migration 326 no Supabase.' },
  en: { back_qbo: 'WARNING: this order\'s QuickBooks invoice is NOT deleted — void it there by hand.', back_inv: 'Invoice {n} of this order is CANCELED with it (the number is not reused).', pay_col: 'Payment', next: 'Next step', more: 'More information', less: 'Collapse', seller: 'Salesperson', client: 'Client', room: 'Room', addr: 'Job site address', prices: 'Amounts', tools: 'Invoice and payment', open: 'Open order', paid: 'Paid ✓', rcpt_sent: 'Receipt sent', no_link: 'no link', lost_btn: '✕ Lost project — reason', old_link: 'Archived for inactivity ({n})', old_back: '← Back to active ({n} archived)', old_hint: 'Archived: {n} days without changes. Opening and saving the project brings it back.', del_btn: '✕ Delete order', del_all: 'Delete my orders waiting approval in this list ({n})', del_q: 'Delete order {no}{po} of {v}?\n\nThis cannot be undone. The source project (if any) becomes editable again.', del_all_q: 'Delete {n} order(s) WAITING APPROVAL in this list, total {v}?\n\nThis cannot be undone. The source projects become editable again.\n\nTo confirm, type {n}:', del_none: 'No order was deleted — it was already approved or is not yours.', del_done: '{n} order(s) deleted.', del_lote: 'To delete: remove the order from batch {lote} in the ERP (Batches › {lote} › ✕ next to the order). Then the Delete button shows up here.', del_inv: 'This order has an invoice, payment link or receipt — it cannot be deleted here.', del_fim: 'An order released for pickup or delivered cannot be deleted here.', del_aprov: 'WARNING: this order WAS ALREADY APPROVED.', del_pago: 'It is marked as PAID.', pdel_btn: '✕ Delete', pdel_q: 'Delete the project "{nome}"?\n\nThis cannot be undone. Its photoreal pictures and reference images go with it.', pdel_q_outro: 'WARNING: this project belongs to ANOTHER ACCOUNT ({dono}).\n\nDelete the client\'s project "{nome}"?\n\nThis cannot be undone. Its photoreal pictures and reference images go with it.', pdel_frozen: 'Nothing was deleted: this project already became an order (or no longer exists).', pdel_327: 'The database refused: the project belongs to another account (or already became an order). For the factory to delete another account\'s project, run migration 327 in Supabase.', rc_btn: 'Pickup receipt (PDF)', rc_title: 'Pickup receipt', rc_order: 'Order', rc_sum: '{n} parts checked and scanned — from {de} to {ate}.', rc_piece: 'Part', rc_dims: 'Dimensions', rc_color: 'Color', rc_code: 'Label', rc_when: 'Scanned at', rc_avulsas: 'Loose parts', rc_decl: 'I confirm that I received the {n} parts listed above, checked at pickup.', rc_name: 'Name of the person picking up', rc_sign: 'Signature', rc_date: 'Pickup date and time', rc_plate: 'ID / vehicle plate', rc_none: 'This order has no parts in a batch.', rc_falta: '{n} part(s) still not scanned — the receipt only comes out with everything scanned.', rc_329: 'To generate the receipt, migration 329 must be run in Supabase.', lote: 'Batch', back_326: 'The database refused: the order belongs to another account (or was already approved). For the factory to return another account\'s order, run migration 326 in Supabase.' },
  es: { back_qbo: 'ATENCIÓN: la factura de este pedido en QuickBooks NO se borra — anúlela allí a mano.', back_inv: 'La factura {n} de este pedido se CANCELA junto (el número no se reutiliza).', pay_col: 'Pago', next: 'Próxima etapa', more: 'Más información', less: 'Contraer', seller: 'Vendedor', client: 'Cliente', room: 'Ambiente', addr: 'Dirección de la obra', prices: 'Valores', tools: 'Factura y pago', open: 'Abrir pedido', paid: 'Pagado ✓', rcpt_sent: 'Comprobante enviado', no_link: 'sin link', lost_btn: '✕ Proyecto perdido — motivo', old_link: 'Archivados por inactividad ({n})', old_back: '← Volver a los activos ({n} archivados)', old_hint: 'Archivado: {n} días sin cambios. Abrir y guardar el proyecto lo trae de vuelta.', del_btn: '✕ Eliminar pedido', del_all: 'Eliminar mis pedidos esperando aprobación de esta lista ({n})', del_q: '¿Eliminar el pedido {no}{po} de {v}?\n\nNo se puede deshacer. El proyecto de origen (si existe) vuelve a ser editable.', del_all_q: '¿Eliminar {n} pedido(s) ESPERANDO APROBACIÓN de esta lista, total {v}?\n\nNo se puede deshacer. Los proyectos de origen vuelven a ser editables.\n\nPara confirmar, escriba {n}:', del_none: 'No se eliminó ningún pedido — ya fue aprobado o no es suyo.', del_done: '{n} pedido(s) eliminado(s).', del_lote: 'Para eliminar: quite el pedido del lote {lote} en el ERP (Lotes › {lote} › ✕ junto al pedido). Luego el botón Eliminar aparece aquí.', del_inv: 'Este pedido tiene factura, link de pago o comprobante — no se puede eliminar aquí.', del_fim: 'Un pedido liberado para retiro o entregado no se puede eliminar aquí.', del_aprov: 'ATENCIÓN: este pedido YA FUE APROBADO.', del_pago: 'Está marcado como PAGADO.', pdel_btn: '✕ Eliminar', pdel_q: '¿Eliminar el proyecto "{nome}"?\n\nNo se puede deshacer. Sus fotos realistas e imágenes de referencia se van con él.', pdel_q_outro: 'ATENCIÓN: este proyecto es de OTRA CUENTA ({dono}).\n\n¿Eliminar el proyecto "{nome}" del cliente?\n\nNo se puede deshacer.', pdel_frozen: 'No se eliminó nada: este proyecto ya se convirtió en pedido (o ya no existe).', pdel_327: 'La base no lo permitió: el proyecto es de otra cuenta. Ejecute la migration 327 en Supabase.', rc_btn: 'Recibo de retiro (PDF)', rc_title: 'Recibo de retiro', rc_order: 'Pedido', rc_sum: '{n} piezas verificadas y registradas — de {de} a {ate}.', rc_piece: 'Pieza', rc_dims: 'Medidas', rc_color: 'Color', rc_code: 'Etiqueta', rc_when: 'Registrada', rc_avulsas: 'Piezas sueltas', rc_decl: 'Declaro que recibí las {n} piezas listadas arriba, verificadas en el retiro.', rc_name: 'Nombre de quien retira', rc_sign: 'Firma', rc_date: 'Fecha y hora del retiro', rc_plate: 'Documento / placa del vehículo', rc_none: 'Este pedido no tiene piezas en lote.', rc_falta: 'Faltan {n} pieza(s) sin registrar — el recibo solo sale con todo registrado.', rc_329: 'Para generar el recibo falta ejecutar la migration 329 en Supabase.', lote: 'Lote', back_326: 'La base no lo permitió: el pedido es de otra cuenta (o ya fue aprobado). Ejecute la migration 326 en Supabase.' }
};
function odT(k) { const L = OD_TXT[cxLang()] || OD_TXT.en; return L[k] != null ? L[k] : (OD_TXT.en[k] || k); }
// EXCLUIR PEDIDO (22/11, Matt: "muitos pedidos que criei de teste e quero deletar").
// Só pedido AGUARDANDO APROVAÇÃO (status 'submitted') e só do PRÓPRIO login —
// é o que o banco deixa (policy "client manage own orders"); o delete repete
// os dois filtros, então pedido aprovado no meio do caminho não é apagado.
// order_items some junto (cascade) e o projeto de origem descongela
// (frozen_order_id on delete set null), igual ao "Voltar ao projeto".
// 22/11, 2ª rodada (pedido 00041 substituído por um revisado): o ADMIN também
// exclui pedido JÁ APROVADO do próprio login, desde que ele esteja FORA de
// lote (tirar antes no ERP › Lotes › ✕ no pedido), sem invoice, sem link de
// pagamento/comprovante e sem pagamento. Apagar pedido dentro de lote deixaria
// as peças dele órfãs no plano de corte. `cxPodeExcluirAprovado` só vale com o
// andamento carregado (s.track) — sem ele não dá pra saber se está em lote.
function cxPodeExcluirAprovado(o) {
  const s = cxState.scope || {};
  if (!o || o._proj || !cxAdmin() || o.client_user_id !== cxMe() || o.status === 'submitted') return false;
  // paid_at SOZINHO não trava (22/11, 3ª rodada): é o "Marcar como pago" manual dos pedidos de
  // teste de antes do ERP (Matt: "são beeem antigos... quero deletá-los"). Trava o que é
  // documento de verdade: invoice emitida, QuickBooks, link de pagamento, comprovante.
  if (o.pickup_released_at || o.delivered_at || o.qbo_paid_at || o.invoice_number || o.qbo_invoice_id || o.payment_link || o.receipt_path) return false;
  const t = s.track && s.track[o.id];
  if (!t || t.batch_code) return false;
  const pc = s.pieces && s.pieces[o.id];
  return !(pc && Number(pc.total) > 0);
}
function cxPodeExcluir(o) { return !!(o && !o._proj && o.client_user_id === cxMe() && (o.status === 'submitted' || cxPodeExcluirAprovado(o))); }
function cxMotivoNaoExclui(o) {
  const s = cxState.scope || {};
  if (!o || o._proj || !cxAdmin() || o.client_user_id !== cxMe() || o.status === 'submitted' || cxPodeExcluir(o)) return '';
  const t = s.track && s.track[o.id];
  if (t && t.batch_code) return odT('del_lote').replace(/\{lote\}/g, t.batch_code);
  if (o.invoice_number || o.qbo_invoice_id || o.payment_link || o.receipt_path || o.qbo_paid_at) return odT('del_inv');
  if (o.pickup_released_at || o.delivered_at) return odT('del_fim');
  return '';
}
function cxExcluiveis() { return cxNetRows().filter((o) => cxPodeExcluir(o) && o.status === 'submitted'); }   // em massa: só os aguardando aprovação
async function cxDeleteOrders(ids) {
  const s = cxState.scope; const me = cxMe();
  if (!s || !me || !ids.length) return;
  const lista = s.orders.filter((o) => ids.includes(o.id) && cxPodeExcluir(o));
  if (!lista.length) return alert(odT('del_none'));
  const valor = (o) => Number(cxSeller() ? (o._v || 0) : o._it != null ? o._it : o._n != null ? o._n : o._v != null ? o._v : 0) || 0;   // vendedor: só a venda ao cliente
  const total = cMoney(lista.reduce((t, o) => t + valor(o), 0));
  if (lista.length === 1) {
    const o = lista[0]; const no = cxNumVal(o);
    const noTxt = no ? String(no).padStart(5, '0') + ' ' : '';
    if (!confirm((o.status !== 'submitted' ? odT('del_aprov') + (o.paid_at ? ' ' + odT('del_pago') : '') + '\n\n' : '') + odT('del_q').replace('{no}', noTxt).replace('{po}', o.po_name ? '"' + o.po_name + '" ' : '').replace('{v}', total))) return;
  } else {
    const dig = prompt(odT('del_all_q').replace(/\{n\}/g, lista.length).replace('{v}', total));
    if (dig == null || String(dig).trim() !== String(lista.length)) return;
  }
  let feitos = 0; let erro = null;
  try {
    const todos = lista.filter((o) => o.status === 'submitted').map((o) => o.id);
    for (let i = 0; i < todos.length; i += 50) {
      const { data, error } = await supabaseClient.from('orders').delete()
        .in('id', todos.slice(i, i + 50)).eq('status', 'submitted').eq('client_user_id', me).select('id');
      if (error) throw error;
      feitos += (data || []).length;
    }
    // aprovado fora de lote: um por vez, conferindo o lote DE NOVO no banco na hora
    for (const o of lista.filter((x) => x.status !== 'submitted')) {
      const tr = await supabaseClient.rpc('portal_order_tracking', { p_order_ids: [o.id] });
      if (tr.error) throw tr.error;
      const linha = (tr.data || []).find((r) => r.order_id === o.id);
      if (!linha) throw new Error(odT('del_none'));
      if (linha.batch_code) throw new Error(odT('del_lote').replace(/\{lote\}/g, linha.batch_code));
      const { data, error } = await supabaseClient.from('orders').delete()
        .eq('id', o.id).eq('client_user_id', me).is('pickup_released_at', null).select('id');
      if (error) throw error;
      feitos += (data || []).length;
    }
  } catch (e) { erro = e; }
  cxState.scope = null;
  if (typeof myOrdersLoaded !== 'undefined') myOrdersLoaded = false;
  if (typeof mpLoad === 'function') mpLoad();
  if (erro) return alert((feitos ? odT('del_done').replace('{n}', feitos) + '\n\n' : '') + ((erro && erro.message) || String(erro)));
  if (!feitos) return alert(odT('del_none'));
  if (lista.length > 1 || feitos !== lista.length) alert(odT('del_done').replace('{n}', feitos));
}
// VOLTAR AO PROJETO (22/11, Matt: "como faço pra voltar essa ordem pra
// projetos? tinha um botão antes"): o botão da lista antiga (portal-02
// returnOrderToProject) dentro do ▾. Pedido PENDENTE que veio de um projeto:
// apaga o pedido e o projeto descongela (nada do projeto se perde). Dono
// sempre pode; admin em pedido de OUTRA conta precisa da migration 326 (sem
// ela o banco devolve 0 linhas e a tela avisa).
// 22/11 (2ª rodada, Matt: "coloquei um projeto como ordem, quero voltar pra projeto, não achei o botão"):
// o ENVIAR FÁBRICA já aprova na hora, então o pedido nunca fica 'submitted'. Volta também o APROVADO
// enquanto a fábrica não liberou a produção e não há invoice / pagamento / comprovante / lote.
// 07/12 (Matt: dealer não tinha "voltar pra projeto" no pedido do vendedor dele): dono/gerente da
// loja do pedido também volta (banco: migration 393). Vendedor continua só no próprio pedido.
function cxDealerDoPedido(o) {
  if (cxSeller() || !['owner', 'manager'].includes(cxState.accRole)) return false;
  const acc = cxState.acc && cxState.acc.id;
  return !!(acc && o.account_id === acc);
}
function cxPodeVoltar(o) {
  if (!o || o._proj || !o.source_project_id || !(o.client_user_id === cxMe() || cxAdmin() || cxDealerDoPedido(o))) return false;
  if (o.status === 'submitted') return true;
  if (o.status !== 'approved' || o.pickup_released_at) return false;
  // invoice do PORTAL emitida não trava (22/11, 3ª rodada: Matt gerou a invoice e o botão sumiu) — ela é cancelada junto,
  // com aviso. Trava o que já é dinheiro/documento fora do portal: pago, entrada, comprovante, invoice no QuickBooks.
  // 22/11, 4ª rodada (Matt: "só trava depois de pagamento feito, aí não tem volta"): a ÚNICA trava de negócio é
  // pagamento confirmado (pago ou entrada paga). Invoice, comprovante, QuickBooks e produção liberada não travam.
  // Lote continua travando por motivo técnico (as peças do lote ficariam órfãs): tirar do lote no ERP antes.
  if (o.paid_at || o.qbo_paid_at || o.pay_deposit_at) return false;
  const t = ((cxState.scope || {}).track || {})[o.id];
  return !(t && t.batch_code);
}
async function cxBackToProject(id) {
  const s = cxState.scope; const o = s && s.orders.find((x) => x.id === id);
  if (!cxPodeVoltar(o)) return;
  const T = (k) => (typeof I18n !== 'undefined' ? I18n.t(k) : k);
  if (!confirm(T('my_orders.back_to_project_confirm') + (o.invoice_number ? '\n\n' + odT('back_inv').replace('{n}', o.invoice_number) : '') + (o.qbo_invoice_id ? '\n\n' + odT('back_qbo') : ''))) return;
  try {
    const { data, error } = await supabaseClient.from('orders').delete().eq('id', id).in('status', ['submitted', 'approved']).is('paid_at', null).select('id');
    if (error) throw error;
    if (!data || !data.length) return alert(o.client_user_id === cxMe() ? T('my_orders.back_to_project_not_pending') : (cxAdmin() ? odT('back_326') : 'Could not return this order to the project (migration 393 pending).'));
  } catch (e) { return alert((e && e.message) || String(e)); }
  cxState.scope = null;
  if (typeof myOrdersLoaded !== 'undefined') myOrdersLoaded = false;
  if (typeof mpLoad === 'function') mpLoad();
}
// RECIBO DE COLETA (22/11, Matt: "quero um pdf mostrando todas as peças com hora
// e data de apontamento, como recibo de coleta. não mostrar legno em nenhum
// lugar... isso só depois de tudo apontado"). Botão no ▾ do pedido, só quando
// TODAS as peças estão apontadas (s.pieces: feitas >= total > 0). Uma linha por
// peça física, agrupada por módulo, com data/hora do apontamento + quadro de
// assinatura. WHITE LABEL: sem logo, sem nome de loja, sem "Legno" no texto
// nem no nome do arquivo (trkPdfNew com brand null).
// Dados: RPC portal_order_pickup_receipt (migration 329; dono ou admin). Sem a
// 329 o admin lê o erp direto; pros outros a tela avisa.
function cxPodeRecibo(o) {
  const s = cxState.scope || {};
  if (!o || o._proj || cxSeller() || !(cxAdmin() || o.client_user_id === cxMe())) return false;
  const pc = s.pieces && s.pieces[o.id];
  return !!(pc && Number(pc.total) > 0 && Number(pc.feitas) >= Number(pc.total));
}
async function cxReciboLinhas(orderId) {
  const r = await supabaseClient.rpc('portal_order_pickup_receipt', { p_order: orderId });
  if (!r.error) return r.data || [];
  if (!cxAdmin()) throw new Error(odT('rc_329'));
  // admin sem a 329: lê o erp direto
  const erp = supabaseClient.schema('erp');
  const bp = await erp.from('batch_pieces').select('id, module_number, module_name, reference, comprimento_mm, largura_mm, espessura_mm, color_name, quantity, sort_order').eq('order_id', orderId).order('sort_order').limit(5000);
  if (bp.error) throw bp.error;
  const sc = await erp.from('piece_scans').select('batch_piece_id, unit_idx, piece_code, scanned_at').eq('order_id', orderId).limit(10000);
  if (sc.error) throw sc.error;
  const scan = {}; (sc.data || []).forEach((x) => { scan[x.batch_piece_id + '|' + x.unit_idx] = x; });
  const out = [];
  (bp.data || []).forEach((p) => { for (let u = 1; u <= (Number(p.quantity) || 1); u++) { const x = scan[p.id + '|' + u] || {}; out.push({ module_number: p.module_number, module_name: p.module_name, reference: p.reference, c_mm: p.comprimento_mm, l_mm: p.largura_mm, e_mm: p.espessura_mm, color_name: p.color_name, unit_idx: u, quantity: p.quantity, piece_code: x.piece_code || null, scanned_at: x.scanned_at || null }); } });
  return out.sort((a, b) => String(a.module_number || '~').localeCompare(String(b.module_number || '~'), undefined, { numeric: true }));
}
async function cxPickupReceipt(id, btn) {
  const o = cxState.scope && cxState.scope.orders.find((x) => x.id === id);
  if (!cxPodeRecibo(o)) return;
  if (typeof trkPdfNew !== 'function') return alert('PDF');
  const rot = btn ? btn.textContent : ''; if (btn) { btn.disabled = true; btn.textContent = '…'; }
  try {
    const linhas = await cxReciboLinhas(id);
    if (!linhas.length) throw new Error(odT('rc_none'));
    const falta = linhas.filter((l) => !l.scanned_at).length;
    if (falta) throw new Error(odT('rc_falta').replace('{n}', falta));
    const loc = (typeof currentLocale === 'function') ? currentLocale() : undefined;
    const dh = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(loc) + ' ' + d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
    const dim = (v) => (typeof trkDim === 'function' ? trkDim(v) : String(Math.round(Number(v) || 0)));
    const no = Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : '';
    const ctx = trkPdfNew(o, odT('rc_title') + (no ? ' — ' + odT('rc_order') + ' ' + no : ''), false, null);
    const tempos = linhas.map((l) => new Date(l.scanned_at).getTime()).filter((t) => !isNaN(t));
    trkPdfNote(ctx, odT('rc_sum').replace('{n}', linhas.length).replace('{de}', dh(Math.min.apply(null, tempos))).replace('{ate}', dh(Math.max.apply(null, tempos))));
    if (o.delivery_address) trkPdfNote(ctx, odT('addr') + ': ' + o.delivery_address);
    const grupos = []; const idx = {};
    linhas.forEach((l) => { const k = [l.module_number || '', l.module_name || ''].join('|'); if (!(k in idx)) { idx[k] = grupos.length; grupos.push({ num: l.module_number, nome: l.module_name, itens: [] }); } grupos[idx[k]].itens.push(l); });
    let seq = 0;
    grupos.forEach((g) => {
      trkPdfSection(ctx, [g.num, g.nome].filter(Boolean).join(' · ') || odT('rc_avulsas'));
      trkPdfTable(ctx, [
        { label: '#', w: 0.06 }, { label: odT('rc_piece'), w: 0.30 }, { label: odT('rc_dims'), w: 0.22 },
        { label: odT('rc_color'), w: 0.16 }, { label: odT('rc_code'), w: 0.10 }, { label: odT('rc_when'), w: 0.16 }
      ], g.itens.map((l) => [String(++seq), String(l.reference || '—') + (Number(l.quantity) > 1 ? ' (' + l.unit_idx + '/' + l.quantity + ')' : ''),
        dim(l.c_mm) + ' x ' + dim(l.l_mm) + ' x ' + dim(l.e_mm), l.color_name || '', l.piece_code || '', dh(l.scanned_at)]));
    });
    // quadro de assinatura (quem retirou)
    trkPdfEnsure(ctx, 46);
    const doc = ctx.doc; const M = 12; const y0 = ctx.y + 6; const meio = ctx.W / 2;
    doc.setFontSize(9.5); doc.setTextColor(40);
    doc.text(trkPdfTxt(odT('rc_decl').replace('{n}', linhas.length)), M, y0, { maxWidth: ctx.W - 2 * M });
    doc.setDrawColor(120); doc.setLineWidth(0.3);
    [[M, odT('rc_name')], [meio + 4, odT('rc_sign')]].forEach(([x, t]) => { doc.line(x, y0 + 22, x + meio - M - 8, y0 + 22); doc.setFontSize(8); doc.setTextColor(110); doc.text(trkPdfTxt(t), x, y0 + 26); });
    [[M, odT('rc_date')], [meio + 4, odT('rc_plate')]].forEach(([x, t]) => { doc.line(x, y0 + 38, x + meio - M - 8, y0 + 38); doc.setFontSize(8); doc.setTextColor(110); doc.text(trkPdfTxt(t), x, y0 + 42); });
    doc.setTextColor(0);
    trkPdfFooters(ctx);
    doc.save('pickup-receipt-' + (no || (typeof trkFileBase === 'function' ? trkFileBase(o) : 'order')) + '.pdf');
  } catch (e) { alert((e && e.message) || String(e)); }
  if (btn) { btn.disabled = false; btn.textContent = rot; }
}
// SITUAÇÃO DO PAGAMENTO (28/11, Matt: "tira invoice lá de cima e pagar Zelle, deixa isso nas Ações;
// status aguardando pagamento ou pago"). Selo só de leitura; os botões moram em Ações do quadro 2.
const PG_TXT = { pt: { wait: 'Aguardando pagamento', paid: 'Pago', half: 'Entrada paga (50%)', part: 'Parcial · falta {v}', rcpt: 'Comprovante enviado', link_new: 'Criar link de pagamento', link_ed: 'Editar link de pagamento' },
  en: { wait: 'Awaiting payment', paid: 'Paid', half: 'Deposit paid (50%)', part: 'Partial · {v} due', rcpt: 'Receipt sent', link_new: 'Create payment link', link_ed: 'Edit payment link' },
  es: { wait: 'Esperando pago', paid: 'Pagado', half: 'Anticipo pagado (50%)', part: 'Parcial · falta {v}', rcpt: 'Comprobante enviado', link_new: 'Crear link de pago', link_ed: 'Editar link de pago' } };
function pgT(k) { return (PG_TXT[cxLang()] || PG_TXT.en)[k] || PG_TXT.en[k] || k; }
function cxPagSelo(o) {
  if (o.paid_at || o.qbo_paid_at) return '<span class="cx-pg cx-pg-ok">' + cEsc(pgT('paid')) + '</span>';
  if (cxQbFalta(o) != null)
    return '<span class="cx-pg cx-pg-half">' + cEsc(pgT('part').replace('{v}', cMoney(cxQbFalta(o)))) + '</span>';
  if (o.pay_deposit_at) return '<span class="cx-pg cx-pg-half">' + cEsc(pgT('half')) + '</span>';
  return '<span class="cx-pg cx-pg-wait"' + (o.receipt_path ? ' title="' + cEsc(pgT('rcpt')) + '"' : '') + '>' + cEsc(pgT('wait')) + (o.receipt_path ? ' · ✓' : '') + '</span>';
}
// PAGAMENTO NA LINHA DA PASTA (03/12): pago e saldo da invoice + botão de pagar / registrar.
// 10/12 (pasta ADRIANA, invoice 859 com 3 pedidos: "coloquei 50% e agora mostra zerada").
// REGRA (Matt, 23/12, migration 428): "proibir do portal ter um controle paralelo ao QuickBooks, ele deve
// ser um espelho". Invoice ligada ao QuickBooks = vale SÓ o QuickBooks; ninguém registra pagamento aqui
// (o banco recusa). Substitui a regra de 10/12. qbo_balance é o saldo da INVOICE INTEIRA
// (igual em cada pedido dela): o pago é soma dos pedidos da invoice − saldo (uma vez),
// repartido pelo valor de cada pedido (antes tirava o saldo de cada pedido e dava $0).
function cxGrupoInvoice(o) {
  const s = cxState.scope || {};
  const todos = [].concat(s.live || s.orders || [], s.old || [], s.lostRows || []);
  const vistos = new Set(), grupo = [];
  todos.forEach((x) => { if (x && !x._proj && x.qbo_invoice_id === o.qbo_invoice_id && !x.qbo_balance_invoice_id && !vistos.has(x.id)) { vistos.add(x.id); grupo.push(x); } });
  if (!grupo.some((x) => x.id === o.id)) grupo.push(o);
  return grupo;
}
// 11/12: "parcial · falta $X" sai da MESMA conta do Pago (cxPagoDe). Antes cada selo comparava
// qbo_balance com o total — no 50/50 qbo_balance é só a entrada e o pedido sem nada pago aparecia parcial.
function cxQbFalta(o) {
  if (!o || !o.qbo_invoice_id || o.paid_at || o.qbo_paid_at || o._it == null) return null;
  const it = Number(o._it) || 0, pago = cxPagoDe(o);
  if (!(pago > 0.005) || pago >= it - 0.005) return null;
  return Math.round((it - pago) * 100) / 100;
}
function cxPagoDe(o) {
  const it = Number(o._it) || 0;
  // fora do QuickBooks (pedido antigo, invoice sem ligação): o que já estava gravado
  if (!o.qbo_invoice_id) return o.paid_at || o.qbo_paid_at ? it : Math.min(it, Math.max(0, Number(o.amount_paid) || 0));
  if (o.qbo_balance == null) return o.qbo_paid_at ? it : 0;
  if (o.qbo_invoice_id && o.qbo_balance != null) {
    if (o.qbo_balance_invoice_id) {
      // 11/12 (invoice 870, "Pago $1.864,47" sem nada pago): no 50/50 qbo_balance é só o que falta da
      // ENTRADA; o saldo em aberto da 2ª invoice fica em qbo_balance_due. Os dois valem pra invoice
      // inteira (iguais em cada pedido): falta = entrada + saldo, uma vez, repartido pelo valor.
      const s = cxState.scope || {};
      const todos = [].concat(s.live || s.orders || [], s.old || [], s.lostRows || []);
      const vistos = new Set(), g = [];
      todos.concat([o]).forEach((x) => { if (x && !x._proj && x.qbo_invoice_id === o.qbo_invoice_id && x.qbo_balance_invoice_id && !vistos.has(x.id)) { vistos.add(x.id); g.push(x); } });
      const tg = g.reduce((t, x) => t + (Number(x._it) || 0), 0);
      if (o.qbo_balance_due == null) return o.pay_deposit_at ? it / 2 : 0;   // saldo ainda não lido: só sabe da entrada
      const falta = (Number(o.qbo_balance) || 0) + (Number(o.qbo_balance_due) || 0);
      return tg > 0 ? Math.max(0, Math.min(it, (tg - falta) * it / tg)) : 0;
    }
    // total da invoice = o gravado do QuickBooks (invoice_total); sem ele, o valor SEM o tax estimado pelo
    // portal (10/12, invoice 868: tax estimado de 7% virava "Pago $463,27" com nada pago)
    const g = cxGrupoInvoice(o);
    const val = (x) => Number(x.invoice_total) || Number(x.price_net_total) || 0;
    const tg = g.reduce((t, x) => t + val(x), 0);
    const pagoQb = Math.max(0, tg - Number(o.qbo_balance));
    return tg > 0 ? Math.min(it, pagoQb * val(o) / tg) : 0;
  }
  return 0;
}
const FP_TXT = { pt: { paid: 'Pago', due: 'Saldo', all: 'Pago ✓', pay: 'Pagar', reg: 'Registrar pagamento', t: 'Registrar pagamento da invoice', tot: 'Total da invoice', sofar: 'Total já pago (some tudo que entrou)', save: 'Salvar', cancel: 'Cancelar', need: 'Rode a migration 375.' },
  en: { paid: 'Paid', due: 'Due', all: 'Paid ✓', pay: 'Pay', reg: 'Record payment', t: 'Record invoice payment', tot: 'Invoice total', sofar: 'Total paid so far (everything received)', save: 'Save', cancel: 'Cancel', need: 'Run migration 375.' },
  es: { paid: 'Pagado', due: 'Saldo', all: 'Pagado ✓', pay: 'Pagar', reg: 'Registrar pago', t: 'Registrar pago de la factura', tot: 'Total de la factura', sofar: 'Total ya pagado (todo lo recibido)', save: 'Guardar', cancel: 'Cancelar', need: 'Ejecute la migration 375.' } };
function fpT(k) { return (FP_TXT[cxLang()] || FP_TXT.en)[k] || k; }
function cxFolderPayHtml(k, ped) {
  const s = cxState.scope || {};
  if (!ped || !ped.length || cxSeller() || cxSemPasta(k)) return '';
  if (!ped.every((o) => o.invoice_number || o.qbo_invoice_id)) return '';
  const tot = Math.round(ped.reduce((t, o) => t + (Number(o._it) || 0), 0) * 100) / 100;
  const pago = Math.round(ped.reduce((t, o) => t + cxPagoDe(o), 0) * 100) / 100;
  const saldo = Math.max(0, Math.round((tot - pago) * 100) / 100);
  if (ped.every(cxInvTeste)) return '<div class="cx-fpw"><span class="cx-fpv" style="color:#888">' + cEsc({ pt: 'Teste', es: 'Prueba' }[cxLang()] || 'Test') + '</span></div>';
  const fe = ped.find(cxFaltaEscolher);
  if (fe) return '<div class="cx-fpw"><span class="cx-fpv" style="white-space:normal;max-width:150px">' + cEsc(pvT('first')) + '</span> <button type="button" class="cx-mini cx-mini-pay" data-cx="payopen" data-id="' + cEsc(fe.id) + '">' + cEsc(fpT('pay')) + '</button></div>';
  // 03/12 (Matt: "alinha, deixa tudo sempre alinhado"): grade fixa — Pago | Saldo | botão, iguais em todas as pastas
  let h = saldo <= 0.005
    ? '<span class="cx-fpv cx-fpall"><span class="cx-pg cx-pg-ok">' + cEsc(fpT('all')) + '</span></span>'
    : '<span class="cx-fpv">' + cEsc(fpT('paid')) + ' <b>' + cEsc(cMoney(pago)) + '</b></span><span class="cx-fpv cx-fpd">' + cEsc(fpT('due')) + ' <b>' + cEsc(cMoney(saldo)) + '</b></span>';
  const o0 = ped[0];
  if (saldo > 0.005) {
    // "Registrar pagamento" saiu (23/12, 428). Admin: só avisa quando a invoice não está ligada ao QuickBooks
    if (cxAdmin()) h += ped.every((o) => o.qbo_invoice_id) ? '' : ' <span class="hint" style="font-size:11px" title="' + cEsc({ pt: 'Esta invoice não está ligada ao QuickBooks: o pagamento não se atualiza sozinho', es: 'Esta factura no está vinculada a QuickBooks: el pago no se actualiza solo' }[cxLang()] || 'This invoice is not linked to QuickBooks: payments do not update by themselves') + '">⚠ ' + cEsc({ pt: 'fora do QuickBooks', es: 'fuera de QuickBooks' }[cxLang()] || 'not in QuickBooks') + '</span>';
    else if (cxPodePagar(o0)) h += ' <button type="button" class="cx-mini cx-mini-pay" data-cx="payopen" data-id="' + cEsc(o0.id) + '">' + cEsc(fpT('pay')) + '</button>';
    else { const lk = (ped.find((o) => o.payment_link) || {}).payment_link; if (lk) h += ' <button type="button" class="cx-mini cx-mini-pay" data-cx="paylink" data-id="' + cEsc((ped.find((o) => o.payment_link) || o0).id) + '">' + cEsc(fpT('pay')) + '</button>'; }
  }
  const prod = tot > 0 && pago >= tot * 0.5 - 0.005 ? cxFolderProdHtml(ped) : ''; // 03/12: prazo corre com 50% pago (entrada)
  return prod ? '<div class="cx-fpflex"><div class="cx-fpw">' + h + '</div>' + prod + '</div>' : '<div class="cx-fpw">' + h + '</div>';
}
// DIAS EM PRODUÇÃO + ENTREGA PREVISTA na linha da pasta (03/12, Matt: "depois que o pagamento for
// confirmado quero que a data de entrega prevista apareça (15 dias corridos depois) e maior só um
// número de dias em produção 1, 2, 3... sempre conta um dia depois da liberação"). Conta a partir da
// liberação de produção MAIS RECENTE da pasta (finance_released_at); dia da liberação = 0.
const CX_PRAZO_DIAS = 15;
function cxFolderProdHtml(ped) {
  // início do prazo por pedido: data em que chegou a 50% pago (379) / entrada paga / pago total
  const rels = (ped || []).map((o) => o.pay_half_at || o.pay_deposit_at || o.paid_at || o.qbo_paid_at) /* 03/12: conta do PAGAMENTO (entrada ou total), não da liberação */.filter(Boolean).map((d) => new Date(d)).filter((d) => !isNaN(d));
  if (!rels.length || rels.length < ped.length) return '';
  if (ped.every((o) => o.status === 'delivered' || o.delivered_at)) return '';
  const rel = new Date(Math.max.apply(null, rels.map((d) => d.getTime())));
  const d0 = new Date(rel.getFullYear(), rel.getMonth(), rel.getDate());
  const hoje = new Date(); const h0 = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const n = Math.max(0, Math.round((h0 - d0) / 86400000));
  const ent = new Date(d0.getTime()); ent.setDate(ent.getDate() + CX_PRAZO_DIAS);
  const L = cxLang();
  const tx = { pt: ['dias em produção', 'dia em produção', 'liberado hoje', 'Entrega prevista'], es: ['días en producción', 'día en producción', 'liberado hoy', 'Entrega prevista'] }[L] || ['days in production', 'day in production', 'released today', 'Expected delivery'];
  const atraso = h0 > ent;
  const dt = ent.toLocaleDateString(L === 'pt' ? 'pt-BR' : L === 'es' ? 'es' : 'en-US', { month: 'short', day: '2-digit' });
  return '<span class="cx-fprod" title="' + cEsc(cDate(rel)) + '">' + (n ? '<b>' + n + '</b><small>' + cEsc(n === 1 ? tx[1] : tx[0]) + '</small>' : '<small>' + cEsc(tx[2]) + '</small>') + '</span>'
    + '<span class="cx-fent' + (atraso ? ' is-late' : '') + '"><small>' + cEsc(tx[3]) + '</small><b>' + cEsc(dt) + '</b></span>';
}
// somatório de Pago / Saldo no rodapé (03/12, Matt: "somatório aqui") — só pedidos com invoice
function cxPayTotHtml(rows) {
  if (cxSeller()) return '';
  const com = (rows || []).filter((o) => !o._proj && (o.invoice_number || o.qbo_invoice_id) && !cxInvTeste(o));
  if (!com.length) return '';
  const tot = com.reduce((t, o) => t + (Number(o._it) || 0), 0);
  const pago = Math.round(com.reduce((t, o) => t + cxPagoDe(o), 0) * 100) / 100;
  const saldo = Math.max(0, Math.round((tot - pago) * 100) / 100);
  return '<div class="cx-fpw"><span class="cx-fpv">' + cEsc(fpT('paid')) + ' <b>' + cEsc(cMoney(pago)) + '</b></span><span class="cx-fpv cx-fpd">' + cEsc(fpT('due')) + ' <b>' + cEsc(cMoney(saldo)) + '</b></span></div>';
}
// 11/12: Matt prefere esperar — registrar no QuickBooks junto com o pagamento manual fica DESLIGADO.
// Ligar: true (a função qbo-invoice já tem a ação pay_to).
const CX_QB_PAY_TO = false;
function cxFolderPayReg(k) {
  return alert({ pt: 'O pagamento vem do QuickBooks. Lance lá, ou confirme o Zelle no Financeiro do celular.', es: 'El pago viene de QuickBooks. Regístrelo allí.' }[cxLang()] || 'Payments come from QuickBooks. Record it there.');
  const s = cxState.scope; if (!s || !cxAdmin()) return;
  const ped = cxFolderOrders(k).map((o) => s.orders.find((x) => x.id === o.id)).filter(Boolean);
  if (!ped.length) return;
  if (!s.paidOk) return alert(fpT('need'));
  const tot = Math.round(ped.reduce((t, o) => t + (Number(o._it) || 0), 0) * 100) / 100;
  const pago = Math.round(ped.reduce((t, o) => t + cxPagoDe(o), 0) * 100) / 100;
  document.getElementById('cx-fpreg')?.remove();
  const ov = document.createElement('div');
  ov.id = 'cx-fpreg';
  ov.style.cssText = 'position:fixed;inset:0;z-index:5000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center';
  ov.innerHTML = '<div style="background:#fff;border-radius:10px;padding:20px 22px;width:min(400px,92vw);box-shadow:0 10px 40px rgba(0,0,0,.25);font-size:14px;color:#222">'
    + '<h3 style="margin:0 0 4px;font-size:17px">' + cEsc(fpT('t')) + ' ' + cEsc([...new Set(ped.map((o) => o.invoice_number).filter(Boolean))].join(', ')) + '</h3>'
    + '<div style="display:flex;justify-content:space-between;margin:12px 0"><span>' + cEsc(fpT('tot')) + '</span><b>' + cEsc(cMoney(tot)) + '</b></div>'
    + '<label style="display:block;font-weight:600;margin-bottom:4px">' + cEsc(fpT('sofar')) + '</label>'
    + '<input id="cx-fp-v" type="text" inputmode="decimal" autocomplete="off" value="' + pago.toFixed(2) + '" style="width:100%;box-sizing:border-box;padding:8px;border:1px solid #ccc;border-radius:6px;text-align:right">'
    + '<div style="display:flex;justify-content:space-between;margin:10px 0 4px"><span>' + cEsc(fpT('due')) + '</span><b id="cx-fp-s"></b></div>'
    + (CX_QB_PAY_TO && ped.some((o) => o.qbo_invoice_id) ? '<label style="display:flex;gap:6px;align-items:center;font-size:13px;margin:6px 0 0"><input id="cx-fp-qb" type="checkbox" checked style="width:auto;margin:0"> ' + cEsc({ pt: 'Registrar também no QuickBooks', es: 'Registrar también en QuickBooks' }[cxLang()] || 'Also record it in QuickBooks') + '</label>' : '')
    + '<div id="cx-fp-err" style="color:#b3261e;font-size:12px;min-height:16px"></div>'
    + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">'
    + '<button type="button" id="cx-fp-c" class="cx-mini" style="color:#333;background:#fff;border:1px solid #ccc">' + cEsc(fpT('cancel')) + '</button>'
    + '<button type="button" id="cx-fp-ok" class="cx-mini" style="color:#fff;background:#2f6f4f;border-color:#2f6f4f">' + cEsc(fpT('save')) + '</button></div></div>';
  document.body.appendChild(ov);
  const $ = (id) => document.getElementById(id);
  const upd = () => { $('cx-fp-s').textContent = cMoney(Math.max(0, Math.round((tot - (Number(String($('cx-fp-v').value || '').replace(/[$\s,]/g, '')) || 0)) * 100) / 100)); };
  $('cx-fp-v').oninput = upd; upd(); setTimeout(() => $('cx-fp-v').select(), 30);
  $('cx-fp-c').onclick = () => ov.remove();
  // 04/12 (Matt: "dei salvar e não aconteceu nada"): Enter também salva; valor igual ao já pago avisa;
  // gravação conferida (linha devolvida) e "✓ Salvo" antes de fechar.
  $('cx-fp-v').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('cx-fp-ok').click(); } };
  const idsPed = ped.map((o) => o.id);
  $('cx-fp-ok').onclick = async () => {
    const txt = String($('cx-fp-v').value || '').replace(/[$\s,]/g, '');
    const v = Number(txt);
    if (txt === '' || !(v >= 0)) { $('cx-fp-err').textContent = { pt: 'Valor inválido.', es: 'Valor inválido.' }[cxLang()] || 'Invalid amount.'; return; }
    if (Math.abs(v - pago) < 0.005) { $('cx-fp-err').textContent = { pt: 'Esse já é o total pago. Digite o novo total (tudo que já entrou).', es: 'Ese ya es el total pagado. Escriba el nuevo total.' }[cxLang()] || 'That is already the paid total. Type the new total (everything received).'; return; }
    // pedidos atuais da tela (a Central pode ter recarregado enquanto a janela estava aberta)
    const sc = cxState.scope || s; idsPed.forEach((id, i) => { const x = sc.orders && sc.orders.find((y) => y.id === id); if (x) ped[i] = x; });
    const btn = $('cx-fp-ok'); btn.disabled = true;
    // reparte pelo total de cada pedido; o último leva o arredondamento; pedido quitado ganha paid_at
    let resto = Math.min(v, tot); const agora = new Date().toISOString();
    try {
      for (let i = 0; i < ped.length; i++) {
        const o = ped[i], it = Number(o._it) || 0;
        let a = i === ped.length - 1 ? resto : (tot > 0 ? Math.round(Math.min(v, tot) * it / tot * 100) / 100 : 0);
        a = Math.round(Math.min(a, it) * 100) / 100; resto -= a;
        const quitado = a >= it - 0.005;
        const patch = { amount_paid: a, paid_at: quitado ? (o.paid_at || agora) : null };
        const { data: up, error } = await supabaseClient.from('orders').update(patch).eq('id', o.id).select('id');
        if (error) throw error;
        if (!up || !up.length) throw new Error(({ pt: 'O banco não gravou o pedido ', es: 'La base no guardó el pedido ' }[cxLang()] || 'Not saved: order ') + (o.factory_number || o.id));
        Object.assign(o, patch);
      }
      btn.textContent = '✓ ' + ({ pt: 'Salvo', es: 'Guardado' }[cxLang()] || 'Saved');
      // 11/12 (Matt: "atualizar o QuickBooks quando eu lanço manual"): lança no QuickBooks só a
      // diferença até ficar igual ao portal (a função confere o que já está pago lá).
      if ($('cx-fp-qb') && $('cx-fp-qb').checked) {
        const L = cxLang();
        $('cx-fp-err').style.color = '#555';
        $('cx-fp-err').textContent = { pt: 'Registrando no QuickBooks…', es: 'Registrando en QuickBooks…' }[L] || 'Recording in QuickBooks…';
        let msg = '', ok = true;
        try {
          const { data: r, error: er } = await supabaseClient.functions.invoke('qbo-invoice', { body: { action: 'pay_to', order_ids: idsPed } });
          const em = er ? ((r && r.error) || er.message) : (r && r.error);
          if (em) { ok = false; msg = String(em); }
          else if (r && r.warning) { ok = false; msg = r.warning; }
          else if (r && r.nothing) msg = { pt: 'QuickBooks já estava igual.', es: 'QuickBooks ya estaba igual.' }[L] || 'QuickBooks was already up to date.';
          else msg = ({ pt: 'QuickBooks: lançado ', es: 'QuickBooks: registrado ' }[L] || 'QuickBooks: recorded ') + cMoney(Number(r && r.amount) || 0) + '.';
        } catch (eq) { ok = false; msg = (eq && eq.message) || String(eq); }
        if (!ok) {
          $('cx-fp-err').style.color = '#b3261e';
          $('cx-fp-err').textContent = ({ pt: 'Salvo no portal, mas NÃO no QuickBooks: ', es: 'Guardado en el portal, pero NO en QuickBooks: ' }[L] || 'Saved in the portal, but NOT in QuickBooks: ') + msg;
          btn.disabled = false; btn.textContent = fpT('save');
          $('cx-fp-c').textContent = { pt: 'Fechar', es: 'Cerrar' }[L] || 'Close';
          $('cx-fp-c').onclick = () => { ov.remove(); mpRender(); };
          return;
        }
        $('cx-fp-err').style.color = '#2f6f4f'; $('cx-fp-err').textContent = '✓ ' + msg;
        setTimeout(() => { ov.remove(); mpRender(); }, 1600);
        return;
      }
      setTimeout(() => { ov.remove(); mpRender(); }, 700);
    } catch (e) { $('cx-fp-err').textContent = (e && e.message) || String(e); btn.disabled = false; }
  };
}
function cxOrdOpen() { return cxState.ordOpen || (cxState.ordOpen = new Set()); }
// linha da aba Orders: só o que decide (etapa, invoice, total, pagamento)
function cxOrdRowHtml(o, lin, num, icoN, preco, envia) {
  const s = cxState.scope || {};
  const dentro = !!lin.dentro; const aberto = cxOrdOpen().has(o.id);
  const quemL = cxUserName(o.client_user_id, [o]);   // 21/11 (Matt: "preciso enxergar qual é o vendedor"); 22/11: nome da empresa
  const quemLMail = cxUserMail(o.client_user_id, [o]) || quemL;
  const id = cEsc(o.id);
  const mini = (cx, rot, extra, tip) => '<button type="button" class="cx-mini' + (extra || '') + '" data-cx="' + cx + '" data-id="' + id + '"' + (tip ? ' title="' + cEsc(tip) + '"' : '') + '>' + cEsc(rot) + '</button>';
  const temInv = s.invOk && !o._proj && o.status !== 'submitted' && !cxSeller();   // invoice = valores de fábrica: vendedor não abre
  const libera = !cxAdmin() ? '' : (o._s === 'pay' ? ' ' + mini('relprod', cT('rel_prod'), ' cx-mini-go') : o._s === 'prod' ? ' ' + mini('relpick', cT('rel_pick'), cxProdInfo(o).embalado ? ' cx-mini-go' : '') : o._s === 'ready' && o.status !== 'delivered' ? ' ' + mini('reldone', cT('rel_done'), ' cx-mini-go') : '');   // 21/11: marrom só quando já está tudo embalado; antes disso fica discreto
  const inv = !temInv ? '—' : (o.invoice_number ? '<span class="cx-invtx">' + cEsc(o.invoice_number) + '</span>' : '<span class="cx-invtx cx-invtx0">—</span>') + (o.qbo_invoice_id ? '<small class="cx-est" title="QuickBooks">QB</small>' : '');
  const pago = !!(o.paid_at || o.qbo_paid_at);
  const parcial = !pago && cxQbFalta(o) != null;
  // 02/12 (Matt: "coloca esse botão de novo ali"): botão Pay de volta na linha, ao lado do selo
  const payBtn = (!temInv || pago) ? '' : cxPodePagar(o) ? ' ' + mini('payopen', pyT('btn'), ' cx-mini-pay') : o.payment_link ? ' ' + mini('paylink', ivT('pay'), ' cx-mini-pay') : '';
  // 03/12 (Matt: "o pagamento deve ficar na pasta, na linha da invoice"): pedido em pasta não mostra pagamento
  const pag = !temInv ? '—' : (!cxSemPasta(cxFolderKey(o)) ? '' : cxPagSelo(o) + payBtn);
  const pagAntigo = !temInv ? '—'
    : pago ? '<span class="cx-paid">' + cEsc(odT('paid')) + '</span>'
      : (cxPodePagar(o) ? mini('payopen', pyT('btn') + (o.pay_method ? ' · ' + pyT(o.pay_method).split(' (')[0] : '') + (o.pay_plan === 'split' ? (o.pay_deposit_at ? ' · 50% ✓' : ' · 50/50') : ''), ' cx-mini-pay') : o.payment_link ? mini('paylink', ivT('pay'), ' cx-mini-pay') : '')
        + (parcial ? '<span class="cx-paid cx-paid-p">' + cEsc(qbT('partial', { v: cMoney(o.qbo_balance) })) + '</span>' : '')
        + (o.receipt_path ? mini('rcptview', ivT('rcpt_ok'), ' cx-mini-ok', odT('rcpt_sent')) : (!cxAdmin() && !cxSeller() ? mini('rcpt', ivT('rcpt')) : ''))
        + (!o.payment_link && !o.receipt_path && cxAdmin() && !cxPodePagar(o) ? '<small class="cx-est">' + cEsc(odT('no_link')) + '</small>' : '');
  const linha = '<tr class="' + (dentro ? 'cx-in' + (lin.ultimo ? ' cx-in-last' : '') : '') + (aberto ? ' cx-ord-on' : '') + '" data-cx="openorder" data-id="' + id + '">'
    // 17/12 (Matt: "coloca o botãozinho de descer na esquerda também... mas deixa o da direita lá"): ▾ dos dois lados
    + '<td class="cx-num' + (o._proj ? ' cx-num-p' : '') + '"><span class="cx-nwrap"><button type="button" class="cx-more cx-more-l' + (aberto ? ' is-on' : '') + '" data-cx="ordmore" data-id="' + id + '" title="' + cEsc(odT(aberto ? 'less' : 'more')) + '" aria-label="' + cEsc(odT('more')) + '">' + (aberto ? '▴' : '▾') + '</button>' + icoN + '<span>' + num + '</span></span></td>'
    + '<td class="cx-store' + (cxAdmin() ? ' cx-storecell" data-cx="pickstore" data-id="' + id : '') + '" title="' + cEsc(cxStoreName(o) + (cxAdmin() ? ' — ' + cT('mv_change') : '')) + '"><b>' + cEsc(cxStoreName(o)) + '</b>' + (cxAdmin() ? ' <span class="cx-swap">⇄</span>' : '') + '</td>'
    + '<td class="cx-quem" title="' + cEsc(quemLMail || '') + '">' + cEsc(String(quemL || '—').split('@')[0]) + '</td>'
    + '<td class="cx-item" title="' + cEsc([o.po_name, o.client_name, o.room_name, o.delivery_address].filter(Boolean).join(' · ')) + '">' + (o._folder && !dentro ? '<span class="cx-fold" data-cx="folderq" data-v="' + cEsc(o._folder) + '">📁 ' + cEsc(o._folder) + '</span> ' : '') + cEsc(o.po_name || '—') + (o._proj ? ' <span class="cx-tagp">' + cEsc(cT('tag_proj')) + '</span>' : '') + (o.client_name && o.client_name !== o._folder ? ' <span class="hint">· ' + cEsc(o.client_name) + '</span>' : '') + '</td>'
    + '<td>' + cxOrigemHtml(o) + '</td>'
    // 22/11 (Matt: "acho bagunçado esses desalinhamentos, vamos separar duas colunas com status e
    // botão da próxima etapa"): status numa coluna, botão (Release production / pickup, Send to factory) na outra.
    + '<td class="cx-stcell">' + cxStatusHtml(o) + '</td><td class="cx-next">' + (envia || '') + libera + cxGerInvBtnDoPedido(o) + '</td>'
    + '<td>' + inv + '</td>'
    + (preco ? '<td class="cx-r">' + (cxAdmin() && !o._proj ? '<span style="position:relative;display:inline-block;width:0;height:0"><button type="button" class="cx-mini" data-cx="ordval" data-id="' + cEsc(o.id) + '" title="' + cEsc({ pt: 'Ajustar valores (administrador)', es: 'Ajustar valores (administrador)' }[cxLang()] || 'Adjust values (admin)') + '" style="color:#777;background:#fff;border:0;padding:0 2px;position:absolute;right:2px;top:50%;transform:translateY(-50%)">✎</button></span>' : '') + (cxBase(o) == null ? '—' : cEsc(cMoney(cxBase(o))) + cxDescNotaHtml([o])) + '</td><td class="cx-r">' + cxTaxCell(o) + '</td><td class="cx-r"><b>' + (o._proj || o._it == null ? '—' : cEsc(cMoney(o._it))) + '</b>' + cxNotaEscolher([o]) + '</td>' : cxSeller() ? '<td class="cx-r"><b>' + (o._v != null ? cEsc(cMoney(o._v)) : '—') + '</b></td>' : '')
    + '<td>' + pag + '</td><td>' + cxQuando(o._t) + '</td>'
    + '<td class="cx-r"><button type="button" class="cx-more' + (aberto ? ' is-on' : '') + '" data-cx="ordmore" data-id="' + id + '" title="' + cEsc(odT(aberto ? 'less' : 'more')) + '" aria-label="' + cEsc(odT('more')) + '">' + (aberto ? '▴' : '▾') + '</button></td></tr>';
  if (!aberto) return linha;
  const quem = [cxUserName(o.client_user_id, [o]), cxUserMail(o.client_user_id, [o])].filter(Boolean).join(' · ');
  const kv = (k, v) => (v == null || v === '' ? '' : '<div class="cx-okv"><span>' + cEsc(k) + '</span><b>' + v + '</b></div>');
  const info = kv(odT('seller'), cEsc(quem || '—')) + kv(odT('client'), cEsc(o.client_name || '')) + kv(odT('room'), cEsc(o.room_name || '')) + kv(odT('addr'), cEsc(o.delivery_address || ''))
    + (o._folder ? kv('📁', cEsc(o._folder)) : '')
    + (cxAdmin() && cxLoteDe(o) ? kv(odT('lote'), cEsc(cxLoteDe(o))) : '');
  const val = !preco || o._proj ? '' : kv(cT('list'), cEsc(cMoney(o._l))) + kv(cT('disc'), o._d != null ? o._d + '%' : '—') + kv(cT('net'), o._n != null ? cEsc(cMoney(o._n)) : '—')
    + kv(ivT('tax'), o._ex ? cEsc(ivT('exempt')) : o._tx != null ? cEsc(cMoney(o._tx)) : '—') + kv(ivT('inv_total'), o._it != null ? cEsc(cMoney(o._it)) : '—');
  // 28/11: pedido aberto = cartão de etapas (galeria | projeto | pedido | entrega)
  return linha + '<tr class="cx-ordexp' + (dentro ? ' cx-in' : '') + '"><td colspan="20">' + cxCartaoEtapas(o) + '</td></tr>';
}
function cxFlatTable(rows, principal) {
  const s = cxState.scope; const f = cxState.net;
  const st = cxState.netSort || (cxState.netSort = { col: 'upd', dir: -1 });
  const preco = !cxSeller();
  const soProj = cxSoProj();
  // ABA ORDERS ENXUTA (21/11, Matt: "prioridade status, invoice, valor final,
  // link de pagamento... um botão e abrir mais informações"): na aba Orders a
  // linha fica com Nº · Loja · Projeto/PO · Etapa · Invoice · Total · Pagamento ·
  // Data · ▾. O resto (vendedor, tabela/desconto/líquido/tax, endereço e as
  // ferramentas de link/comprovante/QuickBooks) abre embaixo no ▾.
  const enx = principal && !soProj;
  if (principal) {
    const val = { num: cxNumVal, loja: (o) => cxStoreName(o).toLowerCase(), quem: (o) => cxUserName(o.client_user_id, [o]).toLowerCase(), nome: (o) => String(o.po_name || '').toLowerCase(),
      cliente: (o) => String(o.client_name || '').toLowerCase(), l: (o) => o._l || 0, net: (o) => (o._n == null ? -1 : o._n), v: (o) => (o._v == null ? -1 : o._v), it: (o) => (o._it == null ? -1 : o._it), etapa: (o) => CX_NET_STAGES.indexOf(o._s), origem: (o) => cxOrigem(o), upd: (o) => String(o._t || '') }[st.col] || ((o) => String(o._t || ''));
    rows = rows.slice().sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * st.dir || String(b._t || '').localeCompare(String(a._t || '')); });
  }
  const comFiltro = { quem: !!f.user, etapa: !!f.etapa && f.etapa !== '_orders' && f.etapa !== 'build', upd: !!f.periodo, origem: !!f.origem };
  const th = (col, rot, r, menu) => !principal ? '<th' + (r ? ' class="cx-r"' : '') + '>' + cEsc(rot) + '</th>'
    : '<th class="mp-th-sort' + (st.col === col ? ' is-sorted' : '') + (r ? ' cx-r' : '') + (comFiltro[col] ? ' cx-th-on' : '') + '" data-cx="' + (menu ? 'hmenu' : 'gsort') + '" data-col="' + col + '">'
      + (comFiltro[col] ? '<i class="cx-th-dot"></i>' : '') + cEsc(rot) + ' ' + (st.col === col ? (st.dir < 0 ? '↓' : '↑') : (menu ? '▾' : '↕')) + '</th>';
  const max = principal ? 400 : 200;
  // ABRIR/FECHAR TODAS AS PASTAS (03/12, Matt: "botão pequeno na esquerda superior")
  const fksAll = principal ? Array.from(new Set(rows.map(cxFolderKey).filter(Boolean))) : [];
  // 03/12 (Matt: "abre sempre com as pastas fechadas"): pasta que aparece pela 1ª vez nesta tela nasce fechada
  { const vistas = cxState.foldSeen || (cxState.foldSeen = new Set()); fksAll.forEach((k) => { if (!vistas.has(k)) { vistas.add(k); cxFolderClosed().add(k); } }); }
  const todasFech = fksAll.length && fksAll.every((k) => cxFolderClosed().has(k));
  const fbAll = !fksAll.length ? '' : '<button type="button" class="cx-fall" data-cx="ftoggleall" title="' + cEsc(cxLang() === 'pt' ? (todasFech ? 'Abrir todas as pastas' : 'Fechar todas as pastas') : cxLang() === 'es' ? (todasFech ? 'Abrir todas las carpetas' : 'Cerrar todas las carpetas') : (todasFech ? 'Expand all folders' : 'Collapse all folders')) + '">' + (todasFech ? '▸' : '▾') + '</button>';
  const thNum = th('num', cT('c_no')).replace(/^<th[^>]*>/, (m) => m + fbAll);
  return '<div class="cx-inner"><table class="mp-table cx-table' + (principal ? ' cx-main' : '') + '"><thead><tr>'
    + (enx
      ? thNum + th('loja', cT('c_store')) + th('quem', cT('col_seller'), 0, 1) + th('nome', cT('c_item')) + th('origem', cT('c_origin'), 0, 1) + th('etapa', cT('c_stage'), 0, 1) + '<th>' + cEsc(odT('next')) + '</th>'
        + '<th>' + cEsc(ivT('inv')) + '</th>' + (preco ? cxBaseTh() + '<th class="cx-r">' + cEsc(ivT('tax')) + '</th>' + th('it', ivT('inv_total'), 1) : cxSeller() ? th('v', cT('sale'), 1) : '') + '<th>' + cEsc(odT('pay_col')) + '</th>' + th('upd', cT('c_date'), 0, 1) + '<th></th></tr></thead><tbody>'
      : thNum + th('loja', cT('c_store')) + th('quem', cT('col_seller'), 0, 1) + th('nome', cT('c_item'))
        + (preco ? cxPrecoThs(th, soProj) : cxSeller() ? th('v', cT('sale'), 1) : '')
        + th('etapa', cT('c_stage'), 0, 1) + '<th>' + cEsc(odT('next')) + '</th>' + th('upd', cT('c_date'), 0, 1) + '<th></th></tr></thead><tbody>')
    + (() => {
      // sequência da tela: linha da pasta + os itens dela (na ordem escolhida);
      // quem não tem pasta fica como sempre. Só na lista principal.
      const seq = []; const visto = new Set();
      rows.forEach((o) => {
        const k = principal ? cxFolderKey(o) : '';
        if (!k) { seq.push({ o }); return; }
        if (visto.has(k)) return;
        visto.add(k);
        const itens = rows.filter((x) => cxFolderKey(x) === k);
        seq.push({ pasta: k, itens });
        if (!cxFolderClosed().has(k)) itens.forEach((x, i) => seq.push({ o: x, dentro: true, ultimo: i === itens.length - 1 }));
      });
      return seq;
    })().slice(0, max).map((lin) => {
      if (lin.pasta) return cxFolderRowHtml(lin.pasta, lin.itens, soProj, preco, enx);
      const o = lin.o; const dentro = !!lin.dentro;
      const quem = cxUserName(o.client_user_id, [o]);
      const quemMail = cxUserMail(o.client_user_id, [o]) || quem;
      // botão DENTRO da célula de etapa (21/11: "na própria barra de status"; a última coluna some em tela estreita)
      // 28/11 (Matt: "tira send to factory da linha de cima e deixa o de baixo"): o envio fica só no cartão de etapas
      const envia = false && o._proj && (cxAdmin() || (o.client_user_id === cxMe() && !cxSeller()))
        ? ' <button type="button" class="cx-sendfab" data-cx="sendfab" data-id="' + cEsc(o.id) + '">' + cEsc(sfT('btn')) + '</button>' : '';
      const acao = (!soProj && !o._proj ? cxInvBtns(o) : '') + (!cxAdmin() ? '' : (o._s === 'pay' ? '<button type="button" class="secondary" data-cx="relprod" data-id="' + cEsc(o.id) + '">' + cEsc(cT('rel_prod')) + '</button>'
        : o._s === 'prod' ? '<button type="button" class="secondary" data-cx="relpick" data-id="' + cEsc(o.id) + '">' + cEsc(cT('rel_pick')) + '</button>'
          : o._s === 'ready' && o.status !== 'delivered' ? '<button type="button" class="secondary" data-cx="reldone" data-id="' + cEsc(o.id) + '">' + cEsc(cT('rel_done')) + '</button>' : ''));
      const num = o._proj ? (cxPnum(o.project_number) || '—')
        : ((Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : '—') + (o.project_number ? ' <span class="cx-pref">' + cxPnum(o.project_number) + '</span>' : ''));
      const ehFab = !o._proj && Number(o.factory_number) > 0;
      const icoN = (typeof MP_ICO !== 'undefined') ? '<span class="cx-nico' + (ehFab ? ' cx-nico-f' : '') + '" title="' + (ehFab ? 'Factory order' : 'Project') + '">' + (ehFab ? MP_ICO.factory : MP_ICO.layers) + '</span>' : '';
      const ck = ''; // 21/11: sem caixinha de seleção — invoice de vários = botão na linha da PASTA
      if (enx) return cxOrdRowHtml(o, lin, num, icoN, preco, envia);
      // 21/12 (Matt: "não tenho a setinha pra baixo"): PEDIDO fora da aba Factory Orders (Entregues) também abre no ▾
      const pedAberto = !o._proj && cxOrdOpen().has(o.id);
      const setaPed = (cls) => '<button type="button" class="cx-more' + cls + (pedAberto ? ' is-on' : '') + '" data-cx="ordmore" data-id="' + cEsc(o.id) + '" title="' + cEsc(odT(pedAberto ? 'less' : 'more')) + '" aria-label="' + cEsc(odT('more')) + '">' + (pedAberto ? '▴' : '▾') + '</button>';
      return '<tr' + (dentro ? ' class="cx-in' + (lin.ultimo ? ' cx-in-last' : '') + '"' : '') + ' data-cx="openorder" data-id="' + cEsc(o.id) + '">' + ck + '<td class="cx-num' + (o._proj ? ' cx-num-p' : '') + '"><span class="cx-nwrap">'
        // 17/12: ▾ também na esquerda (sem data-cx: o clique sobe pra linha, que abre/fecha)
        + (o._proj ? '<button type="button" class="cx-more cx-more-l' + (cxProjOpen().has(o._pid) ? ' is-on' : '') + '" title="' + cEsc(odT(cxProjOpen().has(o._pid) ? 'less' : 'more')) + '" aria-label="' + cEsc(odT('more')) + '">' + (cxProjOpen().has(o._pid) ? '▴' : '▾') + '</button>' : setaPed(' cx-more-l'))
        + icoN + '<span>' + num + '</span></span></td>'
        + '<td class="cx-store' + (cxAdmin() ? ' cx-storecell" data-cx="pickstore" data-id="' + cEsc(o.id) : '') + '" title="' + cEsc(cxStoreName(o) + (cxAdmin() ? ' — ' + cT('mv_change') : '')) + '"><b>' + cEsc(cxStoreName(o)) + '</b>' + (cxAdmin() ? ' <span class="cx-swap">⇄</span>' : '') + '</td>'
        + '<td class="cx-quem" title="' + cEsc(quemMail || '') + '">' + cEsc(String(quem || '—').split('@')[0]) + '</td>'
        + '<td class="cx-item" title="' + cEsc([o.po_name, o.client_name, o.room_name, o.delivery_address].filter(Boolean).join(' · ')) + '">' + (o._folder && !dentro ? '<span class="cx-fold" data-cx="folderq" data-v="' + cEsc(o._folder) + '" title="' + cEsc(ivT('folder_tip')) + '">📁 ' + cEsc(o._folder) + '</span> ' : '') + cEsc(o.po_name || '—') + (o._proj ? ' <span class="cx-tagp">' + cEsc(cT('tag_proj')) + '</span>' : '') + (o.client_name && o.client_name !== o._folder ? ' <span class="hint">· ' + cEsc(o.client_name) + '</span>' : '') + '</td>'
        + (!preco ? (cxSeller() ? '<td class="cx-r"><b>' + (o._v != null ? cEsc(cMoney(o._v)) : '—') + '</b></td>' : '') : soProj
          ? '<td class="cx-r">' + (o._n != null ? (o._d ? '<small class="cx-est" title="' + cEsc(cT('list') + ' ' + cMoney(o._l)) + '">−' + o._d + '%</small> ' : '') + cEsc(cMoney(o._n)) : '—') + '</td><td class="cx-r"><b>' + (o._v != null ? cEsc(cMoney(o._v)) : '—') + '</b></td>'
          : '<td class="cx-r">' + (o._proj ? (o._l ? '<span class="cx-est" title="' + cEsc(cT('est_tip')) + '">' + cEsc(cMoney(o._l)) + ' <small>' + cEsc(cT('est')) + '</small></span>' : '—') : cEsc(cMoney(o._l))) + '</td>'
          + '<td class="cx-r">' + (o._d != null && !o._proj ? o._d + '%' : '—') + '</td><td class="cx-r">' + (o._n != null && !o._proj ? cEsc(cMoney(o._n)) : '—') + '</td>'
          + '<td class="cx-r">' + (o._proj ? '—' : o._ex ? '<small class="cx-est">' + cEsc(ivT('exempt')) + '</small>' : o._tx != null ? cEsc(cMoney(o._tx)) : '—') + '</td>'
          + '<td class="cx-r"><b>' + (o._proj || o._it == null ? '—' : cEsc(cMoney(o._it))) + '</b>' + (o.invoice_number ? ' <small class="cx-est">' + cEsc(o.invoice_number) + '</small>' : '') + '</td>')
        + '<td class="cx-stcell">' + (o._proj ? ((window.LegnoPropostaCliente && LegnoPropostaCliente.statusHtml && LegnoPropostaCliente.statusHtml(o._pid)) || '<span class="mp-chip st-dev">' + cEsc(cT('s_' + o._s)) + '</span>') : cxStatusHtml(o)) + '</td><td class="cx-next">' + envia + '</td><td>' + cxQuando(o._t) + '</td><td class="cx-r">' + acao
          // ▾ no fim da linha do PROJETO (22/11, Matt: "uma seta lá no final da linha pra baixo... assim como
          // no orders, aí a pessoa intuitivamente vai sempre buscar mais lá"). Sem data-cx próprio: o clique
          // sobe pra linha (openorder), que já abre/fecha o cartão do projeto.
          + (o._proj ? '<button type="button" class="cx-more' + (cxProjOpen().has(o._pid) ? ' is-on' : '') + '" title="' + cEsc(odT(cxProjOpen().has(o._pid) ? 'less' : 'more')) + '" aria-label="' + cEsc(odT('more')) + '">' + (cxProjOpen().has(o._pid) ? '▴' : '▾') + '</button>' : setaPed(''))
          + '</td></tr>'
        // 28/11: projeto aberto = cartão de etapas (antes: cartão do projeto + botão Perdido embaixo)
        + (o._proj && cxProjOpen().has(o._pid) ? '<tr class="cx-projexp"><td colspan="20">' + cxCartaoEtapas(o) + '</td></tr>' : '')
        + (pedAberto ? '<tr class="cx-ordexp' + (dentro ? ' cx-in' : '') + '"><td colspan="20">' + cxCartaoEtapas(o) + '</td></tr>' : '');
    }).join('') + (rows.length ? '' : '<tr class="cx-vazio"><td colspan="20">' + cEsc(cT('net_none')) + '</td></tr>') + '</tbody>' + (!preco && cxSeller() && rows.length ? '<tfoot><tr class="cx-tot"><td colspan="' + (enx ? 8 : 4) + '">' + cEsc(cT('sum', { n: rows.length })) + '</td>' + '<td class="cx-r">' + cEsc(cMoney(rows.reduce((t, o) => t + (Number(o._v) || 0), 0))) + '</td>' + '<td colspan="' + (enx ? 2 : 3) + '"></td><td></td></tr></tfoot>' : '') + (preco && rows.length ? (enx ? '<tfoot><tr class="cx-tot"><td colspan="8">' + cEsc(cT('sum', { n: rows.length })) + '</td><td class="cx-r">' + cEsc(cMoney(cxBaseSum(rows))) + '</td><td class="cx-r">' + cEsc(cMoney(rows.reduce((t, o) => t + (Number(o._tx) || 0), 0))) + '</td><td class="cx-r">' + cEsc(cMoney(rows.reduce((t, o) => t + (Number(o._it) || 0), 0))) + '</td><td colspan="2" class="cx-fpay">' + cxPayTotHtml(rows) + '</td><td></td></tr></tfoot>' : cxTotalRow(rows, 4, 4, soProj)) : '') + '</table></div>' + (rows.length > max ? '<p class="hint">+' + (rows.length - max) + '…</p>' : '');
}

// LISTA DA ÁRVORE NO FORMATO DE PASTAS (20/11, Matt: "quando clico aqui o
// layout muda e não quero isso... deixa no formato antigo porque os filtros
// das colunas estão funcionando e as pastas são mais visuais"). Mesma cara da
// lista de pastas da Central: uma linha por pasta/projeto/pedido solto, de
// cada usuário, colunas que ordenam, e abre pra ver os itens (cxFlatTable).
function cxGroups(rows) {
  const map = new Map();
  rows.forEach((o) => {
    const k = (o._proj ? 'b' : 'o') + '|' + o.client_user_id + '|' + (o._folder ? 'f:' + o._folder : 'i:' + o.id);
    if (!map.has(k)) map.set(k, { key: k, proj: !!o._proj, folder: o._folder || '', itens: [] });
    map.get(k).itens.push(o);
  });
  const ORD = ['build', 'wait', 'pay', 'prod', 'ready', 'done'];
  return Array.from(map.values()).map((g) => {
    const a = g.itens[0];
    const cli = {}; g.itens.forEach((o) => { const n = String(o.client_name || '').trim(); if (n) cli[n] = (cli[n] || 0) + 1; });
    g.titulo = g.folder || a._pname || a.po_name || a.client_name || '—';
    g.cliente = Object.keys(cli).sort((x, y) => cli[y] - cli[x])[0] || '';
    g.loja = cxStoreName(a); g.quem = cxUserName(a.client_user_id, g.itens);
    g.n = g.itens.length;
    g.l = g.itens.reduce((t, o) => t + (o._l || 0), 0);
    g.pn = g.itens.reduce((t, o) => t + (o._n != null ? o._n : (o._l || 0)), 0); g.v = g.itens.reduce((t, o) => t + (o._v || 0), 0);
    const comN = g.itens.filter((o) => o._n != null);
    g.net = !g.proj && comN.length === g.itens.length ? comN.reduce((t, o) => t + o._n, 0) : null;
    g.d = g.net != null && g.l > 0 ? Math.round((1 - g.net / g.l) * 1000) / 10 : (g.net != null ? 0 : null);
    g.etapa = g.itens.map((o) => o._s).sort((x, y) => ORD.indexOf(x) - ORD.indexOf(y))[0]; // a menos adiantada
    g.aprov = g.itens.filter((o) => !o._proj && o._s !== 'wait').length;
    g.status = g.proj ? 'dev' : (g.aprov > 0 ? 'approved' : 'proposal');
    g.upd = g.itens.reduce((m, o) => (o._t && (!m || o._t > m) ? o._t : m), null);
    return g;
  });
}
function cxGroupTable(rows) {
  const s = cxState.scope;
  if (!rows.length && (s.err || !(s.orders || []).length)) return '<p class="hint">' + cEsc(s.err || cT('net_none')) + '</p>';
  const st = cxState.netSort || (cxState.netSort = { col: 'upd', dir: -1 });
  const val = { nome: (g) => g.titulo.toLowerCase(), cliente: (g) => g.cliente.toLowerCase(), loja: (g) => g.loja.toLowerCase(), quem: (g) => String(g.quem || '').toLowerCase(), n: (g) => g.n, status: (g) => g.status, etapa: (g) => CX_NET_STAGES.indexOf(g.etapa), l: (g) => g.l, net: (g) => (cxSoProj() ? g.pn : (g.net == null ? -1 : g.net)), v: (g) => g.v || 0, upd: (g) => String(g.upd || '') }[st.col];
  const grupos = cxGroups(rows).filter((g) => !cxState.net.gstatus || g.status === cxState.net.gstatus).sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * st.dir || String(b.upd || '').localeCompare(String(a.upd || '')); });
  const comFiltro = { quem: !!cxState.net.user, status: !!cxState.net.gstatus, etapa: !!cxState.net.etapa && cxState.net.etapa !== '_orders', upd: !!cxState.net.periodo };
  const th = (col, rot, r) => '<th class="mp-th-sort' + (st.col === col ? ' is-sorted' : '') + (r ? ' cx-r' : '') + (comFiltro[col] ? ' cx-th-on' : '') + '" data-cx="' + (col in comFiltro ? 'hmenu' : 'gsort') + '" data-col="' + col + '">' + (comFiltro[col] ? '<i class="cx-th-dot"></i>' : '') + cEsc(rot) + ' ' + (st.col === col ? (st.dir < 0 ? '↓' : '↑') : '↕') + '</th>';
  const T = (k, alt) => { try { const v = (typeof mpT === 'function') ? mpT(k) : ''; return v && v !== 'mp.' + k ? v : alt; } catch (e) { return alt; } };
  const ICO = (typeof MP_ICO !== 'undefined') ? MP_ICO : { chev: '›', folder: '', layers: '', factory: '' };
  const aberto = cxState.netOpen || (cxState.netOpen = new Set());
  const preco = !cxSeller();
  const soProj = cxSoProj();
  const nCols = preco ? (soProj ? 10 : 11) : 8;
  const max = 300;
  return '<div class="mp-table-wrap cx-wrap"><table class="mp-table cx-table cx-gtable"><thead><tr>'
    + th('nome', T('col_project', 'Project')) + th('cliente', T('col_client', 'Client')) + th('loja', cT('c_store')) + th('quem', cT('col_seller')) + th('n', T('col_count', 'Projects'))
    + th('status', T('col_status', 'Status')) + th('etapa', T('col_prod', cT('c_stage')))
    + (preco ? cxPrecoThs(th, soProj) : '') + th('upd', T('col_updated', cT('c_date')))
    + '</tr></thead><tbody>'
    + grupos.slice(0, max).map((g) => {
      const ab = aberto.has(g.key);
      const stRot = T('st_' + g.status, g.status) + (g.status === 'approved' && g.aprov < g.n ? ' ' + g.aprov + '/' + g.n : '');
      return '<tr class="mp-row cx-grow' + (ab ? ' is-open' : '') + '" data-cx="grow" data-k="' + cEsc(g.key) + '">'
        + '<td class="mp-c-name"><span class="mp-chev">' + (ICO.chev || '›') + '</span><span class="mp-fold' + (g.proj ? '' : ' cu-ico-orders') + '">' + (g.proj ? (g.folder ? ICO.folder : ICO.layers) : ICO.factory) + '</span>'
        + '<strong>' + cEsc(g.titulo) + '</strong> <span class="cu-kind">' + cEsc(typeof I18n !== 'undefined' ? I18n.t(g.proj ? 'cu.kind_project' : 'cu.kind_orders') : '') + '</span></td>'
        + '<td>' + (g.cliente ? cEsc(g.cliente) : '—') + '</td>'
        + '<td class="cx-loja2"><b>' + cEsc(g.loja) + '</b></td><td class="cx-loja2 cx-quem">' + (g.quem ? cEsc(g.quem) : '—') + '</td>'
        + '<td class="mp-c-n"><strong>' + g.n + '</strong></td>'
        + '<td><span class="mp-chip st-' + g.status + '">' + cEsc(stRot) + '</span></td>'
        + '<td><span class="cx-stage"><i style="background:' + CX_COLORS[g.etapa] + '"></i>' + cEsc(cT('s_' + g.etapa)) + '</span></td>'
        + (!preco ? '' : soProj
          ? '<td class="cx-r">' + cEsc(cMoney(g.pn)) + '</td><td class="cx-r"><b>' + cEsc(cMoney(g.v)) + '</b></td>'
          : '<td class="cx-r">' + (g.proj ? (g.l ? '<span class="cx-est">' + cEsc(cMoney(g.l)) + ' <small>' + cEsc(cT('est')) + '</small></span>' : '—') : cEsc(cMoney(g.l))) + '</td>'
          + '<td class="cx-r">' + (g.d != null ? g.d + '%' : '—') + '</td><td class="cx-r"><b>' + (g.net != null ? cEsc(cMoney(g.net)) : '—') + '</b></td>')
        + '<td class="mp-c-date">' + cxQuando(g.upd) + '</td></tr>'
        + (ab ? '<tr class="mp-exp cx-gexp"><td colspan="' + nCols + '">' + cxFlatTable(g.itens) + '</td></tr>' : '');
    }).join('')
    + (grupos.length ? '' : '<tr class="cx-vazio"><td colspan="20">' + cEsc(cT('net_none')) + '</td></tr>') + '</tbody>' + (preco && grupos.length ? cxTotalRow(grupos.reduce((a, g) => a.concat(g.itens), []), 7, 1, soProj) : '') + '</table></div>' + (grupos.length > max ? '<p class="hint">+' + (grupos.length - max) + '…</p>' : '');
}
// ABA PERDIDOS em tabela própria (23/11): Nº · Loja · Usuário · Projeto ·
// Cliente · MOTIVO · Perdido em · valores · ▾. Todos os perdidos que eu
// enxergo (não só os do meu login). O ▾ abre o cartão do projeto, a
// observação e o Reabrir. Quem não tem a rede (dealer hoje) segue na lista antiga.
function cxLostNaRede() { return cxHasNetwork() && (cxNetSel() || cxAdmin()); }
function cxLostOpen() { return cxState.lostOpen || (cxState.lostOpen = new Set()); }
const LT_TXT = {
  pt: { reason: 'Motivo', when: 'Perdido em', none: 'Nenhum projeto perdido.', note: 'Observação', sem: 'sem motivo', total: '{n} projeto(s) perdido(s)' },
  en: { reason: 'Reason', when: 'Lost on', none: 'No lost projects.', note: 'Note', sem: 'no reason', total: '{n} lost project(s)' },
  es: { reason: 'Motivo', when: 'Perdido el', none: 'Ningún proyecto perdido.', note: 'Observación', sem: 'sin motivo', total: '{n} proyecto(s) perdido(s)' }
};
function ltT(k) { const L = LT_TXT[String(cxLang()).slice(0, 2)] || LT_TXT.en; return L[k] != null ? L[k] : LT_TXT.en[k]; }
function cxLostMotivo(o) {
  const r = o._lost && o._lost.reason;
  if (!r) return ltT('sem');
  try { if (window.LegnoMinhaEmpresa && window.LegnoMinhaEmpresa.motivo) return window.LegnoMinhaEmpresa.motivo(r) || r; } catch (e) { /* cai no texto cru */ }
  return r;
}
function cxRenderLost(p) {
  const s = cxState.scope;
  if (!s) { p.innerHTML = '<p class="hint">' + cEsc(cT('loading')) + '</p>'; return; }
  const q = String((typeof mpState !== 'undefined' && mpState.q) || '').trim().toLowerCase();
  const rows = (s.lostRows || []).filter((o) => !q || [o._pname, o.client_name, o._folder, cxStoreName(o), cxUserName(o.client_user_id, [o]), cxLostMotivo(o), o._lost.note, cxPnum(o.project_number)].some((v) => String(v || '').toLowerCase().includes(q)))
    .sort((a, b) => String(b._lost.at || '').localeCompare(String(a._lost.at || '')));
  if (!rows.length) { p.innerHTML = '<p class="mp-empty">' + cEsc(ltT('none')) + '</p>'; return; }
  const vend = cxSeller();
  const nCols = vend ? 9 : 11;
  const th = (t, r) => '<th' + (r ? ' class="cx-r"' : '') + '>' + cEsc(t) + '</th>';
  const soma = (k) => rows.reduce((t, o) => t + (Number(o[k]) || 0), 0);
  const ab = cxLostOpen();
  let h = '<div class="mp-table-wrap cx-wrap"><table class="mp-table cx-table cx-main cx-losttab"><thead><tr>'
    + th(cT('c_no')) + th(cT('c_store')) + th(cT('col_seller')) + th(cT('c_item')) + th(odT('client')) + th(ltT('reason')) + th(ltT('when'))
    + (vend ? th(cT('sale'), 1) : th(cT('list'), 1) + th(cT('fab_net'), 1) + th(cT('sale'), 1)) + '<th></th></tr></thead><tbody>';
  rows.forEach((o) => {
    const aberto = ab.has(o.id);
    const quem = cxUserName(o.client_user_id, [o]);
    const pode = window.LegnoMinhaEmpresa && (cxAdmin() || o.client_user_id === cxMe());
    h += '<tr class="mp-row cx-lrow' + (aberto ? ' is-open' : '') + '" data-cx="lostrow" data-id="' + cEsc(o.id) + '">'
      + '<td class="cx-num">' + cEsc(cxPnum(o.project_number) || '—') + '</td>'
      + '<td class="cx-loja2"><b>' + cEsc(cxStoreName(o)) + '</b></td>'
      + '<td class="cx-quem" title="' + cEsc(cxUserMail(o.client_user_id, [o]) || quem || '') + '">' + cEsc(String(quem || '—').split('@')[0]) + '</td>'
      + '<td class="cx-item">' + (o._folder ? '<span class="cx-fold">📁 ' + cEsc(o._folder) + '</span> ' : '') + '<b>' + cEsc(o._pname || '') + '</b></td>'
      + '<td>' + (o.client_name ? cEsc(o.client_name) : '—') + '</td>'
      + '<td' + (o._lost.note ? ' title="' + cEsc(o._lost.note) + '"' : '') + '><span class="cx-lmot">' + cEsc(cxLostMotivo(o)) + '</span></td>'
      + '<td>' + cEsc(cDate(o._lost.at)) + '</td>'
      + (vend ? '<td class="cx-r"><b>' + (o._v != null ? cEsc(cMoney(o._v)) : '—') + '</b></td>'
        : '<td class="cx-r">' + (o._l ? cEsc(cMoney(o._l)) : '—') + '</td>'
          + '<td class="cx-r">' + (o._n != null ? (o._d != null ? '<small class="cx-est">−' + o._d + '%</small> ' : '') + cEsc(cMoney(o._n)) : '—') + '</td>'
          + '<td class="cx-r"><b>' + (o._v != null ? cEsc(cMoney(o._v)) : '—') + '</b></td>')
      + '<td class="cx-r"><button type="button" class="cx-more' + (aberto ? ' is-on' : '') + '" title="' + cEsc(odT(aberto ? 'less' : 'more')) + '" aria-label="' + cEsc(odT('more')) + '">' + (aberto ? '▴' : '▾') + '</button></td></tr>';
    if (aberto) {
      h += '<tr class="mp-exp cx-lexp"><td colspan="' + nCols + '"><div class="cx-oproj">' + cxProjCardHtml(o) + '</div>'
        + '<div class="cx-lostbar">' + (o._lost.note ? '<span class="hint">' + cEsc(ltT('note')) + ': “' + cEsc(o._lost.note) + '”</span>' : '')
        + (pode ? '<button type="button" class="secondary" data-cx="reopen" data-ids="' + cEsc(o._pid) + '" data-nome="' + cEsc(o._pname || '') + '">' + cEsc(cT('lost_reopen')) + '</button>' : '') + '</div></td></tr>';
    }
  });
  h += '</tbody><tfoot><tr class="cx-tot"><td colspan="7">' + cEsc(ltT('total').replace('{n}', rows.length)) + '</td>'
    + (vend ? '<td class="cx-r">' + cEsc(cMoney(soma('_v'))) + '</td>' : '<td class="cx-r">' + cEsc(cMoney(soma('_l'))) + '</td><td class="cx-r">' + cEsc(cMoney(soma('_n'))) + '</td><td class="cx-r">' + cEsc(cMoney(soma('_v'))) + '</td>')
    + '<td></td></tr></tfoot></table></div>';
  p.innerHTML = h;
}
function cxRenderNet(p) {
  const s = cxState.scope;
  if (!s) { p.innerHTML = '<p class="hint">' + cEsc(cT('loading')) + '</p>'; return; }
  const f = cxState.net;
  const rows = cxNetRows();
  const totL = rows.reduce((a, o) => a + (o._l || 0), 0), totN = rows.reduce((a, o) => a + (o._n != null ? o._n : (o._l || 0)), 0);
  const filtrando = f.gstatus || f.periodo || f.user || f.origem || (f.etapa && f.etapa !== '_orders' && f.etapa !== 'build');
  // VISUAL LIMPO (20/11, Matt: "tá muito poluído esse visual, quero algo bem mais
  // minimalista, prefiro deixar os filtros ao clicar na coluna"): sem faixa de
  // etapas nem segunda busca. Filtra-se clicando no título da coluna (Status,
  // Etapa, Última atualização) e pela busca de cima; embaixo, uma linha discreta
  // com o total e as ações.
  p.innerHTML = ''
    // aba Orders = lista corrida, o NÚMERO DO PEDIDO como primeira referência
    // (20/11, Matt: "aqui eu acho legal mostrar o número do pedido como primeira
    // referência, aí loja, preços, PO, data, status"); as outras abas = pastas.
    + (!rows.length && (s.err || !(s.orders || []).length) ? '<p class="hint">' + cEsc(s.err || cT('net_none')) + '</p>'
      : (cxState.netLayout === 'pastas' && f.etapa !== '_orders' ? cxGroupTable(rows) : '<div class="mp-table-wrap cx-wrap">' + cxFlatTable(rows, true) + '</div>'))
    + cxSelBar()
    // 29/11 (Matt: "o Mr. Manatee não enxerga o desconto de fábrica, né?"): o rodapé mostrava
    // tabela e valor com desconto pra TODO mundo — vendedor vê só a venda ao cliente.
    + '<div class="cx-foot"><span class="hint">' + (cxSeller()
      ? cEsc(rows.length + ' · ' + cT('sale') + ' ' + cMoney(rows.reduce((a, o) => a + (Number(o._v) || 0), 0)))
      : cEsc(cT('totals', { n: rows.length, l: cMoney(totL), v: cMoney(totN) }))) + '</span>'
    + (filtrando ? '<button type="button" class="cx-link" data-cx="fclear">' + cEsc(cT('fl_clear')) + '</button>' : '')
    + (f.etapa === '_orders' ? '' : '<button type="button" class="cx-link" data-cx="layout">' + cEsc(cT(cxState.netLayout === 'pastas' ? 'lay_lista' : 'lay_pastas')) + '</button>')
    + (cxAdmin() ? '' : '<button type="button" class="cx-link" data-cx="folders">' + cEsc(cT('back_folders')) + '</button>')
    + (s.old && s.old.length ? '<button type="button" class="cx-link" data-cx="inativos">' + cEsc(odT(cxState.verInativos ? 'old_back' : 'old_link').replace('{n}', s.old.length)) + '</button>' : '')
    + cxQbFoot()
    + (cxExcluiveis().length ? '<button type="button" class="cx-link cx-link-del" data-cx="delall">' + cEsc(odT('del_all').replace('{n}', cxExcluiveis().length)) + '</button>' : '')
    + (cxAdmin() && rows.length ? '<select id="cx-move-all" class="cx-moveall">' + cxStoreOptions(null, cT('mv_all', { n: rows.length })) + '</select>' : '') + '</div>';
  if (cxState.projOpen && cxState.projOpen.size && typeof mpAttachCards === 'function') setTimeout(mpAttachCards, 0);
}
// MENU DO TÍTULO DA COLUNA: ordenar + filtrar (Status / Etapa / Última atualização).
function cxHeadMenu(col, th) {
  cxCloseHeadMenu();
  const f = cxState.net; const st = cxState.netSort || (cxState.netSort = { col: 'upd', dir: -1 });
  const T = (k, alt) => { try { const v = (typeof mpT === 'function') ? mpT(k) : ''; return v && v !== 'mp.' + k ? v : alt; } catch (e) { return alt; } };
  const op = (grupo, v, rot, on, cor) => '<button type="button" class="cx-hm-i' + (on ? ' on' : '') + '" data-cx="hpick" data-g="' + grupo + '" data-v="' + cEsc(v) + '">' + (cor ? '<i style="background:' + cor + '"></i>' : '') + cEsc(rot) + '</button>';
  let h = '';
  if (th.closest('.cx-gtable, .cx-main')) h += op('sort', col + ':1', cT('fl_asc'), st.col === col && st.dir > 0) + op('sort', col + ':-1', cT('fl_desc'), st.col === col && st.dir < 0) + '<hr>';
  if (col === 'etapa') {
    const base = Object.assign({}, f); cxState.net = Object.assign({}, f, { etapa: '' }); const cont = {}; cxNetRows().forEach((o) => { cont[o._s] = (cont[o._s] || 0) + 1; }); cxState.net = base;
    h += op('etapa', '', cT('fl_all'), !f.etapa) + CX_NET_STAGES.map((k) => op('etapa', k, cT('s_' + k) + ' (' + (cont[k] || 0) + ')', f.etapa === k, CX_COLORS[k])).join('');
  } else if (col === 'quem') {
    const base = Object.assign({}, f); cxState.net = Object.assign({}, f, { user: '' }); const por = {}; cxNetRows().forEach((o) => { por[o.client_user_id] = (por[o.client_user_id] || 0) + 1; }); cxState.net = base;
    const uids = Object.keys(por).sort((a, b) => por[b] - por[a]).slice(0, 40);
    h += op('user', '', cT('fl_all'), !f.user) + uids.map((u) => op('user', u, cxUserName(u, cxState.scope.orders) + ' (' + por[u] + ')', f.user === u)).join('');
  } else if (col === 'status') {
    h += op('gstatus', '', cT('fl_all'), !f.gstatus) + ['dev', 'proposal', 'approved'].map((k) => op('gstatus', k, T('st_' + k, k), f.gstatus === k)).join('');
  } else if (col === 'origem') {
    const base = Object.assign({}, f); cxState.net = Object.assign({}, f, { origem: '' }); const cont = {}; cxNetRows().forEach((o) => { if (!o._proj) cont[cxOrigem(o)] = (cont[cxOrigem(o)] || 0) + 1; }); cxState.net = base;
    h += op('origem', '', cT('fl_all'), !f.origem) + Object.keys(CX_ORIGENS).map((k) => op('origem', k, CX_ORIGENS[k] + ' (' + (cont[k] || 0) + ')', f.origem === k)).join('');
  } else if (col === 'upd') {
    h += op('periodo', '', cT('fl_all'), !f.periodo) + op('periodo', 'hoje', cT('today'), f.periodo === 'hoje') + op('periodo', '7', cT('fl_7'), f.periodo === '7') + op('periodo', '30', cT('fl_30'), f.periodo === '30');
  }
  const r = th.getBoundingClientRect();
  const m = document.createElement('div');
  m.id = 'cx-hmenu'; m.className = 'cx-hmenu'; m.innerHTML = h;
  m.style.top = Math.round(r.bottom + 4) + 'px';
  m.style.left = Math.round(Math.max(8, Math.min(r.left, window.innerWidth - 240))) + 'px';
  document.body.appendChild(m);
}
function cxCloseHeadMenu() { const m = document.getElementById('cx-hmenu'); if (m) m.remove(); }

// ---------- MAPA ----------
function cxLoadLeaflet() {
  if (window.L && window.L.map) return Promise.resolve();
  if (cxState.leafletP) return cxState.leafletP;
  cxState.leafletP = new Promise((resolve, reject) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = CX_LEAFLET + '.css'; document.head.appendChild(css);
    const js = document.createElement('script'); js.src = CX_LEAFLET + '.js'; js.onload = () => resolve(); js.onerror = () => { cxState.leafletP = null; reject(new Error('leaflet')); };
    document.head.appendChild(js);
  });
  return cxState.leafletP;
}
function cxRenderMap(p) {
  const s = cxState.scope;
  if (!s) { p.innerHTML = '<p class="hint">' + cEsc(cT('loading')) + '</p>'; return; }
  const com = s.orders.filter((o) => !o._proj && o.jobsite_lat != null && o.jobsite_lng != null);
  const semCoord = s.orders.filter((o) => !o._proj && (o.jobsite_lat == null || o.jobsite_lng == null) && String(o.delivery_address || '').trim() && (cxAdmin() || o.client_user_id === cxMe()));
  const semEnd = s.orders.filter((o) => !o._proj && !String(o.delivery_address || '').trim()).length;
  const cont = {}; CX_STAGES.forEach((k) => { cont[k] = 0; }); com.forEach((o) => { cont[o._s]++; });
  p.innerHTML = '<div class="cx-chips">' + CX_STAGES.map((k) => '<button type="button" class="cx-chip' + (cxState.mapHide[k] ? ' off' : ' on') + '" data-cx="maplegend" data-v="' + k + '"><i style="background:' + CX_COLORS[k] + '"></i>' + cEsc(cT('s_' + k)) + ' <b>' + cont[k] + '</b></button>').join('') + '</div>'
    + '<div class="cx-filters">' + (semCoord.length ? '<button type="button" class="secondary" data-cx="geocode"' + (cxState.geoBusy ? ' disabled' : '') + ' id="cx-geo-btn">' + cEsc(cT('map_locate', { n: semCoord.length })) + '</button>' : '')
    + (semEnd ? '<span class="hint">' + cEsc(cT('map_missing', { n: semEnd })) + '</span>' : '') + (!com.length ? '<span class="hint">' + cEsc(cT('map_none')) + '</span>' : '') + '</div><div id="cx-map-slot"></div>';
  const slot = p.querySelector('#cx-map-slot');
  if (!cxState.mapEl) { cxState.mapEl = document.createElement('div'); cxState.mapEl.className = 'cx-map'; }
  slot.appendChild(cxState.mapEl);
  cxLoadLeaflet().then(() => {
    const L = window.L;
    if (!cxState.map) {
      cxState.map = L.map(cxState.mapEl, { scrollWheelZoom: true }).setView([33.5, -88], 4);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(cxState.map);
      cxState.mapLayer = L.layerGroup().addTo(cxState.map);
    }
    cxState.mapLayer.clearLayers();
    const pts = [];
    com.filter((o) => !cxState.mapHide[o._s]).forEach((o) => {
      const ll = [Number(o.jobsite_lat), Number(o.jobsite_lng)];
      pts.push(ll);
      L.circleMarker(ll, { radius: 9, color: '#fff', weight: 2, fillColor: CX_COLORS[o._s], fillOpacity: 0.95 }).addTo(cxState.mapLayer)
        .bindPopup('<b>' + cEsc(o.po_name || o.client_name || '—') + '</b>' + (o.room_name ? ' · ' + cEsc(o.room_name) : '') + '<br>' + cEsc(cxStoreName(o)) + '<br>' + cEsc(o.delivery_address || '')
          + '<br><span style="color:' + CX_COLORS[o._s] + '">●</span> ' + cEsc(cT('s_' + o._s)) + (o._n != null && !cxSeller() ? ' · ' + cEsc(cMoney(o._n)) : '')
          + (o.client_user_id === cxMe() ? '<br><a href="javascript:void(0)" onclick="if(typeof openOrderDetail===\'function\')openOrderDetail(\'' + cEsc(o.id) + '\')">' + cEsc(cT('open')) + ' ›</a>' : ''));
    });
    setTimeout(() => {
      cxState.map.invalidateSize();
      const sig = pts.length + ':' + Object.keys(cxState.mapHide).filter((k) => cxState.mapHide[k]).join(',');
      if (pts.length && cxState.mapSig !== sig) { cxState.mapSig = sig; cxState.map.fitBounds(pts, { padding: [40, 40], maxZoom: 13 }); }
    }, 60);
  }).catch(() => { slot.innerHTML = '<p class="hint">' + cEsc(cT('map_fail')) + '</p>'; });
}
async function cxGeocode(texto) {
  const r = await fetch(CX_PHOTON + '?limit=1&lang=en&q=' + encodeURIComponent(texto));
  if (!r.ok) return null;
  const j = await r.json();
  const f = j && j.features && j.features[0];
  if (!f || !f.geometry || !Array.isArray(f.geometry.coordinates)) return null;
  return { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
}
async function cxGeocodeMissing() {
  if (cxState.geoBusy || !cxState.scope) return;
  const lista = cxState.scope.orders.filter((o) => !o._proj && (o.jobsite_lat == null || o.jobsite_lng == null) && String(o.delivery_address || '').trim() && (cxAdmin() || o.client_user_id === cxMe())).slice(0, 60);
  cxState.geoBusy = true;
  for (let i = 0; i < lista.length; i++) {
    const b = document.getElementById('cx-geo-btn');
    if (b) { b.disabled = true; b.textContent = cT('map_locating', { i: i + 1, n: lista.length }); }
    const o = lista[i];
    try {
      const g = await cxGeocode(o.delivery_address);
      if (g) {
        const { error } = await supabaseClient.from('orders').update({ jobsite_lat: g.lat, jobsite_lng: g.lng, jobsite_geocoded_at: new Date().toISOString() }).eq('id', o.id);
        if (!error) { o.jobsite_lat = g.lat; o.jobsite_lng = g.lng; }
      }
    } catch (e) { /* segue pro próximo */ }
    await new Promise((res) => setTimeout(res, 700)); // serviço gratuito: sem pressa
  }
  cxState.geoBusy = false; cxState.mapSig = '';
  if (typeof mpRender === 'function') mpRender();
}

// ---------- sugestão de endereço ----------
function cxSuggest(input) {
  const id = input.closest('[data-cx-order]').getAttribute('data-cx-order');
  const q = input.value.trim();
  clearTimeout(cxState.sugTimer);
  if (q.length < 6) return;
  cxState.sugTimer = setTimeout(async () => {
    try {
      const r = await fetch(CX_PHOTON + '?limit=5&lang=en&q=' + encodeURIComponent(q));
      if (!r.ok) return;
      const j = await r.json();
      const ops = ((j && j.features) || []).map((f) => {
        const p = f.properties || {};
        const rua = [p.housenumber, p.street || p.name].filter(Boolean).join(' ');
        const txt = [rua, p.city || p.town || p.village || p.county, [p.state, p.postcode].filter(Boolean).join(' '), p.countrycode && p.countrycode !== 'US' ? p.country : ''].filter(Boolean).join(', ');
        return { txt, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
      }).filter((o) => o.txt);
      cxState.sug[id] = ops;
      const dl = document.getElementById('cx-dl-' + id);
      if (dl) dl.innerHTML = ops.map((o) => '<option value="' + cEsc(o.txt) + '"></option>').join('');
    } catch (e) { /* sem sugestão: digita à mão */ }
  }, 350);
}

// ---------- gravação ----------
async function cxSaveField(input) {
  const strip = input.closest('[data-cx-order]');
  const id = strip.getAttribute('data-cx-order');
  const k = input.getAttribute('data-cx-f');
  const o = mpState.ordersById[id];
  if (!o) return;
  const v = input.value.trim();
  const antes = k === 'room_name' ? ((cxState.extra[id] || {}).room_name || '') : (o[k] || '');
  if (v === String(antes || '').trim()) return;
  const patch = {}; patch[k] = v || null;
  if (k === 'delivery_address') {
    let g = (cxState.sug[id] || []).find((s) => s.txt === v) || null;
    if (!g && v) { try { g = await cxGeocode(v); } catch (e) { g = null; } }
    patch.jobsite_lat = g ? g.lat : null; patch.jobsite_lng = g ? g.lng : null; patch.jobsite_geocoded_at = g ? new Date().toISOString() : null;
  }
  const { data, error } = await supabaseClient.from('orders').update(patch).eq('id', id).select('id');
  const st = strip.querySelector('.cx-go');
  if (error || !data || !data.length) {
    cxState.msg[id] = { err: true, t: (error && error.message) || (typeof I18n !== 'undefined' ? I18n.t('project.update_blocked') : 'blocked') };
  } else {
    if (k === 'room_name') (cxState.extra[id] = cxState.extra[id] || { id }).room_name = v || null; else o[k] = v || null;
    if (k === 'delivery_address') { const x = (cxState.extra[id] = cxState.extra[id] || { id }); x.jobsite_lat = patch.jobsite_lat; x.jobsite_lng = patch.jobsite_lng; }
    cxState.msg[id] = { t: '✓ ' + cT('saved') };
    cxState.scope = null; // mapa/lojas releem na próxima abertura
    if (cxState.draft[id]) delete cxState.draft[id][k];
  }
  if (st) { let s = st.querySelector('.cx-st'); if (!s) { s = document.createElement('span'); st.appendChild(s); } s.className = 'cx-st ' + (cxState.msg[id].err ? 'err' : 'ok'); s.textContent = cxState.msg[id].t; }
}
async function cxRelease(id) {
  const o = mpState.ordersById[id];
  if (!o || cxState.saving[id]) return;
  if (typeof isRetailClientAccount === 'function' && isRetailClientAccount()) { if (typeof showBecomeDealerModal === 'function') showBecomeDealerModal(); return; }
  const strip = document.querySelector('.cx-strip[data-cx-order="' + id + '"]');
  const val = (k) => { const el = strip && strip.querySelector('[data-cx-f="' + k + '"]'); return el ? el.value.trim() : ''; };
  const po = val('po_name'), room = val('room_name'), addr = val('delivery_address');
  cxState.draft[id] = { po_name: po, room_name: room, delivery_address: addr };
  if (!po || !addr) { cxState.msg[id] = { err: true, t: cT('need') }; return mpRender(); }
  if (!confirm(cT('confirm', { po }))) return;
  // TERMOS E CONDIÇÕES (22/11, migration 332): aceite registrado ANTES de aprovar
  if (window.LegnoOrderTerms) {
    if (cxSeller()) { cxState.msg[id] = { err: true, t: ((window.LegnoOrderTerms && LegnoOrderTerms.onlyDealerMsg && LegnoOrderTerms.onlyDealerMsg()) || 'Only the dealer can send the order to production.') }; return mpRender(); }
    const ac = await LegnoOrderTerms.ask({ ref: po, owner: o.client_user_id || null });
    if (!ac) return;
    try { await LegnoOrderTerms.record([id], ac); } catch (e) { cxState.msg[id] = { err: true, t: (e && e.message) || String(e) }; return mpRender(); }
  }
  cxState.saving[id] = 'rel'; mpRender();
  try {
    const a = cxState.acc || {};
    const upd = { status: 'approved', approved_at: new Date().toISOString(), po_name: po, room_name: room || null, delivery_address: addr };
    // cadastro vem da empresa: só preenche o que o pedido ainda não tem
    if (!String(o.client_name || '').trim()) upd.client_name = a.trade_name || a.legal_name || po;
    if (!String(o.client_phone || '').trim() && a.phone) upd.client_phone = a.phone;
    if (!String(o.client_email || '').trim()) upd.client_email = a.billing_email || (typeof currentUser !== 'undefined' && currentUser ? currentUser.email : null);
    const x = cxState.extra[id] || {};
    if (addr !== String(o.delivery_address || '').trim() || x.jobsite_lat == null) {
      let g = (cxState.sug[id] || []).find((s) => s.txt === addr) || null;
      if (!g) { try { g = await cxGeocode(addr); } catch (e) { g = null; } }
      if (g) { upd.jobsite_lat = g.lat; upd.jobsite_lng = g.lng; upd.jobsite_geocoded_at = new Date().toISOString(); }
    }
    const { data, error } = await supabaseClient.from('orders').update(upd).eq('id', id).eq('status', 'submitted').select('id');
    if (error) throw error;
    if (!data || !data.length) throw new Error(typeof I18n !== 'undefined' ? I18n.t('project.update_blocked') : 'blocked');
    if (typeof currentDraftOrderId !== 'undefined' && currentDraftOrderId === id) {
      try { currentDraftOrderId = null; currentDraftOrderStatus = null; cartItems = []; renderCart(); } catch (e) { /* carrinho fechado */ }
    }
    cxState.msg[id] = { t: cT('released') };
    cxState.scope = null;
    delete cxState.saving[id];
    if (typeof mpLoad === 'function') mpLoad();
  } catch (e) {
    delete cxState.saving[id];
    cxState.msg[id] = { err: true, t: (e && e.message) || String(e) };
    mpRender();
  }
}
async function cxAdminRelease(id, qual) {
  const o = cxState.scope && cxState.scope.orders.find((x) => x.id === id);
  if (!o || !cxAdmin()) return;
  const n = Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : (o.po_name || '');
  const perdeCedo = false; // 22/11: o desconto de pagamento total não cai mais ao liberar a produção
  // plano 50/50: a entrada deveria estar paga antes da produção (só avisa, quem decide é a fábrica)
  if (qual === 'prod' && o.pay_plan === 'split' && !o.pay_deposit_at && !o.paid_at && !o.qbo_paid_at && !confirm(pyT('rel_dep_q'))) return;
  // 03/12 (Matt: "só libera coleta depois dos 2 pagos"): coleta só com tudo pago; a fábrica pode forçar
  if (qual === 'pick' && cxFaltaColeta(o) && (o.paid_at || o.qbo_paid_at) && !confirm(cxColT('q', { n: 1, p: o._folder || '' }) + '\n• ' + n + ' — ' + cxFaltaColeta(o))) return;
  if (qual === 'pick' && o.no_charge_type && cxFaltaColeta(o) && !confirm(cxColT('q', { n: 1, p: o._folder || '' }) + '\n• ' + n + ' — ' + cxFaltaColeta(o))) return;
  if (qual === 'pick' && !o.no_charge_type && !(o.paid_at || o.qbo_paid_at)) {
    const falta = o.qbo_balance_invoice_id ? (o.pay_deposit_at ? cMoney(Number(o.qbo_balance_due) || 0) : cMoney((Number(o.qbo_balance) || 0) + (Number(o.qbo_balance_due) || 0))) : cMoney(o.qbo_balance != null ? Number(o.qbo_balance) : (Number(o._it) || 0));
    if (!confirm(pyT('pick_lock', { f: falta }))) return;
  }
  if (perdeCedo && !confirm(pyT('rel_warn', { p: cxPayTerms().e }))) return;
  // 17/12 (Matt: "coloco marcar entregue e não atualiza"): já coletado com saldo aberto — entregue ele já está;
  // só sai de Factory Orders quando a invoice for paga.
  if (qual === 'done' && o.status === 'delivered') { alert({ pt: 'Este pedido já está ENTREGUE (coletado). Ele continua em Factory Orders só porque a invoice ainda tem saldo — sai sozinho quando for paga.', es: 'Este pedido ya está ENTREGADO (retirado). Sigue en Factory Orders solo porque la factura aún tiene saldo; sale solo cuando se pague.' }[cxLang()] || 'This order is already DELIVERED (picked up). It stays in Factory Orders only because the invoice still has a balance; it moves once paid.'); return; }
  if (!confirm(cT(qual === 'prod' ? 'rel_prod_q' : qual === 'done' ? 'rel_done_q' : 'rel_pick_q', { n }))) return;
  const agora = new Date().toISOString();
  // 'done' (22/11, Matt: "como faço pra mudar status do pedido de pronto pra coleta para entregue"):
  // o botão "Marcar como entregue" da tela do pedido só aparecia com status 'paid', que não é mais
  // usado — então não havia caminho. Agora a fábrica marca aqui: status 'delivered' + delivered_at.
  const patch = qual === 'prod' ? { finance_released_at: agora, finance_released_by: cxMe() }
    : qual === 'done' ? { status: 'delivered', delivered_at: agora }
      : { pickup_released_at: agora, pickup_released_by: cxMe() };
  // 18/12 (Matt: "liberei vários 2x"): só grava se ainda não estava liberado — 2º clique não troca a data
  const colLib = qual === 'prod' ? 'finance_released_at' : qual === 'pick' ? 'pickup_released_at' : 'delivered_at';
  let qy = supabaseClient.from('orders').update(patch).eq('id', id);
  qy = qy.is(colLib, null);
  const { data, error } = await qy.select('id');
  if (error) { alert(error.message || 'RLS'); return; }
  if (!data || !data.length) {
    // já estava liberado (tela desatualizada) ou sem permissão: relê o pedido e mostra como está no banco
    const r = await supabaseClient.from('orders').select('status, finance_released_at, pickup_released_at, delivered_at').eq('id', id).maybeSingle();
    if (r.data && r.data[colLib]) { Object.assign(o, r.data); o._s = cxStage(o); mpRender(); alert({ pt: 'Este pedido já estava liberado — nada foi mudado.', es: 'Este pedido ya estaba liberado; no se cambió nada.' }[cxLang()] || 'This order was already released; nothing was changed.'); return; }
    alert('RLS'); return;
  }
  Object.assign(o, patch); o._s = cxStage(o);
  // produção liberada sem pagamento: refaz a conta sem o desconto de antecipado (a RPC olha finance_released_at)
  if (perdeCedo) { try { const r = await supabaseClient.rpc('order_choose_payment', { p_orders: [id], p_method: o.pay_method }); /* 2 parâmetros = plano total; só quem está no total tem pay_early */ if (!r.error) (r.data || []).forEach((row) => { if (row.id === id) { Object.assign(o, row); cxCalcTax(o, cxState.scope); } }); } catch (e2) { console.warn('[pagamento] recalcular sem antecipado', e2); } }
  mpRender();
}


// ---------- ENVIAR PRA FÁBRICA direto da lista (21/11) ----------
// Matt: "depois que ele salvar o projeto ele já sobe na listagem de pedidos
// em projeto, com os preços certos, quero um botão na própria barra de status
// com ENVIAR FÁBRICA. Ao clicar, mensagem dizendo da trava como é hoje, dando
// aceite do que o cliente vai comprar e não pode pedir alteração,
// responsabilidade do projeto é dele". Um passo só: abre o projeto por baixo
// (mesmo motor do envio da pasta: restoreFavoriteProject + sendProjectToOrder
// em modo lote), cria o pedido e já libera pra fábrica (status approved, igual
// ao "Liberar pra fábrica") com PO, ambiente, endereço e o ACEITE gravado
// (migration 315: terms_accepted_at/_by/_version — sem ela o pedido sai sem
// o registro do aceite). Só o DONO do projeto envia (o pedido nasce na conta
// de quem envia); vendedor envia se o banco deixar (permissão send_orders).
const SF_TERMS_VERSION = '2026-11-21';
const SF_TXT = {
  pt: { open: 'Abrir no editor', btn: 'ENVIAR FÁBRICA', title: 'Enviar pra fábrica', proj: 'Projeto', val: 'Valor de fábrica', po: 'PO (vai na etiqueta) *', room: 'Ambiente', addr: 'Endereço da obra *',
    t1: 'Ao enviar, este projeto fica CONGELADO: módulos, cores, peças, medidas e posições não podem mais ser alterados. É exatamente isto que vai ser produzido.',
    t2: 'Depois de enviado, NÃO é possível pedir alteração do pedido. Pra mudar alguma coisa, duplique o projeto e envie um pedido novo.',
    t3: 'Medidas, conferência no local, desenho e compatibilidade com o ambiente (eletrodomésticos, bancada, hidráulica, elétrica, instalação) são de responsabilidade de quem envia o pedido.',
    t4: 'O pedido cobre só os gabinetes de fábrica: não inclui eletrodomésticos, pedra/bancada nem obra.',
    ok: 'Li e aceito. Conferi o projeto e assumo a responsabilidade por ele.', next: 'No próximo passo você lê e aceita os Termos e Condições do Pedido.', room_other: 'Outro…', send: 'ENVIAR PRA FÁBRICA', send_next: 'CONTINUAR →', cancel: 'Cancelar', need: 'Preencha o PO e o endereço da obra e marque o aceite.',
    s_open: 'Abrindo o projeto…', s_send: 'Criando o pedido…', s_rel: 'Liberando pra fábrica…', done: 'Pedido {n} enviado pra fábrica.', unsaved: 'O projeto aberto no editor tem alterações não salvas, que serão perdidas. Continuar?', skipped: '{n} módulo(s) do projeto não carregaram. Abra o projeto, confira e salve antes de enviar.' },
  en: { open: 'Open in editor', btn: 'SEND TO FACTORY', title: 'Send to factory', proj: 'Project', val: 'Factory value', po: 'PO (goes on the label) *', room: 'Room', addr: 'Job site address *',
    t1: 'Once sent, this project is LOCKED: modules, colors, parts, sizes and positions can no longer be changed. This is exactly what will be produced.',
    t2: 'After sending, changes to the order CANNOT be requested. To change anything, duplicate the project and send a new order.',
    t3: 'Measurements, site verification, design and fit with the space (appliances, countertop, plumbing, electrical, installation) are the responsibility of whoever sends the order.',
    t4: 'The order covers factory cabinets only: no appliances, stone/countertop or construction work.',
    ok: 'I have read and accept. I checked the project and take responsibility for it.', next: 'On the next step you read and accept the Order Terms and Conditions.', room_other: 'Other…', send: 'SEND TO FACTORY', send_next: 'CONTINUE →', cancel: 'Cancel', need: 'Fill in the PO and job site address and check the acceptance box.',
    s_open: 'Opening the project…', s_send: 'Creating the order…', s_rel: 'Releasing to the factory…', done: 'Order {n} sent to the factory.', unsaved: 'The project open in the editor has unsaved changes that will be lost. Continue?', skipped: '{n} module(s) of the project did not load. Open the project, check it and save before sending.' },
  es: { open: 'Abrir en el editor', btn: 'ENVIAR FÁBRICA', title: 'Enviar a fábrica', proj: 'Proyecto', val: 'Valor de fábrica', po: 'PO (va en la etiqueta) *', room: 'Ambiente', addr: 'Dirección de la obra *',
    t1: 'Al enviar, este proyecto queda CONGELADO: módulos, colores, piezas, medidas y posiciones ya no se pueden cambiar. Es exactamente lo que se va a producir.',
    t2: 'Después de enviado, NO se pueden pedir cambios al pedido. Para cambiar algo, duplique el proyecto y envíe un pedido nuevo.',
    t3: 'Medidas, verificación en obra, diseño y compatibilidad con el ambiente (electrodomésticos, encimera, plomería, electricidad, instalación) son responsabilidad de quien envía el pedido.',
    t4: 'El pedido cubre solo los gabinetes de fábrica: no incluye electrodomésticos, piedra/encimera ni obra.',
    ok: 'Leí y acepto. Revisé el proyecto y asumo la responsabilidad.', next: 'En el siguiente paso usted lee y acepta los Términos y Condiciones del Pedido.', room_other: 'Otro…', send: 'ENVIAR A FÁBRICA', send_next: 'CONTINUAR →', cancel: 'Cancelar', need: 'Complete el PO y la dirección de la obra y marque la aceptación.',
    s_open: 'Abriendo el proyecto…', s_send: 'Creando el pedido…', s_rel: 'Liberando a fábrica…', done: 'Pedido {n} enviado a fábrica.', unsaved: 'El proyecto abierto en el editor tiene cambios sin guardar que se perderán. ¿Continuar?', skipped: '{n} módulo(s) del proyecto no cargaron. Abra el proyecto, revíselo y guárdelo antes de enviar.' }
};
Object.assign(SF_TXT.pt, { folder: 'Pasta (fase da obra) *', folder_ph: 'ex.: Smith — Fase 1', folder_hint: 'A invoice é feita por pasta. Quer pagar por partes? Separe em pastas (Fase 1, Fase 2…).' });
Object.assign(SF_TXT.en, { folder: 'Folder (job phase) *', folder_ph: 'e.g. Smith — Phase 1', folder_hint: 'Invoices are made per folder. Want to pay in parts? Split into folders (Phase 1, Phase 2…).' });
Object.assign(SF_TXT.es, { folder: 'Carpeta (fase de la obra) *', folder_ph: 'ej.: Smith — Fase 1', folder_hint: 'La factura se hace por carpeta. ¿Quiere pagar por partes? Separe en carpetas (Fase 1, Fase 2…).' });
function sfT(k, v) { const L = SF_TXT[cxLang()] || SF_TXT.en; let t = L[k] != null ? L[k] : (SF_TXT.en[k] || k); Object.keys(v || {}).forEach((x) => { t = t.split('{' + x + '}').join(v[x]); }); return t; }
function cxSendFactoryOpen(id) {
  const o = cxState.scope && cxState.scope.orders.find((x) => x.id === id);
  if (!o || !o._proj) return;
  if (typeof isRetailClientAccount === 'function' && isRetailClientAccount()) { if (typeof showBecomeDealerModal === 'function') showBecomeDealerModal(); return; }
  document.getElementById('cx-sf') && document.getElementById('cx-sf').remove();
  const w = document.createElement('div');
  w.id = 'cx-sf';
  const valor = o._n != null ? o._n : o._l;
  w.innerHTML = '<div class="cx-sf-box" role="dialog" aria-modal="true"><h3>' + cEsc(sfT('title')) + '</h3>'
    + '<p class="cx-sf-sum"><span>' + cEsc(sfT('proj')) + ': <b>' + cEsc(o._pname || o.po_name || '—') + '</b>' + (o._folder ? ' · ' + cEsc(o._folder) : '') + '</span>'
    + (valor && !cxSeller() ? '<span>' + cEsc(sfT('val')) + ': <b>' + cEsc(cMoney(valor)) + '</b></span>' : '') + '</p>'
    + '<label>' + cEsc(sfT('folder')) + '<input id="cx-sf-folder" list="cx-sf-folders" maxlength="80" value="' + cEsc(o._folder || '') + '" placeholder="' + cEsc(sfT('folder_ph')) + '"><datalist id="cx-sf-folders">' + [...new Set((cxState.scope.orders || []).filter((x) => x.client_user_id === o.client_user_id && x._folder).map((x) => x._folder))].sort().map((n) => '<option value="' + cEsc(n) + '">').join('') + '</datalist><small class="hint">' + cEsc(sfT('folder_hint')) + '</small></label>'
    + '<label>' + cEsc(sfT('po')) + '<input id="cx-sf-po" maxlength="60" value="' + cEsc(o._po || '') + '"></label>'
    // AMBIENTE em lista (22/11, Matt: "coloca um dropdown com todos rooms possíveis, já tínhamos essa
    // informação em algum lugar") — a mesma lista de ambientes da leitura por IA (função
    // generate-project-from-photo: kitchen, bathroom, closet, bedroom, living, laundry, office, pantry,
    // garage, bar, other). Grava o nome em inglês em orders.room_name; "Other" abre o campo livre.
    + '<label>' + cEsc(sfT('room')) + '<select id="cx-sf-room-sel">' + cxRoomOptions(o._pname || '') + '</select>'
    + '<input id="cx-sf-room" maxlength="60" style="display:none;margin-top:6px" placeholder="' + cEsc(sfT('room_other')) + '"></label>'
    + '<label>' + cEsc(sfT('addr')) + '<input id="cx-sf-addr" maxlength="200" value="' + cEsc(o.delivery_address || '') + '"></label>'
    + '<div class="cx-sf-terms"><p>🔒 ' + cEsc(sfT('t1')) + '</p><p>⛔ ' + cEsc(sfT('t2')) + '</p><p>📐 ' + cEsc(sfT('t3')) + '</p><p>🧾 ' + cEsc(sfT('t4')) + '</p></div>'
    // 22/11: com os Termos e Condições completos (order-terms.js) o aceite de verdade é na PRÓXIMA janela
    // (texto inteiro + nome digitado). Aqui a caixinha some — ficava "um quadradinho no meio do nada" e
    // pedia o aceite duas vezes. Sem o order-terms.js carregado, a caixinha continua valendo.
    + (window.LegnoOrderTerms ? '<p class="cx-sf-next">' + cEsc(sfT('next')) + '</p>'
      : '<label class="cx-sf-ok"><input type="checkbox" id="cx-sf-chk"> <span>' + cEsc(sfT('ok')) + '</span></label>')
    + '<p class="cx-sf-msg" id="cx-sf-msg"></p>'
    + '<div class="cx-sf-acts"><button type="button" class="secondary" id="cx-sf-cancel">' + cEsc(sfT('cancel')) + '</button>'
    + '<button type="button" class="cx-sendfab" id="cx-sf-go" disabled>' + cEsc(sfT(window.LegnoOrderTerms ? 'send_next' : 'send')) + '</button></div></div>';
  document.body.appendChild(w);
  const $ = (q) => w.querySelector(q);
  const chkOk = () => { const c = $('#cx-sf-chk'); return !c || c.checked; };
  const pronto = () => { $('#cx-sf-go').disabled = !(chkOk() && $('#cx-sf-po').value.trim() && $('#cx-sf-addr').value.trim() && $('#cx-sf-folder').value.trim()); };
  ['#cx-sf-chk', '#cx-sf-po', '#cx-sf-addr', '#cx-sf-folder'].forEach((q) => { const el = $(q); if (!el) return; el.addEventListener('input', pronto); el.addEventListener('change', pronto); });
  pronto();
  const fecha = () => { if (!w.dataset.busy) w.remove(); };
  $('#cx-sf-cancel').addEventListener('click', fecha);
  w.addEventListener('click', (e) => { if (e.target === w) fecha(); });
  const salaSel = $('#cx-sf-room-sel');
  const salaTroca = () => { const outro = salaSel.value === '_other'; $('#cx-sf-room').style.display = outro ? '' : 'none'; if (outro) $('#cx-sf-room').focus(); };
  salaSel.addEventListener('change', salaTroca); if (salaSel.value === '_other') $('#cx-sf-room').style.display = '';
  const sala = () => (salaSel.value === '_other' ? $('#cx-sf-room').value.trim() : salaSel.value);
  $('#cx-sf-go').addEventListener('click', () => cxSendFactoryRun(o, w, { po: $('#cx-sf-po').value.trim(), room: sala(), addr: $('#cx-sf-addr').value.trim(), folder: $('#cx-sf-folder').value.trim().slice(0, 80) }));
  setTimeout(() => $('#cx-sf-po').focus(), 30);
}
// lista de ambientes (valor gravado = nome em inglês; rótulo = idioma da tela). `palpite` = nome do
// projeto: se bater com alguma palavra-chave, a opção já vem escolhida.
const CX_ROOMS = [
  ['Kitchen', 'Cozinha', 'Cocina', /kitchen|cozinha|cocina/i], ['Bathroom', 'Banheiro', 'Baño', /bath|banheiro|ba[nñ]o|vanit|lavabo/i],
  ['Closet', 'Closet', 'Clóset', /closet|wardrobe|guarda/i], ['Bedroom', 'Quarto', 'Dormitorio', /bed|quarto|dormitor|cuarto|suite|su[ií]te/i],
  ['Living room', 'Sala', 'Sala', /living|sala|family|tv/i], ['Laundry', 'Lavanderia', 'Lavandería', /laundry|lavand/i],
  ['Office', 'Escritório', 'Oficina', /office|escrit|oficina/i], ['Pantry', 'Despensa', 'Despensa', /pantry|despensa/i],
  ['Garage', 'Garagem', 'Garaje', /garage|garagem|garaje/i], ['Bar', 'Bar', 'Bar', /\bbar\b/i]
];
function cxRoomOptions(palpite) {
  const i = { pt: 1, es: 2 }[cxLang()] || 0;
  const achou = CX_ROOMS.find((r) => r[3].test(String(palpite || '')));
  return '<option value="">—</option>' + CX_ROOMS.map((r) => '<option value="' + cEsc(r[0]) + '"' + (achou === r ? ' selected' : '') + '>' + cEsc(r[i]) + '</option>').join('')
    + '<option value="_other">' + cEsc(sfT('room_other')) + '</option>';
}
async function cxSendFactoryRun(o, w, f) {
  const msg = w.querySelector('#cx-sf-msg');
  const setMsg = (t, err) => { msg.textContent = t; msg.classList.toggle('err', !!err); };
  const chk = w.querySelector('#cx-sf-chk');
  if (!f.po || !f.addr || !f.folder || (chk && !chk.checked)) return setMsg(sfT('need'), true);
  { const inv = cxInvoiceDaPasta(o.client_user_id, f.folder, null); if (inv) return setMsg(cxMsgPastaComInvoice(f.folder, inv), true); }
  // 03/12 (Matt: "todo pedido precisa entrar em uma pasta" — a invoice é da pasta): grava a pasta no projeto antes de enviar
  if (f.folder !== (o._folder || '')) {
    const up = await supabaseClient.from('user_projects').update({ client_folder: f.folder }).eq('id', o._pid).select('id');
    if (up.error || !up.data || !up.data.length) return setMsg((up.error && up.error.message) || 'folder', true);
    o._folder = f.folder;
  }
  if (typeof projectDirty !== 'undefined' && projectDirty && typeof projectSlots !== 'undefined' && projectSlots.length && !confirm(sfT('unsaved'))) return;
  // TERMOS E CONDIÇÕES completos (22/11, migration 332): o resumo desta janela continua,
  // mas o que vale é o texto inteiro, aceito com o nome digitado. O registro é gravado
  // logo depois que o pedido existe, ANTES de aprovar.
  let termos = null;
  if (window.LegnoOrderTerms) { termos = await LegnoOrderTerms.ask({ ref: f.po, owner: (o && o.client_user_id) || null }); if (!termos) return; }
  w.dataset.busy = '1';
  w.querySelectorAll('button, input').forEach((el) => { el.disabled = true; });
  try {
    setMsg(sfT('s_open'));
    const proj = { id: o._pid, name: o._pname };
    await fetchProjectFullRow(proj);
    const r = await restoreFavoriteProject(proj);
    if (!r || !r.ok) throw (r && r.error) || new Error('load');
    if (r.skipped > 0) throw new Error(sfT('skipped', { n: r.skipped }));
    await projectWaitInteriorsReady();
    setMsg(sfT('s_send'));
    const orderId = await sendProjectToOrder({ bulk: true, poName: f.po, clientNameFallback: o._folder || f.po });
    if (!orderId) throw new Error('order');
    setMsg(sfT('s_rel'));
    const agora = new Date().toISOString();
    const upd = { status: 'approved', approved_at: agora, po_name: f.po, room_name: f.room || null, delivery_address: f.addr };
    const a = cxState.acc || {};
    if (a.phone) upd.client_phone = upd.client_phone || a.phone;
    try { const g = await cxGeocode(f.addr); if (g) { upd.jobsite_lat = g.lat; upd.jobsite_lng = g.lng; upd.jobsite_geocoded_at = agora; } } catch (e) { /* sem mapa */ }
    const aceite = { terms_accepted_at: agora, terms_accepted_by: cxMe(), terms_version: (window.LegnoOrderTerms && LegnoOrderTerms.version) || SF_TERMS_VERSION };
    if (o.client_user_id && o.client_user_id !== cxMe()) {
      // ADMIN (ou o DEALER da loja, 07/12) enviando projeto de outra pessoa: o pedido é do DONO do projeto (e da loja dele)
      const sc = cxState.scope || {};
      const tm = (sc.team || {})[o.client_user_id] || {}; const em = (sc.emails || {})[o.client_user_id] || {};
      upd.client_user_id = o.client_user_id;
      if (tm.email || em.email) upd.client_email = tm.email || em.email;
      if (o.account_id) upd.account_id = o.account_id;
      // passa o pedido pro dono ANTES do aceite, pra o registro sair como "aceite da fábrica em nome do cliente"
      if (termos) {
        const dono = { client_user_id: upd.client_user_id, po_name: f.po };
        if (upd.client_email) dono.client_email = upd.client_email; if (upd.account_id) dono.account_id = upd.account_id;
        const r0 = await supabaseClient.from('orders').update(dono).eq('id', orderId).eq('status', 'submitted').select('id');
        if (r0.error) throw r0.error;
      }
    }
    // registro completo do aceite (migration 332) — antes de aprovar; se falhar, o pedido fica pendente
    if (termos) await LegnoOrderTerms.record([orderId], termos);
    let res = await supabaseClient.from('orders').update(Object.assign({}, upd, aceite)).eq('id', orderId).eq('status', 'submitted').select('id, factory_number');
    if (res.error && /terms_accepted|terms_version|jobsite/.test(res.error.message || '')) {
      // migration 315 (ou 306) ainda não rodou: libera sem o registro do aceite
      ['jobsite_lat', 'jobsite_lng', 'jobsite_geocoded_at'].forEach((k) => { if (/jobsite/.test(res.error.message)) delete upd[k]; });
      res = await supabaseClient.from('orders').update(upd).eq('id', orderId).eq('status', 'submitted').select('id, factory_number');
    }
    if (res.error) throw res.error;
    const fn = res.data && res.data[0] && Number(res.data[0].factory_number) > 0 ? String(Number(res.data[0].factory_number)).padStart(5, '0') : f.po;
    delete w.dataset.busy; w.remove();
    alert(sfT('done', { n: fn }));
  } catch (e) {
    delete w.dataset.busy;
    w.querySelectorAll('button, input').forEach((el) => { el.disabled = false; });
    setMsg((e && e.message) || String(e), true);
    return;
  } finally {
    cxState.scope = null;
    if (typeof myOrdersLoaded !== 'undefined') myOrdersLoaded = false;
    if (!document.getElementById('cx-sf') && typeof mpLoad === 'function') mpLoad();
  }
}


// ---------- INVOICE, LINK DE PAGAMENTO e COMPROVANTE (aba Orders, 21/11) ----------
// Matt: "na tela orders eu quero um botão gerar invoice, link de pagamento,
// enviar comprovante" + "a invoice pode ser gerada com pedidos agrupados".
// Suposições (ele não respondeu): invoice sai pelo PRÓPRIO portal (página
// pronta pra imprimir/salvar PDF; se a fábrica subiu o PDF do QuickBooks no
// ERP, o botão abre esse); link de pagamento é COLADO pela fábrica (admin) no
// pedido; comprovante fica no pedido e a fábrica confere e libera produção.
const IV_TXT = {
  pt: { tax_est: 'Estimativa do portal. O valor definitivo é o do QuickBooks quando a invoice é criada.', folder_tip: 'Todos os {n} pedido(s) desta pasta numa invoice só', tax: 'Tax', inv_total: 'Total invoice', exempt: 'isento', set_rate: 'Clique pra definir a alíquota de sales tax da fábrica', rate_q: 'Alíquota de sales tax da fábrica (%). Vazio = sem tax:', inv: 'Invoice', pay: 'Pagar', link: '+ Link', link_q: 'Link de pagamento deste pedido (vazio = tirar):', rcpt: 'Comprov.', rcpt_ok: '✓ Comprov.', rcpt_sent: 'Comprovante enviado. A fábrica vai conferir e liberar.', sel: '{n} pedido(s) selecionado(s) · total {v}', group: 'Gerar invoice agrupada', clear: 'Limpar seleção', folder_tip: 'Mostrar só os pedidos desta pasta', title: 'INVOICE', bill: 'Faturar para', date: 'Data', po: 'PO', order: 'Pedido', item: 'Item', qty: 'Qtd', amount: 'Valor', sub: 'Subtotal (tabela)', disc: 'Desconto', net: 'Líquido', taxl: 'Sales tax', total: 'TOTAL', pay_online: 'Pagar online', print: 'Imprimir / salvar PDF', need316: 'Rode a migration 316 no Supabase pra usar invoice, link e comprovante.', terms: 'Somente gabinetes de fábrica. Não inclui eletrodomésticos, pedra/bancada nem instalação.' },
  en: { tax_est: 'Portal estimate. The final value is the one QuickBooks calculates when the invoice is created.', folder_tip: 'All {n} order(s) in this folder on a single invoice', tax: 'Tax', inv_total: 'Invoice total', exempt: 'exempt', set_rate: "Click to set the factory's sales tax rate", rate_q: 'Factory sales tax rate (%). Empty = no tax:', inv: 'Invoice', pay: 'Pay', link: '+ Link', link_q: 'Payment link for this order (empty = remove):', rcpt: 'Receipt', rcpt_ok: '✓ Receipt', rcpt_sent: 'Receipt sent. The factory will check it and release the order.', sel: '{n} order(s) selected · total {v}', group: 'Create grouped invoice', clear: 'Clear selection', folder_tip: 'Show only orders in this folder', title: 'INVOICE', bill: 'Bill to', date: 'Date', po: 'PO', order: 'Order', item: 'Item', qty: 'Qty', amount: 'Amount', sub: 'Subtotal (list)', disc: 'Discount', net: 'Net', taxl: 'Sales tax', total: 'TOTAL', pay_online: 'Pay online', print: 'Print / save PDF', need316: 'Run migration 316 in Supabase to use invoice, link and receipt.', terms: 'Factory cabinets only. Appliances, stone/countertop and installation not included.' },
  es: { tax_est: 'Estimación del portal. El valor final es el que calcula QuickBooks al crear la factura.', folder_tip: 'Los {n} pedido(s) de esta carpeta en una sola factura', tax: 'Tax', inv_total: 'Total factura', exempt: 'exento', set_rate: 'Clic para definir la tasa de sales tax de la fábrica', rate_q: 'Tasa de sales tax de la fábrica (%). Vacío = sin tax:', inv: 'Factura', pay: 'Pagar', link: '+ Link', link_q: 'Link de pago de este pedido (vacío = quitar):', rcpt: 'Comprob.', rcpt_ok: '✓ Comprob.', rcpt_sent: 'Comprobante enviado. La fábrica lo revisará y liberará.', sel: '{n} pedido(s) seleccionado(s) · total {v}', group: 'Generar factura agrupada', clear: 'Limpiar selección', folder_tip: 'Mostrar solo los pedidos de esta carpeta', title: 'INVOICE', bill: 'Facturar a', date: 'Fecha', po: 'PO', order: 'Pedido', item: 'Ítem', qty: 'Cant', amount: 'Valor', sub: 'Subtotal (lista)', disc: 'Descuento', net: 'Neto', taxl: 'Sales tax', total: 'TOTAL', pay_online: 'Pagar en línea', print: 'Imprimir / guardar PDF', need316: 'Ejecute la migration 316 en Supabase para usar factura, link y comprobante.', terms: 'Solo gabinetes de fábrica. No incluye electrodomésticos, piedra/encimera ni instalación.' }
};
Object.assign(IV_TXT.pt, { need_folder: 'A invoice é feita por pasta. Em que pasta ficam estes pedidos? (ex.: Smith — Fase 1)', need_folder_btn: 'Colocar numa pasta' });
Object.assign(IV_TXT.en, { need_folder: 'Invoices are made per folder. Which folder do these orders go in? (e.g. Smith — Phase 1)', need_folder_btn: 'Put in a folder' });
Object.assign(IV_TXT.es, { need_folder: 'La factura se hace por carpeta. ¿En qué carpeta van estos pedidos? (ej.: Smith — Fase 1)', need_folder_btn: 'Poner en una carpeta' });
function ivT(k, v) { const L = IV_TXT[cxLang()] || IV_TXT.en; let t = L[k] != null ? L[k] : (IV_TXT.en[k] || k); Object.keys(v || {}).forEach((x) => { t = t.split('{' + x + '}').join(v[x]); }); return t; }
function cxInvBtns(o) {
  const s = cxState.scope || {};
  if (o.no_charge_type || !s.invOk || o.status === 'submitted') return '';
  const b = (cx, rot, extra) => '<button type="button" class="cx-mini' + (extra || '') + '" data-cx="' + cx + '" data-id="' + cEsc(o.id) + '">' + cEsc(rot) + '</button>';
  return '<span class="cx-ivb">' + b('inv', ivT('inv'))
    + (cxPodePagar(o) && !o.paid_at ? b('payopen', pyT('btn'), ' cx-mini-pay') : o.payment_link ? b('paylink', ivT('pay'), ' cx-mini-pay') : '') + (cxAdmin() ? b('setlink', o.payment_link ? '✎ Link' : ivT('link')) : '')
    + (o.receipt_path ? b('rcptview', ivT('rcpt_ok'), ' cx-mini-ok') : '') + (!o.paid_at && !cxSeller() ? b('rcpt', o.receipt_path ? '↻' : ivT('rcpt')) : '')
    // QuickBooks: admin cria a invoice lá e o link volta pro botão Pagar; pago = selo
    // 03/12: invoice do QuickBooks só pela PASTA (botão QB (n) na linha da pasta)
    + (o.qbo_paid_at ? '<span class="cx-paid" title="QuickBooks">' + cEsc(qbT('paid')) + '</span>'
      : (cxQbFalta(o) != null
        ? '<span class="cx-paid cx-paid-p" title="QuickBooks">' + cEsc(qbT('partial', { v: cMoney(cxQbFalta(o)) })) + '</span>' : ''))
    + '</span> ';
}
// ---------- QUICKBOOKS ONLINE (21/11, migration 318 + funções qbo-*) ----------
// Matt: "vamos fazer 1 e 2 então" — 1) invoice e link de pagamento do
// QuickBooks saindo daqui; 2) baixa automática quando o QuickBooks avisa que
// foi pago. Só admin aciona. Rodapé da aba Orders: "Connect QuickBooks" /
// situação; botão QB na linha (ou na barra de selecionados = invoice agrupada).
const QB_TXT = {
  pt: { connect: 'Conectar QuickBooks', conn_ok: 'QuickBooks: {c} ({e}) ✓', sync: '↻ Pagamentos do QuickBooks', group: 'Invoice no QuickBooks', paid: 'Pago ✓', partial: 'falta {v}',
    disc_q: 'O portal está conectado ao QuickBooks "{c}" ({e}).\n\nDesconectar? As invoices já criadas ficam lá; o portal só para de criar novas e de receber a baixa.', inv_q: 'Criar a invoice no QuickBooks para {n} pedido(s) de "{loja}", total {v}?\n\nO link de pagamento volta pro botão Pagar.', busy: 'Aguarde, o QuickBooks está respondendo…',
    done_new: 'Invoice {d} criada no QuickBooks. Total lá: {t}.', done_old: 'Esses pedidos já tinham a invoice {d} no QuickBooks. Total lá: {t}.', link_ok: 'Link de pagamento gravado no botão Pagar.', mismatch: 'ATENÇÃO: o total do QuickBooks ({t}) é diferente do total do portal ({p}). Normalmente é o tax calculado pelo QuickBooks — confira a invoice lá antes de mandar o link.',
    sync_done: '{n} invoice(s) conferida(s); {p} paga(s).', sync_none: 'Nenhum pedido com invoice do QuickBooks em aberto nesta lista.', back_ok: 'QuickBooks conectado.', back_err: 'Não conectou o QuickBooks: {m}', one_store: 'Os pedidos da pasta precisam ser da mesma loja (e nenhum sem loja). Troque a loja na coluna Store e tente de novo.' },
  en: { connect: 'Connect QuickBooks', conn_ok: 'QuickBooks: {c} ({e}) ✓', sync: '↻ QuickBooks payments', group: 'QuickBooks invoice', paid: 'Paid ✓', partial: '{v} due',
    disc_q: 'The portal is connected to QuickBooks "{c}" ({e}).\n\nDisconnect? Invoices already created stay there; the portal just stops creating new ones and receiving payments.', inv_q: 'Create the QuickBooks invoice for {n} order(s) of "{loja}", total {v}?\n\nThe payment link comes back to the Pay button.', busy: 'Please wait, QuickBooks is responding…',
    done_new: 'Invoice {d} created in QuickBooks. Total there: {t}.', done_old: 'These orders already had invoice {d} in QuickBooks. Total there: {t}.', link_ok: 'Payment link saved on the Pay button.', mismatch: 'WARNING: the QuickBooks total ({t}) differs from the portal total ({p}). Usually it is the tax computed by QuickBooks — check the invoice there before sending the link.',
    sync_done: '{n} invoice(s) checked; {p} paid.', sync_none: 'No order with an open QuickBooks invoice in this list.', back_ok: 'QuickBooks connected.', back_err: 'QuickBooks did not connect: {m}', one_store: 'The orders in the folder must belong to the same store (none without a store). Change the store in the Store column and try again.' },
  es: { connect: 'Conectar QuickBooks', conn_ok: 'QuickBooks: {c} ({e}) ✓', sync: '↻ Pagos de QuickBooks', group: 'Factura en QuickBooks', paid: 'Pagado ✓', partial: 'falta {v}',
    disc_q: 'El portal está conectado a QuickBooks "{c}" ({e}).\n\n¿Desconectar? Las facturas ya creadas quedan allí; el portal solo deja de crear nuevas y de recibir los pagos.', inv_q: '¿Crear la factura en QuickBooks para {n} pedido(s) de "{loja}", total {v}?\n\nEl link de pago vuelve al botón Pagar.', busy: 'Espere, QuickBooks está respondiendo…',
    done_new: 'Factura {d} creada en QuickBooks. Total allí: {t}.', done_old: 'Estos pedidos ya tenían la factura {d} en QuickBooks. Total allí: {t}.', link_ok: 'Link de pago guardado en el botón Pagar.', mismatch: 'ATENCIÓN: el total de QuickBooks ({t}) es distinto del total del portal ({p}). Normalmente es el tax calculado por QuickBooks — revise la factura allí antes de enviar el link.',
    sync_done: '{n} factura(s) revisada(s); {p} pagada(s).', sync_none: 'Ningún pedido con factura de QuickBooks abierta en esta lista.', back_ok: 'QuickBooks conectado.', back_err: 'No se conectó QuickBooks: {m}', one_store: 'Los pedidos de la carpeta deben ser de la misma tienda (ninguno sin tienda). Cambie la tienda en la columna Store e intente de nuevo.' }
};
function qbT(k, v) { const L = QB_TXT[cxLang()] || QB_TXT.en; let t = L[k] != null ? L[k] : (QB_TXT.en[k] || k); Object.keys(v || {}).forEach((x) => { t = t.split('{' + x + '}').join(v[x] == null ? '' : v[x]); }); return t; }
async function cxQbCall(fn, body) {
  const { data, error } = await supabaseClient.functions.invoke(fn, { body });
  if (error) {
    let msg = error.message || 'QuickBooks';
    if (error.context && typeof error.context.json === 'function') { try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) { /* genérica */ } }
    throw new Error(msg);
  }
  if (data && data.error) throw new Error(data.error);
  return data || {};
}
function cxQbFoot() {
  const s = cxState.scope;
  if (!s || !cxAdmin()) return '';
  // 05/12: dados de pagamento da fábrica (Zelle / wire) também aqui, sem precisar abrir um pedido
  const pcfg = (s.payOk ? '<button type="button" class="cx-link" data-cx="paycfg">' + cEsc(pcfgT().tit + ' (Zelle / wire)') + '</button>' : '')
    + (s.ncOk ? '<button type="button" class="cx-link" data-cx="nclist">' + cEsc(ncT('foot')) + '</button>' : '');
  if (s.qbo === undefined || !s.qbo) return pcfg; // em todas as abas (21/11: Matt não achou na aba All)
  return pcfg + (s.qbo.connected
    ? '<button type="button" class="cx-link" data-cx="qbconn">' + cEsc(qbT('conn_ok', { c: s.qbo.company_name || '—', e: s.qbo.environment || '' })) + '</button>'
      + '<button type="button" class="cx-link" data-cx="qbsync">' + cEsc(qbT('sync')) + '</button>'
    : '<button type="button" class="cx-link" data-cx="qbconn">' + cEsc(qbT('connect')) + '</button>');
}
async function cxQbAction(a, b) {
  const s = cxState.scope;
  if (!s || !(cxAdmin() || (a === 'qbgroup' && !cxSeller()))) return;
  if (cxState.qbBusy) return alert(qbT('busy'));
  if (a === 'qbgroup' && Array.isArray(b) && b.some((id) => { const o = s.orders.find((x) => x.id === id); return o && o.invoice_number && !o.qbo_invoice_id; })) {
    return alert({ pt: 'Esses pedidos já têm invoice cadastrada (feita direto no QuickBooks). Não vou criar outra.', es: 'Estos pedidos ya tienen factura registrada (hecha en QuickBooks). No se creará otra.' }[cxLang()] || 'These orders already have an invoice on file (made directly in QuickBooks). A new one will not be created.');
  }
  cxState.qbBusy = true;
  try {
    if (a === 'qbconn') {
      if (s.qbo && s.qbo.connected) {
        if (!confirm(qbT('disc_q', { c: s.qbo.company_name || '—', e: s.qbo.environment || '' }))) return;
        await cxQbCall('qbo-auth', { action: 'disconnect' });
        s.qbo = Object.assign({}, s.qbo, { connected: false, company_name: null });
        return mpRender();
      }
      const r = await cxQbCall('qbo-auth', { action: 'start' });
      if (r.url) window.location.href = r.url;
      return;
    }
    if (a === 'qbsync') {
      const ids = s.orders.filter((o) => !o._proj && o.qbo_invoice_id && !o.qbo_paid_at).map((o) => o.id);
      if (!ids.length) return alert(qbT('sync_none'));
      let n = 0, pagos = 0;
      for (let i = 0; i < ids.length; i += 60) {
        const r = await cxQbCall('qbo-invoice', { action: 'sync', order_ids: ids.slice(i, i + 60) });
        (r.invoices || []).forEach((inv) => {
          n++; if (!(Number(inv.balance) > 0)) pagos++;
          s.orders.forEach((o) => {
            if (o.qbo_invoice_id !== inv.invoice_id) return;
            o.qbo_balance = inv.balance;
            if (!(Number(inv.balance) > 0)) { o.qbo_paid_at = o.qbo_paid_at || new Date().toISOString(); o.paid_at = o.paid_at || o.qbo_paid_at; }
          });
        });
      }
      alert(qbT('sync_done', { n, p: pagos }));
      return mpRender();
    }
    // qbinv (um pedido) / qbgroup (b = lista de ids: os pedidos da pasta)
    const ids = Array.isArray(b) ? b : [b.getAttribute('data-id')];
    const ped = ids.map((id) => s.orders.find((o) => o.id === id)).filter(Boolean);
    if (!ped.length) return;
    const lojas = Array.from(new Set(ped.map((o) => o.account_id || '')));
    if (lojas.length !== 1 || !lojas[0]) return alert(qbT('one_store'));
    // 02/12: com invoice MANUAL a numeração é do QuickBooks — não emite a invoice do portal antes
    if (!CX_INVOICE_MANUAL) {
      // a invoice do portal primeiro (congela tax/total e dá o número INV-…)
      const st = await supabaseClient.rpc('order_stamp_invoice', { p_orders: ped.map((o) => o.id) });
      if (st.error) throw st.error;
      ((st.data && st.data.orders) || []).forEach((r) => { const o = s.orders.find((x) => x.id === r.id); if (o) { Object.assign(o, r, { invoice_number: st.data.invoice_number }); cxCalcTax(o, s); } });
    }
    // venda direta (429): a janela do cliente e do preço de venda já é a confirmação
    let direto = null;
    if (ped.some(cxEhDireta) && !ped.every((o) => o.qbo_invoice_id)) {
      direto = cxState.qbDireto || await cxVendaDireta(ped);
      if (!direto) return;
    }
    if (!direto && !cxState.qbConfirmado && !ped.every((o) => o.qbo_invoice_id) && !confirm(pvT('q', { n: ped.length, loja: cxStoreName(ped[0]), b: cMoney(cxBaseSum(ped)), tx: pyT('tax') + (ped.every((o) => o._ex) ? ' (' + pyT('exempt') + ')' : s.taxPct != null ? ' (' + s.taxPct + '%)' : ''), t: cMoney(ped.reduce((t, o) => t + (Number(o._tx) || 0), 0)), v: cMoney(ped.reduce((t, o) => t + (Number(o._it) || 0), 0)) }) + (cxAdmin() ? '' : pvT('q2')))) return mpRender();
    const r = await cxQbCall('qbo-invoice', Object.assign({ order_ids: ped.map((o) => o.id) }, direto ? { direct: { customer_id: direto.customer_id, sales: direto.sales } } : {}));
    if (direto) setTimeout(() => { cxState.scope = null; if (typeof mpLoad === 'function') mpLoad(); }, 0);   // relê venda, tax e total
    ped.forEach((o) => { o.qbo_invoice_id = r.invoice_id; o.qbo_doc_number = r.doc_number; if (r.doc_number) { o.invoice_number = r.doc_number; o.invoice_issued_at = o.invoice_issued_at || new Date().toISOString(); } o.qbo_balance = r.balance; if (r.link) o.payment_link = r.link; if (!(Number(r.balance) > 0) && r.existing) { o.qbo_paid_at = o.qbo_paid_at || new Date().toISOString(); } });
    cxSel().clear();
    mpRender();
    if (!cxAdmin()) return cxAbrePagamentoDepois(ped[0].id);   // 28/12: em vez do aviso com o total sem desconto
    const linhas = [qbT(r.existing ? 'done_old' : 'done_new', { d: r.doc_number || r.invoice_id, t: cMoney(r.total) })];
    if (r.link) linhas.push(qbT('link_ok')); else if (r.link_warning) linhas.push(r.link_warning);
    if (Math.abs((Number(r.total) || 0) - (Number(r.tax) || 0) - (Number(r.expected) || 0)) > 0.01) linhas.push('', qbT('mismatch', { t: cMoney(r.total), p: cMoney(r.expected) }));
    alert(linhas.join('\n'));
  } catch (e) {
    alert((e && e.message) || String(e));
  } finally {
    cxState.qbBusy = false;
  }
}
// volta da tela de autorização da Intuit: portal.html?qbo=connected | ?qbo=error&msg=…
(function cxQbVolta() {
  try {
    const u = new URL(location.href); const q = u.searchParams.get('qbo');
    if (!q) return;
    const msg = u.searchParams.get('msg') || '';
    u.searchParams.delete('qbo'); u.searchParams.delete('msg');
    history.replaceState(null, '', u.pathname + (u.searchParams.toString() ? '?' + u.searchParams.toString() : '') + u.hash);
    setTimeout(() => alert(q === 'connected' ? qbT('back_ok') : qbT('back_err', { m: msg })), 1500);
  } catch (e) { /* sem aviso */ }
})();
function cxSelBar() { return ''; } // 21/11: seleção por caixinha saiu (botões na linha da pasta)
async function cxSignedOpen(bucket, path) {
  const w = window.open('', '_blank');
  const { data, error } = await supabaseClient.storage.from(bucket).createSignedUrl(path, 600);
  if (error || !data) { if (w) w.close(); return alert((error && error.message) || 'link'); }
  if (w) w.location = data.signedUrl; else window.open(data.signedUrl, '_blank');
}
// ---------- INVOICE MANUAL (30/11) ----------
const IV_MAN_TXT = {
  pt: { man_none: 'A invoice deste pedido ainda não foi enviada pela fábrica.', man_up_q: 'Subir a invoice (PDF do QuickBooks) para {n} pedido(s)?', man_num: 'Número da invoice no QuickBooks (ex.: 1045):', man_ok: 'Invoice {n} anexada.', man_replace: 'Já tem invoice anexada. Abrir (OK) ou trocar o arquivo (Cancelar)?', man_pay: 'Invoice manual: a forma de pagamento com desconto está desligada. Mande o link de pagamento (+ Link) ou marque como pago.', man_off: 'Invoice manual ligada: a invoice no QuickBooks é criada por você lá.' },
  en: { man_none: 'The invoice for this order has not been sent by the factory yet.', man_up_q: 'Upload the invoice (QuickBooks PDF) for {n} order(s)?', man_num: 'QuickBooks invoice number (e.g. 1045):', man_ok: 'Invoice {n} attached.', man_replace: 'An invoice is already attached. Open it (OK) or replace the file (Cancel)?', man_pay: 'Manual invoice: payment method with discount is turned off. Send the payment link (+ Link) or mark as paid.', man_off: 'Manual invoice is on: create the QuickBooks invoice there yourself.' },
  es: { man_none: 'La fábrica todavía no envió la factura de este pedido.', man_up_q: '¿Subir la factura (PDF de QuickBooks) para {n} pedido(s)?', man_num: 'Número de la factura en QuickBooks (ej.: 1045):', man_ok: 'Factura {n} adjuntada.', man_replace: 'Ya hay una factura adjunta. ¿Abrirla (OK) o cambiar el archivo (Cancelar)?', man_pay: 'Factura manual: la forma de pago con descuento está apagada. Envíe el link de pago (+ Link) o marque como pagado.', man_off: 'Factura manual activada: cree la factura de QuickBooks allí.' }
};
Object.keys(IV_MAN_TXT).forEach((l) => { if (IV_TXT[l]) Object.assign(IV_TXT[l], IV_MAN_TXT[l]); });
async function cxInvoiceManual(ped, trocar) {
  const s = cxState.scope;
  const comPdf = ped.filter((o) => o.invoice_path);
  if (!cxAdmin()) {
    if (!comPdf.length) return alert(ivT('man_none'));
    const vistos = new Set();
    for (const o of comPdf) { if (vistos.has(o.invoice_path)) continue; vistos.add(o.invoice_path); await cxSignedOpen('order-invoices', o.invoice_path); }
    return;
  }
  // 03/12 (Matt: "clicando de novo deveria só abrir"): invoice já anexada = abre; trocar = ⋯ da pasta › Trocar invoice
  if (!trocar && comPdf.length && comPdf.length === ped.length) { const vistos = new Set(); for (const o of comPdf) { if (vistos.has(o.invoice_path)) continue; vistos.add(o.invoice_path); await cxSignedOpen('order-invoices', o.invoice_path); } return; }
  // 03/12: janela própria (número + PDF num passo só). O prompt()+input.click() perdia o clique
  // do usuário e o seletor de arquivo não abria na 1ª vez.
  document.getElementById('cx-invman')?.remove();
  const L = { pt: ['Invoice do QuickBooks', 'Número da invoice', 'PDF da invoice', 'Salvar', 'Cancelar', 'Escolha o PDF.', 'Salvando…'], es: ['Factura de QuickBooks', 'Número de la factura', 'PDF de la factura', 'Guardar', 'Cancelar', 'Elija el PDF.', 'Guardando…'] }[cxLang()] || ['QuickBooks invoice', 'Invoice number', 'Invoice PDF', 'Save', 'Cancel', 'Choose the PDF.', 'Saving…'];
  // 03/12 (Matt: "essa tax deve vir do QuickBooks; se divergir, vale a do QuickBooks"): o tax é digitado
  // da invoice do QuickBooks (total da invoice) e repartido pelos pedidos pelo valor base de cada um.
  const TX = { pt: ['Tax da invoice (como está no QuickBooks)', 'Valor base dos pedidos:', 'total:', 'Já tem PDF anexado — escolha outro só se for trocar.', 'Digite o tax da invoice do QuickBooks (0 se isento).'], es: ['Impuesto de la factura (como está en QuickBooks)', 'Valor base de los pedidos:', 'total:', 'Ya hay PDF adjunto — elija otro solo para cambiarlo.', 'Escriba el impuesto de la factura de QuickBooks (0 si exento).'] }[cxLang()] || ['Invoice tax (as on QuickBooks)', 'Orders base amount:', 'total:', 'A PDF is already attached — choose another only to replace it.', 'Enter the QuickBooks invoice tax (0 if exempt).'];
  const netDe = (o) => (o._n != null ? Number(o._n) : Number(cxBase(o)) || 0);
  const baseTot = Math.round(ped.reduce((t, o) => t + netDe(o), 0) * 100) / 100;
  const taxGravado = ped.every((o) => o.tax_amount != null) ? Math.round(ped.reduce((t, o) => t + Number(o.tax_amount), 0) * 100) / 100 : null;
  const ov = document.createElement('div');
  ov.id = 'cx-invman';
  ov.style.cssText = 'position:fixed;inset:0;z-index:5000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center';
  ov.innerHTML = '<div style="background:#fff;border-radius:10px;padding:20px 22px;width:min(440px,92vw);box-shadow:0 10px 40px rgba(0,0,0,.25);font-size:14px;color:#222">'
    + '<h3 style="margin:0 0 4px;font-size:17px">' + cEsc(L[0]) + '</h3>'
    + '<div style="color:#777;font-size:12px;margin-bottom:14px">' + cEsc(ivT('man_up_q', { n: ped.length })) + '</div>'
    + '<label style="display:block;font-weight:600;margin-bottom:4px">' + cEsc(L[1]) + '</label>'
    + '<input id="cx-invman-n" type="text" style="width:100%;box-sizing:border-box;padding:8px;border:1px solid #ccc;border-radius:6px;margin-bottom:12px" value="' + cEsc((ped.find((o) => o.invoice_number) || {}).invoice_number || '') + '">'
    + '<label style="display:block;font-weight:600;margin-bottom:4px">' + cEsc(L[2]) + '</label>'
    + '<input id="cx-invman-f" type="file" accept="application/pdf,.pdf,image/*" style="width:100%;margin-bottom:12px">'
    + (comPdf.length ? '<div style="color:#777;font-size:12px;margin:-8px 0 12px">' + cEsc(TX[3]) + '</div>' : '')
    + '<label style="display:block;font-weight:600;margin-bottom:4px">' + cEsc(TX[0]) + '</label>'
    + '<input id="cx-invman-t" type="number" step="0.01" min="0" value="' + (taxGravado != null ? taxGravado.toFixed(2) : '') + '" style="width:100%;box-sizing:border-box;padding:8px;border:1px solid #ccc;border-radius:6px;margin-bottom:4px;text-align:right">'
    + '<div style="color:#777;font-size:12px;margin-bottom:8px">' + cEsc(TX[1]) + ' <b>' + cEsc(cMoney(baseTot)) + '</b> · ' + cEsc(TX[2]) + ' <b id="cx-invman-tot">—</b></div>'
    + '<div id="cx-invman-err" style="color:#b3261e;font-size:12px;min-height:16px"></div>'
    + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">'
    + '<button type="button" id="cx-invman-c" class="cx-mini" style="color:#333;background:#fff;border:1px solid #ccc">' + cEsc(L[4]) + '</button>'
    + '<button type="button" id="cx-invman-s" class="cx-mini cx-mini-ok" style="color:#fff;background:#2f6f4f;border-color:#2f6f4f">' + cEsc(L[3]) + '</button></div></div>';
  document.body.appendChild(ov);
  const $ = (id) => document.getElementById(id);
  setTimeout(() => $('cx-invman-n') && $('cx-invman-n').focus(), 30);
  const totTx = () => { const v = $('cx-invman-t').value; $('cx-invman-tot').textContent = v === '' ? '—' : cMoney(Math.round((baseTot + Number(v)) * 100) / 100); };
  $('cx-invman-t').oninput = totTx; totTx();
  $('cx-invman-c').onclick = () => ov.remove();
  $('cx-invman-s').onclick = async () => {
    const num = String($('cx-invman-n').value || '').trim();
    const f = $('cx-invman-f').files && $('cx-invman-f').files[0];
    const tv = $('cx-invman-t').value;
    if (!f && !comPdf.length) { $('cx-invman-err').textContent = L[5]; return; }
    if (tv === '' || !(Number(tv) >= 0)) { $('cx-invman-err').textContent = TX[4]; return; }
    const btn = $('cx-invman-s'); btn.disabled = true; btn.textContent = L[6];
    try {
      let path = comPdf.length ? comPdf[0].invoice_path : null;
      if (f) {
      const nome = String(f.name || 'invoice.pdf').replace(/[^A-Za-z0-9._-]+/g, '_');
      path = ped[0].id + '/' + Date.now() + '-' + nome;
      const up = await supabaseClient.storage.from('order-invoices').upload(path, f, { contentType: f.type || 'application/pdf', upsert: false });
      if (up.error) throw up.error;
      }
      const agora = new Date().toISOString();
      const patch = { invoice_path: path, invoice_number: num || null, invoice_uploaded_at: agora };
      const { data, error } = await supabaseClient.from('orders').update(patch).in('id', ped.map((o) => o.id)).select('id');
      if (error) throw error;
      if (!data || !data.length) throw new Error('RLS');
      ped.forEach((o) => Object.assign(o, patch));
      // tax do QuickBooks repartido pelo valor base; o último leva o arredondamento. Grava pela RPC da 374 (congela).
      const taxTot = Math.round(Number(tv) * 100) / 100;
      let resto = taxTot;
      for (let i = 0; i < ped.length; i++) {
        const o = ped[i], net = netDe(o);
        const t = i === ped.length - 1 ? Math.round(resto * 100) / 100 : (baseTot > 0 ? Math.round(taxTot * net / baseTot * 100) / 100 : 0);
        resto -= t;
        const r = await supabaseClient.rpc('admin_set_order_values', { p_order: o.id, p_net: net, p_tax: t });
        if (r.error) throw new Error(/admin_set_order_values/.test(r.error.message || '') ? 'Rode a migration 374.' : r.error.message);
        Object.assign(o, r.data || {});
        o._n = Number(o.price_net_total); o._tx = Number(o.tax_amount); o._it = Number(o.invoice_total); o._ex = Number(o.tax_amount) === 0;
      }
      ov.remove();
      mpRender();
    } catch (e) { $('cx-invman-err').textContent = (e && e.message) || String(e); btn.disabled = false; btn.textContent = L[3]; }
  };
}
async function cxInvoice(ids) {
  const s = cxState.scope;
  if (!s || !ids.length) return;
  if (!s.invOk) return alert(ivT('need316'));
  const ped = ids.map((id) => s.orders.find((o) => o.id === id)).filter(Boolean);
  const semEscolha = ped.find(cxFaltaEscolher);
  if (semEscolha) { cxPayCss(); return cxPayOpen(semEscolha.id); }   // 28/12: a invoice do QuickBooks ainda está sem o desconto
  if (ped.length === 1 && ped[0].invoice_path) return cxSignedOpen('order-invoices', ped[0].invoice_path); // PDF do QuickBooks subido no ERP
  // invoice criada pelo QuickBooks (sem PDF subido): abre a invoice do QuickBooks (link de pagamento)
  if (CX_INVOICE_MANUAL && !ped.some((o) => o.invoice_path) && ped.every((o) => o.qbo_invoice_id)) {
    const lk = (ped.find((o) => o.payment_link) || {}).payment_link;
    if (lk) return window.open(lk, '_blank');
  }
  if (CX_INVOICE_MANUAL) return cxInvoiceManual(ped);
  const w = window.open('', '_blank');
  try {
    const { data, error } = await supabaseClient.rpc('order_stamp_invoice', { p_orders: ped.map((o) => o.id) });
    if (error) throw error;
    (data && data.orders || []).forEach((r) => { const o = s.orders.find((x) => x.id === r.id); if (o) { Object.assign(o, r, { invoice_number: data.invoice_number }); cxCalcTax(o, s); } });
    const { data: itens } = await supabaseClient.from('order_items').select('order_id, module_name, quantity, total_price').in('order_id', ped.map((o) => o.id));
    const acc = (s.accounts || []).find((a) => a.id === ped[0].account_id) || {};
    const E = cEsc;
    const linhas = ped.map((o) => {
      const its = (itens || []).filter((it) => it.order_id === o.id);
      const num = Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : '—';
      return '<tr class="o"><td colspan="3"><b>' + E(ivT('order')) + ' ' + num + '</b> · ' + E(ivT('po')) + ' ' + E(o.po_name || '—') + (o.room_name ? ' · ' + E(o.room_name) : '') + '</td></tr>'
        + its.map((it) => '<tr><td>' + E(it.module_name || '') + '</td><td class="r">' + (it.quantity || 1) + '</td><td class="r">' + E(cMoney(it.total_price)) + '</td></tr>').join('');
    }).join('');
    const sum = (k) => ped.reduce((t, o) => t + (Number(o[k]) || 0), 0);
    const net = ped.reduce((t, o) => t + (o._n != null ? o._n : (o._l || 0)), 0);
    const links = Array.from(new Set(ped.map((o) => o.payment_link).filter(Boolean)));
    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + E(data.invoice_number) + '</title><style>'
      + 'body{font-family:Inter,Arial,sans-serif;color:#222;max-width:820px;margin:32px auto;padding:0 24px}h1{letter-spacing:.08em;margin:0}table{width:100%;border-collapse:collapse;margin-top:18px;font-size:13px}td,th{padding:6px 8px;border-bottom:1px solid #eee;text-align:left}.r{text-align:right}tr.o td{background:#f6f2ec;border-bottom:0;padding-top:10px}'
      + '.top{display:flex;justify-content:space-between;gap:24px}.muted{color:#777;font-size:12px}.tot td{border:0;padding:3px 8px}.tot .g td{font-size:16px;font-weight:700;border-top:2px solid #222;padding-top:8px}.pay{display:inline-block;margin-top:16px;background:#8a4b1c;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:700}@media print{.np{display:none}}</style></head><body>'
      + '<div class="np" style="text-align:right"><button onclick="print()">' + E(ivT('print')) + '</button></div>'
      + '<div class="top"><div><h1>' + E(ivT('title')) + '</h1><div class="muted">Legno Home · sales@legnocabinets.com · +1 (352) 988-8801</div></div>'
      + '<div class="r"><b>' + E(data.invoice_number) + '</b><br><span class="muted">' + E(ivT('date')) + ': ' + E(new Date().toLocaleDateString('en-US')) + '</span></div></div>'
      + '<p><span class="muted">' + E(ivT('bill')) + '</span><br><b>' + E(acc.legal_name || acc.trade_name || cxStoreName(ped[0])) + '</b>' + (acc.legal_name && acc.trade_name && acc.trade_name !== acc.legal_name ? ' (' + E(acc.trade_name) + ')' : '')
      + (acc.billing_city ? '<br>' + E(acc.billing_city + (acc.billing_state ? ', ' + acc.billing_state : '')) : '') + (acc.phone ? '<br>' + E(acc.phone) : '') + '</p>'
      + '<table><thead><tr><th>' + E(ivT('item')) + '</th><th class="r">' + E(ivT('qty')) + '</th><th class="r">' + E(ivT('amount')) + '</th></tr></thead><tbody>' + linhas + '</tbody></table>'
      + '<table class="tot" style="width:320px;margin-left:auto"><tr><td>' + E(ivT('sub')) + '</td><td class="r">' + E(cMoney(sum('_l'))) + '</td></tr>'
      + '<tr><td>' + E(ivT('disc')) + '</td><td class="r">−' + E(cMoney(sum('_l') - net)) + '</td></tr>'
      + '<tr><td>' + E(ivT('net')) + '</td><td class="r">' + E(cMoney(net)) + '</td></tr>'
      // desconto de pagamento (Zelle / antecipado — migration 330): linha própria, antes do tax
      + (sum('pay_discount_amount') > 0 ? '<tr><td>' + E(pyT('inv_line', { p: ped.every((o) => Number(o.pay_discount_pct) === Number(ped[0].pay_discount_pct)) ? Number(ped[0].pay_discount_pct) : '…' })) + '</td><td class="r">−' + E(cMoney(sum('pay_discount_amount'))) + '</td></tr>' : '')
      + '<tr><td>' + E(ivT('taxl')) + (ped.every((o) => cxState.scope && cxIsento(o, cxState.scope)) ? ' (' + E(ivT('exempt')) + ')' : ped[0].tax_pct != null ? ' (' + ped[0].tax_pct + '%)' : '') + '</td><td class="r">' + E(cMoney(sum('tax_amount'))) + '</td></tr>'
      + '<tr class="g"><td>' + E(ivT('total')) + '</td><td class="r">' + E(cMoney(sum('invoice_total'))) + '</td></tr></table>'
      + (ped.some((o) => o.pay_plan === 'split') ? '<p style="margin-top:14px"><b>' + E(pyT('inv_split', { a: cMoney(Math.round(sum('invoice_total') * 50) / 100), b: cMoney(Math.round((sum('invoice_total') - Math.round(sum('invoice_total') * 50) / 100) * 100) / 100) })) + '</b></p>' : '')
      + (ped.some((o) => o.pay_method === 'wire') && (cxState.scope.payTerms || {}).wire_info ? '<p style="margin-top:16px;white-space:pre-wrap"><b>Wire:</b>\n' + E(cxState.scope.payTerms.wire_info) + '\nmemo <b>' + E(data.invoice_number) + '</b></p>' : '')
      + (ped.some((o) => o.pay_method === 'zelle') && cxPayTerms().to ? '<p style="margin-top:16px"><b>Zelle:</b> ' + E(cxPayTerms().to) + (cxPayTerms().name ? ' (' + E(cxPayTerms().name) + ')' : '') + ' · memo <b>' + E(data.invoice_number) + '</b></p>' : '')
      + (ped.some((o) => o.pay_method === 'zelle' || o.pay_method === 'wire') ? '' : links.map((l) => '<a class="pay np" href="' + E(l) + '" target="_blank" rel="noopener">' + E(ivT('pay_online')) + '</a> ').join(''))
      + '<p class="muted" style="margin-top:28px">' + E(ivT('terms')) + '</p></body></html>';
    if (w) { w.document.open(); w.document.write(html); w.document.close(); }
    cxSel().clear();
    mpRender();
  } catch (e) {
    if (w) w.close();
    alert((e && e.message) || String(e));
  }
}
async function cxUploadReceipt(id) {
  const s = cxState.scope; const o = s && s.orders.find((x) => x.id === id);
  if (!o) return;
  if (!s.invOk) return alert(ivT('need316'));
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*,application/pdf';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    try {
      const path = id + '/' + Date.now() + '-' + f.name.replace(/[^\w.\-]+/g, '_');
      const up = await supabaseClient.storage.from('order-receipts').upload(path, f, { upsert: false, contentType: f.type || undefined });
      if (up.error) throw up.error;
      const r = await supabaseClient.rpc('order_attach_receipt', { p_order: id, p_path: path });
      if (r.error) throw r.error;
      o.receipt_path = path; o.receipt_uploaded_at = new Date().toISOString();
      mpRender(); alert(ivT('rcpt_sent'));
    } catch (e) { alert((e && e.message) || String(e)); }
  };
  inp.click();
}
// ============================================================
// PAGAMENTO DO PEDIDO — Zelle / link, com desconto na invoice (22/11/2026, migration 330)
// ============================================================
// Matt: "ativar botão fazer pagamento — zelle 3% desconto, pagamento antecipado
// mais 3%. aí dar desconto na invoice e seguir com pagamento... vou precisar um
// link de pagamento, hoje mais da metade paga dessa forma, deixa preparado, mas
// já tive problema com quickbooks em conta nova" (o QuickBooks segurou um
// pagamento por 6 meses). Por isso: o dinheiro NÃO passa por intermediário
// nenhum por padrão (Zelle direto na conta), e o link de pagamento é só um
// endereço que a fábrica cola no pedido (qualquer provedor) — nada aqui depende
// do QuickBooks nem de Stripe.
//
// Botão "Pay" (data-cx="payopen") na coluna Pagamento e no ▾ → janela #cx-pay:
//   * escolha Zelle (−z%) ou Link de pagamento (sem o desconto do Zelle);
//   * antecipado (+e%) entra sozinho enquanto a produção NÃO foi liberada;
//   * a tela mostra a prévia; a CONTA QUE VALE é a da RPC order_choose_payment
//     (desconto sobre o líquido, tax recalculado, total da invoice corrigido);
//   * Zelle: mostra pra onde mandar + "Anexar comprovante" (o de sempre); a
//     FÁBRICA confere e marca como pago (admin: "Marcar como pago" aqui).
// Invoice com vários pedidos: a escolha vale pra todos os pedidos da invoice.
// Vendedor não vê (valores de fábrica). Sem a 330: s.payOk = false e tudo fica
// como antes (botão Pay abre o link direto).
// Liberar produção de pedido NÃO pago que tinha o desconto de antecipado: o
// portal avisa e refaz a conta sem os e% (cxAdminRelease).
const PY_TXT = {
  pt: { btn: 'Pagar', title: 'Pagamento', order: 'Pedido', how: 'Como você vai pagar?', zelle: 'Zelle', zelle_sub: '{p}% de desconto · cai direto na conta, sem intermediário', link: 'Link de pagamento', link_sub: 'cartão ou banco, pelo link enviado pela fábrica · sem o desconto do Zelle', link_none: 'A fábrica ainda não colocou um link de pagamento neste pedido.',
    net: 'Líquido de fábrica', d_zelle: 'Desconto Zelle ({p}%)', d_early: 'Desconto pagamento antecipado ({p}%)', early_no: 'Pagamento antecipado: não vale mais — a produção já foi liberada.', early_yes: 'Vale enquanto a produção não for liberada: pague e envie o comprovante antes.', tax: 'Sales tax', exempt: 'isento', total: 'Total a pagar',
    confirm: 'Confirmar forma de pagamento', saving: 'Calculando…', chosen: 'Forma escolhida: {m}. Total da invoice: {t}.', close: 'Fechar', zto: 'Envie o Zelle para', zmemo: 'Na mensagem do Zelle escreva', zto_none: 'A fábrica ainda não cadastrou os dados do Zelle. Fale com a fábrica antes de enviar.', attach: 'Anexar comprovante', attached: 'Comprovante enviado ✓ — a fábrica confere e dá a baixa.', open_link: 'Abrir o link de pagamento ↗', see_inv: 'Ver invoice',
    paid: 'Este pedido já consta como PAGO.', mark_paid: 'Marcar como pago', unmark: 'Desfazer pago', mark_q: 'Marcar o pedido {n} como PAGO?\n\nConfira antes se o dinheiro entrou na conta.', unmark_q: 'Tirar a marca de PAGO do pedido {n}?', terms: '✎ Condições', t_z: 'Desconto do Zelle (%):', t_e: 'Desconto do pagamento antecipado (%):', t_to: 'Zelle da fábrica (e-mail ou telefone):', t_name: 'Nome que aparece no Zelle:', clear: 'Tirar forma de pagamento e desconto', clear_q: 'Tirar a forma de pagamento e o desconto deste pedido? A invoice volta ao valor cheio.',
    qbo_warn: 'Invoice no QuickBooks: ao confirmar, o desconto entra lá sozinho (linha "Payment discount").', need330: 'Falta rodar a migration 330 no Supabase pra usar o pagamento com desconto.', rel_warn: 'ATENÇÃO: este pedido tem desconto de pagamento antecipado ({p}%) e ainda NÃO consta como pago. Liberando a produção agora, esse desconto sai da invoice.\n\nSe o pagamento já entrou, cancele e marque como pago primeiro (botão Pagar).', inv_line: 'Desconto de pagamento ({p}%)', several: '{n} pedidos nesta invoice' },
  en: { btn: 'Pay', title: 'Payment', order: 'Order', how: 'How will you pay?', zelle: 'Zelle', zelle_sub: '{p}% discount · goes straight to the bank account, no intermediary', link: 'Payment link', link_sub: 'card or bank, through the link sent by the factory · no Zelle discount', link_none: 'The factory has not added a payment link to this order yet.',
    net: 'Factory net', d_zelle: 'Zelle discount ({p}%)', d_early: 'Early payment discount ({p}%)', early_no: 'Early payment: no longer available — production was already released.', early_yes: 'Valid while production is not released: pay and send the receipt first.', tax: 'Sales tax', exempt: 'exempt', total: 'Total to pay',
    confirm: 'Confirm payment method', saving: 'Calculating…', chosen: 'Method chosen: {m}. Invoice total: {t}.', close: 'Close', zto: 'Send the Zelle to', zmemo: 'In the Zelle memo write', zto_none: 'The factory has not registered its Zelle details yet. Contact the factory before sending.', attach: 'Attach receipt', attached: 'Receipt sent ✓ — the factory checks it and marks the order as paid.', open_link: 'Open the payment link ↗', see_inv: 'View invoice',
    paid: 'This order is already marked as PAID.', mark_paid: 'Mark as paid', unmark: 'Undo paid', mark_q: 'Mark order {n} as PAID?\n\nCheck first that the money reached the account.', unmark_q: 'Remove the PAID mark from order {n}?', terms: '✎ Terms', t_z: 'Zelle discount (%):', t_e: 'Early payment discount (%):', t_to: 'Factory Zelle (e-mail or phone):', t_name: 'Name shown on Zelle:', clear: 'Remove payment method and discount', clear_q: 'Remove the payment method and discount from this order? The invoice goes back to the full amount.',
    qbo_warn: 'QuickBooks invoice: when you confirm, the discount is added there automatically ("Payment discount" line).', need330: 'Migration 330 must be run in Supabase to use payment with discount.', rel_warn: 'WARNING: this order has the early payment discount ({p}%) and is NOT marked as paid yet. Releasing production now removes that discount from the invoice.\n\nIf the payment already arrived, cancel and mark it as paid first (Pay button).', inv_line: 'Payment discount ({p}%)', several: '{n} orders on this invoice' },
  es: { btn: 'Pagar', title: 'Pago', order: 'Pedido', how: '¿Cómo va a pagar?', zelle: 'Zelle', zelle_sub: '{p}% de descuento · llega directo a la cuenta, sin intermediario', link: 'Link de pago', link_sub: 'tarjeta o banco, por el link enviado por la fábrica · sin el descuento de Zelle', link_none: 'La fábrica aún no puso un link de pago en este pedido.',
    net: 'Neto de fábrica', d_zelle: 'Descuento Zelle ({p}%)', d_early: 'Descuento pago anticipado ({p}%)', early_no: 'Pago anticipado: ya no aplica — la producción ya fue liberada.', early_yes: 'Vale mientras la producción no sea liberada: pague y envíe el comprobante antes.', tax: 'Sales tax', exempt: 'exento', total: 'Total a pagar',
    confirm: 'Confirmar forma de pago', saving: 'Calculando…', chosen: 'Forma elegida: {m}. Total de la factura: {t}.', close: 'Cerrar', zto: 'Envíe el Zelle a', zmemo: 'En el mensaje del Zelle escriba', zto_none: 'La fábrica aún no registró los datos de Zelle. Contacte a la fábrica antes de enviar.', attach: 'Adjuntar comprobante', attached: 'Comprobante enviado ✓ — la fábrica lo verifica y registra el pago.', open_link: 'Abrir el link de pago ↗', see_inv: 'Ver factura',
    paid: 'Este pedido ya figura como PAGADO.', mark_paid: 'Marcar como pagado', unmark: 'Deshacer pagado', mark_q: '¿Marcar el pedido {n} como PAGADO?\n\nVerifique antes que el dinero llegó a la cuenta.', unmark_q: '¿Quitar la marca de PAGADO del pedido {n}?', terms: '✎ Condiciones', t_z: 'Descuento de Zelle (%):', t_e: 'Descuento de pago anticipado (%):', t_to: 'Zelle de la fábrica (e-mail o teléfono):', t_name: 'Nombre que aparece en Zelle:', clear: 'Quitar forma de pago y descuento', clear_q: '¿Quitar la forma de pago y el descuento de este pedido? La factura vuelve al valor completo.',
    qbo_warn: 'Factura en QuickBooks: al confirmar, el descuento se agrega allí automáticamente (línea "Payment discount").', need330: 'Falta ejecutar la migration 330 en Supabase para usar el pago con descuento.', rel_warn: 'ATENCIÓN: este pedido tiene el descuento de pago anticipado ({p}%) y aún NO figura como pagado. Al liberar la producción ahora, ese descuento sale de la factura.\n\nSi el pago ya llegó, cancele y márquelo como pagado primero (botón Pagar).', inv_line: 'Descuento de pago ({p}%)', several: '{n} pedidos en esta factura' }
};
// 22/11 (migration 333): plano TOTAL × 50/50, wire, "link" passa a se chamar QuickBooks
Object.assign(PY_TXT.pt, {
  list: 'Valor de tabela', d_fab: 'Desconto de fábrica ({p}%)',
  plan_h: '1. Quanto você paga agora?', how: '2. Como você vai pagar?',
  frisa: 'ATENÇÃO: o desconto de {p}% é só pra quem paga o pedido INTEIRO, de uma vez, ANTES de receber. No plano 50% + 50% NÃO tem esse desconto.',
  frisa_tarde: 'A produção deste pedido já foi liberada: o desconto de {p}% de pagamento total antecipado não vale mais.',
  plan_full: 'Pagamento total antecipado', plan_full_sub: '100% agora, de uma vez', plan_full_late: '100% agora · sem o desconto (produção já liberada)',
  plan_split: '50% de entrada + 50% antes de carregar', plan_split_sub: 'sem o desconto de pagamento total',
  zelle_sub: 'direto na conta, sem intermediário · envie o comprovante',
  wire: 'Wire (transferência bancária)', wire_sub: 'envie o comprovante · pode levar alguns dias úteis pra entrar na conta da fábrica',
  link: 'QuickBooks (cartão, PayPal, Venmo)', link_sub: 'cartão, débito em conta (ACH), PayPal ou Venmo, pelo link da invoice · sem desconto de forma de pagamento', link_none: 'A fábrica ainda não colocou o link do QuickBooks neste pedido.',
  d_zelle: 'Desconto Zelle / Wire ({p}%)', d_early: 'Desconto pagamento total antecipado ({p}%)',
  dep_now: 'Entrada (50%) — agora', dep_later: 'Saldo (50%) — antes de carregar',
  wto: 'Dados pra enviar o wire', wto_none: 'A fábrica ainda não cadastrou os dados do wire. Fale com a fábrica antes de enviar.',
  wire_slow: 'O wire pode demorar pra entrar na conta. A baixa (e o que depende dela) só acontece quando o dinheiro entrar — envie com antecedência.',
  dep: 'Marcar entrada paga', undep: 'Desfazer entrada', dep_q: 'Marcar a ENTRADA (50%) do pedido {n} como paga?\n\nConfira antes se o dinheiro entrou na conta.', undep_q: 'Tirar a marca de entrada paga do pedido {n}?',
  wire_edit: '✎ Dados do wire', wire_q: 'Dados bancários pro wire (banco, routing, conta, beneficiário). Separe as linhas com " | ":',
  need333: 'Falta rodar a migration 333 no Supabase pra usar o plano 50/50 e o wire.',
  rel_dep_q: 'Este pedido está no plano 50% + 50% e a ENTRADA ainda não está marcada como paga.\n\nLiberar a produção mesmo assim?',
  inv_split: 'Plano: 50% de entrada ({a}) + 50% antes de carregar ({b}).'
});
Object.assign(PY_TXT.en, {
  list: 'List price', d_fab: 'Factory discount ({p}%)',
  plan_h: '1. How much do you pay now?', how: '2. How will you pay?',
  frisa: 'IMPORTANT: the {p}% discount is only for paying the FULL order at once, IN ADVANCE. The 50% + 50% plan does NOT get this discount.',
  frisa_tarde: 'Production of this order has already been released: the {p}% full-payment discount no longer applies.',
  plan_full: 'Full payment in advance', plan_full_sub: '100% now, in a single payment', plan_full_late: '100% now · no discount (production already released)',
  plan_split: '50% deposit + 50% before loading', plan_split_sub: 'no full-payment discount',
  zelle_sub: 'straight to the account, no intermediary · send the receipt',
  wire: 'Wire transfer', wire_sub: 'send the receipt · may take a few business days to reach the factory account',
  link: 'QuickBooks (card, PayPal, Venmo)', link_sub: 'card, bank (ACH), PayPal or Venmo, through the invoice link · no payment-method discount', link_none: 'The factory has not added the QuickBooks link to this order yet.',
  d_zelle: 'Zelle / Wire discount ({p}%)', d_early: 'Full payment in advance discount ({p}%)',
  dep_now: 'Deposit (50%) — now', dep_later: 'Balance (50%) — before loading',
  wto: 'Wire instructions', wto_none: 'The factory has not registered the wire details yet. Contact the factory before sending.',
  wire_slow: 'A wire can take time to arrive. The payment is only confirmed when the money reaches the account — send it in advance.',
  dep: 'Mark deposit paid', undep: 'Undo deposit', dep_q: 'Mark the DEPOSIT (50%) of order {n} as paid?\n\nCheck first that the money reached the account.', undep_q: 'Remove the deposit-paid mark from order {n}?',
  wire_edit: '✎ Wire details', wire_q: 'Bank details for the wire (bank, routing, account, beneficiary). Separate lines with " | ":',
  need333: 'Migration 333 must be run in Supabase to use the 50/50 plan and wire.',
  rel_dep_q: 'This order is on the 50% + 50% plan and the DEPOSIT is not marked as paid yet.\n\nRelease production anyway?',
  inv_split: 'Plan: 50% deposit ({a}) + 50% before loading ({b}).'
});
Object.assign(PY_TXT.es, {
  list: 'Precio de lista', d_fab: 'Descuento de fábrica ({p}%)',
  plan_h: '1. ¿Cuánto paga ahora?', how: '2. ¿Cómo va a pagar?',
  frisa: 'ATENCIÓN: el descuento de {p}% es solo para quien paga el pedido COMPLETO, de una vez, POR ANTICIPADO. En el plan 50% + 50% NO hay ese descuento.',
  frisa_tarde: 'La producción de este pedido ya fue liberada: el descuento de {p}% por pago total anticipado ya no aplica.',
  plan_full: 'Pago total anticipado', plan_full_sub: '100% ahora, en un solo pago', plan_full_late: '100% ahora · sin descuento (producción ya liberada)',
  plan_split: '50% de anticipo + 50% antes de cargar', plan_split_sub: 'sin el descuento de pago total',
  zelle_sub: 'directo a la cuenta, sin intermediario · envíe el comprobante',
  wire: 'Wire (transferencia bancaria)', wire_sub: 'envíe el comprobante · puede tardar algunos días hábiles en llegar a la cuenta de la fábrica',
  link: 'QuickBooks (tarjeta, PayPal, Venmo)', link_sub: 'tarjeta, débito bancario (ACH), PayPal o Venmo, por el enlace de la factura · sin descuento por forma de pago', link_none: 'La fábrica aún no puso el enlace de QuickBooks en este pedido.',
  d_zelle: 'Descuento Zelle / Wire ({p}%)', d_early: 'Descuento pago total anticipado ({p}%)',
  dep_now: 'Anticipo (50%) — ahora', dep_later: 'Saldo (50%) — antes de cargar',
  wto: 'Datos para enviar el wire', wto_none: 'La fábrica aún no registró los datos del wire. Hable con la fábrica antes de enviar.',
  wire_slow: 'El wire puede tardar en llegar. El pago solo se confirma cuando el dinero entra en la cuenta — envíelo con anticipación.',
  dep: 'Marcar anticipo pagado', undep: 'Deshacer anticipo', dep_q: '¿Marcar el ANTICIPO (50%) del pedido {n} como pagado?\n\nVerifique antes que el dinero entró en la cuenta.', undep_q: '¿Quitar la marca de anticipo pagado del pedido {n}?',
  wire_edit: '✎ Datos del wire', wire_q: 'Datos bancarios para el wire (banco, routing, cuenta, beneficiario). Separe las líneas con " | ":',
  need333: 'Falta ejecutar la migration 333 en Supabase para usar el plan 50/50 y el wire.',
  rel_dep_q: 'Este pedido está en el plan 50% + 50% y el ANTICIPO aún no está marcado como pagado.\n\n¿Liberar la producción igual?',
  inv_split: 'Plan: 50% de anticipo ({a}) + 50% antes de cargar ({b}).'
});
Object.assign(PY_TXT.pt, { open_dep: 'Pagar a entrada (50%)', open_bal: 'Pagar o saldo (50%)', pick_lock: 'ATENÇÃO: este pedido ainda NÃO está todo pago (falta {f}).\n\nLiberar a coleta mesmo assim?' });
Object.assign(PY_TXT.en, { open_dep: 'Pay the deposit (50%)', open_bal: 'Pay the balance (50%)', pick_lock: 'WARNING: this order is NOT fully paid yet ({f} missing).\n\nRelease pickup anyway?' });
Object.assign(PY_TXT.es, { open_dep: 'Pagar el anticipo (50%)', open_bal: 'Pagar el saldo (50%)', pick_lock: 'ATENCIÓN: este pedido aún NO está todo pagado (falta {f}).\n\n¿Liberar la recogida igual?' });
function pyT(k, v) { const L = PY_TXT[cxLang()] || PY_TXT.en; let t = L[k] != null ? L[k] : (PY_TXT.en[k] || k); Object.keys(v || {}).forEach((x) => { t = t.split('{' + x + '}').join(v[x] == null ? '' : String(v[x])); }); return t; }
// 28/12 (invoice 878, Yenid pagou o valor visto ANTES de escolher o pagamento; Matt: "devemos deixar isso
// mais claro, e sempre mostrar a tax"): quem paga só vê "valor a enviar" depois de escolher plano e forma.
const PV_TXT = {
  pt: { q: 'Criar a invoice de {n} pedido(s) de "{loja}"?\n\nValor dos pedidos: {b}\n{tx}: {t}\nTotal sem desconto de pagamento: {v}', q2: '\n\nNÃO PAGUE AINDA: na próxima tela você escolhe como pagar, o desconto entra e aparece o valor certo.', first: 'Escolha como pagar para ver o valor certo', note: 'sem desc. de pagamento', only: 'Só pague depois de confirmar: o valor a enviar e os dados aparecem aqui em seguida.', prev: 'Total com esta escolha', send: 'VALOR A PAGAR AGORA', zero: 'O QuickBooks está com tax zero nesta invoice e a loja não tem tax exemption válido no portal. Confira no QuickBooks.' },
  en: { q: 'Create the invoice for {n} order(s) of "{loja}"?\n\nOrder amount: {b}\n{tx}: {t}\nTotal before payment discount: {v}', q2: '\n\nDO NOT PAY YET: on the next screen you choose how to pay, the discount is applied and you see the correct amount.', first: 'Choose how to pay to see the correct amount', note: 'before payment discount', only: 'Pay only after you confirm: the amount to send and the payment details appear here next.', prev: 'Total with this choice', send: 'AMOUNT TO PAY NOW', zero: 'QuickBooks shows zero tax on this invoice and the store has no valid tax exemption in the portal. Check it in QuickBooks.' },
  es: { q: '¿Crear la factura de {n} pedido(s) de "{loja}"?\n\nValor de los pedidos: {b}\n{tx}: {t}\nTotal sin descuento de pago: {v}', q2: '\n\nNO PAGUE TODAVÍA: en la próxima pantalla elige cómo pagar, se aplica el descuento y aparece el valor correcto.', first: 'Elija cómo pagar para ver el valor correcto', note: 'sin desc. de pago', only: 'Pague solo después de confirmar: el valor a enviar y los datos aparecen aquí a continuación.', prev: 'Total con esta opción', send: 'VALOR A PAGAR AHORA', zero: 'QuickBooks tiene tax cero en esta factura y la tienda no tiene tax exemption válido en el portal. Revíselo en QuickBooks.' }
};
function pvT(k, v) { let t = (PV_TXT[cxLang()] || PV_TXT.en)[k] || PV_TXT.en[k] || k; Object.keys(v || {}).forEach((x) => { t = t.split('{' + x + '}').join(String(v[x])); }); return t; }
// invoice do QuickBooks sem forma de pagamento escolhida e sem nada pago (só pra quem paga; admin vê tudo)
function cxFaltaEscolher(o) { return !!(o && !cxAdmin() && !cxSeller() && o.qbo_invoice_id && !o.pay_method && !o.paid_at && !o.qbo_paid_at && !(cxPagoDe(o) > 0.005) && cxPodePagar(o)); }
function cxNotaEscolher(lista) { return (lista || []).some(cxFaltaEscolher) ? '<div class="cx-dnote">' + cEsc(pvT('note')) + '</div>' : ''; }
// abre a janela Pagar assim que a Central terminar de reler o pedido recém-faturado
function cxAbrePagamentoDepois(id) {
  let n = 0;
  const t = setInterval(() => {
    const s = cxState.scope, o = s && s.payOk && (s.orders || []).find((x) => x.id === id);
    if (o && o.qbo_invoice_id) { clearInterval(t); cxPayCss(); cxPayOpen(id); } else if (++n > 80) clearInterval(t);
  }, 500);
}
function cxPayTerms() { const t = (cxState.scope || {}).payTerms || {}; return { z: t.zelle_pct != null ? Number(t.zelle_pct) : 3, e: t.early_pct != null ? Number(t.early_pct) : 3, to: t.zelle_to || '', name: t.zelle_name || '' }; }
function cxPodePagar(o) { const s = cxState.scope || {}; if (CX_INVOICE_MANUAL && !cxAdmin() && !(o && o.qbo_invoice_id)) return false; // 02/12: com invoice do QuickBooks o dealer escolhe a forma de pagamento
 return !!(o && !o._proj && s.invOk && s.payOk && o.status !== 'submitted' && !cxSeller() && (cxAdmin() || o.client_user_id === cxMe() || (s.team && s.team[o.client_user_id]))); }
// todos os pedidos da mesma invoice (a escolha vale pra invoice inteira)
function cxPayGrupo(o) { const s = cxState.scope; return o.invoice_number ? s.orders.filter((x) => !x._proj && x.invoice_number === o.invoice_number) : [o]; }
// Líquido de fábrica pra prévia do pagamento. Com invoice já emitida, o número que VALE é o do banco
// (invoice_total − tax + desconto de pagamento = o líquido que a RPC usou). Sem isso a prévia usava o
// desconto do PERFIL de quem olha (22/11: perfil 57% × loja 60% → prévia $64,32, banco $59,83).
function cxPayNet(o) {
  if (o.invoice_issued_at && o.invoice_total != null) {
    const n = Math.round(((Number(o.invoice_total) || 0) - (Number(o.tax_amount) || 0) + (Number(o.pay_discount_amount) || 0)) * 100) / 100;
    if (n > 0) return n;
  }
  return o._n != null ? Number(o._n) : (Number(o._l) || 0);
}
// prévia na tela (mesma conta da RPC order_choose_payment, migrations 330/331/333)
// metodo: 'zelle' | 'wire' | 'link' (QuickBooks). plano: 'full' (tudo antes da produção) | 'split' (50% + 50%).
function cxPayPrevia(grupo, metodo, plano) {
  const s = cxState.scope; const T = cxPayTerms();
  let net = 0, dz = 0, de = 0, tax = 0, lista = 0, algumCedo = false, todosIsentos = true;
  grupo.forEach((o) => {
    const n = cxPayNet(o); const cedo = !o.finance_released_at;
    const pz = metodo === 'zelle' || metodo === 'wire' ? T.z : 0; const pe = plano === 'full' ? T.e : 0; // 22/11: vale sempre no plano total (antes: só com a produção não liberada)
    // 10/12 (Matt): PROMOB = desconto de pagamento sobre o valor de TABELA (XML), não sobre o líquido com os 3%
    const bd = o.sale_net_total == null && o.order_type === 'promob' && Number(o._l) > 0 ? Number(o._l) : n;
    const desc = Math.round(bd * (pz + pe)) / 100;
    const taxPct = o.tax_pct != null ? Number(o.tax_pct) : (cxIsento(o, s) ? 0 : Number(s.taxPct) || 0);
    if (!cxIsento(o, s)) todosIsentos = false; // 18/12: 'isento' só com tax exemption válido
    lista += Number(o._l) || 0; net += n; dz += Math.round(bd * pz) / 100; de += Math.round(bd * pe) / 100; if (cedo) algumCedo = true;
    tax += Math.round((n - desc) * taxPct) / 100;
  });
  const r2 = (v) => Math.round(v * 100) / 100;
  return { lista: r2(lista), net: r2(net), dz: r2(dz), de: r2(de), tax: r2(tax), total: r2(net - dz - de + tax), cedo: algumCedo, isento: todosIsentos };
}
function cxPayEl() {
  let ov = document.getElementById('cx-pay');
  if (!ov) {
    ov = document.createElement('div'); ov.id = 'cx-pay';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:10005;display:flex;align-items:flex-start;justify-content:center;padding:28px 12px;overflow:auto';
    // clicar fora NÃO fecha (regra de formulário)
    ov.addEventListener('click', (e) => { const b = e.target.closest('[data-py]'); if (b) { e.stopPropagation(); cxPayClick(b.getAttribute('data-py'), b); } });
    ov.addEventListener('change', (e) => {
      if (!e.target || !cxState.pay) return;
      if (e.target.name === 'cx-pay-m') { cxState.pay.metodo = e.target.value; cxPayRender(); }
      if (e.target.name === 'cx-pay-p') { cxState.pay.plano = e.target.value; cxPayRender(); }
    });
    document.body.appendChild(ov);
  }
  return ov;
}
function cxPayOpen(id) {
  const s = cxState.scope; const o = s && s.orders.find((x) => x.id === id);
  if (!o) return;
  if (!s.payOk) { if (o.payment_link) window.open(o.payment_link, '_blank', 'noopener'); else alert(pyT('need330')); return; }
  if (!cxPodePagar(o)) return;
  cxState.pay = { id, metodo: o.pay_method || 'zelle', plano: o.pay_plan || 'full', msg: '', err: '', busy: false };
  cxPayRender();
}
function cxPayRender() {
  const s = cxState.scope; const st = cxState.pay; if (!st) return;
  const o = s.orders.find((x) => x.id === st.id); if (!o) return;
  const ov = cxPayEl(); const T = cxPayTerms(); const E = cEsc;
  const grupo = cxPayGrupo(o); const pago = grupo.some((x) => x.paid_at || x.qbo_paid_at);
  const entradaPaga = grupo.every((x) => x.pay_deposit_at);
  const no = Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : (o.po_name || '');
  const link = (grupo.find((x) => x.payment_link) || {}).payment_link || '';
  const wire = ((s.payTerms || {}).wire_info) || '';
  const p = cxPayPrevia(grupo, st.metodo, st.plano);
  const planoGravado = o.pay_plan || 'full';
  const escolhido = !!o.pay_method && o.pay_method === st.metodo && planoGravado === st.plano && grupo.every((x) => x.pay_method === o.pay_method && (x.pay_plan || 'full') === planoGravado);
  const totalGravado = grupo.reduce((t, x) => t + (Number(x.invoice_total) || 0), 0);
  const total = pago || escolhido ? totalGravado : p.total;
  const r2 = (v) => Math.round(v * 100) / 100; const metade = r2(total / 2);
  const jaPago = r2(grupo.reduce((t, x) => t + cxPagoDe(x), 0));
  const enviar = r2((st.plano === 'split' && jaPago < metade - 0.005 ? metade : total) - jaPago);
  const travado = pago || (entradaPaga && !cxAdmin());
  const lin = (rot, val, cls) => '<div class="py-l' + (cls ? ' ' + cls : '') + '"><span>' + E(rot) + '</span><b>' + val + '</b></div>';
  const op = (nome, v, atual, tit, sub, selo) => '<label class="py-op' + (atual === v ? ' on' : '') + '"><input type="radio" name="' + nome + '" value="' + v + '"' + (atual === v ? ' checked' : '') + (travado ? ' disabled' : '') + '><span><b>' + E(tit) + (selo ? ' <i class="py-tag">' + E(selo) + '</i>' : '') + '</b><small>' + E(sub) + '</small></span></label>';
  const comp = (o.receipt_path ? '<p class="py-ok">' + E(pyT('attached')) + '</p>' : '')
    + '<button type="button" class="py-go" data-py="attach">' + E(o.receipt_path ? '↻ ' + pyT('attach') : pyT('attach')) + '</button>';
  ov.innerHTML = '<div class="py-box" role="dialog" aria-modal="true">'
    + '<div class="py-head"><div><h3>' + E(pyT('title')) + ' — ' + E(pyT('order')) + ' ' + E(no) + '</h3><span class="hint">' + E([o.invoice_number, o.po_name, grupo.length > 1 ? pyT('several', { n: grupo.length }) : ''].filter(Boolean).join(' · ')) + '</span></div>'
    + '<button type="button" class="secondary py-x" data-py="close">×</button></div>'
    + (st.err ? '<p class="error">' + E(st.err) + '</p>' : '') + (st.msg ? '<p class="py-ok">' + E(st.msg) + '</p>' : '')
    + (pago ? '<p class="py-ok">' + E(pyT('paid')) + '</p>' : '')
    // 1) PLANO — o desconto é de quem paga TUDO ANTES da produção
    + '<h5>' + E(pyT('plan_h')) + '</h5>'
    + '<p class="py-frisa">' + E(pyT('frisa', { p: T.e })) + '</p>'
    + op('cx-pay-p', 'full', st.plano, pyT('plan_full'), pyT('plan_full_sub'), '−' + T.e + '%')
    + op('cx-pay-p', 'split', st.plano, pyT('plan_split'), pyT('plan_split_sub'))
    // 2) FORMA
    + '<h5>' + E(pyT('how')) + '</h5>'
    + op('cx-pay-m', 'zelle', st.metodo, pyT('zelle'), pyT('zelle_sub'), '−' + T.z + '%')
    + op('cx-pay-m', 'wire', st.metodo, pyT('wire'), pyT('wire_sub'), '−' + T.z + '%')
    + op('cx-pay-m', 'link', st.metodo, pyT('link'), link ? pyT('link_sub') : pyT('link_none'))
    // tabela → desconto de fábrica → líquido (22/11, Matt: "quero ver valor de tabela no pedido e valor do desconto")
    + '<div class="py-sum">' + (p.lista > p.net + 0.005 ? lin(pyT('list'), E(cMoney(p.lista))) + lin(pyT('d_fab', { p: Math.round((1 - p.net / p.lista) * 1000) / 10 }), '−' + E(cMoney(Math.round((p.lista - p.net) * 100) / 100))) : '')
    + lin(pyT('net'), E(cMoney(p.net)))
    + (p.dz ? lin(pyT('d_zelle', { p: T.z }), '−' + E(cMoney(p.dz)), 'd') : '')
    + (p.de ? lin(pyT('d_early', { p: T.e }), '−' + E(cMoney(p.de)), 'd') : '')
    + lin(pyT('tax') + (p.isento ? ' (' + pyT('exempt') + ')' : ''), E(cMoney(p.tax)))
    + lin(pago || escolhido ? pyT('total') : pvT('prev'), E(cMoney(total)), 'g')
    + (st.plano === 'split' ? lin(pyT('dep_now') + (entradaPaga ? ' ✓' : ''), E(cMoney(metade)), 'h') + lin(pyT('dep_later'), E(cMoney(r2(total - metade))), 'h') : '')
    + '</div>'
    + (!travado && !escolhido ? '<button type="button" class="py-go" data-py="confirm"' + (st.busy ? ' disabled' : '') + '>' + E(st.busy ? pyT('saving') : pyT('confirm')) + '</button><p class="hint" style="margin:8px 0 0">' + E(pvT('only')) + '</p>' : '')
    // 28/12: o valor exato a enviar, com desconto e tax, só depois de escolhido
    + (!pago && escolhido && enviar > 0.005 ? '<div style="background:#2f6f4f;color:#fff;border-radius:10px;padding:12px 14px;margin-top:12px;display:flex;justify-content:space-between;align-items:center;gap:12px"><b>' + E(pvT('send')) + '</b><b style="font-size:22px">' + E(cMoney(enviar)) + '</b></div>' : '')
    // depois de escolhido: como pagar
    + (!pago && escolhido && st.metodo === 'zelle' ? '<div class="py-how">' + (T.to
        ? '<div>' + E(pyT('zto')) + ': <b>' + E(T.to) + '</b>' + (T.name ? ' (' + E(T.name) + ')' : '') + '</div><div>' + E(pyT('zmemo')) + ': <b>' + E(o.invoice_number || no) + '</b></div>'
        : '<div class="error">' + E(pyT('zto_none')) + '</div>') + comp + '</div>' : '')
    + (!pago && escolhido && st.metodo === 'wire' ? '<div class="py-how">' + (wire
        ? '<div>' + E(pyT('wto')) + ':</div><pre class="py-wire">' + E(wire) + '</pre><div>' + E(pyT('zmemo')) + ': <b>' + E(o.invoice_number || no) + '</b></div><div class="hint">' + E(pyT('wire_slow')) + '</div>'
        : '<div class="error">' + E(pyT('wto_none')) + '</div>') + comp + '</div>' : '')
    + (!pago && escolhido && st.metodo === 'link' ? '<div class="py-how">' + (link ? (grupo.some((x) => x.qbo_balance_invoice_id) ? '<button type="button" class="py-go" data-py="openlink"' + (o.pay_deposit_at ? ' disabled' : '') + '>' + E(pyT('open_dep')) + (o.pay_deposit_at ? ' ✓' : '') + '</button> <button type="button" class="py-go" data-py="openbal">' + E(pyT('open_bal')) + '</button>' : '<button type="button" class="py-go" data-py="openlink">' + E(pyT('open_link')) + '</button>') : '<div class="error">' + E(pyT('link_none')) + '</div>') + '</div>' : '')
    + (grupo.some((x) => x.qbo_invoice_id) ? '<p class="hint" style="color:#2f6b3a">' + E(pyT('qbo_warn')) + '</p>' : '')
    + '<div class="py-foot">' + (grupo.some(cxFaltaEscolher) ? '' : '<button type="button" class="secondary" data-py="inv">' + E(pyT('see_inv')) + '</button>')
    + (cxAdmin() ? ''   // "Marcar como pago" e "entrada paga" saíram (23/12, 428): pagamento só pelo QuickBooks
      + (!pago && o.pay_method ? '<button type="button" class="secondary" data-py="clear">' + E(pyT('clear')) + '</button>' : '')
      + '<button type="button" class="secondary" data-py="terms">' + E(pyT('terms')) + '</button>'
      + '<button type="button" class="secondary" data-py="wireinfo">' + E(pyT('wire_edit')) + '</button>' : '')
    + '<span style="flex:1"></span><button type="button" class="secondary" data-py="close">' + E(pyT('close')) + '</button></div></div>';
}
async function cxPayEscolher(grupo, metodo, plano) {
  const s = cxState.scope;
  // sem invoice ainda: emite (mesmo número pra todos os pedidos do grupo)
  if (CX_INVOICE_MANUAL && grupo.some((x) => !x.invoice_issued_at && !x.qbo_invoice_id)) throw new Error(ivT('man_pay'));
  if (!CX_INVOICE_MANUAL && grupo.some((x) => !x.invoice_issued_at)) {
    const r0 = await supabaseClient.rpc('order_stamp_invoice', { p_orders: grupo.map((x) => x.id) });
    if (r0.error) throw r0.error;
    (r0.data && r0.data.orders || []).forEach((r) => { const x = s.orders.find((y) => y.id === r.id); if (x) Object.assign(x, r, { invoice_number: r0.data.invoice_number }); });
  }
  let r = await supabaseClient.rpc('order_choose_payment', { p_orders: grupo.map((x) => x.id), p_method: metodo, p_plan: plano || 'full' });
  // sem a migration 333 só existe a função de 2 parâmetros (= plano total, sem wire)
  if (r.error && /order_choose_payment|schema cache|Could not find|PGRST202/i.test((r.error.message || '') + ' ' + (r.error.code || ''))) {
    if ((plano || 'full') !== 'full' || metodo === 'wire') throw new Error(pyT('need333'));
    r = await supabaseClient.rpc('order_choose_payment', { p_orders: grupo.map((x) => x.id), p_method: metodo });
  }
  if (r.error) throw r.error;
  (r.data || []).forEach((row) => { const x = s.orders.find((y) => y.id === row.id); if (x) { Object.assign(x, row); if (metodo === 'none') x.pay_plan = null; else if (!row.pay_plan) x.pay_plan = plano || 'full'; cxCalcTax(x, s); } });
  // 02/12 (Matt: "se ele escolher Zelle e à vista ganha os dois descontos, aí a invoice deve mudar"):
  // invoice no QuickBooks → refaz a linha de desconto lá com o que o banco acabou de gravar.
  const qid = grupo.map((x) => x.qbo_invoice_id).find(Boolean);
  if (qid) {
    try {
      const q = await cxQbCall('qbo-invoice', { action: 'update', order_ids: grupo.map((x) => x.id) });
      grupo.forEach((x) => { x.qbo_balance = q.balance; });
      // 28/12: a função acabou de gravar o tax/total que o QuickBooks calculou; a tela mostra ESSE valor
      const rv = await supabaseClient.from('orders').select('id, tax_pct, tax_amount, invoice_total').in('id', grupo.map((x) => x.id));
      if (!rv.error) (rv.data || []).forEach((l) => { const x = grupo.find((y) => y.id === l.id); if (x) { Object.assign(x, l); cxCalcTax(x, s); } });
    } catch (e) {
      alert(({ pt: 'A forma de pagamento foi salva, mas a invoice do QuickBooks não foi atualizada: ', es: 'La forma de pago se guardó, pero la factura de QuickBooks no se actualizó: ' }[cxLang()] || 'The payment choice was saved, but the QuickBooks invoice was not updated: ') + ((e && e.message) || e));
    }
  }
}
async function cxPayClick(a, b) {
  const s = cxState.scope; const st = cxState.pay; if (!st || !s) return;
  const o = s.orders.find((x) => x.id === st.id); if (!o) return;
  const grupo = cxPayGrupo(o);
  const no = Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : (o.po_name || '');
  const fecha = () => { const ov = document.getElementById('cx-pay'); if (ov) ov.remove(); cxState.pay = null; mpRender(); };
  if (a === 'close') return fecha();
  if (a === 'inv') return cxInvoice(grupo.map((x) => x.id));
  if (a === 'openlink') { const l = (grupo.find((x) => x.payment_link) || {}).payment_link; if (l) window.open(l, '_blank', 'noopener'); return; }
  if (a === 'openbal') { const l = (grupo.find((x) => x.qbo_balance_link) || {}).qbo_balance_link; if (l) window.open(l, '_blank', 'noopener'); return; }
  if (a === 'attach') { const t0 = o.receipt_path; cxUploadReceipt(o.id); const iv = setInterval(() => { if (!cxState.pay) return clearInterval(iv); if (o.receipt_path !== t0) { clearInterval(iv); cxPayRender(); } }, 700); setTimeout(() => clearInterval(iv), 180000); return; }
  if (st.busy) return;
  const roda = async (fn) => { st.busy = true; st.err = ''; st.msg = ''; cxPayRender(); try { await fn(); } catch (e) { st.err = (e && e.message) || String(e); } st.busy = false; if (cxState.pay) cxPayRender(); };
  if (a === 'confirm') return roda(async () => {
    await cxPayEscolher(grupo, st.metodo, st.plano);
    st.msg = pyT('chosen', { m: pyT(st.metodo) + ' · ' + pyT(st.plano === 'split' ? 'plan_split' : 'plan_full'), t: cMoney(grupo.reduce((t, x) => t + (Number(x.invoice_total) || 0), 0)) });
  });
  if (!cxAdmin()) return;
  if (a === 'clear') { if (!confirm(pyT('clear_q'))) return; return roda(async () => { await cxPayEscolher(grupo, 'none', 'full'); st.metodo = 'zelle'; st.plano = 'full'; }); }
  if (a === 'markpaid' || a === 'unmark' || a === 'dep' || a === 'undep') {
    return cxFolderPayReg();   // 23/12 (428)
    const liga = a === 'markpaid' || a === 'dep'; const col = a === 'dep' || a === 'undep' ? 'pay_deposit_at' : 'paid_at';
    if (!confirm(pyT(a === 'markpaid' ? 'mark_q' : a === 'unmark' ? 'unmark_q' : a === 'dep' ? 'dep_q' : 'undep_q', { n: no }))) return;
    return roda(async () => {
      // 03/12: pedido com invoice no QuickBooks → o pagamento é registrado LÁ (Receive payment) e a baixa
      // volta pela mesma RPC do webhook. Sem invoice no QuickBooks: marca só no portal, como antes.
      if (liga && grupo.some((x) => x.qbo_invoice_id)) {
        const q = await cxQbCall('qbo-invoice', { action: 'pay', order_ids: grupo.map((x) => x.id), part: a === 'dep' ? 'deposit' : 'full' });
        (q.invoices || []).forEach((inv) => grupo.forEach((x) => {
          if (x.qbo_invoice_id === inv.invoice_id) { x.qbo_balance = inv.balance; if (!(inv.balance > 0)) { if (x.qbo_balance_invoice_id) x.pay_deposit_at = x.pay_deposit_at || new Date().toISOString(); else { x.qbo_paid_at = x.qbo_paid_at || new Date().toISOString(); x.paid_at = x.paid_at || x.qbo_paid_at; } } }
          if (x.qbo_balance_invoice_id === inv.invoice_id) { x.qbo_balance_due = inv.balance; if (!(inv.balance > 0)) { x.qbo_paid_at = x.qbo_paid_at || new Date().toISOString(); x.paid_at = x.paid_at || x.qbo_paid_at; } }
        }));
        return;
      }
      const agora = liga ? new Date().toISOString() : null; const upd = {}; upd[col] = agora;
      const r = await supabaseClient.from('orders').update(upd).in('id', grupo.map((x) => x.id)).select('id');
      if (r.error) throw r.error;
      grupo.forEach((x) => { x[col] = agora; });
    });
  }
  if (a === 'terms' || a === 'wireinfo') return cxPayCfgOpen();
}
// DADOS DE PAGAMENTO DA FÁBRICA (05/12, Matt: "preciso configurar o zelle e wire porque hoje não aparece
// nada ao clicar" + "vai ser conta Chase - LEGNO CABINETS CORP"). Uma janela só no lugar dos prompt():
// Zelle (pra onde mandar + nome), descontos e os dados do WIRE em campos separados — viram o texto
// accounts.pay_wire_info (uma linha "Rótulo: valor" por campo), que é o que o dealer vê depois de escolher Wire.
// Os NÚMEROS (conta e routing) quem digita é o Matt; nada vem preenchido.
const PCFG_TXT = {
  pt: { tit: 'Dados de pagamento da fábrica', zh: 'Zelle', zto: 'Zelle da fábrica (e-mail ou telefone cadastrado no Zelle)', zname: 'Nome que aparece no Zelle', disc: 'Descontos', dz: 'Desconto Zelle / Wire (%)', de: 'Desconto pagamento total antecipado (%)', wh: 'Wire (transferência bancária)', bank: 'Banco', benef: 'Beneficiário (titular da conta)', baddr: 'Endereço do beneficiário', acct: 'Número da conta', rout: 'Routing number para WIRE', rout_h: 'Use o routing de WIRE que aparece no banco — o routing de depósito direto/ACH não serve pra wire.', swift: 'SWIFT (só pra wire internacional)', bkaddr: 'Endereço do banco', note: 'Observação pro cliente', save: 'Salvar', cancel: 'Cancelar', saved: '✓ Salvo', prev: 'O dealer vai ver assim:', lb: { bank: 'Bank', benef: 'Beneficiary', baddr: 'Beneficiary address', acct: 'Account number', rout: 'Wire routing (ABA)', swift: 'SWIFT', bkaddr: 'Bank address', note: 'Note' } },
  en: { tit: 'Factory payment details', zh: 'Zelle', zto: 'Factory Zelle (e-mail or phone registered on Zelle)', zname: 'Name shown on Zelle', disc: 'Discounts', dz: 'Zelle / Wire discount (%)', de: 'Full early payment discount (%)', wh: 'Wire (bank transfer)', bank: 'Bank', benef: 'Beneficiary (account holder)', baddr: 'Beneficiary address', acct: 'Account number', rout: 'Routing number for WIRE', rout_h: 'Use the WIRE routing number shown by the bank — the direct deposit/ACH routing does not work for wires.', swift: 'SWIFT (international wires only)', bkaddr: 'Bank address', note: 'Note to the customer', save: 'Save', cancel: 'Cancel', saved: '✓ Saved', prev: 'The dealer will see:', lb: { bank: 'Bank', benef: 'Beneficiary', baddr: 'Beneficiary address', acct: 'Account number', rout: 'Wire routing (ABA)', swift: 'SWIFT', bkaddr: 'Bank address', note: 'Note' } },
  es: { tit: 'Datos de pago de la fábrica', zh: 'Zelle', zto: 'Zelle de la fábrica (e-mail o teléfono registrado en Zelle)', zname: 'Nombre que aparece en Zelle', disc: 'Descuentos', dz: 'Descuento Zelle / Wire (%)', de: 'Descuento pago total anticipado (%)', wh: 'Wire (transferencia bancaria)', bank: 'Banco', benef: 'Beneficiario (titular de la cuenta)', baddr: 'Dirección del beneficiario', acct: 'Número de cuenta', rout: 'Routing number para WIRE', rout_h: 'Use el routing de WIRE que muestra el banco — el routing de depósito directo/ACH no sirve para wire.', swift: 'SWIFT (solo wire internacional)', bkaddr: 'Dirección del banco', note: 'Nota para el cliente', save: 'Guardar', cancel: 'Cancelar', saved: '✓ Guardado', prev: 'El dealer verá:', lb: { bank: 'Bank', benef: 'Beneficiary', baddr: 'Beneficiary address', acct: 'Account number', rout: 'Wire routing (ABA)', swift: 'SWIFT', bkaddr: 'Bank address', note: 'Note' } }
};
const PCFG_CAMPOS = ['bank', 'benef', 'baddr', 'acct', 'rout', 'swift', 'bkaddr', 'note'];
function pcfgT() { return PCFG_TXT[cxLang()] || PCFG_TXT.en; }
// texto gravado (uma linha "Rótulo: valor") → campos; linha sem rótulo conhecido vai pra observação
function pcLeWire(txt) {
  const out = {}; const lb = PCFG_TXT.en.lb; const extra = [];
  String(txt || '').split(/\n/).map((l) => l.trim()).filter(Boolean).forEach((l) => {
    const k = PCFG_CAMPOS.find((c) => l.toLowerCase().startsWith(lb[c].toLowerCase() + ':'));
    if (k) out[k] = l.slice(lb[k].length + 1).trim(); else extra.push(l);
  });
  if (extra.length) out.note = [out.note].concat(extra).filter(Boolean).join(' ');
  return out;
}
function pcMontaWire(v) { const lb = PCFG_TXT.en.lb; return PCFG_CAMPOS.filter((c) => String(v[c] || '').trim()).map((c) => lb[c] + ': ' + String(v[c]).trim()).join('\n'); }
function cxPayCfgOpen() {
  if (!cxAdmin()) return;
  const s = cxState.scope || {}; const T = cxPayTerms(); const t = pcfgT(); const E = cEsc;
  const w = pcLeWire((s.payTerms || {}).wire_info);
  // só o que não é número de conta vem sugerido (empresa e endereço do Sunbiz, banco = Chase)
  if (!w.bank) w.bank = 'JPMorgan Chase Bank, N.A.';
  if (!w.benef) w.benef = 'LEGNO CABINETS CORP';
  if (!w.baddr) w.baddr = '3400 4th Street, Okahumpka, FL 34762';
  let ov = document.getElementById('cx-paycfg');
  if (!ov) { ov = document.createElement('div'); ov.id = 'cx-paycfg'; document.body.appendChild(ov); }
  const fld = (id, rot, val, extra, hint) => '<label class="pc-f"><span>' + E(rot) + '</span><input type="text" data-pc="' + id + '" value="' + E(val || '') + '" autocomplete="off"' + (extra || '') + '>' + (hint ? '<small>' + E(hint) + '</small>' : '') + '</label>';
  ov.innerHTML = '<div class="pc-box" role="dialog" aria-modal="true"><div class="pc-head"><h3>' + E(t.tit) + '</h3><button type="button" class="secondary" data-pc-a="x" aria-label="' + E(t.cancel) + '">×</button></div>'
    + '<div class="pc-body"><div class="pc-col"><h5>' + E(t.zh) + '</h5>' + fld('zto', t.zto, T.to) + fld('zname', t.zname, T.name || 'LEGNO CABINETS CORP')
    + '<h5>' + E(t.disc) + '</h5><div class="pc-2">' + fld('dz', t.dz, String(T.z), ' inputmode="decimal"') + fld('de', t.de, String(T.e), ' inputmode="decimal"') + '</div></div>'
    + '<div class="pc-col"><h5>' + E(t.wh) + '</h5>' + PCFG_CAMPOS.map((c) => fld(c, t[c], w[c], c === 'acct' || c === 'rout' ? ' inputmode="numeric" spellcheck="false"' : '', c === 'rout' ? t.rout_h : '')).join('')
    + '<div class="pc-prev"><span>' + E(t.prev) + '</span><pre data-pc-prev></pre></div></div></div>'
    + '<p class="error" data-pc-err style="display:none"></p>'
    + '<div class="pc-foot"><span style="flex:1"></span><button type="button" class="secondary" data-pc-a="x">' + E(t.cancel) + '</button><button type="button" data-pc-a="save">' + E(t.save) + '</button></div></div>';
  const val = () => { const v = {}; ov.querySelectorAll('[data-pc]').forEach((i) => { v[i.getAttribute('data-pc')] = i.value; }); return v; };
  const prev = () => { const p = ov.querySelector('[data-pc-prev]'); if (p) p.textContent = pcMontaWire(val()) || '—'; };
  prev();
  ov.oninput = prev;
  // clicar fora NÃO fecha (janela com formulário)
  ov.onclick = async (e) => {
    const a = e.target.closest('[data-pc-a]'); if (!a) return;
    const q = a.getAttribute('data-pc-a');
    if (q === 'x') { ov.remove(); return; }
    const v = val(); const err = ov.querySelector('[data-pc-err]');
    const nz = Number(String(v.dz).replace(',', '.')); const ne = Number(String(v.de).replace(',', '.'));
    if (!(nz >= 0 && nz <= 20) || !(ne >= 0 && ne <= 20)) { err.textContent = '0–20 %'; err.style.display = 'block'; return; }
    a.disabled = true;
    try {
      const r1 = await supabaseClient.rpc('admin_set_payment_terms', { p_zelle_pct: nz, p_early_pct: ne, p_zelle_to: String(v.zto || '').trim(), p_zelle_name: String(v.zname || '').trim() });
      if (r1.error) throw r1.error;
      const r2 = await supabaseClient.rpc('admin_set_wire_info', { p_info: pcMontaWire(v) });
      if (r2.error) throw new Error(/admin_set_wire_info|schema cache|Could not find/i.test(r2.error.message || '') ? pyT('need333') : r2.error.message);
      s.payTerms = Object.assign({}, s.payTerms, r1.data || {}, r2.data || {}, { wire_info: pcMontaWire(v) });
      a.textContent = t.saved;
      setTimeout(() => { ov.remove(); if (cxState.pay) cxPayRender(); }, 600);
    } catch (x) { a.disabled = false; err.textContent = (x && x.message) || String(x); err.style.display = 'block'; }
  };
  if (!document.getElementById('cx-paycfg-css')) {
    const st = document.createElement('style'); st.id = 'cx-paycfg-css';
    st.textContent = '#cx-paycfg{position:fixed;inset:0;z-index:4100;background:rgba(20,16,12,.45);display:flex;align-items:center;justify-content:center;font-family:inherit}'
      + '#cx-paycfg .pc-box{background:#fff;border-radius:14px;width:min(920px,96vw);max-height:92vh;overflow:auto;padding:18px 22px;box-shadow:0 20px 60px rgba(0,0,0,.3)}'
      + '#cx-paycfg .pc-head{display:flex;align-items:center;justify-content:space-between}#cx-paycfg h3{margin:0;font-size:18px}#cx-paycfg h5{margin:14px 0 6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#7a6f60}'
      + '#cx-paycfg .pc-body{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px}#cx-paycfg .pc-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}'
      + '#cx-paycfg .pc-f{display:flex;flex-direction:column;gap:3px;margin-bottom:8px;font-size:12.5px;color:#4a4238}#cx-paycfg .pc-f input{width:100%;box-sizing:border-box;height:36px;border:1px solid #d8d0c4;border-radius:8px;padding:0 10px;font-size:14px;color:#1f1b16}#cx-paycfg .pc-f small{color:#8a5a1a;font-size:11.5px}'
      + '#cx-paycfg .pc-prev{margin-top:8px;background:#f6f3ee;border-radius:8px;padding:8px 10px;font-size:12px;color:#6b6358}#cx-paycfg .pc-prev pre{margin:4px 0 0;white-space:pre-wrap;font:12.5px/1.5 ui-monospace,monospace;color:#1f1b16}'
      + '#cx-paycfg .pc-foot{display:flex;gap:8px;margin-top:14px}#cx-paycfg .pc-foot button{height:38px;padding:0 18px;border-radius:9px}';
    document.head.appendChild(st);
  }
  setTimeout(() => { const i = ov.querySelector('[data-pc="zto"]'); if (i) i.focus(); }, 30);
}
function cxPayCss() {
  if (document.getElementById('cx-pay-css')) return;
  const st = document.createElement('style'); st.id = 'cx-pay-css';
  st.textContent = '.py-box{background:#fff;color:#2b2621;border-radius:14px;width:100%;max-width:520px;padding:20px 22px 16px;box-shadow:0 16px 50px rgba(0,0,0,.35);font-size:14px}'
    + '.py-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.py-head h3{margin:0;font-size:18px}.py-box h5{margin:16px 0 8px;font-size:11.5px;letter-spacing:.07em;text-transform:uppercase;color:#8a8073}'
    + '.py-box button{margin:0;width:auto}.py-x{padding:2px 10px}'
    + '.py-op{display:flex;gap:10px;align-items:flex-start;border:1px solid #e0ddd6;border-radius:10px;padding:10px 12px;margin:0 0 8px;cursor:pointer;text-align:left;font-weight:400;color:#2b2621}.py-op.on{border-color:#2f6f4f;background:#f2f8f4}.py-op.off{opacity:.55;cursor:default}'
    + '.py-op input{width:16px;height:16px;min-width:16px;margin:2px 0 0;padding:0;flex:none}.py-op span{display:flex;flex-direction:column;gap:2px}.py-op small{color:#766f64;font-size:12px}'
    + '.py-sum{margin:14px 0 6px;border-top:1px solid #eee9e0;padding-top:10px}.py-l{display:flex;justify-content:space-between;gap:12px;padding:3px 0}.py-l b{font-weight:600;font-variant-numeric:tabular-nums}.py-l.d,.py-l.d b{color:#2f6f4f}'
    + '.py-l.g{border-top:2px solid #2b2621;margin-top:6px;padding-top:8px;font-size:17px}.py-l.g b{font-weight:800}'
    + '.py-go{background:#2f6f4f;color:#fff;border:0;border-radius:8px;padding:10px 16px;font-weight:700;cursor:pointer;margin-top:10px!important}.py-go:disabled{opacity:.5}'
    + '.py-how{background:#f7f5f1;border-radius:10px;padding:12px 14px;margin-top:12px;line-height:1.7}.py-ok{color:#1f6b33;font-weight:600;margin:8px 0}'
    + '.py-foot{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:16px;border-top:1px solid #eee9e0;padding-top:12px}.py-foot button{font-size:12.5px;padding:6px 10px}'
    + '.py-frisa{background:#fff4d6;border:1px solid #e6c15a;border-left:5px solid #c98a00;border-radius:8px;padding:9px 12px;margin:0 0 10px;font-weight:700;line-height:1.45;color:#5a4300}'
    + '.py-tag{font-style:normal;background:#2f6f4f;color:#fff;border-radius:20px;padding:1px 8px;font-size:11.5px;margin-left:4px}.py-l.h{color:#5b554c;font-size:13px}.py-l.h b{font-weight:700}'
    + '.py-wire{background:#fff;border:1px solid #e0ddd6;border-radius:8px;padding:8px 10px;margin:4px 0;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap}';
  document.head.appendChild(st);
}
async function cxIvAction(a, b) {
  const s = cxState.scope; const id = b.getAttribute('data-id');
  const o = s && id ? s.orders.find((x) => x.id === id) : null;
  if (a === 'inv') return cxInvoice([id]);
  if (a === 'invgroup') return cxInvoice(Array.from(cxSel()));
  if (a === 'paylink') { if (o && o.payment_link) window.open(o.payment_link, '_blank', 'noopener'); return; }
  if (a === 'rcpt') return cxUploadReceipt(id);
  if (a === 'rcptview') return o && o.receipt_path ? cxSignedOpen('order-receipts', o.receipt_path) : null;
  if (a === 'setlink') {
    const v = prompt(ivT('link_q'), (o && o.payment_link) || ''); if (v === null || !o) return;
    const link = v.trim() || null;
    if (link && !/^https?:\/\//i.test(link)) return alert('https://…');
    const { error } = await supabaseClient.from('orders').update({ payment_link: link }).eq('id', id).select('id');
    if (error) return alert(error.message);
    o.payment_link = link; return mpRender();
  }
  if (a === 'taxrate') {
    const v = prompt(ivT('rate_q'), s && s.taxPct != null ? String(s.taxPct) : ''); if (v === null) return;
    const pct = v.trim() === '' ? null : Number(v.replace(',', '.'));
    if (pct != null && !(pct >= 0 && pct <= 30)) return alert('0–30');
    const { error } = await supabaseClient.rpc('admin_set_sales_tax', { p_pct: pct });
    if (error) return alert(error.message);
    s.taxPct = pct; s.orders.forEach((x) => { if (!x._proj) cxCalcTax(x, s); }); return mpRender();
  }
}

// ---------- eventos (captura no documento: o portal-09 nem fica sabendo) ----------
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-cx]');
  if (!b || !cxOn()) return;
  const a = b.getAttribute('data-cx');
  if (a === 'pickstore') {
    e.stopPropagation();
    if (b.querySelector('select')) return; // já aberto: deixa o select funcionar
    const o = cxState.scope && cxState.scope.orders.find((x) => x.id === b.getAttribute('data-id'));
    if (!o) return;
    b.innerHTML = '<select data-cx-store="' + cEsc(o.id) + '" class="cx-storesel">' + cxStoreOptions(o.account_id || null, null) + '</select>';
    const sel = b.querySelector('select'); if (sel) sel.focus();
    return;
  }
  e.stopPropagation(); e.preventDefault();
  if (a === 'view') {
    const v = b.getAttribute('data-v');
    cxState.view = cxState.view === v ? '' : v;
    if (cxState.view === 'lost') { mpState.ctab = 'all'; mpState.open = new Set(); }
    if (cxState.view === 'map') cxLoadScope(!cxState.scope);
    return mpRender();
  }
  if (a === 'lostrow') {
    const id = b.getAttribute('data-id'); const ab = cxLostOpen();
    if (ab.has(id)) ab.delete(id); else { ab.add(id); const oo = cxAllRows().find((x) => x.id === id); if (oo && oo._pid) cxProjCardLoad(oo._pid).then(() => { if (typeof mpRender === 'function') mpRender(); }, () => {}); }
    if (typeof mpRender === 'function') mpRender();
    return;
  }
  if (a === 'nocharge') return cxSemCobranca(b.getAttribute('data-id'));
  if (a === 'nclist') return cxNcResumo();
  if (a === 'release') return cxRelease(b.getAttribute('data-id'));
  if (a === 'lost' || a === 'reopen') {
    const ids = (b.getAttribute('data-ids') || '').split(',').filter(Boolean);
    const api = window.LegnoMinhaEmpresa;
    if (!api || !ids.length) return;
    b.disabled = true;
    (a === 'lost' ? api.marcarPerdido(ids, b.getAttribute('data-nome')) : api.reabrir(ids))
      // 23/11 (Matt: "coloquei perdido mas ainda ficou no mesmo status aqui
      // nos projetos"): a lista da Central fica em memória (scope) — sem
      // zerar, o projeto perdido continuava nela até o F5. O cartão aberto
      // dele fecha junto.
      .then((ok) => { if (ok) { cxState.lostLoaded = false; cxState.scope = null; try { ids.forEach((i) => cxProjOpen().delete(i)); } catch (e0) { /* sem cartão aberto */ } if (typeof mpLoad === 'function') mpLoad(); } else b.disabled = false; })
      .catch((err) => { b.disabled = false; alert((err && err.message) || String(err)); });
    return;
  }
  if (a === 'ddopen') {
    const c = b.getAttribute('data-c');
    cxState.colOpen = cxState.colOpen === c ? '' : c;
    document.querySelectorAll('.cx-dd').forEach((el) => el.classList.toggle('open', !!cxState.colOpen && el.getAttribute('data-cx-dd') === cxState.colOpen));
    const inp = document.querySelector('.cx-dd.open [data-cx-colq]'); if (inp) inp.focus();
    return;
  }
  if (a === 'col') {
    cxState.colOpen = '';
    const c = b.getAttribute('data-c'), v = b.getAttribute('data-v'), f = cxState.net;
    f.own = false;
    // Fábrica = SEMPRE tudo (20/11, Matt: "ainda mostra opção errada, sem tudo"): clicar
    // nela nunca desliga; só limpa dealer/vendedor/cliente. As pastas da própria
    // conta ficam só no botão "‹ Minhas pastas".
    if (c === 'fab') { f.fab = true; f.loja = ''; f.user = ''; f.cliente = ''; f.cli = ''; }
    else if (c === 'loja') { f.loja = (f.loja === v && !f.user && !f.cliente) ? '' : v; f.user = ''; f.cliente = ''; f.cli = ''; cxState.colQ.user = ''; cxState.colQ.cliente = ''; }
    else if (c === 'user') { f.user = f.user === v ? '' : v; f.cliente = ''; f.cli = ''; }
    else if (c === 'cliente') { f.cliente = f.cliente === v ? '' : v; }
    else if (c === 'cli') { f.cli = f.cli === v ? '' : v; f.cliente = ''; }
    return mpRender();
  }
  if (a === 'folders') { const f = cxState.net; f.fab = false; f.own = true; f.hoje = false; f.loja = ''; f.user = ''; f.cliente = ''; f.cli = ''; f.etapa = 'build'; f.q = ''; return mpRender(); }
  if (a === 'grow') { const k = b.getAttribute('data-k'); const ab = cxState.netOpen || (cxState.netOpen = new Set()); if (ab.has(k)) ab.delete(k); else ab.add(k); return mpRender(); }
  if (a === 'gsort') { const c = b.getAttribute('data-col'); const st = cxState.netSort || (cxState.netSort = { col: 'upd', dir: -1 }); if (st.col === c) st.dir = -st.dir; else { st.col = c; st.dir = (c === 'nome' || c === 'cliente' || c === 'loja') ? 1 : -1; } return mpRender(); }
  if (a === 'hmenu') { const jaAberto = document.getElementById('cx-hmenu') && cxState.hmenuCol === b.getAttribute('data-col'); cxCloseHeadMenu(); if (jaAberto) { cxState.hmenuCol = ''; return; } cxState.hmenuCol = b.getAttribute('data-col'); return cxHeadMenu(cxState.hmenuCol, b); }
  if (a === 'hpick') {
    const g = b.getAttribute('data-g'), v = b.getAttribute('data-v'), f = cxState.net;
    if (g === 'sort') { const x = v.split(':'); cxState.netSort = { col: x[0], dir: Number(x[1]) }; }
    else if (g === 'etapa') f.etapa = v; else if (g === 'user') { f.user = v; f.cliente = ''; f.cli = ''; } else if (g === 'gstatus') f.gstatus = v; else if (g === 'periodo') f.periodo = v; else if (g === 'origem') f.origem = v;
    cxCloseHeadMenu(); cxState.hmenuCol = '';
    return mpRender();
  }
  if (a === 'layout') { cxState.netLayout = cxState.netLayout === 'pastas' ? 'lista' : 'pastas'; if (cxState.netLayout === 'pastas' && cxState.netSort && ['num', 'quem'].indexOf(cxState.netSort.col) < 0) { /* mesma ordem */ } else if (cxState.netLayout === 'pastas') cxState.netSort = { col: 'upd', dir: -1 }; return mpRender(); }
  if (a === 'fclear') { const f = cxState.net; f.gstatus = ''; f.periodo = ''; f.origem = ''; f.user = ''; f.cliente = ''; f.cli = ''; if (f.etapa !== '_orders' && f.etapa !== 'build') f.etapa = ''; return mpRender(); }
  if (a === 'etapa') { const v = b.getAttribute('data-v'); cxState.net.etapa = cxState.net.etapa === v ? '' : v; return mpRender(); }
  if (a === 'maplegend') { const v = b.getAttribute('data-v'); cxState.mapHide[v] = !cxState.mapHide[v]; return mpRender(); }
  if (a === 'geocode') return cxGeocodeMissing();
  if (a === 'sel' || a === 'selall') {
    e.stopPropagation();
    const sel = cxSel();
    if (a === 'sel') { const id = b.getAttribute('data-id'); if (sel.has(id)) sel.delete(id); else sel.add(id); }
    else { const vis = cxNetRows().filter((o) => !o._proj && o.status !== 'submitted'); const todos = vis.length && vis.every((o) => sel.has(o.id)); vis.forEach((o) => { if (todos) sel.delete(o.id); else sel.add(o.id); }); }
    return mpRender();
  }
  if (a === 'selclear') { cxSel().clear(); return mpRender(); }
  if (a === 'fmenu') { e.stopPropagation(); e.preventDefault(); const k = b.getAttribute('data-k'); cxState.fmenu = cxState.fmenu === k ? null : k; return mpRender(); }
  if (a === 'fact') {
    e.stopPropagation(); e.preventDefault();
    cxState.fmenu = null; mpRender();
    return cxFolderAction(b.getAttribute('data-v'), b.getAttribute('data-k'));
  }
  if (a === 'fsetfold') {
    // 03/12: pedidos sem pasta → escolher a pasta (a invoice é da pasta)
    e.stopPropagation(); e.preventDefault();
    const peds = cxFolderOrders(b.getAttribute('data-k')).concat(cxPendentesDaPasta(b.getAttribute('data-k')));   // 05/12: inclui os aguardando aprovação
    const s = cxState.scope; const dono = peds[0] && peds[0].client_user_id;
    const ja = [...new Set((s.orders || []).filter((x) => x.client_user_id === dono && x._folder).map((x) => x._folder))].sort().slice(0, 20);
    return (async () => {
      const nome = await window.legnoPedePasta({ titulo: ivT('need_folder'), atual: '', dono, lista: ja });
      if (!nome || !nome.trim()) return;
      const r = await supabaseClient.from('orders').update({ client_folder: nome.trim().slice(0, 80) }).in('id', peds.map((x) => x.id)).select('id');
      if (r.error) return alert(r.error.message);
      cxState.scope = null; if (typeof mpLoad === 'function') mpLoad();
    })();
  }
  if (a === 'fcont') { e.stopPropagation(); e.preventDefault(); if (window.LegnoNegocios && LegnoNegocios.contato) LegnoNegocios.contato(b.getAttribute('data-id')); return; }
  if (a === 'fcontadd') { e.stopPropagation(); e.preventDefault(); return cxPedeContato(b.getAttribute('data-k')); }
  if (a === 'fpreg') { e.stopPropagation(); e.preventDefault(); return cxFolderPayReg(b.getAttribute('data-k')); }
  if (a === 'ordval') {
    e.stopPropagation(); e.preventDefault();
    const sc = cxState.scope; const o = sc && sc.orders.find((x) => x.id === b.getAttribute('data-id'));
    return cxAjustaValores(o);
  }
  if (a === 'finvman') {
    e.stopPropagation(); e.preventDefault();
    const sc = cxState.scope; if (!sc || !cxAdmin()) return;
    const ped = cxFolderOrders(b.getAttribute('data-k')).filter((o) => !o.no_charge_type).map((o) => sc.orders.find((x) => x.id === o.id)).filter(Boolean);
    return ped.length ? cxInvoiceManual(ped, true) : undefined;
  }
  if (a === 'paycfg') { e.stopPropagation(); e.preventDefault(); return cxPayCfgOpen(); }
  if (a === 'flinkinv') {
    e.stopPropagation(); e.preventDefault();
    const sc = cxState.scope; if (!sc || !cxAdmin()) return;
    const ped = cxFolderOrders(b.getAttribute('data-k')).filter((o) => !o.no_charge_type).map((o) => sc.orders.find((x) => x.id === o.id)).filter(Boolean);
    const base = ped.find((o) => o.invoice_number || o.qbo_invoice_id); const sem = ped.filter((o) => !o.invoice_number && !o.qbo_invoice_id);
    if (!base || !sem.length) return;
    const n0 = base.invoice_number || base.qbo_doc_number || base.qbo_invoice_id;
    const lista = sem.map((o) => String(o.factory_number == null ? '' : o.factory_number).padStart(5, '0')).join(', ');
    const q = ({ pt: 'Ligar o(s) pedido(s) ' + lista + ' à invoice ' + n0 + '?\n\nUse só se você JÁ acrescentou o valor deles nessa invoice no QuickBooks.',
      es: '¿Vincular el/los pedido(s) ' + lista + ' a la factura ' + n0 + '?\n\nÚselo solo si YA agregó su valor a esa factura en QuickBooks.' }[cxLang()])
      || ('Link order(s) ' + lista + ' to invoice ' + n0 + '?\n\nUse only if you ALREADY added their amount to that invoice in QuickBooks.');
    if (!confirm(q)) return;
    (async () => {
      try {
        for (const o of sem) { const r = await supabaseClient.rpc('admin_link_order_invoice', { p_order: o.id, p_from: base.id }); if (r.error) throw r.error; }
        if (base.qbo_invoice_id) { try { await supabaseClient.functions.invoke('qbo-invoice', { body: { action: 'sync', order_ids: ped.map((o) => o.id) } }); } catch (er) { /* relê na próxima */ } }
      } catch (err) { alert(/admin_link_order_invoice/.test(String(err && err.message)) ? 'Rode a migration 403 no Supabase.' : ((err && err.message) || String(err))); }
      cxState.scope = null; if (typeof mpLoad === 'function') mpLoad();
    })();
    return;
  }
  if (a === 'fgerinv') {
    e.stopPropagation(); e.preventDefault();
    return cxGerarInvoicePasta(b.getAttribute('data-k'));
  }
  if (a === 'finv' || a === 'fqb') {
    e.stopPropagation(); e.preventDefault();
    const ids = cxFolderOrders(b.getAttribute('data-k')).filter((o) => !o.no_charge_type).map((o) => o.id);
    if (!ids.length) return;
    return a === 'finv' ? cxInvoice(ids) : cxQbAction('qbgroup', ids);
  }
  if (a === 'inativos') {
    const sc = cxState.scope; if (!sc || !sc.old) return;
    cxState.verInativos = !cxState.verInativos;
    sc.orders = cxState.verInativos ? sc.old : sc.live;
    sc.users = new Set(sc.orders.map((o) => o.client_user_id)).size;
    return mpRender();
  }
  if (a === 'ordmore') {
    e.stopPropagation(); e.preventDefault();
    const id = b.getAttribute('data-id'); const ab = cxOrdOpen();
    if (ab.has(id)) ab.delete(id); else { ab.add(id); const oo = cxState.scope && cxState.scope.orders.find((x) => x.id === id); if (oo && !oo._proj && oo.source_project_id) cxProjCardLoad(oo.source_project_id); }
    return mpRender();
  }
  if (a === 'ftoggleall') {
    const fc = cxFolderClosed();
    const ks = Array.from(new Set(cxNetRows().map(cxFolderKey).filter(Boolean)));
    const fechar = ks.some((k) => !fc.has(k));
    // abrir TODAS mostra só as linhas (abrir a ficha de todos os pedidos deixaria a tela pesada); fechar recolhe tudo
    ks.forEach((k) => { if (fechar) { fc.add(k); cxPastaPedidos(k, false); } else fc.delete(k); });
    cxState.fmenu = null;
    return mpRender();
  }
  if (a === 'ftoggle') {
    const k = b.getAttribute('data-k'); const fc = cxFolderClosed();
    if (fc.has(k)) { fc.delete(k); cxPastaPedidos(k, true); } else { fc.add(k); cxPastaPedidos(k, false); }
    cxState.fmenu = null;
    return mpRender();
  }
  if (a === 'folderq') {
    e.stopPropagation(); e.preventDefault();
    cxState.net.q = b.getAttribute('data-v') || ''; const inp = document.getElementById('cx-net-q'); if (inp) inp.value = cxState.net.q;
    return mpRender();
  }
  if (['inv', 'invgroup', 'paylink', 'setlink', 'rcpt', 'rcptview', 'taxrate'].includes(a)) { e.stopPropagation(); e.preventDefault(); return cxIvAction(a, b); }
  if (['qbinv', 'qbgroup', 'qbconn', 'qbsync'].includes(a)) { e.stopPropagation(); e.preventDefault(); return cxQbAction(a, b); }
  if (a === 'cprop') {
    e.stopPropagation(); e.preventDefault();
    const o = cxState.scope && cxAllRows().find((x) => x.id === b.getAttribute('data-id'));
    if (!o || !window.LegnoPropostaCliente) return;
    const pid = o._proj ? o._pid : o.source_project_id;
    LegnoPropostaCliente.abrir({ pids: [pid], sugeridos: { [pid]: o._vSug != null ? o._vSug : o._v }, nomes: { [pid]: o._pname || o.po_name || '' },
      loja: cxStoreName(o), vendedor: String(cxUserName(o.client_user_id, [o]) || ''), cliente: o.client_name || '' });
    return;
  }
  if (a === 'pj') {
    e.stopPropagation(); e.preventDefault();
    const o = cxState.scope && cxAllRows().find((x) => x.id === b.getAttribute('data-id'));
    if (o) cxProjAction(b.getAttribute('data-a'), o._proj ? o : (cxOrdProj(o) || o));
    return;
  }
  if (a === 'openproj') {
    e.stopPropagation();
    const o = cxState.scope && cxAllRows().find((x) => x.id === b.getAttribute('data-id'));
    if (!o) return;
    (async () => { try { const proj = { id: o._pid, name: o._pname }; await fetchProjectFullRow(proj); if (proj.frozen_order_id && typeof openFrozenProjectReadOnly === 'function') return openFrozenProjectReadOnly(proj); restoreFavoriteProject(proj); } catch (err) { alert((err && err.message) || String(err)); } })();
    return;
  }
  if (a === 'sendfab') { e.stopPropagation(); e.preventDefault(); return cxSendFactoryOpen(b.getAttribute('data-id')); }
  if (a === 'termsview') { e.stopPropagation(); e.preventDefault(); return LegnoOrderTerms.view(b.getAttribute('data-id')); }
  if (a === 'payopen') { e.stopPropagation(); e.preventDefault(); cxPayCss(); return cxPayOpen(b.getAttribute('data-id')); }
  if (a === 'rcpdf') { e.stopPropagation(); e.preventDefault(); return cxPickupReceipt(b.getAttribute('data-id'), b); }
  if (a === 'backproj') { e.stopPropagation(); e.preventDefault(); return cxBackToProject(b.getAttribute('data-id')); }
  if (a === 'ofolder') { e.stopPropagation(); e.preventDefault(); return cxOrderFolder(b.getAttribute('data-id')); }
  if (a === 'delorder') { e.stopPropagation(); e.preventDefault(); return cxDeleteOrders([b.getAttribute('data-id')]); }
  if (a === 'delall') { e.stopPropagation(); e.preventDefault(); return cxDeleteOrders(cxExcluiveis().map((o) => o.id)); }
  if (a === 'relprod') return cxAdminRelease(b.getAttribute('data-id'), 'prod');
  if (a === 'relpick') return cxAdminRelease(b.getAttribute('data-id'), 'pick');
  if (a === 'frelpick') { e.stopPropagation(); e.preventDefault(); return cxFolderReleasePick(b.getAttribute('data-k')); }
  if (a === 'reldone') return cxAdminRelease(b.getAttribute('data-id'), 'done');
  if (a === 'openorder') {
    const id = b.getAttribute('data-id');
    const o = cxState.scope && cxState.scope.orders.find((x) => x.id === id);
    if (o && o._proj) {
      if (e.target.closest && e.target.closest('.cx-projexp')) return;
      const set = cxProjOpen(); if (set.has(o._pid)) set.delete(o._pid); else { set.add(o._pid); cxProjCardLoad(o._pid); }
      mpRender(); if (typeof mpAttachCards === 'function') mpAttachCards();
      return;
    }
    if (!o) return;
    // "Open order →" do ▾ abre em OUTRA ABA do navegador (22/11, Matt: "deve abrir
    // uma tela nova, porque ele confunde indo pra mesma tela"): portal.html?order=<id>,
    // tratado no fim deste arquivo (cxAbrePedidoDoLink). Clique na LINHA continua
    // abrindo aqui mesmo.
    const doBotao = !!(e.target.closest && e.target.closest('.cx-ordexp'));
    if (o && o.client_user_id === cxMe() && doBotao) { e.stopPropagation(); e.preventDefault(); window.open(location.pathname + '?order=' + encodeURIComponent(id), '_blank'); return; }
    if (o && o.client_user_id === cxMe() && typeof openOrderDetail === 'function') return openOrderDetail(id);
    if (cxAdmin()) window.open('erp/index.html#/pedidos/' + id, '_blank', 'noopener');
  }
}, true);
document.addEventListener('click', (e) => {
  if (!cxState.colOpen || (e.target.closest && e.target.closest('.cx-dd'))) return;
  cxState.colOpen = '';
  document.querySelectorAll('.cx-dd.open').forEach((el) => el.classList.remove('open'));
}, true);
document.addEventListener('click', (e) => {
  if (!document.getElementById('cx-hmenu')) return;
  if (e.target.closest && (e.target.closest('#cx-hmenu') || e.target.closest('[data-cx="hmenu"]'))) return;
  cxCloseHeadMenu(); cxState.hmenuCol = '';
}, true);
window.addEventListener('scroll', () => { if (document.getElementById('cx-hmenu')) { cxCloseHeadMenu(); cxState.hmenuCol = ''; } }, true);
// aba normal clicada: sai do modo perdidos/mapa/lojas
document.addEventListener('click', (e) => {
  if (e.target.closest && e.target.closest('#po-mp-v2 [data-act="ctab"]')) {
    cxState.view = '';
    const f = cxState.net;
    if (cxHasNetwork() && !f.own && cxOn()) {
      // fábrica: as abas normais filtram a lista de TODO MUNDO (não as pastas dela)
      const t = e.target.closest('[data-act="ctab"]').dataset.tab;
      if (t !== 'archived') { f.fab = true; f.etapa = { all: '', build: 'build', prod: '_orders', done: 'done' }[t] || ''; cxState.netSort = (t === 'build' || t === 'prod') ? { col: 'num', dir: -1 } : { col: 'upd', dir: -1 }; e.stopPropagation(); e.preventDefault(); mpRender(); return; }
    }
    f.loja = ''; f.user = ''; f.cliente = ''; f.cli = '';
    f.fab = false; // aba normal = pastas
  }
}, true);
document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t || !t.getAttribute) return;
  if (t.getAttribute('data-cx-f')) { e.stopPropagation(); cxSaveField(t); return; }
  if (t.getAttribute('data-cx-store')) { e.stopPropagation(); cxMoveOrders([t.getAttribute('data-cx-store')], t.value); return; }
  if (t.id === 'cx-move-all') { e.stopPropagation(); if (t.value) cxMoveOrders(cxNetRows().map((o) => o.id), t.value); return; }
}, true);
document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t || !t.getAttribute) return;
  if (t.getAttribute('data-cx-f')) {
    const st = t.closest('[data-cx-order]');
    if (st) { const id = st.getAttribute('data-cx-order'); (cxState.draft[id] = cxState.draft[id] || {})[t.getAttribute('data-cx-f')] = t.value; }
  }
  if (t.getAttribute('data-cx-f') === 'delivery_address') cxSuggest(t);
  if (t.getAttribute('data-cx-colq')) { const k = t.getAttribute('data-cx-colq'); cxState.colQ[k] = t.value; cxColFilter(k); return; }
  if (t.id === 'cx-net-q') { cxState.net.q = t.value; clearTimeout(cxState.qTimer); cxState.qTimer = setTimeout(() => mpRender(), 250); }
}, true);
document.addEventListener('scroll', (e) => {
  const t = e.target;
  if (t && t.getAttribute && t.classList && t.classList.contains('cx-col-b')) cxState.colScroll[t.getAttribute('data-cx-colb') || 'fab'] = t.scrollTop;
}, true);
document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (t && t.getAttribute && t.getAttribute('data-cx-f')) { e.stopPropagation(); if (e.key === 'Enter') t.blur(); }
}, true);

// ---------- SALVAR PROJETO: loja + PO (admin) ----------
// Chamado pelo salvar do portal-09. Devolve null (não é admin / projeto já tem
// loja: nada a perguntar), { account_id, po_name } ou false (cancelou).
// 24/11: criar projetos pelo PDF (portal-12) salva um projeto por ambiente —
// a loja/PO é perguntada UMA vez e vale pra todos os ambientes da mesma rodada.
function cxPdfLoteRodando() { try { return typeof projectPdfRunning !== 'undefined' && projectPdfRunning === true; } catch (e) { return false; } }
async function getProjectStoreForSave(opts) {
  const r = await cxGetProjectStoreForSave(opts);
  if (cxPdfLoteRodando() && r && r !== false) cxState.lojaLotePdf = r;
  return r;
}
async function cxGetProjectStoreForSave(opts) {
  if (!cxOn() || !cxAdmin()) return null;
  if (cxPdfLoteRodando()) { if (cxState.lojaLotePdf && !(opts && opts.projectId)) return Object.assign({}, cxState.lojaLotePdf); }
  else cxState.lojaLotePdf = null;
  let poAtual = '';
  try {
    if (opts && opts.projectId) {
      const { data, error } = await supabaseClient.from('user_projects').select('account_id, po_name').eq('id', opts.projectId).maybeSingle();
      if (error) return null;                 // sem a migration 310: salva como sempre
      if (data && data.account_id) return null; // já tem loja
      poAtual = (data && data.po_name) || '';
    } else {
      const probe = await supabaseClient.from('user_projects').select('id, account_id').limit(1);
      if (probe.error) return null;
    }
    const tr = await supabaseClient.rpc('account_tree');
    if (tr.error) return null;
    // 29/11 (Matt: "esses são os únicos dealers... mas nos filtros aparece Mr. Manatee"): loja SUSPENSA
    // (dealer que virou vendedor de outra loja) não aparece mais aqui — os 6 projetos da Ross and Sandra
    // tinham sido salvos nela e ela voltava pra caixa DEALER da Central.
    const lojas = (tr.data || []).filter((a) => a.kind !== 'factory' && a.status !== 'draft' && a.status !== 'rejected' && a.status !== 'suspended')
      .sort((a, b) => String(a.trade_name || a.legal_name || '').localeCompare(String(b.trade_name || b.legal_name || '')));
    const fab = (tr.data || []).find((a) => a.kind === 'factory');
    cxCss();
    return await new Promise((resolve) => {
      const ov = document.createElement('div');
      ov.className = 'cx-save-ov';
      ov.innerHTML = '<div class="cx-save-box"><h3>' + cEsc(cT('sv_title')) + '</h3><p class="hint">' + cEsc(cT('sv_hint')) + '</p>'
        + '<label><span>' + cEsc(cT('sv_store')) + '</span><select class="cx-save-store"><option value="">' + cEsc(cT('sv_pick')) + '</option>'
        + lojas.map((a) => '<option value="' + cEsc(a.id) + '">' + cEsc(a.trade_name || a.legal_name || '—') + '</option>').join('') + '<option value="__new">' + cEsc(cT('mv_new')) + '</option></select></label>'
        + '<label><span>' + cEsc(cT('sv_po')) + '</span><input type="text" class="cx-save-po" maxlength="60" autocomplete="off" value="' + cEsc(poAtual) + '"></label>'
        + '<p class="error cx-save-err" style="display:none"></p>'
        + '<div class="cx-save-foot"><button type="button" class="secondary" data-x="0">' + cEsc(cT('sv_cancel')) + '</button><button type="button" data-x="1">' + cEsc(cT('sv_ok')) + '</button></div></div>';
      const sel = ov.querySelector('.cx-save-store'), po = ov.querySelector('.cx-save-po'), err = ov.querySelector('.cx-save-err');
      sel.addEventListener('change', async () => {
        if (sel.value !== '__new') return;
        const nome = (prompt(cT('mv_new_q')) || '').trim();
        if (!nome) { sel.value = ''; return; }
        const { data, error } = await supabaseClient.from('accounts').insert({ kind: 'dealer', status: 'active', parent_account_id: fab ? fab.id : null, trade_name: nome }).select('id').single();
        if (error) { err.textContent = error.message; err.style.display = ''; sel.value = ''; return; }
        const o = document.createElement('option'); o.value = data.id; o.textContent = nome;
        sel.insertBefore(o, sel.querySelector('option[value="__new"]')); sel.value = data.id;
        cxState.accNames[data.id] = nome; cxState.scope = null;
      });
      ov.addEventListener('click', (e) => {
        const b = e.target.closest('[data-x]');
        if (!b) return;
        if (b.getAttribute('data-x') === '0') { ov.remove(); return resolve(false); }
        if (!sel.value || sel.value === '__new' || !po.value.trim()) { err.textContent = cT('sv_need'); err.style.display = ''; return; }
        const r = { account_id: sel.value, po_name: po.value.trim() };
        ov.remove(); cxState.scope = null; resolve(r);
      });
      document.body.appendChild(ov);
      sel.focus();
    });
  } catch (e) { return null; }
}

// ---------- SALVAR PROJETO NOVO: uma janela só (05/12) ----------
// Matt: "qual a diferença entre PO e nome do projeto? e nem pede nome da pasta.
// isso tá confuso". Antes: prompt do navegador com o nome + (admin) janela de
// loja e PO, e a pasta nunca era pedida. Agora, no 1º salvar, UMA janela:
//   · Nome do projeto = o AMBIENTE (Kitchen, Master Closet…);
//   · Pasta = o CLIENTE / a OBRA (junta os ambientes dele na Central), com as
//     pastas que a pessoa já tem pra escolher;
//   · (só admin, projeto da fábrica) Loja + PO; a PO é o nome que sai na
//     etiqueta da fábrica e já vem igual à pasta (dá pra mudar).
// Devolve { name, client_folder, account_id?, po_name? } ou false (cancelou).
const SVN_TXT = {
  pt: { title: 'Salvar projeto', name: 'Nome do projeto', name_h: 'O ambiente. Ex.: Kitchen, Master Closet, Lavanderia.', folder: 'Pasta (cliente / obra)', folder_h: 'Junta todos os ambientes do mesmo cliente na Central. Escolha uma pasta que já existe ou digite uma nova.', folder_ph: 'Ex.: Residência Smith', store: 'Loja', store_h: 'Projeto feito pela fábrica precisa ficar numa loja.', po: 'PO (nome na etiqueta da fábrica)', po_h: 'Já vem igual à pasta. Só mude se a etiqueta precisar de outro nome.', ok: 'Salvar', cancel: 'Cancelar', need_name: 'Digite o nome do projeto.', need_store: 'Escolha a loja e digite a PO.' },
  en: { title: 'Save project', name: 'Project name', name_h: 'The room. E.g. Kitchen, Master Closet, Laundry.', folder: 'Folder (client / job)', folder_h: 'Groups all rooms of the same client in the Order Center. Pick an existing folder or type a new one.', folder_ph: 'E.g. Smith Residence', store: 'Store', store_h: 'A project made by the factory must belong to a store.', po: 'PO (name on the factory label)', po_h: 'Starts the same as the folder. Only change it if the label needs another name.', ok: 'Save', cancel: 'Cancel', need_name: 'Type the project name.', need_store: 'Choose the store and type the PO.' },
  es: { title: 'Guardar proyecto', name: 'Nombre del proyecto', name_h: 'El ambiente. Ej.: Cocina, Clóset principal, Lavandería.', folder: 'Carpeta (cliente / obra)', folder_h: 'Agrupa todos los ambientes del mismo cliente en la Central. Elija una carpeta existente o escriba una nueva.', folder_ph: 'Ej.: Residencia Smith', store: 'Tienda', store_h: 'Un proyecto hecho por la fábrica debe pertenecer a una tienda.', po: 'PO (nombre en la etiqueta de fábrica)', po_h: 'Viene igual a la carpeta. Cámbiela solo si la etiqueta necesita otro nombre.', ok: 'Guardar', cancel: 'Cancelar', need_name: 'Escriba el nombre del proyecto.', need_store: 'Elija la tienda y escriba la PO.' }
};
function svnT(k) {
  let l = 'en';
  try { l = String(I18n.getLanguage()).slice(0, 2); } catch (e) { /* en */ }
  return (SVN_TXT[l] || SVN_TXT.en)[k] || SVN_TXT.en[k] || k;
}
async function cxSaveNewDialog(defName) {
  // pastas que a pessoa já tem
  let pastas = [];
  try {
    const uid = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : null;
    if (uid) {
      const { data } = await supabaseClient.from('user_projects').select('client_folder').eq('client_user_id', uid).not('client_folder', 'is', null).limit(2000);
      const vis = {};
      (data || []).forEach((r) => { const f = String(r.client_folder || '').trim(); if (f && !vis[f.toLowerCase()]) { vis[f.toLowerCase()] = 1; pastas.push(f); } });
      pastas.sort((a, b) => a.localeCompare(b));
    }
  } catch (e) { /* sem lista */ }
  // loja (só admin, projeto da fábrica)
  let lojas = null, fab = null;
  if (cxOn() && cxAdmin() && !cxPdfLoteRodando()) {
    try {
      const probe = await supabaseClient.from('user_projects').select('id, account_id').limit(1);
      if (!probe.error) {
        const tr = await supabaseClient.rpc('account_tree');
        if (!tr.error) {
          lojas = (tr.data || []).filter((a) => a.kind !== 'factory' && a.status !== 'draft' && a.status !== 'rejected' && a.status !== 'suspended')
            .sort((a, b) => String(a.trade_name || a.legal_name || '').localeCompare(String(b.trade_name || b.legal_name || '')));
          fab = (tr.data || []).find((a) => a.kind === 'factory');
        }
      }
    } catch (e) { lojas = null; }
  }
  cxCss();
  return await new Promise((resolve) => {
    const ov = document.createElement('div');
    ov.className = 'cx-save-ov';
    const campo = (rot, dica, html) => '<label><span>' + cEsc(rot) + '</span>' + html + '<small class="cx-svn-h">' + cEsc(dica) + '</small></label>';
    ov.innerHTML = '<div class="cx-save-box"><h3>' + cEsc(svnT('title')) + '</h3>'
      + campo(svnT('name'), svnT('name_h'), '<input type="text" class="cx-svn-name" maxlength="80" autocomplete="off" value="' + cEsc(defName || '') + '">')
      + campo(svnT('folder'), svnT('folder_h'), '<input type="text" class="cx-svn-folder" maxlength="80" autocomplete="off" list="cx-svn-folders" placeholder="' + cEsc(svnT('folder_ph')) + '"><datalist id="cx-svn-folders">' + pastas.map((f) => '<option value="' + cEsc(f) + '">').join('') + '</datalist>')
      + (lojas ? campo(svnT('store'), svnT('store_h'), '<select class="cx-save-store"><option value="">' + cEsc(cT('sv_pick')) + '</option>'
          + lojas.map((a) => '<option value="' + cEsc(a.id) + '">' + cEsc(a.trade_name || a.legal_name || '—') + '</option>').join('') + '<option value="__new">' + cEsc(cT('mv_new')) + '</option></select>')
        + campo(svnT('po'), svnT('po_h'), '<input type="text" class="cx-save-po" maxlength="60" autocomplete="off">') : '')
      + '<p class="error cx-save-err" style="display:none"></p>'
      + '<div class="cx-save-foot"><button type="button" class="secondary" data-x="0">' + cEsc(svnT('cancel')) + '</button><button type="button" data-x="1">' + cEsc(svnT('ok')) + '</button></div></div>';
    const nm = ov.querySelector('.cx-svn-name'), fd = ov.querySelector('.cx-svn-folder');
    const sel = ov.querySelector('.cx-save-store'), po = ov.querySelector('.cx-save-po'), err = ov.querySelector('.cx-save-err');
    let poMexido = false;
    if (po) {
      po.addEventListener('input', () => { poMexido = true; });
      fd.addEventListener('input', () => { if (!poMexido) po.value = fd.value; });
    }
    if (sel) sel.addEventListener('change', async () => {
      if (sel.value !== '__new') return;
      const nome = (prompt(cT('mv_new_q')) || '').trim();
      if (!nome) { sel.value = ''; return; }
      const { data, error } = await supabaseClient.from('accounts').insert({ kind: 'dealer', status: 'active', parent_account_id: fab ? fab.id : null, trade_name: nome }).select('id').single();
      if (error) { err.textContent = error.message; err.style.display = ''; sel.value = ''; return; }
      const o = document.createElement('option'); o.value = data.id; o.textContent = nome;
      sel.insertBefore(o, sel.querySelector('option[value="__new"]')); sel.value = data.id;
      cxState.accNames[data.id] = nome; cxState.scope = null;
    });
    const fim = (r) => { ov.remove(); resolve(r); };
    const salva = () => {
      const name = nm.value.trim();
      if (!name) { err.textContent = svnT('need_name'); err.style.display = ''; nm.focus(); return; }
      const r = { name, client_folder: fd.value.trim() || null };
      if (sel) {
        if (!sel.value || sel.value === '__new' || !po.value.trim()) { err.textContent = svnT('need_store'); err.style.display = ''; return; }
        r.account_id = sel.value; r.po_name = po.value.trim();
        cxState.scope = null;
      }
      fim(r);
    };
    ov.addEventListener('click', (e) => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      if (b.getAttribute('data-x') === '0') fim(false); else salva();
    });
    ov.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); salva(); }
      if (e.key === 'Escape') fim(false);
      e.stopPropagation();
    });
    document.body.appendChild(ov);
    nm.focus(); nm.select();
  });
}

// ---------- embrulhos ----------
(function cxWrap() {
  if (typeof window.cuAfterRender === 'function') {
    const orig = window.cuAfterRender;
    window.cuAfterRender = function () {
      const r = orig.apply(this, arguments);
      try { cxDecorate(arguments[0]); } catch (e) { console.warn('[central+]', e); }
      return r;
    };
  }
  // perdidos saem das outras abas; na aba Perdidos só eles aparecem
  if (typeof window.cuRows === 'function') {
    const orig = window.cuRows;
    window.cuRows = function () {
      const rows = orig.apply(this, arguments);
      if (!cxOn() || !Object.keys(cxState.lost).length && cxState.view !== 'lost') return rows;
      const perdido = (p) => !!cxState.lost[p.id];
      const out = [];
      rows.forEach((f) => {
        if (f.kind !== 'build') { if (cxState.view !== 'lost') out.push(f); return; }
        const lista = (f.lista || []).filter((p) => (cxState.view === 'lost') === perdido(p));
        if (!lista.length) return;
        if (lista.length === f.lista.length) { out.push(f); return; }
        out.push(Object.assign({}, f, { lista, n: lista.length }));
      });
      return out;
    };
  }
  if (typeof window.mpLoad === 'function') {
    const orig = window.mpLoad;
    window.mpLoad = function () {
      cxState.extraFor = ''; cxState.lostLoaded = false; cxState.msg = {}; cxState.draft = {};
      return orig.apply(this, arguments);
    };
  }
})();

function cxCss() {
  if (document.getElementById('cx-css')) return;
  const st = document.createElement('style');
  st.id = 'cx-css';
  st.textContent = [
    '.cx-strip{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:flex-end;padding:8px 12px 12px 14px;margin:-2px 0 8px;border-left:3px solid var(--accent,#8a5a34);background:rgba(138,90,52,.05);border-radius:0 0 8px 8px}',
    '.cx-strip.ro{align-items:center;padding:6px 12px 8px 14px;border-left-color:var(--border,#e0ddd6);background:transparent}',
    '.cx-f{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--muted,#766f64);flex:1;min-width:150px}.cx-f.cx-delivery_address{flex:2.2;min-width:240px}',
    '.cx-f input{padding:7px 9px;border:1px solid var(--border,#e0ddd6);border-radius:7px;font-size:13px;background:#fff;color:var(--text,#2b2621);width:100%}',
    '.cx-price{display:flex;gap:12px;font-size:12px;color:var(--muted,#766f64);white-space:nowrap;align-items:center;padding-bottom:6px}.cx-price b{color:var(--text,#2b2621);font-size:13px}.cx-price .cx-net b{color:var(--accent-dark,#6e4527)}',
    '.cx-strip.ro .cx-price{padding-bottom:0;margin-left:auto}',
    '.cx-ro{display:flex;gap:8px;flex-wrap:wrap;font-size:13px;color:var(--muted,#766f64)}.cx-ro .cx-po{color:var(--text,#2b2621);font-weight:600}.cx-ro i{font-style:normal;opacity:.5}',
    '.cx-go{display:flex;gap:10px;align-items:center;flex-basis:100%}.cx-go button{margin:0;padding:7px 16px}.cx-st{font-size:12px}.cx-st.ok{color:#2e7d4f}.cx-st.err{color:var(--danger,#b3432f)}',
    '.cx-lostbar{display:flex;justify-content:flex-end;align-items:center;gap:12px;margin:6px 0 2px}.cx-lostbar button{margin:0;padding:4px 12px;font-size:12px}',
    '.cx-save-ov{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:10003;pointer-events:auto!important;user-select:auto!important;display:flex;align-items:center;justify-content:center;padding:16px}.cx-save-box{background:var(--panel,#fff);color:var(--text,#2b2621);border-radius:12px;padding:20px 22px;max-width:440px;width:100%;display:flex;flex-direction:column;gap:10px}.cx-save-box h3,.cx-save-box p{margin:0}.cx-save-box label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--muted,#766f64)}.cx-save-box select,.cx-save-box input{padding:9px 10px;border:1px solid var(--border,#e0ddd6);border-radius:8px;font-size:14px;background:#fff;color:var(--text,#2b2621);width:100%;margin:0}.cx-save-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:6px}.cx-save-foot button{margin:0}.cx-svn-h{font-size:11px;color:#8a8378;line-height:1.3}',
    '.cx-storecell{cursor:pointer}.cx-storecell:hover b{text-decoration:underline}.cx-swap{color:var(--muted,#766f64);font-size:12px}.cx-storesel,.cx-moveall{padding:6px 8px;border:1px solid var(--border,#e0ddd6);border-radius:8px;font-size:13px;background:#fff;max-width:260px;width:auto;margin:0}.cx-moveall{margin-left:auto}',
    '.cx-gtable>thead th{cursor:pointer;white-space:nowrap}.cx-gtable>tbody>tr.cx-grow>td{white-space:normal}.cx-loja2{max-width:220px;overflow:hidden;text-overflow:ellipsis}.cx-loja2 .hint{font-size:11px}.cx-gexp>td{padding:0 0 10px 34px;background:rgba(0,0,0,.015)}.cx-inner{overflow:auto}.cx-inner .cx-table{margin:0}.cx-inner .cx-table thead th{font-size:11px}',
    '.cx-hmenu{max-height:70vh;overflow:auto}.cx-quem{font-size:12px;color:var(--muted,#766f64)}',
    '.cx-nwrap{display:inline-flex;align-items:center;gap:7px}.cx-nico{display:inline-flex;flex:none;color:var(--muted,#766f64)}.cx-nico svg{width:15px;height:15px}.cx-nico-f{color:inherit}',
    '.cx-num{font-variant-numeric:tabular-nums;font-weight:600;white-space:nowrap}.cx-num-p{color:var(--muted,#766f64)}.cx-pref{font-size:10px;font-weight:400;color:var(--muted,#766f64)}.cx-main>thead th{cursor:pointer}',
    '.cx-foot{display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-top:10px;font-size:12px}.cx-foot .cx-moveall{margin-left:auto;font-size:12px;padding:4px 8px;color:var(--muted,#766f64)}.cx-link{background:none!important;border:0;padding:0;margin:0;color:var(--accent-dark,#6e4527);text-decoration:underline;cursor:pointer;font-size:12px;box-shadow:none!important}',
    '.cx-th-on{color:var(--accent-dark,#6e4527)}.cx-th-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--accent,#8a5a34);margin-right:5px;vertical-align:middle}',
    '.cx-hmenu{position:fixed;z-index:10004;background:#fff;border:1px solid var(--border,#e0ddd6);border-radius:10px;box-shadow:0 12px 34px rgba(0,0,0,.18);padding:6px;min-width:210px;max-width:260px}.cx-hmenu hr{border:0;border-top:1px solid var(--border,#e0ddd6);margin:4px 0}',
    '.cx-hm-i{display:flex;align-items:center;gap:8px;width:100%;margin:0;padding:7px 10px;border:0;border-radius:7px;background:none!important;color:var(--text,#2b2621);font-size:13px;text-align:left;cursor:pointer;box-shadow:none!important}.cx-hm-i:hover{background:var(--bg,#f7f6f3)!important}.cx-hm-i.on{font-weight:700;color:var(--accent-dark,#6e4527)}.cx-hm-i i{width:9px;height:9px;border-radius:50%;flex:none}',
    '.cx-hoje{color:#1e6b3c}.cx-chip-hoje{border-color:#2e7d4f}',
    '.cx-est{color:var(--muted,#766f64)}.cx-est small{font-size:10px}',
    '.cx-table .cx-mini{border:1px solid #cfc7ba;background:#fff;color:#3a332a;border-radius:5px;padding:2px 6px;font-size:10.5px;font-weight:600;cursor:pointer;margin:0 3px 0 0;white-space:nowrap;line-height:1.5}.cx-table .cx-mini:hover{background:#f3ece2}.cx-table .cx-mini-pay,.cx-table .cx-mini-pay:hover{background:#1f7a4d;color:#fff;border-color:#1f7a4d}.cx-table .cx-mini-ok{color:#1f7a4d;border-color:#9fd3b6}.cx-main td,.cx-main th{padding-left:7px;padding-right:7px}.cx-main th:first-child,.cx-main td:first-child{padding-left:12px}.cx-main td.cx-store{max-width:118px;overflow:hidden;text-overflow:ellipsis}.cx-main td:last-child{text-align:right}.cx-main td:last-child button.secondary{padding:2px 7px;font-size:10.5px;line-height:1.5}.cx-main td.cx-item{max-width:240px}.cx-main td.cx-quem{max-width:105px}.cx-wrap{overflow-x:auto}.cx-ck{width:26px;text-align:center}.cx-taxh{cursor:pointer;text-decoration:underline dotted}.cx-fold{display:inline-block;font-size:11px;background:#f3ece2;border-radius:4px;padding:1px 6px;margin-right:4px;cursor:pointer;color:#6b4a2a}.cx-selbar{display:flex;gap:12px;align-items:center;justify-content:flex-end;padding:10px 4px;font-weight:600}.cx-selbar .cx-sendfab{padding:7px 12px;font-size:12px}.cx-vazio td{text-align:center;color:var(--muted,#766f64);padding:22px 8px!important}.cx-pcard{display:flex;gap:16px;align-items:flex-start;padding:8px 0}.cx-pimg{width:210px;height:136px;border-radius:8px;background:#efe9df;object-fit:cover;flex:none;cursor:zoom-in;display:flex;align-items:center;justify-content:center;color:#a39a8c}.cx-pimg-0{cursor:default}.cx-pbody b{font-size:15px}.cx-pacts{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}.cx-projexp > td{background:#faf8f4;white-space:normal!important}.cx-projbox{display:flex;gap:12px;align-items:center;padding:6px 0}.mp-exp-box .po-myproj-card ~ .cx-projbox,.mp-exp-box .po-myproj-grid + .cx-projbox{display:none}.cx-main td,.cx-main th{white-space:nowrap}.cx-main td.cx-item{overflow:hidden;text-overflow:ellipsis}.cx-main td.cx-quem{overflow:hidden;text-overflow:ellipsis}.cx-stage + .cx-sendfab{margin-left:8px}.cx-sendfab{background:#2f6f4f;color:#fff;border:0;border-radius:5px;padding:3px 8px;font-size:10px;font-weight:700;letter-spacing:.02em;cursor:pointer;white-space:nowrap}.cx-sendfab:disabled{opacity:.45;cursor:default}',
    '#cx-sf{position:fixed;inset:0;background:rgba(20,16,10,.45);z-index:3000;display:flex;align-items:center;justify-content:center;padding:16px}',
    '.cx-sf-box{background:#fff;border-radius:12px;max-width:560px;width:100%;max-height:92vh;overflow:auto;padding:22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.25)}.cx-sf-box h3{margin:0 0 8px}',
    '.cx-sf-sum{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13px;margin:0 0 12px}.cx-sf-box label{display:block;font-size:12px;margin:8px 0;color:#5c554b}.cx-sf-box label input:not([type=checkbox]){display:block;width:100%;margin-top:4px;padding:8px;border:1px solid #d9d3c8;border-radius:6px;font-size:14px}.cx-sf-box label select{display:block;width:100%;margin:4px 0 0;padding:8px;border:1px solid #d9d3c8;border-radius:6px;font-size:14px;background:#fff;color:#2a251e;box-sizing:border-box}',
    '.cx-sf-terms{background:#fbf4ec;border:1px solid #e8cfb4;border-radius:8px;padding:10px 14px;margin:14px 0;font-size:13px;line-height:1.45}.cx-sf-terms p{margin:6px 0}',
    '.cx-sf-box label.cx-sf-ok{display:flex;gap:10px;align-items:flex-start;justify-content:flex-start;text-align:left;font-size:13px;font-weight:600;color:#2a251e;margin:0;cursor:pointer}.cx-sf-ok input[type=checkbox]{width:16px;height:16px;min-width:16px;margin:2px 0 0;padding:0;flex:none}.cx-sf-ok span{flex:1}.cx-sf-next{font-size:13px;color:#5c554b;margin:0 0 4px}.cx-sf-msg{min-height:18px;font-size:13px;margin:8px 0}.cx-sf-msg.err{color:#b42318}.cx-sf-acts{display:flex;justify-content:flex-end;gap:8px}.cx-sf-acts .cx-sendfab{padding:10px 16px;font-size:13px}',
    // PASTA BEM MARCADA (21/11, 2ª rodada — Matt: "esse último pedido parece que
    // faz parte da pasta, tem como deixar a pasta mais evidente"): faixa marrom
    // na esquerda da pasta E dos itens dela, itens recuados com fundo claro, e
    // uma linha grossa fechando a pasta. Item solto não tem faixa nem recuo.
    '.cx-fall{border:1px solid #d3cfc8;background:#fff;color:#6b665e;border-radius:5px;width:20px;height:20px;padding:0;margin:0 6px 0 0;font-size:11px;line-height:18px;cursor:pointer;vertical-align:middle}.cx-fall:hover{background:#efeeec}'
    + '.cx-table tr.cx-frow td{background:#efeeec;border-top:1px solid #dddad4;font-weight:600;color:#6b665e;cursor:pointer;padding-top:6px;padding-bottom:6px}.cx-table tr.cx-frow td b{font-weight:600}.cx-table tr.cx-frow.cx-frow-0 td.cx-fname b{font-weight:500;font-style:italic}.cx-table tr.cx-frow td.cx-fname{position:relative;white-space:nowrap}'
    + '.cx-table tr.cx-frow td:first-child{box-shadow:inset 3px 0 0 #bdb9b1}'
    + '.cx-table tr.cx-in td{background:transparent}.cx-table tr.cx-in td:first-child{box-shadow:inset 3px 0 0 #dedbd5}'
    + '.cx-table tr.cx-in.cx-in-last td{border-bottom:1px solid #d3cfc8}.cx-table tr.cx-frow.is-closed td{border-bottom:1px solid #d3cfc8}'
    + '.cx-table tr.cx-in td.cx-num,.cx-table tr.cx-in td.cx-ck + td.cx-num{padding-left:38px}'
    + '.cx-fchev{display:inline-block;width:12px;color:#8a857c}.cx-fn{display:inline-block;min-width:18px;padding:0 6px;margin-left:4px;border-radius:9px;background:#e4e1db;color:#6b665e;font-size:11px;text-align:center}'
    + '.cx-fdots{border:1px solid #cfcbc4;background:#fff;color:#4a463f;font-size:20px;font-weight:700;line-height:1;padding:1px 12px 5px;margin:0 0 0 8px;cursor:pointer;border-radius:6px}.cx-fdots:hover{background:#e4e1db}'
    + '.cx-fmenu{position:absolute;left:180px;top:100%;z-index:30;background:#fff;border:1px solid #d9d3c8;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.14);padding:4px;display:flex;flex-direction:column;min-width:170px}'
    + '.cx-fend{position:relative;text-align:right!important;white-space:nowrap}'+'.cx-fend .cx-fdots{margin:0 4px 0 10px}'+'.cx-fend .cx-fmenu{left:auto!important;right:4px;top:calc(100% - 2px)}'+'.cx-fmenu{min-width:250px!important;padding:6px!important;border-radius:10px!important;box-shadow:0 12px 32px rgba(0,0,0,.16)!important;gap:0;text-align:left}'+'.cx-fgrp{display:flex;flex-direction:column;padding:4px 0}.cx-fgrp+.cx-fgrp{border-top:1px solid #ece6dc}'+'.cx-fmi{display:flex!important;align-items:center;gap:11px;padding:9px 12px!important;font-size:13px!important;font-weight:500;line-height:1.2;white-space:nowrap;width:100%;text-align:left}'+'.cx-fmi::before{content:"";width:16px;height:16px;flex:none;background:center/contain no-repeat}'+'.cx-fmi.is-danger:hover{background:#fbeeec!important}'+'.cx-fmi[data-v="proposal"]::before{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%235c564d\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z\'/%3E%3Cpath d=\'M14 3v4h4M9 12h6M9 16h6\'/%3E%3C/svg%3E")}'+'.cx-fmi[data-v="techplan"]::before{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%235c564d\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Crect x=\'3.5\' y=\'4\' width=\'17\' height=\'16\' rx=\'1\'/%3E%3Cpath d=\'M3.5 12h17M12 4v16\'/%3E%3C/svg%3E")}'+'.cx-fmi[data-v="budget"]::before{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%235c564d\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M12 3v18M16 7.5c0-1.4-1.8-2.5-4-2.5s-4 1.1-4 2.5 1.8 2.5 4 2.5 4 1.1 4 2.5-1.8 2.5-4 2.5-4-1.1-4-2.5\'/%3E%3C/svg%3E")}'+'.cx-fmi[data-v="links3d"]::before{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%235c564d\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1\'/%3E%3Cpath d=\'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1\'/%3E%3C/svg%3E")}'+'.cx-fmi[data-v="share"]::before{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%235c564d\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Ccircle cx=\'18\' cy=\'5\' r=\'2.5\'/%3E%3Ccircle cx=\'6\' cy=\'12\' r=\'2.5\'/%3E%3Ccircle cx=\'18\' cy=\'19\' r=\'2.5\'/%3E%3Cpath d=\'M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4\'/%3E%3C/svg%3E")}.cx-fmi[data-v="contato"]::before{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%235c564d\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Ccircle cx=\'12\' cy=\'8\' r=\'4\'/%3E%3Cpath d=\'M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7\'/%3E%3C/svg%3E")}'+'.cx-fmi[data-v="rename"]::before{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%235c564d\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M4 20h4L19 9l-4-4L4 16z\'/%3E%3Cpath d=\'M13.5 6.5l4 4\'/%3E%3C/svg%3E")}'+'.cx-fmi[data-v="archive"]::before{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%235c564d\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Crect x=\'3\' y=\'4\' width=\'18\' height=\'4\' rx=\'1\'/%3E%3Cpath d=\'M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4\'/%3E%3C/svg%3E")}'+'.cx-fmi[data-v="lost"]::before{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%23a3352b\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Ccircle cx=\'12\' cy=\'12\' r=\'8.5\'/%3E%3Cpath d=\'M9 9l6 6M15 9l-6 6\'/%3E%3C/svg%3E")}'+'.cx-fmi[data-v="delete"]::before{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%23a3352b\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13\'/%3E%3C/svg%3E")}'
    + '.cx-fmi{border:0;background:transparent;color:#2f2a24;text-align:left;padding:7px 10px;margin:0;font-size:12.5px;font-weight:500;border-radius:5px;cursor:pointer}.cx-fmi:hover{background:#f3ece0}.cx-fmi.is-danger{color:#a3352b}'
    + '.cx-paid{display:inline-block;margin-left:4px;padding:1px 7px;border-radius:9px;background:#dff1e2;color:#1f6b33;font-size:10.5px;font-weight:700;white-space:nowrap}.cx-paid.cx-paid-p{background:#fbeccc;color:#8a5a0a}'
    + '.cx-table .mp-chip{font-size:11.5px;padding:2px 9px}.cx-table .mp-chip.cx-ch-pay{background:#ece8fb;color:#5546b8}.cx-table td.cx-stcell .cx-mini{margin-left:6px}.cx-table td.cx-stcell>.mp-chip:first-child{display:inline-block;min-width:172px;box-sizing:border-box;text-align:center}.cx-table td.cx-next{white-space:nowrap}.cx-table td.cx-next .cx-mini,.cx-table td.cx-next .cx-sendfab{margin:0}'
    + '.cx-table td.cx-facts{text-align:right;white-space:nowrap}.cx-table td.cx-facts.cx-facts-l{text-align:left}'
    // 23/12 (Matt: "alinha as invoices uma embaixo da outra"): colunas fixas, iguais em todas as pastas
    + '.cx-fgrid{display:grid;grid-template-columns:minmax(124px,max-content) minmax(104px,max-content) max-content;column-gap:8px;align-items:center;justify-content:start}.cx-fgrid>span{white-space:nowrap}.cx-fgrid .cx-mini,.cx-fgrid .cx-fprop{margin-right:0!important}.cx-fgrid .cx-mini+.cx-mini{margin-left:4px}'
    + '.cx-plost{padding:6px 2px 2px;white-space:normal}.cx-table .cx-mini.cx-mini-lost{border-color:#d9b3ad;color:#9a2b1e}.cx-table .cx-mini.cx-mini-lost:hover{background:#fbeeec}.cx-link.cx-link-del{color:#9a2b1e}.cx-oproj{padding:8px 4px 2px;white-space:normal}.cx-lote{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:5px;background:#2b2621;color:#fff;font-size:10.5px;font-weight:700;letter-spacing:.02em;vertical-align:middle}'
    + '.cx-table .cx-more{border:1px solid #cfc7ba;background:#fff;color:#3a332a;border-radius:6px;width:26px;height:24px;font-size:12px;line-height:1;cursor:pointer;padding:0}.cx-table .cx-more:hover,.cx-table .cx-more.is-on{background:#3a332a;color:#fff;border-color:#3a332a}.cx-table .cx-more.cx-more-l{width:20px;height:20px;font-size:10px;margin-right:6px;flex:0 0 auto;vertical-align:middle}'
    + '.cx-lmot{display:inline-block;padding:2px 9px;border-radius:999px;background:#f6e3df;color:#8a2f22;font-size:11.5px;font-weight:600}.cx-losttab .cx-lrow{cursor:pointer}.cx-more-lost{border:1px solid #cfc7ba;background:#fff;color:#3a332a;border-radius:6px;width:26px;height:24px;font-size:12px;line-height:1;cursor:pointer;padding:0;margin-left:6px;vertical-align:middle}.cx-more-lost:hover,.cx-more-lost.is-on{background:#3a332a;color:#fff;border-color:#3a332a}'
    + '.cx-table .cx-mini.cx-mini-go{background:#7a4a1e;border-color:#7a4a1e;color:#fff}.cx-table .cx-mini.cx-mini-go:hover{background:#5f3915}'
    + '.cx-table tr.cx-ord-on td{background:#faf6ee;border-bottom-color:transparent}'
    + '.cx-table tr.cx-ordexp td{background:#faf6ee;white-space:normal;padding:4px 14px 14px}'
    + '.cx-ocard .cx-pimg{align-self:stretch;min-height:150px;height:auto!important}'
    + '.cx-ocard .cx-obox{gap:4px 48px;margin-top:8px}.cx-ocard .cx-ocol{min-width:220px}'
    + '.cx-ocard .cx-okv{display:flex;gap:10px;font-size:12.5px;line-height:1.55}.cx-ocard .cx-okv span{color:#8a8073;min-width:110px}'
    + '.cx-oacts .cx-mini{height:32px!important;padding:0 14px!important;font-size:12.5px!important;border-radius:8px!important;margin:0!important;display:inline-flex;align-items:center;border:1px solid #e0d9cd;background:#fff;color:#3d3730;font-weight:600;cursor:pointer}'
    + '.cx-oacts .cx-mini:hover{background:#f6f2ec}.cx-oacts .cx-mini-pay,.cx-oacts .cx-mini-pay:hover{background:#1f7a4d;color:#fff;border-color:#1f7a4d}.cx-oacts .cx-mini-ok{color:#1f7a4d;border-color:#9fd3b6}'
    + '.cx-oacts .cx-oc-del{margin-left:auto!important;border:0;background:transparent;color:#9a2b1e}.cx-oacts small{align-self:center}'
    + '.cx-onote{white-space:normal;max-width:520px;margin-top:6px;font-size:12px}'
    + '.lc-card{display:grid;grid-template-columns:240px minmax(0,1.1fr) minmax(0,1.35fr) minmax(0,1fr);width:100%;box-sizing:border-box;border:1px solid #e3ddd3;border-radius:12px;background:#fff;overflow:hidden;margin:4px 0 8px;white-space:normal;text-align:left}'
    + '.lc-gal{position:relative;background:#efe9df;min-height:190px}.lc-gal img.cx-pimg{position:absolute;inset:0;width:100%!important;height:100%!important;object-fit:cover;border-radius:0!important}'
    + '.lc-gal0{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#a39a8c}'
    + '.lc-sec{padding:14px 16px;border-left:1px solid #eee7dc;display:flex;flex-direction:column;gap:8px;min-width:0;white-space:normal}.lc-off{background:#fbf9f6}'
    + '.lc-hd{display:flex;align-items:center;gap:8px;font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#8a8073}'
    + '.lc-dot{width:18px;height:18px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:10px;color:#fff;background:#cfc6b8;flex:none;letter-spacing:0}.lc-dot.on{background:#2b2621}.lc-dot.ok{background:#2f6b3a}'
    + '.lc-st{margin-left:auto;font-size:11px;font-weight:600;letter-spacing:0;text-transform:none;padding:2px 9px;border-radius:10px;background:#efe9df;color:#6b6259}.lc-st.green{background:#e3f1e6;color:#2f6b3a}.lc-st.amber{background:#fbefdc;color:#8a5a14}.lc-st.lc-stx{background:none;padding:0}'
    + '.lc-ttl{font-size:16px;font-weight:700;color:#2b2621}.lc-sub{font-size:12px;color:#7a7268}'
    + '.lc-kv{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;font-size:12.5px}.lc-kv span{color:#8a8073}.lc-kv b{font-weight:600;color:#2b2621;overflow-wrap:anywhere}.lc-big{font-size:17px;font-weight:700;color:#2b2621!important}'
    + '.lc-vazio{font-size:12.5px;color:#9a9186;line-height:1.5}'
    + '.lc-bar{height:6px;border-radius:3px;background:#efe9df;overflow:hidden}.lc-bar i{display:block;height:100%;background:#c98a2b}'
    + '.lc-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto;padding-top:4px}'
    + '.lc-btns .lc-b,.lc-btns .cx-mini{height:30px!important;padding:0 11px!important;border:1px solid #e0d9cd!important;border-radius:8px!important;background:#fff!important;font-size:12px!important;font-weight:600!important;display:inline-flex!important;align-items:center;gap:5px;color:#3d3730!important;margin:0!important;cursor:pointer;line-height:1!important;white-space:nowrap}'
    + '.lc-btns .lc-b:hover,.lc-btns .cx-mini:hover{background:#f6f2ec!important}'
    + '.lc-btns .pri{background:#2b2621!important;color:#fff!important;border-color:#2b2621!important}.lc-btns .go,.lc-btns .cx-mini-go{background:#6e4527!important;color:#fff!important;border-color:#6e4527!important}'
    + '.lc-btns .cx-mini-pay{background:#1f7a4d!important;color:#fff!important;border-color:#1f7a4d!important}.lc-btns .ok,.lc-btns .cx-mini-ok{color:#1f7a4d!important;border-color:#9fd3b6!important}'
    + '.lc-btns .lc-red{border:0!important;background:transparent!important;color:#9a2b1e!important}.lc-btns .lc-red:hover{background:#fbeeec!important}.lc-btns .lc-end{margin-left:auto!important}'
    + '.lc-card{height:236px}.lc-sec{overflow:hidden auto}.lc-gal{min-height:0}'
    + '.lc-kv.lc-kv2{grid-template-columns:auto 1fr auto 1fr;column-gap:12px}.lc-kv2 .lc-tot{grid-column:1 / -1;display:flex;align-items:baseline;gap:10px;margin-top:2px}'
    + '@media (max-width:1100px){.lc-card{height:auto}.lc-card{grid-template-columns:180px 1fr 1fr}.lc-card .lc-sec:last-child{grid-column:2 / -1;border-top:1px solid #eee7dc}}'
    + '.cx-obox{display:flex;flex-wrap:wrap;gap:10px 40px}.cx-ocol{min-width:200px}.cx-ocol h5{margin:0 0 6px;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#8a8073;font-weight:700}'
    + '.cx-okv{display:flex;gap:10px;font-size:12.5px;line-height:1.7}.cx-okv span{color:#8a8073;min-width:110px}.cx-okv b{font-weight:600;color:#2b251d}.cx-otools>div{margin-bottom:8px}'
    + '.cx-fstatus{margin-left:8px;font-weight:400}.cx-fquem{margin-left:8px;font-weight:400;font-size:11.5px;color:#7a6b55}',
    '.cx-table tfoot .cx-tot td{font-weight:700;border-top:2px solid var(--line,#d9d3c8);padding-top:10px;padding-bottom:10px;background:var(--panel-2,#faf8f4)}',
    '.cx-tagp{font-size:10px;text-transform:uppercase;letter-spacing:.05em;border:1px solid var(--border,#e0ddd6);border-radius:10px;padding:1px 6px;color:var(--muted,#766f64)}',
    '.cx-dnote{font-size:10.5px;line-height:1.15;color:#9a958c;font-weight:400;white-space:nowrap}.cx-dnote-ok{color:#2f6f4f}#cx-tree{margin:4px 0 12px}.cx-r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.cx-table th.cx-r{text-align:right!important}.cx-loja{white-space:nowrap;max-width:180px;overflow:hidden;text-overflow:ellipsis}.cx-chip.cx-back{border-style:dashed}',
    '#cx-panel{margin-top:12px}.cx-chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}',
    '.cx-chip{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--border,#e0ddd6);background:#fff;color:var(--text,#2b2621);border-radius:20px;padding:5px 12px;font-size:13px;margin:0;cursor:pointer}.cx-chip i{width:11px;height:11px;border-radius:50%;display:inline-block}.cx-chip.on{border-color:var(--accent,#8a5a34);box-shadow:0 0 0 1px var(--accent,#8a5a34)}.cx-chip.off{opacity:.45}',
    '#cx-panel .cx-chips .cx-chip:not(.on):not(.off){opacity:1}',
    '.cx-filters{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:10px}.cx-filters input{padding:7px 10px;border:1px solid var(--border,#e0ddd6);border-radius:8px;font-size:13px;background:#fff;width:320px;max-width:100%;flex:0 1 320px;margin:0;display:inline-block}.cx-filters button{margin:0}',
    '.cx-pg{display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:11px;font-size:11.5px;font-weight:600;white-space:nowrap}.cx-pg-wait{background:#fbefdc;color:#8a5a14}.cx-pg-ok{background:#e3f1e6;color:#2f6b3a}.cx-pg-half{background:#e8eefb;color:#2c5aa0}.cx-invtx{font-size:12px;font-weight:600;color:#3d3730;font-variant-numeric:tabular-nums}.cx-invtx0{color:#b3a996}.lc-tot{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}',
    '.cx-cols{display:grid;grid-template-columns:.9fr 1.2fr 1.2fr 1.2fr 1.2fr;gap:12px;margin-bottom:12px}',
    '.cx-col{border:1px solid var(--border,#e0ddd6);border-radius:12px;background:#fff;display:flex;flex-direction:column;min-width:0;position:relative}',
    '.cx-col:not(:last-child)::after{content:"›";position:absolute;right:-9px;top:50%;transform:translateY(-50%);font-size:18px;color:var(--muted,#766f64);background:var(--panel,#fff);line-height:1;z-index:1}',
    '.cx-col h5{margin:0;padding:9px 12px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#766f64);border-bottom:1px solid var(--border,#e0ddd6);display:flex;justify-content:space-between}.cx-col h5 span{font-weight:400}',
    '.cx-dd-btn,.cx-dd-btn:hover,.cx-dd-btn:focus,.cx-dd-btn:active{background:none!important;box-shadow:none!important;transform:none!important}.cx-dd:not(.has):not(.on):hover{background:var(--bg,#f7f6f3)}',
    '.cx-dd{min-height:0}.cx-dd-btn{display:flex;align-items:center;gap:10px;width:100%;margin:0;padding:9px 12px;border:0;background:none;border-radius:12px;color:var(--text,#2b2621);cursor:pointer;text-align:left;font-size:13px;min-width:0}',
    '.cx-dd-btn:disabled{cursor:default;opacity:.55}.cx-dd-l{font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#766f64);flex:none}',
    '.cx-dd-v{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}.cx-dd-q{flex:none;white-space:nowrap}.cx-dd-q small{font-size:11px;color:var(--muted,#766f64)}.cx-dd-a{font-style:normal;color:var(--muted,#766f64);flex:none}',
    '.cx-dd.has,.cx-dd-fab.on{background:var(--accent,#8a5a34);border-color:var(--accent,#8a5a34)}.cx-dd.has .cx-dd-btn,.cx-dd-fab.on .cx-dd-btn{color:#fff}.cx-dd.has .cx-dd-l,.cx-dd.has .cx-dd-a,.cx-dd.has .cx-dd-q small,.cx-dd-fab.on .cx-dd-l,.cx-dd-fab.on .cx-dd-q small{color:rgba(255,255,255,.8)}',
    '.cx-dd-pop{display:none;position:absolute;left:-1px;right:-1px;top:calc(100% + 4px);z-index:40;background:#fff;border:1px solid var(--border,#e0ddd6);border-radius:12px;box-shadow:0 12px 34px rgba(0,0,0,.18);min-width:260px}.cx-dd.open .cx-dd-pop{display:block}',
    '.cx-col-b{max-height:300px;overflow:auto;padding:4px}.cx-col-e{margin:10px 8px;font-size:12px}',
    '.cx-col-s{display:flex;align-items:center;gap:6px;padding:5px 10px;border-bottom:1px solid var(--border,#e0ddd6);color:var(--muted,#766f64)}.cx-col-s svg{width:14px;height:14px;flex:none}',
    '.cx-col-s input{border:0;outline:0;background:none;font-size:13px;padding:2px 0;margin:0;width:100%;min-width:0;color:var(--text,#2b2621)}',
    '.cx-ci{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;margin:0;padding:7px 9px;border:0;border-radius:8px;background:none;color:var(--text,#2b2621);text-align:left;cursor:pointer;font-size:13px}.cx-ci:hover{background:var(--bg,#f7f6f3)}',
    '.cx-ci.on{background:var(--accent,#8a5a34);color:#fff}.cx-ci.on small{color:rgba(255,255,255,.8)}',
    '.cx-ci-n{min-width:0;display:flex;flex-direction:column;overflow:hidden}.cx-ci-n,.cx-ci-n small{white-space:nowrap;text-overflow:ellipsis}.cx-ci-n small,.cx-ci-q small{font-size:11px;color:var(--muted,#766f64);overflow:hidden}',
    '.cx-ci-q{display:flex;flex-direction:column;align-items:flex-end;flex:none}',
    '@media (max-width:900px){.cx-cols{grid-template-columns:1fr 1fr}.cx-col::after{display:none}}',
    '.cx-table td,.cx-table th{white-space:nowrap}.cx-table .r{text-align:right}.cx-table .cx-addr{white-space:normal;max-width:260px;font-size:12px;color:var(--muted,#766f64)}.cx-table tbody tr{cursor:pointer}.cx-table button{margin:0;padding:3px 10px;font-size:12px}',
    '.cx-stage{display:inline-flex;align-items:center;gap:6px}.cx-stage i{width:10px;height:10px;border-radius:50%;display:inline-block}',
    '.cx-map{height:560px;border-radius:12px;border:1px solid var(--border,#e0ddd6);overflow:hidden;z-index:0}',
    '@media (max-width:720px){.cx-map{height:420px}.cx-f{min-width:100%}}',
    // 03/12 (Matt: "não quero rolar pro lado"): tabela da Central mais enxuta pra caber na tela (~1600 px em vez de ~1975)
    '.cx-main td,.cx-main th{padding-left:5px!important;padding-right:5px!important}table.cx-main{font-size:12.5px}table.cx-main th{font-size:11px}'
      + 'table.cx-main td.cx-stcell>.mp-chip:first-child{min-width:104px!important}table.cx-main td.cx-stcell .mp-pack-bar{width:26px!important;min-width:0!important}table.cx-main td.cx-stcell .mp-chip+.mp-chip{margin-left:4px}'
      + 'table.cx-main td.cx-store{max-width:80px!important}table.cx-main td.cx-quem{max-width:72px!important}table.cx-main td.cx-item{max-width:160px!important}'
      + 'table.cx-main .cx-pg{font-size:10.5px;padding-left:6px;padding-right:6px}table.cx-main .cx-mini{padding:2px 5px}table.cx-main .cx-orig{font-size:9.5px;padding:1px 5px}'
      + '.cx-fstore.cx-fstore-0{background:none}.cx-table tr.cx-frow .cx-fquem{display:inline-block;width:180px;margin-left:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle}.cx-fnm{display:inline-block;width:250px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle}.cx-table tr.cx-frow .cx-fn{display:inline-block;min-width:24px;text-align:center;vertical-align:middle}.cx-fstore{width:170px;text-align:center;box-sizing:border-box;'+'display:inline-block;margin-left:6px;padding:1px 8px;border-radius:6px;background:#3d3730;color:#fff;font-size:11.5px;font-weight:700;letter-spacing:.2px;vertical-align:middle;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '.cx-fpflex{display:flex;align-items:center;gap:14px}.cx-fprod{display:inline-flex;align-items:baseline;gap:5px;color:#2f6f4f}.cx-fprod b{font-size:20px;font-weight:800;line-height:1}.cx-fprod small,.cx-fent small{font-size:11px;font-weight:500;color:#6b665e}.cx-fent{display:inline-flex;flex-direction:column;line-height:1.15}.cx-fent b{font-size:13px;font-weight:700;color:#3d3730}.cx-fent.is-late b{color:#b3261e}'
      + 'td.cx-fpay{white-space:nowrap;font-size:12px;font-weight:500}td.cx-fpay .cx-fpw{display:grid;grid-template-columns:108px 128px max-content;align-items:center;column-gap:8px}td.cx-fpay .cx-fpv{color:#2f6f4f;text-align:right;font-variant-numeric:tabular-nums}td.cx-fpay .cx-fpd{color:#9a5b12}td.cx-fpay .cx-fpall{grid-column:1 / span 2;text-align:left}td.cx-fpay .cx-mini{margin:0;justify-self:start}/* 04/12 (Matt: tirar a barra de rolagem de baixo, caber tudo na tela): pasta mais estreita, Pago/Devido empilhados e dias/entrega numa coluna só */.cx-fnm{width:clamp(130px,11vw,200px)}.cx-fstore{width:clamp(100px,7.5vw,140px)}.cx-fquem{width:clamp(80px,7vw,130px)}.cx-frow .cx-fpack .mp-pack-bar{width:36px}.cx-fpflex{display:grid;grid-template-columns:auto auto;column-gap:12px;row-gap:1px;align-items:center;justify-content:start}.cx-fpflex>.cx-fpw{grid-column:1;grid-row:1 / span 2}.cx-fpflex>.cx-fprod{grid-column:2;grid-row:1}.cx-fpflex>.cx-fent{grid-column:2;grid-row:2;display:inline-flex;align-items:baseline;gap:4px}.cx-fprod b{font-size:15px}.cx-fpay .cx-fpw{grid-template-columns:auto auto;column-gap:8px;row-gap:1px}.cx-fpay .cx-fpv{grid-column:1;text-align:left;font-size:11.5px;line-height:1.2}.cx-fpay .cx-fpall{grid-column:1}.cx-fpay .cx-fpw>.cx-mini{grid-column:2;grid-row:1 / span 2}/* 10/12: botão embaixo do Pago/Saldo (sem rolar pro lado) */.cx-fpay .cx-fpw>.cx-mini{grid-column:1;grid-row:auto;margin-top:2px}.cx-fnm{width:clamp(110px,9vw,160px)!important}.cx-fstore{width:clamp(90px,6.5vw,120px)!important}.cx-fquem{width:clamp(70px,6vw,120px)!important;max-width:120px;overflow:hidden;text-overflow:ellipsis}td.cx-fpay .cx-fpw,.cx-fpay .cx-fpw{grid-template-columns:max-content!important}.cx-fpay .cx-fpall,.cx-fpay .cx-fpv{grid-column:1!important}.cx-fpay .cx-fpw>.cx-mini{grid-column:1!important;grid-row:auto!important}/* 10/12 (3ª): coluna do pagamento com largura fixa = datas alinhadas uma embaixo da outra */.cx-fpflex{grid-template-columns:126px auto!important;justify-content:start}.cx-fpflex>.cx-fpw{justify-items:start;min-width:0}.cx-fpay .cx-fpv{text-align:left!important}'
      // 01/01 (Matt: "o nome da pasta tá sempre curtinho, aumenta essa coluna" + cliente do Business Center no meio):
      // linha cinza em colunas; o nome cresce até 420 px com o espaço que sobrar e o resto fica alinhado
      + '.cx-fl{display:grid;align-items:center;column-gap:7px;grid-template-columns:10px 18px minmax(170px,420px) 26px clamp(90px,6.5vw,120px) clamp(70px,6vw,120px) minmax(90px,190px) minmax(0,1fr)}.cx-fl.cx-fl-p{column-gap:5px;grid-template-columns:10px 18px minmax(170px,420px) 26px clamp(90px,6.5vw,120px) clamp(70px,6vw,120px) minmax(84px,112px) minmax(146px,1fr)}.cx-fl .cx-fpack{margin-left:0!important}'
      + '.cx-table .cx-fl .cx-fnm,.cx-table .cx-fl .cx-fstore,.cx-table .cx-fl .cx-fquem{width:auto!important;max-width:none!important;margin:0!important}.cx-table .cx-fl .cx-fn{margin:0}.cx-fl>*{min-width:0}'
      + '.cx-table .cx-fl .cx-fcont{display:block;width:100%;min-width:0;margin:0;padding:2px 0;border:0;background:none;color:#1f4f8a;font-size:12.5px;font-weight:600;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cx-table .cx-fl .cx-fcont:hover{text-decoration:underline;background:none;color:#1f4f8a}.cx-table .cx-fl .cx-fcont.cx-fcont-0{color:#8a857c;font-weight:400}'
  ].join('\n');
  document.head.appendChild(st);
}

// portal.html?order=<id> (aberto pelo "Open order →" numa aba nova): espera o
// login, vai pra Central e abre a tela do pedido. Tira o parâmetro do endereço
// pra um F5 não reabrir à força.
(function cxAbrePedidoDoLink() {
  let id = null;
  try { id = new URLSearchParams(window.location.search).get('order'); } catch (e) { /* sem link */ }
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return;
  let tent = 0;
  const tenta = () => {
    tent++;
    const pronto = typeof currentUser !== 'undefined' && currentUser && typeof openOrderDetail === 'function';
    if (!pronto) { if (tent < 60) setTimeout(tenta, 500); return; }
    try { const u = new URL(window.location.href); u.searchParams.delete('order'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { /* fica */ }
    const tab = document.querySelector('.portal-tab-btn[data-tab="po-tab-my-orders"]'); if (tab) tab.click();
    setTimeout(() => { try { openOrderDetail(id); } catch (e) { console.error('[abrir pedido do link]', e); } }, 600);
  };
  setTimeout(tenta, 800);
})();

// portal.html?central=1 (botão "Projetos na Central" da ficha do lead, ERP ›
// Central de Negócios, 31/12): abre a Central de Pedidos já com a busca feita. O
// texto vem do localStorage (mesma origem), nunca do endereço.
(function cxBuscaDoErp() {
  let liga = false;
  try { liga = new URLSearchParams(window.location.search).get('central') === '1'; } catch (e) { /* sem link */ }
  if (!liga) return;
  let q = '';
  try { q = localStorage.getItem('legno_central_busca') || ''; localStorage.removeItem('legno_central_busca'); } catch (e) { /* abre sem filtro */ }
  try { const u = new URL(window.location.href); u.searchParams.delete('central'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { /* fica */ }
  let tent = 0, clicou = false;
  const tenta = () => {
    if (++tent > 80) return;
    if (typeof currentUser === 'undefined' || !currentUser) { setTimeout(tenta, 500); return; }
    if (!clicou) { const tab = document.querySelector('.portal-tab-btn[data-tab="po-tab-my-orders"]'); if (tab) { tab.click(); clicou = true; } setTimeout(tenta, 700); return; }
    const i = document.querySelector('#po-tab-my-orders .mp-search-input');
    if (!i) { setTimeout(tenta, 500); return; }
    if (q) { i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); }
  };
  setTimeout(tenta, 800);
})();

window.LegnoCentralPlus = { ligado: cxOn, recarregar: () => { cxState.scope = null; cxState.extraFor = ''; cxState.lostLoaded = false; if (typeof mpLoad === 'function') mpLoad(); } };

// BOTÃO "Enviar pro pedido" DO EDITOR ESCONDIDO (22/11, Matt, com print do
// aviãozinho da barra do Projetos: "ocultar esse pedido, vamos pela central
// só"). Some só pra quem TEM a Central nova (cxOn — hoje o admin, por causa do
// CX_SO_ADMIN): quem ainda não tem o ENVIAR FÁBRICA da Central continua com o
// botão, senão ficaria sem nenhum jeito de mandar pedido. Com CX_SO_ADMIN =
// false ele some pra todo mundo. Só esconde — sendProjectToOrder não mudou (é
// ele que o ENVIAR FÁBRICA usa). Voltar o botão: localStorage.legno_envio_editor = '1'.
(function cxEscondeEnvioDoEditor() {
  try {
    const st = document.createElement('style'); st.id = 'cx-envio-css';
    st.textContent = 'body.cx-envio-central #po-proj-send-to-order-btn{display:none !important}';
    document.head.appendChild(st);
  } catch (e) { return; }
  const aplica = () => {
    let liga = false;
    try { liga = cxOn() && localStorage.getItem('legno_envio_editor') !== '1'; } catch (e) { liga = false; }
    if (document.body) document.body.classList.toggle('cx-envio-central', !!liga);
  };
  aplica();
  setInterval(aplica, 2000);
})();

// ---------- CENTRAL SE ATUALIZA SOZINHA (02/12, Matt: "não quero ficar apertando refresh… a Central toda") ----------
// A cada 20 s (aba visível, Central aberta) lê uma "impressão digital" leve dos pedidos e projetos que
// a pessoa enxerga; mudou algo (pagamento, etapa, invoice, link, projeto salvo…) → recarrega a Central
// inteira, mantendo a rolagem. A cada 3 min recarrega mesmo sem mudança (pega o Packing % das peças
// apontadas). Nunca recarrega com janela/menu aberto ou com o cursor num campo.
// Admin: a cada 2 min confere no QuickBooks as invoices em aberto (reserva caso o webhook falhe).
(function cxAutoAtualiza() {
  const CHECA_MS = 20000, CHEIO_MS = 600000, QB_MS = 120000; // 03/12: recarga cheia sem mudança 3 → 10 min (Matt: "fica travada uns segundos")
  let marca = null, ultCheio = Date.now(), ultQb = 0, rodando = false;
  const centralAberta = () => { const t = document.getElementById('po-tab-my-orders'); return !!(t && t.offsetParent !== null && document.visibilityState === 'visible'); };
  const ocupado = () => {
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
    if (document.querySelector('#cx-ct, #cx-pay, #cx-paycfg, #cx-fpreg, #cx-invman, #cx-sf, #pcl, #lcm-pop, #cx-hmenu, #atp-ov, #ltx-ov, #pp-card, #pp-add, #cx-pk, #po-help-modal.open')) return true;
    try { if (cxState.fmenu || cxState.qbBusy || cxState.scopeBusy || cxState.pay) return true; } catch (e) { /* sem estado */ }
    return false;
  };
  async function impressao() {
    const sb = supabaseClient;
    let cols = 'id, status, paid_at, qbo_paid_at, qbo_balance, qbo_invoice_id, finance_released_at, pickup_released_at, delivered_at, invoice_number, payment_link, pay_method, pay_deposit_at, receipt_path, amount_paid';
    let r = await sb.from('orders').select(cols).limit(3000);
    if (r.error) r = await sb.from('orders').select('id, status, paid_at, finance_released_at, pickup_released_at, delivered_at').limit(3000);
    if (r.error) return null;
    const p = await sb.from('user_projects').select('id, updated_at', { count: 'exact' }).order('updated_at', { ascending: false }).limit(1);
    const ord = (r.data || []).map((o) => Object.values(o).join('|')).sort().join('#');
    // ligação ou nome de contato mudou no Business Center (01/01); sem acesso = 0, não atrapalha
    let ct = '';
    try {
      const [lk, ld] = await Promise.all([sb.from('site_lead_projetos').select('lead_id, project_id, created_at', { count: 'exact' }).order('created_at', { ascending: false }).limit(1), sb.from('site_leads').select('updated_at').order('updated_at', { ascending: false }).limit(1)]);
      ct = (lk.count || 0) + JSON.stringify(lk.data || '') + JSON.stringify(ld.data || '');
    } catch (e) { /* sem a 456 */ }
    return ct + '§' + ord + '§' + (p.count || 0) + '§' + ((p.data && p.data[0] && p.data[0].updated_at) || '');
  }
  async function recarrega() {
    const y = window.scrollY;
    // 03/12 (Matt: "a pasta fica toda branca e depois entra... só trocar os números"): NÃO zera o
    // scope — a tela continua com os dados de antes enquanto os novos chegam por trás
    // (cxLoadScope(true) monta tudo, inclusive preços, e só então troca e redesenha).
    cxState.lostLoaded = false;
    if (typeof mpLoad === 'function') await mpLoad();
    if (!ocupado()) await cxLoadScope(true);
    setTimeout(() => { try { window.scrollTo(0, y); } catch (e) { /* sem rolagem */ } }, 50);
  }
  async function passo() {
    if (rodando || typeof supabaseClient === 'undefined' || !centralAberta() || ocupado()) return;
    rodando = true;
    try {
      const s = cxState.scope;
      // admin: QuickBooks em aberto → confere o saldo lá (o webhook é o caminho normal)
      if (s && cxAdmin() && s.qbo && s.qbo.connected && Date.now() - ultQb > QB_MS) {
        ultQb = Date.now();
        const ids = (s.orders || []).filter((o) => !o._proj && o.qbo_invoice_id && !o.qbo_paid_at && !o.paid_at).map((o) => o.id);
        for (let i = 0; i < ids.length; i += 60) { try { await cxQbCall('qbo-invoice', { action: 'sync', order_ids: ids.slice(i, i + 60) }); } catch (e) { break; } }
      }
      const m = await impressao();
      if (m == null) return;
      const mudou = marca !== null && m !== marca;
      marca = m;
      if ((mudou || Date.now() - ultCheio > CHEIO_MS) && !ocupado()) { ultCheio = Date.now(); await recarrega(); }
    } catch (e) { /* tenta de novo no próximo ciclo */ } finally { rodando = false; }
  }
  setInterval(passo, CHECA_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(passo, 500); });
})();

// OCULTAR VALORES (03/12, Matt: "um olho no cabeçalho dos preços, pro dealer ocultar quando está na
// frente do cliente... posso ocultar e desocultar"). Só desfoca na TELA (classe no body); lembrado
// neste navegador (localStorage legno_cx_ocultar). O olho entra no 1º título de preço da tabela.
(function cxOlhoValores() {
  // por LOGIN neste navegador (03/12): quem está acima/abaixo na árvore não herda
  const chave = () => 'legno_cx_ocultar_' + ((typeof currentUser !== 'undefined' && currentUser && currentUser.id) || 'anon');
  let off = false; let quem = null;
  const relê = () => { const k = chave(); if (k === quem) return; quem = k; try { off = localStorage.getItem(k) === '1'; } catch (e) { off = false; } aplica(); };
  const css = document.createElement('style');
  css.textContent = 'body.cx-money-off .cx-main td.cx-r,body.cx-money-off .cx-main .cx-fpay,body.cx-money-off .cx-main tfoot td,body.cx-money-off #cx-tree .cx-ci-q small,body.cx-money-off #cx-tree .cx-dd-q,body.cx-money-off .cx-foot>.hint,body.cx-money-off .cx-main tr.cx-ordexp,body.cx-money-off .cx-main tr.cx-projexp .lc-money'
    + '{visibility:hidden}'
    + '.cx-eye{border:0!important;background:none!important;box-shadow:none!important;width:auto!important;height:auto!important;padding:0 4px 0 0!important;margin:0;cursor:pointer;color:#8a8378!important;vertical-align:middle;line-height:0}.cx-eye:hover{color:#3d3730!important}.cx-eye svg{width:16px;height:16px}';
  document.head.appendChild(css);
  const OLHO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const FECHADO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.1-5.9M9.9 5.2A9.6 9.6 0 0 1 12 5c6.5 0 10 7 10 7a18.6 18.6 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2"/><path d="M2 2l20 20"/></svg>';
  const tit = () => { const L = (typeof cxLang === 'function' ? cxLang() : 'en'); return off ? ({ pt: 'Mostrar valores', es: 'Mostrar valores' }[L] || 'Show amounts') : ({ pt: 'Ocultar valores', es: 'Ocultar valores' }[L] || 'Hide amounts'); };
  const aplica = () => {
    document.body.classList.toggle('cx-money-off', off);
    document.querySelectorAll('.cx-eye').forEach((b) => { b.innerHTML = off ? FECHADO : OLHO; b.title = tit(); });
  };
  const poe = () => {
    document.querySelectorAll('.cx-main thead tr').forEach((tr) => {
      if (tr.querySelector('.cx-eye')) return;
      const th = tr.querySelector('th.cx-r'); if (!th) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cx-eye';
      b.innerHTML = off ? FECHADO : OLHO; b.title = tit();
      th.insertBefore(b, th.firstChild);
    });
  };
  // captura: o título de preço também ordena a coluna — o clique no olho não pode ordenar
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.cx-eye'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    off = !off;
    try { localStorage.setItem(chave(), off ? '1' : '0'); } catch (er) { /* sem storage */ }
    aplica();
  }, true);
  const vigia = () => { try { if (document.body) relê(); poe(); } catch (e) { /* sem tabela */ } };
  new MutationObserver(vigia).observe(document.documentElement, { childList: true, subtree: true });
  if (document.body) aplica(); else document.addEventListener('DOMContentLoaded', aplica);
  vigia();
})();


// JANELA DA COLETA (03/12, migration 383): fotos, rubrica, PDF, responsável, data/hora
(function cxColetaJanela() {
  const st = document.createElement('style');
  st.textContent = '.cx-pkbtn{border:1px solid #d3cfc8!important;background:#fff!important;color:#3d3730!important;border-radius:6px;padding:0 5px!important;height:22px;line-height:20px;font-size:12px;cursor:pointer;vertical-align:middle;width:auto!important}'
    + '#cx-pk{position:fixed;inset:0;z-index:6000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center}#cx-pk .bx{background:#fff;border-radius:14px;width:min(980px,94vw);max-height:92vh;overflow:auto;padding:20px 24px;color:#2b2621}'
    + '#cx-pk h3{margin:0 0 4px;font-size:20px}#cx-pk .g{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;margin-top:12px}#cx-pk .g img{width:100%;height:160px;object-fit:cover;border-radius:10px;cursor:zoom-in;background:#eee}'
    + '#cx-pk .kv{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0}#cx-pk .kv small{display:block;color:#8a8378;font-size:11px;text-transform:uppercase}#cx-pk .kv b{font-size:14px}'
    + '#cx-pk .sig{background:#faf8f5;border:1px solid #e6e1d8;border-radius:10px;padding:8px;display:inline-block}#cx-pk .sig img{height:70px}#cx-pk .acts{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}#cx-pk .acts button,#cx-pk .acts a{border:1px solid #d3cfc8;background:#fff;color:#2b2621;border-radius:8px;padding:8px 14px;font:inherit;cursor:pointer;text-decoration:none}';
  document.head.appendChild(st);
  const T = (pt, en, es) => ({ pt, en, es }[cxLang()] || en);
  async function url(path) { if (!path) return null; const r = await supabaseClient.storage.from('pickup-photos').createSignedUrl(path, 3600); return r.error ? null : r.data.signedUrl; }
  async function abre(id) {
    const s = cxState.scope || {}; const p = (s.pickupsById || {})[id]; if (!p) return;
    const quando = new Date(p.picked_at);
    const dt = quando.toLocaleDateString() + ' ' + quando.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    document.getElementById('cx-pk')?.remove();
    const ov = document.createElement('div'); ov.id = 'cx-pk';
    ov.innerHTML = '<div class="bx"><h3>' + cEsc(T('Coleta', 'Pickup', 'Retiro')) + ' · Invoice ' + cEsc(p.invoice_number || '—') + '</h3><div style="color:#8a8378">' + cEsc(dt) + '</div>'
      + '<div class="kv"><div><small>' + cEsc(T('Responsável', 'Picked up by', 'Responsable')) + '</small><b>' + cEsc(p.responsible_name) + '</b></div>'
      + '<div><small>' + cEsc(T('Volumes', 'Volumes', 'Volúmenes')) + '</small><b>' + (p.volumes_n != null ? p.volumes_n : '—') + '</b></div>'
      + '<div><small>' + cEsc(T('Peso', 'Weight', 'Peso')) + '</small><b>' + (p.weight_kg != null ? cEsc(p.weight_kg + ' kg / ' + Math.round(Number(p.weight_kg) * 2.20462) + ' lb') : '—') + '</b></div>'
      + '<div><small>' + cEsc(T('Registrado por', 'Registered by', 'Registrado por')) + '</small><b>' + cEsc(String(p.picked_by_email || '—').split('@')[0]) + '</b></div></div>'
      + (p.note ? '<p><small style="color:#8a8378">OBS</small><br>' + cEsc(p.note) + '</p>' : '')
      + '<div class="sig" id="cx-pk-sig">…</div>'
      + '<div class="g" id="cx-pk-g">' + (p.photos || []).map(() => '<img alt="">').join('') + '</div>'
      + '<div class="acts"><span id="cx-pk-pdf"></span><button type="button" data-pkx="1">' + cEsc(T('Fechar', 'Close', 'Cerrar')) + '</button></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target.closest('[data-pkx]')) ov.remove(); const im = e.target.closest('#cx-pk-g img'); if (im && im.src) window.open(im.src, '_blank'); });
    const su = await url(p.signature_path); const sg = document.getElementById('cx-pk-sig');
    if (sg) sg.innerHTML = su ? '<img src="' + su + '" alt="">' : '<small style="color:#8a8378">' + cEsc(T('sem rubrica', 'no signature', 'sin firma')) + '</small>';
    const imgs = document.querySelectorAll('#cx-pk-g img');
    (p.photos || []).forEach(async (f, i) => { const u = await url(f.path); if (u && imgs[i]) imgs[i].src = u; });
    const pu = await url(p.pdf_path); const pe = document.getElementById('cx-pk-pdf');
    if (pe && pu) pe.innerHTML = '<a href="' + pu + '" target="_blank" rel="noopener" style="background:#3d3730;color:#fff;border-color:#3d3730">📄 ' + cEsc(T('Comprovante (PDF)', 'Receipt (PDF)', 'Comprobante (PDF)')) + '</a>';
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-pickup]'); if (!b) return;
    e.preventDefault(); e.stopPropagation(); abre(b.getAttribute('data-pickup'));
  }, true);
  window.LegnoColeta = { abre };
})();

// DIAGNÓSTICO DA CENTRAL (08/12, caso Toledo no Edge): portal.html?diag=central
// abre uma caixa com o estado da Central nova pro login (sem precisar do Console).
(function () {
  try { if (!/[?&]diag=central\b/.test(location.search)) return; } catch (e) { return; }
  const box = document.createElement('pre');
  box.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:99999;max-width:520px;max-height:60vh;overflow:auto;background:#111;color:#9f9;font:12px/1.4 monospace;padding:10px;border-radius:8px;white-space:pre-wrap;margin:0';
  const erros = [];
  window.addEventListener('error', (e) => erros.push(String(e.message || e.error)));
  window.addEventListener('unhandledrejection', (e) => erros.push('promise: ' + String((e.reason && e.reason.message) || e.reason)));
  const pinta = () => {
    let d = {};
    try {
      const s = typeof cxState !== 'undefined' ? cxState : null;
      d = {
        user: typeof currentUser !== 'undefined' && currentUser ? currentUser.email : null,
        role: typeof currentUserProfile !== 'undefined' && currentUserProfile ? currentUserProfile.role : null,
        cx_existe: !!s, cx_on: typeof cxOn === 'function' ? cxOn() : null, cx_off: s ? !!s.off : null,
        scope_err: s && s.scope ? s.scope.err || null : 'sem scope',
        pedidos: s && s.scope ? s.scope.orders.length : null,
        pastas: s && s.scope ? [...new Set(s.scope.orders.map((o) => o._folder || '(sem)'))] : null,
        aba: s && s.net ? s.net.etapa : null,
        promob: typeof pbState !== 'undefined' ? pbState.ok : 'sem portal-52',
        mp_central: typeof mpState !== 'undefined' ? !!mpState.central : null,
        storage: (() => { try { localStorage.setItem('_t', '1'); localStorage.removeItem('_t'); return 'ok'; } catch (e) { return 'BLOQUEADO: ' + e.message; } })(),
        erros: erros.slice(-8)
      };
    } catch (e) { d = { falhou: String(e && e.message || e) }; }
    box.textContent = 'DIAGNÓSTICO CENTRAL (tire um print)\n' + JSON.stringify(d, null, 1);
    if (!box.parentNode && document.body) document.body.appendChild(box);
  };
  setInterval(pinta, 3000);
})();

// MENU ⋯ DA PASTA POR CIMA DA LISTA (15/12, Matt: "quando clica nas opções da
// pasta, ver inteiro por cima da planilha o dropdown"). A lista rola dentro de
// uma caixa que corta o que passa da borda; o menu passa a ser FIXO na tela,
// encostado no botão ⋯ (abre pra cima quando não cabe embaixo). Reposiciona
// a cada desenho da lista, rolagem e mudança de tamanho da janela.
(function () {
  let pend = false;
  function fixa() {
    pend = false;
    document.querySelectorAll('.cx-fmenu').forEach((m) => {
      const td = m.closest('td');
      const bt = td && td.querySelector('.cx-fdots');
      if (!bt) return;
      const r = bt.getBoundingClientRect();
      m.style.position = 'fixed';
      m.style.zIndex = '9000';
      m.style.left = 'auto';
      m.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
      m.style.maxHeight = (window.innerHeight - 16) + 'px';
      m.style.overflowY = 'auto';
      const h = m.offsetHeight;
      const embaixo = window.innerHeight - r.bottom - 8;
      const top = (h <= embaixo || r.top - 8 < h) ? Math.min(r.bottom + 2, Math.max(8, window.innerHeight - h - 8)) : r.top - h - 2;
      m.style.top = Math.max(8, top) + 'px';
    });
  }
  function agenda() { if (!pend) { pend = true; requestAnimationFrame(fixa); } }
  function liga() {
    new MutationObserver((ms) => {
      for (const mu of ms) for (const n of mu.addedNodes) {
        if (n.nodeType === 1 && (n.classList.contains('cx-fmenu') || (n.querySelector && n.querySelector('.cx-fmenu')))) { agenda(); return; }
      }
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('scroll', () => { if (document.querySelector('.cx-fmenu')) agenda(); }, true);
    window.addEventListener('resize', agenda);
  }
  if (document.body) liga(); else document.addEventListener('DOMContentLoaded', liga);
})();

// ---------- TELA MENOR (16/12, Matt: "a Natalia tem um scroll lateral que esconde muita coisa, o meu tiramos isso") ----------
// Mesma conta de administrador, outra tela: no monitor do Matt (1920) a lista cabe; num notebook
// (1280–1600) a lista de Pedidos de fábrica passava da tela (~1770 px com a pasta aberta) e escondia
// invoice, pagamento e o ⋯ / ▾ do pedido atrás da barra de rolagem de baixo.
// 1) até 1700 px: botões da pasta, detalhe do valor base e pagamento quebram em linhas;
// 2) se ainda não couber, a tabela encolhe (zoom, mínimo 75%) até caber — sem rolar pro lado.
(function cxTelaMenor() {
  try {
    if (!document.getElementById('cx-estreita')) {
      const st = document.createElement('style'); st.id = 'cx-estreita';
      st.textContent = '@media (max-width:1700px){'
        + '.cx-main td.cx-facts{white-space:normal!important;min-width:150px;max-width:210px}'
        + '.cx-main td.cx-facts>*{display:inline-block;margin:1px 4px 1px 0!important}.cx-main .cx-fgrid{display:block!important}.cx-main .cx-fgrid>span{display:inline-block;margin:1px 4px 1px 0}'
        + '.cx-main td.cx-r .cx-dnote{white-space:normal;max-width:120px;font-size:10px;line-height:1.25}'
        + '.cx-main td.cx-r{white-space:normal!important}.cx-main th{white-space:normal!important}'
        + '.cx-main td,.cx-main th{padding-left:5px;padding-right:5px}'
        + '.cx-main td.cx-fpay{white-space:normal!important}.cx-main td.cx-num{white-space:normal!important}}';
      document.head.appendChild(st);
    }
  } catch (e) { return; }
  const cabe = () => {
    document.querySelectorAll('table.cx-main').forEach((t) => {
      const wr = t.closest('.cx-inner, .cx-wrap') || t.parentElement;
      if (!wr || !t.offsetParent) return;
      const cur = parseFloat(t.style.zoom) || 1;
      if (cur === 1 && wr.scrollWidth <= wr.clientWidth + 1) return;
      t.style.zoom = '';
      const nat = t.offsetWidth, cw = wr.clientWidth;
      const z = nat > cw + 1 ? Math.max(0.75, Math.floor((cw / nat) * 1000) / 1000) : 1;
      t.style.zoom = z < 1 ? String(z) : '';
    });
  };
  setInterval(cabe, 800);
  window.addEventListener('resize', cabe);
})();
