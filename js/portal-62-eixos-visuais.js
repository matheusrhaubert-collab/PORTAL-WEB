// ==========================================================================
// EIXOS VISÍVEIS NA PEÇA (2026-11-29) — Matt: "uma peça rotacionada ele
// rotaciona o eixo que devo clicar, então nunca sei se clico no X ou Y. O
// legal era colocar uma linha mostrando onde o eixo está passando".
// Segurando X / Y / Z, a peça selecionada (ou sendo arrastada) mostra o indicador na base:
//   X vermelho = largura (ao longo da parede / da própria peça girada)
//   Y verde    = altura
//   Z azul     = profundidade (aponta pra FRENTE da peça)
// Segurando X / Y / Z (trava de eixo, portal-57), aparece também uma linha
// longa da cor do eixo passando pela peça — é por ela que a peça vai andar.
// Só desenho na Vista 3D do editor; some dos prints (snapshot) e não entra
// na foto realista. Desligar: localStorage.legno_eixos_off = '1'.
// ==========================================================================
(function () {
  if (typeof THREE === 'undefined' || typeof ViewerProjectEdit === 'undefined' || !ViewerProjectEdit) return;
  try { if (localStorage.getItem('legno_eixos_off') === '1') return; } catch (e) { /* ok */ }

  const COR = { x: 0xd0342c, y: 0x2f9e55, z: 0x2f66d0 };
  let raiz = null, gizmo = null, linhas = null, escondido = false;

  function material(cor, opac) {
    return new THREE.MeshBasicMaterial({ color: cor, depthTest: false, depthWrite: false, transparent: true, opacity: opac == null ? 1 : opac });
  }
  function letra(txt, cor) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fillStyle = '#' + cor.toString(16).padStart(6, '0'); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 32, 34);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, depthWrite: false, sizeAttenuation: false }));
    sp.scale.set(0.035, 0.035, 1);
    sp.renderOrder = 1001;
    return sp;
  }
  function seta(cor) {
    const g = new THREE.Group();
    const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 10), material(cor));
    haste.position.y = 0.5;
    const ponta = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 14), material(cor));
    ponta.position.y = 1;
    haste.renderOrder = ponta.renderOrder = 1000;
    g.add(haste, ponta);
    g.userData = { haste, ponta };
    return g;
  }
  function monta() {
    raiz = new THREE.Group();
    raiz.name = 'legno-eixos';
    gizmo = { x: seta(COR.x), y: seta(COR.y), z: seta(COR.z), lx: letra('X', COR.x), ly: letra('Y', COR.y), lz: letra('Z', COR.z) };
    Object.values(gizmo).forEach((o) => raiz.add(o));
    linhas = {};
    ['x', 'y', 'z'].forEach((k) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 8), material(COR[k], 0.75));
      m.renderOrder = 999;
      m.visible = false;
      linhas[k] = m;
      raiz.add(m);
    });
  }
  const UP = new THREE.Vector3(0, 1, 0);
  function aponta(obj, dir) { obj.quaternion.setFromUnitVectors(UP, dir.clone().normalize()); }

  function alvo() {
    let id = null;
    try {
      if (typeof projectDrag3DState !== 'undefined' && projectDrag3DState && projectDrag3DState.slotId != null
        && projectDrag3DState.dragMode !== 'resize') id = projectDrag3DState.slotId;
    } catch (e) { /* ok */ }
    if (id == null && typeof selectedProjectSlotId !== 'undefined') id = selectedProjectSlotId;
    if (id == null) return null;
    return (projectSlots || []).find((s) => s.id === id && !s.oculto) || null;
  }
  function eixos(slot, b) {
    const isFloor = (typeof isFloorSlot === 'function') ? isFloorSlot(slot) : slot.placement === 'floor';
    if (!isFloor) {
      const wg = (getProjectWallGeometry() || []).find((w) => w.wallIndex === Number(slot.wall_index || 0));
      if (wg) return { u: new THREE.Vector3(wg.alongDirX, 0, wg.alongDirZ), v: new THREE.Vector3(wg.intoDirX, 0, wg.intoDirZ) };
    }
    return { u: new THREE.Vector3(Math.cos(b.angleRad), 0, Math.sin(b.angleRad)), v: new THREE.Vector3(-Math.sin(b.angleRad), 0, Math.cos(b.angleRad)) };
  }

  function atualiza() {
    requestAnimationFrame(atualiza);
    let scene = null;
    try { scene = ViewerProjectEdit.getScene && ViewerProjectEdit.getScene(); } catch (e) { scene = null; }
    if (!scene) return;
    if (!raiz) monta();
    if (raiz.parent !== scene) scene.add(raiz);
    const aba = document.getElementById('po-tab-projects');
    // só aparece enquanto X / Y / Z está apertada (29/11, Matt: "quando clico
    // em qualquer tecla dos eixos isso aparecer seria legal")
    const slot = (aba && aba.style.display !== 'none' && !escondido && window.projectEixoTravado) ? alvo() : null;
    const b = slot && typeof projectSlotWorldBox3D === 'function' ? projectSlotWorldBox3D(slot) : null;
    if (!b) { raiz.visible = false; return; }
    raiz.visible = true;
    const ex = eixos(slot, b);
    // a caixa de parede tem o centro sem o ajuste fino de altura da ilha
    const y0 = (b.yMin + ((slot.placement === 'floor') ? Number(slot.fineOffsetYMm || 0) : 0)) / 1000;
    const H = (b.yMax - b.yMin) / 1000;
    let base = new THREE.Vector3(b.cx / 1000, y0 + 0.01, b.cz / 1000);
    let meio = new THREE.Vector3(b.cx / 1000, y0 + H / 2, b.cz / 1000);
    // COMPONENTE selecionado por duplo clique (23/12): a linha passa por ELE
    let fr = null;
    try {
      if (typeof projectSelectedPiece !== 'undefined' && projectSelectedPiece && projectSelectedPiece.slotId === slot.id
        && !(typeof projectDrag3DState !== 'undefined' && projectDrag3DState)) fr = ViewerProjectEdit.getPieceFrame(slot.id, projectSelectedPiece.pieceId);
    } catch (e) { fr = null; }
    if (fr) { base = new THREE.Vector3(fr.center.x, fr.center.y, fr.center.z); meio = base.clone(); }
    const tam = Math.max(0.25, Math.min(0.6, Math.max(b.halfAlongMm, b.halfIntoMm, (b.yMax - b.yMin) / 2) / 1000 * 0.9));
    const v3 = (q) => new THREE.Vector3(q.x, q.y, q.z);
    const dirs = fr ? { x: v3(fr.axes.x), y: v3(fr.axes.y), z: v3(fr.axes.z) } : { x: ex.u, y: UP.clone(), z: ex.v };
    ['x', 'y', 'z'].forEach((k) => {
      const s = gizmo[k];
      s.position.copy(base);
      aponta(s, dirs[k]);
      s.scale.set(1, tam, 1);
      // a ponta não estica junto
      s.userData.ponta.scale.set(1, 1 / tam, 1);
      const lb = gizmo['l' + k];
      lb.position.copy(base).addScaledVector(dirs[k], tam + 0.07);
    });
    const trava = window.projectEixoTravado;
    ['x', 'y', 'z'].forEach((k) => {
      const ln = linhas[k];
      ln.visible = trava === k;
      if (!ln.visible) return;
      ln.position.copy(meio);
      aponta(ln, dirs[k]);
      ln.scale.set(1, 40, 1);
    });
    // o eixo travado fica destacado, os outros apagados
    ['x', 'y', 'z'].forEach((k) => {
      const op = !trava || trava === k ? 1 : 0.25;
      [gizmo[k].userData.haste, gizmo[k].userData.ponta].forEach((m) => { m.material.opacity = op; });
      gizmo['l' + k].material.opacity = op;
    });
  }
  requestAnimationFrame(atualiza);

  // fora dos prints / imagens tiradas da cena
  if (typeof ViewerProjectEdit.snapshot === 'function') {
    const orig = ViewerProjectEdit.snapshot;
    ViewerProjectEdit.snapshot = function () {
      const antes = raiz ? raiz.visible : false;
      escondido = true;
      if (raiz) raiz.visible = false;
      try { return orig.apply(this, arguments); } finally { escondido = false; if (raiz) raiz.visible = antes; }
    };
  }
  // plano técnico / exportações desenham a MESMA cena com câmera própria:
  // o indicador some enquanto rodam
  function embrulhaEscondendo(nome) {
    const orig = window[nome];
    if (typeof orig !== 'function') return;
    window[nome] = function () {
      escondido = true;
      if (raiz) raiz.visible = false;
      let r;
      try { r = orig.apply(this, arguments); } catch (e) { escondido = false; throw e; }
      if (r && typeof r.then === 'function') return r.finally(() => { escondido = false; });
      escondido = false;
      return r;
    };
  }
  setTimeout(() => {
    ['generateProjectTechPlan', 'generateArGlbForProject', 'exportProjectToSketchUp', 'generateClientProposalPDF', 'generateOrderProposalPDF'].forEach(embrulhaEscondendo);
  }, 0);
  // exportação (AR / GLB) usa a mesma cena: tira junto
  if (typeof ViewerProjectEdit.getScene === 'function') {
    window.LegnoEixos = { esconder: (on) => { escondido = !!on; if (raiz) raiz.visible = !on && raiz.visible; } };
  }
})();
