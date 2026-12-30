/* Legno ERP — ENVIAR PRA MÁQUINA (seccionadora), 17/12/2026 — migration 422.
 *
 * Matt: "a máquina de corte está conectada com o sistema, quero começar a
 * jogar o lote com as pastas direto no sistema da máquina — botão enviar pra
 * máquina e enviado".
 *
 * MAQ_ENVIO.enviar(planId, btn): monta a MESMA pasta do "Gerar pasta pra
 * máquina" (MAQUINA_EXPORT._montarArquivos: XML por material + etiquetas
 * .emf) e grava no banco (erp.machine_jobs + erp.machine_job_files). O
 * monitor da seccionadora (C:\LegnoMonitor) baixa e grava a pasta em
 * C:\Users\PT\Desktop\CUTTING\<pasta>, e confirma.
 *
 * Selo: qualquer <span data-maq-plan="ID"></span> na tela vira
 *   "Enviado · aguardando a máquina" → "✓ Na máquina 17/12 12:30" (ou erro).
 * Atualiza sozinho a cada 5 s enquanto existir selo na tela.
 *
 * Também publica a versão nova do monitor da seccionadora (a que está em
 * scripts/maquina/monitor-seccionadora.ps1, que sobe junto com o subir.bat)
 * quando um administrador abre o ERP — o vigia da máquina instala sozinho.
 */
const MAQ_ENVIO = { _cache: {}, _timer: null };

