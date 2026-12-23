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
  // MODO PRECISO (23/12): eixo travado (X/Y/Z) + Shift = sem ímã nenhum.
  const imaOn = () => ligado && !(window.projectEixoPreciso && window.projectEixoPreciso());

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
    snapProjectSlotAxis = function (raw) { return imaOn() ? orig.apply(this, arguments) : raw; };
  }
  if (typeof snapProjectEdge === 'function') {
    const orig = snapProjectEdge;
    // eslint-disable-next-line no-global-assign
    snapProjectEdge = function (raw) { return imaOn() ? orig.apply(this, arguments) : raw; };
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
    if (!imaOn() || !slot || typeof projectSlotWorldBox3D !== 'function') return nada;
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
      const b = (typeof projectSlotCollisionBox3D === 'function') ? projectSlotCollisionBox3D(s, null, slot) : projectSlotWorldBox3D(s);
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
    if (!imaOn() || typeof projectSlotWorldBox3D !== 'function') return valor;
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

  // ---- COLISÃO AO ESTICAR (2026-11-29, Matt: "não está colidindo com o
  // outro painel") ----
  // Só o ARRASTAR conferia colisão; esticar pela seta atravessava qualquer
  // peça. Com o botão Colisão ligado, depois de cada passo do esticar confere
  // a caixa nova contra as outras peças e paredes (as que já se cruzavam no
  // começo do esticar não contam) e, se entrou em alguma, volta até o ponto
  // em que só encosta.
  // Vale também pro ARRASTAR de peça conectada na face de outro módulo
  // (prateleira presa no painel, tampo em cima do gabinete): esse arraste
  // desliza pela face e também nunca conferia colisão.
  function protegeColisao(nome, depoisDeMexer) {
    if (typeof window[nome] !== 'function') return;
    const CAMPOS = ['width_mm', 'height_mm', 'depth_mm', 'x_mm', 'floor_x_mm', 'floor_z_mm', 'floor_height_mm',
      'attached_slide_right_mm', 'attached_slide_up_mm', 'attached_slide_normal_mm'];
    const foto = (s) => { const o = {}; CAMPOS.forEach((k) => { o[k] = s[k]; }); return o; };
    const mistura = (s, a, b, t) => CAMPOS.forEach((k) => {
      const va = Number(a[k]), vb = Number(b[k]);
      if (a[k] == null && b[k] == null) return;
      s[k] = (isFinite(va) && isFinite(vb)) ? va + (vb - va) * t : (t < 1 ? a[k] : b[k]);
    });
    const orig = window[nome];
    window[nome] = function (state, slot, ev) {
      const ligada = (typeof projectCollisionEnabled !== 'undefined') && projectCollisionEnabled
        && typeof projectAllOtherSlotWorldBoxes === 'function' && typeof slotsOverlap3D === 'function';
      if (!ligada || !slot) return orig.apply(this, arguments);
      const eps = (typeof PROJECT_COLLISION_EPS_MM !== 'undefined') ? PROJECT_COLLISION_EPS_MM : 0.5;
      const caixa = () => {
        if (slot.attached_to_slot_id != null && typeof resolveModuleFaceAttachments === 'function') resolveModuleFaceAttachments();
        return projectSlotCollisionBox3D(slot);
      };
      if (!state.colObst) {
        const b0 = caixa();
        const pai = slot.attached_to_slot_id != null ? projectSlots.find((x) => x.id === slot.attached_to_slot_id) : null;
        const bPai = pai ? projectSlotCollisionBox3D(pai) : null;
        state.colObst = projectAllOtherSlotWorldBoxes(slot)
          .filter((o) => !slotsOverlap3D(b0, o, eps))
          .filter((o) => !bPai || !(o.cx === bPai.cx && o.cz === bPai.cz && o.yMin === bPai.yMin)); // a peça onde está presa não é obstáculo
      }
      const antes = foto(slot);
      const r = orig.apply(this, arguments);
      const depois = foto(slot);
      const bate = () => { const b = caixa(); return !!b && state.colObst.some((o) => slotsOverlap3D(b, o, eps)); };
      if (!bate()) return r;
      let lo = 0, hi = 1;
      for (let i = 0; i < 22; i++) {
        const mid = (lo + hi) / 2;
        mistura(slot, antes, depois, mid);
        if (bate()) hi = mid; else lo = mid;
      }
      mistura(slot, antes, depois, lo);
      caixa();
      depoisDeMexer(state, slot);
      return r;
    };
  }
  protegeColisao('handleProject3DResizeMove', (state, slot) => {
    try { recomputeProjectSlotPricing(slot); } catch (e) { /* ok */ }
    renderProjectCanvas();
    if (typeof refreshProject3DResizeArrows === 'function') refreshProject3DResizeArrows();
  });
  protegeColisao('handleProjectAttachedFaceMove', (state, slot) => {
    if (state.group) {
      state.group.position.set(Number(slot.floor_x_mm || 0) / 1000, Number(slot.floor_height_mm || 0) / 1000, Number(slot.floor_z_mm || 0) / 1000);
      if (ViewerProjectEdit.updateHoverHighlight) ViewerProjectEdit.updateHoverHighlight();
    }
  });


  // ---- TRAVA DE EIXO segurando X / Y / Z (2026-11-29) ----
  // Matt: "criar um atalho x, y e z que ao pressionar essas teclas e
  // movimentar qualquer objeto na cena ele só vai correr no eixo selecionado,
  // e com ímã ligado pra conectar nos outros objetos".
  //  · X = ao longo da largura (da parede, ou da própria peça solta);
  //  · Z = profundidade (frente/trás) — peça de parede não sai da parede;
  //  · Y = altura (sobe/desce), o resto fica parado.
  // Segura a tecla durante o arraste (pode apertar no meio dele); soltou,
  // volta ao arraste livre. O ímã continua valendo no eixo travado.
  window.projectEixoTravado = null;
  // MODO PRECISO (23/12, Matt: "apertar um desses 3 mais shift, ele ignorar os
  // ímãs e andar mais devagar... mas ainda deve respeitar a colisão"): com o
  // eixo travado, Shift desliga os ímãs (e o gruda no piso) e o móvel/peça anda
  // FINO_FATOR do que o mouse anda. Pode apertar e soltar Shift no meio do
  // arraste: a peça continua de onde está, sem pulo.
  const FINO_FATOR = 0.15;
  let shiftAp = false;
  window.projectEixoPreciso = () => !!(window.projectEixoTravado && shiftAp);
  function veShift(ev) {
    const on = !!ev.shiftKey;
    if (on === shiftAp) return;
    shiftAp = on;
    selo();
  }
  ['keydown', 'keyup', 'pointerdown', 'pointermove'].forEach((n) => window.addEventListener(n, veShift, true));
  // Ponteiro "lento": devolve {clientX, clientY} de mentira pro arraste de
  // MÓDULO (portal-08) e de PEÇA (portal-06c). Ligou/desligou o modo preciso:
  // marca state.reancora, e quem arrasta refaz o ponto de agarre onde a peça está.
  window.projectPonteiroPreciso = function (state, ev, x0, y0) {
    if (state.freeMode) { state.pfino = null; return ev; }
    const on = window.projectEixoPreciso();
    let p = state.pfino;
    if (!p) {
      if (!on) return ev;
      p = state.pfino = { on: false, x: state.ultX != null ? state.ultX : x0, y: state.ultY != null ? state.ultY : y0, rx: 0, ry: 0 };
    }
    if (on !== p.on) {
      p.on = on; p.rx = ev.clientX; p.ry = ev.clientY;
      state.reancora = true; state.eixoAnc = null;
    } else {
      const f = on ? FINO_FATOR : 1;
      p.x += (ev.clientX - p.rx) * f; p.y += (ev.clientY - p.ry) * f;
      p.rx = ev.clientX; p.ry = ev.clientY;
    }
    return { clientX: p.x, clientY: p.y, pointerId: ev.pointerId, pointerType: ev.pointerType, shiftKey: ev.shiftKey, altKey: ev.altKey, buttons: ev.buttons };
  };
  function selo() {
    let b = document.getElementById('po-eixo-selo');
    if (!b) {
      b = document.createElement('div'); b.id = 'po-eixo-selo';
      b.style.cssText = 'position:fixed;left:50%;top:84px;transform:translateX(-50%);z-index:3700;padding:6px 14px;border-radius:999px;font:600 13px system-ui,sans-serif;color:#fff;pointer-events:none;display:none;box-shadow:0 4px 14px rgba(0,0,0,.25)';
      document.body.appendChild(b);
    }
    const e = window.projectEixoTravado;
    const cor = { x: '#c0392b', y: '#2f8f4f', z: '#2f62c0' };
    const txt = { pt: 'Eixo ' , en: 'Axis ', es: 'Eje ' };
    if (!e) { b.style.display = 'none'; return; }
    b.style.background = cor[e];
    const fino = { pt: ' · preciso (sem ímã)', en: ' · precise (no magnet)', es: ' · preciso (sin imán)' };
    b.textContent = (txt[lang()] || txt.en) + e.toUpperCase() + (shiftAp ? (fino[lang()] || fino.en) : '');
    b.style.display = 'block';
  }
  function abaProjetos() { const t = document.getElementById('po-tab-projects'); return !!(t && t.style.display !== 'none'); }
  document.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = String(ev.key || '').toLowerCase();
    if (k !== 'x' && k !== 'y' && k !== 'z') return;
    const el = document.activeElement;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
    if (!abaProjetos()) return;
    if (window.projectEixoTravado !== k) { window.projectEixoTravado = k; selo(); }
  });
  function solta(ev) {
    const k = ev && String(ev.key || '').toLowerCase();
    if (ev && ev.type === 'keyup' && k !== window.projectEixoTravado) return;
    if (window.projectEixoTravado) { window.projectEixoTravado = null; selo(); }
  }
  document.addEventListener('keyup', solta);
  window.addEventListener('blur', solta);

  // eixo (no chão) da peça: X = largura dela, Z = profundidade
  function eixosDa(slot) {
    const b = projectSlotWorldBox3D(slot);
    const a = b ? b.angleRad : 0;
    return { u: { x: Math.cos(a), z: Math.sin(a) }, v: { x: -Math.sin(a), z: Math.cos(a) } };
  }
  function ancora(state, slot, extra) {
    const e = window.projectEixoTravado;
    if (!state.eixoAnc || state.eixoAnc.eixo !== e) {
      state.eixoAnc = Object.assign({
        eixo: e,
        fx: Number(slot.floor_x_mm || 0), fz: Number(slot.floor_z_mm || 0),
        x: Number(slot.x_mm || 0), h: Number(slot.floor_height_mm || 0)
      }, extra || {});
    }
    return state.eixoAnc;
  }
  // Peça SOLTA no chão: prende (x, z) na linha do eixo travado.
  window.projectEixoChao = function (state, slot, xMm, zMm) {
    const e = window.projectEixoTravado;
    if (!e || e === 'y') { state.eixoAnc = null; return { x: xMm, z: zMm }; }
    const an = ancora(state, slot);
    const ax = eixosDa(slot)[e === 'x' ? 'u' : 'v'];
    const t = (xMm - an.fx) * ax.x + (zMm - an.fz) * ax.z;
    return { x: an.fx + ax.x * t, z: an.fz + ax.z * t };
  };
  // Colisão da peça solta com X/Z travado: anda SÓ na linha do eixo e para ao
  // encostar (a conta geral separa x e z do ambiente e tirava peça girada da linha).
  window.projectColisaoNoEixo = function (slot, xMm, zMm, px, pz) {
    if (!projectCollisionEnabled) return { x: xMm, y: zMm };
    const eps = (typeof PROJECT_COLLISION_EPS_MM !== 'undefined') ? PROJECT_COLLISION_EPS_MM : 0.5;
    const em = (t) => projectSlotCollisionBox3D(slot, { floorXMm: px + (xMm - px) * t, floorZMm: pz + (zMm - pz) * t });
    const obst = projectAllOtherSlotWorldBoxes(slot).filter((o) => !slotsOverlap3D(em(0), o, eps));
    const t = maxClearParamAlongPath(em, obst, eps);
    return { x: px + (xMm - px) * t, y: pz + (zMm - pz) * t };
  };
  // Peça CONECTADA na face de outra: prende o deslize (direita/cima da face) na
  // linha do eixo travado. Eixo que sai da face = parada (ela não larga a face).
  window.projectEixoFace = function (state, slot, g, rM, uM) {
    const e = window.projectEixoTravado;
    if (!e) { state.eixoAnc = null; return { r: rM, u: uM }; }
    const an = ancora(state, slot, { r: Number(slot.attached_slide_right_mm || 0) / 1000, u: Number(slot.attached_slide_up_mm || 0) / 1000 });
    const ex = eixosDa(slot);
    const a = e === 'y' ? { x: 0, y: 1, z: 0 } : { x: ex[e === 'x' ? 'u' : 'v'].x, y: 0, z: ex[e === 'x' ? 'u' : 'v'].z };
    const ar = a.x * g.right.x + a.y * g.right.y + a.z * g.right.z;
    const au = a.x * g.up.x + a.y * g.up.y + a.z * g.up.z;
    const t = (rM - an.r) * ar + (uM - an.u) * au;
    return { r: an.r + ar * t, u: an.u + au * t };
  };
  // Peça SOLTA no chão, eixo Y: sobe/desce pelo movimento vertical do mouse.
  window.projectEixoAlturaChao = function (state, slot, ev) {
    const an = ancora(state, slot, { cy: ev.clientY, cx: ev.clientX });
    if (an.cy == null) { an.cy = ev.clientY; an.cx = ev.clientX; }
    const H = Number(slot.height_mm || 0);
    const origem = { x: an.fx / 1000, y: (an.h + H / 2) / 1000, z: an.fz / 1000 };
    const sv = (typeof projectScreenVecPerMeter === 'function') ? projectScreenVecPerMeter(origem, { x: 0, y: 1, z: 0 }) : null;
    if (!sv) return;
    const n2 = sv.x * sv.x + sv.y * sv.y;
    if (n2 < 1) return;
    let h = an.h + (((ev.clientX - an.cx) * sv.x + (ev.clientY - an.cy) * sv.y) / n2) * 1000;
    // ímã: base ou topo gruda na linha mais perto
    if (typeof projectMagnetLine === 'function') {
      const ex = new Set([slot.id]);
      const pert = { cx: an.fx, cz: an.fz, meia: Number(slot.width_mm || 0) / 2 };
      const hb = projectMagnetLine(ex, 'y', h, pert), ht = projectMagnetLine(ex, 'y', h + H, pert) - H;
      const db = Math.abs(hb - h), dt = Math.abs(ht - h);
      if (db > 0.01 || dt > 0.01) h = (db > 0.01 && (dt <= 0.01 || db <= dt)) ? hb : ht;
    }
    h = Math.max(0, h);
    if (h <= 15 && !window.projectEixoPreciso()) h = 0;
    // colisão ligada: não entra em outra peça
    if (typeof projectCollisionEnabled !== 'undefined' && projectCollisionEnabled && typeof projectAllOtherSlotWorldBoxes === 'function') {
      const eps = (typeof PROJECT_COLLISION_EPS_MM !== 'undefined') ? PROJECT_COLLISION_EPS_MM : 0.5;
      const antes = projectSlotCollisionBox3D(slot);
      const obst = projectAllOtherSlotWorldBoxes(slot).filter((o) => !slotsOverlap3D(antes, o, eps));
      if (window.projectEixoPreciso() && typeof maxClearParamAlongPath === 'function') {
        // preciso: anda até encostar, em vez de parar um passo antes
        const h0 = Number(slot.floor_height_mm || 0), h1 = h;
        h = h0 + (h1 - h0) * maxClearParamAlongPath((t) => projectSlotCollisionBox3D(slot, { floorXMm: an.fx, floorZMm: an.fz, floorHeightMm: h0 + (h1 - h0) * t }), obst, eps);
      }
      const bx = projectSlotCollisionBox3D(slot, { floorXMm: an.fx, floorZMm: an.fz, floorHeightMm: h });
      if (obst.some((o) => slotsOverlap3D(bx, o, eps))) return;
    }
    slot.floor_x_mm = an.fx; slot.floor_z_mm = an.fz;
    slot.floor_height_mm = h;
    if (state.group) {
      state.group.position.x = an.fx / 1000; state.group.position.z = an.fz / 1000;
      state.group.position.y = (h + Number(slot.fineOffsetYMm || 0)) / 1000;
      if (ViewerProjectEdit.updateHoverHighlight) ViewerProjectEdit.updateHoverHighlight();
      if (typeof applyProjectGroupCoDragPreview === 'function') applyProjectGroupCoDragPreview(state);
      if (ViewerProjectEdit.updateMultiHighlight) ViewerProjectEdit.updateMultiHighlight();
    }
  };
  // Peça de PAREDE: X = só ao longo da parede, Y = só altura (Z não sai da parede).
  window.projectEixoParede = function (state, slot, xMm, yMm) {
    const e = window.projectEixoTravado;
    if (!e) { state.eixoAnc = null; return { x: xMm, y: yMm }; }
    const an = ancora(state, slot);
    if (e === 'x') return { x: xMm, y: an.h };
    if (e === 'y') return { x: an.x, y: yMm };
    return { x: an.x, y: an.h };
  };


})();
