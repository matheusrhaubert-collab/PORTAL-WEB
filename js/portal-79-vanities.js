// VANITIES — Floating e Custom (13/12, Matt; cadastro na migration 411).
// - Floating Vanity (slug vanity.floating.*): entra pendurado, com o TOPO a
//   34½" (876 mm) do chão, igual à caixa do projeto "teste floeting". Trocar
//   a altura (21/24/30) mantém o topo onde está; arrastar continua livre.
// - "Wall Glass Shelves Glass Door": entra já com a porta Glass Aluminium
//   (o modelo de porta é escolha do slot; o cadastro não guarda padrão).
(function () {
  if (typeof insertProjectModuleDefault !== 'function') return;
  const TOPO_MM = 876;
  const ehFloating = (slot) => !!(slot && slot.module && /^vanity\.floating\./.test(slot.module.slug || ''));
  const ehPortaVidro = (slot) => !!(slot && slot.module && slot.module.slug === 'vanity.custom.wall_glass_shelves_glass_door');

  function marca(slot) {
    slot._vfH = Number(slot.height_mm) || 0;
    slot._vfFh = Number(slot.floor_height_mm) || 0;
  }

  const origInsert = insertProjectModuleDefault;
  insertProjectModuleDefault = async function (moduleId, overrides) {
    const slot = await origInsert.apply(this, arguments);
    try {
      if (!slot) return slot;
      let mudou = false;
      if (ehFloating(slot) && !(overrides && Number(overrides.floor_height_mm) > 0)) {
        slot.floor_height_mm = Math.max(0, TOPO_MM - Number(slot.height_mm || 0));
        marca(slot);
        mudou = true;
      }
      if (ehPortaVidro(slot) && typeof setProjectSlotDoorModel === 'function') {
        if (typeof ensureProjectDoorModels === 'function') await ensureProjectDoorModels();
        const m = (typeof projectDoorModelsCache !== 'undefined' ? projectDoorModelsCache : [])
          .find((x) => x && (x.slug === 'glass_aluminium' || /glass alumin/i.test(x.name || '')));
        if (m) { await setProjectSlotDoorModel(slot, m.id, { lote: true }); mudou = true; }
      }
      if (mudou) {
        if (typeof renderProjectCanvas === 'function') renderProjectCanvas();
        if (typeof renderProjectConfigPanel === 'function') renderProjectConfigPanel();
        if (typeof markProjectDirty === 'function') markProjectDirty();
      }
    } catch (e) { console.warn('[vanities]', e); }
    return slot;
  };

  // Troca de altura do Floating: segura o topo (só se a pessoa não mexeu na
  // altura do chão ao mesmo tempo).
  if (typeof recomputeProjectSlotPricing === 'function') {
    const origRec = recomputeProjectSlotPricing;
    recomputeProjectSlotPricing = function (slot) {
      try {
        if (ehFloating(slot)) {
          const h = Number(slot.height_mm) || 0;
          const fh = Number(slot.floor_height_mm) || 0;
          if (slot._vfH && Math.abs(h - slot._vfH) > 0.5 && Math.abs(fh - slot._vfFh) < 0.5) {
            slot.floor_height_mm = Math.max(0, fh + slot._vfH - h);
          }
          marca(slot);
        }
      } catch (e) { /* segue */ }
      return origRec.apply(this, arguments);
    };
  }
})();
