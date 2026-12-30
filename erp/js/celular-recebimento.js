/* App do celular — RECEBIMENTO DE MERCADORIA (23/12/2026, migration 431).
 *
 * Matt: "preciso no celular um botão recebimento de mercadoria ... aí abre as
 * ordens de compra feitas e dá entrada no estoque".
 *
 * Lista = erp.purchase_orders "pedido" (as do botão "Pedido feito" da Programação
 * Master). Tocar marca que chegou; dá pra mudar a quantidade (veio menos = o resto
 * continua a caminho). "Chegou algo sem ordem" = chapa, fita ou item avulso.
 * Häfele: a confirmação do pedido por e-mail abre sozinha. Dixie: o e-mail do pedido + o do pagamento abrem o recebimento sozinhos (função
 * "recebimento"). "Foto da nota": a IA lê e já marca o que veio; a pessoa confere e confirma.
 * Quem grava é a RPC erp.receive_goods: entra tudo ou nada, e o mesmo recebimento
 * nunca entra 2 vezes. Fita é gravada em METROS e digitada em ROLOS.
 */
CEL.rcN = function (v) { return (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('pt-BR'); };
CEL.rcNum = function (t) { const s = String(t == null ? '' : t).trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; };
CEL.rcUuid = function () {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, function (c) { return (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16); });
};
CEL.rcErro = function (e) { const m = CEL.erro(e); return /receive_goods|goods_receipts|receiving-photos|Bucket not found/i.test(m) ? 'Falta rodar a migration 431 no Supabase.' : m; };

/* nome + código da EGGER ("White Classic - W960"): a chapa e a nota vêm pelo código.
 * Só na tela: o nome gravado no estoque continua o mesmo. */
CEL.rcCod = function (c) { const m = String(c || '').match(/^[HUWF]\d{3,4}\b.*/); return m ? m[0] : ''; };
CEL.rcComCod = function (nome, cod) { cod = CEL.rcCod(cod); return cod && String(nome).toUpperCase().indexOf(cod.split(' ')[0]) < 0 ? nome + ' - ' + cod : nome; };
CEL.rcCorNome = function (c) { return CEL.rcComCod(c.name, CEL.rc.cod[c.id]); };
CEL.rcNome = function (l) { return CEL.rcComCod(l.nome, l.code || (l.cor && CEL.rc.cod[l.cor.id])); };

