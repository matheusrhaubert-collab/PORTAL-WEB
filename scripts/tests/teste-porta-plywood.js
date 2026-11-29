// Bancada (28/11): porta/frente externa do Construtor NÃO cresce ao trocar o casco de 19,5 (EGGER) pra plywood 18.
// node scripts/tests/teste-porta-plywood.js
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const R = path.join(__dirname, '..', '..');
const g = { console }; vm.createContext(g);
vm.runInContext(fs.readFileSync(path.join(R, 'js/layout-engine.js'), 'utf8') + '\n;this.LayoutEngine=LayoutEngine;', g);
const LE = g.LayoutEngine;
let falhas = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) falhas++; };
const cat = {
  porta: { id: 'porta', name: 'Porta Giro Externa', role: 'front', door_position: 'externa', door_mechanism: 'porta_giro', params: { lado: 'left', sobrepoe: true } },
  prat: { id: 'prat', name: 'Base Divisória', role: 'split', axis: 'y', espessura: null, params: {} },
  div: { id: 'div', name: 'Divisória', role: 'split', axis: 'x', espessura: null, params: {} },
  gav: { id: 'gav', name: 'Drawer', role: 'content', group_name: 'Drawers', params: {} },
  porta_int: { id: 'porta_int', name: 'Porta Giro Interna', role: 'front', door_position: 'interna', door_mechanism: 'porta_giro', params: { lado: 'left' } },
  gav_int: { id: 'gav_int', slug: 'gaveta_interna', name: 'Gaveta Interna', role: 'content', group_name: 'Drawers', params: { interna: true } },
  frente_gaveta_interna: { id: 'frente_gaveta_interna', slug: 'frente_gaveta_interna', name: 'Frente de Gaveta Interna', role: 'front', params: {} },
  frente_gaveta_externa: { id: 'frente_gaveta_externa', slug: 'frente_gaveta_externa', name: 'Frente de Gaveta Externa', role: 'front', door_position: 'externa', params: { sobrepoe: true } }
};
// módulo 800 × 900 × 560, toe 114: zona = casco por dentro
const zonaDe = (E) => ({ x: E, y: 114 + E, z: E, w: 800 - 2 * E, h: 900 - 114 - 2 * E, d: 560 - 2 * E, temFundo: true });
const opts = (E) => ({ catalogo: cat, espessura: 19.5, espessuraCasco: E, folgaDobradica: 2, temFundo: true });
const fr = (b) => b.pieces.filter((p) => p.kind === 'front').sort((a, c) => (a.y - c.y) || (a.x - c.x));
const igual = (a, b) => a.length === b.length && a.every((p, i) => ['x', 'y', 'w', 'h'].every((k) => Math.abs(p[k] - b[i][k]) < 0.01));
const casos = {
  'porta na raiz': () => LE.newVoid({ fronts: [{ acc: 'porta', params: {}, from: null, to: null }] }),
  'porta em cima + porta embaixo (prateleira)': () => { const r = LE.newVoid(); r.splitAxis = 'y'; r.splitAcc = 'prat';
    r.children = [LE.newVoid({ fronts: [{ acc: 'porta', params: {} }] }), LE.newVoid({ fronts: [{ acc: 'porta', params: {} }] })]; return r; },
  '2 portas lado a lado (divisória)': () => { const r = LE.newVoid(); r.splitAxis = 'x'; r.splitAcc = 'div';
    r.children = [LE.newVoid({ fronts: [{ acc: 'porta', params: {} }] }), LE.newVoid({ fronts: [{ acc: 'porta', params: { lado: 'right' } }] })]; return r; },
  '2 gavetas': () => LE.newVoid({ content: { acc: 'gav', params: { count: 2 } } }),
  'gaveta embaixo + porta em cima': () => { const r = LE.newVoid(); r.splitAxis = 'y'; r.splitAcc = 'prat';
    r.children = [LE.newVoid({ content: { acc: 'gav', params: { count: 1 } } }), LE.newVoid({ fronts: [{ acc: 'porta', params: {} }] })]; return r; },
  '3 gavetas': () => LE.newVoid({ content: { acc: 'gav', params: { count: 3 } } }),
  'gaveteiro à esquerda + porta à direita (divisória)': () => { const r = LE.newVoid(); r.splitAxis = 'x'; r.splitAcc = 'div';
    r.children = [LE.newVoid({ content: { acc: 'gav', params: { count: 3 } } }), LE.newVoid({ fronts: [{ acc: 'porta', params: { lado: 'right' } }] })]; return r; },
  '2 colunas de gavetas (divisória)': () => { const r = LE.newVoid(); r.splitAxis = 'x'; r.splitAcc = 'div';
    r.children = [LE.newVoid({ content: { acc: 'gav', params: { count: 2 } } }), LE.newVoid({ content: { acc: 'gav', params: { count: 2 } } })]; return r; },
  '3 vãos empilhados: gaveta / gaveta / porta': () => { const r = LE.newVoid(); r.splitAxis = 'y'; r.splitAcc = 'prat';
    r.children = [LE.newVoid({ content: { acc: 'gav', params: { count: 1 } } }), LE.newVoid({ content: { acc: 'gav', params: { count: 1 } } }), LE.newVoid({ fronts: [{ acc: 'porta', params: {} }] })]; return r; },
  'porta interna': () => LE.newVoid({ fronts: [{ acc: 'porta_int', params: {} }] }),
  'gaveta interna atrás de porta': () => LE.newVoid({ content: { acc: 'gav_int', params: { count: 2 } }, fronts: [{ acc: 'porta', params: {} }] })
};
// O que tem que ficar igual: a folga até a borda do casco e entre as frentes
// (a divisória do meio também vira 18, então cada vão muda 1,5 mm — normal).
const folgas = (l) => {
  const xs = [...new Set(l.map((p) => p.y))].length; // só p/ log
  const out = [];
  const minX = Math.min(...l.map((p) => p.x)), maxX = Math.max(...l.map((p) => p.x + p.w));
  const minY = Math.min(...l.map((p) => p.y)), maxY = Math.max(...l.map((p) => p.y + p.h));
  out.push(+minX.toFixed(1), +(800 - maxX).toFixed(1), +minY.toFixed(1), +(900 - maxY).toFixed(1));
  for (const a of l) for (const b of l) {
    if (a === b) continue;
    const sobY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y), sobX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    if (sobY > 50 && b.x >= a.x + a.w - 0.01) out.push(+(b.x - a.x - a.w).toFixed(1));
    if (sobX > 50 && b.y >= a.y + a.h - 0.01) out.push(+(b.y - a.y - a.h).toFixed(1));
  }
  return out.sort((a, b) => a - b).join(' ');
};
for (const [nome, mk] of Object.entries(casos)) {
  if (nome === 'porta interna') continue;   // embutida: conferida abaixo, pela face de DENTRO da lateral
  const a = fr(LE.build(mk(), zonaDe(19.5), opts(19.5))).filter((p) => p.w > 30);
  const b = fr(LE.build(mk(), zonaDe(18), opts(18))).filter((p) => p.w > 30);
  const fa = folgas(a), fb = folgas(b);
  ok(a.length > 0 && a.length === b.length && fa === fb, nome + ': mesmas folgas em 19,5 e 18 [' + fa + '] [' + fb + ']');
}
const p = fr(LE.build(casos['2 gavetas'](), zonaDe(19.5), opts(19.5)))[0];
ok(Math.abs(p.x - 2.5) < 0.6 && Math.abs(p.w - 795) < 0.6, 'casco 19,5 igual a antes (frente ' + p.x + ' / ' + p.w + ')');
{ // porta interna: 4 mm da face de dentro de cada lateral, nas duas chapas
  const d = (E) => { const l = fr(LE.build(casos['porta interna'](), zonaDe(E), opts(E))); return [Math.min(...l.map((p) => p.x)) - E, 800 - E - Math.max(...l.map((p) => p.x + p.w))]; };
  const a = d(19.5), b = d(18);
  ok(a.every((v, i) => Math.abs(v - b[i]) <= 0.51), 'porta interna: mesma folga até a face de dentro da lateral [' + a + '] [' + b + ']');
}
// Peças de dentro (caixote, frente de gaveta interna): distância até a face de dentro da lateral igual nas duas chapas
for (const nome of ['3 gavetas', 'gaveta interna atrás de porta']) {
  const dist = (E) => LE.build(casos[nome](), zonaDe(E), opts(E)).pieces.filter((p) => p.kind !== 'front' || /interna/i.test(p.label || ''))
    .filter((p) => p.w > 100 && p.x >= E - 1).map((p) => [p.x - E, 800 - E - p.x - p.w]).sort((m, n) => m[0] - n[0]);
  const a = dist(19.5), b = dist(18);
  ok(a.length === b.length && a.every((v, i) => Math.abs(v[0] - b[i][0]) <= 0.51 && Math.abs(v[1] - b[i][1]) <= 0.51), nome + ': peças de dentro com a mesma folga até a lateral [' + a + '] [' + b + ']');
}
console.log(falhas ? falhas + ' falha(s)' : 'tudo certo'); process.exit(falhas ? 1 : 0);