MAQ_ENVIO._b64 = function (data) {
  const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

MAQ_ENVIO._nomePasta = function (plan) {
  let nome = MAQUINA_EXPORT._nomePasta(plan);
  // cores no nome da pasta (como o Matt já fazia à mão: "Lote_L0031_v2 - natural")
  try {
    const cores = Array.from(new Set(MAQUINA_EXPORT._agruparPorMaterial(plan).map(function (g) { return String(g.colorName || '').trim(); }).filter(Boolean)));
    let txt = cores.join(', ');
    if (txt.length > 60) txt = txt.slice(0, 57) + '...';
    if (txt) nome += ' - ' + txt;
  } catch (e) { /* sem cor no nome */ }
  if (LOTES.ehRefazer(plan._batch)) nome = 'URGENTE REFAZER ' + nome;   // 29/12: o operador acha na hora
  return String(nome).replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
};

/* REFILOS DOS DUPLADOS (21/12, Matt: "quero que a impressora imprima a etiqueta
   final dos duplados como se fosse uma peça normal"). Quem imprime é a própria
   seccionadora, do N.emf da pasta: então os refilos vão pra máquina junto com o
   plano da cor. 23/12: UMA pasta por cor (Duplados_Lote_L0051 - Cashemere), cada
   bloco = uma chapa.
   So os prontos: bloco do estoque ou flatbords já num plano. Já enviado, pula. */
MAQ_ENVIO.enviarRefilos = async function (batchId, aviso) {
  const out = { n: 0, erros: [] };
  if (typeof DUPLADOS === 'undefined') return out;
  const erp = LOTES.erp();
  const batch = await LOTES.batch(batchId);
  if (!batch || !DUPLADOS.temTrabalho(batch)) return out;
  const g = await DUPLADOS.gerarRefilos(batch, true);
  out.erros = g.erros.slice();
  const noPlano = await DUPLADOS.jaNoPlano(batch);
  const lista = (await DUPLADOS.doLote(batchId)).filter(function (d) {
    return d.plan_id && d.status === 'producao' && (d.origem === 'estoque' || noPlano.has(d.blank_piece_id));
  });
  if (!lista.length) return out;
  const ids = Array.from(new Set(lista.map(function (d) { return d.plan_id; })));
  const ja = await erp.from('machine_jobs').select('plan_id').in('plan_id', ids).in('status', ['enviado', 'na_maquina']);
  if (ja.error) throw ja.error;
  const enviados = new Set((ja.data || []).map(function (j) { return j.plan_id; }));
  const planos = [];
  for (const id of ids) if (!enviados.has(id)) { const p = await LOTES.plan(id); if (p) planos.push(p); }
  if (!planos.length) return out;
  /* furação de todos numa vez só (a conta é por pedido e demora) */
  try { await FURACAO_LOTE.marcarPecasFuradas(batchId, planos.reduce(function (l, p) { return l.concat(p._pieces); }, [])); }
  catch (e) { console.error('[maq-envio] furação dos refilos (etiquetas sem o F):', e); }
  for (const p of planos) {
    if (aviso) aviso('duplados ' + ((p._sheets[0] || {}).color_name || p.code) + ' (' + (out.n + 1) + ' de ' + planos.length + ')…');
    try { await MAQ_ENVIO._grava(p, function () {}); out.n++; }
    catch (e) { out.erros.push(p.code + ': ' + ((e && e.message) || e)); }
  }
  return out;
};

/* ============================================================
   FURADEIRA (23/12, Matt: "ao clicar em enviar pra máquina o plano de corte,
   enviar pra máquina de furação os .ban, tanto manualmente em PCP quanto no
   envio direto"). Mesma fila da 422 com machine = 'furadeira' (plan_id vazio:
   a furação é do LOTE). O monitor da furadeira grava em
   D:\\Nc65\\Desktop\\FURACOES\\furacao_L00xx, a MESMA pasta que o operador já usa.
   Diferença do ZIP: usa as etiquetas de TODOS os planos do lote (um plano por
   cor e os refilos dos duplados), não só do plano mais novo.
   ============================================================ */
MAQ_ENVIO._pecasDoLote = async function (batchId) {
  const erp = LOTES.erp();
  const pr = await erp.from('cut_plans').select('id, version').eq('batch_id', batchId);
  if (pr.error) throw pr.error;
  const todos = pr.data || [];
  const ord = todos.filter(function (p) { return p.version > 0; }).sort(function (a, b) { return b.version - a.version; })
    .concat(todos.filter(function (p) { return !(p.version > 0); }));   // refilos por último
  const visto = {}, out = [];
  for (const p of ord) {
    const deste = [];
    for (let de = 0; ; de += 1000) {
      const r = await erp.from('cut_plan_pieces').select('id, piece_code, reference, w_mm, h_mm, espessura_mm, order_item_ids, module_name, batch_piece_id')
        .eq('plan_id', p.id).order('piece_code').range(de, de + 999);
      if (r.error) throw r.error;
      deste.push.apply(deste, r.data || []);
      if (!r.data || r.data.length < 1000) break;
    }
    deste.forEach(function (x) { if (!x.batch_piece_id || !visto[x.batch_piece_id]) out.push(x); });   // peça em 2 planos: vale a etiqueta do mais novo
    deste.forEach(function (x) { if (x.batch_piece_id) visto[x.batch_piece_id] = true; });
  }
  return { planos: ord.length, pecas: out, visto: visto };
};

MAQ_ENVIO.arquivosFuracao = async function (batchId) {
  const erp = LOTES.erp();
  const dp = await MAQ_ENVIO._pecasDoLote(batchId);
  if (!dp.planos) throw new Error('Salve o plano de corte antes: o .ban leva o código da etiqueta, que nasce no plano.');
  let doLote = [];
  for (let de = 0; ; de += 1000) {
    const bp = await erp.from('batch_pieces').select('*').eq('batch_id', batchId).order('id').range(de, de + 999);
    if (bp.error) throw bp.error;
    doLote = doLote.concat(bp.data || []);
    if (!bp.data || bp.data.length < 1000) break;
  }
  // cor ainda sem plano: as peças dela não têm etiqueta, vão no próximo envio
  const faltaPlano = doLote.some(function (p) { return !dp.visto[p.id] && p.duplado_role !== 'final' && p.duplado_role !== 'blank'; });
  const col = await FURACAO_LOTE.coletar(batchId, null, { pedidosDasPecas: true });
  let files = [], sem = [];
  if (!col.vazio) {
    const r = FURACAO_LOTE._arquivosPorPeca(col.itens, col.config, dp.pecas);
    files = r.files; sem = r.semCodigo;
    if (col.derivado || faltaPlano) files = files.filter(function (f) { return !!f.piece_code; });
    if (col.derivado) sem = [];
  }
  const prom = typeof PROMOBBAN !== 'undefined' ? await (delete PROMOBBAN._cache[batchId], PROMOBBAN.paraLote(batchId)) : null;
  const vai = {};
  files.forEach(function (f) { vai[f.filename] = f.content; });
  if (prom) prom.files.forEach(function (f) { vai[f.filename] = f.content; });
  let code = col.lote && col.lote.code;
  if (!code) { const b = await erp.from('batches').select('code').eq('id', batchId).maybeSingle(); code = b.data && b.data.code; }
  return { code: code || batchId, sem: sem, faltaPlano: faltaPlano,
    files: Object.keys(vai).sort().map(function (n) { return { name: n, data: vai[n] }; }) };
};

/* Manda os .ban do lote pra furadeira. Reenviar atualiza a mesma pasta. */
MAQ_ENVIO.enviarFuracao = async function (batchId, msg) {
  const erp = LOTES.erp(), diz = msg || function () {};
  diz('calculando a furação…');
  const a = await MAQ_ENVIO.arquivosFuracao(batchId);
  const out = { n: a.files.length, aviso: '' };
  if (a.sem.length) {
    out.aviso = a.faltaPlano
      ? a.sem.length + ' peça(s) com furo ainda sem etiqueta (tem cor sem plano salvo). Vão junto quando o plano dessa cor for enviado.'
      : a.sem.length + ' peça(s) com furo não acharam a etiqueta e foram como SEM-CODIGO: o leitor não encontra, tem que abrir pelo nome.\n• ' + a.sem.slice(0, 8).join('\n• ');
  }
  if (!a.files.length) return out;
  let email = null;
  try { const u = await DATA.sb().auth.getUser(); email = u.data && u.data.user ? u.data.user.email : null; } catch (e) { /* ok */ }
  const antigos = await erp.from('machine_jobs').select('id, status').eq('machine', 'furadeira').eq('batch_id', batchId);
  if (antigos.error) throw antigos.error;
  const pasta = 'furacao_' + String(a.code).replace(/[^a-zA-Z0-9_-]+/g, '_');   // = nome do ZIP
  const ins = await erp.from('machine_jobs').insert({ machine: 'furadeira', plan_id: null, batch_id: batchId, folder_name: pasta, n_files: a.files.length, status: 'montando', created_by_email: email }).select('id').single();
  if (ins.error) throw ins.error;
  const jobId = ins.data.id;
  try {
    const linhas = a.files.map(function (f) { return { job_id: jobId, name: f.name, data_b64: MAQ_ENVIO._b64(f.data) }; });
    for (let i = 0; i < linhas.length; i += 60) {
      diz('furação: mandando ' + Math.min(i + 60, linhas.length) + ' de ' + linhas.length + '…');
      const r = await erp.from('machine_job_files').insert(linhas.slice(i, i + 60));
      if (r.error) throw r.error;
    }
    const up = await erp.from('machine_jobs').update({ status: 'enviado', sent_at: new Date().toISOString() }).eq('id', jobId);
    if (up.error) throw up.error;
  } catch (err) {
    try { await erp.from('machine_jobs').update({ status: 'erro', detail: String((err && err.message) || err).slice(0, 500) }).eq('id', jobId); } catch (e) { /* ok */ }
    throw err;
  }
  // envio anterior que ela ainda não pegou perde o lugar pro novo; arquivos velhos saem do banco
  const ids = (antigos.data || []).map(function (j) { return j.id; });
  if (ids.length) {
    try {
      await erp.from('machine_jobs').update({ status: 'cancelado', detail: 'trocado por um envio mais novo' }).in('id', ids).in('status', ['montando', 'enviado']);
      await erp.from('machine_job_files').delete().in('job_id', ids);
    } catch (e) { /* só limpeza */ }
  }
  return out;
};

MAQ_ENVIO.enviarFuracaoUI = async function (batchId, btn, calado) {
  const trava = UI.trava('Enviando furação pra furadeira', [{ k: 'b', label: 'Arquivos .ban do lote', peso: 1, seg: 20 }]);
  trava.etapa('b');
  if (btn) btn.disabled = true;
  try {
    const r = await MAQ_ENVIO.enviarFuracao(batchId, function (t) { trava.msg(t); });
    trava.fim();
    if (!calado || r.aviso || !r.n) alert((r.n ? r.n + ' arquivo(s) .ban na fila da furadeira.' : 'Nenhum .ban pra enviar neste lote.') + (r.aviso ? '\n\n' + r.aviso : ''));
  } catch (e) {
    console.error('[maq-envio] furadeira', e);
    trava.fim(); alert('A furação NÃO foi pra furadeira: ' + ((e && e.message) || e) + '\n\nUse "Enviar pra furadeira" na tela do lote, ou baixe pelo botão Furação (.ban).');
  } finally { if (btn) btn.disabled = false; }
  MAQ_ENVIO.pintaFuradeira();
};

MAQ_ENVIO.botaoFuradeira = function (batchId, pequeno) {
  return '<button type="button" class="erp-btn erp-btn-secondary' + (pequeno ? ' erp-btn-sm' : '') + '" onclick="MAQ_ENVIO.enviarFuracaoUI(&quot;' + batchId + '&quot;, this)" title="Manda os .ban deste lote direto pro PC da furadeira (pasta FURACOES)">Enviar pra furadeira ➜</button> ' +
    '<span data-fur-batch="' + batchId + '"></span>';
};
MAQ_ENVIO.seloFuradeira = function (j) {
  if (!j) return '';
  const esc = UI.esc;
  if (j.status === 'na_maquina') return '<span class="erp-pill erp-pill-ok" title="' + esc((j.dest_path || '') + ' · ' + j.n_files + ' arquivos') + '">✓ Na furadeira ' + esc(MAQ_ENVIO._dt(j.delivered_at)) + '</span>';
  if (j.status === 'erro') return '<span class="erp-pill erp-pill-danger" title="' + esc(j.detail || '') + '">Furadeira: erro — ' + esc((j.detail || '').slice(0, 80)) + '</span>';
  const min = j.sent_at ? (Date.now() - new Date(j.sent_at).getTime()) / 60000 : 0;
  return '<span class="erp-pill erp-pill-warn" title="' + esc(j.folder_name) + '">Furação enviada · aguardando a furadeira' + (min > 3 ? ' (' + MAQ_ENVIO._espera(min) + ' — o PC dela está ligado?)' : '') + '</span>';
};
MAQ_ENVIO.pintaFuradeira = async function () {
  const els = Array.prototype.slice.call(document.querySelectorAll('[data-fur-batch]'));
  if (!els.length) return;
  const ids = Array.from(new Set(els.map(function (e) { return e.getAttribute('data-fur-batch'); }).filter(Boolean)));
  try {
    const ult = {};
    for (let i = 0; i < ids.length; i += 80) {
      const r = await LOTES.erp().from('machine_jobs').select('batch_id, status, folder_name, dest_path, detail, n_files, sent_at, delivered_at, created_at')
        .eq('machine', 'furadeira').in('batch_id', ids.slice(i, i + 80)).neq('status', 'cancelado').order('created_at', { ascending: false });
      if (r.error) return;
      (r.data || []).forEach(function (j) { if (!ult[j.batch_id]) ult[j.batch_id] = j; });
    }
    els.forEach(function (e) { const h = MAQ_ENVIO.seloFuradeira(ult[e.getAttribute('data-fur-batch')]); if (e.innerHTML !== h) e.innerHTML = h; });
  } catch (e) { /* sem a 422 */ }
};
setInterval(function () { if (!document.hidden && document.querySelector('[data-fur-batch]')) MAQ_ENVIO.pintaFuradeira(); }, 8000);
document.addEventListener('DOMContentLoaded', function () { setTimeout(MAQ_ENVIO.pintaFuradeira, 1800); });
window.addEventListener('hashchange', function () { setTimeout(MAQ_ENVIO.pintaFuradeira, 1000); });

MAQ_ENVIO.enviarRefilosUI = async function (batchId, btn) {
  const trava = UI.trava('Enviando refilos pra máquina', [{ k: 'r', label: 'Refilos dos duplados', peso: 1, seg: 20 }]);
  trava.etapa('r');
  if (btn) btn.disabled = true;
  try {
    const r = await MAQ_ENVIO.enviarRefilos(batchId, function (t) { trava.msg(t); });
    trava.fim();
    if (r.n) await MAQ_ENVIO.enviarFuracaoUI(batchId, null, true);   // a peça final do duplado só tem etiqueta agora
    alert((r.n ? r.n + ' pasta(s) de duplados enviada(s) pra máquina, uma por cor.' : r.erros.length ? 'Nenhum refilo enviado.' : 'Nenhum refilo novo pra enviar: ou já foram, ou a cor deles ainda não tem plano salvo.') + (r.erros.length ? '\n\n' + r.erros.join('\n') : ''));
    APP.render();
  } catch (e) { trava.fim(); alert('Não enviou: ' + ((e && e.message) || e)); }
  finally { if (btn) btn.disabled = false; }
};

/* Grava a pasta do plano (já lido) na fila da máquina. */
MAQ_ENVIO._grava = async function (plan, msg) {
  const erp = LOTES.erp();
  let jobId = null;
  try {
    const files = MAQUINA_EXPORT._montarArquivos(plan);
    const pasta = MAQ_ENVIO._nomePasta(plan);
    try { if (typeof LOTES_UI !== 'undefined' && LOTES_UI._marcaEtiquetas) LOTES_UI._marcaEtiquetas(plan.id); } catch (e) { /* ok */ }
    let email = null;
    try { const u = await DATA.sb().auth.getUser(); email = u && u.data && u.data.user ? u.data.user.email : null; } catch (e) { /* ok */ }
    const ins = await erp.from('machine_jobs').insert({ machine: 'seccionadora', plan_id: plan.id, batch_id: plan.batch_id, folder_name: pasta, n_files: files.length, sheets_total: (plan._sheets || []).length, status: 'montando', created_by_email: email }).select('id').single();
    if (ins.error) throw ins.error;
    jobId = ins.data.id;
    const linhas = files.map(function (f) { return { job_id: jobId, name: f.name, data_b64: MAQ_ENVIO._b64(f.data) }; });
    for (let i = 0; i < linhas.length; i += 60) {
      msg('mandando arquivos ' + Math.min(i + 60, linhas.length) + ' de ' + linhas.length + '…');
      const r = await erp.from('machine_job_files').insert(linhas.slice(i, i + 60));
      if (r.error) throw r.error;
    }
    const up = await erp.from('machine_jobs').update({ status: 'enviado', sent_at: new Date().toISOString() }).eq('id', jobId);
    if (up.error) throw up.error;
    delete MAQ_ENVIO._cache[plan.id];
  } catch (err) {
    if (jobId) { try { await erp.from('machine_jobs').update({ status: 'erro', detail: String((err && err.message) || err).slice(0, 500) }).eq('id', jobId); } catch (e) { /* ok */ } }
    throw err;
  }
};

/* opts.semFuracao: quem chama manda a furação uma vez só no fim (Programação Master). */
MAQ_ENVIO.enviar = async function (planId, btn, opts) {
  const erp = LOTES.erp();
  // já enviado e ainda esperando? não duplica
  try {
    const { data: pend } = await erp.from('machine_jobs').select('id, status, created_at').eq('plan_id', planId).in('status', ['montando', 'enviado']).limit(1);
    if (pend && pend.length) { alert('Este plano já foi enviado e está esperando a máquina pegar.'); return; }
    const { data: ja } = await erp.from('machine_jobs').select('id, delivered_at').eq('plan_id', planId).eq('status', 'na_maquina').order('delivered_at', { ascending: false }).limit(1);
    if (ja && ja.length && !confirm('Este plano JÁ ESTÁ na máquina (enviado em ' + MAQ_ENVIO._dt(ja[0].delivered_at) + ').\n\nEnviar de novo? Vai criar outra pasta lá.')) return;
  } catch (e) {
    if (/machine_jobs/.test((e && e.message) || '')) { alert('Falta rodar a migration 422 no Supabase.'); return; }
  }

  // outro plano do MESMO lote ainda na máquina sem terminar de cortar (17/12: não cortar duas vezes)
  try {
    const pl0 = (await erp.from('cut_plans').select('batch_id, version').eq('id', planId).maybeSingle()).data;
    if (pl0 && Number(pl0.version) > 0) {
      const { data: outros } = await erp.from('machine_jobs').select('folder_name, cut_status, sheets_cut, sheets_total, plan_id')
        .eq('machine', 'seccionadora').eq('batch_id', pl0.batch_id).in('status', ['enviado', 'na_maquina']).neq('cut_status', 'cortado').neq('plan_id', planId).not('folder_name', 'like', 'Duplado%');   // refilo não repete peça
      if (outros && outros.length && !confirm('ATENÇÃO: este lote já tem plano na máquina que ainda não terminou de cortar:\n\n' +
          outros.map(function (o) { return '• ' + o.folder_name + ' (' + (o.sheets_cut || 0) + ' de ' + (o.sheets_total || '?') + ' chapas cortadas)'; }).join('\n') +
          '\n\nSe as cores forem as mesmas, as peças podem ser cortadas DUAS VEZES. Cancele o envio antigo antes, se for o caso.\n\nEnviar mesmo assim?')) return;
    }
  } catch (e) { /* sem a 422 completa */ }

  const texto = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }
  /* A bolinha F da etiqueta e os .ban saem da MESMA leitura dos pedidos, que é a
     parte demorada: durante este envio ela é feita uma vez só por lote. */
  const coletar = FURACAO_LOTE.coletar, lidos = {};
  FURACAO_LOTE.coletar = function (bid, avisar, o) {
    if (!o || !o.pedidosDasPecas || o.medidasComoCortadas) return coletar.apply(FURACAO_LOTE, arguments);
    if (!lidos[bid]) { lidos[bid] = coletar.apply(FURACAO_LOTE, arguments); lidos[bid].catch(function () { delete lidos[bid]; }); }
    return lidos[bid];
  };
  const trava = (typeof UI !== 'undefined' && UI.trava) ? UI.trava('Enviando pra máquina', [
    { k: 'ler', label: 'Lendo o plano', peso: 1, seg: 3 },
    { k: 'furo', label: 'Peças que vão pra furadeira', peso: 3, seg: 15 },
    { k: 'montar', label: 'XML e etiquetas', peso: 3, seg: 10 },
    { k: 'subir', label: 'Mandando pra máquina', peso: 3, seg: 15 },
    { k: 'dup', label: 'Refilos dos duplados', peso: 1, seg: 6 },
    { k: 'ban', label: 'Furação pra furadeira', peso: 2, seg: 15 },
    { k: 'folha', label: 'Folhas pra impressora', peso: 1, seg: 12 }
  ]) : { etapa: function () {}, msg: function () {}, fim: function () {} };
  try {
    trava.etapa('ler');
    const plan = await LOTES.plan(planId);
    if (!plan) throw new Error('Plano não encontrado.');
    if (!plan._pieces || !plan._pieces.length) throw new Error('Este plano não tem peça nenhuma.');
    const { data: ocRows } = await erp.from('offcuts').select('id, code, origin_sheet_id, width_mm, height_mm').eq('origin_plan_id', planId);
    plan._offcutRows = ocRows || [];
    try {
      const cores = await LOTES.colors();
      plan._grainColorIds = new Set((cores || []).filter(function (c) { return c.has_grain; }).map(function (c) { return c.id; }));
    } catch (e) { /* sem veio marcado */ }

    trava.etapa('furo');
    try { await FURACAO_LOTE.marcarPecasFuradas(plan.batch_id, plan._pieces); }
    catch (e) { console.error('[maq-envio] furação (etiquetas sem o F):', e); }

    trava.etapa('montar');
    await new Promise(function (r) { setTimeout(r, 60); });
    trava.etapa('subir');
    await MAQ_ENVIO._grava(plan, function (t) { trava.msg(t); });
    if (plan.kind !== 'duplado') {
      trava.etapa('dup');
      let rf;
      try { rf = await MAQ_ENVIO.enviarRefilos(plan.batch_id, function (t) { trava.msg(t); }); }
      catch (e) { rf = { n: 0, erros: [(e && e.message) || String(e)] }; }
      if (rf.erros.length) alert('O plano foi enviado, mas houve problema nos refilos dos duplados:\n\n' + rf.erros.join('\n') + '\n\nUse "Enviar refilos pra máquina" na tela do lote.');
      if (!(opts && opts.semFuracao)) {
        // o plano já foi: erro aqui só avisa
        trava.etapa('ban');
        try {
          const fu = await MAQ_ENVIO.enviarFuracao(plan.batch_id, function (t) { trava.msg(t); });
          if (fu.aviso || !fu.n) alert('Plano enviado. Atenção na furação:\n\n' + [fu.n ? '' : MAQ_ENVIO.SEM_BAN, fu.aviso].filter(Boolean).join('\n\n'));
        } catch (e) {
          console.error('[maq-envio] furadeira', e);
          alert('O plano de corte foi enviado, mas a FURAÇÃO NÃO: ' + ((e && e.message) || e) + '\n\nUse "Enviar pra furadeira" na tela do lote.');
        }
        MAQ_ENVIO.pintaFuradeira();
        // 23/12: folhas de separação na fila da impressora (na Programação Master saem no fim, uma vez só)
        if (typeof FOLHAS !== 'undefined') { trava.etapa('folha'); await FOLHAS.doEnvio(plan.batch_id, function (t) { trava.msg(t); }); FOLHAS.pinta(); }
      }
    }
    MAQ_ENVIO.pinta(true);
  } catch (err) {
    console.error('[maq-envio]', err);
    const msg = (err && err.message) || String(err);
    alert('Não enviou: ' + (/machine_job/.test(msg) ? 'falta rodar a migration 422 no Supabase.' : msg));
  } finally {
    FURACAO_LOTE.coletar = coletar;
    trava.fim();
    if (btn) { btn.disabled = false; btn.textContent = texto; }
  }
};

