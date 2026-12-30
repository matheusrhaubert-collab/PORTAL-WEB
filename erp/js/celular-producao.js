/* App do celular — CONTROLE DE PRODUÇÃO (29/12/2026). Toda a equipe, SEM valor nenhum.
 *
 * Matt: "um botão controle de produção pra todo mundo: em cima o que está em produção
 * e o que tem pra fazer, tantas peças desse lote; a produção diária, quantas cortadas,
 * furadas; e o histórico embaixo, sempre o mês vigente, só das peças apontadas, em
 * coluna e com a média. Jogo o dedo pra direita e vejo os meses anteriores".
 *
 * SÓ LÊ. Serra e fila = CEL.pgCarrega (mesma Programação do app). Cortadas = passadas
 * da serra casadas com o plano (MAQD, igual Máquina · dia a dia). Furadas = NcStudio da
 * furadeira (evento 'furo'). Apontadas = piece_scans. Retrabalho (lote Refazer) fica
 * sempre à parte e não entra em produção nem no histórico.
 */
CEL.CP = { mes: 0, meses: {}, dia: null, topo: null, sel: null };
CEL.cpCk = function (r) { if (r.error) throw r.error; return r.data || []; };
CEL.cpN = function (n) { return (Number(n) || 0).toLocaleString('pt-BR'); };

CEL.telaControle = function () {
  CEL.tela = 'controle'; CEL._religa = null;
  CEL.CP.mes = 0; CEL.CP.sel = null;
  const w = '<div class="cel-msg">Carregando…</div>';
  CEL.render(CEL.topo('Controle de produção') + '<div id="cp-topo">' + (CEL.CP.topo || w) + '</div><h2 class="pg-h">Hoje</h2><div id="cp-dia">' + (CEL.CP.dia || w) + '</div><h2 class="pg-h">Peças apontadas no mês</h2><div id="cp-mes">' + w + '</div>');
  const el = CEL.$('cp-mes'); let x0 = null, y0 = 0;
  el.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', function (e) {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) CEL.cpVai(dx > 0 ? 1 : -1);   // dedo pra direita = mês anterior
  }, { passive: true });
  CEL.cpTudo();
};
CEL.cpTudo = function () { CEL.cpTopo(); CEL.cpDia(); CEL.cpMes(); };
CEL.cpPoe = function (id, h) { const el = CEL.$(id); if (CEL.tela === 'controle' && el && el._h !== h) { el._h = h; el.innerHTML = h; } };
CEL.cpErro = function (id, e) { console.error('[controle]', id, e); const el = CEL.$(id); if (CEL.tela === 'controle' && el && !el._h) el.innerHTML = '<div class="cel-card err"><div class="s">' + CEL.esc(CEL.erro(e)) + '</div></div>'; };

