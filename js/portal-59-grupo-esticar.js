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
    // composição pronta (25/12, portal-83): torre não alarga, base não sobe, profundidade não muda
    const cf = slot.compFixo;
    if (cf && (dim === 'depth' || cf.livre || (dim === 'width' && cf.w) || (dim === 'height' && cf.h))) return { elastico: false, min: cur, max: cur };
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
          floor_x_mm: s.floor_x_mm, floor_z_mm: s.floor_z_mm, floor_height_mm: s.floor_height_mm,
          attached_slide_right_mm: s.attached_slide_right_mm, attached_slide_up_mm: s.attached_slide_up_mm,
          attached_slide_normal_mm: s.attached_slide_normal_mm, attached_free_position: s.attached_free_position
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
    // peça "livre" de composição (TV, quadro, decoração por cima do painel) não
    // corta nem trava o eixo: só acompanha o centro (ver mapeia em aplica)
    const todos = itens;
    const presos = itens.filter((i) => !(i.slot.compFixo && i.slot.compFixo.livre));
    if (presos.length) itens = presos;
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
    if (todos !== itens) todos.forEach((i) => { if (i.eixos[e].f == null) i.eixos[e].f = 0; });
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
      let lo = mapeia(pl, ex.lo, D, ladoMais), hi = mapeia(pl, ex.hi, D, ladoMais);
      if (s.compFixo && s.compFixo.livre) {
        const c = mapeia(pl, (ex.lo + ex.hi) / 2, D, ladoMais), m = (ex.hi - ex.lo) / 2;
        lo = c - m; hi = c + m;
      }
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
    // peça conectada na face de outro módulo: traduz a posição pro deslize
    // (29/11, ver projectAnexadoSegueChao em portal-08)
    if (typeof projectAnexadoSegueChao === 'function') {
      quadro.itens.forEach((it) => { if (it.slot.attached_to_slot_id != null) projectAnexadoSegueChao(it.slot); });
    }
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
    // ímã ao esticar (29/11, ver projectMagnetLine em portal-57)
    if (typeof projectMagnetLine === 'function') {
      const q = st.q, e = st.e;
      const ids = new Set(q.itens.map((it) => it.slot.id));
      const borda0 = st.ladoMais ? q[e].hi : q[e].lo;
      const raw = st.ladoMais ? borda0 + st.D : borda0 - st.D;
      const cu = (q.u.lo + q.u.hi) / 2, cv = (q.v.lo + q.v.hi) / 2;
      const perto = { cx: q.dirU.x * cu + q.dirV.x * cv, cz: q.dirU.z * cu + q.dirV.z * cv,
        meia: (e === 'u' ? (q.v.hi - q.v.lo) : (q.u.hi - q.u.lo)) / 2 };
      const eixo = e === 'y' ? 'y' : (e === 'u' ? q.dirU : q.dirV);
      const sn = projectMagnetLine(ids, eixo, raw, perto);
      st.D = st.ladoMais ? sn - borda0 : borda0 - sn;
    }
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


  // ---- medidas do grupo no painel da direita (igual módulo normal) ----
  // Largura / Altura / Profundidade do conjunto. Digitar = mesma conta das
  // setas, ancorado na esquerda / embaixo / atrás. Aceita conta (+10, -3/4).
  function aplicaMedida(e, alvoMm) {
    const membros = projectLockedGroupMembers();
    const q = montaQuadro(membros);
    if (!q) return;
    const atual = q[e].hi - q[e].lo;
    if (Math.abs(alvoMm - atual) < 0.05) { renderProjectConfigPanel(); return; }
    pushProjectUndoState();
    aplica(q, e, alvoMm - atual, true);
    q.itens.forEach((it) => { try { recomputeProjectSlotPricing(it.slot); } catch (er) { /* ok */ } });
    renderProjectCanvas();
    if (typeof refreshProject3DMultiHighlight === 'function') refreshProject3DMultiHighlight();
    markProjectDirty();
    renderProjectConfigPanel();
    refreshProject3DResizeArrows();
  }
  const origPainel = renderProjectConfigPanel;
  // eslint-disable-next-line no-global-assign
  renderProjectConfigPanel = function () {
    const r = origPainel.apply(this, arguments);
    try {
      const membros = projectLockedGroupMembers();
      const panel = document.getElementById('po-proj-config-panel');
      const box = panel && panel.querySelector('.po-group-panel');
      if (!membros || !box) return r;
      const q = montaQuadro(membros);
      const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
      const fmtN = (mm) => (typeof formatDimensionNumber === 'function') ? formatDimensionNumber(mm, unit) : String(Math.round(mm));
      const fmt = (mm) => (typeof formatDimension === 'function') ? formatDimension(mm, unit) : Math.round(mm) + ' mm';
      const abv = (typeof unitAbbrev === 'function') ? unitAbbrev(unit) : unit;
      const linha = (e, rot) => {
        if (!q) return '';
        const len = q[e].hi - q[e].lo;
        const pl = q[e].plano;
        const muda = pl.somaEl > 0;
        const faixa = muda ? `<div class="po-grp-faixa">${fmt(len + pl.dMin)} – ${fmt(len + pl.dMax)}</div>` : '';
        return `<div class="po-proj-config-dim-row">
          <label>${rot}</label>
          <span class="po-proj-dim-value-wrap">
            <input type="text" inputmode="decimal" class="po-proj-dim-input po-grp-dim" data-eixo="${e}" value="${fmtN(len)}"${muda ? '' : ' disabled title="—"'} />
            <span class="po-proj-dim-unit">${abv}</span>
          </span>${faixa}
        </div>`;
      };
      const div = document.createElement('div');
      div.className = 'po-proj-config-medidas po-grp-medidas';
      div.innerHTML = q
        ? `<div class="po-proj-config-dims">${linha('u', I18n.t('step1.filter_width'))}${linha('y', I18n.t('step1.filter_height'))}${linha('v', I18n.t('step1.filter_depth'))}</div>`
        : '';
      if (!q) return r;
      const total = box.querySelector('.po-group-panel-total');
      box.insertBefore(div, total || box.children[2] || null);
      if (!document.getElementById('po-grp-dim-css')) {
        const st = document.createElement('style');
        st.id = 'po-grp-dim-css';
        st.textContent = '.po-grp-medidas{margin:6px 0 10px}.po-grp-medidas .po-proj-config-dim-row{flex-wrap:wrap}'
          + '.po-grp-faixa{width:100%;font-size:11px;color:#8a8174;margin:-2px 0 4px}'
          + '.po-grp-dim[disabled]{background:#f3f1ec;color:#8a8174}';
        document.head.appendChild(st);
      }
      div.querySelectorAll('.po-grp-dim').forEach((inp) => {
        inp.addEventListener('change', () => {
          const u2 = (document.getElementById('po-unit-select') || {}).value || 'mm';
          const mm = (typeof projectDimInputMm === 'function') ? projectDimInputMm(inp, u2) : parseFloat(inp.value);
          if (mm != null && isFinite(mm) && mm > 0) aplicaMedida(inp.dataset.eixo, mm);
          else renderProjectConfigPanel();
        });
        inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); } });
      });
    } catch (er) { /* painel do grupo fica como estava */ }
    return r;
  };

  window.LegnoGrupoEsticar = { montaQuadro, aplica };
})();
