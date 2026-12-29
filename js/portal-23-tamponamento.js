// ============================================================
// Tamponamento — painéis em volta do módulo ou do grupo selecionado
// ============================================================
// Pedido do Matt (2026-10-14): "quero mais uma nova ferramenta aqui que
// funciona ou pro modulo ou pro grupo de modulos selecionados. a funcao e
// tamponamento. abre uma tela visao 2d paralela frontal do modulo ou grupo.
// e quando clico dos lados (fora do movel) ele insere um tamponamento
// (painel vertical) buscando a altura e profundidade do movel, profundidade
// do movel + 25mm. pode ser colocado um tamponamento (painel horizontal)
// esse quando e superior ou inferior deve ter 1mm a mais pra cada lado, uma
// coisa importante - se tiver painel lateral inserido o tampo inferior e
// superior devem cobrir esse painel lateral."
//
// Painéis = módulos de catálogo já existentes (família Panels, categoria
// 3/4): "Painel 3/4 · Vertical" (lateral; espessura na LARGURA) e
// "Painel 3/4 · Horizontal" (superior/inferior; espessura na ALTURA).
// Cada painel entra como um slot comum (preço, plano de corte, cor, arrasta).
//
// Referencial: tudo é calculado no "plano frontal" do conjunto —
//   · parede: a = x_mm ao longo da parede, y = altura do chão;
//   · ilha (piso): a = projeção no eixo X LOCAL do módulo (mesmo giro).
// Os painéis que já existem são achados pela GEOMETRIA (encostados no
// conjunto, ±3 mm), não por marcação — funciona igual depois de salvar e
// reabrir o projeto, e se a pessoa mover um painel pra longe ele deixa de
// contar.
//
// Medidas:
//   · lateral: largura = espessura do painel; altura = altura do conjunto;
//     profundidade = profundidade do conjunto + 25 mm (costa alinhada com a
//     do móvel, sobra 25 na frente).
//   · superior/inferior: profundidade = profundidade + 25 (mesma das
//     laterais); largura = largura do conjunto + 1 mm de cada lado + a
//     espessura das laterais que existirem (o tampo COBRE a lateral).
//     Inserir/tirar lateral reajusta os tampos existentes.

// 4 OPÇÕES + EMENDA (2026-12-05, Matt: "em vez de dividir em 2, divide em 4
// opções... um gif mostrando com e sem... quando seleciono mais de um móvel e
// coloco um tamponamento em cima mas passa do tamanho da chapa, quero que faça
// uma emenda na quebra de algum módulo... a 3ª opção é igual à primeira mas com
// painel de 1 1/2... a 4ª é um filler com a borda pra frente, só o 3/4, no
// alinhamento do tampo que sempre fica 1 polegada a mais que a caixa").
//  1 · panel   — Painel 3/4 (como antes): costas no fundo, profundidade + 25.
//  2 · filler  — Filler 3" (como antes): frente no plano da CAIXA.
//  3 · panel15 — Painel 1 1/2" (duplado, migration 385): mesma regra do 1.
//  4 · edge    — "Filler 4 1/2 · Vertical" (19,5 de frente × 114,3 de fundo):
//                frente = frente da caixa + 25 (linha do tampo/bancada).
//                Só nas laterais (não existe a versão horizontal no catálogo).
// Cada lado aceita UMA opção. Tampo superior/inferior de qualquer opção cobre
// a lateral que estiver lá (de qualquer opção).
// EMENDA: tampo maior que a peça aguenta (máx. do módulo = 2700, plywood 2438
// — o que projectSlotClampedDimensionMm devolver) vira N peças, cortadas na
// QUEBRA de um módulo (borda de módulo encostada naquele tampo); sem quebra
// que sirva, divide em partes iguais e avisa. Antes o tampo era cortado no
// máximo em silêncio (ficava curto).
const TAMP_EXTRA_DEPTH_MM = 25;
const TAMP_TOL_MM = 3;
const TAMP_FILLER_MM = 76;
const TAMP_EDGE_DEPTH_MM = 114.3; // 4 1/2" = toe kick (28/12, Matt: "deixa padrão 4 1/2"; era 76)
const TAMP_MIN_PECA_MM = 100;
const TAMP_TIPOS = [
  { key: 'panel', place: 'back', over: 1, cls: 'po-tamp-panel',
    ids: { vertical: 'bcb414ca-d129-4b8d-ab74-21369b326cbf', horizontal: 'c9c358dc-1de1-423a-8ebf-e7186a9edf36' },
    names: { vertical: 'Painel 3/4 · Vertical', horizontal: 'Painel 3/4 · Horizontal' } },
  { key: 'filler', place: 'front', frontExtra: 0, over: 0, cls: 'po-tamp-filler',
    ids: { vertical: 'de93aff5-6179-4e2c-9db4-968104e47a9b', horizontal: 'd82b7cb5-caf3-4bae-ab55-215ff5e80950' },
    names: { vertical: 'Filler 3/4 · Vertical no Plano', horizontal: 'Filler 3/4 · Horizontal no Plano' } },
  { key: 'panel15', place: 'back', over: 1, cls: 'po-tamp-panel15',
    ids: { vertical: 'c5eb1f9a-41a9-442f-92ae-1f9983e21ad2', horizontal: '77344c22-72c8-4d2b-aeda-2fb3808fab74' },
    names: { vertical: 'Painel 1 1/2 · Vertical', horizontal: 'Painel 1 1/2 · Horizontal' } },
  { key: 'edge', place: 'front', frontExtra: TAMP_EXTRA_DEPTH_MM, over: 0, sidesOnly: true, depth: TAMP_EDGE_DEPTH_MM, cls: 'po-tamp-edge',
    ids: { vertical: '4e3e6f27-89a9-4fc1-bfda-176b9fdc8b37' },
    names: { vertical: 'Filler 4 1/2 · Vertical' },
    // filler de borda antigo (76 de fundo): projeto já feito continua reconhecido
    idsAntigos: { vertical: ['cfd76be4-cb49-40be-9d2c-d4e144df841e'] } }
];
const TAMP_LADOS = ['left', 'right', 'top', 'bottom'];

