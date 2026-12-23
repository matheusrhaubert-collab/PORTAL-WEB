/* ============================================================
   PAINEL 1 1/2" (39 mm) DUPLADO — ERP (04/12/2026, migration 385)
   ============================================================
   Matt: "criamos 2 peças flatbord de 3/4 sem laminação, 20 mm maiores na
   largura e no comprimento. Saem no plano de corte normal com uma etiqueta
   diferente (lote, número ID e DUPLADO bem grande, sem código de barras).
   Vão pra uma mesa pra serem coladas, depois voltam pra máquina e são
   refiladas tirando 10 mm de cada lado — um plano de corte pra cada peça,
   número do plano = número da etiqueta colada. A peça duplada é a 'chapa' e
   o corte tira 1 peça, com a etiqueta final do pedido. Antes de cortar as
   flatbords, buscar no estoque de duplados refugados; se não tiver, aí manda
   cortar as duas."

   Fluxo no lote:
     1) a peça do pedido entra como FINAL (batch_pieces.duplado_role 'final',
        espessura 2× a da cor — data-lotes explodeOrders). Fica FORA do
        nesting da cor (screens-lotes planNew).
     2) "Preparar duplados" (este arquivo): para cada UNIDADE final,
          - estoque (erp.duplados status 'estoque') com >= final + 20 mm nos
            dois sentidos, da mesma cor → reserva (o menor que serve);
          - senão → duplado novo D0001 + linha de 2 flatbords (source manual,
            duplado_role 'blank', +20 mm, sem fita, espessura da cor), que
            entram no plano normal da cor com a etiqueta DUPLADO.
     3) "Gerar planos do refilo": 1 plano por COR (cut_plans.kind 'duplado',
        versão negativa pra nunca ser "o plano do lote"; até 23/12 era 1 por
        duplado). Cada chapa = um bloco colado, refilo 10 mm, 1 peça = a final,
        com código PC- e etiqueta normal do pedido.
     4) Plano do refilo marcado como cortado → duplado 'refilado'.
   Estoque de refugo: Materiais › aba Duplados (#/materiais?tab=duplados).
*/
const DUPLADOS = {};
DUPLADOS.SOBRA_MM = 20;     // a mais em cada sentido (10 por lado)
DUPLADOS.REFILO_MM = 10;    // tirado de cada lado no refilo
DUPLADOS.erp = function () { return LOTES.erp(); };
DUPLADOS.uid = function () { return DATA.user ? DATA.user.id : null; };
DUPLADOS.mm = function (v) { return LOTES_UI.mm(v); };
DUPLADOS.STATUS = {
  producao: { label: 'em produção', pill: 'erp-pill-warn' },
  refilado: { label: 'refilado', pill: 'erp-pill-ok' },
  estoque: { label: 'no estoque', pill: 'erp-pill-neutral' },
  descartado: { label: 'descartado', pill: 'erp-pill-danger' }
};

DUPLADOS.doLote = async function (batchId) {
  const r = await DUPLADOS.erp().from('duplados').select('*').eq('batch_id', batchId).order('code');
  if (r.error) throw r.error;
  const lista = r.data || [];
  /* a máquina marca o plano como cortado direto no banco (422): o bloco acompanha */
  const pend = lista.filter(function (d) { return d.status === 'producao' && d.plan_id; });
  if (pend.length) {
    const pl = await DUPLADOS.erp().from('cut_plans').select('id').in('id', pend.map(function (d) { return d.plan_id; })).eq('status', 'cortado');
    const feitos = new Set((pl.data || []).map(function (x) { return x.id; }));
    for (const d of pend) {
      if (!feitos.has(d.plan_id)) continue;
      const u = await DUPLADOS.erp().from('duplados').update({ status: 'refilado', updated_at: new Date().toISOString() }).eq('id', d.id);
      if (!u.error) d.status = 'refilado';
    }
  }
  /* número da chapa do bloco dentro do plano do refilo da cor (= painel na máquina) */
  const ids = Array.from(new Set(lista.map(function (d) { return d.plan_id; }).filter(Boolean)));
  if (ids.length) {
    const cs = await DUPLADOS.erp().from('cut_plan_sheets').select('plan_id, index_no, sheet_size_name').in('plan_id', ids);
    const porPlano = {};
    (cs.data || []).slice().sort(function (a, b) { return a.index_no - b.index_no; }).forEach(function (c) { (porPlano[c.plan_id] = porPlano[c.plan_id] || []).push(c.sheet_size_name); });
    lista.forEach(function (d) { const l = porPlano[d.plan_id] || []; d._chapa = l.indexOf('Duplado ' + d.code) + 1; d._chapas = l.length; });
  }
  return lista;
};
DUPLADOS.estoque = async function () {
  const r = await DUPLADOS.erp().from('duplados').select('*').eq('status', 'estoque').order('created_at');
  if (r.error) throw r.error;
  return r.data || [];
};

/* Serve pra uma peça final c × l? Precisa de c+20 × l+20. Material com veio:
   só no mesmo sentido (comprimento = sentido do veio); sem veio pode girar.
   Devolve { rot } ou null. */
DUPLADOS.cabe = function (st, c, l, hasGrain) {
  const C = Number(st.comprimento_mm) || 0, L = Number(st.largura_mm) || 0, S = DUPLADOS.SOBRA_MM;
  if (C >= c + S - 0.01 && L >= l + S - 0.01) return { rot: false };
  if (!hasGrain && C >= l + S - 0.01 && L >= c + S - 0.01) return { rot: true };
  return null;
};

