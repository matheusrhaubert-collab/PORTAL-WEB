// ============================================================
// Projeto a partir de FOTO — aba Projetos
// ============================================================
// v1 (2026-09-24): uma parede só, IA escolhia módulo direto da foto.
// v2 (2026-10-01): "fidelidade máxima" — pedido do Matt: "vamos buscar a
// fidelidade máxima do projeto diante da foto. Passos primordiais:
//   1. identificar onde tem paredes, janelas, portas, aberturas, ângulos,
//      com medidas, altura;
//   2. depois os volumes de móveis, o que tem atrás, na frente, solto no
//      piso".
//
// Fluxo (um clique só pro usuário — "tudo de uma vez", decisão de 01/10):
//   [Ler a foto] →
//     etapa 1  generate-project-from-photo stage='read'  (visão; Pro ou
//              Flash, seletor "Precisão máxima" no modal): AMBIENTE (paredes
//              em sequência com comprimento/altura/ângulo interno + aberturas
//              por parede) e VOLUMES (parede, camada parede/frente/piso, x,
//              medidas, altura do chão, portas, gavetas, cor descrita).
//     etapa 2  stage='match' (Flash): volume → módulo REAL do catálogo +
//              cor do cadastro. Sem módulo equivalente → "não reproduzido".
//   → REVISÃO: elevação de cada parede (SVG, aberturas + módulos numerados),
//     planta, tabelas editáveis de paredes e aberturas, checkbox por módulo.
//   [Criar no projeto] →
//     - paredes viram projectWallSegments (contorno com os ângulos lidos,
//       aberturas dentro de cada segmento — 3D recorta o vão, ver
//       makeWallPrism em viewer3d_composition.js);
//     - módulos de parede: insertProjectModuleDefault na parede certa;
//       camada "frente" = afastado da parede (fineOffsetZMm);
//     - piso (ilha/mesa): placement='floor', centro calculado a partir da
//       parede de referência + distância + giro.
//
// Divisão de responsabilidade (mesma regra do Gerador por IA, não afrouxar):
// a IA só PROPÕE. Quem cria o slot é o motor de sempre — preço real, cor por
// papel, clamp de posição. Módulo gerado por foto é indistinguível de um
// posto na mão.
//
// Integração: <script> clássico entre portal-08 e portal-09 (boot).

let projectPhotoImage = null;      // { base64, mime, width, height, dataUrl }
let projectPhotoRunning = false;
let projectPhotoState = null;      // { room, items, unmatched, warnings, notes, models }

// Foto maior que na v1 (1280): medir exige detalhe. 1600px JPEG ~ 300-500KB.
const PROJECT_PHOTO_MAX_SIDE_PX = 1600;
const PROJECT_PHOTO_JPEG_QUALITY = 0.9;
const PROJECT_PHOTO_QUALITY_KEY = 'legno_photo_quality';

function tPhoto(key, vars) { return I18n.t('project_photo.' + key, vars); }

// ---------- Catálogo compacto e cores ----------
// SIGLA E FRENTE NA DICA (30/12, Matt: "não sei porque ele não pegou um B24
// [...] era full high"): "Base Cabinet" não diz que tem gaveta em cima, e a IA
// nunca recebeu as referências. Vai na dica do catálogo (campo já lido pela função).
const PROJECT_PHOTO_FRENTE_BASE = {
  'Base Cabinet': '1 gaveta em cima + porta(s) embaixo',
  'Base Full High Cabinet': 'full high: SÓ porta(s) de altura inteira, sem gaveta',
  'Base Sink Cabinet': 'pia com frente falsa em cima + porta(s)',
  'Base Full High Sink Cabinet': 'pia full high: só porta(s), sem frente falsa',
  'Base 2 Drawer Cabinet Cooktop': 'só 2 gavetas',
  'Base 3 Drawer Cabinet': 'só 3 gavetas',
  'Base 4 Drawers': 'só 4 gavetas'
};
function projectPhotoCatalogHint(m) {
  const refs = ((typeof moduleSkuPresetsByModuleId !== 'undefined' && moduleSkuPresetsByModuleId && moduleSkuPresetsByModuleId[m.id]) || [])
    .map((x) => x && x.reference).filter(Boolean);
  const faixa = refs.length > 6 ? refs.slice(0, 3).join(', ') + '…' + refs[refs.length - 1] : refs.join(', ');
  return [m.ai_hint, PROJECT_PHOTO_FRENTE_BASE[m.name], faixa ? 'ref. ' + faixa : null].filter(Boolean).join('; ') || null;
}
// Ambiente que usa os módulos de cozinha (30/12): lavanderia, bar, despensa,
// adega e coffee bar são feitos com B/DB/W iguais aos da cozinha.
const PROJECT_PHOTO_COZINHA_KINDS = ['kitchen', 'laundry', 'bar', 'pantry'];
function projectPhotoComoCozinha(kind, nome) {
  if (PROJECT_PHOTO_COZINHA_KINDS.includes(kind)) return true;
  if (kind && kind !== 'other') return false;
  return /kitchen|cozinha|cocina|laundry|lavand|pantry|despensa|\bbar\b|wine|adega/i.test(String(nome || ''));
}
// BASE PELO QUE A FRENTE MOSTRA (30/12): a escolha entre B, B-FH e DB é conta,
// não palpite. Só mexe em base comum/gaveteiro com frente lida e uma caixa só;
// pia, canto, lixeira, micro-ondas etc. ficam com o que a IA escolheu.
const PROJECT_PHOTO_BASE_TROCA_RE = /^(base cabinet|base full high cabinet|base 1 drawer cabinet|base 2 drawer cabinet cooktop|base 3 drawer cabinet|base 4 drawers|(stretcher|bottom)\s*·.*)$/i;
function projectPhotoBasePelaFrente(match, room, catalog, warnings) {
  const nomeDe = (p, g) => (p > 0 ? (g === 0 ? 'Base Full High Cabinet' : (g <= 2 && g <= p ? 'Base Cabinet' : null))
    : ({ 2: 'Base 2 Drawer Cabinet Cooktop', 3: 'Base 3 Drawer Cabinet', 4: 'Base 4 Drawers' })[g] || null);
  const byId = new Map(catalog.map((m) => [m.id, m]));
  match.items = match.items || [];
  room.volumes.forEach((v) => {
    if (!['base_cabinet', 'drawer_base'].includes(v.kind) || v.layer === 'floor' || projectPhotoOffFloor(v) || projectPhotoLessonFor(v)) return;
    const nome = nomeDe(Math.round(Number(v.doors) || 0), Math.round(Number(v.drawers) || 0));
    const alvo = nome && catalog.find((m) => m.name === nome);
    if (!alvo) return;
    const L = Number(v.width_mm) || 0;
    if (L < (alvo.w[0] || 0) - 1 || L > (alvo.w[2] || Infinity) + 1) return;
    // altura de base de verdade: banco/rack baixo não vira B24
    const H = Number(v.height_mm) || 0;
    if (alvo.h && (H < (alvo.h[0] || 0) - 40 || H > (alvo.h[2] || Infinity) + 40)) return;
    const meus = match.items.filter((it) => it.volume_id === v.id);
    if (meus.length > 1) return;
    if (meus.length) {
      const atual = byId.get(meus[0].module_id);
      if (atual && (atual.id === alvo.id || !PROJECT_PHOTO_BASE_TROCA_RE.test(String(atual.name || '')))) return;
      meus[0].module_id = alvo.id;
      return;
    }
    match.items.push({ volume_id: v.id, module_id: alvo.id, label: v.label, x_mm: v.x_mm, width_mm: v.width_mm, height_mm: v.height_mm, depth_mm: v.depth_mm, floor_height_mm: 0, color_name: null });
    match.unmatched = (match.unmatched || []).filter((u) => u.volume_id !== v.id);
  });
}
async function buildProjectPhotoCatalog() {
  const [fam, cat, sub] = await Promise.all([
    supabaseClient.from('families').select('id,name'),
    supabaseClient.from('categories').select('id,name'),
    supabaseClient.from('subcategories').select('id,name')
  ]);
  const nameOf = (res) => Object.fromEntries(((res && res.data) || []).map((x) => [x.id, x.name]));
  const F = nameOf(fam), C = nameOf(cat), S = nameOf(sub);
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
  return (allModules || [])
    .filter((m) => m && m.active !== false && !m.is_invisible && !m.project_copy_of && !m.oculto_catalogo && !m.so_admin)
    .map((m) => ({
      id: m.id,
      name: m.name,
      family: F[m.family_id] || null,
      category: C[m.category_id] || null,
      subcategory: S[m.subcategory_id] || null,
      mount_type: m.mount_type || null,
      is_decoration: !!m.is_decoration,
      hint: projectPhotoCatalogHint(m),
      w: [num(m.width_min_mm), num(m.width_default_mm), num(m.width_max_mm)],
      h: [num(m.height_min_mm), num(m.height_default_mm), num(m.height_max_mm)],
      d: [num(m.depth_min_mm), num(m.depth_default_mm), num(m.depth_max_mm)]
    }));
}

async function buildProjectPhotoColorList() {
  const { data, error } = await supabaseClient
    .from('colors')
    .select('name, swatch_hex, has_grain, active, sort_order')
    .eq('active', true)
    .order('sort_order', { ascending: true });
  if (error) throw new Error(error.message || String(error));
  return (data || []).map((c) => ({ name: c.name, hex: c.swatch_hex || null, grain: !!c.has_grain }));
}

// ---------- Foto: ler, reduzir, virar base64 ----------
function readProjectPhotoFile(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const scale = Math.min(1, PROJECT_PHOTO_MAX_SIDE_PX / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', PROJECT_PHOTO_JPEG_QUALITY);
        URL.revokeObjectURL(url);
        resolve({ base64: dataUrl.split(',')[1], mime: 'image/jpeg', width: w, height: h, dataUrl });
      } catch (e) { URL.revokeObjectURL(url); reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(tPhoto('err_image_read'))); };
    img.src = url;
  });
}

// ---------- Unidade ----------
function projectPhotoUnit() {
  const sel = document.getElementById('po-unit-select');
  return sel && sel.value === 'in' ? 'in' : 'mm';
}
function projectPhotoFormatMm(mm, unit) {
  const n = Number(mm) || 0;
  return unit === 'in' ? String(Math.round((n / 25.4) * 100) / 100) : String(Math.round(n));
}
function projectPhotoParseToMm(text, unit) {
  const s = String(text || '').trim().replace(',', '.');
  if (!s) return NaN;
  const frac = s.match(/^(\d+(?:\.\d+)?)\s+(\d+)\/(\d+)$/);
  const n = frac ? Number(frac[1]) + Number(frac[2]) / Number(frac[3]) : Number(s);
  if (!Number.isFinite(n)) return NaN;
  return unit === 'in' ? n * 25.4 : n;
}

function escapeHtmlPhoto(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
function clampNum(v, min, max) {
  let n = Number(v);
  if (!Number.isFinite(n)) n = Number.isFinite(min) ? min : 0;
  if (Number.isFinite(min)) n = Math.max(n, min);
  if (Number.isFinite(max)) n = Math.min(n, max);
  return n;
}

// ============================================================
// GEOMETRIA PURA (sem DOM) — testável isolada
// ============================================================

// Paredes lidas (esquerda→direita na foto, ângulo INTERNO até a próxima) →
// segmentos do projeto {id, ax, az, bx, bz, thicknessMm, ceilingMm,
// inverterLado, openings}.
//
// Convenção (a mesma do 3D): parede principal corre em +X e o ambiente fica
// em +Z (intoDir (0,1)). Andando pelas paredes por dentro, da esquerda pra
// direita, um canto côncavo (ângulo interno α<180) gira a direção por
// τ = 180−α no sentido (dx,dz)→(−dz,dx); quina saliente (α>180) gira pro
// outro lado (τ negativo). O lado de dentro de cada parede é sempre
// (−dz, dx) — e como projectWallSegmentGeometry decide "dentro" pelo centro
// do ambiente, aqui se calcula a mesma conta e liga inverterLado quando ela
// discordaria (pilar/quina saliente).
//
// mainIndex: a parede que vira o eixo X (a de mais marcenaria) — o
// contorno inteiro gira pra ela ficar "de frente", e é centrado na origem.
function projectPhotoWallsToSegments(walls, openings, ceilingMm, mainIndex) {
  const n = walls.length;
  if (!n) return [];
  const pts = [{ x: 0, z: 0 }];
  const dirs = [];
  let dx = 1, dz = 0;
  for (let i = 0; i < n; i++) {
    const L = Number(walls[i].length_mm) || 1000;
    dirs.push({ x: dx, z: dz });
    const p = pts[pts.length - 1];
    pts.push({ x: p.x + dx * L, z: p.z + dz * L });
    if (i < n - 1) {
      const tau = (180 - (Number(walls[i].angle_to_next_deg) || 90)) * Math.PI / 180;
      const c = Math.cos(tau), s = Math.sin(tau);
      const ndx = dx * c - dz * s, ndz = dx * s + dz * c;
      dx = ndx; dz = ndz;
    }
  }
  // gira pra parede principal ficar em +X
  const mi = Math.min(Math.max(Number(mainIndex) || 0, 0), n - 1);
  const ang = -Math.atan2(dirs[mi].z, dirs[mi].x);
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const rot = (p) => ({ x: p.x * ca - p.z * sa, z: p.x * sa + p.z * ca });
  let P = pts.map(rot);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  P.forEach((p) => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); });
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  P = P.map((p) => ({ x: Math.round((p.x - cx) * 100) / 100, z: Math.round((p.z - cz) * 100) / 100 }));

  // centro como o portal calcula (média das pontas de todos os segmentos)
  let sx = 0, sz = 0;
  for (let i = 0; i < n; i++) { sx += P[i].x + P[i + 1].x; sz += P[i].z + P[i + 1].z; }
  const centro = { x: sx / (2 * n), z: sz / (2 * n) };

  const segs = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
    const ix = -uz, iz = ux; // normal "à direita" = o que o portal usa como padrão
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    const portalViraria = ((centro.x - mx) * ix + (centro.z - mz) * iz) < -1e-6;
    // nosso "dentro" é sempre (−dz, dx) = (ix, iz); se o portal fosse virar, desvira.
    const hMm = Number(walls[i].height_mm) || ceilingMm;
    segs.push({
      id: 'wseg_' + Date.now().toString(36) + '_' + i + Math.random().toString(36).slice(2, 5),
      ax: a.x, az: a.z, bx: b.x, bz: b.z,
      thicknessMm: 150,
      ceilingMm: Math.abs(hMm - ceilingMm) > 5 ? Math.round(hMm) : null,
      oculta: false,
      inverterLado: portalViraria,
      openings: (openings || []).filter((o) => o.wall_index === i).map((o, k) => ({
        id: 'op_' + i + '_' + k + '_' + Math.random().toString(36).slice(2, 6),
        type: o.type, x_mm: Math.round(o.x_mm), width_mm: Math.round(o.width_mm),
        height_mm: Math.round(o.height_mm), sill_mm: Math.round(o.sill_mm)
      }))
    });
  }
  return segs;
}

// Parede "principal": a que tem mais largura de marcenaria encostada.
function projectPhotoMainWallIndex(room) {
  const soma = room.walls.map(() => 0);
  room.volumes.forEach((v) => { if (v.layer !== 'floor' && soma[v.wall_index] != null) soma[v.wall_index] += v.width_mm; });
  let best = 0;
  soma.forEach((s, i) => { if (s > soma[best] + 1e-6) best = i; });
  return best;
}

// Cantos: em L/U, nada pode ficar no canto com móvel da outra parede NA
// FRENTE dele (não abre, não funciona). 1ª versão só olhava um sentido —
// módulo que CHEGAVA no fim da parede i empurrava o da parede i+1 — e
// deixava passar o caso inverso (13/10, Matt, print: geladeira encostada
// no canto da parede i+1 com os balcões da parede i parando um pouco antes
// do fim, mas na frente dela: "a IA não pode colocar nada no canto com
// móvel na frente... deve deixar espaço").
// Agora é a sobreposição real em PLANTA (canto côncavo 60–120°, tratado
// como 90°), na mesma faixa de altura:
//   A (parede i)   ocupa ao longo de i: distância do canto [Li−x−w, Li−x];
//                  e pra dentro (= ao longo de i+1): [off, off+prof]
//   B (parede i+1) ocupa ao longo de i+1: [x, x+w]; pra dentro (= ao longo
//                  de i, a partir do canto): [off, off+prof]
// Bateu nos dois eixos → um sai do canto. Quem fica: o módulo de canto de
// verdade (nunca é empurrado); senão o mais BAIXO (bancada/balcão fica, a
// torre/geladeira/armário alto anda — é o que dá pra usar); empate → fica o
// da parede i (regra antiga). Quem anda, anda o necessário pra sair da
// frente, e a corrida dele vai junto em cascata.
const PROJECT_PHOTO_TALL_MM = 1100;
function projectPhotoFixCorners(items, walls, warnings) {
  // 10:47 (Matt: "ele está colidindo e reposicionando por colisão de novo,
  // não respeitou a regra fundamental"): este é o empurrão de canto — módulo
  // da parede i batendo no da parede i+1 e um deles andando. DESLIGADO com
  // a regra geral; posição lida é a posição.
  if (!PROJECT_PHOTO_PUSH_ON_COLLISION) return;
  const faixa = (a, b) => a.floor_height_mm < b.floor_height_mm + b.height_mm && b.floor_height_mm < a.floor_height_mm + a.height_mm;
  const sobrep = (a0, a1, b0, b1) => a0 < b1 - 1 && b0 < a1 - 1;
  const alto = (it) => it.height_mm >= PROJECT_PHOTO_TALL_MM;
  for (let i = 0; i < walls.length - 1; i++) {
    const ang = Number(walls[i].angle_to_next_deg);
    if (!(ang >= 60 && ang <= 120)) continue;
    const Li = walls[i].length_mm, Lj = walls[i + 1].length_mm;
    const daI = () => items.filter((it) => it.layer !== 'floor' && it.wall_index === i);
    const daJ = () => items.filter((it) => it.layer !== 'floor' && it.wall_index === i + 1);
    // cascata: depois de mover `mov`, quem da mesma parede/faixa ficou por
    // cima dele anda junto (pra longe do canto)
    const cascataJ = (mov) => {
      let fim = mov.x_mm + mov.width_mm;
      daJ().filter((o) => o !== mov && faixa(o, mov) && o.x_mm >= mov.x_mm - 1).sort((p, q) => p.x_mm - q.x_mm).forEach((o) => {
        if (o.x_mm < fim - 1) {
          if (fim + o.width_mm <= Lj + 1) o.x_mm = Math.round(fim);
          else warnings.push(tPhoto('warn_corner_conflict', { label: o.label }));
        }
        fim = Math.max(fim, o.x_mm + o.width_mm);
      });
    };
    const cascataI = (mov) => {
      let ini = mov.x_mm;
      daI().filter((o) => o !== mov && faixa(o, mov) && o.x_mm + o.width_mm <= mov.x_mm + mov.width_mm + 1).sort((p, q) => q.x_mm - p.x_mm).forEach((o) => {
        if (o.x_mm + o.width_mm > ini + 1) {
          const novo = Math.round(ini - o.width_mm);
          if (novo >= 0) o.x_mm = novo;
          else warnings.push(tPhoto('warn_corner_conflict', { label: o.label }));
        }
        ini = Math.min(ini, o.x_mm);
      });
    };
    // repete até não sobrar conflito (cada movimento pode criar outro)
    for (let volta = 0; volta < 6; volta++) {
      let mexeu = false;
      daI().forEach((A) => {
        daJ().forEach((B) => {
          if (!faixa(A, B)) return;
          const aLongoI = [Li - A.x_mm - A.width_mm, Li - A.x_mm];
          const aDentro = [A.wall_offset_mm || 0, (A.wall_offset_mm || 0) + A.depth_mm];
          const bLongoJ = [B.x_mm, B.x_mm + B.width_mm];
          const bDentro = [B.wall_offset_mm || 0, (B.wall_offset_mm || 0) + B.depth_mm];
          if (!(sobrep(aLongoI[0], aLongoI[1], bDentro[0], bDentro[1]) && sobrep(aDentro[0], aDentro[1], bLongoJ[0], bLongoJ[1]))) return;
          const cantoA = projectPhotoIsCorner(A), cantoB = projectPhotoIsCorner(B);
          let moveB;
          if (cantoA !== cantoB) moveB = cantoA;
          else if (alto(A) !== alto(B)) moveB = alto(B);
          else moveB = true;
          if (moveB) {
            const novo = Math.round(aDentro[1]);
            if (novo + B.width_mm <= Lj + 1) {
              warnings.push(tPhoto('warn_corner_shift', { label: B.label, mm: novo }));
              B.x_mm = novo; cascataJ(B); mexeu = true;
            } else {
              warnings.push(tPhoto('warn_corner_conflict', { label: B.label }));
            }
          } else {
            const novo = Math.round(Li - bDentro[1] - A.width_mm);
            if (novo >= 0) {
              warnings.push(tPhoto('warn_corner_shift', { label: A.label, mm: novo }));
              A.x_mm = novo; cascataI(A); mexeu = true;
            } else {
              warnings.push(tPhoto('warn_corner_conflict', { label: A.label }));
            }
          }
        });
      });
      if (!mexeu) break;
    }
  }
}

