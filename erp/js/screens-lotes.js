/* Legno ERP — telas do Lote e do Plano de Corte.
 *
 * Fluxo (é o do Cutrite, adaptado ao que a Legno já tem):
 *
 *   Lotes  →  Lote  →  Gerar plano  →  [rascunho na tela]  →  Salvar
 *                ↑                                              │
 *                └──────── histórico de planos ─────────────────┘
 *                                                               ↓
 *                                    baixa dos retalhos usados + entrada das sobras
 *
 * Duas coisas que valem lembrar ao mexer aqui:
 *
 * 1. GERAR NÃO MEXE NO ESTOQUE. O plano gerado é rascunho em memória
 *    (LOTES_UI._draft). Só o botão Salvar grava a versão, consome retalho e
 *    cadastra sobra. Dá pra gerar dez variações com parâmetros diferentes e
 *    salvar uma só.
 *
 * 2. AS TELAS SÃO FUNÇÕES SÍNCRONAS que devolvem HTML (contrato do roteador em
 *    app.js). O que precisa de estado vive em LOTES_UI._draft / _state e é
 *    redesenhado escrevendo em innerHTML de um container por id.
 */

const LOTES_UI = {};

LOTES_UI.BATCH_STATUS = {
  planejado:   { label: 'Planejado',   pill: 'erp-pill-neutral' },
  liberado:    { label: 'Liberado',    pill: 'erp-pill-info' },
  em_producao: { label: 'Em produção', pill: 'erp-pill-accent' },
  concluido:   { label: 'Concluído',   pill: 'erp-pill-ok' },
  cancelado:   { label: 'Cancelado',   pill: 'erp-pill-danger' }
};

LOTES_UI.PLAN_STATUS = {
  salvo:     { label: 'Salvo',     pill: 'erp-pill-info' },
  cortado:   { label: 'Cortado',   pill: 'erp-pill-ok' },
  cancelado: { label: 'Cancelado', pill: 'erp-pill-danger' }
};

LOTES_UI.OFFCUT_STATUS = {
  aguardando: { label: 'Aguardando corte', pill: 'erp-pill-neutral' },   // 384: sobra de plano ainda não cortado
  disponivel: { label: 'Disponível', pill: 'erp-pill-ok' },
  reservado:  { label: 'Reservado',  pill: 'erp-pill-warn' },
  consumido:  { label: 'Consumido',  pill: 'erp-pill-neutral' },
  descartado: { label: 'Descartado', pill: 'erp-pill-danger' }
};

/* Medida de corte: inteira pela regra do Matt (16/10 — até ,7 pra baixo, de
   ,8 pra cima, Pricing.arredondaMm). Espessura NÃO passa por aqui: usa
   LOTES_UI.esp, que mantém o comportamento antigo. */
LOTES_UI.mm = function (v) { return LOTES.mmCorte(Number(v) || 0).toLocaleString('pt-BR'); };
/* Espessura com UMA casa (27/11): 19,5 aparecia "20" e escondia que havia
   peça de 20 e de 19,5 na mesma cor (dois grupos/chapas). Inteiro fica inteiro. */
/* COR ESPECIAL (12/12, migration 408 — Matt: "ok" pro selo de compra):
   material fora do portfólio, comprado por pedido. Mostra no grupo do lote e
   no Gerar plano: chapa cadastrada, estimativa de chapas pela área (o número
   certo sai do plano de corte), rolos de fita e o termo assinado. */
LOTES_UI.especialHtml = function (g) {
  const c = g && g.color;
  if (!c || !c.is_special) return '';
  const comp = Number(c.special_sheet_h_mm) || 0, larg = Number(c.special_sheet_w_mm) || 0;
  const areaChapa = comp * larg / 1e6;
  const est = areaChapa > 0 && g.area_m2 > 0 ? Math.max(1, Math.ceil(g.area_m2 / areaChapa)) : null;
  const rolo = Number(c.special_roll_m) || 0;
  const rolos = rolo > 0 && g.edge_m > 0 ? Math.max(1, Math.ceil(g.edge_m / rolo)) : null;
  const quando = c.special_terms_at ? new Date(c.special_terms_at).toLocaleDateString() : '';
  return '<div class="erp-xs" style="margin-top:4px;padding:5px 8px;border-radius:6px;background:#fff1dd;color:#7a4a12;line-height:1.45">' +
    '<b>★ MATERIAL ESPECIAL — comprar antes de cortar.</b> Chapa ' + LOTES_UI.mm(comp) + ' × ' + LOTES_UI.mm(larg) + ' mm' +
    (est ? ' · ≈ ' + est + ' chapa(s) pela área (o plano de corte dá o número certo)' : '') +
    (rolos ? ' · ' + rolos + ' rolo(s) de fita de ' + rolo + ' m' : '') +
    (c.special_terms_name ? '<br>Termo de material especial assinado por <b>' + UI.esc(c.special_terms_name) + '</b>' + (quando ? ' em ' + UI.esc(quando) : '') + ' — preço e prazo dependem do fornecedor.' : '') +
    '</div>';
};

LOTES_UI.esp = function (v) { return (Math.round((Number(v) || 0) * 10) / 10).toLocaleString('pt-BR'); };
LOTES_UI.m2 = function (v) { return (Number(v) || 0).toFixed(2).replace('.', ',') + ' m²'; };
LOTES_UI.pct = function (v) { return (Number(v) || 0).toFixed(1).replace('.', ',') + '%'; };

/* Polegada fracionada, denominador variável — pedido do Matt (21/09) pra
   etiqueta: comprimento/largura em 1/16", espessura em 1/4" (chapa só vem
   em espessura padronizada — 1/4" já é precisão de sobra). Mesma lógica de
   mmToFractionalInches (js/client.js, que o erp/ não carrega), só que lá o
   denominador é fixo em 32 — aqui vira parâmetro. */
LOTES_UI._gcd = function (a, b) { return b === 0 ? a : LOTES_UI._gcd(b, a % b); };
LOTES_UI.mmToFraction = function (mm, denom) {
  const totalInches = Math.max(Number(mm) || 0, 0) / 25.4;
  let whole = Math.floor(totalInches);
  let numerator = Math.round((totalInches - whole) * denom);
  if (numerator === denom) { numerator = 0; whole += 1; }
  if (numerator === 0) return whole + '"';
  const divisor = LOTES_UI._gcd(numerator, denom);
  const num = numerator / divisor;
  const den = denom / divisor;
  return (whole > 0 ? whole + ' ' : '') + num + '/' + den + '"';
};

LOTES_UI.toast = function (msg, isError) {
  const el = document.getElementById('lotes-toast');
  if (!el) { if (isError) alert(msg); return; }
  el.className = 'erp-note' + (isError ? ' erp-error' : '');
  el.innerHTML = UI.esc(msg);
  el.style.display = 'block';
  if (!isError) setTimeout(function () { el.style.display = 'none'; }, 4000);
};

LOTES_UI.busy = function (btn, on, textOn) {
  if (!btn) return;
  if (on) { btn._t = btn.textContent; btn.disabled = true; btn.textContent = textOn || 'Aguarde…'; }
  else { btn.disabled = false; if (btn._t) btn.textContent = btn._t; }
};

/* ============================================================
   #/lotes — listagem
   ============================================================ */
LOTES_UI.listLoad = async function () {
  const batches = await LOTES.batches();
  /* ABAS Em produção / Finalizados (30/11, Matt: "separa o que ta finalizado e
     entregue do que esta em producao" + "nao quero ver os finalizados quando
     abro"). Lote FINALIZADO = status concluido/cancelado OU tem pedido e TODOS
     os pedidos estão ENTREGUES. Coleta liberada NÃO conta (27/12, Matt:
     "coleta liberada significa que tá pago", não produzido). Lote sem pedido fica em
     produção. Leitura de public.orders com select('*') (coluna pendente não
     derruba); falhou = tudo fica em produção. */
  const ids = [];
  batches.forEach(function (b) { (b.batch_orders || []).forEach(function (r) { if (r.order_id && ids.indexOf(r.order_id) < 0) ids.push(r.order_id); }); });
  const fim = {}; const lib = {};
  try {
    for (let i = 0; i < ids.length; i += 150) {
      const r = await DATA.sb().from('orders').select('*').in('id', ids.slice(i, i + 150));
      (r.data || []).forEach(function (o) { fim[o.id] = !!(o.delivered_at || o.status === 'delivered'); if (o.finance_released_at) lib[o.id] = o.finance_released_at; });
    }
  } catch (e) { console.warn('[lotes] situação dos pedidos', e); }
  batches.forEach(function (b) {
    const os = (b.batch_orders || []).map(function (r) { return r.order_id; }).filter(Boolean);
    b._finalizado = b.status === 'concluido' || b.status === 'cancelado' || (os.length > 0 && os.every(function (id) { return fim[id]; }));
    /* LIBERADO PRA PRODUÇÃO (30/11): a data mais ANTIGA entre os pedidos do
       lote (finance_released_at) — é dela que contam os dias corridos. */
    let menor = null;
    os.forEach(function (id) { if (lib[id] && (!menor || lib[id] < menor)) menor = lib[id]; });
    b._liberado = menor;
  });
  /* PEÇAS APONTADAS por lote (30/11, Matt: "quero mais 2 colunas, quantas
     peças já apontadas e quantas faltam de cada lote, com totais embaixo").
     Conta erp.piece_scans por batch_id (1 linha = 1 unidade apontada),
     paginando de 1000 em 1000. Falhou = fica sem número ('—'). */
  try {
    const erp = LOTES.erp(); const ap = {}; const ult = {}; let ok = true;
    for (let de = 0; de < 200000; de += 1000) {
      const r = await erp.from('piece_scans').select('batch_id, scanned_at').range(de, de + 999);
      if (r.error) { ok = false; console.warn('[lotes] apontadas', r.error); break; }
      (r.data || []).forEach(function (x) { ap[x.batch_id] = (ap[x.batch_id] || 0) + 1; if (x.scanned_at && (!ult[x.batch_id] || x.scanned_at > ult[x.batch_id])) ult[x.batch_id] = x.scanned_at; });
      if ((r.data || []).length < 1000) break;
    }
    if (ok) batches.forEach(function (b) { b._apont = ap[b.id] || 0; b._ultApont = ult[b.id] || null; });
  } catch (e) { console.warn('[lotes] apontadas', e); }
  /* 100% APONTADO = sai de "Em produção" (01/12, Matt: "por que não tá saindo
     dessa lista mesmo 100% apontadas as peças?"). Lote com peça e todas as
     unidades apontadas (piece_scans >= soma das quantidades) vai pra aba
     Finalizados, mesmo sem pedido entregue/coleta liberada (e mesmo lote sem
     pedido, como o L0032). */
  batches.forEach(function (b) {
    if (b._finalizado || typeof b._apont !== 'number') return;
    const pc = (b.batch_pieces || []).reduce(function (s, p) { return s + (Number(p.quantity) || 0); }, 0);
    if (pc > 0 && b._apont >= pc) { b._finalizado = true; b._finalPorApont = true; b._fimDias = b._ultApont; }
  });
  return { batches: batches };
};

LOTES_UI.abaLista = function (aba) {
  LOTES_UI._abaLista = aba;
  document.querySelectorAll('.ll-aba').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-aba') === aba); });
  LOTES_UI._llAplica();
};

/* CABEÇALHO da lista de lotes (30/11, Matt: "quero cabeçalho em cima das
   informações, onde eu possa clicar e filtrar"). Clique no título ordena
   (2º clique inverte); a linha de baixo filtra por coluna — texto contido,
   ou >N / <N / =N nas colunas de número. Filtro e ordem valem junto com a
   aba (Em produção / Finalizados / Todos) e o Total soma só o que sobra. */
LOTES_UI.LL_COLS = [
  { k: 'code', rot: 'Lote', cls: 'll-code', tipo: 't' },
  { k: 'name', rot: 'Nome', cls: 'll-name', tipo: 't' },
  { k: 'lib', rot: 'Liberado', cls: 'll-date', tipo: 'd', txt: 'libtxt' },
  { k: 'dias', rot: 'Dias', cls: 'll-dias', tipo: 'n' },
  { k: 'ped', rot: 'Pedidos', cls: 'll-n', tipo: 'n' },
  { k: 'pc', rot: 'Peças', cls: 'll-n', tipo: 'n' },
  { k: 'ct', rot: 'Cortadas', cls: 'll-n', tipo: 'n' },
  { k: 'fu', rot: 'Furar', cls: 'll-n', tipo: 'n' },
  { k: 'ap', rot: 'Apontadas', cls: 'll-n', tipo: 'n' },
  { k: 'ft', rot: 'Faltam', cls: 'll-n', tipo: 'n' },
  { k: 'ch', rot: 'Chapas', cls: 'll-n', tipo: 'n' },
  { k: 'sit', rot: 'Situação', cls: 'll-pills', tipo: 't' }
];
LOTES_UI._llDias = function (d, ate) {
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const h = ate || new Date(); const b = new Date(h.getFullYear(), h.getMonth(), h.getDate());
  return Math.max(0, Math.round((b - a) / 86400000));
};
LOTES_UI._llHeadHtml = function () {
  const st = LOTES_UI._llSt || (LOTES_UI._llSt = { sort: null, dir: 1, f: {} });
  const tit = LOTES_UI.LL_COLS.map(function (c) {
    const on = st.sort === c.k;
    return '<span class="' + c.cls + ' ll-h" onclick="LOTES_UI.llOrdena(\'' + c.k + '\')">' + c.rot +
      '<i>' + (on ? (st.dir > 0 ? ' ▲' : ' ▼') : '') + '</i></span>';
  }).join('');
  const fil = LOTES_UI.LL_COLS.map(function (c) {
    return '<span class="' + c.cls + '"><input type="text" class="ll-fi" data-k="' + c.k + '" value="' + UI.esc(st.f[c.k] || '') + '" placeholder="' + (c.tipo === 'n' ? '>0' : 'filtrar') + '"' +
      ' oninput="LOTES_UI.llFiltra(this)"></span>';
  }).join('');
  if (st.sort) setTimeout(LOTES_UI._llReordena, 0);
  /* 30/11 (2ª rodada, Matt: "pode tirar [os filtros], só quando clico no
     cabeçalho ele dá um sort"): linha de filtro saiu; `fil` fica sem uso. */
  void fil;
  return '<div class="ll-head"><div class="ll-row">' + tit + '<span class="ll-more ll-vz"></span></div></div>';
};
LOTES_UI.llOrdena = function (k) {
  const st = LOTES_UI._llSt;
  if (st.sort === k) st.dir = -st.dir; else { st.sort = k; st.dir = 1; }
  LOTES_UI._llReordena();
};
LOTES_UI._llReordena = function () {
  const st = LOTES_UI._llSt; const k = st && st.sort; if (!k) return;
  const c = LOTES_UI.LL_COLS.find(function (x) { return x.k === k; });
  const rows = Array.prototype.slice.call(document.querySelectorAll('.ll-lote'));
  if (!rows.length) return;
  const val = function (el) {
    const v = el.getAttribute('data-' + k) || '';
    if (c.tipo === 't') return v.toLowerCase();
    return v === '' ? null : Number(v);
  };
  rows.sort(function (a, b) {
    const x = val(a), y = val(b);
    if (x === null && y === null) return 0; if (x === null) return 1; if (y === null) return -1;
    return (x < y ? -1 : x > y ? 1 : 0) * st.dir;
  });
  const pai = rows[0].parentNode; const tot = document.getElementById('ll-total');
  rows.forEach(function (el) { pai.insertBefore(el, tot); });
  document.querySelectorAll('.ll-head .ll-h').forEach(function (h, i) {
    const cc = LOTES_UI.LL_COLS[i];
    h.querySelector('i').textContent = cc.k === st.sort ? (st.dir > 0 ? ' ▲' : ' ▼') : '';
  });
};
LOTES_UI.llFiltra = function (inp) {
  LOTES_UI._llSt.f[inp.getAttribute('data-k')] = inp.value;
  LOTES_UI._llAplica();
};
LOTES_UI.llLimpa = function () {
  LOTES_UI._llSt.f = {};
  document.querySelectorAll('.ll-fi').forEach(function (i) { i.value = ''; });
  LOTES_UI._llAplica();
};
LOTES_UI._llPassa = function (el) {
  const f = (LOTES_UI._llSt || {}).f || {};
  return LOTES_UI.LL_COLS.every(function (c) {
    const q = String(f[c.k] || '').trim(); if (!q) return true;
    if (c.tipo === 'n') {
      const m = q.match(/^([<>]=?|=)?\s*(-?\d+(?:[.,]\d+)?)$/);
      const raw = el.getAttribute('data-' + c.k);
      if (m) {
        if (raw === '' || raw == null) return false;
        const v = Number(raw), n = Number(m[2].replace(',', '.')), op = m[1] || '=';
        return op === '>' ? v > n : op === '<' ? v < n : op === '>=' ? v >= n : op === '<=' ? v <= n : v === n;
      }
      return String(raw || '').indexOf(q) >= 0;
    }
    const txt = (el.getAttribute('data-' + (c.txt || c.k)) || '').toLowerCase();
    return txt.indexOf(q.toLowerCase()) >= 0;
  });
};
LOTES_UI._llAplica = function () {
  const aba = LOTES_UI._abaLista || 'prod';
  document.querySelectorAll('.ll-lote').forEach(function (el) {
    const fin = el.getAttribute('data-fin') === '1';
    const ok = (aba === 'todos' || (aba === 'fin') === fin) && LOTES_UI._llPassa(el);
    el.style.display = ok ? '' : 'none';
  });
  const vz = document.getElementById('ll-vazio');
  if (vz) vz.style.display = document.querySelector('.ll-lote:not([style*="none"])') ? 'none' : '';
  LOTES_UI._llTotalAtualiza();
};

/* Linha de TOTAL da lista de lotes (30/11): soma só os lotes visíveis na aba
   (pedidos, peças, apontadas, faltam, chapas). Lida dos data-* de cada linha. */
LOTES_UI._llTotalHtml = function () {
  setTimeout(LOTES_UI._llTotalAtualiza, 0);
  setTimeout(LOTES_UI._llCortadas, 0);
  setTimeout(LOTES_UI._llFurar, 0);
  setTimeout(LOTES_UI._llNomes, 0);
  return '<div class="ll-total" id="ll-total"></div>';
};
LOTES_UI._llTotalAtualiza = function () {
  const el = document.getElementById('ll-total'); if (!el) return;
  const vis = Array.prototype.filter.call(document.querySelectorAll('.ll-lote'), function (x) { return x.style.display !== 'none'; });
  if (!vis.length) { el.style.display = 'none'; return; }
  el.style.display = '';
  let ped = 0, pc = 0, ap = 0, ft = 0, ch = 0, ct = 0, fu = 0, semAp = false, semCt = false;
  vis.forEach(function (x) {
    ped += Number(x.getAttribute('data-ped')) || 0;
    pc += Number(x.getAttribute('data-pc')) || 0;
    if (x.getAttribute('data-ap') === '') semAp = true;
    ap += Number(x.getAttribute('data-ap')) || 0;
    if (x.getAttribute('data-ct') == null || x.getAttribute('data-ct') === '') semCt = true;
    ct += Number(x.getAttribute('data-ct')) || 0;
    fu += Number(x.getAttribute('data-fu')) || 0;
    ft += Number(x.getAttribute('data-ft')) || 0;
    ch += Number(x.getAttribute('data-ch')) || 0;
  });
  const f = function (v) { return Number(v).toLocaleString('pt-BR'); };
  const n = function (v, rot, cls) { return '<span class="ll-n' + (cls || '') + '"><b>' + v + '</b> ' + rot + '</span>'; };
  el.innerHTML = '<div class="ll-row" style="cursor:default">' +
    '<span class="ll-code">Total</span>' +
    '<span class="ll-name erp-muted">' + vis.length + ' lote' + (vis.length === 1 ? '' : 's') + '</span>' +
    '<span class="ll-date"></span><span class="ll-dias"></span>' +
    n(f(ped), '') + n(f(pc), '') + n(semCt ? '—' : f(ct), '', ' ll-ct') + n(f(fu), '', ' ll-fu') +
    n(semAp ? '—' : f(ap), '', ' ll-ap') + n(semAp ? '—' : f(ft), '', ' ll-ft') +
    n(f(ch), '') +
    '<span class="ll-pills"></span><span class="ll-more" style="visibility:hidden"></span></div>';
};

/* PEÇAS CORTADAS (03/12, Matt: "uma coluna com peças cortadas, que busca a
   informação lá da máquina. ela não interfere no que faltam... é só uma
   informação a mais interna"). Vem de MAQD.pecasPorLote (Máquina · dia a dia:
   cada passada da seccionadora casada com a chapa do plano). Limitada ao total
   de peças do lote (chapa cortada 2 vezes não passa de 100%). Lote cortado
   antes de 01/12 (sem monitor) fica 0. */
LOTES_UI._llCortadas = async function () {
  const cels = document.querySelectorAll('[data-ct-b]'); if (!cels.length) return;
  let por = null;
  try { por = typeof MAQD !== 'undefined' && MAQD.pecasPorLote ? await MAQD.pecasPorLote() : null; } catch (e) { console.warn('[lotes] cortadas', e); }
  cels.forEach(function (el) {
    const row = el.closest('.ll-lote'); const id = el.getAttribute('data-ct-b');
    if (!por) { el.innerHTML = '<b class="erp-muted">—</b>'; if (row) row.setAttribute('data-ct', ''); return; }
    const pc = Number(row && row.getAttribute('data-pc')) || 0;
    const v = Math.min(por[id] || 0, pc || Infinity);
    el.innerHTML = '<b>' + v + '</b>';
    if (row) row.setAttribute('data-ct', v);
  });
  LOTES_UI._llTotalAtualiza();
};

/* PEÇAS PRA FURAR (03/12, Matt: "mais uma coluna mostrando quantas pra furar").
   Mesma conta das etiquetas (bolinha F): FURACAO_LOTE.marcarPecasFuradas no
   plano MAIS NOVO (inclui .ban do PROMOB). A conta é PESADA (~15 s por pedido,
   trava a tela), então NÃO roda sozinha: a coluna mostra o número já guardado
   (localStorage erp_furar_<plano>, gravado toda vez que etiquetas/furação/
   máquina fazem essa conta, ou pelo botão "calcular") e, sem número, um
   botão "calcular" que faz só aquele lote. */
LOTES_UI._furKey = function (planId) { return 'erp_furar_' + planId; };
LOTES_UI._furLido = function (planId) { try { const v = localStorage.getItem(LOTES_UI._furKey(planId)); return v == null ? null : Number(v); } catch (e) { return null; } };
// furacao-lote.js e promob-ban.js carregam DEPOIS deste arquivo: o embrulho entra quando a página termina de carregar
LOTES_UI._furInstala = function () {
if (typeof FURACAO_LOTE !== 'undefined' && FURACAO_LOTE.marcarPecasFuradas && !FURACAO_LOTE._furarGuarda) {
  FURACAO_LOTE._furarGuarda = true;
  const orig = FURACAO_LOTE.marcarPecasFuradas;
  FURACAO_LOTE.marcarPecasFuradas = async function (batchId, pecas) {
    const r = await orig.apply(this, arguments);
    try {
      const pid = pecas && pecas[0] && pecas[0].plan_id;
      if (pid) {
        const n = pecas.filter(function (p) { return p._furado; }).length;
        localStorage.setItem(LOTES_UI._furKey(pid), String(n));
        LOTES_UI._furGrava(pid, n);
      }
    } catch (e) { /* sem storage */ }
    return r;
  };
}
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { LOTES_UI._furInstala(); });
else setTimeout(LOTES_UI._furInstala, 0);
// grava no PLANO (migration 381) — vale pra qualquer computador; sem a 381, fica só no navegador
LOTES_UI._furGrava = function (planId, n) {
  try { LOTES.erp().from('cut_plans').update({ pieces_to_drill: n, pieces_to_drill_at: new Date().toISOString() }).eq('id', planId).then(function () {}, function () {}); } catch (e) { /* ok */ }
};
LOTES_UI._llFurar = async function () {
  LOTES_UI._furInstala();
  // números já gravados nos planos (381)
  try {
    const ids = Array.prototype.map.call(document.querySelectorAll('[data-fu-plan]'), function (e) { return e.getAttribute('data-fu-plan'); }).filter(Boolean);
    if (ids.length) {
      const r = await LOTES.erp().from('cut_plans').select('id, pieces_to_drill').in('id', ids);
      if (!r.error) (r.data || []).forEach(function (x) { if (x.pieces_to_drill != null) { try { localStorage.setItem(LOTES_UI._furKey(x.id), String(x.pieces_to_drill)); } catch (e) { /* ok */ } } });
    }
  } catch (e) { /* sem a 381 */ }
  document.querySelectorAll('[data-fu-b]').forEach(function (el) {
    const row = el.closest('.ll-lote'); const planId = el.getAttribute('data-fu-plan');
    if (!planId) { el.innerHTML = '<b class="erp-muted">—</b>'; if (row) row.setAttribute('data-fu', ''); return; }
    const n = LOTES_UI._furLido(planId);
    if (n != null) { el.innerHTML = '<b>' + n + '</b>'; if (row) row.setAttribute('data-fu', n); return; }
    el.innerHTML = '<button type="button" class="ll-fu-calc" onclick="event.stopPropagation();LOTES_UI.llFurarCalc(this)" title="Conta as peças que vão pra furadeira (demora uns segundos por pedido)">calcular</button>';
    if (row) row.setAttribute('data-fu', '');
  });
  LOTES_UI._llTotalAtualiza();
};
LOTES_UI.llFurarCalc = async function (btn) {
  LOTES_UI._furInstala();
  const el = btn.closest('[data-fu-b]'); if (!el) return;
  const planId = el.getAttribute('data-fu-plan'); const batchId = el.getAttribute('data-fu-b');
  const trava = UI.trava ? UI.trava('Contando peças pra furar…', [{ k: 'c', label: 'Lendo pedidos e calculando a furação', peso: 1, seg: 90 }]) : null;
  try {
    if (trava) trava.etapa('c');
    const plan = await LOTES.plan(planId);
    let n = 0;
    if (plan && plan._pieces && plan._pieces.length) {
      await FURACAO_LOTE.marcarPecasFuradas(batchId, plan._pieces);
      n = plan._pieces.filter(function (p) { return p._furado; }).length;
      try { localStorage.setItem(LOTES_UI._furKey(planId), String(n)); } catch (e) { /* ok */ }
      LOTES_UI._furGrava(planId, n);
    }
  } catch (e) { console.warn('[lotes] furar', e); alert('Não consegui contar: ' + ((e && e.message) || e)); }
  if (trava) trava.fim();
  LOTES_UI._llFurar();
};

/* NOME DO LOTE EDITÁVEL ATÉ GERAR ETIQUETAS (03/12, Matt: "quero editar os nomes
   antes de gerar etiquetas, depois trava"). Migration 382: cut_plans.labels_at
   (gravado ao abrir as etiquetas ou mandar pra máquina) + gatilho que recusa
   trocar o nome depois. Sem a 382: edita sempre (sem trava). */
LOTES_UI._llNomes = async function () {
  const cels = Array.prototype.slice.call(document.querySelectorAll('[data-nm-b]')); if (!cels.length) return;
  let travado = {};
  try {
    const ids = cels.map(function (c) { return c.getAttribute('data-nm-b'); });
    const r = await LOTES.erp().from('cut_plans').select('batch_id, labels_at').in('batch_id', ids).not('labels_at', 'is', null);
    if (!r.error) (r.data || []).forEach(function (x) { travado[x.batch_id] = true; });
  } catch (e) { /* sem a 382 */ }
  cels.forEach(function (el) {
    const id = el.getAttribute('data-nm-b');
    if (travado[id]) { el.insertAdjacentHTML('beforeend', ' <span class="erp-muted" title="Etiquetas já geradas — nome travado">🔒</span>'); return; }
    el.insertAdjacentHTML('beforeend', ' <button type="button" class="ll-nm-ed" title="Editar nome (até gerar etiquetas)" onclick="event.stopPropagation();LOTES_UI.llNomeEdita(\'' + id + '\', this)">✎</button>');
  });
};
LOTES_UI.llNomeEdita = async function (id, btn) {
  const el = btn.closest('[data-nm-b]'); const atual = (el && el.getAttribute('title')) || '';
  const novo = prompt('Nome do lote (pode mudar até gerar as etiquetas):', atual);
  if (novo === null) return;
  const nome = novo.trim().slice(0, 120);
  if (!nome) { alert('O lote precisa ter um nome.'); return; }
  if (nome === atual) return;
  const { error } = await LOTES.erp().from('batches').update({ name: nome }).eq('id', id);
  if (error) { alert(error.message); return; }
  if (el) {
    el.setAttribute('title', nome);
    el.innerHTML = (nome ? UI.esc(nome) : '<span class="erp-muted">—</span>') + ' <button type="button" class="ll-nm-ed" title="Editar nome (até gerar etiquetas)" onclick="event.stopPropagation();LOTES_UI.llNomeEdita(\'' + id + '\', this)">✎</button>';
    const row = el.closest('.ll-lote'); if (row) row.setAttribute('data-name', nome);
  }
};
// marca labels_at quando as etiquetas são geradas (tela de etiquetas ou mandar pra máquina)
LOTES_UI._marcaEtiquetas = function (planId) {
  if (!planId) return;
  try { LOTES.erp().from('cut_plans').update({ labels_at: new Date().toISOString() }).eq('id', planId).is('labels_at', null).then(function () {}, function () {}); } catch (e) { /* sem a 382 */ }
};
LOTES_UI._etqInstala = function () {
  if (!LOTES_UI._maqOk && typeof MAQUINA_EXPORT !== 'undefined' && MAQUINA_EXPORT.gerar) {
    LOTES_UI._maqOk = true;
    const o2 = MAQUINA_EXPORT.gerar;
    MAQUINA_EXPORT.gerar = async function (planId) { const r = await o2.apply(this, arguments); LOTES_UI._marcaEtiquetas(planId); return r; };
  }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { LOTES_UI._etqInstala(); });
else setTimeout(LOTES_UI._etqInstala, 0);

LOTES_UI.list = function (params, d) {
  /* LISTA EM LINHAS (22/11, Matt: "quero só uma linha embaixo da outra, e um
     botão lá no final abrindo pra baixo mostrando os pedidos do lote... status
     do pedido, cortado, embalando, embalado, finalizado. mostra os ícones pra
     eu clicar e abrir os relatórios como é hoje"). Cada lote = UMA linha; o ▾
     abre embaixo os MESMOS botões de antes + uma linha por pedido com o
     andamento (carregado só ao abrir — LOTES.batchOrdersStatus). Os lotes
     abertos ficam em LOTES_UI._abertos e reabrem sozinhos no afterList. */
  LOTES_UI._cssLista();
  const abertos = LOTES_UI._abertos || (LOTES_UI._abertos = {});
  const cards = d.batches.map(function (b) {
    const pieces = (b.batch_pieces || []).reduce(function (s, p) { return s + (p.quantity || 0); }, 0);
    const plans = (b.cut_plans || []).slice().sort(function (a, c) { return c.version - a.version; });
    const last = plans[0];
    const st = LOTES_UI.BATCH_STATUS[b.status] || LOTES_UI.BATCH_STATUS.planejado;
    const aberto = !!abertos[b.id];
    const num = function (v, rot) { return '<span class="ll-n"><b>' + v + '</b> ' + rot + '</span>'; };
    const aba = LOTES_UI._abaLista || 'prod';
    const vis = aba === 'todos' || (aba === 'fin') === !!b._finalizado;
    const temAp = typeof b._apont === 'number';
    const apont = temAp ? Math.min(b._apont, pieces) : null;
    const falta = temAp ? Math.max(0, pieces - b._apont) : null;
    const libTs = b._liberado ? new Date(b._liberado) : null;
    // DIAS TRAVADOS (03/12, Matt: "os dias devem ficar travados depois do apontamento 100%"):
    // lote 100% apontado conta até o ÚLTIMO apontamento, não até hoje
    const fimTs = b._fimDias ? new Date(b._fimDias) : null;
    const dias = libTs ? LOTES_UI._llDias(libTs, fimTs) : null;
    const nPed = (b.batch_orders || []).length;
    return '<div class="ll-lote' + (aberto ? ' is-on' : '') + '" data-ll="' + b.id + '" data-fin="' + (b._finalizado ? 1 : 0) + '"' +
      ' data-ped="' + (b.batch_orders || []).length + '" data-pc="' + pieces + '" data-ap="' + (temAp ? apont : '') + '" data-ft="' + (temAp ? falta : '') + '" data-ch="' + (last ? (last.total_sheets || 0) : 0) + '"' +
      ' data-code="' + UI.esc(b.code) + '" data-name="' + UI.esc(b.name || '') + '" data-lib="' + (libTs ? libTs.getTime() : '') + '" data-libtxt="' + (libTs ? UI.date(b._liberado) : '') + '"' +
      ' data-dias="' + (dias == null ? '' : dias) + '" data-sit="' + UI.esc((last ? 'plano v' + last.version : 'sem plano') + ' ' + st.label) + '"' +
      (vis ? '' : ' style="display:none"') + '>' +
      '<div class="ll-row" onclick="LOTES_UI.abreLinha(\'' + b.id + '\')">' +
        '<span class="ll-code"><a href="#/lotes/' + b.id + '" onclick="event.stopPropagation()">' + UI.esc(b.code) + '</a></span>' +
        '<span class="ll-name" data-nm-b="' + b.id + '" title="' + UI.esc(b.name || '') + '">' + (b.name ? UI.esc(b.name) : '<span class="erp-muted">—</span>') + '</span>' +
        '<span class="ll-date erp-muted" title="' + (libTs ? 'Liberado pra produção (pedido mais antigo do lote)' : 'Nenhum pedido do lote liberado pra produção') + '">' + (libTs ? UI.date(b._liberado) : '—') + '</span>' +
        '<span class="ll-dias" title="' + (fimTs ? 'Travado: da liberação até o último apontamento (' + UI.date(b._fimDias) + ')' : 'Dias corridos desde a liberação') + '">' + (dias == null ? '<span class="erp-muted">—</span>' : '<b>' + dias + '</b>') + '</span>' +
        num(nPed, '') +
        num(pieces, '') +
        '<span class="ll-n ll-ct" data-ct-b="' + b.id + '" title="Peças cortadas segundo a seccionadora (informação interna; não muda o Faltam, que é do apontamento)"><b class="erp-muted">…</b></span>' +
        '<span class="ll-n ll-fu" data-fu-b="' + b.id + '" data-fu-plan="' + (last ? last.id : '') + '" title="Peças que vão pra furadeira (as que têm .ban, pelo plano mais novo)"><b class="erp-muted">—</b></span>' +
        '<span class="ll-n ll-ap"><b>' + (temAp ? apont : '—') + '</b></span>' +
        '<span class="ll-n ll-ft' + (temAp && falta === 0 && pieces > 0 ? ' is-zero' : '') + '"><b>' + (temAp ? falta : '—') + '</b></span>' +
        num(last ? last.total_sheets : '—', '') +
        '<span class="ll-pills">' +
          (last ? UI.pill('✓ plano v' + last.version, 'erp-pill-ok') : UI.pill('sem plano', 'erp-pill-warn')) +
          UI.pill(st.label, st.pill) +
        '</span>' +
        '<button type="button" class="ll-more" title="Pedidos e relatórios do lote" aria-label="Abrir">' + (aberto ? '▴' : '▾') + '</button>' +
      '</div>' +
      '<div class="ll-det"' + (aberto ? '' : ' style="display:none"') + '>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<a class="erp-btn erp-btn-secondary erp-btn-sm" href="#/lotes/' + b.id + '">Abrir lote</a>' +
        (last
          ? '<a class="erp-btn erp-btn-sm" href="#/planos/' + last.id + '">Ver plano v' + last.version + '</a>' +
            '<a class="erp-btn erp-btn-secondary erp-btn-sm" href="#/planos/' + last.id + '/etiquetas">Etiquetas</a>' +
            '<a class="erp-btn erp-btn-ghost erp-btn-sm" href="#/lotes/' + b.id + '/plano">Gerar nova versão</a>'
          : '<a class="erp-btn erp-btn-sm" href="#/lotes/' + b.id + '/plano">Gerar plano de corte</a>') +
        /* Furação sai daqui, do lote — é o lote que vai pra máquina. Não
           depende de ter plano de corte: o plano diz como cortar a chapa, a
           furação vem do cadastro do módulo. São duas saídas independentes
           do mesmo lote. */
        '<button type="button" class="erp-btn erp-btn-secondary erp-btn-sm" ' +
          'onclick="FURACAO_LOTE.gerar(\'' + b.id + '\', this)">Furação (.ban)</button>' +
        (last && typeof MAQ_ENVIO !== 'undefined' ? '<span>' + MAQ_ENVIO.botaoFuradeira(b.id, true) + '</span>' : '') +
        '<a class="erp-btn erp-btn-ghost erp-btn-sm" href="#/lotes/' + b.id + '/furacao">Ver furação</a>' +
        /* Volumes + pallet (27/09): a faixa fica dentro do lote; ?cfg=volumes
           abre já com "Configurar pallet e regras" expandido. */
        '<a class="erp-btn erp-btn-secondary erp-btn-sm" href="#/lotes/' + b.id + '?cfg=volumes" title="Criar volumes e configurar o pallet">📦 Volumes / pallet</a>' +
        /* PROCESSOS FORA DA CHAPA (15/10): alumínio, vidros, montagem de
           portas, gavetas dovetail — os botões só aparecem quando o lote tem
           (preenchidos depois do render por LOTES_UI.afterList). */
        '<span class="lp-card-btns" data-lp-batch="' + b.id + '" data-lp-code="' + UI.esc(b.code) + '"></span>' +
        /* MONTAGEM DE MÓDULOS (18/11, Matt: "quero colocar essas etiquetas lá
           no lote de forma como aparece as portas"): mesma etiqueta ½ Letter
           por módulo da Embalagem (ETIQUETA_MODULO, etiqueta-modulo.js), lote
           inteiro, direto do card. */
        (typeof ETIQUETA_MODULO !== 'undefined'
          ? '<button type="button" class="erp-btn erp-btn-secondary erp-btn-sm lp-card-btn" title="Etiqueta ½ Letter de cada módulo do lote (todos os pedidos)" ' +
            'onclick="ETIQUETA_MODULO.gerar(\'' + b.id + '\', null, this)">🏷️ Montagem de módulos</button>' +
            /* CAPA DA PASTA (08/12): ½ Letter por pedido, pra capa da pasta do
               plano técnico. Também sai junto com as de módulo (antes do 1º
               módulo de cada pedido). */
            '<button type="button" class="erp-btn erp-btn-secondary erp-btn-sm lp-card-btn" title="Capa ½ Letter da pasta do plano técnico — uma por pedido do lote" ' +
            'onclick="ETIQUETA_MODULO.gerar(\'' + b.id + '\', null, this, \'capas\')">📁 Capas de pasta</button>'
          : '') +
      '</div>' +
        '<div class="ll-peds" data-ll-peds="' + b.id + '"><span class="erp-muted erp-small">Carregando pedidos…</span></div>' +
      '</div>' +
    '</div>';
  }).join('');

  return UI.head('Lotes de Produção',
    'O lote agrupa pedidos que dividem a mesma cor e a mesma chapa. É o que faz o nesting valer a pena — ' +
    'cortar três pedidos juntos gasta menos chapa que cortar cada um na sua vez.',
    '<a class="erp-btn erp-btn-secondary" href="#/materiais">Materiais</a>' +
    '<a class="erp-btn" href="#/lotes/novo">+ Novo lote</a>') +
    '<div id="lotes-toast" style="display:none"></div>' +
    UI.sourceNote('As peças do lote são explodidas dos PEDIDOS do portal (' +
      '<span class="erp-mono">order_items.breakdown</span> e <span class="erp-mono">cutting_list_items</span>) ' +
      'e congeladas no momento em que o lote é montado. Editar o catálogo depois não muda plano que já foi pro chão de fábrica.') +
    (d.batches.length ? (function () {
      const aba = LOTES_UI._abaLista || 'prod';
      const nFin = d.batches.filter(function (b) { return b._finalizado; }).length;
      const nProd = d.batches.length - nFin;
      const bt = function (k, rot, n) { return '<button type="button" class="ll-aba' + (aba === k ? ' is-on' : '') + '" data-aba="' + k + '" onclick="LOTES_UI.abaLista(\'' + k + '\')">' + rot + ' <span>' + n + '</span></button>'; };
      const temVis = d.batches.some(function (b) { return aba === 'todos' || (aba === 'fin') === !!b._finalizado; });
      return '<div class="ll-abas">' + bt('prod', 'Em produção', nProd) + bt('fin', 'Finalizados (100% apontados ou entregues)', nFin) + bt('todos', 'Todos', d.batches.length) + '</div>' +
        LOTES_UI._llHeadHtml() +
        cards + LOTES_UI._llTotalHtml() + '<div id="ll-vazio" class="erp-muted erp-small" style="padding:18px 4px' + (temVis ? ';display:none' : '') + '">Nenhum lote nesta aba.</div>';
    })() : UI.panel(null,
      '<div class="erp-empty"><div class="erp-strong">Nenhum lote ainda.</div>' +
      '<div class="erp-muted erp-small" style="margin:8px 0 14px">Um lote nasce escolhendo os pedidos que vão ser cortados juntos.</div>' +
      '<a class="erp-btn" href="#/lotes/novo">Criar o primeiro lote</a></div>'));
};

