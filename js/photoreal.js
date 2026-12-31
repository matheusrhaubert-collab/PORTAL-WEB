// =====================================================================
// PHOTOREAL — "Foto realista" do projeto (aba Projetos), 2026-08-03.
//
// Path tracer (three-gpu-pathtracer) rodando numa cena PRÓPRIA em
// three@0.181 (bundle local js/vendor/render-fiel-bundle.js, IIFE global
// RenderFielLibs) — NÃO reaproveita nenhum objeto do viewer atual
// (viewer3d.js roda em r128, versões incompatíveis pra misturar cena).
// A geometria é reconstruída aqui a partir das MESMAS peças resolvidas
// (resolvePiecesForViewer em portal.js) — porta "Lite" de placePieceInBox/
// buildModuleAssembly, idêntica à validada no teste solto
// teste-render-fiel-geometria-real.html (aprovado pelo usuário 2026-08-03).
//
// Decisões de performance (conversa 2026-08-03, "sem travar internet nem
// demorar muito"):
// - O bundle de ~925KB só é baixado no PRIMEIRO clique no botão (lazy,
//   injeção de <script>), nunca no carregamento normal do portal.
// - Renderer/pathTracer são singletons — a compilação de shader (que
//   congela a página por alguns segundos, inevitável e avisada na tela)
//   acontece 1x por sessão; renders seguintes só reconstroem o BVH.
// - Render progressivo com alvo de amostras + botão de parar — a imagem
//   aparece na hora e vai limpando ruído; dá pra baixar a qualquer momento.
//
// API: Photoreal.open(sceneData)
//   sceneData = {
//     walls: [{ role, wallIndex, widthM, originX, originZ, alongDirX,
//               alongDirZ, intoDirX, intoDirZ, rotationY,
//               modules: [{ id, width_mm, height_mm, depth_mm, x_mm,
//                           z_order, floor_height_mm, parts }] }],
//     floors: [{ id, width_mm, height_mm, depth_mm, floor_x_mm, floor_z_mm,
//                floor_rotation_deg, floor_height_mm, fineOffsetYMm,
//                fineRotXDeg, fineRotZDeg, parts }], // módulos ILHA, NOVO 02/09
//     room: { ceiling_m, baseboard_h_m }
//   }
//   `parts` = saída crua de resolvePiecesForViewer (portal.js).
// =====================================================================
const Photoreal = (() => {
  const BUNDLE_URL = 'js/vendor/render-fiel-bundle.js?v=20260803a';
  const TARGET_SAMPLES = 250;      // suficiente pra fundo claro/móvel — segundos numa GPU comum
  const BASEBOARD_DEPTH_M = 0.019; // mesmos valores do viewer3d_composition.js
  const FREEFORM_DEPTH_STEP_M = 0.06;
  const WALL_THICK_M = 0.05;
  const PHOTO_ASPECT = 4 / 3; // formato travado da foto (ver comentário em open()); reaproveitado no reset automático

  let T = null; // RenderFielLibs.THREE (preenchido no 1º open)
  let renderer = null, pathTracer = null, envTexture = null;
  let scene = null, camera = null;
  let loopActive = false, samplesDone = 0;
  let barWrapEl = null, barEl = null, barLabelEl = null;
  let modalEl = null, canvasWrapEl = null, statusEl = null, saveStatusEl = null, dlBtn = null, stopBtn = null, saveBtn = null;
  // onSaveCallback (2026-08-03, ATUALIZADO 2026-08-03 pra salvamento
  // AUTOMÁTICO — pedido do usuário: "quando gero uma foto realista quero
  // que ela fique carregada no projeto salvo. automaticamente ela salva...
  // pode salvar mais de uma versao, porque podem ter mais angulos"):
  // função async(dataUrl) fornecida pelo portal.js em sceneData.onSave —
  // grava a foto como uma NOVA versão no projeto (project_photoreal_photos,
  // migration 077) + atualiza user_projects.ai_preview_url pra apontar pra
  // ela (continua sendo a base fixa da IA; ver comentário grande em
  // portal.js/savePhotorealRenderToProject). photoreal.js não sabe nada de
  // Supabase/projeto, só chama o callback quando o render termina/é
  // parado e mostra o resultado. savedForThisRender trava em UM salvamento
  // por render (não duplica se o loop chamar de novo); lastRenderDataUrl
  // guarda o PNG pro botão de retry reaparecer só se o salvamento falhar.
  let onSaveCallback = null;
  let savedForThisRender = false;
  let lastRenderDataUrl = null;
  // hardResetTried (2026-08-03, pedido do usuário: "antes de gerar as
  // camadas, ele esta trancando ai saio e entro denovo ai ele gera") — ver
  // disposeRenderer/createFreshRenderer/runPathTracerAttempt mais abaixo:
  // trava a 1 tentativa de reset automático por open(), pra nunca entrar
  // num loop reiniciando pra sempre se a GPU realmente não conseguir
  // compilar de jeito nenhum.
  let hardResetTried = false;

  // ---------- carregamento lazy do bundle (1x por sessão) ----------
  function ensureBundle() {
    return new Promise((resolve, reject) => {
      if (typeof RenderFielLibs !== 'undefined') { resolve(); return; }
      const s = document.createElement('script');
      s.src = BUNDLE_URL;
      s.onload = () => (typeof RenderFielLibs !== 'undefined')
        ? resolve()
        : reject(new Error('bundle carregou mas RenderFielLibs não existe'));
      s.onerror = () => reject(new Error('falha baixando ' + BUNDLE_URL));
      document.head.appendChild(s);
    });
  }

  // ---------- geometria "Lite" (porta fiel do teste aprovado) ----------
  // Diferença única pro teste: NUNCA cria LineSegments de aresta (path
  // tracer não processa linha; e aqui não existe painel raster).
  function splitThickness(w, h, d, positioning) {
    if (positioning === 'horizontal') return { thickness: h, faceA: w, faceB: d };
    if (positioning === 'vertical') return { thickness: w, faceA: h, faceB: d };
    if (positioning === 'vertical_no_plano' || positioning === 'horizontal_no_plano') return { thickness: d, faceA: w, faceB: h };
    const dims = [w, h, d];
    const minIdx = dims.indexOf(Math.min(w, h, d));
    const thickness = dims[minIdx];
    const rest = dims.filter((_, i) => i !== minIdx);
    return { thickness, faceA: rest[0], faceB: rest[1] };
  }
  function resolveThickness(part) {
    if (!part) return 0;
    const w = Math.max((part.width_mm || 0) / 1000, 0.002), h = Math.max((part.height_mm || 0) / 1000, 0.002), d = Math.max((part.depth_mm || 0) / 1000, 0.002);
    return splitThickness(w, h, d, part.positioning).thickness;
  }
  // ---------- texturas (2026-08-03, "as texturas nao estao puxando") ----------
  // Mesmo esquema do viewer3d.js (loadTexture/makeMaterial/resolveRotateTexture):
  // color.texture_url vira map sRGB, com giro de 90° pra face horizontal
  // (topo/base/prateleira — senão o veio sai deitado). Diferença necessária:
  // o path tracer "empacota" as texturas no setScene — imagem ainda não
  // decodificada = peça cinza — então open() ESPERA os loads (pendingTextures,
  // com timeout) antes do setScene. Cache persiste entre fotos da sessão.
  let textureCache = {};
  let pendingTextures = [];
  let textureLoader = null;
  // ESCALA FÍSICA (2026-08-12) — mesma regra do viewer3d.js: a imagem vale um
  // pedaço FIXO de chapa (TEXTURE_TILE_MM) e o repeat sai do tamanho real da
  // face, senão a textura estica/encolhe conforme o tamanho da peça. Aqui o
  // material é UM só pros 6 lados (o path tracer não monta material por face),
  // então o repeat sai da face grande — as bordas herdam essa escala.
  // Duplicado de propósito (photoreal.js não depende do viewer3d.js): se mudar
  // o padrão aqui, mude no js/viewer3d.js também. O override de console
  // (window.LEGNO_TEXTURE_TILE_MM) já vale pros dois.
  const TEXTURE_TILE_MM = 1000;
  function textureTileMm() {
    const v = Number(typeof window !== 'undefined' ? window.LEGNO_TEXTURE_TILE_MM : 0);
    return v > 0 ? v : TEXTURE_TILE_MM;
  }
  function quantizaRepeat(mm) {
    if (!(mm > 0)) return 1;
    const r = mm / textureTileMm();
    const passo = r < 0.5 ? 200 : 20;   // passo fino embaixo de 0.5 (fita de 18mm)
    return Math.max(0.005, Math.min(64, Math.round(r * passo) / passo));
  }
  // Face grande (mm) de uma caixa criada por makeBox. Mesma dedução do
  // viewer3d.js (dimensoesDaFaceMm): U/V vêm do EIXO da espessura, não do
  // tamanho — ordenar por tamanho erra em porta 600×2000, onde U é o menor.
  function faceMmDaGeometria(geometry) {
    const d = geometry && geometry.userData && geometry.userData.dimsMm;
    if (!d) return null;
    if (d.d <= d.w && d.d <= d.h) return { u: d.w, v: d.h };   // espessura em Z
    if (d.w <= d.h && d.w <= d.d) return { u: d.d, v: d.h };   // espessura em X
    return { u: d.w, v: d.d };                                  // espessura em Y
  }
  function loadTexture(url, rotateMode) {
    if (!url) return null;
    const rotateSuffix = rotateMode === true ? '|rot90' : rotateMode === 'right' ? '|rot90r' : '';
    // 2026-08-27 — mesmo fix do js/viewer3d.js (ver o comentário grande de
    // lá): a chave de cache não inclui mais o repeat físico (repU/repV) —
    // agora é só (url, giro), no máximo 3 texturas por cor/acabamento. O
    // "tamanho físico" que antes ia em tex.repeat passa a ser pré-escalado
    // DIRETO no UV da geometria (ver scaleBoxUV, chamada em emitInto), antes
    // desta função ser chamada.
    const cacheKey = url + rotateSuffix;
    if (textureCache[cacheKey]) return textureCache[cacheKey];
    if (!textureLoader) { textureLoader = new T.TextureLoader(); textureLoader.setCrossOrigin('anonymous'); }
    let resolveLoaded;
    pendingTextures.push(new Promise((resolve) => { resolveLoaded = resolve; }));
    const tex = textureLoader.load(url, (t) => { proporcaoDaChapa(t); resolveLoaded(true); }, undefined, () => resolveLoaded(false));
    if ('colorSpace' in tex) tex.colorSpace = T.SRGBColorSpace;
    if (rotateMode === true) { tex.center.set(0.5, 0.5); tex.rotation = Math.PI / 2; }
    else if (rotateMode === 'right') { tex.center.set(0.5, 0.5); tex.rotation = -Math.PI / 2; }
    // Repeat fica em (1,1) sempre — o repeat físico agora é pré-escalado no
    // UV da geometria (ver comentário grande acima). Ainda precisa de
    // RepeatWrapping: o UV pré-escalado passa de 1 quando a peça é maior
    // que 1 tile.
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    textureCache[cacheKey] = tex;
    return tex;
  }
  function resolveRotateTexture(positioning, fallback) {
    if (positioning === 'horizontal_no_plano') return 'right';
    if (positioning === 'horizontal') return true;
    if (positioning === 'vertical' || positioning === 'vertical_no_plano') return false;
    return fallback;
  }
  // Sentido do veio — cópia fiel de resolveGrainRotate (js/viewer3d.js), pra
  // foto realista e visualizador nunca discordarem. QUALQUER mudança aqui tem
  // que sair igual nos dois arquivos.
  // 2026-08-16 — SÓ O FUNDO deita pelo lado longo.
  // Matt, olhando um módulo baixo: "as laterais estão invertindo no desenho
  // quando ficam muito baixas [...] isso deve acontecer na máquina, mas não no
  // projeto, a laminação e principalmente o veio da peça não pode mudar na
  // lateral (só muda no fundo por uma questão de chapa)".
  //
  // Uma lateral de 300 de altura por 600 de profundidade caía em `uM >= vM` e
  // saía com o veio deitado — o desenho contradizia a peça. A troca
  // comprimento/largura é assunto da MÁQUINA (LayoutEngine.validar continua
  // gravando p.veio pelo lado longo, e o plano de corte/.ban seguem iguais);
  // o projeto tem que mostrar a peça como ela é.
  //
  // O fundo é a única exceção, e por um motivo físico: ele deita pra caber na
  // chapa ("quando o lado maior for largura o fundo deve ter a textura
  // deitada"), e é essa regra que limita o móvel.
  //
  // CUIDADO: isto REVERTE, de propósito, a parte de rodapé/travessa do pedido
  // de 2026-08-12 ("todo rodapé e travessa deve ser deitado") PRA PEÇA 'free'
  // sem veio cadastrado. Se um rodapé voltar a aparecer com o veio em pé
  // DEPOIS de conferir que ele está em PAPEIS_VEIO_PELO_FORMATO, o conserto é
  // no CADASTRO da peça (positioning 'horizontal'), não em reabrir a regra de
  // formato aqui.
  // PAPÉIS EM QUE O FORMATO DECIDE O VEIO LIVRE.
  // 'back'         — o fundo deita pra caber na CHAPA. Limitação física.
  // 'free'/'other' — a peça que não declara orientação nenhuma: travessa (o
  //                  papel 'Travamento' saiu na migration 026) e, desde o
  //                  construtor, a base divisória e a divisória, que nascem
  //                  do LayoutEngine com position_role 'free'.
  //                  Aqui o formato é a ÚNICA informação que existe.
  // 'baseboard'    — rodapé tem PAPEL PRÓPRIO (não é 'free' — ver
  //                  POSITION_ROLE_LABELS em admin.js), e por isso tinha
  //                  ficado de fora desta lista até 2026-08-19: sem
  //                  'baseboard' aqui, resolveGrainRotate caía direto no
  //                  fallback=false que o placePart('baseboard') passa,
  //                  então o veio saía sempre EM PÉ quando a peça não tinha
  //                  `positioning` cadastrado — exatamente a regra de
  //                  2026-08-12 que o comentário acima descreve, só que
  //                  nunca tinha sido aplicada de fato pro papel 'baseboard'.
  //                  Ver memória do projeto "veio no desenho" / rodapé.
  // Todo o resto (left/right/top/bottom/shelf/front/drawer) tem orientação
  // própria e NÃO opina por formato — foi isso que fazia a lateral de um
  // módulo baixo virar sozinha.
  const PAPEIS_VEIO_PELO_FORMATO = { back: 1, free: 1, other: 1, baseboard: 1 };
  // FIX 2026-09-11 — cópia fiel do mesmo fix em js/viewer3d.js (ver o
  // comentário grande lá): Painel/Filler 3/4 soltos com `positioning`
  // cadastrado não podem mais girar a textura sozinhos ao cruzar
  // largura/altura; o fundo ('back') continua 100% pelo formato, sem
  // mudança nenhuma.
  const PAPEIS_POSITIONING_VENCE_FORMATO = { free: 1, other: 1, baseboard: 1 };
  // FIX 2026-09-11 (2ª rodada, mesmo dia) — cópia fiel do mesmo fix em
  // js/viewer3d.js (ver o comentário grande lá): `part.veio` é um campo
  // cadastrado direto no COMPONENTE do catálogo (`components.veio`),
  // separado do `positioning` — quando cadastrado, vencia ANTES de
  // qualquer coisa, então o fix da 1ª rodada só ajudava quando `veio` já
  // estava 'livre'/vazio. Agora `positioning` vence TAMBÉM um `veio`
  // cadastrado, pros 3 papéis abaixo (nunca 'back' — sem mudança no
  // fundo). Seguro pro corte/preço: eles recalculam o veio deles próprios
  // direto do formato (LayoutEngine.validar), nunca leem este `part.veio`.
  // EIXO FINO — 2026-09-22, 3ª RODADA DO MESMO PEDIDO (as duas de 11/09
  // estão no comentário logo acima). Matt, com print de dois painéis lado a
  // lado na mesma ilha — o largo com o veio deitado e o vizinho mais
  // estreito com o veio em pé: "novamente o painel inverteu a textura pra
  // vertical sendo um horizontal, eu solicitei a tempos atras que isso nunca
  // poderia acontecer. se o painel e horizontal independente do seu tamanho
  // ele deve ter a textura horizontal, memsa regra pro vertical pra todos
  // paineis."
  //
  // As duas rodadas de 11/09 só cobriram a peça que TEM `positioning` (ou
  // `veio`) cadastrado. A peça de painel que NÃO DECLARA NADA continuava
  // caindo no `uM >= vM` de PAPEIS_VEIO_PELO_FORMATO — ou seja, ainda virava
  // a textura sozinha ao cruzar largura/altura. É esse último buraco que
  // esta função fecha: sem declaração nenhuma, o veio passa a sair do EIXO DA
  // ESPESSURA (que é fixo no cadastro de todo painel/chapa — 19,5mm — e por
  // isso NÃO muda quando a peça é esticada), nunca mais do lado maior.
  //
  //   espessura na ALTURA       -> peça deitada (prateleira/tampo/painel
  //                                "Horizontal"): veio na LARGURA  -> true
  //   espessura na LARGURA      -> peça em pé de canto (lateral/painel
  //                                "Vertical"): veio na ALTURA     -> false
  //   espessura na PROFUNDIDADE -> peça de frente pro cliente (painel "no
  //                                Plano", rodapé, travessa): nenhum dos dois
  //                                lados é "natural", e o FORMATO está
  //                                proibido de opinar — fica DEITADA sempre.
  //                                É a mesma regra que o Matt já tinha pedido
  //                                pra rodapé/travessa em 2026-08-12, e é o
  //                                que o painel vizinho (mais largo) mostra
  //                                hoje na cena — os dois passam a bater.
  //
  // O FUNDO ('back') NÃO passa por aqui: continua deitando pelo lado longo,
  // por limitação física da chapa, exatamente como ele mandou deixar ("essa
  // funcao funciona so la no fundo dos modulos [...] mas la pode deixar como
  // esta nao mexa. so corriga so paineis").
  //
  // Sem as três medidas na peça (não deveria acontecer, mas o 3D nunca
  // quebra por dado faltando) devolve null e quem chama volta pro
  // comportamento antigo.
  function veioPeloEixoFino(part) {
    const w = Number(part && part.width_mm) || 0;
    const h = Number(part && part.height_mm) || 0;
    const d = Number(part && part.depth_mm) || 0;
    if (!(w > 0) || !(h > 0) || !(d > 0)) return null;
    const fino = Math.min(w, h, d);
    if (h === fino) return true;
    if (w === fino) return false;
    return true;
  }
  // Peça LIVRE com veio de uso (grain_dir): as medidas da FACE GRANDE, na
  // ordem (U, V) do giro do UV da peça livre — deitada (h fina) U=w V=d; de
  // frente (d fina) U=w V=h; de lado (w fina) U=d V=h. 29/11: a prateleira do
  // meio/cabide da asa esquerda do closet canto 90° (papel 'free', deitada)
  // recebia (w, h) e o 'comprimento' saía na largura.
  function faceLivreUV(part, w, h, d) {
    if (!(part && (part.grain_dir === 'comprimento' || part.grain_dir === 'largura'))) return [w, h];
    const fino = Math.min(w, h, d);
    if (h === fino) return [w, d];
    if (w === fino) return [d, h];
    return [w, h];
  }
  function resolveGrainRotate(part, uM, vM, fallback) {
    // `veio_declarado` (gravado por LayoutEngine.validar, ver
    // js/layout-engine.js) é o veio COMO ESTÁ NO CADASTRO, guardado antes de
    // `p.veio` ser sobrescrito pelo veio da MÁQUINA (lado longo manda quando
    // o cadastro diz 'livre'). O desenho tem que ler o cadastro: sem isso a
    // regra da chapa volta pela porta dos fundos e a peça gira a textura
    // sozinha ao ser redimensionada — o mesmo sintoma, por outro caminho.
    // Quem não passa pelo validar (o portal inteiro) não tem o campo e lê
    // `part.veio` de sempre.
    // Veio forçado por módulo (15/11, Pricing.applyVeioFrentes) vence tudo.
    if (part && part.veio_forcado === 'horizontal') return true;
    if (part && part.veio_forcado === 'vertical') return false;
    // Veio de uso da linha do módulo (grain_dir, 29/11 — closet canto 90°):
    // 'comprimento' = veio no lado maior da face, 'largura' = no menor.
    // Mesma regra de Pricing.grainAxisForPiece (corte) e do .ban.
    if (part && part.grain_dir === 'comprimento') return uM >= vM;
    if (part && part.grain_dir === 'largura') return uM < vM;
    const veio = part && (part.veio_declarado != null ? part.veio_declarado : part.veio);
    const papel = (part && part.position_role) || 'other';
    // DIAGNÓSTICO — cópia fiel do de viewer3d.js (window.__legnoDebugVeio).
    if (typeof window !== 'undefined' && window.__legnoDebugVeio) {
      console.log('[legno veio] ' + JSON.stringify({
        peca: (part && (part.reference || part.label)) || '?',
        papel, veio: veio || null, positioning: (part && part.positioning) || null,
        veio_declarado: (part && part.veio_declarado) || null,
        eixoFino: veioPeloEixoFino(part),
        mm: part ? [part.width_mm, part.height_mm, part.depth_mm] : null,
        uM: Number(uM).toFixed(3), vM: Number(vM).toFixed(3)
      }));
    }
    if (PAPEIS_POSITIONING_VENCE_FORMATO[papel] && part && part.positioning) {
      return resolveRotateTexture(part.positioning, fallback);
    }
    if (veio === 'horizontal') return true;
    if (veio === 'vertical') return false;
    const semVeioCadastrado = !veio || veio === 'livre';
    // FUNDO — Única peça que ainda deita pelo LADO LONGO (limitação física
    // da chapa, pedido explícito do Matt pra não mexer).
    if (papel === 'back' && semVeioCadastrado) return uM >= vM;
    // TODO O RESTO que decide sozinho (free/other/baseboard — e portanto
    // todo painel solto): NUNCA MAIS pelo tamanho, ver veioPeloEixoFino.
    if (PAPEIS_VEIO_PELO_FORMATO[papel] && semVeioCadastrado) {
      const porEixoFino = veioPeloEixoFino(part);
      return porEixoFino === null ? (uM >= vM) : porEixoFino;
    }
    return resolveRotateTexture(part && part.positioning, fallback);
  }
  function makeMaterial(color, rotateTexture) {
    // Porta de vidro (migration 187, colors.render_kind) — mesma regra do
    // viewer3d.js: vidro de verdade (transmissão) tingido e alumínio metálico.
    // VIDRO (27/11, 2ª rodada — Matt: "ainda deixa o vidro em preto... trocar
    // pra transparente, deixa entrar luz pra dentro do móvel através do vidro").
    // Transmissão/refração (MeshPhysical) saía preta no path tracer mesmo com
    // ior 1. Agora é o MESMO jeito da vista 3D (viewer3d.materialVidroOuMetal):
    // transparência por opacidade — o raio atravessa direto, a luz do ambiente
    // entra no móvel e o interior aparece; um pouco de opacidade e brilho dão o
    // reflexo e o tom do vidro (incolor/bronze/fumê pela cor).
    const ehVidro = color && (color.render_kind === 'vidro'
      || /\b(vidro|glass)\b/i.test(String(color.name || color.nome || color.code || '')));
    if (ehVidro) {
      const hex = String(color.swatch_hex || '#d6e6e3').toLowerCase();
      const escuro = /^#?(5f6466|8f7258)$/.test(hex.replace('#', '#'));  // fumê / bronze: um pouco mais de corpo
      return new T.MeshStandardMaterial({
        color: hex, roughness: 0.04, metalness: 0,
        transparent: true, opacity: escuro ? 0.32 : 0.14, depthWrite: false, side: T.DoubleSide
      });
    }
    if (color && color.render_kind === 'espelho') {
      return new T.MeshStandardMaterial({ color: '#e4eaec', roughness: 0.02, metalness: 1 });
    }
    if (color && color.render_kind === 'metal') {
      return new T.MeshStandardMaterial({ color: color.swatch_hex || '#b8b29c', roughness: 0.3, metalness: 0.85 });
    }
    const textureUrl = color && color.texture_url;
    const tex = textureUrl ? loadTexture(textureUrl, rotateTexture) : null;
    if (tex) return new T.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.05 });
    const hex = (color && color.swatch_hex) || '#cccccc';
    return new T.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0.05 });
  }
  // Pré-escala o UV de TODA a geometria (aqui é sempre 1 material só pros 6
  // lados, ver comentário de TEXTURE_TILE_MM acima) pelo tamanho físico da
  // peça — mesmo mecanismo e mesma prova do js/viewer3d.js (scaleFaceUV, ver
  // o comentário grande de lá sobre o pivô mudar com rotateTexture),
  // simplificado aqui porque não existe divisão por face (sempre os 6 lados
  // juntos, o path tracer não monta material por face/receita de fita).
  function scaleBoxUV(geometry, repU, repV, rotateTexture) {
    if (repU === 1 && repV === 1) return;
    const uvAttr = geometry.attributes && geometry.attributes.uv;
    if (!uvAttr) return;
    const girou = rotateTexture === true || rotateTexture === 'right';
    for (let i = 0; i < uvAttr.count; i++) {
      const u = uvAttr.getX(i), v = uvAttr.getY(i);
      if (girou) {
        uvAttr.setXY(i, 0.5 + (u - 0.5) * repU, 0.5 + (v - 0.5) * repV);
      } else {
        uvAttr.setXY(i, u * repU, v * repV);
      }
    }
    uvAttr.needsUpdate = true;
  }
  // INÍCIO DO VEIO POR PEÇA (2026-12-31, Matt: "deixa a textura sempre começando
  // no mesmo ponto, aí fica bem repetitiva", gêmeo do viewer3d.js): cada peça pega OUTRO pedaço da chapa.
  // Mesma medida repetida = próximo pedaço; a contagem zera entre uma montagem e
  // outra (300 ms), então o desenho não pula ao remontar a cena inteira.
  let veioVistos = {}, veioUltimo = 0;
  function deslocaVeio(geometry, u, v) {
    const uvAttr = geometry && geometry.attributes && geometry.attributes.uv;
    if (!uvAttr) return;
    const agora = Date.now();
    if (agora - veioUltimo > 300) veioVistos = {};
    veioUltimo = agora;
    const chave = Math.round(u) + 'x' + Math.round(v);
    const n = veioVistos[chave] = (veioVistos[chave] || 0) + 1;
    const du = (Math.round(u) * 0.61803 + n * 0.38197) % 1, dv = (Math.round(v) * 0.75488 + n * 0.56984) % 1;
    for (let i = 0; i < uvAttr.count; i++) uvAttr.setXY(i, uvAttr.getX(i) + du, uvAttr.getY(i) + dv);
    uvAttr.needsUpdate = true;
  }
  // Foto de chapa COMPRIDA (ex.: 520×1120) não é mais espremida num quadrado de
  // 1 m: a largura continua valendo TEXTURE_TILE_MM e o comprimento sai da proporção.
  function proporcaoDaChapa(tex) {
    const im = tex && tex.image, w = im && (im.naturalWidth || im.width), h = im && (im.naturalHeight || im.height);
    if (w > 0 && h / w > 1.3 && tex.repeat.x === 1 && tex.repeat.y === 1) tex.repeat.set(1, w / h);
  }
  function emitInto(parentGroup, contentOrGeometry, color, x, y, z, rotateTexture) {
    const ehGeometria = !!(contentOrGeometry && !contentOrGeometry.isGroup);
    const faceMm = ehGeometria ? faceMmDaGeometria(contentOrGeometry) : null;
    if (faceMm && ehGeometria) {
      scaleBoxUV(contentOrGeometry, quantizaRepeat(faceMm.u), quantizaRepeat(faceMm.v), rotateTexture);
      if (color && color.texture_url) deslocaVeio(contentOrGeometry, faceMm.u, faceMm.v);
    }
    // ESPELHO (2026-12-14): frente (+Z) espelhada, verso e bordas cinza opaco
    const espelhoFaces = (ehGeometria && color && color.render_kind === 'espelho' && contentOrGeometry.groups && contentOrGeometry.groups.length === 6)
      ? (function () {
        const cinza = new T.MeshStandardMaterial({ color: '#7d8184', roughness: 0.7, metalness: 0.05 });
        return [cinza, cinza, cinza, cinza, makeMaterial(color, rotateTexture), cinza];
      })() : null;
    const content = (contentOrGeometry && contentOrGeometry.isGroup)
      ? contentOrGeometry
      : new T.Mesh(contentOrGeometry, espelhoFaces || makeMaterial(color, rotateTexture));
    content.position.set(x, y, z);
    if (ehGeometria && ledPecaAtualPh && ledPecaAtualPh.led) ledMeshesPh(content, contentOrGeometry, ledPecaAtualPh); // LED embutido
    if (ledPecaAtualPh && ledPecaAtualPh.prateleira_vidro && typeof attachGlassShelfClips === 'function') {
      try { attachGlassShelfClips(T, content, ledPecaAtualPh, false); } catch (e) { /* ilustrativo */ }
    }
    // Puxador (2026-11-13) — mesmo desenho do viewer3d (js/module-pieces.js)
    if (ledPecaAtualPh && ledPecaAtualPh.handle && typeof attachHandleToObject3D === 'function') {
      try { attachHandleToObject3D(T, content, ledPecaAtualPh, 0.85); } catch (e) { /* ilustrativo */ }
    }
    const aberta = abrePortaPh(content, contentOrGeometry, ledPecaAtualPh, x, y, z);
    parentGroup.add(aberta || content);
    return content;
  }

  // PORTA ABERTA NO RENDER (2026-12-14, Matt: "quero fazer um render com a
  // porta aberta, mas no render só sai com ela fechada"). O 3D abre a porta
  // num pivô na dobradiça (viewer3d positionWithOpening); a foto montava
  // tudo fechado. Agora o módulo que está com as portas abertas na Vista 3D
  // (m.doors_open, portal-08) monta cada porta dentro de um pivô na borda da
  // dobradiça, com o MESMO ângulo do 3D (99°, ou 165° na dobradiça 165;
  // basculante pra cima 100°, pra baixo 76°). Porta girada de canto
  // (rotation_y 90°) gira em volta da própria borda, na direção dela.
  let abrirPortasPh = false;
  const PH_DOOR_OPEN = Math.PI * 0.55, PH_FLAP_OPEN = Math.PI * 0.42, PH_LIFT_OPEN = Math.PI * 0.56;
  function ladoDobradicaPh(part) {
    if (!part) return null;
    if (part.is_module) {
      const m = { hinge_left: 'left', hinge_right: 'right', hinge_top: 'top', hinge_bottom: 'bottom' }[part.opening_type];
      return m || null;
    }
    return (part.hinge_side && part.hinge_side !== 'none') ? part.hinge_side : null;
  }
  function abrePortaPh(content, contentOrGeometry, part, x, y, z) {
    if (!abrirPortasPh || !part) return null;
    const lado = ladoDobradicaPh(part);
    if (!lado) return null;
    const rotY = ((part.rotation_y_deg || 0) * Math.PI) / 180;
    // largura/altura da porta SEM o giro de canto
    let w = 0, h = 0;
    const dm = contentOrGeometry && !contentOrGeometry.isGroup && contentOrGeometry.userData && contentOrGeometry.userData.dimsMm;
    if (dm) { w = dm.w / 1000; h = dm.h / 1000; }
    else {
      const rx = content.rotation.x, ry = content.rotation.y, p0 = content.position.clone();
      content.rotation.x = 0; content.rotation.y = 0; content.position.set(0, 0, 0);
      content.updateMatrixWorld(true);
      const b = new T.Box3().setFromObject(content);
      content.rotation.x = rx; content.rotation.y = ry; content.position.copy(p0);
      if (b.isEmpty()) return null;
      w = b.max.x - b.min.x; h = b.max.y - b.min.y;
    }
    if (!(w > 0) || !(h > 0)) return null;
    const pivot = new T.Group();
    if (lado === 'top' || lado === 'bottom') {
      if (rotY) return null;   // basculante girada de canto: fica fechada
      const dy = lado === 'top' ? h / 2 : -h / 2;
      pivot.position.set(x, y + dy, z);
      content.position.set(0, -dy, 0);
      pivot.rotation.x = lado === 'top' ? -PH_LIFT_OPEN : PH_FLAP_OPEN;
    } else {
      const s = lado === 'left' ? -1 : 1;
      // direção da largura da porta (X local girado pelo giro de canto)
      const ux = Math.cos(rotY), uz = -Math.sin(rotY);
      const hx = s * ux * w / 2, hz = s * uz * w / 2;
      pivot.position.set(x + hx, y, z + hz);
      content.position.set(-hx, 0, -hz);
      const graus = /165/.test(String(part.reference || '') + ' ' + String(part.component_reference || '') + ' ' + String(part.hinge_model_name || '')) ? 165 : null;
      const a = graus ? graus * Math.PI / 180 : PH_DOOR_OPEN;
      pivot.rotation.y = lado === 'left' ? -a : a;
    }
    pivot.add(content);
    return pivot;
  }

  // Caixa com aresta ARREDONDADA (~1mm) pra TODA peça de módulo (pedido do
  // usuário 2026-08-03: "cantos arredondados beeem pouco tipo 1mm... assim
  // nao estao aparecendo as emendas") — duas chapas encostadas da mesma cor
  // viravam um bloco visualmente contínuo; o chanfro cria uma linha de luz
  // na junta, igual móvel real. Raio limitado a 30% da menor dimensão
  // (RoundedBoxGeometry quebra se raio >= metade da espessura — fundo de
  // 3mm etc.). Paredes/piso do ambiente continuam BoxGeometry normal de
  // propósito (não são móvel, não têm emenda).
  function makeBox(w, h, d) {
    // 3mm (1mm→2mm→3mm, 2026-08-03 — usuário subindo até a emenda aparecer).
    const radius = Math.min(0.003, Math.min(w, h, d) * 0.3);
    const g = new RenderFielLibs.RoundedBoxGeometry(w, h, d, 2, radius);
    // RoundedBoxGeometry não expõe .parameters como a BoxGeometry — guarda as
    // medidas aqui pro repeat físico da textura (ver faceMmDaGeometria).
    g.userData = g.userData || {};
    g.userData.dimsMm = { w: w * 1000, h: h * 1000, d: d * 1000 };
    return g;
  }

  const LEG_COLOR = { swatch_hex: '#000000' };
  // Cópia fiel do LEG_INSET_MM de js/viewer3d.js (2026-08-19, Matt: "pes
  // plasticos... 100mm de distancia das pontas pra dentro") — mesmo valor,
  // pra render fotorrealista não desalinhar do 3D normal.
  const LEG_INSET_MM = 100;
  function placeLegsGroup(group, parentGroup, W, D) {
    if (!group || !group.length) return;
    const first = group[0];
    const legW = Math.max((first.width_mm || 40) / 1000, 0.01);
    const legHeight = Math.max((first.height_mm || 114) / 1000, 0.01);
    const legRadius = legW / 2;
    const inset = Math.max(LEG_INSET_MM / 1000, legRadius + 0.01);
    const corners = [[-W / 2 + inset, -D / 2 + inset], [W / 2 - inset, -D / 2 + inset], [-W / 2 + inset, D / 2 - inset], [W / 2 - inset, D / 2 - inset]];
    group.forEach((part, i) => { // mais de 4 pés: ver viewer3d.placeLegsGroup
      const [x, z] = corners[i] || corners[corners.length - 1];
      const geometry = new T.CylinderGeometry(legRadius, legRadius, legHeight, 16);
      const offX = (part.offset_x_mm || 0) / 1000, offY = (part.offset_y_mm || 0) / 1000, offZ = (part.offset_z_mm || 0) / 1000;
      emitInto(parentGroup, geometry, LEG_COLOR, x + offX, legHeight / 2 + offY, z + offZ, false);
    });
  }

  function placeFrontGroup(group, parentGroup, W, H, D, bounds) {
    const gap = 0.002;
    let cursorX = -W / 2 + gap;
    const legH = (bounds && bounds.legH) || 0;
    group.forEach((part) => {
      const w = Math.max((part.width_mm || 0) / 1000, 0.002), h = Math.max((part.height_mm || 0) / 1000, 0.002), d = Math.max((part.depth_mm || 0) / 1000, 0.002);
      const { thickness, faceA, faceB } = splitThickness(w, h, d, part.positioning);
      const doorW = faceA;
      const offX = (part.offset_x_mm || 0) / 1000, offY = (part.offset_y_mm || 0) / 1000, offZ = (part.offset_z_mm || 0) / 1000;
      // resolveContentPh centraliza módulo-aninhado (porta que é uma
      // composição) — mesma correção de meia-altura dos outros papéis.
      const content = resolveContentPh(part, doorW, faceB, thickness);
      const x = cursorX + doorW / 2;
      const antesLed = ledPecaAtualPh; ledPecaAtualPh = part; // LED embutido na porta
      try {
        emitInto(parentGroup, content, part.color, x + offX, faceB / 2 + offY + legH, D / 2 + thickness / 2 + gap + offZ, resolveGrainRotate(part, doorW, faceB, false));
      } finally { ledPecaAtualPh = antesLed; }
      cursorX = x + doorW / 2 + gap;
    });
  }

  // Porta do resolveContent do viewer3d.js (2026-08-03, bug relatado pelo
  // usuário: "informacao errada na altura de alguns modulos, e a prateleira
  // inclinada aparece reta"). DOIS papéis desta função, iguais ao original:
  // 1) MÓDULO-ANINHADO CENTRADO: buildAssembly devolve grupo com origem no
  //    CHÃO (Y 0..h), mas todo posicionamento de peça assume conteúdo
  //    CENTRADO igual BoxGeometry (-h/2..+h/2) — sem envolver num grupo
  //    deslocado -bh/2, o módulo aninhado flutuava meia altura pra cima (era
  //    exatamente o módulo "voando" no render). As dimensões (bw/bh/bd) são
  //    as DA CAIXA ORIENTADA POR PAPEL (thickness/faceA/faceB conforme o
  //    papel), não as w/h/d cruas — igual o viewer usa geometry.parameters.
  // 2) INCLINAÇÃO/GIRO: tilt_angle_deg (sapateira) gira em X — no grupo via
  //    rotation.x, na caixa comum bakeado nos vértices (rotateX); idem
  //    rotation_y_deg (giro de canto do 'free', migration 067).
  function resolveContentPh(part, bw, bh, bd) {
    const tiltRad = ((part && part.tilt_angle_deg) || 0) * Math.PI / 180;
    const rotYRad = ((part && part.rotation_y_deg) || 0) * Math.PI / 180;
    if (part && part.is_module && part.child_pieces && part.child_pieces.length) {
      const assembly = buildAssembly(part.child_pieces, Math.max(bw, 0.01), Math.max(bh, 0.01), Math.max(bd, 0.01), false);
      const centered = new T.Group();
      assembly.position.y = -bh / 2;
      centered.add(assembly);
      if (tiltRad) centered.rotation.x = tiltRad;
      if (rotYRad) centered.rotation.y = rotYRad;
      return centered;
    }
    const geom = makeBox(bw, bh, bd);
    if (tiltRad) geom.rotateX(tiltRad);
    if (rotYRad) geom.rotateY(rotYRad);
    return geom;
  }

  // ---- Recortes em L na lateral (migration 094) — porta fiel de
  // js/viewer3d.js:buildPanelGeometry (ver o comentário grande lá pro
  // detalhe da técnica: THREE.Shape com o contorno em L, extrudado na
  // espessura). NOVO 02/09, pedido do Matt com foto ("no render ela mostra
  // a lateral e nao o recorte certinho como no desenho") — até aqui esta
  // peça (lateral de módulo toe 4½/gola) sempre saía como caixa cheia na
  // foto realista, porque resolveContentPh/makeBox não sabem ler
  // part.recortes, só viewer3d.js sabia. Devolve null (não uma caixa) quando
  // não há recorte válido — quem chama cai pro resolveContentPh de sempre,
  // preservando tilt/rotação/módulo aninhado que só ele resolve.
  const CANTOS_RECORTE_PH = {
    'frente-baixo': [1, -1],
    'frente-cima': [1, 1],
    'fundo-baixo': [-1, -1],
    'fundo-cima': [-1, 1]
  };
  function buildPanelGeometryPh(part, thickness, faceA, faceB) {
    if (!part || !Array.isArray(part.recortes) || !part.recortes.length) return null;
    if (typeof T.Shape !== 'function' || typeof T.ExtrudeGeometry !== 'function') return null;

    const bx = faceB / 2, by = faceA / 2;
    const cantos = [
      { nome: 'fundo-baixo', p: [-bx, -by], din: [0, -1], dout: [1, 0] },
      { nome: 'frente-baixo', p: [bx, -by], din: [1, 0], dout: [0, 1] },
      { nome: 'frente-cima', p: [bx, by], din: [0, 1], dout: [-1, 0] },
      { nome: 'fundo-cima', p: [-bx, by], din: [-1, 0], dout: [0, -1] }
    ];

    let algum = false;
    // RECORTE NO MEIO DA BORDA ("C", 2026-10-08, gaveteiro gola de 2
    // gavetas): canto 'frente-meio' / 'fundo-meio' com `y` = altura (mm, a
    // partir de baixo da peça) onde o C começa, já resolvido da fórmula em
    // module-pieces.js. Não ocupa canto — entra no meio da aresta, entre os
    // recortes de canto (se houver).
    const meios = [];
    (part.recortes || []).forEach(function (r) {
      if (!r) return;
      const nh = Math.max((r.h || 0) / 1000, 0);
      const nd = Math.max((r.d || 0) / 1000, 0);
      if (nh <= 0 || nd <= 0) return;
      if (r.canto === 'frente-meio' || r.canto === 'fundo-meio') {
        const y0 = Number(r.y);
        if (isFinite(y0) && y0 > 0) meios.push({ frente: r.canto === 'frente-meio', y0: y0 / 1000, nh: nh, nd: nd });
        return;
      }
      if (!CANTOS_RECORTE_PH[r.canto]) return;
      const c = cantos.find(function (x) { return x.nome === r.canto; });
      if (!c || c.nh) return;
      c.nh = nh; c.nd = nd;
      algum = true;
    });
    if (!algum && !meios.length) return null;

    const arestas = [
      [0, 1, faceB, 'nd'], [1, 2, faceA, 'nh'],
      [2, 3, faceB, 'nd'], [3, 0, faceA, 'nh']
    ];
    const cabe = arestas.every(function (a) {
      return (cantos[a[0]][a[3]] || 0) + (cantos[a[1]][a[3]] || 0) < a[2];
    });
    if (!cabe) return null;
    // C no meio: precisa ficar ENTRE os recortes de canto da mesma aresta,
    // sem encostar neles nem em outro C, e não pode comer a peça inteira na
    // profundidade. C inválido é ignorado sozinho (os cantos continuam).
    const meiosOk = [];
    meios.sort(function (a, b) { return a.y0 - b.y0; }).forEach(function (m) {
      const baixo = m.frente ? cantos[1] : cantos[0], cima = m.frente ? cantos[2] : cantos[3];
      const lo = -by + (baixo.nh || 0), hi = by - (cima.nh || 0);
      const y0 = -by + m.y0, y1 = y0 + m.nh;
      if (!(y0 > lo + 1e-6 && y1 < hi - 1e-6 && m.nd < faceB - 1e-6)) return;
      if (meiosOk.some(function (o) { return o.frente === m.frente && y0 < o.y1 + 1e-6 && o.y0 < y1 + 1e-6; })) return;
      meiosOk.push({ frente: m.frente, y0: y0, y1: y1, nd: m.nd });
    });
    if (!algum && !meiosOk.length) return null;

    const pontos = [];
    const pushCanto = function (c) {
      if (!c.nh) { pontos.push(c.p); return; }
      const ext = function (dir) { return dir[0] !== 0 ? c.nd : c.nh; };
      const ei = ext(c.din), eo = ext(c.dout);
      const recuado = [c.p[0] - c.din[0] * ei, c.p[1] - c.din[1] * ei];
      pontos.push(recuado);
      pontos.push([recuado[0] + c.dout[0] * eo, recuado[1] + c.dout[1] * eo]);
      pontos.push([c.p[0] + c.dout[0] * eo, c.p[1] + c.dout[1] * eo]);
    };
    // Contorno anti-horário: a FRENTE é percorrida de baixo pra cima (depois
    // do canto 1), o FUNDO de cima pra baixo (depois do canto 3).
    cantos.forEach(function (c, ci) {
      pushCanto(c);
      if (ci === 1) meiosOk.filter(function (m) { return m.frente; }).forEach(function (m) {
        pontos.push([bx, m.y0], [bx - m.nd, m.y0], [bx - m.nd, m.y1], [bx, m.y1]);
      });
      if (ci === 3) meiosOk.filter(function (m) { return !m.frente; }).reverse().forEach(function (m) {
        pontos.push([-bx, m.y1], [-bx + m.nd, m.y1], [-bx + m.nd, m.y0], [-bx, m.y0]);
      });
    });

    const shape = new T.Shape();
    pontos.forEach(function (p, i) {
      if (i === 0) shape.moveTo(p[0], p[1]); else shape.lineTo(p[0], p[1]);
    });
    shape.closePath();

    const geometry = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, steps: 1 });
    geometry.translate(0, 0, -thickness / 2);
    geometry.rotateY(-Math.PI / 2);
    // Sem isto faceMmDaGeometria (usada por emitInto pra escalar a textura no
    // tamanho físico da peça) não acha dimsMm nesta geometria (só makeBox
    // seta) e a madeira sai sem repetição de tile — aproximado (o recorte
    // reduz a área real), mas muito melhor que UV cru do ExtrudeGeometry.
    geometry.userData = geometry.userData || {};
    geometry.userData.dimsMm = { w: thickness * 1000, h: faceA * 1000, d: faceB * 1000 };
    return geometry;
  }

  // ---- Chapa com CHANFRO 45° (aéreo de canto, 2026-09-29) — porta fiel de
  // js/viewer3d.js:buildHorizontalPanelGeometry (ver o comentário lá).
  // Base/topo/prateleira do módulo de canto: quadrado que perde o canto da
  // frente-direita numa diagonal; shape.x -> largura, shape.y -> profundidade
  // (+y = frente), extrusão -> espessura (Y), rotateX(+90°). Devolve null
  // sem chanfro válido — quem chama cai pro resolveContentPh de sempre.

  // ---- PERFIL DE ALUMÍNIO com corte 45° (porta de vidro, 2026-10-02) ----
  // components.shape_type = 'perfil45'. As 4 peças do quadro (laterais em pé,
  // travessas deitadas) se encontram em meia-esquadria: a borda EXTERNA tem o
  // comprimento cheio (= medida de corte, ponta longa) e a INTERNA perde a
  // largura do perfil em cada ponta. O lado externo sai da posição da peça
  // dentro da porta (centro à esquerda/abaixo do meio = borda externa à
  // esquerda/embaixo). Trapézio no plano XY, extrudado na espessura (Z),
  // centrado igual a BoxGeometry. null = sem corte válido (cai na caixa).
  // Entalhe na frente de peça deitada 'free' (prateleira de largura cheia do
  // blind corner em volta da stretcher vertical, 2026-10-18) — porta fiel de
  // js/viewer3d.js:buildFreeHorizontalNotchGeometry.
  function buildFreeHorizontalNotchGeometryPh(part, w, h, d) {
    if (!part || !Array.isArray(part.recortes) || !part.recortes.length) return null;
    if (!(h < w && h < d)) return null;
    if (typeof T.Shape !== 'function' || typeof T.ExtrudeGeometry !== 'function') return null;
    const ax = w / 2, bz = d / 2;
    const ent = part.recortes.filter(function (r) {
      return r && r.canto === 'frente-meio' && Number(r.h) > 0 && Number(r.d) > 0 && isFinite(Number(r.y));
    }).map(function (r) {
      return { x0: -ax + Number(r.y) / 1000, x1: -ax + (Number(r.y) + Number(r.h)) / 1000, nd: Number(r.d) / 1000 };
    }).filter(function (e) { return e.x0 > -ax && e.x1 < ax && e.nd < d; })
      .sort(function (a, b) { return b.x0 - a.x0; });
    if (!ent.length) return null;
    const shape = new T.Shape();
    shape.moveTo(-ax, -bz);
    shape.lineTo(ax, -bz);
    shape.lineTo(ax, bz);
    ent.forEach(function (e) {
      shape.lineTo(e.x1, bz); shape.lineTo(e.x1, bz - e.nd);
      shape.lineTo(e.x0, bz - e.nd); shape.lineTo(e.x0, bz);
    });
    shape.lineTo(-ax, bz);
    shape.closePath();
    const geometry = new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, steps: 1 });
    geometry.translate(0, 0, -h / 2);
    geometry.rotateX(Math.PI / 2);
    return geometry;
  }

  function buildPerfil45GeometryPh(part, w, h, d, offX, offY, W, H) {
    if (!part || part.shape_type !== 'perfil45') return null;
    if (typeof T.Shape !== 'function' || typeof T.ExtrudeGeometry !== 'function') return null;
    const ax = w / 2, by = h / 2;
    const lateral = h >= w;
    if (lateral ? h - 2 * w <= 0 : w - 2 * h <= 0) return null;
    const esquerda = (offX + w / 2) < W / 2, embaixo = (offY + h / 2) < H / 2;
    // trapézio da meia-esquadria com largura pw a partir da borda EXTERNA
    const trap = function (pw) {
      const s = new T.Shape();
      if (lateral) {
        if (esquerda) { s.moveTo(-ax, -by); s.lineTo(-ax + pw, -by + pw); s.lineTo(-ax + pw, by - pw); s.lineTo(-ax, by); }
        else { s.moveTo(ax, -by); s.lineTo(ax, by); s.lineTo(ax - pw, by - pw); s.lineTo(ax - pw, -by + pw); }
      } else if (embaixo) { s.moveTo(-ax, -by); s.lineTo(ax, -by); s.lineTo(ax - pw, -by + pw); s.lineTo(-ax + pw, -by + pw); }
      else { s.moveTo(-ax, by); s.lineTo(-ax + pw, by - pw); s.lineTo(ax - pw, by - pw); s.lineTo(ax, by); }
      s.closePath();
      return s;
    };
    // pedaço extrudado entre z0 e z1 (frente = +d/2)
    const fatia = function (pw, z0, z1) {
      const g = new T.ExtrudeGeometry(trap(pw), { depth: z1 - z0, bevelEnabled: false, steps: 1 });
      g.translate(0, 0, z0);
      return g.index ? g.toNonIndexed() : g;
    };
    const P = lateral ? w : h;          // largura do perfil (56 mm, atrás do vidro)
    let g;
    // PERFIL EM DEGRAU (2026-12-14, Matt, foto do perfil): na FRENTE só uma
    // borda de 8 mm (3 mm de espessura); o vidro (4 mm) entra ATRÁS dela; atrás
    // do vidro o perfil cheio de 56 mm. Parede de 2 mm fecha o lado do vidro.
    const L = 0.008, PAR = 0.002, ABA = 0.003, VID = 0.004;
    if (d > ABA + VID + 0.002 && P > L + 0.002) {
      const zF = d / 2, zV = zF - ABA, zC = zV - VID;
      g = mergeNaoIndexadaT([fatia(P, -d / 2, zC), fatia(PAR, zC, zV), fatia(L, zV, zF)]);
    } else {
      g = fatia(P, -d / 2, d / 2);
    }
    g.userData = g.userData || {};
    g.userData.dimsMm = { w: w * 1000, h: h * 1000, d: d * 1000 };
    return g;
  }
  function mergeNaoIndexadaT(lista) {
    const out = new T.BufferGeometry();
    ['position', 'normal', 'uv'].forEach(function (nome) {
      if (!lista.every(function (g) { return g.getAttribute(nome); })) return;
      const n = lista[0].getAttribute(nome).itemSize;
      const total = lista.reduce(function (s, g) { return s + g.getAttribute(nome).array.length; }, 0);
      const arr = new Float32Array(total);
      let o = 0;
      lista.forEach(function (g) { arr.set(g.getAttribute(nome).array, o); o += g.getAttribute(nome).array.length; });
      out.setAttribute(nome, new T.BufferAttribute(arr, n));
    });
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
  }

  // PRATELEIRA 45° RECUADA E REGULÁVEL (2026-10-18, Matt: "a prateleira
  // pode ficar um pouco recuada tipo uns 20mm pra dentro. quero colocar ela
  // regulável também ... em todos 45 aéreos"). shape_type 'chanfro45_reg' =
  // mesma chapa chanfrada, com a diagonal 20 mm (perpendicular) pra dentro:
  // cada trecho reto encurta 20·√2. Base/topo continuam 'chanfro45'.
  const CHANFRO45_LATERAL_MM_PH = 305;
  function buildChanfroGeometryPh(part, faceA, thickness, faceB) {
    const curva = window.CantoCurvo && window.CantoCurvo.geometriaCostela(T, part, faceA, thickness, faceB, true);
    if (curva) return curva;
    if (!part || (part.shape_type !== 'chanfro45' && part.shape_type !== 'chanfro45_reg')) return null;
    if (typeof T.Shape !== 'function' || typeof T.ExtrudeGeometry !== 'function') return null;
    const recuo = part.shape_type === 'chanfro45_reg' ? (20 * Math.SQRT2) / 1000 : 0;
    // perna do corte fixa (304 − E), ver js/drilling.js chanfroDaPeca
    const perna = (Number(part.chanfro_corte_mm) || (CHANFRO45_LATERAL_MM_PH - 1)) / 1000 - thickness + recuo;
    const cx = perna, cz = perna;
    if (!(cx > 0) || !(cz > 0) || cx >= faceA || cz >= faceB) return null;
    const ax = faceA / 2, bz = faceB / 2;
    const shape = new T.Shape();
    shape.moveTo(-ax, -bz);
    shape.lineTo(ax, -bz);
    shape.lineTo(ax, bz - cz);
    shape.lineTo(ax - cx, bz);
    shape.lineTo(-ax, bz);
    shape.closePath();
    const geometry = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, steps: 1 });
    geometry.translate(0, 0, -thickness / 2);
    geometry.rotateX(Math.PI / 2);
    geometry.userData = geometry.userData || {};
    geometry.userData.dimsMm = { w: faceA * 1000, h: thickness * 1000, d: faceB * 1000 };
    return geometry;
  }

  // ---- Recorte em L num painel com espessura em Z ('back') — porta fiel de
  // js/viewer3d.js:buildBackPanelGeometry (base de canto 90°, 2026-09-30).
  // shape.x -> largura (X), shape.y -> altura (Y), extrusão -> Z; 'frente' é
  // a ponta +X. Devolve null sem recorte válido.
  function buildBackPanelGeometryPh(part, faceA, faceB, thickness) {
    if (!part || !Array.isArray(part.recortes) || !part.recortes.length) return null;
    if (typeof T.Shape !== 'function' || typeof T.ExtrudeGeometry !== 'function') return null;
    const ax = faceA / 2, by = faceB / 2;
    const cantos = [
      { nome: 'fundo-baixo', p: [-ax, -by], din: [0, -1], dout: [1, 0] },
      { nome: 'frente-baixo', p: [ax, -by], din: [1, 0], dout: [0, 1] },
      { nome: 'frente-cima', p: [ax, by], din: [0, 1], dout: [-1, 0] },
      { nome: 'fundo-cima', p: [-ax, by], din: [-1, 0], dout: [0, -1] }
    ];
    let algum = false;
    (part.recortes || []).forEach(function (r) {
      if (!r || !CANTOS_RECORTE_PH[r.canto]) return;
      const nh = Math.max((r.h || 0) / 1000, 0), nd = Math.max((r.d || 0) / 1000, 0);
      if (nh <= 0 || nd <= 0) return;
      const c = cantos.find(function (x) { return x.nome === r.canto; });
      if (!c || c.nh) return;
      c.nh = nh; c.nd = nd; algum = true;
    });
    if (!algum) return null;
    const arestas = [[0, 1, faceA, 'nd'], [1, 2, faceB, 'nh'], [2, 3, faceA, 'nd'], [3, 0, faceB, 'nh']];
    if (!arestas.every(function (a) { return (cantos[a[0]][a[3]] || 0) + (cantos[a[1]][a[3]] || 0) < a[2]; })) return null;
    const pontos = [];
    cantos.forEach(function (c) {
      if (!c.nh) { pontos.push(c.p); return; }
      const ext = function (dir) { return dir[0] !== 0 ? c.nd : c.nh; };
      const ei = ext(c.din), eo = ext(c.dout);
      const recuado = [c.p[0] - c.din[0] * ei, c.p[1] - c.din[1] * ei];
      pontos.push(recuado);
      pontos.push([recuado[0] + c.dout[0] * eo, recuado[1] + c.dout[1] * eo]);
      pontos.push([c.p[0] + c.dout[0] * eo, c.p[1] + c.dout[1] * eo]);
    });
    const shape = new T.Shape();
    pontos.forEach(function (pt, i) { if (i === 0) shape.moveTo(pt[0], pt[1]); else shape.lineTo(pt[0], pt[1]); });
    shape.closePath();
    const geometry = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, steps: 1 });
    geometry.translate(0, 0, -thickness / 2);
    geometry.userData = geometry.userData || {};
    geometry.userData.dimsMm = { w: faceA * 1000, h: faceB * 1000, d: thickness * 1000 };
    return geometry;
  }

  // =====================================================================
  // ITENS DE DECORAÇÃO COM GEOMETRIA PRÓPRIA (migration 141, 2026-08-26)
  //
  // Substitui as caixas planas da migration 039 (fogão/micro-ondas) e
  // acrescenta 5 itens novos (forno de torre duplo, lava-louças, pia, farm
  // pia, lixeira dupla) — mesmo padrão de dispatch por shape_type que o
  // cabide tubular (oval_rod, migration 062) já usa: cada módulo decorativo
  // tem UMA peça 'free' só, W/H/D=100% do módulo, e o shape_type
  // ('decor_fogao', 'decor_pia'...) escolhe qual função abaixo desenha o
  // conteúdo em vez da caixa padrão. Testado à parte (7 itens, screenshots
  // via Chromium headless, Three.js r128 real) em
  // scratch/teste-eletros-decor-3d.html antes de entrar aqui — ver
  // CLAUDE.md / memória do projeto pra contexto.
  //
  // Cor: só o material "main" respeita a cor escolhida pelo cliente
  // (part.color.swatch_hex, papel "Decor — Principal", as mesmas 5 cores
  // fixas da migration 039). Os outros materiais (inox de detalhe, vidro,
  // cromado, display, plástico do balde...) são FIXOS no código — mesmo
  // princípio de LEG_COLOR/ROD_COLOR logo acima: ferragem/acabamento que não
  // muda com a cor da caixa escolhida pelo cliente.

  const DECOR_SWATCH_MATERIAL_HINTS = {
    '#1c1c1e': { metal: 0.30, rough: 0.42 }, // Decor Preto
    '#f4f4f2': { metal: 0.05, rough: 0.55 }, // Decor Branco
    '#b9bdc1': { metal: 0.75, rough: 0.32 }, // Decor Inox
    '#9a8f83': { metal: 0.02, rough: 0.85 }, // Decor Tecido
    '#6b4f3a': { metal: 0.03, rough: 0.60 }, // Decor Madeira
  };

  function resolveDecorMaterials(color) {
    const hex = (color && color.swatch_hex) || '#c9cdd1';
    const hint = DECOR_SWATCH_MATERIAL_HINTS[String(hex).toLowerCase()] || { metal: 0.5, rough: 0.4 };
    return {
      main: new T.MeshStandardMaterial({ color: hex, metalness: hint.metal, roughness: hint.rough }),
      detail: new T.MeshStandardMaterial({ color: 0x35383c, metalness: 0.55, roughness: 0.28 }),
      glass: new T.MeshStandardMaterial({ color: 0x0c0d0f, metalness: 0.15, roughness: 0.12 }),
      chrome: new T.MeshStandardMaterial({ color: 0xd7dadd, metalness: 0.9, roughness: 0.15 }),
      display: new T.MeshStandardMaterial({ color: 0x0c1a12, emissive: 0x2ecc71, emissiveIntensity: 0.55, roughness: 0.4 }),
      counter: new T.MeshStandardMaterial({ color: 0xe6e1d8, metalness: 0.02, roughness: 0.6 }),
      binPlastic: new T.MeshStandardMaterial({ color: 0x2b2f33, metalness: 0.08, roughness: 0.55 }),
      cabinetFront: new T.MeshStandardMaterial({ color: 0xa9764f, metalness: 0.02, roughness: 0.55 }),
      cabinetCarc: new T.MeshStandardMaterial({ color: 0xcfc9bd, metalness: 0.02, roughness: 0.68 }),
      // Azul imitando vidro (migration 154, porta/janela decorativas) — cópia
      // fiel de js/viewer3d.js, FIXO no código (não segue a cor do cliente).
      blueGlass: new T.MeshStandardMaterial({ color: 0x3f7fc4, metalness: 0.25, roughness: 0.08, transparent: true, opacity: 0.62 }),
    };
  }

  // ---- helpers de geometria (eixo-alinhados, mesma técnica do teste solto) ----
  function decorBoxMesh(w, h, d, material) {
    return new T.Mesh(new T.BoxGeometry(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001)), material);
  }

  function decorRoundedBox(w, d, h, r, material) {
    const g = new T.Group();
    r = Math.max(0, Math.min(r, w / 2 - 0.002, d / 2 - 0.002));
    if (r <= 0.0015) { const m = decorBoxMesh(w, h, d, material); m.position.y = h / 2; g.add(m); return g; }
    const coreW = w - 2 * r, coreD = d - 2 * r;
    const bx = decorBoxMesh(w, h, coreD, material); bx.position.y = h / 2; g.add(bx);
    const bz = decorBoxMesh(coreW, h, d, material); bz.position.y = h / 2; g.add(bz);
    const cylGeo = new T.CylinderGeometry(r, r, h, 16);
    [[coreW / 2, coreD / 2], [-coreW / 2, coreD / 2], [coreW / 2, -coreD / 2], [-coreW / 2, -coreD / 2]].forEach(([cx, cz]) => {
      const c = new T.Mesh(cylGeo, material); c.position.set(cx, h / 2, cz); g.add(c);
    });
    return g;
  }

  // Caixa afunilada (mais estreita embaixo) — CylinderGeometry de 4 lados
  // vira um prisma retangular ao girar 45° (mesmo truque de baixo risco já
  // usado em decorRoundedBox/decorFlatRing, sem geometria customizada);
  // radiusBottom < radiusTop afunila IGUAL nos eixos X e Z, e a escala não-
  // uniforme (w, 1, d) achata esse prisma de círculo pra retângulo — topo e
  // base saem com a MESMA proporção W:D, só a base menor (taper < 1). Base
  // em y=0 (mesma convenção de decorRoundedBox). taper=1 = caixa reta (sem
  // afunilar). Cópia fiel de js/viewer3d.js (ver comentário lá) — usada na
  // lixeira dupla (26/08, referência: Häfele Wood Double Waste Bin
  // Pull-Out).
  function decorTaperedBox(w, h, d, taper, material) {
    const t = Math.max(0.03, Math.min(1, taper));
    const geo = new T.CylinderGeometry(1, t, Math.max(h, 0.001), 4, 1);
    geo.rotateY(Math.PI / 4);
    geo.translate(0, Math.max(h, 0.001) / 2, 0);
    const mesh = new T.Mesh(geo, material);
    mesh.scale.set(Math.max(w, 0.001), 1, Math.max(d, 0.001));
    return mesh;
  }

  function decorFrontKnob(r, len, material) {
    const m = new T.Mesh(new T.CylinderGeometry(r, r, len, 14), material);
    m.rotation.x = Math.PI / 2;
    return m;
  }

  function decorFlatRing(rOuter, tube, material) {
    const m = new T.Mesh(new T.TorusGeometry(rOuter, tube, 8, 20), material);
    m.rotation.x = Math.PI / 2;
    return m;
  }

  function decorAddControlStrip(parent, w, h, depth, x, y, z, frameMat, displayMat, nButtons) {
    const frame = decorBoxMesh(w, h, depth, frameMat); frame.position.set(x, y, z); parent.add(frame);
    const dispW = w * 0.28, dispH = h * 0.55;
    const disp = decorBoxMesh(dispW, dispH, 0.004, displayMat);
    disp.position.set(x - w / 2 + dispW / 2 + w * 0.05, y, z + depth / 2 + 0.002);
    parent.add(disp);
    const btnSize = Math.min(0.016, h * 0.5), gap = 0.008;
    let bx = x - w / 2 + dispW + w * 0.14;
    for (let i = 0; i < nButtons; i++) {
      const b = decorBoxMesh(btnSize, btnSize, 0.005, frameMat);
      b.position.set(bx, y, z + depth / 2 + 0.0025);
      parent.add(b);
      bx += btnSize + gap;
    }
  }

  function decorAddDoorWithGlass(parent, w, h, depth, x, y, z, frameMat, glassMat, handleMat, handleSide) {
    const door = decorBoxMesh(w, h, depth, frameMat); door.position.set(x, y, z); parent.add(door);
    const glassW = w * 0.8, glassH = h * 0.68;
    const glass = decorBoxMesh(glassW, glassH, 0.006, glassMat);
    glass.position.set(x, y + h * 0.03, z + depth / 2 + 0.0035);
    parent.add(glass);
    if (handleSide === 'top') {
      const handle = decorBoxMesh(w * 0.86, 0.02, 0.03, handleMat);
      handle.position.set(x, y + h / 2 - 0.03, z + depth / 2 + 0.02);
      parent.add(handle);
    } else if (handleSide === 'right') {
      const handle = decorBoxMesh(0.02, h * 0.55, 0.03, handleMat);
      handle.position.set(x + w / 2 - 0.03, y, z + depth / 2 + 0.02);
      parent.add(handle);
    }
  }

  function decorAddFeet(parent, w, d, material, footH) {
    const inset = Math.min(0.05, w * 0.06, d * 0.06), r = 0.014;
    const pts = [[w / 2 - inset, d / 2 - inset], [-(w / 2 - inset), d / 2 - inset], [w / 2 - inset, -(d / 2 - inset)], [-(w / 2 - inset), -(d / 2 - inset)]];
    pts.forEach(([x, z]) => {
      const foot = new T.Mesh(new T.CylinderGeometry(r, r * 0.8, footH, 10), material);
      foot.position.set(x, footH / 2, z);
      parent.add(foot);
    });
  }

  function decorAddControlPanelKnobs(parent, W, y, z, material, n) {
    const spacing = (W * 0.7) / Math.max(1, n - 1);
    let x = -W * 0.35;
    for (let i = 0; i < n; i++) {
      const k = decorFrontKnob(0.013, 0.022, material);
      k.position.set(x, y, z + 0.011);
      parent.add(k);
      x += spacing;
    }
  }

  function decorFaucet(material, riserH, spoutLen) {
    const g = new T.Group();
    const r = 0.011;
    const riser = new T.Mesh(new T.CylinderGeometry(r, r, riserH, 12), material);
    riser.position.y = riserH / 2; g.add(riser);
    const joint = new T.Mesh(new T.SphereGeometry(r * 1.2, 12, 8), material);
    joint.position.y = riserH; g.add(joint);
    const spout = new T.Mesh(new T.CylinderGeometry(r * 0.8, r * 0.8, spoutLen, 12), material);
    spout.rotation.x = Math.PI / 2;
    spout.position.set(0, riserH, spoutLen / 2);
    g.add(spout);
    const lever = new T.Mesh(new T.BoxGeometry(0.09, 0.014, 0.014), material);
    lever.position.set(0.05, riserH * 0.55, 0.02);
    g.add(lever);
    return g;
  }

  function decorCounterWithCutout(W, D, counterT, cutW, cutD, material) {
    const g = new T.Group();
    const sideW = Math.max(0.001, (W - cutW) / 2);
    const frontBackD = Math.max(0.001, (D - cutD) / 2);
    const left = decorBoxMesh(sideW, counterT, D, material); left.position.set(-(cutW / 2 + sideW / 2), -counterT / 2, 0); g.add(left);
    const right = decorBoxMesh(sideW, counterT, D, material); right.position.set((cutW / 2 + sideW / 2), -counterT / 2, 0); g.add(right);
    const front = decorBoxMesh(cutW, counterT, frontBackD, material); front.position.set(0, -counterT / 2, (cutD / 2 + frontBackD / 2)); g.add(front);
    const back = decorBoxMesh(cutW, counterT, frontBackD, material); back.position.set(0, -counterT / 2, -(cutD / 2 + frontBackD / 2)); g.add(back);
    return g;
  }

  // ---- construtores por item (W,H,D em METROS — já resolvidos por placePieceInBox) ----
  function buildDecorFogao(W, H, D, mats) {
    const g = new T.Group();
    const footH = 0.03;
    const cooktopH = Math.max(0.02, H * 0.045);
    const bodyH = Math.max(0.1, H - footH - cooktopH);
    decorAddFeet(g, W, D, mats.detail, footH);
    const body = decorRoundedBox(W, D, bodyH, 0.014, mats.main); body.position.y = footH; g.add(body);
    const cooktop = decorRoundedBox(W, D, cooktopH, 0.012, mats.detail); cooktop.position.y = footH + bodyH; g.add(cooktop);
    const topY = footH + bodyH + cooktopH;
    const burnerPos = [[-W * 0.24, D * 0.18], [W * 0.24, D * 0.18], [-W * 0.24, -D * 0.16], [W * 0.24, -D * 0.16]];
    burnerPos.forEach(([bx, bz], i) => {
      const rOuter = i < 2 ? W * 0.10 : W * 0.085;
      const r1 = decorFlatRing(rOuter, 0.006, mats.chrome); r1.position.set(bx, topY + 0.004, bz); g.add(r1);
      const cap = new T.Mesh(new T.CylinderGeometry(0.012, 0.014, 0.014, 10), mats.chrome);
      cap.position.set(bx, topY + 0.01, bz); g.add(cap);
    });
    decorAddControlPanelKnobs(g, W, footH + bodyH - 0.06, D / 2, mats.detail, 4);
    const doorH = bodyH * 0.8, doorW = W - 0.08, doorD = 0.025;
    decorAddDoorWithGlass(g, doorW, doorH, doorD, 0, footH + doorH / 2 + bodyH * 0.08, D / 2 + doorD / 2, mats.main, mats.glass, mats.chrome, 'top');
    return g;
  }

  function buildDecorMicroondas(W, H, D, mats) {
    const g = new T.Group();
    const body = decorRoundedBox(W, D, H, 0.01, mats.main); g.add(body);
    const doorW = W * 0.62, doorH = H * 0.8, doorD = 0.02;
    decorAddDoorWithGlass(g, doorW, doorH, doorD, -W * 0.5 + doorW / 2 + 0.015, H * 0.52, D / 2 + doorD / 2, mats.detail, mats.glass, mats.chrome, 'right');
    decorAddControlStrip(g, W * 0.28, H * 0.7, 0.015, W * 0.5 - W * 0.14 - 0.01, H * 0.52, D / 2 + 0.0075, mats.detail, mats.display, 4);
    return g;
  }

  function buildDecorFornoTorreDuplo(W, H, D, mats) {
    const g = new T.Group();
    const body = decorRoundedBox(W, D, H, 0.014, mats.main); g.add(body);
    const doorH = H * 0.34, doorW = W - 0.07, doorD = 0.025;
    const y1 = H * 0.28, y2 = H * 0.70;
    decorAddControlStrip(g, W * 0.7, 0.045, 0.018, 0, y1 + doorH / 2 + 0.05, D / 2 + 0.009, mats.detail, mats.display, 3);
    decorAddDoorWithGlass(g, doorW, doorH, doorD, 0, y1, D / 2 + doorD / 2, mats.main, mats.glass, mats.chrome, 'top');
    decorAddControlStrip(g, W * 0.7, 0.045, 0.018, 0, y2 + doorH / 2 + 0.05, D / 2 + 0.009, mats.detail, mats.display, 3);
    decorAddDoorWithGlass(g, doorW, doorH, doorD, 0, y2, D / 2 + doorD / 2, mats.main, mats.glass, mats.chrome, 'top');
    return g;
  }

  // FORNO EMBUTIDO (2026-10-27, Matt, Base Stove Cabinet and Cooktop):
  // "tirar a frente falsa e as portas e colocar um painel cobrindo a frente
  // com um forno no meio centralizado passando um pouco pra frente".
  // 2ª versão (Matt: "ta so uma box branca. usar um forno mesmo, pode
  // colocar ele mais pra frente pra passar do painel"): cores FIXAS no
  // código (inox + vidro preto + comando preto), não seguem a cor do
  // componente (o componente nasceu copiado da farm, branco). A moldura sai
  // 75 mm à frente da caixa (~55 mm à frente do Painel Fixo); o corpo que
  // fica atrás do painel não aparece. Decorativo: fora do preço/pedido.
  function buildDecorForno(W, H, D, mats) {
    const g = new T.Group();
    const inox = new T.MeshStandardMaterial({ color: 0xc4c8cc, metalness: 0.35, roughness: 0.35 });
    const inoxEsc = new T.MeshStandardMaterial({ color: 0xa6abb0, metalness: 0.35, roughness: 0.4 });
    const preto = new T.MeshStandardMaterial({ color: 0x141517, metalness: 0.3, roughness: 0.25 });
    const vidro = new T.MeshStandardMaterial({ color: 0x08090b, metalness: 0.4, roughness: 0.06 });
    const interno = new T.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.2, roughness: 0.6 });
    const add = (w, h, d, mat, x, y, z) => {
      const m = new T.Mesh(new T.BoxGeometry(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001)), mat);
      m.position.set(x, y, z);
      
      g.add(m);
      return m;
    };
    const frente = D / 2 + 0.075;              // face da moldura
    const prof = Math.min(0.16, D);            // corpo visível (o resto fica atrás do painel)
    const zc = frente - prof / 2;
    // moldura / corpo de inox
    add(W, H, prof, inox, 0, H / 2, zc);
    // faixa de comando (preta) em cima
    const ctrlH = Math.min(0.1, Math.max(0.06, H * 0.15));
    const ctrlY = H - ctrlH / 2 - 0.008;
    add(W - 0.016, ctrlH, 0.012, preto, 0, ctrlY, frente + 0.006);
    // display no meio + 2 botões de cada lado
    const disp = new T.MeshStandardMaterial({ color: 0x0c1a12, emissive: 0x2ecc71, emissiveIntensity: 0.5, roughness: 0.4 });
    add(Math.min(0.14, W * 0.2), ctrlH * 0.42, 0.004, disp, 0, ctrlY, frente + 0.014);
    [-0.34, -0.22, 0.22, 0.34].forEach((k) => {
      const b = new T.Mesh(new T.CylinderGeometry(0.016, 0.018, 0.02, 20), inox);
      b.rotation.x = Math.PI / 2;
      b.position.set(W * k, ctrlY, frente + 0.022);
      g.add(b);
    });
    // porta: moldura de inox + vidro preto + janela
    const portaH = H - ctrlH - 0.03, portaW = W - 0.02, portaD = 0.03;
    const portaY = 0.01 + portaH / 2;
    const zPorta = frente + portaD / 2;
    add(portaW, portaH, portaD, inoxEsc, 0, portaY, zPorta);
    add(portaW - 0.03, portaH - 0.11, 0.006, vidro, 0, portaY - 0.025, frente + portaD + 0.003);
    add(portaW * 0.62, portaH * 0.42, 0.003, interno, 0, portaY - 0.035, frente + portaD + 0.0075);
    // puxador em barra, afastado da porta (2 apoios)
    const hy = portaY + portaH / 2 - 0.035, hz = frente + portaD + 0.045;
    const barra = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, portaW * 0.82, 20), inox);
    barra.rotation.z = Math.PI / 2;
    barra.position.set(0, hy, hz);
    g.add(barra);
    [-1, 1].forEach((s) => add(0.018, 0.018, 0.045, inox, s * portaW * 0.36, hy, frente + portaD + 0.0225));
    // fresta de ventilação embaixo
    add(portaW * 0.9, 0.006, 0.004, preto, 0, 0.006, frente + 0.002);
    return g;
  }

  function buildDecorLavaLoucas(W, H, D, mats) {
    const g = new T.Group();
    const toeH = 0.09;
    const bodyH = H - toeH;
    const body = decorRoundedBox(W, D, bodyH, 0.012, mats.main); body.position.y = toeH; g.add(body);
    const toe = decorBoxMesh(W * 0.94, toeH * 0.8, 0.02, mats.glass); toe.position.set(0, toeH * 0.4, D / 2 - 0.02); g.add(toe);
    decorAddControlStrip(g, W * 0.9, 0.05, 0.02, 0, toeH + bodyH - 0.03, D / 2 + 0.01, mats.detail, mats.display, 5);
    const doorH = bodyH - 0.12, doorW = W - 0.05, doorD = 0.02, doorY = toeH + doorH / 2 + 0.02;
    const door = decorBoxMesh(doorW, doorH, doorD, mats.main); door.position.set(0, doorY, D / 2 + doorD / 2); g.add(door);
    for (let i = 0; i < 3; i++) {
      const line = decorBoxMesh(doorW * 0.86, 0.006, 0.006, mats.detail);
      line.position.set(0, doorY - doorH * 0.28 + i * doorH * 0.22, D / 2 + doorD + 0.004);
      g.add(line);
    }
    const handle = decorBoxMesh(doorW * 0.5, 0.018, 0.025, mats.chrome);
    handle.position.set(0, doorY + doorH / 2 - 0.025, D / 2 + doorD + 0.014);
    g.add(handle);
    return g;
  }

  function buildDecorPia(W, H, D, mats) {
    const g = new T.Group();
    const counterT = 0.03;
    const basinW = W * 0.78, basinD = D * 0.62, basinH = Math.max(0.1, Math.min(0.2, H * 0.9));
    const counter = decorCounterWithCutout(W, D, counterT, basinW + 0.02, basinD + 0.02, mats.counter); g.add(counter);
    const basin = decorBoxMesh(basinW, basinH, basinD, mats.main); basin.position.set(0, -basinH / 2 - 0.005, 0); g.add(basin);
    const rim = decorRoundedBox(basinW + 0.02, basinD + 0.02, 0.008, 0.01, mats.chrome); rim.position.y = -0.004; g.add(rim);
    const fct = decorFaucet(mats.chrome, Math.min(0.22, H * 1.05 || 0.2), 0.13);
    fct.position.set(0, 0, -D * 0.32);
    g.add(fct);
    return g;
  }

  // PIA FARM COM AVENTAL (2026-10-25, Matt, com foto de referência: "deixa
  // uma farm de 9 de altura que vai pra fora (novo desenho) e fica
  // centralizada nessa frente falsa. ao colocar o countertop ele fica aberto
  // na frente"). Cuba de cerâmica branca: o AVENTAL (h = altura toda da
  // peça, 9") fica 45 mm à frente da caixa (passa da frente falsa), a cuba
  // vai pra trás e a torneira fica na pedra, atrás. O aro de cima
  // (decorRim) é o que a bancada recorta — aberto na frente (portal-30).
  function buildDecorFarmAvental(W, H, D, mats) {
    const g = new T.Group();
    const ceram = new T.MeshStandardMaterial({ color: 0xf5f4f0, roughness: 0.28, metalness: 0.0 });
    const dentro = new T.MeshStandardMaterial({ color: 0xe4e2dc, roughness: 0.4, metalness: 0.0 });
    const add = (w, h, d, mat, x, y, z) => {
      const m = new T.Mesh(new T.BoxGeometry(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001)), mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    const t = 0.02;                                  // parede da cuba
    const frente = D / 2 + 0.045;                    // face do avental
    const bd = Math.min(Math.max(0.3, D * 0.72), D); // profundidade da cuba
    const tras = frente - bd;
    add(W, H, 0.025, ceram, 0, H / 2, frente - 0.0125);                 // avental
    add(W, H, t, ceram, 0, H / 2, tras + t / 2);                        // parede de trás
    add(t, H, bd - 0.025 - t, ceram, -W / 2 + t / 2, H / 2, (frente - 0.025 + tras + t) / 2);
    add(t, H, bd - 0.025 - t, ceram, W / 2 - t / 2, H / 2, (frente - 0.025 + tras + t) / 2);
    add(W - 2 * t, t, bd - 0.025 - t, dentro, 0, t / 2, (frente - 0.025 + tras + t) / 2);   // fundo
    const ralo = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.003, 24), mats.chrome);
    ralo.position.set(0, t + 0.002, (frente + tras) / 2 - 0.03);
    g.add(ralo);
    // aro de cima (só referência do recorte da pedra — fininho, mesma cor)
    const aro = add(W, 0.004, bd, ceram, 0, H - 0.002, frente - bd / 2);
    aro.visible = false;
    aro.userData.decorRim = true;
    // torneira atrás da cuba, na altura da pedra (migration 240: o topo da
    // cuba fica 20 mm acima da frente falsa, ~20 mm abaixo do tampo)
    const fct = decorFaucet(mats.chrome, 0.24, 0.17);
    fct.position.set(0, H + 0.02, tras - 0.045);
    g.add(fct);
    return g;
  }

  function buildDecorFarmPia(W, H, D, mats) {
    const g = new T.Group();
    const apronH = H * 0.75;
    const counterT = 0.03;
    const apron = decorBoxMesh(W * 0.92, apronH, 0.05, mats.main); apron.position.set(0, apronH / 2, D / 2 - 0.02); g.add(apron);
    const basinW = W * 0.8, basinD = D * 0.68, basinH = apronH * 0.75;
    const counter = decorCounterWithCutout(W, D, counterT, basinW + 0.02, basinD + 0.02, mats.counter);
    counter.position.y = apronH; g.add(counter);
    const basin = decorBoxMesh(basinW, basinH, basinD, mats.detail);
    basin.position.set(0, apronH - counterT - basinH / 2 + 0.01, -0.01);
    g.add(basin);
    const fct = decorFaucet(mats.chrome, Math.min(0.24, apronH * 1.1), 0.15);
    fct.position.set(0, apronH, -D * 0.28);
    g.add(fct);
    return g;
  }

  function buildDecorLixeiraDupla(W, H, D, mats) {
    const g = new T.Group();
    // SÓ o carrinho puxa-saco (sem gabinete/porta em volta) — cópia fiel
    // de js/viewer3d.js (ver comentário lá pro histórico completo).
    const platformW = W * 0.92;
    const platformD = D * 0.85;
    const platformT = Math.min(0.03, H * 0.08);
    const platform = decorTaperedBox(platformW, platformT, platformD, 1, mats.cabinetFront);
    platform.position.set(0, 0, 0);
    g.add(platform);

    const binWTop = platformW * 0.42;
    const binDTop = platformD * 0.86;
    const binGap = platformW * 0.12;
    // 27/08: mesmo ajuste de js/viewer3d.js — carrinho baixo demais vs.
    // a foto real (Häfele Wood Double Waste Bin). Ver comentário lá.
    const binH = Math.min(binWTop * 2.3, H * 0.78);
    const railT = 0.01;
    const railH = binH + 0.04;
    const railD = platformD * 0.92;
    [-1, 1].forEach((side) => {
      const rail = decorTaperedBox(railT, railH, railD, 1, mats.chrome);
      rail.position.set(side * (platformW / 2 + railT / 2), platformT, 0);
      g.add(rail);
    });

    [-1, 1].forEach((side) => {
      const bx = side * (binWTop / 2 + binGap / 2);
      const bin = decorTaperedBox(binWTop, binH, binDTop, 0.72, mats.binPlastic);
      bin.position.set(bx, platformT, 0);
      g.add(bin);
      const rim = decorTaperedBox(binWTop * 1.08, 0.014, binDTop * 1.08, 1, mats.binPlastic);
      rim.position.set(bx, platformT + binH, 0);
      g.add(rim);
    });

    const bracket = new T.Mesh(new T.CylinderGeometry(0.007, 0.007, platformW + 2 * railT, 10), mats.chrome);
    bracket.rotation.z = Math.PI / 2;
    bracket.position.set(0, platformT + railH - 0.02, -railD / 2);
    g.add(bracket);
    return g;
  }


  function buildDecorCooktop(W, H, D, mats) {
    const g = new T.Group();
    // Placa de vidro/cerâmica com 4 bocas + controles touch no topo — sem
    // gabinete embaixo (encaixa no recorte de bancada que o próprio usuário
    // já modela). H não estica a peça — é só a espessura real do vidro
    // (fixa e pequena); se o módulo for mais "alto" que isso, sobra vão
    // embaixo/acima, e tudo bem (mesma lógica da lixeira dupla).
    const platformW = W * 0.96;
    const plateD = D * 0.90;
    const plateT = Math.min(0.012, Math.max(0.006, H * 0.3));
    const plate = decorRoundedBox(platformW, plateD, plateT, 0.012, mats.glass);
    plate.position.set(0, 0, 0);
    g.add(plate);

    const burnerR = Math.min(platformW, plateD) * 0.13;
    const offX = platformW * 0.24, offZ = plateD * 0.20;
    [-1, 1].forEach((rz) => {
      [-1, 1].forEach((cx) => {
        const ring = decorFlatRing(burnerR, burnerR * 0.09, mats.detail);
        ring.position.set(cx * offX, plateT + 0.0015, rz * offZ);
        g.add(ring);
        const innerRing = decorFlatRing(burnerR * 0.55, burnerR * 0.06, mats.detail);
        innerRing.position.set(cx * offX, plateT + 0.0015, rz * offZ);
        g.add(innerRing);
      });
    });

    const dispW = platformW * 0.22, dispD = plateD * 0.10;
    const disp = decorBoxMesh(dispW, 0.0015, dispD, mats.display);
    disp.position.set(0, plateT + 0.002, plateD / 2 - plateD * 0.13);
    g.add(disp);
    const btnCount = 4, btnSize = Math.min(0.018, plateD * 0.05);
    let bx = -btnSize * (btnCount - 1);
    for (let i = 0; i < btnCount; i++) {
      const b = decorBoxMesh(btnSize, 0.0012, btnSize, mats.detail);
      b.position.set(bx, plateT + 0.0018, plateD / 2 - plateD * 0.045);
      g.add(b);
      bx += btnSize * 2;
    }

    return g;
  }

  function buildDecorCoifa(W, H, D, mats) {
    const g = new T.Group();
    // Coifa de parede: corpo/redoma embaixo (y=0 = base do corpo, altura
    // de instalação típica acima do cooktop) + duto cônico subindo até H
    // (topo, perto do teto). Diferente da lixeira: aqui H IMPORTA de
    // verdade — o duto precisa vencer o vão até o teto que o cliente
    // configurar.
    const bodyW = W * 0.94;
    const bodyD = D * 0.85;
    const bodyH = Math.min(H * 0.22, 0.16);
    const body = decorRoundedBox(bodyW, bodyD, bodyH, 0.015, mats.main);
    body.position.set(0, 0, 0);
    g.add(body);

    decorAddControlStrip(g, bodyW * 0.5, bodyH * 0.28, 0.012, 0, bodyH * 0.5, bodyD / 2, mats.detail, mats.display, 3);

    // duto cônico: largo perto do corpo, estreito perto do teto.
    // decorTaperedBox nativo é base(y=0)=estreita / topo(y=h)=larga — aqui
    // é o oposto, então invertemos com rotation.x=PI e compensamos
    // position.y (o pivô passa a ser a ponta ESTREITA, no topo; a ponta
    // LARGA fica pivô.y - ductH, que colocamos exatamente no topo do
    // corpo).
    const ductH = Math.max(0.05, H - bodyH);
    const ductWBottom = bodyW * 0.55;
    const ductDBottom = bodyD * 0.55;
    const ductTaper = 0.42;
    const duct = decorTaperedBox(ductWBottom, ductH, ductDBottom, ductTaper, mats.main);
    duct.rotation.x = Math.PI;
    duct.position.set(0, bodyH + ductH, 0);
    g.add(duct);

    return g;
  }

  function buildDecorSpiceRack(W, H, D, mats) {
    const g = new T.Group();
    // Carrinho porta-temperos "puxa-fora" de verdade (Matt mandou foto de
    // produto real, 27/08: "spice rack quero um assim" — tipo Rev-A-Shelf
    // 432, troca do desenho v1 de postes+potes): corpo estreito de madeira
    // (2 laterais + 4 prateleiras, a de cima com bandeja/aba baixa em vez
    // de trilho) + trilho de arame cromado em U na frente das 3
    // prateleiras de baixo + corrediça na base + mãozinhas de fixação na
    // frente. Solto, sem armário em volta — encaixa dentro do vão/armário
    // que o usuário já modela (mesmo princípio da lixeira dupla).
    const panelT = Math.min(0.014, Math.max(0.008, W * 0.09));
    const bodyD = D * 0.92;
    const shelfN = 4;
    const shelfT = 0.012;

    [-1, 1].forEach((side) => {
      const panel = decorBoxMesh(panelT, H, bodyD, mats.cabinetFront);
      panel.position.set(side * (W / 2 - panelT / 2), H / 2, 0);
      g.add(panel);
    });

    const innerW = Math.max(0.02, W - 2 * panelT);
    const lipH = 0.03;
    // Reserva lipH no topo pra bandeja da prateleira de cima NÃO furar o
    // teto do módulo (H) — a prateleira de cima fica embaixo da bandeja,
    // não no topo absoluto.
    const shelfSpan = Math.max(0.05, H - shelfT - lipH);
    const shelfGap = shelfSpan / (shelfN - 1);
    for (let i = 0; i < shelfN; i++) {
      const y = i * shelfGap + shelfT / 2;
      const isTop = i === shelfN - 1;
      const shelf = decorBoxMesh(innerW, shelfT, bodyD, mats.cabinetFront);
      shelf.position.set(0, y, 0);
      g.add(shelf);

      if (isTop) {
        const lip = decorBoxMesh(innerW, lipH, 0.01, mats.cabinetFront);
        lip.position.set(0, y + shelfT / 2 + lipH / 2, bodyD / 2 - 0.005);
        g.add(lip);
      } else {
        const railY = y + shelfT / 2 + 0.05;
        const railR = 0.004;
        const front = new T.Mesh(new T.CylinderGeometry(railR, railR, innerW * 0.94, 8), mats.chrome);
        front.rotation.z = Math.PI / 2;
        front.position.set(0, railY, bodyD / 2 - 0.01);
        g.add(front);
        [-1, 1].forEach((side) => {
          const ret = new T.Mesh(new T.CylinderGeometry(railR, railR, 0.10, 8), mats.chrome);
          ret.rotation.x = Math.PI / 2;
          ret.position.set(side * innerW * 0.47, railY, bodyD / 2 - 0.06);
          g.add(ret);
        });
      }
    }

    const slide = decorBoxMesh(W * 0.94, 0.02, bodyD * 0.9, mats.chrome);
    slide.position.set(0, 0.01, 0);
    g.add(slide);

    [0.08, H - 0.08].forEach((y) => {
      const bracket = decorBoxMesh(0.03, 0.05, 0.012, mats.detail);
      bracket.position.set(-W / 2 + 0.02, y, bodyD / 2 + 0.006);
      g.add(bracket);
    });

    return g;
  }


  function buildDecorLavaSeca(W, H, D, mats) {
    const g = new T.Group();
    // Máquina de lavar e secar — aparelho independente com corpo próprio
    // (como fogão/lava-louças, NÃO é peça solta pra dentro de um
    // armário): corpo com cantos arredondados, porta redonda com visor de
    // vidro, painel de controle + knobs no topo, pés.
    const footH = Math.min(0.02, H * 0.03);
    const bodyH = H - footH;
    const body = decorRoundedBox(W, D, bodyH, 0.02, mats.main);
    body.position.set(0, footH, 0);
    g.add(body);

    decorAddFeet(g, W, D, mats.detail, footH);

    const panelY = footH + bodyH * 0.90;
    decorAddControlStrip(g, W * 0.6, bodyH * 0.10, 0.02, 0, panelY, D / 2, mats.detail, mats.display, 5);
    decorAddControlPanelKnobs(g, W * 0.5, panelY, D / 2, mats.chrome, 2);

    const doorR = Math.min(W, bodyH) * 0.30;
    const doorY = footH + bodyH * 0.42;
    const doorZ = D / 2;
    const rim = new T.Mesh(new T.TorusGeometry(doorR, doorR * 0.12, 10, 24), mats.chrome);
    rim.position.set(0, doorY, doorZ + 0.005);
    g.add(rim);
    const glass = new T.Mesh(new T.CylinderGeometry(doorR * 0.85, doorR * 0.85, 0.02, 24), mats.glass);
    glass.rotation.x = Math.PI / 2;
    glass.position.set(0, doorY, doorZ + 0.01);
    g.add(glass);
    const drumRing = new T.Mesh(new T.TorusGeometry(doorR * 0.7, doorR * 0.05, 8, 20), mats.detail);
    drumRing.position.set(0, doorY, doorZ + 0.012);
    g.add(drumRing);
    const handle = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, doorR * 0.5, 10), mats.chrome);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(doorR * 0.95, doorY, doorZ + 0.01);
    g.add(handle);

    return g;
  }

  // Porta e janela decorativas (migration 154) — cópia fiel dos builders de
  // js/viewer3d.js (ver comentário lá), pra não sair diferente na foto
  // realista. mats.main segue a cor do cliente (branco por padrão);
  // mats.blueGlass (vidro azulado da janela) é FIXO, não editável.
  function buildDecorPorta(W, H, D, mats) {
    const g = new T.Group();
    const slab = decorBoxMesh(W, H, D, mats.main);
    slab.position.set(0, H / 2, 0);
    g.add(slab);

    const trimW = Math.min(0.035, W * 0.06);
    const trimD = 0.008;
    const panelInsetX = W * 0.12;
    const panelW = Math.max(0.05, W - panelInsetX * 2);
    const panelGap = H * 0.05;
    const panelH = Math.max(0.05, (H - panelGap * 3) / 2);
    for (let i = 0; i < 2; i++) {
      const py = panelGap + panelH / 2 + i * (panelH + panelGap);
      const pTop = decorBoxMesh(panelW, trimW, trimD, mats.detail);
      pTop.position.set(0, py + panelH / 2 - trimW / 2, D / 2 + trimD / 2); g.add(pTop);
      const pBottom = decorBoxMesh(panelW, trimW, trimD, mats.detail);
      pBottom.position.set(0, py - panelH / 2 + trimW / 2, D / 2 + trimD / 2); g.add(pBottom);
      const pLeft = decorBoxMesh(trimW, panelH, trimD, mats.detail);
      pLeft.position.set(-panelW / 2 + trimW / 2, py, D / 2 + trimD / 2); g.add(pLeft);
      const pRight = decorBoxMesh(trimW, panelH, trimD, mats.detail);
      pRight.position.set(panelW / 2 - trimW / 2, py, D / 2 + trimD / 2); g.add(pRight);
    }

    const handle = decorBoxMesh(0.02, H * 0.28, 0.03, mats.chrome);
    handle.position.set(W / 2 - 0.05, H * 0.5, D / 2 + 0.02);
    g.add(handle);

    return g;
  }

  function buildDecorJanela(W, H, D, mats) {
    const g = new T.Group();
    const frameT = Math.max(0.03, Math.min(0.06, W * 0.08, H * 0.08));
    const mullionT = Math.max(0.02, Math.min(0.035, W * 0.045));
    const glassD = Math.max(0.006, D * 0.3);

    const top = decorBoxMesh(W, frameT, D, mats.main);
    top.position.set(0, H - frameT / 2, 0); g.add(top);
    const bottom = decorBoxMesh(W, frameT, D, mats.main);
    bottom.position.set(0, frameT / 2, 0); g.add(bottom);
    const innerH = Math.max(0.02, H - frameT * 2);
    const left = decorBoxMesh(frameT, innerH, D, mats.main);
    left.position.set(-W / 2 + frameT / 2, H / 2, 0); g.add(left);
    const right = decorBoxMesh(frameT, innerH, D, mats.main);
    right.position.set(W / 2 - frameT / 2, H / 2, 0); g.add(right);

    const innerW = Math.max(0.02, W - frameT * 2);
    const vMullion = decorBoxMesh(mullionT, innerH, D, mats.main);
    vMullion.position.set(0, H / 2, 0); g.add(vMullion);
    const hMullion = decorBoxMesh(innerW, mullionT, D, mats.main);
    hMullion.position.set(0, H / 2, 0); g.add(hMullion);

    const paneW = Math.max(0.01, (innerW - mullionT) / 2);
    const paneH = Math.max(0.01, (innerH - mullionT) / 2);
    const cx = mullionT / 2 + paneW / 2;
    const cy = mullionT / 2 + paneH / 2;
    [[-cx, cy], [cx, cy], [-cx, -cy], [cx, -cy]].forEach(([dx, dy]) => {
      const pane = decorBoxMesh(paneW * 0.92, paneH * 0.92, glassD, mats.blueGlass);
      pane.position.set(dx, H / 2 + dy, 0);
      g.add(pane);
    });

    const sillW = W + frameT * 1.3, sillT = frameT * 0.5, sillD = D * 1.4;
    const sill = decorBoxMesh(sillW, sillT, sillD, mats.main);
    sill.position.set(0, sillT / 2, D / 2 - sillD / 2 + D * 0.1);
    g.add(sill);

    return g;
  }

  // Bloco — Cor da Parede (2026-09-11) — cópia fiel de js/viewer3d.js (ver
  // comentário grande lá): caixa lisa, cor SEMPRE fixa (nunca segue mats/
  // part.color — módulo sem module_colors de propósito), mesmo hex de
  // WALL_COLOR (js/viewer3d_composition.js) duplicado aqui — se mudar lá,
  // mudar em viewer3d.js e aqui também. Usa T (RenderFielLibs.THREE), igual
  // todo o resto deste arquivo, não THREE global.
  const BLOCO_PAREDE_COLOR = 0xf2efe8;
  function buildDecorBlocoParede(W, H, D) {
    const material = new T.MeshStandardMaterial({ color: BLOCO_PAREDE_COLOR, roughness: 0.95, metalness: 0.0 });
    const mesh = decorBoxMesh(W, H, D, material);
    mesh.position.y = H / 2;
    return mesh;
  }

  // ---------------------------------------------------------------------
  // ESTRUTURAS DE PAREDE (migration 200, 2026-10-14). Matt: "tomadas,
  // canos, interruptores, alarmes, exaustao, ventilacao, campainhas. tudo
  // que vai conectado na parede, funciona como um modulo". Mesmo padrão dos
  // outros DECOR_BUILDERS: grupo com base em y=0, centrado em X/Z, frente
  // pra +Z — a COSTA (−D/2) encosta na parede. Cores FIXAS no código (placa
  // branca, cano cinza PVC): os módulos não têm module_colors de propósito.
  // CÓPIA FIEL em js/viewer3d.js (THREE) e js/photoreal.js (T) — mudou num,
  // muda no outro.
  // ---------------------------------------------------------------------
  function estruturaMats() {
    return {
      placa: new T.MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.42, metalness: 0.0 }),
      face: new T.MeshStandardMaterial({ color: 0xecebe5, roughness: 0.5, metalness: 0.0 }),
      furo: new T.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.7, metalness: 0.0 }),
      cinza: new T.MeshStandardMaterial({ color: 0x8d9196, roughness: 0.5, metalness: 0.2 }),
      tela: new T.MeshStandardMaterial({ color: 0x15301f, emissive: 0x2ecc71, emissiveIntensity: 0.35, roughness: 0.4 }),
      luz: new T.MeshStandardMaterial({ color: 0xffb347, emissive: 0xffa21f, emissiveIntensity: 0.6, roughness: 0.4 }),
      cromo: new T.MeshStandardMaterial({ color: 0xd7dadd, metalness: 0.9, roughness: 0.18 }),
      grelha: new T.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.55, metalness: 0.05 }),
      fundo: new T.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.8, metalness: 0.0 }),
      pvc: new T.MeshStandardMaterial({ color: 0xd9dbdd, roughness: 0.45, metalness: 0.05 })
    };
  }

  // Placa encostada na parede: espessura t, costa em z = −D/2.
  function estruturaPlaca(g, W, H, D, t, mat) {
    const p = decorBoxMesh(W, H, t, mat);
    p.position.set(0, H / 2, -D / 2 + t / 2);
    g.add(p);
    return -D / 2 + t; // z da FRENTE da placa
  }

  function buildDecorTomada(W, H, D) {
    const m = estruturaMats();
    const g = new T.Group();
    const zf = estruturaPlaca(g, W, H, D, Math.min(D * 0.5, 0.006), m.placa);
    const relD = Math.max(0.002, Math.min(D * 0.5, 0.005));
    const relW = W * 0.5, relH = H * 0.27;
    [H * 0.69, H * 0.31].forEach((cy) => {
      const rel = decorBoxMesh(relW, relH, relD, m.face);
      rel.position.set(0, cy, zf + relD / 2);
      g.add(rel);
      const zFuro = zf + relD + 0.0004;
      // 2 fendas verticais + furo do terra (padrão americano)
      [-relW * 0.22, relW * 0.22].forEach((dx, i) => {
        const fenda = decorBoxMesh(relW * 0.07, relH * (i ? 0.42 : 0.34), 0.0008, m.furo);
        fenda.position.set(dx, cy + relH * 0.12, zFuro);
        g.add(fenda);
      });
      const terra = new T.Mesh(new T.CylinderGeometry(relW * 0.075, relW * 0.075, 0.0008, 14), m.furo);
      terra.rotation.x = Math.PI / 2;
      terra.position.set(0, cy - relH * 0.24, zFuro);
      g.add(terra);
    });
    // parafuso central
    const par = new T.Mesh(new T.CylinderGeometry(W * 0.045, W * 0.045, 0.001, 12), m.cinza);
    par.rotation.x = Math.PI / 2;
    par.position.set(0, H / 2, zf + 0.0005);
    g.add(par);
    return g;
  }

  function buildDecorInterruptor(W, H, D) {
    const m = estruturaMats();
    const g = new T.Group();
    const zf = estruturaPlaca(g, W, H, D, Math.min(D * 0.5, 0.006), m.placa);
    // tecla basculante (rocker), levemente inclinada
    const tD = Math.max(0.002, Math.min(D * 0.5, 0.006));
    // vão cinza em volta da tecla — sem ele, tecla branca some na placa branca
    const vao = decorBoxMesh(W * 0.54, H * 0.68, 0.001, m.cinza);
    vao.position.set(0, H / 2, zf + 0.0005);
    g.add(vao);
    const tecla = decorBoxMesh(W * 0.48, H * 0.62, tD, m.face);
    tecla.position.set(0, H / 2, zf + tD / 2);
    tecla.rotation.x = -0.07;
    g.add(tecla);
    const led = decorBoxMesh(W * 0.08, H * 0.03, 0.001, m.luz);
    led.position.set(0, H / 2 - H * 0.24, zf + tD + 0.0006);
    g.add(led);
    return g;
  }

  function buildDecorCampainha(W, H, D) {
    const m = estruturaMats();
    const g = new T.Group();
    const zf = estruturaPlaca(g, W, H, D, Math.min(D * 0.45, 0.008), m.placa);
    const r = Math.min(W, H) * 0.24;
    const prof = Math.max(0.002, D - (zf + D / 2));
    const aro = new T.Mesh(new T.CylinderGeometry(r * 1.25, r * 1.25, prof * 0.5, 24), m.cromo);
    aro.rotation.x = Math.PI / 2;
    aro.position.set(0, H * 0.55, zf + prof * 0.25);
    g.add(aro);
    const botao = new T.Mesh(new T.CylinderGeometry(r, r, prof, 24), m.luz);
    botao.rotation.x = Math.PI / 2;
    botao.position.set(0, H * 0.55, zf + prof / 2);
    g.add(botao);
    return g;
  }

  function buildDecorAlarme(W, H, D) {
    const m = estruturaMats();
    const g = new T.Group();
    const zf = estruturaPlaca(g, W, H, D, D * 0.8, m.placa);
    const tela = decorBoxMesh(W * 0.62, H * 0.2, 0.002, m.tela);
    tela.position.set(0, H * 0.78, zf + 0.001);
    g.add(tela);
    // teclado 3 × 4
    const bw = W * 0.14, bh = H * 0.1, bd = Math.max(0.002, D * 0.15);
    for (let lin = 0; lin < 4; lin++) {
      for (let col = 0; col < 3; col++) {
        const b = decorBoxMesh(bw, bh, bd, m.cinza);
        b.position.set((col - 1) * bw * 1.45, H * 0.56 - lin * bh * 1.4, zf + bd / 2);
        g.add(b);
      }
    }
    const led = decorBoxMesh(W * 0.05, W * 0.05, 0.002, m.luz);
    led.position.set(W * 0.38, H * 0.78, zf + 0.001);
    g.add(led);
    return g;
  }

  // Grelha com N aletas horizontais inclinadas dentro de uma moldura.
  function estruturaGrelha(g, W, H, D, m, passo) {
    const frameT = Math.max(0.012, Math.min(0.03, W * 0.08, H * 0.08));
    const fd = Math.max(0.004, D);
    const zc = 0;
    const top = decorBoxMesh(W, frameT, fd, m.grelha); top.position.set(0, H - frameT / 2, zc); g.add(top);
    const bot = decorBoxMesh(W, frameT, fd, m.grelha); bot.position.set(0, frameT / 2, zc); g.add(bot);
    const innerH = Math.max(0.004, H - 2 * frameT);
    const innerW = Math.max(0.004, W - 2 * frameT);
    const l = decorBoxMesh(frameT, innerH, fd, m.grelha); l.position.set(-W / 2 + frameT / 2, H / 2, zc); g.add(l);
    const r = decorBoxMesh(frameT, innerH, fd, m.grelha); r.position.set(W / 2 - frameT / 2, H / 2, zc); g.add(r);
    // fundo escuro (o "buraco" atrás das aletas)
    const fundo = decorBoxMesh(innerW, innerH, 0.002, m.fundo);
    fundo.position.set(0, H / 2, -fd / 2 + 0.001);
    g.add(fundo);
    const n = Math.max(2, Math.floor(innerH / passo));
    const esp = innerH / n;
    for (let i = 0; i < n; i++) {
      const aleta = decorBoxMesh(innerW, Math.max(0.002, esp * 0.18), Math.max(0.003, fd * 0.75), m.grelha);
      aleta.position.set(0, frameT + esp * (i + 0.5), zc);
      aleta.rotation.x = 0.6;
      g.add(aleta);
    }
    return { innerW, innerH, frameT };
  }

  function buildDecorVentilacao(W, H, D) {
    const m = estruturaMats();
    const g = new T.Group();
    estruturaGrelha(g, W, H, D, m, 0.016);
    return g;
  }

  function buildDecorExaustao(W, H, D) {
    const m = estruturaMats();
    const g = new T.Group();
    const info = estruturaGrelha(g, W, H, D, m, 0.022);
    // hélice atrás da grelha (só sugestão de exaustor)
    const raio = Math.min(info.innerW, info.innerH) * 0.4;
    const cubo = new T.Mesh(new T.CylinderGeometry(raio * 0.18, raio * 0.18, 0.004, 16), m.cinza);
    cubo.rotation.x = Math.PI / 2;
    cubo.position.set(0, H / 2, -D / 2 + 0.004);
    g.add(cubo);
    for (let i = 0; i < 4; i++) {
      const pa = decorBoxMesh(raio * 0.32, raio * 0.95, 0.002, m.cinza);
      pa.position.set(0, H / 2, -D / 2 + 0.004);
      pa.rotation.z = i * Math.PI / 2 + 0.35;
      pa.translateY(raio * 0.5);
      g.add(pa);
    }
    return g;
  }

  // Cano: em pé (H ≥ W) → diâmetro = W, comprimento = H; deitado (W > H) →
  // diâmetro = H, comprimento = W. Fica no MEIO da profundidade D (D maior
  // que o diâmetro = cano afastado da parede, como numa abraçadeira).
  function buildDecorCano(W, H, D) {
    const m = estruturaMats();
    const g = new T.Group();
    const emPe = H >= W;
    const diam = Math.max(0.006, Math.min(emPe ? W : H, D));
    const comp = Math.max(0.006, emPe ? H : W);
    // a LUVA é o diâmetro externo (cabe exatamente na caixa); o tubo é ~13% mais fino
    const rLuva = diam / 2, r = rLuva / 1.15;
    const tubo = new T.Mesh(new T.CylinderGeometry(r, r, comp, 20), m.pvc);
    const luvaComp = Math.min(comp * 0.08, diam * 1.2);
    const luvas = [-1, 1].map(() => new T.Mesh(new T.CylinderGeometry(rLuva, rLuva, luvaComp, 20), m.pvc));
    if (emPe) {
      tubo.position.set(0, comp / 2, 0);
      luvas[0].position.set(0, luvaComp / 2, 0);
      luvas[1].position.set(0, comp - luvaComp / 2, 0);
    } else {
      [tubo].concat(luvas).forEach((o) => { o.rotation.z = Math.PI / 2; });
      tubo.position.set(0, H / 2, 0);
      luvas[0].position.set(-comp / 2 + luvaComp / 2, H / 2, 0);
      luvas[1].position.set(comp / 2 - luvaComp / 2, H / 2, 0);
    }
    g.add(tubo); luvas.forEach((l) => g.add(l));
    return g;
  }

  // Cano SAINDO da parede (2026-10-14, Matt: "quero um pipe saindo pra fora
  // da parede. no sentido contrario desse que vem do chao") — espera de
  // água/esgoto. Eixo na PROFUNDIDADE: comprimento = D (quanto sai da
  // parede), diâmetro = menor entre W e H. Canopla (espelho) encostada na
  // parede + tubo + luva/tampa na ponta. Mesma cópia em viewer3d/photoreal.
  function buildDecorCanoSaida(W, H, D) {
    const m = estruturaMats();
    const g = new T.Group();
    const diam = Math.max(0.006, Math.min(W, H));
    const rLuva = diam / 2, r = rLuva / 1.15;
    const comp = Math.max(0.006, D);
    const cy = H / 2;
    // canopla: disco fino encostado na parede (cabe na caixa W×H)
    const espT = Math.min(0.004, comp * 0.15);
    const esp = new T.Mesh(new T.CylinderGeometry(Math.min(W, H) / 2, Math.min(W, H) / 2, espT, 24), m.placa);
    esp.rotation.x = Math.PI / 2;
    esp.position.set(0, cy, -comp / 2 + espT / 2);
    g.add(esp);
    const tubo = new T.Mesh(new T.CylinderGeometry(r * 0.7, r * 0.7, comp, 20), m.pvc);
    tubo.rotation.x = Math.PI / 2;
    tubo.position.set(0, cy, 0);
    g.add(tubo);
    const luvaComp = Math.min(comp * 0.25, diam * 0.9);
    const luva = new T.Mesh(new T.CylinderGeometry(rLuva * 0.85, rLuva * 0.85, luvaComp, 20), m.pvc);
    luva.rotation.x = Math.PI / 2;
    luva.position.set(0, cy, comp / 2 - luvaComp / 2);
    g.add(luva);
    const tampa = new T.Mesh(new T.CylinderGeometry(rLuva * 0.6, rLuva * 0.6, 0.002, 20), m.fundo);
    tampa.rotation.x = Math.PI / 2;
    tampa.position.set(0, cy, comp / 2 - 0.0012);
    g.add(tampa);
    return g;
  }

  // Abertura na parede (porta/janela "buraco") — 2026-10-14, Matt: "nao
  // consigo selecionar pra mexer nessa abertura". A abertura virou um
  // MÓDULO de parede (wall_structure abertura_porta/abertura_janela,
  // migration 202) e o recorte da parede segue o slot
  // (projectWallOpeningsWithSlots, portal-08). Este desenho é só a "tela"
  // de clique: um plano do tamanho do vão, na face da parede, com material
  // INVISÍVEL (material.visible=false — o Raycaster olha object.visible,
  // então continua clicável/arrastável, mesmo truque do estilo de face
  // 'nenhum'). Nada aparece na foto realista.
  function buildDecorAbertura(W, H, D) {
    const g = new T.Group();
    const mat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
    mat.visible = false;
    const tela = new T.Mesh(new T.BoxGeometry(Math.max(W, 0.01), Math.max(H, 0.01), Math.max(Math.min(D, 0.01), 0.002)), mat);
    tela.position.set(0, H / 2, -D / 2 + 0.002);
    g.add(tela);
    return g;
  }

  // CAIXOTE DE GAVETA COMPRADO — Hardwood Dovetail (migration 203,
  // 2026-10-15): peça ÚNICA no cadastro (item comprado), mas desenhada OCA —
  // 2 laterais + frente + traseira em 5/8" e fundo de 1/4" um pouco acima da
  // base, madeira birch clara (cor FIXA: o caixote não tem papel de cor).
  // Mesmo padrão dos DECOR_BUILDERS: base em y=0, centrado em X/Z.
  // CÓPIA FIEL em js/viewer3d.js (THREE) e js/photoreal.js (T).
  // ---- VEIO DE BIRCH DA GAVETA DOVETAIL (2026-10-25, Matt: "textura muito
  // fraca, deve mostrar mais o birch, mais amarela queimada" + foto real) ----
  // Antes: cor chapada. Agora: fibra reta de birch desenhada num canvas (sem
  // arquivo de imagem — funciona igual no portal e no ERP), repetindo sem
  // emenda, em escala real (a imagem cobre 600 x 150 mm) e com a fibra sempre
  // no lado comprido de cada face. Cópia IGUAL em viewer3d.js e photoreal.js.
  const BIRCH_TILE_U = 0.60, BIRCH_TILE_V = 0.15; // metros cobertos pela imagem (comprimento x altura)
  let birchCanvasCache = null;
  function birchCanvas() {
    if (birchCanvasCache) return birchCanvasCache;
    const CW = 1024, CH = 256;
    const cv = document.createElement('canvas');
    cv.width = CW; cv.height = CH;
    const g = cv.getContext('2d');
    const img = g.createImageData(CW, CH);
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const TAU = Math.PI * 2;
  // ondas periódicas (nº inteiro de ciclos -> repete sem emenda)
    const ondasX = [1, 2, 3, 5].map((k) => ({ k, a: rnd() * TAU, amp: 1 / k }));
    const faixas = [3, 5, 7, 11, 17, 29].map((k) => ({ k, a: rnd() * TAU, amp: 1 / Math.sqrt(k) }));
    const fibra = new Float32Array(CH);
    for (let y = 0; y < CH; y++) fibra[y] = rnd();
    const base = [226, 182, 120], escuro = [196, 140, 76], claro = [240, 210, 160];
    for (let x = 0; x < CW; x++) {
      let w = 0;
      ondasX.forEach((o) => { w += o.amp * Math.sin(TAU * o.k * x / CW + o.a); });
      for (let y = 0; y < CH; y++) {
        const yy = y / CH + 0.006 * w;
        let f = 0;
        faixas.forEach((o) => { f += o.amp * Math.sin(TAU * o.k * yy + o.a); });
        f = f / 1.6;                                   // ~ -1..1
        const anel = Math.pow(0.5 + 0.5 * Math.sin(TAU * 41 * yy + 3 * f), 6);   // linha fina do anel
        let t = 0.5 + 0.20 * f;                        // faixa larga clara/escura
        t = Math.min(1, Math.max(0, t + 0.16 * anel));
        const fy = fibra[(y + Math.round(2 * w) + CH) % CH];
        const poro = (fy > 0.93 ? 0.10 : 0) + (fy - 0.5) * 0.05;
        const i = (y * CW + x) * 4;
        for (let c = 0; c < 3; c++) {
          let v = t < 0.5 ? claro[c] + (base[c] - claro[c]) * (t / 0.5) : base[c] + (escuro[c] - base[c]) * ((t - 0.5) / 0.5);
          v *= 1 - poro;
          img.data[i + c] = Math.max(0, Math.min(255, v));
        }
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    birchCanvasCache = cv;
    return cv;
  }
  let birchTexCache = null;
  function birchTexture(THREE) {
    if (birchTexCache) return birchTexCache;
    const t = new THREE.CanvasTexture(birchCanvas());
    if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace; else if ('encoding' in t) t.encoding = THREE.sRGBEncoding;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / BIRCH_TILE_U, 1 / BIRCH_TILE_V);
    birchTexCache = t;
    return t;
  }
  // UV em METROS por face, com a fibra correndo no eixo comprido da face
  function birchUV(geo, w, h, d) {
    const uv = geo.attributes.uv;
  // faces: px, nx (u=z, v=y) | py, ny (u=x, v=z) | pz, nz (u=x, v=y)
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      const [a, b] = dims[f];
      const girar = b > a; // fibra sempre no lado mais comprido
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        const u0 = uv.getX(i), v0 = uv.getY(i);
        if (girar) uv.setXY(i, v0 * b, u0 * a); else uv.setXY(i, u0 * a, v0 * b);
      }
    }
    uv.needsUpdate = true;
  }

  // TRASH PULL-OUT DOVETAIL (migration 224, 2026-10-25 — Matt mandou a foto
  // do modelo: caixa dovetail de madeira com 2 baldes cinza, sai como gaveta).
  // Peça comprada (caixa com os baldes); a frente e a corrediça são da gaveta.
  // Local: base em y=0, centrado em X/Z, frente +Z (igual DECOR_BUILDERS).
  // Caixa: laterais retas, frente e fundo com o topo rebaixado em curva (por
  // onde o balde sai), pinos do dovetail nas quinas, fundo de compensado.
  // Spice Pull-out (migration 226, Matt 25/10 com foto): estrutura de
  // madeira estreita que desliza como gaveta — montante na frente (onde a
  // frente parafusa) e atrás, 3 bandejas com bordinha dos dois lados e a
  // corrediça na lateral de cima. Item comprado (SPICE-PO-06/09/12).
  function buildSpicePullout(W, H, D) {
    const g = new T.Group();
    const birchTex = birchTexture(T);
    const birch = new T.MeshStandardMaterial({ map: birchTex, roughness: 0.55, metalness: 0.0 });
    const fundoMat = new T.MeshStandardMaterial({ map: birchTex, color: 0xf0e2cc, roughness: 0.62, metalness: 0.0 });
    const aco = new T.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.35, metalness: 0.6 });
    const t = Math.min(0.018, W / 5, D / 8);          // montantes
    const tb = 0.012;                                   // fundo das bandejas
    const tl = 0.012, hl = Math.min(0.065, H / 8);      // bordinhas laterais
    const add = (w, h, d, mat, x, y, z, comFibra) => {
      const geo = new T.BoxGeometry(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001));
      if (comFibra) birchUV(geo, Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001));
      const m = new T.Mesh(geo, (mat));
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    // montantes de frente e de trás, altura toda
    add(W, H, t, birch, 0, H / 2, D / 2 - t / 2, true);
    add(W, H, t, birch, 0, H / 2, -D / 2 + t / 2, true);
    // 3 bandejas: embaixo, no meio e em cima
    const dIn = D - 2 * t;
    const alturas = [0.02, H * 0.45, Math.max(H * 0.45 + hl + 0.05, H - hl - 0.02)];
    alturas.forEach((y0) => {
      add(W, tb, dIn, fundoMat, 0, y0 + tb / 2, 0, true);
      add(tl, hl, dIn, birch, -W / 2 + tl / 2, y0 + hl / 2, 0, true);
      add(tl, hl, dIn, birch, W / 2 - tl / 2, y0 + hl / 2, 0, true);
    });
    // corrediça na lateral de cima (lado esquerdo), quase a profundidade toda
    const hc = 0.035, ec = 0.013;
    add(ec, hc, D * 0.92, aco, -W / 2 - ec / 2, H - hl / 2 - 0.02, 0, false);
    return g;
  }

  function buildLixeiraDovetail(W, H, D) {
    const g = new T.Group();
    const birchTex = birchTexture(T);
    const birch = new T.MeshStandardMaterial({ map: birchTex, roughness: 0.55, metalness: 0.0 });
    const fundoMat = new T.MeshStandardMaterial({ map: birchTex, color: 0xf0e2cc, roughness: 0.62, metalness: 0.0 });
    const pinoMat = new T.MeshStandardMaterial({ color: 0x5e3a1a, roughness: 0.75, metalness: 0.0 });
    const balde = new T.MeshStandardMaterial({ color: 0x6f7378, roughness: 0.55, metalness: 0.0 });
    const baldeDentro = new T.MeshStandardMaterial({ color: 0x55585c, roughness: 0.8, metalness: 0.0 });
    const t = Math.min(0.015875, W / 6, D / 6);
    const tf = 0.0127;
    const hb = Math.max(0.12, Math.min(0.30, H * 0.45));        // altura da caixa
    const add = (geo, mat, x, y, z, comFibra) => {
      if (comFibra) birchUV(geo, geo.parameters.width, geo.parameters.height, geo.parameters.depth);
      const m = new T.Mesh(geo, (mat));
      m.position.set(x, y, z);
      
      g.add(m);
      return m;
    };
    // laterais retas
    add(new T.BoxGeometry(t, hb, D), birch, -W / 2 + t / 2, hb / 2, 0, true);
    add(new T.BoxGeometry(t, hb, D), birch, W / 2 - t / 2, hb / 2, 0, true);
    // frente e fundo com o rebaixo em curva no meio (extrudado na espessura)
    const wi = W - 2 * t, baixo = hb * 0.55;
    const perfil = new T.Shape();
    perfil.moveTo(-wi / 2, 0); perfil.lineTo(wi / 2, 0); perfil.lineTo(wi / 2, hb);
    perfil.bezierCurveTo(wi * 0.28, hb, wi * 0.30, baixo, wi * 0.12, baixo);
    perfil.lineTo(-wi * 0.12, baixo);
    perfil.bezierCurveTo(-wi * 0.30, baixo, -wi * 0.28, hb, -wi / 2, hb);
    perfil.lineTo(-wi / 2, 0);
    [D / 2 - t, -D / 2].forEach((z0) => {
      const geo = new T.ExtrudeGeometry(perfil, { depth: t, bevelEnabled: false, curveSegments: 16 });
      const m = new T.Mesh(geo, (birch));
      m.position.set(0, 0, z0);
      
      g.add(m);
    });
    add(new T.BoxGeometry(wi, tf, D - 2 * t), fundoMat, 0, tf / 2, 0, true);
    // pinos do dovetail nas 4 quinas (topo de fibra da frente/fundo na face da lateral)
    const nPinos = Math.max(3, Math.round(hb / 0.03));
    const passo = hb / (nPinos * 2 - 1);
    [-1, 1].forEach((lado) => {
      [D / 2 - t / 2, -D / 2 + t / 2].forEach((zc) => {
        for (let i = 0; i < nPinos; i++) {
          const pm = new T.Mesh(new T.BoxGeometry(0.0006, passo, t * 0.92), pinoMat);
          pm.position.set(lado * (W / 2 + 0.0002), passo / 2 + i * 2 * passo, zc);
          g.add(pm);
        }
      });
    });
    // 2 baldes UM NA FRENTE E OUTRO ATRÁS (Matt 25/10: "não um ao lado do outro"), apoiados no fundo
    const folga = 0.008;
    const bw = Math.max(0.1, wi - 2 * folga), bd = Math.max(0.05, (D - 2 * t - 3 * folga) / 2);
    const bh = Math.max(hb + 0.05, Math.min(H - 0.015, 0.50));
    [-1, 1].forEach((lado) => {
      const cz = lado * (bd / 2 + folga / 2);
      const corpo = new T.Mesh(new T.BoxGeometry(bw * 0.94, bh - 0.02, bd * 0.94), (balde));
      corpo.position.set(0, tf + (bh - 0.02) / 2, cz);
      
      g.add(corpo);
      const aba = new T.Mesh(new T.BoxGeometry(bw, 0.02, bd), (balde));   // borda de cima
      aba.position.set(0, tf + bh - 0.01, cz);
      g.add(aba);
      const boca = new T.Mesh(new T.BoxGeometry(bw * 0.86, 0.002, bd * 0.86), baldeDentro); // fundo escuro visto de cima
      boca.position.set(0, tf + bh + 0.0005, cz);
      g.add(boca);
    });
    return g;
  }

  function buildGavetaDovetail(W, H, D) {
    const g = new T.Group();
    // Cor FIEL ao caixote de birch envernizado (Matt, 15/10: "mais cor"):
    // mel claro nas paredes, fundo um tom abaixo, pinos do dovetail no topo
    // de topo (end grain) mais escuros.
    const birchTex = birchTexture(T);
    const birch = new T.MeshStandardMaterial({ map: birchTex, roughness: 0.55, metalness: 0.0 });
    const birchFundo = new T.MeshStandardMaterial({ map: birchTex, color: 0xf0e2cc, roughness: 0.62, metalness: 0.0 }); // fundo de compensado, um tom abaixo
    const pinoMat = new T.MeshStandardMaterial({ color: 0x5e3a1a, roughness: 0.75, metalness: 0.0 });
    const t = Math.min(0.015875, W / 4, D / 4);
    const tf = 0.00635;
    const add = (w, h, d, x, y, z, mat) => {
      const geo = new T.BoxGeometry(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001));
      birchUV(geo, Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001));
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      g.add(m);
    };
    add(t, H, D, -W / 2 + t / 2, H / 2, 0, birch);                 // lateral esq.
    add(t, H, D, W / 2 - t / 2, H / 2, 0, birch);                  // lateral dir.
    add(W - 2 * t, H, t, 0, H / 2, D / 2 - t / 2, birch);          // frente
    add(W - 2 * t, H, t, 0, H / 2, -D / 2 + t / 2, birch);         // traseira
    add(W - 2 * t, tf, D - 2 * t, 0, Math.min(0.0127, H / 4) + tf / 2, 0, birchFundo); // fundo
    // "Rabos de andorinha" visíveis nas laterais, nos 4 cantos: pinos
    // alternados (topo da frente/traseira aparecendo na face da lateral).
    const nPinos = Math.max(2, Math.round(H / 0.03));
    const passo = H / (nPinos * 2 - 1);
    [-1, 1].forEach((lado) => {
      [D / 2 - t / 2, -D / 2 + t / 2].forEach((zc) => {
        for (let i = 0; i < nPinos; i++) {
          const pm = new T.Mesh(new T.BoxGeometry(0.0006, passo, t * 0.92), pinoMat);
          pm.position.set(lado * (W / 2 + 0.0002), passo / 2 + i * 2 * passo, zc);
          g.add(pm);
        }
      });
    });
    return g;
  }


  // WINE RACK COMPRADO (2026-10-18, Matt: "o wine rack vamos usar um item
  // comprado (amazon)" — foto de rack de bancada de bambu, 3 andares):
  // 4 postes + travessas laterais, em cada andar uma ripa baixa na frente e
  // uma mais alta atrás, garrafas deitadas com o gargalo pra frente.
  // Mesmo padrão dos DECOR_BUILDERS: base em y=0, centrado em X/Z, frente +Z.
  function buildDecorWineRack(W, H, D, mats) {
    const g = new T.Group();
    const madeira = new T.MeshStandardMaterial({ color: 0xc8935a, metalness: 0.02, roughness: 0.6 });
    const vidro = new T.MeshStandardMaterial({ color: 0x1d2a1f, metalness: 0.2, roughness: 0.18 });
    const lacre = new T.MeshStandardMaterial({ color: 0xb3202c, metalness: 0.1, roughness: 0.4 });
    const p = Math.min(0.022, W * 0.08);
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
      const poste = decorBoxMesh(p, H, p, madeira);
      poste.position.set(sx * (W / 2 - p / 2), H / 2, sz * (D / 2 - p / 2));
      g.add(poste);
    }));
    const andares = Math.max(1, Math.min(5, Math.round(H / 0.11)));
    const passo = H / andares;
    const innerW = Math.max(0.02, W - 2 * p);
    const r = 0.036;
    const nb = Math.max(1, Math.floor(innerW / (2 * r + 0.012)));
    const corpoL = D * 0.72, gargaloL = D * 0.26;
    for (let i = 0; i < andares; i++) {
      const y0 = i * passo + 0.012;
      [-1, 1].forEach((sx) => {
        const trav = decorBoxMesh(p * 0.8, 0.014, D - 2 * p, madeira);
        trav.position.set(sx * (W / 2 - p / 2), y0, 0);
        g.add(trav);
      });
      const frente = decorBoxMesh(innerW, 0.016, 0.02, madeira);
      frente.position.set(0, y0, D / 2 - 0.03);
      g.add(frente);
      const tras = decorBoxMesh(innerW, 0.016, 0.02, madeira);
      tras.position.set(0, y0 + 0.03, -D / 2 + 0.03);
      g.add(tras);
      const yb = y0 + 0.008 + r + 0.012;
      if (yb + r > (i + 1) * passo + 0.02 && i > 0) continue;
      for (let k = 0; k < nb; k++) {
        const x = -innerW / 2 + (innerW / nb) * (k + 0.5);
        const corpo = new T.Mesh(new T.CylinderGeometry(r, r, corpoL, 18), vidro);
        corpo.rotation.x = Math.PI / 2;
        corpo.position.set(x, yb, -D / 2 + corpoL / 2 + 0.01);
        g.add(corpo);
        const gargalo = new T.Mesh(new T.CylinderGeometry(r * 0.36, r * 0.75, gargaloL, 14), vidro);
        gargalo.rotation.x = Math.PI / 2;
        gargalo.position.set(x, yb, -D / 2 + corpoL + gargaloL / 2 + 0.01);
        g.add(gargalo);
        const tampa = new T.Mesh(new T.CylinderGeometry(r * 0.4, r * 0.4, 0.035, 12), lacre);
        tampa.rotation.x = Math.PI / 2;
        tampa.position.set(x, yb, -D / 2 + corpoL + gargaloL - 0.005);
        g.add(tampa);
      }
    }
    return g;
  }

  // SUPORTE EM L DO CABIDE DE CANTO (2026-11-16, closet canto 90°): item
  // comprado (foto do Matt) — chapinha de 2 furos parafusada embaixo da
  // prateleira, haste descendo e 2 encaixes ovais a 90° (um pra cada
  // cabide: +X e +Z). Sempre preto, igual ao cabide. Mesmo padrão dos
  // DECOR_BUILDERS: base em y=0, centrado em X/Z.
  function buildSuporteCabideCanto(W, H, D, mats, part) {
    const g = new T.Group();
    // cromado/dourado acompanha o cabide do módulo (12/12, migration 410)
    const fin = part && part.rod_finish;
    const preto = (fin && typeof rodMetalMaterial === 'function') ? rodMetalMaterial(T, false, fin)
      : new T.MeshStandardMaterial({ color: 0x111111, metalness: 0.35, roughness: 0.45 });
    // flange REDONDA de 3 parafusos (foto do Matt, 16/11) — os parafusos ficam
    // a 15 mm do centro (drilling.js collectSuporteCantoMarks), então Ø45
    const chapa = new T.Mesh(new T.CylinderGeometry(0.0225, 0.0225, 0.004, 28), preto);
    chapa.position.set(0, H - 0.002, 0);
    g.add(chapa);
    const colar = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 0.008, 20), preto);
    colar.position.set(0, H - 0.008, 0);
    g.add(colar);
    // suporte real tem 100 mm de altura (Matt, 16/11): o cabide (30 de altura) fica dos 100 pra cima,
    // então o centro do encaixe está 15 mm acima da ponta de baixo
    const yC = Math.min(0.015, H / 2);          // centro dos encaixes = centro do cabide
    const haste = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, Math.max(H - 0.005 - yC, 0.005), 16), preto);
    haste.position.set(0, (H - 0.005 + yC) / 2, 0);
    g.add(haste);
    const cubo = decorBoxMesh(0.024, 0.038, 0.024, preto);
    cubo.position.set(0, yC, 0);
    g.add(cubo);
    // encaixes ovais (tubo 30 × 15 por dentro): eixo em X e eixo em Z
    [0, 1].forEach((k) => {
      const enc = new T.Mesh(new T.CylinderGeometry(1, 1, 0.028, 20, 1, true), preto);
      const grupo = new T.Group();
      enc.rotation.z = Math.PI / 2;             // deita o eixo em X
      enc.scale.set(0.019, 1, 0.0115);          // oval: alto (Y) × estreito
      grupo.add(enc);
      grupo.position.set(k === 0 ? 0.014 + 0.012 : 0, yC, k === 0 ? 0 : 0.014 + 0.012);
      if (k === 1) grupo.rotation.y = -Math.PI / 2;  // eixo em Z, abrindo pra +Z
      g.add(grupo);
    });
    return g;
  }

  const DECOR_BUILDERS = {
    gaveta_dovetail: buildGavetaDovetail, lixeira_dovetail: buildLixeiraDovetail, spice_pullout: buildSpicePullout, // migration 226 (Spice) // migration 224 (Trash) // migration 203
    decor_fogao: buildDecorFogao,
    decor_microondas: buildDecorMicroondas,
    decor_forno_torre_duplo: buildDecorFornoTorreDuplo,
    decor_forno: buildDecorForno, // 27/10 (Base Stove)
    decor_lava_loucas: buildDecorLavaLoucas,
    decor_pia: (w, h, d, mats, part) => { const g = buildDecorPia(w, h, d, mats); return (part && part.model_path && window.LegnoDecorGLB) ? window.LegnoDecorGLB.vestePia(T, g, w, h, d, part) : g; }, // 24/12
    decor_farm_pia: buildDecorFarmPia, decor_farm_avental: buildDecorFarmAvental, // 25/10
    decor_lixeira_dupla: buildDecorLixeiraDupla,
    decor_cooktop: buildDecorCooktop,
    decor_coifa: buildDecorCoifa,
    decor_spice_rack: buildDecorSpiceRack,
    decor_wine_rack: buildDecorWineRack, // 2026-10-18 (item comprado)
    suporte_cabide_canto: buildSuporteCabideCanto, // 2026-11-16 (closet canto 90°, item comprado)
    decor_lava_seca: buildDecorLavaSeca,
    decor_porta: buildDecorPorta,
    decor_janela: buildDecorJanela,
    bloco_parede: buildDecorBlocoParede,
    // Estruturas de parede (migration 200)
    decor_tomada: buildDecorTomada,
    decor_interruptor: buildDecorInterruptor,
    decor_campainha: buildDecorCampainha,
    decor_alarme: buildDecorAlarme,
    decor_exaustao: buildDecorExaustao,
    decor_ventilacao: buildDecorVentilacao,
    decor_cano: buildDecorCano,
    decor_cano_saida: buildDecorCanoSaida,
    decor_abertura: buildDecorAbertura,
    // Modelo 3D pronto (.glb, 28/11): converte o que o editor já carregou (js/decor-glb.js)
    decor_glb: (w, h, d, mats, part) => (window.LegnoDecorGLB ? window.LegnoDecorGLB.buildPh(T, w, h, d, part) : new T.Group()),
    // BLOCO DE PEDRA (29/11, migration 362): mesma textura da vista 3D, carregada aqui
    decor_pedra: (w, h, d, mats, part) => {
      const geo = new T.BoxGeometry(w, h, d);
      const uv = geo.attributes.uv;
      if (uv) {
        const ut = part && part.color && part.color.user_tex && Array.isArray(part.color.user_tex.t) ? part.color.user_tex.t : null;
        const LU = ut ? Number(ut[0]) / 1000 || 1.5 : 1.5, LV = ut ? Number(ut[1]) / 1000 || LU : LU, tam = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
        for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * tam[f][0] / LU, uv.getY(i) * tam[f][1] / LV); }
        uv.needsUpdate = true;
      }
      geo.translate(0, h / 2, 0);
      const c = (part && part.color) || {};
      const tex = c.texture_url ? loadTexture(c.texture_url, false) : null;
      const m = new T.Mesh(geo, new T.MeshStandardMaterial({ map: tex, color: tex ? 0xffffff : (c.swatch_hex || '#d9d4cc'), roughness: 0.35, metalness: 0 }));
      m.castShadow = true; m.receiveShadow = true;
      const g = new T.Group(); g.add(m);
      return g;
    },
  };

  function placePieceInBox(part, parentGroup, W, H, D, index, count, bounds) {
    const antes = ledPecaAtualPh;
    ledPecaAtualPh = part || null;
    try { placePieceInBoxInner(part, parentGroup, W, H, D, index, count, bounds); } finally { ledPecaAtualPh = antes; }
  }
  function placePieceInBoxInner(part, parentGroup, W, H, D, index, count, bounds) {
    const w = Math.max((part.width_mm || 0) / 1000, 0.002), h = Math.max((part.height_mm || 0) / 1000, 0.002), d = Math.max((part.depth_mm || 0) / 1000, 0.002);
    const role = part.position_role || 'other';
    const gap = 0.002;
    const offX = (part.offset_x_mm || 0) / 1000, offY = (part.offset_y_mm || 0) / 1000, offZ = (part.offset_z_mm || 0) / 1000;
    const legH = (bounds && bounds.legH) || 0;

    // ATENÇÃO: 'left'/'right' e 'top'/'bottom' usam a MESMA âncora (canto
    // esquerdo/base) DE PROPÓSITO — regra documentada no topo do viewer3d.js:
    // a peça 'right' é posicionada pelo admin via fórmula offset_x_mm="W-19"
    // (idem 'top' com offset_y_mm="H-19"). Diferenciar a âncora aqui DOBRARIA
    // o offset e jogaria a peça pra fora do módulo.
    if (role === 'left' || role === 'right') {
      const { thickness, faceA, faceB } = splitThickness(w, h, d, part.positioning);
      // Recorte em L (migration 094, ver buildPanelGeometryPh acima) —
      // devolve null quando a peça não tem entalhe cadastrado (toe 4½/gola).
      const content = buildPanelGeometryPh(part, thickness, faceA, faceB) || resolveContentPh(part, thickness, faceA, faceB);
      emitInto(parentGroup, content, part.color, -W / 2 + thickness / 2 + offX, faceA / 2 + offY + legH, -D / 2 + faceB / 2 + offZ, resolveGrainRotate(part, faceB, faceA, false));
    } else if (role === 'drawer_side') {
      // Cópia fiel do ramo 'drawer_side' de viewer3d.js (migration 118) — ver
      // o comentário grande lá. Este arquivo tem que desenhar a MESMA peça no
      // MESMO lugar, senão a foto realista sai diferente do projeto.
      const { thickness, faceA, faceB } = splitThickness(w, h, d, part.positioning);
      // O LADO LONGO SEMPRE CORRE NA PROFUNDIDADE — é isso que "deitada pra
      // trás" quer dizer, e é o que põe as duas bordas laminadas do 2C em
      // cima e embaixo em vez de na frente.
      //
      // Trocar altura por profundidade CEGAMENTE (1ª versão, 18/08) estava
      // errado: depende de qual medida o cadastro escreveu onde. A lateral
      // direita deste mesmo módulo (cadastro antigo, que já estava certa) usa
      // 19.5 / H / D — ali não há nada a trocar, e a troca cega deixava a peça
      // D de altura por H de profundidade, de pé de novo.
      //
      // A regra que vale nas duas convenções: das duas medidas que sobram
      // depois da espessura, a MENOR é a altura da lateral e a MAIOR é a
      // profundidade. Uma lateral de gaveta é sempre mais funda que alta.
      const faceY = Math.min(faceA, faceB); // menor -> altura da gaveta
      const faceZ = Math.max(faceA, faceB); // maior -> profundidade (lado longo)
      // Mesma peça-irmã de 'left'/'right' (ver buildPanelGeometryPh) — a
      // lateral de gaveta pode carregar o mesmo entalhe em L.
      const content = buildPanelGeometryPh(part, thickness, faceY, faceZ) || resolveContentPh(part, thickness, faceY, faceZ);
      emitInto(parentGroup, content, part.color, -W / 2 + thickness / 2 + offX, faceY / 2 + offY + legH, -D / 2 + faceZ / 2 + offZ, resolveGrainRotate(part, faceZ, faceY, true));
    } else if (role === 'top' || role === 'bottom') {
      const { thickness, faceA, faceB } = splitThickness(w, h, d, part.positioning);
      // Chanfro 45° (aéreo de canto) — null sem chanfro, cai no de sempre.
      const content = buildChanfroGeometryPh(part, faceA, thickness, faceB) || resolveContentPh(part, faceA, thickness, faceB);
      emitInto(parentGroup, content, part.color, -W / 2 + faceA / 2 + offX, thickness / 2 + offY + legH, -D / 2 + faceB / 2 + offZ, resolveGrainRotate(part, faceA, faceB, true));
    } else if (role === 'back') {
      const { thickness, faceA, faceB } = splitThickness(w, h, d, part.positioning);
      // Recorte em L numa lateral cadastrada como 'back' (base de canto 90°,
      // ver viewer3d.buildBackPanelGeometry) — null sem recorte.
      const content = buildBackPanelGeometryPh(part, faceA, faceB, thickness) || resolveContentPh(part, faceA, faceB, thickness);
      emitInto(parentGroup, content, part.color, -W / 2 + faceA / 2 + offX, faceB / 2 + offY + legH, -D / 2 + thickness / 2 + offZ, resolveGrainRotate(part, faceA, faceB, false));
    } else if (role === 'shelf') {
      const { thickness, faceA, faceB } = splitThickness(w, h, d, part.positioning);
      // Chanfro 45° (aéreo de canto) — null sem chanfro, cai no de sempre.
      const content = buildChanfroGeometryPh(part, faceA, thickness, faceB) || resolveContentPh(part, faceA, thickness, faceB);
      const innerLow = (bounds && bounds.innerBottomY) || 0;
      const innerHigh = (bounds && bounds.innerTopY) || H;
      const span = Math.max(innerHigh - innerLow, 0.01);
      const y = innerLow + span * ((index + 1) / (count + 1));
      emitInto(parentGroup, content, part.color, 0 + offX, y + offY + legH, 0 + offZ, resolveGrainRotate(part, faceA, faceB, true));
    } else if (role === 'drawer') {
      const slotH = H / count;
      const drawerH = Math.min(h, slotH * 0.9), drawerW = Math.min(w, W * 0.97), drawerD = Math.min(d, D * 0.9);
      const y = slotH * (count - index - 0.5) + offY, x = 0 + offX, z = D / 2 - drawerD / 2 - gap + offZ;
      if (part.is_module && part.child_pieces && part.child_pieces.length) {
        const assembly = buildAssembly(part.child_pieces, Math.max(drawerW, 0.01), Math.max(drawerH, 0.01), Math.max(drawerD, 0.01), false);
        assembly.position.set(x, y - drawerH / 2 + legH, z);
        parentGroup.add(assembly);
      } else {
        emitInto(parentGroup, makeBox(drawerW, drawerH, drawerD), part.color, x, y + legH, z, resolveRotateTexture(part.positioning, false));
      }
    } else if (role === 'handle') {
      const geometry = resolveContentPh(part, w, h, d);
      const x = count > 1 ? (-W / 2 + W * ((index + 1) / (count + 1))) : 0;
      emitInto(parentGroup, geometry, part.color, x + offX, H / 2 + offY + legH, D / 2 + 0.02 + d / 2 + offZ, false);
    } else if (role === 'baseboard') {
      const { thickness, faceA, faceB } = splitThickness(w, h, d, part.positioning);
      emitInto(parentGroup, resolveContentPh(part, faceA, faceB, thickness), part.color, -W / 2 + faceA / 2 + offX, faceB / 2 + offY, -D / 2 + thickness / 2 + offZ, resolveGrainRotate(part, faceA, faceB, false));
    } else if (role === 'countertop') {
      const { thickness, faceA, faceB } = splitThickness(w, h, d, part.positioning);
      emitInto(parentGroup, resolveContentPh(part, faceA, thickness, faceB), part.color, -W / 2 + faceA / 2 + offX, thickness / 2 + offY + legH, -D / 2 + faceB / 2 + offZ, resolveGrainRotate(part, faceA, faceB, true));
    } else if (role === 'free' && part.shape_type === 'oval_rod') {
      // CABIDE (29/11, Matt: "no render o cabide não fica preto"): a foto não
      // tinha este ramo e desenhava o cabide como caixa com a cor do papel
      // (branco/madeira). Igual viewer3d.js buildOvalRodContent: tubo oval
      // PRETO no eixo X (w = comprimento, h × d = seção) + colar e disco nas
      // pontas; giro de canto troca w<->d só na posição.
      const rotYr = ((((part.rotation_y_deg || 0) % 360) + 360) % 360);
      const swapR = rotYr === 90 || rotYr === 270;
      const matR = (typeof rodMetalMaterial === 'function') ? rodMetalMaterial(T, false, part.rod_finish) : makeMaterial({ swatch_hex: '#000000' }, false); // metal preto fosco (05/12); cromado/dourado (12/12)
      const rod = new T.Group();
      const tubo = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 1, 24), matR);
      tubo.rotation.z = Math.PI / 2;
      tubo.scale.set(h, w, d); // depois do giro em Z: y(local) vira X do mundo
      rod.add(tubo);
      const colL = Math.min(w * 0.06, 0.02);
      const plR = Math.max(h, d) * 0.6, plT = Math.min(h, d) * 0.22;
      [-1, 1].forEach((sd) => {
        const col = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 1, 24), matR);
        col.rotation.z = Math.PI / 2; col.scale.set(h * 1.18, colL, d * 1.18);
        col.position.x = sd * (w / 2 - colL / 2); rod.add(col);
        const pl = new T.Mesh(new T.CylinderGeometry(plR, plR, plT, 24), matR);
        pl.rotation.z = Math.PI / 2; pl.position.x = sd * (w / 2 + plT / 2); rod.add(pl);
      });
      if (rotYr) rod.rotation.y = rotYr * Math.PI / 180;
      emitInto(parentGroup, rod, null, -W / 2 + (swapR ? d : w) / 2 + offX, h / 2 + offY + legH, -D / 2 + (swapR ? w : d) / 2 + offZ, false);
    } else if (role === 'free' && window.CantoCurvo && window.CantoCurvo.ehPainel(part)) {
      // painel da tampa curva, dobrado — igual viewer3d.js
      const dobrado = window.CantoCurvo.geometriaPainel(T, part, W, h, D, Math.min(w, h, d), true);
      if (dobrado) emitInto(parentGroup, dobrado, part.color, 0, h / 2 + offY + legH, 0, false);
    } else if (role === 'free' && DECOR_BUILDERS[part.shape_type]) {
      // Itens de decoração com geometria própria (migration 141) — cópia
      // fiel do dispatch por shape_type em js/viewer3d.js (ver comentário
      // lá), pra não sair diferente na foto realista.
      const decorContent = (window.LegnoDecorGLB && window.LegnoDecorGLB.temModelo(part)) // 24/12, igual viewer3d
        ? window.LegnoDecorGLB.buildPh(T, w, h, d, part)
        : DECOR_BUILDERS[part.shape_type](w, h, d, resolveDecorMaterials(part.color), part);
      const rotYd = ((((part.rotation_y_deg || 0) % 360) + 360) % 360);
      if (rotYd) decorContent.rotation.y = rotYd * Math.PI / 180; // igual viewer3d
      const swapD = rotYd === 90 || rotYd === 270;
      emitInto(parentGroup, decorContent, null, -W / 2 + (swapD ? d : w) / 2 + offX, offY + legH, -D / 2 + (swapD ? w : d) / 2 + offZ, false);
    } else if (role === 'free') {
      // perfil de alumínio 45° (porta de vidro) — igual viewer3d.js
      const content = buildPerfil45GeometryPh(part, w, h, d, offX, offY, W, H) || buildFreeHorizontalNotchGeometryPh(part, w, h, d) || resolveContentPh(part, w, h, d);
      // Giro de canto 90°/270° (migration 067): a POSIÇÃO troca w<->d igual
      // js/viewer3d.js ('free', swapFootprint) — o centro da peça girada é o
      // canto + meia PROFUNDIDADE em X e meia LARGURA em Z. Faltava aqui
      // (2026-09-30, porta girada 90° da base de canto): a foto punha a
      // porta da asa em Z meio módulo fora do lugar.
      const rotY = ((((part.rotation_y_deg || 0) % 360) + 360) % 360);
      const swap = rotY === 90 || rotY === 270;
      const fw = swap ? d : w, fd = swap ? w : d;
      const objFree = emitInto(parentGroup, content, part.color, -W / 2 + fw / 2 + offX, h / 2 + offY + legH, -D / 2 + fd / 2 + offZ, resolveGrainRotate(part, faceLivreUV(part, w, h, d)[0], faceLivreUV(part, w, h, d)[1], false));
    }
    // 'other' -> não desenha (igual viewer3d.js).
  }

  // ---- LED EMBUTIDO (2026-09-30) — porta de viewer3d.ledStripFromGeometry,
  // só que o difusor é EMISSIVO: no path tracer material emissivo é fonte de
  // luz de verdade, então o LED ilumina a peça vizinha na foto. Geometria
  // ÚNICA em Pricing.ledLayout. Pendurado em emitInto (toda peça-folha passa
  // por lá) usando ledPecaAtualPh, publicada por placePieceInBox/
  // placeFrontGroup em volta da emissão de cada peça.
  let ledPecaAtualPh = null;
  // Intensidade da luz do LED na foto realista (28/11, Matt: "dobrar a
  // iluminação do led" — era 6). Mais = LED ilumina mais a peça vizinha.
  const LED_LUZ_FOTO = 12;
  function ledMeshesPh(mesh, geometry, part) {
    if (!part || !part.led || part.tilt_angle_deg || !geometry || !geometry.isBufferGeometry) return;
    const P = (typeof Pricing !== 'undefined') ? Pricing : null;
    if (!P || !P.ledLayout) return;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const bb = geometry.boundingBox;
    const sz = { x: (bb.max.x - bb.min.x) * 1000, y: (bb.max.y - bb.min.y) * 1000, z: (bb.max.z - bb.min.z) * 1000 };
    const e = P.ledEixos(part);
    const menor = ['x', 'y', 'z'].reduce((m, k) => (sz[k] < sz[m] ? k : m), 'x');
    let tAxis = e && e.tAxis;
    if (!tAxis || Math.abs(sz[tAxis] - sz[menor]) > 0.5) tAxis = menor;
    (P.ledLista ? P.ledLista(part.led) : [part.led]).forEach((led) => {
    const L = P.ledLayout(led, sz, tAxis);
    if (!L || L.erro) return;
    const faceCoord = L.lado > 0 ? bb.max[tAxis] : bb.min[tAxis];
    const mk = (espessura, encolheComp, encolheLarg, afasta, material) => {
      const s = {}, c = {};
      ['x', 'y', 'z'].forEach((k) => {
        const a = L.ranges[k][0] / 1000 + bb.min[k], b = L.ranges[k][1] / 1000 + bb.min[k];
        c[k] = (a + b) / 2; s[k] = b - a;
      });
      s[L.eixoComprimento] = Math.max(s[L.eixoComprimento] - encolheComp, 0.001);
      s[L.eixoLargura] = Math.max(s[L.eixoLargura] - encolheLarg, 0.001);
      s[tAxis] = espessura; c[tAxis] = faceCoord + L.lado * afasta;
      const m = new T.Mesh(new T.BoxGeometry(s.x, s.y, s.z), material);
      m.position.set(c.x, c.y, c.z);
      return m;
    };
    mesh.add(mk(0.0006, 0, 0, 0.0003, new T.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 0.6, roughness: 0.35 })));
    mesh.add(mk(0.0004, 0.002, 0.005, 0.0008,
      new T.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffe2b0, emissiveIntensity: LED_LUZ_FOTO, roughness: 0.9 })));
    });
  }

  function buildAssembly(parts, W, H, D, isRoot) {
    const group = new T.Group();
    const groups = {};
    (parts || []).forEach((p) => {
      const role = p.position_role || 'other';
      if (!groups[role]) groups[role] = [];
      groups[role].push(p);
    });

    // Pés (position_role='leg') SEMPRE erguem o corpo do chão, seja no
    // módulo raiz OU dentro de uma sub-montagem aninhada (ex: módulo "Gola",
    // pé + rodapé, usado como peça aninhada em outro módulo). CORRIGIDO
    // (2026-08-25, Matt: "não aparece os pés de plástico quando insiro como
    // módulo aninhado") — antes só isRoot desenhava/descontava o pé; uma
    // sub-montagem aninhada descartava a peça-pé em silêncio (mesmo bug
    // irmão do já corrigido em js/viewer3d.js:buildModuleAssembly).
    const legPart = (groups['leg'] || [])[0];
    const legH = legPart ? Math.max((legPart.height_mm || 0) / 1000, 0.01) : 0;
    const boxH = Math.max(H - legH, 0.05);

    const bounds = {
      innerBottomY: resolveThickness((groups['bottom'] || [])[0]),
      innerTopY: boxH - resolveThickness((groups['top'] || [])[0]),
      legH
    };

    Object.keys(groups).forEach((role) => {
      const roleParts = groups[role];
      if (role === 'front') placeFrontGroup(roleParts, group, W, boxH, D, bounds);
      else if (role === 'leg') placeLegsGroup(roleParts, group, W, D);
      else roleParts.forEach((part, index) => placePieceInBox(part, group, W, boxH, D, index, roleParts.length, bounds));
    });

    return group;
  }

  // ---------- cena do projeto: paredes SÓLIDAS + piso + módulos ----------
  // Posicionamento dos módulos = porta fiel de renderFreeformWalls
  // (viewer3d_composition.js): alongOffset/depthOffset/rotY idênticos,
  // inclusive degrau de z_order e recuo de baseboard. Diferença: as paredes
  // aqui são SÓLIDAS (caixas claras) em vez de linhas — path tracer precisa
  // de superfície de verdade pra luz rebater (e a foto fica "ambiente real").
  function buildProjectScene(sceneData) {
    const room = sceneData.room || {};
    const ceilingM = Math.max(Number(room.ceiling_m) || 2.6, 1.2);
    const baseH = Math.max(Number(room.baseboard_h_m) || 0, 0);
    const walls = (sceneData.walls || []).filter((w) => w);

    const sc = new T.Scene();
    // Fundo/luz: GradientEquirectTexture branca — MESMA solução validada no
    // teste (PMREM cube-UV não funciona no path tracer; HemisphereLight é
    // ignorada). Env branda + paredes claras = luz de estúdio.
    if (!envTexture) {
      envTexture = new RenderFielLibs.GradientEquirectTexture();
      envTexture.topColor.set(0xffffff);
      envTexture.bottomColor.set(0xe8e8e8);
      envTexture.update();
    }
    sc.environment = envTexture;
    sc.background = envTexture;
    // 0.9 (era 1.35, que era 1.0 antes disso — pedido de "mais luz" em
    // 2026-08-03) — BAIXADO de novo no mesmo dia: módulo com cor BRANCA
    // "estourava" junto com a parede/piso (também claros), ficando tudo
    // achatado numa mancha branca só, sem sombra nenhuma pra separar as
    // peças (relatado com print: só as pernas pretas apareciam). Ambiente
    // alto demais = luz vindo de TODO lado por igual = sem sombra = sem
    // profundidade num objeto monocromático claro (o problema clássico de
    // fotografar algo branco num fundo branco). O ajuste certo pra separar
    // "branco do móvel" de "branco da parede" é menos luz difusa de ambiente
    // + mais luz DIRECIONAL (sombra visível nos cantos/frestas das peças),
    // não mexer na cor da parede.
    if ('environmentIntensity' in sc) sc.environmentIntensity = 0.9;

    const wallMat = new T.MeshStandardMaterial({ color: '#f5f3f0', roughness: 0.95, metalness: 0 });
    const floorMat = new T.MeshStandardMaterial({ color: '#e9e6e2', roughness: 0.9, metalness: 0 });
    const baseboardMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, metalness: 0 });

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let maxHeight = 0;
    let intoSumX = 0, intoSumZ = 0;

    // PAREDE NA FRENTE DA CÂMERA (2026-11-04, Matt: "temos um problema no
    // render por que a parede fica na frente... isso e bug no sistema"). A vista
    // 3D faz recorte (wall cutaway) e esconde a parede que fica entre a câmera
    // e o ambiente; aqui toda parede era sempre desenhada, então com a câmera
    // recuada pra enquadrar a parede inteira a foto saía só com a parede de
    // trás da câmera. Mesma regra do recorte: se a câmera está do lado de FORA
    // da face interna da parede (produto escalar com intoDir < 0), a parede
    // (e o rodapé dela) não entra na cena. Os módulos dessa parede continuam.
    const camCut = (sceneData.camera && sceneData.camera.position) ? sceneData.camera.position : null;
    walls.forEach((wall) => {
      const ax = Number(wall.alongDirX) || 0, az = Number(wall.alongDirZ) || 0;
      const ix = Number(wall.intoDirX) || 0, iz = Number(wall.intoDirZ) || 0;
      const ox = Number(wall.originX) || 0, oz = Number(wall.originZ) || 0;
      const rotY = Number(wall.rotationY) || 0;
      const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
      const widthM = Number(wall.widthM) || 0;
      intoSumX += ix; intoSumZ += iz;
      const wallHiddenByCamera = !!camCut &&
        ((Number(camCut.x) - ox) * ix + (Number(camCut.z) - oz) * iz) < 0;

      // Parede sólida: centrada no meio do segmento, empurrada meia
      // espessura pra FORA do ambiente (-intoDir) — a face interna coincide
      // com a linha da parede, onde os módulos encostam.
      const midX = ox + ax * (widthM / 2), midZ = oz + az * (widthM / 2);
      // 27/11 (Matt: "veja tudo que não está renderizando"): altura PRÓPRIA da
      // parede (wall.ceilingMm, igual à vista 3D) e RECORTE das aberturas
      // (porta/janela/passagem/arco/nicho — wall.openings, mesmo dado do
      // makeWallPrism). Antes a parede era uma caixa cheia: janela não aparecia.
      const wallH = (Number(wall.ceilingMm) > 0 ? Number(wall.ceilingMm) / 1000 : ceilingM);
      // 25/12: janela de decoração encostada na parede abre o vão (igual à vista 3D)
      const LJ = window.LegnoDecorGLB;
      const partesJanela = (m) => { const r = []; const anda = (l) => (l || []).forEach((p) => { if (!p) return; if (/legno\/janela_/.test(String(p.model_path || ''))) r.push(p); if (p.child_pieces) anda(p.child_pieces); }); anda(m.parts); return r; };
      const vaoDe = (m) => LJ.vaoDaJanela(partesJanela(m)[0].model_path, Number(m.x_mm) || 0, Number(m.floor_height_mm) || 0, Number(m.width_mm), Number(m.height_mm));
      const janelaNaParede = (m) => !!(LJ && LJ.vaoDaJanela && !wall.oculta && Math.abs(Number(m.wall_offset_mm) || 0) < 30 && partesJanela(m).length === 1 && LJ.decisao.get(wall.wallIndex + ':' + LJ.chaveVao(vaoDe(m))) !== false);
      const vaosDecor = (wall.modules || []).filter(janelaNaParede).map(vaoDe).filter(Boolean);
      const aberturas = (Array.isArray(wall.openings) ? wall.openings : []).concat(vaosDecor).map((o) => {
        const x0 = Math.max(0, (Number(o.x_mm) || 0) / 1000), x1 = Math.min(widthM, x0 + (Number(o.width_mm) || 0) / 1000);
        const y0 = Math.max(0, (Number(o.sill_mm) || 0) / 1000), y1 = Math.min(wallH - 0.005, y0 + (Number(o.height_mm) || 0) / 1000);
        return (x1 - x0 > 0.02 && y1 - y0 > 0.02) ? { x0, x1, y0, y1 } : null;
      }).filter(Boolean);
      let wallGeom;
      if (aberturas.length) {
        const sh = new T.Shape([new T.Vector2(0, 0), new T.Vector2(widthM, 0), new T.Vector2(widthM, wallH), new T.Vector2(0, wallH)]);
        aberturas.forEach((a) => {
          // furo encostado no chão não triangula: sobe 1 mm (some atrás do piso)
          const yb = Math.max(a.y0, 0.001);
          sh.holes.push(new T.Path([new T.Vector2(a.x0, yb), new T.Vector2(a.x0, a.y1), new T.Vector2(a.x1, a.y1), new T.Vector2(a.x1, yb)]));
        });
        wallGeom = new T.ExtrudeGeometry(sh, { depth: WALL_THICK_M, bevelEnabled: false });
        wallGeom.translate(-widthM / 2, -wallH / 2, -WALL_THICK_M / 2);
      } else {
        wallGeom = new T.BoxGeometry(widthM, wallH, WALL_THICK_M);
      }
      // Textura própria da parede (29/11, portal-65): UV em metros / medida real
      // (a geometria aqui está no referencial da parede: x ao longo, y altura,
      // z espessura) — repeat da textura fica 1, igual às chapas.
      let wallMatUsado = wallMat;
      if (wall.tex && wall.tex.url) {
        try {
          const tw = (Number(wall.tex.t && wall.tex.t[0]) || 1000) / 1000, th = (Number(wall.tex.t && wall.tex.t[1]) || Number(wall.tex.t && wall.tex.t[0]) || 1000) / 1000;
          const pos = wallGeom.attributes.position;
          if (!wallGeom.attributes.normal) wallGeom.computeVertexNormals();
          const nor = wallGeom.attributes.normal;
          const uv = new Float32Array(pos.count * 2);
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i) + widthM / 2, y = pos.getY(i) + wallH / 2, z = pos.getZ(i);
            const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
            const u = nx > 0.7 ? z : x, v = ny > 0.7 ? z : y;
            uv[i * 2] = u / tw; uv[i * 2 + 1] = v / th;
          }
          wallGeom.setAttribute('uv', new T.BufferAttribute(uv, 2));
          wallMatUsado = wallMat.clone();
          wallMatUsado.map = loadTexture(wall.tex.url, false);
          wallMatUsado.color.setScalar(0.92);
        } catch (e) { console.warn('Render realista: textura da parede não entrou', e); wallMatUsado = wallMat; }
      }
      const wallMesh = new T.Mesh(wallGeom, wallMatUsado);
      wallMesh.rotation.y = rotY;
      wallMesh.position.set(midX - ix * (WALL_THICK_M / 2), wallH / 2, midZ - iz * (WALL_THICK_M / 2));
      if (!wallHiddenByCamera && !wall.oculta) sc.add(wallMesh);

      if (baseH > 0 && !wallHiddenByCamera && !wall.oculta) {
        // rodapé em pedaços: não passa por dentro de porta/passagem
        const cortes = aberturas.filter((a) => a.y0 < baseH).sort((a, b) => a.x0 - b.x0);
        let x = 0;
        const pedacos = [];
        cortes.forEach((a) => { if (a.x0 > x) pedacos.push([x, a.x0]); x = Math.max(x, a.x1); });
        if (x < widthM) pedacos.push([x, widthM]);
        pedacos.forEach(([p0, p1]) => {
          if (p1 - p0 < 0.005) return;
          const bb = new T.Mesh(new T.BoxGeometry(p1 - p0, baseH, BASEBOARD_DEPTH_M), baseboardMat);
          bb.rotation.y = rotY;
          const c = (p0 + p1) / 2;
          bb.position.set(ox + ax * c + ix * (BASEBOARD_DEPTH_M / 2), baseH / 2, oz + az * c + iz * (BASEBOARD_DEPTH_M / 2));
          sc.add(bb);
        });
      }

      [0, widthM].forEach((along) => {
        const wx = ox + ax * along, wz = oz + az * along;
        minX = Math.min(minX, wx); maxX = Math.max(maxX, wx);
        minZ = Math.min(minZ, wz); maxZ = Math.max(maxZ, wz);
      });

      (wall.modules || []).forEach((m) => {
        const widthMod = m.width_mm / 1000, heightMod = m.height_mm / 1000, depthMod = m.depth_mm / 1000;
        abrirPortasPh = !!m.doors_open;
        let group;
        if (LJ) LJ.embutir = janelaNaParede(m);
        try { group = buildAssembly(m.parts, widthMod, heightMod, depthMod, true); } finally { abrirPortasPh = false; if (LJ) LJ.embutir = false; }
        const floorHeightM = (m.floor_height_mm || 0) / 1000;
        const alongOffset = (m.x_mm || 0) / 1000 + widthMod / 2;
        // Sem recuo de rodapé (2026-08-15) — a regra que empurrava o módulo de
        // CHÃO pra frente pela espessura do baseboard foi eliminada do sistema
        // inteiro a pedido do Matt ("nao pode afastar de lugar nenhum"). Este
        // arquivo é porta fiel de renderFreeformWalls (viewer3d_composition.js),
        // então acompanha: qualquer divergência aqui faria a foto realista sair
        // com o móvel em posição diferente da vista 3D.
        // wall_offset_mm = ajuste fino Z + recuo na frente de painel de parede
        // (mesmo fineOffsetZ_m do renderFreeformWalls)
        const depthOffset = depthMod / 2 + (Number(m.z_order) || 0) * FREEFORM_DEPTH_STEP_M + (Number(m.wall_offset_mm) || 0) / 1000;

        group.rotation.y = rotY;
        group.position.set(
          ox + ax * alongOffset + ix * depthOffset,
          floorHeightM,
          oz + az * alongOffset + iz * depthOffset
        );
        sc.add(group);

        maxHeight = Math.max(maxHeight, floorHeightM + heightMod);
        const halfW = widthMod / 2, halfD = depthMod / 2;
        [[-halfW, -halfD], [halfW, -halfD], [-halfW, halfD], [halfW, halfD]].forEach(([lx, lz]) => {
          const wx = group.position.x + lx * cosR + lz * sinR;
          const wz = group.position.z - lx * sinR + lz * cosR;
          minX = Math.min(minX, wx); maxX = Math.max(maxX, wx);
          minZ = Math.min(minZ, wz); maxZ = Math.max(maxZ, wz);
        });
      });
    });

    // ---------- Módulos ILHA (soltos no chão) ----------
    // NOVO 02/09, pedido do Matt com foto ("essa mesa da esquerda
    // desapareceu. sao so paineis que subi do piso") — até aqui esta função
    // só sabia iterar sceneData.walls[].modules; um módulo com
    // placement='floor' (ilha, incluindo painel solto erguido do chão, ver
    // "Peças soltas" migration 21/08) nunca chegava aqui porque
    // openPhotorealModal (portal-08-projetos-paredes.js) nunca coletava
    // projectFloorSlots() nenhuma — corrigido lá (sceneData.floors) e aqui,
    // porta fiel do 2º loop de renderFreeformWalls (viewer3d_composition.js,
    // ver "Módulos ILHA" lá): posição em coordenadas de MUNDO
    // (floor_x_mm/floor_z_mm/floor_rotation_deg), sem along/into de parede.
    const floors = (sceneData.floors || []).filter((f) => f);
    floors.forEach((m) => {
      const widthMod = m.width_mm / 1000, heightMod = m.height_mm / 1000, depthMod = m.depth_mm / 1000;
      abrirPortasPh = !!m.doors_open;
      let group;
      try { group = buildAssembly(m.parts, widthMod, heightMod, depthMod, true); } finally { abrirPortasPh = false; }
      const rotY = (Number(m.floor_rotation_deg) || 0) * Math.PI / 180;
      const floorHeightM = (m.floor_height_mm || 0) / 1000 + (Number(m.fineOffsetYMm || 0) / 1000);
      group.rotation.set((Number(m.fineRotXDeg) || 0) * Math.PI / 180, rotY, (Number(m.fineRotZDeg) || 0) * Math.PI / 180);
      group.position.set(Number(m.floor_x_mm || 0) / 1000, floorHeightM, Number(m.floor_z_mm || 0) / 1000);
      sc.add(group);

      maxHeight = Math.max(maxHeight, floorHeightM + heightMod);
      const halfW = widthMod / 2, halfD = depthMod / 2;
      const cR = Math.cos(rotY), sR = Math.sin(rotY);
      [[-halfW, -halfD], [halfW, -halfD], [-halfW, halfD], [halfW, halfD]].forEach(([lx, lz]) => {
        const wx = group.position.x + lx * cR + lz * sR;
        const wz = group.position.z - lx * sR + lz * cR;
        minX = Math.min(minX, wx); maxX = Math.max(maxX, wx);
        minZ = Math.min(minZ, wz); maxZ = Math.max(maxZ, wz);
      });
    });

    // EXTRAS (27/11): peças que não são módulo — hoje a bancada de pedra
    // (portal-30 bancadaParaFoto). Recebe o THREE e o loadTexture DAQUI (as
    // texturas entram no pendingTextures e são esperadas antes do render).
    if (typeof sceneData.extras === 'function') {
      try {
        const extra = sceneData.extras(T, loadTexture);
        if (extra) {
          const fora = [];
          extra.traverse((o) => {
            if (o.isLine || o.isLineSegments || (o.isMesh && o.material && o.material.isMeshBasicMaterial && o.material.depthTest === false)) fora.push(o);
          });
          fora.forEach((o) => { if (o.parent) o.parent.remove(o); });
          sc.add(extra);
        }
      } catch (e) { console.warn('Render realista: bancada/extras não entraram', e); }
    }

    if (!isFinite(minX)) { minX = -1; maxX = 1; minZ = -1; maxZ = 1; }

    // Piso: cobre a caixa toda + folga generosa (a câmera olha de dentro do
    // ambiente; o que passar da parede fica escondido atrás dela).
    const floorPad = 1.5;
    const floorW = (maxX - minX) + floorPad * 2, floorD = (maxZ - minZ) + floorPad * 2;
    const floorGeom = new T.BoxGeometry(Math.max(floorW, 1), 0.02, Math.max(floorD, 1));
    // Piso escolhido (27/11, portal-28 → sceneData.floorTex = { url, tile_mm,
    // roughness, rotation_deg }) — mesma conta do aplicaTexturaPiso da vista 3D.
    const ftx = sceneData.floorTex;
    if (ftx && ftx.url && ftx.tile_mm) {
      try {
        const tex = loadTexture(ftx.url, false);
        const tw = Number(ftx.tile_mm[0]) / 1000, th = Number(ftx.tile_mm[1]) / 1000;
        const fw = Math.max(floorW, 1), fd = Math.max(floorD, 1);
        if (Number(ftx.rotation_deg) === 90) { tex.rotation = Math.PI / 2; tex.repeat.set(fd / tw, fw / th); }
        else { tex.rotation = 0; tex.repeat.set(fw / tw, fd / th); }
        floorMat.map = tex;
        floorMat.color.setScalar(0.86);
        floorMat.roughness = ftx.roughness != null ? Number(ftx.roughness) : 0.6;
        floorMat.needsUpdate = true;
      } catch (e) { console.warn('Render realista: textura do piso não entrou', e); }
    }
    const floorMesh = new T.Mesh(floorGeom, floorMat);
    floorMesh.position.set((minX + maxX) / 2, -0.01, (minZ + maxZ) / 2);
    sc.add(floorMesh);

    // Luzes de apoio (mesmas do teste aprovado, sem a HemisphereLight que o
    // path tracer ignora) — dão direção/sombra por cima da luz de ambiente.
    // Intensidades SUBIDAS (0.55→1.05 / 0.25→0.35, 2026-08-03, junto com o
    // ambiente baixado acima) — pedido é o mesmo problema do módulo branco:
    // pra um objeto monocromático se separar da parede também clara,
    // precisa de SOMBRA (luz direcional forte o bastante pra marcar canto de
    // prateleira/gaveta), não só claridade geral. fillLight continua bem
    // mais fraca que dirLight de propósito — sombra apagada demais volta a
    // achatar tudo.
    const dirLight = new T.DirectionalLight(0xffffff, 1.05);
    dirLight.position.set(2, 3, 2);
    sc.add(dirLight);
    const fillLight = new T.DirectionalLight(0xffffff, 0.35);
    fillLight.position.set(-2, 1, -2);
    sc.add(fillLight);

    // ---------- câmera ----------
    // PRIORIDADE (pedido do usuário 2026-08-03: "a foto deve pegar a camera
    // do posicionamento do 3d"): se veio cameraState (ViewerProjectEdit.
    // getCameraState() — posição/alvo/fov/aspect em números crus, inclui
    // orbit/zoom manual), usa ela IGUAL. Mundo é o mesmo (mesmas paredes em
    // metros), então os números batem 1:1. Fallback: enquadramento
    // automático (bissetriz + projeção dos 8 cantos, porta de
    // renderFreeformWalls) pra quando a vista 3D nunca foi aberta.
    const camState = sceneData.camera;
    if (camState && camState.position && camState.target) {
      const fov = camState.fov || 35;
      const targetVec = new T.Vector3(camState.target.x, camState.target.y, camState.target.z);
      let posVec = new T.Vector3(camState.position.x, camState.position.y, camState.position.z);
      // CÂMERA PARALELA/ortográfica (2026-08-26, Matt: "a foto realista...
      // nao esta respeitando a posicao escolhida da camera... sempre traz so
      // uma posicao fixa") — ver o comentário grande em getCameraState()
      // (viewer3d_composition.js). Em modo Paralelo o zoom do usuário troca o
      // FRUSTUM (camera.zoom), não a posição — então usar position/target crus
      // igual ao modo Perspectiva jogava fora o zoom de verdade e a foto saía
      // sempre perto do enquadramento automático inicial. O bundle do path
      // tracer só sabe desenhar com PerspectiveCamera (não portamos suporte a
      // OrthographicCamera pra não arriscar quebrar o render em cima de uma
      // lib de terceiro sem poder testar ao vivo), então aqui a gente TRADUZ:
      // mesma direção de visada (posição→alvo) que o usuário escolheu, só que
      // reposicionada na distância que reproduz a MESMA altura visível
      // (orthoHeight) via perspectiva — preserva o enquadramento/zoom em vez
      // de descartar.
      if (camState.isOrthographic && camState.orthoHeight > 0) {
        const dir = posVec.clone().sub(targetVec);
        const dist = dir.length();
        if (dist > 0.001) {
          dir.normalize();
          const wantedDist = (camState.orthoHeight / 2) / Math.tan((fov * Math.PI / 180) / 2);
          posVec = targetVec.clone().addScaledVector(dir, wantedDist);
        }
      }
      const cam = new T.PerspectiveCamera(fov, camState.aspect || (4 / 3), 0.01, 100);
      cam.position.copy(posVec);
      cam.lookAt(targetVec.x, targetVec.y, targetVec.z);
      cam.updateProjectionMatrix();
      return { scene: sc, camera: cam };
    }
    const totalWidth = Math.max(maxX - minX, 0.3);
    const totalDepth = Math.max(maxZ - minZ, 0.3);
    const centerX = (minX + maxX) / 2, centerZ = (minZ + maxZ) / 2;
    const frameH = Math.max(maxHeight, ceilingM);
    const target = new T.Vector3(centerX, frameH / 2, centerZ);
    if (Math.hypot(intoSumX, intoSumZ) < 0.001) { intoSumX = 0; intoSumZ = 1; }
    const dir = new T.Vector3(intoSumX, 0.55, intoSumZ).normalize();

    const cam = new T.PerspectiveCamera(35, 4 / 3, 0.01, 100);
    const fovYRad = cam.fov * Math.PI / 180;
    const fovXRad = 2 * Math.atan(Math.tan(fovYRad / 2) * cam.aspect);
    const forward = dir.clone().negate();
    const rightAxis = new T.Vector3().crossVectors(forward, new T.Vector3(0, 1, 0)).normalize();
    const upAxis = new T.Vector3().crossVectors(rightAxis, forward).normalize();
    const hw = totalWidth / 2, hh = frameH / 2, hd = totalDepth / 2;
    let maxU = 0.15, maxV = 0.15;
    [-1, 1].forEach((sx) => [-1, 1].forEach((sy) => [-1, 1].forEach((sz) => {
      const corner = new T.Vector3(sx * hw, sy * hh, sz * hd);
      maxU = Math.max(maxU, Math.abs(corner.dot(rightAxis)));
      maxV = Math.max(maxV, Math.abs(corner.dot(upAxis)));
    })));
    const dist = Math.max(maxU / Math.tan(fovXRad / 2), maxV / Math.tan(fovYRad / 2)) * 1.05;
    cam.position.copy(target).addScaledVector(dir, dist);
    cam.near = Math.max(dist / 200, 0.01);
    cam.far = dist * 20;
    cam.lookAt(target.x, target.y, target.z);
    cam.updateProjectionMatrix();

    return { scene: sc, camera: cam };
  }

  // ---------- modal ----------
  // TRADUÇÃO COM REDE DE SEGURANÇA (2026-08-18) — se por algum motivo este
  // arquivo for carregado numa página sem js/i18n.js, cai no texto em
  // português em vez de derrubar o render inteiro.
  function tr(chave, vars, padrao) {
    if (typeof I18n !== 'undefined' && I18n && I18n.t) {
      const v = I18n.t(chave, vars);
      if (v !== chave) return v;
    }
    return padrao;
  }

  function ensureModal() {
    if (modalEl) return;
    modalEl = document.createElement('div');
    modalEl.id = 'po-photoreal-modal';
    modalEl.style.cssText = 'position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,0.55);padding:16px;';
    modalEl.innerHTML =
      '<div style="background:#fff;border-radius:10px;max-width:min(1600px,96vw);width:100%;padding:14px 16px 16px;box-shadow:0 10px 40px rgba(0,0,0,0.35);">' +
      '  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">' +
      '    <strong style="font-size:15px;">' + tr('photoreal.modal_title', null, 'Foto realista do projeto (beta)') + '</strong>' +
      '    <span id="po-photoreal-status" style="font-size:12px;color:#666;flex:1;"></span>' +
      '    <button type="button" id="po-photoreal-stop" class="secondary" style="font-size:12px;">' + tr('photoreal.btn_stop', null, 'Parar') + '</button>' +
      '    <button type="button" id="po-photoreal-save" class="secondary" style="font-size:12px;display:none;">' + tr('photoreal.btn_retry_save', null, '🔄 Tentar salvar de novo') + '</button>' +
      '    <button type="button" id="po-photoreal-dl" class="secondary" style="font-size:12px;" disabled>' + tr('photoreal.btn_download_png', null, 'Baixar PNG') + '</button>' +
      '    <button type="button" id="po-photoreal-close" class="secondary" style="font-size:12px;">' + tr('photoreal.btn_close', null, 'Fechar') + '</button>' +
      '  </div>' +
      // Barra de progresso (2026-09-24, pedido do Matt: "tem como colocar
      // uma barra de carregamento pra saber quanto tempo vai levar?").
      // Duas fases: compilação do shader (tempo estimado pela ÚLTIMA vez que
      // compilou nesta máquina — localStorage) e amostras (exato).
      '  <div id="po-photoreal-bar-wrap" style="display:none;margin:-2px 0 6px;">' +
      '    <div style="height:8px;background:#ece8e1;border-radius:4px;overflow:hidden;">' +
      '      <div id="po-photoreal-bar" style="height:100%;width:0;background:#8b5e3c;border-radius:4px;transition:width .4s linear;"></div>' +
      '    </div>' +
      '    <div id="po-photoreal-bar-label" style="font-size:11px;color:#777;margin-top:3px;"></div>' +
      '  </div>' +
      '  <div id="po-photoreal-save-status" style="font-size:12px;color:#2a7a2a;margin:-4px 0 8px;"></div>' +
      '  <div id="po-photoreal-canvas-wrap" style="width:100%;aspect-ratio:4/3;background:#f2f2f2;border-radius:6px;overflow:hidden;"></div>' +
      '</div>';
    document.body.appendChild(modalEl);
    canvasWrapEl = modalEl.querySelector('#po-photoreal-canvas-wrap');
    statusEl = modalEl.querySelector('#po-photoreal-status');
    saveStatusEl = modalEl.querySelector('#po-photoreal-save-status');
    barWrapEl = modalEl.querySelector('#po-photoreal-bar-wrap');
    barEl = modalEl.querySelector('#po-photoreal-bar');
    barLabelEl = modalEl.querySelector('#po-photoreal-bar-label');
    dlBtn = modalEl.querySelector('#po-photoreal-dl');
    stopBtn = modalEl.querySelector('#po-photoreal-stop');
    saveBtn = modalEl.querySelector('#po-photoreal-save');
    modalEl.querySelector('#po-photoreal-close').addEventListener('click', close);
    // Parar ANTES do alvo de amostras (2026-08-03): conta como "render
    // pronto" pro autosave — o usuário escolheu explicitamente parar ali,
    // então o que já tem na tela é o que ele quer guardar (mesmo gate de
    // qualidade mínima do botão Baixar, samplesDone >= 3).
    stopBtn.addEventListener('click', () => {
      loopActive = false;
      setProgress(null);
      setStatus(tr('photoreal.status_stopped', { n: samplesDone }, 'Parado em ' + samplesDone + ' amostras — dá pra baixar assim mesmo.'));
      maybeAutoSave();
    });
    dlBtn.addEventListener('click', () => {
      if (!renderer) return;
      const a = document.createElement('a');
      a.download = 'projeto-foto-realista.png';
      a.href = renderer.domElement.toDataURL('image/png');
      a.click();
    });
    // Botão de RETRY (2026-08-03): só aparece se o autosave falhar (rede,
    // migration 077 não rodada, etc.) — clique manda o MESMO PNG de novo
    // (lastRenderDataUrl), sem precisar re-renderizar.
    saveBtn.addEventListener('click', () => {
      if (lastRenderDataUrl) performAutoSave(lastRenderDataUrl);
    });
  }
  function setStatus(msg) { if (statusEl) statusEl.textContent = msg; }
  /* Barra: frac 0..1 (null esconde), label embaixo. */
  function setProgress(frac, label) {
    if (!barWrapEl) return;
    if (frac == null) { barWrapEl.style.display = 'none'; return; }
    barWrapEl.style.display = 'block';
    barEl.style.width = Math.max(0, Math.min(100, Math.round(frac * 100))) + '%';
    barLabelEl.textContent = label || '';
  }
  function fmtSecs(sec) {
    sec = Math.max(0, Math.round(sec));
    const m = Math.floor(sec / 60), s2 = sec % 60;
    return m > 0 ? (m + 'min ' + (s2 < 10 ? '0' : '') + s2 + 's') : (s2 + 's');
  }
  // Tempo que a compilação do shader levou da última vez NESTA máquina —
  // é a única base honesta pra estimar (a compilação assíncrona da GPU não
  // dá progresso nenhum). Guardado quando a 1ª amostra chega.
  const COMPILE_KEY = 'legno.photoreal.compileSecs';
  function lastCompileSecs() {
    try { const v = Number(localStorage.getItem(COMPILE_KEY)); return isFinite(v) && v > 0 ? v : null; } catch (e) { return null; }
  }
  function saveCompileSecs(v) { try { localStorage.setItem(COMPILE_KEY, String(Math.round(v))); } catch (e) { /* ignora */ } }
  function setSaveStatus(msg, isError) {
    if (!saveStatusEl) return;
    saveStatusEl.textContent = msg;
    saveStatusEl.style.color = isError ? '#b3261e' : '#2a7a2a';
  }
  // Salvamento automático (2026-08-03) — chamado quando o render termina
  // (alvo de amostras atingido) ou é parado manualmente com amostras
  // suficientes. UMA vez por render (savedForThisRender), pra não duplicar
  // versão se o usuário clicar "Parar" depois do alvo já ter disparado o
  // autosave sozinho.
  function maybeAutoSave() {
    if (savedForThisRender || !onSaveCallback || !renderer || samplesDone < 3) return;
    performAutoSave(renderer.domElement.toDataURL('image/png'));
  }
  async function performAutoSave(dataUrl) {
    if (!onSaveCallback) return;
    lastRenderDataUrl = dataUrl;
    saveBtn.style.display = 'none';
    setSaveStatus(tr('photoreal.save_saving', null, '💾 Salvando no projeto…'), false);
    try {
      await onSaveCallback(dataUrl);
      savedForThisRender = true;
      setSaveStatus(tr('photoreal.save_ok', null, '✅ Salvo no projeto (nova versão) — dá pra gerar outro ângulo e salvar de novo, ou fechar.'), false);
    } catch (err) {
      console.error(err);
      setSaveStatus(tr('photoreal.save_error', { msg: (err && err.message ? err.message : err) }, '⚠️ Falha ao salvar no projeto: ' + (err && err.message ? err.message : err)), true);
      saveBtn.style.display = 'inline-block';
    }
  }
  function close() {
    loopActive = false;
    if (modalEl) modalEl.style.display = 'none';
    // renderer/pathTracer ficam vivos de propósito (compilação de shader é
    // paga 1x por sessão); só a cena é solta.
    scene = null; camera = null;
  }

  // ---------- criação/descarte do renderer+pathTracer (WebGL context) ----------
  // Extraído do open() (2026-08-03, pedido do usuário: "antes de gerar as
  // camadas, ele esta trancando ai saio e entro denovo ai ele gera") — o
  // watchdog logo abaixo (runPathTracerAttempt) usa estas duas funções pra
  // se recuperar sozinho de um shader que trava compilando, sem precisar o
  // usuário sair da página.
  function createFreshRenderer() {
    const testCanvas = document.createElement('canvas');
    if (!testCanvas.getContext('webgl2')) {
      setStatus(tr('photoreal.no_webgl2', null, 'Este navegador/aparelho não tem WebGL2 — a foto realista não funciona aqui.'));
      return false;
    }
    renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    pathTracer = new RenderFielLibs.WebGLPathTracer(renderer);
    pathTracer.filterGlossyFactor = 0.5;
    pathTracer.minSamples = 1;
    pathTracer.bounces = 6;
    return true;
  }
  // Descarte de VERDADE do contexto WebGL — antes disto, o único jeito de
  // "destravar" um shader que nunca termina de compilar era o usuário
  // fechar a ABA/PÁGINA inteira (fechar só o modal não bastava: renderer/
  // pathTracer são singletons vivos de propósito pra não pagar a
  // compilação de novo a cada foto — ver comentário em close() — então
  // reabrir o modal reusava o MESMO contexto GL travado). Agora isso é
  // feito programaticamente, uma vez, quando o watchdog detecta a
  // compilação travada (ver runPathTracerAttempt).
  function disposeRenderer() {
    try { if (pathTracer) pathTracer.dispose(); } catch (e) { /* ignora */ }
    try { if (renderer) renderer.dispose(); } catch (e) { /* ignora */ }
    try { if (renderer && renderer.domElement && renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement); } catch (e) { /* ignora */ }
    renderer = null;
    pathTracer = null;
  }
  function attachAndSizeCanvas() {
    canvasWrapEl.innerHTML = '';
    canvasWrapEl.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    const displayW = Math.max(canvasWrapEl.clientWidth, 320);
    const renderW = Math.min(displayW, 1280);
    renderer.setSize(renderW, Math.max(Math.round(renderW / PHOTO_ASPECT), 120), false);
  }

  // ---------- fluxo principal ----------
  async function open(sceneData) {
    ensureModal();
    modalEl.style.display = 'flex';
    dlBtn.disabled = true;
    saveBtn.style.display = 'none';
    setSaveStatus('', false);
    onSaveCallback = (sceneData && typeof sceneData.onSave === 'function') ? sceneData.onSave : null;
    samplesDone = 0;
    loopActive = false;
    savedForThisRender = false;
    lastRenderDataUrl = null;
    hardResetTried = false;
    setProgress(null);

    // ---------- 1 tentativa de render (setScene + loop de amostras) ----------
    // Extraído do corpo de open() (2026-08-03, pedido do usuário: "antes de
    // gerar as camadas, ele esta trancando ai saio e entro denovo ai ele
    // gera") — o watchdog abaixo (samplesDone preso em 0) agora se recupera
    // SOZINHO na 1ª vez que isso acontece: descarta o contexto WebGL
    // travado (disposeRenderer), cria um novo (createFreshRenderer) e
    // chama esta função de novo, reaproveitando a MESMA scene/camera já
    // montada (não precisa rebaixar texturas nem reconstruir geometria).
    // É exatamente o que "fechar e reabrir" fazia manualmente (só que
    // fechar só o MODAL não bastava antes — o contexto GL travado
    // continuava vivo; só um reload de página inteira destruía de
    // verdade). Se travar de novo mesmo depois do reset automático, aí sim
    // orienta a recarregar a página (pode ser um limite real do
    // driver/GPU, não só um soluço passageiro).
    function runPathTracerAttempt() {
      setStatus(tr('photoreal.status_preparing', null, 'Preparando cena/materiais — a tela pode congelar alguns segundos (normal na 1ª vez)…'));
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))).then(() => {
        const t0 = performance.now();
        pathTracer.setScene(scene, camera);
        pathTracer.reset();
        const secs = ((performance.now() - t0) / 1000).toFixed(1);
        setStatus(tr('photoreal.status_render_started', { s: secs }, 'Renderizando… (cena preparada em ' + secs + 's)'));

        samplesDone = 0;
        loopActive = true;
        // Watchdog do "0/250 travado": samples preso em 0 com o loop
        // rodando sem erro = compilação ASSÍNCRONA do shader ainda em
        // andamento (renderSample vira no-op e desenha só a prévia lisa
        // enquanto isso). Em GPU/driver lento isso leva 1-2 min de verdade
        // — então primeiro AVISA o que está acontecendo; se passar de 25s,
        // tenta UM chute de recuperação leve (reset); se passar de 120s,
        // tenta o reset PESADO (novo contexto WebGL) uma única vez.
        const loopStart = performance.now();
        let recoveryTried = false;
        /* Limite do reset pesado (2026-09-24): era 120s fixo e na máquina do
           Matt a compilação passava disso — "chega nos 120 e volta pro
           início", e na 2ª vez desistia. Matar uma compilação que estava
           quase pronta só piora. Agora: pelo menos 5 min, ou 2,5x o tempo
           que levou da última vez nesta máquina. */
        const compileEst = lastCompileSecs() || 120;
        const HARD_RESET_SECS = Math.max(300, compileEst * 2.5);
        let renderStart = null; // quando a 1ª amostra chegou (fim da compilação)
        setProgress(0, tr('photoreal.bar_compiling', { eta: fmtSecs(compileEst) }, 'Compilando na GPU — estimativa ' + fmtSecs(compileEst) + (lastCompileSecs() ? ' (tempo da última vez nesta máquina)' : ' (1ª vez: sem histórico, chute)')));
        const loop = () => {
          if (!loopActive) return;
          try {
            pathTracer.renderSample();
            samplesDone = Math.round(pathTracer.samples);
            if (samplesDone >= 1 && renderStart === null) {
              renderStart = performance.now();
              saveCompileSecs((renderStart - loopStart) / 1000);
            }
            if (samplesDone >= 3) { dlBtn.disabled = false; }
            if (samplesDone >= TARGET_SAMPLES) {
              loopActive = false;
              setStatus(tr('photoreal.status_done', { n: samplesDone }, 'Pronto — ' + samplesDone + ' amostras. Baixa o PNG ou fecha.'));
              setProgress(1, tr('photoreal.bar_done', null, 'Concluído'));
              maybeAutoSave();
              return;
            }
            if (samplesDone < 1) {
              const waited = Math.round((performance.now() - loopStart) / 1000);
              const fracC = Math.min(0.97, waited / compileEst);
              const restC = compileEst - waited;
              setProgress(fracC, restC > 0
                ? tr('photoreal.bar_compiling_eta', { eta: fmtSecs(restC), total: fmtSecs(compileEst) }, 'Compilando na GPU — faltam ~' + fmtSecs(restC) + ' (estimativa: ' + fmtSecs(compileEst) + ')')
                : tr('photoreal.bar_compiling_over', { s: fmtSecs(waited), limit: fmtSecs(HARD_RESET_SECS) }, 'Compilando na GPU há ' + fmtSecs(waited) + ' — mais que da última vez; aguarda, reinicia sozinho só depois de ' + fmtSecs(HARD_RESET_SECS)));
              /* A biblioteca diz se a GPU AINDA está compilando
                 (pathTracer.isCompiling — KHR_parallel_shader_compile). Enquanto
                 for true, a GPU está trabalhando: NUNCA reinicia, por mais que
                 demore (na máquina do Matt, Intel UHD via D3D11, passou de 4
                 min — 24/09: "demorou quase 10 min e deu essa mensagem; saí,
                 entrei de novo e aí começou a renderizar" — ou seja, a
                 compilação tinha terminado em segundo plano e o reset só
                 atrapalhava). O reset pesado fica só pro caso real de travar:
                 isCompiling=false, sem amostra, por mais de 30 s. */
              const gpuCompilando = !!(pathTracer && pathTracer.isCompiling);
              const travado = !gpuCompilando && waited > 30;
              if (gpuCompilando && waited > HARD_RESET_SECS) {
                setProgress(0.97, tr('photoreal.bar_compiling_long', { s: fmtSecs(waited) }, 'A GPU ainda está compilando (' + fmtSecs(waited) + ') — está demorando, mas está trabalhando; não fecha a tela'));
              }
              if (travado) {
                loopActive = false;
                if (!hardResetTried) {
                  hardResetTried = true;
                  setStatus(tr('photoreal.status_gpu_reset', null, 'A GPU travou compilando o render — reiniciando automaticamente (só desta vez, não precisa sair da tela)…'));
                  disposeRenderer();
                  if (createFreshRenderer()) {
                    attachAndSizeCanvas();
                    dlBtn.disabled = true;
                    runPathTracerAttempt();
                  }
                } else {
                  setStatus(tr('photoreal.status_gpu_failed', null, 'A GPU não terminou de compilar o render mesmo depois de reiniciar — recarrega a página inteira (F5) e tenta de novo, ou testa em outro navegador/aparelho.'));
                }
                return;
              }
              if (waited > 25 && !recoveryTried) {
                recoveryTried = true;
                try { pathTracer.reset(); } catch (e) { /* segue esperando */ }
              }
              setStatus(tr('photoreal.status_compiling', { s: waited }, 'Compilando o render na GPU… ' + waited + 's (normal levar 1-2 min na 1ª vez; a imagem lisa é só a prévia)'));
            } else {
              setStatus(tr('photoreal.status_rendering', { n: samplesDone, total: TARGET_SAMPLES }, 'Renderizando… ' + samplesDone + ' / ' + TARGET_SAMPLES + ' amostras'));
              // Fase 2: amostras — progresso exato, tempo restante pela taxa real.
              const elapsedR = (performance.now() - renderStart) / 1000;
              const rate = samplesDone / Math.max(elapsedR, 0.001);
              const restR = rate > 0 ? (TARGET_SAMPLES - samplesDone) / rate : 0;
              setProgress(samplesDone / TARGET_SAMPLES, tr('photoreal.bar_rendering', { n: samplesDone, total: TARGET_SAMPLES, eta: fmtSecs(restR) }, 'Renderizando ' + samplesDone + ' / ' + TARGET_SAMPLES + ' amostras — faltam ~' + fmtSecs(restR)));
            }
            requestAnimationFrame(loop);
          } catch (err) {
            loopActive = false;
            setProgress(null);
            console.error(err);
            setStatus(tr('photoreal.status_render_error', { msg: (err && err.message ? err.message : err) }, 'Erro no render: ' + (err && err.message ? err.message : err)));
          }
        };
        requestAnimationFrame(loop);
      });
    }

    try {
      if (typeof RenderFielLibs === 'undefined') {
        setStatus(tr('photoreal.status_downloading_engine', null, 'Baixando motor de render (~250 KB, só na 1ª vez)…'));
        await ensureBundle();
      }
      T = RenderFielLibs.THREE;

      if (!renderer) {
        if (!createFreshRenderer()) return;
      }
      if (renderer.domElement.parentNode !== canvasWrapEl) {
        canvasWrapEl.innerHTML = '';
        canvasWrapEl.appendChild(renderer.domElement);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
      }

      pendingTextures = []; // só espera pelas texturas NOVAS desta foto (cache não re-baixa)
      const built = buildProjectScene(sceneData);
      scene = built.scene;
      camera = built.camera;
      // Formato da FOTO travado em 4:3 (pedido do usuário 2026-08-03: "imagem
      // maior e mais quadrada" — antes seguia o aspect esticado/panorâmico do
      // canvas do viewer). A POSIÇÃO/ângulo continuam vindo da câmera da
      // vista 3D; só o recorte vertical abre mais (mostra mais teto/chão).
      // maxWidth via 76vh garante que a imagem 4:3 GRANDE caiba na altura da
      // tela sem rolagem, centrada no modal largo.
      camera.aspect = PHOTO_ASPECT;
      camera.updateProjectionMatrix();
      canvasWrapEl.style.aspectRatio = String(PHOTO_ASPECT);
      canvasWrapEl.style.maxWidth = 'min(100%, calc(76vh * ' + PHOTO_ASPECT + '))';
      canvasWrapEl.style.margin = '0 auto';
      // Resolução INTERNA limitada a 1280px (2026-08-03, travou em "0/250":
      // com a janela grande o canvas foi a ~1500px e o par compilação de
      // shader + amostra ficou pesado demais — em GPU fraca a compilação
      // assíncrona nunca "termina" e o contador fica em 0 pra sempre,
      // mostrando só a prévia lisa). O CSS estica o canvas pro tamanho da
      // janela (width:100%), então a IMAGEM continua grande na tela — só o
      // buffer de render que é menor. 1280×960 é mais que suficiente pro
      // PNG baixado.
      const displayW = Math.max(canvasWrapEl.clientWidth, 320);
      const renderW = Math.min(displayW, 1280);
      renderer.setSize(renderW, Math.max(Math.round(renderW / PHOTO_ASPECT), 120), false);

      if (pendingTextures.length) {
        setStatus(tr('photoreal.status_loading_textures', { n: pendingTextures.length }, 'Carregando texturas das cores (' + pendingTextures.length + ')…'));
        // Cada promise resolve TAMBÉM em erro (nunca trava pra sempre);
        // teto de 15s por segurança — o que não chegou vai sem textura.
        await Promise.race([
          Promise.all(pendingTextures),
          new Promise((r) => setTimeout(r, 15000))
        ]);
      }

      await runPathTracerAttempt();
    } catch (err) {
      console.error(err);
      setStatus(tr('photoreal.status_error', { msg: (err && err.message ? err.message : err) }, 'Erro: ' + (err && err.message ? err.message : err)));
    }
  }

  return { open };
})();