/* ---------------- 1) em produção e próximos ---------------- */
CEL.cpTopo = async function () {
  if (CEL.CP._lt) return; CEL.CP._lt = true;
  try {
    const erp = CEL.erp(), D = await CEL.pgCarrega();
    const conta = async function (b) { const r = await erp.from('piece_scans').select('id', { count: 'exact', head: true }).eq('batch_id', b.id); if (r.error) throw r.error; b._ap = r.count || 0; };
    // já cortado (ou enviado) e ainda com peça sem apontar: continua em produção
    const usados = new Set(D.serra.concat(D.fila).map(function (b) { return b.id; }));
    const l = CEL.cpCk(await erp.from('batches').select('id, code, name, created_at, queue_sent_at, batch_pieces(quantity, duplado_role), batch_orders(order_id), cut_plans(id, status, kind)')
      .not('status', 'in', '(concluido,cancelado)').gte('created_at', new Date(Date.now() - 60 * 86400000).toISOString()).order('created_at', { ascending: false }).limit(200))
      .filter(function (b) { return !usados.has(b.id) && (b.cut_plans || []).some(function (p) { return p.status !== 'cancelado'; }); });
    l.forEach(function (b) { b._pecas = (b.batch_pieces || []).reduce(function (n, p) { return n + (p.duplado_role === 'blank' ? 0 : Number(p.quantity) || 0); }, 0); });
    const oids = Array.from(new Set(l.reduce(function (a, b) { return a.concat((b.batch_orders || []).map(function (o) { return o.order_id; })); }, []).filter(Boolean))), fim = {};
    for (let i = 0; i < oids.length; i += 150) CEL.cpCk(await DATA.sb().from('orders').select('id, status, delivered_at').in('id', oids.slice(i, i + 150))).forEach(function (o) { fim[o.id] = !!(o.delivered_at || o.status === 'delivered'); });
    const abertos = l.filter(function (b) { const os = (b.batch_orders || []).map(function (o) { return o.order_id; }).filter(Boolean); return b._pecas && !(os.length && os.every(function (id) { return fim[id]; })); });
    const ver = D.serra.concat(abertos); for (let i = 0; i < ver.length; i += 10) await Promise.all(ver.slice(i, i + 10).map(conta));
    const cortados = abertos.filter(function (b) {
      const foi = b.queue_sent_at || (b.cut_plans || []).some(function (p) { return p.status === 'cortado'; });
      return b._ap < b._pecas && (foi || b._ap > 0);   // plano salvo sem corte e sem apontamento ainda não começou
    });
    const cab = function (b) { return '<div class="cp-l"><div><b>' + CEL.esc(b.code) + '</b> ' + CEL.esc(b.name || '') + (LOTES.ehRefazer(b) ? ' <span class="pg-novo pg-urg">URGENTE</span>' : '') + '</div><b>' + CEL.cpN(b._pecas) + '</b></div>'; };
    const barra = function (b) { return '<div class="pg-bar"><i style="width:' + (b._pecas ? Math.min(100, 100 * b._ap / b._pecas) : 0) + '%"></i></div>'; };
    const soma = function (x) { return x.reduce(function (n, b) { return n + b._pecas; }, 0); };
    const prod = D.serra.concat(cortados);
    const h = '<h2 class="pg-h">Em produção <small>' + prod.length + (prod.length === 1 ? ' lote, ' : ' lotes, ') + CEL.cpN(soma(prod)) + ' peças</small></h2>' +
      (D.serra.map(function (b) {
        return '<div class="cel-card pg-serra">' + cab(b) + barra(b) + '<div class="k">Na serra: ' + (b._espera ? 'esperando a máquina, ' + b._tot + ' chapas' : b._cut + ' de ' + b._tot + ' chapas cortadas') + ' · ' + CEL.cpN(b._ap) + ' apontadas</div></div>';
      }).join('') + cortados.map(function (b) {
        return '<div class="cel-card">' + cab(b) + barra(b) + '<div class="k">Já passou pelo corte · ' + CEL.cpN(b._ap) + ' apontadas, faltam ' + CEL.cpN(b._pecas - b._ap) + '</div></div>';
      }).join('') || '<div class="cel-msg">Nada em produção agora.</div>') +
      '<h2 class="pg-h">Próximos <small>' + D.fila.length + (D.fila.length === 1 ? ' lote, ' : ' lotes, ') + CEL.cpN(soma(D.fila)) + ' peças</small></h2>' +
      (D.fila.length ? '<div class="cel-card">' + (function () {
        return D.fila.map(function (b, i) { return '<div class="cp-f"><div class="cp-l"><div><span class="cp-i">' + (i + 1) + '</span> <b>' + CEL.esc(b.code) + '</b> ' + CEL.esc(b.name || '') + '</div><b>' + CEL.cpN(b._pecas) + '</b></div></div>'; }).join('');
      })() + '</div>' : '<div class="cel-msg">Nenhum lote na fila.</div>');
    CEL.CP.topo = h; CEL.cpPoe('cp-topo', h);
  } catch (e) { CEL.cpErro('cp-topo', e); } finally { CEL.CP._lt = false; }
};