/* REFAZER PEÇA (29/12, Matt: "gerou, botou na programação, subiu lá na cabeça e
   já manda pra máquina, independente se a máquina tiver outro plano"). Sem
   pergunta e sem alert: quem chama é o app do celular (iframe do ERP) ou a Fila
   do celular. Corte primeiro; furação e folhas que falharem só voltam em
   `avisos`. Já enviado = não manda de novo, só completa as marcas. */
MAQ_ENVIO.SEM_BAN = 'NENHUMA furação foi pra furadeira: o sistema não achou peça com furo neste lote. Se alguma leva furo, avise antes de cortar.';
MAQ_ENVIO.enviarRefazer = async function (planId, aviso) {
  const erp = LOTES.erp(), diz = aviso || function () {}, avisos = [];
  const txt = function (e) { return (e && e.message) || String(e); };
  diz('Lendo o plano…');
  const plan = await LOTES.plan(planId);
  if (!plan) throw new Error('Plano não encontrado.');
  if (plan.status === 'cancelado') throw new Error('Este plano foi cancelado.');
  if (!plan._pieces.length) throw new Error('Este plano não tem peça nenhuma.');
  const ja = await erp.from('machine_jobs').select('id, status, created_at').eq('plan_id', planId).in('status', ['montando', 'enviado', 'na_maquina']);
  if (ja.error) throw ja.error;
  const repetido = (ja.data || []).some(function (j) { return j.status !== 'montando'; });
  if (!repetido && (ja.data || []).length) {   // o app fechou no meio do envio: a máquina nunca pega 'montando'
    if (ja.data.some(function (j) { return Date.now() - new Date(j.created_at).getTime() < 120000; })) throw new Error('Este envio ainda está em andamento. Espere 2 minutos e tente de novo.');
    const x = await erp.from('machine_jobs').update({ status: 'cancelado', detail: 'envio interrompido, mandado de novo' }).eq('plan_id', planId).eq('status', 'montando');
    if (x.error) throw x.error;
  }
  if (!repetido) {
    const oc = await erp.from('offcuts').select('id, code, origin_sheet_id, width_mm, height_mm').eq('origin_plan_id', planId);
    if (oc.error) throw oc.error;
    plan._offcutRows = oc.data || [];
    try { plan._grainColorIds = new Set((await LOTES.colors()).filter(function (c) { return c.has_grain; }).map(function (c) { return c.id; })); } catch (e) { /* sem veio marcado */ }
    diz('Vendo a furação…');
    try { await FURACAO_LOTE.marcarPecasFuradas(plan.batch_id, plan._pieces); }
    catch (e) { console.error('[refazer] furação', e); avisos.push('A etiqueta saiu sem conferir o F de furação: ' + txt(e)); }
    diz('Mandando pra seccionadora…');
    await MAQ_ENVIO._grava(plan, function () {});
  }
  // daqui pra baixo o corte já foi: nada pode virar "não enviou"
  const agora = new Date().toISOString();
  const m1 = await erp.from('cut_plans').update({ machine_sent_at: agora, machine_sent_by: DATA.user ? DATA.user.id : null }).eq('id', planId);
  const m2 = await erp.from('batches').update({ queue_sent_at: agora }).eq('id', plan.batch_id);
  if (m1.error || m2.error) avisos.push('Não consegui marcar como enviado na programação: ' + txt(m1.error || m2.error));
  // 30/12: "Mandar de novo" também manda a furação que falhou (antes só ia no 1º envio), e lote sem .ban avisa
  let temFuro = false;
  if (repetido) {
    const fj = await erp.from('machine_jobs').select('id').eq('machine', 'furadeira').eq('batch_id', plan.batch_id).in('status', ['enviado', 'na_maquina']).limit(1);
    temFuro = !fj.error && (fj.data || []).length > 0;
  }
  if (!temFuro) {
    diz('Mandando a furação…');
    try {
      const f = await MAQ_ENVIO.enviarFuracao(plan.batch_id);
      if (f.aviso) avisos.push(f.aviso);
      if (!f.n) avisos.push(MAQ_ENVIO.SEM_BAN);
    } catch (e) { console.error('[refazer] furadeira', e); avisos.push('A furação NÃO foi pra furadeira: ' + txt(e) + '. Toque em "Mandar a furação de novo".'); }
  }
  if (!repetido) {
    if (typeof FOLHAS !== 'undefined') {
      diz('Folhas pra impressora…');
      try { await FOLHAS.enfileira(plan.batch_id, function () {}); }
      catch (e) { console.error('[refazer] folhas', e); avisos.push('As folhas não entraram na impressora: ' + txt(e)); }
    }
  }
  return { repetido: repetido, avisos: avisos };
};

