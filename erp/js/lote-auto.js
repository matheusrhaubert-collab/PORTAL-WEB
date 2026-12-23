/* ============================================================
   LOTE AUTOMÁTICO POR INVOICE — 23/12/2026, migration 433
   ============================================================
   Matt: pedido liberado entra em lote sozinho, um lote por INVOICE, só quando
   TODOS os pedidos dela estão liberados. Nome = loja - cliente. Fila por ordem
   de chegada (a Programação Master põe lote novo no fim).

   A regra inteira está no banco (erp.auto_lote_grupos). Aqui: a cada 1 min, em
   qualquer tela do ERP, explode as peças do grupo pronto (mesma conta do Novo
   lote, só leitura) e chama erp.auto_lote_cria, que confere tudo de novo e grava
   lote + pedidos + peças numa transação só. Precisa de algum ERP aberto.
   NÃO roda no celular.html (lá não tem o pricing.js, que decide o veio).
   Carregar depois de screens-lotes/screens-programacao e ANTES do app.js. */
const LOTE_AUTO = { _erros: {}, _roda: false, _pausa: 0 };

LOTE_AUTO.grupos = async function () {
  const r = await LOTES.erp().rpc('auto_lote_grupos');
  if (r.error) throw r.error;
  return r.data || [];
};
LOTE_AUTO.semMigration = function (e) { return /auto_lote_grupos|schema cache|PGRST202/i.test(((e && e.message) || '') + ((e && e.code) || '')); };

/* Um pedido por vez: a consulta do Supabase corta em 1000 linhas e uma invoice
   grande passaria disso calada. Depois refaz a ordem da lista inteira. */
LOTE_AUTO.pecas = async function (ids) {
  let rows = [];
  for (const id of ids) rows = rows.concat(await LOTES.explodeOrders([id]) || []);
  rows.sort(function (a, b) {
    return String(a.color_name || '').localeCompare(String(b.color_name || '')) ||
      (a.espessura_mm - b.espessura_mm) ||
      String(a.module_name).localeCompare(String(b.module_name)) ||
      String(a.reference).localeCompare(String(b.reference));
  });
  rows.forEach(function (r, i) { r.sort_order = i; });
  return rows;
};