DUPLADOS.escolheEstoque = function (estoque, row) {
  const c = Number(row.comprimento_mm), l = Number(row.largura_mm);
  return estoque.filter(function (st) {
    return st.color_id === row.color_id && DUPLADOS.cabe(st, c, l, !!row.has_grain);
  }).sort(function (a, b) {
    return (a.comprimento_mm * a.largura_mm) - (b.comprimento_mm * b.largura_mm);
  })[0] || null;
};

/* Linhas do lote que já estão num plano de corte da cor (não conta o refilo). */
DUPLADOS.jaNoPlano = async function (batch) {
  const out = new Set();
  for (const pl of (batch._plans || []).filter(function (p) { return p.status !== 'cancelado'; })) {
    for (let de = 0; ; de += 1000) {
      const r = await DUPLADOS.erp().from('cut_plan_pieces').select('batch_piece_id').eq('plan_id', pl.id).order('id').range(de, de + 999);
      if (r.error) throw r.error;
      (r.data || []).forEach(function (x) { if (x.batch_piece_id) out.add(x.batch_piece_id); });
      if ((r.data || []).length < 1000) break;
    }
  }
  return out;
};

/* PROMOB (21/12): ele manda só as 2 flatbords, já com +20 mm ("Enc. para
   duplagem"), e NUNCA a peça final. Aqui o par vira a peça FINAL (−20 mm,
   espessura dobrada, 4 lados) e daí segue igual ao painel 1 1/2" do portal.
   Par = mesmo pedido, módulo, nome, cor e medida. Linha que já está num plano
   não mexe; quantidade ímpar fica como está e avisa. */
DUPLADOS.converterPromob = async function (batch, noPlano) {
  const erp = DUPLADOS.erp(), S = DUPLADOS.SOBRA_MM;
  const out = { finais: 0, avisos: [] };
  const grupos = {};
  (batch._pieces || []).forEach(function (p) {
    if (!LOTES.ehDuplada(p) || !p.color_id || noPlano.has(p.id)) return;
    const k = [p.order_id, p.module_name, p.reference, p.color_id, p.espessura_mm, p.comprimento_mm, p.largura_mm].join('|');
    (grupos[k] = grupos[k] || []).push(p);
  });
  for (const k of Object.keys(grupos)) {
    const g = grupos[k], p = g[0];
    const q = g.reduce(function (n, x) { return n + (Number(x.quantity) || 0); }, 0);
    const c = Number(p.comprimento_mm) - S, l = Number(p.largura_mm) - S;
    if (q < 2 || q % 2 || !(c > 0) || !(l > 0)) {
      out.avisos.push((p.reference || 'Peça duplada') + ' ' + DUPLADOS.mm(p.comprimento_mm) + ' × ' + DUPLADOS.mm(p.largura_mm) + ': ' + q + ' flatbord(s), não fecha em pares — ficou como peça comum.');
      continue;
    }
    const patch = {
      duplado_role: 'final', quantity: q / 2, comprimento_mm: c, largura_mm: l,
      espessura_mm: 2 * Number(p.espessura_mm), edge_banding: 4, edge_band_m: 0,
      description: 'Painel 1 1/2" duplado · ' + String(p.description || '').replace(/^\s*Enc\. para duplagem\s*·?\s*/i, '')
    };
    const up = await erp.from('batch_pieces').update(patch).eq('id', p.id).select('id');
    if (up.error) throw up.error;
    if (!(up.data || []).length) throw new Error('Não consegui gravar a peça final do duplado.');
    for (const x of g.slice(1)) {
      const d = await erp.from('batch_pieces').delete().eq('id', x.id);
      if (d.error) throw d.error;
    }
    const fora = new Set(g.slice(1).map(function (x) { return x.id; }));
    Object.assign(p, patch);
    batch._pieces = batch._pieces.filter(function (x) { return !fora.has(x.id); });
    out.finais += q / 2;
  }
  return out;
};

/* Preparar: reserva estoque / cria duplados novos e as flatbords. Idempotente:
   unidade que já tem duplado não mexe. Duplado órfão (a peça final sumiu num
   "Recarregar peças") e ainda sem plano do refilo: o do estoque volta pro
   estoque; o novo é apagado junto com as flatbords dele. */