// MÓDULO DE CANTO (2026-10-01, Matt: "canto 45 graus entrou virado" /
// "canto inferior com duas portas deve ser o canto 90°, ~36×36 pol, e depois
// os módulos ao lado dele").
//
// Os módulos de canto do catálogo (Base Canto 90°, Aéreo Canto 45°) são
// desenhados pra encostar no FUNDO e na ESQUERDA (peças "Fundo (trás)" +
// "Fundo (esquerda)"). Ou seja: só ficam certos no INÍCIO de uma parede
// (x=0), com a parede anterior à esquerda. Posto no FIM da parede (x+L=
// comprimento), o lado aberto/diagonal fica virado pra parede — o "entrou
// virado". Regra: canto no fim da parede i (canto côncavo 60–120° com a
// i+1) muda pra parede i+1, x=0 — é o MESMO canto físico, visto da parede
// seguinte. Depois:
//   - parede i (anterior): o que chegava no canto, na mesma faixa de
//     altura, recua pra terminar em comprimento − profundidade do canto;
//   - parede i+1: o que começa antes da largura do canto anda pra depois
//     dele (em cascata).
function projectPhotoIsCorner(it) {
  return it.kind === 'corner_base' || it.kind === 'corner_wall_cabinet' || /\bcanto\b|corner/i.test(it.module_name || '');
}
function projectPhotoNormalizeCorners(items, walls, warnings) {
  const faixa = (a, b) => a.floor_height_mm < b.floor_height_mm + b.height_mm && b.floor_height_mm < a.floor_height_mm + a.height_mm;
  const anguloOk = (i) => { const a = Number(walls[i] && walls[i].angle_to_next_deg); return a >= 60 && a <= 120; };
  items.filter((it) => it.layer !== 'floor' && projectPhotoIsCorner(it)).forEach((c) => {
    const i = c.wall_index;
    const L = walls[i] ? walls[i].length_mm : 0;
    if (c.x_mm + c.width_mm >= L - 150 && i < walls.length - 1 && anguloOk(i)) {
      // no fim da parede i → começo da parede i+1. Os lados trocam de papel:
      // o que era "largura ao longo da parede i" vira a profundidade.
      const w = c.width_mm, d = c.depth_mm;
      c.wall_index = i + 1; c.x_mm = 0; c.width_mm = d; c.depth_mm = w;
      warnings.push(tPhoto('warn_corner_moved', { label: c.label, n: i + 2 }));
    } else if (c.x_mm <= 150) {
      c.x_mm = 0;
    } else {
      warnings.push(tPhoto('warn_corner_not_in_corner', { label: c.label }));
      return;
    }
    const j = c.wall_index;
    // parede anterior: recua quem invadia o canto
    if (j > 0 && anguloOk(j - 1)) {
      const Lp = walls[j - 1].length_mm;
      let limite = Lp - c.depth_mm;
      items.filter((o) => o !== c && o.layer !== 'floor' && o.wall_index === j - 1 && faixa(o, c))
        .sort((a, b) => b.x_mm - a.x_mm)
        .forEach((o) => {
          if (o.x_mm + o.width_mm > limite + 1) {
            const novo = Math.round(limite - o.width_mm);
            if (novo >= 0) { o.x_mm = novo; warnings.push(tPhoto('warn_corner_shift', { label: o.label, mm: novo })); }
            else warnings.push(tPhoto('warn_corner_conflict', { label: o.label }));
          }
          limite = Math.min(limite, o.x_mm);
        });
    }
    // mesma parede: o resto da corrida começa depois do canto
    let fim = c.x_mm + c.width_mm;
    items.filter((o) => o !== c && o.layer !== 'floor' && o.wall_index === j && faixa(o, c))
      .sort((a, b) => a.x_mm - b.x_mm)
      .forEach((o) => {
        if (o.x_mm < fim - 1) {
          if (fim + o.width_mm <= walls[j].length_mm + 1) { o.x_mm = Math.round(fim); }
          else warnings.push(tPhoto('warn_corner_conflict', { label: o.label }));
        }
        fim = Math.max(fim, o.x_mm + o.width_mm);
      });
  });
}

// Rede de segurança: a IA às vezes lê o canto de base como DUAS bases comuns
// (uma de cada parede, se encontrando no canto). Regra do Matt: base de canto
// com duas portas é o "Base Canto 90°" (~36"×36"). Se num canto côncavo
// 60–120° sem módulo de canto houver base no FIM da parede i e base no
// COMEÇO da parede i+1, a da parede i+1 vira Base Canto 90° 914×914 (o
// normalize logo depois recua a corrida da parede i e empurra a da i+1).
function projectPhotoAutoCornerBase(items, walls, catalog, warnings, roomKind) {
  // CANTO 90° SÓ EM COZINHA (01/11, Matt: "esse módulo de canto só serve pra
  // cozinha, ele não pode ser usado em nenhum outro ambiente")
  if (roomKind && roomKind !== 'kitchen') return;
  const cantos = catalog.filter((m) => /base\s*canto\s*90/i.test(m.name));
  if (!cantos.length) return;
  const ehBase = (it) => it.layer !== 'floor' && it.floor_height_mm < 200 && it.height_mm < 1100 && !projectPhotoIsCorner(it);
  for (let i = 0; i < walls.length - 1; i++) {
    const a = Number(walls[i].angle_to_next_deg);
    if (!(a >= 60 && a <= 120)) continue;
    const temCanto = items.some((it) => projectPhotoIsCorner(it) && it.floor_height_mm < 200 &&
      ((it.wall_index === i + 1 && it.x_mm <= 150) || (it.wall_index === i && it.x_mm + it.width_mm >= walls[i].length_mm - 150)));
    if (temCanto) continue;
    const fimI = items.find((it) => ehBase(it) && it.wall_index === i && it.x_mm + it.width_mm >= walls[i].length_mm - 50);
    const iniJ = items.find((it) => ehBase(it) && it.wall_index === i + 1 && it.x_mm <= (fimI ? fimI.depth_mm : 650) + 50);
    if (!fimI || !iniJ) continue;
    // mesma variante de pé (Toe / Plastic feet) das bases vizinhas, se der pra saber
    const pes = /plastic|feet/i.test(iniJ.module_name + ' ' + fimI.module_name) ? /plastic|feet/i : /toe/i;
    const m = cantos.find((c) => pes.test(c.name)) || cantos[0];
    const lado = (r) => clampNum(914, r[0], r[2]);
    Object.assign(iniJ, {
      kind: 'corner_base', module_id: m.id, module_name: m.name,
      x_mm: 0, width_mm: lado(m.w), depth_mm: lado(m.d),
      height_mm: clampNum(iniJ.height_mm, m.h[0], m.h[2])
    });
    warnings.push(tPhoto('warn_corner_auto', { label: iniJ.label, module: m.name }));
  }
}

// Módulo em cima de porta/passagem, ou cobrindo janela → aviso.
// NUNCA COBRIR ABERTURA (01/11, Matt, print do painel sobre a janela: "nunca
// podemos cobrir uma janela, porta ou abertura, se o projeto mostra ela
// livre"). Antes só avisava; agora RESOLVE: peça encostada na parede que
// cruza janela/porta/passagem (em x E em altura) é cortada pro lado maior
// que sobra (se ainda couber ≥ 100 mm) ou tirada do projeto. Folga de 20 mm
// em volta da abertura. Painel que passa POR CIMA de uma janela (acima da
// verga) ou fica abaixo do peitoril não cruza em altura, então fica.
const PROJECT_PHOTO_OPENING_GAP_MM = 20;
function projectPhotoCheckOpenings(items, openings, warnings, walls) {
  // PILHA DECIDE JUNTA (01/11, Matt, print das prateleiras: "foram jogadas no
  // meio da parede"): prateleiras/painéis empilhados na mesma coluna (mesmo
  // módulo, mesma largura ±20, x ±100, mesma parede) são tratados como UM
  // bloco — se um precisa sair da frente da janela, todos vão pro mesmo lado.
  const pilhas = [];
  items.forEach((it) => {
    if (it.layer === 'floor' || it.include === false) return;
    const p = pilhas.find((pl) => pl[0].wall_index === it.wall_index && pl[0].module_id === it.module_id
      && Math.abs(pl[0].width_mm - it.width_mm) <= 20 && Math.abs(pl[0].x_mm - it.x_mm) <= 100);
    if (p) p.push(it); else pilhas.push([it]);
  });
  const moverPilha = (it, dx) => {
    const p = pilhas.find((pl) => pl.includes(it));
    (p || [it]).forEach((o) => { o.x_mm = Math.round(o.x_mm + dx); o._pilhaMovida = true; });
  };
  items.forEach((it) => {
    if (it.layer === 'floor' || it.include === false || it._pilhaMovida) return;
    const L = walls && walls[it.wall_index] ? Number(walls[it.wall_index].length_mm) || 0 : 0;
    openings.filter((o) => o.wall_index === it.wall_index).forEach((o) => {
      if (it.include === false) return;
      const g = PROJECT_PHOTO_OPENING_GAP_MM;
      const ox0 = o.x_mm - g, ox1 = o.x_mm + o.width_mm + g;
      const sobrepX = it.x_mm < ox1 - 1 && ox0 < it.x_mm + it.width_mm - 1;
      const pilha = pilhas.find((pl) => pl.includes(it)) || [it];
      const sobrepY = pilha.some((m) => m.floor_height_mm < o.sill_mm + o.height_mm - 10 && o.sill_mm < m.floor_height_mm + m.height_mm - 10);
      if (!sobrepX || !sobrepY) return;
      const kind = tPhoto('opening_' + o.type);
      const esq = ox0 - it.x_mm;                       // sobra à esquerda da abertura
      const dir = (it.x_mm + it.width_mm) - ox1;       // sobra à direita
      const minW = 100;
      // peça inteira cabe de um dos lados? EMPURRA (torre, aéreo inteiro),
      // escolhendo o lado mais perto; conferindo que não cai em outra abertura
      const livre = (x) => x >= 0 && (!L || x + it.width_mm <= L) && !openings.some((o2) => o2 !== o && o2.wall_index === it.wall_index
        && x < o2.x_mm + o2.width_mm + g - 1 && o2.x_mm - g < x + it.width_mm - 1
        && it.floor_height_mm < o2.sill_mm + o2.height_mm - 10 && o2.sill_mm < it.floor_height_mm + it.height_mm - 10);
      const cand = [Math.round(ox0 - it.width_mm), Math.round(ox1)].filter(livre).sort((a, b) => Math.abs(a - it.x_mm) - Math.abs(b - it.x_mm));
      const sobraCorte = Math.max(esq, dir);
      // corta só quando sobra MAIS da metade da peça; senão empurra inteira
      if (pilha.length === 1 && sobraCorte >= Math.max(minW, it.width_mm / 2)) {
        if (esq >= dir) { it.width_mm = Math.round(esq); }
        else { it.x_mm = Math.round(ox1); it.width_mm = Math.round(dir); }
        warnings.push(tPhoto('warn_cut_for_opening', { label: it.label, kind }));
      } else if (PROJECT_PHOTO_PUSH_ON_COLLISION && cand.length) {
        moverPilha(it, cand[0] - it.x_mm);
        warnings.push(tPhoto('warn_moved_for_opening', { label: it.label, kind }));
      } else {
        // 10:04 (Matt): não empurrar nem tirar — fica onde foi lido, com
        // aviso; a conferência visual decide com a referência na mão
        warnings.push(tPhoto('warn_over_opening', { label: it.label, kind }));
      }
    });
  });
}

// Itens do casamento + volume de origem → item pronto pra criar, clampado.
// ============================================================
// COMPOSIÇÕES PARAMETRIZADAS (01/10) — caixa crua + configurador de vãos
// ============================================================
// Matt: "seria muito mais preciso e versátil buscar o módulo cru na família
// dos componentes e inserir através do configurador os internos [...] um
// módulo de closet, com as prateleiras, gavetas, nichos, tudo pode ser
// colocado com o configurador, até portas". E: "todo closet usa essa base"
// = Bottom · Toe 3 · Back (com fundo).
//
// Pra cada tipo de composição: os kinds de volume que entram nela, a CAIXA
// CRUA (por nome exato, família Componentes) e os INTERNOS do configurador
// (accessory_types, por nome). A IA de leitura descreve o interior
// (colunas → zonas de baixo pra cima → portas) e o código monta a árvore de
// vãos com SÓ estes internos — a IA não escolhe peça nem monta árvore.
// Volume dessas composições NÃO passa pelo casamento com o catálogo.
//
// Pra mudar o padrão (outra caixa, outro interno), é aqui. Se virar tabela
// no ERP depois, esta constante vira o default de quando a tabela estiver
// vazia.
// FUNDO DE VERDADE (30/12, Matt: "tá botando módulo sem fundo"): o teste antigo
// era /back/ e "… · No back" também passava. Único lugar que decide.
function projectPhotoNomeComFundo(nome) {
  const n = String(nome || '');
  return /\bback\b|\bfundo\b/i.test(n) && !/\bno\s*back\b|without\s*back|sem\s*fundo/i.test(n);
}
const PROJECT_PHOTO_COMPOSITIONS = {
  // MÓVEL BASE NO CHÃO (30/12, Matt: "móvel base tá botando sem rodapé [...]
  // tem que ter o toe kick"). Só entra por _forceComp (projectPhotoBodyComp):
  // em cozinha a base continua casando com o módulo pronto do catálogo.
  base: {
    kinds: [],
    carcass: 'Stretcher · Toe 4½ · Back',
    carcassMatch: (nome) => /^stretcher\s*·\s*toe\s*4/i.test(nome) && projectPhotoNomeComFundo(nome),
    acc: {
      split_x: 'Lateral Divisoria',
      shelf: 'Prateleira fixa',
      drawer: 'Drawer',
      door: 'Porta Giro Externa',
      flap: 'Basculante Inverso'
    }
  },
  // MÓVEL SUSPENSO (14/10, Matt, vanity suspenso do Promob: "quando temos um
  // movel que nao esta enconstado no chao, nunca usar pra substituir um movel
  // com rodape. de preferencia usar sempre um stretcher em cima e base
  // embaixo. com fundo. usar sempre o modulo do construtor e criar a solucao
  // mais semelhante a original, neste caso suas gavetas"). Base/gaveteiro/
  // pia/vanity com o corpo fora do chão (projectPhotoIsSuspended) vai SEMPRE
  // pela caixa crua sem rodapé + Construtor — nunca pelo casamento (que
  // poderia escolher um módulo com Toe). A caixa é achada pelo nome exato
  // (carcass) ou, se não existir com esse nome, pelo padrão carcassMatch
  // (Stretcher + base + fundo, SEM Toe/pé) — ver projectPhotoCarcassModule.
  // Sem caixa nenhuma: cai no casamento normal, onde a mesma regra está no
  // prompt (SKILL_SUSPENSO, generate-project-from-photo).
  suspenso: {
    // Qualquer móvel BAIXO de caixa, em qualquer ambiente (Matt, 14/10: "essa
    // regra serve pra qualquer modulo dessa forma, pode ser living, office,
    // hall entrada, qualquer ambiente que aparece isso") — rack/painel de TV,
    // aparador, gaveteiro de escritório/closet, base, pia, vanity.
    kinds: ['vanity', 'base_cabinet', 'sink_base', 'drawer_base', 'tv_unit', 'closet_drawer_unit', 'desk', 'other'],
    carcass: 'Stretcher · Bottom · Back',
    carcassMatch: (nome) => /stretcher/i.test(nome) && projectPhotoNomeComFundo(nome) && /bottom|base/i.test(nome)
      && !/toe|feet|p[ée]s?\b|plinth|rodap/i.test(nome),
    acc: {
      split_x: 'Lateral Divisoria',
      shelf: 'Prateleira fixa',
      drawer: 'Drawer',
      door: 'Porta Giro Externa',
      flap: 'Basculante Inverso'
    }
  },
  // AÉREO (01/11, Matt: "módulos aéreos não podem entrar com rodapé, pés de
  // plástico ou pés 4½ rebaixados. Devem sempre entrar com base e base.
  // Isso vale pra todo aéreo que não toca o chão" / "com ou sem stretcher em
  // cima"). Qualquer composição cujo volume está fora do chão vem pra cá
  // (projectPhotoCompositionOf), e módulo pronto com Toe/pé escolhido pela
  // IA pra volume fora do chão também é trocado por esta (pipeline).
  aereo: {
    kinds: [],
    carcass: 'Bottom · Bottom · Back',
    carcassMatch: (nome) => /(bottom|stretcher)\s*·\s*bottom/i.test(nome) && projectPhotoNomeComFundo(nome)
      && !/toe|feet|p[ée]s?\b|plinth|rodap/i.test(nome),
    acc: {
      split_x: 'Lateral Divisoria',
      shelf: 'Prateleira fixa',
      drawer: 'Drawer',
      hanger: 'Cabide tubular',
      door: 'Porta Giro Externa',
      flap: 'Basculante Inverso'
    }
  },
  closet: {
    kinds: ['closet_tower', 'closet_drawer_unit', 'wardrobe'],
    carcass: 'Bottom · Toe 3 · Back',
    acc: {
      split_x: 'Lateral Divisoria',
      shelf: 'Prateleira fixa',
      drawer: 'Drawer',
      hanger: 'Cabide tubular',
      door: 'Porta Giro Externa',
      flap: 'Basculante Inverso'
    }
  }
};

// ---------- AULAS DA IA (migration 255, tela "Ensinar a IA" — portal-33) ----------
// Cache das aulas ativas; vão pra função (read/match) e o portal ainda
// garante o alvo aqui (volume que casa com a aula → módulo/composição dela).
let aiLessonsCache = null;
async function loadAiLessons(force) {
  if (aiLessonsCache && !force) return aiLessonsCache;
  try {
    const { data, error } = await supabaseClient.from('ai_lessons').select('*').eq('active', true).order('sort_order').order('created_at');
    aiLessonsCache = error ? [] : (data || []);
  } catch (e) { aiLessonsCache = []; }
  return aiLessonsCache;
}
// Aula que cobre o volume: kind na lista da aula, OU palavra-chave da aula
// no rótulo/notas do volume (4+ letras, sem acento, sem caixa).
function aiLessonNorm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function projectPhotoLessonFor(v, lessons) {
  const txt = aiLessonNorm((v && v.label) + ' ' + (v && v.notes) + ' ' + (v && v.kind));
  return (lessons || aiLessonsCache || []).find((l) => {
    if (!l || l.active === false) return false;
    if (Array.isArray(l.volume_kinds) && l.volume_kinds.length && l.volume_kinds.includes(v.kind)) return true;
    return (l.keywords || []).some((k) => { const n = aiLessonNorm(k).trim(); return n.length >= 3 && txt.includes(n); });
  }) || null;
}

// Altura a partir da qual o móvel de composição é separado em uma caixa por
// coluna (montagem: caixa larga e alta não passa por porta/corredor).
const PROJECT_PHOTO_SPLIT_TALL_MM = 1200;

// Suspenso: corpo de base (até ~1,1 m de altura) com a base a pelo menos
// 50 mm do chão e abaixo de 1 m (acima disso é aéreo/espelheira, outro caso).
const PROJECT_PHOTO_SUSPENDED_MIN_MM = 50;
function projectPhotoIsSuspended(v) {
  const fh = Number(v && v.floor_height_mm) || 0;
  return fh >= PROJECT_PHOTO_SUSPENDED_MIN_MM && fh < 1000 && (Number(v.height_mm) || 0) < 1100;
}
// Fora do chão (regra do Matt, 01/11): "o que não tocar no chão deve ter
// bottom inferior como padrão. Mas pode ter stretcher em cima, ou bottom,
// ou gola — depende de cada caso. Bottom mais bottom só pra módulos aéreos
// mesmo, acima de 700 mm do chão." 50 mm de tolerância de leitura.
const PROJECT_PHOTO_AEREO_MIN_MM = 700;
function projectPhotoOffFloor(v) { return (Number(v && v.floor_height_mm) || 0) >= PROJECT_PHOTO_SUSPENDED_MIN_MM; }
// composição certa pra um volume fora do chão: aéreo (base e base) acima de
// 700; abaixo disso suspenso (stretcher em cima, base embaixo). Gola etc. via aula.
function projectPhotoOffFloorComp(v) { return (Number(v.floor_height_mm) || 0) >= PROJECT_PHOTO_AEREO_MIN_MM ? 'aereo' : 'suspenso'; }
// REGRA SIMPLES DO MATT (01/11 10:18, prints dos cascos): fora de cozinha,
// corpo = caixa de Componentes pela posição — no chão ou até 700 mm:
// "Stretcher · Bottom · Back" (composição 'suspenso', mesmo casco); acima de
// 700: "Bottom · Bottom · Back" ('aereo'). Closet (torre/guarda-roupa)
// continua com a base de closet (Toe 3). "E aí entra o Construtor pra
// definir prateleiras, portas ou gavetas."
const PROJECT_PHOTO_BODY_KINDS = ['base_cabinet', 'sink_base', 'drawer_base', 'wall_cabinet', 'tall_cabinet', 'appliance_housing', 'vanity',
  'tv_unit', 'desk', 'bench', 'bookcase', 'shelf_unit', 'nightstand', 'dresser', 'shoe_rack', 'island', 'peninsula'];