const TAMP_FX_TXT = {
  pt: {
    t_panel: '1 · Painel 3/4"', t_filler: '2 · Filler 3"', t_panel15: '3 · Painel 1 1/2"', t_edge: '4 · Filler de borda 3/4"',
    h_panel: 'Painel nas laterais: altura do móvel, profundidade + 1". Em cima/embaixo 1 mm a mais de cada lado, cobrindo as laterais.',
    h_filler: 'Filler de 3" alinhado com a CAIXA (altura e frente da caixa, não da porta). Em cima/embaixo cobre as laterais.',
    h_panel15: 'Igual ao painel 3/4, mas com 1 1/2" (39 mm, duas chapas coladas). Visual mais robusto.',
    h_edge: 'Filler de 3/4" × 4 1/2" virado com a BORDA pra frente: de frente só aparece 3/4", com 4 1/2" de fundo. A frente fica no alinhamento do tampo (caixa + 1"). Só nas laterais.',
    sem: 'SEM', com: 'COM', v_frente: 'de frente', v_cima: 'visto de cima', bancada: 'tampo',
    left_panel: 'Lateral esq.', right_panel: 'Lateral dir.', top_panel: 'Tampo superior', bottom_panel: 'Tampo inferior',
    left_filler: 'Filler esq.', right_filler: 'Filler dir.', top_filler: 'Filler superior', bottom_filler: 'Filler inferior',
    left_edge: 'Borda esq.', right_edge: 'Borda dir.',
    front_box: 'Frente alinhada à caixa', front_top: 'Frente = tampo (caixa + 1")',
    busy: 'Esse lado já tem {{tipo}}. Tire de lá pra pôr este.',
    no_mod: 'Módulo "{{name}}" não encontrado no catálogo (família Panels).',
    emenda: 'Passou de {{max}}: o tampo foi dividido em {{n}} peças, com emenda na quebra dos módulos.',
    emenda_sem: 'Passou de {{max}} e não há quebra de módulo no lugar certo: o tampo foi dividido em {{n}} partes iguais. Confira as emendas.',
    pecas: '{{n}} peças (emenda)'
  },
  en: {
    t_panel: '1 · 3/4" end panel', t_filler: '2 · 3" filler', t_panel15: '3 · 1 1/2" end panel', t_edge: '4 · 3/4" edge filler',
    h_panel: 'Panel on the sides: cabinet height, depth + 1". Top/bottom: 1 mm extra on each side, covering the side panels.',
    h_filler: '3" filler aligned with the BOX (box height and front, not the door). Top/bottom covers the sides.',
    h_panel15: 'Same as the 3/4" panel, but 1 1/2" thick (39 mm, two boards glued). A heavier look.',
    h_edge: '3/4" × 4 1/2" filler turned EDGE forward: only 3/4" shows from the front, 4 1/2" deep. Its front lines up with the countertop (box + 1"). Sides only.',
    sem: 'WITHOUT', com: 'WITH', v_frente: 'front', v_cima: 'top view', bancada: 'countertop',
    left_panel: 'Left side', right_panel: 'Right side', top_panel: 'Top panel', bottom_panel: 'Bottom panel',
    left_filler: 'Left filler', right_filler: 'Right filler', top_filler: 'Top filler', bottom_filler: 'Bottom filler',
    left_edge: 'Left edge', right_edge: 'Right edge',
    front_box: 'Front flush with the box', front_top: 'Front = countertop (box + 1")',
    busy: 'This side already has a {{tipo}}. Remove it to add this one.',
    no_mod: 'Module "{{name}}" not found in the catalog (Panels family).',
    emenda: 'Longer than {{max}}: the top was split into {{n}} pieces, joined at a cabinet break.',
    emenda_sem: 'Longer than {{max}} and no cabinet break in the right place: the top was split into {{n}} equal parts. Check the joints.',
    pecas: '{{n}} pieces (joint)'
  },
  es: {
    t_panel: '1 · Panel 3/4"', t_filler: '2 · Filler 3"', t_panel15: '3 · Panel 1 1/2"', t_edge: '4 · Filler de canto 3/4"',
    h_panel: 'Panel en los lados: altura del mueble, profundidad + 1". Arriba/abajo 1 mm más de cada lado, cubriendo los laterales.',
    h_filler: 'Filler de 3" alineado con la CAJA (altura y frente de la caja, no de la puerta). Arriba/abajo cubre los laterales.',
    h_panel15: 'Igual al panel 3/4, pero de 1 1/2" (39 mm, dos tableros pegados). Aspecto más robusto.',
    h_edge: 'Filler de 3/4" × 4 1/2" con el CANTO al frente: de frente solo se ve 3/4", con 4 1/2" de fondo. El frente queda alineado con la encimera (caja + 1"). Solo en los lados.',
    sem: 'SIN', com: 'CON', v_frente: 'de frente', v_cima: 'visto desde arriba', bancada: 'encimera',
    left_panel: 'Lateral izq.', right_panel: 'Lateral der.', top_panel: 'Tapa superior', bottom_panel: 'Tapa inferior',
    left_filler: 'Filler izq.', right_filler: 'Filler der.', top_filler: 'Filler superior', bottom_filler: 'Filler inferior',
    left_edge: 'Canto izq.', right_edge: 'Canto der.',
    front_box: 'Frente alineado a la caja', front_top: 'Frente = encimera (caja + 1")',
    busy: 'Ese lado ya tiene {{tipo}}. Quítalo para poner este.',
    no_mod: 'Módulo "{{name}}" no encontrado en el catálogo (familia Panels).',
    emenda: 'Pasó de {{max}}: la tapa se dividió en {{n}} piezas, con unión en el corte entre módulos.',
    emenda_sem: 'Pasó de {{max}} y no hay corte de módulo en el lugar correcto: la tapa se dividió en {{n}} partes iguales. Revisa las uniones.',
    pecas: '{{n}} piezas (unión)'
  }
};
function tampFx(k, vars) {
  let l = 'en';
  try { l = String((typeof I18n !== 'undefined' && I18n.getLanguage) ? I18n.getLanguage() : 'en').slice(0, 2); } catch (e) { /* en */ }
  const d = TAMP_FX_TXT[l] || TAMP_FX_TXT.en;
  let t = d[k] != null ? d[k] : (TAMP_FX_TXT.en[k] || k);
  Object.entries(vars || {}).forEach(([a, b]) => { t = t.split('{{' + a + '}}').join(b); });
  return t;
}
function tampT(k, vars) { return I18n.t('tamp.' + k, vars); }

let tampState = null; // { ids: [...], busy } enquanto o modal está aberto

function tampTipo(key) { return TAMP_TIPOS.find((t) => t.key === key) || TAMP_TIPOS[0]; }
function tampMod(tipo, kind) {
  if (!tipo.ids[kind]) return null;
  const mods = (typeof allModules !== 'undefined' ? allModules : []);
  return mods.find((m) => m.id === tipo.ids[kind])
    || mods.find((m) => String(m.name || '').replace(/\s+/g, ' ') === tipo.names[kind])
    || null;
}
// Compatibilidade com quem chamava os nomes antigos.
function tampPanelModule(kind) { return tampMod(TAMP_TIPOS[0], kind); }
function tampFillerModule(kind) { return tampMod(tampTipo('filler'), kind); }
// Espessura no plano frontal (largura da lateral / altura do tampo).
function tampThick(tipo) {
  if (tipo.key === 'filler') return TAMP_FILLER_MM;
  const v = tampMod(tipo, 'vertical');
  if (tipo.key === 'edge') {
    const mn = Number(v && v.width_min_mm) || 18, mx = Number(v && v.width_max_mm) || 20;
    return Math.min(mx, Math.max(mn, 19.5));
  }
  return (v && Number(v.width_default_mm)) || (tipo.key === 'panel15' ? 39 : 19.5);
}
function tampThicknessMm() { return tampThick(TAMP_TIPOS[0]); }
function tampNomeLado(tipo, lado) {
  if (tipo.key === 'filler' || tipo.key === 'edge') return tampFx(lado + '_' + tipo.key);
  return tampFx(lado + '_panel');
}