DUPLADOS._emCurso = {};
DUPLADOS.preparar = function (batch) {
  /* duas telas pedindo juntas (clique + redesenho) = um preparo só */
  if (!DUPLADOS._emCurso[batch.id]) {
    DUPLADOS._emCurso[batch.id] = DUPLADOS._preparar(batch).finally(function () { delete DUPLADOS._emCurso[batch.id]; });
  }
  return DUPLADOS._emCurso[batch.id];
};
DUPLADOS.temTrabalho = function (batch) {
  return (batch._pieces || []).some(function (p) { return p.duplado_role || LOTES.ehDuplada(p); });
};
DUPLADOS._preparar = async function (batch) {
  const erp = DUPLADOS.erp();
  const noPlano = await DUPLADOS.jaNoPlano(batch);
  const conv = await DUPLADOS.converterPromob(batch, noPlano);
  const finais = (batch._pieces || []).filter(function (p) { return p.duplado_role === 'final'; });
  const out = { estoque: 0, novos: 0, ja: 0, devolvidos: 0, apagados: 0, promob: conv.finais, avisos: conv.avisos };
  const existentes = await DUPLADOS.doLote(batch.id);
  for (const d of existentes) {
    if (d.final_piece_id || d.status !== 'producao') continue;
    if (d.blank_piece_id && noPlano.has(d.blank_piece_id)) continue;   // flatbords já no plano da cor
    if (d.plan_id) {   // refilo de peça que não existe mais: só apaga se não foi cortado
      if (!(await DUPLADOS.tiraDoRefilo(d))) continue;
    }
    if (d.origem === 'estoque') {
      const u = await erp.from('duplados').update({ status: 'estoque', batch_id: null, unidade: null, plan_id: null, updated_at: new Date().toISOString() }).eq('id', d.id);
      if (u.error) throw u.error;
      out.devolvidos++;
    } else {
      if (d.blank_piece_id) { const x = await erp.from('batch_pieces').delete().eq('id', d.blank_piece_id); if (x.error) throw x.error; }
      const x2 = await erp.from('duplados').delete().eq('id', d.id); if (x2.error) throw x2.error;
      out.apagados++;
    }
  }
  const ativos = existentes.filter(function (d) { return d.final_piece_id && d.status !== 'descartado'; });
  const estoque = await DUPLADOS.estoque();
  let ordem = 9000;
  for (const row of finais) {
    const qtd = Math.max(1, Number(row.quantity) || 1);
    for (let u = 1; u <= qtd; u++) {
      if (ativos.some(function (d) { return d.final_piece_id === row.id && Number(d.unidade) === u; })) { out.ja++; continue; }
      const st = DUPLADOS.escolheEstoque(estoque, row);
      if (st) {
        const r = await erp.from('duplados').update({
          status: 'producao', origem: 'estoque', blank_piece_id: null, batch_id: batch.id, final_piece_id: row.id, unidade: u, updated_at: new Date().toISOString(),
          notes: (st.notes ? st.notes + ' · ' : '') + 'usado no lote ' + (batch.code || '')
        }).eq('id', st.id).eq('status', 'estoque').select('id');
        if (r.error) throw r.error;
        estoque.splice(estoque.indexOf(st), 1);
        if ((r.data || []).length) { out.estoque++; continue; }
      }
      const espChapa = Math.round((Number(row.espessura_mm) / 2) * 10) / 10 || LOTES.ESPESSURA_PADRAO_MM;
      const C = LOTES.mmCorte(Number(row.comprimento_mm) + DUPLADOS.SOBRA_MM);
      const L = LOTES.mmCorte(Number(row.largura_mm) + DUPLADOS.SOBRA_MM);
      const ins = await erp.from('duplados').insert({
        color_id: row.color_id, color_name: row.color_name, espessura_mm: Number(row.espessura_mm) || 39,
        comprimento_mm: C, largura_mm: L, has_grain: !!row.has_grain,
        status: 'producao', origem: 'novo', batch_id: batch.id, final_piece_id: row.id, unidade: u,
        created_by: DUPLADOS.uid()
      }).select().maybeSingle();
      if (ins.error) throw ins.error;
      const dup = ins.data;
      const bp = await erp.from('batch_pieces').insert({
        batch_id: batch.id, source: 'manual', order_id: null,
        client_name: row.client_name || null, module_name: row.module_name || null,
        module_number: row.module_number || null, po_name: row.po_name || null,
        reference: 'DUPLADO ' + dup.code,
        description: 'Flatbord 3/4 sem fita, 2 iguais pra colar · peça final ' + DUPLADOS.mm(row.comprimento_mm) + ' × ' + DUPLADOS.mm(row.largura_mm) + ' × ' + LOTES_UI.esp(row.espessura_mm) + ' (' + (row.reference || '') + ')',
        comprimento_mm: C, largura_mm: L, espessura_mm: espChapa, quantity: 2,
        color_id: row.color_id, color_name: row.color_name,
        edge_banding: 0, edge_band_m: 0, has_grain: !!row.has_grain,
        duplado_role: 'blank', duplado_id: dup.id, duplado_code: dup.code,
        sort_order: ordem++
      }).select('id').maybeSingle();
      if (bp.error) throw bp.error;
      const up = await erp.from('duplados').update({ blank_piece_id: bp.data.id }).eq('id', dup.id);
      if (up.error) throw up.error;
      out.novos++;
    }
  }
  return out;
};

/* Parâmetros do plano do refilo: o perfil padrão (kerf), refilo 10 mm nos 4
   lados, sem retalho (o que sobra do bloco é descarte). */
DUPLADOS.paramsRefilo = async function () {
  let base = LOTES.PARAM_DEFAULTS;
  try {
    const ps = await LOTES.params();
    base = (ps || []).find(function (p) { return p.is_default; }) || (ps || [])[0] || base;
  } catch (e) { /* perfil padrão de fábrica */ }
  const R = DUPLADOS.REFILO_MM;
  return Object.assign({}, base, {
    id: undefined, name: 'Refilo do duplado',
    trim_left_mm: R, trim_right_mm: R, trim_top_mm: R, trim_bottom_mm: R, trim_retalho_mm: R,
    min_offcut_width_mm: 99999, min_offcut_height_mm: 99999, use_offcuts: false
  });
};

/* Desenho do refilo no formato das chapas (NESTING.sheetSVG / SIMCORTE), antes
   de existir plano: mesma conta do gerarRefilo (peça em 10/10 dentro do bloco). */
