// ==========================================================================
// GEOMETRIA DA PAREDE — coluna, viga, sanca, escada, lareira... (2026-10-24)
// ==========================================================================
// Matt: "aqui em Wall, quero mais um botão de geometria ... uma coluna, um
// bloco, uma viga ... algo dedicado aqui, pra se integrar com a parede, que
// seja mais parede do que objeto. Não aparecer no orçamento" + "tira tudo
// que tem em móveis. Vamos criar isso separado só pras paredes, como fizemos
// com floor" + "cor da parede (depois acrescentar textura, ex.: tijolinho na
// lareira)".
//
// SEPARADO dos módulos de propósito: não é projectSlots, não tem preço, não
// entra em pedido/plano de corte/Proposta/etiqueta — não existe pra nada
// disso. Mora em projectGeometria (lista própria) e é salvo no projeto em
// user_projects.geometria (migration 222).
//
// Cada elemento: { id, tipo, wall_index, x_mm, y_mm, w_mm, h_mm, d_mm, p:{} }
//   x_mm = borda esquerda ao longo da parede (mesmo referencial do x_mm dos
//          módulos), y_mm = altura do chão, w/h/d = largura/altura/
//          profundidade (pra fora da parede), p = parâmetros do tipo.
// Desenho: viewer3d_composition.setArchitectureBuilder → geometriaMontar
// monta tudo no mundo a cada render (cor da parede, sem custo).
// Arco de passagem e nicho RECORTAM a parede: geometriaAberturasDaParede
// entra em projectWallOpeningsWithSlots (portal-08).
// ==========================================================================

let projectGeometria = [];
let geometriaSelId = null;

const GEO_TXT = {
  pt: {
    btn: 'Geometria', title: 'Geometria da parede', subtitle: 'Elementos da construção — mesma cor da parede, fora do orçamento. Escolha um para adicionar na parede ativa. No 3D: clique para selecionar, arraste para mover (para outra parede ou solto no chão), setas vermelhas esticam, Delete remove.',
    add: 'Adicionar', in_project: 'No projeto', empty: 'Nenhum elemento ainda.', wall: 'Parede', pos: 'Distância da esquerda', y: 'Altura do chão',
    w: 'Largura', h: 'Altura', d: 'Profundidade', diam: 'Diâmetro', length: 'Comprimento', total_h: 'Altura total', stair_w: 'Largura da escada',
    rail_h: 'Altura do corrimão', rail_off: 'Afastamento da parede', rise: 'Subida (inclinação)', depth_niche: 'Profundidade do nicho',
    top: 'Topo', top_arch: 'Em arco', top_flat: 'Reto', goes_up: 'Sobe para', right: 'Direita', left: 'Esquerda',
    dup: 'Duplicar', del: 'Remover', steps: 'degraus', floor: 'Chão (solto)', rot: 'Giro', wall_n: 'Parede {n}',
    t_pilar: 'Pilar', t_coluna_redonda: 'Coluna redonda', t_viga: 'Viga', t_sanca: 'Sanca / rebaixo', t_chase: 'Caixa de tubulação',
    t_mureta: 'Mureta', t_arco: 'Arco de passagem', t_nicho: 'Nicho', t_escada_reta: 'Escada reta', t_corrimao: 'Corrimão', t_lareira: 'Lareira',
    t_bancada: 'Bancada (pedra)', stone: 'Pedra (cor do box inteiro)', thick: 'Altura / espessura',
    t_imagem: 'Quadro / TV / imagem', tex: 'Textura própria', tex_pick: 'Escolher', tex_none: 'Cor da parede', tex_off: 'Tirar', img: 'Imagem', img_pick: 'Escolher imagem', img_none: 'Nenhuma imagem ainda', modo: 'Tipo', m_quadro: 'Quadro com moldura', m_tv: 'TV (tela)', m_painel: 'Painel / adesivo', moldura: 'Moldura', mo_preta: 'Preta', mo_branca: 'Branca', mo_madeira: 'Madeira', mo_dourada: 'Dourada', tex_hint: 'Textura enviada por você (Minhas texturas). A medida real dela vale aqui.', tex_use: '🖼 Usar minha textura', tex_up: 'Enviar textura'
  },
  en: {
    btn: 'Geometry', title: 'Wall geometry', subtitle: 'Building elements — same color as the wall, not in the quote. Pick one to add on the active wall. In 3D: click to select, drag to move (onto another wall or freestanding on the floor), red arrows stretch, Delete removes.',
    add: 'Add', in_project: 'In this project', empty: 'No elements yet.', wall: 'Wall', pos: 'Distance from left', y: 'Height from floor',
    w: 'Width', h: 'Height', d: 'Depth', diam: 'Diameter', length: 'Length', total_h: 'Total height', stair_w: 'Stair width',
    rail_h: 'Handrail height', rail_off: 'Distance from wall', rise: 'Rise (slope)', depth_niche: 'Niche depth',
    top: 'Top', top_arch: 'Arched', top_flat: 'Flat', goes_up: 'Goes up to the', right: 'Right', left: 'Left',
    dup: 'Duplicate', del: 'Remove', steps: 'steps', floor: 'Floor (freestanding)', rot: 'Rotation', wall_n: 'Wall {n}',
    t_pilar: 'Pillar', t_coluna_redonda: 'Round column', t_viga: 'Beam', t_sanca: 'Soffit / bulkhead', t_chase: 'Pipe chase',
    t_mureta: 'Half wall', t_arco: 'Archway', t_nicho: 'Niche', t_escada_reta: 'Straight stairs', t_corrimao: 'Handrail', t_lareira: 'Fireplace',
    t_bancada: 'Countertop (stone)', stone: 'Stone (color of the whole box)', thick: 'Height / thickness',
    t_imagem: 'Picture / TV / image', tex: 'Custom texture', tex_pick: 'Choose', tex_none: 'Wall color', tex_off: 'Remove', img: 'Image', img_pick: 'Choose image', img_none: 'No image yet', modo: 'Type', m_quadro: 'Framed picture', m_tv: 'TV (screen)', m_painel: 'Panel / decal', moldura: 'Frame', mo_preta: 'Black', mo_branca: 'White', mo_madeira: 'Wood', mo_dourada: 'Gold', tex_hint: 'Texture you uploaded (My textures). Its real size is used here.', tex_use: '🖼 Use my texture', tex_up: 'Upload texture'
  },
  es: {
    btn: 'Geometría', title: 'Geometría de la pared', subtitle: 'Elementos de la construcción — mismo color de la pared, fuera del presupuesto. Elige uno para agregar en la pared activa. En el 3D: clic para seleccionar, arrastra para mover (a otra pared o suelto en el piso), las flechas rojas estiran, Supr elimina.',
    add: 'Agregar', in_project: 'En el proyecto', empty: 'Ningún elemento todavía.', wall: 'Pared', pos: 'Distancia desde la izquierda', y: 'Altura del piso',
    w: 'Ancho', h: 'Alto', d: 'Profundidad', diam: 'Diámetro', length: 'Largo', total_h: 'Alto total', stair_w: 'Ancho de la escalera',
    rail_h: 'Altura del pasamanos', rail_off: 'Separación de la pared', rise: 'Subida (inclinación)', depth_niche: 'Profundidad del nicho',
    top: 'Remate', top_arch: 'En arco', top_flat: 'Recto', goes_up: 'Sube hacia la', right: 'Derecha', left: 'Izquierda',
    dup: 'Duplicar', del: 'Quitar', steps: 'escalones', floor: 'Piso (suelto)', rot: 'Giro', wall_n: 'Pared {n}',
    t_pilar: 'Pilar', t_coluna_redonda: 'Columna redonda', t_viga: 'Viga', t_sanca: 'Plafón / bajada', t_chase: 'Caja de tuberías',
    t_mureta: 'Muro bajo', t_arco: 'Arco de paso', t_nicho: 'Nicho', t_escada_reta: 'Escalera recta', t_corrimao: 'Pasamanos', t_lareira: 'Chimenea',
    t_bancada: 'Encimera (piedra)', stone: 'Piedra (color de todo el bloque)', thick: 'Alto / espesor',
    t_imagem: 'Cuadro / TV / imagen', tex: 'Textura propia', tex_pick: 'Elegir', tex_none: 'Color de la pared', tex_off: 'Quitar', img: 'Imagen', img_pick: 'Elegir imagen', img_none: 'Ninguna imagen todavía', modo: 'Tipo', m_quadro: 'Cuadro con marco', m_tv: 'TV (pantalla)', m_painel: 'Panel / vinilo', moldura: 'Marco', mo_preta: 'Negro', mo_branca: 'Blanco', mo_madeira: 'Madera', mo_dourada: 'Dorado', tex_hint: 'Textura subida por ti (Mis texturas). Se usa su medida real.', tex_use: '🖼 Usar mi textura', tex_up: 'Subir textura'
  }
};
function geoT(k, vars) {
  const lang = (typeof I18n !== 'undefined' && I18n.getLanguage && I18n.getLanguage()) || 'pt';
  let t = (GEO_TXT[lang] && GEO_TXT[lang][k]) || GEO_TXT.pt[k] || k;
  if (vars) Object.keys(vars).forEach((v) => { t = t.replace('{' + v + '}', vars[v]); });
  return t;
}

function geoTeto() {
  try { return Number(roomSettings && roomSettings.ceiling_mm) || 2438; } catch (e) { return 2438; }
}

