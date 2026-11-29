// ==========================================================================
// ÍMÃ (2026-11-29) — liga/desliga + ímã de módulo SOLTO no chão.
// Matt: "quando jogo painel ou componente solto no chão, quero que ele se
// aproxime e se conecte com outros componentes ... podemos até ativar e
// desativar a proximidade, isso pode funcionar pra tudo".
//
// · Botão #po-proj-ima-btn na barra (ao lado do Colisão). Liga/desliga TODO
//   ímã de posição: o de parede (snapProjectSlotAxis), o das setas de esticar
//   (snapProjectEdge) e o novo do chão. Nasce LIGADO; lembra no navegador
//   (localStorage legno_proj_ima). O "gruda no piso" (altura ~0) fica sempre.
// · projectFloorMagnetSnap(slot, x, z, ignorar): chamado no arraste do módulo
//   solto (portal-08 handleProject3DFloorMove). Olha os módulos e paredes a
//   até IMA_PERTO_MM e paralelos ao módulo (±2°, em qualquer múltiplo de 90°):
//   encosta lado com lado e alinha as faces/bordas (frente com frente, fundo
//   com fundo, ponta com ponta) quando a diferença é ≤ IMA_RAIO_MM. Com o
//   Colisão ligado, nunca puxa pra dentro de outra peça.
// ==========================================================================
(function () {
  const IMA_RAIO_MM = 60;   // a menos disso, gruda
  const IMA_PERTO_MM = 200; // só olha peças a até isso de distância
  const IMA_PARALELO_RAD = 2 * Math.PI / 180;
  const LS = 'legno_proj_ima';

  let ligado = true;
  try { ligado = localStorage.getItem(LS) !== '0'; } catch (e) { /* ok */ }
  window.projectMagnetEnabled = ligado;

  const TXT = {
    pt: 'Ímã — ao arrastar, o módulo se aproxima e se alinha com os vizinhos (clique pra ligar/desligar)',
    en: 'Magnet — while dragging, a module snaps to and lines up with its neighbors (click to turn on/off)',
    es: 'Imán — al arrastrar, el módulo se acerca y se alinea con los vecinos (clic para activar/desactivar)'
  };
  function lang() {
    try { const l = (typeof currentLang !== 'undefined' && currentLang) || document.documentElement.lang || 'pt'; return String(l).slice(0, 2); } catch (e) { return 'pt'; }
  }
  function titulo() { return TXT[lang()] || TXT.en; }

  function setLigado(on) {
    ligado = !!on;
    window.projectMagnetEnabled = ligado;
    try { localStorage.setItem(LS, ligado ? '1' : '0'); } catch (e) { /* ok */ }
    const b = document.getElementById('po-proj-ima-btn');
    if (b) b.classList.toggle('active', ligado);
  }
  window.setProjectMagnetEnabled = setLigado;

  function criaBotao() {
    if (document.getElementById('po-proj-ima-btn')) return;
    const col = document.getElementById('po-proj-collision-btn');
    if (!col || !col.parentNode) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'po-proj-ima-btn';
    b.className = 'po-tb-icon-card po-tb-icon-only';
    b.title = titulo();
    b.setAttribute('aria-label', titulo());
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'
      + '<path d="M5 4v8a7 7 0 0 0 14 0V4"/><path d="M9 4v8a3 3 0 0 0 6 0V4"/><path d="M5 7.5h4M15 7.5h4"/></svg>'
      + '<i class="po-tb-dot"></i>';
    b.addEventListener('click', () => setLigado(!ligado));
    b.classList.toggle('active', ligado);
    col.parentNode.insertBefore(b, col.nextSibling);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', criaBotao);
  else criaBotao();
  setTimeout(criaBotao, 1500);

  // ---- liga/desliga os ímãs que já existiam (parede, setas de esticar) ----
  if (typeof snapProjectSlotAxis === 'function') {
    const orig = snapProjectSlotAxis;
    // eslint-disable-next-line no-global-assign
    snapProjectSlotAxis = function (raw) { return ligado ? orig.apply(this, arguments) : raw; };
  }
  if (typeof snapProjectEdge === 'function') {
    const orig = snapProjectEdge;
    // eslint-disable-next-line no-global-assign
    snapProjectEdge = function (raw) { return ligado ? orig.apply(this, arguments) : raw; };
  }

  // ---- ímã do módulo solto no chão ----
  function intervalos(b, cx, cz, ux, uz, vx, vz) {
    const bu = { x: Math.cos(b.angleRad), z: Math.sin(b.angleRad) };
    const bv = { x: -Math.sin(b.angleRad), z: Math.cos(b.angleRad) };
    let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
    [-1, 1].forEach((sa) => [-1, 1].forEach((si) => {
      const px = b.cx + bu.x * b.halfAlongMm * sa + bv.x * b.halfIntoMm * si - cx;
      const pz = b.cz + bu.z * b.halfAlongMm * sa + bv.z * b.halfIntoMm * si - cz;
      const pu = px * ux + pz * uz, pv = px * vx + pz * vz;
      if (pu < uMin) uMin = pu; if (pu > uMax) uMax = pu;
      if (pv < vMin) vMin = pv; if (pv > vMax) vMax = pv;
    }));
    return { uMin, uMax, vMin, vMax };
  }
  function paralelo(a, b) {
    const q = Math.PI / 2;
    let d = ((b - a) % q + q) % q;
    return Math.min(d, q - d) <= IMA_PARALELO_RAD;
  }

  function projectFloorMagnetSnap(slot, xMm, zMm, ignorar) {
    const nada = { x: xMm, z: zMm };
    if (!ligado || !slot || typeof projectSlotWorldBox3D !== 'function') return nada;
    const eu = projectSlotWorldBox3D(slot, { floorXMm: xMm, floorZMm: zMm });
    if (!eu) return nada;
    const a = eu.angleRad;
    const ux = Math.cos(a), uz = Math.sin(a), vx = -Math.sin(a), vz = Math.cos(a);
    const hA = eu.halfAlongMm, hI = eu.halfIntoMm;
    const grupo = (typeof projectActiveGroupSelectionIds === 'function' && projectActiveGroupSelectionIds(slot)) || null;

    const alvos = [];
    (projectSlots || []).forEach((s) => {
      if (s.id === slot.id || s.oculto) return;
      if (ignorar && ignorar.has && ignorar.has(s.id)) return;
      if (grupo && grupo.has && grupo.has(s.id)) return;
      if (slot.group_id && s.group_id === slot.group_id) return;
      const b = (typeof projectSlotCollisionBox3D === 'function') ? projectSlotCollisionBox3D(s) : projectSlotWorldBox3D(s);
      if (b) alvos.push({ b, parede: false });
    });
    if (typeof projectWallSegmentWorldBoxes === 'function') {
      projectWallSegmentWorldBoxes(null).forEach((b) => alvos.push({ b, parede: true }));
    }

    let du = null, dv = null;
    const pega = (atual, cand) => (Math.abs(cand) <= IMA_RAIO_MM && (atual == null || Math.abs(cand) < Math.abs(atual))) ? cand : atual;
    alvos.forEach(({ b, parede }) => {
      if (!paralelo(a, b.angleRad)) return;
      // altura: precisa estar perto em Y também (peça do teto não puxa a do chão)
      const gapY = Math.max(0, b.yMin - eu.yMax, eu.yMin - b.yMax);
      if (gapY > IMA_PERTO_MM) return;
      const r = intervalos(b, eu.cx, eu.cz, ux, uz, vx, vz);
      const gapU = Math.max(0, r.uMin - hA, -hA - r.uMax);
      const gapV = Math.max(0, r.vMin - hI, -hI - r.vMax);
      if (gapU > IMA_PERTO_MM || gapV > IMA_PERTO_MM) return;
      // encostar lado com lado
      du = pega(du, r.uMin - hA); du = pega(du, r.uMax + hA);
      dv = pega(dv, r.vMin - hI); dv = pega(dv, r.vMax + hI);
      if (!parede) {
        // alinhar bordas (ponta com ponta, frente com frente, fundo com fundo)
        du = pega(du, r.uMin + hA); du = pega(du, r.uMax - hA);
        dv = pega(dv, r.vMin + hI); dv = pega(dv, r.vMax - hI);
      }
    });
    if (du == null && dv == null) return nada;
    const ddu = du || 0, ddv = dv || 0;
    const em = (u, v) => ({ x: xMm + ux * u + vx * v, z: zMm + uz * u + vz * v });

    // Colisão ligada: não puxar pra dentro de outra peça.
    let livre = () => true;
    if (typeof projectCollisionEnabled !== 'undefined' && projectCollisionEnabled
      && typeof projectAllOtherSlotWorldBoxes === 'function' && typeof slotsOverlap3D === 'function') {
      const eps = (typeof PROJECT_COLLISION_EPS_MM !== 'undefined') ? PROJECT_COLLISION_EPS_MM : 0.5;
      const obst = projectAllOtherSlotWorldBoxes(slot).filter((o) => !slotsOverlap3D(
        projectSlotCollisionBox3D(slot, { floorXMm: xMm, floorZMm: zMm }), o, eps));
      livre = (p) => {
        const bx = projectSlotCollisionBox3D(slot, { floorXMm: p.x, floorZMm: p.z });
        return !obst.some((o) => slotsOverlap3D(bx, o, eps));
      };
    }
    const tent = [[ddu, ddv], [ddu, 0], [0, ddv]];
    for (const [u, v] of tent) {
      if (!u && !v) continue;
      const p = em(u, v);
      if (livre(p)) return p;
    }
    return nada;
  }
  window.projectFloorMagnetSnap = projectFloorMagnetSnap;

  // ---- ímã ao ESTICAR (2026-11-29, Matt: "quando estou esticando também quero
  // que deixe o ímã ligado pra chegar mais próximo da próxima linha onde o
  // mouse apontar") ----
  // projectMagnetLine(excluir, eixo, valor, perto):
  //  · excluir: Set de ids que não contam (a própria peça / o grupo);
  //  · eixo: {x,z} (direção no chão) ou 'y' (altura);
  //  · valor: posição da BORDA que está sendo puxada, em mm, medida nesse eixo
  //    (x*eixo.x + z*eixo.z; ou altura do chão);
  //  · perto: { cx, cz, meia } — centro da peça no chão e meia-largura no
  //    sentido perpendicular, pra só valer linha de peça que está perto.
  // Devolve o valor grudado na borda/face mais próxima (≤ IMA_ESTICA_MM) de
  // outro módulo ou parede, ou o valor como veio.
  const IMA_ESTICA_MM = 50;
  const IMA_ESTICA_PERTO_MM = 1500;
  function projectMagnetLine(excluir, eixo, valor, perto) {
    if (!ligado || typeof projectSlotWorldBox3D !== 'function') return valor;
    const alvos = [];
    (projectSlots || []).forEach((s) => {
      if (s.oculto || (excluir && excluir.has && excluir.has(s.id))) return;
      const b = projectSlotWorldBox3D(s);
      if (b) alvos.push(b);
    });
    if (eixo !== 'y' && typeof projectWallSegmentWorldBoxes === 'function') projectWallSegmentWorldBoxes(null).forEach((b) => alvos.push(b));
    let melhor = valor, dist = IMA_ESTICA_MM;
    const testa = (c) => { const d = Math.abs(c - valor); if (d <= dist) { dist = d; melhor = c; } };
    alvos.forEach((b) => {
      if (eixo === 'y') {
        if (perto && Math.hypot(b.cx - perto.cx, b.cz - perto.cz) > IMA_ESTICA_PERTO_MM + Math.max(b.halfAlongMm, b.halfIntoMm)) return;
        testa(b.yMin); testa(b.yMax);
        return;
      }
      if (!paralelo(Math.atan2(eixo.z, eixo.x), b.angleRad)) return;
      const px = -eixo.z, pz = eixo.x;
      const bu = { x: Math.cos(b.angleRad), z: Math.sin(b.angleRad) }, bv = { x: -Math.sin(b.angleRad), z: Math.cos(b.angleRad) };
      let aMin = Infinity, aMax = -Infinity, pMin = Infinity, pMax = -Infinity;
      [-1, 1].forEach((sa) => [-1, 1].forEach((si) => {
        const qx = b.cx + bu.x * b.halfAlongMm * sa + bv.x * b.halfIntoMm * si;
        const qz = b.cz + bu.z * b.halfAlongMm * sa + bv.z * b.halfIntoMm * si;
        const a = qx * eixo.x + qz * eixo.z, pp = qx * px + qz * pz;
        aMin = Math.min(aMin, a); aMax = Math.max(aMax, a); pMin = Math.min(pMin, pp); pMax = Math.max(pMax, pp);
      }));
      if (perto) {
        const pc = perto.cx * px + perto.cz * pz, m = perto.meia || 0;
        const gap = Math.max(0, pMin - (pc + m), (pc - m) - pMax);
        if (gap > IMA_ESTICA_PERTO_MM) return;
      }
      testa(aMin); testa(aMax);
    });
    return melhor;
  }
  window.projectMagnetLine = projectMagnetLine;

})();
