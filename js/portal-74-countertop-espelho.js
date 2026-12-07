// MELAMINE COUNTERTOP JÁ COM O ESPELHO (06/12, Matt): "deixa o countertop já
// com o espelho atrás, mas podendo dar 2 cliques e deletar".
// - Inserir o "Melamine Countertop" (biblioteca, arrastar, IA...) cria junto um
//   "Melamine Backsplash" (migration 390) como módulo SEPARADO, preso em cima
//   do tampo, encostado atrás (motor de anexo-em-face do portal-08, face 'py',
//   deslize 0 = canto de trás; mesmo vínculo salvo do modo ocupação —
//   attached_via_ocupacao — então volta certo ao abrir o projeto).
// - Segue o tampo pra onde ele for (parede, chão, giro) e acompanha a LARGURA
//   do tampo até alguém esticar o espelho sozinho.
// - Seleciona e exclui como qualquer módulo (2 cliques → excluir). Excluir o
//   tampo leva o espelho junto.
(function () {
  if (typeof insertProjectModuleDefault !== 'function') return;
  const SLUG_TAMPO = 'panel.melamine_countertop';
  const SLUG_ESPELHO = 'panel.melamine_backsplash';
  const modPor = (slug, nome) => (typeof allModules !== 'undefined' ? allModules : [])
    .find((m) => m && (m.slug === slug || m.name === nome));
  const ehTampo = (slot) => !!(slot && slot.module && (slot.module.slug === SLUG_TAMPO || slot.module.name === 'Melamine Countertop'));
  const ehEspelho = (slot) => !!(slot && slot.module && (slot.module.slug === SLUG_ESPELHO || slot.module.name === 'Melamine Backsplash'));
  // espelho do tampo = backsplash preso na face de cima dele (o vínculo é o que fica salvo no projeto)
  const espelhosDe = (slot) => projectSlots.filter((s) => ehEspelho(s) && s.attached_to_slot_id === slot.id && s.attached_face === 'py');

  function prende(espelho, tampo) {
    if (typeof convertProjectSlotToFloor === 'function') {
      convertProjectSlotToFloor(espelho, Number(espelho.floor_x_mm || 0), Number(espelho.floor_z_mm || 0));
    }
    espelho.attached_to_slot_id = tampo.id;
    espelho.attached_face = 'py';
    espelho.attached_slide_right_mm = 0;
    espelho.attached_slide_up_mm = 0;      // 0 = encostado no canto de TRÁS do tampo
    espelho.attached_slide_normal_mm = 0;  // em cima do tampo
    espelho.attached_rotation_offset_deg = 0;
    espelho.attached_free_position = true;
    espelho.attached_via_ocupacao = true;  // vínculo salvo no projeto (serializeProjectSlots)
    espelho.espelho_segue_largura = true;
    if (typeof resolveModuleFaceAttachments === 'function') resolveModuleFaceAttachments();
  }

  const origInsert = insertProjectModuleDefault;
  insertProjectModuleDefault = async function (moduleId, overrides) {
    const slot = await origInsert.apply(this, arguments);
    try {
      if (!ehTampo(slot)) return slot;
      const mEsp = modPor(SLUG_ESPELHO, 'Melamine Backsplash');
      if (!mEsp) return slot; // migration 390 ainda não rodou
      const esp = await origInsert(mEsp.id, { fromLibrary: true, width_mm: Number(slot.width_mm) || undefined });
      if (!esp) return slot;
      prende(esp, slot);
      if (!overrides) {
        // clique simples na biblioteca: o original já desenhou o tampo sozinho
        selectedProjectSlotId = slot.id;
        renderProjectCanvas();
        markProjectDirty();
      }
    } catch (e) { console.warn('espelho do countertop', e); }
    return slot;
  };

  // Largura: o espelho acompanha o tampo; esticar o espelho sozinho solta.
  if (typeof recomputeProjectSlotPricing === 'function') {
    const origRec = recomputeProjectSlotPricing;
    let dentro = false;
    recomputeProjectSlotPricing = function (slot) {
      const r = origRec.apply(this, arguments);
      if (dentro) return r;
      try {
        if (ehEspelho(slot) && slot.attached_to_slot_id != null) {
          const tampo = projectSlots.find((s) => s.id === slot.attached_to_slot_id);
          if (tampo && Math.abs(Number(tampo.width_mm) - Number(slot.width_mm)) > 0.5) slot.espelho_segue_largura = false;
        } else if (ehTampo(slot)) {
          espelhosDe(slot).forEach((e) => {
            if (e.espelho_segue_largura === false) return;
            if (Math.abs(Number(e.width_mm) - Number(slot.width_mm)) <= 0.5) return;
            e.width_mm = Number(slot.width_mm);
            dentro = true;
            try { origRec(e); } finally { dentro = false; }
          });
        }
      } catch (e) { /* preço anterior fica */ }
      return r;
    };
  }

  // Excluir o tampo leva o espelho junto (sem ele o espelho ficaria flutuando).
  if (typeof removeProjectSlot === 'function') {
    const origRem = removeProjectSlot;
    removeProjectSlot = function (slotId) {
      const tampo = projectSlots.find((s) => s.id === slotId);
      const filhos = ehTampo(tampo) ? espelhosDe(tampo).map((s) => s.id) : [];
      if (filhos.length) projectSlots = projectSlots.filter((s) => filhos.indexOf(s.id) < 0);
      return origRem.apply(this, arguments);
    };
  }
})();