/* ---------------- 2) hoje ---------------- */
CEL.cpCortadas = async function (ini) {   // mesma conta do Máquina · dia a dia, só de hoje
  const erp = CEL.erp(), a = ini.toISOString();
  const evs = await MAQD._todas(function () {
    return erp.from('machine_events').select('id, event_at, tipo, detalhe').eq('machine', MAQD.MAQ).in('tipo', ['etiqueta', 'contador', 'plano', 'plano_atual', 'corte_manual', 'alarme'])
      .gte('event_at', a).order('event_at', { ascending: true }).order('id', { ascending: true });
  });
  let antes = [];
  for (const t of ['plano', 'plano_atual']) antes = antes.concat(CEL.cpCk(await erp.from('machine_events').select('id, event_at, tipo, detalhe').eq('machine', MAQD.MAQ).eq('tipo', t).lt('event_at', a).order('event_at', { ascending: false }).limit(1)));
  antes.sort(function (x, y) { return x.event_at < y.event_at ? -1 : 1; });
  const d = MAQD.calcula(antes.concat(evs));
  await MAQD.casaComPlano(d.chapas); MAQD.resumos(d);
  return d.dias[MAQD.diaDe(ini)] || { pecas: 0, retrab: 0, inteira: 0, retalho: 0, nao: 0 };
};
CEL.cpDia = async function () {
  if (CEL.CP._ld) return; CEL.CP._ld = true;
  try {
    const erp = CEL.erp(), n = new Date(), ini = new Date(n.getFullYear(), n.getMonth(), n.getDate()), a = ini.toISOString();
    const ou = function (p) { return p.then(function (v) { return { v: v }; }, function (e) { console.warn('[controle] hoje', e); return { erro: true }; }); };   // um que falhe não esconde os outros
    const q = await Promise.all([
      ou(CEL.cpCortadas(ini)),
      ou(MAQD._todas(function () { return erp.from('machine_events').select('id, detalhe').eq('machine', 'furadeira').eq('tipo', 'furo').gte('event_at', a).order('id'); })),
      ou(MAQD._todas(function () { return erp.from('piece_scans').select('id, batch_id').gte('scanned_at', a).order('id'); })),
      LOTES.idsRefazer()
    ]);
    const fur = new Set(); (q[1].v || []).forEach(function (e) { const p = String(e.detalhe || '').split('|'); if (p[1] === 'Done') fur.add(p[0]); });
    const ap = (q[2].v || []).filter(function (s) { return !q[3].has(s.batch_id); }).length, apR = (q[2].v || []).length - ap;
    const cx = function (cor, tit, x, val, sub) { return '<div class="cp-k" style="background:' + cor + '"><small>' + tit + '</small><b>' + (x.erro ? '—' : CEL.cpN(val)) + '</b><small>' + (x.erro ? 'não consegui ler' : sub) + '</small></div>'; };
    const c = q[0].v || {}, ch = (c.inteira || 0) + (c.retalho || 0) + (c.nao || 0);
    const h = '<div class="cp-ks">' + cx('#2c5d8a', 'Cortadas', q[0], c.pecas, CEL.cpN(ch) + ' chapas') + cx('#5b4a86', 'Furadas', q[1], fur.size, 'na furadeira') + cx('#2f6f4f', 'Apontadas', q[2], ap, 'prontas') + '</div>' +
      (c.nao ? '<div class="cel-msg">' + c.nao + ' chapa(s) cortada(s) sem plano identificado: as peças delas não estão na conta.</div>' : '') +
      (c.retrab || apR ? '<div class="cel-msg">Retrabalho, fora da produção: ' + CEL.cpN(c.retrab) + ' cortadas, ' + CEL.cpN(apR) + ' apontadas.</div>' : '');
    CEL.CP.dia = h; CEL.cpPoe('cp-dia', h);
  } catch (e) { CEL.cpErro('cp-dia', e); } finally { CEL.CP._ld = false; }
};