// Ícones 24×24 no mesmo traço da barra
const GEO_ICONES = {
  pilar: '<rect x="8" y="3" width="8" height="18" rx="0.5"/><path d="M5 21h14"/>',
  coluna_redonda: '<ellipse cx="12" cy="5" rx="4" ry="1.5"/><path d="M8 5v14M16 5v14"/><ellipse cx="12" cy="19" rx="4" ry="1.5"/>',
  viga: '<path d="M3 4h18M3 4v4h18V4"/><path d="M6 8v12M18 8v12" stroke-dasharray="2 2"/>',
  sanca: '<path d="M3 3h18"/><path d="M3 3v5h18V3"/><rect x="4" y="9" width="7" height="6"/><rect x="13" y="9" width="7" height="6"/>',
  chase: '<path d="M4 3v18M4 3h7v18"/><path d="M7 6v12" stroke-dasharray="2 2"/>',
  mureta: '<path d="M3 21h18"/><rect x="5" y="12" width="14" height="9"/>',
  arco: '<path d="M4 21V10a8 8 0 0 1 16 0v11"/><path d="M8 21v-9a4 4 0 0 1 8 0v9"/>',
  nicho: '<rect x="3" y="3" width="18" height="18" rx="0.5"/><rect x="8" y="7" width="8" height="10"/><path d="M8 7l2 2h4l2-2M10 9v8M14 9v8"/>',
  escada_reta: '<path d="M3 21h4v-4h4v-4h4V9h4V5h2"/>',
  corrimao: '<path d="M3 9h18"/><path d="M6 9v4M18 9v4M12 9v4"/><path d="M3 21h18"/>',
  lareira: '<path d="M5 21V8h14v13"/><path d="M3 8h18"/><path d="M9 21v-6a3 3 0 0 1 6 0v6"/>',
  bancada: '<path d="M3 8l3-3h15l-3 3z"/><path d="M3 8h15v4H3z"/><path d="M18 8l3-3v4l-3 3"/>',
  imagem: '<rect x="3" y="4" width="18" height="13" rx="1"/><path d="M6 14l4-4 3 3 2-2 3 3"/><circle cx="15.5" cy="7.8" r="1.2"/><path d="M9 20h6"/>'
};

// Campos de cada tipo: [chave do elemento, rótulo]. 'y' só onde faz sentido.
const GEO_TIPOS = {
  pilar:          { campos: [['w', 'w'], ['d', 'd'], ['h', 'h']], def: () => ({ w: 300, d: 300, h: geoTeto(), y: 0 }) },
  coluna_redonda: { campos: [['w', 'diam'], ['h', 'h']], def: () => ({ w: 300, d: 300, h: geoTeto(), y: 0 }) },
  viga:           { campos: [['w', 'length'], ['h', 'h'], ['d', 'd'], ['y', 'y']], def: () => ({ w: 2000, h: 250, d: 300, y: geoTeto() - 250 }) },
  sanca:          { campos: [['w', 'length'], ['h', 'h'], ['d', 'd'], ['y', 'y']], def: () => ({ w: 2400, h: 305, d: 330, y: geoTeto() - 305 }) },
  chase:          { campos: [['w', 'w'], ['d', 'd'], ['h', 'h']], def: () => ({ w: 300, d: 250, h: geoTeto(), y: 0 }) },
  mureta:         { campos: [['w', 'length'], ['h', 'h'], ['d', 'd']], def: () => ({ w: 1500, h: 1067, d: 114, y: 0 }) },
  arco:           { campos: [['w', 'w'], ['h', 'h']], extra: 'topo', abertura: 'door', def: () => ({ w: 914, h: 2134, d: 0, y: 0, p: { topo: 'arco' } }) },
  nicho:          { campos: [['w', 'w'], ['h', 'h'], ['d', 'depth_niche'], ['y', 'y']], abertura: 'nicho', def: () => ({ w: 600, h: 600, d: 100, y: 1200 }) },
  escada_reta:    { campos: [['w', 'length'], ['h', 'total_h'], ['d', 'stair_w']], extra: 'sobe', def: () => ({ w: 3048, h: Math.min(geoTeto(), 2743), d: 914, y: 0, p: { sobe: 'direita' } }) },
  corrimao:       { campos: [['w', 'length'], ['h', 'rail_h'], ['d', 'rail_off'], ['y', 'y'], ['p.subida', 'rise']], def: () => ({ w: 3000, h: 914, d: 75, y: 0, p: { subida: 0 } }) },
  lareira:        { campos: [['w', 'w'], ['d', 'd'], ['h', 'h']], def: () => ({ w: 1524, d: 400, h: geoTeto(), y: 0 }) },
  // BANCADA / COUNTERTOP (29/11, Matt: "preciso de uma geometria countertop, um box editável
  // largura, altura e profundidade, com as mesmas cores do countertop, escolher a cor pro box
  // todo"). Pedras = BANCADA_CATALOGO do portal-30; padrão = a pedra da bancada do projeto.
  bancada:        { campos: [['w', 'length'], ['d', 'd'], ['h', 'thick'], ['y', 'y']], extra: 'pedra',
    def: () => ({ w: 1500, d: 635, h: 30, y: 884, p: { pedra: (typeof projectBancada !== 'undefined' && projectBancada && projectBancada.pedra) || null } }) },
  // QUADRO / TV / IMAGEM (29/11, Matt: "pra colocar dentro da tv ou quadro") — a
  // imagem (Minhas texturas, portal-65) vai ESTICADA na frente, sem repetir.
  imagem:         { campos: [['w', 'w'], ['h', 'h'], ['d', 'd'], ['y', 'y']], extra: 'imagem',
    def: () => ({ w: 1000, d: 40, h: 600, y: 1200, p: { modo: 'quadro', moldura: 'preta', tex: null } }) }
};
const GEO_ORDEM = ['pilar', 'coluna_redonda', 'viga', 'sanca', 'chase', 'mureta', 'arco', 'nicho', 'escada_reta', 'corrimao', 'lareira', 'bancada', 'imagem'];
let geoPedraAba = null;   // aba de pedras aberta no painel da bancada

// Material de pedra do box (mesma textura da bancada): na vista 3D usa o cache do
// portal-30 (redesenha quando a imagem chega); no render realista usa o carregador
// do photoreal (ctx.carregaTextura — o THREE de lá é outro).
function geoMatPedra(THREE, ctx, el) {
  if (typeof bancadaPedra !== 'function') return null;
  const pedra = bancadaPedra(el.p && el.p.pedra);
  let mapa = null;
  try {
    if (ctx && ctx.carregaTextura) {
      mapa = ctx.carregaTextura(typeof bancadaImg === 'function' ? bancadaImg(pedra) : 'assets/stones/' + pedra.id + '.jpg?v=1');
      if (mapa) { const tile = (Number(pedra.t) || 1500) / 1000; mapa.wrapS = mapa.wrapT = THREE.RepeatWrapping; mapa.repeat.set(1 / tile, 1 / ((Number(pedra.th) || Number(pedra.t) || 1500) / 1000)); }
    } else if (!(ctx && ctx.foto) && typeof bancadaTextura === 'function') {
      mapa = bancadaTextura(THREE, pedra, ctx && ctx.renderer);
    }
  } catch (e) { mapa = null; }
  return new THREE.MeshStandardMaterial({ map: mapa, color: 0xffffff, roughness: Math.max(0.35, Number(pedra.r) || 0.4), metalness: 0 });
}
// UV em METROS em cada face (a textura tem repeat = 1/tamanho do ladrilho): a pedra
// sai na escala real em qualquer medida, sem esticar.
function geoUvMetros(geo, w, h, d) {
  const uv = geo.attributes.uv;
  if (!uv) return;
  const tam = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];   // px nx py ny pz nz
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, uv.getX(i) * tam[f][0], uv.getY(i) * tam[f][1]);
  }
  uv.needsUpdate = true;
}

