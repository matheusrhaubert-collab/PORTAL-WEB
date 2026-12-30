/* ============================================================
   PCP › PROGRAMAÇÃO MASTER (#/programacao) — 21/12/2026, migration 425
   ============================================================
   Matt: "visualizar a lista de lotes em blocos que eu possa segurar e subir ou
   descer; do lado as compras sugeridas pra suprir TODOS os lotes empilhados; o
   de cima é o próximo a ir pra fábrica, com um botão enviar pra máquina que gera
   o plano definitivo e envia. Conforme a máquina corta, sai da tela."

   PREVISÃO (PROG.prever): otimiza as cores que faltam SEM retalho e sem gravar
   plano nem mexer em estoque; fica em batches.forecast. Refaz sozinha quando as
   peças/planos do lote mudam (forecast_sig).
     chapas/fitas = só o que ainda não tem plano (o savePlan já baixou o resto)
     itens        = ferragem/alumínio/acessório de estoque, do lote inteiro
     esp          = COMPRAS ESPECIAIS (vidro, dovetail, puxador, lixeira,
                    porta-tempero): compradas por lote, sem estoque
   Pedido PROMOB: ferragens e fita de 40 mm vêm do XML (orders.promob_meta).
   BAIXA dos itens: erp.batch_consume quando o plano é salvo (qualquer tela),
   estorno quando o plano é apagado. Saldo negativo = falta comprar. */
const PROG = { S: null, _prev: {}, _aberto: null };
PROG.VERSAO = 4;   // 4: sem BUTTON-FIX (30/12); muda = a previsão da fila se refaz sozinha
PROG.erp = function () { return LOTES.erp(); };
PROG.n = function (v) { return (Math.round((Number(v) || 0) * 10) / 10).toLocaleString('pt-BR'); };
PROG.CATS = [['chapa', 'Chapas'], ['fita', 'Fitas de borda'], ['aluminio', 'Alumínio'], ['ferragem', 'Ferragens'], ['acessorio', 'Acessórios']];
PROG.ESP = { vidro: 'Vidros', dovetail: 'Gavetas dovetail', puxador: 'Puxadores', lixeira: 'Lixeiras', tempero: 'Porta-temperos' };
/* Corrediça Häfele = um saldo só (23/12, Matt: "hafele slide é a hafele 12 a 21"):
   PROMOB "HAFELE SLIDE 457…" e Studio "Undermount Slide 18 Matrix… — 457 mm" viram o
   mesmo artigo que o Recebimento dá entrada (erp.supplier_articles, migration 431). */
PROG.CORREDICAS = [[305, 12, '433.32.851'], [381, 15, '433.32.853'], [457, 18, '433.32.855'], [533, 21, '433.32.857']];
PROG.corredica = function (nome) {
  const t = String(nome || ''); if (!/slide|undermount/i.test(t) || !/h[aä]fele|matrix/i.test(t)) return null;
  const mm = t.match(/\b([2-6]\d{2})\b/), pol = t.match(/slide\s+(\d{2})\b/i);
  const c = PROG.CORREDICAS.find(function (x) { return mm ? Math.abs(x[0] - Number(mm[1])) <= 6 : pol && x[1] === Number(pol[1]); });
  return c ? { k: 'it|' + c[2], nome: 'Corrediça Häfele undermount ' + c[1] + '"', cat: 'ferragem', un: 'par' } : null;
};
/* Item do PROMOB → item(ns) do nosso estoque (23/12, Matt): kit minifix = tambor + pino +
   1 cavilha; VB shelf = suporte VB; hinge Häfele = a mesma Cermag do Studio. */
PROG.iguais = function (o) {
  if (LOTES.itemInativo(o.k, o.nome)) return [];
  if (o.esp) return [o];
  const vira = function (l) { return l.map(function (x) { return { k: 'it|' + x[0], nome: x[1], cat: 'ferragem', un: 'un', q: o.q }; }); };
  const cr = PROG.corredica(o.nome);
  if (cr) return [Object.assign({}, o, cr)];
  if (/^pb\|/.test(o.k)) {
    if (/KIT MINIFIX/i.test(o.nome)) return vira([['MFX-TAM', 'Tambor minifix'], ['MFX-PIN', 'Pino minifix'], ['CAV-08', 'Cavilha 8mm']]);
    if (/VB SHELF/i.test(o.nome)) return vira([['SUP-VB', 'Suporte de prateleira VB']]);
    if (/HINGE H[AÄ]FELE/i.test(o.nome)) return vira([['Cermag Soft Closet', 'Cermag Soft Closet']]);
  }
  return [o];
};
PROG.especial = function (texto, kind) {
  const t = String(texto || '');
  if (kind === 'puxador' || /^PUX-|\bpuxador|\bhandles?\b|\bknobs?\b/i.test(t)) return 'puxador';
  if (/spice|tempero/i.test(t)) return 'tempero';
  if (/trash|lixeira|waste/i.test(t)) return 'lixeira';
  if (/dovetail/i.test(t)) return 'dovetail';
  if (kind === 'vidro' || /\bvidro|\bglass\b|\bmirror\b|\bespelho/i.test(t)) return 'vidro';
  return null;
};
PROG.unidade = function (q, un) {
  const p = { chapa: 'chapas', barra: 'barras', par: 'pares', 'peça': 'peças', rolo: 'rolos' };
  return PROG.n(q) + ' ' + (Number(q) !== 1 && p[un] ? p[un] : un);
};

