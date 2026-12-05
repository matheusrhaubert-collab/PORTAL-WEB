/* Bancada da migration 387 — prateleira de vidro (vidro 1/4" + 4 suportes cromados).
 * `node scripts/tests/teste-prateleira-vidro.js`
 */
const fs = require('fs'), vm = require('vm'), path = require('path');
const R = path.join(__dirname, '..', '..');
const g = { console, supabaseClient: null };
g.window = g; vm.createContext(g);
const load = (f, extra) => vm.runInContext(fs.readFileSync(path.join(R, f), 'utf8') + (extra || ''), g, { filename: f });
load('js/pricing.js'); load('js/layout-engine.js', '\n;this.LayoutEngine=LayoutEngine;');
load('js/module-pieces.js', '\n;this.resolvePiecesForViewer=resolvePiecesForViewer;');
load('js/drilling.js');
const L = g.LayoutEngine, I = g.Drilling._internals;
let falhas = 0;
const ok = (n, c, d) => { console.log((c ? '  OK   ' : '  FALHA') + '  ' + n + (d !== undefined ? '  [' + d + ']' : '')); if (!c) falhas++; };

const W = 600, H = 900, D = 560, E = 19.5;
// catálogo mínimo: prateleira de vidro
const cat = { vid: { id: 'vid', name: 'Prateleira de vidro', slug: 'prat_vidro', role: 'split', axis: 'y', espessura: 6.35,
  params: { recuo_mm: 5, prateleira_vidro: true, vidro_folga_lateral_mm: 7 }, color_role_id: 'vidro',
  support_purchased_item_id: 'sup', support_purchased_item_qty: 4,
  componente: { id: 'vidro-comp', reference: 'Vidro porta de vidro', component_types: {} } } };
const root = { id: 'r', splitAxis: 'y', splitAcc: 'vid', children: [{ id: 'a' }, { id: 'b' }] };
const zona = { x: E, y: E, z: 0, w: W - 2 * E, h: H - 2 * E, d: D };
let built;
try { built = L.build(root, zona, { catalogo: cat, espessura: E, espessuraCasco: E }); } catch (e) { console.log('build falhou', e.message); }
const pecas = (built && (built.pieces || built)) || [];
const vidro = (Array.isArray(pecas) ? pecas : []).find((p) => p.kind === 'split');
ok('vidro existe', !!vidro);
if (vidro) {
  ok('vidro 7 mm mais estreito que o vão, centrado', Math.abs(vidro.w - (W - 2 * E - 7)) < 0.01 && Math.abs(vidro.x - (E + 3.5)) < 0.01, vidro.x + ' / ' + vidro.w);
  ok('espessura do vidro (6 a 6,35 — o motor arredonda o mm)', vidro.h >= 6 && vidro.h <= 6.35, vidro.h);
  const rows = L.toPieceRows([vidro], cat);
  const r0 = rows[0] || {};
  ok('linha: prateleira_vidro + kit de 4 suportes', r0.prateleira_vidro === true && r0.support_purchased_item_id === 'sup' && r0.support_purchased_item_qty === 4, JSON.stringify({ v: r0.prateleira_vidro, s: r0.support_purchased_item_id, q: r0.support_purchased_item_qty }));
}
// furação: casco + vidro (peça resolvida direto)
const peca = (id, ref, w, h, d, x, y, z, extra) => Object.assign({ id, piece_id: id, reference: ref, quantity: 1, is_module: false, origin: 'fabricacao',
  position_role: 'free', color_role_id: 'caixa', component_id: 'flat2c', width_formula: String(w), height_formula: String(h), depth_formula: String(d),
  offset_x_formula: String(x), offset_y_formula: String(y), offset_z_formula: String(z), area_m2_formula: 'w*h/1000000', edge_band_linear_m_formula: '0',
  labor_cost_per_unit: 0 }, extra || {});
const casco = [peca('le', 'Lateral esq', E, H, D, 0, 0, 0), peca('ld', 'Lateral dir', E, H, D, W - E, 0, 0),
  peca('ba', 'Base', W - 2 * E, E, D, E, 0, 0), peca('to', 'Topo', W - 2 * E, E, D, E, H - E, 0)];
const vid = peca('v1', 'Prateleira de vidro', W - 2 * E - 7, 6.35, D - 5, E + 3.5, 420, 0, { prateleira_vidro: true, vidro_folga_mm: 7, component_id: 'vidro-comp', color_role_id: 'vidro' });
const cores = { caixa: { id: 'cx', sheet_price_per_m2: 10, edge_price_per_linear_m: 0, thickness_mm: 19.5 }, vidro: { id: 'vi', sheet_price_per_m2: 0, edge_price_per_linear_m: 0, thickness_mm: 0 } };
const config = { settings: { touch_tolerance_mm: 5, shelf_enabled: true }, holesByPattern: {},
  drillingsByComponent: { 'vidro-comp': [{ face: 'face', diameter_mm: 8, depth_formula: '10', x_formula: '50', y_formula: '50', repeat_count_formula: '1' }] } };
const parts = g.resolvePiecesForViewer(casco.concat([vid]), { W, H, D }, cores, {}, {}, {});
ok('resolvedor passa prateleira_vidro', parts.some((p) => p.prateleira_vidro));
const store = new Map();
I.collectAssembly(store, parts, W, H, D, config);
let noVidro = 0, sup = [];
store.forEach((holes, part) => {
  if (part.prateleira_vidro) noVidro += holes.length;
  holes.filter((h) => h.tipo === 'suporte_prateleira_vidro').forEach((h) => sup.push({ ref: part.reference, d: h.diameter }));
});
ok('vidro sem furo nenhum', noVidro === 0, noVidro);
ok('4 furos Ø5 de suporte (2 por lateral)', sup.length === 4 && sup.every((h) => Number(h.d) === 5)
  && sup.filter((h) => /esq/.test(h.ref)).length === 2 && sup.filter((h) => /dir/.test(h.ref)).length === 2, JSON.stringify(sup));
console.log(falhas ? '\n' + falhas + ' FALHA(S)' : '\nTudo OK');