CEL.telaRecebimento = async function () {
  CEL.tela = 'recebimento'; CEL._religa = null; CEL.rc = null;
  CEL.render(CEL.topo('Recebimento') + '<div class="cel-msg">Carregando ordens de compra…</div>');
  const e = CEL.erp();
  try {
    const q = await Promise.all([
      e.from('purchase_orders').select('*, batches(code, name)').eq('status', 'pedido').order('ordered_at').limit(500),
      LOTES.colors(), LOTES.sheetSizes(), LOTES.edgeTapes(),
      e.from('goods_receipts').select('*').order('created_at', { ascending: false }).limit(15),
      e.from('item_stock').select('item_key, name, cat, unit'),
      DATA.sb().from('purchased_items').select('code, name, kind, unit').order('name'),
      e.from('supplier_orders').select('id, supplier, order_no, ref, total, status, ack_at, lines').order('ack_at', { ascending: false }).limit(100),
      DATA.sb().from('hinge_models').select('name'),
      e.from('supplier_codes').select('code, color_id').order('code')
    ]);
    [q[0], q[4], q[5], q[6], q[7]].forEach(function (r) { if (r.error) throw r.error; });
    if (CEL.tela !== 'recebimento') return;
    const cor = {}, tam = {}; q[1].forEach(function (c) { cor[c.id] = c; }); q[2].forEach(function (s) { tam[s.id] = s; });
    const R = CEL.rc = { id: CEL.rcUuid(), cor: cor, cores: q[1].filter(function (c) { return c.active !== false && !LOTES.ehPedraDecor(c); }), tam: tam, tams: q[2], fitas: q[3], fotos: [], obs: '', tipo: '', hist: q[4].data || [], cod: {} };
    // cor → código EGGER; o de 3/4 (sem medida no código) tem preferência
    (q[9].data || []).forEach(function (x) { if (CEL.rcCod(x.code) && (!R.cod[x.color_id] || x.code.length < R.cod[x.color_id].length)) R.cod[x.color_id] = x.code; });
    // itens avulsos: cadastro (menos os comprados por lote) + o que já tem saldo
    const it = {};
    (q[6].data || []).forEach(function (p) { if (!/^(puxador|vidro)$/.test(p.kind || '')) { const k = 'it|' + (p.code || p.name); it[k] = { k: k, nome: p.name, un: p.unit || 'un', cat: 'ferragem' }; } });
    (q[8].data || []).forEach(function (h) { const k = 'it|' + h.name; it[k] = { k: k, nome: h.name + ' (dobradiça)', un: 'un', cat: 'ferragem' }; });
    (q[5].data || []).forEach(function (s) { if (!LOTES.itemInativo(s.item_key, s.name)) it[s.item_key] = { k: s.item_key, nome: s.name, un: s.unit, cat: s.cat }; });
    R.itens = Object.keys(it).map(function (k) { return it[k]; }).sort(function (a, b) { return a.nome.localeCompare(b.nome); });
    R.forn = {}; (q[7].data || []).forEach(function (s) { R.forn[s.id] = s; });
    R.espera = (q[7].data || []).filter(function (s) { return s.status === 'sem_pagamento' && Date.now() - new Date(s.ack_at) < 45 * 864e5; });
    R.linhas = (q[0].data || []).map(function (o) {
      const k = o.item_key.split('|'), l = { fo: R.forn[o.supplier_order_id] || null, item: o.supplier_item, code: o.supplier_code, po: o.id, key: o.item_key, nome: o.name, un: o.unit, ped: Number(o.quantity), on: false, quando: o.ordered_at, esp: !!o.batch_id, lote: o.batches ? o.batches.code + (o.batches.name ? ' ' + o.batches.name : '') : '' };
      if (k[0] === 'ch') { l.cor = cor[k[1]]; l.det = tam[k[2]] ? tam[k[2]].name : ''; l.un = 'chapa(s)'; }
      if (k[0] === 'cor') { l.semCor = true; l.un = k[2] === 'ch' ? 'chapa(s)' : 'rolo(s)'; if (k[2] !== 'ch') l.rolo = Number(o.roll_m) || 91; }
      if (k[0] === 'fn') { l.cor = cor[k[1]]; l.rolo = Number(o.roll_m) || 91; l.un = 'rolo(s)'; l.det = 'rolo de ' + CEL.rcN(l.rolo) + ' m'; }
      if (k[0] === 'ft') { l.cor = cor[k[1]]; const t = CEL.rcFita(k[1]), rm = Number(o.roll_m) || (t && Number(t.roll_m)) || 0; if (t && rm > 0) { l.rolo = rm; l.un = 'rolo(s)'; l.det = 'rolo de ' + CEL.rcN(l.rolo) + ' m'; } else if (!t) { l.nova = true; l.rolo = rm || 91; l.un = 'rolo(s)'; l.det = 'cor sem fita no estoque: será criada'; } }
      l.q = CEL.rcN(l.ped / (l.rolo || 1)).replace(/\./g, '');
      return l;
    });
    // junta por pedido do fornecedor
    R.linhas.sort(function (a, b) { const x = a.fo ? a.fo.supplier + a.fo.order_no : '~', y = b.fo ? b.fo.supplier + b.fo.order_no : '~'; return x < y ? -1 : x > y ? 1 : 0; });
    CEL.rcTela();
  } catch (err) {
    CEL.render(CEL.topo('Recebimento') + '<div class="cel-card err"><div class="s">' + CEL.esc(CEL.rcErro(err)) + '</div></div>');
  }
};
CEL.rcFita = function (cid) { const l = CEL.rc.fitas.filter(function (t) { return t.color_id === cid; }); return l.find(function (t) { return t.is_default; }) || l[0] || null; };

