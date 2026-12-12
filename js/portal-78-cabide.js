/* ==========================================================================
   portal-78 — ACABAMENTO DO CABIDE: preto · cromado · dourado — 12/12/2026
   Migration 410 (rodar no SQL Editor: cria CAB-M-CR e CAB-M-GD).

   Matt: "adicionar opção cabide cromado e gold. metro do gold é 48,00, cromo
   é o mesmo valor do black. mostrar isso na opção de modelos e colocar na
   proposta e no plano técnico. deixa um só."

   * Escolha do MÓDULO: slot.dimOverrides.__cabide = 'chrome' | 'gold'
     (sem a chave = preto). Viaja com o projeto e com o pedido
     (order_items.dim_overrides), igual __veio_frentes.
   * Preço/3D/lista de compra: Pricing.applyCabide (pricing.js) troca o item
     comprado do cabide (CAB-M → CAB-M-CR / CAB-M-GD) e marca rod_finish
     (viewer3d/photoreal pintam com rodMetalMaterial(…, acabamento)).
   * Tela: cartões "Cabide" junto dos modelos (porta/gaveta/puxador) — no
     módulo (projectRodBlock) e em todos os módulos (projectRodAllBlock,
     painel sem seleção). "Deixa um só": o papel de cor Rod/cabide sai das
     cores (era só preto) — a escolha fica só aqui.
   * Proposta / plano técnico: proposalSpecDoProjeto (portal-10) lê
     projectRodAcabamentoDoSlot pra cor do cabide e o nome do item comprado.
   ========================================================================== */
