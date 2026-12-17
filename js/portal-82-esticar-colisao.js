// portal-82 — ESTICAR PELA SETA RESPEITA A COLISÃO (16/12/2026)
// Matt, gaveteiro na parede do fundo com o canto da parede lateral ao lado:
// "aqui não tá dando colisão". Mover o módulo já colidia em 3D com tudo
// (clampWallSlotAgainstCollision), mas ESTICAR pela seta (largura/altura,
// parede ou ilha) não olhava ninguém — o móvel crescia pra dentro do canto
// da outra parede. Aqui, com a Colisão ligada, cada passo do arraste da seta
// é conferido contra todas as peças do projeto (mesma régua 3D do mover). Se
// o passo entra em alguém, volta até ficar encostado (busca binária entre o
// passo anterior, que estava livre, e o pedido). Quem já estava encostando/
// sobreposto no começo do arraste não trava (igual ao mover).
(function () {
  if (typeof handleProject3DResizeMove !== 'function') return;
  const CAMPOS = ['x_mm', 'width_mm', 'height_mm', 'depth_mm', 'floor_height_mm', 'floor_x_mm', 'floor_z_mm'];
  const foto = (s) => { const o = {}; CAMPOS.forEach((k) => { o[k] = Number(s[k] || 0); }); return o; };
  const aplica = (s, a, b, t) => { CAMPOS.forEach((k) => { s[k] = a[k] + (b[k] - a[k]) * t; }); };
  const orig = handleProject3DResizeMove;
  handleProject3DResizeMove = function (state, slot, ev) {
    let ligada = false;
    try { ligada = typeof projectCollisionEnabled !== 'undefined' && projectCollisionEnabled; } catch (e) { ligada = false; }
    if (!ligada || !slot || typeof projectSlotCollisionBox3D !== 'function'
      || typeof projectAllOtherSlotWorldBoxes !== 'function' || typeof slotsOverlap3D !== 'function') {
      return orig.apply(this, arguments);
    }
    const EPS = (typeof PROJECT_COLLISION_EPS_MM !== 'undefined') ? PROJECT_COLLISION_EPS_MM : 0.5;
    if (!state.__colObst || state.__colSlot !== slot.id) {
      state.__colSlot = slot.id;
      try {
        const b0 = projectSlotCollisionBox3D(slot);
        state.__colObst = (projectAllOtherSlotWorldBoxes(slot) || []).filter((o) => !slotsOverlap3D(b0, o, EPS));
      } catch (e) { state.__colObst = []; }
    }
    const antes = foto(slot);
    const r = orig.apply(this, arguments);
    const obst = state.__colObst;
    if (!obst || !obst.length) return r;
    const bate = () => {
      let b = null;
      try { b = projectSlotCollisionBox3D(slot); } catch (e) { return false; }
      return !!b && obst.some((o) => slotsOverlap3D(b, o, EPS));
    };
    if (!bate()) return r;
    const depois = foto(slot);
    const m = slot.module || {};
    const travada = /^width/.test(state.resizeAxis || '') ? m.width_locked : (/^height/.test(state.resizeAxis || '') ? m.height_locked : false);
    let lo = 0;
    if (!travada) {
      let hi = 1;
      for (let i = 0; i < 24 && hi - lo > 1e-4; i++) {
        const t = (lo + hi) / 2;
        aplica(slot, antes, depois, t);
        if (bate()) hi = t; else lo = t;
      }
    }
    aplica(slot, antes, depois, lo);
    // a medida fica em décimo de mm, sem passar do obstáculo
    ['width_mm', 'height_mm', 'depth_mm'].forEach((k) => { if (antes[k] !== depois[k]) slot[k] = Math.floor(slot[k] * 10) / 10; });
    try { if (typeof recomputeProjectSlotPricing === 'function') recomputeProjectSlotPricing(slot); } catch (e) { /* segue */ }
    try { renderProjectCanvas(); } catch (e) { /* segue */ }
    try { markProjectDirty(); } catch (e) { /* segue */ }
    return r;
  };
})();