DUPLADOS.chapaRefilo = function (dup, row) {
  const c = Number(row.comprimento_mm), l = Number(row.largura_mm);
  const enc = DUPLADOS.cabe(dup, c, l, !!row.has_grain);
  if (!enc) return null;
  const R = DUPLADOS.REFILO_MM, W = Number(dup.comprimento_mm), H = Number(dup.largura_mm);
  return { source: 'duplado', width: W, height: H, offcuts: [], usedPct: (c * l) / (W * H),
    placed: [{ x: R, y: R, w: enc.rot ? l : c, h: enc.rot ? c : l, rotated: !!enc.rot, piece: { label: row.reference || '', grain: !!row.has_grain } }] };
};

/* PLANO DO REFILO = um por COR (23/12, Matt: "hoje gera uma pasta pra cada
   duplado, quero colocar todos duplados da cor na mesma pasta"). Cada bloco é
   uma chapa do plano, 1 peça cada; a etiqueta final sai no refilo dele. Blocos
   com a mesma medida são iguais: tanto faz qual entra na serra primeiro.
   Se já existe plano dessa cor que ainda não foi pra máquina, entra nele.
   Versão negativa = nunca é "o plano do lote". */
DUPLADOS.gerarRefiloCor = async function (itens, batch, params) {
  const erp = DUPLADOS.erp(), R = DUPLADOS.REFILO_MM, r0 = itens[0].row;
  const ck = function (r) { if (r.error) throw r.error; return r.data; };
  const planos = ck(await erp.from('cut_plans').select('*').eq('batch_id', batch.id).eq('kind', 'duplado')) || [];
  let plan = null, base = 0, chapas = [];
  for (const p of planos.filter(function (x) { return x.status === 'salvo' && !x.duplado_id; })) {
    const cs = ck(await erp.from('cut_plan_sheets').select('*').eq('plan_id', p.id)) || [];
    if (!cs.length || cs[0].color_id !== r0.color_id || Number(cs[0].espessura_mm) !== Number(r0.espessura_mm)) continue;
    const js = ck(await erp.from('machine_jobs').select('id, status').eq('plan_id', p.id).in('status', ['montando', 'enviado', 'na_maquina'])) || [];
    if (js.length) continue;
    plan = p; chapas = cs; base = cs.reduce(function (m, c) { return Math.max(m, Number(c.index_no) || 0); }, 0);
    break;
  }
  const novo = !plan;
  if (novo) {
    const ver = planos.reduce(function (m, p) { return Math.min(m, Number(p.version) || 0); }, 0) - 1;
    plan = ck(await erp.from('cut_plans').insert({
      batch_id: batch.id, version: ver, code: (batch.code || '') + '-DUP' + (-ver), kind: 'duplado', duplado_id: null,
      params_id: null, params_snapshot: params,
      total_pieces: 0, total_sheets: 0, total_offcuts_used: 0, total_edge_m: 0, used_area_mm2: 0, waste_pct: 0,
      notes: 'Refilo dos painéis 1 1/2" duplados · ' + (r0.color_name || ''), created_by: DUPLADOS.uid()
    }).select().maybeSingle());
  }
  let area = 0, perim = 0, areaChapas = chapas.reduce(function (n, c) { return n + Number(c.width_mm) * Number(c.height_mm); }, 0);
  try {
    for (let i = 0; i < itens.length; i++) {
      const dup = itens[i].d, row = itens[i].row, rot = itens[i].rot;
      const c = Number(row.comprimento_mm), l = Number(row.largura_mm), W = Number(dup.comprimento_mm), H = Number(dup.largura_mm);
      const pm = 2 * (c + l) / 1000;
      const sh = ck(await erp.from('cut_plan_sheets').insert({
        plan_id: plan.id, index_no: base + i + 1, source: 'duplado', offcut_id: null, sheet_size_id: null,
        sheet_size_name: 'Duplado ' + dup.code,
        color_id: row.color_id, color_name: row.color_name, espessura_mm: row.espessura_mm,
        width_mm: W, height_mm: H,
        used_pct: Math.round((c * l) / (W * H) * 10000) / 100, offcuts_json: []
      }).select().maybeSingle());
      ck(await erp.from('cut_plan_pieces').insert({
        plan_id: plan.id, sheet_id: sh.id, batch_piece_id: row.id,
        x_mm: R, y_mm: R, w_mm: rot ? l : c, h_mm: rot ? c : l, rotated: rot,
        label: row.reference || row.module_name || '—',
        client_name: row.client_name || null, module_name: row.module_name || null,
        reference: row.reference || null, color_name: row.color_name,
        espessura_mm: row.espessura_mm, edge_banding: 4,
        edge_band_m: Math.round(pm * 1000) / 1000,
        has_grain: !!row.has_grain, module_number: row.module_number || null,
        po_name: row.po_name || null, order_item_ids: row.order_item_ids || []
      }));
      ck(await erp.from('duplados').update({ plan_id: plan.id, updated_at: new Date().toISOString() }).eq('id', dup.id));
      area += c * l; perim += pm; areaChapas += W * H;
    }
    const usada = (Number(plan.used_area_mm2) || 0) + area;
    ck(await erp.from('cut_plans').update({
      total_pieces: (Number(plan.total_pieces) || 0) + itens.length,
      total_edge_m: Math.round(((Number(plan.total_edge_m) || 0) + perim) * 100) / 100,
      used_area_mm2: Math.round(usada), waste_pct: Math.round((1 - usada / areaChapas) * 10000) / 100
    }).eq('id', plan.id));
  } catch (e) {
    /* plano novo pela metade não fica: some e os blocos voltam a esperar o refilo */
    if (novo) {
      await erp.from('duplados').update({ plan_id: null }).eq('plan_id', plan.id);
      await erp.from('cut_plans').delete().eq('id', plan.id);
    }
    throw e;
  }
  return plan;
};

