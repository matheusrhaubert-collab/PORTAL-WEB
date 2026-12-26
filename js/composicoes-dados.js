// ==========================================================================
// COMPOSIÇÕES PRONTAS — RECEITAS (2026-12-25/26, ver portal-83-composicoes.js)
// ==========================================================================
// Cada composição é uma RECEITA em mm: que módulo do catálogo, onde, medida,
// cor, interior, LED. O portal-83 monta com os módulos de hoje do banco, então
// mudou o cadastro/preço de um módulo, a composição acompanha.
//
// Peça: { m, x, y, w, h, d, z, c, t, led, fx, n, vid }
//   m   módulo (apelido em MOD do portal-83, ou nome do catálogo)
//   x/y esquerda e chão; z = distância da parede (à frente do painel)
//   c   [cor da caixa/painel, cor da frente]; n = cor do fundo do nicho
//   t   interior do Construtor: a eixo · s separador · k vãos · z mm · c conteúdo
//       · q quantidade · f frente (DR gaveta, PG porta, PF prateleira fixa,
//       PR regulável, CB cabide, LD lateral divisória, PX painel fixo)
//   led [peça, face, posição, sentido, margem]
//   fx  { w:1 } não alarga · { h:1 } não sobe · { livre:1 } solta por cima do painel
//
// REGRAS DO MATT nas receitas: ponta de base/torre SEMPRE com painel lateral
// tamponando (caixa + 1", cobre a frente e a gola); ripado até 900 mm por peça;
// painel com um lado até 1100 (sem taxa de oversize); vanity 21" com caixa
// branca e cor só nas frentes, rodapé e laterais.
// ==========================================================================
(function () {
  const OAK = 'Honey Carini', WAL = 'Natural Carini', CAS = 'Cashemere', WHI = 'White Classic', FOG = 'Fog Grey', GRA = 'Diamond', SBE = 'soft beige', BLK = 'Black';
  const E = 19.5;
  const H1 = { h: 1 }, W1 = { w: 1 }, WH = { w: 1, h: 1 }, LV = { livre: 1 };
  const LB = [['bottom', 'under', 60]];                       // embaixo da caixa
  const LP = [['free', 'under', 60], ['top', 'under', 60]];   // embaixo de painel/prateleira
  const LN = [['top', 'under', 40], ['prat', 'under', 40]];   // em cada vão do nicho
  const LN6 = [['top', 'under', 60], ['prat', 'under', 60]];
  const vaos = (n) => Array.from({ length: n }, () => ({}));
  const reg = (n, f) => Object.assign({ a: 'y', s: 'PR', k: vaos(n) }, f ? { f } : {});
  const fix = (n, f) => Object.assign({ a: 'y', s: 'PF', k: vaos(n) }, f ? { f } : {});
  // n módulos iguais lado a lado
  const fila = (x, W, n, o) => Array.from({ length: n }, (_, k) => Object.assign({}, o, { x: x + k * W / n, w: W / n }));
  const tampo = (x, W, y, d, c, fx, led) => ({ m: 'h', x, y, w: W, h: E, d, c: [c], fx: fx || H1, led });
  const ripa = (x, W, y, h, c, fx) => fila(x, W, Math.ceil(W / 900 - 1e-6), { m: 'ripado', y, h, c: [c], fx });
  const liso = (x, W, y, h, c, n, fx) => fila(x, W, n, { m: 'liso', y, h, c: [c], fx });
  const gav = (x, W, n, y, h, d, q, c, pe, led) => fila(x, W, n, { m: pe ? 'gola_pe' : 'gola', y, h, d, t: { c: 'DR', q }, c: [c, c], fx: H1, led });
  const porta = (x, W, n, h, d, c, fx) => fila(x, W, n, { m: 'gola_pe', y: 0, h, d, t: reg(2, 'PG'), c: [c, c], fx: fx || H1 });
  const aereo = (x, W, n, y, h, d, c) => fila(x, W, n, { m: 'caixa', y, h, d, t: reg(2, 'PG'), c: [c, c], fx: H1 });
  const torre = (x, w, h, d, c, casaco) => ({ m: 'caixa_pe', x, y: 0, w, h, d, c: [c, c], fx: W1, t: casaco ? { a: 'y', s: 'PF', k: [{ c: 'CB', z: 1700 }, {}], f: 'PG' } : reg(5, 'PG') });
  const nicho = (x, y, w, h, d, n, c, o) => Object.assign({ m: 'caixa', x, y, w, h, d, c: [c, c], fx: W1, t: fix(n), led: LN }, o || {});
  const prat = (x, y, w, d, z, c, fx) => ({ m: 'prat', x, y, w, h: 39, d, z, c: [c], led: LP, fx: fx || LV });
  const dec = (m, x, y, z, w, h) => ({ m, x, y, z: z || 0, w, h, fx: LV });
  const lat = (x, y, h, d, c, sobe) => ({ m: 'v', x, y, w: E, h, d: d + 25, c: [c], fx: sobe ? W1 : WH });
  // painel lateral tamponando as pontas; o tampo que chega na ponta passa por cima do painel
  function tampona(L, specs) {
    const corpo = L.filter((p) => !(p.fx && p.fx.livre));
    const x0 = Math.min(...corpo.map((p) => p.x)), x1 = Math.max(...corpo.map((p) => p.x + p.w));
    specs.forEach(([lados, y, h, d, c, inteira]) => lados.split('').forEach((l) => {
      L.push(lat(l === 'L' ? x0 - E : x1, y, h, d, c, inteira));
      if (inteira) return;
      L.filter((p) => p.m === 'h' && Math.abs(p.y - (y + h)) < 1).forEach((p) => {
        if (l === 'L' && Math.abs(p.x - x0) < 1) { p.x -= E; p.w += E; } else if (l === 'R' && Math.abs(p.x + p.w - x1) < 1) p.w += E;
      });
    }));
    const m = Math.min(...L.filter((p) => !(p.fx && p.fx.livre)).map((p) => p.x));
    L.forEach((p) => { p.x -= m; });
    return L;
  }
  const R = [];
  const nova = (id, fam, name, monta, bancada) => R.push({ id, fam, name, thumb: 'assets/composicoes/' + id.toLowerCase() + '.jpg?v=2', monta, bancada });
  const LIV = 'Living Rooms', HAL = 'Hall Entrance', DIN = 'Dining Rooms', VAN = 'Vanities';

  // ------------------------------------------------------------ PAINEL DE TV
  nova('TV-01', LIV, 'Halo Oak', () => tampona([
    ...gav(0, 3658, 4, 203, 337, 406, 1, WAL, 0, LB), tampo(0, 1829, 540, 431, WAL), tampo(1829, 1829, 540, 431, WAL),
    ...ripa(0, 900, 559.5, 1878.5, OAK), ...liso(900, 2758, 559.5, 1878.5, CAS, 3),
    // quadro da TV solto da parede, com LED atrás (2 réguas dão a distância)
    { m: 'regua', x: 1400, y: 912, w: 20, h: 792, d: 76, z: 40, c: [WAL], fx: LV }, { m: 'regua', x: 2500, y: 912, w: 20, h: 792, d: 76, z: 40, c: [WAL], fx: LV },
    { m: 'hp', x: 1070, y: 762, w: 1778, h: 1092, d: E, z: 116, c: [WAL], fx: LV, led: [['maior', 'B', 60, 'h', 90], ['maior', 'B', 1015, 'h', 90], ['maior', 'B', 60, 'v', 90], ['maior', 'B', 1700, 'v', 90]] },
    prat(3060, 930, 540, 254, 40, WAL), prat(3060, 1330, 540, 254, 40, WAL), prat(3060, 1730, 540, 254, 40, WAL),
    dec('TV 65 Wall Mounted Mountains', 1235, 894, 136), dec('Books Row', 3100, 969, 80), dec('Eucalyptus Vase', 150, 559.5, 60)
  ], [['LR', 203, 337, 406, WAL]]));
  nova('TV-02', LIV, 'Twin Towers', () => tampona([
    ...porta(0, 610, 1, 590, 457, WHI, WH), ...gav(610, 2590, 3, 0, 590, 457, 1, WHI, 1), ...porta(3200, 610, 1, 590, 457, WHI, WH),
    tampo(0, 610, 590, 482, WAL, WH), tampo(610, 2590, 590, 482, WAL), tampo(3200, 610, 590, 482, WAL, WH),
    nicho(0, 609.5, 610, 1828.5, 356, 4, WHI, { n: WAL }), nicho(3200, 609.5, 610, 1828.5, 356, 4, WHI, { n: WAL }),
    ...ripa(610, 2590, 609.5, 1789.5, WAL), prat(610, 2399, 2590, 180, 0, WHI, H1),
    dec('TV 75 Wall Mounted', 1069, 1000, 60), dec('Vase Trio', 2700, 609.5, 150)
  ], [['LR', 0, 590, 457, WHI]]));
  nova('TV-03', LIV, 'Fireplace Gallery', () => {
    const s = 1067, c = 1828, x = s, H = 2591, L = [];
    [0, s + c].forEach((sx) => L.push(...porta(sx, s, 1, 742.5, 406, WHI), tampo(sx, s, 742.5, 431, OAK), nicho(sx, 762, s, H - 762, 330, 4, WHI, { n: OAK, fx: {} })));
    L.push({ m: 'v', x, y: 0, w: E, h: H, d: 508, c: [GRA], fx: W1 }, { m: 'v', x: x + c - E, y: 0, w: E, h: H, d: 508, c: [GRA], fx: W1 },
      { m: 'hp', x: x + E, y: 0, w: c - 39, h: 330, d: E, z: 488.5, c: [GRA], fx: WH }, { m: 'h', x: x + E, y: 330, w: c - 39, h: E, d: 508, c: [GRA], fx: WH },
      { m: 'hp', x: x + E, y: 349.5, w: c - 39, h: 400.5, d: E, z: 120, c: [BLK], fx: WH }, { m: 'prat', x: x + E, y: 750, w: c - 39, h: 39, d: 548, c: [GRA], fx: WH },
      ...fila(x + E, c - 39, 2, { m: 'vp', y: 789, h: H - 789, d: E, z: 488.5, c: [GRA], fx: W1 }), { m: 'h', x: x + E, y: H - E, w: c - 39, h: E, d: 488, c: [GRA], fx: WH },
      dec('TV 65 Wall Mounted Mountains', x + 190, 1050, 508));
    return tampona(L, [['LR', 0, 742.5, 406, WHI]]);
  });
  nova('TV-04', LIV, 'Slim Line', () => tampona([
    ...gav(0, 2134, 2, 254, 285.5, 356, 1, OAK, 0, LB), tampo(0, 2134, 539.5, 381, OAK),
    { m: 'liso', x: 0, y: 559, w: 838.5, h: 1879, c: [FOG], led: [['maior', 'A', 60, 'v']] }, { m: 'liso', x: 838.5, y: 559, w: 838.5, h: 1879, c: [FOG], led: [['maior', 'A', 760, 'v']] },
    ...ripa(1677, 457, 559, 1879, OAK, W1), prat(0, 2080, 1677, 229, 40, OAK, H1),
    dec('TV 55 Wall Mounted', 224, 950, 40), dec('Small Plant 3', 1300, 2119, 60), dec('Eucalyptus Vase', 1760, 559, 60)
  ], [['LR', 254, 285.5, 356, OAK]]));
  nova('TV-05', LIV, 'Full Storage Wall', () => tampona([
    torre(0, 914, 2591, 457, CAS), torre(3352, 914, 2591, 457, CAS), ...gav(914, 2438, 3, 0, 590, 457, 1, CAS, 1), tampo(914, 2438, 590, 482, OAK),
    ...ripa(914, 2438, 609.5, 1454, OAK), tampo(914, 2438, 2063.5, 432, OAK, H1, LP), ...aereo(914, 2438, 3, 2083, 508, 406, CAS),
    dec('TV 75 Wall Mounted', 1298, 870, 60), dec('Vase Trio', 1000, 609.5, 150)
  ], [['LR', 0, 2591, 457, CAS, 1]]));
  nova('TV-06', LIV, 'Offset', () => tampona([
    torre(0, 610, 2438, 457, GRA), ...gav(610, 3048, 3, 0, 539, 457, 1, GRA, 1), tampo(610, 406, 539, 482, WAL, WH), tampo(1016, 2642, 539, 482, WAL),
    nicho(610, 558.5, 406, 1879.5, 406, 5, WAL), ...liso(1016, 2642, 558.5, 1523.5, SBE, 3),
    ...fila(1016, 2642, 3, { m: 'caixa', y: 2082, h: 356, d: 280, c: [WAL], fx: H1, led: [['top', 'under', 40]] }),
    dec('TV 65 Wall Mounted LED Backlight', 1591, 850, 40), dec('Eucalyptus Vase', 3300, 558.5, 120), dec('Books Row', 1150, 2101.5, 60)
  ], [['L', 0, 2438, 457, GRA, 1], ['R', 0, 539, 457, GRA]]));

  // ------------------------------------------------------------ HALL DE ENTRADA
  nova('EN-01', HAL, 'Drop Zone', () => tampona([
    torre(0, 559, 2286, 457, FOG, 1), ...gav(559, 1270, 2, 0, 450.5, 457, 1, FOG, 1), tampo(559, 1270, 450.5, 482, OAK),
    ...ripa(559, 1270, 470, 1288.5, OAK), tampo(559, 1270, 1758.5, 381, OAK, H1, LP), ...aereo(559, 1270, 2, 1778, 508, 356, FOG)
  ], [['L', 0, 2286, 457, FOG, 1], ['R', 0, 450.5, 457, FOG]]));
  nova('EN-02', HAL, 'Mirror Halo', () => tampona([
    ...gav(0, 1524, 2, 660, 234.5, 356, 1, WHI, 0, LB), tampo(0, 1524, 894.5, 381, WHI),
    ...[0, 1295].map((x) => ({ m: 'liso', x, y: 0, w: 229, h: 660, c: [WHI], fx: WH })), ...fila(229, 1066, 2, { m: 'ripado', y: 0, h: 660, c: [WAL], fx: H1 }),
    { m: 'liso', x: 0, y: 914, w: 229, h: 1524, c: [WHI], fx: W1, led: [['maior', 'A', 199, 'v']] }, { m: 'liso', x: 1295, y: 914, w: 229, h: 1524, c: [WHI], fx: W1, led: [['maior', 'A', 12, 'v']] },
    ...fila(229, 1066, 2, { m: 'ripado', y: 914, h: 1524, c: [WAL] }), dec('Round Mirror', 381, 1200, 60), dec('Eucalyptus Vase', 160, 914, 60)
  ], [['LR', 660, 234.5, 356, WHI]]));
  nova('EN-03', HAL, 'Family Lockers', () => {
    const L = [], w = 686, n = 4;
    for (let k = 0; k < n; k++) {
      L.push({ m: 'caixa_pe', x: k * w, y: 0, w, h: 450.5, d: 457, t: { c: 'DR', q: 1 }, c: [WHI, WHI], fx: H1 },
        { m: 'caixa', x: k * w, y: 470, w, h: 1460, d: 406, c: [WHI], n: OAK, led: [['top', 'under', 60]] },
        { m: 'caixa', x: k * w, y: 1930, w, h: 508, d: 457, t: reg(2, 'PG'), c: [WHI, WHI], fx: H1 });
    }
    L.push(tampo(0, 2 * w, 450.5, 482, OAK), tampo(2 * w, 2 * w, 450.5, 482, OAK), dec('Basket', 800, 470, 20));
    return tampona(L, [['LR', 0, 2438, 457, WHI, 1]]);
  });
  nova('EN-04', HAL, 'Foyer Suite', () => tampona([
    torre(0, 914, 2438, 457, GRA, 1), ...fila(914, 1270, 2, { m: 'caixa_pe', y: 0, h: 450.5, d: 457, c: [OAK], fx: H1, led: [['top', 'under', 60]] }), tampo(914, 1270, 450.5, 482, OAK),
    ...liso(914, 1270, 470, 1968, SBE, 2), nicho(2184, 0, 406, 2438, 457, 6, OAK, { m: 'caixa_pe' }), dec('Strap Mirror', 1244, 1000, 45), dec('Books Row', 2230, 900, 60)
  ], [['L', 0, 2438, 457, GRA, 1]]));

  // ------------------------------------------------------------ SALA DE JANTAR
  nova('DN-01', DIN, 'Slat Buffet', () => tampona([
    ...porta(0, 2438, 3, 856.5, 457, CAS), tampo(0, 2438, 856.5, 482, OAK), ...ripa(0, 2438, 876, 1562, OAK),
    prat(200, 1372, 1512, 254, 60, OAK, H1), prat(730, 1829, 1512, 254, 60, OAK, H1),
    dec('Vase Trio', 300, 1411, 80), dec('Books Row', 1300, 1868, 80), dec('Eucalyptus Vase', 250, 876, 120)
  ], [['LR', 0, 856.5, 457, CAS]]));
  nova('DN-02', DIN, 'Crystal Towers', () => {
    const L = [], H = 2540;
    [0, 2438].forEach((x) => L.push(...porta(x, 610, 1, 856.5, 457, WHI, WH), tampo(x, 610, 856.5, 482, WAL, WH), nicho(x, 876, 610, H - 876, 380, 4, WHI, { n: WAL, t: fix(4, 'PG'), vid: 1 })));
    L.push(...gav(610, 1828, 2, 0, 856.5, 457, 2, WHI, 1), tampo(610, 1828, 856.5, 482, WAL), ...liso(610, 1828, 876, 1410, SBE, 2),
      { m: 'caixa', x: 610, y: H - 254, w: 1828, h: 254, d: 305, c: [WAL, WAL], t: { f: 'PX' }, led: LB, fx: H1 }, dec('Art Abstract Gold', 1219, 1200, 45), dec('Eucalyptus Vase', 760, 876, 120));
    return tampona(L, [['LR', 0, 856.5, 457, WHI]]);
  });
  nova('DN-03', DIN, 'Dry Bar', () => tampona([
    ...porta(0, 1524, 2, 895, 457, WAL), ...gav(1524, 610, 1, 0, 895, 457, 3, WAL, 1).map((p) => Object.assign(p, { fx: WH })),
    tampo(0, 2134, 895, 482, BLK), tampo(2134, 610, 895, 482, BLK, WH), { m: 'v', x: 2724.5, y: 0, w: E, h: 895, d: 482, c: [WAL], fx: WH },   // vão de 24" pra adega
    ...liso(0, 2338, 914.5, 508, GRA, 3, H1), ...fila(0, 2338, 3, { m: 'caixa', y: 1422, h: 1016, d: 330, c: [BLK, BLK], t: fix(2, 'PG'), vid: 1, led: LN.concat(LB) }),
    nicho(2338, 914.5, 406, 1523.5, 356, 7, WAL, { t: { a: 'x', s: 'LD', k: [fix(7), fix(7)] } }), dec('Countertop Wine Rack', 900, 914.5, 80)
  ], [['L', 0, 895, 457, WAL]]));

  // ------------------------------------------------------------ BANHEIRO (pedra = bancada do portal, só decorativa)
  // Vanity suspensa: 24" a 27" de altura, senão o cano aparece embaixo (Matt, 26/12)
  const FH = 610, FY = 846 - FH;
  const lv = (x, y, h, c, sobe) => lat(x, y, h, 533, c, sobe);
  const vb = (m, x, y, w, h, c, caixa, led) => ({ m, x, y, w, h, d: 533, c: [caixa || WHI, c], fx: H1, led });
  const nichoV = (x, c) => ({ m: 'caixa', x, y: FY, w: 457, h: FH, d: 558, c: [c], t: fix(2), fx: WH, led: LN6 });
  nova('BA-01', VAN, 'Bath 36" · 1 Sink', () => [lv(0, 0, 846, OAK), vb('Custom Vanity Sink', E, 0, 914, 846, OAK),
    { m: 'filler', x: 933.5, y: 0, w: 76, h: 846, d: E, z: 533, c: [OAK], fx: WH }, dec('LED Bathroom Mirror', 87, 1080, 0, 780, 760), dec('Bathroom Counter Set', 90, 876, 40)], 'cambria-brittanicca');
  nova('BA-02', VAN, 'Bath 48" · 1 Sink + Drawers', () => [lv(0, 0, 846, CAS), vb('Custom Vanity 3 Drawers', E, 0, 457, 846, CAS), vb('Custom Vanity Sink', 476.5, 0, 762, 846, CAS), lv(1238.5, 0, 846, CAS),
    dec('LED Bathroom Mirror', 129, 1080, 0, 1000, 760), dec('Vanity Tray', 90, 876, 80)], 'silestone-calacatta-gold');
  nova('BA-03', VAN, 'Floating 36" · 1 Sink', () => [lv(0, FY, FH, WAL), vb('Floating Vanity Sink', E, FY, 914, FH, WAL, WAL, LB), lv(933.5, FY, FH, WAL),
    dec('Round Mirror', 95.5, 1080, 0), dec('Tulip Vase', 60, 876, 120)], 'silestone-miami-white');
  nova('BA-04', VAN, 'Floating 54" · 1 Sink + Open Niche', () => [lv(0, FY, FH, OAK), vb('Floating Vanity Sink', E, FY, 914, FH, OAK, OAK, LB), nichoV(933.5, OAK),
    dec('LED Bathroom Mirror', 157, 1080, 0, 1076, 760), dec('Folded Towels', 1000, FY + 20, 120)], 'caesarstone-pure-white');
  nova('BA-05', VAN, 'Bath 48" · 1 Sink + Wall Cabinet', () => [lv(0, 0, 846, FOG), vb('Custom Vanity Sink', E, 0, 762, 846, FOG), vb('Custom Vanity 3 Drawers', 781.5, 0, 457, 846, FOG), lv(1238.5, 0, 846, FOG),
    lat(762, 1296, 1067, 305, FOG), { m: 'caixa', x: 781.5, y: 1296, w: 457, h: 1067, d: 305, c: [WHI, FOG], t: reg(3, 'PG'), fx: WH, led: LB }, lat(1238.5, 1296, 1067, 305, FOG),
    dec('LED Bathroom Mirror', 50, 1180, 0, 680, 800), dec('Bathroom Counter Set', 900, 876, 60)], 'msi-carrara-morro');
  nova('BA-06', VAN, 'Master 80" · 2 Sinks + Drawers', () => [lv(0, 0, 846, WAL), vb('Custom Vanity Sink', E, 0, 762, 846, WAL), vb('Custom Vanity 3 Drawers', 781.5, 0, 457, 846, WAL), vb('Custom Vanity Sink', 1238.5, 0, 762, 846, WAL), lv(2000.5, 0, 846, WAL),
    dec('Pill Mirror', 172, 1060, 0), dec('Pill Mirror', 1391, 1060, 0), dec('Vase Trio', 800, 876, 100)], 'silestone-et-statuario');
  nova('BA-07', VAN, 'Floating Master 86" · 2 Sinks + Open Niche', () => [lv(0, FY, FH, OAK), vb('Floating Vanity Sink', E, FY, 838, FH, OAK, OAK, LB), nichoV(857.5, OAK), vb('Floating Vanity Sink', 1314.5, FY, 838, FH, OAK, OAK, LB), lv(2152.5, FY, FH, OAK),
    dec('LED Bathroom Mirror', 60, 1080, 0, 757, 760), dec('LED Bathroom Mirror', 1355, 1080, 0, 757, 760), dec('Folded Towels', 930, FY + 20, 120)], 'cambria-brittanicca-gold');
  nova('BA-08', VAN, 'Master 93" · 2 Sinks + Linen Tower', () => [lv(0, 0, 846, GRA), vb('Custom Vanity Sink', E, 0, 914, 846, GRA), lv(933.5, 0, 2286, GRA, 1),
    { m: 'caixa_pe', x: 953, y: 0, w: 457, h: 2286, d: 533, c: [WHI, GRA], fx: W1, t: reg(5, 'PG') }, lv(1410, 0, 2286, GRA, 1), vb('Custom Vanity Sink', 1429.5, 0, 914, 846, GRA), lv(2343.5, 0, 846, GRA),
    dec('LED Bathroom Mirror', 90, 1080, 0, 780, 760), dec('LED Bathroom Mirror', 1500, 1080, 0, 780, 760)], 'caesarstone-statuario-maximus');

  window.LEGNO_COMPOSICOES = R;
})();
