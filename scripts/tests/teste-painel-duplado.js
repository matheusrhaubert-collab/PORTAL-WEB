/* Bancada do PAINEL 1 1/2" DUPLADO (2026-12-04, migration 385).
 * `node scripts/tests/teste-painel-duplado.js`
 * Preço = 2 × chapa (+20 mm nos 2 sentidos) + fita larga 4L da cor + duplagem;
 * espessura = 2*E; breakdown leva duplado (o lote vira peça final 39 mm). */
const fs = require('fs'), vm = require('vm'), path = require('path');
const R = path.join(__dirname, '..', '..');
const g = { console }; g.window = g; vm.createContext(g);
vm.runInContext(fs.readFileSync(path.join(R, 'js/pricing.js'), 'utf8'), g, { filename: 'pricing.js' });
const P = vm.runInContext('Pricing', g);
let falhas = 0;
const ok = (n, c, d) => { console.log((c ? '  OK   ' : '  FALHA') + '  ' + n + (d !== undefined ? '  [' + d + ']' : '')); if (!c) falhas++; };
const near = (a, b) => Math.abs(a - b) < 1e-6;
const ROLE = 'r1';
const cor = { id: 'c1', name: 'White Classic', sheet_price_per_m2: 10, edge_price_per_linear_m: 0.75, edge_wide_price_per_linear_m: 2 };
const base = { reference: 'Painel', quantity: 1, color_role_id: ROLE, width_formula: 'W', height_formula: 'E', depth_formula: 'D',
  area_m2_formula: '0', edge_band_linear_m_formula: '0', edge_banding: 4, area_auto: true, labor_por_processo: true, fura: false, origin: 'fabricacao', position_role: 'free' };
const p34 = Object.assign({}, base, { id: 'a' });
const p112 = Object.assign({}, base, { id: 'b', reference: 'Painel 1 1/2', height_formula: '2*E', duplado: true });
P.setProcessLabor({ corte_peca: 1, corte_m2: 0, fita_passada: 0, fita_metro: 0, duplagem_peca: 5, duplagem_m2: 3 });
const dims = { W: 1000, H: 39, D: 500 };
const r34 = P.calculateAssembly([p34], dims, { [ROLE]: cor }).breakdown[0];
const r = P.calculateAssembly([p112], dims, { [ROLE]: cor }).breakdown[0];
ok('espessura 2*E = 39', r.height_mm === 39, r.height_mm);
ok('3/4 continua igual (chapa 0,5 m² × 10)', near(r34.sheet_cost, 5), r34.sheet_cost);
ok('duplado: chapa = 2 × 1,020 × 0,520 × 10', near(r.sheet_cost, 2 * 1.02 * 0.52 * 10), r.sheet_cost);
ok('duplado: fita 4L com o preço da fita larga (3 m × 2)', near(r.edge_cost, 3 * 2), r.edge_cost);
ok('3/4: fita normal (3 m × 0,75)', near(r34.edge_cost, 3 * 0.75), r34.edge_cost);
ok('duplagem = 5 + 3 × 0,5 m²', near(r.duplagem_cost, 6.5), r.duplagem_cost);
ok('mão de obra = corte 1 + duplagem 6,5', near(r.labor_cost, 7.5), r.labor_cost);
ok('breakdown marca duplado', r.duplado === true && r34.duplado === undefined);
const sem = P.calculateAssembly([p112], dims, { [ROLE]: Object.assign({}, cor, { edge_wide_price_per_linear_m: null }) }).breakdown[0];
ok('cor sem preço de fita larga = fita normal + aviso', near(sem.edge_cost, 3 * 0.75) && sem.duplado_fita_sem_preco === true);
ok('sobra exportada = 20', P.DUPLADO_SOBRA_MM === 20);
console.log(falhas ? '\n' + falhas + ' FALHA(S)' : '\nTudo OK');
process.exit(falhas ? 1 : 0);
