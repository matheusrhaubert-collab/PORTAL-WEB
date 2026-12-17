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
  return String(nome).replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
};

MAQ_ENVIO.enviar = async function (planId, btn) {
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

  const texto = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }
  const trava = (typeof UI !== 'undefined' && UI.trava) ? UI.trava('Enviando pra máquina', [
    { k: 'ler', label: 'Lendo o plano', peso: 1, seg: 3 },
    { k: 'furo', label: 'Peças que vão pra furadeira', peso: 3, seg: 15 },
    { k: 'montar', label: 'XML e etiquetas', peso: 3, seg: 10 },
    { k: 'subir', label: 'Mandando pra máquina', peso: 3, seg: 15 }
  ]) : { etapa: function () {}, msg: function () {}, fim: function () {} };
  let jobId = null;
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
    const files = MAQUINA_EXPORT._montarArquivos(plan);
    const pasta = MAQ_ENVIO._nomePasta(plan);
    try { if (typeof LOTES_UI !== 'undefined' && LOTES_UI._marcaEtiquetas) LOTES_UI._marcaEtiquetas(planId); } catch (e) { /* ok */ }

    trava.etapa('subir');
    let email = null;
    try { const u = await DATA.sb().auth.getUser(); email = u && u.data && u.data.user ? u.data.user.email : null; } catch (e) { /* ok */ }
    const ins = await erp.from('machine_jobs').insert({ machine: 'seccionadora', plan_id: planId, batch_id: plan.batch_id, folder_name: pasta, n_files: files.length, status: 'montando', created_by_email: email }).select('id').single();
    if (ins.error) throw ins.error;
    jobId = ins.data.id;
    const linhas = files.map(function (f) { return { job_id: jobId, name: f.name, data_b64: MAQ_ENVIO._b64(f.data) }; });
    for (let i = 0; i < linhas.length; i += 60) {
      trava.msg('mandando arquivos ' + Math.min(i + 60, linhas.length) + ' de ' + linhas.length + '…');
      const r = await erp.from('machine_job_files').insert(linhas.slice(i, i + 60));
      if (r.error) throw r.error;
    }
    const up = await erp.from('machine_jobs').update({ status: 'enviado', sent_at: new Date().toISOString() }).eq('id', jobId);
    if (up.error) throw up.error;
    delete MAQ_ENVIO._cache[planId];
    MAQ_ENVIO.pinta(true);
  } catch (err) {
    console.error('[maq-envio]', err);
    if (jobId) { try { await erp.from('machine_jobs').update({ status: 'erro', detail: String((err && err.message) || err).slice(0, 500) }).eq('id', jobId); } catch (e) { /* ok */ } }
    const msg = (err && err.message) || String(err);
    alert('Não enviou: ' + (/machine_job/.test(msg) ? 'falta rodar a migration 422 no Supabase.' : msg));
  } finally {
    trava.fim();
    if (btn) { btn.disabled = false; btn.textContent = texto; }
  }
};

MAQ_ENVIO._dt = function (iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  const p = function (n) { return String(n).padStart(2, '0'); };
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
};

MAQ_ENVIO.selo = function (job) {
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  if (!job) return '';
  if (job.status === 'na_maquina') return '<span class="erp-pill erp-pill-ok" title="' + esc((job.dest_path || '') + ' · ' + job.folder_name) + '">✓ Na máquina ' + esc(MAQ_ENVIO._dt(job.delivered_at)) + '</span>';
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
    const { data, error } = await LOTES.erp().from('machine_jobs').select('id, plan_id, status, folder_name, dest_path, detail, sent_at, delivered_at, created_at').in('plan_id', ids).neq('status', 'cancelado').order('created_at', { ascending: false });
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
   o vigia da seccionadora instala em até 5 min. Só data (AAAA-MM-DD.N) decide. */
MAQ_ENVIO.publicaMonitor = async function () {
  try {
    const sb = DATA.sb();
    const r = await fetch('../scripts/maquina/monitor-seccionadora.ps1?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const txt = await r.text();
    const m = txt.match(/\$VERSAO\s*=\s*'([^']+)'/);
    if (!m) return;
    const chave = function (v) { const x = String(v || '').match(/^(\d{4}-\d{2}-\d{2})\.(\d+)/); return x ? x[1] + '.' + String(x[2]).padStart(4, '0') : ''; };
    const { data } = await sb.schema('erp').from('machine_software').select('version').eq('machine', 'seccionadora').eq('active', true).order('created_at', { ascending: false }).limit(1);
    const atual = data && data[0] ? data[0].version : '';
    if (chave(m[1]) <= chave(atual)) return;
    const p = await sb.rpc('admin_publish_machine_software', { p_machine: 'seccionadora', p_script: txt, p_notes: 'publicado pelo ERP (enviar pra maquina)' });
    if (!p.error) console.info('[maq-envio] monitor da seccionadora publicado:', m[1], '(antes', atual + ')');
  } catch (e) { /* não é admin / sem rede: tenta na próxima */ }
};
setTimeout(MAQ_ENVIO.publicaMonitor, 8000);