CEL.rcTela = function () {
  const R = CEL.rc;
  CEL.render(CEL.topo('Recebimento') +
    '<div class="rc-cab"><b>Ordens de compra a caminho</b><button class="cel-chip" id="rc-todos" onclick="CEL.rcTodos()">Marcar todas</button></div>' +
    '<button class="cel-go blue" onclick="CEL.$(\'rc-cam\').click()">📷 Foto da nota: marca sozinho</button>' +
    '<input type="file" id="rc-cam" accept="image/*" capture="environment" style="display:none" onchange="CEL.rcFoto(this)">' +
    '<div id="rc-fotos" class="cel-chips"></div><div id="rc-ia"></div>' +
    '<div id="rc-lista" class="cel-lista"></div>' +
    (R.espera.length ? '<div class="rc-cab"><b>Pedidos sem pagamento confirmado</b></div><div class="cel-lista">' + R.espera.map(function (s) {
      return '<div class="cel-item"><div><b>' + CEL.esc(s.supplier) + ' ' + CEL.esc(s.order_no) + '</b><small>' + new Date(s.ack_at).toLocaleDateString('pt-BR') + ' · ' + (s.lines || []).length + ' itens</small></div><button style="font-size:16px;text-decoration:underline" onclick="CEL.rcAbre(\'' + s.id + '\', this)">Chegou, abrir</button></div>';
    }).join('') + '</div>' : '') +
    '<button class="cel-go gray" onclick="CEL.rcAvulso()">＋ Chegou algo sem ordem</button><div id="rc-av"></div>' +
    '<div class="cel-form"><label>Fornecedor / observação (opcional)<input id="rc-obs" value="' + CEL.esc(R.obs) + '" oninput="CEL.rc.obs=this.value"></label></div>' +
    '<div id="rc-res"></div><button class="cel-go" id="rc-ok" onclick="CEL.rcSalvar(this)">✓ Dar entrada no estoque</button>' +
    (R.hist.length ? '<div class="rc-cab"><b>Últimos recebimentos</b></div><div class="cel-lista">' + R.hist.map(function (h, i) {
      return '<div class="cel-item"><div><b>' + CEL.hora(h.created_at) + (h.note ? ' · ' + CEL.esc(h.note) : '') + '</b><small>' +
        (h.lines || []).map(function (l) { return CEL.esc((l.txt || CEL.rcN(l.qty) + ' ' + l.unit) + ' ' + l.name); }).join('<br>') + '<br>' + CEL.esc(String(h.received_by_name || '').split('@')[0]) + '</small></div>' +
        ((h.photos || []).length ? '<button onclick="CEL.rcVerFotos(' + i + ')">📷</button>' : '') + '</div>';
    }).join('') + '</div>' : ''));
  CEL.rcLista(); CEL.rcFotos();
};
CEL.rcLista = function () {
  const R = CEL.rc, el = CEL.$('rc-lista'); if (!el) return;
  el.innerHTML = R.linhas.length ? R.linhas.map(function (l, i) {
    const c = l.cor, sw = c ? '<i class="cel-sw" style="margin:0;' + (c.texture_url ? 'background-image:url(\'' + CEL.esc(c.texture_url) + '\')' : 'background:' + CEL.esc(c.swatch_hex || '#777')) + '"></i>' : '';
    const g = l.fo ? l.fo.id : l.po ? 'x' : 'a', ant = i && R.linhas[i - 1], ga = ant && (ant.fo ? ant.fo.id : ant.po ? 'x' : 'a');
    const cab = g !== ga && (l.fo || i) ? '<div class="rc-gr">' + (l.fo ? CEL.esc(l.fo.supplier) + ' · pedido ' + CEL.esc(l.fo.ref || l.fo.order_no) + ' <button onclick="CEL.rcGrupo(\'' + l.fo.id + '\')">marcar</button>' : l.po ? 'Outras ordens' : 'Sem ordem de compra') + '</div>' : '';
    return cab + '<div class="rc-l' + (l.on ? ' on' : '') + '"><button class="rc-m" onclick="CEL.rcMarca(' + i + ')"><span class="rc-ck">' + (l.on ? '✓' : '') + '</span>' + sw +
      '<div><b>' + CEL.esc(CEL.rcNome(l)) + '</b><small>' + (l.po ? 'Pedido: ' + CEL.rcN(l.ped / (l.rolo || 1)) + ' ' + CEL.esc(l.un) + ' · ' + new Date(l.quando).toLocaleDateString('pt-BR') : 'Sem ordem de compra') +
      (l.det ? ' · ' + CEL.esc(l.det) : '') + (l.esp ? '<br>Só pro lote ' + CEL.esc(l.lote) + ' (não vira estoque)' : '') + (l.nota ? '<br>📷 lido da nota' : '') + '</small></div></button>' +
      (l.on && l.semCor ? '<div class="cel-form" style="margin:0 12px 10px"><label>Qual cor é esta? (aprende pra próxima)<select onchange="CEL.rcCor(' + i + ',this.value)"><option value="">— escolha —</option>' + R.cores.map(function (c) { return '<option value="' + c.id + '">' + CEL.esc(CEL.rcCorNome(c)) + '</option>'; }).join('') + '</select></label></div>' : '') +
      (l.on && /^(hf|dx)\|/.test(l.key) && l.item ? '<div class="cel-form" style="margin:0 12px 10px"><label>É qual item do cadastro? (opcional, aprende pra próxima)<select onchange="CEL.rcArtigo(' + i + ',this.value)"><option value="">— só este mesmo —</option>' + R.itens.map(function (x, n) { return '<option value="' + n + '">' + CEL.esc(x.nome) + '</option>'; }).join('') + '</select></label></div>' : '') +
      (l.on && l.nova ? '<div class="rc-q"><span>Metros por rolo</span><input inputmode="decimal" value="' + CEL.rcN(l.rolo).replace(/\./g, '') + '" onchange="CEL.rcRolo(' + i + ',this.value)"></div>' : '') +
      (l.on ? '<div class="rc-q"><span>Chegou</span><button onclick="CEL.rcMais(' + i + ',-1)">−</button><input inputmode="decimal" value="' + CEL.esc(l.q) + '" oninput="CEL.rcQtd(' + i + ',this.value)"><button onclick="CEL.rcMais(' + i + ',1)">+</button><span>' + CEL.esc(l.un) + '</span></div><div class="rc-av" id="rc-a' + i + '">' + CEL.rcAviso(l) + '</div>' : '') + '</div>';
  }).join('') : '<div class="cel-msg" style="margin:0 0 8px">Nenhuma ordem de compra a caminho. Elas aparecem com o e-mail de pagamento da Dixie, a confirmação da Häfele ou quando alguém clica em “Pedido feito” na Programação Master.</div>';
  const t = CEL.$('rc-todos'), po = R.linhas.filter(function (l) { return l.po; });
  if (t) { t.style.display = po.length > 1 ? '' : 'none'; t.textContent = po.every(function (l) { return l.on; }) ? 'Desmarcar' : 'Marcar todas'; }
  const n = R.linhas.filter(function (l) { return l.on; }).length, b = CEL.$('rc-ok');
  if (b) { b.disabled = !n; b.textContent = '✓ Dar entrada no estoque' + (n ? ' (' + n + ')' : ''); }
};
/* quantidade na unidade do estoque; sem mexer no número = exatamente o pedido */
CEL.rcBase = function (l) {
  const q = CEL.rcNum(l.q); if (!(q > 0)) return NaN;
  if (l.po && Math.abs(q - l.ped / (l.rolo || 1)) < 0.006) return l.ped;
  return Math.round(q * (l.rolo || 1) * 100) / 100;
};
CEL.rcAviso = function (l) {
  if (l.semCor) return '<span class="ruim">Escolha a cor antes de dar entrada.</span>';
  const b = CEL.rcBase(l); if (isNaN(b)) return '<span class="ruim">Digite a quantidade.</span>';
  if (l.key.indexOf('ch|') === 0 && b % 1) return '<span class="ruim">Chapa é número inteiro.</span>';
  if (!l.po) return '';
  const f = (l.ped - b) / (l.rolo || 1);
  return f > 0.005 ? 'Faltam ' + CEL.rcN(f) + ' ' + CEL.esc(l.un) + ': continuam a caminho.' : f < -0.005 ? 'Veio ' + CEL.rcN(-f) + ' a mais que o pedido.' : '';
};
CEL.rcMarca = function (i) { const R = CEL.rc, l = R.linhas[i]; if (!l.po) R.linhas.splice(i, 1); else l.on = !l.on; CEL.rcLista(); };
CEL.rcGrupo = function (id) { const g = CEL.rc.linhas.filter(function (l) { return l.fo && l.fo.id === id; }), v = !g.every(function (l) { return l.on; }); g.forEach(function (l) { l.on = v; }); CEL.rcLista(); };
/* recarrega a lista guardando o que já estava marcado, fotos e observação */
CEL.rcRecarrega = async function () {
  const v = CEL.rc; await CEL.telaRecebimento(); const R = CEL.rc; if (!R) return;
  R.id = v.id; R.fotos = v.fotos; R.obs = v.obs;
  v.linhas.forEach(function (a) { if (!a.po) { R.linhas.push(a); return; } const n = R.linhas.find(function (l) { return l.po === a.po; }); if (n && a.on) { n.on = true; n.q = a.q; n.nota = a.nota; } });
  CEL.rcTela();
};
CEL.rcAbre = async function (id, btn) {
  btn.disabled = true; const r = await CEL.erp().rpc('supplier_order_open', { p_id: id });
  if (r.error) { btn.disabled = false; CEL.card2('rc-res', CEL.rcErro(r.error)); return; }
  CEL.rcRecarrega();
};
CEL.rcCor = async function (i, cid) {
  const l = CEL.rc.linhas[i], c = CEL.rc.cor[cid]; if (!c || !confirm('"' + l.nome + '" é ' + CEL.rcCorNome(c) + '?\n\nDaqui pra frente este código entra sempre nessa cor.')) { CEL.rcLista(); return; }
  const r = await CEL.erp().rpc('supplier_code_set', { p_code: l.key.split('|')[1], p_color: cid });
  if (r.error) { CEL.card2('rc-res', CEL.rcErro(r.error)); return; }
  if (l.po) return CEL.rcRecarrega();
  const k = l.key.split('|'); l.key = [k[2], cid].concat(k.slice(3)).join('|'); CEL.rc.cod[cid] = CEL.rc.cod[cid] || k[1]; l.cor = c; l.nome = (k[2] === 'ch' ? '' : 'Fita ') + c.name; l.semCor = false; CEL.rcLista();
};
CEL.rcArtigo = async function (i, n) {
  const l = CEL.rc.linhas[i], x = n === '' ? null : CEL.rc.itens[Number(n)]; if (!x) return;
  if (!confirm('O artigo ' + l.item + ' (' + l.nome + ') é "' + x.nome + '"?\n\nDaqui pra frente ele entra sempre nesse item.')) { CEL.rcLista(); return; }
  const r = await CEL.erp().rpc('supplier_article_set', { p_item: l.item, p_key: x.k });
  if (r.error) { CEL.card2('rc-res', CEL.rcErro(r.error)); return; }
  if (l.po) return CEL.rcRecarrega();
  l.key = x.k; l.nome = x.nome; CEL.rcLista();
};
CEL.rcTodos = function () { const po = CEL.rc.linhas.filter(function (l) { return l.po; }), v = !po.every(function (l) { return l.on; }); po.forEach(function (l) { l.on = v; }); CEL.rcLista(); };
CEL.rcQtd = function (i, v) { const l = CEL.rc.linhas[i]; l.q = v; const a = CEL.$('rc-a' + i); if (a) a.innerHTML = CEL.rcAviso(l); };
/* fita de cor nova (pedida em metros): muda o rolo, refaz a quantidade de rolos */
CEL.rcRolo = function (i, v) { const l = CEL.rc.linhas[i], m = CEL.rcNum(v); if (m > 0) { l.rolo = m; l.q = CEL.rcN(l.ped / m).replace(/\./g, ''); } CEL.rcLista(); };
CEL.rcMais = function (i, d) { const l = CEL.rc.linhas[i]; l.q = String(Math.max(1, Math.round(((CEL.rcNum(l.q) || 0) + d) * 100) / 100)).replace('.', ','); CEL.rcLista(); };