function geoNovoId() { return 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function geoParedes() {
  try { return (typeof getProjectWallGeometry === 'function' ? getProjectWallGeometry() : []) || []; } catch (e) { return []; }
}

// 29/11 (Matt: "deixa ela ser inserida naquela tela e faz ela se comportar como
// uma decoração"): o cartão "Bancada (pedra)" insere o MÓDULO de decoração
// "Countertop Stone Block" (migration 362) — colide, arrasta, reposiciona com o
// botão direito, duplica, agrupa como qualquer módulo; cor = pedra (mesmas da
// bancada), já com a pedra da bancada do projeto. Sem a 362 cai no box antigo.
async function adicionarBlocoPedra() {
  const mod = (typeof allModules !== 'undefined' ? allModules : []).find((m) => m.name === 'Countertop Stone Block');
  if (!mod || typeof insertProjectModuleDefault !== 'function') return false;
  geoFecharJanela();
  const slot = await insertProjectModuleDefault(mod.id);
  if (!slot) return true;
  try {
    slot.floor_height_mm = 884;   // altura de bancada (34¾" até o topo de 30 mm) — muda nas setas/painel
    const pedraId = typeof projectBancada !== 'undefined' && projectBancada && projectBancada.pedra;
    const pedra = pedraId && typeof bancadaPedra === 'function' ? bancadaPedra(pedraId) : null;
    const roleId = Object.keys(slot.colorsByRole || {})[0];
    if (pedra && roleId) {
      const opts = (slot.colorOptionsByRole && slot.colorOptionsByRole[roleId]) || [];
      const cor = opts.find((c) => c.name === 'Stone · ' + ((pedra.n && pedra.n.en) || ''));
      if (cor && typeof updateProjectSlotColor === 'function') updateProjectSlotColor(slot, roleId, cor);
    }
    if (typeof markProjectDirty === 'function') markProjectDirty();
    if (typeof renderProjectCanvas === 'function') renderProjectCanvas();
    const w = document.getElementById('po-proj-3d-wrap');
    if (w && w.style.display !== 'none' && typeof generateProject3D === 'function') generateProject3D();
  } catch (e) { console.warn('[bloco de pedra]', e); }
  return true;
}

function adicionarGeometria(tipo) {
  const T = GEO_TIPOS[tipo];
  if (!T) return;
  const d = T.def();
  const paredes = geoParedes();
  const wi = (typeof projectActiveWallIndex !== 'undefined' && paredes.some((p) => p.wallIndex === projectActiveWallIndex)) ? projectActiveWallIndex : ((paredes[0] && paredes[0].wallIndex) || 0);
  const wall = paredes.find((p) => p.wallIndex === wi);
  const larg = wall ? Number(wall.widthM) * 1000 : 3000;
  const el = {
    id: geoNovoId(), tipo, wall_index: wi,
    x_mm: Math.max(0, Math.round((larg - d.w) / 2)), y_mm: d.y || 0,
    w_mm: d.w, h_mm: d.h, d_mm: d.d, p: Object.assign({}, d.p || {})
  };
  projectGeometria.push(el);
  geometriaSelId = el.id;
  geometriaMudou();
}

function geometriaMudou() {
  try { if (typeof markProjectDirty === 'function') markProjectDirty(); } catch (e) { /* ok */ }
  try { if (typeof renderProjectCanvas === 'function') renderProjectCanvas(); } catch (e) { /* ok */ }
  try {
    const w = document.getElementById('po-proj-3d-wrap');
    if (w && w.style.display !== 'none' && typeof generateProject3D === 'function') generateProject3D();
  } catch (e) { /* ok */ }
}

// Salvar / abrir (portal-09) e projeto novo (portal-08)
function getProjectGeometriaForSave() {
  return projectGeometria.length ? JSON.parse(JSON.stringify(projectGeometria)) : null;
}
function restoreProjectGeometria(v) {
  projectGeometria = Array.isArray(v) ? v.filter((e) => e && GEO_TIPOS[e.tipo]).map((e) => Object.assign({ p: {} }, e)) : [];
  geometriaSelId = null;
  const m = document.getElementById('po-geo-modal');
  if (m && m.classList.contains('open')) renderJanelaGeometria();
}

// Recortes na parede (arco de passagem, nicho) — ver projectWallOpeningsWithSlots
function geometriaAberturasDaParede(idx) {
  return projectGeometria
    .filter((e) => GEO_TIPOS[e.tipo] && GEO_TIPOS[e.tipo].abertura && !e.piso && Number(e.wall_index) === Number(idx))
    .map((e) => ({
      id: 'geo_' + e.id,
      type: GEO_TIPOS[e.tipo].abertura,
      x_mm: Number(e.x_mm) || 0,
      width_mm: Number(e.w_mm) || 0,
      height_mm: Number(e.h_mm) || 0,
      sill_mm: e.tipo === 'arco' ? 0 : (Number(e.y_mm) || 0),
      fromGeometria: true
    }));
}

// ---------------------------------------------------------------- 3D
// Local de cada elemento: x 0..w ao longo da parede (da esquerda), y pra
// cima a partir de y_mm, z 0..d saindo da parede pra dentro do ambiente.
function geometriaMontar(THREE, ctx) {
  if (!projectGeometria.length) return null;
  const paredes = geoParedes();
  const raiz = new THREE.Group();
  raiz.userData.isGeometria = true;
  const matParede = new THREE.MeshStandardMaterial({ color: ctx.wallColor, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  // TEXTURA PRÓPRIA (29/11, portal-65): elemento com p.tex troca o material da
  // parede pelo dele; o UV é refeito em metros / medida real da textura no fim.
  let matBase = matParede;
  const matEscuro = new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  const matPedra = new THREE.MeshStandardMaterial({ color: 0x8d8780, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  const matLinha = new THREE.LineBasicMaterial({ color: 0x9c968b });
  const matSeta = new THREE.MeshBasicMaterial({ color: 0xe53935, depthTest: false, transparent: true });
  const comContorno = (mesh) => {
    try {
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30), matLinha);
      mesh.add(e);
    } catch (err) { /* sem contorno */ }
    return mesh;
  };
  const caixa = (g, x0, y0, z0, w, h, d, mat) => {
    if (!(w > 0.0005 && h > 0.0005 && d > 0.0005)) return null;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || matBase);
    m.position.set(x0 + w / 2, y0 + h / 2, z0 + d / 2);
    g.add(comContorno(m));
    return m;
  };
  const cilindro = (g, cx, cy, cz, r, len, eixo, mat) => {
    const geo = new THREE.CylinderGeometry(r, r, len, 28);
    if (eixo === 'x') geo.rotateZ(Math.PI / 2);
    if (eixo === 'z') geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat || matBase);
    m.position.set(cx, cy, cz);
    g.add(comContorno(m));
    return m;
  };

  const montaUm = (el, wall) => {
    const w = (Number(el.w_mm) || 0) / 1000, h = (Number(el.h_mm) || 0) / 1000, d = (Number(el.d_mm) || 0) / 1000;
    const g = new THREE.Group();
    const p = el.p || {};
    const texL = (window.LegnoTexturas && el.tipo !== 'imagem' && p.tex && p.tex.url) ? window.LegnoTexturas : null;
    const mapaTex = texL ? texL.mapa(THREE, p.tex.url, ctx) : null;
    matBase = mapaTex ? new THREE.MeshStandardMaterial({ map: mapaTex, color: 0xffffff, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }) : matParede;
    switch (el.tipo) {
      case 'pilar': case 'chase': case 'viga': case 'sanca': case 'mureta':
        caixa(g, 0, 0, 0, w, h, d);
        break;
      case 'coluna_redonda': {
        const r = w / 2;
        const hb = Math.min(0.12, h * 0.1), hc = Math.min(0.08, h * 0.06);
        caixa(g, -0.02, 0, 0, w + 0.04, hb, w + 0.02);             // base (plinto)
        cilindro(g, r, h / 2, r, r * 0.86, h - hb - hc + 0.002, 'y').position.y = hb + (h - hb - hc) / 2; // fuste
        caixa(g, -0.02, h - hc, 0, w + 0.04, hc, w + 0.02);        // capitel
        break;
      }
      case 'arco': {
        const esp = ctx.wallThicknessM || 0.15;
        if (p.topo !== 'reto' && w > 0.05) {
          const r = Math.min(w / 2, h);
          const sh = new THREE.Shape();
          const m = 0.012; // tampa passa 12 mm do vão: o traço do retângulo fica por trás dela, não na borda
          sh.moveTo(-m, h - r); sh.lineTo(-m, h + m); sh.lineTo(w + m, h + m); sh.lineTo(w + m, h - r); sh.lineTo(w, h - r);
          sh.absarc(w / 2, h - r, r, 0, Math.PI, false);
          sh.lineTo(-m, h - r);
          // Tampa os cantos do vão retangular. Passa 2 mm pra fora das duas
          // faces da parede: cobre o traço do retângulo que a parede desenha
          // (Matt: "no arco vejo as linhas"). Contorno só da CURVA.
          const folga = 0.001;
          // Duas placas planas (frente e trás, sem faces laterais pra não
          // aparecer "fresta") + a faixa curva do intradorso.
          const mat = matBase.clone();
          mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -1;
          [folga, -esp - folga].forEach((z) => {
            const pg = new THREE.ShapeGeometry(sh, 48);
            pg.translate(0, 0, z);
            g.add(new THREE.Mesh(pg, mat));
          });
          const tira = [];
          const N = 48;
          for (let i = 0; i < N; i++) {
            const a0 = Math.PI * i / N, a1 = Math.PI * (i + 1) / N;
            const p0 = [w / 2 + r * Math.cos(a0), h - r + r * Math.sin(a0)], p1 = [w / 2 + r * Math.cos(a1), h - r + r * Math.sin(a1)];
            const zf = folga, zt = -esp - folga;
            tira.push(p0[0], p0[1], zf, p1[0], p1[1], zf, p1[0], p1[1], zt, p0[0], p0[1], zf, p1[0], p1[1], zt, p0[0], p0[1], zt);
          }
          const tg = new THREE.BufferGeometry();
          tg.setAttribute('position', new THREE.Float32BufferAttribute(tira, 3));
          tg.computeVertexNormals();
          g.add(new THREE.Mesh(tg, matBase));
          const pts = [];
          for (let i = 0; i <= 48; i++) { const a = Math.PI * i / 48; pts.push(new THREE.Vector3(w / 2 + r * Math.cos(a), h - r + r * Math.sin(a), 0)); }
          [folga, -esp - folga].forEach((z) => {
            const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((q) => new THREE.Vector3(q.x, q.y, z))), matLinha);
            g.add(ln);
          });
        }
        break;
      }
      case 'nicho': {
        const esp = ctx.wallThicknessM || 0.15;
        const prof = Math.min(Math.max(d, 0.02), esp - 0.01);
        const t = 0.006;
        caixa(g, 0, 0, -esp, w, h, esp - prof);      // fundo (fecha o vão até a face de fora)
        caixa(g, 0, 0, -prof, w, t, prof);           // base
        caixa(g, 0, h - t, -prof, w, t, prof);       // teto
        caixa(g, 0, 0, -prof, t, h, prof);           // lado esq.
        caixa(g, w - t, 0, -prof, t, h, prof);       // lado dir.
        break;
      }
      case 'escada_reta': {
        const n = Math.max(2, Math.round(h / 0.19));
        const espelho = h / n, piso = w / n;
        const paraDireita = p.sobe !== 'esquerda';
        // UM bloco só (Matt: "deixa um bloco só") — perfil dos degraus
        // extrudado na largura da escada; contorno só nas quinas dos degraus.
        const fx = (x) => paraDireita ? x : w - x;
        const pts = [[0, 0], [w, 0], [w, h]];
        for (let i = n - 1; i >= 0; i--) { pts.push([i * piso, (i + 1) * espelho]); pts.push([i * piso, i * espelho]); }
        pts.pop();
        const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(fx(x), y)));
        if (d > 0.01) {
          g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }), matBase));
          // Contorno feito à mão: o EdgesGeometry riscava a diagonal da
          // triangulação (cantos internos dos degraus ficam alinhados).
          const seg = [];
          const P = pts.map(([x, y]) => [fx(x), y]);
          P.forEach(([x, y], i) => {
            const [x2, y2] = P[(i + 1) % P.length];
            seg.push(x, y, 0, x2, y2, 0, x, y, d, x2, y2, d, x, y, 0, x, y, d);
          });
          const bg = new THREE.BufferGeometry();
          bg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
          g.add(new THREE.LineSegments(bg, matLinha));
        }
        break;
      }
      case 'corrimao': {
        const sub = (Number(p.subida) || 0) / 1000;
        const ang = Math.atan2(sub, Math.max(w, 0.01));
        const comp = Math.hypot(w, sub);
        const trilho = cilindro(g, w / 2, h + sub / 2, d, 0.022, comp, 'x');
        trilho.rotation.z = ang;
        const nSup = Math.max(2, Math.ceil(w / 1.2) + 1);
        for (let i = 0; i < nSup; i++) {
          const x = 0.1 + (w - 0.2) * (i / (nSup - 1));
          const y = h + sub * (x / Math.max(w, 0.01)) - 0.04;
          cilindro(g, x, y, d / 2, 0.008, d, 'z');
          cilindro(g, x, y, 0.004, 0.03, 0.008, 'z');   // roseta na parede
        }
        break;
      }
      case 'bancada': {
        if (!(w > 0.0005 && h > 0.0005 && d > 0.0005)) break;
        const geo = new THREE.BoxGeometry(w, h, d);
        geoUvMetros(geo, w, h, d);
        const m = new THREE.Mesh(geo, (p.tex && p.tex.url) ? matBase : (geoMatPedra(THREE, ctx, el) || matParede));
        m.position.set(w / 2, h / 2, d / 2);
        g.add(ctx && ctx.foto ? m : comContorno(m));
        break;
      }
      case 'imagem': {
        if (!(w > 0.01 && h > 0.01)) break;
        const modo = p.modo || 'quadro';
        const mapa = (window.LegnoTexturas && p.tex && p.tex.url) ? window.LegnoTexturas.mapa(THREE, p.tex.url, ctx) : null;
        const matImg = new THREE.MeshStandardMaterial({ map: mapa, color: mapa ? 0xffffff : (modo === 'tv' ? 0x1a1b1d : 0xdcd8d0), roughness: modo === 'tv' ? 0.22 : 0.6, metalness: 0 });
        if (modo === 'tv' && mapa) { matImg.emissive = new THREE.Color(0xffffff); matImg.emissiveMap = mapa; matImg.emissiveIntensity = 0.35; }
        const corMold = { preta: 0x1c1c1c, branca: 0xf3f1ec, madeira: 0x8a5a36, dourada: 0xb08d4a }[p.moldura] || 0x1c1c1c;
        const matM = new THREE.MeshStandardMaterial({ color: modo === 'tv' ? 0x111214 : corMold, roughness: modo === 'tv' ? 0.35 : 0.55, metalness: modo === 'tv' ? 0.2 : 0 });
        const dd = Math.max(d, 0.004);
        let bw = 0, zImg = dd + 0.0015;
        if (modo === 'tv') { caixa(g, 0, 0, 0, w, h, dd, matM); bw = Math.min(0.012, w * 0.02, h * 0.02); }
        else if (modo === 'quadro') {
          bw = Math.min(0.045, w * 0.08, h * 0.08);
          caixa(g, 0, 0, 0, w, bw, dd, matM); caixa(g, 0, h - bw, 0, w, bw, dd, matM);
          caixa(g, 0, bw, 0, bw, h - 2 * bw, dd, matM); caixa(g, w - bw, bw, 0, bw, h - 2 * bw, dd, matM);
          caixa(g, bw, bw, 0, w - 2 * bw, h - 2 * bw, Math.min(0.006, dd), matM);   // fundo
          zImg = Math.min(0.006, dd) + 0.0015;
        } else caixa(g, 0, 0, 0, w, h, dd, matParede);
        const iw = w - 2 * bw, ih = h - 2 * bw;
        if (iw > 0.005 && ih > 0.005) {
          const pl = new THREE.Mesh(new THREE.PlaneGeometry(iw, ih), matImg);
          pl.position.set(w / 2, h / 2, zImg);
          g.add(pl);
        }
        break;
      }
      case 'lareira': {
        const fw = Math.min(0.9, w * 0.6), fh = Math.min(0.78, h * 0.35);
        const rec = Math.min(0.32, Math.max(d - 0.06, 0.05));
        const xl = (w - fw) / 2;
        // Corpo num bloco só (sem emenda entre as partes): contorno em "U
        // invertido" com a boca da lareira, extrudado na profundidade.
        const sh = new THREE.Shape([[0, 0], [xl, 0], [xl, fh], [xl + fw, fh], [xl + fw, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => new THREE.Vector2(x, y)));
        if (d > 0.01) g.add(comContorno(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }), matBase)));
        caixa(g, xl, 0, 0, fw, fh, d - rec, matEscuro);    // fundo da boca (escuro)
        const yM = Math.min(1.37, h - 0.12);
        caixa(g, -0.08, yM, 0, w + 0.16, 0.06, d + 0.08);  // prateleira (mantel)
        caixa(g, -0.15, 0, d, w + 0.3, 0.03, 0.45, matPedra); // soleira (hearth)
        break;
      }
      default: return null;
    }
    if (mapaTex && texL) texL.uvNoGrupo(g, mapaTex, p.tex);
    // Realce de seleção (contorno vermelho, igual módulo) — nasce escondido;
    // geoMostraSelecao liga no selecionado sem refazer a cena.
    try {
      const bb = new THREE.Box3().setFromObject(g);
      if (!bb.isEmpty()) {
        const sz = bb.getSize(new THREE.Vector3()).addScalar(0.02), c = bb.getCenter(new THREE.Vector3());
        const realce = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sz.x, sz.y, sz.z)),
          new THREE.LineBasicMaterial({ color: 0xe53935, depthTest: false, transparent: true }));
        realce.position.copy(c);
        realce.renderOrder = 20;
        realce.visible = el.id === geometriaSelId;
        realce.userData.geoRealce = true;
        g.add(realce);
      }
    } catch (e) { /* sem realce */ }
    // SETAS DE ESTICAR (24/10, Matt: "deixa setas de esticar nos 3 sentidos")
    // — largura (esq./dir.), altura (cima; + baixo nos que têm altura do
    // chão) e profundidade (frente). Só aparecem no selecionado.
    geoSetasDo(el).forEach(([nome, x, y, z]) => {
      const cone = new THREE.ConeGeometry(0.06, 0.16, 18);
      cone.translate(0, 0.08, 0);
      if (nome === 'dir') cone.rotateZ(-Math.PI / 2);
      else if (nome === 'esq') cone.rotateZ(Math.PI / 2);
      else if (nome === 'baixo') cone.rotateZ(Math.PI);
      else if (nome === 'frente') cone.rotateX(Math.PI / 2);
      const seta = new THREE.Mesh(cone, matSeta);
      const off = 0.05;
      seta.position.set(x + (nome === 'dir' ? off : nome === 'esq' ? -off : 0), y + (nome === 'cima' ? off : nome === 'baixo' ? -off : 0), z + (nome === 'frente' ? off : 0));
      seta.renderOrder = 21;
      seta.visible = el.id === geometriaSelId;
      seta.raycast = function () {};
      seta.userData.geoRealce = true;
      seta.userData.geoSeta = nome;
      g.add(seta);
    });
    geoPosiciona(g, el, wall);
    g.userData.geometriaId = el.id;
    return g;
  };
  geoMontaUmAtual = (el, wall) => montaUm(el, wall);
  projectGeometria.forEach((el) => {
    const wall = paredes.find((p) => p.wallIndex === Number(el.wall_index));
    if (!wall && !el.piso) return;
    const g = montaUm(el, wall);
    if (g) raiz.add(g);
  });
  return raiz;
}
let geoMontaUmAtual = null;