function tampSelectionIds() {
  const ids = [];
  try { (projectMultiSelectIds || new Set()).forEach((id) => ids.push(id)); } catch (e) { /* ok */ }
  if (!ids.length && selectedProjectSlotId != null) ids.push(selectedProjectSlotId);
  return ids;
}
function tampSlotsSel() {
  return (tampState ? tampState.ids : []).map((id) => projectSlots.find((s) => s.id === id)).filter(Boolean);
}

// ---------- Referencial do conjunto ----------
// Devolve { kind:'wall'|'floor', wallIndex, rot, ex, ez, A0, A1, Y0, Y1, V0, D,
// toFrame(slot) -> {a0,a1,y0,y1} } ou { error }.
function tampFrame(slots) {
  if (!slots.length) return { error: 'err_none' };
  const naParede = slots.filter((s) => !isFloorSlot(s));
  const noPiso = slots.filter((s) => isFloorSlot(s));
  if (naParede.length && noPiso.length) return { error: 'err_mixed' };
  let f;
  if (naParede.length) {
    const wi = Number(naParede[0].wall_index || 0);
    if (naParede.some((s) => Number(s.wall_index || 0) !== wi)) return { error: 'err_mixed' };
    f = {
      kind: 'wall', wallIndex: wi,
      toFrame: (s) => {
        const a0 = Number(s.x_mm) || 0, y0 = Number(s.floor_height_mm) || 0;
        return { a0, a1: a0 + (Number(s.width_mm) || 0), y0, y1: y0 + (Number(s.height_mm) || 0), v0: 0, v1: Number(s.depth_mm) || 0 };
      }
    };
  } else {
    const rot = Number(noPiso[0].floor_rotation_deg) || 0;
    const mesmoGiro = (r) => { const d = Math.abs((((Number(r) || 0) - rot) % 360 + 540) % 360 - 180); return d < 0.5; };
    if (noPiso.some((s) => !mesmoGiro(s.floor_rotation_deg))) return { error: 'err_mixed' };
    const r = rot * Math.PI / 180;
    // Mesmo referencial do Three.js (rotation.y): X local → (cos, −sin), Z local (frente) → (sin, cos).
    const ex = { x: Math.cos(r), z: -Math.sin(r) }, ez = { x: Math.sin(r), z: Math.cos(r) };
    f = {
      kind: 'floor', rot, ex, ez,
      toFrame: (s) => {
        const fx = Number(s.floor_x_mm) || 0, fz = Number(s.floor_z_mm) || 0;
        const cu = fx * ex.x + fz * ex.z, cv = fx * ez.x + fz * ez.z;
        const w = Number(s.width_mm) || 0, d = Number(s.depth_mm) || 0;
        const y0 = Number(s.floor_height_mm) || 0;
        return { a0: cu - w / 2, a1: cu + w / 2, y0, y1: y0 + (Number(s.height_mm) || 0), v0: cv - d / 2, v1: cv + d / 2 };
      }
    };
  }
  const boxes = slots.map(f.toFrame);
  f.A0 = Math.min(...boxes.map((b) => b.a0));
  f.A1 = Math.max(...boxes.map((b) => b.a1));
  f.Y0 = Math.min(...boxes.map((b) => b.y0));
  f.Y1 = Math.max(...boxes.map((b) => b.y1));
  f.V0 = Math.min(...boxes.map((b) => b.v0));
  f.D = Math.max(...boxes.map((b) => b.v1)) - f.V0;
  f.boxes = boxes;
  return f;
}

// Mesmo plano do conjunto (mesma parede / mesmo giro no piso)?
function tampSameFrame(f, s) {
  if (f.kind === 'wall') return !isFloorSlot(s) && Number(s.wall_index || 0) === f.wallIndex;
  if (!isFloorSlot(s)) return false;
  const d = Math.abs((((Number(s.floor_rotation_deg) || 0) - f.rot) % 360 + 540) % 360 - 180);
  return d < 0.5;
}

// Peças que já existem encostadas no conjunto, por opção:
// { panel: { left, right, top: [...], bottom: [...] }, filler: {...}, ... }.
// Achadas pela GEOMETRIA (±3 mm), não por marcação — vale depois de salvar.
function tampFindAll(f, ids) {
  const out = {};
  const porMod = {};
  TAMP_TIPOS.forEach((t) => {
    out[t.key] = { left: null, right: null, top: [], bottom: [] };
    ['vertical', 'horizontal'].forEach((k) => { const m = tampMod(t, k); if (m) porMod[m.id] = { t: t.key, k };
      ((t.idsAntigos && t.idsAntigos[k]) || []).forEach((id) => { if (!porMod[id]) porMod[id] = { t: t.key, k }; }); });
  });
  const cruzaY = (b) => Math.min(b.y1, f.Y1) - Math.max(b.y0, f.Y0) > 10;
  const cruzaA = (b) => Math.min(b.a1, f.A1) - Math.max(b.a0, f.A0) > 10;
  (projectSlots || []).forEach((s) => {
    if (!s.module || ids.includes(s.id) || !tampSameFrame(f, s)) return;
    const hit = porMod[s.module.id];
    if (!hit) return;
    const o = out[hit.t];
    const b = f.toFrame(s);
    if (hit.k === 'vertical') {
      if (!o.left && Math.abs(b.a1 - f.A0) <= TAMP_TOL_MM && cruzaY(b)) o.left = s;
      else if (!o.right && Math.abs(b.a0 - f.A1) <= TAMP_TOL_MM && cruzaY(b)) o.right = s;
    } else {
      if (Math.abs(b.y0 - f.Y1) <= TAMP_TOL_MM && cruzaA(b)) o.top.push(s);
      else if (Math.abs(b.y1 - f.Y0) <= TAMP_TOL_MM && cruzaA(b)) o.bottom.push(s);
    }
  });
  Object.values(out).forEach((o) => ['top', 'bottom'].forEach((k) => o[k].sort((a, b) => f.toFrame(a).a0 - f.toFrame(b).a0)));
  return out;
}
// Quem ocupa o lado (qualquer opção)? → { key, slots: [...] } ou null.
function tampDonoDoLado(all, lado) {
  for (const t of TAMP_TIPOS) {
    const v = all[t.key][lado];
    const lista = Array.isArray(v) ? v : (v ? [v] : []);
    if (lista.length) return { key: t.key, slots: lista };
  }
  return null;
}
// Compatibilidade (auditor/console): só a opção 1.
function tampFindExisting(f, ids) { const o = tampFindAll(f, ids).panel; return { left: o.left, right: o.right, top: o.top[0] || null, bottom: o.bottom[0] || null }; }

