
// Y de apoio de um slot de parede no 3D (01/11): floor_height_mm menos a sobra
// do tamponamento que fica ABAIXO do chão (slot.tampFloorExtraMm, portal-23 —
// "deve jogar pra baixo alinhando por cima"). Campo próprio, não
// fineOffsetYMm, porque os clamps de parede zeram/limitam esse a >= 0.
function projectWallSlotYMm(slot) {
  return Number(slot.floor_height_mm || 0) - Number(slot.tampFloorExtraMm || 0);
}
// portal-08-projetos-paredes.js — parte 8/9 de js/portal.js (ver
// portal-01-core-catalogo.js). Girar módulo (Shift+arrastar), vista superior/
// planta baixa, paredes por segmento (editor de paredes), estilo do desenho
// 3D (contorno/textura) e o menu de estilo.

// ==========================================================================
// SELECIONAR PAREDE/PISO NA VISTA DE CANTO 3D (2026-09-11)
// ==========================================================================
// Pedido do Matt, com print do Promob (rodapé "Selecionado: ... -> PANEL
// ... (900x1947x19)"): "sempre que seleciono qualquer peca ou parede, piso,
// qualquer objeto, ele me informa abaixo o que e, nome, e medidas... pode
// colocar a informacao dentro do visualizador 3d, no canto inferior
// esquerdo" + "quero poder clicar nas paredes e arrastar igual ao que faco
// nos cabinets, mesma coisa com o chao". Duas perguntas fechadas na sessão:
// parede arrasta SÓ o comprimento (não move a parede inteira, não existe
// hoje nenhum jeito de mover); piso é só clicável pra ver a info, sem
// arraste nenhum (o piso nasce do formato das paredes, não faz sentido
// "arrastar" ele isolado).
//
// Paralelo a selectedProjectSlotId — NUNCA os dois ao mesmo tempo (ver o
// clear em selectProjectSlot, portal-06b, e em selectProjectRoomFace
// abaixo). { kind:'wall', wallIndex } | { kind:'floor' } | null.
let projectSelectedRoomFace = null;

// Arraste ativo de "esticar a ponta da parede" (ver attachProject3DEditDrag
// — bloco "ESTICAR O COMPRIMENTO DA PAREDE"). { pointerId, wallIndex,
// isRightEnd, anchorXM, anchorZM, dirXM, dirZM, intoDirXM, intoDirZM } |
// null. Independente de projectDrag3DState (aquele é só de módulo).
let projectWallResize3DState = null;

function selectProjectRoomFace(face) {
  // + seleção múltipla/grupo (15/11, Matt: "depois que crio o grupo, ao
  // clicar fora dele, em qualquer lugar ele permanece selecionado") — com
  // grupo/Ctrl+clique o selectedProjectSlotId pode estar vazio e só o
  // projectMultiSelectIds cheio; aí a parede/piso selecionava sem soltar.
  const hadModule = selectedProjectSlotId != null
    || (typeof projectMultiSelectIds !== 'undefined' && projectMultiSelectIds && projectMultiSelectIds.size > 0);
  projectSelectedRoomFace = face;
  if (hadModule) {
    // deselectProjectSlot já dispara refreshProject3DHighlight/
    // refreshProject3DResizeArrows/refreshProject3DStatusBar por dentro —
    // como projectSelectedRoomFace já está setado ANTES dessa chamada, os
    // três já desenham a parede/piso novo em vez do módulo solto.
    deselectProjectSlot();
  } else {
    if (typeof refreshProject3DResizeArrows === 'function') refreshProject3DResizeArrows();
    if (typeof refreshProject3DStatusBar === 'function') refreshProject3DStatusBar();
  }
}

function deselectProjectRoomFace() {
  if (!projectSelectedRoomFace) return;
  projectSelectedRoomFace = null;
  if (typeof refreshProject3DResizeArrows === 'function') refreshProject3DResizeArrows();
  if (typeof refreshProject3DStatusBar === 'function') refreshProject3DStatusBar();
}

// Move UMA ponta (A se isBEnd=false, B se isBEnd=true) de projectWallSegments
// pra uma coordenada nova (mm) — e, se essa ponta é um CANTO COMPARTILHADO
// com outra parede desenhada (ponta de outro segmento colada na mesma
// posição, dentro de uma tolerância pequena), arrasta o canto vizinho
// JUNTO, senão esticar uma parede abriria um buraco no ambiente onde ela
// encontra a próxima. Sem isso "só esticar o comprimento" (resposta do
// Matt) rasgaria a sala toda vez que a ponta arrastada for um canto de
// verdade — só pontas soltas (parede sem vizinho ali) ficam sem cascata.
const PROJECT_WALL_CORNER_EPS_MM = 5;
function moveProjectWallSegmentEndpoint(wallIndex, isBEnd, newXMm, newZMm) {
  const seg = projectWallSegments[wallIndex];
  if (!seg) return;
  const oldXMm = isBEnd ? seg.bx : seg.ax;
  const oldZMm = isBEnd ? seg.bz : seg.az;
  projectWallSegments.forEach((other, idx) => {
    if (idx === wallIndex) return;
    if (Math.hypot(other.ax - oldXMm, other.az - oldZMm) <= PROJECT_WALL_CORNER_EPS_MM) {
      other.ax = newXMm; other.az = newZMm;
    }
    if (Math.hypot(other.bx - oldXMm, other.bz - oldZMm) <= PROJECT_WALL_CORNER_EPS_MM) {
      other.bx = newXMm; other.bz = newZMm;
    }
  });
  if (isBEnd) { seg.bx = newXMm; seg.bz = newZMm; } else { seg.ax = newXMm; seg.az = newZMm; }
}

// pointermove do arraste "esticar a ponta da parede" (ver
// attachProject3DEditDrag). Mesma técnica de intersectPlaneAtClient já usada
// pra esticar módulo (handleProject3DResizeMove) — só que aqui o plano é
// ancorado na ponta OPOSTA da PAREDE (fixa durante todo o gesto, capturada
// no pointerdown), não num módulo.
// Pura e testável isoladamente (ver teste sintético do projeto) — dado o
// comprimento ATUAL da parede (oldLenMm), os módulos já colocados nela
// (cada um só precisa de x_mm/width_mm) e qual ponta está sendo arrastada,
// devolve o comprimento MÍNIMO que a parede pode ter sem "atravessar"
// nenhum deles (ver comentário grande em handleProjectWallResize3DMove).
// minAbsMm = o piso de sempre (PROJECT_WALL_WIDTH_MIN_MM), usado quando não
// há módulo nenhum nesta parede.
function computeProjectWallMinLenMm(oldLenMm, modulos, isRightEnd, minAbsMm) {
  let minLenMm = minAbsMm;
  (modulos || []).forEach((s) => {
    const xMm = Number(s.x_mm || 0);
    const wMm = Number(s.width_mm || 0);
    const limite = isRightEnd ? (xMm + wMm) : (oldLenMm - xMm);
    if (limite > minLenMm) minLenMm = limite;
  });
  return minLenMm;
}

function handleProjectWallResize3DMove(ev) {
  const state = projectWallResize3DState;
  const hitPoint = ViewerProjectEdit.intersectPlaneAtClient(
    ev.clientX, ev.clientY,
    { x: state.anchorXM, y: 0, z: state.anchorZM },
    { x: state.intoDirXM, y: 0, z: state.intoDirZM }
  );
  if (!hitPoint) return;
  const rawLenM = (hitPoint.x - state.anchorXM) * state.dirXM + (hitPoint.z - state.anchorZM) * state.dirZM;
  let newLenMm = clamp(rawLenM * 1000, PROJECT_WALL_WIDTH_MIN_MM, PROJECT_WALL_WIDTH_MAX_MM);

  if (projectWallSegments.length) {
    // OS MÓDULOS NÃO PODEM SE MEXER (2026-09-11) — Matt: "QUANDO reduzo uma
    // parede os moveis nao podem mexer, posso limitar a reduzir ate pegar
    // no primeiro objeto na parede, mas nao posso fazer com que os moveis
    // se mexam ao reduzir uma parede, ou aumentar tambem."
    //
    // Dois problemas diferentes, corrigidos juntos aqui:
    //
    // (1) ENCOLHER NÃO PODE "ATRAVESSAR" MÓDULO NENHUM. Antes, nada
    // impedia a parede de ficar mais curta que a posição de um módulo já
    // colocado nela — o módulo ficava pendurado fora da parede (ou
    // clampProjectSlotPosition, no topo de renderProjectCanvas, empurrava
    // ele de volta pra dentro — exatamente o "os moveis se mexem" que o
    // Matt não quer). Fix: acha, entre os módulos desta parede, a distância
    // mínima que a parede PRECISA ter (a partir da ponta que está sendo
    // arrastada) pra nenhum módulo ficar de fora, e usa isso como piso
    // adicional do clamp — a parede simplesmente para de encolher ao
    // "encostar" no primeiro módulo, do jeito que o Matt pediu.
    //
    // (2) ARRASTAR A PONTA ESQUERDA (isRightEnd=false) MOVE A ORIGEM DA
    // PAREDE (originX/originZ = seg.ax/az, ver projectWallSegmentGeometry)
    // — e todo módulo desta parede é posicionado por
    // origin + alongDir*(x_mm+largura/2) (renderFreeformWalls,
    // viewer3d_composition.js). Mover a origem sem tocar em x_mm desloca
    // TODO módulo da parede pelo mesmo tanto que a origem andou — mesmo com
    // x_mm intocado, a posição no MUNDO muda, e é isso que o Matt via como
    // "o móvel se mexeu" (só a ponta DIREITA, que não move a origem, já
    // era inofensiva). Fix: quando é a ponta esquerda, compensa x_mm de
    // cada módulo pelo MESMO delta de comprimento da parede
    // (deltaLenMm = newLenMm - oldLenMm) — a distância da origem NOVA até o
    // módulo cresce/encolhe exatamente o que a origem andou, cancelando o
    // deslocamento e mantendo o módulo no mesmo lugar do mundo real,
    // encolhendo OU crescendo (funciona pros dois, é só o sinal do delta
    // que muda).
    const wallGeoAtual = getProjectWallGeometry().find((w) => w.wallIndex === state.wallIndex);
    const oldLenMm = wallGeoAtual ? wallGeoAtual.widthM * 1000 : 0;
    const modulosDaParede = projectSlotsOnWall(state.wallIndex);
    const minLenMm = computeProjectWallMinLenMm(oldLenMm, modulosDaParede, state.isRightEnd, PROJECT_WALL_WIDTH_MIN_MM);
    if (newLenMm < minLenMm) newLenMm = Math.min(minLenMm, PROJECT_WALL_WIDTH_MAX_MM);

    const newXMm = state.anchorXM * 1000 + state.dirXM * newLenMm;
    const newZMm = state.anchorZM * 1000 + state.dirZM * newLenMm;
    moveProjectWallSegmentEndpoint(state.wallIndex, state.isRightEnd, newXMm, newZMm);
    if (!state.isRightEnd) {
      const deltaLenMm = newLenMm - oldLenMm;
      modulosDaParede.forEach((s) => { s.x_mm = Number(s.x_mm || 0) + deltaLenMm; });
    }
    persistProjectWallConfig();
    renderProjectCanvas();
  } else {
    // Forma legada (single/double/CU, sem planta desenhada) — mesma função
    // que a barra numérica e o handle 2D já usam (setProjectWallWidthMm),
    // que já tem sua PRÓPRIA compensação de módulo (shiftModulesFromLeft) —
    // não duplicada aqui.
    setProjectWallWidthMm(newLenMm, !state.isRightEnd, state.wallIndex);
  }
  refreshProjectWallWidthInput();
  if (typeof refreshProject3DResizeArrows === 'function') refreshProject3DResizeArrows();
  if (typeof refreshProject3DStatusBar === 'function') refreshProject3DStatusBar();
}

// Rodapé "Selecionado: nome — medidas" (canto inferior esquerdo da Vista de
// Canto 3D, mesmo lugar/ideia do rodapé do Promob). Criado uma vez só
// (mesmo padrão do ensurePhotoFrameOverlay logo abaixo no arquivo) dentro
// de #po-proj-canvas-3d-edit-wrap — ver CSS .po-proj-3d-statusbar.
function ensureProject3DStatusBar() {
  const container = document.getElementById('po-proj-canvas-3d-edit-wrap');
  if (!container || container.querySelector('.po-proj-3d-statusbar')) return;
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  const bar = document.createElement('div');
  bar.className = 'po-proj-3d-statusbar';
  bar.style.display = 'none';
  container.appendChild(bar);
}

function refreshProject3DStatusBar() {
  const bar = document.querySelector('#po-proj-canvas-3d-edit-wrap .po-proj-3d-statusbar');
  if (!bar) return;
  const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';

  // PORTA/FRENTE selecionada por duplo clique (2026-10-12, Matt: "quando dou
  // dois cliques nas frentes e portas quero ver o tamanho dela embaixo").
  // Vem antes do módulo: com a peça selecionada o módulo também está, e o
  // que interessa é a medida da peça. Largura × altura × espessura, já com
  // o esticar aplicado (getPieceInfo lê da cena redesenhada).
  if (typeof projectSelectedPiece !== 'undefined' && projectSelectedPiece) {
    const live = (ViewerProjectEdit && ViewerProjectEdit.getPieceInfo)
      ? ViewerProjectEdit.getPieceInfo(projectSelectedPiece.slotId, projectSelectedPiece.pieceId) : null;
    const info = live || projectSelectedPiece.info;
    if (info && Number(info.width_mm) > 0) {
      const nome = escapeHtmlCutlist(info.reference || projectSelectedPiece.reference || I18n.t('project.piece_label'));
      const dims = `${formatDimension(Number(info.width_mm) || 0, unit)} × ${formatDimension(Number(info.height_mm) || 0, unit)} × ${formatDimension(Number(info.depth_mm) || 0, unit)}`;
      bar.innerHTML = `<strong>${nome}</strong> — ${dims}`;
      bar.style.display = 'block';
      return;
    }
  }

  // GRUPO / SELEÇÃO MÚLTIPLA (2026-10-12, Matt: "quando gero um grupo e
  // clico nele quero ver o tamanho total dele"). Medida = o bloco vermelho
  // (união dos membros), largura × altura × profundidade nos eixos da sala.
  // Nome do grupo quando todos são do mesmo grupo; senão "N selecionados".
  if (typeof projectMultiSelectIds !== 'undefined' && projectMultiSelectIds && projectMultiSelectIds.size >= 2
    && ViewerProjectEdit && ViewerProjectEdit.getMultiHighlightSizeMm) {
    const tam = ViewerProjectEdit.getMultiHighlightSizeMm();
    if (tam) {
      const membros = projectSlots.filter((s) => projectMultiSelectIds.has(s.id));
      const g0 = membros.length && membros[0].group_id;
      const mesmoGrupo = g0 && membros.every((s) => s.group_id === g0);
      const nome = escapeHtmlCutlist(mesmoGrupo
        ? (membros[0].group_name || I18n.t('project.group_default_name'))
        : I18n.t('project.group_selected_count', { n: projectMultiSelectIds.size }));
      bar.innerHTML = `<strong>${nome}</strong> — ${formatDimension(tam.w, unit)} × ${formatDimension(tam.h, unit)} × ${formatDimension(tam.d, unit)}`;
      bar.style.display = 'block';
      return;
    }
  }

  if (selectedProjectSlotId != null) {
    const slot = projectSlots.find((s) => s.id === selectedProjectSlotId);
    if (slot && slot.module) {
      const nome = escapeHtmlCutlist(slot.module.name || '');
      const dims = `${formatDimension(slot.width_mm, unit)} × ${formatDimension(slot.height_mm, unit)} × ${formatDimension(slot.depth_mm, unit)}`;
      bar.innerHTML = `<strong>${nome}</strong> — ${dims}`;
      bar.style.display = 'block';
      return;
    }
  }
  if (projectSelectedRoomFace && projectSelectedRoomFace.kind === 'wall') {
    const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === projectSelectedRoomFace.wallIndex);
    if (wallGeo) {
      const heightMm = (wallGeo.ceilingMm > 0 ? wallGeo.ceilingMm : (roomSettings && roomSettings.ceiling_mm)) || 2600;
      const nome = I18n.t('project.wall_numbered', { n: projectSelectedRoomFace.wallIndex + 1 });
      const dims = `${formatDimension(Math.round(wallGeo.widthM * 1000), unit)} × ${formatDimension(heightMm, unit)}`;
      bar.innerHTML = `<strong>${nome}</strong> — ${dims}`;
      bar.style.display = 'block';
      return;
    }
  }
  if (projectSelectedRoomFace && projectSelectedRoomFace.kind === 'floor') {
    const rect = ViewerProjectEdit.getFloorRectM ? ViewerProjectEdit.getFloorRectM() : null;
    if (rect) {
      const wMm = Math.round((rect.x1 - rect.x0) * 1000);
      const dMm = Math.round((rect.z1 - rect.z0) * 1000);
      const nome = I18n.t('project.floor_room_label');
      bar.innerHTML = `<strong>${nome}</strong> — ${formatDimension(wMm, unit)} × ${formatDimension(dMm, unit)}`;
      bar.style.display = 'block';
      return;
    }
  }
  bar.style.display = 'none';
  bar.innerHTML = '';
}

// Converte um slot de parede em ILHA no chão (e vice-versa), preservando a
// posição atual como ponto de partida — usado pelo arraste livre do toque
// longo (iPad) e pelo soltar da biblioteca.
//
// Também é o ponto de DESCONEXÃO de um módulo-a-módulo (ver
// convertProjectSlotToModuleFace, "RODADA 2" abaixo): mover um módulo
// anexado de volta pro chão/parede à mão precisa soltar a referência velha,
// senão resolveModuleFaceAttachments ia reescrever a posição por cima do
// que a pessoa acabou de arrastar, no próximo render.
function convertProjectSlotToFloor(slot, xMm, zMm) {
  // Saindo de uma PAREDE: fica virado pro mesmo lado em que estava (15/11).
  // Antes o giro ficava com o que sobrou da última vez que foi ilha (ou 0):
  // tirar um módulo de uma parede lateral pro chão o virava — e, num grupo,
  // o bloco inteiro virava junto ("cada vez que clico ele vira os módulos").
  if (slot.placement !== 'floor' && typeof getProjectWallGeometry === 'function') {
    const wg = (getProjectWallGeometry() || []).find((w) => w.wallIndex === Number(slot.wall_index || 0));
    if (wg) slot.floor_rotation_deg = ((((wg.rotationY * 180) / Math.PI) % 360) + 360) % 360;
  }
  slot.placement = 'floor';
  slot.ocupacaoPainelId = null; // modo ocupação (02/12): foi pro chão, solta do painel
  slot.floor_x_mm = Number(xMm || 0);
  slot.floor_z_mm = Number(zMm || 0);
  slot.floor_height_mm = 0; // ilha apoia no chão
  // RODADA 19b (16/09) — Matt, ao vivo (2 prints): módulo aparece alinhado
  // no painel Reposicionar mas "jogado" bem alto/fora da sala na cena 3D de
  // verdade. Confirmou que acontece em QUALQUER lugar do ambiente, não só
  // perto de parede — descartou a hipótese de falta de clamp contra as
  // paredes (ver getSlotWorldFrame/RODADA 18 - a matemática de anexação em
  // si está correta). Causa real: esta função já reseta floor_height_mm pra
  // 0 (módulo passa a apoiar "do zero"), mas NUNCA resetava
  // slot.fineOffsetYMm (a subida FINA separada do ajuste fino/"Movimento",
  // ver RODADA 18) — se o módulo já tinha sido levantado com o ajuste fino
  // ANTES de ser conectado a outro módulo (ou de qualquer outra chamada
  // desta função — voltar da parede pro chão, redropar, reconectar em nova
  // face), essa subida antiga ficava "grudada" nele e o
  // buildProjectAssemblies (que soma floor_height_m + fineOffsetY_m pra
  // desenhar, ver linha ~3853) empilhava a elevação nova do encaixe (já
  // correta, RODADA 18) com essa sobra antiga — o filho aparecia bem mais
  // alto que o esperado, às vezes acima do teto/fora da sala visível,
  // mesmo com o painel Reposicionar (que só mexe em slide/normal/giro
  // relativos à face, nunca em fineOffsetYMm) mostrando tudo alinhado. FIX
  // cirúrgico: zera fineOffsetYMm aqui também, no MESMO lugar/motivo que já
  // zera floor_height_mm — "módulo passa a apoiar do zero" vale pros 2
  // campos de elevação, não só um.
  slot.fineOffsetYMm = 0;
  slot.z_order = 0;
  if (slot.floor_rotation_deg == null) slot.floor_rotation_deg = 0;
  slot.attached_to_slot_id = null;
  slot.attached_face = null;
  slot.attached_slide_right_mm = 0;
  slot.attached_slide_up_mm = 0;
  slot.attached_slide_normal_mm = 0; // ver RODADA 9 (12/09) em computeModuleFaceAttachmentTransform
  slot.attached_rotation_offset_deg = 0;
  slot.attached_free_position = false; // ver RODADA 7 (12/09) em computeModuleFaceAttachmentTransform
}

// ==========================================================================
// CONECTAR MÓDULO NA FACE DE OUTRO MÓDULO — "RODADA 2" (2026-09-11)
// ==========================================================================
// Pedido do Matt (depois da rodada 1, parede/piso): "agora colocar a tela
// amarela com clique direito entre modulos/obejetos tambem" — mesmo gesto
// (segurar o esquerdo num módulo, botão direito na face de OUTRO módulo)
// só que o alvo agora pode ser outro módulo, não só parede/piso. Decisões já
// fechadas com o Matt antes desta rodada (ver memória
// conectar_modulo_face_promob.md):
//   1. O botão direito SÓ muda de significado enquanto o esquerdo segura um
//      módulo (igual à rodada 1 — nada novo aqui).
//   2. Conectado a MÓDULO, o filho "segue o pai": se o pai (o módulo-alvo)
//      se move ou gira depois, o filho recalcula sozinho pra continuar
//      colado na mesma face dele — ver resolveModuleFaceAttachments, chamado
//      a cada renderProjectCanvas().
//   3. Trocar de face SEMPRE reseta pra uma posição de CANTO padrão (nunca
//      preserva posição relativa) — ver computeModuleFaceAttachmentTransform.
//
// ESCOPO desta 1ª entrega (combinado, não é regressão, é decisão): sem
// arrastar livremente DENTRO da face ainda (o filho sempre nasce no mesmo
// canto da face-alvo); o alvo tem que ser um módulo NÃO anexado ele mesmo
// (parede ou piso "de verdade") — encadear anexo-em-cima-de-anexo fica pra
// depois, evita ciclo e mundo-recursivo por enquanto. Nenhum dos dois limita
// o pedido de hoje: o Matt só pediu a tela amarela/conexão entre módulos.
//
// MODELO DE DADOS: o filho continua placement='floor' por baixo (reaproveita
// TODO o resto — preço, furação, layout, cutlist — de graça, mesma ideia já
// usada pela ilha comum), só ganha 2 campos novos, só em memória por
// enquanto (NÃO persistem ainda — serializeProjectSlots, portal-08/09, não
// os grava; PENDENTE se o Matt confirmar que quer isso salvo entre sessões):
//   attached_to_slot_id — id do slot ALVO (o "pai")
//   attached_face       — qual face DO ALVO (px/nx/py/ny/pz/nz, referencial
//                          LOCAL do alvo — ver "Convenção do group" acima de
//                          buildProjectAssemblies: X/Z centrados, Y do chão
//                          pro topo, frente = local +Z)
//
// GEOMETRIA: getSlotWorldFrame devolve a "pose" atual de um slot (origem do
// group em metros + ângulo Y) sem tocar na cena Three.js — funciona pra
// qualquer slot de parede OU de chão, calculado com a MESMA fórmula que
// renderFreeformWalls usa pra posicionar o group de verdade (origin +
// alongDir*alongOffset + intoDir*depthOffset pra parede; floor_x/z_mm direto
// pra ilha) — não pode divergir dali. computeModuleFaceAttachmentTransform
// faz a conta inversa: dado o alvo + a face + o tamanho do filho, onde o
// filho tem que nascer (canto padrão, encostado, nunca afundado na peça).
function getSlotWorldFrame(slot) {
  if (!slot) return null;
  const widthM = Number(slot.width_mm || 0) / 1000;
  const heightM = Number(slot.height_mm || 0) / 1000;
  const depthM = Number(slot.depth_mm || 0) / 1000;
  if (isFloorSlot(slot)) {
    return {
      ox: Number(slot.floor_x_mm || 0) / 1000,
      // RODADA 18 (12/09) - Matt, ao vivo: "quando coloco modulo 1 no
      // ambiente vou em ajuste fino na lateral direita e subo ele. o
      // segundo modulo ao conectar a ele nao respeita essa subida que eu
      // dei anteriormente. ele pega como se o modulo continuasse no chao."
      // Causa: ilha/piso tem uma subida FINA separada (fineOffsetYMm,
      // ajuste visual "3D de verdade" via botão Movimento/campo Posição no
      // ambiente — de propósito fora de floor_height_mm pra não virar
      // colisão real, ver comentário grande em nudgeProjectFloorSlot,
      // portal-06c) que buildProjectAssemblies/photoreal.js JÁ somam pra
      // desenhar o módulo (fineOffsetY_m = fineOffsetYMm/1000) - só esta
      // função (getSlotWorldFrame), fonte de verdade do motor de anexação
      // de face (resolveModuleFaceAttachments/handleProjectAttachedFaceMove),
      // não lia esse campo, então um módulo conectado a uma ilha/piso
      // levantado calculava a posição como se o alvo estivesse a 0. Fix
      // cirúrgico: soma fineOffsetYMm aqui também (mesma fórmula do
      // photoreal.js:1319) - NÃO mexe em floor_height_mm nem em nenhum
      // clamp/colisão do próprio módulo (nudgeProjectFloorSlot continua
      // igual), só faz o motor de anexação enxergar a posição visual real.
      oy: (Number(slot.floor_height_mm || 0) + Number(slot.fineOffsetYMm || 0)) / 1000,
      oz: Number(slot.floor_z_mm || 0) / 1000,
      rotY: (Number(slot.floor_rotation_deg || 0) * Math.PI) / 180,
      widthM, heightM, depthM
    };
  }
  const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === Number(slot.wall_index || 0));
  if (!wallGeo) return null;
  const alongOffsetM = Number(slot.x_mm || 0) / 1000 + widthM / 2;
  // z_order tratado como 0: no momento em que resolveModuleFaceAttachments
  // roda (topo de renderProjectCanvas), o forEach de clamp já zerou o
  // z_order de todo mundo (ver renderProjectCanvas, portal-06c) — mesma
  // convenção, não precisa reler daqui.
  // Recuo automático na frente de painel de parede (05/11) faz parte da pose
  // "encostada" — o fundo encosta na face do painel, não na parede.
  const depthOffsetM = depthM / 2 + projectSlotWallStandoffMm(slot) / 1000;
  return {
    ox: wallGeo.originX + wallGeo.alongDirX * alongOffsetM + wallGeo.intoDirX * depthOffsetM,
    oy: projectWallSlotYMm(slot) / 1000,
    oz: wallGeo.originZ + wallGeo.alongDirZ * alongOffsetM + wallGeo.intoDirZ * depthOffsetM,
    rotY: wallGeo.rotationY,
    widthM, heightM, depthM
  };
}

// Geometria (em METROS, mundo 3D) de UMA face do slot descrito por `frame`
// (ver getSlotWorldFrame) — centro, largura/altura do retângulo da face, e
// os 3 eixos (right/up/normal, todos unitários) que a orientam no mundo.
// Mesma convenção de eixo local usada em pickModuleFaceAt (viewer3d_
// composition.js): local +X = "right" do módulo, local +Z = frente, local
// +Y = de baixo (chão do módulo) pra cima.
function getModuleFaceGeometry(frame, faceKey) {
  if (!frame) return null;
  const cosR = Math.cos(frame.rotY), sinR = Math.sin(frame.rotY);
  const U = { x: cosR, y: 0, z: -sinR }; // direção-mundo do local +X
  const N = { x: sinR, y: 0, z: cosR };  // direção-mundo do local +Z (frente)
  const V = { x: 0, y: 1, z: 0 };
  const OG = { x: frame.ox, y: frame.oy, z: frame.oz };
  const hw = frame.widthM / 2, hd = frame.depthM / 2, H = frame.heightM;
  const add = (a, b, s) => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s });
  const neg = (v) => ({ x: -v.x, y: -v.y, z: -v.z });
  switch (faceKey) {
    case 'pz': return { width: frame.widthM, height: H, right: U, up: V, normal: N, center: add(add(OG, N, hd), V, H / 2) };
    case 'nz': return { width: frame.widthM, height: H, right: U, up: V, normal: neg(N), center: add(add(OG, N, -hd), V, H / 2) };
    case 'px': return { width: frame.depthM, height: H, right: N, up: V, normal: U, center: add(add(OG, U, hw), V, H / 2) };
    case 'nx': return { width: frame.depthM, height: H, right: N, up: V, normal: neg(U), center: add(add(OG, U, -hw), V, H / 2) };
    case 'py': return { width: frame.widthM, height: frame.depthM, right: U, up: N, normal: V, center: add(OG, V, H) };
    case 'ny': return { width: frame.widthM, height: frame.depthM, right: U, up: N, normal: neg(V), center: Object.assign({}, OG) };
    default: return null;
  }
}

// O canto de REFERÊNCIA da face (onde o filho nasce com deslize zero) —
// extraído à parte pra ser reaproveitado tanto por computeModuleFace
// AttachmentTransform (abaixo) quanto pelo arraste livre DENTRO da face
// (handleProjectAttachedFaceMove, "RODADA 3"), sem duplicar a conta.
function projectFaceCorner(g) {
  if (!g) return null;
  return {
    x: g.center.x - g.right.x * (g.width / 2) - g.up.x * (g.height / 2),
    y: g.center.y - g.right.y * (g.width / 2) - g.up.y * (g.height / 2),
    z: g.center.z - g.right.z * (g.width / 2) - g.up.z * (g.height / 2)
  };
}

// A conta inversa: dado o ALVO (targetFrame) + a FACE atingida + o tamanho
// do FILHO (childWidthMm/childHeightMm/childDepthMm), devolve onde o filho
// tem que nascer. Sem `slideRightM`/`slideUpM` (omitidos ou 0), é sempre um
// CANTO da face — decisão fechada com o Matt: trocar de face reseta a
// posição, nunca preserva relativo (ver convertProjectSlotToModuleFace).
// Com eles, desloca esse canto ao longo dos eixos da própria face (`right`/
// `up`, ver getModuleFaceGeometry) — é a base do arraste livre DENTRO da
// face (RODADA 3, 2026-09-11, ver handleProjectAttachedFaceMove). O
// deslize pedido é sempre CLAMPADO aqui dentro (nunca deixa o filho
// ultrapassar a borda da face — pedido do Matt: "os 2 eixos deve correr
// livre ate os limites desse modulo/objeto amarelo") e o valor REALMENTE
// aplicado (já clampado) volta em `slideRightM`/`slideUpM` no resultado —
// quem chama grava ESSE valor de volta no slot, nunca o pedido cru, pra
// nunca haver 2 contas de "até onde pode ir" (uma aqui, outra em quem
// chama) que arriscariam divergir. Sempre encostado (nunca afundado, nunca
// flutuando).
//
// `rotationOffsetDeg` (RODADA 4, 2026-09-11, ver openProjectReposicionarModal)
// gira o filho em torno do PRÓPRIO EIXO Y, mas SÓ tem efeito nas 2 faces
// HORIZONTAIS (py/ny, topo/fundo) — é aí que o normal da face É o eixo Y do
// mundo, então girar em volta dele mantém o filho perfeitamente encostado
// na face, exatamente a mesma física de "corner_module_rotation_y" (giro de
// canto já existente pra peça solta no chão). Nas 4 faces verticais
// (pz/nz/px/nx), o normal é HORIZONTAL — girar em volta de Y ali inclinaria
// o filho pra fora do plano da face (deixaria de ficar "encostado"), e este
// motor só sabe representar giro em Y (nunca inclinação/rolagem) — por isso
// o parâmetro é ignorado nessas 4 faces (devolvido como 0 no resultado, pra
// quem chama saber que não pegou) em vez de produzir uma peça flutuando/
// atravessando o alvo. Documentado, não bug — mesma natureza da limitação
// já registrada acima pro giro em py/ny sem deslize.
// `freePosition` (RODADA 7, 2026-09-12, correção pedida pelo Matt com prints
// REAIS do diálogo Reposicionar do Promob — X/Z/Y negativos/além do tamanho
// do próprio alvo, ex.: "Z: -914" pra empilhar um armário abaixo do outro,
// "X: -762" pra encostar um do LADO do outro, não só dentro dele): quando
// true, PULA o clamp 0..range abaixo — o deslize pode ser qualquer número,
// inclusive negativo ou maior que a face do alvo, exatamente como o campo
// numérico do Promob. Sem isso, o filho só conseguia se mover DENTRO do
// próprio contorno do alvo, nunca ao lado/acima/abaixo dele — Matt: "se eu
// quiser pocisionar o modulo a esquerda, eu deveria clicar na esquerda do
// modulo referencia e ele ir pra esquerda". `false` (padrão, comportamento
// de sempre) preserva o clamp pro gesto de arrastar DIRETO na face amarela
// na cena 3D (RODADA 3, handleProjectAttachedFaceMove) — aquele Matt
// explicitamente pediu limitado ("os 2 eixos deve correr livre ATE OS
// LIMITES desse modulo/objeto amarelo"), então as 2 físicas continuam
// coexistindo: qual delas vale por slot é o campo `slot.attached_free_
// position`, setado true só quando o slot chega pela tela Reposicionar
// (ver beginProjectReposicionarFromDrag) — ambos os pontos que recalculam
// a posição do MESMO slot (aqui e handleProjectAttachedFaceMove) leem esse
// campo, então um slot "livre" continua livre nos 2 lugares, e um slot
// "clampado" (RODADA 1/2, conectado com segurar-esquerdo+botão-direito na
// face) continua clampado nos 2 — nunca os dois comportamentos no mesmo slot.
// `slideNormalM` (RODADA 9, 2026-09-12, correção de fundo pedida pelo Matt:
// "beeem meia boca ainda, tela pequena for plan e frontal mostram a mesma
// coisa... preciso melhorar muito do que esta, abre uma tela identica a
// referencia que mandei" — as 2 views da RODADA 6/7/8 ficavam parecidas
// porque o modelo só tinha 2 graus de liberdade DE VERDADE (rightM/upM); o
// 3º eixo, a distância do filho até a própria face do alvo ao longo da
// NORMAL dela, era sempre fixa em 0 (sempre encostado/flush, nunca podia
// flutuar). O Promob de verdade tem 3 eixos independentes (X/Y/Z no diálogo
// Reposicionar dele) — este parâmetro é esse 3º eixo: desloca o filho ao
// longo de g.normal (a direção que sai da face do alvo pra fora, ver
// getModuleFaceGeometry). Com ele = 0 (freePosition=false SEMPRE força 0,
// ver `sn` abaixo), o comportamento é IDÊNTICO a antes desta rodada. Com
// freePosition=true, aceita qualquer valor (positivo afasta do alvo,
// negativo aproxima/atravessa) — exatamente o campo Z (faces verticais) ou Y
// (faces horizontais py/ny, onde a normal da face É o eixo vertical do
// mundo) do Promob. Ver renderProjectReposicionarModalContent pra como isso
// vira as 2 views SEMPRE totalmente interativas (nunca mais "flush hint"
// estático).
function computeModuleFaceAttachmentTransform(targetFrame, faceKey, childWidthMm, childHeightMm, childDepthMm, slideRightM, slideUpM, slideNormalM, rotationOffsetDeg, freePosition) {
  const g = getModuleFaceGeometry(targetFrame, faceKey);
  if (!g) return null;
  const corner = projectFaceCorner(g);
  const isHorizontal = (faceKey === 'py' || faceKey === 'ny');
  const rotOffsetRad = isHorizontal ? ((Number(rotationOffsetDeg) || 0) * Math.PI / 180) : 0;
  const childRotY = (isHorizontal ? targetFrame.rotY : Math.atan2(g.normal.x, g.normal.z)) + rotOffsetRad;
  const cosC = Math.cos(childRotY), sinC = Math.sin(childRotY);
  const Uc = { x: cosC, z: -sinC }; // direção-mundo do local +X do filho
  const Nc = { x: sinC, z: cosC };  // direção-mundo do local +Z do filho (frente = normal do alvo, exceto py/ny)
  const hwc = (Number(childWidthMm) || 0) / 2000;
  const hdc = (Number(childDepthMm) || 0) / 2000;
  const HC = (Number(childHeightMm) || 0) / 1000;
  // "Extensão ao longo de up" é a ALTURA do filho nas 4 faces verticais
  // (pz/nz/px/nx, onde up=V é o eixo mundo vertical) e a PROFUNDIDADE nas 2
  // horizontais (py/ny, onde up=N é horizontal) — mesma lógica que já
  // orienta Uc/Nc acima.
  const extentUpM = isHorizontal ? (Number(childDepthMm) || 0) / 1000 : HC;
  const rangeRightM = Math.max(0, g.width - (Number(childWidthMm) || 0) / 1000);
  const rangeUpM = Math.max(0, g.height - extentUpM);
  const sr = freePosition ? (Number(slideRightM) || 0) : clamp(Number(slideRightM) || 0, 0, rangeRightM);
  const su = freePosition ? (Number(slideUpM) || 0) : clamp(Number(slideUpM) || 0, 0, rangeUpM);
  // RODADA 9 — 3º eixo (ver comentário grande acima): só existe pra slot
  // livre; slot clampado (RODADA 1/2/3) nunca flutua da face, sn é sempre 0
  // não importa o que foi pedido, preservando 100% o comportamento de antes.
  const sn = freePosition ? (Number(slideNormalM) || 0) : 0;
  // BUG achado 2026-09-11 (relato do Matt: peça "vazando" pro lado errado
  // dentro da face amarela, "nao respeita limite das pecas") — nas faces
  // VERTICAIS, Uc (eixo local +X do filho, já girado pra ficar de frente pra
  // face) é PARALELO a g.right em 'pz'/'nx', mas ANTI-PARALELO em 'nz'/'px'
  // (mesmo módulo, únicas 2 faces onde a fórmula do giro (atan2) escolhe o
  // sentido oposto ao de g.right — conferido numericamente, não é intuição).
  // Resultado prático: nessas 2 faces, o filho SEMPRE nascia ultrapassando o
  // canto de referência por 1 largura inteira (metade "pra fora" do lado de
  // trás), e o deslize nunca alcançava a borda oposta de verdade — o range
  // clampado (0..rangeRightM) não correspondia ao range REAL da geometria
  // desenhada. Corrigido usando g.right (nunca Uc) pra empurrar a largura nas
  // 4 faces verticais — ali rotationOffsetDeg é sempre 0 (não gira, ver
  // comentário grande acima), então Uc é sempre fixo por face e não muda o
  // giro/renderização, só a base do deslize. Nas 2 faces HORIZONTAIS (py/ny)
  // mantém Uc mesmo (giro real ali, RODADA 4) — lá Uc==g.right quando
  // rotationOffsetDeg=0 (testado) e o pivô ao redor do canto quando gira é
  // comportamento intencional, já testado em test_face_rotation_offset.js.
  const widthAxis = isHorizontal ? Uc : g.right;
  // `+ g.normal.* * sn` é o único termo NOVO desta rodada — desloca o filho
  // pra fora/dentro da face ao longo da normal dela (0 = encostado, igual a
  // sempre). Ortogonal aos termos de sr/su (right/up), nunca interfere neles.
  const childX = corner.x + widthAxis.x * hwc + Nc.x * hdc + g.right.x * sr + g.up.x * su + g.normal.x * sn;
  const childZ = corner.z + widthAxis.z * hwc + Nc.z * hdc + g.right.z * sr + g.up.z * su + g.normal.z * sn;
  const childY = corner.y - (faceKey === 'ny' ? HC : 0) + g.right.y * sr + g.up.y * su + g.normal.y * sn;
  return {
    xMm: childX * 1000,
    zMm: childZ * 1000,
    floorHeightMm: childY * 1000,
    rotationDeg: ((childRotY * 180 / Math.PI) % 360 + 360) % 360,
    slideRightM: sr,
    slideUpM: su,
    slideNormalM: sn,
    // Devolve o que REALMENTE foi aplicado (0 nas 4 faces verticais, mesmo
    // que tenha sido pedido) — ver comentário grande acima. Quem chama grava
    // ESTE valor de volta no slot, nunca o pedido cru, mesmo motivo de
    // slideRightM/slideUpM.
    rotationOffsetDeg: isHorizontal ? (Number(rotationOffsetDeg) || 0) : 0
  };
}

// PEÇA CONECTADA QUE ESTICA (29/11, Matt: "quando quero esticar esse tampo
// pra esquerda e escolho a seta da esquerda, o painel estica na direita").
// A posição de quem está conectado na face de outro módulo é recalculada a
// cada render a partir do canto da face + deslize, e o deslize ficava preso
// entre 0 e (face − largura): tampo mais largo que os gabinetes = deslize 0 =
// sempre preso no canto esquerdo, então crescia pra direita. Aqui o deslize é
// recalculado pra reproduzir a posição que o esticar pediu (floor_x/z e
// altura já gravados no slot) e a peça passa a deslize livre — pode passar
// da borda do módulo de baixo, como um tampo com balanço.
function projectAnexadoSegueChao(slot) {
  if (!slot || slot.attached_to_slot_id == null || !slot.attached_face) return;
  const target = projectSlots.find((s) => s.id === slot.attached_to_slot_id);
  if (!target) return;
  const frame = getSlotWorldFrame(target);
  const g = frame ? getModuleFaceGeometry(frame, slot.attached_face) : null;
  if (!g) return;
  const res = computeModuleFaceAttachmentTransform(
    frame, slot.attached_face,
    Number(slot.width_mm || 0), Number(slot.height_mm || 0), Number(slot.depth_mm || 0),
    Number(slot.attached_slide_right_mm || 0) / 1000, Number(slot.attached_slide_up_mm || 0) / 1000,
    Number(slot.attached_slide_normal_mm || 0) / 1000, Number(slot.attached_rotation_offset_deg || 0), true);
  if (!res) return;
  const d = {
    x: Number(slot.floor_x_mm || 0) - res.xMm,
    y: Number(slot.floor_height_mm || 0) - res.floorHeightMm,
    z: Number(slot.floor_z_mm || 0) - res.zMm
  };
  const dot = (v) => d.x * v.x + d.y * v.y + d.z * v.z;
  slot.attached_slide_right_mm = Number(slot.attached_slide_right_mm || 0) + dot(g.right);
  slot.attached_slide_up_mm = Number(slot.attached_slide_up_mm || 0) + dot(g.up);
  slot.attached_slide_normal_mm = Number(slot.attached_slide_normal_mm || 0) + dot(g.normal);
  slot.attached_free_position = true;
}
(function () {
  // Todo esticar passa por updateProjectSlotDimension DEPOIS de gravar a
  // posição pedida (ilha: floor_x/z; seta de baixo: floor_height) — é o
  // ponto certo pra traduzir isso pro deslize da peça conectada.
  if (typeof updateProjectSlotDimension !== 'function') return;
  const orig = updateProjectSlotDimension;
  // eslint-disable-next-line no-global-assign
  updateProjectSlotDimension = function (slot, axis, mm) {
    if (slot && slot.attached_to_slot_id != null && typeof projectDrag3DState !== 'undefined'
      && projectDrag3DState && projectDrag3DState.dragMode === 'resize') {
      slot[axis + '_mm'] = projectSlotClampedDimensionMm(slot, axis, mm);
      projectAnexadoSegueChao(slot);
    }
    return orig.apply(this, arguments);
  };
})();

// Chamada no TOPO de renderProjectCanvas (ver portal-06c), antes de qualquer
// coisa ser desenhada: recalcula a posição de TODO módulo anexado a outro
// módulo, a partir da posição ATUAL do alvo — é o que faz o filho "seguir o
// pai" (decisão 2 do comentário grande acima) sem precisar de nenhum código
// extra no arraste do pai (ele arrasta normal, sem saber que tem filho
// pendurado nele; o filho é quem se recalcula, sempre, a cada render).
function resolveModuleFaceAttachments() {
  projectSlots.forEach((slot) => {
    if (!slot || slot.attached_to_slot_id == null) return;
    const target = projectSlots.find((s) => s.id === slot.attached_to_slot_id);
    // Alvo sumiu (excluído) ou virou ele mesmo um anexado (não deveria
    // acontecer — v1 nunca deixa escolher um alvo já anexado, ver
    // convertProjectSlotToModuleFace) — não mexe na posição, fica como
    // estava no último render válido em vez de sumir da tela.
    if (!target || target.attached_to_slot_id != null) return;
    const frame = getSlotWorldFrame(target);
    if (!frame) return;
    // RODADA 3 (2026-09-11) — "segue o pai" agora preserva o deslize
    // (attached_slide_right_mm/up_mm, ver handleProjectAttachedFaceMove):
    // arrastar o módulo ALVO não força o filho de volta pro canto, ele
    // continua na mesma posição RELATIVA dentro da face. Só reancorado no
    // canto (slide zerado) quando o filho é conectado pela 1ª vez ou troca
    // de face (ver convertProjectSlotToModuleFace).
    const result = computeModuleFaceAttachmentTransform(
      frame, slot.attached_face,
      Number(slot.width_mm || 0), Number(slot.height_mm || 0), Number(slot.depth_mm || 0),
      Number(slot.attached_slide_right_mm || 0) / 1000, Number(slot.attached_slide_up_mm || 0) / 1000,
      Number(slot.attached_slide_normal_mm || 0) / 1000, // RODADA 9 — 3º eixo, ver comentário grande na função
      Number(slot.attached_rotation_offset_deg || 0),
      !!slot.attached_free_position // RODADA 7 — ver comentário grande em computeModuleFaceAttachmentTransform
    );
    if (!result) return;
    slot.placement = 'floor';
    slot.floor_x_mm = result.xMm;
    slot.floor_z_mm = result.zMm;
    slot.floor_height_mm = result.floorHeightMm;
    slot.floor_rotation_deg = result.rotationDeg;
    // Regrava o deslize/giro JÁ CLAMPADOS (quando não-free) por
    // computeModuleFaceAttachmentTransform (nunca o valor cru que foi pedido
    // acima) — cobre o caso do alvo (ou o próprio filho) ter mudado de
    // tamanho e o deslize salvo não caber mais na face nova, ou o filho ter
    // sido reconectado numa face vertical com um giro salvo de quando estava
    // numa horizontal; sem isso o filho ficaria "preso" tentando voltar pra
    // um deslize/giro que não existe mais. Slot free (Reposicionar) volta
    // exatamente o que foi pedido, sem clamp nenhum — ver `freePosition`.
    slot.attached_slide_right_mm = result.slideRightM * 1000;
    slot.attached_slide_up_mm = result.slideUpM * 1000;
    slot.attached_slide_normal_mm = result.slideNormalM * 1000;
    slot.attached_rotation_offset_deg = result.rotationOffsetDeg;
    // modo ocupação (02/12): painel mexeu e levou o filho pro chão/parede -> prende
    if (slot.attached_via_ocupacao && typeof projectOcupacaoLimitarNoAmbiente === 'function') projectOcupacaoLimitarNoAmbiente(slot);
  });
}

// Conecta `slot` na face `faceKey` do módulo `targetSlotId` — chamada pelo
// botão direito (ver tentarConectarSlotArrastadoNaFace) quando o alvo é
// outro módulo em vez de parede/piso. Recusa alvo inválido (ele mesmo, ou um
// alvo que já está anexado em outra coisa — restrição de escopo desta 1ª
// entrega, ver comentário grande acima).
function convertProjectSlotToModuleFace(slot, targetSlotId, faceKey) {
  if (!slot || targetSlotId == null || !faceKey) return false;
  const target = projectSlots.find((s) => s.id === targetSlotId);
  if (!target || target.id === slot.id || target.attached_to_slot_id != null) return false;
  convertProjectSlotToFloor(slot, Number(slot.floor_x_mm || 0), Number(slot.floor_z_mm || 0));
  slot.attached_to_slot_id = targetSlotId;
  slot.attached_face = faceKey;
  resolveModuleFaceAttachments(); // posiciona já, sem esperar o próximo render pra não "piscar" no lugar velho
  return true;
}

// ==========================================================================
// REPOSICIONAR (arrastar com o botão direito de um módulo pro outro) — a tela
// inteira foi refeita no modelo do Promob em 2026-10-30 e mora agora em
// js/portal-32-reposicionar.js (beginProjectReposicionarFromDrag & cia.).
// A versão antiga (RODADAS 4–19, presa a uma FACE do alvo) ficou em
// _to_delete/portal-08-projetos-paredes.antes-reposicionar-2026-10-30.js.
// ==========================================================================

// ==========================================================================
// GIRAR O MÓDULO — Shift + arrastar (2026-08-12)
// ==========================================================================
// Pedido do Matt: "ao apertar shift ele rotacione sobre o proprio eixo, pode
// ser de 5 em 5 com imas a cada 90. e me informe quando esta rotacionando no
// canto inferior da tela visivel", valendo pra "todos conectados ao chao".
//
// Quem pode girar: módulo que ESTÁ NO CHÃO — a ilha (placement='floor') e o
// módulo de parede apoiado no piso. Um aéreo/suspenso não gira: ele está
// pendurado na parede e o giro não teria significado físico (nem lugar pra
// guardar: floor_rotation_deg é do referencial do piso).
//
// Módulo de parede que gira VIRA ILHA na hora — é a única representação que
// tem ângulo próprio. Ele nasce na posição de mundo onde já estava e com o
// ângulo da parede, então o primeiro frame do giro não "pula".
const PROJECT_ROTATE_STEP_DEG = 5;      // passo do giro
const PROJECT_ROTATE_SNAP_DEG = 7;      // ímã: a menos disso de um múltiplo de 90, cola
const PROJECT_ROTATE_DEG_PER_PX = 0.5;  // sensibilidade do arraste horizontal

function projectSlotCanRotate(slot) {
  if (!slot) return false;
  if (isFloorSlot(slot)) return true;
  return Number(slot.floor_height_mm || 0) <= 0;
}

// Ângulo cru -> passo de 5° com ímã nos múltiplos de 90°. Devolve o ângulo e
// se o ímã pegou (o aviso na tela muda de cor pra confirmar).
function quantizeProjectRotation(rawDeg) {
  const norm = ((rawDeg % 360) + 360) % 360;
  const noventa = Math.round(norm / 90) * 90;
  let diff = norm - noventa;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  if (Math.abs(diff) <= PROJECT_ROTATE_SNAP_DEG) {
    return { deg: ((noventa % 360) + 360) % 360, snapped: true };
  }
  const passo = Math.round(norm / PROJECT_ROTATE_STEP_DEG) * PROJECT_ROTATE_STEP_DEG;
  return { deg: ((passo % 360) + 360) % 360, snapped: false };
}

// RODADA 16 (2026-09-12) - giro pelas bolinhas do Reposicionar (tl/tr/br,
// ver wireProjectReposicionarView) - DIFERENTE do quantizeProjectRotation
// acima (que dá passo de 5°, feito pro gesto de Shift+arrastar a parede):
// aqui o giro fica TOTALMENTE livre/contínuo, só "gruda" (ímã) perto de um
// múltiplo de 90°, usando o mesmo limiar PROJECT_ROTATE_SNAP_DEG. Preserva
// o valor cru (não normaliza pra 0-360) quando não gruda, e quando gruda
// desloca só a diferença até o múltiplo mais próximo - assim o ângulo não
// "pula" de volta pro range 0-360 no meio de um giro de mais de uma volta.
function snapReposicionarRotationTo90(rawDeg) {
  const norm = ((rawDeg % 360) + 360) % 360;
  const noventa = Math.round(norm / 90) * 90;
  let diff = norm - noventa;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  if (Math.abs(diff) <= PROJECT_ROTATE_SNAP_DEG) {
    return rawDeg - diff;
  }
  return rawDeg;
}

function showProjectRotateHud(deg, snapped) {
  const el = document.getElementById('po-proj-rotate-hud');
  if (!el) return;
  el.textContent = I18n.t('project.rotating_badge', { deg: Math.round(deg) })
    + (snapped ? ' ·' : '');
  el.classList.toggle('snapped', !!snapped);
  el.style.display = 'block';
}
function hideProjectRotateHud() {
  const el = document.getElementById('po-proj-rotate-hud');
  if (el) el.style.display = 'none';
}

// Solta o módulo da parede mantendo EXATAMENTE onde ele está na cena: a
// posição de mundo vem do Group que renderFreeformWalls já posicionou (não
// recalculada aqui — seria repetir a fórmula de origin/alongDir/intoDir e
// arriscar divergir), e o ângulo inicial é o da parede em que ele estava.
function detachProjectSlotFromWallForRotation(slot, group) {
  const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === Number(slot.wall_index || 0));
  const xMm = group ? group.position.x * 1000 : Number(slot.floor_x_mm || 0);
  const zMm = group ? group.position.z * 1000 : Number(slot.floor_z_mm || 0);
  const anguloParedeDeg = wallGeo ? (wallGeo.rotationY * 180) / Math.PI : 0;
  convertProjectSlotToFloor(slot, xMm, zMm);
  slot.floor_rotation_deg = ((anguloParedeDeg % 360) + 360) % 360;
  return slot.floor_rotation_deg;
}

// ==========================================================================
// CO-ARRASTAR O GRUPO — mover junto (2026-09-03, ver comentário grande em
// portal-06b, seção "GRUPO DE MÓDULOS")
// ==========================================================================
// Mesmo padrão de "preview barato + commit no soltar" que o módulo agarrado
// já usa (ver o comentário grande sobre não reconstruir a cena a cada
// pointermove): os OUTROS membros do grupo só têm o Group do Three.js
// deslocado ao vivo (applyProjectGroupCoDragPreview); a posição de verdade
// (x_mm/floor_x_mm/floor_z_mm) só é gravada em commitProjectGroupCoDrag, no
// pointerup — daí a única renderProjectCanvas() do gesto inteiro.
// GRUPO = OBJETO ÚNICO (15/11, Matt: "quando eu troco de posição ou de
// parede um grupo ele desconfigura" / "depois de grupo ele deve funcionar
// exatamente como um único objeto"). Antes cada membro andava pelo delta
// projetado na PRÓPRIA parede e era clampado sozinho — trocar o principal de
// parede deixava os outros pra trás, e o clamp individual desalinhava. Agora
// é uma transformação RÍGIDA (translação + giro + altura) tirada do módulo
// agarrado: cada membro mantém exatamente a posição/ângulo relativos a ele.
// No soltar, membro cujo ângulo novo bate com uma parede e que fica colado
// nela vira módulo daquela parede; senão vira ilha com o giro certo. Depois,
// UM deslocamento só pro bloco caber na parede (nunca clamp por membro).
// POSE de um módulo no mundo, do jeito que ele é DESENHADO: centro (com o
// recuo de painel e o afastamento fino da parede), ângulo e altura da base
// (floor_height + ajuste fino). É a única "régua" do grupo (4ª rodada, 15/11).
function projectGroupBox(slot) {
  const b = projectSlotWorldBox3D(slot);
  if (!b) return null;
  const fz = isFloorSlot(slot) ? 0 : Number(slot.fineOffsetZMm || 0);
  return {
    cx: b.cx - Math.sin(b.angleRad) * fz,
    cz: b.cz + Math.cos(b.angleRad) * fz,
    ang: b.angleRad,
    y: Number(slot.floor_height_mm || 0) + Number(slot.fineOffsetYMm || 0)
  };
}
function beginProjectGroupCoDrag(state, primarySlot) {
  state.groupCoDrag = null;
  if (!state || !primarySlot || typeof projectActiveGroupSelectionIds !== 'function') return;
  let ids = projectActiveGroupSelectionIds(primarySlot);
  if ((!ids || ids.size < 2) && primarySlot.group_id && !(window.LegnoComp && window.LegnoComp.dentro(primarySlot))) {
    ids = new Set(projectSlots.filter((s) => s.group_id === primarySlot.group_id).map((s) => s.id));
  }
  if (!ids || ids.size < 2) return;
  // Principal ANEXADO a um módulo do próprio grupo: solta (senão cada render
  // recalcula a posição dele pelo "pai" e o bloco anda sozinho).
  if (primarySlot.attached_to_slot_id != null && ids.has(primarySlot.attached_to_slot_id)) {
    primarySlot.attached_to_slot_id = null;
    primarySlot.attached_face = null;
  }
  const startBox = projectGroupBox(primarySlot);
  if (!startBox) return;
  state.groupStart = startBox;
  state.groupStartWall = isFloorSlot(primarySlot) ? null : Number(primarySlot.wall_index || 0);
  state.groupStartWorldXMm = startBox.cx;
  state.groupStartWorldZMm = startBox.cz;
  const pg = ViewerProjectEdit.findGroupBySlotId(primarySlot.id);
  state.groupStartObj = pg ? { x: pg.position.x, y: pg.position.y, z: pg.position.z, ry: pg.rotation.y } : null;
  const members = [];
  ids.forEach((id) => {
    if (id === primarySlot.id) return;
    const m = projectSlots.find((s) => s.id === id);
    if (!m) return;
    const box = projectGroupBox(m);
    if (!box) return;
    const g = ViewerProjectEdit.findGroupBySlotId(m.id);
    members.push({
      id: m.id,
      box,
      startWorldXMm: box.cx,
      startWorldZMm: box.cz,
      startXMm: Number(m.x_mm || 0),
      startFloorH: Number(m.floor_height_mm || 0),
      startWall: isFloorSlot(m) ? null : Number(m.wall_index || 0),
      fineZ: isFloorSlot(m) ? 0 : Number(m.fineOffsetZMm || 0),
      obj: g ? { x: g.position.x, y: g.position.y, z: g.position.z, ry: g.rotation.y } : null,
      group: g
    });
  });
  if (members.length) state.groupCoDrag = members;
}

// Depois de uma renderProjectCanvas() NO MEIO do arraste: reata as
// referências dos Groups sem recalcular nada.
function refreshProjectGroupCoDragRefs(state) {
  if (!state || !state.groupCoDrag) return;
  state.groupCoDrag.forEach((m) => { m.group = ViewerProjectEdit.findGroupBySlotId(m.id); });
}

// Prévia a cada pointermove: mesma transformação rígida do Group do
// principal (posição + giro em Y + altura) aplicada nos Groups dos outros.
function applyProjectGroupCoDragPreview(state) {
  if (!state || !state.groupCoDrag || !state.groupCoDrag.length || !state.group) return;
  const p0 = state.groupStartObj;
  if (!p0) return;
  const p1 = state.group.position;
  const d = state.group.rotation.y - p0.ry;
  const c = Math.cos(d), sn = Math.sin(d);
  const dy = p1.y - p0.y;
  state.groupCoDrag.forEach((m) => {
    if (!m.group || !m.obj) return;
    const rx = m.obj.x - p0.x, rz = m.obj.z - p0.z;
    // three.js: rotation.y leva local (x,z) pra (x·cos + z·sen, −x·sen + z·cos)
    m.group.position.x = p1.x + rx * c + rz * sn;
    m.group.position.z = p1.z - rx * sn + rz * c;
    m.group.position.y = m.obj.y + dy;
    m.group.rotation.y = m.obj.ry + d;
  });
}

// Ângulo igual (mod 2π) dentro da tolerância.
function projectAngleClose(a, b, tolRad) {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d) <= tolRad;
}

// COMMIT DO GRUPO (4ª rodada, 15/11 — Matt: "depois de umas mexidas ele
// começa e não para mais de bagunçar, cada clique bagunça mais"). Regras,
// todas pensadas pra NÃO acumular erro de um arraste pro outro:
//   1. Cada membro recebe a pose dele de ANTES do arraste levada pela mesma
//      transformação rígida do principal (posição + giro + altura). A pose
//      nova é gravada ABSOLUTA (nunca "+= delta" em cima do que já estava).
//   2. Altura: o bloco sobe/desce junto. Se alguém fosse pra baixo do chão,
//      o BLOCO INTEIRO sobe (principal incluído) — nunca um membro sozinho.
//   3. Parede ou chão: o membro vira módulo de parede quando a pose nova fica
//      de costas pra uma parede (mesmo ângulo) e encostada nela — folga de
//      200 mm na parede do principal (encaixa junto), 45 mm nas outras e só
//      se couber no comprimento. Senão vira ilha na pose exata. Nada de
//      convertProjectSlotToFloor (ele zera altura/ajuste).
//   4. Anexos módulo-a-módulo dos membros são soltos (um anexo reescreve a
//      posição a cada render e o bloco "andava sozinho").
//   5. Um deslocamento só pro bloco caber na parede do principal.
function commitProjectGroupCoDrag(state, primarySlot) {
  if (!state || !state.groupCoDrag || !state.groupCoDrag.length || !primarySlot) return;
  const p0 = state.groupStart;
  const p1 = projectGroupBox(primarySlot);
  if (!p0 || !p1) return;
  const dAng = p1.ang - p0.ang;
  const dy = p1.y - p0.y;
  const moved = Math.abs(p1.cx - p0.cx) > 0.01 || Math.abs(p1.cz - p0.cz) > 0.01
    || Math.abs(dAng) > 1e-6 || Math.abs(dy) > 0.01;
  if (!moved) return;
  // (2) ninguém abaixo do chão: sobe o bloco inteiro
  const minNovo = Math.min(p1.y, ...state.groupCoDrag.map((m) => m.box.y + dy));
  const sobe = minNovo < 0 ? -minNovo : 0;
  if (sobe) primarySlot.floor_height_mm = Number(primarySlot.floor_height_mm || 0) + sobe;
  const dyEf = dy + sobe;
  const c = Math.cos(dAng), sn = Math.sin(dAng);
  const walls = getProjectWallGeometry() || [];
  const paredeDoPrincipal = isFloorSlot(primarySlot) ? null : Number(primarySlot.wall_index || 0);
  const TOL_ANG = (3 * Math.PI) / 180;
  const soltaAnexo = (s) => {
    s.attached_to_slot_id = null; s.attached_face = null;
    s.attached_slide_right_mm = 0; s.attached_slide_up_mm = 0; s.attached_slide_normal_mm = 0;
    s.attached_rotation_offset_deg = 0; s.attached_free_position = false;
  };
  state.groupCoDrag.forEach((m) => {
    const member = projectSlots.find((s) => s.id === m.id);
    if (!member) return;
    const rx = m.box.cx - p0.cx, rz = m.box.cz - p0.cz;
    const ncx = p1.cx + rx * c - rz * sn;
    const ncz = p1.cz + rx * sn + rz * c;
    const nAng = m.box.ang + dAng;
    const wMm = Number(member.width_mm || 0), dMm = Number(member.depth_mm || 0);
    // (1)+(2) altura absoluta
    let fh = m.startFloorH + dyEf;
    if (fh < 0) { member.fineOffsetYMm = Math.max(0, Number(member.fineOffsetYMm || 0) + fh); fh = 0; }
    member.floor_height_mm = fh;
    soltaAnexo(member);
    // (3) parede ou chão
    let alvo = null, melhor = Infinity;
    walls.forEach((w) => {
      if (w.oculta) return;
      if (!projectAngleClose(Math.atan2(w.alongDirZ, w.alongDirX), nAng, TOL_ANG)) return;
      const vx = ncx - w.originX * 1000, vz = ncz - w.originZ * 1000;
      const into = vx * w.intoDirX + vz * w.intoDirZ;
      const along = vx * w.alongDirX + vz * w.alongDirZ;
      const desvio = Math.abs(into - dMm / 2 - m.fineZ);
      const daPrincipal = w.wallIndex === paredeDoPrincipal;
      if (desvio > (daPrincipal ? 200 : 45) || desvio >= melhor) return;
      const x = along - wMm / 2;
      if (!daPrincipal && (x < -1 || x + wMm > (Number(w.widthM) || 0) * 1000 + 1)) return;
      melhor = desvio;
      alvo = { w, x };
    });
    if (alvo) {
      member.placement = 'wall';
      member.wall_index = alvo.w.wallIndex;
      member.x_mm = alvo.x;
      if (m.startWall == null) member.fineOffsetZMm = 0;
    } else {
      member.placement = 'floor';
      member.floor_x_mm = ncx;
      member.floor_z_mm = ncz;
      member.floor_rotation_deg = ((((-nAng * 180) / Math.PI) % 360) + 360) % 360;
      member.z_order = 0;
      if (m.startWall != null) member.fineOffsetZMm = 0; // já está dentro da pose
    }
  });
  // (5) encaixe do BLOCO na parede do principal
  if (paredeDoPrincipal != null) {
    const ids = new Set(state.groupCoDrag.map((m) => m.id));
    const naParede = projectSlots.filter((s) => (s.id === primarySlot.id || ids.has(s.id))
      && !isFloorSlot(s) && Number(s.wall_index || 0) === paredeDoPrincipal);
    let lo = -Infinity, hi = Infinity;
    naParede.forEach((s) => {
      const b = projectWallSlotXBoundsMm(s);
      const x = Number(s.x_mm || 0);
      lo = Math.max(lo, b.min - x);
      hi = Math.min(hi, b.max - x);
    });
    let shift = 0;
    if (lo <= hi) { if (lo > 0) shift = lo; else if (hi < 0) shift = hi; } // bloco maior que a parede: não mexe
    if (shift) {
      naParede.forEach((s) => { s.x_mm = Number(s.x_mm || 0) + shift; });
      // ilhas do grupo acompanham o mesmo empurrão
      const w = walls.find((x) => x.wallIndex === paredeDoPrincipal);
      if (w) projectSlots.forEach((s) => {
        if (ids.has(s.id) && isFloorSlot(s)) { s.floor_x_mm += w.alongDirX * shift; s.floor_z_mm += w.alongDirZ * shift; }
      });
    }
  }
}

function convertProjectSlotToWall(slot, wallIndex, xMm, floorHeightMm) {
  slot.placement = 'wall';
  slot.wall_index = Number(wallIndex || 0);
  slot.x_mm = Number(xMm || 0);
  slot.floor_height_mm = Math.max(0, Number(floorHeightMm || 0));
  // Solta de um eventual anexo-em-módulo (ver convertProjectSlotToFloor,
  // mesmo motivo: voltar pra parede à mão precisa parar de seguir o pai).
  slot.attached_to_slot_id = null;
  slot.attached_face = null;
  slot.attached_slide_right_mm = 0;
  slot.attached_slide_up_mm = 0;
  slot.attached_rotation_offset_deg = 0;
  clampProjectSlotPosition(slot);
  resolveProjectSlotDepth(slot, projectSlotsSameWallExcluding(slot));
}

// Anexa os listeners de arrastar no <canvas> real do Three.js (uma única
// vez — checa domEl.dataset.legnoDragAttached porque renderProjectCanvasFrontCorner
// roda de novo a cada renderProjectCanvas(), mas o <canvas>/renderer da
// instância é reaproveitado entre renders, ver "if (renderer) return" em
// init() no viewer3d_composition.js — anexar nesta função de novo a cada
// render duplicaria o listener).
// Centro de um módulo (mundo 3D, em metros) projetado pra coordenada de tela
// — mesma fórmula de cx/cz que beginProjectGroupCoDrag já usa pra
// co-arrastar o grupo, só que aqui só precisamos do PONTO (não da caixa
// inteira) pra testar contra a janela de seleção.
function projectSlotScreenCenter(slot) {
  if (!ViewerProjectEdit || !ViewerProjectEdit.worldToClient) return null;
  const box = (typeof projectSlotWorldBox3D === 'function') ? projectSlotWorldBox3D(slot) : null;
  if (!box) return null;
  return ViewerProjectEdit.worldToClient({
    x: box.cx / 1000,
    y: ((box.yMin + box.yMax) / 2) / 1000,
    z: box.cz / 1000
  });
}

function showProjectMarqueeBox(x0, y0, x1, y1) {
  const el = document.getElementById('po-proj-marquee-box');
  if (!el) return;
  el.style.left = Math.round(Math.min(x0, x1)) + 'px';
  el.style.top = Math.round(Math.min(y0, y1)) + 'px';
  el.style.width = Math.round(Math.abs(x1 - x0)) + 'px';
  el.style.height = Math.round(Math.abs(y1 - y0)) + 'px';
  el.style.display = 'block';
}
function hideProjectMarqueeBox() {
  const el = document.getElementById('po-proj-marquee-box');
  if (el) el.style.display = 'none';
}

function attachProject3DEditDrag() {
  // Link público de visualização 3D (view3d, 02/09) — visitante sem conta
  // reaproveita esta MESMA Vista de Canto (bootView3DGuestView, ver
  // portal-09-projetos-final.js), então este é o ÚNICO lugar que precisa
  // travar: é a função inteira que liga clique/selecionar/arrastar/
  // redimensionar módulo nela. Sem isso o resto (rotacionar/zoom via
  // OrbitControls nativo) continua funcionando igual — não é o que este
  // guard bloqueia.
  if (window.PO_VIEW3D_READONLY) return;
  if (!ViewerProjectEdit) return;
  const domEl = ViewerProjectEdit.getDomElement && ViewerProjectEdit.getDomElement();
  if (!domEl || domEl.dataset.legnoDragAttached === '1') return;
  domEl.dataset.legnoDragAttached = '1';

  // Timer do "segurar pra arrastar" no toque (ver PROJECT_TOUCH_HOLD_MS).
  let hold3DTimer = null;
  const clearHold3DTimer = () => { if (hold3DTimer) { clearTimeout(hold3DTimer); hold3DTimer = null; } };

  // Duplo toque no AMBIENTE (2026-08-08, iPad): "duplo clica na parede ele
  // mostra a parede de frente. duplo clique no chao mostra vista de cima".
  // Detectado na mão (dois pointerup rápidos e próximos) em vez de usar
  // 'dblclick', que no iOS só dispara de forma confiável com mouse/trackpad.
  let lastRoomTap = null;
  // 400ms: mesma janela do duplo clique na SETA e no MÓDULO (ver
  // ARROW_DOUBLE_TAP_MS). Eram 320 aqui, mais apertado que o padrão do
  // sistema (~500ms) — dois cliques que a pessoa deu como duplo às vezes
  // contavam como dois simples e a câmera não focava.
  const ROOM_DOUBLE_TAP_MS = 400;
  const ROOM_DOUBLE_TAP_PX = 30;

  // Último toque numa SETA de redimensionamento — duplo clique na mesma seta
  // estica o módulo até encostar no vizinho (2026-08-08, ver
  // stretchProjectSlotToCollision). Janela um pouco mais larga que a do duplo
  // toque no ambiente: aqui o alvo é pequeno e a 2ª batida costuma demorar
  // mais a acertar.
  let lastArrowTap = null;
  const ARROW_DOUBLE_TAP_MS = 400;
  // Duplo clique no MÓDULO (2026-08-13) — enquadra ele de frente. Mesma janela
  // de tempo do duplo clique na seta.
  let lastModuleTap = null;

  // JANELA DE SELEÇÃO (Shift+arrastar em área vazia, 2026-09-04) — ver
  // comentário grande em showProjectMarqueeBox/projectSlotScreenCenter, no
  // topo do arquivo. Vive aqui (closure) porque só o pointerdown/pointermove/
  // endDrag3D DESTA função mexem nela.
  let projectMarqueeState = null;

  // "Segurar" em cima de um módulo — o significado do gesto MUDOU no toque
  // (pedido do usuário 2026-08-08): "IPAD - clique longo, (tira a opcao de
  // mostrar preferencias) ele pode ser arrastado de uma parede pra outra ou
  // pro chao". Então:
  //   · TOQUE: segurar arma o ARRASTE LIVRE (freeMode) — o módulo passa a
  //     poder atravessar pra outra parede ou pro chão enquanto o dedo anda.
  //     As propriedades saíram daqui de propósito; quem quer editar dá um
  //     toque curto (seleciona) e usa o painel da direita.
  //   · MOUSE: continua abrindo as PROPRIEDADES, exatamente como antes — o
  //     pedido era explicitamente sobre o iPad, e no mouse arrastar já é
  //     imediato (não precisa de gesto pra "armar" nada).
  const startProject3DHoldGesture = (slot, isTouch) => {
    clearHold3DTimer();
    hold3DTimer = setTimeout(() => {
      hold3DTimer = null;
      const st = projectDrag3DState;
      if (!st || st.slotId !== slot.id || st.moved) return;
      // MOUSE com a opção "arraste livre" (Atalhos › Mouse, 01/11, Matt:
      // "igual à do iPad, segurar o módulo e jogar na parede"): faz o mesmo
      // que o toque longo. Padrão continua abrindo as Propriedades.
      const mouseLivre = !isTouch && typeof atalhoHoldMouse === 'function' && atalhoHoldMouse() === 'free';
      if (isTouch || mouseLivre) {
        st.armed = true;
        st.freeMode = true;
        if (mouseLivre) domEl.style.cursor = 'grabbing';
        // Contorno vermelho já está aceso; o "engatou" fica evidente porque a
        // partir daqui o módulo acompanha o dedo.
        if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* ok */ } }
        return;
      }
      // 29/11, Matt: segurar com o mouse NÃO abre mais as Propriedades
      // (abria sem querer). Sem "arraste livre", segurar parado não faz nada.
      return;
    }, PROJECT_HOLD_MENU_MS);
  };

  domEl.addEventListener('pointerdown', (ev) => {
    // MODO CÂMERA ligado (toque, iPad): o dedo é só da câmera — nenhum
    // módulo é selecionado, arrastado ou esticado enquanto isso. Ver
    // setProjectCameraMode.
    if (projectCameraModeOn && ev.pointerType === 'touch') return;

    // ====================================================================
    // SÓ BOTÃO ESQUERDO — E ESTA CHECAGEM É A PRIMEIRA DE TODAS
    // ====================================================================
    // Ela existia, mas LÁ EMBAIXO, depois do teste das setas. Resultado: um
    // clique com o BOTÃO DO MEIO em cima de uma seta entrava no ramo da seta,
    // criava o arraste de resize e saía com return — tudo isso enquanto o
    // OrbitControls, que usa o mesmo botão do meio, girava a câmera. Os dois
    // gestos rodavam juntos: "cliquei com o scroll, rotacionou, selecionou
    // módulo, moveu módulo e esticou módulo. perdi o controle total".
    //
    // Botão do meio = girar câmera. Botão direito = pan. Nenhum dos dois pode
    // tocar em módulo, seta ou seleção. No toque e na caneta, ev.button é 0,
    // então nada muda pro iPad.
    if (ev.button !== 0) return;

    // AGARRAR UM PONTO OU A LINHA DE UMA MEDIÇÃO JÁ FEITA (2026-09-07,
    // 4ª rodada) — Matt: "coloquei a regua de 79 1/16 sem querer e quero
    // deletar, nao consigo selecionar ela e deletar". Antes isso só rodava
    // com a régua LIGADA (projectRulerModeOn), mas a medição fica desenhada
    // na tela mesmo depois de desligar a régua (é assim de propósito —
    // "essa informacao fica no desenho") — então desligar a ferramenta
    // deixava uma medição indesejada PRESA na tela, sem jeito de selecionar
    // e apagar. Agora isso roda SEMPRE que existir alguma medição/ponto
    // pendente, independente do modo — só CRIAR ponto novo (mais abaixo)
    // continua exigindo a régua ligada.
    if (projectRulerMeasurements.length || projectRulerPendingPoint) {
      const pontoReguaExistente = (typeof findProjectRulerPointNear === 'function')
        ? findProjectRulerPointNear(ev.clientX, ev.clientY)
        : null;
      if (pontoReguaExistente) {
        ev.preventDefault();
        try { domEl.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
        beginProjectRulerPointDrag(pontoReguaExistente);
        return;
      }
      const linhaReguaExistente = (typeof findProjectRulerLineNear === 'function')
        ? findProjectRulerLineNear(ev.clientX, ev.clientY)
        : null;
      if (linhaReguaExistente != null) {
        ev.preventDefault();
        try { domEl.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
        beginProjectRulerOffsetDrag(linhaReguaExistente, ev.clientX, ev.clientY);
        return;
      }
    }

    // FERRAMENTA DE MEDIR — RÉGUA MANUAL (2026-09-07, novo recurso, Matt:
    // "quando clico eu clico nela, eu vou ate um ponto de intersecao das
    // arestas clico nesse ponto e procuro o proximo ponto"). Igual ao modo
    // câmera acima: enquanto ligado, o clique NUNCA seleciona/arrasta
    // módulo — só marca ponto de medição (ver handleProjectRulerClick,
    // portal-06c-projetos-canvas-3d-acoes.js). CRIAR ponto novo continua
    // exigindo o modo ligado (diferente do bloco acima, que já lidou com
    // pontos/linhas de medições EXISTENTES antes de chegar aqui).
    if (projectRulerModeOn) {
      ev.preventDefault();
      handleProjectRulerClick(ev.clientX, ev.clientY);
      return;
    }

    // CTRL/CMD+CLIQUE = SELEÇÃO MÚLTIPLA, NÃO ARRASTE (2026-09-03, Matt:
    // "quero poder agrupar varios modulos, apertar control e ir clicando").
    // Só marcação — nunca inicia giro, esticar ou mover, e nunca mexe no
    // painel de config da direita (esse continua sendo o último clique
    // SIMPLES, ver selectProjectSlot/toggleProjectMultiSelect em
    // portal-06b). Sai com return antes de qualquer outro ramo (setas,
    // giro, ilha, parede) — Ctrl+clique nunca é o começo de mais nada.
    if (ev.ctrlKey || ev.metaKey) {
      const hitCtrl = ViewerProjectEdit.pickAssemblyAtSticky
        ? ViewerProjectEdit.pickAssemblyAtSticky(ev.clientX, ev.clientY, projectActiveWallIndex, selectedProjectSlotId, 0)
        : null;
      if (hitCtrl && hitCtrl.slotId != null && typeof toggleProjectMultiSelect === 'function') {
        ev.preventDefault();
        toggleProjectMultiSelect(hitCtrl.slotId);
      }
      return;
    }

    // As SETAS de redimensionamento (toque) ficam desenhadas POR CIMA de
    // tudo, então precisam ser testadas ANTES do módulo — senão o raycaster
    // do módulo venceria e a seta nunca seria agarrada. Ver
    // refreshProject3DResizeArrows/setResizeArrows.
    const arrowHit = ViewerProjectEdit.pickResizeArrowAt
      ? ViewerProjectEdit.pickResizeArrowAt(ev.clientX, ev.clientY)
      : null;
    // SETA DA PEÇA selecionada por duplo clique (2026-10-02) — estica só a
    // peça (ver startProjectPieceDrag, portal-06c).
    if (arrowHit && String(arrowHit.axis).indexOf('piece-') === 0
      && typeof projectSelectedPiece !== 'undefined' && projectSelectedPiece) {
      ev.preventDefault();
      clearHold3DTimer();
      projectDrag3DState = null;
      startProjectPieceDrag(ev, domEl, 'resize', arrowHit.axis);
      return;
    }
    // SETA DA PORTA do canto 45° (2026-11-15) — muda só o corte do canto
    // (ver startProjectCanto45Drag, portal-06c).
    if (arrowHit && arrowHit.axis === 'canto45-porta' && selectedProjectSlotId != null
      && typeof startProjectCanto45Drag === 'function') {
      const slot45 = projectSlots.find((s) => s.id === selectedProjectSlotId);
      ev.preventDefault();
      clearHold3DTimer();
      projectDrag3DState = null;
      if (slot45) startProjectCanto45Drag(ev, domEl, slot45);
      return;
    }
    if (arrowHit && selectedProjectSlotId != null) {
      const arrowSlot = projectSlots.find((s) => s.id === selectedProjectSlotId);
      if (arrowSlot) {
        ev.preventDefault();
        // DUPLO clique/toque na MESMA seta: estica até encostar no vizinho
        // (2026-08-08 — ver stretchProjectSlotToCollision). Detectado aqui no
        // pointerdown, e não por um listener 'dblclick', porque o dblclick não
        // é confiável em toque no iOS e porque precisamos saber QUAL seta foi
        // atingida (informação que só o raycaster tem).
        const nowArrow = Date.now();
        if (lastArrowTap && lastArrowTap.axis === arrowHit.axis
          && lastArrowTap.slotId === arrowSlot.id
          && nowArrow - lastArrowTap.t <= ARROW_DOUBLE_TAP_MS) {
          lastArrowTap = null;
          projectDrag3DState = null;
          clearHold3DTimer();
          stretchProjectSlotToCollision(arrowSlot, arrowHit.axis);
          return;
        }
        lastArrowTap = { t: nowArrow, axis: arrowHit.axis, slotId: arrowSlot.id };
        // ACENDE A SETA AGARRADA (2026-08-13, iPad). No mouse quem avisa é o
        // hover; no dedo não existe hover — a seta só acendia depois, ou nunca.
        // Sem isso o gesto começa às cegas: "arrasta sem seta marcada". Acender
        // no pointerdown mostra, no instante do toque, exatamente qual eixo foi
        // pego. Ela apaga no fim do arraste (endDrag3D -> refreshProject3DResizeArrows).
        if (ViewerProjectEdit.highlightResizeArrow) ViewerProjectEdit.highlightResizeArrow(arrowHit.axis);
        try { domEl.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
        projectDrag3DState = {
          pointerId: ev.pointerId,
          slotId: arrowSlot.id,
          group: ViewerProjectEdit.findGroupBySlotId(arrowSlot.id),
          isTouch: ev.pointerType === 'touch',
          armed: true,
          moved: false,
          viaArrow: true,
          dragMode: 'resize',
          resizeAxis: arrowHit.axis,
          // Agarrando a SETA (não a borda), não existe offset de agarre: a
          // borda segue direto o ponteiro.
          grabOffsetEdgeMm: 0,
          startXMm: Number(arrowSlot.x_mm || 0),
          startWidthMm: Number(arrowSlot.width_mm || 0),
          // Ilha no chão (2026-09-02): pra ancorar a borda OPOSTA à seta
          // agarrada (ver handleProject3DResizeMove) precisamos do centro e
          // da profundidade no INÍCIO do arraste — width_mm/x_mm acima já
          // servem pro módulo de parede, mas a ilha usa floor_x_mm/floor_z_mm
          // como centro e tem profundidade própria (depth_mm) que também
          // pode ser esticada.
          startFloorXMm: Number(arrowSlot.floor_x_mm || 0),
          startFloorZMm: Number(arrowSlot.floor_z_mm || 0),
          startDepthMm: Number(arrowSlot.depth_mm || 0),
          startClientX: ev.clientX,
          startClientY: ev.clientY,
          liveWallIndex: Number(arrowSlot.wall_index || 0)
        };
        // ILHA (21/11 — Matt: módulo colado no chão, "ao clicar nas setas
        // parece que estão gravadas com as coordenadas do antigo"): a seta fica
        // no MEIO da altura, mas o arraste media o ponteiro no plano do CHÃO —
        // num móvel alto o ponto do chão embaixo do ponteiro fica bem atrás da
        // seta e a medida pulava no 1º movimento. Agora mede num plano
        // horizontal na altura da seta e conta só o quanto o ponteiro ANDOU
        // desde o clique (ver handleProject3DResizeMove).
        if (isFloorSlot(arrowSlot) && ViewerProjectEdit.intersectPlaneAtClient) {
          const yM = (Number(arrowSlot.floor_height_mm || 0) + Number(arrowSlot.height_mm || 0) / 2) / 1000;
          const p0 = ViewerProjectEdit.intersectPlaneAtClient(ev.clientX, ev.clientY, { x: 0, y: yM, z: 0 }, { x: 0, y: 1, z: 0 });
          if (p0) { projectDrag3DState.ilhaPlanoY = yM; projectDrag3DState.ilhaP0 = { x: p0.x, z: p0.z }; }
        }
        return;
      }
    }

    // SETAS DE ESTICAR O COMPRIMENTO DA PAREDE SELECIONADA (2026-09-11) —
    // mesmo padrão visual das setas de módulo acima, só que aparecem nas
    // duas pontas da parede quando ELA (não um módulo) está selecionada —
    // ver refreshProject3DResizeArrows/selectProjectRoomFace. Só entra aqui
    // se NENHUM módulo está selecionado (senão o bloco acima já teria
    // tratado o clique — as duas coisas nunca desenham seta ao mesmo tempo).
    if (arrowHit && selectedProjectSlotId == null && projectSelectedRoomFace
      && projectSelectedRoomFace.kind === 'wall'
      && (arrowHit.axis === 'wall-end-left' || arrowHit.axis === 'wall-end-right')) {
      const wallGeo0 = getProjectWallGeometry().find((w) => w.wallIndex === projectSelectedRoomFace.wallIndex);
      if (wallGeo0) {
        ev.preventDefault();
        const isRightEnd = arrowHit.axis === 'wall-end-right';
        if (ViewerProjectEdit.highlightResizeArrow) ViewerProjectEdit.highlightResizeArrow(arrowHit.axis);
        try { domEl.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
        // ÂNCORA = a ponta OPOSTA à seta agarrada, capturada AGORA (nunca se
        // move durante o arraste) — mesmo padrão "ancorar na borda oposta à
        // seta" já usado pra esticar ilha (ver handleProject3DResizeMove).
        projectWallResize3DState = {
          pointerId: ev.pointerId,
          wallIndex: projectSelectedRoomFace.wallIndex,
          isRightEnd,
          anchorXM: isRightEnd ? wallGeo0.originX : (wallGeo0.originX + wallGeo0.alongDirX * wallGeo0.widthM),
          anchorZM: isRightEnd ? wallGeo0.originZ : (wallGeo0.originZ + wallGeo0.alongDirZ * wallGeo0.widthM),
          dirXM: isRightEnd ? wallGeo0.alongDirX : -wallGeo0.alongDirX,
          dirZM: isRightEnd ? wallGeo0.alongDirZ : -wallGeo0.alongDirZ,
          intoDirXM: wallGeo0.intoDirX,
          intoDirZM: wallGeo0.intoDirZ
        };
        return;
      }
    }

    // (a checagem de botão esquerdo subiu pro topo deste handler — ver lá o
    // porquê; ela precisa valer também pro ramo das setas.)
    // preferredWallIndex=projectActiveWallIndex (ver comentário grande em
    // pickAssemblyAt, viewer3d_composition.js): perto do canto, prefere o
    // módulo da parede em edição em vez do hit geometricamente mais
    // próximo, que pode pertencer à outra parede.
    //
    // stickySlotId (2026-08-08, 3ª rodada): no TOQUE, o módulo já selecionado
    // não perde a seleção pra um vizinho encostado só porque o centro do dedo
    // caiu alguns milímetros fora dele — ver pickAssemblyAtSticky. No mouse
    // não se aplica (ponteiro é preciso; passar sticky ali atrapalharia quem
    // quer selecionar o vizinho de propósito).
    // COMPONENTE selecionado + X / Y / Z apertado (23/12): o arraste move ESSE
    // componente, clicando onde for. Antes, com o fundo atrás das prateleiras,
    // o clique caía na prateleira, soltava o fundo e arrastava o módulo.
    if (window.projectEixoTravado && typeof projectSelectedPiece !== 'undefined' && projectSelectedPiece
      && projectSlots.some((s) => s.id === projectSelectedPiece.slotId)) {
      ev.preventDefault();
      clearHold3DTimer();
      projectDrag3DState = null;
      lastModuleTap = null;
      startProjectPieceDrag(ev, domEl, 'move', null);
      return;
    }
    const stickySlop = (ev.pointerType === 'touch') ? PROJECT_STICKY_PICK_PX : 0;
    let hit = ViewerProjectEdit.pickAssemblyAtSticky(
      ev.clientX, ev.clientY, projectActiveWallIndex, selectedProjectSlotId, stickySlop
    );
    // Clique no VÃO dentro do bloco vermelho do grupo selecionado (2026-10-06)
    // = agarrar o grupo pelo membro mais perto (ver pickMultiHighlightAt).
    // Com Shift dentro do bloco = GIRAR o grupo; Shift FORA do bloco continua
    // sendo a janela de seleção.
    if ((!hit || !hit.group) && projectMultiSelectIds.size >= 2
      && ViewerProjectEdit.pickMultiHighlightAt) {
      const noBloco = ViewerProjectEdit.pickMultiHighlightAt(ev.clientX, ev.clientY);
      if (noBloco && projectMultiSelectIds.has(noBloco.slotId)) hit = noBloco;
    }
    if (!hit || !hit.group) {
      // SHIFT + clique em área vazia = começa a JANELA DE SELEÇÃO
      // (2026-09-04, pedido do usuário: "apertando shift e clicando na tela
      // e arrastando clicado abra uma janela (vermelha) e pegue tudo que
      // esta dentro dessa janela"). Sem Shift, cai no comportamento de
      // sempre (comentário abaixo).
      if (ev.shiftKey && !window.projectEixoTravado) {
        ev.preventDefault();
        try { domEl.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
        projectMarqueeState = {
          pointerId: ev.pointerId,
          startClientX: ev.clientX,
          startClientY: ev.clientY
        };
        showProjectMarqueeBox(ev.clientX, ev.clientY, ev.clientX, ev.clientY);
        return;
      }
      // Clique em área vazia da cena (nenhum módulo embaixo do ponteiro) —
      // pedido do usuário (2026-07-26: "quando clicar na tela quero que nao
      // apareca ennhum modulo nas configuracoes da direita") — antes não
      // fazia nada aqui, então o painel de config à direita continuava
      // preso no ÚLTIMO módulo selecionado mesmo clicando fora dele. Câmera
      // desta vista é FIXA (setControlsEnabled(false), sem orbit), então um
      // pointerdown sem hit nunca é o início de um arraste de verdade — pode
      // desselecionar na hora, sem esperar o pointerup.
      // Apaga o contorno vermelho junto — desde que ele virou espelho da
      // seleção (2026-08-12), clicar na parede é o gesto de "solta esse
      // módulo" que o Matt pediu.
      //
      // NOVO (2026-09-11): "clicar na parede" só significa DESSELECIONAR
      // quando não tem parede/piso NENHUM embaixo do clique (fora do
      // ambiente desenhado). Quando tem, o clique agora SELECIONA aquela
      // parede/piso (rodapé de nome+medidas + setas de esticar comprimento
      // na parede — ver selectProjectRoomFace/refreshProject3DStatusBar).
      const surfaceHit = ViewerProjectEdit.pickRoomSurfaceAt
        ? ViewerProjectEdit.pickRoomSurfaceAt(ev.clientX, ev.clientY)
        : null;
      if (surfaceHit && surfaceHit.kind === 'wall' && Number.isFinite(Number(surfaceHit.wallIndex))) {
        ev.preventDefault();
        selectProjectRoomFace({ kind: 'wall', wallIndex: Number(surfaceHit.wallIndex) });
        return;
      }
      if (surfaceHit && surfaceHit.kind === 'floor') {
        ev.preventDefault();
        selectProjectRoomFace({ kind: 'floor' });
        return;
      }
      deselectProjectSlot();
      deselectProjectRoomFace();
      return;
    }
    // Acertou um MÓDULO — solta qualquer parede/piso que estivesse
    // selecionado (mutuamente exclusivos, ver selectProjectRoomFace).
    deselectProjectRoomFace();
    const slot = projectSlots.find((s) => s.id === hit.slotId);
    if (!slot) return;
    ev.preventDefault();

    // ---------- DUPLO CLIQUE NO MÓDULO: ENQUADRA ELE DE FRENTE ----------
    // Pedido do Matt (2026-08-13): "dar 2 cliques no modulo, cliques rapidos,
    // ele centraliza frontal esse modulo pra poder ser visto, mexido,
    // rotacionado". É também a resposta pro controle fino: de perto e
    // centralizado, cada pixel do mouse vale poucos milímetros.
    //
    // Detectado aqui no pointerdown (não num listener 'dblclick') pelo mesmo
    // motivo das setas: o dblclick não é confiável no toque do iOS e aqui já
    // se sabe QUAL módulo foi atingido.
    // ---------- PEÇA JÁ SELECIONADA: arrastar a peça MOVE ela ----------
    // (duplo clique na peça, 2026-10-02 — ver portal-06c). Clicar em outra
    // peça/módulo solta a peça e segue o fluxo normal.
    // Módulo de DENTRO na frente do que foi clicado (23/12): ele vence a peça
    // do módulo de fora que está atrás (ver pickInnerVisibleAt).
    const dentroNaFrente = () => {
      const d = ViewerProjectEdit.pickInnerVisibleAt ? ViewerProjectEdit.pickInnerVisibleAt(ev.clientX, ev.clientY) : null;
      return (d && d.slotId !== slot.id && projectSlots.some((s) => s.id === d.slotId)) ? d.slotId : null;
    };
    if (typeof projectSelectedPiece !== 'undefined' && projectSelectedPiece) {
      const pegou = (projectSelectedPiece.slotId === slot.id && ViewerProjectEdit.pickPieceAt && dentroNaFrente() == null)
        ? ViewerProjectEdit.pickPieceAt(ev.clientX, ev.clientY, slot.id) : null;
      if (pegou && pegou.pieceId === projectSelectedPiece.pieceId) {
        ev.preventDefault();
        clearHold3DTimer();
        projectDrag3DState = null;
        lastModuleTap = null;
        startProjectPieceDrag(ev, domEl, 'move', null);
        return;
      }
      clearProjectPieceSelection();
    }

    // ---------- DUPLO CLIQUE: SELECIONA A PEÇA ----------
    // Até 2026-10-02 o duplo clique ENQUADRAVA o módulo de frente
    // (frameProjectSlotFront). Pedido do Matt: "dar dois cliques rápidos em
    // qualquer peça... e poder deletar ou esticar, mover" — e escolheu que o
    // duplo clique passe a SÓ selecionar a peça. Sem peça sob o ponteiro
    // (raro), fica só o módulo selecionado.
    const agora = Date.now();
    if (lastModuleTap && lastModuleTap.slotId === slot.id
      && agora - lastModuleTap.t <= ARROW_DOUBLE_TAP_MS) {
      lastModuleTap = null;
      clearHold3DTimer();
      projectDrag3DState = null;
      const idDentro = dentroNaFrente();
      // composição pronta (25/12, portal-83): o 1º duplo clique entra no módulo
      if (window.LegnoComp && window.LegnoComp.entra(projectSlots.find((s) => s.id === idDentro) || slot)) return;
      if (idDentro != null) { selectProjectSlot(idDentro); return; }
      selectProjectSlot(slot.id);
      const peca = ViewerProjectEdit.pickPieceAt ? ViewerProjectEdit.pickPieceAt(ev.clientX, ev.clientY, slot.id) : null;
      if (peca && typeof selectProjectPiece === 'function') selectProjectPiece(slot.id, peca.pieceId, peca.reference, peca.info);
      else {
        // sem porta na frente: se tem um módulo DENTRO deste sob o ponteiro,
        // o duplo clique entra nele (21/11 — ver pickInnerAssemblyAt).
        const dentro = ViewerProjectEdit.pickInnerAssemblyAt ? ViewerProjectEdit.pickInnerAssemblyAt(ev.clientX, ev.clientY, slot.id) : null;
        if (dentro && projectSlots.some((s) => s.id === dentro.slotId)) selectProjectSlot(dentro.slotId);
      }
      return;
    }
    lastModuleTap = { t: agora, slotId: slot.id };

    try { domEl.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }

    // ---------- GIRAR (Shift + arrastar) ----------
    // Antes de qualquer outro modo: com Shift pressionado o arraste inteiro é
    // giro, nunca mover nem esticar (ver quantizeProjectRotation e o
    // comentário grande em projectSlotCanRotate).
    // GIRAR O GRUPO INTEIRO (2026-10-06, Matt: "mover o grupo funcionou,
    // mas preciso shift e rotacionar"). Mesmo gesto do giro de 1 módulo, só
    // que todo membro gira em volta do CENTRO do grupo (posição + ângulo),
    // pra o conjunto girar como um bloco só. Membro de parede vira ilha
    // (mesma regra do giro avulso); se algum não pode girar (aéreo
    // pendurado), o grupo não gira.
    // (X / Y / Z + Shift = mover no eixo com precisão, não gira — 23/12)
    if (ev.shiftKey && !window.projectEixoTravado) {
      let gIds = (typeof projectActiveGroupSelectionIds === 'function') ? projectActiveGroupSelectionIds(slot) : null;
      if ((!gIds || gIds.size < 2) && slot.group_id) {
        gIds = new Set(projectSlots.filter((s) => s.group_id === slot.group_id).map((s) => s.id));
      }
      if (gIds && gIds.size >= 2) {
        const membros = Array.from(gIds).map((id) => projectSlots.find((s) => s.id === id)).filter(Boolean);
        if (membros.every((m) => projectSlotCanRotate(m))) {
          const idsGuardados = new Set(gIds);
          membros.forEach((m) => {
            if (!isFloorSlot(m)) detachProjectSlotFromWallForRotation(m, ViewerProjectEdit.findGroupBySlotId(m.id));
          });
          selectProjectSlot(slot.id);
          projectMultiSelectIds = idsGuardados; // seleção ad hoc (sem grupo salvo) não se perde
          renderProjectCanvas();
          let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
          membros.forEach((m) => {
            const x = Number(m.floor_x_mm || 0), z = Number(m.floor_z_mm || 0);
            minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
          });
          const anguloInicial = Number(slot.floor_rotation_deg || 0);
          projectDrag3DState = {
            pointerId: ev.pointerId,
            slotId: slot.id,
            group: ViewerProjectEdit.findGroupBySlotId(slot.id) || hit.group,
            isTouch: ev.pointerType === 'touch',
            armed: true,
            moved: false,
            dragMode: 'rotate',
            resizeAxis: null,
            startClientX: ev.clientX,
            startClientY: ev.clientY,
            startRotationDeg: anguloInicial,
            groupRotate: {
              pivotXMm: (minX + maxX) / 2,
              pivotZMm: (minZ + maxZ) / 2,
              membros: membros.map((m) => ({
                id: m.id,
                startXMm: Number(m.floor_x_mm || 0),
                startZMm: Number(m.floor_z_mm || 0),
                startRotDeg: Number(m.floor_rotation_deg || 0),
                group: ViewerProjectEdit.findGroupBySlotId(m.id)
              }))
            }
          };
          domEl.style.cursor = 'default';
          if (typeof refreshProject3DMultiHighlight === 'function') refreshProject3DMultiHighlight();
          showProjectRotateHud(anguloInicial, quantizeProjectRotation(anguloInicial).snapped);
          return;
        }
      }
    }
    if (ev.shiftKey && !window.projectEixoTravado && projectSlotCanRotate(slot)) {
      const anguloInicial = isFloorSlot(slot)
        ? Number(slot.floor_rotation_deg || 0)
        : detachProjectSlotFromWallForRotation(slot, hit.group);
      selectProjectSlot(slot.id);
      projectDrag3DState = {
        pointerId: ev.pointerId,
        slotId: slot.id,
        group: hit.group,
        isTouch: ev.pointerType === 'touch',
        armed: true,
        moved: false,
        dragMode: 'rotate',
        resizeAxis: null,
        startClientX: ev.clientX,
        startClientY: ev.clientY,
        startRotationDeg: anguloInicial
      };
      domEl.style.cursor = 'default';
      showProjectRotateHud(anguloInicial, quantizeProjectRotation(anguloInicial).snapped);
      // Soltar da parede troca a representação do módulo (vira ilha): a cena
      // precisa ser reconstruída pra ele sair do grupo da parede. Feito uma
      // vez só, aqui — o giro em si só mexe em group.rotation.y.
      if (!isFloorSlot(slot)) { /* já convertido acima */ }
      renderProjectCanvas();
      projectDrag3DState.group = ViewerProjectEdit.findGroupBySlotId(slot.id) || hit.group;
      refreshProject3DHighlight();
      return;
    }

    // ---------- Módulo ANEXADO NA FACE DE OUTRO MÓDULO ----------
    // RODADA 3 (2026-09-11, depois da rodada 2 ter deixado isto travado de
    // propósito) — Matt, com 2 fotos do módulo conectado: "quando um
    // modulo/objeto esta ligado no outro, ele deve poder se mexer pra cima
    // pra baixo pros lados. os 2 eixos deve correr livre ate os limites
    // desse modulo/objeto 'amarelo'. agora ele esta travado." Ou seja: o
    // filho passa a arrastar LIVRE nos 2 eixos DA PRÓPRIA FACE (nunca sai
    // dela, nunca gira) — plano de arraste é o plano da face-alvo (não o
    // piso do ambiente, que nem faz sentido pra uma face vertical). Ver
    // handleProjectAttachedFaceMove (mais abaixo) pro pointermove e
    // computeModuleFaceAttachmentTransform (acima) pro clamp de verdade —
    // aqui só calcula o "onde eu agarrei" (grabOffsetSlideRightMm/UpMm),
    // mesmo princípio de todo outro arraste desta função (grabOffsetFloorXMm
    // logo abaixo, grabOffsetXMm/YMm no arraste de parede) — sem isso o
    // módulo "pularia" pro canto do ponteiro assim que o arraste começasse.
    if (slot.attached_to_slot_id != null) {
      const target = projectSlots.find((s) => s.id === slot.attached_to_slot_id);
      const targetFrame = target ? getSlotWorldFrame(target) : null;
      const faceGeo = targetFrame ? getModuleFaceGeometry(targetFrame, slot.attached_face) : null;
      const corner = faceGeo ? projectFaceCorner(faceGeo) : null;
      const facePt = (faceGeo && corner) ? ViewerProjectEdit.intersectPlaneAtClient(
        ev.clientX, ev.clientY,
        { x: faceGeo.center.x, y: faceGeo.center.y, z: faceGeo.center.z },
        { x: faceGeo.normal.x, y: faceGeo.normal.y, z: faceGeo.normal.z }
      ) : null;
      const hitRightM = facePt ? (facePt.x - corner.x) * faceGeo.right.x + (facePt.y - corner.y) * faceGeo.right.y + (facePt.z - corner.z) * faceGeo.right.z : 0;
      const hitUpM = facePt ? (facePt.x - corner.x) * faceGeo.up.x + (facePt.y - corner.y) * faceGeo.up.y + (facePt.z - corner.z) * faceGeo.up.z : 0;
      const isTouchAttached = ev.pointerType === 'touch';
      projectDrag3DState = {
        pointerId: ev.pointerId,
        slotId: slot.id,
        group: hit.group,
        isTouch: isTouchAttached,
        armed: !isTouchAttached,
        moved: false,
        onFloor: true, // continua "de chão" por baixo (placement='floor') — ver isFloorSlot
        dragMode: 'move',
        resizeAxis: null,
        startClientX: ev.clientX,
        startClientY: ev.clientY,
        grabOffsetSlideRightMm: Number(slot.attached_slide_right_mm || 0) - hitRightM * 1000,
        grabOffsetSlideUpMm: Number(slot.attached_slide_up_mm || 0) - hitUpM * 1000
      };
      selectProjectSlot(slot.id);
      domEl.style.cursor = 'default';
      startProject3DHoldGesture(slot, isTouchAttached);
      return;
    }

    // ---------- Módulo ILHA (solto no chão) ----------
    // Caminho totalmente separado do de parede: o plano de arraste é o PISO
    // (y=0), não o plano vertical de uma parede, e a posição é o CENTRO do
    // módulo em coordenadas de mundo. Sem esticar por borda aqui (ver
    // classifyProject3DGrab) — só mover.
    if (isFloorSlot(slot)) {
      const fp = projectFloorPointMm(ev.clientX, ev.clientY);
      const isTouchFloor = ev.pointerType === 'touch';
      projectDrag3DState = {
        pointerId: ev.pointerId,
        slotId: slot.id,
        group: hit.group,
        isTouch: isTouchFloor,
        armed: !isTouchFloor,
        moved: false,
        onFloor: true,
        dragMode: 'move',
        resizeAxis: null,
        startClientX: ev.clientX,
        startClientY: ev.clientY,
        grabOffsetFloorXMm: fp ? fp.xMm - Number(slot.floor_x_mm || 0) : 0,
        grabOffsetFloorZMm: fp ? fp.zMm - Number(slot.floor_z_mm || 0) : 0,
        prevFloorXMm: Number(slot.floor_x_mm || 0),
        prevFloorZMm: Number(slot.floor_z_mm || 0)
      };
      // GRUPO: captura ANTES de selectProjectSlot (que troca a seleção
      // múltipla pro grupo SALVO do módulo clicado, se houver — ver
      // beginProjectGroupCoDrag) — se o arraste começou numa seleção AD HOC
      // (só Ctrl+clique, sem grupo salvo), precisa ler projectMultiSelectIds
      // ANTES dela ser sobrescrita.
      beginProjectGroupCoDrag(projectDrag3DState, slot);
      // Agarrar JÁ seleciona (o contorno é a seleção agora) — assim o módulo
      // arrastado fica vermelho na hora e CONTINUA vermelho depois de soltar.
      selectProjectSlot(slot.id);
      domEl.style.cursor = 'default';
      startProject3DHoldGesture(slot, isTouchFloor);
      return;
    }

    const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === Number(slot.wall_index || 0));
    if (!wallGeo) return;
    // "Onde no módulo eu agarrei" (offset entre o ponto exato do clique no
    // plano da parede e a borda esquerda/base do módulo) — sem isso o
    // módulo "pularia" pra colar a borda esquerda no ponteiro assim que o
    // arraste começasse, em vez de continuar exatamente de onde foi
    // agarrado (mesmo princípio de qualquer drag-and-drop com grab point).
    const grabPoint = ViewerProjectEdit.intersectPlaneAtClient(
      ev.clientX, ev.clientY,
      { x: wallGeo.originX, y: 0, z: wallGeo.originZ },
      { x: wallGeo.intoDirX, y: 0, z: wallGeo.intoDirZ }
    );
    const grabAlongMm = grabPoint ? ((grabPoint.x - wallGeo.originX) * wallGeo.alongDirX + (grabPoint.z - wallGeo.originZ) * wallGeo.alongDirZ) * 1000 : Number(slot.x_mm || 0);
    const grabHeightMm = grabPoint ? grabPoint.y * 1000 : Number(slot.floor_height_mm || 0);

    // Profundidade atual do assembly (distância ao longo de intoDir, a
    // partir da origem da parede) — lida direto da posição REAL que
    // renderFreeformWalls já colocou o group (não recalcula z_order/
    // depth_mm/rodapé aqui, ver comentário grande no pointermove abaixo).
    // Mantida CONSTANTE durante todo o arraste (só x_mm/floor_height_mm
    // mudam arrastando, igual à vista Frontal 2D — profundidade/z_order só
    // se ajustam sozinhos depois, ver resolveProjectSlotDepth no soltar).
    const depthOffsetM = (hit.group.position.x - wallGeo.originX) * wallGeo.intoDirX + (hit.group.position.z - wallGeo.originZ) * wallGeo.intoDirZ;

    // Esticar módulo na Vista de Canto 3D (pedido do usuário 2026-07-26:
    // "nao estou conseguindo esticar os modulos do ambiente") — sem
    // handles/setinhas de verdade na cena 3D (seria preciso adicionar
    // geometria extra em cada assembly, mexendo em buildStandaloneAssembly/
    // viewer3d.js — arriscado só por isso, é código compartilhado com o
    // configurador de módulo único). Em vez disso, classifica se o AGARRE
    // inicial caiu perto de uma borda do módulo (classifyProject3DGrab,
    // MESMA função usada só pra trocar o cursor no hover, ver mais abaixo).
    // ESTICAR SÓ PELA SETA (2026-08-13). O agarre invisível de borda foi
    // DESLIGADO — a régua continua aqui e serve pro cursor/hover, mas não
    // inicia mais um resize sozinho.
    //
    // Motivo, nas palavras do Matt: "quando clico na lateral ele tá esticando
    // mesmo sem mostrar a seta colorida. preciso de controle e precisão nesses
    // comandos, não posso controlar a usabilidade sem ver o que estou
    // fazendo." Ele está certo: a borda não tem alça, não acende nada e ocupa
    // justamente onde a pessoa clica pra selecionar/arrastar o móvel. Quando
    // isso nasceu (2026-07-26) as setas ainda não existiam na cena — hoje
    // existem, são visíveis, acendem no hover e já fazem o mesmo trabalho.
    //
    // Reversível numa linha: trocar `false &&` por nada. Não voltar sem o Matt
    // pedir — foi decisão explícita dele.
    const widthMm = Number(slot.width_mm || 0);
    const grabBorda = classifyProject3DGrab(slot, grabAlongMm, grabHeightMm);
    const grab = (false && grabBorda) ? grabBorda : { dragMode: 'move', resizeAxis: null };
    let grabOffsetEdgeMm = 0;
    if (grab.resizeAxis === 'width-left') grabOffsetEdgeMm = grabAlongMm - Number(slot.x_mm || 0);
    else if (grab.resizeAxis === 'width-right') grabOffsetEdgeMm = grabAlongMm - (Number(slot.x_mm || 0) + widthMm);
    else if (grab.resizeAxis === 'height-top') grabOffsetEdgeMm = grabHeightMm - (Number(slot.floor_height_mm || 0) + Number(slot.height_mm || 0));

    // Toque: mesmo "segurar pra arrastar" da Vista Frontal 2D (ver
    // attachProjectSlotDrag) — no iPad, encostar o dedo pra SELECIONAR
    // acabava movendo o módulo, porque 4px de tolerância não existe num dedo.
    // Aqui o gesto começa desarmado e só engata depois do hold; enquanto
    // isso, deslizar o dedo cancela tudo.
    const isTouch3D = ev.pointerType === 'touch';
    projectDrag3DState = {
      pointerId: ev.pointerId,
      slotId: slot.id,
      group: hit.group,
      isTouch: isTouch3D,
      armed: !isTouch3D,
      depthOffsetM,
      // recuo de painel no início do arraste (ver projectSlotWallStandoffMm) —
      // o preview ao vivo soma só a DIFERENÇA, então passar por cima de um
      // painel já mostra o módulo avançando na hora
      recuoInicialMm: projectSlotWallStandoffMm(slot),
      dragMode: grab.dragMode,
      resizeAxis: grab.resizeAxis,
      grabOffsetEdgeMm,
      startXMm: Number(slot.x_mm || 0),
      startWidthMm: widthMm,
      moved: false,
      startClientX: ev.clientX,
      startClientY: ev.clientY,
      liveWallIndex: wallGeo.wallIndex,
      grabOffsetXMm: grabAlongMm - Number(slot.x_mm || 0),
      grabOffsetYMm: grabHeightMm - Number(slot.floor_height_mm || 0),
      // Última posição ACEITA — a colisão precisa saber de onde o módulo veio
      // pra decidir de que lado ele está batendo (ver resolveCollisionSlide).
      prevXMm: Number(slot.x_mm || 0),
      prevYMm: Number(slot.floor_height_mm || 0)
    };
    // GRUPO: mesma ordem (captura antes de selectProjectSlot) do ramo da
    // ilha acima — ver o comentário lá.
    beginProjectGroupCoDrag(projectDrag3DState, slot);
    // Agarrar JÁ seleciona (2026-08-12): o contorno vermelho é o espelho da
    // seleção, então o módulo agarrado acende na hora — no mouse E no toque —
    // e continua aceso depois de soltar, até clicar em outro ou na parede.
    selectProjectSlot(slot.id);
    domEl.style.cursor = 'default';

    startProject3DHoldGesture(slot, isTouch3D);
  });

  domEl.addEventListener('pointermove', (ev) => {
    // RÉGUA MANUAL (2026-09-07, 4ª rodada) — um arraste de ponto/linha de
    // medição JÁ EXISTENTE (ver o pointerdown acima) continua recebendo
    // pointermove até soltar, MESMO com a régua desligada (é assim que o
    // arraste pôde começar em primeiro lugar fora do modo — ver
    // findProjectRulerPointNear/findProjectRulerLineNear no pointerdown).
    // Testado ANTES do "if (projectRulerModeOn)" por isso — senão o arraste
    // travava no meio do gesto se o modo estivesse desligado.
    if (projectRulerOffsetDragRef) {
      updateProjectRulerOffsetDrag(ev.clientX, ev.clientY);
      return;
    }
    if (projectRulerDragRef) {
      updateProjectRulerPointDrag(ev.clientX, ev.clientY);
      return;
    }
    // Com a régua LIGADA e nenhum arraste rolando, o pointermove é todo da
    // prévia de hover (Matt: "ao ficar clicada regua nova, quero que ao
    // passar o mouse quero ver o pontos pra clicar"). Nunca chega no hover
    // de módulo/setas logo abaixo — igual ao pointerdown, que também sai
    // fora ANTES de qualquer seleção/arraste normal.
    if (projectRulerModeOn) {
      handleProjectRulerHover(ev.clientX, ev.clientY);
      return;
    }
    if (projectMarqueeState && ev.pointerId === projectMarqueeState.pointerId) {
      showProjectMarqueeBox(projectMarqueeState.startClientX, projectMarqueeState.startClientY, ev.clientX, ev.clientY);
      return;
    }
    const state = projectDrag3DState;
    // MODO CÂMERA (toque): nada de hover/arraste — o dedo é da câmera.
    if (projectCameraModeOn && ev.pointerType === 'touch') return;
    if (!state) {
      // HOVER (nenhum arraste em andamento) — pedido do usuário 2026-07-26:
      // "quero que quando o mouse passe em cima do modulo ele fique
      // contorno vermelho... nao sei qual modulo estou selecionando" +
      // "nao sei se o comando sera arrastar o modulo ou esticar ele".
      // Destaca o módulo embaixo do ponteiro (contorno vermelho) E já troca
      // o cursor conforme o MODO que um clique ali resultaria (mover vs
      // esticar largura/altura) — mesma classificação do pointerdown
      // (classifyProject3DGrab), só sem de fato começar nenhum arraste.
      // 2026-08-12: o hover NÃO mexe mais no contorno vermelho (ele é a
      // seleção agora, ver refreshProject3DHighlight) — só no cursor.
      // O AVISO DE "DÁ PRA AGARRAR AQUI" MUDOU DE LUGAR (2026-08-13).
      // Era o cursor (grab / ew-resize / ns-resize), e o Matt disse que não
      // resolvia: "mause longe e aparecendo seta... deixa o mouse sempre com o
      // cursor triangulo padrao. mas quando estiver em cima de uma das setas do
      // movel ela pode mudar de cor". Cursor agora é SEMPRE o padrão; quem
      // avisa é a própria seta, acendendo na cor do eixo (ver
      // highlightResizeArrow em viewer3d_composition.js). Vantagem prática: a
      // cor está no lugar exato onde o clique vale, então não tem como "achar"
      // que está em cima e não estar.
      domEl.style.cursor = 'default';
      const setaHover = ViewerProjectEdit.pickResizeArrowAt
        ? ViewerProjectEdit.pickResizeArrowAt(ev.clientX, ev.clientY)
        : null;
      if (ViewerProjectEdit.highlightResizeArrow) {
        ViewerProjectEdit.highlightResizeArrow(setaHover ? setaHover.axis : null);
      }
      return;
    }
    if (state.pointerId !== ev.pointerId) return;
    // BOTÃO JÁ SOLTO = arraste morto (2026-08-13). Relato do Matt: "levo o
    // mouse bem longe e mesmo assim ele fica como se tivesse pegando no modulo
    // ou nas setas... fica tudo balançando". É isto: o pointerup se perdia (o
    // resize re-renderiza a cena a cada frame, e capture/foco podem sumir no
    // meio), o estado do arraste ficava vivo e o módulo continuava seguindo o
    // mouse pra sempre. ev.buttons === 0 é a verdade do hardware — mais
    // confiável que esperar o evento de soltar chegar.
    if (ev.pointerType !== 'touch' && ev.buttons === 0) {
      finishProject3DDrag(ev);
      return;
    }
    // OPTION/ALT + ARRASTAR = ARRASTE LIVRE (03/11, Matt: "no mac quando
    // clico no movel ... e puxo mouse pra parede o modulo nao vai pra
    // parede"). No mouse os únicos caminhos eram o botão direito DURANTE o
    // arraste (impossível no trackpad/Magic Mouse) ou segurar PARADO 500 ms
    // com a opção "arraste livre". Segurar ⌥ (Option no Mac, Alt no Windows)
    // a qualquer momento do arraste liga o mesmo freeMode do toque longo: o
    // móvel vai pra parede/chão que estiver embaixo do ponteiro.
    if (ev.altKey && !state.freeMode && !state.viaArrow
      && state.dragMode !== 'resize' && state.dragMode !== 'rotate') {
      state.freeMode = true;
      state.armed = true;
      clearHold3DTimer();
      domEl.style.cursor = 'grabbing';
    }
    const dPx = Math.hypot(ev.clientX - state.startClientX, ev.clientY - state.startClientY);
    if (!state.moved) {
      // Esperando o "segurar parado" do arraste livre no mouse: tolera a
      // tremida do trackpad (12 px, igual ao dedo) em vez de 4 px.
      const esperandoLivre = !state.isTouch && hold3DTimer
        && typeof atalhoHoldMouse === 'function' && atalhoHoldMouse() === 'free';
      if (dPx < ((state.isTouch || esperandoLivre) ? PROJECT_TOUCH_SLOP_PX : PROJECT_CLICK_MOVE_THRESHOLD_PX)) return;
      // Mexeu: é arraste, não "segurar" — cancela a janela de propriedades.
      clearHold3DTimer();
      state.moved = true;
      state.armed = true;
      // SETAS SOMEM ENQUANTO MOVE (2026-08-13, Matt: "quando eu estou
      // arrastando um movel selecionado as setas ficam paradas no ponto de
      // partida, da uma sensacao ruim de usabilidade"). Mover não reconstrói a
      // cena a cada quadro — só reposiciona o Group, de propósito, porque
      // reconstruir seria caro — então as setas, que são objetos próprios da
      // cena, ficavam plantadas onde o módulo estava. Some com elas no começo
      // do gesto; o fim do arraste (renderProjectCanvas/endDrag3D) redesenha
      // na posição nova.
      // ESTICAR fica de fora: ali a cena É reconstruída a cada quadro
      // (updateProjectSlotDimension), então as setas já acompanham — e some-las
      // tiraria da tela justamente a alça que está sendo arrastada.
      if (state.dragMode !== 'resize' && ViewerProjectEdit.setResizeArrows) {
        ViewerProjectEdit.setResizeArrows(null);
      }
    }
    const slot = projectSlots.find((s) => s.id === state.slotId);
    if (!slot) { projectDrag3DState = null; return; }

    // ---------- GIRAR ----------
    // Arraste HORIZONTAL vira ângulo (0,5° por pixel), quantizado em 5° com
    // ímã nos múltiplos de 90°. O Group é girado ao vivo — sem reconstruir a
    // cena a cada frame, igual ao mover; o render de verdade é no soltar.
    if (state.dragMode === 'rotate') {
      const bruto = state.startRotationDeg + (ev.clientX - state.startClientX) * PROJECT_ROTATE_DEG_PER_PX;
      const q = quantizeProjectRotation(bruto);
      if (state.groupRotate) {
        // Grupo: cada membro gira em volta do pivô pelo MESMO delta (preview
        // no Group do Three.js; grava no slot já aqui, render no soltar).
        const deltaRad = ((q.deg - state.startRotationDeg) * Math.PI) / 180;
        const c = Math.cos(deltaRad), sn = Math.sin(deltaRad);
        const gr = state.groupRotate;
        gr.membros.forEach((m) => {
          const dx = m.startXMm - gr.pivotXMm, dz = m.startZMm - gr.pivotZMm;
          // Mesma convenção de group.rotation.y (Three.js, eixo Y):
          // x' = x·cos + z·sen ; z' = −x·sen + z·cos
          const nx = gr.pivotXMm + dx * c + dz * sn;
          const nz = gr.pivotZMm - dx * sn + dz * c;
          const rot = (((m.startRotDeg + (q.deg - state.startRotationDeg)) % 360) + 360) % 360;
          const mm = projectSlots.find((s) => s.id === m.id);
          if (mm) { mm.floor_x_mm = nx; mm.floor_z_mm = nz; mm.floor_rotation_deg = rot; }
          if (m.group) {
            m.group.position.x = nx / 1000;
            m.group.position.z = nz / 1000;
            m.group.rotation.y = (rot * Math.PI) / 180;
          }
        });
        if (ViewerProjectEdit.updateMultiHighlight) ViewerProjectEdit.updateMultiHighlight();
        ViewerProjectEdit.updateHoverHighlight();
        showProjectRotateHud(q.deg, q.snapped);
        return;
      }
      slot.floor_rotation_deg = q.deg;
      if (state.group) state.group.rotation.y = (q.deg * Math.PI) / 180;
      ViewerProjectEdit.updateHoverHighlight();
      showProjectRotateHud(q.deg, q.snapped);
      return;
    }

    // Esticar (largura/altura) é um modo TOTALMENTE separado de mover — ver
    // classificação no pointerdown acima. Delegado pra função própria
    // (reaproveita updateProjectSlotDimension/updateProjectSlotWidthFromLeft,
    // as MESMAS funções que a Vista Frontal 2D já usa — zero lógica de
    // clamp/preset/preço duplicada).
    if (state.dragMode === 'resize') {
      handleProject3DResizeMove(state, slot, ev);
      return;
    }

    // X / Y / Z + Shift = ponteiro lento (23/12, ver projectPonteiroPreciso, portal-57)
    if (typeof projectPonteiroPreciso === 'function') {
      ev = projectPonteiroPreciso(state, ev, state.startClientX, state.startClientY);
      state.ultX = ev.clientX; state.ultY = ev.clientY;
    }

    // ---------- Arraste DENTRO da face de um módulo-alvo (RODADA 3) ----------
    // Módulo anexado (attached_to_slot_id) é 'floor' por baixo (por isso
    // cai em state.onFloor também), mas o plano de arraste dele é a FACE do
    // alvo, não o piso do ambiente — desvio ANTES do ramo de ilha comum
    // logo abaixo. Ver handleProjectAttachedFaceMove e o comentário grande
    // no pointerdown (mais acima nesta função) que arma este estado.
    if (state.onFloor && slot.attached_to_slot_id != null) {
      handleProjectAttachedFaceMove(state, slot, ev);
      return;
    }

    // ---------- Arraste de módulo ILHA (no piso) ----------
    // Plano de arraste = piso (y=0). Movimento em X/Z do mundo, com colisão
    // opcional contra as outras ilhas (ver clampFloorSlotAgainstCollision).
    if (state.onFloor) {
      handleProject3DFloorMove(state, slot, ev);
      return;
    }

    // ---------- Passar da parede pro CHÃO ----------
    // Nasceu só pro toque longo (2026-08-08, iPad: "clique longo ... ele pode
    // ser arrastado de uma parede pra outra ou pro chao"), com medo de que num
    // arraste normal "passar o ponteiro por cima do piso viraria conversão
    // acidental".
    //
    // 2026-08-13, Matt: "quando modulo esta em uma parede nao consigo passar
    // ele pro chao. preciso que ele saia da parede pro chao como faz de uma
    // parede pra outra." Ou seja: tem que valer no arraste normal, mouse
    // incluído. O medo da conversão acidental continua legítimo, então em vez
    // de liberar geral a conversão pede uma INTENÇÃO clara — puxar o módulo
    // pra DENTRO do ambiente, além de PROJECT_PULL_TO_FLOOR_MM da parede.
    // Encostar de leve no piso perto do rodapé não converte nada; o toque
    // longo (freeMode) continua convertendo na hora, sem essa distância.
    // MOUSE (2026-09-11, Matt: "o modulo ja troca de parede automaticamente,
    // essa funcao nao deveria existir, e no lugar dela o botao direito pra
    // selecionar a face") — a troca automática parede->chão por "puxar pra
    // dentro do ambiente" fica reservada só pro TOQUE (freeMode) agora; no
    // mouse o botão direito durante o arraste (ver o pointerdown novo, mais
    // abaixo nesta função) é o ÚNICO jeito de reconectar. `state.isTouch` é
    // o mesmo campo já gravado no pointerdown (ev.pointerType==='touch').
    if (state.freeMode || (state.isTouch && projectPointerPulledIntoRoom(state, ev))) {
      // ignoreSlotId = o próprio módulo arrastado. SEM isso a conversão nunca
      // acontecia (relato do usuário: "movel nao ta indo da parede pro piso"):
      // o móvel acompanha o ponteiro, então a caixa de clique dele fica sempre
      // entre a câmera e o chão e pickRoomSurfaceAt devolvia null.
      const surface = ViewerProjectEdit.pickRoomSurfaceAt
        ? ViewerProjectEdit.pickRoomSurfaceAt(ev.clientX, ev.clientY, state.slotId)
        : null;
      if (surface && surface.kind === 'floor') {
        const fp = projectFloorPointMm(ev.clientX, ev.clientY);
        if (fp) {
          convertProjectSlotToFloor(slot, fp.xMm, fp.zMm);
          state.onFloor = true;
          state.grabOffsetFloorXMm = 0;
          state.grabOffsetFloorZMm = 0;
          state.prevFloorXMm = fp.xMm;
          state.prevFloorZMm = fp.zMm;
          renderProjectCanvas();
          // A cena foi reconstruída: o Group antigo morreu, readota o novo.
          state.group = ViewerProjectEdit.findGroupBySlotId(slot.id);
          if (state.group) ViewerProjectEdit.setHoverHighlight(state.group);
          // GRUPO: os Groups dos OUTROS membros também morreram na
          // reconstrução (renderProjectCanvas troca todos) — readota.
          refreshProjectGroupCoDragRefs(state);
          return;
        }
      }
    }

    const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === state.liveWallIndex);
    if (!wallGeo) return;
    const hitPoint = ViewerProjectEdit.intersectPlaneAtClient(
      ev.clientX, ev.clientY,
      { x: wallGeo.originX, y: 0, z: wallGeo.originZ },
      { x: wallGeo.intoDirX, y: 0, z: wallGeo.intoDirZ }
    );
    if (!hitPoint) return;

    const alongMm = ((hitPoint.x - wallGeo.originX) * wallGeo.alongDirX + (hitPoint.z - wallGeo.originZ) * wallGeo.alongDirZ) * 1000;
    const heightMm = hitPoint.y * 1000;
    if (state.reancora) {   // ligou/desligou o modo preciso: segue de onde está
      state.reancora = false;
      state.grabOffsetXMm = alongMm - Number(slot.x_mm || 0);
      state.grabOffsetYMm = heightMm - Number(slot.floor_height_mm || 0);
    }
    const preciso = typeof projectEixoPreciso === 'function' && projectEixoPreciso();
    let xMm = alongMm - state.grabOffsetXMm;
    let yMm = clamp(heightMm - state.grabOffsetYMm, 0, projectSlotMaxFloorHeightMm(slot.height_mm, slot.module, slot));

    // Ímã (pedido do usuário 2026-07-26: "os modulos nao tem aproximacao
    // tipo iman") — mesmas funções/candidatos da Vista Frontal 2D
    // (attachProjectSlotDrag): módulos da MESMA parede + o traçado da
    // parede vizinha convertido em pseudo-slots (projectGhostSnapTargets —
    // funciona igual aqui, é só matemática em mm, sem depender de nenhum
    // elemento DOM 2D). Aplicado ANTES da checagem de atravessar a esquina
    // (abaixo) — se o ímã já encostar exatamente na borda da parede, isso
    // não conta como "passar da borda" (só ultrapassar de verdade conta).
    // Grupo (15/11): o ímã não puxa pros próprios membros (eles andam junto).
    const meuGrupo = state.groupCoDrag ? new Set(state.groupCoDrag.map((m) => m.id)) : null;
    const snapOthers = projectSlotsSameWallExcluding(slot).filter((o) => !meuGrupo || !meuGrupo.has(o.id))
      .concat(projectGhostSnapTargets(wallGeo.wallIndex));
    // ÍMÃ ENTRE PAREDES (2026-10-19, Matt: "quando coloco um módulo do lado
    // do outro, porém um em uma wall e outro em outra wall, eles não se
    // alinham facilmente. deve ter um ímã quando chegam perto"). Usa a caixa
    // REAL (de colisão, com o Painel Fixo do blind corner) dos módulos das
    // outras paredes projetada nesta parede — vale pra qualquer ângulo de
    // canto, não só a aproximação do traçado fantasma. Raio maior e tem
    // prioridade: encostar no vizinho do canto é o que se quer quase sempre.
    const xAntesIma = xMm;
    const xCanto = snapProjectSlotAxis(xMm, Number(slot.width_mm || 0), true,
      projectCrossWallSnapTargets(slot, wallGeo), PROJECT_SNAP_CANTO_MM);
    xMm = snapProjectSlotAxis(xMm, Number(slot.width_mm || 0), true, snapOthers, PROJECT_SNAP_3D_MM);
    if (xCanto !== xAntesIma) xMm = xCanto;
    yMm = snapProjectSlotAxis(yMm, Number(slot.height_mm || 0), false, snapOthers, PROJECT_SNAP_3D_MM);
    // Chão por último: ele ganha de um ímã de módulo que tenha deixado a peça
    // a poucos milímetros do piso (ver PROJECT_FLOOR_SNAP_MM).
    if (!preciso) yMm = snapProjectSlotToFloor(yMm);

    // CLAMPA DENTRO DA PRÓPRIA PAREDE — nunca atravessa a esquina sozinho
    // (RODADA 12/09, Matt: "o modulo nas paredes da direita vao pra
    // esquerda sem limitacao... deve ter limite por que o movel esta no
    // plano amarelo daquela parede"). ATÉ 12/09 o módulo "atravessava" a
    // esquina sozinho ao ser arrastado até a borda — pedido do PRÓPRIO Matt
    // em 13/08 ("deixa ele forçar um pouco contra a parede pra ir pra
    // outra, assim garantimos que ele vai ficar bem encostado") — decisão
    // REVERTIDA a pedido dele mesmo hoje. Perguntei se ele já queria um
    // gesto novo pra trocar de parede de propósito (ex.: clicar na outra
    // parede com o módulo selecionado) — respondeu que não, só resolver o
    // "sem limite" por enquanto; nenhum gesto de troca existe agora além de
    // apagar/recriar o módulo na outra parede.
    //
    // O recuo do canto (`projectWallCornerInsetMm`) só entra no limite
    // quando EXISTE vizinha naquela borda (getProjectAdjacentWallEdgeInfo)
    // — o fim útil da parede aí é a face interna da vizinha, não a largura
    // dela inteira (senão o módulo passaria visualmente por dentro da
    // parede vizinha antes de "bater"); borda sem vizinha (ponta aberta,
    // sem canto nenhum) usa a largura crua da própria parede, igual sempre
    // foi antes de existir a travessia (13/08).
    const widthMm = Number(slot.width_mm || 0);
    const wallWidthMm = getProjectWallWidthMm(wallGeo.wallIndex);
    const edgeInfo = getProjectAdjacentWallEdgeInfo(wallGeo.wallIndex);
    const recuoCanto = projectWallCornerInsetMm(wallGeo.wallIndex);
    const limEsqMm = edgeInfo.left ? recuoCanto.ini : 0;
    const limDirMm = (edgeInfo.right ? (wallWidthMm - recuoCanto.fim) : wallWidthMm) - widthMm;
    xMm = clamp(xMm, limEsqMm, Math.max(limEsqMm, limDirMm));
    // TRAVA DE EIXO (29/11, segurar X/Y — ver portal-57)
    if (typeof projectEixoParede === 'function') { const tr = projectEixoParede(state, slot, xMm, yMm); xMm = tr.x; yMm = tr.y; }

    // COLISÃO (botão, 2026-08-08) — última etapa antes de commitar a posição,
    // DEPOIS do ímã e da troca de parede de propósito: o ímã pode encostar o
    // módulo exatamente na borda do vizinho (posição perfeitamente válida, sem
    // sobreposição), e atravessar a esquina troca o conjunto de vizinhos que
    // conta. Ligada, "para encostado" no primeiro obstáculo do caminho
    // (lateral, acima ou abaixo); desligada, devolve o pedido intacto e o
    // comportamento é o de sempre.
    if (projectCollisionEnabled) {
      // Acabou de ATRAVESSAR a esquina: a posição anterior era no referencial
      // da parede antiga e não diz nada sobre de que lado o módulo está
      // batendo aqui — nesse frame a colisão não bloqueia nada (o próximo
      // frame já tem um "de onde vim" válido nesta parede).
      const crossedWall = (state.prevWallIndex != null && state.prevWallIndex !== state.liveWallIndex);
      const solved = clampWallSlotAgainstCollision(
        slot, xMm, yMm,
        crossedWall ? xMm : state.prevXMm,
        crossedWall ? yMm : state.prevYMm
      );
      xMm = solved.x;
      yMm = solved.y;
    }
    // CHÃO DE NOVO, DEPOIS DA COLISÃO (2026-08-12, 2ª rodada: "nao ta indo pro
    // chao o movel"). A 1ª versão só grudava no chão ANTES do resolvedor de
    // colisão — e ele empurra o módulo pra cima ao encostar em qualquer
    // vizinho, desfazendo o ímã em silêncio. Só reaplica se NÃO houver módulo
    // ocupando o pedaço de parede embaixo dele; com algo embaixo, parar em
    // cima do vizinho é o certo e a colisão é quem manda.
    if (yMm > 0 && yMm <= PROJECT_FLOOR_SNAP_MM && !preciso && window.projectEixoTravado !== 'x'
        && !projectSlotHasNeighborBelow(slot, xMm, yMm)) {
      yMm = 0;
    }
    state.prevXMm = xMm;
    state.prevYMm = yMm;
    state.prevWallIndex = state.liveWallIndex;

    slot.x_mm = xMm;
    slot.floor_height_mm = yMm;

    // Preview ao vivo — move o Group de VERDADE direto (mesma fórmula de
    // posição de renderFreeformWalls em viewer3d_composition.js: origin +
    // alongDir*alongOffset + intoDir*depthOffset), sem reconstruir a cena
    // inteira a cada pointermove (caro: refaria todos os assemblies +
    // reenquadraria a câmera). depthOffsetM fica CONSTANTE (capturado no
    // pointerdown, ver acima) — só x_mm/floor_height_mm mudam arrastando.
    // Ao trocar de parede (bloco acima), a rotação também precisa
    // acompanhar na hora — senão o módulo continuaria "de frente" pra
    // parede antiga por um instante, visualmente errado. Só ao SOLTAR
    // (pointerup) um render completo de verdade acontece (resolveProjectSlotDepth
    // + renderProjectCanvas), corrigindo qualquer aproximação daqui.
    const liveWallGeo = getProjectWallGeometry().find((w) => w.wallIndex === state.liveWallIndex);
    if (liveWallGeo && state.group) {
      const alongOffsetM = xMm / 1000 + widthMm / 1000 / 2;
      const recuoAgoraMm = projectSlotWallStandoffMm(Object.assign({}, slot, { wall_index: state.liveWallIndex }));
      const depthLiveM = state.depthOffsetM + (recuoAgoraMm - (state.recuoInicialMm || 0)) / 1000;
      state.group.position.x = liveWallGeo.originX + liveWallGeo.alongDirX * alongOffsetM + liveWallGeo.intoDirX * depthLiveM;
      state.group.position.z = liveWallGeo.originZ + liveWallGeo.alongDirZ * alongOffsetM + liveWallGeo.intoDirZ * depthLiveM;
      state.group.position.y = yMm / 1000;
      state.group.rotation.y = liveWallGeo.rotationY;
      // Contorno vermelho acompanha o módulo sendo arrastado ao vivo —
      // sem isso ficaria "preso" na posição de onde o hover começou (ver
      // updateHoverHighlight/viewer3d_composition.js: mais barato que
      // recriar o contorno, só atualiza a caixa a partir da posição ATUAL
      // do Group, que acabou de mudar acima).
      ViewerProjectEdit.updateHoverHighlight();
      // GRUPO: os outros membros seguem pelo MESMO delta de mundo, ao vivo
      // (ver applyProjectGroupCoDragPreview) — commit de verdade só no
      // soltar (endDrag3D), igual o módulo agarrado.
      applyProjectGroupCoDragPreview(state);
      // Bloco grande do grupo (2026-09-04) acompanha o co-arraste — sem
      // isto ficaria preso na caixa de quando a seleção começou.
      if (ViewerProjectEdit.updateMultiHighlight) ViewerProjectEdit.updateMultiHighlight();
    }
  });

  const endDrag3D = (ev) => {
    // arraste de PEÇA em andamento (portal-06c) — quem fecha é ele
    if (typeof projectPieceDragState !== 'undefined' && projectPieceDragState) return;
    if (projectMarqueeState && ev.pointerId === projectMarqueeState.pointerId) {
      const state = projectMarqueeState;
      projectMarqueeState = null;
      hideProjectMarqueeBox();
      const dPx = Math.hypot(ev.clientX - state.startClientX, ev.clientY - state.startClientY);
      // Arraste real, não um Shift+clique parado (que não tem gesto próprio
      // — vira uma janela 0×0, ninguém cai dentro mesmo).
      if (dPx < PROJECT_CLICK_MOVE_THRESHOLD_PX) return;
      const x0 = Math.min(state.startClientX, ev.clientX), x1 = Math.max(state.startClientX, ev.clientX);
      const y0 = Math.min(state.startClientY, ev.clientY), y1 = Math.max(state.startClientY, ev.clientY);
      const picked = projectSlots.filter((s) => {
        const c = projectSlotScreenCenter(s);
        return c && c.x >= x0 && c.x <= x1 && c.y >= y0 && c.y <= y1;
      });
      if (!picked.length) return;
      if (picked.length === 1) {
        // Só 1 pego dentro da janela: mesmo resultado de um clique simples
        // nele — mais previsível que "grupo de 1" (que a barra/o botão
        // direito nem tratam).
        selectProjectSlot(picked[0].id);
        return;
      }
      // Módulo já grupado: pega o GRUPO INTEIRO junto (mesma regra do
      // Ctrl+clique — ver toggleProjectMultiSelect), mesmo que só parte dele
      // tenha caído dentro da janela.
      const ids = new Set();
      picked.forEach((s) => {
        if (s.group_id) {
          projectSlots.filter((x) => x.group_id === s.group_id).forEach((x) => ids.add(x.id));
        } else {
          ids.add(s.id);
        }
      });
      projectMultiSelectIds = ids;
      if (typeof refreshProject3DMultiHighlight === 'function') refreshProject3DMultiHighlight();
      if (typeof refreshProjectGroupToolbar === 'function') refreshProjectGroupToolbar();
      return;
    }
    clearHold3DTimer();
    const state = projectDrag3DState;
    if (!state || state.pointerId !== ev.pointerId) {
      // Sem arraste em andamento, um pointerup limpo pode ser a 2ª batida de
      // um DUPLO TOQUE no ambiente (parede/chão) — ver handleRoomDoubleTap.
      if (ev.type === 'pointerup') handleRoomTapForDoubleTap(ev);
      return;
    }
    // SOLTAR O BOTÃO DIREITO NO MEIO DO GESTO DE CONECTAR FACE (2026-09-11)
    // não pode terminar o arraste do ESQUERDO — no mouse os dois botões
    // compartilham o MESMO pointerId (é o mesmo "ponteiro", só o botão que
    // muda), então o pointerup do direito bateria aqui em cima igualzinho ao
    // do esquerdo. ev.buttons é o retrato de quais botões CONTINUAM
    // pressionados depois desta mudança — bit 1 = esquerdo. Se ele ainda
    // estiver ligado, este pointerup é só do direito: ignora e deixa o
    // arraste vivo, sem mexer em projectDrag3DState.
    if (ev.type === 'pointerup' && (ev.buttons & 1)) return;
    projectDrag3DState = null;
    domEl.style.cursor = 'default';
    // Giro: some com o aviso e fecha o ciclo com um render de verdade (a
    // colisão da ilha usa a pegada girada, ver floorSlotFootprint).
    if (state.dragMode === 'rotate') {
      hideProjectRotateHud();
      // Girar muda a PEGADA no piso (90° troca largura por profundidade), então
      // o que estava dentro do quadrado pode ter passado a borda.
      const girado = projectSlots.find((s) => s.id === state.slotId);
      // Grupo girado: NÃO clampa membro por membro (empurrar um só pra dentro
      // da sala desmontaria o desenho do grupo).
      if (girado && isFloorSlot(girado) && !state.groupRotate && girado.attached_to_slot_id == null) clampFloorSlotIntoRoom(girado);
      // PEÇA CONECTADA GIRADA (29/11, Matt: "tô girando uma decoração mas ela
      // volta pra posição original"): o render recalcula a conectada a partir
      // da face do módulo de baixo e jogava o giro fora. Grava o giro novo
      // como giro da conexão (face de cima/baixo aceita giro); nas faces de
      // lado, que não giram, a peça passa a ficar solta, no lugar e ângulo novos.
      const girados = state.groupRotate
        ? state.groupRotate.membros.map((m) => projectSlots.find((x) => x.id === m.id)).filter(Boolean)
        : (girado ? [girado] : []);
      girados.forEach((gs) => {
        if (gs.attached_to_slot_id == null || !gs.attached_face) return;
        const face = gs.attached_face;
        if (face === 'py' || face === 'ny') {
          const alvo = projectSlots.find((x) => x.id === gs.attached_to_slot_id);
          const fr = alvo ? getSlotWorldFrame(alvo) : null;
          if (fr) {
            const baseDeg = (fr.rotY * 180) / Math.PI;
            gs.attached_rotation_offset_deg = ((((Number(gs.floor_rotation_deg || 0) - baseDeg) % 360) + 360) % 360);
            projectAnexadoSegueChao(gs);
            return;
          }
        }
        gs.attached_to_slot_id = null;
        gs.attached_face = null;
      });
      const idsGrupo = state.groupRotate ? new Set(state.groupRotate.membros.map((m) => m.id)) : null;
      renderProjectCanvas();
      if (idsGrupo) {
        projectMultiSelectIds = idsGrupo;
        if (typeof refreshProject3DMultiHighlight === 'function') refreshProject3DMultiHighlight();
      }
      refreshProject3DResizeArrows();
      markProjectDirty();
      return;
    }
    // Toque curto (soltou antes de engatar o arraste) = seleciona. É o
    // caminho normal do tap no iPad. As SETAS de redimensionamento (toque)
    // nascem exatamente daqui — pedido do usuário 2026-08-08: "clique rapido
    // no modulo mantem o vermelho envolta... ele abre setas pra
    // redimencionamento nos sentidos permitidos" (selectProjectSlot já
    // mantém o contorno; refreshProject3DResizeArrows desenha as setas).
    if (!state.moved) {
      if (ev.type !== 'pointercancel') {
        // CLIQUE PARADO: só é "selecionar" se o ponteiro estiver mesmo em cima
        // do módulo. Se não estiver, é "soltar".
        //
        // Sem esta conferência, clicar numa SETA de redimensionamento e não
        // arrastar re-selecionava o módulo — e a seta fica FORA do contorno
        // dele, exatamente no pedaço de parede onde a pessoa clica pra
        // desselecionar ("clico do ladinho dele na parede e não desclica").
        // O ramo de "clique no vazio" do pointerdown nunca era alcançado nesse
        // caso, porque a seta é testada antes e sai com return.
        //
        // Exceção no TOQUE via seta: lá o duplo toque na mesma seta estica o
        // módulo até o vizinho (2026-08-08, iPad) — desselecionar no primeiro
        // toque mataria a segunda batida. No mouse esse duplo clique deixa de
        // existir; arrastar a seta (que é o gesto principal) continua igual.
        // NO TOQUE, A CONFERÊNCIA É GRUDENTA (2026-08-13, iPad).
        //
        // O dedo não é preciso: o navegador reporta o CENTRO da área tocada, e
        // alguns milímetros fora do módulo bastam pra pickAssemblyAt devolver
        // null. Com a conferência simples, o toque curto (que é o gesto de
        // SELECIONAR no iPad) caía no "não tem módulo aqui" e DESSELECIONAVA —
        // é o "não fixa o vermelho após o clique" que o Matt relatou.
        // pickAssemblyAtSticky refaz o teste num anel em volta do ponto, que é
        // exatamente pra isso que ele existe (ver viewer3d_composition.js).
        const slopUp = (ev.pointerType === 'touch') ? PROJECT_STICKY_PICK_PX : 0;
        const sobre = ViewerProjectEdit.pickAssemblyAtSticky
          ? ViewerProjectEdit.pickAssemblyAtSticky(ev.clientX, ev.clientY, projectActiveWallIndex, state.slotId, slopUp)
          : (ViewerProjectEdit.pickAssemblyAt
            ? ViewerProjectEdit.pickAssemblyAt(ev.clientX, ev.clientY, projectActiveWallIndex)
            : null);
        // Conservador de propósito: só solta quando NÃO HÁ MÓDULO NENHUM sob o
        // ponteiro. Se houver outro módulo ali (seta desenhada por cima do
        // vizinho), mantém o comportamento antigo — desselecionar seria uma
        // surpresa pior que a de antes.
        // SETA NO MOUSE TAMBÉM (24/11, Matt: "ainda não consigo esticar até a
        // colisão com duplo clique na seta"): o 1º clique parado na seta
        // DESSELECIONAVA no mouse (a seta fica fora do módulo), as setas sumiam
        // e o 2º clique caía na parede — o duplo clique nunca chegava. Clique
        // na seta nunca solta a seleção, em toque ou mouse.
        const soltar = !sobre && !state.viaArrow;
        if (soltar) { deselectProjectSlot(); return; }
        selectProjectSlot(state.slotId);
        refreshProject3DResizeArrows();
      }
      return;
    }
    const slot = projectSlots.find((s) => s.id === state.slotId);
    if (slot && !isFloorSlot(slot)) {
      resolveProjectSlotDepth(slot, projectSlotsSameWallExcluding(slot));
    }
    // GRUPO: commit de verdade da posição dos outros membros — grava
    // x_mm/floor_x_mm/floor_z_mm de cada um (ver commitProjectGroupCoDrag),
    // ANTES do render final pra sair tudo junto num quadro só.
    if (slot) commitProjectGroupCoDrag(state, slot);
    renderProjectCanvas();
    refreshProject3DResizeArrows();
    markProjectDirty();
  };
  domEl.addEventListener('pointerup', endDrag3D);
  domEl.addEventListener('pointercancel', endDrag3D);
  // Rede de segurança (2026-08-13): soltar o botão FORA do canvas, trocar de
  // aba/janela no meio do arraste ou o navegador engolir o pointerup deixavam
  // o arraste eternamente vivo — o módulo continuava colado no ponteiro. Os
  // três caminhos agora terminam o gesto. finishProject3DDrag é o mesmo
  // endDrag3D, exposto pra quem está fora deste escopo (ver pointermove).
  finishProject3DDrag = endDrag3D;
  window.addEventListener('pointerup', endDrag3D);
  window.addEventListener('pointercancel', endDrag3D);
  window.addEventListener('blur', () => {
    if (projectDrag3DState) endDrag3D({ type: 'pointercancel', pointerId: projectDrag3DState.pointerId });
  });

  // ---------- ESTICAR O COMPRIMENTO DA PAREDE (setas, 2026-09-11) ----------
  // Estado PRÓPRIO, paralelo a projectDrag3DState (que é só de módulo) —
  // mesmo padrão de isolamento da régua manual (projectRulerDragRef) logo
  // abaixo no arquivo. Começa no pointerdown das setas 'wall-end-left'/
  // 'wall-end-right' (ver acima); pointermove/pointerup ficam aqui, sempre
  // ativos, sem interferir em nada do resto do arquivo.
  domEl.addEventListener('pointermove', (ev) => {
    if (!projectWallResize3DState || ev.pointerId !== projectWallResize3DState.pointerId) return;
    handleProjectWallResize3DMove(ev);
  });
  const endProjectWallResize3D = (ev) => {
    if (!projectWallResize3DState) return;
    if (ev && ev.pointerId != null && ev.pointerId !== projectWallResize3DState.pointerId) return;
    projectWallResize3DState = null;
    if (ViewerProjectEdit.highlightResizeArrow) ViewerProjectEdit.highlightResizeArrow(null);
    markProjectDirty();
  };
  domEl.addEventListener('pointerup', endProjectWallResize3D);
  domEl.addEventListener('pointercancel', endProjectWallResize3D);
  window.addEventListener('pointerup', endProjectWallResize3D);
  window.addEventListener('pointercancel', endProjectWallResize3D);

  // BOTÃO DIREITO = ABRE O MENU DO GRUPO (2026-09-03, Matt: "botao diretio
  // criar grupo"; refeito 2026-09-04 depois do relato "essa aba deve
  // aparecer so clicando com botao direito. e depois some" — ver comentário
  // grande em refreshProjectGroupToolbar/openProjectGroupToolbarAt,
  // portal-06c). Só faz algo com 2+ módulos na seleção múltipla (Ctrl+clique
  // solto, ou um grupo salvo já expandido pelo clique simples — ver
  // selectProjectSlot); com menos de 2, deixa o menu do sistema operacional
  // aparecer normal (não atrapalha quem só quer inspecionar a página).
  domEl.addEventListener('contextmenu', (ev) => {
    // REPOSICIONAR (RODADA 4, 2026-09-11) — checado ANTES de qualquer outra
    // coisa deste listener. Depois de um arraste com o botão direito (gesto
    // novo e independente, ver endProjectConnectDrag/projectConnectDragState
    // mais abaixo nesta função) que realmente engatou, soltar o botão dispara
    // este 'contextmenu' nativo — sem suprimir aqui, o menu do
    // Windows/Chrome abriria por cima da janela de Reposicionar recém-aberta.
    // Consome (zera) a flag sempre que ela estiver ligada, pra nunca vazar
    // pro próximo clique direito normal.
    if (projectConnectDragSuppressNextContextMenu) {
      projectConnectDragSuppressNextContextMenu = false;
      ev.preventDefault();
      return;
    }
    // CONECTAR FACE (2026-09-11) — enquanto um módulo está sendo segurado
    // pelo botão esquerdo, o botão direito virou "escolher parede/piso alvo"
    // (ver tentarConectarSlotArrastadoNaFace, definida mais abaixo nesta
    // função). A conexão acontece AQUI, no 'contextmenu', e não num
    // pointerdown de botão direito: log ao vivo (2026-09-11, touchpad do
    // Matt) mostrou que o toque de 2 dedos do touchpad do Windows NUNCA gera
    // um pointerdown com button===2 — só dispara este 'contextmenu' mesmo.
    // Fora de um arraste, este handler continua 100% como antes (menu de
    // grupo com 2+ selecionados, ou o menu do sistema operacional).
    if (projectDrag3DState) {
      ev.preventDefault();
      tentarConectarSlotArrastadoNaFace(ev.clientX, ev.clientY);
      return;
    }
    if (projectMultiSelectIds.size < 2) return;
    ev.preventDefault();
    if (typeof openProjectGroupToolbarAt === 'function') openProjectGroupToolbarAt(ev.clientX, ev.clientY);
  });

  // ---------- Duplo toque no ambiente (2026-08-08, iPad) ----------
  // "duplo clica na parede ele mostra a parede de frente. duplo clique no chao
  // mostra vista de cima". Duas batidas rápidas e próximas no MESMO tipo de
  // superfície contam como duplo toque; qualquer toque em cima de um módulo
  // não chega aqui (pickRoomSurfaceAt devolve null quando tem móvel na
  // frente, e além disso o pointerdown do módulo consome o gesto).
  // Onde o gesto ATUAL começou. Em captura (true) pra rodar antes de qualquer
  // outro handler deste canvas — só registra, não decide nada.
  let inicioGesto3D = null;
  domEl.addEventListener('pointerdown', (ev) => {
    inicioGesto3D = { x: ev.clientX, y: ev.clientY, button: ev.button };
  }, true);

  // ==========================================================================
  // CONECTAR MÓDULO À FACE (parede/piso) — botão direito DURANTE o arraste
  // ==========================================================================
  // Pedido do Matt (2026-09-11, referência Promob, confirmado com 2 vídeos):
  // "ao clicar no modulo e continuar clicando com botao esquerdo, e ao clicar
  // em qualquer objeto com botao direito quero que o modulo se conecte a face
  // do modulo/parede clicado [...] uma vez conectado o modulo vai andar nas
  // limitacoes dessa face". Ele escolheu (3 perguntas respondidas na sessão):
  // o botão direito só muda de função ENQUANTO o esquerdo está segurando um
  // módulo — fora disso continua pan de câmera/menu de grupo, sem mudança.
  //
  // RODADA 1 (esta): só parede e piso — reaproveita EXATAMENTE os mesmos
  // convertProjectSlotToWall/convertProjectSlotToFloor que já existem pro
  // arraste livre do toque longo (freeMode, ver handleProject3DFloorMove
  // acima) e pro auto-encosto por proximidade (projectWallToSnapFloorSlot).
  // A novidade aqui é só o GATILHO: um clique EXPLÍCITO com o botão direito,
  // que funciona no MOUSE (freeMode/auto-encosto por proximidade não cobrem
  // "quero mandar ESTE módulo pra ESTA parede especificamente, mesmo estando
  // longe ou do outro lado do ambiente"). Conectar num MÓDULO (não
  // parede/piso) fica pra rodada 2 — precisa de um jeito novo de guardar
  // "grudado na face de tal outro móvel" que ainda não existe no modelo de
  // dados (só existe wall_index e floor_x_mm/floor_z_mm hoje).
  //
  // A CONEXÃO DE VERDADE (chamada pelo 'contextmenu' acima, que é o evento
  // que dispara tanto num botão direito físico quanto no toque de 2 dedos
  // do touchpad — ver o comentário grande no 'contextmenu'). `function`
  // (não const) de propósito: hoisted, então pode ser chamada por um
  // listener definido ANTES dela no arquivo, sem depender de ordem.
  function tentarConectarSlotArrastadoNaFace(clientX, clientY) {
    const state = projectDrag3DState;
    // DIAGNÓSTICO TEMPORÁRIO (2026-09-11) — tirar assim que confirmado ao
    // vivo. Mesmo padrão do window.__legnoDebugPick (viewer3d_composition.js),
    // só que ligado direto porque a feature é nova.
    console.log('[legno conectarFace] tentando conectar', {
      temEstado: !!state,
      dragMode: state && state.dragMode,
      viaArrow: state && state.viaArrow,
      slotId: state && state.slotId,
      temPickRoomSurfaceAt: !!(ViewerProjectEdit && ViewerProjectEdit.pickRoomSurfaceAt)
    });
    // Só faz algo se JÁ existe um módulo sendo segurado pelo esquerdo (giro
    // e resize por seta ficam de fora de propósito — nenhum dos dois é
    // "mover", trocar de parede no meio de um giro não faz sentido físico).
    if (!state || state.viaArrow || state.dragMode === 'resize' || state.dragMode === 'rotate') return false;
    const slot = projectSlots.find((s) => s.id === state.slotId);
    if (!slot) return false;

    // RODADA 2 (2026-09-11) — tenta primeiro a face de OUTRO MÓDULO embaixo
    // do clique; só cai pra parede/piso (rodada 1, abaixo) se não achou
    // módulo nenhum ali. moduleFaceHit.slotId inválido (o próprio módulo
    // arrastado já é excluído dentro de pickModuleFaceAt via excludeSlotId;
    // alvo já anexado é recusado dentro de convertProjectSlotToModuleFace)
    // — nesses casos cai pro fallback de parede/piso normalmente.
    const moduleFaceHit = ViewerProjectEdit.pickModuleFaceAt
      ? ViewerProjectEdit.pickModuleFaceAt(clientX, clientY, state.slotId)
      : null;
    console.log('[legno conectarFace] resultado do pickModuleFaceAt', moduleFaceHit);
    // GRUPO (15/11): os outros módulos do grupo andam junto — nunca são alvo
    // de conexão (conectar o principal na face de um membro do próprio grupo
    // girava e desmontava tudo) e não tapam a parede/piso atrás deles.
    const idsDoGrupo = [state.slotId].concat((state.groupCoDrag || []).map((m) => m.id));
    const alvoEhDoGrupo = !!(moduleFaceHit && idsDoGrupo.includes(moduleFaceHit.slotId));
    // MODO OCUPAÇÃO (teste 02/12, ver portal-06b): botão direito na FRENTE de
    // um painel de parede = módulo vai pra frente do painel, continuando
    // módulo de parede (arrasta livre pela parede, ímãs normais, salva).
    const alvoPainel = moduleFaceHit && !alvoEhDoGrupo && !(state.groupCoDrag && state.groupCoDrag.length)
      && typeof projectOcupacaoAlvoPainel === 'function'
      ? projectSlots.find((s) => s.id === moduleFaceHit.slotId) : null;
    if (alvoPainel && projectOcupacaoAlvoPainel(alvoPainel, moduleFaceHit.faceKey) && projectOcupacaoAnexarNoPainel(slot, alvoPainel, moduleFaceHit.faceKey)) {
      state.onFloor = true;
      state.dragMode = 'move';
      state.grabOffsetFloorXMm = 0;
      state.grabOffsetFloorZMm = 0;
      state.prevFloorXMm = Number(slot.floor_x_mm || 0);
      state.prevFloorZMm = Number(slot.floor_z_mm || 0);
      renderProjectCanvas();
      state.group = ViewerProjectEdit.findGroupBySlotId(slot.id);
      if (state.group && ViewerProjectEdit.setHoverHighlight) ViewerProjectEdit.setHoverHighlight(state.group);
      refreshProjectGroupCoDragRefs(state);
      selectProjectSlot(slot.id);
      markProjectDirty();
      return true;
    }
    if (moduleFaceHit && !alvoEhDoGrupo && !(state.groupCoDrag && state.groupCoDrag.length) && convertProjectSlotToModuleFace(slot, moduleFaceHit.slotId, moduleFaceHit.faceKey)) {
      state.onFloor = true;
      state.dragMode = 'move';
      state.grabOffsetFloorXMm = 0;
      state.grabOffsetFloorZMm = 0;
      state.prevFloorXMm = Number(slot.floor_x_mm || 0);
      state.prevFloorZMm = Number(slot.floor_z_mm || 0);
      renderProjectCanvas();
      state.group = ViewerProjectEdit.findGroupBySlotId(slot.id);
      if (state.group && ViewerProjectEdit.setHoverHighlight) ViewerProjectEdit.setHoverHighlight(state.group);
      refreshProjectGroupCoDragRefs(state);
      selectProjectSlot(slot.id);
      markProjectDirty();
      return true;
    }

    const surface = ViewerProjectEdit.pickRoomSurfaceAt
      ? ViewerProjectEdit.pickRoomSurfaceAt(clientX, clientY, idsDoGrupo)
      : null;
    console.log('[legno conectarFace] resultado do pickRoomSurfaceAt', surface);
    if (!surface) return false; // não achou parede nem piso embaixo do clique — não faz nada
    if (surface.kind === 'wall' && Number.isFinite(Number(surface.wallIndex))) {
      const wallIndex = Number(surface.wallIndex);
      const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === wallIndex);
      if (!wallGeo) return false;
      const alongMm = ((surface.point.x - wallGeo.originX) * wallGeo.alongDirX
        + (surface.point.z - wallGeo.originZ) * wallGeo.alongDirZ) * 1000;
      // Modo ocupação (teste 02/12): botão direito na PAREDE volta a encostar
      // na parede (tira o "na frente do painel").
      if (typeof projectWallOcupacaoAtiva === 'function' && projectWallOcupacaoAtiva()) { slot.fineOffsetZMm = 0; slot.ocupacaoPainelId = null; }
      convertProjectSlotToWall(slot, wallIndex, alongMm - Number(slot.width_mm || 0) / 2, surface.point.y * 1000);
      state.onFloor = false;
      state.dragMode = 'move';
      state.liveWallIndex = wallIndex;
      state.prevXMm = Number(slot.x_mm || 0);
      state.prevYMm = Number(slot.floor_height_mm || 0);
      state.grabOffsetXMm = 0;
      state.grabOffsetYMm = 0;
      state.depthOffsetM = Number(slot.depth_mm || 0) / 2000;
      projectActiveWallIndex = wallIndex;
      refreshProjectWallTabs();
      refreshProjectWallWidthInput();
    } else if (surface.kind === 'floor') {
      convertProjectSlotToFloor(slot, surface.point.x * 1000, surface.point.z * 1000);
      state.onFloor = true;
      state.dragMode = 'move';
      state.grabOffsetFloorXMm = 0;
      state.grabOffsetFloorZMm = 0;
      state.prevFloorXMm = Number(slot.floor_x_mm || 0);
      state.prevFloorZMm = Number(slot.floor_z_mm || 0);
    } else {
      return false;
    }
    renderProjectCanvas();
    state.group = ViewerProjectEdit.findGroupBySlotId(slot.id);
    if (state.group && ViewerProjectEdit.setHoverHighlight) ViewerProjectEdit.setHoverHighlight(state.group);
    refreshProjectGroupCoDragRefs(state);
    selectProjectSlot(slot.id);
    markProjectDirty();
    return true;
  }

  // Botão direito FÍSICO de um mouse de verdade durante o arraste: só
  // trava o OrbitControls (RIGHT=PAN, ver setControlsEnabled em
  // viewer3d_composition.js) pra câmera não panar junto. A conexão em si
  // NÃO roda aqui (rodaria em DOBRO num mouse de verdade, que dispara
  // pointerdown E contextmenu pro mesmo clique) — só no 'contextmenu'
  // acima, que é o único evento garantido nos dois casos (mouse E o toque
  // de 2 dedos do touchpad, que nunca chega a gerar este pointerdown com
  // button===2 — confirmado por log ao vivo em 2026-09-11).
  domEl.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 2) return;
    const state = projectDrag3DState;
    if (!state || state.viaArrow || state.dragMode === 'resize' || state.dragMode === 'rotate') return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
  }, true);

  // O MESMO pointerup chegava aqui DUAS VEZES — e era isso que fazia UM clique
  // valer por dois (2026-08-13).
  //
  // endDrag3D está registrado no canvas E na window (a rede de segurança pro
  // arraste que perdia o pointerup fora do canvas). Como o evento do canvas
  // BORBULHA até a window, os dois listeners recebem o MESMO objeto de evento:
  // a primeira passagem gravava lastRoomTap, a segunda encontrava esse registro
  // com 0ms e 0px de diferença e concluía "duplo toque". Resultado: um clique
  // na parede já jogava a câmera pra frente dela.
  //
  // Comparar a IDENTIDADE do evento resolve independente de quantos listeners
  // chamem — e não depende de qual deles chega primeiro.
  let ultimoEventoRoomTap = null;
  function handleRoomTapForDoubleTap(ev) {
    if (ev === ultimoEventoRoomTap) return;
    ultimoEventoRoomTap = ev;
    if (projectCameraModeOn && ev.pointerType === 'touch') return;
    // SÓ CLIQUE ESQUERDO, E SÓ CLIQUE PARADO (2026-08-13).
    //
    // Relato do Matt: "quando rotaciono com o scroll do mouse, ao soltar ele
    // vai pro frontal da parede que o mouse tá". Era isto: girar é o botão do
    // MEIO, e o pointerup dele caía aqui como se fosse um toque no ambiente.
    // Duas rotações seguidas viravam um "duplo toque" e a câmera pulava pra
    // frente da parede — no meio de um gesto de câmera, que é o pior momento
    // possível.
    //
    // O movimento também importa: soltar o botão depois de arrastar 300px não
    // é clique, é o fim de um giro/pan. 6px é a mesma ordem de grandeza do
    // limiar de clique do arraste de módulo (PROJECT_CLICK_MOVE_THRESHOLD_PX).
    //
    // Zerar lastRoomTap (em vez de só sair) é de propósito: um giro no meio de
    // dois cliques quebra a sequência, senão o segundo clique casaria com um
    // primeiro de antes da rotação.
    if (ev.button !== 0) { lastRoomTap = null; return; }
    if (inicioGesto3D && (inicioGesto3D.button !== 0
      || Math.hypot(ev.clientX - inicioGesto3D.x, ev.clientY - inicioGesto3D.y) > 6)) {
      lastRoomTap = null;
      return;
    }
    // CLIQUE NA SETA NÃO É CLIQUE NA PAREDE (24/11, Matt: "duplo clique nessa
    // seta, mesmo marcada, não estica o móvel, mas sim busca o frontal da
    // parede"). A seta é desenhada por cima, mas o pickRoomSurfaceAt atravessa
    // ela e acha a parede atrás — o duplo clique na seta virava também o duplo
    // clique na parede e a câmera pulava. Seta embaixo do ponteiro = não conta.
    if (ViewerProjectEdit.pickResizeArrowAt && ViewerProjectEdit.pickResizeArrowAt(ev.clientX, ev.clientY)) {
      lastRoomTap = null;
      return;
    }
    const surface = ViewerProjectEdit.pickRoomSurfaceAt
      ? ViewerProjectEdit.pickRoomSurfaceAt(ev.clientX, ev.clientY)
      : null;
    if (!surface) { lastRoomTap = null; return; }
    const now = Date.now();
    const prev = lastRoomTap;
    lastRoomTap = { t: now, x: ev.clientX, y: ev.clientY, kind: surface.kind, wallIndex: surface.wallIndex };
    if (!prev || prev.kind !== surface.kind) return;
    if (now - prev.t > ROOM_DOUBLE_TAP_MS) return;
    if (Math.hypot(ev.clientX - prev.x, ev.clientY - prev.y) > ROOM_DOUBLE_TAP_PX) return;
    lastRoomTap = null;
    // Rebaixar paredes no modo MANUAL (15/12): os 2 cliques na parede são pra
    // rebaixar/subir — não pode também pular a câmera pra frente da parede.
    if (surface.kind === 'wall') {
      let modoRebaixar = null;
      try { modoRebaixar = localStorage.getItem('legno.portal.rebaixarParedes'); } catch (e) { /* ok */ }
      if (modoRebaixar === 'manual') return;
    }
    applyRoomDoubleTap(surface);
  }

  function applyRoomDoubleTap(surface) {
    if (surface.kind === 'floor') {
      // CHÃO → A CÂMERA FOCA NO PONTO CLICADO (2026-08-13).
      //
      // Antes isto trocava a tela inteira pra Vista Superior 2D. Virou
      // problema quando o Matt ficou clicando na cena pra desselecionar um
      // módulo: dois cliques seguidos no chão jogavam ele numa OUTRA VISTA
      // sem querer. E não era o que ele pediu agora — "2 cliques rápidos pra
      // a câmera focar, tanto chão quanto paredes".
      //
      // Continua dando pra ir pra Vista Superior pelo botão "Top" ali em cima,
      // que é onde se procura por isso.
      //
      // Ângulo: bem de cima, mas não a prumo (y bem maior que z). A prumo o
      // desenho perde a noção de profundidade e o giro fica imprevisível perto
      // do polo. A distância atual da câmera é mantida (frameDirection sem
      // distOverride) — é aproximação de FOCO, não de zoom.
      if (ViewerProjectEdit.frameDirection && surface.point) {
        ViewerProjectEdit.frameDirection({ x: 0, y: 1, z: 0.35 }, surface.point);
      }
      return;
    }
    // Parede → vira a câmera pra encarar essa parede de frente. A parede
    // também vira a ATIVA (mesmo efeito das abas de parede), senão o
    // raycasting continuaria preferindo a anterior perto do canto (ver
    // preferredWallIndex em pickAssemblyAt).
    const idx = Number(surface.wallIndex);
    if (!Number.isFinite(idx)) return;
    const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === idx);
    if (!wallGeo) return;
    projectActiveWallIndex = idx;
    refreshProjectWallTabs();
    refreshProjectWallWidthInput();
    renderProjectCanvas();
    if (ViewerProjectEdit.frameDirection) {
      // Câmera na frente da parede (sentido CONTRÁRIO ao intoDir dela, que
      // aponta pra dentro do ambiente), na MESMA altura do alvo — de frente,
      // em paralelo, sem inclinação. O alvo já fica a meia altura do pé
      // direito (não no chão), então não precisa de nenhum viés extra pra
      // "não ficar rente ao chão".
      //
      // y do dir ERA 0.18 (câmera de propósito um pouco ACIMA do alvo).
      // Matt, 2026-09-07: "nao consigo enxergar uma parede de frente de
      // forma paralela, a camera sempre fica acima do ponto, limitada a
      // descer um pouco mais" — esse viés de 0.18 é exatamente o que
      // impedia a vista frontal/paralela de verdade, mesmo já enquadrando
      // na parede certa. Zerado: a câmera some pro nível do alvo, olhando
      // reto pra parede. (Ver também o teto do orbit manual, maxPolarAngle,
      // em viewer3d_composition.js — subiu de 0.49 pra 0.499 pelo mesmo
      // motivo, pra girar manualmente até quase o paralelo também.)
      //
      // O ALVO é O PONTO CLICADO, não mais o centro da parede (2026-08-13):
      // "2 cliques rápidos pra a câmera FOCAR". Numa parede de 4m, mirar o
      // centro dela quando a pessoa clicou na ponta não é focar. Só a ALTURA
      // continua vindo do meio do pé direito — o ponto clicado no rodapé
      // deixaria a câmera olhando pro chão.
      const midAlongM = wallGeo.widthM / 2;
      const centro = {
        x: wallGeo.originX + wallGeo.alongDirX * midAlongM,
        z: wallGeo.originZ + wallGeo.alongDirZ * midAlongM
      };
      const target = {
        x: surface.point ? surface.point.x : centro.x,
        y: (roomSettings.ceiling_mm / 1000) / 2,
        z: surface.point ? surface.point.z : centro.z
      };
      ViewerProjectEdit.frameDirection({ x: wallGeo.intoDirX, y: 0, z: wallGeo.intoDirZ }, target);
    }
  }

  // GIRAR EM TORNO DO MÓDULO SELECIONADO (2026-08-12)
  // "quero chegar bem perto e rotacionar perto do movel sem perder ele do
  // centro da tela." O giro do OrbitControls acontece em volta do ALVO, que é
  // o centro do ambiente — de perto, o raio é tão grande que o móvel sai da
  // tela no primeiro movimento. Aqui, no instante em que o giro COMEÇA (botão
  // do meio, ver mouseButtons em viewer3d_composition.js), o alvo é
  // recentralizado no módulo selecionado. É um pan, não um giro: a cena não
  // salta, o móvel só desliza pro meio e o giro passa a ser em volta dele.
  // 14/10: o giro passou pra MEIO + DIREITO (o meio sozinho agora move a
  // cena) — o viewer avisa o início do giro com 'legno:orbitrotatestart'
  // (attachCustomMouseNav, viewer3d_composition.js). Recentralizar no
  // pointerdown do meio faria a cena pular a cada simples pan.
  // DESLIGADO 02/11 (Matt: "isso está mais confundindo do que ajudando, pode
  // deixar sempre a rotação com foco no mouse"): o giro agora é em volta do
  // ponto sob o cursor (navPivot, viewer3d_composition.js). Listener mantido
  // só pra ficar fácil voltar: troque o `return;` abaixo.
  domEl.addEventListener('legno:orbitrotatestart', () => {
    return;
    if (selectedProjectSlotId == null) return;
    if (!ViewerProjectEdit.centerOrbitOnGroup) return;
    const g = ViewerProjectEdit.findGroupBySlotId(selectedProjectSlotId);
    if (g) ViewerProjectEdit.centerOrbitOnGroup(g);
  });

  // ==========================================================================
  // REPOSICIONAR — botão direito ARRASTANDO de um módulo pro outro (RODADA 4,
  // 2026-09-11, referência Promob com 2 prints do diálogo "Reposicionar")
  // ==========================================================================
  // Matt: "ao clicar no modulo com botao direito (direto) [...] agrega a
  // seguinte funcao. ao clicar botao direito no modulo e arrastar o botao e
  // soltar em outro modulo/objeto, abre uma janela igual a essa 'anexa' e
  // ali podemos conectar 2 modulos/objeto de uma forma muito mais simples.
  // ele ja carrega os imas pra alinhar os objetos em sintonia." Fechado
  // explicitamente com ele (3 perguntas respondidas nesta sessão):
  //   1. É uma função NOVA, INDEPENDENTE da que já existe (segurar esquerdo +
  //      botão direito na face, RODADA 2 — "essa nao mexa mais"). As duas
  //      convivem: esta aqui só entra em ação quando aquela NÃO está ativa
  //      (ver `if (projectDrag3DState) return;` abaixo).
  //   2. Libera giro (rotationOffsetDeg, ver computeModuleFaceAttachmentTransform)
  //      — só tem efeito físico nas faces HORIZONTAIS (topo/fundo), ver o
  //      comentário grande lá; nas 4 faces verticais o campo do diálogo fica
  //      desabilitado (não dá pra representar “girado saindo do plano” com o
  //      motor de rotação em Y único que este sistema tem).
  //   3. "Posições Salvas" (o dropdown do Promob) fica de fora desta entrega
  //      — só a posição/giro numéricos + OK, a pedido do próprio Matt.
  //
  // GESTO: botão direito pressionado DIRETO num módulo (sem precisar segurar
  // o esquerdo antes) + arrastar + soltar em cima de outro módulo/objeto.
  // Hoje, botão direito pressionado (fora de módulo nenhum) é o PAN nativo do
  // OrbitControls (`mouseButtons.RIGHT = THREE.MOUSE.PAN`, ver
  // setControlsEnabled em viewer3d_composition.js) — Matt confirmou que isso
  // continua assim ("por enquanto botao direito pressionado so desloca
  // tela"). Por isso o pointerdown abaixo roda em CAPTURA (mesmo motivo do
  // botão do meio acima: precisa decidir ANTES do OrbitControls consumir o
  // botão) e só assume o gesto quando a raycast acerta um módulo — caso
  // contrário, sai sem preventDefault/desligar controles e o pan de sempre
  // continua funcionando exatamente igual.
  let projectConnectDragState = null;
  domEl.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 2) return;
    if (projectDrag3DState) return; // já tem um arraste do ESQUERDO ativo — é a função ANTIGA (RODADA 2), não mexe
    const hit = ViewerProjectEdit.pickAssemblyAtSticky
      ? ViewerProjectEdit.pickAssemblyAtSticky(ev.clientX, ev.clientY, projectActiveWallIndex, selectedProjectSlotId, 0)
      : null;
    if (!hit || !hit.slotId) return; // fora de módulo nenhum: deixa o pan nativo de sempre
    ev.preventDefault();
    if (ViewerProjectEdit.setControlsEnabled) ViewerProjectEdit.setControlsEnabled(false);
    try { domEl.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
    projectConnectDragState = {
      pointerId: ev.pointerId,
      slotId: hit.slotId,
      startClientX: ev.clientX,
      startClientY: ev.clientY,
      moved: false
    };
  }, true); // captura — mesmo motivo do botão do meio acima

  domEl.addEventListener('pointermove', (ev) => {
    const st = projectConnectDragState;
    if (!st || ev.pointerId !== st.pointerId) return;
    if (!st.moved) {
      const dPx = Math.hypot(ev.clientX - st.startClientX, ev.clientY - st.startClientY);
      if (dPx >= PROJECT_CLICK_MOVE_THRESHOLD_PX) st.moved = true;
    }
    // Prévia leve: acende o contorno de hover no módulo/objeto embaixo do
    // ponteiro (mesmo destaque que já existe pra QUALQUER hover na cena, ver
    // setHoverHighlight/updateHoverHighlight) — dá o feedback de "é aqui que
    // vou soltar", sem reconstruir a cena a cada frame. Sem highlight da
    // FACE específica ainda (ficaria pra uma 2ª rodada desta feature nova,
    // se o Matt pedir mais precisão visual durante o arraste).
    if (st.moved && ViewerProjectEdit.pickAssemblyAt && ViewerProjectEdit.setHoverHighlight) {
      const under = ViewerProjectEdit.pickAssemblyAt(ev.clientX, ev.clientY, projectActiveWallIndex);
      if (under && under.slotId !== st.slotId && under.group) ViewerProjectEdit.setHoverHighlight(under.group);
    }
  });

  // Suprime o menu de contexto NATIVO logo depois de um arraste deste gesto
  // que realmente engatou (moved=true) — sem isso, soltar o botão direito
  // depois de arrastar abriria o menu do Windows/Chrome por cima da janela
  // de Reposicionar que acabou de abrir. Setado em endProjectConnectDrag
  // abaixo, consumido (e sempre zerado) no primeiro 'contextmenu' seguinte —
  // checado ANTES de qualquer outra lógica do listener de baixo (RODADA
  // 1/2, conectar em parede/piso — continua 100% como estava).
  let projectConnectDragSuppressNextContextMenu = false;
  const endProjectConnectDrag = (ev) => {
    const st = projectConnectDragState;
    if (!st || ev.pointerId !== st.pointerId) return;
    projectConnectDragState = null;
    if (ViewerProjectEdit.setControlsEnabled) ViewerProjectEdit.setControlsEnabled(true);
    ViewerProjectEdit.updateHoverHighlight && ViewerProjectEdit.updateHoverHighlight();
    if (!st.moved) return; // clique parado com botão direito: nada de novo, comportamento de sempre
    projectConnectDragSuppressNextContextMenu = true;
    const targetHit = ViewerProjectEdit.pickModuleFaceAt
      ? ViewerProjectEdit.pickModuleFaceAt(ev.clientX, ev.clientY, st.slotId)
      : null;
    if (!targetHit) return; // soltou fora de qualquer módulo válido: cancela sem abrir nada
    if (typeof beginProjectReposicionarFromDrag === 'function') {
      beginProjectReposicionarFromDrag(st.slotId, targetHit.slotId, targetHit.faceKey, ev.clientX, ev.clientY);
    }
  };
  domEl.addEventListener('pointerup', endProjectConnectDrag);
  domEl.addEventListener('pointercancel', endProjectConnectDrag);
  // RODADA 19 (15/09) — REDE DE SEGURANÇA (mesmo padrão de endDrag3D/
  // finishProject3DDrag acima, "soltar o botão FORA do canvas, trocar de
  // aba/janela no meio do arraste ou o navegador engolir o pointerup
  // deixavam o arraste eternamente vivo") que esta função NUNCA tinha
  // ganhado. Matt: "console f12 nao aparece erro nenhum, por que ele nem
  // obedece o clique da direita mais... ele ignora completamente" — bate
  // exatamente com este buraco: se o pointerup do botão direito nunca
  // chegar em domEl (perdido pelo navegador, solto fora da janela, troca de
  // foco no meio do arraste), `endProjectConnectDrag` nunca roda,
  // `ViewerProjectEdit.setControlsEnabled(true)` nunca é chamado de volta —
  // a câmera fica com o botão direito PERMANENTEMENTE desligado (pan nunca
  // mais funciona) e `projectConnectDragState` fica preso, sem crash nenhum
  // pra aparecer no console (por isso "nao aparece erro nenhum" bateu
  // certinho com o relato). Sem isto, só um F5 (que reinicia
  // ViewerProjectEdit do zero) resolvia — mesmo sintoma de "libera mais um"
  // relatado antes pro bug de conectar módulo-em-módulo.
  window.addEventListener('pointerup', endProjectConnectDrag);
  window.addEventListener('pointercancel', endProjectConnectDrag);

  // Ponteiro saiu do canvas sem estar arrastando nada — devolve o cursor
  // padrão. NÃO apaga o contorno vermelho: ele é a seleção (2026-08-12), e
  // era justamente isso que fazia o módulo "perder o vermelho" e o Matt
  // perder o controle do que estava editando.
  // RÉGUA MANUAL (2026-09-07) — solta o ponto arrastado (se algum) e some com
  // a prévia de hover. Ouvido no domEl (mesmo padrão de endDrag3D acima) e
  // também na window, porque um arraste com setPointerCapture pode soltar o
  // botão fora da área do canvas.
  const endProjectRulerDragEvt = () => {
    if (projectRulerDragRef) endProjectRulerPointDrag();
    if (projectRulerOffsetDragRef) endProjectRulerOffsetDrag();
  };
  domEl.addEventListener('pointerup', endProjectRulerDragEvt);
  domEl.addEventListener('pointercancel', endProjectRulerDragEvt);
  window.addEventListener('pointerup', endProjectRulerDragEvt);
  window.addEventListener('pointercancel', endProjectRulerDragEvt);

  domEl.addEventListener('pointerleave', () => {
    if (projectRulerModeOn) clearProjectRulerHover();
    if (projectDrag3DState) return; // durante um arraste de verdade, mantém (setPointerCapture já garante os eventos)
    domEl.style.cursor = 'default';
  });
}

// Esticar módulo na Vista de Canto 3D (ver classificação dragMode/resizeAxis
// no pointerdown de attachProject3DEditDrag acima) — mesma matemática de
// "borda arrastada" da Vista Frontal 2D (ver attachProjectSlotResizeHandle/
// pointermove documentado ali: updateProjectSlotDimension/
// updateProjectSlotWidthFromLeft, com snapProjectEdge pro ímã), só trocando
// "delta de pixel de tela" por "coordenada absoluta (mm) do raio do ponteiro
// no plano da parede", igual ao arrastar/mover acima. Ao contrário do mover
// (que só atualiza o Group direto, sem re-renderizar a cena inteira a cada
// frame), esticar PRECISA reconstruir a geometria de verdade — não dá pra
// só "escalar" o Group (portas/dobradiças/espessura de peça não devem
// esticar junto) — então updateProjectSlotDimension/updateProjectSlotWidthFromLeft
// chamam renderProjectCanvas() normalmente a cada pointermove, reconstruindo
// a cena (mais pesado que mover, mas correto).
// Arrastar um módulo ANEXADO NA FACE de outro módulo (2026-09-11, "RODADA
// 3" — ver o comentário grande no pointerdown, em attachProject3DEditDrag,
// que arma projectDrag3DState.grabOffsetSlideRightMm/UpMm). Matt, depois da
// rodada 2 ter deixado isto travado de propósito: "quando um modulo/objeto
// esta ligado no outro, ele deve poder se mexer pra cima pra baixo pros
// lados. os 2 eixos deve correr livre ate os limites desse modulo/objeto
// amarelo. agora ele esta travado."
//
// Plano de arraste = o PLANO DA FACE do alvo (não o piso do ambiente — não
// faz sentido pra uma face vertical), lido via
// ViewerProjectEdit.intersectPlaneAtClient com centro/normal de
// getModuleFaceGeometry. O ponto de interseção é projetado nos eixos
// right/up da PRÓPRIA face (mesma decomposição do grab no pointerdown) pra
// virar 2 coordenadas 1D (rightM/upM a partir do canto de referência,
// ver projectFaceCorner) — dá pra clampar cada eixo independente, sem se
// preocupar com a orientação 3D real da face.
//
// O clamp de verdade mora dentro de computeModuleFaceAttachmentTransform
// (única fonte da conta "até onde pode ir" — ver o comentário grande lá):
// aqui só monta o deslize PEDIDO (grabOffset + posição atual do ponteiro) e
// grava de volta o deslize JÁ CLAMPADO que a função devolve, nunca o pedido
// cru — assim um arraste que tenta passar da borda simplesmente para na
// borda, sem "elástico" nem posição inconsistente.
//
// Mesmo padrão de preview barato de todo outro arraste desta função
// (handleProject3DFloorMove, handleProjectWallResize3DMove): grava os
// campos do slot E desloca o Group direto a cada frame, sem reconstruir a
// cena — só o soltar (endDrag3D, sem handling extra: nenhum caminho de
// volta/reconexão automática aqui, isso é só o botão direito) dispara um
// render de verdade.
function handleProjectAttachedFaceMove(state, slot, ev) {
  const target = projectSlots.find((s) => s.id === slot.attached_to_slot_id);
  const targetFrame = target ? getSlotWorldFrame(target) : null;
  const g = targetFrame ? getModuleFaceGeometry(targetFrame, slot.attached_face) : null;
  if (!g) return; // alvo sumiu no meio do arraste — resolveModuleFaceAttachments decide no próximo render
  const corner = projectFaceCorner(g);
  const facePt = ViewerProjectEdit.intersectPlaneAtClient(
    ev.clientX, ev.clientY,
    { x: g.center.x, y: g.center.y, z: g.center.z },
    { x: g.normal.x, y: g.normal.y, z: g.normal.z }
  );
  if (!facePt) return;
  const rightM = (facePt.x - corner.x) * g.right.x + (facePt.y - corner.y) * g.right.y + (facePt.z - corner.z) * g.right.z;
  const upM = (facePt.x - corner.x) * g.up.x + (facePt.y - corner.y) * g.up.y + (facePt.z - corner.z) * g.up.z;
  if (state.reancora) {
    state.reancora = false;
    state.grabOffsetSlideRightMm = Number(slot.attached_slide_right_mm || 0) - rightM * 1000;
    state.grabOffsetSlideUpMm = Number(slot.attached_slide_up_mm || 0) - upM * 1000;
  }
  let wantRightM = rightM + (Number(state.grabOffsetSlideRightMm || 0) / 1000);
  let wantUpM = upM + (Number(state.grabOffsetSlideUpMm || 0) / 1000);
  // Modo ocupação (teste 02/12): filho de painel arrasta LIVRE além da face
  // amarela, com ímã nas bordas do painel (dentro e fora).
  const livreOcupacao = !!slot.attached_via_ocupacao
    && typeof projectWallOcupacaoAtiva === 'function' && projectWallOcupacaoAtiva();
  if (livreOcupacao && !(typeof projectEixoPreciso === 'function' && projectEixoPreciso())) {
    const isH = (slot.attached_face === 'py' || slot.attached_face === 'ny');
    const cw = Number(slot.width_mm || 0) / 1000;
    const ch = (isH ? Number(slot.depth_mm || 0) : Number(slot.height_mm || 0)) / 1000;
    const raio = (typeof PROJECT_SNAP_3D_MM !== 'undefined' ? PROJECT_SNAP_3D_MM : 30) / 1000;
    const ima = (v, cands) => { let b = v, d = raio; cands.forEach((c) => { const k = Math.abs(c - v); if (k <= d) { d = k; b = c; } }); return b; };
    wantRightM = ima(wantRightM, [0, g.width - cw, -cw, g.width]);
    wantUpM = ima(wantUpM, [0, g.height - ch, -ch, g.height]);
  }
  // TRAVA DE EIXO também na peça conectada (23/12)
  if (typeof projectEixoFace === 'function') { const tr = projectEixoFace(state, slot, g, wantRightM, wantUpM); wantRightM = tr.r; wantUpM = tr.u; }

  // RODADA 17 (12/09) - `freePosition` FORÇADO em `false` aqui, não mais
  // `!!slot.attached_free_position`. Matt (12/09): "depois que eu coloco o
  // modulo e dou ok, com botao esquerdo eu posso mover ele pra qualquer
  // lado sem nenhuma restricao. isso nao pode acontecer ele so pode mexer
  // nos 2 sentidos que peguem na tela amarela" - confirmado pra TODO módulo
  // do ambiente, e reproduzido de novo (12/09) especificamente "quando eu
  // conecto a outro modulo". CAUSA: todo slot que passa pelo Reposicionar
  // fica com `attached_free_position=true` pra SEMPRE (ver
  // beginProjectReposicionarFromDrag) - de propósito, pra permitir digitar/
  // arrastar na TELA do Reposicionar valores ALÉM da face do alvo (RODADA 7,
  // "X: -762 pra encostar um do lado do outro"). Mas esta função é o
  // arraste com o ESQUERDO na cena 3D DEPOIS de fechar o Reposicionar - lia
  // o MESMO `attached_free_position`, então herdava o "sem limite" da tela
  // de reposicionar, deixando o módulo deslizar (nos 2 eixos da face, nunca
  // saindo do plano dela) MUITO além do contorno do alvo, parecendo "sem
  // nenhuma restrição". FIX: este arraste específico sempre clampa (`false`
  // fixo), igual ao gesto antigo (segurar-esquerdo+botão-direito, que nunca
  // teve esse problema) - "os 2 eixos deve correr livre ATE OS LIMITES
  // desse modulo/objeto amarelo" (pedido original da RODADA 3) volta a
  // valer pra TODO módulo anexado, veio ele de onde vier. A tela do
  // Reposicionar (`applyValues`/`resolveModuleFaceAttachments`, que
  // recalcula a cada render pra "seguir o pai") continuam lendo
  // `attached_free_position` normalmente - só ESTE arraste 3D mudou. Efeito
  // colateral aceito: um módulo posicionado de propósito ao lado/acima/
  // abaixo do alvo (via Reposicionar, fora do contorno dele) vai "saltar"
  // de volta pro contorno na primeira vez que for arrastado com o esquerdo
  // na cena 3D - avisar o Matt disso e reverter se ele não quiser.
  const result = computeModuleFaceAttachmentTransform(
    targetFrame, slot.attached_face,
    Number(slot.width_mm || 0), Number(slot.height_mm || 0), Number(slot.depth_mm || 0),
    wantRightM, wantUpM,
    Number(slot.attached_slide_normal_mm || 0) / 1000, // RODADA 9 — este arraste direto na 3D não mexe no 3º eixo, passado intacto
    Number(slot.attached_rotation_offset_deg || 0), // deslize não mexe no giro (RODADA 4) — passado intacto
    livreOcupacao // RODADA 17 — sempre clampado... exceto filho de painel no modo ocupação (02/12)
  );
  if (!result) return;
  slot.floor_x_mm = result.xMm;
  slot.floor_z_mm = result.zMm;
  slot.floor_height_mm = result.floorHeightMm;
  slot.floor_rotation_deg = result.rotationDeg;
  slot.attached_slide_right_mm = result.slideRightM * 1000;
  slot.attached_slide_up_mm = result.slideUpM * 1000;
  slot.attached_slide_normal_mm = result.slideNormalM * 1000;
  if (livreOcupacao && typeof projectOcupacaoLimitarNoAmbiente === 'function') projectOcupacaoLimitarNoAmbiente(slot);
  if (state.group) {
    state.group.position.set(Number(slot.floor_x_mm) / 1000, Number(slot.floor_height_mm) / 1000, Number(slot.floor_z_mm) / 1000);
    ViewerProjectEdit.updateHoverHighlight();
  }
}

// Arrastar um módulo ILHA pelo PISO (2026-08-08) — contraparte de "mover ao
// longo da parede" pro caso em que o móvel não está preso a parede nenhuma.
// Duas diferenças de fundo: o plano de arraste é horizontal (y=0, ver
// projectFloorPointMm) e a posição guardada é o CENTRO do módulo, não a borda
// esquerda. Igual ao mover de parede, o Group é reposicionado direto a cada
// frame (sem reconstruir a cena) e só o soltar dispara um render de verdade.
// Alvos do ímã entre paredes (ver handle de mover na parede): cada módulo de
// OUTRA parede (ou ilha) cuja caixa de colisão fica na faixa de profundidade
// desta parede vira um pseudo-slot {x_mm, width_mm, floor_height_mm,
// height_mm} com o trecho que ele ocupa AO LONGO desta parede.
const PROJECT_SNAP_CANTO_MM = 60;
function projectCrossWallSnapTargets(slot, wallGeo) {
  if (typeof projectSlotCollisionBox3D !== 'function') return [];
  const ox = wallGeo.originX * 1000, oz = wallGeo.originZ * 1000;
  const prof = Number(slot.depth_mm || 0) + 60;
  const out = [];
  (projectSlots || []).forEach((s) => {
    if (s.id === slot.id) return;
    if (slot.group_id && s.group_id === slot.group_id) return; // grupo anda junto (15/11)
    if (typeof projectMultiSelectIds !== 'undefined' && projectMultiSelectIds.size >= 2 && projectMultiSelectIds.has(slot.id) && projectMultiSelectIds.has(s.id)) return;
    if (!isFloorSlot(s) && Number(s.wall_index || 0) === Number(wallGeo.wallIndex)) return;
    if (typeof isProjectWallStructureSlot === 'function' && isProjectWallStructureSlot(s)) return;
    const b = projectSlotCollisionBox3D(s, null, slot);
    if (!b) return;
    const ax = Math.cos(b.angleRad), az = Math.sin(b.angleRad), ix = -az, iz = ax;
    let aMin = Infinity, aMax = -Infinity, iMin = Infinity, iMax = -Infinity;
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sa, si]) => {
      const px = b.cx + ax * b.halfAlongMm * sa + ix * b.halfIntoMm * si - ox;
      const pz = b.cz + az * b.halfAlongMm * sa + iz * b.halfIntoMm * si - oz;
      const al = px * wallGeo.alongDirX + pz * wallGeo.alongDirZ;
      const it = px * wallGeo.intoDirX + pz * wallGeo.intoDirZ;
      aMin = Math.min(aMin, al); aMax = Math.max(aMax, al);
      iMin = Math.min(iMin, it); iMax = Math.max(iMax, it);
    });
    if (iMax < 1 || iMin > prof) return; // longe da faixa desta parede
    out.push({ x_mm: aMin, width_mm: aMax - aMin, floor_height_mm: b.yMin, height_mm: b.yMax - b.yMin });
  });
  return out;
}

function handleProject3DFloorMove(state, slot, ev) {
  // MÓDULO ANEXADO A OUTRO MÓDULO — não deveria mais chegar aqui (RODADA 3
  // desviou pra handleProjectAttachedFaceMove logo no pointermove, ver
  // attachProject3DEditDrag); guarda defensiva mantida só pra nunca gravar
  // floor_x/z_mm de mundo "livre" por cima de um módulo anexado, caso algum
  // caminho novo esqueça de checar antes de chamar esta função.
  if (slot.attached_to_slot_id != null) return;
  // Caminho de VOLTA do arraste livre (toque longo): largar a ilha em cima de
  // uma parede a "encosta" nela de novo, virando módulo de parede. Simétrico
  // ao trecho parede→chão no pointermove (ver freeMode lá).
  if (state.freeMode && ViewerProjectEdit.pickRoomSurfaceAt) {
    // Mesmo motivo do caminho parede→chão: a ilha arrastada tapa a parede
    // atrás dela e precisa ser ignorada no teste.
    const surface = ViewerProjectEdit.pickRoomSurfaceAt(ev.clientX, ev.clientY, state.slotId);
    if (surface && surface.kind === 'wall' && Number.isFinite(Number(surface.wallIndex))) {
      const wallIndex = Number(surface.wallIndex);
      const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === wallIndex);
      if (wallGeo) {
        const alongMm = ((surface.point.x - wallGeo.originX) * wallGeo.alongDirX
          + (surface.point.z - wallGeo.originZ) * wallGeo.alongDirZ) * 1000;
        convertProjectSlotToWall(slot, wallIndex, alongMm - Number(slot.width_mm || 0) / 2, surface.point.y * 1000);
        state.onFloor = false;
        state.liveWallIndex = wallIndex;
        state.prevWallIndex = wallIndex;
        state.prevXMm = Number(slot.x_mm || 0);
        state.prevYMm = Number(slot.floor_height_mm || 0);
        state.grabOffsetXMm = 0;
        state.grabOffsetYMm = 0;
        state.depthOffsetM = Number(slot.depth_mm || 0) / 2000;
        projectActiveWallIndex = wallIndex;
        refreshProjectWallTabs();
        refreshProjectWallWidthInput();
        renderProjectCanvas();
        state.group = ViewerProjectEdit.findGroupBySlotId(slot.id);
        if (state.group) ViewerProjectEdit.setHoverHighlight(state.group);
        refreshProjectGroupCoDragRefs(state);
        return;
      }
    }
  }

  // TRAVA DE EIXO (29/11, segurar X/Y/Z — ver portal-57): Y = só altura
  if (window.projectEixoTravado === 'y' && typeof projectEixoAlturaChao === 'function') {
    projectEixoAlturaChao(state, slot, ev);
    return;
  }
  const fp = projectFloorPointMm(ev.clientX, ev.clientY);
  if (!fp) return;
  if (state.reancora) {
    state.reancora = false;
    state.grabOffsetFloorXMm = fp.xMm - Number(slot.floor_x_mm || 0);
    state.grabOffsetFloorZMm = fp.zMm - Number(slot.floor_z_mm || 0);
  }
  let xMm = fp.xMm - (state.grabOffsetFloorXMm || 0);
  let zMm = fp.zMm - (state.grabOffsetFloorZMm || 0);
  if (typeof projectEixoChao === 'function') { const tr = projectEixoChao(state, slot, xMm, zMm); xMm = tr.x; zMm = tr.z; }

  const noEixo = window.projectEixoTravado && typeof projectColisaoNoEixo === 'function';
  const solved = (noEixo ? projectColisaoNoEixo : clampFloorSlotAgainstCollision)(
    slot, xMm, zMm,
    (state.prevFloorXMm != null) ? state.prevFloorXMm : xMm,
    (state.prevFloorZMm != null) ? state.prevFloorZMm : zMm
  );
  xMm = solved.x;
  zMm = solved.y;

  // ÍMÃ DO CHÃO (2026-11-29, ver portal-57-ima.js): encosta/alinha com o
  // módulo ou parede mais perto. Membros do grupo arrastado ficam de fora.
  if (typeof projectFloorMagnetSnap === 'function') {
    const ignorar = state.groupCoDrag ? new Set(state.groupCoDrag.map((m) => m.id)) : null;
    const ima = projectFloorMagnetSnap(slot, xMm, zMm, ignorar);
    xMm = ima.x;
    zMm = ima.z;
    // eixo travado: o ímã só vale ao longo do eixo
    if (typeof projectEixoChao === 'function') { const tr = projectEixoChao(state, slot, xMm, zMm); xMm = tr.x; zMm = tr.z; }
  }

  // ---------- VOLTAR PRO ENCOSTO DA PAREDE ----------
  // 2026-08-13, Matt: "agora saiu de uma parede foi pro piso mas nao volta pra
  // parede nem pra outras. preciso que ele pule de uma pra outra. ir e voltar."
  // O caminho de volta existia só no toque longo (freeMode) e exigia apontar
  // EM CIMA da parede — impossível na prática, porque o próprio móvel arrastado
  // fica na frente dela.
  //
  // Agora é por PROXIMIDADE, que é o gesto natural: encostou a traseira do
  // móvel a menos de PROJECT_SNAP_TO_WALL_MM de uma parede (e dentro do trecho
  // dela), ele gruda naquela parede. Vale pra QUALQUER parede do ambiente, o
  // que responde o "nem pra outras". Sair de novo é só puxar pra dentro do
  // ambiente (ver projectPointerPulledIntoRoom).
  // MOUSE (2026-09-11, mesmo pedido do trecho parede->chão acima): o
  // auto-encosto por proximidade fica só pro TOQUE agora — no mouse, a
  // única forma de reconectar numa parede é o botão direito explícito.
  const encosto = state.isTouch ? projectWallToSnapFloorSlot(slot, xMm, zMm) : null;
  if (encosto) {
    convertProjectSlotToWall(slot, encosto.wallIndex, encosto.xMm, 0);
    state.onFloor = false;
    state.liveWallIndex = encosto.wallIndex;
    state.prevWallIndex = encosto.wallIndex;
    state.prevXMm = Number(slot.x_mm || 0);
    state.prevYMm = 0;
    state.grabOffsetXMm = 0;
    state.grabOffsetYMm = 0;
    state.depthOffsetM = Number(slot.depth_mm || 0) / 2000;
    projectActiveWallIndex = encosto.wallIndex;
    refreshProjectWallTabs();
    refreshProjectWallWidthInput();
    renderProjectCanvas();
    state.group = ViewerProjectEdit.findGroupBySlotId(slot.id);
    refreshProject3DHighlight();
    refreshProjectGroupCoDragRefs(state);
    return;
  }

  // NUNCA SAIR DO QUADRADO DO CHÃO (2026-08-13, "no chao nunca deixe ele sair
  // do quadrado do chao") — travado DURANTE o arraste, não só ao soltar: ver o
  // móvel voltando sozinho no fim é pior que ele parar na borda.
  const dentro = clampFloorPointIntoRoom(slot, xMm, zMm);
  xMm = dentro.x;
  zMm = dentro.z;
  state.prevFloorXMm = xMm;
  state.prevFloorZMm = zMm;

  slot.floor_x_mm = xMm;
  slot.floor_z_mm = zMm;
  if (state.group) {
    state.group.position.x = xMm / 1000;
    state.group.position.z = zMm / 1000;
    // Peça SOLTA levantada do chão (29/11, Matt: "ao mover ela vai pro chão e
    // depois se posiciona alto de novo"): o preview mantém a altura dela.
    state.group.position.y = (projectWallSlotYMm(slot) + Number(slot.fineOffsetYMm || 0)) / 1000;
    ViewerProjectEdit.updateHoverHighlight();
    applyProjectGroupCoDragPreview(state);
  }
}

// Seta de BAIXO do painel (2026-11-16): o TOPO fica parado; a base acompanha
// o ponteiro. A base nunca passa do chão (altura máxima = altura do topo).
function projectResizeSlotFromBottom(state, slot, ponteiroYMm) {
  if (state.startTopMm == null) state.startTopMm = Number(slot.floor_height_mm || 0) + Number(slot.height_mm || 0);
  const topo = state.startTopMm;
  let nova = projectSlotClampedDimensionMm(slot, 'height', topo - ponteiroYMm);
  if (nova > topo) nova = projectSlotClampedDimensionMm(slot, 'height', topo);
  if (!(nova > 0) || nova > topo + 0.01) return;
  slot.floor_height_mm = Math.max(0, topo - nova);
  updateProjectSlotDimension(slot, 'height', nova);
}

function handleProject3DResizeMove(state, slot, ev) {
  // ---------- Ilha no chão ----------
  // Sem parede de referência, a matemática de "coordenada ao longo da parede"
  // não existe. Largura/profundidade ancoram na borda OPOSTA à seta agarrada
  // (ver bloco "ANCORAR NA BORDA OPOSTA À SETA" abaixo, 2026-09-02) e a
  // altura sai da interseção com o plano vertical lateral do próprio módulo.
  if (isFloorSlot(slot)) {
    const rot = (Number(slot.floor_rotation_deg || 0) * Math.PI) / 180;
    const axX = Math.cos(rot), axZ = -Math.sin(rot); // eixo local +X no mundo
    const azX = Math.sin(rot), azZ = Math.cos(rot);  // eixo local +Z no mundo
    if (state.resizeAxis === 'height-top' || state.resizeAxis === 'height-bottom') {
      const cx = Number(slot.floor_x_mm || 0) / 1000;
      const cz = Number(slot.floor_z_mm || 0) / 1000;
      const p = ViewerProjectEdit.intersectPlaneAtClient(
        ev.clientX, ev.clientY, { x: cx, y: 0, z: cz }, { x: axX, y: 0, z: axZ }
      );
      if (!p) return;
      // ímã ao esticar (29/11, ver projectMagnetLine em portal-57)
      let yMmIma = p.y * 1000;
      if (typeof projectMagnetLine === 'function') {
        yMmIma = projectMagnetLine(new Set([slot.id]), 'y', yMmIma,
          { cx: Number(slot.floor_x_mm || 0), cz: Number(slot.floor_z_mm || 0), meia: Number(slot.width_mm || 0) / 2 });
      }
      if (state.resizeAxis === 'height-bottom') { projectResizeSlotFromBottom(state, slot, yMmIma); return; }
      updateProjectSlotDimension(slot, 'height', yMmIma - Number(slot.floor_height_mm || 0));
      return;
    }
    // Arraste pela SETA: plano na altura da seta + deslocamento desde o
    // clique (state.ilhaP0, ver o pointerdown). Sem isso (alça antiga/toque
    // sem ponto inicial) continua pelo ponto do chão, como sempre foi.
    const pIlha = (state.ilhaP0 && ViewerProjectEdit.intersectPlaneAtClient)
      ? ViewerProjectEdit.intersectPlaneAtClient(ev.clientX, ev.clientY, { x: 0, y: state.ilhaPlanoY, z: 0 }, { x: 0, y: 1, z: 0 })
      : null;
    const fp = pIlha ? null : projectFloorPointMm(ev.clientX, ev.clientY);
    if (!pIlha && !fp) return;

    // ANCORAR NA BORDA OPOSTA À SETA (2026-09-02) — Matt: "os paineis estao
    // esticando em ambos os lados, quero que eles estiquem so no sentido da
    // seta selecionada". Antes largura/profundidade da ilha cresciam
    // SIMÉTRICAS em torno do centro (halfMm*2 pros dois lados de largura, e
    // o mesmo pra profundidade) — o centro (floor_x_mm/floor_z_mm) nunca se
    // deslocava, então esticar por QUALQUER seta empurrava a borda de trás
    // junto. Agora a borda do lado OPOSTO à seta agarrada fica fixa (mesma
    // régua já usada nos módulos de parede — width-right ancora a esquerda,
    // width-left ancora a direita): acha o ponto-âncora a partir do
    // centro/tamanho de INÍCIO do arraste (startFloorXMm/startFloorZMm/
    // startWidthMm/startDepthMm — a âncora em si nunca se move durante o
    // arraste), calcula o tamanho novo projetando o ponteiro nesse eixo a
    // partir da âncora, e desloca o centro pra âncora + direção*(tamanho
    // novo/2) antes de aplicar a dimensão — assim a MESMA renderização já
    // sai na posição certa, sem precisar redesenhar duas vezes.
    const dir = (state.resizeAxis === 'width-left') ? { x: -axX, z: -axZ }
      : (state.resizeAxis === 'depth-front') ? { x: azX, z: azZ }
      : (state.resizeAxis === 'depth-back') ? { x: -azX, z: -azZ }   // painel: seta de trás (16/11)
      : { x: axX, z: axZ }; // width-right
    const axisName = (state.resizeAxis === 'depth-front' || state.resizeAxis === 'depth-back') ? 'depth' : 'width';
    const startSizeMm = (axisName === 'depth') ? state.startDepthMm : state.startWidthMm;
    const anchorXMm = state.startFloorXMm - dir.x * (startSizeMm / 2);
    const anchorZMm = state.startFloorZMm - dir.z * (startSizeMm / 2);
    let rawSizeMm = pIlha
      ? startSizeMm + ((pIlha.x - state.ilhaP0.x) * dir.x + (pIlha.z - state.ilhaP0.z) * dir.z) * 1000
      : (fp.xMm - anchorXMm) * dir.x + (fp.zMm - anchorZMm) * dir.z;
    // ímã ao esticar (29/11): a borda puxada gruda na linha mais perto
    if (typeof projectMagnetLine === 'function') {
      const base = anchorXMm * dir.x + anchorZMm * dir.z;
      const outro = (axisName === 'depth') ? state.startWidthMm : state.startDepthMm;
      const borda = projectMagnetLine(new Set([slot.id]), { x: dir.x, z: dir.z }, base + rawSizeMm,
        { cx: state.startFloorXMm, cz: state.startFloorZMm, meia: Number(outro || 0) / 2 });
      rawSizeMm = borda - base;
    }
    const newSizeMm = projectSlotClampedDimensionMm(slot, axisName, rawSizeMm);
    slot.floor_x_mm = anchorXMm + dir.x * (newSizeMm / 2);
    slot.floor_z_mm = anchorZMm + dir.z * (newSizeMm / 2);
    updateProjectSlotDimension(slot, axisName, newSizeMm);
    return;
  }

  const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === state.liveWallIndex);
  if (!wallGeo) return;

  // PROFUNDIDADE (2026-08-13) — caminho próprio: as outras duas medidas vivem
  // no plano DA PAREDE, mas profundidade cresce PERPENDICULAR a ele, e nesse
  // plano o ponteiro não diz nada. A leitura aqui é no plano HORIZONTAL na
  // altura do meio do módulo: a distância do ponto até a parede é a
  // profundidade. Sem ímã de propósito — profundidade não alinha com vizinho,
  // alinha com o corpo do móvel, e o cliente escolhe um valor de catálogo.
  if (state.resizeAxis === 'depth-front') {
    const yMeioM = (Number(slot.floor_height_mm || 0) + Number(slot.height_mm || 0) / 2) / 1000;
    const p = ViewerProjectEdit.intersectPlaneAtClient(
      ev.clientX, ev.clientY, { x: 0, y: yMeioM, z: 0 }, { x: 0, y: 1, z: 0 }
    );
    if (!p) return;
    let distMm = ((p.x - wallGeo.originX) * wallGeo.intoDirX + (p.z - wallGeo.originZ) * wallGeo.intoDirZ) * 1000;
    // ímã ao esticar (29/11): frente gruda na frente/face de quem está perto
    if (typeof projectMagnetLine === 'function') {
      const base = (wallGeo.originX * wallGeo.intoDirX + wallGeo.originZ * wallGeo.intoDirZ) * 1000;
      const meioAlong = Number(slot.x_mm || 0) + Number(slot.width_mm || 0) / 2;
      const cx = wallGeo.originX * 1000 + wallGeo.alongDirX * meioAlong, cz = wallGeo.originZ * 1000 + wallGeo.alongDirZ * meioAlong;
      distMm = projectMagnetLine(new Set([slot.id]), { x: wallGeo.intoDirX, z: wallGeo.intoDirZ }, base + distMm,
        { cx, cz, meia: Number(slot.width_mm || 0) / 2 }) - base;
    }
    updateProjectSlotDimension(slot, 'depth', distMm);
    return;
  }

  const hitPoint = ViewerProjectEdit.intersectPlaneAtClient(
    ev.clientX, ev.clientY,
    { x: wallGeo.originX, y: 0, z: wallGeo.originZ },
    { x: wallGeo.intoDirX, y: 0, z: wallGeo.intoDirZ }
  );
  if (!hitPoint) return;

  const alongMm = ((hitPoint.x - wallGeo.originX) * wallGeo.alongDirX + (hitPoint.z - wallGeo.originZ) * wallGeo.alongDirZ) * 1000;
  const heightMm = hitPoint.y * 1000;
  const others = projectSlotsSameWallExcluding(slot).concat(projectGhostSnapTargets(wallGeo.wallIndex));
  // ímã ao esticar (29/11): além dos vizinhos da MESMA parede (snapProjectEdge),
  // gruda em borda de ilha / peça de outra parede que esteja perto.
  const imaFora = (bordaMm, ehLargura) => {
    if (typeof projectMagnetLine !== 'function') return bordaMm;
    const meioAlong = Number(slot.x_mm || 0) + Number(slot.width_mm || 0) / 2;
    const cx = wallGeo.originX * 1000 + wallGeo.alongDirX * meioAlong + wallGeo.intoDirX * Number(slot.depth_mm || 0) / 2;
    const cz = wallGeo.originZ * 1000 + wallGeo.alongDirZ * meioAlong + wallGeo.intoDirZ * Number(slot.depth_mm || 0) / 2;
    if (!ehLargura) return projectMagnetLine(new Set([slot.id]), 'y', bordaMm, { cx, cz, meia: Number(slot.width_mm || 0) / 2 });
    const base = (wallGeo.originX * wallGeo.alongDirX + wallGeo.originZ * wallGeo.alongDirZ) * 1000;
    return projectMagnetLine(new Set([slot.id]), { x: wallGeo.alongDirX, z: wallGeo.alongDirZ }, base + bordaMm,
      { cx, cz, meia: Number(slot.depth_mm || 0) / 2 }) - base;
  };
  const snapEsticar = (bruto, ehLargura) => {
    const v = snapProjectEdge(bruto, ehLargura, others, PROJECT_SNAP_3D_MM);
    return (Math.abs(v - bruto) > 0.01) ? v : imaFora(bruto, ehLargura);
  };

  if (state.resizeAxis === 'width-right') {
    const rawRightEdge = alongMm - state.grabOffsetEdgeMm;
    const snappedRightEdge = snapEsticar(rawRightEdge, true);
    updateProjectSlotDimensionAncorada(slot, 'width', snappedRightEdge - Number(slot.x_mm || 0));
  } else if (state.resizeAxis === 'width-left') {
    const rawLeftEdge = alongMm - state.grabOffsetEdgeMm;
    const snappedLeftEdge = snapEsticar(rawLeftEdge, true);
    updateProjectSlotWidthFromLeft(slot, (state.startXMm + state.startWidthMm) - snappedLeftEdge);
  } else if (state.resizeAxis === 'height-bottom') {
    const rawBottomEdge = heightMm - state.grabOffsetEdgeMm;
    projectResizeSlotFromBottom(state, slot, snapEsticar(rawBottomEdge, false));
  } else if (state.resizeAxis === 'height-top') {
    const rawTopEdge = heightMm - state.grabOffsetEdgeMm;
    const snappedTopEdge = snapEsticar(rawTopEdge, false);
    updateProjectSlotDimensionAncorada(slot, 'height', snappedTopEdge - Number(slot.floor_height_mm || 0));
  }
}

// ---------- Vista Superior (plan view, só leitura) ----------
// Pedido do usuário (2026-07-24): "temos visao frontal. quero uma visao de
// cima, paralela, com um botao em cima pra trocar de superior pra frontal".
// O app NUNCA guardou uma coordenada de profundidade real por módulo — só
// x_mm (posição horizontal) e z_order (um índice de "quem tampa quem" na
// vista frontal, ver resolveProjectSlotDepth). Então a profundidade daqui é
// DERIVADA, não editável: cada camada de z_order fica atrás de qualquer
// módulo de z_order menor que ela sobreponha no eixo X, a uma distância
// igual à profundidade (depth_mm) real desse módulo da frente. É uma
// aproximação pra dar noção de empilhamento frente/fundo, por isso a vista
// é só leitura (clique seleciona, mas não arrasta/estica) — mover/redimensionar
// continua sendo feito na vista Frontal.
function computeProjectSlotsTopViewLayout(slotsList) {
  const sorted = slotsList.slice().sort((a, b) => Number(a.z_order || 0) - Number(b.z_order || 0));
  const resolved = [];
  sorted.forEach((slot) => {
    const x0 = Number(slot.x_mm || 0);
    const x1 = x0 + Number(slot.width_mm || 0);
    let depthOffsetMm = 0;
    resolved.forEach((r) => {
      const overlapsX = x0 < r.x1 && x1 > r.x0;
      if (overlapsX && Number(r.slot.z_order || 0) < Number(slot.z_order || 0)) {
        depthOffsetMm = Math.max(depthOffsetMm, r.depthOffsetMm + Number(r.slot.depth_mm || 0));
      }
    });
    resolved.push({ slot, x0, x1, depthOffsetMm });
  });
  return resolved;
}

// VISTA SUPERIOR = PLANTA BAIXA DE VERDADE (2026-08-18)
// ==========================================================================
// A versao antiga (computeProjectWallTopViewPlacements) montava a vista de
// cima a partir dos PAPEIS legados 'main'/'left'/'right', com uma regra fixa
// por papel ("left nasce na ponta esquerda da main e cresce pra dentro").
// Isso so descrevia as 3 formas fixas de ambiente, aposentadas em 2026-08-13
// quando as paredes viraram planta desenhada (projectWallSegments). Com a
// forma legada travada em 'single', a Vista Superior:
//   - so desenhava os modulos da parede 0 (roles tinha 1 item);
//   - nao tinha como representar parede em angulo qualquer nem parede fora
//     das posicoes L/C-U.
//
// Agora a fonte e getProjectWallGeometry() — origem, direcao e comprimento
// REAIS de cada segmento, o mesmo que o 3D e o editor de paredes usam. Cada
// modulo e projetado direto no plano XZ do mundo (mm), e o desenho e o
// bounding box de tudo (paredes + modulos + ilhas) com uma margem. Parede
// torta sai torta, com o modulo girado junto (transform: rotate).
//
// O que NAO mudou: a profundidade do modulo de parede continua DERIVADA de
// z_order (computeProjectSlotsTopViewLayout, funcao acima, intacta) — por
// isso o contorno tracejado continua avisando que e aproximacao. Modulo ILHA
// (chao) continua com posicao real, sem aproximacao nenhuma.
//
// Sistema de coordenadas devolvido: screenX/screenY em MILIMETROS a partir do
// canto superior esquerdo do desenho (ja com a margem), com X = mundo X e
// Y = mundo Z. angleDeg gira o retangulo em torno do proprio canto (0,0).
function computeProjectTopViewPlan() {
  const walls = getProjectWallGeometry().map((w) => {
    const lenMm = Number(w.widthM || 0) * 1000;
    return {
      wallIndex: w.wallIndex,
      oculta: !!w.oculta,
      xMm: Number(w.originX || 0) * 1000,
      zMm: Number(w.originZ || 0) * 1000,
      alongX: Number(w.alongDirX || 0), alongZ: Number(w.alongDirZ || 0),
      intoX: Number(w.intoDirX || 0), intoZ: Number(w.intoDirZ || 0),
      lenMm,
      angleDeg: Math.atan2(Number(w.alongDirZ || 0), Number(w.alongDirX || 0)) * 180 / Math.PI
    };
  });

  const items = [];
  // Bounding box acumulado ponto a ponto (nada de Math.min(...array): com
  // muitos modulos o spread estoura a pilha).
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const eat = (x, z) => {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  };

  walls.forEach((wall) => {
    eat(wall.xMm, wall.zMm);
    eat(wall.xMm + wall.alongX * wall.lenMm, wall.zMm + wall.alongZ * wall.lenMm);
    computeProjectSlotsTopViewLayout(projectSlotsOnWall(wall.wallIndex)).forEach(({ slot, depthOffsetMm }) => {
      const wMm = Number(slot.width_mm || 0);
      const dMm = Number(slot.depth_mm || 0);
      const alongMm = Number(slot.x_mm || 0);
      // Canto do modulo mais proximo da ponta de origem da parede, ja
      // afastado da parede pelo depthOffset (empilhamento por z_order).
      const x = wall.xMm + wall.alongX * alongMm + wall.intoX * depthOffsetMm;
      const z = wall.zMm + wall.alongZ * alongMm + wall.intoZ * depthOffsetMm;
      items.push({ slot, xMm: x, zMm: z, wMm, dMm, angleDeg: wall.angleDeg });
      // Os 4 cantos entram no enquadramento (a parede pode estar em angulo).
      eat(x, z);
      eat(x + wall.alongX * wMm, z + wall.alongZ * wMm);
      eat(x + wall.intoX * dMm, z + wall.intoZ * dMm);
      eat(x + wall.alongX * wMm + wall.intoX * dMm, z + wall.alongZ * wMm + wall.intoZ * dMm);
    });
  });

  // Modulos ILHA (soltos no chao, 2026-08-08 — ver isFloorSlot): a Vista
  // Superior e EXATAMENTE o plano onde eles vivem, entao a posicao e a real.
  // floor_x_mm/floor_z_mm sao o CENTRO (mesma convencao do group no 3D).
  // Giro de 90/270 troca largura por profundidade em vez de rotacionar o
  // retangulo — o desenho fica igual e o rotulo continua na horizontal.
  projectFloorSlots().forEach((slot) => {
    const rot = ((Number(slot.floor_rotation_deg || 0) % 360) + 360) % 360;
    const swapped = (rot === 90 || rot === 270);
    const wMm = swapped ? Number(slot.depth_mm || 0) : Number(slot.width_mm || 0);
    const dMm = swapped ? Number(slot.width_mm || 0) : Number(slot.depth_mm || 0);
    const x = Number(slot.floor_x_mm || 0) - wMm / 2;
    const z = Number(slot.floor_z_mm || 0) - dMm / 2;
    items.push({ slot, xMm: x, zMm: z, wMm, dMm, angleDeg: 0 });
    eat(x, z); eat(x + wMm, z + dMm);
  });

  if (!Number.isFinite(minX)) { minX = 0; maxX = 0; minZ = 0; maxZ = 0; }
  const rawWidthMm = Math.max(maxX - minX, 100);
  const rawDepthMm = Math.max(maxZ - minZ, 100);
  // Margem: nunca menor que 300mm, e proporcional em ambiente grande — o
  // desenho nao pode nascer colado nas bordas do canvas.
  const marginMm = Math.max(300, Math.max(rawWidthMm, rawDepthMm) * 0.06);
  const originXMm = minX - marginMm;
  const originZMm = minZ - marginMm;

  return {
    // Origem do desenho no MUNDO — quem converte pixel de volta pra
    // coordenada de mundo (drop de modulo na Vista Superior) precisa dela.
    originXMm, originZMm,
    widthMm: rawWidthMm + marginMm * 2,
    depthMm: rawDepthMm + marginMm * 2,
    rawWidthMm, rawDepthMm,
    walls: walls.map((w) => ({
      ...w,
      screenX: w.xMm - originXMm,
      screenY: w.zMm - originZMm
    })),
    placements: items.map((it) => ({
      slot: it.slot,
      screenX: it.xMm - originXMm,
      screenY: it.zMm - originZMm,
      screenW: it.wMm,
      screenH: it.dMm,
      angleDeg: it.angleDeg
    }))
  };
}

// Origem (canto superior esquerdo do desenho) da ultima Vista Superior
// desenhada, em coordenada de MUNDO — ver dropProjectModuleAt, que precisa
// dela pra transformar "onde o mouse soltou" em posicao de ilha no chao.
let projectTopViewOrigin = { xMm: 0, zMm: 0 };

function renderProjectCanvasTop(canvas, wrap, dimsLabel, unit) {
  const plan = computeProjectTopViewPlan();
  projectTopViewOrigin = { xMm: plan.originXMm, zMm: plan.originZMm };

  const availableWidthPx = Math.max(wrap.clientWidth - 4, 320);
  // Topo na PÁGINA (soma o scroll) — mesmo fix do gap gigante de 21/10
  // (renderProjectCanvasFrontCorner, portal-06c).
  const wrapTop = wrap.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0);
  const availableHeightPx = Math.max(window.innerHeight - wrapTop - 40, 240);
  // Mesma escala nos dois eixos (vista PARALELA/ortografica, como pedido —
  // nao "esticar" um eixo mais que o outro) — usa a menor das duas pra caber
  // inteira na tela.
  projectPxPerMm = clamp(Math.min(availableWidthPx / plan.widthMm, availableHeightPx / plan.depthMm), 0.015, 0.8);

  canvas.style.width = Math.round(plan.widthMm * projectPxPerMm) + 'px';
  canvas.style.height = Math.round(plan.depthMm * projectPxPerMm) + 'px';
  canvas.innerHTML = '';
  canvas.classList.add('po-proj-canvas-top-mode');
  // Vista Superior sempre usa o canvas 2D plano — garante que a cena 3D
  // (renderProjectCanvasFrontCorner) fique escondida (so aparece no 'front').
  canvas.style.display = '';
  const edit3dWrap = document.getElementById('po-proj-canvas-3d-edit-wrap');
  if (edit3dWrap) edit3dWrap.style.display = 'none';

  // Uma linha por PAREDE DESENHADA, na posicao e no angulo dela. Parede
  // oculta (2026-08-13) some aqui igual some no 3D — os dois desenhos tem que
  // concordar sobre o que esta escondido.
  plan.walls.forEach((wall) => {
    if (wall.oculta) return;
    const line = document.createElement('div');
    line.className = 'po-proj-canvas-top-wall-seg' + (wall.wallIndex === projectActiveWallIndex ? ' active' : '');
    line.style.left = Math.round(wall.screenX * projectPxPerMm) + 'px';
    line.style.top = Math.round(wall.screenY * projectPxPerMm) + 'px';
    line.style.width = Math.round(wall.lenMm * projectPxPerMm) + 'px';
    line.style.transform = `rotate(${wall.angleDeg}deg)`;
    line.title = `${wall.wallIndex + 1} · ${formatDimension(Math.round(wall.lenMm), unit)}`;
    line.addEventListener('click', () => setProjectActiveWallIndex(wall.wallIndex));
    canvas.appendChild(line);
  });

  if (dimsLabel) {
    dimsLabel.textContent = I18n.t('project.top_view_dims_label', {
      w: formatDimension(Math.round(plan.rawWidthMm), unit),
      d: formatDimension(Math.round(plan.rawDepthMm), unit)
    });
  }

  plan.placements.forEach(({ slot, screenX, screenY, screenW, screenH, angleDeg }) => {
    const div = document.createElement('div');
    div.className = 'po-proj-slot po-proj-slot-top' + (slot.id === selectedProjectSlotId ? ' selected' : '');
    div.dataset.slotId = slot.id;
    div.style.left = Math.round(screenX * projectPxPerMm) + 'px';
    div.style.top = Math.round(screenY * projectPxPerMm) + 'px';
    div.style.width = Math.round(screenW * projectPxPerMm) + 'px';
    div.style.height = Math.round(screenH * projectPxPerMm) + 'px';
    // Parede em angulo -> o modulo gira junto, em torno do proprio canto de
    // origem (transform-origin: 0 0 no CSS). Angulo 0 nao emite transform
    // nenhum, entao o caso comum (parede reta) fica identico ao de antes.
    if (Math.abs(angleDeg) > 0.01) div.style.transform = `rotate(${angleDeg}deg)`;
    div.style.background = projectSlotColorSwatch(slot);
    div.title = slot.module.name;
    div.innerHTML = `
      <div class="po-proj-slot-label">
        <div class="po-proj-slot-name">${slot.module.name}</div>
        <div class="po-proj-slot-dims">${formatDimension(slot.width_mm, unit)} x ${formatDimension(slot.depth_mm, unit)}</div>
      </div>
    `;
    div.addEventListener('click', () => selectProjectSlot(slot.id));
    canvas.appendChild(div);
  });
}

// ---------- Mini Vista Superior (fixa ao lado da Frontal) ----------
// Pedido do usuário (2026-07-26): "quando seleciono so uma [parede] nao
// consigo ver o que tem nas outras... gostaria de uma tela pequena ao lado
// pra ver as outras e ter uma nocao melhor do que tem no ambiente". Perguntado
// o formato (miniaturas de elevação x Vista Superior fixa x os dois juntos) —
// escolheu manter a Vista Superior (já existente) sempre visível numa faixa
// menor ao lado da Frontal, em vez de precisar trocar de aba toda vez.
// Só aparece com 2-3 paredes (single não precisa disso, só tem 1 parede) e só
// quando o modo principal é 'front' — no modo 'top' o canvas grande já É essa
// vista, mostrar de novo no mini seria redundante.
// IMPORTANTE: usa uma escala LOCAL (miniPxPerMm), NUNCA escreve na variável
// global projectPxPerMm — essa global é lida pelo arraste/resize da Frontal
// GRANDE (ver comentário em cima da declaração de projectPxPerMm) enquanto
// esse painel mini está sendo desenhado ao lado dela; se o mini pisasse na
// global, arrastar um módulo na tela grande ficaria com a conta errada.
function renderProjectMiniTopView() {
  // DESLIGADA desde 2026-07-26 (pedido do usuário: "pode tirar visao top do
  // lado, aumentar a tela de projeto") — a Vista de Canto 3D ja mostra todas
  // as paredes de uma vez, o painel virou redundante.
  //
  // Em 2026-08-18 o corpo foi ESVAZIADO: ele era a unica outra chamadora de
  // computeProjectWallTopViewPlacements, que deixou de existir quando a Vista
  // Superior passou a sair da planta desenhada (ver computeProjectTopViewPlan).
  // Manter o corpo velho aqui seria guardar codigo que nao roda E nao compila
  // com a fonte nova. Se um dia o painel voltar, ele se reescreve em cima de
  // computeProjectTopViewPlan, que ja devolve tudo em coordenada de tela.
  const wrapEl = document.getElementById('po-proj-mini-top-wrap');
  const canvas = document.getElementById('po-proj-mini-top-canvas');
  if (!wrapEl || !canvas) return;
  wrapEl.style.display = 'none';
  canvas.innerHTML = '';
}


// Instância 3D PRÓPRIA da aba Projetos (createInstance, ver
// viewer3d_composition.js) — renderer/scene/câmera/estado de porta-gaveta
// totalmente separados de ViewerComposition (aba Composição), pra não colidir
// se o cliente tiver as duas cenas montadas na mesma sessão (abas diferentes
// do portal, mas o DOM/JS de ambas convive na mesma página).
const ViewerProject = (typeof ViewerComposition !== 'undefined' && ViewerComposition.createInstance)
  ? ViewerComposition.createInstance()
  : null;

// Junção automática de rodapé (migration 137, pedido do Matt 2026-08-23) —
// botão "Encaixe" da barra, mesmo padrão de projectCollisionEnabled
// (portal-06b): persiste em localStorage, .active pinta o ícone. Nasce
// LIGADO (pedido original) — só fica desligado se o Matt já tiver desligado
// antes nesta máquina.
//
// BUG CORRIGIDO (2026-08-23, "esse botao nao consigo desselecionar"): existem
// TRÊS cenas 3D independentes nesta aba, cada uma sua própria instância de
// ViewerComposition.createInstance() (portas/gavetas/rodapé são estado POR
// INSTÂNCIA, de propósito — ver comentário em createViewerComposition3D):
//   - ViewerProject     -> modal "Visualizar 3D" (generateProject3D, abaixo)
//   - ViewerProjectEdit -> Vista de Canto interativa (o canvas principal que
//     o cliente vê o tempo todo, ver renderProjectCanvasFrontCorner em
//     portal-06c-projetos-canvas-3d-acoes.js) — É ESTA que o Matt está
//     olhando quando clica o botão.
// O botão só sincronizava ViewerProject — a cena que o Matt via de verdade
// (ViewerProjectEdit) nascia sempre com autoJoinBaseboards=true e NUNCA era
// tocada, então parecia "preso" ligado não importa quantas vezes clicasse.
// Sincroniza as DUAS agora, sempre juntas.
function syncBaseboardJoinToViewer(viewer, enabled) {
  if (viewer && viewer.areBaseboardsAutoJoined && viewer.toggleAutoJoinBaseboards) {
    if (viewer.areBaseboardsAutoJoined() !== enabled) viewer.toggleAutoJoinBaseboards();
  }
}

let projectBaseboardJoinEnabled = true;
try {
  const saved = localStorage.getItem('legno_proj_baseboard_join');
  if (saved != null) projectBaseboardJoinEnabled = saved === '1';
} catch (e) { /* ok sem persistir */ }
syncBaseboardJoinToViewer(ViewerProject, projectBaseboardJoinEnabled);
syncBaseboardJoinToViewer(typeof ViewerProjectEdit !== 'undefined' ? ViewerProjectEdit : null, projectBaseboardJoinEnabled);

// ==========================================================================
// JUNÇÃO → PRODUÇÃO (2026-10-18, Matt: "não posso produzir e cobrar
// duplicado"). Lê da Vista de Canto quais peças viraram uma só
// (ViewerProjectEdit.getBaseboardJoins) e grava em slot._joinAdj — o 1º
// módulo (esquerda) estica a peça até o total, os outros perdem a deles.
// Chamado depois de TODO render da Vista de Canto (hook em portal-06c, junto
// de applyProjectLayerVisibility). Só reprecifica quem mudou.
// SEGURANÇA: um piece_id pode ter N cópias no módulo (linha com quantidade
// 2) e remover o id tira TODAS. Só aplica quando todas as cópias têm o mesmo
// destino (todas removidas, ou todas mantidas com a mesma esticada); senão a
// junção fica só no desenho e avisa no console — melhor produzir separado do
// que sumir peça.
// ==========================================================================
function projectJoinAxisFor(member) {
  const info = member.info || {};
  const L = Number(member.length_mm) || 0;
  const cand = [['dw', info.width_mm], ['dh', info.height_mm], ['dd', info.depth_mm]];
  let best = null, bestErr = Infinity;
  cand.forEach(([k, v]) => {
    const err = Math.abs((Number(v) || 0) - L);
    if (err < bestErr - 1e-6) { best = k; bestErr = err; }
  });
  return bestErr <= 1 ? best : null;
}
// Peça da junção que abre o C nas laterais do casco (vista da gola do meio,
// layout-engine `recorte_casco`) — procurada nas peças efetivas do slot.
function projectJoinPieceAbreRecorte(slotId, pieceId) {
  const slot = (projectSlots || []).find((s) => s && s.id === slotId);
  if (!slot) return false;
  let lista = [];
  try { lista = projectSlotEffectivePieces(slot) || []; } catch (e) { lista = slot.layoutPieces || []; }
  return lista.some((p) => p && p.id === pieceId && !!p.recorte_casco);
}
function syncProjectBaseboardJoinsFromViewer() {
  const v = (typeof ViewerProjectEdit !== 'undefined') ? ViewerProjectEdit : null;
  if (!v || !v.getBaseboardJoins || !Array.isArray(projectSlots)) return;
  const res = projectBaseboardJoinEnabled ? v.getBaseboardJoins() : { joins: [], copies: {} };
  const copies = res.copies || {};
  let groups = (res.joins || []).filter((g) => {
    const ok = (g.members || []).length >= 2 && g.members.every((m) => m.slotId != null && m.pieceId != null)
      && !!projectJoinAxisFor(g.members[0]);
    if (!ok) console.warn('[junção] grupo sem rastro de peça — fica só no desenho', g);
    return ok;
  });
  // Itera até estabilizar: derrubar um grupo pode deixar outra peça com
  // destino incompleto (ver SEGURANÇA acima).
  for (let guard = 0; guard < 20; guard++) {
    const papeis = {};
    groups.forEach((g) => {
      const kept = g.members[0];
      const axis = projectJoinAxisFor(kept);
      const delta = Math.round((Number(g.combined_mm) - Number(kept.length_mm)) * 10) / 10;
      g.members.forEach((m, idx) => {
        const k = m.slotId + '|' + m.pieceId;
        (papeis[k] = papeis[k] || []).push(idx === 0 ? 'keep:' + axis + ':' + delta : 'rem');
      });
    });
    const ruins = new Set(Object.keys(papeis).filter((k) => {
      const lst = papeis[k];
      return lst.length !== (copies[k] || 1) || lst.some((x) => x !== lst[0]);
    }));
    if (!ruins.size) break;
    const antes = groups.length;
    groups = groups.filter((g) => {
      const bad = g.members.some((m) => ruins.has(m.slotId + '|' + m.pieceId));
      if (bad) console.warn('[junção] peça com cópias de destino diferente — este grupo fica só no desenho', g);
      return !bad;
    });
    if (groups.length === antes) break;
  }
  const next = {};
  groups.forEach((g) => {
    const kept = g.members[0];
    const axis = projectJoinAxisFor(kept);
    const delta = Math.round((Number(g.combined_mm) - Number(kept.length_mm)) * 10) / 10;
    const ek = next[kept.slotId] || (next[kept.slotId] = { removed: [], adjust: {} });
    ek.adjust[kept.pieceId] = { [axis]: delta }; // cópias iguais → mesmo valor, não soma
    g.members.slice(1).forEach((m) => {
      const er = next[m.slotId] || (next[m.slotId] = { removed: [], adjust: {} });
      // GOLA DO MEIO (24/11): a vista que abre o C nas laterais não some —
      // vira "só o recorte" (sai da produção, mas o C da lateral fica).
      if (projectJoinPieceAbreRecorte(m.slotId, m.pieceId)) { er.adjust[m.pieceId] = { so_recorte: true }; return; }
      if (!er.removed.includes(m.pieceId)) er.removed.push(m.pieceId);
    });
  });
  const mudou = [];
  projectSlots.forEach((slot) => {
    const n = next[slot.id] || null;
    if (JSON.stringify(slot._joinAdj || null) !== JSON.stringify(n)) { slot._joinAdj = n; mudou.push(slot); }
  });
  if (!mudou.length) return;
  mudou.forEach((slot) => { try { recomputeProjectSlotPricing(slot); } catch (e) { /* mantém o anterior */ } });
  try { renderProjectSummary(); } catch (e) { /* tela pode não estar montada */ }
}

function setProjectBaseboardJoinEnabled(on) {
  projectBaseboardJoinEnabled = !!on;
  try { localStorage.setItem('legno_proj_baseboard_join', projectBaseboardJoinEnabled ? '1' : '0'); } catch (e) { /* ok */ }
  const btn = document.getElementById('po-proj-baseboard-join-btn');
  if (btn) btn.classList.toggle('active', projectBaseboardJoinEnabled);
  syncBaseboardJoinToViewer(ViewerProject, projectBaseboardJoinEnabled);
  syncBaseboardJoinToViewer(typeof ViewerProjectEdit !== 'undefined' ? ViewerProjectEdit : null, projectBaseboardJoinEnabled);
  // Refaz as cenas AGORA — sem isso o botão só valeria da próxima vez que
  // algo mais mexesse no projeto (mover módulo, trocar cor...), o que pro
  // usuário parece um botão quebrado. generateProject3D() é só o modal
  // "Visualizar 3D"; renderProjectCanvas() é o canvas principal (Vista de
  // Canto) que o Matt realmente está olhando — os dois precisam redesenhar.
  generateProject3D();
  if (typeof renderProjectCanvas === 'function') renderProjectCanvas();
}

// ==========================================================================
// FERRAGENS NO 3D (2026-10-15, Matt) — botão #po-proj-hardware3d-btn na barra
// (Camadas). Liga Viewer3D.setHardwareView com o MESMO catálogo de furação do
// preço (ensureProjectDrillingCatalog, portal-06b) e redesenha. As peças vêm
// de Drilling.holesNoModulo — o que está no .ban é o que aparece. Melhor visto
// no estilo transparente (os pinos/cavilhas ficam dentro da chapa).
// ==========================================================================
let projectHardware3DOn = false;
try { projectHardware3DOn = localStorage.getItem('legno_proj_hardware3d') === '1'; } catch (e) { /* ok */ }
function projectHardware3DConfig() {
  if (!projectDrillingsByComponent) return null;
  return { drillingsByComponent: projectDrillingsByComponent, holesByPattern: projectHolesByPattern, settings: projectDrillingSettings };
}
async function setProjectHardware3D(on) {
  projectHardware3DOn = !!on;
  try { localStorage.setItem('legno_proj_hardware3d', projectHardware3DOn ? '1' : '0'); } catch (e) { /* ok */ }
  const btn = document.getElementById('po-proj-hardware3d-btn');
  if (btn) { btn.classList.toggle('active', projectHardware3DOn); btn.setAttribute('aria-pressed', projectHardware3DOn ? 'true' : 'false'); }
  if (projectHardware3DOn) { try { await ensureProjectDrillingCatalog(); } catch (e) { /* segue sem */ } }
  if (typeof Viewer3D !== 'undefined' && Viewer3D.setHardwareView) Viewer3D.setHardwareView(projectHardware3DOn, projectHardware3DConfig());
  if (typeof generateProject3D === 'function') { try { generateProject3D(); } catch (e) { /* modal fechado */ } }
  if (typeof renderProjectCanvas === 'function') renderProjectCanvas();
}
(function ligaHardware3D() {
  const btn = document.getElementById('po-proj-hardware3d-btn');
  if (!btn) return;
  btn.addEventListener('click', () => setProjectHardware3D(!projectHardware3DOn));
  if (projectHardware3DOn) setTimeout(() => setProjectHardware3D(true), 0);
})();

// Monta os assemblies 3D dos módulos soltos no ambiente (mesma lógica de
// buildCompositionAssemblies, ver comentário lá) + x_m/z_order (posição
// livre no chão e profundidade da pilha, exclusivos do canvas 2D da
// Projetos — a Composição não tem, sempre empilha em coluna única).
function buildProjectAssemblies(slotsList) {
  // MÓDULO OCULTO não é desenhado (2026-08-13). É filtro de visualização: ele
  // continua no projeto, no preço e no pedido — some só da cena, pra dar de
  // ver o que está atrás. "Mostrar tudo" na barra traz de volta.
  return (slotsList || []).filter((s) => !s.oculto).map((slot) => {
    const moduleDims = { W: slot.width_mm, H: slot.height_mm, D: slot.depth_mm };
    // projectSlotEffectivePieces (e não slot.pieces): é ele que soma o que o
    // construtor de armário gerou — sem isso a prateleira inserida existe no
    // preço e some do 3D.
    const parts = resolvePiecesForViewer(projectSlotEffectivePieces(slot), moduleDims, slot.colorsByRole, slot.shelfQuantities, slot.dimOverrides, slot.pieceColorOverrides);
    const openState = {
      doors: (ViewerProject && ViewerProject.areDoorsOpen) ? ViewerProject.areDoorsOpen() : false,
      drawers: (ViewerProject && ViewerProject.areDrawersOpen) ? ViewerProject.areDrawersOpen() : false
    };
    const assembly = Viewer3D.buildStandaloneAssembly(parts, slot.width_mm, slot.height_mm, slot.depth_mm, openState);
    if (assembly) {
      assembly.id = slot.id;
      // Camada "Decoração" do botão de camadas (02/09, pedido do Matt: "tirar
      // so os eletros, com isso eu consigo" + "incluir decoracao... como
      // camada unica") — marca o assembly INTEIRO (não peça a peça) porque o
      // toggle esconde o módulo de decoração de uma vez, não peça por peça
      // dele. Lido em renderFreeformWalls (viewer3d_composition.js), que
      // repassa pro userData do group de verdade que entra na cena.
      assembly.isDecoration = !!(slot.module && slot.module.is_decoration);
      assembly.floor_height_m = projectWallSlotYMm(slot) / 1000;
      assembly.x_m = Number(slot.x_mm || 0) / 1000;
      assembly.z_order = Number(slot.z_order || 0);
      // Módulo ILHA (2026-08-08, ver isFloorSlot): posição em coordenadas de
      // MUNDO no piso em vez de "ao longo da parede". renderFreeformWalls lê
      // floorX/floorZ/rotationY (options.floorAssemblies) e ignora x_m/z_order.
      if (isFloorSlot(slot)) {
        assembly.floorX = Number(slot.floor_x_mm || 0) / 1000;
        assembly.floorZ = Number(slot.floor_z_mm || 0) / 1000;
        assembly.rotationY = (Number(slot.floor_rotation_deg || 0) * Math.PI) / 180;
      }

      // "Movimentação/Rotação fina" 3 eixos (2026-08-23, pedido do Matt: "sao
      // os 3 sentidos... rotacao nos 3 sentidos tambem", com referência ao
      // Promob) — ver nudgeProjectWallSlot/nudgeProjectFloorSlot em
      // portal-06c-projetos-canvas-3d-acoes.js. Só os eixos que JÁ eram reais
      // (x_mm/floor_height_mm de parede; floor_x_mm/floor_z_mm/floor_rotation_deg
      // de ilha) continuam com colisão/clamp de verdade. Os eixos que o modelo
      // de dados não tinha (Z de parede = afastar da parede; Y de ilha =
      // elevar do chão; e QUALQUER rotação além do giro vertical da ilha) são
      // um ajuste FINO só visual — mesmo princípio já usado em offset_x_mm/
      // offset_z_mm de position_role='front' (26-modulo-pecas-3d.js): não
      // participa de colisão nem aparece nas vistas 2D (planta/frontal), só
      // na cena 3D de verdade (renderFreeformWalls, viewer3d_composition.js).
      // + recuo automático na frente de painel de parede (projectSlotWallStandoffMm)
      assembly.fineOffsetZ_m = (Number(slot.fineOffsetZMm || 0) + projectSlotWallStandoffMm(slot)) / 1000; // parede: afasta da parede
      assembly.fineOffsetY_m = Number(slot.fineOffsetYMm || 0) / 1000; // ilha: eleva do chão
      assembly.fineRotX = (Number(slot.fineRotXDeg || 0) * Math.PI) / 180;
      assembly.fineRotY = (Number(slot.fineRotYDeg || 0) * Math.PI) / 180; // só parede — ilha usa rotationY (floor_rotation_deg) acima
      assembly.fineRotZ = (Number(slot.fineRotZDeg || 0) * Math.PI) / 180;

      // Caixa invisível de "alvo de clique" (pedido do usuário 2026-07-26:
      // "nao estou conseguindo chegar com o mause no modulo baixo") — o
      // raycaster da Vista de Canto 3D (pickAssemblyAt, ver
      // viewer3d_composition.js) testa contra a geometria de VERDADE
      // (portas/prateleiras/laterais); um módulo com vãos abertos
      // (prateleira sem fundo, gaveteiro aberto etc.) tem "buracos" sem
      // nenhum triângulo — clicar no meio de um vão desses não acerta nada
      // do jeito que o usuário esperaria (o contorno visual do módulo
      // parece clicável por inteiro). Uma caixa transparente do tamanho
      // TOTAL do módulo, filha do mesmo group, garante que qualquer ponto
      // dentro do contorno visual seja clicável — não aparece na
      // renderização (opacity 0 + depthWrite false), só existe pro
      // raycaster. Convenção local do group (ver posicionamento em
      // renderFreeformWalls/render/renderFreeform, viewer3d_composition.js):
      // X e Z centralizados (-metade..+metade), Y do CHÃO pro topo
      // (0..height_m) — por isso o offset (0, height_m/2, 0): BoxGeometry
      // nasce centrada nos 3 eixos, essa translação alinha com a convenção
      // Y do group.
      // A CAIXA SEGUE O QUE ESTÁ DESENHADO, não a medida declarada
      // (2026-08-13). Antes ela era um bloco de width×height×depth do slot,
      // e essa é a diferença que o Matt sentiu: "o clique ta pegando no
      // módulo mesmo estando longe dele... quero o clique somente onde o
      // móvel está aparecendo na tela".
      //
      // Medida declarada ≠ volume ocupado sempre que alguma peça não existe
      // nessa configuração: opcional desmarcado, peça escondida por
      // visibilidade condicional (migration 031), peça-módulo que não coube no
      // preset travado, módulo de base/rodapé com altura de slot grande. Em
      // todos esses casos sobrava caixa invisível no ar, e clicar no vazio
      // selecionava o móvel.
      //
      // Box3.setFromObject devolve a caixa em coordenadas de MUNDO; aqui o
      // group ainda está na origem, sem rotação (quem posiciona é
      // renderFreeformWalls, depois), então mundo == local. Se isso mudar um
      // dia, esta conta passa a precisar da inversa da matriz do group.
      //
      // A caixa continua existindo (não dá pra raycastar só a geometria real):
      // um módulo de prateleiras abertas tem buracos sem triângulo nenhum, e
      // clicar no meio de um vão desses tem que selecionar o módulo — foi o
      // pedido de 2026-07-26 ("nao estou conseguindo chegar com o mause no
      // modulo baixo"). O que muda é só o TAMANHO dela.
      if (typeof THREE !== 'undefined') {
        let caixa = null;
        try {
          assembly.group.updateMatrixWorld(true);
          // Ignora peça de decoração embutida no móvel (forno da torre etc.,
          // userData.isDecorPiece — viewer3d.tagPieceUserData): a linha
          // vermelha acompanha só o móvel. Se SÓ sobrar decoração (módulo
          // Decor inteiro), cai na caixa de tudo, como antes.
          const b = new THREE.Box3();
          const semDecor = (o) => {
            if (o.userData && o.userData.isDecorPiece) return;
            if (o.isMesh || o.isLine || o.isPoints) b.expandByObject(o, false);
            (o.children || []).forEach(semDecor);
          };
          semDecor(assembly.group);
          if (b.isEmpty()) b.setFromObject(assembly.group);
          if (!b.isEmpty()) caixa = b;
        } catch (e) { caixa = null; }
        // MÓDULO QUE NÃO DESENHA NADA NÃO É CLICÁVEL no 3D. Antes ele ganhava
        // uma caixa do tamanho declarado: um volume invisível de 2 metros que
        // roubava o clique de quem mirava o ambiente atrás. Continua
        // selecionável pelo card do canvas 2D, que é onde ele aparece.
        // TETO DURO: a caixa NUNCA passa da medida declarada do módulo
        // (2026-08-13, 2ª rodada — o Matt mandou um print marcando de vermelho
        // a área onde o clique ainda pegava o módulo: era MUITO maior que o
        // móvel e maior até que as setas).
        //
        // A bounding box da geometria sozinha não bastava porque ela cresce
        // com QUALQUER coisa desenhada no group: peça com offset errado no
        // cadastro, porta desenhada aberta, peça-módulo aninhada que escapou
        // do casco. Um triângulo perdido a 1m de distância e a caixa inteira
        // vai junto — invisível, e catando clique no ambiente todo.
        //
        // Então a caixa final é a INTERSEÇÃO: bounding box do que está
        // desenhado ∩ caixa declarada do módulo (com folga). A folga da
        // FRENTE é maior porque porta sobreposta protrui de verdade
        // (viewer3d.placeFrontGroupInBox põe em z = D/2 + espessura + gap) e
        // ela É clicável.
        //
        // Convenção do group (renderFreeformWalls): X e Z centrados
        // (-metade..+metade), Y do CHÃO pro topo (0..altura).
        if (caixa) {
          const wM = Number(slot.width_mm || 0) / 1000;
          const hM = Number(slot.height_mm || 0) / 1000;
          const dM = Number(slot.depth_mm || 0) / 1000;
          // Folgas ENXUTAS (2026-08-13, depois do print do Matt): 2cm em volta
          // fazia a caixa de clique — e, por tabela, o contorno vermelho —
          // sobrar visivelmente do móvel. 2mm cobre arredondamento sem dar
          // auréola. Na frente, 2cm ainda cobre a porta sobreposta.
          const FOLGA = 0.002;
          const FOLGA_FRENTE = 0.02;
          if (wM > 0 && hM > 0 && dM > 0) {
            const limite = new THREE.Box3(
              new THREE.Vector3(-wM / 2 - FOLGA, -FOLGA, -dM / 2 - FOLGA),
              new THREE.Vector3(wM / 2 + FOLGA, hM + FOLGA, dM / 2 + FOLGA_FRENTE)
            );
            caixa.intersect(limite);
            // Interseção vazia = a geometria inteira está fora da caixa
            // declarada (cadastro bem errado). Cai na caixa declarada, que é o
            // pior caso aceitável — nunca no bounding box solto.
            if (caixa.isEmpty()) caixa = limite;
          }
          const tam = caixa.getSize(new THREE.Vector3());
          const meio = caixa.getCenter(new THREE.Vector3());
          // Piso de 1cm por eixo: um módulo de uma peça plana só (prateleira
          // solta) viraria uma caixa sem volume, impossível de acertar.
          const hitboxGeom = new THREE.BoxGeometry(
            Math.max(tam.x, 0.01), Math.max(tam.y, 0.01), Math.max(tam.z, 0.01)
          );
          // VER A CAIXA DE CLIQUE: no console do navegador (F12) rode
          //   window.__legnoDebugHitbox = true
          // e mexa em qualquer coisa que redesenhe a cena (arrastar um módulo,
          // trocar de parede). A caixa aparece em azul. `false` volta ao normal.
          //
          // Atalho sem console: o CONTORNO VERMELHO do módulo selecionado É
          // exatamente esta caixa — setHoverHighlight usa THREE.BoxHelper no
          // mesmo group, ou seja, o mesmo bounding box. Se o vermelho está
          // colado no móvel, a área de clique também está; o que sobra em
          // volta são as SETAS de redimensionamento, que ficam de 6cm a 23cm
          // FORA da face (PROJECT_ARROW_GAP_M + comprimento da seta) e são
          // testadas antes do módulo.
          const hitboxDebug = typeof window !== 'undefined' && window.__legnoDebugHitbox;
          const hitboxMat = new THREE.MeshBasicMaterial(hitboxDebug
            ? { color: 0x1e88e5, wireframe: true, transparent: true, opacity: 0.9, depthTest: false }
            : { transparent: true, opacity: 0, depthWrite: false });
          const hitbox = new THREE.Mesh(hitboxGeom, hitboxMat);
          hitbox.position.set(meio.x, meio.y, meio.z);
          hitbox.userData.isHitboxProxy = true;
          assembly.group.add(hitbox);
          // DIAGNÓSTICO — contraparte do window.__legnoDebugPick (que loga o
          // que o clique ACERTOU). Aqui sai o tamanho real da caixa de clique
          // no momento em que ela nasce. Com os dois lados dá pra afirmar, sem
          // adivinhar, se o clique errado veio da caixa (grande demais), da
          // seta (testada antes do módulo) ou de outra coisa.
          if (typeof window !== 'undefined' && window.__legnoDebugPick) {
            const mm = (v) => Math.round(v * 1000);
            console.log('[legno hitbox] ' + JSON.stringify({
              modulo: (slot.module && slot.module.name) || '', slot: slot.id,
              declarado_mm: [Math.round(slot.width_mm), Math.round(slot.height_mm), Math.round(slot.depth_mm)],
              caixa_mm: [mm(tam.x), mm(tam.y), mm(tam.z)],
              centro_mm: [mm(meio.x), mm(meio.y), mm(meio.z)],
              malhas: (() => { let n = 0; assembly.group.traverse((o) => { if (o.isMesh) n += 1; }); return n; })()
            }));
          }
        }
      }
    }
    // BANCADA DE PEDRA (25/10, portal-30): pia/cooktop sobem pra cima da
    // pedra, o tampo falso da cuba some, e o recorte da cuba é anotado.
    if (typeof bancadaAjustaAssembly === 'function') { try { bancadaAjustaAssembly(slot, assembly); } catch (e) { console.warn('[bancada]', e); } }
    return assembly;
  });
}

// Geometria (em METROS, mundo 3D) de cada parede da forma atual — canto
// sempre reto/90° (confirmado com o usuário). 'main' é a referência: sempre
// centrada em X=0, IDÊNTICA à parede única de sempre (compatibilidade total
// com forma 'single'). 'left'/'right' nascem exatamente nas pontas dela e
// esticam em direção a quem olha o ambiente (mundo +Z) — ver comentário
// grande em cima de renderFreeformWalls (viewer3d_composition.js) pra como
// origin/alongDir/intoDir/rotationY são usados pra posicionar cada módulo.
// ==========================================================================
// PAREDES POR SEGMENTO — 2026-08-13 (reforma pedida pelo Matt)
// ==========================================================================
// "quero paredes sólidas... e quero poder desenhar as paredes num blueprint.
// adicionar, remover, mexer nelas conforme necessário. sendo que elas sempre
// tenham 150mm de espessura. projeto entra com padrão duas paredes de 3 metros
// cada, chão de 3x3."
//
// Modelo (o mesmo do Editor de Paredes do Promob, conferido na tela dele):
// cada parede é um SEGMENTO com ponta A e ponta B em mm no mundo, espessura e
// pé-direito. Comprimento e ângulo são DERIVADOS das pontas — não guardados —
// senão as duas informações divergem no primeiro arraste.
//
// A ORDEM IMPORTA: o índice do segmento é o wall_index do módulo. Apagar uma
// parede do meio renumeraria as outras e os módulos iriam parar na parede
// errada — por isso a remoção não usa splice cru (ver removeProjectWallSegment).
//
// COMPATIBILIDADE: quem consome parede no projeto inteiro (canvas 2D, 3D,
// colisão, arraste, foto realista, pedido) passa por getProjectWallGeometry.
// Enquanto projectWallSegments estiver vazio, ela responde exatamente como
// antes, derivando de projectWallShape + projectWallWidthsMm. Projeto salvo
// velho continua abrindo sem conversão nenhuma.
// (a declaração de projectWallSegments está lá em cima, junto de
// projectWallShape — ver o porquê no comentário dela.)

// newProjectWallSegmentId() e defaultProjectWallSegments() MORARAM pro
// portal-06-projetos-canvas.js (2026-08-19 — correção do bug de TDZ que
// derrubava a aba Projetos inteira; ver comentário lá e a memória do
// projeto). Motivo: `let projectWallSegments = defaultProjectWallSegments();`
// no portal-06 roda no CARREGAMENTO do script, e portal-06 é carregado
// ANTES deste arquivo — um <script> clássico não enxerga function de outro
// <script> que ainda nem executou. Continuam chamáveis normalmente aqui
// embaixo (mesmo escopo global depois que os dois arquivos carregam), só a
// DEFINIÇÃO que precisou subir pra um arquivo mais cedo na ordem.

// Geometria de UM segmento no formato que o resto do sistema já entende.
// intoDir = normal do segmento apontando pro lado de DENTRO do ambiente.
// Convenção: dentro fica à ESQUERDA de quem caminha de A pra B — o mesmo
// "Orientação: Direita/Esquerda" do Promob, aqui fixo pra não virar mais um
// campo pra errar. Inverter a parede = trocar as pontas (o editor tem botão).
// Centro do ambiente = média das pontas de todas as paredes. É a referência
// pra saber qual lado de cada parede é "dentro".
function projectWallsCentroM() {
  let sx = 0, sz = 0, n = 0;
  projectWallSegments.forEach((s) => {
    sx += s.ax + s.bx; sz += s.az + s.bz; n += 2;
  });
  return n ? { x: sx / n / 1000, z: sz / n / 1000 } : { x: 0, z: 0 };
}

function projectWallSegmentGeometry(seg, idx) {
  const dx = (seg.bx - seg.ax) / 1000;
  const dz = (seg.bz - seg.az) / 1000;
  const comp = Math.hypot(dx, dz) || 0.001;
  const ax = dx / comp, az = dz / comp;

  // O LADO DE DENTRO É DECIDIDO PELA GEOMETRIA, NÃO PELA ORDEM DO DESENHO
  // (2026-08-13). Antes era sempre a normal à direita de A→B — o que faz o
  // módulo nascer FORA quando a parede foi desenhada no sentido contrário, e
  // ninguém desenha planta prestando atenção em sentido de traço. Foi o "está
  // colidindo com o lado externo da parede e deve ser interno".
  //
  // Agora: das duas normais, vale a que aponta pro CENTRO do ambiente. Numa
  // parede sozinha o centro cai em cima dela (produto escalar ~0) e fica a
  // normal à direita, igual a antes. O botão ⇋ virar continua mandando por
  // cima disso (seg.inverterLado), pra o caso de U/ilha onde "dentro" é
  // ambíguo de verdade.
  let ix = -az, iz = ax;
  const centro = projectWallsCentroM();
  const mx = (seg.ax + seg.bx) / 2000, mz = (seg.az + seg.bz) / 2000;
  if ((centro.x - mx) * ix + (centro.z - mz) * iz < -1e-6) { ix = -ix; iz = -iz; }
  if (seg.inverterLado) { ix = -ix; iz = -iz; }
  return {
    role: idx === 0 ? 'main' : 'seg' + idx,
    wallIndex: idx,
    widthM: comp,
    originX: seg.ax / 1000,
    originZ: seg.az / 1000,
    alongDirX: ax, alongDirZ: az,
    // NORMAL À DIREITA de (ax,az) — e isto NÃO é escolha estética, é a
    // convenção que o resto do sistema já usa (2026-08-13). Conferido contra
    // a geometria antiga: parede 'main' tem alongDir (1,0) e intoDir (0,1),
    // que é (-az, ax). Eu tinha escrito a normal à ESQUERDA, e o resultado foi
    // o módulo nascer do lado de FORA do ambiente — "os módulos entram por
    // fora dessas paredes, não no chão onde deveriam".
    intoDirX: ix, intoDirZ: iz,
    // rotationY do módulo encostado: ele olha pra dentro. Mesma derivação da
    // geometria antiga — main (intoDir 0,1) = 0; left (1,0) = +90°;
    // right (-1,0) = -90°.
    rotationY: Math.atan2(ix, iz),
    segmentId: seg.id,
    thicknessMm: Number(seg.thicknessMm) || PROJECT_WALL_THICKNESS_MM,
    ceilingMm: seg.ceilingMm || null,
    // altura no FIM da parede (05/12, parede inclinada) — null = igual ao começo
    ceilingFimMm: Number(seg.ceilingFimMm) > 0 ? Number(seg.ceilingFimMm) : null,
    // Piso esticado (05/12, editor de paredes) — só vem na 1ª parede
    pisoExt: seg.pisoExt || null,
    // Textura própria da parede (29/11, Minhas texturas — portal-65). Só visual.
    tex: (typeof projectWallTexDe === 'function') ? projectWallTexDe(seg, idx) : null,
    // Só de visualização — ver alternaOculta no wall-editor.js. A parede
    // continua existindo pro projeto e pro pedido.
    oculta: !!seg.oculta,
    // Portas/janelas/passagens desta parede (2026-10-01) — x medido da ponta
    // A ao longo da face interna. Lido por makeWallPrism (recorte no 3D) e
    // pela vista frontal 2D. Ver getProjectWallOpenings (portal-06a).
    // + aberturas que são MÓDULOS (Abertura — Porta/Janela, migration 202,
    // 14/10): o buraco segue o slot — ver projectWallOpeningsWithSlots.
    openings: projectWallOpeningsWithSlots(seg, idx)
  };
}

// Aberturas da parede = as gravadas no próprio segmento (editor de Paredes)
// + os módulos-abertura que estão nesta parede (wall_structure
// abertura_porta/abertura_janela). Matt, 14/10: "nao consigo selecionar pra
// mexer nessa abertura" — como módulo, ela seleciona/arrasta/estica igual a
// qualquer outro, e o recorte vem daqui: x_mm/largura/altura do slot,
// peitoril = altura do chão do slot. Mesmo referencial do recorte
// (makeWallPrism mede da ponta A ao longo da face interna = x_mm do slot).
const PROJECT_OPENING_SLOT_TYPES = { abertura_porta: 'door', abertura_janela: 'window' };
function projectWallOpeningsWithSlots(seg, idx) {
  let base = Array.isArray(seg.openings) ? seg.openings : [];
  // + arco de passagem / nicho da Geometria (portal-29) — recorte igual
  if (typeof geometriaAberturasDaParede === 'function') {
    const geo = geometriaAberturasDaParede(idx);
    if (geo.length) base = base.concat(geo);
  }
  if (typeof projectSlots === 'undefined' || !Array.isArray(projectSlots)) return base;
  const extra = projectSlots
    .filter((s) => s && s.module && PROJECT_OPENING_SLOT_TYPES[s.module.wall_structure]
      && s.placement !== 'floor' && Number(s.wall_index || 0) === idx)
    .map((s) => ({
      id: 'slot_' + s.id,
      type: PROJECT_OPENING_SLOT_TYPES[s.module.wall_structure],
      x_mm: Number(s.x_mm) || 0,
      width_mm: Number(s.width_mm) || 0,
      height_mm: Number(s.height_mm) || 0,
      sill_mm: Number(s.floor_height_mm) || 0,
      fromSlot: true
    }));
  return extra.length ? base.concat(extra) : base;
}

// ==========================================================================
// MUDAR PAREDE NÃO MEXE NO PROJETO (2026-10-16)
// ==========================================================================
// Relato de usuário: projeto de 3 paredes cheio de módulos, adicionou uma 4ª
// parede e "o projeto ficou todo errado, módulos mudaram de posição". Matt:
// "nenhuma mudança nas paredes pode alterar o projeto já feito de forma
// nenhuma". Três causas, todas no salvar do editor de Paredes:
//   1. ÍNDICE: o módulo guarda wall_index, e o editor devolve as paredes na
//      ordem da cadeia — parede nova no COMEÇO (adicionar com a 1ª
//      selecionada faz unshift) empurra o índice de todas as outras +1 → cada
//      módulo pulava pra parede vizinha.
//   2. SENTIDO: o importar do editor começa a cadeia pela ponta livre e pode
//      INVERTER A↔B de uma parede (as aberturas ele espelha, o x_mm dos
//      módulos ninguém espelhava) → módulo ia pro outro lado da parede.
//   3. LADO DE DENTRO: vem do centro de TODAS as paredes
//      (projectWallsCentroM); parede nova desloca o centro e pode virar o
//      "dentro" de outra parede → módulo ia pra fora/girava 180°.
// A correção casa cada parede nova com a antiga (pelo id; sem id, pelas
// pontas) e, pra cada uma: congela o lado de dentro (liga/desliga
// inverterLado, a não ser que o próprio usuário tenha virado no editor),
// espelha o x_mm se o sentido inverteu, e renumera o wall_index. Módulo de
// parede APAGADA vira módulo solto no chão NO MESMO LUGAR (antes ia pra
// parede 0). Parede que o usuário de fato MOVEU continua levando os módulos
// junto (é a regra antiga, "módulos guardam wall_index + x_mm").
let projectWallPrevViewer = null;
function projectWallEditorPreview3D(segs, el) {
  if (!el || typeof ViewerComposition === 'undefined' || !ViewerComposition.createInstance) return;
  try {
    if (!el.id) el.id = 'po-wall-prev3d';
    if (!projectWallPrevViewer) { projectWallPrevViewer = ViewerComposition.createInstance(); projectWallPrevViewer.init(el.id); }
    // o viewer só desenha parede que tem lista de móveis (assemblies), mesmo vazia
    const walls = projectWallGeometryForSegments(segs || []).map((w) => Object.assign({ assemblies: [] }, w));
    projectWallPrevViewer.renderFreeformWalls(walls, viewerRoomEnvConfig(), null, { floorAssemblies: [] });
  } catch (e) { console.warn('[prévia 3D das paredes]', e); }
}

function projectWallGeometryForSegments(segs) {
  const prev = projectWallSegments;
  projectWallSegments = segs;
  try { return segs.map((seg, idx) => projectWallSegmentGeometry(seg, idx)); }
  finally { projectWallSegments = prev; }
}

function preserveProjectSlotsAcrossWallEdit(newSegs) {
  const TOL_MM = 5;
  const oldSegs = Array.isArray(projectWallSegments) ? projectWallSegments : [];
  const oldGeo = getProjectWallGeometry(); // ainda com as paredes antigas
  // Pose real (mundo) de cada módulo de parede ANTES da troca.
  const oldFrames = new Map();
  projectSlots.forEach((slot) => {
    if (!isFloorSlot(slot)) oldFrames.set(slot, getSlotWorldFrame(slot));
  });

  const ends = (g) => {
    const ax = g.originX * 1000, az = g.originZ * 1000;
    return { ax, az, bx: ax + g.alongDirX * g.widthM * 1000, bz: az + g.alongDirZ * g.widthM * 1000 };
  };
  const near = (x1, z1, x2, z2) => Math.hypot(x1 - x2, z1 - z2) <= TOL_MM;
  const oldEnds = oldGeo.map(ends);
  const used = new Set();
  const newToOld = newSegs.map((seg) => {
    let i = seg && seg.id ? oldSegs.findIndex((o, k) => !used.has(k) && o && o.id === seg.id) : -1;
    if (i < 0) {
      i = oldEnds.findIndex((e, k) => !used.has(k) && (
        (near(e.ax, e.az, seg.ax, seg.az) && near(e.bx, e.bz, seg.bx, seg.bz)) ||
        (near(e.ax, e.az, seg.bx, seg.bz) && near(e.bx, e.bz, seg.ax, seg.az))));
    }
    if (i >= 0) used.add(i);
    return i;
  });

  // Lado de dentro congelado (sem mexer no centro: inverterLado não muda as
  // pontas, então dá pra calcular a geometria nova uma vez só).
  let newGeo = projectWallGeometryForSegments(newSegs);
  newSegs.forEach((seg, j) => {
    const i = newToOld[j];
    if (i < 0 || !oldGeo[i]) return;
    const oldSeg = oldSegs[i] || {};
    if (!!seg.inverterLado !== !!oldSeg.inverterLado) return; // usuário virou de propósito
    const g = newGeo[j], o = oldGeo[i];
    if (g.intoDirX * o.intoDirX + g.intoDirZ * o.intoDirZ < 0) seg.inverterLado = !seg.inverterLado;
  });
  newGeo = projectWallGeometryForSegments(newSegs);

  const oldToNew = new Map();
  newToOld.forEach((i, j) => { if (i >= 0) oldToNew.set(i, j); });

  projectSlots.forEach((slot) => {
    if (isFloorSlot(slot)) return;
    const oldIdx = Number(slot.wall_index || 0);
    const j = oldToNew.get(oldIdx);
    if (j != null && oldGeo[oldIdx] && newGeo[j]) {
      const o = oldGeo[oldIdx], g = newGeo[j];
      if (g.alongDirX * o.alongDirX + g.alongDirZ * o.alongDirZ < 0) {
        const lenMm = g.widthM * 1000;
        slot.x_mm = Math.round((lenMm - Number(slot.x_mm || 0) - Number(slot.width_mm || 0)) * 10) / 10;
      }
      slot.wall_index = j;
      return;
    }
    // Parede apagada: fica solto no chão, mesmo lugar e mesmo giro.
    const f = oldFrames.get(slot);
    if (!f) return;
    const hMm = Number(slot.floor_height_mm || 0);
    convertProjectSlotToFloor(slot, Math.round(f.ox * 1000), Math.round(f.oz * 1000));
    slot.floor_height_mm = hMm;
    slot.floor_rotation_deg = Math.round((f.rotY * 180 / Math.PI) * 100) / 100;
    slot.wall_index = 0;
  });

  if (typeof projectActiveWallIndex !== 'undefined') {
    const j = oldToNew.get(Number(projectActiveWallIndex || 0));
    projectActiveWallIndex = j != null ? j : 0;
  }
  if (typeof projectDimViewWallIndex !== 'undefined' && projectDimViewWallIndex != null) {
    const j = oldToNew.get(Number(projectDimViewWallIndex));
    projectDimViewWallIndex = j != null ? j : null;
  }
}

// Abre a planta baixa. O que volta substitui as paredes do projeto — e os
// MÓDULOS NÃO SE MEXEM (decisão do Matt: "modulos nao mexem"). Eles guardam
// wall_index + x_mm ao longo da parede, então continuam onde estavam mesmo se
// a parede encurtar ou girar; quem quiser reposicionar, arrasta.
function openProjectWallEditor() {
  // FALHA BARULHENTA. Este `if` já existiu como `return` mudo e o botão não
  // fazia nada — sem pista nenhuma na tela. O motivo real (2026-08-13) foi
  // js/wall-editor.js não estar publicado: arquivo NOVO não é rastreado pelo
  // git, e o subir.ps1 usa `git add -u` de propósito. Mesmo tropeço do
  // layout-engine.js. Um alerta economiza a rodada inteira de diagnóstico.
  if (typeof WallEditor === 'undefined') {
    alert(I18n.t('project.wall_editor_missing'));
    return;
  }
  WallEditor.open({
    segments: projectWallSegments.length ? projectWallSegments : WallEditor.padrao(),
    ceilingMm: (roomSettings && roomSettings.ceiling_mm) || 2600,
    baseboardMm: (roomSettings && roomSettings.baseboard_mm) || 0,
    // PRÉVIA 3D só das paredes, dentro do editor (05/12, Matt: "antes de dar
    // done nas paredes poderia ter um visualizar pequeno 3D só das paredes").
    // Uma instância própria do viewer, criada uma vez e reaproveitada.
    preview3d: projectWallEditorPreview3D,
    onSave: (segs, ambiente) => {
      // ANTES de trocar as paredes: casa parede nova ↔ antiga e reancora os
      // módulos (ver preserveProjectSlotsAcrossWallEdit, 16/10).
      preserveProjectSlotsAcrossWallEdit(segs);
      projectWallSegments = segs;
      // Pé-direito e rodapé saíram da faixa e vivem aqui agora (2026-08-13).
      // Em vez de escrever em roomSettings direto, o editor ESCREVE NOS INPUTS
      // antigos e dispara o 'change' deles: aquele listener já faz tudo que
      // precisa acontecer junto (clamp, localStorage, variável RODAPE das
      // fórmulas, régua de altura máxima, re-render dos viewers). Duplicar
      // essa cadeia aqui era garantir que uma das pontas ficasse pra trás.
      if (ambiente) {
        const un = (document.getElementById('po-unit-select') || {}).value || 'mm';
        [['po-proj-ceiling-input', ambiente.ceilingMm], ['po-proj-baseboard-input', ambiente.baseboardMm]]
          .forEach(([id, mm]) => {
            const inp = document.getElementById(id);
            if (!inp || !(mm >= 0)) return;
            inp.value = formatDimension(mm, un);
            inp.dispatchEvent(new Event('change'));
          });
      }
      // Rede de segurança (não deveria sobrar ninguém depois do
      // preserveProjectSlotsAcrossWallEdit): índice fora da lista volta pra 0
      // pra não sumir do desenho.
      projectSlots.forEach((s) => {
        if (Number(s.wall_index || 0) >= projectWallSegments.length) s.wall_index = 0;
      });
      refreshProjectWallTabs();
      refreshProjectWallWidthInput();
      renderProjectCanvas();
      markProjectDirty();
    }
  });
}
(function ligaBotaoParedes() {
  const b = document.getElementById('po-proj-wall-editor-btn');
  if (b) b.addEventListener('click', openProjectWallEditor);
})();

function getProjectWallGeometry() {
  if (projectWallSegments.length) {
    return projectWallSegments.map((seg, idx) => projectWallSegmentGeometry(seg, idx));
  }
  const roles = getProjectWallRoles();
  const mainIdx = roles.indexOf('main');
  const mainWidthM = getProjectWallWidthMm(mainIdx >= 0 ? mainIdx : 0) / 1000;
  return roles.map((role, idx) => {
    const widthM = getProjectWallWidthMm(idx) / 1000;
    if (role === 'left') {
      return { role, wallIndex: idx, widthM, originX: -mainWidthM / 2, originZ: 0, alongDirX: 0, alongDirZ: 1, intoDirX: 1, intoDirZ: 0, rotationY: Math.PI / 2 };
    }
    if (role === 'right') {
      return { role, wallIndex: idx, widthM, originX: mainWidthM / 2, originZ: 0, alongDirX: 0, alongDirZ: 1, intoDirX: -1, intoDirZ: 0, rotationY: -Math.PI / 2 };
    }
    return { role, wallIndex: idx, widthM, originX: -mainWidthM / 2, originZ: 0, alongDirX: 1, alongDirZ: 0, intoDirX: 0, intoDirZ: 1, rotationY: 0 };
  });
}

// FACE CONECTADA EM AMARELO (2026-09-11) — "ja colocou a face amarela? so
// quando o modulo estiver selecionado". Mesma ideia do contorno vermelho de
// seleção (setHoverHighlight/hoverBoxHelper em viewer3d_composition.js), só
// que aqui é um plano semi-transparente amarelo colado na parede (ou no
// piso) à qual o módulo SELECIONADO está conectado hoje — não precisa estar
// arrastando, éó estar selecionado (mesmo requisito do contorno vermelho:
// chamado de dentro de refreshProject3DHighlight, que já roda em toda
// seleção/deseleção/re-render, ver portal-06c-projetos-canvas-3d-acoes.js).
// Igual ao hoverBoxHelper, o mesh vai DIRETO na scene (não em currentGroups),
// então não interfere no raycasting de pickRoomSurfaceAt/pickAssemblyAt.
// ENCAIXE PERFEITO EM VERDE (01/11, Matt: "colocar um frame verde quando
// dois módulos se conectam lado a lado ou em cima e embaixo, por cima do
// vermelho. lado a lado: altura e profundidade iguais e se tocando
// perfeitamente; em cima/embaixo: largura e profundidade iguais e se
// tocando"). Só módulos de parede, na MESMA parede. Tolerância 1 mm.
let projectJoinHighlightObjs = [];
const PROJECT_JOIN_TOL_MM = 1;
function limparProjectJoinHighlight() {
  const scene = projectEditScene();
  projectJoinHighlightObjs.forEach((o) => {
    if (scene) scene.remove(o);
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  projectJoinHighlightObjs = [];
}
function projectPerfectJoins(slot) {
  const out = [];
  if (!slot || slot.placement !== 'wall' || !Number.isFinite(Number(slot.wall_index))) return out;
  const t = PROJECT_JOIN_TOL_MM;
  const eq = (a, b) => Math.abs(Number(a) - Number(b)) <= t;
  const W = Number(slot.width_mm), H = Number(slot.height_mm), D = Number(slot.depth_mm);
  const X = Number(slot.x_mm) || 0, Y = Number(slot.floor_height_mm) || 0;
  projectSlots.forEach((o) => {
    if (o === slot || o.placement !== 'wall' || Number(o.wall_index) !== Number(slot.wall_index)) return;
    const oW = Number(o.width_mm), oH = Number(o.height_mm), oD = Number(o.depth_mm);
    const oX = Number(o.x_mm) || 0, oY = Number(o.floor_height_mm) || 0;
    const mesmoZ = eq(Number(slot.fineOffsetZMm || 0) + projectSlotWallStandoffMm(slot), Number(o.fineOffsetZMm || 0) + projectSlotWallStandoffMm(o));
    if (!mesmoZ) return;
    // lado a lado: mesma altura, profundidade e altura do chão; x encostado
    if (eq(H, oH) && eq(D, oD) && eq(Y, oY)) {
      if (eq(X + W, oX)) out.push('px');
      if (eq(oX + oW, X)) out.push('nx');
    }
    // em cima/embaixo: mesma largura, profundidade e x; y encostado
    if (eq(W, oW) && eq(D, oD) && eq(X, oX)) {
      if (eq(Y + H, oY)) out.push('py');
      if (eq(oY + oH, Y)) out.push('ny');
    }
  });
  return out;
}
// Encaixe perfeito pelo MUNDO 3D (02/12, Matt: "aqui não fica verde quando
// estão conectados" — módulo pendurado em painel é peça de chão por baixo,
// e a regra acima só olha módulo de parede x módulo de parede). Compara a
// pose real (group) dos dois: mesmo giro, e encostados lado a lado ou em
// cima/embaixo, com as mesmas medidas da regra de parede. Vale pra qualquer
// par em que pelo menos um não é de parede (parede x parede segue acima).
function projectPerfectJoinsMundo(slot) {
  const out = [];
  if (!slot || typeof THREE === 'undefined' || typeof ViewerProjectEdit === 'undefined' || !ViewerProjectEdit.findGroupBySlotId) return out;
  const pose = (s) => {
    const g = ViewerProjectEdit.findGroupBySlotId(s.id);
    if (!g || !g.getWorldPosition) return null;
    g.updateMatrixWorld(true);
    const p = g.getWorldPosition(new THREE.Vector3());
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(g.getWorldQuaternion(new THREE.Quaternion()));
    return { x: p.x * 1000, y: p.y * 1000, z: p.z * 1000, rot: Math.atan2(f.x, f.z) };
  };
  const a = pose(slot);
  if (!a) return out;
  const t = PROJECT_JOIN_TOL_MM + 0.5;
  const eq = (u, v) => Math.abs(Number(u) - Number(v)) <= t;
  const W = Number(slot.width_mm), H = Number(slot.height_mm), D = Number(slot.depth_mm);
  const ux = Math.cos(a.rot), uz = -Math.sin(a.rot); // local +X (direita)
  const nx = Math.sin(a.rot), nz = Math.cos(a.rot);  // local +Z (frente)
  projectSlots.forEach((o) => {
    if (o === slot || o.oculto) return;
    if (slot.placement === 'wall' && o.placement === 'wall') return; // já coberto pela regra de parede
    const b = pose(o);
    if (!b) return;
    let dr = Math.abs(((b.rot - a.rot) * 180 / Math.PI) % 360);
    if (dr > 180) dr = 360 - dr;
    if (dr > 0.5) return;
    const oW = Number(o.width_mm), oH = Number(o.height_mm), oD = Number(o.depth_mm);
    const vx = b.x - a.x, vz = b.z - a.z, dy = b.y - a.y;
    const dx = vx * ux + vz * uz, dz = vx * nx + vz * nz;
    if (!eq(D, oD) || !eq(dz, 0)) return;
    if (eq(H, oH) && eq(dy, 0)) {
      if (eq(dx, (W + oW) / 2)) out.push('px');
      if (eq(dx, -(W + oW) / 2)) out.push('nx');
    }
    if (eq(W, oW) && eq(dx, 0)) {
      if (eq(dy, H)) out.push('py');
      if (eq(dy, -oH)) out.push('ny');
    }
  });
  return out;
}
function refreshProjectJoinHighlight() {
  limparProjectJoinHighlight();
  if (selectedProjectSlotId == null) return;
  const scene = projectEditScene();
  if (!scene || typeof THREE === 'undefined') return;
  const slot = projectSlots.find((s) => s.id === selectedProjectSlotId);
  if (!slot) return;
  const faces = Array.from(new Set(projectPerfectJoins(slot).concat(projectPerfectJoinsMundo(slot))));
  if (!faces.length) return;
  const baseFrame = getSlotWorldFrame(slot);
  if (!baseFrame) return;
  // Pose REAL do módulo na cena (01/11, Matt: "esse frame verde esta
  // deslocado") — getSlotWorldFrame é a pose "encostada" do modelo de dados
  // e ignora o ajuste fino só visual (fineOffsetZMm = afastar da parede,
  // fineRotYDeg, z_order). O contorno vermelho usa o group de verdade, então
  // o verde também: posição/giro Y do group no mundo, medidas do slot.
  const frame = Object.assign({}, baseFrame);
  const grp = (typeof ViewerProjectEdit !== 'undefined' && ViewerProjectEdit.findGroupBySlotId)
    ? ViewerProjectEdit.findGroupBySlotId(slot.id) : null;
  if (grp && grp.getWorldPosition) {
    grp.updateMatrixWorld(true);
    const wp = grp.getWorldPosition(new THREE.Vector3());
    const wq = grp.getWorldQuaternion(new THREE.Quaternion());
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(wq); // local +Z (frente) no mundo
    frame.ox = wp.x; frame.oy = wp.y; frame.oz = wp.z;
    frame.rotY = Math.atan2(fwd.x, fwd.z); // mesma convenção de getModuleFaceGeometry (N = sin, cos)
  }
  faces.forEach((faceKey) => {
    const fg = getModuleFaceGeometry(frame, faceKey);
    if (!fg) return;
    const geom = new THREE.EdgesGeometry(new THREE.PlaneGeometry(fg.width, fg.height));
    const mat = new THREE.LineBasicMaterial({ color: 0x1fbf5a, depthTest: false, linewidth: 3 });
    const line = new THREE.LineSegments(geom, mat);
    const right = new THREE.Vector3(fg.right.x, fg.right.y, fg.right.z);
    const up = new THREE.Vector3(fg.up.x, fg.up.y, fg.up.z);
    const normal = new THREE.Vector3().crossVectors(right, up);
    line.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, normal));
    line.position.set(fg.center.x, fg.center.y, fg.center.z);
    line.renderOrder = 1000; // por cima do contorno vermelho (999)
    line.name = 'ar-export-exclude';
    scene.add(line);
    projectJoinHighlightObjs.push(line);
  });
}

let projectConnectedFaceHighlightMesh = null;
const PROJECT_FACE_HIGHLIGHT_OFFSET_M = 0.01; // some pra dentro do ambiente, só pra não brigar (z-fighting) com a própria parede/piso
function limparProjectConnectedFaceHighlight() {
  if (!projectConnectedFaceHighlightMesh) return;
  const scene = projectEditScene();
  if (scene) scene.remove(projectConnectedFaceHighlightMesh);
  if (projectConnectedFaceHighlightMesh.geometry) projectConnectedFaceHighlightMesh.geometry.dispose();
  if (projectConnectedFaceHighlightMesh.material) projectConnectedFaceHighlightMesh.material.dispose();
  projectConnectedFaceHighlightMesh = null;
}
function refreshProjectConnectedFaceHighlight() {
  limparProjectConnectedFaceHighlight();
  if (selectedProjectSlotId == null) return;
  const scene = projectEditScene();
  if (!scene || typeof THREE === 'undefined') return;
  const slot = projectSlots.find((s) => s.id === selectedProjectSlotId);
  if (!slot) return;

  const mat = new THREE.MeshBasicMaterial({
    color: 0xf3c623, // tan/amarelo — mesmo tom da referência do Promob
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  let geom = null;
  let posX = 0, posY = 0, posZ = 0;
  let quat = null;

  // Modo ocupação (teste 02/12): módulo na frente de painel -> amarelo na
  // FRENTE do painel, não na parede (a parede ali está ocupada pelo painel).
  const painelApoio = (typeof projectOcupacaoPainelDeApoio === 'function') ? projectOcupacaoPainelDeApoio(slot) : null;
  const painelFace = painelApoio ? getModuleFaceGeometry(getSlotWorldFrame(painelApoio), 'pz') : null;
  if (painelFace) {
    geom = new THREE.PlaneGeometry(painelFace.width, painelFace.height);
    const right = new THREE.Vector3(painelFace.right.x, painelFace.right.y, painelFace.right.z);
    const up = new THREE.Vector3(painelFace.up.x, painelFace.up.y, painelFace.up.z);
    const normal = new THREE.Vector3().crossVectors(right, up);
    quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, normal));
    posX = painelFace.center.x + painelFace.normal.x * PROJECT_FACE_HIGHLIGHT_OFFSET_M;
    posY = painelFace.center.y + painelFace.normal.y * PROJECT_FACE_HIGHLIGHT_OFFSET_M;
    posZ = painelFace.center.z + painelFace.normal.z * PROJECT_FACE_HIGHLIGHT_OFFSET_M;
  } else if (slot.placement === 'wall' && Number.isFinite(Number(slot.wall_index))) {
    const wallGeo = getProjectWallGeometry().find((w) => w.wallIndex === Number(slot.wall_index));
    if (!wallGeo) { mat.dispose(); return; }
    // altura DESTA parede (01/11, Matt: "depois que eu subi a parede, a área
    // de conexão permaneceu na altura inferior") — própria, senão a do ambiente
    const heightM = ((wallGeo.ceilingMm > 0 ? wallGeo.ceilingMm : (roomSettings && roomSettings.ceiling_mm)) || 2600) / 1000;
    geom = new THREE.PlaneGeometry(wallGeo.widthM, heightM);
    const right = new THREE.Vector3(wallGeo.alongDirX, 0, wallGeo.alongDirZ);
    const up = new THREE.Vector3(0, 1, 0);
    // BUG achado 2026-09-11 (relato do Matt: "faixa amarela ta ao contrario,
    // como se tivesse girado no ambiente") — intoDir vem de
    // projectWallSegmentGeometry, que ESCOLHE o lado (pro centro do ambiente,
    // ou invertido pelo botão ⇋) — em metade dos casos intoDir é o OPOSTO de
    // cross(right,up), e usar esse vetor oposto direto no makeBasis monta uma
    // REFLEXÃO (determinante -1), não uma rotação — Quaternion.
    // setFromRotationMatrix não sabe representar reflexão nenhuma, e o
    // resultado é a orientação torta/diagonal que o Matt viu. Corrigido:
    // pra ORIENTAR o plano, usa sempre cross(right,up) (garantidamente uma
    // rotação de verdade, não importa o sentido de intoDir); intoDir de
    // verdade continua servindo só pro empurrãozinho de posição (fora do
    // plano, evita z-fighting), onde o sentido não muda nada visualmente.
    const intoReal = new THREE.Vector3(wallGeo.intoDirX, 0, wallGeo.intoDirZ);
    const normal = new THREE.Vector3().crossVectors(right, up);
    const basis = new THREE.Matrix4().makeBasis(right, up, normal);
    quat = new THREE.Quaternion().setFromRotationMatrix(basis);
    posX = wallGeo.originX + wallGeo.alongDirX * (wallGeo.widthM / 2) + intoReal.x * PROJECT_FACE_HIGHLIGHT_OFFSET_M;
    posZ = wallGeo.originZ + wallGeo.alongDirZ * (wallGeo.widthM / 2) + intoReal.z * PROJECT_FACE_HIGHLIGHT_OFFSET_M;
    posY = heightM / 2;
  } else if (slot.attached_to_slot_id != null && slot.attached_face) {
    // RODADA 2 (2026-09-11) — módulo conectado na face de OUTRO MÓDULO.
    // Mesma ideia da parede/piso acima (plano amarelo colado, offset de 1cm
    // pra não brigar com a peça de verdade), só que a geometria da face vem
    // de getModuleFaceGeometry (portal-08, mesma conta que posiciona o
    // filho em computeModuleFaceAttachmentTransform) em vez de
    // getProjectWallGeometry/getFloorRectM.
    const target = projectSlots.find((s) => s.id === slot.attached_to_slot_id);
    const targetFrame = target ? getSlotWorldFrame(target) : null;
    const faceGeo = targetFrame ? getModuleFaceGeometry(targetFrame, slot.attached_face) : null;
    if (!faceGeo) { mat.dispose(); return; }
    geom = new THREE.PlaneGeometry(faceGeo.width, faceGeo.height);
    const right = new THREE.Vector3(faceGeo.right.x, faceGeo.right.y, faceGeo.right.z);
    const up = new THREE.Vector3(faceGeo.up.x, faceGeo.up.y, faceGeo.up.z);
    // MESMO BUG da parede acima (ver comentário grande lá) — faceGeo.normal
    // (getModuleFaceGeometry) é REFLEXO de cross(right,up) em 3 das 6 faces
    // ('nz', 'px', 'py' — conferido numericamente), o que quebra o
    // Quaternion.setFromRotationMatrix. Mesmo fix: cross(right,up) pra
    // ORIENTAR (sempre rotação de verdade), faceGeo.normal de verdade só pro
    // empurrãozinho de posição.
    const normalReal = new THREE.Vector3(faceGeo.normal.x, faceGeo.normal.y, faceGeo.normal.z);
    const normal = new THREE.Vector3().crossVectors(right, up);
    const basis = new THREE.Matrix4().makeBasis(right, up, normal);
    quat = new THREE.Quaternion().setFromRotationMatrix(basis);
    posX = faceGeo.center.x + normalReal.x * PROJECT_FACE_HIGHLIGHT_OFFSET_M;
    posY = faceGeo.center.y + normalReal.y * PROJECT_FACE_HIGHLIGHT_OFFSET_M;
    posZ = faceGeo.center.z + normalReal.z * PROJECT_FACE_HIGHLIGHT_OFFSET_M;
  } else if (slot.placement === 'floor' && ViewerProjectEdit.getFloorRectM) {
    const rect = ViewerProjectEdit.getFloorRectM();
    if (!rect) { mat.dispose(); return; }
    geom = new THREE.PlaneGeometry(rect.x1 - rect.x0, rect.z1 - rect.z0);
    quat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2); // deitado, olhando pra CIMA
    posX = (rect.x0 + rect.x1) / 2;
    posZ = (rect.z0 + rect.z1) / 2;
    posY = PROJECT_FACE_HIGHLIGHT_OFFSET_M;
  } else {
    mat.dispose();
    return;
  }

  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(posX, posY, posZ);
  if (quat) mesh.quaternion.copy(quat);
  mesh.renderOrder = 10;
  mesh.userData.legnoConnectedFaceHighlight = true;
  scene.add(mesh);
  projectConnectedFaceHighlightMesh = mesh;
}

function generateProject3D() {
  const wrap = document.getElementById('po-proj-3d-wrap');
  const canvas = document.getElementById('po-proj-3d-canvas');
  if (!wrap || !canvas) return;
  wrap.style.display = 'block';

  if (!ViewerProject || !ViewerProject.available()
    || typeof Viewer3D === 'undefined' || !Viewer3D.buildStandaloneAssembly) {
    canvas.innerHTML = `<p class="hint">${I18n.t('composition.not_available_3d')}</p>`;
    return;
  }

  ViewerProject.init('po-proj-3d-canvas');
  ensurePhotoFrameOverlay('po-proj-3d-canvas');

  // Forma 'single' (o caso de sempre) continua chamando renderFreeform tal
  // e qual — zero risco de regressão pro fluxo já existente. Só forma
  // dupla/C-U (2-3 paredes) passa pelo caminho novo (renderFreeformWalls,
  // ver viewer3d_composition.js).
  // Parede única E sem nenhuma ilha no chão continua no caminho antigo
  // (renderFreeform) tal e qual — zero risco de regressão. Ilha no chão
  // (2026-08-08) só existe no caminho multi-parede (renderFreeformWalls, que
  // é quem sabe posicionar por coordenada de mundo), então basta UMA ilha pra
  // o projeto de parede única também passar por lá.
  const floorAssemblies = buildProjectAssemblies(projectFloorSlots());
  // PLANTA DESENHADA SEMPRE PELO CAMINHO MULTI-PAREDE (2026-08-18): so quem
  // NAO tem wall_segments (projeto salvo no modelo velho de forma fixa) cai
  // no renderFreeform de uma parede centrada na origem. Com planta desenhada
  // a parede pode estar em qualquer lugar/angulo, e quem sabe posicionar por
  // coordenada de mundo e o renderFreeformWalls — mesmo caminho da cena de
  // edicao (renderProjectCanvasFrontCorner), pra os dois 3D concordarem.
  if (!projectWallSegments.length && getProjectWallCount() <= 1 && !floorAssemblies.length) {
    const assemblies = buildProjectAssemblies(projectSlots);
    ViewerProject.renderFreeform(assemblies, getProjectWallWidthMm() / 1000, viewerRoomEnvConfig());
  } else {
    // Mesmo filtro de parede oculta da Vista de Canto — os dois viewers
    // precisam concordar, senão o painel "Visualizar 3D" mostraria a parede
    // que você acabou de esconder.
    const wallsData = getProjectWallGeometry().filter((w) => !w.oculta).map((wall) => ({
      ...wall,
      assemblies: buildProjectAssemblies(projectSlotsOnWall(wall.wallIndex))
    }));
    ViewerProject.renderFreeformWalls(wallsData, viewerRoomEnvConfig(), null, { floorAssemblies });
  }

  refreshProjectOpenButtons();
}

// Botões "Abrir portas"/"Abrir gavetas" da Projetos — mesmo padrão de
// refreshCompositionOpenButtons (ver comentário lá), só que apontando pro
// estado PRÓPRIO de ViewerProject.
function refreshProjectOpenButtons() {
  const doorsBtn = document.getElementById('po-proj-toggle-doors-btn');
  const drawersBtn = document.getElementById('po-proj-toggle-drawers-btn');
  if (!doorsBtn && !drawersBtn) return;

  // 25/10 (Matt: "na visão 3D os botões de abrir porta e gaveta não
  // funcionam"): olhava só slot.pieces — gaveta/porta que vem do Construtor
  // (Base 4 Drawers, NEW Classic...) não está lá e o botão sumia. Agora vale
  // o que a CENA montou (countOpenables) ou as peças efetivas do slot.
  const efetivas = (slot) => { try { return projectSlotEffectivePieces(slot); } catch (e) { return slot.pieces; } };
  const naCena = (kind) => { try { return ViewerProject && ViewerProject.countOpenables ? ViewerProject.countOpenables(kind) : 0; } catch (e) { return 0; } };
  const hasHinge = naCena('hinge') > 0 || projectSlots.some((slot) => treeHasHinge(slot.pieces, false, false) || treeHasHinge(efetivas(slot), false, false));
  const hasSlide = naCena('slide') > 0 || projectSlots.some((slot) => treeHasSlide(slot.pieces, false, false) || treeHasSlide(efetivas(slot), false, false));

  if (doorsBtn) {
    doorsBtn.style.display = hasHinge ? 'inline-block' : 'none';
    doorsBtn.dataset.openLabel = I18n.t('step2.open_doors');
    doorsBtn.dataset.closeLabel = I18n.t('step2.close_doors');
    const isOpen = ViewerProject && ViewerProject.areDoorsOpen && ViewerProject.areDoorsOpen();
    doorsBtn.textContent = isOpen ? doorsBtn.dataset.closeLabel : doorsBtn.dataset.openLabel;
  }
  if (drawersBtn) {
    drawersBtn.style.display = hasSlide ? 'inline-block' : 'none';
    drawersBtn.dataset.openLabel = I18n.t('step2.open_drawers');
    drawersBtn.dataset.closeLabel = I18n.t('step2.close_drawers');
    const isOpen = ViewerProject && ViewerProject.areDrawersOpen && ViewerProject.areDrawersOpen();
    drawersBtn.textContent = isOpen ? drawersBtn.dataset.closeLabel : drawersBtn.dataset.openLabel;
  }
}

const projToggleDoorsBtn = document.getElementById('po-proj-toggle-doors-btn');
if (projToggleDoorsBtn) {
  projToggleDoorsBtn.addEventListener('click', () => {
    try {
      const isOpen = ViewerProject.toggleDoors();
      projToggleDoorsBtn.textContent = isOpen
        ? (projToggleDoorsBtn.dataset.closeLabel || I18n.t('step2.close_doors'))
        : (projToggleDoorsBtn.dataset.openLabel || I18n.t('step2.open_doors'));
    } catch (err) {
      // Sem 3D o botão não faz nada.
    }
  });
}

const projToggleDrawersBtn = document.getElementById('po-proj-toggle-drawers-btn');
if (projToggleDrawersBtn) {
  projToggleDrawersBtn.addEventListener('click', () => {
    try {
      const isOpen = ViewerProject.toggleDrawers();
      projToggleDrawersBtn.textContent = isOpen
        ? (projToggleDrawersBtn.dataset.closeLabel || I18n.t('step2.close_drawers'))
        : (projToggleDrawersBtn.dataset.openLabel || I18n.t('step2.open_drawers'));
    } catch (err) {
      // Sem 3D o botão não faz nada.
    }
  });
}

// MODO APRESENTAÇÃO na Visualização 3D (2026-10-25, Matt: "visualizador 3D
// meio renderizado... pra apresentação ao cliente"). Liga/desliga sombras,
// luz de ambiente e tira o contorno de desenho — ver setPresentationMode em
// viewer3d_composition.js. Fica ligado enquanto a janela estiver aberta;
// fechar a Visualização 3D desliga.
(function ligaApresentacao() {
  const btn = document.getElementById('po-proj-present-btn');
  if (!btn) return;
  const TXT = { pt: ['Apresentação', 'Sair da apresentação'], en: ['Presentation', 'Exit presentation'], es: ['Presentación', 'Salir de presentación'] };
  const pinta = (on) => {
    const lang = (typeof I18n !== 'undefined' && I18n.getLanguage && I18n.getLanguage()) || 'pt';
    const t = TXT[lang] || TXT.pt;
    const lbl = document.getElementById('po-proj-present-lbl');
    if (lbl) lbl.textContent = on ? t[1] : t[0];
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  };
  pinta(false);
  btn.addEventListener('click', async () => {
    if (!ViewerProject || !ViewerProject.setPresentationMode) return;
    const quer = !(ViewerProject.isPresentationMode && ViewerProject.isPresentationMode());
    btn.disabled = true;
    try { await ViewerProject.setPresentationMode(quer); pinta(quer); }
    catch (e) { console.warn('[apresentação]', e); pinta(false); }
    finally { btn.disabled = false; }
  });
  const fechar = document.getElementById('po-proj-close-3d-btn');
  if (fechar) fechar.addEventListener('click', () => {
    if (ViewerProject && ViewerProject.isPresentationMode && ViewerProject.isPresentationMode()) { ViewerProject.setPresentationMode(false); pinta(false); }
  });
})();

// Junção automática de rodapé (migration 137) — mesmo padrão do botão de
// Colisão (portal-06b: setProjectCollisionEnabled), não do abrir-porta/
// gaveta acima: é um toggle de sessão que fica ligado/desligado (classe
// .active), não um verbo de ação com texto que troca.
const projBaseboardJoinBtn = document.getElementById('po-proj-baseboard-join-btn');
if (projBaseboardJoinBtn) {
  projBaseboardJoinBtn.addEventListener('click', () => setProjectBaseboardJoinEnabled(!projectBaseboardJoinEnabled));
  projBaseboardJoinBtn.classList.toggle('active', projectBaseboardJoinEnabled);
}

// ---------- TESTE de AR no navegador (2026-08-01, pedido do usuário) ----------
// Pergunta: "dá pra colocar o móvel projetado num ambiente real, com
// câmera ao vivo, andando em volta?" — resposta: sim, sem óculos, via
// Scene Viewer do Google (Android) / AR Quick Look (iOS), sem app nenhum.
// Este bloco é só o PRIMEIRO teste, cobrindo só Android:
//   1. Pega a MESMA THREE.Scene que a aba Projetos já montou em 3D
//      (ViewerProject.getScene(), ver viewer3d_composition.js — nenhuma
//      peça/posição/cor é recalculada, é a cena visível na tela).
//   2. Exporta ela pra .glb via THREE.GLTFExporter (script CDN em
//      portal.html, mesma versão r128 do resto do 3D).
//   3. Sobe o .glb pro bucket 'gallery-images' do Supabase Storage (mesmo
//      bucket já usado pra imagem de IA da Galeria — reaproveitado aqui só
//      pra ter uma URL https pública sem precisar de infra nova; se o
//      bucket tiver allow-list de MIME type travada em image/*, o upload
//      falha e Matt precisa liberar 'model/gltf-binary' nas policies dele,
//      ou criar um bucket novo só pra isso).
//   4. Monta o link "intent://" do Scene Viewer (só existe no Chrome
//      Android + Google app instalado) e redireciona — o próprio Android
//      abre a câmera, detecta o chão/parede e planta o móvel em escala
//      real (mesmas medidas mm do configurador).
// iOS ficou de fora deste teste (precisa de .usdz, exportador diferente).
function isAndroidBrowser() {
  return /Android/i.test(navigator.userAgent || '');
}

// PAUSADO (pedido do usuário, 2026-08-02: "pode retirar o ar que colocamos,
// nao quero continuar essa funcao por enquanto") — o wrap já nasce
// display:none no HTML (po-proj-ar-test-wrap) e este era o único código que
// tirava ele do escondido; comentado em vez de apagado (mesmo padrão de
// room_view_hidden/composicao_favoritos_hidden — reversível, é só
// descomentar de volta). generateArGlbForProject (abaixo) fica intocado, só
// inalcançável pela UI. Não mexe em captureProjectThumbnail (usado por
// "Meus Projetos", ver saveProjectFavorite) — função separada, só reaproveita
// a mesma técnica de snapshot, não depende deste bloco.
// (function initArTestVisibility() {
//   const wrap = document.getElementById('po-proj-ar-test-wrap');
//   if (wrap && isAndroidBrowser()) wrap.style.display = '';
// })();

async function generateArGlbForProject() {
  const statusEl = document.getElementById('po-proj-ar-test-status');
  const btn = document.getElementById('po-proj-test-ar-btn');
  const setStatus = (text) => { if (statusEl) statusEl.textContent = text; };

  if (!ViewerProject || !ViewerProject.getScene || typeof THREE === 'undefined' || !THREE.GLTFExporter) {
    setStatus(I18n.t('ar.no_3d'));
    return;
  }
  const scene = ViewerProject.getScene();
  if (!scene) {
    setStatus(I18n.t('ar.no_scene'));
    return;
  }

  if (btn) btn.disabled = true;
  setStatus(I18n.t('ar.generating'));

  // Esconde cotas CAD/ambiente virtual/contorno de hover antes de exportar
  // (tag 'ar-export-exclude', ver viewer3d_composition.js) — nenhum desses
  // faz sentido plantado no ambiente REAL do cliente via Scene Viewer, e um
  // deles (Sprite/Line de texto e o ambiente virtual com múltiplos
  // materiais) é o suspeito mais provável do Scene Viewer recusar o arquivo
  // ("algo errado com este objeto"). GLTFExporter.parse tem onlyVisible:true
  // por padrão, então só esconder já tira do .glb sem remover nada da cena
  // ao vivo (restaura a visibilidade original logo depois, mesmo em erro).
  const hiddenForExport = [];
  scene.traverse((obj) => {
    if (obj.name === 'ar-export-exclude' && obj.visible) {
      hiddenForExport.push(obj);
      obj.visible = false;
    }
  });

  try {
    const arrayBuffer = await new Promise((resolve, reject) => {
      const exporter = new THREE.GLTFExporter();
      // maxTextureSize (2026-08-01, arquivo de 20MB no 1º teste real): sem
      // isso o GLTFExporter reencoda CADA textura de cor/veio de madeira no
      // tamanho ORIGINAL do arquivo fonte (muitas vezes 2000px+, e se tiver
      // canal alpha vira PNG sem perdas, bem mais pesado que o JPEG fonte) —
      // pra visualização em AR no celular 1024px já é mais que suficiente
      // (a tela do celular não mostra a diferença), e reduz MUITO o arquivo
      // final (upload mais rápido + Scene Viewer carrega mais rápido).
      exporter.parse(scene, resolve, { binary: true, maxTextureSize: 1024 }, reject);
    });
    const blob = new Blob([arrayBuffer], { type: 'model/gltf-binary' });

    setStatus(I18n.t('ar.uploading'));
    const path = `ar-test/${crypto.randomUUID()}.glb`;
    const { error: uploadError } = await supabaseClient.storage.from('gallery-images').upload(path, blob, {
      contentType: 'model/gltf-binary',
      upsert: false
    });
    if (uploadError) throw uploadError;
    const { data: urlData } = supabaseClient.storage.from('gallery-images').getPublicUrl(path);
    const publicUrl = urlData.publicUrl;

    // Scene Viewer: https://developers.google.com/ar/develop/scene-viewer
    const sceneViewerUrl =
      `intent://arvr.google.com/scene-viewer/1.0?file=${encodeURIComponent(publicUrl)}` +
      `&mode=ar_preferred&title=${encodeURIComponent(I18n.t('ar.scene_title'))}` +
      `#Intent;scheme=https;package=com.google.android.googlequicksearchbox;` +
      `action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(publicUrl)};end;`;

    // Link clicável ANTES de tentar o redirect automático — o upload acima
    // teve um await no meio (rede), então o navegador pode já não considerar
    // isto "resposta direta a um clique" e bloquear a navegação automática
    // pro intent://. Com o link na tela, Matt sempre consegue abrir na mão
    // mesmo se o redirect automático falhar silenciosamente.
    // publicUrl também exposto como TEXTO puro (selecionável/copiável) e no
    // console (2026-08-01, debug do "falha ao carregar objeto" no Scene
    // Viewer — precisa do link cru pra validar o .glb fora do celular, sem
    // depender do intent:// que só funciona dentro do próprio Android).
    console.log('[AR test] modelo .glb:', publicUrl, `(${(arrayBuffer.byteLength / 1024 / 1024).toFixed(2)} MB)`);
    if (statusEl) {
      statusEl.innerHTML = I18n.t('ar.model_ready', { mb: (arrayBuffer.byteLength / 1024 / 1024).toFixed(1) }) +
        `<a href="${sceneViewerUrl}">${I18n.t('ar.open_link')}</a> ${I18n.t('ar.open_link_hint')}<br>` +
        `<span style="font-size:11px;word-break:break-all;user-select:all;">${publicUrl}</span>`;
    }
    window.location.href = sceneViewerUrl;
  } catch (err) {
    console.error('generateArGlbForProject', err);
    setStatus(I18n.t('ar.error', { msg: (err && err.message) || err }));
  } finally {
    hiddenForExport.forEach((obj) => { obj.visible = true; });
    if (btn) btn.disabled = false;
  }
}

const projTestArBtn = document.getElementById('po-proj-test-ar-btn');
if (projTestArBtn) {
  projTestArBtn.addEventListener('click', generateArGlbForProject);
}

// ---------- Exportar pro SketchUp (COLLADA .dae + texturas, .zip) ----------
// 2026-09-07/08, pedido do Matt: "quero um botao que exporte o arquivo 3d
// gerado para sketchup. com as texturas de preferencia". 1ª versão saiu em
// OBJ+MTL (eu tinha entendido que SketchUp Pro importa .obj nativo) — Matt
// testou e o diálogo de Importar do SketchUp DELE nem lista .obj como opção
// (só SketchUp/3DS/COLLADA/DEM/DWG-DXF/IFC/KMZ/STL, print em anexo). Ou
// seja: OBJ só entraria instalando a extensão "OBJ Importer" da Trimble.
// Trocado pra COLLADA (.dae) — ESSE sim aparece nativo na lista dele, sem
// instalar nada, cumprindo a promessa original de "abre direto".
//
// three.js (r128, mesma versão CDN do resto do 3D) não tem um exportador
// COLLADA oficial nos examples/ (só tem GLTFExporter, usado no teste de AR
// acima) — esse .dae é escrito na mão, andando pela MESMA THREE.Scene da
// Vista de Canto (ViewerProject.getScene(), nenhum recálculo). Reaproveita a
// tag 'ar-export-exclude' (viewer3d_composition.js) pra pular cotas CAD/
// ambiente virtual/contorno de hover — mesma regra "não faz sentido num
// arquivo externo" das duas exportações. Texturas reencodadas em JPEG a
// partir da própria Texture já carregada (mesma técnica de canvas do
// GLTFExporter no teste de AR — funciona pelo mesmo motivo: TextureLoader
// do three.js já carrega com crossOrigin 'anonymous' por padrão).
//
// UNIDADE/EIXO: ao contrário do OBJ (que não carrega unidade nenhuma junto),
// COLLADA declara <unit meter="1"/> e <up_axis>Y_UP</up_axis> no <asset> —
// o SketchUp lê isso e importa na escala certa sozinho, sem precisar
// escolher "Metros" na mão (era o aviso que existia na 1ª versão em OBJ).
const SKETCHUP_EXPORT_EXCLUDE_TAG = 'ar-export-exclude';

// Liga/desliga o export em cor sólida em vez de textura (2026-09-08, Matt:
// "por mais que exporte a textura eu nao sei carregar, entao penso em
// colocar nao a textura mas sim uma cor generica so com as cordenadas mais
// proxima da textura, seria possivel ? ai nao chegaria tudo preto pro
// sketchup") — problema real do fluxo dele: SketchUp SÓ acha a imagem se o
// .dae for aberto de dentro da pasta extraída do .zip (arquivo.jpg do lado
// do modelo.dae); abrir só o .dae solto, ou de dentro do .zip ainda
// fechado, dá exatamente o "tudo preto"/"não existe" que ele via antes.
// Com isso ligado, buildSketchupCollada nem referencia imagem nenhuma — cada
// material vira uma <color> sólida (ver sketchupTextureAverageColor logo
// abaixo), então não tem arquivo pra perder o link nunca.
let exportSketchupSolidColorOn = false;

function sketchupSafeId(name, fallback) {
  let s = (name || '').toString().trim().replace(/[^\w.-]+/g, '_');
  if (!s || /^[0-9]/.test(s)) s = fallback + (s ? '_' + s : '');
  return s;
}

function sketchupEscapeXml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

// Sobe a árvore inteira (não só o objeto): scene.traverse() visita filhos
// mesmo com o PAI invisível (hide/show de módulo esconde o GRUPO, não cada
// peça), então "obj.visible" sozinho deixaria peça escondida vazando pro
// arquivo exportado.
function isSketchupExportExcluded(obj) {
  // Caixa invisível de clique (hitbox) do módulo (2026-09-07, Matt: "esta
  // indo um bloco do pai tambem. como ele vai solido acaba atrapalhando
  // todo desenho") — é um THREE.Mesh de verdade (BoxGeometry do tamanho
  // INTEIRO do módulo), filho do group do módulo ("pai" = assembly.group,
  // ver portal-08-projetos-paredes.js ~linha 1985), com opacity:0 pra
  // ficar invisível SÓ no viewer daqui. opacity/transparent não é algo que
  // um exportador de malha olhe — a caixa saía sólida e do tamanho do
  // móvel inteiro, tampando o desenho de verdade no SketchUp. `visible`
  // continua true nela de propósito (senão o raycast de clique também
  // pararia de funcionar, ver isHitboxProxy em viewer3d_composition.js),
  // então tem que ser um check à parte, não cai no `p.visible === false`
  // abaixo.
  if (obj.userData && obj.userData.isHitboxProxy) return true;
  let p = obj;
  while (p) {
    if (p.name === SKETCHUP_EXPORT_EXCLUDE_TAG || p.visible === false) return true;
    p = p.parent;
  }
  return false;
}

// Reencoda a imagem de uma THREE.Texture em JPEG (Blob) via canvas — mesma
// técnica que o GLTFExporter usa por baixo dos panos no teste de AR.
function sketchupTextureToJpegBlob(texture) {
  return new Promise((resolve) => {
    try {
      const img = texture.image;
      const w = img && (img.width || img.naturalWidth);
      const h = img && (img.height || img.naturalHeight);
      if (!w || !h) { resolve(null); return; }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.88);
    } catch (e) {
      console.error('sketchupTextureToJpegBlob', e);
      resolve(null); // 1 textura falhar não pode derrubar o export inteiro — fica sem aquela imagem, o resto do arquivo continua
    }
  });
}

// Reduz a textura inteira a 1 pixel (desenhando ela encolhida num canvas de
// 1x1 com suavização ligada) pra pegar uma cor MÉDIA de verdade — não o
// pixel do canto nem uma amostra qualquer. É síncrono (ao contrário do
// sketchupTextureToJpegBlob acima, que usa canvas.toBlob assíncrono) porque
// getImageData não precisa esperar nada além da imagem já estar carregada,
// o que exportProjectToSketchUp já garante (waitForPendingTextures) antes
// de chamar buildSketchupCollada.
function sketchupTextureAverageColor(texture) {
  try {
    const img = texture.image;
    const w = img && (img.width || img.naturalWidth);
    const h = img && (img.height || img.naturalHeight);
    if (!w || !h) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, 0, 0, w, h, 0, 0, 1, 1);
    const px = ctx.getImageData(0, 0, 1, 1).data;
    return { r: px[0] / 255, g: px[1] / 255, b: px[2] / 255 };
  } catch (e) {
    console.error('sketchupTextureAverageColor', e);
    return null; // mesma ideia do catch acima: 1 textura falhar não derruba o export, só sobra a cor padrão do material (branco)
  }
}

// Monta o .dae (texto XML) a partir da cena — devolve também um Map
// Texture -> nome de arquivo, pra escrever as imagens depois (async, feito
// à parte porque canvas.toBlob é assíncrono e essa função aqui não precisa
// ser). Cada MESH vira uma <geometry> com índice LOCAL (0-based, começa do
// zero de novo a cada peça — diferente do .obj, que era um contador global
// pro arquivo inteiro); cada grupo de material dentro da peça vira um bloco
// <triangles> próprio, com um "símbolo" local (Sym1, Sym2...) resolvido pro
// material de verdade no <bind_material> do <node> — permite a MESMA peça
// ter, por exemplo, o corpo em textura de madeira e uma faixa em cor lisa,
// exatamente como o menu "Visual" já monta hoje (ver PROJECT_DRAW_PRESETS).
// Monta o .dae (texto XML) a partir da cena — devolve também um Map
// Texture -> nome de arquivo, pra escrever as imagens depois (async, feito
// à parte porque canvas.toBlob é assíncrono e essa função aqui não precisa
// ser). Cada MESH vira uma <geometry> com índice LOCAL (0-based, começa do
// zero de novo a cada peça — diferente do .obj, que era um contador global
// pro arquivo inteiro); cada grupo de material dentro da peça vira um bloco
// <triangles> próprio, com um "símbolo" local (Sym1, Sym2...) resolvido pro
// material de verdade no <bind_material> do <node> — permite a MESMA peça
// ter, por exemplo, o corpo em textura de madeira e uma faixa em cor lisa,
// exatamente como o menu "Visual" já monta hoje (ver PROJECT_DRAW_PRESETS).
//
// NÃO monta mais o XML final aqui (ver assembleSketchupDae logo abaixo) —
// devolve só os dados coletados. Motivo dos dois bugs relatados pelo Matt em
// 2026-09-07:
//   1) "tenho que ir face por face [no SketchUp]... tem como agregar
//      textura no grupo todo importado?" — makeMaterial() em viewer3d.js
//      cria uma instância NOVA de material a cada peça/face (mesmo
//      reaproveitando a MESMA textura, que essa sim é cacheada — ver
//      loadTexture). Sem dedup aqui, cada face virava um <material>
//      DIFERENTE no .dae, mesmo com o visual idêntico — no SketchUp isso é
//      dezenas de materiais distintos, cada um só nas próprias faces: trocar
//      a textura de um não muda os outros. Fix: materialInfoFor agora
//      agrupa por uma ASSINATURA de aparência real (a textura em si, ou a
//      cor quando não tem textura) em vez do objeto Material — um acabamento
//      = um <material> só no arquivo inteiro, então trocar ele no SketchUp
//      atualiza TODAS as peças que usam aquele acabamento de uma vez.
//   2) "quando importo elas entram pretas, dizem que nao existem" — o dae
//      antigo era montado SÍNCRONO, referenciando toda imagem que qualquer
//      material tivesse — mas a conversão de verdade pra JPEG (nome do
//      arquivo que de fato entra no zip) só acontece DEPOIS, assíncrona, em
//      exportProjectToSketchUp. Se uma textura ainda não tinha terminado de
//      carregar (ou falhasse por qualquer motivo), o .dae continuava citando
//      um arquivo que NUNCA foi escrito no zip — exatamente o "diz que não
//      existe" do SketchUp. Fix: exportProjectToSketchUp só monta o XML
//      final (assembleSketchupDae) DEPOIS de tentar gerar cada textura de
//      verdade, e tira a referência à imagem de qualquer material cuja
//      conversão falhou (cai pra cor sólida em vez de apontar pra nada).
function buildSketchupCollada(scene, opts) {
  const solidColorOnly = !!(opts && opts.solidColorOnly);
  const materialInfos = new Map(); // THREE.Material -> info (memoização por objeto — pode repetir a MESMA info pra materiais diferentes)
  const materialInfosBySignature = new Map(); // assinatura de APARÊNCIA (textura ou cor) -> info ÚNICA, é quem de fato vira 1 <material> no .dae
  const textureFiles = new Map(); // THREE.Texture -> nome do arquivo (dedup por TEXTURA — várias peças reusam a mesma imagem)
  const geometryXmlBlocks = [];
  const nodeXmlBlocks = [];
  let meshIndex = 0;
  let facesEscritas = 0;

  // Textura já é cacheada por (url, giro) em loadTexture (viewer3d.js) — o
  // MESMO THREE.Texture (mesmo .uuid) sempre significa o MESMO acabamento
  // visual, então basta usar o uuid dele como assinatura. Sem textura, a cor
  // (arredondada, pra não deixar diferença de float de 0.0001 virar
  // material novo) identifica o acabamento.
  function materialSignature(material) {
    if (material.map) return 'tex#' + material.map.uuid;
    const c = material.color || { r: 1, g: 1, b: 1 };
    const round = (n) => Math.round((n || 0) * 1000) / 1000;
    return 'cor#' + round(c.r) + ',' + round(c.g) + ',' + round(c.b);
  }

  function materialInfoFor(material) {
    if (materialInfos.has(material)) return materialInfos.get(material);
    const sig = materialSignature(material);
    let info = materialInfosBySignature.get(sig);
    if (!info) {
      const n = materialInfosBySignature.size + 1;
      const base = sketchupSafeId(material.name, 'material_' + n);
      const usados = new Set(Array.from(materialInfosBySignature.values()).map((m) => m.base));
      let baseUnico = base, k = 1;
      while (usados.has(baseUnico)) { baseUnico = base + '_' + (++k); }
      info = {
        base: baseUnico,
        id: 'Material_' + baseUnico,
        effectId: 'Effect_' + baseUnico,
        nome: material.name || baseUnico,
        cor: material.color || { r: 1, g: 1, b: 1 },
      };
      if (material.map && material.map.image && solidColorOnly) {
        // Modo "Cor sólida" ligado (botão do toolbar) — nem tenta
        // referenciar a imagem, então esse material sai como <color> sólida
        // no assembleSketchupDae, igual peça sem textura nenhuma (mesmo
        // caminho de baixo, sem info.imageId/info.arquivo).
        info.cor = sketchupTextureAverageColor(material.map) || material.color || { r: 1, g: 1, b: 1 };
      } else if (material.map && material.map.image) {
        let arquivo = textureFiles.get(material.map);
        if (!arquivo) { arquivo = 'textura_' + (textureFiles.size + 1) + '.jpg'; textureFiles.set(material.map, arquivo); }
        info.imageId = 'Image_' + baseUnico;
        info.arquivo = arquivo;
        // Guardado pra achar esta info de novo se a conversão pra JPEG
        // falhar depois (ver exportProjectToSketchUp) e poder tirar a
        // referência à imagem ANTES do XML final ser montado.
        info.texturaObj = material.map;
      }
      materialInfosBySignature.set(sig, info);
    }
    materialInfos.set(material, info);
    return info;
  }

  const _v = new THREE.Vector3();
  const _n = new THREE.Vector3();
  const _normalMatrix = new THREE.Matrix3();

  scene.updateMatrixWorld(true);
  scene.traverse((obj) => {
    if (!obj.isMesh) return;
    if (isSketchupExportExcluded(obj)) return;
    const geometry = obj.geometry;
    if (!geometry || !geometry.attributes || !geometry.attributes.position) return;

    const posAttr = geometry.attributes.position;
    const normAttr = geometry.attributes.normal;
    const uvAttr = geometry.attributes.uv;
    const index = geometry.index;
    const hasNormal = !!normAttr;
    const hasUv = !!uvAttr;

    meshIndex += 1;
    const geoId = 'Geometry_peca_' + meshIndex;
    const nodeId = 'Node_peca_' + meshIndex;
    const nomePeca = sketchupEscapeXml(obj.name || ('Peça ' + meshIndex));

    _normalMatrix.getNormalMatrix(obj.matrixWorld);
    const posArr = [];
    const normArr = [];
    const uvArr = [];
    for (let i = 0; i < posAttr.count; i++) {
      _v.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrixWorld);
      posArr.push(_v.x, _v.y, _v.z);
      if (hasNormal) {
        _n.fromBufferAttribute(normAttr, i).applyMatrix3(_normalMatrix).normalize();
        normArr.push(_n.x, _n.y, _n.z);
      }
      if (hasUv) uvArr.push(uvAttr.getX(i), uvAttr.getY(i));
    }

    // offsets do <p> ficam TODOS combinados aqui — são os mesmos offsets
    // usados tanto pra montar os <input> quanto pra escrever os números do
    // <p>, de propósito (nunca podem sair de sincronia um do outro).
    const offsets = { position: 0 };
    let proximoOffset = 1;
    if (hasNormal) offsets.normal = proximoOffset++;
    if (hasUv) offsets.uv = proximoOffset++;

    const materiais = Array.isArray(obj.material) ? obj.material : [obj.material];
    const grupos = (geometry.groups && geometry.groups.length)
      ? geometry.groups
      : [{ start: 0, count: index ? index.count : posAttr.count, materialIndex: 0 }];

    const blocosPorSimbolo = []; // { symbol, info, p: [] }
    const simboloPorMaterial = new Map();

    grupos.forEach((grupo) => {
      const material = materiais[grupo.materialIndex] || materiais[0];
      if (!material) return;
      const info = materialInfoFor(material);
      let simbolo = simboloPorMaterial.get(material);
      let bloco;
      if (simbolo) {
        bloco = blocosPorSimbolo.find((b) => b.symbol === simbolo);
      } else {
        simbolo = 'Sym' + (simboloPorMaterial.size + 1);
        simboloPorMaterial.set(material, simbolo);
        bloco = { symbol: simbolo, info, p: [] };
        blocosPorSimbolo.push(bloco);
      }
      const faceCount = Math.floor(grupo.count / 3);
      for (let f = 0; f < faceCount; f++) {
        const base = grupo.start + f * 3;
        for (let k = 0; k < 3; k++) {
          const localIdx = index ? index.getX(base + k) : (base + k);
          bloco.p.push(localIdx); // POSITION (offset 0, sempre presente)
          if (hasNormal) bloco.p.push(localIdx);
          if (hasUv) bloco.p.push(localIdx);
        }
        facesEscritas += 1;
      }
    });

    if (!blocosPorSimbolo.length) return; // peça sem material nenhum resolvido — não gera geometry vazia

    let inputsXml = `<input semantic="VERTEX" source="#${geoId}-vertices" offset="${offsets.position}"/>`;
    if (hasNormal) inputsXml += `<input semantic="NORMAL" source="#${geoId}-normals" offset="${offsets.normal}"/>`;
    if (hasUv) inputsXml += `<input semantic="TEXCOORD" source="#${geoId}-uv" offset="${offsets.uv}" set="0"/>`;

    const trianglesXml = blocosPorSimbolo.map((bloco) => {
      const count = bloco.p.length / (1 + (hasNormal ? 1 : 0) + (hasUv ? 1 : 0)) / 3;
      return `<triangles material="${bloco.symbol}" count="${count}">${inputsXml}<p>${bloco.p.join(' ')}</p></triangles>`;
    }).join('');

    const sourcesXml = [
      `<source id="${geoId}-positions"><float_array id="${geoId}-positions-array" count="${posArr.length}">${posArr.map((n2) => n2.toFixed(6)).join(' ')}</float_array>`
        + `<technique_common><accessor source="#${geoId}-positions-array" count="${posArr.length / 3}" stride="3">`
        + `<param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>`,
      hasNormal ? `<source id="${geoId}-normals"><float_array id="${geoId}-normals-array" count="${normArr.length}">${normArr.map((n2) => n2.toFixed(6)).join(' ')}</float_array>`
        + `<technique_common><accessor source="#${geoId}-normals-array" count="${normArr.length / 3}" stride="3">`
        + `<param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>` : '',
      hasUv ? `<source id="${geoId}-uv"><float_array id="${geoId}-uv-array" count="${uvArr.length}">${uvArr.map((n2) => n2.toFixed(6)).join(' ')}</float_array>`
        + `<technique_common><accessor source="#${geoId}-uv-array" count="${uvArr.length / 2}" stride="2">`
        + `<param name="S" type="float"/><param name="T" type="float"/></accessor></technique_common></source>` : '',
    ].join('');

    geometryXmlBlocks.push(
      `<geometry id="${geoId}" name="${nomePeca}"><mesh>${sourcesXml}`
      + `<vertices id="${geoId}-vertices"><input semantic="POSITION" source="#${geoId}-positions"/></vertices>`
      + `${trianglesXml}</mesh></geometry>`
    );

    const bindMaterialsXml = blocosPorSimbolo.map((bloco) => (
      `<instance_material symbol="${bloco.symbol}" target="#${bloco.info.id}">`
      + (hasUv ? '<bind_vertex_input semantic="UVMap" input_semantic="TEXCOORD" input_set="0"/>' : '')
      + '</instance_material>'
    )).join('');

    nodeXmlBlocks.push(
      `<node id="${nodeId}" name="${nomePeca}"><instance_geometry url="#${geoId}">`
      + `<bind_material><technique_common>${bindMaterialsXml}</technique_common></bind_material>`
      + `</instance_geometry></node>`
    );
  });

  return { materialInfosBySignature, textureFiles, geometryXmlBlocks, nodeXmlBlocks, faces: facesEscritas };
}

// Monta o XML final do .dae a partir do que buildSketchupCollada() coletou.
// Separado dela de propósito (2026-09-07, ver comentário grande lá em cima):
// só roda DEPOIS que exportProjectToSketchUp() souber, de verdade, quais
// texturas viraram arquivo no zip — evita o .dae citar imagem que não existe.
function assembleSketchupDae(materialInfosBySignature, geometryXmlBlocks, nodeXmlBlocks) {
  const infos = Array.from(materialInfosBySignature.values());

  const imagesXml = infos
    .filter((info) => info.imageId)
    .map((info) => `<image id="${info.imageId}"><init_from>${sketchupEscapeXml(info.arquivo)}</init_from></image>`)
    .join('');

  const effectsXml = infos.map((info) => {
    const diffuseXml = info.imageId
      ? `<newparam sid="${info.effectId}-surface"><surface type="2D"><init_from>${info.imageId}</init_from></surface></newparam>`
        + `<newparam sid="${info.effectId}-sampler"><sampler2D><source>${info.effectId}-surface</source></sampler2D></newparam>`
        + `<technique sid="common"><lambert><diffuse><texture texture="${info.effectId}-sampler" texcoord="UVMap"/></diffuse></lambert></technique>`
      : `<technique sid="common"><lambert><diffuse><color>${info.cor.r.toFixed(4)} ${info.cor.g.toFixed(4)} ${info.cor.b.toFixed(4)} 1</color></diffuse></lambert></technique>`;
    return `<effect id="${info.effectId}"><profile_COMMON>${diffuseXml}</profile_COMMON></effect>`;
  }).join('');

  const materialsXml = infos
    .map((info) => `<material id="${info.id}" name="${sketchupEscapeXml(info.nome)}"><instance_effect url="#${info.effectId}"/></material>`)
    .join('');

  return '<?xml version="1.0" encoding="UTF-8"?>'
    + '<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">'
    + '<asset><up_axis>Y_UP</up_axis><unit name="meter" meter="1"/></asset>'
    + `<library_images>${imagesXml}</library_images>`
    + `<library_effects>${effectsXml}</library_effects>`
    + `<library_materials>${materialsXml}</library_materials>`
    + `<library_geometries>${geometryXmlBlocks.join('')}</library_geometries>`
    + `<library_visual_scenes><visual_scene id="Scene" name="Legno">${nodeXmlBlocks.join('')}</visual_scene></library_visual_scenes>`
    + '<scene><instance_visual_scene url="#Scene"/></scene>'
    + '</COLLADA>';
}

async function exportProjectToSketchUp() {
  const btn = document.getElementById('po-proj-export-sketchup-btn');
  const statusEl = document.getElementById('po-proj-export-sketchup-status');
  const setStatus = (text, erro) => {
    if (!statusEl) return;
    statusEl.textContent = text || '';
    // 2026-09-08 (Matt: "ta faltando botao, new project, send order...") — a
    // barra "Projeto" virou só-ícone e o status aqui ganhou max-width fixo
    // (ver .po-proj-export-status no CSS) JUSTAMENTE pra não empurrar mais
    // "Enviar pro pedido"/"Novo projeto" pra fora da tela quando a mensagem
    // é longa. O texto INTEIRO continua acessível no hover via title=.
    statusEl.title = text || '';
    statusEl.classList.toggle('is-error', !!erro);
  };

  if (typeof ViewerProject === 'undefined' || !ViewerProject || !ViewerProject.getScene) {
    setStatus(I18n.t('export_sketchup.no_scene'), true);
    return;
  }
  const scene = ViewerProject.getScene();
  if (!scene) { setStatus(I18n.t('export_sketchup.no_scene'), true); return; }
  if (typeof JSZip === 'undefined') {
    setStatus(I18n.t('export_sketchup.error', { msg: 'JSZip' }), true);
    return;
  }

  if (btn) btn.disabled = true;
  setStatus(I18n.t('export_sketchup.generating'));

  try {
    // Espera qualquer textura ainda carregando ANTES de olhar pra cena
    // (2026-09-07, Matt: "quando importo elas entram pretas, dizem que nao
    // existem") — se o export rodasse bem no instante em que uma cor tinha
    // acabado de ser trocada, a imagem podia ainda não ter terminado de
    // carregar e a conversão pra JPEG (mais abaixo) falharia. Mesmo padrão
    // já usado noutro lugar deste arquivo pra esperar textura antes de um
    // snapshot de verdade (ver renderProjectSlotThumbnailFallback).
    if (typeof Viewer3D !== 'undefined' && typeof Viewer3D.waitForPendingTextures === 'function') {
      await Viewer3D.waitForPendingTextures();
    }

    const built = buildSketchupCollada(scene, { solidColorOnly: exportSketchupSolidColorOn });
    if (!built.faces) {
      setStatus(I18n.t('export_sketchup.empty'), true);
      return;
    }

    const zip = new JSZip();

    setStatus(I18n.t('export_sketchup.textures'));
    for (const [texture, arquivo] of built.textureFiles) {
      const blob = await sketchupTextureToJpegBlob(texture);
      if (blob) {
        zip.file(arquivo, blob);
      } else {
        // Sem o arquivo de verdade, tira a referência à imagem AGORA — antes
        // do .dae ser montado (assembleSketchupDae, logo abaixo) — pra esse
        // material cair pra cor sólida em vez de apontar pra um arquivo que
        // nunca existiu no zip (era exatamente o "dizem que nao existem" do
        // SketchUp).
        for (const info of built.materialInfosBySignature.values()) {
          if (info.texturaObj === texture) { delete info.imageId; delete info.arquivo; }
        }
      }
    }

    const dae = assembleSketchupDae(built.materialInfosBySignature, built.geometryXmlBlocks, built.nodeXmlBlocks);
    zip.file('modelo.dae', dae);

    setStatus(I18n.t('export_sketchup.zipping'));
    const zipBlob = await zip.generateAsync({ type: 'blob' });

    const a = document.createElement('a');
    a.href = URL.createObjectURL(zipBlob);
    a.download = 'projeto-sketchup.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);

    setStatus(I18n.t('export_sketchup.done'));
    setTimeout(() => setStatus(''), 8000);
  } catch (err) {
    console.error('exportProjectToSketchUp', err);
    setStatus(I18n.t('export_sketchup.error', { msg: (err && err.message) || err }), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}
const projExportSketchupBtn = document.getElementById('po-proj-export-sketchup-btn');
if (projExportSketchupBtn) {
  projExportSketchupBtn.addEventListener('click', exportProjectToSketchUp);
}
const projExportSketchupSolidColorBtn = document.getElementById('po-proj-export-sketchup-solidcolor-btn');
if (projExportSketchupSolidColorBtn) {
  projExportSketchupSolidColorBtn.addEventListener('click', () => {
    exportSketchupSolidColorOn = !exportSketchupSolidColorOn;
    projExportSketchupSolidColorBtn.classList.toggle('active', exportSketchupSolidColorOn);
  });
}

// Botão "Visualizar 3D" — só dispara generateProject3D() + rola até o
// resultado (mesmo padrão de compGenerateBtn).
const projGenerateBtn = document.getElementById('po-proj-generate-btn');
if (projGenerateBtn) {
  projGenerateBtn.addEventListener('click', () => {
    generateProject3D();
    const wrap = document.getElementById('po-proj-3d-wrap');
    if (wrap) wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

// Moldura "área da foto realista" (2026-08-03, pedido do usuário: "mostrar
// a area da foto no 3d") — a foto sai 4:3 com a MESMA câmera/fov vertical
// do viewer, então o recorte real na tela é: altura inteira, largura =
// altura×4/3, centrado (a câmera da foto só estreita o campo HORIZONTAL).
// Injeta uma vez por container (idempotente); posicionamento 100% via CSS
// (.po-photoframe, aspect-ratio) — resize se ajusta sozinho. Texto fixo
// sem i18n (beta, mesmo critério do botão).
function ensurePhotoFrameOverlay(containerId) {
  const container = document.getElementById(containerId);
  if (!container || container.querySelector('.po-photoframe')) return;
  if (!container.style.position && getComputedStyle(container).position === 'static') {
    container.style.position = 'relative';
  }
  const frame = document.createElement('div');
  frame.className = 'po-photoframe';
  frame.innerHTML = '<span class="po-photoframe-label">' + I18n.t('photoreal.frame_label') + '</span>';
  container.appendChild(frame);
  // Avisa quem controla a visibilidade (botão "Linhas" da barra) que existe
  // moldura nova pra aplicar o estado atual.
  document.dispatchEvent(new Event('legno:photoframe'));
}

// Botão "📸 Foto realista (beta)" (2026-08-03) — junta paredes + peças JÁ
// RESOLVIDAS (mesmo resolvePiecesForViewer do viewer normal, zero lógica
// nova de preço/dimensão) e entrega pro Photoreal (js/photoreal.js), que
// renderiza com path tracer numa cena própria em three moderno. Nada aqui
// toca no viewer atual — se Photoreal falhar, o resto da aba segue igual.
// Callback passado como sceneData.onSave pro Photoreal — CHAMADO
// AUTOMATICAMENTE por ele quando o render termina (ver maybeAutoSave em
// photoreal.js), ATUALIZADO 2026-08-03 (pedido do usuário: "quero que ela
// fique carregada no projeto salvo. automaticamente ela salva e fica na
// tela... pode tambem deixar salvar mais de uma versao, porque podem ter
// mais angulos"): antes gravava SEMPRE no mesmo campo user_projects.
// ai_preview_url (cada foto sobrescrevia a anterior); agora insere uma
// LINHA NOVA em project_photoreal_photos (migration 077) a cada render — a
// grade inteira fica visível na aba Projetos (ver
// refreshProjectPhotorealGallery). ai_preview_url CONTINUA sendo atualizado
// pra apontar pra essa foto mais recente — é o valor que
// generateAiPreviewForProjectGallery/publishProjectToGallery preferem como
// base pro Gemini em vez de tirar um screenshot novo do 3D (ver comentário
// grande perto de lá) — não mudou. Exige projeto já salvo em "Meus
// Projetos" (precisa de loadedProjectFavorite.id pra saber em qual projeto
// gravar).
// opts.kind = 'print' (23/11, acervo de imagens — portal-48): marca a linha como
// PRINT em camera_state {print:true} (antes o print herdava a câmera do último
// render realista). Sem opts = render, como sempre.
async function savePhotorealRenderToProject(dataUrl, opts) {
  const ehPrint = !!(opts && opts.kind === 'print');
  let registrou = true; // false = a imagem subiu mas o banco recusou a linha do acervo
  if (!currentUser) throw new Error(I18n.t('fav.need_login'));
  if (!loadedProjectFavorite || !loadedProjectFavorite.id) {
    throw new Error(I18n.t('photoreal.need_saved_project'));
  }
  window.LEGNO_CENTRAL_SUJA = true; // a Central relê a galeria do cartão ao voltar (portal-09 cuShow)
  const publicUrl = await uploadGalleryImageToStorage(dataUrl);

  // Grade de versões (migration 077, Matt precisa rodar) — se a tabela
  // ainda não existir, não trava o salvamento: cai pro comportamento antigo
  // (só ai_preview_url atualizado, sem grade de miniaturas na tela).
  try {
    // camera_state (migration 266) — se a coluna ainda não existir, tenta
    // de novo sem ela (não trava o salvamento).
    let { data: photoRow, error: insertError } = await supabaseClient
      .from('project_photoreal_photos')
      .insert({ project_id: loadedProjectFavorite.id, image_url: publicUrl, camera_state: ehPrint ? { print: true } : (window.__lastPhotorealCamera || null) })
      .select('*')
      .single();
    if (insertError) {
      ({ data: photoRow, error: insertError } = await supabaseClient
        .from('project_photoreal_photos')
        .insert({ project_id: loadedProjectFavorite.id, image_url: publicUrl })
        .select('id, image_url, created_at')
        .single());
    }
    if (insertError) throw insertError;
    projectPhotorealPhotos = [photoRow, ...projectPhotorealPhotos];
    renderProjectPhotorealGallery();
  } catch (galleryErr) {
    console.error('Não deu pra guardar a versão na grade de fotos (migration 077 rodou?):', galleryErr);
    // 23/11: não falha mais em silêncio (caso "Ravayane bath": admin em projeto
    // de outra conta, o banco recusava e a imagem sumia) — o acervo avisa.
    registrou = false;
    if (window.LegnoAcervo && window.LegnoAcervo.aviso) window.LegnoAcervo.aviso('nao_registrou');
  }

  const { error } = await supabaseClient.from('user_projects').update({ ai_preview_url: publicUrl }).eq('id', loadedProjectFavorite.id);
  if (error) throw error;
  loadedProjectFavorite.ai_preview_url = publicUrl;
  return registrou;
}

// ---------- Grade de fotos realistas salvas (migration 077) ----------
// Cache local da sessão (evita reconsultar a cada foto salva); populada por
// refreshProjectPhotorealGallery() sempre que o projeto "amarrado" na tela
// muda (salvar novo, restaurar da lista, excluir o carregado — mesmos 3
// pontos que já chamavam refreshProjectFavoriteButtons()).
let projectPhotorealPhotos = [];

async function loadProjectPhotorealPhotos(projectId) {
  if (!projectId) { projectPhotorealPhotos = []; return; }
  try {
    // '*' (23/11): o acervo (portal-48) lê camera_state (print/decorado) e
    // is_cover (migration 339) quando existem — sem elas vem só o de sempre.
    const { data, error } = await supabaseClient
      .from('project_photoreal_photos')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    projectPhotorealPhotos = data || [];
  } catch (err) {
    console.error('Não deu pra carregar as fotos realistas salvas (migration 077 rodou?):', err);
    projectPhotorealPhotos = [];
  }
}

// Miniaturas com botão de excluir (pedido do usuário: "pode colcoar um
// botao de deletar se precisar") — clique na imagem abre o mesmo lightbox
// grande da Galeria pública (openGalleryLightbox), clique na lixeira exclui
// só aquela versão sem mexer nas outras.
function renderProjectPhotorealGallery() {
  const wrap = document.getElementById('po-proj-photoreal-gallery-wrap');
  const grid = document.getElementById('po-proj-photoreal-gallery');
  if (!wrap || !grid) return;
  if (!projectPhotorealPhotos.length) { wrap.style.display = 'none'; grid.innerHTML = ''; return; }
  wrap.style.display = 'block';
  grid.innerHTML = projectPhotorealPhotos.map((photo) => `
    <div class="po-photoreal-gallery-item">
      <img src="${photo.image_url}" alt="" data-photo-id="${photo.id}" />
      <button type="button" class="po-photoreal-gallery-delete" title="${I18n.t('photoreal.delete_title')}" data-photo-id="${photo.id}">🗑️</button>
    </div>
  `).join('');
  grid.querySelectorAll('img[data-photo-id]').forEach((img) => {
    img.addEventListener('click', () => openGalleryLightbox(img.getAttribute('src')));
  });
  grid.querySelectorAll('.po-photoreal-gallery-delete').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      deleteProjectPhotorealPhoto(btn.dataset.photoId);
    });
  });
}

async function deleteProjectPhotorealPhoto(photoId) {
  if (!photoId) return;
  if (!confirm(I18n.t('photoreal.delete_confirm'))) return;
  try {
    const { error } = await supabaseClient.from('project_photoreal_photos').delete().eq('id', photoId);
    if (error) throw error;
    projectPhotorealPhotos = projectPhotorealPhotos.filter((p) => String(p.id) !== String(photoId));
    renderProjectPhotorealGallery();
  } catch (err) {
    alert(I18n.t('photoreal.delete_error') + (err && err.message ? err.message : err));
  }
}

// Chamada em todo ponto que muda qual projeto está carregado na tela (ver
// refreshProjectFavoriteButtons, que já roda nesses mesmos 3 pontos:
// acabou de salvar um projeto novo, restaurou um projeto salvo, ou excluiu
// o que estava carregado). Fire-and-forget de propósito — não atrasa o
// resto do fluxo síncrono, e falha (migration ausente) já é tratada dentro
// de loadProjectPhotorealPhotos.
function refreshProjectPhotorealGallery() {
  // Referências do PDF/prints (migration 185, portal-13) — mesma hora de
  // atualizar: sempre que o projeto amarrado na tela muda.
  if (typeof refreshProjectReferenceImages === 'function') refreshProjectReferenceImages();
  if (loadedProjectFavorite && loadedProjectFavorite.id) {
    loadProjectPhotorealPhotos(loadedProjectFavorite.id).then(renderProjectPhotorealGallery);
  } else {
    projectPhotorealPhotos = [];
    renderProjectPhotorealGallery();
  }
}

const projPhotorealBtn = document.getElementById('po-proj-photoreal-btn');
if (projPhotorealBtn) {
  // Monta a cena e abre o modal do Photoreal — extraído numa função própria
  // (2026-08-03, pedido do usuário: "pra gerar tem que salvar projeto. se
  // nao da isso e perco tempo da renderizacao por que nao volta") porque
  // agora tem 2 caminhos até aqui: direto (projeto já salvo) ou só DEPOIS
  // de salvar com sucesso (ver checagem no listener de click, abaixo).
  // Antes o aviso "salve o projeto" só aparecia no FIM do render inteiro
  // (250 amostras, minutos de GPU), quando o callback onSave tentava
  // gravar e falhava — agora barra ANTES de gastar esse tempo.
  const openPhotorealModal = () => {
    // PORTA ABERTA NO RENDER (14/12): módulo com as portas abertas na Vista
    // 3D sai com elas abertas na foto (photoreal abrePortaPh).
    const portasAbertas = (slot) => {
      try {
        if (ViewerProjectEdit && ViewerProjectEdit.areDoorsOpen && ViewerProjectEdit.areDoorsOpen(slot.id)) return true;
        return !!(ViewerProject && ViewerProject.areDoorsOpen && ViewerProject.areDoorsOpen());
      } catch (e) { return false; }
    };
    const walls = getProjectWallGeometry().map((wall) => ({
      ...wall,
      // MÓDULO OCULTO não sai na foto (30/12, Matt), igual buildProjectAssemblies
      modules: projectSlotsOnWall(wall.wallIndex).filter((slot) => !slot.oculto).map((slot) => ({
        id: slot.id,
        width_mm: slot.width_mm, height_mm: slot.height_mm, depth_mm: slot.depth_mm,
        x_mm: Number(slot.x_mm || 0),
        z_order: Number(slot.z_order || 0),
        doors_open: portasAbertas(slot),
        // afastamento da parede igual à Vista 3D: ajuste fino + recuo de painel
        wall_offset_mm: Number(slot.fineOffsetZMm || 0) + projectSlotWallStandoffMm(slot),
        floor_height_mm: Number(slot.floor_height_mm || 0),
        parts: resolvePiecesForViewer(
          projectSlotEffectivePieces(slot),
          { W: slot.width_mm, H: slot.height_mm, D: slot.depth_mm },
          slot.colorsByRole, slot.shelfQuantities, slot.dimOverrides, slot.pieceColorOverrides
        )
      }))
    }));
    // Módulos ILHA (soltos no chão, ver isFloorSlot) — NOVO 02/09, pedido do
    // Matt com foto ("essa mesa da esquerda desapareceu. sao so paineis que
    // subi do piso"): até aqui só os módulos de PAREDE (projectSlotsOnWall)
    // entravam nesta cena — a foto realista nunca soube que existe uma ilha.
    // Mesmos campos que buildProjectAssemblies usa pra montar o assembly da
    // Vista de Canto (ver lá), pra Photoreal.buildProjectScene posicionar
    // idêntico (mesmo raciocínio do resto deste arquivo: "porta fiel de
    // renderFreeformWalls").
    const floors = projectFloorSlots().filter((slot) => !slot.oculto).map((slot) => ({
      id: slot.id,
      width_mm: slot.width_mm, height_mm: slot.height_mm, depth_mm: slot.depth_mm,
      floor_x_mm: Number(slot.floor_x_mm || 0),
      floor_z_mm: Number(slot.floor_z_mm || 0),
      floor_rotation_deg: Number(slot.floor_rotation_deg || 0),
      floor_height_mm: Number(slot.floor_height_mm || 0),
      doors_open: portasAbertas(slot),
      fineOffsetYMm: Number(slot.fineOffsetYMm || 0),
      fineRotXDeg: Number(slot.fineRotXDeg || 0),
      fineRotZDeg: Number(slot.fineRotZDeg || 0),
      parts: resolvePiecesForViewer(
        projectSlotEffectivePieces(slot),
        { W: slot.width_mm, H: slot.height_mm, D: slot.depth_mm },
        slot.colorsByRole, slot.shelfQuantities, slot.dimOverrides, slot.pieceColorOverrides
      )
    }));
    // Câmera do "posicionamento 3D" (pedido do usuário 2026-08-03): a foto
    // sai do MESMO ângulo/zoom que o usuário está vendo. DOIS viewers 3D
    // convivem na aba Projetos — a Vista de Canto de EDIÇÃO (ViewerProjectEdit,
    // sempre presente enquanto o projeto é montado) e o painel separado
    // "Visualizar 3D" (ViewerProject, aposentado da interface principal mas
    // ainda alcançável pelo botão de mesmo nome).
    //
    // A 1ª versão disto (2026-08-03) priorizava ViewerProject sempre que
    // #po-proj-3d-wrap estivesse VISÍVEL na tela — e ficou quebrada de novo
    // em 2026-08-28 (Matt: "a camera ta ficando diferente do que eu vi no
    // 3d... usei os dois [painéis] em momentos diferentes"): abrir
    // "Visualizar 3D" uma vez deixa aquele painel visível PRA SEMPRE (nada
    // esconde de volta sozinho, só o botão "← Voltar" dele) — então depois
    // de girar a câmera de volta na Vista de Canto, a checagem de
    // visibilidade continuava achando #po-proj-3d-wrap "aberto" e usando a
    // câmera VELHA/abandonada de ViewerProject em vez da que a pessoa
    // acabou de ajustar.
    //
    // Fix: em vez de "qual painel está visível", pergunta "em qual dos dois
    // o usuário mexeu a câmera por ÚLTIMO" (touchedAt, ver
    // lastUserCameraTouchAt em viewer3d_composition.js — só conta gesto
    // manual de verdade, nunca reenquadramento automático). Empate (os dois
    // em 0, nenhum tocado manualmente ainda) cai pra Vista de Canto por
    // padrão, já que é a que fica na tela o tempo todo editando o projeto.
    let cameraState = null;
    const stateMain = (ViewerProject && ViewerProject.getCameraState) ? ViewerProject.getCameraState() : null;
    const stateEdit = (ViewerProjectEdit && ViewerProjectEdit.getCameraState) ? ViewerProjectEdit.getCameraState() : null;
    if (stateMain && stateEdit) {
      cameraState = (Number(stateEdit.touchedAt || 0) >= Number(stateMain.touchedAt || 0)) ? stateEdit : stateMain;
    } else {
      cameraState = stateEdit || stateMain || null;
    }
    // Câmera desta foto guardada junto dela (migration 266) — o Render
    // decorado (portal-36) usa pra avisar quando a base é vista de cima.
    window.__lastPhotorealCamera = cameraState ? {
      position: cameraState.position, target: cameraState.target, fov: cameraState.fov,
      ceiling_m: roomSettings.ceiling_mm / 1000
    } : null;
    Photoreal.open({
      walls,
      floors,
      camera: cameraState,
      room: {
        ceiling_m: roomSettings.ceiling_mm / 1000,
        baseboard_h_m: roomSettings.baseboard_mm / 1000
      },
      onSave: savePhotorealRenderToProject,
      // 27/11 — o que a vista 3D desenha e a foto não desenhava:
      // bancada de pedra (portal-30) + Geometria da parede (portal-29) + piso (portal-28)
      extras: (T, carregaTextura) => {
        const g = new T.Group();
        try { const b = (typeof bancadaParaFoto === 'function') ? bancadaParaFoto(T, carregaTextura) : null; if (b) g.add(b); } catch (e) { console.warn('foto: bancada', e); }
        try { const geo = (typeof geometriaMontar === 'function') ? geometriaMontar(T, { wallColor: 0xf5f3f0, wallThicknessM: 0.05, foto: true, carregaTextura }) : null; if (geo) g.add(geo); } catch (e) { console.warn('foto: geometria', e); }
        return g.children.length ? g : null;
      },
      floorTex: (typeof pisoCfg === 'function' && typeof projectFloor !== 'undefined') ? pisoCfg(projectFloor) : null
    });
  };

  // Guarda de reentrância do BOTÃO (além da trava global de
  // saveProjectFavorite): sem ela, o segundo toque enquanto o confirm/prompt
  // do salvar está aberto reentrava neste handler e mostrava um SEGUNDO
  // confirm "salvar agora?" — foi o "pediu pra salvar 2x" do relato. A trava
  // do save impede o banco duplicar; esta aqui impede a pergunta duplicar.
  let photorealBtnBusy = false;
  projPhotorealBtn.addEventListener('click', async () => {
    if (photorealBtnBusy) return;
    photorealBtnBusy = true;
    projPhotorealBtn.disabled = true;
    try {
      if (typeof Photoreal === 'undefined' || !Photoreal.open) {
        alert(I18n.t('photoreal.unavailable'));
        return;
      }
      if (!currentUser) { alert(I18n.t('fav.need_login')); return; }
      // Exige projeto salvo ANTES de abrir o render (não só ao tentar guardar
      // a foto no fim) — oferece salvar na hora em vez de só bloquear.
      if (!loadedProjectFavorite || !loadedProjectFavorite.id) {
        const wantsToSave = confirm(I18n.t('photoreal.confirm_save_first'));
        if (!wantsToSave) return;
        await saveProjectFavorite(null);
        // saveProjectFavorite cancela (prompt do nome) ou mostra erro sozinho
        // (po-proj-error) sem lançar exceção — só segue se realmente salvou.
        if (!loadedProjectFavorite || !loadedProjectFavorite.id) return;
      }
      openPhotorealModal();
    } finally {
      photorealBtnBusy = false;
      projPhotorealBtn.disabled = false;
    }
  });
}

// "← Voltar ao ambiente 2D" — fecha o 3D e rola de volta pro canvas, SEM
// trocar de aba (ver comentário no botão em portal.html). Diferente de
// po-proj-back-btn, que sai da aba Projetos de vez.
const projClose3dBtn = document.getElementById('po-proj-close-3d-btn');
if (projClose3dBtn) {
  projClose3dBtn.addEventListener('click', () => {
    const wrap = document.getElementById('po-proj-3d-wrap');
    if (wrap) wrap.style.display = 'none';
    // Janela por cima (24/10): só fecha, o projeto continua onde estava.
    if (document.body.classList.contains('po-proj-3d-overlay')) {
      document.body.classList.remove('po-proj-3d-overlay');
      return;
    }
    const canvasWrap = document.querySelector('#po-tab-projects .po-proj-canvas-outer');
    if (canvasWrap) canvasWrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

// VISUALIZAÇÃO 3D NO MENU RENDER (2026-10-24, Matt: "o ambiente 3D que fica
// abaixo do projeto... só atrapalha. Quero tirar ele dali, mas a ideia do 3D
// é boa, então deixar lá no Render essa opção"). Mesma cena de sempre
// (generateProject3D / ViewerProject), só que numa janela POR CIMA do
// projeto em vez de empurrada pra baixo dele. Fecha no "Voltar" ou no Esc.
const projView3dTbBtn = document.getElementById('po-proj-view3d-tb-btn');
if (projView3dTbBtn) {
  projView3dTbBtn.addEventListener('click', () => {
    if (!projectSlots.length) return;
    try { if (window.LegnoTbMenus) window.LegnoTbMenus.menus.forEach((m) => m.fechar()); } catch (e) { /* ok */ }
    document.body.classList.add('po-proj-3d-overlay');
    generateProject3D();
    setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || !document.body.classList.contains('po-proj-3d-overlay')) return;
    if (projClose3dBtn) projClose3dBtn.click();
  });
}

function resetProject() {
  if (projectSlots.length && !confirm(I18n.t('project.reset_confirm'))) return;
  if (typeof projectReferencePending !== 'undefined') projectReferencePending = [];
  projectSlots = [];
  selectedProjectSlotId = null;
  if (typeof restoreProjectFloor === 'function') restoreProjectFloor(typeof pisoPadrao === 'function' ? pisoPadrao() : null); // piso padrão Light Oak (portal-28, 05/12)
  if (typeof restoreProjectGeometria === 'function') restoreProjectGeometria(null); // sem geometria (portal-29)
  if (typeof restoreProjectBancada === 'function') restoreProjectBancada(null); // sem bancada (portal-30)
  // AMBIENTE PADRÃO (2026-08-13): duas paredes de 3m em L e o piso 3x3 que
  // elas delimitam — o ponto de partida que o Matt pediu. Antes o projeto novo
  // nascia com UMA parede e o resto vinha das 3 formas fixas, que saíram.
  projectWallSegments = defaultProjectWallSegments();
  projectActiveWallIndex = 0;
  refreshProjectWallTabs();
  refreshProjectWallWidthInput();
  // DESAMARRA do projeto salvo (BUG corrigido 2026-08-08, relato do usuário:
  // "salvei projeto e comecei novo, ao comecar novo a imagem realista do
  // antigo ficou la como se fosse o antigo ainda"). resetProject esvaziava só
  // os módulos e deixava loadedProjectFavorite apontando pro projeto ANTERIOR
  // — com três consequências, não só a visual: a grade de fotos realistas
  // continuava na tela, o botão "Atualizar <nome>" continuava oferecendo
  // sobrescrever o projeto antigo, e uma foto realista gerada no ambiente NOVO
  // seria gravada como foto do projeto VELHO. refreshProjectFavoriteButtons()
  // já chama refreshProjectPhotorealGallery(), que zera a grade quando não há
  // projeto amarrado.
  loadedProjectFavorite = null;
  window.projectImportedName = null;
  if (typeof projSearchLembraAbas !== 'undefined') projSearchLembraAbas = false; // projeto novo: "Add cabinet" na 1ª aba
  if (typeof setProjectClientInfo === 'function') setProjectClientInfo(null);
  refreshProjectFavoriteButtons();
  project3DLastFitKey = null; // força reenquadrar a câmera 3D no próximo render (ver comentário na declaração)
  renderProjectCanvas();
  projectDirty = false; // ambiente esvaziado de propósito, não é uma alteração pendente de salvar
  if (typeof refreshProjectSaveIndicator === 'function') refreshProjectSaveIndicator();
  resetProjectUndo();    // projeto TROCOU inteiro — histórico anterior não é mais "alteração deste projeto"
}
const projResetBtn = document.getElementById('po-proj-reset-btn');
if (projResetBtn) projResetBtn.addEventListener('click', resetProject);

// "Enviar pro pedido" (pedido do usuário 2026-08-02: "precisamos criar um
// fluxo unico de pedidos. projetos, cutting list e carrinho devem levar ao
// mesmo ponto. MY ORDERS" — e depois, refinando: "o projeto deve levar
// direto pra my orders, sem passar pelo carrinho, por que pode misturar com
// outras coisas. mantenha a mesma tela do my orders so separa por
// modulos/componentes que estao no projeto") — cria um pedido PRÓPRIO
// (orders + order_items, order_type='project'), totalmente separado do
// rascunho do carrinho (currentDraftOrderId/cartItems nunca são tocados
// aqui), pega TODOS os módulos de TODAS as paredes do projeto de uma vez
// (projectSlots) e abre direto na tela de detalhe do pedido — a MESMA tela
// usada por qualquer pedido em "Meus Pedidos" (openOrderDetail), só que os
// itens dela são só os módulos deste projeto (separado por ser um pedido à
// parte, não por um filtro na tela). O projeto em si (projectSlots/"Meus
// Projetos") não é alterado — dá pra reabrir e enviar de novo quando quiser.
// status nasce direto em 'submitted' (mesma distinção 'draft' vs 'submitted'
// de saveOrderAndFreeCart: já aparece em "Meus Pedidos"/admin sem exigir os
// 5 campos — só "Aprovar Pedido" continua exigindo isso, na mesma tela de
// sempre).
// MINIATURA DE PEÇA — FALLBACK (extraída em 2026-08-26 de dentro de
// sendProjectToOrder pra ser reaproveitada por 2 chamadores). slot.
// thumbnail_data_url de um módulo da aba Projetos É SEMPRE null — em todo
// o código de Projetos (portal-06/07/08) ele só é ZERADO (inserção nova,
// duplicar, editar no Construtor), nunca CALCULADO; quem calcula de
// verdade é só este fallback aqui, na hora de exportar. Mesma técnica do
// "adicionar direto por SKU" (getSkuAddHiddenViewer/buildCompositionAssemblies,
// ver addModuleToCartWithSku em portal-01): monta o módulo isolado num
// canvas escondido e tira o snapshot.
//
// Motivo da extração (relato do Matt: "na proposta nem no pedido ta
// aparecendo os modulos no icones"): buildProposalItemFromSlot
// (portal-10-proposta.js), usada pelo botão "📄 Proposta" DIRETO na aba
// Projetos, nunca teve esta rede de segurança — só lia
// `slot.thumbnail_data_url || null`, que dá null SEMPRE pro caso acima, então
// a prévia de Proposta saía com TODOS os ícones em branco, sem exceção. Se
// o pedido de verdade ("Enviar pro pedido") também está saindo sem ícone,
// o log de erro abaixo (antes era um catch mudo, "sem 3D disponível — item
// entra sem imagem mesmo, não trava o envio") agora aparece no console pra
// dar uma pista de verdade em vez de falhar calado.
async function renderProjectSlotThumbnailFallback(slot, forcar) {
  // forcar (envio do pedido, 2026-10-26): redesenha com as peças de AGORA —
  // a miniatura salva no slot pode ser de antes do interior de fábrica.
  if (slot.thumbnail_data_url && !forcar) return slot.thumbnail_data_url;
  try {
    const viewer = getSkuAddHiddenViewer();
    const syntheticSlot = {
      pieces: projectSlotEffectivePieces(slot),
      width_mm: slot.width_mm, height_mm: slot.height_mm, depth_mm: slot.depth_mm,
      colorsByRole: slot.colorsByRole, pieceColorOverrides: slot.pieceColorOverrides || {},
      shelfQuantities: slot.shelfQuantities, dimOverrides: slot.dimOverrides
    };
    viewer.render(buildCompositionAssemblies([syntheticSlot]), null, null);
    if (typeof Viewer3D.waitForPendingTextures === 'function') await Viewer3D.waitForPendingTextures();
    const raw = viewer.snapshot();
    return raw ? await trimTransparentPng(raw) : null;
  } catch (e) {
    // ANTES: catch mudo ("sem 3D disponível — item entra sem imagem mesmo,
    // não trava o envio"). Isso é o que tornava este bug indiagnosticável —
    // não tinha pista nenhuma de qual das 3+ coisas que podem falhar aqui
    // (viewer sem WebGL, peças vazias, exceção no builder) era a real.
    console.warn('[thumbnail fallback] falhou pro módulo', slot && slot.module && slot.module.name, e);
    return null;
  }
}

// opts.bulk (10/11, "Enviar pasta pra produção"): mesmo envio, sem
// confirmação, sem trocar de aba; erro é RELANÇADO e devolve o id do pedido.
// opts.poName / opts.clientNameFallback preenchem o pedido quando vazios.
async function sendProjectToOrder(opts) {
  const bulk = !!(opts && opts.bulk);
  // conta 'cliente' não faz pedido (27/10) — mostra o contato "Become a dealer"
  if (typeof isRetailClientAccount === 'function' && isRetailClientAccount()) {
    if (bulk) throw new Error('retail account');
    showBecomeDealerModal(); return;
  }
  const errorEl = document.getElementById('po-proj-error');
  if (errorEl) errorEl.style.display = 'none';
  if (!projectSlots.length) {
    if (bulk) throw new Error(I18n.t('project.send_to_order_empty'));
    if (errorEl) { errorEl.textContent = I18n.t('project.send_to_order_empty'); errorEl.style.display = 'block'; }
    return;
  }
  // PROJETO CONGELA NO ENVIO (migration 179, Matt 24/09: "uma vez que ele
  // foi aprovado como pedido ele deve ficar congelado... se precisar
  // alterar, deve duplicar"). Avisa antes, e exige o projeto SALVO e sem
  // alteração pendente — o pedido tem que ser exatamente o projeto que fica
  // congelado (é ele que o QR da etiqueta abre pro instalador).
  if (!bulk && !confirm(I18n.t('project.send_freeze_confirm'))) return;
  if (!loadedProjectFavorite || !loadedProjectFavorite.id || projectDirty) {
    await saveProjectFavorite(loadedProjectFavorite && loadedProjectFavorite.id ? loadedProjectFavorite.id : undefined);
    if (!loadedProjectFavorite || !loadedProjectFavorite.id || projectDirty) {
      if (bulk) throw new Error(I18n.t('project.send_needs_save'));
      if (errorEl) { errorEl.textContent = I18n.t('project.send_needs_save'); errorEl.style.display = 'block'; }
      return;
    }
  }
  const frozenProjectId = loadedProjectFavorite.id;
  const btn = document.getElementById('po-proj-send-to-order-btn');
  if (btn) btn.disabled = true;
  try {
    // PREÇO RECALCULADO NA HORA DO ENVIO (2026-10-26). O preço de cada slot
    // era o que ficou do último recálculo — e recomputeProjectSlotPricing
    // pode falhar CALADO (preço antigo continua) ou rodar antes do catálogo
    // de agregados carregar (interior de fábrica = 0 peças). Pedido KITCHEN:
    // Base Cabinet foi por $239,60 (só a caixa) com o projeto valendo
    // $480,88 (porta + prateleira + travessa). Agora: catálogo garantido,
    // todo slot recalculado, e se algum não fechar o preço o envio PARA —
    // ANTES de criar a linha em orders (senão sobrava pedido vazio).
    if (typeof ensureAccessoryCatalog === 'function') await ensureAccessoryCatalog();
    const semPreco = [];
    projectSlots.forEach((slot) => {
      if (slot.module && (slot.module.visual_only || slot.module.is_decoration)) return;
      try { recomputeProjectSlotPricing(slot); }
      catch (e) { semPreco.push((slot.module && slot.module.name || '?') + ' — ' + (e && e.message || e)); }
      const L = slot.layout;
      const arvoreComPeca = !!(L && ((L.children || []).length || (L.fronts || []).length || L.content || L.splitAxis));
      if (arvoreComPeca && !(slot.layoutPieces || []).length) semPreco.push((slot.module && slot.module.name || '?') + ' — interior de fábrica não montou');
    });
    if (semPreco.length) throw new Error(I18n.t('project.send_price_failed', { list: semPreco.join('; ') }));
    // Geometria do ambiente + render, CONGELADOS no momento do envio
    // (migration 139, pedido do usuário 2026-08-24: "gerador de proposta...
    // vista paralelo de todas as paredes e topo com cotas, isso deve gerar
    // sozinho"). wall_shape/wall_widths_mm vêm do estado vivo do projeto
    // (mesmos globais que renderProjectCanvas usa). Os 2 campos de render são
    // lidos DIRETO do banco (não de loadedProjectFavorite, que só guarda
    // {id,name,ai_preview_url} em memória e nunca teve thumbnail_data_url —
    // ver photoreal_save_as_ai_base.md) pra pegar a versão mais fresca
    // possível e não depender de todo ponto que reatribui aquele objeto.
    // Sem projeto salvo (loadedProjectFavorite null), os 2 ficam null — a
    // Proposta cai pro fallback dela mesma (aviso "sem render").
    let projectRenderFields = { project_thumbnail_data_url: null, project_photoreal_url: null, project_photoreal_urls: null };
    if (loadedProjectFavorite && loadedProjectFavorite.id) {
      try {
        const { data: freshProject } = await supabaseClient
          .from('user_projects')
          .select('thumbnail_data_url, ai_preview_url')
          .eq('id', loadedProjectFavorite.id)
          .single();
        if (freshProject) {
          projectRenderFields.project_thumbnail_data_url = freshProject.thumbnail_data_url || null;
          projectRenderFields.project_photoreal_url = freshProject.ai_preview_url || null;
        }
      } catch (e) { /* sem render disponível — pedido segue sem ele, Proposta avisa na hora */ }
      // GRADE INTEIRA de fotos realistas (migration 153, pedido do usuário
      // 2026-09-04: "quero que a proposta carregue todas as imagens
      // renderizadas do projeto") — antes só ai_preview_url (a MAIS
      // RECENTE) ia pro pedido, mesmo com várias fotos salvas na grade
      // (project_photoreal_photos, migration 077). Mais antiga primeiro —
      // mesma ordem em que os ângulos foram gerados.
      try {
        const { data: photos } = await supabaseClient
          .from('project_photoreal_photos')
          .select('image_url')
          .eq('project_id', loadedProjectFavorite.id)
          .order('created_at', { ascending: true });
        if (Array.isArray(photos) && photos.length) {
          projectRenderFields.project_photoreal_urls = photos.map((p) => p.image_url).filter(Boolean);
        }
      } catch (e) { /* migration 153 ainda não rodou, ou grade vazia — Proposta cai pro campo antigo */ }
      // Pranchas/renders/prints anexados (migration 185) — cópia no pedido.
      try {
        const { data: refs } = await supabaseClient
          .from('project_reference_images')
          .select('image_url, label, kind')
          .eq('project_id', loadedProjectFavorite.id)
          .order('sort_order', { ascending: true });
        if (Array.isArray(refs) && refs.length) {
          projectRenderFields.project_reference_urls = refs.map((r) => ({ url: r.image_url, label: r.label || '', kind: r.kind || '' }));
        }
      } catch (e) { /* migration 185 ainda não rodou — pedido sai sem referências */ }
    }
    const orderPayload = {
      client_user_id: currentUser.id,
      client_email: currentUser.email,
      order_type: 'project',
      status: 'submitted',
      submitted_at: new Date().toISOString(),
      wall_shape: projectWallShape,
      wall_widths_mm: projectWallWidthsMm.slice(),
      wall_segments: projectWallSegments.length ? projectWallSegments : null,
      // de qual projeto veio (migration 179) — QR da etiqueta de módulo
      source_project_id: frozenProjectId,
      ...projectRenderFields
    };
    // Dados do cliente do projeto (portal-15) pré-preenchem o pedido. E-mail
    // NÃO: client_email do pedido é o do dealer (ERP usa pra achar a conta).
    const cli = (typeof getProjectClientInfo === 'function') ? getProjectClientInfo() : null;
    if (cli) {
      if (cli.name) orderPayload.client_name = cli.name;
      if (cli.phone) orderPayload.client_phone = cli.phone;
      if (cli.address) orderPayload.delivery_address = cli.address;
    }
    if (opts && opts.poName && !orderPayload.po_name) orderPayload.po_name = String(opts.poName).slice(0, 120);
    if (opts && opts.clientNameFallback && !orderPayload.client_name) orderPayload.client_name = String(opts.clientNameFallback).slice(0, 120);
    let { data: order, error: orderError } = await supabaseClient
      .from('orders').insert(orderPayload).select().single();
    if (orderError && /project_reference_urls/.test(orderError.message || '')) {
      // migration 185 ainda não rodou — envia sem as referências
      delete orderPayload.project_reference_urls;
      ({ data: order, error: orderError } = await supabaseClient
        .from('orders').insert(orderPayload).select().single());
    }
    if (orderError && /source_project_id/.test(orderError.message || '')) {
      // migration 179 ainda não rodou — envia sem a origem (etiqueta sai sem QR)
      delete orderPayload.source_project_id;
      ({ data: order, error: orderError } = await supabaseClient
        .from('orders').insert(orderPayload).select().single());
    }
    if (orderError) throw orderError;

    // Miniatura (pedido do usuário 2026-08-02: "nao veio os desenhos
    // (icones") — slot.thumbnail_data_url pode estar vazio (projeto salvo
    // antes da captura automática existir, ou o snapshot do 3D falhou
    // silenciosamente na hora de configurar o módulo — sempre foi
    // "best-effort"). Em vez de mandar o item sem imagem nenhuma pro pedido,
    // gera uma agora como FALLBACK — ver renderProjectSlotThumbnailFallback
    // logo abaixo (extraída daqui em 2026-08-26 pra ser reaproveitada
    // também pela prévia de Proposta). Sequencial de propósito — o viewer
    // escondido é reaproveitado (singleton), não dá pra rodar em paralelo.
    // NOME DO ITEM = O QUE O MÓDULO É DE VERDADE (2026-11-16, Matt: módulo
    // copiado e mudado no Construtor continuava saindo com o nome do catálogo
    // — "pra quem vai montar vai confundir sim, deve seguir isso pros pedidos
    // e pros produtos"). Interior diferente do de fábrica -> o nome descreve o
    // interior (ptPreparaNomes/ptNomeDoSlot, portal-14: "Custom Closet · 12
    // shelves"). Fica gravado em order_items.module_name, que é de onde o
    // ERP, a etiqueta, o lote e o acompanhamento leem o nome. module_id não
    // muda. Pedido já enviado continua com o nome que tinha.
    try { if (typeof ptPreparaNomes === 'function') await ptPreparaNomes(); } catch (e) { /* segue com o nome do catálogo */ }
    const nomeDoItem = (s) => ((typeof ptNomeDoSlot === 'function' && ptNomeDoSlot(s)) || s.module.name);
    const payloads = [];
    let sortOrder = 0;
    for (let idx = 0; idx < projectSlots.length; idx++) {
      const slot = projectSlots[idx];
      // Bloco — Cor da Parede (visual_only, migration 156): é uma peça de
      // AMBIENTAÇÃO/planejamento (coluna, volume, parede fina) — nunca devia
      // virar item de pedido (sem preço, sem chapa, não é algo que a fábrica
      // corta ou entrega). Pulado aqui pra nunca criar order_item — cutlist/
      // furação/proposta do pedido nunca chegam a ver este slot, porque eles
      // partem de order_items, não de projectSlots direto.
      if (slot.module && slot.module.visual_only) continue;
      // DECORAÇÃO NUNCA VIRA ITEM DE PEDIDO (28/11, Matt: "nem listagem dos itens
      // dos pedidos"): geladeira, pia solta, sofá… são só ambientação.
      if (slot.module && slot.module.is_decoration) continue;
      const thumb = await renderProjectSlotThumbnailFallback(slot, true);
      payloads.push({
        order_id: order.id,
        module_id: slot.module.id,
        module_name: nomeDoItem(slot),
        module_description: slot.module.description || null,
        selected_colors: (typeof projectSlotSyncSelectedColors === 'function') ? projectSlotSyncSelectedColors(slot) : slot.selectedColors,
        hinge_model_id: slot.hingeModel ? slot.hingeModel.id : null,
        slide_model_id: slot.slideModel ? slot.slideModel.id : null,
        width_mm: slot.width_mm,
        height_mm: slot.height_mm,
        depth_mm: slot.depth_mm,
        shelf_quantities: slot.shelfQuantities,
        dim_overrides: slot.dimOverrides,
        piece_color_overrides: buildPieceColorOverridesSnapshot(slot.pieceColorOverrides),
        selected_optional_component_ids: slot.selectedOptionalIds,
        // removed_piece_ids (migration 134): peça removida manualmente pelo
        // cliente no modal "Peças do móvel" — o ERP (furacao-ban/
        // furacao-lote) precisa disto pra não cortar/furar peça removida.
        // + peças tiradas pela JUNÇÃO com o vizinho (2026-10-18) — o rodapé/
        // gola deste módulo foi absorvido pela peça inteira do vizinho da
        // esquerda (ver projectSlotProductionPieces, portal-06b).
        removed_piece_ids: projectSlotOrderRemovedIds(slot),
        // LED embutido (migration 183): { piece_id: config } — o ERP aplica
        // na hora de gerar o .ban (rasgo), igual removed_piece_ids.
        led_configs: slot.ledConfigs || {},
        // Ajuste manual de peça (migration 190) — o ERP aplica igual ao
        // portal ao refazer a furação/3D da peça. Só vai quando existe
        // ajuste: pedido sem ajuste nenhum continua idêntico ao de antes.
        // Inclui a ESTICADA da junção (peça inteira no 1º módulo).
        // SEMPRE presente (2026-10-26): o insert é em lote, e o PostgREST
        // une as colunas de todas as linhas — linha SEM a chave vira NULL
        // (não o default '{}'), e a coluna é NOT NULL. Pedido misturando
        // módulo com ajuste (ex.: rodapé até o blind corner) e sem ajuste
        // quebrava com "null value in column piece_adjustments".
        piece_adjustments: projectSlotOrderAdjustments(slot),
        // GEOMETRIA DO CONSTRUTOR DE VÃOS (migration 121). null quando o
        // slot não usa o construtor (a maioria). Não é o preço nem a
        // furação — é só onde cada peça do interior ficou, pra os
        // exportadores de furação do ERP conseguirem enxergar peça de
        // construtor pela primeira vez. Ver rebuildProjectSlotLayoutPieces
        // (._layoutGeometry) e [[construtor_como_motor_principal]].
        layout: slot._layoutGeometry || null,
        // MODELO DE GAVETA (migration 203) — o ERP refaz a furação com a
        // mesma troca de caixote (não gera .ban de gaveta comprada). Só vai
        // quando tem modelo: pedido sem ele continua idêntico ao de antes.
        ...(slot.drawerModelId ? { drawer_model_id: slot.drawerModelId } : {}),
        // PUXADOR (migration 289) — configuração JÁ RESOLVIDA (medidas do
        // puxador + posição), pro ERP marcar a furação atrás da porta/frente
        // sem consultar nada. Só vai quando tem puxador.
        ...((typeof projectSlotHandleCfg === 'function' && projectSlotHandleCfg(slot)) ? { handle_config: projectSlotHandleCfg(slot) } : {}),
        // POSIÇÃO NO AMBIENTE (migration 139) — congela onde este módulo
        // ficava na sala no momento do envio, pros mesmos 4 campos que
        // renderProjectCanvasTop/renderFreeformWalls usam pra desenhar
        // elevação/planta baixa. Sem isto a Proposta só teria a lista solta
        // de módulos, sem saber em qual parede/posição cada um fica.
        project_placement: {
          wall_index: Number(slot.wall_index || 0),
          x_mm: Number(slot.x_mm || 0),
          floor_height_mm: Number(slot.floor_height_mm || 0),
          z_order: Number(slot.z_order || 0)
        },
        quantity: 1,
        unit_price: (slot.result && slot.result.total) || 0,
        total_price: (slot.result && slot.result.total) || 0,
        breakdown: (slot.result && slot.result.breakdown) || [],
        thumbnail_data_url: thumb,
        sort_order: sortOrder++
      });
    }
    // MÓDULOS ANTES DE PAINÉIS/PEÇAS SOLTAS (pedido do Matt, 23/09: "quero
    // que os módulos sempre fiquem antes dos painéis e outras peças no
    // pedido"). Não existe coluna "é painel" no cadastro, então a regra é
    // estrutural, pelo breakdown do preço: módulo = 2+ peças fabricadas
    // (caixa); painel, rodapé, prateleira avulsa etc. = 1 peça só. Sort
    // ESTÁVEL — dentro de cada grupo continua a ordem do projeto. O
    // sort_order é renumerado depois, e é ele que o pedido, a Proposta e o
    // ERP (número do módulo na etiqueta) usam pra ordenar.
    // pecasFabricadas / a ordenação viraram função compartilhada
    // (projectBreakdownPecasFabricadas / projectSlotsOrderSequence, abaixo) —
    // a lista de itens do link público numera pelos MESMOS critérios.
    payloads
      .map((pl, i) => ({ pl, i, peca: projectBreakdownPecasFabricadas(pl.breakdown) < 2 ? 1 : 0 }))
      .sort((x, y) => (x.peca - y.peca) || (x.i - y.i))
      .forEach((x, novo) => { x.pl.sort_order = novo; payloads[novo] = x.pl; });
    let { error: itemsError } = await supabaseClient.from('order_items').insert(payloads);
    // LED embutido (2026-09-30): order_items.led_configs nasce na migration
    // 183. Se o site subir antes dela, a coluna não existe e o insert INTEIRO
    // falha. Sem nenhum LED no pedido, reenvia sem o campo (pedido comum não
    // pode quebrar por causa disto). COM LED, para com erro claro — mandar
    // pra fábrica sem o rasgo seria pior que não mandar.
    if (itemsError && /led_configs/.test(String(itemsError.message || '') + String(itemsError.details || ''))) {
      const temLed = payloads.some((pl) => pl.led_configs && Object.keys(pl.led_configs).length);
      if (temLed) throw new Error('Este pedido tem LED embutido, mas o banco ainda não tem a coluna order_items.led_configs — rode a migration 183 no Supabase e envie de novo.');
      payloads.forEach((pl) => { delete pl.led_configs; });
      ({ error: itemsError } = await supabaseClient.from('order_items').insert(payloads));
    }
    // Modelo de gaveta (migration 203): sem a coluna no banco o insert inteiro
    // falha — mesmo tratamento do led_configs acima, com erro claro.
    if (itemsError && /drawer_model_id/.test(String(itemsError.message || '') + String(itemsError.details || ''))) {
      throw new Error('Este pedido tem gaveta Hardwood Dovetail, mas o banco ainda não tem a coluna order_items.drawer_model_id — rode a migration 203 no Supabase e envie de novo.');
    }
    // Puxador (migration 289): sem a coluna, para com erro claro — mandar pra
    // fábrica sem a marcação do puxador seria pior que não mandar.
    if (itemsError && /handle_config/.test(String(itemsError.message || '') + String(itemsError.details || ''))) {
      throw new Error('Este pedido tem puxador, mas o banco ainda não tem a coluna order_items.handle_config — rode a migration 289 no Supabase e envie de novo.');
    }
    if (itemsError) throw itemsError;

    // Congela o projeto (migration 179). Sem a migration, a coluna não
    // existe e o update falha — o pedido já foi, então só registra.
    try {
      const { error: freezeErr } = await supabaseClient.from('user_projects')
        .update({ frozen_order_id: order.id, frozen_at: new Date().toISOString() })
        .eq('id', frozenProjectId).select('id');
      if (freezeErr) console.warn('[pedido] não congelou o projeto (migration 179 rodou?):', freezeErr.message);
    } catch (e) { console.warn('[pedido] não congelou o projeto:', e); }
    // O editor solta o projeto congelado: o que ficou na tela vira rascunho
    // SEM vínculo — salvar de novo cria um projeto NOVO (= duplicar), nunca
    // mexe no que foi pedido.
    loadedProjectFavorite = null;
    projectDirty = false;
    if (typeof refreshProjectFavoriteButtons === 'function') refreshProjectFavoriteButtons();
    if (typeof refreshProjectSaveIndicator === 'function') refreshProjectSaveIndicator();

    myOrdersLoaded = false; // força "Meus Pedidos" recarregar na próxima vez que a lista aparecer
    if (bulk) return order.id; // lote: quem chamou segue pro próximo ambiente

    // Troca de aba SEM passar pelo listener genérico de .portal-tab-btn —
    // aquele listener perguntaria "sair sem salvar alterações do projeto?"
    // (projectDirty, ver comentário lá) só por estarmos saindo da aba
    // Projetos, o que confundiria: o pedido JÁ foi enviado com sucesso nesse
    // ponto, então esse aviso não ajudaria em nada (o projeto em si continua
    // intacto do jeito que estava, salvo ou não).
    document.getElementById('po-sidebar').querySelectorAll('.portal-tab-btn').forEach((b) => b.classList.remove('active'));
    const myOrdersBtn = document.querySelector('.portal-tab-btn[data-tab="po-tab-my-orders"]');
    if (myOrdersBtn) myOrdersBtn.classList.add('active');
    document.querySelectorAll('.portal-tab-page').forEach((page) => { page.style.display = 'none'; });
    const myOrdersPage = document.getElementById('po-tab-my-orders');
    if (myOrdersPage) myOrdersPage.style.display = 'block';
    // Saiu da aba Projetos por aqui também — sem isto "Meus Pedidos" herdaria
    // a largura de tela cheia (ver setProjectFullBleed).
    setProjectFullBleed(false);

    await openOrderDetail(order.id);
  } catch (err) {
    if (bulk) throw err;
    if (errorEl) { errorEl.textContent = I18n.t('project.send_to_order_error', { msg: err.message || String(err) }); errorEl.style.display = 'block'; }
  } finally {
    if (btn) btn.disabled = false;
  }
}
const projSendToOrderBtn = document.getElementById('po-proj-send-to-order-btn');
if (projSendToOrderBtn) projSendToOrderBtn.addEventListener('click', () => sendProjectToOrder());

// Peças FABRICADAS de um breakdown (módulo = 2+; painel/peça solta = 1) —
// o critério de "módulos antes de painéis" do pedido (23/09).
function projectBreakdownPecasFabricadas(bd) {
  return (bd || []).reduce((n, pc) => {
    if (!pc) return n;
    if (pc.is_module) return n + projectBreakdownPecasFabricadas(pc.child_breakdown) * (pc.quantity || 1);
    // peça só de mão de obra (migration 198, "Montagem de porta") não conta
    if (!(Number(pc.width_mm) > 0) && !(Number(pc.height_mm) > 0)) return n;
    return n + (pc.origin === 'comprado' ? 0 : (pc.quantity || 1));
  }, 0);
}
// Os slots do projeto NA ORDEM E COM O NÚMERO que ganham ao virar pedido
// (001, 002... = o "Mód" da etiqueta / a Proposta): pula Bloco visual_only,
// módulos antes de painéis, ordem do projeto dentro de cada grupo — mesma
// conta de sendProjectToOrder. Usada pela lista de itens do link público
// (24/09) pra o montador ver a numeração da etiqueta sem abrir o pedido.
// Só bate com um pedido já enviado se o projeto não mudou depois dele.
function projectSlotsOrderSequence() {
  return (projectSlots || [])
    // decoração fora (28/11) — mesma regra do envio do pedido, senão o número
    // da etiqueta/plano técnico desencontra
    .filter((slot) => slot.module && !slot.module.visual_only && !slot.module.is_decoration)
    .map((slot, i) => ({ slot, i, peca: projectBreakdownPecasFabricadas(slot.result && slot.result.breakdown) < 2 ? 1 : 0 }))
    .sort((x, y) => (x.peca - y.peca) || (x.i - y.i))
    .map((x, idx) => ({ slot: x.slot, numero: idx + 1 }));
}

// Alternância Frontal/Superior (pedido do usuário, 2026-07-24) — só troca
// projectViewMode e reaproveita renderProjectCanvas pra redesenhar (mesmo
// padrão do toggle Grade/Lista do Passo 1).
const projViewFrontBtn = document.getElementById('po-proj-view-front-btn');
const projViewTopBtn = document.getElementById('po-proj-view-top-btn');
function setProjectViewMode(mode) {
  projectViewMode = mode;
  // .active vale pros dois visuais: o segmentado novo (po-tb-seg-btn) usa a
  // MESMA classe do antigo (po-view-toggle-btn), então esta função não mudou.
  if (projViewFrontBtn) projViewFrontBtn.classList.toggle('active', mode === 'front');
  if (projViewTopBtn) projViewTopBtn.classList.toggle('active', mode === 'top');
  renderProjectCanvas();
}
if (projViewFrontBtn) projViewFrontBtn.addEventListener('click', () => setProjectViewMode('front'));
if (projViewTopBtn) projViewTopBtn.addEventListener('click', () => setProjectViewMode('top'));

// ==========================================================================
// ESTILO DO DESENHO 3D — contorno e textura (2026-08-13)
// ==========================================================================
// Pedido do Matt: "uns botões... que deixe o 3d com linhas mais grossas, com
// linhas transparentes, e com texturas só de cores, pra pesar menos se
// quiser. ou também sem linhas grossas, deixar com linha fina como opcional".
//
// Quem desenha é o Viewer3D (setDrawStyle) — e o estilo só entra na PRÓXIMA
// montagem, porque contorno e material são criados peça a peça. Então cada
// clique aqui remonta a cena: renderProjectCanvas refaz a Vista de Canto, e
// generateProject3D o painel "Visualizar 3D" quando ele está aberto.
//
// A escolha fica no localStorage: é preferência de trabalho (o Matt vai
// querer "só cor" no notebook e textura na hora de mostrar pro cliente), não
// dado do projeto — não tem por que virar campo salvo no banco.
const PROJECT_DRAW_STYLE_KEY = 'legno_proj_draw_style';
const PROJECT_CAM_PROJ_KEY = 'legno_proj_cam_proj';
// Contorno na FOTO REALISTA (2026-08-13). Sem linha o render fica fotográfico;
// com linha vira apresentação técnica. Preferência de trabalho, igual ao
// estilo do 3D — vai pro localStorage, não pro projeto.
const PROJECT_RENDER_LINHAS_KEY = 'legno_proj_render_linhas';
let projectRenderComLinhas = (function () {
  try { return localStorage.getItem(PROJECT_RENDER_LINHAS_KEY) === '1'; } catch (e) { return false; }
})();

// Projeção da câmera nos dois viewers da aba de uma vez. O ícone muda junto:
// ⬛ perspectiva (com fuga), ⬜ paralela (ortográfica).
function atualizaBotaoProjecao(tipo) {
  // Virou um par de botões (Perspectiva | Paralelo) no layout novo — o estado
  // é qual dos dois está aceso, em vez de um ícone que trocava de desenho.
  // Dois botões dizem quais são as opções sem precisar clicar pra descobrir.
  document.querySelectorAll('#po-proj-canvas-tools [data-proj]').forEach((b) => {
    b.classList.toggle('active', b.dataset.proj === tipo);
  });
}
function aplicaProjecaoCamera(tipo) {
  [typeof ViewerProjectEdit !== 'undefined' ? ViewerProjectEdit : null,
    typeof ViewerProject !== 'undefined' ? ViewerProject : null].forEach((v) => {
    if (v && v.setCameraProjection) v.setCameraProjection(tipo);
  });
  atualizaBotaoProjecao(tipo);
  try { localStorage.setItem(PROJECT_CAM_PROJ_KEY, tipo); } catch (e) { /* anônimo */ }
}
// Combinações NOMEADAS, no modelo do menu de estilos do Promob. É o que o
// usuário escolhe; os três interruptores de baixo (textura, contorno, face)
// continuam existindo no Viewer3D, só deixaram de ser expostos um a um.
const PROJECT_DRAW_PRESETS = {
  textura_linhas: { textura: true, contorno: 'fino', face: 'solido' },
  textura_grossas: { textura: true, contorno: 'grosso', face: 'solido' },
  textura: { textura: true, contorno: 'nenhum', face: 'solido' },
  cor_linhas: { textura: false, contorno: 'fino', face: 'solido' },
  cor: { textura: false, contorno: 'nenhum', face: 'solido' },
  translucido: { textura: false, contorno: 'fino', face: 'translucido' },
  arestas: { textura: false, contorno: 'fino', face: 'nenhum' },
  tecnico: { textura: false, contorno: 'grosso', face: 'nenhum' }
};

// ==========================================================================
// MENU DE ESTILO COM ÍCONE — 2026-08-13
// ==========================================================================
// "quero um ícone bem bonitinho colorido pra entender melhor na frente da
// escrita." <option> nativo não aceita SVG (só texto), então o <select> virou
// um menu próprio: botão + lista. Cada item é uma AMOSTRA do que o estilo faz
// — madeira com contorno fino, madeira com contorno grosso, cinza chapado,
// translúcido, só arestas — que é mais rápido de ler que o nome.
// nome/nomeCurto viraram CHAVES de i18n (2026-08-18) — este menu fica na barra
// principal de Projetos, é das primeiras coisas que o cliente lê.
// nomeCurto existe porque "Texturas com linhas grossas" empurrava a barra
// inteira pra fora da tela: o botão fechado mostra o curto, a lista o longo.
// Antes o curto era feito com três .replace() em cima do texto em português —
// que não sobreviveria a tradução nenhuma.
const PROJECT_DRAW_OPCOES = [
  { id: 'textura_linhas', nomeKey: 'draw_style.texture_lines', nomeCurtoKey: 'draw_style.texture_lines_short', madeira: true, linha: 'fina', face: 'cheia' },
  { id: 'textura_grossas', nomeKey: 'draw_style.texture_thick_lines', nomeCurtoKey: 'draw_style.texture_thick_lines_short', madeira: true, linha: 'grossa', face: 'cheia' },
  { id: 'textura', nomeKey: 'draw_style.texture', madeira: true, linha: 'nenhuma', face: 'cheia' },
  { id: 'cor_linhas', nomeKey: 'draw_style.fill_lines', nomeCurtoKey: 'draw_style.fill_lines_short', madeira: false, linha: 'fina', face: 'cheia' },
  { id: 'cor', nomeKey: 'draw_style.fill', madeira: false, linha: 'nenhuma', face: 'cheia' },
  { id: 'translucido', nomeKey: 'draw_style.translucent', madeira: false, linha: 'fina', face: 'meia' },
  { id: 'arestas', nomeKey: 'draw_style.no_fill', madeira: false, linha: 'fina', face: 'vazia' },
  { id: 'tecnico', nomeKey: 'draw_style.technical', madeira: false, linha: 'grossa', face: 'vazia' }
];
// Nome da opção no idioma da vez. `curto` = versão que cabe no botão fechado;
// opção sem nomeCurtoKey usa o nome normal (já é curto).
function nomeEstilo(o, curto) {
  return I18n.t(curto && o.nomeCurtoKey ? o.nomeCurtoKey : o.nomeKey);
}
function iconeEstilo(o) {
  const preenche = o.face === 'vazia' ? 'none'
    : (o.madeira ? '#c9a06a' : '#cfcac1');
  const opac = o.face === 'meia' ? 0.35 : 1;
  const larg = o.linha === 'grossa' ? 2.6 : (o.linha === 'fina' ? 1 : 0);
  const cor = o.linha === 'grossa' ? '#111' : '#6b6357';
  const veio = o.madeira && o.face !== 'vazia'
    ? '<path d="M6 8h12M6 12h12M6 16h12" stroke="#a67c46" stroke-width="0.9" opacity="0.65"/>'
    : '';
  return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">'
    + '<rect x="3.5" y="4.5" width="17" height="15" rx="2" fill="' + preenche + '" fill-opacity="' + opac + '"'
    + (larg ? ' stroke="' + cor + '" stroke-width="' + larg + '"' : '') + '/>'
    + veio + '</svg>';
}
// Dropdowns "flutuantes" (Estilo/Camadas) — 02/09: a barra
// (#po-proj-canvas-tools) precisa de overflow-x:auto pra rolar em zoom alto
// (ver comentario grande acima da regra CSS de "BARRA CABENDO NA TELA"), e
// isso faz o navegador tratar overflow-y como 'auto' tambem (regra do
// proprio spec de CSS Overflow quando overflow-x nao e 'visible' — nao e bug
// de codigo) — a lista do dropdown, que nascia absoluta DENTRO da barra,
// ficava cortada sempre que passava da altura dela. Matt reportou isso na
// Camadas: "a camada abre pra baixo da barra que nao da pra ver, pode jogar
// pra fora da barra". Fix: ao abrir, a lista sai do fluxo normal (reparent
// pra <body>) e vira position:fixed, posicionada por JS a partir do
// retangulo real do botao (getBoundingClientRect) — assim nenhum ancestral
// (barra, card, scroll) consegue cortar ela. Mesmo helper serve Estilo e
// Camadas (mesmo esqueleto HTML/CSS dos dois, .po-style-btn/.po-style-list).
function attachFloatingDropdown(raiz, btn, lista) {
  const posicionar = () => {
    const rect = btn.getBoundingClientRect();
    const largura = Math.max(lista.offsetWidth || 0, 190);
    let left = rect.left;
    if (left + largura > window.innerWidth - 8) left = Math.max(8, window.innerWidth - largura - 8);
    lista.style.left = left + 'px';
    lista.style.top = (rect.bottom + 4) + 'px';
  };
  const abrir = () => {
    if (lista.parentNode !== document.body) document.body.appendChild(lista);
    lista.style.position = 'fixed';
    lista.style.zIndex = '9999';
    lista.style.display = 'block';
    posicionar();
    raiz.classList.add('aberto');
  };
  const fechar = () => {
    raiz.classList.remove('aberto');
    lista.style.display = 'none';
  };
  btn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (raiz.classList.contains('aberto')) fechar(); else abrir();
  });
  document.addEventListener('click', (ev) => {
    if (lista.contains(ev.target) || btn.contains(ev.target)) return;
    fechar();
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
  window.addEventListener('resize', () => { if (raiz.classList.contains('aberto')) posicionar(); });
  return { abrir, fechar };
}
function montaMenuEstilo() {
  const raiz = document.getElementById('po-proj-style-menu');
  if (!raiz) return;
  raiz.innerHTML = '<button type="button" class="po-style-btn" id="po-proj-style-btn"></button>'
    + '<div class="po-style-list" id="po-proj-style-list">'
    + PROJECT_DRAW_OPCOES.map((o) => (
      '<button type="button" class="po-style-item" data-estilo="' + o.id + '">'
      + iconeEstilo(o) + '<span>' + nomeEstilo(o, false) + '</span></button>'
    )).join('')
    + '</div>';
  const btn = raiz.querySelector('#po-proj-style-btn');
  const lista = raiz.querySelector('#po-proj-style-list');
  const dropdown = attachFloatingDropdown(raiz, btn, lista);
  lista.querySelectorAll('.po-style-item').forEach((it) => {
    it.addEventListener('click', () => {
      dropdown.fechar();
      const p = PROJECT_DRAW_PRESETS[it.dataset.estilo];
      if (p) applyProjectDrawStyle(p, true);
    });
  });
}
function pintaBotaoEstilo(idAtual) {
  const btn = document.getElementById('po-proj-style-btn');
  const o = PROJECT_DRAW_OPCOES.find((x) => x.id === idAtual) || PROJECT_DRAW_OPCOES[0];
  // Nome curto no botão fechado (o longo fica na lista): "Texturas com linhas
  // grossas" empurrava a barra inteira pra fora da tela.
  const curto = nomeEstilo(o, true);
  // Nome completo pro hover — o botão fechado virou ícone-só (CSS,
  // #po-proj-style-menu .po-style-btn), o <span> continua no HTML só pra
  // não mexer em mais nada, mas quem explica o botão agora é o
  // title/aria-label (2026-09-07, "comnbiamos de deixar so icone").
  const completo = nomeEstilo(o, false);
  if (btn) {
    btn.innerHTML = iconeEstilo(o) + '<span>' + curto + '</span><i class="po-style-caret">▾</i>';
    btn.title = completo;
    btn.setAttribute('aria-label', completo);
  }
  document.querySelectorAll('#po-proj-style-list .po-style-item').forEach((it) => {
    it.classList.toggle('ativo', it.dataset.estilo === o.id);
  });
}
function nomeDoPresetAtual(s) {
  const achado = Object.keys(PROJECT_DRAW_PRESETS).find((k) => {
    const p = PROJECT_DRAW_PRESETS[k];
    return p.textura === s.textura && p.contorno === s.contorno && p.face === (s.face || 'solido');
  });
  return achado || 'textura_linhas';
}

function applyProjectDrawStyle(estilo, remontar) {
  if (typeof Viewer3D === 'undefined' || !Viewer3D.setDrawStyle) return;
  const s = Viewer3D.setDrawStyle(estilo);
  pintaBotaoEstilo(nomeDoPresetAtual(s));
  try { localStorage.setItem(PROJECT_DRAW_STYLE_KEY, JSON.stringify(s)); } catch (e) { /* modo anônimo */ }
  if (remontar) {
    renderProjectCanvas();
    const wrap3d = document.getElementById('po-proj-3d-wrap');
    if (wrap3d && wrap3d.style.display !== 'none' && typeof generateProject3D === 'function') generateProject3D();
  }
}
(function attachProjectDrawStyle() {
  montaMenuEstilo();

  // Portas / gavetas: espelham os botões que já existiam no painel 3D (hoje
  // escondido). Quem sabe abrir/fechar é o viewer; aqui só refletimos o estado
  // pra o botão acender enquanto está aberto.
  //
  // Com módulo selecionado (2026-08-27, pedido do Matt): abre/fecha só ELE
  // (selectedProjectSlotId, ver portal-06a); sem seleção, continua abrindo/
  // fechando todos do ambiente, igual sempre foi. O painel antigo (ViewerProject,
  // usado pela foto realista/AR) só entende "todos" — por isso só é
  // sincronizado quando NÃO há seleção; abrir um módulo sozinho não teria
  // como refletir lá.
  // Seleção = módulo clicado + todo o GRUPO/seleção múltipla
  // (projectMultiSelectIds) — 15/10, ver idsSel em viewer3d_composition.js.
  const idsSelecionados = () => {
    const ids = new Set(typeof projectMultiSelectIds !== 'undefined' && projectMultiSelectIds ? Array.from(projectMultiSelectIds) : []);
    if (selectedProjectSlotId != null) ids.add(selectedProjectSlotId);
    return ids.size ? Array.from(ids) : null;
  };
  [['po-proj-tb-doors-btn', 'po-proj-toggle-doors-btn', (slotId) => ViewerProjectEdit && ViewerProjectEdit.areDoorsOpen && ViewerProjectEdit.areDoorsOpen(slotId)],
    ['po-proj-tb-drawers-btn', 'po-proj-toggle-drawers-btn', (slotId) => ViewerProjectEdit && ViewerProjectEdit.areDrawersOpen && ViewerProjectEdit.areDrawersOpen(slotId)]]
    .forEach(([idNovo, idOrig, estaAberto]) => {
      const b = document.getElementById(idNovo);
      if (!b) return;
      b.addEventListener('click', () => {
        // A Vista de Canto é a cena que está na tela — é nela que abre.
        const onlySlotId = idsSelecionados();
        if (idNovo.indexOf('doors') >= 0) {
          if (ViewerProjectEdit && ViewerProjectEdit.toggleDoors) ViewerProjectEdit.toggleDoors(onlySlotId);
        } else if (ViewerProjectEdit && ViewerProjectEdit.toggleDrawers) {
          ViewerProjectEdit.toggleDrawers(onlySlotId);
        }
        // Mantém o painel antigo em sincronia (ele ainda alimenta a foto
        // realista e a exportação AR) — só no caso "todos" (sem seleção).
        if (onlySlotId == null) {
          const orig = document.getElementById(idOrig);
          if (orig && orig.offsetParent !== null) orig.click();
        }
        setTimeout(() => b.classList.toggle('active', !!estaAberto(onlySlotId)), 30);
      });
    });

  // OCULTAR / MOSTRAR TUDO. Ocultar age no que estiver selecionado; sem
  // seleção, avisa em vez de não fazer nada. "Mostrar tudo" é a saída de
  // emergência: sem ela, um módulo escondido sem seleção seria impossível de
  // recuperar pela interface.
  const bOcultar = document.getElementById('po-proj-tb-ocultar-btn');
  if (bOcultar) {
    // OCULTA E DESOCULTA (15/11, Matt: "quando estiver selecionado o que for,
    // ao clicar em ocultar, quando clicar novamente (com teclado) ele aparece
    // novamente. ou seleção, ou parede toda"). Mesmo botão / mesma tecla:
    //   · com seleção (módulo, vários, grupo inteiro): oculta e guarda;
    //   · sem seleção e com algo guardado: mostra de novo o que ocultou;
    //   · sem seleção e nada guardado: oculta a PAREDE ativa inteira (parede +
    //     módulos dela) — a próxima vez traz de volta.
    let ultimoOculto = null; // { slots: [ids], wall: idx|null }
    bOcultar.addEventListener('click', () => {
      const ids = new Set(typeof projectMultiSelectIds !== 'undefined' && projectMultiSelectIds ? Array.from(projectMultiSelectIds) : []);
      if (selectedProjectSlotId != null) {
        ids.add(selectedProjectSlotId);
        const sel = projectSlots.find((x) => x.id === selectedProjectSlotId);
        if (sel && sel.group_id) projectSlots.filter((x) => x.group_id === sel.group_id).forEach((x) => ids.add(x.id));
      }
      const escolhidos = projectSlots.filter((x) => ids.has(x.id) && !x.oculto);
      if (escolhidos.length) {
        escolhidos.forEach((x) => { x.oculto = true; });
        ultimoOculto = { slots: escolhidos.map((x) => x.id), wall: null };
        deselectProjectSlot();
        if (typeof projectMultiSelectIds !== 'undefined') projectMultiSelectIds = new Set();
        if (typeof refreshProject3DMultiHighlight === 'function') refreshProject3DMultiHighlight();
      } else if (ultimoOculto) {
        projectSlots.forEach((x) => { if (ultimoOculto.slots.includes(x.id)) x.oculto = false; });
        if (ultimoOculto.wall != null && projectWallSegments[ultimoOculto.wall]) projectWallSegments[ultimoOculto.wall].oculta = false;
        ultimoOculto = null;
      } else {
        const wi = Number(projectActiveWallIndex || 0);
        const seg = projectWallSegments[wi];
        const daParede = projectSlots.filter((x) => !isFloorSlot(x) && Number(x.wall_index || 0) === wi && !x.oculto);
        if (!seg && !daParede.length) { alert(I18n.t('project.hide_needs_selection')); return; }
        daParede.forEach((x) => { x.oculto = true; });
        if (seg && !seg.oculta) seg.oculta = true;
        ultimoOculto = { slots: daParede.map((x) => x.id), wall: seg ? wi : null };
      }
      renderProjectCanvas();
      markProjectDirty();
    });
  }
  const bMostrar = document.getElementById('po-proj-tb-mostrar-btn');
  if (bMostrar) {
    bMostrar.addEventListener('click', () => {
      projectSlots.forEach((s) => { s.oculto = false; });
      projectWallSegments.forEach((w) => { w.oculta = false; });
      // "Mostrar tudo" precisa mostrar TUDO de verdade -- sem isto, quem
      // estivesse com a Vista com Cotas isolando uma parede continuaria sem
      // ver o resto do projeto mesmo depois de clicar aqui (Matt, 18/09:
      // "tem um botao de mostrar tudo que quando clico ele nao volta mais
      // pro anterior").
      if (typeof projectDimViewActive !== 'undefined' && projectDimViewActive) {
        projectDimViewActive = false;
        projectDimViewWallIndex = null;
        if (typeof clearProjectDimViewCotas === 'function') clearProjectDimViewCotas();
        if (typeof applyProjectDimViewIsolation === 'function') applyProjectDimViewIsolation();
        if (typeof refreshProjectDimViewMenu === 'function') refreshProjectDimViewMenu();
      }
      renderProjectCanvas();
      markProjectDirty();
    });
  }
  // (Botão "← Projetos" da barra de cima REMOVIDO em 02/09 — pedido do
  // Matt pra ganhar espaço na barra. O "← Voltar" original do rodapé,
  // #po-proj-back-btn, continua existindo e funcionando sozinho.)
  // Projeção da câmera. Vale pros DOIS viewers da aba (a Vista de Canto e o
  // painel "Visualizar 3D"), pra não ficar um em cada modo. Não precisa
  // remontar a cena: é só a matriz de projeção.
  document.querySelectorAll('#po-proj-canvas-tools [data-proj]').forEach((b) => {
    b.addEventListener('click', () => aplicaProjecaoCamera(b.dataset.proj));
  });

  // RENDER na barra. O botão daqui apenas CLICA no de baixo (que ficou
  // escondido): toda a regra de habilitar/desabilitar, projeto salvo, câmera e
  // autosave continua num lugar só. Espelhar a lógica aqui seria criar uma
  // segunda porta pro mesmo quarto — e uma delas ficaria pra trás.
  const bRender = document.getElementById('po-proj-render-btn');
  const bOrig = document.getElementById('po-proj-photoreal-btn');
  if (bRender && bOrig) {
    bRender.addEventListener('click', () => {
      // FALHA BARULHENTA: antes, com o original desabilitado, o clique não
      // fazia nada e parecia botão quebrado ("o botão render não gera
      // render"). O original só habilita com pelo menos 1 módulo — e isso
      // precisa ser dito, não adivinhado.
      if (bOrig.disabled) {
        alert(I18n.t('project.render_needs_module'));
        return;
      }
      bOrig.click();
    });
    // O de baixo é quem sabe quando pode renderizar (precisa de módulo e de
    // projeto salvo); este espelha o estado dele.
    const espelha = () => { bRender.disabled = bOrig.disabled; };
    espelha();
    new MutationObserver(espelha).observe(bOrig, { attributes: true, attributeFilter: ['disabled'] });
  }
  // "Linhas" liga/desliga a MARCAÇÃO DA ÁREA DA FOTO — as tracejadas que
  // mostram o recorte que o render vai pegar (2026-08-13: "o botão linha não
  // desativa a linha de marcação do render"). Eu tinha entendido como
  // contorno DENTRO da foto; é a moldura na tela, e ela atrapalha justamente
  // quem está projetando e não vai renderizar agora.
  const bLinhas = document.getElementById('po-proj-render-linhas-btn');
  if (bLinhas) {
    const pinta = () => {
      bLinhas.classList.toggle('active', projectRenderComLinhas);
      document.querySelectorAll('.po-photoframe').forEach((f) => {
        f.style.display = projectRenderComLinhas ? '' : 'none';
      });
    };
    bLinhas.addEventListener('click', () => {
      projectRenderComLinhas = !projectRenderComLinhas;
      try { localStorage.setItem(PROJECT_RENDER_LINHAS_KEY, projectRenderComLinhas ? '1' : '0'); } catch (e) { /* ok */ }
      pinta();
    });
    // A moldura é criada depois (ensurePhotoFrameOverlay, no primeiro render
    // da cena), então reaplica quando ela aparecer — senão o estado "desligado"
    // valeria só até o próximo redesenho.
    pinta();
    setTimeout(pinta, 1500);
    document.addEventListener('legno:photoframe', pinta);
  }
  // "PRINT" (2026-09-07, novo recurso — Matt: "um print... seria um render
  // com as cotas selecionadas... que entra na galeria... vai pegar so a
  // imagem sem renderizar nada. se as portas estiverem ocultas essa foto
  // deve respeitar essa parte oculta. essa foto deve respeitar o mesmo
  // traco"). Diferente do "Gerar" acima (chama o Photoreal — um render
  // path-traced de verdade, numa cena PRÓPRIA reconstruída do zero): aqui
  // é só ViewerProjectEdit.snapshot() sem nenhum argumento, que renderiza
  // a MESMA cena/câmera que já está na tela e lê o canvas — então portas
  // abertas/fechadas, módulos ocultos (ver isSketchupExportExcluded/
  // s.oculto), o estilo de traço ativo (estiloDesenho) e a régua manual
  // desenhada (ver po-proj-ruler-svg) saem exatamente como o usuário está
  // vendo — nenhuma cena nova é montada, nada é "renderizado" de verdade.
  // O resultado entra na MESMA galeria/tabela do Photoreal
  // (savePhotorealRenderToProject, ver comentário grande dela acima) — o
  // Matt pediu explicitamente "que entra na galeria de fotos realistas
  // geradas", então reaproveitar em vez de criar uma segunda grade.
  const bPrint = document.getElementById('po-proj-print-view-btn');
  if (bPrint) {
    bPrint.addEventListener('click', async () => {
      if (!ViewerProjectEdit || typeof ViewerProjectEdit.snapshot !== 'function') return;
      const dataUrl = ViewerProjectEdit.snapshot();
      if (!dataUrl) { alert(I18n.t('project.print_view_no_scene')); return; }
      bPrint.disabled = true;
      try {
        // ACERVO (23/11, portal-48): projeto ainda não salvo = o print fica
        // guardado e é registrado sozinho no 1º Salvar (antes dava erro).
        const semProjeto = !loadedProjectFavorite || !loadedProjectFavorite.id;
        if (semProjeto && window.LegnoAcervo && window.LegnoAcervo.guardaPendente) window.LegnoAcervo.guardaPendente(dataUrl);
        else {
          const registrou = await savePhotorealRenderToProject(dataUrl, { kind: 'print' });
          if (registrou !== false && window.LegnoAcervo && window.LegnoAcervo.aviso) window.LegnoAcervo.aviso('print_ok');
        }
      } catch (e) {
        alert((e && e.message) || String(e));
      } finally {
        bPrint.disabled = false;
      }
    });
  }
  let projSalva = null;
  try { projSalva = localStorage.getItem(PROJECT_CAM_PROJ_KEY); } catch (e) { projSalva = null; }
  if (projSalva === 'paralela') setTimeout(() => aplicaProjecaoCamera('paralela'), 1200);
  else atualizaBotaoProjecao('perspectiva');
  // Preferência da última sessão — aplicada SEM remontar (a cena ainda nem
  // existe neste ponto do carregamento).
  let salvo = null;
  try { salvo = JSON.parse(localStorage.getItem(PROJECT_DRAW_STYLE_KEY) || 'null'); } catch (e) { salvo = null; }
  applyProjectDrawStyle(salvo || {}, false);
})();

// ==========================================================================
// CAMADAS (02/09) — pedido do Matt: "um que mostre as camadas (caixa,
// portas, paineis, decoracao,etc.) e que eu possa ocultar quantos eu
// quiser, por exemplo quero ocultar so as frentes pra ver os internos...
// tirar so os eletros, com isso eu consigo". Esclarecido por ele depois:
// "modelo de cor. serve como camada" — a própria camada É o papel de cor
// (color_role_id, migration 035) que cada peça já carrega pra pintura
// (Caixa/Porta-Frente/qualquer papel novo que ele cadastrar no admin), sem
// inventar categoria nenhuma nova — e "gostaria de incluir decoracao e
// paredes como 2 camadas que sao unicas": essas 2 são linhas FIXAS, sempre
// presentes, além da lista dinâmica de papéis de cor em uso no projeto.
//
// Onde cada objeto da cena diz a que camada pertence (ver
// tagPieceUserData em viewer3d.js e renderFreeformWalls/
// buildProjectAssemblies em viewer3d_composition.js/portal-08):
//   - Object3D.userData.colorRoleId — POR PEÇA (uma porta é 'Porta/Frente',
//     uma lateral é 'Caixa', um puxador cadastrado à parte seria seu
//     próprio papel, etc.).
//   - Object3D.userData.isDecoration — no GROUP do assembly INTEIRO de um
//     módulo de decoração — esconde o módulo de uma vez, não peça a peça
//     (um fogão não tem "papel de cor" que faça sentido separar).
//   - Object3D.userData.legnoLayer === 'paredes' — no group do ambiente
//     (piso+paredes) — mesma ideia, uma unidade só.
// ==========================================================================
const PROJECT_LAYER_DECOR = 'decoracao';
const PROJECT_LAYER_WALLS = 'paredes';
// Chaves (color_role_id, ou 'decoracao'/'paredes') atualmente OCULTAS —
// vazio de propósito (nasce tudo visível); não persiste entre sessões, é
// uma ferramenta de inspeção enquanto trabalha, não configuração do projeto.
let projectHiddenLayers = new Set();

// Percorre a cena da Vista de Canto aplicando fn em cada Object3D. fn pode
// devolver true pra NÃO descer nos filhos — usado por isDecoration/paredes,
// que são "tudo ou nada" (não faz sentido olhar peça por peça lá dentro).
function walkProjectSceneObjects(node, fn) {
  if (!node) return;
  if (fn(node)) return;
  (node.children || []).forEach((child) => walkProjectSceneObjects(child, fn));
}
function projectEditScene() {
  return (typeof ViewerProjectEdit !== 'undefined' && ViewerProjectEdit.getScene) ? ViewerProjectEdit.getScene() : null;
}

// Aplica projectHiddenLayers na cena de verdade (só .visible, sem remontar
// nada) — chamada depois de QUALQUER render da Vista de Canto e a cada
// clique numa caixinha do menu.
function applyProjectLayerVisibility() {
  const scene = projectEditScene();
  if (!scene) return;
  walkProjectSceneObjects(scene, (obj) => {
    if (!obj.userData) return false;
    // Peça original trocada pela peça única da junção (rodapé/gola —
    // joinBaseboardLine, viewer3d_composition.js). Fica SEMPRE escondida:
    // reacender aqui desenhava as 2 originais por cima da fundida (bug
    // 2026-10-18, "toekick não gera uma única peça nem o gola").
    if (obj.userData.hiddenByJoin) { obj.visible = false; return true; }
    if (obj.userData.legnoLayer === PROJECT_LAYER_WALLS) {
      obj.visible = !projectHiddenLayers.has(PROJECT_LAYER_WALLS);
      return true;
    }
    if (obj.userData.isDecoration) {
      obj.visible = !projectHiddenLayers.has(PROJECT_LAYER_DECOR);
      return true;
    }
    if (obj.userData.colorRoleId) {
      obj.visible = !projectHiddenLayers.has(obj.userData.colorRoleId);
    }
    return false;
  });
}

// Papéis de cor REALMENTE em uso na cena aberta agora — a lista muda de
// projeto pra projeto (só aparece "Painel", por exemplo, se esse papel
// existir no admin E algum módulo do projeto usar ele). Decoração/Paredes
// não entram aqui — são fixas, adicionadas direto em refreshProjectLayersMenu.
function collectProjectColorRoleIdsInUse() {
  const scene = projectEditScene();
  const ids = new Set();
  if (!scene) return ids;
  walkProjectSceneObjects(scene, (obj) => {
    if (!obj.userData) return false;
    if (obj.userData.legnoLayer === PROJECT_LAYER_WALLS) return true;
    if (obj.userData.isDecoration) return true;
    if (obj.userData.colorRoleId) ids.add(obj.userData.colorRoleId);
    return false;
  });
  return ids;
}

// Botão+lista montados por JS (mesmo padrão do menu "Visual", montaMenuEstilo
// acima) — chamado 1 vez no carregamento; o CONTEÚDO da lista quem atualiza é
// refreshProjectLayersMenu, chamada depois de cada render.
function montaMenuCamadas() {
  const raiz = document.getElementById('po-proj-layers-menu');
  if (!raiz) return;
  // Ícone-só (2026-09-07, "todos icones... sem contorno quadrado" — o botão
  // fechado escondeu o <span> via CSS igual ao Visual ao lado; título/
  // aria-label são o que sobrou pra explicar o botão no hover/leitor de
  // tela).
  const nomeCamadas = I18n.t('project.layers_btn');
  raiz.innerHTML = '<button type="button" class="po-style-btn po-layers-btn" id="po-proj-layers-btn"'
    + ' title="' + nomeCamadas + '" aria-label="' + nomeCamadas + '">'
    + '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>'
    + '<span>' + nomeCamadas + '</span>'
    + '<i class="po-tb-dot" id="po-proj-layers-dot"></i>'
    + '<i class="po-style-caret">\u25be</i></button>'
    + '<div class="po-style-list po-layers-list" id="po-proj-layers-list"></div>';
  const btn = raiz.querySelector('#po-proj-layers-btn');
  const lista = raiz.querySelector('#po-proj-layers-list');
  attachFloatingDropdown(raiz, btn, lista);
}

// Reconstrói só a LISTA (checkboxes) — os papéis em uso podem ter mudado
// (módulo novo, cor trocada). Preserva marcado/desmarcado (projectHiddenLayers
// não é resetado aqui).
function refreshProjectLayersMenu() {
  const lista = document.getElementById('po-proj-layers-list');
  const btn = document.getElementById('po-proj-layers-btn');
  if (!lista) return;
  const idsEmUso = Array.from(collectProjectColorRoleIdsInUse());
  const linhas = idsEmUso
    .map((id) => (colorRolesCache || []).find((r) => r.id === id))
    .filter(Boolean)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .map((r) => ({ key: r.id, nome: r.name }));
  // Decoração/Paredes: FIXAS, sempre no fim, mesmo sem módulo de decoração
  // no projeto agora (pedido do Matt: "camadas que sao unicas" — não somem).
  linhas.push({ key: PROJECT_LAYER_DECOR, nome: I18n.t('project.layers_decoration') });
  linhas.push({ key: PROJECT_LAYER_WALLS, nome: I18n.t('project.layers_walls') });

  // Ícone de "olhinho" (02/09, pedido do Matt: "pode alinar isso e colocar
  // um olhinho mostrando visualizacao. so pra deixar mais bonito.") — o
  // checkbox continua sendo quem manda (funcionalidade igual), o olho é só
  // um reforço visual do estado: 1 SVG só com um traço de "riscado" por
  // cima (.po-layer-eye-slash) que a classe .oculto na linha mostra/esconde
  // via CSS, sem precisar trocar de ícone no JS.
  const olhoSvg = '<svg class="po-layer-eye" viewBox="0 0 24 24" width="15" height="15" fill="none" '
    + 'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.4"/>'
    + '<line class="po-layer-eye-slash" x1="4" y1="4" x2="20" y2="20"/></svg>';
  lista.innerHTML = linhas.map((l) => {
    const oculto = projectHiddenLayers.has(l.key);
    return '<label class="po-layers-item' + (oculto ? ' oculto' : '') + '">'
      + '<input type="checkbox" data-layer-key="' + l.key + '"' + (oculto ? '' : ' checked') + '>'
      + '<span>' + l.nome + '</span>'
      + olhoSvg
      + '</label>';
  }).join('');
  lista.querySelectorAll('input[data-layer-key]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const key = cb.dataset.layerKey;
      if (cb.checked) projectHiddenLayers.delete(key); else projectHiddenLayers.add(key);
      const linha = cb.closest('.po-layers-item');
      if (linha) linha.classList.toggle('oculto', !cb.checked);
      applyProjectLayerVisibility();
      if (btn) btn.classList.toggle('active', projectHiddenLayers.size > 0);
    });
  });
  if (btn) btn.classList.toggle('active', projectHiddenLayers.size > 0);

  // Botão "Ocultar selecionado" (2026-09-07, Matt: "em layers, se ocultar
  // um movel quero que ele fique rosa como os outros também") -- mesmo
  // tratamento visual do botão de Camadas logo acima: pinta de ativo
  // (rosa, via a regra genérica .po-tb-icon-card.active) sempre que
  // EXISTIR pelo menos um módulo escondido no projeto (slot.oculto), não
  // só no instante do clique -- por isso mora aqui, que já roda depois de
  // TODO render da vista (ver a chamada em portal-06c), inclusive ao
  // ABRIR um projeto salvo com módulo já oculto.
  const bOcultarBtn = document.getElementById('po-proj-tb-ocultar-btn');
  if (bOcultarBtn) {
    const algumOculto = (projectSlots || []).some((s) => s.oculto);
    bOcultarBtn.classList.toggle('active', algumOculto);
  }
}
montaMenuCamadas();

// ==========================================================================
// COTAS (02/09) — botão liga/desliga (só isso, sem opção — ver
// portal.html #po-proj-dims-btn). Quem desenha a linha 3D é
// buildProjectDimensionLines (viewer3d_composition.js, só quando
// dimensionsEnabled) e quem escreve o número flutuante é
// refreshProjectDimensionLabels (portal-06c) — aqui só o estado
// (projectDimensionsOn) e o remonte da cena pra ligar/desligar.
// ==========================================================================
(function attachProjectDimensionsToggle() {
  const btn = document.getElementById('po-proj-dims-btn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    projectDimensionsOn = !projectDimensionsOn;
    btn.classList.toggle('active', projectDimensionsOn);
    renderProjectCanvas();
  });
})();

// RÉGUA MANUAL (2026-09-07, novo recurso) — liga/desliga o modo (ver
// projectRulerModeOn/handleProjectRulerClick/refreshProjectRulerOverlay,
// portal-06c-projetos-canvas-3d-acoes.js) e limpa as medições feitas.
(function attachProjectRulerToggle() {
  const btn = document.getElementById('po-proj-ruler-btn');
  if (btn) {
    btn.addEventListener('click', () => setProjectRulerMode(!projectRulerModeOn));
  }
  const clearBtn = document.getElementById('po-proj-ruler-clear-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => clearProjectRulerMeasurements());
  }
})();

// ==========================================================================
// VISTA COM COTAS (2026-09-17, pedido do Matt: "ferramenta de vista com
// cota... seleciono a parede que eu quero ai posiciono a distancia da
// camera (corte) vista sempre frontal e paralela... deve pegar tudo que
// esta conectado a parede selecionada") — 1ª ENTREGA: isola a parede
// escolhida (esconde módulo de qualquer outra parede/ilha) e posiciona a
// câmera da Vista de Canto (frontal/topo/lateral esq./lateral dir., sempre
// em projeção paralela) com uma distância de corte ajustável. Camadas
// (montaMenuCamadas), Cotas de vão (po-proj-dims-btn) e o botão "Print"
// (savePhotorealRenderToProject, mesma galeria/proposta de sempre)
// CONTINUAM funcionando normalmente dentro deste modo — não duplicamos
// nada disso aqui. Cota de largura/altura POR MÓDULO e numeração (3º/4º
// pedido do Matt) ficam pra próxima etapa, combinado com ele.
// ==========================================================================
let projectDimViewActive = false;
let projectDimViewWallIndex = null;
let projectDimViewCutM = 3; // distância da câmera até a parede (m) — o "corte"
let projectDimViewDir = 'front'; // 'front' | 'top' | 'left' | 'right'

function projectDimViewWallGeo() {
  if (projectDimViewWallIndex == null) return null;
  return getProjectWallGeometry().find((w) => w.wallIndex === projectDimViewWallIndex) || null;
}

// Esconde qualquer módulo (Group com slotId — ver renderFreeformWalls/
// buildProjectAssemblies, viewer3d_composition.js) que NÃO seja da parede
// ativa, ilha incluída (wallIndex null nunca bate com um índice real).
// Roda DEPOIS de applyProjectLayerVisibility (mesmo hook, ver portal-06c) —
// só apaga (nunca reacende) então nunca briga com o que Camadas decidiu; e
// como a visibilidade de Group é hierárquica no three.js, um Group
// escondido aqui esconde as peças dele mesmo que Camadas tivesse deixado
// alguma peça marcada visível lá dentro. Ambiente (chão/parede/teto,
// legnoLayer==='paredes') não é tocado aqui — some só pelo botão Camadas,
// igual sempre foi.
function applyProjectDimViewIsolation() {
  const scene = projectEditScene();
  if (!scene) return;
  walkProjectSceneObjects(scene, (obj) => {
    if (!obj.userData) return false;
    if (obj.userData.legnoLayer === PROJECT_LAYER_WALLS) return true;
    if (obj.userData.slotId == null) return false;
    const isolando = projectDimViewActive && projectDimViewWallIndex != null;
    obj.visible = !isolando || obj.userData.wallIndex === projectDimViewWallIndex;
    return true; // não desce — Camadas já decidiu a visibilidade das peças lá dentro antes desta função rodar
  });
}

// Vetor de direção (mundo) pra ViewerProjectEdit.frameDirection, a partir da
// geometria da parede ativa (mesma wallGeo de applyRoomDoubleTap acima):
// 'front' = intoDir (mesmo vetor do duplo clique na parede — câmera de
// frente, sem inclinação), 'top' = de cima (quase a prumo, com uma pitada
// de Z pra não travar no polo do OrbitControls), 'left'/'right' = ao longo
// da parede (alongDir), pra ver a parede pela ponta (elevação lateral/de
// retorno).
function projectDimViewDirVector(wallGeo, dir) {
  if (!wallGeo) return null;
  if (dir === 'top') return { x: 0, y: 1, z: 0.001 };
  if (dir === 'left') return { x: -wallGeo.alongDirX, y: 0, z: -wallGeo.alongDirZ };
  if (dir === 'right') return { x: wallGeo.alongDirX, y: 0, z: wallGeo.alongDirZ };
  return { x: wallGeo.intoDirX, y: 0, z: wallGeo.intoDirZ };
}

// Reenquadra a câmera na parede/direção/distância atuais. distOverride =
// projectDimViewCutM é o "corte" que o Matt pediu — quanto menor, mais perto
// a câmera fica da parede (não é um clipping plane de verdade, é a mesma
// distância de câmera que frameDirection já usa em todo o resto do app).
function applyProjectDimViewFraming() {
  if (!projectDimViewActive || projectDimViewWallIndex == null) return;
  const wallGeo = projectDimViewWallGeo();
  if (!wallGeo || !ViewerProjectEdit || !ViewerProjectEdit.frameDirection) return;
  const midAlongM = wallGeo.widthM / 2;
  const target = {
    x: wallGeo.originX + wallGeo.alongDirX * midAlongM,
    y: (roomSettings.ceiling_mm / 1000) / 2,
    z: wallGeo.originZ + wallGeo.alongDirZ * midAlongM
  };
  const dirVec = projectDimViewDirVector(wallGeo, projectDimViewDir);
  if (!dirVec) return;
  ViewerProjectEdit.frameDirection(dirVec, target, Math.max(0.3, Number(projectDimViewCutM) || 3));
}

// Botão+painel (mesmo padrão de montaMenuCamadas/attachFloatingDropdown,
// acima) — lista de paredes, distância de corte e as 4 direções.
// Cria (uma vez só) a janela modal da Vista com Cotas, centralizada na tela
// — pedido do Matt, 18/09: "quero uma janela nova bem no meio da tela que
// eu possa abrir e fechar depois de configurar" (o painel flutuante antigo,
// preso embaixo do botão da barra, ficava pequeno demais e cortado). Fecha
// só pelo X, pelo fundo escurecido, ou por Esc — NUNCA sozinha a qualquer
// clique (era esse o comportamento ruim do painel antigo).
function ensureProjectDimViewModal() {
  if (document.getElementById('po-proj-dimview-modal')) return;
  const modal = document.createElement('div');
  modal.id = 'po-proj-dimview-modal';
  modal.className = 'po-dimview-modal';
  modal.innerHTML = '<div class="po-dimview-modal-backdrop" id="po-proj-dimview-modal-backdrop"></div>'
    + '<div class="po-dimview-modal-card" id="po-proj-dimview-modal-card">'
    + '<div class="po-dimview-modal-head" id="po-proj-dimview-modal-head">'
    + '<span class="po-dimview-modal-title">' + I18n.t('project.dimview_btn') + '</span>'
    + '<button type="button" class="po-dimview-modal-close" id="po-proj-dimview-modal-close" aria-label="' + I18n.t('project.dimview_close') + '">×</button>'
    + '</div>'
    + '<div class="po-dimview-modal-body" id="po-proj-dimview-list"></div>'
    + '</div>';
  document.body.appendChild(modal);
  const fechar = () => modal.classList.remove('aberto');
  document.getElementById('po-proj-dimview-modal-backdrop').addEventListener('click', fechar);
  document.getElementById('po-proj-dimview-modal-close').addEventListener('click', fechar);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });

  // ARRASTAR a janela pelo cabeçalho — pedido do Matt, 19/09: "quero poder
  // movimentar essa janela arrastanco la em cima pros lados, pra eu
  // visualizar a tela como esta" (quer poder ver o 3D atrás enquanto
  // configura). No primeiro arraste tira o card da centralização automática
  // (flex do .po-dimview-modal) fixando a posição atual em left/top px —
  // dali em diante só soma o delta do ponteiro. Clampado pra sempre sobrar
  // um pedaço do cabeçalho visível (não dá pra "perder" a janela pra fora
  // da tela). Fica ligado direto no <head> aqui em ensureProjectDimViewModal
  // (roda 1x só) pra sobreviver aos refreshProjectDimViewMenu() que
  // reconstroem só o body de dentro.
  const card = document.getElementById('po-proj-dimview-modal-card');
  const head = document.getElementById('po-proj-dimview-modal-head');
  if (card && head) {
    head.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('#po-proj-dimview-modal-close')) return;
      ev.preventDefault();
      const rect = card.getBoundingClientRect();
      card.style.position = 'fixed';
      card.style.margin = '0';
      card.style.left = rect.left + 'px';
      card.style.top = rect.top + 'px';
      const startX = ev.clientX, startY = ev.clientY;
      const origLeft = rect.left, origTop = rect.top;
      head.classList.add('arrastando');
      const onMove = (mv) => {
        const w = card.offsetWidth;
        let left = origLeft + (mv.clientX - startX);
        let top = origTop + (mv.clientY - startY);
        left = Math.min(Math.max(left, 60 - w), window.innerWidth - 60);
        top = Math.min(Math.max(top, 0), window.innerHeight - 40);
        card.style.left = left + 'px';
        card.style.top = top + 'px';
      };
      const onUp = () => {
        head.classList.remove('arrastando');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }
}

// Botão da barra — só abre/fecha a janela modal (a montagem do CONTEÚDO é
// refreshProjectDimViewMenu, chamada toda vez que abre).
function montaMenuDimView() {
  const raiz = document.getElementById('po-proj-dimview-menu');
  if (!raiz) return;
  const nome = I18n.t('project.dimview_btn');
  raiz.innerHTML = '<button type="button" class="po-style-btn po-dimview-btn" id="po-proj-dimview-btn"'
    + ' title="' + I18n.t('project.dimview_title') + '" aria-label="' + nome + '">'
    + '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<rect x="3" y="5" width="18" height="12" rx="1"/><path d="M3 20h18M7 17v2M12 17v2M17 17v2"/>'
    + '</svg>'
    + '<span>' + nome + '</span>'
    + '<i class="po-tb-dot" id="po-proj-dimview-dot"></i>'
    + '</button>';
  ensureProjectDimViewModal();
  const btn = raiz.querySelector('#po-proj-dimview-btn');
  if (btn) {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const modal = document.getElementById('po-proj-dimview-modal');
      if (!modal) return;
      modal.classList.toggle('aberto');
      if (modal.classList.contains('aberto')) refreshProjectDimViewMenu();
    });
  }
  refreshProjectDimViewMenu();
}

// ---------- COTAS DOS MÓDULOS + NUMERAÇÃO (2026-09-18, pedido do Matt:
// "quero botao de fazer cotas, ou refazer cotas" + "nao encontrei botao de
// tirar e salvar a foto com as cotas") ----------
// Diferente da Cota de vão (po-proj-dims-btn, distância ENTRE módulos
// vizinhos) e da Régua manual: aqui é a cota de CADA MÓDULO da parede
// isolada — largura embaixo (segmentada nos limites de cada um) + altura do
// lado + numeração centralizada — do jeito que a Proposta em PDF já desenha
// (ver proposalDrawElevation/proposalDimSegmentH/V/proposalNumberBadge,
// portal-10-proposta.js). A DIFERENÇA CRÍTICA pro PDF: aqui é geometria 3D
// DE VERDADE (Sprite com texto desenhado num canvas 2D), não <span> HTML por
// cima da tela como refreshProjectDimensionLabels — precisa disso porque o
// botão "Salvar imagem" abaixo lê o canvas WebGL puro (mesmo
// ViewerProjectEdit.snapshot() do Print), e um <span> HTML nunca aparece
// nesse toDataURL().
let projectDimViewCotasGroup = null;
const PROJECT_DIMVIEW_CUT_MIN = 0.3;
const PROJECT_DIMVIEW_CUT_MAX = 5;

// ZOOM da planta baixa (scroll do mouse) — pedido do Matt, 19/09: "quero
// pdoer dar zoon nessa tela. com scroll mesmo". zoom=1 é o enquadramento
// cheio (mesmo de antes); panX/panY (em unidades do viewBox, 0..VB) seguem
// o ponto sob o cursor durante o zoom pra não "pular". Variáveis no nível
// do módulo (não dentro da função) pra sobreviver aos refreshProjectDimViewMenu()
// que só reconstroem o innerHTML da lista, não o estado.
let projectDimViewPlanZoom = 1;
let projectDimViewPlanPanX = 0;
let projectDimViewPlanPanY = 0;
const PROJECT_DIMVIEW_PLAN_ZOOM_MIN = 1;
const PROJECT_DIMVIEW_PLAN_ZOOM_MAX = 8;

function clearProjectDimViewCotas() {
  if (!projectDimViewCotasGroup) return;
  const scene = projectEditScene();
  if (scene) scene.remove(projectDimViewCotasGroup);
  projectDimViewCotasGroup.traverse((o) => {
    if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    if (o.geometry) o.geometry.dispose();
  });
  projectDimViewCotasGroup = null;
}

// Largura (mundo, metros) que makeProjectDimTextSprite abaixo vai dar pro
// texto, SEM criar o Sprite de verdade — usado só pra decidir em que
// fileira cada rótulo de largura cabe (buildProjectDimViewCotas), mesmo
// espírito de doc.getTextWidth no proposalDimAssignRows do PDF. Precisa
// espelhar EXATAMENTE o mesmo font/padding de makeProjectDimTextSprite
// (fonte 40px, +20px de largura/+16px de altura de respiro), senão a conta
// de quem cabe do lado de quem fica errada.
let __projectDimMeasureCtx = null;
function measureProjectDimLabelWidthM(text, worldHeightM) {
  if (!__projectDimMeasureCtx) __projectDimMeasureCtx = document.createElement('canvas').getContext('2d');
  __projectDimMeasureCtx.font = 'bold 40px Arial';
  const textW = Math.max(10, __projectDimMeasureCtx.measureText(text).width);
  const canvasW = Math.ceil(textW + 20);
  const canvasH = 40 + 16;
  return (worldHeightM || 0.08) * (canvasW / canvasH);
}

// Sprite de texto (número da cota) — supersample simples num canvas 2D,
// vira textura. worldHeightM = altura do texto no mundo 3D (metros).
function makeProjectDimTextSprite(text, worldHeightM) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const fontPx = 40;
  ctx.font = 'bold ' + fontPx + 'px Arial';
  const textW = Math.max(10, ctx.measureText(text).width);
  canvas.width = Math.ceil(textW + 20);
  canvas.height = fontPx + 16;
  ctx.font = 'bold ' + fontPx + 'px Arial';
  ctx.fillStyle = 'rgba(255,255,255,1)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 10, canvas.height / 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true });
  const spr = new THREE.Sprite(mat);
  const h = worldHeightM || 0.08;
  spr.scale.set(h * (canvas.width / canvas.height), h, 1);
  spr.renderOrder = 999;
  return spr;
}

// Selo numerado (número do módulo) — mesma ideia do proposalNumberBadge do
// PDF, só que como Sprite 3D. Número = índice em projectSlots (mesma ordem
// que vira o número oficial quando o projeto é enviado como pedido —
// combinado com o Matt).
function makeProjectDimNumberBadge(num, worldSizeM) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
  ctx.fillStyle = '#e6007e';
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 60px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), size / 2, size / 2 + 3);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true });
  const spr = new THREE.Sprite(mat);
  const s = worldSizeM || 0.14;
  spr.scale.set(s, s, 1);
  spr.renderOrder = 1000;
  return spr;
}

function buildProjectDimViewCotas() {
  clearProjectDimViewCotas();
  if (!projectDimViewActive || projectDimViewWallIndex == null) return;
  const wallGeo = projectDimViewWallGeo();
  const scene = projectEditScene();
  if (!wallGeo || !scene || typeof THREE === 'undefined') return;
  const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
  const wallItems = (projectSlots || [])
    .map((slot, i) => ({ slot, num: i + 1 }))
    .filter((e) => Number(e.slot.wall_index || 0) === projectDimViewWallIndex && typeof isFloorSlot === 'function' && !isFloorSlot(e.slot));
  if (!wallItems.length) return;

  const group = new THREE.Group();
  group.userData.legnoLayer = 'cotas-modulo';
  const lineMat = new THREE.LineBasicMaterial({ color: 0x2b6cb0 });
  const wp = (alongM, y) => new THREE.Vector3(
    wallGeo.originX + wallGeo.alongDirX * alongM,
    y,
    wallGeo.originZ + wallGeo.alongDirZ * alongM
  );
  const addLine = (p1, p2) => group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), lineMat));
  const TICK = 0.05;

  // uma fileira já aberta se o rótulo anterior dela já "acabou" antes do
  // próximo começar, senão abre fileira nova). Pedido do Matt, 19/09 (2ª
  // rodada): "os modulos aereos as medidas pra cima da imagem, voce
  // continuou jogando pra baixo. copia as cotas como no exemplo" — então
  // antes de gerar as cotas os módulos são separados em "níveis" por altura
  // do chão (floor_height_mm); níveis na metade de cima da parede formam o
  // grupo "superior" (barra de cota ACIMA do topo desses módulos, fileiras
  // extras empilhando pra CIMA) e os da metade de baixo formam o grupo
  // "inferior" (barra rente ao chão, fileiras extras empilhando pra BAIXO,
  // como antes). Com um só nível (sem módulos aéreos), tudo cai no grupo
  // inferior — igual era antes.
  const LEVEL_GAP_M = 0.12;
  const levelsRaw = wallItems
    .map((e) => ({
      e,
      yBottom: Number(e.slot.floor_height_mm || 0) / 1000,
      yTop: Number(e.slot.floor_height_mm || 0) / 1000 + Number(e.slot.height_mm || 0) / 1000,
    }))
    .sort((a, b) => a.yBottom - b.yBottom);
  const levels = [];
  levelsRaw.forEach((it) => {
    const lvl = levels.find((l) => it.yBottom <= l.yBottom + LEVEL_GAP_M);
    if (lvl) {
      lvl.items.push(it.e);
      lvl.yBottom = Math.min(lvl.yBottom, it.yBottom);
      lvl.yTop = Math.max(lvl.yTop, it.yTop);
    } else {
      levels.push({ yBottom: it.yBottom, yTop: it.yTop, items: [it.e] });
    }
  });
  levels.sort((a, b) => a.yBottom - b.yBottom);
  const upperSet = new Set();
  if (levels.length > 1) {
    const overallMin = levels[0].yBottom;
    const overallMax = levels[levels.length - 1].yTop;
    const mid = (overallMin + overallMax) / 2;
    let upperLevels = levels.filter((l) => (l.yBottom + l.yTop) / 2 >= mid);
    if (!upperLevels.length || upperLevels.length === levels.length) {
      // fallback: divide os níveis ao meio pelo índice (garante os dois grupos)
      const cut = Math.ceil(levels.length / 2);
      upperLevels = levels.slice(cut);
    }
    upperLevels.forEach((l) => l.items.forEach((slot) => upperSet.add(slot)));
  }

  const buildWidthGroup = (items, isUpper) => {
    if (!items.length) return;
    const bounds = Array.from(new Set(items.flatMap((e) => {
      const x0 = Number(e.slot.x_mm || 0) / 1000;
      return [x0, x0 + Number(e.slot.width_mm || 0) / 1000];
    }))).sort((a, b) => a - b);
    const barY = isUpper
      ? Math.max(...items.map((e) => Number(e.slot.floor_height_mm || 0) / 1000 + Number(e.slot.height_mm || 0) / 1000)) + 0.06
      : -0.06;
    bounds.forEach((b) => {
      const p = wp(b, barY);
      addLine(p.clone().add(new THREE.Vector3(0, -TICK / 2, 0)), p.clone().add(new THREE.Vector3(0, TICK / 2, 0)));
    });
    const segs = [];
    for (let i = 0; i < bounds.length - 1; i++) {
      addLine(wp(bounds[i], barY), wp(bounds[i + 1], barY));
      const mm = Math.round((bounds[i + 1] - bounds[i]) * 1000);
      if (mm <= 0) continue;
      const text = formatDimensionNumber(mm, unit) + unitAbbrev(unit);
      const labelWM = measureProjectDimLabelWidthM(text, 0.07);
      const mid = (bounds[i] + bounds[i + 1]) / 2;
      const margin = 0.015; // respiro entre rótulos vizinhos na mesma fileira
      segs.push({ text, mid, labelL: mid - labelWM / 2 - margin, labelR: mid + labelWM / 2 + margin });
    }
    const rows = [];
    segs.forEach((seg) => {
      const row = rows.find((r) => seg.labelL >= r[r.length - 1].labelR);
      if (row) row.push(seg); else rows.push([seg]);
    });
    const STEP_M = 0.1;
    rows.forEach((row, ri) => {
      const rowY = isUpper ? barY + 0.09 + ri * STEP_M : barY - 0.09 - ri * STEP_M;
      row.forEach((seg) => {
        if (ri > 0) addLine(wp(seg.mid, barY), wp(seg.mid, isUpper ? rowY - 0.03 : rowY + 0.03)); // puxador até a fileira extra
        const label = makeProjectDimTextSprite(seg.text, 0.07);
        label.position.copy(wp(seg.mid, rowY));
        group.add(label);
      });
    });
  };
  const lowerItems = wallItems.filter((e) => !upperSet.has(e));
  const upperItems = wallItems.filter((e) => upperSet.has(e));
  buildWidthGroup(lowerItems, false);
  buildWidthGroup(upperItems, true);

  // ALTURA (por módulo, do lado direito) + NUMERAÇÃO (centralizada) — mesmo
  // módulo, duas cotas diferentes.
  wallItems.forEach((e) => {
    const x0 = Number(e.slot.x_mm || 0) / 1000;
    const w = Number(e.slot.width_mm || 0) / 1000;
    const yBottom = Number(e.slot.floor_height_mm || 0) / 1000;
    const yTop = yBottom + Number(e.slot.height_mm || 0) / 1000;
    const along = x0 + w + 0.06;
    const p1 = wp(along, yBottom);
    const p2 = wp(along, yTop);
    addLine(p1, p2);
    const tickDir = new THREE.Vector3(wallGeo.intoDirX, 0, wallGeo.intoDirZ).multiplyScalar(TICK / 2);
    addLine(p1.clone().sub(tickDir), p1.clone().add(tickDir));
    addLine(p2.clone().sub(tickDir), p2.clone().add(tickDir));
    const mm = Math.round((yTop - yBottom) * 1000);
    const label = makeProjectDimTextSprite(formatDimensionNumber(mm, unit) + unitAbbrev(unit), 0.06);
    label.position.copy(wp(along + 0.09, (yBottom + yTop) / 2));
    group.add(label);

    // SEM selo de número pra módulo de DECORAÇÃO (is_decoration) — pedido
    // do Matt, 19/09: "nao quero que eles entrem com numeracao. nao sao
    // produzidos nem comprados... pode eliminar essa numeracao das
    // indicacoes" (mesma bandeira que já tira decoração de preço/volume-peso/
    // furação/composição por IA em outros lugares do portal — aqui só evita
    // desenhar o selo, sem mexer na numeração dos módulos de verdade).
    if (!(e.slot.module && e.slot.module.is_decoration)) {
      const badge = makeProjectDimNumberBadge(e.num, 0.12);
      badge.position.copy(wp(x0 + w / 2, (yBottom + yTop) / 2));
      group.add(badge);
    }
  });

  scene.add(group);
  projectDimViewCotasGroup = group;
}

// "Salvar imagem" (2026-09-18) — Matt: "nao encontrei botao de tirar e
// salvar a foto com as cotas" — o botão "Print" já existia (topo da barra,
// grupo Render) e faz exatamente isto (ViewerProjectEdit.snapshot() +
// savePhotorealRenderToProject, mesma galeria/Proposta de sempre), só que
// escondido longe do painel desta ferramenta — este botão aqui é um atalho
// pro MESMO fluxo, só que óbvio dentro da Vista com Cotas.
async function projectDimViewSaveImage(btnEl) {
  if (!ViewerProjectEdit || typeof ViewerProjectEdit.snapshot !== 'function') return;
  const dataUrl = ViewerProjectEdit.snapshot();
  if (!dataUrl) { alert(I18n.t('project.print_view_no_scene')); return; }
  if (btnEl) btnEl.disabled = true;
  try {
    await savePhotorealRenderToProject(dataUrl);
  } catch (e) {
    alert((e && e.message) || String(e));
  } finally {
    if (btnEl) btnEl.disabled = false;
  }
}

// Ponto do cursor (tela) convertido pra coordenada LOCAL do SVG da planta —
// usa a matriz de tela de verdade (getScreenCTM) em vez de contas manuais
// de bounding box, então continua certo mesmo com o SVG escalado/CSS
// diferente do viewBox.
function projectDimViewSvgPoint(svg, clientX, clientY) {
  const pt = svg.createSVGPoint();
  pt.x = clientX; pt.y = clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const p = pt.matrixTransform(ctm.inverse());
  return { x: p.x, y: p.y };
}

// Geometria da PLANTA BAIXA completa (todas as paredes + módulos de cada
// uma), com a transformação mundo(metros) -> SVG já pronta — pedido do
// Matt, 18/09: "quero um layout com as paredes e moveis mostrando nessa
// tela. uma vista completa de cima". Recalculada toda vez que o painel
// reabre/redesenha (é barato: só soma/multiplica, não toca no three.js).
function projectDimViewPlanGeometry() {
  const walls = getProjectWallGeometry();
  if (!walls.length) return null;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  walls.forEach((w) => {
    const x1 = w.originX + w.alongDirX * w.widthM;
    const z1 = w.originZ + w.alongDirZ * w.widthM;
    minX = Math.min(minX, w.originX, x1); maxX = Math.max(maxX, w.originX, x1);
    minZ = Math.min(minZ, w.originZ, z1); maxZ = Math.max(maxZ, w.originZ, z1);
  });
  // Margem >= distância MÁXIMA de corte, pra alça de câmera arrastada até o
  // fim nunca sair da área visível do mini-mapa.
  const PAD = PROJECT_DIMVIEW_CUT_MAX + 0.6;
  minX -= PAD; maxX += PAD; minZ -= PAD; maxZ += PAD;
  const spanX = Math.max(0.5, maxX - minX), spanZ = Math.max(0.5, maxZ - minZ);
  const VB = 320;
  const scale = VB / Math.max(spanX, spanZ);
  const offX = (VB - spanX * scale) / 2;
  const offZ = (VB - spanZ * scale) / 2;
  const toSvg = (x, z) => ({ x: offX + (x - minX) * scale, y: offZ + (z - minZ) * scale });
  const wallItemsByIndex = {};
  (projectSlots || []).forEach((slot) => {
    if (typeof isFloorSlot === 'function' && isFloorSlot(slot)) return; // ilha não pertence a nenhuma parede, não desenha aqui
    const wi = Number(slot.wall_index || 0);
    (wallItemsByIndex[wi] || (wallItemsByIndex[wi] = [])).push(slot);
  });
  return { walls, toSvg, scale, wallItemsByIndex, VB };
}

// Desenha o SVG da planta: móveis (retângulos, embaixo), paredes (linhas
// clicáveis, cada uma com seu número — pedido do Matt: "as paredes devem
// estar descritas na planta baixa para saber qual esta clicando") e, se
// alguma estiver ativa, a alça de câmera arrastável (linha + bolinha) saindo
// dela pra dentro do ambiente.
function renderProjectDimViewPlanSvg(plan) {
  if (!plan) return '<div class="po-dimview-plan-empty">' + I18n.t('project.dimview_no_walls') + '</div>';
  const { walls, toSvg, wallItemsByIndex, VB } = plan;
  const vbSize = VB / projectDimViewPlanZoom;
  const vbX = (VB - vbSize) / 2 + projectDimViewPlanPanX;
  const vbY = (VB - vbSize) / 2 + projectDimViewPlanPanY;
  let svg = '<svg class="po-dimview-plan-svg" id="po-proj-dimview-plan-svg" viewBox="'
    + vbX.toFixed(1) + ' ' + vbY.toFixed(1) + ' ' + vbSize.toFixed(1) + ' ' + vbSize.toFixed(1) + '" width="100%" height="300">';
  walls.forEach((w) => {
    (wallItemsByIndex[w.wallIndex] || []).forEach((slot) => {
      const x0 = Number(slot.x_mm || 0) / 1000;
      const width = Number(slot.width_mm || 0) / 1000;
      const depth = Math.max(0.05, Number(slot.depth_mm || 500) / 1000);
      const recuo = projectSlotWallStandoffMm(slot) / 1000; // na frente de painel de parede
      const a = { x: w.originX + w.alongDirX * x0 + w.intoDirX * recuo, z: w.originZ + w.alongDirZ * x0 + w.intoDirZ * recuo };
      const b = { x: w.originX + w.alongDirX * (x0 + width) + w.intoDirX * recuo, z: w.originZ + w.alongDirZ * (x0 + width) + w.intoDirZ * recuo };
      const c = { x: b.x + w.intoDirX * depth, z: b.z + w.intoDirZ * depth };
      const d = { x: a.x + w.intoDirX * depth, z: a.z + w.intoDirZ * depth };
      const pts = [a, b, c, d].map((p) => toSvg(p.x, p.z)).map((p) => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
      svg += '<polygon points="' + pts + '" class="po-dimview-mod-rect"/>';
    });
  });
  walls.forEach((w) => {
    const p0 = toSvg(w.originX, w.originZ);
    const p1 = toSvg(w.originX + w.alongDirX * w.widthM, w.originZ + w.alongDirZ * w.widthM);
    const ativo = projectDimViewActive && projectDimViewWallIndex === w.wallIndex;
    // rótulo do lado de FORA da parede (sentido oposto ao intoDir, que
    // aponta pra dentro do ambiente) — não fica em cima dos móveis.
    const lbl = toSvg(
      w.originX + w.alongDirX * (w.widthM / 2) - w.intoDirX * 0.32,
      w.originZ + w.alongDirZ * (w.widthM / 2) - w.intoDirZ * 0.32
    );
    svg += '<line x1="' + p0.x.toFixed(1) + '" y1="' + p0.y.toFixed(1) + '" x2="' + p1.x.toFixed(1) + '" y2="' + p1.y.toFixed(1) + '"'
      + ' class="po-dimview-wall-line' + (ativo ? ' ativo' : '') + '" data-dimview-plan-wall="' + w.wallIndex + '"/>';
    svg += '<circle cx="' + lbl.x.toFixed(1) + '" cy="' + lbl.y.toFixed(1) + '" r="9"'
      + ' class="po-dimview-wall-badge' + (ativo ? ' ativo' : '') + '" data-dimview-plan-wall="' + w.wallIndex + '"/>';
    svg += '<text x="' + lbl.x.toFixed(1) + '" y="' + lbl.y.toFixed(1) + '"'
      + ' class="po-dimview-wall-badge-text' + (ativo ? ' ativo' : '') + '" data-dimview-plan-wall="' + w.wallIndex + '">' + (w.wallIndex + 1) + '</text>';
  });
  if (projectDimViewActive && projectDimViewWallIndex != null) {
    const w = walls.find((ww) => ww.wallIndex === projectDimViewWallIndex);
    if (w) {
      const mid = { x: w.originX + w.alongDirX * (w.widthM / 2), z: w.originZ + w.alongDirZ * (w.widthM / 2) };
      const cam = { x: mid.x + w.intoDirX * projectDimViewCutM, z: mid.z + w.intoDirZ * projectDimViewCutM };
      const p0 = toSvg(mid.x, mid.z);
      const p1 = toSvg(cam.x, cam.z);
      svg += '<line x1="' + p0.x.toFixed(1) + '" y1="' + p0.y.toFixed(1) + '" x2="' + p1.x.toFixed(1) + '" y2="' + p1.y.toFixed(1) + '"'
        + ' id="po-proj-dimview-camline" class="po-dimview-camline"/>';
      svg += '<circle cx="' + p1.x.toFixed(1) + '" cy="' + p1.y.toFixed(1) + '" r="9" id="po-proj-dimview-camdot" class="po-dimview-camdot"/>';
    }
  }
  svg += '</svg>';
  return svg;
}

function refreshProjectDimViewMenu() {
  const lista = document.getElementById('po-proj-dimview-list');
  const btn = document.getElementById('po-proj-dimview-btn');
  if (!lista) return;
  const plan = projectDimViewPlanGeometry();
  const walls = plan ? plan.walls : [];
  const wallBtns = walls.map((w) => {
    const ativo = projectDimViewActive && projectDimViewWallIndex === w.wallIndex;
    return '<button type="button" class="po-dimview-chip' + (ativo ? ' ativo' : '') + '" data-dimview-wall="' + w.wallIndex + '">'
      + I18n.t('project.dimview_wall', { n: w.wallIndex + 1 }) + '</button>';
  }).join('');
  const dirs = [['front', 'project.view_front_btn'], ['top', 'project.view_top_btn'], ['left', 'project.dimview_left'], ['right', 'project.dimview_right']];
  const dirBtns = dirs.map(([d, key]) => {
    const ativo = projectDimViewDir === d;
    const disabled = projectDimViewActive ? '' : ' disabled';
    return '<button type="button" class="po-dimview-chip' + (ativo ? ' ativo' : '') + '" data-dimview-dir="' + d + '"' + disabled + '>' + I18n.t(key) + '</button>';
  }).join('');
  lista.innerHTML = ''
    + '<div class="po-dimview-section"><span class="po-dimview-label">' + I18n.t('project.dimview_wall_label') + '</span>'
    + '<div class="po-dimview-row">' + wallBtns + '</div></div>'
    + '<div class="po-dimview-section"><span class="po-dimview-label">' + I18n.t('project.dimview_cut_label') + '</span>'
    + '<div class="po-dimview-plan-wrap">' + renderProjectDimViewPlanSvg(plan) + '</div>'
    + '<div class="po-dimview-row"><span id="po-proj-dimview-cut-value">' + Number(projectDimViewCutM).toFixed(1) + ' m</span></div>'
    + '</div>'
    + '<div class="po-dimview-section"><span class="po-dimview-label">' + I18n.t('project.dimview_dir_label') + '</span>'
    + '<div class="po-dimview-row">' + dirBtns + '</div></div>'
    + '<div class="po-dimview-section"><span class="po-dimview-label">' + I18n.t('project.dimview_cotas_label') + '</span>'
    + '<div class="po-dimview-row">'
    + '<button type="button" class="po-dimview-chip" id="po-proj-dimview-cotas-btn"' + (projectDimViewActive ? '' : ' disabled') + '>'
    + I18n.t(projectDimViewCotasGroup ? 'project.dimview_cotas_btn_redo' : 'project.dimview_cotas_btn_generate') + '</button>'
    + '<button type="button" class="po-dimview-chip po-dimview-save-chip" id="po-proj-dimview-save-btn" title="' + I18n.t('project.dimview_save_title') + '"' + (projectDimViewActive ? '' : ' disabled') + '>'
    + I18n.t('project.dimview_save_btn') + '</button>'
    + '</div></div>'
    + (projectDimViewActive ? '<button type="button" class="po-dimview-exit-btn" id="po-proj-dimview-exit">' + I18n.t('project.dimview_exit') + '</button>' : '');

  const selectWall = (idx) => {
    projectDimViewWallIndex = idx;
    projectDimViewActive = true;
    projectDimViewDir = 'front';
    clearProjectDimViewCotas();
    aplicaProjecaoCamera('paralela');
    applyProjectDimViewIsolation();
    applyProjectDimViewFraming();
    refreshProjectDimViewMenu();
  };
  lista.querySelectorAll('[data-dimview-wall]').forEach((b) => {
    b.addEventListener('click', () => selectWall(Number(b.dataset.dimviewWall)));
  });
  // Clicar direto na parede (linha ou selo numerado) DENTRO da planta faz o
  // mesmo que o chip — pedido do Matt: poder escolher a parede olhando o
  // desenho, não só a lista de botões.
  lista.querySelectorAll('[data-dimview-plan-wall]').forEach((el) => {
    el.addEventListener('click', () => selectWall(Number(el.dataset.dimviewPlanWall)));
  });

  lista.querySelectorAll('[data-dimview-dir]').forEach((b) => {
    b.addEventListener('click', () => {
      if (!projectDimViewActive) return;
      projectDimViewDir = b.dataset.dimviewDir;
      applyProjectDimViewFraming();
      refreshProjectDimViewMenu();
    });
  });

  // ARRASTAR a alça de câmera na planta — pedido do Matt, 18/09: "pra eu
  // poder posicoonar a camera arrastando a linha nao com esse + e -".
  // Atualiza SÓ os atributos da linha/bolinha/texto durante o arraste (não
  // reconstrói o innerHTML inteiro) pra não perder o ponteiro no meio do
  // gesto; um refreshProjectDimViewMenu() só roda de novo no próximo evento
  // que precisar (mudar parede/direção/etc.), não a cada pointermove.
  const camDot = lista.querySelector('#po-proj-dimview-camdot');
  if (camDot && plan && projectDimViewActive && projectDimViewWallIndex != null) {
    const svgEl = lista.querySelector('#po-proj-dimview-plan-svg');
    const w = plan.walls.find((ww) => ww.wallIndex === projectDimViewWallIndex);
    camDot.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      if (!svgEl || !w) return;
      const mid = { x: w.originX + w.alongDirX * (w.widthM / 2), z: w.originZ + w.alongDirZ * (w.widthM / 2) };
      const midSvg = plan.toSvg(mid.x, mid.z);
      const dirSvg = { x: w.intoDirX * plan.scale, y: w.intoDirZ * plan.scale };
      const dirLen = Math.hypot(dirSvg.x, dirSvg.y) || 1;
      const onMove = (mv) => {
        const p = projectDimViewSvgPoint(svgEl, mv.clientX, mv.clientY);
        const rel = { x: p.x - midSvg.x, y: p.y - midSvg.y };
        const alongSvg = (rel.x * dirSvg.x + rel.y * dirSvg.y) / dirLen;
        const meters = alongSvg / plan.scale;
        projectDimViewCutM = Math.min(PROJECT_DIMVIEW_CUT_MAX, Math.max(PROJECT_DIMVIEW_CUT_MIN, meters));
        applyProjectDimViewFraming();
        const p1 = plan.toSvg(mid.x + w.intoDirX * projectDimViewCutM, mid.z + w.intoDirZ * projectDimViewCutM);
        const line = document.getElementById('po-proj-dimview-camline');
        const dot = document.getElementById('po-proj-dimview-camdot');
        if (line) { line.setAttribute('x2', p1.x.toFixed(1)); line.setAttribute('y2', p1.y.toFixed(1)); }
        if (dot) { dot.setAttribute('cx', p1.x.toFixed(1)); dot.setAttribute('cy', p1.y.toFixed(1)); }
        const readout = document.getElementById('po-proj-dimview-cut-value');
        if (readout) readout.textContent = projectDimViewCutM.toFixed(1) + ' m';
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  // ZOOM da planta com a RODINHA do mouse — pedido do Matt, 19/09: "quero
  // pdoer dar zoon nessa tela. com scroll mesmo". Mantém o ponto que está
  // sob o cursor fixo na tela enquanto o zoom muda (não recentraliza),
  // atualizando só o atributo viewBox do próprio SVG (sem refresh/rebuild)
  // pra ficar suave rolando contínuo. preventDefault() também evita que a
  // rolagem "vaze" pro scroll da janela modal atrás da planta.
  const planSvgEl = lista.querySelector('#po-proj-dimview-plan-svg');
  if (planSvgEl && plan) {
    planSvgEl.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const VB = plan.VB;
      const oldZoom = projectDimViewPlanZoom;
      const factor = ev.deltaY < 0 ? 1.15 : 1 / 1.15;
      const newZoom = Math.min(PROJECT_DIMVIEW_PLAN_ZOOM_MAX, Math.max(PROJECT_DIMVIEW_PLAN_ZOOM_MIN, oldZoom * factor));
      if (newZoom === oldZoom) return;
      const oldVbSize = VB / oldZoom;
      const oldVbX = (VB - oldVbSize) / 2 + projectDimViewPlanPanX;
      const oldVbY = (VB - oldVbSize) / 2 + projectDimViewPlanPanY;
      const p = projectDimViewSvgPoint(planSvgEl, ev.clientX, ev.clientY);
      const fx = (p.x - oldVbX) / oldVbSize;
      const fy = (p.y - oldVbY) / oldVbSize;
      const newVbSize = VB / newZoom;
      let newVbX = p.x - fx * newVbSize;
      let newVbY = p.y - fy * newVbSize;
      // não deixa a planta "fugir" de vez da área útil quando dá zoom bem
      // perto de uma quina e depois volta a diminuir o zoom
      const minVb = -VB * 0.5, maxVb = VB * 1.5;
      newVbX = Math.min(Math.max(newVbX, minVb), maxVb - newVbSize);
      newVbY = Math.min(Math.max(newVbY, minVb), maxVb - newVbSize);
      projectDimViewPlanZoom = newZoom;
      projectDimViewPlanPanX = newVbX - (VB - newVbSize) / 2;
      projectDimViewPlanPanY = newVbY - (VB - newVbSize) / 2;
      planSvgEl.setAttribute('viewBox', newVbX.toFixed(1) + ' ' + newVbY.toFixed(1) + ' ' + newVbSize.toFixed(1) + ' ' + newVbSize.toFixed(1));
    }, { passive: false });
  }

  const cotasBtn = lista.querySelector('#po-proj-dimview-cotas-btn');
  if (cotasBtn) cotasBtn.addEventListener('click', () => {
    buildProjectDimViewCotas();
    refreshProjectDimViewMenu();
  });
  const saveBtn = lista.querySelector('#po-proj-dimview-save-btn');
  if (saveBtn) saveBtn.addEventListener('click', () => projectDimViewSaveImage(saveBtn));
  const exitBtn = lista.querySelector('#po-proj-dimview-exit');
  if (exitBtn) {
    exitBtn.addEventListener('click', () => {
      projectDimViewActive = false;
      projectDimViewWallIndex = null;
      clearProjectDimViewCotas();
      applyProjectDimViewIsolation();
      refreshProjectDimViewMenu();
      const modal = document.getElementById('po-proj-dimview-modal');
      if (modal) modal.classList.remove('aberto');
    });
  }
  if (btn) btn.classList.toggle('active', projectDimViewActive);
}
montaMenuDimView();
// ---------- PROJETOS SALVOS (migration 056) ----------
// Mesmo espírito de "Composições favoritas" (ver bloco perto de
// saveCompositionFavorite acima), mas numa tabela própria (user_projects) —
// projectSlots tem formato diferente (x_mm/z_order livres, sem stack_on_id)
// + existe um dado a mais que a Composição não tem (wall_width_mm, a
// largura do ambiente).

let loadedProjectFavorite = null; // { id, name, ai_preview_url } quando o projeto em edição veio de um projeto salvo (ai_preview_url usado como base fixa da IA, ver savePhotorealRenderToProject/generateAiPreviewForProjectGallery)

function serializeProjectSlots() {
  return projectSlots.map((slot) => ({
    id: slot.id,
    wall_index: Number(slot.wall_index || 0),
    x_mm: Number(slot.x_mm || 0),
    floor_height_mm: Number(slot.floor_height_mm || 0),
    z_order: Number(slot.z_order || 0),
    // Módulo ILHA (2026-08-08, ver isFloorSlot) — gravados SEMPRE, inclusive
    // pra slot de parede (placement:'wall' + zeros), pra não precisar de
    // nenhuma checagem de "campo existe?" na volta. Projeto salvo ANTES disso
    // simplesmente não tem as chaves e o restore cai no default 'wall'.
    placement: isFloorSlot(slot) ? 'floor' : 'wall',
    floor_x_mm: Number(slot.floor_x_mm || 0),
    floor_z_mm: Number(slot.floor_z_mm || 0),
    floor_rotation_deg: Number(slot.floor_rotation_deg || 0),
    // Movimentação/Rotação FINA 3 eixos (2026-08-23, ver comentário grande em
    // cima de nudgeProjectWallSlot, portal-06c-projetos-canvas-3d-acoes.js) —
    // gravados SEMPRE (parede e ilha, default 0), mesmo padrão de
    // floor_x_mm/floor_z_mm acima: sem chave = projeto salvo antes disso, cai
    // no default 0 na restauração (ver portal-09-projetos-final.js).
    fine_offset_z_mm: Number(slot.fineOffsetZMm || 0),
    // modo ocupação (teste 02/12): painel em que o módulo está apoiado
    // filho de painel (modo ocupação 3ª versão): o vínculo é salvo
    ocupacao_anexo: (slot.attached_via_ocupacao && slot.attached_to_slot_id != null) ? {
      to: slot.attached_to_slot_id, face: slot.attached_face,
      r: Number(slot.attached_slide_right_mm || 0), u: Number(slot.attached_slide_up_mm || 0),
      n: Number(slot.attached_slide_normal_mm || 0)
    } : null,
    fine_offset_y_mm: Number(slot.fineOffsetYMm || 0),
    // Tamponamento com 1" extra pra baixo do chão (01/11, portal-23)
    tamp_floor_extra_mm: Number(slot.tampFloorExtraMm || 0),
    fine_rot_x_deg: Number(slot.fineRotXDeg || 0),
    fine_rot_y_deg: Number(slot.fineRotYDeg || 0),
    fine_rot_z_deg: Number(slot.fineRotZDeg || 0),
    module_id: slot.module.id,
    width_mm: slot.width_mm,
    height_mm: slot.height_mm,
    depth_mm: slot.depth_mm,
    selected_colors: ((typeof projectSlotSyncSelectedColors === 'function') ? projectSlotSyncSelectedColors(slot) : slot.selectedColors) || [],
    piece_color_overrides: buildPieceColorOverridesSnapshot(slot.pieceColorOverrides),
    // textura própria na decoração (30/11, portal-65): { tex, base: {roleId: colorId} }
    user_tex: slot.userTex ? { tex: slot.userTex.tex, base: slot.userTex.base } : null,
    hinge_model_id: slot.hingeModel ? slot.hingeModel.id : null,
    slide_model_id: slot.slideModel ? slot.slideModel.id : null,
    shelf_quantities: slot.shelfQuantities || {},
    dim_overrides: slot.dimOverrides || {},
    selected_optional_ids: slot.selectedOptionalIds || [],
    // removed_piece_ids (2026-08-20): remoção manual de qualquer peça pelo
    // cliente no modal "Peças do móvel" (pedido "quero remover qualquer
    // peca") — cabe no mesmo jsonb de slots que já existe, sem migration,
    // mesmo raciocínio do comentário do `layout` logo abaixo.
    removed_piece_ids: slot.removedPieceIds || [],
    // LED embutido (2026-09-30) — cabe no jsonb de slots, sem migration.
    led_configs: slot.ledConfigs || {},
    // Ajuste manual de peça (duplo clique, 2026-10-02) — cabe no jsonb.
    piece_adjustments: slot.pieceAdjustments || {},
    // Árvore de vãos montada no construtor de armário (spec §4.5 — cabe no
    // jsonb que já existe, sem migration). null = o cliente não mexeu.
    layout: slot.layout || null,
    // Modelo de porta (migration 188) — null = Flat (padrão). Cabe no jsonb.
    door_model_id: slot.doorModelId || null,
    // Modelo só de uma porta (2026-12-03) — { chave: modelId | '' }. Cabe no jsonb.
    door_model_por_peca: slot.doorModelPorPeca || null,
    // Modelo de gaveta (migration 203) — null = Standard. Cabe no jsonb.
    drawer_model_id: slot.drawerModelId || null,
    // Puxador (2026-11-13) — { itemId, doorPos, drawerPos } ou null. Cabe no jsonb.
    handle: slot.handle || null,
    thumbnail_data_url: slot.thumbnail_data_url || null,
    // Grupo de módulos (2026-09-03) — null/null = avulso. Ver
    // createProjectSlotGroup/ungroupProjectSlots (portal-06b) e a
    // restauração em portal-09-projetos-final.js.
    group_id: slot.group_id || null,
    group_name: slot.group_name || null,
    // peça de COMPOSIÇÃO pronta (25/12, portal-83): o que não estica com o conjunto
    ...(slot.compFixo ? { comp_fixo: slot.compFixo } : {})
  }));
}

// ==========================================================================
// REBAIXAR PAREDES (2026-10-22, Matt: "um recurso que eu possa ocultar as
// paredes quando elas ficam na frente... botão novo em Wall. rebaixar
// paredes. clicado ele oculta paredes, deixando eu clicar no que tem atrás
// da parede. só quando essa parede ficar na frente da vista").
// Botão liga/desliga no menu Paredes (#po-proj-wall-cutaway-btn). Quem decide
// QUAL parede rebaixa é o viewer, quadro a quadro, pela posição da câmera
// (ViewerComposition.setWallCutaway, viewer3d_composition.js). Escolha
// lembrada no navegador. Só desenho — não mexe em projeto/preço/foto.
// ==========================================================================
(function ligaRebaixarParedes() {
  // 15/12 (solicitação #00003, Matt: "é uma opção a mais, não muda o que já
  // temos"): o botão passa a ter 3 estados, um clique pro próximo:
  //   desligado → AUTOMÁTICO (o de sempre: a parede na frente da vista desce)
  //             → MANUAL (clique numa parede no 3D pra rebaixar / clique de
  //               novo pra subir; fica baixa mesmo girando a câmera)
  //             → desligado (todas voltam).
  // Paredes do manual valem enquanto a tela está aberta. Só desenho.
  const CHAVE = 'legno.portal.rebaixarParedes';
  const btn = document.getElementById('po-proj-wall-cutaway-btn');
  if (!btn) return;
  const TXT = {
    pt: { off: 'Rebaixar paredes', auto: 'Rebaixar: automático', manual: 'Rebaixar: 2 cliques na parede', dica_manual: 'Dois cliques numa parede no 3D pra rebaixar; dois cliques de novo pra subir. Clique aqui pra desligar.', dica_auto: 'A parede na frente da vista desce sozinha. Clique aqui pra escolher as paredes no clique.', dica_off: 'Rebaixar paredes: automático ou escolhendo no clique' },
    en: { off: 'Lower walls', auto: 'Lower: automatic', manual: 'Lower: double-click a wall', dica_manual: 'Double-click a wall in 3D to lower it; double-click again to raise it. Click here to turn off.', dica_auto: 'The wall in front of the view lowers by itself. Click here to pick walls by clicking.', dica_off: 'Lower walls: automatic or picking by click' },
    es: { off: 'Bajar paredes', auto: 'Bajar: automático', manual: 'Bajar: doble clic en la pared', dica_manual: 'Doble clic en una pared en 3D para bajarla; doble clic de nuevo para subirla. Clic aquí para apagar.', dica_auto: 'La pared delante de la vista baja sola. Clic aquí para elegir las paredes con clic.', dica_off: 'Bajar paredes: automático o eligiendo con clic' }
  };
  const tx = (k) => { let l = 'en'; try { l = String((typeof I18n !== 'undefined' && I18n.getLanguage) ? I18n.getLanguage() : 'en').slice(0, 2); } catch (e) { /* en */ } return (TXT[l] || TXT.en)[k]; };
  let modo = 'off';
  try { const v = localStorage.getItem(CHAVE); modo = v === '1' || v === 'auto' ? 'auto' : v === 'manual' ? 'manual' : 'off'; } catch (e) { /* ok */ }
  const manual = new Set();
  const viewers = () => [typeof ViewerProjectEdit !== 'undefined' ? ViewerProjectEdit : null,
    typeof ViewerProject !== 'undefined' ? ViewerProject : null].filter(Boolean);
  const aplicar = () => {
    btn.classList.toggle('active', modo !== 'off');
    btn.setAttribute('aria-pressed', modo !== 'off' ? 'true' : 'false');
    const sp = btn.querySelector('span'); if (sp) sp.textContent = tx(modo);
    btn.title = tx('dica_' + modo);
    viewers().forEach((v) => {
      if (typeof v.setWallCutaway === 'function') v.setWallCutaway(modo === 'auto');
      if (typeof v.setWallsLowered === 'function') v.setWallsLowered(modo === 'manual' ? Array.from(manual) : []);
    });
  };
  btn.addEventListener('click', () => {
    modo = modo === 'off' ? 'auto' : modo === 'auto' ? 'manual' : 'off';
    if (modo === 'off') manual.clear();
    try { localStorage.setItem(CHAVE, modo); } catch (e) { /* ok */ }
    aplicar();
  });
  // clique (sem arrastar) numa parede no 3D, no modo manual
  const wrap = document.getElementById('po-proj-canvas-3d-edit-wrap');
  if (wrap) {
    let ini = null, ultimo = null;
    wrap.addEventListener('pointerdown', (ev) => { ini = ev.button === 0 ? { x: ev.clientX, y: ev.clientY, t: Date.now() } : null; }, true);
    wrap.addEventListener('pointerup', (ev) => {
      if (modo !== 'manual' || !ini || ev.button !== 0) return;
      const longe = Math.hypot(ev.clientX - ini.x, ev.clientY - ini.y) > 5 || Date.now() - ini.t > 500;
      ini = null;
      if (longe || typeof ViewerProjectEdit === 'undefined' || !ViewerProjectEdit.pickRoomSurfaceAt) return;
      const s = ViewerProjectEdit.pickRoomSurfaceAt(ev.clientX, ev.clientY);
      if (!s || s.kind !== 'wall' || s.wallIndex == null) return;
      // DOIS CLIQUES (15/12, Matt: "com um clique rebaixa sem necessidade,
      // troca pra 2 cliques") — 2º clique na MESMA parede em até 450 ms.
      const w = Number(s.wallIndex);
      const agora = Date.now();
      if (!ultimo || ultimo.w !== w || agora - ultimo.t > 450) { ultimo = { w, t: agora }; return; }
      ultimo = null;
      if (manual.has(w)) manual.delete(w); else manual.add(w);
      aplicar();
    }, true);
  }
  aplicar();
  // o 3D é refeito a cada mudança: reaplica quando o viewer recria as paredes
  setInterval(() => { if (modo === 'manual' && manual.size) viewers().forEach((v) => { if (v.getWallsLowered && v.getWallsLowered().length !== manual.size) v.setWallsLowered(Array.from(manual)); }); }, 1500);
})();
