/* App do celular — REIMPRIMIR ETIQUETA (29/12/2026). Toda a equipe.
 *
 * Matt: "imprimir etiquetas rasuradas ou faltantes: busco o lote, a cor, o tamanho
 * da peça que eu posso medir, e me dá as opções. Se alguma já foi apontada, elimina
 * da lista, assim a gente identifica qual é a peça que está sem etiqueta".
 *
 * Aqui só escolhe e põe na fila: erp.print_jobs, impressora 'etiquetas' (mesma tabela
 * da 432, SEM migration). Quem desenha e imprime é a tela #/impressora-etiquetas do
 * ERP aberta no computador da impressora (erp/js/estacao-etiquetas.js): a etiqueta
 * sai com o MESMO desenho e o MESMO código da original.
 */
CEL.ET_TOL = 5;   // mm: diferença aceita entre a medida da trena e a do plano (fita, trena)
CEL.et = { lotes: null, busca: '', lote: null, pecas: null, cor: '', c: '', l: '', todas: false, fila: {} };

CEL.etCk = function (r) { if (r.error) throw r.error; return r.data || []; };
CEL.etPag = async function (monta) {
  let out = [];
  for (let de = 0; de < 60000; de += 1000) { const r = CEL.etCk(await monta().range(de, de + 999)); out = out.concat(r); if (r.length < 1000) break; }
  return out;
};

/* ---------------- 1) lote ---------------- */
CEL.telaEtiqueta = async function () {
  CEL.tela = 'etiqueta'; CEL._religa = null;
  CEL.et = { lotes: null, busca: '', lote: null, pecas: null, cor: '', c: '', l: '', todas: false, fila: {} };
  CEL.render(CEL.topo('Reimprimir etiqueta') + '<div id="et-imp"></div><div class="cel-form"><label>Qual é o lote?<input id="et-b" placeholder="número ou nome" autocomplete="off" oninput="CEL.et.busca=this.value;CEL.etLotes()"></label></div><div id="et-l"><div class="cel-msg">Carregando os lotes…</div></div>');
  CEL.etImpressora();
  try {
    const l = CEL.etCk(await CEL.erp().from('batches').select('id, code, name, created_at, cut_plans(id, status)').neq('status', 'cancelado').order('created_at', { ascending: false }).limit(200));
    if (CEL.tela !== 'etiqueta') return;
    CEL.et.lotes = l.filter(function (b) { return (b.cut_plans || []).some(function (p) { return p.status !== 'cancelado'; }); });
    CEL.etLotes();
  } catch (e) { const el = CEL.$('et-l'); if (el) el.innerHTML = '<div class="cel-card err"><div class="s">' + CEL.esc(CEL.erro(e)) + '</div></div>'; }
};
CEL.etLotes = function () {
  const el = CEL.$('et-l'); if (!el || !CEL.et.lotes) return;
  const q = CEL.et.busca.toLowerCase().trim();
  const l = CEL.et.lotes.filter(function (b) { return !q || (b.code + ' ' + (b.name || '')).toLowerCase().indexOf(q) >= 0; }).slice(0, 30);
  el.innerHTML = l.map(function (b) {
    return '<button class="cel-card et-bt" onclick="CEL.etLote(\'' + b.id + '\')"><b>' + CEL.esc(b.code) + '</b><span>' + CEL.esc(b.name || '') + '</span></button>';
  }).join('') || '<div class="cel-msg">Nenhum lote com esse nome.</div>';
};