/* Tira UM bloco do plano do refilo (os outros da cor ficam). Plano que ficou
   vazio some. false = já foi cortado, não mexe. */
DUPLADOS.tiraDoRefilo = async function (d) {
  const erp = DUPLADOS.erp();
  const ck = function (r) { if (r.error) throw r.error; return r.data; };
  const pl = ck(await erp.from('cut_plans').select('*').eq('id', d.plan_id).maybeSingle());
  if (!pl) return true;
  if (pl.status !== 'salvo') return false;
  const cs = ck(await erp.from('cut_plan_sheets').select('*').eq('plan_id', pl.id)) || [];
  const dele = cs.filter(function (c) { return c.sheet_size_name === 'Duplado ' + d.code; });
  if (dele.length >= cs.length) { ck(await erp.from('cut_plans').delete().eq('id', pl.id).eq('status', 'salvo')); return true; }
  for (const c of dele) {
    ck(await erp.from('cut_plan_pieces').delete().eq('sheet_id', c.id));
    ck(await erp.from('cut_plan_sheets').delete().eq('id', c.id));
  }
  ck(await erp.from('cut_plans').update({ total_pieces: cs.length - dele.length }).eq('id', pl.id));
  ck(await erp.from('duplados').update({ plan_id: null }).eq('id', d.id));
  return true;
};

/* soProntos = só do estoque ou com as flatbords já num plano da cor (plano por
   partes não adianta refilo de cor não cortada). n = blocos, planos = pastas. */
DUPLADOS.gerarRefilos = async function (batch, soProntos) {
  const noPlano = soProntos ? await DUPLADOS.jaNoPlano(batch) : null;
  const lista = await DUPLADOS.doLote(batch.id);
  const params = await DUPLADOS.paramsRefilo();
  const porId = {}, grupos = {}, erros = [];
  (batch._pieces || []).forEach(function (p) { porId[p.id] = p; });
  for (const d of lista) {
    if (d.plan_id || d.status !== 'producao' || !d.final_piece_id) continue;
    const row = porId[d.final_piece_id];
    if (!row) continue;
    if (soProntos && d.origem !== 'estoque' && !noPlano.has(d.blank_piece_id)) continue;
    const enc = DUPLADOS.cabe(d, Number(row.comprimento_mm), Number(row.largura_mm), !!row.has_grain);
    if (!enc) { erros.push(d.code + ': o bloco (' + DUPLADOS.mm(d.comprimento_mm) + ' × ' + DUPLADOS.mm(d.largura_mm) + ') não tem 20 mm de sobra pra peça ' + DUPLADOS.mm(row.comprimento_mm) + ' × ' + DUPLADOS.mm(row.largura_mm) + '.'); continue; }
    const k = row.color_id + '|' + Number(row.espessura_mm);
    (grupos[k] = grupos[k] || []).push({ d: d, row: row, rot: !!enc.rot });
  }
  let n = 0, planos = 0;
  for (const k of Object.keys(grupos)) {
    try { await DUPLADOS.gerarRefiloCor(grupos[k], batch, params); n += grupos[k].length; planos++; }
    catch (e) { erros.push((grupos[k][0].row.color_name || '') + ': ' + (e.message || String(e))); }
  }
  return { n: n, planos: planos, erros: erros };
};

/* PROMOB ainda não transformado: explica o que vai acontecer */
DUPLADOS.painelPromobHtml = function (b) {
  const n = (b._pieces || []).filter(LOTES.ehDuplada).reduce(function (s, p) { return s + (Number(p.quantity) || 0); }, 0);
  return n ? '<div class="erp-note" style="margin:14px 0">🧱 <b>' + n + ' flatbord(s) para duplar</b> (PROMOB) estão na lista da cor. As que ainda não têm plano viram duplados ao abrir <b>Gerar plano</b>: primeiro procura no estoque, o resto sai no mesmo plano da cor, e cada um ganha o refilo com a etiqueta final.</div>' : '';
};

/* ---- painel na tela do lote ---------------------------------------- */
DUPLADOS.painelHtml = function (b) {
  const finais = (b._pieces || []).filter(function (p) { return p.duplado_role === 'final'; });
  if (!finais.length) return DUPLADOS.painelPromobHtml(b);
  const un = finais.reduce(function (s, p) { return s + (Number(p.quantity) || 0); }, 0);
  return UI.panel('🧱 Painel 1 1/2" duplado — ' + un + ' peça(s)',
    '<div class="erp-small erp-muted" style="margin-bottom:8px">Ao abrir <b>Gerar plano</b>, o sistema procura bloco pronto no estoque de duplados. Achou: a peça sai da lista de corte e vai direto pro refilo. Não achou: as 2 flatbords (+20 mm, sem fita, etiqueta DUPLADO) entram no plano da cor. ' +
      'Ao <b>salvar</b> o plano sai o refilo, 10 mm de cada lado: uma pasta por cor com todos os duplados dela. Ela vai pra máquina junto quando você envia o plano, e a etiqueta final sai na impressora dela na hora do refilo.</div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
      '<button class="erp-btn-secondary erp-btn-sm" onclick="DUPLADOS.uiPreparar(\'' + b.id + '\', this)">Preparar duplados</button>' +
      '<button class="erp-btn-secondary erp-btn-sm" onclick="DUPLADOS.uiRefilos(\'' + b.id + '\', this)">Gerar planos do refilo</button>' +
      '<button class="erp-btn-secondary erp-btn-sm" onclick="MAQ_ENVIO.enviarRefilosUI(\'' + b.id + '\', this)">Enviar refilos pra máquina ➜</button>' +
      '<a class="erp-btn erp-btn-secondary erp-btn-sm" href="#/materiais?tab=duplados">Estoque de duplados</a>' +
    '</div>' +
    '<div id="dup-lista-' + b.id + '"><span class="erp-muted erp-small">Carregando…</span></div>');
};

