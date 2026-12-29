/* Legno ERP — IMPRESSORA DE ETIQUETAS (29/12/2026)   #/impressora-etiquetas
 *
 * Matt: "vou conectar uma impressora no escritório, sempre ligada, sempre com
 * etiqueta, pra imprimir etiqueta rasurada ou faltante" (pedido pelo app do celular,
 * erp/js/celular-etiqueta.js → erp.print_jobs, impressora 'etiquetas').
 *
 * Esta tela fica aberta no computador da impressora. Com ?auto=1 (o atalho
 * scripts/maquina/impressora-etiquetas.bat abre assim, ESCONDIDA e junto com o
 * Windows, com o Chrome em --kiosk-printing) ela pega a fila a cada 3 s e imprime sem perguntar nada.
 * Sem ?auto=1 só mostra a fila. Funciona com qualquer impressora instalada no
 * Windows. 'impresso' = o Windows recebeu; o Chrome não diz se o papel saiu.
 */
const ESTETQ = { _t0: Date.now(), _t: null, _ocup: false, _planos: {} };
ESTETQ.ck = function (r) { if (r.error) throw r.error; return r.data || []; };
ESTETQ.erp = function () { return LOTES.erp(); };
ESTETQ.naTela = function () { return (location.hash || '').split('?')[0] === '#/impressora-etiquetas'; };
ESTETQ.auto = function () { return ESTETQ.naTela() && /[?&]auto=1/.test(location.hash); };

ESTETQ.load = async function () {
  const erp = ESTETQ.erp();
  const p = ESTETQ.ck(await erp.from('print_printers').select('id').eq('id', 'etiquetas').limit(1));
  if (!p.length) { const i = await erp.from('print_printers').insert({ id: 'etiquetas', machine: 'escritorio', name: 'Etiquetas do escritório', ip: 'local', updated_at: '2000-01-01T00:00:00Z' }); if (i.error && i.error.code !== '23505') throw i.error; }
  return ESTETQ.lista();
};
ESTETQ.lista = async function () {
  return ESTETQ.ck(await ESTETQ.erp().from('print_jobs').select('id, title, status, detail, created_at, printed_at').eq('printer', 'etiquetas').neq('status', 'cancelado').order('seq', { ascending: false }).limit(40));
};
ESTETQ.render = function (params, l) {
  const cfg = /[?&]config=1/.test(location.hash);
  const parada = ESTETQ.auto() ? '' : '<div class="erp-alert" style="background:#a33;color:#fff;font-weight:700;font-size:18px;padding:14px;border-radius:8px;margin:8px 0">ESTA JANELA NÃO IMPRIME SOZINHA. Os pedidos do celular ficam esperando. <button style="margin-left:10px" onclick="ESTETQ.liga()">Ligar aqui agora</button></div>';
  return UI.head('Impressora de etiquetas', ESTETQ.auto() ? 'Ligada. Deixe esta janela aberta: a etiqueta pedida no celular sai sozinha.'
      : cfg ? 'Primeira vez neste computador: imprima o teste e escolha a impressora de etiquetas, papel 3 × 2 pol, margens "Nenhuma". Saiu certo, feche esta janela.'
      : 'Só consulta. Pra imprimir sozinho, abra pelo atalho "impressora-etiquetas" no computador da impressora.',
    '<button onclick="ESTETQ.teste()">Imprimir teste</button>') + '<div id="estetq-av" class="erp-alert" style="display:none;color:#a33;font-weight:700;margin:8px 0"></div>' + parada + '<div id="estetq">' + ESTETQ.tabela(l) + '</div>';
};
ESTETQ.tabela = function (l) {
  const st = { fila: ['na fila', 'erp-pill-warn'], imprimindo: ['imprimindo', 'erp-pill-warn'], impresso: ['mandada', 'erp-pill-ok'], erro: ['não saiu', 'erp-pill-danger'], montando: ['montando', 'erp-pill-warn'] };
  if (!l.length) return '<div class="erp-empty">Nenhuma etiqueta pedida ainda.</div>';
  return '<table class="erp-table"><thead><tr><th>Etiqueta</th><th>Pedida</th><th>Situação</th><th></th></tr></thead><tbody>' + l.map(function (j) {
    const s = st[j.status] || [j.status, ''];
    return '<tr><td class="erp-mono">' + UI.esc(j.title) + '</td><td>' + UI.esc(MAQ_ENVIO._dt(j.created_at)) + '</td><td>' + UI.pill(s[0], s[1]) + (j.detail ? ' <span class="erp-muted erp-xs">' + UI.esc(j.detail) + '</span>' : '') + '</td><td>' +
      (j.status === 'fila' ? '<button class="erp-btn-secondary erp-btn-sm" onclick="ESTETQ.muda(&quot;' + j.id + '&quot;,&quot;cancelado&quot;)">Tirar</button>' : j.status === 'imprimindo' ? '' : '<button class="erp-btn-secondary erp-btn-sm" onclick="ESTETQ.muda(&quot;' + j.id + '&quot;,&quot;fila&quot;)">Imprimir de novo</button>') + '</td></tr>';
  }).join('') + '</tbody></table>';
};
ESTETQ.liga = function () { history.replaceState(null, '', '#/impressora-etiquetas?auto=1'); location.reload(); };   // sem o atalho o Chrome pergunta a impressora a cada etiqueta
ESTETQ.aviso = function (t) { const el = document.getElementById('estetq-av'); if (el && el.textContent !== t) { el.textContent = t; el.style.display = t ? '' : 'none'; } };
ESTETQ.muda = async function (id, st) {
  const r = await ESTETQ.erp().from('print_jobs').update({ status: st, detail: null }).eq('id', id);
  if (r.error) alert(r.error.message); ESTETQ.pinta();
};
ESTETQ.pinta = async function () {
  try { const h = ESTETQ.tabela(await ESTETQ.lista()), el = document.getElementById('estetq'); if (el && el._h !== h) { el.innerHTML = h; el._h = h; } } catch (e) { console.warn('[etiquetas]', e); }
};
ESTETQ.after = function () {
  clearInterval(ESTETQ._t); clearInterval(ESTETQ._tb);
  ESTETQ._tb = setInterval(ESTETQ.batida, 25000); ESTETQ.batida();
  ESTETQ._t = setInterval(ESTETQ.passo, 3000);
  ESTETQ.retoma().then(ESTETQ.passo, ESTETQ.passo);
};
/* Ficou no meio quando a tela fechou: se nem chegou na impressora, volta pra fila sozinha;
   se já tinha ido pra impressão, não repete (pode ter saído) e diz isso. */
