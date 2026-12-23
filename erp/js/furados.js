/* Legno ERP — PEÇA FURADA (23/12/2026)
 * Matt: "ao furar cada peça, já dê um apontamento no sistema de peça furada, assim
 * como temos no corte... controle do que já está furado e o que não está".
 *
 * Fonte: o próprio NcStudio (ProcessStatistic.db3), lido pelo monitor da furadeira
 * (2026-12-23.3) e mandado como erp.machine_events tipo 'furo':
 *   codigo|status|inicio|fim|furos      status Done = terminou; outro = parou no meio
 * Ninguém aponta nada à mão. Sem migration: a peça é o código da etiqueta (PC-…).
 *
 * O que TEM que furar = os .ban do último envio pra furadeira; lote que não foi
 * enviado direto: botão "ver o que falta" calcula na hora (MAQ_ENVIO.arquivosFuracao).
 * Só leitura. Carrega depois de screens-lotes, furacao-lote, promob-ban e maquina-envio.
 */
const FURADOS = { DIAS: 60, _t: 0, _v: null, _prec: {}, _aberto: {} };

FURADOS.ler = function (linhas) {   // eventos -> { codigo: { ok, parou, fim } }
  const v = {};
  (linhas || []).forEach(function (e) {
    const p = String(e.detalhe || '').split('|'); if (!/^PC-\d+$/.test(p[0])) return;
    const x = v[p[0]] = v[p[0]] || { ok: 0, parou: 0, fim: null };
    if (p[1] === 'Done') { x.ok += 1; x.fim = e.event_at; } else { x.parou += 1; x.parouEm = e.event_at; }
  });
  return v;
};
FURADOS.todas = async function () {
  if (FURADOS._v && Date.now() - FURADOS._t < 20000) return FURADOS._v;
  const desde = new Date(Date.now() - FURADOS.DIAS * 86400000).toISOString(), out = [];
  for (let de = 0; de < 40000; de += 1000) {
    const r = await LOTES.erp().from('machine_events').select('id, event_at, detalhe').eq('machine', 'furadeira').eq('tipo', 'furo').gte('event_at', desde)
      .order('event_at', { ascending: true }).order('id', { ascending: true }).range(de, de + 999);
    if (r.error) throw r.error;
    out.push.apply(out, r.data || []);
    if (!r.data || r.data.length < 1000) break;
  }
  FURADOS._v = FURADOS.ler(out); FURADOS._t = Date.now();
  return FURADOS._v;
};
// códigos (sem .ban) que o lote precisa furar, do último envio pra furadeira
FURADOS.precisa = async function (batchId) {
  if (FURADOS._prec[batchId]) return FURADOS._prec[batchId];
  const erp = LOTES.erp();
  const j = await erp.from('machine_jobs').select('id').eq('machine', 'furadeira').eq('batch_id', batchId).in('status', ['enviado', 'na_maquina']).order('created_at', { ascending: false }).limit(1);
  if (j.error || !j.data || !j.data.length) return null;
  const nomes = [];
  for (let de = 0; ; de += 1000) {
    const r = await erp.from('machine_job_files').select('name').eq('job_id', j.data[0].id).order('name').range(de, de + 999);
    if (r.error) return null;
    r.data.forEach(function (f) { nomes.push(f.name.replace(/\.ban$/i, '')); });
    if (r.data.length < 1000) break;
  }
  return nomes.length ? { codigos: nomes, job: j.data[0].id } : null;   // não guarda: pode sair envio novo
};
FURADOS.resumo = function (codigos, v) {
  const r = { total: codigos.length, ok: [], falta: [], parou: [], duas: [], semCod: [] };
  codigos.forEach(function (c) {
    if (!/^PC-\d+$/.test(c)) { r.semCod.push(c); return; }
    const x = v[c];
    if (x && x.ok) { r.ok.push(c); if (x.ok > 1) r.duas.push(c); }
    else { r.falta.push(c); if (x) r.parou.push(c); }
  });
  return r;
};