function projectPhotoBodyComp(v) {
  if (PROJECT_PHOTO_COMPOSITIONS.closet.kinds.includes(v.kind)) return projectPhotoOffFloor(v) ? projectPhotoOffFloorComp(v) : 'closet';
  // 30/12: base/pia/gaveteiro/vanity/ilha NO CHÃO = toe kick 4½ (antes caía
  // no casco do suspenso, sem rodapé). Móvel solto (rack, cômoda…) segue igual.
  if (!projectPhotoOffFloor(v) && PROJECT_PHOTO_TOE_KINDS.includes(v.kind)) return 'base';
  return projectPhotoOffFloorComp(v);
}
const PROJECT_PHOTO_TOE_KINDS = ['base_cabinet', 'sink_base', 'drawer_base', 'vanity', 'island', 'peninsula'];
// RODAPÉ LIDO COMO VÃO (30/12): a leitura às vezes põe a base do corpo em cima
// do toe kick (~114 mm do chão) e o móvel virava "suspenso", sem rodapé.
// Suspenso de verdade começa em ~150 mm. Desce até o chão, mantendo o topo.
const PROJECT_PHOTO_TOE_READ_MAX_MM = 130;
function projectPhotoFixToeRead(volumes) {
  (volumes || []).forEach((v) => {
    const fh = Number(v && v.floor_height_mm) || 0;
    if (fh <= 0 || fh > PROJECT_PHOTO_TOE_READ_MAX_MM || !PROJECT_PHOTO_TOE_KINDS.includes(v.kind)) return;
    v.height_mm = (Number(v.height_mm) || 0) + fh;
    v.floor_height_mm = 0;
  });
}
function projectPhotoCompositionOf(v) {
  // forçado pelo pipeline (módulo com rodapé escolhido pra volume fora do chão)
  if (v && v._forceComp && PROJECT_PHOTO_COMPOSITIONS[v._forceComp]) return v._forceComp;
  let comp = null;
  // aula manda (01/11): composição pedida na aula, ou módulo (= não é composição)
  const aula = projectPhotoLessonFor(v);
  if (aula && aula.target) {
    if (aula.target.mode === 'composition' && PROJECT_PHOTO_COMPOSITIONS[aula.target.composition || 'closet']) comp = aula.target.composition || 'closet';
    else if (aula.target.mode === 'module' || aula.target.mode === 'skip') return null;
  }
  if (!comp && projectPhotoIsSuspended(v) && PROJECT_PHOTO_COMPOSITIONS.suspenso.kinds.includes(v.kind)) comp = 'suspenso';
  if (!comp) comp = Object.keys(PROJECT_PHOTO_COMPOSITIONS).find((k) => k !== 'suspenso' && k !== 'aereo' && PROJECT_PHOTO_COMPOSITIONS[k].kinds.includes(v.kind)) || null;
  // composição com rodapé (closet/Toe) fora do chão → aéreo (≥700) ou suspenso
  if (comp && comp !== 'suspenso' && comp !== 'aereo' && projectPhotoOffFloor(v)) comp = projectPhotoOffFloorComp(v);
  return comp;
}
// Caixa crua da composição: nome exato primeiro; senão o padrão (se houver).
function projectPhotoCarcassModule(comp, catalog) {
  const c = PROJECT_PHOTO_COMPOSITIONS[comp];
  if (!c) return null;
  return catalog.find((m) => m.name === c.carcass)
    || (c.carcassMatch ? catalog.find((m) => c.carcassMatch(String(m.name || ''))) : null)
    || null;
}
// Volumes que vão pelo caminho "caixa crua + configurador" (se a caixa
// existir no catálogo — senão caem no casamento normal, sem perder nada).
function projectPhotoDirectVolumes(room, catalog) {
  return room.volumes.filter((v) => {
    const comp = projectPhotoCompositionOf(v);
    return comp && v.layer !== 'floor' && !!projectPhotoCarcassModule(comp, catalog);
  });
}

// Interior padrão quando a IA não descreveu (porta fechada, sem vista).
// Interior padrão de um CORPO genérico (caixa de Componentes) quando a
// leitura não descreveu o interior: gavetas se leu gavetas, senão porta(s)
// se leu porta, senão aberto com prateleira(s) a cada ~350 mm.
// 30/12 (Matt: "ele não escolhe os internos coerente"): monta pelo que a
// FRENTE mostra. Antes, 1 gaveta lida enchia o móvel inteiro de gavetas.
//   gaveta + porta → gaveta em cima, porta embaixo (3+ gavetas com porta num
//   móvel largo → coluna de gavetas ao lado da coluna de porta);
//   só gaveta → distribui o total lido; só porta → 1 prateleira na base
//   (pia sem prateleira); nada → aberto com prateleira a cada ~350.
const PROJECT_PHOTO_COL_MAX_MM = 914;
const PROJECT_PHOTO_TOP_DRAWER_MM = 160;
function projectPhotoBodyDefaultInterior(v) {
  const gav = Math.max(0, Math.round(Number(v.drawers) || 0)), portas = Math.max(0, Math.round(Number(v.doors) || 0));
  const w = Number(v.width_mm) || 600;
  const toe = !projectPhotoOffFloor(v) && PROJECT_PHOTO_TOE_KINDS.includes(v.kind) ? 114 : 0;
  const h = Math.max(200, (Number(v.height_mm) || 600) - toe);
  const minCols = Math.max(1, Math.ceil((w - 1) / PROJECT_PHOTO_COL_MAX_MM));
  const pia = v.kind === 'sink_base';
  const nPrat = pia ? 0 : (h < 1100 ? (h < 450 ? 0 : 1) : Math.max(1, Math.round(h / 400) - 1));
  const parte = (total, n, k) => Math.floor(total / n) + (k < total % n ? 1 : 0);
  const colPorta = (cw, folhas, nGav) => {
    const hg = nGav > 0 ? Math.min(h * 0.6, PROJECT_PHOTO_TOP_DRAWER_MM * nGav) : 0;
    const zones = [{ type: 'shelves', height_mm: Math.round(h - hg), count: nPrat }];
    if (hg) zones.push({ type: 'drawers', height_mm: Math.round(hg), count: nGav });
    const c = { width_mm: Math.round(cw), zones, doors: 'hinged', doors_cover: 'all' };
    if (folhas >= 2) c._folhas2 = true;
    return c;
  };
  const colGav = (cw, n) => ({ width_mm: Math.round(cw), zones: [{ type: 'drawers', height_mm: h, count: Math.max(1, n) }], doors: 'none', doors_cover: 'all' });

  if (gav && portas) {
    if (gav >= 3 && gav > portas && w >= 600) {
      const wg = Math.min(PROJECT_PHOTO_COL_MAX_MM, w / (portas + 1)), wp = w - wg;
      const nP = Math.max(1, Math.ceil((wp - 1) / PROJECT_PHOTO_COL_MAX_MM));
      return { columns: [colGav(wg, gav)].concat(Array.from({ length: nP }, (_, k) => colPorta(wp / nP, parte(portas, nP, k), 0))) };
    }
    const lado = gav > 1 && gav <= portas && w / gav >= 250 ? gav : 1;
    const n = Math.max(minCols, lado);
    return { columns: Array.from({ length: n }, (_, k) => colPorta(w / n, parte(portas, n, k), parte(gav, n, k))) };
  }
  if (gav) {
    const n = Math.min(minCols, gav);
    return { columns: Array.from({ length: n }, (_, k) => colGav(w / n, parte(gav, n, k))) };
  }
  if (portas) {
    return { columns: Array.from({ length: minCols }, (_, k) => colPorta(w / minCols, parte(portas, minCols, k), 0)) };
  }
  return { columns: Array.from({ length: minCols }, () => ({
    width_mm: Math.round(w / minCols), zones: [{ type: 'shelves', height_mm: h, count: Math.max(1, Math.round(h / 350) - 1) }], doors: 'none', doors_cover: 'all'
  })) };
}
// A leitura do interior serve? Sem coluna, ou sem gaveta nenhuma quando a
// frente tem gaveta = não serve (vai pelo que a frente mostra).
function projectPhotoInteriorCoerente(v) {
  const cols = (v && v.interior && Array.isArray(v.interior.columns) ? v.interior.columns : []).filter((c) => c && Array.isArray(c.zones) && c.zones.length);
  if (!cols.length) return false;
  if ((Number(v.drawers) || 0) > 0 && !cols.some((c) => c.zones.some((z) => z && z.type === 'drawers'))) return false;
  return true;
}

// Interior de um módulo CASADO: o lido (projectPhotoMatchedInterior) ou,
// se o módulo é um casco cru de Componentes, o padrão do corpo. Casco cru
// não tem porta própria: se a leitura viu porta, as colunas ganham porta.
// Frente com porta e nenhuma coluna com porta na leitura → põe nas colunas que
// têm vão fora das gavetas (a árvore nunca cobre gaveta com porta).
function projectPhotoPortasQueFaltam(v, interior) {
  if (!((Number(v.doors) || 0) > 0) || interior.columns.some((c) => c && c.doors && c.doors !== 'none')) return;
  interior.columns.forEach((c) => {
    if (c && (c.zones || []).some((z) => z && z.type !== 'drawers')) { c.doors = 'hinged'; c.doors_cover = 'all'; }
  });
}
function projectPhotoCarcassInterior(v, m, heightMm) {
  const casco = PROJECT_PHOTO_CARCASS_RE.test(String((m && m.name) || ''));
  // casco lido com frente: vale a leitura inteira (portas por coluna) ou, se
  // ela não bate com a frente, o que a frente mostra (30/12)
  if (casco && ((Number(v.doors) || 0) + (Number(v.drawers) || 0)) > 0) {
    if (!projectPhotoInteriorCoerente(v)) return projectPhotoBodyDefaultInterior(v);
    const lido = JSON.parse(JSON.stringify(v.interior));
    projectPhotoPortasQueFaltam(v, lido);
    return lido;
  }
  let interior = projectPhotoMatchedInterior(v, heightMm);
  if (!interior && casco) interior = projectPhotoBodyDefaultInterior(v);
  if (interior && casco && (Number(v.doors) || 0) > 0 && (interior.columns || []).every((c) => !c.doors || c.doors === 'none')) {
    interior.columns.forEach((c) => { c.doors = 'hinged'; c.doors_cover = 'all'; });
  }
  return interior;
}

function projectPhotoDefaultInterior(v) {
  // interior da aula, se ela trouxe (01/11)
  const aula = projectPhotoLessonFor(v);
  if (aula && aula.target && aula.target.interior && Array.isArray(aula.target.interior.columns) && aula.target.interior.columns.length) {
    return JSON.parse(JSON.stringify(aula.target.interior));
  }
  // Suspenso sem interior lido: gavetas em colunas de ~600 mm (o mais comum
  // em vanity); porta de giro se a leitura viu porta e nenhuma gaveta.
  // 30/12: com gaveta E porta lidas, ou móvel base no chão, vai pela frente
  if (v._forceComp === 'base' || ((Number(v.drawers) || 0) > 0 && (Number(v.doors) || 0) > 0 && !PROJECT_PHOTO_COMPOSITIONS.closet.kinds.includes(v.kind))) return projectPhotoBodyDefaultInterior(v);
  if (projectPhotoCompositionOf(v) === 'suspenso') {
    const nCols = Math.max(1, Math.round((Number(v.width_mm) || 600) / 600));
    const gav = Number(v.drawers) || 0;
    const porta = (Number(v.doors) || 0) > 0 && gav === 0;
    const porCol = porta ? 0 : Math.max(1, Math.round((gav || 2 * nCols) / nCols));
    const colW = Math.round((Number(v.width_mm) || 600) / nCols);
    return { columns: Array.from({ length: nCols }, () => ({
      width_mm: colW,
      zones: porta ? [{ type: 'shelves', height_mm: v.height_mm, count: 1 }] : [{ type: 'drawers', height_mm: v.height_mm, count: porCol }],
      doors: porta ? 'hinged' : 'none', doors_cover: 'all'
    })) };
  }
  // corpo genérico fora de cozinha (01/11): gavetas se leu gavetas, senão
  // porta(s) se leu porta, senão aberto com prateleira(s) a cada ~350
  if (v._forceComp && (v._forceComp === 'aereo' || v._forceComp === 'suspenso')) return projectPhotoBodyDefaultInterior(v);
  if (v.kind === 'closet_drawer_unit') {
    return { columns: [{ width_mm: v.width_mm, zones: [{ type: 'drawers', height_mm: v.height_mm, count: Math.max(2, v.drawers || 3) }], doors: 'none', doors_cover: 'all' }] };
  }
  return { columns: [{ width_mm: v.width_mm, zones: [
    { type: 'hanging', height_mm: 1650, count: 1 },
    { type: 'shelves', height_mm: Math.max(300, v.height_mm - 1650), count: 2 }
  ], doors: (v.doors || 0) > 0 ? 'hinged' : 'none', doors_cover: 'all' }] };
}

// PORTAS SEM DIVISÓRIA NO MEIO (01/11, Matt: "pode colocar 2 portas no
// construtor sem usar a divisória como usou, pra evitar de dar problema nas
// portas"). Duas colunas vizinhas que só têm porta de giro (sem gaveta)
// viram UMA coluna com porta de 2 folhas: some a Lateral Divisoria entre
// elas e cada folha fica com a dobradiça na lateral de fora do módulo.
// Nunca duas portas apoiando dobradiça na mesma divisória. Coluna de porta
// que sobra ao lado de um par fica com a dobradiça do lado de fora (lado
// oposto ao par). Só junta se as zonas forem do mesmo tipo, na mesma ordem.
function projectPhotoMergeDoorColumns(cols, esp) {
  const E = Number(esp) || 19.5;
  const soPorta = (c) => c && !c._folhas2 && c.doors === 'hinged' && c.doors_cover !== 'above_drawers'
    && (c.zones || []).every((z) => z && z.type !== 'drawers');
  const assinatura = (c) => (c.zones || []).filter((z) => z && Number(z.height_mm) > 0).map((z) => z.type).join('|');
  const out = [];
  for (let i = 0; i < cols.length; i++) {
    const a = cols[i], b = cols[i + 1];
    if (soPorta(a) && soPorta(b) && assinatura(a) === assinatura(b)) {
      const zonas = a.zones.map((z, zi) => {
        const zb = b.zones[zi] || {};
        return Object.assign({}, z, { count: Math.max(Number(z.count) || 0, Number(zb.count) || 0) });
      });
      out.push(Object.assign({}, a, {
        width_mm: (Number(a.width_mm) || 0) + (Number(b.width_mm) || 0) + E,
        zones: zonas, _folhas2: true
      }));
      i++;
      continue;
    }
    out.push(Object.assign({}, a));
  }
  // porta simples encostada num par: dobradiça do lado oposto ao par
  out.forEach((c, i) => {
    if (!soPorta(c)) return;
    const esq = out[i - 1], dir = out[i + 1];
    if (esq && soPorta(esq) && !(dir && soPorta(dir))) c._lado = 'right';
    else if (dir && soPorta(dir)) c._lado = 'left';
  });
  return out;
}

// Árvore de vãos (LayoutEngine) a partir da descrição da IA. PURA: recebe o
// catálogo do configurador (cat, chave = id do accessory_type) e a zona
// interna real da caixa ({w, h}); devolve a raiz. Avisos vão em warnings.
function projectPhotoInteriorTree(spec, cat, zona, comp, warnings, label) {
  const L = LayoutEngine;
  const accId = (nome) => Object.keys(cat).find((k) => cat[k] && cat[k].name === nome) || null;
  const A = {};
  Object.keys(comp.acc).forEach((k) => { A[k] = accId(comp.acc[k]); });
  const ESP = 19.5;
  const root = L.newVoid();
  const avisados = new Set();
  const avisa = (chave, vars) => { if (!avisados.has(chave)) { avisados.add(chave); warnings.push(tPhoto(chave, Object.assign({ label }, vars || {}))); } };

  let cols = (spec && Array.isArray(spec.columns) ? spec.columns : []).filter((c) => c && Array.isArray(c.zones));
  if (!cols.length) return root;
  cols = projectPhotoMergeDoorColumns(cols, ESP);
  if (cols.length > 1 && !A.split_x) { avisa('warn_interior_missing_acc', { acc: comp.acc.split_x }); cols = [cols[0]]; }

  // larguras: todas fixas menos a MAIOR (elástica, absorve o erro de leitura)
  if (cols.length > 1) {
    L.applySplit(root, A.split_x, cols.length - 1, cat);
    const util = zona.w - ESP * (cols.length - 1);
    const soma = cols.reduce((a, c) => a + (Number(c.width_mm) || 0), 0) || util;
    const k = util / soma;
    const fillIdx = cols.reduce((bi, c, i) => (c.width_mm > cols[bi].width_mm ? i : bi), 0);
    root.children.forEach((n, i) => {
      if (i === fillIdx) { n.sizeMode = 'fill'; n.sizeValue = null; }
      else { n.sizeMode = 'fixed'; n.sizeValue = Math.max(150, Math.round((Number(cols[i].width_mm) || 300) * k)); }
    });
  }
  const colNodes = cols.length > 1 ? root.children : [root];

  cols.forEach((c, ci) => {
    const node = colNodes[ci];
    const zonas = c.zones.filter((z) => z && Number(z.height_mm) > 0);
    if (!zonas.length) return;
    let zoneNodes = [node];
    if (zonas.length > 1) {
      if (!A.shelf) { avisa('warn_interior_missing_acc', { acc: comp.acc.shelf }); return; }
      L.applySplit(node, A.shelf, zonas.length - 1, cat);
      const util = zona.h - ESP * (zonas.length - 1);
      const soma = zonas.reduce((a, z) => a + Number(z.height_mm), 0) || util;
      const k = soma > util ? util / soma : 1;
      // elástica = cabideiro (ou a maior zona) — é onde 2 cm a mais não fazem falta
      let fillIdx = zonas.findIndex((z) => z.type === 'hanging');
      if (fillIdx < 0) fillIdx = zonas.reduce((bi, z, i) => (Number(z.height_mm) > Number(zonas[bi].height_mm) ? i : bi), 0);
      node.children.forEach((n, i) => {
        if (i === fillIdx) { n.sizeMode = 'fill'; n.sizeValue = null; }
        else { n.sizeMode = 'fixed'; n.sizeValue = Math.max(60, Math.round(Number(zonas[i].height_mm) * k)); }
      });
      zoneNodes = node.children;
    }
    zonas.forEach((z, zi) => {
      const zn = zoneNodes[zi];
      const n = Math.max(0, Math.round(Number(z.count) || 0));
      if (z.type === 'drawers') {
        if (!A.drawer) return avisa('warn_interior_missing_acc', { acc: comp.acc.drawer });
        L.applyContent(zn, A.drawer, cat);
        if (n > 1) zn.content.params = Object.assign({}, zn.content.params, { quantidade: n });
      } else if (z.type === 'hanging') {
        if (!A.hanger) return avisa('warn_interior_missing_acc', { acc: comp.acc.hanger });
        L.applyContent(zn, A.hanger, cat);
      } else if ((z.type === 'shelves' || z.type === 'shoes') && n > 0) {
        if (z.type === 'shoes') avisa('warn_interior_shoes');
        if (A.shelf) L.applySplit(zn, A.shelf, n, cat);
      }
    });

    // portas
    if (c.doors && c.doors !== 'none') {
      let porta = c.doors === 'flap' ? (A.flap || A.door) : A.door;
      if (c.doors === 'sliding') avisa('warn_interior_sliding');
      if (!porta) return avisa('warn_interior_missing_acc', { acc: comp.acc.door });
      const temGaveta = zonas.some((z) => z.type === 'drawers');
      if (!temGaveta && c.doors_cover !== 'above_drawers') {
        if (cols.length > 1) L.applyFront(root, porta, ci, ci, cat);
        else L.applyFront(root, porta, null, null, cat);
        // 2 folhas / lado da dobradiça vindos de projectPhotoMergeDoorColumns
        const fr = root.fronts && root.fronts[root.fronts.length - 1];
        if (fr && (c._folhas2 || c._lado)) {
          fr.params = Object.assign({}, fr.params || {}, c._folhas2 ? { folhas_escolha: '2' } : {}, c._lado ? { lado: c._lado } : {});
        }
      } else if (zonas.length > 1) {
        // PORTA NUNCA COBRE GAVETA (30/12): uma porta por trecho seguido sem
        // gaveta. Antes ia do 1º vão até o topo, por cima da gaveta de cima.
        const acimaDeGaveta = (i) => zonas.slice(0, i).some((q) => q.type === 'drawers');
        for (let i = 0; i < zonas.length; i++) {
          if (zonas[i].type === 'drawers') continue;
          let f = i;
          while (f + 1 < zonas.length && zonas[f + 1].type !== 'drawers') f++;
          if (c.doors_cover !== 'above_drawers' || acimaDeGaveta(i)) {
            L.applyFront(node, porta, i, f, cat);
            const fr = node.fronts && node.fronts[node.fronts.length - 1];
            if (fr && c._folhas2) fr.params = Object.assign({}, fr.params || {}, { folhas_escolha: '2' });
          }
          i = f;
        }
      }
    }
  });
  return root;
}