/* ---- chegou sem ordem de compra ---- */
CEL.rcAvulso = function (tipo) {
  const R = CEL.rc, el = CEL.$('rc-av'); if (!el) return;
  if (!tipo && R.tipo) { R.tipo = ''; el.innerHTML = ''; return; }
  R.tipo = tipo = tipo || 'ch';
  const chip = function (k, t) { return '<button class="cel-chip' + (tipo === k ? ' on' : '') + '" onclick="CEL.rcAvulso(\'' + k + '\')">' + t + '</button>'; };
  const op = function (l) { return '<option value="">— escolha —</option>' + l.map(function (x) { return '<option value="' + CEL.esc(x[0]) + '">' + CEL.esc(x[1]) + '</option>'; }).join(''); };
  const cores = R.cores.map(function (c) { return [c.id, CEL.rcCorNome(c)]; });
  let f = '';
  if (tipo === 'ch') f = '<label>Cor<select id="ra-cor" onchange="CEL.rcTam()">' + op(cores) + '</select></label><label>Tamanho da chapa<select id="ra-tam">' + op(R.tams.map(function (s) { return [s.id, s.name + ' · ' + CEL.mm(s.width_mm) + ' × ' + CEL.mm(s.height_mm)]; })) + '</select></label>';
  else if (tipo === 'ft') f = '<label>Cor<select id="ra-cor" onchange="CEL.rcFitas()">' + op(cores) + '</select></label><div id="ra-ft"></div>';
  else f = '<label>Item<select id="ra-it">' + op(R.itens.map(function (x, i) { return [String(i), x.nome + ' (' + x.un + ')']; })) + '</select></label>';
  el.innerHTML = '<div class="cel-card" style="padding:10px 0"><div class="cel-chips">' + chip('ch', 'Chapa') + chip('ft', 'Fita') + chip('it', 'Outro item') + '</div><div class="cel-form">' + f +
    '<label>Quantidade' + (tipo === 'ft' ? ' (rolos)' : tipo === 'ch' ? ' (chapas)' : '') + '<input id="ra-q" inputmode="decimal"></label></div><div id="ra-res"></div><button class="cel-go gray" style="margin-bottom:4px" onclick="CEL.rcAdd()">Colocar na lista</button></div>';
};
CEL.rcTam = function () { const c = CEL.rc.cor[CEL.$('ra-cor').value], s = CEL.$('ra-tam'); if (c && c.default_sheet_size_id && CEL.rc.tam[c.default_sheet_size_id]) s.value = c.default_sheet_size_id; };
CEL.rcFitas = function () {
  const cid = CEL.$('ra-cor').value, l = CEL.rc.fitas.filter(function (t) { return t.color_id === cid; }), pad = cid && CEL.rcFita(cid);
  CEL.$('ra-ft').innerHTML = !cid ? '' : l.length ? '<label>Fita<select id="ra-fita">' + l.map(function (t) { return '<option value="' + t.id + '"' + (t === pad ? ' selected' : '') + '>' + CEL.mm(t.width_mm) + ' × ' + CEL.mm(t.thickness_mm) + ' mm' + (Number(t.roll_m) > 0 ? ' · rolo de ' + CEL.rcN(t.roll_m) + ' m' : '') + '</option>'; }).join('') + '</select></label>'
    : '<label>Esta cor ainda não tem fita no estoque. Metros por rolo:<input id="ra-rolo" inputmode="decimal" value="91"></label>';
};
CEL.rcAdd = function () {
  const R = CEL.rc, v = function (id) { return (CEL.$(id) || {}).value || ''; }, ruim = function (t) { CEL.$('ra-res').innerHTML = '<div class="cel-card err"><div class="s">' + t + '</div></div>'; };
  const q = CEL.rcNum(v('ra-q')); let l = null;
  if (R.tipo === 'ch') {
    const c = R.cor[v('ra-cor')], s = R.tam[v('ra-tam')]; if (!c || !s) return ruim('Escolha a cor e o tamanho.');
    l = { key: 'ch|' + c.id + '|' + s.id, nome: c.name, cor: c, det: s.name, un: 'chapa(s)', base: 'chapa' };
  } else if (R.tipo === 'ft') {
    const c = R.cor[v('ra-cor')]; if (!c) return ruim('Escolha a cor.');
    const t = R.fitas.find(function (x) { return x.id === v('ra-fita'); }), m = t ? Number(t.roll_m) : CEL.rcNum(v('ra-rolo'));
    if (!(m > 0)) return ruim(t ? 'Esta fita está sem “metros por rolo”. Preencha no ERP › Materiais › Fita.' : 'Digite os metros por rolo.');
    l = { key: t ? 'tp|' + t.id : 'ft|' + c.id, nome: 'Fita ' + c.name + (t ? ' ' + CEL.mm(t.width_mm) + ' mm' : ''), cor: c, rolo: m, det: 'rolo de ' + CEL.rcN(m) + ' m', un: 'rolo(s)', base: 'm' };
  } else {
    const x = v('ra-it') === '' ? null : R.itens[Number(v('ra-it'))]; if (!x) return ruim('Escolha o item.');
    l = { key: x.k, nome: x.nome, un: x.un, base: x.un, cat: x.cat };
  }
  if (!(q > 0)) return ruim('Digite a quantidade.');
  if (R.tipo === 'ch' && q % 1) return ruim('Chapa é número inteiro.');
  if (R.linhas.some(function (y) { return !y.po && y.key === l.key; })) return ruim('Este item já está na lista. Mude a quantidade lá.');
  const ord = R.linhas.find(function (y) { return y.po && !y.esp && !y.on && (y.key === l.key || (l.cor && y.cor === l.cor && y.key.slice(0, 2) === 'ft' && R.tipo === 'ft' && CEL.rcFita(l.cor.id) && l.key === 'tp|' + CEL.rcFita(l.cor.id).id)); });
  if (ord && !confirm('Existe uma ordem de compra a caminho de "' + ord.nome + '".\n\nSe é essa mercadoria, cancele e marque a ordem na lista.\n\nColocar mesmo assim como entrada SEM ordem?')) return;
  l.on = true; l.q = String(q).replace('.', ',');
  R.linhas.push(l); R.tipo = ''; CEL.$('rc-av').innerHTML = ''; CEL.rcLista();
  CEL.$('rc-lista').lastElementChild.scrollIntoView({ block: 'center' });
};