/* ---------- quadro na tela do lote ---------- */
FURADOS.html = function (batchId, prec, pecas, v) {
  const esc = UI.esc, hora = function (t) { return t ? MAQ_ENVIO._dt(t) : ''; };
  const doLote = pecas.filter(function (p) { return v[p.piece_code] && v[p.piece_code].ok; }).length;
  if (!prec) {
    return '<div class="erp-card" style="margin-bottom:16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><b>Furação</b>' +
      '<span>' + doLote + ' peça(s) deste lote já furada(s)</span>' +
      '<button type="button" class="erp-btn-secondary erp-btn-sm" onclick="FURADOS.calcula(&quot;' + batchId + '&quot;, this)">Ver o que falta furar</button>' +
      '<span class="erp-muted erp-xs">lote que não foi enviado direto pra furadeira: a conta demora alguns segundos</span></div>';
  }
  const r = FURADOS.resumo(prec.codigos, v), n = r.ok.length, tot = r.total - r.semCod.length, pct = tot ? Math.round(100 * n / tot) : 0, ab = FURADOS._aberto[batchId];
  const info = {}; pecas.forEach(function (p) { info[p.piece_code] = p; });
  const linha = function (c, extra) {
    const p = info[c] || {};
    return '<tr><td class="erp-mono">' + esc(c) + '</td><td>' + esc(p.module_name || '') + '</td><td>' + esc(p.reference || '') + '</td><td>' +
      (p.w_mm ? Math.round(p.w_mm) + ' × ' + Math.round(p.h_mm) : '') + '</td><td>' + extra + '</td></tr>';
  };
  const falta = r.falta.map(function (c) { return linha(c, r.parou.indexOf(c) >= 0 ? '<span class="erp-pill erp-pill-danger">parou no meio ' + esc(hora(v[c].parouEm)) + '</span>' : '<span class="erp-pill erp-pill-warn">falta furar</span>'); }).join('');
  const feitas = r.ok.map(function (c) { return linha(c, '<span class="erp-pill erp-pill-ok">✓ ' + esc(hora(v[c].fim)) + '</span>' + (v[c].ok > 1 ? ' <span class="erp-pill erp-pill-danger">furada ' + v[c].ok + ' vezes</span>' : '')); }).join('');
  return '<div class="erp-card" style="margin-bottom:16px"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><b>Furação</b>' +
    '<span class="erp-strong">' + n + ' de ' + tot + ' furadas</span>' +
    '<span style="background:#e6e3de;border-radius:5px;height:9px;width:180px;display:inline-block"><i style="display:block;height:9px;border-radius:5px;width:' + pct + '%;background:' + (n === tot ? '#2f7d4f' : '#3a6ea5') + '"></i></span>' +
    (n === tot && tot ? '<span class="erp-pill erp-pill-ok">✓ tudo furado</span>' : '<span>faltam ' + r.falta.length + '</span>') +
    (r.parou.length ? '<span class="erp-pill erp-pill-danger">' + r.parou.length + ' parou no meio</span>' : '') +
    (r.duas.length ? '<span class="erp-pill erp-pill-warn">' + r.duas.length + ' furada(s) 2+ vezes</span>' : '') +
    (r.semCod.length ? '<span class="erp-muted erp-xs">' + r.semCod.length + ' sem etiqueta: não dá pra acompanhar</span>' : '') +
    '<button type="button" class="erp-btn-ghost erp-btn-sm" onclick="FURADOS.abre(&quot;' + batchId + '&quot;)">' + (ab ? 'Esconder lista ▴' : 'Ver peças ▾') + '</button></div>' +
    (ab ? '<div style="max-height:420px;overflow:auto;margin-top:10px"><table class="erp-table"><thead><tr><th>Etiqueta</th><th>Módulo</th><th>Peça</th><th>Medida</th><th>Furação</th></tr></thead><tbody>' + falta + feitas + '</tbody></table></div>' : '') + '</div>';
};
FURADOS.abre = function (id) { FURADOS._aberto[id] = !FURADOS._aberto[id]; FURADOS.pintaLote(); };
FURADOS.calcula = async function (batchId, btn) {
  const trava = UI.trava('Vendo o que falta furar', [{ k: 'c', label: 'Calculando a furação do lote', peso: 1, seg: 30 }]);
  trava.etapa('c'); if (btn) btn.disabled = true;
  try {
    const a = await MAQ_ENVIO.arquivosFuracao(batchId);
    FURADOS._prec[batchId] = { codigos: a.files.map(function (f) { return f.name.replace(/\.ban$/i, ''); }) };
    FURADOS._aberto[batchId] = true;
    trava.fim();
    if (!a.files.length) alert('Este lote não tem peça pra furar.');
  } catch (e) { trava.fim(); alert('Não consegui calcular: ' + ((e && e.message) || e)); }
  if (btn) btn.disabled = false;
  FURADOS.pintaLote();
};
FURADOS.pintaLote = async function () {
  const el = document.querySelector('[data-furados-b]'); if (!el) return;
  const id = el.getAttribute('data-furados-b');
  try {
    const x = await Promise.all([FURADOS.todas(), FURADOS.precisa(id), MAQ_ENVIO._pecasDoLote(id)]);
    if (!x[2].planos) { el.innerHTML = ''; return; }
    if (!el.isConnected) return;
    const h = FURADOS.html(id, x[1], x[2].pecas, x[0]);
    if (el._h !== h) { const s = el.querySelector('div[style*="overflow"]'), y = s ? s.scrollTop : 0; el.innerHTML = h; el._h = h; const s2 = el.querySelector('div[style*="overflow"]'); if (s2) s2.scrollTop = y; }
  } catch (e) { console.warn('[furados]', e); }
};

