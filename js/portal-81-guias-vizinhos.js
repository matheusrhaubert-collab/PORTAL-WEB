// =====================================================================
// portal-81 — GUIAS DOS MÓDULOS VIZINHOS + ÍMÃ NO CONSTRUTOR (2026-12-14)
// =====================================================================
// Matt: "no construtor, tanto nos cantos quanto nos módulos normais, tô
// sempre tendo a dificuldade de alinhar as peças com relação aos módulos
// vizinhos. seria muito bom ter as referências dos módulos vizinhos no
// próprio construtor, em que eu possa alinhar com tipo ímã... sem encher
// muito de informação, deixar mais transparente."
//
// O que faz:
//   * acha o módulo encostado de cada lado (esquerda/direita, inclusive o da
//     outra parede num canto), pega as peças HORIZONTAIS dele (prateleira,
//     base, topo do gaveteiro, cabide) e passa a altura pro referencial do
//     módulo aberto (chão do vizinho − chão deste);
//   * desenha o vizinho como uma faixa tracejada clarinha ao lado do módulo
//     (só as linhas, sem cota), um tracinho em cada altura ligando a faixa ao
//     módulo (verde = este módulo tem peça alinhada ali);
//   * ao arrastar uma prateleira, linhas tracejadas atravessam o módulo e a
//     prateleira GRUDA (ímã de 25 mm) no topo da peça do vizinho; Alt solta;
//   * botão no cabeçalho: "Vizinhos: ao arrastar / sempre / desligado"
//     (guarda no navegador). Desligado = sem faixa, sem linha e sem ímã.
// Alinhamento é sempre FACE DE CIMA com FACE DE CIMA (superfície útil).
//
// Funciona no Construtor (portal-07: renderProjectBuilderStage embrulhado +
// 2 linhas em startProjectBuilderDivDrag) e no editor de prateleiras do
// closet canto 90° (portal-76 chama vizinhos/ima/ladosSvg daqui).
// Bancada: node scripts/tests/teste-guias-vizinhos.js
// =====================================================================
(function (global) {
  'use strict';

  const TOL_IMA = 25;          // mm — distância em que a peça gruda
  const IGUAL = 0.6;           // mm — "alinhado"
  const ALCANCE = 450;         // mm — só a parte do vizinho perto deste módulo
  const LS = 'legno_guias_vizinhos';
  const MODOS = ['arrasto', 'sempre', 'off'];

  const TXT = {
    pt: { arrasto: 'Vizinhos: ao arrastar', sempre: 'Vizinhos: sempre', off: 'Vizinhos: desligado', alinhado: 'alinhado',
      dica: 'Referência das prateleiras dos módulos encostados. Arrastando, a peça gruda na linha do vizinho (segure Alt pra soltar).' },
    en: { arrasto: 'Neighbors: while dragging', sempre: 'Neighbors: always', off: 'Neighbors: off', alinhado: 'aligned',
      dica: 'Shelf lines of the cabinets next to this one. While dragging, the part snaps to the neighbor line (hold Alt to move freely).' },
    es: { arrasto: 'Vecinos: al arrastrar', sempre: 'Vecinos: siempre', off: 'Vecinos: apagado', alinhado: 'alineado',
      dica: 'Líneas de los estantes de los módulos vecinos. Al arrastrar, la pieza se pega a la línea del vecino (mantenga Alt para soltarla).' }
  };
  function t(k) {
    let l = 'pt';
    try { l = (global.I18n && I18n.getLang && I18n.getLang()) || 'pt'; } catch (e) { /* pt */ }
    return (TXT[l] || TXT.pt)[k] || TXT.pt[k] || k;
  }
  let modo = 'arrasto';
  try { const m = global.localStorage && localStorage.getItem(LS); if (MODOS.indexOf(m) >= 0) modo = m; } catch (e) { /* padrão */ }

  // ------------------------------------------------------------ PURO (testável)
  function ehCabide(b) {
    const p = (b && b.part) || {};
    // pelo formato (oval_rod...) ou pelo NOME COMEÇANDO com cabide/rod —
    // "Prateleira do cabide" é prateleira, não cabide
    return /rod|cabide|tubo|hanger/i.test(String(p.shape_type || ''))
      || /^\s*(cabide|cabideiro|rod|hanging rod|barra|tubo)\b/i.test(String(p.reference || p.name || ''));
  }
  // Caixas (x0/y0/z0 + sx/sy/sz, mm, referencial do vizinho) → linhas
  // horizontais [{ y (face de cima, já no referencial deste), t, tipo }].
  //   dy    = chão do vizinho − chão deste módulo
  //   perto = 'x0' | 'x1' | null — qual ponta do vizinho encosta aqui; só
  //           conta peça que passa nos ALCANCE mm dessa ponta (um vizinho de
  //           2 colunas mostra só a coluna encostada).
  function linhasDeCaixas(boxes, W, D, dy, perto) {
    const out = [];
    const R = Math.min(W || 0, ALCANCE);
    (boxes || []).forEach(function (b) {
      if (!b || !(b.sx > 0) || !(b.sy > 0)) return;
      if (perto === 'x0' && b.x0 > R) return;
      if (perto === 'x1' && b.x0 + b.sx < (W || 0) - R) return;
      let tipo = null;
      if (ehCabide(b)) { if (b.sx >= 100) tipo = 'cabide'; }
      else if (b.sy <= 45 && b.sy < b.sx * 0.25 && b.sx >= 100 && b.sz >= Math.min(200, (D || 0) * 0.4)) tipo = 'prat';
      if (!tipo) return;
      const y = Math.round((b.y0 + b.sy + (dy || 0)) * 10) / 10;
      if (out.some(function (o) { return o.tipo === tipo && Math.abs(o.y - y) < 1; })) return;
      out.push({ y: y, t: b.sy, tipo: tipo });
    });
    return out.sort(function (a, b) { return a.y - b.y; });
  }
  // Ímã: topo proposto → { y, linha } da linha de prateleira mais perto dentro
  // da tolerância, ou null. Cabide não puxa (ele mora preso na prateleira).
  function imaY(yTopo, linhas, tol) {
    let best = null;
    (linhas || []).forEach(function (l) {
      if (l.tipo !== 'prat') return;
      const d = Math.abs(l.y - yTopo);
      if (d <= (tol == null ? TOL_IMA : tol) && (!best || d < Math.abs(best.y - yTopo))) best = l;
    });
    return best ? { y: best.y, linha: best } : null;
  }
  function alinhada(y, linhas) {
    return (linhas || []).some(function (l) { return l.tipo === 'prat' && Math.abs(l.y - y) <= IGUAL; });
  }

  // ------------------------------------------------------------ PORTAL
  function slotsDoProjeto() { try { return projectSlots || []; } catch (e) { return []; } }
  function nomeCurto(slot) {
    const m = (slot && slot.module) || {};
    const s = String(m.reference || m.sku || m.code || m.name || '');
    return s.length > 22 ? s.slice(0, 21) + '…' : s;
  }
  // Caixas de todas as peças do módulo, no referencial dele (mm, canto
  // chão-fundo-esquerda) — mesmas peças que o 3D desenha.
  function caixasDoSlot(slot) {
    const W = Number(slot.width_mm || 0), H = Number(slot.height_mm || 0), D = Number(slot.depth_mm || 0);
    if (!W || !H || !D) return [];
    let parts = null;
    try {
      parts = resolvePiecesForViewer(projectSlotEffectivePieces(slot), { W: W, H: H, D: D },
        slot.colorsByRole, slot.shelfQuantities, slot.dimOverrides, slot.pieceColorOverrides);
    } catch (e) { return []; }
    parts = (parts || []).filter(function (p) { return p && !/^decor_/.test(String(p.shape_type || '')); });
    let boxes = [];
    const I = global.Drilling && Drilling._internals;
    if (I && I.buildBoxes) {
      try {
        // pé: buildBoxes resolve sozinho quando ele está no nível de cima
        // (mesma regra de computeProjectSlotCascoBoxes, portal-07)
        const peNoTopo = parts.some(function (p) { return !p.is_module && p.position_role === 'leg'; });
        let legH = 0;
        if (!peNoTopo) { try { legH = Pricing.resolveBodyDims(slot.pieces || [], { W: W, H: H, D: D }).legH_mm || 0; } catch (e) { legH = 0; } }
        boxes = (I.buildBoxes(parts, W, H - legH, D).boxes || []).map(function (b) { return legH ? Object.assign({}, b, { y0: b.y0 + legH }) : b; });
        if (I.boxesAninhadas) {
          (I.boxesAninhadas(parts, W, H - legH, D) || []).forEach(function (b) { boxes.push(legH ? Object.assign({}, b, { y0: b.y0 + legH }) : b); });
        }
      } catch (e) { boxes = []; }
    }
    if (!boxes.length && typeof measureProjectSlotBoxesFrom3D === 'function') {
      try { boxes = measureProjectSlotBoxesFrom3D(parts, W, H, D) || []; } catch (e) { boxes = []; }
    }
    return boxes;
  }

  let cache = { chave: null, valor: null };
  function assinatura(slot) {
    return slot.id + '§' + slotsDoProjeto().map(function (s) {
      return [s.id, s.wall_index, s.placement, s.x_mm, s.floor_height_mm, s.floor_x_mm, s.floor_z_mm, s.floor_rotation_deg,
        s.width_mm, s.height_mm, s.depth_mm, (s.layoutPieces || []).length,
        JSON.stringify(s.dimOverrides || {}).length, JSON.stringify(s.shelfQuantities || {})].join(',');
    }).join('|');
  }
  // { esq: { nome, linhas }, dir: { nome, linhas } } — lado visto de frente
  // pro módulo aberto. Só módulo encostado (até 80 mm: filler de canto
  // conta), cruzando em altura, e com pelo menos uma linha.
  function vizinhos(slot) {
    if (!slot || modo === 'off') return {};
    const k = assinatura(slot);
    if (cache.chave === k) return cache.valor;
    const out = {};
    try {
      const me = projectSlotWorldBox3D(slot);
      if (me) {
        const ax = Math.cos(me.angleRad), az = Math.sin(me.angleRad);
        const y0Me = Number(slot.floor_height_mm || 0);
        const melhor = { esq: null, dir: null };
        slotsDoProjeto().forEach(function (s) {
          if (!s || s.id === slot.id || !s.module) return;
          if (typeof isProjectWallStructureSlot === 'function' && isProjectWallStructureSlot(s)) return;
          if (typeof isProjectWallPanelSlot === 'function' && isProjectWallPanelSlot(s)) return;
          if (!isFloorSlot(slot) && !isFloorSlot(s) && Number(s.wall_index || 0) === Number(slot.wall_index || 0)
            && typeof projectSameWallLayer === 'function' && !projectSameWallLayer(slot, s)) return;
          const b = projectSlotWorldBox3D(s);
          if (!b) return;
          if (!(b.yMin < me.yMax - 50 && b.yMax > me.yMin + 50)) return;
          const inf = Object.assign({}, b, { halfAlongMm: b.halfAlongMm + 80, halfIntoMm: b.halfIntoMm + 80 });
          if (!obbOverlapXZ(me, inf)) return;
          const along = (b.cx - me.cx) * ax + (b.cz - me.cz) * az;
          const into = -(b.cx - me.cx) * az + (b.cz - me.cz) * ax;
          // do lado (ou, no canto, na outra parede saindo da frente deste);
          // centro dentro do nosso retângulo = sobreposto, não é vizinho
          if (Math.abs(along) < me.halfAlongMm * 0.5 && Math.abs(into) < me.halfIntoMm * 0.5) return;
          if (Math.abs(along) < 1) return;
          const lado = along < 0 ? 'esq' : 'dir';
          // qual ponta do vizinho (x=0 ou x=W dele) fica do nosso lado
          const bx = Math.cos(b.angleRad), bz = Math.sin(b.angleRad);
          const d0 = Math.hypot(b.cx - bx * b.halfAlongMm - me.cx, b.cz - bz * b.halfAlongMm - me.cz);
          const d1 = Math.hypot(b.cx + bx * b.halfAlongMm - me.cx, b.cz + bz * b.halfAlongMm - me.cz);
          const linhas = linhasDeCaixas(caixasDoSlot(s), Number(s.width_mm || 0), Number(s.depth_mm || 0),
            Number(s.floor_height_mm || 0) - y0Me, d0 < d1 ? 'x0' : 'x1');
          if (!linhas.length) return;
          const dist = Math.abs(along);
          if (!melhor[lado] || dist < melhor[lado].dist) melhor[lado] = { dist: dist, nome: nomeCurto(s), linhas: linhas, id: s.id };
        });
        if (melhor.esq) out.esq = melhor.esq;
        if (melhor.dir) out.dir = melhor.dir;
      }
    } catch (e) { /* sem vizinhos: o Construtor segue igual */ }
    cache = { chave: k, valor: out };
    return out;
  }
  function todasLinhas(v) { return [].concat((v.esq && v.esq.linhas) || [], (v.dir && v.dir.linhas) || []); }
  function nomeDaLinha(v, l) {
    const n = [];
    if (v.esq && v.esq.linhas.some(function (x) { return Math.abs(x.y - l.y) <= IGUAL && x.tipo === 'prat'; })) n.push(v.esq.nome);
    if (v.dir && v.dir.linhas.some(function (x) { return Math.abs(x.y - l.y) <= IGUAL && x.tipo === 'prat'; })) n.push(v.dir.nome);
    return n.join(' + ');
  }

  // ------------------------------------------------------------ DESENHO (string SVG)
  // Faixas dos vizinhos + tracinhos + (arrastando ou "sempre") linhas que
  // atravessam o módulo. Coordenadas do chamador:
  //   o = { v, yPx(mm→px), xEsq, xDir (bordas do desenho do módulo),
  //         larg (largura da faixa), gap, topo, chao (mm visíveis),
  //         tops (faces de cima deste módulo), arrastando, sw, fs,
  //         atravessa: [[x0,x1], ...] (trechos por onde a linha passa) }
  function ladosSvg(o) {
    const v = o.v || {};
    if (modo === 'off' || (!v.esq && !v.dir)) return '';
    const sw = o.sw || 1, fs = o.fs || 12;
    const mostraLinhas = modo === 'sempre' || !!o.arrastando;
    const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    let h = '';
    const yIn = function (y) { return y >= (o.chao == null ? -1e9 : o.chao) && y <= (o.topo == null ? 1e9 : o.topo); };
    ['esq', 'dir'].forEach(function (lado) {
      const n = v[lado];
      if (!n) return;
      const x0 = lado === 'esq' ? o.xEsq - o.gap - o.larg : o.xDir + o.gap;
      const x1 = x0 + o.larg;
      const yt = o.yPx(o.topo), yb = o.yPx(o.chao);
      h += '<rect x="' + x0 + '" y="' + yt + '" width="' + o.larg + '" height="' + (yb - yt) + '" fill="none" stroke="#b9b0a3" stroke-width="' + sw
        + '" stroke-dasharray="' + (sw * 5) + ' ' + (sw * 4) + '"/>';
      n.linhas.forEach(function (l) {
        if (!yIn(l.y)) return;
        const ok = l.tipo === 'prat' && (o.tops || []).some(function (y) { return Math.abs(y - l.y) <= IGUAL; });
        if (l.tipo === 'cabide') {
          const yc = o.yPx(l.y - (l.t || 20) / 2);
          h += '<line x1="' + (x0 + o.larg * 0.08) + '" x2="' + (x1 - o.larg * 0.08) + '" y1="' + yc + '" y2="' + yc + '" stroke="#9a9a96" stroke-width="' + (sw * 3) + '" stroke-linecap="round"/>';
          return;
        }
        const yy = o.yPx(l.y);
        h += '<rect x="' + x0 + '" y="' + yy + '" width="' + o.larg + '" height="' + Math.max(o.yPx(l.y - (l.t || 18)) - yy, sw * 1.5) + '" fill="' + (ok ? '#5DCAA5' : '#d6cdbf') + '"/>';
        // tracinho faixa → módulo
        const ta = lado === 'esq' ? x1 : o.xDir, tb = lado === 'esq' ? o.xEsq : x0;
        h += '<line x1="' + ta + '" x2="' + tb + '" y1="' + yy + '" y2="' + yy + '" stroke="' + (ok ? '#1D9E75' : '#b9b0a3') + '" stroke-width="' + (sw * (ok ? 2 : 1.2)) + '"/>';
        if (mostraLinhas) {
          (o.atravessa || [[o.xEsq, o.xDir]]).forEach(function (seg) {
            h += '<line x1="' + seg[0] + '" x2="' + seg[1] + '" y1="' + yy + '" y2="' + yy + '" stroke="' + (ok ? '#1D9E75' : '#8d8375') + '" stroke-width="' + (sw * (ok ? 1.6 : 1))
              + '"' + (ok ? '' : ' stroke-dasharray="' + (sw * 4) + ' ' + (sw * 5) + '" stroke-opacity="0.7"') + '/>';
          });
        }
      });
      h += '<text x="' + ((x0 + x1) / 2) + '" y="' + (yb + fs * 1.3) + '" text-anchor="middle" font-size="' + (fs * 0.75) + '" fill="#8a8178">' + esc(n.nome) + '</text>';
    });
    if (o.etiqueta) {
      h += '<text x="' + (o.etiqueta.x) + '" y="' + (o.yPx(o.etiqueta.y) - fs * 0.45) + '" font-size="' + (fs * 0.8) + '" fill="#0F6E56">' + esc(t('alinhado') + ' · ' + o.etiqueta.nome) + '</text>';
    }
    return h;
  }

  // ------------------------------------------------------------ CONSTRUTOR (portal-07)
  let arrasto = null;   // { nodeId, idx, snap: {y, nome} | null }
  function builderSlot() {
    try { return slotsDoProjeto().find(function (s) { return s.id === projectBuilderSlotId; }) || null; } catch (e) { return null; }
  }
  function topsDoBuilder(W) {
    const tops = [];
    try {
      ((projectBuilderBuilt && projectBuilderBuilt.pieces) || []).forEach(function (p) {
        if (p.kind === 'split' && p.h > 0 && p.h < 45 && p.w > 80) tops.push(p.y + p.h);
      });
      (projectBuilderDesenho || []).forEach(function (b) {
        if (b.sy > 0 && b.sy < 45 && b.sx > W * 0.5) tops.push(b.y0 + b.sy);
      });
    } catch (e) { /* sem peças */ }
    return tops;
  }
  // chamado por startProjectBuilderDivDrag a cada movimento (divisória em Y)
  function imaDivisoria(node, idx, novo, soma, ev) {
    const kids = (node && node.children) || [];
    arrasto = { nodeId: node && node.id, idx: idx, snap: null };
    if (modo === 'off' || (ev && ev.altKey) || !kids[idx] || !kids[idx]._box) return novo;
    const slot = builderSlot();
    if (!slot) return novo;
    const v = vizinhos(slot);
    const linhas = todasLinhas(v);
    if (!linhas.length) return novo;
    let off = 0;
    try {
      const p = ((projectBuilderBuilt && projectBuilderBuilt.pieces) || []).find(function (q) {
        return q.kind === 'split' && q.nodeId === node.id && q.divIndex === idx;
      });
      if (p) off = (p.y + p.h) - (kids[idx]._box.y + kids[idx]._box.h);
    } catch (e) { off = 0; }
    const base = kids[idx]._box.y;
    const s = imaY(base + novo + off, linhas);
    if (!s) return novo;
    const MIN = (typeof PROJECT_BUILDER_MIN_VAO !== 'undefined') ? PROJECT_BUILDER_MIN_VAO : 40;
    const n2 = Math.round((s.y - off - base) * 10) / 10;
    if (n2 < MIN || n2 > soma - MIN) return novo;
    arrasto.snap = { y: s.y, nome: nomeDaLinha(v, s.linha) };
    return n2;
  }
  function fimArrasto() {
    const tinha = !!arrasto;
    arrasto = null;
    if (tinha) { try { renderProjectBuilderStage(); } catch (e) { /* */ } }
  }
  function desenhaNoBuilder() {
    if (modo === 'off') return;
    const slot = builderSlot();
    const stage = document.getElementById('po-proj-builder-stage');
    const svg = stage && stage.querySelector('svg');
    if (!slot || !svg) return;
    const v = vizinhos(slot);
    if (!v.esq && !v.dir) return;
    const W = Number(slot.width_mm || 0) || 1, H = Number(slot.height_mm || 0) || 1;
    const K = Math.max(W, H), m = K * 0.05, sw = K / 520, fs = K / 40;
    const larg = Math.min(Math.max(K * 0.14, 160), 320), gap = K * 0.03;
    const extra = larg + gap;
    const vx = -m - (v.esq ? extra : 0), vw = W + 2 * m + (v.esq ? extra : 0) + (v.dir ? extra : 0);
    svg.setAttribute('viewBox', vx + ' ' + (-m) + ' ' + vw + ' ' + (H + 2 * m));
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('pointer-events', 'none');
    g.setAttribute('class', 'po-guias-vizinhos');
    g.innerHTML = ladosSvg({
      v: v, yPx: function (y) { return H - y; }, xEsq: 0, xDir: W, larg: larg, gap: gap,
      topo: H + m * 0.6, chao: -m * 0.6, tops: topsDoBuilder(W), arrastando: !!arrasto, sw: sw, fs: fs,
      etiqueta: arrasto && arrasto.snap ? { x: sw * 8, y: arrasto.snap.y, nome: arrasto.snap.nome } : null
    });
    svg.appendChild(g);
  }
  function botao() {
    const tools = document.querySelector('#po-proj-builder-modal .po-proj-builder-tools');
    if (!tools) return;
    let b = document.getElementById('po-proj-builder-guias');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.id = 'po-proj-builder-guias';
      b.className = 'po-proj-builder-tool';
      b.style.cssText = 'width:auto;padding:0 10px;font-size:12.5px;white-space:nowrap';
      b.addEventListener('click', function () {
        setModo(MODOS[(MODOS.indexOf(modo) + 1) % MODOS.length]);
        try { renderProjectBuilderStage(); } catch (e) { /* */ }
      });
      tools.insertBefore(b, tools.firstChild);
    }
    b.textContent = t(modo);
    b.title = t('dica');
  }
  function setModo(m) {
    if (MODOS.indexOf(m) < 0) return;
    modo = m;
    cache = { chave: null, valor: null };
    try { localStorage.setItem(LS, m); } catch (e) { /* só nesta sessão */ }
  }
  function embrulha() {
    if (typeof global.renderProjectBuilderStage !== 'function' || global.renderProjectBuilderStage.__guias) return false;
    const orig = global.renderProjectBuilderStage;
    const novo = function () {
      const r = orig.apply(this, arguments);
      try { botao(); desenhaNoBuilder(); } catch (e) { /* guia é apoio: nunca derruba o Construtor */ }
      return r;
    };
    novo.__guias = true;
    global.renderProjectBuilderStage = novo;
    return true;
  }
  if (typeof document !== 'undefined' && !embrulha()) document.addEventListener('DOMContentLoaded', embrulha);

  global.LegnoGuiasVizinhos = {
    // puro
    linhasDeCaixas: linhasDeCaixas, imaY: imaY, alinhada: alinhada, ladosSvg: ladosSvg,
    // portal
    vizinhos: vizinhos, todasLinhas: todasLinhas, nomeDaLinha: nomeDaLinha,
    imaDivisoria: imaDivisoria, fimArrasto: fimArrasto,
    modo: function () { return modo; }, setModo: setModo, t: t, TOL_IMA: TOL_IMA
  };
})(typeof window !== 'undefined' ? window : globalThis);