/* ============================================================
   #/lotes/novo — montar o lote
   ============================================================ */
LOTES_UI.novoLoad = async function () {
  const [orders, params] = await Promise.all([LOTES.availableOrders(), LOTES.params()]);
  return { orders: orders, params: params };
};

LOTES_UI.novo = function (params, d) {
  /* Só pedido LIVRE (27/11, Matt: "não quero ver pedidos já incluídos em
     outros lotes"). Os que já estão em lote saem da lista; o número aparece
     no aviso. Tirar do lote: ✕ ao lado do pedido na tela do lote. */
  const emLote = d.orders.filter(function (o) { return !!o._batch_id; }).length;
  d = Object.assign({}, d, { orders: d.orders.filter(function (o) { return !o._batch_id; }) });
  const rows = d.orders.map(function (o) {
    const taken = !!o._batch_id;
    const t = DATA.typeMap[o.order_type] || { label: o.order_type || 'Módulos', pill: 'erp-pill-neutral' };
    return {
      pick: '<input type="checkbox" class="lote-order-pick" value="' + o.id + '"' + (taken ? ' disabled' : '') + '>',
      order: '<a href="#/pedidos/' + o.id + '" class="erp-strong">' + UI.esc(DATA.orderName(o)) + '</a>' +
        (taken ? '<div class="erp-xs erp-muted">já está em <a href="#/lotes/' + o._batch_id + '">outro lote</a></div>' : ''),
      dealer: o._store ? '<span class="erp-strong">' + UI.esc(o._store) + '</span>' : '<span class="erp-muted erp-xs">—</span>',
      client: UI.esc(DATA.clientLabel(o)),
      // nº da INVOICE (03/12, Matt: "coloca número da invoice aqui em projetos liberados pra fazer lote")
      inv: (o.invoice_number || o.qbo_doc_number) ? '<span class="erp-strong">' + UI.esc(o.invoice_number || o.qbo_doc_number) + '</span>' : '<span class="erp-muted erp-xs">—</span>',
      pecas: '<div class="ln-pc" data-pc="' + o.id + '"><span class="erp-muted erp-xs">…</span></div>',
      type: UI.pill(t.label, t.pill),
      status: UI.pill('Aprovado', 'erp-pill-ok') +
        '<div class="erp-xs erp-muted">liberado ' + UI.date(o.finance_released_at) + '</div>',
      date: UI.date(o.created_at)
    };
  });

  const paramOptions = d.params.map(function (p) {
    return '<option value="' + p.id + '"' + (p.is_default ? ' selected' : '') + '>' + UI.esc(p.name) + '</option>';
  }).join('');

  return UI.crumb([{ label: 'Lotes', href: '#/lotes' }, { label: 'Novo lote' }]) +
    UI.head('Novo lote', 'Escolha os pedidos. As peças são explodidas e congeladas na hora — depois disso, mexer no catálogo não muda este lote.') +
    '<div id="lotes-toast" style="display:none"></div>' +
    UI.panel('Identificação',
      '<div class="erp-grid erp-grid-3">' +
        '<label class="erp-field"><span>Nome do lote (obrigatório)</span><input type="text" id="lote-nome" maxlength="120" oninput="this.style.borderColor=\'\'" placeholder="Ex.: Branco TX 18mm — semana 33"></label>' +
        '<label class="erp-field"><span>Data meta</span><input type="date" id="lote-meta"></label>' +
        '<label class="erp-field"><span>Parâmetro de corte sugerido</span><select id="lote-params">' +
          (paramOptions || '<option value="">(nenhum perfil cadastrado)</option>') + '</select></label>' +
      '</div>' +
      '<label class="erp-field" style="margin-top:10px"><span>Observação</span><input type="text" id="lote-obs" placeholder="Livre"></label>') +
    UI.panel('Pedidos disponíveis',
      '<div class="erp-toolbar"><span class="erp-muted erp-small">' +
        'Só aparece pedido <span class="erp-strong">liberado pelo financeiro</span>. ' +
        'Faltando algum? Ele está na fila da ' + (DATA.isAdmin ? '<a href="#/financeiro">Liberação Financeira</a>' : 'Liberação Financeira') + ' — ou o cliente ainda não aprovou, ' +
        'e aí ainda é orçamento. Pedido que já está em outro lote não aparece aqui: a mesma peça não se corta duas vezes' +
        (emLote ? ' (' + emLote + ' liberado(s) já em lote).' : '.') +
        '</span></div>' +
      (d.orders.length ? '' : '<div class="erp-empty"><div class="erp-strong">' +
        (emLote ? 'Todos os pedidos liberados já estão em lote.' : 'Nenhum pedido liberado.') + '</div>' +
        '<div class="erp-muted erp-small" style="margin:8px 0 14px">O lote começa pelo financeiro: sem liberação, não há o que cortar.</div>' +
        (DATA.isAdmin ? '<a class="erp-btn" href="#/financeiro">Abrir Liberação Financeira</a>' : '') + '</div>') +
      UI.table([
        { key: 'pick', label: '', width: '36px' },
        { key: 'order', label: 'Pedido' },
        { key: 'dealer', label: 'Dealer' },
        { key: 'client', label: 'Cliente' },
        { key: 'inv', label: 'Invoice' },
        { key: 'pecas', label: 'Peças e cores' },
        { key: 'type', label: 'Tipo' },
        { key: 'status', label: 'Status' },
        { key: 'date', label: 'Criado' }
      ], rows), true) +
    '<div id="ln-resumo" style="margin-top:14px"></div>' +
    '<div style="display:flex;gap:8px;margin-top:14px">' +
      '<button id="lote-criar-btn" onclick="LOTES_UI.criarLote(this)">Criar lote e carregar peças</button>' +
      '<a class="erp-btn erp-btn-secondary" href="#/lotes">Cancelar</a>' +
    '</div>';
};

/* PEÇAS E CORES DE CADA PEDIDO (30/11, Matt: "no fechamento do lote, quero
   cores e quantidade de peças de cada pedido"). Mesma explosão que o lote usa
   (LOTES.explodeOrders, só leitura), feita depois de a tela abrir. Pedido
   PROMOB sem lista subida = aviso pra subir em Produção › Lista PROMOB. */
LOTES_UI.novoAfter = async function () {
  const cels = Array.prototype.slice.call(document.querySelectorAll('.ln-pc[data-pc]'));
  if (!cels.length) return;
  if (!document.getElementById('ln-pc-css')) {
    const st = document.createElement('style'); st.id = 'ln-pc-css';
    st.textContent = '.ln-pc{display:flex;flex-wrap:wrap;gap:4px;align-items:center;max-width:420px}.ln-pc b{margin-right:4px;font-size:13px}' +
      '.ln-cor{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;border:1px solid #e3ddd3;border-radius:999px;padding:1px 8px 1px 2px;background:#fff;white-space:nowrap}' +
      '.ln-cor i{width:14px;height:14px;border-radius:50%;border:1px solid #cfc6b8;background:#ddd center/cover}';
    document.head.appendChild(st);
  }
  const ids = cels.map(function (c) { return c.getAttribute('data-pc'); });
  let rows = [];
  try {
    for (let i = 0; i < ids.length; i += 15) rows = rows.concat(await LOTES.explodeOrders(ids.slice(i, i + 15)) || []);
  } catch (e) {
    cels.forEach(function (c) { c.innerHTML = '<span class="erp-muted erp-xs">não deu pra contar</span>'; });
    console.error(e); return;
  }
  const cores = {}; try { (await LOTES.colors()).forEach(function (c) { cores[c.id] = c; }); } catch (e) { /* sem cores */ }
  const porPed = {};
  rows.forEach(function (r) {
    const p = porPed[r.order_id] || (porPed[r.order_id] = { total: 0, cores: {} });
    const q = Number(r.quantity) || 0; p.total += q;
    const k = r.color_id || r.color_name || '—';
    const c = p.cores[k] || (p.cores[k] = { nome: (cores[r.color_id] && cores[r.color_id].name) || r.color_name || 'Sem cor', cor: cores[r.color_id] || null, q: 0, m2: 0 });
    c.q += q;
    c.m2 += q * (Number(r.comprimento_mm) || 0) * (Number(r.largura_mm) || 0) / 1e6;
  });
  cels.forEach(function (cel) {
    const p = porPed[cel.getAttribute('data-pc')];
    if (!p || !p.total) { cel.innerHTML = '<span class="erp-xs" style="color:#b45309;font-weight:700">sem peças</span>'; return; }
    const chips = Object.keys(p.cores).map(function (k) { return p.cores[k]; }).sort(function (a, b) { return b.q - a.q; }).map(function (c) {
      const cor = c.cor || {};
      const tex = cor.texture_url || cor.image_url || '';
      const hex = cor.swatch_hex || cor.hex_color || '';
      const bg = tex ? 'background-image:url(' + UI.esc(tex) + ')' : hex ? 'background:' + UI.esc(hex) : '';
      return '<span class="ln-cor"><i style="' + bg + '"></i>' + UI.esc(c.nome) + ' · ' + c.q + '</span>';
    }).join('');
    cel.innerHTML = '<b>' + p.total + ' pç</b>' + chips;
  });
  // TOTAL POR COR DO LOTE (30/11, Matt: "conforme vou selecionando quero um total por cor do lote")
  LOTES_UI._novoPorPed = porPed;
  if (!LOTES_UI._novoPickOn) {
    LOTES_UI._novoPickOn = true;
    document.addEventListener('change', function (e) { if (e.target && e.target.classList && e.target.classList.contains('lote-order-pick')) LOTES_UI.novoResumo(); });
  }
  LOTES_UI.novoResumo();
};
LOTES_UI.novoResumo = function () {
  const box = document.getElementById('ln-resumo'); if (!box) return;
  const porPed = LOTES_UI._novoPorPed || {};
  const ids = Array.prototype.slice.call(document.querySelectorAll('.lote-order-pick:checked')).map(function (c) { return c.value; });
  if (!ids.length) { box.innerHTML = ''; return; }
  const tot = {}; let pc = 0, m2 = 0, semPeca = 0;
  ids.forEach(function (id) {
    const p = porPed[id]; if (!p || !p.total) { semPeca++; return; }
    Object.keys(p.cores).forEach(function (k) {
      const c = p.cores[k]; const t = tot[k] || (tot[k] = { nome: c.nome, cor: c.cor, q: 0, m2: 0, peds: 0 });
      t.q += c.q; t.m2 += c.m2; t.peds++; pc += c.q; m2 += c.m2;
    });
  });
  const lista = Object.keys(tot).map(function (k) { return tot[k]; }).sort(function (a, b) { return b.m2 - a.m2; });
  const sw = function (c) { c = c || {}; return '<i style="display:inline-block;width:22px;height:22px;border-radius:5px;border:1px solid #cfc6b8;vertical-align:middle;background:' + UI.esc(c.swatch_hex || '#d9d4cc') + (c.texture_url ? ' url(\'' + UI.esc(c.texture_url) + '\') center/cover' : '') + '"></i>'; };
  box.innerHTML = '<div style="border:1px solid #e0d8cc;border-radius:10px;background:#fbf9f6;padding:12px 14px">' +
    '<div style="display:flex;gap:16px;align-items:baseline;flex-wrap:wrap;margin-bottom:8px"><span class="erp-strong">Total do lote por cor</span>' +
    '<span class="erp-small">' + ids.length + ' pedido(s) · <b>' + pc + ' peças</b> · ' + m2.toFixed(2).replace('.', ',') + ' m²</span>' +
    (semPeca ? '<span class="erp-xs" style="color:#b45309;font-weight:700">' + semPeca + ' pedido(s) sem peças</span>' : '') + '</div>' +
    (lista.length ? '<table style="border-collapse:collapse;font-size:13px;min-width:420px"><thead><tr style="text-align:left;color:#6b625a;font-size:11.5px"><th style="padding:4px 8px"></th><th style="padding:4px 8px">Cor</th><th style="padding:4px 8px;text-align:right">Peças</th><th style="padding:4px 8px;text-align:right">m²</th><th style="padding:4px 8px;text-align:right">Pedidos</th></tr></thead><tbody>' +
      lista.map(function (t) { return '<tr style="border-top:1px solid #ece7df"><td style="padding:4px 8px">' + sw(t.cor) + '</td><td style="padding:4px 8px">' + UI.esc(t.nome) + '</td><td style="padding:4px 8px;text-align:right"><b>' + t.q + '</b></td><td style="padding:4px 8px;text-align:right">' + t.m2.toFixed(2).replace('.', ',') + '</td><td style="padding:4px 8px;text-align:right">' + t.peds + '</td></tr>'; }).join('') +
      '</tbody></table>' : '') + '</div>';
};

LOTES_UI.criarLote = async function (btn) {
  const ids = Array.prototype.slice.call(document.querySelectorAll('.lote-order-pick:checked')).map(function (c) { return c.value; });
  if (!ids.length) { LOTES_UI.toast('Escolha pelo menos um pedido.', true); return; }
  // NOME OBRIGATÓRIO (23/12, Matt): lote sem nome não fecha
  const campoNome = document.getElementById('lote-nome');
  if (!campoNome.value.trim()) {
    LOTES_UI.toast('Coloque o nome do lote antes de fechar.', true);
    campoNome.style.borderColor = '#b91c1c';
    campoNome.scrollIntoView({ block: 'center' });
    campoNome.focus({ preventScroll: true });
    return;
  }
  LOTES_UI.busy(btn, true, 'Explodindo as peças…');
  try {
    /* 23/12, lote automático (433): a tela pode estar aberta há minutos e o sistema já ter
       posto o pedido num lote. Confere na hora, senão a mesma peça é cortada duas vezes. */
    const ja = await LOTES.erp().from('batch_orders').select('order_id, batches(code)').in('order_id', ids);
    if (ja.error) throw ja.error;
    if ((ja.data || []).length) throw new Error('Pedido que já entrou em lote (' + Array.from(new Set(ja.data.map(function (x) { return (x.batches && x.batches.code) || '?'; }))).join(', ') + '). Recarregue a tela e escolha de novo.');
    const batch = await LOTES.createBatch({
      name: document.getElementById('lote-nome').value.trim() || null,
      target_date: document.getElementById('lote-meta').value || null,
      notes: document.getElementById('lote-obs').value.trim() || null,
      params_id: document.getElementById('lote-params').value || null,
      orderIds: ids
    });
    location.hash = '#/lotes/' + batch.id;
  } catch (err) {
    console.error(err);
    LOTES_UI.toast(LOTES.explainError(err), true);
    LOTES_UI.busy(btn, false);
  }
};

/* ============================================================
   #/lotes/:id — o lote, com a listagem de peças
   ============================================================ */
LOTES_UI.detailLoad = async function (p) {
  const [batch, colors] = await Promise.all([LOTES.batch(p.id), LOTES.colors()]);
  if (!batch) return { batch: null };
  /* Volumes (migration 180) — melhor esforço: sem a migration a consulta
     falha e a faixa mostra o aviso em vez de derrubar a tela do lote. */
  let volumes = null, volumesErro = null;
  if (typeof PACOTES_DB !== 'undefined') {
    try { volumes = await PACOTES_DB.resumo(p.id); }
    catch (e) { volumesErro = (LOTES.explainError && LOTES.explainError(e)) || e.message || String(e); }
  }
  return { batch: batch, colors: colors, groups: LOTES.groupPieces(batch._pieces, colors), volumes: volumes, volumesErro: volumesErro };
};

/* Faixa "Volumes" da tela do lote (Matt, 27/09: "no lote criado — colocar
   `criar volumes`"). Calcula os pacotes de TODAS as peças (pacotes-engine.js),
   os pallets por pedido, e grava (data-pacotes.js). */
/* Parâmetros do cálculo (pallet padrão, peso máx., limite de peça grande,
   densidade). Ficam no navegador (localStorage); o que foi usado em cada lote
   fica gravado em batches.volumes_opt. Presets de pallet: 48 × 40 pol (GMA,
   padrão), 1200 × 1000 (ISO), 1200 × 800 (EUR). */
LOTES_UI.K_VOLUMES_OPT = 'legno.volumes.opt.v1';
LOTES_UI.PALLETS = [
  { nome: '48 × 40 pol', planW: 1219, planD: 1016 },
  { nome: '1200 × 1000 mm', planW: 1200, planD: 1000 },
  { nome: '1200 × 800 mm', planW: 1200, planD: 800 }
];
LOTES_UI.volumesOpt = function () {
  const d = PACOTES_DB.OPT_PADRAO();
  let s = null;
  try { s = JSON.parse(localStorage.getItem(LOTES_UI.K_VOLUMES_OPT) || 'null'); } catch (e) { s = null; }
  if (!s) return d;
  return { pesoMax: s.pesoMax || d.pesoMax, grandeMm: s.grandeMm || d.grandeMm, dens: s.dens || d.dens, parCamadas: s.parCamadas !== false,
    pallet: Object.assign({}, d.pallet, s.pallet || {}) };
};
LOTES_UI.lerVolumesOpt = function () {
  const $ = function (id) { return document.getElementById(id); };
  if (!$('vol-opt-w')) return LOTES_UI.volumesOpt();
  const n = function (id, padrao) { const v = Number($(id).value); return v > 0 ? v : padrao; };
  const d = PACOTES_DB.OPT_PADRAO();
  const planW = n('vol-opt-w', d.pallet.planW), planD = n('vol-opt-d', d.pallet.planD);
  const preset = LOTES_UI.PALLETS.find(function (p) { return p.planW === planW && p.planD === planD; });
  const opt = { pesoMax: n('vol-opt-peso', d.pesoMax), grandeMm: n('vol-opt-grande', d.grandeMm), dens: n('vol-opt-dens', d.dens),
    parCamadas: $('vol-opt-par').checked,
    pallet: { planW: planW, planD: planD, hMax: n('vol-opt-h', d.pallet.hMax), nome: preset ? preset.nome : planW + ' × ' + planD + ' mm' } };
  try { localStorage.setItem(LOTES_UI.K_VOLUMES_OPT, JSON.stringify(opt)); } catch (e) { /* ok */ }
  return opt;
};
LOTES_UI.presetPallet = function (i) {
  const p = LOTES_UI.PALLETS[i];
  if (!p) return;
  document.getElementById('vol-opt-w').value = p.planW;
  document.getElementById('vol-opt-d').value = p.planD;
};
LOTES_UI.camposVolumes = function (usado, aberto) {
  const o = LOTES_UI.volumesOpt();
  const campo = function (id, label, val, extra) {
    return '<label class="erp-field"><span>' + label + '</span><input id="' + id + '" type="number" value="' + UI.esc(String(val)) + '"' + (extra || '') + '></label>';
  };
  const presets = LOTES_UI.PALLETS.map(function (p, i) {
    return '<button type="button" class="erp-btn-ghost erp-btn-sm" onclick="LOTES_UI.presetPallet(' + i + ')">' + UI.esc(p.nome) + '</button>';
  }).join(' ');
  // aberto por padrão (Matt não achou quando estava recolhido, 27/09)
  return '<details class="apemb-cfg" open><summary><b>Configurar pallet e regras</b>' +
      (usado && usado.pallet ? ' <span class="erp-muted">(este lote foi calculado com ' + UI.esc(usado.pallet.nome || (usado.pallet.planW + ' × ' + usado.pallet.planD)) +
        ', ' + usado.pesoMax + ' kg, grande &gt; ' + usado.grandeMm + ' mm)</span>' : '') + '</summary>' +
    '<div class="erp-inline-fields" style="margin-top:6px">' +
      campo('vol-opt-w', 'Pallet — comprimento (mm)', o.pallet.planW) +
      campo('vol-opt-d', 'Pallet — largura (mm)', o.pallet.planD) +
      campo('vol-opt-h', 'Altura máx. da carga (mm)', o.pallet.hMax) +
      '<div class="emb-acao">' + presets + '</div>' +
    '</div><div class="erp-inline-fields">' +
      campo('vol-opt-peso', 'Peso máx. por volume (kg)', o.pesoMax) +
      campo('vol-opt-grande', 'Peça grande a partir de (mm)', o.grandeMm) +
      campo('vol-opt-dens', 'Densidade (kg/m³)', o.dens) +
      '<label class="erp-field"><span>Camadas pares</span><input id="vol-opt-par" type="checkbox"' + (o.parCamadas ? ' checked' : '') + '></label>' +
    '</div>' +
    '<div class="erp-muted erp-xs">Vale pra próxima vez que clicar em Criar/Recriar volumes. Volume mais largo que o pallet vai em separado; volume mais comprido vai pro pallet especial.</div>' +
  '</details>';
};

LOTES_UI.faixaVolumes = function (b, v, erro, abrirCfg) {
  const btn = function (label, cls, title) {
    return '<button type="button" class="erp-btn ' + (cls || '') + ' erp-btn-sm" title="' + UI.esc(title || '') + '" ' +
      'onclick="LOTES_UI.criarVolumes(\'' + b.id + '\', this)">' + label + '</button>';
  };
  if (erro) {
    return UI.panel(null, '<div class="erp-strong">' + UI.pill('volumes', 'erp-pill-neutral') + ' <span class="erp-muted erp-small">' +
      UI.esc(erro.split('\n')[0]) + '</span></div><div class="erp-muted erp-xs" style="margin-top:4px">Rode a database/migration_180_volumes_pacotes_apontamento.sql no Supabase pra liberar "Criar volumes".</div>');
  }
  if (!v || !v.pacotes) {
    return UI.panel(null,
      '<div style="display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:center">' +
        '<div><div class="erp-strong">' + UI.pill('sem volumes', 'erp-pill-warn') + '</div>' +
        '<div class="erp-muted erp-small" style="margin-top:4px">Calcula os pacotes de todas as peças (módulo junto, até 25 kg, base sólida, camadas pares; peça &gt; 900 mm em pacote separado) e o pallet de cada pedido.</div></div>' +
        btn('📦 Criar volumes', '', 'Gera os pacotes e os pallets deste lote') +
      '</div>' + LOTES_UI.camposVolumes(null, abrirCfg));
  }
  const pct = v.pecas ? Math.round(100 * v.apontadas / v.pecas) : 0;
  return UI.panel(null,
    '<div style="display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:center">' +
      '<div>' +
        '<div class="erp-strong" style="font-size:15px">' + UI.pill('✓ ' + v.pacotes + ' volumes', 'erp-pill-ok') +
          (v.grandes ? ' <span class="erp-muted erp-small">(' + v.grandes + ' de peça grande)</span>' : '') +
          ' · ' + v.pallets + ' pallet(s) em ' + v.pedidos + ' pedido(s)</div>' +
        '<div class="erp-muted erp-small" style="margin-top:4px">' +
          'Criados em ' + UI.date(b.volumes_created_at) + ' · apontamento: ' + v.apontadas + '/' + v.pecas + ' peças (' + pct + '%) · ' +
          v.completos + ' volume(s) completo(s), ' + v.embalados + ' embalado(s)' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<a class="erp-btn erp-btn-sm" href="#/volumes/' + b.id + '">Apontar + embalar</a>' +
        btn('↻ Recriar volumes', 'erp-btn-ghost', 'Recalcula do zero (apaga o apontamento, se houver)') +
      '</div>' +
    '</div>' + LOTES_UI.camposVolumes(b.volumes_opt, abrirCfg));
};

LOTES_UI.criarVolumes = async function (batchId, btn, forcar) {
  LOTES_UI.busy(btn, true, 'Calculando…');
  try {
    const opt = Object.assign(LOTES_UI.lerVolumesOpt(), { forcar: !!forcar });
    const r = await PACOTES_DB.criarVolumes(batchId, opt, function (t) { if (btn) btn.textContent = t; });
    LOTES_UI.toast(r.pacotes + ' volumes criados (' + r.pecas + ' peças' + (r.grandes ? ', ' + r.grandes + ' de peça grande' : '') + ') · ' +
      r.pallets + ' pallet(s) em ' + r.pedidos + ' pedido(s)' + (r.semLugar ? ' · ' + r.semLugar + ' volume(s) mais largo(s) que o pallet' : '') +
      (r.avisos.length ? ' · ' + r.avisos.join(' ') : ''));
    APP.render();
  } catch (err) {
    if (err && err.precisaConfirmar) {
      LOTES_UI.busy(btn, false);
      if (confirm(err.message)) return LOTES_UI.criarVolumes(batchId, btn, true);
      return;
    }
    console.error('[volumes]', err);
    LOTES_UI.toast((LOTES.explainError && LOTES.explainError(err)) || err.message || String(err), true);
  } finally { LOTES_UI.busy(btn, false); }
};