DUPLADOS.etiquetasBtn = function (lista) {
  const com = lista.filter(function (d) { return d.plan_id && d.status !== 'descartado'; });
  const ids = Array.from(new Set(com.map(function (d) { return d.plan_id; })));
  return ids.length ? '<div style="margin-bottom:8px"><a class="erp-btn erp-btn-sm" target="_blank" href="#/planos/' + ids.join(',') + '/etiquetas">🏷 Reimprimir as ' + com.length + ' etiqueta(s) final(is)</a></div>' : '';
};

DUPLADOS.listaHtml = function (lista, b) {
  if (!lista.length) return '<span class="erp-muted erp-small">Nenhum duplado preparado ainda.</span>';
  const porId = {};
  (b._pieces || []).forEach(function (p) { porId[p.id] = p; });
  return DUPLADOS.etiquetasBtn(lista) + '<table class="erp-table"><thead><tr><th>Nº</th><th>Peça final</th><th>Cor</th><th class="erp-num">Bloco</th><th>Origem</th><th>Plano do refilo</th><th>Situação</th><th></th></tr></thead><tbody>' +
    lista.map(function (d) {
      const row = porId[d.final_piece_id];
      const st = DUPLADOS.STATUS[d.status] || { label: d.status, pill: 'erp-pill-neutral' };
      return '<tr><td class="erp-mono erp-strong">' + UI.esc(d.code) + '</td>' +
        '<td>' + (row ? UI.esc((row.module_number ? row.module_number + ' · ' : '') + (row.reference || '')) + ' <span class="erp-muted erp-xs">' + DUPLADOS.mm(row.comprimento_mm) + ' × ' + DUPLADOS.mm(row.largura_mm) + ' × ' + LOTES_UI.esp(row.espessura_mm) + (Number(row.quantity) > 1 ? ' · un. ' + d.unidade : '') + '</span>' : '<span class="erp-muted">— (peça saiu do lote)</span>') + '</td>' +
        '<td>' + UI.esc(d.color_name || '') + '</td>' +
        '<td class="erp-num">' + DUPLADOS.mm(d.comprimento_mm) + ' × ' + DUPLADOS.mm(d.largura_mm) + '</td>' +
        '<td>' + (d.origem === 'estoque' ? UI.pill('estoque', 'erp-pill-ok') : 'flatbords do lote') + '</td>' +
        '<td>' + (d.plan_id ? '<a class="erp-mono" href="#/planos/' + d.plan_id + '">' + (d._chapas > 1 ? 'chapa ' + d._chapa + ' de ' + d._chapas : 'chapa 1') + '</a> <a class="erp-xs" target="_blank" href="#/planos/' + d.plan_id + '/etiquetas">🏷 etiquetas</a> <span data-maq-plan="' + d.plan_id + '"></span>' : '<span class="erp-muted erp-xs">sai ao salvar o plano</span>') + '</td>' +
        '<td>' + UI.pill(st.label, st.pill) + '</td>' +
        '<td>' + (d.status === 'producao' ? '<button class="erp-btn-secondary erp-btn-sm" title="Peça estragou depois de colada: manda o bloco pro estoque de refugo e solta a unidade (Preparar de novo cria outro)" onclick="DUPLADOS.uiRefugar(\'' + d.id + '\', \'' + b.id + '\')">Refugar</button>' : '') + '</td></tr>';
    }).join('') + '</tbody></table>';
};

DUPLADOS.carregaPainel = async function (b) {
  const el = document.getElementById('dup-lista-' + b.id);
  if (!el) return;
  try { el.innerHTML = DUPLADOS.listaHtml(await DUPLADOS.doLote(b.id), b); }
  catch (e) { el.innerHTML = '<span class="erp-muted erp-small">Sem a migration 385 ainda (' + UI.esc(e.message || '') + ').</span>'; }
};

DUPLADOS.uiPreparar = async function (batchId, btn) {
  LOTES_UI.busy(btn, true, 'Preparando…');
  try {
    const b = await LOTES.batch(batchId);
    const r = await DUPLADOS.preparar(b);
    LOTES_UI.toast((r.avisos.length ? r.avisos.join(' ') + ' ' : '') + 'Duplados: ' + r.estoque + ' do estoque, ' + r.novos + ' novo(s) (2 flatbords cada)' + (r.ja ? ', ' + r.ja + ' já preparado(s)' : '') +
      (r.devolvidos ? ', ' + r.devolvidos + ' devolvido(s) ao estoque' : '') + (r.apagados ? ', ' + r.apagados + ' apagado(s)' : '') +
      ((b._plans || []).length && r.novos ? '. ATENÇÃO: o lote já tem plano — as flatbords novas aparecem no Gerar plano como "só as que faltam".' : '.'));
    APP.render();
  } catch (e) { LOTES_UI.toast(LOTES.explainError ? LOTES.explainError(e) : (e.message || String(e)), true); }
  finally { LOTES_UI.busy(btn, false); }
};

