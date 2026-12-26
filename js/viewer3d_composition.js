// Cena 3D da COMPOSIÇÃO (vários módulos lado a lado) — LEGNO PORTAL WEB
//
// Cena Three.js SEPARADA e independente da cena singleton de js/viewer3d.js
// (usada pelo configurador normal, um módulo por vez, reaproveitada como
// overlay pela aba Composição pra escolher/configurar cada módulo) — não
// compartilha renderer/scene/camera com ela, e não mexe em nada de
// viewer3d.js além de consumir a função aditiva Viewer3D.
// buildStandaloneAssembly (ver comentário lá): monta o corpo/portas/pés/
// peças aninhadas de UM módulo como um THREE.Group autônomo, com a MESMA
// lógica de posicionamento já usada pelo viewer normal — esta cena só
// recebe esses Groups já prontos e os posiciona lado a lado em escala real,
// sem duplicar nenhuma fórmula de posicionamento de peça.
//
// Uso (ver js/portal.js, botão "Gerar 3D da composição"):
//   ViewerComposition.init('po-comp-3d-canvas');
//   ViewerComposition.render([{ group, width_m, height_m, depth_m }, ...]);
//
// Abrir portas/gavetas (2026-07-16): suportado via ViewerComposition.
// toggleDoors/toggleDrawers/areDoorsOpen/areDrawersOpen — estado PRÓPRIO
// desta cena (ver comentário de currentOpenables/doorsOpen abaixo),
// independente do configurador de módulo único. Limitação que CONTINUA
// aceita: sem balão de duplo-clique nesta cena (essa parte só existe no
// configurador individual, biblioteca de módulos de cada slot).
// FÁBRICA (2026-07-21, pedido do usuário: "visualizar 3d" na aba Projetos) —
// o corpo desta IIFE virou uma função nomeada, chamada uma vez pra criar
// ViewerComposition (exatamente como antes, zero mudança de comportamento
// pra Composição) E exposta como ViewerComposition.createInstance pra
// portal.js criar uma SEGUNDA instância independente (ViewerProject) — cada
// uma com seu PRÓPRIO renderer/scene/camera/currentGroups/doorsOpen (tudo
// dentro deste closure), sem disputar o canvas nem o estado de portas/
// gavetas uma da outra. Precisou virar fábrica porque init() já tinha um
// "só inicializa uma vez" (if (renderer) return) pensado pra UM canvas só —
// chamar init('po-proj-3d-canvas') na MESMA instância só ia reaproveitar o
// renderer já preso ao canvas da Composição.
function createViewerComposition3D() {
  let renderer = null;
  let scene = null;
  let camera = null;
  let controls = null;
  // Foto realista (2026-08-28, Matt: "a camera ta ficando diferente do
  // que eu vi no 3d") — quando o instante do último toque manual do
  // usuário nesta câmera (girar/arrastar/zoom), NÃO reação automática de
  // reenquadramento (fitCamera etc.). Ver getCameraState() mais abaixo e o
  // comentário grande em openPhotorealModal (portal-08-projetos-
  // paredes.js) pro motivo de existir.
  let lastUserCameraTouchAt = 0;
  let containerEl = null;
  let currentGroups = [];
  // Dados de cada parede do último renderFreeformWalls — ver
  // buildProjectDimensionLines/refreshDimensionLines.
  let lastDimWalls = [];
  // Ilhas do último render — entram como vizinhos nas Cotas das paredes (16/12).
  let lastDimFloor = [];
  // Refaz SÓ as linhas de Cotas (seleção mudou) — tira as antigas da cena e
  // desenha de novo com os mesmos assemblies já posicionados.
  function refreshDimensionLines(enabled, selIds) {
    if (!scene) return;
    currentGroups = currentGroups.filter((g) => {
      if (!g || !g.userData || !g.userData.isProjectDimGroup) return true;
      scene.remove(g);
      disposeObject3D(g);
      return false;
    });
    if (!enabled) return;
    lastDimWalls.forEach((w) => buildProjectDimensionLines(w.list, w.ax, w.az, w.ox, w.oz, w.wallW, w.room, selIds || null, w.into));
    buildSelectedWallDims(selIds || null);
  }
  // Contorno de destaque (hover/seleção) — pedido do usuário 2026-07-26:
  // "quero que quando o mouse passe em cima do modulo ele fique contorno
  // vermelho, pra saber qual modulo sera editado ou movimentado". Só usado
  // por ViewerProjectEdit (Vista de Canto interativa, ver setHoverHighlight/
  // updateHoverHighlight/findGroupBySlotId abaixo) — THREE.BoxHelper é um
  // objeto de cena PRÓPRIO (linhas ao redor da bounding box de outro
  // Object3D), não mexe em nenhum material dos módulos de verdade.
  let hoverBoxHelper = null;

  // Abrir portas/gavetas (pedido do usuário, 2026-07-16: "quero opcao abrir
  // portas e gavetas no modulo composicao gerado") — ESTADO PRÓPRIO desta
  // cena, independente do configurador de módulo único (viewer3d.js tem o
  // seu próprio doorsOpen/drawersOpen/openables, ver comentário de
  // activeOpenCtx lá): abrir as portas da composição não mexe no
  // configurador individual, e vice-versa. currentOpenables é reconstruída a
  // cada render() (junta a lista `openables` que cada assembly já trouxe de
  // Viewer3D.buildStandaloneAssembly), doorsOpen/drawersOpen persistem ENTRE
  // renders (mesma convenção de viewer3d.js) — trocar cor/adicionar módulo
  // não fecha as portas já abertas sozinho, porque portal.js relê
  // areDoorsOpen()/areDrawersOpen() antes de reconstruir cada assembly (ver
  // generateComposition3D). Mesmo ângulo/interpolação de viewer3d.js
  // (DOOR_OPEN_ANGLE, animate() a cada frame) — comportamento visual idêntico
  // ao configurador de módulo único.
  let currentOpenables = [];
  // REBAIXAR PAREDES (2026-10-22, Matt: "ocultar as paredes quando elas ficam
  // na frente... clicado ele oculta paredes, deixando eu clicar no que tem
  // atrás da parede. só quando essa parede ficar na frente da vista").
  // Ligado: a cada quadro, a parede cuja câmera está do lado de FORA (atrás
  // da face interna) é rebaixada a uma mureta de PAREDE_REBAIXADA_M (escala Y
  // da malha — a geometria nasce em y=0, então encolhe pro chão). Malha baixa
  // = o raio do clique passa por cima e pega o módulo atrás. Girou a câmera e
  // a parede deixou de estar na frente → volta inteira sozinha. Só desenho:
  // não muda projeto, medida, preço nem foto realista.
  let wallCutaway = false;
  let cutawayItens = [];   // { obj, ix, iz, px, pz, h }
  const PAREDE_REBAIXADA_M = 0.10;
  // MANUAL (15/12, solicitação #00003 — "selecionar por clique qual parede
  // rebaixar, sem que ocorra automaticamente"): paredes escolhidas pelo
  // índice (wallIndex) ficam rebaixadas, giro de câmera não muda nada.
  let wallManual = new Set();
  // Câmera embaixo do piso: o piso e a grade somem naquele desenho, pra ver o móvel por
  // baixo. Vale por câmera (foto e miniatura de cima continuam com piso).
  const POLAR_MAX = Math.PI * 0.98;
  let pisoItens = [];
  function ligaPisoPorBaixo() {
    if (!scene) return;
    const dir = new THREE.Vector3();
    scene.onBeforeRender = function (rd, sc, cam) {
      if (!cam || !pisoItens.length) return;
      const porBaixo = cam.isOrthographicCamera ? cam.getWorldDirection(dir).y > 0.02 : cam.position.y < 0;
      for (let i = 0; i < pisoItens.length; i++) {
        const o = pisoItens[i];
        if (porBaixo) { if (o.visible) { o.visible = false; o.userData.sumiuPorBaixo = true; } }
        else if (o.userData.sumiuPorBaixo) { o.visible = true; o.userData.sumiuPorBaixo = false; }
      }
    };
  }
  function aplicarRebaixoParedes() {
    if (!camera || !cutawayItens.length) return;
    const cx = camera.position.x, cz = camera.position.z;
    for (let i = 0; i < cutawayItens.length; i++) {
      const it = cutawayItens[i];
      const naFrente = (wallCutaway && ((cx - it.px) * it.ix + (cz - it.pz) * it.iz) < 0) || (it.w != null && wallManual.has(it.w));
      const alvo = naFrente ? Math.min(1, PAREDE_REBAIXADA_M / Math.max(it.h, 0.01)) : 1;
      if (it.obj.scale.y !== alvo) it.obj.scale.y = alvo;
    }
  }
  function setWallCutaway(on) { wallCutaway = !!on; aplicarRebaixoParedes(); }
  function setWallsLowered(lista) { wallManual = new Set((lista || []).map(Number)); aplicarRebaixoParedes(); }
  function getWallsLowered() { return Array.from(wallManual); }
  function isWallCutaway() { return wallCutaway; }
  let doorsOpen = false;
  let drawersOpen = false;
  // Junção automática de rodapé entre módulos adjacentes (migration 137,
  // pedido do Matt 2026-08-23). Override de SESSÃO — botão "Encaixe" da
  // barra do Projetos (ver toggleAutoJoinBaseboards/areBaseboardsAutoJoined
  // mais abaixo, e portal-08-projetos-paredes.js pela wiring do botão).
  // Nasce LIGADO (pedido original: "pode ate deixar botao la em cima na
  // barra sempre ligado"). Quando desligado, ignora auto_join_adjacent do
  // cadastro por inteiro — cada módulo sempre mantém seu próprio rodapé.
  let autoJoinBaseboards = true;

  // Guarda as dimensões do último enquadramento (ver bloco "Enquadramento
  // PRECISO" em render(), mais abaixo) — necessário pra snapshotFrontal()
  // recalcular a câmera numa direção diferente (frontal) sem duplicar a
  // fórmula de distância/raio da esfera, e pra devolver a câmera exatamente
  // de onde ela estava depois de tirar o print (a órbita normal do usuário
  // não pode ser afetada por gerar uma imagem pra IA).
  let lastFitTarget = null;
  let lastFitTotalWidth = 0;
  let lastFitFrameH = 0;
  let lastFitMaxDepth = 0;
  // Direção de câmera do último enquadramento de CANTO (renderFreeformWalls,
  // 2-3 paredes) — pedido do usuário (2026-07-26: "Imagem de IA 2 paredes ou
  // 3 paredes, camera pegando as duas paredes"). snapshot({angle:'corner'})
  // usa isto em vez de uma direção fixa (SNAPSHOT_ANGLE_DIRS foi pensada só
  // pra 1 parede — 'frontal' é quase Z puro, then corta as paredes laterais
  // de um L/C-U fora do enquadramento). Guardar a MESMA bissetriz que
  // renderFreeformWalls acabou de calcular (sem viés de parede ativa — só
  // ViewerProjectEdit passa activeWallIndex; o snapshot pra IA usa
  // ViewerProject, que nunca passa) garante as paredes todas visíveis, igual
  // à Vista de Canto.
  let lastFitDir = null;
  const DOOR_OPEN_ANGLE = Math.PI * 0.55;
  // BASCULANTE no Projetos (2026-10-24, Matt com print do Wall Lift-up
  // abrindo de lado, como porta comum). Este viewer tinha cópia própria de
  // openAngleFor/animate que só conhecia dobradiça vertical (giro em Y): a
  // cena nascia certa (Viewer3D.buildStandaloneAssembly gira em X), mas o
  // botão "abrir portas" mandava o pivô girar em Y — a porta-basculante
  // abria de lado. Mesmos ângulos/sinais de viewer3d.js openAngleFor.
  const FLAP_OPEN_ANGLE = Math.PI * 0.42;
  const LIFT_OPEN_ANGLE = Math.PI * 0.56;
  // PORTA ABERTA CONTINUA ABERTA (14/12, Matt: "se eu fizer a alteração e a
  // porta estiver aberta, gostaria de manter ela aberta depois do ok. hoje
  // ela fecha"). Abrir só o módulo selecionado mexe nas peças da cena (não
  // existe estado salvo por módulo); qualquer redesenho (esticar uma peça,
  // trocar puxador, ✓ da barrinha) montava o módulo de novo FECHADO. Antes
  // de limpar a lista, guarda por módulo se as portas/gavetas estavam
  // abertas; cada módulo remontado volta no mesmo estado, sem animação.
  function lembraAberturaPorSlot() {
    const m = new Map();
    currentOpenables.forEach((op) => {
      if (op.slotId == null) return;
      const e = m.get(op.slotId) || { porta: null, gaveta: null };
      if (op.kind === 'hinge') e.porta = !!(e.porta || op.targetAngle);
      else if (op.kind === 'slide') e.gaveta = !!(e.gaveta || op.targetOffset);
      m.set(op.slotId, e);
    });
    return m;
  }
  function reaplicaAberturaPorSlot(m, lista) {
    if (!m || !m.size || !Array.isArray(lista)) return;
    lista.forEach((op) => {
      const e = m.get(op.slotId);
      if (!e) return;
      if (op.kind === 'hinge' && e.porta !== null) {
        const ang = e.porta ? openAngleFor(op.hingeSide, op.graus) : 0;
        op.targetAngle = ang; op.currentAngle = ang;
        if (op.group) {
          if (op.hingeSide === 'top' || op.hingeSide === 'bottom') op.group.rotation.x = ang; else op.group.rotation.y = ang;
          if (op.group.userData && op.group.userData.updateStruts) op.group.userData.updateStruts();
        }
      } else if (op.kind === 'slide' && e.gaveta !== null) {
        const off = e.gaveta ? (op.distance || 0) : 0;
        op.targetOffset = off; op.currentOffset = off;
        if (op.group) op.group.position.z = (op.baseZ || 0) + off;
      }
    });
  }
  function openAngleFor(hingeSide, graus) {
    if (hingeSide === 'top') return -LIFT_OPEN_ANGLE;
    if (hingeSide === 'bottom') return FLAP_OPEN_ANGLE;
    const a = graus ? graus * Math.PI / 180 : DOOR_OPEN_ANGLE;   // dobradiça 165 (canto 90, 25/10)
    return hingeSide === 'left' ? -a : a;
  }

  // Espaço entre módulos vizinhos — 0 (encostados) a pedido do usuário: os
  // módulos da composição devem se TOCAR, lado a lado, sem vão visível entre
  // eles (como dois móveis de verdade encostados um no outro).
  const GAP_M = 0;

  function available() {
    return typeof THREE !== 'undefined' && THREE.OrbitControls;
  }

  function init(containerId) {
    if (!available()) return;
    containerEl = document.getElementById(containerId);
    if (!containerEl) return;
    if (renderer) return; // já inicializado nesta sessão de página — reaproveita

    scene = new THREE.Scene();
    // Fundo BRANCO sólido — mesmo motivo/mesma escolha do viewer3d.js.
    scene.background = new THREE.Color(0xffffff);

    const width = containerEl.clientWidth || 300;
    const height = containerEl.clientHeight || 420;

    camera = new THREE.PerspectiveCamera(camFov, width / height, 0.01, 200);

    // MODO LEVE (link público view3d, Matt 24/09: "deixa o mais fluido
    // possível pra rodar leve"): pixel ratio 1 (num celular retina é 4× menos
    // pixel por quadro). preserveDrawingBuffer fica: a lista de itens do
    // visitante tira miniatura (snapshot) de cada módulo. Editor: igual antes.
    const leve = !!(typeof window !== 'undefined' && window.PO_VIEW3D_LIGHT);
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(leve ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    if ('outputColorSpace' in renderer) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if ('outputEncoding' in renderer) {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }
    containerEl.innerHTML = '';
    containerEl.appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    // 'start' dispara só em gesto de VERDADE do usuário (pointerdown que
    // vira giro/pan) — nunca em reenquadramento automático (fitCamera não
    // passa pelo OrbitControls). Zoom é tratado à parte, em
    // zoomTowardClient (enableZoom=false aqui, ver comentário abaixo).
    controls.addEventListener('start', () => { lastUserCameraTouchAt = Date.now(); });
    // SEM AMORTECIMENTO — a câmera anda exatamente com o ponteiro, 1:1.
    //
    // enableDamping + dampingFactor 0.08 (o que estava aqui) NÃO é "suavizar":
    // é fazer a câmera perseguir o alvo 8% por quadro. Na prática ela fica
    // sempre ~12 quadros atrás do mouse durante o arrasto e ainda continua
    // andando DEPOIS que o mouse parou. Foi exatamente o que o Matt relatou:
    // "delay grande de mexer no mouse e ver a tela mexer... deixa bem seco,
    // instantâneo". Isso também é meio caminho pro clique errado: com a cena
    // ainda deslizando, o que está sob o cursor no momento do clique não é
    // mais o que a pessoa mirou.
    //
    // Custo de desligar: o giro fica sem inércia (para na hora que o botão
    // solta). É o pedido. Não voltar sem o Matt pedir.
    controls.enableDamping = false;
    // 0.3 (30cm) vinha do visualizador de UM módulo e era o que fazia o zoom
    // "escorregar" na cena de ambiente: chegando perto do móvel o clamp
    // empurrava a câmera de volta e o ponto sob o cursor saía andando (Matt,
    // 2026-08-12). 5cm deixa encostar de verdade na peça.
    controls.minDistance = 0.05;
    controls.maxDistance = 30;
    // 0.499 (~89.8°), não mais 0.49 (~88.2°) — Matt, 2026-09-07: "nao
    // consigo enxergar uma parede de frente de forma paralela, a camera
    // sempre fica acima do ponto, limitada a descer um pouco mais". Os
    // ~88.2° antigos pareciam quase horizontais mas ainda deixavam uma
    // sombra perceptível de vista-de-cima numa parede grande. Mantém o
    // teto (nunca deixa olhar de baixo pra cima, motivo original desta
    // linha), só empurra bem mais perto do paralelo de verdade.
    // 25/12 (Matt: "deixa eu ver mais de baixo a cena"): agora passa da horizontal. Por
    // baixo o piso some (ligaPisoPorBaixo) e o giro do mouse dá uma parada curta na
    // vista de frente reta (inclinaComParada), que era a utilidade do teto antigo.
    controls.maxPolarAngle = POLAR_MAX;
    ligaPisoPorBaixo();
    // Zoom PRA ONDE O CURSOR/DEDOS APONTAM (pedido do usuário 2026-07-29: "o
    // zoom aproxima exatamente no meio da parede... quero mais liberdade pra
    // ver detalhes nas partes que ficam abaixo ou acima do meio da parede",
    // + "vou usar em tablets no futuro próximo, já deixo acertado os
    // detalhes pra isso") — o dolly padrão do OrbitControls sempre converge
    // pro controls.target (o "meio" de sempre), tanto no scroll do mouse
    // quanto no pinça de 2 dedos no touch. enableZoom=false desliga SÓ a
    // parte de zoom nativa (mouse E touch — handleTouchStartDollyPan/
    // handleTouchMoveDollyPan da biblioteca checam scope.enableZoom antes de
    // fazer dolly); o PAN de 2 dedos continua 100% nativo (gated só por
    // enablePan, que não mexemos) — sem esse pan nativo rodando junto, a
    // combinação arrastar+pinçar ficaria travada. handleZoomWheel (mouse,
    // ver função abaixo) e handleTouchMoveZoom (pinça, mesma função, ancora
    // no PONTO MÉDIO dos 2 dedos em vez do centro da tela) reimplementam só
    // o dolly, os dois chamando a mesma zoomTowardClient.
    controls.enableZoom = false;
    renderer.domElement.addEventListener('wheel', handleZoomWheel, { passive: false });
    renderer.domElement.addEventListener('touchstart', handleTouchStartZoom, { passive: true });
    renderer.domElement.addEventListener('touchmove', handleTouchMoveZoom, { passive: true });
    renderer.domElement.addEventListener('touchend', handleTouchEndZoom, { passive: true });
    renderer.domElement.addEventListener('touchcancel', handleTouchEndZoom, { passive: true });

    scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 1.15));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.55);
    dirLight.position.set(2, 3, 2);
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.25);
    fillLight.position.set(-2, 1, -2);
    scene.add(fillLight);

    window.addEventListener('resize', onResize);
    animate();
  }

  function onResize() {
    if (!containerEl || !camera || !renderer) return;
    const w = containerEl.clientWidth || 300;
    const h = containerEl.clientHeight || 420;
    if (camera.isOrthographicCamera) {
      // Ortográfica não tem aspect: o enquadramento é o próprio frustum. Mantém
      // a ALTURA visível e recalcula a largura, senão a cena estica ao mudar a
      // proporção do painel.
      const alturaVis = (camera.top - camera.bottom) || 1;
      const a = w / h;
      camera.left = -alturaVis * a / 2;
      camera.right = alturaVis * a / 2;
    } else {
      camera.aspect = w / h;
    }
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  // ==========================================================================
  // CÂMERA PARALELA (ortográfica) x PERSPECTIVA — 2026-08-13
  // ==========================================================================
  // Pedido do Matt. Paralela é o que marcenaria usa pra conferir alinhamento:
  // sem fuga, duas peças do mesmo tamanho medem o mesmo na tela, esteja uma na
  // frente da outra ou não.
  //
  // A troca preserva o enquadramento: a altura visível da ortográfica é
  // calculada da MESMA altura que a perspectiva mostra na distância atual do
  // alvo (2·d·tan(fov/2)), e o caminho de volta é o inverso. Assim o botão não
  // dá salto nenhum — só muda a projeção.
  //
  // O OrbitControls do r128 já lida com os dois tipos; o que ele não prevê é
  // TROCAR de câmera em pé. Trocar controls.object direto funciona (ele lê
  // scope.object em tudo) e evita recriar os controles, o que exigiria
  // reaplicar mouseButtons/enableZoom/limites e é onde isso costuma quebrar.
  // Ponto do mundo sob o cursor, no plano que passa pelo alvo da órbita — a
  // referência que o zoom ortográfico usa pra manter o ponto parado.
  function ndcParaMundoOrto(clientX, clientY) {
    if (!camera || !controls || !_raycaster) return null;
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const normal = new THREE.Vector3();
    camera.getWorldDirection(normal);
    const plano = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, controls.target);
    const alvo = new THREE.Vector3();
    return _raycaster.ray.intersectPlane(plano, alvo) ? alvo : null;
  }

  const CAM_FOV = 35;
  // ABERTURA DA CÂMERA (17/11, Matt: "tem como colocar uma vista lá em cima
  // pra aumentar o ângulo de abertura da câmera? preciso enquadrar minha
  // visão num espaço pequeno e não cabe tudo") — closet pequeno: a câmera
  // não tem pra onde recuar, então quem abre o quadro é a lente. camFov é o
  // ângulo vertical em graus; CAM_FOV (35) continua sendo o padrão.
  let camFov = CAM_FOV;
  function setCameraFov(deg) {
    const v = Math.max(20, Math.min(110, Number(deg) || CAM_FOV));
    camFov = v;
    if (camera && camera.isPerspectiveCamera) {
      camera.fov = v;
      camera.updateProjectionMatrix();
      if (controls) controls.update();
    }
    return v;
  }
  function getCameraFov() { return camFov; }
  function setCameraProjection(tipo) {
    if (!camera || !controls || !renderer) return;
    const querOrto = tipo === 'paralela';
    if (querOrto === !!camera.isOrthographicCamera) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const a = (rect.width || 1) / (rect.height || 1);
    const alvo = controls.target.clone();
    const pos = camera.position.clone();
    const d = pos.distanceTo(alvo) || 3;
    let nova;
    if (querOrto) {
      const alturaVis = 2 * d * Math.tan((camFov * Math.PI / 180) / 2);
      nova = new THREE.OrthographicCamera(-alturaVis * a / 2, alturaVis * a / 2, alturaVis / 2, -alturaVis / 2, 0.01, 400);
    } else {
      nova = new THREE.PerspectiveCamera(camFov, a, 0.01, 200);
    }
    nova.position.copy(pos);
    nova.up.copy(camera.up);
    nova.lookAt(alvo);
    nova.updateProjectionMatrix();
    camera = nova;
    controls.object = camera;
    controls.update();
  }
  function getCameraProjection() {
    return (camera && camera.isOrthographicCamera) ? 'paralela' : 'perspectiva';
  }

  // ==========================================================================
  // MODO APRESENTAÇÃO (2026-10-25, Matt: "visualizador 3D meio renderizado...
  // bem mais realista, pra apresentação ao cliente" — escolheu SÓ o 3D, sem
  // IA). Continua 3D de verdade (gira, abre porta), só muda a "fotografia":
  //  - luz de ambiente de estúdio (RoomEnvironment → PMREM): reflexo suave
  //    em pedra/metal/pintura e luz que contorna os móveis;
  //  - um "sol" de cima com sombra suave (móvel projeta sombra no piso e na
  //    parede; parede/piso só RECEBEM — senão a parede apagaria o ambiente);
  //  - some o contorno preto de desenho técnico.
  // O complemento RoomEnvironment (three r128, mesmo CDN do portal) só é
  // baixado no primeiro clique. Desligar volta tudo como era.
  // ==========================================================================
  const APRES_ENV = 0.2;
  let apresOn = false, apresGrupos = null, apresSol = null, apresEnvRT = null, apresLuzesOrig = null;
  function apresCarregaLibs() {
    if (THREE.RoomEnvironment) return Promise.resolve();
    if (window.__legnoApresLibs) return window.__legnoApresLibs;
    const base = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/';
    const um = (p) => new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = base + p; s.onload = ok; s.onerror = () => erro(new Error('falhou ' + p));
      document.head.appendChild(s);
    });
    window.__legnoApresLibs = um('environments/RoomEnvironment.js').catch((e) => { window.__legnoApresLibs = null; throw e; });
    return window.__legnoApresLibs;
  }
  function apresAjustaSol() {
    if (!apresSol) return;
    const alvo = lastFitTarget ? lastFitTarget.clone() : new THREE.Vector3(0, 1, 1);
    const tam = Math.max(lastFitTotalWidth || 4, lastFitMaxDepth || 4, 3);
    // de cima e um pouco da frente/direita — sombra curta e natural
    apresSol.position.set(alvo.x + tam * 0.35, alvo.y + tam * 1.1 + 2, alvo.z + tam * 0.6);
    apresSol.target.position.copy(alvo);
    apresSol.target.updateMatrixWorld();
    const sc = apresSol.shadow.camera;
    const r = tam * 0.85 + 0.5;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r;
    sc.near = 0.1; sc.far = tam * 4 + 10;
    sc.updateProjectionMatrix();
  }
  function apresAplicaNaCena() {
    currentGroups.forEach((g) => {
      const ehAmbiente = !!(g.userData && g.userData.legnoLayer === 'paredes');
      g.traverse((o) => {
        if (o.isMesh) {
          const proxy = o.userData && o.userData.isHitboxProxy;
          const invisivel = o.material && !Array.isArray(o.material) && o.material.transparent && o.material.opacity < 0.05;
          const semS = !!(o.userData && o.userData.semSombra); // estrutura (tomada, cano…) não tem sombra
          o.castShadow = !ehAmbiente && !proxy && !invisivel && !semS;
          o.receiveShadow = !proxy && !semS;
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
            if (!m) return;
            // o ambiente de estúdio é forte: só reflexo/preenchimento, a luz
            // "de verdade" (e a sombra) vem do sol
            if ('envMapIntensity' in m && m.userData.__apresEnvOrig == null) { m.userData.__apresEnvOrig = m.envMapIntensity; m.envMapIntensity = APRES_ENV; }
            m.needsUpdate = true;
          });
        } else if ((o.isLineSegments || o.isLine) && o.visible) {
          o.userData.__apresEscondida = true;
          o.visible = false;
        }
      });
    });
    apresGrupos = currentGroups;
    apresAjustaSol();
  }
  function setPresentationMode(on) {
    if (!renderer || !scene) return Promise.resolve(false);
    if (!on) {
      if (!apresOn) return Promise.resolve(false);
      apresOn = false;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.toneMappingExposure = 1;
      renderer.shadowMap.enabled = false;
      scene.environment = null;
      if (apresSol) { scene.remove(apresSol.target); scene.remove(apresSol); }
      if (apresLuzesOrig) apresLuzesOrig.forEach(([l, i]) => { l.intensity = i; });
      currentGroups.forEach((g) => g.traverse((o) => {
        if (o.userData && o.userData.__apresEscondida) { o.visible = true; delete o.userData.__apresEscondida; }
        if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (!m) return; if (m.userData && m.userData.__apresEnvOrig != null) { m.envMapIntensity = m.userData.__apresEnvOrig; delete m.userData.__apresEnvOrig; } m.needsUpdate = true; }); }
      }));
      apresGrupos = null;
      if (stuOn) novaAplica();
      return Promise.resolve(false);
    }
    return apresCarregaLibs().then(() => {
      novaDevolve();
      apresOn = true;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      // SEM tone mapping: ACES/Reinhard lavavam a cor (taupe virava branco,
      // piso perdia o tom) — a luz total fica igual à de sempre, só
      // redistribuída: parte vira sol (sombra), parte ambiente (reflexo).
      renderer.toneMapping = THREE.NoToneMapping;
      if (!apresEnvRT) {
        const pm = new THREE.PMREMGenerator(renderer);
        apresEnvRT = pm.fromScene(new THREE.RoomEnvironment(), 0.04);
        pm.dispose();
      }
      scene.environment = apresEnvRT.texture;
      // luzes de sempre bem mais fracas: quem ilumina agora é o ambiente
      apresLuzesOrig = [];
      scene.children.forEach((o) => { if (o.isLight && o !== apresSol) { apresLuzesOrig.push([o, o.intensity]); o.intensity *= o.isHemisphereLight ? 0.5 : 0.3; } });
      if (!apresSol) {
        apresSol = new THREE.DirectionalLight(0xfff4e6, 1.0);
        apresSol.castShadow = true;
        apresSol.shadow.mapSize.set(2048, 2048);
        apresSol.shadow.bias = -0.0004;
        apresSol.shadow.normalBias = 0.02;
      }
      scene.add(apresSol); scene.add(apresSol.target);
      apresAplicaNaCena();
      return true;
    });
  }

  // ==========================================================================
  // VERSÃO ESTÚDIO (2026-12-04, Matt — teste, SÓ ADMIN; o botão mora no menu
  // Vista, js/portal-71-versao-estudio.js). Os 6 itens que ele marcou no
  // estudo: fundo de estúdio, sombra de contato, luz de estúdio, linhas leves,
  // desenhar só quando precisa e qualidade extra ao parar. Desligado por
  // padrão: com stuOn = false nada aqui roda e o animate desenha como sempre.
  // ==========================================================================
  const STU_ENV = 0.18;
  let stuOn = false, stuGrupos = null, stuSombras = null, stuMapa = null, stuLuzesOrig = null, stuEnvRT = null;
  let stuFundoCss = null, stuLinhaMat = null, stuTexSombra = null;
  let stuSujoAte = 0, stuUltMov = 0, stuHqFeito = false, stuUltCam = '', stuUltRender = 0, stuPR = 0, stuMgrOrig = null;
  function stuMarca() { const n = performance.now(); stuSujoAte = n + 700; stuUltMov = n; stuHqFeito = false; }
  // PASSAR O MOUSE NÃO DESFAZ O RENDER (25/12, Matt: "quando eu só mexer o mouse
  // ele poderia ficar renderizado; só dar o clique mesmo que teria que mudar"):
  // pointermove só conta com botão/dedo apertado. O que o hover desenha na cena
  // (prévia, contorno, seta acesa) é visto por stuSobreSig, em stuDesenha.
  function stuEvento(ev) { if (ev && ev.type === 'pointermove' && !ev.buttons) return; stuMarca(); }
  let stuSobre = '';
  function stuSobreSig() { let s = resizeArrowHot || ''; scene.children.forEach((c) => { if (c.name === 'ar-export-exclude') s += ',' + c.id + (c.visible ? '+' : '-'); }); return s; }
  const STU_EVENTOS = ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'keyup', 'input', 'change', 'click'];
  function stuEventos(on) {
    STU_EVENTOS.forEach((e) => { if (on) document.addEventListener(e, stuEvento, true); else document.removeEventListener(e, stuEvento, true); });
    if (on) window.addEventListener('resize', stuMarca); else window.removeEventListener('resize', stuMarca);
  }
  function stuTex() {
    if (stuTexSombra) return stuTexSombra;
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256);
    x.filter = 'blur(24px)'; x.fillStyle = '#fff'; x.fillRect(52, 52, 152, 152);
    stuTexSombra = new THREE.CanvasTexture(c);
    return stuTexSombra;
  }
  function stuCaixaLocal(g) {
    g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
    const box = new THREE.Box3(), tmp = new THREE.Box3(), m = new THREE.Matrix4();
    g.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.visible) return;
      if (o.userData && (o.userData.isHitboxProxy || o.userData.__stuSombra)) return;
      const mat = o.material;
      if (mat && !Array.isArray(mat) && mat.transparent && mat.opacity < 0.05) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      m.multiplyMatrices(inv, o.matrixWorld);
      tmp.copy(o.geometry.boundingBox).applyMatrix4(m);
      box.union(tmp);
    });
    return box.isEmpty() ? null : box;
  }
  // Sombra de contato: uma placa com mancha borrada por módulo, num grupo
  // próprio na raiz da cena (não entra na caixa do módulo, então seleção,
  // medidas e colisão não mudam). Chão = embaixo; pendurado = na parede atrás.
  function stuMontaSombras() {
    if (stuSombras) { scene.remove(stuSombras); stuSombras.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    stuSombras = new THREE.Group(); stuSombras.name = 'stu-sombras';
    stuMapa = new Map();
    const tex = stuTex();
    currentGroups.forEach((g) => {
      if (!g || (g.userData && g.userData.legnoLayer === 'paredes')) return;
      let semS = false; g.traverse((o) => { if (o.userData && o.userData.semSombra) semS = true; });
      if (semS) return; // estrutura (tomada, ventilação…) não tem sombra de contato
      const b = stuCaixaLocal(g);
      if (!b) return;
      const w = b.max.x - b.min.x, h = b.max.y - b.min.y, d = b.max.z - b.min.z;
      if (w < 0.05 || h < 0.02 || d < 0.01) return;
      const minW = new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2).applyMatrix4(g.matrixWorld);
      let geo, local = new THREE.Matrix4(), op;
      if (minW.y < 0.18) {
        geo = new THREE.PlaneGeometry(w + 0.22, d + 0.22);
        const y = b.min.y - minW.y + 0.002;
        local.makeRotationX(-Math.PI / 2).setPosition((b.min.x + b.max.x) / 2, y, (b.min.z + b.max.z) / 2);
        op = 0.42;
      } else if (minW.y > 0.25) {
        geo = new THREE.PlaneGeometry(w + 0.24, h + 0.3);
        local.makeTranslation((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2 - 0.07, b.min.z + 0.003);
        op = 0.26;
      } else return;
      const me = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x2a2116, transparent: true, opacity: op, alphaMap: tex, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
      me.matrixAutoUpdate = false; me.userData.__stuSombra = true; me.raycast = function () {};
      stuSombras.add(me);
      stuMapa.set(g, { me, local });
    });
    scene.add(stuSombras);
    stuGrupos = currentGroups;
  }
  function stuAtualizaSombras() {
    if (!stuSombras || stuGrupos !== currentGroups) stuMontaSombras();
    stuMapa.forEach((s, g) => {
      let vis = g.visible && !!g.parent;
      for (let p = g.parent; vis && p; p = p.parent) if (!p.visible) vis = false;
      s.me.visible = vis;
      if (vis) { g.updateMatrixWorld(); s.me.matrix.multiplyMatrices(g.matrixWorld, s.local); }
    });
  }
  // SOMBRA DE VERDADE, BEM LEVE (2026-12-05, Matt: "na versão estúdio tem como
  // colocar mais sombra no fundo, pra dar impressão de tridimensionalidade,
  // mas bem pequena"). Um sol fraco quase de cima (STU_SOL_FORCA) com sombra
  // suave: prateleira/tampo/gaveta escurecem um pouco o fundo e as laterais
  // por dentro do móvel. Só os MÓVEIS fazem e recebem sombra (parede e piso já
  // têm a sombra de contato). A força da sombra = a parte da luz que virou
  // sol; as outras luzes caem STU_SOL_TIRA pra claridade total não mudar.
  // No modo apresentação (que já tem sol) isto não liga.
  const STU_SOL_FORCA = 0.42, STU_SOL_TIRA = 0.82;
  let stuSol = null, stuSombraSig = '';
  // assinatura barata das posições dos móveis: mudou = refaz a sombra
  function stuSombraSuja(anim) {
    if (!stuSol || !stuSol.parent || apresOn) return;
    if (anim) { renderer.shadowMap.needsUpdate = true; if (nova && nova.ativa) { nova.plantaSig = null; if (nova.fr) nova.fr.visible = false; } return; }
    let s = '';
    currentGroups.forEach((g) => { if (!g) return; g.children.forEach((c) => { const e = c.matrixWorld.elements; s += e[12].toFixed(3) + e[13].toFixed(3) + e[14].toFixed(3) + e[0].toFixed(3) + (c.visible ? 1 : 0) + ';'; }); });
    if (s !== stuSombraSig) { stuSombraSig = s; renderer.shadowMap.needsUpdate = true; if (nova && nova.ativa) stuMarca(); }
  }
  function stuSolLiga(on) {
    if (!on || apresOn) {
      if (stuSol && stuSol.parent) { scene.remove(stuSol.target); scene.remove(stuSol); }
      renderer.shadowMap.autoUpdate = true;
      if (!apresOn) {
        renderer.shadowMap.enabled = false;
        currentGroups.forEach((g) => g && g.traverse((o) => { if (o.isMesh && o.userData.__stuSol) { o.castShadow = false; o.receiveShadow = false; delete o.userData.__stuSol; (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m) m.needsUpdate = true; }); } }));
      }
      return;
    }
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // sombra CONGELADA (05/12): o mapa de sombra só é refeito quando algo
    // muda na cena (stuSombraSuja), não a cada quadro
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    stuSombraSig = '';
    if (!stuSol) {
      stuSol = new THREE.DirectionalLight(0xfff1df, STU_SOL_FORCA);
      stuSol.castShadow = true;
      stuSol.shadow.mapSize.set(2048, 2048);
      // folga pequena (25/12): com -0.0005/0.02 a sombra da prateleira nascia ~3 cm abaixo dela
      stuSol.shadow.bias = -0.0001;
      stuSol.shadow.normalBias = 0.004;
    }
    if (!stuSol.parent) { scene.add(stuSol); scene.add(stuSol.target); }
    // quem projeta/recebe: os móveis (paredes/piso de fora)
    currentGroups.forEach((g) => {
      if (!g || (g.userData && g.userData.legnoLayer === 'paredes')) return;
      g.traverse((o) => {
        if (!o.isMesh || o.userData.isHitboxProxy || o.userData.__stuSombra || o.userData.stuLedHalo || o.userData.semSombra) return;
        const mat = o.material;
        if (mat && !Array.isArray(mat) && mat.transparent && mat.opacity < 0.05) return;
        o.castShadow = true; o.receiveShadow = true; o.userData.__stuSol = true;
        (Array.isArray(mat) ? mat : [mat]).forEach((m) => { if (m) m.needsUpdate = true; });
      });
    });
    // direção fixa no mundo, quase de cima (um pouco da frente/direita)
    const alvo = lastFitTarget ? lastFitTarget.clone() : new THREE.Vector3(0, 1, 1);
    const tam = Math.max(lastFitTotalWidth || 4, lastFitMaxDepth || 4, 3);
    stuSol.position.set(alvo.x + tam * 0.25, alvo.y + tam * 1.2 + 2, alvo.z + tam * 0.45);
    stuSol.target.position.copy(alvo); stuSol.target.updateMatrixWorld();
    const sc = stuSol.shadow.camera, r = tam * 0.85 + 0.5;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 0.1; sc.far = tam * 4 + 10;
    sc.updateProjectionMatrix();
  }
  function stuLinhas(on) {
    if (!stuLinhaMat) stuLinhaMat = new THREE.LineBasicMaterial({ color: 0x5a5248, transparent: true, opacity: 0.28 });
    currentGroups.forEach((g) => g.traverse((o) => {
      if (!(o.isLineSegments || o.isLine)) return;
      if (on && !o.userData.__stuMatOrig) { o.userData.__stuMatOrig = o.material; o.material = stuLinhaMat; }
      else if (!on && o.userData.__stuMatOrig) { o.material = o.userData.__stuMatOrig; delete o.userData.__stuMatOrig; }
    }));
  }
  function stuEnvNaCena(on) {
    currentGroups.forEach((g) => g.traverse((o) => {
      if (!o.isMesh) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (!m || !('envMapIntensity' in m)) return;
        if (on && m.userData.__stuEnvOrig == null) { m.userData.__stuEnvOrig = m.envMapIntensity; m.envMapIntensity = STU_ENV; m.needsUpdate = true; }
        else if (!on && m.userData.__stuEnvOrig != null) { m.envMapIntensity = m.userData.__stuEnvOrig; delete m.userData.__stuEnvOrig; m.needsUpdate = true; }
      });
    }));
  }
  // LUZ DO LED (05/12, Matt: "opção de mostrar a iluminação do LED quando
  // tiver ativa no ambiente de projeto, só quando a cena tá parada"). Uma
  // PointLight quente por fita (máx. 6, as mais compridas), 5 cm pra fora da
  // peça. As luzes ficam SEMPRE na cena enquanto a opção está ligada (pôr e
  // tirar luz recompila os materiais = engasgo); com a cena mexendo a
  // intensidade é 0, e só o quadro de "parado" acende.
  // 05/12, 2ª rodada (Matt: "a iluminação tá bem pontual, não tá na fita
  // toda"): várias luzes ao longo da fita (uma a cada ~30 cm, 2 a 6 por fita,
  // máx. STU_LED_MAX no projeto), dividindo a força — a luz sai da fita toda.
  const STU_LED_MAX = 16;
  let stuLedOn = false, stuLedLuzes = [], stuLedGrupos = null;
  function stuLedTira() { if (typeof stuLedAcende === 'function') stuLedAcende(false); stuLedLuzes.forEach((l) => { if (l.parent) l.parent.remove(l); if (l.userData && l.userData.stuLedHalo) { l.geometry.dispose(); l.material.dispose(); } }); stuLedLuzes = []; stuLedGrupos = null; }
  function stuLedMonta() {
    stuLedTira();
    stuLedGrupos = currentGroups;
    if (!stuOn || !stuLedOn) return;
    const fitas = [];
    // cada fita da peça separada (05/12: 2 LEDs no mesmo fundo viravam UMA
    // luz no meio): o grupo do LED tem perfil + difusor por fita; o difusor
    // (MeshBasicMaterial) é a fita.
    currentGroups.forEach((g) => g.traverse((o) => {
      if (!(o.userData && o.userData.ledStrip && o.visible)) return;
      const difs = o.children.filter((c) => c.isMesh && c.material && c.material.isMeshBasicMaterial);
      if (difs.length) difs.forEach((d) => fitas.push(d)); else fitas.push(o);
    }));
    const caixa = new THREE.Box3(), cPeca = new THREE.Vector3(), cFita = new THREE.Vector3(), tam = new THREE.Vector3();
    const itens = fitas.map((f) => {
      f.updateMatrixWorld(true);
      caixa.setFromObject(f); caixa.getCenter(cFita); caixa.getSize(tam);
      const peca = (f.parent && f.parent.userData && f.parent.userData.ledStrip) ? f.parent.parent : f.parent;
      let bxPeca = null;
      if (peca) { caixa.setFromObject(peca); caixa.getCenter(cPeca); bxPeca = caixa.clone(); } else cPeca.copy(cFita);
      const eixos = ['x', 'y', 'z'].sort((a, b) => tam[a] - tam[b]);   // [mais fino, meio, comprimento]
      const fino = eixos[0], longo = eixos[2];
      const n = new THREE.Vector3(); n[fino] = Math.sign(cFita[fino] - cPeca[fino]) || -1;
      return { centro: cFita.clone().addScaledVector(n, 0.04), longo, comp: tam[longo], n, bxPeca, pecaC: cPeca.clone(), fitaC: cFita.clone(), lum: stuLedLumDe(peca, f) };
    }).sort((a, b) => b.comp - a.comp);
    // 05/12 (Matt: "o LED deve ser inteiro, não pontos"): UMA luz retangular
    // (RectAreaLight) do comprimento da fita = luz contínua, como LED COB.
    // Precisa do RectAreaLightUniformsLib (baixado no 1º uso); sem ele, nada.
    if (!stuLedLibOk()) { stuLedCarregaLib().then(() => { if (stuOn && stuLedOn) { stuLedMonta(); stuMarca(); } }).catch(() => {}); return; }
    itens.slice(0, STU_LED_MAX).forEach((it) => {
      const l = new THREE.RectAreaLight(0xffb040, 0, it.comp, STU_LED_FAIXA_M);
      l.position.copy(it.centro).addScaledVector(it.n, STU_LED_AFASTA_M - 0.04);
      const x = new THREE.Vector3(); x[it.longo] = 1;
      const z = it.n.clone().negate();               // a luz emite pro -Z = pra fora da peça
      const y = new THREE.Vector3().crossVectors(z, x);
      l.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      // cor clara estoura (05/12): luz e brilho caem conforme a claridade da peça
      const fClaro = Math.max(0.4, Math.min(1, 1.2 - 0.85 * it.lum));
      l.userData.stuLedForca = STU_LED_FORCA * (0.55 + 0.45 * fClaro);
      scene.add(l);
      stuLedLuzes.push(l);
      // brilho junto da fita (05/12, Matt: "bem forte onde ele tá, raio curto"):
      // halo aditivo deitado na própria peça, quente no meio e sumindo rápido
      const meio = ['x', 'y', 'z'].find((k) => k !== it.longo && !it.n[k]);
      const hx = new THREE.Vector3(); hx[it.longo] = 1;
      const hy = new THREE.Vector3(); hy[meio] = 1;
      const hz = new THREE.Vector3().crossVectors(hx, hy);
      if (hz.dot(it.n) < 0) hy.negate();
      // halo cortado na borda da peça (não passa por cima da lateral/topo)
      const c0 = it.centro, bx = it.bxPeca;
      const L = it.comp + 0.12, H = STU_LED_HALO_M;
      let u0 = c0[it.longo] - L / 2, u1 = c0[it.longo] + L / 2, v0 = c0[meio] - H / 2, v1 = c0[meio] + H / 2;
      if (bx) { u0 = Math.max(u0, bx.min[it.longo]); u1 = Math.min(u1, bx.max[it.longo]); v0 = Math.max(v0, bx.min[meio]); v1 = Math.min(v1, bx.max[meio]); }
      if (u1 - u0 < 0.01 || v1 - v0 < 0.005) return;
      const uvU = (x) => (x - (c0[it.longo] - L / 2)) / L, uvV = (y) => (y - (c0[meio] - H / 2)) / H;
      const sv = hy[meio] < 0 ? -1 : 1;   // hy pode estar invertido
      const pos = [], uv = [];
      [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach(([uu, vv]) => {
        pos.push(uu - c0[it.longo], (vv - c0[meio]) * sv, 0);
        uv.push(uvU(uu), uvV(vv));
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(sv > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
      const halo = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        map: stuLedHaloTex(), color: 0xffa62e, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
      }));
      halo.position.copy(it.centro).addScaledVector(it.n, 0.0015 - 0.04);
      halo.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(hx, hy, new THREE.Vector3().crossVectors(hx, hy)));
      halo.raycast = () => {};
      halo.renderOrder = 5;
      halo.userData.stuLedHalo = true;
      halo.userData.stuLedOpac = STU_LED_HALO_OPAC * fClaro;
      scene.add(halo);
      stuLedLuzes.push(halo);
      // a luz da lateral também LAVA o fundo (05/12, Matt: "o fundo não tá
      // recebendo a luz do LED"): a luz retangular bate de raspão no fundo,
      // então um 2º halo deitado no fundo, saindo do canto pra dentro
      try { stuLedHaloFundo(it, meio, fClaro); } catch (e) { /* só enfeite */ }
    });
  }
  const stuLedRay = new THREE.Raycaster();
  function stuLedHaloFundo(it, meio, fClaro) {
    const sgn = Math.sign(it.pecaC[meio] - it.fitaC[meio]);    // pra trás = rumo ao meio da lateral
    if (!sgn) return;
    const dir = new THREE.Vector3(); dir[meio] = sgn;
    const alvos = [];
    currentGroups.forEach((g) => g && g.traverse((o) => { if (o.isMesh && o.visible && !o.userData.stuLedHalo && !o.userData.isHitboxProxy && !o.userData.__stuSombra && !(o.material && o.material.transparent && o.material.opacity < 0.5)) alvos.push(o); }));
    stuLedRay.set(it.centro, dir); stuLedRay.near = 0; stuLedRay.far = 1.2;
    const hit = stuLedRay.intersectObjects(alvos, false).find((h) => h.face);
    if (!hit) return;
    const nW = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (nW.dot(dir) > -0.7) return;                              // tem que ser de frente pro LED
    const bx = new THREE.Box3().setFromObject(hit.object);
    const L = it.comp + 0.12, H = STU_LED_HALO_M * 0.5;
    const c0 = it.centro;
    let u0 = c0[it.longo] - L / 2, u1 = c0[it.longo] + L / 2;
    u0 = Math.max(u0, bx.min[it.longo]); u1 = Math.min(u1, bx.max[it.longo]);
    const fino = ['x', 'y', 'z'].find((k) => it.n[k]);
    const s = it.n[fino];                                        // sentido pra dentro do móvel
    const base = it.fitaC[fino];
    let w1 = H;                                                  // quanto entra no fundo
    const lim = s > 0 ? bx.max[fino] - base : base - bx.min[fino];
    w1 = Math.min(w1, Math.max(0, lim));
    if (u1 - u0 < 0.01 || w1 < 0.01) return;
    const pos = [], uv = [];
    [[u0, 0], [u1, 0], [u1, w1], [u0, w1]].forEach(([uu, ww]) => {
      const v = new THREE.Vector3();
      v[it.longo] = uu; v[fino] = base + s * ww; v[meio] = hit.point[meio] - sgn * 0.0015;
      pos.push(v.x, v.y, v.z);
      uv.push((uu - (c0[it.longo] - L / 2)) / L, 0.5 + ww / (STU_LED_HALO_M));
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const fClaroF = Math.max(0.4, Math.min(1, 1.2 - 0.85 * stuLedLumDe(hit.object, null)));
    const h2 = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: stuLedHaloTex(), color: 0xffcf8f, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
    }));
    h2.raycast = () => {};
    h2.renderOrder = 5;
    h2.userData.stuLedHalo = true;
    h2.userData.stuLedOpac = STU_LED_HALO_OPAC * 0.8 * fClaroF;
    scene.add(h2);
    stuLedLuzes.push(h2);
  }
  const STU_LED_HALO_M = 0.7245, STU_LED_HALO_OPAC = 0.7475, STU_LED_ESCURECE = 0.75;
  // claridade (0 escuro .. 1 branco) da chapa onde a fita está: média da
  // textura (amostra 16×16) ou a cor do material
  const stuLedLumCache = new Map();
  function stuLedLumDe(peca, fita) {
    let mat = null;
    if (peca) peca.traverse((o) => {
      if (mat || !o.isMesh || o === fita || (fita && fita.getObjectById && fita.getObjectById(o.id)) || (o.parent && o.parent.userData && o.parent.userData.ledStrip)) return;
      const m = Array.isArray(o.material) ? o.material.find((x) => x && (x.map || x.color)) : o.material;
      if (m && (m.map || m.color) && !m.transparent) mat = m;
    });
    if (!mat) return 0.6;
    const cor = mat.color ? mat.color : new THREE.Color(1, 1, 1);
    const lumCor = 0.2126 * cor.r + 0.7152 * cor.g + 0.0722 * cor.b;
    const img = mat.map && mat.map.image;
    if (!img || !img.width) return Math.min(1, lumCor);
    const k = mat.map.uuid;
    if (!stuLedLumCache.has(k)) {
      let lum = 0.6;
      try {
        const cv = document.createElement('canvas'); cv.width = cv.height = 16;
        const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, 16, 16);
        const d = cx.getImageData(0, 0, 16, 16).data; let s = 0;
        for (let i = 0; i < d.length; i += 4) s += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
        lum = s / (d.length / 4);
      } catch (e) { lum = 0.6; }
      stuLedLumCache.set(k, lum);
    }
    return Math.min(1, stuLedLumCache.get(k) * lumCor);
  }
  let stuLedHaloTx = null;
  function stuLedHaloTex() {
    if (stuLedHaloTx) return stuLedHaloTx;
    const W = 64, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H);
    for (let j = 0; j < H; j++) {
      const v = Math.abs(j / (H - 1) - 0.5) * 2;                 // 0 no meio (fita) .. 1 na borda
      const fv = Math.exp(-v * 5) * 0.85 + Math.exp(-v * 22) * 0.6; // núcleo forte + cauda curta
      for (let i = 0; i < W; i++) {
        const u = Math.abs(i / (W - 1) - 0.5) * 2;
        const fu = u < 0.86 ? 1 : Math.max(0, 1 - (u - 0.86) / 0.14);
        const a = Math.min(1, fv * fu), k = (j * W + i) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.round(a * 255); img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    stuLedHaloTx = new THREE.CanvasTexture(cv);
    return stuLedHaloTx;
  }
  const STU_LED_FAIXA_M = 0.012, STU_LED_AFASTA_M = 0.006, STU_LED_FORCA = 20.93; // 05/12 7ª rodada: +30% força, halo +50% alcance, cor âmbar (luz 0xffb040, halo 0xffa62e)
  function stuLedLibOk() { return !!(THREE.RectAreaLightUniformsLib && THREE.UniformsLib && THREE.UniformsLib.LTC_FLOAT_1); }
  function stuLedCarregaLib() {
    if (stuLedLibOk()) return Promise.resolve();
    if (window.__legnoRectLib) return window.__legnoRectLib;
    window.__legnoRectLib = new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/lights/RectAreaLightUniformsLib.js';
      s.onload = () => { try { THREE.RectAreaLightUniformsLib.init(); ok(); } catch (e) { erro(e); } };
      s.onerror = () => { window.__legnoRectLib = null; erro(new Error('RectAreaLightUniformsLib')); };
      document.head.appendChild(s);
    });
    return window.__legnoRectLib;
  }
  let stuLedEscuro = null;
  function stuLedAcende(on) {
    stuLedLuzes.forEach((l) => {
      if (l.userData.stuLedHalo) l.material.opacity = on ? (l.userData.stuLedOpac != null ? l.userData.stuLedOpac : STU_LED_HALO_OPAC) : 0;
      else l.intensity = on ? l.userData.stuLedForca : 0;
    });
    // com o LED aceso a cena escurece um pouco, pra o LED aparecer (contraste)
    const liga = on && stuLedLuzes.length > 0;
    if (liga && !stuLedEscuro) {
      stuLedEscuro = [];
      scene.traverse((o) => { if (o.isLight && !o.isRectAreaLight) { stuLedEscuro.push([o, o.intensity]); o.intensity *= STU_LED_ESCURECE; } });
      if (scene.environment) { stuLedEscuro.push(['env']); scene.traverse((o) => { if (o.material && o.material.envMapIntensity !== undefined && !o.userData.stuLedHalo) { stuLedEscuro.push([o.material, o.material.envMapIntensity, 1]); o.material.envMapIntensity *= STU_LED_ESCURECE; } }); }
    } else if (!liga && stuLedEscuro) {
      stuLedEscuro.forEach((x) => { if (x[0] === 'env') return; if (x[2]) x[0].envMapIntensity = x[1]; else x[0].intensity = x[1]; });
      stuLedEscuro = null;
    }
  }
  function setStudioLed(on) {
    stuLedOn = !!on;
    if (stuLedOn) novaDevolve();
    if (stuOn) { stuLedMonta(); novaAplica(); stuMarca(); }
    else if (stuLedOn) return setStudioMode(true);
    else stuLedTira();
    return Promise.resolve(stuLedOn);
  }
  function isStudioLed() { return stuLedOn; }
  function stuAplicaNaCena() { novaDevolve(); stuLinhas(true); stuEnvNaCena(true); stuMontaSombras(); stuSolLiga(true); if (stuLedOn) stuLedMonta(); novaAplica(); }
  function stuSetPR(v) { if (v !== stuPR) { stuPR = v; renderer.setPixelRatio(v); } }
  function stuDesenha(anim) {
    const n = performance.now();
    const e = camera.matrixWorld.elements, pm = camera.projectionMatrix.elements;
    const sig = e[12].toFixed(4) + ',' + e[13].toFixed(4) + ',' + e[14].toFixed(4) + ',' + e[0].toFixed(4) + ',' + e[2].toFixed(4) + ',' + e[9].toFixed(4) + ',' + pm[0].toFixed(4) + ',' + pm[5].toFixed(4);
    if (sig !== stuUltCam) { stuUltCam = sig; stuMarca(); }
    const sob = stuSobreSig(); if (sob !== stuSobre) { stuSobre = sob; stuMarca(); }
    if (anim) stuMarca();
    if (stuGrupos !== currentGroups) { stuAplicaNaCena(); stuMarca(); }
    stuSombraSuja(anim);
    if (nova && nova.ativa) { novaDesenha(n); return; }
    const base = Math.min(window.devicePixelRatio || 1, 2);
    if (n < stuSujoAte) { stuSetPR(base); stuLedAcende(false); stuAtualizaSombras(); renderer.render(scene, camera); stuUltRender = n; return; }
    if (!stuHqFeito && n - stuUltMov > 300) {
      stuHqFeito = true; stuSetPR(Math.min((window.devicePixelRatio || 1) * 1.5, 3));
      stuLedAcende(true);
      stuAtualizaSombras(); stuRenderHQ(); stuUltRender = n; return;
    }
    // rede de segurança: algo mudou sem passar por evento (carga assíncrona)
    if (n - stuUltRender > 2000) { stuAtualizaSombras(); if (stuHqFeito) stuRenderHQ(); else renderer.render(scene, camera); stuUltRender = n; }
  }
  // OCLUSÃO DE AMBIENTE só no quadro parado (05/12, Matt: "melhorar quando o
  // mouse para, sem pesar"): SSAO (three r128, examples/js) escurece cantos,
  // encontros de peça e o fundo atrás de prateleira — 1 quadro só, ao parar.
  // As libs vêm do CDN no 1º uso; até lá (ou se falhar) o quadro é o normal.
  // Quadro parado = SSAO (cantos e encontros escurecem) + brilho de quina
  // (a quina "pega luz", como canto levemente arredondado) + grão fininho
  // (tira o ar de cor chapada). Tudo num shader só, 1 vez ao parar.
  const STU_AO_FORCA = 0.9, STU_BORDA = 0.07, STU_GRAO = 0.025;
  let stuAO = null, stuAOCarregando = false, stuAOFalhou = false;
  function stuAOCarrega() {
    if (stuAOCarregando || stuAOFalhou) return;
    stuAOCarregando = true;
    const base = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/';
    // ordem importa: SSAOPass estende THREE.Pass (EffectComposer.js)
    const lista = ['shaders/CopyShader.js', 'postprocessing/EffectComposer.js', 'math/SimplexNoise.js', 'shaders/SSAOShader.js', 'postprocessing/SSAOPass.js'];
    const um = (p) => new Promise((ok, erro) => {
      const s = document.createElement('script'); s.src = base + p; s.onload = ok; s.onerror = () => erro(new Error(p));
      document.head.appendChild(s);
    });
    const carrega = THREE.SSAOPass ? Promise.resolve() : (window.__legnoAOLibs || (window.__legnoAOLibs = lista.reduce((pr, p) => pr.then(() => um(p)), Promise.resolve())));
    carrega.then(() => { stuAOCarregando = false; if (stuOn) { stuHqFeito = false; stuUltMov = 0; } })
      .catch((e) => { stuAOCarregando = false; stuAOFalhou = true; window.__legnoAOLibs = null; console.warn('[estúdio] oclusão', e); });
  }
  const STU_AO_FS = 'uniform sampler2D tBeauty; uniform sampler2D tAO; uniform sampler2D tDepth; uniform sampler2D tNormal; uniform vec2 px; uniform float forca; uniform float borda; uniform float grao; varying vec2 vUv;\n'
    + 'float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }\n'
    + 'void main(){ vec4 b = texture2D(tBeauty, vUv); float d = texture2D(tDepth, vUv).x;\n'
    + ' if (d >= 0.99999) { gl_FragColor = linearToOutputTexel(b); return; }\n'
    + ' float ao = mix(1.0, texture2D(tAO, vUv).r, forca);\n'
    + ' vec3 n = texture2D(tNormal, vUv).xyz; float e = 0.0; vec2 o[4];\n'
    + ' o[0]=vec2(px.x,0.); o[1]=vec2(-px.x,0.); o[2]=vec2(0.,px.y); o[3]=vec2(0.,-px.y);\n'
    + ' for (int i=0;i<4;i++){ if (texture2D(tDepth, vUv+o[i]).x < 0.99999) e += length(texture2D(tNormal, vUv+o[i]).xyz - n); }\n'
    + ' e = clamp(e*0.6, 0.0, 1.0);\n'
    + ' vec3 c = b.rgb * ao + vec3(e * borda);\n'
    + ' c *= 1.0 + (h(vUv*1000.0) - 0.5) * grao;\n'
    + ' gl_FragColor = linearToOutputTexel(vec4(c, b.a)); }';   // o render target guarda linear; a tela é sRGB
  function stuAOMonta(w, h) {
    if (stuAO && stuAO.persp !== !!camera.isPerspectiveCamera) { try { stuAO.pass.dispose(); } catch (e) { /* ok */ } stuAO = null; }
    if (!stuAO) {
      if (!THREE.SSAOPass || !THREE.FullScreenQuad) return null;
      const pass = new THREE.SSAOPass(scene, camera, w, h);
      // profundidade de 16 bits fazia FAIXAS DIAGONAIS na parede (05/12) — 24/32 bits
      try { pass.normalRenderTarget.depthTexture.type = THREE.UnsignedIntType; } catch (e) { /* fica 16 */ }
      // o quadro de COR também estava em 16 bits: janela tracejada e riscos na parede (25/12)
      try { const dtc = new THREE.DepthTexture(w, h); dtc.type = THREE.UnsignedIntType; pass.beautyRenderTarget.depthTexture = dtc; } catch (e) { /* fica 16 */ }
      // halo do LED e sombra de contato não entram na conta de canto/quina
      const ov = pass.overrideVisibility.bind(pass), rv = pass.restoreVisibility.bind(pass);
      let escondidos = [];
      pass.overrideVisibility = function () {
        ov(); escondidos = [];
        pass.scene.traverse((o) => { if (o.visible && o.userData && (o.userData.stuLedHalo || o.userData.__stuSombra || o.userData.semSombra || o.isSprite)) { escondidos.push(o); o.visible = false; } });
      };
      pass.restoreVisibility = function () { rv(); escondidos.forEach((o) => { o.visible = true; }); escondidos = []; };
      const mat = new THREE.ShaderMaterial({
        uniforms: { tBeauty: { value: null }, tAO: { value: null }, tDepth: { value: null }, tNormal: { value: null },
          px: { value: new THREE.Vector2(1 / w, 1 / h) }, forca: { value: STU_AO_FORCA }, borda: { value: STU_BORDA }, grao: { value: STU_GRAO } },
        vertexShader: THREE.CopyShader.vertexShader, fragmentShader: STU_AO_FS, depthTest: false, depthWrite: false,
      });
      stuAO = { pass, mat, quad: new THREE.FullScreenQuad(mat), w, h, persp: !!camera.isPerspectiveCamera };
    }
    if (stuAO.w !== w || stuAO.h !== h) { stuAO.pass.setSize(w, h); stuAO.w = w; stuAO.h = h; }
    const u = stuAO.mat.uniforms, p = stuAO.pass;
    u.tBeauty.value = p.beautyRenderTarget.texture; u.tAO.value = p.blurRenderTarget.texture;
    u.tDepth.value = p.normalRenderTarget.depthTexture; u.tNormal.value = p.normalRenderTarget.texture;
    u.px.value.set(1 / w, 1 / h);
    return stuAO;
  }
  function stuRenderHQ() {
    if (!THREE.SSAOPass || stuAOFalhou) { stuAOCarrega(); renderer.render(scene, camera); return; }
    try {
      const db = renderer.getDrawingBufferSize(new THREE.Vector2());
      const ao = stuAOMonta(Math.max(1, db.x), Math.max(1, db.y));
      if (!ao) { renderer.render(scene, camera); return; }
      const p = ao.pass;
      p.scene = scene; p.camera = camera;
      // distâncias do SSAO são em profundidade normalizada (near..far)
      const faixa = Math.max(0.1, (camera.far || 100) - (camera.near || 0.01));
      p.kernelRadius = 0.12; p.minDistance = 0.006 / faixa; p.maxDistance = 0.3 / faixa;
      p.output = THREE.SSAOPass.OUTPUT.Blur; p.renderToScreen = true;
      p.render(renderer, null);
      renderer.setRenderTarget(null);
      ao.quad.render(renderer);
    } catch (e) { stuAOFalhou = true; console.warn('[estúdio] oclusão', e); renderer.render(scene, camera); }
  }
  // ==========================================================================
  // LUZ NOVA (2026-12-25, Matt: "o que você faria pra melhorar o efeito
  // studio?") — opção À PARTE da Versão estúdio, botão só pro ADMIN
  // (portal-71). Desligada (stuNovaOn = false) nada aqui roda e o estúdio dos
  // dealers continua igual. Como funciona:
  //  - mexendo: 1 sol de lado (sombra) + luz geral; leve;
  //  - PARADO: soma NOVA_N quadros num buffer, cada um com o sol e o "céu" num
  //    ponto um pouco diferente e a câmera deslocada menos de 1 pixel. A média
  //    dá sombra macia de verdade, canto escurecido e borda lisa. Vai aos
  //    poucos (poucos ms por quadro) e para no 1º movimento;
  //  - curva de tom que segura o branco (não estoura) sem lavar a cor;
  //  - COR LISA: o editor usa o hex da chapa sem converter de sRGB, por isso
  //    ela aparece mais clara que a cadastrada. Aqui converte (e desfaz ao
  //    desligar). Cor com foto de textura não muda.
  // O LED do projeto acende junto (25/12). Só o modo apresentação tira a luz nova de cena.
  // ==========================================================================
  // LUZES DO CÔMODO (25/12, Matt: closet fechado ficou escuro; "mais de uma luz,
  // amarela, aconchegante, sem estourar, sem o perigo de ficar escondida atrás
  // de um cabinet"): novaPlanta acha o piso livre e espalha 2 ou 3 luzes quentes
  // de teto ali ("sempre 2 ou 3 pontos, como uma casa real"). Não é IA nem sorteio: é conta em cima da planta, então o mesmo
  // projeto dá sempre o mesmo resultado. Ambiente aberto (já claro) usa bem
  // menos; fechado usa mais (novaFechado mede quanto do céu os móveis tapam).
  const NOVA_LAMP = 0.62, NOVA_LAMP_COR = 0xffd9a6;
  const NOVA_N = 48, NOVA_SOL = 1.12, NOVA_CEU = 0.98, NOVA_CONE = 0.045;
  const NOVA_TOM = 'vec3 novaTom(vec3 c){ float m=max(c.r,max(c.g,c.b)); const float K=.78; if(m>K){ float n=K+(1.-K)*(1.-exp(-(m-K)/(1.-K))); c*=n/m; c=mix(c,vec3(n),clamp((m-1.)*.35,0.,.6)); }'
    + ' vec3 d=pow(max(c,vec3(0.)),vec3(1./2.2)); return mix(d,d*d*(3.-2.*d),.32); }\n';
  let stuNovaOn = false, nova = null, novaInfo = { ms: 0, amostras: 0 };
  function novaPode() { return stuNovaOn && stuOn && !apresOn && renderer.capabilities.isWebGL2; }
  let stuTetoOn = true; // luzes de teto (botão próprio no menu Vista)
  function novaHalton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
  function novaAmbiente() {
    // caixa neutra com 2 janelas claras de lado: é o que o metal reflete
    const s = new THREE.Scene(), lixo = [];
    const p = (geo, cor, f, x, y, z, rx, ry, lado) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(cor).multiplyScalar(f), side: lado }));
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); lixo.push(m);
    };
    p(new THREE.BoxGeometry(12, 7, 12), 0x8d857a, 1, 0, 0, 0, 0, 0, THREE.BackSide);
    p(new THREE.PlaneGeometry(3, 4), 0xffffff, 5, 5.9, 0.6, 1.5, 0, -Math.PI / 2, THREE.DoubleSide);
    p(new THREE.PlaneGeometry(2.6, 4), 0xffffff, 5, 5.9, 0.6, -2.6, 0, -Math.PI / 2, THREE.DoubleSide);
    p(new THREE.PlaneGeometry(7, 3), 0xfff6ea, 2.6, 0, 0.8, 5.9, 0, Math.PI, THREE.DoubleSide);
    p(new THREE.PlaneGeometry(9, 9), 0xffffff, 1.5, 0, 3.4, 0, Math.PI / 2, 0, THREE.DoubleSide);
    p(new THREE.PlaneGeometry(12, 12), 0xa98d6d, 0.7, 0, -3.4, 0, -Math.PI / 2, 0, THREE.DoubleSide);
    const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.06);
    pm.dispose(); lixo.forEach((m) => { m.geometry.dispose(); m.material.dispose(); });
    return rt;
  }
  function novaQuad(uniforms, fs, extra) {
    const m = new THREE.ShaderMaterial(Object.assign({ uniforms, fragmentShader: fs, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }' }, extra || {}));
    m.toneMapped = false;
    const me = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); me.frustumCulled = false;
    const s = new THREE.Scene(); s.add(me);
    return { s, m };
  }
  function novaMonta() {
    if (nova) return nova;
    // curva de tom do quadro "mexendo" (a mesma do quadro parado). Exposição
    // negativa = devolve a cor crua, pra somar os quadros em luz linear.
    const alvoTxt = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
    if (THREE.ShaderChunk.tonemapping_pars_fragment.indexOf(alvoTxt) >= 0) {
      THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(alvoTxt,
        NOVA_TOM + 'vec3 CustomToneMapping( vec3 color ) { if (toneMappingExposure < 0.) return color; return pow(novaTom(color * toneMappingExposure), vec3(2.2)); }');
    }
    const luz = (cor, f, mapa) => {
      const l = new THREE.DirectionalLight(cor, f); l.castShadow = true; l.shadow.mapSize.set(mapa, mapa);
      l.shadow.bias = mapa > 1024 ? -0.0001 : -0.00015; l.shadow.normalBias = mapa > 1024 ? 0.004 : 0.006; l.userData.stuNova = true; return l;
    };
    nova = { sol: luz(0xffedd6, NOVA_SOL, 2048), ceu: luz(0xf3f6ff, 0, 1024), amb: new THREE.HemisphereLight(0xffffff, 0xd9c3a8, 0.5),
      env: novaAmbiente(), mats: new Map(), malhas: [], luzes: [], linhas: null, ativa: false, i: -1, t0: 0, w: 0, h: 0, fundo: null,
      alvo: new THREE.Vector3(), tam: 4, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), rtQ: null, rtA: null };
    nova.amb.userData.stuNova = true;
    // SOMBRA COLADA NA PRATELEIRA (25/12, Matt: "a sombra tá mais baixa do que deveria,
    // não alinha com o final da prateleira"): nas luzes de teto a folga do bias cresce com
    // distância² / near: -0.0025 com near 0.05 dava uns 20 cm a 2 m. Folga ~20x menor e mapa
    // 2048 (o mapa maior é que segura as listras). Não aumentar o bias pra tirar listra.
    const sp = new THREE.SpotLight(NOVA_LAMP_COR, 0, 7, 1.31, 0.75, 1.1); // luz de teto quente, 1 só passeando pelas posições
    sp.castShadow = true; sp.shadow.mapSize.set(2048, 2048); sp.shadow.bias = -0.00016; sp.shadow.normalBias = 0.006; sp.shadow.camera.near = 0.08; sp.shadow.camera.far = 8; sp.userData.stuNova = true;
    const tt = new THREE.SpotLight(0xffecd4, 0, 10, 1.52, 0.06, 0.8); // o teto inteiro devolvendo luz
    tt.castShadow = true; tt.shadow.mapSize.set(2048, 2048); tt.shadow.bias = -0.00013; tt.shadow.normalBias = 0.008; tt.shadow.camera.near = 0.05; tt.shadow.camera.far = 9; tt.userData.stuNova = true;
    nova.teto = tt;
    nova.spot = sp; nova.planta = { lamp: [], fechado: 0 }; nova.plantaSig = null; nova.ganho = 1;
    // FRESTA (25/12, Matt: "o espaçamento entre as frentes de gaveta não pega
    // luz, devia ficar escuro; claro assim parece desenho animado"): o mapa de
    // sombra não enxerga um vão de 3 mm. Aqui, pela profundidade de cada
    // amostra: ponto com os DOIS lados mais perto da câmera, na mesma profundidade um do outro, e vão de até ~2,5 cm
    // = fresta; quanto mais funda que larga, mais escura (canto comum quase não muda).
    nova.soma = novaQuad({ t: { value: null }, d: { value: null }, px: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2(0.01, 200) }, tp: { value: 0.001 } },
      'varying vec2 v; uniform sampler2D t; uniform highp sampler2D d; uniform vec2 px; uniform vec2 nf; uniform float tp;\n'
      + 'float z(vec2 p){ float q=texture2D(d,p).x; return nf.x*nf.y/(nf.y-q*(nf.y-nf.x)); }\n'
      + 'float eixo(vec2 e,float z0){ float o=0.; for(int k=1;k<=6;k++){ float f=float(k),w=f*tp*z0; if(k>1&&w>.0125) break; float za=z(v+e*f),zb=z(v-e*f),m=z0-max(za,zb); if(m>.002&&abs(za-zb)<.004+.5*w) o=max(o,smoothstep(.6,2.2,m/(2.*w))*(1.-smoothstep(.35,.7,m))); } return o; }\n'
      + 'void main(){ vec4 c=texture2D(t,v); vec3 r=min(c.rgb,vec3(6.)); if(c.a>.5){ float z0=z(v); if(z0<30.&&tp*z0<.02){ float o=max(eixo(vec2(px.x,0.),z0),eixo(vec2(0.,px.y),z0)); r*=1.-.93*o; } } gl_FragColor=vec4(r,c.a); }',
      { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    nova.fim = novaQuad({ t: { value: null }, k: { value: 1 }, g: { value: 1 } }, 'varying vec2 v; uniform sampler2D t; uniform float k; uniform float g;\n' + NOVA_TOM
      + 'float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }\n'
      + 'void main(){ vec4 c=texture2D(t,v)*k; float a=clamp(c.a,0.,1.); if(a<.001){ gl_FragColor=vec4(0.); return; } vec3 r=novaTom(c.rgb/a*g)+(h(v*917.)-.5)/220.; gl_FragColor=vec4(clamp(r,0.,1.)*a,a); }',
      { blending: THREE.NoBlending });
    return nova;
  }
  // FRESTA ENTRE FRENTES (25/12): duas chapas no mesmo plano com vão de 1 a 6 mm
  // (gaveta/gaveta, porta/porta) ganham uma tira escura dentro do vão, 1,5 mm pra
  // trás da face. O mapa de sombra não enxerga 3 mm e a borda da frente de baixo
  // pegava luz (risco claro). Só na luz nova; some enquanto porta/gaveta anda.
  function novaFrestas() {
    if (nova.fr) { scene.remove(nova.fr); nova.fr.geometry.dispose(); nova.fr = null; }
    const eixo = ['x', 'y', 'z'], por = { x: [], y: [], z: [] }, box = new THREE.Box3();
    currentGroups.forEach((g) => {
      if (!g || !g.visible || (g.userData && g.userData.legnoLayer === 'paredes')) return;
      g.traverseVisible((o) => {
        if (!o.isMesh || !o.geometry || !o.material || !(Array.isArray(o.material) ? o.material[0] : o.material).isMeshStandardMaterial) return;
        const u = o.userData || {}; if (u.isHitboxProxy || u.semSombra || u.stuLedHalo || u.__stuSombra) return;
        // peça translúcida, de vidro ou só contorno: a tira escura apareceria solta, parecendo ferragem (Matt, 25/12)
        if ((Array.isArray(o.material) ? o.material : [o.material]).some((m) => m && (m.visible === false || (m.transparent && m.opacity < 0.9)))) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
        const t = eixo.map((e) => box.max[e] - box.min[e]), k = t.indexOf(Math.min(...t));
        if (t[k] < 0.008 || t[k] > 0.032 || t[(k + 1) % 3] < 0.05 || t[(k + 2) % 3] < 0.05) return;
        por[eixo[k]].push([box.min.clone(), box.max.clone()]);
      });
    });
    const pos = [], q = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
    eixo.forEach((e, n) => {
      const L = por[e].sort((a, b) => a[1][e] - b[1][e]), outros = [eixo[(n + 1) % 3], eixo[(n + 2) % 3]];
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j][1][e] - L[i][1][e] < 0.001; j++) {
        const A = L[i], B = L[j];
        if (Math.abs(A[0][e] - B[0][e]) > 0.001) continue;
        for (let k = 0; k < 2; k++) {
          const u = outros[k], v = outros[1 - k], a = A[0][u] < B[0][u] ? A : B, b = a === A ? B : A;
          const vao = b[0][u] - a[1][u], v0 = Math.max(A[0][v], B[0][v]), v1 = Math.min(A[1][v], B[1][v]);
          if (vao < 0.0008 || vao > 0.0065 || v1 - v0 < 0.03) continue;
          const mi = {}, ma = {}; mi[e] = Math.max(A[0][e], B[0][e]) + 0.0015; ma[e] = Math.min(A[1][e], B[1][e]) - 0.0015;
          mi[u] = a[1][u] - 0.0002; ma[u] = b[0][u] + 0.0002; mi[v] = v0; ma[v] = v1;
          const c = []; for (let w = 0; w < 8; w++) c.push([w & 1 ? ma.x : mi.x, w & 2 ? ma.y : mi.y, w & 4 ? ma.z : mi.z]);
          q.forEach((f) => pos.push(...c[f[0]], ...c[f[1]], ...c[f[2]], ...c[f[0]], ...c[f[2]], ...c[f[3]]));
        }
      }
    });
    if (!pos.length) return;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (!nova.frMat) nova.frMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.012, 0.01, 0.008), side: THREE.DoubleSide });
    nova.fr = new THREE.Mesh(geo, nova.frMat); nova.fr.raycast = function () {}; nova.fr.userData.semSombra = true; nova.fr.userData.stuNova = true;
    scene.add(nova.fr);
  }
  // Planta em quadradinhos de 10 cm: livre = tem piso embaixo e nada alto
  // (parede, armário) em cima. Só aceita luz a 35 cm ou mais de qualquer
  // obstáculo alto — vão atrás de armário nunca tem essa folga.
  function novaPlanta() {
    const P = 0.1, ALTO = 1.85, FOLGA = 0.35, paredes = [], pisos = [], caixas = [], box = new THREE.Box3(), tudo = new THREE.Box3();
    let teto = 0;
    scene.updateMatrixWorld();
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      const u = o.userData || {}, m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (u.isHitboxProxy || u.__stuSombra || u.stuLedHalo || u.stuNova || (m && m.transparent && m.opacity < 0.05)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      if (box.isEmpty() || !isFinite(box.min.x)) return;
      if (u.isRoomSurface) {
        if (u.roomSurfaceKind === 'floor') { pisos.push(o); tudo.union(box); }
        else if (box.max.y - box.min.y > 1) { paredes.push(o); teto = Math.max(teto, box.min.y + (box.max.y - box.min.y) / (o.scale.y || 1)); }
        return;
      }
      for (let q = o; q; q = q.parent) if (q.userData && q.userData.legnoLayer === 'cotas') return;
      caixas.push([box.min.x, box.max.x, box.min.z, box.max.z, box.min.y, box.max.y]);
      if (!pisos.length) { tudo.expandByPoint(box.min); tudo.expandByPoint(box.max); }
    });
    const vazio = { lamp: [], fechado: 0 };
    if (tudo.isEmpty()) return vazio;
    const temTeto = teto > 0 && pisos.length;
    if (!teto) teto = Math.max(2.4, tudo.max.y);
    const x0 = tudo.min.x, z0 = tudo.min.z, nx = Math.min(200, Math.ceil((tudo.max.x - x0) / P)), nz = Math.min(200, Math.ceil((tudo.max.z - z0) / P));
    if (nx < 3 || nz < 3) return vazio;
    const livre = new Uint8Array(nx * nz), ray = new THREE.Raycaster(), org = new THREE.Vector3(), baixo = new THREE.Vector3(0, -1, 0);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      org.set(x0 + (i + 0.5) * P, teto + 2, z0 + (j + 0.5) * P); ray.set(org, baixo);
      livre[j * nx + i] = (!pisos.length || ray.intersectObjects(pisos).length) && !ray.intersectObjects(paredes).length ? 1 : 0;
    }
    caixas.forEach((c) => {
      if (c[5] < ALTO) return;
      const a = Math.max(0, Math.floor((c[0] - x0) / P)), b = Math.min(nx - 1, Math.floor((c[1] - x0) / P)), e = Math.max(0, Math.floor((c[2] - z0) / P)), f = Math.min(nz - 1, Math.floor((c[3] - z0) / P));
      for (let j = e; j <= f; j++) for (let i = a; i <= b; i++) livre[j * nx + i] = 0;
    });
    // distância de cada quadradinho até o obstáculo (ou a beira) mais próximo
    const D = new Float32Array(nx * nz), d = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz) ? 0 : D[j * nx + i], V = Math.SQRT2;
    for (let k = 0; k < D.length; k++) D[k] = livre[k] ? 1e6 : 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (D[k]) D[k] = Math.min(D[k], d(i - 1, j) + 1, d(i, j - 1) + 1, d(i - 1, j - 1) + V, d(i + 1, j - 1) + V); }
    for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (D[k]) D[k] = Math.min(D[k], d(i + 1, j) + 1, d(i, j + 1) + 1, d(i + 1, j + 1) + V, d(i - 1, j + 1) + V); }
    const chao = [], cand = [];
    let melhor = 0;
    for (let k = 0; k < D.length; k++) melhor = Math.max(melhor, D[k] * P);
    if (melhor < 0.15) return vazio;
    const folga = Math.min(FOLGA, melhor * 0.8);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const v = D[j * nx + i] * P; if (v <= 0) continue;
      const pt = [x0 + (i + 0.5) * P, z0 + (j + 0.5) * P, v];
      if (v >= 0.15) chao.push(pt);
      if (v >= folga) cand.push(pt);
    }
    if (!cand.length || !chao.length) return vazio;
    // sempre 2 pontos; 3 quando o piso livre passa de 7 m²
    const area = chao.length * P * P, n = area > 7 ? 3 : 2;
    const lamp = [cand.reduce((a, b) => (b[2] > a[2] ? b : a))];
    while (lamp.length < n) { // a próxima vai pro ponto mais longe das que já existem
      let bom = null, md = -1;
      cand.forEach((c) => { const q = Math.min(...lamp.map((l) => Math.hypot(l[0] - c[0], l[1] - c[1]))); if (q > md) { md = q; bom = c; } });
      if (md < 0.35) break;
      lamp.push(bom);
    }
    for (let volta = 0; volta < 8; volta++) { // cada luz vai pro meio do pedaço de piso que ela atende
      const soma = lamp.map(() => [0, 0, 0]);
      chao.forEach((c) => { let q = 0, md = 1e9; lamp.forEach((l, k) => { const v = Math.hypot(l[0] - c[0], l[1] - c[1]); if (v < md) { md = v; q = k; } }); soma[q][0] += c[0]; soma[q][1] += c[1]; soma[q][2]++; });
      soma.forEach((m, k) => {
        if (!m[2]) return;
        const cx = m[0] / m[2], cz = m[1] / m[2]; let bom = null, md = 1e9;
        cand.forEach((c) => { const v = Math.hypot(c[0] - cx, c[1] - cz) - 0.25 * Math.min(c[2], 0.9); if (v < md) { md = v; bom = c; } });
        lamp[k] = bom;
      });
    }
    // quanto do céu e do sol os móveis/paredes tapam, visto de 1,2 m do chão
    const altas = caixas.filter((c) => c[5] > 1.3 && (c[1] - c[0]) * (c[3] - c[2]) > 0.02);
    const tapa = (x, z, dx, dy, dz) => altas.some((c) => {
      let a = 0.02, b = 12; const o = [x, 1.2, z], v = [dx, dy, dz], q = [[c[0], c[1]], [c[4], c[5]], [c[2], c[3]]];
      for (let e = 0; e < 3; e++) { if (Math.abs(v[e]) < 1e-6) { if (o[e] < q[e][0] || o[e] > q[e][1]) return false; continue; } let s = (q[e][0] - o[e]) / v[e], t = (q[e][1] - o[e]) / v[e]; if (s > t) { const w = s; s = t; t = w; } a = Math.max(a, s); b = Math.min(b, t); if (a > b) return false; }
      return true;
    });
    let tot = 0, tap = 0;
    lamp.forEach((l) => { for (let k = 0; k < 24; k++) { const az = k * Math.PI / 12, sen = k % 2 ? 0.35 : 0.55, cs = Math.sqrt(1 - sen * sen); tot++; if (tapa(l[0], l[1], cs * Math.cos(az), sen, cs * Math.sin(az))) tap++; } });
    return { lamp: lamp.map((l) => [l[0], teto - 0.12, l[1]]), fechado: tot ? tap / tot : 0,
      teto: temTeto ? teto : 0, piso: chao.map((c) => [c[0], c[1]]).length ? [tudo.min.x, tudo.max.x, tudo.min.z, tudo.max.z] : null, chao: chao.map((c) => [c[0], c[1]]) };
  }
  // TETO INVISÍVEL (25/12, Matt: "não tem sol dentro do quarto, só se tiver uma
  // janela... como se tivesse um teto transparente, bloqueando a luz e irradiando
  // a que sobe pra descer"): com a câmera DENTRO do ambiente (abaixo do teto) e a
  // luz do teto ligada, teto e paredes (inteiras, mesmo rebaixadas) tapam sol e
  // céu; o teto vira uma luz grande e suave (nova.teto); sol/céu só pelo vão de
  // janela. De cima (casinha aberta) ou com a luz do teto desligada: como era.
  const NOVA_TETO = 0.5, NOVA_DENTRO = 1.0;
  let lastJanelas = [];
  function novaDentro() {
    const p = nova.planta;
    return !!(stuTetoOn && p && p.teto && p.lamp.length && p.piso && p.piso.length && camera.position.y < p.teto - 0.02);
  }
  function novaTapa(on) {
    if (nova.tapa) { nova.tapa.forEach((m) => { scene.remove(m); if (m.userData.stuGeo) m.geometry.dispose(); }); nova.tapa = null; }
    if (!on) return;
    if (!nova.tapaMat) nova.tapaMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    const poe = (geo, meu) => { const m = new THREE.Mesh(geo, nova.tapaMat); m.castShadow = true; m.raycast = function () {}; m.userData = { stuNova: true, stuTapa: true, semSombra: true, stuGeo: !!meu }; scene.add(m); nova.tapa.push(m); return m; };
    nova.tapa = [];
    const pi = nova.planta.piso, x = pi[1] - pi[0] + 0.6, z = pi[3] - pi[2] + 0.6;
    poe(new THREE.BoxGeometry(x, 0.06, z), true).position.set((pi[0] + pi[1]) / 2, nova.planta.teto + 0.035, (pi[2] + pi[3]) / 2);
    const par = []; scene.traverse((o) => { if (o.isMesh && o.userData.isRoomSurface && o.userData.roomSurfaceKind !== 'floor') par.push(o); });
    par.forEach((o) => { const m = poe(o.geometry, false); m.position.copy(o.position); m.quaternion.copy(o.quaternion); }); // sem a escala: parede inteira
  }
  function novaPosLuz(l, dx, dy, dz) {
    const d = nova.tam * 1.6 + 3, k = d / (Math.hypot(dx, dy, dz) || 1);
    l.position.set(nova.alvo.x + dx * k, nova.alvo.y + dy * k, nova.alvo.z + dz * k);
    l.target.position.copy(nova.alvo); l.updateMatrixWorld(); l.target.updateMatrixWorld();
  }
  function novaMexendo() { // luzes do quadro leve (cena mexendo)
    nova.teto.intensity = 0; nova.teto.shadow.autoUpdate = false; nova.sol.intensity = NOVA_SOL; novaTapa(false);
    if (novaDentro()) { // dentro: 1 luz no meio do teto + luz geral, sem sol
      const L = nova.planta.lamp, m = L.reduce((a, b) => (Math.hypot(b[0] - camera.position.x, b[2] - camera.position.z) > Math.hypot(a[0] - camera.position.x, a[2] - camera.position.z) ? b : a));
      nova.sol.intensity = 0; nova.ceu.intensity = 0;
      nova.spot.position.set(m[0], m[1], m[2]); nova.spot.target.position.set(m[0], 0, m[2]); nova.spot.intensity = NOVA_LAMP * NOVA_DENTRO * 1.1;
      nova.amb.intensity = 0.8; nova.amb.color.setRGB(1, 0.95, 0.87); nova.i = -1;
      nova.sol.shadow.autoUpdate = nova.ceu.shadow.autoUpdate = false; nova.spot.shadow.autoUpdate = true; renderer.shadowMap.needsUpdate = true; return;
    }
    novaPosLuz(nova.sol, 0.8, 0.56, 0.3); nova.ceu.intensity = 0; nova.spot.intensity = 0;
    nova.amb.intensity = 0.42 + 0.3 * nova.planta.fechado; nova.amb.color.setRGB(1, 1 - 0.07 * nova.planta.fechado, 1 - 0.18 * nova.planta.fechado); nova.i = -1;
    [nova.sol, nova.ceu, nova.spot].forEach((l) => { l.shadow.autoUpdate = true; });
    renderer.shadowMap.needsUpdate = true;
  }
  // MADEIRADO SEM ESTOURAR (25/12, Matt: "a luz tá um pouco estourada nas madeiras...
  // White Tossini e Vicenza bem estourados; Honey, Natural, Beige e Chocolate um
  // pouquinho; no verde não"): a face iluminada saía uns 13% mais clara que a foto da
  // chapa. Aqui a FOTO madeirada (média com cor: canal maior - menor >= 34) recebe um pouco
  // menos de luz: clara 0,77, escura 0,92. Lisas (branco, cinza, verde, Cashemere) = 1.
  const novaMadeiraMemo = new WeakMap();
  function novaMadeira(map) {
    const im = map && map.image; if (!im || !im.width) return 1;
    if (novaMadeiraMemo.has(im)) return novaMadeiraMemo.get(im);
    let k = 1;
    try {
      const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 16, 16);
      const d = x.getImageData(0, 0, 16, 16).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) m[j] += d[i + j] / 256;
      const alto = Math.max(m[0], m[1], m[2]), baixo = Math.min(m[0], m[1], m[2]);
      if (alto - baixo >= 34 || (alto < 130 && alto - baixo >= 24)) k = 0.92 - 0.15 * Math.max(0, Math.min(1, (alto - 125) / 75));
    } catch (e) { k = 1; }
    novaMadeiraMemo.set(im, k); return k;
  }
  function novaMateriais() {
    nova.malhas = [];
    scene.traverse((o) => {
      if (o.isLight || o.isSprite || !o.isMesh) return;
      const u = o.userData || {}, ms = Array.isArray(o.material) ? o.material : [o.material];
      if (u.isHitboxProxy || u.__stuSombra || u.stuLedHalo || u.stuTapa || !ms[0]) return;
      const some = ms.every((m) => m && m.transparent && m.opacity < 0.05), vidro = ms.every((m) => m && m.transparent && m.opacity < 0.6);
      if (some) return;
      nova.malhas.push([o, o.castShadow, o.receiveShadow]);
      o.castShadow = !u.isRoomSurface && !vidro && !u.semSombra; // parede/teto só recebem
      o.receiveShadow = !u.semSombra;
      ms.forEach((m) => {
        if (!m || !m.isMeshStandardMaterial) return;
        const painel = m.metalness === 0.05 && m.roughness === 0.85, metal = m.metalness === 0.75 && m.roughness === 0.32;
        let g = nova.mats.get(m);
        if (!g) {
          // PUXADOR E CABIDE (25/12, Matt: "refletem mais do que deveria; o brilho tem que
          // ser concentrado e o resto absorvido"): a cor estava sem converter (preto virava
          // cinza) e o ambiente inteiro refletia. Escuro = pintura fosca: absorve e só dá um
          // brilho curto onde a luz bate; dourado/rosé = metal de verdade.
          let pux = false; for (let q = o; q && !pux; q = q.parent) pux = !!(q.userData && q.userData.puxador);
          const lum = m.color.r * 0.3 + m.color.g * 0.6 + m.color.b * 0.1, cabide = !pux && m.metalness === 0.6 && m.roughness === 0.45 && lum < 0.25;
          g = { r: m.roughness, e: m.envMapIntensity, map: m.envMap, conv: null, orig: null, lisa: (painel || metal || pux || cabide) && !m.map && !(m.userData && m.userData.legnoFiel) };
          if (pux || cabide) {
            g.pux = { met: m.metalness, bump: m.bumpMap, bs: m.bumpScale, enc: m.map ? m.map.encoding : null, cor: m.map ? m.color.clone() : null };
            const escuro = m.map ? !!m.userData.puxEscuro : lum < 0.25;
            if (m.map) { m.map.encoding = THREE.sRGBEncoding; m.map.needsUpdate = true; m.bumpMap = m.map; m.bumpScale = 0.0005; if (escuro) m.color.setScalar(0.5); }
            m.metalness = escuro ? 0.1 : 0.95; m.roughness = escuro ? (m.map ? 0.5 : cabide ? 0.42 : 0.36) : (m.map ? 0.42 : 0.28);
            g.envPux = escuro ? 0.2 : 0.9;
          }
          nova.mats.set(m, g);
          if (u.isRoomSurface) { m.envMapIntensity = u.roomSurfaceKind === 'floor' ? 0.16 : 0.03; if (u.roomSurfaceKind === 'floor') m.roughness = Math.min(m.roughness, 0.36); }
          else if (g.pux) m.envMapIntensity = g.envPux;
          else { m.envMapIntensity = m.metalness > 0.5 ? 1 : 0.1; if (m.envMap && m.metalness <= 0.5) m.envMap = null; if (painel) m.roughness = 0.52; }
        }
        // a foto pode chegar depois: confere a cada parada
        if (painel && m.map) g.painel = true;
        if (g.painel && !g.mad && !g.pux && !u.isRoomSurface && m.map) { const k = novaMadeira(m.map); if (k < 1) { g.mad = { cor: m.color.clone() }; m.color.multiplyScalar(k); m.roughness = 0.72; } }
        // cor lisa: hex sRGB → linear (trocou de cor no meio = converte de novo)
        if (g.lisa && (!g.conv || !g.conv.equals(m.color))) { g.orig = m.color.clone(); m.color.convertSRGBToLinear(); g.conv = m.color.clone(); }
        m.needsUpdate = true;
      });
    });
    if (!nova.linhas) nova.linhas = new THREE.LineBasicMaterial({ color: new THREE.Color(0x2a251f).convertSRGBToLinear(), transparent: true, opacity: 0.1 }); // em linear: sem converter, várias linhas juntas na fresta saíam BEGE claro
    if (stuLinhaMat) currentGroups.forEach((g) => g && g.traverse((o) => { if (o.material === stuLinhaMat) o.material = nova.linhas; }));
  }
  function novaAplica() {
    if (!novaPode()) return;
    novaMonta();
    if (nova.ativa) novaDevolve();
    nova.ativa = true;
    nova.luzes = [];
    scene.traverse((o) => { if (o.isLight && !o.userData.stuNova && stuLedLuzes.indexOf(o) < 0) { nova.luzes.push([o, o.visible]); o.visible = false; } });
    nova.alvo.copy(lastFitTarget || new THREE.Vector3(0, 1, 1));
    nova.tam = Math.max(lastFitTotalWidth || 4, lastFitMaxDepth || 4, 3);
    const r = nova.tam * 0.8 + 0.7;
    [nova.sol, nova.ceu].forEach((l) => {
      const c = l.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 0.1; c.far = nova.tam * 4 + 10; c.updateProjectionMatrix();
      scene.add(l); scene.add(l.target);
    });
    scene.add(nova.amb); scene.add(nova.spot); scene.add(nova.spot.target); scene.add(nova.teto); scene.add(nova.teto.target);
    nova.plantaSig = null;
    nova.envAntes = scene.environment; scene.environment = nova.env.texture;
    if (stuSombras) stuSombras.visible = false; // a sombra de verdade substitui a mancha
    renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
    novaMateriais();
    scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m) m.needsUpdate = true; }); });
    novaMexendo();
  }
  function novaDevolve() { // desfaz tudo que novaAplica mexeu
    if (!nova || !nova.ativa) return;
    nova.ativa = false; nova.i = -1; novaTapa(false); novaAviso(null);
    if (nova.fr) { scene.remove(nova.fr); nova.fr.geometry.dispose(); nova.fr = null; }
    nova.luzes.forEach((x) => { x[0].visible = x[1]; }); nova.luzes = [];
    [nova.sol, nova.sol.target, nova.ceu, nova.ceu.target, nova.amb, nova.spot, nova.spot.target, nova.teto, nova.teto.target].forEach((o) => { if (o.parent) o.parent.remove(o); });
    nova.malhas.forEach((x) => { x[0].castShadow = x[1]; x[0].receiveShadow = x[2]; }); nova.malhas = [];
    nova.mats.forEach((g, m) => {
      m.roughness = g.r; m.envMapIntensity = g.e; m.envMap = g.map;
      if (g.pux) { m.metalness = g.pux.met; m.bumpMap = g.pux.bump; m.bumpScale = g.pux.bs; if (m.map) { m.map.encoding = g.pux.enc; m.map.needsUpdate = true; } if (g.pux.cor) m.color.copy(g.pux.cor); }
      if (g.mad) m.color.copy(g.mad.cor);
      if (g.conv && g.conv.equals(m.color)) m.color.copy(g.orig);
      m.needsUpdate = true;
    });
    nova.mats.clear();
    currentGroups.forEach((g) => g && g.traverse((o) => { if (o.material === nova.linhas) o.material = stuLinhaMat; }));
    scene.environment = nova.envAntes || null;
    if (stuSombras) stuSombras.visible = true;
    renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1;
    scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m) m.needsUpdate = true; }); });
    renderer.shadowMap.needsUpdate = true;
    [nova.rtQ, nova.rtA].forEach((t) => { if (t) t.dispose(); }); nova.rtQ = nova.rtA = null; nova.w = nova.h = 0;
  }
  function novaAlvos() {
    const db = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(1, db.x), h = Math.max(1, db.y);
    if (nova.rtQ && nova.w === w && nova.h === h) return;
    [nova.rtQ, nova.rtA].forEach((t) => { if (t) t.dispose(); });
    const gl = renderer.getContext(), f32 = !!(gl.getExtension('EXT_color_buffer_float') && gl.getExtension('EXT_float_blend'));
    const base = { format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType; // 16 bits riscava a parede
    nova.rtQ = new THREE.WebGLRenderTarget(w, h, Object.assign({ type: THREE.HalfFloatType, depthTexture: dt }, base));
    nova.rtA = new THREE.WebGLRenderTarget(w, h, Object.assign({ type: f32 ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false }, base));
    nova.w = w; nova.h = h;
  }
  function novaMostra() {
    nova.fim.m.uniforms.t.value = nova.rtA.texture; nova.fim.m.uniforms.k.value = 1 / nova.i; nova.fim.m.uniforms.g.value = nova.ganho;
    renderer.setRenderTarget(null); renderer.render(nova.fim.s, nova.cam);
  }
  // clareia um pouco SÓ se o quadro ficou escuro (nunca escurece): mede a média
  // do meio da tela no buffer somado, 1 vez por parada
  function novaMede() {
    nova.medido = true;
    try {
      const N = 24; if (!nova.rtM) nova.rtM = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false });
      if (!nova.med) nova.med = novaQuad({ t: { value: null }, k: { value: 1 } }, 'varying vec2 v; uniform sampler2D t; uniform float k; void main(){ vec4 c=texture2D(t,.1+v*.8)*k; float a=max(c.a,.001); vec3 r=c.rgb/a; gl_FragColor=vec4(pow(clamp(dot(r,vec3(.25,.6,.15)),0.,1.),1./2.2),0.,0.,c.a>.5?1.:0.); }', { blending: THREE.NoBlending });
      nova.med.m.uniforms.t.value = nova.rtA.texture; nova.med.m.uniforms.k.value = 1 / nova.i;
      renderer.setRenderTarget(nova.rtM); renderer.render(nova.med.s, nova.cam);
      const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(nova.rtM, 0, 0, N, N, px); renderer.setRenderTarget(null);
      let t = 0, q = 0; for (let k = 0; k < px.length; k += 4) if (px[k + 3] > 100) { t += px[k] / 255; q++; }
      if (q > 40) { nova.medio = t / q; nova.ganho = Math.max(nova.dentro ? 0.88 : 1, Math.min(1.42, /* era 1,7/1,8: chapa escura saía esbranquiçada */ Math.pow((nova.dentro ? 0.72 : 0.56) / Math.max(0.2, t / q), 2.2))); }
    } catch (e) { nova.ganho = 1; }
  }
  // amostra DENTRO do ambiente: ímpar = ponto de luz do teto + sol da janela;
  // par = um pedaço do teto + claridade da janela (2 mapas de sombra por vez)
  function novaAmostraDentro(i, a, b, c, d) {
    const L = nova.planta.lamp, C = nova.planta.chao, J = nova.jan, par = i % 2 === 0;
    [nova.sol, nova.ceu, nova.spot, nova.teto].forEach((l) => { l.shadow.autoUpdate = false; });
    if (!par || i === 1) {
      const q = L[(i >> 1) % L.length], ang = b * Math.PI * 2, rr = 0.24 * Math.sqrt(d);
      nova.spot.position.set(q[0] + rr * Math.cos(ang), q[1], q[2] + rr * Math.sin(ang)); nova.spot.target.position.set(q[0], 0, q[2]);
      nova.spot.shadow.autoUpdate = true;
      if (J.length) { const j = J[0], u = (a - 0.5) * 3.2 * NOVA_CONE, v = (c - 0.5) * 4 * NOVA_CONE; novaPosLuz(nova.sol, -j.ix * 0.8 - j.iz * 0.36 + u, 0.5 + v, -j.iz * 0.8 + j.ix * 0.36 + u); nova.sol.shadow.autoUpdate = true; }
    }
    if (par || i === 1) {
      const q = C[Math.min(C.length - 1, Math.floor(((i * 0.6180339) % 1) * C.length))];
      nova.teto.position.set(q[0] + (a - 0.5) * 0.1, nova.planta.teto - 0.04, q[1] + (c - 0.5) * 0.1); nova.teto.target.position.set(nova.teto.position.x, 0, nova.teto.position.z);
      nova.teto.shadow.autoUpdate = true;
      if (J.length) { const j = J[(i >> 1) % J.length], u = (b - 0.5) * 2.2, h = 0.05 + 0.9 * d; novaPosLuz(nova.ceu, -j.ix - j.iz * u, h, -j.iz + j.ix * u); nova.ceu.shadow.autoUpdate = true; }
    }
    [nova.spot, nova.spot.target, nova.teto, nova.teto.target].forEach((o) => o.updateMatrixWorld());
  }
  function novaAmostra() {
    const i = nova.i + 1, a = novaHalton(i, 2), b = novaHalton(i, 3), c = novaHalton(i, 5), d = novaHalton(i, 7);
    if (nova.dentro) novaAmostraDentro(i, a, b, c, d); else {
    novaPosLuz(nova.sol, 0.777 + (a - 0.5) * 3.2 * NOVA_CONE, 0.544 + (b - 0.5) * 4 * NOVA_CONE, 0.291 + (c - 0.5) * 3.2 * NOVA_CONE);
    const az = c * Math.PI * 2, sen = 0.3 + 0.68 * d, cs = Math.sqrt(1 - sen * sen); // céu inteiro, sem as luzes rasantes
    novaPosLuz(nova.ceu, cs * Math.cos(az), sen, cs * Math.sin(az));
    // sol e luz de teto se revezam: 2 mapas de sombra por amostra, como antes
    const L = nova.planta.lamp, par = i % 2 === 0 || !L.length;
    nova.sol.shadow.autoUpdate = par;
    if (L.length && (!par || i === 1)) {
      const q = L[(i >> 1) % L.length], ang = b * Math.PI * 2, rr = 0.24 * Math.sqrt(d);
      nova.spot.position.set(q[0] + rr * Math.cos(ang), q[1], q[2] + rr * Math.sin(ang)); nova.spot.target.position.set(q[0], 0, q[2]);
      nova.spot.updateMatrixWorld(); nova.spot.target.updateMatrixWorld();
    }
    nova.spot.shadow.autoUpdate = !par;
    }
    camera.setViewOffset(nova.w, nova.h, a - 0.5, b - 0.5, nova.w, nova.h);
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(nova.rtQ); renderer.clear(); renderer.render(scene, camera);
    camera.clearViewOffset();
    renderer.autoClear = false; renderer.setRenderTarget(nova.rtA);
    const us = nova.soma.m.uniforms;
    us.t.value = nova.rtQ.texture; us.d.value = nova.rtQ.depthTexture; us.px.value.set(1 / nova.w, 1 / nova.h); us.nf.value.set(camera.near, camera.far); us.tp.value = 2 / (camera.projectionMatrix.elements[5] * nova.h); renderer.render(nova.soma.s, nova.cam);
    renderer.autoClear = true; nova.i = i;
  }
  function novaLed() { // LED aceso junto; a luz do ambiente cai um pouco pra ele aparecer
    stuLedLuzes.forEach((l) => { if (l.userData.stuLedHalo) l.material.opacity = (l.userData.stuLedOpac != null ? l.userData.stuLedOpac : STU_LED_HALO_OPAC) * 0.8; else l.intensity = l.userData.stuLedForca * 1.7; });
    return stuLedOn && stuLedLuzes.length ? 0.8 : 1;
  }
  // aviso "calculando": a luz realista leva alguns segundos (25/12, liberada pra todos)
  function novaAviso(p) {
    let d = nova.aviso;
    if (p == null) { if (d) d.style.display = 'none'; return; }
    if (!containerEl) return;
    if (!d || d.parentNode !== containerEl) {
      d = nova.aviso = document.createElement('div');
      d.style.cssText = 'position:absolute;left:50%;bottom:18px;transform:translateX(-50%);padding:7px 14px;border-radius:999px;background:rgba(29,27,24,.82);color:#fff;font:600 12.5px/1.2 Inter,system-ui,sans-serif;pointer-events:none;z-index:6;white-space:nowrap';
      if (getComputedStyle(containerEl).position === 'static') containerEl.style.position = 'relative';
      containerEl.appendChild(d);
    }
    let l = 'en'; try { l = String(I18n.getLanguage() || 'en').slice(0, 2); } catch (e) { /* sem idioma */ }
    d.textContent = ({ pt: 'Calculando a luz… ', es: 'Calculando la luz… ' }[l] || 'Computing the light… ') + Math.round(p * 100) + '%';
    d.style.display = 'block';
  }
  function novaDesenha(n) {
    const comLed = novaLed();
    const base = Math.min(window.devicePixelRatio || 1, 2);
    if (n < stuSujoAte && n - stuUltMov < 300) { // mexendo: quadro leve
      if (nova.i !== -1) novaMexendo(); novaAviso(null);
      stuSetPR(base); renderer.toneMappingExposure = Math.min(1.25, nova.ganho); renderer.render(scene, camera); stuUltRender = n; return;
    }
    if (nova.i >= NOVA_N) { if (n - stuUltRender > 2000) { novaMostra(); stuUltRender = n; } return; }
    if (camera.view && camera.view.enabled) { renderer.render(scene, camera); return; }
    const exp = renderer.toneMappingExposure;
    try {
      if (nova.i < 0) { // começa a somar
        stuSetPR(base); novaMateriais(); novaAlvos(); nova.i = 0; nova.medido = false; nova.t0 = n;
        if (nova.plantaSig !== stuSombraSig) { nova.plantaSig = stuSombraSig; novaFrestas(); nova.planta = stuTetoOn ? novaPlanta() : { lamp: [], fechado: 0 }; }
        const fe = nova.planta.fechado, qt = nova.planta.lamp.length;
        // cada amostra acende UMA luz; × quantidade^0.75 (elas se sobrepõem)
        nova.ceu.intensity = NOVA_CEU * comLed; nova.sol.intensity = NOVA_SOL * comLed; nova.spot.intensity = NOVA_LAMP * Math.pow(qt, 0.75) * (0.25 + 1.15 * fe) * comLed;
        nova.amb.intensity = 0.04 + 0.2 * fe; nova.amb.color.setRGB(1, 1 - 0.07 * fe, 1 - 0.18 * fe);
        nova.dentro = novaDentro(); novaTapa(nova.dentro); nova.teto.intensity = 0;
        if (nova.dentro) {
          nova.jan = lastJanelas.slice().sort((p, q) => q.a - p.a);
          const tem = nova.jan.length ? 1 : 0;
          nova.sol.intensity = 1.5 * tem; nova.ceu.intensity = 0.8 * tem;
          nova.spot.intensity = NOVA_LAMP * NOVA_DENTRO * Math.pow(qt, 0.75) * 0.95 * comLed;
          nova.teto.intensity = NOVA_TETO * Math.pow(Math.max(1, nova.planta.chao.length * 0.01 / 4), 0.5) * 2.3 * comLed;
          nova.amb.intensity = 0.36; nova.amb.color.setRGB(1, 0.94, 0.86);
        }
        const cor = renderer.getClearColor(new THREE.Color()), alfa = renderer.getClearAlpha();
        renderer.setRenderTarget(nova.rtA); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.setClearColor(cor, alfa);
      }
      renderer.toneMappingExposure = -1;
      const t = performance.now();
      do { novaAmostra(); } while (nova.i < NOVA_N && performance.now() - t < 10 && nova.i % 4);
      if (nova.i >= 12 && !nova.medido) novaMede();
      if (nova.i >= 12) novaMostra();
      if (n - nova.t0 > 700) novaAviso(nova.i / NOVA_N);
      if (nova.i >= NOVA_N) { novaAviso(null); novaInfo = { ms: Math.round(performance.now() - nova.t0), amostras: nova.i, luzes: nova.planta.lamp.map((l) => l.map((v) => +v.toFixed(2))), fechado: +nova.planta.fechado.toFixed(2), ganho: +nova.ganho.toFixed(2), medio: +(nova.medio || 0).toFixed(2), dentro: !!nova.dentro, janelas: nova.dentro ? nova.jan.length : 0 }; }
      stuUltRender = n;
    } catch (e) {
      console.warn('[estúdio] luz nova', e); renderer.setRenderTarget(null); renderer.autoClear = true;
      if (camera.view) camera.clearViewOffset(); stuNovaOn = false; novaDevolve(); stuMarca(); return;
    } finally { renderer.toneMappingExposure = exp < 0 ? 1 : exp; renderer.setRenderTarget(null); }
  }
  function setStudioNova(on) {
    stuNovaOn = !!on;
    if (!on) { novaDevolve(); if (stuOn) stuMarca(); return Promise.resolve(false); }
    if (!stuOn) return setStudioMode(true).then(() => !!(nova && nova.ativa));
    novaAplica(); stuMarca();
    return Promise.resolve(!!(nova && nova.ativa));
  }
  function isStudioNova() { return stuNovaOn; }
  function setStudioTeto(on) { stuTetoOn = !!on; if (nova && nova.ativa) { nova.plantaSig = null; nova.ganho = 1; stuMarca(); } return stuTetoOn; }
  function isStudioTeto() { return stuTetoOn; }
  function studioNovaInfo() { return novaInfo; }
  function setStudioMode(on) {
    if (!renderer || !scene) return Promise.resolve(false);
    if (!on) {
      if (!stuOn) return Promise.resolve(false);
      novaDevolve();
      stuOn = false; stuEventos(false);
      if (stuMgrOrig) { THREE.DefaultLoadingManager.onLoad = stuMgrOrig[0]; THREE.DefaultLoadingManager.onProgress = stuMgrOrig[1]; stuMgrOrig = null; }
      scene.background = new THREE.Color(0xffffff);
      if (containerEl && stuFundoCss !== null) { containerEl.style.background = stuFundoCss; stuFundoCss = null; }
      if (!apresOn) scene.environment = null;
      if (stuLuzesOrig) { stuLuzesOrig.forEach((x) => { x[0].intensity = x[1]; x[0].color.copy(x[2]); if (x[3]) x[0].groundColor.copy(x[3]); }); stuLuzesOrig = null; }
      stuLinhas(false); stuEnvNaCena(false);
      if (stuSombras) { scene.remove(stuSombras); stuSombras = null; stuMapa = null; }
      stuSolLiga(false);
      stuLedTira();
      stuGrupos = null;
      stuSetPR(Math.min(window.devicePixelRatio || 1, 2));
      return Promise.resolve(false);
    }
    if (stuOn) return Promise.resolve(true);
    return apresCarregaLibs().catch(() => null).then(() => {
      stuOn = true;
      // fundo: degradê no contêiner atrás do canvas (o renderer já é alpha)
      scene.background = null;
      if (containerEl) { stuFundoCss = containerEl.style.background || ''; containerEl.style.background = 'radial-gradient(120% 90% at 45% 30%, #fbfaf8 0%, #ece9e4 55%, #d9d5ce 100%)'; }
      // luz quente e mais contraste + reflexo leve de estúdio
      stuLuzesOrig = [];
      scene.children.forEach((o) => {
        if (!o.isLight || o === apresSol) return;
        stuLuzesOrig.push([o, o.intensity, o.color.clone(), o.groundColor ? o.groundColor.clone() : null]);
        if (o.isHemisphereLight) { o.intensity *= 0.72; o.color.set(0xfff4e6); o.groundColor.set(0x8f8676); }
        else if (o.intensity >= 0.4) { o.intensity *= 1.45 * STU_SOL_TIRA; o.color.set(0xffeed8); }
        else { o.intensity *= 0.5; o.color.set(0xe8eef7); }
      });
      if (THREE.RoomEnvironment && !apresOn) {
        if (!stuEnvRT) { const pm = new THREE.PMREMGenerator(renderer); stuEnvRT = pm.fromScene(new THREE.RoomEnvironment(), 0.04); pm.dispose(); }
        scene.environment = stuEnvRT.texture;
      }
      const mgr = THREE.DefaultLoadingManager;
      stuMgrOrig = [mgr.onLoad, mgr.onProgress];
      mgr.onLoad = function () { stuMarca(); if (stuMgrOrig && stuMgrOrig[0]) stuMgrOrig[0].apply(this, arguments); };
      mgr.onProgress = function () { stuMarca(); if (stuMgrOrig && stuMgrOrig[1]) stuMgrOrig[1].apply(this, arguments); };
      stuEventos(true);
      stuAplicaNaCena(); stuMarca();
      return true;
    });
  }
  function isStudioMode() { return stuOn; }
  function isPresentationMode() { return apresOn; }

  // ==========================================================================
  // FILME DO PROJETO (2026-12-26, portal-84-video.js). Matt: "um vídeo fazendo
  // algumas tomadas, porta abrindo, porta fechando, LED acendendo… do ambiente
  // real". Quadro a quadro: quem manda na câmera, nas portas e no LED é o
  // portal-84; aqui só desenha UM quadro na qualidade do estúdio parado. Com
  // filme != null o animate() não desenha nem anima. filmeFim devolve tudo.
  // ==========================================================================
  let filme = null;
  function filmePronto() { // libs do quadro parado (sombra dos cantos) carregam sob demanda
    if ((nova && nova.ativa) || THREE.SSAOPass || stuAOFalhou) return true;
    stuAOCarrega(); return false;
  }
  function filmeComeca(w, h) {
    if (!renderer || !stuOn || filme) return false;
    const tam = renderer.getSize(new THREE.Vector2());
    filme = { w, h, tam, pr: renderer.getPixelRatio(), aspecto: camera.aspect, fundo: scene.background, fov: camera.fov,
      pos: camera.position.clone(), alvo: controls ? controls.target.clone() : new THREE.Vector3(),
      abre: currentOpenables.map((op) => (op.kind === 'hinge' ? op.currentAngle : op.currentOffset)), ops: currentOpenables, escondidos: [], sig: '' };
    // contorno de seleção não aparece no filme (parede e piso têm o mesmo nome e ficam)
    scene.children.forEach((c) => { if (c.name === 'ar-export-exclude' && c.visible && (c.isLine || c.isLineSegments)) { c.visible = false; filme.escondidos.push(c); } });
    renderer.setPixelRatio(1); stuPR = 1; renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    scene.background = new THREE.Color(0xece9e4);
    if (stuGrupos !== currentGroups) stuAplicaNaCena();
    if (nova && nova.ativa) filmeLuzes();
    return true;
  }
  // Luz realista em UMA passada: a versão parada soma 48 quadros (40 s num
  // projeto grande); aqui o sol vira 2 luzes e o céu 5, cada uma com o seu mapa
  // de sombra guardado. Quadro sem porta andando não refaz sombra nenhuma.
  function filmeLuzes() {
    novaMexendo(); if (nova.fr) nova.fr.visible = false;
    const pl = stuTetoOn ? novaPlanta() : { lamp: [], fechado: 0 }, fe = pl.fechado || 0, r = nova.tam * 0.8 + 0.7;
    filme.nova = []; filme.forca = new Map(); filme.vez = 0; filme.falta = 99;
    [nova.sol, nova.ceu, nova.spot, nova.teto].forEach((l) => { filme.nova.push([l, l.visible]); l.visible = false; });
    filme.luz = [];
    const poe = (l, f, vale) => { l.userData.stuNova = true; l.castShadow = true; l.shadow.autoUpdate = false; l.userData.filmeSempre = vale; scene.add(l); scene.add(l.target); filme.luz.push(l); filme.forca.set(l, f); l.intensity = f; };
    const dir = (cor, f, mapa, x, y, z, vale) => {
      const l = new THREE.DirectionalLight(cor, f); l.shadow.mapSize.set(mapa, mapa); l.shadow.bias = -0.0002; l.shadow.normalBias = 0.008;
      const c = l.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 0.1; c.far = nova.tam * 4 + 10; c.updateProjectionMatrix();
      novaPosLuz(l, x, y, z); poe(l, f, vale);
    };
    dir(0xffedd6, NOVA_SOL / 2, 2048, 0.8, 0.56, 0.27, true); dir(0xffedd6, NOVA_SOL / 2, 2048, 0.75, 0.52, 0.32, true);
    [[0.35, -0.6], [0.62, 0.9], [0.7, 2.7], [0.8, 4.2], [0.93, 5.6]].forEach((p) => { const c = Math.sqrt(1 - p[0] * p[0]); dir(0xf3f6ff, NOVA_CEU / 5, 1024, c * Math.cos(p[1]), p[0], c * Math.sin(p[1]), false); });
    const L = pl.lamp.slice(0, 2);
    L.forEach((q) => {
      const l = new THREE.SpotLight(NOVA_LAMP_COR, 0, 7, 1.31, 0.75, 1.1); l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0003; l.shadow.normalBias = 0.008; l.shadow.camera.near = 0.08; l.shadow.camera.far = 8;
      l.position.set(q[0], q[1], q[2]); l.target.position.set(q[0], 0, q[2]); poe(l, NOVA_LAMP * Math.pow(pl.lamp.length, 0.75) * (0.25 + 1.15 * fe) / L.length, false);
    });
    filme.amb = 0.06 + 0.22 * fe; nova.amb.color.setRGB(1, 1 - 0.07 * fe, 1 - 0.18 * fe);
  }
  // tudo que abre na cena, com centro e frente no mundo (fechado)
  function filmeAberturas() {
    scene.updateMatrixWorld(true);
    return currentOpenables.map((op, i) => {
      const cx = new THREE.Box3().setFromObject(op.group), c = cx.getCenter(new THREE.Vector3()), t = cx.getSize(new THREE.Vector3());
      const q = new THREE.Quaternion(); (op.group.parent || op.group).getWorldQuaternion(q);
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      return { i, tipo: op.kind, lado: op.hingeSide || null, ferragem: !!op.ferragem, slotId: op.slotId,
        c: { x: c.x, y: c.y, z: c.z }, n: { x: n.x, y: 0, z: n.z }, l: Math.hypot(t.x, t.z), a: t.y };
    });
  }
  // nada na frente entre os dois pontos? (ilha, parede, outro móvel)
  const filmeRaio = (typeof THREE !== 'undefined') ? new THREE.Raycaster() : null;
  function filmeLivre(de, ate) {
    const a = new THREE.Vector3(de.x, de.y, de.z), d = new THREE.Vector3(ate.x, ate.y, ate.z).sub(a), L = d.length();
    filmeRaio.set(a, d.normalize()); filmeRaio.near = 0.06; filmeRaio.far = L; filmeRaio.camera = camera; // sprite exige câmera no raio
    return !filmeRaio.intersectObjects(scene.children, true).some((h) => h.object.isMesh && h.object.visible && !(h.object.userData && h.object.userData.stuLedHalo));
  }
  // onde estão as fitas de LED (centro no mundo)
  function filmeLeds() {
    return stuLedLuzes.filter((l) => !l.userData.stuLedHalo).map((l) => { const p = l.getWorldPosition(new THREE.Vector3()); return { x: p.x, y: p.y, z: p.z, w: l.width || 0 }; });
  }
  function filmeQuadro(o) {
    if (!filme) return false;
    camera.position.set(o.pos.x, o.pos.y, o.pos.z);
    camera.up.set(0, 1, 0); camera.lookAt(o.alvo.x, o.alvo.y, o.alvo.z);
    if (o.fov && camera.isPerspectiveCamera && Math.abs(camera.fov - o.fov) > 0.001) { camera.fov = o.fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld(true);
    if (cutawayItens.length) aplicarRebaixoParedes();
    let mexeu = false;
    currentOpenables.forEach((op, i) => {
      const f = Math.max(0, Math.min(1, (o.abre && o.abre[i]) || 0));
      if (op.kind === 'hinge') {
        const g = openAngleFor(op.hingeSide, op.graus) * f;
        if (Math.abs(g - op.currentAngle) > 1e-5) {
          mexeu = true; op.currentAngle = g; op.targetAngle = g;
          if (op.hingeSide === 'top' || op.hingeSide === 'bottom') op.group.rotation.x = g; else op.group.rotation.y = g;
          if (op.group.userData && op.group.userData.updateStruts) op.group.userData.updateStruts();
        }
      } else if (op.kind === 'slide') {
        const d = op.distance * f;
        if (Math.abs(d - op.currentOffset) > 1e-5) { mexeu = true; op.currentOffset = d; op.targetOffset = d; op.group.position.z = op.baseZ + d; }
      }
    });
    if (filme.luz) {
      const Q = Math.max(0, Math.min(1, o.led || 0));
      novaLed();
      stuLedLuzes.forEach((l) => { l.visible = Q > 0; if (l.userData.stuLedHalo) l.material.opacity *= Q; else l.intensity *= Q; });
      const cai = stuLedLuzes.length ? 1 - 0.34 * Q : 1;
      filme.forca.forEach((f, l) => { l.intensity = f * cai; }); nova.amb.intensity = filme.amb * cai;
      // sombra: sol sempre que algo anda; céu e luz de teto uma por quadro; parou, refaz todas
      if (mexeu) filme.falta = filme.luz.length;
      else if (filme.falta > 0 && filme.falta !== 99) { filme.luz.forEach((l) => { l.shadow.needsUpdate = true; }); renderer.shadowMap.needsUpdate = true; filme.falta = 0; }
      if (filme.falta === 99) { filme.luz.forEach((l) => { l.shadow.needsUpdate = true; }); renderer.shadowMap.needsUpdate = true; filme.falta = 0; } else if (mexeu) {
        const resto = filme.luz.filter((l) => !l.userData.filmeSempre);
        filme.luz.forEach((l) => { if (l.userData.filmeSempre) l.shadow.needsUpdate = true; });
        if (resto.length) resto[filme.vez++ % resto.length].shadow.needsUpdate = true;
        renderer.shadowMap.needsUpdate = true;
      }
      renderer.toneMappingExposure = 1; renderer.setRenderTarget(null); renderer.render(scene, camera);
      return renderer.domElement;
    }
    if (mexeu || !filme.sig) { renderer.shadowMap.needsUpdate = true; filme.sig = 'ok'; }
    // LED de 0 a 1: apagado = luz cheia no ambiente; aceso = o mesmo do estúdio parado
    const L = Math.max(0, Math.min(1, o.led || 0));
    stuLedAcende(false);
    if (L > 0 && stuLedLuzes.length) {
      stuLedAcende(true);
      if (L < 1) {
        stuLedLuzes.forEach((l) => { if (l.userData.stuLedHalo) l.material.opacity *= L; else l.intensity *= L; });
        (stuLedEscuro || []).forEach((x) => { if (x[0] === 'env') return; const v = x[2] ? x[0].envMapIntensity : x[0].intensity, m = x[1] + (v - x[1]) * L; if (x[2]) x[0].envMapIntensity = m; else x[0].intensity = m; });
      }
    }
    stuAtualizaSombras();
    stuRenderHQ();
    return renderer.domElement;
  }
  function filmeFim() {
    if (!filme) return;
    const f = filme; filme = null;
    stuLedAcende(false);
    if (f.luz) {
      f.luz.forEach((l) => { scene.remove(l); scene.remove(l.target); if (l.shadow.map) l.shadow.map.dispose(); });
      f.nova.forEach((x) => { x[0].visible = x[1]; }); stuLedLuzes.forEach((l) => { l.visible = true; });
      if (nova.fr) nova.fr.visible = true; if (nova.ativa) { nova.plantaSig = null; novaMexendo(); }
    }
    if (f.ops === currentOpenables) currentOpenables.forEach((op, i) => {
      const v = f.abre[i] || 0;
      if (op.kind === 'hinge') { op.currentAngle = v; op.targetAngle = v; if (op.hingeSide === 'top' || op.hingeSide === 'bottom') op.group.rotation.x = v; else op.group.rotation.y = v; if (op.group.userData && op.group.userData.updateStruts) op.group.userData.updateStruts(); }
      else { op.currentOffset = v; op.targetOffset = v; op.group.position.z = op.baseZ + v; }
    });
    f.escondidos.forEach((c) => { c.visible = true; });
    scene.background = f.fundo;
    if (camera.isPerspectiveCamera) camera.fov = f.fov;
    camera.aspect = f.aspecto; camera.updateProjectionMatrix();
    camera.position.copy(f.pos); if (controls) { controls.target.copy(f.alvo); controls.update(); }
    renderer.setPixelRatio(f.pr); stuPR = f.pr; renderer.setSize(f.tam.x, f.tam.y);
    renderer.shadowMap.needsUpdate = true; stuMarca();
  }

  function animate() {
    if (!renderer) return;
    requestAnimationFrame(animate);
    if (filme) return;
    // modo apresentação: cena refeita (arrastar, trocar cor...) ganha sombra de novo
    if (apresOn && apresGrupos !== currentGroups && currentGroups.length) apresAplicaNaCena();
    if (controls) controls.update();
    if (cutawayItens.length) aplicarRebaixoParedes();
    let stuAnim = false;
    // Interpolação suave de porta/gaveta abrindo/fechando — mesma matemática
    // de viewer3d.js/animate() (mantida idêntica de propósito, mesmo "feel"
    // nos dois viewers).
    currentOpenables.forEach((op) => {
      if (op.kind === 'hinge') {
        const diff = op.targetAngle - op.currentAngle;
        if (Math.abs(diff) > 0.0005) {
          op.currentAngle += diff * 0.14; stuAnim = true;
          if (op.hingeSide === 'top' || op.hingeSide === 'bottom') op.group.rotation.x = op.currentAngle;
          else op.group.rotation.y = op.currentAngle;
          // pistão a gás acompanha a porta (ver viewer3d.js placeFlapHardware)
          if (op.group.userData && op.group.userData.updateStruts) op.group.userData.updateStruts();
        }
      } else if (op.kind === 'slide') {
        const diff = op.targetOffset - op.currentOffset;
        if (Math.abs(diff) > 0.0002) {
          op.currentOffset += diff * 0.14; stuAnim = true;
          op.group.position.z = op.baseZ + op.currentOffset;
        }
      }
    });
    // NÃO DESENHA O QUE NINGUÉM ESTÁ VENDO (2026-08-13). display:none não para
    // o requestAnimationFrame: os viewers escondidos (o painel "Visualizar 3D"
    // fechado, o viewer oculto das miniaturas) continuavam renderizando a cena
    // inteira a cada quadro e disputando a GPU com o viewer que está na tela.
    // Na aba Projetos são DUAS ou TRÊS instâncias vivas ao mesmo tempo, então
    // isso é o orçamento de quadro do que a pessoa está mexendo.
    //
    // Só o desenho é pulado — o rAF continua, o estado das portas/gavetas
    // continua convergindo, e nada muda pro snapshot: snapshot() chama
    // renderer.render() por conta própria antes de ler o pixel (é o que faz a
    // foto realista e a miniatura funcionarem com o canvas escondido).
    if (containerEl && (!containerEl.clientWidth || !containerEl.clientHeight)) return;
    if (stuOn) { stuDesenha(stuAnim); return; }
    renderer.render(scene, camera);
  }

  function disposeObject3D(obj) {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      // SÓ dispose de .map pros sprites de texto das medidas (canvas
      // EXCLUSIVO de cada label, criado direto aqui em makeTextSprite/
      // buildDimensionAnnotations — esse sim vaza se não descartar).
      // NUNCA pros materiais de peça (corpo/porta/prateleira/etc): o .map
      // deles vem do textureCache/coreTextureCache COMPARTILHADO de
      // viewer3d.js (ver loadTexture/coreTexture lá, usados por
      // Viewer3D.buildStandaloneAssembly) — dispor ele aqui invalida a
      // textura pra QUALQUER outra peça que ainda esteja usando o mesmo
      // cache (outro módulo do MESMO projeto, ou até o configurador de
      // módulo único, já que o cache é uma variável só, compartilhada entre
      // toda a aba). Foi exatamente isso que causou o crash "Error
      // allocating Texture2D" / "WebGLRenderer: Context Lost" ao abrir um
      // projeto grande (26/08): render() chama clearGroups() a cada
      // (re)desenho, que descartava a textura compartilhada que os
      // assemblies RECÉM-montados (via cache) ainda estavam usando.
      // viewer3d.js já documenta essa regra no comentário de
      // coreTextureCache ("disposeObject3D descarta MATERIAL, não textura")
      // — esta função quebrava essa premissa sem os dois arquivos saberem.
      const isLabelSprite = !!obj.isSprite;
      materials.forEach((m) => {
        if (isLabelSprite && m.map) m.map.dispose();
        m.dispose();
      });
    }
    (obj.children || []).forEach(disposeObject3D);
  }

  function clearGroups() {
    currentGroups.forEach((group) => {
      scene.remove(group);
      disposeObject3D(group);
    });
    currentGroups = [];
    cutawayItens = [];
    pisoItens = [];
  }

  // Material da peça original de rodapé, pra pintar a peça FUNDIDA igual —
  // sem isso a junção trocaria a cor/textura por um cinza genérico. mesh pode
  // ser o próprio Mesh (caso comum) ou um Group (giro de textura/conteúdo
  // especial) — desce até achar o primeiro Mesh de verdade, igual outros
  // pontos deste arquivo já fazem com objetos que podem vir dos dois jeitos.
  function pickBaseboardMaterial(obj) {
    if (!obj) return null;
    if (obj.isMesh && obj.material) return obj.material;
    let found = null;
    obj.traverse((o) => { if (!found && o.isMesh && o.material) found = o.material; });
    return found;
  }

  // Geometria-caixa (24 vértices) da peça original de um rodapé — é dela que
  // sai o UV já na escala física (ver copyBoxUVStretchedX).
  function pickBaseboardBoxGeometry(obj) {
    let found = null;
    if (!obj) return null;
    obj.traverse((o) => {
      if (found || !o.isMesh || !o.geometry || o.geometry.type !== 'BoxGeometry') return;
      const uv = o.geometry.attributes && o.geometry.attributes.uv;
      if (uv && uv.count === 24) found = o.geometry;
    });
    return found;
  }
  // Copia o UV de uma caixa `src` pra outra caixa `dst` que só difere no
  // COMPRIMENTO (eixo X), continuando a textura na mesma escala: em cada face
  // o UV é uma reta ao longo de X, então o vértice novo recebe o UV do antigo
  // mais (variação de UV por metro) × (quanto ele andou em X). Faces das
  // pontas (X constante) copiam igual. Funciona com o UV escalado a partir da
  // origem, em torno do centro (textura girada) e girado no buffer — não
  // precisa saber qual dos três foi usado. Sem `src` compatível não mexe.
  function copyBoxUVStretchedX(src, dst) {
    if (!src || !dst) return false;
    const ps = src.attributes && src.attributes.position, us = src.attributes && src.attributes.uv;
    const pd = dst.attributes && dst.attributes.position, ud = dst.attributes && dst.attributes.uv;
    if (!ps || !us || !pd || !ud || ps.count !== 24 || us.count !== 24 || pd.count !== 24 || ud.count !== 24) return false;
    for (let f = 0; f < 6; f++) {
      const i0 = f * 4;
      let du = 0, dv = 0;
      for (let k = 1; k < 4; k++) {
        const dx = ps.getX(i0 + k) - ps.getX(i0);
        if (Math.abs(dx) > 1e-9) { du = (us.getX(i0 + k) - us.getX(i0)) / dx; dv = (us.getY(i0 + k) - us.getY(i0)) / dx; break; }
      }
      for (let k = 0; k < 4; k++) {
        const i = i0 + k, anda = pd.getX(i) - ps.getX(i);
        ud.setXY(i, us.getX(i) + du * anda, us.getY(i) + dv * anda);
      }
    }
    ud.needsUpdate = true;
    if (src.userData && src.userData.uvRotated90) { dst.userData = dst.userData || {}; dst.userData.uvRotated90 = true; }
    return true;
  }

  // JUNÇÃO AUTOMÁTICA DE RODAPÉ ENTRE MÓDULOS VIZINHOS (migration 137,
  // pedido do Matt 2026-08-23): "o rodape toekick fica separado por modulo,
  // porem na pratica ele precisa se unir ate no maximo 2.7metros... substitui
  // os 2 por um so no tamanho total".
  //
  // Chamada DEPOIS que a lista de assemblies de uma fileira (Composição) ou
  // de uma parede (Projetos) já foi posicionada no mundo (group.position/
  // rotation já definitivos) — nunca antes, porque a peça fundida precisa da
  // posição REAL de cada módulo, não da posição local dentro de cada um.
  //
  // Não recalcula NADA da posição/rotação por conta própria (perigoso demais
  // pra reescrever aqui, com paredes em qualquer ângulo — migration 100,
  // "paredes desenhadas"): lê a posição/rotação MUNDO já resolvida de cada
  // peça de rodapé (getWorldPosition/getWorldQuaternion, Three.js de
  // verdade), e só estende a peça ao longo do PRÓPRIO eixo local dela — por
  // isso funciona igual em qualquer ângulo de parede sem precisar conhecer
  // alongDir/intoDir/rotationY aqui.
  //
  // Cada peça de rodapé é identificada em viewer3d.js (placePieceInBox, ramo
  // 'baseboard') via mesh.userData.baseboardGeom — ver comentário lá.
  // ==========================================================================
  // COTAS (02/09, pedido do Matt: "mostrar as cotas no projeto... quero
  // saber quanto tem de espaco na parede... entre 2 objetos inseridos. na
  // largura altura... quero ver as linhas apontando do meio do modulo ate
  // bater no proximo objeto. com a cota no meio dessa linha").
  //
  // Só entre módulos da MESMA parede (list já é só os assemblies dela,
  // mesmo escopo de applyBaseboardJoins abaixo) — 2 eixos: LARGURA (vizinho
  // mais próximo ao lado, na mesma faixa de altura) e ALTURA (vizinho mais
  // próximo em cima, na mesma faixa de largura). Chamada DEPOIS que a
  // posição/rotação de cada assembly já é definitiva (mesma exigência de
  // applyBaseboardJoins), porque lê group.position de verdade.
  //
  // Este arquivo não sabe de unidade nem preferência do usuário — só desenha
  // a LINHA (geometria de verdade, THREE.Line) + uma "âncora" invisível no
  // meio dela com a distância em mm (userData.dimGapMm). Quem lê essa âncora
  // e escreve o texto é refreshProjectDimensionLabels
  // (portal-06c-projetos-canvas-3d-acoes.js), do mesmo jeito que os botões
  // flutuantes do módulo selecionado já fazem (ViewerProjectEdit.worldToClient
  // a cada frame, ver refreshProjectSlotActions).
  //
  // ESCOPO DESTA RODADA: só módulos de PAREDE (list) — módulos de ILHA
  // (chão) e a Vista Superior (plano 2D, sistema de desenho totalmente
  // diferente, ver renderProjectCanvasTop em portal-06c) ficam de fora,
  // PENDENTE de uma 2ª rodada.
  // COTAS SÓ DO SELECIONADO (2026-10-14, Matt: "quero que esse botao
  // funciona apenas pra item selecionado ou grupo"). selIds = Set de slot ids
  // (módulo selecionado, ou o grupo/seleção múltipla inteira). Só os módulos
  // selecionados GERAM linha — os outros continuam contando como vizinho
  // (é até eles que a linha vai). Sem nada selecionado, nenhuma linha.
  // selIds null/undefined = comportamento antigo (todos), mantido por
  // segurança pra quem chamar sem a opção.
  // lastDimWalls guarda os dados de cada parede do último render, pra
  // refreshDimensionLines refazer SÓ as linhas quando a seleção muda — sem
  // remontar a cena inteira (selecionar não chama renderProjectCanvas).
  // COTA DA PAREDE CLICADA (15/12, Matt: "só deve aparecer as cotas quando eu
  // clicar em alguma das paredes" + "coloquei uma parede ligada nela, então a
  // régua deveria ser dividida e não pode atravessar a parede conectada").
  // selIds traz 'wall:N' quando a parede N está selecionada. Mede a face
  // interna canto a canto, quebrando nos trechos ocupados por outras paredes
  // que encostam nela (T), cada trecho com sua própria medida livre.
  function buildSelectedWallDims(selIds) {
    if (!selIds || !selIds.size) return;
    const OFF = 0.02, Y = 1.0, TICK = 0.04, TOL = 0.02;
    lastDimWalls.forEach((w) => {
      if (!w.into || !(w.wallW > 0.05) || !selIds.has('wall:' + w.wallIndex)) return;
      const L = w.wallW;
      const P0x = w.ox + w.into.x * OFF, P0z = w.oz + w.into.z * OFF;
      const cortes = [];
      lastDimWalls.forEach((v) => {
        if (v === w || !v.into || !(v.wallW > 0)) return;
        if (Math.abs(w.ax * v.ax + w.az * v.az) > 0.99) return; // paralela
        const t = v.thick || 0.15, Lv = v.wallW;
        // coords locais da outra parede: u ao longo dela, q pra dentro dela
        const u0 = (P0x - v.ox) * v.ax + (P0z - v.oz) * v.az, du = w.ax * v.ax + w.az * v.az;
        const q0 = (P0x - v.ox) * v.into.x + (P0z - v.oz) * v.into.z, dq = w.ax * v.into.x + w.az * v.into.z;
        let lo = -Infinity, hi = Infinity;
        const clip = (a0, d, mn, mx) => {
          if (Math.abs(d) < 1e-9) { if (a0 < mn || a0 > mx) { lo = 1; hi = 0; } return; }
          let s1 = (mn - a0) / d, s2 = (mx - a0) / d;
          if (s1 > s2) { const tmp = s1; s1 = s2; s2 = tmp; }
          lo = Math.max(lo, s1); hi = Math.min(hi, s2);
        };
        clip(u0, du, -TOL, Lv + TOL);
        clip(q0, dq, -t - 1e-6, 1e-6);
        lo = Math.max(lo, 0); hi = Math.min(hi, L);
        if (hi - lo > 0.005) cortes.push([lo, hi]);
      });
      cortes.sort((a, b) => a[0] - b[0]);
      const trechos = [];
      let cur = 0;
      cortes.forEach(([a, b]) => { if (a > cur) trechos.push([cur, a]); cur = Math.max(cur, b); });
      if (cur < L) trechos.push([cur, L]);
      const g = new THREE.Group();
      g.userData.legnoLayer = 'cotas';
      g.userData.isProjectDimGroup = true;
      const mat = new THREE.LineBasicMaterial({ color: 0x2b6cb0 });
      const ln = (a, b) => g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), mat));
      trechos.forEach(([a, b]) => {
        if (b - a < 0.03) return;
        const p1 = new THREE.Vector3(P0x + w.ax * a, Y, P0z + w.az * a);
        const p2 = new THREE.Vector3(P0x + w.ax * b, Y, P0z + w.az * b);
        ln(p1, p2);
        [p1, p2].forEach((p) => ln(p.clone().add(new THREE.Vector3(0, -TICK / 2, 0)), p.clone().add(new THREE.Vector3(0, TICK / 2, 0))));
        const anchor = new THREE.Object3D();
        anchor.position.copy(p1.clone().lerp(p2, 0.5));
        anchor.userData.dimGapMm = Math.round((b - a) * 10000) / 10;
        g.add(anchor);
      });
      // ALTURA (15/12, Matt: "só faltou mostrar a altura") — régua vertical
      // perto do começo da parede; inclinada (pé-direito diferente no fim)
      // ganha outra perto do fim.
      const vert = (s, h) => {
        if (!(h > 0.05)) return;
        const sx = P0x + w.ax * s + w.into.x * 0.01, sz = P0z + w.az * s + w.into.z * 0.01;
        const p1 = new THREE.Vector3(sx, 0, sz), p2 = new THREE.Vector3(sx, h, sz);
        ln(p1, p2);
        [p1, p2].forEach((p) => ln(p.clone().add(new THREE.Vector3(w.ax * -TICK / 2, 0, w.az * -TICK / 2)), p.clone().add(new THREE.Vector3(w.ax * TICK / 2, 0, w.az * TICK / 2))));
        const anchor = new THREE.Object3D();
        anchor.position.copy(p1.clone().lerp(p2, 0.5));
        anchor.userData.dimGapMm = Math.round(h * 10000) / 10;
        g.add(anchor);
      };
      const sIni = Math.min(0.15, L * 0.25);
      vert(sIni, w.ceil);
      if (w.ceilFim && Math.abs(w.ceilFim - w.ceil) > 0.001) vert(L - sIni, w.ceilFim);
      if (g.children.length) { scene.add(g); currentGroups.push(g); }
    });
  }

  function buildProjectDimensionLines(list, ax, az, ox, oz, wallWidthM, room, selIds, into) {
    if (!Array.isArray(list) || !list.length) return;
    if (selIds && !selIds.size) return;
    const alongDir = new THREE.Vector3(ax, 0, az);
    // Projeção escalar da ORIGEM da parede no próprio eixo dela — subtraindo
    // isto de qualquer `center.dot(alongDir)` sobra a posição "ao longo da
    // parede a partir do início dela" (0..wallWidthM), o mesmo referencial
    // de x_mm/width_m que já posicionou o group. Precisa disso pra saber
    // onde fica o LIMITE DA PAREDE (não só o vizinho mais próximo).
    const originAlong = (Number(ox) || 0) * ax + (Number(oz) || 0) * az;
    const wallW = Number(wallWidthM) || 0;
    const ceilingM = (room && Number(room.ceiling_m) > 0) ? Number(room.ceiling_m) : null;
    // Ponto "colado na parede" (02/09, pedido do Matt: "eu quero as linhas
    // azuis coladas na parede nao no centro do movel") — projeta qualquer
    // posição ao longo do eixo da parede (alongScalar = p.dot(alongDir)) de
    // volta pro PRÓPRIO PLANO da parede (profundidade zero), ignorando o
    // quanto o módulo esteja puxado pra dentro do ambiente. Sem isso, um
    // módulo com profundidade/afastamento da parede fazia a linha desenhar
    // na diagonal (do centro do módulo, já deslocado, até um ponto que É da
    // parede) em vez de ficar reta e encostada na parede como as larguras/
    // alturas realmente são medidas (a distância nunca considerou a
    // profundidade, só a posição ao longo da parede — só o DESENHO da linha
    // estava errado).
    const wallPoint = (alongScalar, y) => {
      const t = alongScalar - originAlong;
      return new THREE.Vector3(ox + ax * t, y, oz + az * t);
    };
    const entries = list.filter((a) => a && a.group).map((a) => ({
      id: a.id,
      sel: !selIds || selIds.has(a.id),
      // Convenção do group (ver comentário grande de renderFreeformWalls):
      // X/Z local centralizados, Y do chão pro topo — a posição MUNDO do
      // group já é o CENTRO ao longo da parede e a BASE (não o centro) na
      // vertical.
      center: a.group.position.clone(),
      halfW: a.width_m / 2,
      yBottom: a.group.position.y,
      yTop: a.group.position.y + a.height_m
    }));
    // VIZINHO DE OUTRA PAREDE / ILHA (16/12, Matt, gaveteiro na parede do fundo
    // com o canto da parede lateral do lado: "a medida é da parede e não do
    // módulo do lado"). Só entravam os módulos DESTA parede; o canto que mora
    // na parede vizinha (ou uma ilha) não existia pra cota, que passava por
    // ele até o fim da parede. Agora todo módulo de fora que ocupa a faixa de
    // profundidade deste (da parede até a frente dele) entra como vizinho —
    // pegada real (4 cantos girados) projetada no eixo desta parede.
    if (into && (Math.abs(into.x) + Math.abs(into.z)) > 0) {
      const meus = new Set(list.map((a) => a && a.id));
      const prof = list.reduce((m, a) => Math.max(m, Number(a && a.depth_m) || 0), 0);
      const outros = [];
      lastDimWalls.forEach((w) => { if (w.list !== list) (w.list || []).forEach((a) => outros.push(a)); });
      (lastDimFloor || []).forEach((a) => outros.push(a));
      outros.forEach((a) => {
        if (!a || !a.group || meus.has(a.id) || a.isDecoration) return;
        const g = a.group, cR = Math.cos(g.rotation.y), sR = Math.sin(g.rotation.y);
        const hw = (Number(a.width_m) || 0) / 2, hd = (Number(a.depth_m) || 0) / 2;
        let a0 = Infinity, a1 = -Infinity, i0 = Infinity, i1 = -Infinity;
        [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].forEach(([lx, lz]) => {
          const wx = g.position.x + lx * cR + lz * sR, wz = g.position.z - lx * sR + lz * cR;
          const al = wx * ax + wz * az, it = (wx - ox) * into.x + (wz - oz) * into.z;
          a0 = Math.min(a0, al); a1 = Math.max(a1, al); i0 = Math.min(i0, it); i1 = Math.max(i1, it);
        });
        if (!(Math.min(i1, prof) - Math.max(i0, 0) > 0.005)) return;   // fora da faixa de profundidade
        const mid = (a0 + a1) / 2;
        list.__estrangeiros = list.__estrangeiros || [];
        list.__estrangeiros.push({ id: a.id, sel: false, estrangeiro: true, i0, i1,
          center: new THREE.Vector3(ax * mid, 0, az * mid), halfW: (a1 - a0) / 2,
          yBottom: g.position.y, yTop: g.position.y + (Number(a.height_m) || 0) });
      });
    }
    const DIM_MIN_GAP_M = 0.003; // encostado (ou sobreposto) não desenha nada
    const DIM_MAX_GAP_M = 3; // sanity: não "enxerga" vizinho do outro lado de um vão vazio enorme
    const DIM_TICK_M = 0.04;

    if (list.__estrangeiros) { list.__estrangeiros.forEach((x) => entries.push(x)); delete list.__estrangeiros; }
    if (!entries.some((e) => e.sel)) return;
    const dimGroup = new THREE.Group();
    dimGroup.userData.legnoLayer = 'cotas';
    dimGroup.userData.isProjectDimGroup = true;
    const lineMat = new THREE.LineBasicMaterial({ color: 0x2b6cb0 });
    const addLine = (p1, p2) => {
      dimGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), lineMat));
    };
    const addAnchor = (mid, mm) => {
      const anchor = new THREE.Object3D();
      anchor.position.copy(mid);
      anchor.userData.dimGapMm = Math.round(mm * 10) / 10; // 13/12: era Math.round(mm) — 914,4 mm (36") saía 35 31/32"
      dimGroup.add(anchor);
    };

    // ---- LARGURA: vizinho mais próximo À DIREITA que compartilha alguma
    // faixa de altura com este módulo (senão um armário alto "veria" através
    // de um vão de altura vazio de um módulo baixo do outro lado). Se não
    // tiver NENHUM módulo daquele lado (best === null — não é só "longe",
    // é ausência mesmo), pedido do Matt 02/09 ("pega ate final da parede a
    // cota se nao tiver outro objeto inserido... sempre pega no limite ate
    // a parede"): mede até o CANTO da parede em vez de não desenhar nada.
    // Reta sempre reta (sem nada inclinado) — mesma altura yMid nas 2 pontas
    // nos dois casos. ----
    entries.forEach((e) => {
      if (!e.sel) return;
      let best = null, bestGap = Infinity;
      entries.forEach((o) => {
        if (o === e) return;
        const gap = o.center.dot(alongDir) - e.center.dot(alongDir) - e.halfW - o.halfW;
        if (gap < DIM_MIN_GAP_M - 1e-6) return;
        const overlap = Math.min(e.yTop, o.yTop) - Math.max(e.yBottom, o.yBottom);
        if (overlap <= 0) return;
        if (gap < bestGap) { bestGap = gap; best = o; }
      });
      const yMidSelf = (e.yBottom + e.yTop) / 2;
      const eAlongW = e.center.dot(alongDir);
      if (best && bestGap < DIM_MAX_GAP_M) {
        const yMid = (Math.max(e.yBottom, best.yBottom) + Math.min(e.yTop, best.yTop)) / 2;
        const bestAlongW = best.center.dot(alongDir);
        const p1 = wallPoint(eAlongW + e.halfW, yMid);
        const p2 = wallPoint(bestAlongW - best.halfW, yMid);
        addLine(p1, p2);
        addLine(p1.clone().add(new THREE.Vector3(0, -DIM_TICK_M / 2, 0)), p1.clone().add(new THREE.Vector3(0, DIM_TICK_M / 2, 0)));
        addLine(p2.clone().add(new THREE.Vector3(0, -DIM_TICK_M / 2, 0)), p2.clone().add(new THREE.Vector3(0, DIM_TICK_M / 2, 0)));
        addAnchor(p1.clone().lerp(p2, 0.5), bestGap * 1000);
      } else if (!best && wallW > 0) {
        // Fim da parede À DIREITA do módulo (relativo à origem da parede).
        const rightEdgeRel = (eAlongW - originAlong) + e.halfW;
        const gapToWall = wallW - rightEdgeRel;
        if (gapToWall > DIM_MIN_GAP_M) {
          const p1 = wallPoint(eAlongW + e.halfW, yMidSelf);
          const p2 = wallPoint(originAlong + wallW, yMidSelf);
          addLine(p1, p2);
          addLine(p1.clone().add(new THREE.Vector3(0, -DIM_TICK_M / 2, 0)), p1.clone().add(new THREE.Vector3(0, DIM_TICK_M / 2, 0)));
          addLine(p2.clone().add(new THREE.Vector3(0, -DIM_TICK_M / 2, 0)), p2.clone().add(new THREE.Vector3(0, DIM_TICK_M / 2, 0)));
          addAnchor(p1.clone().lerp(p2, 0.5), gapToWall * 1000);
        }
      }
      // Fim da parede À ESQUERDA — só quando NENHUM módulo (de qualquer
      // distância, sem limite de DIM_MAX_GAP_M: existência, não proximidade)
      // fica antes dele nessa faixa de altura, senão duplicaria a linha que
      // o vizinho já desenha pela busca "à direita" dele.
      const hasLeftNeighbor = entries.some((o) => {
        if (o === e) return false;
        const overlap = Math.min(e.yTop, o.yTop) - Math.max(e.yBottom, o.yBottom);
        if (overlap <= 0) return false;
        return (e.center.dot(alongDir) - e.halfW) - (o.center.dot(alongDir) + o.halfW) >= -DIM_MIN_GAP_M;
      });
      // Vizinho à ESQUERDA que NÃO está selecionado: ele não desenha mais a
      // própria linha "à direita" (só selecionado gera linha), então quem
      // mede o vão até ele é o selecionado.
      if (selIds && hasLeftNeighbor) {
        let lb = null, lbGap = Infinity;
        entries.forEach((o) => {
          if (o === e) return;
          const gap = e.center.dot(alongDir) - o.center.dot(alongDir) - e.halfW - o.halfW;
          if (gap < DIM_MIN_GAP_M - 1e-6) return;
          const overlap = Math.min(e.yTop, o.yTop) - Math.max(e.yBottom, o.yBottom);
          if (overlap <= 0) return;
          if (gap < lbGap) { lbGap = gap; lb = o; }
        });
        if (lb && !lb.sel && lbGap < DIM_MAX_GAP_M) {
          const yMid = (Math.max(e.yBottom, lb.yBottom) + Math.min(e.yTop, lb.yTop)) / 2;
          const p1 = wallPoint(lb.center.dot(alongDir) + lb.halfW, yMid);
          const p2 = wallPoint(eAlongW - e.halfW, yMid);
          addLine(p1, p2);
          addLine(p1.clone().add(new THREE.Vector3(0, -DIM_TICK_M / 2, 0)), p1.clone().add(new THREE.Vector3(0, DIM_TICK_M / 2, 0)));
          addLine(p2.clone().add(new THREE.Vector3(0, -DIM_TICK_M / 2, 0)), p2.clone().add(new THREE.Vector3(0, DIM_TICK_M / 2, 0)));
          addAnchor(p1.clone().lerp(p2, 0.5), lbGap * 1000);
        }
      }
      if (!hasLeftNeighbor && wallW > 0) {
        const leftEdgeRel = (eAlongW - originAlong) - e.halfW;
        if (leftEdgeRel > DIM_MIN_GAP_M) {
          const p1 = wallPoint(originAlong, yMidSelf);
          const p2 = wallPoint(eAlongW - e.halfW, yMidSelf);
          addLine(p1, p2);
          addLine(p1.clone().add(new THREE.Vector3(0, -DIM_TICK_M / 2, 0)), p1.clone().add(new THREE.Vector3(0, DIM_TICK_M / 2, 0)));
          addLine(p2.clone().add(new THREE.Vector3(0, -DIM_TICK_M / 2, 0)), p2.clone().add(new THREE.Vector3(0, DIM_TICK_M / 2, 0)));
          addAnchor(p1.clone().lerp(p2, 0.5), leftEdgeRel * 1000);
        }
      }
    });

    // ---- ALTURA: vizinho mais próximo EM CIMA que compartilha alguma faixa
    // de largura com este módulo (mesmo raciocínio, eixo trocado). Sem
    // vizinho ACIMA, mede até o TETO; sem vizinho ABAIXO (módulo elevado da
    // parede), mede até o CHÃO — mesmo princípio do "limite" acima, só que
    // o limite vertical é teto/chão em vez de canto de parede. ----
    entries.forEach((e) => {
      if (!e.sel) return;
      let best = null, bestGap = Infinity;
      entries.forEach((o) => {
        if (o === e) return;
        const gap = o.yBottom - e.yTop;
        if (gap < DIM_MIN_GAP_M - 1e-6) return;
        const eAlong = e.center.dot(alongDir), oAlong = o.center.dot(alongDir);
        const overlap = Math.min(eAlong + e.halfW, oAlong + o.halfW) - Math.max(eAlong - e.halfW, oAlong - o.halfW);
        if (overlap <= 0) return;
        if (gap < bestGap) { bestGap = gap; best = o; }
      });
      if (best && bestGap < DIM_MAX_GAP_M) {
        const eAlong = e.center.dot(alongDir), oAlong = best.center.dot(alongDir);
        const alongMid = (Math.max(eAlong - e.halfW, oAlong - best.halfW) + Math.min(eAlong + e.halfW, oAlong + best.halfW)) / 2;
        const p1 = wallPoint(alongMid, e.yTop);
        const p2 = wallPoint(alongMid, best.yBottom);
        addLine(p1, p2);
        const perp = new THREE.Vector3(-az, 0, ax); // perpendicular a alongDir, no plano horizontal
        addLine(p1.clone().addScaledVector(perp, -DIM_TICK_M / 2), p1.clone().addScaledVector(perp, DIM_TICK_M / 2));
        addLine(p2.clone().addScaledVector(perp, -DIM_TICK_M / 2), p2.clone().addScaledVector(perp, DIM_TICK_M / 2));
        addAnchor(p1.clone().lerp(p2, 0.5), bestGap * 1000);
      } else if (!best && ceilingM) {
        const gapToCeiling = ceilingM - e.yTop;
        if (gapToCeiling > DIM_MIN_GAP_M) {
          const eAlongH = e.center.dot(alongDir);
          const p1 = wallPoint(eAlongH, e.yTop);
          const p2 = wallPoint(eAlongH, ceilingM);
          addLine(p1, p2);
          const perp = new THREE.Vector3(-az, 0, ax);
          addLine(p1.clone().addScaledVector(perp, -DIM_TICK_M / 2), p1.clone().addScaledVector(perp, DIM_TICK_M / 2));
          addLine(p2.clone().addScaledVector(perp, -DIM_TICK_M / 2), p2.clone().addScaledVector(perp, DIM_TICK_M / 2));
          addAnchor(p1.clone().lerp(p2, 0.5), gapToCeiling * 1000);
        }
      }
      // CHÃO — só quando nenhum módulo (qualquer distância) fica embaixo
      // dele nessa faixa de largura, mesmo raciocínio de hasLeftNeighbor
      // acima (existência, não proximidade — evita duplicar a linha que o
      // vizinho de baixo já desenharia pela busca "em cima" dele).
      const hasBelowNeighbor = entries.some((o) => {
        if (o === e) return false;
        const eAlong = e.center.dot(alongDir), oAlong = o.center.dot(alongDir);
        const overlap = Math.min(eAlong + e.halfW, oAlong + o.halfW) - Math.max(eAlong - e.halfW, oAlong - o.halfW);
        if (overlap <= 0) return false;
        return e.yBottom - o.yTop >= -DIM_MIN_GAP_M;
      });
      // Vizinho EMBAIXO não selecionado — mesmo motivo do vizinho da esquerda.
      if (selIds && hasBelowNeighbor) {
        let bb = null, bbGap = Infinity;
        const eAl = e.center.dot(alongDir);
        entries.forEach((o) => {
          if (o === e) return;
          const gap = e.yBottom - o.yTop;
          if (gap < DIM_MIN_GAP_M - 1e-6) return;
          const oAl = o.center.dot(alongDir);
          const overlap = Math.min(eAl + e.halfW, oAl + o.halfW) - Math.max(eAl - e.halfW, oAl - o.halfW);
          if (overlap <= 0) return;
          if (gap < bbGap) { bbGap = gap; bb = o; }
        });
        if (bb && !bb.sel && bbGap < DIM_MAX_GAP_M) {
          const oAl = bb.center.dot(alongDir);
          const alongMid = (Math.max(eAl - e.halfW, oAl - bb.halfW) + Math.min(eAl + e.halfW, oAl + bb.halfW)) / 2;
          const p1 = wallPoint(alongMid, bb.yTop);
          const p2 = wallPoint(alongMid, e.yBottom);
          addLine(p1, p2);
          const perp = new THREE.Vector3(-az, 0, ax);
          addLine(p1.clone().addScaledVector(perp, -DIM_TICK_M / 2), p1.clone().addScaledVector(perp, DIM_TICK_M / 2));
          addLine(p2.clone().addScaledVector(perp, -DIM_TICK_M / 2), p2.clone().addScaledVector(perp, DIM_TICK_M / 2));
          addAnchor(p1.clone().lerp(p2, 0.5), bbGap * 1000);
        }
      }
      if (!hasBelowNeighbor && e.yBottom > DIM_MIN_GAP_M) {
        const eAlongF = e.center.dot(alongDir);
        const p1 = wallPoint(eAlongF, 0);
        const p2 = wallPoint(eAlongF, e.yBottom);
        addLine(p1, p2);
        const perp = new THREE.Vector3(-az, 0, ax);
        addLine(p1.clone().addScaledVector(perp, -DIM_TICK_M / 2), p1.clone().addScaledVector(perp, DIM_TICK_M / 2));
        addLine(p2.clone().addScaledVector(perp, -DIM_TICK_M / 2), p2.clone().addScaledVector(perp, DIM_TICK_M / 2));
        addAnchor(p1.clone().lerp(p2, 0.5), e.yBottom * 1000);
      }
    });

    if (dimGroup.children.length) {
      scene.add(dimGroup);
      currentGroups.push(dimGroup);
    }
  }

  function applyBaseboardJoins(list) {
    if (!Array.isArray(list) || list.length < 2) return;

    // TODOS os rodapés de cada módulo (02/10) — antes pegava só o 1º que
    // o traverse achava. Os módulos "Toe 3" têm DOIS rodapés (frente e
    // fundo), então só um deles (às vezes o de trás, invisível) entrava na
    // junção. Agora cada rodapé vira uma entrada, e a junção roda por
    // "linha" (mesmo plano de profundidade + altura) — ver agrupamento
    // abaixo — pra frente juntar com frente e fundo com fundo.
    const entries = [];
    list.forEach((a) => {
      if (!a || !a.group) return;
      a.group.updateMatrixWorld(true);
      const meshes = [];
      a.group.traverse((o) => { if (o.userData && o.userData.baseboardGeom && o.visible !== false) meshes.push(o); });
      meshes.forEach((mesh) => {
      const g = mesh.userData.baseboardGeom;
      const worldPos = new THREE.Vector3(); mesh.getWorldPosition(worldPos);
      const worldQuat = new THREE.Quaternion(); mesh.getWorldQuaternion(worldQuat);
      const axisX = new THREE.Vector3(1, 0, 0).applyQuaternion(worldQuat).normalize();
      const half = g.faceA_m / 2;
      entries.push({
        mesh, worldPos, worldQuat, axisX,
        leftEdge: worldPos.clone().addScaledVector(axisX, -half),
        rightEdge: worldPos.clone().addScaledVector(axisX, half),
        faceA_m: g.faceA_m, faceB_m: g.faceB_m, thickness_m: g.thickness_m,
        auto_join_adjacent: g.auto_join_adjacent !== false,
        join_max_length_mm: g.join_max_length_mm || 2700
      });
      });
    });
    if (entries.length < 2) return;

    if (!autoJoinBaseboards) return; // botão "Encaixe" desligado pra sessão inteira

    // Ordena pela posição real ao longo do eixo local da 1ª peça — todas as
    // peças de uma mesma fileira/parede compartilham a mesma direção (mesmo
    // rotY), então projetar no eixo de qualquer uma dá a mesma ordem.
    // Agrupa por LINHA (posição perpendicular ao eixo, no plano do chão, +
    // altura), arredondada a 1 mm — rodapé da frente e rodapé do fundo
    // ficam em linhas separadas e cada linha é encadeada sozinha.
    const refAxis = entries[0].axisX;
    const perpAxis = new THREE.Vector3(-refAxis.z, 0, refAxis.x).normalize();
    // LINHA POR TOLERÂNCIA (2026-11-24, Matt: "veja se o gola do meio está
    // conectando"). Antes a chave era o mm ARREDONDADO — a vista da gola do
    // meio tem o centro em x,5 mm (19 de espessura) e dois módulos iguais
    // caíam um em 1420 e o outro em 1421 (ruído de ponto flutuante no .5):
    // linhas diferentes, nunca juntava (a ripa, a gola de cima e o rodapé
    // juntavam). Agora mesma linha = até 1 mm de diferença no plano e na
    // altura.
    const lines = [];
    entries.forEach((e) => {
      e._t = e.worldPos.dot(refAxis);
      const perp = e.worldPos.dot(perpAxis), y = e.worldPos.y;
      let ln = lines.find((l) => Math.abs(l.perp - perp) <= 0.001 && Math.abs(l.y - y) <= 0.001);
      if (!ln) { ln = { perp, y, list: [] }; lines.push(ln); }
      ln.list.push(e);
    });
    lines.map((l) => l.list).forEach((lineEntries) => {
      lineEntries.sort((p, q) => p._t - q._t);
      if (lineEntries.length >= 2) joinBaseboardLine(lineEntries);
    });
  }

  function joinBaseboardLine(entries) {

    // GRUPO (não só par-a-par) — 3+ módulos em fileira encostados também
    // viram 1 peça só, desde que o comprimento total não passe do limite. Um
    // par que já bateu no limite fecha o grupo ali; o próximo módulo começa
    // um grupo novo (não fica de fora pra sempre).
    const canChain = (cur, next) => {
      if (!next.auto_join_adjacent) return false;
      if (Math.abs(cur.faceB_m - next.faceB_m) > 0.001) return false; // altura diferente — não é a mesma peça
      if (Math.abs(cur.thickness_m - next.thickness_m) > 0.001) return false; // espessura diferente — não é a mesma peça
      if (cur.worldQuat.angleTo(next.worldQuat) > 0.01) return false; // módulos girados de jeitos diferentes — não fica reto
      if (cur.rightEdge.distanceTo(next.leftEdge) > BASEBOARD_JOIN_GAP_EPS_M) return false; // não está encostado (tolerância zero)
      return true;
    };

    let i = 0;
    while (i < entries.length) {
      if (!entries[i].auto_join_adjacent) { i++; continue; }
      let end = i;
      let maxLen_mm = entries[i].join_max_length_mm;
      while (end + 1 < entries.length && canChain(entries[end], entries[end + 1])) {
        const nextMaxLen_mm = Math.min(maxLen_mm, entries[end + 1].join_max_length_mm);
        const combined_mm = entries[i].leftEdge.distanceTo(entries[end + 1].rightEdge) * 1000;
        if (combined_mm > nextMaxLen_mm + 0.5) break; // passou do comprimento máximo — fecha o grupo aqui
        end++;
        maxLen_mm = nextMaxLen_mm;
      }

      if (end > i) {
        const L = entries[i], R = entries[end];
        const combinedLength_m = L.leftEdge.distanceTo(R.rightEdge);
        const material = pickBaseboardMaterial(L.mesh) || pickBaseboardMaterial(R.mesh);
        const geometry = new THREE.BoxGeometry(combinedLength_m, L.faceB_m, L.thickness_m);
        // TEXTURA NA ESCALA DA CHAPA (2026-11-15, Matt, print do rodapé juntado:
        // "a textura do toekick está errada"). A caixa nova nascia com UV 0..1,
        // e desde 27/08 a escala física mora no UV de cada peça (viewer3d.js
        // scaleFaceUV) e não mais na textura — então a imagem INTEIRA da chapa
        // era esticada no comprimento do rodapé juntado e espremida nos 114 mm.
        // Agora o UV sai do rodapé original, continuado no comprimento novo.
        if (!copyBoxUVStretchedX(pickBaseboardBoxGeometry(L.mesh) || pickBaseboardBoxGeometry(R.mesh), geometry)) {
          // original não é caixa simples (rodapé do Construtor, peça com recorte):
          // escala física direta — 1 imagem = 1 m de chapa (TEXTURE_TILE_MM do viewer3d.js)
          const tile = (Number(typeof window !== 'undefined' ? window.LEGNO_TEXTURE_TILE_MM : 0) || 1000) / 1000;
          const uvM = geometry.attributes.uv;
          const dimsFace = [[L.thickness_m, L.faceB_m], [combinedLength_m, L.thickness_m], [combinedLength_m, L.faceB_m]];
          for (let vi = 0; vi < uvM.count; vi++) {
            const par = dimsFace[Math.floor(vi / 8)] || dimsFace[2];
            uvM.setXY(vi, 0.5 + (uvM.getX(vi) - 0.5) * (par[0] / tile), 0.5 + (uvM.getY(vi) - 0.5) * (par[1] / tile));
          }
          uvM.needsUpdate = true;
        }
        const merged = material ? new THREE.Mesh(geometry, material) : new THREE.Mesh(geometry);
        merged.position.copy(L.leftEdge.clone().add(R.rightEdge).multiplyScalar(0.5));
        merged.quaternion.copy(L.worldQuat);
        merged.castShadow = !!L.mesh.castShadow;
        merged.receiveShadow = !!L.mesh.receiveShadow;
        merged.userData.isMergedBaseboard = true;
        // CAMADAS / ISOLAR PAREDE (2026-10-18, Matt: "mesmo com botão de
        // junção ativo o toekick não gera uma única peça nem o puxador gola").
        // A peça fundida nascia sem colorRoleId/slotId, e as originais
        // escondidas abaixo eram REACESAS por applyProjectLayerVisibility
        // (portal-08), que roda depois de todo render e põe visible=true em
        // toda peça com papel de cor. Resultado: fundida + 2 originais por
        // cima, com a linha do meio aparecendo. Agora a fundida herda o papel
        // de cor (some junto quando a camada é ocultada) e o slot/parede do
        // 1º módulo (some junto no isolamento de parede).
        const roleSrc = (m) => { let r = null; m.traverse((o) => { if (r == null && o.userData && o.userData.colorRoleId) r = o.userData.colorRoleId; }); return r; };
        merged.userData.colorRoleId = roleSrc(L.mesh) || roleSrc(R.mesh) || null;
        for (let up = L.mesh; up; up = up.parent) {
          if (up.userData && up.userData.slotId != null) { merged.userData.slotId = up.userData.slotId; merged.userData.wallIndex = up.userData.wallIndex; break; }
        }
        // JUNÇÃO VALE PRA PRODUÇÃO (2026-10-18, Matt: "não posso produzir e
        // cobrar duplicado — as peças originais devem ser deletadas"). A peça
        // fundida leva o rastro de QUEM ela substitui (módulo + piece_id +
        // comprimento), em ordem da esquerda pra direita. O portal lê isso
        // (getBaseboardJoins → syncProjectBaseboardJoinsFromViewer, portal-08)
        // e transforma em: 1º módulo com a peça esticada até o total, demais
        // sem a peça — no preço, no breakdown do pedido e no .ban do ERP.
        merged.userData.joinCombinedMm = combinedLength_m * 1000;
        merged.userData.joinMembers = entries.slice(i, end + 1).map((e) => {
          let sid = null;
          for (let up = e.mesh; up; up = up.parent) {
            if (up.userData && up.userData.slotId != null) { sid = up.userData.slotId; break; }
          }
          return {
            slotId: sid,
            pieceId: e.mesh.userData.pieceId != null ? e.mesh.userData.pieceId : null,
            length_mm: e.faceA_m * 1000,
            info: e.mesh.userData.pieceInfo || null
          };
        });
        // ARESTA/CONTORNO (2026-08-23, Matt: "a textura dos materiais esta
        // certa. oq ue esta errado e as arestas... o contorno") — peça
        // montada aqui direto (fora do addPartToGroup do viewer3d.js) não
        // passava pelo buildEdgesForStyle, então saía chapada sem o contorno
        // que toda outra peça da cena tem (mesmo problema — e mesma correção
        // — que a parede já teve em makeWallSurface/buildRoomEnvironment
        // acima, ver comentário lá: "ARESTA NA PAREDE, no mesmo estilo dos
        // móveis").
        if (typeof Viewer3D !== 'undefined' && Viewer3D.buildEdgesForStyle) {
          const arestas = Viewer3D.buildEdgesForStyle(geometry);
          if (arestas) merged.add(arestas);
        }
        scene.add(merged);
        currentGroups.push(merged);

        // Esconde as peças originais do grupo inteiro — continuam existindo
        // (preço/corte/furação, se algum dia tiver, seguem a peça original),
        // só não aparecem mais desenhadas por cima da peça fundida.
        for (let k = i; k <= end; k++) { entries[k].mesh.visible = false; entries[k].mesh.userData.hiddenByJoin = true; }
      }

      i = end + 1;
    }
  }

  // Junções da ÚLTIMA cena montada (ver joinMembers acima) + quantas cópias
  // de cada peça (módulo|piece_id) existem na cena — uma linha do cadastro
  // com quantidade 2 vira 2 meshes com o MESMO piece_id, e remover esse id
  // tira as duas; o portal precisa saber disso pra não errar a produção.
  function getBaseboardJoins() {
    const joins = [];
    const copies = {};
    if (!scene) return { joins, copies };
    scene.traverse((o) => {
      const u = o.userData;
      if (!u) return;
      if (u.isMergedBaseboard && Array.isArray(u.joinMembers)) {
        joins.push({ combined_mm: u.joinCombinedMm, members: u.joinMembers });
      }
      if (u.baseboardGeom && u.pieceId != null) {
        let sid = null;
        for (let up = o; up; up = up.parent) {
          if (up.userData && up.userData.slotId != null) { sid = up.userData.slotId; break; }
        }
        const k = sid + '|' + u.pieceId;
        copies[k] = (copies[k] || 0) + 1;
      }
    });
    return { joins, copies };
  }

  function toggleAutoJoinBaseboards() {
    autoJoinBaseboards = !autoJoinBaseboards;
    return autoJoinBaseboards;
  }
  function areBaseboardsAutoJoined() { return autoJoinBaseboards; }

  // Sprite de texto simples (canvas 2D virando textura) — sem precisar
  // carregar fonte 3D nenhuma. Sempre de frente pra câmera (comportamento
  // padrão de THREE.Sprite), então serve bem pra rótulo de medida.
  function makeTextSprite(text) {
    const fontSize = 56;
    const paddingX = 22, paddingY = 14;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = `600 ${fontSize}px Inter, Arial, sans-serif`;
    const textWidth = ctx.measureText(text).width;
    canvas.width = Math.ceil(textWidth) + paddingX * 2;
    canvas.height = fontSize + paddingY * 2;
    // Precisa redefinir o font depois de mudar width/height (resetar o canvas
    // zera o contexto).
    ctx.font = `600 ${fontSize}px Inter, Arial, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#c9c2b4';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, canvas.width - 3, canvas.height - 3);
    ctx.fillStyle = '#2b2620';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(material);
    // Tamanho no MUNDO (metros) — a altura do sprite é fixa (worldH), a
    // largura segue a proporção do canvas pra não distorcer o texto.
    const worldH = 0.14;
    sprite.scale.set(worldH * (canvas.width / canvas.height), worldH, 1);
    return sprite;
  }

  // Uma linha reta simples entre dois pontos (Vector3), com a cor/espessura
  // padrão de linha de cota (CAD-style, discreta, cinza escura).
  function makeLine(p1, p2) {
    const geometry = new THREE.BufferGeometry().setFromPoints([p1, p2]);
    const material = new THREE.LineBasicMaterial({ color: 0x8a8378 });
    return new THREE.Line(geometry, material);
  }

  // ---------- Superfícies sólidas do ambiente (piso + paredes) ----------
  // Pedido do usuário (2026-08-08: "AMBOS - colocar chao"), escolhido entre as
  // opções como "piso sólido + paredes sólidas": até aqui o ambiente era só um
  // desenho de LINHAS (chão/teto/rodapé/altura máxima) sobre fundo branco — dá
  // pra medir, mas não dá sensação nenhuma de estar num cômodo, e um módulo
  // "solto no chão" (ilha, ver placement='floor' em portal.js) não teria
  // nenhuma referência visual de onde o chão está.
  //
  // As linhas CONTINUAM todas desenhadas por cima (mesmas cotas de sempre) —
  // as superfícies são aditivas, entram ATRÁS delas. Regras que fazem a coisa
  // funcionar sem atrapalhar a edição:
  //   - PAREDE usa FrontSide com a normal apontando PRA DENTRO do ambiente:
  //     vista de fora (câmera atrás da parede), a face de trás é descartada
  //     pelo backface culling e a parede simplesmente some — dá pra continuar
  //     olhando o projeto de qualquer ângulo sem uma parede tapando a cena.
  //   - PISO usa DoubleSide (aparece de cima E de baixo) — é o plano de
  //     referência principal, some nunca.
  //   - polygonOffset empurra a superfície pra trás no z-buffer, senão ela
  //     brigaria (z-fighting) com o fundo dos módulos encostados nela e com as
  //     próprias linhas de cota, que ficam no mesmo plano.
  //   - userData.isRoomSurface marca essas malhas pra que o raycasting de
  //     clique/arraste (pickAssemblyAt / pickRoomSurfaceAt) saiba distinguir
  //     "cliquei no ambiente" de "cliquei num módulo".
  const FLOOR_COLOR = 0xe3ddd2;
  const WALL_COLOR = 0xf2efe8;
  function makeRoomSurface(width, height, color, doubleSide, kind) {
    const geom = new THREE.PlaneGeometry(Math.max(width, 0.01), Math.max(height, 0.01));
    const mat = new THREE.MeshStandardMaterial({
      color, roughness: 0.95, metalness: 0.0,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.userData.isRoomSurface = true;
    mesh.userData.roomSurfaceKind = kind || 'wall';
    return mesh;
  }

  // Piso retangular deitado no plano Y=0 (chão), cobrindo x∈[x0,x1] e
  // z∈[z0,z1]. PlaneGeometry nasce em pé (normal +Z); girar -90° em X deita
  // ela com a normal pra CIMA (+Y).
  function makeFloorSurface(x0, x1, z0, z1) {
    const mesh = makeRoomSurface(Math.abs(x1 - x0), Math.abs(z1 - z0), FLOOR_COLOR, true, 'floor');
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    aplicaTexturaPiso(mesh, Math.abs(x1 - x0), Math.abs(z1 - z0));
    pisoItens.push(mesh);
    return mesh;
  }

  // TEXTURA DO PISO (2026-10-24, Matt: "quero colocar textura no chão, na
  // aba paredes ... só vale pro piso"). cfg = { url, tile_mm:[larg, comp],
  // roughness, rotation_deg } ou null (piso liso de sempre). A imagem cobre
  // tile_mm de piso de verdade e se repete — a régua/peça sai do tamanho
  // real em qualquer ambiente. Cache de imagem compartilhado entre as
  // instâncias (o mesmo piso nos 2 viewers baixa 1 vez só).
  let floorTexCfg = null;
  const FLOOR_TEX_CACHE = (typeof window !== 'undefined')
    ? (window.__legnoFloorTexCache || (window.__legnoFloorTexCache = {})) : {};
  // GEOMETRIA DA PAREDE (2026-10-24, js/portal-29-geometria.js): coluna,
  // viga, sanca, escada, lareira... — "mais parede do que objeto", fora do
  // orçamento. O portal registra um construtor; a cada render (que limpa a
  // cena) ele devolve um Group novo, montado no mundo, com a cor da parede.
  // Mais de um construtor (25/10): 'geo' = Geometria (portal-29), 'bancada'
  // = bancada de pedra (portal-30). Chamada sem chave = 'geo' (como antes).
  const archBuilders = {};
  function setArchitectureBuilder(fn, chave) {
    const k = chave || 'geo';
    if (typeof fn === 'function') archBuilders[k] = fn; else delete archBuilders[k];
  }
  function adicionaArquitetura() {
    if (!scene) return;
    Object.keys(archBuilders).forEach((k) => {
      let g = null;
      try { g = archBuilders[k](THREE, { wallColor: WALL_COLOR, wallThicknessM: WALL_THICKNESS_M, renderer }); } catch (e) { console.warn('[' + k + ']', e); g = null; }
      if (!g) return;
      scene.add(g);
      currentGroups.push(g);
    });
  }

  function setFloorTexture(cfg) {
    floorTexCfg = (cfg && cfg.url && cfg.tile_mm) ? cfg : null;
  }
  function getFloorTexture() { return floorTexCfg; }
  function aplicaTexturaPiso(mesh, larguraM, profM) {
    const cfg = floorTexCfg;
    if (!cfg || typeof THREE === 'undefined' || !THREE.TextureLoader) return;
    let base = FLOOR_TEX_CACHE[cfg.url];
    if (!base) {
      base = FLOOR_TEX_CACHE[cfg.url] = new THREE.TextureLoader().load(cfg.url, () => {
        // quem pegou um clone antes de a imagem chegar precisa redesenhar
        (base.userData.esperando || []).forEach((t) => { t.image = base.image; t.needsUpdate = true; });
        base.userData.esperando = [];
      });
      base.userData = { esperando: [] };
    }
    const tex = base.clone();
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    const gira = Number(cfg.rotation_deg) === 90;
    const tw = Number(cfg.tile_mm[0]) / 1000, th = Number(cfg.tile_mm[1]) / 1000;
    if (gira) {
      tex.rotation = Math.PI / 2;
      tex.repeat.set(profM / tw, larguraM / th);
    } else {
      tex.repeat.set(larguraM / tw, profM / th);
    }
    tex.anisotropy = (renderer && renderer.capabilities && renderer.capabilities.getMaxAnisotropy) ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
    if (base.image) tex.needsUpdate = true; else base.userData.esperando.push(tex);
    mesh.material.map = tex;
    // 0.86 e não branco (25/10, Matt mandou print com réguas claras
    // "estouradas" em branco puro): a luz da cena multiplica o chão em
    // ~1,15x — com cor branca, réguas acima de ~220 passam de 255 e perdem
    // o veio. 0.86 x 1,15 ≈ 1 → o piso sai na cor da própria textura.
    mesh.material.color.setScalar(0.86);
    mesh.material.roughness = cfg.roughness != null ? Number(cfg.roughness) : 0.6;
    mesh.material.needsUpdate = true;
    mesh.userData.temTexturaPiso = true;
  }

  // GRADE do piso (pedido do usuário 2026-08-08: "deixa o piso visivel, tipo um
  // grid"). O piso sólido sozinho é uma mancha lisa de uma cor só — não dá
  // noção de escala nem de distância, e num render em perspectiva chega a
  // parecer fundo vazio. Uma grade a cada FLOOR_GRID_STEP_M dá referência
  // métrica e faz o chão "existir".
  //
  // Desenhada com UM único THREE.LineSegments (um par de vértices por
  // segmento) em vez de N objetos Line — um por linha viraria dezenas de draw
  // calls por render numa cena que já reconstrói tudo a cada arraste.
  // THREE.GridHelper não serve aqui: ele é sempre QUADRADO e centrado na
  // origem, e o piso deste app é um retângulo qualquer (largura da parede x
  // profundidade do ambiente).
  //
  // Levantada 1mm do chão pra não brigar com o próprio piso no z-buffer, e
  // marcada como superfície de ambiente NÃO (userData.isRoomSurface fica de
  // fora de propósito): quem clica no chão deve acertar o PISO, não a grade —
  // a grade é decoração, e um raio que passasse "entre" duas linhas devolveria
  // resultado diferente de um que passasse em cima de uma, o que deixaria o
  // pickRoomSurfaceAt errático.
  const FLOOR_GRID_STEP_M = 0.5;   // 50cm — legível sem virar hachura
  const FLOOR_GRID_COLOR = 0xc9c2b4;
  const FLOOR_GRID_LIFT_M = 0.001;
  function makeFloorGrid(x0, x1, z0, z1) {
    // Com textura de piso a grade de 1 m fica por cima das réguas/peças e
    // atrapalha — o próprio desenho do piso já dá a escala.
    if (floorTexCfg) return new THREE.Group();
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
    const minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
    const pts = [];
    // Linhas paralelas a Z (varrendo X) e vice-versa. Começa num múltiplo
    // exato do passo pra a grade ficar ancorada no mundo (não no canto do
    // retângulo) — assim ela não "escorrega" quando a largura da parede muda.
    const first = (v) => Math.ceil(v / FLOOR_GRID_STEP_M) * FLOOR_GRID_STEP_M;
    for (let x = first(minX); x <= maxX + 1e-6; x += FLOOR_GRID_STEP_M) {
      pts.push(new THREE.Vector3(x, FLOOR_GRID_LIFT_M, minZ), new THREE.Vector3(x, FLOOR_GRID_LIFT_M, maxZ));
    }
    for (let z = first(minZ); z <= maxZ + 1e-6; z += FLOOR_GRID_STEP_M) {
      pts.push(new THREE.Vector3(minX, FLOOR_GRID_LIFT_M, z), new THREE.Vector3(maxX, FLOOR_GRID_LIFT_M, z));
    }
    // Borda do piso sempre desenhada, mesmo que não caia num múltiplo do passo
    // — é ela que mostra onde o ambiente acaba.
    pts.push(new THREE.Vector3(minX, FLOOR_GRID_LIFT_M, minZ), new THREE.Vector3(maxX, FLOOR_GRID_LIFT_M, minZ));
    pts.push(new THREE.Vector3(minX, FLOOR_GRID_LIFT_M, maxZ), new THREE.Vector3(maxX, FLOOR_GRID_LIFT_M, maxZ));
    pts.push(new THREE.Vector3(minX, FLOOR_GRID_LIFT_M, minZ), new THREE.Vector3(minX, FLOOR_GRID_LIFT_M, maxZ));
    pts.push(new THREE.Vector3(maxX, FLOOR_GRID_LIFT_M, minZ), new THREE.Vector3(maxX, FLOOR_GRID_LIFT_M, maxZ));

    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    const grade = new THREE.LineSegments(geom, new THREE.LineBasicMaterial({ color: FLOOR_GRID_COLOR }));
    pisoItens.push(grade);
    return grade;
  }

  // Parede em pé de p0 a p1 (pontos no chão), altura `ceilingH`, com a face
  // visível olhando pra `intoDir` (o vetor "pra dentro do ambiente" que
  // getProjectWallGeometry já define por parede em portal.js). Recuada
  // WALL_SURFACE_BACKOFF_M no sentido CONTRÁRIO ao intoDir pra ficar um fio
  // atrás das linhas de cota e do fundo dos módulos encostados nela.
  const WALL_SURFACE_BACKOFF_M = 0.004;
  // PAREDE SÓLIDA — 2026-08-13 (etapa 1 da reforma de paredes pedida pelo
  // Matt: "quero paredes sólidas, não só com uma linha... sempre 150mm de
  // espessura").
  //
  // Era um PlaneGeometry: uma folha sem volume, que de lado sumia e no canto
  // não encostava na vizinha. Agora é um bloco de WALL_THICKNESS_M crescendo
  // PRA TRÁS da face útil — a face que dá pro ambiente continua exatamente
  // onde estava, então nada do que já existe se desloca: módulo encostado na
  // parede, cota, colisão e o ímã continuam com a mesma referência.
  //
  // O comprimento é esticado em 1 espessura pra cada ponta (por isso o
  // +WALL_THICKNESS_M no comprimento): é o que faz duas paredes se
  // encontrarem no canto sem deixar fresta de 150mm.
  //
  // isRoomSurface continua marcado, então o duplo clique de focar a parede e
  // o "soltar módulo na parede" seguem funcionando igual.
  const WALL_THICKNESS_M = 0.15;
  // extras = { ini, fim } — esticar meia espessura naquela ponta, e SÓ quando
  // existe outra parede encostada ali (2026-08-13).
  //
  // Antes esticava sempre, nas duas pontas. Em ambiente fechado isso preenche
  // o canto e fica certo; em parede solta, ou em duas paredes que quase se
  // encontram, o excesso aparece como parede furando parede — foi o "no visual
  // elas atravessam umas às outras" que o Matt viu. Quem decide agora é a
  // planta: encostou, estica; não encostou, termina onde termina.
  function makeWallSurface(p0, p1, ceilingH, intoDir, extras) {
    const widthM = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    const ix = (intoDir && intoDir.x) || 0;
    const iz = (intoDir && intoDir.z) || 0;
    const eIni = (extras && extras.ini) ? WALL_THICKNESS_M / 2 : 0;
    const eFim = (extras && extras.fim) ? WALL_THICKNESS_M / 2 : 0;
    const geom = new THREE.BoxGeometry(
      Math.max(widthM + eIni + eFim, 0.01),
      Math.max(ceilingH, 0.01),
      WALL_THICKNESS_M
    );
    // O excesso é assimétrico quando só uma ponta encosta: desloca o centro
    // metade da diferença ao longo da parede, senão a parede "anda".
    if (eIni !== eFim) {
      const dx = (p1.x - p0.x) / (widthM || 1), dz = (p1.z - p0.z) / (widthM || 1);
      geom.translate((eFim - eIni) / 2 * 0, 0, 0); // (o deslocamento real vai na posição, abaixo)
      geom.userData = { desloc: { x: dx * (eFim - eIni) / 2, z: dz * (eFim - eIni) / 2 } };
    }
    const mat = new THREE.MeshStandardMaterial({
      color: WALL_COLOR, roughness: 0.95, metalness: 0.0,
      polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.userData.isRoomSurface = true;
    mesh.userData.roomSurfaceKind = 'wall';
    // A face +Z da caixa é a "de dentro": girar em Y até ela olhar pro
    // intoDir é a mesma conta que o plano usava.
    mesh.rotation.y = Math.atan2(ix, iz);
    // Centro recuado meia espessura (mais o fio de folga de sempre) no sentido
    // CONTRÁRIO ao intoDir: assim a face interna fica no lugar exato da folha
    // antiga.
    const recuo = WALL_THICKNESS_M / 2 + WALL_SURFACE_BACKOFF_M;
    const desl = (geom.userData && geom.userData.desloc) || { x: 0, z: 0 };
    mesh.position.set(
      (p0.x + p1.x) / 2 - ix * recuo + desl.x,
      ceilingH / 2,
      (p0.z + p1.z) / 2 - iz * recuo + desl.z
    );

    // ARESTA NA PAREDE, no mesmo estilo dos móveis (2026-08-13, Matt: "as
    // paredes não estão recebendo as arestas grossas também como os móveis").
    // A parede é montada aqui, fora do addPartToGroup, então não passava pelo
    // buildEdgesForStyle do viewer3d.js — ficava um bloco chapado enquanto o
    // móvel ao lado tinha contorno. Reaproveita a MESMA função, então os
    // quatro modos (fino/grosso/suave/nenhum) valem pros dois sem regra
    // duplicada: mudou o estilo, mudou nos dois juntos.
    if (typeof Viewer3D !== 'undefined' && Viewer3D.buildEdgesForStyle) {
      const arestas = Viewer3D.buildEdgesForStyle(geom);
      if (arestas) {
        arestas.userData.isRoomSurface = false;
        mesh.add(arestas);
      }
    }
    return mesh;
  }

  // PAREDE COM CANTO EM MEIA-ESQUADRIA (2026-08-18)
  // ========================================================================
  // O que incomodava o Matt: "essa juncao da parede... consegue deixar ela
  // unificada?", com o Promob de referencia ("as paredes sao bem limpas nas
  // juncoes").
  //
  // makeWallSurface (acima) resolve o canto ESTICANDO cada caixa meia
  // espessura pra dentro da vizinha. Fecha a fresta, mas as duas caixas se
  // SOBREPOEM: cada uma desenha o proprio contorno (buildEdgesForStyle), e o
  // pedaco de uma que entra na outra vira aquele quadradinho no vertice.
  // Aumentar/diminuir a sobra nao resolve — sobra pouco abre fresta, sobra
  // muita aumenta o quadrado.
  //
  // Aqui a parede deixa de ser uma caixa e vira um PRISMA com a planta
  // recortada: cada ponta encostada e cortada no angulo da bissetriz, do
  // jeito que se corta um rodape pra fazer canto. Quem manda no corte sao as
  // FACES, nao a espessura: o canto interno e o cruzamento das duas faces
  // internas, o externo e o cruzamento das duas externas (ver montarMitra em
  // buildRoomEnvironmentMultiWall). Vale pra qualquer angulo, nao so 90°.
  //
  // footprint = [A, B, C, D] em coordenada de MUNDO (metros, plano XZ):
  //   A = face interna na ponta 0     B = face interna na ponta 1
  //   C = face externa na ponta 1     D = face externa na ponta 0
  // A geometria ja sai em mundo, entao o mesh fica em (0,0,0) sem rotacao —
  // diferente de makeWallSurface, que posiciona/gira uma BoxGeometry local.
  // ABERTURAS (2026-10-01, "Projeto a partir de foto" v2 — Matt: "identificar
  // onde tem paredes, janelas, portas, aberturas"). openings = lista do
  // segmento ({type, x_mm, width_mm, height_mm, sill_mm}, x medido da ponta 0
  // da parede, ao longo da face interna); origin = ponta 0 em mundo (p0);
  // thick = distância face interna → externa. Sem aberturas o prisma é
  // EXATAMENTE o de antes (mesmos 6 quads) — nada muda em projeto antigo.
  //
  // Com aberturas, as faces interna e externa viram uma MALHA de células
  // (cortes em todo x e y de abertura, nas duas direções) e só as células
  // fora dos vãos são emitidas. Malha completa, e não faixas verticais, de
  // propósito: faixa gera junção em T, e o buildEdgesForStyle desenha toda
  // aresta usada por um triângulo só — apareceriam riscos verticais
  // atravessando a parede acima/abaixo da janela. Na malha, aresta interna é
  // sempre compartilhada por duas células coplanares (não desenha) e só o
  // contorno do vão sobra (desenha — é o requadro que se quer ver).
  // TEXTURA DA PAREDE (29/11, Minhas texturas — portal-65): seg.tex = { url,
  // t: [largura, altura] mm }. UV plano em metros: face de dentro/fora = ao
  // longo da parede × altura; pontas e topo usam a espessura. A medida real
  // da textura vale (não estica).
  function aplicaTexturaParede(mesh, seg, p0) {
    const tx = seg && seg.tex;
    const L = (typeof window !== 'undefined') ? window.LegnoTexturas : null;
    if (!tx || !tx.url || !L || !L.mapa || !mesh || !mesh.geometry || !seg.alongDir || !seg.intoDir) return;
    const mapa = L.mapa(THREE, tx.url, { renderer });
    if (!mapa) return;
    const tw = (Number(tx.t && tx.t[0]) || 1000) / 1000, th = (Number(tx.t && tx.t[1]) || Number(tx.t && tx.t[0]) || 1000) / 1000;
    const geo = mesh.geometry, pos = geo.attributes.position;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const nor = geo.attributes.normal;
    const ax = seg.alongDir.x || 0, az = seg.alongDir.z || 0, ix = seg.intoDir.x || 0, iz = seg.intoDir.z || 0;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) - p0.x, y = pos.getY(i), z = pos.getZ(i) - p0.z;
      const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
      const ponta = Math.abs(nx * ax + nz * az) > 0.7;
      const al = x * ax + z * az, es = x * ix + z * iz;
      let u, v;
      if (Math.abs(ny) > 0.7) { u = al; v = es; } else { u = ponta ? es : al; v = y; }
      uv[i * 2] = u / tw; uv[i * 2 + 1] = v / th;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    mesh.material.map = mapa;
    mesh.material.color.setScalar(0.92);
    mesh.material.needsUpdate = true;
  }

  function makeWallPrism(footprint, ceilingH, intoDir, alongDir, openings, origin, thick, alturaFim, compL) {
    const [A, B, C, D] = footprint;
    const h = Math.max(ceilingH, 0.01);
    // PAREDE INCLINADA (05/12, Matt: "casa com paredes começando com uma
    // altura e terminando com outra"): altura no começo (h) e no fim
    // (alturaFim), linear ao longo da parede (u medido da origem, 0..compL).
    const h1 = Math.max(Number(alturaFim) > 0 ? Number(alturaFim) : h, 0.01);
    const Lw = Number(compL) > 0 ? Number(compL) : 0;
    const inclinada = Lw > 0 && Math.abs(h1 - h) > 1e-4;
    const hAt = (u) => (inclinada ? h + (h1 - h) * Math.min(1, Math.max(0, u / Lw)) : h);
    const hMax = Math.max(h, h1);
    const pos = [];
    // Emite um quad como 2 triangulos, com a ordem dos vertices ajustada pra
    // a normal apontar pro lado pedido. Fazer isso na conta (e nao "na
    // tentativa") e o que garante que a parede continue solida por fora e
    // vazada por dentro exatamente como a caixa era — o material usa
    // FrontSide, entao winding trocado = face invisivel.
    const quad = (v0, v1, v2, v3, n) => {
      const ux = v1[0] - v0[0], uy = v1[1] - v0[1], uz = v1[2] - v0[2];
      const vx = v2[0] - v0[0], vy = v2[1] - v0[1], vz = v2[2] - v0[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const q = (nx * n[0] + ny * n[1] + nz * n[2]) >= 0 ? [v0, v1, v2, v3] : [v0, v3, v2, v1];
      pos.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
    };
    const b = (P) => [P.x, 0, P.z];
    const ix = (intoDir && intoDir.x) || 0, iz = (intoDir && intoDir.z) || 0;
    const ax = (alongDir && alongDir.x) || 0, az = (alongDir && alongDir.z) || 0;

    const vaos = (Array.isArray(openings) && origin) ? openings.map((o) => {
      const x0 = Number(o.x_mm) / 1000, w = Number(o.width_mm) / 1000;
      const y0 = Math.max(0, Number(o.sill_mm) || 0) / 1000;
      const y1 = Math.min(Math.min(hAt(x0), hAt(x0 + w)) - 0.03, y0 + (Number(o.height_mm) || 0) / 1000);
      return (w > 0.05 && y1 - y0 > 0.05 && Number.isFinite(x0)) ? { x0, x1: x0 + w, y0, y1, type: o.type } : null;
    }).filter(Boolean) : [];
    const ox = origin ? origin.x : 0, oz = origin ? origin.z : 0;
    const uDe = (P) => (P.x - ox) * ax + (P.z - oz) * az;
    const t = (P) => [P.x, hAt(uDe(P)), P.z];
    // ponto da face (interna: recuo 0 a partir de A; externa: a partir de D)
    const pontoFace = (P0, u0, u, y) => [P0.x + ax * (u - u0), y, P0.z + az * (u - u0)];
    const faceComVaos = (P0, P1, n) => {
      const u0 = uDe(P0), u1 = uDe(P1);
      const lo = Math.min(u0, u1), hi = Math.max(u0, u1);
      const us = [lo, hi], ys = [0, hMax];
      vaos.forEach((v) => {
        [v.x0, v.x1].forEach((u) => { if (u > lo + 1e-4 && u < hi - 1e-4) us.push(u); });
        [v.y0, v.y1].forEach((y) => { if (y > 1e-4 && y < hMax - 1e-4) ys.push(y); });
      });
      const uniq = (arr) => arr.sort((p, q) => p - q).filter((v, i, a) => i === 0 || v - a[i - 1] > 1e-5);
      const Y = uniq(ys);
      // topo inclinado: onde ele cruza cada linha de altura vira uma coluna a
      // mais, pra cada célula ter o topo reto OU inclinado inteiro
      if (inclinada) Y.forEach((y) => { const u = (y - h) / (h1 - h) * Lw; if (u > lo + 1e-4 && u < hi - 1e-4) us.push(u); });
      const U = uniq(us);
      for (let i = 0; i < U.length - 1; i++) {
        const um = (U[i] + U[i + 1]) / 2;
        for (let j = 0; j < Y.length - 1; j++) {
          const ym = (Y[j] + Y[j + 1]) / 2;
          if (vaos.some((v) => um > v.x0 && um < v.x1 && ym > v.y0 && ym < v.y1)) continue;
          const yE = Math.max(Y[j], Math.min(Y[j + 1], hAt(U[i]))), yD = Math.max(Y[j], Math.min(Y[j + 1], hAt(U[i + 1])));
          if (yE <= Y[j] + 1e-6 && yD <= Y[j] + 1e-6) continue;
          quad(pontoFace(P0, u0, U[i], Y[j]), pontoFace(P0, u0, U[i + 1], Y[j]),
               pontoFace(P0, u0, U[i + 1], yD), pontoFace(P0, u0, U[i], yE), n);
        }
      }
    };

    if (vaos.length) {
      faceComVaos(A, B, [ix, 0, iz]);                  // face de dentro do ambiente
      faceComVaos(D, C, [-ix, 0, -iz]);                // face de fora
      // Requadro de cada vão: laterais, verga e peitoril, ligando face
      // interna (linha de A) à externa (linha de D). Normal aponta PRO VÃO.
      const T = Number(thick) || 0.15;
      const pin = (u, y) => pontoFace(A, uDe(A), u, y);
      const pout = (u, y) => { const q = pin(u, y); return [q[0] - ix * T, y, q[2] - iz * T]; };
      vaos.forEach((v) => {
        quad(pin(v.x0, v.y0), pout(v.x0, v.y0), pout(v.x0, v.y1), pin(v.x0, v.y1), [ax, 0, az]);
        quad(pin(v.x1, v.y0), pout(v.x1, v.y0), pout(v.x1, v.y1), pin(v.x1, v.y1), [-ax, 0, -az]);
        quad(pin(v.x0, v.y1), pout(v.x0, v.y1), pout(v.x1, v.y1), pin(v.x1, v.y1), [0, -1, 0]);
        if (v.y0 > 1e-4) quad(pin(v.x0, v.y0), pout(v.x0, v.y0), pout(v.x1, v.y0), pin(v.x1, v.y0), [0, 1, 0]);
      });
    } else {
      quad(b(A), b(B), t(B), t(A), [ix, 0, iz]);        // face de dentro do ambiente
      quad(b(D), b(C), t(C), t(D), [-ix, 0, -iz]);      // face de fora
    }
    quad(b(A), b(D), t(D), t(A), [-ax, 0, -az]);      // topo da parede na ponta 0
    quad(b(B), b(C), t(C), t(B), [ax, 0, az]);        // ponta 1
    quad(t(A), t(B), t(C), t(D), [0, 1, 0]);          // topo
    quad(b(A), b(B), b(C), b(D), [0, -1, 0]);         // base

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: WALL_COLOR, roughness: 0.95, metalness: 0.0,
      polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.userData.isRoomSurface = true;
    mesh.userData.roomSurfaceKind = 'wall';
    // Mesma aresta dos moveis (ver makeWallSurface) — agora ela desenha o
    // contorno da MITRA, que e justamente o traco limpo do canto.
    if (typeof Viewer3D !== 'undefined' && Viewer3D.buildEdgesForStyle) {
      const arestas = Viewer3D.buildEdgesForStyle(geom);
      if (arestas) {
        arestas.userData.isRoomSurface = false;
        mesh.add(arestas);
      }
    }
    // Vidro da janela: lâmina fina no meio da espessura, só pra leitura
    // (não entra no raycast — clique atravessa pra parede/móvel atrás).
    vaos.filter((v) => v.type === 'window').forEach((v) => {
      const T = Number(thick) || 0.15;
      const w = v.x1 - v.x0, hh = v.y1 - v.y0;
      const g = new THREE.PlaneGeometry(w, hh);
      const glassMat = new THREE.MeshStandardMaterial({ color: 0xbfd9ea, transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.0, side: THREE.DoubleSide, depthWrite: false });
      const glass = new THREE.Mesh(g, glassMat);
      const uA = uDe(A), um = (v.x0 + v.x1) / 2;
      glass.position.set(A.x + ax * (um - uA) - ix * T / 2, (v.y0 + v.y1) / 2, A.z + az * (um - uA) - iz * T / 2);
      glass.rotation.y = Math.atan2(ix, iz);
      glass.raycast = function () {};
      glass.userData.isRoomSurface = false;
      mesh.add(glass);
    });
    return mesh;
  }

  // Cotas TOTAIS da composição inteira (pedido do usuário: "colocar essas
  // medidas no próprio desenho") — 3 linhas de cota estilo CAD, cada uma numa
  // face diferente do conjunto pra não se cruzarem: largura na FRENTE embaixo
  // (soma de todos os módulos), altura na ESQUERDA (maior módulo) e
  // profundidade na DIREITA (maior módulo). labels = { width, height, depth }
  // já vêm formatados por portal.js (respeitando a unidade escolhida pelo
  // cliente — mm/cm/m/pol/ft), esta função só desenha, não formata número
  // nenhum.
  function buildDimensionAnnotations(totalWidth, maxHeight, maxDepth, labels) {
    const group = new THREE.Group();
    const tick = Math.max(Math.min(Math.max(totalWidth, maxHeight, maxDepth) * 0.02, 0.06), 0.02);
    const margin = Math.max(Math.min(Math.max(totalWidth, maxHeight, maxDepth) * 0.08, 0.35), 0.12);

    if (labels && labels.width) {
      const z = maxDepth + margin;
      const y = 0;
      group.add(makeLine(new THREE.Vector3(-totalWidth / 2, y, z), new THREE.Vector3(totalWidth / 2, y, z)));
      group.add(makeLine(new THREE.Vector3(-totalWidth / 2, y, z - tick), new THREE.Vector3(-totalWidth / 2, y, z + tick)));
      group.add(makeLine(new THREE.Vector3(totalWidth / 2, y, z - tick), new THREE.Vector3(totalWidth / 2, y, z + tick)));
      const label = makeTextSprite(labels.width);
      label.position.set(0, 0.12, z);
      group.add(label);
    }

    if (labels && labels.height) {
      const x = -totalWidth / 2 - margin;
      const z = 0;
      group.add(makeLine(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, maxHeight, z)));
      group.add(makeLine(new THREE.Vector3(x - tick, 0, z), new THREE.Vector3(x + tick, 0, z)));
      group.add(makeLine(new THREE.Vector3(x - tick, maxHeight, z), new THREE.Vector3(x + tick, maxHeight, z)));
      const label = makeTextSprite(labels.height);
      label.position.set(x - 0.1, maxHeight / 2, z);
      group.add(label);
    }

    if (labels && labels.depth) {
      const x = totalWidth / 2 + margin;
      const y = 0;
      group.add(makeLine(new THREE.Vector3(x, y, 0), new THREE.Vector3(x, y, maxDepth)));
      group.add(makeLine(new THREE.Vector3(x - tick, y, 0), new THREE.Vector3(x + tick, y, 0)));
      group.add(makeLine(new THREE.Vector3(x - tick, y, maxDepth), new THREE.Vector3(x + tick, y, maxDepth)));
      const label = makeTextSprite(labels.depth);
      label.position.set(x + 0.1, 0.06, maxDepth / 2);
      group.add(label);
    }

    // Tag pro teste de AR (2026-08-01, ver generateArGlbForProject em
    // portal.js): cotas CAD (linhas/rótulos) não fazem sentido plantadas no
    // ambiente real do cliente — export busca por este nome pra esconder
    // antes de exportar o .glb (GLTFExporter.parse com onlyVisible:true,
    // default, pula tudo invisible), sem remover nada da cena ao vivo.
    group.name = 'ar-export-exclude';
    return group;
  }

  // Ambiente da casa em volta da composição (pedido do usuário): parede de
  // fundo com a LINHA DO TETO na altura do pé direito informado pelo
  // cliente, BASEBOARD (rodapé da casa) correndo ao longo da parede, piso, e
  // uma linha tracejada de altura máxima permitida (pé direito − 5" — os
  // móveis nunca chegam nela porque a régua de altura já trava antes, ver
  // ceilingMaxHeightMm em portal.js; a linha só EXPLICA o limite pro
  // cliente). A parede/baseboard/piso avançam pros LADOS bem além dos
  // móveis (margem proporcional) — também pedido do usuário: dá pra ver o
  // baseboard seguindo livre, mostrando que não tem nada encostado neles.
  // room = { ceiling_m, baseboard_h_m, ceilingLabel, maxHeightLabel, minimal }
  // — tudo opcional; sem room, a cena fica exatamente como era (só os
  // móveis). room.minimal (pedido do usuário, 2026-07-19: "coloca so linha
  // de piso e teto", pras imagens-base mandadas pra IA — ver
  // renderCompositionForAiSnapshot em portal.js): pula a linha tracejada de
  // altura máxima, o baseboard tracejado, e os dois rótulos de texto — só as
  // 2 linhas sólidas (chão + teto) ficam.
  const BASEBOARD_DEPTH_M = 0.019; // ~3/4" — espessura típica de baseboard
  // Junção automática de rodapé (migration 137) — "folga zero" pra fundir 2
  // peças de módulos vizinhos numa peça só. Mesma tolerância que "esticar até
  // encostar" já usa (PROJECT_TOUCH_GAP_EPS_MM, portal-06c-projetos-canvas-
  // 3d-acoes.js) — não é exatamente 0 porque ponto flutuante de posição em
  // metros nunca bate exato, mas 0.5mm não é uma folga real de fabricação.
  const BASEBOARD_JOIN_GAP_EPS_M = 0.0005;
  const CEILING_CLEARANCE_M = 0.127; // 5" — afastamento mínimo móvel→teto
  // Pedido do usuário, 2026-07-16 ("subir a linha trasejada em 5inches"):
  // depois de alinhar a linha tracejada com a régua de altura MÁXIMA
  // (ceilingMaxHeightMm() em portal.js, que desconta o rodapé), o usuário
  // pediu explicitamente pra subir a linha 5" — decisão dele, mantendo o
  // desconto de rodapé na régua de altura (não mexe em ceilingMaxHeightMm()
  // nem no valor máximo que o cliente consegue configurar, só onde a linha
  // de referência é DESENHADA). Mesma constante/comentário do viewer3d.js.
  const MAX_HEIGHT_LINE_RAISE_M = 0.127; // 5"
  // Profundidade mínima do piso sólido quando o ambiente não define uma
  // (parede única / móveis rasos) — ver makeFloorSurface e o uso em
  // buildRoomEnvironment/buildRoomEnvironmentMultiWall.
  const ROOM_MIN_FLOOR_DEPTH_M = 1.8;

  // Retângulo REAL do piso desenhado (metros, mundo) — guardado na construção
  // do ambiente e exposto por getFloorRectM(). Existe porque portal.js precisa
  // travar o módulo ILHA dentro do piso e, até 2026-08-13, ele ESTIMAVA essa
  // área por conta própria: o móvel parava antes da borda visível ("nao vem
  // ate a ponta do piso. que ta livre"). Uma conta só, no lugar onde o piso é
  // de fato desenhado.
  let lastFloorRectM = null;

  // exactWidth (pedido do usuário, 2026-07-26: "gostaria de ver o final das
  // paredes, conforme medidas delas", depois "nao estou vendo as ultimas
  // alteracoes de piso e final da parede no 3D" — a versão original desse
  // pedido só tinha sido aplicada em viewer3d.js/rebuildRoomEnv, o
  // configurador de UM módulo só, não neste arquivo, que é quem desenha o
  // "Visualizar 3D" da aba Projetos) — true quando `totalWidth` é a largura
  // REAL da parede (renderFreeform, aba Projetos, forma 'single'), não uma
  // soma arbitrária de módulos (render/Composição, que não tem conceito de
  // parede — continua com a margem antiga, sem end-caps). Com exactWidth: a
  // linha termina exatamente no canto de verdade (sem a margem de 35%) e
  // ganha um traço vertical (chão até teto) em cada ponta marcando "aqui a
  // parede acaba" — mesmo tratamento de viewer3d.js/rebuildRoomEnv.
  function buildRoomEnvironment(totalWidth, maxDepth, room, exactWidth) {
    const group = new THREE.Group();
    const margin = exactWidth ? 0 : Math.max(totalWidth * 0.35, 0.9); // sobra de parede/baseboard pra cada lado
    const wallW = totalWidth + margin * 2;
    const ceilingH = room.ceiling_m;
    const baseH = room.baseboard_h_m || 0;

    // Superfícies SÓLIDAS (piso + parede) — pedido do usuário 2026-08-08
    // ("AMBOS - colocar chao", opção "piso sólido + paredes sólidas"). Isso
    // REVERTE em parte a escolha antiga de "só linhas limpas sobre o fundo
    // branco" (ver comentário logo abaixo, mantido porque as LINHAS continuam
    // todas exatamente como eram, desenhadas por cima das superfícies). O piso
    // avança pra dentro do ambiente até um pouco além do móvel mais fundo, com
    // um mínimo (ROOM_MIN_FLOOR_DEPTH_M) pra nunca ficar uma tira estreita
    // quando os móveis são rasos. Modo minimal (imagem-base pra IA, ver
    // room.minimal) continua SEM superfície nenhuma — a IA recebe o desenho
    // limpo de sempre.
    if (!room.minimal) {
      const floorDepth = Math.max((maxDepth || 0) + 0.6, ROOM_MIN_FLOOR_DEPTH_M);
      lastFloorRectM = { x0: -wallW / 2, x1: wallW / 2, z0: 0, z1: floorDepth };
      group.add(makeFloorSurface(-wallW / 2, wallW / 2, 0, floorDepth));
      group.add(makeFloorGrid(-wallW / 2, wallW / 2, 0, floorDepth));
      if (ceilingH > 0) {
        group.add(makeWallSurface(
          { x: -wallW / 2, z: 0 }, { x: wallW / 2, z: 0 },
          ceilingH, { x: 0, z: 1 }
        ));
      }
    }

    // Estilo escolhido pelo usuário ("deixa igual do cima"): SEM parede/piso
    // 3D — só linhas limpas sobre o fundo branco, como as do teto. Em cima:
    // linha sólida do teto + tracejada da altura máxima. Embaixo, espelhado:
    // linha sólida do CHÃO + tracejada do BASEBOARD, todas correndo a
    // largura inteira (bem além dos móveis, mostrando que não tem nada
    // encostado nos lados).
    // Linha do chão — sólida, na base da parede (y=0).
    group.add(makeLine(
      new THREE.Vector3(-wallW / 2, 0, 0.003),
      new THREE.Vector3(wallW / 2, 0, 0.003)
    ));

    // Linha do teto + rótulo com o pé direito informado (rótulo pulado em
    // modo minimal — ver comentário de room acima).
    group.add(makeLine(
      new THREE.Vector3(-wallW / 2, ceilingH, 0.003),
      new THREE.Vector3(wallW / 2, ceilingH, 0.003)
    ));
    // (rótulo do pé-direito removido em 2026-08-13 — ver o comentário grande
    // sobre rodapé/rodaforro na versão multi-parede desta função.)

    // (tracejadas de altura máxima e de rodapé removidas em 2026-08-13 —
    // ver o comentário grande na versão multi-parede desta função. A REGRA
    // de altura máxima continua valendo em ceilingMaxHeightMm/portal.js;
    // saiu só o desenho da linha.)

    // Traço vertical (chão até teto) em cada ponta — só quando a largura é
    // REAL (exactWidth), marcando o canto de verdade da parede (ver
    // comentário grande em cima da assinatura da função).
    if (exactWidth) {
      group.add(makeLine(new THREE.Vector3(-wallW / 2, 0, 0.003), new THREE.Vector3(-wallW / 2, ceilingH, 0.003)));
      group.add(makeLine(new THREE.Vector3(wallW / 2, 0, 0.003), new THREE.Vector3(wallW / 2, ceilingH, 0.003)));
    }

    // Tag pro teste de AR — ver comentário em buildDimensionAnnotations.
    group.name = 'ar-export-exclude';
    return group;
  }

  // Versão multi-parede de buildRoomEnvironment (pedido do usuário,
  // 2026-07-25: forma dupla/C-U na aba Projetos) — em vez de UMA parede
  // centrada em X=0, desenha uma linha de chão/teto/rodapé/altura-máxima por
  // SEGMENTO de parede, cada um na posição/direção de verdade (ver
  // getProjectWallGeometry em portal.js). segments = [{ originX, originZ,
  // alongDir:{x,z}, widthM, margin, label }].
  // CORRIGIDO (2026-07-26, usuário: "nao estou vendo as ultimas alteracoes de
  // piso e final da parede no 3D" — o pedido anterior de "ver o final das
  // paredes" só tinha sido aplicado em viewer3d.js/rebuildRoomEnv, não aqui,
  // que é quem desenha o "Visualizar 3D" da aba Projetos de verdade): margin
  // agora é sempre 0 (renderFreeformWalls não manda mais margem nenhuma pra
  // 'main' — CADA segmento aqui já é uma parede REAL, sem "ponta solta" que
  // precise de sobra) e cada segmento ganha um traço vertical (chão até
  // teto) nas DUAS pontas (p0/p1) marcando o canto de verdade — mesmo
  // tratamento de buildRoomEnvironment(exactWidth=true)/viewer3d.js. label=true
  // desenha o texto do pé-direito só uma vez (evita repetir o mesmo rótulo em
  // 2-3 paredes).
  function buildRoomEnvironmentMultiWall(segments, room) {
    cutawayItens = [];
    const group = new THREE.Group();
    const ceilingRoomH = room.ceiling_m;
    const ceilingH = ceilingRoomH; // usos fora do loop por parede (piso etc.)
    const baseH = room.baseboard_h_m || 0;

    // PISO SÓLIDO do ambiente (pedido do usuário 2026-08-08, "colocar chao").
    // Aqui não existe uma "profundidade do cômodo" cadastrada em lugar nenhum:
    // o ambiente é definido só pelos SEGMENTOS de parede (1 a 3, ver
    // getProjectWallGeometry em portal.js). O retângulo do piso é a caixa
    // delimitadora das PONTAS de todas as paredes, esticada pra dentro do
    // ambiente até um mínimo. Em L/C-U isso já dá o cômodo certo (as paredes
    // laterais correm ao longo de Z, então a caixa delimitadora sozinha já
    // tem a profundidade real); em parede única a caixa é degenerada (tudo em
    // z=0) e o mínimo é quem manda.
    if (!room.minimal && (segments || []).length) {
      let fx0 = Infinity, fx1 = -Infinity, fz0 = Infinity, fz1 = -Infinity;
      (segments || []).forEach((seg) => {
        const ax = seg.alongDir.x, az = seg.alongDir.z;
        [[seg.originX, seg.originZ], [seg.originX + ax * seg.widthM, seg.originZ + az * seg.widthM]]
          .forEach(([px, pz]) => {
            fx0 = Math.min(fx0, px); fx1 = Math.max(fx1, px);
            fz0 = Math.min(fz0, pz); fz1 = Math.max(fz1, pz);
          });
      });
      // PAREDE ÚNICA EM QUALQUER DIREÇÃO (2026-11-11, Matt: "quando deixo só
      // uma parede preciso um piso indo pra frente dessa parede, hoje quando
      // deixo uma só ele some"). A caixa das pontas de UMA parede é uma
      // linha; o mínimo antigo só esticava em +Z, então uma parede correndo
      // ao longo de Z (ou olhando pra -Z) ficava com uma tira de 30 cm, ou
      // com o piso ATRÁS dela. Agora, quando a caixa é estreita demais em
      // qualquer eixo, o piso avança pra FRENTE de cada parede (intoDir, o
      // lado que a face visível olha — o mesmo de makeWallSurface).
      if (fz1 - fz0 < ROOM_MIN_FLOOR_DEPTH_M || fx1 - fx0 < ROOM_MIN_FLOOR_DEPTH_M) {
        (segments || []).forEach((seg) => {
          const ix = seg.intoDir ? Number(seg.intoDir.x) || 0 : 0;
          const iz = seg.intoDir ? Number(seg.intoDir.z) || 0 : 0;
          if (!ix && !iz) return;
          const ax = seg.alongDir.x, az = seg.alongDir.z;
          [[seg.originX, seg.originZ], [seg.originX + ax * seg.widthM, seg.originZ + az * seg.widthM]]
            .forEach(([px, pz]) => {
              const qx = px + ix * ROOM_MIN_FLOOR_DEPTH_M, qz = pz + iz * ROOM_MIN_FLOOR_DEPTH_M;
              fx0 = Math.min(fx0, qx); fx1 = Math.max(fx1, qx);
              fz0 = Math.min(fz0, qz); fz1 = Math.max(fz1, qz);
            });
        });
      }
      if (fz1 - fz0 < ROOM_MIN_FLOOR_DEPTH_M) fz1 = fz0 + ROOM_MIN_FLOOR_DEPTH_M;
      if (fx1 - fx0 < 0.3) fx1 = fx0 + 0.3;
      // PISO ESTICADO (05/12, Matt: "é pra usar o mesmo floor que usa hoje,
      // só poder esticar ele"): cada borda anda o quanto foi arrastada no
      // editor de paredes (pisoExt, mm, positivo = cresce; vem na 1ª parede).
      const segExt = (segments || []).find((s) => s && s.pisoExt);
      if (segExt) {
        const e = segExt.pisoExt, n = (v) => (isFinite(Number(v)) ? Number(v) / 1000 : 0);
        fx0 -= n(e.x0); fx1 += n(e.x1); fz0 -= n(e.z0); fz1 += n(e.z1);
        if (fx1 - fx0 < 0.3) fx1 = fx0 + 0.3;
        if (fz1 - fz0 < 0.3) fz1 = fz0 + 0.3;
      }
      lastFloorRectM = { x0: fx0, x1: fx1, z0: fz0, z1: fz1 };
      group.add(makeFloorSurface(fx0, fx1, fz0, fz1));
      group.add(makeFloorGrid(fx0, fx1, fz0, fz1));
    }

    // Ponta 0 ou 1 de um segmento, em mundo — usada pelo teste de canto
    // (ver 'encosta' logo abaixo).
    const pontoDoSegmento = (sg, qual) => {
      const a = sg.alongDir.x, b = sg.alongDir.z;
      const m = sg.margin || 0;
      return qual === 0
        ? { x: sg.originX - a * m, z: sg.originZ - b * m }
        : { x: sg.originX + a * (sg.widthM + m), z: sg.originZ + b * (sg.widthM + m) };
    };
    (segments || []).forEach((seg, i) => {
      // altura desta parede (01/11): própria ou a do ambiente
      const ceilingH = seg.ceilingM > 0 ? seg.ceilingM : ceilingRoomH;
      // altura no FIM da parede (05/12, parede inclinada) — sem ela, igual ao começo
      const ceilingFimH = seg.ceilingFimM > 0 ? seg.ceilingFimM : ceilingH;
      const ax = seg.alongDir.x, az = seg.alongDir.z;
      const margin = seg.margin || 0;
      const p0 = new THREE.Vector3(seg.originX - ax * margin, 0, seg.originZ - az * margin);
      const p1 = new THREE.Vector3(seg.originX + ax * (seg.widthM + margin), 0, seg.originZ + az * (seg.widthM + margin));

      // Superfície sólida desta parede (ver makeWallSurface) — a face visível
      // olha pra intoDir, então vista de FORA do ambiente a parede some
      // (backface culling) e não tapa o projeto. seg.intoDir vem de
      // renderFreeformWalls; sem ele (chamador antigo), pula a superfície e o
      // desenho fica só de linhas, exatamente como era antes.
      // Encosta em alguém nesta ponta? Devolve o ÍNDICE da vizinha (-1 = ponta
      // solta). Antes era um booleano ('encosta'), que bastava pra decidir
      // "estica ou não estica"; a meia-esquadria precisa saber QUAL parede,
      // pra cruzar as faces com as dela. 12cm de tolerância — abaixo da
      // própria espessura da parede, então só conta encontro de verdade.
      const TOL_CANTO = 0.12;
      const vizinhaEm = (px, pz) => {
        let achou = -1;
        (segments || []).forEach((o, j) => {
          if (j === i || achou >= 0) return;
          const a = pontoDoSegmento(o, 0), b = pontoDoSegmento(o, 1);
          if (Math.hypot(a.x - px, a.z - pz) < TOL_CANTO || Math.hypot(b.x - px, b.z - pz) < TOL_CANTO) achou = j;
        });
        return achou;
      };
      const temParede = !room.minimal && ceilingH > 0 && !!seg.intoDir;
      const juntaIni = temParede ? vizinhaEm(p0.x, p0.z) : -1;
      const juntaFim = temParede ? vizinhaEm(p1.x, p1.z) : -1;

      if (temParede) {
        // Reta de uma FACE (interna ou externa) do segmento, em mundo:
        // ponto + direção. A face interna fica sobre a linha do segmento,
        // recuada só o fio de folga; a externa, uma espessura atrás.
        const faceDoSegmento = (sg, externa) => {
          const jx = (sg.intoDir && sg.intoDir.x) || 0;
          const jz = (sg.intoDir && sg.intoDir.z) || 0;
          const rec = WALL_SURFACE_BACKOFF_M + (externa ? WALL_THICKNESS_M : 0);
          const q = pontoDoSegmento(sg, 0);
          return { P: { x: q.x - jx * rec, z: q.z - jz * rec }, D: { x: sg.alongDir.x, z: sg.alongDir.z } };
        };
        // Cruzamento de duas retas no plano XZ. null = paralelas (paredes
        // colineares: não há esquadria a fazer, a ponta fica reta).
        const cruzaRetas = (r1, r2) => {
          const den = r1.D.x * r2.D.z - r1.D.z * r2.D.x;
          if (Math.abs(den) < 1e-6) return null;
          const t = ((r2.P.x - r1.P.x) * r2.D.z - (r2.P.z - r1.P.z) * r2.D.x) / den;
          return { x: r1.P.x + r1.D.x * t, z: r1.P.z + r1.D.z * t };
        };
        // Ângulo quase raso (duas paredes quase em linha) manda a mitra pro
        // infinito e a parede sai com um espeto. Acima de 4 espessuras de
        // distância a ponta volta a ser reta — fresta de canto é bem menos
        // feio que bico de agulha.
        const LIMITE_MITRA_M = WALL_THICKNESS_M * 4;
        const valida = (pt, ref) => pt && Math.hypot(pt.x - ref.x, pt.z - ref.z) < LIMITE_MITRA_M ? pt : null;

        const ix = seg.intoDir.x || 0, iz = seg.intoDir.z || 0;
        const recua = (P, r) => ({ x: P.x - ix * r, z: P.z - iz * r });
        const IN = WALL_SURFACE_BACKOFF_M, OUT = WALL_SURFACE_BACKOFF_M + WALL_THICKNESS_M;
        let A = recua(p0, IN), D = recua(p0, OUT);
        let B = recua(p1, IN), C = recua(p1, OUT);

        [[juntaIni, p0, 'ini'], [juntaFim, p1, 'fim']].forEach(([idxViz, pRef, qual]) => {
          if (idxViz < 0) return;
          const viz = segments[idxViz];
          if (!viz || !viz.intoDir) return;
          // 05/12: canto reto foi testado aqui e voltou (Matt: "não quero essa linha da
          // emenda da parede aparecendo... deixa 45 graus na junção, mas no layout 90").
          // No 3D fica a meia-esquadria; o editor de paredes desenha 90°.
          const dentro = valida(cruzaRetas(faceDoSegmento(seg, false), faceDoSegmento(viz, false)), pRef);
          const fora = valida(cruzaRetas(faceDoSegmento(seg, true), faceDoSegmento(viz, true)), pRef);
          if (!dentro || !fora) return;
          if (qual === 'ini') { A = dentro; D = fora; } else { B = dentro; C = fora; }
        });

        const wallSurface = makeWallPrism([A, B, C, D], ceilingH, seg.intoDir, seg.alongDir, seg.openings, p0, OUT - IN, ceilingFimH, seg.widthM + 2 * margin);
        // De qual parede esta superfície é — lido por pickRoomSurfaceAt pra o
        // duplo toque "mostra essa parede de frente" (iPad) saber qual parede
        // ativar sem depender de nenhum módulo estar em cima dela.
        wallSurface.userData.wallIndex = seg.wallIndex;
        try { aplicaTexturaParede(wallSurface, seg, p0); } catch (e) { console.warn('[textura parede]', e); }
        group.add(wallSurface);
        cutawayItens.push({ obj: wallSurface, ix, iz, px: A.x, pz: A.z, h: Math.max(ceilingH, ceilingFimH), w: seg.wallIndex });
      }

      group.add(makeLine(p0.clone(), p1.clone()));
      // linhas de cima e de canto descem junto com a parede rebaixada (mesma
      // escala Y — nascem em y=0..ceilingH)
      const rebaixavel = (obj) => {
        if (seg.intoDir) cutawayItens.push({ obj, ix: seg.intoDir.x || 0, iz: seg.intoDir.z || 0, px: p0.x, pz: p0.z, h: ceilingH, w: seg.wallIndex });
        return obj;
      };
      group.add(rebaixavel(makeLine(p0.clone().setY(ceilingH), p1.clone().setY(ceilingFimH))));
      // Traço vertical de canto SÓ na ponta solta (2026-08-18). Na ponta
      // encostada ele fica enterrado dentro da mitra e cruza o contorno dela —
      // era parte do risco que aparecia no vértice.
      if (juntaIni < 0) group.add(rebaixavel(makeLine(p0.clone(), p0.clone().setY(ceilingH))));
      if (juntaFim < 0) group.add(rebaixavel(makeLine(p1.clone(), p1.clone().setY(ceilingFimH))));

      // ==================================================================
      // RÓTULO DE TETO E TRACEJADAS DE RODAPÉ/RODAFORRO — REMOVIDOS
      // ==================================================================
      // (2026-08-13, Matt: "essas linhas de limite que fizemos lá no começo
      // pode eliminar" — rodapé e rodaforro.)
      //
      // Elas nasceram quando o ambiente era só um desenho de linhas: sem
      // parede sólida, a tracejada era a ÚNICA pista de onde ia o rodapé e até
      // onde o móvel podia subir. Agora a parede tem volume, o piso tem
      // malha e o canto fecha — as tracejadas viraram ruído em cima do
      // desenho, ainda por cima em vermelho, competindo com o contorno de
      // seleção do módulo (que também é vermelho).
      //
      // O QUE NÃO MUDOU: a REGRA continua valendo. ceilingMaxHeightMm() em
      // portal.js segue descontando teto − 5" − rodapé pra limitar a altura do
      // módulo, e a regra do móvel suspenso sobre o rodapé (mais abaixo neste
      // arquivo) segue igual. Saiu o desenho da linha, não o limite.
    });

    // Tag pro teste de AR — ver comentário em buildDimensionAnnotations.
    group.name = 'ar-export-exclude';
    return group;
  }

  // assemblies = [{ group, width_m, height_m, depth_m }, ...] — um por slot
  // da composição, na mesma ordem esquerda->direita já usada em
  // compositionSlots (ver portal.js), cada um vindo pronto de
  // Viewer3D.buildStandaloneAssembly. Cada group nasce com X/Z centrados
  // localmente (mesma convenção do viewer singular: piso em Y=0, centro em
  // X=0/Z=0) — aqui só deslocamos cada um: no eixo X pra ficarem em fileira,
  // e no eixo Z pra todos ficarem com o FUNDO alinhado (mesma "parede"),
  // já que módulos de profundidades diferentes lado a lado normalmente
  // encostam na mesma parede, não ficam centralizados na mesma profundidade.
  // labels (opcional) = { width, height, depth } — texto JÁ formatado por
  // portal.js (respeitando mm/cm/m/pol/ft escolhido pelo cliente), pra
  // desenhar as cotas TOTAIS direto no desenho 3D (pedido do usuário: "eu
  // pensei em colocar essas medidas no próprio desenho"). Sem essa lista (ou
  // com uma medida faltando), simplesmente não desenha aquela cota — resto
  // da cena continua igual.
  function render(assemblies, labels, room) {
    if (!scene || !available()) return;
    onResize();
    clearGroups();
    // Reconstruída do zero a cada render — os assemblies antigos (e as
    // pivots/grupos que suas entradas de openables apontavam) já foram
    // descartados por clearGroups() acima. Cada assembly novo já nasce no
    // ângulo/estado certo (portal.js passa doors/drawers atuais pra
    // Viewer3D.buildStandaloneAssembly), só falta juntar as listas pra
    // animate() conseguir interpolar o PRÓXIMO toggle.
    const aberturaAntes = lembraAberturaPorSlot();
    currentOpenables = [];

    const list = (assemblies || []).filter((a) => a && a.group);
    if (!list.length) return;

    // Empilhamento vertical (pedido do usuário, 2026-07-16): cada assembly
    // pode trazer um `stack_on_id` (id do assembly de baixo, mesma coluna —
    // ver portal.js/generateComposition3D) e um `floor_height_m` (altura do
    // CHÃO DE VERDADE até a base dele, em metros — 0 = no chão). Assemblies
    // SEM stack_on_id são a BASE de uma coluna e avançam a fileira
    // esquerda->direita normalmente, exatamente como antes; um assembly COM
    // stack_on_id não abre coluna nova — reaproveita o centerX já calculado
    // pra base da coluna dele (mesmo X), só varia no eixo Y. Sem nenhum
    // stack_on_id (composições antigas, todo mundo é base), baseList ===
    // list e este bloco se comporta byte a byte como antes.
    const baseList = list.filter((a) => !a.stack_on_id);
    const stackedByBaseId = new Map();
    list.forEach((a) => { if (a.stack_on_id) stackedByBaseId.set(a.stack_on_id, a); });

    const totalWidth = baseList.reduce((sum, a) => sum + a.width_m, 0) + GAP_M * Math.max(baseList.length - 1, 0);
    let cursorX = -totalWidth / 2;
    let maxHeight = 0;
    let maxDepth = 0;

    // Posiciona UM assembly (base ou empilhado) em centerX já resolvido —
    // extraído do corpo antigo do forEach pra poder ser chamado duas vezes
    // por coluna (base + o que estiver empilhado em cima dela), sem duplicar
    // a lógica de chão/parede/baseboard.
    const placeOne = (a, centerX) => {
      a.group.position.x = centerX;
      // floor_height_m desloca o group a partir do chão de verdade (0 =
      // sempre foi o comportamento — position.y nunca era setado antes,
      // ficava no default 0 do THREE.Group).
      a.group.position.y = a.floor_height_m || 0;
      // Fundo (local z = -depth/2) de QUALQUER módulo cai em z=0 do mundo,
      // não importa a profundidade dele — módulos rasos/fundos ficam com a
      // mesma parede de trás, como no uso real.
      //
      // NADA AFASTA O MÓVEL DA PAREDE (2026-08-15, Matt: "nao pode afastar de
      // lugar nenhum. se tiver alguma regra de rodape, jogar pra frente, pode
      // eliminar tudo isso"). Existia aqui uma regra que recuava o móvel de
      // CHÃO pela espessura do rodapé (BASEBOARD_DEPTH_M) pra ele "tapar" o
      // rodapé como na vida real. Na prática, num projeto de marcenaria o
      // móvel é instalado rente à parede (o rodapé é recortado, não
      // contornado), e o recuo só aparecia como um vão errado entre o móvel e
      // a parede. Removida nos três renderers + photoreal.js.
      a.group.position.z = a.depth_m / 2;
      scene.add(a.group);
      currentGroups.push(a.group);
      if (Array.isArray(a.openables) && a.openables.length) {
        a.openables.forEach((op) => { op.slotId = a.id; });
        currentOpenables.push(...a.openables);
        reaplicaAberturaPorSlot(aberturaAntes, a.openables);
      }
      // Altura "total" de um bloco pro enquadramento/cotas é o TOPO dele
      // (chão + altura própria), não só a altura própria — um módulo
      // empilhado alto no ar não pode ficar cortado fora do quadro.
      maxHeight = Math.max(maxHeight, (a.floor_height_m || 0) + a.height_m);
      maxDepth = Math.max(maxDepth, a.depth_m);
    };

    baseList.forEach((a) => {
      const centerX = cursorX + a.width_m / 2;
      placeOne(a, centerX);
      const stacked = stackedByBaseId.get(a.id);
      if (stacked) placeOne(stacked, centerX);
      cursorX += a.width_m + GAP_M;
    });

    // Junção automática de rodapé (migration 137) — GAP_M é sempre 0 aqui,
    // então qualquer par de colunas consecutivas já nasce encostado; a
    // função decide sozinha, por par, se funde de verdade (cadastro +
    // comprimento máximo + botão "Encaixe").
    applyBaseboardJoins(baseList);

    if (room && room.ceiling_m > 0) {
      const envGroup = buildRoomEnvironment(totalWidth, maxDepth, room);
      scene.add(envGroup);
      currentGroups.push(envGroup);
    }

    if (labels) {
      const dimGroup = buildDimensionAnnotations(totalWidth, maxHeight, maxDepth, labels);
      scene.add(dimGroup);
      currentGroups.push(dimGroup);
    }

    // Enquadramento: com ambiente, a altura de referência passa a ser o pé
    // direito — a linha do teto (e o rótulo acima dela) precisa caber no
    // quadro inicial, não só os móveis.
    const frameH = room && room.ceiling_m > 0 ? Math.max(maxHeight, room.ceiling_m + 0.25) : maxHeight;
    const target = new THREE.Vector3(0, frameH / 2, maxDepth / 2);

    // Enquadramento PRECISO (pedido do usuário, 2026-07-16: "o zoom ainda
    // tira o que fica nas bordas pra fora... mais preciso nos módulos
    // inseridos") — mesmo raciocínio/fórmula do enquadramento do
    // configurador de um módulo só (ver comentário equivalente em
    // viewer3d.js/update, bloco "refit"): raio da ESFERA que contém a caixa
    // totalWidth×frameH×maxDepth inteira (metade da diagonal espacial), e a
    // distância exata que encosta essa esfera nas bordas do FOV da câmera —
    // considerando TANTO o FOV vertical quanto o horizontal (camera.aspect,
    // já atualizado por onResize() no início desta função). A fórmula
    // antiga (dist = maxDim*2.4, câmera num ponto fixo) não garantia
    // matematicamente que a composição inteira coubesse no quadro pra
    // qualquer proporção/tamanho — sobrava corte nas bordas em composições
    // bem largas/rasas ou telas estreitas.
    const R = 0.5 * Math.sqrt(totalWidth * totalWidth + frameH * frameH + maxDepth * maxDepth);
    const margin = 1.15;
    const dir = new THREE.Vector3(0.8, 0.55, 0.95).normalize();
    const fovYRad = (camera.fov || 35) * Math.PI / 180;
    const aspect = camera.aspect || 1;
    const fovXRad = 2 * Math.atan(Math.tan(fovYRad / 2) * aspect);
    const dist = Math.max(R / Math.sin(fovYRad / 2), R / Math.sin(fovXRad / 2)) * margin;
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target.x, target.y, target.z);
    if (controls) { controls.target.copy(target); controls.update(); }

    lastFitTarget = target.clone();
    lastFitTotalWidth = totalWidth;
    lastFitFrameH = frameH;
    lastFitMaxDepth = maxDepth;
  }

  // Espaço entre "camadas" de profundidade (pedido do usuário, 2026-07-21:
  // vista 3D da tela de Projetos) — cada z_order a mais (ver
  // renderProjectSlotDepth/resolveProjectSlotDepth em portal.js) empurra o
  // módulo esse tanto mais pra FRENTE da parede, só pra dar uma noção visual
  // de profundidade quando dois módulos se sobrepõem no canvas 2D; não é
  // uma medida real cadastrada em lugar nenhum, só um valor razoável de
  // separação.
  const FREEFORM_DEPTH_STEP_M = 0.06;

  // Posicionamento de POSIÇÃO LIVRE (pedido do usuário, 2026-07-21: "próxima
  // etapa, visualizar 3d" na aba Projetos) — mesma ideia de render() acima
  // (cada assembly já vem pronto de Viewer3D.buildStandaloneAssembly, só
  // posiciona), mas SEM a fileira esquerda->direita automática: usa a
  // posição x_m REAL de cada módulo no canvas 2D (ver x_mm em projectSlots/
  // portal.js) — wallWidthM é a largura do AMBIENTE inteiro (não a soma dos
  // módulos), então o enquadramento mostra a parede toda, com os vãos vazios
  // aparecendo de verdade. z_order (profundidade/camada, ver
  // resolveProjectSlotDepth em portal.js) empurra o módulo pra frente em
  // degraus de FREEFORM_DEPTH_STEP_M — mesma regra do baseboard (móvel no
  // chão recua a espessura do rodapé) que render() já usa, replicada aqui.
  function renderFreeform(assemblies, wallWidthM, room) {
    if (!scene || !available()) return;
    onResize();
    clearGroups();
    const aberturaAntes = lembraAberturaPorSlot();
    currentOpenables = [];
    adicionaArquitetura();

    const list = (assemblies || []).filter((a) => a && a.group);
    const totalWidth = Math.max(Number(wallWidthM) || 0, 0.3);
    let maxHeight = 0;
    let maxDepth = 0;

    list.forEach((a) => {
      a.group.position.x = -totalWidth / 2 + Number(a.x_m || 0) + a.width_m / 2;
      a.group.position.y = a.floor_height_m || 0;
      // Sem recuo de rodapé — ver comentário em placeOne() acima (2026-08-15:
      // nada afasta o móvel da parede).
      const layerZ = Number(a.z_order || 0) * FREEFORM_DEPTH_STEP_M;
      a.group.position.z = a.depth_m / 2 + layerZ;
      scene.add(a.group);
      currentGroups.push(a.group);
      if (Array.isArray(a.openables) && a.openables.length) {
        a.openables.forEach((op) => { op.slotId = a.id; });
        currentOpenables.push(...a.openables);
        reaplicaAberturaPorSlot(aberturaAntes, a.openables);
      }
      maxHeight = Math.max(maxHeight, (a.floor_height_m || 0) + a.height_m);
      maxDepth = Math.max(maxDepth, a.depth_m + layerZ);
    });
    // Junção (rodapé/gola) também no projeto de parede única — este caminho
    // nunca chamava (2026-10-08).
    applyBaseboardJoins(list);

    if (room && room.ceiling_m > 0) {
      // exactWidth=true: totalWidth AQUI é wallWidthM, a largura REAL da
      // parede (não uma soma de módulos, ver comentário de renderFreeform
      // acima) — termina no canto de verdade + end-caps verticais, mesmo
      // pedido de "ver o final da parede" (2026-07-26).
      const envGroup = buildRoomEnvironment(totalWidth, maxDepth, room, true);
      scene.add(envGroup);
      currentGroups.push(envGroup);
    }

    const frameH = room && room.ceiling_m > 0 ? Math.max(maxHeight, room.ceiling_m + 0.25) : Math.max(maxHeight, 0.3);
    const effDepth = Math.max(maxDepth, 0.3);
    const target = new THREE.Vector3(0, frameH / 2, effDepth / 2);

    const R = 0.5 * Math.sqrt(totalWidth * totalWidth + frameH * frameH + effDepth * effDepth);
    const margin = 1.15;
    const dir = new THREE.Vector3(0.8, 0.55, 0.95).normalize();
    const fovYRad = (camera.fov || 35) * Math.PI / 180;
    const aspect = camera.aspect || 1;
    const fovXRad = 2 * Math.atan(Math.tan(fovYRad / 2) * aspect);
    const dist = Math.max(R / Math.sin(fovYRad / 2), R / Math.sin(fovXRad / 2)) * margin;
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target.x, target.y, target.z);
    if (controls) { controls.target.copy(target); controls.update(); }

    lastFitTarget = target.clone();
    lastFitTotalWidth = totalWidth;
    lastFitFrameH = frameH;
    lastFitMaxDepth = effDepth;
  }

  // Posicionamento MULTI-PAREDE (pedido do usuário, 2026-07-25: "parede
  // simples, parede dupla, e parede em C ou U" na aba Projetos) — mesma
  // ideia de renderFreeform (cada assembly já vem pronto de
  // Viewer3D.buildStandaloneAssembly, só posiciona pela x_m/z_order real),
  // mas agora cada PAREDE pode estar numa posição/direção diferente no
  // mundo 3D (canto reto/90°, ver getProjectWallGeometry em portal.js) em
  // vez de todo mundo estar sempre na mesma parede de fundo.
  //
  // wallsData = [{ assemblies, widthM, originX, originZ, alongDirX,
  // alongDirZ, intoDirX, intoDirZ, rotationY, role }, ...] — origin é o
  // canto onde a posição-ao-longo-da-parede (x_m de cada módulo) começa
  // (localX=0); alongDir é o vetor unitário (mundo) da direção em que
  // localX cresce; intoDir é o vetor unitário (mundo) "pra dentro do
  // ambiente" (onde a profundidade dos módulos avança); rotationY é o
  // ângulo (radianos) que faz a FRENTE de cada módulo (que nasce olhando
  // pra local +Z) apontar pra intoDir — para a parede de fundo ('main',
  // intoDir=+Z) é 0; para 'left' (intoDir=+X) é +90°; para 'right'
  // (intoDir=-X) é -90°. A posição de cada módulo é calculada por VETOR
  // (origin + alongDir*alongOffset + intoDir*depthOffset) — não depende da
  // rotação do próprio group pra nada, então não tem risco de "espelhar" a
  // ordem dos módulos ao longo da parede lateral.
  function renderFreeformWalls(wallsData, room, activeWallIndex, options) {
    const keepCamera = !!(options && options.keepCamera);
    if (!scene || !available()) return;
    onResize();
    clearGroups();
    const aberturaAntes = lembraAberturaPorSlot();
    currentOpenables = [];
    lastDimWalls = [];
    adicionaArquitetura();

    const walls = (wallsData || []).filter((w) => w && Array.isArray(w.assemblies));
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let maxHeight = 0;

    walls.forEach((wall) => {
      const list = wall.assemblies.filter((a) => a && a.group);
      const ax = Number(wall.alongDirX) || 0;
      const az = Number(wall.alongDirZ) || 0;
      const ix = Number(wall.intoDirX) || 0;
      const iz = Number(wall.intoDirZ) || 0;
      const ox = Number(wall.originX) || 0;
      const oz = Number(wall.originZ) || 0;
      const rotY = Number(wall.rotationY) || 0;
      const cosR = Math.cos(rotY), sinR = Math.sin(rotY);

      list.forEach((a) => {
        const alongOffset = Number(a.x_m || 0) + a.width_m / 2;
        // NADA AFASTA O MÓVEL DA PAREDE (2026-08-15, Matt: "movel afasta da
        // parede ainda ... nao pode afastar de lugar nenhum. se tiver alguma
        // regra de rodape, jogar pra frente, pode eliminar tudo isso").
        //
        // Havia aqui um recuo pela espessura do rodapé (BASEBOARD_DEPTH_M) pra
        // móvel de CHÃO — a 1ª tentativa de corrigir o afastamento foi só
        // arrumar a ORDEM (setar Y antes de medir o bbox que decidia
        // "suspenso vs. no chão"), mas o recuo continuava existindo pra todo
        // móvel de chão, que é o caso normal. Agora a regra saiu inteira: o
        // fundo do módulo cai exatamente na face da parede, sempre.
        // Removida também em placeOne()/renderFreeform() acima e em
        // photoreal.js. O rodapé continua sendo DESENHADO no ambiente; ele só
        // não empurra mais ninguém.
        // Rotação fina 3 eixos (2026-08-23, ver assembly.fineRotX/Y/Z em
        // buildProjectAssemblies) — X/Z são SEMPRE ajuste fino (parede nunca
        // teve tilt/roll); Y soma o giro fino por cima do giro real da
        // parede (rotY, fixo por qual parede o módulo ocupa).
        a.group.rotation.set(a.fineRotX || 0, rotY + (a.fineRotY || 0), a.fineRotZ || 0);
        a.group.position.y = a.floor_height_m || 0;
        const layerDepth = Number(a.z_order || 0) * FREEFORM_DEPTH_STEP_M;
        // fineOffsetZ_m: afasta o módulo da parede além do "encostado" padrão
        // — ajuste fino só visual (ver comentário em buildProjectAssemblies),
        // soma na MESMA direção "pra dentro do ambiente" (ix/iz) que o resto
        // do depthOffset já usa, então funciona certo em qualquer ângulo de
        // parede.
        const depthOffset = a.depth_m / 2 + layerDepth + (a.fineOffsetZ_m || 0);

        a.group.position.x = ox + ax * alongOffset + ix * depthOffset;
        a.group.position.z = oz + az * alongOffset + iz * depthOffset;

        // Marca de onde este assembly veio (pedido do usuário 2026-07-26:
        // "quero ver os modulos em 3d... preciso passar o modulo de uma
        // parede pra outra arrastando" — a Vista de Canto de Projetos virou
        // uma cena 3D INTERATIVA em vez de só um preview). userData é o jeito
        // padrão do Three.js de anexar dado arbitrário num Object3D sem
        // interferir em nada da renderização — usado por pickAssemblyAt (ver
        // abaixo) pra, ao clicar/arrastar um objeto da cena, achar de volta
        // qual slot/parede ele representa (o raycaster só devolve meshes/
        // Object3D, não sabe nada de "slot" ou "parede").
        a.group.userData.slotId = a.id;
        a.group.userData.wallIndex = wall.wallIndex;
        // Botão "Camadas" (02/09) — toggle único de Decoração esconde o
        // assembly inteiro (ver buildProjectAssemblies, portal-08).
        a.group.userData.isDecoration = !!a.isDecoration;

        scene.add(a.group);
        currentGroups.push(a.group);
        if (Array.isArray(a.openables) && a.openables.length) {
          a.openables.forEach((op) => { op.slotId = a.id; });
          currentOpenables.push(...a.openables);
          reaplicaAberturaPorSlot(aberturaAntes, a.openables);
        }

        maxHeight = Math.max(maxHeight, (a.floor_height_m || 0) + a.height_m);

        // Bounding box em X/Z pra enquadrar a cena inteira (L/U não fica mais
        // simétrico em X=0 como o render()/renderFreeform() de parede única)
        // — os 4 cantos do módulo (já rotacionado igual ao group, mesma
        // matriz de rotY) dão o retângulo real ocupado no mundo.
        const halfW = a.width_m / 2, halfD = a.depth_m / 2;
        [[-halfW, -halfD], [halfW, -halfD], [-halfW, halfD], [halfW, halfD]].forEach(([lx, lz]) => {
          const wx = a.group.position.x + lx * cosR + lz * sinR;
          const wz = a.group.position.z - lx * sinR + lz * cosR;
          minX = Math.min(minX, wx); maxX = Math.max(maxX, wx);
          minZ = Math.min(minZ, wz); maxZ = Math.max(maxZ, wz);
        });
      });

      // Junção automática de rodapé (migration 137) — só entre módulos DESTA
      // mesma parede (list já é só os assemblies dela); módulos de paredes
      // diferentes nunca se tocam de verdade, mesmo se as coordenadas locais
      // parecerem próximas.
      applyBaseboardJoins(list);
      const wallWidthMForDims = Number(wall.widthM) || 0;
      const intoDim = wall.oculta ? null : { x: Number(wall.intoDirX) || 0, z: Number(wall.intoDirZ) || 0 };
      lastDimWalls.push({ list, ax, az, ox, oz, wallW: wallWidthMForDims, room, into: intoDim, wallIndex: wall.wallIndex, thick: (Number(wall.thicknessMm) || 150) / 1000,
        ceil: Number(wall.ceilingMm) > 0 ? Number(wall.ceilingMm) / 1000 : ((room && Number(room.ceiling_m) > 0) ? Number(room.ceiling_m) : 0),
        ceilFim: Number(wall.ceilingFimMm) > 0 ? Number(wall.ceilingFimMm) / 1000 : null });
      // (16/12) as linhas saem DEPOIS de todas as paredes e ilhas estarem no
      // lugar — a cota precisa enxergar o módulo de OUTRA parede (canto).

      // Inclui a PAREDE em si (não só os módulos) na caixa delimitadora —
      // pedido do usuário (2026-07-26, Vista de Canto 3D): "a cena esta
      // deslocada pra direita, precisa centralizar". Antes só os 4 cantos
      // de cada MÓDULO entravam no enquadramento — se uma parede não tinha
      // nenhum módulo ainda (ou só 1 dos lados do L tinha móveis), a caixa
      // ficava pequena e deslocada pro lado que tinha módulos, e o
      // ambiente inteiro (com a outra parede, maior/vazia) saía cortado/
      // fora do centro. Os 2 cantos de CADA parede (início e fim, ao longo
      // de alongDir) garantem que a largura toda de toda parede sempre
      // conta pro enquadramento, com módulo ou sem.
      const wallWidthM = Number(wall.widthM) || 0;
      [0, wallWidthM].forEach((alongOffset) => {
        const wx = ox + ax * alongOffset;
        const wz = oz + az * alongOffset;
        minX = Math.min(minX, wx); maxX = Math.max(maxX, wx);
        minZ = Math.min(minZ, wz); maxZ = Math.max(maxZ, wz);
      });
    });
    if (options && options.dimensionsEnabled) buildSelectedWallDims(options.dimensionSlotIds || null);

    // ---------- Módulos ILHA (soltos no chão) ----------
    // Pedido do usuário (2026-08-08): "O modulo deve estar ligado a uma parede
    // ou ao chao". Esses não pertencem a parede nenhuma — a posição vem em
    // coordenadas de MUNDO (floorX/floorZ, em metros, ver placement='floor' e
    // floor_x_mm/floor_z_mm em portal.js) mais um giro próprio em Y. Entram na
    // MESMA cena/currentGroups dos módulos de parede (mesmo raycasting, mesmo
    // contorno vermelho, mesmo arraste), só a matemática de posição muda.
    const floorList = ((options && options.floorAssemblies) || []).filter((a) => a && a.group);
    floorList.forEach((a) => {
      // Ilha: Y (rotationY, floor_rotation_deg) continua o giro REAL, com
      // colisão/reclamp no ambiente (ver nudgeProjectFloorSlotRotation). X/Z
      // de rotação (fineRotX/fineRotZ) são ajuste fino só visual — tombar/
      // rolar não existia antes, não tem checagem de "saiu do ambiente".
      a.group.rotation.set(a.fineRotX || 0, Number(a.rotationY) || 0, a.fineRotZ || 0);
      a.group.position.x = Number(a.floorX) || 0;
      a.group.position.z = Number(a.floorZ) || 0;
      // fineOffsetY_m: eleva a ilha do chão — ajuste fino só visual (mesmo
      // princípio do fineOffsetZ_m de parede acima), com clamp de teto feito
      // na origem (ver nudgeProjectFloorSlot, portal-06c).
      a.group.position.y = (a.floor_height_m || 0) + (a.fineOffsetY_m || 0);
      a.group.userData.slotId = a.id;
      a.group.userData.wallIndex = null;
      a.group.userData.isFloorIsland = true;
      // Botão "Camadas" (02/09) — mesma marca do ramo de parede acima.
      a.group.userData.isDecoration = !!a.isDecoration;
      scene.add(a.group);
      currentGroups.push(a.group);
      if (Array.isArray(a.openables) && a.openables.length) {
        a.openables.forEach((op) => { op.slotId = a.id; }); // abrir só o selecionado (ilha)
        currentOpenables.push(...a.openables);
        reaplicaAberturaPorSlot(aberturaAntes, a.openables);
      }
      maxHeight = Math.max(maxHeight, (a.floor_height_m || 0) + a.height_m);
      const halfW = a.width_m / 2, halfD = a.depth_m / 2;
      const cR = Math.cos(a.group.rotation.y), sR = Math.sin(a.group.rotation.y);
      [[-halfW, -halfD], [halfW, -halfD], [-halfW, halfD], [halfW, halfD]].forEach(([lx, lz]) => {
        const wx = a.group.position.x + lx * cR + lz * sR;
        const wz = a.group.position.z - lx * sR + lz * cR;
        minX = Math.min(minX, wx); maxX = Math.max(maxX, wx);
        minZ = Math.min(minZ, wz); maxZ = Math.max(maxZ, wz);
      });
    });

    // Junção também entre ILHAS encostadas (2026-10-08, Matt: "rodapé não
    // unificou quando dupliquei"). applyBaseboardJoins já trabalha em
    // coordenada de MUNDO (posição/giro de cada peça), então serve igual
    // pra módulo solto no chão — só nunca era chamada pra eles.
    applyBaseboardJoins(floorList);
    lastDimFloor = floorList;
    if (options && options.dimensionsEnabled) {
      lastDimWalls.forEach((w) => buildProjectDimensionLines(w.list, w.ax, w.az, w.ox, w.oz, w.wallW, w.room, options.dimensionSlotIds || null, w.into));
    }

    if (!isFinite(minX)) { minX = -0.15; maxX = 0.15; minZ = 0; maxZ = 0.3; }

    // JANELA DE DECORAÇÃO EMBUTIDA (25/12, Matt: "deveria fazer um buraco") —
    // encostada e de frente pra parede: abre o vão e recua o modelo (ver JANELA
    // EMBUTIDA em decor-glb.js). Sem parede desenhada, fica como era.
    const LJ = (typeof window !== 'undefined') ? window.LegnoDecorGLB : null;
    const vaosDecor = new Map(); lastJanelas = [];
    // pedra/painel passando na frente do vão (backsplash) taparia a janela
    // recuada: nesse caso ela continua por fora, como era
    const tapado = (dono, c, ax, az, ix, iz, v) => {
      const b = new THREE.Box3(), a0 = v.x_mm / 1000 + 0.02, a1 = a0 + v.width_mm / 1000 - 0.04, y0 = v.sill_mm / 1000 + 0.02, y1 = y0 + v.height_mm / 1000 - 0.04;
      const z = new THREE.Box3(new THREE.Vector3(c.x + ax * a0, y0, c.z + az * a0), new THREE.Vector3(c.x + ax * a0, y0, c.z + az * a0));
      [[a0, 0.002], [a1, 0.002], [a0, 0.03], [a1, 0.03]].forEach(([u, d]) => { z.expandByPoint(b.min.set(c.x + ax * u + ix * d, y0, c.z + az * u + iz * d)); z.expandByPoint(b.min.set(c.x + ax * u + ix * d, y1, c.z + az * u + iz * d)); });
      let sim = false;
      scene.traverse((o) => {
        if (sim || !o.isMesh || !o.geometry || !o.visible || !o.material || (o.userData && (o.userData.isRoomSurface || o.userData.isHitboxProxy || o.userData.semSombra || o.userData.__stuSombra || o.userData.stuNova || o.userData.stuLedHalo))) return;
        for (let q = o; q; q = q.parent) if (q === dono) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        o.updateWorldMatrix(true, false);
        b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
        const ex = Math.min(b.max.x, z.max.x) - Math.max(b.min.x, z.min.x), ey = Math.min(b.max.y, z.max.y) - Math.max(b.min.y, z.min.y), ez = Math.min(b.max.z, z.max.z) - Math.max(b.min.z, z.min.z);
        if (ex > 0.001 && ey > 0.001 && ez > 0.001) sim = true;
      });
      return sim;
    };
    if (LJ && LJ.embute) walls.forEach((wall) => {
      const L = [], temParede = !!(room && room.ceiling_m > 0 && !room.minimal && !wall.oculta), p = new THREE.Vector3(), z = new THREE.Vector3(), y = new THREE.Vector3();
      const ax = Number(wall.alongDirX) || 0, az = Number(wall.alongDirZ) || 0, ix = Number(wall.intoDirX) || 0, iz = Number(wall.intoDirZ) || 0;
      wall.assemblies.forEach((a) => {
        if (!a || !a.group) return;
        const js = []; a.group.traverse((o) => { if (o.userData && o.userData.janela) js.push(o); });
        if (!js.length) return;
        a.group.updateMatrixWorld(true);
        js.forEach((o) => {
          const j = o.userData.janela;
          p.setFromMatrixPosition(o.matrixWorld); z.set(0, 0, 1).transformDirection(o.matrixWorld); y.set(0, 1, 0).transformDirection(o.matrixWorld);
          const dx = p.x - (Number(wall.originX) || 0), dz = p.z - (Number(wall.originZ) || 0);
          const ao = dx * ax + dz * az, fundo = dx * ix + dz * iz - j.d / 2;
          const ok = temParede && z.x * ix + z.z * iz > 0.999 && y.y > 0.999 && Math.abs(fundo) < 0.03 && ao - j.w / 2 > -0.01 && ao + j.w / 2 < (Number(wall.widthM) || 0) + 0.01;
          const v = LJ.vaoDaJanela(j.path, (ao - j.w / 2) * 1000, p.y * 1000, j.w * 1000, j.h * 1000);
          const livre = !!(ok && v && !tapado(a.group, { x: Number(wall.originX) || 0, z: Number(wall.originZ) || 0 }, ax, az, ix, iz, v));
          LJ.embute(o, livre);
          if (v) LJ.decisao.set(wall.wallIndex + ':' + LJ.chaveVao(v), livre);
          if (livre) L.push(v);
        });
      });
      if (L.length) vaosDecor.set(wall, L);
      // por onde entra luz de fora na Luz nova (janela de decoração ou do editor de paredes)
      if (temParede) L.concat((Array.isArray(wall.openings) ? wall.openings : []).filter((v) => v && v.type === 'window')).forEach((v) => lastJanelas.push({ ix, iz, a: (Number(v.width_mm) || 0) * (Number(v.height_mm) || 0) / 1e6 }));
    });

    if (room && room.ceiling_m > 0) {
      // margin sempre 0 (2026-07-26: "ver o final das paredes de verdade")
      // — 'main' também termina exatamente no canto real agora (antes tinha
      // uma sobra de 15% só nela), coincidindo com onde 'left'/'right'
      // começam (ver buildRoomEnvironmentMultiWall, end-caps verticais).
      const segments = walls.map((wall) => ({
        originX: wall.originX, originZ: wall.originZ,
        alongDir: { x: wall.alongDirX, z: wall.alongDirZ },
        // intoDir (novo, 2026-08-08): a superfície SÓLIDA da parede precisa
        // saber pra que lado a face visível olha — ver makeWallSurface.
        intoDir: { x: wall.intoDirX, z: wall.intoDirZ },
        widthM: wall.widthM,
        margin: 0,
        label: wall.role === 'main',
        wallIndex: wall.wallIndex,
        // Aberturas (porta/janela/passagem, 2026-10-01) — ver makeWallPrism.
        openings: (Array.isArray(wall.openings) ? wall.openings : []).concat(vaosDecor.get(wall) || []),
        // ALTURA POR PAREDE (01/11, Matt: "as paredes estão com 2 alturas, e
        // quero colocar uma baixa ele não deixa"): o editor já gravava
        // ceilingMm por parede, mas o 3D usava o pé-direito do ambiente pra
        // todas. null = segue o ambiente.
        ceilingM: wall.ceilingMm > 0 ? wall.ceilingMm / 1000 : null,
        ceilingFimM: wall.ceilingFimMm > 0 ? wall.ceilingFimMm / 1000 : null,
        // piso esticado (05/12) — ver PISO ESTICADO em buildRoomEnvironmentMultiWall
        pisoExt: wall.pisoExt || null,
        // textura própria da parede (29/11, portal-65)
        tex: wall.tex || null
      }));
      const envGroup = buildRoomEnvironmentMultiWall(segments, room);
      // Botão "Camadas" (02/09, pedido do Matt: "incluir... paredes como...
      // camada unica") — piso+paredes viram 1 grupo só, escondido/mostrado
      // de uma vez (ver applyProjectLayerVisibility, portal-06c).
      envGroup.userData.legnoLayer = 'paredes';
      scene.add(envGroup);
      currentGroups.push(envGroup);
    }

    const totalWidth = Math.max(maxX - minX, 0.3);
    const totalDepth = Math.max(maxZ - minZ, 0.3);
    const centerX = (minX + maxX) / 2;
    const centerZ = (minZ + maxZ) / 2;

    const frameH = room && room.ceiling_m > 0 ? Math.max(maxHeight, room.ceiling_m + 0.25) : Math.max(maxHeight, 0.3);
    const target = new THREE.Vector3(centerX, frameH / 2, centerZ);

    // margin bem enxuta (pedido do usuário 2026-07-26: "aumentar a tela de
    // projeto... dar zoom nas duas paredes pra visualizar melhor") — 1.0 =
    // exatamente o enquadramento mínimo calculado (sem folga nenhuma extra),
    // já que o cálculo de dist logo abaixo já é PRECISO (projeção nos eixos
    // reais de tela, não mais uma esfera generosa — ver comentário grande
    // logo abaixo), então não sobra praticamente nada cortado mesmo sem
    // margem.
    const margin = 1.0;
    // Direção da câmera: bissetriz das paredes presentes (pedido do
    // usuário, 2026-07-26, na Vista de Canto de Projetos — câmera FIXA lá,
    // ver ViewerProjectEdit em portal.js: "a camera ta posicionada atras de
    // uma parede, precisa reposicionar a 45 graus de cada parede"). Antes
    // usava a MESMA direção fixa de renderFreeform (pensada pra câmera de 1
    // parede só, com OrbitControls livre pra corrigir manualmente) — em L/
    // C-U isso podia deixar a câmera quase de perfil/atrás de uma das
    // paredes dependendo da caixa delimitadora, e a Vista de Canto não tem
    // orbit pra corrigir (câmera fixa, ver setControlsEnabled(false)).
    // Somar o `intoDir` (a direção que CADA parede aponta pra dentro do
    // ambiente) de todas as paredes presentes dá exatamente a bissetriz do
    // canto: 2 paredes (dupla/L) → resultante a 45° de cada uma; 3 paredes
    // (C/U) → left/right se cancelam em X e sobra a direção da 'main'
    // (câmera centrada, olhando de frente pro fundo do U, com as duas
    // laterais simétricas nas bordas). Mesma fórmula beneficia o botão
    // "Visualizar 3D" (ViewerProject) também — só afeta forma com >1 parede,
    // renderFreeform (parede única) não usa este código.
    //
    // activeWallIndex (novo, pedido do usuário 2026-07-26: "nao consigo
    // selecionar os modulos de tras, precisao pra poder projetar melhor") —
    // só passado pela Vista de Canto de Projetos (ViewerProjectEdit, câmera
    // fixa sem orbit). Com a câmera exatamente na bissetriz, uma parede
    // lateral fica quase de perfil (ver comentário grande em pickAssemblyAt
    // /hitbox em portal.js) e os módulos dela ficam espremidos numa faixa
    // fina de tela — várias caixas de clique se sobrepõem na projeção 2D e o
    // raycaster sempre acerta a mais perto da câmera, nunca a que o usuário
    // está de fato apontando. Em vez de mudar o próprio raycasting (não tem
    // como adivinhar por geometria só qual módulo o usuário "quis" clicar
    // quando duas caixas ocupam o mesmo pixel), a solução é girar a câmera
    // pra ENCARAR de frente a parede em edição — mesmo gatilho que já troca
    // projectActiveWallIndex (abas de parede + Vista Superior, ver
    // setProjectActiveWallIndex/renderProjectMiniTopView em portal.js), sem
    // precisar de nenhum clique novo na cena 3D (que teria a MESMA
    // ambiguidade pra descobrir em qual parede o usuário quis clicar).
    // Dar um peso extra ao intoDir da parede ativa antes de somar inclina a
    // bissetriz pra ela (weight=1 em todas = comportamento antigo, idêntico
    // pra quem não passa activeWallIndex, ex. "Visualizar 3D"); ainda soma
    // as outras paredes com peso normal, então não perde o contexto de canto
    // (não vira uma vista 100% de frente, só bem menos de perfil).
    //
    // BIAS=3.5 (~16° de ângulo residual em relação a olhar reto pra parede)
    // NÃO foi suficiente — medido de verdade (script varrendo pickAssemblyAt
    // num grid fino de pixels, pedido do usuário 2026-07-26 "vamos tentar
    // virar a parede" depois de eu confirmar com dados que módulos mais
    // longe do canto ficavam quase sem território próprio na tela): com 3
    // módulos numa fileira, o profundidade real de cada um (ex. 41cm) nesse
    // ângulo residual faz um módulo "tampar" visualmente o de trás — não é
    // bug de raycasting, é oclusão geométrica de verdade, que piora
    // proporcionalmente à distância do módulo até o canto. BIAS=14 (~4° de
    // ângulo residual) reduz isso pra uma faixa bem mais estreita — testado
    // com o mesmo script, ver conversa. Ainda soma as outras paredes (não
    // vira 100% ortogonal), só um resquício bem pequeno de contexto de
    // canto.
    const ACTIVE_WALL_BIAS = 14;
    let intoSumX = 0, intoSumZ = 0;
    walls.forEach((wall) => {
      const w = (activeWallIndex != null && wall.wallIndex === activeWallIndex) ? ACTIVE_WALL_BIAS : 1;
      intoSumX += (Number(wall.intoDirX) || 0) * w;
      intoSumZ += (Number(wall.intoDirZ) || 0) * w;
    });
    if (Math.hypot(intoSumX, intoSumZ) < 0.001) { intoSumX = 0; intoSumZ = 1; } // fallback, não deveria ocorrer com paredes de verdade
    const dir = new THREE.Vector3(intoSumX, 0.55, intoSumZ).normalize();
    const fovYRad = (camera.fov || 35) * Math.PI / 180;
    const aspect = camera.aspect || 1;
    const fovXRad = 2 * Math.atan(Math.tan(fovYRad / 2) * aspect);

    // Distância da câmera: enquadramento PRECISO (pedido do usuário,
    // 2026-07-26: "as paredes estao muito longe, dificil de ver"). Antes
    // usava uma esfera envolvendo a caixa inteira (raio = metade da
    // diagonal 3D) — método simples, mas exagerado pra uma sala larga/rasa
    // como um L/C-U: a diagonal 3D de uma caixa larga e baixa é bem maior
    // que a distância mínima real necessária, empurrando a câmera bem mais
    // longe do que precisava (módulos ficavam pequenos/distantes). Agora
    // projeta os 8 cantos da caixa nos eixos de TELA de verdade da câmera
    // (direita/cima, derivados da direção `dir` já calculada acima) e usa a
    // maior projeção em cada eixo — é o enquadramento MÍNIMO que garante
    // nada cortado, sem a folga desnecessária da esfera.
    const forward = dir.clone().negate();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const rightAxis = new THREE.Vector3().crossVectors(forward, worldUp).normalize();
    const upAxis = new THREE.Vector3().crossVectors(rightAxis, forward).normalize();
    const hw = totalWidth / 2, hh = frameH / 2, hd = totalDepth / 2;
    let maxU = 0.15, maxV = 0.15; // piso mínimo — evita divisão por ~0 numa caixa quase de um ponto só
    [-1, 1].forEach((sx) => [-1, 1].forEach((sy) => [-1, 1].forEach((sz) => {
      const corner = new THREE.Vector3(sx * hw, sy * hh, sz * hd);
      maxU = Math.max(maxU, Math.abs(corner.dot(rightAxis)));
      maxV = Math.max(maxV, Math.abs(corner.dot(upAxis)));
    })));
    const dist = Math.max(maxU / Math.tan(fovXRad / 2), maxV / Math.tan(fovYRad / 2)) * margin;
    // keepCamera (pedido do usuário 2026-07-26: "pode testar uma camera que
    // mexe? zoom e rotacao" — Vista de Canto de Projetos ganhou OrbitControls
    // de verdade, ver setControlsEnabled/renderProjectCanvasFrontCorner) —
    // sem isso, TODA chamada de renderFreeformWalls (que roda de novo a cada
    // arrastar/adicionar/redimensionar módulo, não só ao trocar de parede)
    // resetava a câmera pro enquadramento automático, jogando fora qualquer
    // ajuste manual (orbit/zoom) que o usuário acabou de fazer. Só quando
    // muda de parede/forma de verdade (ver fitKey em portal.js) que faz
    // sentido reenquadrar do zero — o resto do bounding box (totalWidth/
    // frameH/target etc.) continua recalculado sempre, é só a câmera em si
    // que não é tocada.
    if (!keepCamera) {
      camera.position.copy(target).addScaledVector(dir, dist);
      camera.lookAt(target.x, target.y, target.z);
      if (controls) { controls.target.copy(target); controls.update(); }
    }

    lastFitTarget = target.clone();
    lastFitTotalWidth = totalWidth;
    lastFitFrameH = frameH;
    lastFitMaxDepth = totalDepth;
    lastFitDir = { x: dir.x, y: dir.y, z: dir.z };
  }

  // Chamados pelo botão "Abrir portas"/"Abrir gavetas" da Composição (ver
  // portal.js) — SEPARADOS (mesma convenção de viewer3d.js): cada um só mexe
  // no seu kind ('hinge' pra porta, 'slide' pra gaveta/módulo de corrediça)
  // entre as peças-que-abrem atualmente na cena, sem precisar reconstruir
  // nenhum assembly (animate() interpola suavemente). Devolve o novo estado
  // (true = abertas) pra quem chamou atualizar o texto do botão.
  //
  // onlySlotId (2026-08-27, pedido do Matt: "quando clico no modulo do
  // ambiente e deixo ele selecionado ao clicar nesses 2 de abertura quero
  // que so o modulo selecionado abra. pra abrir todos do ambeinte somente
  // se nenhum entiver selecionado") — opcional, passado pelo chamador
  // (ver po-proj-tb-doors-btn/po-proj-tb-drawers-btn em
  // portal-08-projetos-paredes.js) com o slot atualmente selecionado no
  // canvas 2D. Com um slotId: mexe SÓ nas peças daquele módulo (currentOpenables
  // já vem marcado com op.slotId, ver render()/renderFreeform()/
  // renderFreeformWalls() acima) e o estado "aberto" desse módulo é lido
  // DIRETO do targetAngle/targetOffset atual das peças dele — não existe
  // uma variável própria por slot, pra nunca dessincronizar do que já foi
  // aberto por um toggle "todos" anterior. Sem slotId (comportamento de
  // sempre, sem seleção): continua mexendo em TODA currentOpenables e
  // usando o booleano global doorsOpen/drawersOpen de sessão.
  // onlySlotId pode ser 1 id OU uma lista/Set de ids (GRUPO selecionado,
  // 2026-10-15 — Matt: "com módulo/grupo selecionado, clico pra abrir porta
  // ou gaveta e não funciona": só o slot clicado era passado, e no grupo a
  // porta costuma estar em OUTRO módulo do grupo). Lista vazia = todos.
  function idsSel(only) {
    if (only == null) return null;
    if (only instanceof Set) return only.size ? only : null;
    if (Array.isArray(only)) return only.length ? new Set(only) : null;
    return new Set([only]);
  }
  function toggleDoors(onlySlotId) {
    const ids = idsSel(onlySlotId);
    if (ids) {
      const nowOpen = !areDoorsOpen(ids);
      currentOpenables.forEach((op) => {
        if (op.kind === 'hinge' && ids.has(op.slotId)) op.targetAngle = nowOpen ? openAngleFor(op.hingeSide, op.graus) : 0;
      });
      return nowOpen;
    }
    doorsOpen = !doorsOpen;
    currentOpenables.forEach((op) => {
      if (op.kind === 'hinge') op.targetAngle = doorsOpen ? openAngleFor(op.hingeSide, op.graus) : 0;
    });
    return doorsOpen;
  }

  function toggleDrawers(onlySlotId) {
    const ids = idsSel(onlySlotId);
    if (ids) {
      const nowOpen = !areDrawersOpen(ids);
      currentOpenables.forEach((op) => {
        if (op.kind === 'slide' && ids.has(op.slotId)) op.targetOffset = nowOpen ? op.distance : 0;
      });
      return nowOpen;
    }
    drawersOpen = !drawersOpen;
    currentOpenables.forEach((op) => {
      if (op.kind === 'slide') op.targetOffset = drawersOpen ? op.distance : 0;
    });
    return drawersOpen;
  }

  // Quantas peças de cada tipo dá pra abrir NA CENA (25/10): o painel
  // "Visualização 3D" mostrava/escondia os botões olhando só slot.pieces, e
  // porta/gaveta que vêm do Construtor (NEW Classic, Base 4 Drawers...) não
  // estão lá — o botão sumia. A cena já sabe o que montou.
  function countOpenables(kind) {
    return currentOpenables.filter((op) => !kind || op.kind === kind).length;
  }
  function areDoorsOpen(onlySlotId) {
    const ids = idsSel(onlySlotId);
    if (ids) {
      return currentOpenables.some((op) => op.kind === 'hinge' && ids.has(op.slotId) && op.targetAngle);
    }
    return doorsOpen;
  }
  function areDrawersOpen(onlySlotId) {
    const ids = idsSel(onlySlotId);
    if (ids) {
      return currentOpenables.some((op) => op.kind === 'slide' && ids.has(op.slotId) && op.targetOffset);
    }
    return drawersOpen;
  }

  // Galeria pública (migration 048, pedido do usuário: "gerar uma imagem de
  // ia" a partir do 3D da composição) — captura a cena INTEIRA já montada
  // como PNG, mesmo princípio de Viewer3D.snapshot() (viewer3d.js), mas essa
  // cena aqui NUNCA teve fundo transparente (scene.background é branco
  // sólido desde o início, ver init() acima) — não precisa esconder nenhum
  // grupo antes de capturar, é só renderizar e ler o canvas (preserveDrawingBuffer
  // já é true desde o WebGLRenderer criado em init()). Serve tanto de imagem
  // "de verdade" (enquanto a geração de IA não está plugada, ver
  // generateAiRenderForComposition em portal.js) quanto de imagem-fonte
  // ENVIADA pra IA depois (screenshot + swatch da cor real, ver plano
  // registrado em memória "AI render + galeria").
  // Direções nomeadas pra snapshot({angle}) — pedido do usuário (2026-07-19):
  // "existe a possibilidade de levar um arquivo 3d pra geracao da imagem ser
  // fiel ao projeto?" — a API de geração (Gemini/OpenAI) não aceita arquivo
  // 3D nenhum (só imagem 2D + texto), então a alternativa combinada foi
  // mandar VÁRIOS ângulos 2D do mesmo 3D como referência extra de geometria
  // (ver generateAiPreviewForGallery em portal.js), além do print frontal
  // principal (que continua sendo o único que define o enquadramento da
  // imagem final, ver comentário de buildGalleryPrompt no Edge Function).
  //   - frontal: já existia (pedido anterior, "geralmente quero fotos mais
  //     frontais") — praticamente sem componente lateral.
  //   - three_quarter: ângulo clássico de foto de catálogo/produto.
  //   - side: quase de perfil, bom pra profundidade/lateral que a frontal
  //     não mostra.
  //   - corner: pedido do usuário (2026-07-26, projetos com 2-3 paredes,
  //     "camera pegando as duas paredes") — 'frontal' é quase Z puro
  //     (pensado pra 1 parede só), então numa forma L/C-U as paredes
  //     laterais saem cortadas/quase de perfil do print PRINCIPAL (o único
  //     que define o enquadramento final, ver comentário grande logo acima).
  //     Sem direção fixa própria: usa lastFitDir, a MESMA bissetriz que
  //     renderFreeformWalls acabou de calcular pra quantas paredes o projeto
  //     realmente tiver (2 → 45° de cada uma; 3 → centrada no fundo do U) —
  //     ver comentário grande onde lastFitDir é declarado.
  const SNAPSHOT_ANGLE_DIRS = {
    frontal: [0.02, 0.12, 1],
    three_quarter: [0.75, 0.32, 0.9],
    side: [0.98, 0.18, 0.25]
  };

  function snapshot(options) {
    if (!renderer || !scene || !camera) return null;
    // options.angle (novo) tem prioridade; options.frontal (legado) vira
    // angle:'frontal' — nenhum caller antigo quebra.
    const angleKey = (options && options.angle) || (options && options.frontal ? 'frontal' : null);
    const dirArr = angleKey === 'corner'
      ? (lastFitDir ? [lastFitDir.x, lastFitDir.y, lastFitDir.z] : SNAPSHOT_ANGLE_DIRS.frontal)
      : (angleKey && SNAPSHOT_ANGLE_DIRS[angleKey]);
    // Reposiciona a câmera de VERDADE pro ângulo pedido (em vez de pedir pro
    // Gemini "reinventar" o ângulo via prompt — arriscado, pode distorcer a
    // geometria), tira o print dali, e devolve a câmera pra posição/órbita
    // que o usuário estava vendo antes — não afeta a navegação normal do 3D.
    let savedPosition = null;
    let savedTarget = null;
    if (dirArr && lastFitTarget) {
      savedPosition = camera.position.clone();
      savedTarget = controls ? controls.target.clone() : null;
      const target = lastFitTarget;
      const totalWidth = lastFitTotalWidth || 1;
      const frameH = lastFitFrameH || 1;
      const maxDepth = lastFitMaxDepth || 1;
      const R = 0.5 * Math.sqrt(totalWidth * totalWidth + frameH * frameH + maxDepth * maxDepth);
      const margin = 1.15;
      const dir = new THREE.Vector3(dirArr[0], dirArr[1], dirArr[2]).normalize();
      const fovYRad = (camera.fov || 35) * Math.PI / 180;
      const aspect = camera.aspect || 1;
      const fovXRad = 2 * Math.atan(Math.tan(fovYRad / 2) * aspect);
      const dist = Math.max(R / Math.sin(fovYRad / 2), R / Math.sin(fovXRad / 2)) * margin;
      camera.position.copy(target).addScaledVector(dir, dist);
      camera.lookAt(target.x, target.y, target.z);
    }
    const stuFundo = stuOn;
    if (stuFundo) scene.background = new THREE.Color(0xffffff);
    try {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    } catch (err) {
      return null;
    } finally {
      if (stuFundo) { scene.background = null; stuMarca(); }
      if (dirArr && savedPosition) {
        camera.position.copy(savedPosition);
        if (controls && savedTarget) { controls.target.copy(savedTarget); controls.update(); }
        camera.lookAt(controls ? controls.target : lastFitTarget);
        renderer.render(scene, camera);
      }
    }
  }

  // Proporção (largura/altura) do canvas atual — usada pra pedir pro Gemini
  // (generationConfig.imageConfig.aspectRatio) devolver a imagem numa
  // proporção parecida com o que foi enquadrado, em vez dele decidir sozinho
  // (o modelo tende a sair em 3:4/1:1 por padrão, cortando/espremendo o
  // enquadramento largo típico de uma composição — ver comentário em
  // generateAiPreviewForGallery em portal.js, que mapeia isto pro valor mais
  // próximo suportado pela API). containerEl já é redimensionado 1:1 com o
  // renderer/câmera (ver onResize()), então essa proporção é exatamente a
  // do print tirado por snapshot().
  function canvasAspectRatio() {
    if (!containerEl || !containerEl.clientWidth || !containerEl.clientHeight) return null;
    return containerEl.clientWidth / containerEl.clientHeight;
  }

  // ---------- Interatividade (arrastar módulo dentro da cena 3D) ----------
  // Pedido do usuário (2026-07-26), depois da 1ª tentativa (dobra CSS) ter
  // saído quebrada: "a visao ta ruim, preciso ver conforme imagem
  // referencia. quero ver os modulos em 3d tambem... preciso passar o
  // modulo de uma parede pra outra arrastando". A Vista de Canto de
  // Projetos (renderProjectCanvasFrontCorner, portal.js) passou a ser uma
  // instância PRÓPRIA desta fábrica (ViewerProjectEdit, câmera FIXA — ver
  // setControlsEnabled) com arrastar de verdade via raycasting. Em vez de
  // expor renderer/scene/camera crus (frágil — qualquer código de fora
  // poderia mexer neles de um jeito que desincroniza do resto do closure),
  // só 4 métodos MÍNIMOS ficam públicos:
  //   - setControlsEnabled: liga/desliga o OrbitControls (a Composição e o
  //     "Visualizar 3D" da Projetos continuam com órbita livre; só a Vista
  //     de Canto pede câmera fixa).
  //   - getDomElement: o <canvas> de verdade, pra portal.js anexar seus
  //     próprios listeners de pointerdown/move/up (não duplica nenhuma
  //     lógica de evento aqui dentro).
  //   - pickAssemblyAt: "o que tem embaixo do ponteiro" (slotId/wallIndex/
  //     group), subindo a árvore de pais do hit até achar o Group marcado em
  //     renderFreeformWalls (userData.slotId).
  //   - intersectPlaneAtClient: interseção do raio do ponteiro com um plano
  //     arbitrário (usado pra saber "onde no MUNDO 3D o ponteiro está
  //     apontando dentro do plano da parede ativa" — portal.js decompõe esse
  //     ponto em along-parede/altura usando a mesma geometria de parede que
  //     já usa pra POSICIONAR os módulos, ver getProjectWallGeometry).
  // enabled=true agora é usado pela Vista de Canto de Projetos também
  // (pedido do usuário 2026-07-26: "pode testar uma camera que mexe? zoom e
  // rotacao" — depois de melhorar bastante a seleção mas ainda achar difícil
  // de projetar sem poder ajustar o ângulo na hora). BOTÃO ESQUERDO fica de
  // fora do OrbitControls (LEFT: null) — é o mesmo botão que
  // attachProject3DEditDrag (portal.js) usa pra arrastar/esticar módulo via
  // raycasting; se o OrbitControls também reagisse a ele, os dois ficariam
  // brigando pelo mesmo gesto (arrastar um módulo giraria a câmera ao mesmo
  // tempo). BOTÃO DO MEIO (apertar a rodinha e arrastar) gira (ROTATE) —
  // pedido do usuário 2026-07-26: "pode fazer a rotacao apertando o scroll
  // ao inves do botao direito". DIREITO vira pan. Zoom por GIRAR o scroll
  // (sem apertar) já vem de graça do OrbitControls (enableZoom) e não
  // depende de mouseButtons — continua funcionando igual, independente de
  // qual botão está mapeado pra ROTATE/PAN.
  // MOUSE (2026-10-14, Matt: "mover a cena toda clicando no botao direito
  // quero que passe pro botao do scroll e rotacionar e botao do scroll +
  // botao direito"): MEIO arrastando = mover (pan); MEIO + DIREITO juntos
  // arrastando = girar. O OrbitControls do r128 só entende UM botão por
  // gesto (decide no pointerdown e não vê o 2º botão apertado depois), então
  // o mouse sai dele (mouseButtons todos null) e quem move/gira é
  // attachCustomMouseNav logo abaixo. TOQUE (iPad) continua 100% nativo do
  // OrbitControls — touches não mudou. Zoom (girar a rodinha) já era próprio
  // (handleZoomWheel) e não mudou. Direito SOZINHO não move mais a cena:
  // fica livre pro "Reposicionar" (arrastar com o direito de um módulo pro
  // outro) e pro menu do botão direito.
  let customMouseNavOn = false;
  function setControlsEnabled(enabled) {
    if (!controls) return;
    controls.enabled = !!enabled;
    if (enabled && typeof THREE !== 'undefined' && THREE.MOUSE) {
      controls.mouseButtons = { LEFT: null, MIDDLE: null, RIGHT: null };
      customMouseNavOn = true;
      attachCustomMouseNav();
    }
  }

  let customMouseNavAttached = false;
  let lastMouseRotateAt = 0;
  // GESTOS CONFIGURÁVEIS (2026-10-24, Matt: "deixa trocar quais botões do
  // mouse fazem cada coisa" — tela de Atalhos, js/portal-27-atalhos.js).
  // pan/rotate = um gesto cada:
  //   'middle'       rodinha apertada arrastando
  //   'shift+middle' Shift + rodinha arrastando
  //   'middle+right' rodinha + direito juntos arrastando
  //   'right'        direito arrastando (aí o "Reposicionar" com o direito sai)
  //   'alt+left'     Alt/Option + esquerdo arrastando
  //   'space+left'   Espaço segurado + esquerdo arrastando
  // Padrão = o de sempre (rodinha move, rodinha+direito gira). No Mac os
  // atalhos Option/Espaço continuam valendo além do escolhido (trackpad não
  // tem rodinha).
  let mouseNavCfg = { pan: 'middle', rotate: 'middle+right' };
  const GESTOS_MOUSE = ['middle', 'shift+middle', 'middle+right', 'right', 'alt+left', 'space+left'];
  function setMouseNav(cfg) {
    const pan = cfg && GESTOS_MOUSE.includes(cfg.pan) ? cfg.pan : 'middle';
    let rotate = cfg && GESTOS_MOUSE.includes(cfg.rotate) ? cfg.rotate : 'middle+right';
    if (rotate === pan) rotate = pan === 'middle+right' ? 'middle' : 'middle+right';
    mouseNavCfg = { pan, rotate };
  }
  function acaoDoGesto(g) {
    if (!g) return null;
    if (mouseNavCfg.pan === g) return 'pan';
    if (mouseNavCfg.rotate === g) return 'rotate';
    // Alt + esquerdo GIRA e Espaço + esquerdo MOVE em qualquer sistema
    // (16/12, solicitação #00004 — usuário de Windows com touchpad: "the
    // project won't rotate at all"). Antes era só no Mac; no Windows o único
    // jeito de girar era rodinha + direito juntos, impossível sem botão do meio.
    if (g === 'alt+left') return 'rotate';
    if (g === 'space+left') return 'pan';
    return null;
  }
  const gestoUsado = (g) => mouseNavCfg.pan === g || mouseNavCfg.rotate === g;
  // Atalhos do Mac (14/10) SÓ no Mac — Matt: "não muda nada de como está
  // hoje". No Windows/Linux tudo continua exatamente como era.
  const ehMac = (typeof navigator !== 'undefined')
    && /Mac|iPhone|iPad|iPod/i.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent || '');
  function attachCustomMouseNav() {
    if (customMouseNavAttached || !renderer) return;
    customMouseNavAttached = true;
    const el = renderer.domElement;
    let nav = null; // { x, y, rotating, modo: 'meio' | 'girar' | 'mover' }
    const ativo = () => customMouseNavOn && controls && controls.enabled;
    // MAC (14/10 — usuário de Mac: "não está funcionando os cliques e
    // rotação"). Trackpad e Magic Mouse não têm botão do MEIO, então o gesto
    // acima era impossível lá. Alternativas (valem em qualquer sistema):
    //   · Option/Alt + arrastar com o esquerdo = GIRAR
    //   · Espaço segurado + arrastar com o esquerdo = MOVER (pan)
    //   · trackpad: 2 dedos deslizando = MOVER, pinça = ZOOM,
    //     Option + 2 dedos = GIRAR (ver handleZoomWheel)
    // Capturado na janela ANTES do arraste de módulo (portal-08): com
    // Option/Espaço o clique esquerdo nunca seleciona nem arrasta módulo.
    let espacoApertado = false;
    const emCampo = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''));
    window.addEventListener('keydown', (ev) => {
      if (ev.code === 'Space' && !emCampo(ev.target)) {   // 16/12: Espaço+arrastar vale fora do Mac também
        espacoApertado = true;
        if (ativo() && el.matches(':hover')) ev.preventDefault(); // sem rolar a página
        // Mac (21/11 — "as portas ficam abrindo ao mover, como se clicasse O"):
        // o último botão clicado na barra (ex.: Abrir portas) fica com o foco,
        // e o Espaço do gesto de mover "aperta" esse botão de novo. Solta o
        // foco do botão pra o Espaço servir só pro gesto. Com janela aberta
        // não mexe (lá o Espaço no botão é de propósito).
        const foco = document.activeElement;
        const janela = (typeof atalhoModalAberto === 'function') && atalhoModalAberto();
        if (ativo() && !janela && foco && foco.tagName === 'BUTTON' && typeof foco.blur === 'function') { foco.blur(); ev.preventDefault(); }
      }
    });
    window.addEventListener('keyup', (ev) => { if (ev.code === 'Space') espacoApertado = false; });
    window.addEventListener('blur', () => { espacoApertado = false; });
    window.addEventListener('pointerdown', (ev) => {
      if (ev.target !== el || ev.pointerType !== 'mouse' || !ativo()) return;
      let gesto = null, mask = 1;
      if (ev.button === 0) gesto = ev.altKey ? 'alt+left' : (espacoApertado ? 'space+left' : null);
      else if (ev.button === 2 && gestoUsado('right')) { gesto = 'right'; mask = 2; }
      const acao = acaoDoGesto(gesto);
      if (!acao) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      nav = { x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, rotating: false, modo: acao === 'rotate' ? 'girar' : 'mover', mask, btn: ev.button, moveu: false };
      try { el.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
    }, true);
    // Soltar/clicar no fim do gesto Option/Espaço não vira clique de seleção.
    let fimNavTeclaAt = 0;
    window.addEventListener('pointerup', (ev) => {
      if (!nav || nav.modo === 'meio' || ev.button !== nav.btn) return;
      // direito arrastado: o 'contextmenu' que vem logo depois não abre menu
      // (ver o listener de contextmenu no fim). Clique SEM arrastar abre.
      if (nav.btn === 2 && nav.moveu) lastMouseRotateAt = Date.now();
      nav = null;
      fimNavTeclaAt = Date.now();
      ev.stopImmediatePropagation();
    }, true);
    window.addEventListener('click', (ev) => {
      if (ev.target === el && Date.now() - fimNavTeclaAt < 300) { ev.stopImmediatePropagation(); ev.preventDefault(); }
    }, true);
    // sem o "autoscroll" do navegador no clique do meio
    el.addEventListener('mousedown', (ev) => { if (ev.button === 1 && ativo()) ev.preventDefault(); });
    el.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType !== 'mouse' || !ativo()) return;
      if (ev.button !== 1) return; // o gesto sempre começa no MEIO
      nav = { x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, rotating: false, modo: 'meio', shift: !!ev.shiftKey };
      try { el.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
    });
    el.addEventListener('pointermove', (ev) => {
      if (!nav || ev.pointerType !== 'mouse') return;
      if (nav.modo !== 'meio') {
        if (!(ev.buttons & (nav.mask || 1))) { nav = null; return; }
        ev.stopImmediatePropagation();
        const ddx = ev.clientX - nav.x, ddy = ev.clientY - nav.y;
        nav.x = ev.clientX; nav.y = ev.clientY;
        if (ddx || ddy) nav.moveu = true;
        if (nav.modo === 'girar') {
          if (!nav.rotating) { nav.rotating = true; navPivot = pivotAtClient(nav.sx, nav.sy); el.dispatchEvent(new CustomEvent('legno:orbitrotatestart')); }
          lastMouseRotateAt = Date.now();
          mouseNavRotate(ddx, ddy);
        } else {
          mouseNavPan(ddx, ddy);
        }
        return;
      }
      const meio = (ev.buttons & 4) !== 0, direito = (ev.buttons & 2) !== 0;
      if (!meio) { nav = null; return; }
      const dx = ev.clientX - nav.x, dy = ev.clientY - nav.y;
      nav.x = ev.clientX; nav.y = ev.clientY;
      const gesto = (meio && direito) ? 'middle+right' : (nav.shift ? 'shift+middle' : 'middle');
      // Shift+rodinha sem nada configurado pra ele = rodinha normal
      const acao = acaoDoGesto(gesto) || (gesto === 'shift+middle' ? acaoDoGesto('middle') : null);
      if (meio && direito) lastMouseRotateAt = Date.now();   // segura o menu do direito
      if (acao === 'rotate') {
        if (!nav.rotating) {
          nav.rotating = true;
          // GIRO EM VOLTA DO MOUSE (02/11): o pivô é o ponto da cena que
          // estava embaixo do cursor quando o gesto começou.
          navPivot = pivotAtClient(nav.sx, nav.sy);
          el.dispatchEvent(new CustomEvent('legno:orbitrotatestart'));
        }
        lastMouseRotateAt = Date.now();
        mouseNavRotate(dx, dy);
      } else if (acao === 'pan') {
        mouseNavPan(dx, dy);
      }
    });
    const fim = (ev) => {
      if (!nav) return;
      if (nav.rotating) lastMouseRotateAt = Date.now();
      if (nav.modo !== 'meio') {
        if (!(ev.buttons & (nav.mask || 1))) { nav = null; ev.stopImmediatePropagation(); }
        return;
      }
      if (!(ev.buttons & 4)) nav = null;
    };
    el.addEventListener('pointerup', fim);
    el.addEventListener('pointercancel', () => { nav = null; });
    // Soltar o DIREITO depois de girar dispara 'contextmenu' — sem isto abriria
    // o menu do grupo / a conexão de módulos (portal-08). Window em CAPTURA
    // roda antes dos listeners do próprio canvas.
    window.addEventListener('contextmenu', (ev) => {
      if (ev.target !== el) return;
      if (nav || Date.now() - lastMouseRotateAt < 400) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
    }, true);
  }

  // Giro em volta do alvo da órbita, mesma sensibilidade do OrbitControls
  // (volta inteira = altura do canvas) e mesmos limites (min/maxPolarAngle).
  // GIRO EM VOLTA DO MOUSE (02/11, Matt: "temos uma regra que ao selecionar
  // o módulo, quando rotaciono a câmera foca o módulo. isso está mais
  // confundindo do que ajudando, pode deixar sempre a rotação com foco no
  // mouse"). No início de cada giro com o mouse, o pivô vira o ponto da cena
  // embaixo do cursor (módulo, parede ou chão; sem nada, o chão y=0). A câmera
  // e o alvo giram JUNTOS em volta dele: a imagem não pula no começo, e o
  // ponto que estava sob o mouse fica parado na tela.
  let navPivot = null;
  let paradaPx = 0; // quanto o mouse já empurrou contra a parada da vista de frente
  function inclinaComParada(phi0, dy, h) {
    const reta = Math.PI * 0.499;
    let phi1 = phi0 - 2 * Math.PI * dy / h * (controls.rotateSpeed || 1);
    if (phi0 <= reta + 1e-4 && phi1 > reta && paradaPx < 50) { paradaPx += Math.abs(dy); phi1 = reta; }
    else if (phi1 < reta - 0.02) paradaPx = 0;
    return Math.max(controls.minPolarAngle, Math.min(controls.maxPolarAngle, phi1));
  }
  function pivotAtClient(clientX, clientY) {
    try {
      if (!_raycaster || !renderer || !scene) return null;
      const cam = controls.object || camera;
      _raycaster.setFromCamera(ndcFromClient(clientX, clientY), cam);
      const hit = _raycaster.intersectObjects(scene.children, true)
        .find((h) => h.object && h.object.isMesh && h.object.visible !== false);
      if (hit) return hit.point.clone();
      const p = new THREE.Vector3();
      if (_raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) return p;
    } catch (e) { /* sem pivô: gira em volta do alvo de sempre */ }
    return null;
  }
  function mouseNavRotate(dx, dy) {
    const cam = controls.object || camera;
    const h = renderer.domElement.clientHeight || 1;
    if (navPivot) {
      const speed = controls.rotateSpeed || 1;
      const off = cam.position.clone().sub(controls.target);
      const sph0 = new THREE.Spherical().setFromVector3(off);
      // mesmos limites de inclinação do giro antigo (min/maxPolarAngle)
      const phi1 = inclinaComParada(sph0.phi, dy, h);
      const dPhi = phi1 - sph0.phi;
      const dTheta = -2 * Math.PI * dx / h * speed;
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize();
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dTheta)
        .multiply(new THREE.Quaternion().setFromAxisAngle(right, dPhi));
      const p = navPivot;
      cam.position.sub(p).applyQuaternion(q).add(p);
      controls.target.sub(p).applyQuaternion(q).add(p);
      cam.lookAt(controls.target);
      controls.update();
      return;
    }
    const offset = cam.position.clone().sub(controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta -= 2 * Math.PI * dx / h * (controls.rotateSpeed || 1);
    sph.phi = inclinaComParada(sph.phi, dy, h);
    sph.theta = Math.max(controls.minAzimuthAngle, Math.min(controls.maxAzimuthAngle, sph.theta));
    sph.makeSafe();
    offset.setFromSpherical(sph);
    cam.position.copy(controls.target).add(offset);
    cam.lookAt(controls.target);
    controls.update();
  }

  // Pan na tela (mesma conta do OrbitControls com screenSpacePanning): o ponto
  // sob o cursor acompanha o mouse.
  function mouseNavPan(dx, dy) {
    const cam = controls.object || camera;
    const el = renderer.domElement;
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    let mx, my;
    if (cam.isOrthographicCamera) {
      mx = dx * (cam.right - cam.left) / cam.zoom / w;
      my = dy * (cam.top - cam.bottom) / cam.zoom / h;
    } else {
      const dist = cam.position.clone().sub(controls.target).length() * Math.tan((cam.fov / 2) * Math.PI / 180);
      mx = 2 * dx * dist / h;
      my = 2 * dy * dist / h;
    }
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 1);
    const move = right.multiplyScalar(-mx).add(up.multiplyScalar(my));
    cam.position.add(move);
    controls.target.add(move);
    controls.update();
  }

  function getDomElement() {
    return renderer ? renderer.domElement : null;
  }

  // Atalhos de teclado (2026-10-24): mover/girar a vista sem mouse. Mesmas
  // contas do arraste (dx/dy em pixels de tela).
  let ultimoGiroTeclaAt = 0;
  function navPanBy(dx, dy) {
    if (!controls || !renderer) return false;
    lastUserCameraTouchAt = Date.now();
    mouseNavPan(dx, dy);
    return true;
  }
  function navRotateBy(dx, dy) {
    if (!controls || !renderer) return false;
    lastUserCameraTouchAt = Date.now();
    if (Date.now() - ultimoGiroTeclaAt > 1500) { navPivot = null; renderer.domElement.dispatchEvent(new CustomEvent('legno:orbitrotatestart')); }
    ultimoGiroTeclaAt = Date.now();
    mouseNavRotate(dx, dy);
    return true;
  }

  // ==========================================================================
  // A CAUSA DO "O CLIQUE PEGA 1 METRO FORA DO MÓVEL" (2026-08-13)
  // ==========================================================================
  // THREE.Raycaster.params.Line.threshold vem 1 POR PADRÃO — e nesta cena a
  // unidade de mundo é o METRO. Ou seja: o raio "acerta" qualquer LINHA que
  // passe a até 1 METRO dele. O grupo de um módulo tem 11 LineSegments (os
  // contornos das peças), então o módulo virava um alvo com 1m de auréola
  // invisível em volta — foi exatamente isso, medido no navegador dele:
  //   módulo desenhado em x 471..539 px  ·  clique pegando em x 335..650 px
  // Os dois números batem: ~1m de cada lado, na escala daquela câmera.
  //
  // Isso também explica os hits "a 3mm um do outro" que apareceram no log: não
  // era raio raspando peça fina de perfil, era a distância até várias linhas
  // quase paralelas.
  //
  // 0.0005 (meio milímetro) = na prática, só acerta a linha quem passa em cima
  // dela. Points recebe o mesmo tratamento por segurança (não há Points na cena
  // hoje, mas o padrão dele também é generoso).
  const _raycaster = (typeof THREE !== 'undefined') ? new THREE.Raycaster() : null;
  if (_raycaster) {
    _raycaster.params.Line.threshold = 0.0005;
    if (_raycaster.params.Points) _raycaster.params.Points.threshold = 0.0005;
  }

  function ndcFromClient(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
  }

  // preferredWallIndex (novo, pedido do usuário 2026-07-26: "meu indicador
  // esta em cima do movel da parede selecionada, mas ele esta pegando o
  // modulo da esquerda da outra parede... como se tivesse mal calibrado") —
  // não é miscalibração de coordenada nenhuma: perto do canto, a caixa de
  // clique (hitbox) de um módulo da parede ATIVA e a de um módulo da OUTRA
  // parede podem se sobrepor na projeção 2D da tela (ainda mais depois do
  // viés de câmera — ver ACTIVE_WALL_BIAS em renderFreeformWalls — que deixa
  // a parede ativa de frente e a outra de perfil, sobrepondo as caixas dela
  // com as da ativa perto do canto). intersectObjects sempre devolve a mais
  // PRÓXIMA da câmera ao longo do raio, que não é necessariamente a que o
  // usuário está vendo "por cima" — pega TODOS os hits (já vêm ordenados por
  // distância) e prefere o mais próximo que pertença à parede em edição
  // (projectActiveWallIndex, ver portal.js); só cai pra qualquer parede se
  // nenhum hit bateu na ativa (clique claramente fora dela, sem ambiguidade
  // nenhuma pra resolver).
  // Diagnóstico TEMPORÁRIO (pedido do usuário 2026-07-26: "ainda to com
  // problema de selecao... ao passar mouse nao encontra o modulo" — 2ª
  // rodada de ajuste de raycasting não resolveu, então investigar antes de
  // mexer de novo às cegas). Ligar no console do navegador (F12):
  // `window.__legnoDebugPick = true`, passar o mouse por cima do módulo que
  // falha, e copiar as últimas linhas "[legno pickAssemblyAt]" logadas — só
  // loga quando o RESULTADO muda (não a cada pointermove) pra não lotar o
  // console. Não afeta nada em produção (fica mudo por padrão).
  // ONDE CADA MÓDULO ESTÁ NA TELA, em pixels de viewport (2026-08-13).
  //
  // Nasceu do relato "o clique pega muito fora do móvel": o log do pick sozinho
  // não resolve a dúvida, porque ele diz o que o raio acertou mas não diz onde
  // o módulo aparece. Projetando os 8 cantos da caixa do módulo pela MESMA
  // câmera que desenha, dá pra comparar direto com o clientX/clientY do clique:
  //   · clique DENTRO do retângulo e mesmo assim "errado" -> o móvel está sendo
  //     desenhado menor que a caixa dele (peça invisível/transparente esticando
  //     o bounding box), e o alvo a corrigir é a geometria, não o raycasting;
  //   · clique FORA do retângulo e ainda assim acertando -> aí sim é conta de
  //     câmera/rect errada no raycasting.
  function debugScreenRects() {
    const out = [];
    if (!camera || !renderer || typeof THREE === 'undefined') return out;
    const rect = renderer.domElement.getBoundingClientRect();
    const caixa = new THREE.Box3();
    const v = new THREE.Vector3();
    currentGroups.forEach((g) => {
      if (!g || !g.userData || g.userData.slotId == null) return;
      caixa.setFromObject(g);
      if (caixa.isEmpty()) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < 8; i++) {
        v.set(
          (i & 1) ? caixa.max.x : caixa.min.x,
          (i & 2) ? caixa.max.y : caixa.min.y,
          (i & 4) ? caixa.max.z : caixa.min.z
        ).project(camera);
        const px = rect.left + ((v.x + 1) / 2) * rect.width;
        const py = rect.top + ((1 - v.y) / 2) * rect.height;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px);
        y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      out.push({
        slotId: g.userData.slotId,
        x: [Math.round(x0), Math.round(x1)],
        y: [Math.round(y0), Math.round(y1)]
      });
    });
    return out;
  }

  // `extra` pode vir como FUNÇÃO — e vem, no caminho quente: montar o objeto
  // de diagnóstico (mapear todos os hits) custa alocação a cada pick, e pick
  // acontece até 9 vezes por toque (o anel do pickAssemblyAtSticky). Com o
  // diagnóstico desligado, a função simplesmente nunca é chamada.
  let _lastDebugPickKey = null;
  function _debugPickLog(clientX, clientY, result, extraOuFn) {
    if (typeof window === 'undefined' || !window.__legnoDebugPick) return;
    const extra = (typeof extraOuFn === 'function') ? extraOuFn() : extraOuFn;
    // Chave só pelo RESULTADO (slotId/wallIndex) + reason — não pelas
    // distâncias/coordenadas em `extra` (essas mudam a cada pixel de
    // pointermove, então incluí-las no throttle antes fazia logar quase
    // toda hora mesmo sem o resultado mudar, poluindo o console).
    // window.__legnoDebugPick = 'all' loga TODO pick, com as coordenadas.
    // O throttle por resultado escondia justamente o que interessa quando o
    // relato é "vai clicando até desclicar": todos os cliques que acertaram o
    // módulo davam o mesmo resultado e só o PRIMEIRO aparecia, então não dava
    // pra saber até onde a área errada ia.
    const tudo = window.__legnoDebugPick === 'all';
    const key = tudo
      ? (Math.round(clientX) + 'x' + Math.round(clientY))
      : JSON.stringify({ r: result ? [result.slotId, result.wallIndex] : null, reason: extra && extra.reason });
    if (key === _lastDebugPickKey) return;
    _lastDebugPickKey = key;
    // Loga como STRING já formatada (JSON.stringify), não como objeto
    // clicável — pedido do usuário mandou 2 screenshots seguidos do objeto
    // ainda FECHADO (precisa clicar na setinha ▸ pra abrir, aí abrir de novo
    // "result"/"hitsWithSlot" por dentro — fácil de esquecer numa captura de
    // tela rápida). Texto puro aparece tudo de uma vez, sem precisar clicar
    // em nada, só printar a área e mandar o print de novo.
    console.log('[legno pickAssemblyAt] ' + JSON.stringify({
      clientX: Math.round(clientX), clientY: Math.round(clientY),
      result: result ? { slotId: result.slotId, wallIndex: result.wallIndex } : null,
      // ONDE O MÓDULO ESTÁ NA TELA agora — compare com clientX/clientY acima.
      moduloNaTela: debugScreenRects(),
      ...extra
    }, null, 2));
  }

  // Wrapper de pickAssemblyAt com SELEÇÃO GRUDENTA (2026-08-08, 3ª rodada —
  // relato do usuário no iPad: "modulo clicado e com as setas aparecendo, mas
  // ao clicar na tela ele seleciona o modulo do lado, mesmo mostrando as setas
  // do modulo clicado. deve ficar travado so no clicado").
  //
  // A causa não é o raycaster errar: é o DEDO. O ponto de contato reportado
  // pelo navegador é o CENTRO da área tocada, e alguns milímetros de desvio
  // num módulo estreito visto em perspectiva caem na caixa de clique do
  // vizinho — o raio então acerta o vizinho de verdade, e a troca de seleção
  // está "correta" pela geometria e errada pela intenção.
  //
  // Solução: quando já existe um módulo selecionado e o toque acerta OUTRO,
  // relança o raio num anel de pontos ao redor do toque (o "raio do dedo").
  // Se o módulo selecionado aparecer em qualquer um deles, ele vence — ou
  // seja, encostar perto do que já está selecionado nunca rouba a seleção; só
  // um toque claramente em cima de outro módulo (nenhum ponto do anel
  // alcançando o selecionado) troca. Sem nada selecionado, ou no mouse (que é
  // preciso e não passa stickySlotId), o comportamento é o de sempre.
  const STICKY_RING_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
  // MÓDULO DENTRO DE OUTRO (21/11, Matt: "quando coloco um componente dentro
  // do outro ele fica perdido lá dentro e não tenho acesso... dois cliques?").
  // O clique sempre pega a caixa de fora (está na frente). Duas peças:
  //  · pickInnerAssemblyAt: o módulo de DENTRO sob o ponteiro (duplo clique
  //    em portal-08 seleciona ele);
  //  · em pickAssemblyAtSticky: com o de dentro já selecionado, clicar em
  //    cima dele continua sendo ELE (pra arrastar/esticar), não o de fora.
  // "Dentro" = centro da caixa de clique dele cai dentro da caixa do outro.
  function caixaDeClique(group) {
    if (!group) return null;
    let hb = null;
    group.traverse((o) => { if (!hb && o.userData && o.userData.isHitboxProxy) hb = o; });
    if (!hb) return null;
    group.updateMatrixWorld(true);
    return { obj: hb, box: new THREE.Box3().setFromObject(hb) };
  }
  function estaDentro(caixaDentro, caixaFora) {
    if (!caixaDentro || !caixaFora) return false;
    const c = caixaDentro.box.getCenter(new THREE.Vector3());
    return caixaFora.box.clone().expandByScalar(0.02).containsPoint(c);
  }
  function hitNaCaixa(clientX, clientY, caixa) {
    if (!caixa || !renderer || !camera || !_raycaster) return null;
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const h = _raycaster.intersectObject(caixa.obj, false);
    return h.length ? h[0] : null;
  }
  function pickInnerAssemblyAt(clientX, clientY, outerSlotId) {
    const fora = caixaDeClique(findGroupBySlotId(outerSlotId));
    if (!fora) return null;
    let melhor = null;
    currentGroups.forEach((g) => {
      const id = g.userData && g.userData.slotId;
      if (id == null || id === outerSlotId || !isEffectivelyVisible(g)) return;
      const cx = caixaDeClique(g);
      if (!estaDentro(cx, fora)) return;
      const h = hitNaCaixa(clientX, clientY, cx);
      if (h && (!melhor || h.distance < melhor.dist)) melhor = { slotId: id, wallIndex: g.userData.wallIndex, group: g, point: h.point.clone(), dist: h.distance };
    });
    return melhor;
  }
  // O módulo de DENTRO que a pessoa está VENDO sob o ponteiro (23/12, Matt:
  // "se tiver uma outra atrás dela acaba pegando a de trás"). Usa a geometria
  // real de todos os módulos: só responde se a superfície mais perto da câmera
  // é de um módulo que está dentro de outro. Empate de até 3 mm (faces no
  // mesmo plano) = vence o de dentro.
  const DENTRO_EMPATE_M = 0.003;
  function pickInnerVisibleAt(clientX, clientY) {
    if (!renderer || !camera || !_raycaster || !currentGroups.length) return null;
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const hits = _raycaster.intersectObjects(currentGroups, true).filter((h) => {
      const o = h.object;
      if (!o || !o.isMesh || (o.userData && o.userData.isHitboxProxy)) return false;
      if (o.material && o.material.visible === false) return false;
      return isEffectivelyVisible(o);
    });
    if (!hits.length) return null;
    const vol = (c) => { const s = c.box.getSize(new THREE.Vector3()); return s.x * s.y * s.z; };
    const limite = hits[0].distance + DENTRO_EMPATE_M;
    for (let i = 0; i < hits.length && hits[i].distance <= limite; i++) {
      let g = hits[i].object;
      while (g && !(g.userData && g.userData.slotId != null)) g = g.parent;
      const cx = g && caixaDeClique(g);
      if (!cx) continue;
      const dentro = currentGroups.some((f) => {
        if (f === g || !f.userData || f.userData.slotId == null || f.userData.slotId === g.userData.slotId) return false;
        if (!isEffectivelyVisible(f)) return false;
        const cf = caixaDeClique(f);
        return !!cf && vol(cf) > vol(cx) && estaDentro(cx, cf);
      });
      if (dentro) return { slotId: g.userData.slotId, wallIndex: g.userData.wallIndex, group: g, point: hits[i].point.clone() };
    }
    return null;
  }
  function pickAssemblyAtSticky(clientX, clientY, preferredWallIndex, stickySlotId, slopPx) {
    const direct = pickAssemblyAt(clientX, clientY, preferredWallIndex);
    if (stickySlotId != null && direct && direct.slotId !== stickySlotId) {
      const gSel = findGroupBySlotId(stickySlotId);
      const cSel = caixaDeClique(gSel);
      if (cSel && estaDentro(cSel, caixaDeClique(direct.group))) {
        const h = hitNaCaixa(clientX, clientY, cSel);
        if (h) return { slotId: stickySlotId, wallIndex: gSel.userData && gSel.userData.wallIndex, group: gSel, point: h.point.clone() };
      }
    }
    if (stickySlotId == null || !slopPx) return direct;
    if (direct && direct.slotId === stickySlotId) return direct;
    for (let i = 0; i < STICKY_RING_DIRS.length; i++) {
      const d = STICKY_RING_DIRS[i];
      const hit = pickAssemblyAt(clientX + d[0] * slopPx, clientY + d[1] * slopPx, preferredWallIndex);
      if (hit && hit.slotId === stickySlotId) return hit;
    }
    return direct;
  }

  function pickAssemblyAt(clientX, clientY, preferredWallIndex) {
    if (!renderer || !camera || !_raycaster || !currentGroups.length) {
      _debugPickLog(clientX, clientY, null, {
        reason: 'early-return', hasRenderer: !!renderer, hasCamera: !!camera,
        hasRaycaster: !!_raycaster, currentGroupsCount: currentGroups.length
      });
      return null;
    }
    const rect = renderer.domElement.getBoundingClientRect();
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const rawHits = visibleHitsOnly(_raycaster.intersectObjects(currentGroups, true));
    // Só a caixa invisível de clique (isHitboxProxy, ver buildProjectAssemblies
    // em portal.js) — pedido do usuário 2026-07-26 depois de eu reproduzir o
    // bug de verdade (script varrendo pickAssemblyAt num grid, "vamos tentar
    // virar a parede" não resolveu porque a causa NÃO era ângulo de câmera).
    // Um módulo com muitas peças finas vistas quase de perfil (prateleiras
    // abertas, por ex.) gera DEZENAS de hits na geometria REAL a distâncias
    // quase idênticas às da caixa invisível do módulo VIZINHO ao lado (zero
    // vão entre eles) — "mais próximo" virava ruído sub-milimétrico entre
    // módulos diferentes. A caixa invisível de cada módulo é um bloco único
    // (6 faces só) que cobre o módulo INTEIRO, então nunca sofre desse
    // "graze" de várias peças finas quase paralelas ao raio — ignorar a
    // geometria real pro raycasting de clique (ela nunca precisou entrar
    // nessa conta, só a caixa) resolve na raiz. Fallback pra rawHits inteiro
    // se por algum motivo NENHUM hit for de caixa (não deveria ocorrer,
    // buildProjectAssemblies sempre adiciona uma — ver lá).
    // ==================================================================
    // A GEOMETRIA DE VERDADE MANDA (2026-08-13, 3ª rodada)
    // ==================================================================
    // Era o contrário: só a caixa invisível contava (isHitboxProxy), e a
    // geometria real era ignorada de propósito. O motivo original (2026-07-26)
    // era ambiguidade entre módulos VIZINHOS encostados: peças finas vistas
    // quase de perfil geram dezenas de hits a distâncias quase idênticas, e o
    // "mais próximo" virava ruído sub-milimétrico entre módulos diferentes.
    //
    // O custo disso só apareceu agora, com dado na mão: a caixa é do tamanho
    // DECLARADO do módulo (medido: 1757×900×560, igual ao cadastro), e um
    // módulo é quase todo AR — um casco de 6 peças finas com vão aberto no
    // meio. Clicar no buraco, vendo a parede do outro lado, selecionava o
    // módulo. É o "clico fora do móvel e ele pega" repetido três vezes pelo
    // Matt, e ele está certo: a área invisível É muito maior que o móvel.
    //
    // Agora: vence a PEÇA. A caixa fica só como último recurso, quando o raio
    // não achou geometria nenhuma daquele módulo — assim um módulo desenhado
    // com pouca coisa continua clicável, mas nunca mais o vazio dentro dele.
    // A ambiguidade entre vizinhos continua tratada logo abaixo
    // (preferredWallIndex + AMBIGUITY_TOLERANCE_M), que é onde ela deve ser
    // tratada mesmo.
    // A CAIXA VOLTOU A SER O ALVO (2026-08-13, 4ª rodada) — e foi ERRO MEU ter
    // tirado. Eu troquei o alvo pela geometria real achando que a caixa era a
    // culpada pelo "clique pega 1 metro fora"; a culpada era o
    // Line.threshold=1 (ver o comentário grande na criação do _raycaster).
    // Com aquilo corrigido, a caixa é exata — do tamanho do módulo — e é ela
    // que dá o clique confortável.
    //
    // Sem a caixa, um módulo de prateleiras abertas fica cheio de buraco: o
    // raio atravessa o vão, acerta a parede atrás e o clique NO MEIO DO MÓVEL
    // não seleciona nada. Foi exatamente o que o Matt relatou ("clico no meio
    // do movel e nao clica... tava muito bom antes"), e é o mesmo motivo pelo
    // qual a caixa foi criada em 2026-07-26.
    //
    // O filtro isMesh fica no fallback: contorno (LineSegments) nunca deve
    // decidir seleção, mesmo com threshold mínimo.
    const hitboxHits = rawHits.filter((h) => h.object && h.object.userData && h.object.userData.isHitboxProxy);
    const hits = hitboxHits.length
      ? hitboxHits
      : rawHits.filter((h) => h.object && h.object.isMesh);
    let firstAny = null;
    let firstAnyDist = Infinity;
    let matchedPreferred = null;
    let matchedPreferredDist = Infinity;
    for (let i = 0; i < hits.length; i++) {
      let obj = hits[i].object;
      while (obj) {
        if (obj.userData && obj.userData.slotId != null) {
          const found = { slotId: obj.userData.slotId, wallIndex: obj.userData.wallIndex, group: obj, point: hits[i].point.clone() };
          if (!firstAny) { firstAny = found; firstAnyDist = hits[i].distance; }
          if (preferredWallIndex != null && obj.userData.wallIndex === preferredWallIndex && !matchedPreferred) {
            matchedPreferred = found;
            matchedPreferredDist = hits[i].distance;
          }
          break;
        }
        obj = obj.parent;
      }
    }
    // AMBIGUITY_TOLERANCE_M (pedido do usuário 2026-07-26: "nao consigo
    // selecionar ele de forma nenhuma, ou pega da esquerda ou da direita") —
    // bug na versão anterior: preferir a parede ativa "vencia" mesmo quando o
    // hit dela estava BEM mais longe ao longo do raio que o hit mais próximo
    // de verdade (podia "alcançar" um módulo de outra fileira/parede lá atrás
    // e ignorar o módulo certo, mais perto, só porque pertencia à parede não-
    // ativa). Preferência só decide EMPATE de verdade (hits a uma distância
    // parecida = mesma região da tela, ambiguidade real de sobreposição perto
    // do canto); se o hit mais próximo está MUITO mais perto que qualquer hit
    // da parede preferida, o mais próximo vence sempre — é o módulo que o
    // usuário está genuinamente apontando.
    //
    // 0.5 ERA GENEROSO DEMAIS — confirmado com o mesmo script de varredura
    // (pedido do usuário, "vamos tentar virar a parede"): numa cena de canto
    // normal, módulos de paredes DIFERENTES facilmente ficam a menos de 0.5m
    // de distância um do outro ao longo do raio (a cena inteira não é muito
    // maior que isso), então a "preferência" quase sempre achava algum hit
    // da parede ativa dentro da folga e vencia mesmo longe do que o usuário
    // apontava — reproduzia exatamente esse ziguezague reportado. 0.03
    // (3cm) só cobre o caso de EMPATE de verdade (raio quase tangente à
    // linha onde duas caixas se tocam), sem alcançar módulos genuinamente
    // mais longe.
    const AMBIGUITY_TOLERANCE_M = 0.03;
    const result = (matchedPreferred && (matchedPreferredDist - firstAnyDist) <= AMBIGUITY_TOLERANCE_M)
      ? matchedPreferred
      : firstAny;
    _debugPickLog(clientX, clientY, result, () => ({
      reason: 'checked', preferredWallIndex, rectInside: (clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom),
      firstAnyDist: isFinite(firstAnyDist) ? Number(firstAnyDist.toFixed(3)) : null,
      matchedPreferredDist: isFinite(matchedPreferredDist) ? Number(matchedPreferredDist.toFixed(3)) : null,
      currentGroupsCount: currentGroups.length, hitsTotal: hits.length,
      hitsWithSlot: hits.map((h) => {
        let o = h.object;
        while (o && !(o.userData && o.userData.slotId != null)) o = o.parent;
        return o ? { slotId: o.userData.slotId, wallIndex: o.userData.wallIndex, dist: Number(h.distance.toFixed(3)) } : null;
      }).filter(Boolean).slice(0, 8)
    }));
    return result;
  }

  // QUAL FACE DE OUTRO MÓDULO está embaixo do clique (2026-09-11, "rodada 2"
  // de conectar módulo a módulo — Matt: "agora colocar a tela amarela com
  // clique direito entre modulos/obejetos tambem"). Mesmo raycasting de
  // pickAssemblyAt (a caixa invisível de clique manda, ver o comentário
  // grande lá em cima — "4ª rodada"), só que aqui, além do slotId, também
  // decido QUAL FACE (px/nx/py/ny/pz/nz, no referencial LOCAL do módulo
  // alvo — ver "Convenção do group" em buildProjectAssemblies, portal-08:
  // X/Z centrados, Y do chão pro topo, frente = local +Z) foi atingida.
  //
  // hits[i].face.normal do Three.js vem no espaço LOCAL do OBJETO ATINGIDO
  // (a malha da caixa de clique), não do mundo — Mesh.raycast calcula a
  // normal do triângulo já em coordenadas locais, antes de aplicar
  // matrixWorld. Como a caixa de clique é filha do group SEM rotação própria
  // (só position, ver "const hitbox = new THREE.Mesh(...); hitbox.position.
  // set(...)" em buildProjectAssemblies — nunca hitbox.rotation.set), o local
  // dela É o local do group: a normal local do hit já cai direto num dos 6
  // eixos px/nx/py/ny/pz/nz sem precisar desfazer rotação nenhuma.
  //
  // LIMITAÇÃO CONHECIDA: no fallback sem caixa (módulo com alguma medida
  // zerada — ver "caixa" em buildProjectAssemblies), o hit é na malha REAL, e
  // aí sim a peça atingida pode ter rotação própria dentro do group (porta
  // aberta, peça com fine rotation) — a normal local dela não bate mais 1:1
  // com os eixos do group. Caso raro (exige medida cadastrada como 0); não
  // tratado nesta 1ª entrega, documentado aqui pra não parecer bug escondido.
  //
  // excludeSlotId: o módulo que está sendo ARRASTADO (Matt não pode conectar
  // um módulo nele mesmo) — mesmo papel do ignoreSlotId de pickRoomSurfaceAt.
  function pickModuleFaceAt(clientX, clientY, excludeSlotId) {
    if (!renderer || !camera || !_raycaster || !currentGroups.length) return null;
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const rawHits = visibleHitsOnly(_raycaster.intersectObjects(currentGroups, true));
    const hitboxHits = rawHits.filter((h) => h.object && h.object.userData && h.object.userData.isHitboxProxy);
    const hits = hitboxHits.length ? hitboxHits : rawHits.filter((h) => h.object && h.object.isMesh);
    for (let i = 0; i < hits.length; i++) {
      let obj = hits[i].object;
      let group = null;
      while (obj) {
        if (obj.userData && obj.userData.slotId != null) { group = obj; break; }
        obj = obj.parent;
      }
      if (!group) continue;
      const slotId = group.userData.slotId;
      if (excludeSlotId != null && slotId === excludeSlotId) continue;
      if (!hits[i].face || !hits[i].face.normal) continue;
      const n = hits[i].face.normal;
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      let faceKey;
      if (ax >= ay && ax >= az) faceKey = n.x >= 0 ? 'px' : 'nx';
      else if (ay >= ax && ay >= az) faceKey = n.y >= 0 ? 'py' : 'ny';
      else faceKey = n.z >= 0 ? 'pz' : 'nz';
      return { slotId, faceKey, point: hits[i].point.clone() };
    }
    return null;
  }

  // Cache de ARESTAS (em espaço LOCAL da geometria) por objeto Geometry —
  // pickSurfacePointAt roda a cada pointermove (hover da régua), e recalcular
  // EdgesGeometry a cada frame pra malhas que não mudam seria desperdício.
  // Várias peças/paredes reaproveitam a MESMA geometria (BoxGeometry), então
  // isto também deduplica trabalho entre elas.
  const _edgesLocalCache = new WeakMap(); // Geometry -> [[Vector3,Vector3], ...]
  function getLocalEdgesForGeometry(geometry) {
    if (_edgesLocalCache.has(geometry)) return _edgesLocalCache.get(geometry);
    let edges = [];
    try {
      const eg = new THREE.EdgesGeometry(geometry);
      const pos = eg.attributes && eg.attributes.position;
      if (pos) {
        for (let i = 0; i < pos.count; i += 2) {
          edges.push([
            new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)),
            new THREE.Vector3(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1))
          ]);
        }
      }
      eg.dispose();
    } catch (e) { edges = []; }
    _edgesLocalCache.set(geometry, edges);
    return edges;
  }

  // "Que PONTO exato da geometria de verdade está embaixo do clique" —
  // usado pela RÉGUA MANUAL (2026-09-07, Matt: "vou ate um ponto de
  // intersecao das arestas clico nesse ponto e procuro o proximo ponto").
  // Diferente de pickAssemblyAt (que mira de propósito na CAIXA invisível
  // do módulo inteiro, pra seleção ficar estável — ver comentário grande
  // lá), aqui o alvo é a MALHA de verdade (peça, parede, piso).
  //
  // REESCRITO (2026-09-07, 2ª rodada) — a 1ª versão grudava no VÉRTICE MAIS
  // PRÓXIMO DE TODA A MALHA, então um clique no meio de uma parede grande
  // "teleportava" a medição pro canto mais próximo, mesmo longe. Matt: "isso
  // nao pode acontecer, por que so quando clicar em cima do ponto ele deve
  // comecar ou terminar uma medida." + "quero que em uma reta ele mostre o
  // ponto mexendo sobre ela, com ima pras pontas."
  //
  // Agora: acha a ARESTA (segmento reto, ver getLocalEdgesForGeometry) mais
  // próxima do ponto de impacto, projeta o impacto NELA (o ponto desliza
  // junto com o mouse ao longo da aresta, não pula pra longe) e só então
  // aplica ímã — pras PONTAS da aresta (canto de verdade) e pro MEIO dela
  // (Matt pediu os dois: "ao correr a reta... apareça o meio da reta"). Só
  // gruda em canto/meio quando o ponto projetado já está BEM perto deles;
  // o resto do percurso é livre, seguindo o mouse.
  //
  // Devolve, além de point/object: edgeStart/edgeEnd/edgeMid (mundo),
  // fraction (0..1 na aresta) e isEndpointSnap/isMidpointSnap — usados pelo
  // overlay (refreshProjectRulerOverlay, portal-06c) pra desenhar a aresta,
  // a marca do meio e o guia perpendicular.
  const RULER_ENDPOINT_SNAP_M = 0.05; // 5cm — "só quando clicar em cima do ponto"
  const RULER_MIDPOINT_SNAP_M = 0.03; // 3cm — um pouco mais apertado que o de ponta
  // THREE.Raycaster NÃO respeita object.visible (conferido na fonte da
  // biblioteca — Raycaster.js não tem nenhum "if (!visible)"; visible só
  // importa pro WebGLRenderer decidir o que DESENHAR, o raio atravessa peça
  // invisível igual peça visível). Isso não incomodava em nenhum outro uso
  // deste raycaster porque nada até agora escondia peça por peça — mas a
  // camada "Ocultar" (applyProjectLayerVisibility, portal-08-projetos-
  // paredes.js) põe .visible=false pra sumir com Porta/Frente e deixar ver
  // os internos, e a régua continuava pegando ponto nessas peças "somem da
  // tela mas o clique ainda acha". Matt, 2026-09-07: "podemos ao ocultar as
  // frentes o sistema enxergar pra dentro do modulo? como se a partir da
  // invisibilidade da camada as portas deixassem de existir" — sobe a
  // cadeia de pais checando visible em cada nível (um grupo inteiro
  // escondido, ex. Paredes/Decoração, também não pode ser achado só porque
  // o filho técnico continua com visible=true).
  // CAMADA OCULTA = NÃO EXISTE PRO CLIQUE (2026-10-14, Matt: "ao ocultar uma
  // camada... ele ainda seleciona os objetos do ambiente. quero que ele nao
  // enxergue nem com cliques esses objetos... preciso ocultar e ter acesso a
  // mexer na parede"). Filtro único aplicado em TODOS os raios de clique da
  // cena (seleção, face de módulo, superfície da parede/piso, zoom no ponto,
  // peça): tira o que está oculto (isEffectivelyVisible, sobe a cadeia de
  // pais) e a CAIXA DE CLIQUE (isHitboxProxy) de módulo que não tem mais
  // nenhuma peça visível — ela é invisível por natureza, então sem isso o
  // módulo todo oculto continuava pegando o clique na frente da parede.
  // Módulo parcialmente oculto (ex.: só as portas escondidas) continua
  // clicável pelo que sobrou visível. material.visible=false (estilo de face
  // "só arestas") NÃO conta como oculto — é desenho, não camada.
  function visibleHitsOnly(rawHits) {
    const cache = new Map();
    return (rawHits || []).filter((h) => {
      const o = h && h.object;
      if (!o) return false;
      if (o.userData && o.userData.isHitboxProxy) {
        const g = o.parent;
        if (!g || !isEffectivelyVisible(g)) return false;
        if (cache.has(g)) return cache.get(g);
        let algumaVisivel = false;
        g.traverse((m) => {
          if (algumaVisivel || m === o || !m.isMesh) return;
          if (m.userData && m.userData.isHitboxProxy) return;
          if (isEffectivelyVisible(m)) algumaVisivel = true;
        });
        cache.set(g, algumaVisivel);
        return algumaVisivel;
      }
      return isEffectivelyVisible(o);
    });
  }
  function isEffectivelyVisible(obj) {
    let o = obj;
    while (o) {
      if (o.visible === false) return false;
      o = o.parent;
    }
    return true;
  }
  function pickSurfacePointAt(clientX, clientY) {
    if (!renderer || !camera || !_raycaster || !currentGroups.length) return null;
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const rawHits = visibleHitsOnly(_raycaster.intersectObjects(currentGroups, true));
    const hit = rawHits.find((h) => h.object && h.object.isMesh
      && !(h.object.userData && h.object.userData.isHitboxProxy)
      && isEffectivelyVisible(h.object));
    if (!hit) return null;
    const mesh = hit.object;
    const geometry = mesh.geometry;
    if (!geometry) return { point: hit.point.clone(), object: mesh };
    mesh.updateMatrixWorld(true);
    const edgesLocal = getLocalEdgesForGeometry(geometry);
    if (!edgesLocal.length) return { point: hit.point.clone(), object: mesh };

    const invMat = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
    const localHit = hit.point.clone().applyMatrix4(invMat);

    let melhorDistSq = Infinity;
    let melhorA = null, melhorB = null, melhorT = 0;
    const ab = new THREE.Vector3();
    const ah = new THREE.Vector3();
    const closest = new THREE.Vector3();
    for (let i = 0; i < edgesLocal.length; i++) {
      const a = edgesLocal[i][0];
      const b = edgesLocal[i][1];
      ab.copy(b).sub(a);
      const lenSq = ab.lengthSq();
      let t = 0;
      if (lenSq > 1e-12) {
        ah.copy(localHit).sub(a);
        t = Math.max(0, Math.min(1, ah.dot(ab) / lenSq));
      }
      closest.copy(a).addScaledVector(ab, t);
      const dSq = closest.distanceToSquared(localHit);
      if (dSq < melhorDistSq) {
        melhorDistSq = dSq;
        melhorA = a; melhorB = b; melhorT = t;
      }
    }
    if (!melhorA) return { point: hit.point.clone(), object: mesh };

    const worldA = melhorA.clone().applyMatrix4(mesh.matrixWorld);
    const worldB = melhorB.clone().applyMatrix4(mesh.matrixWorld);
    const edgeLenM = worldA.distanceTo(worldB);
    let t = melhorT;
    let isEndpointSnap = false;
    let isMidpointSnap = false;
    if (edgeLenM > 1e-6) {
      const endLimiar = Math.min(RULER_ENDPOINT_SNAP_M, edgeLenM * 0.4);
      const midLimiar = Math.min(RULER_MIDPOINT_SNAP_M, edgeLenM * 0.25);
      const distInicioM = t * edgeLenM;
      const distFimM = (1 - t) * edgeLenM;
      if (distInicioM <= endLimiar) { t = 0; isEndpointSnap = true; }
      else if (distFimM <= endLimiar) { t = 1; isEndpointSnap = true; }
      else if (Math.abs(t - 0.5) * edgeLenM <= midLimiar) { t = 0.5; isMidpointSnap = true; }
    }
    const point = worldA.clone().lerp(worldB, t);
    const edgeMid = worldA.clone().lerp(worldB, 0.5);
    return {
      point, object: mesh,
      edgeStart: worldA, edgeEnd: worldB, edgeMid,
      fraction: t, isEndpointSnap, isMidpointSnap
    };
  }

  // "Que SUPERFÍCIE do ambiente (piso/parede) está embaixo do ponteiro" —
  // contraparte de pickAssemblyAt (que só enxerga MÓDULOS). Usado por
  // portal.js pra: (a) duplo toque numa parede enquadrar ela de frente e
  // duplo toque no piso ir pra vista de cima (pedido 2026-08-08, iPad);
  // (b) descobrir onde soltar um módulo arrastado da biblioteca — se o dedo/
  // mouse soltou em cima do piso, o módulo vira ilha (placement='floor'); se
  // soltou numa parede, vira módulo de parede.
  // Devolve { kind:'floor'|'wall', wallIndex, point:{x,y,z} } ou null.
  //
  // ignoreSlotId (2026-08-08, 3ª rodada — relato do usuário: "movel nao ta indo
  // da parede pro piso"): torna UM módulo transparente pra este teste. Era
  // exatamente o bug — durante o arraste, o módulo acompanha o ponteiro, então
  // a caixa de clique dele está SEMPRE entre a câmera e o piso; o laço abaixo
  // via "tem móvel na frente" e devolvia null a cada frame, e a conversão
  // parede→chão (que depende deste retorno) nunca disparava. Passando o slot
  // em arraste aqui, o raio enxerga o ambiente atrás dele.
  // Geometria da parede sob o mouse (portal-29) — só quando ela é o PRIMEIRO
  // sólido visível no raio (módulo ou parede na frente ganham).
  function pickArchitectureAt(clientX, clientY) {
    if (!renderer || !camera || !_raycaster || !currentGroups.length) return null;
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const hits = visibleHitsOnly(_raycaster.intersectObjects(currentGroups, true)).filter((h) => h.object && h.object.isMesh);
    if (!hits.length) return null;
    let o = hits[0].object;
    while (o) {
      if (o.userData && o.userData.geometriaId != null) {
        return { id: o.userData.geometriaId, point: { x: hits[0].point.x, y: hits[0].point.y, z: hits[0].point.z } };
      }
      o = o.parent;
    }
    return null;
  }

  // BANCADA DE PEDRA (portal-30, 25/10): a pedra não entra no raycast normal
  // (raycast desligado — clicar no tampo de um módulo continua achando o
  // módulo nos outros pickers). Aqui ela é ligada só durante este teste, e só
  // vale se for a COISA MAIS PERTO na frente do mouse (aéreo/parede na frente
  // ganham).
  function pickBancadaAt(clientX, clientY) {
    if (!renderer || !camera || !_raycaster || !currentGroups.length) return null;
    const ligadas = [];
    currentGroups.forEach((g) => g.traverse((o) => {
      if (o.isMesh && o.userData && o.userData.bancadaRun != null) { ligadas.push(o); o.raycast = THREE.Mesh.prototype.raycast; }
    }));
    if (!ligadas.length) return null;
    let hits = [];
    try {
      _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
      hits = visibleHitsOnly(_raycaster.intersectObjects(currentGroups, true))
        .filter((h) => h.object && h.object.isMesh && !(h.object.userData && h.object.userData.isHitboxProxy));
    } finally {
      ligadas.forEach((o) => { o.raycast = function () {}; });
    }
    if (!hits.length) return null;
    const o = hits[0].object;
    if (!o.userData || o.userData.bancadaRun == null) return null;
    return { id: o.userData.bancadaRun, point: { x: hits[0].point.x, y: hits[0].point.y, z: hits[0].point.z } };
  }

  function pickRoomSurfaceAt(clientX, clientY, ignoreSlotId) {
    if (!renderer || !camera || !_raycaster || !currentGroups.length) return null;
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const hits = visibleHitsOnly(_raycaster.intersectObjects(currentGroups, true));
    for (let i = 0; i < hits.length; i++) {
      const obj = hits[i].object;
      if (obj && obj.userData && obj.userData.isRoomSurface) {
        return {
          kind: obj.userData.roomSurfaceKind || 'wall',
          wallIndex: obj.userData.wallIndex,
          point: { x: hits[i].point.x, y: hits[i].point.y, z: hits[i].point.z }
        };
      }
      // Um MÓDULO na frente da superfície ganha — clicar num móvel nunca deve
      // ser lido como "cliquei no piso/parede atrás dele". Menos o ignorado.
      let p = obj;
      while (p) {
        if (p.userData && p.userData.slotId != null) {
          // ignoreSlotId aceita um id ou uma LISTA (grupo arrastado, 15/11)
          if (ignoreSlotId != null && (Array.isArray(ignoreSlotId) ? ignoreSlotId.includes(p.userData.slotId) : p.userData.slotId === ignoreSlotId)) break; // atravessa este
          return null;
        }
        p = p.parent;
      }
    }
    return null;
  }

  // Projeta um ponto do MUNDO 3D pras coordenadas de tela (client) do canvas —
  // usado pelos botões flutuantes de Duplicar/Remover (2026-08-08, 3ª rodada),
  // que são elementos DOM de verdade posicionados em cima do módulo
  // selecionado. Devolve null se o ponto estiver ATRÁS da câmera (z do NDC
  // fora de [-1,1]), senão os botões apareceriam espelhados quando o usuário
  // gira a cena pra trás do móvel.
  function worldToClient(point) {
    if (!renderer || !camera) return null;
    const v = new THREE.Vector3(point.x, point.y, point.z).project(camera);
    if (v.z < -1 || v.z > 1) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (v.x + 1) / 2 * rect.width,
      y: rect.top + (-v.y + 1) / 2 * rect.height
    };
  }

  function intersectPlaneAtClient(clientX, clientY, planeOrigin, planeNormal) {
    if (!renderer || !camera || !_raycaster) return null;
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      new THREE.Vector3(planeNormal.x, planeNormal.y, planeNormal.z),
      new THREE.Vector3(planeOrigin.x, planeOrigin.y, planeOrigin.z)
    );
    const target = new THREE.Vector3();
    const hit = _raycaster.ray.intersectPlane(plane, target);
    return hit ? { x: target.x, y: target.y, z: target.z } : null;
  }

  // Zoom to cursor (pedido do usuário 2026-07-29) — acha o ponto do MUNDO 3D
  // embaixo do cursor (acerta a geometria de verdade quando dá, senão cai
  // pro plano que passa pelo alvo da órbita de frente pra câmera — sempre
  // bem definido, cobre o caso do usuário apontando pro vazio acima/abaixo
  // do móvel, ex. perto da linha do teto) e escala TANTO a câmera quanto o
  // alvo da órbita em direção a esse ponto pelo mesmo fator. Matemática
  // clássica de "zoom to cursor": como a direção câmera→alvo não muda (só o
  // comprimento), o ângulo de qualquer ponto em relação a essa direção
  // também não muda — o ponto sob o cursor fica visualmente PARADO na tela
  // enquanto a distância de órbita encolhe/cresce. controls.update() (fim da
  // função) já recalcula a esfera a partir de (camera.position - target) e
  // reaplica o clamp de minDistance/maxDistance sozinho, então não precisa
  // repetir esse clamp aqui.
  function zoomTowardClient(clientX, clientY, factor) {
    if (!_raycaster || !camera || !controls) return;
    lastUserCameraTouchAt = Date.now(); // ver comentário de lastUserCameraTouchAt lá em cima
    // ORTOGRÁFICA não tem "chegar perto": aproximar a câmera não muda o
    // tamanho aparente. Quem dá zoom é o frustum. Mantém o ponto sob o cursor
    // parado do mesmo jeito — só que movendo o ALVO em vez da câmera.
    if (camera.isOrthographicCamera) {
      const antes = ndcParaMundoOrto(clientX, clientY);
      camera.zoom = Math.max(0.02, Math.min(80, camera.zoom / factor));
      camera.updateProjectionMatrix();
      const depois = ndcParaMundoOrto(clientX, clientY);
      if (antes && depois) {
        const delta = new THREE.Vector3().subVectors(antes, depois);
        camera.position.add(delta);
        controls.target.add(delta);
      }
      controls.update();
      return;
    }
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    let point = null;
    if (currentGroups.length) {
      const hits = visibleHitsOnly(_raycaster.intersectObjects(currentGroups, true));
      if (hits.length) point = hits[0].point;
    }
    if (!point) {
      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(forward, controls.target);
      const hitPoint = new THREE.Vector3();
      point = _raycaster.ray.intersectPlane(plane, hitPoint) ? hitPoint : controls.target.clone();
    }
    const camOffset = new THREE.Vector3().subVectors(camera.position, point);
    const targetOffset = new THREE.Vector3().subVectors(controls.target, point);
    camera.position.copy(point).add(camOffset.multiplyScalar(factor));
    controls.target.copy(point).add(targetOffset.multiplyScalar(factor));
    // ---- Por que o zoom "escorregava" (2026-08-12) ----
    // "o zoom aqui no computador sempre ta levando pra baixo do ponteiro do
    // mouse. acho que e uma limitacao da camera."
    // Era o clamp de minDistance: a matemática acima aproxima câmera E alvo do
    // ponto pelo mesmo fator, o que mantém o ponto parado na tela — MAS o
    // controls.update() logo abaixo empurra a câmera de volta assim que a
    // distância bate no mínimo, e aí o ponto sob o cursor sai andando. Com
    // minDistance grande (0.3 = 30cm, herdado do visualizador de UM módulo)
    // isso começava a acontecer bem antes de "chegar perto do móvel".
    //
    // minDistance agora é 0.05 (ver init) — o clamp só entra quando o nariz da
    // câmera está de fato encostando na peça.
    controls.update();
  }

  // Centraliza a órbita num ponto do mundo SEM girar a cena: move o alvo e a
  // câmera pelo MESMO vetor (é um pan, não um giro), então a direção do olhar
  // não muda — o que estava sendo olhado desliza pro meio da tela e passa a
  // ser o eixo do giro.
  //
  // Pedido do Matt (2026-08-12): "quero chegar bem perto e rotacionar perto do
  // movel sem perder ele do centro da tela". Girar em torno do alvo antigo
  // (normalmente o centro do AMBIENTE) joga o móvel pra fora da tela assim que
  // se está perto dele — o raio da órbita é grande demais.
  function centerOrbitOn(point) {
    if (!controls || !camera || !point) return;
    const delta = new THREE.Vector3(point.x, point.y, point.z).sub(controls.target);
    controls.target.add(delta);
    camera.position.add(delta);
    controls.update();
  }

  // Mesmo que centerOrbitOn, mas a partir de um Group (usa o centro da caixa
  // que o contém) — é o que portal.js tem em mãos ao selecionar um módulo.
  function centerOrbitOnGroup(group) {
    if (!group) return;
    const box = new THREE.Box3().setFromObject(group);
    if (box.isEmpty()) return;
    const c = new THREE.Vector3();
    box.getCenter(c);
    centerOrbitOn({ x: c.x, y: c.y, z: c.z });
  }

  // ENQUADRAR UM MÓDULO DE FRENTE (2026-08-13) — duplo clique nele.
  // "achando que dar 2 cliques no modulo cliques rapidos, ele centraliza
  // frontal esse modulo pra poder ser visto mexido rotacionado."
  // A distância sai do TAMANHO do módulo (esfera que o contém / tan(fov/2)),
  // a mesma conta do enquadramento automático da cena — assim um nicho de
  // 400mm e um closet de 2,4m ficam ambos preenchendo a tela, e o alvo da
  // órbita passa a ser ele (girar acontece em volta do móvel, não do ambiente).
  function frameGroupFront(group, dir) {
    if (!group || !camera || !controls) return;
    const box = new THREE.Box3().setFromObject(group);
    if (box.isEmpty()) return;
    const c = new THREE.Vector3(); box.getCenter(c);
    const esfera = box.getBoundingSphere(new THREE.Sphere());
    const fov = (camera.fov * Math.PI) / 180;
    // 1.6 = respiro em volta do módulo (sem isso ele encosta nas bordas).
    const dist = Math.max((esfera.radius * 1.6) / Math.tan(fov / 2), 0.35);
    frameDirection(dir, { x: c.x, y: c.y, z: c.z }, dist);
  }

  // Zoom por BOTÃO (2026-08-08, etapa 2 do redesenho — a barra flutuante do
  // canvas tem + e −). Converge pro CENTRO do canvas, não pro alvo da órbita:
  // é o que a pessoa espera de um botão de zoom (o que está no meio da tela
  // continua no meio). Reaproveita zoomTowardClient, a mesma função do scroll
  // e da pinça — nenhuma matemática de câmera nova.
  // factor < 1 aproxima, > 1 afasta (mesma convenção de zoomTowardClient).
  function zoomByStep(factor) {
    if (!renderer || !controls || !controls.enabled) return;
    const rect = renderer.domElement.getBoundingClientRect();
    zoomTowardClient(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
  }

  // TRACKPAD (Mac, 14/10): roda do mouse continua sendo zoom; deslizar 2
  // dedos no trackpad passa a MOVER a cena (antes dava zoom sem parar),
  // Option + 2 dedos GIRA, e a pinça (o navegador manda wheel com ctrlKey)
  // dá zoom proporcional. Trackpad x roda: o Chrome/Safari do Mac mandam
  // wheelDeltaY = -3 × deltaY no trackpad (roda manda múltiplos de 120);
  // sem wheelDeltaY (Firefox), roda vem em linhas (deltaMode 1) ou inteiro.
  function isTrackpadWheel(event) {
    if (event.deltaX) return true;
    const wd = event.wheelDeltaY;
    if (wd) return wd === -3 * event.deltaY;
    return event.deltaMode === 0 && !Number.isInteger(event.deltaY);
  }
  function handleZoomWheel(event) {
    event.preventDefault();
    if (!controls || !controls.enabled || !camera || !renderer) return;
    if (ehMac && event.ctrlKey && Math.abs(event.deltaY) < 50) {
      // pinça do trackpad: zoom proporcional ao gesto
      const esc = Math.exp(Math.max(-0.5, Math.min(0.5, event.deltaY * 0.01)));
      zoomTowardClient(event.clientX, event.clientY, esc);
      return;
    }
    // 2 dedos no trackpad SÓ com Option (gira). Sem Option continua zoom,
    // igual roda do mouse — mouse comum ligado no Mac não pode mudar (o
    // Chrome do Mac às vezes manda a roda com a mesma "cara" do trackpad).
    if (ehMac && event.altKey && !event.ctrlKey && isTrackpadWheel(event)) {
      lastMouseRotateAt = Date.now();
      mouseNavRotate(-event.deltaX, -event.deltaY);
      return;
    }
    // Mesma escala por "notch" que o OrbitControls nativo usava (getZoomScale
    // interna dele, ver OrbitControls.js) — só o PONTO de convergência muda.
    const zoomScale = Math.pow(0.95, controls.zoomSpeed || 1);
    if (event.deltaY < 0) zoomTowardClient(event.clientX, event.clientY, zoomScale);
    else if (event.deltaY > 0) zoomTowardClient(event.clientX, event.clientY, 1 / zoomScale);
  }

  // Pinça de 2 dedos (touch) — mesma ideia do wheel acima, só que ancorada
  // no PONTO MÉDIO entre os 2 dedos em vez da posição do mouse, e a "escala"
  // vem da razão entre a distância ATUAL entre os dedos e a do frame
  // anterior (não um "notch" fixo — cada touchmove já traz o quanto os
  // dedos se moveram desde o último). _pinchLastDist null = não tem pinça em
  // andamento (0 ou 1 dedo, ou acabou de começar). PAN de 2 dedos continua
  // rodando via OrbitControls nativo em paralelo (ver comentário em init()),
  // então arrastar+pinçar ao mesmo tempo funciona igual um app de mapa.
  let _pinchLastDist = null;
  function touchDistance(touches) {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function handleTouchStartZoom(event) {
    _pinchLastDist = (event.touches.length === 2) ? touchDistance(event.touches) : null;
  }
  function handleTouchMoveZoom(event) {
    if (!controls || !controls.enabled || !camera || !renderer) return;
    if (event.touches.length !== 2) return;
    const dist = touchDistance(event.touches);
    if (_pinchLastDist === null || !_pinchLastDist) { _pinchLastDist = dist; return; }
    const ratio = dist / _pinchLastDist;
    _pinchLastDist = dist;
    if (!isFinite(ratio) || Math.abs(ratio - 1) < 0.0005) return;
    const midX = (event.touches[0].clientX + event.touches[1].clientX) / 2;
    const midY = (event.touches[0].clientY + event.touches[1].clientY) / 2;
    // Dedos se afastando (ratio > 1) = zoom IN = factor < 1 (mesma convenção
    // de zoomTowardClient) — por isso 1/ratio, não ratio.
    zoomTowardClient(midX, midY, 1 / ratio);
  }
  function handleTouchEndZoom(event) {
    if (event.touches.length < 2) _pinchLastDist = null;
  }

  // Contorno vermelho de destaque (pedido do usuário, 2026-07-26: "quero que
  // quando o mouse passe em cima do modulo ele fique contorno vermelho...
  // nao sei qual modulo estou selecionando"). THREE.BoxHelper desenha um
  // wireframe ao redor da bounding box de QUALQUER Object3D — reaproveitado
  // (não recriado) entre chamadas via setFromObject, que reatribui o objeto
  // rastreado E recalcula a caixa de uma vez só. depthTest:false garante que
  // o contorno sempre aparece por CIMA das peças (não "afunda" atrás de uma
  // porta/prateleira mais perto da câmera), já que é só um indicador de UI,
  // não geometria real da cena.
  // Caixa do que está DESENHADO — sem a caixa invisível de clique.
  let hoverBoxAlvo = null;
  function caixaSemHitbox(group) {
    const b = new THREE.Box3();
    const tmp = new THREE.Box3();
    // Atualiza a partir da RAIZ (2026-09-30, janela do LED: "a marcação em
    // vermelho está mais pra trás em relação à peça"). group.updateMatrixWorld
    // sozinho usa a matriz do PAI como estava no último quadro — logo depois
    // de um render() que reposicionou o módulo, ela ainda é a velha e o
    // contorno sai deslocado até o próximo quadro.
    let raiz = group;
    while (raiz.parent) raiz = raiz.parent;
    raiz.updateMatrixWorld(true);
    group.traverse((o) => {
      if (!o.isMesh || (o.userData && o.userData.isHitboxProxy)) return;
      tmp.setFromObject(o);
      if (!tmp.isEmpty()) b.union(tmp);
    });
    return b.isEmpty() ? new THREE.Box3().setFromObject(group) : b;
  }
  // Mesma ordem de cantos que THREE.BoxHelper.update() escreve.
  function escreveCaixaNoHelper(helper, caixa) {
    if (!helper || !helper.geometry || caixa.isEmpty()) return;
    const min = caixa.min, max = caixa.max;
    const pos = helper.geometry.attributes.position;
    const a = pos.array;
    a[0] = max.x; a[1] = max.y; a[2] = max.z;
    a[3] = min.x; a[4] = max.y; a[5] = max.z;
    a[6] = min.x; a[7] = min.y; a[8] = max.z;
    a[9] = max.x; a[10] = min.y; a[11] = max.z;
    a[12] = max.x; a[13] = max.y; a[14] = min.z;
    a[15] = min.x; a[16] = max.y; a[17] = min.z;
    a[18] = min.x; a[19] = min.y; a[20] = min.z;
    a[21] = max.x; a[22] = min.y; a[23] = min.z;
    pos.needsUpdate = true;
    helper.geometry.computeBoundingSphere();
  }

  function setHoverHighlight(group) {
    if (!scene) return;
    if (!group) {
      if (hoverBoxHelper) hoverBoxHelper.visible = false;
      hoverBoxAlvo = null;
      return;
    }
    if (!hoverBoxHelper) {
      hoverBoxHelper = new THREE.BoxHelper(group, 0xff0000);
      hoverBoxHelper.material.depthTest = false;
      hoverBoxHelper.material.linewidth = 2;
      hoverBoxHelper.renderOrder = 999;
      // Tag pro teste de AR — ver comentário em buildDimensionAnnotations.
      hoverBoxHelper.name = 'ar-export-exclude';
      scene.add(hoverBoxHelper);
    }
    // O CONTORNO IGNORA A CAIXA DE CLIQUE (2026-08-13).
    //
    // BoxHelper.setFromObject(group) inclui TODOS os filhos — e um deles é a
    // caixa invisível de clique (isHitboxProxy), que tem folga de propósito.
    // Resultado: o contorno vermelho nascia alguns milímetros maior que o
    // móvel e "passava" das peças. Ele é a única régua visual que a pessoa tem
    // pra saber onde o módulo começa e termina; ele precisa ser a GEOMETRIA
    // desenhada, nada além dela.
    //
    // BoxHelper.update() SEMPRE recalcula a partir de this.object e não aceita
    // uma caixa pronta — então os 8 cantos são escritos na mão, na mesma ordem
    // que ele usa (ver escreveCaixaNoHelper). O group fica guardado em
    // hoverBoxAlvo pra updateHoverHighlight refazer a conta durante o arraste.
    hoverBoxAlvo = group;
    escreveCaixaNoHelper(hoverBoxHelper, caixaSemHitbox(group));
    hoverBoxHelper.visible = true;
  }

  // Atualiza o contorno SEM trocar de objeto rastreado (mais barato que
  // setFromObject) — chamado a cada pointermove de um arraste de MOVER (ver
  // portal.js), que já reposiciona o Group ao vivo sem reconstruir a cena;
  // sem isso o contorno ficaria "preso" na posição de quando o hover
  // começou, em vez de acompanhar o módulo sendo arrastado.
  function updateHoverHighlight() {
    if (!hoverBoxHelper || !hoverBoxHelper.visible) return;
    // Mesma caixa filtrada do setHoverHighlight — chamar update() aqui traria
    // a caixa de clique de volta e o contorno voltaria a sobrar.
    if (hoverBoxAlvo) escreveCaixaNoHelper(hoverBoxHelper, caixaSemHitbox(hoverBoxAlvo));
    else hoverBoxHelper.update();
  }

  // Contorno de um GRUPO inteiro (2026-09-03, seleção múltipla/grupo —
  // Ctrl+clique ou grupo salvo, ver projectMultiSelectIds em portal-06a).
  // Virou UM BLOCO SÓ (2026-09-04, pedido do usuário: "quando vou
  // selecionar ele seleciona os componentes do grupo, quero que fique um
  // bloco grande vermelho selecionado, nao individualmente como esta
  // acontecendo") — antes era um BoxHelper POR módulo (caixa individual em
  // cada peça), o que lia como "vários selecionados", não "um grupo".
  // Agora é a caixa UNIÃO de todos os membros escrita num único
  // BoxHelper — mesma técnica de setHoverHighlight (caixa escrita na mão
  // pra ignorar a hitbox invisível de clique), só que a união de vários
  // Object3D em vez de um só. O contorno ÚNICO (setHoverHighlight) continua
  // existindo por cima, cuidando do módulo "principal" clicado
  // normalmente. groups = array de Object3D (vazio ou null apaga tudo).
  let multiHighlightHelper = null;
  let multiHighlightGroups = [];
  function uniaoDeGrupos(groups) {
    const b = new THREE.Box3();
    groups.forEach((g) => { if (g) b.union(caixaSemHitbox(g)); });
    return b;
  }
  function setMultiHighlight(groups) {
    if (!scene) return;
    multiHighlightGroups = (groups || []).filter(Boolean);
    if (!multiHighlightGroups.length) {
      if (multiHighlightHelper) multiHighlightHelper.visible = false;
      return;
    }
    if (!multiHighlightHelper) {
      multiHighlightHelper = new THREE.BoxHelper(multiHighlightGroups[0], 0xff0000);
      multiHighlightHelper.material.depthTest = false;
      multiHighlightHelper.material.linewidth = 2.5;
      multiHighlightHelper.renderOrder = 999;
      multiHighlightHelper.name = 'ar-export-exclude';
      scene.add(multiHighlightHelper);
    }
    escreveCaixaNoHelper(multiHighlightHelper, uniaoDeGrupos(multiHighlightGroups));
    multiHighlightHelper.visible = true;
  }
  // Tamanho TOTAL do bloco vermelho do grupo/seleção múltipla, em mm, nos
  // eixos do mundo (x largura, y altura, z profundidade). Rodapé da Vista de
  // Canto 3D (2026-10-12, Matt: "quando gero um grupo e clico nele quero ver
  // o tamanho total dele"). null sem bloco visível.
  function getMultiHighlightSizeMm() {
    if (!multiHighlightHelper || !multiHighlightHelper.visible || multiHighlightGroups.length < 2) return null;
    const caixa = uniaoDeGrupos(multiHighlightGroups);
    if (caixa.isEmpty()) return null;
    const s = caixa.getSize(new THREE.Vector3());
    return { w: Math.round(s.x * 1000), h: Math.round(s.y * 1000), d: Math.round(s.z * 1000) };
  }
  // CLICAR DENTRO DO BLOCO VERMELHO DO GRUPO (2026-10-06, Matt: "ainda não
  // consigo mover o bloco do grupo") — o bloco é a UNIÃO dos membros, então
  // tem vão vazio entre eles; o clique ali não acertava módulo nenhum e
  // virava "clique no vazio". Se o raio atravessa o bloco, devolve o membro
  // mais perto do ponto atingido ({group, slotId}, mesmo formato de
  // pickAssemblyAt) pra quem chama tratar como se tivesse agarrado ele.
  function pickMultiHighlightAt(clientX, clientY) {
    if (!renderer || !camera || !_raycaster) return null;
    if (!multiHighlightHelper || !multiHighlightHelper.visible || multiHighlightGroups.length < 2) return null;
    const caixa = uniaoDeGrupos(multiHighlightGroups);
    if (caixa.isEmpty()) return null;
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const ponto = _raycaster.ray.intersectBox(caixa, new THREE.Vector3());
    if (!ponto) return null;
    let melhor = null, melhorDist = Infinity;
    multiHighlightGroups.forEach((g) => {
      if (!g || !g.userData || g.userData.slotId == null) return;
      const d = caixaSemHitbox(g).distanceToPoint(ponto);
      if (d < melhorDist) { melhorDist = d; melhor = g; }
    });
    return melhor ? { group: melhor, slotId: melhor.userData.slotId } : null;
  }

  // Recalcula a união SEM trocar de grupo rastreado (mesmo espírito de
  // updateHoverHighlight) — chamado a cada pointermove de um co-arraste de
  // grupo (portal-08-projetos-paredes.js), que já reposiciona os Groups ao
  // vivo sem reconstruir a cena; sem isto o bloco grande ficaria "preso" no
  // tamanho/posição de quando a seleção começou, em vez de acompanhar o
  // grupo sendo arrastado.
  function updateMultiHighlight() {
    if (!multiHighlightHelper || !multiHighlightHelper.visible || !multiHighlightGroups.length) return;
    escreveCaixaNoHelper(multiHighlightHelper, uniaoDeGrupos(multiHighlightGroups));
  }

  // Acha de volta o Group de um slotId específico dentro da cena ATUAL —
  // usado pra "readotar" o contorno de destaque depois de qualquer
  // reconstrução completa (renderFreeformWalls troca TODOS os Groups por
  // instâncias novas — o Group antigo que o contorno rastreava não existe
  // mais na cena, ver renderProjectCanvasFrontCorner em portal.js, que
  // rechama isto depois de cada render pra manter o destaque em sincronia).
  function findGroupBySlotId(slotId) {
    for (let i = 0; i < currentGroups.length; i++) {
      const g = currentGroups[i];
      if (g && g.userData && g.userData.slotId === slotId) return g;
    }
    return null;
  }

  // Recoloca a CÂMERA numa direção específica mantendo o alvo da órbita e a
  // distância atuais (pedido do usuário 2026-08-08, iPad: "duplo clique na
  // parede ele mostra a parede de frente. duplo clique no chao mostra vista de
  // cima"). Não é um reenquadramento (não recalcula bounding box nem zoom) —
  // só GIRA em volta do que já está enquadrado, então o usuário não perde o
  // zoom que tinha. dir = vetor (mundo) de onde a câmera deve olhar PRA o
  // alvo, ex.: {x:0,y:1,z:0.001} = de cima; -intoDir da parede = de frente
  // pra ela. target (opcional) recentraliza a órbita antes de girar.
  // distOverride (2026-08-13): sem ele a câmera mantém a distância que já
  // tinha, que é o certo pra "vira de frente pra esta parede". Pra enquadrar
  // UM módulo (duplo clique) a distância precisa vir do tamanho DELE, senão
  // ele aparece minúsculo no meio da tela.
  function frameDirection(dir, target, distOverride) {
    if (!camera || !controls) return;
    const t = target
      ? new THREE.Vector3(target.x, target.y, target.z)
      : controls.target.clone();
    const dist = (distOverride > 0)
      ? distOverride
      : (camera.position.distanceTo(controls.target) || 3);
    const d = new THREE.Vector3(dir.x, dir.y, dir.z);
    if (d.lengthSq() < 1e-9) return;
    d.normalize();
    controls.target.copy(t);
    camera.position.copy(t).addScaledVector(d, dist);
    camera.lookAt(t);
    controls.update();
  }

  // ---------- Setas de redimensionamento em 3D ----------
  // Pedido do usuário (2026-08-08, iPad): "clique rapido no modulo (tela
  // travada) mantem o vermelho envolta pra mostrar que esta selecionado, ele
  // abre setas pra redimencionamento nos sentidos permitidos". No mouse o
  // redimensionamento é por AGARRAR a borda do módulo (classifyProject3DGrab
  // em portal.js) — no dedo isso é impreciso demais e não tem cursor pra
  // avisar que ali estica, então o toque ganha alças VISÍVEIS de verdade.
  //
  // Quem decide QUAIS setas existem e ONDE elas ficam é portal.js (só ele
  // conhece a geometria da parede e os limites min/max de cada módulo) — aqui
  // só desenhamos e devolvemos qual foi tocada. spec = [{ axis, position:
  // {x,y,z}, dir:{x,y,z} }] (axis é a string opaca devolvida por
  // pickResizeArrowAt, ex. 'width-left'); null/[] apaga todas.
  let resizeArrowGroup = null;
  // CORES DA SETA (2026-08-13) — pedido do Matt, depois de o cursor especial
  // não resolver a sensação de imprecisão: "deixa o mouse sempre com o cursor
  // triangulo padrao. mas quando estiver em cima de uma das setas do movel ela
  // pode mudar de cor. vermelho azul e verde conforme o sentido dela. quando
  // ela se destacar com a cor ai sim saberei que posso clicar nela e
  // arrastar".
  //
  // Parada, a seta é cinza discreta — ela é alça, não decoração. Sob o
  // ponteiro, acende na cor do EIXO, na convenção universal de 3D (X vermelho,
  // Y verde, Z azul), que é também "largura / altura / profundidade" aqui.
  const RESIZE_ARROW_COLOR = 0x8a8580;
  const RESIZE_ARROW_AXIS_COLOR = {
    'width-left': 0xd8442f, 'width-right': 0xd8442f,   // X — vermelho
    'height-top': 0x2e9e5b, 'height-bottom': 0x2e9e5b,  // Y — verde (a de baixo: só painéis, 16/11)
    'depth-front': 0x2f6fd8, 'depth-back': 0x2f6fd8,    // Z — azul (a de trás: só painel solto no piso, 16/11)
    // setas da PEÇA selecionada (duplo clique, 2026-10-02)
    'piece-x+': 0xd8442f, 'piece-x-': 0xd8442f,
    'piece-y+': 0x2e9e5b, 'piece-y-': 0x2e9e5b,
    'piece-z+': 0x2f6fd8, 'piece-z-': 0x2f6fd8,
    'canto45-porta': 0xe08a00                           // seta da porta do canto 45° (2026-11-15)
  };
  // Qual seta está acesa agora (string do eixo) — evita repintar a cada
  // pointermove quando nada mudou.
  let resizeArrowHot = null;
  // alvoGeneroso: no DEDO a área de toque precisa ser bem maior que a seta
  // desenhada; no MOUSE isso vira imprecisão — o ponteiro "pega" a seta a
  // 8cm de distância dela e o cliente sente que perdeu o controle fino
  // (Matt, 2026-08-13: "levo o mouse bem longe e mesmo assim ele fica como
  // se tivesse pegando... isso e horrivel pra usabilidade"). Quem informa é
  // portal.js, que sabe se o dispositivo é de toque.
  function setResizeArrows(spec, alvoGeneroso) {
    if (!scene) return;
    if (resizeArrowGroup) {
      scene.remove(resizeArrowGroup);
      disposeObject3D(resizeArrowGroup);
      resizeArrowGroup = null;
    }
    if (!spec || !spec.length) return;
    const group = new THREE.Group();
    group.name = 'ar-export-exclude';
    const shaftLen = 0.10, shaftR = 0.014, headLen = 0.075, headR = 0.038;
    // depthTest:false + renderOrder alto: a seta é UI, precisa aparecer por
    // cima do módulo mesmo estando geometricamente dentro dele.
    spec.forEach((item) => {
      // Material POR SETA (antes era um só compartilhado): acender uma sem
      // acender as outras exige cor própria em cada.
      const mat = new THREE.MeshBasicMaterial({ color: RESIZE_ARROW_COLOR, depthTest: false });
      const arrow = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(shaftR, shaftR, shaftLen, 12), mat);
      shaft.position.y = shaftLen / 2;
      const head = new THREE.Mesh(new THREE.ConeGeometry(headR, headLen, 16), mat);
      head.position.y = shaftLen + headLen / 2;
      // Alvo de toque generoso e invisível em volta da seta inteira — no dedo,
      // acertar um cone de 4cm é frustrante.
      // 2.2 era generoso DEMAIS (2026-08-13, iPad): o cilindro invisível ficava
      // com ~8cm de raio em volta de cada seta, encostando no módulo — tocar
      // perto da borda pra selecionar agarrava a seta e começava a esticar sem
      // nenhum aviso na tela. 1.6 continua confortável no dedo (o alvo fica com
      // ~6cm de diâmetro, acima do mínimo de toque) sem invadir o móvel.
      const fatorAlvo = alvoGeneroso ? 1.6 : 1.15;
      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(headR * fatorAlvo, headR * fatorAlvo, shaftLen + headLen, 8),
        new THREE.MeshBasicMaterial({ visible: false, depthTest: false })
      );
      hit.position.y = (shaftLen + headLen) / 2;
      arrow.add(shaft); arrow.add(head); arrow.add(hit);
      arrow.renderOrder = 998;
      arrow.traverse((o) => { o.renderOrder = 998; o.userData.resizeAxis = item.axis; });
      arrow.userData.resizeAxis = item.axis;
      // Cilindro/cone do Three.js nascem apontando pra +Y — gira até apontar
      // pra dir.
      const d = new THREE.Vector3(item.dir.x, item.dir.y, item.dir.z).normalize();
      arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      arrow.position.set(item.position.x, item.position.y, item.position.z);
      arrow.userData.arrowMaterial = mat;
      group.add(arrow);
    });
    resizeArrowGroup = group;
    resizeArrowHot = null;
    scene.add(group);
  }

  // Acende a seta do eixo dado (null apaga todas). Chamada pelo hover de
  // portal.js — é o único aviso de "dá pra agarrar aqui", já que o cursor
  // agora fica sempre no triângulo padrão.
  function highlightResizeArrow(axis) {
    if (!resizeArrowGroup) { resizeArrowHot = null; return; }
    if (resizeArrowHot === axis) return;
    resizeArrowHot = axis || null;
    resizeArrowGroup.children.forEach((arrow) => {
      const mat = arrow.userData && arrow.userData.arrowMaterial;
      if (!mat) return;
      const aceso = !!axis && arrow.userData.resizeAxis === axis;
      mat.color.setHex(aceso
        ? (RESIZE_ARROW_AXIS_COLOR[arrow.userData.resizeAxis] || RESIZE_ARROW_COLOR)
        : RESIZE_ARROW_COLOR);
    });
  }

  // ---------- Prévia de onde o móvel vai cair ----------
  // Pedido do usuário (2026-08-08, iPad): "mostrar a area vermelha onde estiver
  // arrastando quando chegar no ambiente, mostrando onde vai ficar o movel
  // apos soltar o clique". Vale principalmente pro arraste vindo da
  // BIBLIOTECA: ali o módulo ainda não existe na cena, então não há nada
  // vermelho pra acompanhar o dedo — o cliente arrastava às cegas e só
  // descobria onde caiu depois de soltar.
  //
  // Desenha uma caixa de arestas (EdgesGeometry) do tamanho REAL do módulo,
  // mais um retângulo achatado no chão logo abaixo dela (a "sombra"/pegada,
  // que é o que dá a leitura de posição no piso — só a caixa flutuando é
  // ambígua em perspectiva). spec = { width_m, height_m, depth_m, position:
  // {x,y,z} (centro em X/Z, BASE em Y), rotationY }; null apaga.
  let dropPreviewGroup = null;
  const DROP_PREVIEW_COLOR = 0xd8442f;
  function setDropPreview(spec) {
    if (!scene) return;
    if (dropPreviewGroup) {
      scene.remove(dropPreviewGroup);
      disposeObject3D(dropPreviewGroup);
      dropPreviewGroup = null;
    }
    if (!spec) return;
    const w = Math.max(Number(spec.width_m) || 0.01, 0.01);
    const h = Math.max(Number(spec.height_m) || 0.01, 0.01);
    const d = Math.max(Number(spec.depth_m) || 0.01, 0.01);
    const group = new THREE.Group();
    group.name = 'ar-export-exclude';
    // depthTest:false — é indicador de UI, tem que aparecer por cima do móvel
    // que estiver na frente, senão some justamente quando mais importa (o
    // cliente arrastando pra um lugar já ocupado).
    const mat = new THREE.LineBasicMaterial({ color: DROP_PREVIEW_COLOR, depthTest: false });
    const box = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), mat
    );
    box.position.y = h / 2;
    group.add(box);
    // Pegada no chão (y≈0), relativa à BASE do módulo.
    const foot = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, d)),
      new THREE.LineBasicMaterial({ color: DROP_PREVIEW_COLOR, depthTest: false })
    );
    foot.rotation.x = -Math.PI / 2;
    foot.position.y = -(Number(spec.position.y) || 0) + 0.002;
    group.add(foot);

    group.traverse((o) => { o.renderOrder = 997; });
    group.rotation.y = Number(spec.rotationY) || 0;
    group.position.set(spec.position.x, Number(spec.position.y) || 0, spec.position.z);
    dropPreviewGroup = group;
    scene.add(group);
  }

  // Qual seta de redimensionamento está embaixo do ponteiro (ou null).
  // Raycast SÓ no grupo das setas — elas ficam por cima de tudo, então
  // precisam ser testadas ANTES de pickAssemblyAt no pointerdown (ver
  // attachProject3DEditDrag em portal.js).
  function pickResizeArrowAt(clientX, clientY) {
    if (!resizeArrowGroup || !renderer || !camera || !_raycaster) return null;
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const hits = _raycaster.intersectObject(resizeArrowGroup, true);
    if (!hits.length) return null;
    let obj = hits[0].object;
    while (obj) {
      if (obj.userData && obj.userData.resizeAxis) return { axis: obj.userData.resizeAxis };
      obj = obj.parent;
    }
    return null;
  }

  // ---------- PEÇA SELECIONADA (duplo clique na peça, 2026-10-02) ----------
  // Matt: "dar dois cliques rápidos em qualquer peça do ambiente, tipo uma
  // porta, e poder deletar ou esticar, mover". portal.js decide o que fazer;
  // aqui só: achar a peça sob o ponteiro, medir a peça no referencial do
  // MÓDULO (eixos do grupo do slot = W/H/D) e desenhar o contorno dela.
  function pieceObjectsOf(group, pieceId) {
    const out = [];
    if (!group || pieceId == null) return out;
    group.traverse((o) => { if (o.userData && o.userData.pieceId === pieceId) out.push(o); });
    // só os de cima (um objeto marcado dentro de outro marcado com o mesmo id)
    return out.filter((o) => { let p = o.parent; while (p && p !== group) { if (out.includes(p)) return false; p = p.parent; } return true; });
  }
  function pickPieceAt(clientX, clientY, slotId) {
    if (!renderer || !camera || !_raycaster) return null;
    const group = findGroupBySlotId(slotId);
    if (!group) return null;
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const hits = _raycaster.intersectObject(group, true).filter((h) => {
      const o = h.object;
      if (!o || (o.userData && o.userData.isHitboxProxy)) return false;
      if (o.material && (o.material.visible === false)) return false;
      return isEffectivelyVisible(o); // camada oculta (pai escondido) também não conta
    });
    // Só PORTA/FRENTE (userData.isFrontPiece, ver viewer3d.js
    // tagPieceUserData). Sobe a árvore até a porta: clicar no vidro ou no
    // perfil de uma porta-modelo pega a PORTA inteira, nunca a peça de
    // dentro; peça de caixa (lateral, base, prateleira...) não é pega.
    // Só o 1º hit conta — a porta que está NA FRENTE do que foi clicado.
    for (let i = 0; i < hits.length; i++) {
      let o = hits[i].object;
      while (o && o !== group) {
        if (o.userData && o.userData.pieceId != null && o.userData.isFrontPiece) {
          return { pieceId: o.userData.pieceId, reference: (o.userData.pieceInfo && o.userData.pieceInfo.reference) || null,
            info: o.userData.pieceInfo || null };
        }
        o = o.parent;
      }
      // 1º hit não é porta (bateu numa lateral/prateleira na frente): nada
      // INTERNOS (14/12, Matt: "quero dar 2 cliques nos internos pra poder
      // mudar os tamanhos deles"): a
      // peça de dentro que está na frente (prateleira, divisória, gaveta
      // interna...) é selecionada. Peça de catálogo com N cópias do mesmo id
      // mexe nas N juntas (mesma limitação de sempre do ajuste de peça).
      if (i === 0) {
        {   // liberado pra todos (14/12, Matt: "pode liberar pra todos")
          let q = hits[0].object;
          while (q && q !== group) {
            if (q.userData && q.userData.pieceId != null && !q.userData.isDecorPiece) {
              return { pieceId: q.userData.pieceId, reference: (q.userData.pieceInfo && q.userData.pieceInfo.reference) || null,
                info: q.userData.pieceInfo || null };
            }
            q = q.parent;
          }
        }
        return null;
      }
    }
    return null;
  }
  // QUALQUER peça (não só porta) no ponto clicado — 29/11, janela "Peças do
  // móvel": clicar no desenho explodido acende a linha da peça na lista.
  // Devolve o pieceId do 1º objeto atingido que tenha pieceId (subindo a
  // árvore), ignorando caixa de clique e o que está escondido.
  function pickAnyPieceAt(clientX, clientY) {
    if (!renderer || !camera || !_raycaster || !scene) return null;
    _raycaster.setFromCamera(ndcFromClient(clientX, clientY), camera);
    const hits = _raycaster.intersectObjects(scene.children, true).filter((h) => {
      const o = h.object;
      if (!o || !o.isMesh || (o.userData && o.userData.isHitboxProxy)) return false;
      if (o.material && (o.material.visible === false)) return false;
      return isEffectivelyVisible(o);
    });
    for (let i = 0; i < hits.length; i++) {
      let o = hits[i].object;
      while (o) {
        if (o.userData && o.userData.pieceId != null) return { pieceId: o.userData.pieceId };
        o = o.parent;
      }
    }
    return null;
  }
  // Medidas da peça como estão na cena AGORA (pieceInfo de viewer3d.js
  // tagPieceUserData, já com esticar/ajuste aplicado). null quando a peça
  // não está na cena OU quando o mesmo id tem várias cópias (aí quem chamou
  // usa a medida guardada no clique — ver selectProjectPiece).
  function getPieceInfo(slotId, pieceId) {
    const objs = pieceObjectsOf(findGroupBySlotId(slotId), pieceId).filter((o) => o.userData && o.userData.pieceInfo);
    return objs.length === 1 ? objs[0].userData.pieceInfo : null;
  }
  // Caixa da peça nos eixos do MÓDULO: { center, axes:{x,y,z}, half:{x,y,z} }
  // (metros, mundo). null se a peça não está na cena.
  function getPieceFrame(slotId, pieceId) {
    const group = findGroupBySlotId(slotId);
    const objs = pieceObjectsOf(group, pieceId);
    if (!objs.length) return null;
    group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert ? new THREE.Matrix4().copy(group.matrixWorld).invert()
      : new THREE.Matrix4().getInverse(group.matrixWorld);
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    objs.forEach((root) => root.traverse((o) => {
      if (!o.isMesh || !o.geometry || o.visible === false) return;
      if (o.material && o.material.visible === false) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      m.multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(m);
        box.expandByPoint(v);
      }
    }));
    if (box.isEmpty()) return null;
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const cw = c.clone().applyMatrix4(group.matrixWorld);
    const ex = new THREE.Vector3(), ey = new THREE.Vector3(), ez = new THREE.Vector3();
    group.matrixWorld.extractBasis(ex, ey, ez);
    ex.normalize(); ey.normalize(); ez.normalize();
    const o3 = (q) => ({ x: q.x, y: q.y, z: q.z });
    return { center: o3(cw), axes: { x: o3(ex), y: o3(ey), z: o3(ez) }, half: { x: size.x / 2, y: size.y / 2, z: size.z / 2 } };
  }
  let pieceOutlineObj = null;
  function setPieceOutline(frame) {
    if (!scene) return;
    if (pieceOutlineObj) { scene.remove(pieceOutlineObj); disposeObject3D(pieceOutlineObj); pieceOutlineObj = null; }
    if (!frame) return;
    const g = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(frame.half.x * 2 + 0.004, frame.half.y * 2 + 0.004, frame.half.z * 2 + 0.004)),
      new THREE.LineBasicMaterial({ color: 0x2f6fd8, depthTest: false })
    );
    g.name = 'ar-export-exclude';
    g.renderOrder = 997;
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(frame.axes.x.x, frame.axes.x.y, frame.axes.x.z),
      new THREE.Vector3(frame.axes.y.x, frame.axes.y.y, frame.axes.y.z),
      new THREE.Vector3(frame.axes.z.x, frame.axes.z.y, frame.axes.z.z));
    g.quaternion.setFromRotationMatrix(basis);
    g.position.set(frame.center.x, frame.center.y, frame.center.z);
    pieceOutlineObj = g;
    scene.add(g);
  }

  // Devolve a THREE.Scene bruta desta instância — teste de exportação AR
  // (2026-08-01, "colocar o móvel no ambiente real"): generateArGlbForProject
  // (portal.js) usa isto pra rodar o THREE.GLTFExporter em cima da MESMA
  // cena já montada (nenhuma peça/posição/cor duplicada), igual snapshot()
  // já faz pra imagem PNG. Só leitura — quem chamar não deve mutar a cena.
  function getScene() {
    return scene;
  }

  // Órbita LIVRE (2026-09-30, janela do LED: "preciso mais ângulo pra ver de
  // baixo, a câmera para"). O teto de ~90° (maxPolarAngle, ver init) é do
  // AMBIENTE — lá olhar de baixo do piso não faz sentido. Numa instância que
  // mostra UM móvel solto (LED, peças do móvel) dá pra girar por baixo.
  function setOrbitFree(livre) {
    if (!controls) return;
    controls.maxPolarAngle = livre ? Math.PI : POLAR_MAX;
    controls.minPolarAngle = 0;
  }

  // Estado atual da câmera (posição + alvo + fov/aspect) em JSON puro —
  // Foto realista (js/photoreal.js, 2026-08-03): o path tracer roda numa
  // cena PRÓPRIA em three moderno (r181), então não dá pra passar o objeto
  // THREE.Camera direto (instâncias de versões diferentes); números crus
  // funcionam porque o MUNDO é o mesmo (mesma geometria de parede/módulo em
  // metros). Inclui qualquer orbit/zoom manual que o usuário fez (pedido:
  // "a foto deve pegar a camera do posicionamento do 3d").
  function getCameraState() {
    if (!camera) return null;
    const t = (controls && controls.target) ? controls.target : lastFitTarget;
    if (!t) return null;
    const state = {
      position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      target: { x: t.x, y: t.y, z: t.z },
      fov: camera.fov || 35,
      aspect: camera.aspect || (4 / 3),
      // Ver lastUserCameraTouchAt — 0 quando esta câmera nunca recebeu um
      // gesto manual do usuário nesta sessão (só enquadramento automático).
      touchedAt: lastUserCameraTouchAt
    };
    // ORTOGRÁFICA/Paralela (2026-08-26, Matt: "a foto realista gerada no
    // portal, nao esta respeitando a posicao escolhida da camera... ela
    // sempre traz so uma posicao fixa"). Em modo Paralelo (setCameraProjection,
    // a projeção que a marcenaria usa pra conferir alinhamento) o zoom NÃO
    // aproxima a câmera do alvo — quem muda é o FRUSTUM (camera.zoom, ver
    // zoomTowardClient: "ortográfica não tem 'chegar perto'... quem dá zoom é
    // o frustum"). position/target quase não se mexem nesse zoom (só a
    // correção pra manter o ponto sob o cursor parado) — sem avisar disso,
    // quem chama getCameraState (Foto realista) descartava o zoom de
    // verdade que o usuário deu e sempre montava a foto a partir de uma
    // posição perto do enquadramento automático inicial, não importa o
    // quanto o usuário tivesse se aproximado em Paralelo. orthoHeight = altura
    // visível em METROS de mundo (top-bottom já vêm em unidades de mundo,
    // zoom é o fator de aproximação) — o suficiente pra quem monta a câmera
    // do outro lado (photoreal.js) reconstruir o mesmo enquadramento.
    if (camera.isOrthographicCamera) {
      state.isOrthographic = true;
      state.orthoHeight = (camera.top - camera.bottom) / (camera.zoom || 1);
    }
    return state;
  }

  return {
    init, available, render, renderFreeform, renderFreeformWalls, snapshot, canvasAspectRatio,
    getCameraState,
    setOrbitFree,
    // Estado próprio de porta/gaveta da composição — ver comentário de
    // currentOpenables/doorsOpen acima. portal.js relê areDoorsOpen()/
    // areDrawersOpen() antes de reconstruir cada assembly (generateComposition3D),
    // pra um módulo novo/recolorido nascer já no estado atual em vez de
    // sempre fechado.
    toggleDoors, toggleDrawers, areDoorsOpen, areDrawersOpen, countOpenables, pickInnerAssemblyAt, pickInnerVisibleAt,
    // Organizadores de gaveta (06/12, só leitura): as gavetas que a cena montou
    // (peças que deslizam), com o grupo 3D de cada uma — ver portal-73-organizadores.js.
    listDrawerGroups: () => currentOpenables.filter((op) => op.kind === 'slide' && op.group && !op.ferragem).map((op) => ({ slotId: op.slotId, group: op.group })),
    // Junção automática de rodapé entre módulos adjacentes (migration 137) —
    // override de sessão do botão "Encaixe" (ver portal-08-projetos-
    // paredes.js). Estado PRÓPRIO desta instância, mesma convenção de
    // doorsOpen/drawersOpen acima.
    toggleAutoJoinBaseboards, areBaseboardsAutoJoined, getBaseboardJoins,
    // Interatividade (ver bloco de comentário grande acima) — só usado pela
    // instância ViewerProjectEdit (portal.js); Composição/ViewerProject
    // (preview) nunca chamam nenhum destes.
    setControlsEnabled, getDomElement, navPanBy, navRotateBy, setMouseNav, setFloorTexture, getFloorTexture, setArchitectureBuilder, pickArchitectureAt, pickBancadaAt, pickAssemblyAt, pickModuleFaceAt, intersectPlaneAtClient, pickSurfacePointAt,
    setHoverHighlight, updateHoverHighlight, findGroupBySlotId, setMultiHighlight, updateMultiHighlight, pickMultiHighlightAt,
    // Ambiente sólido + câmera dirigida (2026-08-08) — ver comentários de
    // pickRoomSurfaceAt / frameDirection / setResizeArrows.
    pickRoomSurfaceAt, frameDirection, setResizeArrows, pickResizeArrowAt,
    setDropPreview,
    // 3ª rodada (2026-08-08) — ver pickAssemblyAtSticky (seleção que não pula
    // pro vizinho no dedo) e worldToClient (botões DOM sobre o módulo).
    // Projeção da câmera (2026-08-13): 'paralela' (ortográfica) x 'perspectiva'.
    setCameraProjection, getCameraProjection,
    // Abertura da câmera (2026-11-17)
    setCameraFov, getCameraFov,
    // Modo apresentação (2026-10-25) — sombras, luz de ambiente, sem contorno.
    setPresentationMode, isPresentationMode,
    // Versão estúdio (2026-12-04, teste só admin) — ver bloco VERSÃO ESTÚDIO.
    setStudioMode, isStudioMode, setStudioLed, isStudioLed, setStudioNova, isStudioNova, setStudioTeto, isStudioTeto, studioNovaInfo,
    // Filme do projeto (26/12, portal-84)
    filmePronto, filmeComeca, filmeQuadro, filmeFim, filmeAberturas, filmeLivre, filmeLeds,
    // Rebaixar paredes que ficam na frente da vista (2026-10-22)
    setWallCutaway, isWallCutaway, setWallsLowered, getWallsLowered,
    pickAssemblyAtSticky, worldToClient, zoomByStep, highlightResizeArrow,
    // Cotas só do selecionado (2026-10-14) — ver refreshDimensionLines.
    refreshDimensionLines,
    // Peça selecionada por duplo clique (2026-10-02)
    pickPieceAt, pickAnyPieceAt, getPieceFrame, setPieceOutline, getPieceInfo, getMultiHighlightSizeMm,
    // Diagnóstico (ver debugScreenRects) — chamável pelo console via
    // window.__legnoViewerEdit.debugScreenRects().
    debugScreenRects,
    // Retângulo do piso desenhado (ver lastFloorRectM) — quem trava a ilha
    // dentro do ambiente usa este, não uma estimativa própria.
    getFloorRectM: function () { return lastFloorRectM ? Object.assign({}, lastFloorRectM) : null; },
    // Girar em torno do módulo selecionado (2026-08-12) — ver centerOrbitOn.
    centerOrbitOn, centerOrbitOnGroup, frameGroupFront,
    // Teste AR (2026-08-01) — ver comentário de getScene acima.
    getScene
  };
}

// ViewerComposition continua sendo a MESMA instância global de sempre
// (Composição) — createInstance (novo, aditivo) deixa portal.js criar uma
// instância TOTALMENTE separada (renderer/scene/estado de portas próprios)
// pra qualquer outro canvas 3D independente, ex. ViewerProject na aba
// Projetos (ver renderFreeform acima).
const ViewerComposition = createViewerComposition3D();
ViewerComposition.createInstance = createViewerComposition3D;
// fim de viewer3d_composition.js
