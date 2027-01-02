/* ==========================================================================
   portal-89 — ABERTURA POR TOQUE (push) — 02/01/2027 — EM TESTE, SÓ ADMIN
   Migration 462 (itens comprados: corrediça Salice A7557 Futura 16, presilha
   6 regulagens e Tip-On Häfele 372.91.471).

   Matt: corrediça Salice e Tip-On das portas, desenho fiel e as furações certas;
   "a frente da gaveta deve ficar uns 4 ou mais milímetros pra frente".

   * Escolha do MÓDULO: slot.dimOverrides.__push = { gavetas, portas, embaixo }
     (viaja com projeto, desfazer, pedido e ERP, igual __cabide / __canto45).
   * Tudo o mais sai dela: Pricing.applyPush (medidas, corrediça, itens comprados),
     drilling.js (furos da corrediça, rebaixo de 16 mm, gancho, Tip-On) e
     viewer3d.js (saliceA7557 e Tip-On na vista Ferragens).
   * embaixo = módulo aéreo (base a 900 mm do chão ou mais): Tip-On perto do pé da porta.
   Liberar pra todos: SO_ADMIN = false. Bancada: node scripts/tests/teste-push.js
   ========================================================================== */
(function () {
  'use strict';
  const SO_ADMIN = true;
  const AEREO_MM = 900;
  const TXT = {
    pt: { tit: 'Abertura por toque', nao: 'Sem toque', gavetas: 'Gavetas', portas: 'Portas', ambos: 'Gavetas e portas' },
    en: { tit: 'Push to open', nao: 'No push', gavetas: 'Drawers', portas: 'Doors', ambos: 'Drawers and doors' },
    es: { tit: 'Apertura por toque', nao: 'Sin toque', gavetas: 'Cajones', portas: 'Puertas', ambos: 'Cajones y puertas' }
  };
  const lang = () => { try { return (window.I18n && I18n.getLanguage && I18n.getLanguage()) || 'en'; } catch (e) { return 'en'; } };
  const t = (k) => ((TXT[lang()] || TXT.en)[k] || k);

  function liberado() {
    if (SO_ADMIN && window.LEGNO_IS_ADMIN !== true) return false;
    // sem a 462 a corrediça sairia a $0: não oferece
    return !!(window.Pricing && Pricing.applyPush && Pricing.itemPorCodigo && Pricing.itemPorCodigo(Pricing.PUSH.trilhos[533].code));
  }
  const ehMovel = (s) => !!(s && s.module && !s.module.is_decoration && !s.module.visual_only);
  const temGaveta = (s) => { try { return ehMovel(s) && typeof projectSlotHasDrawerBody === 'function' && !!projectSlotHasDrawerBody(s); } catch (e) { return false; } };
  const temPorta = (s) => { try { return ehMovel(s) && typeof projectSlotHasPortaGiro === 'function' && !!projectSlotHasPortaGiro(s); } catch (e) { return false; } };
  function atual(s) {
    const c = (window.Pricing && Pricing.pushDe && Pricing.pushDe(s && s.dimOverrides)) || {};
    const g = !!c.gavetas && temGaveta(s), p = !!c.portas && temPorta(s);
    return g && p ? 'ambos' : (g ? 'gavetas' : (p ? 'portas' : 'nao'));
  }
  // desenho do cartão: gaveteiro / porta / os dois, com a frente avançada e a seta do toque
  function svg(v) {
    const g = v === 'gavetas' || v === 'ambos', p = v === 'portas' || v === 'ambos', cor = '#b5651d';
    const frente = (x, y, w, h, on) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="1.5" fill="' + (on ? '#f3e7da' : '#fff') + '" stroke="' + (on ? cor : '#8a8f96') + '" stroke-width="1.6"/>';
    const toque = (x, y) => '<circle cx="' + x + '" cy="' + y + '" r="5.5" fill="none" stroke="' + cor + '" stroke-width="1.2" opacity=".55"/><circle cx="' + x + '" cy="' + y + '" r="2.4" fill="' + cor + '"/>';
    return '<svg viewBox="0 0 88 66" width="66" height="50" aria-hidden="true"><rect x="8" y="6" width="72" height="54" rx="2" fill="#fafafa" stroke="#8a8f96" stroke-width="1.4"/>'
      + [9, 26, 43].map((y) => frente(11, y, 31, 14.5, g)).join('') + frente(46, 9, 31, 48.5, p)
      + (g ? toque(26.5, 33) : '') + (p ? toque(69, 17) : '') + '</svg>';
  }
  const cartao = (v, sel, cls) => '<button type="button" class="po-proj-door-model-card po-push-card ' + cls + (sel ? ' selected' : '') + '" data-push="' + v + '" title="' + t(v) + '">' + svg(v) + '<span>' + t(v) + '</span></button>';
  const opcoes = (g, p) => ['nao'].concat(g ? ['gavetas'] : [], p ? ['portas'] : [], g && p ? ['ambos'] : []);
  const bloco = (tit, cards) => '<div class="po-proj-config-door-models po-proj-config-push-models"><span class="po-proj-config-section-label">' + tit + '</span><div class="po-proj-door-model-cards">' + cards + '</div></div>';

  window.projectPushBlock = function (slot) {
    if (!liberado()) return '';
    const g = temGaveta(slot), p = temPorta(slot);
    if (!g && !p) return '';
    const a = atual(slot);
    return bloco(t('tit'), opcoes(g, p).map((v) => cartao(v, v === a, 'po-push-um')).join(''));
  };
  const lista = () => (typeof projectSlots !== 'undefined' ? projectSlots : []).filter((s) => temGaveta(s) || temPorta(s));
  // o que `v` quer dizer NESTE módulo (gaveteiro com "ambos" = só gavetas)
  const noModulo = (s, v) => { const g = temGaveta(s) && (v === 'gavetas' || v === 'ambos'), p = temPorta(s) && (v === 'portas' || v === 'ambos'); return g && p ? 'ambos' : (g ? 'gavetas' : (p ? 'portas' : 'nao')); };
  window.projectPushAllBlock = function () {
    if (!liberado()) return '';
    const l = lista(); if (!l.length) return '';
    const ops = opcoes(l.some(temGaveta), l.some(temPorta));
    const marcado = ops.find((v) => l.every((s) => atual(s) === noModulo(s, v)));
    return bloco(t('tit') + ' · ' + l.length, ops.map((v) => cartao(v, v === marcado, 'po-push-todos')).join(''));
  };

  function aplica(slot, v) {
    const d = Object.assign({}, slot.dimOverrides || {}), q = noModulo(slot, v);
    if (q === 'nao') delete d.__push;
    else d.__push = { gavetas: q !== 'portas', portas: q !== 'gavetas', embaixo: (Number(slot.floor_height_mm) || 0) >= AEREO_MM };
    slot.dimOverrides = d;
    try { recomputeProjectSlotPricing(slot); } catch (e) { console.warn('[push] preço:', e); }
  }

  document.addEventListener('click', (ev) => {
    const b = ev.target && ev.target.closest && ev.target.closest('.po-push-card');
    if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    if (b.classList.contains('selected')) return;
    const v = b.dataset.push;
    try { if (typeof pushProjectUndoState === 'function') pushProjectUndoState(); } catch (e) { /* sem desfazer */ }
    if (b.classList.contains('po-push-todos')) lista().forEach((s) => aplica(s, v));
    else {
      const slot = projectSlots.find((s) => typeof selectedProjectSlotId !== 'undefined' && s.id === selectedProjectSlotId);
      if (!slot) return;
      aplica(slot, v);
    }
    if (typeof markProjectDirty === 'function') markProjectDirty();
    if (typeof renderProjectCanvas === 'function') renderProjectCanvas();
    if (typeof renderProjectTotal === 'function') renderProjectTotal();
    try {
      if (typeof selectedProjectSlotId !== 'undefined' && selectedProjectSlotId != null) window.renderProjectConfigPanel();
      else if (typeof renderProjectSideModelPanel === 'function') window.renderProjectSideModelPanel();
    } catch (e) { /* ok */ }
  }, true);

  const st = document.createElement('style');
  st.textContent = '.po-push-card svg{display:block;margin:6px auto}.psb-bd .po-push-card svg{width:100%;height:auto;max-height:90px}';
  document.head.appendChild(st);
})();