/* ---- fotos ---- */
CEL.rcFoto = async function (inp) {
  const f = inp.files && inp.files[0]; inp.value = ''; const R = CEL.rc; if (!f || !R || R.indo) return;
  try { const b = await CEL.colReduz(f, 2400); R.fotos.push({ blob: b, url: URL.createObjectURL(b) }); CEL.rcFotos(); }
  catch (e) { CEL.card2('rc-ia', e.message || e); return; }
  CEL.rcLe();
};
/* a IA lê TODAS as fotos juntas (nota de várias páginas) e marca o que veio */
CEL.rcLe = async function () {
  const R = CEL.rc, vez = R.vez = (R.vez || 0) + 1, el = CEL.$('rc-ia');
  el.innerHTML = '<div class="cel-card"><div class="s">Lendo a nota…</div></div>';
  try {
    const imgs = [];
    for (const f of R.fotos) imgs.push((await CEL.colDataUrl(f.blob)).split(',')[1]);
    const r = await DATA.sb().functions.invoke('recebimento', { body: { action: 'foto', imagens: imgs } });
    if (r.error) { let m = r.error.message; try { m = (await r.error.context.json()).error || m; } catch (x) { /* sem corpo */ } throw new Error(m); }
    if (CEL.rc !== R || R.vez !== vez) return;      // tirou outra foto ou saiu: vale a última leitura
    CEL.rcCasa(r.data);
  } catch (e) {
    if (CEL.rc === R && R.vez === vez) CEL.$('rc-ia').innerHTML = '<div class="cel-card warn"><div class="s">Não consegui ler a nota: ' + CEL.esc(e.message || e) + '<br>A foto fica guardada. Marque os itens na mão ou <button class="cel-link" style="display:inline;margin:0" onclick="CEL.rcLe()">tente de novo</button>.</div></div>';
  }
};
CEL.rcCasa = function (d) {
  const R = CEL.rc, its = d.itens || [];
  R.linhas = R.linhas.filter(function (l) { return l.po || !l.nota; });      // leitura nova substitui a anterior
  R.linhas.forEach(function (l) { if (l.nota) { l.nota = false; l.on = false; } });
  const livre = function (t) { return function (l) { return l.po && !l.nota && !l.esp && t(l); }; };
  let achou = 0, fora = 0; const no = String(d.pedido || '');
  its.forEach(function (x) {
    const q = Number(x.n), doPed = function (l) { return !no || !l.fo || l.fo.order_no.replace(/\D/g, '') === no; };
    const mesmo = function (l) { return (x.item && l.item === x.item) || l.key === x.key; };
    const c = R.linhas.filter(livre(function (l) { return doPed(l) && mesmo(l); })), c2 = c.length ? c : R.linhas.filter(livre(mesmo));
    const l = c2.find(function (y) { return Math.abs(y.ped / (y.rolo || 1) - q) < 0.02; }) || c2[0];
    if (l) { l.on = true; l.nota = true; l.q = CEL.rcN(q).replace(/\./g, ''); achou++; return; }
    const k = x.key.split('|'), n = { item: x.item, code: x.code, key: x.key, nome: x.name, un: x.unit, base: x.unit, cat: x.cat, on: true, nota: true, q: CEL.rcN(q).replace(/\./g, '') };
    if (k[0] === 'cor') { n.semCor = true; k.splice(0, 2); } else if (/^(ch|ft|fn)$/.test(k[0])) n.cor = R.cor[k[1]];
    if (k[0] === 'ch') n.un = 'chapa(s)'; if (k[0] === 'ft' || k[0] === 'fn') { n.un = 'rolo(s)'; n.rolo = Number(x.roll_m); n.det = 'rolo de ' + CEL.rcN(n.rolo) + ' m'; }
    R.linhas.push(n); fora++;
  });
  CEL.rcLista();
  CEL.$('rc-ia').innerHTML = '<div class="cel-card ' + (achou && !fora && d.legivel ? 'ok' : 'warn') + '"><div class="s">' + (its.length ? '<b>Nota lida: ' + achou + ' item(ns) marcados.</b> Confira as quantidades e dê entrada.' : 'Não achei itens nessa foto. Tire de novo, de perto e com luz.') +
    (fora ? '<br>⚠ ' + fora + ' item(ns) da nota não têm ordem de compra: estão no fim da lista. Toque pra tirar se não for o caso.' : '') +
    (its.length && !d.legivel ? '<br>⚠ A foto está ruim. Confira tudo com atenção.' : '') + '</div></div>';
};
CEL.rcFotos = function () {
  const el = CEL.$('rc-fotos'); if (!el) return;
  el.innerHTML = CEL.rc.fotos.map(function (f, i) { return '<div style="position:relative"><img src="' + f.url + '" style="width:96px;height:96px;object-fit:cover;border-radius:10px;display:block"><button onclick="CEL.rcTiraFoto(' + i + ')" style="position:absolute;top:2px;right:2px;border:0;border-radius:50%;width:28px;height:28px;background:#a3362e;color:#fff">×</button></div>'; }).join('');
};
CEL.rcTiraFoto = function (i) { const R = CEL.rc; R.fotos.splice(i, 1); CEL.rcFotos(); if (R.fotos.length) CEL.rcLe(); else { R.vez = (R.vez || 0) + 1; CEL.$('rc-ia').innerHTML = ''; } };
CEL.rcVerFotos = async function (i) {
  const h = CEL.rc.hist[i];
  const r = await DATA.sb().storage.from('receiving-photos').createSignedUrls(h.photos, 3600);
  if (r.error) { alert('Não abriu a foto: ' + CEL.erro(r.error)); return; }
  const d = document.createElement('div'); d.className = 'rc-ver'; d.onclick = function () { d.remove(); };
  d.innerHTML = r.data.map(function (x) { return '<img src="' + CEL.esc(x.signedUrl) + '">'; }).join('') + '<p>toque pra fechar</p>';
  document.body.appendChild(d);
};