/* ---- XML DO PROMOB ----------------------------------------------------- */
PROG.COR_FITA = { HCA: 'Honey Carini', STG: 'Stone Grey', WHT: 'White Tossini', BTX: 'Beige Textile', WHI: 'White Classic' };
PROG.lerXml = function (texto) {
  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  if (!doc.documentElement || doc.documentElement.nodeName !== 'LISTING') throw new Error('não é um XML de pedido do PROMOB');
  const num = function (v) { const n = Number(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; };
  const out = [], els = doc.getElementsByTagName('ITEM');
  for (let i = 0; i < els.length; i++) {
    const el = els[i], a = function (k) { return el.getAttribute(k) || ''; };
    const kids = Array.prototype.slice.call(el.children);
    if (kids.some(function (c) { return c.nodeName === 'ITEMS' && c.children.length; })) continue;   // módulo: conta as folhas
    let q = num(a('QUANTITY'));
    for (let p = el.parentNode; p && p.nodeType === 1; p = p.parentNode) if (p.nodeName === 'ITEM') q *= num(p.getAttribute('QUANTITY')) || 1;
    if (!(q > 0)) continue;
    const un = a('UNIT').toUpperCase(), desc = a('DESCRIPTION').replace(/\s+/g, ' ').trim();
    const refs = kids.find(function (c) { return c.nodeName === 'REFERENCES'; });
    const comp = refs && Array.prototype.find.call(refs.children, function (c) { return c.nodeName === 'COMPLETE'; });
    const cod = comp && comp.attributes.length ? comp.attributes[0].value : '';
    const f40 = cod.match(/^EB40X1-(\w+)/i);
    if (un === 'M' && f40) { const s = f40[1].toUpperCase(), nm = PROG.COR_FITA[s] || s; out.push({ k: 'f40|' + nm, cat: 'fita', nome: 'Fita 40 mm ' + nm + ' (duplado)', un: 'm', q: q }); continue; }
    if (/^EB\d|^MDP/i.test(cod) || /^(EDGE ?BAND|FITA|MDP|LABOR)/i.test(desc)) continue;
    const m = desc.match(/^([A-Z]+\d+\w*)\s*-\s*(.+)$/i);
    const code = m ? m[1].toUpperCase() : (a('REFERENCE') || desc);
    let nome = (m ? m[2] : desc).replace(/\s*\(UN\)\s*$/i, '').replace(/\s+UN$/i, '').trim();
    if (LOTES.itemInativo('pb|' + code, nome)) continue;
    const hw = a('FAMILY') === 'Hardwares';
    const esp = PROG.especial(nome);
    if (!hw && !(esp && (un === 'UN' || un === 'M2'))) continue;
    if (esp) {
      if (esp === 'vidro' && a('TEXTDIMENSION')) nome += ' ' + a('TEXTDIMENSION').replace(/\s+/g, ' ').trim();
      out.push({ k: 'esp|' + code + '|' + nome, cat: esp, nome: nome, un: un === 'M2' ? 'm²' : 'un', q: q, esp: true });
      continue;
    }
    if (un === 'M') nome = nome.replace(/\s+\d+([.,]\d+)?$/, '');
    out.push({ k: 'pb|' + code, cat: /ROD|CABIDE/i.test(nome) ? 'acessorio' : 'ferragem', nome: nome, un: un === 'M' ? 'm' : /SLIDE/i.test(nome) ? 'par' : 'un', q: q });
  }
  return out;
};

/* ---- PREVISÃO DO LOTE ---------------------------------------------------- */
PROG.sig = function (b) {
  const ps = b.batch_pieces || [], pl = (b.cut_plans || []).filter(function (p) { return p.kind !== 'duplado'; });
  return [PROG.VERSAO, ps.length, ps.reduce(function (n, p) { return n + (Number(p.quantity) || 0); }, 0), pl.length, (b.batch_orders || []).length].join('|');
};
PROG.params = function (lista, id) {
  const p = (lista || []).find(function (x) { return x.id === id; }) || (lista || []).find(function (x) { return x.is_default; }) || (lista || [])[0] || LOTES.PARAM_DEFAULTS;
  return Object.assign({ trim_retalho_mm: NESTING.RETALHO_TRIM_DEFAULT_MM, label_prefix: 'PC' }, p, { stack_mode: 'material', deep_search: false, offcut_big_m2: 1 });
};
/* Envio direto e botão Plano de corte (28/12, Matt: "usar sempre o modo mais avançado"):
   igual à tela Gerar plano com o perfil PADRÃO + "Cálculo demorado", sempre com retalhos,
   e retalho mínimo 400 × 350 (o do print dele; no perfil salvo está 300 × 150).
   A previsão da fila continua no cálculo rápido (roda sozinha pra todos os lotes). */
PROG.paramsEnvio = function (lista) { return Object.assign(PROG.params(lista), { deep_search: true, use_offcuts: true, min_offcut_width_mm: 400, min_offcut_height_mm: 350 }); };
PROG.prever = function (batchId, sig) {
  if (!PROG._prev[batchId]) PROG._prev[batchId] = PROG._prever(batchId, sig).finally(function () { delete PROG._prev[batchId]; });
  return PROG._prev[batchId];
};
/* peças que faltam planejar + as 2 flatbords de duplado do Studio ainda não
   preparado. Só LÊ. `estoque` = duplados prontos (a conferência desconta). */
PROG._aPlanejar = async function (batch, noPlano, estoque) {
  const pecas = batch._pieces.filter(function (p) { return !noPlano.has(p.id) && p.duplado_role !== 'final'; });
  const finais = batch._pieces.filter(function (p) { return p.duplado_role === 'final'; });
  if (finais.length) {
    const dups = await DUPLADOS.doLote(batch.id);
    finais.forEach(function (p) {
      let falta = (Number(p.quantity) || 1) - dups.filter(function (d) { return d.final_piece_id === p.id && d.status !== 'descartado'; }).length;
      while (falta > 0 && estoque) {
        const st = DUPLADOS.escolheEstoque(estoque, p); if (!st) break;
        estoque.splice(estoque.indexOf(st), 1); falta--;
      }
      if (falta > 0) pecas.push(Object.assign({}, p, { duplado_role: 'blank', quantity: 2 * falta, comprimento_mm: Number(p.comprimento_mm) + DUPLADOS.SOBRA_MM,
        largura_mm: Number(p.largura_mm) + DUPLADOS.SOBRA_MM, espessura_mm: Number(p.espessura_mm) / 2, edge_banding: 0, edge_band_m: 0 }));
    });
  }
  return pecas;
};
PROG._prever = async function (batchId, sig) {
  const erp = PROG.erp(), sb = DATA.sb();
  if (!sig) {
    const r = await erp.from('batches').select('id, batch_pieces(quantity), cut_plans(id, kind), batch_orders(order_id)').eq('id', batchId).maybeSingle();
    if (r.error) throw r.error;
    sig = PROG.sig(r.data);
  }
  const [batch, cores, sizes, plist] = await Promise.all([LOTES.batch(batchId), LOTES.colors(), LOTES.sheetSizes(), LOTES.params()]);
  const F = { v: PROG.VERSAO, chapas: [], fitas: [], itens: [], esp: [], avisos: [], semXml: [], pecas: 0, pedidos: 0 };
  const acc = {}, soma1 = function (o) {
    const alvo = (o.esp ? 'e|' : 'i|') + o.k;
    if (!acc[alvo]) acc[alvo] = Object.assign({}, o, { q: 0 });
    acc[alvo].q += o.q;
  }, soma = function (o) { PROG.iguais(o).forEach(soma1); };
  const noPlano = await DUPLADOS.jaNoPlano(batch);
  const par = Object.assign(PROG.params(plist, batch.params_id), { use_offcuts: false });
  F.pecas = batch._pieces.filter(function (p) { return p.duplado_role !== 'blank'; }).reduce(function (n, p) { return n + (Number(p.quantity) || 0); }, 0);

  const pecas = await PROG._aPlanejar(batch, noPlano, null);
  const finais = batch._pieces.filter(function (p) { return p.duplado_role === 'final'; });
  for (const g of LOTES.groupPieces(pecas, cores)) {
    if (!g.color_id) { F.avisos.push(g.qty + ' peça(s) sem cor'); continue; }
    if (g.edge_m > 0) F.fitas.push({ color_id: g.color_id, nome: g.color_name, q: Math.round(g.edge_m * 10) / 10 });
    const size = sizes.find(function (s) { return g.color && s.id === g.color.default_sheet_size_id; });
    if (!size) { F.avisos.push(g.color_name + ': cor sem chapa padrão no cadastro'); continue; }
    const pg = g.barra ? Object.assign({}, par, { trim_left_mm: 0, trim_right_mm: 0, trim_top_mm: 0, trim_bottom_mm: 0, allow_rotation: true, stack_mode: 'nenhum' }) : par;
    const todas = LOTES.expandForNesting(g.rows);
    const cabem = todas.filter(function (p) { return NESTING.pieceFitsSheet(p, size.width_mm, size.height_mm, pg); });
    if (cabem.length < todas.length) F.avisos.push(g.color_name + ': ' + (todas.length - cabem.length) + ' peça(s) maior(es) que a chapa');
    if (!cabem.length) continue;
    const r = await LOTES_UI.nestRun({ pieces: cabem, offcutBins: [], newSheet: { sheet_size_id: size.id, name: size.name, w: Number(size.width_mm), h: Number(size.height_mm) }, params: pg });
    const ja = F.chapas.find(function (c) { return c.color_id === g.color_id && c.size_id === size.id; });
    if (ja) ja.q += r.summary.sheets_new;
    else F.chapas.push({ color_id: g.color_id, size_id: size.id, nome: g.color_name, chapa: size.name, q: r.summary.sheets_new });
  }

  // insumos
  const bo = await erp.from('batch_orders').select('order_id').eq('batch_id', batchId);
  if (bo.error) throw bo.error;
  const ids = (bo.data || []).map(function (x) { return x.order_id; });
  F.pedidos = ids.length;
  let ords = [];
  if (ids.length) {
    const o = await sb.from('orders').select('id, order_type, factory_number, po_name, promob_meta').in('id', ids);
    if (o.error) throw o.error;
    ords = o.data || [];
  }
  for (const o of ords.filter(function (x) { return x.order_type === 'promob'; })) {
    const path = o.promob_meta && o.promob_meta.xml_path;
    const rot = String(o.factory_number || '').padStart(5, '0') + (o.po_name ? ' ' + o.po_name : '');
    if (!path) { F.semXml.push({ id: o.id, nome: rot }); continue; }
    try {
      const d = await sb.storage.from('promob-xml').download(path);
      if (d.error) throw d.error;
      PROG.lerXml(await d.data.text()).forEach(soma);
    } catch (e) { F.semXml.push({ id: o.id, nome: rot }); F.avisos.push('XML do pedido ' + rot + ' não abriu: ' + (e.message || e)); }
  }
  const studio = ords.filter(function (x) { return x.order_type !== 'promob'; });
  if (studio.length) {
    const pi = await sb.from('purchased_items').select('code, name, kind');
    const kind = {}; (pi.data || []).forEach(function (x) { if (x.code) kind[x.code] = x.kind; });
    const pr = await LOTES.processos(batchId);
    let mont = [];
    try { mont = (await LOTES.ferragemMontagem(batchId)).linhas || []; }
    catch (e) { F.avisos.push('Minifix e cavilha não contados: ' + (e.message || e)); }
    (pr.ferragens || []).concat(mont).forEach(function (f) {
      const e = PROG.especial((f.code || '') + ' ' + f.nome, kind[f.code]);
      const un = f.unit || 'un', q = /^(m|m²|m2)$/i.test(un) ? f.total : Math.ceil(f.total - 1e-6);
      if (e) soma({ k: 'esp|' + (f.code || f.nome), cat: e, nome: f.nome, un: un, q: q, esp: true });
      else soma({ k: 'it|' + (f.code || f.nome), cat: /\bLED\b/i.test(f.nome) ? 'aluminio' : f.cat === 'comprado' ? 'acessorio' : 'ferragem', nome: f.nome, un: un, q: q });
    });
    (pr.vidros || []).forEach(function (v) { const nm = v.tipo + ', ' + Math.round(v.w) + ' × ' + Math.round(v.h) + ' mm'; soma({ k: 'esp|vidro|' + nm, cat: 'vidro', nome: nm, un: 'peça', q: v.quantity, esp: true }); });
    (pr.dovetail || []).forEach(function (g) { const nm = Math.round(g.w) + ' × ' + Math.round(g.h) + ' × ' + Math.round(g.d) + ' mm'; soma({ k: 'esp|dov|' + nm, cat: 'dovetail', nome: 'Dovetail ' + nm, un: 'un', q: g.quantity, esp: true }); });
    (pr.aluminio || []).forEach(function (a) {
      const cab = /cabide|closet rod/i.test(a.material), nb = Array.isArray(a.barras) ? a.barras.length : 0;
      const barra = !cab && nb > 0;
      soma({ k: 'alu|' + a.material, cat: cab ? 'acessorio' : 'aluminio', nome: a.material, un: barra ? 'barra' : 'm', q: barra ? nb : a.totalMm / 1000 });
    });
    // fita larga dos duplados do Studio (os do PROMOB vêm no XML)
    const doStudio = new Set(studio.map(function (o) { return o.id; }));
    finais.filter(function (p) { return doStudio.has(p.order_id); }).forEach(function (p) {
      soma({ k: 'f40|' + p.color_name, cat: 'fita', nome: 'Fita 40 mm ' + p.color_name + ' (duplado)', un: 'm', q: 2 * (Number(p.comprimento_mm) + Number(p.largura_mm)) / 1000 * (Number(p.quantity) || 1) });
    });
  }
  Object.keys(acc).forEach(function (k) {
    const o = acc[k], e = o.esp; delete o.esp;
    o.q = /^m/.test(o.un) ? Math.round(o.q * 100) / 100 : Math.ceil(o.q - 1e-6);
    if (o.q > 0) (e ? F.esp : F.itens).push(o);
  });
  const up = await erp.from('batches').update({ forecast: F, forecast_sig: sig, forecast_at: new Date().toISOString() }).eq('id', batchId);
  if (up.error) throw up.error;
  return F;
};

/* Lote FINALIZADO não entra na fila (21/12, L0017): mesma regra da lista de
   Lotes — todos os pedidos ENTREGUES, ou 100% apontado (coleta liberada = só pago).
   Só confere os lotes que apareceriam aqui. Falhou a leitura = lote fica. */
PROG.tiraFinalizados = async function (S) {
  const cand = S.lotes.filter(function (b) { return b.queue_sent_at || b.queue_pos != null || !b._planos.length; });
  const ids = []; cand.forEach(function (b) { (b.batch_orders || []).forEach(function (o) { if (o.order_id && ids.indexOf(o.order_id) < 0) ids.push(o.order_id); }); });
  const fim = {};
  for (let i = 0; i < ids.length; i += 150) {
    const r = await DATA.sb().from('orders').select('id, status, delivered_at').in('id', ids.slice(i, i + 150));
    if (r.error) { console.warn('[programacao] pedidos', r.error); return; }
    (r.data || []).forEach(function (o) { fim[o.id] = !!(o.delivered_at || o.status === 'delivered'); });
  }
  const fora = new Set();
  for (const b of cand) {
    const os = (b.batch_orders || []).map(function (o) { return o.order_id; }).filter(Boolean);
    if (os.length && os.every(function (id) { return fim[id]; })) { fora.add(b.id); continue; }
    const pc = (b.batch_pieces || []).reduce(function (n, p) { return n + (Number(p.quantity) || 0); }, 0);
    const c = await PROG.erp().from('piece_scans').select('id', { count: 'exact', head: true }).eq('batch_id', b.id);
    if (pc > 0 && !c.error && c.count >= pc) fora.add(b.id);
  }
  S.lotes = S.lotes.filter(function (b) { return !fora.has(b.id); });
};

/* ---- DADOS DA TELA -------------------------------------------------------- */
PROG.load = async function () {
  const erp = PROG.erp();
  const q = await Promise.all([
    erp.from('batches').select('id, code, name, status, target_date, params_id, queue_pos, queue_out, queue_sent_at, forecast, forecast_sig, consumed_at, batch_pieces(quantity), batch_orders(order_id), cut_plans(id, code, version, status, kind)')
      .not('status', 'in', '(concluido,cancelado)').order('created_at').limit(300),
    LOTES.sheetStock(), LOTES.edgeTapes(), LOTES.colors(), LOTES.sheetSizes(),
    erp.from('item_stock').select('*'),
    erp.from('purchase_orders').select('*').neq('status', 'cancelado').order('ordered_at', { ascending: false }).limit(1000)
  ]);
  [q[0], q[5], q[6]].forEach(function (r) {
    if (r.error) throw new Error(/queue_pos|forecast|item_stock|purchase_orders|consumed_at/.test(r.error.message || '') ? 'Falta rodar a migration 425 no Supabase (database/migration_425_programacao_master.sql).' : r.error.message);
  });
  const S = { lotes: q[0].data || [], chapa: q[1], fita: q[2], cor: {}, size: {}, item: {}, compras: q[6].data || [], jobs: {} };
  (q[3] || []).forEach(function (c) { S.cor[c.id] = c; });
  (q[4] || []).forEach(function (s) { S.size[s.id] = s; });
  (q[5].data || []).forEach(function (i) { if (!LOTES.itemInativo(i.item_key, i.name)) S.item[i.item_key] = i; });
  S.lotes.forEach(function (b) { b._planos = (b.cut_plans || []).filter(function (p) { return p.kind !== 'duplado' && p.status !== 'cancelado'; }); });
  await Promise.all([PROG.tiraFinalizados(S), PROG.carregaPrecos(S)]);   // preços: programacao-compras.js, só adm
  const pids = S.lotes.filter(function (b) { return b.queue_sent_at || b.queue_pos != null; }).reduce(function (l, b) { return l.concat(b._planos.map(function (p) { return p.id; })); }, []);
  if (pids.length) {
    const j = await erp.from('machine_jobs').select('id, plan_id, status, cut_status, sheets_cut, sheets_total, created_at').in('plan_id', pids).neq('status', 'cancelado').order('created_at', { ascending: false });
    if (!j.error) (j.data || []).forEach(function (x) { if (!S.jobs[x.plan_id]) S.jobs[x.plan_id] = x; });
  }
  // lote sem plano entra no fim da fila; daí pra frente a posição fica gravada
  let max = S.lotes.reduce(function (m, b) { return Math.max(m, Number(b.queue_pos) || 0); }, 0);
  for (const b of S.lotes) {
    if (b.queue_pos != null || b.queue_out || b._planos.length || !(b.batch_pieces || []).length) continue;
    b.queue_pos = ++max;
    const u = await erp.from('batches').update({ queue_pos: b.queue_pos }).eq('id', b.id).is('queue_pos', null);
    if (u.error) throw u.error;
  }
  const cortado = function (b) { return b._planos.length > 0 && b._planos.every(function (p) { const j = S.jobs[p.id]; return p.status === 'cortado' || (j && j.cut_status === 'cortado'); }); };
  S.maq = S.lotes.filter(function (b) { return b.queue_sent_at && !cortado(b); });
  S.fila = S.lotes.filter(function (b) { return !b.queue_sent_at && !b.queue_out && b.queue_pos != null; }).sort(function (a, b) { return a.queue_pos - b.queue_pos; });
  S.enviados = S.lotes.filter(function (b) { return b.queue_sent_at; });
  return S;
};

/* Fita larga (43 mm) da cor: mesma escolha da erp.wide_tape (migration 452). */
PROG.fitaLarga = function (S, cid) {
  const d = function (t) { return Math.abs(Number(t.width_mm) - 43); };
  return S.fita.filter(function (t) { return t.color_id === cid && Number(t.width_mm) > 30; }).sort(function (a, b) { return d(a) - d(b) || Number(b.thickness_mm) - Number(a.thickness_mm) || (a.id < b.id ? -1 : 1); })[0] || null;
};
/* compra de fita larga (fn|cor|largura|esp, do fornecedor ou do Pedido feito) → linha do duplado */
PROG.chaveCompra = function (S, k) {
  const p = String(k).split('|'), c = p[0] === 'fn' && Number(p[2]) > 30 && S.cor[p[1]];
  return c ? 'f40|' + c.name : k;
};

/* Quem está em cima pega o estoque primeiro. */
PROG.conta = function (S) {
  const it = {}, novo = function (k, o) { return it[k] || (it[k] = Object.assign({ k: k, precisa: 0, estoque: 0, caminho: 0, onde: null }, o)); };
  const chapa = function (cid, sid, nome) {
    const l = S.chapa.find(function (x) { return x.color_id === cid && x.sheet_size_id === sid; }), c = S.cor[cid];
    return novo('ch|' + cid + '|' + sid, { cat: 'chapa', nome: nome || (c && c.name) || '—', cor: c, un: 'chapa', linha: l || null, contado: !!l, estoque: l ? Number(l.quantity) || 0 : 0, color_id: cid, size_id: sid });
  };
  const fitaDe = function (cid) { const t = S.fita.filter(function (x) { return x.color_id === cid; }); return t.find(function (x) { return x.is_default; }) || t[0] || null; };
  const fita = function (cid, nome) {
    const t = fitaDe(cid), c = S.cor[cid];
    return novo('ft|' + cid, { cat: 'fita', nome: 'Fita ' + (nome || (c && c.name) || ''), cor: c, un: 'm', linha: t, contado: !!t, estoque: t ? Number(t.stock_m) || 0 : 0, rolo: (t && Number(t.roll_m)) || 91 });   // sem rolo cadastrado: 300 pés
  };
  const item = function (o) {
    const s = S.item[o.k], larga = /^f40\|/.test(o.k) ? Object.values(S.cor).find(function (c) { return c.name === o.k.slice(4); }) || {} : null;
    const tl = larga && PROG.fitaLarga(S, larga.id);   // fita larga também é comprada em rolo
    /* 28/12 (452): o rolo de 43 mm de Materiais É a fita do duplado. Sobra em item_stock só o que a 452 ainda não passou pra fita. */
    if (tl) return novo(o.k, { cor: larga, rolo: Number(tl.roll_m) || 92, cat: 'fita', nome: 'Fita ' + PROG.n(tl.width_mm) + ' mm ' + larga.name + ' (duplado)', un: 'm', linha: tl, contado: true,
      estoque: Math.round(((Number(tl.stock_m) || 0) + (s ? Number(s.quantity) || 0 : 0)) * 100) / 100, compra: 'fn|' + larga.id + '|' + Number(tl.width_mm) + '|' + Number(tl.thickness_mm) });
    return novo(o.k, { cor: larga && larga.id ? larga : null, rolo: larga ? 92 : 0, cat: o.cat, nome: o.nome, un: o.un, manual: true, contado: !!(s && s.counted_at), estoque: s ? Number(s.quantity) || 0 : 0 });
  };
  const usos = S.fila.map(function (b) {
    const f = b.forecast, u = [];
    if (f) {
      (f.chapas || []).forEach(function (c) { u.push([chapa(c.color_id, c.size_id, c.nome), c.q]); });
      (f.fitas || []).forEach(function (c) { u.push([fita(c.color_id, c.nome), c.q]); });
      if (!b.consumed_at) (f.itens || []).forEach(function (o) { if (!LOTES.itemInativo(o.k, o.nome)) u.push([item(o), o.q]); });
    }
    return { b: b, u: u };
  });
  // saldo negativo = lote já enviado com falta: continua na lista de compra
  S.chapa.forEach(function (l) { if (Number(l.quantity) < 0) chapa(l.color_id, l.sheet_size_id); });
  S.fita.forEach(function (t) {
    if (!(Number(t.stock_m) < 0)) return;
    if (fitaDe(t.color_id) === t) fita(t.color_id);
    else if (PROG.fitaLarga(S, t.color_id) === t && S.cor[t.color_id]) item({ k: 'f40|' + S.cor[t.color_id].name, cat: 'fita', un: 'm' });
  });
  Object.keys(S.item).forEach(function (k) { const s = S.item[k]; if (Number(s.quantity) < 0) item({ k: k, cat: s.cat, nome: s.name, un: s.unit }); });
  S.compras.forEach(function (c) { if (c.status !== 'pedido' || c.batch_id) return; const i = it[PROG.chaveCompra(S, c.item_key)]; if (i) i.caminho += Number(c.quantity) || 0; });
  /* ESPERA (29/12, Matt: "quero que suma só quando a chapa chegar... isso aqui não está mostrando a realidade"):
     espera[lote][item] = o que já foi COMPRADO e o lote precisa, mas ainda não deu entrada. Não é falta (não manda
     comprar de novo) e também não é estoque: a linha e o aviso do lote só somem com a entrada no recebimento. */
  const resta = {}, falta = {}, usa = {}, tem = {}, espera = {};
  Object.keys(it).forEach(function (k) { tem[k] = it[k].estoque; resta[k] = it[k].estoque + it[k].caminho; if (resta[k] < 0) it[k].onde = 'lote já enviado'; });
  usos.forEach(function (x) {
    falta[x.b.id] = {}; usa[x.b.id] = {}; espera[x.b.id] = {};
    x.u.forEach(function (p) {
      const i = p[0], q = Number(p[1]) || 0, f = Math.max(0, Math.round((q - Math.max(0, resta[i.k])) * 100) / 100);
      const w = Math.round((Math.max(0, q - Math.max(0, tem[i.k])) - f) * 100) / 100; tem[i.k] -= q;
      if (w > 0) espera[x.b.id][i.k] = (espera[x.b.id][i.k] || 0) + w;
      i.precisa += q; resta[i.k] -= q; usa[x.b.id][i.k] = (usa[x.b.id][i.k] || 0) + q;
      if (f > 0) { falta[x.b.id][i.k] = (falta[x.b.id][i.k] || 0) + f; if (!i.onde) i.onde = 'falta no ' + x.b.code; }
    });
  });
  const lista = Object.keys(it).map(function (k) { const i = it[k]; i.comprar = Math.max(0, Math.round((i.precisa - i.estoque - i.caminho) * 100) / 100); return i; });
  // especiais: por lote, sem estoque; as do lote já enviado continuam até comprar
  const esp = [];
  S.enviados.concat(S.fila).forEach(function (b) {
    ((b.forecast && b.forecast.esp) || []).forEach(function (o) {
      const ped = S.compras.filter(function (c) { return c.batch_id === b.id && c.item_key === o.k; }).reduce(function (n, c) { return n + (Number(c.quantity) || 0); }, 0);
      esp.push({ k: o.k, cat: o.cat, nome: o.nome, un: o.un, precisa: o.q, pedido: ped, comprar: Math.max(0, Math.round((o.q - ped) * 100) / 100), b: b });
    });
  });
  return { lista: lista, falta: falta, espera: espera, usa: usa, esp: esp, item: it };
};

/* ---- DESENHO --------------------------------------------------------------- */
PROG.css = function () {
  if (document.getElementById('prog-css')) return;
  const st = document.createElement('style'); st.id = 'prog-css';
  st.textContent = '.pm-cols{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:20px;align-items:start}@media(max-width:1000px){.pm-cols{grid-template-columns:minmax(0,1fr)}}' +
    '.pm-maq{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:0 0 16px;padding:10px 14px;border:1px solid var(--border);border-radius:10px;background:#fff}' +
    '.pm-maq .m{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--border);border-radius:8px;padding:5px 10px}.pm-maq .bar{width:90px;height:7px;border-radius:4px;background:#eceae4;overflow:hidden}.pm-maq .bar i{display:block;height:100%;background:var(--ok)}' +
    '.pm-hd{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;justify-content:space-between;min-height:40px;margin-bottom:8px}.pm-hd h2{margin:0;font-size:16px}' +
    '.pm-lot{display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:6px 12px;padding:14px;border:1px solid var(--border);border-radius:12px;background:#fff;margin-bottom:10px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}' +
    '.pm-lot.first{border:2px solid #3d3d3d}.pm-lot.drag{cursor:grabbing;box-shadow:0 12px 30px rgba(0,0,0,.25);position:relative;z-index:9}.pm-lot .num{font-size:22px;font-weight:700;color:var(--muted);text-align:center}.pm-lot.first .num{color:var(--text)}' +
    '.pm-lot b.c{font-size:18px}.pm-ups{display:flex;gap:4px}.pm-ups button{width:34px;height:34px;padding:0;display:flex;align-items:center;justify-content:center}.pm-lot a,.pm-maq a,.pm-it a{color:inherit}.pm-mats{grid-column:2/-1;display:flex;flex-wrap:wrap;gap:6px}.pm-mat{display:flex;align-items:center;gap:7px;border:1px solid var(--border);border-radius:8px;padding:4px 9px 4px 4px;font-size:13px}.pm-mat.w{border-color:#d9b25f;color:#8a6318}.pm-mat.f{border-color:var(--danger);color:var(--danger)}' +
    '.pm-falta,.pm-falta:hover,.pm-falta:focus{background:#fbe3e1!important;color:var(--danger)!important;border:1px solid #f0b9b3;border-radius:999px;padding:3px 11px;font-size:12px;font-weight:700;cursor:pointer}.pm-flist{grid-column:2/-1;border:1px solid #f0b9b3;border-radius:10px;background:#fdf4f3;padding:4px 10px}.pm-flist>div{display:flex;align-items:center;gap:8px;padding:5px 0;font-size:13px}.pm-flist>div+div{border-top:1px solid #f3d6d2}.pm-flist b{margin-left:auto;color:var(--danger)}' +
    '.pm-ir{margin-left:auto;display:flex;flex-wrap:wrap;gap:8px}.pm-conf{grid-column:2/-1;border:1px solid var(--border);border-radius:10px;background:#faf9f6;padding:10px 12px;cursor:default}.pm-conf .t{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin-bottom:6px}.pm-conf table{width:100%;border-collapse:collapse;font-size:13px}.pm-conf th{font-weight:400;color:var(--muted);text-align:right;padding:3px 6px}.pm-conf td{text-align:right;padding:4px 6px;border-top:1px solid var(--border);font-variant-numeric:tabular-nums}.pm-conf th:first-child,.pm-conf td:first-child{text-align:left}.pm-conf td:first-child>*{vertical-align:middle}.pm-conf .r td{border-top:0;padding:0 6px 6px;font-size:12px;color:var(--muted)}.pm-conf summary{cursor:pointer}.pm-conf .f{color:var(--danger)}.pm-conf .ok{color:var(--ok)}' +
    '.pm-act{grid-column:2/-1;display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center}.pm-box{border:1px solid var(--border);border-radius:12px;background:#fff;overflow:hidden;margin-bottom:18px}.pm-cat{padding:8px 14px;font-weight:700;background:#f1efea;display:flex;justify-content:space-between}' +
    '.pm-it{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(0,.62fr)) minmax(0,.95fr) 108px;gap:8px;padding:8px 14px;border-top:1px solid var(--border);align-items:center}.pm-it>span:not(:first-child){text-align:right;font-variant-numeric:tabular-nums}.pm-it.h{font-size:12px;color:var(--muted);border:0}.pm-it .nm{display:flex;gap:9px;align-items:center}.pm-it small{display:block;font-size:12px;color:var(--muted);font-weight:400}.pm-it .buy{font-size:15px;font-weight:700}' +
    '.pm-it.e{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr) minmax(0,.7fr) 108px}.pm-it button.st{background:none;border:0;border-bottom:1px dashed #9a9388;border-radius:0;color:inherit;padding:2px 0;font:inherit;cursor:pointer}' +
    '@media(max-width:600px){.pm-it,.pm-it.e{grid-template-columns:repeat(2,minmax(0,1fr))}.pm-it .nm{grid-column:1/-1}.pm-it.h{display:none}.pm-it>span:not(:first-child){text-align:left}.pm-it [data-l]::before{content:attr(data-l) ": ";color:var(--muted);font-weight:400;font-size:12px}}';
  document.head.appendChild(st);
};
PROG.soComprar = function () { try { return localStorage.getItem('erp_prog_so') !== '0'; } catch (e) { return true; } };

PROG.render = function () {
  PROG.css();
  return UI.head('Programação Master', 'Arraste os lotes para mudar a ordem. O de cima é o próximo a ir para a máquina e pega o estoque primeiro.',
      '<a class="erp-btn" href="#/lotes/novo">+ Fechar um lote</a>') +
    '<div id="lotes-toast" style="display:none"></div><div id="prog-corpo"></div>';
};
PROG.after = function (p, S) { PROG.S = S; PROG._assin = PROG.assinatura(S); PROG.desenha(); PROG.calcula(); };
PROG.naTela = function () { return (location.hash || '').split('?')[0] === '#/programacao' && !!document.getElementById('prog-corpo'); };
PROG.assinatura = function (S) {
  return JSON.stringify([S.lotes.map(function (b) { return [b.id, b.name, b.status, b.queue_pos, b.queue_out, b.queue_sent_at, b.forecast_sig, b.consumed_at, PROG.sig(b), b._planos.map(function (p) { return p.status; })]; }),
    S.jobs, S.chapa.map(function (x) { return [x.id, x.quantity]; }), S.fita.map(function (x) { return [x.id, x.stock_m]; }), S.item, S.precos, S.compras.map(function (c) { return [c.id, c.status]; })]);
};
PROG.recarrega = async function () {
  const S = await PROG.load();
  PROG.S = S; PROG._assin = PROG.assinatura(S);
  if (PROG.naTela()) { PROG.desenha(); PROG.calcula(); }
};
/* calcula a previsão dos lotes novos ou que mudaram, um de cada vez */
PROG.calcula = async function () {
  if (PROG._calc) return;
  PROG._calc = true;
  try {
    for (;;) {
      if (!PROG.naTela()) break;
      const b = PROG.S.fila.find(function (x) { return !x._erroPrev && x.forecast_sig !== PROG.sig(x); });
      if (!b) break;
      const sig = PROG.sig(b);
      try { const F = await PROG.prever(b.id, sig); const v = PROG.S.lotes.find(function (x) { return x.id === b.id; }); if (v) { v.forecast = F; v.forecast_sig = sig; } }
      catch (e) { console.error('[programacao]', b.code, e); const v = PROG.S.lotes.find(function (x) { return x.id === b.id; }) || b; v._erroPrev = e.message || String(e); }
      if (PROG.naTela() && !PROG._g) PROG.desenha();
    }
  } finally { PROG._calc = false; }
};

PROG.desenha = function () {
  const el = document.getElementById('prog-corpo'); if (!el) return;
  const S = PROG.S, c = PROG.conta(S), E = UI.esc, n = PROG.n;
  const maq = S.maq.map(function (b) {
    const js = b._planos.map(function (p) { return S.jobs[p.id]; }).filter(Boolean);
    const tot = js.reduce(function (t, j) { return t + (j.sheets_total || 0); }, 0), cut = js.reduce(function (t, j) { return t + Math.min(j.sheets_cut || 0, j.sheets_total || 0); }, 0);
    const ruim = !js.length || js.some(function (j) { return j.status === 'erro'; });
    const esp = js.some(function (j) { return j.status === 'enviado' || j.status === 'montando'; });
    return '<span class="m"><a href="#/lotes/' + b.id + '"><b>' + E(b.code) + '</b></a> ' + E(b.name || '') + (LOTES.ehRefazer(b) ? ' ' + UI.pill('urgente', 'erp-pill-danger') : '') +
      (ruim ? ' ' + UI.pill('envio não chegou', 'erp-pill-danger') + '<button class="erp-btn-secondary erp-btn-sm" data-volta="' + b.id + '">Voltar para a fila</button>'
        : esp ? ' ' + UI.pill('esperando a máquina', 'erp-pill-warn') : '<span class="bar"><i style="width:' + (tot ? 100 * cut / tot : 0) + '%"></i></span>' + cut + ' de ' + tot + ' chapas') + '</span>';
  }).join('');
  const chFila = S.fila.reduce(function (t, b) { return t + ((b.forecast && b.forecast.chapas) || []).reduce(function (m, x) { return m + x.q; }, 0); }, 0);

  const fila = S.fila.map(function (b, i) {
    const f = b.forecast, vale = f && b.forecast_sig === PROG.sig(b), fl = c.falta[b.id] || {}, nf = Object.keys(fl).length, wt = c.espera[b.id] || {}, nw = Object.keys(wt).length;
    const espF = c.esp.filter(function (x) { return x.b === b && x.comprar > 0; }).length;
    const mats = !f ? '' : (f.chapas || []).map(function (x) {
      const ff = fl['ch|' + x.color_id + '|' + x.size_id], ww = wt['ch|' + x.color_id + '|' + x.size_id];
      return '<span class="pm-mat' + (ff ? ' f' : ww ? ' w' : '') + '">' + LOTES_UI.corQuadro(S.cor[x.color_id], 26) + E(x.nome) + ' <b>' + x.q + '</b>' + (ff || ww ? ' (' + [ff ? 'faltam ' + n(ff) : '', ww ? n(ww) + ' a caminho' : ''].filter(Boolean).join(', ') + ')' : '') + '</span>';
    }).join('') || '<span class="erp-muted">Todas as chapas já têm plano salvo.</span>';
    return '<div class="pm-lot' + (i ? '' : ' first') + '" data-id="' + b.id + '"><span class="num">' + (i + 1) + '</span>' +
      '<div><a href="#/lotes/' + b.id + '" draggable="false"><b class="c">' + E(b.code) + '</b></a> ' + E(b.name || '') + (LOTES.ehRefazer(b) ? ' ' + UI.pill('urgente', 'erp-pill-danger') : '') + '<br><span class="erp-muted">' +
        (b.batch_orders || []).length + ' pedido(s)' + (f ? ', ' + n(f.pecas) + ' peças' : '') + (b.target_date ? ', entrega ' + UI.date(b.target_date + 'T12:00:00') : '') + (b._planos.length ? ', plano ' + b._planos.map(function (p) { return E(p.code || ''); }).join(' + ') : '') + '</span></div>' +
      '<div class="pm-ups"><button class="erp-btn-secondary" data-mv="' + b.id + '" data-d="-1" title="Subir"' + (i ? '' : ' disabled') + '>↑</button><button class="erp-btn-secondary" data-mv="' + b.id + '" data-d="1" title="Descer"' + (i < S.fila.length - 1 ? '' : ' disabled') + '>↓</button>' +
        '<button class="erp-btn-secondary" data-tira="' + b.id + '" title="Tirar da fila (o lote continua em Lotes)">✕</button></div>' +
      '<div class="pm-mats">' + mats + '</div><div class="pm-act">' +
        (b._erroPrev ? UI.pill('previsão falhou: ' + b._erroPrev.slice(0, 90), 'erp-pill-danger') : !vale ? UI.pill('calculando a previsão…', 'erp-pill-warn')
          : nf ? '<button class="pm-falta" data-falta="' + b.id + '" title="Ver o que falta">falta comprar ' + nf + (nf > 1 ? ' itens' : ' item') + ' ' + (PROG._faltaAb && PROG._faltaAb[b.id] ? '▴' : '▾') + '</button>' : nw ? '' : UI.pill('material completo', 'erp-pill-ok')) +
        (nw && vale && !b._erroPrev ? '<span title="' + E(Object.keys(wt).map(function (k) { return (c.item[k] || {}).nome || k; }).join(', ')) + '">' + UI.pill('comprado, esperando chegar: ' + nw + (nw > 1 ? ' itens' : ' item'), 'erp-pill-warn') + '</span>' : '') +
        (espF ? UI.pill(espF + ' compra(s) especial(is)', 'erp-pill-warn') : '') +
        (f && f.semXml && f.semXml.length ? '<button class="erp-btn-secondary erp-btn-sm" data-xml="' + b.id + '" title="' + E(f.semXml.map(function (x) { return x.nome; }).join(', ')) + '">Ferragens não contadas: anexar ' + f.semXml.length + ' XML</button>' : '') +
        (f && f.avisos && f.avisos.length ? '<span class="erp-xs" style="color:var(--danger)">' + f.avisos.map(E).join(' · ') + '</span>' : '') +
        (i ? '' : '<span class="pm-ir"><button class="erp-btn-secondary" data-confere="' + b.id + '" title="Roda o plano com os retalhos só para conferir as chapas. Não salva nada.">Plano de corte</button><button data-envia="' + b.id + '">Enviar para a máquina</button></span>') + '</div>' +
      (i ? '' : PROG.confHtml(b)) +
      (nf && vale && PROG._faltaAb && PROG._faltaAb[b.id] ? '<div class="pm-flist">' + Object.keys(fl).map(function (k) {
        const it = c.item[k] || { nome: k, un: '' }, q = fl[k], rolos = it.rolo ? Math.ceil(q / it.rolo - 1e-6) : 0;
        return '<div>' + (it.cor ? LOTES_UI.corQuadro(it.cor, 22) : '') + '<span>' + E(it.nome) + '</span><b>faltam ' + (rolos ? PROG.unidade(rolos, 'rolo') + ' (' + n(q) + ' m)' : PROG.unidade(q, it.un)) + '</b></div>';
      }).join('') + '</div>' : '') + '</div>';
  }).join('') || '<div class="erp-empty">Nenhum lote na fila. Feche um lote e ele entra aqui.</div>';
  const fora = S.lotes.filter(function (b) { return S.fila.indexOf(b) < 0 && !b.queue_sent_at; });
  const so = PROG.soComprar();
  const loteDe = {}; S.lotes.forEach(function (b) { loteDe[b.id] = b.code; });
  const vem = S.compras.filter(function (x) { return x.status === 'pedido'; }).map(function (x) {
    return '<div class="pm-it e"><span class="nm"><span>' + E(x.name) + '<small>pedido em ' + UI.date(x.ordered_at) + '</small></span></span><span data-l="Lote">' + E(x.batch_id ? loteDe[x.batch_id] || '—' : 'estoque') + '</span><span data-l="Quantidade">' + PROG.unidade(x.quantity, x.unit) + '</span>' +
      '<span style="display:flex;gap:4px;justify-content:flex-end"><button class="erp-btn-sm" data-che="' + x.id + '">Chegou</button><button class="erp-btn-secondary erp-btn-sm" data-canc="' + x.id + '" title="Cancelar este pedido de compra">✕</button></span></div>';
  }).join('');
  el.innerHTML = '<div class="pm-maq"><b>Na máquina</b>' + (maq || '<span class="erp-muted">nenhum lote cortando agora</span>') + '</div><div class="pm-cols"><section>' +
    '<div class="pm-hd"><h2>Fila de produção</h2><span class="erp-muted">' + S.fila.length + ' lote(s), ' + n(chFila) + ' chapas previstas</span></div><div id="prog-fila">' + fila + '</div>' +
    (fora.length ? '<div class="erp-toolbar"><select id="prog-add"><option value="">Colocar outro lote na fila…</option>' + fora.slice().reverse().map(function (b) { return '<option value="' + b.id + '">' + E(b.code + ' ' + (b.name || '')) + (b._planos.length ? ' (já tem plano)' : '') + '</option>'; }).join('') + '</select></div>' : '') +
    '</section><section>' + PROG.comprasHtml(c, S, so) +
    (vem ? '<div class="pm-hd"><h2>A caminho</h2></div><div class="pm-box">' + vem + '</div>' : '') + '</section></div>';
  PROG._c = c;
};

/* ---- AÇÕES ----------------------------------------------------------------- */
PROG.faz = async function (fn) {
  if (PROG._ocup) return; PROG._ocup = true;
  try { await fn(); await PROG.recarrega(); }
  catch (e) { console.error('[programacao]', e); alert('Não deu certo: ' + ((e && e.message) || e)); try { await PROG.recarrega(); } catch (x) { /* ok */ } }
  finally { PROG._ocup = false; }
};
PROG.ck = function (r) { if (r && r.error) throw r.error; return r; };
PROG.muda = async function (id, patch) { PROG.ck(await PROG.erp().from('batches').update(patch).eq('id', id)); };
PROG.gravaOrdem = async function () {
  const lst = PROG.S.fila;
  for (let i = 0; i < lst.length; i++) if (Number(lst[i].queue_pos) !== i + 1) { await PROG.muda(lst[i].id, { queue_pos: i + 1 }); lst[i].queue_pos = i + 1; }
};
PROG.pedeNum = function (titulo, sug) {
  const v = prompt(titulo, String(sug).replace('.', ','));
  if (v == null) return null;
  const t = v.trim(), x = Number(/,/.test(t) || /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t);   // 1.200 = mil e duzentos
  if (!isFinite(x) || x < 0 || t === '') { alert('Quantidade inválida.'); return null; }
  return x;
};
PROG.compra = async function (o) { PROG.ck(await PROG.erp().from('purchase_orders').insert(o)); };
PROG.chegou = async function (id) {   // 23/12 (431): mesma entrada do Recebimento do celular, tudo ou nada
  const c = PROG.S.compras.find(function (x) { return x.id === id; });
  PROG.ck(await PROG.erp().rpc('receive_goods', { p_id: crypto.randomUUID(), p_lines: [{ po_id: id, qty: Number(c.quantity), roll_m: c.roll_m || null }] }));
};
PROG.anexaXml = function (batchId) {
  const b = PROG.S.lotes.find(function (x) { return x.id === batchId; }), pend = ((b.forecast && b.forecast.semXml) || []);
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xml';
  const vai = function (o) {
    inp.onchange = function () {
      const f = inp.files[0]; if (!f) return;
      PROG.faz(async function () {
        const sb = DATA.sb(), txt = await f.text(), itens = PROG.lerXml(txt);
        if (!confirm('Pedido ' + o.nome + '\nArquivo: ' + f.name + '\n' + itens.length + ' linha(s) de insumo no XML.\n\nAnexar este XML ao pedido?')) return;
        const at = PROG.ck(await sb.from('orders').select('promob_meta').eq('id', o.id).maybeSingle()).data;
        const path = o.id + '/' + f.name.normalize('NFD').replace(/[^\w.\- ]/g, '').replace(/\s+/g, '_');
        PROG.ck(await sb.storage.from('promob-xml').upload(path, new Blob([txt], { type: 'application/xml' }), { upsert: false }));
        const u = PROG.ck(await sb.from('orders').update({ promob_meta: Object.assign({}, (at && at.promob_meta) || {}, { xml_path: path, xml_error: null }) }).eq('id', o.id).select('id'));
        if (!(u.data || []).length) throw new Error('Seu login não pode alterar este pedido.');
        await PROG.muda(batchId, { forecast_sig: null });
      });
    };
    inp.click();
  };
  if (pend.length === 1) return vai(pend[0]);
  const r = prompt('De qual pedido é o XML? Digite o número da linha:\n\n' + pend.map(function (o, i) { return (i + 1) + ') ' + o.nome; }).join('\n'), '1');
  const o = r && pend[Number(r) - 1]; if (o) vai(o);
};

/* CONFERIR AS CHAPAS (23/12, Matt: "seria bom antes de enviar rodar o plano pra
   conferir essas chapas... faz o plano final mas não salva nada nem guarda nenhuma
   informação, só confere se o número de chapas cai com os retalhos ou não. Só pode
   funcionar pro primeiro da fila"). Mesmos parâmetros, retalhos e chapa do ENVIAR,
   só que SÓ LÊ (não chama planNewLoad, que prepara duplados e grava). O resultado
   vive na tela (PROG._conf) e some ao recarregar, trocar o 1º da fila ou mudar o lote. */
PROG.confDe = function (b) {
  const c = PROG._conf;
  return c && b && PROG.S.fila[0] === b && c.id === b.id && c.sig === PROG.sig(b) && Date.now() - c.t < 30 * 60000 ? c : null;
};
PROG.conferir = async function (batchId) {
  if (PROG._ocup) return;
  const b = PROG.S.fila[0]; if (!b || b.id !== batchId) return;
  PROG._ocup = true; PROG._conf = null;
  const trava = UI.trava('Conferindo as chapas do ' + b.code, [{ k: 'ler', label: 'Lendo o lote e os retalhos', peso: 1, seg: 5 }, { k: 'nest', label: 'Plano de corte com os retalhos', peso: 5, seg: 120 }]);
  try {
    trava.etapa('ler');
    const erp = PROG.erp(), sig = PROG.sig(b);
    const [batch, cores, sizes, plist, est, dupEst] = await Promise.all([LOTES.batch(batchId), LOTES.colors(), LOTES.sheetSizes(), LOTES.params(),
      erp.from('sheet_stock').select('color_id, sheet_size_id, quantity'), DUPLADOS.estoque()]);
    if (est.error) throw est.error;
    const par = PROG.paramsEnvio(plist), avisos = [], linhas = [];
    const gs = LOTES.groupPieces(await PROG._aPlanejar(batch, await DUPLADOS.jaNoPlano(batch), dupEst.slice()), cores);
    trava.etapa('nest');
    for (let i = 0; i < gs.length; i++) {
      const g = gs[i];
      trava.msg('Cálculo demorado: ' + (g.color_name || 'sem cor') + ' (' + (i + 1) + ' de ' + gs.length + ')…'); trava.parcial(i / gs.length);
      const size = sizes.find(function (x) { return g.color && x.id === g.color.default_sheet_size_id; });
      if (!g.color_id) { avisos.push(g.qty + ' peça(s) sem cor: o envio vai parar'); continue; }
      if (g.barra) { avisos.push(g.color_name + ': countertop sai em plano separado, o envio vai parar'); continue; }
      if (!size) { avisos.push(g.color_name + ': cor sem chapa padrão, o envio vai parar'); continue; }
      const ps = LOTES.expandForNesting(g.rows), cabem = ps.filter(function (p) { return NESTING.pieceFitsSheet(p, size.width_mm, size.height_mm, par); });
      if (cabem.length < ps.length) avisos.push(g.color_name + ': ' + (ps.length - cabem.length) + ' peça(s) maior(es) que a chapa, o envio vai parar');
      if (!cabem.length) continue;
      const ret = par.use_offcuts ? (await LOTES.availableOffcutsFor(g.color_id, g.espessura_mm, par.offcut_priority)).map(function (o) { return { id: o.id, code: o.code, w: Number(o.width_mm), h: Number(o.height_mm), location: o.location }; }) : [];
      const res = await LOTES_UI.nestRun({ pieces: cabem, offcutBins: ret, newSheet: { sheet_size_id: size.id, name: size.name, w: Number(size.width_mm), h: Number(size.height_mm) }, params: par });
      if (res.summary.pieces_unplaced) avisos.push(g.color_name + ': ' + res.summary.pieces_unplaced + ' peça(s) sem lugar no plano, o envio vai parar');
      linhas.push({ color_id: g.color_id, size_id: size.id, nome: g.color_name, novas: res.summary.sheets_new,
        ret: res.sheets.filter(function (x) { return x.source === 'retalho'; }).map(function (x) { return x.offcut; }) });
    }
    // a mesma cor pode vir em mais de um grupo (espessura): soma pra comparar com o estoque
    const usa = {}; linhas.forEach(function (l) { const k = l.color_id + '|' + l.size_id; usa[k] = (usa[k] || 0) + l.novas; });
    linhas.forEach(function (l) {
      const e = (est.data || []).find(function (x) { return x.color_id === l.color_id && x.sheet_size_id === l.size_id; });
      l.tem = e ? Number(e.quantity) || 0 : 0; l.falta = Math.max(0, usa[l.color_id + '|' + l.size_id] - Math.max(0, l.tem));
    });
    PROG._conf = { id: b.id, sig: sig, t: Date.now(), linhas: linhas, avisos: avisos };
  } catch (e) { console.error('[programacao] conferir', e); alert('Não consegui conferir: ' + ((e && e.message) || e)); }
  finally { trava.fim(); PROG._ocup = false; if (PROG.naTela()) PROG.desenha(); }
};
PROG.confHtml = function (b) {
  const c = PROG.confDe(b); if (!c) return '';
  const E = UI.esc, falta = c.linhas.filter(function (l) { return l.falta > 0; }), prev = (b.forecast && b.forecast.chapas) || [];
  return '<div class="pm-conf"><div class="t">' + (falta.length ? UI.pill('mesmo com os retalhos, falta chapa', 'erp-pill-danger') : UI.pill('com os retalhos, tem chapa para tudo', 'erp-pill-ok')) +
      '<span class="erp-muted erp-xs">conferido às ' + new Date(c.t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + ', nada foi salvo</span></div>' +
    '<table><thead><tr><th>Cor</th><th>Previsão</th><th>Com retalhos</th><th>Estoque</th><th></th></tr></thead><tbody>' + c.linhas.map(function (l) {
      const p = prev.find(function (x) { return x.color_id === l.color_id && x.size_id === l.size_id; });
      return '<tr><td>' + LOTES_UI.corQuadro(PROG.S.cor[l.color_id], 22) + ' ' + E(l.nome) + '</td><td>' + (p ? p.q : '—') + '</td><td><b>' + l.novas + '</b></td><td>' + PROG.n(l.tem) + '</td><td>' +
        (l.falta > 0 ? '<b class="f">' + (l.falta > 1 ? 'faltam ' : 'falta ') + PROG.n(l.falta) + '</b>' : '<span class="ok">ok</span>') + '</td></tr>' +
        (l.ret.length ? '<tr class="r"><td colspan="5"><details><summary>' + l.ret.length + ' retalho(s) usado(s)</summary>' + l.ret.map(function (o) { return E(o.code) + ' ' + Math.round(o.w) + ' × ' + Math.round(o.h) + (o.location ? ' (' + E(o.location) + ')' : ''); }).join(', ') + '</details></td></tr>' : '');
    }).join('') + '</tbody></table>' + (c.avisos.length ? '<div class="f erp-xs">' + c.avisos.map(E).join('<br>') + '</div>' : '') + '</div>';
};

/* ENVIAR: prepara duplados → otimiza com retalhos → salva (baixa) → refilos →
   manda pra seccionadora. Falta de chapa só avisa (Matt: "dando um OK libera
   mesmo com falta, pra não parar a fábrica"); a falta fica negativa no estoque
   e continua nas compras. Qualquer peça que não dê pra planejar PARA antes de
   salvar. */
PROG.enviar = async function (batchId) {
  if (PROG._ocup) return;
  const S = PROG.S, b = S.fila[0];
  if (!b || b.id !== batchId) return;
  if (!b.forecast || b.forecast_sig !== PROG.sig(b)) { alert('A previsão deste lote ainda está sendo calculada. Espere terminar.'); return; }
  const conf = PROG.confDe(b);   // conferiu agora há pouco: vale o número com os retalhos
  const sem = (conf ? conf.linhas.map(function (l) { return { color_id: l.color_id, size_id: l.size_id, nome: l.nome, q: l.novas }; }) : b.forecast.chapas || []).map(function (c) { const l = S.chapa.find(function (x) { return x.color_id === c.color_id && x.sheet_size_id === c.size_id; }), t = l ? Number(l.quantity) || 0 : 0; return t < c.q ? '• ' + c.nome + ': precisa de ' + c.q + ', tem ' + t : null; }).filter(Boolean);
  if (!confirm('Enviar o ' + b.code + ' ' + (b.name || '') + ' para a máquina?\n\n' + (sem.length ? 'ATENÇÃO, FALTA CHAPA:\n' + sem.join('\n') + '\n\nDando OK o lote é liberado mesmo assim. O que falta continua na lista de compras.\n\n' : 'Tem chapa para o lote todo.\n\n') +
      'O sistema gera o plano definitivo (usando os retalhos), dá baixa no estoque, manda o corte para a seccionadora, os .ban para a furadeira e as folhas de separação para a impressora.')) return;
  PROG._ocup = true;
  let trava = UI.trava('Enviando ' + b.code + ' para a máquina', [{ k: 'ler', label: 'Lendo o lote e os duplados', peso: 1, seg: 6 }, { k: 'nest', label: 'Plano de corte definitivo', peso: 5, seg: 120 }, { k: 'salva', label: 'Salvando e dando baixa', peso: 2, seg: 25 }]);
  let salvo = false;
  try {
    trava.etapa('ler');
    const d = await LOTES_UI.planNewLoad({ id: batchId });
    if (d.dup && d.dup.erro) throw new Error('Duplados: ' + d.dup.erro);
    const gs = d.groups.filter(function (g) { return !g.duplado39 && !g._planoTodo; }), ruins = [];
    gs.forEach(function (g) {
      if (!g.color_id) ruins.push(g.qty + ' peça(s) sem cor');
      else if (g.barra) ruins.push(g.color_name + ': countertop sai em plano separado (Gerar plano)');
      else if (!d.sizes.some(function (s) { return g.color && s.id === g.color.default_sheet_size_id; })) ruins.push(g.color_name + ': cor sem chapa padrão');
    });
    if (ruins.length) throw new Error('Resolva antes no lote:\n' + ruins.join('\n'));
    const par = PROG.paramsEnvio(d.paramList), out = [];
    trava.etapa('nest');
    for (let i = 0; i < gs.length; i++) {
      const g = gs[i], size = d.sizes.find(function (s) { return s.id === g.color.default_sheet_size_id; });
      trava.msg('Cálculo demorado: ' + g.color_name + ' (' + (i + 1) + ' de ' + gs.length + ')…'); trava.parcial(i / gs.length);
      const ps = LOTES.expandForNesting(g.rows), gr = ps.filter(function (p) { return !NESTING.pieceFitsSheet(p, size.width_mm, size.height_mm, par); });
      if (gr.length) throw new Error(g.color_name + ': ' + gr.length + ' peça(s) maior(es) que a chapa (' + gr[0].label + ').');
      const ret = par.use_offcuts ? (await LOTES.availableOffcutsFor(g.color_id, g.espessura_mm, par.offcut_priority)).map(function (o) { return { id: o.id, code: o.code, w: Number(o.width_mm), h: Number(o.height_mm), location: o.location }; }) : [];
      const r = await LOTES_UI.nestRun({ pieces: ps, offcutBins: ret, newSheet: { sheet_size_id: size.id, name: size.name, w: Number(size.width_mm), h: Number(size.height_mm) }, params: par });
      if (r.summary.pieces_unplaced) throw new Error(g.color_name + ': ' + r.summary.pieces_unplaced + ' peça(s) sem lugar no plano.');
      out.push({ group: g, result: r, sheetSize: size });
    }
    trava.etapa('salva');
    if (out.length) { await LOTES.savePlan({ batchId: b.id, batchCode: d.batch.code, groups: out, params: par }); salvo = true; }
    else PROG.ck(await PROG.erp().rpc('batch_consume', { p_batch: b.id }));
    const erp = PROG.erp(), lote = await LOTES.batch(b.id);
    const planos = lote._plans.filter(function (p) { return p.status === 'salvo'; }).sort(function (x, y) { return x.version - y.version; });
    const jobs = async function () { const j = PROG.ck(await erp.from('machine_jobs').select('plan_id').in('plan_id', planos.map(function (p) { return p.id; })).in('status', ['enviado', 'na_maquina'])); return new Set((j.data || []).map(function (x) { return x.plan_id; })); };
    trava.fim(); trava = null;
    if (!planos.length) throw new Error('Este lote não tem plano para enviar.');
    let ja = await jobs();
    for (const p of planos) if (!ja.has(p.id)) await MAQ_ENVIO.enviar(p.id, null, { semFuracao: true });
    ja = await jobs();
    if (planos.every(function (p) { return ja.has(p.id); })) {
      await PROG.muda(b.id, { queue_sent_at: new Date().toISOString() });
      await MAQ_ENVIO.enviarFuracaoUI(b.id, null, true);   // 23/12: os .ban vão junto, uma vez só pelo lote todo
      if (typeof FOLHAS !== 'undefined') {   // 23/12: folhas de separação na fila da impressora
        const tf = UI.trava('Folhas do ' + b.code + ' para a impressora', [{ k: 'f', label: 'Montando as folhas', peso: 1, seg: 20 }]);
        try { tf.etapa('f'); await FOLHAS.doEnvio(b.id, function (t) { tf.msg(t); }); } finally { tf.fim(); }
      }
    }
    else alert('O plano do ' + b.code + ' foi salvo, mas não chegou à fila da máquina. O lote continua no topo: clique em Enviar de novo.');
  } catch (e) {
    console.error('[programacao] enviar', e);
    if (trava) trava.fim();
    alert((salvo ? 'O plano foi salvo, mas o envio parou: ' : 'Não enviei nada: ') + ((e && e.message) || e));
  } finally { PROG._ocup = false; }
  try { await PROG.recarrega(); } catch (e) { alert(e.message || e); }
};

document.addEventListener('change', function (e) {
  if (!PROG.naTela()) return;
  if (e.target.id === 'prog-so') { try { localStorage.setItem('erp_prog_so', e.target.checked ? '1' : '0'); } catch (x) { /* ok */ } PROG.desenha(); }
  if (e.target.id === 'prog-add' && e.target.value) {
    const id = e.target.value;
    PROG.faz(async function () { await PROG.muda(id, { queue_out: false, queue_pos: PROG.S.fila.reduce(function (m, b) { return Math.max(m, Number(b.queue_pos) || 0); }, 0) + 1 }); });
  }
});
document.addEventListener('click', function (e) {
  const b = e.target.closest && e.target.closest('#prog-corpo button'); if (!b || !PROG.naTela()) return;
  const d = b.dataset, S = PROG.S;
  if (d.mv) {
    const i = S.fila.findIndex(function (x) { return x.id === d.mv; }), j = i + Number(d.d);
    if (i < 0 || j < 0 || j >= S.fila.length || PROG._ocup) return;
    S.fila.splice(j, 0, S.fila.splice(i, 1)[0]); PROG.desenha(); PROG.faz(PROG.gravaOrdem);
  } else if (d.falta) { PROG._faltaAb = PROG._faltaAb || {}; PROG._faltaAb[d.falta] = !PROG._faltaAb[d.falta]; PROG.desenha(); }
  else if (d.confere) PROG.conferir(d.confere);
  else if (d.envia) PROG.enviar(d.envia);
  else if (d.tira) { if (confirm('Tirar este lote da fila? Ele continua em Lotes e pode voltar depois.')) PROG.faz(function () { return PROG.muda(d.tira, { queue_out: true }); }); }
  else if (d.volta) PROG.faz(function () { return PROG.muda(d.volta, { queue_sent_at: null, queue_out: false, queue_pos: 0 }); });
  else if (d.xml) PROG.anexaXml(d.xml);
  else if (d.conta) { const i = PROG._c.item[d.conta], q = PROG.pedeNum('Quanto tem hoje no estoque?\n' + i.nome + ' (' + i.un + ')', Math.max(0, i.estoque)); if (q != null) PROG.faz(async function () { PROG.ck(await PROG.erp().rpc('item_count', { p_key: i.k, p_name: i.nome, p_cat: i.cat, p_unit: i.un, p_qty: q })); }); }
  else if (d.ped) {
    const i = PROG._c.item[d.ped], sug = PROG.sugestao(i), un = i.rolo ? 'rolos de ' + PROG.n(i.rolo) + ' m' : i.un;
    const q = PROG.pedeNum('Quantidade pedida ao fornecedor\n' + i.nome + ' (' + un + ')', sug);
    if (q > 0) PROG.faz(function () { return PROG.compra({ item_key: i.compra || i.k, cat: i.cat, name: i.nome, unit: i.un, quantity: i.rolo ? Math.round(q * i.rolo * 100) / 100 : q, roll_m: i.rolo || null }); });
  } else if (d.pesp) {
    const x = PROG._c.esp[Number(d.pesp)], q = PROG.pedeNum('Quantidade pedida ao fornecedor\n' + x.nome + ' — lote ' + x.b.code, x.comprar);
    if (q > 0) PROG.faz(function () { return PROG.compra({ item_key: x.k, cat: x.cat, name: x.nome, unit: x.un, quantity: q, batch_id: x.b.id }); });
  } else if (d.che) PROG.faz(function () { return PROG.chegou(d.che); });
  else if (d.canc) { if (confirm('Cancelar este pedido de compra? O item volta para a lista de comprar.')) PROG.faz(async function () { PROG.ck(await PROG.erp().from('purchase_orders').update({ status: 'cancelado' }).eq('id', d.canc).eq('status', 'pedido')); }); }
});

/* arrastar o bloco (mouse e toque) */
document.addEventListener('pointerdown', function (e) {
  const el = e.target.closest && e.target.closest('#prog-fila .pm-lot');
  if (!el || e.button || PROG._ocup || e.target.closest('button, summary, .pm-conf')) return;
  PROG._g = { el: el, y: e.clientY, on: false };
});
document.addEventListener('pointermove', function (e) {
  const g = PROG._g; if (!g) return;
  if (!g.on) { if (Math.abs(e.clientY - g.y) < 6) return; g.on = true; g.el.classList.add('drag'); }
  const el = g.el, dy = e.clientY - g.y, nx = el.nextElementSibling, pv = el.previousElementSibling, a = el.offsetTop;
  if (nx && dy > nx.offsetHeight / 2 + 5) { nx.after(el); g.y += el.offsetTop - a; }
  else if (pv && -dy > pv.offsetHeight / 2 + 5) { pv.before(el); g.y += el.offsetTop - a; }
  el.style.transform = 'translateY(' + (e.clientY - g.y) + 'px)';
  if (e.clientY > innerHeight - 60) scrollBy(0, 8); else if (e.clientY < 60) scrollBy(0, -8);
});
PROG.solta = function (e) {
  const g = PROG._g; PROG._g = null;
  if (!g || !g.on) return;
  PROG._arrastou = Date.now();
  const f = document.getElementById('prog-fila'); if (!f) return;
  if (e.type !== 'pointercancel') {
    const o = Array.prototype.map.call(f.children, function (x) { return x.dataset.id; });
    PROG.S.fila.sort(function (a, b) { return o.indexOf(a.id) - o.indexOf(b.id); });
    PROG.faz(PROG.gravaOrdem);
  }
  PROG.desenha();
};
document.addEventListener('pointerup', PROG.solta);
document.addEventListener('pointercancel', PROG.solta);
document.addEventListener('click', function (e) { if (Date.now() - (PROG._arrastou || 0) < 250 && e.target.closest && e.target.closest('#prog-fila a')) e.preventDefault(); }, true);
document.addEventListener('dragstart', function (e) { if (e.target.closest && e.target.closest('#prog-fila')) e.preventDefault(); });

/* a máquina corta → a tela anda sozinha */
setInterval(async function () {
  if (!PROG.naTela() || document.hidden || PROG._g || PROG._ocup || PROG._calc || PROG._lendo) return;
  PROG._lendo = true;
  try {
    const S = await PROG.load(), a = PROG.assinatura(S);
    if (a !== PROG._assin && PROG.naTela() && !PROG._g && !PROG._ocup) {
      PROG.S.lotes.forEach(function (v) { if (v._erroPrev) { const x = S.lotes.find(function (y) { return y.id === v.id; }); if (x && PROG.sig(x) === PROG.sig(v)) x._erroPrev = v._erroPrev; } });
      PROG.S = S; PROG._assin = a; PROG.desenha(); PROG.calcula();
    }
  } catch (e) { /* tenta na próxima */ } finally { PROG._lendo = false; }
}, 15000);

/* ---- GANCHOS: fechar lote calcula a previsão; plano salvo/apagado mexe nos insumos ---- */
(function () {
  const criar = LOTES.createBatch, salvar = LOTES.savePlan, apagar = LOTES.deletePlan;
  LOTES.createBatch = async function (o) {
    const b = await criar.apply(this, arguments);
    if (b && o && (o.orderIds || []).length) PROG.prever(b.id).catch(function (e) { console.warn('[programacao] previsão', e); });
    return b;
  };
  LOTES.savePlan = async function (o) {
    const r = await salvar.apply(this, arguments);
    try { PROG.ck(await PROG.erp().rpc('batch_consume', { p_batch: o.batchId })); }
    catch (e) { console.warn('[programacao] baixa dos insumos', e); if (r && r.estoqueAvisos && !/batch_consume/.test(e.message || '')) r.estoqueAvisos.push('Ferragens e acessórios não tiveram baixa: ' + (e.message || e)); }
    return r;
  };
  LOTES.deletePlan = async function (planId) {
    let bid = null;
    try { const p = await PROG.erp().from('cut_plans').select('batch_id, kind').eq('id', planId).maybeSingle(); if (p.data && p.data.kind !== 'duplado') bid = p.data.batch_id; } catch (e) { /* ok */ }
    const r = await apagar.apply(this, arguments);
    if (bid) {
      try {
        const o = PROG.ck(await PROG.erp().from('cut_plans').select('id').eq('batch_id', bid).gt('version', 0).limit(1));
        if (!o.data.length) PROG.ck(await PROG.erp().rpc('batch_unconsume', { p_batch: bid }));
        else await PROG.erp().from('batches').update({ queue_sent_at: null }).eq('id', bid);
      } catch (e) { console.warn('[programacao] estorno', e); }
    }
    return r;
  };
})();