// Onde ficam as setas (coordenadas locais do elemento, em metros).
function geoSetasDo(el) {
  const w = (Number(el.w_mm) || 0) / 1000, h = (Number(el.h_mm) || 0) / 1000, d = (Number(el.d_mm) || 0) / 1000;
  const zc = (el.tipo === 'arco' || el.tipo === 'nicho') ? 0.01 : d / 2;
  const lista = [['dir', w, h / 2, zc], ['esq', 0, h / 2, zc], ['cima', w / 2, h, zc]];
  if (GEO_TIPOS[el.tipo].campos.some(([k]) => k === 'y')) lista.push(['baixo', w / 2, 0, zc]);
  if (el.tipo !== 'arco' && el.tipo !== 'nicho') lista.push(['frente', w / 2, h / 2, d]);
  return lista;
}

// Leva o local (x ao longo, z pra dentro) pro mundo. O giro que põe +Z no
// "pra dentro" pode deixar +X no CONTRA da parede (paredes do lado esquerdo)
// — aí espelha em X pra a esquerda do elemento continuar sendo a ponta A da
// parede (mesmo x_mm dos módulos). Usado no render e no arrastar.
function geoPosiciona(g, el, wall) {
  // SOLTO NO CHÃO (24/10, Matt: "não consigo colocar essa estrutura no plano
  // do chão, só de uma parede pra outra") — fx/fz = CENTRO no piso (mm, mundo),
  // rot_deg = giro. Ex.: pilar no meio do ambiente, escada solta.
  if (el.piso) {
    const rot = (Number(el.rot_deg) || 0) * Math.PI / 180;
    const w = (Number(el.w_mm) || 0) / 1000, d = (Number(el.d_mm) || 0) / 1000;
    const ax = { x: Math.cos(rot), z: -Math.sin(rot) }, az = { x: Math.sin(rot), z: Math.cos(rot) };
    const cx = (Number(el.fx_mm) || 0) / 1000, cz = (Number(el.fz_mm) || 0) / 1000;
    g.rotation.set(0, rot, 0);
    g.scale.set(1, 1, 1);
    g.position.set(cx - ax.x * w / 2 - az.x * d / 2, (Number(el.y_mm) || 0) / 1000, cz - ax.z * w / 2 - az.z * d / 2);
    return;
  }
  const along = { x: Number(wall.alongDirX) || 0, z: Number(wall.alongDirZ) || 0 };
  const into = { x: Number(wall.intoDirX) || 0, z: Number(wall.intoDirZ) || 0 };
  const rot = Math.atan2(into.x, into.z);
  const lx = { x: Math.cos(rot), z: -Math.sin(rot) };
  const sinal = (lx.x * along.x + lx.z * along.z) < 0 ? -1 : 1;
  const xm = (Number(el.x_mm) || 0) / 1000;
  g.rotation.set(0, rot, 0);
  g.scale.set(sinal, 1, 1);
  g.position.set(Number(wall.originX) + along.x * xm, (Number(el.y_mm) || 0) / 1000, Number(wall.originZ) + along.z * xm);
}

(function ligaViewers() {
  [typeof ViewerProjectEdit !== 'undefined' ? ViewerProjectEdit : null,
    typeof ViewerProject !== 'undefined' ? ViewerProject : null].forEach((v) => {
    if (v && v.setArchitectureBuilder) v.setArchitectureBuilder(geometriaMontar);
  });
})();