DUPLADOS.uiRefilos = async function (batchId, btn) {
  LOTES_UI.busy(btn, true, 'Gerando…');
  try {
    const b = await LOTES.batch(batchId);
    const r = await DUPLADOS.gerarRefilos(b, true);
    LOTES_UI.toast(r.n + ' refilo(s) em ' + r.planos + ' plano(s), um por cor' + (r.erros.length ? ' · ' + r.erros.join(' · ') : '') + (r.n ? '' : ' (nada pronto: falta preparar os duplados ou salvar o plano da cor)'), !!r.erros.length);
    APP.render();
  } catch (e) { LOTES_UI.toast(e.message || String(e), true); }
  finally { LOTES_UI.busy(btn, false); }
};

DUPLADOS.uiRefugar = async function (dupId, batchId) {
  if (!confirm('Mandar este bloco pro estoque de refugo? A unidade fica sem duplado — "Preparar duplados" cria outro (ou usa outro do estoque).')) return;
  const loc = prompt('Onde ficou guardado? (opcional)', '') || null;
  try {
    const erp = DUPLADOS.erp();
    const d = (await DUPLADOS.doLote(batchId)).find(function (x) { return x.id === dupId; });
    if (!d) throw new Error('Este bloco não está mais neste lote.');
    if (d.plan_id) {   // o refilo dele não vale mais (senão a etiqueta final sairia 2 vezes)
      try {   // na fila: sai, e volta sem ele. Se ela já recebeu, a pasta fica lá
        const jb = await erp.from('machine_jobs').select('id, folder_name, status').eq('plan_id', d.plan_id).in('status', ['enviado', 'na_maquina']);
        for (const j of (jb.data || [])) {
          if (j.status === 'enviado') {
            const c = await erp.from('machine_jobs').update({ status: 'cancelado', detail: 'bloco ' + d.code + ' refugado' }).eq('id', j.id).eq('status', 'enviado').select('id');
            if ((c.data || []).length) {
              if (d._chapas > 1) alert('O envio dos duplados desta cor saiu da fila da máquina. Depois clique em "Enviar refilos pra máquina" para mandar os outros.');
              continue;
            }
          }
          alert('A pasta "' + j.folder_name + '" já está na máquina. Avise o operador para não cortar a chapa ' + (d._chapa || 1) + ' (' + DUPLADOS.mm(d.comprimento_mm) + ' × ' + DUPLADOS.mm(d.largura_mm) + ').');
        }
      } catch (e) { /* sem a 422 */ }
      await DUPLADOS.tiraDoRefilo(d);
    }
    const r = await DUPLADOS.erp().from('duplados').update({
      status: 'estoque', origem: 'estoque', batch_id: null, final_piece_id: null, unidade: null, plan_id: null, blank_piece_id: null,
      location: loc, updated_at: new Date().toISOString()
    }).eq('id', dupId);
    if (r.error) throw r.error;
    APP.render();
  } catch (e) { alert(e.message || String(e)); }
};

/* injeta o painel na tela do lote (antes de "Peças do lote, por material") */
(function () {
  if (typeof LOTES_UI === 'undefined' || !LOTES_UI.detail) return;
  const orig = LOTES_UI.detail;
  LOTES_UI.detail = function (params, d) {
    const html = orig.apply(this, arguments);
    try {
      const b = d && d.batch;
      const painel = b ? DUPLADOS.painelHtml(b) : '';
      if (!painel) return html;
      setTimeout(function () { DUPLADOS.carregaPainel(b); }, 0);
      const anc = '<h2 style="margin:22px 0 10px;font-size:15px">Peças do lote';
      return html.indexOf(anc) >= 0 ? html.replace(anc, painel + anc) : html + painel;
    } catch (e) { console.warn('[duplados]', e); return html; }
  };
  /* plano do refilo marcado como cortado → duplado refilado */
  if (LOTES.setPlanStatus) {
    const origSt = LOTES.setPlanStatus;
    LOTES.setPlanStatus = async function (planId, status) {
      const r = await origSt.apply(this, arguments);
      if (status === 'cortado') {
        try { await DUPLADOS.erp().from('duplados').update({ status: 'refilado', updated_at: new Date().toISOString() }).eq('plan_id', planId).eq('status', 'producao'); } catch (e) { /* sem a 385 */ }
      }
      return r;
    };
  }
})();

/* ---- Materiais › aba Duplados (estoque de refugo) ------------------------ */
DUPLADOS.load = async function () {
  const erp = DUPLADOS.erp();
  const [lista, cores] = await Promise.all([
    erp.from('duplados').select('*, batches(code)').order('created_at', { ascending: false }).limit(500),
    LOTES.colors()
  ]);
  if (lista.error) return { erro: lista.error };
  return { lista: lista.data || [], cores: cores || [] };
};