LOTES_UI.detail = function (params, d) {
  if (!d.batch) return UI.errorBox('Lote não encontrado', 'Ele pode ter sido apagado.');
  const b = d.batch;
  const st = LOTES_UI.BATCH_STATUS[b.status] || LOTES_UI.BATCH_STATUS.planejado;
  const totalPieces = b._pieces.reduce(function (s, p) { return s + p.quantity; }, 0);
  const totalArea = d.groups.reduce(function (s, g) { return s + g.area_m2; }, 0);
  const totalEdge = d.groups.reduce(function (s, g) { return s + g.edge_m; }, 0);
  const hasPlan = b._plans.length > 0;

  /* Listagem de peças por grupo de material. É a "separação do lote": a
     bancada não trabalha por pedido, trabalha por cor+espessura, porque é
     assim que a chapa entra na seccionadora. */
  /* PEÇAS DO LOTE EM PLANILHA (27/11, Matt: "lista tipo excel, sem poder
     editar nada, coluna com a etiqueta de cada peça pra imprimir separada,
     opção de minimizar, cor de verdade no quadro"). Um bloco por material
     (<details>, aberto/fechado lembrado no navegador), quadro grande com a
     TEXTURA da chapa, tabela compacta com cabeçalho fixo. Etiqueta = abre a
     tela de etiquetas do plano atual só com as unidades daquela linha
     (cut_plan_pieces.batch_piece_id); sem plano ainda não existe código. */
  const atualPlano = hasPlan ? b._plans.slice().sort(function (x, y) { return y.version - x.version; })[0] : null;
  let gruposFechados = {};
  try { gruposFechados = JSON.parse(localStorage.getItem('erp_lote_grupos_fechados') || '{}') || {}; } catch (e) { /* ok */ }
  const swG = function (c, px) {
    c = c || {};
    return '<span class="lp-sw" style="width:' + px + 'px;height:' + px + 'px;background:' + UI.esc(c.swatch_hex || '#d9d4cc') +
      (c.texture_url ? ' url(\'' + UI.esc(c.texture_url) + '\') center/cover' : '') + '"></span>';
  };
  const lpCss = '<style>' +
    'details.lp-grupo{background:#fff;border:1px solid var(--border);border-radius:10px;margin-bottom:12px;overflow:hidden}' +
    'details.lp-grupo>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:14px;padding:12px 16px;user-select:none}' +
    'details.lp-grupo>summary::-webkit-details-marker{display:none}' +
    'details.lp-grupo>summary:hover{background:#faf8f4}' +
    'details.lp-grupo[open]>summary{border-bottom:1px solid var(--border)}' +
    '.lp-sw{flex:none;display:inline-block;border-radius:8px;border:1px solid rgba(0,0,0,.18);box-shadow:inset 0 0 0 1px rgba(255,255,255,.35)}' +
    '.lp-tit{font-weight:600;font-size:15px}' +
    '.lp-sub{font-size:12px;color:var(--muted);margin-top:2px}' +
    '.lp-num{text-align:right;margin-left:14px}.lp-num b{display:block;font-size:20px;line-height:1;font-variant-numeric:tabular-nums}.lp-num span{font-size:11px;color:var(--muted)}' +
    '.lp-car{margin-left:8px;width:28px;height:28px;border-radius:7px;border:1px solid var(--border);display:inline-flex;align-items:center;justify-content:center;color:var(--accent-dark);transition:transform .15s}' +
    'details.lp-grupo[open] .lp-car{transform:rotate(180deg)}' +
    '.lp-wrap{overflow:auto;max-height:70vh}' +
    'table.lp-t{border-collapse:separate;border-spacing:0;width:100%;font-size:12.5px}' +
    'table.lp-t th{position:sticky;top:0;z-index:1;background:#f4f2ee;color:var(--muted);font-size:10.5px;font-weight:600;text-transform:uppercase;' +
      'letter-spacing:.04em;text-align:left;padding:7px 9px;border-bottom:1px solid var(--border);border-right:1px solid #e9e5de;white-space:nowrap}' +
    'table.lp-t td{padding:5px 9px;height:30px;border-bottom:1px solid #efece6;border-right:1px solid #f3f0eb;white-space:nowrap;vertical-align:middle}' +
    'table.lp-t tbody tr:nth-child(even) td{background:#fcfbf9}' +
    'table.lp-t th.so{cursor:pointer}table.lp-t th.so:hover{color:var(--text);background:#ece8e1}' +
    'table.lp-t th.on{color:var(--accent-dark);background:#efe7dc}' +
    'table.lp-t th .ar{font-style:normal;font-size:9px;margin-left:3px}' +
    'table.lp-t tr.lp-f th{top:29px;padding:3px 4px;background:#faf8f5;text-transform:none;letter-spacing:0}' +
    'table.lp-t tr.lp-f input{width:100%;min-width:54px;height:24px;padding:0 6px;font-size:11.5px;border:1px solid #e2ddd4;border-radius:4px;background:#fff}' +
    'table.lp-t tr.lp-f input:focus{outline:none;border-color:var(--accent)}' +
    '.lp-cont{font-size:11.5px;color:var(--muted);padding:6px 16px;border-top:1px solid #efece6}' +
    'table.lp-t tbody tr:hover td{background:#f6f1ea}' +
    'table.lp-t .n{text-align:right;font-variant-numeric:tabular-nums}' +
    'table.lp-t td.ds{max-width:320px;overflow:hidden;text-overflow:ellipsis;color:var(--muted)}' +
    'table.lp-t td.rf{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11.5px}' +
    'table.lp-t td.mu{color:var(--muted)}' +
    '.lp-etq{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:6px;border:1px solid var(--border);background:#fff;color:var(--accent-dark);font-size:11.5px;text-decoration:none}' +
    '.lp-etq:hover{background:#f2efe9}' +
    '.lp-bar{display:flex;gap:8px;align-items:center;margin:0 0 10px}' +
    '.lp-x{background:transparent;border:0;color:var(--muted);font-size:11.5px;padding:2px 6px}.lp-x:hover{color:var(--danger);background:transparent}' +
    '.lp-edb{background:#fff;border:1px solid var(--border);border-radius:6px;color:var(--accent-dark);font-size:12px;padding:2px 9px;cursor:pointer}' +
    '.lp-edb:hover{background:#f2efe9}.lp-edb.off{opacity:.45}' +
    '.lp-edb.lp-del{color:var(--danger)}.lp-edb.lp-del:hover{background:#fdecea}' +
    'table.lp-t tr.lp-dell td{background:#fdecea!important;text-decoration:line-through;color:#a33}' +
    '.lp-edt{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:5px;background:#fff3d6;color:#7a4f1d;font-size:10.5px;cursor:pointer}' +
    'table.lp-t tr.lp-edl td{background:#fffaf0!important;padding:3px 4px}' +
    'table.lp-t tr.lp-edl input,table.lp-t tr.lp-edl select{width:100%;min-width:60px;height:26px;padding:0 6px;font-size:12px;border:1px solid #d9c9a8;border-radius:4px;background:#fff}' +
    'table.lp-t tr.lp-edl input[type=checkbox]{width:auto;min-width:0;height:auto}' +
    'table.lp-t tr.lp-ed2 td{background:#fffaf0!important;white-space:normal;padding:8px 12px;border-bottom:2px solid #e0c47a}' +
    '.lp-ed2b{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap}.lp-ed2b label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--muted)}' +
    '.lp-ed2b input{height:30px;padding:0 8px;border:1px solid #d9c9a8;border-radius:5px;font-size:13px}' +
    '.lp-ed2b .lp-err{color:var(--danger);font-size:12px;flex-basis:100%}' +
  '</style>';
  /* EDITAR NA LINHA (08/12, migration 396). Mapa de peças pra o editor e
     histórico por peça (mais nova primeiro). */
  LOTES_UI._lpPecas = {};
  b._pieces.forEach(function (p) { LOTES_UI._lpPecas[p.id] = p; });
  LOTES_UI._lpEdits = {};
  (b._edits || []).forEach(function (e) { if (e.batch_piece_id) (LOTES_UI._lpEdits[e.batch_piece_id] = LOTES_UI._lpEdits[e.batch_piece_id] || []).push(e); });
  LOTES_UI._lpTemPlano = hasPlan;
  LOTES_UI._lpApagadas = (b._edits || []).filter(function (e) { return (e.changed || []).indexOf('deleted') >= 0; });
  const groupsHtml = (d.groups.length ? lpCss +
    '<div class="lp-bar"><button type="button" class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.lpTodos(true)">Expandir tudo</button>' +
      '<button type="button" class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.lpTodos(false)">Minimizar tudo</button>' +
      (atualPlano ? '' : '<span class="erp-xs erp-muted">Etiqueta individual aparece depois que o plano de corte for gerado (é ele que cria o código da peça).</span>') +
      (LOTES_UI._lpApagadas.length ? '<button type="button" class="erp-btn-ghost erp-btn-sm" style="color:var(--danger)" onclick="LOTES_UI.lpHistApagadas()">🗑 ' +
        LOTES_UI._lpApagadas.length + ' linha(s) apagada(s) — ver</button>' : '') +
    '</div>' : '') +
    d.groups.map(function (g) {
      const semCor = !g.color_id;
      const k = (g.color_id || 'sem') + '|' + g.espessura_mm + (g.duplada ? '|duplada' : '');
      const linhas = g.rows.map(function (r) {
        const fita = r.edge_banding ? (r.edge_banding + ' lados')
          : (Number(r.edge_band_m) ? (Number(r.edge_band_m).toFixed(2).replace('.', ',') + ' m') : '—');
        const etq = atualPlano && r.id
          ? '<a class="lp-etq" target="_blank" href="#/planos/' + atualPlano.id + '/etiquetas?bp=' + r.id + '" title="Abre só a(s) etiqueta(s) desta linha pra imprimir">🏷 ' + (Number(r.quantity) > 1 ? r.quantity + '×' : 'imprimir') + '</a>'
          : '<span class="erp-xs erp-muted">—</span>';
        const eds = LOTES_UI._lpEdits[r.id] || [];
        const edTag = eds.length ? '<span class="lp-edt" title="' + UI.esc(eds.map(function (e) {
            return new Date(e.edited_at).toLocaleString('pt-BR') + ' · ' + e.editor_name + ' · ' + e.reason; }).join('\n')) +
          '" onclick="LOTES_UI.lpHist(\'' + r.id + '\')">✎ editado' + (eds.length > 1 ? ' ' + eds.length + '×' : '') + '</span>' : '';
        return '<tr data-bp="' + r.id + '">' +
          '<td>' + UI.esc(r.module_name || '—') + '</td>' +
          '<td class="mu">' + UI.esc(r.client_name || '') + '</td>' +
          '<td class="rf">' + UI.esc(r.reference || '—') + '</td>' +
          '<td class="ds" title="' + UI.esc(r.description || '') + '">' + UI.esc(r.description || '—') + '</td>' +
          '<td class="n">' + LOTES_UI.mm(r.comprimento_mm) + '</td>' +
          '<td class="n">' + LOTES_UI.mm(r.largura_mm) + '</td>' +
          '<td class="n">' + LOTES_UI.esp(r.espessura_mm) + '</td>' +
          '<td>' + (r.has_grain ? UI.pill('sim', 'erp-pill-warn') : '<span class="erp-xs erp-muted">não</span>') + '</td>' +
          '<td>' + fita + '</td>' +
          '<td class="n"><b>' + r.quantity + '</b></td>' +
          '<td>' + etq + '</td>' +
          '<td class="mu" style="font-size:11px">' + (r.duplado_role === 'blank' ? '<b style="color:#7a4f1d">duplado ' + UI.esc(r.duplado_code || '') + '</b>'
            : r.duplado_role === 'final' ? '<b style="color:#7a4f1d">1 1/2" final</b>'
            : r.source === 'manual'
            ? 'manual <button class="lp-x" title="Remover peça manual" onclick="LOTES_UI.removerPeca(\'' + r.id + '\')">✕</button>'
            : (r.source === 'cutting_list' ? 'planilha' : 'módulo')) + edTag + '</td>' +
          '<td>' + (r.id ? '<button type="button" class="lp-edb' + (hasPlan ? ' off' : '') + '" title="' +
            (hasPlan ? 'Lote já tem plano de corte — apague o plano pra editar' : 'Editar esta linha') +
            '" onclick="LOTES_UI.lpEdita(this,\'' + r.id + '\')">✎</button>' +
            ' <button type="button" class="lp-edb lp-del' + (hasPlan ? ' off' : '') + '" title="' +
            (hasPlan ? 'Lote já tem plano de corte — apague o plano pra apagar peça' : 'Apagar esta linha') +
            '" onclick="LOTES_UI.lpApaga(this,\'' + r.id + '\')">🗑</button>' : '') + '</td>' +
        '</tr>';
      }).join('');
      return '<details class="lp-grupo" data-k="' + UI.esc(k) + '"' + (gruposFechados[k] ? '' : ' open') + ' ontoggle="LOTES_UI.lpToggle(this)"' +
        (g.duplada ? ' style="border-color:#e0c47a;background:#fffdf5"' : (g.color && g.color.is_special ? ' style="border-color:#e8b46a;background:#fffaf2"' : '')) + '>' +
        '<summary>' + swG(g.color, 46) +
          '<div style="flex:1;min-width:180px"><div class="lp-tit">' + (g.duplada ? '🧩 DUPLADAS · ' : '') + (g.duplado39 ? '🧱 PAINEL 1 1/2" DUPLADO · ' : '') + (g.barra ? '📏 COUNTERTOP · ' : '') + (g.color && g.color.is_special ? '<span style="color:#b45309">★ ESPECIAL · </span>' : '') + UI.esc(g.color_name) + ' · ' + LOTES_UI.esp(g.espessura_mm) + ' mm</div>' +
            '<div class="lp-sub">' + g.rows.length + ' linhas · fita ' + g.edge_m.toFixed(2).replace('.', ',') + ' m' +
              (g.duplada ? ' · peças coladas (2 chapas) — separadas do resto da cor, fora do plano por padrão' : '') +
              (g.duplado39 ? ' · peça final — cada uma sai no plano do refilo (D0001…), não no plano da cor' : '') +
              (g.barra ? ' · barra comprada — plano especial só de comprimento (gerar separado das chapas)' : '') + '</div>' +
            LOTES_UI.especialHtml(g) + '</div>' +
          (semCor ? UI.pill('sem cor — não entra no nesting', 'erp-pill-danger') : '') +
          '<div class="lp-num"><b>' + g.qty + '</b><span>peças</span></div>' +
          '<div class="lp-num"><b>' + LOTES_UI.m2(g.area_m2).replace(' m²', '') + '</b><span>m²</span></div>' +
          '<span class="lp-car">▾</span>' +
        '</summary>' +
        (semCor ? '<div class="erp-note" style="margin:10px 16px">Estas peças não têm cor definida no pedido, então não dá pra saber qual chapa usar. ' +
          'Confira o pedido de origem (cor por papel, <span class="erp-mono">selected_colors</span>) — ou acrescente a peça na mão com a cor certa.</div>' : '') +
        '<div class="lp-wrap"><table class="lp-t"><thead><tr class="lp-h">' +
          [['Módulo'], ['Cliente'], ['Ref.'], ['Descrição'], ['Compr.', 1], ['Larg.', 1], ['Esp.', 1], ['Veio'], ['Fita'], ['Qtd', 1], ['Etiqueta', 0, 1], ['Origem'], ['Editar', 0, 1]]
            .map(function (c, i) {
              return c[2] ? '<th>' + c[0] + '</th>'
                : '<th class="' + (c[1] ? 'n ' : '') + 'so" title="Clique pra ordenar" onclick="LOTES_UI.lpSort(this,' + i + ',' + (c[1] ? 1 : 0) + ')">' + c[0] + '<i class="ar"></i></th>';
            }).join('') +
        '</tr><tr class="lp-f">' +
          [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, -1, 11, -1].map(function (i) {
            return '<th>' + (i < 0 ? '' : '<input type="search" placeholder="filtrar" data-c="' + i + '" oninput="LOTES_UI.lpFiltra(this)">') + '</th>';
          }).join('') +
        '</tr></thead><tbody>' + linhas + '</tbody></table></div>' +
        '<div class="lp-cont" style="display:none"></div>' +
      '</details>';
    }).join('');

  const plansRows = b._plans.map(function (p) {
    const ps = LOTES_UI.PLAN_STATUS[p.status] || LOTES_UI.PLAN_STATUS.salvo;
    return {
      _href: '#/planos/' + p.id,
      v: '<span class="erp-mono erp-strong">v' + p.version + '</span>',
      code: '<span class="erp-mono erp-xs">' + UI.esc(p.code || '—') + '</span>',
      when: UI.date(p.created_at),
      sheets: p.total_sheets,
      offc: p.total_offcuts_used,
      pieces: p.total_pieces,
      waste: LOTES_UI.pct(p.waste_pct),
      strat: (p.params_snapshot && p.params_snapshot.strategy === 'maxrects')
        ? UI.pill('MaxRects', 'erp-pill-warn') : UI.pill('Guilhotina', 'erp-pill-neutral'),
      status: UI.pill(ps.label, ps.pill)
    };
  });

  /* O plano corrente é a maior versão. _plans já vem ordenado desc por
     version (LOTES.batch), mas não custa não depender disso. */
  const atual = hasPlan
    ? b._plans.slice().sort(function (x, y) { return y.version - x.version; })[0]
    : null;

  /* Faixa "já foi feito" — pedido do Matt: o lote tem que dizer, de cara, que
     o plano existe. Vem ANTES dos números do lote de propósito: é a primeira
     pergunta de quem abre a tela ("esse já cortei?"). */
  const faixaPlano = atual
    ? UI.panel(null,
        '<div style="display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:center">' +
          '<div>' +
            '<div class="erp-strong" style="font-size:15px">' +
              UI.pill('✓ plano de corte feito', 'erp-pill-ok') +
              ' <a href="#/planos/' + atual.id + '" class="erp-mono">' + UI.esc(atual.code || ('v' + atual.version)) + '</a>' +
            '</div>' +
            '<div class="erp-muted erp-small" style="margin-top:4px">' +
              'Versão ' + atual.version + ' de ' + b._plans.length + ' · gerado em ' + UI.date(atual.created_at) +
              ' · ' + atual.total_sheets + ' chapa(s) nova(s)' +
              (atual.total_offcuts_used ? ' + ' + atual.total_offcuts_used + ' retalho(s)' : '') +
              ' · ' + atual.total_pieces + ' peças · perda ' + LOTES_UI.pct(atual.waste_pct) +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<a class="erp-btn erp-btn-sm" href="#/planos/' + atual.id + '">Abrir plano</a>' +
            (typeof MAQ_ENVIO !== 'undefined' ? MAQ_ENVIO.botao(atual.id, true) : '') +
            '<a class="erp-btn erp-btn-secondary erp-btn-sm" href="#/planos/' + atual.id + '/etiquetas">Etiquetas</a>' +
            /* ETIQUETAS GRANDES (08/12, Matt: "pode colocar a impressão das
               etiquetas grandes aqui com botão"): ½ Letter de módulo com a
               capa da pasta de cada pedido (etiqueta-modulo.js +
               etiqueta-capa-pasta.js), o lote inteiro de uma vez. */
            (typeof ETIQUETA_MODULO !== 'undefined'
              ? '<button type="button" class="erp-btn erp-btn-secondary erp-btn-sm" title="Etiquetas ½ Letter: capa da pasta de cada pedido + uma por módulo, lote inteiro" ' +
                'onclick="ETIQUETA_MODULO.gerar(\'' + b.id + '\', null, this)">🏷️ Etiquetas grandes</button>' +
                '<button type="button" class="erp-btn erp-btn-secondary erp-btn-sm" title="Só a capa da pasta do plano técnico, uma por pedido" ' +
                'onclick="ETIQUETA_MODULO.gerar(\'' + b.id + '\', null, this, \'capas\')">📁 Capas de pasta</button>'
              : '') +
            '<a class="erp-btn erp-btn-ghost erp-btn-sm" href="#/lotes/' + b.id + '/plano">Gerar nova versão</a>' +
          '</div>' +
        '</div>')
    : UI.panel(null,
        '<div style="display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:center">' +
          '<div><div class="erp-strong">' + UI.pill('sem plano de corte', 'erp-pill-warn') + '</div>' +
          '<div class="erp-muted erp-small" style="margin-top:4px">As peças estão congeladas e prontas. Falta otimizar a chapa.</div></div>' +
          '<a class="erp-btn erp-btn-sm" href="#/lotes/' + b.id + '/plano">Gerar plano de corte</a>' +
        '</div>');

  return UI.crumb([{ label: 'Lotes', href: '#/lotes' }, { label: b.code }]) +
    UI.head(b.code + (b.name ? ' — ' + b.name : ''),
      'Peças congeladas em ' + UI.date(b.created_at) + '. ' +
      (hasPlan ? 'Este lote já tem plano salvo — recarregar as peças criaria divergência com o que foi pro chão de fábrica.'
               : 'Ainda sem plano salvo: dá pra recarregar as peças se o pedido mudou.'),
      /* Duas saídas do lote, lado a lado: o plano diz como cortar a chapa, a
         furação diz onde furar cada peça. Uma não depende da outra — dá pra
         tirar o .ban antes mesmo de otimizar o corte. */
      '<button type="button" class="erp-btn erp-btn-secondary" ' +
        'onclick="FURACAO_LOTE.gerar(\'' + b.id + '\', this)">Furação (.ban)</button> ' +
      (hasPlan && typeof MAQ_ENVIO !== 'undefined' ? '<span>' + MAQ_ENVIO.botaoFuradeira(b.id, false) + '</span> ' : '') +
      /* Lote cortado ANTES da migration 160 (espessura por cor, plywood 18):
         as peças já existem com a medida antiga (base W-39), só a furação
         precisa acompanhar a espessura real. Ver FURACAO_LOTE.
         _aplicarEspessuraSoNoEixo. Lote novo não precisa deste botão. */
      '<button type="button" class="erp-btn erp-btn-ghost erp-btn-sm" ' +
        'title="Só pra lote cortado antes da espessura por cor: mantém as medidas do plano (19.5) e ajusta apenas a espessura da chapa na furação" ' +
        'onclick="FURACAO_LOTE.gerar(\'' + b.id + '\', this, { medidasComoCortadas: true })">.ban (lote já cortado)</button> ' +
    '<a class="erp-btn erp-btn-ghost erp-btn-sm" href="#/lotes/' + b.id + '/furacao">Ver furação</a> ' +
    '<a class="erp-btn erp-btn-secondary erp-btn-sm" href="#/lotes/' + b.id + '/processos" title="Alumínio, vidros, montagem de portas, gavetas dovetail">🔩 Processos (alumínio, vidro, portas)</a> ' +
      (atual
        ? '<a class="erp-btn" href="#/planos/' + atual.id + '">Ver plano v' + atual.version + '</a>'
        : '<a class="erp-btn" href="#/lotes/' + b.id + '/plano">Gerar plano de corte</a>')) +
    '<div id="lotes-toast" style="display:none"></div>' +
    faixaPlano +
    '<div data-furados-b="' + b.id + '"></div>' +
    '<div data-folhas-b="' + b.id + '"></div>' +   // 23/12: folhas na impressora
    LOTES_UI.faixaVolumes(b, d.volumes, d.volumesErro, params && params.cfg === 'volumes') +
    '<div class="erp-grid erp-grid-4" style="margin-bottom:18px">' +
      UI.kpi('Status', UI.pill(st.label, st.pill), (b.batch_orders || b._orders || []).length + ' pedidos') +
      UI.kpi('Peças', totalPieces, b._pieces.length + ' linhas em ' + d.groups.length + ' materiais') +
      UI.kpi('Área', LOTES_UI.m2(totalArea), 'chapa necessária, sem perda') +
      UI.kpi('Fita', totalEdge.toFixed(1).replace('.', ',') + ' m', 'borda a colar') +
    '</div>' +
    UI.panel('Pedidos do lote',
      (b._orders.length
        /* Uma linha por pedido (22/11, Matt: "quero ver o número do pedido,
           loja, datas... uma linha pra cada pedido"). Clique na linha abre o
           pedido; ✕ = tirar do lote (só sem plano salvo, igual ao "Recarregar
           peças"). Prazo = liberação + 15 dias corridos (mesma regra do portal). */
        ? UI.table([
            { key: 'no', label: 'Nº' },
            { key: 'store', label: 'Loja' },
            { key: 'po', label: 'PO' },
            { key: 'client', label: 'Cliente' },
            { key: 'sent', label: 'Enviado' },
            { key: 'rel', label: 'Liberado produção' },
            { key: 'lote', label: 'Entrou no lote' },
            { key: 'due', label: 'Prazo' },
            { key: 'pecas', label: 'Peças', align: 'right' },
            { key: 'x', label: '' }
          ], b._orders.map(function (o) {
            const dt = function (v) { return v ? UI.date(v) : null; };
            const due = o.finance_released_at ? new Date(new Date(o.finance_released_at).getTime() + 15 * 86400000).toISOString() : null;
            const nPecas = b._pieces.filter(function (p) { return p.order_id === o.id; }).reduce(function (s, p) { return s + (Number(p.quantity) || 0); }, 0);
            return {
              _href: '#/pedidos/' + o.id,
              no: '<span class="erp-strong">' + UI.esc(DATA.orderNo(o) || '—') + '</span>',
              store: o._store ? UI.esc(o._store) : null,
              po: o.po_name ? UI.esc(o.po_name) : null,
              client: UI.esc(DATA.clientLabel(o)),
              sent: dt(o.submitted_at || o.created_at),
              rel: dt(o.finance_released_at),
              lote: dt(o._added_at),
              due: dt(due),
              pecas: nPecas || null,
              x: hasPlan ? '' : '<button type="button" class="erp-btn-danger erp-btn-sm" title="Tirar este pedido do lote" data-nome="' + UI.esc(DATA.orderName(o)) + '" ' +
                'onclick="event.stopPropagation();LOTES_UI.tirarPedido(\'' + b.id + '\', \'' + o.id + '\', this)">✕</button>'
            };
          }))
        : '<span class="erp-muted erp-small">Nenhum pedido vinculado.</span>') +
      '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">' +
        (hasPlan
          ? '<span class="erp-muted erp-small">Recarregar peças e tirar pedido estão bloqueados: existe plano salvo.</span>'
          : '<button class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.recarregarPecas(\'' + b.id + '\', this)">Recarregar peças dos pedidos</button>') +
        '<button class="erp-btn-danger erp-btn-sm" onclick="LOTES_UI.apagarLote(\'' + b.id + '\')">Apagar lote</button>' +
      '</div>') +
    UI.panel('Histórico de planos',
      UI.table([
        { key: 'v', label: 'Versão' },
        { key: 'code', label: 'Código' },
        { key: 'when', label: 'Gerado' },
        { key: 'sheets', label: 'Chapas novas', align: 'right' },
        { key: 'offc', label: 'Retalhos usados', align: 'right' },
        { key: 'pieces', label: 'Peças', align: 'right' },
        { key: 'waste', label: 'Perda', align: 'right' },
        { key: 'strat', label: 'Estratégia' },
        { key: 'status', label: 'Status' }
      ], plansRows), true) +
    '<h2 style="margin:22px 0 10px;font-size:15px">Peças do lote, por material</h2>' +
    (groupsHtml || UI.panel(null, '<div class="erp-empty">Nenhuma peça neste lote.</div>')) +
    LOTES_UI.addPieceForm(b.id, d.colors);
};

LOTES_UI.addPieceForm = function (batchId, colors) {
  const colorOpts = '<option value="">— escolher —</option>' + colors.map(function (c) {
    return '<option value="' + c.id + '">' + UI.esc(c.name) + '</option>';
  }).join('');
  return UI.panel('Acrescentar peça na mão',
    '<div class="erp-muted erp-small" style="margin-bottom:10px">Reposição, quebra, amostra — peça que não veio de pedido nenhum. ' +
      'Ela fica marcada como <span class="erp-mono">manual</span> e sobrevive ao "recarregar peças".</div>' +
    '<div class="erp-grid erp-grid-4">' +
      '<label class="erp-field"><span>Descrição</span><input type="text" id="np-desc" placeholder="Lateral esquerda"></label>' +
      '<label class="erp-field"><span>Módulo/origem</span><input type="text" id="np-mod" placeholder="Reposição"></label>' +
      '<label class="erp-field"><span>Cor</span><select id="np-cor">' + colorOpts + '</select></label>' +
      '<label class="erp-field"><span>Espessura (mm)</span><input type="number" id="np-esp" value="19.5" min="1" step="0.1" title="Com cor escolhida, vale a espessura da cor (EGGER 19,5)"></label>' +
      '<label class="erp-field"><span>Comprimento (mm)</span><input type="number" id="np-comp" min="1" step="1"></label>' +
      '<label class="erp-field"><span>Largura (mm)</span><input type="number" id="np-larg" min="1" step="1"></label>' +
      '<label class="erp-field"><span>Fita</span><select id="np-fita"><option value="0">sem fita</option>' +
        '<option value="2">2 lados (comprimento)</option><option value="4">4 lados</option></select></label>' +
      '<label class="erp-field"><span>Quantidade</span><input type="number" id="np-qtd" value="1" min="1" step="1"></label>' +
    '</div>' +
    '<label style="display:flex;gap:8px;align-items:center;margin:10px 0"><input type="checkbox" id="np-veio"> ' +
      '<span class="erp-small">Tem veio (não pode girar na chapa)</span></label>' +
    '<button class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.adicionarPeca(\'' + batchId + '\', this)">Acrescentar peça</button>');
};

LOTES_UI.adicionarPeca = async function (batchId, btn) {
  const v = function (id) { const el = document.getElementById(id); return el ? el.value : ''; };
  const comp = Number(v('np-comp')), larg = Number(v('np-larg')), esp = Number(v('np-esp'));
  if (!(comp > 0) || !(larg > 0) || !(esp > 0)) { LOTES_UI.toast('Preencha comprimento, largura e espessura.', true); return; }
  const colorId = v('np-cor');
  if (!colorId) { LOTES_UI.toast('Escolha a cor — sem ela a peça não entra no nesting.', true); return; }
  const colors = await LOTES.colors();
  const color = colors.find(function (c) { return c.id === colorId; });
  /* COMPRIMENTO = SENTIDO DO VEIO, SEMPRE (Matt, 19/11: "regra pra 100% das
     peças, nunca pode mudar"). O que foi digitado em Comprimento fica como
     comprimento — antes trocava pro lado maior e invertia o veio. */
  // Espessura = a da COR (EGGER 19,5; plywood 18) — o digitado só vale sem cor.
  const dims = { comprimento_mm: LOTES.mmCorte(comp), largura_mm: LOTES.mmCorte(larg), espessura_mm: LOTES.espessuraDaCor(color, esp) };
  LOTES_UI.busy(btn, true, 'Salvando…');
  try {
    await LOTES.addPiece(batchId, {
      module_name: v('np-mod') || 'Manual',
      reference: 'MANUAL',
      description: v('np-desc') || '—',
      comprimento_mm: dims.comprimento_mm,
      largura_mm: dims.largura_mm,
      // espessura da COR (LOTES.espessuraDaCor) — mesmo material, mesmo grupo de chapa
      espessura_mm: LOTES.espessuraDaCor(color, dims.espessura_mm),
      quantity: Math.max(1, Math.round(Number(v('np-qtd'))) || 1),
      color_id: colorId,
      color_name: color ? color.name : null,
      edge_banding: Number(v('np-fita')) || 0,
      has_grain: document.getElementById('np-veio').checked
    });
    APP.render();
  } catch (err) {
    console.error(err);
    LOTES_UI.toast(LOTES.explainError(err), true);
    LOTES_UI.busy(btn, false);
  }
};

LOTES_UI.removerPeca = async function (id) {
  if (!confirm('Remover esta peça do lote?')) return;
  try { await LOTES.deletePiece(id); APP.render(); }
  catch (err) { LOTES_UI.toast(LOTES.explainError(err), true); }
};

LOTES_UI.recarregarPecas = async function (batchId, btn) {
  if (!confirm('Isso apaga as peças vindas dos pedidos e explode tudo de novo do estado ATUAL deles.\n\nPeças acrescentadas na mão são mantidas. Continuar?')) return;
  LOTES_UI.busy(btn, true, 'Recarregando…');
  try { await LOTES.reloadPieces(batchId); APP.render(); }
  catch (err) { console.error(err); LOTES_UI.toast(LOTES.explainError(err), true); LOTES_UI.busy(btn, false); }
};

LOTES_UI.tirarPedido = async function (batchId, orderId, btn) {
  const nome = (btn && btn.getAttribute('data-nome')) || 'este pedido';
  if (!confirm('Tirar "' + nome + '" deste lote?\n\nAs peças DELE saem da lista do lote; as dos outros pedidos não mudam. O pedido volta pra "liberado, sem lote" e pode entrar em outro lote ou ser excluído na Central de Pedidos do portal.')) return;
  LOTES_UI.busy(btn, true, '…');
  try {
    const r = await LOTES.removeOrderFromBatch(batchId, orderId);
    APP.render();
    setTimeout(function () { LOTES_UI.toast('Pedido tirado do lote (' + r.pecas + ' linha(s) de peça removida(s)).'); }, 50);
  } catch (err) { console.error(err); LOTES_UI.toast(LOTES.explainError(err), true); LOTES_UI.busy(btn, false); }
};

LOTES_UI.apagarLote = async function (batchId) {
  if (!confirm('Apagar o lote apaga TAMBÉM os planos dele e as sobras que esses planos cadastraram.\n\nRetalho que os planos consumiram NÃO volta pro estoque por aqui — pra isso, apague plano a plano antes. Continuar?')) return;
  try { await LOTES.deleteBatch(batchId); location.hash = '#/lotes'; }
  catch (err) { LOTES_UI.toast(LOTES.explainError(err), true); }
};

/* ============================================================
   #/lotes/:id/plano — gerar o plano
   ============================================================ */
LOTES_UI.planNewLoad = async function (p) {
  let [batch, colors, sizes, paramList] = await Promise.all([
    LOTES.batch(p.id), LOTES.colors(), LOTES.sheetSizes(), LOTES.params()
  ]);
  if (!batch) return { batch: null };
  /* DUPLADOS (21/12, Matt: "antes de enviar pra listagem procura se tem
     duplados prontos e se tiver tira da listagem normal"): prepara ANTES de
     montar a lista. Falhou = segue com a lista como está e avisa. */
  let dup = null;
  if (typeof DUPLADOS !== 'undefined' && DUPLADOS.temTrabalho(batch) && ['concluido', 'cancelado'].indexOf(batch.status) < 0) {
    dup = { res: null, lista: [], erro: null };
    try {
      dup.res = await DUPLADOS.preparar(batch);
      batch = await LOTES.batch(p.id);
      dup.lista = await DUPLADOS.doLote(p.id);
      dup.params = await DUPLADOS.paramsRefilo();
    } catch (e) { console.error('[duplados]', e); dup.erro = e.message || String(e); batch = await LOTES.batch(p.id); }
  }
  const groups = LOTES.groupPieces(batch._pieces, colors);
  /* Quantos retalhos existem hoje pra cada material — mostrado ANTES de gerar,
     porque é informação que muda a decisão do operador ("tenho 4 sobras dessa
     cor, vale rodar agora"). */
  for (let i = 0; i < groups.length; i++) {
    groups[i].offcuts = groups[i].color_id
      ? await LOTES.availableOffcutsFor(groups[i].color_id, groups[i].espessura_mm, 'menor_primeiro')
      : [];
  }
  /* PLANO POR PARTES (30/11, Matt: "se eu rodar só uma cor do lote, depois
     posso fazer um novo plano com as outras cores? isso é bem comum"). Pode:
     cada Salvar vira um plano novo do lote (P1, P2…). Pra não cortar a mesma
     cor duas vezes, a cor que JÁ está num plano salvo (não cancelado) vem
     DESMARCADA, com o nome do plano. */
  try {
    const planos = (batch._plans || []).filter(function (pl) { return pl.status !== 'cancelado'; });
    const noPlano = {};
    for (const pl of planos) {
      let de = 0;
      for (;;) {
        const r = await LOTES.erp().from('cut_plan_pieces').select('batch_piece_id').eq('plan_id', pl.id).range(de, de + 999);
        if (r.error) break;
        (r.data || []).forEach(function (x) { if (x.batch_piece_id) (noPlano[x.batch_piece_id] = noPlano[x.batch_piece_id] || new Set()).add(pl.code || ('P' + pl.version)); });
        if (!r.data || r.data.length < 1000) break;
        de += 1000;
      }
    }
    groups.forEach(function (g) {
      const nomes = new Set(); let feitas = 0;
      (g.rows || []).forEach(function (r) { const s = noPlano[r.id]; if (s) { feitas++; s.forEach(function (n) { nomes.add(n); }); } });
      g._planos = Array.from(nomes);
      g._planoTodo = feitas > 0 && feitas === (g.rows || []).length;
      g._planoParte = feitas > 0 && !g._planoTodo;
    });
    /* Cor com parte já planejada: separa em "só as que faltam" (marcada) e
       "já no plano" (desmarcada) — senão cortava a cor inteira de novo. */
    for (let i = groups.length - 1; i >= 0; i--) {
      const g = groups[i];
      if (!g._planoParte || g.duplado39) continue;
      const parte = function (feita) {
        const n = LOTES.groupPieces(g.rows.filter(function (r) { return !!noPlano[r.id] === feita; }), colors)[0];
        return Object.assign(n, { offcuts: g.offcuts, _planos: g._planos, _planoTodo: feita, _planoParte: !feita, key: n.key + (feita ? '|feita' : '') });
      };
      groups.splice(i, 1, parte(false), parte(true));
    }
  } catch (e) { console.warn('planos anteriores', e); }
  /* Estoque de chapa nova (21/12): null = não deu pra ler (diferente de zero). */
  const estoque = await LOTES.sheetStock().catch(function () { return null; });
  return { batch: batch, colors: colors, sizes: sizes, paramList: paramList, groups: groups, estoque: estoque, dup: dup };
};

/* ESTOQUE DE CHAPA no Gerar plano (21/12, Matt: "quero ver também os estoques
   de cada chapa onde mostra as chapas"). Mesma linha que o savePlan baixa:
   cor + tamanho. Devolve { lido, linha, qtd, min }. */
/* Quadrado com a textura real da cor (21/12, Matt: "nesses cinzas quero a cor de
   verdade num quadrado maior"). Sem textura = cor chapada do cadastro. */
LOTES_UI.corQuadro = function (c, px) {
  c = c || {};
  return '<span style="flex:none;display:inline-block;vertical-align:middle;width:' + px + 'px;height:' + px + 'px;border-radius:7px;border:1px solid rgba(0,0,0,.18);background:' +
    UI.esc(c.swatch_hex || '#d9d4cc') + (c.texture_url ? ' url(\'' + UI.esc(c.texture_url) + '\') center/cover' : '') + '"></span>';
};
LOTES_UI.chapaEstoque = function (colorId, sizeId) {
  const lista = LOTES_UI._state && LOTES_UI._state.estoque;
  if (!lista) return { lido: false, linha: null, qtd: 0, min: 0 };
  const l = lista.find(function (x) { return x.color_id === colorId && x.sheet_size_id === sizeId; }) || null;
  return { lido: true, linha: l, qtd: l ? Number(l.quantity) || 0 : 0, min: l ? Number(l.min_quantity) || 0 : 0 };
};

/* Uso do rascunho por cor + tamanho: dupladas e normais da mesma cor saem do
   MESMO estoque, então o "fica" conta as duas juntas. */
LOTES_UI.rascEstoque = function (draft, g) {
  const cor = g.group.color_id, tam = g.sheetSize && g.sheetSize.id;
  const e = LOTES_UI.chapaEstoque(cor, tam);
  e.usa = draft.groups.reduce(function (n, x) {
    return n + (x.group.color_id === cor && x.sheetSize && x.sheetSize.id === tam ? x.result.summary.sheets_new : 0);
  }, 0);
  e.fica = e.qtd - e.usa;
  e.falta = !!e.linha && e.usa > 0 && e.fica < 0;
  return e;
};
LOTES_UI.rascFicaHtml = function (e) {
  if (!e.lido) return '<span class="erp-muted">—</span>';
  if (e.falta) return UI.pill('faltam ' + (-e.fica), 'erp-pill-danger');
  if (!e.linha) return '<span class="erp-muted">—</span>';
  return '<b' + (e.fica <= e.min ? ' style="color:#b45309" title="No mínimo ou abaixo (mínimo ' + e.min + ')"' : '') + '>' + e.fica + '</b>';
};
LOTES_UI.rascEstoqueTxt = function (e) {
  if (!e.lido) return 'estoque não lido';
  if (!e.linha) return 'sem estoque cadastrado';
  return 'em estoque: <b>' + e.qtd + '</b> · ' + (e.falta ? LOTES_UI.rascFicaHtml(e) : 'fica ' + LOTES_UI.rascFicaHtml(e));
};

/* Rascunho: só os totais por material × abrir as chapas (21/12). O modo fica
   lembrado no navegador; o material aberto à mão vale até gerar de novo. */