// INTERIOR DE MÓDULO CASADO COM O CATÁLOGO (13/10, Matt, print de um
// módulo alto aberto saindo vazio: "se tiver prateleiras pode colocar via
// construtor, conforme o número na foto ou PDF. não deixar os vãos vazios
// quando tem interno"). Mesmos internos do closet (prateleira fixa,
// divisória, gaveta, cabide), mas SEM porta — o módulo do catálogo já traz
// as dele.
const PROJECT_PHOTO_INTERIOR_GENERIC = {
  acc: {
    split_x: 'Lateral Divisoria',
    shelf: 'Prateleira fixa',
    drawer: 'Drawer',
    hanger: 'Cabide tubular',
    // 12:10: casco de Componentes casado pela IA também ganha porta/basculante
    door: 'Porta Giro Externa',
    flap: 'Basculante Inverso'
  }
};
// kinds que nunca recebem interior (não são caixa)
const PROJECT_PHOTO_NO_INTERIOR_RE = /panel|filler|floating_shelf|appliance|fridge|range|oven|hood|dishwasher|microwave|tv|sofa|column|beam|countertop/i;
// GAVETA MÍNIMA (01/11, Matt, print da desk: "colocou 2 gavetas que não
// cabem, isso viola todos nossos mínimos estipulados, uma gaveta nunca pode
// ser menor do que 100 mm. aqui colocou 2 gavetas onde deveria ser uma só").
// Vale pra todo interior que vai pro Construtor (composição e módulo
// casado): zona de gavetas com altura h cabe no máximo floor(h/100) gavetas
// (mínimo 1). Zona sem altura lida divide a altura útil por igual.
const PROJECT_PHOTO_DRAWER_MIN_MM = 100;
// GAVETA LARGA DEMAIS VIRA PORTA (01/11, Matt: "quando um bloco de móvel é
// muito grande pra colocar uma gaveta, pega o mesmo tamanho e troca para
// portas"): coluna mais larga que isto com zona de gavetas → a zona vira
// prateleira(s) e a coluna ganha porta de giro.
const PROJECT_PHOTO_DRAWER_MAX_W_MM = 1200;
// ...ou gaveta ALTA demais (Matt, 10:40): frente de gaveta acima disto → porta.
const PROJECT_PHOTO_DRAWER_MAX_H_MM = 400;
function projectPhotoSanitizeInterior(interior, heightMm, espessura) {
  if (!interior || !Array.isArray(interior.columns)) return interior;
  const E = Number(espessura) || 19;
  const util = Math.max(0, (Number(heightMm) || 0) - 2 * E);
  interior.columns.forEach((c) => {
    const zones = (c && Array.isArray(c.zones)) ? c.zones : [];
    if (!zones.length) return;
    const alturaZona = (z) => Number(z.height_mm) > 0 ? Number(z.height_mm) : util / Math.max(1, zones.length);
    const gavetaAlta = zones.some((z) => z && z.type === 'drawers' && alturaZona(z) / Math.max(1, Number(z.count) || 1) > PROJECT_PHOTO_DRAWER_MAX_H_MM);
    if (((Number(c.width_mm) || 0) > PROJECT_PHOTO_DRAWER_MAX_W_MM || gavetaAlta) && zones.some((z) => z && z.type === 'drawers')) {
      zones.forEach((z) => { if (z && z.type === 'drawers') { z.type = 'shelves'; z.count = Math.max(0, (Number(z.count) || 1) - 1); } });
      c.doors = 'hinged'; c.doors_cover = 'all';
      interior._gavetaVirouPorta = true;
    }
    const semAltura = zones.filter((z) => !(Number(z.height_mm) > 0));
    const comAltura = zones.reduce((a, z) => a + (Number(z.height_mm) > 0 ? Number(z.height_mm) : 0), 0);
    const sobra = Math.max(0, util - comAltura);
    zones.forEach((z) => {
      if (!z || z.type !== 'drawers') return;
      const h = Number(z.height_mm) > 0 ? Number(z.height_mm) : (semAltura.length ? sobra / semAltura.length : util);
      const max = Math.max(1, Math.floor(h / PROJECT_PHOTO_DRAWER_MIN_MM));
      if ((Number(z.count) || 0) > max) z.count = max;
    });
  });
  return interior;
}

function projectPhotoMatchedInterior(v, heightMm) {
  if (!v || PROJECT_PHOTO_NO_INTERIOR_RE.test(String(v.kind || ''))) return null;
  // módulo pronto de frente fechada já traz gaveta/porta/prateleira dele; o
  // interior lido agora descreve a FRENTE (30/12) e dobraria as peças
  if (((Number(v.doors) || 0) + (Number(v.drawers) || 0)) > 0 && !/vidr|glass|abert|open/i.test(String(v.front_style || ''))) return null;
  const cols = (v.interior && Array.isArray(v.interior.columns) ? v.interior.columns : [])
    .filter((c) => c && Array.isArray(c.zones) && c.zones.some((z) => z && z.type !== 'open' || (z && Number(z.count) > 0)));
  if (cols.length) {
    return { columns: cols.map((c) => Object.assign({}, c, { doors: 'none', doors_cover: 'all' })) };
  }
  // Aberto (sem porta/gaveta) e sem descrição do interior: prateleiras a
  // cada ~350 mm — vão vazio num nicho/estante quase nunca é o que existe.
  const aberto = (Number(v.doors) || 0) === 0 && (Number(v.drawers) || 0) === 0
    && (v.kind === 'open_shelf' || /abert|open/i.test(String(v.front_style || '')));
  const h = Number(heightMm) || Number(v.height_mm) || 0;
  if (aberto && h >= 600) {
    const n = Math.max(1, Math.round(h / 350) - 1);
    return { columns: [{ width_mm: v.width_mm, zones: [{ type: 'shelves', height_mm: h, count: n }], doors: 'none', doors_cover: 'all' }], _padrao: true };
  }
  return null;
}
// O módulo já tem prateleira/gaveta própria no cadastro? Aí não mexe —
// senão dobra o interior.
function projectPhotoSlotHasOwnInterior(slot) {
  const bd = (slot && slot.result && slot.result.breakdown) || [];
  const tem = (lista) => lista.some((pc) => pc && (/prateleira|shelf|gaveta|drawer|divis/i.test(String(pc.name || pc.reference || pc.component_name || ''))
    || (pc.is_module && tem(pc.child_breakdown || []))));
  return tem(bd);
}

// Aplica o interior no slot recém-criado (caixa crua) — o mesmo caminho do
// botão "Salvar" do configurador (applyProjectBuilderToSlot, portal-07).
async function projectPhotoApplyInterior(slot, it, warnings) {
  if (typeof LayoutEngine === 'undefined' || typeof loadProjectBuilderCatalog !== 'function') return;
  // trava de segurança (01/11): painel/tampo/prateleira nunca vai pro configurador
  if (!it.interior || PROJECT_PHOTO_PANEL_RE.test(String((slot.module && slot.module.name) || it.module_name || ''))) return;
  const comp = PROJECT_PHOTO_COMPOSITIONS[it.composition] || (it.composition ? null : PROJECT_PHOTO_INTERIOR_GENERIC);
  if (!comp) return;
  if (!it.composition) {
    if (slot.layout) return; // módulo já veio com árvore de vãos própria
    if (projectPhotoSlotHasOwnInterior(slot)) return;
  }
  const carregado = await loadProjectBuilderCatalog(slot.module.id);
  const cat = (carregado && carregado.cat) || {};
  const zona = computeProjectSlotInnerZone(slot);
  const root = projectPhotoInteriorTree(it.interior, cat, zona, comp, warnings, it.label);
  const vazia = !root.splitAxis && !root.content && !(root.fronts || []).length;
  if (vazia) return;
  slot.layout = LayoutEngine.serialize(root);
  accessoryCatalogCache = Object.assign({}, (typeof accessoryCatalogCache !== 'undefined' && accessoryCatalogCache) || {}, cat);
  try { recomputeProjectSlotPricing(slot); } catch (e) { console.error('[foto-projeto] interior:', e); }
}

// PROFUNDIDADES PADRÃO DA LEGNO (01/10, Matt: "todo vanity tem 21
// polegadas de profundidade. isso é padrão") — valem por cima do que a IA
// leu (a leitura erra profundidade com facilidade: numa foto de frente ela
// quase não aparece). Clampado no min/max do módulo escolhido.
const PROJECT_PHOTO_STANDARD_DEPTH_MM = {
  vanity: 533.4 // 21"
};
// Em ambiente de BANHEIRO (PDF: room.kind='bathroom'), todo corpo de piso
// baixo (base, gaveteiro, pia) é vanity, mesmo que a IA tenha chamado de base.
function projectPhotoStandardDepthKind(v, roomKind) {
  if (v.kind === 'vanity') return 'vanity';
  // vanity pode ser de piso OU suspenso (lavabo) — só fica de fora o que é
  // alto (torre) ou de parede alta (espelheira/aéreo).
  const corpoDeVanity = v.layer !== 'floor' && Number(v.floor_height_mm) < 1000 && Number(v.height_mm) < 1100;
  if (roomKind === 'bathroom' && corpoDeVanity && ['base_cabinet', 'sink_base', 'drawer_base', 'other'].includes(v.kind)) return 'vanity';
  return null;
}

// COR DA CAIXA CRUA (01/10, Matt: "os closets entraram brancos, e tem cores
// diferentes"). Duas causas: (1) closet não passava pelo casamento, então
// ficava sem cor nenhuma = a padrão (White Classic); (2) as portas/frentes
// que o CONFIGURADOR insere têm papel de cor próprio (Porta/Frente) que o
// módulo cru nunca teve — rebuildProjectSlotLayoutPieces (portal-07) dá a
// esse papel a 1ª opção da lista, não a cor da caixa. Aqui, DEPOIS do
// interior montado, pinta todos os papéis do slot: frentes com
// front_color_name, o resto com color_name; e recalcula o preço.
const PROJECT_PHOTO_FRONT_ROLE_RE = /porta|frente|gaveta|door|front|drawer|puerta|cajon|cajón/i;
function projectPhotoPaintComposition(slot, it, warnings) {
  const roles = (typeof colorRolesCache !== 'undefined' && colorRolesCache) || [];
  const opcoes = slot.colorOptionsByRole || {};
  const todas = [].concat(...Object.values(opcoes).map((l) => l || []));
  // papel com lista própria (ex.: Puxador) só aceita cor da própria lista
  const acha = (roleId, nome) => ((opcoes[roleId] || []).length ? opcoes[roleId] : todas).find((c) => c.name === nome) || null;
  const papeis = new Set([...Object.keys(opcoes), ...Object.keys(slot.colorsByRole || {})]);
  let aplicou = 0, faltou = null;
  papeis.forEach((roleId) => {
    const nomePapel = (roles.find((r) => String(r.id) === String(roleId)) || {}).name || '';
    const nome = PROJECT_PHOTO_FRONT_ROLE_RE.test(nomePapel) ? (it.front_color_name || it.color_name) : it.color_name;
    const c = acha(roleId, nome);
    if (c) { applyColorToProjectSlot(slot, roleId, c); aplicou++; } else if (/caixa|box|casco/i.test(nomePapel)) faltou = nome;
  });
  if (!aplicou || faltou) warnings.push(tPhoto('warn_color_missing', { label: it.label, color: faltou || it.color_name }));
  try { recomputeProjectSlotPricing(slot); } catch (e) { console.error('[foto-projeto] cor:', e); }
}