ESTETQ.retoma = async function () {
  if (!ESTETQ.auto()) return;
  const erp = ESTETQ.erp(), l = ESTETQ.ck(await erp.from('print_jobs').select('id, detail').eq('printer', 'etiquetas').eq('status', 'imprimindo'));
  for (const j of l) ESTETQ.ck(await erp.from('print_jobs').update(j.detail === ESTETQ.NA_IMP ? { status: 'erro', detail: 'a tela fechou com a etiqueta já na impressão; veja se saiu' } : { status: 'fila', detail: null }).eq('id', j.id).eq('status', 'imprimindo'));
};
ESTETQ.NA_IMP = 'indo pra impressora';
/* sinal de vida separado da fila: etiqueta demorada não faz o celular dizer "desligada" */
ESTETQ.batida = async function () {
  if (!ESTETQ.naTela()) { clearInterval(ESTETQ._tb); return; }
  if (!ESTETQ.auto()) return;
  if (Date.now() - ESTETQ._t0 > 4 * 3600000 && !ESTETQ._ocup) { location.reload(); return; }   // roda escondida: a cada 4 h pega a versão nova sozinha
  try { ESTETQ.ck(await ESTETQ.erp().from('print_printers').update({ updated_at: new Date().toISOString() }).eq('id', 'etiquetas')); }
  catch (e) { console.warn('[etiquetas] sinal', e); ESTETQ.aviso('Sem ligação com o sistema: ' + String((e && e.message) || e)); }
};
ESTETQ.limite = function (p, seg, msg) { return Promise.race([p, new Promise(function (x, ruim) { setTimeout(function () { ruim(new Error(msg)); }, seg * 1000); })]); };
/* Bolinha F: a lista do que já foi mandado pra furadeira responde na hora. A conta completa
   (a de Etiquetas do ERP) leva minutos em lote grande e travava a etiqueta (29/12, 1º uso). */