// ---------- Posicionar ----------
// Opções "back" (painéis): costas no fundo do conjunto.
function tampApplyPlacement(f, slot, a0, width, y0, depth) {
  slot.width_mm = projectSlotClampedDimensionMm(slot, 'width', width);
  slot.depth_mm = projectSlotClampedDimensionMm(slot, 'depth', depth);
  // Sem arredondar: a espessura é 19,5 — inteiro deixaria 0,5 mm de folga/sobreposição.
  const yy = Math.max(0, Math.round(y0 * 10) / 10);
  slot.floor_height_mm = yy;
  if (f.kind === 'wall') {
    convertProjectSlotToWall(slot, f.wallIndex, Math.round(a0 * 10) / 10, yy);
    // sem empurrão de colisão: as peças da emenda ficam coladas uma na outra
    slot.x_mm = Math.round(a0 * 10) / 10;
    slot.floor_height_mm = yy;
  } else {
    const u = a0 + slot.width_mm / 2;
    const v = f.V0 + slot.depth_mm / 2;
    convertProjectSlotToFloor(slot, Math.round((u * f.ex.x + v * f.ez.x) * 10) / 10, Math.round((u * f.ex.z + v * f.ez.z) * 10) / 10);
    slot.floor_rotation_deg = f.rot;
    slot.floor_height_mm = yy;
  }
  recomputeProjectSlotPricing(slot);
}

// Opções "front" (fillers): FRENTE da peça no plano `front`.
function tampPlaceFront(f, slot, a0, width, y0, height, front, depth) {
  slot.width_mm = projectSlotClampedDimensionMm(slot, 'width', width);
  slot.height_mm = projectSlotClampedDimensionMm(slot, 'height', height);
  if (depth) slot.depth_mm = projectSlotClampedDimensionMm(slot, 'depth', depth);
  const esp = Number(slot.depth_mm) || 20;
  const yy = Math.max(0, Math.round(y0 * 10) / 10);
  if (f.kind === 'wall') {
    convertProjectSlotToWall(slot, f.wallIndex, Math.round(a0 * 10) / 10, yy);
    slot.x_mm = Math.round(a0 * 10) / 10;
    slot.floor_height_mm = yy;
    slot.fineOffsetZMm = Math.round((front - esp) * 10) / 10;
  } else {
    const u = a0 + slot.width_mm / 2;
    const v = front - esp / 2;
    convertProjectSlotToFloor(slot, Math.round((u * f.ex.x + v * f.ez.x) * 10) / 10, Math.round((u * f.ex.z + v * f.ez.z) * 10) / 10);
    slot.floor_rotation_deg = f.rot;
    slot.floor_height_mm = yy;
  }
  recomputeProjectSlotPricing(slot);
}
function tampPlaceFiller(f, slot, a0, width, y0, height, front) { tampPlaceFront(f, slot, a0, width, y0, height, front); }

// Frente da CAIXA no referencial (parede: distância da parede; piso: v).
function tampBoxFront(f, slots) {
  if (f.kind === 'wall') {
    return Math.max(...slots.map((s) => Number(s.fineOffsetZMm || 0)
      + (typeof projectSlotWallStandoffMm === 'function' ? projectSlotWallStandoffMm(s) : 0)
      + (Number(s.depth_mm) || 0)));
  }
  return f.V0 + f.D;
}

// Cor: tenta a MESMA cor (pelo nome) que o conjunto já usa, em cada papel.
function tampCopyColors(panelSlot, slots) {
  const nomes = [];
  slots.forEach((s) => (s.selectedColors || []).forEach((sc) => { if (sc && sc.color_name && !nomes.includes(sc.color_name)) nomes.push(sc.color_name); }));
  Object.entries(panelSlot.colorOptionsByRole || {}).forEach(([roleId, opts]) => {
    const hit = nomes.map((n) => (opts || []).find((o) => o && o.name === n)).find(Boolean);
    if (hit && typeof applyColorToProjectSlot === 'function') applyColorToProjectSlot(panelSlot, roleId, hit);
  });
}

// Faixa do tampo: cobre as laterais que existirem (de QUALQUER opção).
function tampSpan(f, tipo, all) {
  const larg = (lado) => {
    const d = tampDonoDoLado(all, lado);
    if (!d) return 0;
    const b = f.toFrame(d.slots[0]);
    return Math.max(0, b.a1 - b.a0);
  };
  const over = tipo.over || 0;
  return { a0: f.A0 - larg('left') - over, a1: f.A1 + larg('right') + over };
}
function tampHorizontalSpan(f, ex) { // compat
  const T = tampThicknessMm();
  const a0 = f.A0 - 1 - (ex.left ? T : 0);
  return { a0, width: (f.A1 + 1 + (ex.right ? T : 0)) - a0 };
}

// EMENDA: corta [s0, s1] em peças ≤ maxLen, de preferência na borda de um
// módulo que encosta nesse tampo. Peça mínima 100 mm.
function tampSegments(f, lado, s0, s1, maxLen) {
  const segs = [];
  if (!(maxLen > 0) || s1 - s0 <= maxLen + 0.05) { segs.push({ a0: s0, a1: s1 }); return segs; }
  const yRef = lado === 'top' ? f.Y1 : f.Y0;
  let enc = f.boxes.filter((b) => Math.abs((lado === 'top' ? b.y1 : b.y0) - yRef) <= 5);
  if (!enc.length) enc = f.boxes;
  const cortes = [];
  enc.forEach((b) => [b.a0, b.a1].forEach((c) => {
    if (c > s0 + TAMP_MIN_PECA_MM && c < s1 - TAMP_MIN_PECA_MM && !cortes.some((x) => Math.abs(x - c) < 1)) cortes.push(c);
  }));
  let cur = s0;
  let guarda = 0;
  while (s1 - cur > maxLen + 0.05 && guarda++ < 50) {
    const cand = cortes.filter((c) => c > cur + TAMP_MIN_PECA_MM && c <= cur + maxLen + 0.05);
    let c;
    if (cand.length) c = Math.max(...cand);
    else { segs.semQuebra = true; const n = Math.ceil((s1 - cur) / maxLen); c = cur + (s1 - cur) / n; }
    segs.push({ a0: cur, a1: c });
    cur = c;
  }
  segs.push({ a0: cur, a1: s1 });
  return segs;
}

