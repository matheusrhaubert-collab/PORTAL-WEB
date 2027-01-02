// portal-06c-projetos-canvas-3d-acoes.js — 3/3 do que era
// portal-06-projetos-canvas.js (quebrado de novo em 2026-08-20, ver
// portal_js_monolito_performance na memória do projeto).
// Aba "Projetos": limite da furadeira (trava de medida), vista frontal
// padrão arrastável, vista de canto 3D interativa (paredes L/C-U), setas de
// redimensionamento em 3D (toque), esticar até encostar, botões
// duplicar/remover sobre o módulo selecionado, substituir módulo, peças do
// móvel (lista de corte + vista explodida).
// Carrega depois de portal-06b-projetos-canvas-ia-custo.js e ANTES de
// portal-07-construtor.js.


// ==========================================================================
// LIMITE DA FURADEIRA — o fundo tem que caber na máquina (2026-08-15)
// ==========================================================================
// Matt: "furo é furado e a máquina só passa até 1050mm (não é nem 1200mm).
// Quando a largura de um móvel passa de 1050mm interno, ainda temos a opção
// de deitar esse fundo pra ir até 2700mm interno. Porém se ele deitar, a
// altura não pode passar de 1050mm também." E depois: "acima de 1050 deita,
// 100%. Trava a medida do configurador quando chegar no limite. Detalhe
// importante: módulos que não têm fundo não têm essa preocupação."
//
// Deitar é automático e não precisa de código: o plano de corte já orienta a
// peça (ver veio/plano de corte). O que faltava era a TRAVA — hoje o
// configurador deixava chegar numa medida que a fábrica não consegue furar.
//
// A pegadinha: o teto de uma dimensão DEPENDE da outra. Deitado, um lado vai
// até 2700; o outro é que tem que caber nos 1050. Então não dá pra cravar um
// width_max no cadastro — tem que ser calculado a cada mudança, que é o que
// esta função faz.
const FURADEIRA_LADO_MAX_MM = 1050;   // o lado que PASSA na máquina
const FURADEIRA_COMP_MAX_MM = 2700;   // o lado que corre ao longo dela

// Quanto o fundo é MENOR que o módulo em cada eixo. Sai da peça resolvida de
// verdade (não de fórmula chutada), então acompanha qualquer cadastro: no
// "Bottom · Toe 4½ · Back" medido no ar dá 39 na largura e 19,5 na altura.
// Cacheado por módulo — isto é consultado a cada pointermove do arraste.
function projectSlotFundoOffsets(slot) {
  const modId = (slot.module || {}).id || null;
  if (slot._fundoOffId === modId) return slot._fundoOff || null;
  slot._fundoOffId = modId;
  slot._fundoOff = null;
  try {
    const W = Number(slot.width_mm) || 0, H = Number(slot.height_mm) || 0, D = Number(slot.depth_mm) || 0;
    if (!W || !H || !D) return null;
    const parts = resolvePiecesForViewer(
      slot.pieces, { W: W, H: H, D: D },
      slot.colorsByRole, slot.shelfQuantities, slot.dimOverrides, slot.pieceColorOverrides
    );
    // MÓDULO SEM FUNDO NÃO TEM ESSA PREOCUPAÇÃO — é metade do catálogo aqui
    // (todos os "… · No back"), e é a primeira coisa conferida de propósito.
    const f = (parts || []).find((p) => p.position_role === 'back');
    if (!f) return null;
    slot._fundoOff = { kW: W - Number(f.width_mm || 0), kH: H - Number(f.height_mm || 0) };
  } catch (e) { slot._fundoOff = null; }
  return slot._fundoOff;
}

// Teto desta dimensão do MÓDULO pra que o fundo continue fabricável, dado o
// tamanho ATUAL da outra. Infinity = sem restrição (módulo sem fundo).
function projectSlotMaxDimForDrilling(slot, axis) {
  if (axis !== 'width' && axis !== 'height') return Infinity;
  const off = projectSlotFundoOffsets(slot);
  if (!off) return Infinity;
  const kEste  = axis === 'width' ? off.kW : off.kH;
  const kOutro = axis === 'width' ? off.kH : off.kW;
  const outroMm = Number(slot[(axis === 'width' ? 'height' : 'width') + '_mm']) || 0;
  const ladoOutro = outroMm - kOutro;
  // O outro lado já passa dos 1050: ele é obrigatoriamente o lado deitado
  // (que corre até 2700), então ESTE é o que precisa passar na máquina.
  const teto = (ladoOutro > FURADEIRA_LADO_MAX_MM) ? FURADEIRA_LADO_MAX_MM : FURADEIRA_COMP_MAX_MM;
  return teto + kEste;
}

// Aplica uma referência de SKU (module_dimension_presets.reference, mesmo
// catálogo do dropdown "Selecionar referência" da vitrine — ver
// moduleSkuPresetsByModuleId/loadModuleSkuPresets em portal-01-core-catalogo.js)
// a um slot JÁ inserido no projeto. Pedido do usuário (2026-08-21, com print
// do painel de configuração): "quando tem opcoes travas com sku deve ter um
// dropbox mostrando as SKU pra rapida escolha" — o mesmo dropdown que já
// existe na tela "New Quote" (clique = adiciona no carrinho já com aquela
// medida) faltava aqui na aba Projetos (clique = aplica a medida no módulo
// já selecionado). Uma referência pode definir só largura, só altura, ou as
// duas — dimensão que ela não define fica como está (mesma regra de
// addModuleToCartWithSku). Cada chamada de updateProjectSlotDimension já
// recalcula preço/redesenha sozinha; chamar duas vezes (largura e depois
// altura) é redundante mas inofensivo — mantém o mesmo caminho testado de
// clamp/trava por eixo em vez de duplicar a lógica aqui.
function applyProjectSlotSku(slot, sku) {
  if (!sku) return;
  if (sku.width_mm != null) updateProjectSlotDimension(slot, 'width', sku.width_mm);
  if (sku.height_mm != null) updateProjectSlotDimension(slot, 'height', sku.height_mm);
}

// Calcula o valor FINAL (já clampado) de uma dimensão do slot, SEM mutar
// nada — extraído de updateProjectSlotDimension (2026-09-02) pra poder ser
// reaproveitado por quem precisa saber o tamanho final ANTES de aplicar (ver
// handleProject3DResizeMove/isFloorSlot em portal-08-projetos-paredes.js: a
// ilha precisa do tamanho já clampado pra recolocar o centro e ancorar a
// borda oposta à seta agarrada, em vez de crescer simétrica pros dois lados).
// PLYWOOD ATÉ 2400 (01/11, Matt: "quando fica maior do que 2440 deve usar
// apenas EGGER. a opção de cor plywood não pode aparecer. se tiver
// selecionado o plywood já não pode passar de 2400"). Chapa de plywood é
// 1220 × 2440; EGGER é 2750 × 1830. Plywood = cor com "plywood" no nome ou
// espessura 18 (é a única chapa de 18 mm).
const PLYWOOD_MAX_MM = 2438; // 02/11 Matt: liberar 96" (2438) em plywood, padrão do mercado (era 2400 -> 2420)
function projectColorIsPlywood(c) {
  // cor especial (408) de 18 mm não é a chapa de plywood 1220×2440: o tamanho
  // dela é o cadastrado, e o plano de corte do portal-77 avisa peça maior que a chapa
  if (c && c.is_special) return false;
  return !!c && (/plywood/i.test(String(c.name || '')) || Number(c.thickness_mm) === 18);
}
function projectSlotMaxDimMm(slot) {
  return Math.max(Number(slot && slot.width_mm) || 0, Number(slot && slot.height_mm) || 0, Number(slot && slot.depth_mm) || 0);
}
function projectSlotUsesPlywood(slot) {
  if (!slot) return false;
  if (Object.values(slot.colorsByRole || {}).some(projectColorIsPlywood)) return true;
  return Object.values(slot.pieceColorOverrides || {}).some((perRole) => Object.values(perRole || {}).some(projectColorIsPlywood));
}
// Plywood proibido neste slot (módulo passa de 2400 em alguma medida)?
function projectPlywoodBlocked(slot, color) {
  return projectColorIsPlywood(color) && projectSlotMaxDimMm(slot) > PLYWOOD_MAX_MM;
}
// Opções de cor que podem aparecer pra este slot/papel.
function projectSlotColorOptions(slot, roleId) {
  let opts = (slot && slot.colorOptionsByRole && slot.colorOptionsByRole[roleId]) || [];
  // cor Especial fora de todo módulo (05/12, Matt) — vale também pra projeto salvo antes
  opts = opts.filter((c) => (c && c.is_special) || !/^\s*especial\b/i.test(String((c && c.name) || ''))); // is_special = cor especial nova (408, portal-77)
  if (projectSlotMaxDimMm(slot) > PLYWOOD_MAX_MM) opts = opts.filter((c) => !projectColorIsPlywood(c));
  return projectShakerFiltraCores(slot, roleId, opts);
}
// PORTA SHAKER (05/12, Matt): só 4 cores — White Classic, Fog Grey, Cashemere
// e Vicenza — no quadro E no painel de dentro, e o de dentro é SEMPRE a cor
// do quadro (o papel "Painel Shaker" fica só com o par da cor da porta).
const PROJECT_SHAKER_CORES = ['white classic', 'fog grey', 'cashemere', 'vicenza'];
function projectSlotTemShaker(slot) {
  try { return typeof projectSlotModelosEmUso === 'function' && projectSlotModelosEmUso(slot).some((m) => /shaker/i.test(String(m.slug || '') + ' ' + String(m.name || ''))); }
  catch (e) { return false; }
}
function projectShakerCorOk(c) {
  const n = String((c && c.name) || '').toLowerCase().trim();
  return !/painel/.test(n) && PROJECT_SHAKER_CORES.some((k) => n === k || n.startsWith(k + ' '));
}
function projectShakerFiltraCores(slot, roleId, opts) {
  if (!opts.length || !projectSlotTemShaker(slot)) return opts;
  const role = (colorRolesCache || []).find((r) => r.id === roleId);
  const nome = role ? role.name : '';
  if (nome === 'Porta/Frente') {
    const f = opts.filter(projectShakerCorOk);
    return f.length ? f : opts;
  }
  if (/painel shaker/i.test(nome) && typeof projectPainelDaFrente === 'function') {
    const par = projectPainelDaFrente(slot, opts);
    return par ? [par] : opts;
  }
  return opts;
}
// Modelo shaker entrou: cor da porta fora das 4 vira White Classic (ou a 1ª).
function projectShakerAjustaCor(slot) {
  if (!slot || !projectSlotTemShaker(slot)) return;
  const role = (colorRolesCache || []).find((r) => r.name === 'Porta/Frente');
  if (!role) return;
  const atual = (slot.colorsByRole || {})[role.id];
  if (atual && projectShakerCorOk(atual)) { if (typeof projectPainelSegueFrente === 'function') projectPainelSegueFrente(slot, role.id); return; }
  const ok = projectSlotColorOptions(slot, role.id).filter(projectShakerCorOk);
  const alvo = ok.find((c) => /^white classic/i.test(c.name)) || ok[0];
  if (alvo) applyColorToProjectSlot(slot, role.id, alvo);
}

// AGREGADO DE LARGURA FIXA NO INTERIOR (21/11, Matt: "quando coloco o trash e
// estico, ele deixa"). Trash / Spice Pull-out são peças compradas: com um
// deles no interior (slot.layout) a LARGURA do módulo não é mais livre.
//  · agregado ocupando a largura toda (nenhuma divisão em X acima dele): a
//    largura só anda entre as larguras de gabinete dele (15"/18", 9"/12");
//  · agregado num vão ao lado de outro (divisão em X): a largura fica travada
//    na atual — pra mudar, tire o agregado no Construtor.
// Devolve null quando não há agregado de largura fixa (ou o catálogo de
// agregados ainda não carregou — aí nada trava).
function projectSlotLarguraFixa(slot) {
  const lay = slot && slot.layout;
  if (!lay || typeof LayoutEngine === 'undefined' || !LayoutEngine.largurasFixasDoVao) return null;
  const cat = (typeof accessoryCatalogCache !== 'undefined' && accessoryCatalogCache) || {};
  const TAB = { trash_dovetail: [381, 457], spice_pullout: [229, 305] };
  let achado = null;
  (function anda(n, dentroDeX) {
    if (!n) return;
    if (n.content && n.content.acc) {
      const acc = cat[n.content.acc];
      const par = acc ? (acc.default_params || acc.params || {}) : {};
      const lista = acc ? (par.larguras_gabinete_mm || TAB[acc.slug] || null) : null;
      if (lista && lista.length) {
        if (dentroDeX || (achado && achado.gabinetes.join() !== lista.join())) achado = { travada: true, gabinetes: [] };
        else if (!achado) achado = { travada: false, gabinetes: lista.map(Number) };
      }
    }
    const divideX = n.splitAxis === 'x' && (n.children || []).length > 1;
    (n.children || []).forEach((k) => anda(k, dentroDeX || divideX));
  })(lay, false);
  return achado;
}

function projectSlotClampedDimensionMm(slot, axis, mm) {
  const m = slot.module;
  if (axis === 'width') {
    const fixa = projectSlotLarguraFixa(slot);
    if (fixa) {
      if (fixa.travada || !fixa.gabinetes.length) return Number(slot.width_mm) || Number(mm) || 0;
      return Pricing.pickNearestPreset(fixa.gabinetes, Number(mm) || 0);
    }
  }
  // Medida TRAVADA (width_locked/height_locked) — pedido do usuário
  // (2026-07-26): "quero usar o mesmo sistema de arrastar com as flechas so
  // com as medidas fixas". Em vez de clampar contínuo no min/max do módulo,
  // pula pro valor CADASTRADO (widthPresetsMm/heightPresetsMm, ver
  // insertProjectModuleDefault/restoreFavoriteProject/po-add-item-btn) mais
  // próximo de onde o arraste parou (Pricing.pickNearestPreset — mesma
  // função que já arredonda peça-módulo travada dentro de outro módulo, ver
  // fetchModuleLockedDimensionPresets).
  const isLocked = (axis === 'width' && m.width_locked) || (axis === 'height' && m.height_locked);
  if (isLocked) {
    const presets = axis === 'width' ? (slot.widthPresetsMm || []) : (slot.heightPresetsMm || []);
    if (presets.length) return Pricing.pickNearestPreset(presets, Number(mm) || 0);
  }
  if (axis === 'depth') {
    const fixas = moduleDepthTravada(m);
    if (fixas) return Pricing.pickNearestPreset(fixas, Number(mm) || 0);
  }
  let minMm = Number(m[`${axis}_min_mm`] || 0);
  let maxMm = Number(m[`${axis}_max_mm`]);
  if (!(maxMm > 0)) maxMm = Infinity;
  // Mesma regra de insertProjectModuleDefault (pedido do usuário, 2026-07-24:
  // medida travada "não pode reduzir não importa a regra") — altura travada
  // (m.height_locked) não é encolhida pelo teto/rodapé, só pelo min/max do
  // próprio módulo.
  // 03/11 (Matt): a altura NÃO é mais limitada pela parede (nem por
  // rodapé/rodaforro) — o móvel pode passar por cima dela. Fica só mín/máx
  // do módulo + furadeira + plywood.
  // TRAVA DA FURADEIRA — o fundo tem que caber na máquina (ver
  // projectSlotMaxDimForDrilling). Entra junto com os outros tetos, no mesmo
  // clamp, então vale pro arraste das setas, pro campo digitado e pra
  // qualquer caminho que passe por aqui. Módulo sem fundo devolve Infinity e
  // nada muda.
  maxMm = Math.min(maxMm, projectSlotMaxDimForDrilling(slot, axis));
  // plywood escolhido: nenhuma medida passa de 2400 (chapa 1220 × 2440)
  if (projectSlotUsesPlywood(slot)) maxMm = Math.min(maxMm, PLYWOOD_MAX_MM);
  // CLOSET CANTO 90° (07/12): largura/profundidade não passam pra dentro da
  // asa — mínimo = asa daquele lado + vão aberto (100). Asa B corre na largura,
  // asa A na profundidade. Diminuir a lateral libera diminuir o móvel.
  if ((axis === 'width' || axis === 'depth') && /corner 90|canto 90/i.test(String(m.name || ''))) {
    try {
      const c = projectCanto90Info(slot);
      if (c && c.semPorta) {
        const asa = axis === 'width' ? c.asaBMm : c.asaAMm;
        minMm = Math.max(minMm, asa + (Pricing.CANTO90_CLOSET_VAO_MIN_MM || 100));
      }
    } catch (e) { /* segue com o mínimo do cadastro */ }
  }
  // TAMPA CURVA (28/12): o painel aberto (com a sobra de 100) tem que passar na
  // furadeira — acima de 1050 de altura, no máximo 1050 de largura.
  if (window.CantoCurvo) {
    const painel = (slot.pieces || []).find((p) => window.CantoCurvo.ehPainel(p));
    if (painel) {
      const lim = window.CantoCurvo.limiteEixo(painel, axis, Number(slot.width_mm), Number(slot.height_mm), Number(slot.depth_mm), Pricing.DEFAULT_THICKNESS_MM || 19.5);
      maxMm = Math.max(minMm, Math.min(maxMm, Math.floor(lim)));
    }
  }
  return clamp(Number(mm) || 0, minMm, maxMm);
}

function updateProjectSlotDimension(slot, axis, mm) {
  slot[`${axis}_mm`] = projectSlotClampedDimensionMm(slot, axis, mm);
  recomputeProjectSlotPricing(slot);
  clampProjectSlotPosition(slot);
  resolveProjectSlotDepth(slot, projectSlotsSameWallExcluding(slot));
  renderProjectCanvas();
  markProjectDirty();
}

/* ESTICAR PELA SETA SÓ MEXE NAQUELE LADO (2026-10-15, Matt: "quando estico
   uma seta e ele bate em algum limite, o outro lado começa a aumentar o
   módulo. Isso não pode: a seta é pra aumentar/diminuir só naquele
   sentido"). Causa: updateProjectSlotDimension muda a medida e DEPOIS o
   clampProjectSlotPosition empurra o módulo pra caber (fim da parede / teto)
   — o lado ancorado andava. Aqui, se o clamp mexeu na posição, a posição
   volta e quem encolhe é a MEDIDA: o lado da seta para no limite e o outro
   não se mexe. Só pra arraste de seta/alça (largura pela direita, altura
   por cima) de módulo de parede; digitar a medida no painel continua igual. */
function updateProjectSlotDimensionAncorada(slot, axis, mm) {
  if ((axis !== 'width' && axis !== 'height') || (typeof isFloorSlot === 'function' && isFloorSlot(slot))) {
    updateProjectSlotDimension(slot, axis, mm);
    return;
  }
  const posKey = axis === 'width' ? 'x_mm' : 'floor_height_mm';
  const dimKey = axis + '_mm';
  const p0 = Number(slot[posKey] || 0);
  slot[dimKey] = projectSlotClampedDimensionMm(slot, axis, mm);
  clampProjectSlotPosition(slot);
  const p1 = Number(slot[posKey] || 0);
  if (p1 !== p0) {
    const empurrou = p0 - p1;              // >0: o clamp puxou pra esquerda/baixo
    slot[posKey] = p0;
    if (empurrou > 0) {
      let novo = Math.max(1, Number(slot[dimKey] || 0) - empurrou);
      const m = slot.module || {};
      const travado = axis === 'width' ? m.width_locked : m.height_locked;
      const pres = (axis === 'width' ? slot.widthPresetsMm : slot.heightPresetsMm) || [];
      if (travado && pres.length) {
        const cabem = pres.filter((v) => v <= novo + 0.5);
        novo = cabem.length ? Math.max.apply(null, cabem) : Math.min.apply(null, pres);
      }
      slot[dimKey] = novo;
    }
  }
  recomputeProjectSlotPricing(slot);
  resolveProjectSlotDepth(slot, projectSlotsSameWallExcluding(slot));
  renderProjectCanvas();
  markProjectDirty();
}

// Extraído de updateProjectSlotColor (só a parte que MEXE no slot, sem
// recalcular preço/re-renderizar) pra poder ser chamado em loop por
// applyColorRoleToAllProjectSlots (troca em massa, ver logo abaixo) sem
// duplicar a lógica de upsert em selectedColors.
function applyColorToProjectSlot(slot, roleId, color) {
  slot.colorsByRole = { ...slot.colorsByRole, [roleId]: color };
  // selectedColors (não só colorsByRole) precisa refletir a troca — é o
  // array que serializeProjectSlots() grava de verdade no banco (ver bug
  // 2026-07-21 em insertProjectModuleDefault, mesmo raciocínio: colorsByRole
  // sozinho renderiza bem na hora, mas quem "sobrevive" ao salvar/recarregar
  // é só selectedColors). Upsert por role_id — substitui a entrada antiga
  // dessa role se já existir, adiciona nova senão.
  const roleName = (colorRolesCache.find((r) => r.id === roleId) || {}).name || null;
  const entry = { role_id: roleId, role_name: roleName, color_id: color ? color.id : null, color_name: color ? color.name : null };
  const existingIdx = (slot.selectedColors || []).findIndex((sc) => sc.role_id === roleId);
  if (existingIdx >= 0) slot.selectedColors[existingIdx] = entry;
  else {
    if (!slot.selectedColors) slot.selectedColors = [];
    slot.selectedColors.push(entry);
  }
  // Shaker Panel: o painel 1/4" acompanha a cor da porta (portal-07)
  if (typeof projectPainelSegueFrente === 'function') {
    try { projectPainelSegueFrente(slot, roleId); } catch (e) { /* ok */ }
  }
}

function updateProjectSlotColor(slot, roleId, color) {
  if (projectPlywoodBlocked(slot, color)) return; // > 2400: só EGGER
  applyColorToProjectSlot(slot, roleId, color);
  recomputeProjectSlotPricing(slot);
  renderProjectCanvas();
  markProjectDirty();
}

// ==========================================================================
// MOVIMENTAÇÃO FINA (2026-08-23, pedido do Matt com print do Promob de
// referência) — "movimentacao / rotacao fina do modulo ja inserido no
// ambiente... coloco por exemplo 1mm e ele movimenta so essa quantidade pro
// sentido que eu quero". Painel de configuração (po-proj-config-panel,
// ver renderProjectConfigPanel) ganha um passo em mm/pol (lembrado durante a
// sessão, não salvo no projeto — mesmo espírito de po-unit-select) + setas
// que somam/subtraem exatamente esse passo do eixo escolhido, um clique = um
// passo. Reaproveita os MESMOS clamps/mutação que o arraste já usa
// (clampProjectSlotPosition, clampFloorSlotIntoRoom, resolveProjectSlotDepth)
// — a seta não pode conseguir uma posição que o arraste recusaria.
//
// Dois modelos de posição coexistem (ver isFloorSlot):
//   - módulo de PAREDE: x_mm (ao longo da parede) + floor_height_mm (altura
//     do chão). Sem eixo de profundidade — módulo de parede está sempre
//     encostado nela (z_order é só camada, não é uma medida). Sem rotação
//     própria: a peça sempre olha pra fora da parede que ocupa.
//   - módulo ILHA (placement='floor'): floor_x_mm/floor_z_mm (posição livre
//     no piso) + floor_rotation_deg (giro livre, não só múltiplo de 90°).
//
// projectMoveStepMm/projectMoveRotateStepDeg persistem só em memória
// (variável de módulo, não em `slot` nem no projeto) — trocar o passo com um
// módulo selecionado e clicar noutro já continua no mesmo passo.
let projectMoveStepMm = 1;
let projectMoveRotateStepDeg = 1;

// ATUALIZAÇÃO 2026-08-23 (pedido do Matt, com o mesmo print do Promob de
// referência: "o dimencionamento esta so num sentido... sao os 3 sentidos.
// rotacao nos 3 sentidos tambem"): os dois tipos de módulo passam a ter os 3
// eixos de movimento (X/Y/Z) e os 3 eixos de rotação (X/Y/Z) na UI, não só
// os 1-2 que o modelo de dados original previa. Pra não inventar colisão/
// física nova nos eixos que NUNCA existiram (parede não tinha profundidade
// livre nem rotação própria; ilha não tinha altura), cada tipo continua com
// os eixos REAIS que já tinha (com o mesmo clamp de sempre) e ganha os que
// faltavam como ajuste FINO — mesmo princípio já usado em offset_x_mm/
// offset_z_mm de position_role='front' (26-modulo-pecas-3d.js): não
// participa de colisão, não aparece nas vistas 2D (planta/frontal), só na
// cena 3D de verdade (ver fineOffsetZ_m/fineOffsetY_m/fineRotX/Y/Z em
// buildProjectAssemblies + renderFreeformWalls, portal-08/viewer3d_composition).
//
//   PAREDE:  X = x_mm (real, ao longo da parede) | Y = floor_height_mm (real,
//            altura) | Z = fineOffsetZMm (fino, afasta da parede)
//            Rotação X/Y/Z = fineRotXDeg/fineRotYDeg/fineRotZDeg (fino, os 3)
//   ILHA:    X = floor_x_mm (real) | Y = fineOffsetYMm (fino, eleva do chão)
//            | Z = floor_z_mm (real)
//            Rotação Y = floor_rotation_deg (real, já tinha — giro no lugar)
//            Rotação X/Z = fineRotXDeg/fineRotZDeg (fino, novos)

// Módulo de PAREDE — axis 'x' (ao longo da parede, real), 'y' (altura, real)
// ou 'z' (afastamento da parede, fino).
function nudgeProjectWallSlot(slot, axis, deltaMm) {
  if (axis === 'x') {
    slot.x_mm = Number(slot.x_mm || 0) + deltaMm;
  } else if (axis === 'y') {
    slot.floor_height_mm = Number(slot.floor_height_mm || 0) + deltaMm;
  } else {
    // 'z' — fino, sem clamp (mesma filosofia do offset_z_mm de 'front').
    slot.fineOffsetZMm = Number(slot.fineOffsetZMm || 0) + deltaMm;
  }
  if (axis === 'x' || axis === 'y') {
    // Mesmo clamp do arraste (largura da parede, recuo de canto, pé-direito) —
    // ver clampProjectSlotPosition em portal-06b-projetos-canvas-ia-custo.js.
    clampProjectSlotPosition(slot);
    resolveProjectSlotDepth(slot, projectSlotsSameWallExcluding(slot));
  }
  renderProjectCanvas();
  markProjectDirty();
  renderProjectConfigPanel(); // atualiza a leitura de posição no painel
}

// GRUPO (01/10, Matt: "quando está selecionado todo deve movimentar o jogo
// todo") — as setas de Movimentação andam o GRUPO INTEIRO selecionado, não
// só o módulo do painel. Cada membro anda no PRÓPRIO referencial (parede:
// x ao longo dela / altura / afastamento fino; ilha: x/z de mundo / elevação
// fina), e o passo é o MESMO pra todos: se algum membro bate no limite
// (fim da parede, teto, chão, ambiente), o grupo inteiro anda só o que
// esse membro conseguiu — o grupo nunca se desmonta. Devolve true quando
// tratou (havia grupo), false pro caminho de 1 módulo só.
function nudgeProjectGroup(primary, axis, deltaMm) {
  const ids = (typeof projectActiveGroupSelectionIds === 'function') ? projectActiveGroupSelectionIds(primary) : null;
  if (!ids || ids.size < 2) return false;
  const membros = projectSlots.filter((s) => ids.has(s.id));
  const campo = (s) => {
    if (isFloorSlot(s)) return axis === 'x' ? 'floor_x_mm' : axis === 'z' ? 'floor_z_mm' : 'fineOffsetYMm';
    return axis === 'x' ? 'x_mm' : axis === 'y' ? 'floor_height_mm' : 'fineOffsetZMm';
  };
  const real = (s) => !['fineOffsetYMm', 'fineOffsetZMm'].includes(campo(s));
  // Quanto este membro anda de verdade. Parede: os LIMITES puros (fim da
  // parede/recuo de canto, chão/teto) — NÃO clampProjectSlotPosition, que
  // relaxa o limite quando o lugar novo encosta num vizinho (e no teste
  // um-por-vez os vizinhos são os próprios membros ainda parados).
  const andouDe = (s, k) => {
    const v0 = Number(s[k] || 0);
    if (!isFloorSlot(s)) {
      if (k === 'x_mm') { const b = projectWallSlotXBoundsMm(s); return clamp(v0 + deltaMm, b.min, b.max) - v0; }
      return clamp(v0 + deltaMm, 0, projectSlotMaxFloorHeightMm(s.height_mm, s.module, s)) - v0;
    }
    const antes = { floor_x_mm: s.floor_x_mm, floor_z_mm: s.floor_z_mm };
    s[k] = v0 + deltaMm;
    clampFloorSlotIntoRoom(s);
    const r = Number(s[k] || 0) - v0;
    Object.assign(s, antes);
    return r;
  };
  // 1) quanto cada membro consegue andar
  let passo = deltaMm;
  membros.forEach((s) => {
    if (!real(s)) return;
    const k = campo(s);
    const andou = andouDe(s, k);
    if (Math.sign(andou) !== Math.sign(deltaMm)) passo = 0; // já fora do limite: não anda
    else if (Math.abs(andou) < Math.abs(passo)) passo = andou;
  });
  if (Math.abs(passo) < 0.01) { renderProjectConfigPanel(); return true; }
  // 2) todo mundo anda o mesmo passo
  membros.forEach((s) => {
    const k = campo(s);
    s[k] = Number(s[k] || 0) + passo;
    if (k === 'fineOffsetYMm') s[k] = Math.max(0, s[k]);
  });
  renderProjectCanvas();
  markProjectDirty();
  renderProjectConfigPanel();
  return true;
}

// Módulo de PAREDE — rotação fina nos 3 eixos (nenhum é real: parede nunca
// girava sozinha, sempre olhava pra fora dela — ver comentário acima).
function nudgeProjectWallSlotRotation(slot, axis, deltaDeg) {
  const key = axis === 'x' ? 'fineRotXDeg' : axis === 'z' ? 'fineRotZDeg' : 'fineRotYDeg';
  slot[key] = ((Number(slot[key] || 0) + deltaDeg) % 360 + 360) % 360;
  renderProjectCanvas();
  markProjectDirty();
}

// Módulo ILHA — axis 'x'/'z' (posição livre no piso, real, mesmo clamp do
// arraste livre — ver clampFloorSlotIntoRoom) ou 'y' (elevação do chão, fina
// — só teto como limite de bom senso, sem checagem de colisão de verdade).
function nudgeProjectFloorSlot(slot, axis, deltaMm) {
  if (axis === 'x' || axis === 'z') {
    // EIXOS DO PRÓPRIO MÓVEL (29/11, Matt, "TESTE LIVING": painel solto de pé,
    // girado 270°, "não consigo mover pra direita mesmo apertando o X"). O
    // X andava no eixo X do AMBIENTE — num móvel girado isso é ir pra frente/
    // trás dele (contra a parede). Agora X = largura do móvel (a direita dele)
    // e Z = frente/fundo, na mesma convenção da caixa de colisão
    // (projectSlotWorldBox3D: ao longo = (cos a, sen a), dentro = (−sen a, cos a),
    // a = −giro) e da trava de eixo da tecla X (portal-57 eixosDa).
    const a = -(Number(slot.floor_rotation_deg || 0) * Math.PI) / 180;
    const dx = axis === 'x' ? Math.cos(a) : -Math.sin(a);
    const dz = axis === 'x' ? Math.sin(a) : Math.cos(a);
    slot.floor_x_mm = Number(slot.floor_x_mm || 0) + dx * deltaMm;
    slot.floor_z_mm = Number(slot.floor_z_mm || 0) + dz * deltaMm;
    clampFloorSlotIntoRoom(slot);
  } else {
    const maxMm = Math.max(projectSlotCeilingMm(slot), 0);   // topo pode passar do teto (05/12)
    slot.fineOffsetYMm = clamp(Number(slot.fineOffsetYMm || 0) + deltaMm, 0, maxMm);
  }
  renderProjectCanvas();
  markProjectDirty();
}

// Módulo ILHA — rotação. axis 'y' continua o giro REAL (gira em torno do
// próprio centro, sentido livre, reclampa a posição depois: girar troca a
// pegada largura<->profundidade perto de 90° e pode empurrar a peça pra fora
// do retângulo do ambiente). axis 'x'/'z' são tombar/rolar — finos, sem
// reclamp (a ilha pode "flutuar" visualmente ao inclinar, mesmo trade-off já
// aceito nos outros eixos finos).
function nudgeProjectFloorSlotRotation(slot, axis, deltaDeg) {
  if (axis === 'y') {
    slot.floor_rotation_deg = ((Number(slot.floor_rotation_deg || 0) + deltaDeg) % 360 + 360) % 360;
    clampFloorSlotIntoRoom(slot);
  } else {
    const key = axis === 'x' ? 'fineRotXDeg' : 'fineRotZDeg';
    slot[key] = ((Number(slot[key] || 0) + deltaDeg) % 360 + 360) % 360;
  }
  renderProjectCanvas();
  markProjectDirty();
}

// "Posição no ambiente" (2026-09-02, Matt: "quero subir pra 34 do chao essa
// peca. eu posso subir ela 34 mas nao consigo saber exatamente onde ela se
// encontra no ambiente, entao quero uma aba que mostre nos 3 eixos quanto
// ela esta afastada de cada ponta") — complementa a Movimentação acima (que
// só EMPURRA por passos) com uma LEITURA exata da distância até cada limite
// do ambiente, dos dois lados de cada eixo real, e edição direta de
// qualquer um dos dois lados. O outro lado NUNCA é guardado à parte — é
// sempre "limite − valor", recalculado no próximo render (por isso não
// existe "sincronizar os dois campos" aqui: editar um já move a peça, o
// outro lado atualiza sozinho quando o painel re-renderiza no fim). Os
// limites usados são os MESMOS das funções de clamp de verdade
// (projectWallSlotXBoundsMm/projectSlotMaxFloorHeightMm/
// projectFloorRoomBoundsMm, extraídas pra isso) — a leitura nunca pode
// mostrar ou aceitar um número que o clamp de arrastar recusaria.
// axisKey: 'x'|'y'|'z'. side: 'near' (rótulo da esquerda/frente/chão) ou
// 'far' (direita/fundo/teto) — 'z' de módulo de PAREDE só tem 'near' (é
// ajuste fino, sem "parede oposta" definida pro layout de paredes livres).
// CENTRALIZAR CONSIDERANDO AS COLISÕES (29/11, Matt: "quero centralizar
// considerando as colisões, no meio dos dois cabinets"). Módulo de PAREDE:
// o espaço livre do eixo vai do vizinho mais perto de cada lado (mesma
// parede, mesma camada — projectSameWallLayer — e que cruza o móvel no outro
// eixo) ou, sem vizinho, até o limite da parede/chão/teto. Devolve o valor
// do lado 'near' (o mesmo que o campo da esquerda/chão) que deixa as duas
// folgas iguais. Ilha no chão: meio do ambiente (limites do campo).
function projectSlotCenterNearMm(slot, axisKey, nearAtual, farAtual) {
  // 2ª rodada (29/11, Matt: "se um módulo estiver na parede e outro no chão
  // ele não considera colisão"): usa a MESMA régua 3D da colisão do arraste
  // (projectSlotCollisionBox3D × projectAllOtherSlotWorldBoxes: módulo de
  // parede, solto no chão, painel e outras paredes). Varre o eixo inteiro,
  // acha o trecho livre onde o móvel está (ou o mais perto, se ele já estiver
  // sobreposto) e devolve o meio dele, no valor do lado 'near'.
  const metade = (nearAtual + farAtual) / 2;
  if (typeof projectAllOtherSlotWorldBoxes !== 'function' || typeof slotsOverlap3D !== 'function') return metade;
  const chao = isFloorSlot(slot);
  let lo, hi, ov, toNear, cur;
  if (!chao && axisKey === 'x') {
    const b = projectWallSlotXBoundsMm(slot);
    lo = b.min; hi = b.max; ov = (v) => ({ xMm: v }); toNear = (v) => v - b.min; cur = Number(slot.x_mm || 0);
  } else if (!chao && axisKey === 'y') {
    lo = 0; hi = projectSlotMaxFloorHeightMm(slot.height_mm, slot.module, slot);
    ov = (v) => ({ floorHeightMm: v }); toNear = (v) => v; cur = Number(slot.floor_height_mm || 0);
  } else if (chao && (axisKey === 'x' || axisKey === 'z')) {
    const fb = projectFloorRoomBoundsMm(slot);
    lo = axisKey === 'x' ? fb.xMin : fb.zMin; hi = axisKey === 'x' ? fb.xMax : fb.zMax;
    ov = axisKey === 'x' ? (v) => ({ floorXMm: v }) : (v) => ({ floorZMm: v });
    toNear = (v) => v - lo; cur = Number((axisKey === 'x' ? slot.floor_x_mm : slot.floor_z_mm) || 0);
  } else return metade;
  if (!(hi > lo)) return metade;
  const obs = projectAllOtherSlotWorldBoxes(slot);
  const livre = (v) => { const bx = projectSlotCollisionBox3D(slot, ov(v)); return !bx || !obs.some((o) => slotsOverlap3D(bx, o, 1)); };
  const n = Math.min(1200, Math.max(40, Math.ceil((hi - lo) / 5)));
  const passo = (hi - lo) / n;
  const trechos = [];
  let ini = null;
  for (let k = 0; k <= n; k++) {
    const v = lo + k * passo;
    if (livre(v)) { if (ini === null) ini = k; }
    else if (ini !== null) { trechos.push([ini, k - 1]); ini = null; }
  }
  if (ini !== null) trechos.push([ini, n]);
  if (!trechos.length) return metade;
  const kCur = (cur - lo) / passo;
  let t = trechos.find((r) => kCur >= r[0] - 0.5 && kCur <= r[1] + 0.5);
  if (!t) t = trechos.slice().sort((a, b) => Math.min(Math.abs(a[0] - kCur), Math.abs(a[1] - kCur)) - Math.min(Math.abs(b[0] - kCur), Math.abs(b[1] - kCur)))[0];
  // borda exata entre a amostra livre e a ocupada (busca binária)
  const borda = (vLivre, vOcup) => { for (let i = 0; i < 14; i++) { const m = (vLivre + vOcup) / 2; if (livre(m)) vLivre = m; else vOcup = m; } return vLivre; };
  const a = t[0] > 0 ? borda(lo + t[0] * passo, lo + (t[0] - 1) * passo) : lo;
  const z = t[1] < n ? borda(lo + t[1] * passo, lo + (t[1] + 1) * passo) : hi;
  return toNear((a + z) / 2);
}

function setProjectSlotPositionFromSide(slot, axisKey, side, mmValue) {
  const v = Number(mmValue) || 0;
  if (isFloorSlot(slot)) {
    if (axisKey === 'y') {
      const maxY = Math.max(projectSlotCeilingMm(slot), 0);   // topo pode passar do teto (05/12)
      slot.fineOffsetYMm = clamp(side === 'near' ? v : maxY - v, 0, maxY);
    } else {
      const b = projectFloorRoomBoundsMm(slot);
      const min = axisKey === 'x' ? b.xMin : b.zMin;
      const max = axisKey === 'x' ? b.xMax : b.zMax;
      const novo = side === 'near' ? min + v : max - v;
      if (axisKey === 'x') slot.floor_x_mm = novo; else slot.floor_z_mm = novo;
      clampFloorSlotIntoRoom(slot);
    }
  } else if (axisKey === 'x') {
    const b = projectWallSlotXBoundsMm(slot);
    slot.x_mm = side === 'near' ? b.min + v : b.max - v;
    clampProjectSlotPosition(slot);
    resolveProjectSlotDepth(slot, projectSlotsSameWallExcluding(slot));
  } else if (axisKey === 'y') {
    const maxY = projectSlotMaxFloorHeightMm(slot.height_mm, slot.module, slot);
    slot.floor_height_mm = clamp(side === 'near' ? v : maxY - v, 0, maxY);
  } else {
    // 'z' de parede — fino, sem clamp (só existe o lado 'near').
    slot.fineOffsetZMm = v;
  }
  renderProjectCanvas();
  markProjectDirty();
  renderProjectConfigPanel(); // reflete o lado OPOSTO recalculado
}

// ==========================================================================
// REMOVER/RESTAURAR QUALQUER PEÇA (2026-08-20)
// ==========================================================================
// Pedido do Matt no modal "Peças do móvel": "nessa listagem eu gostaria de
// poder remover alguma peca ou trocar de cor." Propus um default mais
// conservador (só peça do Construtor, ou peça de casco com client_optional)
// e ele foi explícito: "quero remover qualquer peca." — inclusive lateral,
// fundo, base etc., sem depender de nenhuma flag do admin.
//
// slot.removedPieceIds guarda só os ids — a peça continua existindo em
// slot.pieces/slot.layoutPieces (nada é apagado de verdade), então
// restaurar é sempre possível e nenhum outro código (preço, 3D, furação)
// precisa saber que "remover" existe além de checar essa lista uma vez —
// ver projectSlotEffectivePieces (portal-06b) e o filtro espelhado nas
// duas telas de furação do ERP (furacao-ban.js/furacao-lote.js).
//
// LIMITAÇÃO CONHECIDA: peça de catálogo com quantidade configurável pelo
// cliente (shelfQuantities, ex. "3 prateleiras" do mesmo cadastro) tem UM
// piece.id só pras N cópias — remover uma remove as N juntas. Peça do
// Construtor (cada vão gera um id sintético PRÓPRIO, `lay:<nodeId>:<i>` em
// layout-engine.js) não tem essa limitação: cada porta/prateleira/divisória
// inserida no Construtor remove individualmente.
function removeProjectSlotPiece(slot, pieceId) {
  if (pieceId == null) return;
  if (!slot.removedPieceIds) slot.removedPieceIds = [];
  if (!slot.removedPieceIds.includes(pieceId)) slot.removedPieceIds.push(pieceId);
  recomputeProjectSlotPricing(slot);
  renderProjectSlotPiecesList(slot);
  renderProjectSlotPiecesExploded(slot);
  renderProjectCanvas();
  markProjectDirty();
}

function restoreProjectSlotPiece(slot, pieceId) {
  if (pieceId == null || !slot.removedPieceIds) return;
  slot.removedPieceIds = slot.removedPieceIds.filter((id) => id !== pieceId);
  recomputeProjectSlotPricing(slot);
  renderProjectSlotPiecesList(slot);
  renderProjectSlotPiecesExploded(slot);
  renderProjectCanvas();
  markProjectDirty();
}

// Cor de UMA instância de peça (migration 046, pieceColorOverrides) — mesmo
// formato/mesma leitura já usada em todo o app (resolvePiecesForViewer,
// Pricing.calculateAssembly/calculatePiece, buildCompositionAssemblies), só
// que agora tem uma UI que escreve nele a partir do modal "Peças do móvel"
// (antes só existia a leitura — ver [[pieceColorOverrides_so_leitura]] na
// investigação desta sessão). Upsert por role_id dentro do piece_id, mesmo
// padrão de applyColorToProjectSlot acima.
function setProjectSlotPieceColor(slot, pieceId, roleId, color) {
  if (pieceId == null || !roleId) return;
  if (projectPlywoodBlocked(slot, color)) return; // > 2400: só EGGER
  if (!slot.pieceColorOverrides) slot.pieceColorOverrides = {};
  const perRole = { ...(slot.pieceColorOverrides[pieceId] || {}) };
  perRole[roleId] = color;
  slot.pieceColorOverrides = { ...slot.pieceColorOverrides, [pieceId]: perRole };
  recomputeProjectSlotPricing(slot);
  renderProjectSlotPiecesList(slot);
  renderProjectSlotPiecesExploded(slot);
  renderProjectCanvas();
  markProjectDirty();
}

// Troca em massa (pedido do usuário 2026-07-26: "que eu possa trocar as
// cores conforme os modelos de todos modulos inseridos de uma vez so") —
// mesmo princípio de applyColorRoleToComposition, mas em cima de
// projectSlots/recomputeProjectSlotPricing (usa peças EFETIVAS — sem
// opcional não marcado — igual todo o resto da aba Projetos, ver
// projectSlotEffectivePieces). Só mexe nos slots que realmente usam esse
// papel de cor (pieceTreeHasColorRole); erro num slot não trava os outros.
//
// Recebe o GRUPO inteiro, não só o roleId (2026-09-02) — mesma razão de
// applyColorRoleToComposition: loadColorRoleGroupsForSlots agora devolve a
// UNIÃO das cores do grupo, então uma cor pode não valer pra TODOS os
// módulos (ex.: "Fast Closet" de cores limitadas ao lado de um módulo com o
// catálogo inteiro — Matt: "nao deve trocar se algum com limitacao nao
// possa receber a cor do modulo que pode"). `group.moduleColorIds` diz
// quais módulos aceitam a cor escolhida; quem não aceita é PULADO, mantém
// a cor de antes.
function applyColorRoleToAllProjectSlots(group, color) {
  const { roleId, moduleColorIds } = group;
  const errorEl = document.getElementById('po-proj-side-color-error');
  if (errorEl) errorEl.style.display = 'none';
  let firstErrorMsg = null;
  projectSlots.forEach((slot) => {
    let allowedIds;
    if (group._bySlot) {
      // grupos por slot (13/10) — ver loadProjectColorRoleGroups
      if (!group.slotIds.has(slot.id)) return;
      allowedIds = group.slotColorIds.get(slot.id);
    } else {
      if (!pieceTreeHasColorRole(slot.pieces, roleId)) return;
      allowedIds = moduleColorIds && moduleColorIds.get(slot.module.id);
    }
    if (!allowedIds || !allowedIds.has(color.id)) return;
    if (projectPlywoodBlocked(slot, color)) return; // > 2400: só EGGER
    try {
      applyColorToProjectSlot(slot, roleId, color);
      recomputeProjectSlotPricing(slot);
    } catch (err) {
      if (!firstErrorMsg) firstErrorMsg = err.message || String(err);
    }
  });
  if (firstErrorMsg && errorEl) {
    errorEl.textContent = I18n.t('project.side_color_error', { msg: firstErrorMsg });
    errorEl.style.display = 'block';
  }
  renderProjectCanvas();
  markProjectDirty();
}

// 13/10 (Matt, cozinha feita no Construtor: "não estou conseguindo trocar
// só as frentes de gaveta aqui") — loadColorRoleGroupsForSlots olhava só
// slot.pieces (catálogo) e module_colors do módulo cru. Peça que entrou pelo
// Construtor (frente de gaveta, porta, divisória…) mora em slot.layoutPieces,
// e o papel dela ganha opções em slot.colorOptionsByRole (emprestadas, ver
// rebuildProjectSlotLayoutPieces em portal-07) — nenhum dos dois era lido,
// então a aba "Porta/Frente" nem aparecia na troca rápida. Agora os grupos
// vêm do que cada slot REALMENTE tem (peças efetivas + opções já carregadas),
// sem consulta ao banco. Mesmo formato de grupo ({roleId, roleName, colors,
// moduleIds, moduleColorIds}) que applyColorRoleToAllProjectSlots espera —
// moduleColorIds continua por módulo, mas agora chaveado por SLOT (dois slots
// do mesmo módulo podem ter opções diferentes depois do Construtor).
async function loadProjectColorRoleGroups() {
  const byRole = new Map(); // roleId -> { colors: Map(id->color), slotIds: Set }
  projectSlots.forEach((slot) => {
    if (!slot.module || slot.module.visual_only) return;
    const used = collectUsedColorRoleIds(projectSlotEffectivePieces(slot));
    used.forEach((roleId) => {
      const opts = (slot.colorOptionsByRole && slot.colorOptionsByRole[roleId]) || [];
      if (!opts.length) return;
      if (!byRole.has(roleId)) byRole.set(roleId, { colors: new Map(), slotIds: new Set(), slotColorIds: new Map() });
      const g = byRole.get(roleId);
      g.slotIds.add(slot.id);
      g.slotColorIds.set(slot.id, new Set(projectSlotColorOptions(slot, roleId).map((c) => c.id)));
      opts.forEach((c) => { if (c && c.active !== false && !g.colors.has(c.id)) g.colors.set(c.id, c); });
    });
  });
  const groups = [];
  byRole.forEach((g, roleId) => {
    const colors = [...g.colors.values()].sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
    if (!colors.length) return;
    const roleName = (colorRolesCache.find((r) => r.id === roleId) || {}).name || '';
    groups.push({ roleId, roleName, colors, slotIds: g.slotIds, slotColorIds: g.slotColorIds, moduleIds: [], moduleColorIds: new Map(), _bySlot: true });
  });
  // mesma ordem das abas de sempre (ordem dos papéis no cadastro)
  const order = new Map((colorRolesCache || []).map((r, i) => [r.id, Number(r.sort_order) || i]));
  groups.sort((a, b) => (order.get(a.roleId) || 0) - (order.get(b.roleId) || 0));
  return groups;
}

// Monta (ou esconde) o painel de troca rápida dentro do po-proj-config-panel
// — chamado por renderProjectConfigPanel() sempre que NENHUM módulo está
// selecionado. Mesma estrutura por abas (uma por color_role_id) da
// Composição (ver renderCompositionSideColorPanel), só que escrevendo no
// innerHTML dinâmico do painel de Projetos em vez de um bloco HTML fixo —
// por isso o guard document.body.contains(tabsEl): a query é assíncrona, e
// se o usuário selecionar um módulo enquanto ela roda, renderProjectConfigPanel()
// já trocou o innerHTML inteiro do panel por outra coisa (o editor do
// módulo) — sem o guard, o resultado da query tentaria escrever em
// elementos que não existem mais no DOM.
async function renderProjectSideColorPanel() {
  const wrap = document.getElementById('po-proj-side-color-panel');
  const tabsEl = document.getElementById('po-proj-side-color-tabs');
  const swatchesEl = document.getElementById('po-proj-side-color-swatches');
  if (!wrap || !tabsEl || !swatchesEl) return;
  const groups = await loadProjectColorRoleGroups();
  if (!document.body.contains(tabsEl)) return; // painel já virou outra coisa enquanto a query rodava
  tabsEl.innerHTML = '';
  swatchesEl.innerHTML = '';
  if (!groups.length) { wrap.style.display = 'none'; return; }
  wrap.style.display = 'block';

  if (!groups.some((g) => g.roleId === projColorActiveTabRoleId)) {
    projColorActiveTabRoleId = groups[0].roleId;
  }

  groups.forEach((group) => {
    const tabBtn = document.createElement('button');
    tabBtn.type = 'button';
    tabBtn.className = 'po-comp-color-tab-btn';
    tabBtn.textContent = (group.roleName && I18n.role ? I18n.role(group.roleName) : group.roleName) || I18n.t('color.prefix');
    if (group.roleId === projColorActiveTabRoleId) tabBtn.classList.add('active');
    tabBtn.addEventListener('click', () => {
      projColorActiveTabRoleId = group.roleId;
      renderProjectColorTabSwatches(groups);
    });
    tabsEl.appendChild(tabBtn);
  });

  renderProjectColorTabSwatches(groups);
}

// Desenha só as swatches da aba ATIVA — separado de renderProjectSideColorPanel
// pra trocar de aba sem reconsultar o banco de novo (mesmo padrão de
// renderCompositionColorTabSwatches). Nenhum swatch nasce "selecionado" —
// não é uma escolha única salva, é só um atalho de troca em massa.
function renderProjectColorTabSwatches(groups) {
  const tabsEl = document.getElementById('po-proj-side-color-tabs');
  const swatchesEl = document.getElementById('po-proj-side-color-swatches');
  if (!tabsEl || !swatchesEl) return;
  [...tabsEl.children].forEach((btn, i) => {
    btn.classList.toggle('active', groups[i] && groups[i].roleId === projColorActiveTabRoleId);
  });
  const group = groups.find((g) => g.roleId === projColorActiveTabRoleId);
  swatchesEl.innerHTML = '';
  if (!group) return;
  renderSwatches(swatchesEl, group.colors, null, (colorId) => {
    const chosen = group.colors.find((c) => c.id === colorId);
    if (chosen) applyColorRoleToAllProjectSlots(group, chosen);
  });
}

// Painel à direita (pedido do usuário: "ao clicar no modulo abre
// configuracoes da direita com as opcoes que ele carrega... eu resolva tudo
// na mesma tela") — editor de verdade: medida (steppers) e cor (swatches)
// direto aqui, recalculando preço a cada mudança. "Editar configuração
// completa" continua existindo pra opcionais/dobradiça-corrediça/peça
// aninhada — casos avançados que duplicar aqui traria mais risco de
// regressão (ver memória sobre fragilidade do 3D) do que valor pra Fase 1;
// reabre o MESMO configurador único de sempre (editProjectSlot).
// Desenho do cartão do MODELO DE PORTA (migration 188, door_models.preview).
// Esquemático de propósito — o que o cliente precisa ver é a diferença de
// construção (chapa lisa / quadro com vidro / quadro com almofada).
function projectDoorModelPreviewSvg(kind) {
  const ext = '<rect x="3" y="3" width="38" height="56" rx="1.5" fill="#f3efe8" stroke="#6b6358" stroke-width="1.5"/>';
  const puxador = '<rect x="33" y="24" width="2.5" height="14" rx="1" fill="#6b6358"/>';
  let miolo = '';
  if (kind === 'vidro') {
    miolo = '<rect x="3" y="3" width="38" height="56" rx="1.5" fill="#55524d"/>'
      + '<rect x="9" y="9" width="26" height="44" fill="#bcd6dd" fill-opacity="0.85" stroke="#8fb2bc" stroke-width="0.8"/>'
      + '<path d="M13 46 L29 14" stroke="#ffffff" stroke-opacity="0.8" stroke-width="1.6"/>'
      + '<path d="M18 49 L31 23" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1"/>';
    return '<svg viewBox="0 0 44 62" width="44" height="62" aria-hidden="true">' + miolo + '</svg>';
  }
  if (kind === 'shaker') {
    miolo = '<rect x="10" y="10" width="24" height="42" fill="none" stroke="#6b6358" stroke-width="1.2"/>';
  }
  // Shaker Glass (migration 198): quadro de chapa com vidro no meio
  if (kind === 'shaker_vidro') {
    miolo = '<rect x="9" y="9" width="26" height="44" fill="#bcd6dd" fill-opacity="0.85" stroke="#6b6358" stroke-width="1.2"/>'
      + '<path d="M13 46 L29 14" stroke="#ffffff" stroke-opacity="0.8" stroke-width="1.6"/>';
  }
  // Shaker Panel (migration 375): mesmo quadro, painel de chapa 1/4" no meio
  // (rebaixado: tom mais escuro + sombra no topo/esquerda)
  if (kind === 'shaker_painel') {
    miolo = '<rect x="9" y="9" width="26" height="44" fill="#e4ddd0" stroke="#6b6358" stroke-width="1.2"/>'
      + '<path d="M9.6 52.4 L9.6 9.6 L34.4 9.6" fill="none" stroke="#b8ad9b" stroke-width="1.4"/>';
  }
  return '<svg viewBox="0 0 44 62" width="44" height="62" aria-hidden="true">' + ext + miolo + puxador + '</svg>';
}

// Desenho do cartão do MODELO DE GAVETA (migration 203, drawer_models.preview):
// caixote visto de 3/4 — Standard (chapa lisa) x Dovetail (madeira clara com
// os "rabos de andorinha" no canto).
const DRAWER_MODEL_FOTOS = {"standard": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBAUEBAYFBQUGBgYHCQ4JCQgICRINDQoOFRIWFhUSFBQXGiEcFxgfGRQUHScdHyIjJSUlFhwpLCgkKyEkJST/2wBDAQYGBgkICREJCREkGBQYJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCT/wAARCABXAIQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD6oooooAKKKRmVRlmA+tAC0VVl1K2i4Mm4+i81Uk1vtFF+LGgDVprOqDLMB9TWFLqd1J/HtHotVXkZz87FvqaVx2N6XVLWL/lpuPovNZ114njgdAsJIZsZJrMkkCisa9uN1zGM9GobCx39pfwXibo3Ge4PUVZrhradlwyMVYdCDW5Y68RhLkcf3x/Wi4WN2imRypMoaNgwPpT6YgooooAKKKKAIJr2GDfvY5TG4AZxmqUmup/yyjJ9zxVLWZnttTEiHBMYyOxHNQMiSoZrccD78fdf/rUhlmXVrqTowQf7NVmkeTl3ZvqaiDCl3gUAPwKDTAxc4QFvoKkW0nk7BfqaAGFsVG8gHer0emZ++zN9OKsx2EafdQCgDn5lmlHyRsfc8VkXOm3ZlWQ7flOcV3f2RT2qCaxU9qTVwuctbSFTtcEMOxq4GBqzd6aD/D+NZ7iS2OHGV9aQF+2vZrRt0Tkeqnoa3rHWobnCSfu5PQ9D9K5VZQw604tTuB3QOeRRXKWOuT2hCuTLH6E8iuhs9Rt75N0UgJ7juKdxFqiiimBzXiJwb2Mj/nnj9TWdBcPBIJI2wRWn4g02R2E8Ry69j0I9Kwo5Nw7gjgg9QaQzajghv8yRMY2/jjHb3HtVmLTolx8u4/7XNYkM7wuJEYqw6Gugsb1LxOMLIPvL/Ue1AEqQADpipRGB2pwp4FAhoSnbaUCnYpgN20hTPapMUjFV6kUAVZrcMOlZl3ZA54rUlvoEyN+T6Dmqct8G+7EPq3NIZz76ZOZD9mjZj/dA4/8ArVai0mbANzLHD/sg72/IVfaeWQYLnHoOBTMUrAMjs7OHkRNM3rKePyFTeY5wgIVc42oMD9KQCnRrmVB6sP50wOhooopiI5ohKhUiuV1nSngkM8K8/wAS/wB4f4111Q3Nus6EEc0AcLHIHAIPFTxSvE4dGKsOhFS6tpr2kpmiUlT99R39x71URwygg5B6GkM6fT9QS8TBwsq/eX19xV4GuPikaJg6MVZeQRWwNSmeNcBVJHJAoA2d6qMkgVXl1OCPIB3n25rIeR5D87s31NNAouFi9Lqsr8IoUe/NVXlkk++7H2pgFOxQAlKBzS015UhXdI6ovqxxQA8CnVXSaSbi3t5JAf4m+RfzPP5CrcOkXdxzNN5Y/uxDH6nn+VAiGWeOD/WOq56A9T+FPs/PmnRkt5AgIJd/l/Idf5VqWmj21rysahj1PUn8etXlRUGAAKLAAzgZ60UtFMAooooAq3lqs6HiuP1KxawlaRFPlE5YDt713VUb+xWdDxSA45HBGQRzWlDzEn0rNvbRtNlPB8kn/vj/AOtWhAwECknAA5J7UDJgKXFVxdrIcQI85/6ZjI/766VPFYahc9Slup7KN7fmeP0NAAzrGpd2VVHdjgVEt153FtDJP7qML/30f6ZrTtvDsKsJJQZXH8Up3H9en4VqR2kUfRaLCMGLTb65PzyLCv8AdiGT/wB9H/Cr9roFvCwdl3P/AH3O5vzNaoAHQYpaYEaW8cfRakoooAKKKKACiiigAooooAKKKKAKt1p0N0pDqCDVKPw1ZLtyhcJwquxYL9AeKKKAL8VlDEAAo4qcKB0AFFFAC0UUUAFFFFABRRRQAUUUUAFFFFAH/9k=", "dovetail": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBAUEBAYFBQUGBgYHCQ4JCQgICRINDQoOFRIWFhUSFBQXGiEcFxgfGRQUHScdHyIjJSUlFhwpLCgkKyEkJST/2wBDAQYGBgkICREJCREkGBQYJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCT/wAARCABXAIQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD6oooooAKKKZJLHEMySKg/2jii4D6KzbjxFplvw10rt6IN1Ztx42t04gtZHPqx2isZYinHdmsaM5bI6SiuIuPGGoy8RLDCPYZP61kXmsX9wCZruZh6BsD9K55Y+C2VzaODk92ei3GpWdoMz3UMf+8wrOg8YaNcX5so7xDIFDZPA5ry6/vREjMD857nrXPWM7PqMzM2SwHWuSeZzvojqhl8WtWfRasGAKkEHuKWvJNG8V6npBCpKZoh/wAs5Dn8j2ru9G8Z6fqmI3b7POeNj9/oa7aONp1NHozkq4ScNVqjoKKQMGAIIIPcUtdhyhRRRQAUUUUAYM3jGyjhMscNxIgYru2gDIOOe4/Gsq48dzuCLe1RPQsc1y63EljfXPlsGXzpAyt0Ybzwattax3CG5s+VH34j95Pp6ivIq4ir0Z6dOhT6ouTeJNUuutyVB7KMVTkmeY5kkdj7nNQoV7U8uPoK5HOUviZ0qEY7IUYHSlOAueCfSkVXf7qM34cVKtnM/Xan6mkkwuis7kjgAfrVG6mVASWJ+tbQ0sHh3ZvpxTv7IhHIRc+pFP2bYc6RwWoyyykiOKR/wrNsorqC4aSWIhTjkHOPrXpMukI38NU59HUdFFZuiWqxhwOHQetTgY5zUs2mFCSnyn9DVfc0TbZEwf51PK0VzJm7pPizUtJIXf58P9xz29jXdaN4t0/VwED+TN3jfg/hXle8cdqYXIIIyCPTtXTRxU6ei1Rz1cNCp5M9yByMjkUV5bo3ji/0wrHcN9pg/wBr7w/xrvdJ8S6dq8W6GdVYfeVjgj616tHFwqabM86rhp0/NGrRR1orqOc8fv2VdSvlUEBbqUHPrvOadb3EttIssTFSP881oeLdElsr+a/hBMUrl5AP4Sep+lYsUoIxmvIqwcZNM9OnJSjdHRQx2uqkyRjy5wMvGDgN7ip47JI+kYB/WuejleKQSRttZeQRXSadqSaiojkwlyBx6P8AT3rJJXLbaJVh9RUixAc4FSbCMgjBpwU5q0iLkewHnil8up1TNLsxVcouYrGD24qOS2U+9XwgpDHn6U+RC5jGnsQw4Wsq708MCCAR6YrppZbVDh5QT6LyaqPe26/6q3Un1k5/Ss5RRpGTOQOkXkz4tIJZR6Af1q7D4UueGvrmG1H93O9vyFbct/cSjBkKr2VeBVfrn19ay9nE09pIjj0vR7Tnypbt/WU7V/IVM146x+XAkcCf3YkAqLAB5/WmO2CTkYFUklsTvud74dyNEtMkklM8nnkmipdHTbpNmOn7lf5UV7VNWijypu8mF/ZLcIQVByK818Q6BJpMrXFupNsTllH/ACz9/p/KvVyM1n6hYLPGQVBBpVaamrMqnUcHdHk0MvTmrSPghlJBHII6ipte0J9ImM0Kk2xPI/55n/D+VZ6TZGP1ryakHB2Z6UJqaujrNK1lbwLb3LAT9Ff+/wD/AF61duO1cECSM5/+tU+la1qs7HMxa3AZd7AbiwPQnvj1pKpbcTp32O3LrGNzMAPU9KrS6tbR9H3n/ZrnnleU5d2Y/wC0c04MPWn7VsFTRqy6xK3Eaqg9Tyaqy3Es3+skZvbPH5VXDA96UMoGKm99x2sOx3ozkc4qMNgcHNNZwSKQx5bnrTAxHc01pVyFxyegHJP4VcttH1G8OVgMSn+KX5f061UYSk/dQpTUd2VGcDvUWXuH8uJGkkPRUGTXUWfg+LhrqV5j/dX5V/Tn9a6Cy0u3skCwQpGvooxXVDByfxM55YlL4SeyjMVnBGwwUjVSPoBRU1FeglbQ4WFIQCMGlopgZeo6ek8bAqCCOQRXm+uaLJo85kQE2rH/AL9n0+letsoYYNZOqaalxGysgYEYII61lVpKorM0p1HB3R5akowM1HoxmllaRDsthuAUH+LPPFXNa0aXRp9yBmtmPB/uH0NZuiyySym4UBIBuXZno+eSBXj1IODsz1KclJXRvjB6mjg1B56gZYgCrdtZ3t7j7PbOVP8AG3yr+ZpRg5aJBKSjq2NUgD6UNMB1IGf1ratPCUsnN1cEf7MQx+prdsfD9pZ4MUChv7x5b8zXXDCSfxaHNLExW2pyFtpl/eHMVswU/wAcnyj/ABP5VsWfhHcQ11Ozf7Mfyj8+v8q6pLVV7VMEC9q6oYWEfM55YibMyy0W2sx+5hSP1IHJ/HrWgluq9qloroSSMW7iBQOlLRRTEFFFFABRRRQAUjKGGDRRQBl6ho0N7G0cgBVhggiuUtfhmttePK2pStAc7IlUDAPqe598UUVE6cZ/Ei41JR+FnQWXhixsyDHApf8Avv8AM35mtWOzVe1FFUopaIltvcsLEq9qfjFFFMQUUUUAFFFFABRRRQAUUUUAf//Z"};
function projectDrawerModelPreviewSvg(kind) {
  // Fotos reais (15/11, Matt: "trocar esses ícones da standard e hardwood
  // dovetail"). Embutidas — arquivo novo em assets/ não sobe com o subir.bat.
  // Modelo com outro `preview` cai no desenho de sempre, logo abaixo.
  if (DRAWER_MODEL_FOTOS[arguments[0]]) return '<img src="' + DRAWER_MODEL_FOTOS[arguments[0]] + '" alt="" width="66" height="44" style="display:block;margin:9px auto;border-radius:4px;" />';
  const dove = kind === 'dovetail';
  const face = dove ? '#e9d6b0' : '#f3efe8';
  const topo = dove ? '#f4e7cc' : '#faf7f1';
  const traco = '#6b6358';
  let s = '<svg viewBox="0 0 44 62" width="44" height="62" aria-hidden="true">'
    + '<path d="M4 30 L28 30 L40 22 L16 22 Z" fill="' + topo + '" stroke="' + traco + '" stroke-width="1.2"/>'
    + '<path d="M8 28 L26 28 L35 23 L17 23 Z" fill="' + (dove ? '#d9c194' : '#e7e1d6') + '"/>'
    + '<path d="M4 30 L28 30 L28 44 L4 44 Z" fill="' + face + '" stroke="' + traco + '" stroke-width="1.2"/>'
    + '<path d="M28 30 L40 22 L40 36 L28 44 Z" fill="' + (dove ? '#dcc59a' : '#e9e4db') + '" stroke="' + traco + '" stroke-width="1.2"/>';
  if (dove) {
    // rabos de andorinha no canto da frente
    s += '<path d="M28 32 l3 -1 l0 3 l-3 0 Z M28 37 l3 -1 l0 3 l-3 0 Z M28 42 l3 -1 l0 2 l-3 0.5 Z" fill="#b8955e"/>';
  }
  return s + '</svg>';
}

// CONTA NO CAMPO DE MEDIDA (24/11, Matt: "se eu adicionar -10 ele deve fazer a
// conta, ou +35, independente da unidade"). Começa com + ou - = soma/subtrai do
// valor que estava no campo; também aceita conta inteira ("800-10", "31 1/2 + 3/4").
// Os números são lidos na unidade da tela (mm, cm, in com fração...). Devolve mm.
function projectDimInputMm(input, unit) {
  const txt = String((input && input.value) || '').trim().replace(/[−–]/g, '-');
  if (!/[+-]/.test(txt)) return parseDimensionInput(txt, unit);
  const partes = txt.split(/([+-])/).map((t) => t.trim());
  let total = null, sinal = 1;
  if (partes[0] === '') {
    // "+35" / "-10": parte do valor que já estava no campo
    total = parseDimensionInput(String(input.defaultValue || ''), unit);
    if (total === null || isNaN(total)) return null;
  }
  for (let i = 0; i < partes.length; i++) {
    const t = partes[i];
    if (t === '+') { sinal = 1; continue; }
    if (t === '-') { sinal = -sinal; continue; }
    if (t === '') continue;
    const v = parseDimensionInput(t, unit);
    if (v === null || isNaN(v)) return null;
    total = (total || 0) + sinal * v;
    sinal = 1;
  }
  return total === null || total <= 0 ? null : total;
}

function projectMovAberto() { try { return localStorage.getItem('legno_mov_aberto') === '1'; } catch (e) { return false; } }
document.addEventListener('toggle', (ev) => {
  const d = ev.target;
  if (!d || !d.classList || !d.classList.contains('po-proj-mov-details')) return;
  try { if (d.open) localStorage.setItem('legno_mov_aberto', '1'); else localStorage.removeItem('legno_mov_aberto'); } catch (e) { /* sem storage */ }
}, true);
function renderProjectConfigPanel() {
  const panel = document.getElementById('po-proj-config-panel');
  if (!panel) return;
  const slot = projectSlots.find((s) => s.id === selectedProjectSlotId);
  if (!slot) {
    // Nenhum módulo selecionado (clicou fora, ver attachProject3DEditDrag) —
    // pedido do usuário 2026-07-26: "quando clicar na tela quero que nao
    // apareca ennhum modulo nas configuracoes da direita e que eu possa
    // trocar as cores conforme os modelos de todos modulos inseridos de uma
    // vez so". Painel vira o troca-rápida-de-cor em massa (por papel de
    // cor/abas — mesmo padrão já validado na Composição, ver
    // renderCompositionSideColorPanel) em vez de só a dica vazia; escondido
    // via display:none até loadProjectColorRoleGroups() resolver (só aparece
    // se algum módulo tiver alguma peça com cor cadastrada).
    panel.innerHTML = `
      <p class="hint" id="po-proj-config-empty-hint">${I18n.t('project.select_module_hint')}</p>
      <div id="po-proj-side-color-panel" style="display:none;">
        <label>${I18n.t('project.side_color_label')}</label>
        <p class="hint">${I18n.t('project.side_color_hint')}</p>
        <div id="po-proj-side-color-tabs" class="po-comp-color-tabs"></div>
        <div id="po-proj-side-color-swatches" class="color-role-swatches"></div>
        <p id="po-proj-side-color-error" class="error" style="display:none;"></p>
      </div>
      <div id="po-proj-side-model-panel"></div>
    `;
    renderProjectSideColorPanel();
    renderProjectSideModelPanel();
    return;
  }
  const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
  const m = slot.module;

  // Pedido do usuário (3ª rodada, 2026-07-21): "não precisa botão menos e
  // mais. pode deixar mais próximo visualmente de cada variável" — tirou os
  // steppers (só o campo exato, editável por texto/Enter, como os outros
  // campos de medida do site) e label+input ficam colados, sem o
  // space-between que os separava (ver CSS .po-proj-config-dim-row).
  //
  // Pedido do usuário (2026-08-21, com print do painel): "quando tem opcoes
  // travas com sku deve ter um dropbox mostrando as SKU pra rapida escolha"
  // — eixo TRAVADO (m.width_locked/height_locked) com valores cadastrados
  // (module_dimension_presets, ver slot.widthPresetsLabeled/
  // heightPresetsLabeled preenchidos por insertProjectModuleDefault/restore/
  // duplicateProjectSlot) mostra um <select> com o rótulo/SKU de cada
  // opção (mesmo texto "label — medida" do dropdown de tamanho do opcional
  // aninhado, ver .po-optional-width-select em portal-01-core-catalogo.js)
  // em vez do campo de texto livre — eixo travado já só aceitava esses
  // valores mesmo (pickNearestPreset em updateProjectSlotDimension), só não
  // tinha como VER as opções sem arrastar a flecha até bater numa. Eixo sem
  // trava, ou travado mas sem preset cadastrado ainda (admin não populou),
  // continua no campo de texto de sempre.
  const dimRow = (axis, label) => {
    const fixasProf = axis === 'depth' ? moduleDepthTravada(m) : null;
    // uma profundidade só: mostra a medida, sem campo pra digitar
    if (fixasProf && fixasProf.length === 1 && Math.abs(fixasProf[0] - Number(slot.depth_mm)) < 0.6) {
      return `
        <div class="po-proj-config-dim-row">
          <label>${label}</label>
          <span class="po-proj-dim-value-wrap"><span>${formatDimension(Number(slot.depth_mm), unit)} 🔒</span></span>
        </div>
      `;
    }
    const isLockedAxis = (axis === 'width' && m.width_locked) || (axis === 'height' && m.height_locked) || !!fixasProf;
    const labeledPresets = axis === 'width' ? (slot.widthPresetsLabeled || [])
      : axis === 'height' ? (slot.heightPresetsLabeled || [])
      : (fixasProf || []).map((v) => ({ value_mm: v, label: null }));
    if (isLockedAxis && labeledPresets.length) {
      const currentMm = Number(slot[`${axis}_mm`]) || 0;
      // UMA opção por medida (29/10): a mesma altura aparece em vários SKUs
      // (WP189624, WP219624… todos 96") e o select mostrava o 1º rótulo —
      // "WP189624" num módulo de 21". Medida repetida em mais de um rótulo
      // sai só com o número.
      const porValor = new Map();
      labeledPresets.forEach((p) => {
        const v = Number(p.value_mm);
        const k = Math.round(v * 10);
        if (!porValor.has(k)) porValor.set(k, { value_mm: v, labels: [] });
        if (p.label) porValor.get(k).labels.push(p.label);
      });
      const unicos = Array.from(porValor.values());
      let bestIdx = 0, bestDiff = Infinity;
      unicos.forEach((p, i) => {
        const diff = Math.abs(p.value_mm - currentMm);
        if (diff < bestDiff) { bestDiff = diff; bestIdx = i; }
      });
      // Medida FORA DA LISTA (29/10, Pantry de 500 mm vindo da importação por
      // IA): antes o select marcava a opção mais próxima e escondia a medida
      // real — parecia 20 31/32" mas o módulo tinha 500 mm. Agora a medida
      // real aparece selecionada e marcada; escolher uma da lista corrige.
      const foraDaLista = bestDiff > 0.5;
      const options = (foraDaLista
        ? `<option value="${currentMm}" selected>⚠ ${formatDimension(currentMm, unit)} — fora da lista</option>`
        : '') + unicos.map((p, i) => `
        <option value="${p.value_mm}"${!foraDaLista && i === bestIdx ? ' selected' : ''}>${p.labels.length === 1 ? `${p.labels[0]} — ${formatDimension(p.value_mm, unit)}` : formatDimension(p.value_mm, unit)}</option>
      `).join('');
      return `
        <div class="po-proj-config-dim-row">
          <label>${label}</label>
          <span class="po-proj-dim-value-wrap">
            <select class="po-proj-dim-select" data-axis="${axis}">${options}</select>
          </span>
        </div>
      `;
    }
    return `
      <div class="po-proj-config-dim-row">
        <label>${label}</label>
        <span class="po-proj-dim-value-wrap">
          <input type="text" inputmode="decimal" class="po-proj-dim-input" data-axis="${axis}" value="${formatDimensionNumber(slot[`${axis}_mm`], unit)}" />
          <span class="po-proj-dim-unit">${unitAbbrev(unit)}</span>
        </span>
      </div>
    `;
  };

  const usedRoleIds = Array.from(collectUsedColorRoleIds(projectSlotEffectivePieces(slot)));
  const colorSections = usedRoleIds.map((roleId) => {
    const opts = projectSlotColorOptions(slot, roleId);
    if (!opts.length) return '';
    let roleName = (colorRolesCache.find((r) => r.id === roleId) || {}).name || '';
    // decoração: "Cor" em vez de "Decor — Principal" (25/12)
    if (slot.module && slot.module.is_decoration && usedRoleIds.length === 1) roleName = ({ pt: 'Cor', es: 'Color' })[((window.I18n && I18n.getLanguage && I18n.getLanguage()) || 'en').slice(0, 2)] || 'Color';
    // cabide: a escolha é o bloco "Cabide" (portal-78), não a cor (12/12, "deixa um só")
    if (typeof projectRodPapel === 'function' && projectRodPapel(roleName) && typeof projectRodBlock === 'function') return '';
    const selected = slot.colorsByRole ? slot.colorsByRole[roleId] : null;
    const swatches = opts.map((c) => `
      <div class="po-proj-color-swatch${selected && selected.id === c.id ? ' selected' : ''}" data-role-id="${roleId}" data-color-id="${c.id}" title="${c.name}">
        ${c.texture_url ? `<img src="${c.texture_url}" alt="${c.name}" />` : `<span style="background:${c.swatch_hex || '#ccc'};"></span>`}
      </div>
    `).join('');
    return `<div class="po-proj-color-role-group"><label>${I18n.role ? I18n.role(roleName) : roleName}</label><div class="po-proj-color-swatches">${swatches}</div></div>`;
  }).join('');

  // MODELO DE PORTA (migration 188) — acima das cores, cartões com desenho.
  // Só aparece se o módulo tem porta de abrir giro (Construtor) e existe mais
  // de um modelo cadastrado. Padrão = Flat (slot.doorModelId null).
  let doorModelBlock = '';
  if (typeof projectSlotHasFrenteTrocavel === 'function' ? projectSlotHasFrenteTrocavel(slot) : (typeof projectSlotHasPortaGiro === 'function' && projectSlotHasPortaGiro(slot))) {
    if (!projectDoorModelsCache) {
      ensureProjectDoorModels().then(() => { if (selectedProjectSlotId === slot.id) renderProjectConfigPanel(); });
    } else if (projectDoorModelsCache.length > 1) {
      const efetivo = projectSlotDoorModel(slot);
      // engenharia ainda não carregada = não dá pra saber o limite: carrega e redesenha
      const faltando = projectDoorModelsCache.filter((dm) => dm.child_module_id && dm.slug !== 'flat' && !doorModelExtrasCache[dm.child_module_id]);
      if (faltando.length) {
        Promise.all(faltando.map((dm) => loadDoorModelExtras(dm.child_module_id).catch(() => null)))
          .then(() => { if (selectedProjectSlotId === slot.id) renderProjectConfigPanel(); });
      }
      const cards = projectDoorModelsCache.filter((dm) => typeof doorModelServeNoSlot !== 'function' || doorModelServeNoSlot(slot, dm)).map((dm) => {
        const ehFlat = !dm.child_module_id || dm.slug === 'flat';
        const sel = efetivo ? efetivo.id === dm.id : ehFlat;
        // bloqueado: porta do módulo maior que o limite do modelo (ex.: vidro > 2600 mm)
        const bloq = (!ehFlat && !sel) ? slotDoorModelBlock(slot, dm) : null;
        const titulo = bloq
          ? I18n.t(bloq.eixo === 'h' ? 'project.door_model_blocked_h' : 'project.door_model_blocked_w', { mm: formatDimension(bloq.mm, unit) })
          : dm.name;
        // FLAT = dois cartões (15/11, Matt: "coloca direto flat vertical e flat
        // horizontal. mais fácil"): mesmo modelo, muda só o veio das frentes
        // do módulo (Pricing.applyVeioFrentes — vale pras frentes de gaveta).
        if (ehFlat) {
          const veioAtual = projectSlotFrontGrain(slot);
          return ['vertical', 'horizontal'].map((dir) => {
            const rot = I18n.t('project.door_flat_' + dir);
            return `<button type="button" class="po-proj-door-model-card${sel && veioAtual === dir ? ' selected' : ''}" data-door-model-id="" data-grain="${dir}" title="${rot}">
          ${frontGrainSvg(dir === 'horizontal')}
          <span>${rot}</span>
        </button>`;
          }).join('');
        }
        return `<button type="button" class="po-proj-door-model-card${sel ? ' selected' : ''}${bloq ? ' blocked' : ''}" data-door-model-id="${ehFlat ? '' : dm.id}" title="${titulo}"${bloq ? ' disabled' : ''}>
          ${projectDoorModelPreviewSvg(dm.preview || (ehFlat ? 'flat' : 'shaker'))}
          <span>${dm.name}</span>
        </button>`;
      }).join('');
      const limEf = efetivo ? doorModelLimits(efetivo) : null;
      const hintTrava = ((efetivo && slot._doorModelHeightLocked && limEf && isFinite(limEf.maxH))
        ? `<p class="hint po-proj-door-model-hint">${I18n.t('project.door_model_height_locked', { mm: formatDimension(limEf.maxH, unit) })}</p>` : '')
        + ((efetivo && slot._doorModelWidthLocked && limEf && isFinite(limEf.maxW))
        ? `<p class="hint po-proj-door-model-hint">${I18n.t('project.door_model_width_locked', { mm: formatDimension(limEf.maxW, unit) })}</p>` : '');
      const hintBloq = projectDoorModelsCache.some((dm) => dm.child_module_id && dm.slug !== 'flat' && !(efetivo && efetivo.id === dm.id) && slotDoorModelBlock(slot, dm))
        ? `<p class="hint po-proj-door-model-hint">${I18n.t('project.door_model_blocked_hint')}</p>` : '';
      doorModelBlock = `<div class="po-proj-config-door-models"><span class="po-proj-config-section-label">${I18n.t('project.door_model_label')}</span><div class="po-proj-door-model-cards">${cards}</div>${hintTrava}${hintBloq}</div>`;
    }
  }

  // MODELO DE GAVETA (migration 203) — logo abaixo do modelo de porta, mesmo
  // visual de cartões. Só aparece se o slot tem gaveta com caixote fabricado
  // (Construtor ou módulo pronto) e existe mais de um modelo cadastrado.
  // Padrão = Standard (slot.drawerModelId null).
  let drawerModelBlock = '';
  if (typeof projectSlotHasDrawerBody === 'function' && projectSlotHasDrawerBody(slot)) {
    if (!projectDrawerModelsCache) {
      ensureProjectDrawerModels().then(() => { if (selectedProjectSlotId === slot.id) renderProjectConfigPanel(); });
    } else if (projectDrawerModelsCache.length > 1) {
      const efetivoG = projectSlotDrawerModel(slot);
      const cardsG = projectDrawerModelsCache.map((gm) => {
        const ehPadrao = !gm.child_module_id;
        const sel = efetivoG ? efetivoG.id === gm.id : ehPadrao;
        return `<button type="button" class="po-proj-door-model-card po-proj-drawer-model-card${sel ? ' selected' : ''}" data-drawer-model-id="${ehPadrao ? '' : gm.id}" title="${gm.name}">
          ${projectDrawerModelPreviewSvg(gm.preview || (ehPadrao ? 'standard' : 'dovetail'))}
          <span>${gm.name}</span>
        </button>`;
      }).join('');
      const hintG = efetivoG ? `<p class="hint po-proj-door-model-hint">${I18n.t('project.drawer_model_hint')}</p>` : '';
      drawerModelBlock = `<div class="po-proj-config-door-models po-proj-config-drawer-models"><span class="po-proj-config-section-label">${I18n.t('project.drawer_model_label')}</span><div class="po-proj-door-model-cards">${cardsG}</div>${hintG}</div>`;
    }
  }

  // PUXADOR (2026-11-13) — abaixo do modelo de gaveta, mesmos cartões. Uma
  // escolha por puxador (a cor já vem junto) + posição padrão na porta e na
  // gaveta. Só aparece em módulo com porta/gaveta e com puxador cadastrado
  // (ERP > Itens comprados, grupo 'puxador').
  let handleBlock = '';
  if (typeof projectSlotHasHandleFront === 'function' && projectHandleModels().length && projectSlotHasHandleFront(slot)) {
    // SÓ A PORTA/FRENTE DO DUPLO CLIQUE (27/11, Matt: "dou 2 cliques na porta,
    // troco o posicionamento e ainda troca de todos"): com uma frente deste
    // módulo selecionada, o quadro do painel mostra e grava SÓ ela
    // (slot.handle.posPeca / porPeca). Sem peça = módulo inteiro, como antes.
    let pecaH = null;
    if (projectSelectedPiece && projectSelectedPiece.slotId === slot.id && typeof handleFrontKindById === 'function') {
      let pecasH = null;
      try { pecasH = projectSlotAllPiecesBeforeRemoval(slot); } catch (e) { pecasH = slot.pieces; }
      const kindH = handleFrontKindById(pecasH, projectSelectedPiece.pieceId);
      if (kindH) pecaH = { pid: projectSelectedPiece.pieceId, gaveta: kindH === 'drawer' };
    }
    const hPosPeca = (pecaH && slot.handle && slot.handle.posPeca && slot.handle.posPeca[pecaH.pid]) || null;
    const hPorPeca = (slot.handle && slot.handle.porPeca) || {};
    const hTemProprio = !!(pecaH && Object.prototype.hasOwnProperty.call(hPorPeca, pecaH.pid));
    const hSel = hTemProprio ? (hPorPeca[pecaH.pid] || '') : ((slot.handle && slot.handle.itemId) || '');
    const cardH = (m) => `<button type="button" class="po-proj-door-model-card po-proj-handle-card${(m ? m.item_id : '') === hSel ? ' selected' : ''}" data-handle-id="${m ? m.item_id : ''}" title="${m ? escapeHtmlCutlist(m.name) : I18n.t('project.handle_none')}" style="width:124px;background:#fff;color:#222;${(m ? m.item_id : '') === hSel ? 'border-color:var(--accent,#8a5a2b);box-shadow:0 0 0 2px var(--accent,#8a5a2b) inset;' : ''}">
          ${projectHandleCardVisual(m, 112)}
          <span>${m ? escapeHtmlCutlist(m.name) : I18n.t('project.handle_none')}</span>
        </button>`;
    const optH = (v, rot, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${rot}</option>`;
    const hpp = hPosPeca || {};
    const dp = hpp.doorPos || (slot.handle && slot.handle.doorPos) || 'auto', gp = hpp.drawerPos || (slot.handle && slot.handle.drawerPos) || 'center';
    const dor = hpp.doorOrient || (slot.handle && slot.handle.doorOrient) || 'auto', gor = hpp.drawerOrient || (slot.handle && slot.handle.drawerOrient) || 'auto';
    // 2 knobs na mesma frente de gaveta (15/11) — só aparece pra knob
    const hModSel = projectHandleModels().find((m) => m.item_id === hSel) || null;
    const hKnob = !!(hModSel && hModSel.tipo !== 'barra');
    const hAro = !!(hModSel && hModSel.formato === 'aro');   // Turim: na porta o padrão é deitado
    const gq = String((slot.handle && slot.handle.drawerQty) || '1');
    // POSIÇÃO / SENTIDO / QUANTIDADE EM DESENHOS (2026-11-15, Matt: "aqui
    // quero desenhos, bem intuitivo, talvez numa só tela"). Cada opção é um
    // botão com a portinha (ou a frente de gaveta) e o puxador desenhado onde
    // ele vai ficar. Um quadro só: porta à esquerda, gaveta à direita.
    const hBarra = !!(hModSel && hModSel.tipo === 'barra');
    const corH = '#8a5a2b';
    const portaEmPe = dor === 'vertical' || (dor !== 'horizontal' && !hAro);
    const gavetaEmPe = gor === 'vertical';
    // puxador num ponto (cx, cy) do desenho: barra = tracinho, knob = bolinha
    const marcaH = (cx, cy, emPe) => (hBarra
      ? (emPe ? `<line x1="${cx}" y1="${cy - 5}" x2="${cx}" y2="${cy + 5}" stroke="${corH}" stroke-width="2.6" stroke-linecap="round"/>`
        : `<line x1="${cx - 5}" y1="${cy}" x2="${cx + 5}" y2="${cy}" stroke="${corH}" stroke-width="2.6" stroke-linecap="round"/>`)
      : (hAro ? (emPe ? `<rect x="${cx - 2.5}" y="${cy - 4}" width="5" height="8" rx="1" fill="none" stroke="${corH}" stroke-width="1.6"/>`
        : `<rect x="${cx - 4}" y="${cy - 2.5}" width="8" height="5" rx="1" fill="none" stroke="${corH}" stroke-width="1.6"/>`)
        : `<circle cx="${cx}" cy="${cy}" r="2.6" fill="${corH}"/>`));
    const svgPorta = (dentro) => `<svg viewBox="0 0 30 42" width="30" height="42" aria-hidden="true"><rect x="1.5" y="1.5" width="27" height="39" rx="2" fill="#f7f4ee" stroke="#b9b1a3"/>${dentro}</svg>`;
    const svgGaveta = (dentro) => `<svg viewBox="0 0 48 24" width="48" height="24" aria-hidden="true"><rect x="1.5" y="1.5" width="45" height="21" rx="2" fill="#f7f4ee" stroke="#b9b1a3"/>${dentro}</svg>`;
    const btnH = (chave, valor, marcado, rotulo, desenho) => `<button type="button" class="po-proj-handle-opt${marcado ? ' selected' : ''}" data-handle-pos="${chave}" data-v="${valor}" title="${rotulo}" aria-label="${rotulo}" aria-pressed="${marcado ? 'true' : 'false'}">${desenho}</button>`;
    const pxPorta = portaEmPe ? 22 : 19;
    const yPorta = { top: portaEmPe ? 10 : 7, middle: 21, bottom: portaEmPe ? 32 : 35 };
    const posPorta = btnH('doorPos', 'auto', dp === 'auto', I18n.t('project.handle_pos_auto'), svgPorta(`<text x="15" y="25" text-anchor="middle" font-size="9" font-weight="700" fill="${corH}">auto</text>`))
      + ['top', 'middle', 'bottom'].map((v) => btnH('doorPos', v, dp === v, I18n.t('project.handle_pos_' + v), svgPorta(marcaH(pxPorta, yPorta[v], portaEmPe)))).join('')
      // CENTRAL (15/11): mesma altura, no meio da largura da porta
      + ['top', 'middle', 'bottom'].map((v) => btnH('doorPos', 'center_' + v, dp === 'center_' + v, I18n.t('project.handle_pos_center_' + v), svgPorta(marcaH(15, yPorta[v], portaEmPe)))).join('');
    const sentPorta = btnH('doorOrient', hAro ? 'vertical' : 'auto', portaEmPe, I18n.t('project.handle_orient_vertical'), svgPorta(marcaH(15, 21, true)))
      + btnH('doorOrient', hAro ? 'auto' : 'horizontal', !portaEmPe, I18n.t('project.handle_orient_horizontal'), svgPorta(marcaH(15, 21, false)));
    const yGav = { center: 12, top: gavetaEmPe ? 9 : 6 };
    const xsGav = (gq === '2' && hKnob) ? [13, 35] : [24];
    const posGaveta = ['center', 'top'].map((v) => btnH('drawerPos', v, gp === v, I18n.t('project.handle_pos_' + v), svgGaveta(xsGav.map((x) => marcaH(x, yGav[v], gavetaEmPe)).join('')))).join('');
    const sentGaveta = btnH('drawerOrient', 'auto', !gavetaEmPe, I18n.t('project.handle_orient_horizontal'), svgGaveta(marcaH(24, 12, false)))
      + btnH('drawerOrient', 'vertical', gavetaEmPe, I18n.t('project.handle_orient_vertical'), svgGaveta(marcaH(24, 12, true)));
    const qtdGaveta = hKnob ? btnH('drawerQty', '1', gq !== '2', I18n.t('project.handle_qty_1'), svgGaveta(marcaH(24, 12, gavetaEmPe)))
      + btnH('drawerQty', '2', gq === '2', I18n.t('project.handle_qty_2'), svgGaveta(marcaH(13, 12, gavetaEmPe) + marcaH(35, 12, gavetaEmPe))) : '';
    const linhaH = (rot, botoes) => `<div class="po-proj-handle-linha"><span class="hint">${rot}</span><div class="po-proj-handle-opts">${botoes}</div></div>`;
    const colPorta = `<div class="po-proj-handle-col"><strong>${I18n.t('project.handle_group_door')}</strong>
          ${linhaH(I18n.t('project.handle_row_pos'), posPorta)}
          ${linhaH(I18n.t('project.handle_row_orient'), sentPorta)}
        </div>`;
    const colGaveta = `<div class="po-proj-handle-col"><strong>${I18n.t('project.handle_group_drawer')}</strong>
          ${linhaH(I18n.t('project.handle_row_pos'), posGaveta)}
          ${linhaH(I18n.t('project.handle_row_orient'), sentGaveta)}
          ${(qtdGaveta && !pecaH) ? linhaH(I18n.t('project.handle_row_qty'), qtdGaveta) : ''}
        </div>`;
    const posH = hSel ? `<div class="po-proj-handle-quadro">${pecaH ? (pecaH.gaveta ? colGaveta : colPorta) : (colPorta + colGaveta)}</div>` : '';
    const faixaPeca = pecaH ? `<div class="po-proj-handle-so-peca" style="display:flex;align-items:center;gap:8px;margin:6px 0;padding:6px 8px;border-radius:6px;background:#eef4ff;border:1px solid #9bb8ef;color:#1d3f80;font-size:12px">
        <span style="flex:1">${I18n.t(pecaH.gaveta ? 'project.handle_only_this_drawer' : 'project.handle_only_this_door')}</span>
        ${(hPosPeca || hTemProprio) ? `<button type="button" class="secondary po-proj-handle-peca-reset" style="padding:2px 8px;font-size:12px;color:#1d3f80">↺ ${I18n.t('project.piece_handle_same')}</button>` : ''}
      </div>` : '';
    // RECOLHIDO (14/11, Matt: "quero os modelos de puxador ocultos e ao clicar
    // abrem as opções"): fechado mostra só o escolhido (foto + nome); clicar
    // abre os cartões com as fotos reais. Escolher fecha de novo.
    const mSel = projectHandleModels().find((m) => m.item_id === hSel) || null;
    const resumoH = `<summary class="po-proj-handle-summary" style="cursor:pointer;display:flex;align-items:center;gap:10px;padding:6px 8px;border:2px solid var(--border,#ddd);border-radius:6px;background:#fff;list-style:none">
        ${mSel ? projectHandleCardVisual(mSel, 44) : ''}
        <span style="flex:1;font-size:12px">${mSel ? escapeHtmlCutlist(mSel.name) : I18n.t('project.handle_none')}</span>
        <span class="hint" style="white-space:nowrap">${I18n.t('project.handle_change')} ▾</span>
      </summary>`;
    handleBlock = `<div class="po-proj-config-door-models po-proj-config-handles"><span class="po-proj-config-section-label">${I18n.t('project.handle_label')}</span>${faixaPeca}<details class="po-proj-handle-details" style="margin-top:6px">${resumoH}<div class="po-proj-handle-grupos">${projectHandleGroupsHtml(cardH, cardH(null))}</div></details>${posH}<button type="button" class="secondary po-proj-handle-all" style="margin-top:8px">${I18n.t('project.handle_apply_all')}</button></div>`;
  }

  const depthLabel = Number(slot.z_order || 0) > 0
    ? I18n.t('project.config_depth_value_front', { n: slot.z_order })
    : I18n.t('project.config_depth_value_back');

  // Dropdown de referência/SKU (mesmo catálogo da vitrine "New Quote", ver
  // moduleSkuPresetsByModuleId/skuOptionLabel em portal-01-core-catalogo.js)
  // — só aparece se este módulo tem pelo menos 1 referência cadastrada.
  // Pré-seleciona a referência que já bate com a medida atual do slot
  // (findMatchingSkuReference), senão fica em "Selecionar..." sem aplicar
  // nada sozinho.
  const skuOptions = (typeof moduleSkuPresetsByModuleId !== 'undefined' ? moduleSkuPresetsByModuleId[m.id] : null) || [];
  const currentSkuRef = skuOptions.length ? findMatchingSkuReference(m.id, slot.width_mm, slot.height_mm) : null;
  const skuBlock = skuOptions.length ? `
    <div class="po-proj-config-dim-row po-proj-config-sku-row">
      <label>${I18n.t('step1.sku_label')}</label>
      <select class="po-proj-config-sku-select">
        <option value="">${I18n.t('step1.sku_placeholder')}</option>
        ${skuOptions.map((s) => `<option value="${s.reference}"${s.reference === currentSkuRef ? ' selected' : ''}>${skuOptionLabelForUnit(s, unit)}</option>`).join('')}
      </select>
    </div>
  ` : '';

  // "Movimentação/Rotação fina" (2026-08-23, pedido do Matt com print do
  // Promob de referência — ver comentário grande em cima de
  // nudgeProjectWallSlot pro porquê dos eixos reais vs. finos por tipo).
  // Reformulado na mesma data (2ª rodada, o Matt: "o dimencionamento esta so
  // num sentido... sao os 3 sentidos. rotacao nos 3 sentidos tambem. e ta
  // muito proximo da configuracao de cima, sem cabecalho, ta baguncado
  // jogado") — os dois tipos agora mostram os 3 eixos de movimento E os 3 de
  // rotação, sempre (mesmos botões/rótulos X/Y/Z pros dois tipos, só o que
  // cada eixo FAZ por baixo muda — ver nudgeProjectWallSlot(Rotation)/
  // nudgeProjectFloorSlot(Rotation) acima), dentro de um cartão com
  // cabeçalho próprio e separado visualmente do bloco de medidas acima
  // (.po-proj-config-move no CSS: borda + fundo leve + margem de respiro).
  const isFloor = isFloorSlot(slot);
  const positionRow = !isFloor ? `
    <div class="po-proj-config-pos" title="${I18n.t('project.config_position_value', { x: formatDimension(slot.x_mm, unit), y: formatDimension(slot.floor_height_mm, unit) })}">
      <span class="po-proj-config-pos-tit">${I18n.t('project.config_position_label')}</span>
      <span class="po-proj-config-pos-v"><em>${I18n.t('project.position_left_label')}</em><b>${formatDimension(slot.x_mm, unit)}</b></span>
      <span class="po-proj-config-pos-v"><em>${I18n.t('project.position_floor_label')}</em><b>${formatDimension(slot.floor_height_mm, unit)}</b></span>
    </div>
  ` : '';

  // Uma linha [rótulo do eixo] [−] [+] — mesmo layout pros 3 eixos de
  // movimento (data-move) e pros 3 de rotação (data-rotate), só troca o
  // atributo/ícone. `axis` vira o 1º char do data-attr; o handler do clique
  // (abaixo) lê o resto como o sinal do passo (Number("-1")/Number("1")).
  const axisRow = (attr, axis, labelKey, iconMinus, iconPlus) => `
    <div class="po-proj-move-axis-row">
      <span class="po-proj-move-axis-label">${I18n.t(labelKey)}</span>
      <button type="button" class="secondary po-proj-move-btn" data-${attr}="${axis}-1" title="-">${iconMinus}</button>
      <button type="button" class="secondary po-proj-move-btn" data-${attr}="${axis}1" title="+">${iconPlus}</button>
    </div>
  `;
  const moveAxesBlock = axisRow('move', 'x', 'project.move_axis_x', '◀', '▶')
    + axisRow('move', 'y', 'project.move_axis_y', '▼', '▲')
    + axisRow('move', 'z', 'project.move_axis_z', '◀', '▶');
  const rotateAxesBlock = axisRow('rotate', 'x', 'project.move_axis_x', '⟲', '⟳')
    + axisRow('rotate', 'y', 'project.move_axis_y', '⟲', '⟳')
    + axisRow('rotate', 'z', 'project.move_axis_z', '⟲', '⟳');
  // Aviso curto: quais eixos têm colisão de verdade (real, igual arrastar)
  // e quais são só ajuste visual fino (sem checagem nenhuma) — pra não
  // parecer bug quando um eixo "não trava em nada".
  const moveHint = isFloor ? I18n.t('project.move_hint_floor') : I18n.t('project.move_hint_wall');
  const moveBlock = `
    <div class="po-proj-config-move">
      <div class="po-proj-move-section">
        <div class="po-proj-move-section-header">
          <span class="po-proj-config-section-label">${I18n.t('project.move_section_label')}</span>
          <span class="po-proj-move-step-inline">
            <input type="text" inputmode="decimal" class="po-proj-move-step-input" value="${formatDimensionNumber(projectMoveStepMm, unit)}" />
            <span class="po-proj-dim-unit">${unitAbbrev(unit)}</span>
          </span>
        </div>
        <div class="po-proj-move-pad">${moveAxesBlock}</div>
      </div>
      <div class="po-proj-move-section po-proj-move-section-rotate">
        <div class="po-proj-move-section-header">
          <span class="po-proj-config-section-label">${I18n.t('project.move_rotate_section_label')}</span>
          <span class="po-proj-move-step-inline">
            <input type="text" inputmode="decimal" class="po-proj-move-rotate-step-input" value="${projectMoveRotateStepDeg}" />
            <span class="po-proj-dim-unit">°</span>
          </span>
        </div>
        <div class="po-proj-move-pad">${rotateAxesBlock}</div>
      </div>
      <p class="hint po-proj-move-hint">${moveHint}</p>
    </div>
  `;

  // "Posição no ambiente" — ver comentário grande em cima de
  // setProjectSlotPositionFromSide (function declaration) pro porquê de
  // cada eixo/lado. posField gera 1 campo editável com rótulo embaixo;
  // posAxisRow junta os campos de um eixo numa linha só (2 campos nos eixos
  // reais, 1 campo só no Z de parede — fino, sem "parede oposta").
  // Visual refeito em 29/11 (Matt: "botão de centralizar ... melhora
  // visualmente"): cada eixo é uma régua — chip colorido do eixo (X vermelho,
  // Y verde, Z azul, igual a convenção 3D) | lado A | traço com o móvel no
  // meio | lado B | botão CENTRALIZAR (põe o móvel no meio do espaço livre
  // daquele eixo: lado A = lado B). Z de parede tem 1 campo só, sem botão.
  const posField = (axisKey, side, mm, label) => `
    <span class="po-proj-position-field po-pos-${side}">
      <label>${label}</label>
      <span class="po-pos-inbox">
        <input type="text" inputmode="decimal" class="po-proj-position-input" data-pos-axis="${axisKey}" data-pos-side="${side}" value="${formatDimensionNumber(mm, unit)}" />
        <span class="po-proj-dim-unit">${unitAbbrev(unit)}</span>
      </span>
    </span>
  `;
  const posCenterBtn = (axisKey, near, far) => {
    // a conta (varre o eixo com a colisão 3D) roda só no CLIQUE, não a cada redesenho do painel
    return `<button type="button" class="po-pos-center" data-pos-center="${axisKey}" data-near="${near}" data-far="${far}"
      title="${I18n.t('project.position_center', { axis: axisKey.toUpperCase() })}" aria-label="${I18n.t('project.position_center', { axis: axisKey.toUpperCase() })}">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v16"/><path d="M3 12h6"/><path d="M6 9l3 3-3 3"/><path d="M21 12h-6"/><path d="M18 9l-3 3 3 3"/></svg>
    </button>`;
  };
  const posAxisRow = (axisLabel, near, far, fieldsHtml) => `
    <div class="po-proj-position-axis po-pos-ax-${axisLabel.toLowerCase()}${far == null ? ' po-pos-single' : ''}">
      <span class="po-proj-position-axis-label">${axisLabel}</span>
      ${fieldsHtml}
      ${far == null ? '<span class="po-pos-center-vago"></span>' : posCenterBtn(axisLabel.toLowerCase(), near, far)}
    </div>
  `;
  const posPar = (ax, near, far, lNear, lFar) => posAxisRow(ax, near, far,
    posField(ax.toLowerCase(), 'near', near, lNear) + '<span class="po-pos-trilho" aria-hidden="true"><i></i></span>' + posField(ax.toLowerCase(), 'far', far, lFar));
  let positionAxesHtml;
  if (isFloor) {
    const fb = projectFloorRoomBoundsMm(slot);
    const xNear = Number(slot.floor_x_mm || 0) - fb.xMin;
    const xFar = fb.xMax - Number(slot.floor_x_mm || 0);
    const zNear = Number(slot.floor_z_mm || 0) - fb.zMin;
    const zFar = fb.zMax - Number(slot.floor_z_mm || 0);
    const maxY = Math.max(projectSlotCeilingMm(slot), 0);   // topo pode passar do teto (05/12)
    const yNear = Number(slot.fineOffsetYMm || 0);
    positionAxesHtml = posPar('X', xNear, xFar, I18n.t('project.position_left_label'), I18n.t('project.position_right_label'))
      + posPar('Z', zNear, zFar, I18n.t('project.position_front_label'), I18n.t('project.position_back_label'))
      + posPar('Y', yNear, maxY - yNear, I18n.t('project.position_floor_label'), I18n.t('project.position_ceiling_label'));
  } else {
    const xb = projectWallSlotXBoundsMm(slot);
    const xNear = Number(slot.x_mm || 0) - xb.min;
    const xFar = xb.max - Number(slot.x_mm || 0);
    const maxY = projectSlotMaxFloorHeightMm(slot.height_mm, slot.module, slot);
    const yNear = Number(slot.floor_height_mm || 0);
    positionAxesHtml = posPar('X', xNear, xFar, I18n.t('project.position_left_label'), I18n.t('project.position_right_label'))
      + posPar('Y', yNear, maxY - yNear, I18n.t('project.position_floor_label'), I18n.t('project.position_ceiling_label'))
      + posAxisRow('Z', Number(slot.fineOffsetZMm || 0), null, posField('z', 'near', Number(slot.fineOffsetZMm || 0), I18n.t('project.position_wall_label')));
  }
  const positionBlock = `
    <div class="po-proj-config-position">
      <span class="po-proj-config-section-label">${I18n.t('project.position_section_label')}</span>
      ${positionAxesHtml}
      <p class="hint po-proj-move-hint">${isFloor ? I18n.t('project.position_hint_floor') : I18n.t('project.position_hint_wall')}</p>
    </div>
  `;

  // MEDIDAS DAS PEÇAS (2026-10-06, Matt: "como eu altero as alturas no
  // portal? não no ERP, mas no projeto" — torre de forno). Peça com
  // "cliente pode configurar as medidas" (client_dimension_configurable,
  // migration 036) só tinha campo no Passo 2 do New Quote; no Projetos não
  // havia onde mexer. Um campo por eixo que tem faixa mín/máx cadastrada;
  // grava em slot.dimOverrides (mesmo mapa que preço/3D/pedido já leem) e o
  // ↺ apaga o override (volta pra fórmula). Valor mostrado = medida
  // RESOLVIDA hoje (resolvePiecesForViewer), não o padrão do cadastro.
  // CANTO 45° (2026-11-14, Matt: "coloca só quando selecionado o módulo a
  // cota de cada lateral na unidade de medida selecionada"): módulo com chapa
  // chanfrada mostra, no painel do selecionado, quanto mede cada lateral (é
  // o que encosta nos gabinetes vizinhos) e a porta. Lidas das peças já
  // resolvidas — o mesmo número que vai pro corte.
  let canto45Block = '';
  try {
    const c45 = projectCanto45Info(slot);
    if (c45) {
      const linha45 = (rot, mm) => (mm > 0 ? `<div class="po-proj-config-dim-row"><label>${rot}</label><span class="po-proj-dim-value-wrap"><strong>${formatDimensionNumber(mm, unit)}</strong><span class="po-proj-dim-unit">${unitAbbrev(unit)}</span></span></div>` : '');
      // PORTA editável (2026-11-15): digitar aqui = mesma coisa que arrastar a
      // seta da porta no 3D. Muda o corte do canto: as laterais encurtam ou
      // alongam, o tamanho do módulo e os fundos ficam.
      const linhaPorta = c45.portaMm > 0 ? `<div class="po-proj-config-dim-row"><label>${I18n.t('project.canto45_porta')}</label><span class="po-proj-dim-value-wrap">
          <input type="text" inputmode="decimal" class="po-proj-canto45-porta-input" value="${formatDimensionNumber(c45.portaMm, unit)}" title="${formatDimensionNumber(c45.portaMinMm, unit)} – ${formatDimensionNumber(c45.portaMaxMm, unit)} ${unitAbbrev(unit)}" />
          <span class="po-proj-dim-unit">${unitAbbrev(unit)}</span>
          ${c45.temAjuste ? `<button type="button" class="secondary po-proj-canto45-reset" title="${I18n.t('project.canto45_reset')}">↺</button>` : ''}
        </span></div>` : '';
      const linhas45 = linha45(I18n.t('project.canto45_lat_direita'), c45.latDirMm)
        + linha45(I18n.t('project.canto45_lat_frente'), c45.latFreMm)
        + linhaPorta;
      if (linhas45) canto45Block = `<div class="po-proj-config-dims po-proj-config-canto45"><span class="po-proj-config-section-label">${I18n.t('project.canto45_label')}</span>${linhas45}<p class="hint" style="margin:4px 0 0">${I18n.t('project.canto45_hint')}</p></div>`;
    }
  } catch (e) { canto45Block = ''; }
  // CANTO 90° (2026-11-15, Matt: "quero poder editar a profundidade de cada
  // lateral também"): profundidade de cada asa, digitada aqui.
  let canto90Block = '';
  try {
    const c90 = projectCanto90Info(slot);
    if (c90) {
      const linha90 = (lado, rot, mm, faixa) => `<div class="po-proj-config-dim-row"><label>${rot}</label><span class="po-proj-dim-value-wrap">
          <input type="text" inputmode="decimal" class="po-proj-canto45-porta-input po-proj-canto90-asa-input" data-asa="${lado}" value="${formatDimensionNumber(mm, unit)}" title="${formatDimensionNumber(faixa.min, unit)} – ${formatDimensionNumber(faixa.max, unit)} ${unitAbbrev(unit)}" />
          <span class="po-proj-dim-unit">${unitAbbrev(unit)}</span></span></div>`;
      canto90Block = `<div class="po-proj-config-dims po-proj-config-canto45"><span class="po-proj-config-section-label">${I18n.t('project.canto90_label')}</span>`
        + linha90('a', I18n.t(c90.espelhado ? 'project.canto90_lat_esquerda' : 'project.canto90_lat_direita'), c90.asaAMm, c90.faixaA)
        + linha90('b', I18n.t(c90.espelhado ? 'project.canto90_lat_frente_dir' : 'project.canto90_lat_frente'), c90.asaBMm, c90.faixaB)
        + (c90.temCabide && c90.faixaCab ? linha90('cab', I18n.t('project.canto90_cabide'), c90.cabideMm, c90.faixaCab) : '')
        + (c90.temPrateleiras ? `<button type="button" class="secondary po-proj-canto90-prat" style="margin-top:6px;width:100%">✎ ${I18n.t('project.canto90_shelves')}</button>` : '')
        + (c90.temAjuste ? `<button type="button" class="secondary po-proj-canto90-reset" style="margin-top:4px">↺ ${I18n.t('project.canto90_reset')}</button>` : '')
        + `<p class="hint" style="margin:4px 0 0">${I18n.t((c90.semPorta || c90.temPrateleiras) ? 'project.canto90_hint_closet' : 'project.canto90_hint')}</p></div>`;
    }
  } catch (e) { canto90Block = ''; }

  // QUANTIDADE DE PRATELEIRAS do cadastro (2026-11-15, Matt, cantos 45°/90°:
  // "com opções de mais prateleiras"). Peça de catálogo com "cliente escolhe a
  // quantidade" (quantity_configurable) só tinha campo no New Quote; aqui vira
  // um − n + no painel do módulo. Todas as linhas de PRATELEIRA do módulo
  // andam juntas num botão só (no canto 90° são duas, uma por asa, e têm que
  // ter a mesma quantidade pra se encaixarem); o resto ganha um botão por peça.
  let shelfQtyBlock = '';
  try {
    const grupos = projectSlotQtyGroups(slot);
    if (grupos.length) {
      const linhasQ = grupos.map((gq, i) => `<div class="po-proj-config-dim-row"><label>${gq.prateleira ? I18n.t('project.shelf_qty_label') : escapeHtmlCutlist(gq.nome)}</label>
          <span class="po-proj-dim-value-wrap po-proj-qty-stepper" data-qty-grupo="${i}">
            <button type="button" class="secondary po-proj-qty-btn" data-d="-1"${gq.valor <= gq.min ? ' disabled' : ''}>−</button>
            <strong style="min-width:22px;text-align:center;display:inline-block">${gq.valor}</strong>
            <button type="button" class="secondary po-proj-qty-btn" data-d="1"${gq.valor >= gq.max ? ' disabled' : ''}>+</button>
          </span></div>`).join('');
      shelfQtyBlock = `<div class="po-proj-config-dims po-proj-config-qty">${linhasQ}</div>`;
    }
  } catch (e) { shelfQtyBlock = ''; }

  let pieceDimsBlock = '';
  try {
    const effPieces = projectSlotEffectivePieces(slot);
    const cfgPieces = collectDimConfigurablePieces(effPieces);
    if (cfgPieces.length) {
      const resolvedById = {};
      const walk = (parts) => (parts || []).forEach((pt) => {
        if (pt.piece_id && !resolvedById[pt.piece_id]) resolvedById[pt.piece_id] = pt;
        walk(pt.child_pieces);
      });
      try {
        walk(resolvePiecesForViewer(effPieces, { W: Number(slot.width_mm), H: Number(slot.height_mm), D: Number(slot.depth_mm) },
          slot.colorsByRole || {}, slot.shelfQuantities || {}, slot.dimOverrides || {}, slot.pieceColorOverrides || {}));
      } catch (e) { /* sem valor resolvido, mostra o padrão */ }
      const axes = [['width', I18n.t('step1.filter_width')], ['height', I18n.t('step1.filter_height')], ['depth', I18n.t('step1.filter_depth')]];
      const rows = [];
      cfgPieces.forEach((p) => {
        const name = p.reference || p.module_name || I18n.t('step2.piece_fallback');
        axes.forEach(([axis, label]) => {
          const minMm = p[`${axis}_min_mm`], maxMm = p[`${axis}_max_mm`];
          if (minMm === null || minMm === undefined || maxMm === null || maxMm === undefined) return;
          const ov = slot.dimOverrides && slot.dimOverrides[p.id];
          const hasOv = !!(ov && ov[`${axis}_mm`] !== undefined && ov[`${axis}_mm`] !== null);
          const rp = resolvedById[p.id];
          const cur = hasOv ? ov[`${axis}_mm`] : (rp ? rp[`${axis}_mm`] : p[`${axis}_default_mm`]);
          rows.push(`
            <div class="po-proj-config-dim-row">
              <label>${name} · ${label}</label>
              <span class="po-proj-dim-value-wrap">
                <input type="text" inputmode="decimal" class="po-proj-piece-dim-input" data-piece-id="${p.id}" data-axis="${axis}" data-min="${minMm}" data-max="${maxMm}" value="${formatDimensionNumber(cur, unit)}" />
                <span class="po-proj-dim-unit">${unitAbbrev(unit)}</span>
                ${hasOv ? `<button type="button" class="secondary po-proj-piece-dim-reset" data-piece-id="${p.id}" data-axis="${axis}" title="${I18n.t('project.piece_dims_reset')}">↺</button>` : ''}
              </span>
            </div>`);
        });
      });
      if (rows.length) {
        pieceDimsBlock = `<div class="po-proj-config-dims po-proj-config-piece-dims"><span class="po-proj-config-section-label">${I18n.t('project.piece_dims_label')}</span>${rows.join('')}</div>`;
      }
    }
  } catch (e) { pieceDimsBlock = ''; }

  panel.innerHTML = `
    <h3>${slot.module.name}</h3>
    ${projectSelectedPieceDimsBlock(slot, unit)}
    <div class="po-proj-config-medidas">
    ${skuBlock}
    <div class="po-proj-config-dims">
      ${dimRow('width', I18n.t('step1.filter_width'))}
      ${dimRow('height', I18n.t('step1.filter_height'))}
      ${dimRow('depth', I18n.t('step1.filter_depth'))}
    </div>
    </div>
    ${canto45Block}
    ${canto90Block}
    ${shelfQtyBlock}
    ${pieceDimsBlock}
    ${positionRow}
    ${doorModelBlock}
    ${projectDoorSideBlock(slot)}
    ${drawerModelBlock}
    ${doorModelBlock ? '' : frontGrainBlock(slot)}
    ${handleBlock}
    ${typeof projectRodBlock === 'function' ? projectRodBlock(slot) : ''}
    ${typeof projectPushBlock === 'function' ? projectPushBlock(slot) : ''}
    ${colorSections ? `<div class="po-proj-config-colors"><span class="po-proj-config-section-label">${I18n.t('project.config_color_label')}</span>${colorSections}</div>` : ''}
    <!-- 05/12 (Matt: "deixa toda essa parte oculta pra ser expandida num botão
         de movimento"): Movimentação, Rotação e Posição no ambiente ficam
         dentro de um botão só, fechado por padrão (lembra se a pessoa abriu). -->
    <details class="po-proj-mov-details"${projectMovAberto() ? ' open' : ''}>
      <summary class="po-proj-mov-summary">${I18n.t('project.move_section')}</summary>
      ${moveBlock}
      ${positionBlock}
    </details>
    <!-- 27/11 (Matt: "essa parte pode ocultar toda, isso tem ferramenta pra
         compensar"): camada, preço, volume/peso e os botões Editar / Duplicar /
         Remover ficam ESCONDIDOS — a barra de ferramentas já faz isso. Ficam no
         DOM porque os listeners logo abaixo procuram estes ids. -->
    <div class="po-proj-config-rodape" style="display:none;">
    <div class="po-proj-config-row"><span>${I18n.t('project.config_depth_label')}</span><span>${depthLabel}</span></div>
    <div class="po-proj-config-row"><span>${I18n.t('project.config_price_label')}</span><span>${formatMoney(isSellerAccount() ? getDisplayPrice((slot.result && slot.result.total) || 0) : (slot.result && slot.result.total) || 0)}</span></div>
    <div class="po-proj-config-row hint"><span>${I18n.t('volume_weight.label')}</span><span>${formatVolumeWeight((slot.result && slot.result.breakdown) || [], undefined, slot.colorsByRole)}</span></div>
    <button type="button" class="secondary" id="po-proj-config-edit-btn">${I18n.t('project.config_edit_btn')}</button>
    <button type="button" class="secondary" id="po-proj-config-duplicate-btn" title="${I18n.t('project.duplicate_title')}">${I18n.t('project.duplicate_btn')}</button>
    <button type="button" class="secondary po-proj-config-remove-btn" id="po-proj-config-remove-btn">${I18n.t('project.config_remove_btn')}</button>
    </div>
  `;

  // Medidas da porta/frente selecionada (duplo clique) — ver projectSelectedPieceDimsBlock
  panel.querySelectorAll('.po-proj-selpiece-input').forEach((input) => {
    input.addEventListener('change', () => {
      const unit2 = (document.getElementById('po-unit-select') || {}).value || 'mm';
      const mm = projectDimInputMm(input, unit2);
      if (mm !== null && !isNaN(mm) && mm > 0) setSelectedProjectPieceSize(input.dataset.eixo, mm);
      else renderProjectConfigPanel();
    });
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); } });
  });
  panel.querySelectorAll('.po-proj-dim-input').forEach((input) => {
    input.addEventListener('change', () => {
      const unit2 = (document.getElementById('po-unit-select') || {}).value || 'mm';
      const mm = projectDimInputMm(input, unit2);
      if (mm !== null && !isNaN(mm)) updateProjectSlotDimension(slot, input.dataset.axis, mm);
      else renderProjectConfigPanel();
    });
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); } });
  });
  // Quantidade de prateleiras / peças do cadastro (ver shelfQtyBlock acima).
  panel.querySelectorAll('.po-proj-qty-stepper').forEach((wrapQ) => {
    wrapQ.querySelectorAll('.po-proj-qty-btn').forEach((btn) => btn.addEventListener('click', () => {
      const gq = projectSlotQtyGroups(slot)[Number(wrapQ.dataset.qtyGrupo)];
      if (gq) setProjectSlotPieceQty(slot, gq.ids, Math.min(gq.max, Math.max(gq.min, gq.valor + Number(btn.dataset.d))));
    }));
  });
  // Canto 45°: porta digitada / voltar ao padrão (ver canto45Block acima).
  panel.querySelectorAll('.po-proj-canto90-asa-input').forEach((input) => {
    input.addEventListener('change', () => {
      const unit2 = (document.getElementById('po-unit-select') || {}).value || 'mm';
      const mm = projectDimInputMm(input, unit2);
      if (mm !== null && !isNaN(mm) && mm > 0) {
        pushProjectUndoState();
        setProjectSlotCanto90Asa(slot, input.dataset.asa, mm);
      } else renderProjectConfigPanel();
    });
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); } });
  });
  panel.querySelectorAll('.po-proj-canto90-prat').forEach((btn) => {
    btn.addEventListener('click', () => { if (typeof openProjectModuleBuilder === 'function') openProjectModuleBuilder(slot.id); });
  });
  panel.querySelectorAll('.po-proj-canto90-reset').forEach((btn) => {
    btn.addEventListener('click', () => { pushProjectUndoState(); setProjectSlotCanto90Asa(slot, null, null); });
  });
  panel.querySelectorAll('.po-proj-canto45-porta-input:not(.po-proj-canto90-asa-input)').forEach((input) => {
    input.addEventListener('change', () => {
      const unit2 = (document.getElementById('po-unit-select') || {}).value || 'mm';
      const mm = projectDimInputMm(input, unit2);
      const c45 = projectCanto45Info(slot);
      if (c45 && mm !== null && !isNaN(mm) && mm > 0) {
        pushProjectUndoState();
        setProjectSlotCanto45Corte(slot, Pricing.canto45CorteDaPorta(mm, c45.eMm));
      } else renderProjectConfigPanel();
    });
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); } });
  });
  panel.querySelectorAll('.po-proj-canto45-reset').forEach((btn) => {
    btn.addEventListener('click', () => { pushProjectUndoState(); setProjectSlotCanto45Corte(slot, null); });
  });
  // Medidas das peças (ver pieceDimsBlock acima).
  const applyPieceDim = (pieceId, axis, mmOrNull) => {
    slot.dimOverrides = { ...(slot.dimOverrides || {}) };
    const cur = { ...(slot.dimOverrides[pieceId] || {}) };
    if (mmOrNull === null) delete cur[`${axis}_mm`]; else cur[`${axis}_mm`] = mmOrNull;
    if (Object.keys(cur).length) slot.dimOverrides[pieceId] = cur; else delete slot.dimOverrides[pieceId];
    recomputeProjectSlotPricing(slot);
    renderProjectCanvas();
    renderProjectConfigPanel();
    markProjectDirty();
  };
  panel.querySelectorAll('.po-proj-piece-dim-input').forEach((input) => {
    input.addEventListener('change', () => {
      const unit2 = (document.getElementById('po-unit-select') || {}).value || 'mm';
      const mm = projectDimInputMm(input, unit2);
      if (mm === null || isNaN(mm)) { renderProjectConfigPanel(); return; }
      applyPieceDim(input.dataset.pieceId, input.dataset.axis, clamp(mm, Number(input.dataset.min), Number(input.dataset.max)));
    });
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); } });
  });
  panel.querySelectorAll('.po-proj-piece-dim-reset').forEach((btn) => {
    btn.addEventListener('click', () => applyPieceDim(btn.dataset.pieceId, btn.dataset.axis, null));
  });
  // "Posição no ambiente" — mesmo padrão de change/Enter dos campos de
  // medida acima, só que manda pra setProjectSlotPositionFromSide (o "lado"
  // vem do data-pos-side, near/far).
  panel.querySelectorAll('.po-proj-position-input').forEach((input) => {
    input.addEventListener('change', () => {
      const unit2 = (document.getElementById('po-unit-select') || {}).value || 'mm';
      const mm = projectDimInputMm(input, unit2);
      if (mm !== null && !isNaN(mm)) setProjectSlotPositionFromSide(slot, input.dataset.posAxis, input.dataset.posSide, mm);
      else renderProjectConfigPanel();
    });
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); } });
  });
  // CENTRALIZAR (29/11): lado A = (A + B) / 2 — o mesmo caminho do campo
  // digitado (colisão/limites de sempre em setProjectSlotPositionFromSide).
  panel.querySelectorAll('.po-pos-center').forEach((btn) => {
    btn.addEventListener('click', () => {
      const near = Number(btn.dataset.near), far = Number(btn.dataset.far);
      if (!isFinite(near) || !isFinite(far)) return;
      let alvo = (near + far) / 2;
      try { alvo = projectSlotCenterNearMm(slot, btn.dataset.posCenter, near, far); } catch (e) { /* meio simples */ }
      if (Math.abs(alvo - near) < 0.5) return; // já está no meio
      setProjectSlotPositionFromSide(slot, btn.dataset.posCenter, 'near', alvo);
    });
  });
  // Dropdown de SKU (eixo travado com preset cadastrado, ver dimRow acima) —
  // escolher já aplica direto, mesmo caminho de sempre (updateProjectSlotDimension
  // já sabe travar no preset mais próximo, aqui o valor já É um preset exato).
  panel.querySelectorAll('.po-proj-dim-select').forEach((sel) => {
    sel.addEventListener('change', () => {
      const mm = Number(sel.value);
      if (!isNaN(mm)) updateProjectSlotDimension(slot, sel.dataset.axis, mm);
    });
  });
  const skuSelectEl = panel.querySelector('.po-proj-config-sku-select');
  if (skuSelectEl) {
    skuSelectEl.addEventListener('change', () => {
      const reference = skuSelectEl.value;
      if (!reference) return;
      const sku = skuOptions.find((s) => s.reference === reference);
      applyProjectSlotSku(slot, sku);
      // updateProjectSlotDimension (chamada dentro de applyProjectSlotSku) só
      // redesenha a CENA — os campos de Largura/Altura e o preço estimado
      // aqui no painel ficariam com o valor velho até o usuário clicar em
      // outra coisa. Reconstrói o painel inteiro pra refletir a medida nova
      // (e a própria opção de SKU escolhida) na hora.
      renderProjectConfigPanel();
    });
  }
  panel.querySelectorAll('.po-proj-door-model-card:not(.po-proj-drawer-model-card):not(.po-proj-handle-card):not(.po-proj-front-grain-card)').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.classList.contains('selected') || el.classList.contains('blocked')) return;
      if (el.dataset.grain) {
        // Flat vertical / Flat horizontal: grava o veio e, se o módulo estava
        // com outro modelo de porta, volta pra Flat.
        pushProjectUndoState();
        if (projectSlotDoorModel(slot)) { setProjectSlotFrontGrain(slot, el.dataset.grain, true); setProjectSlotDoorModel(slot, null); }
        else setProjectSlotFrontGrain(slot, el.dataset.grain);
        return;
      }
      setProjectSlotDoorModel(slot, el.dataset.doorModelId || null);
    });
  });
  // Travessa deitada / em pé (25/10)
  panel.querySelectorAll('.po-proj-stretcher-btn').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.classList.contains('selected')) return;
      setProjectFrontStretcherEmPe(slot, el.dataset.emPe === '1');
    });
  });
  // 1 ou 2 portas (25/10)
  panel.querySelectorAll('.po-proj-door-leaves-btn:not(.po-proj-stretcher-btn)').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.classList.contains('selected')) return;
      setProjectDoorLeaves(slot, el.dataset.node, Number(el.dataset.front) || 0, Number(el.dataset.n));
    });
  });
  // Lado da porta (15/10)
  panel.querySelectorAll('.po-proj-door-side-toggle').forEach((el) => {
    el.addEventListener('click', () => {
      setProjectDoorSide(slot, el.dataset.pieceId, el.dataset.side);
    });
  });
  // Modelo de gaveta (migration 203)
  panel.querySelectorAll('.po-proj-front-grain-card').forEach((el) => {
    el.addEventListener('click', () => { pushProjectUndoState(); setProjectSlotFrontGrain(slot, el.dataset.dir); });
  });
  panel.querySelectorAll('.po-proj-front-grain-all').forEach((el) => {
    el.addEventListener('click', () => {
      pushProjectUndoState();
      const dir = projectSlotFrontGrain(slot);
      projectSlots.forEach((x) => { if (x !== slot && projectSlotHasFronts(x)) setProjectSlotFrontGrain(x, dir, true); });
      renderProjectCanvas(); renderProjectConfigPanel(); markProjectDirty();
    });
  });
  panel.querySelectorAll('.po-proj-drawer-model-card').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.classList.contains('selected')) return;
      setProjectSlotDrawerModel(slot, el.dataset.drawerModelId || null);
    });
  });
  // Puxador (2026-11-13)
  // frente selecionada por duplo clique (27/11): grava só nela
  const pecaHSel = () => {
    if (!projectSelectedPiece || projectSelectedPiece.slotId !== slot.id || typeof handleFrontKindById !== 'function') return null;
    let pc = null;
    try { pc = projectSlotAllPiecesBeforeRemoval(slot); } catch (e) { pc = slot.pieces; }
    return handleFrontKindById(pc, projectSelectedPiece.pieceId) ? projectSelectedPiece.pieceId : null;
  };
  const reabrePeca = () => { try { renderProjectPieceToolbar(); refreshProject3DResizeArrows(); } catch (e) { /* sem barra */ } };
  panel.querySelectorAll('.po-proj-handle-card').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.classList.contains('selected')) return;
      const pid = pecaHSel();
      if (pid != null) { setProjectSlotPieceHandle(slot, pid, el.dataset.handleId || ''); reabrePeca(); return; }
      setProjectSlotHandle(slot, { itemId: el.dataset.handleId || null });
    });
  });
  panel.querySelectorAll('.po-proj-handle-peca-reset').forEach((el) => {
    el.addEventListener('click', () => {
      const pid = pecaHSel();
      if (pid == null) return;
      const h = slot.handle || {};
      const porPeca = Object.assign({}, h.porPeca || {}), posPeca = Object.assign({}, h.posPeca || {});
      delete porPeca[pid]; delete posPeca[pid];
      setProjectSlotHandle(slot, { porPeca, posPeca });
      reabrePeca();
    });
  });
  panel.querySelectorAll('.po-proj-handle-pos-select').forEach((el) => {
    el.addEventListener('change', () => { setProjectSlotHandle(slot, { [el.dataset.handlePos]: el.value }); });
  });
  // opções em desenho (ver posH)
  panel.querySelectorAll('.po-proj-handle-opt').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.classList.contains('selected')) return;
      const k = el.dataset.handlePos;
      const pid = pecaHSel();
      if (pid != null && k !== 'drawerQty') { setProjectSlotPiecePos(slot, pid, { [k]: el.dataset.v }); reabrePeca(); return; }
      setProjectSlotHandle(slot, { [k]: el.dataset.v });
    });
  });
  panel.querySelectorAll('.po-proj-handle-all').forEach((el) => {
    el.addEventListener('click', () => { applyProjectSlotHandleToAll(slot); });
  });
  panel.querySelectorAll('.po-proj-color-swatch').forEach((el) => {
    el.addEventListener('click', () => {
      const roleId = el.dataset.roleId;
      const opts = (slot.colorOptionsByRole && slot.colorOptionsByRole[roleId]) || [];
      const color = opts.find((c) => String(c.id) === el.dataset.colorId);
      if (color) updateProjectSlotColor(slot, roleId, color);
    });
  });

  // "Movimentação fina" — campo de passo (mesma conversão de unidade dos
  // campos de medida acima, ver dimRow) + setas, ver moveBlock e
  // nudgeProjectWallSlot/nudgeProjectFloorSlot/nudgeProjectFloorSlotRotation.
  const moveStepInputEl = panel.querySelector('.po-proj-move-step-input');
  if (moveStepInputEl) {
    moveStepInputEl.addEventListener('change', () => {
      const unit2 = (document.getElementById('po-unit-select') || {}).value || 'mm';
      const mm = parseDimensionInput(moveStepInputEl.value, unit2);
      if (mm !== null && !isNaN(mm) && mm > 0) projectMoveStepMm = mm;
      moveStepInputEl.value = formatDimensionNumber(projectMoveStepMm, unit2);
    });
    moveStepInputEl.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); moveStepInputEl.blur(); } });
  }
  panel.querySelectorAll('.po-proj-move-btn[data-move]').forEach((btn) => {
    btn.addEventListener('click', () => {
      // data-move: eixo + sinal grudados (ex: "x-1", "y1") — 1º char é o
      // eixo, o resto (incl. sinal) é Number() direto.
      const axis = btn.dataset.move[0];
      const deltaMm = Number(btn.dataset.move.slice(1)) * projectMoveStepMm;
      if (nudgeProjectGroup(slot, axis, deltaMm)) return;
      if (isFloor) nudgeProjectFloorSlot(slot, axis, deltaMm);
      else nudgeProjectWallSlot(slot, axis, deltaMm);
    });
  });
  const rotateStepInputEl = panel.querySelector('.po-proj-move-rotate-step-input');
  if (rotateStepInputEl) {
    rotateStepInputEl.addEventListener('change', () => {
      const deg = parseFloat(String(rotateStepInputEl.value).replace(',', '.'));
      if (!isNaN(deg) && deg > 0) projectMoveRotateStepDeg = deg;
      rotateStepInputEl.value = String(projectMoveRotateStepDeg);
    });
    rotateStepInputEl.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); rotateStepInputEl.blur(); } });
  }
  panel.querySelectorAll('.po-proj-move-btn[data-rotate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      // Mesma convenção do data-move: 1º char = eixo, resto = sinal do passo.
      const axis = btn.dataset.rotate[0];
      const deltaDeg = Number(btn.dataset.rotate.slice(1)) * projectMoveRotateStepDeg;
      if (isFloor) nudgeProjectFloorSlotRotation(slot, axis, deltaDeg);
      else nudgeProjectWallSlotRotation(slot, axis, deltaDeg);
    });
  });

  const editBtn = panel.querySelector('#po-proj-config-edit-btn');
  if (editBtn) editBtn.addEventListener('click', () => editProjectSlot(slot.id));
  // Duplicar também aqui (além dos botões flutuantes na cena 3D) — é o caminho
  // que funciona no desktop e na vista Frontal 2D de parede única, onde não
  // existe cena 3D pra pendurar botão nenhum.
  const dupBtn = panel.querySelector('#po-proj-config-duplicate-btn');
  if (dupBtn) dupBtn.addEventListener('click', () => openProjectDuplicateModal(slot.id));
  const removeBtn = panel.querySelector('#po-proj-config-remove-btn');
  if (removeBtn) removeBtn.addEventListener('click', () => removeProjectSlot(slot.id));
}

// Quantas PEÇAS de verdade um módulo tem, descendo a árvore inteira — peça
// que é módulo aninhado (is_module) não conta como peça, conta o que tem
// dentro dela (mesma travessia de treeHasHinge/treeHasSlide, com child_pieces
// como filho). É o número que responde "quantos itens esse projeto tem" pra
// quem vai fabricar, e não "quantas linhas o catálogo mostra".
function countProjectPiecesDeep(pieces) {
  return (pieces || []).reduce((n, p) => (
    p.is_module ? n + countProjectPiecesDeep(p.child_pieces) : n + 1
  ), 0);
}

// Cartão "Resumo do projeto" (2026-08-08, etapa 3 do redesenho) — os números
// que ficam colados no canvas enquanto o cliente monta o ambiente. Substitui
// as duas linhas soltas (total e volume/peso) que viviam abaixo das 3 colunas,
// longe demais do desenho pra alguém acompanhar o preço subindo.
function renderProjectSummary() {
  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  const total = projectSlots.reduce((sum, slot) => sum + Number((slot.result && slot.result.total) || 0), 0);
  const items = projectSlots.reduce((sum, slot) => sum + countProjectPiecesDeep(projectSlotEffectivePieces(slot)), 0);
  // Acabamentos = cores DISTINTAS usadas no projeto inteiro (por id, não por
  // papel de cor: a mesma cor em caixa e porta é UM acabamento a comprar).
  const finishIds = new Set();
  projectSlots.forEach((slot) => {
    Object.values(slot.colorsByRole || {}).forEach((c) => { if (c && c.id) finishIds.add(c.id); });
    Object.values(slot.pieceColorOverrides || {}).forEach((perRole) => {
      Object.values(perRole || {}).forEach((e) => { if (e && e.color_id) finishIds.add(e.color_id); });
    });
  });

  setText('po-proj-sum-modules', String(projectSlots.length));
  setText('po-proj-sum-items', String(items));
  setText('po-proj-sum-finishes', String(finishIds.size));
  // Vendedor (migration 149, pedido do Matt 02/09/2026: "tira de todos os
  // pontos onde aparecem, so para os vendedores") nunca vê o preço de
  // fábrica cru — nem no card "Resumo do projeto" enquanto monta o ambiente.
  const summaryTotal = isSellerAccount() ? getDisplayPrice(total) : total;
  setText('po-proj-total', formatMoney(summaryTotal));
  // Custo final com desconto de fábrica (2026-09-03) — mesma regra da linha
  // equivalente no modal $ Orçamento (renderMoneyOrcamento,
  // portal-06b-projetos-canvas-ia-custo.js): computeCustoBase() é um no-op
  // pra quem não tem nada configurado em Margens, então a linha só aparece
  // quando o valor realmente muda.
  const finalCostRow = document.getElementById('po-proj-total-final-cost-row');
  if (finalCostRow) {
    const finalCost = computeCustoBase(summaryTotal);
    // 30/11 (Matt: "não quero que os vendedores vejam nem o desconto nem o valor
    // com desconto do dealer"): vendedor herda o desconto da loja (265), então
    // esta linha passava a aparecer pra ele — nunca mostra pro vendedor
    const showFinalCost = !isSellerAccount() && Math.abs(finalCost - summaryTotal) >= 0.005;
    finalCostRow.style.display = showFinalCost ? '' : 'none';
    if (showFinalCost) setText('po-proj-total-final-cost', formatMoney(finalCost));
  }
  // Volume/peso somado — migration 061. Cada slot é 1 unidade (Projetos não
  // tem conceito de quantidade), então soma direta dos breakdowns.
  //
  // Migration 152 (2026-09-03) — densidade por cor: cada slot pode ter uma
  // cor com density_kg_per_m3 própria (plywood etc.), então o PESO tem que
  // ser somado slot a slot (itemVolumeAndWeightKg, com slot.colorsByRole),
  // não dá mais pra somar só o volume total e multiplicar por UMA
  // densidade global no final como antes.
  setText('po-proj-volume-weight', projectSlots.length > 0
    ? (function () {
        const totals = projectSlots.reduce((acc, slot) => {
          const vw = itemVolumeAndWeightKg((slot.result && slot.result.breakdown) || [], 1, slot.colorsByRole);
          acc.m3 += vw.m3;
          acc.kg += vw.kg;
          return acc;
        }, { m3: 0, kg: 0 });
        return formatVolumeM3(totals.m3) + ' · ' + formatWeightKg(totals.kg);
      })()
    : '—');

  // Empty state só enquanto o ambiente está vazio — com módulo, o resumo
  // ocupa a linha inteira (ver .po-proj-bottom no CSS).
  const emptyCard = document.getElementById('po-proj-empty-hint');
  if (emptyCard) emptyCard.style.display = projectSlots.length ? 'none' : '';

  // Lista detalhada — só redesenha se estiver aberta (é a única parte cara).
  if (projectDetailsOpen) renderProjectSummaryDetails();
}

// Compatibilidade: renderProjectTotal continua existindo com o nome antigo
// porque é chamada de vários pontos (troca de cor, medida, add/remove...).
function renderProjectTotal() {
  renderProjectSummary();
}

// Lista "Ver detalhes do projeto" — um resumo por módulo (nome, parede/chão,
// medidas e preço). Fechada por padrão pra não empurrar o canvas pra cima.
let projectDetailsOpen = false;

function renderProjectSummaryDetails() {
  const box = document.getElementById('po-proj-summary-details');
  if (!box) return;
  if (!projectSlots.length) {
    box.innerHTML = `<p class="hint">${I18n.t('project.summary_empty_details')}</p>`;
    return;
  }
  const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
  const roles = getProjectWallRoles();
  box.innerHTML = projectSlots.map((slot) => {
    const where = isFloorSlot(slot)
      ? I18n.t('project.floor_island_label')
      : projectWallRoleLabel(roles[Number(slot.wall_index || 0)], Number(slot.wall_index || 0));
    const dims = `${formatDimension(slot.width_mm, unit)} × ${formatDimension(slot.height_mm, unit)} × ${formatDimension(slot.depth_mm, unit)}`;
    return `
      <div class="po-proj-summary-detail-row" data-slot-id="${slot.id}">
        <span class="po-proj-summary-detail-name">${slot.module.name}</span>
        <span class="po-proj-summary-detail-meta">${where} · ${dims}</span>
        <span class="po-proj-summary-detail-price">${formatMoney(isSellerAccount() ? getDisplayPrice((slot.result && slot.result.total) || 0) : (slot.result && slot.result.total) || 0)}</span>
      </div>
    `;
  }).join('');
  // Clicar numa linha seleciona o módulo no ambiente — é o que torna a lista
  // útil de verdade num projeto grande, em vez de só informativa.
  box.querySelectorAll('.po-proj-summary-detail-row').forEach((row) => {
    row.addEventListener('click', () => selectProjectSlot(row.dataset.slotId));
  });
}

const projDetailsBtn = document.getElementById('po-proj-details-btn');
if (projDetailsBtn) {
  projDetailsBtn.addEventListener('click', () => {
    projectDetailsOpen = !projectDetailsOpen;
    const box = document.getElementById('po-proj-summary-details');
    if (box) box.style.display = projectDetailsOpen ? 'block' : 'none';
    projDetailsBtn.setAttribute('aria-expanded', projectDetailsOpen ? 'true' : 'false');
    projDetailsBtn.textContent = I18n.t(projectDetailsOpen
      ? 'project.summary_details_hide_btn'
      : 'project.summary_details_btn');
    if (projectDetailsOpen) renderProjectSummaryDetails();
  });
}

// Desenha o canvas inteiro do zero a cada chamada (mesma filosofia de
// renderCompositionSlots — mais simples e seguro que reconciliar DOM
// incremental pra uma Fase 1). Só o arraste em si atualiza style.left/bottom
// direto no elemento SEM re-render completo (ver attachProjectSlotDrag),
// por performance — o re-render completo só acontece quando o arraste
// TERMINA (pointerup) ou quando algo fora do canvas muda (unidade, largura
// do ambiente, adicionar/editar/remover módulo).
function renderProjectCanvas() {
  if (typeof refreshProjectCanvasName === 'function') refreshProjectCanvasName();
  const canvas = document.getElementById('po-proj-canvas');
  const wrap = document.querySelector('#po-tab-projects .po-proj-canvas-wrap');
  const dimsLabel = document.getElementById('po-proj-canvas-dims-label');
  const topViewHint = document.getElementById('po-proj-top-view-hint');
  if (!canvas || !wrap) return;

  const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
  projectSlots.forEach((slot) => {
    clampProjectSlotPosition(slot);
    // z_order sempre 0 — a regra de "afastar da parede quando sobrepõe" foi
    // desligada (ver resolveProjectSlotDepth). Zerar aqui, e não só no
    // resolve, é o que faz um projeto ANTIGO (salvo com módulos em camadas)
    // já ABRIR com tudo encostado na parede, sem precisar mexer em cada um.
    slot.z_order = 0;
  });
  // "Segue o pai" (2026-09-11, conectar módulo em módulo — ver
  // convertProjectSlotToModuleFace/resolveModuleFaceAttachments em portal-
  // 08-projetos-paredes.js): DEPOIS do clamp/z_order de todo mundo (as duas
  // coisas que resolveModuleFaceAttachments assume já resolvidas ao ler a
  // pose do alvo via getSlotWorldFrame) e ANTES de desenhar qualquer coisa,
  // pra quem está anexado já nascer na posição certa neste mesmo frame.
  if (typeof resolveModuleFaceAttachments === 'function') resolveModuleFaceAttachments();

  if (projectViewMode === 'top') {
    renderProjectCanvasTop(canvas, wrap, dimsLabel, unit);
  } else {
    // VISTA FRONTAL 2D APOSENTADA (2026-08-18, pedido do Matt: "acabei de
    // abrir e entra naquela parede visao frontal. eliminamos essa pra deixar
    // a visao 3d direto"). Antes: 1 parede -> canvas 2D plano
    // (renderProjectCanvasFront); 2+ paredes -> cena 3D. Agora QUALQUER
    // projeto abre direto na cena 3D — o desenho plano deixou de ser o
    // primeiro contato com o projeto.
    //
    // renderProjectCanvasFront continua no arquivo, intacta e sem chamador
    // (mesmo padrao das telas congeladas por display:none): se um dia o 2D
    // precisar voltar, basta reativar o ramo `getProjectWallCount() <= 1`
    // aqui. Nada mais depende dela — projectPxPerMm so e lido pelo drop no
    // canvas plano, que agora nunca esta visivel (ver dropProjectModuleAt,
    // que testa offsetParent antes de usar), e a Vista Superior tem escala
    // propria.
    renderProjectCanvasFrontCorner(canvas, wrap, dimsLabel, unit);
  }
  if (topViewHint) topViewHint.style.display = projectViewMode === 'top' ? 'block' : 'none';
  renderProjectMiniTopView();
  // Depois das vistas: o que a barra flutuante mostra depende de QUAL vista
  // acabou de ser desenhada (a de câmera só existe na 3D).
  refreshProjectCanvasHud();

  // (O empty state deixou de ser controlado aqui em 2026-08-08, etapa 3:
  // virou um CARTÃO no rodapé do canvas e quem o mostra/esconde é
  // renderProjectSummary, chamada logo abaixo via renderProjectTotal. A regra
  // também mudou de propósito: antes sumia quando a PAREDE ATIVA tinha
  // módulo, o que fazia o convite "arraste um módulo" reaparecer só por
  // trocar pra uma parede ainda vazia de um projeto cheio. Agora ele só
  // aparece com o projeto INTEIRO vazio, que é quando o convite faz sentido.)

  const genBtn = document.getElementById('po-proj-generate-btn');
  const genHint = document.getElementById('po-proj-generate-hint');
  if (genBtn) genBtn.disabled = projectSlots.length < 1;
  const view3dTbBtn = document.getElementById('po-proj-view3d-tb-btn'); // menu Render (24/10)
  if (view3dTbBtn) view3dTbBtn.disabled = projectSlots.length < 1;
  if (genHint) genHint.style.display = projectSlots.length < 1 ? 'block' : 'none';
  // Foto realista segue a mesma regra do Visualizar 3D (>=1 módulo).
  const photoBtn = document.getElementById('po-proj-photoreal-btn');
  if (photoBtn) photoBtn.disabled = projectSlots.length < 1;

  // Mesmo comportamento de auto-regeneração da Composição (ver comp3dWrap em
  // renderCompositionSlots): se o 3D já estava aberto e o cliente mexeu no
  // canvas 2D (moveu/redimensionou/adicionou/removeu/trocou cor), regera
  // sozinho em vez de deixar a cena velha na tela.
  const proj3dWrap = document.getElementById('po-proj-3d-wrap');
  if (proj3dWrap && proj3dWrap.style.display !== 'none') {
    if (projectSlots.length >= 1) {
      generateProject3D();
    } else {
      proj3dWrap.style.display = 'none';
      document.body.classList.remove('po-proj-3d-overlay');
    }
  }

  renderProjectTotal();
  renderProjectConfigPanel();
}

// Pra cada aresta (esquerda/direita) do canvas da parede ATIVA, diz qual
// parede VIZINHA faz esquina ali (se existir) — pedido do usuário
// (2026-07-26, depois do painel mini de Vista Superior): "quero enxergar nem
// que seja so tracado, os modulos encostando nessa parede, mas que estao na
// parede do lado". Convenção de cantos (mesma de getProjectWallGeometry/
// computeProjectWallTopViewPlacements): 'left'.x=0 é a MESMA esquina que
// 'main'.x=0; 'main'.x=mainWidthMm é a mesma esquina que 'right'.x=0.
// 'left'/'right' só têm essa UMA esquina (a outra ponta é livre/aberta, sem
// parede). `neighborCornerAtZero` diz se, NA PAREDE VIZINHA, a esquina em
// questão fica no x=0 dela (true) ou no x=largura dela (false) — precisa
// pra medir a distância até a esquina a partir da ponta certa.
function getProjectAdjacentWallEdgeInfo(activeWallIndex) {
  const roles = getProjectWallRoles();
  const role = roles[activeWallIndex];
  const info = { left: null, right: null };
  if (role === 'main') {
    const leftIdx = roles.indexOf('left');
    if (leftIdx >= 0) info.left = { wallIndex: leftIdx, neighborCornerAtZero: true };
    const rightIdx = roles.indexOf('right');
    if (rightIdx >= 0) info.right = { wallIndex: rightIdx, neighborCornerAtZero: true };
  } else {
    // 'left' ou 'right': a única esquina que têm é com 'main', e ela sempre
    // cai na PRÓPRIA borda esquerda (x=0) — a borda direita é ponta aberta.
    const mainIdx = roles.indexOf('main');
    if (mainIdx >= 0) {
      info.left = {
        wallIndex: mainIdx,
        // Do lado da 'main': a esquina com 'left' fica no x=0 dela; a
        // esquina com 'right' fica na ponta OPOSTA (x=mainWidthMm).
        neighborCornerAtZero: role === 'left'
      };
    }
  }
  return info;
}

// Módulos da parede vizinha, com a distância de cada um até a esquina
// compartilhada — usado só pra desenhar o traçado fantasma perto da borda,
// não a peça de verdade (ela pertence a outro plano/parede).
// CORRIGIDO (2026-07-26, usuário: "tem um tracado bem maior do que a area
// real do modulo que esta aparecendo"): a largura do retângulo fantasma na
// TELA usava width_mm do módulo vizinho — errado, porque width_mm dele é a
// medida AO LONGO da parede vizinha (o eixo que fica "pra dentro da tela",
// invisível nesta vista), não o eixo que aparece na TELA da parede ativa.
// O eixo que realmente aparece (perpendicular à parede vizinha, na mesma
// direção do eixo horizontal da parede ATIVA — o canto é sempre 90°) é a
// PROFUNDIDADE (depth_mm) — o quanto o módulo realmente "invade"/aparece
// saliente perto do canto. x_mm (posição ao longo da parede vizinha)
// continua servindo só pro FILTRO de proximidade da esquina (maxGhostMm) e
// pra espalhar visualmente vários módulos próximos do canto (senão todos
// ficariam empilhados exatamente na borda) — não representa tamanho.
function projectAdjacentGhostSlots(neighborWallIndex, neighborCornerAtZero) {
  const neighborWidthMm = getProjectWallWidthMm(neighborWallIndex);
  return projectSlotsOnWall(neighborWallIndex).map((slot) => {
    const widthMm = Number(slot.width_mm || 0);
    const depthMm = Number(slot.depth_mm || 0);
    const x0 = Number(slot.x_mm || 0);
    const distFromCornerMm = neighborCornerAtZero ? x0 : Math.max(neighborWidthMm - x0 - widthMm, 0);
    return { slot, distFromCornerMm: Math.max(distFromCornerMm, 0), extentMm: depthMm };
  });
}

// Só desenha/usa como imã o traçado fantasma perto o bastante da esquina —
// módulo no meio da parede vizinha já aparece no painel mini (ver
// renderProjectMiniTopView), aqui o objetivo é só "o que está encostando
// nesta parede". Função própria porque tanto o desenho (renderProjectCanvasFront)
// quanto o imã (projectGhostSnapTargets, pedido do usuário 2026-07-26: "
// consigo usar a referencia do tracado pra alinhamento tipo ima pros modulos
// da parede") precisam do MESMO corte, senão o cliente veria o imã puxar
// pra um traçado que nem aparece na tela.
function projectGhostMaxDistMm(wallWidthMm) {
  return clamp(wallWidthMm * 0.35, 400, 1200);
}

// Traçado fantasma (ver projectAdjacentGhostSlots) traduzido em pseudo-slots
// — só os 4 campos que snapProjectSlotAxis/snapProjectEdge leem (x_mm/
// width_mm/floor_height_mm/height_mm) — na MESMA coordenada de tela da
// parede ATIVA (distFromCornerMm/extentMm, igual ao que
// renderProjectCanvasFront desenha). Concatenado em `others` no
// arrastar/esticar (ver attachProjectSlotDrag/pointermove) pra o imã também
// puxar alinhamento com o traçado, não só com módulos de VERDADE desta
// parede. Altura/base (floor_height_mm/height_mm) já são exatas de verdade
// (mesmo chão/teto em qualquer parede) — só x_mm/width_mm são a posição
// "desdobrada" da parede vizinha, mesma aproximação do traçado visual.
function projectGhostSnapTargets(activeWallIndex) {
  const wallWidthMm = getProjectWallWidthMm(activeWallIndex);
  const maxGhostMm = projectGhostMaxDistMm(wallWidthMm);
  const edgeInfo = getProjectAdjacentWallEdgeInfo(activeWallIndex);
  const targets = [];
  ['left', 'right'].forEach((edge) => {
    const info = edgeInfo[edge];
    if (!info) return;
    projectAdjacentGhostSlots(info.wallIndex, info.neighborCornerAtZero).forEach(({ slot, distFromCornerMm, extentMm }) => {
      if (distFromCornerMm > maxGhostMm) return;
      const x_mm = edge === 'left' ? distFromCornerMm : Math.max(wallWidthMm - distFromCornerMm - extentMm, 0);
      targets.push({
        x_mm,
        width_mm: extentMm,
        floor_height_mm: Number(slot.floor_height_mm || 0),
        height_mm: Number(slot.height_mm || 0)
      });
    });
  });
  return targets;
}

// ---------- Vista Frontal (padrão, arrastável) ----------

// Extraído de renderProjectCanvasFront (2026-07-26, pra viabilizar a "visão
// de canto" abaixo — renderProjectCanvasFrontCorner) — monta o conteúdo de
// UMA parede (rodapé/teto/módulos, com ou sem interação) dentro de um
// elemento DOM (`paneEl`) já posicionado/dimensionado pelo chamador. Recebe
// `pxPerMm` de fora (em vez de calcular sozinho) porque a visão de canto
// precisa que TODAS as paredes desenhadas usem a MESMA escala física (senão
// os módulos ficariam com proporção errada entre uma parede e outra) —
// `interactive=true` é usado só pra parede ATIVA (a única com handles de
// arrastar/esticar reais, ver attachProjectSlotDrag/attachProjectSlotResizeHandle/
// attachProjectWallResizeHandle — todos leem projectPxPerMm/projectActiveWallIndex
// globais, então continuam funcionando iguais não importa a parede estar
// dentro de um pane rotacionado(CSS) ou não, DESDE QUE só a parede sem
// rotação (`interactive=true`) receba esses handles).
function buildProjectWallPaneDom(paneEl, wallIndex, wallWidthMm, ceilingMm, unit, pxPerMm, interactive) {
  paneEl.innerHTML = '';
  paneEl.classList.toggle('po-proj-corner-pane-readonly', !interactive);

  const baseboard = document.createElement('div');
  baseboard.className = 'po-proj-canvas-baseboard';
  baseboard.style.height = Math.round(roomSettings.baseboard_mm * pxPerMm) + 'px';
  paneEl.appendChild(baseboard);
  const ceilingLine = document.createElement('div');
  ceilingLine.className = 'po-proj-canvas-ceiling-line';
  paneEl.appendChild(ceilingLine);

  // Portas/janelas desta parede (2026-10-01) — só desenho, atrás dos
  // módulos e sem capturar clique (o clique na parede continua
  // desselecionando, ver abaixo).
  if (typeof getProjectWallOpenings === 'function') {
    getProjectWallOpenings(wallIndex).forEach((o) => {
      const el = document.createElement('div');
      el.className = 'po-proj-wall-opening po-proj-wall-opening-' + (o.type || 'passage');
      el.style.left = Math.round(Number(o.x_mm || 0) * pxPerMm) + 'px';
      el.style.bottom = Math.round(Number(o.sill_mm || 0) * pxPerMm) + 'px';
      el.style.width = Math.round(Number(o.width_mm || 0) * pxPerMm) + 'px';
      el.style.height = Math.round(Number(o.height_mm || 0) * pxPerMm) + 'px';
      el.title = I18n.t('project_photo.opening_' + (o.type || 'passage'));
      paneEl.appendChild(el);
    });
  }

  if (interactive) {
    const resizeTitle = I18n.t('project.wall_resize_title');
    const resizeLeft = document.createElement('div');
    resizeLeft.className = 'po-proj-wall-resize-handle po-proj-wall-resize-left';
    resizeLeft.title = resizeTitle;
    paneEl.appendChild(resizeLeft);
    attachProjectWallResizeHandle(resizeLeft, false);

    const resizeRight = document.createElement('div');
    resizeRight.className = 'po-proj-wall-resize-handle po-proj-wall-resize-right';
    resizeRight.title = resizeTitle;
    paneEl.appendChild(resizeRight);
    attachProjectWallResizeHandle(resizeRight, true);

    // Clicar na PAREDE (área vazia do canvas, fora de qualquer módulo)
    // desseleciona — pedido do usuário (2026-07-26, já implementado na vista
    // 3D de canto via attachProject3DEditDrag) que faltava aqui na vista
    // plana de 1 parede só (a mais comum): o painel à direita ficava preso
    // no ÚLTIMO módulo clicado pra sempre, sem jeito de "soltar" e abrir o
    // troca-rápida-de-cor em massa (ver renderProjectConfigPanel).
    //
    // BUG CORRIGIDO (2026-08-01, relato do usuário: "quando eu clico em um
    // modulo e ele fica selecionado, ao trocar a cor, esta trocando todos"):
    // o comentário original assumia que preventDefault() no pointerdown do
    // módulo (attachProjectSlotDrag) suprimia o 'click' sintético que
    // borbulharia até aqui — falso pra ponteiro tipo MOUSE (só afeta os
    // eventos de mouse "de compatibilidade" de um ponteiro TOUCH, não um
    // clique de mouse de verdade). Resultado: clicar num módulo disparava
    // selectProjectSlot() (seleciona certo, painel vira o editor daquele
    // módulo) e LOGO EM SEGUIDA o 'click' nativo do mesmo clique borbulhava
    // até aqui e desselecionava de novo — o usuário via o painel em massa,
    // então qualquer cor escolhida ali trocava TODOS os módulos. Fix: só
    // desseleciona se o alvo do clique não for um módulo nem uma das
    // setinhas de esticar (que ficam FORA de .po-proj-slot, direto em
    // paneEl) — clique de verdade em módulo/setinha nunca deve chegar aqui.
    // GUARD (dataset flag, mesmo padrão de attachProject3DEditDrag/
    // legnoDragAttached): paneEl É O MESMO NÓ #po-proj-canvas reaproveitado
    // em TODO re-render (só o innerHTML é limpo, não os listeners do próprio
    // paneEl) — sem isso, cada render (arrastar, trocar unidade, trocar cor,
    // add/remove módulo...) empilharia mais um listener idêntico pra sempre.
    if (paneEl.dataset.legnoWallClickAttached !== '1') {
      paneEl.dataset.legnoWallClickAttached = '1';
      paneEl.addEventListener('click', (ev) => {
        if (ev.target.closest('.po-proj-slot, .po-proj-wall-resize-handle')) return;
        // Clicar na parede desseleciona nas DUAS vistas (2026-08-12). Passou a
        // usar deselectProjectSlot pra não esquecer as setas/botões flutuantes
        // do 3D, que esta cópia deixava acesos.
        deselectProjectSlot();
      });
    }
  }

  const wallSlots = projectSlotsOnWall(wallIndex);

  // Desenha da camada mais no fundo (z_order menor) pra mais na frente —
  // garante que o z-index visual (setado abaixo) e a ordem de pintura no
  // DOM concordem. Só os módulos DESTA parede (wallSlots).
  wallSlots
    .slice()
    .sort((a, b) => Number(a.z_order || 0) - Number(b.z_order || 0))
    .forEach((slot) => {
      const div = document.createElement('div');
      div.className = 'po-proj-slot' + (slot.id === selectedProjectSlotId ? ' selected' : '') + (interactive ? '' : ' po-proj-slot-readonly');
      div.dataset.slotId = slot.id;
      div.dataset.zOrder = String(Math.min(Number(slot.z_order || 0), 3));
      div.style.left = Math.round(Number(slot.x_mm || 0) * pxPerMm) + 'px';
      div.style.bottom = Math.round(Number(slot.floor_height_mm || 0) * pxPerMm) + 'px';
      div.style.width = Math.round(Number(slot.width_mm || 0) * pxPerMm) + 'px';
      div.style.height = Math.round(Number(slot.height_mm || 0) * pxPerMm) + 'px';
      div.style.zIndex = String(10 + Number(slot.z_order || 0));
      // Cor sólida continua de FUNDO (cobre qualquer vão que a vista
      // frontal 2D não desenhe — ver projectSlotElevationHtml) — só deixou
      // de ser a ÚNICA coisa visível: as peças de verdade (portas/gavetas/
      // prateleiras/laterais) desenham por cima, com a cor de cada uma.
      div.style.background = projectSlotColorSwatch(slot);
      div.title = slot.module.name;
      div.innerHTML = `
        <div class="po-proj-slot-elevation">${projectSlotElevationHtml(slot, Number(slot.width_mm || 0), Number(slot.height_mm || 0))}</div>
        <div class="po-proj-slot-label">
          <div class="po-proj-slot-name">${slot.module.name}</div>
          <div class="po-proj-slot-dims">${formatDimension(slot.width_mm, unit)} x ${formatDimension(slot.height_mm, unit)}</div>
        </div>
      `;

      if (interactive) {
        attachProjectSlotDrag(div, slot);

        // Setinhas de esticar (pedido do usuário: "os módulos estão sem a
        // setinha... quero que eles estiquem da mesma forma" que a parede) —
        // tiras finas nas bordas esquerda/direita (largura) e topo (altura),
        // sem círculo (pedido explícito). stopPropagation no pointerdown (ver
        // attachProjectSlotResizeHandle) evita disparar o drag de MOVER junto.
        // Pedido do usuário (2026-07-23): "tenho paineis com altura fixa em
        // 19mm, minimo e maximo iguais — a seta só deve aparecer nos sentidos
        // que tem minimo e maximo DIFERENTES" — módulo travado nesse eixo
        // (ex: painel só existe numa espessura) não ganha handle nenhum ali,
        // já que arrastar não faria nada mesmo (updateProjectSlotDimension
        // clampa pro mesmo valor).
        // Pedido do usuário (2026-07-24): módulo com "Valores sugeridos de
        // medida" TRAVADO (width_locked/height_locked — cliente só escolhe
        // entre os valores cadastrados, sem régua livre, ver admin) não podia
        // ganhar a setinha de esticar: arrastaria livremente pra QUALQUER valor
        // entre min/max, ignorando a lista de presets — furando a mesma trava
        // que o configurador de tela cheia respeita (setupDimensionPresetsUI
        // mostra dropdown em vez de régua livre).
        // Pedido do usuário (2026-07-26): "esse modulo tem so medidas travadas
        // na largura, mas quero usar o mesmo sistema de arrastar com as flechas
        // so com as medidas fixas" — em vez de esconder a seta, ela continua
        // aparecendo quando travado E existem 2+ valores cadastrados
        // (slot.widthPresetsMm/heightPresetsMm, ver insertProjectModuleDefault/
        // restoreFavoriteProject/po-add-item-btn), só que arrastar PULA direto
        // pro preset cadastrado mais próximo (Pricing.pickNearestPreset, ver
        // updateProjectSlotDimension/updateProjectSlotWidthFromLeft) em vez de
        // aceitar qualquer valor contínuo. Só 1 preset (ou nenhum) não tem pra
        // onde ir — aí sim some a seta, igual antes.
        const widthPresetsMm = slot.widthPresetsMm || [];
        const heightPresetsMm = slot.heightPresetsMm || [];
        const widthResizable = slot.module.width_locked
          ? widthPresetsMm.length > 1
          : projectFaixaEsticavel(slot.module.width_min_mm, slot.module.width_max_mm);
        const heightResizable = slot.module.height_locked
          ? heightPresetsMm.length > 1
          : projectFaixaEsticavel(slot.module.height_min_mm, slot.module.height_max_mm);

        if (widthResizable) {
          const resizeW1 = document.createElement('div');
          resizeW1.className = 'po-proj-slot-resize po-proj-slot-resize-left';
          resizeW1.title = I18n.t('project.module_resize_width_title');
          div.appendChild(resizeW1);
          attachProjectSlotResizeHandle(resizeW1, slot, 'width-left');

          const resizeW2 = document.createElement('div');
          resizeW2.className = 'po-proj-slot-resize po-proj-slot-resize-right';
          resizeW2.title = I18n.t('project.module_resize_width_title');
          div.appendChild(resizeW2);
          attachProjectSlotResizeHandle(resizeW2, slot, 'width-right');
        }

        if (heightResizable) {
          const resizeH = document.createElement('div');
          resizeH.className = 'po-proj-slot-resize po-proj-slot-resize-top';
          resizeH.title = I18n.t('project.module_resize_height_title');
          div.appendChild(resizeH);
          attachProjectSlotResizeHandle(resizeH, slot, 'height-top');
          // suspenso/painel: seta de baixo também (16/12, ver projectSlotTemSetaBaixo)
          if (projectSlotTemSetaBaixo(slot)) {
            const resizeHB = document.createElement('div');
            resizeHB.className = 'po-proj-slot-resize po-proj-slot-resize-bottom';
            resizeHB.title = I18n.t('project.module_resize_height_title');
            div.appendChild(resizeHB);
            attachProjectSlotResizeHandle(resizeHB, slot, 'height-bottom');
          }
        }
      } else {
        // Parede vizinha (dobrada na visão de canto, ou fantasma na vista de
        // 1 parede) — só troca a parede ativa + seleciona o módulo ao
        // clicar, mesmo comportamento que o traçado fantasma antigo já tinha
        // (ver projectAdjacentGhostSlots) — não arrasta/redimensiona aqui.
        div.addEventListener('click', (ev) => {
          ev.stopPropagation();
          setProjectActiveWallIndex(wallIndex);
          selectProjectSlot(slot.id);
        });
      }

      paneEl.appendChild(div);
    });
}

function renderProjectCanvasFront(canvas, wrap, dimsLabel, unit) {
  // Só a parede ATIVA aparece/é editável aqui — usado quando o projeto só
  // tem 1 parede (forma 'single'). Com mais de 1 parede, renderProjectCanvas
  // chama renderProjectCanvasFrontCorner em vez desta função (pedido do
  // usuário 2026-07-26: "ta dificil de projetar quando tem mais de uma
  // parede" — ver comentário no dispatcher).
  const wallWidthMm = getProjectWallWidthMm(projectActiveWallIndex);
  const ceilingMm = roomSettings.ceiling_mm;

  // Escala: pedido do usuário (2ª rodada) — "não estou conseguindo deixar a
  // parede na minha tela... pode diminuir os espaços em cima e encurtar na
  // altura essa parede". Antes só considerava a LARGURA disponível do wrap
  // — um pé direito alto (ex. 108") não cabia na tela e forçava rolagem.
  // Agora usa o MENOR entre a escala que cabe na largura E a que cabe na
  // ALTURA sobrando da viewport (do topo do wrap até o fim da janela, com
  // uma margem pra não colar no rodapé do navegador) — a parede inteira
  // (chão até o teto) sempre cabe sem rolar, e a largura respeita o espaço
  // lateral disponível também.
  // Pedido do usuário (3ª rodada): "isso ficou pequeno demais... deixa a
  // parede mais larga do que a altura. e aumenta todo visualizador" — o
  // orçamento de altura da 1ª correção (só 90px de margem) estava dominando
  // a conta e encolhendo tudo pra caber um pé-direito alto. Agora a margem é
  // bem menor (rótulo do topo também encolheu, ver .po-proj-canvas-scale-label)
  // e o piso de altura disponível é bem mais generoso — na prática a LARGURA
  // volta a ser quase sempre quem manda na escala (canvas fica mais largo
  // que alto, maior), e só em pé-direito MUITO alto a altura ainda limita
  // (com scroll vertical no wrap como saída, ver overflow:auto no CSS).
  const availableWidthPx = Math.max(wrap.clientWidth - 4, 320);
  // Topo medido em coordenadas da PÁGINA (soma o scroll), não da janela —
  // ver comentário em renderProjectCanvasFrontCorner (gap gigante, 21/10).
  const wrapTop = wrap.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0);
  const availableHeightPx = Math.max(window.innerHeight - wrapTop - 40, 480);
  const widthScale = availableWidthPx / wallWidthMm;
  const heightScale = availableHeightPx / ceilingMm;
  projectPxPerMm = clamp(Math.min(widthScale, heightScale), 0.015, 0.8);

  canvas.style.width = Math.round(wallWidthMm * projectPxPerMm) + 'px';
  canvas.style.height = Math.round(ceilingMm * projectPxPerMm) + 'px';
  canvas.classList.remove('po-proj-canvas-top-mode');
  // Garante que a Vista de Canto 3D (só usada com >1 parede, ver
  // renderProjectCanvasFrontCorner) fique escondida — esta função só roda
  // pra forma 'single', mas o cliente pode ter estado na 3D antes de trocar
  // a forma da parede de volta pra 'single'.
  canvas.style.display = '';
  const edit3dWrap = document.getElementById('po-proj-canvas-3d-edit-wrap');
  if (edit3dWrap) edit3dWrap.style.display = 'none';

  if (dimsLabel) dimsLabel.textContent = `${formatDimension(wallWidthMm, unit)} x ${formatDimension(ceilingMm, unit)}`;

  buildProjectWallPaneDom(canvas, projectActiveWallIndex, wallWidthMm, ceilingMm, unit, projectPxPerMm, true);

  // Traçado fantasma dos módulos da(s) parede(s) VIZINHA(S) perto da esquina
  // (pedido do usuário 2026-07-26, depois do painel mini de Vista Superior:
  // "quero enxergar nem que seja so tracado, os modulos encostando nessa
  // parede, mas que estao na parede do lado"). Usa a MESMA escala real
  // (projectPxPerMm) da parede ativa: como o canto é sempre 90° (ver
  // getProjectWallGeometry), a distância de um módulo até a esquina NA
  // parede vizinha é fisicamente a mesma grandeza que "distância a partir da
  // borda" na parede ativa — não é uma aproximação de escala, só não
  // desenha a peça de verdade (é um retângulo tracejado) porque a peça
  // pertence a outro plano. Só perto da esquina (maxGhostMm) — módulos no
  // meio da parede vizinha já aparecem no painel mini, aqui o objetivo é só
  // "o que está encostando nesta parede".
  // OBS: na prática, com wallCount>1 esta função nem é mais chamada (ver
  // renderProjectCanvasFrontCorner, que mostra a parede vizinha de VERDADE
  // em vez de um traçado) — este bloco só continua ativo/relevante pra forma
  // 'single' (onde getProjectAdjacentWallEdgeInfo sempre retorna {left:null,
  // right:null} e o loop abaixo não desenha nada). Mantido por segurança/
  // robustez, sem custo real.
  const edgeInfo = getProjectAdjacentWallEdgeInfo(projectActiveWallIndex);
  const maxGhostMm = projectGhostMaxDistMm(wallWidthMm);
  ['left', 'right'].forEach((edge) => {
    const info = edgeInfo[edge];
    if (!info) return;
    projectAdjacentGhostSlots(info.wallIndex, info.neighborCornerAtZero).forEach(({ slot, distFromCornerMm, extentMm }) => {
      if (distFromCornerMm > maxGhostMm) return;
      const div = document.createElement('div');
      div.className = 'po-proj-ghost-slot';
      div.style[edge] = Math.round(distFromCornerMm * projectPxPerMm) + 'px';
      div.style.width = Math.round(extentMm * projectPxPerMm) + 'px';
      div.style.bottom = Math.round(Number(slot.floor_height_mm || 0) * projectPxPerMm) + 'px';
      div.style.height = Math.round(Number(slot.height_mm || 0) * projectPxPerMm) + 'px';
      div.title = slot.module.name;
      div.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setProjectActiveWallIndex(info.wallIndex);
        selectProjectSlot(slot.id);
      });
      canvas.appendChild(div);
    });
  });
}

// ---------- Vista de Canto 3D interativa (paredes L/C-U) ----------
// Pedido do usuário (2026-07-26, olhando um projeto em L): "acho que quando
// for parede em L devemos subir uma visao fixa em angulo dessa parede,
// mostrando as duas paredes ao mesmo tempo... visao paralela das duas de uma
// vez, mostrando o fim das paredes". 1ª versão usava uma "dobra" de CSS 3D
// (perspective+rotateY) — o usuário reportou que ficou QUEBRADA ("a visao ta
// ruim... nao ta conforme a imagem de referencia") e pediu, na mesma
// mensagem: "quero ver os modulos em 3d tambem, visao paralela. encaixando
// na parede. preciso passar o modulo de uma parede pra outra arrastando."
// Confirmado via pergunta de esclarecimento: motor = cena Three.js de
// verdade COM arrastar dentro dela; o jeito de trocar de parede arrastando =
// "arrastar até a borda da parede ativa" (não precisa mirar direto na
// parede vizinha dobrada, só encostar na borda já basta).
//
// Reaproveita a MESMA função que já desenha bonito pro botão "Visualizar 3D"
// (ViewerProject.renderFreeformWalls, ver generateProject3D/
// viewer3d_composition.js) — é literalmente a imagem de referência que o
// usuário mandou. Só que numa instância 3D PRÓPRIA (ViewerProjectEdit, ver
// abaixo) com câmera FIXA (OrbitControls desligado — setControlsEnabled(false),
// já confirmado antes: "Fixa, sem interação") e com um sistema de arrastar
// via raycasting montado aqui em cima (attachProject3DEditDrag).
const ViewerProjectEdit = (typeof ViewerComposition !== 'undefined' && ViewerComposition.createInstance)
  ? ViewerComposition.createInstance()
  : null;

function renderProjectCanvasFrontCorner(canvas, wrap, dimsLabel, unit) {
  // Esconde o canvas 2D plano (só usado pra forma 'single') e mostra o wrap
  // da cena 3D interativa — nunca os dois ao mesmo tempo (ver
  // renderProjectCanvasFront/renderProjectCanvasTop, que fazem o inverso).
  canvas.style.display = 'none';
  const edit3dWrap = document.getElementById('po-proj-canvas-3d-edit-wrap');
  if (edit3dWrap) edit3dWrap.style.display = 'block';

  // Tamanho do canvas 3D: pedido do usuário (2026-07-26) "aumentar a tela
  // de projeto" — antes era uma altura FIXA em CSS (520px, ver
  // #po-proj-canvas-3d-edit), bem menor do que a viewport costuma permitir.
  // Mesma lógica de "cabe na largura E na altura sobrando da viewport" que
  // a vista Frontal 2D já usa (ver renderProjectCanvasFront) — o container
  // é redimensionado ANTES de chamar renderFreeformWalls, que já chama
  // onResize() (viewer3d_composition.js) logo no início e lê
  // containerEl.clientWidth/clientHeight — não precisa nenhum método novo
  // exposto, só mudar o tamanho do elemento antes de renderizar.
  const container3d = document.getElementById('po-proj-canvas-3d-edit');
  if (container3d) {
    const availableWidthPx = Math.max(wrap.clientWidth - 4, 320);
    // GAP GIGANTE (21/10, Matt: "o projeto vai pra cima ou pra baixo e essa
    // tela aumenta"): getBoundingClientRect().top é relativo à JANELA, então
    // com a página rolada pra baixo ele fica pequeno/negativo e a altura
    // calculada crescia o tanto que estava rolado. Cada redesenho (mover
    // módulo) com a página rolada aumentava o quadro -> página mais alta ->
    // dá pra rolar mais -> próximo redesenho aumenta mais. Soma o scroll pra
    // medir o topo na PÁGINA: a altura passa a ser sempre a mesma.
    const scrollY = (window.scrollY || window.pageYOffset || 0);
    const wrapTop = wrap.getBoundingClientRect().top + scrollY;
    // Tela cheia (14/10, Matt: "o quadro do projeto venha ate o fim da tela na
    // parte de baixo, independente do tamanho do monitor e proporcao"): vai
    // até 10 px do rodapé da janela, medido do topo do PRÓPRIO quadro — mesma
    // conta de ajustaAlturaTelaCheia (portal-06a). Fora dela, como sempre.
    // tela fixa (21/11) usa a mesma conta da tela cheia — ver projectTelaTravada, portal-06a
    const telaCheia = (typeof projectTelaTravada === 'function') ? projectTelaTravada() : document.body.classList.contains('proj-tela-cheia');
    const availableHeightPx = telaCheia
      ? Math.max(window.innerHeight - (container3d.getBoundingClientRect().top + scrollY) - 10, 300)
      : Math.max(window.innerHeight - wrapTop - 40, 480);
    container3d.style.width = Math.round(availableWidthPx) + 'px';
    container3d.style.height = Math.round(availableHeightPx) + 'px';
  }

  // A CÂMERA NÃO GIRA MAIS SOZINHA PRA ENCARAR A PAREDE (2026-08-13).
  //
  // activeIdx era o que fazia a câmera girar quase de frente pra parede em
  // edição (ACTIVE_WALL_BIAS em viewer3d_composition.js), inclusive ao inserir
  // um módulo. Nasceu pra resolver um problema real de 2026-07-26 — de perfil,
  // os módulos de uma parede se sobrepõem na tela e viram alvo impossível de
  // clicar —, mas o preço é a cena saltar debaixo da mão de quem está
  // trabalhando. E aquele problema mudou de figura: o clique errado tinha
  // outra causa (Raycaster.params.Line.threshold em metros, corrigido hoje),
  // então o viés deixou de ser necessário pra acertar o módulo.
  //
  // null = bissetriz pura, sempre: as paredes ficam simétricas e a câmera só
  // se move quando o usuário move. Pedido explícito do Matt: "quando módulo é
  // inserido a câmera mostra a parede, vamos desativar essa função".
  //
  // Pra reativar: `projectActiveWallIndex` no lugar de null (o resto da cadeia
  // — peso, bissetriz, fitKey — continua inteiro).
  const activeIdx = null;
  const ceilingMm = roomSettings.ceiling_mm;
  const activeWidthMm = getProjectWallWidthMm(activeIdx);
  if (dimsLabel) dimsLabel.textContent = `${formatDimension(activeWidthMm, unit)} x ${formatDimension(ceilingMm, unit)}`;

  if (!ViewerProjectEdit || !ViewerProjectEdit.available()
    || typeof Viewer3D === 'undefined' || !Viewer3D.buildStandaloneAssembly) {
    const container = document.getElementById('po-proj-canvas-3d-edit');
    if (container) container.innerHTML = `<p class="hint">${I18n.t('composition.not_available_3d')}</p>`;
    return;
  }

  ViewerProjectEdit.init('po-proj-canvas-3d-edit');
  // Ponte pro console do navegador. ViewerProjectEdit é `const` de módulo, e
  // const NÃO vira propriedade de window (ver a mesma armadilha em
  // supabaseClient) — sem esta linha não há como diagnosticar clique/câmera
  // pelo F12, que é justamente o que precisa quando o relato é "o clique pega
  // fora do móvel". Só leitura; nada no código usa este nome.
  if (typeof window !== 'undefined') window.__legnoViewerEdit = ViewerProjectEdit;
  ensurePhotoFrameOverlay('po-proj-canvas-3d-edit');
  // OrbitControls LIGADO (pedido do usuário 2026-07-26: "ainda sim nao ficou
  // facil de projetar... pode testar uma camera que mexe? zoom e rotacao" —
  // depois dos ajustes de raycasting/ângulo terem melhorado bastante mas não
  // resolvido de vez). Câmera automática continua sendo o ponto de partida
  // (fitKey abaixo), mas agora o cliente pode girar (botão direito) e dar
  // zoom (scroll) na hora se um ângulo específico ainda estiver difícil —
  // ver setControlsEnabled (viewer3d_composition.js) pra como o botão
  // ESQUERDO fica de fora do orbit (continua livre pro drag de módulo).
  // Chamado a cada render (idempotente) porque init() só roda de verdade na
  // 1ª vez (reaproveita o mesmo renderer depois).
  // 2026-08-08: passou a respeitar o MODO CÂMERA do toque (iPad) — no mouse
  // continua sempre ligado, exatamente como era. Ver applyProjectViewerControls.
  applyProjectViewerControls();

  // PAREDE OCULTA some do 3D junto com os móveis dela (2026-08-13, pedido do
  // Matt). É filtro de DESENHO: os slots continuam no projeto, no preço e no
  // pedido — some só o que é mostrado, pra dar de ver o interior do ambiente
  // sem a parede da frente atrapalhando.
  const wallsGeometry = getProjectWallGeometry().filter((w) => !w.oculta);
  const wallsData = wallsGeometry.map((wallGeo) => ({
    ...wallGeo,
    assemblies: buildProjectAssemblies(projectSlotsOnWall(wallGeo.wallIndex))
  }));
  // activeIdx (parede em edição no momento — abas/Vista Superior) inclina a
  // câmera automática pra encarar essa parede de frente, pedido do usuário
  // (2026-07-26: "nao consigo selecionar os modulos de tras, preciso
  // precisao pra poder projetar melhor"). Ver comentário grande em
  // renderFreeformWalls (viewer3d_composition.js).
  //
  // fitKey/keepCamera (pedido do usuário, "camera que mexe" acima) — esta
  // função roda de novo a CADA re-render da vista (arrastar/adicionar/
  // remover/esticar módulo, não só ao trocar de parede/forma) porque
  // renderProjectCanvas() sempre chama renderProjectCanvasFrontCorner()
  // inteira. Sem isso, girar/dar zoom manualmente seria desfeito no
  // instante seguinte, assim que qualquer outra edição disparasse um
  // re-render. Só reenquadra do zero quando a CHAVE muda (forma da parede
  // ou parede ativa diferente da última vez) — projectWallShape entra na
  // chave pra cobrir troca de forma mesmo se o índice numérico coincidir
  // (ex.: 'single'→'double' ambos podem ter activeIdx=0). Outros lugares que
  // trocam de projeto inteiro (resetProject/restoreFavoriteProject/
  // restoreGalleryPostAsProject) zeram project3DLastFitKey explicitamente
  // pra garantir reenquadramento mesmo se a chave calculada coincidir por
  // acaso com a de antes.
  // A chave inclui a QUANTIDADE de paredes desenhadas: sem isso, adicionar ou
  // remover parede no editor não reenquadraria (activeIdx virou constante), e
  // o ambiente novo ficaria fora de vista até alguém mexer na câmera.
  const fitKey = projectWallShape + '|' + activeIdx + '|' + projectWallSegments.length;
  const keepCamera = project3DLastFitKey === fitKey;
  project3DLastFitKey = fitKey;
  ViewerProjectEdit.renderFreeformWalls(wallsData, viewerRoomEnvConfig(), activeIdx, {
    keepCamera,
    // Módulos ILHA (soltos no chão, 2026-08-08) — não pertencem a parede
    // nenhuma, então entram por fora de wallsData (ver options.floorAssemblies
    // em renderFreeformWalls/viewer3d_composition.js).
    floorAssemblies: buildProjectAssemblies(projectFloorSlots()),
    // Botão "Cotas" (02/09) — liga as linhas de distância entre módulos
    // vizinhos da MESMA parede (ver buildProjectDimensionLines,
    // viewer3d_composition.js). Só módulos de parede nesta rodada — ver
    // comentário PENDENTE lá sobre ilha/Vista Superior.
    dimensionsEnabled: !!projectDimensionsOn,
    // Só o módulo selecionado / grupo selecionado (14/10) — ver
    // projectDimensionSelectionIds logo abaixo.
    dimensionSlotIds: projectDimensionSelectionIds()
  });
  projectDimSelKey = projectDimensionSelectionKey();

  // Readota o contorno de destaque (ver refreshProject3DHighlight) —
  // renderFreeformWalls troca TODOS os Groups por instâncias novas, então o
  // Group antigo que o contorno rastreava não existe mais na cena (ficaria
  // "preso"/desatualizado sem isto). Roda depois de QUALQUER render desta
  // vista, não importa a causa (arrastar, esticar, trocar de parede, add/
  // remover módulo) — mantém o destaque em sincronia sempre.
  refreshProject3DHighlight();

  attachProject3DEditDrag();
  // Rodapé "nome — medidas" da Vista de Canto (2026-09-11) — criado uma vez
  // só (mesmo padrão de ensurePhotoFrameOverlay), idempotente.
  if (typeof ensureProject3DStatusBar === 'function') ensureProject3DStatusBar();
  // Setas de redimensionamento (toque) — a cena acabou de ser reconstruída,
  // então elas precisam ser redesenhadas na posição nova do módulo
  // selecionado (ver refreshProject3DResizeArrows).
  refreshProject3DResizeArrows();
  refreshProjectSlotActions();
  // Grupo de módulos (2026-09-03) — mesmo motivo de refreshProject3DHighlight
  // acima: a cena foi reconstruída, então tanto o contorno de todo mundo
  // selecionado quanto a barra flutuante (contador/total/ações) precisam
  // readotar o Group novo / reposicionar.
  if (typeof refreshProject3DMultiHighlight === 'function') refreshProject3DMultiHighlight();
  if (typeof refreshProjectGroupToolbar === 'function') refreshProjectGroupToolbar();
  // Camadas (02/09) — renderFreeformWalls troca TODOS os Groups por
  // instâncias novas a cada render, então tanto o estado de visibilidade
  // quanto a lista de papéis em uso precisam ser reaplicados/recalculados
  // depois de QUALQUER render desta vista (mesmo motivo de
  // refreshProject3DHighlight logo acima).
  if (typeof applyProjectLayerVisibility === 'function') applyProjectLayerVisibility();
  if (typeof refreshProjectLayersMenu === 'function') refreshProjectLayersMenu();
  // Junção de rodapé/gola → preço e pedido (2026-10-18) — a cena nova diz
  // quais peças viraram uma só; ver syncProjectBaseboardJoinsFromViewer.
  if (typeof syncProjectBaseboardJoinsFromViewer === 'function') {
    try { syncProjectBaseboardJoinsFromViewer(); } catch (e) { console.warn('[junção]', e); }
  }
  // Mapa de calor de preço (13/10) — mesma razão: os Groups são novos a cada render
  if (typeof applyProjectHeatmap === 'function') applyProjectHeatmap();
  // Vista com Cotas (2026-09-17) — mesmo motivo de Camadas acima: a cena
  // trocou de Groups, reaplica o isolamento por parede e mantém a lista de
  // paredes do painel em dia (parede pode ter sido adicionada/removida).
  if (typeof applyProjectDimViewIsolation === 'function') applyProjectDimViewIsolation();
  if (typeof refreshProjectDimViewMenu === 'function') refreshProjectDimViewMenu();
  // Cotas (02/09) — a cena inteira foi trocada por Groups novos
  // (renderFreeformWalls), então as âncoras que refreshProjectDimensionLabels
  // rastreava não existem mais; reconta do zero a cada render.
  if (typeof refreshProjectDimensionLabels === 'function') refreshProjectDimensionLabels();
}

// Estado do arraste em andamento na Vista de Canto 3D — null quando nenhum
// arraste está rolando. Um só de cada vez (não precisa de Map por
// pointerId: esta cena não tem multi-touch/dedos múltiplos previsto).
let projectDrag3DState = null;
// Encerra o arraste em andamento — apontada pro endDrag3D de dentro de
// attachProject3DEditDrag (ver lá). Existe porque o pointermove precisa
// conseguir encerrar o gesto quando descobre que o botão já foi solto, e ele
// está no mesmo escopo, mas a rede de segurança de window/blur não.
let finishProject3DDrag = function () { projectDrag3DState = null; };

// CONTORNO VERMELHO = MÓDULO SELECIONADO (2026-08-12)
// ==========================================================================
// Era hover: o contorno seguia o mouse e sumia quando o ponteiro saía de
// cima. Reclamação do Matt: "quando eu clicar no modulo e ele ficar vermelho,
// quando o mouse sair de cima dele ele precisa permanecer clicado e nao pode
// selecionar outros modulos sem clique... isso perde totalmente meu
// controle". Agora o contorno é o espelho de selectedProjectSlotId — só muda
// com CLIQUE (num outro módulo, ou na parede/vazio, que desseleciona).
//
// Passar o mouse por cima continua trocando o CURSOR (grab/ew-resize/
// ns-resize, ver o pointermove), que é o aviso de "o que um clique aqui
// faria" sem mexer em seleção nenhuma.
//
// Precisa ser chamado depois de todo re-render da cena: renderFreeformWalls
// cria Groups novos e o contorno rastreia o Group, não o id.
function refreshProject3DHighlight() {
  if (typeof ViewerProjectEdit === 'undefined' || !ViewerProjectEdit.setHoverHighlight) return;
  const g = (selectedProjectSlotId != null && ViewerProjectEdit.findGroupBySlotId)
    ? ViewerProjectEdit.findGroupBySlotId(selectedProjectSlotId)
    : null;
  ViewerProjectEdit.setHoverHighlight(g || null);
  // Face conectada em amarelo (2026-09-11, portal-08-projetos-paredes.js) —
  // mesmo gatilho do contorno vermelho acima: toda seleção/deseleção/
  // re-render passa por aqui. typeof-guard pro caso raro de ordem de
  // carregamento (portal-08 carrega DEPOIS deste arquivo, mas na prática só
  // roda por evento, com tudo já carregado).
  if (typeof refreshProjectConnectedFaceHighlight === 'function') refreshProjectConnectedFaceHighlight();
  // Encaixe perfeito em verde (01/11, portal-08) — mesmo gatilho.
  if (typeof refreshProjectJoinHighlight === 'function') refreshProjectJoinHighlight();
  // Rodapé "nome — medidas" (2026-09-11, portal-08-projetos-paredes.js) —
  // mesmo gatilho, mesmo motivo do typeof-guard acima.
  if (typeof refreshProject3DStatusBar === 'function') refreshProject3DStatusBar();
}

// Contorno de TODOS os módulos da seleção múltipla (Ctrl+clique ou grupo
// salvo, ver projectMultiSelectIds) — aditivo ao contorno único acima (que
// continua marcando o último clicado normalmente). Com menos de 2
// selecionados não tem "grupo" pra desenhar (1 selecionado já é coberto
// pelo contorno único de sempre).
function refreshProject3DMultiHighlight() {
  if (typeof ViewerProjectEdit === 'undefined' || !ViewerProjectEdit.setMultiHighlight) return;
  if (projectMultiSelectIds.size < 2) {
    ViewerProjectEdit.setMultiHighlight(null);
    if (typeof refreshProject3DStatusBar === 'function') refreshProject3DStatusBar();
    return;
  }
  const groups = Array.from(projectMultiSelectIds)
    .map((id) => ViewerProjectEdit.findGroupBySlotId(id))
    .filter(Boolean);
  ViewerProjectEdit.setMultiHighlight(groups);
  // tamanho total do grupo no rodapé (refreshProject3DStatusBar, portal-08)
  if (typeof refreshProject3DStatusBar === 'function') refreshProject3DStatusBar();
}

// Chave da última vez que a câmera da Vista de Canto 3D foi reenquadrada
// automaticamente (forma da parede + parede ativa) — ver keepCamera em
// renderProjectCanvasFrontCorner. null força reenquadrar na próxima chamada
// (usado por resetProject/restoreFavoriteProject/restoreGalleryPostAsProject,
// que trocam o projeto INTEIRO — não dá pra confiar só na chave coincidir ou
// não, o bounding box pode ter mudado completamente mesmo com a mesma forma/
// parede ativa de antes).
let project3DLastFitKey = null;

// Classifica o que um AGARRE (pointerdown OU só hover, sem clicar) nesse
// ponto do módulo resultaria: mover o módulo inteiro, ou esticar largura/
// altura — mesma lógica usada tanto pra decidir o modo de verdade
// (pointerdown, ver attachProject3DEditDrag) quanto só pra trocar o CURSOR
// no hover (pedido do usuário: "nao sei se o comando sera arrastar o modulo
// ou esticar ele"), sem duplicar a régua de detecção de borda duas vezes.
// Quais eixos deste módulo aceitam redimensionar — extraído de
// classifyProject3DGrab (2026-08-08) porque as SETAS 3D de toque (ver
// refreshProject3DResizeArrows) precisam exatamente da mesma régua: "nos
// sentidos permitidos", nas palavras do pedido. Medida travada
// (width_locked/height_locked) só é redimensionável se houver 2+ valores
// cadastrados pra pular entre eles (ver widthPresetsMm/heightPresetsMm).
// FAIXA DE ESPESSURA NÃO É MEDIDA (24/11, Matt, seta de cima/baixo num
// "Painel 3/4 · Horizontal": "essa seta de espessura nem deveria estar aí, só
// tem uma espessura"). Os painéis cadastram a espessura como faixa 18..19,5
// (plywood × EGGER, quem decide é a cor), e "mín ≠ máx" dava seta. Faixa de
// até 5 mm = espessura da chapa, não algo que o cliente estica.
const PROJECT_FAIXA_ESPESSURA_MM = 5;
function projectFaixaEsticavel(min, max) {
  const a = Number(min), b = Number(max);
  return a !== b && !(Math.abs(b - a) <= PROJECT_FAIXA_ESPESSURA_MM);
}
function projectSlotResizableAxes(slot) {
  const widthPresetsMm = slot.widthPresetsMm || [];
  const heightPresetsMm = slot.heightPresetsMm || [];
  return {
    width: slot.module.width_locked
      ? widthPresetsMm.length > 1
      : projectFaixaEsticavel(slot.module.width_min_mm, slot.module.width_max_mm),
    height: slot.module.height_locked
      ? heightPresetsMm.length > 1
      : projectFaixaEsticavel(slot.module.height_min_mm, slot.module.height_max_mm),
    // PROFUNDIDADE: travada no cadastro (30/12) só ganha seta com 2+ valores;
    // livre, o critério é "o mín é diferente do máx".
    depth: moduleDepthTravada(slot.module)
      ? moduleDepthTravada(slot.module).length > 1
      : projectFaixaEsticavel(slot.module.depth_min_mm, slot.module.depth_max_mm)
  };
}

function classifyProject3DGrab(slot, grabAlongMm, grabHeightMm) {
  const widthMm = Number(slot.width_mm || 0);
  const heightMm = Number(slot.height_mm || 0);
  const axes = projectSlotResizableAxes(slot);
  const widthResizable = axes.width;
  const heightResizable = axes.height;
  const localLeftMm = grabAlongMm - Number(slot.x_mm || 0);
  const localRightMm = widthMm - localLeftMm;
  const localTopMm = (Number(slot.floor_height_mm || 0) + heightMm) - grabHeightMm;
  const EDGE_ZONE_W_MM = clamp(widthMm * 0.18, 25, 60);
  const EDGE_ZONE_H_MM = clamp(heightMm * 0.18, 25, 60);

  // Ilha no chão: as bordas do módulo não estão num plano de parede nenhum
  // (grabAlongMm/grabHeightMm seriam coordenadas de outro referencial), então
  // agarrar sempre MOVE. Redimensionar ilha é pelas setas 3D (toque) ou pelo
  // painel da direita.
  if (isFloorSlot(slot)) return { dragMode: 'move', resizeAxis: null };

  if (widthResizable && localLeftMm <= EDGE_ZONE_W_MM) return { dragMode: 'resize', resizeAxis: 'width-left' };
  if (widthResizable && localRightMm <= EDGE_ZONE_W_MM) return { dragMode: 'resize', resizeAxis: 'width-right' };
  if (heightResizable && localTopMm <= EDGE_ZONE_H_MM) return { dragMode: 'resize', resizeAxis: 'height-top' };
  return { dragMode: 'move', resizeAxis: null };
}

// ==========================================================================
// SETAS DE REDIMENSIONAMENTO EM 3D (toque) — 2026-08-08
// ==========================================================================
// Pedido do usuário (iPad): "clique rapido no modulo (tela travada) mantem o
// vermelho envolta pra mostrar que esta selecionado, ele abre setas pra
// redimencionamento nos sentidos permitidos". No mouse, esticar é agarrar a
// borda do módulo (classifyProject3DGrab) com o cursor mudando pra ↔/↕ como
// pista — no dedo não existe cursor nem precisão de borda, então a alça
// precisa ser um objeto visível de verdade na cena.
//
// A geometria é calculada AQUI (não no viewer) porque só portal.js conhece a
// parede em que o módulo está e o que ele pode ou não esticar; o viewer só
// desenha e devolve qual seta foi tocada (setResizeArrows/pickResizeArrowAt em
// viewer3d_composition.js).
const PROJECT_ARROW_GAP_M = 0.06; // folga entre a face do módulo e o início da seta
// PAINÉIS COM SETA DOS DOIS LADOS E NAS DUAS ALTURAS (2026-11-16, Matt, com um
// painel lateral selecionado: "todos painéis devem ter setas nos dois lados, e
// nas duas alturas, pra controlar melhor"). Painel ganha a seta de BAIXO
// ('height-bottom': o topo fica parado, a base sobe/desce) e, solto no piso,
// a seta de TRÁS ('depth-back': a frente fica parada). Só painel — num módulo
// de chão a seta de baixo tiraria o móvel do piso sem querer.
function projectSlotEhPainel(slot) {
  const m = (slot && slot.module) || {};
  return /pain[eé]|panel/i.test(String(m.family || '')) || /painel|panel/i.test(String(m.name || ''));
}
// SUSPENSO TAMBÉM GANHA A SETA DE BAIXO (16/12, Matt, numa Floating Vanity:
// "ele deve ter seta embaixo também já que é floating, e não pode mexer no
// lado oposto da seta, arruma isso em tudo que estiver assim"). Todo módulo
// fora do chão (floating, aéreo, qualquer coisa pendurada) tem a base livre,
// então ganha a seta de BAIXO igual ao painel: a base anda e o topo fica.
// Módulo apoiado no chão continua sem ela (tiraria o móvel do piso).
function projectSlotTemSetaBaixo(slot) {
  if (!slot) return false;
  if (projectSlotEhPainel(slot)) return true;
  return Number(slot.floor_height_mm || 0) > 0.5;
}
function refreshProject3DResizeArrows() {
  if (!ViewerProjectEdit || !ViewerProjectEdit.setResizeArrows) return;
  projectCanto45Marcas = null;   // cotas do canto 45° no 3D: só voltam se a seta da porta for desenhada
  // Peça selecionada por duplo clique: as setas são DELA (ver
  // refreshProjectPieceArrows, no fim deste arquivo).
  if (typeof projectSelectedPiece !== 'undefined' && projectSelectedPiece
    && !projectCameraModeOn && refreshProjectPieceArrows()) return;
  // Setas em TODO dispositivo (mudou em 2026-08-08, 2ª rodada). Nasceram só
  // pro toque, mas o pedido "nas setas, 2 cliques" veio marcado como AMBOS —
  // e no mouse a única forma de esticar era agarrar a borda invisível do
  // módulo (classifyProject3DGrab), coisa que ninguém descobre sem ser
  // avisado. Com alça visível, o gesto fica igual nos dois e o duplo clique
  // tem onde acontecer. O agarre de borda continua funcionando em paralelo.
  const slot = (selectedProjectSlotId != null)
    ? projectSlots.find((s) => s.id === selectedProjectSlotId)
    : null;
  if (!slot) {
    // PAREDE SELECIONADA, sem módulo nenhum (2026-09-11, pedido do Matt:
    // "clicar nas paredes e arrastar igual ao que faco nos cabinets") —
    // setas nas duas PONTAS da parede pra esticar o comprimento (ver
    // handleProjectWallResize3DMove, portal-08-projetos-paredes.js). Nunca
    // ao mesmo tempo que as setas de módulo (selectProjectRoomFace/
    // selectProjectSlot já garantem que só um dos dois está selecionado).
    if (!projectCameraModeOn && typeof projectSelectedRoomFace !== 'undefined'
      && projectSelectedRoomFace && projectSelectedRoomFace.kind === 'wall'
      && typeof getProjectWallGeometry === 'function') {
      const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === projectSelectedRoomFace.wallIndex);
      if (wallGeo) {
        const midY = ((roomSettings && roomSettings.ceiling_mm) || 2600) / 1000 / 2;
        const rightOff = wallGeo.widthM + PROJECT_ARROW_GAP_M;
        const spec = [
          {
            axis: 'wall-end-right',
            dir: { x: wallGeo.alongDirX, y: 0, z: wallGeo.alongDirZ },
            position: { x: wallGeo.originX + wallGeo.alongDirX * rightOff, y: midY, z: wallGeo.originZ + wallGeo.alongDirZ * rightOff }
          },
          {
            axis: 'wall-end-left',
            dir: { x: -wallGeo.alongDirX, y: 0, z: -wallGeo.alongDirZ },
            position: { x: wallGeo.originX - wallGeo.alongDirX * PROJECT_ARROW_GAP_M, y: midY, z: wallGeo.originZ - wallGeo.alongDirZ * PROJECT_ARROW_GAP_M }
          }
        ];
        ViewerProjectEdit.setResizeArrows(spec, projectIsTouchDevice());
        return;
      }
    }
    ViewerProjectEdit.setResizeArrows(null);
    return;
  }
  if (projectCameraModeOn) { ViewerProjectEdit.setResizeArrows(null); return; }

  const axes = projectSlotResizableAxes(slot);
  const spec = [];
  const heightM = Number(slot.height_mm || 0) / 1000;
  const widthM = Number(slot.width_mm || 0) / 1000;
  const baseY = Number(slot.floor_height_mm || 0) / 1000;

  if (isFloorSlot(slot)) {
    // Ilha: as setas de largura seguem o eixo local X do módulo (girado por
    // floor_rotation_deg), não um eixo de parede.
    const rot = (Number(slot.floor_rotation_deg || 0) * Math.PI) / 180;
    const ax = { x: Math.cos(rot), y: 0, z: -Math.sin(rot) }; // eixo local +X no mundo
    const cx = Number(slot.floor_x_mm || 0) / 1000;
    const cz = Number(slot.floor_z_mm || 0) / 1000;
    const midY = baseY + heightM / 2;
    if (axes.width) {
      const off = widthM / 2 + PROJECT_ARROW_GAP_M;
      spec.push({ axis: 'width-right', dir: ax, position: { x: cx + ax.x * off, y: midY, z: cz + ax.z * off } });
      spec.push({ axis: 'width-left', dir: { x: -ax.x, y: 0, z: -ax.z }, position: { x: cx - ax.x * off, y: midY, z: cz - ax.z * off } });
    }
    if (axes.height) {
      spec.push({ axis: 'height-top', dir: { x: 0, y: 1, z: 0 }, position: { x: cx, y: baseY + heightM + PROJECT_ARROW_GAP_M, z: cz } });
      if (projectSlotTemSetaBaixo(slot)) spec.push({ axis: 'height-bottom', dir: { x: 0, y: -1, z: 0 }, position: { x: cx, y: baseY - PROJECT_ARROW_GAP_M, z: cz } });
    }
    if (axes.depth) {
      // Eixo local +Z da ilha (perpendicular ao +X já calculado acima).
      const az = { x: Math.sin(rot), y: 0, z: Math.cos(rot) };
      const offD = Number(slot.depth_mm || 0) / 2000 + PROJECT_ARROW_GAP_M;
      spec.push({ axis: 'depth-front', dir: az, position: { x: cx + az.x * offD, y: midY, z: cz + az.z * offD } });
      if (projectSlotEhPainel(slot)) spec.push({ axis: 'depth-back', dir: { x: -az.x, y: 0, z: -az.z }, position: { x: cx - az.x * offD, y: midY, z: cz - az.z * offD } });
    }
    projectCanto45PushArrow(slot, spec);
    ViewerProjectEdit.setResizeArrows(spec, projectIsTouchDevice());
    return;
  }

  const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === Number(slot.wall_index || 0));
  if (!wallGeo) { ViewerProjectEdit.setResizeArrows(null); return; }
  // Ponto no MUNDO a partir de "quanto ao longo da parede" + "que altura" —
  // mesma decomposição origin + alongDir*along + intoDir*depth já usada pra
  // posicionar os módulos (ver renderFreeformWalls).
  const depthOffM = Number(slot.depth_mm || 0) / 2000 + Number(slot.z_order || 0) * 0.004;
  const worldAt = (alongM, y) => ({
    x: wallGeo.originX + wallGeo.alongDirX * alongM + wallGeo.intoDirX * depthOffM,
    y,
    z: wallGeo.originZ + wallGeo.alongDirZ * alongM + wallGeo.intoDirZ * depthOffM
  });
  const x0M = Number(slot.x_mm || 0) / 1000;
  const midY = baseY + heightM / 2;
  if (axes.width) {
    spec.push({
      axis: 'width-right',
      dir: { x: wallGeo.alongDirX, y: 0, z: wallGeo.alongDirZ },
      position: worldAt(x0M + widthM + PROJECT_ARROW_GAP_M, midY)
    });
    spec.push({
      axis: 'width-left',
      dir: { x: -wallGeo.alongDirX, y: 0, z: -wallGeo.alongDirZ },
      position: worldAt(x0M - PROJECT_ARROW_GAP_M, midY)
    });
  }
  if (axes.height) {
    spec.push({
      axis: 'height-top',
      dir: { x: 0, y: 1, z: 0 },
      position: worldAt(x0M + widthM / 2, baseY + heightM + PROJECT_ARROW_GAP_M)
    });
    if (projectSlotTemSetaBaixo(slot)) {
      spec.push({ axis: 'height-bottom', dir: { x: 0, y: -1, z: 0 }, position: worldAt(x0M + widthM / 2, baseY - PROJECT_ARROW_GAP_M) });
    }
  }
  if (axes.depth) {
    // Aponta pra DENTRO do ambiente (intoDir da parede), saindo da face da
    // frente do módulo — é o sentido em que a profundidade cresce.
    const frenteM = Number(slot.depth_mm || 0) / 1000 + PROJECT_ARROW_GAP_M;
    spec.push({
      axis: 'depth-front',
      dir: { x: wallGeo.intoDirX, y: 0, z: wallGeo.intoDirZ },
      position: {
        x: wallGeo.originX + wallGeo.alongDirX * (x0M + widthM / 2) + wallGeo.intoDirX * frenteM,
        y: midY,
        z: wallGeo.originZ + wallGeo.alongDirZ * (x0M + widthM / 2) + wallGeo.intoDirZ * frenteM
      }
    });
  }
  projectCanto45PushArrow(slot, spec);
  // Alvo generoso só no dedo — no mouse, área grande vira imprecisão.
  ViewerProjectEdit.setResizeArrows(spec, projectIsTouchDevice());
}

// Enquadra UM módulo de frente na Vista de Canto 3D (duplo clique nele,
// 2026-08-13). A direção de onde a câmera olha:
//   * módulo de parede — de frente pra parede dele (o contrário do intoDir,
//     que aponta pra dentro do ambiente), com uma leve inclinação de cima pra
//     não ficar um desenho técnico chapado;
//   * ilha — mantém a direção atual da câmera, só aproxima e centraliza (uma
//     ilha não tem "frente" definida pelo ambiente; a frente dela depende do
//     giro que o próprio cliente deu).
function frameProjectSlotFront(slot) {
  if (!ViewerProjectEdit || !ViewerProjectEdit.frameGroupFront) return;
  const g = ViewerProjectEdit.findGroupBySlotId(slot.id);
  if (!g) return;
  let dir = null;
  if (!isFloorSlot(slot)) {
    const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === Number(slot.wall_index || 0));
    if (wallGeo) dir = { x: wallGeo.intoDirX, y: 0.16, z: wallGeo.intoDirZ };
  }
  if (!dir) {
    const cam = ViewerProjectEdit.getCameraState && ViewerProjectEdit.getCameraState();
    if (cam && cam.position && cam.target) {
      dir = {
        x: cam.position.x - cam.target.x,
        y: cam.position.y - cam.target.y,
        z: cam.position.z - cam.target.z
      };
    } else {
      dir = { x: 0, y: 0.3, z: 1 };
    }
  }
  ViewerProjectEdit.frameGroupFront(g, dir);
  refreshProject3DResizeArrows();
}

// ==========================================================================
// ESTICAR ATÉ ENCOSTAR (duplo clique na seta) — 2026-08-08
// ==========================================================================
// Pedido do usuário: "nas setas, quando dar 2 cliques na seta, o modulo pode
// ir ate encostar na primeira colisao. se tiver recurso de chegar ate la" —
// confirmado por pergunta que é ESTICAR (não andar): a borda daquele lado
// cresce até tocar o vizinho, "preenchendo o vão". O "se tiver recurso" está
// respeitado de graça: quem aplica a medida é updateProjectSlotDimension /
// updateProjectSlotWidthFromLeft, que já clampam no min/max do módulo (e a
// altura também no pé direito) — pedir 3m numa peça que vai até 900mm resulta
// em 900mm, não em erro.
//
// "Primeira colisão" = a borda mais próxima, NAQUELE sentido, entre os módulos
// da mesma parede cuja faixa perpendicular se cruza com a deste (dois móveis
// em alturas que não se cruzam não se estorvam), com a própria parede como
// último obstáculo. Independe do botão Colisão estar ligado: aqui o usuário
// pediu explicitamente pra encostar, não é uma trava de arraste.
const PROJECT_TOUCH_GAP_EPS_MM = 0.5;
// 2026-11-24 (Matt: "sempre que eu der 2 cliques em uma seta de esticar um
// móvel quero que vá até seu máximo ou pare na primeira colisão que
// encontrar, nos sentidos altura e largura. Funciona pra 100% dos objetos com
// setas"). Antes só módulo de PAREDE e só contra vizinho da MESMA parede (canto
// com a parede do lado, ilha e painel solto ficavam de fora; ilha não esticava).
// Agora é a MESMA régua 3D da colisão do arraste (projectSlotCollisionBox3D x
// projectAllOtherSlotWorldBoxes: qualquer parede, ilha, painel, e as próprias
// paredes): busca binária da maior medida até o máximo do módulo
// (projectSlotClampedDimensionMm) sem tocar em nada que já não estava tocando.
// Módulo de parede ainda para na ponta útil da parede. Medida travada (presets)
// cai no maior preset que cabe. A régua antiga (só a mesma parede) continua
// como reserva se faltar alguma função.
function stretchProjectSlotToCollision(slot, axis) {
  const eixos = ['width-right', 'width-left', 'height-top', 'height-bottom'];
  if (!slot || !eixos.includes(axis)) return false;
  if (typeof projectSlotCollisionBox3D !== 'function' || typeof projectAllOtherSlotWorldBoxes !== 'function'
    || typeof slotsOverlap3D !== 'function') {
    return stretchProjectSlotToCollisionAntigo(slot, axis);
  }
  const largura = axis.indexOf('width') === 0;
  const dimKey = largura ? 'width' : 'height';
  const ilha = isFloorSlot(slot);
  const snap = {
    x_mm: slot.x_mm, floor_height_mm: slot.floor_height_mm, floor_x_mm: slot.floor_x_mm,
    floor_z_mm: slot.floor_z_mm, width_mm: slot.width_mm, height_mm: slot.height_mm
  };
  const x0 = Number(slot.x_mm || 0), y0 = Number(slot.floor_height_mm || 0);
  const w0 = Number(slot.width_mm || 0), h0 = Number(slot.height_mm || 0);
  const d0 = largura ? w0 : h0;
  const topo = y0 + h0;
  // eixo da largura da ilha no mundo (mesma conta do arraste pela seta)
  const rot = (Number(slot.floor_rotation_deg || 0) * Math.PI) / 180;
  const axX = Math.cos(rot), axZ = -Math.sin(rot);
  const dirIlha = axis === 'width-left' ? -1 : 1;
  const ancX = Number(slot.floor_x_mm || 0) - dirIlha * axX * (w0 / 2);
  const ancZ = Number(slot.floor_z_mm || 0) - dirIlha * axZ * (w0 / 2);

  // máximo do módulo (mín/máx, furadeira, plywood, presets)
  let dMax = projectSlotClampedDimensionMm(slot, dimKey, 1e7);
  if (axis === 'height-bottom') dMax = Math.min(dMax, topo);           // base no chão
  if (!ilha && largura && typeof projectWallSlotXBoundsMm === 'function') {
    const xb = projectWallSlotXBoundsMm(slot);
    const fimUtil = xb.max + w0, iniUtil = xb.min;                    // pontas úteis da parede
    dMax = Math.min(dMax, axis === 'width-right' ? fimUtil - x0 : (x0 + w0) - iniUtil);
  }
  if (!(dMax > d0 + 0.5)) return false;

  const aplicaTemp = (d) => {
    if (axis === 'width-right') {
      slot.width_mm = d;
      if (ilha) { slot.floor_x_mm = ancX + axX * d / 2; slot.floor_z_mm = ancZ + axZ * d / 2; }
    } else if (axis === 'width-left') {
      slot.width_mm = d;
      if (ilha) { slot.floor_x_mm = ancX - axX * d / 2; slot.floor_z_mm = ancZ - axZ * d / 2; }
      else slot.x_mm = x0 + w0 - d;
    } else if (axis === 'height-top') {
      slot.height_mm = d;
    } else {
      slot.height_mm = d; slot.floor_height_mm = Math.max(0, topo - d);
    }
  };
  const restaura = () => Object.assign(slot, snap);
  const EPS = (typeof PROJECT_COLLISION_EPS_MM !== 'undefined') ? PROJECT_COLLISION_EPS_MM : 0.5;
  let obst = [];
  try {
    const caixa0 = projectSlotCollisionBox3D(slot);
    obst = (projectAllOtherSlotWorldBoxes(slot) || []).filter((o) => !slotsOverlap3D(caixa0, o, EPS));
  } catch (e) { obst = []; }
  const bate = (d) => {
    aplicaTemp(d);
    let b = null;
    try { b = projectSlotCollisionBox3D(slot); } catch (e) { b = null; }
    const r = !!b && obst.some((o) => slotsOverlap3D(b, o, EPS));
    restaura();
    return r;
  };
  let alvo = dMax;
  if (bate(dMax)) {
    let lo = d0, hi = dMax;
    for (let i = 0; i < 30 && hi - lo > 0.05; i++) {
      const mid = (lo + hi) / 2;
      if (bate(mid)) hi = mid; else lo = mid;
    }
    // a colisão tolera EPS de sobreposição — tira ela pra parar ENCOSTADO, não 0,4 mm dentro
    alvo = Math.floor((lo - EPS) * 10) / 10;
  }
  // medida travada: o maior preset que cabe (o clamp escolheria o mais PERTO,
  // que pode passar do obstáculo)
  const m = slot.module || {};
  const travado = largura ? m.width_locked : m.height_locked;
  const pres = (largura ? slot.widthPresetsMm : slot.heightPresetsMm) || [];
  if (travado && pres.length) {
    const cabem = pres.filter((v) => v <= alvo + 0.5);
    if (!cabem.length) return false;
    alvo = Math.max.apply(null, cabem);
  }
  if (!(alvo > d0 + 0.5)) return false;

  if (axis === 'width-right') {
    if (ilha) { slot.floor_x_mm = ancX + axX * alvo / 2; slot.floor_z_mm = ancZ + axZ * alvo / 2; }
    updateProjectSlotDimension(slot, 'width', alvo);
  } else if (axis === 'width-left') {
    if (ilha) {
      slot.floor_x_mm = ancX - axX * alvo / 2; slot.floor_z_mm = ancZ - axZ * alvo / 2;
      updateProjectSlotDimension(slot, 'width', alvo);
    } else updateProjectSlotWidthFromLeft(slot, alvo);
  } else if (axis === 'height-top') {
    updateProjectSlotDimension(slot, 'height', alvo);
  } else {
    const nova = projectSlotClampedDimensionMm(slot, 'height', alvo);
    if (!(nova > 0) || nova > topo + 0.01) return false;
    slot.floor_height_mm = Math.max(0, topo - nova);
    updateProjectSlotDimension(slot, 'height', nova);
  }
  return true;
}

// Régua antiga (até 23/11): só vizinhos da mesma parede. Reserva.
function stretchProjectSlotToCollisionAntigo(slot, axis) {

  // Ilha no chão fica de fora: "vão até o vizinho" pressupõe uma parede como
  // régua e vizinhos alinhados nela — solto no meio do ambiente isso não
  // existe. Esticar ilha continua sendo arrastando a seta ou pelo painel.
  if (isFloorSlot(slot)) return false;

  // painel de parede x módulo na frente: camadas diferentes, não se limitam
  const others = projectSlotsSameWallExcluding(slot).filter((s) => projectSameWallLayer(slot, s));
  const x0 = Number(slot.x_mm || 0);
  const w = Number(slot.width_mm || 0);
  const y0 = Number(slot.floor_height_mm || 0);
  const h = Number(slot.height_mm || 0);
  const wallWidthMm = getProjectWallWidthMm(Number(slot.wall_index || 0));
  // Faixas que se cruzam: só conta como obstáculo quem divide altura com este
  // módulo (pros eixos de largura) ou divide largura com ele (pro eixo da
  // altura). EPS evita que um vizinho apenas ENCOSTADO na borda conte como
  // sobreposição de faixa.
  const sharesRow = (s) => (y0 < Number(s.floor_height_mm || 0) + Number(s.height_mm || 0) - PROJECT_TOUCH_GAP_EPS_MM)
    && (y0 + h > Number(s.floor_height_mm || 0) + PROJECT_TOUCH_GAP_EPS_MM);
  const sharesColumn = (s) => (x0 < Number(s.x_mm || 0) + Number(s.width_mm || 0) - PROJECT_TOUCH_GAP_EPS_MM)
    && (x0 + w > Number(s.x_mm || 0) + PROJECT_TOUCH_GAP_EPS_MM);

  if (axis === 'width-right') {
    let limit = wallWidthMm;
    others.forEach((s) => {
      if (!sharesRow(s)) return;
      const left = Number(s.x_mm || 0);
      if (left >= x0 + w - PROJECT_TOUCH_GAP_EPS_MM) limit = Math.min(limit, left);
    });
    const target = limit - x0;
    if (!(target > 0)) return false;
    updateProjectSlotDimension(slot, 'width', target);
    return true;
  }

  if (axis === 'width-left') {
    let limit = 0;
    others.forEach((s) => {
      if (!sharesRow(s)) return;
      const right = Number(s.x_mm || 0) + Number(s.width_mm || 0);
      if (right <= x0 + PROJECT_TOUCH_GAP_EPS_MM) limit = Math.max(limit, right);
    });
    // A borda DIREITA fica ancorada (é o outro lado que anda) — mesma
    // convenção de updateProjectSlotWidthFromLeft, que recebe a largura nova.
    const target = (x0 + w) - limit;
    if (!(target > 0)) return false;
    updateProjectSlotWidthFromLeft(slot, target);
    return true;
  }

  if (axis === 'height-top') {
    // Sem vizinho acima, o limite é o teto útil — updateProjectSlotDimension
    // já aplica essa mesma régua (pé direito − afastamento − rodapé) sozinho,
    // então pedir Infinity aqui é seguro e evita duplicar a fórmula.
    let limit = Infinity;
    others.forEach((s) => {
      if (!sharesColumn(s)) return;
      const bottom = Number(s.floor_height_mm || 0);
      if (bottom >= y0 + h - PROJECT_TOUCH_GAP_EPS_MM) limit = Math.min(limit, bottom);
    });
    const target = (limit === Infinity)
      ? Number(slot.module.height_max_mm || 0) || 100000
      : limit - y0;
    if (!(target > 0)) return false;
    updateProjectSlotDimension(slot, 'height', target);
    return true;
  }

  if (axis === 'height-bottom') {
    // Painel (16/11): desce a base até o vizinho de baixo ou até o chão; o
    // topo fica onde está.
    let limit = 0;
    others.forEach((s) => {
      if (!sharesColumn(s)) return;
      const top = Number(s.floor_height_mm || 0) + Number(s.height_mm || 0);
      if (top <= y0 + PROJECT_TOUCH_GAP_EPS_MM) limit = Math.max(limit, top);
    });
    const topo = y0 + h;
    const nova = projectSlotClampedDimensionMm(slot, 'height', topo - limit);
    if (!(nova > 0) || nova > topo + 0.01) return false;
    slot.floor_height_mm = Math.max(0, topo - nova);
    updateProjectSlotDimension(slot, 'height', nova);
    return true;
  }

  return false;
}

// ==========================================================================
// BOTÕES "DUPLICAR / REMOVER" SOBRE O MÓDULO SELECIONADO — 2026-08-08 (3ª rodada)
// ==========================================================================
// São DOM, não geometria 3D (ver o bloco em portal.html). Como a cena 3D é
// interativa (orbit, zoom, arraste), a posição na tela muda a todo instante —
// então enquanto houver módulo selecionado um laço de requestAnimationFrame
// reposiciona os botões. O laço só existe enquanto os botões estão visíveis
// (para sozinho quando some a seleção), e cada quadro faz duas escritas de
// style: barato o suficiente pra não competir com o render do Three.js.
//
// Alternativa descartada: recalcular só nos eventos (pointerup, wheel, render).
// O OrbitControls tem damping — a câmera continua se movendo DEPOIS do dedo
// sair, e os botões ficariam derrapando atrás dela.
let projectSlotActionsRafId = null;

function projectSlotActionsAnchorWorld(slot) {
  // Âncora: EMBAIXO do módulo, centrada (2026-08-13, pedido do Matt com
  // layout junto). Ficava no canto superior direito, onde disputava espaço
  // com a seta de altura e, em módulo alto, saía do enquadramento. Embaixo o
  // lugar é sempre livre — nenhuma seta mora ali — e a barra fica no caminho
  // natural do olhar, logo abaixo do que está selecionado.
  const baseY = Number(slot.floor_height_mm || 0) / 1000;
  // 18cm abaixo da base (era 10cm). O afastamento em MUNDO acompanha o zoom —
  // se ficasse só no CSS, a barra colaria no móvel ao aproximar a câmera.
  const y = Math.max(baseY - 0.18, 0.01);
  if (isFloorSlot(slot)) {
    const rot = (Number(slot.floor_rotation_deg || 0) * Math.PI) / 180;
    return {
      x: Number(slot.floor_x_mm || 0) / 1000,
      y,
      z: Number(slot.floor_z_mm || 0) / 1000
    };
  }
  const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === Number(slot.wall_index || 0));
  if (!wallGeo) return null;
  const alongM = (Number(slot.x_mm || 0) + Number(slot.width_mm || 0) / 2) / 1000;
  const depthOffM = Number(slot.depth_mm || 0) / 2000;
  return {
    x: wallGeo.originX + wallGeo.alongDirX * alongM + wallGeo.intoDirX * depthOffM,
    y,
    z: wallGeo.originZ + wallGeo.alongDirZ * alongM + wallGeo.intoDirZ * depthOffM
  };
}

// BARRA NUNCA EM CIMA DO MÓVEL (16/12, Matt: "preciso dar 2 cliques no
// rodapé pra editar"). Móvel de chão: a âncora (18 cm abaixo da base) vira o
// próprio piso, no meio da profundidade — na tela, a barra caía bem em cima
// do rodapé e o duplo clique ia pro botão, não pra peça. Agora a barra fica
// sempre abaixo do ponto mais baixo do móvel NA TELA (os 8 cantos da caixa
// projetados), com o mesmo afastamento de sempre (translate 24px do CSS).
function projectSlotScreenBottomY(slot) {
  let maxY = -Infinity;
  try {
    const b = projectSlotWorldBox3D(slot);
    if (!b) return maxY;
    const ax = Math.cos(b.angleRad), az = Math.sin(b.angleRad);
    [-1, 1].forEach((sa) => [-1, 1].forEach((si) => [b.yMin, b.yMax].forEach((y) => {
      const xMm = b.cx + ax * b.halfAlongMm * sa - az * b.halfIntoMm * si;
      const zMm = b.cz + az * b.halfAlongMm * sa + ax * b.halfIntoMm * si;
      const sc = ViewerProjectEdit.worldToClient({ x: xMm / 1000, y: y / 1000, z: zMm / 1000 });
      if (sc && isFinite(sc.y)) maxY = Math.max(maxY, sc.y);
    })));
  } catch (e) { /* sem caixa: fica a âncora */ }
  return maxY;
}
function refreshProjectSlotActions() {
  const el = document.getElementById('po-proj-slot-actions');
  if (!el) return;
  const wrap = document.getElementById('po-proj-canvas-3d-edit-wrap');
  const slot = (selectedProjectSlotId != null)
    ? projectSlots.find((s) => s.id === selectedProjectSlotId)
    : null;
  const visible = !!slot
    && !!wrap && wrap.offsetParent !== null      // só na Vista de Canto 3D
    && !projectCameraModeOn                       // em modo câmera o dedo é da câmera
    && !!ViewerProjectEdit && !!ViewerProjectEdit.worldToClient;

  if (!visible) {
    el.style.display = 'none';
    if (projectSlotActionsRafId) { cancelAnimationFrame(projectSlotActionsRafId); projectSlotActionsRafId = null; }
    return;
  }

  const tick = () => {
    projectSlotActionsRafId = null;
    const liveSlot = (selectedProjectSlotId != null)
      ? projectSlots.find((s) => s.id === selectedProjectSlotId)
      : null;
    const stillVisible = !!liveSlot && !!wrap && wrap.offsetParent !== null && !projectCameraModeOn;
    if (!stillVisible) { el.style.display = 'none'; return; }
    const anchor = projectSlotActionsAnchorWorld(liveSlot);
    const screen = anchor ? ViewerProjectEdit.worldToClient(anchor) : null;
    if (!screen) { el.style.display = 'none'; }
    else {
      el.style.display = 'flex';
      el.style.left = Math.round(screen.x) + 'px';
      el.style.top = Math.round(Math.max(screen.y, projectSlotScreenBottomY(liveSlot))) + 'px';
    }
    projectSlotActionsRafId = requestAnimationFrame(tick);
  };
  if (!projectSlotActionsRafId) projectSlotActionsRafId = requestAnimationFrame(tick);
}

// ==========================================================================
// BARRA FLUTUANTE DO GRUPO — contador, total e ações (2026-09-03)
// ==========================================================================
// Mesmo padrão de refreshProjectSlotActions logo acima (RAF + worldToClient
// a cada frame pra acompanhar giro/zoom da câmera) — só que ancorada no
// CENTRO da seleção múltipla inteira (média das posições de mundo dos
// membros, ver projectSlotWorldBox3D), não num módulo só. O CONTEÚDO
// (contador/total/botões) só é reconstruído quando a seleção muda de
// verdade (chamado explicitamente de toggleProjectMultiSelect/
// selectProjectSlot/deselectProjectSlot/create-duplicate-ungroup — nunca a
// cada frame do RAF, que só reposiciona).
let projectGroupToolbarRafId = null;

function projectGroupToolbarAnchorWorld(members) {
  if (!members.length) return null;
  let sumX = 0, sumZ = 0, minBaseY = Infinity;
  members.forEach((s) => {
    const box = projectSlotWorldBox3D(s);
    if (box) { sumX += box.cx; sumZ += box.cz; }
    minBaseY = Math.min(minBaseY, Number(s.floor_height_mm || 0));
  });
  const baseYM = (minBaseY === Infinity ? 0 : minBaseY) / 1000;
  return { x: sumX / members.length / 1000, y: Math.max(baseYM - 0.18, 0.01), z: sumZ / members.length / 1000 };
}

// "Grupo salvo por inteiro" = todo mundo que TEM aquele group_id está
// selecionado, e ninguém a mais — é a diferença entre "Criar grupo" (ainda
// avulso ou seleção parcial/mista) e "Desagrupar"/"Renomear" (já é um grupo
// de verdade, inteiro, na seleção).
function projectSelectionIsWholeSavedGroup(members) {
  const first = members[0];
  if (!first || !first.group_id) return false;
  const wholeGroup = projectSlots.filter((s) => s.group_id === first.group_id);
  return wholeGroup.length === members.length && wholeGroup.every((s) => projectMultiSelectIds.has(s.id));
}

function projectGroupToolbarContentHtml(members) {
  const n = members.length;
  const rel = (typeof collectProjectCostReport === 'function') ? collectProjectCostReport(members) : null;
  const seller = (typeof isSellerAccount === 'function') && isSellerAccount();
  const total = rel ? ((seller && typeof getDisplayPrice === 'function') ? getDisplayPrice(rel.totalVenda) : rel.totalVenda) : 0;
  const isWholeGroup = projectSelectionIsWholeSavedGroup(members);
  // Nome do grupo salvo entra ANTES do contador, só quando a seleção é o
  // grupo inteiro — uma seleção Ctrl+clique solta (ainda sem nome nenhum)
  // mostra só o contador/total, sem inventar rótulo.
  const nomePrefix = (isWholeGroup && members[0] && members[0].group_name)
    ? escapeHtmlCutlist(members[0].group_name) + ' · '
    : '';
  const countLabel = I18n.t('project.group_selected_count', { n: n })
    + ' · ' + I18n.t('project.group_total_label') + ' ' + formatMoney(total);
  const groupButtons = isWholeGroup
    ? '<button type="button" class="po-proj-group-toolbar-btn" data-group-action="rename">' + I18n.t('project.group_rename_btn') + '</button>'
      + '<button type="button" class="po-proj-group-toolbar-btn po-proj-group-toolbar-btn-danger" data-group-action="ungroup">' + I18n.t('project.group_ungroup_btn') + '</button>'
    : '<button type="button" class="po-proj-group-toolbar-btn" data-group-action="create">' + I18n.t('project.group_create_btn') + '</button>';
  return '<span class="po-proj-group-toolbar-label">' + nomePrefix + escapeHtmlCutlist(countLabel) + '</span>'
    + groupButtons
    + '<button type="button" class="po-proj-group-toolbar-btn" data-group-action="duplicate">' + I18n.t('project.group_duplicate_btn') + '</button>'
    + '<button type="button" class="po-proj-group-toolbar-btn" data-group-action="budget">' + I18n.t('project.group_budget_btn') + '</button>'
    // Favoritos (15/11, portal-39): guarda o grupo/seleção na galeria da conta.
    + (typeof window.openSaveFavoriteDialog === 'function'
      ? '<button type="button" class="po-proj-group-toolbar-btn" data-group-action="favorite">★ ' + ((window.LegnoFavoritos && window.LegnoFavoritos.t('fav_btn')) || 'Favoritar') + '</button>'
      : '');
}

// BARRA DO GRUPO — VIROU MENU DE BOTÃO DIREITO (2026-09-04, bug relatado
// pelo usuário: "depois fica essa aba bem na frente do modulo atrapalhando
// a visao. essa aba deve aparecer so clicando com botao direito. e depois
// some."). Antes ela aparecia SOZINHA (RAF perseguindo a âncora em 3D a
// cada quadro) sempre que 2+ módulos estavam selecionados — inclusive logo
// em cima do módulo que a pessoa queria olhar. Agora:
//   · openProjectGroupToolbarAt (chamada só pelo listener 'contextmenu' em
//     portal-08-projetos-paredes.js) é quem ABRE, plantada no ponto exato
//     do clique direito — sem RAF, sem perseguir câmera: é um menu, some
//     antes de a câmera se mexer de novo.
//   · refreshProjectGroupToolbar (chamada de toda mudança de seleção —
//     selectProjectSlot, deselectProjectSlot, toggleProjectMultiSelect — e
//     do fim de cada ação do próprio menu — criar/desagrupar/renomear/
//     duplicar/orçamento) agora só FECHA. Não tenta mais decidir "deveria
//     estar visível?": qualquer mudança de seleção invalida o menu aberto.
function refreshProjectGroupToolbar() {
  const el = document.getElementById('po-proj-group-toolbar');
  if (!el) return;
  el.style.display = 'none';
  el.innerHTML = '';
}

// Abre o menu ANCORADO no ponto do clique direito (clientX/clientY da tela,
// mesmo referencial de position:fixed que a barra já usava). Só abre com 2+
// módulos na seleção múltipla — com menos, quem chama (o listener de
// 'contextmenu') deixa o menu do sistema operacional aparecer normal.
function openProjectGroupToolbarAt(clientX, clientY) {
  const el = document.getElementById('po-proj-group-toolbar');
  if (!el) return;
  const members = Array.from(projectMultiSelectIds)
    .map((id) => projectSlots.find((s) => s.id === id))
    .filter(Boolean);
  if (members.length < 2) return;
  el.innerHTML = projectGroupToolbarContentHtml(members);
  el.style.left = Math.round(clientX) + 'px';
  el.style.top = Math.round(clientY) + 'px';
  el.style.display = 'flex';
}

// Clique nos botões da barra — delegado (um listener só, funciona mesmo com
// o innerHTML sendo reconstruído a cada mudança de seleção, ver
// refreshProjectGroupToolbar acima).
(function attachProjectGroupToolbarClicks() {
  const el = document.getElementById('po-proj-group-toolbar');
  if (!el) return;
  el.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-group-action]');
    if (!btn) return;
    const action = btn.dataset.groupAction;
    const ids = new Set(projectMultiSelectIds);
    if (action === 'create') {
      createProjectSlotGroup(ids);
    } else if (action === 'ungroup') {
      const first = projectSlots.find((s) => ids.has(s.id));
      const nome = (first && first.group_name) ? first.group_name : I18n.t('project.group_default_name');
      if (confirm(I18n.t('project.group_ungroup_confirm', { name: nome }))) ungroupProjectSlots(ids);
    } else if (action === 'rename') {
      renameProjectSlotGroup(ids);
    } else if (action === 'duplicate') {
      duplicateProjectSlotGroup(ids);
    } else if (action === 'budget') {
      if (typeof openMoneyModal === 'function') openMoneyModal(ids);
    } else if (action === 'favorite') {
      if (typeof window.openSaveFavoriteDialog === 'function') window.openSaveFavoriteDialog(ids);
    }
    if (typeof refreshProjectGroupToolbar === 'function') refreshProjectGroupToolbar();
  });
})();

// ==========================================================================
// COTAS (02/09) — botão liga/desliga (ver #po-proj-dims-btn, wiring em
// portal-08-projetos-paredes.js). A LINHA 3D de verdade é desenhada dentro
// de renderFreeformWalls (ver buildProjectDimensionLines,
// viewer3d_composition.js, só quando dimensionsEnabled) — esta função aqui
// só cuida do NÚMERO flutuante (DOM, não dá pra escrever texto legível
// direto no WebGL sem uma lib de fonte 3D à parte), reaproveitando o mesmo
// padrão de refreshProjectSlotActions logo acima (RAF + worldToClient a
// cada frame, pra acompanhar o giro/zoom da câmera).
let projectDimensionsOn = false;
let projectDimLabelsRafId = null;
// COTAS SÓ DO SELECIONADO (2026-10-14, Matt: "quero que esse botao funciona
// apenas pra item selecionado ou grupo"). Seleção múltipla/grupo vence; senão
// o módulo selecionado; nada selecionado = nenhuma cota.
function projectDimensionSelectionIds() {
  const ids = new Set();
  try { (projectMultiSelectIds || new Set()).forEach((id) => ids.add(id)); } catch (e) { /* ok */ }
  if (!ids.size && selectedProjectSlotId != null) ids.add(selectedProjectSlotId);
  // parede clicada (15/12) — mede a própria parede (ver buildSelectedWallDims)
  try {
    if (!ids.size && projectSelectedRoomFace && projectSelectedRoomFace.kind === 'wall') ids.add('wall:' + projectSelectedRoomFace.wallIndex);
  } catch (e) { /* ok */ }
  return ids;
}
function projectDimensionSelectionKey() {
  return Array.from(projectDimensionSelectionIds()).map(String).sort().join('|');
}
// Chave da seleção que as linhas atuais refletem — o RAF das etiquetas
// (abaixo) compara a cada frame e, se a seleção mudou por QUALQUER caminho
// (clique, grupo, Ctrl+clique, caixa, Esc), refaz só as linhas.
let projectDimSelKey = null;
function refreshProjectDimensionLabels() {
  const wrap3d = document.getElementById('po-proj-canvas-3d-edit-wrap');
  const container = document.getElementById('po-proj-dim-labels');
  if (!container) return;
  const stop = () => {
    container.innerHTML = '';
    if (projectDimLabelsRafId) { cancelAnimationFrame(projectDimLabelsRafId); projectDimLabelsRafId = null; }
  };
  if (!projectDimensionsOn || !wrap3d || wrap3d.offsetParent === null
      || !ViewerProjectEdit || !ViewerProjectEdit.getScene || !ViewerProjectEdit.worldToClient) {
    stop();
    return;
  }
  const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
  const tick = () => {
    projectDimLabelsRafId = null;
    if (!projectDimensionsOn || wrap3d.offsetParent === null) { stop(); return; }
    const selKey = projectDimensionSelectionKey();
    if (selKey !== projectDimSelKey && ViewerProjectEdit.refreshDimensionLines) {
      projectDimSelKey = selKey;
      ViewerProjectEdit.refreshDimensionLines(true, projectDimensionSelectionIds());
    }
    const scene = ViewerProjectEdit.getScene();
    const anchors = [];
    if (scene) {
      scene.traverse((obj) => {
        if (obj.userData && typeof obj.userData.dimGapMm === 'number') anchors.push(obj);
      });
    }
    // Reaproveita os <span> já existentes em vez de recriar tudo a cada
    // frame (60x/s) — só muda a quantidade quando o número de cotas muda de
    // verdade (módulo movido/adicionado/removido, ver renderProjectCanvasFrontCorner).
    while (container.children.length < anchors.length) {
      const span = document.createElement('span');
      span.className = 'po-proj-dim-label';
      container.appendChild(span);
    }
    while (container.children.length > anchors.length) container.removeChild(container.lastChild);
    anchors.forEach((anchor, i) => {
      const el = container.children[i];
      const screen = ViewerProjectEdit.worldToClient(anchor.position);
      if (!screen) { el.style.display = 'none'; return; }
      el.style.display = 'block';
      el.style.left = Math.round(screen.x) + 'px';
      el.style.top = Math.round(screen.y) + 'px';
      el.textContent = formatDimensionNumber(anchor.userData.dimGapMm, unit) + unitAbbrev(unit);
    });
    projectDimLabelsRafId = requestAnimationFrame(tick);
  };
  if (!projectDimLabelsRafId) projectDimLabelsRafId = requestAnimationFrame(tick);
}

// ==========================================================================
// RÉGUA MANUAL (2026-09-07) — NOVO RECURSO, pedido do Matt: "uma nova forma
// de medir com regua, quando clico eu clico nela, eu vou ate um ponto de
// intersecao das arestas clico nesse ponto e procuro o proximo ponto, ai
// clicando no ssegundo ele me da a cota na unidade de medida ajustada ao
// lado. essa informacao fica no desenho."
//
// Diferente das Cotas automáticas logo acima (distância ENTRE MÓDULOS
// vizinhos, calculada sozinha pelo layout): aqui o USUÁRIO escolhe os dois
// pontos, em qualquer canto visível da cena — ponto A, ponto B, aparece a
// distância real entre eles. O clique gruda no vértice mais próximo da
// peça/parede/piso atingido (ver pickSurfacePointAt em
// viewer3d_composition.js), que é o jeito prático de acertar "o canto onde
// duas arestas se encontram" sem ter que calcular interseção de aresta com
// aresta de verdade.
//
// SESSION-ONLY de propósito (não entra em user_projects nem nos slots): é
// uma régua de CONFERÊNCIA na tela, não um dado do projeto — some sozinha
// ao trocar de projeto/recarregar a página, ou na mão com "Limpar cotas".
// Ligada em #po-proj-ruler-btn (toggle) + #po-proj-ruler-clear-btn (limpar),
// ver wiring em portal-08-projetos-paredes.js. O clique em si é
// interceptado no pointerdown do canvas 3D de edição — ver
// attachProject3DEditDrag em portal-08-projetos-paredes.js, que chama
// handleProjectRulerClick ANTES de qualquer seleção/arraste normal
// enquanto o modo está ligado.
// ==========================================================================
let projectRulerModeOn = false;
let projectRulerPendingPoint = null; // THREE.Vector3 (mundo) do 1º ponto, aguardando o 2º
let projectRulerMeasurements = []; // [{ p1: Vector3, p2: Vector3 }]
let projectRulerRafId = null;
// HOVER (2026-09-07, Matt: "ao ficar clicada regua nova, quero que ao passar
// o mouse quero ver o pontos pra clicar") — ponto (mundo) onde o clique cairia
// AGORA, calculado a cada pointermove enquanto o modo está ligado e nenhum
// arraste de ponto existente está em andamento. Só existe pra DESENHAR uma
// prévia; não vira medição até o clique de verdade (ver handleProjectRulerClick).
let projectRulerHoverPoint = null;
// Info da ARESTA sendo sobrevoada (2026-09-07, 2ª rodada — Matt pediu ímã só
// nas pontas/meio + linha guia perpendicular): { edgeStart, edgeEnd, edgeMid,
// isEndpointSnap, isMidpointSnap } vindo de pickSurfacePointAt
// (viewer3d_composition.js). null quando o hover não está em cima de
// nenhuma aresta (ex.: geometria sem EdgesGeometry válida).
let projectRulerHoverEdge = null;
// ARRASTAR PONTO JÁ MARCADO (2026-09-07, Matt: "quero poder segurar o ponto e
// arrastar se eu quiser tambem") — { kind:'pending' } ou
// { kind:'measurement', index, key:'p1'|'p2' }, achado por
// findProjectRulerPointNear no pointerdown (portal-08-projetos-paredes.js).
// Enquanto isto não for null, handleProjectRulerHover não roda (o ponto sob o
// dedo/mouse já É o que está sendo arrastado) e updateProjectRulerPointDrag
// reposiciona o ponto referenciado a cada pointermove.
let projectRulerDragRef = null;
// SELEÇÃO + ARRASTAR A LINHA/RÓTULO (2026-09-07, 3ª rodada) — Matt: "quero
// poder arrastar clicando na medida, para afastar da aresta" + "clicar na
// medida gerada e deletar com botao delete". Clicar na LINHA (não numa
// ponta) de uma medição não cria um ponto novo nem arrasta um ponto — em
// vez disso, seleciona essa medição (projectRulerSelectedIndex, pro Delete
// funcionar) e, se arrastar, desloca a linha/rótulo perpendicular à medição
// (offsetPx em cada measurement) SEM mexer nos pontos de verdade (p1/p2) —
// como um afastamento de cota de desenho técnico: os pontos medidos
// continuam onde estavam, só o traço/número visual se afasta pra não
// sobrepor a peça. Ver computeRulerDimensionScreen/findProjectRulerLineNear/
// beginProjectRulerOffsetDrag mais abaixo.
let projectRulerSelectedIndex = null;
let projectRulerOffsetDragRef = null; // { index, startClientX, startClientY, startOffsetPx, perpX, perpY }

function setProjectRulerMode(on) {
  projectRulerModeOn = !!on;
  projectRulerPendingPoint = null;
  projectRulerHoverPoint = null;
  projectRulerHoverEdge = null;
  projectRulerDragRef = null;
  projectRulerOffsetDragRef = null;
  projectRulerSelectedIndex = null;
  const btn = document.getElementById('po-proj-ruler-btn');
  if (btn) btn.classList.toggle('active', projectRulerModeOn);
  const domEl = ViewerProjectEdit && ViewerProjectEdit.getDomElement && ViewerProjectEdit.getDomElement();
  if (domEl) domEl.style.cursor = projectRulerModeOn ? 'crosshair' : 'default';
  refreshProjectRulerOverlay();
}

function clearProjectRulerMeasurements() {
  projectRulerMeasurements = [];
  projectRulerPendingPoint = null;
  projectRulerDragRef = null;
  projectRulerOffsetDragRef = null;
  projectRulerSelectedIndex = null;
  refreshProjectRulerOverlay();
}

// Apaga só a medição SELECIONADA (clicada na linha/rótulo, ver
// findProjectRulerLineNear) — diferente do botão "Limpar cotas" acima, que
// apaga todas de uma vez. Chamado pelo Delete/Backspace (ver o
// addEventListener('keydown') no fim deste bloco).
function deleteSelectedProjectRulerMeasurement() {
  if (projectRulerSelectedIndex == null || !projectRulerMeasurements[projectRulerSelectedIndex]) return;
  projectRulerMeasurements.splice(projectRulerSelectedIndex, 1);
  projectRulerSelectedIndex = null;
  refreshProjectRulerOverlay();
}

// Posição na TELA de uma medição JÁ FEITA, com o afastamento (offsetPx)
// aplicado — usada tanto pra DESENHAR (tick, mais abaixo) quanto pra
// TESTAR CLIQUE na linha/rótulo (findProjectRulerLineNear). As duas
// precisam concordar exatamente, senão o "clicável" fica em lugar diferente
// do "desenhado" — por isso é uma função só, chamada dos dois lados.
// d1/d2 = onde a LINHA/rótulo aparecem (s1/s2 + afastamento perpendicular);
// s1/s2 continuam sendo os PONTOS DE VERDADE (onde as bolinhas ficam).
function computeRulerDimensionScreen(m) {
  if (!ViewerProjectEdit || !ViewerProjectEdit.worldToClient) return null;
  const s1 = ViewerProjectEdit.worldToClient(m.p1);
  const s2 = ViewerProjectEdit.worldToClient(m.p2);
  if (!s1 || !s2) return null;
  const dx = s2.x - s1.x, dy = s2.y - s1.y;
  const len = Math.hypot(dx, dy) || 1;
  const perpX = -dy / len, perpY = dx / len; // perpendicular unitário, na tela
  const off = m.offsetPx || 0;
  const d1 = { x: s1.x + perpX * off, y: s1.y + perpY * off };
  const d2 = { x: s2.x + perpX * off, y: s2.y + perpY * off };
  return { s1, s2, d1, d2, mid: { x: (d1.x + d2.x) / 2, y: (d1.y + d2.y) / 2 }, perpX, perpY };
}

// Achou o CLIQUE numa linha/rótulo de medição já feita? Testado DEPOIS de
// findProjectRulerPointNear (pontas têm prioridade — são o alvo mais
// preciso) e ANTES de criar um ponto novo. Distância ponto-segmento até a
// linha (com o afastamento já aplicado — é o que está desenhado, é nele que
// a pessoa está mirando), clampada nas pontas.
const PROJECT_RULER_LINE_GRAB_PX = 12;
function findProjectRulerLineNear(clientX, clientY) {
  const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
  for (let i = 0; i < projectRulerMeasurements.length; i++) {
    const m = projectRulerMeasurements[i];
    const geo = computeRulerDimensionScreen(m);
    if (!geo) continue;
    const { d1, d2, mid } = geo;
    const vx = d2.x - d1.x, vy = d2.y - d1.y;
    const lenSq = vx * vx + vy * vy;
    let t = lenSq > 1e-6 ? ((clientX - d1.x) * vx + (clientY - d1.y) * vy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const px = d1.x + vx * t, py = d1.y + vy * t;
    const dist = Math.hypot(clientX - px, clientY - py);
    if (dist <= PROJECT_RULER_LINE_GRAB_PX) return i;
    // O RÓTULO (o número com fundo rosa) fica sentado ACIMA do meio da
    // linha, não em cima dela — o teste de distância acima às vezes não
    // alcança o topo da caixinha. Mesma conta de tamanho/posição do fundo
    // desenhado no tick (mais abaixo), pra clicável e desenhado baterem
    // exatamente.
    const texto = formatDimensionNumber(m.p1.distanceTo(m.p2) * 1000, unit) + unitAbbrev(unit);
    const largura = texto.length * 6.2 + 10;
    if (clientX >= mid.x - largura / 2 && clientX <= mid.x + largura / 2
        && clientY >= mid.y - 20 && clientY <= mid.y - 4) return i;
  }
  return null;
}

function beginProjectRulerOffsetDrag(index, clientX, clientY) {
  const m = projectRulerMeasurements[index];
  const geo = m && computeRulerDimensionScreen(m);
  if (!geo) return;
  projectRulerOffsetDragRef = {
    index, startClientX: clientX, startClientY: clientY,
    startOffsetPx: m.offsetPx || 0,
    perpX: geo.perpX, perpY: geo.perpY
  };
  projectRulerSelectedIndex = index;
  refreshProjectRulerOverlay();
}

// Chamado a cada pointermove (portal-08) enquanto projectRulerOffsetDragRef
// existe. A direção perpendicular fica FIXA no valor do início do arraste
// (não recalculada a cada frame) — projeta o quanto o mouse andou nessa
// direção fixa, então um arraste reto na tela sempre desloca limpo, sem
// desviar por causa de arredondamento de tela durante o gesto.
function updateProjectRulerOffsetDrag(clientX, clientY) {
  const ref = projectRulerOffsetDragRef;
  if (!ref) return;
  const m = projectRulerMeasurements[ref.index];
  if (!m) { projectRulerOffsetDragRef = null; return; }
  const dx = clientX - ref.startClientX, dy = clientY - ref.startClientY;
  const delta = dx * ref.perpX + dy * ref.perpY;
  m.offsetPx = ref.startOffsetPx + delta;
  refreshProjectRulerOverlay();
}

function endProjectRulerOffsetDrag() {
  projectRulerOffsetDragRef = null;
}

// Acha um ponto JÁ MARCADO (medição existente ou o pendente do 1º clique)
// perto o bastante da tela (clientX, clientY) pra valer como "segurei ESTE
// ponto pra arrastar" em vez de "cliquei pra marcar um ponto novo". Chamado
// no pointerdown (portal-08) ANTES de handleProjectRulerClick — se achar algo,
// quem chamou entra em modo arraste (beginProjectRulerPointDrag) em vez de
// criar medição nova.
const PROJECT_RULER_GRAB_PX = 16;
function findProjectRulerPointNear(clientX, clientY) {
  if (!ViewerProjectEdit || !ViewerProjectEdit.worldToClient) return null;
  let melhorRef = null;
  let melhorDist = PROJECT_RULER_GRAB_PX;
  const testa = (p, ref) => {
    if (!p) return;
    const s = ViewerProjectEdit.worldToClient(p);
    if (!s) return;
    const d = Math.hypot(s.x - clientX, s.y - clientY);
    if (d <= melhorDist) { melhorDist = d; melhorRef = ref; }
  };
  projectRulerMeasurements.forEach((m, i) => {
    testa(m.p1, { kind: 'measurement', index: i, key: 'p1' });
    testa(m.p2, { kind: 'measurement', index: i, key: 'p2' });
  });
  testa(projectRulerPendingPoint, { kind: 'pending' });
  return melhorRef;
}

function beginProjectRulerPointDrag(ref) {
  projectRulerDragRef = ref;
  projectRulerHoverPoint = null; // some a prévia — o próprio ponto arrastado já mostra onde está
  projectRulerHoverEdge = null;
  // Agarrar uma ponta também seleciona a medição dela (consistente com
  // agarrar a linha, ver beginProjectRulerOffsetDrag) — dá pra ajustar o
  // ponto e já apertar Delete se decidir refazer, sem precisar clicar de
  // novo na linha só pra selecionar.
  if (ref.kind === 'measurement') projectRulerSelectedIndex = ref.index;
  refreshProjectRulerOverlay();
}

// Chamado a cada pointermove (portal-08) enquanto projectRulerDragRef existe —
// reaproveita o MESMO pickSurfacePointAt/vértice-mais-próximo do clique normal,
// então o ponto arrastado gruda nos mesmos cantos de sempre, não flutua solto.
function updateProjectRulerPointDrag(clientX, clientY) {
  if (!projectRulerDragRef || !ViewerProjectEdit || typeof ViewerProjectEdit.pickSurfacePointAt !== 'function') return;
  const hit = ViewerProjectEdit.pickSurfacePointAt(clientX, clientY);
  if (!hit || !hit.point) return;
  const ref = projectRulerDragRef;
  if (ref.kind === 'pending') {
    projectRulerPendingPoint = hit.point.clone();
  } else if (ref.kind === 'measurement' && projectRulerMeasurements[ref.index]) {
    projectRulerMeasurements[ref.index][ref.key] = hit.point.clone();
  }
  refreshProjectRulerOverlay();
}

function endProjectRulerPointDrag() {
  projectRulerDragRef = null;
}

// HOVER — prévia de "onde cairia o clique agora", só quando NENHUM arraste de
// ponto existente está rolando (senão a prévia e o ponto arrastado iam
// disputar o mesmo lugar na tela).
function handleProjectRulerHover(clientX, clientY) {
  if (!projectRulerModeOn || projectRulerDragRef) return;
  if (!ViewerProjectEdit || typeof ViewerProjectEdit.pickSurfacePointAt !== 'function') return;
  const hit = ViewerProjectEdit.pickSurfacePointAt(clientX, clientY);
  projectRulerHoverPoint = (hit && hit.point) ? hit.point.clone() : null;
  projectRulerHoverEdge = (hit && hit.edgeStart && hit.edgeEnd)
    ? { edgeStart: hit.edgeStart, edgeEnd: hit.edgeEnd, edgeMid: hit.edgeMid,
        isEndpointSnap: !!hit.isEndpointSnap, isMidpointSnap: !!hit.isMidpointSnap }
    : null;
  refreshProjectRulerOverlay();
}

// Ponteiro saiu da área do canvas 3D — a prévia de hover não faz mais
// sentido apontando pro último lugar onde o mouse esteve.
function clearProjectRulerHover() {
  if (projectRulerHoverPoint || projectRulerHoverEdge) {
    projectRulerHoverPoint = null;
    projectRulerHoverEdge = null;
    refreshProjectRulerOverlay();
  }
}

// Chamado pelo pointerdown do canvas 3D (ver attachProject3DEditDrag,
// portal-08-projetos-paredes.js) quando projectRulerModeOn está ligado —
// SUBSTITUI o clique normal de seleção/arraste enquanto durar.
function handleProjectRulerClick(clientX, clientY) {
  // Clicar pra criar ponto novo é uma ação DIFERENTE de mexer numa medição
  // já feita — desmarca a seleção (Delete não deve mais apagar a de antes
  // depois que a atenção já foi pra outro lugar).
  projectRulerSelectedIndex = null;
  if (!ViewerProjectEdit || typeof ViewerProjectEdit.pickSurfacePointAt !== 'function') return;
  const hit = ViewerProjectEdit.pickSurfacePointAt(clientX, clientY);
  if (!hit || !hit.point) return;
  if (!projectRulerPendingPoint) {
    projectRulerPendingPoint = hit.point.clone();
  } else {
    projectRulerMeasurements.push({ p1: projectRulerPendingPoint, p2: hit.point.clone(), offsetPx: 0 });
    projectRulerPendingPoint = null;
  }
  refreshProjectRulerOverlay();
}

// Mesmo esqueleto de refreshProjectDimensionLabels logo acima (RAF +
// worldToClient a cada frame, pra acompanhar giro/zoom da câmera) — só
// que desenhando numa <svg> (linha + 2 bolinhas + texto) em vez de <span>
// soltos, porque aqui tem uma LINHA de verdade entre os pontos, não só um
// número flutuante.
function refreshProjectRulerOverlay() {
  const svg = document.getElementById('po-proj-ruler-svg');
  const wrap3d = document.getElementById('po-proj-canvas-3d-edit-wrap');
  if (!svg) return;
  const stop = () => {
    svg.innerHTML = '';
    if (projectRulerRafId) { cancelAnimationFrame(projectRulerRafId); projectRulerRafId = null; }
  };
  // Mesmo com ZERO medições, se o MODO estiver ligado o overlay continua
  // rodando só pra mostrar a dica "clique em 2 pontos" (ver dentro do tick
  // abaixo) — sem isso, ligar a régua não muda NADA na tela até o primeiro
  // clique, e foi exatamente esse silêncio que o Matt reportou como "clico
  // no botão e não acontece nada" (2026-09-07). Sem medição E sem o modo
  // ligado, aí sim não tem o que desenhar.
  const semNada = !projectRulerMeasurements.length && !projectRulerPendingPoint && !projectRulerModeOn;
  if (semNada || !wrap3d || wrap3d.offsetParent === null
      || !ViewerProjectEdit || !ViewerProjectEdit.worldToClient) {
    stop();
    return;
  }
  const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
  const NS = 'http://www.w3.org/2000/svg';
  const tick = () => {
    projectRulerRafId = null;
    if ((!projectRulerMeasurements.length && !projectRulerPendingPoint && !projectRulerModeOn) || wrap3d.offsetParent === null) { stop(); return; }
    svg.innerHTML = '';
    const rect3d = wrap3d.getBoundingClientRect();
    // Dica "arme e clique" (2026-09-07) — só aparece com o modo ligado E
    // nenhum ponto ainda marcado (não atrapalha depois que já tem medição
    // na tela). Some sozinha assim que o 1º ponto é marcado.
    if (projectRulerModeOn && !projectRulerPendingPoint && !projectRulerMeasurements.length) {
      const dicaTxt = document.createElementNS(NS, 'text');
      dicaTxt.setAttribute('x', rect3d.left + rect3d.width / 2);
      dicaTxt.setAttribute('y', rect3d.top + 22);
      dicaTxt.setAttribute('text-anchor', 'middle');
      dicaTxt.setAttribute('fill', '#fff');
      dicaTxt.setAttribute('font-size', '12'); dicaTxt.setAttribute('font-weight', '700');
      // i18n (2026-09-07, Matt: "meu ta em ingles e apareceu uma frase
      // portugues") — texto desenhado no canvas (SVG), não é HTML estático,
      // então NÃO pega tradução sozinho via data-i18n; precisa chamar
      // I18n.t() direto, igual todo texto dinâmico monta (ver topo de
      // js/i18n.js). Fallback pro texto em pt-BR só se I18n não tiver
      // carregado ainda por algum motivo.
      dicaTxt.textContent = (typeof I18n !== 'undefined' && I18n.t)
        ? I18n.t('project.ruler_hint')
        : 'Régua: clique em 2 pontos do desenho pra medir';
      const largDica = dicaTxt.textContent.length * 6.4 + 16;
      const fundoDica = document.createElementNS(NS, 'rect');
      fundoDica.setAttribute('x', rect3d.left + rect3d.width / 2 - largDica / 2);
      fundoDica.setAttribute('y', rect3d.top + 8);
      fundoDica.setAttribute('width', largDica); fundoDica.setAttribute('height', 20);
      fundoDica.setAttribute('rx', 5); fundoDica.setAttribute('fill', '#e6007e');
      svg.appendChild(fundoDica);
      svg.appendChild(dicaTxt);
    }
    // ARESTA SOBREVOADA (2026-09-07, 2ª rodada) — Matt: "quero que em uma
    // reta ele mostre o ponto mexendo sobre ela" + "ao mover o mouse pra
    // essa reta apareca o meio da reta" + "uma linha horizontal ou vertical
    // mostrando... perpendicularmente". Só desenha enquanto sobrevoando (não
    // durante o arraste de um ponto já marcado — ali o ponto já fala por si).
    if (projectRulerHoverEdge && !projectRulerDragRef) {
      const eS = ViewerProjectEdit.worldToClient(projectRulerHoverEdge.edgeStart);
      const eE = ViewerProjectEdit.worldToClient(projectRulerHoverEdge.edgeEnd);
      const eM = ViewerProjectEdit.worldToClient(projectRulerHoverEdge.edgeMid);
      if (eS && eE) {
        // A ARESTA em si, discreta — só pra deixar claro em qual linha o
        // ponto está deslizando.
        const linhaAresta = document.createElementNS(NS, 'line');
        linhaAresta.setAttribute('x1', eS.x); linhaAresta.setAttribute('y1', eS.y);
        linhaAresta.setAttribute('x2', eE.x); linhaAresta.setAttribute('y2', eE.y);
        linhaAresta.setAttribute('stroke', 'rgba(230,0,126,0.45)');
        linhaAresta.setAttribute('stroke-width', '3');
        svg.appendChild(linhaAresta);
      }
      if (eM) {
        // MEIO DA ARESTA — sempre visível enquanto sobrevoando ela (não só
        // quando o ímã já grudou nele), é mais um alvo que dá pra mirar.
        const meio = document.createElementNS(NS, 'rect');
        meio.setAttribute('x', eM.x - 4); meio.setAttribute('y', eM.y - 4);
        meio.setAttribute('width', 8); meio.setAttribute('height', 8);
        meio.setAttribute('fill', projectRulerHoverEdge.isMidpointSnap ? '#e6007e' : '#fff');
        meio.setAttribute('stroke', '#e6007e'); meio.setAttribute('stroke-width', '1.5');
        svg.appendChild(meio);
      }
      // GUIA PERPENDICULAR — ao longo do ponto que está deslizando (a prévia
      // de hover, desenhada logo abaixo). Se a aresta corre mais NA
      // HORIZONTAL na tela, a guia é uma linha VERTICAL (perpendicular a
      // ela) e vice-versa — "linha horizontal ou vertical... mostrando onde
      // essa reta toda perpendicularmente".
      const sHoverGuia = projectRulerHoverPoint ? ViewerProjectEdit.worldToClient(projectRulerHoverPoint) : null;
      if (eS && eE && sHoverGuia) {
        const dxAresta = Math.abs(eE.x - eS.x);
        const dyAresta = Math.abs(eE.y - eS.y);
        const guia = document.createElementNS(NS, 'line');
        if (dxAresta >= dyAresta) {
          // aresta mais horizontal -> guia vertical, na coluna do ponto
          guia.setAttribute('x1', sHoverGuia.x); guia.setAttribute('y1', rect3d.top);
          guia.setAttribute('x2', sHoverGuia.x); guia.setAttribute('y2', rect3d.top + rect3d.height);
        } else {
          // aresta mais vertical -> guia horizontal, na linha do ponto
          guia.setAttribute('x1', rect3d.left); guia.setAttribute('y1', sHoverGuia.y);
          guia.setAttribute('x2', rect3d.left + rect3d.width); guia.setAttribute('y2', sHoverGuia.y);
        }
        guia.setAttribute('stroke', 'rgba(255,255,255,0.55)');
        guia.setAttribute('stroke-width', '1');
        guia.setAttribute('stroke-dasharray', '3 4');
        svg.appendChild(guia);
      }
    }
    // PRÉVIA DE HOVER (2026-09-07) — o ponto que desliza com o mouse sobre a
    // aresta. Vazado/claro enquanto livre; PREENCHIDO (mesma cor da régua)
    // quando o ímã já grudou numa ponta ou no meio — sinal visual de "clicar
    // agora fecha em cima do ponto certo".
    if (projectRulerHoverPoint && !projectRulerDragRef) {
      const sHover = ViewerProjectEdit.worldToClient(projectRulerHoverPoint);
      if (sHover) {
        const preso = !!(projectRulerHoverEdge && (projectRulerHoverEdge.isEndpointSnap || projectRulerHoverEdge.isMidpointSnap));
        const cHover = document.createElementNS(NS, 'circle');
        cHover.setAttribute('cx', sHover.x); cHover.setAttribute('cy', sHover.y);
        cHover.setAttribute('r', preso ? 6 : 7);
        cHover.setAttribute('fill', preso ? '#e6007e' : 'rgba(230,0,126,0.25)');
        cHover.setAttribute('stroke', '#fff'); cHover.setAttribute('stroke-width', preso ? 2 : 1.5);
        svg.appendChild(cHover);
      }
    }
    const desenhaPonto = (p, cor) => {
      const screen = ViewerProjectEdit.worldToClient(p);
      if (!screen) return;
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', screen.x); c.setAttribute('cy', screen.y); c.setAttribute('r', 4);
      c.setAttribute('fill', cor); c.setAttribute('stroke', '#fff'); c.setAttribute('stroke-width', '1.5');
      svg.appendChild(c);
    };
    projectRulerMeasurements.forEach((m, i) => {
      const geo = computeRulerDimensionScreen(m);
      if (!geo) return;
      const { s1, s2, d1, d2, mid } = geo;
      const selecionada = (i === projectRulerSelectedIndex);
      // LINHAS DE CHAMADA (2026-09-07) — só aparecem quando a linha/rótulo
      // foi afastada da aresta (offsetPx !== 0, ver updateProjectRulerOffsetDrag):
      // um traço fino ligando o ponto DE VERDADE (s1/s2) até onde a cota
      // está desenhada agora (d1/d2), pra deixar claro que ainda é a MESMA
      // medição, só desenhada mais longe. Com offset 0, d1===s1/d2===s2 e
      // isso vira uma linha de comprimento zero — nem precisa checar.
      const chamada = (a, b) => {
        const lc = document.createElementNS(NS, 'line');
        lc.setAttribute('x1', a.x); lc.setAttribute('y1', a.y);
        lc.setAttribute('x2', b.x); lc.setAttribute('y2', b.y);
        lc.setAttribute('stroke', 'rgba(230,0,126,0.55)'); lc.setAttribute('stroke-width', '1');
        svg.appendChild(lc);
      };
      chamada(s1, d1);
      chamada(s2, d2);
      // A LINHA DA COTA em si — mais grossa quando selecionada (clicável
      // pra arrastar/selecionar, ver findProjectRulerLineNear em
      // portal-08-projetos-paredes.js), pra confirmar visualmente que o
      // Delete vai apagar ESTA.
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', d1.x); line.setAttribute('y1', d1.y);
      line.setAttribute('x2', d2.x); line.setAttribute('y2', d2.y);
      line.setAttribute('stroke', '#e6007e'); line.setAttribute('stroke-width', selecionada ? '3.5' : '2');
      line.setAttribute('stroke-dasharray', '5 3');
      svg.appendChild(line);
      desenhaPonto(m.p1, '#e6007e');
      desenhaPonto(m.p2, '#e6007e');
      const distM = m.p1.distanceTo(m.p2);
      const mx = mid.x, my = mid.y;
      const texto = document.createElementNS(NS, 'text');
      texto.setAttribute('x', mx); texto.setAttribute('y', my - 8);
      texto.setAttribute('text-anchor', 'middle');
      texto.setAttribute('fill', '#fff');
      texto.setAttribute('font-size', '11'); texto.setAttribute('font-weight', '700');
      texto.textContent = formatDimensionNumber(distM * 1000, unit) + unitAbbrev(unit);
      // Fundo atrás do texto (SVG não tem "background" de texto nativo) —
      // um <rect> do tamanho aproximado do texto, mesma cor da linha.
      // Selecionada ganha um contorno branco fino, mesma ideia de "isto vai
      // ser apagado se apertar Delete".
      const largura = texto.textContent.length * 6.2 + 10;
      const fundo = document.createElementNS(NS, 'rect');
      fundo.setAttribute('x', mx - largura / 2); fundo.setAttribute('y', my - 20);
      fundo.setAttribute('width', largura); fundo.setAttribute('height', 16);
      fundo.setAttribute('rx', 4); fundo.setAttribute('fill', '#e6007e');
      if (selecionada) { fundo.setAttribute('stroke', '#fff'); fundo.setAttribute('stroke-width', '1.5'); }
      svg.appendChild(fundo);
      svg.appendChild(texto);
    });
    if (projectRulerPendingPoint) desenhaPonto(projectRulerPendingPoint, '#e6007e');
    projectRulerRafId = requestAnimationFrame(tick);
  };
  if (!projectRulerRafId) projectRulerRafId = requestAnimationFrame(tick);
}

// EXCLUIR MEDIÇÃO SELECIONADA COM DELETE/BACKSPACE (2026-09-07, 4ª rodada
// — Matt: "coloquei a regua de 79 1/16 sem querer e quero deletar, nao
// consigo selecionar ela e deletar"). Clicar na LINHA/rótulo de uma medição
// seleciona ela (ver beginProjectRulerOffsetDrag/beginProjectRulerPointDrag
// acima) — e isso agora funciona MESMO com a régua desligada (ver o
// pointerdown em portal-08-projetos-paredes.js), porque a medição continua
// desenhada na tela depois de desligar a ferramenta. Este listener não pode
// mais exigir projectRulerModeOn por isso — se exigisse, dava pra
// SELECIONAR uma medição com a régua desligada mas não dava pra apagar ela,
// exatamente o travamento que o Matt relatou. Delete aqui apaga só a
// selecionada — diferente do botão "Limpar cotas", que apaga todas. Nunca
// rouba o Delete/Backspace de quem está digitando num campo — mesma guarda
// que o desfazer/refazer (Ctrl+Z) já usa em
// portal-06b-projetos-canvas-ia-custo.js.
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Delete' && ev.key !== 'Backspace') return;
  if (projectRulerSelectedIndex == null) return;
  const el = document.activeElement;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
  ev.preventDefault();
  deleteSelectedProjectRulerMeasurement();
});

const projSlotDuplicateBtn = document.getElementById('po-proj-slot-duplicate-btn');
if (projSlotDuplicateBtn) {
  // pointerdown com stopPropagation: o botão fica POR CIMA do canvas 3D, e sem
  // isso o mesmo toque também viraria um pointerdown de seleção/arraste lá
  // embaixo (o listener do canvas não sabe que o dedo pousou num botão).
  projSlotDuplicateBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  projSlotDuplicateBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (selectedProjectSlotId != null) openProjectDuplicateModal(selectedProjectSlotId);
  });
}
// ==========================================================================
// SUBSTITUIR MÓDULO — 2026-08-13
// ==========================================================================
// "quero um botão depois de remover que abre os módulos e substitui pelo
// módulo novo, porém mesma largura altura e profundidade. o antigo remove."
//
// Não cria slot novo: o MESMO slot passa a apontar pro outro módulo. Assim
// posição, parede, altura do chão, giro e a ordem na cena continuam
// exatamente como estavam — inserir + apagar perderia tudo isso e ainda
// mudaria o id do slot (que é a chave da seleção, do undo e do layout do
// construtor).
//
// Quem faz a troca é repointProjectSlotToModule, que já existia: ela mantém
// as MEDIDAS (são números do slot, não do módulo) e as cores por PAPEL, e
// recarrega peças/dobradiça/corrediça/presets do módulo novo. O que falta
// aqui é só respeitar os limites do módulo novo — uma medida que era válida
// no antigo pode estar fora do min/max do outro.
//
// (projectReplaceSlotId é declarado lá em cima, junto do resto do estado da
// aba — ver o comentário sobre zona morta temporal em projectWallSegments.)

async function replaceProjectSlotModule(slotId, novoModuleId, medidas) {
  const slot = projectSlots.find((s) => s.id === slotId);
  if (!slot || !novoModuleId) return;
  // `medidas` (2026-10-18): referência escolhida no dropdown do modal "+
  // Cabinet" em modo Substituir — usa a medida da referência em vez da atual.
  const antes = {
    w: (medidas && Number(medidas.width_mm) > 0) ? Number(medidas.width_mm) : slot.width_mm,
    h: (medidas && Number(medidas.height_mm) > 0) ? Number(medidas.height_mm) : slot.height_mm,
    d: slot.depth_mm
  };
  try {
    await repointProjectSlotToModule(slot, novoModuleId);
  } catch (e) {
    alert((e && e.message) || String(e));
    return;
  }
  // Medidas: mantém as de antes, clampadas no que o módulo novo aceita.
  // Medida TRAVADA (width_locked/height_locked) pula pro valor cadastrado
  // mais próximo, mesma regra do arraste (ver updateProjectSlotDimension).
  const m = slot.module || {};
  const ajusta = (valor, min, max, travado, presets) => {
    if (travado && (presets || []).length) return Pricing.pickNearestPreset(presets, valor);
    return clamp(valor, Number(min) || 1, Number(max) || valor);
  };
  slot.width_mm = ajusta(antes.w, m.width_min_mm, m.width_max_mm, m.width_locked, slot.widthPresetsMm);
  slot.height_mm = ajusta(antes.h, m.height_min_mm, m.height_max_mm, m.height_locked, slot.heightPresetsMm);
  slot.depth_mm = ajusta(antes.d, m.depth_min_mm, m.depth_max_mm, !!moduleDepthTravada(m), moduleDepthTravada(m));

  // A árvore do construtor era do módulo ANTIGO: os ids de agregado até
  // podem existir no novo, mas o casco (e portanto os vãos) é outro. Guardar
  // ela geraria peça no lugar errado, calada. Some junto com o módulo velho.
  slot.layout = null;
  slot.layoutPieces = [];
  slot.thumbnail_data_url = null;
  // Módulo novo com interior de fábrica (NEW Classic): entra montado, igual
  // à inserção normal (insertProjectModuleDefault).
  if (typeof applyProjectFactoryLayout === 'function') await applyProjectFactoryLayout(slot);

  clampProjectSlotPosition(slot);
  resolveProjectSlotDepth(slot, projectSlotsSameWallExcluding(slot));
  recomputeProjectSlotPricing(slot);
  renderProjectCanvas();
  selectProjectSlot(slot.id);
  markProjectDirty();
}

// ==========================================================================
// PEÇAS DO MÓVEL — lista de corte + vista explodida (2026-08-13)
// ==========================================================================
// "quero uma tela mostrando todas as peças que esse móvel tem: descrição,
// comprimento, largura, cor, veio... tipo uma lista de plano de corte. quero
// ver ele explodido, pra conferência."
//
// As DUAS coisas na mesma tela de propósito: a lista diz o que vai ser
// cortado, a explodida diz onde cada peça entra. Conferir uma sem a outra é
// como conferir uma lista de compras sem saber a receita.
//
// A lista sai de resolvePiecesForViewer + Pricing.calculatePiece — as MESMAS
// funções que alimentam preço e 3D. Não existe cálculo próprio aqui: se a
// conferência usasse outra conta, ela deixaria de ser conferência.
let piecesViewer = null;
let piecesAssembly = null;
// Slot do modal ABERTO no momento — os botões de remover/restaurar e o
// seletor de cor (delegados em #po-pieces-list, ver ligaPecasDoMovel) usam
// isto pra achar o slot de novo no clique, em vez de fechar sobre a
// referência `slot` do render (que ficaria presa ao slot de quando o modal
// abriu, e um clique rápido em "remover" logo após trocar de módulo
// selecionado bateria no slot errado).
let piecesModalSlotId = null;

function openProjectSlotPieces(slotId) {
  const slot = projectSlots.find((s) => s.id === slotId);
  const modal = document.getElementById('po-pieces-modal');
  if (!slot || !modal) return;
  piecesModalSlotId = slotId;
  const titulo = document.getElementById('po-pieces-title');
  if (titulo) titulo.textContent = (slot.module && slot.module.name) || I18n.t('pieces.modal_title');
  modal.classList.add('open');
  renderProjectSlotPiecesList(slot);
  renderProjectSlotPiecesExploded(slot);
}

// Achata a árvore (peça-módulo tem filhas) — a conferência quer a peça que vai
// pra serra, não o agrupamento.
//
// FIX (2026-08-20): estava lendo `p.child_parts`, mas resolvePiecesForViewer
// (js/module-pieces.js) escreve `child_pieces` — o ramo de peça-módulo
// aninhada nunca expandia de verdade, ela só aparecia como 1 linha só
// (fallback do `else`). Achado ao dar `piece_id` a cada linha pra remoção;
// não tinha bug report do usuário porque os módulos testados até aqui não
// tinham peça aninhada com filhos resolvidos.
function flatProjectPieces(parts, prefixo) {
  const saida = [];
  (parts || []).forEach((p) => {
    if (p.is_module && Array.isArray(p.child_pieces) && p.child_pieces.length) {
      saida.push(...flatProjectPieces(p.child_pieces, (prefixo ? prefixo + ' · ' : '') + (p.reference || '')));
    } else {
      saida.push({ p, grupo: prefixo || '' });
    }
  });
  return saida;
}

// "quero remover qualquer peca" (2026-08-20) — lista TODAS as peças,
// inclusive a já removida (mostrada riscada, com botão de restaurar), por
// isso usa projectSlotAllPiecesBeforeRemoval em vez de
// projectSlotEffectivePieces (essa segunda seria o que sobra DEPOIS da
// remoção — não dá pra restaurar o que nem aparece mais).
function renderProjectSlotPiecesList(slot) {
  const el = document.getElementById('po-pieces-list');
  if (!el) return;
  const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
  let parts = [];
  try {
    parts = resolvePiecesForViewer(
      projectSlotAllPiecesBeforeRemoval(slot),
      { W: slot.width_mm, H: slot.height_mm, D: slot.depth_mm },
      slot.colorsByRole, slot.shelfQuantities, slot.dimOverrides, slot.pieceColorOverrides
    ) || [];
  } catch (e) { parts = []; }
  const linhas = flatProjectPieces(parts);
  if (!linhas.length) { el.innerHTML = '<p class="hint">' + I18n.t('pieces.empty') + '</p>'; return; }

  const removidas = slot.removedPieceIds || [];
  const colorOptionsByRole = slot.colorOptionsByRole || {};

  // Maior × médio × menor: é assim que a peça chega na serra, e é assim que a
  // lista de corte do ERP já mostra. Guardar "largura/altura/profundidade"
  // aqui obrigaria quem confere a traduzir de cabeça a cada linha.
  const dim = (p) => {
    const v = [Number(p.width_mm) || 0, Number(p.height_mm) || 0, Number(p.depth_mm) || 0].sort((a, b) => b - a);
    return { c: v[0], l: v[1], e: v[2] };
  };
  el.innerHTML = '<table class="po-pieces-table"><thead><tr>'
    + '<th>#</th><th>' + I18n.t('pieces.col_piece') + '</th><th>' + I18n.t('pieces.col_length')
    + '</th><th>' + I18n.t('pieces.col_width') + '</th><th>' + I18n.t('pieces.col_thickness')
    + '</th><th>' + I18n.t('pieces.col_color') + '</th><th>' + I18n.t('pieces.col_grain')
    + '</th><th>' + I18n.t('pieces.col_actions') + '</th>'
    + '</tr></thead><tbody>'
    + linhas.map(({ p, grupo }, i) => {
      const d = dim(p);
      const pieceId = p.piece_id;
      const removida = pieceId != null && removidas.includes(pieceId);
      const veio = p.veio || (p.components && p.components.veio) || I18n.t('pieces.grain_free');
      const pieceIdAttr = escapeHtmlCutlist(pieceId == null ? '' : pieceId);
      const nome = escapeHtmlCutlist((grupo ? grupo + ' · ' : '') + (p.reference || p.module_name || ''))
        + (removida ? ' <span class="po-piece-removed-badge">(' + I18n.t('pieces.removed_badge') + ')</span>' : '');

      // Cor: seletor só quando o papel de cor desta peça tem mais de 1 opção
      // cadastrada (pedido original: "trocar de cor" faz sentido quando há
      // pra onde trocar) — senão mostra só o nome, igual sempre foi.
      const opcoesCor = p.color_role_id ? projectSlotColorOptions(slot, p.color_role_id) : [];
      let corCell;
      if (!removida && p.color_role_id && opcoesCor.length > 1) {
        const currentId = p.color && p.color.id;
        corCell = '<select class="po-piece-color-select" data-piece-id="' + pieceIdAttr
          + '" data-role-id="' + escapeHtmlCutlist(p.color_role_id) + '">'
          + opcoesCor.map((c) => '<option value="' + escapeHtmlCutlist(c.id) + '"'
            + (c.id === currentId ? ' selected' : '') + '>' + escapeHtmlCutlist(c.name) + '</option>').join('')
          + '</select>';
      } else {
        const cor = (p.color && (p.color.name || p.color.code)) || '—';
        corCell = escapeHtmlCutlist(cor);
      }

      // Ação: remover qualquer peça, sem gating de client_optional (pedido
      // explícito do Matt) — restaurar sempre disponível, sem confirm()
      // nativo (trava o resto da extensão do Chrome/qualquer automação).
      const acaoCell = pieceId == null ? '' : (removida
        ? '<button type="button" class="secondary po-piece-restore-btn" data-piece-action="restore" data-piece-id="' + pieceIdAttr
          + '" title="' + escapeHtmlCutlist(I18n.t('pieces.restore_btn')) + '">↺</button>'
        : '<button type="button" class="secondary po-piece-remove-btn" data-piece-action="remove" data-piece-id="' + pieceIdAttr
          + '" title="' + escapeHtmlCutlist(I18n.t('pieces.remove_btn')) + '">×</button>');

      // data-piece-id na PRÓPRIA linha (12/09, "peça piscando") — antes só
      // existia nos botões/select DENTRO da linha (ver acaoCell/corCell
      // acima); clicar em qualquer lugar da linha (não só no botão) precisa
      // achar o piece_id pra piscar a peça certa no desenho 3D (ver
      // ligaPecasDoMovel/blinkProjectSlotPieceInViewer abaixo). Omitido
      // quando pieceId é null (peça sem id resolvido - mesma condição que já
      // esconde o botão de remover/restaurar, acaoCell acima).
      return '<tr data-idx="' + i + '"' + (removida ? ' class="po-piece-removed"' : '')
        + (pieceId != null ? ' data-piece-id="' + pieceIdAttr + '"' : '') + '><td>' + (i + 1) + '</td>'
        + '<td>' + nome + '</td>'
        + '<td>' + formatDimension(d.c, unit) + '</td>'
        + '<td>' + formatDimension(d.l, unit) + '</td>'
        + '<td>' + formatEspessura(d.e, unit) + '</td>'
        + '<td>' + corCell + '</td>'
        + '<td>' + escapeHtmlCutlist(veio) + '</td>'
        + '<td>' + acaoCell + '</td></tr>';
    }).join('')
    + '</tbody></table>'
    + '<p class="hint">' + I18n.t('pieces.footer_hint', { n: linhas.length }) + '</p>';
}

// Explodir = afastar cada peça do CENTRO do módulo, na direção em que ela já
// está. Não recalcula posição nenhuma: pega o assembly pronto (o mesmo do 3D)
// e empurra cada filho pra fora. Assim a explodida nunca "inventa" um arranjo
// diferente do que está montado.
function renderProjectSlotPiecesExploded(slot) {
  const cont = document.getElementById('po-pieces-3d');
  if (!cont || typeof ViewerComposition === 'undefined' || !ViewerComposition.createInstance) return;
  // O assembly (piecesAssembly.group) é RECONSTRUÍDO do zero aqui embaixo -
  // qualquer Object3D que "peça piscando" estivesse rastreando (ver
  // blinkProjectSlotPieceInViewer) deixa de existir na cena nova; sem isto o
  // timer do pisca-pisca continuaria rodando em cima de um objeto morto.
  stopProjectPieceBlink();
  if (!piecesViewer) piecesViewer = ViewerComposition.createInstance();
  piecesViewer.init('po-pieces-3d');
  const asm = buildCompositionAssemblies([{
    pieces: projectSlotEffectivePieces(slot),
    width_mm: slot.width_mm, height_mm: slot.height_mm, depth_mm: slot.depth_mm,
    colorsByRole: slot.colorsByRole, pieceColorOverrides: slot.pieceColorOverrides || {},
    shelfQuantities: slot.shelfQuantities, dimOverrides: slot.dimOverrides
  }]);
  piecesAssembly = (asm && asm[0]) || null;
  if (!piecesAssembly || !piecesAssembly.group) return;
  // Guarda a posição original de cada filho: explodir é interpolar entre ela e
  // a posição afastada, e sem o original não há como voltar.
  piecesAssembly.group.children.forEach((c) => {
    if (!c.userData.__pos0) c.userData.__pos0 = c.position.clone();
  });
  piecesViewer.render(asm, null, null);
  aplicaExplosao();
}

// "peça piscando" (12/09, pedido do Matt: "quero que ao clicar em qualquer
// peca dessa listagem ela pisque no desenho mostrando qual se refere") -
// acha o Object3D certo dentro de piecesAssembly.group por userData.pieceId
// (ver tagPieceUserData em viewer3d.js) e usa `piecesViewer.setHoverHighlight`
// - a MESMA infraestrutura de contorno vermelho (BoxHelper escrito na mão,
// já ignora a caixa invisível de clique) que a Vista de Canto usa pro hover
// normal - em vez de inventar um overlay novo. `group.traverse` (não só
// `.children`) porque peça-módulo aninhada (child_pieces) mora em
// profundidade dentro de sub-grupos (buildModuleAssembly), não só no
// primeiro nível. `piecesViewer` é uma instância PRÓPRIA (createInstance,
// ver renderProjectSlotPiecesExploded) - não é o viewer principal da cena,
// então este highlight nunca conflita com o hover normal da Vista de Canto.
let projectPieceBlinkTimer = null;
function stopProjectPieceBlink() {
  if (projectPieceBlinkTimer) { clearInterval(projectPieceBlinkTimer); projectPieceBlinkTimer = null; }
  if (piecesViewer && typeof piecesViewer.setHoverHighlight === 'function') piecesViewer.setHoverHighlight(null);
}
function blinkProjectSlotPieceInViewer(pieceId) {
  if (pieceId == null || !piecesViewer || typeof piecesViewer.setHoverHighlight !== 'function') return;
  if (!piecesAssembly || !piecesAssembly.group) return;
  let target = null;
  piecesAssembly.group.traverse((o) => {
    if (!target && o.userData && o.userData.pieceId != null && String(o.userData.pieceId) === String(pieceId)) target = o;
  });
  if (!target) return;
  if (projectPieceBlinkTimer) clearInterval(projectPieceBlinkTimer);
  const TICKS = 6; // 3 ciclos liga/desliga - dá pra notar mesmo se já tinha outra peça acesa
  let tick = 0;
  let on = true;
  piecesViewer.setHoverHighlight(target);
  projectPieceBlinkTimer = setInterval(() => {
    on = !on;
    piecesViewer.setHoverHighlight(on ? target : null);
    tick++;
    if (tick >= TICKS) {
      clearInterval(projectPieceBlinkTimer);
      projectPieceBlinkTimer = null;
      piecesViewer.setHoverHighlight(target); // termina ACESO (não apagado) - a peça clicada fica marcada
    }
  }, 200);
}

function aplicaExplosao() {
  const range = document.getElementById('po-pieces-explode');
  if (!piecesAssembly || !piecesAssembly.group || typeof THREE === 'undefined') return;
  const f = (Number(range && range.value) || 0) / 100;
  const h = (piecesAssembly.height_m || 0) / 2;
  piecesAssembly.group.children.forEach((c) => {
    const p0 = c.userData.__pos0;
    if (!p0) return;
    // Direção: do centro do módulo pra peça. Peça que nasce no centro exato
    // (fundo, por ex.) recebe um empurrão pra trás, senão ficaria parada
    // dentro da nuvem e escondida.
    const dir = new THREE.Vector3(p0.x, p0.y - h, p0.z);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();
    c.position.copy(p0).addScaledVector(dir, f * 0.55);
  });
}

// ATENÇÃO À ORDEM NO HTML: esta função roda no carregamento do portal.js e
// precisa que o modal JÁ EXISTA no documento. Eu tinha inserido o markup do
// modal DEPOIS das tags <script> — os getElementById devolviam null, nenhum
// listener era ligado, e o resultado foi "o Explodir não mexe e o X não fecha,
// a tela trancou". Os dois sintomas, uma causa só. O bloco do modal agora fica
// antes dos scripts; qualquer tela nova precisa nascer lá também.
(function ligaPecasDoMovel() {
  const b = document.getElementById('po-proj-slot-pieces-btn');
  if (b) {
    b.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (selectedProjectSlotId != null) openProjectSlotPieces(selectedProjectSlotId);
    });
  }
  // Três saídas pra fechar: o ×, o fundo e Esc. Tela sem saída óbvia é tela
  // trancada — e o × sozinho já falhou uma vez.
  const modal = document.getElementById('po-pieces-modal');
  const fecha = () => { if (modal) modal.classList.remove('open'); stopProjectPieceBlink(); };
  const fechar = document.getElementById('po-pieces-close');
  if (fechar) fechar.addEventListener('click', fecha);
  if (modal) modal.addEventListener('click', (e) => { if (e.target === modal) fecha(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal && modal.classList.contains('open')) fecha();
  });
  const range = document.getElementById('po-pieces-explode');
  if (range) range.addEventListener('input', aplicaExplosao);

  // SENTIDO INVERSO (29/11, Matt: "clicar na peça na esquerda e ela piscar
  // na direita"): clique curto no desenho explodido pisca a peça e acende a
  // linha dela na lista (rola até ela). Arrastar (girar a câmera) não conta.
  // O clique na lista continua igual.
  const cena = document.getElementById('po-pieces-3d');
  if (cena) {
    let ini = null;
    cena.addEventListener('pointerdown', (e) => { ini = { x: e.clientX, y: e.clientY, b: e.button }; });
    cena.addEventListener('pointerup', (e) => {
      const p0 = ini; ini = null;
      if (!p0 || p0.b !== 0 || Math.hypot(e.clientX - p0.x, e.clientY - p0.y) > 5) return;
      if (!piecesViewer || typeof piecesViewer.pickAnyPieceAt !== 'function') return;
      const hit = piecesViewer.pickAnyPieceAt(e.clientX, e.clientY);
      const lst = document.getElementById('po-pieces-list');
      if (lst) lst.querySelectorAll('tr.po-piece-picked').forEach((t) => t.classList.remove('po-piece-picked'));
      if (!hit) { stopProjectPieceBlink(); return; }
      blinkProjectSlotPieceInViewer(hit.pieceId);
      if (!lst) return;
      const id = String(hit.pieceId);
      const tr = Array.from(lst.querySelectorAll('tr[data-piece-id]')).find((t) => t.getAttribute('data-piece-id') === id);
      if (!tr) return;
      tr.classList.add('po-piece-picked');
      // Rola SÓ a lista (o 1º pai com barra de rolagem) e põe a linha no
      // meio dela — a janela e o desenho não andam.
      let box = tr.parentElement;
      while (box && box !== document.body) {
        const cs = getComputedStyle(box);
        if (/(auto|scroll)/.test(cs.overflowY) && box.scrollHeight > box.clientHeight) break;
        box = box.parentElement;
      }
      if (box && box !== document.body) {
        const alvo = box.scrollTop + (tr.getBoundingClientRect().top - box.getBoundingClientRect().top)
          - (box.clientHeight - tr.offsetHeight) / 2;
        box.scrollTo({ top: Math.max(0, alvo), behavior: 'smooth' });
      } else {
        try { tr.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) { tr.scrollIntoView(); }
      }
    });
    if (!document.getElementById('po-piece-picked-css')) {
      const st = document.createElement('style');
      st.id = 'po-piece-picked-css';
      st.textContent = '@keyframes poPiecePick{0%,100%{background:#fde68a}50%{background:#fffbeb}}'
        + '#po-pieces-list tr.po-piece-picked td{animation:poPiecePick .4s ease-in-out 3;background:#fef3c7}';
      document.head.appendChild(st);
    }
  }

  // Remover/restaurar/trocar cor por peça (2026-08-20) — delegado no
  // container em vez de um listener por linha: a tabela inteira é
  // reconstruída (innerHTML) a cada ação, então listener por linha vazaria
  // (o elemento antigo morre, mas closures acumulam) ou precisaria ser
  // religado toda vez. Delegado, liga uma vez só aqui.
  const lista = document.getElementById('po-pieces-list');
  if (lista) {
    lista.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-piece-action]');
      if (btn && lista.contains(btn)) {
        const slot = projectSlots.find((s) => s.id === piecesModalSlotId);
        if (slot) {
          const pieceId = btn.getAttribute('data-piece-id');
          if (btn.getAttribute('data-piece-action') === 'remove') removeProjectSlotPiece(slot, pieceId);
          else if (btn.getAttribute('data-piece-action') === 'restore') restoreProjectSlotPiece(slot, pieceId);
        }
        return;
      }
      // "peça piscando" (12/09) - clicar em QUALQUER outro ponto da linha
      // (não só no botão de remover/restaurar, tratado acima) pisca a peça
      // correspondente no desenho 3D exploded ao lado. Ver
      // blinkProjectSlotPieceInViewer/data-piece-id na <tr> acima.
      const tr = e.target.closest('tr[data-piece-id]');
      if (tr && lista.contains(tr)) blinkProjectSlotPieceInViewer(tr.getAttribute('data-piece-id'));
    });
    lista.addEventListener('change', (e) => {
      const sel = e.target.closest('select.po-piece-color-select');
      if (!sel || !lista.contains(sel)) return;
      const slot = projectSlots.find((s) => s.id === piecesModalSlotId);
      if (!slot) return;
      const pieceId = sel.getAttribute('data-piece-id');
      const roleId = sel.getAttribute('data-role-id');
      const colors = (slot.colorOptionsByRole && slot.colorOptionsByRole[roleId]) || [];
      const color = colors.find((c) => c.id === sel.value);
      if (color) setProjectSlotPieceColor(slot, pieceId, roleId, color);
    });
  }
})();

const projSlotReplaceBtn = document.getElementById('po-proj-slot-replace-btn');
if (projSlotReplaceBtn) {
  projSlotReplaceBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  projSlotReplaceBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (selectedProjectSlotId == null) return;
    projectReplaceSlotId = selectedProjectSlotId;
    openProjectSearchModal();
  });
}

// ORÇAMENTO DO SELECIONADO (2026-10-12): módulo clicado, ou o grupo/
// multi-seleção inteiro quando o módulo faz parte de um — "tudo que tiver
// selecionado". Mesmo modal $ da barra de cima, só com o escopo filtrado.
const projSlotMoneyBtn = document.getElementById('po-proj-slot-money-btn');
if (projSlotMoneyBtn) {
  projSlotMoneyBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  projSlotMoneyBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (selectedProjectSlotId == null || typeof openMoneyModal !== 'function') return;
    const slot = projectSlots.find((s) => s.id === selectedProjectSlotId);
    let ids = (slot && typeof projectActiveGroupSelectionIds === 'function') ? projectActiveGroupSelectionIds(slot) : null;
    if ((!ids || ids.size < 2) && typeof projectMultiSelectIds !== 'undefined' && projectMultiSelectIds.size >= 2 && projectMultiSelectIds.has(selectedProjectSlotId)) {
      ids = projectMultiSelectIds;
    }
    openMoneyModal(ids && ids.size ? ids : new Set([selectedProjectSlotId]));
  });
}

const projSlotRemoveBtn = document.getElementById('po-proj-slot-remove-btn');
if (projSlotRemoveBtn) {
  projSlotRemoveBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  projSlotRemoveBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (selectedProjectSlotId != null) removeProjectSlot(selectedProjectSlotId);
  });
}

// ==========================================================================
// LED EMBUTIDO (2026-09-30)
// ==========================================================================
// Matt: "quero uma nova tool para inserir LED. a nova ferramenta quero que
// apareça na barra do módulo. ela deve mostrar basicamente qual modelo de
// LED que quer (tamanho) — hoje temos só um de 17.5mm largura x 7.5mm
// profundidade pelo comprimento da peça. nesse botão o usuário escolhe qual
// peça vai querer o LED, se é em cima ou embaixo, qual a distância do fundo
// da peça, e quanto de margem fica entre as pontas. onde foi colocado
// naquela peça deverá ser incluído no .ban um rasgo (slot). na renderização
// deve constar o LED aparecendo. no 3D deve aparecer o LED também. um custo
// por metro de usinagem deverá ser acrescentado."
//
// O que esta tela GRAVA: só slot.ledConfigs = { [piece_id]: config }. Todo o
// resto sai sozinho do ponto de junção (projectSlotEffectivePieces →
// applyLedConfigsDeep): usinagem por metro no preço (Pricing.ledMetros), LED
// aceso no 3D e na foto (viewer3d/photoreal attachLed), rasgo no .ban
// (Drilling.ledSlotsDaPeca). O projeto salvo e o pedido levam a mesma chave
// (led_configs) — ver portal-08/09 e as telas de furação do ERP.
//
// Modelos: purchased_items com kind='led_perfil' (migration 183), largura e
// profundidade do rasgo em attrs. Sem a migration, cai no perfil de hoje.
const LED_MODELO_PADRAO = { id: 'led-17.5', name: 'LED 17,5 × 7,5 mm', largura_mm: 17.5, profundidade_mm: 7.5 };
function projectLedModels() {
  const lista = (typeof window !== 'undefined' && Array.isArray(window.__legnoLedModels)) ? window.__legnoLedModels : [];
  return lista.length ? lista : [LED_MODELO_PADRAO];
}

let ledModalSlotId = null;
let ledSelPieceId = null;
// Rascunho da peça escolhida: VÁRIAS linhas de LED (3ª rodada, Matt: "uma
// linha pra colocar mais de um led, tipo 2 ou mais"). Cada linha:
// { modelo_id, face: 'A'|'B', orientacao: 'h'|'v', pos_mm, margem_ini_mm,
//   margem_fim_mm }. idx = a linha que o formulário e o arraste editam.
let ledDraft = null;          // { linhas: [...], idx }
let ledViewer = null;
let ledAssembly = null;
let ledPreviewTimer = null;
const LED_AFASTAMENTO_PADRAO = 50; // afastamento padrão (agora da FRENTE, 22/10)

// LED MEDIDO DA FRENTE (22/10, Matt: "quero que os leds comecem na frente,
// estão começando de trás pra frente, quero inverter de frente pro fundo").
// O que fica GRAVADO não muda (pos_mm = distância da borda de cima/esquerda
// da vista, que nas peças deitadas e nas laterais é o FUNDO) — .ban, 3D e
// preço continuam lendo igual e projetos salvos não mexem. Só a TELA passa a
// mostrar/digitar a distância da FRENTE nessas peças, e a 1ª linha nasce a
// 50 da frente; as próximas andam da frente pro fundo.
function ledMedeDaFrente(part, linha) {
  const vi = ledVistaDaPeca(part);
  if (!vi || !linha) return false;
  const borda = linha.orientacao === 'v' ? vi.bordas.esq : vi.bordas.cima;
  return borda === 'fundo';
}
function ledPosMax(part, linha) {
  const L = (part && linha) ? Pricing.ledLayoutDaPeca(part, ledConfigDaLinha(linha)) : null;
  return L ? L.posMax : 0;
}
// gravado (do fundo) -> tela (da frente) e volta; é a mesma conta nos 2 sentidos
function ledPosTela(part, linha) {
  const v = Number(linha && linha.pos_mm) || 0;
  if (!ledMedeDaFrente(part, linha)) return v;
  return Math.max(Math.round((ledPosMax(part, linha) - v) * 10) / 10, 0);
}
function ledPosGravar(part, linha, tela) {
  if (!ledMedeDaFrente(part, linha)) return tela;
  return Math.max(Math.round((ledPosMax(part, linha) - tela) * 10) / 10, 0);
}

// 2ª rodada (2026-09-30), Matt: "todas as peças devem poder receber o canal
// do LED, se quiser colocar na lateral, ou no fundo". Entra toda peça-CHAPA
// fabricada que o 3D e o .ban sabem desenhar: sem giro/inclinação (o 3D não
// saberia a vista), sem caixa de gaveta/puxador/pé/eletro/cabide.
const LED_PAPEIS_ELEGIVEIS = { left: 1, right: 1, top: 1, bottom: 1, shelf: 1, countertop: 1, back: 1, baseboard: 1, drawer_side: 1, front: 1, free: 1 };
function projectLedPecasElegiveis(slot) {
  let parts = [];
  try {
    parts = resolvePiecesForViewer(
      projectSlotEffectivePiecesWithLeds(slot, null),
      { W: slot.width_mm, H: slot.height_mm, D: slot.depth_mm },
      slot.colorsByRole, slot.shelfQuantities, slot.dimOverrides, slot.pieceColorOverrides
    ) || [];
  } catch (e) { parts = []; }
  const vistos = new Set();
  return flatProjectPieces(parts).map(({ p, grupo }) => ({ p, grupo })).filter(({ p }) => {
    if (p.piece_id == null || vistos.has(p.piece_id)) return false;
    if (!LED_PAPEIS_ELEGIVEIS[p.position_role]) return false;
    if (p.origin === 'comprado' || p.rotation_y_deg || p.tilt_angle_deg) return false;
    if (p.shape_type && p.shape_type !== 'box') return false;
    const w = Number(p.width_mm) || 0, h = Number(p.height_mm) || 0, d = Number(p.depth_mm) || 0;
    if (!(w > 0) || !(h > 0) || !(d > 0)) return false;
    vistos.add(p.piece_id);
    return true;
  });
}

function ledModeloPorId(id) {
  const ms = projectLedModels();
  return ms.find((m) => String(m.id) === String(id)) || ms[0];
}

// Config completa de UMA linha (o que vai pro slot).
function ledConfigDaLinha(l) {
  if (!l) return null;
  const m = ledModeloPorId(l.modelo_id);
  const n = (v) => { const x = Number(v); return isFinite(x) && x > 0 ? Math.round(x * 10) / 10 : 0; };
  return {
    modelo_id: m.id, modelo_nome: m.name,
    largura_mm: Number(m.largura_mm), profundidade_mm: Number(m.profundidade_mm),
    face: l.face === 'A' ? 'A' : 'B',
    orientacao: l.orientacao === 'v' ? 'v' : 'h',
    pos_mm: n(l.pos_mm), margem_ini_mm: n(l.margem_ini_mm), margem_fim_mm: n(l.margem_fim_mm)
  };
}
function ledConfigsDoRascunho() {
  return ledDraft ? ledDraft.linhas.map(ledConfigDaLinha).filter(Boolean) : [];
}
function ledLinhaAtual() {
  return (ledDraft && ledDraft.linhas[ledDraft.idx]) || null;
}

// Mesma conta do .ban/3D/preço (Pricing.ledLayout) — o que a tela aceita é o
// que a máquina recebe. Devolve { layout, erro }.
function ledAvaliar(cfg, part) {
  if (!part) return { layout: null, erro: I18n.t('led.pick_piece') };
  const L = cfg ? Pricing.ledLayoutDaPeca(part, cfg) : null;
  if (!L) return { layout: null, erro: I18n.t('led.pick_piece') };
  const fmt = (v) => Math.round(v * 10) / 10;
  let erro = null;
  if (L.erro === 'modelo') erro = I18n.t('led.err_no_model');
  else if (L.erro === 'espessura') erro = I18n.t('led.err_thick', { p: fmt(L.led.profundidade_mm), e: fmt(L.T) });
  else if (L.erro === 'curto') erro = I18n.t('led.err_too_short');
  else if (L.erro === 'fora') erro = I18n.t('led.err_out', { max: fmt(L.posMax) });
  return { layout: L, erro };
}

function ledVistaDaPeca(part) {
  const e = part ? Pricing.ledEixos(part) : null;
  const L = e ? Pricing.ledLayout({ largura_mm: 1, profundidade_mm: 0 }, e.sizes, e.tAxis) : null;
  return L ? L.vista : null;
}

// TOP / UNDER (3ª rodada, Matt: "preciso um botão pra top e under"). É a
// face da peça DEITADA NA MÁQUINA — Top = Face A do .ban (a que a furadeira
// fura por cima), Under = Face B. Na peça espelhada (lateral direita) a
// Face A é o lado NEGATIVO do eixo da espessura; então Top é sempre a face
// de dentro das duas laterais, igual aos furos. Por baixo continua gravado o
// lado físico ('A' = +, 'B' = -), que é o que o 3D e o .ban leem.
function ledLadoTop(part) {
  const e = part ? Pricing.ledEixos(part) : null;
  return (e && e.mirror) ? 'B' : 'A';
}
function ledFaceDoBotao(part, botao) {
  const top = ledLadoTop(part);
  return botao === 'top' ? top : (top === 'A' ? 'B' : 'A');
}
function ledBotaoDaFace(part, face) {
  return face === ledLadoTop(part) ? 'top' : 'under';
}

// Linha nova: margens ZERADAS e 50 de afastamento do fundo (Matt, 3ª rodada:
// "começar sempre com as margens laterais zeradas e continuar com 50 de
// afastamento do fundo"). Direção padrão = a que mede do FUNDO na vista da
// peça (deitada: horizontal; lateral: vertical; fundo/porta: horizontal, a
// 50 de cima). Da 2ª linha em diante copia a anterior e anda mais 50.
function ledLinhaPadrao(part, anterior) {
  const vi = ledVistaDaPeca(part);
  const m = anterior ? ledModeloPorId(anterior.modelo_id) : projectLedModels()[0];
  if (anterior) {
    const larg = Number(m.largura_mm) || 0;
    const L = Pricing.ledLayoutDaPeca(part, ledConfigDaLinha(anterior));
    const max = L ? L.posMax : Infinity;
    // da frente pro fundo (22/10): na tela a distância da frente CRESCE
    const telaNova = Math.min(ledPosTela(part, anterior) + larg + LED_AFASTAMENTO_PADRAO, max);
    return Object.assign({}, anterior, { pos_mm: ledPosGravar(part, anterior, telaNova) });
  }
  const nova = {
    modelo_id: m.id,
    face: ledFaceDoBotao(part, (vi && vi.nome === 'cima') ? 'under' : 'top'),
    orientacao: (vi && vi.nome === 'lado') ? 'v' : 'h',
    pos_mm: 0, margem_ini_mm: 0, margem_fim_mm: 0
  };
  nova.pos_mm = ledPosGravar(part, nova, Math.min(LED_AFASTAMENTO_PADRAO, ledPosMax(part, nova)));
  return nova;
}

function openProjectSlotLed(slotId) {
  const slot = projectSlots.find((s) => s.id === slotId);
  const modal = document.getElementById('po-led-modal');
  if (!slot || !modal) return;
  ledModalSlotId = slotId;
  const titulo = document.getElementById('po-led-title');
  if (titulo) titulo.textContent = I18n.t('led.modal_title') + ((slot.module && slot.module.name) ? ' · ' + slot.module.name : '');
  const sel = document.getElementById('po-led-model');
  if (sel) {
    sel.innerHTML = projectLedModels().map((m) => '<option value="' + escapeHtmlCutlist(m.id) + '">'
      + escapeHtmlCutlist(m.name) + '</option>').join('');
  }
  const elegiveis = projectLedPecasElegiveis(slot);
  // abre na primeira peça que já tem LED; senão na primeira da lista
  const comLed = elegiveis.find(({ p }) => slot.ledConfigs && Pricing.ledLista(slot.ledConfigs[p.piece_id]).length);
  modal.classList.add('open');
  ledPortasAbertas = false;
  ledSelecionarPeca(slot, (comLed || elegiveis[0] || { p: {} }).p.piece_id);
  renderProjectLedPreview(slot);
}

function ledSelecionarPeca(slot, pieceId) {
  ledSelPieceId = pieceId == null ? null : pieceId;
  const salvos = Pricing.ledLista(pieceId != null && slot.ledConfigs ? slot.ledConfigs[pieceId] : null)
    .map((c) => Pricing.ledNormaliza(c));
  const part = ledPecaSelecionada(slot);
  const linhas = salvos.map((a) => ({
    modelo_id: ledModeloPorId(a.modelo_id).id, face: a.face, orientacao: a.orientacao,
    pos_mm: a.pos_mm, margem_ini_mm: a.margem_ini_mm, margem_fim_mm: a.margem_fim_mm
  }));
  ledDraft = { linhas: linhas.length ? linhas : [ledLinhaPadrao(part, null)], idx: 0 };
  renderProjectLedList(slot);
  renderProjectLedForm(slot);
}

// Medidas do LED na unidade do usuário (Matt 21/11: "preciso que apareçam as
// medidas na unidade do usuário, hoje está só em milímetros"). Em mm mantém
// 1 casa (como era); nas outras usa o formato padrão do portal.
function ledUni() { return (document.getElementById('po-unit-select') || {}).value || 'mm'; }
function ledFmtNum(mm) {
  const u = ledUni();
  const v = Number(mm) || 0;
  if (u === 'mm' || typeof formatDimensionNumber !== 'function') return String(Math.round(v * 10) / 10);
  return formatDimensionNumber(v, u);
}
function ledFmt(mm) { return ledFmtNum(mm) + ' ' + ((typeof unitAbbrev === 'function') ? unitAbbrev(ledUni()) : 'mm'); }
function ledRotuloUni(txt) { return String(txt).replace('(mm)', '(' + ((typeof unitAbbrev === 'function') ? unitAbbrev(ledUni()) : 'mm') + ')'); }
function ledLerCampo(txt) {
  const u = ledUni();
  const v = (typeof parseDimensionInput === 'function') ? parseDimensionInput(txt, u) : parseFloat(String(txt).replace(',', '.'));
  return (v != null && isFinite(v) && v > 0) ? Math.round(v * 10) / 10 : 0;
}

function ledNomeFace(vi, face) {
  return vi ? I18n.t('led.side_' + vi.faces[face]) : face;
}

function renderProjectLedList(slot) {
  const el = document.getElementById('po-led-pieces');
  if (!el) return;
  const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
  const lista = projectLedPecasElegiveis(slot);
  if (!lista.length) { el.innerHTML = '<p class="hint">' + escapeHtmlCutlist(I18n.t('led.no_pieces')) + '</p>'; return; }
  el.innerHTML = lista.map(({ p, grupo }) => {
    const qtd = Pricing.ledLista(slot.ledConfigs && slot.ledConfigs[p.piece_id]).length;
    const nome = (grupo ? grupo + ' · ' : '') + (p.reference || '');
    const med = formatDimension(Number(p.width_mm) || 0, unit) + ' × ' + formatDimension(Number(p.height_mm) || 0, unit)
      + ' × ' + formatDimension(Number(p.depth_mm) || 0, unit);
    return '<button type="button" class="po-led-piece' + (String(p.piece_id) === String(ledSelPieceId) ? ' active' : '')
      + '" data-led-piece="' + escapeHtmlCutlist(p.piece_id) + '"><span>' + escapeHtmlCutlist(nome) + '</span>'
      + '<small>' + escapeHtmlCutlist(med) + '</small>'
      + (qtd ? '<span class="po-led-badge">' + escapeHtmlCutlist(I18n.t('led.badge')) + (qtd > 1 ? ' × ' + qtd : '') + '</span>' : '')
      + '</button>';
  }).join('') + ledBarrasInfoHtml(slot);
}

// BARRAS DE LED (08/12, migration 397): quantas barras inteiras de 2 m o
// módulo leva — mesma conta do preço (Pricing.ledBarrasDoModulo no breakdown).
function ledBarrasInfoHtml(slot) {
  const bd = slot && slot.result && slot.result.breakdown;
  const linhas = Array.isArray(bd) ? bd.filter((p) => p && /^led-barras/.test(String(p.piece_id))) : [];
  if (!linhas.length) return '';
  const mMod = linhas.reduce((t, l) => t + (Number(l.led_total_m) || 0), 0);
  let tot = [];
  try {
    tot = Pricing.ledBarrasInteiras((typeof projectSlots !== 'undefined' ? projectSlots : [])
      .map((s) => s && s.result && s.result.breakdown).filter(Boolean));
  } catch (e) { tot = []; }
  const nTot = tot.reduce((t, x) => t + x.barras, 0);
  const mTot = tot.reduce((t, x) => t + x.metros, 0);
  return '<p class="hint po-led-barras">' + escapeHtmlCutlist(I18n.t('led.bars_info',
    { m: mMod.toFixed(2), mt: mTot.toFixed(2), n: nTot })) + '</p>';
}

function ledPecaSelecionada(slot) {
  if (ledSelPieceId == null) return null;
  const achada = projectLedPecasElegiveis(slot).find(({ p }) => String(p.piece_id) === String(ledSelPieceId));
  return achada ? achada.p : null;
}

// Primeiro erro entre TODAS as linhas (Aplicar só com todas válidas).
function ledErroGeral(part) {
  if (!part || !ledDraft) return { erro: I18n.t('led.pick_piece'), idx: -1 };
  for (let i = 0; i < ledDraft.linhas.length; i++) {
    const r = ledAvaliar(ledConfigDaLinha(ledDraft.linhas[i]), part);
    if (r.erro) return { erro: (ledDraft.linhas.length > 1 ? I18n.t('led.line_n', { n: i + 1 }) + ': ' : '') + r.erro, idx: i };
  }
  return { erro: null, idx: -1 };
}

// CANAL DO LED x FERRAGEM (2026-10-15, Matt: "quando inserir os LEDs,
// avisar quando ele pega em cima de alguma furação, por exemplo no minifix,
// isso vai dar problema na hora de produzir... pode acontecer em outro
// hardware também, como um calço de corrediça"). AVISO, não trava o Aplicar:
// às vezes a pessoa quer mesmo e muda a ferragem depois. Os furos são os do
// .ban (Drilling.holesNoModulo) e não dependem do LED — ficam em cache por
// slot/medidas enquanto a janela está aberta (o arraste do LED na vista 2D
// redesenha a cada movimento).
let ledFurosCache = { chave: null, holes: null, parts: null };
function ledFurosDoSlot(slot) {
  if (typeof Drilling === 'undefined' || !Drilling.holesNoModulo) return null;
  if (!projectDrillingsByComponent) {
    const p = ensureProjectDrillingCatalog();
    if (p && p.then) p.then(() => { try { renderProjectLedForm(slot); } catch (e) { /* janela fechou */ } });
    return null;
  }
  const W = Number(slot.width_mm) || 0, H = Number(slot.height_mm) || 0, D = Number(slot.depth_mm) || 0;
  const chave = [slot.id, W, H, D, (slot.layoutPieces || []).length, JSON.stringify(slot.pieceAdjustments || {}),
    (slot.removedPieceIds || []).join(','), slot.drawerModelId || '', JSON.stringify(slot.handle || '')].join('|');
  if (ledFurosCache.chave === chave) return ledFurosCache;
  let parts = [];
  try {
    parts = resolvePiecesForViewer(projectSlotEffectivePiecesWithLeds(slot, {}), { W, H, D },
      slot.colorsByRole, slot.shelfQuantities, slot.dimOverrides, slot.pieceColorOverrides) || [];
  } catch (e) { parts = []; }
  const holes = Drilling.holesNoModulo(parts, W, H, D, {
    drillingsByComponent: projectDrillingsByComponent, holesByPattern: projectHolesByPattern, settings: projectDrillingSettings
  });
  ledFurosCache = { chave, holes, parts, W, H, D };
  return ledFurosCache;
}
function ledNomeFerragem(c) {
  const d = Number(c.diameter) || 0;
  const k = c.tipo === 'copo_dobradica' ? 'led.hw_hinge_cup'
    : c.tipo === 'base_dobradica' ? 'led.hw_hinge_plate'
      : c.tipo === 'corredica' ? 'led.hw_slide_screw'
        : c.tipo === 'placa_corredica' ? 'led.hw_slide_plate'
          : c.tipo === 'suporte_prateleira' ? 'led.hw_shelf_pin'
            : c.tipo === 'linha_prateleira' ? 'led.hw_shelf_line'
              : c.tipo === 'suporte_cabide' ? 'led.hw_rod'
                : Math.abs(d - 5) < 0.6 ? 'led.hw_minifix_pin'
                  : (d >= 11.5 && d <= 20.5) ? 'led.hw_minifix_cam'
                    : Math.abs(d - 8) < 0.6 ? 'led.hw_dowel' : 'led.hw_hole';
  return I18n.t(k, { d: Math.round(d * 10) / 10 });
}
// TRIÂNGULO DE ATENÇÃO piscando no canto de cima à direita da vista 3D da
// janela do LED (15/10, Matt: "um triângulo amarelo grande de atenção na
// parte superior direita piscando quando ele pegar em algum componente, e
// mantém a mensagem que já existe"). Fica no PAI do #po-led-3d (o viewer
// pode refazer o conteúdo do container dele).
function ledAlertaTriangulo(ligado, titulo) {
  const v3 = document.getElementById('po-led-3d');
  const pai = v3 && v3.parentElement;
  if (!pai) return;
  let tri = document.getElementById('po-led-alerta');
  if (!tri) {
    tri = document.createElement('div');
    tri.id = 'po-led-alerta';
    tri.className = 'po-led-alerta';
    tri.setAttribute('role', 'alert');
    tri.innerHTML = '<svg viewBox="0 0 64 56" aria-hidden="true"><path d="M32 3 L61 53 H3 Z" fill="#ffcc00" stroke="#1f1d18" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<rect x="29" y="18" width="6" height="20" rx="2" fill="#1f1d18"/><circle cx="32" cy="45" r="3.6" fill="#1f1d18"/></svg>';
    if (getComputedStyle(pai).position === 'static') pai.style.position = 'relative';
    pai.appendChild(tri);
  }
  // alinha no canto de cima à direita da VISTA 3D (não da coluna inteira)
  tri.style.top = (v3.offsetTop + 10) + 'px';
  tri.style.left = (v3.offsetLeft + v3.offsetWidth - 74) + 'px';
  tri.title = titulo || '';
  tri.style.display = ligado ? '' : 'none';
}

function renderProjectLedConflitos(slot, part) {
  const el = document.getElementById('po-led-conflitos');
  if (!el) return;
  const esconde = () => { el.style.display = 'none'; el.innerHTML = ''; ledAlertaTriangulo(false); };
  if (!slot || !part || !ledDraft || typeof Drilling === 'undefined' || !Drilling.conflitosLed) return esconde();
  const f = ledFurosDoSlot(slot);
  if (!f || !f.holes) return esconde();
  let lista = [];
  try { lista = Drilling.conflitosLed(f.parts, f.W, f.H, f.D, f.holes, part.piece_id, ledConfigsDoRascunho()); } catch (e) { lista = []; }
  if (!lista.length) return esconde();
  const varias = ledDraft.linhas.length > 1;
  el.innerHTML = '<strong>⚠ ' + escapeHtmlCutlist(I18n.t('led.conflict_title')) + '</strong><ul>'
    + lista.map((c) => '<li>' + (varias ? escapeHtmlCutlist(I18n.t('led.line_n', { n: c.linha + 1 })) + ': ' : '')
      + escapeHtmlCutlist(ledNomeFerragem(c)) + (c.n > 1 ? ' ×' + c.n : '')
      + (c.peca ? ' <span class="dim">(' + escapeHtmlCutlist(c.peca) + ')</span>' : '') + '</li>').join('')
    + '</ul><p class="dim">' + escapeHtmlCutlist(I18n.t('led.conflict_hint')) + '</p>';
  el.style.display = '';
  ledAlertaTriangulo(true, I18n.t('led.conflict_title'));
}

function renderProjectLedForm(slot) {
  const part = ledPecaSelecionada(slot);
  const vi = ledVistaDaPeca(part);
  const linha = ledLinhaAtual();
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('po-led-piece-name', part ? (part.reference || '—') : '—');
  // linhas de LED (chips) + adicionar
  const linhasEl = document.getElementById('po-led-lines');
  if (linhasEl) {
    const n = ledDraft ? ledDraft.linhas.length : 0;
    linhasEl.innerHTML = (ledDraft ? ledDraft.linhas : []).map((l, i) => '<button type="button" class="po-led-line'
      + (i === ledDraft.idx ? ' active' : '') + '" data-led-line="' + i + '">' + escapeHtmlCutlist(I18n.t('led.line_n', { n: i + 1 }))
      + (n > 1 ? '<span class="x" data-led-line-del="' + i + '" title="' + escapeHtmlCutlist(I18n.t('led.remove_line_title')) + '">×</span>' : '')
      + '</button>').join('')
      + (part ? '<button type="button" class="po-led-line add" data-led-line-add="1">' + escapeHtmlCutlist(I18n.t('led.add_line')) + '</button>' : '');
  }
  const sel = document.getElementById('po-led-model');
  if (sel && linha) sel.value = String(linha.modelo_id);
  const botao = (part && linha) ? ledBotaoDaFace(part, linha.face) : null;
  document.querySelectorAll('#po-led-modal [data-led-face]').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-led-face') === botao);
  });
  set('po-led-side-hint', (vi && linha) ? ledNomeFace(vi, linha.face) : '');
  document.querySelectorAll('#po-led-modal [data-led-orient]').forEach((b) => {
    b.classList.toggle('active', !!linha && b.getAttribute('data-led-orient') === linha.orientacao);
  });
  // rótulos seguem a vista da peça: horizontal mede a posição da borda de
  // CIMA da vista e as margens nas bordas esquerda/direita; vertical, o
  // contrário
  const vert = !!linha && linha.orientacao === 'v';
  if (vi) {
    // borda que vira "fundo" mede da FRENTE (borda oposta) — ver ledMedeDaFrente
    const bordaPos = vert ? vi.bordas.esq : vi.bordas.cima;
    set('po-led-pos-label', ledRotuloUni(I18n.t('led.dist_' + (bordaPos === 'fundo' ? 'frente' : bordaPos))));
    set('po-led-mini-label', ledRotuloUni(I18n.t('led.margin_' + (vert ? vi.bordas.cima : vi.bordas.esq))));
    set('po-led-mfim-label', ledRotuloUni(I18n.t('led.margin_' + (vert ? vi.bordas.baixo : vi.bordas.dir))));
  }
  [['po-led-pos', 'pos_mm'], ['po-led-margin-ini', 'margem_ini_mm'], ['po-led-margin-fim', 'margem_fim_mm']].forEach(([id, campo]) => {
    const inp = document.getElementById(id);
    if (inp && linha && document.activeElement !== inp) inp.value = ledFmtNum(campo === 'pos_mm' ? ledPosTela(part, linha) : linha[campo]);
  });
  const cfg = ledConfigDaLinha(linha);
  const { layout } = ledAvaliar(cfg, part);
  set('po-led-length', (layout && !layout.erro) ? ledFmt(layout.comprimento_mm) : '—');
  set('po-led-groove', cfg ? I18n.t('led.groove_fmt', { w: cfg.largura_mm, p: cfg.profundidade_mm,
    f: I18n.t(botao === 'top' ? 'led.face_top_btn' : 'led.face_under_btn') + ' (' + ledNomeFace(vi, cfg.face) + ')' }) : '—');
  const geral = ledErroGeral(part);
  const errEl = document.getElementById('po-led-error');
  if (errEl) { errEl.textContent = geral.erro || ''; errEl.style.display = geral.erro ? '' : 'none'; }
  const apply = document.getElementById('po-led-apply-btn');
  if (apply) apply.disabled = !!geral.erro;
  renderProjectLedConflitos(slot, part);
  const rem = document.getElementById('po-led-remove-btn');
  if (rem) rem.style.visibility = (part && Pricing.ledLista(slot.ledConfigs && slot.ledConfigs[part.piece_id]).length) ? 'visible' : 'hidden';
  renderProjectLedDupBtn(slot, part);
  renderProjectLedRepBtn(slot);
  renderProjectLed2D(part);
}

// VISTA 2D da peça (2026-09-30 — Matt: "é importante ter um visualizador 2D
// da peça, em visão paralela, mostrando um tracejado onde vai ficar o LED").
// SVG em milímetros: a peça, todas as linhas de LED (a escolhida em laranja,
// as outras mais claras) e as cotas da escolhida, com o nome de cada borda.
// 3ª rodada: ARRASTÁVEL — pegar o meio da linha move a distância; as
// bolinhas das pontas mexem cada margem (ver o arraste em ligaLedEmbutido).
function renderProjectLed2D(part) {
  const el = document.getElementById('po-led-2d');
  const tit = document.getElementById('po-led-2d-view');
  if (!el) return;
  const vi = ledVistaDaPeca(part);
  const e = part ? Pricing.ledEixos(part) : null;
  if (!part || !vi || !e || !ledDraft) { el.innerHTML = ''; if (tit) tit.textContent = ''; return; }
  if (tit) tit.textContent = '· ' + I18n.t('led.view_' + vi.nome) + (part.reference ? ' · ' + part.reference : '');
  const W = Number(e.sizes[vi.h]) || 0, H = Number(e.sizes[vi.v]) || 0;
  const M = Math.max(W, H);
  const fs = M * 0.034;             // fonte em mm do desenho
  const pad = fs * 4.2;
  const r = (v) => Math.round(v * 10) / 10;
  const esc = escapeHtmlCutlist;
  const t = (x, y, txt, cls, extra) => '<text x="' + r(x) + '" y="' + r(y) + '" font-size="' + r(fs) + '" class="' + cls
    + '" text-anchor="middle" dominant-baseline="middle"' + (extra || '') + '>' + esc(txt) + '</text>';
  const linha = (x1, y1, x2, y2) => '<line x1="' + r(x1) + '" y1="' + r(y1) + '" x2="' + r(x2) + '" y2="' + r(y2)
    + '" class="cota" vector-effect="non-scaling-stroke" stroke-width="1"/>';
  const tick = fs * 0.35;
  const cotaH = (x1, x2, y) => (Math.abs(x2 - x1) < 0.05) ? '' : linha(x1, y, x2, y) + linha(x1, y - tick, x1, y + tick) + linha(x2, y - tick, x2, y + tick)
    + t((x1 + x2) / 2, y - fs * 0.75, ledFmtNum(Math.abs(x2 - x1)), 'cota-txt');
  const cotaV = (y1, y2, x) => (Math.abs(y2 - y1) < 0.05) ? '' : linha(x, y1, x, y2) + linha(x - tick, y1, x + tick, y1) + linha(x - tick, y2, x + tick, y2)
    + t(x - fs * 0.75, (y1 + y2) / 2, ledFmtNum(Math.abs(y2 - y1)), 'cota-txt', ' transform="rotate(-90 ' + r(x - fs * 0.75) + ' ' + r((y1 + y2) / 2) + ')"');
  // ZOOM (21/11, Matt: "dá uma opção de zoom nessa tela"): botões − / + /
  // ajustar, roda do mouse (aproxima onde o ponteiro está) e, com zoom,
  // arrastar o fundo move a vista. Trocar de peça volta ao desenho inteiro.
  const chaveZoom = String(part.piece_id) + '|' + vi.nome;
  if (ledZoom.chave !== chaveZoom) ledZoom = { k: 1, cx: 0, cy: 0, chave: chaveZoom };
  const caixa = { x: -pad, y: -pad, w: W + 2 * pad, h: H + 2 * pad };
  ledZoom.caixa = caixa;
  const vw = caixa.w / ledZoom.k, vh = caixa.h / ledZoom.k;
  if (ledZoom.k <= 1) { ledZoom.cx = caixa.x + caixa.w / 2; ledZoom.cy = caixa.y + caixa.h / 2; }
  ledZoom.cx = Math.min(Math.max(ledZoom.cx, caixa.x + vw / 2), caixa.x + caixa.w - vw / 2);
  ledZoom.cy = Math.min(Math.max(ledZoom.cy, caixa.y + vh / 2), caixa.y + caixa.h - vh / 2);
  let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + r(ledZoom.cx - vw / 2) + ' ' + r(ledZoom.cy - vh / 2) + ' ' + r(vw) + ' ' + r(vh)
    + '" preserveAspectRatio="xMidYMid meet"' + (ledZoom.k > 1 ? ' style="cursor:grab"' : '') + '>';
  svg += '<rect x="0" y="0" width="' + r(W) + '" height="' + r(H) + '" class="peca" vector-effect="non-scaling-stroke" stroke-width="1.5"/>';
  svg += t(W / 2, -pad + fs * 0.9, I18n.t('led.edge_' + vi.bordas.cima), 'borda-txt');
  svg += t(W / 2, H + pad - fs * 0.9, I18n.t('led.edge_' + vi.bordas.baixo), 'borda-txt');
  svg += t(-pad + fs * 0.9, H / 2, I18n.t('led.edge_' + vi.bordas.esq), 'borda-txt', ' transform="rotate(-90 ' + r(-pad + fs * 0.9) + ' ' + r(H / 2) + ')"');
  svg += t(W + pad - fs * 0.9, H / 2, I18n.t('led.edge_' + vi.bordas.dir), 'borda-txt', ' transform="rotate(90 ' + r(W + pad - fs * 0.9) + ' ' + r(H / 2) + ')"');
  const grab = Math.max(fs * 0.9, 1);   // área de pegar em volta da linha
  const desenha = (i, ativo) => {
    const { layout: L, erro } = ledAvaliar(ledConfigDaLinha(ledDraft.linhas[i]), part);
    if (!L) return '';
    const a0 = Math.max(L.a0, 0), a1 = Math.min(L.a1, W), b0 = Math.max(L.b0, 0), b1 = Math.min(L.b1, H);
    if (!(a1 > a0 && b1 > b0)) return '';
    let s = '';
    const vert = L.led.orientacao === 'v';
    // alça invisível mais gorda que o rasgo (17,5 mm some numa peça de 2 m)
    const hx = vert ? a0 - grab : a0, hy = vert ? b0 : b0 - grab;
    const hw = vert ? (a1 - a0) + 2 * grab : a1 - a0, hh = vert ? b1 - b0 : (b1 - b0) + 2 * grab;
    s += '<rect x="' + r(a0) + '" y="' + r(b0) + '" width="' + r(a1 - a0) + '" height="' + r(b1 - b0) + '" class="led'
      + (ativo ? '' : ' outro') + (erro ? ' erro' : '') + '" vector-effect="non-scaling-stroke" stroke-width="1.5"/>';
    s += '<rect x="' + r(hx) + '" y="' + r(hy) + '" width="' + r(hw) + '" height="' + r(hh) + '" fill="transparent" class="led"'
      + ' style="stroke:none" data-led-drag="corpo" data-led-idx="' + i + '"/>';
    if (ativo) {
      const rr = fs * 0.45;
      const pontas = vert
        ? [[(a0 + a1) / 2, b0, 'ini'], [(a0 + a1) / 2, b1, 'fim']]
        : [[a0, (b0 + b1) / 2, 'ini'], [a1, (b0 + b1) / 2, 'fim']];
      pontas.forEach(([x, y, q]) => {
        s += '<circle cx="' + r(x) + '" cy="' + r(y) + '" r="' + r(rr) + '" class="ponta' + (vert ? ' v' : '') + '" data-led-drag="' + q + '" data-led-idx="' + i + '"/>';
      });
      const off = fs * 2.2;
      if (vert) {
        const x = Math.min(a1 + off, W + pad * 0.55);
        s += cotaV(0, b0, x) + cotaV(b1, H, x);
        const y = H + fs * 1.6;
        s += cotaH(0, a0, y) + cotaH(a1, W, y);
      } else {
        const y = Math.min(b1 + off, H + pad * 0.55);
        s += cotaH(0, a0, y) + cotaH(a1, W, y);
        const x = -fs * 1.6;
        s += cotaV(0, b0, x) + cotaV(b1, H, x);
      }
    }
    return s;
  };
  ledDraft.linhas.forEach((_, i) => { if (i !== ledDraft.idx) svg += desenha(i, false); });
  svg += desenha(ledDraft.idx, true);   // a escolhida por cima
  svg += '</svg>';
  el.innerHTML = svg;
}

// Arrastar na vista 2D. Coordenada do mouse -> mm do desenho pela matriz do
// próprio SVG (getScreenCTM), então funciona em qualquer tamanho da janela.
let ledArraste = null;
let ledZoom = { k: 1, cx: 0, cy: 0, chave: null };
const LED_ZOOM_MAX = 12;
// muda o zoom mantendo fixo o ponto 'em' (mm do desenho); sem 'em', o centro
function ledZoomPara(k, em) {
  const k0 = ledZoom.k;
  const k1 = Math.min(Math.max(k, 1), LED_ZOOM_MAX);
  if (em && k1 !== k0) {
    ledZoom.cx = em.x + (ledZoom.cx - em.x) * (k0 / k1);
    ledZoom.cy = em.y + (ledZoom.cy - em.y) * (k0 / k1);
  }
  ledZoom.k = k1;
}
function ledPontoSvg(ev) {
  const svg = document.querySelector('#po-led-2d svg');
  if (!svg || !svg.getScreenCTM || !svg.createSVGPoint) return null;
  const m = svg.getScreenCTM();
  if (!m) return null;
  const p = svg.createSVGPoint();
  p.x = ev.clientX; p.y = ev.clientY;
  const q = p.matrixTransform(m.inverse());
  return { x: q.x, y: q.y };
}
function ledAplicarArraste(slot, ponto, a) {
  if (!a) return;
  const l = ledDraft && ledDraft.linhas[a.idx];
  const part = ledPecaSelecionada(slot);
  if (!l || !part || !ponto) return;
  const e = Pricing.ledEixos(part), vi = ledVistaDaPeca(part);
  const W = Number(e.sizes[vi.h]) || 0, H = Number(e.sizes[vi.v]) || 0;
  const larg = Number(ledModeloPorId(l.modelo_id).largura_mm) || 0;
  const meio = (v) => Math.round(v * 2) / 2;       // passo de 0,5 mm
  const lim = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(hi, lo));
  const vert = l.orientacao === 'v';
  if (a.modo === 'corpo') {
    const d = vert ? ponto.x - a.inicio.x : ponto.y - a.inicio.y;
    l.pos_mm = meio(lim(a.pos0 + d, 0, (vert ? W : H) - larg));
  } else {
    const comp = vert ? H : W;
    const coord = vert ? ponto.y : ponto.x;
    const outra = a.modo === 'ini' ? l.margem_fim_mm : l.margem_ini_mm;
    const v = a.modo === 'ini' ? coord : comp - coord;
    l[a.modo === 'ini' ? 'margem_ini_mm' : 'margem_fim_mm'] = meio(lim(v, 0, comp - outra - 10));
  }
  renderProjectLedForm(slot);
  agendarPreviewLed(slot);
}

// 3D do módulo com o RASCUNHO aplicado na peça escolhida (prévia ao vivo) +
// contorno na peça. Instância própria, igual à explodida do "Peças do móvel".
function renderProjectLedPreview(slot) {
  const cont = document.getElementById('po-led-3d');
  if (!cont || typeof ViewerComposition === 'undefined' || !ViewerComposition.createInstance) return;
  if (!ledViewer) ledViewer = ViewerComposition.createInstance();
  ledViewer.init('po-led-3d');
  // girar por baixo pra ver o LED embaixo da prateleira (o teto de ~90° é
  // do ambiente, não faz sentido num móvel solto)
  if (typeof ledViewer.setOrbitFree === 'function') ledViewer.setOrbitFree(true);
  const configs = Object.assign({}, slot.ledConfigs || {});
  const part = ledPecaSelecionada(slot);
  if (part && ledDraft) {
    const validas = ledConfigsDoRascunho().filter((c) => !ledAvaliar(c, part).erro);
    if (validas.length) configs[part.piece_id] = validas; else delete configs[part.piece_id];
  }
  const asm = buildCompositionAssemblies([{
    pieces: projectSlotEffectivePiecesWithLeds(slot, configs),
    width_mm: slot.width_mm, height_mm: slot.height_mm, depth_mm: slot.depth_mm,
    colorsByRole: slot.colorsByRole, pieceColorOverrides: slot.pieceColorOverrides || {},
    shelfQuantities: slot.shelfQuantities, dimOverrides: slot.dimOverrides
  }]);
  ledAssembly = (asm && asm[0]) || null;
  if (!ledAssembly) return;
  ledViewer.render(asm, null, null);
  // portas abertas pelo botão continuam abertas depois de redesenhar
  // (a cena nova nasce com as portas fechadas; o estado da instância pode
  // ainda dizer "abertas" — duas viradas garantem abertas de verdade)
  if (ledViewer.toggleDoors && ledViewer.areDoorsOpen) {
    if (ledPortasAbertas) { if (ledViewer.areDoorsOpen()) ledViewer.toggleDoors(); ledViewer.toggleDoors(); }
    else if (ledViewer.areDoorsOpen()) ledViewer.toggleDoors();
  }
  ledLigaCliqueNo3D(cont, slot);
  if (part && typeof ledViewer.setHoverHighlight === 'function' && ledAssembly.group) {
    let alvo = null;
    ledAssembly.group.traverse((o) => {
      if (!alvo && o.userData && o.userData.pieceId != null && String(o.userData.pieceId) === String(part.piece_id)) alvo = o;
    });
    ledViewer.setHoverHighlight(alvo);
  }
}
// CLIQUE NA PEÇA DO 3D (05/12, Matt: "quero poder clicar na peça e ela
// selecionar qual peça é pra aplicar o LED; se abrir porta posso selecionar
// dentro"). Clique curto (sem arrastar) = a peça embaixo do ponteiro vira a
// selecionada, se ela aceita LED. Botão no canto abre/fecha as portas.
let ledPortasAbertas = false;
function ledLigaCliqueNo3D(cont, slot) {
  cont.__ledSlotId = slot.id;
  if (!cont.__ledClique) {
    cont.__ledClique = true;
    let ini = null;
    cont.addEventListener('pointerdown', (e) => { ini = (e.button === 0) ? { x: e.clientX, y: e.clientY, t: Date.now() } : null; });
    cont.addEventListener('pointerup', (e) => {
      if (!ini || Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > 5 || Date.now() - ini.t > 600) { ini = null; return; }
      ini = null;
      if (!ledViewer || typeof ledViewer.pickAnyPieceAt !== 'function') return;
      const hit = ledViewer.pickAnyPieceAt(e.clientX, e.clientY);
      const sl = projectSlots.find((s) => s.id === cont.__ledSlotId);
      if (!hit || !sl) return;
      const ok = projectLedPecasElegiveis(sl).some(({ p }) => String(p.piece_id) === String(hit.pieceId));
      if (!ok || String(hit.pieceId) === String(ledSelPieceId)) return;
      ledSelecionarPeca(sl, hit.pieceId);
      renderProjectLedPreview(sl);
      const item = document.querySelector('#po-led-pieces .po-led-piece.active');
      if (item && item.scrollIntoView) item.scrollIntoView({ block: 'nearest' });
    });
  }
  const pai = cont.parentElement;
  if (!pai) return;
  if (getComputedStyle(pai).position === 'static') pai.style.position = 'relative';
  let b = pai.querySelector('#po-led-doors-btn');
  const temPortas = !!(ledViewer && ledViewer.countOpenables && ledViewer.countOpenables() > 0);
  if (!b) {
    b = document.createElement('button');
    b.type = 'button'; b.id = 'po-led-doors-btn'; b.className = 'secondary';
    b.style.cssText = 'position:absolute;left:10px;top:10px;z-index:3;min-height:34px;padding:0 12px;border-radius:8px;font-size:12px;font-weight:600;background:#fff;color:#1d1b18;border:1px solid #d9d4cc;';
    b.addEventListener('click', () => {
      if (!ledViewer || !ledViewer.toggleDoors) return;
      ledViewer.toggleDoors();
      ledPortasAbertas = !!(ledViewer.areDoorsOpen && ledViewer.areDoorsOpen());
      b.textContent = I18n.t(ledPortasAbertas ? 'led.close_doors' : 'led.open_doors');
    });
    pai.appendChild(b);
  }
  b.style.display = temPortas ? '' : 'none';
  b.textContent = I18n.t(ledPortasAbertas ? 'led.close_doors' : 'led.open_doors');
  b.title = I18n.t('led.click_hint');
}
function agendarPreviewLed(slot) {
  if (ledPreviewTimer) clearTimeout(ledPreviewTimer);
  ledPreviewTimer = setTimeout(() => { ledPreviewTimer = null; renderProjectLedPreview(slot); }, 180);
}

function aplicarLedNaPeca(slot) {
  const part = ledPecaSelecionada(slot);
  if (!part || ledErroGeral(part).erro) return;
  slot.ledConfigs = Object.assign({}, slot.ledConfigs || {}, { [part.piece_id]: ledConfigsDoRascunho() });
  recomputeProjectSlotPricing(slot);
  renderProjectCanvas();
  markProjectDirty();
  renderProjectLedList(slot);
  renderProjectLedForm(slot);
  renderProjectLedPreview(slot);
}

// DUPLICAR LED NAS PEÇAS IGUAIS (22/10, Matt: "botão duplicar pras mesmas
// peças do módulo depois de aplicado o LED em uma peça"). "Igual" = mesmo
// tipo de peça (lateral esquerda e direita contam como o mesmo tipo) + mesma
// largura/altura/profundidade. Copia a lista de LEDs já APLICADA na peça
// escolhida (não o rascunho). A face é traduzida pelo botão Top/Under: na
// lateral direita (espelhada) o Top é o lado B — copiar 'A' cru jogaria o
// rasgo pra face de fora.
const LED_GRUPO_PAPEL = { left: 'lateral', right: 'lateral' };
function ledPecasIguais(slot, part) {
  if (!part) return [];
  const papel = (p) => LED_GRUPO_PAPEL[p.position_role] || p.position_role;
  const med = (p) => [p.width_mm, p.height_mm, p.depth_mm].map((v) => Math.round(Number(v) || 0)).join('x');
  const alvoPapel = papel(part), alvoMed = med(part);
  return projectLedPecasElegiveis(slot).map(({ p }) => p)
    .filter((p) => String(p.piece_id) !== String(part.piece_id) && papel(p) === alvoPapel && med(p) === alvoMed);
}
function renderProjectLedDupBtn(slot, part) {
  const b = document.getElementById('po-led-dup-btn');
  if (!b) return;
  const aplicados = part ? Pricing.ledLista(slot.ledConfigs && slot.ledConfigs[part.piece_id]) : [];
  const iguais = aplicados.length ? ledPecasIguais(slot, part) : [];
  b.style.display = iguais.length ? '' : 'none';
  b.textContent = I18n.t('led.dup_btn', { n: iguais.length });
  b.title = I18n.t('led.dup_title');
}
function duplicarLedNasIguais(slot) {
  const part = ledPecaSelecionada(slot);
  const origem = part ? Pricing.ledLista(slot.ledConfigs && slot.ledConfigs[part.piece_id]) : [];
  if (!part || !origem.length) return;
  const iguais = ledPecasIguais(slot, part);
  if (!iguais.length) return;
  const novo = Object.assign({}, slot.ledConfigs || {});
  iguais.forEach((p) => {
    novo[p.piece_id] = origem.map((c) => {
      const n = Pricing.ledNormaliza(c);
      return Object.assign({}, c, { face: ledFaceDoBotao(p, ledBotaoDaFace(part, n.face)) });
    }).filter((c) => !ledAvaliar(c, p).erro);
    if (!novo[p.piece_id].length) delete novo[p.piece_id];
  });
  slot.ledConfigs = novo;
  recomputeProjectSlotPricing(slot);
  renderProjectCanvas();
  markProjectDirty();
  renderProjectLedList(slot);
  renderProjectLedForm(slot);
  renderProjectLedPreview(slot);
}

// REPETIR O LED NOS MÓDULOS IGUAIS (30/12, Matt: "quando tem outros módulos
// iguais, podia repetir pra todos os módulos… hoje é só do módulo"). Igual =
// mesmo módulo do catálogo, mesmas medidas, e TODA peça que tem LED no de
// origem existe no outro no mesmo lugar (tipo + medida + posição — o piece_id
// das peças do Construtor muda de um módulo pro outro). Interior diferente =
// não conta. Copia os LEDs já APLICADOS de todas as peças; o LED que o outro
// tiver em outras peças fica.
function ledAssinaturaPeca(p, grupo) {
  const r = (v) => Math.round(Number(v) || 0);
  return [grupo || '', p.position_role, p.component_id || '', r(p.width_mm), r(p.height_mm), r(p.depth_mm),
    r(p.offset_x_mm), r(p.offset_y_mm), r(p.offset_z_mm)].join('|');
}
function ledPorAssinatura(slot) {
  const m = new Map();
  projectLedPecasElegiveis(slot).forEach(({ p, grupo }) => {
    const base = ledAssinaturaPeca(p, grupo);
    let k = base, i = 1;
    while (m.has(k)) { i += 1; k = base + '#' + i; }
    m.set(k, p);
  });
  return m;
}
// [{ slot, novo: { piece_id: [configs] } }] dos módulos iguais que ainda não estão com este LED
function ledModulosIguais(slot) {
  const cfgs = (slot && slot.ledConfigs) || {};
  const origem = [];
  ledPorAssinatura(slot).forEach((p, k) => { const l = Pricing.ledLista(cfgs[p.piece_id]); if (l.length) origem.push({ k, l }); });
  if (!origem.length) return [];
  const mod = (s) => String((s.module && s.module.id) || s.module_id || '');
  const med = (s) => [s.width_mm, s.height_mm, s.depth_mm].map((v) => Math.round(Number(v) || 0)).join('x');
  const out = [];
  projectSlots.forEach((s) => {
    if (s === slot || s.id === slot.id || mod(s) !== mod(slot) || med(s) !== med(slot)) return;
    const pecas = ledPorAssinatura(s), novo = {};
    const serve = origem.every(({ k, l }) => {
      const p = pecas.get(k);
      if (!p || l.some((c) => ledAvaliar(c, p).erro)) return false;
      novo[p.piece_id] = JSON.parse(JSON.stringify(l));
      return true;
    });
    if (!serve) return;
    const jaTem = Object.keys(novo).every((id) => JSON.stringify(Pricing.ledLista(s.ledConfigs && s.ledConfigs[id])) === JSON.stringify(novo[id]));
    if (!jaTem) out.push({ slot: s, novo });
  });
  return out;
}
function renderProjectLedRepBtn(slot) {
  const b = document.getElementById('po-led-rep-btn');
  if (!b) return;
  let n = 0;
  try { n = ledModulosIguais(slot).length; } catch (e) { console.warn('[led] módulos iguais', e); }
  b.style.display = n ? '' : 'none';
  b.textContent = I18n.t('led.rep_btn', { n });
  b.title = I18n.t('led.rep_title');
}
function repetirLedNosModulosIguais(slot) {
  const alvos = ledModulosIguais(slot);
  if (!alvos.length) return;
  alvos.forEach(({ slot: s, novo }) => {
    s.ledConfigs = Object.assign({}, s.ledConfigs || {}, novo);
    recomputeProjectSlotPricing(s);
  });
  renderProjectCanvas();
  markProjectDirty();
  renderProjectLedList(slot);
  renderProjectLedForm(slot);
}

function removerLedDaPeca(slot) {
  const part = ledPecaSelecionada(slot);
  if (!part || !slot.ledConfigs || !slot.ledConfigs[part.piece_id]) return;
  const novo = Object.assign({}, slot.ledConfigs);
  delete novo[part.piece_id];
  slot.ledConfigs = novo;
  recomputeProjectSlotPricing(slot);
  renderProjectCanvas();
  markProjectDirty();
  ledSelecionarPeca(slot, part.piece_id);
  renderProjectLedPreview(slot);
}

(function ligaLedEmbutido() {
  const b = document.getElementById('po-proj-slot-led-btn');
  if (b) {
    b.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (selectedProjectSlotId != null) openProjectSlotLed(selectedProjectSlotId);
    });
  }
  const modal = document.getElementById('po-led-modal');
  if (!modal) return;
  const slotAtual = () => projectSlots.find((s) => s.id === ledModalSlotId) || null;
  const fecha = () => {
    modal.classList.remove('open');
    if (ledViewer && typeof ledViewer.setHoverHighlight === 'function') ledViewer.setHoverHighlight(null);
  };
  const fechar = document.getElementById('po-led-close');
  if (fechar) fechar.addEventListener('click', fecha);
  // soltar um arraste da vista 2D em cima do fundo escuro NÃO fecha a janela
  // (o navegador manda o click pro ancestral comum, que pode ser o fundo)
  let fimArraste = 0;
  modal.addEventListener('click', (e) => { if (e.target === modal && Date.now() - fimArraste > 400) fecha(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('open')) fecha(); });
  const redesenha = (slot) => { renderProjectLedForm(slot); agendarPreviewLed(slot); };

  const lista = document.getElementById('po-led-pieces');
  if (lista) lista.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-led-piece]');
    const slot = slotAtual();
    if (!btn || !slot) return;
    ledSelecionarPeca(slot, btn.getAttribute('data-led-piece'));
    renderProjectLedPreview(slot);
  });
  // linhas de LED: escolher / adicionar / tirar
  const linhasEl = document.getElementById('po-led-lines');
  if (linhasEl) linhasEl.addEventListener('click', (e) => {
    const slot = slotAtual();
    if (!slot || !ledDraft) return;
    const del = e.target.closest('[data-led-line-del]');
    const add = e.target.closest('[data-led-line-add]');
    const sel = e.target.closest('[data-led-line]');
    if (del) {
      const i = Number(del.getAttribute('data-led-line-del'));
      if (ledDraft.linhas.length > 1) {
        ledDraft.linhas.splice(i, 1);
        if (ledDraft.idx >= i && ledDraft.idx > 0) ledDraft.idx -= 1;
        ledDraft.idx = Math.min(ledDraft.idx, ledDraft.linhas.length - 1);
      }
    } else if (add) {
      ledDraft.linhas.push(ledLinhaPadrao(ledPecaSelecionada(slot), ledDraft.linhas[ledDraft.linhas.length - 1]));
      ledDraft.idx = ledDraft.linhas.length - 1;
    } else if (sel) {
      ledDraft.idx = Number(sel.getAttribute('data-led-line'));
    } else return;
    redesenha(slot);
  });
  modal.querySelectorAll('[data-led-face]').forEach((bt) => bt.addEventListener('click', () => {
    const slot = slotAtual();
    const l = ledLinhaAtual();
    if (!slot || !l) return;
    l.face = ledFaceDoBotao(ledPecaSelecionada(slot), bt.getAttribute('data-led-face'));
    redesenha(slot);
  }));
  modal.querySelectorAll('[data-led-orient]').forEach((bt) => bt.addEventListener('click', () => {
    const slot = slotAtual();
    const l = ledLinhaAtual();
    if (!slot || !l) return;
    l.orientacao = bt.getAttribute('data-led-orient');
    redesenha(slot);
  }));
  const sel = document.getElementById('po-led-model');
  if (sel) sel.addEventListener('change', () => {
    const slot = slotAtual();
    const l = ledLinhaAtual();
    if (!slot || !l) return;
    l.modelo_id = sel.value;
    redesenha(slot);
  });
  // Campo vazio no meio da digitação conta 0 (não volta pro valor antigo).
  [['po-led-pos', 'pos_mm'], ['po-led-margin-ini', 'margem_ini_mm'], ['po-led-margin-fim', 'margem_fim_mm']].forEach(([id, campo]) => {
    const inp = document.getElementById(id);
    if (!inp) return;
    const muda = () => {
      const slot = slotAtual();
      const l = ledLinhaAtual();
      if (!slot || !l) return;
      const tela = ledLerCampo(inp.value);
      l[campo] = campo === 'pos_mm' ? ledPosGravar(ledPecaSelecionada(slot), l, tela) : tela;
      redesenha(slot);
    };
    inp.addEventListener('input', muda);
    inp.addEventListener('change', muda);
  });
  // trocou a unidade com a janela do LED aberta: reescreve campos e cotas
  const uniSel = document.getElementById('po-unit-select');
  if (uniSel) uniSel.addEventListener('change', () => {
    const slot = slotAtual();
    if (slot && ledDraft) { try { renderProjectLedForm(slot); } catch (e) { /* janela fechada */ } }
  });
  // ARRASTE na vista 2D (3ª rodada — Matt: "tem como arrastar com mouse essa
  // linha, seja vertical ou horizontal"). Meio da linha = distância; bolinha
  // da ponta = margem daquela ponta. Pegar uma linha que não é a escolhida
  // já passa a editar ela.
  const area = document.getElementById('po-led-2d');
  if (area) {
    area.addEventListener('pointerdown', (ev) => {
      const alvo = ev.target.closest && ev.target.closest('[data-led-drag]');
      const slot = slotAtual();
      if (!alvo || !slot || !ledDraft) return;
      const idx = Number(alvo.getAttribute('data-led-idx'));
      const l = ledDraft.linhas[idx];
      const ponto = ledPontoSvg(ev);
      if (!l || !ponto) return;
      ev.preventDefault();
      ledDraft.idx = idx;
      ledArraste = { idx, modo: alvo.getAttribute('data-led-drag'), inicio: ponto, pos0: Number(l.pos_mm) || 0 };
      renderProjectLedForm(slot);
    });
    // ---- zoom: roda do mouse, botões e arrastar o fundo (ver ledZoom) ----
    const redesenha2D = () => { const slot = slotAtual(); if (slot) renderProjectLed2D(ledPecaSelecionada(slot)); };
    let ledPan = null;
    area.addEventListener('wheel', (ev) => {
      if (!ledDraft || !area.querySelector('svg')) return;
      ev.preventDefault();
      ledZoomPara(ledZoom.k * (ev.deltaY < 0 ? 1.25 : 0.8), ledPontoSvg(ev));
      redesenha2D();
    }, { passive: false });
    area.addEventListener('pointerdown', (ev) => {
      if (ledZoom.k <= 1 || (ev.target.closest && ev.target.closest('[data-led-drag]'))) return;
      const svgEl = area.querySelector('svg');
      if (!svgEl) return;
      const rc = svgEl.getBoundingClientRect();
      const cx = ledZoom.caixa || { w: 1, h: 1 };
      // mm do desenho por pixel da tela (o SVG encaixa inteiro: "meet")
      const mmPx = Math.max((cx.w / ledZoom.k) / Math.max(rc.width, 1), (cx.h / ledZoom.k) / Math.max(rc.height, 1));
      ledPan = { x: ev.clientX, y: ev.clientY, cx: ledZoom.cx, cy: ledZoom.cy, mmPx };
      ev.preventDefault();
    });
    const wrapZoom = area.parentElement;
    if (wrapZoom) wrapZoom.addEventListener('click', (ev) => {
      const b = ev.target.closest && ev.target.closest('[data-led-zoom]');
      if (!b) return;
      const q = b.getAttribute('data-led-zoom');
      ledZoomPara(q === 'in' ? ledZoom.k * 1.5 : (q === 'out' ? ledZoom.k / 1.5 : 1));
      redesenha2D();
    });
    const move = (ev) => {
      if (ledPan) {
        ledZoom.cx = ledPan.cx - (ev.clientX - ledPan.x) * ledPan.mmPx;
        ledZoom.cy = ledPan.cy - (ev.clientY - ledPan.y) * ledPan.mmPx;
        redesenha2D();
        return;
      }
      if (!ledArraste) return;
      const slot = slotAtual();
      if (slot) ledAplicarArraste(slot, ledPontoSvg(ev), ledArraste);
    };
    const solta = () => { ledPan = null; if (ledArraste) fimArraste = Date.now(); ledArraste = null; };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', solta);
    window.addEventListener('pointercancel', solta);
  }
  const apply = document.getElementById('po-led-apply-btn');
  if (apply) apply.addEventListener('click', () => { const slot = slotAtual(); if (slot) aplicarLedNaPeca(slot); });
  const rem = document.getElementById('po-led-remove-btn');
  if (rem) rem.addEventListener('click', () => { const slot = slotAtual(); if (slot) removerLedDaPeca(slot); });
  const dup = document.getElementById('po-led-dup-btn');
  if (dup) dup.addEventListener('click', () => { const slot = slotAtual(); if (slot) duplicarLedNasIguais(slot); });
  const rep = document.getElementById('po-led-rep-btn');
  if (rep) rep.addEventListener('click', () => { const slot = slotAtual(); if (slot) repetirLedNosModulosIguais(slot); });
})();

// ==========================================================================
// PEÇA SELECIONADA POR DUPLO CLIQUE (2026-10-02)
// ==========================================================================
// Matt: "dar dois cliques rápidos em qualquer peça/componente do ambiente,
// tipo uma porta. e com esse clique poder deletar ou esticar, mover... nos
// mesmos comandos que já temos hoje". Decisões dele: o duplo clique passa a
// SÓ selecionar a peça (não enquadra mais o módulo); vale pra QUALQUER peça;
// muda a produção (3D, preço, corte, etiqueta, .ban); comando = setas 3D na
// peça, iguais às do módulo.
//
// Como: setas nos 6 sentidos dos eixos do MÓDULO (X largura, Y altura, Z
// profundidade). Arrastar uma seta estica a peça pra aquele lado; arrastar a
// própria peça move no plano de frente (X/Y). O ajuste vira
// slot.pieceAdjustments[piece_id] = { dx, dy, dz, dw, dh, dd } (mm) e entra
// nas fórmulas da peça em projectSlotEffectivePieces (applyPieceAdjustmentsDeep,
// js/module-pieces.js) — por isso vale pra tudo. Remover = o mesmo
// removedPieceIds do modal "Peças do móvel".
//
// LIMITAÇÃO (a mesma do remover): peça de catálogo com N cópias do mesmo id
// (ex.: "3 prateleiras" de um cadastro só) mexe nas N juntas. Peça do
// Construtor tem id próprio por vão e mexe sozinha.
let projectSelectedPiece = null;   // { slotId, pieceId, reference }
let projectPieceDragState = null;
const PROJECT_PIECE_ARROW_GAP_M = 0.03;
const PROJECT_PIECE_MIN_MM = 3;

function selectProjectPiece(slotId, pieceId, reference, info) {
  if (pieceId == null) return;
  // info = medidas da peça clicada (pieceInfo) — mostradas no rodapé
  // (refreshProject3DStatusBar, portal-08)
  projectSelectedPiece = { slotId, pieceId, reference: reference || null, info: info || null };
  refreshProject3DResizeArrows();
  renderProjectPieceToolbar();
  // painel do puxador passa a mostrar só esta frente (27/11)
  try { renderProjectConfigPanel(); } catch (e) { /* painel fechado */ }
  if (typeof refreshProject3DStatusBar === 'function') refreshProject3DStatusBar();
}

function clearProjectPieceSelection() {
  if (!projectSelectedPiece) return;
  projectSelectedPiece = null;
  projectPieceDragState = null;
  if (ViewerProjectEdit && ViewerProjectEdit.setPieceOutline) ViewerProjectEdit.setPieceOutline(null);
  renderProjectPieceToolbar();
  refreshProject3DResizeArrows();
  try { renderProjectConfigPanel(); } catch (e) { /* painel fechado */ }
  if (typeof refreshProject3DStatusBar === 'function') refreshProject3DStatusBar();
}

// Chamado no começo de refreshProject3DResizeArrows: com peça selecionada,
// as setas são DA PEÇA. Devolve true quando desenhou.
function refreshProjectPieceArrows() {
  if (!projectSelectedPiece || !ViewerProjectEdit || !ViewerProjectEdit.getPieceFrame) return false;
  const slot = projectSlots.find((s) => s.id === projectSelectedPiece.slotId);
  const frame = slot ? ViewerProjectEdit.getPieceFrame(slot.id, projectSelectedPiece.pieceId) : null;
  if (!frame) {
    // peça sumiu (removida, módulo trocado...) — sai do modo peça
    projectSelectedPiece = null;
    if (ViewerProjectEdit.setPieceOutline) ViewerProjectEdit.setPieceOutline(null);
    renderProjectPieceToolbar();
    return false;
  }
  ViewerProjectEdit.setPieceOutline(frame);
  const spec = [];
  const espessura = projectPieceThicknessAxis(frame);
  ['x', 'y', 'z'].forEach((k) => {
    // ESPESSURA NÃO MUDA (Matt, 02/10: "não posso mudar a espessura do
    // material") — sem seta no eixo da espessura da chapa.
    if (k === espessura) return;
    const a = frame.axes[k];
    [1, -1].forEach((sg) => {
      const off = frame.half[k] + PROJECT_PIECE_ARROW_GAP_M;
      spec.push({
        axis: 'piece-' + k + (sg > 0 ? '+' : '-'),
        dir: { x: a.x * sg, y: a.y * sg, z: a.z * sg },
        position: { x: frame.center.x + a.x * sg * off, y: frame.center.y + a.y * sg * off, z: frame.center.z + a.z * sg * off }
      });
    });
  });
  ViewerProjectEdit.setResizeArrows(spec, projectIsTouchDevice());
  positionProjectPieceToolbar(frame);
  // medida no rodapé acompanha o esticar
  if (typeof refreshProject3DStatusBar === 'function') refreshProject3DStatusBar();
  return true;
}

// Eixo da ESPESSURA da peça (o menor lado) — a espessura é do material
// (chapa 18/19.5mm, vidro 4mm), não se estica. Só vale pra peça fina de
// verdade (menor lado < 60mm); bloco/eletro (sem lado fino) estica nos 3.
function projectPieceThicknessAxis(frame) {
  if (!frame || !frame.half) return null;
  const k = ['x', 'y', 'z'].reduce((m, e) => (frame.half[e] < frame.half[m] ? e : m), 'x');
  return frame.half[k] * 2 < 0.06 ? k : null;
}

// MEDIDA DA PEÇA NO PAINEL DA DIREITA (14/12, Matt: "quando dou 2 cliques em
// uma porta ou frente quero que apareça o tamanho dela lá na direita pra eu
// poder mudar o tamanho pelas propriedades e não só pelas setas"). Mesmos
// eixos das setas da peça (largura X, altura Y, profundidade Z do módulo; o
// eixo da espessura da chapa não aparece, igual às setas). Digitar = arrastar
// a seta do lado "+": a largura cresce pra direita (esquerda parada) e a
// altura pra cima (base parada). Grava no mesmo slot.pieceAdjustments.
function projectSelectedPieceDimsBlock(slot, unit) {
  if (!projectSelectedPiece || !slot || projectSelectedPiece.slotId !== slot.id) return '';
  const frame = (ViewerProjectEdit && ViewerProjectEdit.getPieceFrame) ? ViewerProjectEdit.getPieceFrame(slot.id, projectSelectedPiece.pieceId) : null;
  if (!frame || !frame.half) return '';
  const esp = projectPieceThicknessAxis(frame);
  const rot = { x: I18n.t('step1.filter_width'), y: I18n.t('step1.filter_height'), z: I18n.t('step1.filter_depth') };
  const linhas = ['x', 'y', 'z'].filter((k) => k !== esp).map((k) => {
    const mm = Math.round(frame.half[k] * 2000 * 10) / 10;
    return `<div class="po-proj-config-dim-row">
        <label>${rot[k]}</label>
        <span class="po-proj-dim-value-wrap">
          <input type="text" inputmode="decimal" class="po-proj-dim-input-peca po-proj-selpiece-input" data-eixo="${k}" value="${formatDimensionNumber(mm, unit)}" />
          <span class="po-proj-dim-unit">${unitAbbrev(unit)}</span>
        </span>
      </div>`;
  }).join('');
  if (!linhas) return '';
  const nome = escapeHtmlCutlist(projectSelectedPiece.reference || I18n.t('project.piece_label'));
  return `<div class="po-proj-config-medidas po-proj-config-selpiece">
      <span class="po-proj-config-section-label">${I18n.t('project.selpiece_label')}: ${nome}</span>
      <div class="po-proj-config-dims">${linhas}</div>
      <p class="hint" style="margin:0">${I18n.t('project.selpiece_hint')}</p>
    </div>`;
}

function setSelectedProjectPieceSize(eixo, novoMm) {
  if (!projectSelectedPiece || ['x', 'y', 'z'].indexOf(eixo) < 0) return;
  const slot = projectSlots.find((s) => s.id === projectSelectedPiece.slotId);
  const frame = slot ? ViewerProjectEdit.getPieceFrame(slot.id, projectSelectedPiece.pieceId) : null;
  if (!frame) return;
  if (eixo === projectPieceThicknessAxis(frame)) return;   // espessura do material não muda
  const atualMm = frame.half[eixo] * 2000;
  const alvo = Math.max(Number(novoMm) || 0, PROJECT_PIECE_MIN_MM);
  const delta = Math.round(alvo - atualMm);
  if (!delta) { renderProjectConfigPanel(); return; }
  pushProjectUndoState();
  const DIM = { x: 'dw', y: 'dh', z: 'dd' };
  const pid = projectSelectedPiece.pieceId;
  const todos = Object.assign({}, slot.pieceAdjustments || {});
  const adj = Object.assign({}, todos[pid] || {});
  adj[DIM[eixo]] = (Number(adj[DIM[eixo]]) || 0) + delta;
  if (Object.keys(adj).every((k) => !adj[k])) delete todos[pid];
  else todos[pid] = adj;
  slot.pieceAdjustments = todos;
  try { recomputeProjectSlotPricing(slot); } catch (e) { /* preço antigo continua */ }
  renderProjectCanvas();
  refreshProject3DResizeArrows();
  renderProjectConfigPanel();
  renderProjectPieceToolbar();
  markProjectDirty();
}

// Barrinha flutuante da peça: nome + Remover + Desfazer ajuste + Concluir.
function renderProjectPieceToolbar() {
  let bar = document.getElementById('po-proj-piece-toolbar');
  if (!projectSelectedPiece) { if (bar) bar.style.display = 'none'; return; }
  const wrap = document.querySelector('#po-tab-projects .po-proj-canvas-wrap');
  if (!wrap) return;
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'po-proj-piece-toolbar';
    bar.className = 'po-proj-piece-toolbar';
    // por cima do canvas: o toque no botão não pode virar seleção lá embaixo
    bar.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    wrap.appendChild(bar);
  }
  const slot = projectSlots.find((s) => s.id === projectSelectedPiece.slotId);
  const temAjuste = !!(slot && slot.pieceAdjustments && slot.pieceAdjustments[projectSelectedPiece.pieceId]);
  // PUXADOR SÓ DESTA PORTA/FRENTE (2026-11-15) — ver toggleProjectPieceHandleMenu
  let levaPuxador = false;
  try {
    levaPuxador = !!(slot && typeof handleFrontKindById === 'function' && typeof projectHandleModels === 'function' && projectHandleModels().length
      && handleFrontKindById(projectSlotAllPiecesBeforeRemoval(slot), projectSelectedPiece.pieceId));
  } catch (e) { levaPuxador = false; }
  // MODELO SÓ DESTA PORTA/FRENTE (2026-12-03) — ver toggleProjectPieceModelMenu
  let frenteModelo = null;
  try {
    frenteModelo = (slot && typeof projectFrenteDaPeca === 'function' && (projectDoorModelsCache || []).length > 1)
      ? projectFrenteDaPeca(slot, projectSelectedPiece.pieceId) : null;
  } catch (e) { frenteModelo = null; }
  bar.innerHTML = `
    <span class="po-proj-piece-toolbar-name">${projectSelectedPiece.reference || I18n.t('project.piece_label')}</span>
    <button type="button" class="secondary" data-acao="remover" title="${I18n.t('project.piece_remove')}">🗑</button>
    <button type="button" class="secondary" data-acao="desfazer" title="${I18n.t('project.piece_reset')}"${temAjuste ? '' : ' disabled'}>↺</button>
    <button type="button" class="secondary" data-acao="dinheiro" title="${I18n.t('project.piece_money_title')}">$</button>
    ${frenteModelo ? `<button type="button" class="secondary" data-acao="modelo" title="${I18n.t('project.piece_model_title')}">${I18n.t('project.piece_model_btn')} ▾</button>` : ''}
    ${levaPuxador ? `<button type="button" class="secondary" data-acao="puxador" title="${I18n.t('project.piece_handle_title')}">${I18n.t('project.handle_label')} ▾</button>` : ''}
    <button type="button" class="secondary" data-acao="ok" title="${I18n.t('project.piece_done')}">✓</button>
    <div class="po-proj-piece-handle-menu" style="display:none"></div>
    <div class="po-proj-piece-handle-menu po-proj-piece-model-menu" style="display:none"></div>`;
  bar.style.display = 'flex';
  const btnPux = bar.querySelector('[data-acao="puxador"]');
  if (btnPux) btnPux.addEventListener('click', () => toggleProjectPieceHandleMenu(bar, slot));
  const btnMod = bar.querySelector('[data-acao="modelo"]');
  if (btnMod) btnMod.addEventListener('click', () => toggleProjectPieceModelMenu(bar, slot, frenteModelo));
  bar.querySelector('[data-acao="remover"]').addEventListener('click', () => removeSelectedProjectPiece());
  bar.querySelector('[data-acao="desfazer"]').addEventListener('click', () => resetSelectedProjectPieceAdjustment());
  // orçamento só desta peça (2026-10-12) — ver openMoneyModalForPiece (portal-06b)
  bar.querySelector('[data-acao="dinheiro"]').addEventListener('click', () => {
    if (!projectSelectedPiece || typeof openMoneyModalForPiece !== 'function') return;
    openMoneyModalForPiece(projectSelectedPiece.slotId, projectSelectedPiece.pieceId, projectSelectedPiece.reference);
  });
  bar.querySelector('[data-acao="ok"]').addEventListener('click', () => clearProjectPieceSelection());
}

function positionProjectPieceToolbar(frame) {
  const bar = document.getElementById('po-proj-piece-toolbar');
  const wrap = document.querySelector('#po-tab-projects .po-proj-canvas-wrap');
  if (!bar || !wrap || !frame || !ViewerProjectEdit.worldToClient) return;
  const a = frame.axes.y;
  const topo = { x: frame.center.x - a.x * frame.half.y, y: frame.center.y - a.y * frame.half.y - 0.12, z: frame.center.z - a.z * frame.half.y };
  const p = ViewerProjectEdit.worldToClient(topo) || ViewerProjectEdit.worldToClient(frame.center);
  if (!p) return;
  const r = wrap.getBoundingClientRect();
  bar.style.left = Math.round(Math.min(Math.max(p.x - r.left, 70), r.width - 70)) + 'px';
  bar.style.top = Math.round(Math.min(Math.max(p.y - r.top, 10), r.height - 40)) + 'px';
}

function removeSelectedProjectPiece() {
  if (!projectSelectedPiece) return;
  const slot = projectSlots.find((s) => s.id === projectSelectedPiece.slotId);
  const pieceId = projectSelectedPiece.pieceId;
  if (!slot) return;
  pushProjectUndoState();
  projectSelectedPiece = null;
  if (ViewerProjectEdit.setPieceOutline) ViewerProjectEdit.setPieceOutline(null);
  renderProjectPieceToolbar();
  removeProjectSlotPiece(slot, pieceId);   // mesmo caminho do modal "Peças do móvel"
  renderProjectConfigPanel();
}

function resetSelectedProjectPieceAdjustment() {
  if (!projectSelectedPiece) return;
  const slot = projectSlots.find((s) => s.id === projectSelectedPiece.slotId);
  if (!slot || !slot.pieceAdjustments || !slot.pieceAdjustments[projectSelectedPiece.pieceId]) return;
  pushProjectUndoState();
  const copia = Object.assign({}, slot.pieceAdjustments);
  const ladoPorta = copia[projectSelectedPiece.pieceId] && copia[projectSelectedPiece.pieceId].hinge;
  delete copia[projectSelectedPiece.pieceId];
  if (ladoPorta) copia[projectSelectedPiece.pieceId] = { hinge: ladoPorta };   // lado da porta não é "ajuste de medida"
  slot.pieceAdjustments = copia;
  recomputeProjectSlotPricing(slot);
  renderProjectCanvas();
  renderProjectConfigPanel();
  renderProjectPieceToolbar();
  markProjectDirty();
}

// Pixels de tela por METRO ao longo de um eixo do mundo, a partir de um ponto.
function projectScreenVecPerMeter(origem, eixo) {
  const p0 = ViewerProjectEdit.worldToClient(origem);
  const p1 = ViewerProjectEdit.worldToClient({ x: origem.x + eixo.x * 0.1, y: origem.y + eixo.y * 0.1, z: origem.z + eixo.z * 0.1 });
  if (!p0 || !p1) return null;
  return { x: (p1.x - p0.x) / 0.1, y: (p1.y - p0.y) / 0.1 };
}

// mode 'resize' (axis = 'piece-x+' etc.) ou 'move' (plano X/Y do módulo).
function startProjectPieceDrag(ev, domEl, mode, axis) {
  if (!projectSelectedPiece) return false;
  const slot = projectSlots.find((s) => s.id === projectSelectedPiece.slotId);
  const frame = slot ? ViewerProjectEdit.getPieceFrame(slot.id, projectSelectedPiece.pieceId) : null;
  if (!frame) return false;
  const atual = (slot.pieceAdjustments && slot.pieceAdjustments[projectSelectedPiece.pieceId]) || {};
  projectPieceDragState = {
    pointerId: ev.pointerId, slotId: slot.id, pieceId: projectSelectedPiece.pieceId,
    mode, axis, startX: ev.clientX, startY: ev.clientY, frame,
    startAdj: Object.assign({ dx: atual.dx || 0, dy: atual.dy || 0, dz: atual.dz || 0, dw: atual.dw || 0, dh: atual.dh || 0, dd: atual.dd || 0 },
      atual.hinge ? { hinge: atual.hinge } : {}),
    undoFeito: false, raf: null, moved: false
  };
  try { domEl.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
  if (ViewerProjectEdit.highlightResizeArrow) ViewerProjectEdit.highlightResizeArrow(mode === 'resize' ? axis : null);
  return true;
}

// Metros andados no eixo k (do módulo) pro movimento de tela (dx, dy). Eixo
// apontando pra câmera (Z na vista de frente, Y na vista de cima) quase não tem
// tamanho na tela: aí vale o mouse pra cima/baixo (baixo = frente / desce).
function projectPieceMoveNoEixo(f, k, dx, dy) {
  const sv = {};
  let maior = 0;
  ['x', 'y', 'z'].forEach((e) => {
    sv[e] = projectScreenVecPerMeter(f.center, f.axes[e]);
    if (sv[e]) maior = Math.max(maior, Math.hypot(sv[e].x, sv[e].y));
  });
  if (maior < 1) return null;
  const s = sv[k];
  const n = s ? Math.hypot(s.x, s.y) : 0;
  if (n < maior * 0.15) return (k === 'y' ? -dy : dy) / maior;
  return (dx * s.x + dy * s.y) / (n * n);
}

function updateProjectPieceDrag(ev) {
  const st = projectPieceDragState;
  if (!st || ev.pointerId !== st.pointerId) return;
  const slot = projectSlots.find((s) => s.id === st.slotId);
  if (!slot) return;
  const mx = ev.clientX - st.startX, my = ev.clientY - st.startY;
  if (!st.moved && Math.hypot(mx, my) < 3) return;
  if (!st.undoFeito) { pushProjectUndoState(); st.undoFeito = true; }
  st.moved = true;
  const f = st.frame;
  // TRAVA DE EIXO X / Y / Z na PEÇA (23/12, Matt: "dou 2 cliques em qualquer
  // componente e quero mover só com x, y ou z, ele não respeita essas linhas").
  // Com Shift junto anda devagar (projectPonteiroPreciso, portal-57). Trocou
  // de eixo ou de modo no meio do arraste: recomeça de onde a peça está.
  let dx = mx, dy = my;
  const eixo = st.mode === 'move' ? (window.projectEixoTravado || null) : null;
  if (st.mode === 'move') {
    const pv = (typeof projectPonteiroPreciso === 'function') ? projectPonteiroPreciso(st, ev, st.startX, st.startY) : ev;
    if (eixo !== (st.eixo || null) || st.reancora) {
      st.eixo = eixo; st.reancora = false;
      if (st.ultAdj) { st.startAdj = Object.assign({}, st.ultAdj); st.baseX = st.ultX; st.baseY = st.ultY; }
    }
    dx = pv.clientX - (st.baseX != null ? st.baseX : st.startX);
    dy = pv.clientY - (st.baseY != null ? st.baseY : st.startY);
    st.ultX = pv.clientX; st.ultY = pv.clientY;
  }
  const adj = Object.assign({}, st.startAdj);
  const DIM = { x: 'dw', y: 'dh', z: 'dd' }, OFF = { x: 'dx', y: 'dy', z: 'dz' };
  if (st.mode === 'resize') {
    const k = st.axis.charAt(6), sg = st.axis.charAt(7) === '+' ? 1 : -1;
    if (k === projectPieceThicknessAxis(f)) return;   // espessura do material não estica
    const a = f.axes[k];
    const dir = { x: a.x * sg, y: a.y * sg, z: a.z * sg };
    const sv = projectScreenVecPerMeter(f.center, dir);
    if (!sv) return;
    const n2 = sv.x * sv.x + sv.y * sv.y;
    if (n2 < 1) return;
    let dMm = Math.round(((mx * sv.x + my * sv.y) / n2) * 1000);
    const medidaMm = f.half[k] * 2000;
    dMm = Math.max(dMm, -(medidaMm - PROJECT_PIECE_MIN_MM));
    adj[DIM[k]] = st.startAdj[DIM[k]] + dMm;
    if (sg < 0) adj[OFF[k]] = st.startAdj[OFF[k]] - dMm;
  } else if (eixo) {
    const dM = projectPieceMoveNoEixo(f, eixo, dx, dy);
    if (dM == null) return;
    adj[OFF[eixo]] = st.startAdj[OFF[eixo]] + Math.round(dM * 1000);
  } else {
    const sx = projectScreenVecPerMeter(f.center, f.axes.x);
    const sy = projectScreenVecPerMeter(f.center, f.axes.y);
    if (!sx || !sy) return;
    const det = sx.x * sy.y - sy.x * sx.y;
    if (Math.abs(det) < 1) return;
    const u = (dx * sy.y - sy.x * dy) / det;   // metros em X
    const v = (sx.x * dy - dx * sx.y) / det;   // metros em Y
    adj.dx = st.startAdj.dx + Math.round(u * 1000);
    adj.dy = st.startAdj.dy + Math.round(v * 1000);
  }
  st.ultAdj = adj;
  const todos = Object.assign({}, slot.pieceAdjustments || {});
  if (Object.keys(adj).every((k) => !adj[k])) delete todos[st.pieceId];
  else todos[st.pieceId] = adj;
  slot.pieceAdjustments = todos;
  if (st.raf) return;
  st.raf = requestAnimationFrame(() => {
    st.raf = null;
    try { recomputeProjectSlotPricing(slot); } catch (e) { /* preço antigo continua */ }
    renderProjectCanvas();
    refreshProject3DResizeArrows();
  });
}

function endProjectPieceDrag(ev) {
  const st = projectPieceDragState;
  if (!st || ev.pointerId !== st.pointerId) return;
  projectPieceDragState = null;
  if (st.raf) { cancelAnimationFrame(st.raf); st.raf = null; }
  if (!st.moved) return;
  const slot = projectSlots.find((s) => s.id === st.slotId);
  if (!slot) return;
  try { recomputeProjectSlotPricing(slot); } catch (e) { /* ok */ }
  renderProjectCanvas();
  renderProjectConfigPanel();
  renderProjectPieceToolbar();
  refreshProject3DResizeArrows();
  markProjectDirty();
}

document.addEventListener('pointermove', (ev) => { if (projectPieceDragState) updateProjectPieceDrag(ev); });
document.addEventListener('pointerup', (ev) => { if (projectPieceDragState) endProjectPieceDrag(ev); });
document.addEventListener('pointercancel', (ev) => { if (projectPieceDragState) endProjectPieceDrag(ev); });
// Delete/Backspace com peça selecionada remove a PEÇA (nunca o módulo);
// Esc sai do modo peça. Nunca rouba tecla de quem está digitando.
document.addEventListener('keydown', (ev) => {
  if (!projectSelectedPiece) return;
  const el = document.activeElement;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
  if (ev.key === 'Delete' || ev.key === 'Backspace') {
    ev.preventDefault();
    ev.stopImmediatePropagation();
    removeSelectedProjectPiece();
  } else if (ev.key === 'Escape') {
    ev.stopImmediatePropagation();
    clearProjectPieceSelection();
  }
}, true);


/* TROCA RÁPIDA DE MODELO — painel sem módulo selecionado (2026-10-15).
   Mesmos cartões do painel do módulo (modelo de porta / de gaveta), mas o
   clique vale pra TODOS os módulos do ambiente que têm porta de giro /
   gaveta trocável (setAllProjectDoorModels / setAllProjectDrawerModels,
   portal-07). Cartão marcado só quando todos os módulos estão naquele
   modelo; misturado = nenhum marcado. */
async function renderProjectSideModelPanel() {
  const box = document.getElementById('po-proj-side-model-panel');
  if (!box || typeof ensureProjectDoorModels !== 'function') return;
  const comPorta = (projectSlots || []).filter((s) => (typeof projectSlotHasFrenteTrocavel === 'function' ? projectSlotHasFrenteTrocavel(s) : projectSlotHasPortaGiro(s)));
  const comGaveta = (projectSlots || []).filter((s) => typeof projectSlotHasDrawerBody === 'function' && projectSlotHasDrawerBody(s));
  // PUXADOR EM TODOS (2026-11-15, Matt: "quando não seleciono nada quero poder
  // decidir os puxadores pra habilitarem em todos os módulos").
  const modelosPux = (typeof projectHandleModels === 'function') ? projectHandleModels() : [];
  const comPux = modelosPux.length ? (projectSlots || []).filter((s) => typeof projectSlotHasHandleFront === 'function' && projectSlotHasHandleFront(s)) : [];
  const comCabide = (typeof projectSlotTemCabide === 'function') ? (projectSlots || []).filter(projectSlotTemCabide) : [];
  if (!comPorta.length && !comGaveta.length && !comPux.length && !comCabide.length) { box.innerHTML = ''; return; }
  try { await Promise.all([ensureProjectDoorModels(), ensureProjectDrawerModels()]); } catch (e) { /* sem modelos */ }
  if (!document.body.contains(box)) return;
  const todosNo = (lista, idDe, id) => lista.length && lista.every((s) => (idDe(s) || null) === (id || null));
  let html = '';
  if (comPorta.length && (projectDoorModelsCache || []).length > 1) {
    const cards = projectDoorModelsCache.map((dm) => {
      const ehFlat = !dm.child_module_id || dm.slug === 'flat';
      const id = ehFlat ? null : dm.id;
      const sel = todosNo(comPorta, (s) => { const e = projectSlotDoorModel(s); return e ? e.id : null; }, id);
      if (ehFlat) {
        return ['vertical', 'horizontal'].map((dir) => {
          const rot = I18n.t('project.door_flat_' + dir);
          const selG = sel && comPorta.every((x) => projectSlotFrontGrain(x) === dir);
          return `<button type="button" class="po-proj-door-model-card po-proj-all-door-model${selG ? ' selected' : ''}" data-id="" data-grain="${dir}" title="${rot}">
        ${frontGrainSvg(dir === 'horizontal')}<span>${rot}</span></button>`;
        }).join('');
      }
      return `<button type="button" class="po-proj-door-model-card po-proj-all-door-model${sel ? ' selected' : ''}" data-id="${id || ''}" title="${dm.name}">
        ${projectDoorModelPreviewSvg(dm.preview || (ehFlat ? 'flat' : 'shaker'))}<span>${dm.name}</span></button>`;
    }).join('');
    html += `<div class="po-proj-config-door-models"><span class="po-proj-config-section-label">${I18n.t('project.door_model_label')} · ${comPorta.length}</span><div class="po-proj-door-model-cards">${cards}</div></div>`;
  }
  if (comGaveta.length && (projectDrawerModelsCache || []).length > 1) {
    const cardsG = projectDrawerModelsCache.map((gm) => {
      const ehPadrao = !gm.child_module_id;
      const id = ehPadrao ? null : gm.id;
      const sel = todosNo(comGaveta, (s) => { const e = projectSlotDrawerModel(s); return e ? e.id : null; }, id);
      return `<button type="button" class="po-proj-door-model-card po-proj-drawer-model-card po-proj-all-drawer-model${sel ? ' selected' : ''}" data-id="${id || ''}" title="${gm.name}">
        ${projectDrawerModelPreviewSvg(gm.preview || (ehPadrao ? 'standard' : 'dovetail'))}<span>${gm.name}</span></button>`;
    }).join('');
    html += `<div class="po-proj-config-door-models po-proj-config-drawer-models"><span class="po-proj-config-section-label">${I18n.t('project.drawer_model_label')} · ${comGaveta.length}</span><div class="po-proj-door-model-cards">${cardsG}</div></div>`;
  }
  if (comPux.length) {
    const idDe = (sl) => (sl.handle && sl.handle.itemId) || null;
    const cardP = (m) => {
      const id = m ? m.item_id : null;
      const sel = todosNo(comPux, idDe, id);
      return `<button type="button" class="po-proj-door-model-card po-proj-handle-card po-proj-all-handle${sel ? ' selected' : ''}" data-id="${id || ''}" title="${m ? escapeHtmlCutlist(m.name) : I18n.t('project.handle_none')}" style="width:88px;background:#fff;color:#222;">
        ${projectHandleCardVisual(m, 72)}<span>${m ? escapeHtmlCutlist(m.name) : I18n.t('project.handle_none')}</span></button>`;
    };
    html += `<div class="po-proj-config-door-models po-proj-config-handles"><span class="po-proj-config-section-label">${I18n.t('project.handle_label')} · ${comPux.length}</span><div class="po-proj-handle-grupos">${projectHandleGroupsHtml(cardP, cardP(null))}</div></div>`;
  }
  // CABIDE em todos (12/12, portal-78): preto / cromado / dourado
  if (comCabide.length && typeof projectRodAllBlock === 'function') html += projectRodAllBlock();
  // ABERTURA POR TOQUE em todos (02/01/2027, portal-89)
  if (typeof projectPushAllBlock === 'function') html += projectPushAllBlock();
  if (!html) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="po-proj-side-model"><label>${I18n.t('project.side_model_label')}</label>
    <p class="hint">${I18n.t('project.side_model_hint')}</p>${html}<p class="hint po-proj-side-model-aviso" style="display:none;"></p></div>`;
  const aviso = box.querySelector('.po-proj-side-model-aviso');
  box.querySelectorAll('.po-proj-all-door-model:not(.po-proj-handle-card)').forEach((el) => el.addEventListener('click', async () => {
    if (el.classList.contains('selected')) return;
    el.disabled = true;
    if (el.dataset.grain) {
      // Flat vertical / horizontal em TODOS: veio em todo módulo com frente
      pushProjectUndoState();
      projectSlots.forEach((x) => { if (projectSlotHasFronts(x)) setProjectSlotFrontGrain(x, el.dataset.grain, true); });
      markProjectDirty();
    }
    const bloq = await setAllProjectDoorModels(el.dataset.id || null);
    if (el.dataset.grain) { renderProjectCanvas(); renderProjectSideModelPanel(); }
    if (bloq) {
      // o painel foi redesenhado — mostra o aviso no novo
      const a = document.querySelector('#po-proj-side-model-panel .po-proj-side-model-aviso');
      if (a) { a.textContent = I18n.t('project.side_model_blocked', { n: bloq }); a.style.display = 'block'; }
    }
  }));
  box.querySelectorAll('.po-proj-all-handle').forEach((el) => el.addEventListener('click', () => {
    if (el.classList.contains('selected')) return;
    setAllProjectHandles(el.dataset.id || null);
    renderProjectSideModelPanel();
  }));
  box.querySelectorAll('.po-proj-all-drawer-model').forEach((el) => el.addEventListener('click', async () => {
    if (el.classList.contains('selected')) return;
    el.disabled = true;
    await setAllProjectDrawerModels(el.dataset.id || null);
  }));
  void aviso;
}


/* LADO DA PORTA (2026-10-15) — portas de giro do módulo (já com modelo de
   porta / Construtor / ajuste aplicados) e o lado efetivo de cada uma.
   Peça-módulo de porta (modelo) conta como UMA porta (não desce nos filhos). */
function projectSlotHingedDoors(slot) {
  let pecas = [];
  try { pecas = projectSlotEffectivePieces(slot) || []; } catch (e) { pecas = []; }
  // Só as portas que EXISTEM nesta medida (v2, 15/10 — Matt: "um módulo deu
  // 3 opções, ficou confuso"): "Porta (1 folha)" até 600 e "Porta esq./dir.
  // (2 folhas)" acima de 600 são linhas alternativas pela visibilidade
  // condicional (Pricing.isPieceVisible) — antes as três apareciam.
  const dims = { W: Number(slot.width_mm) || 0, H: Number(slot.height_mm) || 0, D: Number(slot.depth_mm) || 0 };
  const visivel = (p, nivel0) => !nivel0 || typeof Pricing === 'undefined' || !Pricing.isPieceVisible || Pricing.isPieceVisible(p, dims);
  const escolhidos = slot.selectedOptionalIds || [];
  const out = [];
  (function anda(lista, nivel0) {
    (lista || []).forEach((p) => {
      if (!p || !visivel(p, nivel0)) return;
      if (p.client_optional && !escolhidos.includes(p.id)) return;
      const ot = String(p.opening_type || '');
      if (p.is_module && /^hinge_(left|right)$/.test(ot)) { out.push({ id: p.id, nome: p.reference || p.module_name || '', lado: ot.slice(6) }); return; }
      if (p.is_module) { anda(p.child_pieces, false); return; }
      const hs = (p.hinge_side === 'left' || p.hinge_side === 'right') ? p.hinge_side
        : (/^hinge_(left|right)$/.test(ot) ? ot.slice(6) : null);
      // Caixa da porta quando a medida é número puro (porta do Construtor /
      // árvore de fábrica: x/y/w/h literais em mm) — usada pra achar o PAR
      // lado a lado (ver projectDoorSideBlock). Porta do cadastro (fórmula)
      // fica sem caixa.
      const num = (f) => { const n = Number(f); return (f != null && String(f).trim() !== '' && isFinite(n)) ? n : null; };
      const cx = num(p.offset_x_formula), cy = num(p.offset_y_formula), cw = num(p.width_formula), ch = num(p.height_formula);
      const caixa = (cx != null && cy != null && cw != null && ch != null) ? { x: cx, y: cy, w: cw, h: ch } : null;
      if (hs) out.push({ id: p.id, nome: p.reference_override || p.reference || '', lado: hs, caixa });
    });
  })(pecas, true);
  return out.filter((d) => d.id != null);
}
// Ícone: porta vista de frente, dobradiças (2 pontos) do lado escolhido e o
// arco de abertura saindo do lado oposto.
function projectDoorSideIcon(lado) {
  const esq = lado === 'left';
  const xh = esq ? 7 : 25;               // lado da dobradiça
  const xa = esq ? 25 : 7;               // lado que abre
  return `<svg viewBox="0 0 32 40" width="26" height="32" aria-hidden="true">
    <rect x="7" y="4" width="18" height="32" rx="1.5" fill="#f4efe7" stroke="#5b4a3a" stroke-width="1.6"/>
    <circle cx="${xh}" cy="10" r="1.9" fill="#5b4a3a"/><circle cx="${xh}" cy="30" r="1.9" fill="#5b4a3a"/>
    <line x1="${esq ? 21 : 11}" y1="18" x2="${esq ? 21 : 11}" y2="23" stroke="#5b4a3a" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M ${xa} 36 Q ${esq ? 31 : 1} 22 ${xa} 4" fill="none" stroke="#c0843f" stroke-width="1.4" stroke-dasharray="2.5 2"/>
  </svg>`;
}
function projectDoorSideBlock(slot) {
  const todas = projectSlotHingedDoors(slot);
  // Só porta SOZINHA (17/10 — Matt): com 2 folhas o par já abre uma pra
  // cada lado, trocar não faz sentido (mesma regra do Construtor, portal-07).
  // 24/10 (Matt: "porta única feita no construtor não mostra opção de troca"
  // — torre com porta embaixo e porta em cima): a regra era "o módulo tem 1
  // porta só". Agora é por porta: some só a que tem uma VIZINHA na mesma
  // faixa de altura (o par lado a lado). Portas empilhadas, cada uma
  // sozinha no seu vão, ganham a troca cada uma. Sem caixa (porta do
  // cadastro, medida por fórmula) fica a regra antiga.
  let portas;
  if (todas.length === 1) portas = todas;
  else if (todas.length > 1 && todas.every((d) => d.caixa)) {
    const temPar = (d) => todas.some((o) => {
      if (o === d) return false;
      const sob = Math.min(d.caixa.y + d.caixa.h, o.caixa.y + o.caixa.h) - Math.max(d.caixa.y, o.caixa.y);
      return sob > 0.5 * Math.min(d.caixa.h, o.caixa.h);
    });
    portas = todas.filter((d) => !temPar(d));
    // de cima pra baixo, que é como o cliente lê a torre
    portas.sort((a, b) => b.caixa.y - a.caixa.y);
  } else portas = [];
  const folhas = projectStretcherBlock(slot) + projectDoorLeavesBlock(slot);
  if (!portas.length) return folhas;
  const linhas = portas.map((d, i) => {
    const outro = d.lado === 'left' ? 'right' : 'left';
    const rotulo = I18n.t(d.lado === 'left' ? 'project.door_side_is_left' : 'project.door_side_is_right');
    const nome = portas.length > 1 ? `<span class="po-proj-door-side-nome">${(portas.every((x) => x.caixa) || !d.nome) ? (I18n.t('project.door_side_door') + ' ' + (i + 1)) : d.nome}</span>` : '';
    return `<button type="button" class="po-proj-door-side-toggle" data-piece-id="${String(d.id).replace(/"/g, '&quot;')}" data-side="${outro}" title="${I18n.t('project.door_side_flip')}">
      ${projectDoorSideIcon(d.lado)}<span class="po-proj-door-side-txt">${nome}<b>${rotulo}</b></span><span class="po-proj-door-side-swap">⇄</span></button>`;
  }).join('');
  return folhas + `<div class="po-proj-config-door-side"><span class="po-proj-config-section-label">${I18n.t('project.door_side_label')}</span>${linhas}</div>`;
}

/* 1 OU 2 PORTAS (2026-10-25, Matt: "quero uma opção de 2 portas na largura
   de 24 polegadas até 21... pode deixar como padrão 1 porta, porém se
   quiser 2 portas uma opção nas propriedades da direita, como tem porta
   esquerda ou direita... vale pra todo configurador"). Só porta de giro da
   árvore (interior de fábrica / Construtor) cujo vão está na faixa de
   escolha do motor (LayoutEngine: 480 < vão <= 600) — o motor marca essas
   frentes com folhas_opcao. A escolha fica no próprio vão da árvore
   (fronts[i].params.folhas_escolha), igual o botão 1/2 do Construtor. */
function projectDoorLeavesOptions(slot) {
  const geo = (slot && slot._layoutGeometry) || [];
  const vistos = {};
  const out = [];
  geo.forEach((p) => {
    if (!p || p.kind !== 'front' || !p.folhas_opcao) return;
    const k = p.nodeId + '|' + (p.frontIndex || 0);
    if (vistos[k]) return;
    vistos[k] = true;
    out.push({ nodeId: p.nodeId, frontIndex: p.frontIndex || 0, folhas: p.folhas === 2 ? 2 : 1, y: Number(p.y) || 0 });
  });
  return out.sort((a, b) => b.y - a.y);
}
function projectDoorLeavesIcon(n) {
  const porta = (x, w) => `<rect x="${x}" y="4" width="${w}" height="32" rx="1.5" fill="#f4efe7" stroke="#5b4a3a" stroke-width="1.6"/>`;
  return `<svg viewBox="0 0 32 40" width="26" height="32" aria-hidden="true">${n === 2 ? porta(4, 11.5) + porta(16.5, 11.5) : porta(7, 18)}</svg>`;
}
function projectDoorLeavesBlock(slot) {
  const ops = projectDoorLeavesOptions(slot);
  if (!ops.length) return '';
  const linhas = ops.map((o, i) => {
    const nome = ops.length > 1 ? `<span class="po-proj-door-side-nome">${I18n.t('project.door_side_door')} ${i + 1}</span>` : '';
    const btn = (n) => `<button type="button" class="po-proj-door-leaves-btn${o.folhas === n ? ' selected' : ''}" data-node="${String(o.nodeId).replace(/"/g, '&quot;')}" data-front="${o.frontIndex}" data-n="${n}" title="${I18n.t(n === 2 ? 'project.door_leaves_two' : 'project.door_leaves_one')}">${projectDoorLeavesIcon(n)}<span>${I18n.t(n === 2 ? 'project.door_leaves_two' : 'project.door_leaves_one')}</span></button>`;
    return `<div class="po-proj-door-leaves-row">${nome}${btn(1)}${btn(2)}</div>`;
  }).join('');
  return `<div class="po-proj-config-door-side po-proj-door-leaves"><span class="po-proj-config-section-label">${I18n.t('project.door_leaves_label')}</span>${linhas}</div>`;
}
/* TRAVESSA DA FRENTE DEITADA OU EM PÉ (2026-10-25, Matt: "toda sink o
   stretcher é deitado padrão... pras sinks ele deve ser vertical na frente.
   precisamos uma nova opção de inverter o stretcher em botão na direita
   (tipo opção de porta dir ou esq)" + "todo módulo base tem travessa, é a
   peça que fica na frente superior" + "sempre que for sink deve ser girada
   pra ficar com 76mm no frontal"). É a travessa de cima do CASCO (E x 76,
   no topo, na frente). A escolha vira piece_adjustments[id].em_pe — gira a
   peça em applyPieceAdjustmentsDeep (module-pieces.js), que o preço, o 3D,
   o pedido e o ERP já aplicam. Sinks nascem em pé (migration 237). */
function projectFrontStretcherPiece(slot) {
  // canto (90°/45°/lazy/blind) não tem essa opção (25/10, Matt: "módulo canto
  // não pode ter opção de trocar a travessa por vertical")
  if (/canto|corner|lazy/i.test(String((slot && slot.module && slot.module.name) || ''))) return null;
  const limpa = (f) => String(f == null ? '' : f).replace(/\s+/g, '');
  let achada = null;
  (function anda(lista) {
    (lista || []).forEach((p) => {
      if (achada || !p) return;
      if (p.is_module) { anda(p.child_pieces); return; }
      if (limpa(p.depth_formula) === '76' && limpa(p.height_formula) === 'E' && limpa(p.offset_y_formula) === 'H-E') achada = p;
    });
  })((slot && slot.pieces) || []);
  return achada;
}
function projectStretcherIcon(emPe) {
  return `<svg viewBox="0 0 32 40" width="26" height="32" aria-hidden="true">
    <rect x="4" y="4" width="24" height="32" rx="1.5" fill="none" stroke="#b9ad9c" stroke-width="1.4"/>
    ${emPe ? '<rect x="22" y="6" width="5" height="14" fill="#c0843f" stroke="#5b4a3a" stroke-width="1.2"/>'
           : '<rect x="12" y="6" width="15" height="5" fill="#c0843f" stroke="#5b4a3a" stroke-width="1.2"/>'}</svg>`;
}
// GAVETA EM CIMA ⇒ TRAVESSA NUNCA EM PÉ (01/11, Matt: "quando módulo tem
// gaveta em cima, não pode ter o stretcher vertical, porque senão vai colidir
// com a gaveta"). Olha a árvore do interior (slot.layout): o vão mais alto
// (último filho de cada divisão em Y, que cresce de baixo pra cima) com
// conteúdo do grupo Gavetas/Drawers, ou gaveta interna. Sem árvore = sem
// gaveta conhecida.
function projectSlotTopLeafIsDrawer(slot) {
  const lay = slot && slot.layout;
  if (!lay) return false;
  const cat = (typeof accessoryCatalogCache !== 'undefined' && accessoryCatalogCache) || {};
  const ehGaveta = (n) => {
    if (!n || !n.content || !n.content.acc) return false;
    const acc = cat[n.content.acc] || {};
    const p = n.content.params || {};
    return acc.group_name === 'Gavetas' || acc.group_name === 'Drawers'
      || p.gaveta_interna === 'sem_porta' || p.gaveta_interna === 'com_porta'
      || /gaveta|drawer/i.test(String(acc.slug || acc.name || ''));
  };
  // desce sempre pelo topo: em Y pega o último filho; em X olha todos os
  // filhos (qualquer coluna com gaveta no topo já colide com a travessa)
  const topo = (n) => {
    if (!n) return false;
    if (n.splitAxis && (n.children || []).length > 1) {
      if (n.splitAxis === 'y') return topo(n.children[n.children.length - 1]);
      return n.children.some(topo);
    }
    return ehGaveta(n);
  };
  return topo(lay);
}
// Garante a regra no slot (chamado depois de salvar o Construtor e de pendurar
// o interior de fábrica). Devolve true se precisou deitar a travessa.
function projectEnforceStretcherRule(slot) {
  if (!slot) return false;
  const p = projectFrontStretcherPiece(slot);
  if (!p) return false;
  const emPe = !!(((slot.pieceAdjustments || {})[p.id] || {}).em_pe);
  if (emPe && projectSlotTopLeafIsDrawer(slot)) { setSlotFrontStretcherEmPe(slot, false); return true; }
  return false;
}
function projectStretcherBlock(slot) {
  const p = projectFrontStretcherPiece(slot);
  if (!p) return '';
  const emPe = !!(((slot.pieceAdjustments || {})[p.id] || {}).em_pe);
  const gavetaEmCima = projectSlotTopLeafIsDrawer(slot);
  const btn = (v) => `<button type="button" class="po-proj-door-leaves-btn po-proj-stretcher-btn${emPe === v ? ' selected' : ''}" data-em-pe="${v ? '1' : '0'}"${v && gavetaEmCima ? ` disabled title="${I18n.t('project.stretcher_upright_blocked')}"` : ''}>${projectStretcherIcon(v)}<span>${I18n.t(v ? 'project.stretcher_upright' : 'project.stretcher_flat')}</span></button>`;
  return `<div class="po-proj-config-door-side po-proj-stretcher"><span class="po-proj-config-section-label">${I18n.t('project.stretcher_label')}</span><div class="po-proj-door-leaves-row">${btn(false)}${btn(true)}</div></div>`;
}
// Só grava no slot; quem chama recalcula e redesenha.
function setSlotFrontStretcherEmPe(slot, emPe) {
  const p = projectFrontStretcherPiece(slot);
  if (!slot || !p) return false;
  if (emPe && projectSlotTopLeafIsDrawer(slot)) return false;   // gaveta em cima: nunca em pé (01/11)
  const todos = Object.assign({}, slot.pieceAdjustments || {});
  const cur = Object.assign({}, todos[p.id] || {});
  if (emPe) cur.em_pe = true; else delete cur.em_pe;
  if (Object.keys(cur).length) todos[p.id] = cur; else delete todos[p.id];
  slot.pieceAdjustments = todos;
  return true;
}
function setProjectFrontStretcherEmPe(slot, emPe) {
  if (!slot) return;
  if (typeof pushProjectUndoState === 'function') pushProjectUndoState();
  if (!setSlotFrontStretcherEmPe(slot, emPe)) return;
  try { recomputeProjectSlotPricing(slot); } catch (e) { console.error('[travessa]', e); }
  renderProjectCanvas();
  renderProjectConfigPanel();
  markProjectDirty();
}

// Só grava a escolha na árvore do slot; quem chama recalcula e redesenha.
function setSlotDoorLeavesChoice(slot, nodeId, frontIndex, n) {
  if (!slot || !slot.layout) return false;
  const no = (function acha(x) {
    if (!x) return null;
    if (String(x.id) === String(nodeId)) return x;
    for (const c of (x.children || [])) { const r = acha(c); if (r) return r; }
    return null;
  })(slot.layout);
  if (!no || !Array.isArray(no.fronts) || !no.fronts[frontIndex]) return false;
  const fr = Object.assign({}, no.fronts[frontIndex]);
  fr.params = Object.assign({}, fr.params || {}, { folhas_escolha: n === 2 ? '2' : '1' });
  no.fronts = no.fronts.slice();
  no.fronts[frontIndex] = fr;
  return true;
}
function setProjectDoorLeaves(slot, nodeId, frontIndex, n) {
  if (!slot) return;
  if (typeof pushProjectUndoState === 'function') pushProjectUndoState();
  if (!setSlotDoorLeavesChoice(slot, nodeId, frontIndex, n)) return;
  try { recomputeProjectSlotPricing(slot); } catch (e) { console.error('[1 ou 2 portas]', e); }
  renderProjectCanvas();
  renderProjectConfigPanel();
  markProjectDirty();
}
function setProjectDoorSide(slot, pieceId, lado) {
  if (!slot || pieceId == null || (lado !== 'left' && lado !== 'right')) return;
  if (typeof pushProjectUndoState === 'function') pushProjectUndoState();
  const todos = Object.assign({}, slot.pieceAdjustments || {});
  todos[pieceId] = Object.assign({}, todos[pieceId] || {}, { hinge: lado });
  slot.pieceAdjustments = todos;
  try { recomputeProjectSlotPricing(slot); } catch (e) { console.error('[lado da porta]', e); }
  renderProjectCanvas();
  renderProjectConfigPanel();
  markProjectDirty();
}


// ============================================================================
// CANTO 45° — SETA DA PORTA + COTAS NO 3D (2026-11-15)
// ============================================================================
// Matt: "tem como colocar uma seta de puxar na porta, como se fosse empurrar
// a porta pra dentro, e ela vai aumentando ou diminuindo? ... as setas
// laterais mudariam o fundo e lateral, mas quando a porta entrar ou sair
// muda as laterais e não muda o fundo."
//
// A seta da porta mexe SÓ no corte do canto (slot.dimOverrides.__canto45.
// corte_mm, ver Pricing.applyCanto45Corte): empurrar pra dentro aumenta o
// corte — a porta cresce e as duas laterais encurtam; puxar pra fora faz o
// contrário. Largura/profundidade/altura do módulo e os fundos não mudam
// (isso é das setas de sempre). Porta entre 300 e 600 mm, lateral ≥ 150.
// Com o módulo selecionado aparecem também 3 etiquetas no 3D: a medida de
// cada lateral e da porta, na unidade escolhida.
let projectCanto45Marcas = null;   // { slotId, itens: [{ pieceId, texto }] } — etiquetas no 3D
let projectCanto45Drag = null;
let projectCanto45Raf = null;

// CANTO 90° — profundidade de cada asa (slot.dimOverrides.__canto90, ver
// Pricing.applyCanto90Asas). Asa A = lateral direita (corre na profundidade
// do módulo); asa B = lateral da frente (corre na largura).
function projectCanto90Info(slot) {
  if (!slot || !slot.module || typeof Pricing === 'undefined' || !Pricing.canto90TemAsas) return null;
  let pecas;
  try { pecas = projectSlotEffectivePieces(slot); if (!Pricing.canto90TemAsas(pecas)) return null; } catch (e) { return null; }
  // padrão da asa vem do próprio módulo (base 609, closet 533 — 16/11)
  const P0 = Pricing.canto90PadraoDe ? Pricing.canto90PadraoDe(pecas) : Pricing.CANTO90_ASA_PADRAO_MM;
  const semPorta = Pricing.canto90TemPorta ? !Pricing.canto90TemPorta(pecas) : false;
  // prateleiras editadas no editor do canto (portal-76): a altura do cabide sai de lá
  const c90 = (slot.dimOverrides && slot.dimOverrides.__canto90) || null;
  const temNiveis = !!(c90 && Array.isArray(c90.niveis));
  const temCabide = !temNiveis && (Pricing.canto90TemCabide ? Pricing.canto90TemCabide(pecas) : false);
  // closet de canto = tem as prateleiras do closet (com ou sem as portas opcionais, 14/12)
  const temPrateleiras = !!(Pricing.canto90TemNiveis && Pricing.canto90TemNiveis(pecas));
  const asas = Pricing.canto90AsasDe(slot.dimOverrides, P0);
  const espelhado = Pricing.canto90Espelhado ? Pricing.canto90Espelhado(pecas) : false;   // closet canto 90° · Right
  return { asaAMm: asas.a, asaBMm: asas.b, cabideMm: asas.cab, padraoMm: P0, semPorta, temCabide, espelhado,
    faixaA: Pricing.canto90FaixaAsa(Number(slot.depth_mm), { semPorta }), faixaB: Pricing.canto90FaixaAsa(Number(slot.width_mm), { semPorta }),
    faixaCab: temCabide && Pricing.canto90FaixaCabide ? Pricing.canto90FaixaCabide(Number(slot.height_mm)) : null,
    temPrateleiras, nPrateleiras: temNiveis ? c90.niveis.length : null,
    temAjuste: !!(c90 && (c90.asa_a_mm || c90.asa_b_mm || c90.cabide_mm)) };
}
// lado 'a' | 'b' | 'cab' (altura do cabide, closet); lado null = tudo volta
// pro padrão do módulo.
function setProjectSlotCanto90Asa(slot, lado, mm) {
  if (!slot) return;
  const novo = { ...(slot.dimOverrides || {}) };
  const info = projectCanto90Info(slot);
  if (!info || (lado !== 'a' && lado !== 'b' && lado !== 'cab')) {
    const nv = novo.__canto90 && Array.isArray(novo.__canto90.niveis) ? novo.__canto90.niveis : null;
    delete novo.__canto90;
    if (info && nv) novo.__canto90 = { niveis: nv };   // ↺ das asas não apaga as prateleiras
  }
  else {
    const cur = { a: info.asaAMm, b: info.asaBMm, cab: info.cabideMm };
    const faixa = lado === 'a' ? info.faixaA : lado === 'b' ? info.faixaB : info.faixaCab;
    if (faixa) cur[lado] = Math.round(Math.min(Math.max(Number(mm), faixa.min), faixa.max) * 10) / 10;
    const o = {};
    if (Math.abs(cur.a - info.padraoMm) >= 0.05 || Math.abs(cur.b - info.padraoMm) >= 0.05) { o.asa_a_mm = cur.a; o.asa_b_mm = cur.b; }
    if (info.temCabide && Math.abs(cur.cab - Pricing.CANTO90_CABIDE_PADRAO_MM) >= 0.05) o.cabide_mm = cur.cab;
    // prateleiras do closet (editor do canto, portal-76) continuam
    const antigo = (slot.dimOverrides || {}).__canto90;
    if (antigo && Array.isArray(antigo.niveis)) o.niveis = antigo.niveis;
    if (Object.keys(o).length) novo.__canto90 = o; else delete novo.__canto90;
  }
  slot.dimOverrides = novo;
  try { recomputeProjectSlotPricing(slot); } catch (e) { /* preço antigo continua */ }
  renderProjectCanvas();
  renderProjectConfigPanel();
  refreshProject3DResizeArrows();
  markProjectDirty();
}

function projectCanto45Info(slot) {
  if (!slot || !slot.module || typeof Pricing === 'undefined' || !Pricing.canto45TemChanfro) return null;
  let parts;
  try {
    const efetivas = projectSlotEffectivePieces(slot);
    if (!Pricing.canto45TemChanfro(efetivas)) return null;
    parts = resolvePiecesForViewer(efetivas, { W: Number(slot.width_mm), H: Number(slot.height_mm), D: Number(slot.depth_mm) },
      slot.colorsByRole || {}, slot.shelfQuantities || {}, slot.dimOverrides || {}, slot.pieceColorOverrides || {}) || [];
  } catch (e) { return null; }
  const latDir = parts.find((p) => p && !p.is_module && p.position_role === 'right');
  const latFre = parts.find((p) => p && !p.is_module && p.position_role === 'back' && Number(p.offset_z_mm) > 1);
  const porta = parts.find((p) => p && Number(p.rotation_y_deg) === 45);
  const base = parts.find((p) => p && (p.shape_type === 'chanfro45' || p.shape_type === 'chanfro45_reg'));
  if (!porta) return null;
  const eMm = Number(porta.depth_mm) > 0 && Number(porta.depth_mm) < 40 ? Number(porta.depth_mm) : (Pricing.DEFAULT_THICKNESS_MM || 19.5);
  const faixa = Pricing.canto45FaixaCorte(Number(slot.width_mm), Number(slot.depth_mm), eMm);
  return {
    latDirMm: latDir ? Number(latDir.depth_mm) : 0, latFreMm: latFre ? Number(latFre.width_mm) : 0, portaMm: Number(porta.width_mm) || 0,
    latDirId: latDir ? latDir.piece_id : null, latFreId: latFre ? latFre.piece_id : null, portaId: porta.piece_id, baseId: base ? base.piece_id : null,
    portaIds: [porta.piece_id].concat((porta.child_pieces || []).map((c) => c && c.piece_id)).filter((id) => id != null),
    eMm, corteMm: Pricing.canto45CorteDe(slot.dimOverrides), corteMinMm: faixa.min, corteMaxMm: faixa.max,
    portaMinMm: Pricing.canto45PortaDoCorte(faixa.min, eMm), portaMaxMm: Pricing.canto45PortaDoCorte(faixa.max, eMm),
    temAjuste: !!(slot.dimOverrides && slot.dimOverrides.__canto45)
  };
}

// corteMm null = volta pro padrão (304). opts.aoVivo = durante o arraste
// (não refaz o painel nem marca sujo a cada quadro).
function setProjectSlotCanto45Corte(slot, corteMm, opts) {
  if (!slot) return;
  const o = opts || {};
  const novo = { ...(slot.dimOverrides || {}) };
  if (corteMm === null || corteMm === undefined || !isFinite(corteMm)) delete novo.__canto45;
  else {
    const eMm = o.eMm || (projectCanto45Info(slot) || {}).eMm || 19.5;
    const faixa = Pricing.canto45FaixaCorte(Number(slot.width_mm), Number(slot.depth_mm), eMm);
    const k = Math.round(Math.min(Math.max(corteMm, faixa.min), faixa.max) * 10) / 10;
    if (Math.abs(k - Pricing.CANTO45_CORTE_PADRAO_MM) < 0.05) delete novo.__canto45;
    else novo.__canto45 = { corte_mm: k };
  }
  slot.dimOverrides = novo;
  try { recomputeProjectSlotPricing(slot); } catch (e) { /* preço antigo continua */ }
  renderProjectCanvas();
  if (o.aoVivo) { refreshProject3DResizeArrows(); return; }
  renderProjectConfigPanel();
  refreshProject3DResizeArrows();
  markProjectDirty();
}

// Direção "pra dentro" da porta (da quina cortada pro canto das paredes) e o
// centro dela, no mundo. null se o 3D não tem a porta desenhada.
function projectCanto45PortaFrame(slot, info) {
  if (!ViewerProjectEdit || !ViewerProjectEdit.getPieceFrame || !info) return null;
  let f = null;
  (info.portaIds || [info.portaId]).some((id) => { f = ViewerProjectEdit.getPieceFrame(slot.id, id); return !!f; });
  if (!f) return null;
  const R = Math.SQRT1_2;
  const dir = { x: -(f.axes.x.x + f.axes.z.x) * R, y: 0, z: -(f.axes.x.z + f.axes.z.z) * R };
  const n = Math.hypot(dir.x, dir.z) || 1;
  dir.x /= n; dir.z /= n;
  return { center: f.center, dir, frame: f };
}

function projectCanto45PushArrow(slot, spec) {
  if (typeof projectCameraModeOn !== 'undefined' && projectCameraModeOn) return;
  const info = projectCanto45Info(slot);
  if (!info) return;
  const pf = projectCanto45PortaFrame(slot, info);
  if (pf) {
    // a seta nasce na frente da porta e aponta pra dentro ("empurrar a porta")
    const recuo = 0.24;
    spec.push({
      axis: 'canto45-porta', dir: pf.dir,
      position: { x: pf.center.x - pf.dir.x * recuo, y: pf.center.y, z: pf.center.z - pf.dir.z * recuo }
    });
  }
  const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
  const txt = (mm) => formatDimensionNumber(mm, unit) + ' ' + unitAbbrev(unit);
  const itens = [];
  if (info.latDirId && info.latDirMm > 0) itens.push({ pieceId: info.latDirId, texto: txt(info.latDirMm) });
  if (info.latFreId && info.latFreMm > 0) itens.push({ pieceId: info.latFreId, texto: txt(info.latFreMm) });
  if (info.portaMm > 0) itens.push({ pieceId: info.portaId, pieceIds: info.portaIds, texto: txt(info.portaMm), porta: true });
  projectCanto45Marcas = { slotId: slot.id, itens };
  projectCanto45LoopMarcas();
}

// Etiquetas DOM por cima do 3D, reposicionadas a cada quadro enquanto o
// canto 45° está selecionado (a câmera gira sem avisar ninguém).
function projectCanto45LoopMarcas() {
  if (projectCanto45Raf) return;
  const passo = () => {
    projectCanto45Raf = null;
    const wrap = document.querySelector('#po-tab-projects .po-proj-canvas-wrap');
    let caixa = document.getElementById('po-proj-canto45-marcas');
    const m = projectCanto45Marcas;
    const visivel = m && wrap && wrap.offsetParent !== null && ViewerProjectEdit && ViewerProjectEdit.worldToClient
      && selectedProjectSlotId === m.slotId;
    if (!visivel) { if (caixa) caixa.style.display = 'none'; if (!m) return; projectCanto45Raf = requestAnimationFrame(passo); return; }
    if (!caixa) {
      caixa = document.createElement('div');
      caixa.id = 'po-proj-canto45-marcas';
      caixa.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:29;pointer-events:none;';
      wrap.appendChild(caixa);
    }
    caixa.style.display = 'block';
    while (caixa.children.length > m.itens.length) caixa.removeChild(caixa.lastChild);
    const r = wrap.getBoundingClientRect();
    m.itens.forEach((it, i) => {
      let el = caixa.children[i];
      if (!el) { el = document.createElement('span'); el.className = 'po-proj-canto45-marca'; caixa.appendChild(el); }
      let f = null;
      (it.pieceIds || [it.pieceId]).some((id) => { f = ViewerProjectEdit.getPieceFrame(m.slotId, id); return !!f; });
      const p = f ? ViewerProjectEdit.worldToClient({ x: f.center.x, y: f.center.y + f.half.y + 0.07, z: f.center.z }) : null;
      if (!p || p.x < r.left || p.x > r.right || p.y < r.top || p.y > r.bottom) { el.style.display = 'none'; return; }
      el.style.display = 'block';
      if (el.textContent !== it.texto) el.textContent = it.texto;
      el.classList.toggle('porta', !!it.porta);
      el.style.left = Math.round(p.x - r.left) + 'px';
      el.style.top = Math.round(p.y - r.top) + 'px';
    });
    projectCanto45Raf = requestAnimationFrame(passo);
  };
  projectCanto45Raf = requestAnimationFrame(passo);
}

// Chamado pelo pointerdown do 3D (portal-08) quando a seta tocada é a da porta.
function startProjectCanto45Drag(ev, domEl, slot) {
  const info = projectCanto45Info(slot);
  const pf = info ? projectCanto45PortaFrame(slot, info) : null;
  if (!pf) return false;
  projectCanto45Drag = {
    pointerId: ev.pointerId, slotId: slot.id, startX: ev.clientX, startY: ev.clientY,
    startK: info.corteMm, eMm: info.eMm, origem: pf.center, dir: pf.dir, undoFeito: false, moved: false, raf: null, alvoK: info.corteMm
  };
  try { domEl.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
  if (ViewerProjectEdit.highlightResizeArrow) ViewerProjectEdit.highlightResizeArrow('canto45-porta');
  return true;
}
function updateProjectCanto45Drag(ev) {
  const st = projectCanto45Drag;
  if (!st || ev.pointerId !== st.pointerId) return;
  const slot = projectSlots.find((s) => s.id === st.slotId);
  if (!slot) return;
  const mx = ev.clientX - st.startX, my = ev.clientY - st.startY;
  if (!st.moved && Math.hypot(mx, my) < 3) return;
  const sv = projectScreenVecPerMeter(st.origem, st.dir);
  if (!sv) return;
  const n2 = sv.x * sv.x + sv.y * sv.y;
  if (n2 < 1) return;
  if (!st.undoFeito) { pushProjectUndoState(); st.undoFeito = true; }
  st.moved = true;
  // a porta anda δ pra dentro (perpendicular a ela) = corte cresce δ·√2
  const deltaMm = ((mx * sv.x + my * sv.y) / n2) * 1000;
  st.alvoK = Math.round(st.startK + deltaMm * Math.SQRT2);
  if (st.raf) return;
  st.raf = requestAnimationFrame(() => {
    st.raf = null;
    setProjectSlotCanto45Corte(slot, st.alvoK, { aoVivo: true, eMm: st.eMm });
    if (ViewerProjectEdit.highlightResizeArrow) ViewerProjectEdit.highlightResizeArrow('canto45-porta');
  });
}
function endProjectCanto45Drag(ev) {
  const st = projectCanto45Drag;
  if (!st || ev.pointerId !== st.pointerId) return;
  projectCanto45Drag = null;
  if (st.raf) { cancelAnimationFrame(st.raf); st.raf = null; }
  const slot = projectSlots.find((s) => s.id === st.slotId);
  if (!st.moved || !slot) { refreshProject3DResizeArrows(); return; }
  setProjectSlotCanto45Corte(slot, st.alvoK, { eMm: st.eMm });
}
document.addEventListener('pointermove', (ev) => { if (projectCanto45Drag) updateProjectCanto45Drag(ev); });
document.addEventListener('pointerup', (ev) => { if (projectCanto45Drag) endProjectCanto45Drag(ev); });
document.addEventListener('pointercancel', (ev) => { if (projectCanto45Drag) endProjectCanto45Drag(ev); });


// PUXADOR SÓ DA PORTA/FRENTE SELECIONADA (2026-11-15, Matt: "quando dou dois
// cliques na porta quero poder trocar o puxador só daquela porta"). Menu que
// abre embaixo da barrinha da peça: "Igual ao módulo", "Sem puxador" e os
// modelos. Grava em slot.handle.porPeca[pieceId] (setProjectSlotPieceHandle,
// portal-07); posição/sentido continuam os do módulo.
// MODELO SÓ DESTA PORTA/FRENTE (2026-12-03, Matt: "no mesmo móvel um modelo
// em cima e outro embaixo — 2 cliques na porta e trocar o modelo só da
// porta"). Lista: Igual ao módulo / Flat / modelos (frente de gaveta: só os
// que trocam gaveta). Modelo que não cabe na medida da frente fica apagado.
// Grava em slot.doorModelPorPeca (setProjectSlotPieceDoorModel, portal-07).
function toggleProjectPieceModelMenu(bar, slot, frente) {
  const menu = bar.querySelector('.po-proj-piece-model-menu');
  if (!menu || !slot || !frente || !projectSelectedPiece) return;
  const outro = bar.querySelector('.po-proj-piece-handle-menu:not(.po-proj-piece-model-menu)');
  if (outro) outro.style.display = 'none';
  if (menu.style.display !== 'none') { menu.style.display = 'none'; return; }
  const per = slot.doorModelPorPeca || {};
  const proprio = Object.prototype.hasOwnProperty.call(per, frente.chave);
  const atual = proprio ? (per[frente.chave] || '') : null;      // null = segue o módulo
  const doModulo = projectSlotDoorModel(slot);
  const item = (valor, rotulo, visual, marcado, desligado, dica) => `<button type="button" class="po-proj-piece-handle-opt${marcado ? ' selected' : ''}" data-v="${valor}"${desligado ? ' disabled style="opacity:.4;cursor:not-allowed"' : ''}${dica ? ` title="${dica}"` : ''}>${visual || ''}<span>${rotulo}</span></button>`;
  const mini = (kind) => `<span style="display:inline-block;width:22px;height:31px;overflow:hidden">${projectDoorModelPreviewSvg(kind).replace('width="44" height="62"', 'width="22" height="31"')}</span>`;
  const modelos = (projectDoorModelsCache || []).filter((dm) => dm.child_module_id && dm.slug !== 'flat'
    && (frente.tipo === 'porta' || doorModelAplicaGaveta(dm)));
  const cabe = (dm) => {
    const ex = doorModelExtrasCache[dm.child_module_id];
    return !ex || !(frente.w > 0 && frente.h > 0) || doorModelCabeMedida(ex, frente.w, frente.h);
  };
  menu.innerHTML = `<span class="po-proj-handle-grupo-titulo">${I18n.t('project.piece_model_title')}</span>`
    + item('__modulo', I18n.t('project.piece_handle_same') + ' · ' + (doModulo ? escapeHtmlCutlist(doModulo.name) : 'Flat'), '', atual === null)
    + item('', I18n.t('project.piece_model_flat'), mini('flat'), atual === '')
    + modelos.map((dm) => {
      const ok = cabe(dm);
      return item(dm.id, escapeHtmlCutlist(dm.name), mini(dm.preview || 'shaker'), atual === dm.id, !ok, ok ? '' : I18n.t('project.piece_model_nao_cabe'));
    }).join('');
  menu.style.display = 'flex';
  // engenharia ainda não carregada: carrega pra saber se cabe e redesenha
  const faltando = modelos.filter((dm) => !doorModelExtrasCache[dm.child_module_id]);
  if (faltando.length) {
    Promise.all(faltando.map((dm) => loadDoorModelExtras(dm.child_module_id).catch(() => null))).then(() => {
      if (menu.style.display !== 'none') { menu.style.display = 'none'; toggleProjectPieceModelMenu(bar, slot, frente); }
    });
  }
  menu.querySelectorAll('button[data-v]').forEach((b) => b.addEventListener('click', async () => {
    if (b.disabled) return;
    const v = b.dataset.v;
    const pid = projectSelectedPiece && projectSelectedPiece.pieceId;
    // a peça muda de id quando vira/deixa de ser modelo: sai do modo peça
    clearProjectPieceSelection();
    await setProjectSlotPieceDoorModel(slot, pid, v === '__modulo' ? null : v);
  }));
}

function toggleProjectPieceHandleMenu(bar, slot) {
  const menuMod = bar.querySelector('.po-proj-piece-model-menu');
  if (menuMod) menuMod.style.display = 'none';
  const menu = bar.querySelector('.po-proj-piece-handle-menu');
  if (!menu || !slot || !projectSelectedPiece) return;
  if (menu.style.display !== 'none') { menu.style.display = 'none'; return; }
  const pid = projectSelectedPiece.pieceId;
  const mapa = (slot.handle && slot.handle.porPeca) || {};
  const temProprio = Object.prototype.hasOwnProperty.call(mapa, pid);
  const atual = temProprio ? (mapa[pid] || '') : null;   // null = segue o módulo
  const item = (valor, rotulo, visual, marcado) => `<button type="button" class="po-proj-piece-handle-opt${marcado ? ' selected' : ''}" data-v="${valor}">${visual || ''}<span>${rotulo}</span></button>`;
  let pecas = null;
  try { pecas = projectSlotAllPiecesBeforeRemoval(slot); } catch (e) { pecas = slot.pieces; }
  // porta de vidro com alumínio: só o puxador de borda (Roma) — 27/11
  const vidro = typeof handleFrontIsGlassById === 'function' && handleFrontIsGlassById(pecas, pid);
  const grupos = projectHandleGroups().map((gr) => ({ titulo: gr.titulo, modelos: vidro ? gr.modelos.filter((m) => m.formato === 'borda') : gr.modelos }))
    .filter((gr) => gr.modelos.length);
  // POSIÇÃO SÓ DESTA FRENTE (27/11): mesma lista do painel do módulo, em botões de texto
  const kind = (typeof handleFrontKindById === 'function') ? handleFrontKindById(pecas, pid) : null;
  const posMapa = (slot.handle && slot.handle.posPeca && slot.handle.posPeca[pid]) || null;
  const h = slot.handle || {};
  const ehGaveta = kind === 'drawer';
  const chavePos = ehGaveta ? 'drawerPos' : 'doorPos', chaveOri = ehGaveta ? 'drawerOrient' : 'doorOrient';
  const posAtual = (posMapa && posMapa[chavePos]) || h[chavePos] || (ehGaveta ? 'center' : 'auto');
  const oriAtual = (posMapa && posMapa[chaveOri]) || h[chaveOri] || 'auto';
  const posOpts = ehGaveta ? ['center', 'top'] : ['auto', 'top', 'middle', 'bottom', 'center_top', 'center_middle', 'center_bottom'];
  const oriOpts = ehGaveta ? ['auto', 'vertical'] : ['vertical', 'horizontal'];
  const oriRot = (v) => I18n.t('project.handle_orient_' + (v === 'auto' ? (ehGaveta ? 'horizontal' : 'auto') : v));
  const oriMarc = (v) => (v === oriAtual) || (!ehGaveta && oriAtual === 'auto' && v === 'vertical');
  const bt = (chave, v, rot, marc) => `<button type="button" class="po-proj-piece-pos-opt${marc ? ' selected' : ''}" data-pk="${chave}" data-v="${v}">${rot}</button>`;
  const temPuxador = atual !== '' && (atual !== null || !!h.itemId);
  const posHtml = (kind && temPuxador) ? `<div class="po-proj-piece-pos">
      <span class="po-proj-handle-grupo-titulo">${I18n.t('project.handle_row_pos')}${posMapa ? '' : ' · ' + I18n.t('project.piece_handle_same')}</span>
      <div class="po-proj-piece-pos-row">${posOpts.map((v) => bt(chavePos, v, I18n.t('project.handle_pos_' + v), v === posAtual)).join('')}</div>
      <span class="po-proj-handle-grupo-titulo">${I18n.t('project.handle_row_orient')}</span>
      <div class="po-proj-piece-pos-row">${oriOpts.map((v) => bt(chaveOri, v, oriRot(v), oriMarc(v))).join('')}
        ${posMapa ? `<button type="button" class="po-proj-piece-pos-opt" data-pk="__reset" title="${I18n.t('project.piece_handle_same')}">↺</button>` : ''}</div>
    </div>` : '';
  menu.innerHTML = posHtml
    + item('__modulo', I18n.t('project.piece_handle_same'), '', atual === null)
    + item('', I18n.t('project.handle_none'), '', atual === '')
    + grupos.map((gr) => `<span class="po-proj-handle-grupo-titulo">${escapeHtmlCutlist(gr.titulo)}</span>`
      + gr.modelos.map((m) => item(m.item_id, escapeHtmlCutlist(m.name), projectHandleCardVisual(m, 36), atual === m.item_id)).join('')).join('');
  menu.style.display = 'flex';
  const reabre = () => {
    renderProjectPieceToolbar();
    refreshProject3DResizeArrows();
    const nb = document.getElementById('po-proj-piece-toolbar');
    if (nb) toggleProjectPieceHandleMenu(nb, projectSlots.find((s) => s.id === slot.id) || slot);
  };
  menu.querySelectorAll('.po-proj-piece-handle-opt').forEach((el) => el.addEventListener('click', () => {
    const v = el.dataset.v;
    setProjectSlotPieceHandle(slot, pid, v === '__modulo' ? undefined : v);
    renderProjectPieceToolbar();
    refreshProject3DResizeArrows();
  }));
  menu.querySelectorAll('.po-proj-piece-pos-opt').forEach((el) => el.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const k = el.dataset.pk;
    setProjectSlotPiecePos(slot, pid, k === '__reset' ? null : { [k]: el.dataset.v });
    reabre();
  }));
}


// QUANTIDADE DE PEÇAS DO CADASTRO no painel do módulo (2026-11-15) — ver
// shelfQtyBlock em renderProjectConfigPanel. Grupos: { ids, nome, prateleira,
// valor, min, max }. Só peça de catálogo (as do Construtor têm tela própria).
function projectSlotQtyGroups(slot) {
  const pecas = [];
  (function anda(lista) {
    (lista || []).forEach((p) => {
      if (!p) return;
      if (p.quantity_configurable && !p._layoutKind && p.id != null) pecas.push(p);
      if (p.child_pieces && p.child_pieces.length) anda(p.child_pieces);
    });
  })(slot && slot.pieces);
  const sq = (slot && slot.shelfQuantities) || {};
  const valorDe = (p) => {
    const v = sq[p.id];
    if (v !== undefined && v !== null && isFinite(v)) return Number(v);
    return Number((p.quantity_default !== null && p.quantity_default !== undefined) ? p.quantity_default : p.quantity) || 0;
  };
  const minDe = (p) => (p.quantity_min !== null && p.quantity_min !== undefined ? Number(p.quantity_min) : 0);
  const maxDe = (p) => (p.quantity_max !== null && p.quantity_max !== undefined ? Number(p.quantity_max) : 20);
  const ehPrat = (p) => p.position_role === 'shelf' || /prateleira|shelf/i.test(String(p.reference || p.component_reference || ''));
  const prats = pecas.filter(ehPrat), outras = pecas.filter((p) => !ehPrat(p));
  const grupos = [];
  if (prats.length) {
    grupos.push({ ids: prats.map((p) => p.id), nome: '', prateleira: true, valor: valorDe(prats[0]),
      min: Math.max.apply(null, prats.map(minDe)), max: Math.min.apply(null, prats.map(maxDe)) });
  }
  outras.forEach((p) => grupos.push({ ids: [p.id], nome: p.reference || p.component_reference || p.module_name || '', prateleira: false,
    valor: valorDe(p), min: minDe(p), max: maxDe(p) }));
  return grupos;
}
function setProjectSlotPieceQty(slot, ids, qtd) {
  if (!slot || !ids || !ids.length || !isFinite(qtd)) return;
  pushProjectUndoState();
  const novo = { ...(slot.shelfQuantities || {}) };
  ids.forEach((id) => { novo[id] = qtd; });
  slot.shelfQuantities = novo;
  try { recomputeProjectSlotPricing(slot); } catch (e) { console.error('[quantidade] preço:', e); }
  renderProjectCanvas();
  renderProjectConfigPanel();
  markProjectDirty();
}

// ==========================================================================
// GRUPO TRAVADO = UM OBJETO SÓ NA TELA (2026-11-15)
// ==========================================================================
// Matt: "o grupo ainda não trabalha como bloco inteiro... uma vez agrupado
// não quero ver nada separado". Clicar em qualquer módulo de um grupo salvo
// já seleciona o grupo inteiro (selectProjectSlot, portal-06b), mas a tela
// continuava mostrando o MÓDULO clicado: contorno próprio, setas de esticar,
// barrinha de ações dele e o painel de configuração dele. Agora, com o grupo
// inteiro selecionado:
//   · só o bloco vermelho do grupo (sem contorno do módulo);
//   · sem setas de esticar (arrastar qualquer parte move o bloco);
//   · a barrinha fica embaixo do CENTRO do grupo e só com ações de grupo
//     (duplicar o grupo, favoritar, orçamento, tamponamento, excluir o grupo);
//   · o painel da direita mostra o GRUPO (nome, nº de módulos, medida,
//     total) com Renomear / Duplicar / Favoritar / Orçamento / Desagrupar.
// Pra mexer num módulo só: Desagrupar.
function projectLockedGroupMembers() {
  if (selectedProjectSlotId == null) return null;
  const s = projectSlots.find((x) => x.id === selectedProjectSlotId);
  if (!s || !s.group_id) return null;
  const membros = projectSlots.filter((x) => x.group_id === s.group_id);
  if (membros.length < 2) return null;
  if (!membros.every((m) => projectMultiSelectIds.has(m.id))) return null;
  return membros;
}

(function travaGrupoComoBloco() {
  const origHighlight = refreshProject3DHighlight;
  refreshProject3DHighlight = function () {
    origHighlight.apply(this, arguments);
    if (projectLockedGroupMembers() && ViewerProjectEdit && ViewerProjectEdit.setHoverHighlight) ViewerProjectEdit.setHoverHighlight(null);
  };
  const origArrows = refreshProject3DResizeArrows;
  refreshProject3DResizeArrows = function () {
    if (projectLockedGroupMembers() && ViewerProjectEdit && ViewerProjectEdit.setResizeArrows) {
      projectCanto45Marcas = null;
      ViewerProjectEdit.setResizeArrows(null);
      return;
    }
    return origArrows.apply(this, arguments);
  };
  const origAnchor = projectSlotActionsAnchorWorld;
  projectSlotActionsAnchorWorld = function (slot) {
    const membros = projectLockedGroupMembers();
    if (membros && typeof projectGroupToolbarAnchorWorld === 'function') return projectGroupToolbarAnchorWorld(membros);
    return origAnchor.apply(this, arguments);
  };
  const origActions = refreshProjectSlotActions;
  refreshProjectSlotActions = function () {
    const bar = document.getElementById('po-proj-slot-actions');
    if (bar) bar.classList.toggle('po-group-locked', !!projectLockedGroupMembers());
    return origActions.apply(this, arguments);
  };
  // Duplicar / Excluir da barrinha: com o grupo travado, agem no GRUPO.
  const ids = () => new Set((projectLockedGroupMembers() || []).map((m) => m.id));
  const intercepta = (id, fn) => {
    const b = document.getElementById(id);
    if (!b) return;
    b.addEventListener('click', (ev) => {
      if (!projectLockedGroupMembers()) return;
      ev.stopImmediatePropagation(); ev.preventDefault();
      fn(ids());
    }, true);
  };
  intercepta('po-proj-slot-duplicate-btn', (set) => { pushProjectUndoState(); duplicateProjectSlotGroup(set); });
  intercepta('po-proj-slot-remove-btn', (set) => {
    const membros = projectLockedGroupMembers() || [];
    const nome = (membros[0] && membros[0].group_name) || I18n.t('project.group_default_name');
    if (!confirm(I18n.t('project.group_delete_confirm', { name: nome, n: set.size }))) return;
    pushProjectUndoState();
    projectSlots = projectSlots.filter((s) => !set.has(s.id));
    projectSlots.forEach((s) => { if (set.has(s.attached_to_slot_id)) { s.attached_to_slot_id = null; s.attached_face = null; } });
    deselectProjectSlot();
    renderProjectCanvas();
    renderProjectConfigPanel();
    markProjectDirty();
  });
  // Painel da direita = o GRUPO.
  const origPanel = renderProjectConfigPanel;
  renderProjectConfigPanel = function () {
    const membros = projectLockedGroupMembers();
    const panel = document.getElementById('po-proj-config-panel');
    if (!membros || !panel) return origPanel.apply(this, arguments);
    const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
    const nome = membros[0].group_name || I18n.t('project.group_default_name');
    let total = 0;
    try {
      const rel = collectProjectCostReport(membros);
      const seller = (typeof isSellerAccount === 'function') && isSellerAccount();
      total = rel ? ((seller && typeof getDisplayPrice === 'function') ? getDisplayPrice(rel.totalVenda) : rel.totalVenda) : 0;
    } catch (e) { total = 0; }
    let tam = null;
    try { tam = ViewerProjectEdit && ViewerProjectEdit.getMultiHighlightSizeMm ? ViewerProjectEdit.getMultiHighlightSizeMm() : null; } catch (e) { tam = null; }
    const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const btn = (act, rot, cls) => `<button type="button" class="${cls || 'secondary'} po-group-panel-btn" data-gact="${act}">${esc(rot)}</button>`;
    panel.innerHTML = `
      <div class="po-group-panel">
        <h3 class="po-group-panel-title">▣ ${esc(nome)}</h3>
        <p class="hint">${esc(I18n.t('project.group_selected_count', { n: membros.length }))}${tam ? ' · ' + esc(formatDimension(tam.w, unit) + ' × ' + formatDimension(tam.h, unit) + ' × ' + formatDimension(tam.d, unit)) : ''}</p>
        <p class="po-group-panel-total">${esc(I18n.t('project.group_total_label'))} <strong>${esc(formatMoney(total))}</strong></p>
        <div class="po-group-panel-actions">
          ${btn('rename', I18n.t('project.group_rename_btn'))}
          ${btn('duplicate', I18n.t('project.group_duplicate_btn'))}
          ${typeof window.openSaveFavoriteDialog === 'function' ? btn('favorite', '★ ' + ((window.LegnoFavoritos && window.LegnoFavoritos.t('fav_btn')) || 'Favoritar')) : ''}
          ${btn('budget', I18n.t('project.group_budget_btn'))}
          ${btn('ungroup', I18n.t('project.group_ungroup_btn'), 'secondary po-group-panel-danger')}
        </div>
        <p class="hint">${esc(I18n.t('project.group_locked_hint'))}</p>
      </div>`;
    panel.querySelectorAll('[data-gact]').forEach((b) => b.addEventListener('click', () => {
      const set = new Set(membros.map((m) => m.id));
      const a = b.dataset.gact;
      if (a === 'rename') renameProjectSlotGroup(set);
      else if (a === 'duplicate') { pushProjectUndoState(); duplicateProjectSlotGroup(set); }
      else if (a === 'favorite') window.openSaveFavoriteDialog(set);
      else if (a === 'budget') { if (typeof openMoneyModal === 'function') openMoneyModal(set); }
      else if (a === 'ungroup') {
        if (!confirm(I18n.t('project.group_ungroup_confirm', { name: nome }))) return;
        ungroupProjectSlots(set);
        renderProjectConfigPanel();
        refreshProject3DHighlight();
        refreshProject3DResizeArrows();
        refreshProjectSlotActions();
        return;
      }
      if (a === 'rename') renderProjectConfigPanel();
    }));
  };
})();


// ==========================================================================
// VEIO DAS FRENTES (2026-11-15) — ver Pricing.applyVeioFrentes
// ==========================================================================
// Matt: "todas nossas portas flat são veio vertical, quero criar uma de veio
// horizontal (serve pra todas as portas e frentes de gaveta) nova opção".
// Por módulo: slot.dimOverrides.__veio_frentes = { dir: 'horizontal' }. Sem a
// chave = veio do cadastro (porta em pé), como sempre.
function projectSlotHasFronts(slot) {
  // módulo só com Painel Fixo também tem veio pra escolher (28/12)
  if (typeof isFrenteGavetaPiece === 'function' && ((slot && slot._layoutGeometry) || []).some((p) => isFrenteGavetaPiece(p))) return true;
  try { return typeof piecesHaveHandleFront === 'function' && piecesHaveHandleFront(projectSlotEffectivePieces(slot)); } catch (e) { return false; }
}
function projectSlotFrontGrain(slot) {
  return (typeof Pricing !== 'undefined' && Pricing.veioFrentesDe && Pricing.veioFrentesDe(slot && slot.dimOverrides)) === 'horizontal' ? 'horizontal' : 'vertical';
}
function setProjectSlotFrontGrain(slot, dir, semRender) {
  if (!slot) return;
  const novo = { ...(slot.dimOverrides || {}) };
  if (dir === 'horizontal') novo.__veio_frentes = { dir: 'horizontal' }; else delete novo.__veio_frentes;
  slot.dimOverrides = novo;
  try { recomputeProjectSlotPricing(slot); } catch (e) { /* preço antigo continua */ }
  if (semRender) return;
  renderProjectCanvas();
  renderProjectConfigPanel();
  markProjectDirty();
}
function frontGrainBlock(slot) {
  if (!projectSlotHasFronts(slot)) return '';
  const atual = projectSlotFrontGrain(slot);
  const svg = frontGrainSvg;
  const card = (dir, rot) => `<button type="button" class="po-proj-door-model-card po-proj-front-grain-card${atual === dir ? ' selected' : ''}" data-dir="${dir}" title="${rot}">${svg(dir === 'horizontal')}<span>${rot}</span></button>`;
  const outros = projectSlots.some((x) => x !== slot && projectSlotHasFronts(x));
  return `<div class="po-proj-config-door-models"><span class="po-proj-config-section-label">${I18n.t('project.front_grain_label')}</span>
    <div class="po-proj-door-model-cards">${card('vertical', I18n.t('project.front_grain_vertical'))}${card('horizontal', I18n.t('project.front_grain_horizontal'))}</div>
    ${outros ? `<button type="button" class="secondary po-proj-front-grain-all" style="margin-top:6px">${I18n.t('project.front_grain_all')}</button>` : ''}</div>`;
}

// Porta lisa com o veio desenhado (em pé ou deitado) + puxador.
function frontGrainSvg(h) {
  return '<svg viewBox="0 0 44 62" width="44" height="62" aria-hidden="true"><rect x="3" y="3" width="38" height="56" rx="1.5" fill="#efe6d6" stroke="#6b6358" stroke-width="1.5"/>'
    + (h ? [11, 19, 27, 35, 43, 51].map((y) => '<path d="M6 ' + y + ' q8 -2.5 16 0 t16 0" fill="none" stroke="#b39a74" stroke-width="1"/>').join('')
      : [10, 17, 24, 31].map((x) => '<path d="M' + x + ' 6 q-2.5 12.5 0 25 t0 25" fill="none" stroke="#b39a74" stroke-width="1"/>').join(''))
    + '<rect x="35" y="24" width="2.5" height="14" rx="1" fill="#6b6358"/></svg>';
}