ESTETQ.furacao = async function (plan) {
  const pr = typeof FURADOS !== 'undefined' ? await FURADOS.precisa(plan.batch_id) : null;
  if (pr) {
    const tem = new Set(pr.codigos);
    if (plan._pieces.some(function (p) { return tem.has(p.piece_code); })) { plan._pieces.forEach(function (p) { p._furado = tem.has(p.piece_code); }); return; }
  }
  await FURACAO_LOTE.marcarPecasFuradas(plan.batch_id, plan._pieces);
};
ESTETQ.passo = async function () {
  if (!ESTETQ.naTela()) { clearInterval(ESTETQ._t); return; }
  if (ESTETQ._ocup) return; ESTETQ._ocup = true;
  try {
    const erp = ESTETQ.erp();
    if (ESTETQ.auto()) {
      const f = ESTETQ.ck(await erp.from('print_jobs').select('id, title, plan_id').eq('printer', 'etiquetas').eq('status', 'fila').order('seq').limit(10));
      for (const j of f) {
        const u = ESTETQ.ck(await erp.from('print_jobs').update({ status: 'imprimindo', started_at: new Date().toISOString(), detail: 'montando a etiqueta' }).eq('id', j.id).eq('status', 'fila').select('id'));
        if (!u.length) continue;   // outra janela pegou
        let fim = { status: 'impresso', printed_at: new Date().toISOString(), detail: null };
        await ESTETQ.pinta();
        try {
          const e = await ESTETQ.limite(ESTETQ.svg(j), 60, 'demorou demais pra montar a etiqueta; tente de novo');
          await erp.from('print_jobs').update({ detail: ESTETQ.NA_IMP }).eq('id', j.id);
          await ESTETQ.imprime(e.svg); if (e.aviso) fim.detail = e.aviso; }
        catch (e) { console.error('[etiquetas]', j.title, e); fim = { status: 'erro', detail: String((e && e.message) || e).slice(0, 300) }; }
        ESTETQ.ck(await erp.from('print_jobs').update(fim).eq('id', j.id));
      }
    }
    await ESTETQ.pinta();
    ESTETQ.aviso('');
  } catch (e) { console.warn('[etiquetas]', e); ESTETQ.aviso('Sem ligação com o sistema: ' + String((e && e.message) || e)); }
  finally { ESTETQ._ocup = false; }
};
/* mesmo desenho e mesma numeração da etiqueta que a seccionadora imprimiu */
ESTETQ.svg = async function (j) {
  let c = ESTETQ._planos[j.plan_id];
  if (!c || Date.now() - c.t > 600000) {
    const plan = await LOTES.plan(j.plan_id); if (!plan) throw new Error('o plano desta etiqueta foi apagado');
    let aviso = '';
    try { await ESTETQ.limite(ESTETQ.furacao(plan), 25, 'conta da furação passou de 25 s'); } catch (e) { console.error('[etiquetas] furação', e); aviso = 'saiu sem conferir o F de furação'; }
    c = { t: aviso ? 0 : Date.now(), plan: plan, num: MAQUINA_EXPORT._numerarPecas(plan), chapa: LOTES.sheetMachineNo(plan), aviso: aviso };
    ESTETQ._planos = {}; ESTETQ._planos[j.plan_id] = c;
  }
  const p = c.plan._pieces.find(function (x) { return x.piece_code === j.title; }); if (!p) throw new Error('etiqueta ' + j.title + ' não está mais no plano');
  return { svg: MAQUINA_EXPORT.opsToSvg(MAQUINA_EXPORT._buildLabelOps(p, c.num[p.id], c.chapa[p.sheet_id] ? c.chapa[p.sheet_id].n : null)), aviso: c.aviso };
};
ESTETQ.imprime = function (svg) {
  // Zebra GK420d (térmica direta, 203 dpi) só tem preto: cinza sai pontilhado e fraco. Tudo que não é branco vira preto.
  svg = svg.replace(/fill="rgb\((\d+),(\d+),(\d+)\)"/g, function (t, r, g, b) { return Number(r) + Number(g) + Number(b) > 700 ? 'fill="#fff"' : 'fill="#000"'; });
  return new Promise(function (ok, ruim) {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:-2000px;top:0;width:3in;height:2in;border:0';
    f.onload = function () {
      const w = f.contentWindow;
      setTimeout(function () {
        try { w.focus(); w.print(); } catch (e) { f.remove(); ruim(e); return; }
        setTimeout(function () { f.remove(); ok(); }, 1500);
      }, 150);
    };
    f.srcdoc = '<!DOCTYPE html><html><head><title>Etiqueta</title><style>@page{size:3in 2in;margin:0}html,body{margin:0;padding:0}svg{display:block;width:3in;height:1.99in}</style></head><body>' + svg + '</body></html>';
    document.body.appendChild(f);
  });
};
ESTETQ.teste = function () {
  return ESTETQ.imprime('<svg viewBox="0 0 76.2 50.8" xmlns="http://www.w3.org/2000/svg"><rect x="1" y="1" width="74.2" height="48.8" fill="none" stroke="#000" stroke-width=".6"/><text x="38" y="23" font-size="8" font-family="Arial" font-weight="700" text-anchor="middle">TESTE</text><text x="38" y="32" font-size="4" font-family="Arial" text-anchor="middle">a borda tem que aparecer inteira</text></svg>')
    .catch(function (e) { alert('Não imprimiu: ' + e.message); });
};