/* ---------------- 2) cor e medida ---------------- */
CEL.etLote = async function (id) {
  const b = CEL.et.lotes.find(function (x) { return x.id === id; }); if (!b) return;
  CEL.et.lote = b; CEL.et.pecas = null; CEL.et.cor = '';
  CEL.tela = 'etiqueta-peca';
  CEL.render(CEL.topo('Reimprimir etiqueta') + '<div class="cel-msg">Lendo as peças do ' + CEL.esc(b.code) + '…</div>');
  try { await CEL.etLePecas(); if (CEL.tela === 'etiqueta-peca') CEL.etDesenha(); }
  catch (e) { if (CEL.tela === 'etiqueta-peca') CEL.render(CEL.topo('Reimprimir etiqueta') + '<div class="cel-card err"><div class="s">' + CEL.esc(CEL.erro(e)) + '</div></div><button class="cel-link" onclick="CEL.telaEtiqueta()">Escolher outro lote</button>'); }
};
CEL.etLePecas = async function () {
  const erp = CEL.erp(), b = CEL.et.lote;
  const planos = CEL.etCk(await erp.from('cut_plans').select('id, code, version, status').eq('batch_id', b.id)).filter(function (p) { return p.status !== 'cancelado'; });
  // plano mais novo primeiro, refilo de duplado (versão negativa) por último: peça em 2 planos = etiqueta do mais novo
  planos.sort(function (x, y) { return (y.version > 0 ? 1 : 0) - (x.version > 0 ? 1 : 0) || y.version - x.version; });
  const visto = {}, out = [];
  for (const p of planos) {
    const l = await CEL.etPag(function () { return erp.from('cut_plan_pieces').select('id, plan_id, piece_code, batch_piece_id, w_mm, h_mm, rotated, color_name, espessura_mm, reference, module_name, module_number, client_name, po_name').eq('plan_id', p.id).order('piece_code'); });
    const uni = {}, meus = {};
    l.forEach(function (x) {   // N etiquetas da mesma linha = unidades 1..N por ordem de código (igual ao Apontar)
      const k = x.batch_piece_id; if (k) { uni[k] = (uni[k] || 0) + 1; x.unit = uni[k]; if (visto[k]) return; meus[k] = true; }
      out.push(x);
    });
    Object.assign(visto, meus);
  }
  const q = await Promise.all([
    CEL.etPag(function () { return erp.from('piece_scans').select('id, batch_piece_id, unit_idx, piece_code').eq('batch_id', b.id).order('id'); }),
    erp.from('piece_rework').select('orig_piece_code').eq('orig_batch_id', b.id).limit(1000)
  ]);
  const ap = new Set(), cod = new Set();
  q[0].forEach(function (s) { ap.add(s.batch_piece_id + '|' + s.unit_idx); if (s.piece_code) cod.add(s.piece_code); });
  const rf = new Set((q[1].data || []).map(function (r) { return r.orig_piece_code; }));
  out.forEach(function (x) {
    const d = LOTES.dimsPeca(x); x.c = d.c; x.l = d.l;
    x.apontada = cod.has(x.piece_code) || (x.batch_piece_id && ap.has(x.batch_piece_id + '|' + x.unit));
    x.refeita = rf.has(x.piece_code);
  });
  CEL.et.pecas = out;
};
CEL.etDesenha = function () {
  const E = CEL.et, cores = {};
  E.pecas.forEach(function (p) { const k = p.color_name || 'sem cor'; const c = cores[k] = cores[k] || { n: 0, falta: 0 }; c.n++; if (!p.apontada) c.falta++; });
  const ks = Object.keys(cores).sort();
  if (!E.cor && ks.length === 1) E.cor = ks[0];
  CEL.render('<div class="cel-top"><button class="cel-back" onclick="CEL.telaEtiqueta()">‹</button><h1>' + CEL.esc(E.lote.code) + '</h1></div><div id="et-imp"></div>' +
    '<div class="cel-msg">' + CEL.esc(E.lote.name || '') + '</div>' +
    '<div class="cel-chips">' + ks.map(function (k, i) { return '<button class="cel-chip' + (E.cor === k ? ' on' : '') + '" data-k="' + i + '" onclick="CEL.etCor(' + i + ')">' + CEL.esc(k) + ' <small>' + cores[k].falta + '</small></button>'; }).join('') + '</div>' +
    '<div class="cel-form"><div>Meça a peça, em mm (em qualquer ordem)</div><div class="cel-row">' +
      '<label>Um lado<input id="et-c" type="number" inputmode="numeric" value="' + CEL.esc(E.c) + '" oninput="CEL.et.c=this.value;CEL.etLista()"></label>' +
      '<label>Outro lado<input id="et-m" type="number" inputmode="numeric" value="' + CEL.esc(E.l) + '" oninput="CEL.et.l=this.value;CEL.etLista()"></label></div></div>' +
    '<div id="et-res"></div>');
  CEL.et._cores = ks;
  CEL.etLista(); CEL.etImpressora();
};
CEL.etCor = function (i) { CEL.et.cor = CEL.et._cores[i]; CEL.etDesenha(); };
/* distância entre a medida digitada e a peça, nos dois sentidos; null = não serve */
CEL.etDist = function (p, a, b) {
  const T = CEL.ET_TOL, d = function (x, y) { const z = Math.abs(x - y); return z <= T ? z : null; };
  if (a && b) {
    const v = [[d(p.c, a), d(p.l, b)], [d(p.c, b), d(p.l, a)]].filter(function (x) { return x[0] != null && x[1] != null; }).map(function (x) { return x[0] + x[1]; });
    return v.length ? Math.min.apply(null, v) : null;
  }
  const m = a || b; if (!m) return 0;
  const v = [d(p.c, m), d(p.l, m)].filter(function (x) { return x != null; });
  return v.length ? Math.min.apply(null, v) : null;
};
CEL.etLista = function () {
  const el = CEL.$('et-res'), E = CEL.et; if (!el) return;
  if (!E.cor) { el.innerHTML = '<div class="cel-msg">Escolha a cor.</div>'; return; }
  const a = Number(E.c) || 0, b = Number(E.l) || 0;
  const bate = E.pecas.filter(function (p) { return (p.color_name || 'sem cor') === E.cor; }).map(function (p) { return { p: p, d: CEL.etDist(p, a, b) }; }).filter(function (x) { return x.d != null; });
  const fora = bate.filter(function (x) { return x.p.apontada; }).length;
  const l = bate.filter(function (x) { return E.todas || !x.p.apontada; }).sort(function (x, y) { return x.d - y.d || String(x.p.piece_code).localeCompare(String(y.p.piece_code)); });
  const ver = l.slice(0, 40);
  el.innerHTML = '<div class="cel-msg"><b>' + (a || b ? l.length + (l.length === 1 ? ' opção' : ' opções') : 'Digite a medida pra filtrar. ' + l.length + ' peças') + '</b>' +
      (fora ? '. ' + fora + (fora > 1 ? ' já apontadas' : ' já apontada') + (E.todas ? ' (aparecendo). ' : ', fora da lista. ') + '<button class="et-ver" onclick="CEL.et.todas=!CEL.et.todas;CEL.etLista()">' + (E.todas ? 'esconder' : 'ver também') + '</button>' : '') + '</div>' +
    ver.map(function (x) {
      const p = x.p, st = E.fila[p.piece_code];
      return '<div class="cel-card et-p"><div><div class="s"><b>' + CEL.esc(p.reference || 'Peça') + '</b> · ' + CEL.mm(p.c) + ' × ' + CEL.mm(p.l) + '</div>' +
        '<div class="k">' + CEL.esc([p.module_number ? 'MÓD ' + p.module_number : '', p.module_name, p.po_name, p.client_name].filter(Boolean).join(' · ')) + '</div>' +
        '<div class="k">' + CEL.esc(p.piece_code) + (p.apontada ? ' · já apontada' : '') + (p.refeita ? ' · <b>mandaram refazer esta</b>' : '') + '</div>' +
        '<div class="k et-st" id="et-s-' + CEL.esc(p.piece_code) + '">' + (st || '') + '</div></div>' +
        '<button onclick="CEL.etImprime(\'' + CEL.esc(p.piece_code) + '\', this)">🖨<small>Imprimir</small></button></div>';
    }).join('') + (l.length > 40 ? '<div class="cel-msg">e mais ' + (l.length - 40) + '. Digite a medida pra diminuir a lista.</div>' : '') +
    (!l.length ? '<div class="cel-msg">' + (fora ? 'Todas as peças desse tamanho já foram apontadas.' : 'Nenhuma peça desta cor com essa medida (aceito ' + CEL.ET_TOL + ' mm de diferença).') + '</div>' : '');
};