// Refaz (ou cria, com `criar`) a fileira de tampo de uma opção num lado
// (top/bottom): N peças com emenda. Reaproveita as peças que já existem (cor
// e ajustes ficam), cria as que faltam e tira as que sobram.
async function tampFitRun(f, tipo, lado, slots, all, criar) {
  const ex = all[tipo.key][lado] || [];
  if (!ex.length && !criar) return { n: 0 };
  const mod = tampMod(tipo, 'horizontal');
  if (!mod) return { err: tampFx('no_mod', { name: tipo.names.horizontal || '' }) };
  const T = tampThick(tipo);
  const y0 = lado === 'top' ? f.Y1 : f.Y0 - T;
  if (y0 < -0.5) return { err: tampT('err_no_space_below') };
  const span = tampSpan(f, tipo, all);
  const front = tampBoxFront(f, slots) + (tipo.frontExtra || 0);
  const depthBack = f.D + TAMP_EXTRA_DEPTH_MM;
  let pecas = ex.slice();
  const novos = new Set();
  const cria = async (molde) => {
    const w = Math.min(span.a1 - span.a0, Number(mod.width_max_mm) || 2700);
    const ov = f.kind === 'wall'
      ? { wall_index: f.wallIndex, x_mm: span.a0, width_mm: w, height_mm: T, floor_height_mm: Math.max(0, y0) }
      : { placement: 'floor', floor_x_mm: 0, floor_z_mm: 0, width_mm: w, height_mm: T };
    const s = await insertProjectModuleDefault(mod.id, ov);
    if (!s) return null;
    s.height_mm = projectSlotClampedDimensionMm(s, 'height', T);
    tampCopyColors(s, molde ? [molde] : slots);
    novos.add(s.id);
    return s;
  };
  if (!pecas.length) {
    const s = await cria(null);
    if (!s) return { err: tampT('err_insert') };
    pecas.push(s);
  }
  // Máximo que UMA peça aguenta (cadastro, plywood…) — vem da 1ª peça.
  const maxLen = projectSlotClampedDimensionMm(pecas[0], 'width', 1e7);
  const segs = tampSegments(f, lado, span.a0, span.a1, maxLen);
  while (pecas.length < segs.length) {
    const s = await cria(pecas[0]);
    if (!s) break;
    pecas.push(s);
  }
  if (pecas.length > segs.length) {
    const fora = pecas.slice(segs.length).map((s) => s.id);
    projectSlots = projectSlots.filter((s) => !fora.includes(s.id));
    pecas = pecas.slice(0, segs.length);
  }
  pecas.forEach((s, i) => {
    const g = segs[i] || segs[segs.length - 1];
    if (tipo.place === 'back') {
      const d = novos.has(s.id) ? depthBack : (Number(s.depth_mm) || depthBack);
      s.height_mm = projectSlotClampedDimensionMm(s, 'height', T);
      tampApplyPlacement(f, s, g.a0, g.a1 - g.a0, y0, d);
    } else {
      tampPlaceFront(f, s, g.a0, g.a1 - g.a0, y0, T, front);
    }
  });
  all[tipo.key][lado] = pecas;
  return { n: pecas.length, maxLen, semQuebra: !!segs.semQuebra };
}

// Depois de mexer numa lateral: refaz os tampos de todas as opções.
async function tampRefitTodos(f, slots, all) {
  const avisos = [];
  for (const t of TAMP_TIPOS) {
    if (t.sidesOnly) continue;
    for (const lado of ['top', 'bottom']) {
      const r = await tampFitRun(f, t, lado, slots, all, false);
      if (r && r.n > 1) avisos.push(r);
    }
  }
  return avisos;
}
function tampMsgEmenda(r) {
  if (!r || !(r.n > 1)) return;
  tampMsg(tampFx(r.semQuebra ? 'emenda_sem' : 'emenda', { max: tampFmt(r.maxLen), n: r.n }), !!r.semQuebra);
}

// ---------- Inserir / tirar ----------
async function tampInsertTipo(key, lado) {
  if (tampState && tampState.busy) return;
  const tipo = tampTipo(key);
  if (tipo.sidesOnly && (lado === 'top' || lado === 'bottom')) return;
  const slots = tampSlotsSel();
  const f = tampFrame(slots);
  if (f.error) { tampMsg(tampT(f.error), true); return; }
  const all = tampFindAll(f, tampState.ids);
  const dono = tampDonoDoLado(all, lado);
  if (dono) {
    if (dono.key !== key) tampMsg(tampFx('busy', { tipo: tampFx('t_' + dono.key).replace(/^\d\s*·\s*/, '') }), true);
    return;
  }
  tampState.busy = true;
  try {
    let aviso = null;
    if (lado === 'left' || lado === 'right') {
      const mod = tampMod(tipo, 'vertical');
      if (!mod) { tampMsg(tampFx('no_mod', { name: tipo.names.vertical }), true); return; }
      const T = tampThick(tipo);
      const H = f.Y1 - f.Y0, y0 = f.Y0;
      const a0 = lado === 'left' ? f.A0 - T : f.A1;
      const ov = f.kind === 'wall'
        ? { wall_index: f.wallIndex, x_mm: a0, width_mm: T, height_mm: H, floor_height_mm: Math.max(0, y0) }
        : { placement: 'floor', floor_x_mm: 0, floor_z_mm: 0, width_mm: T, height_mm: H };
      const slot = await insertProjectModuleDefault(mod.id, ov);
      if (!slot) { tampMsg(tampT('err_insert'), true); return; }
      if (tipo.place === 'back') {
        slot.height_mm = projectSlotClampedDimensionMm(slot, 'height', H);
        tampApplyPlacement(f, slot, a0, T, y0, f.D + TAMP_EXTRA_DEPTH_MM);
      } else {
        tampPlaceFront(f, slot, a0, T, y0, H, tampBoxFront(f, slots) + (tipo.frontExtra || 0), tipo.depth || 0);
      }
      // DESNÍVEL DO CHÃO (01/11): lateral que encosta no chão é candidata ao
      // 1" a mais pra baixo — a pergunta sai no Done. Filler 3" fica de fora
      // (como antes).
      if (f.Y0 <= 0.5 && tipo.key !== 'filler') { slot._tampNoChao = true; tampState.pendDesnivel = true; }
      tampCopyColors(slot, slots);
      recomputeProjectSlotPricing(slot);
      all[key][lado] = slot;
      const rs = await tampRefitTodos(f, slots, all);
      aviso = rs[0] || null;
    } else {
      // TAMPO INFERIOR COM O MÓVEL NO CHÃO (05/12, Matt: "preciso dos painéis
      // embaixo também"): sobe o conjunto (módulos + peças de tamponamento que
      // já estão nele) a espessura da peça, e o tampo entra embaixo, no chão.
      let ff = f, aa = all;
      if (lado === 'bottom' && f.Y0 - tampThick(tipo) < -0.5) {
        const sobe = tampThick(tipo) - f.Y0;
        const mover = slots.slice();
        TAMP_TIPOS.forEach((t) => TAMP_LADOS.forEach((l) => { const v = all[t.key][l]; (Array.isArray(v) ? v : (v ? [v] : [])).forEach((x) => mover.push(x)); }));
        mover.forEach((x) => {
          x.floor_height_mm = Math.round(((Number(x.floor_height_mm) || 0) + sobe) * 10) / 10;
          delete x._tampNoChao;
          recomputeProjectSlotPricing(x);
        });
        ff = tampFrame(slots);
        aa = tampFindAll(ff, tampState.ids);
      }
      const r = await tampFitRun(ff, tipo, lado, slots, aa, true);
      if (r.err) { tampMsg(r.err, true); return; }
      aviso = r;
    }
    renderProjectCanvas();
    markProjectDirty();
    tampMsg('', false);
    tampMsgEmenda(aviso);
  } finally {
    if (tampState) tampState.busy = false;
    tampRender();
  }
}