/* ---------------- 3) mês ---------------- */
CEL.cpVai = function (d) { const m = CEL.CP.mes + d; if (m < 0) return; CEL.CP.mes = m; CEL.CP.sel = null; CEL.cpMes(); };
CEL.cpSel = function (i) { CEL.CP.sel = CEL.CP.sel === i ? null : i; CEL.cpMes(); };
CEL.cpLeMes = async function (m) {
  const c = CEL.CP.meses[m.k]; if (c && (m.passado || Date.now() - c.t < 55000)) return c.v;
  const erp = CEL.erp(), rf = await LOTES.idsRefazer(), v = new Array(m.dias).fill(0);
  (await MAQD._todas(function () { return erp.from('piece_scans').select('id, batch_id, scanned_at').gte('scanned_at', m.ini.toISOString()).lt('scanned_at', m.fim.toISOString()).order('id'); }))
    .forEach(function (s) { if (!rf.has(s.batch_id)) v[new Date(s.scanned_at).getDate() - 1]++; });
  try { CEL.CP.inicio = await LOTES.inicioApontamento(); } catch (e) { console.warn('[controle] início', e); }
  CEL.CP.meses[m.k] = { t: Date.now(), v: v };
  return v;
};
CEL.cpMes = async function () {
  const n = new Date(), off = CEL.CP.mes, ini = new Date(n.getFullYear(), n.getMonth() - off, 1), fim = new Date(n.getFullYear(), n.getMonth() - off + 1, 1);
  const m = { k: ini.getFullYear() + '-' + ini.getMonth(), ini: ini, fim: fim, passado: off > 0, dias: Math.round((fim - ini) / 86400000) };
  const nome = ini.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const cab = '<div class="cp-nav"><button class="cel-chip" onclick="CEL.cpVai(1)">‹</button><b>' + nome.charAt(0).toUpperCase() + nome.slice(1) + '</b><button class="cel-chip" onclick="CEL.cpVai(-1)"' + (off ? '' : ' disabled style="opacity:.3"') + '>›</button></div>';
  if (!CEL.CP.meses[m.k]) CEL.cpPoe('cp-mes', '<div class="cel-card">' + cab + '<div class="cel-msg">Carregando…</div></div>');
  try {
    const v = await CEL.cpLeMes(m); if (CEL.CP.mes !== off) return;
    // 30/12 (Matt): segunda a sexta sempre conta, mesmo zero; fim de semana e feriado não
    const dDe = function (i) { return new Date(ini.getFullYear(), ini.getMonth(), i + 1); }, lst = v.map(function (x, i) { return { d: dDe(i), n: x }; });
    const tot = v.reduce(function (a, b) { return a + b; }, 0), md = LOTES.mediaDias(lst, CEL.CP.inicio), med = Math.round(md.med);
    const max = Math.max.apply(null, v.concat([1])), W = 340, H = 150, T = 16, cw = W / m.dias, s = CEL.CP.sel, hoje = off ? -1 : n.getDate() - 1;
    const y = function (x) { return T + H - (x / max) * H; };
    let g = '';
    v.forEach(function (x, i) {
      const on = s === i;
      if (x) g += '<rect x="' + (i * cw + 1).toFixed(1) + '" y="' + y(x).toFixed(1) + '" width="' + (cw - 2).toFixed(1) + '" height="' + (T + H - y(x)).toFixed(1) + '" rx="2" fill="' + (on ? '#f4f1ea' : i === hoje ? '#8fd6ae' : '#4f9d78') + '"/>';
      else if (LOTES.contaNaMedia(dDe(i), 0, CEL.CP.inicio)) g += '<text x="' + (i * cw + cw / 2).toFixed(1) + '" y="' + (T + H - 3) + '" text-anchor="middle" class="cp-ax" style="fill:#ff9f8f;font-weight:700">0</text>';
      if (i === 0 || (i + 1) % 5 === 0) g += '<text x="' + (i * cw + cw / 2).toFixed(1) + '" y="' + (T + H + 13) + '" text-anchor="middle" class="cp-ax">' + (i + 1) + '</text>';
      g += '<rect x="' + (i * cw).toFixed(1) + '" y="0" width="' + cw.toFixed(1) + '" height="' + (T + H + 16) + '" fill="transparent" onclick="CEL.cpSel(' + i + ')"/>';
    });
    if (med) g += '<line x1="0" x2="' + W + '" y1="' + y(med).toFixed(1) + '" y2="' + y(med).toFixed(1) + '" stroke="#ffcf70" stroke-width="1.5" stroke-dasharray="6 4" pointer-events="none"/>';
    const im = v.indexOf(max);
    const d = s != null ? new Date(ini.getFullYear(), ini.getMonth(), s + 1) : null;
    CEL.cpPoe('cp-mes', '<div class="cel-card">' + cab +
      '<div class="cp-tot"><div><b>' + CEL.cpN(tot) + '</b><small>peças no mês</small></div><div><b style="color:#ffcf70">' + CEL.cpN(med) + '</b><small>média por dia de trabalho</small></div></div>' +
      (md.dias ? '<div class="k">' + md.dias + (md.dias === 1 ? ' dia' : ' dias') + ' na média' + (md.zeros ? ', ' + md.zeros + (md.zeros === 1 ? ' zerado' : ' zerados') : '') + (off || n.getHours() >= LOTES.FIM_EXPEDIENTE ? '' : '. Hoje entra depois das ' + LOTES.FIM_EXPEDIENTE + 'h') + '.</div>' : '') +
      '<svg viewBox="0 0 ' + W + ' ' + (T + H + 18) + '" class="cp-svg" role="img" aria-label="Peças apontadas por dia">' + g + '</svg>' +
      '<div class="k">' + (d ? d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }) + ': <b>' + CEL.cpN(v[s]) + ' peças</b>' + (!v[s] && LOTES.feriado(d) ? ' (' + LOTES.feriado(d) + ')' : '') : tot ? 'Melhor dia: ' + (im + 1) + ', com ' + CEL.cpN(max) + ' peças. Toque numa coluna pra ver o dia.' : 'Nenhuma peça apontada neste mês.') + '</div></div>');
  } catch (e) { CEL.cpErro('cp-mes', e); }
};
setInterval(function () { if (CEL.tela === 'controle' && !document.hidden) CEL.cpTudo(); }, 60000);
