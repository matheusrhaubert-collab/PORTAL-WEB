// ============================================================
// Paredes EXATAS do desenho vetorial do PDF (2026-11-29)
// ============================================================
// Matt (Pantry, PDF do Rendr): "no importar pdf da IA, ao gerar as paredes
// da pantry... tem muita inconsistência. quanto mais fiel melhor".
// A IA tinha lido TODAS as cotas certas, mas montou o ambiente ESPELHADO
// (ordem das paredes invertida → recorte do lado errado, porta na parede
// errada). Plantas tipo Rendr desenham cada parede como um polígono cinza
// preenchido (a mesma cor do quadradinho "Wall" da legenda) e as cotas como
// texto. Então dá pra montar o contorno SEM IA:
//   1. pdf.js getOperatorList → polígonos preenchidos (com a matriz atual)
//      e a cor de cada um; getTextContent → textos com posição.
//   2. cor da parede = a do quadradinho ao lado do texto "Wall" da legenda
//      (senão: cinza mais comum).
//   3. pinta as paredes numa grade (4 px por ponto), fecha os vãos de porta
//      (duas pontas soltas de parede, alinhadas, uma de frente pra outra) e
//      inunda a grade por fora: o que sobra fechado é o ambiente.
//   4. contorno do ambiente (face de DENTRO das paredes) → simplifica.
//   5. escala = cota escrita ÷ comprimento do lado em pontos (cada cota vai
//      pro lado paralelo mais perto, do lado de dentro). Precisa de ≥ 2
//      cotas concordando (±2,5%), senão desiste (volta pra IA).
//   6. lado com cota = valor da cota (exato); sem cota = geometria × escala,
//      e o que sobra pra fechar o polígono vai pros lados sem cota.
// Saída no formato que a IA já devolve (room.walls / room.openings), na
// ordem e no sentido que projectPhotoWallsToSegments espera (andando com o
// ambiente à direita na tela = horário com y pra baixo; z do portal = y do
// PDF, igual o wall-editor desenha).
// Função pura (sem DOM) — bancada: scripts/tests/teste-pdf-paredes-vetor.js.
(function (root) {
  'use strict';
  const MM_POR_POL = 25.4;

  // ---------- 1. extração (pdf.js 3.x) ----------
  function mul(a, b) { // a × b (matrizes PDF [a b c d e f])
    return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3],
      a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  }
  function ap(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  function corDe(args) {
    if (!args) return null;
    if (typeof args[0] === 'string' && /^#/.test(args[0])) {
      const h = args[0]; return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    }
    if (args.length >= 3 || args[2] != null) return [Number(args[0]), Number(args[1]), Number(args[2])];
    return null;
  }

  async function extrai(page, pdfjs) {
    const OPS = pdfjs.OPS;
    const vp = page.getViewport({ scale: 1 });
    const V = vp.transform; // PDF → página (y pra baixo)
    const ol = await page.getOperatorList();
    const polys = [];
    let ctm = [1, 0, 0, 1, 0, 0], fill = [0, 0, 0], stroke = [0, 0, 0];
    const pilha = [];
    let caminho = null; // [[ [x,y]... ], ...] subcaminhos já na página
    const PINTA_FILL = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
    const PINTA = new Set([...PINTA_FILL, OPS.stroke, OPS.closeStroke, OPS.endPath]);
    for (let i = 0; i < ol.fnArray.length; i++) {
      const fn = ol.fnArray[i], a = ol.argsArray[i];
      if (fn === OPS.save) pilha.push({ ctm, fill, stroke });
      else if (fn === OPS.restore) { const s = pilha.pop(); if (s) ({ ctm, fill, stroke } = s); }
      else if (fn === OPS.transform) ctm = mul(ctm, a);
      else if (fn === OPS.paintFormXObjectBegin) { pilha.push({ ctm, fill, stroke }); if (a && a[0]) ctm = mul(ctm, a[0]); }
      else if (fn === OPS.paintFormXObjectEnd) { const s = pilha.pop(); if (s) ({ ctm, fill, stroke } = s); }
      else if (fn === OPS.setFillRGBColor) { const c = corDe(a); if (c) fill = c; }
      else if (fn === OPS.setStrokeRGBColor) { const c = corDe(a); if (c) stroke = c; }
      else if (fn === OPS.setFillGray) { const g = Math.round(Number(a[0]) * 255); fill = [g, g, g]; }
      else if (fn === OPS.constructPath) {
        const ops = a[0], co = a[1];
        const M = mul(V, ctm);
        const subs = caminho || [];
        let cur = null, k = 0;
        const pt = (x, y) => ap(M, x, y);
        for (const op of ops) {
          if (op === OPS.moveTo) { cur = [pt(co[k], co[k + 1])]; subs.push(cur); k += 2; }
          else if (op === OPS.lineTo) { if (!cur) { cur = []; subs.push(cur); } cur.push(pt(co[k], co[k + 1])); k += 2; }
          else if (op === OPS.curveTo) { if (cur) cur.push(pt(co[k + 4], co[k + 5])); k += 6; }
          else if (op === OPS.curveTo2 || op === OPS.curveTo3) { if (cur) cur.push(pt(co[k + 2], co[k + 3])); k += 4; }
          else if (op === OPS.closePath) { /* fechado implícito */ }
          else if (op === OPS.rectangle) {
            const x = co[k], y = co[k + 1], w = co[k + 2], h = co[k + 3]; k += 4;
            cur = [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)]; subs.push(cur);
          }
        }
        caminho = subs;
      } else if (PINTA.has(fn)) {
        if (caminho && PINTA_FILL.has(fn)) {
          caminho.forEach((s) => { if (s.length >= 3) polys.push({ pts: s, fill: fill.slice(), stroke: (fn === OPS.fill || fn === OPS.eoFill) ? null : stroke.slice() }); });
        } else if (caminho && (fn === OPS.stroke || fn === OPS.closeStroke)) {
          caminho.forEach((s) => { if (s.length >= 2) polys.push({ pts: s, fill: null, stroke: stroke.slice(), linha: true }); });
        }
        caminho = null;
      }
    }
    const tc = await page.getTextContent();
    const textos = [];
    (tc.items || []).forEach((it) => {
      const s = String(it.str || '').trim();
      if (!s || !it.transform) return;
      const t = pdfjs.Util.transform(V, it.transform);
      const sx = Math.hypot(t[0], t[1]) || 1;
      const w = (Number(it.width) || 0) * (it.width && Math.abs(it.transform[0]) < 1e-6 && Math.abs(it.transform[1]) > 0 ? 1 : 1);
      const ux = t[0] / sx, uy = t[1] / sx; // direção da leitura na página
      const alt = Math.hypot(t[2], t[3]) || 8;
      // centro aproximado: começo + metade do comprimento na direção da leitura,
      // meia altura "pra cima" do texto (−normal em y pra baixo)
      const L = w; // width do pdf.js já está em unidades da página
      const cx = t[4] + ux * L / 2 + (t[2] / alt) * alt * 0.35;
      const cy = t[5] + uy * L / 2 + (t[3] / alt) * alt * 0.35;
      textos.push({ s, x: cx, y: cy, x0: t[4], y0: t[5], ux, uy, alt, w: L });
    });
    return { W: vp.width, H: vp.height, polys, textos };
  }

  // ---------- utilidades ----------
  function bboxDe(pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach((p) => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    return { x0, y0, x1, y1 };
  }
  function area(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
  const corIgual = (a, b, tol) => a && b && Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol && Math.abs(a[2] - b[2]) <= tol;

  // "5' 1-1/4"" / "2' 5-3/4"" / "5'" / "45 3/4"" / "111-5/8" → polegadas
  function parseCota(str) {
    let s = String(str || '').replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/\s+/g, ' ').trim();
    if (!s) return null;
    const fr = (t) => { // "1-1/4", "1 1/4", "3/4", "5", "5.5"
      t = t.trim(); if (!t) return 0;
      let m = t.match(/^(\d+(?:\.\d+)?)(?:[- ](\d+)\/(\d+))?$/);
      if (m) return Number(m[1]) + (m[2] ? Number(m[2]) / Number(m[3]) : 0);
      m = t.match(/^(\d+)\/(\d+)$/); if (m) return Number(m[1]) / Number(m[2]);
      return null;
    };
    let m = s.match(/^(\d+)\s*'\s*(?:-\s*)?(.*?)\s*"?$/);
    if (m) {
      const ft = Number(m[1]); const resto = m[2].replace(/"$/, '').trim();
      const inch = resto ? fr(resto) : 0;
      if (inch == null || inch >= 12.0001) return null;
      return ft * 12 + inch;
    }
    m = s.match(/^([\d\s\-\/\.]+)\s*"$/);
    if (m) { const v = fr(m[1]); return v != null && v > 0 ? v : null; }
    return null;
  }

  // ---------- 2. cor da parede ----------
  function corDaParede(dados) {
    const legenda = dados.textos.find((t) => /^wall$/i.test(t.s) || /^parede$/i.test(t.s) || /^pared$/i.test(t.s));
    const cinza = (c) => c && Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) <= 30 && c[0] >= 110 && c[0] <= 230;
    if (legenda) {
      // quadradinho logo abaixo/ao lado do texto, até 30 pt
      let best = null, bd = Infinity;
      dados.polys.forEach((p) => {
        if (!p.fill || !cinza(p.fill)) return;
        const b = bboxDe(p.pts); if ((b.x1 - b.x0) > 60 || (b.y1 - b.y0) > 30) return;
        const d = Math.hypot((b.x0 + b.x1) / 2 - legenda.x, (b.y0 + b.y1) / 2 - legenda.y);
        if (d < 40 && d < bd) { bd = d; best = p; }
      });
      if (best) return { cor: best.fill, legenda: bboxDe(best.pts) };
    }
    const cont = new Map();
    dados.polys.forEach((p) => { if (p.fill && cinza(p.fill)) { const k = p.fill.join(','); cont.set(k, (cont.get(k) || 0) + 1); } });
    let k = null, n = 0; cont.forEach((v, kk) => { if (v > n) { n = v; k = kk; } });
    return k && n >= 3 ? { cor: k.split(',').map(Number), legenda: null } : null;
  }

  // cor do traço da legenda "Window"/"Opening" (linhas logo abaixo do texto)
  function corLegendaLinha(dados, re) {
    const t = dados.textos.find((x) => re.test(x.s));
    if (!t) return null;
    const cont = new Map();
    dados.polys.forEach((p) => {
      if (!p.linha || !p.stroke) return;
      const b = bboxDe(p.pts);
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      if (Math.abs(cx - t.x) < 40 && cy > t.y - 2 && cy - t.y < 24) { const k = p.stroke.join(','); cont.set(k, (cont.get(k) || 0) + 1); }
    });
    let k = null, n = 0; cont.forEach((v, kk) => { if (v > n) { n = v; k = kk; } });
    return k ? k.split(',').map(Number) : null;
  }

  // ---------- 3. grade ----------
  function pintaPoly(G, pts, val) {
    const { R, ox, oy, w, h, g } = G;
    const P = pts.map((p) => [(p[0] - ox) * R, (p[1] - oy) * R]);
    const b = bboxDe(P);
    const ya = Math.max(0, Math.floor(b.y0)), yb = Math.min(h - 1, Math.ceil(b.y1));
    for (let y = ya; y <= yb; y++) {
      const yc = y + 0.5, xs = [];
      for (let i = 0; i < P.length; i++) {
        const a = P[i], c = P[(i + 1) % P.length];
        if ((a[1] <= yc && c[1] > yc) || (c[1] <= yc && a[1] > yc)) xs.push(a[0] + (yc - a[1]) / (c[1] - a[1]) * (c[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(0, Math.round(xs[k])), xb = Math.min(w - 1, Math.round(xs[k + 1]) - 1);
        for (let x = xa; x <= xb; x++) g[y * w + x] = val;
      }
    }
  }

  // retângulo de menor área (paredes são quase sempre retângulos/trapézios)
  function retMin(pts) {
    let best = null;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      pts.forEach((p) => { const u = p[0] * ux + p[1] * uy, v = -p[0] * uy + p[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); });
      const ar = (u1 - u0) * (v1 - v0);
      if (!best || ar < best.ar - 1e-6) best = { ar, ux, uy, u0, u1, v0, v1 };
    }
    if (!best) return null;
    // eixo comprido = u
    if (best.v1 - best.v0 > best.u1 - best.u0) {
      best = { ar: best.ar, ux: -best.uy, uy: best.ux, u0: best.v0, u1: best.v1, v0: -best.u1, v1: -best.u0 };
    }
    return best;
  }

  // ---------- 4. contorno de uma região da grade ----------
  // segue as arestas entre pixel da região e fora (anda com a região à
  // DIREITA, y pra baixo = horário na tela) e devolve os cantos.
  function contorno(G, lab, id) {
    const { w, h } = G;
    const dentro = (x, y) => x >= 0 && y >= 0 && x < w && y < h && lab[y * w + x] === id;
    // começa no pixel mais acima/esquerda: aresta de cima dele, andando pra direita
    let sx = -1, sy = -1;
    for (let i = 0; i < w * h; i++) if (lab[i] === id) { sx = i % w; sy = (i / w) | 0; break; }
    if (sx < 0) return null;
    // posição = vértice da grade (x,y); direção 0=→ 1=↓ 2=← 3=↑
    const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
    let x = sx, y = sy, d = 0;
    const pts = [[x, y]];
    let passos = 0;
    const limite = 8 * w * h;
    do {
      // pixels à direita e à esquerda da aresta à frente
      // andando em d a partir do vértice (x,y): pixel à direita (região) e à esquerda (fora)
      const dirPix = (dd) => { // pixel à direita da aresta que sai de (x,y) na direção dd
        if (dd === 0) return [x, y]; if (dd === 1) return [x - 1, y]; if (dd === 2) return [x - 1, y - 1]; return [x, y - 1];
      };
      const esqPix = (dd) => {
        if (dd === 0) return [x, y - 1]; if (dd === 1) return [x, y]; if (dd === 2) return [x - 1, y]; return [x - 1, y - 1];
      };
      // tenta virar à esquerda, seguir reto, virar à direita (mantendo região à direita)
      const ordem = [(d + 3) % 4, d, (d + 1) % 4, (d + 2) % 4];
      let nd = -1;
      for (const dd of ordem) {
        const r = dirPix(dd), l = esqPix(dd);
        if (dentro(r[0], r[1]) && !dentro(l[0], l[1])) { nd = dd; break; }
      }
      if (nd < 0) return null;
      if (nd !== d) pts.push([x, y]);
      d = nd; x += DX[d]; y += DY[d];
      if (++passos > limite) return null;
    } while (!(x === sx && y === sy));
    // tira o 1º repetido/colineares
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cr) > 0) out.push(b);
    }
    return out;
  }

  // Douglas-Peucker num polígono fechado (pra parede em ângulo: degraus → reta)
  function simplifica(pts, tol) {
    if (pts.length < 4) return pts;
    const dp = (arr) => {
      if (arr.length < 3) return arr;
      const a = arr[0], b = arr[arr.length - 1];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let im = -1, dm = 0;
      for (let i = 1; i < arr.length - 1; i++) {
        const d = Math.abs((b[0] - a[0]) * (a[1] - arr[i][1]) - (a[0] - arr[i][0]) * (b[1] - a[1])) / L;
        if (d > dm) { dm = d; im = i; }
      }
      if (dm <= tol) return [a, b];
      const l = dp(arr.slice(0, im + 1)), r = dp(arr.slice(im));
      return l.slice(0, -1).concat(r);
    };
    // começa no ponto mais longe do 1º pra fechar bem
    let far = 0, fd = -1;
    pts.forEach((p, i) => { const d = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]); if (d > fd) { fd = d; far = i; } });
    const A = dp(pts.slice(0, far + 1)), B = dp(pts.slice(far).concat([pts[0]]));
    return A.slice(0, -1).concat(B.slice(0, -1));
  }

  // ---------- montagem ----------
  function monta(dados, opts) {
    const o = Object.assign({ R: 4, alturaPadraoMm: null }, opts || {});
    const avisos = [];
    const cp = corDaParede(dados);
    const corJanela = corLegendaLinha(dados, /^(window|janela|ventana)$/i);
    const corAbertura = corLegendaLinha(dados, /^(opening|abertura|vano)$/i);
    if (!cp) return { ok: false, motivo: 'sem_cor_parede' };
    let paredes = dados.polys.filter((p) => p.fill && corIgual(p.fill, cp.cor, 6) && Math.abs(area(p.pts)) > 4);
    if (cp.legenda) {
      const L = cp.legenda;
      paredes = paredes.filter((p) => { const b = bboxDe(p.pts); return !(b.x0 >= L.x0 - 1 && b.x1 <= L.x1 + 1 && b.y0 >= L.y0 - 1 && b.y1 <= L.y1 + 1); });
    }
    if (paredes.length < 2) return { ok: false, motivo: 'poucas_paredes' };
    const bb = bboxDe([].concat(...paredes.map((p) => p.pts)));
    const M = 6;
    const R = o.R;
    const G = { R, ox: bb.x0 - M, oy: bb.y0 - M, w: Math.ceil((bb.x1 - bb.x0 + 2 * M) * R), h: Math.ceil((bb.y1 - bb.y0 + 2 * M) * R) };
    if (G.w * G.h > 16e6) return { ok: false, motivo: 'grande_demais' };
    G.g = new Uint8Array(G.w * G.h);
    paredes.forEach((p) => pintaPoly(G, p.pts, 1));
    const ehParede = (x, y) => { const gx = Math.floor((x - G.ox) * R), gy = Math.floor((y - G.oy) * R); return gx >= 0 && gy >= 0 && gx < G.w && gy < G.h && G.g[gy * G.w + gx] === 1; };

    // pontas soltas → vãos (porta/passagem/janela)
    const pontas = [];
    paredes.forEach((p, ip) => {
      const r = retMin(p.pts); if (!r) return;
      const t = r.v1 - r.v0, L = r.u1 - r.u0;
      if (L < t * 1.2) return; // toco quadrado: sem eixo claro
      const vm = (r.v0 + r.v1) / 2;
      [[r.u0, -1], [r.u1, 1]].forEach(([u, s]) => {
        // centro da ponta, na página
        const cx = u * r.ux - vm * r.uy, cy = u * r.uy + vm * r.ux;
        const fx = cx + s * r.ux * 1.5, fy = cy + s * r.uy * 1.5;
        const lados = [0.3, -0.3].map((f) => ehParede(fx - f * t * r.uy, fy + f * t * r.ux));
        if (ehParede(fx, fy) || lados[0] || lados[1]) return; // encosta em outra parede
        pontas.push({ ip, x: cx, y: cy, ux: s * r.ux, uy: s * r.uy, t });
      });
    });
    const diag = Math.hypot(bb.x1 - bb.x0, bb.y1 - bb.y0);
    const usadas = new Set(), vaos = [];
    const pares = [];
    for (let i = 0; i < pontas.length; i++) for (let j = i + 1; j < pontas.length; j++) {
      const a = pontas[i], b = pontas[j];
      if (a.ip === b.ip) continue;
      if (a.ux * b.ux + a.uy * b.uy > -0.98) continue; // não estão de frente
      const dx = b.x - a.x, dy = b.y - a.y;
      const ao = dx * a.ux + dy * a.uy; // distância à frente de a
      const lat = Math.abs(-dx * a.uy + dy * a.ux);
      if (ao <= 0.5 || ao > diag * 0.6 || lat > Math.max(a.t, b.t) * 0.6) continue;
      pares.push({ i, j, d: ao });
    }
    pares.sort((p, q) => p.d - q.d).forEach((p) => {
      if (usadas.has(p.i) || usadas.has(p.j)) return;
      usadas.add(p.i); usadas.add(p.j);
      const a = pontas[p.i], b = pontas[p.j];
      // faixa da ponte no eixo de a: cobre a espessura das DUAS pontas (se uma
      // está um pouco deslocada, a face de dentro fica reta mesmo assim)
      const nx = -a.uy, ny = a.ux;
      const latB = (b.x - a.x) * nx + (b.y - a.y) * ny;
      const v0 = Math.min(-a.t / 2, latB - b.t / 2) - 0.3, v1 = Math.max(a.t / 2, latB + b.t / 2) + 0.3;
      const bx = a.x + a.ux * p.d, by = a.y + a.uy * p.d;
      const ponte = [[a.x + nx * v1, a.y + ny * v1], [bx + nx * v1, by + ny * v1], [bx + nx * v0, by + ny * v0], [a.x + nx * v0, a.y + ny * v0]];
      pintaPoly(G, ponte, 2);
      vaos.push({ a: [a.x, a.y], b: [bx, by], larg: p.d, t: Math.max(a.t, b.t), o: [a.x, a.y], u: [a.ux, a.uy], v0, v1 });
    });

    // inunda por fora (4-vizinhos) a partir da borda
    const { w, h, g } = G;
    const lab = new Int32Array(w * h); // 0 livre, -1 parede, -2 fora, >0 região
    for (let i = 0; i < w * h; i++) lab[i] = g[i] ? -1 : 0;
    const fila = new Int32Array(w * h);
    const inunda = (seed, val) => {
      let qh = 0, qt = 0; fila[qt++] = seed; lab[seed] = val; let n = 0;
      while (qh < qt) {
        const i = fila[qh++]; n++;
        const x = i % w, y = (i / w) | 0;
        if (x > 0 && lab[i - 1] === 0) { lab[i - 1] = val; fila[qt++] = i - 1; }
        if (x < w - 1 && lab[i + 1] === 0) { lab[i + 1] = val; fila[qt++] = i + 1; }
        if (y > 0 && lab[i - w] === 0) { lab[i - w] = val; fila[qt++] = i - w; }
        if (y < h - 1 && lab[i + w] === 0) { lab[i + w] = val; fila[qt++] = i + w; }
      }
      return n;
    };
    for (let x = 0; x < w; x++) { if (lab[x] === 0) inunda(x, -2); const k = (h - 1) * w + x; if (lab[k] === 0) inunda(k, -2); }
    for (let y = 0; y < h; y++) { if (lab[y * w] === 0) inunda(y * w, -2); const k = y * w + w - 1; if (lab[k] === 0) inunda(k, -2); }
    const regioes = [];
    let id = 1;
    for (let i = 0; i < w * h; i++) if (lab[i] === 0) { const n = inunda(i, id); regioes.push({ id, n }); id++; }
    regioes.sort((p, q) => q.n - p.n);
    const minPx = (24 * R) * (24 * R); // ~ 24×24 pt
    const grandes = regioes.filter((r) => r.n >= minPx);
    if (!grandes.length) return { ok: false, motivo: 'sem_ambiente_fechado' };
    if (grandes.length > 1 && grandes[1].n > grandes[0].n * 0.35) avisos.push('varios_ambientes');
    const reg = grandes[0];
    let poly = contorno(G, lab, reg.id);
    if (!poly) return { ok: false, motivo: 'contorno' };
    poly = simplifica(poly, 1.2).map((p) => [p[0] / R + G.ox, p[1] / R + G.oy]);
    // tira lados minúsculos (< 1,5 pt) juntando os vizinhos
    for (let pass = 0; pass < 3; pass++) {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1.5 && poly.length > 3) { out.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); i++; if (i === poly.length) out.shift(); }
        else out.push(a);
      }
      poly = out;
    }
    // junta lados quase alinhados (dente < 2 pt de uma ponte/encontro torto)
    for (let pass = 0; pass < 4 && poly.length > 3; pass++) {
      let mudou = false;
      for (let i = 0; i < poly.length && poly.length > 3; i++) {
        const a = poly[(i + poly.length - 1) % poly.length], b = poly[i], c = poly[(i + 1) % poly.length];
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
        const d = Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / L;
        const dentro = ((b[0] - a[0]) * (c[0] - a[0]) + (b[1] - a[1]) * (c[1] - a[1])) / (L * L);
        if (d < 2 && dentro > 0 && dentro < 1) { poly.splice(i, 1); i--; mudou = true; }
      }
      if (!mudou) break;
    }
    if (poly.length < 3) return { ok: false, motivo: 'contorno' };

    // lados (andando com o ambiente à direita, y pra baixo)
    const lados = poly.map((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { a, b, L, ux: (b[0] - a[0]) / L, uy: (b[1] - a[1]) / L };
    });

    // ---------- 5. cotas → escala ----------
    // junta pedaços de texto vizinhos com a mesma direção ("2'" + "5-3/4"")
    const tx = dados.textos.map((t, i) => Object.assign({ i }, t));
    const grupos = [];
    const usado = new Set();
    tx.forEach((t) => {
      if (usado.has(t.i)) return;
      const g2 = [t]; usado.add(t.i);
      let cresceu = true;
      while (cresceu) {
        cresceu = false;
        tx.forEach((u) => {
          if (usado.has(u.i)) return;
          if (Math.abs(u.ux - t.ux) > 0.05 || Math.abs(u.uy - t.uy) > 0.05) return;
          const perto = g2.some((v) => {
            const dx = u.x - v.x, dy = u.y - v.y;
            const along = Math.abs(dx * t.ux + dy * t.uy), perp = Math.abs(-dx * t.uy + dy * t.ux);
            return perp < Math.max(u.alt, v.alt) * 0.6 && along < (u.w + v.w) / 2 + Math.max(u.alt, v.alt) * 0.8;
          });
          if (perto) { g2.push(u); usado.add(u.i); cresceu = true; }
        });
      }
      g2.sort((p, q) => (p.x * t.ux + p.y * t.uy) - (q.x * t.ux + q.y * t.uy));
      const s = g2.map((v) => v.s).join(' ');
      const cx = g2.reduce((m, v) => m + v.x, 0) / g2.length, cy = g2.reduce((m, v) => m + v.y, 0) / g2.length;
      grupos.push({ s, x: cx, y: cy, ux: t.ux, uy: t.uy });
    });
    const cotas = grupos.map((gq) => ({ ...gq, pol: parseCota(gq.s) })).filter((c) => c.pol && c.pol >= 6);
    // cada cota → lado paralelo, do lado de dentro, mais perto
    lados.forEach((l) => { l.cota = null; });
    cotas.forEach((c) => {
      let best = null, bd = Infinity;
      lados.forEach((l) => {
        if (Math.abs(c.ux * l.ux + c.uy * l.uy) < 0.95) return;
        const dx = c.x - l.a[0], dy = c.y - l.a[1];
        const along = dx * l.ux + dy * l.uy;
        const perp = -dx * l.uy + dy * l.ux; // > 0 = pra dentro (região à direita com y pra baixo)
        if (along < -2 || along > l.L + 2 || perp < -3 || perp > 40) return;
        const d = Math.abs(perp) + Math.abs(along - l.L / 2) * 0.05;
        if (d < bd) { bd = d; best = l; }
      });
      if (best && (!best.cota || bd < best.cotaD)) { best.cota = c; best.cotaD = bd; }
    });
    const comCota = lados.filter((l) => l.cota && l.L > 3);
    if (comCota.length < 2) return { ok: false, motivo: 'poucas_cotas', poly, lados };
    const razoes = comCota.map((l) => l.cota.pol / l.L).sort((p, q) => p - q);
    const med = razoes[Math.floor(razoes.length / 2)];
    const ruins = comCota.filter((l) => Math.abs(l.cota.pol / l.L / med - 1) > 0.025);
    if (ruins.length > comCota.length / 3) return { ok: false, motivo: 'escala_inconsistente', poly, lados };
    ruins.forEach((l) => { avisos.push('cota_ignorada:' + l.cota.s); l.cota = null; });
    const polPorPt = med;

    // ---------- 6. comprimentos (cota exata; resto fecha o polígono) ----------
    lados.forEach((l) => { l.pol = l.cota ? l.cota.pol : l.L * polPorPt; l.fixo = !!l.cota; });
    // fechamento: soma vetorial com os valores escolhidos tem que dar zero
    let ex = 0, ey = 0;
    lados.forEach((l) => { ex += l.ux * l.pol; ey += l.uy * l.pol; });
    const livres = lados.filter((l) => !l.fixo);
    const perim = lados.reduce((m, l) => m + l.pol, 0);
    if (livres.length && Math.hypot(ex, ey) < perim * 0.02) {
      // mínimos quadrados: Δ_k ao longo de u_k pros lados livres, Σ Δ_k u_k = −e
      let a11 = 0, a12 = 0, a22 = 0;
      livres.forEach((l) => { a11 += l.ux * l.ux; a12 += l.ux * l.uy; a22 += l.uy * l.uy; });
      const det = a11 * a22 - a12 * a12;
      let lx, ly;
      if (Math.abs(det) > 1e-9) { lx = (-ex * a22 + ey * a12) / det; ly = (ex * a12 - ey * a11) / det; }
      else { const n = a11 + a22 || 1; lx = -ex / n; ly = -ey / n; }
      livres.forEach((l) => { l.pol = Math.max(0.5, l.pol + l.ux * lx + l.uy * ly); });
    }

    // ---------- vãos → aberturas ----------
    const aberturas = [];
    vaos.forEach((v) => {
      const cx = (v.a[0] + v.b[0]) / 2, cy = (v.a[1] + v.b[1]) / 2;
      let best = -1, bd = Infinity;
      lados.forEach((l, i) => {
        const dx = cx - l.a[0], dy = cy - l.a[1];
        const along = dx * l.ux + dy * l.uy, perp = -dx * l.uy + dy * l.ux;
        if (along < 0 || along > l.L) return;
        if (Math.abs(Math.abs(l.ux * (v.b[0] - v.a[0]) + l.uy * (v.b[1] - v.a[1])) - v.larg) > 1) return; // vão paralelo ao lado
        const d = Math.abs(perp + v.t / 2); // centro do vão fica meia espessura pra fora
        if (d < bd) { bd = d; best = i; }
      });
      if (best < 0 || bd > v.t) return;
      const l = lados[best];
      const s1 = (v.a[0] - l.a[0]) * l.ux + (v.a[1] - l.a[1]) * l.uy;
      const s2 = (v.b[0] - l.a[0]) * l.ux + (v.b[1] - l.a[1]) * l.uy;
      const fator = l.pol / l.L; // pt → pol neste lado
      // o que tem DENTRO do vão (símbolos da legenda): traço azul de janela →
      // janela; traço da "Opening" → passagem; senão (batente da porta) → porta
      let tipo = 'door', altPol = null, largEscrita = null;
      const temLinha = (cor) => cor && dados.polys.some((q) => {
        if (!q.linha || !corIgual(q.stroke, cor, 8) || q.pts.length < 2) return false;
        const A = q.pts[0], B = q.pts[q.pts.length - 1];
        const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
        if (L < v.larg * 0.3 || Math.abs(((B[0] - A[0]) * v.u[0] + (B[1] - A[1]) * v.u[1]) / L) < 0.95) return false;
        const mx = (A[0] + B[0]) / 2 - v.o[0], my = (A[1] + B[1]) / 2 - v.o[1];
        const al = mx * v.u[0] + my * v.u[1], la = -mx * v.u[1] + my * v.u[0];
        return al > -1 && al < v.larg + 1 && la > v.v0 - 0.5 && la < v.v1 + 0.5;
      });
      if (temLinha(corJanela)) tipo = 'window';
      else if (temLinha(corAbertura)) tipo = 'passage';
      // texto tipo "24x97 Door" com a largura igual à do vão
      grupos.forEach((gq) => {
        const m = gq.s.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/i);
        if (!m) return;
        const lw = Number(m[1]);
        if (Math.abs(lw - v.larg * polPorPt) <= 4) { largEscrita = lw; altPol = Number(m[2]); }
      });
      aberturas.push({
        lado: best, tipo,
        x_pol: Math.min(s1, s2) * fator, larg_pol: largEscrita || Math.abs(s2 - s1) * fator, alt_pol: altPol
      });
    });

    // pé-direito escrito ("111-5/8 Ceiling Height")
    let tetoPol = null;
    grupos.forEach((gq) => {
      const m = gq.s.match(/^([\d\s\-\/\.'"]+?)\s*(ceiling|p[ée][ -]direito|altura del techo)/i);
      if (m) { const v = parseCota(/['"]/.test(m[1]) ? m[1] : m[1].trim() + '"'); if (v && v > 60) tetoPol = v; }
    });

    // ---------- saída no formato da IA ----------
    const lados2 = lados.map((l, i) => {
      const n = lados[(i + 1) % lados.length];
      const cr = l.ux * n.uy - l.uy * n.ux, dt = l.ux * n.ux + l.uy * n.uy;
      const tau = Math.atan2(cr, dt) * 180 / Math.PI; // giro na tela (y pra baixo): + = horário
      return { length_mm: Math.round(l.pol * MM_POR_POL), angle_to_next_deg: Math.round((180 - tau) * 10) / 10, cota: l.cota ? l.cota.s : null, dir: [l.ux, l.uy] };
    });
    return {
      ok: true, avisos, polPorPt,
      walls: lados2,
      openings: aberturas.map((a) => ({
        wall_index: a.lado, type: a.tipo, x_mm: Math.round(a.x_pol * MM_POR_POL), width_mm: Math.round(a.larg_pol * MM_POR_POL),
        height_mm: Math.round((a.alt_pol || (a.tipo === 'window' ? 48 : 80)) * MM_POR_POL),
        sill_mm: a.tipo === 'window' ? 914 : 0
      })),
      ceiling_mm: tetoPol ? Math.round(tetoPol * MM_POR_POL) : null,
      poly
    };
  }

  // Descrição em texto pra IA (vai no "notes" do read): ela tem que usar
  // ESTAS paredes, nesta ordem, e só pôr móveis/aberturas em cima delas.
  function descricao(r) {
    // curta: a função corta as observações em 800 caracteres
    const nome = (d) => {
      const [x, y] = d;
      if (Math.abs(x) > 0.92) return x > 0 ? 'CIMA' : 'BAIXO';
      if (Math.abs(y) > 0.92) return y > 0 ? 'DIREITA' : 'ESQUERDA';
      return 'inclinada';
    };
    const linhas = r.walls.map((w, i) => {
      const op = r.openings.filter((o) => o.wall_index === i).map((o) => `${o.type} ${o.width_mm}mm x=${o.x_mm}`).join(',');
      return `${i}=${w.length_mm}mm ${nome(w.dir)} ${w.angle_to_next_deg}°${op ? ' [' + op + ']' : ''}`;
    });
    return 'PAREDES EXATAS do desenho vetorial (NÃO mude; walls nesta ordem, sentido horário na planta; CIMA/DIREITA/... = lado na planta; [aberturas]): ' + linhas.join('; ') +
      '. Ponha cada volume no wall_index certo destes.';
  }



  // Troca as paredes/aberturas que a IA leu pelas EXATAS e leva os volumes
  // pras paredes certas. A IA recebeu a lista (descricao) e normalmente usa
  // os mesmos índices; se não usou, casa a ordem dela com a nossa testando
  // rotação e sentido invertido (o erro da Pantry era exatamente esse:
  // paredes em ordem inversa = ambiente espelhado). Sentido invertido também
  // espelha o x de cada volume na parede.
  function aplicaNaLeitura(room, fx) {
    const A = (room.walls || []).map((w) => Number(w.length_mm) || 0);
    const F = fx.walls.map((w) => w.length_mm);
    const n = F.length;
    let best = null;
    if (A.length) {
      for (const rev of [false, true]) for (let sh = 0; sh < n; sh++) {
        // índice da IA i → nosso índice
        const map = A.map((_, i) => (rev ? (sh - i + n * 4) : (i + sh)) % n);
        let err = 0;
        A.forEach((L, i) => { const f = F[map[i]]; err += Math.abs(L - f) / Math.max(300, f); });
        err /= A.length;
        if (A.length !== n) err += 0.25;
        if (!best || err < best.err - 1e-9) best = { err, map, rev };
      }
    }
    // sem casamento bom: cada parede da IA vai pra de comprimento mais parecido
    let modo = 'indices';
    if (!best || best.err > 0.2) {
      modo = 'comprimento';
      best = { map: A.map((L) => { let k = 0; F.forEach((f, j) => { if (Math.abs(f - L) < Math.abs(F[k] - L)) k = j; }); return k; }), rev: false };
    } else if (best.rev || best.map[0] !== 0) modo = best.rev ? 'invertida' : 'girada';
    (room.volumes || []).forEach((v) => {
      const i = Number(v.wall_index);
      if (!(i >= 0 && i < best.map.length)) { v.wall_index = Math.min(Math.max(0, i | 0), n - 1); return; }
      const j = best.map[i];
      const Lold = A[i] || F[j], Lnew = F[j];
      const w = Number(v.width_mm) || 0;
      let x = Number(v.x_mm) || 0;
      if (best.rev) x = Lold - x - w;
      if (Lold > 0 && Math.abs(Lold - Lnew) > 1) x = x * Lnew / Lold; // proporção
      v.x_mm = Math.round(Math.max(0, Math.min(x, Lnew - Math.min(w, Lnew))));
      v.wall_index = j;
    });
    const teto = fx.ceiling_mm || room.ceiling_mm;
    room.ceiling_mm = teto;
    room.walls = fx.walls.map((w) => ({ length_mm: w.length_mm, angle_to_next_deg: w.angle_to_next_deg, height_mm: teto }));
    room.openings = fx.openings.map((o) => Object.assign({}, o));
    return { modo };
  }

  const API = { extrai, monta, parseCota, descricao, aplicaNaLeitura, _int: { retMin, contorno, simplifica, corDaParede } };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.LegnoPdfParedes = API;
})(typeof window !== 'undefined' ? window : globalThis);