LOTE_AUTO.roda = async function () {
  if (LOTE_AUTO._roda || Date.now() < LOTE_AUTO._pausa || typeof DATA === 'undefined' || !DATA.user || !DATA.isEquipe) return;
  LOTE_AUTO._roda = true;
  const feitos = [];
  try {
    const prontos = (await LOTE_AUTO.grupos()).filter(function (g) { return g.estado === 'pronto'; });   // já vem por ordem de chegada
    for (const g of prontos) {
      try {
        const r = await LOTES.erp().rpc('auto_lote_cria', { p_chave: g.chave, p_orders: g.order_ids, p_pieces: await LOTE_AUTO.pecas(g.order_ids) });
        if (r.error) throw r.error;
        delete LOTE_AUTO._erros[g.chave];
        if (r.data) feitos.push(r.data);
      } catch (e) {
        LOTE_AUTO._erros[g.chave] = (e && e.message) || String(e);
        console.warn('[lote automático]', g.nome, e);
      }
    }
  } catch (e) {
    if (LOTE_AUTO.semMigration(e)) LOTE_AUTO._pausa = Date.now() + 10 * 60000;   // sem a 433: tenta de novo em 10 min
    console.warn('[lote automático]', e);
  } finally { LOTE_AUTO._roda = false; }
  feitos.forEach(function (b) {
    if (typeof PROG !== 'undefined') PROG.prever(b.id).catch(function (e) { console.warn('[programacao] previsão', e); });
  });
  const foco = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (feitos.length && location.hash === '#/lotes' && !foco && typeof APP !== 'undefined') APP.render();
  else if (/^#\/lotes(\/novo)?$/.test(location.hash)) LOTE_AUTO.faixa();
};

/* ---- Quem está esperando (Lotes e Novo lote) ---- */
LOTE_AUTO.faixa = async function () {
  if (!document.getElementById('la-faixa')) return;
  let gs;
  try { gs = await LOTE_AUTO.grupos(); }
  catch (e) { gs = null; if (!LOTE_AUTO.semMigration(e)) console.warn('[lote automático]', e); }
  const el = document.getElementById('la-faixa'); if (!el) return;
  if (gs === null) { el.innerHTML = '<div class="erp-note">Lote automático desligado: falta rodar a migration 433 no Supabase.</div>'; return; }
  if (!gs.length) { el.innerHTML = ''; return; }
  el.innerHTML = '<div class="erp-panel" style="padding:12px 16px;margin-bottom:14px"><div class="erp-strong" style="margin-bottom:6px">Liberados aguardando lote</div>' +
    gs.map(function (g) {
      const erro = g.estado === 'pronto' && LOTE_AUTO._erros[g.chave];
      const st = erro ? UI.pill('não entrou', 'erp-pill-danger') : g.estado === 'manual' ? UI.pill('manual', 'erp-pill-neutral') : UI.pill('aguardando', 'erp-pill-warn');
      return '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:5px 0;border-top:1px solid var(--border)">' + st +
        '<span class="erp-strong">' + UI.esc(g.nome || '—') + '</span>' +
        '<span class="erp-muted erp-small">' + (g.invoice ? 'invoice ' + UI.esc(g.invoice) + ' · ' : '') + 'pedido' + (g.pedidos.length > 1 ? 's ' : ' ') +
          g.pedidos.map(function (p) { return UI.esc(String(p.n == null ? '?' : p.n).padStart(5, '0')); }).join(', ') + '</span>' +
        '<span class="erp-small">' + UI.esc(erro || g.motivo || 'Entra no lote em instantes') + '</span>' +
        (g.estado === 'manual' ? '<button type="button" class="erp-btn-secondary erp-btn-sm" data-la-volta="' + g.order_ids.join(',') + '">Devolver pro automático</button>' : '') +
      '</div>';
    }).join('') + '</div>';
};
document.addEventListener('click', async function (e) {
  const b = e.target.closest && e.target.closest('[data-la-volta]'); if (!b) return;
  b.disabled = true;
  const r = await LOTES.erp().rpc('auto_lote_devolve', { p_orders: b.getAttribute('data-la-volta').split(',') });
  if (r.error) { b.disabled = false; alert(LOTES.explainError(r.error)); return; }
  LOTE_AUTO.faixa();
});

/* ---- Registro do lote (só consulta) ---- */
LOTE_AUTO.hora = function (iso) {
  if (!iso) return '—';
  const d = new Date(iso), p = function (n) { return String(n).padStart(2, '0'); };
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
};
LOTE_AUTO.registro = function (b) {
  if (!b || !b.auto_at) return '';
  const i = b.auto_info || {};
  return '<details class="erp-small" style="margin:0 0 14px"><summary class="erp-muted" style="cursor:pointer">Lote fechado automático pelo sistema em ' + LOTE_AUTO.hora(b.auto_at) +
    (i.invoice ? ' · invoice ' + UI.esc(i.invoice) : '') + '</summary>' +
    (i.pedidos || []).map(function (p) {
      return '<div style="padding:3px 0 0 16px"><span class="erp-strong">' + UI.esc(String(p.n == null ? '?' : p.n).padStart(5, '0')) + '</span> ' + UI.esc(p.nome || '') +
        ' · liberado ' + (p.automatico ? 'automático pelo sistema' : 'manualmente') + ' em ' + LOTE_AUTO.hora(p.liberado_em) +
        (p.nota ? ' <span class="erp-muted">(' + UI.esc(p.nota) + ')</span>' : '') + '</div>';
    }).join('') + '</details>';
};

/* ---- Ganchos nas telas de Lotes ---- */
(function () {
  const ANCORA = '<div id="lotes-toast" style="display:none"></div>';
  const poe = function (nome, extra) {
    const antes = LOTES_UI[nome];
    LOTES_UI[nome] = function (params, d) {
      const h = antes.apply(this, arguments), x = extra(d);
      return x && h.indexOf(ANCORA) >= 0 ? h.replace(ANCORA, function () { return ANCORA + x; }) : h;
    };
  };
  const faixa = function () { setTimeout(LOTE_AUTO.faixa, 0); return '<div id="la-faixa"></div>'; };
  poe('list', faixa); poe('novo', faixa);
  poe('detail', function (d) { return LOTE_AUTO.registro(d && d.batch); });
})();

setTimeout(LOTE_AUTO.roda, 15000);
setInterval(LOTE_AUTO.roda, 60000);