MAQ_ENVIO._dt = function (iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  const p = function (n) { return String(n).padStart(2, '0'); };
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
};

MAQ_ENVIO.selo = function (job) {
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  if (!job) return '';
  const alerta = Number(job.alerts_n) > 0
    ? ' <span class="erp-pill erp-pill-danger" title="Abra Planos › Planos na máquina pra ver o que aconteceu">⚠ ' + job.alerts_n + ' alerta(s)</span>' : '';
  if (job.status === 'na_maquina') {
    if (job.cut_status === 'cortado') return '<span class="erp-pill erp-pill-ok" title="' + esc(job.folder_name) + '">✓ Cortado ' + esc(MAQ_ENVIO._dt(job.cut_done_at)) + '</span>' + alerta;
    if (job.cut_status === 'cortando') return '<span class="erp-pill erp-pill-info" title="' + esc(job.folder_name) + '">✂ Cortando · ' + (job.sheets_cut || 0) + ' de ' + (job.sheets_total || '?') + ' chapas</span>' + alerta;
    return '<span class="erp-pill erp-pill-ok" title="' + esc((job.dest_path || '') + ' · ' + job.folder_name) + '">✓ Na máquina ' + esc(MAQ_ENVIO._dt(job.delivered_at)) + '</span>' + alerta;
  }
  if (job.status === 'enviado' || job.status === 'montando') {
    const min = job.sent_at ? (Date.now() - new Date(job.sent_at).getTime()) / 60000 : 0;
    return '<span class="erp-pill erp-pill-warn" title="' + esc(job.folder_name) + '">Enviado · aguardando a máquina' + (min > 3 ? ' (' + MAQ_ENVIO._espera(min) + ' — a máquina está ligada?)' : '') + '</span>' +
      ' <button type="button" class="erp-btn-ghost erp-btn-sm" onclick="MAQ_ENVIO.cancelar(&quot;' + job.id + '&quot;, this)" title="Tira este envio da fila — a máquina não recebe">Cancelar envio</button>';
  }
  if (job.status === 'erro') return '<span class="erp-pill erp-pill-danger" title="' + esc(job.detail || '') + '">Erro no envio — ' + esc((job.detail || '').slice(0, 80)) + '</span>';
  return '';
};