async function tampRemoveTipo(key, lado) {
  if (tampState && tampState.busy) return;
  const slots = tampSlotsSel();
  const f = tampFrame(slots);
  if (f.error) return;
  const all = tampFindAll(f, tampState.ids);
  const v = all[key][lado];
  const alvos = Array.isArray(v) ? v : (v ? [v] : []);
  if (!alvos.length) return;
  tampState.busy = true;
  try {
    const fora = alvos.map((s) => s.id);
    projectSlots = projectSlots.filter((s) => !fora.includes(s.id));
    all[key][lado] = Array.isArray(v) ? [] : null;
    let aviso = null;
    if (lado === 'left' || lado === 'right') aviso = (await tampRefitTodos(f, slots, all))[0] || null;
    renderProjectCanvas();
    markProjectDirty();
    tampMsg('', false);
    tampMsgEmenda(aviso);
  } finally {
    if (tampState) tampState.busy = false;
    tampRender();
  }
}
// Nomes antigos.
function tampInsert(lado) { return tampInsertTipo('panel', lado); }
function tampRemove(lado) { return tampRemoveTipo('panel', lado); }
function tampInsertFiller(lado) { return tampInsertTipo('filler', lado); }
function tampRemoveFiller(lado) { return tampRemoveTipo('filler', lado); }

// Pergunta Sim/Não (modal próprio, não o confirm do navegador) — 1" = 25,4 mm.
const TAMP_FLOOR_EXTRA_MM = 25.4;
function tampConfirmDesnivel() {
  return new Promise((resolve) => {
    let m = document.getElementById('po-tamp-confirm');
    if (!m) {
      m = document.createElement('div');
      m.id = 'po-tamp-confirm';
      m.innerHTML = '<div class="po-tamp-confirm-card" role="dialog" aria-modal="true">'
        + '<h3>' + tampT('floor_title') + '</h3><p>' + tampT('floor_msg') + '</p>'
        + '<div class="po-tamp-confirm-actions"><button type="button" class="secondary" data-ans="0">' + tampT('floor_no') + '</button>'
        + '<button type="button" class="primary" data-ans="1">' + tampT('floor_yes') + '</button></div></div>';
      document.body.appendChild(m);
    }
    m.classList.add('open');
    const fim = (ok) => { m.classList.remove('open'); m.onclick = null; resolve(ok); };
    m.onclick = (e) => {
      const b = e.target.closest('[data-ans]');
      if (b) fim(b.getAttribute('data-ans') === '1');
      else if (e.target === m) fim(false);
    };
  });
}

// ---------- Modal (vista frontal 2D) ----------
function tampEnsureModal() {
  let m = document.getElementById('po-tamp-modal');
  if (m) return m;
  m = document.createElement('div');
  m.id = 'po-tamp-modal';
  m.innerHTML = '<div class="po-tamp-card" role="dialog" aria-modal="true">'
    + '<button type="button" class="po-auth-modal-close" id="po-tamp-close" aria-label="×">&times;</button>'
    + '<h2 id="po-tamp-title"></h2><p class="hint" id="po-tamp-hint"></p>'
    + '<div id="po-tamp-msg" class="hint" style="display:none;"></div><div id="po-tamp-view"></div>'
    + '<div class="po-proj-ai-modal-actions"><button type="button" id="po-tamp-done"></button></div></div>';
  document.body.appendChild(m);
  const fecha = () => { m.classList.remove('open'); tampState = null; };
  // Done com lateral nova no chão: pergunta o desnível (1" a mais PRA BAIXO,
  // topo alinhado — slot.tampFloorExtraMm, ver projectWallSlotYMm em portal-08).
  let perguntando = false;
  const done = async () => {
    if (perguntando || (tampState && tampState.busy)) return;
    const st = tampState;
    if (st && st.pendDesnivel) {
      perguntando = true;
      const alvos = projectSlots.filter((s) => s._tampNoChao);
      st.pendDesnivel = false;
      if (alvos.length && await tampConfirmDesnivel()) {
        if (typeof pushProjectUndoState === 'function') pushProjectUndoState();
        alvos.forEach((s) => {
          if (s.tampFloorExtraMm > 0) return;
          s.height_mm = Number(s.height_mm) + TAMP_FLOOR_EXTRA_MM;
          s.tampFloorExtraMm = TAMP_FLOOR_EXTRA_MM;
          recomputeProjectSlotPricing(s);
        });
        renderProjectCanvas();
        markProjectDirty();
      }
      alvos.forEach((s) => { delete s._tampNoChao; });
      perguntando = false;
    }
    fecha();
  };
  m.addEventListener('click', (e) => { if (e.target === m && !(tampState && tampState.busy)) fecha(); });
  m.querySelector('#po-tamp-close').addEventListener('click', fecha);
  m.querySelector('#po-tamp-done').addEventListener('click', done);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && m.classList.contains('open')) fecha(); });
  m.querySelector('#po-tamp-view').addEventListener('click', (e) => {
    const z = e.target.closest('[data-tamp]');
    if (!z) return;
    const lado = z.getAttribute('data-tamp');
    const key = z.getAttribute('data-tipo') || 'panel';
    if (z.getAttribute('data-has') === '1') tampRemoveTipo(key, lado);
    else tampInsertTipo(key, lado);
  });
  return m;
}

function tampMsg(msg, isErr) {
  const el = document.getElementById('po-tamp-msg');
  if (!el) return;
  el.textContent = msg || '';
  el.style.display = msg ? 'block' : 'none';
  el.className = isErr ? 'error' : 'hint po-tamp-msg-ok';
}

