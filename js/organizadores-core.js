// ===== Organizadores de gaveta — núcleo compartilhado (tela organizadores-gaveta.html + portal-73) =====
// ===== Núcleo dos organizadores de gaveta (geometria + 3MF + orçamento) =====
// Roda no navegador (window.OrgCore) e no Node (module.exports).
(function (root) {
  'use strict';

  // Contorno retangular de cantos arredondados, sentido anti-horário, origem no canto (0,0).
  function roundedRect(w, d, r, seg, inset) {
    const pts = [];
    const ri = Math.max(r - inset, 0.3);
    const cs = [[w - r, d - r, 0], [r, d - r, 90], [r, r, 180], [w - r, r, 270]];
    for (const [cx, cy, a0] of cs) {
      for (let i = 0; i <= seg; i++) {
        const a = (a0 + 90 * i / seg) * Math.PI / 180;
        pts.push([cx + ri * Math.cos(a), cy + ri * Math.sin(a)]);
      }
    }
    return pts;
  }

  // Organizador ABERTO: bandeja com parede e fundo. Malha fechada (watertight), em mm.
  // p = {w, d, h, wall, floor, radius}
  function meshAberto(p) {
    const seg = 6;
    const r = Math.max(p.radius, p.wall + 0.5);
    const O = roundedRect(p.w, p.d, r, seg, 0);
    const I = roundedRect(p.w, p.d, r, seg, p.wall);
    const n = O.length, H = p.h, F = p.floor;
    const V = [];
    const add = (x, y, z) => (V.push([x, y, z]), V.length - 1);
    const O0 = O.map(([x, y]) => add(x, y, 0));
    const O1 = O.map(([x, y]) => add(x, y, H));
    const I1 = I.map(([x, y]) => add(x, y, H));
    const I0 = I.map(([x, y]) => add(x, y, F));
    const cB = add(p.w / 2, p.d / 2, 0);
    const cF = add(p.w / 2, p.d / 2, F);
    const T = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      T.push([cB, O0[j], O0[i]]);                                   // fundo (para baixo)
      T.push([O0[i], O0[j], O1[j]], [O0[i], O1[j], O1[i]]);         // parede externa
      T.push([O1[i], O1[j], I1[j]], [O1[i], I1[j], I1[i]]);         // borda de cima
      T.push([I0[i], I1[j], I0[j]], [I0[i], I1[i], I1[j]]);         // parede interna
      T.push([cF, I0[i], I0[j]]);                                   // piso interno
    }
    return { V, T };
  }

  // ---------- textura do fundo (mesmo material do fundo liso) ----------
  // A base do fundo afina para `base` e o material que sobra vira relevo.
  // Média do relevo = floor - base  => volume igual ao fundo liso.
  const TEXTURAS = {
    liso: { nome: 'Liso' },
    ripado: { nome: 'Ripado', passo: 4 },
  };
  // perfil (x ao longo do passo) -> altura do relevo acima da base, média = m
  function perfil(tipo, comp, m) {
    const pts = [];
    if (tipo === 'ondulado') {
      const P = TEXTURAS.ondulado.passo, n = Math.ceil(comp / 0.5);
      for (let i = 0; i <= n; i++) { const x = comp * i / n; pts.push([x, m + m * Math.sin(2 * Math.PI * x / P)]); }
      return pts;
    }
    // ripado: nervura 50% com altura 2m ; slats: ripa 2/3 com altura 1.5m e frisos 1/3
    const P = TEXTURAS[tipo].passo, duty = tipo === 'ripado' ? 0.5 : 2 / 3, h = m / duty;
    const z0 = 0.001; // frisos com altura ~0 (não some a face)
    for (let x0 = 0; x0 < comp - 1e-6; x0 += P) {
      const a = x0, b = Math.min(x0 + P * duty, comp), c = Math.min(x0 + P, comp);
      pts.push([a, h], [b, h]);
      if (c > b + 1e-6) pts.push([b, z0], [c, z0]);
    }
    return pts;
  }
  // prisma: perfil no plano (u,z) extrudado em v. Malha fechada.
  function prisma(pts, v0, v1, zb, map) {
    const V = [], T = []; const n = pts.length;
    const add = (u, v, z) => { V.push(map(u, v, z)); return V.length - 1; };
    const A0 = [], A1 = [], B0 = [], B1 = [];
    pts.forEach(([u, h]) => { A0.push(add(u, v0, zb)); A1.push(add(u, v0, zb + h)); B0.push(add(u, v1, zb)); B1.push(add(u, v1, zb + h)); });
    for (let i = 0; i < n - 1; i++) {
      const j = i + 1;
      T.push([A1[i], B1[i], B1[j]], [A1[i], B1[j], A1[j]]); // topo
      T.push([A0[i], A0[j], B0[j]], [A0[i], B0[j], B0[i]]); // fundo
      T.push([A0[i], A1[i], A1[j]], [A0[i], A1[j], A0[j]]); // face v0
      T.push([B0[i], B1[j], B1[i]], [B0[i], B0[j], B1[j]]); // face v1
    }
    T.push([A0[0], B0[0], B1[0]], [A0[0], B1[0], A1[0]]);   // ponta u inicial
    const k = n - 1; T.push([A0[k], A1[k], B1[k]], [A0[k], B1[k], B0[k]]); // ponta u final
    return { V, T };
  }
  function juntar(a, b) { const o = a.V.length; return { V: a.V.concat(b.V), T: a.T.concat(b.T.map(t => t.map(k => k + o))) }; }
  function meshTextura(p) {
    const tipo = p.textura || 'liso'; if (tipo === 'liso') return null;
    const base = Math.min(0.6, p.floor), m = p.floor - base; if (m <= 0) return null;
    const mg = Math.max(p.wall + 0.7, 1.5);        // margem até a parede
    const x0 = mg, x1 = p.w - mg, y0 = mg, y1 = p.d - mg;
    if (x1 - x0 < 5 || y1 - y0 < 5) return null;
    // a área texturizada é menor que o piso interno: compensa para manter o volume igual
    const ri = Math.max(p.radius, p.wall + 0.5) - p.wall;
    const aPiso = (p.w - 2 * p.wall) * (p.d - 2 * p.wall) - (4 - Math.PI) * ri * ri;
    const mm = m * aPiso / ((x1 - x0) * (y1 - y0));
    if (p.direcao === 'profundidade') {
      const pts = perfil(tipo, y1 - y0, mm);
      return prisma(pts, x0, x1, base, (u, v, z) => [v, y0 + u, z]);
    }
    const pts = perfil(tipo, x1 - x0, mm);
    const m2 = prisma(pts, y0, y1, base, (u, v, z) => [x0 + u, v, z]);
    m2.T = m2.T.map(t => [t[0], t[2], t[1]]); // mapa sem espelho: inverte a ordem para a normal sair pra fora
    return m2;
  }
  function meshOrganizador(p) {
    if (p.tipo === 'cilindros') return meshCilindros(p);
    if (p.tipo === 'facas') return meshFacas(p);
    if (p.tipo === 'inclinado') return meshInclinado(p);
    if (p.tipo === 'cha') return meshCha(p);
    if (p.tipo === 'divisoria') return meshDivisoria(p);
    if (p.tipo === 'temperos') return meshTemperos(p);
    if (p.tipo === 'vinho') return meshVinho(p);
    if ((!p.tipo || p.tipo === 'aberto') && (p.d > PECA_MAX || p.w > PECA_MAX)) return meshAbertaDupla(p);
    if (p.textura === 'sem') return meshQuadro(p);
    if (p.textura === 'chapa') return meshQuadroL(p);
    const internos = p.internos && ((p.divCols || 1) > 1 || (p.divRows || 1) > 1);
    const tex = meshTextura(p);
    if (!tex) return internos ? meshDivisoria(p, meshAberto(p)) : meshAberto(p);
    let m = juntar(meshAberto({ ...p, floor: Math.min(0.6, p.floor) }), tex);
    if (internos) { const ex = m; m = meshDivisoria(p, ex); }
    // calibrado no Bambu (05/12): ripado soma ~0,078 s por mm² de fundo (muitas ripas curtas por camada)
    const mg = Math.max(p.wall + 0.7, 1.5);
    m.extraSeg = (p.w - 2 * mg) * (p.d - 2 * mg) * 0.078;
    return m;
  }

  // ---------- CILINDROS: caixa com tampa furada + tubos ----------
  // Tubo em cada furo (do fundo até a tampa) sustenta a tampa: vãos curtos, imprime sem suporte.
  const CIL = { tubo: 0.84, tampa: 1.6, gapMin: 1 };
  function layoutCil(p) {
    const Wi = p.w - 2 * p.wall, Di = p.d - 2 * p.wall, Do = p.diam + 2 * CIL.tubo;
    const maxC = Math.max(0, Math.floor(Wi / (Do + CIL.gapMin))), maxL = Math.max(0, Math.floor(Di / (Do + CIL.gapMin)));
    const nc = Math.min(p.cols || maxC, maxC), nl = Math.min(p.rows || maxL, maxL);
    const pts = [];
    for (let j = 0; j < nl; j++) for (let i = 0; i < nc; i++)
      pts.push([p.wall + Wi * (i + 0.5) / nc, p.wall + Di * (j + 0.5) / nl]);
    return { pts, nc, nl, maxC, maxL, vaoX: Wi / Math.max(nc, 1) - Do, vaoY: Di / Math.max(nl, 1) - Do };
  }
  function tubo(cx, cy, r, R, z0, z1, seg) {
    const V = [], T = [];
    const ring = (rad, z) => { const ix = []; for (let k = 0; k < seg; k++) { const a = 2 * Math.PI * k / seg; V.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a), z]); ix.push(V.length - 1); } return ix; };
    const O0 = ring(R, z0), O1 = ring(R, z1), I0 = ring(r, z0), I1 = ring(r, z1);
    for (let k = 0; k < seg; k++) {
      const j = (k + 1) % seg;
      T.push([O0[k], O0[j], O1[j]], [O0[k], O1[j], O1[k]]);   // externa
      T.push([I0[k], I1[j], I0[j]], [I0[k], I1[k], I1[j]]);   // interna
      T.push([O1[k], O1[j], I1[j]], [O1[k], I1[j], I1[k]]);   // topo
      T.push([O0[k], I0[j], O0[j]], [O0[k], I0[k], I0[j]]);   // base
    }
    return { V, T };
  }
  function soldar(pos) { // posições não indexadas -> V,T com vértices únicos
    const V = [], T = [], mapa = new Map();
    const id = (x, y, z) => { const k = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`; let i = mapa.get(k); if (i === undefined) { i = V.length; V.push([x, y, z]); mapa.set(k, i); } return i; };
    for (let i = 0; i < pos.length; i += 9) {
      const t = [id(pos[i], pos[i + 1], pos[i + 2]), id(pos[i + 3], pos[i + 4], pos[i + 5]), id(pos[i + 6], pos[i + 7], pos[i + 8])];
      if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) T.push(t);
    }
    return { V, T };
  }
  function meshCilindros(p) {
    const TH = root.THREE; if (!TH) throw new Error('THREE necessário para Cilindros');
    const seg = 48, r = p.diam / 2, R = r + CIL.tubo, zt = p.h - CIL.tampa;
    const L = layoutCil(p);
    let m = meshAberto(p);
    L.pts.forEach(([x, y]) => { m = juntar(m, tubo(x, y, r, R, p.floor, zt, seg)); });
    // tampa: contorno interno da caixa com os furos
    const rr = Math.max(p.radius, p.wall + 0.5);
    const I = roundedRect(p.w, p.d, rr, 6, p.wall);
    const shape = new TH.Shape(I.map(([x, y]) => new TH.Vector2(x, y)));
    L.pts.forEach(([x, y]) => { const h = new TH.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); shape.holes.push(h); });
    const g = new TH.ExtrudeGeometry(shape, { depth: CIL.tampa, bevelEnabled: false, curveSegments: seg });
    const pos = Array.from(g.attributes.position.array);
    for (let i = 2; i < pos.length; i += 3) pos[i] += zt;
    g.dispose();
    m = juntar(m, soldar(pos));
    return m;
  }

  // ---------- FACAS: bloco ripado em rampa com ranhuras ----------
  // Ripas (aletas) no sentido da profundidade; entre elas, as ranhuras onde a lâmina entra.
  // Rampa: baixa na frente, alta no fundo. Na frente fica espaço livre para os cabos.
  function layoutFacas(p) {
    const Wi = p.w - 2 * p.wall, Di = p.d - 2 * p.wall;
    const n = Math.max(1, Math.round(p.nFacas || 6)), slot = Math.max(1.5, p.ranhura || 4);
    const ripa = (Wi - n * slot) / (n + 1);
    const comp = Math.min(Math.max(20, p.compRanhura || Math.min(Di, 160)), Di);
    const hb = Math.min(p.h, Math.max(p.floor + 3, p.hFundo || p.h - 5));
    const hf = Math.min(hb, Math.max(p.floor + 2, p.hFrente || 15));
    return { n, slot, ripa, comp, hb, hf, Wi, Di, maxN: Math.max(1, Math.floor((Wi - 3) / (slot + 3))) };
  }
  // FACAS GRANDES EM 2 PARTES (08/12, Matt: "a faca tem 300 a 350 mm e a impressora faz no máximo 250...
  // uma caixa aberta em um lado e outra encaixando nessa"). Bloco de facas mais fundo que PECA_MAX sai em
  // 2 peças: TRÁS (lâminas, com as ripas/ranhuras, aberta na frente) e FRENTE (cabos, aberta atrás, com 2
  // abas de LUVA que entram por dentro das paredes da de trás). Cantos retos nas duas.
  const PECA_MAX = 240, LUVA = { comp: 20, folga: 0.2, ponte: 3 };
  function meshFacasDividida(p, L) {
    const w = p.w, d = p.d, t = p.wall, F = p.floor, H = p.h;
    const dA = Math.min(PECA_MAX, d - 40), ys = d - dA;                 // ys = emenda (medida da frente)
    // PARTE DE TRÁS: fundo, 2 laterais, parede do fundo, aberta na frente
    let A = caixaSolida(0, w, ys, d, 0, F);
    A = juntar(A, caixaSolida(0, t, ys, d, 0, H));
    A = juntar(A, caixaSolida(w - t, w, ys, d, 0, H));
    A = juntar(A, caixaSolida(t - 0.01, w - t + 0.01, d - t, d, 0, H));
    const comp = L ? Math.max(20, Math.min(L.comp, dA - t - LUVA.comp - 2)) : 0;
    const y1 = d - t, y0 = y1 - comp;
    const pts = L ? [[0, L.hf - F], [comp, L.hb - F]] : [];
    if (L && L.ripa >= 1) for (let i = 0; i <= L.n; i++) {
      const xa = t + i * (L.ripa + L.slot), xb = xa + L.ripa;
      A = juntar(A, prisma(pts, xa, xb, F, (u, v, z) => [v, y0 + u, z]));
    }
    // PARTE DA FRENTE: fundo, 2 laterais, parede da frente, aberta atrás + abas de luva
    let B = caixaSolida(0, w, 0, ys, 0, F);
    B = juntar(B, caixaSolida(0, t, 0, ys, 0, H));
    B = juntar(B, caixaSolida(w - t, w, 0, ys, 0, H));
    B = juntar(B, caixaSolida(t - 0.01, w - t + 0.01, 0, t, 0, H));
    const xi = t + LUVA.folga, xe = xi + t, ye = ys + LUVA.comp, zb = F + LUVA.folga;
    [[xi, xe, 0, xe], [w - xe, w - xi, w - xe, w]].forEach(([a, b, pa, pb]) => {
      B = juntar(B, caixaSolida(a, b, ys - 0.01, ye, zb, H));                         // aba que entra na de trás
      B = juntar(B, caixaSolida(pa, pb, ys - LUVA.ponte, ys, F - 0.01, H));           // ponte: liga a aba na parede
    });
    const m = juntar(A, B);
    m.partes = L ? [{ nome: 'Trás (lâminas)', mesh: A }, { nome: 'Frente (cabos)', mesh: B }] : [{ nome: 'Parte 1 (trás)', mesh: A }, { nome: 'Parte 2 (frente)', mesh: B }];
    m.dividida = { ys, dA, dB: ys + LUVA.comp, comp };
    return m;
  }
  // CAIXA ABERTA DUPLA (08/12, Matt: "cria uma caixa aberta dupla também"): caixa aberta maior que
  // PECA_MAX na profundidade OU na largura sai em 2 peças com o mesmo encaixe de luva (sem ripas).
  function meshAbertaDupla(p) {
    if (p.d > PECA_MAX) return meshFacasDividida(p, null);
    const q = Object.assign({}, p, { w: p.d, d: p.w });                  // largura grande: faz deitado e gira 90°
    const gira = mm => ({ V: mm.V.map(([x, y, z]) => [p.w - y, x, z]), T: mm.T });
    const m0 = meshFacasDividida(q, null), m = gira(m0);
    m.partes = m0.partes.map(pt => ({ nome: pt.nome.replace('trás', 'direita').replace('frente', 'esquerda'), mesh: gira(pt.mesh) }));
    m.dividida = m0.dividida;
    return m;
  }
  // FACAS GRANDES — UNIÃO EM C (13/12, Matt: "está abrindo embaixo e o encaixe não vai funcionar bem.
  // vou fechar com uma parede mais baixa, já serve de apoio pro cabo da faca... e pro resto do cabo uma
  // caixa com uma parede menor pras duas se unirem, podemos fazer um C de união"). Substitui a luva:
  // TRÁS (lâminas) é caixa FECHADA com a parede da frente BAIXA (apoio do cabo); FRENTE (cabos) é caixa
  // fechada com a parede de trás baixa, da mesma altura. As duas paredes baixas encostam uma na outra e
  // 1 ou 2 grampos em C (U de cabeça pra baixo) abraçam as duas por cima. O C imprime de costas na mesa.
  const UNIAO = { folga: 0.2, esp: 1.6, perna: 10, comp: 25, margem: 3 };
  function grampoC(x0, x1, ys, t, hx) {
    const U = UNIAO, gi = t + U.folga, e = U.esp, zt = hx + 0.1, zp = hx - U.perna;
    let c = caixaSolida(x0, x1, ys - gi - e, ys + gi + e, zt, zt + e);            // costas (em cima das paredes)
    c = juntar(c, caixaSolida(x0, x1, ys - gi - e, ys - gi, zp, zt + 0.01));       // perna do lado dos cabos
    c = juntar(c, caixaSolida(x0, x1, ys + gi, ys + gi + e, zp, zt + 0.01));       // perna do lado das lâminas
    return c;
  }
  function deCostas(mesh) { // vira de cabeça pra baixo (costas do C na mesa) e encosta na origem
    const V = mesh.V.map(([x, y, z]) => [x, -y, -z]);                             // giro de 180° em x (não espelha)
    const mn = [0, 1, 2].map(k => Math.min(...V.map(v => v[k])));
    return { V: V.map(v => [v[0] - mn[0], v[1] - mn[1], v[2] - mn[2]]), T: mesh.T };
  }
  function meshFacasUniao(p, L) {
    const w = p.w, d = p.d, t = p.wall, F = p.floor, H = p.h, U = UNIAO;
    const dA = Math.min(PECA_MAX, d - 40), ys = d - dA;                           // ys = emenda (medida da frente)
    const hx = Math.min(H, Math.max(F + U.perna + 2, L.hf));                       // altura das paredes baixas
    // TRÁS (lâminas): fundo, laterais, parede do fundo, parede da frente baixa
    let A = caixaSolida(0, w, ys, d, 0, F);
    A = juntar(A, caixaSolida(0, t, ys, d, 0, H));
    A = juntar(A, caixaSolida(w - t, w, ys, d, 0, H));
    A = juntar(A, caixaSolida(t - 0.01, w - t + 0.01, d - t, d, 0, H));
    A = juntar(A, caixaSolida(t - 0.01, w - t + 0.01, ys, ys + t, 0, hx));
    const comp = Math.max(20, Math.min(L.comp, dA - 2 * t - U.folga - U.esp - 2));
    const y1 = d - t, y0 = y1 - comp, pts = [[0, L.hf - F], [comp, L.hb - F]];
    if (L.ripa >= 1) for (let i = 0; i <= L.n; i++) {
      const xa = t + i * (L.ripa + L.slot), xb = xa + L.ripa;
      A = juntar(A, prisma(pts, xa, xb, F, (u, v, z) => [v, y0 + u, z]));
    }
    // FRENTE (cabos): fundo, laterais, parede da frente, parede de trás baixa
    let B = caixaSolida(0, w, 0, ys, 0, F);
    B = juntar(B, caixaSolida(0, t, 0, ys, 0, H));
    B = juntar(B, caixaSolida(w - t, w, 0, ys, 0, H));
    B = juntar(B, caixaSolida(t - 0.01, w - t + 0.01, 0, t, 0, H));
    B = juntar(B, caixaSolida(t - 0.01, w - t + 0.01, ys - t, ys, 0, hx));
    // grampos em C: 2 perto das laterais, ou 1 no meio se a caixa for estreita
    const li = w - 2 * t - 2 * U.margem, xs = li >= 2 * U.comp + 20 ? [t + U.margem, w - t - U.margem - U.comp] : [(w - U.comp) / 2];
    const grampos = xs.map(x => grampoC(x, x + U.comp, ys, t, hx));
    let m = juntar(A, B); grampos.forEach(g => { m = juntar(m, g); });
    let gm = null; grampos.forEach((g, k) => { const q = deCostas(g); const qq = { V: q.V.map(([x, y, z]) => [x, y + k * 14, z]), T: q.T }; gm = gm ? juntar(gm, qq) : qq; });
    m.partes = [{ nome: 'Trás (lâminas)', mesh: A }, { nome: 'Frente (cabos)', mesh: B }, { nome: (grampos.length > 1 ? grampos.length + ' grampos C' : 'Grampo C'), mesh: gm, semOrelhas: true }];
    m.dividida = { ys, dA, dB: ys, comp, hx, grampos: grampos.length };
    return m;
  }
  function meshFacas(p) {
    const L = layoutFacas(p);
    if (p.d > PECA_MAX) return meshFacasUniao(p, L);
    let m = meshAberto(p);
    if (L.ripa < 1) return m;
    const y1 = p.d - p.wall, y0 = y1 - L.comp;            // ripas encostadas na parede do fundo
    const pts = [[0, L.hf - p.floor], [L.comp, L.hb - p.floor]];
    let ef = 0;
    for (let i = 0; i <= L.n; i++) {
      const xa = p.wall + i * (L.ripa + L.slot), xb = xa + L.ripa;
      const f = prisma(pts, xa, xb, p.floor, (u, v, z) => [v, y0 + u, z]);
      m = juntar(m, f);
      // ripa grossa: o fatiador faz parede + preenchimento, não macico
      const hm = ((L.hf + L.hb) / 2 - p.floor), macico = L.ripa * L.comp * hm;
      if (L.ripa > 2.5) {
        const casca = 2 * 0.84 * L.comp * hm + 2 * 0.84 * L.ripa * hm + 2 * 0.8 * L.ripa * L.comp;
        ef += macico - Math.min(macico, casca + 0.15 * Math.max(0, macico - casca));
      }
    }
    m.ajusteVol = -ef;
    return m;
  }

  // ---------- INCLINADO: fileiras em degrau com piso inclinado (potes deitados) ----------
  function layoutIncl(p) {
    const Di = p.d - 2 * p.wall, K = Math.max(1, Math.round(p.fileiras || 3));
    const ang = Math.min(40, Math.max(5, p.angulo || 15)) * Math.PI / 180, deg = Math.max(0, p.degrau ?? 8);
    const Lr = Di / K, sub = Lr * Math.tan(ang), lim = p.h - 3 - p.floor;
    const topo = (K - 1) * deg + sub;
    const esc = topo > lim ? lim / topo : 1;              // não passa da altura da caixa
    return { K, Lr, sub: sub * esc, deg: deg * esc, ang: Math.atan(sub * esc / Lr) * 180 / Math.PI, cortou: esc < 1, Di };
  }
  function meshInclinado(p) {
    const L = layoutIncl(p);
    let m = meshAberto(p);
    const pts = [], base = 1.2;                            // 1,2 mm mínimo sob a rampa
    for (let i = 0; i < L.K; i++) {
      const u0 = i * L.Lr, u1 = (i + 1) * L.Lr, z0 = base + i * L.deg;
      pts.push([u0, z0], [u1, z0 + L.sub]);
    }
    const r = prisma(pts, p.wall, p.w - p.wall, p.floor, (u, v, z) => [v, p.wall + u, z]);
    m = juntar(m, r);
    // a rampa é maciça no desenho, mas o fatiador faz casca + 15%: corrige o volume do orçamento
    let area = 0, topoA = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ua, za] = pts[i], [ub, zb] = pts[i + 1];
      area += (ub - ua) * (za + zb) / 2;
      topoA += Math.hypot(ub - ua, zb - za);
    }
    const larg = p.w - 2 * p.wall, V = area * larg;
    const casca = topoA * larg * 0.8 + 2 * area * 0.84;
    m.ajusteVol = -(V - Math.min(V, casca + 0.15 * Math.max(0, V - casca)));
    return m;
  }

  // ---------- CHÁ: colunas do tamanho do sachê, sachês em pé ----------
  const CHA = { div: 1.26, folga: 3, espSache: 6 };
  function layoutCha(p) {
    const Wi = p.w - 2 * p.wall, Di = p.d - 2 * p.wall, t = CHA.div;
    const larg = Math.max(20, p.largSache || 70) + CHA.folga;
    const max = Math.max(1, Math.floor((Wi + t) / (larg + t)));
    const n = Math.min(Math.max(1, Math.round(p.colsCha || max)), max);
    const col = (Wi - (n - 1) * t) / n;
    return { n, max, col, t, Wi, Di, porColuna: Math.floor(Di / CHA.espSache), larg };
  }
  function meshCha(p) {
    const L = layoutCha(p);
    let m = meshAberto(p);
    const hDiv = p.h - p.floor;
    for (let i = 1; i < L.n; i++) {
      const xa = p.wall + i * L.col + (i - 1) * L.t;
      m = juntar(m, prisma([[0, hDiv], [L.Di, hDiv]], xa, xa + L.t, p.floor, (u, v, z) => [v, p.wall + u, z]));
    }
    return m;
  }

  // ---------- SEM FUNDO: só o quadro de paredes (o fundo da gaveta faz o papel de fundo) ----------
  function meshQuadro(p) {
    const seg = 6, r = Math.max(p.radius, p.wall + 0.5);
    const O = roundedRect(p.w, p.d, r, seg, 0), I = roundedRect(p.w, p.d, r, seg, p.wall);
    const n = O.length, H = p.h, V = [], T = [];
    const add = (x, y, z) => (V.push([x, y, z]), V.length - 1);
    const O0 = O.map(([x, y]) => add(x, y, 0)), O1 = O.map(([x, y]) => add(x, y, H));
    const I0 = I.map(([x, y]) => add(x, y, 0)), I1 = I.map(([x, y]) => add(x, y, H));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      T.push([O0[i], O0[j], O1[j]], [O0[i], O1[j], O1[i]]);   // externa
      T.push([I0[i], I1[j], I0[j]], [I0[i], I1[i], I1[j]]);   // interna
      T.push([O1[i], O1[j], I1[j]], [O1[i], I1[j], I1[i]]);   // topo
      T.push([O0[i], I0[j], O0[j]], [O0[i], I0[i], I0[j]]);   // base
    }
    return { V, T };
  }

  // ---------- QUADRO COM ABA EM L + CHAPA 1/4" de madeira apoiada na aba ----------
  const CHAPA = { esp: 6.35, aba: 5, abaH: 1.2, folga: 1 };
  function anel(w, d, rOut, seg, inset) { // contorno com o mesmo nº de pontos; centro do canto acompanha o recuo
    const ri = Math.max(rOut - inset, 0.3), c = inset + ri, pts = [];
    const cs = [[w - c, d - c, 0], [c, d - c, 90], [c, c, 180], [w - c, c, 270]];
    for (const [cx, cy, a0] of cs) for (let i = 0; i <= seg; i++) { const a = (a0 + 90 * i / seg) * Math.PI / 180; pts.push([cx + ri * Math.cos(a), cy + ri * Math.sin(a)]); }
    return pts;
  }
  function meshQuadroL(p) {
    const seg = 6, r = Math.max(p.radius, p.wall + 0.5), A = CHAPA;
    // perfil fechado (recuo, z) percorrido no sentido que dá normal para fora
    const prof = [[0, 0], [0, p.h], [p.wall, p.h], [p.wall, A.abaH], [p.wall + A.aba, A.abaH], [p.wall + A.aba, 0]];
    const rings = prof.map(([ins, z]) => anel(p.w, p.d, r, seg, ins).map(([x, y]) => [x, y, z]));
    const V = [], T = [], ids = rings.map(rg => rg.map(v => (V.push(v), V.length - 1)));
    const n = rings[0].length, k = prof.length;
    for (let a = 0; a < k; a++) {
      const A0 = ids[a], B0 = ids[(a + 1) % k];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; T.push([A0[i], A0[j], B0[j]], [A0[i], B0[j], B0[i]]); }
    }
    return { V, T };
  }
  function medidaChapa(p) { // chapa encaixa dentro das paredes, apoiada na aba
    return { w: p.w - 2 * p.wall - 2 * CHAPA.folga, d: p.d - 2 * p.wall - 2 * CHAPA.folga, esp: CHAPA.esp, z: CHAPA.abaH };
  }

  // ---------- COM DIVISÓRIA: compartimentos na largura e na profundidade ----------
  // Divisórias com a mesma espessura da parede; altura padrão 2/3 da caixa (1/3 mais baixa).
  function caixa(x0, x1, y0, y1, z0, z1) {
    const V = [[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
    const T = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
    return { V, T };
  }
  function layoutDiv(p) {
    const t = p.wall, Wi = p.w - 2 * p.wall, Di = p.d - 2 * p.wall;
    const nc = Math.max(1, Math.round(p.divCols || 2)), nl = Math.max(1, Math.round(p.divRows || 1));
    const cw = (Wi - (nc - 1) * t) / nc, cd = (Di - (nl - 1) * t) / nl;
    const frac = Math.min(1, Math.max(0.1, (p.divAltura ?? 67) / 100));
    const xs = [], ys = [];
    for (let i = 1; i < nc; i++) xs.push(p.wall + i * cw + (i - 1) * t);   // início de cada divisória vertical
    for (let j = 1; j < nl; j++) ys.push(p.wall + j * cd + (j - 1) * t);
    return { t, nc, nl, cw, cd, xs, ys, hDiv: Math.max(p.floor + 2, p.h * frac) };
  }
  function meshDivisoria(p, base) {
    const L = layoutDiv(p);
    let m = base || meshAberto(p);
    const z0 = p.floor, z1 = L.hDiv;
    // verticais (no sentido da profundidade), parede a parede
    L.xs.forEach(x => { m = juntar(m, caixa(x, x + L.t, p.wall, p.d - p.wall, z0, z1)); });
    // horizontais (no sentido da largura), em trechos entre as verticais (sem sobrepor)
    const cortes = [p.wall, ...L.xs.flatMap(x => [x, x + L.t]), p.w - p.wall];
    L.ys.forEach(y => {
      for (let k = 0; k < cortes.length; k += 2) m = juntar(m, caixa(cortes[k], cortes[k + 1], y, y + L.t, z0, z1));
    });
    return m;
  }

  // ---------- TEMPEROS: fileira de berços em meio-cilindro inclinados ----------
  // Sólido com topo z = s(v) + h(u): h(u) = perfil dos berços (corte vertical de cilindro inclinado = elipse),
  // s(v) = rampa (sobe pro fundo e para na altura da caixa). Fundo do pote apoia na parede da frente.
  function solidoTopo(us, hs, vs, ss, zb) {
    const V = [], T = [], nu = us.length, nv = vs.length;
    const top = [], bot = [];
    for (let j = 0; j < nv; j++) {
      top.push(us.map((u, i) => (V.push([u, vs[j], zb + hs[i] + ss[j]]), V.length - 1)));
      bot.push(us.map(u => (V.push([u, vs[j], zb]), V.length - 1)));
    }
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
      T.push([top[j][i], top[j][i + 1], top[j + 1][i + 1]], [top[j][i], top[j + 1][i + 1], top[j + 1][i]]);
      T.push([bot[j][i], bot[j + 1][i + 1], bot[j][i + 1]], [bot[j][i], bot[j + 1][i], bot[j + 1][i + 1]]);
    }
    for (let i = 0; i < nu - 1; i++) { // faces da frente (v0) e de trás (vN)
      T.push([bot[0][i], bot[0][i + 1], top[0][i + 1]], [bot[0][i], top[0][i + 1], top[0][i]]);
      const k = nv - 1; T.push([bot[k][i], top[k][i + 1], bot[k][i + 1]], [bot[k][i], top[k][i], top[k][i + 1]]);
    }
    for (let j = 0; j < nv - 1; j++) { // laterais (u0 e uN)
      T.push([bot[j][0], top[j][0], top[j + 1][0]], [bot[j][0], top[j + 1][0], bot[j + 1][0]]);
      const k = nu - 1; T.push([bot[j][k], top[j + 1][k], top[j][k]], [bot[j][k], bot[j + 1][k], top[j + 1][k]]);
    }
    const m = { V, T };
    if (meshVolume(m) < 0) m.T = m.T.map(t => [t[0], t[2], t[1]]);
    return m;
  }
  // ---------- PORTA-VINHO (08/12, Matt: "usinar o fundo pra encaixar e colar direto o suporte") ----------
  // Sem caixa: 2 TRAVES atravessando a gaveta — a do corpo (baixa) e a do gargalo (alta) — com a
  // garrafa DEITADA e NIVELADA (rolha molhada). Embaixo de cada trave uma LINGUETA que entra num RASGO
  // usinado no fundo da gaveta e é colada. Trave mais larga que PECA_MAX sai em pedaços (mesmo rasgo).
  const GARRAFAS = { bordeaux: { nome: 'Bordeaux', d: 80, l: 300, gargalo: 30 }, pinot: { nome: 'Pinot Noir', d: 85, l: 300, gargalo: 30 }, champagne: { nome: 'Champagne', d: 90, l: 305, gargalo: 31 } };
  // 13/12 (Matt: "está todo torto porque a impressora trabalha. melhor fazer de pé e não deitado. faz
  // cavilhas de 8 mm que prendam em buracos na base. 2 ou 3"): a trave agora IMPRIME EM PÉ, do jeito que
  // fica na gaveta. Saiu a lingueta/rasgo: embaixo de cada pedaço há 2 ou 3 FUROS Ø8 pra CAVILHA de 8 mm,
  // que entra também num furo no fundo da gaveta. Pé de 14 mm embaixo (largura pro furo e pra ficar em
  // pé firme); em cima a trave continua com 8 mm. As cavilhas (Ø7,8 × 22) vão impressas no 3MF.
  const TVI = { esp: 8, folga: 0.5, vao: 4, margem: 3, entre: 6, recuo: 5, posCorpo: 0.22, posGarg: 0.86, abraco: 0.3, abracoG: 0.2,
    pe: 14, peH: 16, furoD: 8.3, furoH: 11, cavD: 7.8, cavL: 22, baseD: 8, baseH: 11, sobra: 3 };
  function layoutVinho(p) {
    const g = GARRAFAS[p.garrafa] || GARRAFAS.bordeaux, T = TVI;
    const D = p.garrafaD || g.d, Lg = p.garrafaL || g.l, rg = (p.gargaloD || g.gargalo) / 2;
    const R = D / 2 + T.folga, rn = rg + T.folga + 0.5;
    const az = T.vao + D / 2;                                            // eixo da garrafa acima do fundo
    const n = Math.max(0, Math.floor((p.w - 2 * T.margem + T.entre) / (D + T.entre)));
    const vaoIgual = n ? (p.w - n * D) / (n + 1) : 0;
    const centros = []; for (let k = 0; k < n; k++) centros.push(vaoIgual * (k + 1) + D * (k + 0.5));
    const yBase = p.d - T.recuo;                                         // fundo da garrafa (atrás), gargalo pra frente
    const yCorpo = yBase - Lg * T.posCorpo, yGarg = yBase - Lg * T.posGarg;
    const topoC = az - R * T.abraco, topoG = az - rn * T.abracoG;
    // cortes da trave em pedaços <= PECA_MAX, sempre no meio entre duas garrafas
    const cortes = [0]; const meios = centros.slice(1).map((c, k) => (c + centros[k]) / 2);
    let ini = 0; while (p.w - ini > PECA_MAX) { const cand = meios.filter(m => m > ini + 10 && m - ini <= PECA_MAX); const c = cand.length ? cand[cand.length - 1] : ini + PECA_MAX; cortes.push(c); ini = c; }
    cortes.push(p.w);
    const L = { g, D, Lg, R, rn, az, n, centros, yBase, yCorpo, yGarg, topoC, topoG, cortes, cabe: n > 0 && yBase - Lg >= -1 };
    // furos das cavilhas, por trave e por pedaço (x medido da lateral esquerda do bloco)
    L.traves = [['corpo', yCorpo, R, topoC], ['gargalo', yGarg, rn, topoG]].map(([nome, yc, r, topo]) => {
      const pedacos = [];
      for (let k = 0; k < cortes.length - 1; k++) {
        const xa = cortes[k] + (k ? 0.2 : 0), xb = cortes[k + 1] - (k < cortes.length - 2 ? 0.2 : 0);
        const pf = perfilTrave(L, r, topo, xa, xb);
        pedacos.push({ xa, xb, U: pf.U, H: pf.H, furos: n ? furosTrave(pf, xa, xb) : [] });
      }
      return { nome, yc, r, topo, doFundo: p.d - yc, pedacos };
    });
    L.nFuros = L.traves.reduce((a, tr) => a + tr.pedacos.reduce((b, pc) => b + pc.furos.length, 0), 0);
    return L;
  }
  function alturaEm(pf, x) { // altura do topo da trave em x (interpolada)
    const U = pf.U, H = pf.H; if (x <= U[0]) return H[0]; if (x >= U[U.length - 1]) return H[H.length - 1];
    for (let i = 0; i < U.length - 1; i++) if (x <= U[i + 1]) { const f = (x - U[i]) / Math.max(1e-9, U[i + 1] - U[i]); return H[i] + f * (H[i + 1] - H[i]); }
    return H[H.length - 1];
  }
  function minAltura(pf, a, b) { let m = Infinity; for (let x = a; x <= b + 1e-6; x += 0.5) m = Math.min(m, alturaEm(pf, x)); pf.U.forEach((u, i) => { if (u >= a && u <= b) m = Math.min(m, pf.H[i]); }); return m; }
  function furosTrave(pf, xa, xb) { // 2 furos (3 se o pedaço passa de 160 mm), onde a trave é alta o bastante
    const T = TVI, h = T.pe / 2, ok = [];
    for (let x = xa + h + 0.5; x <= xb - h - 0.5 + 1e-6; x += 0.5) if (minAltura(pf, x - h, x + h) >= T.furoH + T.sobra) ok.push(x);
    if (!ok.length) return [];
    const quer = xb - xa > 160 ? 3 : 2, f = [ok[0]];
    if (ok[ok.length - 1] - ok[0] >= 30) f.push(ok[ok.length - 1]);
    if (quer === 3 && f.length === 2) { const meio = (xa + xb) / 2; const c = ok.reduce((a, x) => Math.abs(x - meio) < Math.abs(a - meio) ? x : a, ok[0]); if (c - f[0] >= 30 && f[1] - c >= 30) f.splice(1, 0, c); }
    return f.map(x => Math.round(x * 10) / 10);
  }
  function cortaPerfil(pf, a, b) { // pedaço do perfil entre a e b
    const U = [a], H = [alturaEm(pf, a)];
    pf.U.forEach((u, i) => { if (u > a + 1e-6 && u < b - 1e-6) { U.push(u); H.push(pf.H[i]); } });
    U.push(b); H.push(alturaEm(pf, b));
    return { U, H };
  }
  function blocoFuro(cx, cy, s, r, z0, z1, seg) { // bloco quadrado (lado 2s) com furo redondo vertical de z0 a z1
    seg = seg || 32; const V = [], T = [], O = [], I = [];
    for (let i = 0; i < seg; i++) {
      const a = 2 * Math.PI * i / seg, c = Math.cos(a), sn = Math.sin(a), k = s / Math.max(Math.abs(c), Math.abs(sn));
      O.push([cx + k * c, cy + k * sn]); I.push([cx + r * c, cy + r * sn]);
    }
    const o0 = O.map(([x, y]) => (V.push([x, y, z0]), V.length - 1)), o1 = O.map(([x, y]) => (V.push([x, y, z1]), V.length - 1));
    const i0 = I.map(([x, y]) => (V.push([x, y, z0]), V.length - 1)), i1 = I.map(([x, y]) => (V.push([x, y, z1]), V.length - 1));
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      T.push([o0[i], o0[j], o1[j]], [o0[i], o1[j], o1[i]]);     // lado de fora
      T.push([i0[i], i1[j], i0[j]], [i0[i], i1[i], i1[j]]);     // furo
      T.push([o0[i], i0[j], o0[j]], [o0[i], i0[i], i0[j]]);     // anel de baixo
      T.push([o1[i], o1[j], i1[j]], [o1[i], i1[j], i1[i]]);     // anel de cima (fica coberto pelo resto da trave)
    }
    const m = { V, T }; if (meshVolume(m) < 0) m.T = m.T.map(t => [t[0], t[2], t[1]]); return m;
  }
  function travePe(pc, yc) { // um pedaço de trave em pé, com pé de 14 mm e furos de cavilha embaixo
    const T = TVI, h = T.pe / 2, zf = T.furoH;
    const cortes = [pc.xa]; pc.furos.forEach(x => cortes.push(x - h, x + h)); cortes.push(pc.xb);
    let m = null; const add = q => { m = m ? juntar(m, q) : q; };
    for (let k = 0; k < cortes.length - 1; k++) {
      const a = cortes[k], b = cortes[k + 1]; if (b - a < 0.05) continue;
      const pf = cortaPerfil(pc, a, b), furo = k % 2 === 1;
      const zb = furo ? zf - 0.01 : 0;
      add(solidoTopo(pf.U, pf.H.map(v => v - zb), [yc - T.esp / 2, yc + T.esp / 2], [0, 0], zb));                 // corpo da trave (8 mm)
      add(solidoTopo(pf.U, pf.H.map(v => Math.max(0.3, Math.min(v, T.peH) - zb)), [yc - h, yc + h], [0, 0], zb)); // pé (14 mm)
      if (furo) add(blocoFuro((a + b) / 2, yc, h, T.furoD / 2, 0, zf));
    }
    return m;
  }
  function cavilhas(n) { // cavilhas Ø7,8 × 22 em pé, em fila
    let m = null; for (let i = 0; i < n; i++) { const q = discoZ(i * 12, 0, TVI.cavD / 2, 0, TVI.cavL, 32); m = m ? juntar(m, q) : q; }
    return m;
  }
  function perfilTrave(L, r, topo, xa, xb) { // alturas do topo da trave ao longo de x (meia-lua em cada garrafa)
    const us = [xa], hs = [topo];
    L.centros.forEach(c => {
      const hw = Math.sqrt(Math.max(0, r * r - (L.az - topo) ** 2)), N = 24;
      for (let i = 0; i <= N; i++) { const u = c - hw + 2 * hw * i / N; const dz = Math.sqrt(Math.max(0, r * r - (u - c) ** 2)); us.push(u); hs.push(Math.max(1.2, Math.min(topo, L.az - dz))); }
    });
    us.push(xb); hs.push(topo);
    const U = [], H = []; us.forEach((u, i) => { if (u >= xa - 1e-6 && u <= xb + 1e-6 && (!U.length || u > U[U.length - 1] + 1e-6)) { U.push(u); H.push(hs[i]); } });
    return { U, H };
  }
  function meshVinho(p) {
    const L = layoutVinho(p), T = TVI;
    if (!L.cabe) return caixaSolida(0, p.w, 0, p.d, 0, 0.6);
    let m = null; const partes = [];
    L.traves.forEach(tr => {
      tr.pedacos.forEach((pc, k) => {
        const pe = travePe(pc, tr.yc);
        m = m ? juntar(m, pe) : pe;
        const mn = [0, 1, 2].map(i => Math.min(...pe.V.map(v => v[i])));
        partes.push({ nome: 'Trave do ' + tr.nome + (tr.pedacos.length > 1 ? ' ' + (k + 1) : '') + ' (em pé)', mesh: { V: pe.V.map(v => [v[0] - mn[0], v[1] - mn[1], v[2] - mn[2]]), T: pe.T } });
      });
    });
    if (L.nFuros) partes.push({ nome: L.nFuros + ' cavilhas 8 mm', mesh: cavilhas(L.nFuros), semOrelhas: true });
    m.partes = partes;
    return m;
  }
  // garrafas no 3D (vidro verde escuro + cápsula), deitadas, gargalo pra frente
  function garrafasVinho(TH, p) {
    TH = TH || root.THREE;
    const gr = new TH.Group(), L = layoutVinho(p); if (!L.cabe) return gr;
    const vidro = new TH.MeshLambertMaterial({ color: 0x1f3b22, transparent: true, opacity: 0.85 });
    const caps = new TH.MeshLambertMaterial({ color: 0x5a1420 });
    const r = L.D / 2, rg = L.rn - 1, Lc = L.Lg * 0.62, Lo = L.Lg * 0.13, Ln = L.Lg - Lc - Lo;
    L.centros.forEach(cx => {
      const g = new TH.Group();
      const c1 = new TH.Mesh(new TH.CylinderGeometry(r, r, Lc, 40), vidro); c1.position.y = Lc / 2;
      const c2 = new TH.Mesh(new TH.CylinderGeometry(rg, r, Lo, 40), vidro); c2.position.y = Lc + Lo / 2;
      const c3 = new TH.Mesh(new TH.CylinderGeometry(rg, rg, Ln, 28), vidro); c3.position.y = Lc + Lo + Ln / 2;
      const c4 = new TH.Mesh(new TH.CylinderGeometry(rg + 0.4, rg + 0.4, Ln * 0.6, 28), caps); c4.position.y = Lc + Lo + Ln * 0.7;
      g.add(c1, c2, c3, c4);
      g.rotation.z = Math.PI; g.position.set(cx, L.yBase, L.az);           // fundo atrás, gargalo pra frente
      gr.add(g);
    });
    return gr;
  }
  function layoutTemp(p) {
    const a = Math.min(60, Math.max(3, p.anguloT || 12)) * Math.PI / 180;
    const r = Math.max(5, (p.diamPote || 45) / 2 + 1);           // +1 mm de folga no raio
    const rib = 3, Wi = p.w - 2 * p.wall, Di = p.d - 2 * p.wall;
    const n = Math.max(0, Math.floor((Wi - rib) / (2 * r + rib)));
    const pitch = n ? (Wi - rib) / n : 0;
    const prof = r / Math.cos(a);                                 // fundo do berço no corte vertical
    const c0 = 1.2 + prof;                                        // topo na frente (acima do fundo)
    const lim = p.h - p.floor;                                    // não passa da altura da caixa
    const run = Math.max(0, Math.min(Di, (lim - c0) / Math.tan(a)));
    const compPote = p.compPote || 110;
    const alturaPote = p.floor + 1.2 + compPote * Math.sin(a) + 2 * r * Math.cos(a);
    const L = { a, r, rib, n, pitch, Wi, Di, prof, c0, lim, run, compPote, alturaPote, cabe: run >= 15 && n > 0 };
    const ac = p.acab || (p.fechado ? 'fechado' : 'guias');
    return ac === 'guias' ? layoutGuiasT(p, L) : ac === 'chapa' ? layoutChapaT(p, L) : L;
  }
  // PEÇA ÚNICA COM GUIAS INCLINADAS (07/12, Matt: "parede uns 3 mm, fundo inteiro mais grosso, guias
  // inclinadas: começa baixo e na outra ponta fica alto pra deixar o pote inclinado... já deixa aquela
  // margem configurada pra não empenar"). Caixa com parede/fundo próprios (não os da tela), cantos
  // arredondados, 2 guias por pote com o topo em rampa, e orelhas nos 4 cantos (anti-empenamento).
  const TGU = { wall: 1.6, floor: 2, raio: 5, guiaE: 2.4, folgaGuia: 2, h0: 6, sag: 5, folgaPote: 2, orelhaR: 9, orelhaH: 0.3 };
  function pGuias(p) { return Object.assign({}, p, { wall: TGU.wall, floor: TGU.floor, radius: Math.max(p.radius || 0, TGU.raio) }); }
  function layoutGuiasT(p0, base) {
    const p = pGuias(p0), T = TGU;
    const a = Math.min(30, Math.max(0, p.anguloT ?? 12)) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), tg = Math.tan(a);
    const R = (p.diamPote || 45) / 2, lp = p.compPote || 110;
    const meioVao = Math.sqrt(Math.max(0, R * R - (R - T.sag) ** 2));   // pote encosta na quina de dentro das guias
    const Wi = p.w - 2 * p.wall, n = Math.max(0, Math.floor((Wi - 2) / (2 * R + T.folgaPote)));
    const vaoIgual = n ? (Wi - n * 2 * R) / (n + 1) : 0;
    const centros = []; for (let k = 0; k < n; k++) centros.push(p.wall + vaoIgual * (k + 1) + 2 * R * (k + 0.5));
    const yf = p.wall + T.folgaGuia, yb = p.d - p.wall - T.folgaGuia, run = yb - yf;
    const h1 = T.h0 + run * tg;                                          // altura da guia no fundo
    const hc = R - T.sag;                                                // eixo do pote acima da quina da guia
    const s0 = Math.max(0, (p.wall + 1 - yf + (hc + R) * sa) / ca);
    const alturaPote = p.floor + T.h0 + (s0 + lp) * sa + (hc + R) * ca;
    return Object.assign({}, base, { chapa: true, guias: true, wall: p.wall, a, ca, sa, R, lp, meioVao, vaoIgual, n, centros, yf, yb, run, h1, hc, s0,
      lineZ0: p.floor + T.h0, alturaPote, Wp: Wi, Lp: run, cabe: n > 0 && run > 20 && p.floor + h1 < p.h + 0.01 });
  }
  function prismaXq(x0, x1, poly) { // polígono convexo (y,z) estendido em x
    const k = poly.length, V = [], T = [];
    poly.forEach(([y, z]) => V.push([x0, y, z])); poly.forEach(([y, z]) => V.push([x1, y, z]));
    for (let i = 1; i < k - 1; i++) T.push([0, i + 1, i], [k, k + i, k + i + 1]);
    for (let i = 0; i < k; i++) { const j = (i + 1) % k; T.push([i, j, k + j], [i, k + j, k + i]); }
    const m = { V, T };
    if (meshVolume(m) < 0) m.T = m.T.map(t => [t[0], t[2], t[1]]);
    return m;
  }
  function discoZ(cx, cy, r, z0, z1, seg) {
    seg = seg || 32; const V = [], T = [];
    for (let i = 0; i < seg; i++) { const a = 2 * Math.PI * i / seg; V.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z0]); }
    for (let i = 0; i < seg; i++) { const a = 2 * Math.PI * i / seg; V.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z1]); }
    for (let i = 1; i < seg - 1; i++) T.push([0, i + 1, i], [seg, seg + i, seg + i + 1]);
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; T.push([i, j, seg + j], [i, seg + j, seg + i]); }
    const m = { V, T }; if (meshVolume(m) < 0) m.T = m.T.map(t => [t[0], t[2], t[1]]); return m;
  }
  // ORELHAS anti-empenamento (08/12, Matt: "coloca aquelas bolas na base pra não empenar"): 4 discos de
  // Ø18 × 0,3 mm nos cantos da base de QUALQUER peça, só no 3MF (no 3D da gaveta não aparecem). Saem com a mão.
  function comOrelhas(mesh) {
    const xs = mesh.V.map(v => v[0]), ys = mesh.V.map(v => v[1]), zs = mesh.V.map(v => v[2]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), z0 = Math.min(...zs);
    let m = mesh;
    const k = 7;   // centro 7 mm pra dentro: a orelha passa só ~2 mm da peça (peça de 250 + orelhas cabe na mesa de 256)
    [[x0 + k, y0 + k], [x1 - k, y0 + k], [x1 - k, y1 - k], [x0 + k, y1 - k]].forEach(([x, y]) => { m = juntar(m, discoZ(x, y, TGU.orelhaR, z0, z0 + TGU.orelhaH)); });
    return m;
  }
  function meshTemperosGuias(p0, L) {
    const p = pGuias(p0), T = TGU;
    let m = meshAberto(p);
    if (!L.cabe) return m;
    const z0 = p.floor - 0.01, zf = p.floor + T.h0, zb = p.floor + L.h1;
    L.centros.forEach(c => {
      [[c - L.meioVao - T.guiaE, c - L.meioVao], [c + L.meioVao, c + L.meioVao + T.guiaE]].forEach(([x0, x1]) => {
        m = juntar(m, prismaXq(x0, x1, [[L.yf, z0], [L.yb, z0], [L.yb, zb], [L.yf, zf]]));
      });
    });
    return m;   // orelhas: entram no 3MF (comOrelhas), em toda peça
  }
  // CAIXA + CHAPA COM CANALETAS (07/12, Matt: "faz em 2 etapas: um box normal com uma linha de apoio
  // e uma chapa fina com canaletas pra cima"): a caixa tem o chão só em QUADRO (moldura) e uma linha
  // de apoio na parede do fundo; a chapa (0,8 mm) imprime deitada e entra inclinada — a frente no
  // quadro, o fundo na linha. Cada pote apoia em 2 canaletas (não dança) e fica 1 mm acima da chapa.
  const TCH = { pele: 0.2, esp: 1.6, canL: 1.6, canH: 6, folga: 0.5, apoioL: 2, quadro: 6, folgaPote: 2, recuoCan: 3, triH: 4, triB: 3 };
  function layoutChapaT(p, base) {
    const a = Math.min(30, Math.max(0, p.anguloT ?? 12)) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), tg = Math.tan(a);
    const R = (p.diamPote || 45) / 2, lp = p.compPote || 110, T = TCH;
    const meioVao = Math.sqrt(Math.max(0, R * R - (R - (T.canH - 1)) ** 2));   // pote 1 mm acima da chapa
    const xf = p.wall + T.folga, Wp = p.w - 2 * p.wall - 2 * T.folga;
    const yf = p.wall + T.folga, yb = p.d - p.wall - T.folga;
    const Lp = (yb - yf) / ca;                                           // comprimento da chapa na inclinação
    const yE = p.d - p.wall - T.apoioL;                                  // borda da linha de apoio
    const zApoio = p.floor + (yE - yf) * tg;                             // topo da linha (embaixo da chapa)
    const P = 2 * R + T.folgaPote, n = Math.max(0, Math.floor((Wp - 2) / P));
    const vaoIgual = n ? (Wp - n * 2 * R) / (n + 1) : 0;                // mesmo espaço entre potes e nas laterais
    const centros = []; for (let k = 0; k < n; k++) centros.push(xf + vaoIgual * (k + 1) + 2 * R * (k + 0.5));
    const hc = T.esp + T.canH + Math.sqrt(Math.max(0, R * R - meioVao * meioVao));   // eixo do pote acima da face de baixo da chapa
    // fundo do pote longe da parede da frente
    const s0 = Math.max(T.recuoCan, (p.wall + 1 - yf + (hc + R) * sa) / ca);
    const alturaPote = p.floor + (s0 + lp) * sa + (hc + R) * ca;
    const ledgeOk = zApoio - T.apoioL - 0.3 > p.floor + 0.5 && zApoio + 2 < p.h;
    return Object.assign({}, base, { chapa: true, vaoIgual, a, ca, sa, R, lp, meioVao, xf, Wp, yf, yb, Lp, yE, zApoio, n, centros, hc, s0, alturaPote,
      run: Lp, cabe: n > 0 && ledgeOk && Lp > 20 });
  }
  function meshTemperos(p) {
    const L = layoutTemp(p);
    const acab = p.acab || (p.fechado ? 'fechado' : 'guias');
    if (acab === 'guias') return meshTemperosGuias(p, L);
    if (acab === 'chapa') return meshTemperosChapa(p, L);
    if (acab === 'encaixe') return meshTemperosEncaixe(p, L);
    let m = p.fechado ? meshQuadro(p) : meshAberto(p);
    if (!L.cabe) return p.fechado ? meshAberto(p) : m;
    const us = [], hs = [], x0 = p.wall;
    us.push(x0); hs.push(L.c0);
    for (let k = 0; k < L.n; k++) {
      const uc = x0 + L.rib / 2 + L.pitch * (k + 0.5), N = 24;
      for (let i = 0; i <= N; i++) {
        const t = -1 + 2 * i / N, u = uc + t * L.r;
        us.push(u); hs.push(L.c0 - L.prof * Math.sqrt(Math.max(0, 1 - t * t)));
      }
    }
    us.push(p.w - p.wall); hs.push(L.c0);
    if (p.fechado) {
      // FECHADO: rampa inteira com os berços, do chão até o topo, sem fundo de caixa.
      // No desenho é maciça; imprimir com preenchimento "Lightning" (só sustenta o topo) => pouco material.
      const U = [], H = []; us.forEach((u, i) => { if (!U.length || u > U[U.length - 1] + 1e-6) { U.push(u); H.push(hs[i] + p.floor); } });
      const v0 = p.wall, vk = p.wall + L.run, v1 = p.d - p.wall, tg = Math.tan(L.a);
      const vs = [v0, vk], ss = [0, L.run * tg]; if (v1 - vk > 0.5) { vs.push(v1); ss.push(ss[1]); }
      const sol = solidoTopo(U, H, vs, ss, 0);
      const V = meshVolume(sol), Wi = p.w - 2 * p.wall, Dl = v1 - v0, comp = Dl / Math.cos(L.a);
      const topo = Wi * comp * 1.35, lados = 2 * Dl * (L.c0 + ss[ss.length - 1] / 2) + Wi * (L.c0 + p.floor) + Wi * (L.c0 + ss[ss.length - 1]);
      const ef = topo * 0.8 + lados * 0.84 + Wi * Dl * 0.4 + 0.04 * V;   // topo 4 camadas, 2 paredes, base 2 camadas, lightning ~4%
      m = juntar(m, sol); m.ajusteVol = -(V - Math.min(V, ef)); m.extraSeg = (topo / 100) * 1.2;  // topo curvo: mais movimento
      return m;
    }
    // berços VAZADOS: placas finas (selas) na largura toda, com o recorte do meio-cilindro na altura da rampa.
    // O pote apoia em 3+ selas; quase nada de material e imprime sem suporte (recorte côncavo pra cima).
    const U = [], H = []; us.forEach((u, i) => { if (!U.length || u > U[U.length - 1] + 1e-6) { U.push(u); H.push(hs[i]); } });
    const v0 = p.wall, tS = 3, tg = Math.tan(L.a);
    const nS = Math.max(2, Math.min(5, Math.round(L.run / 35) + 1));
    for (let k = 0; k < nS; k++) {
      const va = v0 + (L.run - tS) * k / (nS - 1), vb = va + tS;
      m = juntar(m, solidoTopo(U, H, [va, vb], [(va - v0) * tg, (vb - v0) * tg], p.floor));
    }
    m.selas = nS;
    return m;
  }

  // perfil dos berços (corte vertical) entre xa e xb: terra em c0, meio-cilindro inclinado (elipse) em cada berço
  function perfilBercos(p, L, xa, xb) {
    const us = [xa], hs = [L.c0];
    for (let k = 0; k < L.n; k++) {
      const uc = p.wall + L.rib / 2 + L.pitch * (k + 0.5), N = 24;
      for (let i = 0; i <= N; i++) { const t = -1 + 2 * i / N; us.push(uc + t * L.r); hs.push(L.c0 - L.prof * Math.sqrt(Math.max(0, 1 - t * t))); }
    }
    us.push(xb); hs.push(L.c0);
    const U = [], H = []; us.forEach((u, i) => { if (u >= xa - 1e-6 && u <= xb + 1e-6 && (!U.length || u > U[U.length - 1] + 1e-6)) { U.push(u); H.push(hs[i]); } });
    return { U, H };
  }
  function girarDeitado(sol) { // em pé -> deitado na mesa (espessura vira Z); rotação, não espelho
    const V = sol.V.map(([x, y, z]) => [x, z, -y]);
    const mn = [0, 1, 2].map(k => Math.min(...V.map(v => v[k])));
    return { V: V.map(v => [v[0] - mn[0], v[1] - mn[1], v[2] - mn[2]]), T: sol.T };
  }
  // CAIXA + SUPORTES DE ENCAIXE (06/12, Matt: "está demorando muito... quero dividir na caixa e aí
  // colocamos o suporte dentro"): a caixa sai aberta e simples, com trilhos nas paredes; os suportes
  // (selas com os meio-cilindros) imprimem DEITADOS, separados — poucas camadas, rápido — e encaixam
  // em pé nos trilhos. Os suportes acompanham o pote (frente até ~80% dele), não a caixa toda.
  function meshTemperosEncaixe(p, L) {
    const caixa0 = meshAberto(p);
    if (!L.cabe) return caixa0;
    const tS = 3, folgaT = 0.2, tr = 1.6, prof = 2.5, tg = Math.tan(L.a);
    const v0 = p.wall, pe = (p.compPote || 110) * Math.cos(L.a);
    // o último suporte fica embaixo da PONTA LEVANTADA do pote (~90% dele), nunca além da caixa
    const span = Math.max(tS + 10, Math.min(pe * 0.9, p.d - 2 * p.wall - 2, L.run + tS));
    const nS = span < 60 ? 2 : span < 140 ? 3 : 4;
    const xa = p.wall + 0.3, xb = p.w - p.wall - 0.3;      // 0,3 mm de folga de cada lado
    const { U, H } = perfilBercos(p, L, xa, xb);
    let caixa = caixa0, prev = null;
    const partes = [];
    for (let k = 0; k < nS; k++) {
      const va = v0 + 6 + (span - 6 - tS) * k / (nS - 1), s = Math.min((va - v0) * tg, Math.max(0, p.h - p.floor - L.c0));
      // suporte em pé, no lugar (pra ver no 3D)
      const emPe = solidoTopo(U, H.map(h => h + s), [va, va + tS], [0, 0], p.floor);
      prev = prev ? juntar(prev, emPe) : emPe;
      // o mesmo suporte deitado (pra imprimir)
      partes.push({ nome: 'Suporte ' + (k + 1), mesh: girarDeitado(solidoTopo(U, H.map(h => h + s), [0, tS], [0, 0], 0)) });
      // trilhos nas duas paredes (dois de cada lado, abraçando o suporte), só até a altura da "terra"
      const zt = p.floor + L.c0 + s;
      [[va - folgaT - tr, va - folgaT], [va + tS + folgaT, va + tS + folgaT + tr]].forEach(([y0, y1]) => {
        caixa = juntar(caixa, caixaSolida(p.wall, p.wall + prof, y0, y1, p.floor, zt));
        caixa = juntar(caixa, caixaSolida(p.w - p.wall - prof, p.w - p.wall, y0, y1, p.floor, zt));
      });
    }
    partes.unshift({ nome: 'Caixa', mesh: caixa });
    const m = juntar(caixa, prev);
    m.partes = partes; m.selas = nS;
    return m;
  }
  function prismaY(y0, y1, tri) { // triângulo (x,z) estendido em y
    const m = prismaX(y0, y1, tri);
    m.V = m.V.map(([y, x, z]) => [x, y, z]);
    if (meshVolume(m) < 0) m.T = m.T.map(t => [t[0], t[2], t[1]]);
    return m;
  }
  function prismaX(x0, x1, tri) { // triângulo (y,z) estendido em x
    const V = [], T = [];
    tri.forEach(([y, z]) => V.push([x0, y, z])); tri.forEach(([y, z]) => V.push([x1, y, z]));
    T.push([0, 1, 2], [3, 5, 4]);
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; T.push([i, j + 3, j], [i, i + 3, j + 3]); }
    const m = { V, T };
    if (meshVolume(m) < 0) m.T = m.T.map(t => [t[0], t[2], t[1]]);
    return m;
  }
  function meshTemperosChapa(p, L) {
    const T = TCH;
    if (!L.cabe) return meshAberto(p);
    // caixa: paredes + chão só em quadro + linha de apoio na parede do fundo
    let caixa = meshQuadro(p);
    // base (07/12, Matt: "começa com a pele, depois vem só os 6 mm e vai subindo"): 1ª camada = pele inteira
    // de 0,2 mm cobrindo todo o chão; o quadro de 6 mm começa EM CIMA dela (não divide a 1ª camada).
    const q = Math.min(T.quadro, (p.w - 2 * p.wall) / 3, (p.d - 2 * p.wall) / 3), x0 = p.wall - 0.3, x1 = p.w - p.wall + 0.3, y0 = p.wall - 0.3, y1 = p.d - p.wall + 0.3;
    const zp = Math.min(T.pele, p.floor);
    caixa = juntar(caixa, caixaSolida(x0, x1, y0, y1, 0, zp));
    if (p.floor > zp + 0.01) {
      caixa = juntar(caixa, caixaSolida(x0, x1, y0, p.wall + q, zp, p.floor));
      caixa = juntar(caixa, caixaSolida(x0, x1, p.d - p.wall - q, y1, zp, p.floor));
      caixa = juntar(caixa, caixaSolida(x0, p.wall + q, p.wall + q, p.d - p.wall - q, zp, p.floor));
      caixa = juntar(caixa, caixaSolida(p.w - p.wall - q, x1, p.wall + q, p.d - p.wall - q, zp, p.floor));
    }
    const yw = p.d - p.wall + 0.3, zt = L.zApoio;
    caixa = juntar(caixa, prismaX(x0, x1, [[yw, zt - T.apoioL - 0.3], [yw, zt], [L.yE, zt]]));   // 45° por baixo: sem suporte
    // chapa deitada (pra imprimir): x = largura, y = comprimento na inclinação
    let chapa = caixaSolida(0, L.Wp, 0, L.Lp, 0, T.esp);
    // triângulo LINEAR do lado de FORA de cada canaleta, no comprimento todo (07/12, Matt: "pequenos
    // triângulos... um triângulo linear"): reforço contínuo; fica abaixo do pote (4 de 6 mm) e não encosta nele.
    const livreFora = L.R - L.meioVao - T.canL + (L.vaoIgual || 0) / 2;
    const tb = Math.max(1.5, Math.min(T.triB, livreFora - 0.5));
    L.centros.forEach(c => {
      const cx = c - L.xf;
      [[cx - L.meioVao - T.canL, cx - L.meioVao, -1], [cx + L.meioVao, cx + L.meioVao + T.canL, 1]].forEach(([a, b, lado]) => {
        chapa = juntar(chapa, caixaSolida(a, b, T.recuoCan, L.Lp - T.recuoCan, T.esp - 0.01, T.esp + T.canH));
        const xr = lado < 0 ? a + 0.2 : b - 0.2, xo = xr + lado * (tb + 0.2), z0 = T.esp - 0.01, z1 = T.esp + T.triH;
        chapa = juntar(chapa, prismaY(T.recuoCan, L.Lp - T.recuoCan, [[xr, z0], [xo, z0], [xr, z1]]));
      });
    });
    // a mesma chapa no lugar (inclinada), pra ver no 3D
    const noLugar = { V: chapa.V.map(([x, y, z]) => [x + L.xf, L.yf + y * L.ca - z * L.sa, p.floor + y * L.sa + z * L.ca]), T: chapa.T };
    const m = juntar(caixa, noLugar);
    m.partes = [{ nome: 'Caixa', mesh: caixa }, { nome: 'Chapa', mesh: chapa }];
    return m;
  }
  function caixaSolida(x0, x1, y0, y1, z0, z1) {
    const V = [[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
    const T = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
    return { V, T };
  }

  function meshVolume(m) { // mm³
    let v = 0;
    for (const [a, b, c] of m.T) {
      const A = m.V[a], B = m.V[b], C = m.V[c];
      v += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
    }
    return v;
  }

  const TIPOS = {
    aberto: { nome: 'Aberto', mesh: meshAberto, ativo: true },
    divisoria: { nome: 'Com divisória', ativo: true },
    cilindros: { nome: 'Cilindros', ativo: true },
    facas: { nome: 'Facas', ativo: true },
    inclinado: { nome: 'Fundo inclinado', ativo: true },
    cha: { nome: 'Sachês de chá', ativo: true },
    temperos: { nome: 'Temperos inclinados', ativo: true },
    vinho: { nome: 'Porta-vinho', ativo: true },
    joias: { nome: 'Porta-joias', ativo: false },
    utensilios: { nome: 'Utensílios', ativo: false },
  };

  // Medidas impressas do bloco: nominal (vão na gaveta) menos a folga.
  function blocoParams(b, cfg) {
    return {
      w: b.w - cfg.folga, d: b.d - cfg.folga, h: b.h || cfg.altura, textura: b.textura || 'liso', direcao: b.direcao || 'largura', tipo: b.tipo || 'aberto', diam: b.diam || 30, cols: b.cols || 0, rows: b.rows || 0, nFacas: b.nFacas, ranhura: b.ranhura, compRanhura: b.compRanhura, hFrente: b.hFrente, hFundo: b.hFundo, fileiras: b.fileiras, angulo: b.angulo, degrau: b.degrau, largSache: b.largSache, colsCha: b.colsCha, divCols: b.divCols, divRows: b.divRows, divAltura: b.divAltura, internos: !!b.internos, diamPote: b.diamPote, anguloT: b.anguloT, compPote: b.compPote, garrafa: b.garrafa, garrafaD: b.garrafaD, garrafaL: b.garrafaL, fechado: !!b.fechado, acab: b.acab,
      wall: cfg.parede, floor: cfg.fundo, radius: cfg.raio,
    };
  }

  // Orçamento de UM bloco. Tempo é estimativa: calibrar com o tempo real do Bambu Studio.
  function orcarBloco(vol_mm3, h, cfg, extraSeg) {
    const gramas = vol_mm3 / 1000 * cfg.densidade;
    const camadas = Math.ceil(h / cfg.camada);
    const seg = cfg.preparo_min * 60 + vol_mm3 / cfg.fluxo + camadas * cfg.troca_camada_s + (extraSeg || 0);
    const horas = seg / 3600;
    const custoMat = gramas / 1000 * cfg.preco_kg;
    const custoMaq = horas * cfg.preco_hora;
    const custo = custoMat + custoMaq;
    return { gramas, horas, custoMat, custoMaq, custo, preco: custo * (1 + cfg.margem / 100) };
  }

  // ---------- 3MF (zip sem compressão) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipStore(files) { // [{name, data:Uint8Array}]
    const enc = new TextEncoder(); const parts = []; const central = []; let off = 0;
    const now = new Date();
    const dDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const dTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    for (const f of files) {
      const nm = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(10, dTime, true); h.setUint16(12, dDate, true); h.setUint32(14, crc, true);
      h.setUint32(18, sz, true); h.setUint32(22, sz, true); h.setUint16(26, nm.length, true);
      parts.push(new Uint8Array(h.buffer), nm, f.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
      c.setUint16(12, dTime, true); c.setUint16(14, dDate, true); c.setUint32(16, crc, true); c.setUint32(20, sz, true); c.setUint32(24, sz, true);
      c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + sz;
    }
    const cdSize = central.reduce((s, p) => s + p.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
    const all = [...parts, ...central, new Uint8Array(e.buffer)];
    const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0)); let o = 0;
    for (const p of all) { out.set(p, o); o += p.length; }
    return out;
  }

  // objetos: [{nome, mesh, x, y}] (x,y = posição na mesa em mm)
  function gerar3MF(objetos) {
    const f = v => (Math.round(v * 1000) / 1000).toString();
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
    let res = '', build = '';
    objetos.forEach((o, k) => {
      const id = k + 1;
      res += `<object id="${id}" type="model" name="${esc(o.nome)}"><mesh><vertices>` +
        o.mesh.V.map(v => `<vertex x="${f(v[0])}" y="${f(v[1])}" z="${f(v[2])}"/>`).join('') +
        '</vertices><triangles>' + o.mesh.T.map(t => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join('') +
        '</triangles></mesh></object>';
      build += `<item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 ${f(o.x)} ${f(o.y)} 0"/>`;
    });
    const model = '<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">' +
      '<metadata name="Application">Legno Organizadores</metadata><resources>' + res + '</resources><build>' + build + '</build></model>';
    const ct = '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>';
    const rels = '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
    const enc = new TextEncoder();
    return zipStore([
      { name: '[Content_Types].xml', data: enc.encode(ct) },
      { name: '_rels/.rels', data: enc.encode(rels) },
      { name: '3D/3dmodel.model', data: enc.encode(model) },
    ]);
  }

  // Preenche o espaço livre da gaveta com blocos de no máx. `max` mm (grade de `passo` mm).
  function autoPreencher(gW, gD, blocos, max, passo, minimo) {
    const cw = Math.floor(gW / passo), cd = Math.floor(gD / passo);
    const occ = new Uint8Array(cw * cd);
    const marca = (b) => {
      for (let y = Math.floor(b.y / passo); y < Math.ceil((b.y + b.d) / passo) && y < cd; y++)
        for (let x = Math.floor(b.x / passo); x < Math.ceil((b.x + b.w) / passo) && x < cw; x++) occ[y * cw + x] = 1;
    };
    blocos.forEach(marca);
    const novos = []; const mc = Math.floor(max / passo), minc = Math.ceil(minimo / passo);
    for (let y = 0; y < cd; y++) for (let x = 0; x < cw; x++) {
      if (occ[y * cw + x]) continue;
      let w = 0; while (x + w < cw && w < mc && !occ[y * cw + x + w]) w++;
      let d = 0; while (y + d < cd && d < mc) { let ok = true; for (let k = 0; k < w; k++) if (occ[(y + d) * cw + x + k]) { ok = false; break; } if (!ok) break; d++; }
      if (w < minc || d < minc) { occ[y * cw + x] = 1; continue; }
      const b = { tipo: 'aberto', x: x * passo, y: y * passo, w: w * passo, d: d * passo };
      // usa a sobra de medida (não múltipla do passo) na última coluna/linha
      if (x + w === cw) b.w = gW - b.x; if (y + d === cd) b.d = gD - b.y;
      b.w = Math.min(b.w, max); b.d = Math.min(b.d, max);
      novos.push(b); marca(b);
    }
    return novos;
  }

  // FILAMENTO PADRÃO "branco marble" (06/12): cinza claro com pontinhos PRETOS e BRANCOS (Matt: "um pouco
  // mais escuro, mais cinza, bem pouco, com pontos pretos e brancos"). Textura desenhada (canvas), igual na tela
  // dos organizadores e no 3D do projeto.
  const FILAMENTO = { nome: 'Branco marble', base: '#d3d2cd', aresta: 0x8b8a85 };
  let _marble = null;
  function texturaMarble(TH) {
    TH = TH || root.THREE; if (!TH || typeof document === 'undefined') return null;
    if (_marble) return _marble;
    const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const x = cv.getContext('2d');
    x.fillStyle = FILAMENTO.base; x.fillRect(0, 0, N, N);
    let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);   // sempre o mesmo desenho
    for (let i = 0; i < 2600; i++) {                                   // granulado fino
      const v = 190 + Math.floor(rnd() * 50); x.fillStyle = `rgba(${v},${v},${v - 3},0.35)`;
      x.fillRect(rnd() * N, rnd() * N, 1.2, 1.2);
    }
    for (let i = 0; i < 300; i++) {                                    // pontos pretos e brancos
      const preto = rnd() < 0.5, r = 0.5 + rnd() * 1.3;
      x.fillStyle = preto ? `rgba(25,25,25,${0.7 + rnd() * 0.3})` : 'rgba(255,255,255,0.95)';
      x.beginPath(); x.arc(rnd() * N, rnd() * N, r, 0, Math.PI * 2); x.fill();
    }
    _marble = new TH.CanvasTexture(cv);
    _marble.wrapS = _marble.wrapT = TH.RepeatWrapping;
    _marble.repeat.set(1, 1);
    return _marble;
  }
  function materialFilamento(TH, selecionado) {
    TH = TH || root.THREE;
    const tx = texturaMarble(TH);
    return new TH.MeshLambertMaterial(tx ? { map: tx, color: selecionado ? 0xb9cff7 : 0xffffff, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 } : { color: selecionado ? 0x9fbcf0 : 0xd3d2cd });
  }
  // linhas cinzas nas quinas (só onde a face dobra mais de 25°), pra enxergar melhor as divisões
  function arestas(TH, geo) {
    TH = TH || root.THREE;
    // no fundo (até 4 mm) não desenha: o ripado viraria um borrão de linhas
    const e = new TH.EdgesGeometry(geo, 25), a = e.attributes.position.array, k = [];
    for (let i = 0; i < a.length; i += 6) if (a[i + 2] > 4 || a[i + 5] > 4) k.push(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]);
    e.dispose();
    const g2 = new TH.BufferGeometry(); g2.setAttribute('position', new TH.Float32BufferAttribute(k, 3));
    const l = new TH.LineSegments(g2, new TH.LineBasicMaterial({ color: FILAMENTO.aresta }));
    l.raycast = function () {};   // linha não pega clique
    return l;
  }
  // POTES DE TEMPERO deitados no berço (Matt: "mostra os próprios temperos"): vidro + tempero colorido + tampa preta.
  // Devolve um grupo em mm, na origem do bloco (mesmo sistema do meshOrganizador). curto = pote não cabe -> vermelho.
  const CORES_TEMPERO = [0xb5361f, 0x5e7d2a, 0xd9a21b, 0x7a4a24, 0xc46a1c, 0x3f5d21];
  function potesTemperos(TH, p, curto) {
    TH = TH || root.THREE;
    const gr = new TH.Group(), L = layoutTemp(p);
    if (!L.cabe) return gr;
    const rj = L.r - 1, lp = p.compPote || 110, ca = Math.cos(L.a), sa = Math.sin(L.a);
    const tampa = Math.min(18, lp * 0.16), corpo = lp - tampa;
    const vidro = new TH.MeshLambertMaterial({ color: curto ? 0xe0303a : 0xdfe9ec, transparent: true, opacity: curto ? 0.7 : 0.35, depthWrite: false });
    const matTampa = new TH.MeshLambertMaterial({ color: curto ? 0x8a1010 : 0x1d1d1d });
    if (L.chapa) { // caixa + chapa: pote deitado nas 2 canaletas
      const ry = L.R - 0.5, tp = Math.min(18, L.lp * 0.16), cp = L.lp - tp;
      L.centros.forEach((uc, k) => {
        const pote = new TH.Group();
        const v = new TH.Mesh(new TH.CylinderGeometry(ry, ry, cp, 32), vidro); v.position.y = cp / 2; v.renderOrder = 5;
        const hT = cp * 0.78, t = new TH.Mesh(new TH.CylinderGeometry(ry - 1.2, ry - 1.2, hT, 28), new TH.MeshLambertMaterial({ color: curto ? 0xe0303a : CORES_TEMPERO[k % CORES_TEMPERO.length] }));
        t.position.y = 1 + hT / 2;
        const c = new TH.Mesh(new TH.CylinderGeometry(ry + 0.6, ry + 0.6, tp, 32), matTampa); c.position.y = cp + tp / 2;
        pote.add(t, v, c);
        pote.rotation.x = L.a;
        pote.position.set(uc, L.yf + L.s0 * L.ca - L.hc * L.sa, (L.lineZ0 ?? p.floor) + L.s0 * L.sa + L.hc * L.ca);
        gr.add(pote);
      });
      return gr;
    }
    for (let k = 0; k < L.n; k++) {
      const uc = p.wall + L.rib / 2 + L.pitch * (k + 0.5);
      // fundo do pote encostado na parede da frente; deitado no fundo do berço, inclinado a(°)
      const y0 = p.wall + rj * sa, z0 = p.floor + L.c0 - L.prof + rj / ca;
      const pote = new TH.Group();
      const v = new TH.Mesh(new TH.CylinderGeometry(rj, rj, corpo, 32), vidro); v.position.y = corpo / 2; v.renderOrder = 5;
      const hT = corpo * 0.78;                                       // tempero até ~3/4 do pote
      const t = new TH.Mesh(new TH.CylinderGeometry(rj - 1.2, rj - 1.2, hT, 28), new TH.MeshLambertMaterial({ color: curto ? 0xe0303a : CORES_TEMPERO[k % CORES_TEMPERO.length] }));
      t.position.y = 1 + hT / 2;
      const c = new TH.Mesh(new TH.CylinderGeometry(rj + 0.6, rj + 0.6, tampa, 32), matTampa); c.position.y = corpo + tampa / 2;
      pote.add(t, v, c);
      pote.rotation.x = L.a;            // eixo Y do pote deita no sentido frente->fundo, subindo a(°)
      pote.position.set(uc, y0, z0);    // base do pote (o grupo começa no fundo do pote)
      gr.add(pote);
    }
    return gr;
  }
  // UVs por projeção (mm / 60): os pontinhos ficam do mesmo tamanho em qualquer bloco
  function geometriaComUV(TH, mesh) {
    const pos = [], uv = [];
    for (const t of mesh.T) {
      const A = mesh.V[t[0]], B = mesh.V[t[1]], Cc = mesh.V[t[2]];
      const n = [(B[1] - A[1]) * (Cc[2] - A[2]) - (B[2] - A[2]) * (Cc[1] - A[1]), (B[2] - A[2]) * (Cc[0] - A[0]) - (B[0] - A[0]) * (Cc[2] - A[2]), (B[0] - A[0]) * (Cc[1] - A[1]) - (B[1] - A[1]) * (Cc[0] - A[0])].map(Math.abs);
      const eixo = n[2] >= n[0] && n[2] >= n[1] ? [0, 1] : n[0] >= n[1] ? [1, 2] : [0, 2];
      for (const P of [A, B, Cc]) { pos.push(P[0], P[1], P[2]); uv.push(P[eixo[0]] / 60, P[eixo[1]] / 60); }
    }
    const g = new TH.BufferGeometry();
    g.setAttribute('position', new TH.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new TH.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }

  const api = { meshAberto, FILAMENTO, texturaMarble, materialFilamento, arestas, potesTemperos, geometriaComUV, meshOrganizador, TEXTURAS, layoutCil, CIL, layoutFacas, layoutIncl, layoutCha, medidaChapa, CHAPA, layoutDiv, layoutTemp, meshVolume, gerar3MF, comOrelhas, PECA_MAX, GARRAFAS, TVI, UNIAO, layoutVinho, garrafasVinho, orcarBloco, blocoParams, autoPreencher, TIPOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.OrgCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