(function () {
  'use strict';
  const TXT = {
    pt: { tit: 'Cabide', black: 'Preto fosco', chrome: 'Cromado', gold: 'Dourado' },
    en: { tit: 'Closet rod', black: 'Matte black', chrome: 'Chrome', gold: 'Gold' },
    es: { tit: 'Barra de colgar', black: 'Negro mate', chrome: 'Cromado', gold: 'Dorado' }
  };
  const lang = () => { try { return (window.I18n && I18n.getLanguage && I18n.getLanguage()) || 'en'; } catch (e) { return 'en'; } };
  const t = (k) => ((TXT[lang()] || TXT.en)[k] || TXT.en[k] || k);
  const ACAB = ['black', 'chrome', 'gold'];
  const HEX = { black: '#1f1f1f', chrome: '#d4d7da', gold: '#c9a44f' };
  const ROD_RE = /^\s*rod\s*$|\brod\b|cabide|perchero|var[aã]o|hanging/i;

  function acabamentoDoSlot(slot) {
    const v = slot && slot.dimOverrides && slot.dimOverrides.__cabide;
    return (v === 'chrome' || v === 'gold') ? v : 'black';
  }
  function temCabide(slot) {
    if (!slot || !slot.module || slot.module.is_decoration || slot.module.visual_only) return false;
    let pecas = [];
    try { pecas = (typeof projectSlotEffectivePieces === 'function' ? projectSlotEffectivePieces(slot) : slot.pieces) || []; } catch (e) { pecas = []; }
    const anda = (l) => (l || []).some((p) => p && (p.shape_type === 'oval_rod' || (p.is_module && anda(p.child_pieces))));
    return anda(pecas);
  }
  function ehPapelRod(nome) { return ROD_RE.test(String(nome || '')); }

  // FOTO do tubo (12/12, Matt: "em vez do quadro preto ou dourado quero a
  // imagem do tubo preto, cromo e dourado"): tubo oval desenhado com brilho de
  // metal e a boca oca, embutido aqui (não depende de arquivo em assets/)
  const FOTO = {"black": "data:image/jpeg;base64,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", "chrome": "data:image/jpeg;base64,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", "gold": "data:image/jpeg;base64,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"};
  window.projectRodFoto = (acab) => FOTO[acab || 'black'];
  function svg(acab) {
    return '<img class="po-rod-foto" src="' + FOTO[acab] + '" alt="">';
  }
  function cartao(acab, sel, classeExtra) {
    return '<button type="button" class="po-proj-door-model-card po-rod-card ' + classeExtra + (sel ? ' selected' : '') + '" data-rod="' + acab + '" title="' + t(acab) + '">'
      + svg(acab) + '<span>' + t(acab) + '</span></button>';
  }

  // bloco do módulo selecionado (portal-06c renderProjectConfigPanel)
  window.projectRodBlock = function (slot) {
    if (!temCabide(slot)) return '';
    const atual = acabamentoDoSlot(slot);
    return '<div class="po-proj-config-door-models po-proj-config-rod-models"><span class="po-proj-config-section-label">' + t('tit') + '</span>'
      + '<div class="po-proj-door-model-cards">' + ACAB.map((a) => cartao(a, a === atual, 'po-rod-um')).join('') + '</div></div>';
  };
  // bloco "em todos os módulos" (portal-06c renderProjectSideModelPanel)
  window.projectRodAllBlock = function () {
    const com = (typeof projectSlots !== 'undefined' ? projectSlots : []).filter(temCabide);
    if (!com.length) return '';
    const todos = (a) => com.every((s) => acabamentoDoSlot(s) === a);
    return '<div class="po-proj-config-door-models po-proj-config-rod-models"><span class="po-proj-config-section-label">' + t('tit') + ' · ' + com.length + '</span>'
      + '<div class="po-proj-door-model-cards">' + ACAB.map((a) => cartao(a, todos(a), 'po-rod-todos')).join('') + '</div></div>';
  };
  window.projectSlotTemCabide = temCabide;
  window.projectRodPapel = ehPapelRod;
  window.projectRodAcabamentoDoSlot = acabamentoDoSlot;
  window.projectRodNome = (acab) => t(acab || 'black');
  window.projectRodHex = (acab) => HEX[acab || 'black'];

  function aplica(slot, acab) {
    const d = Object.assign({}, slot.dimOverrides || {});
    if (acab === 'black') delete d.__cabide; else d.__cabide = acab;
    slot.dimOverrides = d;
    try { recomputeProjectSlotPricing(slot); } catch (e) { console.warn('[cabide] preço:', e); }
  }

  document.addEventListener('click', (ev) => {
    const b = ev.target && ev.target.closest && ev.target.closest('.po-rod-card');
    if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    if (b.classList.contains('selected')) return;
    const acab = b.dataset.rod;
    if (ACAB.indexOf(acab) < 0) return;
    try { if (typeof pushProjectUndoState === 'function') pushProjectUndoState(); } catch (e) { /* sem desfazer */ }
    if (b.classList.contains('po-rod-todos')) {
      projectSlots.filter(temCabide).forEach((s) => aplica(s, acab));
    } else {
      const slot = projectSlots.find((s) => typeof selectedProjectSlotId !== 'undefined' && s.id === selectedProjectSlotId);
      if (!slot) return;
      aplica(slot, acab);
    }
    if (typeof markProjectDirty === 'function') markProjectDirty();
    if (typeof renderProjectCanvas === 'function') renderProjectCanvas();
    if (typeof renderProjectTotal === 'function') renderProjectTotal();
    try {
      if (typeof selectedProjectSlotId !== 'undefined' && selectedProjectSlotId != null) window.renderProjectConfigPanel();
      else if (typeof renderProjectSideModelPanel === 'function') window.renderProjectSideModelPanel();
    } catch (e) { /* ok */ }
  }, true);

  // "deixa um só": troca em massa de cor (painel sem seleção) sem o papel Rod
  function embrulha() {
    const f = window.loadProjectColorRoleGroups;
    if (typeof f !== 'function') return false;
    if (f.__rod) return true;
    const w = async function () {
      const g = await f.apply(this, arguments);
      return Array.isArray(g) ? g.filter((x) => !ehPapelRod(x && x.roleName)) : g;
    };
    w.__rod = true;
    window.loadProjectColorRoleGroups = w;
    return true;
  }
  if (!embrulha()) { let n = 0; const iv = setInterval(() => { if (embrulha() || ++n > 40) clearInterval(iv); }, 500); }

  // cartão do cabide do tamanho dos outros (painel antigo e Seletor B)
  const st = document.createElement('style');
  st.textContent = '.po-rod-card .po-rod-foto{display:block;width:66px;height:51px;object-fit:cover;border-radius:6px;margin:6px auto}'
    + '.psb-bd .po-rod-card .po-rod-foto{width:100%;height:auto;aspect-ratio:1.3;border-radius:10px}';
  document.head.appendChild(st);
})();
