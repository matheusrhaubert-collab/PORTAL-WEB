// ==========================================================================
// DUPLICAR GRUPO PELA JANELA (2026-11-29) — Matt: "duplicar dos grupos não
// está funcionando com a tela, só copia e cola. pode colocar como deve ser".
// duplicateProjectSlotGroup (barrinha, painel do grupo, menu do botão
// direito) agora abre a MESMA janela de Duplicar do módulo (direção pelas
// setas, quantidade, espaço entre as cópias) e copia o GRUPO INTEIRO como um
// bloco: o passo é a medida do conjunto naquele sentido + o espaço.
//  · esquerda/direita = ao longo do grupo (parede do grupo ou eixo da ilha);
//  · cima/baixo = altura do conjunto;
//  · frente/trás = profundidade do conjunto (peça de parede vira ilha na
//    frente, com o mesmo giro e altura).
// Cada cópia de um grupo salvo vira um grupo novo "(cópia)". A prévia da
// janela usa a medida do conjunto.
// ==========================================================================
(function () {
  if (typeof duplicateProjectSlotGroup !== 'function' || typeof openProjectDuplicateModal !== 'function') return;
  const origDupGrupo = duplicateProjectSlotGroup;
  let grupoDup = null; // { ids:[], ancoraId }

  const isFloor = (s) => (typeof isFloorSlot === 'function') ? isFloorSlot(s) : s.placement === 'floor';

  function quadro(membros, ancora) {
    const bA = projectSlotWorldBox3D(ancora);
    if (!bA) return null;
    let u = { x: Math.cos(bA.angleRad), z: Math.sin(bA.angleRad) };
    let v = { x: -Math.sin(bA.angleRad), z: Math.cos(bA.angleRad) };
    if (!isFloor(ancora)) {
      const wg = (getProjectWallGeometry() || []).find((w) => w.wallIndex === Number(ancora.wall_index || 0));
      if (wg) { u = { x: wg.alongDirX, z: wg.alongDirZ }; v = { x: wg.intoDirX, z: wg.intoDirZ }; }
    }
    let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    membros.forEach((s) => {
      const b = projectSlotWorldBox3D(s);
      if (!b) return;
      const bu = { x: Math.cos(b.angleRad), z: Math.sin(b.angleRad) }, bv = { x: -Math.sin(b.angleRad), z: Math.cos(b.angleRad) };
      [-1, 1].forEach((sa) => [-1, 1].forEach((si) => {
        const px = b.cx + bu.x * b.halfAlongMm * sa + bv.x * b.halfIntoMm * si;
        const pz = b.cz + bu.z * b.halfAlongMm * sa + bv.z * b.halfIntoMm * si;
        const pu = px * u.x + pz * u.z, pv = px * v.x + pz * v.z;
        uMin = Math.min(uMin, pu); uMax = Math.max(uMax, pu); vMin = Math.min(vMin, pv); vMax = Math.max(vMax, pv);
      }));
      yMin = Math.min(yMin, b.yMin); yMax = Math.max(yMax, b.yMax);
    });
    if (!isFinite(uMin)) return null;
    return { u, v, Lu: uMax - uMin, Lv: vMax - vMin, Ly: yMax - yMin };
  }

  function membrosDe(ids) { return (ids || []).map((id) => projectSlots.find((s) => s.id === id)).filter(Boolean); }

  function duplicaBloco(ids, ancoraId, direcao, qtd, gap) {
    const membros = membrosDe(ids);
    if (membros.length < 2) return origDupGrupo(new Set(ids));
    const anc = membros.find((s) => s.id === ancoraId) || membros[0];
    const q = quadro(membros, anc);
    if (!q) return origDupGrupo(new Set(ids));
    const n = Math.max(1, Math.min(50, Math.round(Number(qtd) || 1)));
    const g = Math.max(0, Number(gap) || 0);
    const sinal = (direcao === 'left' || direcao === 'down' || direcao === 'back') ? -1 : 1;
    const gid0 = membros[0].group_id;
    const eraGrupo = !!gid0 && membros.every((s) => s.group_id === gid0);
    const nomeBase = eraGrupo ? (membros[0].group_name || I18n.t('project.group_default_name')) : '';
    let ultimos = [], ancoraNova = null;

    for (let k = 1; k <= n; k++) {
      let W = { x: 0, z: 0 }, dy = 0;
      if (direcao === 'up' || direcao === 'down') dy = sinal * k * (q.Ly + g);
      else if (direcao === 'front' || direcao === 'back') { const d = sinal * k * (q.Lv + g); W = { x: q.v.x * d, z: q.v.z * d }; }
      else { const d = sinal * k * (q.Lu + g); W = { x: q.u.x * d, z: q.u.z * d }; }
      const novoGid = eraGrupo ? newProjectSlotId() : null;
      const novoNome = eraGrupo ? nomeBase + ' ' + I18n.t('project.group_copy_suffix') : null;
      const mapa = new Map();
      const copias = [];
      membros.forEach((orig) => {
        const c = cloneProjectSlotForUndo(orig);
        c.id = newProjectSlotId();
        c.thumbnail_data_url = null;
        c.group_id = novoGid; c.group_name = novoNome;
        mapa.set(orig.id, c.id);
        if (isFloor(c)) {
          c.floor_x_mm = Number(orig.floor_x_mm || 0) + W.x;
          c.floor_z_mm = Number(orig.floor_z_mm || 0) + W.z;
          if (dy) c.floor_height_mm = Math.max(0, Number(orig.floor_height_mm || 0) + dy);
        } else {
          const wg = (getProjectWallGeometry() || []).find((w) => w.wallIndex === Number(orig.wall_index || 0));
          const along = wg ? W.x * wg.alongDirX + W.z * wg.alongDirZ : 0;
          const into = wg ? W.x * wg.intoDirX + W.z * wg.intoDirZ : 0;
          if (Math.abs(into) > 1) {
            // pra frente/trás: sai da parede e vira ilha, mesmo giro e altura
            const b = projectSlotWorldBox3D(orig);
            c.placement = 'floor';
            c.floor_x_mm = (b ? b.cx : 0) + W.x;
            c.floor_z_mm = (b ? b.cz : 0) + W.z;
            c.floor_rotation_deg = b ? ((((-b.angleRad * 180) / Math.PI) % 360) + 360) % 360 : 0;
            c.floor_height_mm = Math.max(0, Number(orig.floor_height_mm || 0) + Number(orig.fineOffsetYMm || 0) + dy);
            c.fineOffsetYMm = 0;
            c.attached_to_slot_id = null;
          } else {
            c.x_mm = Number(orig.x_mm || 0) + along;
            if (dy) c.floor_height_mm = Math.max(0, Number(orig.floor_height_mm || 0) + dy);
          }
        }
        copias.push({ c, orig });
      });
      copias.forEach(({ c, orig }) => {
        const pai = orig.attached_to_slot_id;
        c.attached_to_slot_id = (pai != null && mapa.has(pai) && c.placement === orig.placement) ? mapa.get(pai) : null;
        if (c.attached_to_slot_id == null) c.attached_face = null;
        projectSlots.push(c);
      });
      ultimos = copias.map((x) => x.c.id);
      ancoraNova = mapa.get(anc.id);
    }

    selectedProjectSlotId = ancoraNova;
    projectMultiSelectIds = new Set(ultimos);
    renderProjectCanvas();
    renderProjectConfigPanel();
    if (typeof refreshProject3DResizeArrows === 'function') refreshProject3DResizeArrows();
    if (typeof refreshProject3DMultiHighlight === 'function') refreshProject3DMultiHighlight();
    if (typeof refreshProjectGroupToolbar === 'function') refreshProjectGroupToolbar();
    if (typeof refreshProject3DHighlight === 'function') refreshProject3DHighlight();
    markProjectDirty();
    return ultimos;
  }

  // Barrinha / painel do grupo / menu: abre a janela em modo GRUPO.
  // eslint-disable-next-line no-global-assign
  duplicateProjectSlotGroup = function (ids) {
    const lista = Array.from(ids || []);
    const membros = membrosDe(lista);
    if (membros.length < 2 || !document.getElementById('po-proj-duplicate-modal')) return origDupGrupo(ids);
    const anc = membros.find((s) => s.id === selectedProjectSlotId) || membros[0];
    grupoDup = { ids: lista, ancoraId: anc.id };
    openProjectDuplicateModal(anc.id);
    return [];
  };
  // atalho de teclado / botão de duplicar com o grupo travado selecionado
  const origAbre = openProjectDuplicateModal;
  // eslint-disable-next-line no-global-assign
  openProjectDuplicateModal = function (slotId) {
    if (!grupoDup && typeof projectLockedGroupMembers === 'function') {
      const ms = projectLockedGroupMembers();
      if (ms && ms.some((s) => s.id === slotId)) grupoDup = { ids: ms.map((s) => s.id), ancoraId: slotId };
    }
    return origAbre.apply(this, arguments);
  };
  const origFecha = closeProjectDuplicateModal;
  // eslint-disable-next-line no-global-assign
  closeProjectDuplicateModal = function () { grupoDup = null; return origFecha.apply(this, arguments); };
  const origConfirma = confirmProjectDuplicateModal;
  // eslint-disable-next-line no-global-assign
  confirmProjectDuplicateModal = function () {
    if (!grupoDup) return origConfirma.apply(this, arguments);
    const gd = grupoDup;
    const direcao = projectDuplicateDirAtual();
    const qtd = projectDuplicateQtdAtual();
    const gap = projectDuplicateGapLido();
    projectDuplicateGapMm = gap;
    closeProjectDuplicateModal();
    pushProjectUndoState();
    duplicaBloco(gd.ids, gd.ancoraId, direcao, qtd, gap);
  };
  // prévia com a medida do CONJUNTO
  if (typeof renderProjectDuplicatePreview === 'function') {
    const origPrevia = renderProjectDuplicatePreview;
    // eslint-disable-next-line no-global-assign
    renderProjectDuplicatePreview = function () {
      if (!grupoDup) return origPrevia.apply(this, arguments);
      const membros = membrosDe(grupoDup.ids);
      const anc = membros.find((s) => s.id === grupoDup.ancoraId);
      const q = anc && quadro(membros, anc);
      if (!q) return origPrevia.apply(this, arguments);
      const guarda = { w: anc.width_mm, h: anc.height_mm, d: anc.depth_mm };
      anc.width_mm = q.Lu; anc.height_mm = q.Ly; anc.depth_mm = q.Lv;
      try { return origPrevia.apply(this, arguments); } finally { anc.width_mm = guarda.w; anc.height_mm = guarda.h; anc.depth_mm = guarda.d; }
    };
  }

  // ---- DUPLICAR PEÇA CONECTADA (29/11, Matt: "esse duplicar não duplica pra
  // direita, fica no mesmo lugar do original") ----
  // O tampo estava conectado na face de cima dos gabinetes: a cópia nascia
  // conectada também e o redesenho (resolveModuleFaceAttachments) a puxava de
  // volta pro lugar do original. Agora a cópia de uma peça conectada nasce
  // SOLTA (mesma altura e giro do original, deslocada pro lado escolhido).
  // O original continua conectado.
  function copiaSolta(nome) {
    if (typeof window[nome] !== 'function') return;
    const orig = window[nome];
    window[nome] = function (slotId) {
      const o = projectSlots.find((s) => s.id === slotId);
      if (!o || o.attached_to_slot_id == null) return orig.apply(this, arguments);
      const guarda = { a: o.attached_to_slot_id, f: o.attached_face };
      // durante a cópia o original fica "solto" (as cópias saem soltas) e na
      // posição em que está desenhado agora
      o.attached_to_slot_id = null; o.attached_face = null;
      let r;
      try { r = orig.apply(this, arguments); } finally {
        o.attached_to_slot_id = guarda.a; o.attached_face = guarda.f;
      }
      renderProjectCanvas();
      if (typeof refreshProject3DResizeArrows === 'function') refreshProject3DResizeArrows();
      return r;
    };
  }
  copiaSolta('duplicateProjectSlotDirectional');
  copiaSolta('duplicateProjectSlot');

  window.LegnoDuplicarGrupo = { duplicaBloco };
})();