MAQ_ENVIO._espera = function (min) {
  if (min < 60) return Math.round(min) + ' min';
  if (min < 48 * 60) return Math.round(min / 60) + ' h';
  return Math.round(min / 1440) + ' dias';
};

/* CANCELAR (17/12, Matt: "sim" pro "Cancelar envio"): só envio que a máquina
   ainda não pegou. Se ela já gravou a pasta, o banco não deixa (status muda
   pra na_maquina e o update não acha nada). */
MAQ_ENVIO.cancelar = async function (jobId, btn) {
  if (!confirm('Cancelar este envio? A máquina não vai receber esta pasta.')) return;
  if (btn) btn.disabled = true;
  try {
    const erp = LOTES.erp();
    const { data, error } = await erp.from('machine_jobs').update({ status: 'cancelado', detail: 'cancelado no ERP' }).eq('id', jobId).in('status', ['montando', 'enviado']).select('id');
    if (error) throw error;
    if (!data || !data.length) { alert('Não deu pra cancelar: a máquina já recebeu esta pasta.'); }
    else { try { await erp.from('machine_job_files').delete().eq('job_id', jobId); } catch (e) { /* fica sem uso */ } }
  } catch (e) { alert('Não cancelou: ' + ((e && e.message) || e)); }
  if (btn) btn.disabled = false;
  MAQ_ENVIO.pinta();
};

