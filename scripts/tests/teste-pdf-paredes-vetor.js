// Bancada das PAREDES EXATAS do PDF (js/pdf-paredes-vetor.js, 2026-11-29).
// Sem argumento: só as partes puras (cotas e troca das paredes da IA).
// Com PDF:  node scripts/tests/teste-pdf-paredes-vetor.js <arquivo.pdf> [página] [medidas esperadas em pol, vírgula]
//   ex.:   node scripts/tests/teste-pdf-paredes-vetor.js Drawings.pdf 12 61.25,60,45.75,30.25,15.5,29.75
// O modo PDF precisa de: npm i pdfjs-dist@3.11.174 (mesma versão do portal.html).
const path = require('path');
const V = require(path.join(__dirname, '../../js/pdf-paredes-vetor.js'));
let falhas = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) falhas++; };

console.log('cotas');
[["5' 1-1/4\"", 61.25], ["2' 5-3/4\"", 29.75], ["5'", 60], ["3' 9-3/4\"", 45.75], ['45 3/4"', 45.75], ["12' 1-1/2\"", 145.5], ['111-5/8 Ceiling', null], ['abc', null]]
  .forEach(([s, v]) => ok(V.parseCota(s) === v, JSON.stringify(s) + ' → ' + V.parseCota(s)));

console.log('troca das paredes (leitura ESPELHADA da IA na Pantry)');
const mm = (p) => Math.round(p * 25.4);
const fixo = {
  ceiling_mm: 2835,
  walls: [[61.25, 90, [1, 0]], [60, 90, [0, 1]], [45.75, 90, [-1, 0]], [30.25, 270, [0, -1]], [15.5, 90, [-1, 0]], [29.75, 90, [0, -1]]]
    .map(([p, a, d]) => ({ length_mm: mm(p), angle_to_next_deg: a, dir: d })),
  openings: [{ wall_index: 2, type: 'door', x_mm: 409, width_mm: 628, height_mm: 2032, sill_mm: 0 }]
};
const room = {
  ceiling_mm: 2438,
  walls: [60, 61.25, 29.75, 15.5, 30.25, 45.75].map((p) => ({ length_mm: mm(p), angle_to_next_deg: 90 })),
  openings: [{ wall_index: 5, type: 'window', x_mm: 0, width_mm: 600 }],
  volumes: [{ wall_index: 0, x_mm: 0, width_mm: 300 }, { wall_index: 1, x_mm: 100, width_mm: 600 }]
};
const r = V.aplicaNaLeitura(room, fixo);
ok(r.modo === 'invertida', 'percebeu a ordem invertida (' + r.modo + ')');
ok(room.volumes[0].wall_index === 1 && room.volumes[1].wall_index === 0, 'volumes foram pras paredes certas');
ok(room.volumes[0].x_mm === mm(60) - 300, 'x espelhado na parede (' + room.volumes[0].x_mm + ')');
ok(room.walls.map((w) => w.length_mm).join() === fixo.walls.map((w) => w.length_mm).join(), 'paredes = as do desenho');
ok(room.openings.length === 1 && room.openings[0].type === 'door' && room.openings[0].wall_index === 2, 'porta do desenho (a janela inventada saiu)');
ok(room.ceiling_mm === 2835, 'pé-direito do desenho');
ok(V.descricao(fixo).length < 700, 'descrição cabe nas observações da função');

(async () => {
  const arq = process.argv[2];
  if (arq) {
    let pdfjs;
    try { pdfjs = require('pdfjs-dist/legacy/build/pdf.js'); } catch (e) { console.log('pdfjs-dist não instalado: npm i pdfjs-dist@3.11.174'); process.exit(1); }
    const doc = await pdfjs.getDocument({ data: new Uint8Array(require('fs').readFileSync(arq)), verbosity: 0 }).promise;
    const pags = process.argv[3] ? [Number(process.argv[3])] : [...Array(doc.numPages).keys()].map((i) => i + 1);
    for (const n of pags) {
      const rv = V.monta(await V.extrai(await doc.getPage(n), pdfjs));
      if (!rv.ok) { console.log('página ' + n + ': ' + rv.motivo); continue; }
      console.log('página ' + n + ': ' + rv.walls.map((w) => (w.length_mm / 25.4).toFixed(2) + '"/' + w.angle_to_next_deg + '°').join('  ') +
        (rv.ceiling_mm ? '  teto ' + rv.ceiling_mm : '') + '  ' + rv.openings.map((o) => o.type + '@' + o.wall_index + ' ' + o.width_mm + 'mm').join(', '));
      if (process.argv[4]) {
        const esp = process.argv[4].split(',').map(Number);
        ok(esp.length === rv.walls.length && esp.every((p, i) => Math.abs(rv.walls[i].length_mm - p * 25.4) <= 1.5), 'medidas = ' + process.argv[4]);
      }
    }
  }
  console.log(falhas ? falhas + ' falha(s)' : 'tudo certo');
  process.exit(falhas ? 1 : 0);
})();