/* ---------------- 3) fila ---------------- */
CEL.etGarante = async function () {   // a impressora na tabela da 432 (a equipe já pode gravar nela)
  const erp = CEL.erp(), r = CEL.etCk(await erp.from('print_printers').select('id').eq('id', 'etiquetas').limit(1));
  if (r.length) return;
  const i = await erp.from('print_printers').insert({ id: 'etiquetas', machine: 'escritorio', name: 'Etiquetas do escritório', ip: 'local', updated_at: '2000-01-01T00:00:00Z' });
  if (i.error && i.error.code !== '23505') throw i.error;
};
CEL.etImpressora = async function () {
  let h = '';
  try {
    const r = CEL.etCk(await CEL.erp().from('print_printers').select('updated_at').eq('id', 'etiquetas').limit(1));
    if (!r.length || Date.now() - new Date(r[0].updated_at).getTime() > 120000) h = '<div class="cel-card warn"><div class="s">A impressora de etiquetas está desligada ou a tela dela está fechada no computador. Pode mandar: a etiqueta sai quando ela voltar.</div></div>';
  } catch (e) { h = '<div class="cel-card err"><div class="s">' + CEL.esc(CEL.erro(e)) + '</div></div>'; }
  const el = CEL.$('et-imp'); if (el) el.innerHTML = h;
};
CEL.etSt = function (code, t) { CEL.et.fila[code] = t; const el = document.getElementById('et-s-' + code); if (el) el.innerHTML = t; };
CEL.etImprime = async function (code, btn) {
  const p = CEL.et.pecas.find(function (x) { return x.piece_code === code; }); if (!p || btn.disabled) return;
  btn.disabled = true; CEL.etSt(code, 'Mandando…');
  try {
    await CEL.etGarante();
    const r = await CEL.erp().from('print_jobs').insert({ printer: 'etiquetas', plan_id: p.plan_id, kind: 'etiqueta', title: code, pages: 1, format: 'etiqueta', status: 'fila' }).select('id').single();
    if (r.error) throw r.error;
    CEL.etSt(code, 'Na fila da impressora…');
    CEL.etAcompanha(code, r.data.id, 0);
  } catch (e) { CEL.etSt(code, '✕ ' + CEL.esc(CEL.erro(e))); }
  setTimeout(function () { btn.disabled = false; }, 4000);   // toque duplo não imprime duas
};
CEL.etAcompanha = function (code, id, n) {
  setTimeout(async function () {
    if (CEL.tela !== 'etiqueta-peca') return;
    try {
      const j = CEL.etCk(await CEL.erp().from('print_jobs').select('status, detail').eq('id', id).limit(1))[0];
      if (j && j.status === 'impresso') { CEL.bip(); return CEL.etSt(code, '✓ Mandada pra impressora'); }
      if (j && j.status === 'erro') return CEL.etSt(code, '✕ Não saiu: ' + CEL.esc(j.detail || ''));
    } catch (e) { /* tenta de novo */ }
    if (n < 60) CEL.etAcompanha(code, id, n + 1);
  }, 2000);
};
