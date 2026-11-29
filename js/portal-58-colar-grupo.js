// ==========================================================================
// COPIAR/COLAR GRUPO (2026-11-29) — Matt: "quando seleciono um grupo, copio
// e ao colar ele cola só uma peça do grupo, quero poder colar todo grupo".
// Embrulha copySelectedProjectSlotToClipboard / pasteProjectSlotAtClient
// (portal-06b). Com 2+ módulos selecionados (grupo salvo ou Ctrl+clique),
// Ctrl+C guarda TODOS (com a caixa de mundo de cada um na hora da cópia) e
// Ctrl+V cola o bloco inteiro no ponteiro, mantendo a posição relativa:
//  · âncora = módulo selecionado (ou o 1º); ela é colada igual ao colar
//    simples (chão = ilha, parede = módulo de parede);
//  · colou numa PAREDE: quem estava na mesma parede da âncora vai pra parede
//    nova (mesmo afastamento em x e altura); os outros viram ilha na pose
//    certa (transformação rígida tirada da âncora);
//  · colou no CHÃO: todos viram ilha na pose certa.
// Grupo salvo vira um grupo NOVO ("… cópia"); seleção solta continua solta.
// Anexo módulo-a-módulo entre membros é refeito pros ids novos. Uma peça só
// = colar de sempre.
// ==========================================================================
(function () {
  if (typeof copySelectedProjectSlotToClipboard !== 'function' || typeof pasteProjectSlotAtClient !== 'function') return;
  const copiarOrig = copySelectedProjectSlotToClipboard;
  const colarOrig = pasteProjectSlotAtClient;
  let grupoCopiado = null; // { anchorId, itens: [{ slot, box }], groupName, eraGrupo }

  // COLAR EM CIMA DE UM MÓVEL (29/11, Matt: "decoração não funciona com
  // Ctrl+C e Ctrl+V"). O colar ia pro chão (ou parede) embaixo do mouse,
  // ignorando os móveis — com o mouse em cima da mesa, o monitor colado caía
  // no chão, escondido DENTRO da mesa. Agora, se o mouse está em cima de um
  // módulo, a cópia fica solta em CIMA dele, no ponto do mouse, com o mesmo
  // giro do original.
  function topoSobMouse(x, y) {
    try {
      if (!ViewerProjectEdit || !ViewerProjectEdit.pickAssemblyAt || !ViewerProjectEdit.intersectPlaneAtClient) return null;
      const hit = ViewerProjectEdit.pickAssemblyAt(x, y, (typeof projectActiveWallIndex !== 'undefined') ? projectActiveWallIndex : 0);
      const alvo = hit && hit.slotId != null ? projectSlots.find((s) => s.id === hit.slotId) : null;
      const b = alvo ? projectSlotWorldBox3D(alvo) : null;
      if (!b) return null;
      const yTopo = b.yMax + ((alvo.placement === 'floor') ? Number(alvo.fineOffsetYMm || 0) : 0);
      const p = ViewerProjectEdit.intersectPlaneAtClient(x, y, { x: 0, y: yTopo / 1000, z: 0 }, { x: 0, y: 1, z: 0 });
      if (!p) return null;
      // o ponto precisa cair DENTRO do tampo do módulo (senão é a lateral dele)
      const dx = p.x * 1000 - b.cx, dz = p.z * 1000 - b.cz;
      const u = dx * Math.cos(b.angleRad) + dz * Math.sin(b.angleRad);
      const v = -dx * Math.sin(b.angleRad) + dz * Math.cos(b.angleRad);
      if (Math.abs(u) > b.halfAlongMm + 1 || Math.abs(v) > b.halfIntoMm + 1) return null;
      return { xMm: p.x * 1000, zMm: p.z * 1000, yMm: yTopo, alvoId: alvo.id };
    } catch (e) { return null; }
  }
  function colarComTopo(self, args) {
    const topo = topoSobMouse(args[0], args[1]);
    const giro = projectClipboardSlot ? projectSlotWorldBox3D(projectClipboardSlot) : null;
    const c = colarOrig.apply(self, args);
    if (!c || !topo) return c;
    convertProjectSlotToFloor(c, topo.xMm, topo.zMm);
    if (giro) c.floor_rotation_deg = ((((-giro.angleRad * 180) / Math.PI) % 360) + 360) % 360;
    c.floor_height_mm = topo.yMm;
    renderProjectCanvas();
    if (typeof refreshProject3DResizeArrows === 'function') refreshProject3DResizeArrows();
    return c;
  }

  function selecaoMultipla() {
    if (typeof projectMultiSelectIds === 'undefined' || !projectMultiSelectIds || projectMultiSelectIds.size < 2) return null;
    const ms = Array.from(projectMultiSelectIds).map((id) => projectSlots.find((s) => s.id === id)).filter(Boolean);
    return ms.length >= 2 ? ms : null;
  }

  // eslint-disable-next-line no-global-assign
  copySelectedProjectSlotToClipboard = function () {
    const ms = selecaoMultipla();
    if (!ms) { grupoCopiado = null; return copiarOrig.apply(this, arguments); }
    const ancora = ms.find((s) => s.id === selectedProjectSlotId) || ms[0];
    const gid = ms[0].group_id;
    const eraGrupo = !!gid && ms.every((s) => s.group_id === gid);
    grupoCopiado = {
      anchorId: ancora.id,
      eraGrupo,
      groupName: eraGrupo ? (ms[0].group_name || '') : '',
      itens: ms.map((s) => ({ slot: cloneProjectSlotForUndo(s), box: projectSlotWorldBox3D(s) }))
    };
    // o colar simples continua sabendo de uma peça (a âncora), por segurança
    projectClipboardSlot = cloneProjectSlotForUndo(ancora);
    return true;
  };

  const normDeg = (d) => (((d % 360) + 360) % 360);

  // eslint-disable-next-line no-global-assign
  pasteProjectSlotAtClient = function (clientX, clientY) {
    if (!grupoCopiado) return colarComTopo(this, arguments);
    const g = grupoCopiado;
    const itA = g.itens.find((i) => i.slot.id === g.anchorId) || g.itens[0];
    if (!itA.box) return colarOrig.apply(this, arguments);
    // cola a âncora pelo caminho de sempre
    projectClipboardSlot = cloneProjectSlotForUndo(itA.slot);
    const anc = colarComTopo(this, [clientX, clientY]);
    if (!anc) return null;
    const novaBox = projectSlotWorldBox3D(anc);
    if (!novaBox) return anc;

    const dTh = novaBox.angleRad - itA.box.angleRad;
    const cos = Math.cos(dTh), sin = Math.sin(dTh);
    const dY = novaBox.yMin - itA.box.yMin;
    const naParede = anc.placement !== 'floor' && !(typeof isFloorSlot === 'function' && isFloorSlot(anc));
    const paredeAntiga = (itA.slot.placement === 'floor') ? null : Number(itA.slot.wall_index || 0);

    const novoGrupoId = g.eraGrupo ? newProjectSlotId() : null;
    const novoNome = g.eraGrupo
      ? ((g.groupName || I18n.t('project.group_default_name')) + ' ' + I18n.t('project.group_copy_suffix'))
      : null;
    const mapa = new Map([[itA.slot.id, anc.id]]);
    const novos = [anc];
    anc.group_id = novoGrupoId; anc.group_name = novoNome;

    g.itens.forEach((it) => {
      if (it === itA || !it.box) return;
      const c = cloneProjectSlotForUndo(it.slot);
      c.id = newProjectSlotId();
      c.thumbnail_data_url = null;
      c.group_id = novoGrupoId; c.group_name = novoNome;
      mapa.set(it.slot.id, c.id);
      projectSlots.push(c);
      novos.push(c);
      const mesmaParede = naParede && paredeAntiga != null && it.slot.placement !== 'floor'
        && Number(it.slot.wall_index || 0) === paredeAntiga;
      if (mesmaParede) {
        convertProjectSlotToWall(c, Number(anc.wall_index || 0),
          Number(anc.x_mm || 0) + (Number(it.slot.x_mm || 0) - Number(itA.slot.x_mm || 0)),
          Number(anc.floor_height_mm || 0) + (Number(it.slot.floor_height_mm || 0) - Number(itA.slot.floor_height_mm || 0)));
        return;
      }
      // transformação rígida: gira em volta do centro da âncora e desloca
      const rx = it.box.cx - itA.box.cx, rz = it.box.cz - itA.box.cz;
      const cx = novaBox.cx + rx * cos - rz * sin;
      const cz = novaBox.cz + rx * sin + rz * cos;
      convertProjectSlotToFloor(c, cx, cz);
      c.floor_rotation_deg = normDeg(-((it.box.angleRad + dTh) * 180) / Math.PI);
      c.floor_height_mm = Math.max(0, it.box.yMin + dY);
    });
    // anexos entre membros: aponta pros ids novos (anexo pra fora do grupo cai)
    novos.forEach((c) => {
      const orig = g.itens.find((i) => mapa.get(i.slot.id) === c.id);
      const pai = orig && orig.slot.attached_to_slot_id;
      if (pai != null && mapa.has(pai) && c !== anc && c.placement === orig.slot.placement) {
        // mantém o anexo só quando a peça manteve o mesmo tipo (parede/chão)
        c.attached_to_slot_id = mapa.get(pai);
        c.attached_face = orig.slot.attached_face;
        c.attached_slide_right_mm = orig.slot.attached_slide_right_mm;
        c.attached_slide_up_mm = orig.slot.attached_slide_up_mm;
        c.attached_slide_normal_mm = orig.slot.attached_slide_normal_mm;
        c.attached_rotation_offset_deg = orig.slot.attached_rotation_offset_deg;
      }
    });

    selectedProjectSlotId = anc.id;
    projectMultiSelectIds = new Set(novos.map((c) => c.id));
    renderProjectCanvas();
    renderProjectConfigPanel();
    if (typeof refreshProject3DResizeArrows === 'function') refreshProject3DResizeArrows();
    if (typeof refreshProject3DMultiHighlight === 'function') refreshProject3DMultiHighlight();
    if (typeof refreshProjectGroupToolbar === 'function') refreshProjectGroupToolbar();
    if (typeof refreshProject3DHighlight === 'function') refreshProject3DHighlight();
    markProjectDirty();
    return anc;
  };
})();
