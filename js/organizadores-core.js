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
  function meshOrganizador(p) {   // + tapete de TPU como peça separada (13/12)
    const m = meshOrganizador0(p);
    if (!p.tapete) return m;
    const tp = meshTapete(p); if (!tp) return m;
    m.partes = (m.partes || [{ nome: 'Caixa', mesh: { V: m.V, T: m.T } }]).concat([{ nome: (tp.n > 1 ? tp.n + ' tapetes TPU ' : 'Tapete TPU ') + (TAP.cores[p.corTapete] || TAP.cores.preto).nome.toLowerCase(), mesh: tp.print, semOrelhas: true, tpu: true, cor: p.corTapete || 'preto' }]);
    m.corTapete = (TAP.cores[p.corTapete] || TAP.cores.preto).hex;
    m.tapete = tp.montado;
    return m;
  }
  function meshOrganizador0(p) {
    if (p.tipo === 'cilindros') return meshCilindros(p);
    if (p.tipo === 'facas') return meshFacas(p);
    if (p.tipo === 'inclinado') return meshInclinado(p);
    if (p.tipo === 'cha') return meshCha(p);
    if (p.tipo === 'divisoria') return meshDivisoria(p);
    if (p.tipo === 'temperos') return meshTemperos(p);
    if (p.tipo === 'vinho') return meshVinho(p);
    if (MODELOS[p.tipo]) return meshCloset(p);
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
    const n = Math.max(1, Math.round(p.nFacas || 6)), slot = Math.max(1.5, p.ranhura || 3.5)   // 13/12: padrão 3,5 mm de fenda (Matt);
    const ripa = (Wi - n * slot) / (n + 1);
    const comp = Math.min(Math.max(20, p.compRanhura || Math.min(Di, 160)), Di);
    const hb = Math.min(p.h, Math.max(p.floor + 3, p.hFundo || p.h - 5));
    const hf = Math.min(hb, Math.max(p.floor + 2, p.hFrente || 15));
    // 13/12 (Matt: "reduzir o tempo subindo paredes no lugar do bloco todo pra dividir as facas"): cada ripa
    // maciça virou 2 PAREDES finas (espessura da parede da caixa) nas bordas da ranhura; a do canto encosta na
    // parede da caixa e fica só com 1. Ripa estreita demais (< 2 paredes + 1 mm) continua maciça.
    const e = p.wall, paredes = [];
    for (let i = 0; i <= n; i++) {
      const xa = p.wall + i * (ripa + slot), xb = xa + ripa;
      if (ripa < 2 * e + 1) { paredes.push([xa, xb]); continue; }
      if (i > 0) paredes.push([xa, xa + e]);
      if (i < n) paredes.push([xb - e, xb]);
      if (i === 0 && n === 0) paredes.push([xa, xb]);
    }
    // PENTE (13/12, Matt: "no lugar das paredes de trás pra frente, uma parede de um lado pro outro, com várias
    // fendas uma do lado da outra; a pessoa escolhe em qual vão põe a faca e cabe mais. 1 ou 2 paredes"):
    // paredes ATRAVESSADAS (na largura), dentes de 4 mm e fendas de `slot` mm, base cheia de 3 mm embaixo.
    const pente = p.modeloFacas !== 'paredes' ? (() => {   // 13/12: PENTE é o padrão (Matt: "combinamos que ficam os pentes"); 'paredes' = paredes por faca
      const dente = 4, ep = 5, k = Math.max(1, Math.min(3, Math.round(p.nPentes || 2)));
      const nf = Math.max(1, Math.floor((Wi - dente) / (slot + dente))), sobra = (Wi - (nf * (slot + dente) + dente)) / 2;
      const fr = k === 1 ? [0.4] : k === 2 ? [0.12, 0.88] : [0.12, 0.5, 0.88];
      return { k, dente, ep, nf, x0: p.wall + sobra, xi0: p.wall, xi1: p.wall + Wi, fr, recuoTras: 20, base: 5, abaBase: 0 };   // 13/12: base na largura dos dentes, só mais alta (5 mm)   // 13/12: pente de trás 2 cm mais pra frente (Matt)
    })() : null;
    return { n: pente ? pente.nf : n, slot, ripa, comp, hb, hf, Wi, Di, paredes, pente, maxN: Math.max(1, Math.floor((Wi - 3) / (slot + 3))) };
  }
  function penteYs(L, y0) { // [ya, yb] de cada pente (mesma conta do meshPente)
    const P = L.pente;
    return P.fr.map((f, j) => { const ya = Math.min(y0 + L.comp - P.ep, Math.max(y0, y0 + L.comp * f - P.ep / 2 - (j > 0 && j === P.fr.length - 1 ? P.recuoTras : 0))); return [ya, ya + P.ep]; });
  }
  function meshPente(L, y0, F, hMin) { // paredes atravessadas com fendas; y0 = início da rampa (frente); hMin = altura mínima (13/12)
    const P = L.pente; let m = null; const add = q => { m = m ? juntar(m, q) : q; };
    penteYs(L, y0).forEach(([ya, yb]) => {
      const h = Math.max(hMin || 0, L.hf + (L.hb - L.hf) * ((ya + yb) / 2 - y0) / L.comp);   // segue a rampa, mas nunca abaixo de hMin (13/12, Matt: "sobe mais esse primeiro pente")
      // 13/12 (Matt: "grudar nas paredes laterais e aumentar a base desse pente"): pente de parede a parede
      // e base mais larga (5 mm de altura, 3,5 mm a mais de cada lado na profundidade)
      add(caixaSolida(P.xi0 - 0.01, P.xi1 + 0.01, Math.max(y0 - 0.01, ya - P.abaBase), yb + P.abaBase, F - 0.01, Math.min(h, F + P.base)));
      for (let i = 0; i <= P.nf; i++) {
        const xa = P.x0 + i * (L.slot + P.dente);
        add(caixaSolida(i === 0 ? P.xi0 - 0.01 : xa, i === P.nf ? P.xi1 + 0.01 : xa + P.dente, ya, yb, F - 0.01, h));   // dentes das pontas encostam nas laterais
      }
    });
    return m;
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
  const UNIAO = { folga: 0.2, esp: 1.6, perna: 10, comp: 25, margem: 3, subir: 18, aba: 10, trasExtra: 0 };   // 13/12: diagonal desfeita (Matt: "não é solução sustentável") — trás fica em PECA_MAX   // 13/12: emenda +18 mm e abas de 10 mm no alto das laterais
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
  // CANTOS ARREDONDADOS (13/12, Matt: "raio pequeno nos cantos das caixas pra dar mais firmeza"): as 2
  // caixas do faqueiro têm os 2 cantos de fora com raio (p.radius); os cantos da emenda ficam retos pra
  // as caixas encostarem sem fresta. Parede em U = faixa (caminho de fora + de dentro) extrudada.
  function caminhoU(w, y0, y1, t, r, seg) { // aberto em y0, fechado em y1; devolve {O, I}
    r = Math.max(r, t + 0.5); const ri = r - t, O = [], I = [];
    O.push([0, y0]); I.push([t, y0]);
    for (let i = 0; i <= seg; i++) { const a = Math.PI - (Math.PI / 2) * i / seg; O.push([r + r * Math.cos(a), y1 - r + r * Math.sin(a)]); I.push([r + ri * Math.cos(a), y1 - r + ri * Math.sin(a)]); }
    for (let i = 0; i <= seg; i++) { const a = Math.PI / 2 - (Math.PI / 2) * i / seg; O.push([w - r + r * Math.cos(a), y1 - r + r * Math.sin(a)]); I.push([w - r + ri * Math.cos(a), y1 - r + ri * Math.sin(a)]); }
    O.push([w, y0]); I.push([w - t, y0]);
    return { O, I };
  }
  function faixaZ(O, I, z0, z1) { // parede de espessura variável ao longo de um caminho aberto, malha fechada
    const V = [], T = [], n = O.length, ad = (x, y, z) => (V.push([x, y, z]), V.length - 1);
    const o0 = O.map(([x, y]) => ad(x, y, z0)), o1 = O.map(([x, y]) => ad(x, y, z1)), i0 = I.map(([x, y]) => ad(x, y, z0)), i1 = I.map(([x, y]) => ad(x, y, z1));
    for (let i = 0; i < n - 1; i++) {
      const j = i + 1;
      T.push([o1[i], o1[j], i1[j]], [o1[i], i1[j], i1[i]]);           // topo
      T.push([o0[i], i0[j], o0[j]], [o0[i], i0[i], i0[j]]);           // base
      T.push([o0[i], o0[j], o1[j]], [o0[i], o1[j], o1[i]]);           // lado de fora
      T.push([i0[j], i0[i], i1[i]], [i0[j], i1[i], i1[j]]);           // lado de dentro
    }
    T.push([i0[0], o0[0], o1[0]], [i0[0], o1[0], i1[0]]);
    const e = n - 1; T.push([o0[e], i0[e], i1[e]], [o0[e], i1[e], o1[e]]);
    const m = { V, T }; if (meshVolume(m) < 0) m.T = m.T.map(t => [t[0], t[2], t[1]]); return m;
  }
  function placaZ(pts, z0, z1) { // polígono convexo extrudado em z
    const V = [], T = [], k = pts.length;
    pts.forEach(([x, y]) => V.push([x, y, z0])); pts.forEach(([x, y]) => V.push([x, y, z1]));
    for (let i = 1; i < k - 1; i++) T.push([0, i + 1, i], [k, k + i, k + i + 1]);
    for (let i = 0; i < k; i++) { const j = (i + 1) % k; T.push([i, j, k + j], [i, k + j, k + i]); }
    const m = { V, T }; if (meshVolume(m) < 0) m.T = m.T.map(t => [t[0], t[2], t[1]]); return m;
  }
  function caixaU(w, ya, yb, t, r, F, H, fechadoEm) { // caixa com fundo + parede em U, cantos de fora com raio
    const comp = yb - ya, c = caminhoU(w, 0, comp, t, r, 8);
    const map = fechadoEm === 'tras' ? ([x, y]) => [x, ya + y] : ([x, y]) => [x, yb - y];
    const O = c.O.map(map), I = c.I.map(map);
    return juntar(placaZ(O, 0, F), faixaZ(O, I, 0, H));
  }
  function meshFacasUniao(p, L) {
    const w = p.w, d = p.d, t = p.wall, F = p.floor, H = p.h, U = UNIAO;
    // 13/12 (Matt: "aumenta a de trás em 20 mm, tenho uma faca muito grande"): caixa estreita deixa a de trás
    // ir até PECA_MAX + 20 — imprime na DIAGONAL da mesa (w + comprimento <= 350 cabe em 256 × 256 girada 45°)
    const maxA = PECA_MAX + (w + PECA_MAX + U.trasExtra <= 350 ? U.trasExtra : 0);
    const dA = Math.min(maxA, d - 40), ys = d - dA;                               // ys = emenda (medida da frente)
    const hx = Math.min(H - 2, Math.max(F + U.perna + 2, L.hf) + U.subir);         // altura das paredes baixas (13/12, Matt: "subir uns 18 mm pra faca ter bom apoio")
    // TRÁS (lâminas): fundo, laterais, parede do fundo, parede da frente baixa
    const r = Math.max(p.radius || 4, t + 1);
    let A = caixaU(w, ys, d, t, r, F, H, 'tras');
    A = juntar(A, caixaSolida(t - 0.01, w - t + 0.01, ys, ys + t, 0, hx));
    const comp = Math.max(20, Math.min(L.comp, dA - 2 * t - U.folga - U.esp - 2));
    const y1 = d - t, y0 = y1 - comp, pts = [[0, L.hf - F], [comp, L.hb - F]];
    if (L.pente) A = juntar(A, meshPente({ ...L, comp }, y0, F, hx));   // 1º pente na altura da emenda
    else if (L.ripa >= 1) L.paredes.forEach(([xa, xb]) => { A = juntar(A, prisma(pts, xa, xb, F - 0.01, (u, v, z) => [v, y0 + u, z])); });
    // FRENTE (cabos): fundo, laterais, parede da frente, parede de trás baixa
    let B = caixaU(w, 0, ys, t, r, F, H, 'frente');
    B = juntar(B, caixaSolida(t - 0.01, w - t + 0.01, ys - t, ys, 0, hx));
    // ABAS DE CONEXÃO (13/12, Matt: "uma aba de conexão pequena, 10 mm, nas laterais das duas caixas, na parte de
    // cima"): no alto de cada lateral da FRENTE sai uma aba que entra 10 mm por DENTRO da lateral da de trás.
    // Embaixo dela, um reforço em 45° (dentro da frente) e o balanço com a base inclinada: imprime sem suporte.
    {
      const a = U.aba, f = U.folga, zt = Math.max(hx + U.esp + 1.5, H - a);
      [[t - 0.01, 2 * t + f, t + f, 2 * t + f], [w - 2 * t - f, w - t + 0.01, w - 2 * t - f, w - t - f]].forEach(([p0, p1, q0, q1]) => {
        B = juntar(B, prismaXq(p0, p1, [[ys - (H - zt), H], [ys, H], [ys, zt]]));                       // reforço 45° preso na lateral da frente
        B = juntar(B, prismaXq(q0, q1, [[ys - 0.01, zt], [ys + a, zt + Math.min(7, (H - zt) * 0.7)], [ys + a, H], [ys - 0.01, H]]));   // aba que entra na de trás
      });
    }
    // grampo em C: padrão INTEIRO na largura, de lateral a lateral (13/12, Matt: "um conector inteiro na
    // largura pra dar melhor acabamento"); p.grampo === 'pontas' volta aos 2 grampos curtos perto das laterais
    let grampos;
    if (p.grampo === 'pontas') {
      const li = w - 2 * t - 2 * U.margem, xs = li >= 2 * U.comp + 20 ? [t + U.margem, w - t - U.margem - U.comp] : [(w - U.comp) / 2];
      grampos = xs.map(x => grampoC(x, x + U.comp, ys, t, hx));
    } else grampos = [grampoC(t + U.folga, w - t - U.folga, ys, t, hx)];
    let m = juntar(A, B); grampos.forEach(g => { m = juntar(m, g); });
    let gm = null; grampos.forEach((g, k) => { const q = deCostas(g); const qq = { V: q.V.map(([x, y, z]) => [x, y + k * 14, z]), T: q.T }; gm = gm ? juntar(gm, qq) : qq; });
    m.partes = [{ nome: 'Trás (lâminas)', mesh: A }, { nome: 'Frente (cabos)', mesh: B }, { nome: (grampos.length > 1 ? grampos.length + ' grampos C' : 'Grampo C'), mesh: gm }];   // 13/12: grampo empenou sem base -> leva orelhas
    m.dividida = { ys, dA, dB: ys, comp, hx, grampos: grampos.length };
    return m;
  }
  function meshFacas(p) {
    const L = layoutFacas(p);
    if (p.d > PECA_MAX) return meshFacasUniao(p, L);
    let m = meshAberto(p);
    if (!L.pente && L.ripa < 1) return m;
    const y1 = p.d - p.wall, y0 = y1 - L.comp;            // ripas encostadas na parede do fundo
    const pts = [[0, L.hf - p.floor], [L.comp, L.hb - p.floor]];
    if (L.pente) { m = juntar(m, meshPente(L, y0, p.floor, Math.min(p.h - 2, L.hf + UNIAO.subir))); return m; }
    L.paredes.forEach(([xa, xb]) => { m = juntar(m, prisma(pts, xa, xb, p.floor - 0.01, (u, v, z) => [v, y0 + u, z])); });   // paredes finas (13/12)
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
    const az = T.vao + D / 2;                                            // eixo da garrafa no FUNDO dela (atrás)
    // 14/12 (Matt: "a garrafa levemente inclinada, gargalo pra cima"): eixo sobe pra frente; padrão 8°
    // 14/12: inclinação DESLIGADA (Matt: "não funcionou bem", "deixa normal, como padrão") — garrafa nivelada
    const incl = 0, tg = 0, kz = 1;
    const n = Math.max(0, Math.floor((p.w - 2 * T.margem + T.entre) / (D + T.entre)));
    const vaoIgual = n ? (p.w - n * D) / (n + 1) : 0;
    const centros = []; for (let k = 0; k < n; k++) centros.push(vaoIgual * (k + 1) + D * (k + 0.5));
    const yBase = p.d - T.recuo;                                         // fundo da garrafa (atrás), gargalo pra frente
    const yCorpo = yBase - Lg * T.posCorpo, yGarg = yBase - Lg * T.posGarg;
    const azC = az + tg * (yBase - yCorpo), azG = az + tg * (yBase - yGarg);   // eixo na altura de cada trave
    const topoC = azC - R * kz * T.abraco, topoG = azG - rn * kz * T.abracoG;
    // cortes da trave em pedaços <= PECA_MAX, sempre no meio entre duas garrafas
    const cortes = [0]; const meios = centros.slice(1).map((c, k) => (c + centros[k]) / 2);
    let ini = 0; while (p.w - ini > PECA_MAX) { const cand = meios.filter(m => m > ini + 10 && m - ini <= PECA_MAX); const c = cand.length ? cand[cand.length - 1] : ini + PECA_MAX; cortes.push(c); ini = c; }
    cortes.push(p.w);
    const L = { g, D, Lg, R, rn, az, azC, azG, incl, kz, n, centros, yBase, yCorpo, yGarg, topoC, topoG, cortes, cabe: n > 0 && yBase - Lg >= -1 };
    // furos das cavilhas, por trave e por pedaço (x medido da lateral esquerda do bloco)
    L.traves = [['corpo', yCorpo, R, topoC, azC], ['gargalo', yGarg, rn, topoG, azG]].map(([nome, yc, r, topo, azT]) => {
      const pedacos = [];
      for (let k = 0; k < cortes.length - 1; k++) {
        const xa = cortes[k] + (k ? 0.2 : 0), xb = cortes[k + 1] - (k < cortes.length - 2 ? 0.2 : 0);
        const pf = perfilTrave(L, r, topo, xa, xb, azT);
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
  function perfilTrave(L, r, topo, xa, xb, azT) { // alturas do topo da trave ao longo de x (meia-lua em cada garrafa)
    const AZ = azT ?? L.az, kz = L.kz || 1;   // garrafa inclinada: corte vertical do cilindro = elipse (alto = r / cos)
    const us = [xa], hs = [topo];
    L.centros.forEach(c => {
      const hw = r * Math.sqrt(Math.max(0, 1 - ((AZ - topo) / (r * kz)) ** 2)), N = 24;
      for (let i = 0; i <= N; i++) { const u = c - hw + 2 * hw * i / N; const dz = r * kz * Math.sqrt(Math.max(0, 1 - ((u - c) / r) ** 2)); us.push(u); hs.push(Math.max(1.2, Math.min(topo, AZ - dz))); }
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
      g.rotation.z = Math.PI;                                              // fundo atrás, gargalo pra frente
      const gi = new TH.Group(); gi.add(g); gi.rotation.x = -(L.incl || 0); gi.position.set(cx, L.yBase, L.az);   // gargalo sobe (14/12)
      gr.add(gi);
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
  const TGU = { wall: 1.6, floor: 2, raio: 5, guiaE: 2.4, folgaGuia: 2, h0: 6, sag: 5, folgaPote: 2, orelhaR: 15, orelhaH: 0.4, orelhaFora: 2, orelhaPasso: 80, mesa: 252 };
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
    // 13/12 (Matt: "aumenta a base redonda, todas as peças ficam tortas"): Ø30 × 0,4 (2 camadas), centro
    // 13 mm pra dentro (passa só 2 mm da peça: 250 + orelhas cabe na mesa de 256) e, em lado comprido,
    // orelhas também no meio do lado, a cada ~80 mm — segura a peça inteira, não só os cantos.
    let m = mesh;
    // 13/12 (Matt: "deixa o círculo passando pra fora dos cantos"): o centro da orelha vai PRO CANTO (metade
    // do disco pra fora). Peça grande não deixa: aí a orelha só sai até onde a mesa de 256 aguenta (mín. 2 mm).
    const R = TGU.orelhaR, pts = [];
    const sai = w => Math.max(TGU.orelhaFora, Math.min(R, (TGU.mesa - w) / 2));
    const kx = R - sai(x1 - x0), ky = R - sai(y1 - y0);
    // só nos 4 cantos (13/12, Matt: "aqui nos meios não precisa")
    pts.push([x0 + kx, y0 + ky], [x1 - kx, y0 + ky], [x1 - kx, y1 - ky], [x0 + kx, y1 - ky]);
    pts.forEach(([x, y]) => { m = juntar(m, discoZ(x, y, R, z0, z0 + TGU.orelhaH)); });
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

  // ================= CLOSET (13/12, Matt: "divisores pra joias, óculos, relógios, colares... opções pra
  // cada um, mais baixinhos 30 mm... com edição das quantidades e as decorações pra ver como fica.
  // relógio com uma peça central pra sair e colocar como se fosse pulso"). 4 tipos, cada um com `modelo`.
  const CLO = { fenda: 3, rolo: 14, nicho: 45, oculosW: 150, oculosD: 60, slotO: 45, almY: 60, almZ: 34, relW: 62, relD: 80, slotR: 34, raia: 28, pinoD: 5, altura: 30 };
  const MODELOS = {
    joias: [['nichos', 'Nichos (brincos)'], ['aneis', 'Fendas p/ anéis'], ['misto', 'Anéis + nichos']],
    oculos: [['baias', 'Baias (deitado)'], ['empe', 'Em pé (nariz)'], ['berco', 'Berço de lado']],
    relogios: [['almofadas', 'Nichos + almofada'], ['rolos', 'Rolos compridos'], ['empe', 'Em pé']],
    colares: [['pinos', 'Raias + pino'], ['raias', 'Raias'], ['barra', 'Barra de pinos']],
  };
  const pos = m => (meshVolume(m) < 0 ? { V: m.V, T: m.T.map(t => [t[0], t[2], t[1]]) } : m);
  function grade(x0, x1, y0, y1, nc, nr, t, z0, z1) {
    let m = null; const add = q => { m = m ? juntar(m, q) : q; };
    for (let i = 1; i < nc; i++) { const x = x0 + (x1 - x0) * i / nc; add(caixaSolida(x - t / 2, x + t / 2, y0 - 0.01, y1 + 0.01, z0, z1)); }
    for (let j = 1; j < nr; j++) { const y = y0 + (y1 - y0) * j / nr; add(caixaSolida(x0 - 0.01, x1 + 0.01, y - t / 2, y + t / 2, z0, z1)); }
    return m;
  }
  function perfilArco(w, h, conc, N) { // [u, altura]: topo redondo (conc=false) ou berço côncavo (conc=true)
    N = N || 16; const r = w / 2, pts = [];
    for (let i = 0; i <= N; i++) { const u = w * i / N, k = Math.sqrt(Math.max(0, 1 - ((u - r) / r) ** 2)); pts.push([u, conc ? Math.max(0.4, h * (1 - k)) : Math.max(0.4, h - r + r * k)]); }
    return pts;
  }
  // 13/12 (Matt: "parede mais grossa tipo 3 mm e oca, sem nada dentro, só um cilindro"): a almofada é um TUBO
  // elíptico de parede 3 mm, aberto nas pontas (sem preenchimento) — imprime em pé, rápido e leve.
  const ALM = { parede: 1.26 };   // 13/12: 3 linhas de 0,42 (Matt: "só com 3 linhas, assim ficou mais demorado")
  function almofada(x0, x1, cy, ry, rz, zb) { // tubo elíptico (eixo x), base plana de 3 mm
    const N = 48, zc = zb + rz - 3, e = ALM.parede, O = [], I = [];
    for (let i = 0; i < N; i++) {
      const a = 2 * Math.PI * i / N, c = Math.cos(a), sn = Math.sin(a);
      O.push([cy + ry * c, Math.max(zb, zc + rz * sn)]);
      I.push([cy + (ry - e) * c, Math.max(zb + e, zc + (rz - e) * sn)]);
    }
    const V = [], T = [], ad = (x, [y, z]) => (V.push([x, y, z]), V.length - 1);
    const o0 = O.map(q => ad(x0, q)), o1 = O.map(q => ad(x1, q)), i0 = I.map(q => ad(x0, q)), i1 = I.map(q => ad(x1, q));
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      T.push([o0[i], o0[j], o1[j]], [o0[i], o1[j], o1[i]]);      // lado de fora
      T.push([i0[i], i1[j], i0[j]], [i0[i], i1[i], i1[j]]);      // lado de dentro
      T.push([o0[i], i0[j], o0[j]], [o0[i], i0[i], i0[j]]);      // anel da ponta x0
      T.push([o1[i], o1[j], i1[j]], [o1[i], i1[j], i1[i]]);      // anel da ponta x1
    }
    const m = { V, T }; if (meshVolume(m) < 0) m.T = m.T.map(t => [t[0], t[2], t[1]]);
    return { mesh: m, zc, ry, rz, topo: zc + rz };
  }
  function layoutCloset(p) {
    const t = p.wall, F = p.floor, H = p.h, x0 = t, x1 = p.w - t, y0 = t, y1 = p.d - t, Wi = x1 - x0, Di = y1 - y0, C2 = CLO;
    const L = { tipo: p.tipo, modelo: p.modelo || MODELOS[p.tipo][0][0], t, F, H, x0, x1, y0, y1, Wi, Di };
    const int = (v, d) => Math.max(1, Math.round(v || d));
    const aneis = (xa, xb) => { let n = int(p.nAneis, Math.floor((Di - C2.fenda) / (C2.rolo + C2.fenda))); while (n > 1 && (Di - (n + 1) * C2.fenda) / n < 6) n--; const rw = (Di - (n + 1) * C2.fenda) / n; return { xa, xb, n, rw, ztop: H - 2, ys: Array.from({ length: n }, (_, i) => y0 + C2.fenda + i * (rw + C2.fenda)) }; };
    const nichos = (xa, xb) => ({ xa, xb, nc: int(p.jCols, (xb - xa) / C2.nicho), nr: int(p.jRows, Di / C2.nicho) });
    if (p.tipo === 'joias') {
      if (L.modelo === 'nichos') L.nichos = nichos(x0, x1);
      else if (L.modelo === 'aneis') L.aneis = aneis(x0, x1);
      else { const xs = x0 + Wi * Math.min(0.8, Math.max(0.2, (p.parteAneis || 50) / 100)); L.xs = xs; L.aneis = aneis(x0, xs - t / 2); L.nichos = nichos(xs + t / 2, x1); }
      L.qtd = (L.aneis ? `${L.aneis.n} rolos (${L.aneis.n + 1} fendas)` : '') + (L.aneis && L.nichos ? ' + ' : '') + (L.nichos ? `${L.nichos.nc * L.nichos.nr} nichos` : '');
    } else if (p.tipo === 'oculos') {
      if (L.modelo === 'baias') { L.nc = int(p.oCols, Math.floor(Wi / C2.oculosW)); L.nr = int(p.nOculos, Di / C2.oculosD); }
      else if (L.modelo === 'empe') { L.nc = int(p.oCols, Math.floor(Wi / C2.oculosW)); L.nr = int(p.nOculos, (Di + t) / (C2.slotO + t)); }
      else { L.nc = int(p.nOculos, (Wi + t) / (C2.slotO + t)); L.nr = 1; }
      L.cw = Wi / L.nc; L.cd = Di / L.nr; L.qtd = `${L.nc * L.nr} óculos (${Math.round(L.cw)} × ${Math.round(L.cd)} mm cada)`;
      L.cabe = L.modelo === 'berco' ? L.cd >= 140 : L.cw >= 130;
    } else if (p.tipo === 'relogios') {
      if (L.modelo === 'almofadas') { L.nc = int(p.rCols, Wi / C2.relW); L.nr = int(p.rRows, Di / C2.relD); }
      else if (L.modelo === 'rolos') { L.nc = 1; L.nr = int(p.rRows, (Di + t) / (C2.almY + 12 + t)); }
      else { L.nc = 1; L.nr = int(p.rRows, (Di + t) / (C2.slotR + t)); }
      L.cw = Wi / L.nc; L.cd = Di / L.nr;
      L.ry = Math.min(C2.almY, L.cd - 8) / 2; L.rz = Math.min(C2.almZ, 2 * L.ry) / 2;
      L.porLinha = L.modelo === 'almofadas' ? 1 : Math.max(1, Math.floor(Wi / 58));
      L.qtd = `${L.nc * L.nr * L.porLinha} relógios` + (L.modelo !== 'empe' ? ` · almofada ${Math.round(2 * L.ry)} × ${Math.round(2 * L.rz)} mm (sai pra colocar o relógio)` : '');
    } else {
      if (L.modelo === 'barra') { L.n = int(p.nColares, Wi / 30); L.lanes = false; }
      else { L.n = int(p.nColares, (Wi + t) / (C2.raia + t)); L.lanes = true; }
      L.lw = Wi / L.n; L.pinos = L.modelo !== 'raias'; L.yPino = y1 - 8; L.qtd = `${L.n} colares` + (L.lanes ? ` (raias de ${Math.round(L.lw)} mm)` : '');
    }
    return L;
  }
  function meshCloset(p) {
    const L = layoutCloset(p), t = L.t, F = L.F, H = L.H, z0 = F - 0.01;
    let m = meshAberto(p); const add = q => { if (q) m = juntar(m, pos(q)); };
    const rolosAneis = A => A.ys.forEach(ya => add(prisma(perfilArco(A.rw, A.ztop - F, false), A.xa, A.xb, z0, (u, v, z) => [v, ya + u, z])));
    let pecas = null, caixaSo = null, nAlm = 0;
    if (p.tipo === 'joias') {
      if (L.aneis) rolosAneis(L.aneis);
      if (L.nichos) add(grade(L.nichos.xa, L.nichos.xb, L.y0, L.y1, L.nichos.nc, L.nichos.nr, t, z0, H));
      if (L.xs) add(caixaSolida(L.xs - t / 2, L.xs + t / 2, L.y0 - 0.01, L.y1 + 0.01, z0, H));
    } else if (p.tipo === 'oculos') {
      add(grade(L.x0, L.x1, L.y0, L.y1, L.modelo === 'empe' ? 1 : L.nc, L.nr, t, z0, H));
      if (L.modelo === 'empe') for (let j = 0; j < L.nr; j++) for (let i = 0; i < L.nc; i++) {   // nariz: entra no vão entre as lentes
        const cx = L.x0 + L.cw * (i + 0.5), ya = L.y0 + L.cd * j + t / 2, yb = L.y0 + L.cd * (j + 1) - t / 2;
        add(prisma(perfilArco(12, 12, false), ya, yb, z0, (u, v, z) => [cx - 6 + u, v, z]));
      }
      if (L.modelo === 'berco') for (let i = 0; i < L.nc; i++) {   // fundo côncavo: a lente deita na curva
        const xa = L.x0 + L.cw * i + t / 2, w = L.cw - t;
        add(prisma(perfilArco(w, Math.min(10, H - F - 6), true), L.y0, L.y1, z0, (u, v, z) => [xa + u, v, z]));
      }
    } else if (p.tipo === 'relogios') {
      add(grade(L.x0, L.x1, L.y0, L.y1, L.nc, L.nr, t, z0, H));
      if (L.modelo !== 'empe') {
        const alm = [];
        for (let j = 0; j < L.nr; j++) for (let i = 0; i < L.nc; i++) {
          const xa = L.x0 + L.cw * i + t / 2 + 1.5, xb = L.x0 + L.cw * (i + 1) - t / 2 - 1.5, cy = L.y0 + L.cd * (j + 0.5);
          const ns = Math.ceil((xb - xa) / 118), sw = (xb - xa - (ns - 1) * 1) / ns;   // rolo comprido sai em pedaços de até 118 mm (imprimem em pé)
          for (let k = 0; k < ns; k++) alm.push(almofada(xa + k * (sw + 1), xa + k * (sw + 1) + sw, cy, L.ry, L.rz, F).mesh);
        }
        // pra imprimir: almofada EM PÉ (eixo pra cima, sem suporte); rolo comprido (> 120 mm) vai deitado na base plana
        let x = 0, y = 0, lin = 0; pecas = null;
        alm.forEach(a0 => {
          let a = a0;
          const ap = comOrelhas({ V: a.V.map(([X, Y, Z]) => [Y, Z, X]), T: a.T });       // em pé: eixo do rolo vira Z + bases redondas em cada almofada (13/12: "pra não embalar")
          let V = ap.V; a = { V, T: ap.T };
          const mn = [0, 1, 2].map(k => Math.min(...V.map(v => v[k]))), wx = Math.max(...V.map(v => v[0])) - mn[0], wy = Math.max(...V.map(v => v[1])) - mn[1];
          if (x + wx > 236) { x = 0; y += lin + 6; lin = 0; }
          V = V.map(v => [v[0] - mn[0] + x, v[1] - mn[1] + y, v[2] - mn[2]]); x += wx + 6; lin = Math.max(lin, wy);
          const q = { V, T: a.T }; pecas = pecas ? juntar(pecas, q) : q;
        });
        caixaSo = m; alm.forEach(a => { m = juntar(m, a); }); nAlm = alm.length;
      }
    } else {
      if (L.lanes) add(grade(L.x0, L.x1, L.y0, L.y1, L.n, 1, t, z0, H));
      if (L.pinos) for (let i = 0; i < L.n; i++) add(discoZ(L.x0 + L.lw * (i + 0.5), L.yPino, CLO.pinoD / 2, z0, H - 2, 20));
    }
    if (pecas) m.partes = [{ nome: 'Caixa', mesh: caixaSo }, { nome: nAlm + (nAlm > 1 ? ' almofadas' : ' almofada'), mesh: pecas, semOrelhas: true }];
    return m;
  }
  // ---------- decoração no 3D (só visual): óculos, relógios, anéis, brincos, colares ----------
  function decoracao(TH, p) {
    TH = TH || root.THREE; if (!TH) return null;
    if (p.deco && (p.tipo === 'divisoria' || p.tipo === 'aberto')) return decoPronto(TH, p);   // modelos prontos (13/12)
    if (!MODELOS[p.tipo]) return null;
    const L = layoutCloset(p), g = new TH.Group(), F = L.F;
    const M = (c, o) => new TH.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
    const ouro = M(0xd4af37), prata = M(0xc9ccd1), preto = M(0x222222), vidro = M(0x9fc4dd, { transparent: true, opacity: 0.45 }), couro = M(0x6b4226, { side: TH.DoubleSide }), perola = M(0xf4efe6), pedra = M(0x2f6fd0);
    const malha = (geo, mat, x, y, z) => { const o = new TH.Mesh(geo, mat); o.position.set(x, y, z); g.add(o); return o; };
    const oculos = () => { // lentes no plano XY, centradas na origem
      const o = new TH.Group();
      [-31, 31].forEach(x => {
        const l = new TH.Mesh(new TH.CylinderGeometry(19, 19, 1.6, 32), vidro); l.rotation.x = Math.PI / 2; l.scale.x = 1.3; l.position.x = x; o.add(l);
        const a = new TH.Mesh(new TH.TorusGeometry(19, 1.6, 8, 36), preto); a.scale.x = 1.3; a.position.x = x; o.add(a);
      });
      const pt = new TH.Mesh(new TH.BoxGeometry(14, 3, 3), preto); pt.position.set(0, 9, 0); o.add(pt);
      [-1, 1].forEach(s => { const h = new TH.Mesh(new TH.BoxGeometry(118, 3, 2), preto); h.position.set(0, 12 + s * 0, -3.5 - (s + 1) * 1.6); o.add(h); });
      return o;
    };
    const relogio = (cx, cy, zc, ry, rz, deLado) => {
      const pul = new TH.Mesh(new TH.CylinderGeometry(1, 1, 20, 48, 1, true), couro);
      if (deLado) { pul.scale.set(22, 1, 22); pul.position.set(cx, cy, zc); g.add(pul); }
      else { pul.rotation.z = Math.PI / 2; pul.scale.set(ry + 1.2, 1, rz + 1.2); pul.position.set(cx, cy, zc); g.add(pul); }
      if (deLado) {   // em pé: mostrador virado pra frente, em cima da pulseira
        malha(new TH.CylinderGeometry(19, 19, 10, 40), prata, cx, cy, zc + 18);
        malha(new TH.CylinderGeometry(16, 16, 0.6, 40), M(0xf7f7f2), cx, cy - 5.3, zc + 18);
        malha(new TH.BoxGeometry(1.2, 0.6, 12), preto, cx, cy - 5.8, zc + 23);
        return;
      }
      const topo = zc + rz + 1.2;
      const cx2 = new TH.Mesh(new TH.CylinderGeometry(19, 19, 10, 40), prata); cx2.rotation.x = Math.PI / 2; cx2.position.set(cx, cy, topo + 5); g.add(cx2);
      const mostr = new TH.Mesh(new TH.CylinderGeometry(16, 16, 0.6, 40), M(0xf7f7f2)); mostr.rotation.x = Math.PI / 2; mostr.position.set(cx, cy, topo + 10.3); g.add(mostr);
      const pont = new TH.Mesh(new TH.BoxGeometry(1.2, 12, 0.6), preto); pont.position.set(cx, cy + 5, topo + 10.8); g.add(pont);
    };
    const corrente = (pts, mat) => {
      const c = new TH.CatmullRomCurve3(pts.map(([x, y, z]) => new TH.Vector3(x, y, z)));
      g.add(new TH.Mesh(new TH.TubeGeometry(c, 96, 0.7, 6, false), mat));
    };
    if (p.tipo === 'joias') {
      if (L.aneis) { const A = L.aneis; for (let k = 0; k <= A.n; k++) { const y = A.ys[0] - CLO.fenda / 2 + k * (A.rw + CLO.fenda); const nx = Math.max(1, Math.floor((A.xb - A.xa) / 30)); for (let i = 0; i < Math.min(nx, 6); i++) { if ((i + k) % 2) continue; const x = A.xa + (A.xb - A.xa) * (i + 0.5) / nx, z = A.ztop - 2; const an = malha(new TH.TorusGeometry(8, 1.3, 10, 28), (i + k) % 4 ? prata : ouro, x, y, z); an.rotation.x = Math.PI / 2; malha(new TH.SphereGeometry(2.6, 14, 10), pedra, x, y, z + 9.6); } } }
      if (L.nichos) { const N = L.nichos, cw = (N.xb - N.xa) / N.nc, cd = (L.y1 - L.y0) / N.nr; for (let j = 0; j < N.nr; j++) for (let i = 0; i < N.nc; i++) { const cx = N.xa + cw * (i + 0.5), cy = L.y0 + cd * (j + 0.5); if ((i + j) % 3 === 2) continue; if ((i + j) % 2) { [-5, 5].forEach(d => malha(new TH.SphereGeometry(2.4, 14, 10), perola, cx + d, cy, F + 2.4)); } else { [-6, 6].forEach(d => malha(new TH.TorusGeometry(5, 0.7, 8, 24), ouro, cx + d, cy, F + 0.8)); } } }
    } else if (p.tipo === 'oculos') {
      for (let j = 0; j < L.nr; j++) for (let i = 0; i < L.nc; i++) {
        const cx = L.x0 + L.cw * (i + 0.5), cy = L.y0 + L.cd * (j + 0.5), o = oculos();
        if (L.modelo === 'baias') o.position.set(cx, cy - 4, F + 8.5);
        else if (L.modelo === 'empe') { o.rotation.x = Math.PI / 2; o.position.set(cx, cy, F + 19.5); }
        else { o.rotation.x = Math.PI / 2; const o2 = new TH.Group(); o2.add(o); o2.rotation.z = Math.PI / 2; o2.position.set(cx, cy, F + 19.5); g.add(o2); continue; }
        g.add(o);
      }
    } else if (p.tipo === 'relogios') {
      for (let j = 0; j < L.nr; j++) for (let i = 0; i < L.nc; i++) for (let k = 0; k < L.porLinha; k++) {
        const cx = L.modelo === 'almofadas' ? L.x0 + L.cw * (i + 0.5) : L.x0 + L.Wi * (k + 0.5) / L.porLinha, cy = L.y0 + L.cd * (j + 0.5);
        if (L.modelo === 'empe') relogio(cx, cy, F + 22, 0, 0, true); else relogio(cx, cy, F + L.rz - 1.8, L.ry, L.rz, false);
      }
    } else {
      for (let i = 0; i < L.n; i++) {
        const cx = L.x0 + L.lw * (i + 0.5), a = Math.max(2, Math.min(L.lanes ? 7 : 12, L.lw / 2 - 3)), yb = L.yPino, yf = L.y0 + 10, z = F + 1.5, mat = i % 2 ? prata : ouro;
        const zt = L.pinos ? L.H - 3 : z;
        corrente([[cx, yb, zt], [cx - a * 0.6, yb - 6, z], [cx - a, (yb + yf) / 2, z], [cx - a * 0.5, yf + 6, z], [cx, yf, z], [cx + a * 0.5, yf + 6, z], [cx + a, (yb + yf) / 2, z], [cx + a * 0.6, yb - 6, z], [cx + 0.1, yb + 0.1, zt]], mat);
        malha(new TH.SphereGeometry(3, 14, 10), i % 3 ? pedra : perola, cx, yf - 3, F + 3);
      }
    }
    g.traverse(o => { o.raycast = () => {}; });
    return g;
  }

  // ---------- TAPETE DE TPU (13/12, Matt: "filamento emborrachado... um tapetinho pra colocar dentro dos
  // cases, com textura tipo listas, que encaixe perfeito, como uma borda, bem delicado") ----------
  // Um tapete por nicho: base 0,8 + listras em relevo (1 mm a cada 2,4) de ponta a ponta (sem borda desde 13/12),
  // tudo com 1,6 mm de altura. 0,2 mm de folga em cada lado (TPU estica e encaixa justo). Imprime deitado.
  const TAP = { h: 4,   // 14/12 (Matt: "demorando 2 h, diminui pra metade"): base 1,0 + listras de 3 mm (1,2 a cada 5) — mesmos 4 mm, ~metade do material
    base: 1.0,   // 13/12 (Matt: "tapete de 4 mm total, se precisar lavar não ter problema")
    borda: 1.2, folga: 0.2, rib: 1.2, passo: 5,
    // 4 cores de TPU (13/12, Matt: "preto, rosa cinzento, azul escuro, bege escuro")
    cores: { preto: { nome: 'Preto', hex: 0x1f1f22 }, rosa: { nome: 'Rosa cinzento', hex: 0xb89597 }, azul: { nome: 'Azul escuro', hex: 0x1f2d4d }, bege: { nome: 'Bege escuro', hex: 0x9c8466 } } };
  function celulasTapete(p) {
    const t = p.wall, ri = Math.max(0.6, Math.max(p.radius || 0, t + 0.5) - t), cel = [];
    const g = (x0, x1, y0, y1, nc, nr, tt) => { for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) cel.push([x0 + (x1 - x0) * i / nc + (i ? tt / 2 : 0), x0 + (x1 - x0) * (i + 1) / nc - (i < nc - 1 ? tt / 2 : 0), y0 + (y1 - y0) * j / nr + (j ? tt / 2 : 0), y0 + (y1 - y0) * (j + 1) / nr - (j < nr - 1 ? tt / 2 : 0)]); };
    const tipo = p.tipo || 'aberto';
    if (tipo === 'divisoria' || (tipo === 'aberto' && p.internos && ((p.divCols || 1) > 1 || (p.divRows || 1) > 1))) {
      const L = layoutDiv(p);
      for (let j = 0; j < L.nl; j++) for (let i = 0; i < L.nc; i++) { const x = t + i * (L.cw + L.t), y = t + j * (L.cd + L.t); cel.push([x, x + L.cw, y, y + L.cd]); }
    } else if (tipo === 'aberto') {
      if (p.textura !== 'chapa' && p.textura !== 'sem' && p.w <= PECA_MAX && p.d <= PECA_MAX) cel.push([t, p.w - t, t, p.d - t]);
    } else if (tipo === 'facas') {
      // 13/12 (Matt: "faltam os tapetes em preto pro faqueiro, pra colocar nas bases, uns 4"): fundo da frente
      // (cabos) + os vãos da de trás entre os pentes. Só no modelo pente.
      const L = layoutFacas(p);
      if (L.pente) {
        const w = p.w, d = p.d, U = UNIAO;
        let ya0, y0, comp;
        if (d > PECA_MAX) {
          const maxA = PECA_MAX + (w + PECA_MAX + U.trasExtra <= 350 ? U.trasExtra : 0), dA = Math.min(maxA, d - 40), ys = d - dA;
          comp = Math.max(20, Math.min(L.comp, dA - 2 * t - U.folga - U.esp - 2));
          cel.push([t, w - t, t, ys - t]);                                   // caixa da frente
          ya0 = ys + t;
        } else { comp = L.comp; ya0 = t; }
        y0 = d - t - comp;
        const cortes = [ya0]; penteYs({ ...L, comp }, y0).forEach(([a, b]) => cortes.push(a, b)); cortes.push(d - t);
        for (let k = 0; k < cortes.length; k += 2) if (cortes[k + 1] - cortes[k] > 12) cel.push([t, w - t, cortes[k], cortes[k + 1]]);
      }
    } else if (MODELOS[tipo]) {
      const L = layoutCloset(p);
      if (tipo === 'joias' && L.nichos) g(L.nichos.xa, L.nichos.xb, L.y0, L.y1, L.nichos.nc, L.nichos.nr, t);
      if (tipo === 'oculos' && L.modelo === 'baias') g(L.x0, L.x1, L.y0, L.y1, L.nc, L.nr, t);
      if (tipo === 'relogios') g(L.x0, L.x1, L.y0, L.y1, L.nc, L.nr, t);
      if (tipo === 'colares') { if (L.lanes) g(L.x0, L.x1, L.y0, L.pinos ? L.yPino - 5 : L.y1, L.n, 1, t); else g(L.x0, L.x1, L.y0, L.yPino - 5, 1, 1, t); }
    }
    return { cel: cel.filter(c => c[1] - c[0] >= 10 && c[3] - c[2] >= 10), ri };
  }
  function tapeteRet(w, d, r) { // 13/12 (Matt: "quero só listrado"): sem borda — base fina + listras de ponta a ponta
    const T = TAP; r = Math.max(0.6, r);
    let m = placaZ(roundedRect(w, d, r, 6, 0), 0, T.base);
    const n = Math.max(1, Math.floor((w - 1.2 + (T.passo - T.rib)) / T.passo)), x0 = (w - (n * T.passo - (T.passo - T.rib))) / 2;
    for (let i = 0; i < n; i++) {
      const xa = x0 + i * T.passo, e = Math.min(xa, w - xa - T.rib), ins = e < r ? r - Math.sqrt(Math.max(0, r * r - (r - e) ** 2)) + 0.1 : 0;
      m = juntar(m, caixaSolida(xa, xa + T.rib, ins, d - ins, T.base - 0.01, T.h));
    }
    return m;
  }
  function meshTapete(p) {
    const { cel, ri } = celulasTapete(p); if (!cel.length) return null;
    const f = TAP.folga; let montado = null, print = null, x = 0, y = 0, lin = 0;
    cel.forEach(([a, b, c, d]) => {
      const w = b - a - 2 * f, dd = d - c - 2 * f, tp = tapeteRet(w, dd, ri);
      const mt = { V: tp.V.map(v => [v[0] + a + f, v[1] + c + f, v[2] + p.floor]), T: tp.T }; montado = montado ? juntar(montado, mt) : mt;
      if (x + w > 236) { x = 0; y += lin + 4; lin = 0; }
      const pr = { V: tp.V.map(v => [v[0] + x, v[1] + y, v[2]]), T: tp.T }; print = print ? juntar(print, pr) : pr; x += w + 4; lin = Math.max(lin, dd);
    });
    return { montado, print, n: cel.length };
  }

  // ================= MODELOS PRONTOS (13/12, Matt: "dá pra colocar tudo isso dentro do que já temos, mas é bom
  // ter o decorativo e tamanho padrão pra evitar dúvidas; a maioria em caixa com divisores retos internos e
  // tapete por baixo" / "deixa sempre o tapete incluído"). Cada pronto = bloco 'divisoria' com divisórias na
  // altura toda, tapete TPU ligado e `deco` (objetos no 3D). Medidas = tamanho padrão (impresso ~0,6 menor).
  const PRONTOS = [
    { id: 'talheres', aba: 'cozinha', nome: 'Talheres', w: 240, d: 240, h: 50, c: 4, r: 1 },
    { id: 'talheres3', aba: 'cozinha', nome: 'Talheres compacto', w: 160, d: 240, h: 50, c: 3, r: 1, deco: 'talheres' },
    { id: 'tampas', aba: 'cozinha', nome: 'Tampas de panela', w: 200, d: 240, h: 70, c: 6, r: 1 },
    { id: 'potes', aba: 'cozinha', nome: 'Potes com tampa', w: 240, d: 240, h: 80, c: 3, r: 1 },
    { id: 'sacos', aba: 'cozinha', nome: 'Sacos e filmes', w: 240, d: 200, h: 60, c: 3, r: 1 },
    { id: 'utensilios', aba: 'cozinha', nome: 'Utensílios', w: 160, d: 240, h: 50, c: 2, r: 1 },
    { id: 'meias', aba: 'closet', nome: 'Meias', w: 240, d: 240, h: 50, c: 4, r: 4 },
    { id: 'cuecas', aba: 'closet', nome: 'Cuecas e calcinhas', w: 240, d: 240, h: 60, c: 3, r: 3 },
    { id: 'gravatas', aba: 'closet', nome: 'Gravatas e cintos', w: 240, d: 240, h: 60, c: 3, r: 3 },
    { id: 'lencos', aba: 'closet', nome: 'Lenços e echarpes', w: 240, d: 240, h: 60, c: 3, r: 1 },
    { id: 'maquiagem', aba: 'closet', nome: 'Maquiagem', w: 200, d: 160, h: 40, c: 4, r: 2 },
    { id: 'canetas', aba: 'office', nome: 'Canetas e lápis', w: 200, d: 160, h: 30, c: 1, r: 5 },
    { id: 'clipes', aba: 'office', nome: 'Clipes e grampos', w: 160, d: 100, h: 30, c: 4, r: 2 },
    { id: 'cartoes', aba: 'office', nome: 'Cartões de visita', w: 200, d: 100, h: 40, c: 2, r: 1 },
    { id: 'cabos', aba: 'office', nome: 'Cabos e carregadores', w: 240, d: 160, h: 50, c: 3, r: 2 },
    { id: 'pendrives', aba: 'office', nome: 'Pen drives e SD', w: 160, d: 100, h: 30, c: 5, r: 3 },
  ];
  function blocoPronto(id) { // campos do bloco pra um pronto (sem posição)
    const P = PRONTOS.find(q => q.id === id); if (!P) return null;
    return { tipo: 'divisoria', divCols: P.c, divRows: P.r, divAltura: 100, tapete: true, deco: P.deco || P.id, w: P.w, d: P.d, h: P.h };
  }
  function decoPronto(TH, p) {
    const { cel } = celulasTapete(p); if (!cel.length) return null;
    const g = new TH.Group(), z0 = p.floor + (p.tapete ? TAP.h : 0), H = p.h;
    const M = (c, o) => new TH.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
    const inox = M(0xc4c8cc), aco = M(0x9aa0a6), preto = M(0x2a2a2a), branco = M(0xf2f0ea), vidro = M(0xcfe3ee, { transparent: true, opacity: 0.45 }), papelao = M(0xc9a46a);
    const cores = [0x2f4a7a, 0x8a2f3b, 0x4f6b3a, 0x6d6d70, 0xb8892d, 0x5a3e6e, 0x1f6f78, 0xa45a2a];
    const caixa = (w, d, h, x, y, z, mat) => { const o = new TH.Mesh(new TH.BoxGeometry(w, d, h), mat); o.position.set(x, y, z + h / 2); g.add(o); return o; };
    const cil = (r, l, eixo, x, y, z, mat, seg) => { const o = new TH.Mesh(new TH.CylinderGeometry(r, r, l, seg || 24), mat); if (eixo === 'x') o.rotation.z = Math.PI / 2; if (eixo === 'z') o.rotation.x = Math.PI / 2; o.position.set(x, y, z); g.add(o); return o; };
    const bola = (rx, ry, rz, x, y, z, mat) => { const o = new TH.Mesh(new TH.SphereGeometry(1, 20, 12), mat); o.scale.set(rx, ry, rz); o.position.set(x, y, z); g.add(o); return o; };
    const talher = (tipo, cx, cy, len, z) => {
      const cabo = len * 0.6, y0 = cy - len / 2;
      caixa(tipo === 'faca' ? 8 : 6, cabo, 2.5, cx, y0 + cabo / 2, z, tipo === 'faca' ? preto : inox);
      const yh = y0 + cabo, hl = len - cabo;
      if (tipo === 'garfo') { caixa(20, hl * 0.35, 2, cx, yh + hl * 0.175, z, inox); for (let k = 0; k < 4; k++) caixa(3, hl * 0.65, 2, cx - 7.5 + k * 5, yh + hl * 0.35 + hl * 0.325, z, inox); }
      else if (tipo === 'faca') caixa(15, hl, 1.5, cx, yh + hl / 2, z, inox);
      else bola(tipo === 'colherzinha' ? 9 : 12, hl / 2, 4, cx, yh + hl / 2, z + 3, inox);
    };
    const tipos4 = ['garfo', 'faca', 'colher', 'colherzinha'];
    cel.forEach(([a, b, c, d], i) => {
      const cw = b - a, cd = d - c, cx = (a + b) / 2, cy = (c + d) / 2, m = Math.min(cw, cd), cor = M(cores[i % cores.length]);
      switch (p.deco) {
        case 'talheres': { const t = tipos4[i % 4], len = Math.min(cd - 12, t === 'colherzinha' ? 140 : 200); [-1, 1].forEach(s => talher(t, cx + s * Math.min(9, cw / 4), cy, len, z0 + (s > 0 ? 3 : 0))); break; }
        case 'tampas': { const r = Math.min((cd - 8) / 2, 110, H * 1.4); cil(r, 3, 'x', cx, cy, z0 + r, i % 2 ? vidro : aco, 48); bola(5, 5, 5, cx + 4, cy, z0 + r, preto); break; }
        case 'potes': {
          if (i === cel.length - 1) { for (let k = 0; k < 3; k++) caixa(Math.min(cw - 8, 8), cd - 16, Math.min(H - 6, 70), cx - 10 + k * 10, cy, z0, M([0x2f6fd0, 0x2a9d6f, 0xd0532f][k])); }
          else for (let k = 0; k < 2; k++) caixa(cw - 10, cd - 12, 30, cx, cy, z0 + k * 31, vidro);
          break;
        }
        case 'sacos': caixa(cw - 8, cd - 10, Math.min(H + 10, 55), cx, cy, z0, i % 2 ? papelao : M(0x3a7d44)); break;
        case 'utensilios': { const len = Math.min(cd - 12, 220); caixa(8, len * 0.65, 3, cx, cy - len * 0.175, z0, preto); if (i % 2) bola(cw * 0.25, len * 0.16, 8, cx, cy + len * 0.33, z0 + 6, aco); else caixa(cw * 0.45, len * 0.3, 2, cx, cy + len * 0.33, z0, aco); break; }
        case 'meias': { const r = m * 0.28; [-1, 1].forEach(s => cil(r, cw * 0.7, 'x', cx, cy + s * cd * 0.2, z0 + r, M(cores[(i + (s > 0 ? 3 : 0)) % cores.length]))); break; }
        case 'cuecas': caixa(cw - 12, cd - 12, 20, cx, cy, z0, cor); caixa(cw - 16, cd - 16, 3, cx, cy, z0 + 20, M(cores[(i + 2) % cores.length])); break;
        case 'gravatas': { const r = m / 2 - 6; cil(r, Math.min(H - 8, 45), 'z', cx, cy, z0 + Math.min(H - 8, 45) / 2, cor, 32); const t = new TH.Mesh(new TH.TorusGeometry(r * 0.55, 1.2, 8, 32), M(0x111111)); t.position.set(cx, cy, z0 + Math.min(H - 8, 45) + 0.2); g.add(t); break; }
        case 'lencos': [-1, 1].forEach(s => cil(Math.min(14, cw / 4 - 2), cd - 12, 'y', cx + s * cw / 4, cy, z0 + Math.min(14, cw / 4 - 2), M(cores[(i * 2 + (s > 0 ? 1 : 0)) % cores.length]))); break;
        case 'maquiagem': if (i % 2) { [-1, 1].forEach(s => { cil(6, 40, 'z', cx + s * 10, cy, z0 + 20, preto); cil(5, 10, 'z', cx + s * 10, cy, z0 + 45, M(s > 0 ? 0xb3263a : 0xd06a7a)); }); } else { cil(m / 2 - 5, 8, 'z', cx, cy, z0 + 4, preto); cil(m / 2 - 9, 1, 'z', cx, cy, z0 + 8.5, M(0xd9a88a)); } break;
        case 'canetas': [-1, 1].forEach((s, k) => { const L = Math.min(cw - 14, 145); cil(4.5, L, 'x', cx, cy + s * Math.min(7, cd / 4), z0 + 4.5, M(cores[(i * 2 + k) % cores.length])); cil(4.8, 30, 'x', cx + L / 2 - 15, cy + s * Math.min(7, cd / 4), z0 + 4.5, preto); }); break;
        case 'clipes': for (let k = 0; k < 3; k++) { const t = new TH.Mesh(new TH.TorusGeometry(5, 0.7, 6, 18), inox); t.scale.y = 1.8; t.position.set(cx - 8 + k * 8, cy + (k - 1) * 4, z0 + 0.8); t.rotation.z = k * 0.6; g.add(t); } break;
        case 'cartoes': caixa(Math.min(cw - 8, 90), cd - 20, Math.min(52, H + 15), cx, cy, z0, branco); caixa(Math.min(cw - 8, 90) + 0.2, 1, Math.min(52, H + 15), cx, cy - (cd - 20) / 2, z0, M(0x2f4a7a)); break;
        case 'cabos': { const t = new TH.Mesh(new TH.TorusGeometry(m / 2 - 10, 2.5, 8, 40), preto); t.position.set(cx, cy, z0 + 2.5); g.add(t); caixa(22, 22, 25, cx, cy, z0, branco); break; }
        case 'pendrives': caixa(Math.min(12, cw - 8), Math.min(30, cd - 8), 6, cx, cy, z0, cor); break;
      }
    });
    g.traverse(o => { o.raycast = () => {}; });
    return g;
  }

  const TIPOS = {
    // grupo: aba onde aparece ('ambos' = Cozinha e Closet) — 13/12, Matt: "uma aba cozinhas e closet"
    aberto: { nome: 'Aberto', mesh: meshAberto, ativo: true, grupo: 'ambos' },
    divisoria: { nome: 'Com divisória', ativo: true, grupo: 'ambos' },
    cilindros: { nome: 'Cilindros', ativo: true, grupo: 'cozinha' },
    facas: { nome: 'Facas', ativo: true, grupo: 'cozinha' },
    inclinado: { nome: 'Fundo inclinado', ativo: true, grupo: 'cozinha' },
    cha: { nome: 'Sachês de chá', ativo: true, grupo: 'cozinha' },
    temperos: { nome: 'Temperos inclinados', ativo: true, grupo: 'cozinha' },
    vinho: { nome: 'Porta-vinho', ativo: true, grupo: 'cozinha' },
    utensilios: { nome: 'Utensílios', ativo: false, grupo: 'cozinha' },
    joias: { nome: 'Joias', ativo: true, grupo: 'closet', altura: 30 },
    oculos: { nome: 'Óculos', ativo: true, grupo: 'closet', altura: 30 },
    relogios: { nome: 'Relógios', ativo: true, grupo: 'closet', altura: 30 },
    colares: { nome: 'Colares', ativo: true, grupo: 'closet', altura: 30 },
  };

  // Medidas impressas do bloco: nominal (vão na gaveta) menos a folga.
  function blocoParams(b, cfg) {
    return {
      w: b.w - cfg.folga, d: b.d - cfg.folga, h: b.h || cfg.altura, textura: b.textura || 'liso', direcao: b.direcao || 'largura', tipo: b.tipo || 'aberto', diam: b.diam || 30, cols: b.cols || 0, rows: b.rows || 0, nFacas: b.nFacas, ranhura: b.ranhura, compRanhura: b.compRanhura, hFrente: b.hFrente, hFundo: b.hFundo, fileiras: b.fileiras, angulo: b.angulo, degrau: b.degrau, largSache: b.largSache, colsCha: b.colsCha, divCols: b.divCols, divRows: b.divRows, divAltura: b.divAltura, internos: !!b.internos, diamPote: b.diamPote, anguloT: b.anguloT, compPote: b.compPote, garrafa: b.garrafa, garrafaD: b.garrafaD, garrafaL: b.garrafaL, inclVinho: b.inclVinho, fechado: !!b.fechado, acab: b.acab, grampo: b.grampo, modeloFacas: b.modeloFacas, nPentes: b.nPentes, tapete: !!b.tapete, corTapete: b.corTapete, deco: b.deco, modelo: b.modelo, nAneis: b.nAneis, jCols: b.jCols, jRows: b.jRows, parteAneis: b.parteAneis, nOculos: b.nOculos, oCols: b.oCols, rCols: b.rCols, rRows: b.rRows, nColares: b.nColares,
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
  // 13/12 (Matt: "manda com essa configuração"): o 3MF já sai com PREENCHIMENTO GYROID 10% em cada peça
  // (ondas espaçadas: menos material, menos tempo e menos empenamento). Vai no formato do Bambu Studio
  // (Metadata/model_settings.config) e no do PrusaSlicer/Orca (Slic3r_PE_model.config).
  const PREENCH = { densidade: '10%', padrao: 'gyroid' };
  function gerar3MF(objetos, opts) {
    const pr = Object.assign({}, PREENCH, opts || {});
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
    let bbs = '<?xml version="1.0" encoding="UTF-8"?>\n<config>\n', pe = '<?xml version="1.0" encoding="UTF-8"?>\n<config>\n';
    objetos.forEach((o, k) => {
      const id = k + 1, nm = esc(o.nome);
      bbs += `  <object id="${id}">\n    <metadata key="name" value="${nm}"/>\n    <metadata key="extruder" value="1"/>\n` +
        `    <metadata key="sparse_infill_density" value="${pr.densidade}"/>\n    <metadata key="sparse_infill_pattern" value="${pr.padrao}"/>\n` +
        `    <part id="1" subtype="normal_part">\n      <metadata key="name" value="${nm}"/>\n      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>\n    </part>\n  </object>\n`;
      pe += ` <object id="${id}" instances_count="1">\n  <metadata type="object" key="name" value="${nm}"/>\n` +
        `  <metadata type="object" key="fill_density" value="${pr.densidade}"/>\n  <metadata type="object" key="fill_pattern" value="${pr.padrao}"/>\n` +
        `  <volume firstid="0" lastid="${o.mesh.T.length - 1}">\n   <metadata type="volume" key="name" value="${nm}"/>\n  </volume>\n </object>\n`;
    });
    bbs += '</config>\n'; pe += '</config>\n';
    const enc = new TextEncoder();
    return zipStore([
      { name: '[Content_Types].xml', data: enc.encode(ct) },
      { name: '_rels/.rels', data: enc.encode(rels) },
      { name: '3D/3dmodel.model', data: enc.encode(model) },
      { name: 'Metadata/model_settings.config', data: enc.encode(bbs) },
      { name: 'Metadata/Slic3r_PE_model.config', data: enc.encode(pe) },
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

  const api = { meshAberto, FILAMENTO, texturaMarble, materialFilamento, arestas, potesTemperos, geometriaComUV, meshOrganizador, TEXTURAS, layoutCil, CIL, layoutFacas, layoutIncl, layoutCha, medidaChapa, CHAPA, layoutDiv, layoutTemp, meshVolume, gerar3MF, PREENCH, comOrelhas, PECA_MAX, GARRAFAS, TVI, UNIAO, CLO, MODELOS, layoutCloset, decoracao, TAP, celulasTapete, PRONTOS, blocoPronto, layoutVinho, garrafasVinho, orcarBloco, blocoParams, autoPreencher, TIPOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.OrgCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
