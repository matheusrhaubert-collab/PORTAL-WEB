// ==========================================================================
// ESTICAR O GRUPO PELAS SETAS (2026-11-29) — Matt: "ao favoritar um grupo ou
// conjunto de componentes, habilitar as setas pro conjunto, de forma que ele
// estique ou puxe em todos os sentidos dentro do mínimo e máximo de cada
// peça. Como se eu criasse uma composição de fábrica editável".
//
// Grupo salvo selecionado (= travado, projectLockedGroupMembers) ganha setas
// de largura (esq/dir), altura (cima/baixo) e profundidade (frente; trás só
// se nenhum membro é de parede). Vale pra qualquer grupo, inclusive o que
// veio de um Favorito.
//
// Regra de distribuição (1D por eixo, no referencial do grupo):
//  · as bordas de todas as peças cortam o eixo em trechos;
//  · trecho ELÁSTICO = coberto só por peças que esticam nesse eixo
//    (mín ≠ máx, sem medida travada); trecho com peça fixa (ex. painel de
//    19 mm na largura) ou vazio entre peças = RÍGIDO;
//  · o quanto a seta andou é repartido entre os trechos elásticos na
//    proporção do tamanho deles; peça cresce o que os trechos dela crescem,
//    e anda junto o que cresceu antes dela;
//  · lado da seta anda, lado oposto fica parado;
//  · a seta para quando qualquer peça chega no mínimo/máximo dela.
// Peças giradas 90° (ilhas) trocam largura ↔ profundidade. Grupo com peças
// em paredes diferentes ou em ângulo torto não ganha setas.
// ==========================================================================
(function () {
  if (typeof refreshProject3DResizeArrows !== 'function' || typeof projectLockedGroupMembers !== 'function') return;
  const GAP_M = (typeof PROJECT_ARROW_GAP_M !== 'undefined') ? PROJECT_ARROW_GAP_M : 0.06;
  const TOL_RAD = 1 * Math.PI / 180;
  const EPS = 0.5;

  const isFloor = (s) => (typeof isFloorSlot === 'function') ? isFloorSlot(s) : s.placement === 'floor';

  function limites(slot, dim) {
    const m = slot.module || {};
    const ax = (typeof projectSlotResizableAxes === 'function') ? projectSlotResizableAxes(slot) : {};
    const travado = (dim === 'width' && m.width_locked) || (dim === 'height' && m.height_locked);
    const cur = Number(slot[dim + '_mm'] || 0);
    if (!ax[dim] || travado || (dim === 'width' && typeof projectSlotLarguraFixa === 'function' && projectSlotLarguraFixa(slot))) {
      return { elastico: false, min: cur, max: cur };
    }
    const min = Number(m[dim + '_min_mm'] || 0);
    let max = (typeof projectSlotClampedDimensionMm === 'function') ? projectSlotClampedDimensionMm(slot, dim, 1e7) : Number(m[dim + '_max_mm'] || Infinity);
    if (!(max > 0)) max = Infinity;
    return { elastico: max > min + EPS, min: Math.min(min, cur), max: Math.max(max, cur) };
  }

  // Referencial do grupo + intervalo de cada peça nos 3 eixos.
  function montaQuadro(membros) {
    if (!membros || membros.length < 2) return null;
    const anc = membros.find((s) => s.id === selectedProjectSlotId) || membros[0];
    const bA = projectSlotWorldBox3D(anc);
    if (!bA) return null;
    const a = bA.angleRad;
    const u = { x: Math.cos(a), z: Math.sin(a) };
    let v = { x: -Math.sin(a), z: Math.cos(a) };
    const temParede = membros.some((s) => !isFloor(s));
    let paredeIdx = null;
    if (temParede) {
      const ps = new Set(membros.filter((s) => !isFloor(s)).map((s) => Number(s.wall_index || 0)));
      if (ps.size > 1) return null;
      paredeIdx = [...ps][0];
      const wg = (getProjectWallGeometry() || []).find((w) => w.wallIndex === paredeIdx);
      if (!wg) return null;
      // parede manda no referencial: u = ao longo dela, v = pra dentro do ambiente
      const aw = Math.atan2(wg.alongDirZ, wg.alongDirX);
      u.x = wg.alongDirX; u.z = wg.alongDirZ;
      v = { x: wg.intoDirX, z: wg.intoDirZ };
      if (Math.abs(Math.sin(aw - a)) > Math.sin(TOL_RAD) && Math.abs(Math.cos(aw - a)) > Math.sin(TOL_RAD)) return null;
    }
    const itens = [];
    for (const s of membros) {
      const b = projectSlotWorldBox3D(s);
      if (!b || !s.module) return null;
      const d = b.angleRad - Math.atan2(u.z, u.x);
      const q = d / (Math.PI / 2);
      const k = Math.round(q);
      if (Math.abs(q - k) * (Math.PI / 2) > TOL_RAD) return null;   // ângulo torto
      const troca = Math.abs(k) % 2 === 1;                            // girada 90°
      if (!isFloor(s) && troca) return null;
      // intervalos u, v
      const bu = { x: Math.cos(b.angleRad), z: Math.sin(b.angleRad) };
      const bv = { x: -Math.sin(b.angleRad), z: Math.cos(b.angleRad) };
      let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
      [-1, 1].forEach((sa) => [-1, 1].forEach((si) => {
        const px = b.cx + bu.x * b.halfAlongMm * sa + bv.x * b.halfIntoMm * si;
        const pz = b.cz + bu.z * b.halfAlongMm * sa + bv.z * b.halfIntoMm * si;
        const pu = px * u.x + pz * u.z, pv = px * v.x + pz * v.z;
        uMin = Math.min(uMin, pu); uMax = Math.max(uMax, pu); vMin = Math.min(vMin, pv); vMax = Math.max(vMax, pv);
      }));
      const dimU = troca ? 'depth' : 'width', dimV = troca ? 'width' : 'depth';
      itens.push({
        slot: s, box: b, parede: !isFloor(s),
        eixos: {
          u: { lo: uMin, hi: uMax, dim: dimU, lim: limites(s, dimU) },
          v: { lo: vMin, hi: vMax, dim: dimV, lim: limites(s, dimV) },
          y: { lo: b.yMin, hi: b.yMax, dim: 'height', lim: limites(s, 'height') }
        },
        inicio: {
          width_mm: s.width_mm, height_mm: s.height_mm, depth_mm: s.depth_mm, x_mm: s.x_mm,
          floor_x_mm: s.floor_x_mm, floor_z_mm: s.floor_z_mm, floor_height_mm: s.floor_height_mm
        }
      });
    }
    const quadro = { dirU: u, dirV: v, itens, temParede };
    ['u', 'v', 'y'].forEach((e) => {
      quadro[e] = {
        lo: Math.min(...itens.map((i) => i.eixos[e].lo)),
        hi: Math.max(...itens.map((i) => i.eixos[e].hi))
      };
      quadro[e].plano = planoDoEixo(itens, e);
    });
    return quadro;
  }

  // Trechos do eixo + fração elástica de cada peça.
  function planoDoEixo(itens, e) {
    const pts = [];
    itens.forEach((i) => { pts.push(i.eixos[e].lo, i.eixos[e].hi); });
    pts.sort((p, q) => p - q);
    const br = [];
    pts.forEach((p) => { if (!br.length || p - br[br.length - 1] > EPS) br.push(p); });
    const trechos = [];
    for (let k = 0; k < br.length - 1; k++) {
      const a = br[k], b = br[k + 1], meio = (a + b) / 2;
      const cobre = itens.filter((i) => i.eixos[e].lo < meio && i.eixos[e].hi > meio);
      const elastico = cobre.length > 0 && cobre.every((i) => i.eixos[e].lim.elastico);
      trechos.push({ a, b, len: b - a, elastico });
    }
    const somaEl = trechos.filter((t) => t.elastico).reduce((s, t) => s + t.len, 0);
    // limites do delta total: cada peça cresce D * f
    let dMin = -Infinity, dMax = Infinity;
    itens.forEach((i) => {
      const ex = i.eixos[e];
      const elDentro = trechos.filter((t) => t.elastico && t.a >= ex.lo - EPS && t.b <= ex.hi + EPS).reduce((s, t) => s + t.len, 0);
      const f = somaEl > 0 ? elDentro / somaEl : 0;
      ex.f = f;
      if (f > 1e-9) {
        const len = ex.hi - ex.lo;
        dMax = Math.min(dMax, (ex.lim.max - len) / f);
        dMin = Math.max(dMin, (ex.lim.min - len) / f);
      }
    });
    return { trechos, somaEl, dMin: Math.min(0, dMin), dMax: Math.max(0, dMax) };
  }

  // Coordenada nova de c, com D repartido; ancorado embaixo (lado +) ou em cima (lado −).
  function mapeia(plano, c, D, ladoMais) {
    if (!(plano.somaEl > 0)) return c;
    let antes = 0, depois = 0;
    plano.trechos.forEach((t) => {
      if (!t.elastico) return;
      const d = D * t.len / plano.somaEl;
      if (t.b <= c + EPS) antes += d; else if (t.a >= c - EPS) depois += d;
      else { const fr = (c - t.a) / t.len; antes += d * fr; depois += d * (1 - fr); }
    });
    return ladoMais ? c + antes : c - depois;
  }

  function aplica(quadro, e, D, ladoMais) {
    const pl = quadro[e].plano;
    D = Math.max(pl.dMin, Math.min(pl.dMax, D));
    quadro.itens.forEach((it) => {
      const s = it.slot, ini = it.inicio;
      Object.assign(s, ini);
      const ex = it.eixos[e];
      const lo = mapeia(pl, ex.lo, D, ladoMais), hi = mapeia(pl, ex.hi, D, ladoMais);
      const len = Math.max(1, Math.round((hi - lo) * 10) / 10);
      const dLo = lo - ex.lo, dHi = hi - ex.hi;
      if (Math.abs(dLo) < 0.01 && Math.abs(dHi) < 0.01) return;
      s[ex.dim + '_mm'] = len;
      if (e === 'y') {
        s.floor_height_mm = Math.max(0, Number(ini.floor_height_mm || 0) + dLo);
        return;
      }
      const dc = (dLo + dHi) / 2;                    // quanto o centro andou nesse eixo
      const dir = e === 'u' ? quadro.dirU : quadro.dirV;
      if (!it.parede) {
        s.floor_x_mm = Number(ini.floor_x_mm || 0) + dir.x * dc;
        s.floor_z_mm = Number(ini.floor_z_mm || 0) + dir.z * dc;
      } else if (e === 'u') {
        // x_mm = borda da parede mais perto da origem; u pode estar ao contrário da parede
        const wg = (getProjectWallGeometry() || []).find((w) => w.wallIndex === Number(s.wall_index || 0));
        const sinal = wg ? Math.sign(wg.alongDirX * quadro.dirU.x + wg.alongDirZ * quadro.dirU.z) || 1 : 1;
        const novoCentro = Number(ini.x_mm || 0) + Number(ini.width_mm || 0) / 2 + sinal * dc;
        s.x_mm = novoCentro - len / 2;
      }
      // parede no eixo v: encostada na parede, só a profundidade muda
    });
    return D;
  }

  // ---- setas ----
  function setasDoGrupo() {
    const membros = projectLockedGroupMembers();
    const q = montaQuadro(membros);
    if (!q) return null;
    const spec = [];
    const cu = (q.u.lo + q.u.hi) / 2, cv = (q.v.lo + q.v.hi) / 2, cy = (q.y.lo + q.y.hi) / 2;
    const P = (pu, pv, py) => ({
      x: (q.dirU.x * pu + q.dirV.x * pv) / 1000, y: py / 1000, z: (q.dirU.z * pu + q.dirV.z * pv) / 1000
    });
    const gap = GAP_M * 1000;
    const tem = (e) => q[e].plano.somaEl > 0;
    if (tem('u')) {
      spec.push({ axis: 'grp-u+', dir: { x: q.dirU.x, y: 0, z: q.dirU.z }, position: P(q.u.hi + gap, cv, cy) });
      spec.push({ axis: 'grp-u-', dir: { x: -q.dirU.x, y: 0, z: -q.dirU.z }, position: P(q.u.lo - gap, cv, cy) });
    }
    if (tem('y')) {
      spec.push({ axis: 'grp-y+', dir: { x: 0, y: 1, z: 0 }, position: P(cu, cv, q.y.hi + gap) });
      if (q.y.lo > 1) spec.push({ axis: 'grp-y-', dir: { x: 0, y: -1, z: 0 }, position: P(cu, cv, q.y.lo - gap) });
    }
    if (tem('v')) {
      spec.push({ axis: 'grp-v+', dir: { x: q.dirV.x, y: 0, z: q.dirV.z }, position: P(cu, q.v.hi + gap, cy) });
      if (!q.temParede) spec.push({ axis: 'grp-v-', dir: { x: -q.dirV.x, y: 0, z: -q.dirV.z }, position: P(cu, q.v.lo - gap, cy) });
    }
    return spec.length ? spec : null;
  }

  const origSetas = refreshProject3DResizeArrows;
  // eslint-disable-next-line no-global-assign
  refreshProject3DResizeArrows = function () {
    const r = origSetas.apply(this, arguments);
    try {
      if (projectLockedGroupMembers() && ViewerProjectEdit && ViewerProjectEdit.setResizeArrows
        && !(typeof projectCameraModeOn !== 'undefined' && projectCameraModeOn)) {
        const spec = setasDoGrupo();
        if (spec) ViewerProjectEdit.setResizeArrows(spec, typeof projectIsTouchDevice === 'function' && projectIsTouchDevice());
      }
    } catch (e) { /* sem setas */ }
    return r;
  };

  // ---- arraste ----
  let arr = null;
  document.addEventListener('pointerdown', (ev) => {
    if (!ViewerProjectEdit || !ViewerProjectEdit.pickResizeArrowAt) return;
    if (!projectLockedGroupMembers()) return;
    const hit = ViewerProjectEdit.pickResizeArrowAt(ev.clientX, ev.clientY);
    if (!hit || String(hit.axis).indexOf('grp-') !== 0) return;
    const q = montaQuadro(projectLockedGroupMembers());
    if (!q) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    const e = hit.axis.charAt(4), ladoMais = hit.axis.charAt(5) === '+';
    const dir = e === 'y' ? { x: 0, y: ladoMais ? 1 : -1, z: 0 }
      : { x: (e === 'u' ? q.dirU.x : q.dirV.x) * (ladoMais ? 1 : -1), y: 0, z: (e === 'u' ? q.dirU.z : q.dirV.z) * (ladoMais ? 1 : -1) };
    const cu = (q.u.lo + q.u.hi) / 2, cv = (q.v.lo + q.v.hi) / 2, cy = (q.y.lo + q.y.hi) / 2;
    const origem = { x: (q.dirU.x * cu + q.dirV.x * cv) / 1000, y: cy / 1000, z: (q.dirU.z * cu + q.dirV.z * cv) / 1000 };
    arr = { pointerId: ev.pointerId, q, e, ladoMais, axis: hit.axis, sx: ev.clientX, sy: ev.clientY, origem, dir, moved: false, undo: false, D: 0, raf: null };
    try { ev.target.setPointerCapture && ev.target.setPointerCapture(ev.pointerId); } catch (e2) { /* ok */ }
    if (ViewerProjectEdit.highlightResizeArrow) ViewerProjectEdit.highlightResizeArrow(hit.axis);
  }, true);

  function desenha() {
    const st = arr; if (!st) return;
    st.raf = null;
    const Dr = aplica(st.q, st.e, st.ladoMais ? st.D : st.D, st.ladoMais);
    st.Daplicado = Dr;
    st.q.itens.forEach((it) => { try { recomputeProjectSlotPricing(it.slot); } catch (e) { /* ok */ } });
    renderProjectCanvas();
    if (typeof refreshProject3DMultiHighlight === 'function') refreshProject3DMultiHighlight();
    if (ViewerProjectEdit.highlightResizeArrow) ViewerProjectEdit.highlightResizeArrow(st.axis);
  }
  document.addEventListener('pointermove', (ev) => {
    const st = arr;
    if (!st || ev.pointerId !== st.pointerId) return;
    const mx = ev.clientX - st.sx, my = ev.clientY - st.sy;
    if (!st.moved && Math.hypot(mx, my) < 3) return;
    const sv = projectScreenVecPerMeter(st.origem, st.dir);
    if (!sv) return;
    const n2 = sv.x * sv.x + sv.y * sv.y;
    if (n2 < 1) return;
    if (!st.undo) { pushProjectUndoState(); st.undo = true; }
    st.moved = true;
    st.D = ((mx * sv.x + my * sv.y) / n2) * 1000;   // mm que a seta andou pra fora
    ev.stopImmediatePropagation();
    if (!st.raf) st.raf = requestAnimationFrame(desenha);
  }, true);
  function fim(ev) {
    const st = arr;
    if (!st || ev.pointerId !== st.pointerId) return;
    arr = null;
    ev.stopImmediatePropagation();
    if (st.raf) { cancelAnimationFrame(st.raf); st.raf = null; if (st.moved) { arr = st; desenha(); arr = null; } }
    if (st.moved) {
      markProjectDirty();
      renderProjectConfigPanel();
    }
    refreshProject3DResizeArrows();
  }
  document.addEventListener('pointerup', fim, true);
  document.addEventListener('pointercancel', fim, true);

  window.LegnoGrupoEsticar = { montaQuadro, aplica };
})();