LOTES_UI._rascAberto = {};
LOTES_UI.rascTudo = function () {
  try { return localStorage.getItem('erp_rascunho_ver') === 'tudo'; } catch (e) { return false; }
};
LOTES_UI.rascEstaAberto = function (k) {
  return LOTES_UI._rascAberto[k] != null ? LOTES_UI._rascAberto[k] : LOTES_UI.rascTudo();
};
LOTES_UI.rascAplica = function () {
  document.querySelectorAll('#plano-resultado [data-rasc-mat]').forEach(function (el) {
    el.style.display = LOTES_UI.rascEstaAberto(el.dataset.rascMat) ? '' : 'none';
  });
  document.querySelectorAll('#plano-resultado [data-rasc-seta]').forEach(function (el) {
    el.textContent = LOTES_UI.rascEstaAberto(el.dataset.rascSeta) ? '▾' : '▸';
  });
};
LOTES_UI.rascVer = function (tudo) {
  LOTES_UI._rascAberto = {};
  try { localStorage.setItem('erp_rascunho_ver', tudo ? 'tudo' : 'totais'); } catch (e) { /* ok */ }
  /* navegador sem localStorage: marca um por um */
  if (LOTES_UI._draft) LOTES_UI._draft.groups.forEach(function (g) { LOTES_UI._rascAberto[g.group.key] = !!tudo; });
  LOTES_UI.rascRefilos().forEach(function (g) { LOTES_UI._rascAberto[g.key] = !!tudo; });
  LOTES_UI.rascAplica();
};
LOTES_UI.rascAbre = function (k) {
  const abrir = !LOTES_UI.rascEstaAberto(k);
  LOTES_UI._rascAberto[k] = abrir;
  LOTES_UI.rascAplica();
  if (!abrir) return;
  const el = Array.prototype.find.call(document.querySelectorAll('#plano-resultado [data-rasc-mat]'), function (x) { return x.dataset.rascMat === k; });
  if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

/* REFILOS DOS DUPLADOS no rascunho (21/12, Matt: "quero ver o plano de corte só
   dos refilos do duplado, igual como se fosse chapa, porém escrito duplados").
   Um grupo por cor; cada bloco colado = uma chapa. Fora do Total: não gastam
   chapa nova e as peças já contam como as 2 chapas a colar. */
LOTES_UI.rascRefilos = function () {
  const st = LOTES_UI._state, dup = st && st.dup;
  if (!dup || !dup.params || !(dup.lista || []).length) return [];
  const porId = {}, map = {};
  ((st.batch && st.batch._pieces) || []).forEach(function (p) { porId[p.id] = p; });
  dup.lista.forEach(function (x) {
    const row = porId[x.final_piece_id];
    const sh = row && x.status === 'producao' ? DUPLADOS.chapaRefilo(x, row) : null;
    if (!sh) return;
    const k = 'refilo|' + x.color_id;
    const irma = (st.groups || []).find(function (g) { return g.color_id === x.color_id; });
    (map[k] = map[k] || { key: k, color_name: x.color_name || row.color_name || '', color: irma && irma.color, espessura_mm: row.espessura_mm, itens: [] }).itens.push({ d: x, row: row, sh: sh });
  });
  return Object.keys(map).map(function (k) {
    const g = map[k];
    g.viradas = 0;
    g.itens.forEach(function (it) { try { g.viradas += (SIMCORTE.passos(it.sh, dup.params).passos.slice(-1)[0] || {}).viradas || 0; } catch (e) { /* sem simulador */ } });
    return g;
  });
};
LOTES_UI.rascRefilosHtml = function (grupos) {
  const params = LOTES_UI._state && LOTES_UI._state.dup && LOTES_UI._state.dup.params;
  return grupos.map(function (g) {
    const refW = Math.max(2750, g.itens.reduce(function (m, it) { return Math.max(m, it.sh.width); }, 0));
    return '<div data-rasc-mat="' + UI.esc(g.key) + '"' + (LOTES_UI.rascEstaAberto(g.key) ? '' : ' style="display:none"') + '>' +
      UI.panel('🧱 Duplados · ' + g.color_name + ' · ' + LOTES_UI.esp(g.espessura_mm) + ' mm',
        '<div class="erp-small erp-muted" style="margin:-4px 0 14px">Refilo depois de colar: 10 mm de cada lado. Todos os blocos da cor vão numa pasta só, um por chapa. A etiqueta final sai na máquina nesse corte.</div>' +
        g.itens.map(function (it) {
          const idx = (typeof SIMCORTE !== 'undefined') ? SIMCORTE.registrar(it.sh, params, 'Duplado ' + it.d.code + ' — ' + g.color_name) : -1;
          return '<div style="margin-bottom:18px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px">' +
              '<div class="erp-strong erp-small">Duplado ' + UI.esc(it.d.code) + ' — ' + LOTES_UI.corQuadro(g.color, 28) + ' ' + UI.esc(g.color_name) + ' · ' +
                (it.d.origem === 'estoque' ? UI.pill('bloco do estoque', 'erp-pill-ok') : '2 chapas coladas') +
                ' <span class="erp-muted">' + LOTES_UI.mm(it.sh.width) + ' × ' + LOTES_UI.mm(it.sh.height) + ' × ' + LOTES_UI.esp(g.espessura_mm) + ' mm</span></div>' +
              '<div class="erp-small erp-muted">1 peça · final ' + LOTES_UI.mm(it.row.comprimento_mm) + ' × ' + LOTES_UI.mm(it.row.largura_mm) + ' · aproveitamento ' + LOTES_UI.pct(it.sh.usedPct * 100) +
                (idx >= 0 ? ' <button type="button" class="erp-btn-secondary erp-btn-sm" onclick="SIMCORTE.abrir(' + idx + ')" title="Mostra o corte passo a passo, na ordem da máquina">▶ Simular corte</button>' : '') + '</div>' +
            '</div>' +
            '<div' + (idx >= 0 ? ' style="cursor:pointer" title="Clique para simular o corte" onclick="SIMCORTE.clique(event, ' + idx + ')"' : '') + '>' +
              NESTING.sheetSVG(it.sh, params, { refWidth: refW }) + '</div></div>';
        }).join('')) + '</div>';
  }).join('');
};

LOTES_UI.rascTotaisHtml = function (draft, refilos) {
  const n = function (v) { return '<td class="erp-num">' + v + '</td>'; };
  const t = { pecas: 0, novas: 0, planos: 0, viradas: 0, usados: 0, gerados: 0, area: 0, used: 0, sobra: 0 };
  const rows = draft.groups.map(function (g) {
    const s = g.result.summary;
    const planos = s.sheets_new + s.offcuts_used - (s.stacks || 0);
    const e = LOTES_UI.rascEstoque(draft, g);
    t.pecas += s.pieces_placed; t.novas += s.sheets_new; t.planos += planos; t.viradas += s.turns || 0;
    t.usados += s.offcuts_used; t.gerados += s.offcuts_generated;
    t.area += s.total_area_mm2; t.used += s.used_area_mm2; t.sobra += s.offcut_area_mm2 || 0;
    const k = UI.esc(g.group.key);
    return '<tr style="cursor:pointer" data-k="' + k + '" onclick="LOTES_UI.rascAbre(this.dataset.k)" title="Abrir ou fechar as chapas deste material">' +
      '<td><span data-rasc-seta="' + k + '" style="display:inline-block;width:16px;color:#7c766c">' + (LOTES_UI.rascEstaAberto(g.group.key) ? '▾' : '▸') + '</span>' +
        (g.group.duplada ? '<b style="color:#8a6d1f">🧩 DUPLADAS ·</b> ' : '') +
        LOTES_UI.corQuadro(g.group.color, 34) + ' <span style="margin-left:6px">' + UI.esc(g.group.color_name) + '</span></td>' +
      n(LOTES_UI.esp(g.group.espessura_mm)) +
      n(s.pieces_placed + (s.pieces_unplaced ? ' ' + UI.pill(s.pieces_unplaced + ' sem lugar', 'erp-pill-danger') : '')) +
      '<td>' + UI.esc(g.sheetSize.name) + '</td>' +
      n('<b>' + s.sheets_new + '</b>') +
      n(!e.lido ? '<span class="erp-muted">—</span>' : e.linha ? e.qtd : '<span class="erp-muted erp-xs">sem cadastro</span>') +
      n(LOTES_UI.rascFicaHtml(e)) +
      n(s.offcuts_used) + n(planos) + n(s.turns || 0) +
      n(LOTES_UI.pct((s.waste_net_pct || 0) * 100)) + n(s.offcuts_generated) + '</tr>';
  }).join('');
  const perda = t.area > 0 ? Math.max(0, (t.area - t.used - t.sobra) / t.area) * 100 : 0;
  return UI.panel('Totais por material',
    '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:0 18px 12px">' +
      '<button type="button" class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.rascVer(false)">Só os totais</button>' +
      '<button type="button" class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.rascVer(true)">Mostrar todas as chapas</button>' +
      '<span class="erp-muted erp-small">Clique num material para ver só as chapas dele.</span></div>' +
    '<div style="overflow-x:auto"><table class="erp-table"><thead><tr><th>Material</th><th class="erp-num">Esp. (mm)</th><th class="erp-num">Peças</th>' +
      '<th>Chapa</th><th class="erp-num">Chapas novas</th><th class="erp-num">Em estoque</th><th class="erp-num">Fica</th>' +
      '<th class="erp-num">Retalhos usados</th><th class="erp-num">Planos de corte</th><th class="erp-num">Viradas</th>' +
      '<th class="erp-num">Perda real</th><th class="erp-num">Retalhos gerados</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot>' + (draft.groups.length > 1
        ? '<tr style="font-weight:700;border-top:2px solid #d9d4c8"><td>Total</td><td></td>' + n(t.pecas) + '<td></td>' + n(t.novas) + '<td></td><td></td>' +
          n(t.usados) + n(t.planos) + n(t.viradas) + n(LOTES_UI.pct(perda)) + n(t.gerados) + '</tr>' : '') +
        (refilos || []).map(function (g) {
          const k = UI.esc(g.key), traco = n('<span class="erp-muted">—</span>');
          return '<tr style="cursor:pointer;background:#fffdf5" data-k="' + k + '" onclick="LOTES_UI.rascAbre(this.dataset.k)" title="Abrir ou fechar os refilos. Não entram no Total: não gastam chapa nova.">' +
            '<td><span data-rasc-seta="' + k + '" style="display:inline-block;width:16px;color:#7c766c">' + (LOTES_UI.rascEstaAberto(g.key) ? '▾' : '▸') + '</span>' +
              LOTES_UI.corQuadro(g.color, 34) + ' <span style="margin-left:6px"><b style="color:#8a6d1f">DUPLADOS</b> · ' + UI.esc(g.color_name) + '</span></td>' +
            n(LOTES_UI.esp(g.espessura_mm)) + n(g.itens.length) + '<td>refilo 10 mm</td>' + traco + traco + traco + traco + n(g.itens.length) + n(g.viradas || '—') + traco + traco + '</tr>';
        }).join('') + '</tfoot>' +
    '</table></div>', true);
};

LOTES_UI.planNew = function (params, d) {
  if (!d.batch) return UI.errorBox('Lote não encontrado', '');
  const b = d.batch;
  LOTES_UI._state = { batch: b, groups: d.groups, sizes: d.sizes, paramList: d.paramList, estoque: d.estoque, dup: d.dup };
  LOTES_UI._draft = null;

  /* Painel 1 1/2" duplado (385): a peça FINAL não entra no nesting — sai no
     plano do refilo, um por duplado (erp/js/duplados.js). As 2 flatbords dela
     (source manual, duplado_role 'blank') entram normal no grupo da cor. */
  const usable = d.groups.filter(function (g) { return g.color_id && !g.duplado39; });
  const dup39 = d.groups.filter(function (g) { return g.duplado39; });
  /* cada tamanho com o estoque DAQUELA cor (21/12) */
  const sizeOptionsDe = function (g, def) {
    return d.sizes.map(function (s) {
      const e = LOTES_UI.chapaEstoque(g.color_id, s.id);
      return '<option value="' + s.id + '"' + (s.id === def ? ' selected' : '') + '>' + UI.esc(s.name) + ' — ' + LOTES_UI.mm(s.width_mm) + ' × ' + LOTES_UI.mm(s.height_mm) + ' mm' +
        (e.linha ? ' · ' + e.qtd + ' em estoque' : '') + '</option>';
    }).join('');
  };

  const groupRows = usable.map(function (g) {
    const def = g.color && g.color.default_sheet_size_id ? g.color.default_sheet_size_id : '';
    const opts = sizeOptionsDe(g, def);
    return '<tr>' +
      '<td><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" class="plano-grupo" value="' + g.key + '"' + (g._planoTodo || g.duplada || g.barra ? '' : ' checked') + '> ' +
        (g.duplada ? '<b style="color:#8a6d1f">🧩 DUPLADAS ·</b> ' : '') + (g.barra ? '<b style="color:#1f5f8a">📏 COUNTERTOP ·</b> ' : '') + LOTES_UI.corQuadro(g.color, 46) + '<span>' + UI.esc(g.color_name) + '</span></label>' +
        (g.barra ? '<div class="erp-xs" style="color:#1f5f8a;margin-left:26px">plano especial: só corte de comprimento na barra (sem refile) — gere sozinho, num plano separado</div>' : '') +
        (g.color && g.color.is_special ? '<div style="margin-left:26px">' + LOTES_UI.especialHtml(g) + '</div>' : '') +
        (g.duplada && !g._planoTodo ? '<div class="erp-xs" style="color:#8a6d1f;margin-left:26px">peças coladas — marque só se for cortar agora (saem em chapa própria)</div>' : '') +
        (g._planoTodo ? '<div class="erp-xs" style="color:#2f6b3d;font-weight:700;margin-left:26px">✓ já no plano ' + UI.esc(g._planos.join(', ')) + '</div>'
          : g._planoParte ? '<div class="erp-xs" style="color:#b45309;font-weight:700;margin-left:26px">só as peças que faltam — o resto já está no plano ' + UI.esc(g._planos.join(', ')) + '</div>' : '') + '</td>' +
      '<td class="erp-num">' + LOTES_UI.esp(g.espessura_mm) + '</td>' +
      '<td class="erp-num">' + g.qty + '</td>' +
      '<td class="erp-num">' + LOTES_UI.m2(g.area_m2) + '</td>' +
      '<td>' + (g.offcuts.length
        ? UI.pill(g.offcuts.length + ' no estoque', 'erp-pill-ok')
        : '<span class="erp-muted erp-xs">nenhum</span>') + '</td>' +
      '<td><select class="plano-chapa" data-key="' + g.key + '">' +
        (opts ? opts : '<option value="">(cadastre tamanhos de chapa no admin)</option>') + '</select>' +
        (function () {
          const tem = d.sizes.filter(function (s) { return LOTES_UI.chapaEstoque(g.color_id, s.id).linha; });
          return '<div class="erp-xs erp-muted">' + (!d.estoque ? 'estoque não lido'
            : tem.length ? 'Estoque: ' + tem.map(function (s) { return UI.esc(s.name) + ' <b>' + LOTES_UI.chapaEstoque(g.color_id, s.id).qtd + '</b>'; }).join(' · ')
            : 'sem estoque cadastrado para esta cor') + '</div>';
        })() +
        (def ? '' : '<div class="erp-xs erp-muted">esta cor não tem chapa padrão — escolha na mão</div>') + '</td>' +
      '</tr>';
  }).join('');

  const semCor = d.groups.filter(function (g) { return !g.color_id; });

  return UI.crumb([{ label: 'Lotes', href: '#/lotes' }, { label: b.code, href: '#/lotes/' + b.id }, { label: 'Gerar plano' }]) +
    UI.head('Gerar plano de corte — ' + b.code,
      'Gerar não mexe em nada: é rascunho na tela. O estoque de retalho só muda quando você clicar em Salvar.') +
    '<div id="lotes-toast" style="display:none"></div>' +
    (semCor.length ? '<div class="erp-error"><div class="erp-error-title">' + semCor.length +
      ' grupo(s) sem cor ficam de fora</div><div class="erp-error-detail">Sem cor não dá pra saber a chapa. ' +
      'Volte no lote e corrija a peça, ou siga sem ela.</div></div>' : '') +
    (dup39.length ? '<div class="erp-note" style="margin:10px 0">🧱 <b>Painel 1 1/2" duplado</b>: ' +
      dup39.reduce(function (n, g) { return n + g.qty; }, 0) + ' peça(s) final(is) — ' +
      (d.dup && d.dup.lista.length ? '<b>' + d.dup.lista.filter(function (x) { return x.origem === 'estoque'; }).length + '</b> com bloco pronto do estoque (não entram no corte, só refilo) e <b>' +
        d.dup.lista.filter(function (x) { return x.origem !== 'estoque'; }).length + '</b> para cortar: as 2 flatbords de cada já estão na lista da cor. ' : '') +
      'Ao salvar o plano sai o refilo (10 mm de cada lado, uma pasta por cor) com a etiqueta final de cada um.</div>' : '') +
    (d.dup && d.dup.erro ? '<div class="erp-error"><div class="erp-error-title">Não consegui preparar os duplados</div><div class="erp-error-detail">' + UI.esc(d.dup.erro) + '</div></div>' : '') +
    (d.dup && d.dup.res && d.dup.res.avisos.length ? '<div class="erp-error"><div class="erp-error-title">Duplados sem par</div><div class="erp-error-detail">' + d.dup.res.avisos.map(UI.esc).join('<br>') + '</div></div>' : '') +
    LOTES_UI.paramsPanel(d.paramList) +
    UI.panel('Materiais deste lote',
      '<table class="erp-table"><thead><tr><th>Cor</th><th class="erp-num">Esp. (mm)</th><th class="erp-num">Peças</th>' +
      '<th class="erp-num">Área</th><th>Retalhos</th><th style="width:280px">Chapa nova a usar</th></tr></thead><tbody>' +
      (groupRows || '<tr><td colspan="6"><div class="erp-empty">Nenhum material utilizável neste lote.</div></td></tr>') +
      '</tbody></table>', true) +
    (d.dup && d.dup.lista.length
      ? UI.panel('🧱 Duplados — refilo de 10 mm e etiqueta final',
          (d.dup.lista.some(function (x) { return x.origem === 'estoque' && !x.plan_id && x.status === 'producao'; })
            ? '<div style="margin-bottom:8px"><button class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.refilosDoEstoque(\'' + b.id + '\', this)">Gerar agora o refilo dos que vieram do estoque</button></div>' : '') +
          DUPLADOS.listaHtml(d.dup.lista, b)) : '') +
    '<div style="display:flex;gap:8px;margin:14px 0">' +
      '<button id="plano-gerar-btn" onclick="LOTES_UI.gerarPlano(this)">Gerar plano</button>' +
      '<a class="erp-btn erp-btn-secondary" href="#/lotes/' + b.id + '">Voltar ao lote</a>' +
    '</div>' +
    '<div id="plano-resultado"></div>';
};

/* Painel de parâmetros: carrega um perfil salvo e deixa ajustar na hora sem
   alterar o perfil. O que roda é sempre o que está na tela — e é isso que vai
   pra params_snapshot do plano salvo. */
LOTES_UI.paramsPanel = function (paramList) {
  const opts = paramList.map(function (p) {
    return '<option value="' + p.id + '"' + (p.is_default ? ' selected' : '') + '>' + UI.esc(p.name) + (p.is_default ? ' (padrão)' : '') + '</option>';
  }).join('');
  const def = paramList.find(function (p) { return p.is_default; }) || paramList[0] || LOTES.PARAM_DEFAULTS;

  const num = function (id, label, val, step) {
    return '<label class="erp-field"><span>' + label + '</span>' +
      '<input type="number" id="' + id + '" value="' + (val != null ? val : 0) + '" step="' + (step || 1) + '" min="0"></label>';
  };
  const chk = function (id, label, val) {
    return '<label style="display:flex;gap:8px;align-items:center;padding:6px 0">' +
      '<input type="checkbox" id="' + id + '"' + (val ? ' checked' : '') + '> <span class="erp-small">' + label + '</span></label>';
  };

  return UI.panel('Parâmetros do corte',
    '<div class="erp-toolbar">' +
      '<select id="par-perfil" onchange="LOTES_UI.aplicarPerfil()">' + (opts || '<option value="">(sem perfil)</option>') + '</select>' +
      '<a class="erp-btn erp-btn-secondary erp-btn-sm" href="#/parametros-corte">Editar perfis</a>' +
      '<span class="erp-muted erp-small">Ajustar aqui vale só para esta geração — o perfil salvo não muda.</span>' +
    '</div>' +
    '<div class="erp-grid erp-grid-4" style="margin-top:10px">' +
      num('par-kerf', 'Serra / kerf (mm)', def.kerf_mm, 0.1) +
      num('par-tl', 'Refile esquerda (mm)', def.trim_left_mm) +
      num('par-tr', 'Refile direita (mm)', def.trim_right_mm) +
      num('par-tt', 'Refile topo (mm)', def.trim_top_mm) +
      num('par-tb', 'Refile base (mm)', def.trim_bottom_mm) +
      num('par-tret', 'Refile do retalho (mm)', def.trim_retalho_mm != null ? def.trim_retalho_mm : NESTING.RETALHO_TRIM_DEFAULT_MM) +
      num('par-minw', 'Retalho mín. — lado maior (mm)', def.min_offcut_width_mm) +
      num('par-minh', 'Retalho mín. — lado menor (mm)', def.min_offcut_height_mm) +
      '<label class="erp-field"><span>Prioridade do retalho</span><select id="par-prio">' +
        '<option value="menor_primeiro">Menor primeiro (gasta a sobra pequena)</option>' +
        '<option value="maior_primeiro">Maior primeiro</option>' +
        '<option value="mais_antigo">Mais antigo primeiro</option>' +
      '</select></label>' +
      '<label class="erp-field"><span>Estratégia</span><select id="par-strat">' +
        '<option value="guilhotina">Guilhotina — a seccionadora corta</option>' +
        '<option value="maxrects">MaxRects — aproveita mais, corte não passante</option>' +
      '</select></label>' +
      '<label class="erp-field"><span>Primeiro corte</span><select id="par-firstcut">' +
        '<option value="auto">Automático</option>' +
        '<option value="horizontal">Horizontal (transversal)</option>' +
        '<option value="vertical">Vertical (longitudinal)</option>' +
      '</select></label>' +
      // Empilhamento (pedido do Matt, 21/09-15): "material" só empilha
      // quando não custa chapa; "empilhar" aceita até 1 chapa a mais por
      // material pra fechar mais pilhas (ver NESTING._solveStacked). Só
      // desta geração — não é campo do perfil salvo.
      '<label class="erp-field"><span>Empilhamento (2 chapas)</span><select id="par-stack">' +
        '<option value="material">Empilhar só quando não gasta chapa a mais</option>' +
        '<option value="nenhum">Aproveitar melhor a chapa — 1 a 1, sem empilhar</option>' +
        '<option value="empilhar">Empilhar mais — aceita até 1 chapa a mais</option>' +
      '</select></label>' +
    '</div>' +
    '<div class="erp-grid erp-grid-3" style="margin-top:6px">' +
      chk('par-rot', 'Permitir girar a peça 90°', def.allow_rotation) +
      chk('par-veio', 'Respeitar veio (peça com veio nunca gira)', def.respect_grain) +
      chk('par-retalho', 'Usar retalhos do estoque antes de chapa nova', def.use_offcuts) +
    '</div>' +
    '<div class="erp-grid erp-grid-3" style="margin-top:6px">' +
      // Pedido do Matt (21/09-19): "aproveitamento melhor com cálculo mais
      // demorado" — ver NESTING._solve (deep_search). Só desta geração.
      chk('par-deep', 'Cálculo demorado — testa muito mais combinações (20 a 60 s)', false) +
      // Pedido do Matt (22/09-4): retalho pequeno só se não custar virada.
      '<label class="erp-field"><span>Retalho grande a partir de (m²)</span>' +
        '<input id="par-bigofc" type="number" step="0.1" min="0" value="1" title="Abaixo disso o retalho só é guardado se não custar nenhuma virada a mais — senão a máquina passa reto."></label>' +
    '</div>' +
    '<div class="erp-note" style="margin-top:6px">O <span class="erp-strong">kerf</span> é a espessura do disco: ' +
      'ele some da chapa a cada corte. O <span class="erp-strong">refile</span> é a borda que você descarta antes de começar. ' +
      'Errar esses dois pra menos é o motivo mais comum de faltar 2 mm na última peça da chapa.</div>');
};

/* <select> não aceita valor selecionado por atributo quando o HTML é montado
   por concatenação sem saber o valor de antemão — e innerHTML não executa
   <script>. Então o roteador chama isto DEPOIS de escrever a tela (rota com
   `after`). Sem esse passo os três selects abrem sempre na primeira opção,
   ignorando o perfil. */
LOTES_UI.afterPlanNew = function () {
  const st = LOTES_UI._state;
  if (!st) return;
  const def = (st.paramList || []).find(function (p) { return p.is_default; }) || (st.paramList || [])[0] || LOTES.PARAM_DEFAULTS;
  const set = function (id, v) { const el = document.getElementById(id); if (el && v != null) el.value = v; };
  set('par-strat', def.strategy);
  set('par-firstcut', def.first_cut);
  set('par-prio', def.offcut_priority);
};

LOTES_UI.aplicarPerfil = async function () {
  const id = document.getElementById('par-perfil').value;
  if (!id) return;
  const p = (LOTES_UI._state.paramList || []).find(function (x) { return x.id === id; });
  if (!p) return;
  const set = function (elId, v) { const el = document.getElementById(elId); if (el) el.value = v; };
  const chk = function (elId, v) { const el = document.getElementById(elId); if (el) el.checked = !!v; };
  set('par-kerf', p.kerf_mm); set('par-tl', p.trim_left_mm); set('par-tr', p.trim_right_mm);
  set('par-tt', p.trim_top_mm); set('par-tb', p.trim_bottom_mm);
  set('par-tret', p.trim_retalho_mm != null ? p.trim_retalho_mm : NESTING.RETALHO_TRIM_DEFAULT_MM);
  set('par-minw', p.min_offcut_width_mm); set('par-minh', p.min_offcut_height_mm);
  set('par-prio', p.offcut_priority); set('par-strat', p.strategy); set('par-firstcut', p.first_cut);
  chk('par-rot', p.allow_rotation); chk('par-veio', p.respect_grain); chk('par-retalho', p.use_offcuts);
};

LOTES_UI.readParams = function () {
  const n = function (id) { const el = document.getElementById(id); return el ? Number(el.value) || 0 : 0; };
  const v = function (id) { const el = document.getElementById(id); return el ? el.value : ''; };
  const c = function (id) { const el = document.getElementById(id); return el ? el.checked : false; };
  const perfilId = v('par-perfil') || null;
  const perfil = (LOTES_UI._state.paramList || []).find(function (x) { return x.id === perfilId; });
  return {
    id: perfilId,
    name: perfil ? perfil.name : 'Ajuste manual',
    kerf_mm: n('par-kerf'),
    trim_left_mm: n('par-tl'), trim_right_mm: n('par-tr'),
    trim_top_mm: n('par-tt'), trim_bottom_mm: n('par-tb'),
    trim_retalho_mm: n('par-tret'),
    min_offcut_width_mm: n('par-minw'), min_offcut_height_mm: n('par-minh'),
    offcut_priority: v('par-prio'), strategy: v('par-strat'), first_cut: v('par-firstcut'),
    stack_mode: v('par-stack') || 'material',
    deep_search: c('par-deep'),
    offcut_big_m2: n('par-bigofc') || 1,
    allow_rotation: c('par-rot'), respect_grain: c('par-veio'), use_offcuts: c('par-retalho'),
    label_prefix: perfil ? perfil.label_prefix : 'PC'
  };
};

/* OTIMIZAÇÃO FORA DA TELA (30/11, Matt: "durante a geração do plano deu uma
   mensagem e saiu, e o botão ficou aguardando, acho que travou"). O NESTING.run
   rodava na tela; com "Cálculo demorado" × 3 modos × várias cores a página
   ficava minutos sem responder e o Chrome oferecia "Sair da página". Agora roda
   num Web Worker (nesting.js é cálculo puro); a tela continua viva e o botão
   mostra o andamento. Worker falhou = roda na tela como antes. */
LOTES_UI._nestWorker = null;
LOTES_UI.nestRun = function (opts) {
  const naTela = function () { return new Promise(function (res, rej) { setTimeout(function () { try { res(NESTING.run(opts)); } catch (e) { rej(e); } }, 30); }); };
  try {
    if (!LOTES_UI._nestWorker) {
      if (typeof Worker === 'undefined' || LOTES_UI._nestSemWorker) return naTela();
      const sc = Array.prototype.slice.call(document.scripts).find(function (x) { return /\/nesting\.js/.test(x.src || ''); });
      if (!sc) return naTela();
      const code = 'importScripts(' + JSON.stringify(sc.src) + ');' +
        'onmessage=function(e){try{postMessage({id:e.data.id,r:NESTING.run(e.data.o)});}catch(err){postMessage({id:e.data.id,err:String(err&&err.message||err)});}};';
      LOTES_UI._nestWorker = new Worker(URL.createObjectURL(new Blob([code], { type: 'application/javascript' })));
      LOTES_UI._nestSeq = 0;
    }
  } catch (e) { LOTES_UI._nestSemWorker = true; return naTela(); }
  const w = LOTES_UI._nestWorker;
  const id = ++LOTES_UI._nestSeq;
  return new Promise(function (res, rej) {
    const fim = function () { w.removeEventListener('message', ok); w.removeEventListener('error', erro); };
    const ok = function (e) { if (!e.data || e.data.id !== id) return; fim(); if (e.data.err) rej(new Error(e.data.err)); else res(e.data.r); };
    const erro = function (e) { fim(); try { e.preventDefault(); } catch (x) { /* ok */ } LOTES_UI._nestWorker = null; LOTES_UI._nestSemWorker = true; try { w.terminate(); } catch (x) { /* ok */ } naTela().then(res, rej); };
    w.addEventListener('message', ok); w.addEventListener('error', erro);
    try { w.postMessage({ id: id, o: opts }); } catch (e) { fim(); naTela().then(res, rej); }
  });
};

LOTES_UI.gerarPlano = async function (btn) {
  const st = LOTES_UI._state;
  if (!st) return;
  let params = LOTES_UI.readParams();
  const picked = {};
  document.querySelectorAll('.plano-grupo:checked').forEach(function (c) { picked[c.value] = true; });
  const sizeByKey = {};
  document.querySelectorAll('.plano-chapa').forEach(function (s) { sizeByKey[s.dataset.key] = s.value; });

  const groups = st.groups.filter(function (g) { return g.color_id && picked[g.key]; });
  if (!groups.length) { LOTES_UI.toast('Marque pelo menos um material.', true); return; }
  /* MELAMINE COUNTERTOP (migration 388): o plano das barras é ESPECIAL (só
     corte de comprimento) — sai num plano próprio, nunca junto das chapas. */
  if (groups.some(function (g) { return g.barra; }) && groups.some(function (g) { return !g.barra; })) {
    LOTES_UI.toast('O countertop sai num plano especial separado — gere ele sozinho (desmarque as chapas).', true);
    return;
  }
  /* Plano só de barras: sem refile em volta (a barra já vem acabada; a
     largura 648 = profundidade da peça), só corte de comprimento, sem girar,
     sem empilhar. Etiqueta, apontar, embalagem e retalho de barra seguem o
     plano de sempre. */
  if (groups.every(function (g) { return g.barra; })) {
    params = Object.assign({}, params, {
      trim_left_mm: 0, trim_right_mm: 0, trim_top_mm: 0, trim_bottom_mm: 0,
      allow_rotation: true, stack_mode: 'nenhum', deep_search: false,   // girar = só encaixar 648 na largura da barra (cor sem veio)
      name: (params.name || '') + ' · barra countertop (só comprimento)'
    });
  }

  LOTES_UI.busy(btn, true, 'Otimizando…');
  /* Trava a tela com barra (01/12, UI.trava): uma etapa por material, peso =
     nº de peças; dentro dela os 3 modos de empilhamento. */
  const trava = UI.trava('Gerando plano de corte', groups.map(function (g, i) {
    const n = (g.rows || []).reduce(function (s, r) { return s + (Number(r.quantity) || 1); }, 0);
    return { k: 'g' + i, label: g.color_name, peso: Math.max(1, n), seg: Math.max(4, n * 0.15) };
  }));
  const out = [];
  const warnings = [];
  try {
    /* saldo de agora, não o de quando a tela abriu */
    st.estoque = await LOTES.sheetStock().catch(function () { return st.estoque; });
    LOTES_UI._rascAberto = {};
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      trava.etapa('g' + i, 'Otimizando ' + g.color_name + ' · ' + LOTES_UI.esp(g.espessura_mm) + ' mm…');
      const size = st.sizes.find(function (s) { return s.id === sizeByKey[g.key]; });
      if (!size) { warnings.push(g.color_name + ' ' + g.espessura_mm + 'mm: sem tamanho de chapa escolhido — pulado.'); continue; }

      const pieces = LOTES.expandForNesting(g.rows);
      /* Peça maior que a chapa é erro de cadastro, não de otimização. Avisa
         com nome e medida em vez de gerar plano com peça cortada errado. */
      const tooBig = pieces.filter(function (p) { return !NESTING.pieceFitsSheet(p, size.width_mm, size.height_mm, params); });
      if (tooBig.length) {
        const names = Array.from(new Set(tooBig.map(function (p) { return p.label + ' (' + Math.round(p.w) + '×' + Math.round(p.h) + ')'; })));
        warnings.push(g.color_name + ' ' + g.espessura_mm + 'mm: ' + tooBig.length +
          ' peça(s) não cabem na chapa ' + size.name + ' nem depois do refile — ' + names.slice(0, 4).join(', ') +
          (names.length > 4 ? '…' : '') + '. Ficaram de fora.');
      }
      const ok = pieces.filter(function (p) { return NESTING.pieceFitsSheet(p, size.width_mm, size.height_mm, params); });
      if (!ok.length) continue;

      const offcuts = params.use_offcuts
        ? (await LOTES.availableOffcutsFor(g.color_id, g.espessura_mm, params.offcut_priority)).map(function (o) {
            return { id: o.id, code: o.code, w: Number(o.width_mm), h: Number(o.height_mm), location: o.location };
          })
        : [];

      const newSheet = { sheet_size_id: size.id, name: size.name, w: Number(size.width_mm), h: Number(size.height_mm) };
      const modos = ['material', 'empilhar', 'nenhum'];
      const passo = function (k) {
        if (btn) btn.textContent = 'Otimizando ' + g.color_name + ' (' + (i + 1) + '/' + groups.length + ') · ' + (k + 1) + '/3…';
        trava.msg('Otimizando ' + g.color_name + ' · ' + LOTES_UI.esp(g.espessura_mm) + ' mm — comparação ' + (k + 1) + ' de 3…');
        trava.parcial(k / 3);
      };
      passo(0);
      const result = await LOTES_UI.nestRun({ pieces: ok, offcutBins: offcuts, newSheet: newSheet, params: params });
      /* Comparativo dos 3 modos de empilhamento (pedido do Matt, 21/09-16:
         "quantos planos a menos" — plano = padrão de corte = ciclo de
         máquina; pilha de 2 chapas conta 1). Roda os outros dois modos só
         pra mostrar os números; o rascunho continua sendo o do modo
         escolhido. */
      const compare = {};
      let nPasso = 1;
      for (const mode of modos) {
        let r = result;
        if (mode !== (params.stack_mode || 'material')) { passo(nPasso++); r = await LOTES_UI.nestRun({ pieces: ok, offcutBins: offcuts, newSheet: newSheet, params: Object.assign({}, params, { stack_mode: mode }) }); }
        compare[mode] = {
          result: r,
          /* "chapas" = só chapa INTEIRA nova (pedido do Matt, 16/10: retalho
             não é chapa, já aparece em "retalhos usados"). Os planos de corte
             continuam contando retalho — cada retalho é 1 ciclo de máquina. */
          sheets: r.summary.sheets_new,
          sheets_new: r.summary.sheets_new,
          stacks: r.summary.stacks,
          patterns: r.summary.sheets_new + r.summary.offcuts_used - r.summary.stacks,
          cuts: r.summary.cuts || 0,
          turns: r.summary.turns || 0,
          waste_pct: r.summary.waste_pct,
          waste_net_pct: r.summary.waste_net_pct || 0,
          used_area: r.summary.used_area_mm2, total_area: r.summary.total_area_mm2,
          offcut_area: r.summary.offcut_area_mm2 || 0,
          offcuts: r.summary.offcuts_generated || 0,
          offcuts_used: r.summary.offcuts_used || 0
        };
      }
      out.push({ group: g, result: result, sheetSize: size, compare: compare });
    }

    LOTES_UI._draft = { batch: st.batch, params: params, groups: out, warnings: warnings };
    document.getElementById('plano-resultado').innerHTML = LOTES_UI.renderDraft(LOTES_UI._draft);
    window.scrollTo({ top: document.getElementById('plano-resultado').offsetTop - 20, behavior: 'smooth' });
  } catch (err) {
    console.error(err);
    LOTES_UI.toast(LOTES.explainError(err), true);
  } finally {
    trava.fim();
    LOTES_UI.busy(btn, false);
  }
};

// Nomes conforme o Matt entende (21/09-20): "aproveitar melhor" = chapa
// 1 a 1, sem pilha; empilhar de graça e empilhar pagando são os outros dois.
LOTES_UI.STACK_MODE_LABEL = { nenhum: 'Aproveitar melhor a chapa (1 a 1)', material: 'Empilhar só quando não gasta chapa', empilhar: 'Empilhar mais (até 1 chapa a mais)' };
LOTES_UI.STACK_MODES = ['nenhum', 'material', 'empilhar'];