/* ---- gravar ---- */
CEL.rcSalvar = async function (btn) {
  const R = CEL.rc, on = R.linhas.filter(function (l) { return l.on; }); if (!on.length || R.indo) return;
  const ruim = on.find(function (l) { const b = CEL.rcBase(l); return isNaN(b) || (l.key.indexOf('ch|') === 0 && b % 1); });
  if (ruim) { CEL.card2('rc-res', 'Confira a quantidade de ' + ruim.nome + '.'); return; }
  const sc = on.find(function (l) { return l.semCor; });
  if (sc) { CEL.card2('rc-res', 'Escolha a cor de ' + sc.nome + '.'); return; }
  const txt = function (l) { return l.q.trim() + ' ' + l.un; };
  if (!confirm('Dar entrada no estoque?\n\n' + on.map(function (l) { return '• ' + txt(l) + ' ' + CEL.rcNome(l); }).join('\n'))) return;
  R.indo = true; btn.disabled = true; CEL.$('rc-res').innerHTML = '';
  try {
    const fotos = [];
    for (let i = 0; i < R.fotos.length; i++) {
      btn.textContent = 'Enviando foto ' + (i + 1) + ' de ' + R.fotos.length + '…';
      const f = R.fotos[i];
      if (!f.path) {      // já enviada numa tentativa anterior não sobe de novo
        const p = R.id + '/' + CEL.rcUuid().slice(0, 8) + '.jpg';
        const u = await DATA.sb().storage.from('receiving-photos').upload(p, f.blob, { contentType: 'image/jpeg' });
        if (u.error) throw u.error; f.path = p;
      }
      fotos.push(f.path);
    }
    btn.textContent = 'Dando entrada…';
    const r = await CEL.erp().rpc('receive_goods', { p_id: R.id, p_note: R.obs.trim() || null, p_photos: fotos, p_lines: on.map(function (l) {
      return l.po ? { po_id: l.po, qty: CEL.rcBase(l), roll_m: l.rolo || null, txt: txt(l) } : { key: l.key, name: l.nome, cat: l.cat || null, unit: l.base, qty: CEL.rcBase(l), roll_m: l.rolo || null, txt: txt(l) };
    }) });
    if (r.error) throw r.error;
    CEL.render(CEL.topo('Recebimento') + '<div class="cel-card ok"><div class="t">✓ Entrou no estoque</div>' + (r.data || []).map(function (x, i) {
      const l = on[i], s = Number(x.saldo);
      return '<div class="s"><b>' + CEL.esc(x.txt + ' ' + CEL.rcNome(l)) + '</b><br>' + (x.special ? 'Recebido pro lote ' + CEL.esc(l.lote) : 'Saldo agora: ' + (l.rolo ? CEL.rcN(s / l.rolo) + ' rolo(s) · ' + CEL.rcN(s) + ' m' : CEL.rcN(s) + ' ' + CEL.esc(l.un))) + '</div>';
    }).join('') + '</div><button class="cel-go gray" onclick="CEL.telaRecebimento()">Outro recebimento</button><button class="cel-link" onclick="CEL.home()">início</button>');
    CEL.rc = null;
  } catch (e) {
    R.indo = false; CEL.rcLista();
    CEL.card2('rc-res', 'Não deu entrada: ' + CEL.rcErro(e));
  }
};
CEL.card2 = function (id, t) { const el = CEL.$(id); if (el) { el.innerHTML = '<div class="cel-card err"><div class="s">' + CEL.esc(t) + '</div></div>'; el.scrollIntoView({ block: 'center' }); } };