// Ripado: peça máxima de 900 mm, o resto vira emenda (ver projectPhotoBuildItems).
const PROJECT_PHOTO_SLAT_MAX_MM = 900;
const PROJECT_PHOTO_SLAT_RE = /ripad|slat|ripa\b/i;
// 01/11 (Matt): NÃO empurrar peça por colisão — posição lida é a posição.
const PROJECT_PHOTO_PUSH_ON_COLLISION = false;
// módulos que são chapa só (painel, tampo, prateleira solta, filler): nunca
// recebem interior do configurador
const PROJECT_PHOTO_PANEL_RE = /painel|panel|tampo|countertop|prateleira|shelf|filler|crown|moldura/i;
// cascos de Componentes ("topo · base · fundo"): Bottom/Stretcher/Topcover/Gola/Niche · …
const PROJECT_PHOTO_CARCASS_RE = /^(bottom|stretcher|topcover|gola|niche)\s*·/i;
function projectPhotoBuildItems(match, room, catalog, warnings, roomKind) {
  const byId = new Map(catalog.map((m) => [m.id, m]));
  const volById = new Map(room.volumes.map((v) => [v.id, v]));
  const items = [];
  (match.items || []).forEach((raw, idx) => {
    const v = volById.get(raw.volume_id);
    const m = byId.get(raw.module_id);
    if (!v) return;
    if (!m) { warnings.push(tPhoto('warn_unknown_module', { label: raw.label || v.label })); return; }
    const wall = room.walls[v.wall_index] || room.walls[0];
    const width_mm = clampNum(raw.width_mm, m.w[0], m.w[2]);
    const height_mm = clampNum(raw.height_mm, m.h[0], m.h[2]);
    const padrao = PROJECT_PHOTO_STANDARD_DEPTH_MM[projectPhotoStandardDepthKind(v, roomKind)];
    const depth_mm = clampNum(padrao || raw.depth_mm, m.d[0], m.d[2]);
    const floor_height_mm = clampNum(raw.floor_height_mm, 0, Math.max(wall.height_mm - height_mm, 0));
    let x_mm = Number(raw.x_mm);
    if (v.layer !== 'floor') {
      const lim = Math.max(wall.length_mm - width_mm, 0);
      if (x_mm > lim + 1) warnings.push(tPhoto('warn_moved_into_wall', { label: raw.label || m.name }));
      x_mm = clampNum(x_mm, 0, lim);
    }
    // RIPADO EM PEDAÇOS DE ATÉ 900 mm, COM EMENDA (13/10, Matt: "quando a
    // IA cria a partir do PDF ou foto, os ripados devem ir no máximo até
    // 900mm e deve fazer emenda"). A largura LIDA (antes do clamp do
    // catálogo) é dividida em N peças iguais ≤ 900 mm, encostadas uma na
    // outra a partir do mesmo x — o comprimento total do ripado na parede
    // continua o que a IA leu.
    const larguraLida = Number(raw.width_mm) || width_mm;
    const ripado = v.kind === 'slat_panel' || PROJECT_PHOTO_SLAT_RE.test(String(m.name || '')) || PROJECT_PHOTO_SLAT_RE.test(String(raw.label || ''));
    const nPecas = ripado && larguraLida > PROJECT_PHOTO_SLAT_MAX_MM + 0.5 ? Math.ceil(larguraLida / PROJECT_PHOTO_SLAT_MAX_MM) : 1;
    if (nPecas === 1 && Number(raw.width_mm) > (m.w[2] || Infinity) + 0.5) warnings.push(tPhoto('warn_clamped', { label: raw.label || m.name, axis: 'L', mm: m.w[2] }));
    if (nPecas > 1) warnings.push(tPhoto('warn_slat_split', { label: raw.label || m.name, n: nPecas, mm: PROJECT_PHOTO_SLAT_MAX_MM }));
    const largPeca = nPecas > 1 ? clampNum(Math.floor(larguraLida / nPecas), m.w[0], Math.min(m.w[2] || Infinity, PROJECT_PHOTO_SLAT_MAX_MM)) : width_mm;
    let xBase = Number(raw.x_mm);
    if (nPecas > 1 && v.layer !== 'floor') xBase = clampNum(xBase, 0, Math.max(wall.length_mm - largPeca * nPecas, 0));
    for (let k = 0; k < nPecas; k++) {
      items.push({
        include: true, order: idx + k / 100,
        volume_id: v.id, kind: v.kind, layer: v.layer, wall_index: v.wall_index,
        wall_offset_mm: v.wall_offset_mm || 0, facing: v.facing,
        module_id: m.id, module_name: m.name,
        label: String(raw.label || v.label || m.name) + (nPecas > 1 ? ' · ' + (k + 1) + '/' + nPecas : ''),
        x_mm: nPecas > 1 ? xBase + k * largPeca : x_mm,
        width_mm: largPeca, height_mm, depth_mm, floor_height_mm,
        color_name: raw.color_name || null,
        color_description: v.color_description || '',
        // interior lido (prateleiras/divisórias/gavetas internas) — montado
        // pelo construtor depois de criar o slot (ver projectPhotoApplyInterior)
        // PAINEL NUNCA TEM INTERIOR (01/11, Matt: "agregou laterais
        // divisórias no painel. isso não existe. o configurador não pode
        // fazer nada em painéis") — tampo/painel/prateleira/ripado = null
        // AGREGADOS DO CONSTRUTOR (01/11 12:10, Matt: "só faltou os agregados
        // do construtor"): casco de Componentes escolhido direto pela IA
        // ("Topcover · Topcover · Back", "Bottom · Bottom · Back"…) recebe o
        // interior lido ou, sem leitura, o padrão por portas/gavetas — igual
        // à composição. Painel/tampo continua sem interior.
        interior: (nPecas > 1 || ripado || PROJECT_PHOTO_PANEL_RE.test(String(m.name || '')) || v.kind === 'countertop') ? null
          : projectPhotoSanitizeInterior(projectPhotoCarcassInterior(v, m, height_mm), height_mm)
      });
    }
  });
  // Composições por caixa crua (closet…): não passaram pelo casamento —
  // só a cor (match.direct_colors: caixa + frentes).
  const corDireta = new Map((match.direct_colors || []).map((d) => [d.volume_id, d]));
  projectPhotoDirectVolumes(room, catalog).forEach((v) => {
    const comp = projectPhotoCompositionOf(v);
    const m = projectPhotoCarcassModule(comp, catalog);
    const wall = room.walls[v.wall_index] || room.walls[0];
    const width_mm = clampNum(v.width_mm, m.w[0], m.w[2]);
    const height_mm = clampNum(v.height_mm, m.h[0], m.h[2]);
    const temInterior = projectPhotoInteriorCoerente(v);
    if (!temInterior) warnings.push(tPhoto('warn_interior_default', { label: v.label }));
    const base = JSON.parse(JSON.stringify(temInterior ? v.interior : projectPhotoDefaultInterior(v)));
    if (temInterior) projectPhotoPortasQueFaltam(v, base);
    const interior = projectPhotoSanitizeInterior(base, height_mm);
    // MÓVEL ALTO = UMA CAIXA POR COLUNA (01/10, Matt: "por uma questão de
    // montagem sempre separar módulos na largura. Esse módulo grande na
    // largura serve pra módulos baixos de living, escritório, mas ele fica
    // pesado e não tem como montar dentro do ambiente apertado"). Closet/
    // armário a partir de PROJECT_PHOTO_SPLIT_TALL_MM: cada coluna lida vira
    // a sua própria caixa crua, lado a lado, com o interior daquela coluna.
    // Baixo (living, escritório) continua uma caixa só com divisórias.
    const cols = (interior.columns || []).filter((c) => c && Array.isArray(c.zones));
    // (e também o baixo que não cabe numa caixa só: mais largo que o máximo)
    const larguraLida = Number(v.width_mm) || width_mm;
    const separa = cols.length > 1 && (height_mm >= PROJECT_PHOTO_SPLIT_TALL_MM || larguraLida > (m.w[2] || Infinity));
    const partes = separa ? cols : [null];
    const somaCols = separa ? (cols.reduce((acc, c) => acc + (Number(c.width_mm) || 0), 0) || larguraLida) : 1;
    const x0 = clampNum(v.x_mm, 0, Math.max(wall.length_mm - (separa ? larguraLida : width_mm), 0));
    let xCursor = x0;
    partes.forEach((col, ci) => {
    const larg = separa ? clampNum(Math.round((Number(col.width_mm) || larguraLida / cols.length) * larguraLida / somaCols), m.w[0], m.w[2]) : width_mm;
    const x_mm = separa ? clampNum(xCursor, 0, Math.max(wall.length_mm - larg, 0)) : x0;
    xCursor += larg;
    items.push({
      include: true, order: 1000 + items.length,
      volume_id: v.id, kind: v.kind, layer: v.layer, wall_index: v.wall_index,
      wall_offset_mm: v.wall_offset_mm || 0, facing: v.facing,
      module_id: m.id, module_name: m.name,
      label: (v.label || m.name) + (separa ? ' · ' + (ci + 1) + '/' + cols.length : ''),
      x_mm,
      width_mm: larg, height_mm,
      depth_mm: clampNum(v.depth_mm, m.d[0], m.d[2]),
      floor_height_mm: clampNum(v.floor_height_mm, 0, Math.max(wall.height_mm - height_mm, 0)),
      color_name: (corDireta.get(v.id) || {}).color_name || null,
      front_color_name: (corDireta.get(v.id) || {}).front_color_name || null,
      color_description: v.color_description || '',
      composition: comp, _volume: v,
      interior: separa ? Object.assign({}, interior, { columns: [Object.assign({}, col, { width_mm: larg })] }) : interior
    });
    });
    // TAMPO (01/11, Matt, print da desk: "faltou um tampo em cima. não pode
    // deixar o móvel aberto em cima se não for uma cozinha que vai countertop
    // de pedra. como aqui é uma desk, precisa um tampo (painel horizontal)
    // cobrindo os móveis"). Composição com travessa em cima (suspenso) fora
    // de cozinha/banheiro ganha um "Painel 3/4 · Horizontal" por cima, no
    // comprimento total do volume (até 2700; acima disso em pedaços), na
    // profundidade da caixa. Se a IA já mandou um painel horizontal pra este
    // volume (aula do banco), não duplica.
    const cozinha = roomKind === 'kitchen' || roomKind === 'bathroom';
    const painelH = catalog.find((mm) => mm.name === 'Painel 3/4 · Horizontal');
    const jaTemTampo = (match.items || []).some((it) => it.volume_id === v.id && /painel.*horizontal|panel.*horizontal/i.test(String((byId.get(it.module_id) || {}).name || '')));
    // base no chão: se o desenho já traz a bancada por cima, não põe outra
    const temBancada = comp === 'base' && room.volumes.some((o) => o !== v && o.kind === 'countertop' && o.wall_index === v.wall_index
      && Number(o.x_mm) < Number(v.x_mm) + larguraLida - 20 && Number(o.x_mm) + Number(o.width_mm) > Number(v.x_mm) + 20);
    if ((comp === 'suspenso' || comp === 'base') && !cozinha && painelH && !jaTemTampo && !temBancada) {
      const nT = Math.max(1, Math.ceil(larguraLida / (painelH.w[2] || 2700)));
      const largT = clampNum(larguraLida / nT, painelH.w[0], painelH.w[2]);
      const espT = clampNum(19, painelH.h[0], painelH.h[2]);
      const profT = clampNum(v.depth_mm, painelH.d[0], painelH.d[2]);
      const topo = clampNum(v.floor_height_mm, 0, Math.max(wall.height_mm - height_mm, 0)) + height_mm;
      for (let k = 0; k < nT; k++) {
        items.push({
          include: true, order: 1000 + items.length,
          volume_id: v.id, kind: 'countertop', layer: v.layer, wall_index: v.wall_index,
          wall_offset_mm: v.wall_offset_mm || 0, facing: v.facing,
          module_id: painelH.id, module_name: painelH.name,
          label: tPhoto('top_label', { label: v.label || m.name }) + (nT > 1 ? ' · ' + (k + 1) + '/' + nT : ''),
          x_mm: clampNum(x0 + k * largT, 0, Math.max(wall.length_mm - largT, 0)),
          width_mm: largT, height_mm: espT, depth_mm: profT,
          floor_height_mm: clampNum(topo, 0, Math.max(wall.height_mm - espT, 0)),
          color_name: (corDireta.get(v.id) || {}).color_name || null,
          color_description: v.color_description || '',
          interior: null
        });
      }
      warnings.push(tPhoto('warn_top_added', { label: v.label || m.name }));
    }
  });
  // Cor das caixas cruas: a mais usada entre os módulos casados (o closet
  // costuma ser o mesmo acabamento do resto); sem nenhum, fica a padrão.
  const freq = {};
  items.forEach((it) => { if (it.color_name) freq[it.color_name] = (freq[it.color_name] || 0) + 1; });
  const corMaisUsada = Object.keys(freq).sort((p, q) => freq[q] - freq[p])[0] || null;
  items.forEach((it) => {
    if (it.composition && !it.color_name) it.color_name = it.front_color_name || corMaisUsada;
    if (it.composition && !it.front_color_name) it.front_color_name = it.color_name;
  });
  // PEÇAS IGUAIS = MESMA COR (01/11, Matt, print dos criados-mudos: "esses
  // módulos são iguais na imagem e foi colocado um de cada cor"). Grupo =
  // mesmo tipo + mesmas medidas (±20 mm), ou mesma descrição de cor lida.
  // Todo mundo do grupo recebe a cor mais frequente entre os que têm cor.
  {
    const chave = (it) => [it.kind, Math.round(it.width_mm / 20), Math.round(it.height_mm / 20), Math.round(it.depth_mm / 20)].join('|');
    const grupos = new Map();
    items.forEach((it) => {
      if (it.include === false) return;
      const k1 = 'd:' + chave(it);
      const k2 = it.color_description ? 'c:' + aiLessonNorm(it.color_description) : null;
      [k1, k2].filter(Boolean).forEach((k) => { if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(it); });
    });
    const unificados = new Set();
    grupos.forEach((lista) => {
      if (lista.length < 2) return;
      const cores = {};
      lista.forEach((it) => { if (it.color_name) cores[it.color_name] = (cores[it.color_name] || 0) + 1; });
      const cor = Object.keys(cores).sort((a, b) => cores[b] - cores[a])[0];
      if (!cor) return;
      lista.forEach((it) => {
        if (it.color_name !== cor) { it.color_name = cor; if (it.composition) it.front_color_name = it.front_color_name && cores[it.front_color_name] ? it.front_color_name : cor; unificados.add(it.label || it.module_name); }
      });
    });
    if (unificados.size) warnings.push(tPhoto('warn_same_color', { labels: Array.from(unificados).slice(0, 4).join(' · ') }));
  }
  // SEM SOBREPOSIÇÃO DENTRO DO MESMO VOLUME (01/11, print do banco: 5 caixas
  // com duas no mesmo x e tampo em 2 pedaços sobrepostos). Peças do mesmo
  // volume e mesma altura do chão: ordena por x, tira duplicada exata e
  // reencosta cada uma no fim da anterior, começando no x do volume.
  {
    const porVol = new Map();
    items.forEach((it) => {
      if (it.include === false || it.layer === 'floor') return;
      const k = it.volume_id + '|' + it.wall_index + '|' + Math.round((it.floor_height_mm || 0) / 10) + '|' + Math.round((it.height_mm || 0) / 10);
      if (!porVol.has(k)) porVol.set(k, []);
      porVol.get(k).push(it);
    });
    let arrumados = 0;
    porVol.forEach((lista) => {
      if (lista.length < 2) return;
      lista.sort((a, b) => a.x_mm - b.x_mm || a.order - b.order);
      const v = room.volumes.find((x) => x.id === lista[0].volume_id);
      let cursor = v ? Number(v.x_mm) || lista[0].x_mm : lista[0].x_mm;
      let prev = null;
      lista.forEach((it) => {
        if (prev && Math.abs(prev.x_mm - it.x_mm) < 1 && Math.abs(prev.width_mm - it.width_mm) < 1 && prev.module_id === it.module_id) { it.include = false; arrumados++; return; }
        // reencostar DESLIGADO (10:04, Matt: posição lida é a posição)
        if (PROJECT_PHOTO_PUSH_ON_COLLISION && Math.abs(it.x_mm - cursor) > 1) { it.x_mm = Math.round(cursor); arrumados++; }
        cursor = it.x_mm + it.width_mm;
        prev = it;
      });
    });
    if (arrumados) warnings.push(tPhoto('warn_overlap_fixed', { n: arrumados }));
  }
  // CORPOS NÃO SE EMPILHAM NEM SE ATRAVESSAM — DESLIGADO (01/11 10:04, Matt:
  // "as peças estão no tamanho certo mas estão deslocadas porque tinha alguma
  // coisa batendo e jogou elas pros lados. pode desativar o colidir, pode
  // colocar as peças exatamente onde elas devem ficar mesmo colidindo").
  // Fica só o AVISO; a conferência visual (portal-34) é quem corrige posição.
  if (PROJECT_PHOTO_PUSH_ON_COLLISION) {
    const corpo = (it) => it.include !== false && it.layer !== 'floor' && !PROJECT_PHOTO_PANEL_RE.test(String(it.module_name || '')) && it.kind !== 'countertop';
    const porParede = new Map();
    items.filter(corpo).forEach((it) => { if (!porParede.has(it.wall_index)) porParede.set(it.wall_index, []); porParede.get(it.wall_index).push(it); });
    let movidos = 0;
    porParede.forEach((lista, wi) => {
      const L = Number((room.walls[wi] || {}).length_mm) || 0;
      lista.sort((a, b) => a.x_mm - b.x_mm || a.floor_height_mm - b.floor_height_mm);
      for (let i = 1; i < lista.length; i++) {
        const it = lista[i];
        for (let j = 0; j < i; j++) {
          const o = lista[j];
          if (o.include === false || o.volume_id === it.volume_id) continue;
          const dx = Math.min(o.x_mm + o.width_mm, it.x_mm + it.width_mm) - Math.max(o.x_mm, it.x_mm);
          const dy = Math.min(o.floor_height_mm + o.height_mm, it.floor_height_mm + it.height_mm) - Math.max(o.floor_height_mm, it.floor_height_mm);
          if (dx <= 30 || dy <= 30) continue;
          const direita = o.x_mm + o.width_mm, esquerda = o.x_mm - it.width_mm;
          if (!L || direita + it.width_mm <= L) it.x_mm = Math.round(direita);
          else if (esquerda >= 0) it.x_mm = Math.round(esquerda);
          else continue;
          movidos++;
        }
      }
    });
    if (movidos) warnings.push(tPhoto('warn_unstacked', { n: movidos }));
  }
  // PAINEL ENCOSTA NO VIZINHO (01/11, Matt: "o painel de cabeceira não está
  // encostando no módulo da esquerda, ele para antes"): painel de parede com
  // vão de até 120 mm até um corpo vizinho na mesma faixa de altura estica
  // até encostar (dos dois lados).
  {
    const ehPainel = (it) => it.include !== false && it.layer !== 'floor' && PROJECT_PHOTO_PANEL_RE.test(String(it.module_name || '')) && it.kind !== 'countertop' && it.height_mm > 60;
    const corpo = (it) => it.include !== false && it.layer !== 'floor' && !ehPainel(it) && it.kind !== 'countertop';
    let esticados = 0;
    items.filter(ehPainel).forEach((p) => {
      const vizinhos = items.filter((o) => corpo(o) && o.wall_index === p.wall_index
        && Math.min(o.floor_height_mm + o.height_mm, p.floor_height_mm + p.height_mm) - Math.max(o.floor_height_mm, p.floor_height_mm) > 100);
      const esq = vizinhos.map((o) => p.x_mm - (o.x_mm + o.width_mm)).filter((g) => g > 0.5 && g <= 120).sort((a, b) => a - b)[0];
      const dir = vizinhos.map((o) => o.x_mm - (p.x_mm + p.width_mm)).filter((g) => g > 0.5 && g <= 120).sort((a, b) => a - b)[0];
      if (esq != null) { p.x_mm = Math.round(p.x_mm - esq); p.width_mm = Math.round(p.width_mm + esq); esticados++; }
      if (dir != null) { p.width_mm = Math.round(p.width_mm + dir); esticados++; }
    });
    if (esticados) warnings.push(tPhoto('warn_panel_stretched', { n: esticados }));
  }
  projectPhotoAutoCornerBase(items, room.walls, catalog, warnings, roomKind);
  projectPhotoNormalizeCorners(items, room.walls, warnings);
  projectPhotoFixCorners(items, room.walls, warnings);
  projectPhotoCheckOpenings(items, room.openings, warnings, room.walls);
  // CABECEIRA NO CHÃO (01/11, Matt: "cabeceira vai sempre colada no chão, e o
  // espaço que aparece o painel é a parede"): painel de cabeceira (kind
  // headboard ou rótulo cabeceira/headboard) desce pra altura do chão 0,
  // mantendo o topo onde estava (a altura cresce).
  {
    let n = 0;
    items.forEach((it) => {
      if (it.include === false || it.layer === 'floor') return;
      const ehCab = it.kind === 'headboard' || /cabeceir|headboard|cabecera/i.test(String(it.label || ''));
      if (!ehCab || !(it.floor_height_mm > 0)) return;
      // mantém a ALTURA lida (10:45: esticar até o teto virou bagunça) — só desce
      it.floor_height_mm = 0;
      n++;
    });
    if (n) warnings.push(tPhoto('warn_headboard_floor', { n }));
  }
  projectPhotoAlignTops(items, warnings);
  // PAINEL VERTICAL ATÉ A PAREDE (01/11, Matt: "é só colocar um painel
  // vertical e ir até a parede, o tamanho está errado"): painel de parede
  // em pé a até 150 mm do canto estica até o canto.
  items.forEach((it) => {
    if (it.include === false || it.layer === 'floor') return;
    if (!/panel|painel/i.test(String(it.module_name || '')) || !(it.height_mm > it.width_mm)) return;
    const wall = room.walls[it.wall_index]; if (!wall) return;
    const L = Number(wall.length_mm) || 0;
    if (it.x_mm > 0 && it.x_mm <= 150) { it.width_mm += it.x_mm; it.x_mm = 0; }
    const fim = L - (it.x_mm + it.width_mm);
    if (fim > 0 && fim <= 150) it.width_mm += fim;
  });
  items.forEach((it, i) => { it.n = i + 1; });
  return items;
}

// ALINHAMENTO DE TOPO (01/11, Matt, print da torre + aéreos: "deveria ter
// trazido os móveis soltos da parede no mesmo alinhamento do móvel do chão.
// já que ele não pode subir mais, o alinhamento precisa acontecer sem subir o
// módulo do chão"). Peça pendurada (floor_height > 0) na MESMA parede, perto
// (até 600 mm) de uma peça de chão, com o topo a até 60 mm do topo dela →
// desce (ou sobe) pra ficar com o topo igual. A peça de chão nunca mexe.
// Painel/tampo/pedra não contam como referência nem são alinhados.
const PROJECT_PHOTO_TOP_ALIGN_TOL_MM = 60;
const PROJECT_PHOTO_TOP_ALIGN_GAP_MM = 600;
function projectPhotoAlignTops(items, warnings) {
  const RE_FORA = /painel|panel|tampo|countertop|prateleira|shelf|filler|crown|moldura|rodap/i;
  const corpo = (it) => it.include !== false && it.layer !== 'floor' && !RE_FORA.test(String(it.module_name || '')) && it.kind !== 'countertop';
  const chao = items.filter((it) => corpo(it) && (Number(it.floor_height_mm) || 0) === 0);
  if (!chao.length) return;
  const movidos = [];
  items.forEach((it) => {
    if (!corpo(it) || (Number(it.floor_height_mm) || 0) <= 0) return;
    const topo = it.floor_height_mm + it.height_mm;
    const ref = chao
      .filter((c) => c.wall_index === it.wall_index)
      .filter((c) => Math.max(c.x_mm, it.x_mm) - Math.min(c.x_mm + c.width_mm, it.x_mm + it.width_mm) <= PROJECT_PHOTO_TOP_ALIGN_GAP_MM)
      .map((c) => ({ c, d: (c.floor_height_mm + c.height_mm) - topo }))
      .filter((r) => Math.abs(r.d) <= PROJECT_PHOTO_TOP_ALIGN_TOL_MM && Math.abs(r.d) > 0.5)
      .sort((a, b) => Math.abs(a.d) - Math.abs(b.d))[0];
    if (!ref) return;
    const novo = Math.max(0, it.floor_height_mm + ref.d);
    if (novo === it.floor_height_mm) return;
    it.floor_height_mm = novo;
    movidos.push(it.label || it.module_name);
  });
  if (movidos.length) warnings.push(tPhoto('warn_top_aligned', { n: movidos.length, labels: movidos.slice(0, 4).join(' · ') }));
}

// ============================================================
// MODAL
// ============================================================
function openProjectPhotoModal() {
  const modal = document.getElementById('po-proj-photo-modal');
  if (!modal) return;
  projectPhotoState = null;
  projectPhotoImage = null;
  const input = document.getElementById('po-proj-photo-input');
  if (input) input.value = '';
  const preview = document.getElementById('po-proj-photo-preview');
  if (preview) { preview.src = ''; preview.style.display = 'none'; }
  const review = document.getElementById('po-proj-photo-review');
  if (review) { review.innerHTML = ''; review.style.display = 'none'; }
  const createBtn = document.getElementById('po-proj-photo-create-btn');
  if (createBtn) createBtn.style.display = 'none';
  const runBtn = document.getElementById('po-proj-photo-run-btn');
  if (runBtn) { runBtn.style.display = ''; runBtn.disabled = true; }
  const notes = document.getElementById('po-proj-photo-notes');
  if (notes) notes.value = '';

  const unit = projectPhotoUnit();
  // Pé-direito é a escala vertical (obrigatório). Comprimento da parede
  // principal é OPCIONAL — em foto de canto não existe "a" parede, e o
  // número errado aqui atrapalha mais do que ajuda. Vazio = IA estima.
  const wallInput = document.getElementById('po-proj-photo-wall-input');
  const ceilInput = document.getElementById('po-proj-photo-ceiling-input');
  if (wallInput) wallInput.value = '';
  if (ceilInput) ceilInput.value = projectPhotoFormatMm(roomSettings.ceiling_mm, unit);
  modal.querySelectorAll('.po-proj-photo-unit').forEach((el) => { el.textContent = unit; });

  let q = 'flash';
  try { q = localStorage.getItem(PROJECT_PHOTO_QUALITY_KEY) === 'pro' ? 'pro' : 'flash'; } catch (e) { /* ok */ }
  modal.querySelectorAll('input[name="po-proj-photo-quality"]').forEach((r) => { r.checked = r.value === q; });

  setProjectPhotoError('');
  setProjectPhotoStatus('');
  modal.classList.add('open');
}

function closeProjectPhotoModal() {
  const modal = document.getElementById('po-proj-photo-modal');
  if (modal) modal.classList.remove('open');
}
function setProjectPhotoError(msg) {
  const el = document.getElementById('po-proj-photo-error');
  if (!el) return;
  el.textContent = msg || '';
  el.style.display = msg ? 'block' : 'none';
}
function setProjectPhotoStatus(msg) {
  if (typeof aiBusy !== 'undefined') aiBusy.status(msg);
  const el = document.getElementById('po-proj-photo-status');
  if (!el) return;
  el.textContent = msg || '';
  el.style.display = msg ? 'block' : 'none';
}
// VERSÃO ÚNICA (01/11): sempre Flash — ver projectPdfQuality (portal-12).
function projectPhotoQuality() { return 'flash'; }