// ---------------------------------------------------------------- janela
function geoUnidade() { return (document.getElementById('po-unit-select') || {}).value || 'mm'; }
function geoFmt(mm) {
  try { return (typeof formatDimensionNumber === 'function') ? formatDimensionNumber(mm, geoUnidade()) : String(Math.round(mm)); } catch (e) { return String(Math.round(mm)); }
}
function geoParse(txt) {
  try {
    const v = (typeof parseDimensionInput === 'function') ? parseDimensionInput(txt, geoUnidade()) : parseFloat(txt);
    return (v === null || isNaN(v)) ? null : v;
  } catch (e) { return null; }
}
function geoValor(el, chave) {
  if (chave.indexOf('p.') === 0) return Number((el.p || {})[chave.slice(2)]) || 0;
  return Number(el[chave + '_mm']) || 0;
}
function geoSetValor(el, chave, mm) {
  if (chave.indexOf('p.') === 0) { el.p = el.p || {}; el.p[chave.slice(2)] = mm; return; }
  el[chave + '_mm'] = mm;
  if (el.tipo === 'coluna_redonda' && chave === 'w') el.d_mm = mm;
}

function renderJanelaGeometria() {
  const m = document.getElementById('po-geo-modal');
  if (!m) return;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const svg = (k) => '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + (GEO_ICONES[k] || '') + '</svg>';
  const cards = GEO_ORDEM.map((k) => '<button type="button" class="po-geo-tipo" data-add="' + k + '">' + svg(k) + '<span>' + esc(geoT('t_' + k)) + '</span></button>').join('');
  const paredes = geoParedes();
  const uni = geoUnidade();
  const lista = (geoCompacto ? projectGeometria.filter((e) => e.id === geometriaSelId) : projectGeometria).map((el, i) => {
    const T = GEO_TIPOS[el.tipo];
    const aberto = el.id === geometriaSelId;
    let corpo = '';
    if (aberto) {
      const opts = paredes.map((p) => '<option value="' + p.wallIndex + '"' + (!el.piso && Number(el.wall_index) === p.wallIndex ? ' selected' : '') + '>' + esc(geoT('wall_n', { n: p.wallIndex + 1 })) + '</option>').join('')
        + ((el.tipo !== 'arco' && el.tipo !== 'nicho') ? '<option value="piso"' + (el.piso ? ' selected' : '') + '>' + esc(geoT('floor')) + '</option>' : '');
      const campos = (el.piso ? [] : [['x', 'pos']]).concat(T.campos).map(([k, rot]) => {
        const v = k === 'x' ? Number(el.x_mm) || 0 : geoValor(el, k);
        return '<label>' + esc(geoT(rot)) + '<span class="po-geo-inp"><input type="text" data-campo="' + k + '" value="' + esc(geoFmt(v)) + '"><em>' + esc(uni) + '</em></span></label>';
      }).join('');
      let extra = el.piso ? '<label>' + esc(geoT('rot')) + '<span class="po-geo-inp"><input type="number" step="15" data-rot value="' + (Number(el.rot_deg) || 0) + '"><em>°</em></span></label>' : '';
      if (T.extra === 'topo') {
        extra = '<label>' + esc(geoT('top')) + '<select data-p="topo"><option value="arco"' + (el.p.topo !== 'reto' ? ' selected' : '') + '>' + esc(geoT('top_arch')) + '</option><option value="reto"' + (el.p.topo === 'reto' ? ' selected' : '') + '>' + esc(geoT('top_flat')) + '</option></select></label>';
      } else if (T.extra === 'pedra' && typeof BANCADA_CATALOGO !== 'undefined') {
        const atual = typeof bancadaPedra === 'function' ? bancadaPedra(el.p && el.p.pedra) : null;
        if (!geoPedraAba) geoPedraAba = (el.p.tex && window.LegnoTexturas ? 'custom' : null) || (atual && atual.g) || (typeof BANCADA_GRUPOS !== 'undefined' ? BANCADA_GRUPOS[0] : 'quartz');
        const grupos = typeof BANCADA_GRUPOS !== 'undefined' ? BANCADA_GRUPOS : [];
        const nome = (q) => (typeof bancadaNome === 'function' ? bancadaNome(q) : q.id);
        extra = '<div class="po-geo-pedras"><div class="po-geo-pedras-tit">' + esc(geoT('stone')) + (atual ? ': <b>' + esc(nome(atual)) + '</b>' : '') + '</div>'
          + '<div class="po-geo-pedras-abas">' + grupos.map((gq) => '<button type="button" data-gaba="' + gq + '"' + (geoPedraAba === gq ? ' class="ativo"' : '') + '>' + esc(typeof banT === 'function' ? banT('g_' + gq) : gq) + '</button>').join('') + '</div>'
          + '<div class="po-geo-pedras-grid">' + ((geoPedraAba === 'custom' && window.LegnoTexturas) ? (window.LegnoTexturas.listaSync(renderJanelaGeometria).map((x) => '<button type="button" data-geo-lib="' + esc(x.id) + '" title="' + esc(x.n) + '"' + (el.p.tex && String(el.p.tex.id).replace(/^u:/, '') === x.id ? ' class="sel"' : '') + '><img src="' + esc(x.thumb) + '" alt="" loading="lazy"><span>' + esc(x.n || '—') + '</span></button>').join('')
            + '<button type="button" data-geo-tex="' + el.id + '"><span class="po-geo-mais">+</span><span>' + esc(geoT('tex_up')) + '</span></button>') : BANCADA_CATALOGO.filter((q) => q.g === geoPedraAba && !q.url).map((q) => '<button type="button" data-gpedra="' + q.id + '" title="' + esc(nome(q)) + '"' + (atual && atual.id === q.id ? ' class="sel"' : '') + '><img src="' + (typeof bancadaImg === 'function' ? bancadaImg(q, true) : 'assets/stones/' + q.id + '_thumb.jpg?v=1') + '" alt="" loading="lazy"><span>' + esc(nome(q)) + '</span></button>').join('')) + '</div></div>';
      } else if (T.extra === 'imagem') {
        const tx = el.p.tex;
        const so = (v, k, ks) => '<select data-p="' + k + '">' + ks.map((o) => '<option value="' + o + '"' + ((el.p[k] || ks[0]) === o ? ' selected' : '') + '>' + esc(geoT(v + o)) + '</option>').join('') + '</select>';
        extra = '<div class="po-geo-tex po-geo-tex-topo">' + (tx ? '<img src="' + esc(tx.thumb || tx.url) + '" alt="">' : '<i class="po-geo-tex-sem"></i>')
          + '<span><small>' + esc(geoT('img')) + '</small>' + (tx ? '<b>' + esc(tx.n || '—') + '</b>' : '<em>' + esc(geoT('img_none')) + '</em>') + '</span>'
          + '<button type="button" class="po-geo-tex-go" data-geo-tex="' + el.id + '" data-geo-tex-modo="imagem">' + esc(geoT('img_pick')) + '</button></div>'
          + '<label>' + esc(geoT('modo')) + so('m_', 'modo', ['quadro', 'tv', 'painel']) + '</label>'
          + ((el.p.modo || 'quadro') === 'quadro' ? '<label>' + esc(geoT('moldura')) + so('mo_', 'moldura', ['preta', 'branca', 'madeira', 'dourada']) + '</label>' : '');
      } else if (T.extra === 'sobe') {
        const n = Math.max(2, Math.round((Number(el.h_mm) || 0) / 190));
        extra = '<label>' + esc(geoT('goes_up')) + '<select data-p="sobe"><option value="direita"' + (el.p.sobe !== 'esquerda' ? ' selected' : '') + '>' + esc(geoT('right')) + '</option><option value="esquerda"' + (el.p.sobe === 'esquerda' ? ' selected' : '') + '>' + esc(geoT('left')) + '</option></select></label>'
          + '<p class="hint">' + n + ' ' + esc(geoT('steps')) + '</p>';
      }
      // TEXTURA PRÓPRIA no TOPO do painel (30/11, Matt: "ainda não consigo agregar
      // a minha textura") — antes ficava embaixo da grade de pedras, fora da tela.
      let topo = '';
      if (T.extra !== 'imagem' && window.LegnoTexturas) {
        const tx = el.p.tex;
        topo = '<div class="po-geo-tex po-geo-tex-topo" title="' + esc(geoT('tex_hint')) + '">'
          + (tx ? '<img src="' + esc(tx.thumb || tx.url) + '" alt="">' : '<i class="po-geo-tex-sem"></i>')
          + '<span><small>' + esc(geoT('tex')) + '</small>' + (tx ? '<b>' + esc(tx.n || '—') + '</b>' : '<em>' + esc(el.tipo === 'bancada' ? geoT('stone') : geoT('tex_none')) + '</em>') + '</span>'
          + (tx ? '<button type="button" class="secondary" data-geo-tex-off="' + el.id + '">' + esc(geoT('tex_off')) + '</button>' : '')
          + '<button type="button" class="po-geo-tex-go" data-geo-tex="' + el.id + '">' + esc(geoT('tex_use')) + '</button></div>';
      }
      corpo = '<div class="po-geo-campos">' + topo + '<label>' + esc(geoT('wall')) + '<select data-wall>' + opts + '</select></label>' + campos + extra + '</div>'
        + '<div class="po-geo-acoes"><button type="button" class="secondary" data-dup="' + el.id + '">' + esc(geoT('dup')) + '</button><button type="button" class="secondary po-geo-del" data-del="' + el.id + '">' + esc(geoT('del')) + '</button></div>';
    }
    return '<div class="po-geo-item' + (aberto ? ' aberto' : '') + '" data-id="' + el.id + '"><button type="button" class="po-geo-item-cab" data-sel="' + el.id + '">' + svg(el.tipo) + '<span>' + esc(geoT('t_' + el.tipo)) + ' · ' + esc(el.piso ? geoT('floor') : geoT('wall_n', { n: Number(el.wall_index) + 1 })) + '</span><b>' + (aberto ? '▾' : '▸') + '</b></button>' + corpo + '</div>';
  }).join('');
  // Compacto = aberto por clique na geometria no 3D: só a configuração dela.
  const sub = m.querySelector('.po-geo-sub');
  if (sub) sub.style.display = geoCompacto ? 'none' : '';
  if (geoCompacto) {
    if (!lista) { geoFecharJanela(); return; }
    m.querySelector('.po-geo-corpo').innerHTML = lista;
    return;
  }
  m.querySelector('.po-geo-corpo').innerHTML =
    '<h4 class="po-geo-grupo">' + esc(geoT('add')) + '</h4><div class="po-geo-tipos">' + cards + '</div>'
    + '<h4 class="po-geo-grupo">' + esc(geoT('in_project')) + '</h4>'
    + (lista || '<p class="hint">' + esc(geoT('empty')) + '</p>');
}

