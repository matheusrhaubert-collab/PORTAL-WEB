// ============================================================
// MODELOS / CORES PRA TODA A SELEÇÃO (2026-12-05)
// ============================================================
// Matt: "quando eu seleciono com Ctrl mais de um módulo quero que os modelos
// funcionem pra toda a seleção". Com 2+ módulos selecionados (Ctrl+clique,
// projectMultiSelectIds) e o painel aberto num deles, trocar no painel:
//   · modelo da porta (e Flat vertical/horizontal = veio das frentes),
//   · modelo da gaveta,
//   · puxador (modelo, posição, sentido, knobs por gaveta),
//   · cor de cada papel,
// vale também pros OUTROS módulos selecionados que aceitam aquilo (têm porta
// trocável / gaveta / frente com puxador / o papel com aquela cor). Os
// ajustes "só desta porta" (duplo clique numa frente) continuam só nela.
// Não edita nenhum arquivo: embrulha as funções globais do portal-06c/07.
(function () {
  let dentro = false; // evita repetir dentro do próprio loop
  function outros(slot) {
    if (dentro || !slot) return null;
    let ids;
    try { ids = projectMultiSelectIds; } catch (e) { return null; }
    if (!ids || ids.size < 2 || !ids.has(slot.id)) return null;
    const lista = (projectSlots || []).filter((s) => s !== slot && ids.has(s.id) && s.module);
    return lista.length ? lista : null;
  }
  function embrulha(nome, fn) {
    const orig = window[nome];
    if (typeof orig !== 'function' || orig.__multi) return !!(orig && orig.__multi);
    const novo = fn(orig);
    novo.__multi = true;
    window[nome] = novo;
    return true;
  }
  const tem = (f, s) => { try { return typeof window[f] === 'function' ? !!window[f](s) : true; } catch (e) { return false; } };

  function instala() {
    let ok = true;
    ok = embrulha('setProjectSlotDoorModel', (orig) => async function (slot, modelId, opts) {
      const os = (opts && opts.lote) ? null : outros(slot);
      if (os) {
        dentro = true;
        try { for (const s of os) { if (tem('projectSlotHasFrenteTrocavel', s)) { try { await orig(s, modelId, { lote: true }); } catch (e) { console.warn('[seleção] modelo de porta', e); } } } }
        finally { dentro = false; }
      }
      return orig.apply(this, arguments);
    }) && ok;
    ok = embrulha('setProjectSlotDrawerModel', (orig) => async function (slot, modelId, opts) {
      const os = (opts && opts.lote) ? null : outros(slot);
      if (os) {
        dentro = true;
        try { for (const s of os) { if (tem('projectSlotHasDrawerBody', s)) { try { await orig(s, modelId, { lote: true }); } catch (e) { console.warn('[seleção] modelo de gaveta', e); } } } }
        finally { dentro = false; }
      }
      return orig.apply(this, arguments);
    }) && ok;
    ok = embrulha('setProjectSlotFrontGrain', (orig) => function (slot, dir, semRender) {
      const os = outros(slot);
      if (os) {
        dentro = true;
        try { os.forEach((s) => { if (tem('projectSlotHasFronts', s)) orig(s, dir, true); }); }
        finally { dentro = false; }
      }
      return orig.apply(this, arguments);
    }) && ok;
    ok = embrulha('setProjectSlotHandle', (orig) => function (slot, patch, opts) {
      const porPeca = patch && (Object.prototype.hasOwnProperty.call(patch, 'porPeca') || Object.prototype.hasOwnProperty.call(patch, 'posPeca'));
      const os = (opts && opts.lote) || porPeca ? null : outros(slot);
      if (os) {
        dentro = true;
        try { os.forEach((s) => { if (tem('projectSlotHasHandleFront', s)) orig(s, patch, { lote: true }); }); }
        finally { dentro = false; }
      }
      return orig.apply(this, arguments);
    }) && ok;
    ok = embrulha('updateProjectSlotColor', (orig) => function (slot, roleId, color) {
      const os = outros(slot);
      if (os && color) {
        os.forEach((s) => {
          const op = ((s.colorOptionsByRole || {})[roleId] || []).find((c) => String(c.id) === String(color.id));
          if (!op) return; // esse módulo não tem o papel ou não aceita a cor
          if (typeof projectPlywoodBlocked === 'function' && projectPlywoodBlocked(s, op)) return;
          try { applyColorToProjectSlot(s, roleId, op); recomputeProjectSlotPricing(s); } catch (e) { console.warn('[seleção] cor', e); }
        });
      }
      return orig.apply(this, arguments);
    }) && ok;
    return ok;
  }
  if (!instala()) {
    let n = 0;
    const t = setInterval(() => { if (instala() || ++n > 40) clearInterval(t); }, 250);
  }
})();