function openProjectTamponamento() {
  // Peça de tamponamento que esteja na seleção (grupo que já tem os painéis)
  // não conta como "móvel" — senão o conjunto cresce a cada clique.
  const painelIds = [];
  TAMP_TIPOS.forEach((t) => ['vertical', 'horizontal'].forEach((k) => { const m = tampMod(t, k); if (m) painelIds.push(m.id); }));
  const ids = tampSelectionIds().filter((id) => {
    const s = projectSlots.find((x) => x.id === id);
    return s && s.module && !painelIds.includes(s.module.id);
  });
  if (!ids.length) return;
  tampState = { ids };
  const m = tampEnsureModal();
  m.querySelector('#po-tamp-title').textContent = tampT('title');
  m.querySelector('#po-tamp-hint').textContent = '';
  m.querySelector('#po-tamp-hint').style.display = 'none';
  m.querySelector('#po-tamp-done').textContent = tampT('done');
  tampMsg('', false);
  m.classList.add('open');
  tampRender();
}

function tampFmt(mm) {
  const un = (document.getElementById('po-unit-select') || {}).value || 'mm';
  return (typeof formatDimension === 'function') ? formatDimension(Math.round(mm * 10) / 10, un) : Math.round(mm) + ' mm';
}

// ---------- Imagem de comparação: o armário COM a peça, de frente e visto de cima ----------
// (05/12: a animação com/sem confundia — Matt pediu só a imagem com o item aplicado.)
// Espessuras exageradas de propósito (3/4 = 6 px, 1 1/2 = 11 px, 1" = 6 px)
// pra diferença aparecer no tamanho pequeno.
function tampDemoSvg(key) {
  const r = (x, y, w, h, cls) => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  // de frente: armário 90 × 108 (x 45..135, y 34..142); visto de cima: caixa 90 × 80
  const FX0 = 45, FX1 = 135, FY0 = 34, FY1 = 142;
  const PX0 = 205, PX1 = 295, PW = 20, PF = 100; // parede em y=20, frente da caixa em y=100
  const POL = 6; // 1" (exagerado)
  let base = '';
  // bancada só na opção 4 (é a referência dela)
  if (key === 'edge') {
    base += r(FX0 - 12, FY0 - 6, FX1 - FX0 + 24, 6, 'td-top');
    base += `<rect class="td-topline" x="${PX0 - 12}" y="${PW}" width="${PX1 - PX0 + 24}" height="${PF - PW + POL}"/>`;
  }
  base += r(FX0, FY0, FX1 - FX0, FY1 - FY0, 'td-box')
    + r(FX0 + 3, FY0 + 3, FX1 - FX0 - 6, FY1 - FY0 - 14, 'td-door')
    + `<line class="td-handle" x1="${FX1 - 12}" y1="${FY0 + 14}" x2="${FX1 - 12}" y2="${FY0 + 34}"/>`;
  base += `<line class="td-wall" x1="${PX0 - 30}" y1="${PW}" x2="${PX1 + 30}" y2="${PW}"/>`
    + r(PX0, PW, PX1 - PX0, PF - PW, 'td-box')
    + r(PX0 + 2, PF, PX1 - PX0 - 4, 3, 'td-door');
  let add = '';
  if (key === 'panel' || key === 'panel15') {
    const T = key === 'panel15' ? 11 : 6;
    add += r(FX0 - T, FY0, T, FY1 - FY0, 'td-p') + r(FX1, FY0, T, FY1 - FY0, 'td-p');
    add += r(PX0 - T, PW, T, PF - PW + POL, 'td-p') + r(PX1, PW, T, PF - PW + POL, 'td-p');
    add += `<text class="td-dim" x="${PX1 + T + 3}" y="${PF + 4}">+1"</text>`;
    add += `<text class="td-dim" x="${FX1 + T + 3}" y="${(FY0 + FY1) / 2}">${key === 'panel15' ? '1 1/2"' : '3/4"'}</text>`;
  } else if (key === 'filler') {
    const W = 12, E = 3;
    add += r(FX0 - W, FY0, W, FY1 - FY0, 'td-f') + r(FX1, FY0, W, FY1 - FY0, 'td-f');
    add += r(PX0 - W, PF - E, W, E, 'td-f') + r(PX1, PF - E, W, E, 'td-f');
    add += `<text class="td-dim" x="${FX1 + W + 3}" y="${(FY0 + FY1) / 2}">3"</text>`;
  } else if (key === 'edge') {
    const T = 6, D = 21;
    add += r(FX0 - T, FY0, T, FY1 - FY0, 'td-e') + r(FX1, FY0, T, FY1 - FY0, 'td-e');
    add += r(PX0 - T, PF + POL - D, T, D, 'td-e') + r(PX1, PF + POL - D, T, D, 'td-e');
    add += `<text class="td-dim" x="${FX1 + T + 3}" y="${(FY0 + FY1) / 2}">3/4"</text>`;
    add += `<line class="td-guide" x1="${PX0 - 26}" y1="${PF + POL}" x2="${PX1 + 26}" y2="${PF + POL}"/>`
      + `<text class="td-dim" text-anchor="middle" x="${(PX0 + PX1) / 2}" y="${PF + POL + 12}">${tampFx('bancada')} (+1")</text>`
      + `<text class="td-dim" x="${PX1 + T + 3}" y="${PF + POL - D / 2}">4 1/2"</text>`;
  }
  return `<svg class="po-tamp-demo-svg" viewBox="0 0 320 172" aria-hidden="true">`
    + base + add
    + `<text class="td-cap" x="${(FX0 + FX1) / 2}" y="166">${tampFx('v_frente')}</text>`
    + `<text class="td-cap" x="${(PX0 + PX1) / 2}" y="166">${tampFx('v_cima')}</text>`
    + '</svg>';
}

