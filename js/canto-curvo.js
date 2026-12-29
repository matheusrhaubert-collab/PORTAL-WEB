// ============================================================================
// canto-curvo.js — CANTO ARREDONDADO (painel curvo por ranhuras) (2026-12-28)
// Matt: "um canto arredondado que vai ser tanto um lado arredondado quanto dois
// lados... peças cortadas e na frente vem um painel que cobre isso com ranhuras
// que nós vamos fazer na furadeira". Receita do teste de 09/11 (painel V2/V3,
// chat "Curvar particleboard"): canal de 11 mm (2 passadas da Ø6 a ±2,5), a cada
// ~16 mm, pele de 1,5 mm. A versão com canal de 6 mm e pele 2,5 RACHOU 3×.
//
// Decisões (28/12): raio 150 na peça de trás (~170 por fora; começou em 180, Matt baixou
// pra ganhar espaço); PREÇO: painel cobrado 2× (risco de craquelar) + montagem à parte; ranhura SÓ na curva;
// ponta lisa mínima de 20 mm com minifix; sai com 100 mm a mais e é refilado
// depois (sem a sobra a pinça não segura e a ponta quebra no último canal).
//
// ÚNICO lugar da geometria: drilling.js (.ban), viewer3d.js, photoreal.js,
// pricing.js e portal-06c usam daqui. Carregar ANTES deles.
//
// USO (Matt, 28/12): "vai ser usado sempre na profundidade, como uma lateral, como um
// cover panel... se tiver 500 de profundidade, vai estar só abaulado nas pontas". É a
// tampa curva da ponta do móvel: encosta na lateral dele, corre na PROFUNDIDADE, reta
// no meio, raio 150 só na frente (1) ou na frente e atrás (2 = ilha).
//
// components.shape_type = curva_<costela|painel>_<dir|esq><1|2>
//   dir = fica na ponta DIREITA do móvel (apoio em x 0, curva pra direita) · esq = espelho
//   1 = curva só na frente (atrás fecha num fundo, contra a parede) · 2 = frente e atrás
// MINIFIX SEMPRE PRA FORA (Matt, 28/12: "só o painel curvado vai aparecer, o resto fica
// tapado"): os tambores que prendem o painel ficam na face de fora do apoio e do fundo.
// Medidas em mm, frame do módulo: x 0 = esquerda, z 0 = fundo, z D = frente.
// O painel é CADASTRADO aberto (largura = desenvolvido + 100, altura, E): é essa
// a medida do corte e do preço. O 3D desenha dobrado, a partir do W/D do módulo.
// Bancada: node scripts/tests/teste-canto-curvo.js
// ============================================================================
(function (global) {
  'use strict';
  const RAIO_MM = 150, PELE_MM = 1.5, FRESA_MM = 6, DESLOCA_MM = 2.5, PASSO_ALVO_MM = 16;
  const RISCO_FATOR = 2;   // Matt, 28/12: "muito fácil craquelar... cobrar pelo menos duas vezes"
  // Ranhura da curva: ~30 m por ponta, tudo reto e repetido. O preço por metro da tabela ($5)
  // é de entalhe pequeno; aqui vale 10% dele. Matt, 28/12: "o custo do curvado forçou a barra".
  const RANHURA_FATOR = 0.1;
  const SOBRA_MM = 100, PONTA_MIN_MM = 20;
  const TAMBOR = { recuo: 24, diametro: 12, prof: 13 }, CANAL = { diametro: 8, prof: 22 }, PINO = { diametro: 5, prof: 12 };
  // painel: até 1050 de altura ele passa deitado (largura até a chapa em pé, 1550
  // menos refilo); acima disso a largura é que passa na furadeira (1050).
  const FURADEIRA_MM = 1050, CHAPA_MM = 1520;

  function forma(part) {
    const m = /^curva_(costela|painel)_(dir|esq)([12])$/.exec(String((part && part.shape_type) || ''));
    return m ? { tipo: m[1], lado: m[2], n: Number(m[3]) } : null;
  }
  const ehPainel = function (p) { const f = forma(p); return !!f && f.tipo === 'painel'; };
  const ehCostela = function (p) { const f = forma(p); return !!f && f.tipo === 'costela'; };

  function arcoDesenvolvido(E) { return Math.PI / 2 * (RAIO_MM + E - PELE_MM / 2); }

  // Trechos do painel aberto. u cresce no sentido frente-esquerda -> frente-direita ->
  // fundo (visto de cima); na versão 'esq' é a mesma volta, começando pelo fundo.
  function trechos(f, W, D, E) {
    const RO = RAIO_MM + E, arco = arcoDesenvolvido(E), lado = W - RO, meio = D - RO * f.n;
    let t = [{ mm: lado }, { arco: true, mm: arco }, { mm: meio }];
    if (f.n === 2) t.push({ arco: true, mm: arco }, { mm: lado });
    if (f.lado === 'esq') t = t.reverse();
    let u = 0;
    t.forEach(function (s) { s.u0 = u; u += s.mm; });
    return { lista: t, total: u, lado: lado, meio: meio };
  }

  // Centros dos canais (u, mm): só dentro das curvas.
  function canais(f, W, D, E) {
    const out = [];
    trechos(f, W, D, E).lista.forEach(function (s) {
      if (!s.arco) return;
      const n = Math.max(1, Math.round(s.mm / PASSO_ALVO_MM)), p = s.mm / n;
      for (let i = 0; i < n; i++) out.push(s.u0 + p * (i + 0.5));
    });
    return out;
  }

  // Alturas do minifix das pontas: 60 das extremidades (igual ao teste) e uma a
  // cada 300 no meio dos vãos entre as peças curvas (que ficam em 300, 600…).
  function alturasMinifix(H) {
    const hs = [60];
    for (let y = 450; y < H - 60 - 150; y += 300) hs.push(y);
    if (H - 60 > 60 + 40) hs.push(H - 60);
    return hs;
  }

  // Maior largura de painel (com a sobra) que passa na máquina nesta altura.
  function larguraMaxPainel(H) { return Number(H) > FURADEIRA_MM ? FURADEIRA_MM : CHAPA_MM; }
  // Limita W, D ou H do módulo pro painel caber. eixo: 'width' | 'depth' | 'height'.
  function limiteEixo(part, eixo, W, H, D, E) {
    const f = forma(part); if (!f) return Infinity;
    const L = trechos(f, W, D, E).total + SOBRA_MM;
    if (eixo === 'height') return L > FURADEIRA_MM + 0.5 ? FURADEIRA_MM : Infinity;
    const folga = larguraMaxPainel(H) - L;
    return eixo === 'width' ? W + folga / f.n : D + folga;
  }

  // ---- 3D ----------------------------------------------------------------
  // Caminho do painel visto de cima: pontos de fora e de dentro + u desenvolvido.
  function caminho(f, W, D, E) {
    const RO = RAIO_MM + E, n = 30, pts = [];
    const p = function (x, z, nx, nz) { pts.push({ x: x, z: z, nx: nx, nz: nz }); };
    const arco = function (cx, cz, a0, a1) {
      for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; p(cx + RO * Math.cos(a), cz + RO * Math.sin(a), Math.cos(a), Math.sin(a)); }
    };
    p(0, D, 0, 1); arco(W - RO, D - RO, 90, 0);
    if (f.n === 2) { arco(W - RO, RO, 0, -90); p(0, 0, 0, -1); } else p(W, 0, 1, 0);
    if (f.lado === 'esq') { pts.reverse(); pts.forEach(function (q) { q.x = W - q.x; q.nx = -q.nx; }); }
    let u = 0;
    pts.forEach(function (q, i) { if (i) u += Math.hypot(q.x - pts[i - 1].x, q.z - pts[i - 1].z); q.u = u; q.xi = q.x - q.nx * E; q.zi = q.z - q.nz * E; });
    return pts;
  }

  function malha(T) {
    // grupo 0 = faces com cor; grupo 1 = bordas (cima, baixo e pontas), que não levam
    // fita: o viewer3d pinta de MDP cru (Matt, 28/12: "pra não acharem que vai laminado")
    const partes = [{ pos: [], nor: [], uv: [] }, { pos: [], nor: [], uv: [] }];
    let pos = partes[0].pos, nor = partes[0].nor, uv = partes[0].uv;
    return {
      borda: function (sim) { const q = partes[sim ? 1 : 0]; pos = q.pos; nor = q.nor; uv = q.uv; },
      quad: function (a, b, c, d, na, nb, nc, nd, ta, tb, tc, td) {
        [[a, na, ta], [b, nb, tb], [c, nc, tc], [a, na, ta], [c, nc, tc], [d, nd, td]].forEach(function (v) { pos.push(v[0][0], v[0][1], v[0][2]); nor.push(v[1][0], v[1][1], v[1][2]); uv.push(v[2][0], v[2][1]); });
      },
      fim: function () {
        const g = new T.BufferGeometry();
        const a = partes[0], b = partes[1], na = a.pos.length / 3, nb = b.pos.length / 3;
        g.setAttribute('position', new T.Float32BufferAttribute(a.pos.concat(b.pos), 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(a.nor.concat(b.nor), 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(a.uv.concat(b.uv), 2));
        g.addGroup(0, na, 0); g.addGroup(na, nb, 1);
        g.computeBoundingBox(); g.computeBoundingSphere();
        g.userData = g.userData || {};
        g.userData.bordaCrua = true;
        g.userData.anguloAresta = 20;   // as facetas da curva não viram risco no contorno
        return g;
      }
    };
  }

  // Painel dobrado, em METROS, centrado no meio do módulo (x, z) e na altura dele.
  // normalizada = true: UV de 0 a 1 + dimsMm (photoreal escala); senão UV em metros.
  function geometriaPainel(T, part, Wm, hm, Dm, Em, normalizada) {
    const f = forma(part); if (!f || f.tipo !== 'painel') return null;
    const W = Wm * 1000, D = Dm * 1000, E = Em * 1000;
    const tr = trechos(f, W, D, E); if (tr.lado < -0.5 || tr.meio < -0.5) return null;
    const pts = caminho(f, W, D, E), U = pts[pts.length - 1].u / 1000, m = malha(T);
    const X = function (v) { return v / 1000 - Wm / 2; }, Z = function (v) { return v / 1000 - Dm / 2; };
    const y0 = -hm / 2, y1 = hm / 2, su = normalizada ? U : 1, sv = normalizada ? hm : 1, cima = [0, 1, 0], baixo = [0, -1, 0];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], ua = a.u / 1000 / su, ub = b.u / 1000 / su, v1 = hm / sv, e = Em / sv;
      const na = [a.nx, 0, a.nz], nb = [b.nx, 0, b.nz], ia = [-a.nx, 0, -a.nz], ib = [-b.nx, 0, -b.nz];
      m.quad([X(a.x), y0, Z(a.z)], [X(b.x), y0, Z(b.z)], [X(b.x), y1, Z(b.z)], [X(a.x), y1, Z(a.z)], na, nb, nb, na, [ua, 0], [ub, 0], [ub, v1], [ua, v1]);
      m.quad([X(b.xi), y0, Z(b.zi)], [X(a.xi), y0, Z(a.zi)], [X(a.xi), y1, Z(a.zi)], [X(b.xi), y1, Z(b.zi)], ib, ia, ia, ib, [ub, 0], [ua, 0], [ua, v1], [ub, v1]);
      m.borda(true);
      m.quad([X(a.x), y1, Z(a.z)], [X(b.x), y1, Z(b.z)], [X(b.xi), y1, Z(b.zi)], [X(a.xi), y1, Z(a.zi)], cima, cima, cima, cima, [ua, 0], [ub, 0], [ub, e], [ua, e]);
      m.quad([X(b.x), y0, Z(b.z)], [X(a.x), y0, Z(a.z)], [X(a.xi), y0, Z(a.zi)], [X(b.xi), y0, Z(b.zi)], baixo, baixo, baixo, baixo, [ub, 0], [ua, 0], [ua, e], [ub, e]);
      m.borda(false);
    }
    m.borda(true);
    const ponta = function (q, sinal) {
      const n = [sinal * q.nz, 0, -sinal * q.nx], A = [X(q.x), y0, Z(q.z)], B = [X(q.xi), y0, Z(q.zi)], C = [X(q.xi), y1, Z(q.zi)], F = [X(q.x), y1, Z(q.z)];
      const e = Em / su, v1 = hm / sv;
      if (sinal < 0) m.quad(B, A, F, C, n, n, n, n, [0, 0], [e, 0], [e, v1], [0, v1]); else m.quad(A, B, C, F, n, n, n, n, [0, 0], [e, 0], [e, v1], [0, v1]);
    };
    ponta(pts[0], -1); ponta(pts[pts.length - 1], 1);
    const g = m.fim();
    if (normalizada) g.userData.dimsMm = { w: U * 1000, h: hm * 1000, d: E };
    return g;
  }

  // Peça de trás (costela) deitada, em METROS, centrada. faceA = X, faceB = Z.
  function geometriaCostela(T, part, faceA, esp, faceB, normalizada) {
    const f = forma(part); if (!f || f.tipo !== 'costela') return null;
    const R = RAIO_MM / 1000, ax = faceA / 2, bz = faceB / 2, n = 30;
    if (faceA < R - 0.0005 || faceB < R * f.n - 0.0005) return null;
    const pts = [[-ax, bz]], arco = function (cz, a0, a1) { for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; pts.push([ax - R + R * Math.cos(a), cz + R * Math.sin(a)]); } };
    arco(bz - R, 90, 0);
    if (f.n === 2) arco(-bz + R, 0, -90); else pts.push([ax, -bz]);
    pts.push([-ax, -bz]);
    if (f.lado === 'esq') { pts.reverse(); pts.forEach(function (q) { q[0] = -q[0]; }); }
    const s = new T.Shape();
    pts.forEach(function (q, i) { if (i) s.lineTo(q[0], q[1]); else s.moveTo(q[0], q[1]); });
    s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: esp, bevelEnabled: false, steps: 1 });
    g.translate(0, 0, -esp / 2); g.rotateX(Math.PI / 2);
    g.userData = g.userData || {}; g.userData.anguloAresta = 20; g.userData.bordaCrua = true;
    if (normalizada) g.userData.dimsMm = { w: faceA * 1000, h: esp * 1000, d: faceB * 1000 };
    return g;
  }

  global.CantoCurvo = {
    RAIO_MM: RAIO_MM, PELE_MM: PELE_MM, FRESA_MM: FRESA_MM, DESLOCA_MM: DESLOCA_MM, SOBRA_MM: SOBRA_MM, RISCO_FATOR: RISCO_FATOR, RANHURA_FATOR: RANHURA_FATOR, PONTA_MIN_MM: PONTA_MIN_MM,
    TAMBOR: TAMBOR, CANAL: CANAL, PINO: PINO,
    forma: forma, ehPainel: ehPainel, ehCostela: ehCostela, arcoDesenvolvido: arcoDesenvolvido, trechos: trechos, canais: canais,
    alturasMinifix: alturasMinifix, larguraMaxPainel: larguraMaxPainel, limiteEixo: limiteEixo,
    geometriaPainel: geometriaPainel, geometriaCostela: geometriaCostela
  };
})(typeof window !== 'undefined' ? window : globalThis);