async function runProjectPhotoAttach(file) {
  setProjectPhotoError('');
  if (!/^image\//.test(file.type)) { setProjectPhotoError(tPhoto('err_not_image')); return; }
  setProjectPhotoStatus(tPhoto('status_reading'));
  try {
    projectPhotoImage = await readProjectPhotoFile(file);
    const preview = document.getElementById('po-proj-photo-preview');
    if (preview) { preview.src = projectPhotoImage.dataUrl; preview.style.display = ''; }
    const runBtn = document.getElementById('po-proj-photo-run-btn');
    if (runBtn) { runBtn.disabled = false; runBtn.style.display = ''; }
    const createBtn = document.getElementById('po-proj-photo-create-btn');
    if (createBtn) createBtn.style.display = 'none';
    const review = document.getElementById('po-proj-photo-review');
    if (review) { review.innerHTML = ''; review.style.display = 'none'; }
    projectPhotoState = null;
    setProjectPhotoStatus('');
  } catch (err) {
    console.error('[foto-projeto] falha lendo imagem:', err);
    setProjectPhotoStatus('');
    setProjectPhotoError(err.message || tPhoto('err_image_read'));
  }
}

async function invokeProjectPhotoStage(body) {
  const { data, error } = await supabaseClient.functions.invoke('generate-project-from-photo', { body });
  if (error && !(data && !data.error)) {
    console.error('generate-project-from-photo falhou:', body.stage, error, data);
    const status = (error && error.context && error.context.status) || 0;
    const err = new Error(await describeEdgeFunctionError(error, data, 'generate-project-from-photo'));
    err.status = status;
    // 504 = a função desistiu no prazo (code 'timeout') ou o gateway cortou;
    // 546 = WORKER_LIMIT (memória/CPU) — os dois melhoram com menos imagem.
    err.isTimeout = status === 504 || status === 546 || /timeout|demorou|504|546/i.test(err.message);
    throw err;
  }
  if (!data || data.error) throw new Error((data && data.error) || tPhoto('err_empty_result'));
  return data;
}

// ---------- Ler a foto: etapa 1 (ambiente+volumes) → etapa 2 (catálogo) ----------
// Pipeline de IA reaproveitável (01/10): o modal da foto E o "Projeto a
// partir de PDF" (portal-12) passam por aqui. images = [{base64, mime,
// label}] — 1 foto, ou várias pranchas do mesmo ambiente (source='drawing').
// catalogP: Promise de [catalog, colors] (o PDF carrega uma vez só pra todos
// os ambientes). status(msg) é opcional.
async function projectPhotoRunPipeline(opts, status) {
  const say = typeof status === 'function' ? status : () => {};
  const lang = (typeof I18n !== 'undefined' && typeof I18n.getLanguage === 'function') ? (I18n.getLanguage() || 'pt') : 'pt';
  const images = opts.images || [];
  const catalogP = opts.catalogP || Promise.all([buildProjectPhotoCatalog(), buildProjectPhotoColorList()]);
  catalogP.catch(() => {});
  const lessons = await loadAiLessons();
  const lessonsPayload = lessons.map((l) => ({ title: l.title, stage: l.stage, room_kinds: l.room_kinds, volume_kinds: l.volume_kinds, trigger: l.trigger, how: l.how, target: l.target, example: l.example }));

  // ESCADA DE PLANO B (01/10, Indiana: "Cozinha · erro 504" com Pro + 6
  // pranchas): se a leitura estoura o tempo da função, tenta de novo no
  // modo rápido e depois com menos páginas — melhor um projeto um pouco
  // menos fiel do que nenhum. Quem caiu pro plano B ganha um aviso.
  // VERSÃO ÚNICA (01/11): quality é sempre 'flash'; o plano B é só
  // "menos imagens" (tira os recortes/pranchas do fim da lista).
  const tentativas = [{ quality: opts.quality, n: images.length }];
  if (images.length > 6) tentativas.push({ quality: 'flash', n: 6 });
  if (images.length > 3) tentativas.push({ quality: 'flash', n: 3 });
  let room = null, planoB = null;
  for (let k = 0; k < tentativas.length && !room; k++) {
    const tt = tentativas[k];
    if (typeof aiBusy !== 'undefined') aiBusy.step('read');
    say(k === 0 ? tPhoto(tt.quality === 'pro' ? 'status_step1_pro' : 'status_step1') : tPhoto('status_retry_fast', { n: tt.n }));
    try {
      room = await invokeProjectPhotoStage({
        stage: 'read', quality: tt.quality, images: images.slice(0, tt.n),
        source: opts.source || 'photo', room_name: opts.roomName || '',
        ceiling_mm: opts.ceilingMm, ref_wall_mm: opts.refWallMm > 0 ? opts.refWallMm : null,
        baseboard_mm: roomSettings.baseboard_mm || 0, notes: opts.notes || '', lang,
        // fase 1 fidelidade (01/11): textos do PDF com posição (só desenho);
        // nas tentativas de plano B vão só os das páginas que ficaram
        page_texts: (opts.pageTexts || []).slice(0, tt.n),
        lessons: lessonsPayload
      });
      if (k > 0) planoB = tt;
    } catch (err) {
      if (!err.isTimeout || k === tentativas.length - 1) throw err;
    }
  }
  // PAREDES EXATAS do desenho vetorial do PDF (29/11, js/pdf-paredes-vetor.js):
  // troca paredes/aberturas/pé-direito lidos pela IA pelos medidos e leva cada
  // volume pra parede certa (a IA tinha montado a Pantry espelhada).
  let paredesVetor = null;
  if (opts.fixedRoom && typeof LegnoPdfParedes !== 'undefined') {
    if (!Array.isArray(room.volumes)) room.volumes = [];
    paredesVetor = LegnoPdfParedes.aplicaNaLeitura(room, opts.fixedRoom);
  }
  if (!Array.isArray(room.walls) || !room.walls.length) throw new Error(tPhoto('err_empty_result'));

  const [catalog, colors] = await catalogP;
  if (!catalog.length) throw new Error(tPhoto('err_no_catalog'));

  if (typeof aiBusy !== 'undefined') aiBusy.step('match');
  const warnings = [];
  if (paredesVetor) warnings.push(tPhoto('warn_vector_walls', { n: room.walls.length }));
  say(tPhoto('status_step2'));
  // casamento: a 1ª imagem basta pra estilo/cor (economiza payload)
  projectPhotoFixToeRead(room.volumes);
  const diretos = projectPhotoDirectVolumes(room, catalog);
  // FORA DE COZINHA = SÓ COMPONENTES (01/11, Matt: "a IA não deve usar
  // nenhum módulo da Classic Kitchens quando não for cozinha. Ela deve usar
  // só módulos dos componentes, módulos com fundo"). O catálogo que vai pro
  // casamento perde as famílias de cozinha (e o canto 90°); o que a IA
  // mesmo assim casar com módulo de cozinha vira composição (abaixo).
  // 30/12: lavanderia, bar, despensa… usam os módulos de cozinha também
  const ehCozinha = (opts.roomKind || null) === 'kitchen';
  const comCozinha = projectPhotoComoCozinha(opts.roomKind || null, opts.roomName);
  const tipoCasamento = comCozinha ? 'kitchen' : (opts.roomKind || null);
  // 2ª versão (Matt, 10:00: "a IA puxou módulo padrão de novo, ela não puxou
  // do componentes. isso é um erro!"): fora de cozinha vale LISTA PERMITIDA
  // — só família Componentes (caixas cruas) e Painéis/Panels. Qualquer outro
  // (Closets, Living Rooms, Kitchens…) é "módulo padrão" e não entra.
  // 3ª versão, VALE ESTA (30/12, Matt: "tudo que for importação, meio que não
  // importa [o ambiente]. se tiver aquela configuração, ele tem que usar"): o
  // catálogo inteiro vai pro casamento em qualquer ambiente. Caixa de
  // Componentes + Construtor só quando não há módulo pronto com a configuração.
  const catalogoMatch = catalog.filter((m) => !['closet', 'aereo'].some((k) => PROJECT_PHOTO_COMPOSITIONS[k].carcass === m.name))
    // COMPONENTES SEMPRE COM FUNDO (01/11, Matt: "pede pra IA buscar
    // prioritariamente os módulos com fundo nos componentes. sempre com
    // fundo. with back"): caixa de Componentes sem "Back" no nome não vai
    // pro casamento (nem em cozinha). Painéis seguem normais.
    .filter((m) => !/componente/i.test(String(m.family || '')) || projectPhotoNomeComFundo(m.name));
  const match = await invokeProjectPhotoStage({
    stage: 'match', images: images.slice(0, 2), lang, colors,
    // closet & cia. (caixa crua + configurador) não passam pelo casamento;
    // o catálogo vai sem as caixas cruas pra IA não usá-las no resto.
    volumes: room.volumes.filter((v) => !diretos.includes(v)),
    // ...mas a COR delas sim (01/10, Matt: "os closets entraram brancos"):
    // a IA escolhe cor da caixa e das frentes de cada uma.
    direct_volumes: diretos.map((v) => ({
      id: v.id, kind: v.kind, label: v.label, width_mm: v.width_mm, height_mm: v.height_mm,
      doors: v.doors, drawers: v.drawers, color_description: v.color_description || ''
    })),
    catalog: catalogoMatch,
    room_kind: opts.roomKind || null,
    lessons: lessonsPayload
  });
  // no banheiro a base é vanity (família Vanities, 21") — fica com a IA
  if (opts.roomKind !== 'bathroom') projectPhotoBasePelaFrente(match, room, catalog, warnings);
  if (!ehCozinha) {
    // CORPO SEM MÓDULO NUNCA SOME (01/11, Matt: "descobre por que ele não
    // colocou os módulos"): volume de corpo que a IA deixou em unmatched
    // vira caixa de Componentes pela posição, com o interior lido
    // (portas/gavetas/prateleiras) montado no Construtor.
    const comItem = new Set((match.items || []).map((it) => it.volume_id));
    room.volumes.forEach((v) => {
      if (comItem.has(v.id) || v.layer === 'floor' || v._forceComp) return;
      if (!PROJECT_PHOTO_BODY_KINDS.includes(v.kind)) return;
      if (diretos.includes(v)) return; // já vai pela composição
      const comp = projectPhotoBodyComp(v);
      if (!projectPhotoCarcassModule(comp, catalog)) return;
      v._forceComp = comp;
      match.unmatched = (match.unmatched || []).filter((u) => u.volume_id !== v.id);
      warnings.push(tPhoto('warn_body_fallback', { label: v.label || v.kind, name: projectPhotoCarcassModule(comp, catalog).name }));
    });
  }
  // PAINÉIS QUE FALTAM (01/11, Matt: "faltou painel de cabeceira,
  // complementar onde falta"): volume de painel/prateleira que a IA deixou
  // sem módulo ganha o módulo de painel certo pelo tipo, dividido em pedaços
  // de até o máximo do módulo. Ripado só se o kind é slat_panel ou o rótulo
  // diz ripado (Matt: "aqui não é um painel ripado... é só colocar um painel
  // vertical").
  {
    const acha = (re) => catalog.find((m) => re.test(String(m.name || '')));
    const PH_PAREDE = acha(/^panel horizontal wall$/i) || acha(/painel.*horizontal no plano/i);
    const PV_PAREDE = acha(/^panel vertical wall$/i) || acha(/painel.*vertical no plano/i);
    const P_RIPADO = acha(/slats?.*vertical|ripad/i);
    const P_TAMPO = acha(/^painel 3\/4 · horizontal$/i) || acha(/painel.*horizontal$/i);
    const comItem = new Set((match.items || []).map((it) => it.volume_id));
    room.volumes.forEach((v) => {
      if (comItem.has(v.id) || v.layer === 'floor') return;
      const ripado = v.kind === 'slat_panel' || /ripad|slat/i.test(String(v.label || '') + ' ' + String(v.front_style || ''));
      let m = null;
      if (v.kind === 'floating_shelf' || v.kind === 'open_shelf') m = P_TAMPO;
      else if (ripado) m = P_RIPADO;
      else if (['headboard', 'wall_panel', 'end_panel'].includes(v.kind)) m = (Number(v.height_mm) > Number(v.width_mm)) ? PV_PAREDE : PH_PAREDE;
      if (!m) return;
      const maxW = m.w[2] || 2700;
      const n = Math.max(1, Math.ceil((Number(v.width_mm) || 0) / maxW));
      const w = Math.round((Number(v.width_mm) || 0) / n);
      for (let k = 0; k < n; k++) {
        match.items.push({ volume_id: v.id, module_id: m.id, label: (v.label || m.name) + (n > 1 ? ' · ' + (k + 1) + '/' + n : ''),
          x_mm: (Number(v.x_mm) || 0) + k * w, width_mm: w, height_mm: v.height_mm, depth_mm: v.depth_mm, floor_height_mm: v.floor_height_mm, color_name: null });
      }
      match.unmatched = (match.unmatched || []).filter((u) => u.volume_id !== v.id);
      warnings.push(tPhoto('warn_panel_filled', { label: v.label || v.kind, name: m.name }));
    });
    // TAMPO FORA DE COZINHA = "Painel 3/4 · Horizontal" (01/11, Matt: "o
    // painel que sobe nele não é um painel horizontal, tem umas coisas
    // estranhas nele. é só trocar por um painel horizontal mesmo lá da aba
    // painéis"): volume countertop (ou rotulado tampo/top) fora de cozinha
    // vai SEMPRE no painel de tampo, 19 mm, na profundidade lida.
    if (P_TAMPO && !comCozinha) {
      room.volumes.forEach((v) => {
        const ehTampo = v.kind === 'countertop' || /\btampo\b|\btop\b|counter/i.test(String(v.label || ''));
        if (!ehTampo) return;
        const meus = (match.items || []).filter((it) => it.volume_id === v.id);
        if (!meus.length || meus.every((it) => it.module_id === P_TAMPO.id)) return;
        match.items = match.items.filter((it) => it.volume_id !== v.id);
        const maxW = P_TAMPO.w[2] || 2700;
        const n = Math.max(1, Math.ceil((Number(v.width_mm) || 0) / maxW));
        const w = Math.round((Number(v.width_mm) || 0) / n);
        for (let k = 0; k < n; k++) {
          match.items.push({ volume_id: v.id, module_id: P_TAMPO.id, label: (v.label || 'Tampo') + (n > 1 ? ' · ' + (k + 1) + '/' + n : ''),
            x_mm: (Number(v.x_mm) || 0) + k * w, width_mm: w, height_mm: 19, depth_mm: v.depth_mm, floor_height_mm: v.floor_height_mm, color_name: meus[0].color_name || null });
        }
        warnings.push(tPhoto('warn_top_fixed', { label: v.label || 'Tampo' }));
      });
    }
    // ripado escolhido pra volume que NÃO é ripado → painel vertical liso
    if (P_RIPADO && PV_PAREDE) {
      (match.items || []).forEach((it) => {
        if (it.module_id !== P_RIPADO.id) return;
        const v = room.volumes.find((x) => x.id === it.volume_id);
        if (!v || v.kind === 'slat_panel' || /ripad|slat/i.test(String(v.label || '') + ' ' + String(v.front_style || '') + ' ' + String(v.notes || ''))) return;
        it.module_id = PV_PAREDE.id;
        warnings.push(tPhoto('warn_slat_to_plain', { label: v.label || v.kind }));
      });
    }
  }
  // ALVO DA AULA GARANTIDO (01/11): volume coberto por aula de módulo que a
  // IA deixou em unmatched ou casou com outro módulo → vai pro módulo da
  // aula, com as medidas lidas. Aula 'skip' → tira do resultado.
  const byName = new Map(catalog.map((m) => [aiLessonNorm(m.name), m]));
  const ensinados = [];
  room.volumes.forEach((v) => {
    const aula = projectPhotoLessonFor(v, lessons);
    if (!aula || !aula.target) return;
    if (aula.target.mode === 'skip') {
      match.items = (match.items || []).filter((it) => it.volume_id !== v.id);
      match.unmatched = (match.unmatched || []).filter((u) => u.volume_id !== v.id);
      return;
    }
    if (aula.target.mode !== 'module' || !aula.target.module_name) return;
    const m = byName.get(aiLessonNorm(aula.target.module_name));
    if (!m) { warnings.push(tPhoto('warn_lesson_module_missing', { title: aula.title, name: aula.target.module_name })); return; }
    const meus = (match.items || []).filter((it) => it.volume_id === v.id);
    if (meus.length && meus.every((it) => it.module_id === m.id)) return; // já veio certo
    const cor = meus.length ? meus[0].color_name : null;
    match.items = (match.items || []).filter((it) => it.volume_id !== v.id);
    match.unmatched = (match.unmatched || []).filter((u) => u.volume_id !== v.id);
    match.items.push({ volume_id: v.id, module_id: m.id, label: v.label, x_mm: v.x_mm, width_mm: v.width_mm, height_mm: v.height_mm, depth_mm: v.depth_mm, floor_height_mm: v.floor_height_mm, color_name: cor });
    ensinados.push(aula.title);
  });
  if (ensinados.length) warnings.push(tPhoto('warn_lesson_applied', { titles: Array.from(new Set(ensinados)).join(' · ') }));
  // AÉREO SEM RODAPÉ (01/11): a IA escolheu módulo com Toe/pé pra volume que
  // não toca o chão → sai do casamento e vai pela caixa crua "Bottom · Bottom
  // · Back" + Construtor (portas/gavetas lidas). Painel/prateleira/decoração
  // não entram (não têm rodapé).
  const byIdMod = new Map(catalog.map((m) => [m.id, m]));
  const RE_RODAPE = /toe|feet|p[ée]s?\b|plinth|rodap/i;
  const RE_SEM_CASCO = /painel|panel|prateleira|shelf|decor|filler|tampo|countertop|rodap|crown|moldura/i;
  {
    room.volumes.forEach((v) => {
      if (!projectPhotoOffFloor(v) || v.layer === 'floor') return;
      const meus = (match.items || []).filter((it) => it.volume_id === v.id);
      if (!meus.length) return;
      const comRodape = meus.some((it) => { const m = byIdMod.get(it.module_id); return m && RE_RODAPE.test(String(m.name)) && !RE_SEM_CASCO.test(String(m.name)); });
      if (!comRodape) return;
      v._forceComp = projectPhotoOffFloorComp(v);
      if (!projectPhotoCarcassModule(v._forceComp, catalog)) { delete v._forceComp; return; }
      match.items = match.items.filter((it) => it.volume_id !== v.id);
      if (meus[0].color_name) {
        match.direct_colors = match.direct_colors || [];
        match.direct_colors.push({ volume_id: v.id, color_name: meus[0].color_name, front_color_name: meus[0].color_name });
      }
      warnings.push(tPhoto('warn_aereo_sem_rodape', { label: v.label || v.kind }));
    });
  }

  if (planoB) warnings.push(tPhoto('warn_fallback_fast', { n: planoB.n }));
  // auditoria da leitura (01/11): o que a correção automática não resolveu
  // vira aviso; o resto fica no console pra conferir o antes/depois.
  if (room.audit) {
    console.info('[foto/pdf] auditoria da leitura:', room.audit);
    (room.audit.remaining || []).slice(0, 8).forEach((p) => warnings.push(tPhoto('warn_audit', { msg: p })));
    if (room.audit.remaining && room.audit.remaining.length > 8) warnings.push(tPhoto('warn_audit_more', { n: room.audit.remaining.length - 8 }));
  }
  const items = projectPhotoBuildItems(match, room, catalog, warnings, tipoCasamento);
  const volById = new Map(room.volumes.map((v) => [v.id, v]));
  const unmatched = (match.unmatched || []).map((u) => ({ volume: volById.get(u.volume_id), reason: u.reason })).filter((u) => u.volume);
  // pra tela "Ensinar a IA" (portal-33): último resultado, com o que ficou de fora
  window.projectPhotoLastRead = { room: opts.roomName || '', roomKind: opts.roomKind || null, volumes: room.volumes, unmatched, items: match.items || [] };
  return {
    room, items, unmatched, warnings,
    notes: match.notes || '',
    models: [room.model, match.model].filter(Boolean),
    applyRoom: true
  };
}

// ---------- Ler a foto: etapa 1 (ambiente+volumes) → etapa 2 (catálogo) ----------
async function runProjectPhotoAnalyze() {
  if (projectPhotoRunning) return;
  if (!projectPhotoImage) { setProjectPhotoError(tPhoto('err_no_image')); return; }

  const unit = projectPhotoUnit();
  const refWallMm = projectPhotoParseToMm((document.getElementById('po-proj-photo-wall-input') || {}).value, unit);
  const ceilingMm = projectPhotoParseToMm((document.getElementById('po-proj-photo-ceiling-input') || {}).value, unit);
  if (!(ceilingMm > 0)) { setProjectPhotoError(tPhoto('err_bad_measures')); return; }
  const quality = projectPhotoQuality();
  try { localStorage.setItem(PROJECT_PHOTO_QUALITY_KEY, quality); } catch (e) { /* ok */ }

  projectPhotoRunning = true;
  aiBusy.show(I18n.t('ai_busy.photo'), { steps: [
    { key: 'read', label: I18n.t('ai_busy.s_read'), est: 60 },
    { key: 'match', label: I18n.t('ai_busy.s_match'), est: 40 }
  ] });
  setProjectPhotoError('');
  const runBtn = document.getElementById('po-proj-photo-run-btn');
  if (runBtn) runBtn.disabled = true;
  const notes = (document.getElementById('po-proj-photo-notes') || {}).value || '';
  const t0 = Date.now();
  const tick = setInterval(() => {
    const el = document.getElementById('po-proj-photo-status');
    if (el && el.dataset.base) el.textContent = el.dataset.base + ' ' + Math.round((Date.now() - t0) / 1000) + ' s';
  }, 1000);
  const status = (msg) => {
    const el = document.getElementById('po-proj-photo-status');
    if (el) el.dataset.base = msg;
    setProjectPhotoStatus(msg);
  };

  try {
    projectPhotoState = await projectPhotoRunPipeline({
      images: [{ base64: projectPhotoImage.base64, mime: projectPhotoImage.mime }],
      quality, ceilingMm, refWallMm, notes, source: 'photo'
    }, status);
    renderProjectPhotoReview();

    const createBtn = document.getElementById('po-proj-photo-create-btn');
    if (createBtn) createBtn.style.display = '';
    if (runBtn) runBtn.style.display = 'none';
    if (!projectPhotoState.items.length) setProjectPhotoError(tPhoto('err_nothing_matched'));
  } catch (err) {
    setProjectPhotoError(err.message || String(err));
  } finally {
    clearInterval(tick);
    projectPhotoRunning = false;
    aiBusy.hide();
    setProjectPhotoStatus('');
    if (runBtn) runBtn.disabled = false;
  }
}

// ============================================================
// REVISÃO
// ============================================================
const PHOTO_LAYER_FILL = { wall: '#d9b98c', front: '#e39b5b', floor: '#9cb7a0' };

// Elevação de UMA parede (vista de frente): contorno, rodapé, aberturas,
// volumes não reproduzidos (tracejado vermelho) e módulos numerados.
function projectPhotoElevationSvg(st, wi) {
  const wall = st.room.walls[wi];
  const W = wall.length_mm, H = wall.height_mm;
  const pad = Math.max(W, H) * 0.04;
  const vb = [-pad, -pad, W + 2 * pad, H + 2 * pad].join(' ');
  const y = (mm) => H - mm; // SVG cresce pra baixo
  const fs = Math.max(W, H) / 18;
  const parts = [];
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#f7f4ee" stroke="#8d8375" stroke-width="${fs / 6}"/>`);
  st.room.openings.filter((o) => o.wall_index === wi).forEach((o) => {
    parts.push(`<rect x="${o.x_mm}" y="${y(o.sill_mm + o.height_mm)}" width="${o.width_mm}" height="${o.height_mm}" fill="${o.type === 'window' ? '#dcebf5' : '#ffffff'}" stroke="#4a7fa8" stroke-width="${fs / 5}"${o.type === 'passage' ? ` stroke-dasharray="${fs / 2} ${fs / 3}"` : ''}/>`);
    parts.push(`<text x="${o.x_mm + o.width_mm / 2}" y="${y(o.sill_mm + o.height_mm / 2)}" font-size="${fs * 0.6}" text-anchor="middle" dominant-baseline="middle" fill="#4a7fa8">${escapeHtmlPhoto(tPhoto('opening_' + o.type))}</text>`);
  });
  st.unmatched.filter((u) => u.volume.wall_index === wi && u.volume.layer !== 'floor').forEach((u) => {
    const v = u.volume;
    parts.push(`<rect x="${v.x_mm}" y="${y(v.floor_height_mm + v.height_mm)}" width="${v.width_mm}" height="${v.height_mm}" fill="none" stroke="#c0392b" stroke-width="${fs / 7}" stroke-dasharray="${fs / 2} ${fs / 3}"/>`);
    parts.push(`<text x="${v.x_mm + v.width_mm / 2}" y="${y(v.floor_height_mm + v.height_mm / 2)}" font-size="${fs * 0.5}" text-anchor="middle" dominant-baseline="middle" fill="#c0392b">${escapeHtmlPhoto(v.label)}</text>`);
  });
  st.items.filter((it) => it.wall_index === wi && it.layer !== 'floor').forEach((it) => {
    const op = it.include ? 0.85 : 0.2;
    parts.push(`<rect x="${it.x_mm}" y="${y(it.floor_height_mm + it.height_mm)}" width="${it.width_mm}" height="${it.height_mm}" fill="${PHOTO_LAYER_FILL[it.layer]}" fill-opacity="${op}" stroke="#5b4a35" stroke-width="${fs / 8}"/>`);
    if (it.interior && Array.isArray(it.interior.columns)) parts.push(projectPhotoInteriorSvg(it, y, fs));
    parts.push(`<text x="${it.x_mm + it.width_mm / 2}" y="${y(it.floor_height_mm + it.height_mm / 2)}" font-size="${fs}" font-weight="700" text-anchor="middle" dominant-baseline="middle" fill="#2b2118" fill-opacity="${it.include ? 1 : 0.3}">${it.n}</text>`);
  });
  const unit = projectPhotoUnit();
  parts.push(`<text x="${W / 2}" y="${H + pad * 0.8}" font-size="${fs * 0.8}" text-anchor="middle" fill="#6f665a">${projectPhotoFormatMm(W, unit)} ${unit}</text>`);
  return `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet" class="po-proj-photo-elev-svg">${parts.join('')}</svg>`;
}

// Esboço do interior (colunas, zonas, prateleiras, gavetas, cabide, porta)
// dentro do retângulo do módulo na elevação da revisão.
function projectPhotoInteriorSvg(it, y, fs) {
  const cols = it.interior.columns.filter((c) => c && Array.isArray(c.zones));
  if (!cols.length) return '';
  const out = [];
  const x0 = it.x_mm + 20, w0 = it.width_mm - 40, y0 = it.floor_height_mm + 100, h0 = it.height_mm - 120;
  const soma = cols.reduce((a, c) => a + (Number(c.width_mm) || 0), 0) || w0;
  const traco = (x1, y1, x2, y2, extra) => out.push(`<line x1="${x1}" y1="${y(y1)}" x2="${x2}" y2="${y(y2)}" stroke="#5b4a35" stroke-width="${fs / 12}" ${extra || ''}/>`);
  let cx = x0;
  cols.forEach((c, ci) => {
    const cw = w0 * (Number(c.width_mm) || 0) / soma;
    if (ci > 0) traco(cx, y0, cx, y0 + h0);
    const zs = c.zones.filter((z) => Number(z.height_mm) > 0);
    const zsoma = zs.reduce((a, z) => a + Number(z.height_mm), 0) || h0;
    let zy = y0;
    zs.forEach((z, zi) => {
      const zh = h0 * Number(z.height_mm) / zsoma;
      if (zi > 0) traco(cx, zy, cx + cw, zy);
      const n = Math.max(0, Number(z.count) || 0);
      if (z.type === 'drawers') for (let k = 1; k < Math.max(1, n); k++) traco(cx + 8, zy + zh * k / n, cx + cw - 8, zy + zh * k / n, 'stroke-dasharray="20 10"');
      if (z.type === 'shelves' || z.type === 'shoes') for (let k = 1; k <= n; k++) traco(cx, zy + zh * k / (n + 1), cx + cw, zy + zh * k / (n + 1));
      if (z.type === 'hanging') traco(cx + 20, zy + zh - 80, cx + cw - 20, zy + zh - 80, 'stroke-width="' + (fs / 6) + '" stroke="#8a6d3b"');
      zy += zh;
    });
    if (c.doors && c.doors !== 'none') traco(cx + 4, y0, cx + cw - 4, y0 + h0, 'stroke-dasharray="6 18" stroke="#4a7fa8"');
    cx += cw;
  });
  return out.join('');
}

// Planta: contorno lido + aberturas + pegada dos módulos (inclusive ilha).
function projectPhotoPlanSvg(st) {
  const room = st.room;
  const segs = projectPhotoWallsToSegments(room.walls, room.openings, room.ceiling_mm, projectPhotoMainWallIndex(room));
  if (!segs.length) return '';
  const geo = segs.map((s) => {
    const len = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
    const ux = (s.bx - s.ax) / len, uz = (s.bz - s.az) / len;
    let ix = -uz, iz = ux;
    return { s, len, ux, uz, ix, iz };
  });
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const grow = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
  segs.forEach((s) => { grow(s.ax, s.az); grow(s.bx, s.bz); });
  const poly = (pts, attrs) => `<polygon points="${pts.map((p) => p.x.toFixed(0) + ',' + p.z.toFixed(0)).join(' ')}" ${attrs}/>`;
  const parts = [];
  const footprint = (it) => {
    const g = geo[it.wall_index] || geo[0];
    const P = (u, d) => ({ x: g.s.ax + g.ux * u + g.ix * d, z: g.s.az + g.uz * u + g.iz * d });
    const d0 = it.wall_offset_mm || 0, d1 = d0 + it.depth_mm;
    const pts = [P(it.x_mm, d0), P(it.x_mm + it.width_mm, d0), P(it.x_mm + it.width_mm, d1), P(it.x_mm, d1)];
    pts.forEach((p) => grow(p.x, p.z));
    return pts;
  };
  const fps = st.items.map((it) => ({ it, pts: footprint(it) }));
  const K = Math.max(x1 - x0, z1 - z0) || 1000;
  const fs = K / 28;
  geo.forEach((g) => {
    const P = (u, d) => ({ x: g.s.ax + g.ux * u + g.ix * d, z: g.s.az + g.uz * u + g.iz * d });
    parts.push(poly([P(0, 0), P(g.len, 0), P(g.len, -150), P(0, -150)], `fill="#cfc9bd" stroke="#8d8375" stroke-width="${fs / 8}"`));
    (g.s.openings || []).forEach((o) => {
      parts.push(poly([P(o.x_mm, 10), P(o.x_mm + o.width_mm, 10), P(o.x_mm + o.width_mm, -160), P(o.x_mm, -160)], `fill="${o.type === 'window' ? '#dcebf5' : '#fff'}" stroke="#4a7fa8" stroke-width="${fs / 8}"`));
    });
  });
  fps.sort((a, b) => ({ wall: 0, front: 1, floor: 2 }[a.it.layer] - { wall: 0, front: 1, floor: 2 }[b.it.layer]));
  fps.forEach(({ it, pts }) => {
    parts.push(poly(pts, `fill="${PHOTO_LAYER_FILL[it.layer]}" fill-opacity="${it.include ? 0.8 : 0.2}" stroke="#5b4a35" stroke-width="${fs / 10}"`));
    const c = pts.reduce((acc, p) => ({ x: acc.x + p.x / 4, z: acc.z + p.z / 4 }), { x: 0, z: 0 });
    parts.push(`<text x="${c.x}" y="${c.z}" font-size="${fs * 0.8}" font-weight="700" text-anchor="middle" dominant-baseline="middle" fill="#2b2118">${it.n}</text>`);
  });
  const pad = K * 0.08;
  return `<svg viewBox="${x0 - pad} ${z0 - pad} ${x1 - x0 + 2 * pad} ${z1 - z0 + 2 * pad}" preserveAspectRatio="xMidYMid meet" class="po-proj-photo-plan-svg">${parts.join('')}</svg>`;
}

function renderProjectPhotoDrawings() {
  const st = projectPhotoState;
  const box = document.getElementById('po-proj-photo-drawings');
  if (!st || !box) return;
  const elevs = st.room.walls.map((w, i) => `
    <figure class="po-proj-photo-elev">
      ${projectPhotoElevationSvg(st, i)}
      <figcaption>${i + 1}. ${escapeHtmlPhoto(w.label)}${w.fully_visible ? '' : ' <span class="po-proj-photo-warn-tag">' + escapeHtmlPhoto(tPhoto('wall_partial')) + '</span>'}</figcaption>
    </figure>`).join('');
  box.innerHTML = `
    <div class="po-proj-photo-elevs">${elevs}</div>
    <figure class="po-proj-photo-plan">${projectPhotoPlanSvg(st)}<figcaption>${escapeHtmlPhoto(tPhoto('plan_caption'))}</figcaption></figure>`;
}

function renderProjectPhotoReview() {
  const st = projectPhotoState;
  const el = document.getElementById('po-proj-photo-review');
  if (!el || !st) return;
  const unit = projectPhotoUnit();
  const f = (mm) => projectPhotoFormatMm(mm, unit);
  const inp = (attrs, val) => `<input type="text" inputmode="decimal" class="po-proj-photo-num" ${attrs} value="${escapeHtmlPhoto(val)}">`;
  const wallOpts = (sel) => st.room.walls.map((w, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${i + 1}</option>`).join('');

  const wallRows = st.room.walls.map((w, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${escapeHtmlPhoto(w.label)}</td>
      <td>${inp(`data-wall="${i}" data-field="length_mm"`, f(w.length_mm))}</td>
      <td>${inp(`data-wall="${i}" data-field="height_mm"`, f(w.height_mm))}</td>
      <td>${i < st.room.walls.length - 1 ? inp(`data-wall="${i}" data-field="angle_to_next_deg"`, w.angle_to_next_deg) + '°' : '—'}</td>
    </tr>`).join('');

  const types = ['door', 'window', 'passage', 'niche'];
  const openRows = st.room.openings.map((o, i) => `
    <tr>
      <td><select data-open="${i}" data-field="wall_index">${wallOpts(o.wall_index)}</select></td>
      <td><select data-open="${i}" data-field="type">${types.map((t) => `<option value="${t}"${o.type === t ? ' selected' : ''}>${escapeHtmlPhoto(tPhoto('opening_' + t))}</option>`).join('')}</select></td>
      <td>${inp(`data-open="${i}" data-field="x_mm"`, f(o.x_mm))}</td>
      <td>${inp(`data-open="${i}" data-field="width_mm"`, f(o.width_mm))}</td>
      <td>${inp(`data-open="${i}" data-field="sill_mm"`, f(o.sill_mm))}</td>
      <td>${inp(`data-open="${i}" data-field="height_mm"`, f(o.height_mm))}</td>
      <td><button type="button" class="po-proj-photo-x" data-open-del="${i}" title="${escapeHtmlPhoto(tPhoto('remove'))}">&times;</button></td>
    </tr>`).join('');

  const layerName = (l) => tPhoto('layer_' + l);
  const itemRows = st.items.map((it, i) => `
    <tr>
      <td><input type="checkbox" data-photo-idx="${i}" ${it.include ? 'checked' : ''}></td>
      <td><strong>${it.n}</strong></td>
      <td>${it.wall_index + 1}</td>
      <td>${escapeHtmlPhoto(layerName(it.layer))}</td>
      <td>${escapeHtmlPhoto(it.label)}</td>
      <td>${escapeHtmlPhoto(it.module_name)}</td>
      <td class="mono">${f(it.width_mm)} × ${f(it.height_mm)} × ${f(it.depth_mm)}</td>
      <td class="mono">${f(it.x_mm)} / ${f(it.floor_height_mm)}${it.wall_offset_mm ? ' / ↤' + f(it.wall_offset_mm) : ''}</td>
      <td>${escapeHtmlPhoto(it.color_name || '—')}${it.front_color_name && it.front_color_name !== it.color_name ? ' / ' + escapeHtmlPhoto(it.front_color_name) : ''}</td>
    </tr>`).join('');

  const unmatchedHtml = st.unmatched.length
    ? `<p class="hint"><strong>${tPhoto('skipped_title')}</strong> ${st.unmatched.map((u) => escapeHtmlPhoto(u.volume.label + (u.reason ? ' (' + u.reason + ')' : ''))).join(' · ')}</p>`
    : '';
  const warnHtml = st.warnings.length
    ? `<ul class="po-proj-photo-warnings">${st.warnings.map((w) => `<li>${escapeHtmlPhoto(w)}</li>`).join('')}</ul>` : '';

  el.innerHTML = `
    ${st.room.summary ? `<p class="hint">${escapeHtmlPhoto(st.room.summary)}</p>` : ''}
    <details class="po-proj-photo-details"><summary>${escapeHtmlPhoto(tPhoto('how_read'))}</summary>
      <p class="hint">${escapeHtmlPhoto(st.room.camera_notes)}</p>
      <p class="hint">${escapeHtmlPhoto(st.room.scale_notes)}</p>
      ${st.notes ? `<p class="hint">${escapeHtmlPhoto(st.notes)}</p>` : ''}
      ${st.models.length ? `<p class="hint mono">${escapeHtmlPhoto(st.models.join(' · '))}</p>` : ''}
    </details>

    <div id="po-proj-photo-drawings"></div>
    <p class="hint po-proj-photo-legend">
      <span class="sw" style="background:${PHOTO_LAYER_FILL.wall}"></span>${escapeHtmlPhoto(layerName('wall'))}
      <span class="sw" style="background:${PHOTO_LAYER_FILL.front}"></span>${escapeHtmlPhoto(layerName('front'))}
      <span class="sw" style="background:${PHOTO_LAYER_FILL.floor}"></span>${escapeHtmlPhoto(layerName('floor'))}
      <span class="sw sw-open"></span>${escapeHtmlPhoto(tPhoto('legend_openings'))}
      <span class="sw sw-miss"></span>${escapeHtmlPhoto(tPhoto('legend_unmatched'))}
    </p>

    <h3 class="po-proj-photo-h">${tPhoto('section_room')}</h3>
    <label class="po-proj-photo-wall-apply"><input type="checkbox" id="po-proj-photo-apply-room" ${st.applyRoom ? 'checked' : ''}> ${tPhoto('apply_room_label')}</label>
    <div class="po-import2020-tablewrap">
      <table class="po-import2020-table po-proj-photo-table">
        <thead><tr><th>#</th><th>${tPhoto('col_wall')}</th><th>${tPhoto('col_length')} (${unit})</th><th>${tPhoto('col_height')} (${unit})</th><th>${tPhoto('col_angle')}</th></tr></thead>
        <tbody>${wallRows}</tbody>
      </table>
    </div>
    <div class="po-import2020-tablewrap">
      <table class="po-import2020-table po-proj-photo-table">
        <thead><tr><th>${tPhoto('col_wall')}</th><th>${tPhoto('col_type')}</th><th>${tPhoto('col_from_start')} (${unit})</th><th>${tPhoto('col_width')} (${unit})</th><th>${tPhoto('col_sill')} (${unit})</th><th>${tPhoto('col_height')} (${unit})</th><th></th></tr></thead>
        <tbody>${openRows || `<tr><td colspan="7" class="hint">${tPhoto('no_openings')}</td></tr>`}</tbody>
      </table>
    </div>
    <button type="button" class="secondary po-proj-photo-addopen" id="po-proj-photo-add-opening">${tPhoto('add_opening')}</button>

    <h3 class="po-proj-photo-h">${tPhoto('section_modules')}</h3>
    <div class="po-import2020-tablewrap">
      <table class="po-import2020-table po-proj-photo-table">
        <thead><tr>
          <th></th><th>#</th><th>${tPhoto('col_wall')}</th><th>${tPhoto('col_layer')}</th>
          <th>${tPhoto('col_piece')}</th><th>${tPhoto('col_module')}</th>
          <th>${tPhoto('col_dims')} (${unit})</th><th>${tPhoto('col_pos')} (${unit})</th><th>${tPhoto('col_color')}</th>
        </tr></thead>
        <tbody>${itemRows}</tbody>
      </table>
    </div>
    ${unmatchedHtml}
    ${warnHtml}`;
  el.style.display = '';
  renderProjectPhotoDrawings();
}

// Edição na revisão (delegação — a tabela é refeita a cada render).
function onProjectPhotoReviewChange(ev) {
  const st = projectPhotoState;
  if (!st) return;
  const t = ev.target;
  const unit = projectPhotoUnit();
  if (t.id === 'po-proj-photo-apply-room') { st.applyRoom = t.checked; return; }
  if (t.dataset.photoIdx != null) {
    const it = st.items[Number(t.dataset.photoIdx)];
    if (it) it.include = t.checked;
    renderProjectPhotoDrawings();
    return;
  }
  if (t.dataset.wall != null) {
    const w = st.room.walls[Number(t.dataset.wall)];
    const field = t.dataset.field;
    const v = field === 'angle_to_next_deg' ? Number(String(t.value).replace(',', '.')) : projectPhotoParseToMm(t.value, unit);
    if (!w || !Number.isFinite(v) || v <= 0) { renderProjectPhotoReview(); return; }
    w[field] = field === 'angle_to_next_deg' ? clampNum(v, 20, 340) : Math.round(v);
    renderProjectPhotoReview();
    return;
  }
  if (t.dataset.open != null) {
    const o = st.room.openings[Number(t.dataset.open)];
    if (!o) return;
    const field = t.dataset.field;
    if (field === 'wall_index') o.wall_index = Number(t.value);
    else if (field === 'type') { o.type = t.value; if (o.type === 'door' || o.type === 'passage') o.sill_mm = 0; }
    else {
      const v = projectPhotoParseToMm(t.value, unit);
      if (Number.isFinite(v) && v >= 0) o[field] = Math.round(v);
    }
    const wall = st.room.walls[o.wall_index];
    if (wall) {
      o.width_mm = clampNum(o.width_mm, 100, wall.length_mm);
      o.x_mm = clampNum(o.x_mm, 0, wall.length_mm - o.width_mm);
    }
    renderProjectPhotoReview();
  }
}
function onProjectPhotoReviewClick(ev) {
  const st = projectPhotoState;
  if (!st) return;
  const del = ev.target.closest('[data-open-del]');
  if (del) { st.room.openings.splice(Number(del.dataset.openDel), 1); renderProjectPhotoReview(); return; }
  if (ev.target.id === 'po-proj-photo-add-opening') {
    const wall = st.room.walls[0];
    st.room.openings.push({ wall_index: 0, type: 'door', x_mm: Math.max(0, Math.round((wall.length_mm - 813) / 2)), width_mm: Math.min(813, wall.length_mm), height_mm: 2032, sill_mm: 0 });
    renderProjectPhotoReview();
  }
}

// ============================================================
// CRIAR NO PROJETO
// ============================================================
// Constrói o estado da IA no PROJETO ABERTO (paredes + módulos), sem UI.
// Usado pelo botão "Criar no projeto" e pelo lote do PDF (portal-12).
// Zera projectSlots — quem chama decide se precisa confirmar.
// ESPELHAR O AMBIENTE (01/11, Matt, print do Cuarto niño: "a IA inverteu a
// parede direita e esquerda. comparado com a janela estão espelhadas").
// A ordem das paredes é o que a IA mais erra lendo só elevações. Em vez de
// ler de novo, o estado lido é espelhado: paredes na ordem inversa, x
// contado do outro lado, ângulos entre paredes reposicionados. Devolve um
// estado NOVO (o original fica guardado pra desfazer).
function projectPhotoMirrorState(st) {
  const c = JSON.parse(JSON.stringify(st));
  const room = c.room;
  const n = room.walls.length;
  const lens = room.walls.map((w) => Number(w.length_mm) || 0); // ANTES de inverter
  const L = (i) => lens[i] || 0;
  const flipX = (x, w, i) => Math.max(0, L(i) - (Number(x) || 0) - (Number(w) || 0));
  // ângulo: a[i] é entre a parede i e a i+1; invertendo a ordem, a parede
  // nova j = n-1-i e o ângulo entre j e j+1 é o antigo a[n-2-j]
  const ang = room.walls.map((w) => Number(w.angle_to_next_deg) || 0);
  const walls = room.walls.slice().reverse().map((w, j) => Object.assign({}, w, { angle_to_next_deg: j < n - 1 ? ang[n - 2 - j] : 0 }));
  const novoIdx = (i) => n - 1 - i;
  room.openings = (room.openings || []).map((o) => Object.assign({}, o, { wall_index: novoIdx(o.wall_index), x_mm: flipX(o.x_mm, o.width_mm, o.wall_index) }));
  room.volumes = (room.volumes || []).map((v) => Object.assign({}, v, { wall_index: novoIdx(v.wall_index), x_mm: flipX(v.x_mm, v.width_mm, v.wall_index) }));
  room.walls = walls;
  c.items = (c.items || []).map((it) => Object.assign({}, it, { wall_index: novoIdx(it.wall_index), x_mm: flipX(it.x_mm, it.width_mm, it.wall_index) }));
  (c.unmatched || []).forEach((u) => { if (u.volume) { u.volume.wall_index = novoIdx(u.volume.wall_index); } });
  c.mirrored = !st.mirrored;
  return c;
}

// FILLER NA FRENTE DO MÓVEL (30/12, Matt: "ela tá botando os fillers laterais, ok,
// mas posiciona errado, na profundidade errada"): entrava colado na parede do
// fundo. Mesma régua do Tamponamento (portal-23): filler no plano = frente
// alinhada com a CAIXA vizinha; filler de borda (3/4" de frente) = caixa + 25 mm.
const PROJECT_PHOTO_FILLER_BORDA_MM = 25;
function projectPhotoAlignFillers(slots) {
  const nome = (s) => String((s.module && s.module.name) || '');
  const ehFiller = (s) => /filler/i.test(nome(s)) && !/corner/i.test(nome(s));
  const N = (v) => Number(v) || 0;
  const recuo = (s) => (typeof projectSlotWallStandoffMm === 'function' ? N(projectSlotWallStandoffMm(s)) : 0);
  const sobrep = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
  const chao = (s) => (typeof isFloorSlot === 'function' ? isFloorSlot(s) : s.placement === 'floor');
  const caixas = slots.filter((s) => !chao(s) && !/filler|painel|panel|tampo|countertop|shelf|prateleira|moldura|crown/i.test(nome(s))
    && !(s.module && (s.module.is_decoration || s.module.wall_structure)) && N(s.depth_mm) > 150);
  let n = 0;
  slots.forEach((f) => {
    if (chao(f) || !ehFiller(f)) return;
    const fx0 = N(f.x_mm), fx1 = fx0 + N(f.width_mm), fy0 = N(f.floor_height_mm), fy1 = fy0 + N(f.height_mm);
    const deitado = N(f.width_mm) > N(f.height_mm);
    let best = null;
    caixas.forEach((c) => {
      if (N(c.wall_index) !== N(f.wall_index)) return;
      const cx0 = N(c.x_mm), cx1 = cx0 + N(c.width_mm), cy0 = N(c.floor_height_mm), cy1 = cy0 + N(c.height_mm);
      const ox = sobrep(fx0, fx1, cx0, cx1), oy = sobrep(fy0, fy1, cy0, cy1);
      const dist = deitado ? -oy : -ox, contato = deitado ? ox : oy; // dist ≤ 0 = encosta
      if (contato <= 20 || dist > 200) return;
      const k = { dist: Math.max(0, Math.round(dist / 40)), contato, frente: N(c.fineOffsetZMm) + recuo(c) + N(c.depth_mm) };
      if (!best || k.dist < best.dist || (k.dist === best.dist && (k.contato > best.contato + 5 || (Math.abs(k.contato - best.contato) <= 5 && k.frente > best.frente)))) best = k;
    });
    if (!best) return;
    const borda = N(f.width_mm) <= 25 && N(f.depth_mm) >= 50;
    f.fineOffsetZMm = Math.max(0, Math.round((best.frente + (borda ? PROJECT_PHOTO_FILLER_BORDA_MM : 0) - N(f.depth_mm) - recuo(f)) * 10) / 10);
    n++;
  });
  return n;
}
async function projectPhotoApplyState(st) {
  const chosen = st.items.filter((it) => it.include);
  const warnings = [];
  if (typeof pushProjectUndoState === 'function') pushProjectUndoState();
  const room = st.room;

  // 1. AMBIENTE — paredes (com aberturas dentro) e pé-direito.
  let wallMap = room.walls.map((w, i) => i); // parede lida → índice no projeto
  if (st.applyRoom) {
    projectWallSegments = projectPhotoWallsToSegments(room.walls, room.openings, room.ceiling_mm, projectPhotoMainWallIndex(room));
    const ceilInput = document.getElementById('po-proj-ceiling-input');
    const un = (document.getElementById('po-unit-select') || {}).value || 'mm';
    if (ceilInput && Math.abs(room.ceiling_mm - roomSettings.ceiling_mm) > 1) {
      ceilInput.value = formatDimension(room.ceiling_mm, un);
      ceilInput.dispatchEvent(new Event('change'));
    } else if (Math.abs(room.ceiling_mm - roomSettings.ceiling_mm) > 1) {
      roomSettings.ceiling_mm = room.ceiling_mm;
      if (typeof refreshRoomSettingsInputs === 'function') refreshRoomSettingsInputs();
    }
    projectActiveWallIndex = Math.min(projectPhotoMainWallIndex(room), projectWallSegments.length - 1);
    try { project3DLastFitKey = null; } catch (e) { /* vista 3D ainda não carregou */ }
    if (typeof refreshProjectWallTabs === 'function') refreshProjectWallTabs();
    if (typeof refreshProjectWallWidthInput === 'function') refreshProjectWallWidthInput();
  } else {
    const n = getProjectWallCount();
    wallMap = room.walls.map((w, i) => Math.min(i, n - 1));
    if (room.walls.length > n) warnings.push(tPhoto('warn_walls_merged', { n }));
  }

  // 2. MÓDULOS — parede, depois frente, depois piso.
  projectSlots = [];
  selectedProjectSlotId = null;
  const ordemCamada = { wall: 0, front: 1, floor: 2 };
  const ordered = chosen.slice().sort((a, b) =>
    (ordemCamada[a.layer] - ordemCamada[b.layer]) || (a.wall_index - b.wall_index) || (a.order - b.order));
  const geoByWall = new Map((getProjectWallGeometry() || []).map((g) => [g.wallIndex, g]));
  const colorCache = new Map();
  let created = 0;

  for (const it of ordered) {
    const wi = wallMap[it.wall_index] != null ? wallMap[it.wall_index] : 0;
    const wallLen = getProjectWallWidthMm(wi);
    let slot;
    if (it.layer === 'floor') {
      // Ilha: centro = origem da parede + ao longo (x + L/2) + pra dentro
      // (afastamento + P/2). Giro = o da parede (frente pro ambiente) ou
      // +180° quando a frente olha pra parede.
      const g = geoByWall.get(wi);
      if (!g) { warnings.push(tPhoto('warn_insert_failed', { label: it.label })); continue; }
      const along = it.x_mm + it.width_mm / 2;
      const into = (it.wall_offset_mm || 0) + it.depth_mm / 2;
      const cx = g.originX * 1000 + g.alongDirX * along + g.intoDirX * into;
      const cz = g.originZ * 1000 + g.alongDirZ * along + g.intoDirZ * into;
      slot = await insertProjectModuleDefault(it.module_id, {
        placement: 'floor', floor_x_mm: Math.round(cx), floor_z_mm: Math.round(cz),
        width_mm: it.width_mm, height_mm: it.height_mm, floor_height_mm: it.floor_height_mm
      });
      if (slot) {
        let deg = (g.rotationY * 180 / Math.PI) + (it.facing === 'toward_wall' ? 180 : 0);
        deg = ((deg % 360) + 540) % 360 - 180;
        slot.floor_rotation_deg = Math.round(deg * 10) / 10;
      }
    } else {
      slot = await insertProjectModuleDefault(it.module_id, {
        wall_index: wi, x_mm: it.x_mm, width_mm: it.width_mm,
        height_mm: it.height_mm, floor_height_mm: it.floor_height_mm
      });
    }
    if (!slot) { warnings.push(tPhoto('warn_insert_failed', { label: it.label })); continue; }
    created++;
    it._slotId = slot.id; // vínculo pra conferência visual (projectPhotoVisualCheck)

    if (Math.abs(Number(slot.depth_mm) - it.depth_mm) > 0.5) updateProjectSlotDimension(slot, 'depth', it.depth_mm);
    if (Math.abs(Number(slot.width_mm) - it.width_mm) > 0.5) {
      warnings.push(tPhoto('warn_width_adjusted', { label: it.label, mm: Math.round(slot.width_mm) }));
    }
    if (Math.abs(Number(slot.height_mm) - it.height_mm) > 0.5) {
      warnings.push(tPhoto('warn_height_adjusted', { label: it.label, mm: Math.round(slot.height_mm) }));
    }
    // Camada FRENTE: afastado da parede (mesmo campo do ajuste fino de
    // posição Z — é serializado, salva e recarrega).
    if (it.layer === 'front' && it.wall_offset_mm > 0) slot.fineOffsetZMm = Math.round(it.wall_offset_mm);
    // Caixa crua de composição (closet…): interior pelo configurador.
    if (it.interior) {
      if (!it.composition && it.interior._padrao) warnings.push(tPhoto('warn_interior_open_default', { label: it.label }));
      try { await projectPhotoApplyInterior(slot, it, warnings); }
      catch (e) { console.error('[foto-projeto] interior falhou:', e); warnings.push(tPhoto('warn_insert_failed', { label: it.label + ' (interior)' })); }
    }

    if (it.composition && it.color_name) {
      projectPhotoPaintComposition(slot, it, warnings);
    } else if (it.color_name) {
      let opts = colorCache.get(it.module_id);
      if (!opts) { opts = await fetchModuleColorsByRoleRaw(it.module_id); colorCache.set(it.module_id, opts); }
      let applied = 0;
      Object.keys(opts || {}).forEach((roleId) => {
        const c = (opts[roleId] || []).find((o) => o.name === it.color_name);
        if (c) { applyColorToProjectSlot(slot, roleId, c); applied++; }
      });
      if (applied === 0) warnings.push(tPhoto('warn_color_missing', { label: it.label, color: it.color_name }));
    }

    if (it.layer !== 'floor') {
      slot.x_mm = Math.max(0, Math.min(it.x_mm, wallLen - Number(slot.width_mm || 0)));
      clampProjectSlotPosition(slot);
    }
  }
  try { projectPhotoAlignFillers(projectSlots); } catch (e) { console.warn('[foto/pdf] fillers', e); }

  return { created, warnings, chosen: chosen.length };
}

async function runProjectPhotoBuild() {
  const st = projectPhotoState;
  if (!st) return;
  const chosen = st.items.filter((it) => it.include);
  if (chosen.length === 0 && !st.applyRoom) { setProjectPhotoError(tPhoto('err_none_selected')); return; }
  if (projectSlots.length > 0 && !confirm(tPhoto('confirm_replace'))) return;

  const createBtn = document.getElementById('po-proj-photo-create-btn');
  if (createBtn) createBtn.disabled = true;
  setProjectPhotoError('');
  setProjectPhotoStatus(tPhoto('status_building'));
  try {
    let { created, warnings } = await projectPhotoApplyState(st);
    const room = st.room;
    if (chosen.length && created === 0) throw new Error(tPhoto('err_nothing_created'));
    renderProjectCanvas();
    // CONFERÊNCIA VISUAL (01/11, portal-34): a própria foto é a referência.
    if (typeof projectPhotoVisualCheck === 'function' && projectPhotoImage && created) {
      aiBusy.show(I18n.t('ai_busy.s_check'), { steps: [{ key: 'check', label: I18n.t('ai_busy.s_check'), est: 40 }] });
      try {
        await new Promise((res) => setTimeout(res, 400));
        const vc = await projectPhotoVisualCheck(st, [{ base64: projectPhotoImage.base64, mime: projectPhotoImage.mime, label: 'foto' }], { status: (m) => aiBusy.status(m) });
        warnings.push(...vc.report);
        if (vc.changed) {
          projectSlots = []; selectedProjectSlotId = null;
          const again = await projectPhotoApplyState(st);
          created = again.created; warnings.push(...again.warnings);
          renderProjectCanvas();
        }
      } catch (e) { console.warn('[conferência visual]', e); }
      finally { aiBusy.hide(); }
    }
    markProjectDirty();
    closeProjectPhotoModal();

    const el = document.getElementById('po-proj-error');
    if (el) {
      const lines = [tPhoto('done_summary', { n: created, w: st.applyRoom ? room.walls.length : 0, o: st.applyRoom ? room.openings.length : 0 })];
      if (st.unmatched.length) lines.push(tPhoto('skipped_title') + ' ' + st.unmatched.map((u) => u.volume.label).join(' · '));
      if (warnings.length) lines.push(warnings.join(' '));
      el.textContent = lines.join(' — ');
      el.style.display = 'block';
    }
  } catch (err) {
    setProjectPhotoError(err.message || String(err));
  } finally {
    setProjectPhotoStatus('');
    if (createBtn) createBtn.disabled = false;
  }
}

// ---------- Listeners ----------
(function attachProjectPhotoListeners() {
  const on = (id, fn) => { const b = document.getElementById(id); if (b) b.addEventListener('click', fn); };
  on('po-proj-photo-open-btn', openProjectPhotoModal);
  on('po-proj-photo-modal-close', closeProjectPhotoModal);
  on('po-proj-photo-cancel-btn', closeProjectPhotoModal);
  on('po-proj-photo-run-btn', runProjectPhotoAnalyze);
  on('po-proj-photo-create-btn', runProjectPhotoBuild);

  const attachBtn = document.getElementById('po-proj-photo-attach-btn');
  const input = document.getElementById('po-proj-photo-input');
  if (attachBtn && input) {
    attachBtn.addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (file) runProjectPhotoAttach(file);
    });
  }
  const review = document.getElementById('po-proj-photo-review');
  if (review) {
    review.addEventListener('change', onProjectPhotoReviewChange);
    review.addEventListener('click', onProjectPhotoReviewClick);
  }
  const modal = document.getElementById('po-proj-photo-modal');
  if (modal) {
    modal.addEventListener('click', (e) => { if (e.target === modal) closeProjectPhotoModal(); });
    modal.addEventListener('dragover', (e) => { e.preventDefault(); });
    modal.addEventListener('drop', (e) => {
      e.preventDefault();
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) runProjectPhotoAttach(file);
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal && modal.classList.contains('open')) closeProjectPhotoModal();
  });
  // Trocar unidade com a revisão aberta redesenha na unidade nova.
  const unitSel = document.getElementById('po-unit-select');
  if (unitSel) unitSel.addEventListener('change', () => {
    if (projectPhotoState && modal && modal.classList.contains('open')) renderProjectPhotoReview();
  });
})();