// ---------- Desenho clicável de uma opção ----------
function tampSvg(f, key, all) {
  const tipo = tampTipo(key);
  const W = f.A1 - f.A0, H = f.Y1 - f.Y0;
  const M = Math.max(260, Math.max(W, H) * 0.24); // margem = área de clique
  const vbX = f.A0 - M, vbW = W + 2 * M;
  const yTop = f.Y1 + M, vbH = H + 2 * M;
  const X = (a) => (a - vbX).toFixed(1);
  const Y = (y) => (yTop - y).toFixed(1);
  const sw = Math.max(vbW, vbH) / 300;
  const fs = Math.max(vbW, vbH) / 30;
  const rect = (a0, a1, y0, y1, cls, extra) =>
    `<rect class="${cls}" x="${X(a0)}" y="${Y(y1)}" width="${(a1 - a0).toFixed(1)}" height="${(y1 - y0).toFixed(1)}" stroke-width="${sw}" ${extra || ''}/>`;
  const label = (a, y, txt, emPe) => `<text x="${X(a)}" y="${Y(y)}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle"${emPe ? ` transform="rotate(-90 ${X(a)} ${Y(y)})"` : ''}>${txt}</text>`;
  const mine = all[key];
  let svg = '';
  f.boxes.forEach((b) => { svg += rect(b.a0, b.a1, b.y0, b.y1, 'po-tamp-mod'); });
  // peças de OUTRAS opções aparecem apagadas (lado ocupado)
  TAMP_TIPOS.forEach((t) => {
    if (t.key === key) return;
    TAMP_LADOS.forEach((lado) => {
      const v = all[t.key][lado];
      (Array.isArray(v) ? v : (v ? [v] : [])).forEach((s) => { const b = f.toFrame(s); svg += rect(b.a0, b.a1, b.y0, b.y1, 'po-tamp-other'); });
    });
  });
  const zonas = {
    left: { a0: f.A0 - M * 0.85, a1: f.A0 - 4, y0: f.Y0, y1: f.Y1 },
    right: { a0: f.A1 + 4, a1: f.A1 + M * 0.85, y0: f.Y0, y1: f.Y1 },
    top: { a0: f.A0, a1: f.A1, y0: f.Y1 + 4, y1: f.Y1 + M * 0.85 },
    bottom: { a0: f.A0, a1: f.A1, y0: f.Y0 - M * 0.85, y1: f.Y0 - 4 }
  };
  Object.entries(zonas).forEach(([k, z]) => {
    const lado = (k === 'left' || k === 'right');
    if (!lado && tipo.sidesOnly) return;
    const cx = (z.a0 + z.a1) / 2, cy = (z.y0 + z.y1) / 2;
    const v = mine[k];
    const lista = Array.isArray(v) ? v : (v ? [v] : []);
    if (lista.length) {
      lista.forEach((s, i) => {
        const b = f.toFrame(s);
        svg += rect(b.a0, b.a1, b.y0, b.y1, tipo.cls);
        if (i > 0) { // emenda
          const ext = Math.max(b.y1 - b.y0, 60) * 1.6;
          svg += `<line class="po-tamp-seam" x1="${X(b.a0)}" y1="${Y(b.y1 + ext)}" x2="${X(b.a0)}" y2="${Y(b.y0 - ext)}" stroke-width="${sw * 1.6}"/>`;
        }
      });
      const s = lista[0];
      const prof = (tipo.key === 'filler') ? null : (Number(s.depth_mm) || 0);
      let med;
      if (lado) med = `${tampFmt(s.height_mm)} × ${tampFmt(tipo.key === 'filler' ? s.width_mm : prof)}`;
      else {
        const tot = lista.reduce((acc, p) => acc + (Number(p.width_mm) || 0), 0);
        med = `${tampFmt(tot)} × ${tampFmt(tipo.key === 'filler' ? s.height_mm : prof)}`;
        if (lista.length > 1) med += ' · ' + tampFx('pecas', { n: lista.length });
      }
      svg += `<g data-tamp="${k}" data-tipo="${key}" data-has="1" class="po-tamp-zone po-tamp-zone-on">`
        + rect(z.a0, z.a1, z.y0, z.y1, 'po-tamp-hit')
        + (lado
          ? label(cx - fs * 0.7, cy, '✕ ' + tampNomeLado(tipo, k), true) + label(cx + fs * 0.7, cy, med, true)
          : label(cx, cy + fs * 0.7, '✕ ' + tampNomeLado(tipo, k)) + label(cx, cy - fs * 0.7, med))
        + '</g>';
    } else {
      const ocupado = !!tampDonoDoLado(all, k);
      svg += `<g data-tamp="${k}" data-tipo="${key}" data-has="0" class="po-tamp-zone${ocupado ? ' po-tamp-zone-busy' : ''}">`
        + rect(z.a0, z.a1, z.y0, z.y1, 'po-tamp-hit', `stroke-dasharray="${sw * 4} ${sw * 3}"`)
        + label(cx, cy, '+ ' + tampNomeLado(tipo, k), lado)
        + '</g>';
    }
  });
  const mid = f.Y0 + H / 2;
  svg += label((f.A0 + f.A1) / 2, mid + fs * 0.75, tampFmt(W) + ' × ' + tampFmt(H));
  let linha;
  if (tipo.key === 'filler') linha = tampFx('front_box');
  else if (tipo.key === 'edge') linha = tampFx('front_top');
  else linha = tampT('depth_line', { d: tampFmt(f.D), p: tampFmt(f.D + TAMP_EXTRA_DEPTH_MM) });
  svg += label((f.A0 + f.A1) / 2, mid - fs * 0.75, linha);
  return `<svg class="po-tamp-svg" viewBox="0 0 ${vbW.toFixed(1)} ${vbH.toFixed(1)}" preserveAspectRatio="xMidYMid meet">${svg}</svg>`;
}

function tampRender() {
  const view = document.getElementById('po-tamp-view');
  if (!view || !tampState) return;
  const slots = tampSlotsSel();
  const f = tampFrame(slots);
  if (f.error) { view.innerHTML = ''; tampMsg(tampT(f.error), true); return; }
  const all = tampFindAll(f, tampState.ids);
  view.classList.toggle('po-tamp-busy', !!tampState.busy);
  view.innerHTML = '<div class="po-tamp-cols">' + TAMP_TIPOS.map((t) => {
    const usado = TAMP_LADOS.some((l) => { const v = all[t.key][l]; return Array.isArray(v) ? v.length : !!v; });
    return `<div class="po-tamp-col${usado ? ' po-tamp-col-on' : ''}"><h3>${tampFx('t_' + t.key)}</h3>`
      + `<div class="po-tamp-demo po-tamp-demo-${t.key}">${tampDemoSvg(t.key)}</div>`
      + `<p class="hint">${tampFx('h_' + t.key)}</p>${tampSvg(f, t.key, all)}</div>`;
  }).join('') + '</div>';
}

// ---------- Ligações ----------
(function attachTamponamento() {
  if (typeof document === 'undefined') return;
  const btn = document.getElementById('po-proj-slot-tamp-btn');
  if (btn) btn.addEventListener('click', (e) => { e.stopPropagation(); openProjectTamponamento(); });
  // Menu do botão direito do grupo (po-proj-group-toolbar): o botão é
  // acrescentado aqui e tratado por este listener próprio.
  const menu = document.getElementById('po-proj-group-toolbar');
  if (menu) {
    menu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-group-action="tamponamento"]');
      if (!b) return;
      menu.style.display = 'none';
      openProjectTamponamento();
    });
    if (typeof MutationObserver === 'function') {
      new MutationObserver(() => {
        if (!menu.innerHTML || menu.querySelector('[data-group-action="tamponamento"]')) return;
        const nb = document.createElement('button');
        nb.type = 'button';
        nb.className = 'po-proj-group-toolbar-btn';
        nb.setAttribute('data-group-action', 'tamponamento');
        nb.textContent = tampT('group_btn');
        menu.appendChild(nb);
      }).observe(menu, { childList: true });
    }
  }
})();