let geoCompacto = false;
function geoFecharJanela() {
  const m = document.getElementById('po-geo-modal');
  if (!m || !m.classList.contains('open')) return;
  m.classList.remove('open');
  geoCompacto = false;
  if (geometriaSelId) { geometriaSelId = null; geoMostraSelecao(); }
}
function abrirJanelaGeometria(compacto) {
  geoCompacto = !!compacto;
  let m = document.getElementById('po-geo-modal');
  if (!m) {
    m = document.createElement('div');
    m.id = 'po-geo-modal';
    m.innerHTML = '<div class="po-geo-card" role="dialog" aria-modal="true">'
      + '<button type="button" class="po-auth-modal-close po-geo-fechar" aria-label="×">&times;</button>'
      + '<h2></h2><p class="hint po-geo-sub"></p><div class="po-geo-corpo"></div></div>';
    document.body.appendChild(m);
    const fechar = () => geoFecharJanela();
    const achar = (id) => projectGeometria.find((e) => e.id === id);
    m.addEventListener('click', (ev) => {
      if (ev.target.closest('.po-geo-fechar')) { fechar(); return; }
      const add = ev.target.closest('[data-add]');
      if (add && add.dataset.add === 'bancada') {
        adicionarBlocoPedra().then((ok) => { if (!ok) { geoPedraAba = null; adicionarGeometria('bancada'); renderJanelaGeometria(); } });
        return;
      }
      if (add) { adicionarGeometria(add.dataset.add); renderJanelaGeometria(); return; }
      const aba = ev.target.closest('[data-gaba]');
      if (aba) { geoPedraAba = aba.dataset.gaba; renderJanelaGeometria(); return; }
      const gp = ev.target.closest('[data-gpedra]');
      if (gp) {
        const it = gp.closest('.po-geo-item'); const el = it && achar(it.dataset.id);
        if (el) { el.p = el.p || {}; el.p.pedra = gp.dataset.gpedra; { const pq = (typeof bancadaPedra === 'function') ? bancadaPedra(el.p.pedra) : null; if (pq && pq.tex) el.p.tex = pq.tex; else delete el.p.tex; } geometriaMudou(); renderJanelaGeometria(); }
        return;
      }
      const gl = ev.target.closest('[data-geo-lib]');
      if (gl && window.LegnoTexturas) {
        const it = gl.closest('.po-geo-item'); const el = it && achar(it.dataset.id);
        const x = window.LegnoTexturas.listaSync().find((q) => q.id === gl.dataset.geoLib);
        if (el && x) { el.p = el.p || {}; el.p.tex = JSON.parse(JSON.stringify(x)); geometriaMudou(); renderJanelaGeometria(); }
        return;
      }
      // TEXTURA PRÓPRIA / IMAGEM (29/11) — Minhas texturas (portal-65)
      const gto = ev.target.closest('[data-geo-tex-off]');
      if (gto) {
        const el = achar(gto.dataset.geoTexOff);
        if (el && el.p) { delete el.p.tex; geometriaMudou(); renderJanelaGeometria(); }
        return;
      }
      const gt = ev.target.closest('[data-geo-tex]');
      if (gt && window.LegnoTexturas) {
        const el = achar(gt.dataset.geoTex);
        if (!el) return;
        const ehImg = gt.dataset.geoTexModo === 'imagem';
        window.LegnoTexturas.escolher({ modo: ehImg ? 'imagem' : 'textura', atual: el.p && el.p.tex }).then((tx) => {
          if (!tx) return;
          el.p = el.p || {};
          el.p.tex = tx;
          // imagem: altura segue a proporção da foto (a largura fica)
          if (ehImg && tx.px && tx.px[0] > 0 && tx.px[1] > 0) el.h_mm = Math.max(50, Math.round((Number(el.w_mm) || 1000) * tx.px[1] / tx.px[0]));
          geometriaMudou(); renderJanelaGeometria();
        });
        return;
      }
      const sel = ev.target.closest('[data-sel]');
      if (sel) { geoSelecionar(geometriaSelId === sel.dataset.sel ? null : sel.dataset.sel, false); return; }
      const dup = ev.target.closest('[data-dup]');
      if (dup) {
        const el = achar(dup.dataset.dup);
        if (!el) return;
        const c = JSON.parse(JSON.stringify(el));
        c.id = geoNovoId();
        c.x_mm = (Number(el.x_mm) || 0) + (Number(el.w_mm) || 0) + 100;
        if (c.piso) c.fx_mm = (Number(el.fx_mm) || 0) + (Number(el.w_mm) || 0) + 100;
        projectGeometria.push(c);
        geometriaSelId = c.id;
        geometriaMudou(); renderJanelaGeometria();
        return;
      }
      const del = ev.target.closest('[data-del]');
      if (del) {
        projectGeometria = projectGeometria.filter((e) => e.id !== del.dataset.del);
        geometriaSelId = null;
        geometriaMudou(); renderJanelaGeometria();
      }
    });
    m.addEventListener('change', (ev) => {
      const item = ev.target.closest('.po-geo-item');
      const el = item && achar(item.dataset.id);
      if (!el) return;
      if (ev.target.matches('[data-rot]')) {
        el.rot_deg = Number(ev.target.value) || 0;
      } else if (ev.target.matches('[data-wall]') && ev.target.value === 'piso') {
        // solta no chão: na frente de onde estava, 30 cm pra dentro do ambiente
        const wa = geoParedes().find((q) => q.wallIndex === Number(el.wall_index));
        if (wa) {
          const u = (Number(el.x_mm) || 0) + (Number(el.w_mm) || 0) / 2, dz = (Number(el.d_mm) || 0) / 2 + 300;
          el.fx_mm = Math.round(Number(wa.originX) * 1000 + Number(wa.alongDirX) * u + Number(wa.intoDirX) * dz);
          el.fz_mm = Math.round(Number(wa.originZ) * 1000 + Number(wa.alongDirZ) * u + Number(wa.intoDirZ) * dz);
          el.rot_deg = Math.round(Math.atan2(Number(wa.intoDirX), Number(wa.intoDirZ)) * 180 / Math.PI);
        } else { el.fx_mm = 0; el.fz_mm = 0; el.rot_deg = 0; }
        el.piso = true;
      } else if (ev.target.matches('[data-wall]')) {
        el.piso = false;
        el.wall_index = Number(ev.target.value) || 0;
      } else if (ev.target.dataset.p) {
        el.p = el.p || {};
        el.p[ev.target.dataset.p] = ev.target.value;
      } else if (ev.target.dataset.campo) {
        const mm = geoParse(ev.target.value);
        if (mm === null) { renderJanelaGeometria(); return; }
        const k = ev.target.dataset.campo;
        if (k === 'x') el.x_mm = Math.max(0, mm); else geoSetValor(el, k, k === 'p.subida' ? mm : Math.max(0, mm));
      }
      geometriaMudou();
      renderJanelaGeometria();
    });
    m.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.target.matches('input[data-campo]')) { ev.preventDefault(); ev.target.blur(); }
    });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && m.classList.contains('open')) fechar(); });
  }
  if (!document.getElementById('po-geo-pedras-css')) {
    const st = document.createElement('style'); st.id = 'po-geo-pedras-css';
    st.textContent = '.po-geo-pedras{grid-column:1/-1;margin-top:6px}.po-geo-pedras-tit{font-size:12px;color:#5c564d;margin-bottom:6px}'
      + '.po-geo-pedras-abas{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}.po-geo-pedras-abas button{padding:3px 8px;font-size:11px;border-radius:12px;border:1px solid #d8d0c4;background:#fff;color:#5c564d;cursor:pointer}'
      + '.po-geo-pedras-abas button.ativo{background:#6e4527;border-color:#6e4527;color:#fff}'
      + '.po-geo-pedras-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;max-height:210px;overflow:auto}'
      + '.po-geo-pedras-grid button{display:flex;flex-direction:column;gap:2px;padding:3px;border:2px solid transparent;border-radius:8px;background:#f7f4ef;cursor:pointer;color:#2b2621}'
      + '.po-geo-pedras-grid button.sel{border-color:#6e4527}.po-geo-pedras-grid img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:5px;display:block}'
      + '.po-geo-pedras-grid span{font-size:9.5px;line-height:1.15;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '.po-geo-tex{grid-column:1/-1;display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;color:#5c564d;margin-top:4px}.po-geo-tex img{width:34px;height:34px;object-fit:cover;border-radius:5px;border:1px solid #d8d0c4}'
      + '.po-geo-tex b{font-weight:600;color:#2b2621;max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.po-geo-tex button{padding:3px 10px;font-size:12px}'
      + '.po-geo-tex-topo{background:#f7f1ea;border:1px solid #e3d6c6;border-radius:9px;padding:7px 8px;margin:0 0 4px;flex-wrap:nowrap}.po-geo-tex-topo span{flex:1;min-width:0;display:flex;flex-direction:column}'
      + '.po-geo-tex-topo small{font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:#8a6f55}.po-geo-tex-topo em{font-style:normal}.po-geo-tex-topo img,.po-geo-tex-sem{width:40px;height:40px;flex:none}'
      + '.po-geo-tex-sem{display:inline-block;border-radius:6px;background:repeating-linear-gradient(45deg,#e9e2d8 0 6px,#f4efe8 6px 12px);border:1px solid #d8d0c4}'
      + '.po-geo-tex-topo .po-geo-tex-go{background:#6e4527;color:#fff;border:0;border-radius:7px;padding:7px 12px;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}'
      + '.po-geo-mais{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:1;font-size:28px;color:#6e4527;background:#f2ede6;border-radius:5px}';
    document.head.appendChild(st);
  }
  m.querySelector('h2').textContent = geoT('title');
  m.querySelector('.po-geo-sub').textContent = geoT('subtitle');
  renderJanelaGeometria();
  m.classList.add('open');
}

(function attachGeometria() {
  const btn = document.getElementById('po-proj-geometry-btn');
  const rotulo = () => {
    if (!btn) return;
    btn.title = geoT('title'); btn.setAttribute('aria-label', geoT('btn'));
    const l = document.getElementById('po-proj-geometry-lbl'); if (l) l.textContent = geoT('btn');
  };
  rotulo();
  document.addEventListener('legno:language-changed', rotulo);
  if (btn) btn.addEventListener('mouseenter', rotulo);
  if (btn) btn.addEventListener('click', () => {
    try { if (window.LegnoTbMenus) window.LegnoTbMenus.menus.forEach((x) => x.fechar()); } catch (e) { /* ok */ }
    abrirJanelaGeometria(false);
  });
})();