LOTES_UI.renderDraft = function (draft) {
  let sheets = 0, offc = 0, pieces = 0, used = 0, total = 0, novos = 0, novosArea = 0, stacks = 0;
  const zero = function () { return { sheets: 0, patterns: 0, stacks: 0, turns: 0, cuts: 0, used: 0, total: 0, offc: 0, noffc: 0, uoffc: 0 }; };
  const cmp = { material: zero(), empilhar: zero(), nenhum: zero() };
  draft.groups.forEach(function (g) {
    sheets += g.result.summary.sheets_new;
    offc += g.result.summary.offcuts_used;
    pieces += g.result.summary.pieces_placed;
    used += g.result.summary.used_area_mm2;
    total += g.result.summary.total_area_mm2;
    novos += g.result.summary.offcuts_generated;
    stacks += g.result.summary.stacks || 0;
    g.result.sheets.forEach(function (sh) { sh.offcuts.forEach(function (o) { novosArea += o.w * o.h; }); });
    Object.keys(cmp).forEach(function (m) {
      if (g.compare && g.compare[m]) {
        const v = g.compare[m];
        cmp[m].sheets += v.sheets; cmp[m].patterns += v.patterns; cmp[m].stacks += v.stacks || 0; cmp[m].turns += v.turns || 0; cmp[m].cuts += v.cuts || 0;
        cmp[m].used += v.used_area || 0; cmp[m].total += v.total_area || 0; cmp[m].offc += v.offcut_area || 0; cmp[m].noffc += v.offcuts || 0; cmp[m].uoffc += v.offcuts_used || 0;
      }
    });
  });
  const waste = total > 0 ? (1 - used / total) * 100 : 0;
  const totalSheets = sheets + offc;                 // chapas físicas (novas + retalhos)
  const patterns = totalSheets - stacks;             // planos de corte = ciclos de máquina
  const modeNow = draft.params.stack_mode || 'material';
  const pct = function (n, d) { return d > 0 ? LOTES_UI.pct(100 * n / d) : '—'; };
  /* Cartões de decisão (pedido do Matt, 21/09-18: "bem visual pra tomar
     decisão"): um por modo, com planos de corte e chapas em número grande
     e a DIFERENÇA em relação ao modo escolhido (verde = ganha, vermelho =
     paga). O botão troca o rascunho pro outro modo na hora — os 3
     resultados já foram calculados em gerarPlano, não recalcula nada. */
  const comparativo = draft.groups.some(function (g) { return g.compare; })
    ? (function () {
        const base = cmp[modeNow];
        const delta = function (n, unit, goodWhenNegative) {
          if (n === 0) return '<span class="erp-muted">igual</span>';
          const good = goodWhenNegative ? n < 0 : n > 0;
          const txt = (n > 0 ? '+' : '\u2212') + Math.abs(n) + ' ' + unit + (Math.abs(n) === 1 ? '' : 's');
          return '<span style="font-weight:800;color:' + (good ? '#2f6b3d' : '#b23a3a') + '">' + txt + '</span>';
        };
        const cards = LOTES_UI.STACK_MODES.map(function (m) {
          const v = cmp[m];
          const sel = m === modeNow;
          const dPl = v.patterns - base.patterns, dCh = v.sheets - base.sheets;
          return '<div style="border:2px solid ' + (sel ? 'var(--accent)' : '#e3dfd6') + ';border-radius:8px;padding:12px 14px;background:' + (sel ? '#fbf7ee' : '#fff') + '">' +
            '<div class="erp-small" style="font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#7c766c;margin-bottom:8px">' +
              LOTES_UI.STACK_MODE_LABEL[m] + (sel ? ' <span class="erp-pill erp-pill-ok">escolhido</span>' : '') + '</div>' +
            '<div style="display:flex;gap:18px;align-items:flex-end;flex-wrap:wrap">' +
              '<div><div style="font-size:28px;font-weight:800;line-height:1">' + v.patterns + '</div><div class="erp-xs erp-muted">planos de corte<br>(ciclos de máquina)</div></div>' +
              '<div><div style="font-size:28px;font-weight:800;line-height:1">' + v.sheets + '</div><div class="erp-xs erp-muted">chapas<br>(' + (v.stacks || 0) + ' pilha' + (v.stacks === 1 ? '' : 's') + ')</div></div>' +
              '<div><div style="font-size:28px;font-weight:800;line-height:1">' + v.turns + '</div><div class="erp-xs erp-muted">viradas<br>(' + v.cuts + ' cortes)</div></div>' +
              '<div><div style="font-size:28px;font-weight:800;line-height:1">' + LOTES_UI.pct(v.total > 0 ? Math.max(0, (v.total - v.used - v.offc) / v.total) * 100 : 0) + '</div>' +
                '<div class="erp-xs erp-muted">quebra real<br>(bruta ' + LOTES_UI.pct(v.total > 0 ? (1 - v.used / v.total) * 100 : 0) + ')</div></div>' +
              '<div><div style="font-size:28px;font-weight:800;line-height:1">' + v.uoffc + '</div><div class="erp-xs erp-muted">retalhos<br>usados</div></div>' +
              '<div><div style="font-size:28px;font-weight:800;line-height:1">' + v.noffc + '</div><div class="erp-xs erp-muted">retalhos<br>gerados (' + LOTES_UI.m2(v.offc / 1e6) + ')</div></div>' +
            '</div>' +
            // Quebra por material (pedido do Matt, 22/09-5: "coloca quebra
            // pra decidir melhor") — chapas · planos · viradas de cada um.
            (draft.groups.length > 1
              ? '<div class="erp-xs erp-muted" style="margin-top:8px;border-top:1px solid #eae7e0;padding-top:6px">' +
                draft.groups.map(function (g) {
                  const v2 = g.compare && g.compare[m];
                  if (!v2) return '';
                  return '<div><span class="erp-strong">' + UI.esc(g.group.color_name) + ' ' + LOTES_UI.esp(g.group.espessura_mm) + 'mm</span>: ' +
                    v2.sheets + ' chapa' + (v2.sheets === 1 ? '' : 's') + (v2.offcuts_used ? ' (' + v2.offcuts_used + ' retalho' + (v2.offcuts_used === 1 ? '' : 's') + ' usado' + (v2.offcuts_used === 1 ? '' : 's') + ')' : '') + ' · ' + v2.patterns + ' plano' + (v2.patterns === 1 ? '' : 's') +
                    ' · ' + v2.turns + ' virada' + (v2.turns === 1 ? '' : 's') + (v2.stacks ? ' · ' + v2.stacks + ' pilha' + (v2.stacks === 1 ? '' : 's') : '') +
                    ' · quebra ' + LOTES_UI.pct((v2.waste_net_pct || 0) * 100) + ' · ' + (v2.offcuts || 0) + ' retalho' + (v2.offcuts === 1 ? '' : 's') + '</div>';
                }).join('') + '</div>'
              : '') +
            '<div class="erp-small" style="margin-top:10px">' +
              (sel ? '<span class="erp-muted">é o rascunho abaixo</span>'
                   : (function () {
                       const wv = v.total > 0 ? (v.total - v.used - v.offc) / v.total * 100 : 0;
                       const wb = base.total > 0 ? (base.total - base.used - base.offc) / base.total * 100 : 0;
                       const dW = Math.round((wv - wb) * 10) / 10;
                       const dWtxt = dW === 0 ? '<span class="erp-muted">igual</span>'
                         : '<span style="font-weight:800;color:' + (dW < 0 ? '#2f6b3d' : '#b23a3a') + '">' + (dW > 0 ? '+' : '\u2212') + Math.abs(dW).toFixed(1).replace('.', ',') + ' pt quebra</span>';
                       return 'vs. escolhido: ' + delta(dPl, 'plano', true) + ' &nbsp;·&nbsp; ' + delta(dCh, 'chapa', true) + ' &nbsp;·&nbsp; ' + delta(v.turns - base.turns, 'virada', true) + ' &nbsp;·&nbsp; ' + dWtxt +
                         ' &nbsp;·&nbsp; ' + delta(v.uoffc - base.uoffc, 'retalho usado', false) + ' &nbsp;·&nbsp; ' + delta(v.noffc - base.noffc, 'retalho gerado', false);
                     })()) +
            '</div>' +
            (sel ? '' : '<button class="erp-btn-secondary erp-btn-sm" style="margin-top:10px" onclick="LOTES_UI.usarModoEmpilhamento(\'' + m + '\')">Usar este</button>') +
          '</div>';
        }).join('');
        return UI.panel('Empilhar ou aproveitar melhor?',
          '<div class="erp-muted erp-small" style="margin-bottom:10px">Plano de corte = padrão de corte = 1 ciclo da máquina; pilha de 2 chapas iguais conta 1 ciclo. ' +
            'Virada = sub-retângulo que precisa girar pra cortar no outro sentido (pilha conta 1x). ' +
            'Verde é o que você ganha, vermelho o que paga, em relação ao modo escolhido.</div>' +
          '<div class="erp-grid erp-grid-3">' + cards + '</div>');
      })()
    : '';
  const blocks = draft.groups.map(function (g) {
    // Pilhas (empilhamento): detectadas pela geometria, igual ao plano salvo.
    const stacks = NESTING.detectStacks(g.result.sheets.map(function (s, i) { return { s: s, i: i }; }),
      function (o) { return NESTING.sheetSignature(o.s.width, o.s.height, o.s.source, o.s.placed, o.s.offcuts); },
      function (o) { return o.i; });
    // largura da chapa nova do material — retalho desenha na mesma escala
    const refW = Math.max(Number(g.sheetSize && g.sheetSize.width_mm) || 0,
      g.result.sheets.reduce(function (m, x) { return x.source === 'retalho' ? m : Math.max(m, Number(x.width) || 0); }, 0)) || 2750;
    const sheetsHtml = g.result.sheets.map(function (sh, i) {
      const isOff = sh.source === 'retalho';
      const st = stacks.byId[i];
      const stackBadge = (st && st.members.length > 1)
        ? ' ' + UI.pill('empilhada: chapas ' + st.members.map(function (m) { return m + 1; }).join(' + '), 'erp-pill-ok')
        : '';
      // Simulador de corte (10/11): clicar no desenho ou no botão
      const simIdx = (typeof SIMCORTE !== 'undefined') ? SIMCORTE.registrar(sh, draft.params, 'Chapa ' + (i + 1) + ' — ' + g.group.color_name) : -1;
      return '<div style="margin-bottom:18px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px">' +
          // nome do material na frente (17/11, Matt: "coloca o nome da chapa
          // nessa descrição porque ainda me perco quando tem muitos")
          '<div class="erp-strong erp-small">Chapa ' + (i + 1) + ' — ' +
            LOTES_UI.corQuadro(g.group.color, 28) + ' ' + UI.esc(g.group.color_name || '') +
            ' · ' +
            (isOff ? UI.pill('retalho ' + UI.esc(sh.offcut.code), 'erp-pill-ok') : UI.esc(sh.sheet_size_name)) + stackBadge +
            ' <span class="erp-muted">' + LOTES_UI.mm(sh.width) + ' × ' + LOTES_UI.mm(sh.height) + ' mm</span></div>' +
          '<div class="erp-small erp-muted">' + sh.placed.length + ' peças · aproveitamento ' +
            LOTES_UI.pct(sh.usedPct * 100) + ' · ' + sh.offcuts.length + ' sobra(s) aproveitável(is)' +
            (simIdx >= 0 ? ' <button type="button" class="erp-btn-secondary erp-btn-sm" onclick="SIMCORTE.abrir(' + simIdx + ')" title="Mostra o corte passo a passo, na ordem da máquina">▶ Simular corte</button>' : '') + '</div>' +
        '</div>' +
        '<div' + (simIdx >= 0 ? ' style="cursor:pointer" title="Clique para simular o corte" onclick="SIMCORTE.clique(event, ' + simIdx + ')"' : '') + '>' +
        NESTING.sheetSVG(sh, draft.params, { refWidth: refW }) +
        '</div></div>';
    }).join('');
    const est = LOTES_UI.rascEstoque(draft, g);
    return '<div data-rasc-mat="' + UI.esc(g.group.key) + '"' + (LOTES_UI.rascEstaAberto(g.group.key) ? '' : ' style="display:none"') + '>' +
      UI.panel(UI.esc(g.group.color_name) + ' · ' + LOTES_UI.esp(g.group.espessura_mm) + ' mm',
      '<div class="erp-grid erp-grid-4" style="margin-bottom:14px">' +
        UI.kpi('Chapas novas', g.result.summary.sheets_new, UI.esc(g.sheetSize.name) + '<br>' + LOTES_UI.rascEstoqueTxt(est)) +
        UI.kpi('Planos de corte', (g.result.summary.sheets_new + g.result.summary.offcuts_used - (g.result.summary.stacks || 0)),
          (g.result.summary.stacks ? g.result.summary.stacks + ' pilha(s) de 2' : 'sem pilha') +
          (g.compare ? ' · outros modos: ' + LOTES_UI.STACK_MODES.filter(function (m) { return m !== (draft.params.stack_mode || 'material'); })
            .map(function (m) { return LOTES_UI.STACK_MODE_LABEL[m] + ' ' + g.compare[m].sheets + ' ch/' + g.compare[m].patterns + ' pl'; }).join(', ') : '')) +
        UI.kpi('Viradas', g.result.summary.turns || 0, (g.result.summary.cuts || 0) + ' cortes de máquina') +
        UI.kpi('Retalhos usados', g.result.summary.offcuts_used, 'baixados ao salvar') +
        UI.kpi('Peças', g.result.summary.pieces_placed,
          g.result.summary.pieces_unplaced ? '<span class="erp-pill erp-pill-danger">' + g.result.summary.pieces_unplaced + ' sem lugar</span>' : 'todas posicionadas') +
        UI.kpi('Perda real', LOTES_UI.pct((g.result.summary.waste_net_pct || 0) * 100),
          'bruta ' + LOTES_UI.pct(g.result.summary.waste_pct * 100) + ' · ' + g.result.summary.offcuts_generated + ' sobras viram retalho') +
      '</div>' +
      /* Quais retalhos do estoque entraram (pedido do Matt, 22/09-12: "colocar
         aqui os retalhos usados") — código e medida, na ordem das chapas. */
      (function () {
        const usados = g.result.sheets
          .map(function (sh, i) { return { sh: sh, n: i + 1 }; })
          .filter(function (e) { return e.sh.source === 'retalho' && e.sh.offcut; });
        if (!usados.length) return '';
        return '<div class="erp-small" style="margin:-6px 0 14px;display:flex;flex-wrap:wrap;gap:6px;align-items:center">' +
          '<span class="erp-muted">Retalhos usados:</span>' +
          usados.map(function (e) {
            const b = e.sh.offcut;
            return '<span class="erp-pill erp-pill-ok" title="Chapa ' + e.n + ' do plano · ' + e.sh.placed.length + ' peça(s)">' +
              UI.esc(b.code || 'Retalho') + ' ' + LOTES_UI.mm(b.w) + '×' + LOTES_UI.mm(b.h) + ' <span class="erp-muted">(ch. ' + e.n + ')</span></span>';
          }).join('') +
        '</div>';
      })() +
      sheetsHtml) + '</div>';
  }).join('');

  const refilos = LOTES_UI.rascRefilos();
  return '<h2 style="margin:20px 0 10px;font-size:15px">Rascunho do plano</h2>' +
    (draft.warnings.length
      ? '<div class="erp-error"><div class="erp-error-title">Atenção</div><div class="erp-error-detail">' +
        draft.warnings.map(UI.esc).join('<br>') + '</div></div>' : '') +
    (draft.params.strategy === 'maxrects'
      ? '<div class="erp-note"><span class="erp-strong">MaxRects:</span> este layout encaixa peça em vão no meio da chapa. ' +
        'A seccionadora SAMACH não faz esse corte — só corte passante. Use pra comparar aproveitamento, não pra mandar pra máquina.</div>' : '') +
    '<div class="erp-grid erp-grid-4" style="margin-bottom:14px">' +
      UI.kpi('Chapas novas', sheets, 'a consumir do estoque') +
      UI.kpi('Planos de corte', patterns, stacks ? stacks + ' pilha(s) de 2 — ' + totalSheets + ' chapas físicas' : totalSheets + ' chapas, nenhuma empilhada') +
      UI.kpi('Retalhos usados', offc, pct(offc, totalSheets) + ' das chapas do plano') +
      UI.kpi('Retalhos gerados', novos, pct(novosArea, total) + ' da área total') +
    '</div>' +
    '<div class="erp-grid erp-grid-4" style="margin-bottom:14px">' +
      UI.kpi('Peças posicionadas', pieces, 'em ' + totalSheets + ' chapa(s)') +
      UI.kpi('Perda real', LOTES_UI.pct(total > 0 ? Math.max(0, (total - used - novosArea) / total) * 100 : 0),
        'bruta ' + LOTES_UI.pct(waste) + ' — ' + LOTES_UI.m2(novosArea / 1000000) + ' ficam em retalho') +
    '</div>' + comparativo +
    '<div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap">' +
      '<button onclick="LOTES_UI.salvarPlano(this)">Salvar plano (dá baixa nos retalhos)</button>' +
      '<button class="erp-btn-secondary" onclick="document.getElementById(\'plano-resultado\').innerHTML=\'\';LOTES_UI._draft=null">Descartar rascunho</button>' +
    '</div>' + LOTES_UI.rascTotaisHtml(draft, refilos) + blocks + LOTES_UI.rascRefilosHtml(refilos);
};

/* Troca o rascunho pro outro modo de empilhamento (cartões acima) sem
   recalcular: cada grupo já guarda o resultado dos 3 modos em g.compare. */
LOTES_UI.usarModoEmpilhamento = function (mode) {
  const draft = LOTES_UI._draft;
  if (!draft) return;
  draft.groups.forEach(function (g) {
    if (g.compare && g.compare[mode]) g.result = g.compare[mode].result;
  });
  draft.params = Object.assign({}, draft.params, { stack_mode: mode });
  const sel = document.getElementById('par-stack');
  if (sel) sel.value = mode;
  document.getElementById('plano-resultado').innerHTML = LOTES_UI.renderDraft(draft);
};

/* Duplado com bloco do estoque não depende de cortar chapa. */
LOTES_UI.refilosDoEstoque = async function (batchId, btn) {
  if (LOTES_UI._draft && !confirm('O rascunho do plano na tela será descartado. Continuar?')) return;
  LOTES_UI.busy(btn, true, 'Gerando…');
  try {
    const r = await DUPLADOS.gerarRefilos(await LOTES.batch(batchId), true);
    if (r.erros.length) alert(r.erros.join('\n'));
    APP.render();
  } catch (e) { alert(e.message || String(e)); }
  finally { LOTES_UI.busy(btn, false); }
};

LOTES_UI.salvarPlano = async function (btn) {
  const draft = LOTES_UI._draft;
  if (!draft) return;
  LOTES_UI.busy(btn, true, 'Salvando…');
  const nCh = (draft.groups || []).reduce(function (s, g) { return s + ((g.result && g.result.sheets) || []).length; }, 0);
  const trava = UI.trava('Salvando plano de corte', [{ k: 's', label: 'Gravando chapas e peças', peso: 1, seg: Math.max(4, nCh * 0.6) }]);
  trava.etapa('s', nCh + ' chapa(s) — gravando peças, etiquetas e retalhos…');
  try {
    const res = await LOTES.savePlan({
      batchId: draft.batch.id,
      batchCode: draft.batch.code,
      groups: draft.groups,
      params: draft.params
    });
    LOTES_UI._draft = null;
    /* Os avisos de estoque nascem no salvar e a tela seguinte é outra — sem
       guardar, eles se perderiam na navegação. São a única pista de que o
       plano consumiu material que o cadastro não tinha. */
    LOTES_UI._saveWarnings = res.estoqueAvisos || [];
    /* refilo + etiqueta final dos duplados (21/12) — falha aqui não derruba o plano */
    if (typeof DUPLADOS !== 'undefined' && DUPLADOS.temTrabalho(draft.batch)) {
      try {
        const rf = await DUPLADOS.gerarRefilos(await LOTES.batch(draft.batch.id), true);
        if (rf.n) LOTES_UI._saveNota = { n: rf.n, lote: draft.batch.id };
        rf.erros.forEach(function (x) { LOTES_UI._saveWarnings.push(x); });
      } catch (e) { LOTES_UI._saveWarnings.push('Os refilos dos duplados não foram gerados (' + (e.message || e) + '). Use "Gerar planos do refilo" na tela do lote.'); }
    }
    trava.fim();
    location.hash = '#/planos/' + res.plan.id;
  } catch (err) {
    trava.fim();
    console.error(err);
    LOTES_UI.toast(LOTES.explainError(err), true);
    LOTES_UI.busy(btn, false);
  }
};

/* ============================================================
   #/planos/:id — plano salvo
   ============================================================ */
LOTES_UI.planLoad = async function (p) {
  // cores (swatch_hex/texture_url) pro resumo de chapas por material
  const [plan, colors] = await Promise.all([LOTES.plan(p.id), LOTES.colors().catch(function () { return []; })]);
  return { plan: plan, colors: colors };
};

/* Perda REAL do plano salvo: bruta menos a sobra guardada como retalho
   (offcuts_json das chapas) — mesma conta do rascunho (NESTING.run
   waste_net_pct). Em %. */
LOTES_UI.planNetWastePct = function (plan) {
  let total = 0, offc = 0;
  (plan._sheets || []).forEach(function (s) {
    total += Number(s.width_mm) * Number(s.height_mm);
    (s.offcuts_json || []).forEach(function (o) { offc += Number(o.w) * Number(o.h); });
  });
  if (!(total > 0)) return 0;
  return Math.max(0, (total - Number(plan.used_area_mm2) - offc) / total) * 100;
};

LOTES_UI.chapasToggle = function (el) {
  let m = {};
  try { m = JSON.parse(localStorage.getItem('erp_plano_chapas_abertas') || '{}') || {}; } catch (e) { /* ok */ }
  if (el.open) m[el.dataset.k] = true; else delete m[el.dataset.k];
  try { localStorage.setItem('erp_plano_chapas_abertas', JSON.stringify(m)); } catch (e) { /* ok */ }
};
LOTES_UI.chapasTodas = function (abrir, btn) {
  const raiz = (btn && btn.closest && btn.closest('.pl-exp-body')) || document;
  raiz.querySelectorAll('details.erp-chapas-grupo').forEach(function (el) { el.open = !!abrir; LOTES_UI.chapasToggle(el); });
};

LOTES_UI.planView = function (params, d) {
  if (!d.plan) return UI.errorBox('Plano não encontrado', '');
  const plan = d.plan;
  const snap = plan.params_snapshot || {};
  return UI.crumb([{ label: 'Lotes', href: '#/lotes' },
      { label: (plan._batch && plan._batch.code) || 'Lote', href: '#/lotes/' + plan.batch_id },
      { label: 'Plano v' + plan.version }]) +
    UI.head('Plano ' + (plan.code || ('v' + plan.version)),
      'Gerado em ' + UI.date(plan.created_at) + ' com o perfil "' + UI.esc(snap.name || '—') + '". ' +
      'Esta versão é imutável: gerar de novo cria a v' + (plan.version + 1) + ', não sobrescreve esta.',
      '<a class="erp-btn" href="#/planos/' + plan.id + '/etiquetas">Etiquetas</a>' +
      (plan.status === 'salvo'
        ? '<button class="erp-btn-secondary" onclick="LOTES_UI.marcarCortado(\'' + plan.id + '\')">Marcar como cortado</button>' : '')) +
    '<div id="lotes-toast" style="display:none"></div>' +
    LOTES_UI.renderSaveWarnings() +
    LOTES_UI.planBody(d);
};

/* Corpo do plano (KPIs, máquina, parâmetros, chapas, zona de perigo). Usado
   pela página do plano E pela linha aberta da lista de planos (27/11, Matt:
   "seta pra baixo que abre a linha com todas as informações do plano"). */