// pinta todos os selos da tela (1 consulta pra todos os planos visíveis)
MAQ_ENVIO.pinta = async function () {
  const els = Array.prototype.slice.call(document.querySelectorAll('[data-maq-plan]'));
  if (!els.length) return;
  const ids = Array.from(new Set(els.map(function (e) { return e.getAttribute('data-maq-plan'); }).filter(Boolean)));
  try {
    const { data, error } = await LOTES.erp().from('machine_jobs').select('id, plan_id, status, folder_name, dest_path, detail, sent_at, delivered_at, created_at, cut_status, sheets_cut, sheets_total, cut_done_at, alerts_n').in('plan_id', ids).neq('status', 'cancelado').order('created_at', { ascending: false });
    if (error) return;
    const ult = {};
    (data || []).forEach(function (j) { if (!ult[j.plan_id]) ult[j.plan_id] = j; });
    els.forEach(function (e) { const h = MAQ_ENVIO.selo(ult[e.getAttribute('data-maq-plan')]); if (e.innerHTML !== h) e.innerHTML = h; });
  } catch (e) { /* sem a 422 */ }
};
MAQ_ENVIO._timer = setInterval(function () { if (document.querySelector('[data-maq-plan]')) MAQ_ENVIO.pinta(); }, 5000);
document.addEventListener('DOMContentLoaded', function () { setTimeout(MAQ_ENVIO.pinta, 1500); });
window.addEventListener('hashchange', function () { setTimeout(MAQ_ENVIO.pinta, 800); });