// ---------------------------------------------------------------- mouse
// CLICÁVEL COMO OBJETO (24/10, Matt: "ta bem ruim de mexer nas geometrias
// porque não consigo mexer pelo mouse ... devem ser clicáveis como objetos").
// No 3D do projeto (ViewerProjectEdit):
//   · clique = seleciona (contorno vermelho) e abre o painel já no elemento;
//   · arrastar = anda ao longo da parede (e sobe/desce nos que têm altura do
//     chão: viga, sanca, nicho, corrimão); passando o mouse por cima de OUTRA
//     parede, ele muda de parede;
//   · Delete = remove; Esc = solta a seleção.
// Escuta em window na fase de CAPTURA: roda antes do clique de módulo e do
// OrbitControls, e só "come" o evento quando o que está sob o mouse é
// geometria (módulo na frente ganha, igual hoje).
function geoViewer() { return (typeof ViewerProjectEdit !== 'undefined' && ViewerProjectEdit) || null; }
function geoMostraSelecao() {
  const v = geoViewer();
  const scene = v && v.getScene && v.getScene();
  if (!scene) return;
  scene.traverse((o) => {
    if (o.userData && o.userData.geoRealce && o.parent) o.visible = o.parent.userData.geometriaId === geometriaSelId;
  });
}
function geoSelecionar(id, abrirPainel) {
  geometriaSelId = id;
  geoMostraSelecao();
  const m = document.getElementById('po-geo-modal');
  if (id && abrirPainel) {
    if (!m || !m.classList.contains('open')) abrirJanelaGeometria(true); else renderJanelaGeometria();
    const it = document.querySelector('#po-geo-modal .po-geo-item.aberto');
    if (it && it.scrollIntoView) it.scrollIntoView({ block: 'nearest' });
  } else if (m && m.classList.contains('open')) renderJanelaGeometria();
}
function geoGrupoNaCena(id) {
  const v = geoViewer();
  const scene = v && v.getScene && v.getScene();
  let achou = null;
  if (scene) scene.traverse((o) => { if (!achou && o.userData && o.userData.geometriaId === id) achou = o; });
  return achou;
}

// Clique em qualquer outro lugar da tela (fora da janela, fora do 3D — o 3D
// é tratado no pointerdown de lá) fecha a janela.
document.addEventListener('pointerdown', (ev) => {
  const m = document.getElementById('po-geo-modal');
  if (!m || !m.classList.contains('open')) return;
  const t = ev.target;
  if (!t || !t.closest) return;
  if (t.closest('#po-geo-modal') || t.closest('#po-proj-geometry-btn') || t.closest('#ltx-ov')) return;
  const v = geoViewer();
  const dom = v && v.getDomElement && v.getDomElement();
  if (dom && t === dom) return;
  geoFecharJanela();
}, true);