DUPLADOS.render = function (params, d) {
  if (d.erro) return UI.errorBox('Sem a migration 385', d.erro.message || '');
  const est = d.lista.filter(function (x) { return x.status === 'estoque'; });
  const prod = d.lista.filter(function (x) { return x.status === 'producao'; });
  const outros = d.lista.filter(function (x) { return x.status !== 'estoque' && x.status !== 'producao'; }).slice(0, 80);
  const linha = function (x, acoes) {
    const st = DUPLADOS.STATUS[x.status] || { label: x.status, pill: 'erp-pill-neutral' };
    return '<tr><td class="erp-mono erp-strong">' + UI.esc(x.code) + '</td><td>' + UI.esc(x.color_name || '') + '</td>' +
      '<td class="erp-num">' + DUPLADOS.mm(x.comprimento_mm) + ' × ' + DUPLADOS.mm(x.largura_mm) + ' × ' + LOTES_UI.esp(x.espessura_mm) + '</td>' +
      '<td>' + (x.has_grain ? 'com veio' : '<span class="erp-muted">—</span>') + '</td>' +
      '<td>' + (x.batches && x.batches.code ? '<a href="#/lotes/' + x.batch_id + '">' + UI.esc(x.batches.code) + '</a>' : '<span class="erp-muted">—</span>') + '</td>' +
      '<td>' + UI.esc(x.location || '') + '</td><td class="erp-xs erp-muted">' + UI.esc(x.notes || '') + '</td>' +
      '<td>' + UI.pill(st.label, st.pill) + '</td><td>' + (acoes || '') + '</td></tr>';
  };
  const tab = function (rows, fn) {
    return '<table class="erp-table"><thead><tr><th>Nº</th><th>Cor</th><th class="erp-num">Medida (c × l × esp.)</th><th>Veio</th><th>Lote</th><th>Local</th><th>Obs.</th><th>Situação</th><th></th></tr></thead><tbody>' +
      (rows.length ? rows.map(fn).join('') : '<tr><td colspan="9"><div class="erp-empty">Nada aqui.</div></td></tr>') + '</tbody></table>';
  };
  const cores = d.cores.filter(function (c) { return c.active !== false && !c.purchased_item_id && !LOTES.ehPedraDecor(c) && !/plywood|especial/i.test(c.name || ''); });
  return '<div class="erp-muted erp-small" style="margin:0 0 12px">' + ('Estoque de blocos duplados (refugo) e os que estão em produção. O "Preparar duplados" do lote usa primeiro o estoque: serve o bloco com pelo menos 20 mm a mais que a peça final nos dois sentidos (com veio, só no mesmo sentido).') + '</div>' +
    UI.panel('+ Bloco no estoque (refugo)',
      '<div class="erp-grid erp-grid-4">' +
        '<label class="erp-field"><span>Cor</span><select id="dup-cor">' + cores.map(function (c) { return '<option value="' + c.id + '">' + UI.esc(c.name) + '</option>'; }).join('') + '</select></label>' +
        '<label class="erp-field"><span>Comprimento (mm, sentido do veio)</span><input id="dup-c" type="number" min="1"></label>' +
        '<label class="erp-field"><span>Largura (mm)</span><input id="dup-l" type="number" min="1"></label>' +
        '<label class="erp-field"><span>Local</span><input id="dup-loc"></label>' +
      '</div><label class="erp-field"><span>Obs.</span><input id="dup-obs"></label>' +
      '<button class="erp-btn-sm" style="margin-top:8px" onclick="DUPLADOS.uiNovoEstoque(this)">Guardar no estoque</button>') +
    UI.panel('No estoque (' + est.length + ')', tab(est, function (x) {
      return linha(x, '<button class="erp-btn-danger erp-btn-sm" onclick="DUPLADOS.uiStatus(\'' + x.id + '\', \'descartado\')">Descartar</button>');
    }), true) +
    UI.panel('Em produção (' + prod.length + ')', tab(prod, function (x) { return linha(x, ''); }), true) +
    UI.panel('Refilados / descartados (últimos)', tab(outros, function (x) {
      return linha(x, x.status === 'descartado' ? '<button class="erp-btn-secondary erp-btn-sm" onclick="DUPLADOS.uiStatus(\'' + x.id + '\', \'estoque\')">Voltar pro estoque</button>' : '');
    }), true);
};

DUPLADOS.uiNovoEstoque = async function (btn) {
  const v = function (id) { const el = document.getElementById(id); return el ? el.value : ''; };
  const c = Number(v('dup-c')), l = Number(v('dup-l'));
  if (!(c > 0) || !(l > 0)) { alert('Informe comprimento e largura.'); return; }
  const cor = (await LOTES.colors()).find(function (x) { return x.id === v('dup-cor'); });
  if (!cor) { alert('Escolha a cor.'); return; }
  LOTES_UI.busy(btn, true, 'Guardando…');
  try {
    const r = await DUPLADOS.erp().from('duplados').insert({
      color_id: cor.id, color_name: cor.name, espessura_mm: 2 * LOTES.espessuraDaCor(cor),
      comprimento_mm: LOTES.mmCorte(c), largura_mm: LOTES.mmCorte(l), has_grain: !!cor.has_grain,
      status: 'estoque', origem: 'estoque', location: v('dup-loc') || null, notes: v('dup-obs') || null,
      created_by: DUPLADOS.uid()
    }).select('code').maybeSingle();
    if (r.error) throw r.error;
    alert('Guardado como ' + r.data.code + ' — escreva esse número no bloco.');
    APP.render();
  } catch (e) { alert(e.message || String(e)); }
  finally { LOTES_UI.busy(btn, false); }
};

DUPLADOS.uiStatus = async function (id, status) {
  if (status === 'descartado' && !confirm('Descartar este bloco?')) return;
  const r = await DUPLADOS.erp().from('duplados').update({ status: status, updated_at: new Date().toISOString() }).eq('id', id);
  if (r.error) { alert(r.error.message); return; }
  APP.render();
};