/* ---------- coluna Furar da lista de lotes: "12 furadas" embaixo do número ---------- */
FURADOS.pintaLista = async function () {
  const els = Array.prototype.slice.call(document.querySelectorAll('[data-fu-b]')); if (!els.length) return;
  try {
    const v = await FURADOS.todas(), cods = Object.keys(v).filter(function (c) { return v[c].ok; }), erp = LOTES.erp();
    if (!FURADOS._deLote) FURADOS._deLote = {};
    const nov = cods.filter(function (c) { return !(c in FURADOS._deLote); }), pecas = [];
    for (let i = 0; i < nov.length; i += 200) {
      const r = await erp.from('cut_plan_pieces').select('piece_code, plan_id').in('piece_code', nov.slice(i, i + 200)).limit(1000);
      if (r.error) throw r.error;
      pecas.push.apply(pecas, r.data || []);
    }
    const pids = Array.from(new Set(pecas.map(function (p) { return p.plan_id; }))), lote = {};
    for (let i = 0; i < pids.length; i += 100) {
      const r = await erp.from('cut_plans').select('id, batch_id').in('id', pids.slice(i, i + 100));
      if (r.error) throw r.error;
      (r.data || []).forEach(function (p) { lote[p.id] = p.batch_id; });
    }
    nov.forEach(function (c) { FURADOS._deLote[c] = null; });
    pecas.forEach(function (p) { FURADOS._deLote[p.piece_code] = lote[p.plan_id] || null; });
    const n = {}; cods.forEach(function (c) { const b = FURADOS._deLote[c]; if (b) n[b] = (n[b] || 0) + 1; });
    els.forEach(function (el) {
      // sem "✓ completo" aqui: o número de cima é do plano mais novo e pode estar velho; quem diz se falta é a tela do lote
      const q = n[el.getAttribute('data-fu-b')] || 0;
      let s = el.querySelector('.fu-feitas'); if (!q) { if (s) s.remove(); return; }
      if (!s) { s = document.createElement('div'); s.className = 'fu-feitas erp-xs'; el.appendChild(s); }
      s.style.cssText = 'white-space:nowrap;color:#3a6ea5';
      s.textContent = q + ' furadas'; s.title = 'Peças que a furadeira já terminou (direto da máquina)';
    });
  } catch (e) { console.warn('[furados] lista', e); }
};
(function () {
  if (typeof LOTES_UI === 'undefined' || !LOTES_UI._llFurar) return;
  const o = LOTES_UI._llFurar;
  LOTES_UI._llFurar = async function () { const r = await o.apply(this, arguments); FURADOS.pintaLista(); return r; };
})();
setInterval(function () { if (!document.hidden) { FURADOS.pintaLote(); FURADOS.pintaLista(); } }, 30000);
window.addEventListener('hashchange', function () { setTimeout(FURADOS.pintaLote, 1200); });
/* a tela do lote desenha depois de ler o banco: procura o lugar até achar */
setInterval(function () { const el = document.querySelector('[data-furados-b]'); if (el && !el._visto) { el._visto = true; FURADOS.pintaLote(); } }, 1000);