(function ligaMouseGeometria() {
  if (window.PO_VIEW3D_READONLY) return;
  let arraste = null;
  const ARRASTE_PX = 4;
  const ehCanvas = (ev) => {
    const v = geoViewer();
    const dom = v && v.getDomElement && v.getDomElement();
    return dom && ev.target === dom ? dom : null;
  };
  // Ponto do mouse no plano da parede → {u (m ao longo, da ponta A), y}
  const pontoNaParede = (v, wall, cx, cy) => {
    const pt = v.intersectPlaneAtClient(cx, cy, { x: Number(wall.originX), y: 0, z: Number(wall.originZ) }, { x: Number(wall.intoDirX), y: 0, z: Number(wall.intoDirZ) });
    if (!pt) return null;
    return { u: (pt.x - Number(wall.originX)) * Number(wall.alongDirX) + (pt.z - Number(wall.originZ)) * Number(wall.alongDirZ), y: pt.y };
  };

  // Seta do selecionado sob o mouse (teste em pixels na tela, 16 px).
  const setaSob = (v, cx, cy) => {
    if (!geometriaSelId || !v.worldToClient) return null;
    const g = geoGrupoNaCena(geometriaSelId);
    if (!g) return null;
    let melhor = null, dMin = 16;
    g.children.forEach((o) => {
      if (!o.userData.geoSeta || !o.visible) return;
      const wp = new THREE.Vector3();
      o.updateWorldMatrix(true, false);
      const bb = new THREE.Box3().setFromObject(o);
      bb.getCenter(wp);
      const sc = v.worldToClient(wp);
      if (!sc) return;
      const dd = Math.hypot(sc.x - cx, sc.y - cy);
      if (dd < dMin) { dMin = dd; melhor = { nome: o.userData.geoSeta, wy: wp.y }; }
    });
    return melhor;
  };
  const CURSOR_SETA = { dir: 'ew-resize', esq: 'ew-resize', cima: 'ns-resize', baixo: 'ns-resize', frente: 'nwse-resize' };

  window.addEventListener('pointerdown', (ev) => {
    const dom = ehCanvas(ev);
    if (!dom || ev.button !== 0 || ev.shiftKey) return;
    const v = geoViewer();
    const seta = setaSob(v, ev.clientX, ev.clientY);
    if (seta) {
      const el = projectGeometria.find((e) => e.id === geometriaSelId);
      if (el) {
        ev.stopPropagation(); ev.preventDefault();
        arraste = { id: el.id, pointerId: ev.pointerId, sx: ev.clientX, sy: ev.clientY, andou: false, seta: seta.nome, wy: seta.wy,
          x0: Number(el.x_mm) || 0, y0: Number(el.y_mm) || 0, w0: Number(el.w_mm) || 0, h0: Number(el.h_mm) || 0 };
        try { dom.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
        return;
      }
    }
    const hit = v.pickArchitectureAt ? v.pickArchitectureAt(ev.clientX, ev.clientY) : null;
    if (!hit) {
      // clique fora da geometria no 3D: solta a seleção e fecha a janela
      if (geometriaSelId) geoSelecionar(null, false);
      geoFecharJanela();
      return;
    }
    const el = projectGeometria.find((e) => e.id === hit.id);
    if (!el) return;
    ev.stopPropagation(); ev.preventDefault();
    // Módulo selecionado sai da seleção (senão o Delete apagaria os dois).
    try {
      if (typeof selectedProjectSlotId !== 'undefined' && selectedProjectSlotId != null && typeof deselectProjectSlot === 'function') deselectProjectSlot();
    } catch (e) { /* ok */ }
    geoSelecionar(el.id, false);
    const wall = geoParedes().find((p) => p.wallIndex === Number(el.wall_index));
    const p0 = (wall && !el.piso) ? pontoNaParede(v, wall, ev.clientX, ev.clientY) : null;
    arraste = { id: el.id, pointerId: ev.pointerId, sx: ev.clientX, sy: ev.clientY, andou: false,
      x0: Number(el.x_mm) || 0, y0: Number(el.y_mm) || 0, p0, wallIndex: Number(el.wall_index) };
    if (el.piso) {
      arraste.py = hit.point ? hit.point.y : 0;
      arraste.f0 = v.intersectPlaneAtClient(ev.clientX, ev.clientY, { x: 0, y: arraste.py, z: 0 }, { x: 0, y: 1, z: 0 });
      arraste.fx0 = Number(el.fx_mm) || 0; arraste.fz0 = Number(el.fz_mm) || 0;
    }
    try { dom.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
  }, true);

  window.addEventListener('pointermove', (ev) => {
    const v = geoViewer();
    if (!arraste) {
      // cursor de "mover" em cima de geometria
      const dom = ehCanvas(ev);
      if (dom && !ev.buttons && v.pickArchitectureAt) {
        const st = setaSob(v, ev.clientX, ev.clientY);
        const sobre = !!st || !!v.pickArchitectureAt(ev.clientX, ev.clientY);
        if (sobre) { dom.style.cursor = st ? CURSOR_SETA[st.nome] : 'move'; dom.dataset.geoCursor = '1'; }
        else if (dom.dataset.geoCursor) { dom.style.cursor = ''; delete dom.dataset.geoCursor; }
      }
      return;
    }
    if (ev.pointerId !== arraste.pointerId) return;
    ev.stopPropagation();
    if (!arraste.andou && Math.hypot(ev.clientX - arraste.sx, ev.clientY - arraste.sy) < ARRASTE_PX) return;
    arraste.andou = true;
    const el = projectGeometria.find((e) => e.id === arraste.id);
    if (!el) return;
    const paredes = geoParedes();
    if (arraste.seta) { esticaPelaSeta(v, el, paredes, ev); return; }
    // trocou de parede? (parede embaixo do mouse, atravessando a própria geometria)
    const sup = v.pickRoomSurfaceAt ? v.pickRoomSurfaceAt(ev.clientX, ev.clientY) : null;
    const podeChao = el.tipo !== 'arco' && el.tipo !== 'nicho';   // esses são recorte da parede
    // parede → CHÃO: o mouse foi pro piso, longe da parede (mais que a
    // profundidade do elemento + 25 cm) — vira elemento solto.
    if (!el.piso && podeChao && sup && sup.kind === 'floor') {
      const wa = paredes.find((p) => p.wallIndex === Number(el.wall_index));
      const dist = wa ? ((sup.point.x - Number(wa.originX)) * Number(wa.intoDirX) + (sup.point.z - Number(wa.originZ)) * Number(wa.intoDirZ)) * 1000 : 1e9;
      if (dist > (Number(el.d_mm) || 0) + 250) {
        el.piso = true;
        el.fx_mm = Math.round(sup.point.x * 1000); el.fz_mm = Math.round(sup.point.z * 1000);
        el.rot_deg = wa ? Math.round(Math.atan2(Number(wa.intoDirX), Number(wa.intoDirZ)) * 180 / Math.PI) : 0;
        if (!GEO_TIPOS[el.tipo].campos.some(([k]) => k === 'y')) el.y_mm = 0;
        arraste.py = 0; arraste.f0 = sup.point; arraste.fx0 = el.fx_mm; arraste.fz0 = el.fz_mm;
      }
    }
    if (el.piso) {
      // CHÃO → parede: apontou pra uma parede
      if (sup && sup.kind === 'wall' && sup.wallIndex != null && paredes.some((p) => p.wallIndex === Number(sup.wallIndex))) {
        el.piso = false;
        el.wall_index = Number(sup.wallIndex);
        const nw = paredes.find((p) => p.wallIndex === el.wall_index);
        const pt = pontoNaParede(v, nw, ev.clientX, ev.clientY);
        el.x_mm = Math.max(0, Math.round((pt ? pt.u * 1000 : 0) - (Number(el.w_mm) || 0) / 2));
        arraste.p0 = pt; arraste.x0 = el.x_mm; arraste.y0 = Number(el.y_mm) || 0;
        const g0 = geoGrupoNaCena(el.id);
        if (g0) geoPosiciona(g0, el, nw);
        return;
      }
      const pt = v.intersectPlaneAtClient(ev.clientX, ev.clientY, { x: 0, y: arraste.py || 0, z: 0 }, { x: 0, y: 1, z: 0 });
      if (!pt || !arraste.f0) return;
      el.fx_mm = Math.round(arraste.fx0 + (pt.x - arraste.f0.x) * 1000);
      el.fz_mm = Math.round(arraste.fz0 + (pt.z - arraste.f0.z) * 1000);
      const g1 = geoGrupoNaCena(el.id);
      if (g1) geoPosiciona(g1, el, null);
      return;
    }
    if (sup && sup.kind === 'wall' && sup.wallIndex != null && Number(sup.wallIndex) !== Number(el.wall_index)
      && paredes.some((p) => p.wallIndex === Number(sup.wallIndex))) {
      el.wall_index = Number(sup.wallIndex);
      const nw = paredes.find((p) => p.wallIndex === el.wall_index);
      const pt = pontoNaParede(v, nw, ev.clientX, ev.clientY);
      if (pt) {
        arraste.p0 = pt;
        arraste.x0 = pt.u * 1000 - (Number(el.w_mm) || 0) / 2;
        arraste.y0 = Number(el.y_mm) || 0;
      }
    }
    const wall = paredes.find((p) => p.wallIndex === Number(el.wall_index));
    if (!wall || !arraste.p0) return;
    const pt = pontoNaParede(v, wall, ev.clientX, ev.clientY);
    if (!pt) return;
    const L = Number(wall.widthM) * 1000, w = Number(el.w_mm) || 0;
    let x = arraste.x0 + (pt.u - arraste.p0.u) * 1000;
    x = Math.max(0, Math.min(Math.max(0, L - w), x));
    if (x < 25) x = 0;
    if (Math.abs(x - (L - w)) < 25) x = Math.max(0, L - w);
    el.x_mm = Math.round(x);
    const temY = GEO_TIPOS[el.tipo].campos.some(([k]) => k === 'y');
    if (temY) {
      const teto = geoTeto(), hEl = Number(el.h_mm) || 0;
      let y = arraste.y0 + (pt.y - arraste.p0.y) * 1000;
      y = Math.max(0, Math.min(Math.max(0, teto - hEl), y));
      if (Math.abs(y - (teto - hEl)) < 25) y = Math.max(0, teto - hEl);
      el.y_mm = Math.round(y);
    }
    const g = geoGrupoNaCena(el.id);
    if (g) geoPosiciona(g, el, wall);
  }, true);

  const fim = (ev) => {
    if (!arraste || ev.pointerId !== arraste.pointerId) return;
    ev.stopPropagation();
    const andou = arraste.andou;
    const dom = ehCanvas(ev);
    try { if (dom) dom.releasePointerCapture(ev.pointerId); } catch (e) { /* ok */ }
    arraste = null;
    if (andou) geometriaMudou();      // refaz a cena (recorte de arco/nicho acompanha)
    geoSelecionar(geometriaSelId, true);
  };
  window.addEventListener('pointerup', fim, true);

  // Esticar: largura/altura no plano da parede; profundidade num plano
  // horizontal na altura da seta, medida pra dentro do ambiente.
  function esticaPelaSeta(v, el, paredes, ev) {
    const s = arraste.seta;
    if (el.piso) { esticaNoChao(v, el, ev, s); return; }
    const wall = paredes.find((p) => p.wallIndex === Number(el.wall_index));
    if (!wall) return;
    const MIN = 50, L = Number(wall.widthM) * 1000, teto = geoTeto();
    if (s === 'frente') {
      const pt = v.intersectPlaneAtClient(ev.clientX, ev.clientY, { x: 0, y: arraste.wy, z: 0 }, { x: 0, y: 1, z: 0 });
      if (!pt) return;
      const dist = ((pt.x - Number(wall.originX)) * Number(wall.intoDirX) + (pt.z - Number(wall.originZ)) * Number(wall.intoDirZ)) * 1000;
      el.d_mm = Math.round(Math.max(20, Math.min(4000, dist)));
      if (el.tipo === 'coluna_redonda') el.w_mm = el.d_mm;
    } else {
      const pt = pontoNaParede(v, wall, ev.clientX, ev.clientY);
      if (!pt) return;
      const u = pt.u * 1000, y = pt.y * 1000;
      if (s === 'dir') {
        el.w_mm = Math.round(Math.max(MIN, Math.min(L - arraste.x0, u - arraste.x0)));
        if (Math.abs(arraste.x0 + el.w_mm - L) < 25) el.w_mm = Math.round(L - arraste.x0);
      } else if (s === 'esq') {
        const dirE = arraste.x0 + arraste.w0;
        let nx = Math.max(0, Math.min(dirE - MIN, u));
        if (nx < 25) nx = 0;
        el.x_mm = Math.round(nx); el.w_mm = Math.round(dirE - nx);
      } else if (s === 'cima') {
        let nh = Math.max(MIN, Math.min(teto - arraste.y0, y - arraste.y0));
        if (Math.abs(arraste.y0 + nh - teto) < 25) nh = teto - arraste.y0;
        el.h_mm = Math.round(nh);
      } else if (s === 'baixo') {
        const topo = arraste.y0 + arraste.h0;
        let ny = Math.max(0, Math.min(topo - MIN, y));
        if (ny < 25) ny = 0;
        el.y_mm = Math.round(ny); el.h_mm = Math.round(topo - ny);
      }
      if (el.tipo === 'coluna_redonda' && (s === 'dir' || s === 'esq')) el.d_mm = el.w_mm;
    }
    geoRedesenhaUm(el, wall);
  }
  function geoRedesenhaUm(el, wall) {
    // redesenha só este elemento (o resto da cena fica)
    const velho = geoGrupoNaCena(el.id);
    if (velho && velho.parent && geoMontaUmAtual) {
      const novo = geoMontaUmAtual(el, wall);
      if (novo) { velho.parent.add(novo); velho.parent.remove(velho); }
    }
  }
  // Esticar o elemento solto: o lado oposto fica parado, o centro anda.
  function esticaNoChao(v, el, ev, s) {
    const MIN = 50, teto = geoTeto();
    const rot = (Number(el.rot_deg) || 0) * Math.PI / 180;
    const ax = { x: Math.cos(rot), z: -Math.sin(rot) }, az = { x: Math.sin(rot), z: Math.cos(rot) };
    if (arraste.c0 == null) arraste.c0 = { x: Number(el.fx_mm) || 0, z: Number(el.fz_mm) || 0, w: Number(el.w_mm) || 0, d: Number(el.d_mm) || 0 };
    const c0 = arraste.c0;
    if (s === 'cima' || s === 'baixo') {
      const pt = v.intersectPlaneAtClient(ev.clientX, ev.clientY, { x: c0.x / 1000, y: 0, z: c0.z / 1000 }, { x: az.x, y: 0, z: az.z });
      if (!pt) return;
      const y = pt.y * 1000;
      if (s === 'cima') {
        let nh = Math.max(MIN, Math.min(teto - arraste.y0, y - arraste.y0));
        if (Math.abs(arraste.y0 + nh - teto) < 25) nh = teto - arraste.y0;
        el.h_mm = Math.round(nh);
      } else {
        const topo = arraste.y0 + arraste.h0;
        let ny = Math.max(0, Math.min(topo - MIN, y));
        if (ny < 25) ny = 0;
        el.y_mm = Math.round(ny); el.h_mm = Math.round(topo - ny);
      }
    } else {
      const pt = v.intersectPlaneAtClient(ev.clientX, ev.clientY, { x: 0, y: arraste.wy, z: 0 }, { x: 0, y: 1, z: 0 });
      if (!pt) return;
      const lx = (pt.x * 1000 - c0.x) * ax.x + (pt.z * 1000 - c0.z) * ax.z;
      const lz = (pt.x * 1000 - c0.x) * az.x + (pt.z * 1000 - c0.z) * az.z;
      let dw = 0, dd = 0;
      if (s === 'dir') { const nw = Math.max(MIN, lx + c0.w / 2); dw = nw - c0.w; el.w_mm = Math.round(nw); }
      if (s === 'esq') { const nw = Math.max(MIN, c0.w / 2 - lx); dw = -(nw - c0.w); el.w_mm = Math.round(nw); }
      if (s === 'frente') { const nd = Math.max(20, lz + c0.d / 2); dd = nd - c0.d; el.d_mm = Math.round(nd); }
      if (el.tipo === 'coluna_redonda') { if (s === 'frente') el.w_mm = el.d_mm; else el.d_mm = el.w_mm; }
      el.fx_mm = Math.round(c0.x + ax.x * dw / 2 + az.x * dd / 2);
      el.fz_mm = Math.round(c0.z + ax.z * dw / 2 + az.z * dd / 2);
    }
    geoRedesenhaUm(el, null);
  }
  window.addEventListener('pointercancel', fim, true);

  window.addEventListener('keydown', (ev) => {
    if (!geometriaSelId) return;
    const t = ev.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault(); ev.stopImmediatePropagation();
      projectGeometria = projectGeometria.filter((e) => e.id !== geometriaSelId);
      geometriaSelId = null;
      geometriaMudou();
      const m = document.getElementById('po-geo-modal');
      if (m && m.classList.contains('open')) renderJanelaGeometria();
    } else if (ev.key === 'Escape') {
      ev.stopImmediatePropagation();
      geoSelecionar(null, false);
    }
  }, true);
})();