// botão + selo prontos pra colar nas telas
MAQ_ENVIO.botao = function (planId, pequeno) {
  return '<button class="erp-btn' + (pequeno ? ' erp-btn-sm' : '') + '" onclick="MAQ_ENVIO.enviar(&quot;' + planId + '&quot;, this)" title="Manda a pasta do plano (XML + etiquetas) direto pro PC da seccionadora">Enviar pra máquina ➜</button>' +
    ' <span data-maq-plan="' + planId + '"></span>';
};

/* PUBLICAR O MONITOR NOVO (admin): a versão em scripts/maquina/ sobe com o
   subir.bat; quando ela é mais nova que a do banco, publica (migration 369) e
   o vigia da máquina (seccionadora e furadeira) instala em até 5 min. Só data (AAAA-MM-DD.N) decide. */
MAQ_ENVIO.publicaMonitor = async function (maq) {
  try {
    const sb = DATA.sb();
    const r = await fetch('../scripts/maquina/monitor-' + maq + '.ps1?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const txt = await r.text();
    const m = txt.match(/\$VERSAO\s*=\s*'([^']+)'/);
    if (!m) return;
    const chave = function (v) { const x = String(v || '').match(/^(\d{4}-\d{2}-\d{2})\.(\d+)/); return x ? x[1] + '.' + String(x[2]).padStart(4, '0') : ''; };
    const { data } = await sb.schema('erp').from('machine_software').select('version').eq('machine', maq).eq('active', true).order('created_at', { ascending: false }).limit(1);
    const atual = data && data[0] ? data[0].version : '';
    if (chave(m[1]) <= chave(atual)) return;
    const p = await sb.rpc('admin_publish_machine_software', { p_machine: maq, p_script: txt, p_notes: 'publicado pelo ERP (enviar pra maquina)' });
    if (!p.error) console.info('[maq-envio] monitor da ' + maq + ' publicado:', m[1], '(antes', atual + ')');
  } catch (e) { /* não é admin / sem rede: tenta na próxima */ }
};
setTimeout(async function () { await MAQ_ENVIO.publicaMonitor('seccionadora'); await MAQ_ENVIO.publicaMonitor('furadeira'); }, 8000);

/* ============================================================
   GERENCIAMENTO (17/12, 2ª parte) — painel "Planos na máquina" no topo de
   #/planos (ERP e PC da seccionadora) + travas.
   Matt: "pro operador não deletar, e não não saber ou ele querer cortar duas vezes".
   ============================================================ */
MAQ_ENVIO.carregaPainel = async function () {
  try {
    const erp = LOTES.erp();
    const desde = new Date(Date.now() - 14 * 86400000).toISOString();
    const { data, error } = await erp.from('machine_jobs')
      .select('id, plan_id, batch_id, folder_name, status, cut_status, sheets_cut, sheets_total, recut_n, alerts_n, alerts_seen_at, folder_state, sent_at, delivered_at, cut_started_at, cut_done_at, created_by_email, detail')
      .eq('machine', 'seccionadora').neq('status', 'cancelado').or('cut_status.neq.cortado,cut_done_at.gte.' + desde).order('created_at', { ascending: false }).limit(80);
    if (error) return null;
    const jobs = data || [];
    const ids = jobs.map(function (j) { return j.id; });
    let evs = [];
    if (ids.length) {
      const r = await erp.from('machine_job_events').select('job_id, at, tipo, alerta, detalhe').in('job_id', ids).order('at', { ascending: false }).limit(300);
      evs = r.data || [];
    }
    const bids = Array.from(new Set(jobs.map(function (j) { return j.batch_id; }).filter(Boolean)));
    const lotes = {};
    if (bids.length) { const b = await erp.from('batches').select('id, code').in('id', bids); (b.data || []).forEach(function (x) { lotes[x.id] = x.code; }); }
    jobs.forEach(function (j) { j._evs = evs.filter(function (e) { return e.job_id === j.id; }); j._lote = lotes[j.batch_id] || ''; });
    return jobs;
  } catch (e) { return null; }
};