LOTES_UI.planBody = function (d) {
  const plan = d.plan;
  const ps = LOTES_UI.PLAN_STATUS[plan.status] || LOTES_UI.PLAN_STATUS.salvo;
  const snap = plan.params_snapshot || {};

  /* Reconstitui o formato que NESTING.sheetSVG espera a partir do que foi
     gravado. O desenho do histórico é o MESMO desenho do rascunho — se um dia
     divergirem, é bug: a fonte é a mesma função. */
  const stacks = LOTES.planStacks(plan);
  const machineNo = LOTES.sheetMachineNo(plan);
  const indexById = {};
  plan._sheets.forEach(function (s) { indexById[s.id] = s.index_no; });
  // largura da chapa nova por material — retalho desenha na mesma escala (01/12)
  const refPorCor = {};
  plan._sheets.forEach(function (s) {
    if (s.source === 'retalho') return;
    const k = (s.color_id || s.color_name || '') + '|' + Number(s.espessura_mm);
    refPorCor[k] = Math.max(refPorCor[k] || 0, Number(s.width_mm) || 0);
  });
  const sheetsArr = plan._sheets.map(function (s) {
    const st = stacks.byId[s.id];
    const stackBadge = (st && st.members.length > 1)
      ? ' ' + UI.pill('empilhada: chapas ' + st.members.map(function (m) { return indexById[m]; }).join(' + '), 'erp-pill-ok')
      : '';
    const sh = {
      width: Number(s.width_mm), height: Number(s.height_mm),
      offcuts: s.offcuts_json || [],
      placed: (s._pieces || []).map(function (p) {
        return {
          x: Number(p.x_mm), y: Number(p.y_mm), w: Number(p.w_mm), h: Number(p.h_mm),
          rotated: p.rotated,
          // code: pieace_code -- pedido do Matt (21/09-4): clicar numa
          // peça no nesting abre o visor 3D dela (#/peca/:codigo,
          // migration 158, ver NESTING.sheetSVG/LOTES_UI.abrirPeca3D).
          piece: { label: p.reference || p.label || '', grain: p.has_grain, code: p.piece_code || null }
        };
      })
    };
    // Simulador de corte (10/11): clicar no desenho (fora de peça) ou no botão
    const simIdx = (typeof SIMCORTE !== 'undefined')
      ? SIMCORTE.registrar(Object.assign({ source: s.source }, sh), snap, 'Chapa ' + (machineNo[s.id] ? machineNo[s.id].n + '/' + machineNo[s.id].total : s.index_no) + ' — ' + (s.color_name || ''))
      : -1;
    return '<div style="margin-bottom:20px">' +
      '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px">' +
        // Número como a máquina mostra (por material) + posição geral do plano.
        '<div class="erp-strong erp-small" title="Painel ' + (machineNo[s.id] ? machineNo[s.id].n : '?') + ' no arquivo ' + UI.esc(s.color_name || '') +
          ' da máquina · chapa ' + s.index_no + ' na ordem geral do plano">Chapa ' + (machineNo[s.id] ? machineNo[s.id].n + '/' + machineNo[s.id].total : s.index_no) +
          ' <span class="erp-muted" style="font-weight:400">(#' + s.index_no + ' no plano)</span> — ' +
          (s.source === 'retalho' ? UI.pill('retalho', 'erp-pill-ok') : UI.esc(s.sheet_size_name || 'Chapa')) + stackBadge + ' · ' +
          UI.swatch(null, s.color_name) + ' ' + LOTES_UI.esp(s.espessura_mm) + 'mm · ' +
          LOTES_UI.mm(s.width_mm) + ' × ' + LOTES_UI.mm(s.height_mm) + ' mm' +
          ' <span class="pl-cut" data-sid="' + s.id + '" data-plan="' + plan.id + '"' + (s.cut_at ? ' data-cutat="' + s.cut_at + '"' : '') + '></span></div>' +
        '<div class="erp-small erp-muted">' + (s._pieces || []).length + ' peças · aproveitamento ' +
          LOTES_UI.pct(s.used_pct) + (simIdx >= 0 ? ' <button type="button" class="erp-btn-secondary erp-btn-sm" onclick="SIMCORTE.abrir(' + simIdx + ')" title="Mostra o corte passo a passo, na ordem da máquina">▶ Simular corte</button>' : '') + '</div>' +
      '</div>' +
      '<div' + (simIdx >= 0 ? ' style="cursor:pointer" title="Clique fora das peças para simular o corte" onclick="SIMCORTE.clique(event, ' + simIdx + ')"' : '') + '>' +
      NESTING.sheetSVG(sh, snap, { refWidth: refPorCor[(s.color_id || s.color_name || '') + '|' + Number(s.espessura_mm)] || 2750 }) + '</div>' +
      '<div class="erp-xs erp-muted" style="margin-top:4px">' +
        (s._pieces || []).map(function (p) { return '<span class="erp-mono">' + UI.esc(p.piece_code) + '</span> ' + UI.esc(p.reference || ''); }).join(' · ') +
      '</div></div>';
  });

  /* RESUMO POR MATERIAL (13/11, Matt: "ver só o somatório das quantidades
     com a cor do lado, expandir pra ver os planos ou diminuir e ver só o
     somatório"). Uma linha por cor+espessura, recolhida por padrão; abrir
     mostra os desenhos das chapas como sempre foram. O estado aberto/fechado
     fica no navegador (localStorage), por material. */
  const colorById = {};
  (d.colors || []).forEach(function (c) { colorById[c.id] = c; });
  let chapasAbertas = {};
  try { chapasAbertas = JSON.parse(localStorage.getItem('erp_plano_chapas_abertas') || '{}') || {}; } catch (e) { /* ok */ }
  const grupos = [];
  const grupoPorChave = {};
  plan._sheets.forEach(function (s, i) {
    const k = (s.color_id || s.color_name || '—') + '|' + Number(s.espessura_mm);
    let g = grupoPorChave[k];
    if (!g) {
      g = grupoPorChave[k] = { key: k, color: s.color_id ? colorById[s.color_id] : null, name: s.color_name || 'Sem cor definida',
        esp: s.espessura_mm, novas: 0, retalhos: 0, pecas: 0, area: 0, usada: 0, pilhas: {}, html: [] };
      grupos.push(g);
    }
    if (s.source === 'retalho') g.retalhos++; else g.novas++;
    g.pecas += (s._pieces || []).length;
    const a = Number(s.width_mm) * Number(s.height_mm);
    g.area += a; g.usada += a * (Number(s.used_pct) || 0) / 100;
    const st = stacks.byId[s.id];
    if (st && st.members.length > 1) g.pilhas[st.members.slice().sort().join('+')] = true;
    g.html.push(sheetsArr[i]);
  });
  const sw = function (g, px) {
    const c = g.color || {};
    return '<span style="display:inline-block;flex:none;width:' + px + 'px;height:' + px + 'px;border-radius:6px;border:1px solid rgba(0,0,0,.2);' +
      'background:' + UI.esc(c.swatch_hex || '#ccc') + (c.texture_url ? ' url(\'' + UI.esc(c.texture_url) + '\') center/cover' : '') + '"></span>';
  };
  const sheetsHtml =
    '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px">' +
      '<span class="erp-muted erp-small">' + grupos.length + ' material(is) · ' + plan._sheets.length + ' chapa(s) · ' +
        plan._sheets.reduce(function (t, s) { return t + (s._pieces || []).length; }, 0) + ' peças</span>' +
      '<span class="pl-cut-sum" data-plan="' + plan.id + '"></span>' +
      '<button type="button" class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.chapasTodas(true, this)">Expandir tudo</button>' +
      '<button type="button" class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.chapasTodas(false, this)">Recolher tudo</button>' +
    '</div>' +
    grupos.map(function (g) {
      const nPilhas = Object.keys(g.pilhas).length;
      const total = g.novas + g.retalhos;
      return '<details class="erp-chapas-grupo" data-k="' + UI.esc(g.key) + '"' + (chapasAbertas[g.key] ? ' open' : '') +
        ' ontoggle="LOTES_UI.chapasToggle(this)" style="border:1px solid var(--border,#ddd);border-radius:10px;background:#fff;margin-bottom:10px">' +
        '<summary style="cursor:pointer;padding:10px 14px;display:flex;align-items:center;gap:14px;flex-wrap:wrap">' +
          sw(g, 44) +
          '<div style="flex:1;min-width:180px"><div class="erp-strong">' + UI.esc(g.name) + ' · ' + LOTES_UI.esp(g.esp) + ' mm</div>' +
            '<div class="erp-xs erp-muted">' + g.novas + ' chapa(s) nova(s)' + (g.retalhos ? ' · ' + g.retalhos + ' retalho(s)' : '') +
              (nPilhas ? ' · ' + nPilhas + ' pilha(s) de 2' : '') + '</div></div>' +
          '<div style="text-align:right" class="pl-cut-g"><div style="font-size:22px;font-weight:700;line-height:1;color:#1f6b3a" data-n>–</div><div class="erp-xs erp-muted">cortadas</div></div>' +
          '<div style="text-align:right"><div style="font-size:22px;font-weight:700;line-height:1">' + total + '</div><div class="erp-xs erp-muted">chapas</div></div>' +
          '<div style="text-align:right"><div style="font-size:22px;font-weight:700;line-height:1">' + g.pecas + '</div><div class="erp-xs erp-muted">peças</div></div>' +
          '<div style="text-align:right"><div style="font-size:22px;font-weight:700;line-height:1">' + LOTES_UI.pct(g.area > 0 ? g.usada / g.area * 100 : 0) + '</div><div class="erp-xs erp-muted">aproveitamento</div></div>' +
        '</summary>' +
        '<div style="padding:6px 14px 4px;border-top:1px solid var(--border,#eee)">' + g.html.join('') + '</div>' +
      '</details>';
    }).join('');

  const exportBtns = EXPORTC.formats.map(function (f) {
    return '<button class="erp-btn-secondary erp-btn-sm" title="' + UI.esc(f.hint) +
      '" onclick="LOTES_UI.exportar(\'' + f.id + '\', \'' + plan.id + '\')">' + UI.esc(f.label) + '</button>';
  }).join('');

  LOTES_UI._plan = plan;
  LOTES_UI._plansById = LOTES_UI._plansById || {};
  LOTES_UI._plansById[plan.id] = plan;

  return '<div class="erp-grid erp-grid-4" style="margin-bottom:16px">' +
      UI.kpi('Status', UI.pill(ps.label, ps.pill), 'v' + plan.version) +
      UI.kpi('Chapas novas', plan.total_sheets, plan.total_offcuts_used + ' retalhos usados') +
      UI.kpi('Peças', plan.total_pieces, 'com código de barras') +
      UI.kpi('Perda real', LOTES_UI.pct(LOTES_UI.planNetWastePct(plan)),
        'bruta ' + LOTES_UI.pct(plan.waste_pct) + ' · fita: ' + Number(plan.total_edge_m).toFixed(1).replace('.', ',') + ' m') +
    '</div>' +
    UI.panel('Enviar para a máquina',
      '<div class="erp-muted erp-small" style="margin-bottom:10px">Formato nativo da Samach SawBean confirmado (21/09): o botão abaixo ' +
        'gera uma pasta com o XML de corte (um por material) e as etiquetas de peça e retalho em .emf, do jeito que a máquina espera — ' +
        'sem precisar zipar. Os três CSV continuam aqui como alternativa manual.</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
        // 17/12 (Matt: "botão enviar pra máquina e enviado"): manda direto pro PC da seccionadora (migration 422)
        (typeof MAQ_ENVIO !== 'undefined' ? MAQ_ENVIO.botao(plan.id, false) : '') +
        '<button class="erp-btn-secondary" onclick="MAQUINA_EXPORT.gerar(&quot;' + plan.id + '&quot;, this)" title="Grava a pasta num pendrive/pasta escolhida (jeito antigo)">Gerar pasta (pendrive)</button>' +
      '</div>' +
      /* PDFs de retalho (pedido do Matt, 22/09-15): o que pegar no estoque
         antes de cortar (ordem da máquina) e o que conferir/guardar depois. */
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
        '<button class="erp-btn-secondary" onclick="RETALHOS_PDF.chapas(&quot;' + plan.id + '&quot;, this)"' +
          ' title="Chapas inteiras a separar pro plano, por material e tamanho, com quantidade">Separação de chapas (PDF)</button>' +
        '<button class="erp-btn-secondary" onclick="RETALHOS_PDF.pegar(&quot;' + plan.id + '&quot;, this)"' +
          ' title="Retalhos do estoque que este plano usa, na ordem em que entram na máquina, com código de barras">Retalhos a pegar (PDF)</button>' +
        '<button class="erp-btn-secondary" onclick="RETALHOS_PDF.conferencia(&quot;' + plan.id + '&quot;, this)"' +
          ' title="Sobras que o plano cadastrou como retalho — conferir medida e local depois do corte">Conferência de retalhos (PDF)</button>' +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' + exportBtns + '</div>') +
    UI.panel('Parâmetros usados nesta versão',
      UI.def([
        ['Estratégia', snap.strategy === 'maxrects' ? 'MaxRects (não guilhotinado)' : 'Guilhotina'],
        ['Serra (kerf)', LOTES_UI.mm(snap.kerf_mm) + ' mm'],
        ['Refile', 'E ' + LOTES_UI.mm(snap.trim_left_mm) + ' · D ' + LOTES_UI.mm(snap.trim_right_mm) +
          ' · T ' + LOTES_UI.mm(snap.trim_top_mm) + ' · B ' + LOTES_UI.mm(snap.trim_bottom_mm) + ' mm'],
        ['Refile do retalho', LOTES_UI.mm(NESTING.retalhoTrim(snap)) + ' mm (4 lados)'],
        ['Rotação 90°', snap.allow_rotation ? 'permitida' : 'bloqueada'],
        ['Veio', snap.respect_grain ? 'respeitado' : 'ignorado'],
        ['Retalhos', snap.use_offcuts ? 'usados (' + UI.esc(snap.offcut_priority || '') + ')' : 'não usados'],
        ['Retalho mínimo', LOTES_UI.mm(snap.min_offcut_width_mm) + ' × ' + LOTES_UI.mm(snap.min_offcut_height_mm) + ' mm']
      ])) +
    '<h2 style="margin:20px 0 10px;font-size:15px">Chapas</h2>' + sheetsHtml +
    UI.panel('Zona de perigo',
      '<div class="erp-muted erp-small" style="margin-bottom:10px">Apagar este plano devolve ao estoque os retalhos que ele consumiu ' +
        'e remove as sobras que ele cadastrou. Use quando o plano foi gerado por engano — não depois de cortado.</div>' +
      '<button class="erp-btn-danger erp-btn-sm" onclick="LOTES_UI.apagarPlano(\'' + plan.id + '\', \'' + plan.batch_id + '\')">Apagar plano e reverter estoque</button>');
};

/* Avisos de estoque do último salvamento. Consome ao mostrar (uma vez só) —
   se ficassem, reapareceriam toda vez que alguém abrisse o plano, e aviso que
   não some vira aviso que ninguém lê. */
LOTES_UI.renderSaveWarnings = function () {
  const w = LOTES_UI._saveWarnings;
  const nt = LOTES_UI._saveNota;
  LOTES_UI._saveNota = null;
  const nota = nt ? '<div class="erp-note" style="margin-bottom:12px">🧱 <b>' + nt.n + ' refilo(s) de duplado</b> gerado(s), numa pasta por cor. As etiquetas finais estão na <a href="#/lotes/' + nt.lote + '">tela do lote</a>, no quadro dos duplados.</div>' : '';
  if (!w || !w.length) return nota;
  LOTES_UI._saveWarnings = null;
  return nota + '<div class="erp-error"><div class="erp-error-title">Plano salvo — mas o estoque tem pendência</div>' +
    '<div class="erp-error-detail">' + w.map(UI.esc).join('\n') + '\n\n' +
    'Ajuste em Materiais. O plano em si está salvo e íntegro.</div></div>';
};

LOTES_UI.exportar = function (formatId, planId) {
  const plan = (planId && LOTES_UI._plansById && LOTES_UI._plansById[planId]) || LOTES_UI._plan;
  if (!plan) return;
  EXPORTC.download(plan, formatId);
};

LOTES_UI.marcarCortado = async function (planId) {
  try { await LOTES.setPlanStatus(planId, 'cortado'); APP.render(); }
  catch (err) { LOTES_UI.toast(LOTES.explainError(err), true); }
};

LOTES_UI.apagarPlano = async function (planId, batchId) {
  if (!confirm('Apagar o plano, devolver os retalhos consumidos e remover as sobras que ele gerou?')) return;
  try {
    await LOTES.deletePlan(planId);
    if (location.hash === '#/planos') { if (LOTES_UI._plOpen) LOTES_UI._plOpen.delete(planId); APP.render(); }
    else location.hash = '#/lotes/' + batchId;
  }
  catch (err) { LOTES_UI.toast(LOTES.explainError(err), true); }
};

/* ============================================================
   #/planos/:id/etiquetas — folha de etiquetas
   ============================================================ */
LOTES_UI.lpToggle = function (el) {
  let m = {};
  try { m = JSON.parse(localStorage.getItem('erp_lote_grupos_fechados') || '{}') || {}; } catch (e) { /* ok */ }
  if (el.open) delete m[el.dataset.k]; else m[el.dataset.k] = true;
  try { localStorage.setItem('erp_lote_grupos_fechados', JSON.stringify(m)); } catch (e) { /* ok */ }
};
/* Ordenar pela coluna (clique no título; de novo inverte) e filtro por
   coluna (texto contido, sem diferenciar maiúscula; número aceita >300, <600). */
LOTES_UI.lpSort = function (th, col, num) {
  LOTES_UI.lpCancela();
  const tb = th.closest('table'), body = tb.tBodies[0];
  const dir = th.classList.contains('on') && th.dataset.dir === '1' ? -1 : 1;
  tb.querySelectorAll('tr.lp-h th').forEach(function (h) { h.classList.remove('on'); const a = h.querySelector('.ar'); if (a) a.textContent = ''; });
  th.classList.add('on'); th.dataset.dir = String(dir); th.querySelector('.ar').textContent = dir > 0 ? '▲' : '▼';
  const val = function (tr) {
    const t = (tr.cells[col].textContent || '').trim();
    if (num) { const n = Number(t.replace(/\./g, '').replace(',', '.')); return isNaN(n) ? -Infinity : n; }
    return t.toLowerCase();
  };
  Array.prototype.slice.call(body.rows).sort(function (a, b) {
    const va = val(a), vb = val(b);
    return (num ? va - vb : String(va).localeCompare(String(vb), 'pt-BR', { numeric: true })) * dir;
  }).forEach(function (tr) { body.appendChild(tr); });
};
LOTES_UI.lpFiltra = function (inp) {
  LOTES_UI.lpCancela();
  const tb = inp.closest('table');
  const fs = Array.prototype.slice.call(tb.querySelectorAll('tr.lp-f input')).filter(function (i) { return i.value.trim(); })
    .map(function (i) { return { c: Number(i.dataset.c), v: i.value.trim().toLowerCase() }; });
  let vis = 0, qt = 0;
  Array.prototype.slice.call(tb.tBodies[0].rows).forEach(function (tr) {
    const ok = fs.every(function (f) {
      const t = (tr.cells[f.c].textContent || '').trim().toLowerCase();
      const m = f.v.match(/^([<>]=?)\s*([\d.,]+)$/);
      if (m) {
        const n = Number(t.replace(/\./g, '').replace(',', '.')), x = Number(m[2].replace(',', '.'));
        return m[1] === '>' ? n > x : m[1] === '>=' ? n >= x : m[1] === '<' ? n < x : n <= x;
      }
      return t.indexOf(f.v) >= 0;
    });
    tr.style.display = ok ? '' : 'none';
    if (ok) { vis++; qt += Number((tr.cells[9].textContent || '0').trim()) || 0; }
  });
  const cont = tb.closest('details').querySelector('.lp-cont');
  if (cont) {
    cont.style.display = fs.length ? '' : 'none';
    cont.textContent = 'Filtro: ' + vis + ' de ' + tb.tBodies[0].rows.length + ' linhas · ' + qt + ' peças';
  }
};
LOTES_UI.lpTodos = function (abrir) {
  document.querySelectorAll('details.lp-grupo').forEach(function (el) { el.open = !!abrir; LOTES_UI.lpToggle(el); });
};

LOTES_UI.labelsLoad = async function (p) {
  /* vários planos de uma vez (id1,id2…): etiquetas finais dos duplados */
  if (String(p.id).indexOf(',') >= 0) {
    const varios = [];
    let furErro = null;
    for (const id of String(p.id).split(',')) {
      const d = await LOTES_UI.labelsLoad({ id: id });
      if (d.plan) varios.push(d.plan);
      furErro = furErro || d.furErro;
    }
    return { plan: varios[0] || null, varios: varios, furErro: furErro };
  }
  const plan = await LOTES.plan(p.id);
  LOTES_UI._marcaEtiquetas(p.id);   // 382: etiquetas geradas = nome do lote trava
  /* Bolinha preta = peça vai pra furadeira (FURACAO_LOTE.marcarPecasFuradas).
     Falhar aqui não pode impedir de imprimir etiqueta — sai sem bolinha e
     com aviso na tela. */
  let furErro = null;
  if (plan && plan._pieces.length) {
    try { await FURACAO_LOTE.marcarPecasFuradas(plan.batch_id, plan._pieces); }
    catch (err) { console.error('[etiquetas] não consegui ver quais peças furam:', err); furErro = err; }
  }
  return { plan: plan, furErro: furErro };
};

LOTES_UI.labels = function (params, d) {
  if (!d.plan) return UI.errorBox('Plano não encontrado', '');
  const plan = d.plan;
  const planos = d.varios || [plan];
  const sheetByPiece = {}, machineNo = {};
  planos.forEach(function (pl) {
    pl._sheets.forEach(function (s) { (s._pieces || []).forEach(function (p) { sheetByPiece[p.id] = s; }); });
    Object.assign(machineNo, LOTES.sheetMachineNo(pl));
  });

  /* Ordem da etiqueta = ordem de saída da máquina: chapa 1 do começo ao fim,
     depois chapa 2. Assim o operador pega a etiqueta de cima e ela é da peça
     que acabou de sair. */
  // Com empilhamento as duas chapas da pilha saem intercaladas (ver
  // LOTES.piecesInOutputOrder) — mesma ordem da pasta pra máquina.
  let ordered = planos.reduce(function (l, pl) { return l.concat(LOTES.piecesInOutputOrder(pl)); }, []);
  /* Etiqueta avulsa (27/11): ?bp=<batch_piece_id> = só as unidades daquela
     linha do lote (botão 🏷 na lista de peças do lote). */
  const soBp = params && params.bp ? String(params.bp).split(',') : null;
  if (soBp) ordered = ordered.filter(function (p) { return soBp.indexOf(p.batch_piece_id) >= 0; });

  /* ETIQUETA NOVA (30/11): a etiqueta da tela é o MESMO desenho do .emf da
     máquina (MAQUINA_EXPORT._buildLabelOps → opsToSvg) — QR, laminação
     desenhada, coluna da cor/furação, letra do pedido e MÓD. O HTML antigo
     (.erp-etq-top, badges…) ficou no backup _backup_etiqueta_qr_2026-11-30. */
  const cards = ordered.map(function (p, i) {
    const s = sheetByPiece[p.id];
    const nChapa = s && machineNo[s.id] ? machineNo[s.id].n : (s ? s.index_no : '?');
    let svg = '';
    try { svg = MAQUINA_EXPORT.opsToSvg(MAQUINA_EXPORT._buildLabelOps(p, i + 1, nChapa)); }
    catch (e) { console.error('[etiquetas]', e); svg = '<div style="padding:8px">' + UI.esc(p.piece_code || '') + '</div>'; }
    return '<div class="erp-etq erp-etq-svg">' + svg + '</div>';
  }).join('');

  return '<div class="erp-noprint">' +
      UI.crumb([{ label: 'Lotes', href: '#/lotes' },
        { label: (plan._batch && plan._batch.code) || 'Lote', href: '#/lotes/' + plan.batch_id },
        { label: 'Plano v' + plan.version, href: '#/planos/' + plan.id }, { label: 'Etiquetas' }]) +
      UI.head('Etiquetas — ' + planos.map(function (pl) { return pl.code || ''; }).join(', ') + (soBp ? ' · avulsa' : ''),
        (soBp ? (ordered.length ? 'Só a(s) etiqueta(s) da peça escolhida. <a href="#/planos/' + plan.id + '/etiquetas">Ver todas</a>. ' : '<b>Esta peça não está no plano atual.</b> ') : '') +
        ordered.length + ' etiquetas, na ordem em que as peças saem da máquina (chapa 1 primeiro). ' +
        'Código em QR — qualquer leitor 2D ou o app do celular lê. ' +
        (d.furErro ? '<b style="color:var(--danger)">Não consegui verificar a furação — as bolinhas de furadeira NÃO aparecem nesta impressão (ver F12).</b>'
          : 'Coluna preta com F = peça vai pra furadeira (' + ordered.filter(function (p) { return p._furado; }).length + ' de ' + ordered.length + ').'),
        '<button onclick="window.print()">Imprimir</button>' +
        (d.varios ? '' : '<button class="erp-btn-secondary" onclick="LOTES_UI.exportar(\'etiquetas\')">Baixar CSV</button>')) +
    '</div>' +
    '<div class="erp-etq-sheet-grid">' + cards + '</div>';
};

/* ============================================================
   #/planos — todos os planos gerados
   ============================================================
   A visão por LOTE (dentro do lote) responde "o que já tentei pra este lote".
   Esta responde "o que a fábrica cortou" — é a lista que o Matt pediu pra
   entrar no menu, e o ponto de partida natural pra reimprimir etiqueta de um
   lote de ontem. */
LOTES_UI.plansLoad = async function () {
  return { plans: await LOTES.allPlans() };
};

LOTES_UI.plansList = function (params, d) {
  const plans = d.plans;
  const salvos = plans.filter(function (p) { return p.status === 'salvo'; });
  const cortados = plans.filter(function (p) { return p.status === 'cortado'; });
  const chapas = plans.reduce(function (s, p) { return s + (p.total_sheets || 0); }, 0);
  const retalhos = plans.reduce(function (s, p) { return s + (p.total_offcuts_used || 0); }, 0);
  /* Perda média ponderada por chapa, não média das médias: um plano de 1 chapa
     com 60% de perda não pode pesar igual a um de 20 chapas com 12%. */
  const totalArea = plans.reduce(function (s, p) { return s + (p.total_sheets || 0) + (p.total_offcuts_used || 0); }, 0);
  const perdaPond = totalArea > 0
    ? plans.reduce(function (s, p) { return s + (p.waste_pct || 0) * ((p.total_sheets || 0) + (p.total_offcuts_used || 0)); }, 0) / totalArea
    : 0;

  /* LINHA QUE ABRE (27/11, Matt: "um botão seta pra baixo que abre a linha
     com todas as informações do plano de corte, inclusive o plano... as duas
     telas em uma só"). ▾ (ou clique na linha) abre embaixo o MESMO corpo da
     página do plano (LOTES_UI.planBody): KPIs, máquina/PDFs/CSV, parâmetros,
     chapas com desenho e zona de perigo. Vários podem ficar abertos; o que
     está aberto sobrevive a um APP.render (marcar cortado, apagar). A página
     #/planos/:id continua existindo (links antigos, botão "Abrir sozinho"). */
  LOTES_UI._plOpen = LOTES_UI._plOpen || new Set();
  const colunas = 11;
  const linhas = plans.map(function (p) {
    const st = LOTES_UI.PLAN_STATUS[p.status] || LOTES_UI.PLAN_STATUS.salvo;
    const b = p.batches || {};
    const snap = p.params_snapshot || {};
    const aberto = LOTES_UI._plOpen.has(p.id);
    return '<tr class="pl-row' + (aberto ? ' pl-on' : '') + '" data-pl="' + p.id + '" onclick="LOTES_UI.plToggle(event, \'' + p.id + '\')">' +
      '<td><span class="erp-mono erp-strong">' + UI.esc(p.code || ('v' + p.version)) + '</span>' +
        '<div class="erp-xs erp-muted">' + UI.date(p.created_at) + '</div></td>' +
      '<td>' + (b.code
        ? '<a href="#/lotes/' + b.id + '" class="erp-small">' + UI.esc(b.code) + '</a>' +
          (b.name ? '<div class="erp-xs erp-muted">' + UI.esc(b.name) + '</div>' : '')
        : '<span class="erp-muted erp-xs">—</span>') + '</td>' +
      '<td>v' + p.version + '</td>' +
      '<td class="erp-num">' + (p.total_sheets || 0) + '</td>' +
      '<td class="erp-num">' + (p.total_offcuts_used
        ? UI.pill(String(p.total_offcuts_used), 'erp-pill-ok') : '<span class="erp-muted erp-xs">0</span>') + '</td>' +
      '<td class="erp-num">' + (p.total_pieces || 0) + '</td>' +
      '<td class="erp-num">' + LOTES_UI.pct(p.waste_pct) + '</td>' +
      '<td>' + (snap.strategy === 'maxrects' ? UI.pill('MaxRects', 'erp-pill-warn') : UI.pill('Guilhotina', 'erp-pill-neutral')) + '</td>' +
      '<td>' + UI.pill(st.label, st.pill) + '</td>' +
      '<td><a class="erp-btn erp-btn-ghost erp-btn-sm" href="#/planos/' + p.id + '/etiquetas">Etiquetas</a></td>' +
      '<td class="pl-seta"><button type="button" class="pl-btn" title="' + (aberto ? 'Fechar' : 'Ver o plano completo') + '">▾</button></td>' +
    '</tr>' +
    (aberto ? '<tr class="pl-exp" data-exp="' + p.id + '"><td colspan="' + colunas + '"><div class="pl-exp-body" id="pl-exp-' + p.id + '">' +
      '<div class="erp-muted erp-small" style="padding:18px">Carregando o plano…</div></div></td></tr>' : '');
  }).join('');
  if (LOTES_UI._plOpen.size) setTimeout(function () {
    LOTES_UI._plOpen.forEach(function (id) { LOTES_UI.plCarregar(id); });
  }, 0);

  const css = '<style>' +
    'table.pl-t tr.pl-row{cursor:pointer}' +
    'table.pl-t tr.pl-on>td{background:#f6f1ea;border-bottom-color:transparent}' +
    'table.pl-t td.pl-seta{width:44px;text-align:center;padding:0 8px}' +
    '.pl-btn{width:30px;height:30px;padding:0;border-radius:8px;background:#fff;color:var(--accent-dark);' +
      'border:1px solid var(--border);font-size:14px;line-height:1;display:inline-flex;align-items:center;justify-content:center;transition:transform .15s}' +
    '.pl-btn:hover{background:#f2efe9;color:var(--accent-dark)}' +
    'tr.pl-on .pl-btn{transform:rotate(180deg);background:var(--accent);color:#fff;border-color:var(--accent-dark)}' +
    'table.pl-t tr.pl-exp>td{padding:0;background:#f6f1ea;border-bottom:2px solid var(--accent)}' +
    'table.pl-t tr.pl-exp:hover>td{background:#f6f1ea}' +
    '.pl-exp-body{padding:4px 18px 18px}' +
    '.pl-exp-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 0}' +
    '.pl-exp-bar .sp{flex:1}' +
    '.pl-exp-body .erp-panel{background:#fff}' +
  '</style>';

  const thead = '<thead><tr>' +
    ['Plano', 'Lote', 'Versão', 'Chapas', 'Retalhos', 'Peças', 'Perda', 'Estratégia', 'Status', '', ''].map(function (h, i) {
      return '<th' + (i >= 3 && i <= 6 ? ' class="erp-num"' : '') + '>' + h + '</th>';
    }).join('') + '</tr></thead>';

  return css + UI.head('Planos de Corte',
    'Todo plano já gerado, do mais novo pro mais antigo. Clique na linha (ou na seta ▾) pra abrir o plano inteiro aqui mesmo: ' +
    'desenhos chapa a chapa, arquivos da máquina, parâmetros e etiquetas.',
    '<a class="erp-btn erp-btn-secondary" href="#/materiais">Materiais</a>' +
    '<a class="erp-btn erp-btn-secondary" href="#/parametros-corte">Parâmetros</a>' +
    '<a class="erp-btn" href="#/lotes">Lotes</a>') +
    '<div id="lotes-toast" style="display:none"></div>' +
    LOTES_UI.renderSaveWarnings() +
    '<div class="erp-grid erp-grid-4" style="margin-bottom:16px">' +
      UI.kpi('Planos', plans.length, salvos.length + ' salvos · ' + cortados.length + ' cortados') +
      UI.kpi('Chapas novas', chapas, 'somando todos os planos') +
      UI.kpi('Retalhos aproveitados', retalhos, 'chapa que não foi comprada') +
      UI.kpi('Perda média', LOTES_UI.pct(perdaPond), 'ponderada por chapa') +
    '</div>' +
    (plans.length
      ? UI.panel(null, '<table class="erp-table pl-t">' + thead + '<tbody>' + linhas + '</tbody></table>', true)
      : UI.panel(null, '<div class="erp-empty"><div class="erp-strong">Nenhum plano gerado ainda.</div>' +
          '<div class="erp-muted erp-small" style="margin:8px 0 14px">O plano nasce dentro de um lote.</div>' +
          '<a class="erp-btn" href="#/lotes">Ir para Lotes</a></div>'));
};

/* Abre/fecha a linha. Clique em link/botão de dentro da linha (lote,
   etiquetas) não abre — só a seta e o resto da linha. */
LOTES_UI.plToggle = function (ev, id) {
  if (ev && ev.target.closest('a') ) return;
  if (ev && ev.target.closest('button') && !ev.target.closest('.pl-btn')) return;
  const open = LOTES_UI._plOpen;
  const tr = document.querySelector('tr.pl-row[data-pl="' + id + '"]');
  if (!tr) return;
  const exp = document.querySelector('tr.pl-exp[data-exp="' + id + '"]');
  if (open.has(id)) {
    open.delete(id);
    if (exp) exp.remove();
    tr.classList.remove('pl-on');
    return;
  }
  open.add(id);
  tr.classList.add('pl-on');
  const nova = document.createElement('tbody');
  nova.innerHTML = '<tr class="pl-exp" data-exp="' + id + '"><td colspan="11"><div class="pl-exp-body" id="pl-exp-' + id + '">' +
    '<div class="erp-muted erp-small" style="padding:18px">Carregando o plano…</div></div></td></tr>';
  tr.after(nova.firstChild);
  LOTES_UI.plCarregar(id);
};

LOTES_UI.plCarregar = async function (id) {
  const box = document.getElementById('pl-exp-' + id);
  if (!box) return;
  try {
    const d = await LOTES_UI.planLoad({ id: id });
    if (!document.getElementById('pl-exp-' + id)) return;   // fechou enquanto carregava
    if (!d.plan) { box.innerHTML = UI.errorBox('Plano não encontrado', ''); return; }
    const plan = d.plan;
    const snap = plan.params_snapshot || {};
    box.innerHTML =
      '<div class="pl-exp-bar">' +
        '<span class="erp-small erp-muted">Gerado em ' + UI.date(plan.created_at) + ' com o perfil "' + UI.esc(snap.name || '—') +
          '" · versão imutável (gerar de novo cria a v' + (plan.version + 1) + ')</span>' +
        '<span class="sp"></span>' +
        '<a class="erp-btn erp-btn-sm" href="#/planos/' + plan.id + '/etiquetas">Etiquetas</a>' +
        (typeof MAQ_ENVIO !== 'undefined' ? MAQ_ENVIO.botao(plan.id, true) : '') +
        (plan.status === 'salvo'
          ? '<button class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.marcarCortado(\'' + plan.id + '\')">Marcar como cortado</button>' : '') +
        '<a class="erp-btn-secondary erp-btn erp-btn-sm" href="#/planos/' + plan.id + '" title="Abre este plano numa página só dele">Abrir sozinho ↗</a>' +
        '<button class="erp-btn-ghost erp-btn-sm" onclick="LOTES_UI.plToggle(null, \'' + plan.id + '\')">Fechar ▴</button>' +
      '</div>' +
      LOTES_UI.planBody(d);
  } catch (err) {
    console.error(err);
    box.innerHTML = UI.errorBox('Não deu pra abrir o plano', LOTES.explainError(err));
  }
};

/* ============================================================
   #/parametros-corte — a tela de parâmetros (estilo Cutrite)
   ============================================================ */
LOTES_UI.paramsScreenLoad = async function () {
  return { list: await LOTES.params() };
};

LOTES_UI.paramsScreen = function (params, d) {
  LOTES_UI._paramList = d.list;
  const rows = d.list.map(function (p) {
    return {
      name: '<span class="erp-strong">' + UI.esc(p.name) + '</span>' + (p.is_default ? ' ' + UI.pill('padrão', 'erp-pill-ok') : ''),
      strat: p.strategy === 'maxrects' ? UI.pill('MaxRects', 'erp-pill-warn') : UI.pill('Guilhotina', 'erp-pill-neutral'),
      kerf: LOTES_UI.mm(p.kerf_mm) + ' mm',
      trim: 'E' + LOTES_UI.mm(p.trim_left_mm) + ' D' + LOTES_UI.mm(p.trim_right_mm) +
        ' T' + LOTES_UI.mm(p.trim_top_mm) + ' B' + LOTES_UI.mm(p.trim_bottom_mm) +
        ' · ret. ' + LOTES_UI.mm(NESTING.retalhoTrim(p)),
      offc: p.use_offcuts ? UI.pill('usa', 'erp-pill-ok') : UI.pill('não usa', 'erp-pill-neutral'),
      min: LOTES_UI.mm(p.min_offcut_width_mm) + ' × ' + LOTES_UI.mm(p.min_offcut_height_mm) + ' mm',
      acao: '<button class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.editarPerfil(\'' + p.id + '\')">Editar</button> ' +
        '<button class="erp-btn-ghost erp-btn-sm" onclick="LOTES_UI.excluirPerfil(\'' + p.id + '\')">Excluir</button>'
    };
  });

  return UI.head('Parâmetros de corte',
    'Cada perfil é um jeito de otimizar. O plano guarda uma CÓPIA do perfil que usou — mudar o perfil aqui não reescreve plano antigo.',
    '<button onclick="LOTES_UI.editarPerfil(null)">+ Novo perfil</button>') +
    '<div id="lotes-toast" style="display:none"></div>' +
    '<div id="param-form"></div>' +
    UI.panel('Perfis',
      UI.table([
        { key: 'name', label: 'Perfil' },
        { key: 'strat', label: 'Estratégia' },
        { key: 'kerf', label: 'Serra' },
        { key: 'trim', label: 'Refile' },
        { key: 'offc', label: 'Retalho' },
        { key: 'min', label: 'Retalho mínimo' },
        { key: 'acao', label: '' }
      ], rows), true) +
    UI.panel('O que cada coisa faz',
      '<dl class="erp-def">' +
      '<dt>Serra (kerf)</dt><dd>Espessura do disco. Cada corte come esse tanto de material. ' +
        'Se o cadastro estiver menor que o disco real, a última peça de cada chapa fica curta — e ninguém entende por quê.</dd>' +
      '<dt>Refile</dt><dd>Faixa da borda da chapa que você joga fora antes de começar (canto batido, esquadro fora). ' +
        'É por isso que uma chapa de 2750 não corta 2750 de peça.</dd>' +
      '<dt>Guilhotina × MaxRects</dt><dd>Guilhotina só faz corte que atravessa a chapa inteira — é o que a seccionadora consegue. ' +
        'MaxRects encaixa peça em vão no meio e aproveita mais, mas o corte não existe na sua máquina.</dd>' +
      '<dt>Primeiro corte</dt><dd>Se a chapa é aberta primeiro no sentido do comprimento ou da largura. ' +
        'No automático o otimizador escolhe o que gasta menos.</dd>' +
      '<dt>Retalho mínimo</dt><dd>A sobra só vira retalho de estoque se passar dos DOIS mínimos. ' +
        'Abaixo disso é resto: guardar pedaço pequeno demais só entope a prateleira.</dd>' +
      '<dt>Prioridade do retalho</dt><dd>Menor primeiro gasta a sobra pequena antes de picar uma grande. ' +
        'É o padrão porque evita transformar o estoque num monte de pedaço inútil.</dd>' +
      '</dl>');
};

LOTES_UI.editarPerfil = function (id) {
  const p = id ? (LOTES_UI._paramList || []).find(function (x) { return x.id === id; }) : Object.assign({}, LOTES.PARAM_DEFAULTS);
  if (!p) return;
  if (p.trim_retalho_mm == null) p.trim_retalho_mm = NESTING.RETALHO_TRIM_DEFAULT_MM; // perfil de antes da migration 159
  const n = function (key, label, step) {
    return '<label class="erp-field"><span>' + label + '</span><input type="number" id="pf-' + key + '" value="' +
      (p[key] != null ? p[key] : 0) + '" step="' + (step || 1) + '" min="0"></label>';
  };
  const c = function (key, label) {
    return '<label style="display:flex;gap:8px;align-items:center;padding:6px 0"><input type="checkbox" id="pf-' + key + '"' +
      (p[key] ? ' checked' : '') + '> <span class="erp-small">' + label + '</span></label>';
  };
  const sel = function (key, label, opts) {
    return '<label class="erp-field"><span>' + label + '</span><select id="pf-' + key + '">' +
      opts.map(function (o) { return '<option value="' + o[0] + '"' + (p[key] === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select></label>';
  };

  document.getElementById('param-form').innerHTML = UI.panel(id ? 'Editar perfil' : 'Novo perfil',
    '<div class="erp-grid erp-grid-3">' +
      '<label class="erp-field"><span>Nome</span><input type="text" id="pf-name" value="' + UI.esc(p.name || '') + '"></label>' +
      n('kerf_mm', 'Serra / kerf (mm)', 0.1) +
      sel('strategy', 'Estratégia', [['guilhotina', 'Guilhotina (seccionadora)'], ['maxrects', 'MaxRects (router/comparação)']]) +
      n('trim_left_mm', 'Refile esquerda (mm)') +
      n('trim_right_mm', 'Refile direita (mm)') +
      n('trim_top_mm', 'Refile topo (mm)') +
      n('trim_bottom_mm', 'Refile base (mm)') +
      n('trim_retalho_mm', 'Refile do retalho (mm)') +
      sel('first_cut', 'Primeiro corte', [['auto', 'Automático'], ['horizontal', 'Horizontal'], ['vertical', 'Vertical']]) +
      sel('offcut_priority', 'Prioridade do retalho', [['menor_primeiro', 'Menor primeiro'], ['maior_primeiro', 'Maior primeiro'], ['mais_antigo', 'Mais antigo']]) +
      n('min_offcut_width_mm', 'Retalho mín. — lado maior (mm)') +
      n('min_offcut_height_mm', 'Retalho mín. — lado menor (mm)') +
      '<label class="erp-field"><span>Prefixo do código da peça</span><input type="text" id="pf-label_prefix" value="' + UI.esc(p.label_prefix || 'PC') + '"></label>' +
    '</div>' +
    '<div class="erp-grid erp-grid-3" style="margin-top:6px">' +
      c('allow_rotation', 'Permitir girar 90°') +
      c('respect_grain', 'Respeitar veio') +
      c('use_offcuts', 'Usar retalhos do estoque') +
      c('is_default', 'Este é o perfil padrão') +
    '</div>' +
    '<label class="erp-field" style="margin-top:8px"><span>Observação</span><input type="text" id="pf-notes" value="' + UI.esc(p.notes || '') + '"></label>' +
    '<div style="display:flex;gap:8px;margin-top:12px">' +
      '<button onclick="LOTES_UI.salvarPerfil(' + (id ? '\'' + id + '\'' : 'null') + ', this)">Salvar perfil</button>' +
      '<button class="erp-btn-secondary" onclick="document.getElementById(\'param-form\').innerHTML=\'\'">Cancelar</button>' +
    '</div>');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

LOTES_UI.salvarPerfil = async function (id, btn) {
  const n = function (key) { const el = document.getElementById('pf-' + key); return el ? Number(el.value) || 0 : 0; };
  const v = function (key) { const el = document.getElementById('pf-' + key); return el ? el.value : ''; };
  const c = function (key) { const el = document.getElementById('pf-' + key); return el ? el.checked : false; };
  const name = v('name').trim();
  if (!name) { LOTES_UI.toast('O perfil precisa de nome.', true); return; }
  LOTES_UI.busy(btn, true, 'Salvando…');
  try {
    await LOTES.saveParams({
      id: id || undefined,
      name: name,
      is_default: c('is_default'),
      kerf_mm: n('kerf_mm'),
      trim_left_mm: n('trim_left_mm'), trim_right_mm: n('trim_right_mm'),
      trim_top_mm: n('trim_top_mm'), trim_bottom_mm: n('trim_bottom_mm'),
      trim_retalho_mm: n('trim_retalho_mm'),
      strategy: v('strategy'), first_cut: v('first_cut'),
      allow_rotation: c('allow_rotation'), respect_grain: c('respect_grain'),
      use_offcuts: c('use_offcuts'), offcut_priority: v('offcut_priority'),
      min_offcut_width_mm: n('min_offcut_width_mm'), min_offcut_height_mm: n('min_offcut_height_mm'),
      label_prefix: v('label_prefix') || 'PC',
      notes: v('notes') || null
    });
    if (LOTES.paramsMigrationPending) { LOTES_UI.toast(LOTES.paramsMigrationPending, true); LOTES.paramsMigrationPending = null; }
    APP.render();
  } catch (err) {
    console.error(err);
    LOTES_UI.toast(LOTES.explainError(err), true);
    LOTES_UI.busy(btn, false);
  }
};

LOTES_UI.excluirPerfil = async function (id) {
  if (!confirm('Tirar este perfil da lista? Planos que já usaram ele continuam intactos — eles guardam uma cópia dos parâmetros.')) return;
  try { await LOTES.deleteParams(id); APP.render(); }
  catch (err) { LOTES_UI.toast(LOTES.explainError(err), true); }
};

/* ============================================================
   Retalhos — as ações; a TELA mora em Materiais
   ============================================================
   A tela #/retalhos foi absorvida pela aba Retalhos de #/materiais
   (screens-materiais.js). Duas telas escrevendo no mesmo estoque é pedir
   divergência: uma some com o botão que a outra tem e ninguém percebe.
   O endereço antigo continua funcionando via APP.ALIASES em app.js.

   Estas duas funções ficaram porque a tela nova as chama pelo onclick — são
   ação, não tela. */
LOTES_UI.mudarRetalho = async function (id, status) {
  try { await LOTES.setOffcutStatus(id, status); APP.render(); }
  catch (err) { LOTES_UI.toast(LOTES.explainError(err), true); }
};

LOTES_UI.editarLocal = async function (id) {
  const loc = prompt('Onde este retalho está guardado?');
  if (loc === null) return;
  try { await LOTES.saveOffcut({ id: id, location: loc.trim() || null }); APP.render(); }
  catch (err) { LOTES_UI.toast(LOTES.explainError(err), true); }
};

/* ============================================================
   #/lotes/:id/processos — PROCESSOS FORA DA CHAPA (2026-10-15)
   ============================================================
   Alumínio (cortes + plano de barra), Vidros (compra), Montagem de portas
   (shaker vidro/madeira, glass door, ripado, duplada) e Gavetas dovetail.
   Dados: LOTES.processos (data-lotes.js). Tudo numa tela, com blocos
   clicáveis que rolam até a seção; os botões do card do lote abrem direto
   na seção (?aba=). */
LOTES_UI.PROC_SECOES = [
  { id: 'aluminio', icone: '🔩', label: 'Alumínio',           sub: 'cortes em outro processo' },
  { id: 'vidros',   icone: '🪟', label: 'Vidros',             sub: 'lista de compra' },
  { id: 'montagem', icone: '🚪', label: 'Montagem de portas', sub: 'shaker, glass door, ripado' },
  { id: 'dovetail', icone: '🗄', label: 'Gavetas dovetail',   sub: 'caixotes pra comprar' },
  { id: 'ferragens', icone: '🔧', label: 'Separação de ferragens', sub: 'dobradiças, corrediças, minifix, cavilha, suportes…' }
];

LOTES_UI._pol = function (mm) { return LOTES_UI.mmToFraction(mm, 16); };
LOTES_UI._ondeTxt = function (onde, varios) {
  return (onde || []).map(function (o) { return (varios ? o.pedido + ': ' : '') + 'MÓD ' + o.mods.join(', '); }).join(' · ');
};
LOTES_UI._num = function (v, casas) { return Number(v || 0).toFixed(casas).replace('.', ','); };

/* Card do lote: preenche os botões dos processos que o lote tem. */
/* estilo da lista em linhas — injetado uma vez */
LOTES_UI._cssLista = function () {
  if (document.getElementById('ll-css')) return;
  const st = document.createElement('style'); st.id = 'll-css';
  st.textContent = '.ll-abas{display:flex;gap:4px;border-bottom:1px solid #e6e1d8;margin:4px 0 12px}.ll-aba{background:none;border:0;border-bottom:3px solid transparent;padding:9px 16px;font-size:14px;color:#7a7066;cursor:pointer;margin-bottom:-1px}.ll-aba span{display:inline-block;min-width:20px;padding:1px 7px;border-radius:10px;background:#efeae2;color:#6b6157;font-size:12px;margin-left:4px}.ll-aba.is-on{color:#3a332a;font-weight:600;border-bottom-color:#2e2e2e}.ll-aba.is-on span{background:#2e2e2e;color:#fff}' +
    '.ll-lote{background:#fff;border:1px solid #e6e1d8;border-radius:10px;margin-bottom:6px;min-width:max-content}.ll-head,.ll-total{min-width:max-content}.ll-lote.is-on{border-color:#cdbfae;box-shadow:0 2px 10px rgba(0,0,0,.05)}' +
    '.ll-row{display:flex;align-items:center;gap:14px;padding:8px 12px;cursor:pointer;white-space:nowrap}.ll-row:hover{background:#faf7f2;border-radius:10px}' +
    '.ll-code{font-weight:700;width:96px;flex:none}.ll-name{flex:1 0 190px;min-width:190px;overflow:hidden;text-overflow:ellipsis;font-size:13px}.ll-date{width:84px;flex:none;font-size:12px}' +
    '.ll-n{width:74px;flex:none;font-size:12px;color:#766f64;text-align:right}.ll-n b{color:#2b2621;font-size:14px}.ll-pills{display:flex;gap:6px;flex:none;width:210px;justify-content:flex-end}' +
    '.ll-more{flex:none;width:30px;height:26px;border:1px solid #cfc7ba;background:#fff;color:#3a332a;border-radius:6px;cursor:pointer;padding:0;font-size:12px;line-height:1}.ll-lote.is-on .ll-more{background:#3a332a;color:#fff}' +
    '.ll-det{padding:10px 12px 12px;border-top:1px solid #f0ebe3}.ll-peds{margin-top:12px}.ll-peds .erp-table td,.ll-peds .erp-table th{padding:6px 8px;font-size:12.5px}' +
    '.ll-bar{display:inline-block;width:70px;height:6px;border-radius:3px;background:#ece7de;vertical-align:middle;margin-left:6px;overflow:hidden}.ll-bar i{display:block;height:100%;background:#2c6440}' +
    '.ll-dias{width:48px;flex:none;text-align:right;font-size:14px;color:#2b2621}' +
    '.ll-head{position:sticky;top:0;z-index:2;background:#fff;border-bottom:1px solid #e6e1d8;margin-bottom:6px}.ll-head .ll-row{padding:6px 13px;cursor:default}.ll-head .ll-row:hover{background:none}' +
    '.ll-h{cursor:pointer;user-select:none;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:#6b6157}.ll-h:hover{color:#2b2621}.ll-h i{font-style:normal}' +
    '.ll-head .ll-n.ll-h,.ll-head .ll-dias.ll-h{text-align:right}.ll-head .ll-pills{justify-content:flex-end}' +
    '.ll-frow{padding-top:0!important}.ll-fi{width:100%;box-sizing:border-box;border:1px solid #ddd5c9;border-radius:5px;padding:3px 6px;font-size:12px;background:#fdfcfa}.ll-n .ll-fi,.ll-dias .ll-fi{text-align:right}' +
    '.ll-vz{visibility:visible;border:0!important;background:none!important}.ll-limpa{border:0;background:none;color:#8a8073;cursor:pointer;font-size:13px;padding:0 4px}' +
    '.ll-ct b{color:#257de0}.ll-fu b{color:#6a3fa0}.ll-nm-ed{border:0;background:none;color:#8a8073;cursor:pointer;padding:0 2px;font-size:12px}.ll-nm-ed:hover{color:#2b2621}.ll-fu-calc{border:1px solid #cfc7ba;background:#fff;color:#6a3fa0;border-radius:5px;font-size:11px;padding:1px 6px;cursor:pointer}.ll-ap b{color:#2c6440}.ll-ft b{color:#a3532a}.ll-ft.is-zero b{color:#2c6440}' +
    '.ll-total{border-top:2px solid #3a332a;margin-top:4px;background:#f6f2ec;border-radius:0 0 10px 10px}.ll-total .ll-row:hover{background:none}.ll-total .ll-code{font-size:14px}' +
    '@media(max-width:1100px){.ll-date,.ll-name{display:none}}';
  document.head.appendChild(st);
};

/* ▾ da linha do lote: abre/fecha e carrega os pedidos na 1ª vez */
LOTES_UI.abreLinha = function (batchId) {
  const ab = LOTES_UI._abertos || (LOTES_UI._abertos = {});
  const box = document.querySelector('.ll-lote[data-ll="' + batchId + '"]'); if (!box) return;
  const det = box.querySelector('.ll-det'); const bt = box.querySelector('.ll-more');
  const abrir = !ab[batchId];
  if (abrir) ab[batchId] = true; else delete ab[batchId];
  box.classList.toggle('is-on', abrir); det.style.display = abrir ? '' : 'none'; if (bt) bt.textContent = abrir ? '▴' : '▾';
  if (abrir) LOTES_UI.carregaPedidosDaLinha(batchId);
};

/* Etapa do pedido DENTRO do lote, pela ordem do chão de fábrica.
   CORRIGIDO em 22/11 (Matt: pedido dos ripados 151/151 apontado aparecia só
   "Cortado"): o apontamento de peças É a embalagem — mesma regra do portal
   (portal-31/44: "Packing n%" = peças apontadas; todas = Packed).
   cortado    = plano de corte do lote marcado como Cortado
   embalando  = peça apontada (Produção › Apontar peças) OU volume em andamento
   embalado   = todas as peças apontadas OU todos os volumes embalados
   finalizado = entregue, ou embalado com coleta liberada. Coleta liberada
   sozinha é só PAGO (27/12): segue mostrando a etapa real. */
LOTES_UI.etapaDoPedido = function (r) {
  const o = r.order || {};
  const barra = function (a, t) { return t > 0 ? '<span class="ll-bar"><i style="width:' + Math.round(Math.min(1, a / t) * 100) + '%"></i></span>' : ''; };
  if (o.delivered_at) return UI.pill('Finalizado · entregue', 'erp-pill-ok');
  const pronto = (r.volumes > 0 && r.embalados >= r.volumes) || (r.pecas > 0 && r.cortadas >= r.pecas);
  if (o.pickup_released_at && pronto) return UI.pill('Finalizado · liberado pra coleta', 'erp-pill-ok');
  if (r.volumes > 0 && r.embalados >= r.volumes) return UI.pill('Embalado', 'erp-pill-ok') + ' <span class="erp-muted erp-small">' + r.volumes + ' vol.</span>';
  if (r.pecas > 0 && r.cortadas >= r.pecas) return UI.pill('Embalado', 'erp-pill-ok') + ' <span class="erp-muted erp-small">' + r.pecas + '/' + r.pecas + ' peças</span>';
  if (r.cortadas > 0) return UI.pill('Embalando', 'erp-pill-accent') + ' <span class="erp-muted erp-small">' + r.cortadas + '/' + r.pecas + ' peças</span>' + barra(r.cortadas, r.pecas);
  if (r.volumes > 0 && (r.embalados > 0 || r.completos > 0 || r.pecasEmbaladas > 0)) return UI.pill('Embalando', 'erp-pill-accent') + ' <span class="erp-muted erp-small">' + r.embalados + '/' + r.volumes + ' vol.</span>' + barra(r.embalados, r.volumes);
  if (r.loteCortado) return UI.pill('Cortado', 'erp-pill-info');
  return UI.pill('Aguardando corte', 'erp-pill-neutral');
};

LOTES_UI.carregaPedidosDaLinha = async function (batchId) {
  const el = document.querySelector('[data-ll-peds="' + batchId + '"]'); if (!el) return;
  try {
    const rows = await LOTES.batchOrdersStatus(batchId);
    if (!document.body.contains(el)) return;
    const dt = function (v) { return v ? UI.date(v) : null; };
    el.innerHTML = !rows.length ? '<span class="erp-muted erp-small">Nenhum pedido vinculado.</span>' : UI.table([
      { key: 'no', label: 'Nº' }, { key: 'store', label: 'Loja' }, { key: 'po', label: 'PO' }, { key: 'client', label: 'Cliente' },
      { key: 'etapa', label: 'Situação' }, { key: 'rel', label: 'Liberado produção' }, { key: 'due', label: 'Prazo' }, { key: 'pecas', label: 'Peças', align: 'right' }
    ], rows.map(function (r) {
      const o = r.order;
      const due = o.finance_released_at ? new Date(new Date(o.finance_released_at).getTime() + 15 * 86400000).toISOString() : null;
      return { _href: '#/pedidos/' + o.id, no: '<span class="erp-strong">' + UI.esc(DATA.orderNo(o) || '—') + '</span>', store: r.store ? UI.esc(r.store) : null,
        po: o.po_name ? UI.esc(o.po_name) : null, client: UI.esc(DATA.clientLabel(o)), etapa: LOTES_UI.etapaDoPedido(r), rel: dt(o.finance_released_at), due: dt(due), pecas: r.pecas || null };
    }));
  } catch (err) { console.error(err); el.innerHTML = '<span class="erp-error erp-small">' + UI.esc(LOTES.explainError(err)) + '</span>'; }
};

LOTES_UI.afterList = async function () {
  LOTES_UI._cssLista();
  Object.keys(LOTES_UI._abertos || {}).forEach(function (id) { LOTES_UI.carregaPedidosDaLinha(id); });
  const slots = Array.from(document.querySelectorAll('.lp-card-btns[data-lp-batch]')).slice(0, 30);
  for (const el of slots) {
    const id = el.getAttribute('data-lp-batch');
    try {
      const r = await LOTES.processos(id, true);
      if (!document.body.contains(el)) return; // saiu da tela
      const c = r.contagem;
      el.innerHTML = LOTES_UI.PROC_SECOES.filter(function (s) { return c[s.id] > 0; }).map(function (s) {
        return '<a class="erp-btn erp-btn-secondary erp-btn-sm lp-card-btn" href="#/lotes/' + id + '/processos?aba=' + s.id + '" title="' + UI.esc(s.sub) + '">' +
          s.icone + ' ' + s.label + ' <span class="lp-badge lp-bg-' + s.id + '">' + c[s.id] + '</span></a>';
      }).join('');
    } catch (e) { console.warn('[processos do lote]', id, e); }
  }
};

LOTES_UI.procLoad = async function (p) { return LOTES.processos(p.id, false); };

LOTES_UI.procAfter = function (params, d) {
  LOTES_UI._carregarMontagem(params && params.id, d);
  if (params && params.aba) {
    const el = document.getElementById('lp-sec-' + params.aba);
    if (el) setTimeout(function () { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('lp-sec-foco'); }, 80);
  }
};

LOTES_UI.procIr = function (id) {
  const el = document.getElementById('lp-sec-' + id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

LOTES_UI._procTextos = {};
LOTES_UI.procCopiar = function (sec, btn) {
  const t = LOTES_UI._procTextos[sec] || '';
  const ok = function () { if (btn) { const o = btn.textContent; btn.textContent = 'Copiado ✓'; setTimeout(function () { btn.textContent = o; }, 1600); } };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { window.prompt('Copie:', t); });
  else window.prompt('Copie:', t);
};
/* IMPRESSÃO EM FOLHA LETTER (Matt, 19/10: "está bem desconfigurado").
   A versão antiga copiava o HTML da tela pra uma janela nova COM todo o CSS
   do ERP — e o lotes.css tem o @page da ETIQUETA (3" × 2"), então cada
   seção saía num cartãozinho no meio da folha, em 7 páginas. Agora cada
   seção monta um documento PRÓPRIO a partir dos dados (LOTES_UI._procData),
   com CSS só de impressão: Letter em pé, margem 0,5", tabela simples,
   coluna de conferência (☐) e cabeçalho com lote/pedidos/data. Nenhuma
   folha de estilo do ERP entra na janela. */
LOTES_UI._printCss =
  '@page{size:letter portrait;margin:0.5in}' +
  '*{box-sizing:border-box}' +
  'body{margin:0;font-family:"Segoe UI",Arial,Helvetica,sans-serif;color:#1f1d1a;font-size:11pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
  '.pr-bar{position:sticky;top:0;background:#f4f1ea;border-bottom:1px solid #ddd6c8;padding:8px 12px;display:flex;gap:10px;align-items:center;font-size:10pt}' +
  '.pr-bar button{font:inherit;padding:6px 14px;border:1px solid #6e4527;background:#6e4527;color:#fff;border-radius:4px;cursor:pointer}' +
  '.pr-doc{max-width:7.5in;margin:0 auto;padding:14px 0}' +
  '.pr-head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #1f1d1a;padding-bottom:6px;margin-bottom:10px}' +
  '.pr-tit{font-size:17pt;font-weight:700;line-height:1.1}.pr-sub{font-size:9.5pt;color:#555;margin-top:2px}' +
  '.pr-meta{text-align:right;font-size:9pt;color:#444;line-height:1.35}.pr-meta b{font-size:11pt;color:#1f1d1a}' +
  '.pr-sec{page-break-before:always;break-before:page}.pr-sec:first-of-type{page-break-before:auto;break-before:auto}' +
  'h3{font-size:12pt;margin:14px 0 4px;padding:3px 6px;background:#efeae0;border-left:4px solid #6e4527;break-after:avoid;page-break-after:avoid}' +
  'table{width:100%;border-collapse:collapse;font-size:10pt;margin:2px 0 6px}' +
  'th{text-align:left;font-size:8.5pt;text-transform:uppercase;letter-spacing:.03em;color:#555;border-bottom:1.5px solid #1f1d1a;padding:4px 5px}' +
  'td{border-bottom:1px solid #cfc8b8;padding:5px;vertical-align:top}' +
  'tr{break-inside:avoid;page-break-inside:avoid}' +
  '.q{font-weight:700;font-size:12pt;white-space:nowrap;width:1%}.m{font-weight:700;white-space:nowrap}' +
  '.ck{width:.32in;text-align:center;font-size:13pt;color:#777}.mu{color:#666;font-size:8.5pt}' +
  '.mods{font-size:9pt}.mods span{display:inline-block;border:1px solid #bdb5a4;border-radius:3px;padding:0 4px;margin:1px 3px 1px 0;white-space:nowrap}' +
  '.tot{display:flex;gap:14px;flex-wrap:wrap;font-size:10pt;margin:4px 0 8px}.tot div{border:1px solid #bdb5a4;border-radius:4px;padding:3px 8px}' +
  '.draw svg{width:.9in;height:auto}.lp-svg-cota{font-size:9px;fill:#333}' +
  '.barra{display:flex;height:16px;border:1px solid #555;margin:2px 0}.barra div{border-right:1px solid #555;background:#e7dcc8;font-size:7pt;overflow:hidden;white-space:nowrap;padding-left:2px}' +
  '.vazio{color:#777;font-style:italic;padding:8px 0}.it{width:2.6in}' +
  '.furo{display:inline-block;font-weight:700;font-size:8.5pt;border:1.5px solid #1f1d1a;border-radius:3px;padding:0 4px;margin-bottom:2px}' +
  '.pinfo{margin-top:4px;font-size:9pt;line-height:1.35}.pinfo b{font-weight:700}' +
  '@media print{.pr-bar{display:none}.pr-doc{padding:0;max-width:none}}';

/* Dobradiça / cor do alumínio / vidro da porta (29/10). Devolve linhas
   {rot, val} — a tela e a impressão montam cada uma no seu estilo. */
LOTES_UI._portaInfo = function (m) {
  const out = [];
  const lados = { esq: 'lado esquerdo', dir: 'lado direito', cima: 'em cima (basculante)' };
  if (m.dobradica && m.dobradica.n > 0) {
    out.push({ rot: 'Dobradiça', val: Math.round(m.dobradica.n) + '× ' + (m.dobradica.modelo || 'modelo não definido') + (m.lado ? ' · ' + lados[m.lado] : '') });
  } else if (m.lado) {
    out.push({ rot: 'Dobradiça', val: lados[m.lado] });
  }
  if (m.aluminio && m.aluminio.length) out.push({ rot: 'Alumínio', val: m.aluminio.join(', ') });
  if (m.vidro && m.vidro.length) out.push({ rot: 'Vidro', val: m.vidro.join(', ') });
  return out;
};
LOTES_UI._furoTxt = function (ct) {
  return 'COM FURO' + (ct.furos_dobradica ? ' · ' + ct.furos_dobradica + ' dobradiça(s)' : '');
};

LOTES_UI._printSecao = function (id, d, varios) {
  const E = UI.esc, mm = LOTES_UI.mm, onde = function (o) { return LOTES_UI._ondeTxt(o, varios); };
  const chips = function (lista) { return '<div class="mods">' + lista.map(function (t) { return '<span>' + E(t) + '</span>'; }).join('') + '</div>'; };
  if (id === 'aluminio') {
    if (!d.aluminio.length) return '<div class="vazio">Nenhuma peça de alumínio neste lote.</div>';
    return d.aluminio.map(function (g) {
      const rows = g.cortes.map(function (ct) {
        return '<tr><td class="ck">☐</td><td class="q">' + ct.quantity + '×</td><td class="m">' + mm(ct.len) + ' mm</td><td>' + E(ct.angulo) + '</td>' +
          '<td>' + (ct.furo ? '<div class="furo">' + E(LOTES_UI._furoTxt(ct)) + '</div>' : '') + E(ct.ref) + (ct.portas.length ? '<div class="mu">porta: ' + E(ct.portas.join(', ')) + '</div>' : '') + '</td><td class="mods">' + E(onde(ct.onde)) + '</td></tr>';
      }).join('');
      const barras = (g.barras && g.barras.length) ? '<div class="mu" style="margin-top:4px">Plano de barra — ' + g.barras.length + ' barra(s) de ' + mm(g.barra_mm) + ' mm</div>' +
        g.barras.map(function (br, i) {
          return '<div style="display:flex;gap:6px;align-items:center;font-size:8.5pt"><b>#' + (i + 1) + '</b><div class="barra" style="flex:1">' +
            br.cortes.map(function (ct) { return '<div style="width:' + Math.min(100, ct.len / g.barra_mm * 100).toFixed(2) + '%">' + mm(ct.len) + '</div>'; }).join('') +
            '</div><span>sobra ' + mm(Math.max(0, g.barra_mm - br.usado)) + '</span></div>';
        }).join('') : '';
      return '<h3>' + E(g.material) + ' <span class="mu">· ' + g.totalPecas + ' corte(s) · ' + LOTES_UI._num(g.totalMm / 1000, 2) + ' m</span></h3>' +
        '<table><thead><tr><th>✓</th><th>Qtd</th><th>Comprimento</th><th>Corte</th><th>Peça</th><th>Módulos</th></tr></thead><tbody>' + rows + '</tbody></table>' + barras;
    }).join('');
  }
  if (id === 'vidros') {
    if (!d.vidros.length) return '<div class="vazio">Nenhum vidro neste lote.</div>';
    return '<div class="tot">' + d.vidrosPorTipo.map(function (t) { return '<div><b>' + E(t.tipo) + '</b> — ' + t.pecas + ' peça(s) · ' + LOTES_UI._num(t.m2, 2) + ' m²</div>'; }).join('') + '</div>' +
      '<table><thead><tr><th>✓</th><th>Qtd</th><th>Largura × Altura</th><th>Esp.</th><th>Vidro</th><th>Módulos / porta</th></tr></thead><tbody>' +
      d.vidros.map(function (v) {
        return '<tr><td class="ck">☐</td><td class="q">' + v.quantity + '×</td><td class="m">' + LOTES_UI._pol(v.w) + ' × ' + LOTES_UI._pol(v.h) + '<div class="mu">' + mm(v.w) + ' × ' + mm(v.h) + ' mm</div></td><td>' + LOTES_UI._pol(v.esp) + '</td>' +
          '<td>' + E(v.tipo) + '</td><td class="mods">' + E(onde(v.onde)) + (v.portas.length ? '<div class="mu">' + E(v.portas.join(', ')) + '</div>' : '') + '</td></tr>';
      }).join('') + '</tbody></table>';
  }
  if (id === 'montagem') {
    const blocos = LOTES.TIPOS_MONTAGEM.map(function (t) {
      const lista = d.montagem.filter(function (m) { return m.tipo === t.id; });
      if (!lista.length) return '';
      const n = lista.reduce(function (s2, m) { return s2 + Math.round(m.quantity); }, 0);
      return '<h3>' + E(t.label) + ' <span class="mu">· ' + n + '</span></h3>' +
        '<table><thead><tr><th>✓</th><th>Desenho</th><th>Módulo</th><th>Porta / painel</th><th>Partes</th></tr></thead><tbody>' +
        lista.map(function (m) {
          const partes = (m.partes || []).map(function (p) {
            return '<div>' + (p.quantity > 1 ? Math.round(p.quantity) + '× ' : '') + E(p.ref) + ' — <b>' +
              [p.w, p.h, p.d].filter(function (x) { return x > 0; }).map(function (x) { return mm(x); }).join(' × ') + '</b>' +
              (p.furo ? ' <span class="furo">COM FURO</span>' : '') + '</div>';
          }).join('');
          return '<tr><td class="ck">☐</td><td class="draw">' + LOTES_UI._svgPorta(m) + '</td>' +
            '<td class="q">MÓD ' + E(String(m.mod)) + (m.quantity > 1 ? '<div>' + Math.round(m.quantity) + '×</div>' : '') + (varios ? '<div class="mu">' + E(m.pedido) + '</div>' : '') + '</td>' +
            '<td><b>' + E(m.ref) + '</b><div class="m">' + mm(m.w) + ' × ' + mm(m.h) + ' × ' + LOTES_UI.esp(m.t) + ' mm</div><div class="mu">' + E(m.movel || '') + '</div>' +
              '<div class="pinfo">' + LOTES_UI._portaInfo(m).map(function (i) { return '<div><b>' + E(i.rot) + ':</b> ' + E(i.val) + '</div>'; }).join('') + '</div></td>' +
            '<td style="font-size:9pt">' + partes + '</td></tr>';
        }).join('') + '</tbody></table>';
    }).join('');
    return blocos || '<div class="vazio">Nenhuma porta pra montar neste lote.</div>';
  }
  if (id === 'dovetail') {
    if (!d.dovetail.length) return '<div class="vazio">Nenhuma gaveta dovetail neste lote.</div>';
    return '<table><thead><tr><th>✓</th><th>Qtd</th><th>Largura</th><th>Altura</th><th>Profundidade</th><th>Descrição · módulos</th></tr></thead><tbody>' +
      d.dovetail.map(function (g) {
        return '<tr><td class="ck">☐</td><td class="q">' + g.quantity + '×</td><td class="m">' + mm(g.w) + ' mm</td><td class="m">' + mm(g.h) + ' mm</td><td class="m">' + mm(g.d) + ' mm</td>' +
          '<td>' + E(g.reference) + '<div class="mu">' + E(onde(g.onde)) + '</div></td></tr>';
      }).join('') + '</tbody></table><div class="mu">Total: ' + d.contagem.dovetail + ' caixote(s) · birch 15,9 mm, medida externa</div>';
  }
  if (id === 'ferragens') {
    const mont = LOTES_UI._procFerragensMont;
    const todas = (d.ferragens || []).concat(mont || []);
    const blocos = LOTES.CATS_FERRAGEM.map(function (c) {
      const l = todas.filter(function (f) { return f.cat === c.id; });
      const calculando = c.id === 'montagem' && !mont;
      if (!l.length && !calculando) return '';
      return '<h3>' + E(c.label) + '</h3>' +
        (l.length ? '<table><thead><tr><th>✓</th><th>Total</th><th class="it">Item</th><th>Por módulo</th></tr></thead><tbody>' +
          l.map(function (f) {
            return '<tr><td class="ck">☐</td><td class="q">' + E(LOTES_UI._qtdFer(f.total, f.unit)) + '</td>' +
              '<td><b>' + E(f.nome) + '</b>' + (f.code ? '<div class="mu">' + E(f.code) + '</div>' : '') + '</td>' +
              '<td>' + chips(f.porMod.map(function (m) { return (varios && m.pedido ? m.pedido + ' · ' : '') + 'MÓD ' + m.mod + ': ' + LOTES_UI._qtdFer(m.qtd, f.unit); })) + '</td></tr>';
          }).join('') + '</tbody></table>' : '') +
        (calculando ? '<div class="vazio">Ferragem de montagem ainda calculando na tela — espere terminar e gere a impressão de novo.</div>' : '');
    }).join('');
    return blocos || '<div class="vazio">Nenhuma ferragem encontrada nos pedidos deste lote.</div>';
  }
  return '';
};

LOTES_UI.procImprimir = function (sec) {
  const d = LOTES_UI._procData;
  if (!d) return;
  const w = window.open('', '_blank');
  if (!w) { LOTES_UI.toast('O navegador bloqueou a janela de impressão — libere pop-up pro ERP.', true); return; }
  const b = d.batch || {};
  const varios = (d.pedidos || []).length > 1;
  const pedidos = (d.pedidos || []).map(function (o) { return o.po_name || o.client_name; }).filter(Boolean).join(', ');
  const hoje = new Date().toLocaleDateString('pt-BR');
  const secoes = LOTES_UI.PROC_SECOES.filter(function (s) { return sec ? s.id === sec : d.contagem[s.id] > 0; });
  const corpo = secoes.map(function (s) {
    return '<section class="pr-sec"><div class="pr-head"><div><div class="pr-tit">' + s.icone + ' ' + UI.esc(s.label) + '</div>' +
      '<div class="pr-sub">' + UI.esc(s.sub) + '</div></div>' +
      '<div class="pr-meta"><b>' + UI.esc(b.code || '') + '</b><br>' + (pedidos ? UI.esc(pedidos) + '<br>' : '') + hoje + '</div></div>' +
      LOTES_UI._printSecao(s.id, d, varios) + '</section>';
  }).join('');
  const titulo = (b.code || 'Lote') + ' — ' + (sec ? (secoes[0] ? secoes[0].label : sec) : 'Processos');
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>' + UI.esc(titulo) + '</title><style>' + LOTES_UI._printCss + '</style></head><body>' +
    '<div class="pr-bar"><button onclick="window.print()">Imprimir (Letter)</button><span>Folha Letter em pé · margem 0,5"</span></div>' +
    '<div class="pr-doc">' + (corpo || '<div class="vazio">Nada pra imprimir.</div>') + '</div>' +
    '<script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script></body></html>');
  w.document.close();
};

LOTES_UI._secHead = function (s, extra, temCopiar) {
  return '<div class="lp-sec-head">' +
    '<div class="lp-sec-tit"><span class="lp-sec-ico lp-bg-' + s.id + '">' + s.icone + '</span>' +
      '<div><div class="lp-sec-nome">' + s.label + '</div><div class="erp-muted erp-small">' + extra + '</div></div></div>' +
    '<div class="lp-noprint" style="display:flex;gap:6px">' +
      (temCopiar && s.id === 'vidros' ? '<button type="button" class="erp-btn erp-btn-sm" onclick="LOTES_UI.vidroCompra()">🛒 Fazer compra</button>' : '') +
      (temCopiar ? '<button type="button" class="erp-btn erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.procCopiar(\'' + s.id + '\', this)">Copiar lista</button>' : '') +
      '<button type="button" class="erp-btn erp-btn-ghost erp-btn-sm" onclick="LOTES_UI.procImprimir(\'' + s.id + '\')">Gerar impressão (Letter)</button>' +
    '</div></div>';
};

/* ---------- COMPRA DE VIDRO (23/10) ----------
   Botão "Fazer compra" da seção Vidros: monta o e-mail pro fornecedor com
   lote, pedido, largura × altura e espessura em polegadas (1/16) e a cor do
   vidro. O ERP não tem servidor de e-mail, então abre uma prévia editável e
   manda pelo Gmail (aba nova) ou pelo app de e-mail do PC (mailto). */
LOTES_UI.FORNECEDOR_VIDRO = { nome: 'Elegance Glass LLC', email: 'eleganceglassllc@gmail.com', telefone: '' };

LOTES_UI._corVidro = function (tipo) {
  const s = String(tipo || '').replace(/\(.*?\)/g, ' ').replace(/^\s*(vidro|glass)\s+/i, '')
    .replace(/\d+\s*\/\s*\d+\s*("|pol\b|in\b)?/gi, ' ').replace(/\d+([.,]\d+)?\s*mm\b/gi, ' ').replace(/\s+/g, ' ').trim();
  const mapa = [[/extra\s*clear|low.?iron|extra\s*incolor/i, 'Low-iron (extra clear)'], [/incolor|transparente|clear/i, 'Clear'],
    [/fum[eê]|smoke|cinza|gray|grey/i, 'Gray (smoked)'], [/bronze/i, 'Bronze'], [/espelho|mirror/i, 'Mirror'],
    [/jatead|fosc|frost|satin|acid/i, 'Frosted'], [/verde|green/i, 'Green'], [/preto|black/i, 'Black'], [/branco|white/i, 'White']];
  for (let i = 0; i < mapa.length; i++) {
    if (mapa[i][0].test(s)) return mapa[i][1] + (s && mapa[i][1].toLowerCase() !== s.toLowerCase() ? ' (' + s + ')' : '');
  }
  return s || String(tipo || '');
};

LOTES_UI._emailVidro = function (d) {
  const b = d.batch || {}, pol = LOTES_UI._pol;
  const varios = (d.pedidos || []).length > 1;
  const pedidos = (d.pedidos || []).map(function (o) { return o.po_name || o.client_name; }).filter(Boolean).join(', ');
  const total = d.vidros.reduce(function (t, v) { return t + v.quantity; }, 0);
  const linhas = d.vidros.map(function (v, i) {
    const ped = varios ? ' | Order: ' + (v.onde || []).map(function (o) { return o.pedido; }).join(', ') : '';
    return (i + 1) + ') Qty ' + v.quantity + ' | W ' + pol(v.w) + ' x H ' + pol(v.h) + ' | Thickness ' + pol(v.esp) + ' | Color: ' + LOTES_UI._corVidro(v.tipo) + ped;
  });
  const assunto = 'Glass order - Lot ' + (b.code || '') + (pedidos ? ' - Order ' + pedidos : '');
  const corpo = ['Hello ' + LOTES_UI.FORNECEDOR_VIDRO.nome + ',', '',
    'Please see the glass order below and confirm price and lead time.', '',
    'Lot: ' + (b.code || '-'), 'Order: ' + (pedidos || '-'), '',
    'All sizes in inches (width x height):', ''].concat(linhas, ['', 'Total: ' + total + ' piece(s)', '', 'Thank you,', 'Matt', 'Legno Home']).join('\n');
  return { assunto: assunto, corpo: corpo };
};

LOTES_UI.vidroCompra = function () {
  const d = LOTES_UI._procData;
  if (!d || !d.vidros || !d.vidros.length) { LOTES_UI.toast('Nenhum vidro neste lote.', true); return; }
  const f = LOTES_UI.FORNECEDOR_VIDRO, E = UI.esc, em = LOTES_UI._emailVidro(d);
  const velho = document.getElementById('lp-compra-vidro'); if (velho) velho.remove();
  const ov = document.createElement('div');
  ov.id = 'lp-compra-vidro';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(20,18,15,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
  const tel = f.telefone
    ? '<a href="tel:' + E(f.telefone.replace(/[^\d+]/g, '')) + '">📞 ' + E(f.telefone) + '</a>'
    : '<span class="erp-muted">📞 telefone não cadastrado</span>';
  ov.innerHTML = '<div style="background:#fff;border-radius:12px;max-width:640px;width:100%;max-height:92vh;overflow:auto;padding:20px 22px;box-shadow:0 10px 40px rgba(0,0,0,.25)">' +
    '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">' +
      '<div><div style="font-size:18px;font-weight:700">🛒 Compra de vidro — ' + E(f.nome) + '</div>' +
      '<div class="erp-small" style="margin-top:4px;display:flex;gap:14px;flex-wrap:wrap"><a href="mailto:' + E(f.email) + '">✉ ' + E(f.email) + '</a>' + tel + '</div></div>' +
      '<button type="button" class="erp-btn erp-btn-ghost erp-btn-sm" data-lpcv="fechar">✕</button></div>' +
    '<label class="erp-small erp-muted" style="display:block;margin-top:14px">Assunto</label>' +
    '<input id="lpcv-assunto" class="erp-input" style="width:100%" value="' + E(em.assunto) + '">' +
    '<label class="erp-small erp-muted" style="display:block;margin-top:10px">Mensagem (pode editar antes de mandar)</label>' +
    '<textarea id="lpcv-corpo" class="erp-input" style="width:100%;min-height:260px;font-family:Consolas,monospace;font-size:13px;line-height:1.4">' + E(em.corpo) + '</textarea>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:14px">' +
      '<button type="button" class="erp-btn erp-btn-ghost" data-lpcv="copiar">Copiar texto</button>' +
      '<button type="button" class="erp-btn erp-btn-secondary" data-lpcv="mailto">Abrir no app de e-mail</button>' +
      '<button type="button" class="erp-btn" data-lpcv="gmail">Abrir no Gmail</button>' +
    '</div>' +
    '<div class="erp-muted erp-xs" style="margin-top:8px;text-align:right">O e-mail abre pronto — é só conferir e clicar em Enviar.</div></div>';
  document.body.appendChild(ov);
  const fechar = function () { ov.remove(); document.removeEventListener('keydown', esc); };
  const esc = function (e) { if (e.key === 'Escape') fechar(); };
  document.addEventListener('keydown', esc);
  ov.addEventListener('click', function (e) {
    if (e.target === ov) { fechar(); return; }
    const acao = e.target.closest && e.target.closest('[data-lpcv]');
    if (!acao) return;
    const tipo = acao.getAttribute('data-lpcv');
    if (tipo === 'fechar') { fechar(); return; }
    const su = document.getElementById('lpcv-assunto').value, bo = document.getElementById('lpcv-corpo').value;
    const enc = encodeURIComponent;
    if (tipo === 'copiar') {
      const t = 'To: ' + f.email + '\nSubject: ' + su + '\n\n' + bo;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { acao.textContent = 'Copiado ✓'; }, function () { window.prompt('Copie:', t); });
      else window.prompt('Copie:', t);
    } else if (tipo === 'gmail') {
      window.open('https://mail.google.com/mail/?view=cm&fs=1&to=' + enc(f.email) + '&su=' + enc(su) + '&body=' + enc(bo), '_blank');
    } else if (tipo === 'mailto') {
      window.location.href = 'mailto:' + f.email + '?subject=' + enc(su) + '&body=' + enc(bo);
    }
  });
};

/* --- desenhos (SVG) --- */
LOTES_UI._svgPorta = function (m) {
  const W = m.w || 400, H = m.h || 700;
  const esc = 150 / Math.max(W, H);
  const w = W * esc, h = H * esc;
  const pad = 20;
  // largura do quadro = a menor medida de montante/travessa/perfil
  const quadro = (function () {
    const fr = (m.partes || []).filter(function (p) { return p.classe === 'aluminio' || LOTES.RE_MONTANTE.test(p.ref); });
    if (!fr.length) return 0;
    const v = Math.min.apply(null, fr.map(function (p) { return Math.min(p.w || 1e9, p.h || 1e9); }));
    return isFinite(v) && v > 0 && v < Math.min(W, H) / 2 ? v : 0;
  })();
  const q = quadro * esc;
  const temVidro = (m.partes || []).some(function (p) { return p.classe === 'vidro'; });
  const corQuadro = m.tipo === 'glass_door' ? '#a9b2b8' : '#d9b48a';
  const corMiolo = temVidro ? '#cfe6f5' : '#e8cfa8';
  const L = function (x1, y1, x2, y2, extra) { return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" ' + (extra || 'stroke="#555" stroke-width=".8"') + '/>'; };
  let s = '<svg class="lp-svg-porta" viewBox="0 0 ' + (w + pad * 2) + ' ' + (h + pad * 2) + '" width="' + (w + pad * 2) + '" height="' + (h + pad * 2) + '">' +
    '<g transform="translate(' + pad + ',' + (pad - 6) + ')">';
  if (m.tipo === 'ripado') {
    s += '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="#d9b48a" stroke="#6e4527"/>';
    for (let x = 6; x < w; x += 8) s += L(x, 0, x, h, 'stroke="#8a5a34" stroke-width="1"');
  } else if (m.tipo === 'duplada') {
    s += '<rect x="5" y="5" width="' + w + '" height="' + h + '" fill="#cdb08c" stroke="#6e4527"/>' +
      '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="#e2c49e" stroke="#6e4527"/>';
  } else {
    s += '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="' + corQuadro + '" stroke="#555"/>';
    if (q > 0) {
      s += '<rect x="' + q + '" y="' + q + '" width="' + (w - 2 * q) + '" height="' + (h - 2 * q) + '" fill="' + corMiolo + '" stroke="#555" stroke-width=".8"/>';
      if (temVidro) s += L(q + 6, q + 22, q + 22, q + 6, 'stroke="#fff" stroke-width="2" opacity=".85"') + L(q + 6, q + 34, q + 34, q + 6, 'stroke="#fff" stroke-width="1.4" opacity=".75"');
      if (m.tipo === 'glass_door') s += L(0, 0, q, q) + L(w, 0, w - q, q) + L(0, h, q, h - q) + L(w, h, w - q, h - q); // cantos 45°
      else s += L(q, 0, q, h) + L(w - q, 0, w - q, h); // shaker: montante inteiro
    }
  }
  // DOBRADIÇAS (29/10, Matt: "coloca o desenho das dobradiças na porta").
  // Mesma regra da furação (drilling.js collectHingeHoles): 1ª e última a
  // 100 mm da ponta, as do meio divididas por igual. Cota = centro da
  // dobradiça medido do TOPO da porta (do lado esquerdo, a partir da esquerda).
  const nDob = m.dobradica ? Math.round(m.dobradica.n) : 0;
  if (nDob > 0 && m.lado) {
    const MARGEM = 100;
    const comp = m.lado === 'cima' ? W : H;
    const lo = MARGEM, hi = Math.max(comp - MARGEM, MARGEM);
    const qq = Math.max(q, 5);
    for (let i = 0; i < nDob; i++) {
      const v = nDob > 1 ? lo + (hi - lo) * (i / (nDob - 1)) : comp / 2;
      const pv = v * esc;
      let hx, hy, hw, hh, tx, ty, anc;
      if (m.lado === 'cima') {
        hw = 14; hh = 6; hx = pv - hw / 2; hy = -hh / 2; tx = pv; ty = qq + 10; anc = 'middle';
      } else {
        hw = 6; hh = 14; hy = pv - hh / 2;
        hx = m.lado === 'esq' ? -hw / 2 : w - hw / 2;
        tx = m.lado === 'esq' ? qq + 3 : w - qq - 3; ty = pv + 3; anc = m.lado === 'esq' ? 'start' : 'end';
      }
      s += '<rect x="' + hx + '" y="' + hy + '" width="' + hw + '" height="' + hh + '" rx="1.5" fill="#2b2b2b"/>' +
        '<text x="' + tx + '" y="' + ty + '" text-anchor="' + anc + '" class="lp-svg-cota lp-svg-dob" font-weight="700">' + Math.round(v) + '</text>';
    }
  }
  s += '<text x="' + (w / 2) + '" y="' + (h + 14) + '" text-anchor="middle" class="lp-svg-cota">' + Math.round(W) + '</text>' +
    '<text x="' + (w + 5) + '" y="' + (h / 2) + '" class="lp-svg-cota" transform="rotate(90 ' + (w + 5) + ' ' + (h / 2) + ')" text-anchor="middle">' + Math.round(H) + '</text>' +
    '</g></svg>';
  return s;
};

LOTES_UI._svgVidro = function (v) {
  const esc = 110 / Math.max(v.w, v.h, 1);
  const w = Math.max(14, v.w * esc), h = Math.max(14, v.h * esc);
  return '<svg class="lp-svg-vidro" viewBox="0 0 ' + (w + 4) + ' ' + (h + 4) + '" width="' + (w + 4) + '" height="' + (h + 4) + '">' +
    '<rect x="2" y="2" width="' + w + '" height="' + h + '" rx="2" fill="#d6ecf8" stroke="#5d8fb3"/>' +
    '<line x1="6" y1="20" x2="20" y2="6" stroke="#fff" stroke-width="2.4"/>' +
    '<line x1="6" y1="32" x2="32" y2="6" stroke="#fff" stroke-width="1.6"/></svg>';
};

LOTES_UI.proc = function (params, d) {
  const b = d.batch || {};
  const c = d.contagem;
  const varios = (d.pedidos || []).length > 1;
  const pol = LOTES_UI._pol;
  const S = {};
  LOTES_UI.PROC_SECOES.forEach(function (s) { S[s.id] = s; });

  /* ---------- ALUMÍNIO ---------- */
  const txtAlu = ['ALUMÍNIO — ' + (b.code || '')];
  const aluHtml = d.aluminio.length ? d.aluminio.map(function (g) {
    txtAlu.push('', g.material + (g.barra_mm ? ' (barra ' + g.barra_mm + ' mm)' : ''));
    const linhas = g.cortes.map(function (ct) {
      txtAlu.push(ct.quantity + 'x  ' + ct.len + ' mm  ' + ct.angulo + '  ' + ct.ref + (ct.furo ? '  ** ' + LOTES_UI._furoTxt(ct) + ' **' : '') + '  [' + LOTES_UI._ondeTxt(ct.onde, varios) + ']');
      return '<tr><td class="lp-qtd">' + ct.quantity + '×</td>' +
        '<td><b class="lp-medida">' + ct.len + ' mm</b></td>' +
        '<td>' + (ct.angulo === '45°' ? '<span class="lp-ang lp-ang45">◢ 45°</span>' : '<span class="lp-ang">▮ 90°</span>') + '</td>' +
        '<td>' + (ct.furo ? '<span class="lp-furo">' + UI.esc(LOTES_UI._furoTxt(ct)) + '</span> ' : '') + UI.esc(ct.ref) + (ct.portas.length ? '<div class="erp-muted erp-xs">porta: ' + UI.esc(ct.portas.join(', ')) + '</div>' : '') + '</td>' +
        '<td class="lp-mods">' + UI.esc(LOTES_UI._ondeTxt(ct.onde, varios)) + '</td></tr>';
    }).join('');
    let barrasHtml;
    if (g.barras && g.barras.length) {
      barrasHtml = '<div class="lp-barras-tit">Plano de barra · <b>' + g.barras.length + ' barra(s)</b> de ' + g.barra_mm + ' mm · serra ' + LOTES.KERF_ALU_MM + ' mm por corte</div>' +
        g.barras.map(function (br, i) {
          const segs = br.cortes.map(function (ct) {
            return '<div class="lp-seg' + (ct.angulo === '45°' ? ' lp-seg45' : '') + '" style="width:' + Math.min(100, ct.len / g.barra_mm * 100).toFixed(2) + '%" title="' + UI.esc(ct.ref + ' · ' + ct.len + ' mm') + '"><span>' + ct.len + (ct.onde && ct.onde[0] ? ' · M' + ct.onde[0].mods.join(',') : '') + '</span></div>';
          }).join('');
          const sobra = Math.max(0, g.barra_mm - br.usado);
          return '<div class="lp-barra-row"><span class="lp-barra-n">#' + (i + 1) + '</span><div class="lp-barra' + (br.estoura ? ' lp-barra-estoura' : '') + '">' + segs + '</div>' +
            '<span class="lp-barra-sobra">' + (br.estoura ? 'maior que a barra!' : 'sobra ' + Math.round(sobra) + ' mm') + '</span></div>';
        }).join('');
    } else {
      const inId = 'lp-barra-' + Math.random().toString(36).slice(2, 8);
      barrasHtml = '<div class="lp-barra-falta lp-noprint">Sem comprimento de barra no cadastro — informe pra gerar o plano de corte: ' +
        '<input type="number" id="' + inId + '" class="erp-input" style="width:110px" placeholder="ex. 2440" min="100" step="1"> mm ' +
        '<button type="button" class="erp-btn erp-btn-sm" onclick="LOTES_UI.salvarBarra(' + UI.esc(JSON.stringify(g.material)).replace(/"/g, '&quot;') + ', \'' + inId + '\', this)">Salvar e gerar plano</button>' +
        ' <span class="erp-muted erp-xs">total linear ' + LOTES_UI._num(g.totalMm / 1000, 2) + ' m</span></div>';
    }
    return '<div class="lp-grupo"><div class="lp-grupo-tit"><span class="lp-tag lp-tag-alu">' + UI.esc(g.material) + '</span>' +
      '<span class="erp-muted erp-small">' + g.totalPecas + ' corte(s) · ' + LOTES_UI._num(g.totalMm / 1000, 2) + ' m</span></div>' +
      '<table class="erp-table lp-tab"><thead><tr><th>Qtd</th><th>Comprimento</th><th>Corte</th><th>Peça</th><th>Módulos</th></tr></thead><tbody>' + linhas + '</tbody></table>' +
      barrasHtml + '</div>';
  }).join('') : '<div class="lp-vazio">Nenhuma peça de alumínio neste lote.</div>';
  LOTES_UI._procTextos.aluminio = txtAlu.join('\n');

  /* ---------- VIDROS ---------- */
  const txtVid = ['VIDROS — ' + (b.code || ''), 'QTD | LARGURA x ALTURA (pol, 1/16) | ESPESSURA | VIDRO'];
  d.vidros.forEach(function (v) { txtVid.push(v.quantity + ' | ' + pol(v.w) + ' x ' + pol(v.h) + ' | esp. ' + pol(v.esp) + ' | ' + v.tipo); });
  d.vidrosPorTipo.forEach(function (t) { txtVid.push('Total ' + t.tipo + ': ' + t.pecas + ' pcs · ' + t.m2.toFixed(3) + ' m²'); });
  LOTES_UI._procTextos.vidros = txtVid.join('\n');
  const vidHtml = d.vidros.length
    ? '<div class="lp-resumo-vidro">' + d.vidrosPorTipo.map(function (t) {
        return '<div class="lp-chip-vidro"><b>' + UI.esc(t.tipo) + '</b><span>' + t.pecas + ' peça(s) · ' + LOTES_UI._num(t.m2, 2) + ' m²</span></div>';
      }).join('') + '</div>' +
      '<div class="lp-cards">' + d.vidros.map(function (v) {
        return '<div class="lp-card lp-card-vidro">' +
          '<div class="lp-card-draw">' + LOTES_UI._svgVidro(v) + '</div>' +
          '<div class="lp-card-info"><div class="lp-qtd-big">' + v.quantity + '×</div>' +
            '<div class="lp-medida">' + pol(v.w) + ' × ' + pol(v.h) + '</div>' +
            '<div class="erp-muted erp-small">espessura ' + pol(v.esp) + ' · ' + v.w + ' × ' + v.h + ' × ' + v.esp + ' mm</div>' +
            '<div class="erp-small">' + UI.esc(v.tipo) + '</div>' +
            '<div class="erp-muted erp-xs">' + UI.esc(LOTES_UI._ondeTxt(v.onde, varios)) + (v.portas.length ? ' · ' + UI.esc(v.portas.join(', ')) : '') + '</div>' +
          '</div></div>';
      }).join('') + '</div>'
    : '<div class="lp-vazio">Nenhum vidro neste lote.</div>';

  /* ---------- MONTAGEM ---------- */
  const montHtml = LOTES.TIPOS_MONTAGEM.map(function (t) {
    const lista = d.montagem.filter(function (m) { return m.tipo === t.id; });
    const n = lista.reduce(function (s, m) { return s + Math.round(m.quantity); }, 0);
    return '<div class="lp-mont-tipo' + (lista.length ? '' : ' lp-mont-vazio') + '">' +
      '<div class="lp-mont-tit"><span class="lp-dot" style="background:' + t.cor + '"></span>' + t.label +
        ' <span class="lp-badge" style="background:' + t.cor + '">' + n + '</span></div>' +
      (lista.length ? '<div class="lp-cards">' + lista.map(function (m) {
        const partes = (m.partes || []).map(function (p) {
          return '<li class="lp-parte lp-parte-' + p.classe + '"><span>' + (p.quantity > 1 ? Math.round(p.quantity) + '× ' : '') + UI.esc(p.ref) + '</span>' +
            '<span class="erp-mono">' + [p.w, p.h, p.d].filter(function (x) { return x > 0; }).map(function (x) { return LOTES_UI.mm(x); }).join(' × ') +
            (p.furo ? ' <span class="lp-furo">furo</span>' : '') + '</span></li>';
        }).join('');
        return '<div class="lp-card lp-card-porta" style="border-top-color:' + t.cor + '">' +
          '<div class="lp-card-draw">' + LOTES_UI._svgPorta(m) + '</div>' +
          '<div class="lp-card-info">' +
            '<div class="lp-card-mod">MÓD ' + m.mod + (varios ? ' · ' + UI.esc(m.pedido) : '') + (m.quantity > 1 ? ' · <b>' + Math.round(m.quantity) + '×</b>' : '') + '</div>' +
            '<div class="erp-strong">' + UI.esc(m.ref) + '</div>' +
            '<div class="lp-medida">' + m.w + ' × ' + m.h + ' × ' + m.t + ' mm</div>' +
            '<div class="erp-muted erp-xs">' + UI.esc(m.movel) + '</div>' +
            LOTES_UI._portaInfo(m).map(function (i) { return '<div class="erp-small"><b>' + UI.esc(i.rot) + ':</b> ' + UI.esc(i.val) + '</div>'; }).join('') +
            (partes ? '<ul class="lp-partes">' + partes + '</ul>' : '') +
          '</div></div>';
      }).join('') + '</div>' : '<div class="erp-muted erp-small lp-mont-nada">nenhuma neste lote</div>') +
    '</div>';
  }).join('');

  /* ---------- DOVETAIL ---------- */
  const txtDov = ['GAVETAS DOVETAIL — ' + (b.code || ''), 'QTD | ITEM | LARGURA x ALTURA x PROFUNDIDADE (mm)'];
  d.dovetail.forEach(function (g) { txtDov.push(g.quantity + ' | ' + g.reference + ' | ' + g.w + ' x ' + g.h + ' x ' + g.d + ' mm  (' + LOTES_UI._ondeTxt(g.onde, varios) + ')'); });
  txtDov.push('Total: ' + c.dovetail);
  LOTES_UI._procTextos.dovetail = txtDov.join('\n');
  const dovHtml = d.dovetail.length
    ? '<table class="erp-table lp-tab"><thead><tr><th>Qtd</th><th>Largura</th><th>Altura</th><th>Profundidade</th><th>Descrição · módulos</th></tr></thead><tbody>' +
      d.dovetail.map(function (g) {
        return '<tr><td class="lp-qtd">' + g.quantity + '×</td>' +
          '<td><b class="lp-medida">' + g.w + ' mm</b></td>' +
          '<td><b class="lp-medida">' + g.h + ' mm</b></td>' +
          '<td><b class="lp-medida">' + g.d + ' mm</b></td>' +
          '<td class="erp-small">' + UI.esc(g.reference) + '<div class="erp-muted erp-xs">' + UI.esc(LOTES_UI._ondeTxt(g.onde, varios)) + '</div></td></tr>';
      }).join('') + '</tbody><tfoot><tr><td class="lp-qtd">' + c.dovetail + '</td><td colspan="4" class="erp-muted">total de caixotes · birch 15,9 mm, medida externa</td></tr></tfoot></table>'
    : '<div class="lp-vazio">Nenhuma gaveta dovetail neste lote.</div>';

  LOTES_UI._procData = d;
  LOTES_UI._procFerragensMont = null;
  LOTES_UI._procFerragensBase = d.ferragens;
  LOTES_UI._procTextos.ferragens = LOTES_UI._ferragensTexto(d.ferragens, [], b.code, varios);
  const tiles = LOTES_UI.PROC_SECOES.map(function (s) {
    let pe;
    if (s.id === 'aluminio') { const m = d.aluminio.reduce(function (t, g) { return t + g.totalMm; }, 0) / 1000; pe = m ? LOTES_UI._num(m, 2) + ' m linear' : 'cortes'; }
    else if (s.id === 'vidros') { const a = d.vidrosPorTipo.reduce(function (t, x) { return t + x.m2; }, 0); pe = a ? LOTES_UI._num(a, 2) + ' m²' : 'peças'; }
    else pe = s.id === 'montagem' ? 'portas / painéis' : s.id === 'ferragens' ? 'itens diferentes' : 'caixotes';
    return '<button type="button" class="lp-tile lp-bd-' + s.id + (c[s.id] ? '' : ' lp-tile-zero') + '" onclick="LOTES_UI.procIr(\'' + s.id + '\')">' +
      '<span class="lp-tile-ico lp-bg-' + s.id + '">' + s.icone + '</span><span class="lp-tile-lab">' + s.label + '</span>' +
      '<span class="lp-tile-num">' + c[s.id] + '</span><span class="lp-tile-pe">' + pe + '</span></button>';
  }).join('');

  const sec = function (id, body, extra, copiar) {
    return '<section class="lp-sec erp-panel" id="lp-sec-' + id + '">' + LOTES_UI._secHead(S[id], extra, copiar && c[id] > 0) + body + '</section>';
  };
  const nomesPedidos = (d.pedidos || []).map(function (o) { return o.po_name || o.client_name; }).filter(Boolean).join(', ');
  return UI.crumb([{ label: 'Lotes', href: '#/lotes' }, { label: b.code || '—', href: '#/lotes/' + b.id }, { label: 'Processos' }]) +
    UI.head((b.code || '') + ' — Processos fora da chapa',
      'Tudo do lote que não passa pela seccionadora: alumínio pra cortar, vidro pra comprar, portas pra montar e gavetas compradas.' +
      (nomesPedidos ? ' Pedidos: ' + UI.esc(nomesPedidos) + '.' : ''),
      '<a class="erp-btn erp-btn-secondary" href="#/lotes/' + b.id + '">← Voltar ao lote</a> ' +
      '<button type="button" class="erp-btn erp-btn-ghost" onclick="LOTES_UI.procImprimir()">Imprimir tudo (Letter)</button>') +
    '<div id="lp-root">' +
      '<div class="lp-tiles lp-noprint">' + tiles + '</div>' +
      sec('aluminio', aluHtml, c.aluminio ? 'Cortar na serra de alumínio — medida e ângulo de cada peça, e como aproveitar a barra' : 'vara de cabide, perfil de porta de vidro, perfil de LED', true) +
      sec('vidros', vidHtml, c.vidros ? 'Medida de cada vidro pro fornecedor (largura × altura, polegadas em 1/16)' : 'vidros das portas e qualquer item comprado do tipo vidro', true) +
      sec('montagem', montHtml, 'Portas e painéis que saem do corte e precisam ser montados', false) +
      sec('dovetail', dovHtml, 'Caixotes Hardwood Dovetail pra pedir ao fornecedor', true) +
      sec('ferragens', LOTES_UI._ferragensHtml(d.ferragens, varios, null), 'Tudo que é comprado pronto, pra separar por módulo antes da montagem', true) +
    '</div>';
};


/* ---------- SEPARAÇÃO DE FERRAGENS (15/10) ---------- */
LOTES_UI._qtdFer = function (v, unit) {
  const n = Math.round(v * 100) / 100;
  const u = unit === 'un' ? '' : ' ' + unit;
  return (Number.isInteger(n) ? n : String(n).replace('.', ',')) + u;
};
LOTES_UI._ferragensTexto = function (base, montagem, code, varios) {
  const todas = (base || []).concat(montagem || []);
  const t = ['SEPARAÇÃO DE FERRAGENS — ' + (code || '')];
  LOTES.CATS_FERRAGEM.forEach(function (c) {
    const l = todas.filter(function (f) { return f.cat === c.id; });
    if (!l.length) return;
    t.push('', c.label.toUpperCase());
    l.forEach(function (f) {
      t.push(LOTES_UI._qtdFer(f.total, f.unit) + '  ' + f.nome + (f.code ? ' (' + f.code + ')' : '') + '   — ' +
        f.porMod.map(function (m) { return (varios && m.pedido ? m.pedido + ' ' : '') + 'M' + m.mod + ': ' + LOTES_UI._qtdFer(m.qtd, f.unit); }).join(', '));
    });
  });
  return t.join('\n');
};
LOTES_UI._ferragensHtml = function (base, varios, montagem) {
  const todas = (base || []).concat(montagem || []);
  const blocos = LOTES.CATS_FERRAGEM.map(function (c) {
    const l = todas.filter(function (f) { return f.cat === c.id; });
    let corpo = l.map(function (f) {
      const chips = f.porMod.map(function (m) {
        return '<span class="lp-chip-mod"><b>' + (varios && m.pedido ? UI.esc(m.pedido) + ' · ' : '') + 'MÓD ' + m.mod + '</b> ' + LOTES_UI._qtdFer(m.qtd, f.unit) + '</span>';
      }).join('');
      return '<div class="lp-fer-linha">' +
        '<div class="lp-fer-qtd">' + LOTES_UI._qtdFer(f.total, f.unit) + '</div>' +
        '<div class="lp-fer-nome"><div class="erp-strong">' + UI.esc(f.nome) + '</div>' +
          (f.code ? '<div class="erp-muted erp-xs erp-mono">' + UI.esc(f.code) + '</div>' : '') +
          (f.daFuracao ? '<div class="erp-muted erp-xs">contado pelos furos do lote</div>' : '') + '</div>' +
        '<div class="lp-fer-mods">' + chips + '</div></div>';
    }).join('');
    if (c.id === 'montagem' && montagem === null) {
      corpo += '<div class="lp-fer-linha lp-fer-carregando" id="lp-fer-montagem"><div class="lp-fer-qtd">…</div>' +
        '<div class="lp-fer-nome erp-muted">Calculando minifix, tambor, cavilha e suportes pelos furos de cada módulo…</div></div>';
    }
    if (!corpo) return '';
    return '<div class="lp-fer-cat"><div class="lp-mont-tit"><span class="lp-fer-ico">' + c.icone + '</span>' + c.label + '</div>' + corpo + '</div>';
  }).join('');
  return blocos || '<div class="lp-vazio">Nenhuma ferragem encontrada nos pedidos deste lote.</div>';
};
LOTES_UI._carregarMontagem = async function (batchId, d) {
  const alvo = document.getElementById('lp-sec-ferragens');
  if (!alvo || !batchId) return;
  let r;
  try {
    r = await LOTES.ferragemMontagem(batchId, function (msg) {
      const el = document.querySelector('#lp-fer-montagem .lp-fer-nome'); if (el) el.textContent = 'Calculando ferragem de montagem — ' + msg;
    });
  } catch (e) {
    console.error('[ferragem de montagem]', e);
    const el = document.getElementById('lp-fer-montagem');
    if (el) el.innerHTML = '<div class="lp-fer-qtd">!</div><div class="lp-fer-nome erp-error">Não consegui calcular a ferragem de montagem: ' + UI.esc(e.message || e) + '</div>';
    return;
  }
  if (!document.body.contains(alvo)) return;
  const varios = d && (d.pedidos || []).length > 1;
  const base = (d && d.ferragens) || [];
  // corpo da seção = tudo de novo, agora com a ferragem de montagem
  const head = alvo.querySelector('.lp-sec-head');
  alvo.innerHTML = '';
  if (head) alvo.appendChild(head);
  alvo.insertAdjacentHTML('beforeend', LOTES_UI._ferragensHtml(base, varios, r.linhas) +
    (r.semCadastro ? '<div class="erp-note">' + r.semCadastro + ' módulo(s) sem cadastro de peças — a ferragem de montagem deles não entrou.</div>' : ''));
  LOTES_UI._procTextos.ferragens = LOTES_UI._ferragensTexto(base, r.linhas, d && d.batch && d.batch.code, varios);
  LOTES_UI._procFerragensMont = r.linhas;
  const tile = document.querySelector('.lp-tile.lp-bd-ferragens .lp-tile-num');
  if (tile) tile.textContent = base.length + r.linhas.length;
};

/* Comprimento da barra direto da tela de processos (cabide sem barra no
   cadastro não tinha plano de corte). Grava em purchased_items.attrs.barra_mm. */
LOTES_UI.salvarBarra = async function (itemNome, inputId, btn) {
  const v = Number((document.getElementById(inputId) || {}).value);
  if (!(v > 100)) { alert('Informe o comprimento da barra em mm (ex.: 2440).'); return; }
  LOTES_UI.busy(btn, true, 'Salvando…');
  try {
    const sb = DATA.sb();
    const { data, error } = await sb.from('purchased_items').select('id, attrs').eq('name', itemNome);
    if (error) throw error;
    if (!data || !data.length) throw new Error('Item "' + itemNome + '" não achado no cadastro de itens comprados.');
    for (const it of data) {
      const attrs = Object.assign({}, it.attrs || {}, { barra_mm: v });
      const u = await sb.from('purchased_items').update({ attrs: attrs }).eq('id', it.id);
      if (u.error) throw u.error;
    }
    LOTES._procCache = {};
    APP.render();
  } catch (e) {
    console.error(e);
    alert('Não consegui salvar: ' + (e.message || e));
    LOTES_UI.busy(btn, false);
  }
};


/* CHAPA CORTADA NO PLANO (08/12, Matt: "quero que mostre aqui o que já foi
   cortado — que venha lá da máquina e deixe atualizado"). Cada chapa do plano
   ganha um selo: verde "✓ cortada dd/mm hh:mm" quando a seccionadora cortou
   (passada casada com a chapa pelo MAQD — mesma conta da coluna Cortadas da
   lista de lotes), "✓ cortada" quando o plano foi marcado como cortado à mão,
   cinza "aguardando corte" quando não. Atualiza sozinho a cada 1 min enquanto
   a tela tiver chapas. Horário = relógio da máquina. */
LOTES_UI._plCutCss = function () {
  if (document.getElementById('pl-cut-css')) return;
  const st = document.createElement('style'); st.id = 'pl-cut-css';
  st.textContent = '.pl-cut .pl-cut-b{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:10px;font-size:11.5px;font-weight:600;vertical-align:1px}' +
    '.pl-cut-b.ok{background:#e3f3e8;color:#1f6b3a;border:1px solid #a9d8b8}.pl-cut-b.quase{background:#fdf4e0;color:#8a6212;border:1px solid #ecd39a}' +
    '.pl-cut-b.nao{background:#f1f0ee;color:#8a867f;border:1px solid #dedad3}' +
    '.pl-cut-sum{display:inline-block;margin-left:8px;font-size:12px;font-weight:600;color:#1f6b3a}';
  document.head.appendChild(st);
};
LOTES_UI._plCutData = function (iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  const p2 = function (n) { return String(n).padStart(2, '0'); };
  return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
};
LOTES_UI._plCutBusy = false;
LOTES_UI._plCutLido = 0;
LOTES_UI._plCutAtualiza = async function (forca) {
  const els = document.querySelectorAll('.pl-cut[data-sid]');
  if (!els.length || LOTES_UI._plCutBusy) return;
  if (!forca && Date.now() - LOTES_UI._plCutLido < 60000 && !document.querySelector('.pl-cut[data-sid]:not([data-pronto])')) return;
  LOTES_UI._plCutBusy = true; LOTES_UI._plCutCss();
  let por = {}, ok = true;
  try {
    if (typeof MAQD !== 'undefined' && MAQD.chapasCortadas) {
      if (Date.now() - LOTES_UI._plCutLido >= 60000 && MAQD._porLote) MAQD._porLote.t = 0;   // força ler a máquina de novo
      por = await MAQD.chapasCortadas();
    } else ok = false;
  } catch (e) { ok = false; console.warn('[plano] chapas cortadas', e); }
  LOTES_UI._plCutLido = Date.now();
  const porPlano = {};
  document.querySelectorAll('.pl-cut[data-sid]').forEach(function (el) {
    const id = el.getAttribute('data-sid'), x = por[id], cutAt = el.getAttribute('data-cutat');
    let h;
    if (x && x.t) h = '<span class="pl-cut-b ' + (x.certo ? 'ok' : 'quase') + '" title="' + (x.certo ? 'Cortada pela seccionadora (etiquetas da passada batem com esta chapa)' : 'A máquina cortou uma chapa com este número, mas as etiquetas não confirmam — confira') + '. Horário do relógio da máquina.">✓ cortada ' + LOTES_UI._plCutData(x.t) + '</span>';
    else if ((x && x.manual) || cutAt) h = '<span class="pl-cut-b ok" title="Plano marcado como cortado (ou retalho confirmado)">✓ cortada' + (cutAt ? ' ' + LOTES_UI._plCutData(cutAt) : '') + '</span>';
    else h = ok ? '<span class="pl-cut-b nao" title="A máquina ainda não registrou o corte desta chapa">aguardando corte</span>' : '';
    if (el.innerHTML !== h) el.innerHTML = h;
    el.setAttribute('data-pronto', '1');
    const pid = el.getAttribute('data-plan'); porPlano[pid] = porPlano[pid] || { t: 0, c: 0 };
    porPlano[pid].t++; if ((x && (x.t || x.manual)) || cutAt) porPlano[pid].c++;
  });
  // por material: quantas chapas do grupo já cortadas
  document.querySelectorAll('details.erp-chapas-grupo').forEach(function (dt) {
    const g = dt.querySelector('.pl-cut-g [data-n]'); if (!g) return;
    const n = dt.querySelectorAll('.pl-cut-b.ok, .pl-cut-b.quase').length;
    g.textContent = ok ? n : '–';
  });
  // resumo no topo de cada plano aberto
  Object.keys(porPlano).forEach(function (pid) {
    const pp = porPlano[pid];
    document.querySelectorAll('.pl-cut-sum[data-plan="' + pid + '"]').forEach(function (el) {
      el.textContent = ok ? ('✂ ' + pp.c + ' de ' + pp.t + ' chapa(s) já cortada(s) pela máquina') : '';
    });
  });
  LOTES_UI._plCutBusy = false;
};
if (!LOTES_UI._plCutTimer) LOTES_UI._plCutTimer = setInterval(function () { LOTES_UI._plCutAtualiza(false); }, 2000);

/* ============================================================================
   EDITAR UMA LINHA DE PEÇA DO LOTE (08/12, migration 396)
   Matt: "antes de gerar o plano de corte, um editar na linha pra mudar
   qualquer informação; pra salvar tem que dar o nome e o motivo, e fica
   gravado quem fez e que horas". A linha vira campos no lugar; embaixo dela
   aparece Nome + Motivo + Salvar. Grava pela função erp.batch_piece_edit (muda
   a linha e grava o histórico juntos; recusa se o lote já tem plano).
   ============================================================================ */
LOTES_UI.lpCancela = function () {
  const td = document.querySelector('table.lp-t tr.lp-dell');
  if (td) td.classList.remove('lp-dell');
  if (td && !document.querySelector('table.lp-t tr.lp-edl')) { const x = document.querySelector('table.lp-t tr.lp-ed2'); if (x) x.remove(); }
  const tr = document.querySelector('table.lp-t tr.lp-edl');
  if (!tr) return;
  if (tr._orig != null) tr.innerHTML = tr._orig;
  tr.classList.remove('lp-edl');
  const t2 = document.querySelector('table.lp-t tr.lp-ed2');
  if (t2) t2.remove();
};

LOTES_UI.lpEdita = async function (btn, id) {
  if (LOTES_UI._lpTemPlano) {
    LOTES_UI.toast('Este lote já tem plano de corte. Apague o plano antes de editar peça — senão a etiqueta e o corte ficam diferentes da lista.', true);
    return;
  }
  const p = LOTES_UI._lpPecas && LOTES_UI._lpPecas[id];
  if (!p) return;
  LOTES_UI.lpCancela();
  const tr = btn.closest('tr');
  let colors = [];
  try { colors = await LOTES.colors(); } catch (e) { /* segue sem lista */ }
  const esc = UI.esc;
  const inp = function (k, v, tipo, extra) {
    return '<input data-k="' + k + '" type="' + (tipo || 'text') + '" value="' + esc(v == null ? '' : String(v)) + '"' + (extra || '') + '>';
  };
  const corOpts = '<option value="">— sem cor —</option>' + colors.map(function (c) {
    return '<option value="' + c.id + '"' + (c.id === p.color_id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
  }).join('') + (p.color_id && !colors.some(function (c) { return c.id === p.color_id; })
    ? '<option value="' + p.color_id + '" selected>' + esc(p.color_name || 'cor atual') + '</option>' : '');
  const fita = Number(p.edge_banding) || 0;
  tr._orig = tr.innerHTML;
  tr.classList.add('lp-edl');
  tr.innerHTML =
    '<td>' + inp('module_name', p.module_name) + '</td>' +
    '<td>' + inp('client_name', p.client_name) + '</td>' +
    '<td>' + inp('reference', p.reference) + '</td>' +
    '<td style="min-width:220px">' + inp('description', p.description) + '</td>' +
    '<td>' + inp('comprimento_mm', p.comprimento_mm, 'number', ' min="1" step="0.5" style="text-align:right"') + '</td>' +
    '<td>' + inp('largura_mm', p.largura_mm, 'number', ' min="1" step="0.5" style="text-align:right"') + '</td>' +
    '<td>' + inp('espessura_mm', p.espessura_mm, 'number', ' min="1" step="0.1" style="text-align:right;min-width:56px"') + '</td>' +
    '<td style="text-align:center"><input data-k="has_grain" type="checkbox"' + (p.has_grain ? ' checked' : '') + ' title="Tem veio (não gira na chapa)"></td>' +
    '<td style="min-width:150px"><div style="display:flex;gap:4px"><select data-k="edge_banding">' +
      '<option value="0"' + (fita === 0 ? ' selected' : '') + '>sem</option>' +
      '<option value="2"' + (fita === 2 ? ' selected' : '') + '>2 lados</option>' +
      '<option value="4"' + (fita === 4 ? ' selected' : '') + '>4 lados</option></select>' +
      inp('edge_band_m', Number(p.edge_band_m) || 0, 'number', ' min="0" step="0.01" title="Fita em metros (peça vinda de módulo)" style="width:62px;min-width:0"') + '</div></td>' +
    '<td>' + inp('quantity', p.quantity, 'number', ' min="1" step="1" style="text-align:right;min-width:50px"') + '</td>' +
    '<td style="min-width:160px"><select data-k="color_id" title="Cor (chapa)">' + corOpts + '</select></td>' +
    '<td class="mu" style="font-size:11px">editando</td>' +
    '<td><button type="button" class="lp-x" title="Cancelar" onclick="LOTES_UI.lpCancela()">✕</button></td>';
  // cor nova = espessura da cor (EGGER 19,5; plywood 18). Dá pra mudar depois.
  const selCor = tr.querySelector('[data-k="color_id"]');
  selCor.addEventListener('change', function () {
    const c = colors.find(function (x) { return x.id === selCor.value; });
    const e = tr.querySelector('[data-k="espessura_mm"]');
    if (c && e) e.value = LOTES.espessuraDaCor(c, Number(e.value));
  });
  let nome = '';
  try { nome = localStorage.getItem('erp_lote_editor_nome') || ''; } catch (e) { /* ok */ }
  const t2 = document.createElement('tr');
  t2.className = 'lp-ed2';
  t2.innerHTML = '<td colspan="13"><div class="lp-ed2b">' +
    '<label>Seu nome *<input type="text" class="lp-ed-nome" value="' + esc(nome) + '" style="width:180px"></label>' +
    '<label style="flex:1;min-width:260px">Motivo da alteração *<input type="text" class="lp-ed-motivo" placeholder="ex.: medida errada no PROMOB, cliente pediu outra cor…"></label>' +
    '<button type="button" class="erp-btn erp-btn-sm lp-ed-salvar">Salvar alteração</button>' +
    '<button type="button" class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.lpCancela()">Cancelar</button>' +
    '<span class="erp-xs erp-muted" style="flex-basis:100%">Fica gravado: seu nome, o motivo, o login e a hora — e como a linha era antes. ' +
      (p.source === 'manual' ? '' : 'Atenção: "Recarregar peças" refaz esta linha a partir do pedido e a edição se perde (o histórico fica).') + '</span>' +
    '<span class="lp-err"></span>' +
  '</div></td>';
  tr.after(t2);
  t2.querySelector('.lp-ed-salvar').addEventListener('click', function () { LOTES_UI.lpSalva(tr, t2, p, colors, this); });
  t2.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') t2.querySelector('.lp-ed-salvar').click(); if (ev.key === 'Escape') LOTES_UI.lpCancela(); });
  tr.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') LOTES_UI.lpCancela(); });
  (nome ? t2.querySelector('.lp-ed-motivo') : t2.querySelector('.lp-ed-nome')).focus();
};

LOTES_UI.lpSalva = async function (tr, t2, p, colors, btn) {
  const err = t2.querySelector('.lp-err');
  const erro = function (m) { err.textContent = m; };
  erro('');
  const nome = (t2.querySelector('.lp-ed-nome').value || '').trim();
  const motivo = (t2.querySelector('.lp-ed-motivo').value || '').trim();
  if (nome.length < 2) { erro('Escreva o seu nome.'); t2.querySelector('.lp-ed-nome').focus(); return; }
  if (motivo.length < 3) { erro('Escreva o motivo da alteração.'); t2.querySelector('.lp-ed-motivo').focus(); return; }
  const v = function (k) { const el = tr.querySelector('[data-k="' + k + '"]'); return el ? (el.type === 'checkbox' ? el.checked : el.value) : null; };
  const num = function (k) { return Number(String(v(k) || '').replace(',', '.')); };
  const novo = {
    module_name: (v('module_name') || '').trim(),
    client_name: (v('client_name') || '').trim(),
    reference: (v('reference') || '').trim(),
    description: (v('description') || '').trim(),
    comprimento_mm: LOTES.mmCorte(num('comprimento_mm')),
    largura_mm: LOTES.mmCorte(num('largura_mm')),
    espessura_mm: num('espessura_mm'),
    has_grain: !!v('has_grain'),
    edge_banding: Number(v('edge_banding')) || 0,
    edge_band_m: num('edge_band_m') || 0,
    quantity: Math.round(num('quantity')),
    color_id: v('color_id') || ''
  };
  if (!(novo.comprimento_mm > 0) || !(novo.largura_mm > 0) || !(novo.espessura_mm > 0)) { erro('Comprimento, largura e espessura têm que ser maiores que zero.'); return; }
  if (!(novo.quantity >= 1)) { erro('Quantidade mínima é 1.'); return; }
  if (novo.edge_band_m < 0) { erro('Fita em metros não pode ser negativa.'); return; }
  const cor = colors.find(function (c) { return c.id === novo.color_id; });
  novo.color_name = novo.color_id ? (cor ? cor.name : (p.color_name || '')) : '';
  // manda só o que mudou
  const igual = function (a, b) {
    if (typeof b === 'number' || typeof a === 'number') return Number(a || 0) === Number(b || 0);
    if (typeof b === 'boolean') return !!a === b;
    return String(a == null ? '' : a) === String(b == null ? '' : b);
  };
  const mud = {};
  Object.keys(novo).forEach(function (k) { if (!igual(p[k], novo[k])) mud[k] = novo[k]; });
  if (!('color_id' in mud)) delete mud.color_name;   // nome da cor só acompanha troca de cor
  if (!Object.keys(mud).length) { erro('Nada mudou na linha.'); return; }
  LOTES_UI.busy(btn, true, 'Salvando…');
  try {
    const r = await LOTES.erp().rpc('batch_piece_edit', { p_piece: p.id, p_changes: mud, p_name: nome, p_reason: motivo });
    if (r.error) throw r.error;
    try { localStorage.setItem('erp_lote_editor_nome', nome); } catch (e) { /* ok */ }
    APP.render();
    setTimeout(function () { LOTES_UI.toast('Linha alterada e registrada (' + nome + ').'); }, 50);
  } catch (e) {
    console.error(e);
    const m = (e && e.message) || '';
    erro(/batch_piece_edit|function .* does not exist|could not find the function/i.test(m)
      ? 'Falta rodar a migration 396 no Supabase (SQL Editor).'
      : (m || LOTES.explainError(e)));
    LOTES_UI.busy(btn, false);
  }
};

/* Histórico da linha (clique no selo "✎ editado"). */
LOTES_UI.lpHist = function (id) {
  const eds = (LOTES_UI._lpEdits && LOTES_UI._lpEdits[id]) || [];
  if (!eds.length) return;
  const NOMES = { module_name: 'Módulo', client_name: 'Cliente', reference: 'Ref.', description: 'Descrição', comprimento_mm: 'Compr.',
    largura_mm: 'Larg.', espessura_mm: 'Esp.', has_grain: 'Veio', edge_banding: 'Fita (lados)', edge_band_m: 'Fita (m)',
    quantity: 'Qtd', color_id: 'Cor', color_name: 'Cor', module_number: 'Nº módulo', po_name: 'PO' };
  const fmt = function (x) { return x == null || x === '' ? '—' : (x === true ? 'sim' : x === false ? 'não' : String(x)); };
  const txt = eds.map(function (e) {
    const linhas = (e.changed || []).filter(function (k) { return k !== 'color_id'; }).map(function (k) {
      return '   ' + (NOMES[k] || k) + ': ' + fmt(e.before && e.before[k]) + ' → ' + fmt(e.after && e.after[k]);
    });
    return new Date(e.edited_at).toLocaleString('pt-BR') + ' — ' + e.editor_name + (e.edited_by_email ? ' (' + e.edited_by_email + ')' : '') +
      '\nMotivo: ' + e.reason + '\n' + linhas.join('\n');
  }).join('\n\n');
  alert('Histórico de alterações desta linha\n\n' + txt);
};

/* APAGAR LINHA (08/12): mesma regra do editar — nome + motivo, só antes do
   plano. Grava a linha inteira no histórico (erp.batch_piece_delete). */
LOTES_UI.lpApaga = function (btn, id) {
  if (LOTES_UI._lpTemPlano) {
    LOTES_UI.toast('Este lote já tem plano de corte. Apague o plano antes de apagar peça.', true);
    return;
  }
  const p = LOTES_UI._lpPecas && LOTES_UI._lpPecas[id];
  if (!p) return;
  LOTES_UI.lpCancela();
  const tr = btn.closest('tr');
  tr.classList.add('lp-dell');
  let nome = '';
  try { nome = localStorage.getItem('erp_lote_editor_nome') || ''; } catch (e) { /* ok */ }
  const t2 = document.createElement('tr');
  t2.className = 'lp-ed2';
  t2.innerHTML = '<td colspan="13"><div class="lp-ed2b">' +
    '<b style="flex-basis:100%;color:#a33">Apagar esta linha do lote? (' + UI.esc(p.module_name || '') + ' · ' + UI.esc(p.description || '') + ' · ' +
      p.comprimento_mm + ' × ' + p.largura_mm + ' · qtd ' + p.quantity + ')</b>' +
    '<label>Seu nome *<input type="text" class="lp-ed-nome" value="' + UI.esc(nome) + '" style="width:180px"></label>' +
    '<label style="flex:1;min-width:260px">Motivo *<input type="text" class="lp-ed-motivo" placeholder="ex.: peça duplicada, cliente tirou o módulo…"></label>' +
    '<button type="button" class="erp-btn-danger erp-btn-sm lp-ed-salvar">Apagar linha</button>' +
    '<button type="button" class="erp-btn-secondary erp-btn-sm" onclick="LOTES_UI.lpCancela()">Cancelar</button>' +
    '<span class="erp-xs erp-muted" style="flex-basis:100%">Fica gravado: seu nome, o motivo, o login, a hora e a linha inteira como era. ' +
      (p.source === 'manual' ? '' : 'Atenção: "Recarregar peças" traz esta linha de volta a partir do pedido.') + '</span>' +
    '<span class="lp-err"></span>' +
  '</div></td>';
  tr.after(t2);
  const ok = t2.querySelector('.lp-ed-salvar');
  ok.addEventListener('click', async function () {
    const err = t2.querySelector('.lp-err');
    const n = (t2.querySelector('.lp-ed-nome').value || '').trim();
    const m = (t2.querySelector('.lp-ed-motivo').value || '').trim();
    if (n.length < 2) { err.textContent = 'Escreva o seu nome.'; return; }
    if (m.length < 3) { err.textContent = 'Escreva o motivo.'; return; }
    LOTES_UI.busy(ok, true, 'Apagando…');
    try {
      const r = await LOTES.erp().rpc('batch_piece_delete', { p_piece: id, p_name: n, p_reason: m });
      if (r.error) throw r.error;
      try { localStorage.setItem('erp_lote_editor_nome', n); } catch (e) { /* ok */ }
      APP.render();
      setTimeout(function () { LOTES_UI.toast('Linha apagada e registrada (' + n + ').'); }, 50);
    } catch (e) {
      console.error(e);
      const msg = (e && e.message) || '';
      err.textContent = /batch_piece_delete|does not exist|could not find the function/i.test(msg)
        ? 'Falta rodar a migration 396 (nova versão) no Supabase.' : (msg || LOTES.explainError(e));
      LOTES_UI.busy(ok, false);
    }
  });
  t2.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') LOTES_UI.lpCancela(); });
  (nome ? t2.querySelector('.lp-ed-motivo') : t2.querySelector('.lp-ed-nome')).focus();
};

LOTES_UI.lpHistApagadas = function () {
  const l = LOTES_UI._lpApagadas || [];
  if (!l.length) return;
  alert('Linhas apagadas deste lote\n\n' + l.map(function (e) {
    const b = e.before || {};
    return new Date(e.edited_at).toLocaleString('pt-BR') + ' — ' + e.editor_name + (e.edited_by_email ? ' (' + e.edited_by_email + ')' : '') +
      '\nMotivo: ' + e.reason + '\nLinha: ' + (b.module_name || '—') + ' · ' + (b.reference || '') + ' · ' + (b.description || '') +
      ' · ' + b.comprimento_mm + ' × ' + b.largura_mm + ' × ' + b.espessura_mm + ' · ' + (b.color_name || 'sem cor') + ' · qtd ' + b.quantity;
  }).join('\n\n'));
};