// ---------- Visibilidade dos botões restritos ----------
// Antes (24/09): todos só administrador. 14/10, Matt: "libera todos
// comandos de ia pra todos usuarios dealers" — os botões de IA passam a
// aparecer pra administrador E dealer (user_profiles.role = 'lojista', o
// mesmo critério de isDealer() no portal-05). Vendedor/contractor/cliente
// continuam sem. As Edge Functions de IA não checam papel (só login), então
// liberar aqui é o que basta.
// Mapa de calor NÃO é IA (análise de custo) — continua só administrador.
// 'po-proj-costplan-btn' (Análise de custo, portal-17) DESLIGADO por
// enquanto (13/10, Matt: "desativar esse botão por enquanto, os filtros
// ficaram realmente bons") — fica display:none no HTML. Pra religar, é só
// devolver o id à lista de admin.
const PROJECT_AI_BUTTON_IDS = ['po-proj-photo-open-btn', 'po-proj-pdf-open-btn', 'po-proj-import2020-open-btn', 'po-proj-importpromob-open-btn', 'po-proj-ai-walls-btn', 'po-proj-ai-edit-btn'];
// 22/10, Matt: mapa de calor liberado pra TODOS os usuários (mora no Budget).
const PROJECT_ADMIN_ONLY_BUTTON_IDS = ['po-proj-teach-btn']; // Ensinar a IA (01/11)
// 04/12 (Matt: "pode liberar pra vendedor e dealer"): Render decorado (portal-36) = admin + dealer + vendedor (não o usuário comum)
const PROJECT_TEAM_BUTTON_IDS = ['po-proj-decor-render-btn'];
async function refreshProjectAdminOnlyButtons() {
  let isAdmin = false;
  let isDealerRole = false;
  let isSellerRole = false;
  try {
    const { data: session } = await supabaseClient.auth.getSession();
    if (session && session.session) {
      const { data, error } = await supabaseClient.rpc('is_admin');
      isAdmin = !error && data === true;
      if (!isAdmin) {
        // Lê o papel direto (o currentUserProfile do portal-05 pode ainda
        // não ter carregado quando isto roda no login).
        const uid = session.session.user && session.session.user.id;
        if (uid) {
          const { data: prof } = await supabaseClient.from('user_profiles').select('role').eq('user_id', uid).maybeSingle();
          isDealerRole = !!prof && prof.role === 'lojista';
          isSellerRole = !!prof && prof.role === 'vendedor';
        }
      }
    }
  } catch (e) {
    isAdmin = false;
    isDealerRole = false;
    isSellerRole = false;
  }
  PROJECT_AI_BUTTON_IDS.forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.style.display = (isAdmin || isDealerRole) ? '' : 'none';
  });
  PROJECT_TEAM_BUTTON_IDS.forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.style.display = (isAdmin || isDealerRole || isSellerRole) ? '' : 'none';
  });
  PROJECT_ADMIN_ONLY_BUTTON_IDS.forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.style.display = isAdmin ? '' : 'none';
  });
}

(function attachProjectAdminOnlyButtons() {
  if (typeof supabaseClient === 'undefined') return;
  refreshProjectAdminOnlyButtons();
  try {
    supabaseClient.auth.onAuthStateChange(() => { refreshProjectAdminOnlyButtons(); });
  } catch (e) { /* sem auth listener — fica só a checagem do load */ }
})();

// Globais usados (todos já existem no portal antes deste arquivo carregar):
//   supabaseClient, allModules, roomSettings, projectSlots, selectedProjectSlotId,
//   projectActiveWallIndex, projectWallSegments, project3DLastFitKey,
//   getProjectWallCount, getProjectWallWidthMm, getProjectWallGeometry,
//   refreshProjectWallTabs, refreshProjectWallWidthInput, refreshRoomSettingsInputs,
//   formatDimension, insertProjectModuleDefault, updateProjectSlotDimension,
//   applyColorToProjectSlot, fetchModuleColorsByRoleRaw, clampProjectSlotPosition,
//   renderProjectCanvas, markProjectDirty, pushProjectUndoState,
//   describeEdgeFunctionError, I18n.