MAQ_ENVIO.painelHtml = function (jobs) {
  if (!jobs || !jobs.length) return '';
  const esc = function (s) { return UI.esc(s == null ? '' : String(s)); };
  const ordem = { enviado: 0, montando: 0, na_maquina: 1, erro: 3 };
  const peso = function (j) { return j.status === 'na_maquina' ? (j.cut_status === 'cortando' ? 1 : j.cut_status === 'cortado' ? 4 : 2) : (ordem[j.status] || 0); };
  jobs = jobs.slice().sort(function (a, b) { return (Number(b.alerts_n) > 0) - (Number(a.alerts_n) > 0) || peso(a) - peso(b); });
  const nAlertas = jobs.filter(function (j) { return Number(j.alerts_n) > 0 && !j.alerts_seen_at; }).length;
  const linhas = jobs.map(function (j) {
    const pct = j.sheets_total ? Math.round(100 * Math.min(1, (j.sheets_cut || 0) / j.sheets_total)) : 0;
    const barra = j.status === 'na_maquina' && j.cut_status !== 'nao_iniciado'
      ? '<div style="background:#eee;border-radius:4px;height:6px;width:120px;margin-top:4px"><i style="display:block;height:6px;border-radius:4px;width:' + pct + '%;background:' + (j.cut_status === 'cortado' ? '#2f7d4f' : '#3a6ea5') + '"></i></div>' : '';
    const alertas = j._evs.filter(function (e) { return e.alerta; });
    const hist = j._evs.slice(0, 8).map(function (e) {
      return '<div class="erp-xs" style="' + (e.alerta ? 'color:#a3362e;font-weight:600' : 'color:#7c766c') + '">' + esc(MAQ_ENVIO._dt(e.at)) + ' · ' + esc(MAQ_ENVIO._evNome(e.tipo)) + (e.detalhe ? ' — ' + esc(e.detalhe) : '') + '</div>';
    }).join('');
    return '<tr' + (alertas.length && !j.alerts_seen_at ? ' style="background:#fff3f1"' : '') + '>' +
      '<td><a href="#/planos/' + j.plan_id + '"><b>' + esc(j.folder_name) + '</b></a><div class="erp-xs erp-muted">' + esc(j._lote) + (j.created_by_email ? ' · enviado por ' + esc(j.created_by_email.split('@')[0]) : '') + '</div></td>' +
      '<td>' + MAQ_ENVIO.selo(j) + barra + (j.batch_id && !/^Duplado/.test(j.folder_name) ? '<div style="margin-top:5px"><span data-fur-batch="' + j.batch_id + '"></span></div>' : '') + '</td>' +
      '<td class="erp-xs">' + (j.sent_at ? 'enviado ' + esc(MAQ_ENVIO._dt(j.sent_at)) : '') + (j.delivered_at ? '<br>recebido ' + esc(MAQ_ENVIO._dt(j.delivered_at)) : '') + (j.cut_started_at ? '<br>início corte ' + esc(MAQ_ENVIO._dt(j.cut_started_at)) : '') + (j.cut_done_at ? '<br>fim corte ' + esc(MAQ_ENVIO._dt(j.cut_done_at)) : '') + '</td>' +
      '<td>' + (hist || '<span class="erp-xs erp-muted">—</span>') +
        (alertas.length && !j.alerts_seen_at ? '<button class="erp-btn-ghost erp-btn-sm" onclick="MAQ_ENVIO.visto(&quot;' + j.id + '&quot;, this)">✓ visto</button>' : '') + '</td>' +
    '</tr>';
  }).join('');
  return '<div class="erp-card" id="maqpainel" style="margin-bottom:16px;' + (nAlertas ? 'border:2px solid #a3362e' : '') + '">' +
    '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><b style="font-size:16px">🪚 Planos na máquina</b>' +
      (nAlertas ? '<span class="erp-pill erp-pill-danger">⚠ ' + nAlertas + ' com alerta</span>' : '') +
      '<span class="erp-muted erp-xs">a máquina avisa sozinha: chapas cortadas, pasta apagada (ela grava de novo), corte repetido, plano cortado aberto de novo. Cortado 100% vai pra CUTTING\\_cortados.</span></div>' +
    '<table class="erp-table"><thead><tr><th>Pasta</th><th>Situação</th><th>Quando</th><th>Histórico</th></tr></thead><tbody>' + linhas + '</tbody></table></div>';
};

MAQ_ENVIO._evNome = function (t) {
  return ({ recebida: 'chegou na máquina', cortando: 'começou o corte', cortado: 'corte terminado', arquivada: 'pasta arquivada em _cortados',
    pasta_restaurada: 'PASTA APAGADA — gravada de novo', corte_repetido: 'CHAPA CORTADA DUAS VEZES', reaberto_cortado: 'PLANO JÁ CORTADO ABERTO DE NOVO',
    cancelado: 'cancelado', erro: 'erro' })[t] || t;
};

MAQ_ENVIO.visto = async function (jobId, btn) {
  try { await LOTES.erp().from('machine_jobs').update({ alerts_seen_at: new Date().toISOString() }).eq('id', jobId); } catch (e) { /* ok */ }
  MAQ_ENVIO._painelSig = ''; MAQ_ENVIO._tickPainel(true);
};

MAQ_ENVIO._painelSig = '';
MAQ_ENVIO._tickPainel = async function (forca) {
  if (location.hash !== '#/planos' || (document.hidden && !forca)) return;
  const jobs = await MAQ_ENVIO.carregaPainel();
  const sig = JSON.stringify((jobs || []).map(function (j) { return [j.id, j.status, j.cut_status, j.sheets_cut, j.alerts_n, j.alerts_seen_at, j._evs.length]; }));
  if (sig === MAQ_ENVIO._painelSig && !forca) return;
  MAQ_ENVIO._painelSig = sig;
  const el = document.getElementById('maqpainel');
  const novo = MAQ_ENVIO.painelHtml(jobs);
  if (el) { if (novo) el.outerHTML = novo; else el.remove(); }
  else if (novo && window.APP && APP.render) APP.render();
  MAQ_ENVIO.pintaFuradeira();
};
setInterval(MAQ_ENVIO._tickPainel, 15000);

(function () {
  if (typeof LOTES_UI === 'undefined') return;
  if (LOTES_UI.plansLoad && LOTES_UI.plansList) {
    const load = LOTES_UI.plansLoad, list = LOTES_UI.plansList;
    LOTES_UI.plansLoad = async function () {
      const [d, jobs] = await Promise.all([load.apply(this, arguments), MAQ_ENVIO.carregaPainel()]);
      d._maqJobs = jobs;
      return d;
    };
    LOTES_UI.plansList = function (params, d) {
      const html = list.apply(this, arguments);
      const p = MAQ_ENVIO.painelHtml(d && d._maqJobs);
      return p ? p + html : html;
    };
  }
  /* não apagar plano que está na máquina (ou já foi cortado por ela) sem saber */
  if (LOTES_UI.apagarPlano) {
    const apagar = LOTES_UI.apagarPlano;
    LOTES_UI.apagarPlano = async function (planId) {
      try {
        const { data } = await LOTES.erp().from('machine_jobs').select('folder_name, status, cut_status, sheets_cut, sheets_total').eq('plan_id', planId).in('status', ['enviado', 'na_maquina']).limit(1);
        const j = data && data[0];
        if (j) {
          const onde = j.status === 'enviado' ? 'foi ENVIADO pra máquina (ainda esperando)' : j.cut_status === 'cortado' ? 'JÁ FOI CORTADO na máquina' : j.cut_status === 'cortando' ? 'está SENDO CORTADO (' + (j.sheets_cut || 0) + ' de ' + (j.sheets_total || '?') + ' chapas)' : 'está NA MÁQUINA (pasta ' + j.folder_name + ')';
          if (prompt('ATENÇÃO: este plano ' + onde + '.\n\nApagar aqui não apaga a pasta da máquina. Pra apagar mesmo assim, digite APAGAR:') !== 'APAGAR') return;
        }
      } catch (e) { /* sem a 422 */ }
      return apagar.apply(this, arguments);
    };
  }
})();
