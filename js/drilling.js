// drilling.js — FURAÇÃO (migrations 038 + 043): gera os arquivos .ban
// (MicroDrawBan_XML v3.0) pras máquinas de furação, um por peça única do
// pedido, a partir das peças já RESOLVIDAS pelo admin
// (resolvePiecesForViewer em admin.js — mesmo formato de "parts" que o
// viewer3d.js recebe: position_role, medidas finais em mm, offsets
// avaliados, positioning, hinge_side, child_pieces recursivo).
//
// TRÊS ORIGENS DE FURO (modelo de PROPAGAÇÃO, migration 043):
//  1. FURAÇÃO PADRÃO — cadastrada por componente (component_drillings),
//     fórmulas em C/L/E do plano de CADASTRO da peça (C = faceA na
//     horizontal, L = faceB — se a peça girar pro corte, o padrão gira
//     junto em localToMachine). As peças "padrão" (base, fundo, travessa,
//     porta...) carregam TODA a própria furação aqui — ela nunca muda, só
//     escala com as fórmulas.
//  2. CONTRA-FURO PROPAGADO — furo de BORDA cadastrado com counter_diameter/
//     counter_depth: quando aquela borda ENCOSTA na face de outra peça do
//     módulo (tolerância touch_tolerance_mm), a peça tocada recebe um furo
//     de face naquele exato ponto. Campos nulos = não propaga (exceções).
//     Substitui o antigo padrão global de toque (drilling_touch_holes,
//     DEPRECIADO — config.touchHoles é aceito e ignorado).
//  2b. CONTRA-FURO REVERSO (migration 054) — furo de FACE cadastrado com
//     counter_diameter/counter_depth: quando a BORDA de outra peça encosta
//     NAQUELA face (peça em pé apoiada, ex: lateral sobre o topcover), a
//     peça apoiada recebe um furo entrando pela borda que encostou, no ponto
//     exato do contato (ex: cavilha Ø8 / canal do bolt minifix). Se a linha
//     também tiver counter_face_* (Ø/prof/offset), a peça apoiada ganha AINDA
//     o copo na FACE dela (tambor minifix Ø12), na mesma linha do furo de
//     borda, a offset mm da borda que encostou, entrando pela face voltada
//     pro interior do módulo. É o sistema base→lateral ao contrário.
//  3. DOBRADIÇA AUTOMÁTICA — peça com hinge_side != 'none' ganha copo 35mm +
//     2 marcações por dobradiça na PORTA (mesmas posições do 3D/preço), e a
//     LATERAL do lado da dobradiça ganha os furos da BASE (2 por dobradiça,
//     na altura do copo, recuados da borda frontal — hinge_plate_* em
//     drilling_settings).
//
// ESPELHAMENTO ESQ/DIR (migration 043): peça com position_role='right' tem
// o programa INTEIRO espelhado no plano local (v' = faceB - v, bordas v0/v1
// trocadas, face<->verso invertidos nos furos propagados) — a lateral
// direita é a gêmea espelhada da esquerda e gera um .ban PRÓPRIO. O cadastro
// (component_drillings) é interpretado como coordenadas do MÓDULO (mesmo
// ponto físico nas duas gêmeas); o espelho acontece só na hora de escrever
// o desenho/arquivo.
//
// GEOMETRIA: reconstrução "zero-absoluto" do viewer3d.js (placePieceInBox),
// refeita aqui em MILÍMETROS e em COORDENADAS DE CANTO (origem no canto
// chão-fundo-esquerda do container, x=0..W / y=0..H / z=0..D) em vez do
// frame centrado do THREE — mais simples pra medir distância entre faces.
// legH é ignorado de propósito: ele desloca o corpo INTEIRO igualmente, não
// muda nenhuma posição relativa entre peças (e furação só depende disso).
// (Exceção teórica: baseboard não sobe com legH no viewer — se um dia
// rodapé precisar de contra-furo em módulo com pés, revisar aqui.)
//
// COORDENADAS DA MÁQUINA (.ban): plano da peça deitada, X = 0..Width
// (Width = a MAIOR das duas dimensões de face), Y = 0..-Hight (NEGATIVO,
// convenção do formato), Z negativo entrando na chapa. Furo vertical
// (HoleV) entra pela face de cima (Face="A"); furo horizontal (HoleH)
// entra pelas bordas (Face="L"/"R" nas extremidades do X — únicos códigos
// confirmados nos .ban de exemplo da máquina; "B" pro verso e "T"/"B" pras
// bordas do Y são PALPITE, marcado abaixo, até termos um exemplo real).
(function (global) {
  'use strict';

  // ---- utilidades ----------------------------------------------------

  // Mesmo splitThickness do viewer3d.js, em mm — decide qual dimensão é a
  // espessura da chapa (explícito via positioning, senão a menor das três).
  function splitThickness(w, h, d, positioning) {
    if (positioning === 'horizontal') return { thickness: h, faceA: w, faceB: d };
    if (positioning === 'vertical') return { thickness: w, faceA: h, faceB: d };
    if (positioning === 'vertical_no_plano' || positioning === 'horizontal_no_plano') {
      return { thickness: d, faceA: w, faceB: h };
    }
    const dims = [w, h, d];
    const minIdx = dims.indexOf(Math.min(w, h, d));
    const thickness = dims[minIdx];
    const rest = dims.filter(function (_, i) { return i !== minIdx; });
    return { thickness, faceA: rest[0], faceB: rest[1] };
  }

  // Versão com EIXOS: além das medidas, diz a qual dimensão cadastrada
  // (w/h/d) cada papel do plano corresponde — usada pela peça 'free', cujas
  // medidas mapeiam DIRETO pros eixos do módulo (largura->X, altura->Y,
  // profundidade->Z, ver placePieceInBox 'free' no viewer3d).
  function splitThicknessAxes(w, h, d, positioning) {
    const dims = { w: w, h: h, d: d };
    let tKey;
    if (positioning === 'horizontal') tKey = 'h';
    else if (positioning === 'vertical') tKey = 'w';
    else if (positioning === 'vertical_no_plano' || positioning === 'horizontal_no_plano') tKey = 'd';
    else {
      const arr = [w, h, d];
      tKey = ['w', 'h', 'd'][arr.indexOf(Math.min(w, h, d))];
    }
    const rest = ['w', 'h', 'd'].filter(function (k) { return k !== tKey; });
    return {
      t: { thickness: dims[tKey], faceA: dims[rest[0]], faceB: dims[rest[1]] },
      tKey, aKey: rest[0], bKey: rest[1]
    };
  }

  function resolveThicknessMm(part) {
    if (!part) return 0;
    return splitThickness(part.width_mm || 0, part.height_mm || 0, part.depth_mm || 0, part.positioning).thickness;
  }

  // Formata número pro .ban: até 2 casas, sem zeros à direita (exemplos da
  // máquina misturam "969.0" no Plane e "484.5"/"24" nos furos).
  function fmt(n) {
    return String(parseFloat((Math.round(n * 100) / 100).toFixed(2)));
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  }

  // ---- caixa da peça no frame de canto do container -------------------
  // Devolve null pra papéis sem posição 3D reconstituível pra propagação
  // (drawer/handle/leg/front/other) — essas peças ainda recebem furação
  // padrão e de dobradiça, só não participam do contato borda-face.
  // uAxis/vAxis/tAxis: a qual eixo do MÓDULO correspondem faceA, faceB e a
  // espessura desta peça.
  // PEÇA GIRADA FORA DE 90° (2026-09-29, aéreo de canto 45°): a porta a 45°
  // não tem caixa alinhada aos eixos — qualquer caixa que se desse pra ela
  // seria mentira, e mentira aqui vira contra-furo em peça errada (a caixa
  // "reta" da porta passava a 1,3 mm de um furo de borda da base e recebia
  // o pino). Sem caixa ela não entra em contato nenhum; a furação DELA
  // (copo/marcação) continua saindo por collectHingeHolesModulo, no frame
  // dela mesma, e a base da dobradiça na lateral sai por
  // collectHingePlates45.
  function giradaForaDe90(part) {
    const rot = (((part && part.rotation_y_deg) || 0) % 360 + 360) % 360;
    return rot % 90 !== 0;
  }
  // PORTA GIRADA (2026-09-30, base de canto 90°): a porta da asa em Z é uma
  // peça 'free' com rotation_y_deg=90. A caixa 'free' mapeia w->X sem saber
  // do giro, então a caixa sairia deitada no eixo errado — e porta girada
  // não participa de contato nenhum de qualquer jeito (ela ABRE). Mesma
  // regra da porta a 45°: sem caixa; copo/marcação saem no frame dela e a
  // base da dobradiça por collectHingePlates45 (que já é geométrica).
  function semCaixaAlinhada(part) {
    if (giradaForaDe90(part)) return true;
    const rot = (((part && part.rotation_y_deg) || 0) % 360 + 360) % 360;
    return rot !== 0 && !!hingeSideOf(part);
  }

  // ==========================================================================
  // QUIRALIDADE DO .BAN — PEÇA VERTICAL SAÍA ESPELHADA (2026-10-21)
  // ==========================================================================
  // Matt, pedido montado no cliente: "o sistema espelhou o móvel... o
  // gaveteiro ficou na direita; o que está escrito como lateral direita é na
  // prática uma esquerda e vice-versa" — e a lateral não dá pra trocar de
  // lado (rodapé embaixo, furação do fundo atrás).
  //
  // Causa: o plano da máquina é (X, Y negado, Z saindo da Face A). Pra peça
  // DEITADA (espessura em Y: base, topo, prateleira) o caminho
  // u -> X, v -> -Y, Face A = lado +t é uma ROTAÇÃO — peça certa. Pra peça
  // com a espessura em X (lateral, divisória vertical, lateral de gaveta) ou
  // em Z (fundo, rodapé, painel de frente) a mesma regra dá um REFLEXO:
  // u x v = +t em vez de -t. O .ban da lateral ESQUERDA furava uma lateral
  // DIREITA (e vice-versa) — furos no lugar certo da chapa, mas na mão
  // trocada. Peça simétrica não sente; peça com gaveteiro de um lado só,
  // base de dobradiça, LED, recorte de rodapé sente.
  //
  // Conserto: nessas peças o comprimento (u) é invertido NA ESCRITA da
  // máquina — furo, recorte (Outline) e rasgo de LED, os três juntos. A
  // borda da frente (v) continua onde sempre esteve no arquivo, então o
  // operador não muda nada na hora de colocar a chapa. Face A/B não mudam.
  // O 3D (holesNoModulo) desfaz a inversão pela marca `_eu` do furo.
  // Bancada: scripts/tests/teste-quiralidade-ban.js (confere, peça por peça,
  // que mundo -> arquivo é rotação e não reflexo).
  //
  // EXCEÇÃO — PORTA (peça com dobradiça, ou chapa de dentro de um modelo de
  // porta): ela é furada de COSTAS pra cima (o copo é na face de trás), e com
  // a face de trás como Face A o caminho antigo já era rotação — porta
  // sempre saiu certa. collectAssembly marca essas peças com _frentePorta
  // antes de emitir qualquer furo.
  function espelhaNaMaquina(tAxis, part) {
    if (part && part._frentePorta) return false;
    return tAxis === 'x' || tAxis === 'z';
  }
  function marcaFrentePorta(parts) {
    const marca = function (p) {
      if (!p) return;
      p._frentePorta = true;
      (p.child_pieces || []).forEach(marca);
    };
    (parts || []).forEach(function (p) { if (p && hingeSideOf(p)) marca(p); });
  }
  // PEÇA DEITADA MONTADA VIRADA (2026-11-16, closet canto 90°). Matt: "na base
  // de cabide inferior os furos do tambor ficam pra cima, eles devem ficar pra
  // baixo, pra não aparecerem". Tambor embaixo = furo no "verso" (Face B), e o
  // código da Face B nunca foi confirmado na máquina. Mesma saída do painel
  // 'back' virado (ver pieceBox, _viradaU): a peça é marcada como ESPELHADA —
  // a máquina fura pela Face A, como sempre, e o montador vira a chapa. Vale
  // pra peça cujo PROGRAMA tem todos os furos de face no verso: é o cadastro
  // dizendo "esta chapa é montada de barriga pra baixo".
  function marcaViradas(parts, holesByPattern) {
    if (!holesByPattern) return;
    const visita = function (lista) {
      (lista || []).forEach(function (p) {
        if (!p) return;
        if (p.is_module) { visita(p.child_pieces); return; }
        const rows = p.drilling_pattern_id ? holesByPattern[p.drilling_pattern_id] : null;
        const deFace = (rows || []).filter(function (r) { return !/^borda_/.test(r.face || ''); });
        p._viradaV = deFace.length > 0 && deFace.every(function (r) { return r.face === 'verso'; });
      });
    };
    visita(parts);
  }
  // Eixo da espessura da peça no módulo — a MESMA conta de pieceBox, sem os
  // efeitos colaterais dele (pieceBox grava _viradaU). Peça sem caixa (frente,
  // gaveta, puxador, peça girada fora de 90°) devolve null: os furos dela não
  // passam por emitLocalHole e não são invertidos — o recorte/LED também não.
  function eixoEspessuraDaPeca(part) {
    if (!part || semCaixaAlinhada(part)) return null;
    const role = part.position_role || 'other';
    if (role === 'left' || role === 'right' || role === 'drawer_side') return 'x';
    if (role === 'top' || role === 'bottom' || role === 'countertop' || role === 'shelf') return 'y';
    if (role === 'back' || role === 'baseboard') return 'z';
    if (role === 'free') {
      const ax = splitThicknessAxes(part.width_mm || 0, part.height_mm || 0, part.depth_mm || 0, part.positioning);
      return { w: 'x', h: 'y', d: 'z' }[ax.tKey];
    }
    return null;
  }

  function pieceBox(part, W, H, D, index, count, bounds) {
    const role = part.position_role || 'other';
    if (semCaixaAlinhada(part)) return null;
    const t = splitThickness(part.width_mm || 0, part.height_mm || 0, part.depth_mm || 0, part.positioning);
    const offX = part.offset_x_mm || 0;
    const offY = part.offset_y_mm || 0;
    const offZ = part.offset_z_mm || 0;

    if (role === 'left' || role === 'right') {
      // espessura no X; faceA no Y (altura), faceB no Z (profundidade)
      return {
        part, role, t,
        x0: offX, sx: t.thickness,
        y0: offY, sy: t.faceA,
        z0: offZ, sz: t.faceB,
        uAxis: 'y', vAxis: 'z', tAxis: 'x',
        mirrorAxis: role === 'right' ? 'v' : null
      };
    }
    if (role === 'drawer_side') {
      // LATERAL DE GAVETA (migration 118) — mesma caixa de 'left'/'right'
      // (espessura no X, altura no Y, profundidade no Z), só que aqui a
      // ALTURA é a MENOR das duas medidas que sobram e a PROFUNDIDADE é a
      // MAIOR: é uma lateral deitada. Ver placePieceInBox no viewer3d.js.
      // Com o cadastro 19.5/H/D e H<D as duas contas coincidem; a diferença
      // só aparece se o cadastro escrever as medidas na outra ordem.
      //
      // ESTA BRANCH FALTAVA (2026-08-18) e o sintoma foi exatamente o da
      // armadilha do arquivo "4 cópias do resolvedor de peças": pieceBox
      // devolvia null pro papel novo, a lateral não entrava no contato
      // borda-face, o contra-furo da travessa nunca chegava nela e a peça
      // sumia da lista de furação — sem erro, sem aviso.
      //
      // t2 acompanha a troca: o plano local da furação é u = faceA (altura),
      // v = faceB (profundidade), igual à lateral do casco. Sem isso o padrão
      // de furos sairia transposto quando as medidas vêm na outra ordem.
      const t2 = {
        thickness: t.thickness,
        faceA: Math.min(t.faceA, t.faceB),
        faceB: Math.max(t.faceA, t.faceB)
      };
      return {
        part, role, t: t2,
        x0: offX, sx: t2.thickness,
        y0: offY, sy: t2.faceA,
        z0: offZ, sz: t2.faceB,
        uAxis: 'y', vAxis: 'z', tAxis: 'x',
        mirrorAxis: null
      };
    }
    if (role === 'top' || role === 'bottom' || role === 'countertop') {
      return {
        part, role, t,
        x0: offX, sx: t.faceA,
        y0: offY, sy: t.thickness,
        z0: offZ, sz: t.faceB,
        uAxis: 'x', vAxis: 'z', tAxis: 'y'
      };
    }
    if (role === 'back' || role === 'baseboard') {
      // fundo: faceA no X (largura), faceB no Y (altura), espessura no Z —
      // mesma ancoragem zero-absoluto do viewer3d (placePieceInBox 'back').
      //
      // FUNDO NA METADE DA FRENTE = PEÇA VIRADA (2026-09-29, aéreo de canto
      // 45°): a lateral da frente-esquerda daquele módulo é cadastrada como
      // 'back' deslocado pra z=D-E — é um painel com a espessura em Z, como o
      // fundo, só que de frente pra trás. Todo furo dela entra pela face
      // voltada pro interior (-Z), que no desenho canônico do fundo seria o
      // "verso" (Face B, código nunca confirmado na máquina). Marcando a
      // peça como ESPELHADA em u (largura), igual a gêmea direita é em v, os
      // furos saem em Face A e o desenho vira a peça como a fábrica vira.
      const virada = (offZ + t.thickness / 2) > D / 2;
      // recorteRects (que não vê a caixa) precisa espelhar o L em u do mesmo
      // jeito — a marca fica na peça resolvida, que é transitória.
      part._viradaU = virada;
      return {
        part, role, t,
        x0: offX, sx: t.faceA,
        y0: offY, sy: t.faceB,
        z0: offZ, sz: t.thickness,
        uAxis: 'x', vAxis: 'y', tAxis: 'z',
        mirrorAxis: virada ? 'u' : null
      };
    }
    if (role === 'shelf') {
      // Distribuição automática no vão interno — mesma conta do viewer3d
      // (placePieceInBox 'shelf'), em mm e frame de canto.
      const innerLow = (bounds && bounds.innerBottomY) || 0;
      const innerHigh = (bounds && bounds.innerTopY) || H;
      const span = Math.max(innerHigh - innerLow, 10);
      const yCenter = innerLow + span * ((index + 1) / (count + 1));
      return {
        part, role, t,
        x0: W / 2 - t.faceA / 2 + offX, sx: t.faceA,
        y0: yCenter - t.thickness / 2 + offY, sy: t.thickness,
        z0: D / 2 - t.faceB / 2 + offZ, sz: t.faceB,
        uAxis: 'x', vAxis: 'z', tAxis: 'y'
      };
    }
    if (role === 'free') {
      // Suporte em L do cabide de canto (closet canto 90°, 2026-11-16): item
      // comprado, parafusado embaixo da prateleira — não é chapa, não entra
      // em contato nenhum.
      if (part.shape_type === 'suporte_cabide_canto') return null;
      // Painel da tampa curva (28/12): cadastrado ABERTO e montado dobrado — não tem
      // caixa; os furos dele saem de collectCantoCurvo.
      if (global.CantoCurvo && global.CantoCurvo.ehPainel(part)) return null;
      // Cabide GIRADO 90°/270° (asa em Z do closet canto 90°): o tubo corre
      // em Z. Mesma troca de pegada do viewer3d (swapFootprint): w vai pra Z,
      // d pra X. Só pro cabide — o resto das peças 'free' giradas segue como
      // sempre (ver semCaixaAlinhada).
      const rotRod = (((part.rotation_y_deg || 0) % 360) + 360) % 360;
      if (part.shape_type === 'oval_rod' && (rotRod === 90 || rotRod === 270)) {
        return {
          part, role, t: { thickness: part.width_mm || 0, faceA: part.height_mm || 0, faceB: part.depth_mm || 0 },
          x0: offX, sx: part.depth_mm || 0,
          y0: offY, sy: part.height_mm || 0,
          z0: offZ, sz: part.width_mm || 0,
          uAxis: 'y', vAxis: 'x', tAxis: 'z'
        };
      }
      // Posição livre (migration 027): medidas mapeadas DIRETO pros eixos
      // (w->X, h->Y, d->Z) e posição 100% pelos offsets — é assim que
      // travessas/divisórias custom são cadastradas, e elas AGORA participam
      // da propagação (decisão do usuário, 2026-07-11).
      const ax = splitThicknessAxes(part.width_mm || 0, part.height_mm || 0, part.depth_mm || 0, part.positioning);
      const axisOf = { w: 'x', h: 'y', d: 'z' };
      return {
        part, role, t: ax.t,
        x0: offX, sx: part.width_mm || 0,
        y0: offY, sy: part.height_mm || 0,
        z0: offZ, sz: part.depth_mm || 0,
        uAxis: axisOf[ax.aKey], vAxis: axisOf[ax.bKey], tAxis: axisOf[ax.tKey],
        // chapa deitada com o programa todo no verso = montada virada (marcaViradas)
        mirrorAxis: (part._viradaV && axisOf[ax.tKey] === 'y') ? 'v' : null
      };
    }
    return null;
  }

  // ---- conversão plano local <-> plano da máquina ----------------------
  // Plano local da peça: u = 0..faceA, v = 0..faceB — a orientação em que a
  // furação é CADASTRADA (faceA na horizontal). Plano da máquina: X ao longo
  // da MAIOR face (convenção Width>=Hight dos .ban de exemplo, igual à
  // lista de corte C=maior/L=média).
  // GIRO DE 90° NO ARQUIVO DA MÁQUINA — SÓ QUANDO PRECISA (2026-09-24).
  //
  // Antes: girava sempre que faceB > faceA ("Width >= Hight", convenção
  // tirada dos .ban de exemplo, que eram todos deitados). Efeito colateral
  // que só apareceu no 1º lote real (PC-002278, fundo do Wall Cabinet 032,
  // 376 largo × 799 alto): girada, a peça fica com os furos de BORDA das
  // pontas (borda_esq/dir, o pino que entra na lateral) nas bordas de
  // cima/baixo do plano da máquina — que saem como HoleH Face="T"/"B",
  // códigos que nunca foram confirmados com arquivo real (só A/L/R foram).
  // A máquina não entendeu: Matt, "os furos de 8 mm na face ainda estão lá,
  // que deveriam estar nos topos". Os fundos deitados do mesmo lote
  // (47/48/51, 723 × 443) saíram certos porque não giravam.
  //
  // Agora: a peça sai como foi cadastrada (X = faceA, Y = faceB) e só gira
  // quando faceB passa do que a furadeira consegue passar em Y
  // (FURADEIRA_LADO_MAX_MM = 1050, ver limite_furadeira_1050mm_fundo_deitado)
  // — porta alta, painel alto. Aí cai nas bordas do Y, que desde 09/10
  // saem com os códigos certos da spec, U/D (ver holeToXml).
  //
  // Plane com Width < Hight passa a existir no arquivo (ex.: 375.7 × 799.2).
  // Se a máquina recusar isso, o caminho alternativo é confirmar os códigos
  // T/B e voltar a girar — não mexer aqui sem um .ban real na mão.
  const FURADEIRA_LADO_MAX_MM = 1050;
  // Medida da peça no .ban = a medida CORTADA, inteira (regra do Matt,
  // 16/10: até ,7 pra baixo, de ,8 pra cima — Pricing.arredondaMm). Os
  // furos continuam calculados na medida exata; addHole encosta na borda o
  // que passar dela por fração de mm.
  function mmCorte(v) {
    return (global.Pricing && global.Pricing.arredondaMm) ? global.Pricing.arredondaMm(v) : v;
  }
  function machineDims(t) {
    const flip = t.faceB > t.faceA && t.faceB > FURADEIRA_LADO_MAX_MM;
    return {
      flip,
      C: mmCorte(flip ? t.faceB : t.faceA), // Width do Plane
      L: mmCorte(flip ? t.faceA : t.faceB), // Hight do Plane
      E: t.thickness
    };
  }

  // Quando faceB > faceA a peça precisa GIRAR 90° pra deitar com o lado
  // maior na horizontal — e o padrão de furos gira JUNTO, como rotação
  // rígida com a mesma face pra cima: (u,v) -> (faceB - v, u). Antes
  // (corrigido 2026-07-14) era só troca de eixos {x:v, y:u}, que é uma
  // TRANSPOSIÇÃO (espelho na diagonal), não rotação — o padrão saía
  // espelhado e os furos não respeitavam as distâncias dos cantos do
  // cadastro original.
  function localToMachine(t, u, v) {
    const m = machineDims(t);
    return m.flip ? { x: t.faceB - v, y: u } : { x: u, y: v };
  }

  function machineToLocal(t, x, y) {
    const m = machineDims(t);
    return m.flip ? { u: y, v: t.faceB - x } : { u: x, v: y };
  }

  // Borda do plano local ('u0'|'u1'|'v0'|'v1') -> face da máquina.
  // 'borda_esq' = x=0, 'borda_dir' = x=Width, 'borda_sup' = y=0,
  // 'borda_inf' = y=Hight. Com flip, segue a MESMA rotação de 90° do
  // localToMachine: u0 (x local 0) vira a borda de cima, e v0 (y local 0)
  // vira a borda DIREITA (x = faceB - 0 = Width).
  function edgeFace(t, edge) {
    const m = machineDims(t);
    const map = m.flip
      ? { u0: 'borda_sup', u1: 'borda_inf', v0: 'borda_dir', v1: 'borda_esq' }
      : { u0: 'borda_esq', u1: 'borda_dir', v0: 'borda_sup', v1: 'borda_inf' };
    return map[edge];
  }

  // Sentido cadastrado (component_drillings.face) -> aresta REAL da peça
  // ('u0'/'u1'/'v0'/'v1' no plano faceA×faceB). FIXO — não depende de qual
  // dimensão virou comprimento/largura no corte desta instância: a peça
  // sempre "nasce" cadastrada com faceA na horizontal (borda_esq/dir = as
  // duas pontas de faceA), então quem decide a FACE DE MÁQUINA final é
  // sempre o edgeFace acima, avaliado com o flip REAL desta peça. Antes
  // dessa correção (2026-07-12), esse passo usava o mesmo flip do edgeFace
  // e cancelava a correção pra peças não-espelhadas: uma furação "Borda
  // esquerda" sempre saía na borda esquerda LITERAL do plano de corte,
  // mesmo quando a peça precisou girar pra caber (altura real > largura
  // real) — aí ela saía fisicamente em cima/embaixo em vez de na lateral.
  const REAL_EDGE_OF_FACE = { borda_esq: 'u0', borda_dir: 'u1', borda_sup: 'v0', borda_inf: 'v1' };

  // Furo de borda cadastrado (row.face + x/y já avaliados pela fórmula) ->
  // {u,v,edge} no plano REAL da peça (faceA×faceB). borda_esq/dir correm ao
  // longo de faceB (usa o Y cadastrado como posição na aresta); borda_sup/
  // inf correm ao longo de faceA (usa o X cadastrado). Não faz mirror da
  // gêmea direita — isso é responsabilidade de emitLocalHole.
  function edgeRealUV(t, row, x, y) {
    const edge = REAL_EDGE_OF_FACE[row.face];
    if (!edge) return null;
    const along = (edge === 'u0' || edge === 'u1') ? y : x;
    if (edge === 'u0') return { u: 0, v: along, edge };
    if (edge === 'u1') return { u: t.faceA, v: along, edge };
    if (edge === 'v0') return { u: along, v: 0, edge };
    return { u: along, v: t.faceB, edge };
  }

  // Resolve um furo cadastrado (face + x/y já avaliados) pras coordenadas
  // FINAIS da máquina desta peça (t), já com a correção de sentido dos
  // furos de borda aplicada. Furo de face não tem ambiguidade de aresta —
  // sai como cadastrado. Usado tanto pelo gerador (peça sem box, ex:
  // gaveta/puxador/pé) quanto pela prévia 2D do admin, pra nunca divergir
  // do .ban real.
  function resolveDrillingHoleXY(t, row, x, y) {
    if (!/^borda_/.test(row.face || '')) {
      // furo de face: x/y cadastrados são coordenadas LOCAIS (faceA×faceB);
      // gira junto com a peça se ela precisou deitar pro corte
      const posF = localToMachine(t, x, y);
      return { face: row.face || 'face', x: posF.x, y: posF.y };
    }
    const r = edgeRealUV(t, row, x, y);
    if (!r) return null;
    const pos = localToMachine(t, r.u, r.v);
    return { face: edgeFace(t, r.edge), x: pos.x, y: pos.y };
  }

  // ---- emissão de furos --------------------------------------------------
  // Cada furo vai pro array `holes` do part como
  // { face, x, y, diameter, depth, tipo } já em coordenadas da MÁQUINA (x/y
  // positivos; o formatador nega o y). face: 'face'|'verso'|'borda_esq'|
  // 'borda_dir'|'borda_sup'|'borda_inf'.
  //
  // ======================================================================
  // `tipo` — O CARIMBO DE ORIGEM DO FURO (2026-08-18, migration 119)
  // ======================================================================
  // Serve pra dizer QUE FERRAGEM entra neste furo. Não é enfeite: sem ele o
  // vínculo item comprado <-> módulo é impossível de fazer certo.
  //
  // O caso que obrigou: a migration 114 fixou "Ø8 = cavilha" e a 116 usa Ø8
  // como PINO DO MINIFIX. Mesmo diâmetro, mesma face, profundidades
  // parecidas. Contar "todo furo de Ø8 de face = 1 cavilha" contaria a
  // cavilha certa MAIS um fantasma em cada junta minifix do tipo da base.
  //
  // O dado que separa os dois EXISTE no cadastro (a coluna counter_face_*, o
  // tambor) e morria aqui: o furo emitido era só geometria. Agora cada ponto
  // de emissão carimba o que ele já sabe — informação que estava sendo
  // jogada fora, não informação nova.
  //
  //   proprio_face / proprio_borda   do cadastro da PRÓPRIA peça
  //   contrafuro_face                recebido na FACE por propagação de uma
  //                                  BORDA vizinha (= pino do minifix na
  //                                  lateral; NÃO é cavilha)
  //   contrafuro_borda               recebido na BORDA por propagação de uma
  //                                  FACE vizinha (canal da cavilha/do pino)
  //   copo_tambor                    o Ø12 do tambor minifix (counter_face_*)
  //   copo_dobradica / marcacao_dobradica / base_dobradica
  //   corredica / suporte_prateleira
  //
  // O .BAN NÃO MUDA UM BYTE: buildBanXml lê face/x/y/diameter/depth e ignora
  // qualquer campo a mais. Foi conferido antes de subir.
  function addHole(store, part, hole) {
    if (!store.has(part)) store.set(part, []);
    // descarta furo fora da chapa (fórmula ruim/peça pequena demais) — mais
    // seguro ignorar do que mandar a broca pra fora da peça
    const m = machineDims(splitThickness(part.width_mm, part.height_mm, part.depth_mm, part.positioning));
    if (hole.x < -0.01 || hole.x > m.C + 1 || hole.y < -0.01 || hole.y > m.L + 1) return;
    // Peça arredondada pra baixo (até 0,7mm): furo de borda/fim que caía na
    // borda exata encosta na borda da peça cortada.
    if (hole.x > m.C) hole = Object.assign({}, hole, { x: m.C });
    if (hole.y > m.L) hole = Object.assign({}, hole, { y: m.L });
    if (!(hole.diameter > 0) || !(hole.depth > 0)) return;
    store.get(part).push(hole);
  }

  // Emite um furo dado em coordenadas LOCAIS da peça (u/v/edge/face de
  // entrada), aplicando o ESPELHAMENTO da gêmea direita num lugar só:
  //  - edge: 'u0'|'u1'|'v0'|'v1' pra furo de borda, null pra furo de face
  //  - entersPositive: (furo de face) true se a broca entra pela face do
  //    lado POSITIVO do eixo da espessura no módulo (ex: face interna da
  //    lateral esquerda = +X), false pro lado negativo.
  // Na peça espelhada (role 'right'): v espelha, bordas v0/v1 trocam, e a
  // face "de cima" do desenho passa a ser a NEGATIVA (a peça é virada em
  // torno do eixo u — topo continua topo, frente/fundo trocam no desenho).
  // 2026-09-29: o espelho passou a ser `box.mirrorAxis` ('v' na gêmea
  // direita, como sempre; 'u' no fundo virado de frente — ver pieceBox
  // 'back'). Sem mirrorAxis, nada muda.
  function emitLocalHole(store, box, h) {
    const t = box.t;
    const mirrorAxis = box.mirrorAxis || (box.role === 'right' ? 'v' : null);
    const mirrored = !!mirrorAxis;
    let u = h.u, v = h.v, edge = h.edge || null;
    if (mirrorAxis === 'v') {
      v = t.faceB - v;
      if (edge === 'v0') edge = 'v1';
      else if (edge === 'v1') edge = 'v0';
    } else if (mirrorAxis === 'u') {
      u = t.faceA - u;
      if (edge === 'u0') edge = 'u1';
      else if (edge === 'u1') edge = 'u0';
    }
    // Quiralidade (2026-10-21, ver espelhaNaMaquina): peça com espessura em
    // X/Z inverte o comprimento no arquivo. NÃO troca face — não é a peça
    // virando, é o desenho deixando de ser um reflexo.
    const inverteU = espelhaNaMaquina(box.tAxis, box.part);
    if (inverteU) {
      u = t.faceA - u;
      if (edge === 'u0') edge = 'u1';
      else if (edge === 'u1') edge = 'u0';
    }
    let face;
    if (edge) {
      if (edge === 'u0') u = 0;
      else if (edge === 'u1') u = t.faceA;
      else if (edge === 'v0') v = 0;
      else if (edge === 'v1') v = t.faceB;
      face = edgeFace(t, edge);
    } else if (h.face === 'face' || h.face === 'verso') {
      // furo de face vindo do CADASTRO da própria peça: 'face' = lado
      // positivo do desenho canônico; na gêmea espelhada face<->verso.
      face = mirrored ? (h.face === 'face' ? 'verso' : 'face') : h.face;
    } else {
      face = (h.entersPositive !== mirrored) ? 'face' : 'verso';
    }
    const pos = localToMachine(t, u, v);
    const furo = { face, x: pos.x, y: pos.y, diameter: h.diameter, depth: h.depth, tipo: h.tipo || null };
    if (h.extra) furo.extra = h.extra;   // só pro desenho 3D (corrediça); o .ban ignora
    furo._l = { u: h.u, v: h.v, edge: h.edge || null }; // lugar na peça montada (collectTipOn); o .ban ignora
    if (inverteU) furo._eu = true;       // holesNoModulo desfaz; o .ban ignora
    addHole(store, box.part, furo);
  }

  // Avalia as linhas de furação padrão de um componente, chamando
  // fn(row, x, y, depth) por INSTÂNCIA (repetições já expandidas), em
  // coordenadas LOCAIS da peça (plano faceA×faceB do cadastro — se a peça
  // girar pro corte, o padrão gira junto depois, em localToMachine).
  // Fórmula inválida pula a linha.
  // vars: C/L/E são as dimensões do plano de CADASTRO (C = faceA na
  // horizontal, L = faceB, E = espessura) — estáveis, NÃO trocam de
  // identidade quando a peça gira pro corte (correção 2026-07-14; antes
  // C/L eram as dimensões pós-giro da máquina e as fórmulas quebravam em
  // peça girada). W/H seguem expostas: largura/altura REAIS da peça
  // (part.width_mm/height_mm), pra fórmula poder medir a partir da
  // dimensão cadastrada (ex: "H-50").
  // CANTO 45° (2026-11-15): os programas da chapa chanfrada têm a perna do
  // corte escrita como 304 ("C-304+E", migration 291). Quando o módulo tem
  // outro corte (vars.CORTE45, vindo de part.chanfro_corte_mm), o 304 solto
  // da fórmula vira esse número — só pra essa peça.
  const RE_304_FURO = /(^|[^0-9.A-Za-z_])304(?![0-9.A-Za-z_])/g;
  function eachDrillingInstance(rows, vars, fn) {
    if (!rows || !rows.length) return;
    const k45 = vars && Number(vars.CORTE45);
    const f45 = (k45 > 0 && Math.abs(k45 - CHANFRO45_CORTE_MM) > 0.01)
      ? function (f) { return String(f).replace(RE_304_FURO, function (m, a) { return a + String(Math.round(k45 * 100) / 100); }); }
      : function (f) { return f; };
    rows.forEach(function (row) {
      let x, y, depth, count;
      try {
        x = Pricing.evalFormula(f45(row.x_formula || '0'), vars);
        y = Pricing.evalFormula(f45(row.y_formula || '0'), vars);
        depth = Pricing.evalFormula(row.depth_formula || '0', vars);
        count = Math.max(Math.floor(Pricing.evalFormula(row.repeat_count_formula || '1', vars)), 0);
      } catch (e) { return; } // fórmula inválida: pula o furo, não o export
      for (let i = 0; i < count; i++) {
        fn(row, x + i * (Number(row.repeat_dx_mm) || 0), y + i * (Number(row.repeat_dy_mm) || 0), depth);
      }
    });
  }

  // 1. FURAÇÃO PADRÃO (component_drillings) — fórmulas em C/L/E.
  // DE ONDE SAEM OS FUROS DE UMA PEÇA (migration 105).
  //
  // Duas origens, nesta ordem:
  //   1. o PROGRAMA escolhido na linha do módulo (part.drilling_pattern_id) —
  //      a linha "flatbord", em que existem só duas chapas cruas e a função
  //      (e portanto a furação) vem do USO;
  //   2. a furação do COMPONENTE (component_drillings) — o modelo antigo, em
  //      que cada peça especializada carrega os próprios furos.
  //
  // O programa GANHA quando existe. Sem ele, nada muda: os 62 módulos antigos
  // seguem pelo caminho 2, byte a byte como antes. Era isto que faltava pro
  // módulo novo gerar furo nenhum — o select gravava a escolha e o gerador
  // continuava perguntando ao componente, que não tem furação.
  function furosDaPeca(part, drillingsByComponent, holesByPattern) {
    if (!part) return null;
    // Prateleira regulável (migration 204): apoia em pino, NUNCA leva furo
    // próprio — nem do programa nem do componente (Flatbord 2C genérico).
    if (part.prateleira_regulavel) return null;
    if (part.prateleira_vidro) return null; // vidro (migration 387): nunca fura
    if (part.drilling_pattern_id && holesByPattern) {
      const doPrograma = holesByPattern[part.drilling_pattern_id];
      if (doPrograma && doPrograma.length) return doPrograma;
    }
    if (!part.component_id || !drillingsByComponent) return null;
    return drillingsByComponent[part.component_id] || null;
  }

  // GANCHO DE TRÁS NO FUNDO DA GAVETA DE TOQUE (02/01/2027). A Salice pede 7 mm da
  // face de DENTRO da lateral; com a lateral rebaixada pra 16, a ponta do fundo fica
  // (E - 16) pra fora dessa face, então o centro cai a 7 - (E - 16) da ponta do fundo
  // (3,5 no EGGER). Ø8 não pode passar da ponta: fica a 4 mm. Fundo 11 (pede 10).
  function ganchoPush(t, r, dia, depth) {
    if (Math.abs(dia - 8) > 0.6 || typeof Pricing === 'undefined' || !Pricing.PUSH) return null;
    const emV = r.edge === 'u0' || r.edge === 'u1', max = emV ? t.faceB : t.faceA, c = emV ? r.v : r.u;
    const perto = Math.min(c, max - c);
    if (perto > 12) return null;
    const P = Pricing.PUSH, d = Math.max(dia / 2, P.gancho_dentro_mm - Math.max(0, t.thickness - P.lateral_max_mm));
    const novo = c <= max - c ? d : max - d;
    return { u: emV ? r.u : novo, v: emV ? novo : r.v, diameter: dia, depth: Math.max(depth, 11) };
  }

  // Com box (peça posicionável): passa pelo plano local pra aplicar o
  // espelhamento da gêmea 'right'. Sem box (drawer/handle/etc): direto,
  // como sempre foi.
  function collectStandardHoles(store, part, box, drillingsByComponent, holesByPattern) {
    const rows = furosDaPeca(part, drillingsByComponent, holesByPattern);
    if (!rows || !rows.length) return;
    const t = splitThickness(part.width_mm, part.height_mm, part.depth_mm, part.positioning);
    const vars = { C: t.faceA, L: t.faceB, E: t.thickness, W: part.width_mm || 0, H: part.height_mm || 0, CORTE45: Number(part.chanfro_corte_mm) || 0 };
    eachDrillingInstance(rows, vars, function (row, x, y, depth) {
      const isEdge = /^borda_/.test(row.face || '');
      // Furo do cadastro da PRÓPRIA peça.
      //
      // A distinção que decide a lista de ferragem: uma linha de FACE que
      // também declara counter_face_* (o tambor) é MINIFIX — este furo é o
      // canal do pino, e o tambor dele vai sair na peça vizinha como
      // 'copo_tambor'. Uma linha de face SEM tambor é CAVILHA.
      //
      // As duas são Ø8 na mesma face (migrations 114 e 116). Sem esta
      // separação, o topcover pagaria uma cavilha E um minifix pela mesma
      // junta — a ferragem contada duas vezes, cada uma por um nome.
      // Quem consome o minifix é sempre o tambor, nunca este furo.
      const temTambor = Number(row.counter_face_diameter_mm) > 0
        && Number(row.counter_face_depth_mm) > 0
        && Number(row.counter_face_offset_mm) > 0;
      const tipo = isEdge ? 'proprio_borda' : (temTambor ? 'proprio_face_tambor' : 'proprio_face');
      if (!box) {
        const r = resolveDrillingHoleXY(t, row, x, y);
        if (r) addHole(store, part, { face: r.face, x: r.x, y: r.y, diameter: Number(row.diameter_mm), depth: depth, tipo: tipo });
        return;
      }
      if (isEdge) {
        const r = edgeRealUV(t, row, x, y);
        if (r) {
          const g = part.push_gancho && box.tAxis === 'y' ? ganchoPush(t, r, Number(row.diameter_mm), depth) : null;
          emitLocalHole(store, box, {
            u: g ? g.u : r.u, v: g ? g.v : r.v, edge: r.edge,
            diameter: g ? g.diameter : Number(row.diameter_mm), depth: g ? g.depth : depth, tipo: tipo
          });
        }
        return;
      }
      emitLocalHole(store, box, {
        u: x, v: y, edge: null, face: row.face || 'face',
        diameter: Number(row.diameter_mm), depth: depth, tipo: tipo
      });
    });
  }

  // 3. DOBRADIÇA AUTOMÁTICA (porta) — copo + marcações, peça com hinge_side.
  // Mesma regra do 3D/preço: quantidade por altura (hingeCountForDoorHeight),
  // margem fixa das extremidades, distribuição uniforme. A porta é drilhada
  // no plano local dela: copos correm ao longo da ALTURA (height_mm), o
  // recuo da borda fica no eixo da LARGURA, encostado no lado da dobradiça.
  function collectHingeHoles(store, part, settings) {
    if (!settings || !settings.hinge_enabled) return;
    // 2026-08-20: hinge_side também vale 'top'/'bottom' (basculante/
    // basculante inverso, ver layout-engine.js openingTypeParaMecanismo) —
    // esses 2 NÃO usam dobradiça de embutir (copo 35mm), então
    // propositalmente não entram aqui. Ferragem deles é o pistão a gás
    // (viewer3d.js placeFlapHardware), sem furação própria cadastrada
    // ainda — PENDENTE, ver docs/modelos-de-porta-frente-spec.md.
    // PORTA LIFT (2026-10-24, Matt: "os furos são como na porta de abrir"):
    // basculante com dobradiça EM CIMA usa dobradiça de copo de verdade —
    // mesmo copo/marcações da porta de abrir, só que correndo ao longo da
    // LARGURA, encostado na borda de CIMA. Quantidade pela largura.
    if (part.hinge_side === 'top') { collectLiftHingeHoles(store, part, settings); return; }
    if (part.hinge_side !== 'left' && part.hinge_side !== 'right') return;
    const t = splitThickness(part.width_mm, part.height_mm, part.depth_mm, part.positioning);
    const doorW = t.faceA;
    const doorH = t.faceB;
    const count = hingeCount(part.height_mm || 0);
    const margin = hingeMargin(settings, doorH, doorW);
    const cupFromEdge = Number(settings.hinge_cup_center_from_edge_mm) || 22;
    const markFromEdge = Number(settings.hinge_mark_center_from_edge_mm) || 28;
    const markOffset = Number(settings.hinge_mark_offset_mm) || 24;
    const lowV = margin;
    const highV = Math.max(doorH - margin, margin);
    const u = part.hinge_side === 'left' ? cupFromEdge : doorW - cupFromEdge;
    const uMark = part.hinge_side === 'left' ? markFromEdge : doorW - markFromEdge;
    const vsAj = Array.isArray(part._hingeVs) && part._hingeVs.length === count ? part._hingeVs : null;   // desviada (hingeVsDesviados)
    for (let i = 0; i < count; i++) {
      const v = vsAj ? vsAj[i] : (count > 1 ? lowV + (highV - lowV) * (i / (count - 1)) : doorH / 2);
      const cup = localToMachine(t, u, v);
      addHole(store, part, {
        face: 'face', x: cup.x, y: cup.y,
        diameter: Number(settings.hinge_cup_diameter_mm) || 35,
        depth: Number(settings.hinge_cup_depth_mm) || 13,
        tipo: 'copo_dobradica'
      });
      [-markOffset, markOffset].forEach(function (dm) {
        const mk = localToMachine(t, uMark, v + dm);
        addHole(store, part, {
          face: 'face', x: mk.x, y: mk.y,
          diameter: Number(settings.hinge_mark_diameter_mm) || 3,
          depth: Number(settings.hinge_mark_depth_mm) || 2,
          tipo: 'marcacao_dobradica'
        });
      });
    }
  }

  function collectLiftHingeHoles(store, part, settings) {
    const t = splitThickness(part.width_mm, part.height_mm, part.depth_mm, part.positioning);
    const doorW = t.faceA;
    const doorH = t.faceB;
    const count = hingeCount(doorW || 0);
    const margin = Number(settings.hinge_edge_margin_mm) || 100;
    const cupFromEdge = Number(settings.hinge_cup_center_from_edge_mm) || 22;
    const markFromEdge = Number(settings.hinge_mark_center_from_edge_mm) || 28;
    const markOffset = Number(settings.hinge_mark_offset_mm) || 24;
    const lowU = margin;
    const highU = Math.max(doorW - margin, margin);
    const v = doorH - cupFromEdge;
    const vMark = doorH - markFromEdge;
    for (let i = 0; i < count; i++) {
      const u = count > 1 ? lowU + (highU - lowU) * (i / (count - 1)) : doorW / 2;
      const cup = localToMachine(t, u, v);
      addHole(store, part, {
        face: 'face', x: cup.x, y: cup.y,
        diameter: Number(settings.hinge_cup_diameter_mm) || 35,
        depth: Number(settings.hinge_cup_depth_mm) || 13,
        tipo: 'copo_dobradica'
      });
      [-markOffset, markOffset].forEach(function (dm) {
        const mk = localToMachine(t, u + dm, vMark);
        addHole(store, part, {
          face: 'face', x: mk.x, y: mk.y,
          diameter: Number(settings.hinge_mark_diameter_mm) || 3,
          depth: Number(settings.hinge_mark_depth_mm) || 2,
          tipo: 'marcacao_dobradica'
        });
      });
    }
  }
  // Porta lift (basculante com dobradiça em cima) — folha ou modelo.
  function ehPortaLift(part) {
    return !!part && (part.hinge_side === 'top' || (part.is_module && part.opening_type === 'hinge_top'));
  }

  // LADO DA DOBRADIÇA de uma peça, valendo pra PEÇA-MÓDULO também
  // (2026-09-24, Matt, 1º lote real: "nenhum módulo até agora puxou furação
  // das portas... foram construídos com o construtor de armário"). Toda
  // porta do Construtor é um MODELO de porta (Flat/Shaker..., migration
  // 103/132) = módulo invisível usado como peça aninhada; a linha que
  // LayoutEngine.toPieceRows monta pra ela (is_module:true) só carrega
  // opening_type ('hinge_left'/'hinge_right'), nunca hinge_side — é a
  // mesma regra que viewer3d.resolveHingeSide e pricing.calculateModulePiece
  // já usam pra peça-módulo. Aqui a furação lia SÓ hinge_side, então nem o
  // copo na porta nem a base na lateral existiam pra porta de modelo.
  function hingeSideOf(part) {
    if (!part) return null;
    if (part.hinge_side === 'left' || part.hinge_side === 'right') return part.hinge_side;
    if (part.is_module) {
      if (part.opening_type === 'hinge_left') return 'left';
      if (part.opening_type === 'hinge_right') return 'right';
    }
    return null;
  }

  // COPO + MARCAÇÕES DE DOBRADIÇA NUMA PORTA DE MODELO (peça-módulo). A
  // porta inteira é o módulo (W×H no frame dele); a posição do copo é a
  // MESMA conta de collectHingeHoles (22mm da borda do lado da dobradiça,
  // margem de 100mm nas pontas, N copos por altura). O furo cai na PEÇA DO
  // MODELO que está naquele ponto — no Flat é o painel único, no Shaker é
  // o montante (a chapa mais grossa/na frente naquele XY). Só peças com a
  // espessura no Z do módulo (chapa de frente) contam.
  function collectHingeHolesModulo(store, part, settings) {
    if (!settings || !settings.hinge_enabled) return;
    const lift = ehPortaLift(part);
    const side = hingeSideOf(part) || (lift ? 'top' : null);
    if (!side || !part.is_module || !part.child_pieces || !part.child_pieces.length) return;
    // Porta de vidro (migration 187): perfil de alumínio + vidro, tudo
    // origin='comprado' — não passa na furadeira de chapa. A dobradiça é
    // contada/cobrada pelo pricing.js e desenhada no 3D, mas SEM copo no .ban
    // (decisão do Matt). Regra geral: porta-módulo sem nenhuma chapa
    // fabricada não recebe furo de dobradiça.
    const temChapaFabricada = (function temFab(list) {
      return (list || []).some(function (c) {
        return c.is_module ? temFab(c.child_pieces) : (c.origin || 'fabricacao') !== 'comprado';
      });
    })(part.child_pieces);
    if (!temChapaFabricada) return;
    const W = part.width_mm || 0, H = part.height_mm || 0, D = part.depth_mm || 0;
    const chapas = buildBoxes(part.child_pieces, W, H, D).boxes
      .concat(boxesAninhadas(part.child_pieces, W, H, D))
      .filter(function (b) { return b.tAxis === 'z'; });
    if (!chapas.length) return;
    const count = hingeCount(H);
    const margin = Number(settings.hinge_edge_margin_mm) || 100; // lift (borda de cima) segue a margem normal
    const marginLado = hingeMargin(settings, H, W);
    const cupFromEdge = Number(settings.hinge_cup_center_from_edge_mm) || 22;
    const markFromEdge = Number(settings.hinge_mark_center_from_edge_mm) || 28;
    const markOffset = Number(settings.hinge_mark_offset_mm) || 24;
    const lowV = marginLado;
    const highV = Math.max(H - marginLado, marginLado);
    const u = side === 'left' ? cupFromEdge : W - cupFromEdge;
    const uMark = side === 'left' ? markFromEdge : W - markFromEdge;
    const furar = function (x, y, diameter, depth, tipo) {
      let alvo = null;
      chapas.forEach(function (b) {
        if (x < b.x0 - 0.01 || x > b.x0 + b.sx + 0.01 || y < b.y0 - 0.01 || y > b.y0 + b.sy + 0.01) return;
        // mais grossa primeiro (montante ganha do painel rebaixado); empate: a da frente
        if (!alvo || b.sz > alvo.sz + 0.01 || (Math.abs(b.sz - alvo.sz) <= 0.01 && b.z0 > alvo.z0)) alvo = b;
      });
      if (!alvo) return;
      emitLocalHole(store, alvo, { u: x - alvo.x0, v: y - alvo.y0, edge: null, face: 'face', diameter: diameter, depth: depth, tipo: tipo });
    };
    if (lift) {
      // Lift: copos ao longo da LARGURA, encostados na borda de CIMA.
      const nL = hingeCount(W);
      const lowU = margin, highU = Math.max(W - margin, margin);
      for (let i = 0; i < nL; i++) {
        const x = nL > 1 ? lowU + (highU - lowU) * (i / (nL - 1)) : W / 2;
        furar(x, H - cupFromEdge, Number(settings.hinge_cup_diameter_mm) || 35, Number(settings.hinge_cup_depth_mm) || 13, 'copo_dobradica');
        [-markOffset, markOffset].forEach(function (dm) {
          furar(x + dm, H - markFromEdge, Number(settings.hinge_mark_diameter_mm) || 3, Number(settings.hinge_mark_depth_mm) || 2, 'marcacao_dobradica');
        });
      }
      return;
    }
    const vsAj = Array.isArray(part._hingeVs) && part._hingeVs.length === count ? part._hingeVs : null;   // desviada (hingeVsDesviados)
    for (let i = 0; i < count; i++) {
      const v = vsAj ? vsAj[i] : (count > 1 ? lowV + (highV - lowV) * (i / (count - 1)) : H / 2);
      furar(u, v, Number(settings.hinge_cup_diameter_mm) || 35, Number(settings.hinge_cup_depth_mm) || 13, 'copo_dobradica');
      [-markOffset, markOffset].forEach(function (dm) {
        furar(uMark, v + dm, Number(settings.hinge_mark_diameter_mm) || 3, Number(settings.hinge_mark_depth_mm) || 2, 'marcacao_dobradica');
      });
    }
  }

  // margem do copo até a ponta (porta baixa e comprida = 50, ver
  // Pricing.hingeEdgeMarginMm)
  function hingeMargin(settings, alongMm, acrossMm) {
    const base = Number(settings.hinge_edge_margin_mm) || 100;
    return (typeof Pricing !== 'undefined' && Pricing.hingeEdgeMarginMm) ? Pricing.hingeEdgeMarginMm(alongMm, acrossMm, base) : base;
  }

  function hingeCount(doorHeightMm) {
    return (typeof Pricing !== 'undefined' && Pricing.hingeCountForDoorHeight)
      ? Pricing.hingeCountForDoorHeight(doorHeightMm)
      : 2;
  }

  // ---- caixas de um nível de montagem ------------------------------------
  // PÉ / TOE (position_role='leg') — mesma regra do viewer3d (update() e
  // buildModuleAssembly): o CORPO inteiro (toda peça que não é o pé) sobe
  // na altura resolvida do pé, e as medidas/offsets das peças já vêm
  // calculados contra o corpo (H − pé, Pricing.resolveBodyDims em
  // resolvePiecesForViewer). FALTAVA AQUI (2026-09-24, Matt, módulo 006
  // "Base Full High Cabinet", pé plástico 4½: "furo das marcações da
  // dobradiça estão fora da medida na altura... não está considerando o
  // toekick pra cima"): a lateral dentro do casco "Plastic feets 4½" ficava
  // em y=0 na furação enquanto a porta (nível de cima, construtor) está na
  // altura absoluta — a base de dobradiça saía 114 mm abaixo. Vale pra
  // qualquer altura de pé (76, 114...), é a altura da própria peça 'leg'.
  function legHeightMm(parts) {
    const leg = (parts || []).find(function (p) { return !p.is_module && p.position_role === 'leg'; });
    return leg ? Math.max(Number(leg.height_mm) || 0, 0) : 0;
  }

  // ---- PEÇA / CONJUNTO INCLINADO (2026-11-21) ----------------------------
  // Matt: "a furação das prateleiras inclinadas não está acompanhando a
  // inclinação delas, está como se estivesse reto". O 3D gira a peça (ou o
  // sub-módulo inteiro) em torno do eixo X, pelo CENTRO da caixa dela
  // (viewer3d resolveContent: positivo = frente mais baixa); a furação
  // ignorava o `tilt_angle_deg` e marcava o suporte/contra-furo na lateral
  // como se a prateleira estivesse deitada. A caixa da peça continua a de
  // sempre (reta — é ela que decide QUEM encosta em quem); só o PONTO do
  // furo que ela gera na peça vizinha é girado junto (giraTilt). Os furos da
  // própria peça inclinada não mudam (são no referencial dela). Sem
  // inclinação, `_tilt` não existe e nada muda.
  function tiltDaCaixa(part, box) {
    const deg = Number(part && part.tilt_angle_deg) || 0;
    if (!deg || !box) return null;
    return { deg: deg, cy: box.y0 + box.sy / 2, cz: box.z0 + box.sz / 2 };
  }
  function giraTilt(box, y, z) {
    const t = box && box._tilt;
    if (!t) return { y: y, z: z };
    const a = t.deg * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
    const dy = y - t.cy, dz = z - t.cz;
    return { y: t.cy + dy * c - dz * sn, z: t.cz + dy * sn + dz * c };
  }

  function buildBoxes(parts, W, H, D) {
    const groups = {};
    (parts || []).forEach(function (p) {
      if (p.is_module) return; // módulo aninhado: as peças DELE entram na recursão
      const role = p.position_role || 'other';
      if (!groups[role]) groups[role] = [];
      groups[role].push(p);
    });
    const legH = legHeightMm(parts);
    const boxH = Math.max(H - legH, 1);
    const bounds = {
      innerBottomY: resolveThicknessMm((groups['bottom'] || [])[0]),
      innerTopY: boxH - resolveThicknessMm((groups['top'] || [])[0])
    };
    const boxes = [];
    const byPart = new Map();
    Object.keys(groups).forEach(function (role) {
      if (role === 'leg') return; // o pé é comprado, não fura e não é corpo
      groups[role].forEach(function (part, index) {
        const box = pieceBox(part, W, boxH, D, index, groups[role].length, bounds);
        if (box) {
          box.y0 += legH;
          const tl = tiltDaCaixa(part, box);
          if (tl) box._tilt = tl;
          boxes.push(box); byPart.set(part, box);
        }
      });
    });
    return { boxes, byPart };
  }

  // ---- MÓDULO ANINHADO PARTICIPA DO CONTATO (2026-09-24) -----------------
  // Matt, 1º lote real (LT-26-0014, módulo 47 "Wall Cabinet CUSTOM"): "não
  // puxou a furação da marcação das prateleiras na lateral". A prateleira
  // desse módulo é uma PEÇA-MÓDULO — o módulo "Shelf" da família
  // Componentes (2026-08-21) colocado como 'free' dentro do armário, com a
  // chapa de verdade como child_piece. collectAssembly recursa nas
  // child_pieces com o frame do FILHO, onde não existe lateral nenhuma; e
  // buildBoxes do PAI pula is_module. Resultado: a prateleira nunca ficava
  // na mesma lista que as laterais, e o suporte (e qualquer contra-furo
  // entre peça aninhada e peça do pai — uma "Base" aninhada tem o mesmo
  // problema) simplesmente não existia. É o mesmo desenho do viewer3d
  // (resolveContent monta a sub-composição DENTRO da caixa da peça-módulo),
  // só que a furação não trazia a sub-composição pro frame do pai.
  //
  // boxesAninhadas: as caixas das peças-folha de cada módulo aninhado (em
  // qualquer profundidade), TRANSLADADAS pro frame deste nível — origem =
  // canto da caixa da peça-módulo (pieceBox), igual ao viewer3d. Cada caixa
  // leva `_owner` = a peça-módulo deste nível a que pertence; par de caixas
  // com o MESMO _owner é contato interno daquele módulo, que a recursão
  // já resolve no frame dele (mesmaSubarvore) — aqui só entram os pares
  // CRUZADOS (aninhada × peça do pai, ou aninhada × outra aninhada). Por
  // construção, nada do que já saía muda: os pares antigos continuam
  // iguais, só aparecem pares novos.
  // Peça que ABRE (porta/gaveta, de peça ou de modelo). Ela e tudo que está
  // DENTRO dela (chapa da porta, laterais do caixote da gaveta) nunca
  // RECEBEM base de dobradiça nem piloto de corrediça — isso é do casco.
  // Sem essa marca, com a árvore inteira achatada, a gaveta achava as
  // próprias laterais do caixote a 15 mm e furava a corrediça nelas.
  function ehAbertura(part) {
    if (!part) return false;
    const role = part.position_role || 'other';
    return role === 'front' || role === 'drawer' || part.opening_type === 'slide_out' || !!hingeSideOf(part);
  }

  // Caixa (no frame deste nível) de cada peça-módulo posicionável — a mesma
  // conta do viewer3d. Map peça-módulo → caixa; sem entrada = sem posição
  // reconstituível (front/drawer/other), tratada como antes.
  function caixasDasPecasModulo(parts, W, H, D) {
    const groups = {};
    (parts || []).forEach(function (p) {
      if (p.is_module) return;
      const role = p.position_role || 'other';
      (groups[role] = groups[role] || []).push(p);
    });
    const legH = legHeightMm(parts); // ver buildBoxes: corpo sobe no pé
    const boxH = Math.max(H - legH, 1);
    const bounds = {
      innerBottomY: resolveThicknessMm((groups['bottom'] || [])[0]),
      innerTopY: boxH - resolveThicknessMm((groups['top'] || [])[0])
    };
    const out = new Map();
    (parts || []).forEach(function (part) {
      if (!part.is_module || !part.child_pieces || !part.child_pieces.length) return;
      const box = pieceBox(part, W, boxH, D, 0, 1, bounds);
      if (box) { box.y0 += legH; out.set(part, box); }
    });
    return out;
  }

  function boxesAninhadas(parts, W, H, D) {
    const out = [];
    const caixas = caixasDasPecasModulo(parts, W, H, D);
    (parts || []).forEach(function (part) {
      const box = caixas.get(part);
      if (!box) return; // front/drawer/other: sem posição reconstituível, fica como era
      const cw = box.sx, ch = box.sy, cd = box.sz;
      const inner = buildBoxes(part.child_pieces, cw, ch, cd).boxes
        .concat(boxesAninhadas(part.child_pieces, cw, ch, cd));
      const abre = ehAbertura(part);
      // conjunto inclinado: gira em volta do centro da caixa DELE (ver giraTilt).
      // Peça já inclinada lá dentro mantém o giro dela, só trazido pro frame daqui.
      const tiltDoConjunto = tiltDaCaixa(part, box);
      inner.forEach(function (b) {
        const nb = Object.assign({}, b, {
          x0: b.x0 + box.x0, y0: b.y0 + box.y0, z0: b.z0 + box.z0, _owner: part,
          _abre: !!(b._abre || abre)
        });
        if (b._tilt) nb._tilt = { deg: b._tilt.deg, cy: b._tilt.cy + box.y0, cz: b._tilt.cz + box.z0 };
        else if (tiltDoConjunto) nb._tilt = tiltDoConjunto;
        out.push(nb);
      });
    });
    return out;
  }
  function mesmaSubarvore(a, b) {
    return !!(a && b && a._owner && a._owner === b._owner);
  }

  // 2. CONTRA-FURO PROPAGADO (migration 043) — pra cada furo de BORDA
  // cadastrado com counter_diameter/counter_depth, acha a peça cuja FACE
  // coincide com aquela borda (tolerância) e fura o contra-furo no ponto
  // exato do contato. O cadastro é lido como coordenadas de MÓDULO (ponto
  // físico igual nas gêmeas esq/dir); o espelho é só do desenho/arquivo.
  //
  // 2b. CONTRA-FURO REVERSO (migration 054) — pra cada furo de FACE
  // cadastrado com counter_diameter/counter_depth, acha a peça cuja BORDA
  // encosta NAQUELA face (peça em pé apoiada, ex: lateral sobre o topcover)
  // e fura na peça apoiada: (a) o furo entrando pela borda do contato
  // (counter_*, ex: cavilha Ø8 / canal do bolt minifix) e (b) opcionalmente
  // o copo na FACE dela (counter_face_*, tambor minifix), a
  // counter_face_offset_mm da borda que encostou, entrando pela face voltada
  // pro INTERIOR do módulo. W/H/D = container, pra achar o interior.
  function collectCounterHoles(store, boxes, drillingsByComponent, settings, W, H, D, holesByPattern) {
    if (!drillingsByComponent && !holesByPattern) return;
    const tol = (settings && Number(settings.touch_tolerance_mm)) || 5;
    // PROFUNDIDADE DO CONTRA-FURO QUE CAI NUMA FACE (2026-09-24, Matt, 1º
    // lote real: "o furo da cavilha na lateral (furo de face) está com
    // 19.5mm de profundidade e isso atravessaria a máquina, deve deixar com
    // 12mm"). counter_depth_mm é UM número por linha, mas o contra-furo tem
    // dois destinos: a BORDA da peça apoiada (topcover embaixo da lateral —
    // o pino precisa de curso, 22mm, migration 117) e a FACE da peça que a
    // borda encosta (base x lateral — 22 numa chapa de 19.5 é furo
    // passante; o formatador cortava em E e saía 19.5). A migration 117
    // pôs 22 em TODO Ø8 sem separar os dois. Aqui separa: furo de FACE
    // fica no menor entre o cadastro e counter_face_depth_mm dos ajustes
    // (drilling_settings, migration 163 — padrão 12). Furo de BORDA
    // (collectFaceCounterHole) não muda.
    const profFace = (settings && Number(settings.counter_face_depth_mm) > 0) ? Number(settings.counter_face_depth_mm) : 12;
    const ORIG = { x: 'x0', y: 'y0', z: 'z0' };
    const SIZE = { x: 'sx', y: 'sy', z: 'sz' };
    const MODULE_CENTER = { x: (W || 0) / 2, y: (H || 0) / 2, z: (D || 0) / 2 };

    boxes.forEach(function (src) {
      // Mesma origem dupla dos furos padrão (programa ganha do componente) —
      // sem isto, a propagação de contra-furo só existiria pros módulos
      // antigos e a linha nova perderia as cavilhas/minifix.
      const rows = furosDaPeca(src.part, drillingsByComponent, holesByPattern);
      if (!rows || !rows.length) return;
      const counterRows = rows.filter(function (r) {
        return Number(r.counter_diameter_mm) > 0 && Number(r.counter_depth_mm) > 0;
      });
      if (!counterRows.length) return;
      const t = src.t;
      const vars = { C: t.faceA, L: t.faceB, E: t.thickness, W: src.part.width_mm || 0, H: src.part.height_mm || 0, CORTE45: Number(src.part.chanfro_corte_mm) || 0 };

      eachDrillingInstance(counterRows, vars, function (row, x, y) {
        if (!/^borda_/.test(row.face || '')) {
          collectFaceCounterHole(store, boxes, src, row, x, y, tol, ORIG, SIZE, MODULE_CENTER);
          return;
        }
        const r = edgeRealUV(t, row, x, y);
        if (!r) return;
        const u = r.u, v = r.v;
        // Furo que cai FORA da própria chapa (peça estreita demais pro
        // programa — ex.: asa de 100 mm da base de canto 90°, onde o furo "a
        // 114 da ponta" passa da outra ponta) não existe na peça (addHole já
        // o descarta), então também não pode gerar contra-furo na vizinha.
        // Faltava (2026-09-30): o contra-furo fantasma caía na base ao lado.
        if (u < -0.5 || u > t.faceA + 0.5 || v < -0.5 || v > t.faceB + 0.5) return;

        // ponto do furo em coordenadas do módulo: na borda, centro da espessura
        const p = {};
        p[src.uAxis] = src[ORIG[src.uAxis]] + u;
        p[src.vAxis] = src[ORIG[src.vAxis]] + v;
        p[src.tAxis] = src[ORIG[src.tAxis]] + t.thickness / 2;
        if (src._tilt) { const g = giraTilt(src, p.y, p.z); p.y = g.y; p.z = g.z; } // peça inclinada: o ponto gira junto

        boxes.forEach(function (tgt) {
          if (tgt === src) return;
          if (mesmaSubarvore(src, tgt)) return; // contato interno do módulo aninhado: a recursão resolve
          // BORDA COM BORDA (2026-09-30, base de canto 90°: "a base encosta em
          // outra base pela frente e deve fazer a furação no toque em um novo
          // sentido"). Duas chapas COPLANARES (mesmo eixo de espessura, mesma
          // altura de centro) em que a borda furada de uma encosta na borda da
          // outra: a base da asa em X termina na borda da base da asa em Z, o
          // stretcher em X termina na borda do stretcher em Z. O contra-furo
          // entra pela BORDA da peça vizinha, no mesmo ponto (cavilha borda
          // a borda). Só coplanar de verdade: centro da espessura alinhado.
          if (tgt.tAxis === src.tAxis) {
            const meioTgt = tgt[ORIG[tgt.tAxis]] + tgt[SIZE[tgt.tAxis]] / 2;
            if (Math.abs(p[tgt.tAxis] - meioTgt) > tol) return;
            const pu = p[tgt.uAxis] - tgt[ORIG[tgt.uAxis]];
            const pv = p[tgt.vAxis] - tgt[ORIG[tgt.vAxis]];
            const su = tgt[SIZE[tgt.uAxis]], sv = tgt[SIZE[tgt.vAxis]];
            let edge = null;
            if (Math.abs(pu) <= tol && pv >= -0.5 && pv <= sv + 0.5) edge = 'u0';
            else if (Math.abs(pu - su) <= tol && pv >= -0.5 && pv <= sv + 0.5) edge = 'u1';
            else if (Math.abs(pv) <= tol && pu >= -0.5 && pu <= su + 0.5) edge = 'v0';
            else if (Math.abs(pv - sv) <= tol && pu >= -0.5 && pu <= su + 0.5) edge = 'v1';
            if (!edge) return;
            emitLocalHole(store, tgt, {
              u: (edge === 'u0' || edge === 'u1') ? 0 : pu,
              v: (edge === 'v0' || edge === 'v1') ? 0 : pv,
              edge: edge,
              diameter: Number(row.counter_diameter_mm),
              depth: Number(row.counter_depth_mm),
              tipo: 'contrafuro_borda',
              // junção BORDA COM BORDA: não existe furo de face do par, então
              // é este furo que carrega o pino/cavilha (desenho 3D e lista de
              // ferragem — ver holesBySignature). O .ban ignora `extra`.
              extra: { bordaComBorda: true }
            });
            return;
          }
          // a borda precisa coincidir com uma das duas FACES do alvo (plano
          // perpendicular ao eixo da espessura dele)...
          const c = p[tgt.tAxis];
          const negFace = tgt[ORIG[tgt.tAxis]];
          const posFace = negFace + tgt[SIZE[tgt.tAxis]];
          let entersPositive = null;
          if (Math.abs(c - posFace) <= tol) entersPositive = true;
          else if (Math.abs(c - negFace) <= tol) entersPositive = false;
          if (entersPositive === null) return;
          // ...e o ponto precisa cair DENTRO do retângulo da face do alvo
          const pu = p[tgt.uAxis] - tgt[ORIG[tgt.uAxis]];
          const pv = p[tgt.vAxis] - tgt[ORIG[tgt.vAxis]];
          if (pu < -0.5 || pu > tgt[SIZE[tgt.uAxis]] + 0.5) return;
          if (pv < -0.5 || pv > tgt[SIZE[tgt.vAxis]] + 0.5) return;

          emitLocalHole(store, tgt, {
            u: pu, v: pv, edge: null,
            entersPositive: entersPositive,
            diameter: Number(row.counter_diameter_mm),
            depth: Math.min(Number(row.counter_depth_mm), profFace),
            // Junta do tipo BASE (migration 116): a BORDA da base encontra a
            // FACE da lateral, o tambor é furo próprio da base e é o PINO que
            // atravessa pra cá. Por isso este Ø8 na face NÃO é cavilha —
            // carimbá-lo é justamente o que impede a lista de compra de
            // inventar uma cavilha em cada minifix.
            tipo: 'contrafuro_face'
          });
        });
      });
    });
  }

  // Um furo de FACE do src (linha face/verso com counter_*) propagado pra
  // peça cuja borda encosta na face — ver comentário 2b acima. x/y da linha
  // já avaliados (coordenadas LOCAIS do plano de cadastro faceA×faceB).
  // OS DOIS LADOS, NÃO SÓ O DECLARADO (2026-08-16).
  //
  // Matt: "ele gera contra furo pra onde tocar" — e não era o que acontecia.
  // O topcover de CIMA e o de BAIXO usam o MESMO programa (é a mesma peça,
  // espelhada), com as linhas cadastradas em face='face'. Só que 'face' é o
  // lado POSITIVO do eixo da espessura: no topcover inferior isso é a
  // superfície de cima, onde a lateral realmente encosta, e funciona; no
  // topcover superior a lateral encosta EMBAIXO, o plano calculado passava
  // pela superfície de cima, nenhuma peça casava e nada propagava. Silêncio
  // total: o topcover saía furado e a lateral lisa.
  //
  // A saída não é cadastrar dois programas (o mesmo furo, duas vezes, pra
  // divergirem no primeiro ajuste): é procurar quem encosta. A face DECLARADA
  // continua tendo prioridade — se alguém encosta nela, é ela que vale. Só
  // quando não há ninguém do lado declarado é que o outro lado é tentado.
  // Assim nada muda em cadastro que já funcionava, e o caso simétrico passa a
  // funcionar sem cadastro novo.
  //
  // Por que não olhar os dois SEMPRE: uma peça pode encostar nos dois lados
  // (prateleira entre dois módulos), e a cavilha é UMA — furar os dois
  // vizinhos poria furo em peça que não leva nada.
  function collectFaceCounterHole(store, boxes, src, row, x, y, tol, ORIG, SIZE, MODULE_CENTER) {
    const declarada = ((row.face || 'face') === 'face') !== !!(src.mirrorAxis || src.role === 'right');
    if (propagarPelaFace(store, boxes, src, row, x, y, tol, ORIG, SIZE, MODULE_CENTER, declarada) > 0) return;
    // Achou a vizinha pelo OUTRO lado (Topcover de cima: a lateral encosta embaixo) = a
    // peça é montada virada. Marca pro 3D desenhar pino e cavilha descendo (25/12, Matt:
    // "parece que ela tá virada pra cima, no tampo da mesa"). O .ban NÃO muda: o programa
    // é simétrico, furar pela Face A e virar a chapa dá a mesma peça.
    if (propagarPelaFace(store, boxes, src, row, x, y, tol, ORIG, SIZE, MODULE_CENTER, !declarada) > 0) src.part._furoOutroLado = true;
  }

  // Devolve quantas peças receberam contra-furo por esta face.
  function propagarPelaFace(store, boxes, src, row, x, y, tol, ORIG, SIZE, MODULE_CENTER, physPositive) {
    const t = src.t;
    let emitidos = 0;
    const facePlane = src[ORIG[src.tAxis]] + (physPositive ? src[SIZE[src.tAxis]] : 0);

    // ponto do furo em coordenadas do módulo (sobre o plano da face furada)
    const p = {};
    p[src.uAxis] = src[ORIG[src.uAxis]] + x;
    p[src.vAxis] = src[ORIG[src.vAxis]] + y;
    p[src.tAxis] = facePlane;

    boxes.forEach(function (tgt) {
      if (tgt === src) return;
      if (mesmaSubarvore(src, tgt)) return; // ver boxesAninhadas
      // peça apoiada = peça cuja EXTENSÃO DE FACE corre no eixo da espessura
      // do src (a espessura dela é PERPENDICULAR — senão o contato seria
      // face-com-face, que não é este caso)
      if (tgt.tAxis === src.tAxis) return;
      const extAxis = src.tAxis;                       // eixo em que a borda do tgt encosta
      const edgeIsU = tgt.uAxis === extAxis;           // extAxis é o u ou o v local do tgt?
      const lo = tgt[ORIG[extAxis]];
      const size = tgt[SIZE[extAxis]];
      // do lado positivo da face, encosta a ponta DE BAIXO do tgt (lo);
      // do lado negativo, a ponta de cima (lo+size)
      const touchEnd = physPositive ? lo : lo + size;
      if (Math.abs(touchEnd - facePlane) > tol) return;
      // o ponto precisa cair DENTRO do retângulo da borda do tgt: dentro da
      // espessura dele e dentro do comprimento da borda
      const pt = p[tgt.tAxis] - tgt[ORIG[tgt.tAxis]];
      if (pt < -0.5 || pt > tgt[SIZE[tgt.tAxis]] + 0.5) return;
      const alongAxis = edgeIsU ? tgt.vAxis : tgt.uAxis;
      const pa = p[alongAxis] - tgt[ORIG[alongAxis]];
      if (pa < -0.5 || pa > tgt[SIZE[alongAxis]] + 0.5) return;

      // (a) furo entrando pela borda do contato (cavilha / canal do bolt)
      const edge = physPositive ? (edgeIsU ? 'u0' : 'v0') : (edgeIsU ? 'u1' : 'v1');
      emitidos += 1;
      emitLocalHole(store, tgt, {
        u: edgeIsU ? 0 : pa, v: edgeIsU ? pa : 0, edge: edge,
        diameter: Number(row.counter_diameter_mm),
        depth: Number(row.counter_depth_mm),
        // Contrapartida na peça apoiada. A ferragem em si é contada do lado
        // de quem DEFINE a junta (o furo próprio de face do src) ou pelo
        // tambor logo abaixo — nunca aqui, senão a mesma cavilha seria
        // contada duas vezes, uma por ponta.
        tipo: 'contrafuro_borda'
      });

      // (b) copo na FACE da peça apoiada (tambor minifix), na mesma linha,
      // a offset mm da borda que encostou
      const camDia = Number(row.counter_face_diameter_mm);
      const camDepth = Number(row.counter_face_depth_mm);
      const camOff = Number(row.counter_face_offset_mm);
      if (!(camDia > 0) || !(camDepth > 0) || !(camOff > 0)) return;
      const camExt = physPositive ? camOff : size - camOff; // coord. local no eixo da extensão
      // entra pela face voltada pro interior do módulo (tambor acessível)
      const tgtMid = tgt[ORIG[tgt.tAxis]] + tgt[SIZE[tgt.tAxis]] / 2;
      const entersPositive = tgtMid <= MODULE_CENTER[tgt.tAxis];
      emitLocalHole(store, tgt, {
        u: edgeIsU ? camExt : pa, v: edgeIsU ? pa : camExt, edge: null,
        entersPositive: entersPositive,
        diameter: camDia, depth: camDepth,
        // O TAMBOR. É por ele que o minifix é contado, e por nenhum outro
        // furo da junta: o tambor é ÚNICO por minifix, não importa em qual
        // das duas peças ele caiu nem qual das duas geometrias de junta é.
        tipo: 'copo_tambor'
      });
    });
    return emitidos;
  }

  // 3b. BASE DA DOBRADIÇA NA LATERAL (migration 043) — pra cada porta com
  // hinge_side, a lateral mais próxima da borda da dobradiça recebe 2 furos
  // por dobradiça (espaçamento vertical hinge_plate_screw_spacing_mm,
  // centro na altura do copo, recuo hinge_plate_from_front_mm da borda
  // FRONTAL da lateral). Portas 'front' seguem a fila do viewer3d
  // (placeFrontGroupInBox: cursor da esquerda, gap 2mm); porta 'free' usa a
  // própria posição.
  function collectHingePlates(store, parts, boxes, settings, origem) {
    if (!settings || !settings.hinge_enabled) return;
    // `origem` = onde este nível está no frame da RAIZ (ver collectAssembly):
    // as portas deste nível são levadas pra lá, porque `boxes` é a árvore
    // inteira no frame da raiz.
    const ox = origem ? origem.x : 0, oy = origem ? origem.y : 0;
    if (settings.hinge_plate_enabled === false) return;
    const plateDia = Number(settings.hinge_plate_diameter_mm) || 5;
    const plateDepth = Number(settings.hinge_plate_depth_mm) || 12;
    const fromFront = Number(settings.hinge_plate_from_front_mm) || 37;
    const spacing = Number(settings.hinge_plate_screw_spacing_mm) || 32;
    const margin = Number(settings.hinge_edge_margin_mm) || 100;
    (parts || []).forEach(function (p) { if (p) { p._hingeVs = null; p._hingeLat = null; } });   // desvio é recalculado a cada passada

    const doors = [];
    let cursorX = 2; // mesmo gap de 2mm do placeFrontGroupInBox
    (parts || []).forEach(function (part) {
      const role = part.position_role || 'other';
      if (semCaixaAlinhada(part)) return; // porta girada (45°/90°): ver collectHingePlates45
      if (role === 'front') {
        const t = splitThickness(part.width_mm || 0, part.height_mm || 0, part.depth_mm || 0, part.positioning);
        const x0 = cursorX + (part.offset_x_mm || 0);
        // 'top'/'bottom' (basculante) não usa base de dobradiça de embutir
        // — ver collectHingeHoles acima pro mesmo motivo.
        if (hingeSideOf(part) || ehPortaLift(part)) {
          doors.push({ part, side: hingeSideOf(part) || 'top', x0: x0 + ox, y0: (part.offset_y_mm || 0) + oy, doorW: t.faceA, doorH: t.faceB });
        }
        cursorX += t.faceA + 2;
      } else if (role === 'free' && (hingeSideOf(part) || ehPortaLift(part))) {
        // inclui a PORTA DE MODELO (peça-módulo do Construtor, ver hingeSideOf)
        doors.push({
          part, side: hingeSideOf(part) || 'top',
          x0: (part.offset_x_mm || 0) + ox, y0: (part.offset_y_mm || 0) + oy,
          doorW: part.width_mm || 0, doorH: part.height_mm || 0
        });
      }
    });
    if (!doors.length) return;

    // PORTA LIFT (2026-10-24): a base vai na peça DEITADA do casco logo
    // acima da borda de cima da porta (o tampo), na face de baixo — 2 furos
    // por dobradiça, espaçados ao longo da largura, recuados
    // hinge_plate_from_front_mm da frente. Mesmo copo/base da porta de abrir.
    const deitadas = boxes.filter(function (b) { return b.tAxis === 'y' && !b._abre; });
    doors.filter(function (d) { return d.side === 'top'; }).forEach(function (door) {
      const hingeY = door.y0 + door.doorH;
      let best = null;
      deitadas.forEach(function (tb) {
        const cobre = Math.min(door.x0 + door.doorW, tb.x0 + tb.sx) - Math.max(door.x0, tb.x0);
        if (cobre < door.doorW * 0.5) return;
        const d = Math.min(Math.abs(hingeY - tb.y0), Math.abs(hingeY - (tb.y0 + tb.sy)));
        if (d <= tb.sy + 25 && (!best || d < best.d)) best = { tb, d };
      });
      if (!best) return;
      const tb = best.tb;
      const entersPositive = (door.y0 + door.doorH / 2) >= tb.y0 + tb.sy / 2;
      const count = hingeCount(door.doorW || 0);
      const lowU = margin;
      const highU = Math.max(door.doorW - margin, margin);
      for (let i = 0; i < count; i++) {
        const cupX = door.x0 + (count > 1 ? lowU + (highU - lowU) * (i / (count - 1)) : door.doorW / 2);
        [-spacing / 2, spacing / 2].forEach(function (dm) {
          emitLocalHole(store, tb, {
            u: (cupX + dm) - tb.x0,        // uAxis da peça deitada = X
            v: tb.sz - fromFront,          // vAxis = Z; frente do módulo = z0+sz
            edge: null,
            entersPositive: entersPositive,
            diameter: plateDia, depth: plateDepth,
            tipo: 'base_dobradica'
          });
        });
      }
    });

    // candidatas a receber a base: peças com espessura no eixo X (laterais,
    // divisórias em pé) do CASCO — nunca de dentro de porta/gaveta (_abre)
    const laterals = boxes.filter(function (b) { return b.tAxis === 'x' && !b._abre; });
    if (!laterals.length) return;

    doors.filter(function (d) { return d.side !== 'top'; }).forEach(function (door) {
      const hingeX = door.side === 'left' ? door.x0 : door.x0 + door.doorW;
      let best = null;
      laterals.forEach(function (lb) {
        const d = Math.min(Math.abs(hingeX - lb.x0), Math.abs(hingeX - (lb.x0 + lb.sx)));
        // porta sobreposta cobre a lateral: a borda fica no máx. a uma
        // espessura (+ folga) de uma das faces
        if (d <= lb.sx + 25 && (!best || d < best.d)) best = { lb, d };
      });
      if (!best) return;
      const lb = best.lb;
      const doorCenter = door.x0 + door.doorW / 2;
      const entersPositive = doorCenter >= lb.x0 + lb.sx / 2;

      const count = hingeCount(door.part.height_mm || 0);
      const mDoor = hingeMargin(settings, door.doorH, door.doorW);
      const lowV = mDoor;
      const highV = Math.max(door.doorH - mDoor, mDoor);
      const vs0 = [];
      for (let i = 0; i < count; i++) vs0.push(count > 1 ? lowV + (highV - lowV) * (i / (count - 1)) : door.doorH / 2);
      // DESVIO AUTOMÁTICO (08/12): dobradiça na altura de prateleira/base fixa não fixa — sobe/desce ~100 mm
      const vs = hingeVsDesviados(door, lb, entersPositive, boxes, vs0, fromFront);
      // SÓ DESENHO (25/12, dobradiça 3D): quanto a porta cobre a lateral e a folga até a frente dela
      const zPorta = (door.part.position_role || 'other') === 'front' ? lb.z0 + lb.sz + 2 : (Number(door.part.offset_z_mm) || 0) + ((origem && origem.z) || 0);
      door.part._hingeLat = { cobre: Math.abs((entersPositive ? lb.x0 + lb.sx : lb.x0) - hingeX), folga: zPorta - (lb.z0 + lb.sz) };
      door.part._hingeVs = vs;   // o copo na porta (collectHingeHoles/Modulo) usa as mesmas alturas
      for (let i = 0; i < count; i++) {
        const cupY = door.y0 + vs[i];
        [-spacing / 2, spacing / 2].forEach(function (dm) {
          emitLocalHole(store, lb, {
            u: (cupY + dm) - lb.y0,        // uAxis da lateral = Y (altura)
            v: lb.sz - fromFront + (Number(door.part.push_avanco_mm) || 0),   // vAxis = Z; frente do módulo = z0+sz (porta de toque: a base anda pra frente com ela)
            edge: null,
            entersPositive: entersPositive,
            diameter: plateDia, depth: plateDepth,
            tipo: 'base_dobradica'
          });
        });
      }
    });
  }

  // DOBRADIÇA DESVIADA DE PEÇA INTERNA (08/12, Matt: "a dobradiça não consegue ser fixada por conta de
  // alguma peça interna, prateleira, base fixa... deslocar o furo uns 100 mm pra cima ou pra baixo, de
  // forma automática"). A base da dobradiça ocupa ~60 mm de altura na face de dentro da lateral, perto da
  // frente. Se uma peça DEITADA (prateleira, base, travessa) encosta nessa face naquela altura e chega até a
  // zona da base, a dobradiça anda: primeiro 100 mm pro meio da porta, depois 100 pro outro lado, depois
  // 150 / 50. Nunca sai da porta (50 mm das pontas) nem chega a menos de 80 mm de outra dobradiça.
  // Sem saída livre: fica onde estava. Copo (porta) e base (lateral) andam juntos (part._hingeVs).
  const DOBR_DESVIO = { meiaAltura: 30, zonaFrente: 65, ponta: 50, entre: 80, passos: [100, -100, 150, -150, 50, -50] };
  function hingeVsDesviados(door, lb, entersPositive, boxes, vs0, fromFront) {
    const face = entersPositive ? lb.x0 + lb.sx : lb.x0;          // face de dentro da lateral (lado da porta)
    const frente = lb.z0 + lb.sz;
    const obst = boxes.filter(function (b) {
      if (b === lb || b._abre || b.tAxis !== 'y') return false;
      const encosta = entersPositive ? (b.x0 <= face + 1 && b.x0 + b.sx >= face - 1) : (b.x0 + b.sx >= face - 1 && b.x0 <= face + 1);
      if (!encosta) return false;
      return b.z0 + b.sz >= frente - Math.max(DOBR_DESVIO.zonaFrente, fromFront + 25) && b.z0 <= frente;
    });
    if (!obst.length) return vs0.slice();
    const bate = function (v) {
      const y = door.y0 + v;
      return obst.some(function (b) { return b.y0 < y + DOBR_DESVIO.meiaAltura && b.y0 + b.sy > y - DOBR_DESVIO.meiaAltura; });
    };
    const vs = vs0.slice(), meio = door.doorH / 2;
    for (let i = 0; i < vs.length; i++) {
      if (!bate(vs[i])) continue;
      const dir = vs0[i] <= meio ? 1 : -1;                     // primeiro pro meio da porta
      for (const passo of DOBR_DESVIO.passos) {
        const v = vs0[i] + dir * passo;
        if (v < DOBR_DESVIO.ponta || v > door.doorH - DOBR_DESVIO.ponta) continue;
        if (vs.some(function (o, j) { return j !== i && Math.abs(o - v) < DOBR_DESVIO.entre; })) continue;
        if (bate(v)) continue;
        vs[i] = v; break;
      }
    }
    return vs;
  }

  // 3b'. BASE DA DOBRADIÇA DA PORTA A 45° (2026-09-29, aéreo de canto 45°).
  //
  // A porta do módulo de canto é uma peça 'free' com rotation_y_deg=45 —
  // ela fecha a diagonal entre as duas laterais de 305 (a da direita, em X,
  // e a da frente-esquerda, em Z). A conta genérica acima procura a lateral
  // pela borda da porta no eixo X, e pra uma porta girada isso não aponta
  // pra lateral nenhuma. Aqui a borda da dobradiça é levada pro frame do
  // módulo COM o giro (mesma rotação do THREE em viewer3d: rotation.y=θ leva
  // o +X local pra (cos θ, -sin θ) no plano XZ) e a lateral escolhida é a
  // peça em pé (espessura em X OU em Z) mais perto dessa borda.
  //
  // Os furos são os mesmos da base comum (2 por dobradiça, na altura do
  // copo, recuados hinge_plate_from_front_mm da borda da lateral que fica
  // junto da porta). A dobradiça de 135° usa a mesma base reta na lateral —
  // é o braço dela que faz o ângulo, não a base.
  function collectHingePlates45(store, parts, boxes, settings, origem) {
    if (!settings || !settings.hinge_enabled) return;
    if (settings.hinge_plate_enabled === false) return;
    const ox = origem ? origem.x : 0, oy = origem ? origem.y : 0, oz = origem ? origem.z : 0;
    const plateDia = Number(settings.hinge_plate_diameter_mm) || 5;
    const plateDepth = Number(settings.hinge_plate_depth_mm) || 12;
    const fromFront = Number(settings.hinge_plate_from_front_mm) || 37;
    const spacing = Number(settings.hinge_plate_screw_spacing_mm) || 32;
    const margin = Number(settings.hinge_edge_margin_mm) || 100;
    const ORIG = { x: 'x0', y: 'y0', z: 'z0' };
    const SIZE = { x: 'sx', y: 'sy', z: 'sz' };

    // (2026-09-30) vale pra QUALQUER porta girada, 90° inclusive — a porta da
    // asa em Z da base de canto 90° é 'free' com rotation_y_deg=90.
    const doors = (parts || []).filter(function (p) {
      return semCaixaAlinhada(p) && (p.position_role || 'other') === 'free' && !!hingeSideOf(p);
    });
    if (!doors.length) return;

    // laterais candidatas: peças em pé do casco (espessura em X ou Z)
    const laterals = boxes.filter(function (b) { return (b.tAxis === 'x' || b.tAxis === 'z') && !b._abre; });
    if (!laterals.length) return;
    // centro do casco (pra decidir qual face é a interna) — a partir das
    // próprias caixas, que estão no frame da raiz
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    laterals.forEach(function (b) {
      minX = Math.min(minX, b.x0); maxX = Math.max(maxX, b.x0 + b.sx);
      minZ = Math.min(minZ, b.z0); maxZ = Math.max(maxZ, b.z0 + b.sz);
    });
    const centro = { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 };

    doors.forEach(function (door) {
      const side = hingeSideOf(door);
      const w = door.width_mm || 0, h = door.height_mm || 0, d = door.depth_mm || 0;
      const rot = (((door.rotation_y_deg || 0) % 360) + 360) % 360;
      const th = rot * Math.PI / 180;
      // centro da porta no frame da raiz (mesma conta do 'free' no viewer3d:
      // canto chão-fundo-esquerda + metade das medidas)
      // Giro de 90°/270°: a POSIÇÃO troca w<->d igual ao viewer3d ('free',
      // swapFootprint) — o canto cadastrado é o da caixa JÁ girada.
      const swap = rot === 90 || rot === 270;
      const cx = (door.offset_x_mm || 0) + (swap ? d : w) / 2 + ox;
      const cz = (door.offset_z_mm || 0) + (swap ? w : d) / 2 + oz;
      const y0 = (door.offset_y_mm || 0) + oy;
      const dirX = Math.cos(th), dirZ = -Math.sin(th); // +X local no plano XZ
      const sgn = side === 'left' ? -1 : 1;
      const hx = cx + sgn * (w / 2) * dirX;
      const hz = cz + sgn * (w / 2) * dirZ;

      // lateral mais próxima da borda da dobradiça (distância ponto-retângulo
      // no plano XZ). A porta sobrepõe a quina da lateral, então a borda fica
      // a ~meia espessura dela — 60 mm cobre folga e arredondamento.
      let best = null;
      laterals.forEach(function (lb) {
        const dx = Math.max(lb.x0 - hx, 0, hx - (lb.x0 + lb.sx));
        const dz = Math.max(lb.z0 - hz, 0, hz - (lb.z0 + lb.sz));
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist <= 60 && (!best || dist < best.dist)) best = { lb, dist };
      });
      if (!best) return;
      const lb = best.lb;

      // eixo horizontal da face da lateral (u ou v — o que não é Y) e qual
      // ponta dele está junto da porta
      const horizAxis = lb.uAxis === 'y' ? lb.vAxis : lb.uAxis;
      const horizIsU = horizAxis === lb.uAxis;
      const hc = (horizAxis === 'x' ? hx : hz) - lb[ORIG[horizAxis]];
      const size = lb[SIZE[horizAxis]];
      const along = hc > size / 2 ? size - fromFront : fromFront;
      // face interna = a voltada pro centro do casco
      const lbMid = lb[ORIG[lb.tAxis]] + lb[SIZE[lb.tAxis]] / 2;
      const entersPositive = lbMid <= centro[lb.tAxis];

      const count = hingeCount(h);
      const mDoor = hingeMargin(settings, h, w);
      const lowV = mDoor;
      const highV = Math.max(h - mDoor, mDoor);
      for (let i = 0; i < count; i++) {
        const cupY = y0 + (count > 1 ? lowV + (highV - lowV) * (i / (count - 1)) : h / 2);
        [-spacing / 2, spacing / 2].forEach(function (dm) {
          const yLocal = (cupY + dm) - lb.y0;
          emitLocalHole(store, lb, {
            u: horizIsU ? along : yLocal,
            v: horizIsU ? yLocal : along,
            edge: null,
            entersPositive: entersPositive,
            diameter: plateDia, depth: plateDepth,
            tipo: 'base_dobradica'
          });
        });
      }
    });
  }

  // 3c. CORREDIÇA UNDERMOUNT (migration 044) — a gaveta (peça/módulo aninhado
  // com opening_type='slide_out' ou papel 'drawer') assenta no vão interno e
  // a corrediça parafusa na LATERAL do módulo: fileira de pilotos a
  // slide_height_mm (37 no manual Häfele) acima do PISO onde a corrediça
  // assenta — ela fica ABAIXO do corpo da gaveta, que precisa desse espaço
  // livre pra funcionar. Referência no código = y0 da peça-gaveta (o cadastro
  // posiciona a gaveta no piso do vão). Furos nas distâncias da borda frontal
  // definidas por comprimento de trilho (slide_holes_json) — trilho =
  // profundidade EXATA da gaveta (senão o maior que caiba). Só a lateral que
  // a corrediça toca (folga máx. 30mm por lado, padrão undermount ~21mm).
  function parseSlideHoles(settings) {
    const def = { 305: [37, 165, 261], 381: [37, 165, 357], 457: [37, 165, 357], 533: [37, 165, 453] };
    const raw = settings && settings.slide_holes_json;
    if (!raw) return def;
    try {
      const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return (o && Object.keys(o).length) ? o : def;
    } catch (e) { return def; }
  }

  var SLIDE_ABAIXO_CAIXOTE_MM = 14;
  function collectSlideHoles(store, parts, boxes, W, H, D, settings, origem) {
    if (!settings || settings.slide_enabled === false) return;
    const ox = origem ? origem.x : 0, oy = origem ? origem.y : 0; // ver collectHingePlates
    const dia = Number(settings.slide_diameter_mm) || 5;
    const depth = Number(settings.slide_depth_mm) || 12;
    const height = Number(settings.slide_height_mm) || 37;
    const table = parseSlideHoles(settings);

    const drawerRole = (parts || []).filter(function (p) { return (p.position_role || 'other') === 'drawer'; });
    const drawers = [];
    (parts || []).forEach(function (part) {
      const role = part.position_role || 'other';
      // Frente de gaveta agregada (2026-08-20, layout-engine.js emitContent)
      // sai com opening_type='slide_out' (abre junto com a gaveta) mas NÃO
      // tem corrediça própria — é só o painel decorativo, a corrediça de
      // verdade já é furada pro CAIXOTE atrás dela. slide_distance_mm é o
      // mesmo sinal usado em pricing.js/layout-engine.js pra não dobrar o
      // custo/furação de corrediça pra 1 gaveta só.
      if (part.slide_distance_mm != null) return;
      if (part.opening_type !== 'slide_out' && role !== 'drawer') return;
      if (role === 'drawer') {
        // mesma pilha de slots do viewer3d (placePieceInBox 'drawer')
        const count = drawerRole.length;
        const index = drawerRole.indexOf(part);
        const slotH = H / count;
        const drawerH = Math.min(part.height_mm || 0, slotH * 0.9);
        const drawerW = Math.min(part.width_mm || 0, W * 0.97);
        const drawerD = Math.min(part.depth_mm || 0, D * 0.9);
        const centerY = slotH * (count - index - 0.5) + (part.offset_y_mm || 0);
        drawers.push({ part, x0: W / 2 - drawerW / 2 + (part.offset_x_mm || 0) + ox, w: drawerW, bottomY: centerY - drawerH / 2 + oy, d: drawerD });
      } else {
        // posição própria (free/other com slide_out) — zero-absoluto
        drawers.push({
          part,
          x0: (part.offset_x_mm || 0) + ox, w: part.width_mm || 0,
          bottomY: (part.offset_y_mm || 0) + oy, d: part.depth_mm || 0
        });
      }
    });
    if (!drawers.length) return;

    // só laterais do CASCO: as do próprio caixote da gaveta ficam a 15 mm
    // dela e passariam no "gap ≤ 30" (ver ehAbertura)
    const laterals = boxes.filter(function (b) { return b.tAxis === 'x' && !b._abre; });
    if (!laterals.length) return;

    drawers.forEach(function (dr) {
      const lens = Object.keys(table).map(Number).filter(function (n) { return n > 0; }).sort(function (a, b) { return a - b; });
      let len = null;
      // PUSH SALICE A7557 (02/01/2027): furos do catálogo dela, não os da Häfele
      const push = dr.part.push_slide, PU = push && typeof Pricing !== 'undefined' ? Pricing.PUSH : null;
      (PU ? Object.keys(PU.trilhos).map(Number) : lens).sort(function (a, b) { return a - b; }).forEach(function (L2) { if (L2 <= dr.d + 0.5) len = L2; });
      if (!len) return;
      const dists = PU ? PU.trilhos[len].furos : (table[len] || table[String(len)] || []);
      const abaixo = PU ? push.base : SLIDE_ABAIXO_CAIXOTE_MM, alturaFuro = PU ? PU.furo_altura_mm : height;
      const drCenter = dr.x0 + dr.w / 2;
      laterals.forEach(function (lb) {
        const gapLeft = Math.abs(dr.x0 - (lb.x0 + lb.sx));  // lateral à esquerda da gaveta
        const gapRight = Math.abs((dr.x0 + dr.w) - lb.x0);  // lateral à direita
        if (Math.min(gapLeft, gapRight) > 30) return;
        const entersPositive = drCenter >= lb.x0 + lb.sx / 2;
        dists.forEach(function (dist) {
          emitLocalHole(store, lb, {
            // REGRA ÚNICA (17/11, protótipo B12 SAMPLE: corrediça alta,
            // gaveta não entrava): a corrediça undermount fica 14 mm ABAIXO
            // da base do caixote (folga de baixo do manual — Blum/Häfele:
            // 14 embaixo, 6 em cima) e o furo fica a slide_height_mm (37)
            // da base da CORREDIÇA. Antes o furo era medido da base do
            // caixote: a gaveta de verdade assentava 14 mm acima do desenho.
            // Vale pra toda gaveta (Construtor, catálogo, dovetail).
            u: (dr.bottomY - abaixo + alturaFuro) - lb.y0,  // uAxis da lateral = Y (altura)
            // vAxis = Z; frente = z0+sz. slide_recuo_extra_mm: gaveta interna
            // sem porta (layout-engine.js emitGavetaInterna), corrediça 25mm
            // mais pra dentro que a normal — 0 pra qualquer outra gaveta.
            v: lb.sz - dist - (Number(dr.part.slide_recuo_extra_mm) || 0),
            edge: null,
            entersPositive: entersPositive,
            diameter: dia, depth: depth,
            tipo: 'corredica',
            // desenho 3D do trilho (Drilling.holesNoModulo/viewer3d): comprimento,
            // distância do furo até a frente do trilho e altura do furo acima da
            // base da gaveta
            // a frente do trilho nunca passa da frente da CAIXA da gaveta
            // (gaveta interna / frente embutida: com a lateral como
            // referência o trilho atravessava a frente — Matt, 15/10)
            extra: (function () {
              const recuo = Number(dr.part.slide_recuo_extra_mm) || 0;
              const furoZ = lb.z0 + lb.sz - dist - recuo;
              const frenteGaveta = (dr.part.offset_z_mm || 0) + (dr.d || 0);
              const distFrente = (dr.d > 0) ? Math.min(dist + recuo, frenteGaveta - furoZ) : dist + recuo;
              return { railLen: PU ? PU.trilhos[len].corpo : len, distFrente: distFrente, altura: alturaFuro, push: !!PU };
            })()
          });
        });
      });
    });
  }

  // 3d. SUPORTE DE PRATELEIRA NA LATERAL (migration 045) — peça marcada com
  // drill_shelf_support (checkbox no componente) gera na(s) lateral(is) em
  // que suas pontas encostam (tolerância touch_tolerance_mm) 2 furos-piloto
  // por lado: um recuado shelf_front_setback_mm da borda FRONTAL da
  // prateleira e outro shelf_back_setback_mm da borda de TRÁS, na altura do
  // centro da espessura dela + shelf_vertical_offset_mm (ajuste fino pro
  // padrão do suporte, ex: Häfele ixconnect Tab 15 Ø3). Os recuos são
  // ancorados na PRATELEIRA (não na lateral) de propósito: prateleira
  // recuada do fundo/frente continua com o furo exatamente sob ela.
  // FUROS Ø16 DA PRÓPRIA PRATELEIRA (2026-10-09). Matt: "todas nossas
  // prateleiras têm 4 furos de 16mm cada nos lados. isso é padrão" — e a
  // Prateleira A/B da Base Canto 90° saiu sem. O padrão vive no programa
  // SHELF (face, Ø16 × 15, a 7 mm da borda que encosta na lateral, a 50 mm
  // das pontas dessa borda), mas só a prateleira que TEM esse programa
  // ganha os furos; prateleira de módulo especial (canto 90°, e qualquer
  // outra que vier) nasce sem programa e sai lisa. Aqui o padrão vira regra:
  // prateleira com suporte e SEM furação própria ganha os 4 (2 por borda)
  // em cada borda onde os pinos Ø3 entraram na lateral — a mesma borda, o
  // mesmo trecho de contato. Quem já tem o Ø16 no programa (SHELF, SHELF
  // 45°) não passa por aqui, então nada sai em dobro.
  const COPO_PRATELEIRA = { diameter: 16, depth: 15, daBorda: 7, dasPontas: 50 };
  // "Sem copo" = a furação própria da peça (programa ou componente) não tem
  // nenhum furo de face com o diâmetro do copo. Não basta "sem programa": a
  // Prateleira A da Base Canto 90° tem programa (os 2 furos de borda da
  // junta com a prateleira B) e mesmo assim nenhum Ø16.
  function prateleiraSemFuroProprio(part, config) {
    if (!config) return false;
    const rows = furosDaPeca(part, config.drillingsByComponent, config.holesByPattern) || [];
    return !rows.some(function (r) {
      return (r.face === 'face' || r.face === 'verso') && Math.abs(Number(r.diameter_mm) - COPO_PRATELEIRA.diameter) < 0.01;
    });
  }
  // contato: { eixo: 'x'|'z' (o eixo PERPENDICULAR à borda tocada), lado:
  // 0 (borda do começo do eixo) | 1 (borda do fim), lo/hi: trecho de
  // contato ao longo da borda, em coordenadas do módulo }
  function emitCoposPrateleira(store, sb, contato) {
    const C = COPO_PRATELEIRA;
    if (!(contato.hi - contato.lo >= 2 * C.dasPontas)) return;
    const ao = contato.eixo === 'x' ? 'z' : 'x'; // eixo ao longo da borda
    const atravessa = contato.lado === 1
      ? sb[contato.eixo + '0'] + sb['s' + contato.eixo] - C.daBorda
      : sb[contato.eixo + '0'] + C.daBorda;
    [contato.lo + C.dasPontas, contato.hi - C.dasPontas].forEach(function (pos) {
      const p = { x: 0, y: 0, z: 0 };
      p[contato.eixo] = atravessa;
      p[ao] = pos;
      emitLocalHole(store, sb, {
        u: p[sb.uAxis] - sb[sb.uAxis + '0'], v: p[sb.vAxis] - sb[sb.vAxis + '0'],
        edge: null, face: 'face',
        diameter: C.diameter, depth: C.depth, tipo: 'proprio_face'
      });
    });
  }

  function collectShelfSupportHoles(store, boxes, settings, config) {
    if (!settings || settings.shelf_enabled === false) return;
    const dia = Number(settings.shelf_diameter_mm) || 3;
    const depth = Number(settings.shelf_depth_mm) || 10;
    const front = Number(settings.shelf_front_setback_mm) || 37;
    const back = Number(settings.shelf_back_setback_mm) || 37;
    const vOff = Number(settings.shelf_vertical_offset_mm) || 0;
    // ALTURA DO PINO (2026-10-15, Matt: "o pino fica 5mm pra cima de onde
    // começa a prateleira, de cima pra baixo") — o furo da lateral fica a
    // 5 mm da FACE DE BAIXO da prateleira (era o meio da espessura, 9 mm na
    // chapa de 18). drilling_settings.shelf_pin_from_bottom_mm sobrescreve;
    // shelf_vertical_offset_mm continua somando como ajuste fino.
    // (2ª rodada, mesmo dia — Matt: "os furos são 5mm e de baixo pra cima,
    // ele está ao contrário"). O "ajuste vertical" do ERP
    // (shelf_vertical_offset_mm) JÁ ERA 5 — mas era somado a partir do MEIO
    // da chapa: 9,75 + 5 = 14,75 = 5 mm do TOPO. Agora ele É a distância a
    // partir da face de BAIXO (e não soma mais nada por cima).
    const pinoBase = settings.shelf_pin_from_bottom_mm != null && settings.shelf_pin_from_bottom_mm !== ''
      ? Number(settings.shelf_pin_from_bottom_mm)
      : (settings.shelf_vertical_offset_mm != null && settings.shelf_vertical_offset_mm !== '' && Number(settings.shelf_vertical_offset_mm) > 0
        ? Number(settings.shelf_vertical_offset_mm) : 5);
    const tol = Number(settings.touch_tolerance_mm) || 5;

    const laterals = boxes.filter(function (b) { return b.tAxis === 'x'; });
    // LATERAL EM Z (2026-09-30, base de canto 90°): a lateral da asa em Z é um
    // painel 'back' VIRADO pra frente (mirrorAxis 'u', ver pieceBox). A
    // prateleira dessa asa apoia nela pela ponta da FRENTE (z1). Só painel
    // virado entra — o fundo de verdade (atrás) nunca recebe suporte.
    const lateraisZ = boxes.filter(function (b) { return b.tAxis === 'z' && b.mirrorAxis === 'u' && !b._abre; });
    if (!laterals.length && !lateraisZ.length) return;

    boxes.forEach(function (sb) {
      if (!sb.part.drill_shelf_support) return;
      const semFuroProprio = sb.tAxis === 'y' && prateleiraSemFuroProprio(sb.part, config);
      if (sb.tAxis === 'y' && !ehChanfro45(sb.part)) {
        lateraisZ.forEach(function (lb) {
          if (mesmaSubarvore(sb, lb)) return;
          if (Math.abs((sb.z0 + sb.sz) - lb.z0) > tol) return;
          const lo = Math.max(sb.x0, lb.x0), hi = Math.min(sb.x0 + sb.sx, lb.x0 + lb.sx);
          if (hi - lo < front + back) return;
          const y = sb.y0 + Math.min(pinoBase, sb.sy);
          [lo + back, hi - front].forEach(function (x) {
            emitLocalHole(store, lb, {
              u: x - lb.x0, v: y - lb.y0, edge: null,
              entersPositive: false, // face voltada pra dentro = -Z
              diameter: dia, depth: depth, tipo: 'suporte_prateleira'
            });
          });
          if (semFuroProprio) emitCoposPrateleira(store, sb, { eixo: 'z', lado: 1, lo: lo, hi: hi });
        });
      }
      if (sb.tAxis !== 'y') return; // prateleira = chapa deitada (espessura no Y)
      if (ehChanfro45(sb.part)) return; // ver collectShelfSupportHoles45
      const yHole = sb.y0 + Math.min(pinoBase, sb.sy);
      const zHoles = [sb.z0 + sb.sz - front, sb.z0 + back];
      laterals.forEach(function (lb) {
        if (lb === sb) return;
        if (mesmaSubarvore(sb, lb)) return; // ver boxesAninhadas
        // a ponta da prateleira precisa encostar numa das faces da lateral
        const dLeft = Math.abs(sb.x0 - (lb.x0 + lb.sx));  // lateral à esquerda
        const dRight = Math.abs((sb.x0 + sb.sx) - lb.x0); // lateral à direita
        if (Math.min(dLeft, dRight) > tol) return;
        const entersPositive = (sb.x0 + sb.sx / 2) >= lb.x0 + lb.sx / 2;
        if (semFuroProprio) {
          // trecho de contato em Z (a lateral pode ser mais curta que a prateleira)
          const lo = Math.max(sb.z0, lb.z0), hi = Math.min(sb.z0 + sb.sz, lb.z0 + lb.sz);
          emitCoposPrateleira(store, sb, { eixo: 'x', lado: dRight <= dLeft ? 1 : 0, lo: lo, hi: hi });
        }
        zHoles.forEach(function (z) {
          const g = giraTilt(sb, yHole, z); // prateleira inclinada: o suporte acompanha
          emitLocalHole(store, lb, {
            u: g.y - lb.y0,    // uAxis da lateral = Y (altura)
            v: g.z - lb.z0,    // vAxis = Z (profundidade)
            edge: null,
            entersPositive: entersPositive,
            diameter: dia, depth: depth,
            // 1 furo = 1 suporte. A conta "4 por prateleira" que o Matt deu
            // sai daqui sozinha (2 furos por lateral x 2 laterais) — não há
            // nenhum "4" digitado em lugar nenhum pra ficar velho.
            tipo: 'suporte_prateleira'
          });
        });
      });
    });
  }

  // 3d'. PRATELEIRA DE VIDRO (migration 387, 2026-12-05). Cada vidro apoia
  // em 4 suportes cromados (pino Ø5): 2 furos Ø5 × 10 em cada lateral que a
  // ponta do vidro encara (o vidro fica 3,5 mm afastado, por isso a
  // tolerância é a folga + 3), a 50 mm da frente e de trás do vidro, na altura
  // do meio da espessura dele (é onde fica o pino no suporte).
  function collectGlassShelfClipHoles(store, boxes, settings) {
    const vidros = boxes.filter(function (b) { return b.tAxis === 'y' && b.part && b.part.prateleira_vidro; });
    if (!vidros.length) return;
    const laterals = boxes.filter(function (b) { return b.tAxis === 'x' && b.part && !b.part.prateleira_vidro; });
    const SETBACK = 50, DIA = 5, PROF = 10;
    vidros.forEach(function (sb) {
      const folga = (Number(sb.part.vidro_folga_mm) || 7) / 2;
      const tol = folga + 3;
      const yHole = sb.y0 + sb.sy / 2;
      const zs = sb.sz > 2 * SETBACK + 20 ? [sb.z0 + sb.sz - SETBACK, sb.z0 + SETBACK] : [sb.z0 + sb.sz / 2];
      laterals.forEach(function (lb) {
        if (mesmaSubarvore(sb, lb)) return;
        const dLeft = Math.abs(sb.x0 - (lb.x0 + lb.sx));
        const dRight = Math.abs((sb.x0 + sb.sx) - lb.x0);
        if (Math.min(dLeft, dRight) > tol) return;
        if (yHole < lb.y0 || yHole > lb.y0 + lb.sy) return;
        const entersPositive = (sb.x0 + sb.sx / 2) >= lb.x0 + lb.sx / 2;
        zs.forEach(function (z) {
          if (z < lb.z0 || z > lb.z0 + lb.sz) return;
          emitLocalHole(store, lb, {
            u: yHole - lb.y0, v: z - lb.z0, edge: null,
            entersPositive: entersPositive,
            diameter: DIA, depth: PROF, tipo: 'suporte_prateleira_vidro'
          });
        });
      });
    });
  }

  // 3d''. FURAÇÃO EM LINHA DA PRATELEIRA REGULÁVEL (migration 204,
  // 2026-10-15). Matt: "prateleira regulável... uma peça sem furação, só com
  // um flatbord 2c de base... porém o vão que ela é inserida leva furação em
  // toda altura, furos de 5mm 50mm pra dentro na frente e 30mm pra dentro na
  // parte de trás, a cada 68mm de cima a baixo nas duas laterais. pra colocar
  // um pino suporte de prateleira."
  //
  // Pra cada prateleira com `prateleira_regulavel`, nas peças em pé (espessura
  // em X — lateral ou divisória) em que as pontas dela encostam:
  //   - VÃO na vertical = do topo da peça deitada logo ABAIXO até o pé da
  //     peça deitada logo ACIMA (base/topo/prateleira fixa/divisão — outra
  //     regulável não conta), cortado pela altura da própria lateral;
  //   - 2 colunas: a 50 mm da borda da FRENTE e a 30 mm da borda de TRÁS da
  //     prateleira (ancorado nela, igual ao suporte fixo);
  //   - furos Ø5 a cada 68 mm, a coluna CENTRADA no vão (sobra igual em cima
  //     e embaixo, nunca menos de LINHA.margem do topo/base).
  // Várias reguláveis no mesmo vão geram a MESMA linha uma vez só (dedupe por
  // lateral). tipo 'linha_prateleira' — nenhuma regra de ferragem por furo
  // casa com ele: os 4 pinos por prateleira vêm do kit de suporte da peça
  // (pricing.js), não da contagem de furos.
  // grade -> local da peça (mesma conta de module-pieces.js linhaFurosLocal;
  // repetida aqui porque drilling.js roda sem module-pieces em algumas bancadas)
  function linhaLocal(part) {
    const lf = part && part.linha_furos;
    if (!lf) return null;
    if (lf.abs) {
      const ox = Number(part.offset_x_mm) || 0, oy = Number(part.offset_y_mm) || 0, oz = Number(part.offset_z_mm) || 0;
      return { dxs: lf.xs.map(function (x) { return x - ox; }), dys: lf.ys.map(function (y) { return y - oy; }), dzs: lf.zs.map(function (z) { return z - oz; }) };
    }
    return Array.isArray(lf.dys) && Array.isArray(lf.dzs) ? lf : null;
  }
  const LINHA_PRATELEIRA = { diametro: 5, profundidade: 10, frente: 50, tras: 30, passo: 68, margem: 32 };
  function collectAdjustableShelfLineHoles(store, boxes, settings) {
    const L = LINHA_PRATELEIRA;
    const tol = Number(settings && settings.touch_tolerance_mm) || 5;
    const prateleiras = boxes.filter(function (b) { return b.tAxis === 'y' && b.part && b.part.prateleira_regulavel; });
    if (!prateleiras.length) return;
    const laterais = boxes.filter(function (b) { return b.tAxis === 'x'; });
    const deitadas = boxes.filter(function (b) {
      return b.tAxis === 'y' && b.part && !b.part.prateleira_regulavel && (b.part.origin || 'fabricacao') !== 'comprado';
    });
    const feitos = new Map(); // lateral -> Set de furos já emitidos
    const emite = function (lb, sb, y, z) {
      if (y < lb.y0 + 2.5 || y > lb.y0 + lb.sy - 2.5 || z < lb.z0 - 0.01 || z > lb.z0 + lb.sz + 0.01) return;
      const entersPositive = (sb.x0 + sb.sx / 2) >= lb.x0 + lb.sx / 2;
      if (!feitos.has(lb)) feitos.set(lb, new Set());
      const ja = feitos.get(lb);
      const k = (entersPositive ? '+' : '-') + Math.round(y * 10) + '|' + Math.round(z * 10);
      if (ja.has(k)) return;
      ja.add(k);
      emitLocalHole(store, lb, {
        u: y - lb.y0, v: z - lb.z0, edge: null,
        entersPositive: entersPositive,
        diameter: L.diametro, depth: L.profundidade,
        tipo: 'linha_prateleira'
      });
    };
    prateleiras.forEach(function (sb) {
      // O VÃO GERA A GRADE (Matt, 15/10 2ª rodada: "é o vão que toca nas
      // laterais que gera as furações, não a prateleira"): a prateleira do
      // Construtor traz a grade do vão (linha_furos, relativa a ela — ver
      // layout-engine gradeFurosVao). Furos nas peças em pé que encostam nas
      // BORDAS DO VÃO. Sem grade (peça de outra origem) cai no cálculo
      // antigo logo abaixo.
      const lf = linhaLocal(sb.part);
      if (lf) {
        const bx = (lf.dxs || [0, sb.sx]).map(function (dx) { return sb.x0 + dx; });
        laterais.forEach(function (lb) {
          if (lb === sb) return;
          const toca = Math.abs(bx[0] - (lb.x0 + lb.sx)) <= tol || Math.abs(bx[1] - lb.x0) <= tol;
          if (!toca) return;
          lf.dys.forEach(function (dy) {
            lf.dzs.forEach(function (dz) { emite(lb, sb, sb.y0 + dy, sb.z0 + dz); });
          });
        });
        return;
      }
      // limites do vão: peças deitadas que cobrem boa parte da largura da prateleira
      let baixo = -Infinity, cima = Infinity;
      deitadas.forEach(function (hb) {
        const ox = Math.min(sb.x0 + sb.sx, hb.x0 + hb.sx) - Math.max(sb.x0, hb.x0);
        const oz = Math.min(sb.z0 + sb.sz, hb.z0 + hb.sz) - Math.max(sb.z0, hb.z0);
        if (!(ox >= sb.sx * 0.5) || !(oz > 0)) return;
        const topo = hb.y0 + hb.sy;
        if (topo <= sb.y0 + tol) baixo = Math.max(baixo, topo);
        else if (hb.y0 >= sb.y0 + sb.sy - tol) cima = Math.min(cima, hb.y0);
      });
      const zFrente = sb.z0 + sb.sz - L.frente;
      const zTras = sb.z0 + L.tras;
      if (!(zFrente > zTras)) return;
      laterais.forEach(function (lb) {
        if (lb === sb) return;
        const dLeft = Math.abs(sb.x0 - (lb.x0 + lb.sx));
        const dRight = Math.abs((sb.x0 + sb.sx) - lb.x0);
        if (Math.min(dLeft, dRight) > tol) return;
        // a lateral tem que cobrir a profundidade das duas colunas
        if (zTras < lb.z0 - 0.01 || zFrente > lb.z0 + lb.sz + 0.01) return;
        const y0 = Math.max(isFinite(baixo) ? baixo : lb.y0, lb.y0);
        const y1 = Math.min(isFinite(cima) ? cima : lb.y0 + lb.sy, lb.y0 + lb.sy);
        const util = y1 - y0 - 2 * L.margem;
        if (!(util >= 0)) return;
        const n = Math.floor(util / L.passo + 1e-6) + 1;
        const primeiro = y0 + (y1 - y0 - (n - 1) * L.passo) / 2;
        const entersPositive = (sb.x0 + sb.sx / 2) >= lb.x0 + lb.sx / 2;
        if (!feitos.has(lb)) feitos.set(lb, new Set());
        const ja = feitos.get(lb);
        for (let i = 0; i < n; i++) {
          const y = primeiro + i * L.passo;
          [zFrente, zTras].forEach(function (z) {
            const k = (entersPositive ? '+' : '-') + Math.round(y * 10) + '|' + Math.round(z * 10);
            if (ja.has(k)) return;
            ja.add(k);
            emitLocalHole(store, lb, {
              u: y - lb.y0, v: z - lb.z0, edge: null,
              entersPositive: entersPositive,
              diameter: L.diametro, depth: L.profundidade,
              tipo: 'linha_prateleira'
            });
          });
        }
      });
    });
  }

  // 3d'. SUPORTE DA PRATELEIRA CHANFRADA (2026-09-29, aéreo de canto 45°).
  //
  // Matt: "prateleira interna, com furação de prateleira para apoiar nas
  // laterais... cuidado com as furações das bases e prateleiras porque são
  // para lateral profundidade de 305, mesmo o módulo tendo 609mm".
  //
  // A prateleira do canto é a chapa com chanfro (shape_type='chanfro45'): um
  // quadrado de W-2E que perde o canto da FRENTE-DIREITA. Ela encosta em
  // quatro peças em pé — os dois fundos (atrás e à esquerda) e as duas
  // laterais de 305 (à direita, em X, e na frente-esquerda, em Z). O
  // suporte vai SÓ nas laterais: a regra genérica acima furaria o fundo da
  // esquerda (é uma peça com espessura em X, igual a uma lateral) e ainda
  // ancoraria o furo da frente na profundidade cheia da prateleira, 552 mm
  // adiante, onde a lateral de 305 nem existe.
  //
  // Aqui as laterais são as peças que encostam nas duas faces do CHANFRO:
  // a que toca a ponta x1 da prateleira (espessura em X) e a que toca a
  // ponta z1 (espessura em Z). Os dois furos de cada uma ficam nos recuos
  // de sempre (shelf_back/front_setback_mm) medidos no TRECHO RETO da
  // aresta da prateleira junto dessa lateral — do começo dela até onde o
  // chanfro começa (305 - E) —, que é exatamente o comprimento da lateral.
  function collectShelfSupportHoles45(store, boxes, settings) {
    if (!settings || settings.shelf_enabled === false) return;
    const dia = Number(settings.shelf_diameter_mm) || 3;
    const depth = Number(settings.shelf_depth_mm) || 10;
    const front = Number(settings.shelf_front_setback_mm) || 37;
    const back = Number(settings.shelf_back_setback_mm) || 37;
    const vOff = Number(settings.shelf_vertical_offset_mm) || 0;
    // ALTURA DO PINO (2026-10-15, Matt: "o pino fica 5mm pra cima de onde
    // começa a prateleira, de cima pra baixo") — o furo da lateral fica a
    // 5 mm da FACE DE BAIXO da prateleira (era o meio da espessura, 9 mm na
    // chapa de 18). drilling_settings.shelf_pin_from_bottom_mm sobrescreve;
    // shelf_vertical_offset_mm continua somando como ajuste fino.
    // (2ª rodada, mesmo dia — Matt: "os furos são 5mm e de baixo pra cima,
    // ele está ao contrário"). O "ajuste vertical" do ERP
    // (shelf_vertical_offset_mm) JÁ ERA 5 — mas era somado a partir do MEIO
    // da chapa: 9,75 + 5 = 14,75 = 5 mm do TOPO. Agora ele É a distância a
    // partir da face de BAIXO (e não soma mais nada por cima).
    const pinoBase = settings.shelf_pin_from_bottom_mm != null && settings.shelf_pin_from_bottom_mm !== ''
      ? Number(settings.shelf_pin_from_bottom_mm)
      : (settings.shelf_vertical_offset_mm != null && settings.shelf_vertical_offset_mm !== '' && Number(settings.shelf_vertical_offset_mm) > 0
        ? Number(settings.shelf_vertical_offset_mm) : 5);
    const tol = Number(settings.touch_tolerance_mm) || 5;

    const feitos45 = new Map(); // lateral -> furos da linha já emitidos (várias reguláveis no mesmo módulo)
    boxes.forEach(function (sb) {
      if (!sb.part || !ehChanfro45(sb.part)) return;
      if (!sb.part.drill_shelf_support) return;
      const regulavel = sb.part.shape_type === 'chanfro45_reg';
      if (sb.tAxis !== 'y') return;
      const ch = chanfroDaPeca(sb.part);
      if (!ch) return;
      const yHole = sb.y0 + Math.min(pinoBase, sb.sy);
      // trecho reto de cada aresta chanfrada (em coordenadas do módulo)
      const retaX = { lo: sb.x0, hi: sb.x0 + sb.sx - ch.cu }; // ao longo de X, na aresta z1
      const retaZ = { lo: sb.z0, hi: sb.z0 + sb.sz - ch.cv }; // ao longo de Z, na aresta x1

      // REGULÁVEL ('chanfro45_reg'): em vez dos 2 pinos na altura da
      // prateleira, a LINHA de furos da regulável (mesmo padrão do
      // Construtor: Ø5, a cada 68, 50 da frente e 30 de trás da lateral,
      // centrada no vão entre base e topo) nas duas laterais de 305.
      if (regulavel) {
        const L = LINHA_PRATELEIRA;
        let baixo = -Infinity, cima = Infinity;
        boxes.forEach(function (hb) {
          if (hb === sb || hb.tAxis !== 'y' || !hb.part || hb.part.shape_type === 'chanfro45_reg') return;
          if ((hb.part.origin || 'fabricacao') === 'comprado') return;
          const ox = Math.min(sb.x0 + sb.sx, hb.x0 + hb.sx) - Math.max(sb.x0, hb.x0);
          const oz = Math.min(sb.z0 + sb.sz, hb.z0 + hb.sz) - Math.max(sb.z0, hb.z0);
          if (!(ox >= sb.sx * 0.5) || !(oz > 0)) return;
          if (hb.y0 + hb.sy <= sb.y0 + tol) baixo = Math.max(baixo, hb.y0 + hb.sy);
          else if (hb.y0 >= sb.y0 + sb.sy - tol) cima = Math.min(cima, hb.y0);
        });
        const linha = function (lb, eixo) {
          const y0 = Math.max(isFinite(baixo) ? baixo : lb.y0, lb.y0);
          const y1 = Math.min(isFinite(cima) ? cima : lb.y0 + lb.sy, lb.y0 + lb.sy);
          const util = y1 - y0 - 2 * L.margem;
          if (!(util >= 0)) return;
          const n = Math.floor(util / L.passo + 1e-6) + 1;
          const primeiro = y0 + (y1 - y0 - (n - 1) * L.passo) / 2;
          const lo = eixo === 'x' ? lb.z0 : lb.x0, comp = eixo === 'x' ? lb.sz : lb.sx;
          // coluna de trás = ponta da lateral que encosta no fundo (lo), da frente = a outra
          const cols = [lo + L.tras, lo + comp - L.frente];
          if (!(cols[1] > cols[0])) return;
          if (!feitos45.has(lb)) feitos45.set(lb, new Set());
          const ja = feitos45.get(lb);
          for (let i = 0; i < n; i++) {
            const y = primeiro + i * L.passo;
            cols.forEach(function (c) {
              const k = Math.round(y * 10) + '|' + Math.round(c * 10);
              if (ja.has(k)) return;
              ja.add(k);
              emitLocalHole(store, lb, eixo === 'x'
                ? { u: y - lb.y0, v: c - lb.z0, edge: null, entersPositive: false, diameter: L.diametro, depth: L.profundidade, tipo: 'linha_prateleira' }
                : { u: c - lb.x0, v: y - lb.y0, edge: null, entersPositive: false, diameter: L.diametro, depth: L.profundidade, tipo: 'linha_prateleira' });
            });
          }
        };
        boxes.forEach(function (lb) {
          if (lb === sb || mesmaSubarvore(sb, lb)) return;
          if (lb.tAxis === 'x' && Math.abs((sb.x0 + sb.sx) - lb.x0) <= tol && lb.sz < sb.sz - tol) linha(lb, 'x');
          else if (lb.tAxis === 'z' && Math.abs((sb.z0 + sb.sz) - lb.z0) <= tol && lb.sx < sb.sx - tol) linha(lb, 'z');
        });
        return;
      }

      boxes.forEach(function (lb) {
        if (lb === sb) return;
        if (mesmaSubarvore(sb, lb)) return;
        if (lb.tAxis === 'x') {
          // lateral da direita: a ponta x1 da prateleira encosta na face dela
          if (Math.abs((sb.x0 + sb.sx) - lb.x0) > tol) return;
          const lo = Math.max(retaZ.lo, lb.z0), hi = Math.min(retaZ.hi, lb.z0 + lb.sz);
          if (hi - lo < front + back) return;
          [lo + back, hi - front].forEach(function (z) {
            emitLocalHole(store, lb, {
              u: yHole - lb.y0, v: z - lb.z0, edge: null,
              entersPositive: false, // face voltada pra dentro = -X
              diameter: dia, depth: depth, tipo: 'suporte_prateleira'
            });
          });
        } else if (lb.tAxis === 'z') {
          // lateral da frente-esquerda: a ponta z1 da prateleira encosta na face dela
          if (Math.abs((sb.z0 + sb.sz) - lb.z0) > tol) return;
          const lo = Math.max(retaX.lo, lb.x0), hi = Math.min(retaX.hi, lb.x0 + lb.sx);
          if (hi - lo < front + back) return;
          [lo + back, hi - front].forEach(function (x) {
            emitLocalHole(store, lb, {
              u: x - lb.x0, v: yHole - lb.y0, edge: null,
              entersPositive: false, // face voltada pra dentro = -Z
              diameter: dia, depth: depth, tipo: 'suporte_prateleira'
            });
          });
        }
      });
    });
  }

  // 3e. CONTRA-FURO DO SUPORTE DO CABIDE (2026-08-20, Matt: "o suporte do
  // cabide tem contra furo. furo de 3mm diametro e 2mm profundidade bem no
  // meio do suporte"). Mesma ideia de collectShelfSupportHoles logo acima
  // (peça 'free' que encosta numa lateral ganha um furo-piloto nela) — só
  // que aqui NÃO precisa de nenhum checkbox de opt-in: TODA peça
  // shape_type='oval_rod' (o cabide, migration 062) sempre tem suporte nas
  // duas pontas (ver js/viewer3d.js buildOvalRodContent, "2 suportes nas
  // pontas... desenhados COAXIAIS ao tubo"), então o furo é automático.
  //
  // TOLERÂNCIA PRÓPRIA (não usa settings.touch_tolerance_mm, que é ~5mm e é
  // pensado pra encaixe justo de painel-com-painel): o cabide nasce com uma
  // margem FIXA de 4mm de cada lado dentro do vão (js/layout-engine.js
  // emitContent, ramo acc.forma==='barra': CABIDE_FOLGA_LADO_MM; era 12 até 29/10) —
  // é ESSA a distância real entre a ponta do tubo e a lateral, não um
  // encaixe de 5mm. 15mm cobre a margem + folga de arredondamento.
  //
  // Furo SEMPRE no meio do suporte = centro vertical/de profundidade da
  // PRÓPRIA peça (y0+sy/2, z0+sz/2) — o suporte é coaxial ao tubo, então o
  // centro do tubo já é o centro do suporte.
  function collectCabideSupportHoles(store, boxes) {
    const CABIDE_SUPPORT_DIAMETER_MM = 3;
    const CABIDE_SUPPORT_DEPTH_MM = 2;
    const CABIDE_SUPPORT_TOUCH_TOLERANCE_MM = 15;

    const laterals = boxes.filter(function (b) { return b.tAxis === 'x'; });

    // Cabide que corre em Z (asa em Z do closet canto 90°, 2026-11-16): o
    // suporte da ponta vai na peça com espessura em Z que a ponta encosta
    // (a "Lateral B" do canto, papel 'back'). Furo no centro do tubo.
    const paineisZ = boxes.filter(function (b) { return b.tAxis === 'z' && (!b.part || (b.part.origin || 'fabricacao') !== 'comprado'); });
    boxes.forEach(function (rod) {
      if (!rod.part || rod.part.shape_type !== 'oval_rod' || !(rod.sz > rod.sx)) return;
      const c = { x: rod.x0 + rod.sx / 2, y: rod.y0 + rod.sy / 2, z: rod.z0 + rod.sz / 2 };
      paineisZ.forEach(function (pb) {
        if (pb === rod || mesmaSubarvore(rod, pb)) return;
        if (c.x < pb.x0 || c.x > pb.x0 + pb.sx || c.y < pb.y0 || c.y > pb.y0 + pb.sy) return;
        const dTras = Math.abs(rod.z0 - (pb.z0 + pb.sz));
        const dFrente = Math.abs((rod.z0 + rod.sz) - pb.z0);
        if (Math.min(dTras, dFrente) > CABIDE_SUPPORT_TOUCH_TOLERANCE_MM) return;
        emitLocalHole(store, pb, {
          u: c[pb.uAxis] - pb[pb.uAxis + '0'],
          v: c[pb.vAxis] - pb[pb.vAxis + '0'],
          edge: null,
          entersPositive: c.z >= pb.z0 + pb.sz / 2,
          diameter: CABIDE_SUPPORT_DIAMETER_MM, depth: CABIDE_SUPPORT_DEPTH_MM,
          tipo: 'suporte_cabide'
        });
      });
    });

    boxes.forEach(function (rod) {
      if (!rod.part || rod.part.shape_type !== 'oval_rod') return;
      if (rod.sz > rod.sx) return; // cabide em Z: tratado acima
      const yHole = rod.y0 + rod.sy / 2;
      const zHole = rod.z0 + rod.sz / 2;
      laterals.forEach(function (lb) {
        if (lb === rod) return;
        if (mesmaSubarvore(rod, lb)) return; // ver boxesAninhadas
        const dLeft = Math.abs(rod.x0 - (lb.x0 + lb.sx));   // lateral à esquerda do cabide
        const dRight = Math.abs((rod.x0 + rod.sx) - lb.x0); // lateral à direita
        if (Math.min(dLeft, dRight) > CABIDE_SUPPORT_TOUCH_TOLERANCE_MM) return;
        const entersPositive = (rod.x0 + rod.sx / 2) >= lb.x0 + lb.sx / 2;
        emitLocalHole(store, lb, {
          u: yHole - lb.y0,  // uAxis da lateral = Y (altura)
          v: zHole - lb.z0,  // vAxis = Z (profundidade)
          edge: null,
          entersPositive: entersPositive,
          diameter: CABIDE_SUPPORT_DIAMETER_MM, depth: CABIDE_SUPPORT_DEPTH_MM,
          tipo: 'suporte_cabide'
        });
      });
    });
  }

  // 3f. MARCAÇÃO DO SUPORTE EM L DO CABIDE DE CANTO (2026-11-16, closet canto
  // 90°). Matt, com a foto do suporte (flange redonda com 3 parafusos presa
  // embaixo da prateleira): "preciso que faça marcação do suporte por baixo
  // das prateleiras desse closet... a marcação deve ficar no raio de 15mm do
  // centro. são 3 furos separados igualmente formando um triângulo perfeito.
  // 3mm, 2mm profundidade". Pra cada peça shape_type 'suporte_cabide_canto'
  // (item comprado, sem caixa — ver pieceBox): 3 furos Ø3 × 2 na chapa
  // DEITADA em que o topo dele encosta, entrando por BAIXO, a 15 mm do centro
  // do suporte, a 120° um do outro (um apontando pra frente).
  // Face: prateleira montada virada (marcaViradas) -> sai na Face A junto dos
  // tambores; prateleira normal -> face de baixo ('verso').
  function collectSuporteCantoMarks(store, parts, boxes) {
    const RAIO_MM = 15, DIAM_MM = 3, PROF_MM = 2, TOL_MM = 3;
    const legH = legHeightMm(parts);
    const deitadas = boxes.filter(function (b) { return b.tAxis === 'y' && b.part && (b.part.origin || 'fabricacao') !== 'comprado'; });
    if (!deitadas.length) return;
    (parts || []).forEach(function (s) {
      if (!s || s.is_module || s.shape_type !== 'suporte_cabide_canto') return;
      const rot = (((s.rotation_y_deg || 0) % 360) + 360) % 360;
      const fw = (rot === 90 || rot === 270) ? (s.depth_mm || 0) : (s.width_mm || 0);
      const fd = (rot === 90 || rot === 270) ? (s.width_mm || 0) : (s.depth_mm || 0);
      const cx = (Number(s.offset_x_mm) || 0) + fw / 2, cz = (Number(s.offset_z_mm) || 0) + fd / 2;
      const topo = (Number(s.offset_y_mm) || 0) + (s.height_mm || 0) + legH;
      const alvo = deitadas.find(function (b) {
        return Math.abs(b.y0 - topo) <= TOL_MM
          && cx - RAIO_MM >= b.x0 && cx + RAIO_MM <= b.x0 + b.sx && cz - RAIO_MM >= b.z0 && cz + RAIO_MM <= b.z0 + b.sz;
      });
      if (!alvo) return;
      [90, 210, 330].forEach(function (graus) {
        const a = graus * Math.PI / 180;
        const p = { x: cx + RAIO_MM * Math.cos(a), z: cz + RAIO_MM * Math.sin(a) };
        emitLocalHole(store, alvo, {
          u: p[alvo.uAxis] - alvo[alvo.uAxis + '0'],
          v: p[alvo.vAxis] - alvo[alvo.vAxis + '0'],
          edge: null,
          entersPositive: false,   // por baixo
          diameter: DIAM_MM, depth: PROF_MM,
          tipo: 'marcacao_suporte_canto'
        });
      });
    });
  }

  // ---- percurso recursivo do módulo ------------------------------------
  // parts = saída de resolvePiecesForViewer (admin.js); container = {W,H,D}
  // em mm. Coleta furos de TODAS as peças-folha (recursão em child_pieces
  // com o volume local da peça-módulo, igual buildModuleAssembly no 3D).
  // ENGENHARIA DE ENCAIXE POR CONEXÃO (Matt, 2026-09-24: "o importante é a
  // engenharia de encaixe por conexão de componentes"): a furação que nasce
  // do ENCONTRO de duas peças (base de dobradiça porta→lateral, piloto de
  // corrediça gaveta→lateral, suporte de prateleira, contra-furo, cabide)
  // não depende de COMO o módulo foi cadastrado — peça direta, casco
  // aninhado, gaveteiro aninhado dentro de casco aninhado... A árvore
  // inteira é achatada no frame da RAIZ (`todas`, via boxesAninhadas) e
  // cada porta/gaveta, em qualquer nível, é levada pra esse frame
  // (`origem`) e procura a lateral que encosta nela, esteja a lateral onde
  // estiver. Os passes de contato puro (contra-furo, prateleira, cabide) já
  // eram assim por nível + pares cruzados (mesmaSubarvore).
  //
  // `ctx` = { origem:{x,y,z} deste nível no frame da raiz, todas } — ausente
  // na raiz; null num nível sem posição reconstituível (cai no local).
  // TAMPA CURVA (2026-12-28, js/canto-curvo.js): minifix das 2 PONTAS do painel (pino
  // nele; canal na borda e TAMBOR NA FACE DE FORA do apoio e do fundo — Matt: "o minifix
  // bota sempre pra fora") e do apoio no fundo. As ranhuras saem em curvaSlots, que lê
  // W/D de part._curvaMod. Painel na máquina: Face A = lado de DENTRO, X = u, Y = altura
  // a partir do chão (é rotação, não reflexo — ver espelhaNaMaquina).
  function collectCantoCurvo(store, parts, boxes, W, H, D) {
    const CC = global.CantoCurvo;
    if (!CC) return;
    (parts || []).filter(function (p) { return p && !p.is_module && CC.ehPainel(p); }).forEach(function (part) {
      const f = CC.forma(part), dir = f.lado === 'dir';
      part._curvaMod = { W: W, D: D };
      const t = splitThickness(part.width_mm, part.height_mm, part.depth_mm, part.positioning);
      const total = CC.trechos(f, W, D, t.thickness).total, meia = t.thickness / 2;
      const hs = CC.alturasMinifix(t.faceB);
      [meia, total - meia].forEach(function (u) {
        hs.forEach(function (y) {
          const p = localToMachine(t, u, y);
          addHole(store, part, { face: 'face', x: p.x, y: p.y, diameter: CC.PINO.diametro, depth: CC.PINO.prof, tipo: 'contrafuro_face' });
        });
      });
      // canal na borda + tambor na face de fora
      const junta = function (box, borda, y, foraPositivo) {
        const deU = borda === 'u0' || borda === 'u1', face = deU ? box.t.faceA : box.t.faceB;
        const rec = (borda === 'u0' || borda === 'v0') ? CC.TAMBOR.recuo : face - CC.TAMBOR.recuo;
        emitLocalHole(store, box, { u: deU ? rec : y, v: deU ? y : rec, edge: null, entersPositive: foraPositivo, diameter: CC.TAMBOR.diametro, depth: CC.TAMBOR.prof, tipo: 'copo_tambor' });
        emitLocalHole(store, box, { u: deU ? 0 : y, v: deU ? y : 0, edge: borda, diameter: CC.CANAL.diametro, depth: CC.CANAL.prof, tipo: 'contrafuro_borda' });
      };
      const apoio = boxes.find(function (b) { return b.role === (dir ? 'left' : 'right'); });
      const fundo = f.n === 1 ? boxes.find(function (b) { return b.role === 'back'; }) : null;
      hs.forEach(function (y) {
        if (apoio) { junta(apoio, 'v1', y, !dir); junta(apoio, 'v0', y, !dir); }  // frente: painel · trás: painel (2) ou fundo (1)
        if (fundo) {
          junta(fundo, dir ? 'u1' : 'u0', y, false);
          emitLocalHole(store, fundo, { u: dir ? meia : fundo.t.faceA - meia, v: y, edge: null, entersPositive: true, diameter: CC.PINO.diametro, depth: CC.PINO.prof, tipo: 'contrafuro_face' });
        }
      });
    });
  }

  function collectAssembly(store, parts, W, H, D, config, ctx) {
    marcaFrentePorta(parts); // antes de qualquer furo (ver espelhaNaMaquina)
    marcaViradas(parts, config && config.holesByPattern); // idem: pieceBox lê a marca
    const built = buildBoxes(parts, W, H, D);
    const todasLocal = built.boxes.concat(boxesAninhadas(parts, W, H, D));
    const raiz = ctx || { origem: { x: 0, y: 0, z: 0 }, todas: todasLocal };
    // Porta/gaveta cadastrada NESTE nível também sobe no pé (ver legHeightMm)
    // — a do construtor já vem em altura absoluta, mas ela é peça do nível
    // de cima, que não tem 'leg' (o pé está dentro do casco aninhado).
    const legH = legHeightMm(parts);
    const origemCorpo = { x: raiz.origem.x, y: raiz.origem.y + legH, z: raiz.origem.z };
    const tips = raiz.tips || (raiz.tips = []);
    portasComTip(parts, origemCorpo, tips);
    collectCounterHoles(store, todasLocal, config.drillingsByComponent, config.settings, W, H, D, config.holesByPattern);
    collectHingePlates(store, parts, raiz.todas, config.settings, origemCorpo);
    collectHingePlates45(store, parts, raiz.todas, config.settings, origemCorpo);
    collectSlideHoles(store, parts, raiz.todas, W, Math.max(H - legH, 1), D, config.settings, origemCorpo);
    collectShelfSupportHoles(store, todasLocal, config.settings, config);
    collectShelfSupportHoles45(store, todasLocal, config.settings);
    collectAdjustableShelfLineHoles(store, todasLocal, config.settings); // migration 204
    collectGlassShelfClipHoles(store, todasLocal, config.settings); // migration 387
    collectCabideSupportHoles(store, todasLocal);
    collectSuporteCantoMarks(store, parts, todasLocal);
    collectCantoCurvo(store, parts, built.boxes, W, H, D);
    const caixas = caixasDasPecasModulo(parts, W, H, D);
    (parts || []).forEach(function (part) {
      if (part.is_module && part.child_pieces && part.child_pieces.length) {
        // Porta de MODELO (Construtor): copo + marcações caem na chapa do
        // modelo — ver collectHingeHolesModulo.
        collectHingeHolesModulo(store, part, config.settings);
        collectHandleMarks(store, part);
        const box = caixas.get(part);
        const sub = box ? {
          origem: { x: raiz.origem.x + box.x0, y: raiz.origem.y + box.y0, z: raiz.origem.z + box.z0 },
          todas: raiz.todas, tips: tips
        } : null;
        collectAssembly(store, part.child_pieces, part.width_mm, part.height_mm, part.depth_mm, config, sub);
        return;
      }
      if (part.is_module) return;
      collectStandardHoles(store, part, built.byPart.get(part) || null, config.drillingsByComponent, config.holesByPattern);
      collectHingeHoles(store, part, config.settings);
      collectHandleMarks(store, part);
    });
    if (!ctx) collectTipOn(store, tips, raiz.todas, config.settings);   // por último: desvia dos furos que já existem
  }

  // TIP-ON DA PORTA (Häfele 372.91.471, 02/01/2027). Corpo Ø9,9 x 88 EMBUTIDO na borda
  // da frente da chapa: furo de borda Ø10 x 90, no meio da espessura. Porta sozinha =
  // lateral do lado do puxador; porta de par (ponta livre no meio do vão) = chapa deitada
  // de ponta a ponta (base/tampo/prateleira fixa), 1 por porta. Nunca em stretcher de 76.
  // Sem a broca Ø10 comprida na furadeira (drilling_settings.tip_on_broca10 desligado) o
  // .ban leva um furo-GUIA Ø8 x 35 no mesmo centro e o Ø10 x 90 se abre à mão.
  const TIP_ON = { diametro_mm: 10, fundo_mm: 90, guia_diametro_mm: 8, guia_fundo_mm: 35, da_ponta_mm: 20, do_meio_mm: 20 };   // 20 = Matt, 02/01: a 20 mm do canto onde a mão toca
  function portasComTip(parts, origem, tips) {
    let cursorX = 2; // mesma régua de collectHingePlates
    (parts || []).forEach(function (part) {
      const frente = (part.position_role || 'other') === 'front';
      let x0 = (part.offset_x_mm || 0), w = part.width_mm || 0, h = part.height_mm || 0;
      if (frente) {
        const t = splitThickness(part.width_mm || 0, part.height_mm || 0, part.depth_mm || 0, part.positioning);
        x0 += cursorX; w = t.faceA; h = t.faceB; cursorX += w + 2;
      }
      if (!part.push_tip) return;
      const lado = hingeSideOf(part);
      if (lado !== 'left' && lado !== 'right') return;
      part._tipSem = true;   // vira false quando acha onde furar
      tips.push({ part: part, lado: lado, embaixo: !!part.push_tip.embaixo, x0: x0 + origem.x, y0: (part.offset_y_mm || 0) + origem.y, w: w, h: h });
    });
  }
  function collectTipOn(store, tips, boxes, settings) {
    if (!tips || !tips.length) return;
    const casco = (boxes || []).filter(function (b) { return !b._abre && !b._tilt && b.part && !ehAbertura(b.part) && !b.part.push_tip && !b.part.push_avanco_mm && (b.part.origin || 'fabricacao') !== 'comprado'; });
    if (!casco.length) return;
    const frente = Math.max.apply(null, casco.map(function (b) { return b.z0 + b.sz; }));
    const naFrente = function (b) { return b.z0 + b.sz >= frente - 3 && b.sz >= TIP_ON.fundo_mm + 5; };
    const r = TIP_ON.diametro_mm / 2, broca10 = !!(settings && settings.tip_on_broca10);
    // o furo de borda no lugar `u` (ao longo da borda da frente) bate em algum outro?
    const livre = function (b, u) {
      if (u < 20 || u > b.t.faceA - 20) return false;
      const rec = (b.part.recortes || []).some(function (q) {
        if (!q || !/^frente/.test(q.canto || '')) return false;
        const qh = Number(q.h) || 0, y0 = /cima/.test(q.canto) ? b.t.faceA - qh : (/meio/.test(q.canto) ? Number(q.y) || 0 : 0);
        return u > y0 - 12 && u < y0 + qh + 12;
      });
      if (rec) return false;
      return !(store.get(b.part) || []).some(function (f) {
        const l = f._l; if (!l) return false;
        const rf = (Number(f.diameter) || 0) / 2, prof = Number(f.depth) || 0;
        if (l.edge === 'u0') return b.t.faceB - l.v < TIP_ON.fundo_mm + rf + 3 && u < prof + r + 3;
        if (l.edge === 'u1') return b.t.faceB - l.v < TIP_ON.fundo_mm + rf + 3 && u > b.t.faceA - prof - r - 3;
        if (l.edge === 'v0') return b.t.faceB - prof < TIP_ON.fundo_mm + 3 && Math.abs(l.u - u) < r + rf + 3;
        if (l.edge === 'v1') return Math.abs(l.u - u) < r + rf + 3;
        if (prof <= 4) return false;                                          // marcação rasa não chega no furo
        return b.t.faceB - l.v < TIP_ON.fundo_mm + rf + 2 && Math.abs(l.u - u) < r + rf + 2;
      });
    };
    const acha = function (b, alvo, min, max) {
      for (let d = 0; d <= 400; d += 1) {
        const c = d ? [alvo - d, alvo + d] : [alvo];
        for (let i = 0; i < c.length; i++) if (c[i] >= min && c[i] <= max && livre(b, c[i])) return c[i];
      }
      return null;
    };
    const fura = function (b, u) {
      const antes = (store.get(b.part) || []).length;
      emitLocalHole(store, b, { u: u, v: b.t.faceB, edge: 'v1', diameter: TIP_ON.diametro_mm, depth: TIP_ON.fundo_mm, tipo: 'tip_on' });
      const l = store.get(b.part) || [], f = l[l.length - 1];
      if (l.length === antes || !f) return false;
      // a Ø10 fica no par U/D do cabeçote (171/172); em L/R vai a guia
      if (!broca10 || /_(esq|dir)$/.test(f.face)) { f.diameter = TIP_ON.guia_diametro_mm; f.depth = TIP_ON.guia_fundo_mm; }
      return true;
    };
    tips.forEach(function (p) {
      const livreX = p.lado === 'left' ? p.x0 + p.w : p.x0, alta = p.h > 1500;
      const alvoY = alta ? p.y0 + p.h / 2 : (p.embaixo ? p.y0 + TIP_ON.da_ponta_mm : p.y0 + p.h - TIP_ON.da_ponta_mm);
      // 1) lateral do lado livre, com a porta cobrindo o meio da chapa
      let melhor = null;
      casco.forEach(function (b) {
        if (b.tAxis !== 'x' || b.uAxis !== 'y' || !naFrente(b)) return;
        const meio = b.x0 + b.sx / 2, cobre = p.lado === 'left' ? livreX - meio : meio - livreX;
        if (cobre < 6 || cobre > b.sx + 25) return;
        const u = acha(b, alvoY - b.y0, Math.max(p.y0 + 15 - b.y0, 20), Math.min(p.y0 + p.h - 15 - b.y0, b.sy - 20));
        if (u != null && (!melhor || cobre < melhor.cobre)) melhor = { b: b, u: u, cobre: cobre };
      });
      // 2) chapa deitada que passa na frente, coberta pela porta
      if (!melhor) {
        const X = p.lado === 'left' ? livreX - TIP_ON.do_meio_mm : livreX + TIP_ON.do_meio_mm;
        casco.forEach(function (b) {
          if (b.tAxis !== 'y' || b.uAxis !== 'x' || !naFrente(b) || b.part.prateleira_regulavel || b.part.prateleira_vidro) return;
          const meio = b.y0 + b.sy / 2;
          if (meio < p.y0 + 6 || meio > p.y0 + p.h - 6) return;
          const u = acha(b, X - b.x0, Math.max(p.x0 + 15 - b.x0, 20), Math.min(p.x0 + p.w - 15 - b.x0, b.sx - 20));
          const dist = Math.abs(meio - alvoY);
          if (u != null && (!melhor || dist < melhor.dist)) melhor = { b: b, u: u, dist: dist };
        });
      }
      if (melhor && fura(melhor.b, melhor.u)) p.part._tipSem = false;
    });
  }

  // REBAIXO DA LATERAL DA GAVETA DE TOQUE: a Salice aceita lateral de até 16 mm; a de
  // 19,5 (ou 18) perde a diferença por DENTRO, só na faixa de baixo do fundo (10 mm), de
  // ponta a ponta. O resto da gaveta continua calculado em 19,5.
  function rebaixoPush(part) {
    const rb = part && part.push_rebaixo;
    if (!rb || typeof Pricing === 'undefined' || !Pricing.ledEixos || !Pricing.PUSH) return null;
    const e = Pricing.ledEixos(part), prof = e.thickness - Pricing.PUSH.lateral_max_mm;
    if (e.tAxis !== 'x' || !(prof > 0.2)) return null;
    return { orientacao: 'h', face: rb.face, pos_mm: (e.sizes.y || 0) - rb.altura_mm, margem_ini_mm: 0, margem_fim_mm: 0,
      largura_mm: rb.altura_mm, profundidade_mm: Math.round(prof * 100) / 100 };
  }
  function rebaixoPushSlots(part) {
    const led = rebaixoPush(part), rect = led && ledRect(part, led);
    if (!rect) return [];
    const t = splitThickness(part.width_mm || 0, part.height_mm || 0, part.depth_mm || 0, part.positioning), m = machineDims(t);
    return rectToSlots(rect, m.C, m.L).map(function (sl) { return Object.assign(sl, { face: rect.face, push: true }); });
  }

  // PUXADOR (2026-11-13) — MARCAÇÃO na parte de trás da porta/frente, um
  // ponto raso (Ø3 × 2, igual à marcação de dobradiça) no centro de cada
  // parafuso do puxador. A posição é a MESMA conta do desenho 3D
  // (handlePlacement, js/module-pieces.js): u da esquerda e v de baixo, com
  // a frente vista de frente — o mesmo referencial do copo da dobradiça
  // (collectHingeHoles / collectHingeHolesModulo), e a mesma face dele.
  // Folha: marca direto na peça. Modelo (Shaker etc.): marca na chapa do
  // modelo que está naquele ponto (a mais grossa; empate = a da frente).
  function collectHandleMarks(store, part) {
    if (!part || !part.handle) return;
    const hp = (typeof handlePlacement === 'function') ? handlePlacement : (global && global.handlePlacement);
    if (!hp) return;
    const P = (typeof HANDLE_POS !== 'undefined' && HANDLE_POS) || (global && global.HANDLE_POS) || {};
    const diam = Number(P.marca_diametro_mm) || 3, prof = Number(P.marca_profundidade_mm) || 2;
    if (part.is_module && part.child_pieces && part.child_pieces.length) {
      const W = part.width_mm || 0, H = part.height_mm || 0, D = part.depth_mm || 0;
      const pl = hp(part.handle, W, H);
      if (!pl) return;
      const chapas = buildBoxes(part.child_pieces, W, H, D).boxes
        .concat(boxesAninhadas(part.child_pieces, W, H, D))
        .filter(function (b) { return b.tAxis === 'z' && (!b.part || (b.part.origin || 'fabricacao') !== 'comprado'); });
      pl.points.forEach(function (pt) {
        let alvo = null;
        chapas.forEach(function (b) {
          if (pt.u < b.x0 - 0.01 || pt.u > b.x0 + b.sx + 0.01 || pt.v < b.y0 - 0.01 || pt.v > b.y0 + b.sy + 0.01) return;
          if (!alvo || b.sz > alvo.sz + 0.01 || (Math.abs(b.sz - alvo.sz) <= 0.01 && b.z0 > alvo.z0)) alvo = b;
        });
        if (!alvo) return;
        emitLocalHole(store, alvo, { u: pt.u - alvo.x0, v: pt.v - alvo.y0, edge: null, face: 'face', diameter: diam, depth: prof, tipo: 'marcacao_puxador' });
      });
      return;
    }
    if (part.is_module || (part.origin || 'fabricacao') === 'comprado') return;
    const t = splitThickness(part.width_mm, part.height_mm, part.depth_mm, part.positioning);
    const pl = hp(part.handle, t.faceA, t.faceB);
    if (!pl) return;
    pl.points.forEach(function (pt) {
      const mk = localToMachine(t, pt.u, pt.v);
      addHole(store, part, { face: 'face', x: mk.x, y: mk.y, diameter: diam, depth: prof, tipo: 'marcacao_puxador' });
    });
  }


  // ---- usinagem: recortes em L -> <SlotL> --------------------------------
  //
  // O QUE É: a lateral do toe 4½ leva um entalhe em L de 114 × 76 no canto da
  // frente EMBAIXO, e a da gola um de 76 × 40 no canto da frente EM CIMA (a
  // carcaça com gola + toe 4½ leva os DOIS na mesma lateral). Isso já existe
  // em `module_components.recortes` (migration 094), já é desenhado no 3D
  // (viewer3d.buildPanelGeometry) e já é cobrado (usinagem_m, migration 092).
  // Faltava só sair no arquivo da máquina — é o que este bloco faz.
  //
  // NÃO É PROPAGAÇÃO POR TOQUE (Matt, 2026-08-16: "o toekick é uma regra que
  // não precisa encostar pra gerar, quero deixar ela standart, só pras
  // laterais de toe 4 1/2"). O recorte é regra FIXA do uso, lida direto da
  // coluna. Contato só decide contra-furo (migrations 043/054).
  //
  // COMO A MÁQUINA RECEBE (arquivo real do Matt, 2026-08-16):
  //
  //   <SlotL Name="" Face="B" Start="0 -475.5 -7" End="1000 -475.5 -7"
  //          Width="6.0" IsCuted="0"/>
  //
  // SlotL é um rasgo RETO: Start/End variam num eixo só, Width é a largura da
  // ferramenta e o Z é a profundidade. ÁREA SE FAZ POR PASSES PARALELOS — no
  // exemplo dele três rasgos de 6,0 em -475,5 / -481 / -487 varrem uma faixa
  // de ~17,5mm. É essa a receita reproduzida aqui.
  //
  // ==== DOIS VALORES QUE PRECISAM DE CONFIRMAÇÃO NA MÁQUINA ====
  // `face` e `is_cuted_passante` são a única parte que não saiu de arquivo
  // real: o exemplo do Matt é rasgo CEGO (IsCuted="0", Z=-7 numa peça mais
  // grossa) e o recorte do toe/gola é PASSANTE. A leitura natural é
  // IsCuted="1" = corta a peça toda, mas leitura natural não é confirmação.
  // Estão isolados aqui pra virar um valor só de trocar depois do primeiro
  // teste na máquina — e expostos em Drilling.USINAGEM pra quem quiser
  // sobrescrever sem editar o arquivo.
  const USINAGEM = {
    ferramenta_mm: 6,        // Width do SlotL — a fresa do exemplo dele
    sobreposicao_mm: 0.5,    // quanto cada passe invade o anterior (só no bolsão)
    // 'contorno' = corte passante de canto sai em DOIS passes e o retalho cai
    //              solto (2 rasgos em vez de 22 numa lateral de toe 4½ + gola)
    // 'bolsao'   = varre a área inteira em passes paralelos; o material sai em
    //              cavaco, nada se solta. Mais lento, mas sem peça solta na mesa.
    estrategia: 'contorno',
    // ALÍVIO DE CANTO (Matt, 2026-08-16: "cuida do raio de 3mm que pode
    // atrapalhar pra encostar as peças do gola ou toekick" / "pode avançar um
    // pouco um corte pra dentro").
    //
    // Fresa redonda não faz canto vivo: com Ø6 sobra uma unha de raio 3mm na
    // quina interna do L, e é justamente onde a ponta do painel do toe / da
    // gola assenta. A peça encostaria na unha e ficaria pra fora, com fresta.
    //
    // A cura é um dos cortes AVANÇAR além da quina: a ponta redonda dele
    // limpa a unha. Quem avança come 3mm (o raio) da peça que fica, e esses
    // 3mm ficam escondidos atrás da ponta do painel.
    //
    //   'um-corte'    (padrão) só o corte MAIS LONGO avança. A unha some e a
    //                 marca fica numa face só — é o que ele pediu.
    //   'dois-cortes' os dois avançam. Limpeza com folga, marca nas duas faces.
    //   'nenhum'      ninguém avança: nenhuma marca, mas a unha de 3mm fica e
    //                 o painel não assenta rente (só serve se a ponta do
    //                 painel for chanfrada na montagem).
    //
    // Qual dos dois avança no modo 'um-corte' é uma linha só, logo abaixo em
    // cornerCutSlots — se a marca ficar do lado errado pra montagem, inverte
    // ali.
    alivio_canto: 'um-corte',
    face: 'B',               // único Face visto num SlotL real
    is_cuted_passante: '1'   // PALPITE: 1 = passante. Confirmar na máquina.
  };

  // canto do recorte -> onde ele fica no plano local da peça.
  // u corre ao longo de faceA (na lateral: a ALTURA, u=0 embaixo);
  // v corre ao longo de faceB (na lateral: a PROFUNDIDADE, v=0 no FUNDO).
  // Mesma convenção do viewer3d (shape.x -> profundidade, shape.y -> altura).
  const CANTO_UV = {
    'frente-baixo': ['baixo', 'frente'],
    'frente-cima': ['cima', 'frente'],
    'fundo-baixo': ['baixo', 'fundo'],
    'fundo-cima': ['cima', 'fundo']
  };

  // Recortes da peça -> retângulos em coordenadas da MÁQUINA (x/y positivos,
  // o formatador nega o y), já com o espelhamento da gêmea direita aplicado
  // — o mesmo v' = faceB - v de emitLocalHole. Sem isso o entalhe da lateral
  // direita sairia no fundo em vez de na frente.
  // ---- CHANFRO 45° (aéreo de canto, 2026-09-29) --------------------------
  //
  // Matt: "a peça especial são as bases com chanfro 45 (cortadas quadradas
  // no corte e na furação tem recorte) — base e prateleira. junto com
  // recorte levam a furação".
  //
  // A base/topo/prateleira do módulo de canto é um QUADRADO de (W-2E) que
  // perde o canto da frente-direita numa diagonal a 45°. Serra corta o
  // quadrado inteiro (plano de corte não muda), a furadeira faz os furos E o
  // contorno com a diagonal (<Outline> do .ban, mesmo mecanismo do L do toe
  // 4½, que a máquina já cortou certo em 24/09).
  //
  // Onde a diagonal começa não é cadastro: é a geometria do módulo. As
  // duas laterais que fecham o canto têm 305 de profundidade e a chapa
  // encosta nelas por dentro, então o trecho RETO de cada aresta chanfrada
  // é 305 - E (E = espessura da chapa, a mesma das laterais) e o chanfro
  // come o resto: c = faceA - (305 - E) em cada eixo. Com W = D = 609 e
  // E = 19,5 isso dá 284,5 × 284,5. A peça se identifica pela coluna
  // components.shape_type = 'chanfro45' (mesmo mecanismo do cabide
  // 'oval_rod' — por coluna, nunca por nome, ver cabide_itens_comprados_por_metro).
  //
  // Mesmo número em js/viewer3d.js e js/photoreal.js (CHANFRO45_LATERAL_MM),
  // igual LEG_INSET_MM — os três desenham a mesma peça.
  // PRATELEIRA 45° RECUADA E REGULÁVEL (2026-10-18, Matt: "a prateleira
  // pode ficar um pouco recuada tipo uns 20mm pra dentro. quero colocar ela
  // regulável também ... em todos 45 aéreos"). shape_type 'chanfro45_reg' =
  // mesma chapa chanfrada, com a diagonal 20 mm (perpendicular) pra dentro:
  // cada trecho reto encurta 20·√2. Base/topo continuam 'chanfro45'.
  const CHANFRO45_LATERAL_MM = 305;
  const CHANFRO45_CORTE_MM = 304;   // perna do canto cortado (609 − 305)
  const CHANFRO45_RECUO_REG_MM = 20;
  function ehChanfro45(part) { return !!part && (part.shape_type === 'chanfro45' || part.shape_type === 'chanfro45_reg'); }

  // Devolve { cu, cv } (quanto o chanfro anda ao longo de faceA e de faceB,
  // em mm) ou null quando a peça não é chanfrada / o chanfro não cabe.
  function chanfroDaPeca(part) {
    if (!ehChanfro45(part)) return null;
    const t = splitThickness(part.width_mm || 0, part.height_mm || 0, part.depth_mm || 0, part.positioning);
    const recuo = part.shape_type === 'chanfro45_reg' ? CHANFRO45_RECUO_REG_MM * Math.SQRT2 : 0;
    // CHANFRO PELA PERNA DO CORTE (2026-11-14, base de canto 45° com laterais
    // de tamanhos diferentes): o canto cortado tem SEMPRE 304 mm de perna em
    // cada parede (W − lateral = 609 − 305 no aéreo), então o chanfro anda
    // 304 − E em cada eixo, seja qual for W e D. No aéreo (609 × 609, chapa de
    // W − 2E) dá exatamente o mesmo número de antes (faceA − (305 − E)); num
    // módulo maior ou com W ≠ D a diagonal continua a 45° e cada lateral fica
    // com (W − 304) / (D − 304).
    // corte por módulo (2026-11-15, seta da porta): part.chanfro_corte_mm
    const perna = (Number(part.chanfro_corte_mm) || CHANFRO45_CORTE_MM) - t.thickness + recuo;
    const cu = perna, cv = perna;
    if (!(cu > 0) || !(cv > 0) || cu >= t.faceA || cv >= t.faceB) return null;
    return { cu: cu, cv: cv, t: t };
  }

  // O chanfro como "recorte" de canto, no MESMO formato dos retângulos do L
  // (x0/x1/y0/y1 em coordenadas da máquina) mais a marca `chanfro: true` —
  // é o que deixa contornoComRecortes trocar a quina por UMA diagonal em vez
  // dos 3 pontos do L, sem quem chama (furacao-lote.js, buildBanXml)
  // precisar saber de nada. Canto: u1/v1 (frente-direita da chapa deitada —
  // u = X do módulo, v = Z do módulo, ver pieceBox 'bottom'/'shelf').
  function chanfroRect(part) {
    const ch = chanfroDaPeca(part);
    if (!ch) return null;
    const t = ch.t;
    // quiralidade (ver espelhaNaMaquina): peça em pé inverte o comprimento
    const inv = espelhaNaMaquina(eixoEspessuraDaPeca(part), part);
    const p0 = localToMachine(t, inv ? ch.cu : t.faceA - ch.cu, t.faceB - ch.cv);
    const p1 = localToMachine(t, inv ? 0 : t.faceA, t.faceB);
    return {
      x0: Math.min(p0.x, p1.x), x1: Math.max(p0.x, p1.x),
      y0: Math.min(p0.y, p1.y), y1: Math.max(p0.y, p1.y),
      depth: t.thickness, passante: true, canto: 'frente-direita', chanfro: true
    };
  }

  // Cantos redondos da costela da tampa curva: mesmo formato do chanfro, com
  // `arco: true` — contornoComRecortes troca a diagonal pelo quarto de círculo.
  function costelaRects(part) {
    const CC = global.CantoCurvo, f = CC && CC.forma(part);
    if (!f || f.tipo !== 'costela') return [];
    const t = splitThickness(part.width_mm || 0, part.height_mm || 0, part.depth_mm || 0, part.positioning);
    const R = CC.RAIO_MM, m = machineDims(t), out = [];
    if (t.faceA < R - 0.5 || t.faceB < R * f.n - 0.5) return [];
    const u0 = f.lado === 'dir' ? t.faceA - R : 0;
    const canto = function (v0) {
      const p0 = localToMachine(t, u0, v0), p1 = localToMachine(t, u0 + R, v0 + R);
      out.push({
        x0: Math.max(0, Math.min(p0.x, p1.x)), x1: Math.min(m.C, Math.max(p0.x, p1.x)),
        y0: Math.max(0, Math.min(p0.y, p1.y)), y1: Math.min(m.L, Math.max(p0.y, p1.y)),
        depth: t.thickness, passante: true, canto: 'curva', chanfro: true, arco: true
      });
    };
    canto(t.faceB - R);
    if (f.n === 2) canto(0);
    return out;
  }

  function recorteRects(part) {
    const curvas = costelaRects(part);
    if (curvas.length) return curvas;
    const lista = (part && Array.isArray(part.recortes)) ? part.recortes : [];
    const chanfro = chanfroRect(part);
    if (!lista.length) return chanfro ? [chanfro] : [];
    const t = splitThickness(part.width_mm || 0, part.height_mm || 0, part.depth_mm || 0, part.positioning);
    const mirrored = (part.position_role === 'right');
    // LATERAL CADASTRADA COMO 'back' (2026-09-30, base de canto 90°: a
    // lateral da asa em Z é um painel com a espessura em Z). No plano dela
    // u = LARGURA (X do módulo) e v = ALTURA — o contrário da lateral
    // comum (u = altura, v = profundidade). 'frente' é a ponta u = faceA
    // (o lado da porta), 'fundo' é u = 0; baixo/cima correm em v. Se a peça
    // está virada (frente do módulo, ver pieceBox 'back'), o L espelha em u
    // igual os furos (emitLocalHole mirrorAxis 'u').
    const painelZ = (part.position_role === 'back' || part.position_role === 'baseboard');
    // Quiralidade (2026-10-21, ver espelhaNaMaquina): o recorte inverte o
    // comprimento JUNTO com os furos — senão o L do rodapé ficaria na ponta
    // oposta à furação.
    const inverteU = espelhaNaMaquina(eixoEspessuraDaPeca(part), part);
    const out = chanfro ? [chanfro] : [];
    lista.forEach(function (r) {
      if (!r) return;
      const h = Number(r.h) || 0, d = Number(r.d) || 0;
      // RECORTE "C" NO MEIO DA BORDA (2026-10-08, gaveteiro gola de 2
      // gavetas): 'frente-meio' / 'fundo-meio' com `y` (mm, de baixo da
      // peça, já resolvido da fórmula em module-pieces.js) — o retângulo toca
      // UMA borda só. contornoComRecortes encaixa ele no meio da aresta.
      if (r.canto === 'frente-meio' || r.canto === 'fundo-meio') {
        const y = Number(r.y);
        if (!(h > 0) || !(d > 0) || !isFinite(y) || y <= 0) return;
        const frente = r.canto === 'frente-meio';
        let mu0, mu1, mv0, mv1;
        if (painelZ) {
          if (d >= t.faceA || y + h >= t.faceB) return;
          mu0 = frente ? t.faceA - d : 0; mu1 = mu0 + d;
          mv0 = y; mv1 = y + h;
          if (part._viradaU) { const a = t.faceA - mu1; mu1 = t.faceA - mu0; mu0 = a; }
        } else {
          if (y + h >= t.faceA || d >= t.faceB) return;
          mu0 = y; mu1 = y + h;
          mv0 = frente ? t.faceB - d : 0; mv1 = mv0 + d;
          if (mirrored) { const a = t.faceB - mv1; mv1 = t.faceB - mv0; mv0 = a; }
        }
        if (inverteU) { const a = t.faceA - mu1; mu1 = t.faceA - mu0; mu0 = a; }
        const q0 = localToMachine(t, mu0, mv0);
        const q1 = localToMachine(t, mu1, mv1);
        out.push({
          x0: Math.min(q0.x, q1.x), x1: Math.max(q0.x, q1.x),
          y0: Math.min(q0.y, q1.y), y1: Math.max(q0.y, q1.y),
          depth: t.thickness, passante: true, canto: r.canto, meio: true
        });
        return;
      }
      const c = CANTO_UV[r.canto];
      if (!c || h <= 0 || d <= 0) return;
      let u0, u1, v0, v1;
      if (painelZ) {
        if (d >= t.faceA || h >= t.faceB) return;
        u0 = (c[1] === 'fundo') ? 0 : t.faceA - d;
        u1 = u0 + d;
        v0 = (c[0] === 'baixo') ? 0 : t.faceB - h;
        v1 = v0 + h;
        if (part._viradaU) { const a = t.faceA - u1; u1 = t.faceA - u0; u0 = a; }
      } else {
        // Recorte que comeria a peça inteira é cadastro errado, não usinagem:
        // mesma guarda do viewer3d, que devolve a caixa inteira nesse caso.
        if (h >= t.faceA || d >= t.faceB) return;
        u0 = (c[0] === 'baixo') ? 0 : t.faceA - h;
        u1 = u0 + h;
        v0 = (c[1] === 'fundo') ? 0 : t.faceB - d;
        v1 = v0 + d;
        if (mirrored) { const a = t.faceB - v1; v1 = t.faceB - v0; v0 = a; }
      }
      if (inverteU) { const a = t.faceA - u1; u1 = t.faceA - u0; u0 = a; }
      const p0 = localToMachine(t, u0, v0);
      const p1 = localToMachine(t, u1, v1);
      out.push({
        x0: Math.min(p0.x, p1.x), x1: Math.max(p0.x, p1.x),
        y0: Math.min(p0.y, p1.y), y1: Math.max(p0.y, p1.y),
        depth: t.thickness, passante: true, canto: r.canto
      });
    });
    return out;
  }

  // Retângulo -> passes paralelos de SlotL.
  //
  // Varre na direção MAIS LONGA (menos passes, menos tempo de máquina). Os
  // passes das pontas ficam a meia-ferramenta da borda, de modo que a aresta
  // da fresa encoste exatamente no limite do retângulo — nem sobra material,
  // nem come a peça além do recorte. Faixa mais estreita que a ferramenta
  // vira UM passe com Width reduzido, em vez de um passe largo demais.
  //
  // LIMITE FÍSICO, não do formato: o canto INTERNO do L sai com o raio da
  // fresa (3mm numa de 6). Quem precisar de canto vivo tem que quebrar na
  // mão — nenhuma ferramenta redonda faz canto reto.
  // Corte PASSANTE de canto: duas linhas e o retalho cai.
  //
  // O canto do L é um retângulo que toca DUAS bordas da peça. Se o corte
  // atravessa a chapa, não há por que varrer a área inteira: bastam os dois
  // rasgos que separam esse retângulo do resto, e ele se solta. Numa lateral
  // de toe 4½ + gola isso é 4 passes em vez de 22.
  //
  // A fresa anda DENTRO do retalho (centro a meia-ferramenta da linha de
  // corte), então a peça que fica preserva a medida exata do recorte — se
  // andasse em cima da linha, comeria meia-ferramenta do que deveria ficar.
  //
  // Os dois rasgos se cruzam na quina interna de propósito: sem esse
  // cruzamento sobra um filete inteiro segurando o retalho.
  //
  // Devolve null quando o retângulo NÃO é canto (não toca duas bordas
  // adjacentes) ou quando o corte é cego — nesses casos só o bolsão serve.
  function cornerCutSlots(rect, C, L) {
    if (!rect.passante) return null;
    const w = Math.max(USINAGEM.ferramenta_mm, 0.5);
    const tol = 0.05;
    const emX0 = rect.x0 <= tol, emX1 = rect.x1 >= C - tol;
    const emY0 = rect.y0 <= tol, emY1 = rect.y1 >= L - tol;
    if (emX0 === emX1 || emY0 === emY1) return null;   // não é canto
    // A fresa tem que caber dentro do retalho nos dois sentidos.
    if ((rect.x1 - rect.x0) < w || (rect.y1 - rect.y0) < w) return null;
    const cx = emX0 ? rect.x1 - w / 2 : rect.x0 + w / 2;
    const cy = emY0 ? rect.y1 - w / 2 : rect.y0 + w / 2;
    // Onde cada rasgo TERMINA, do lado da quina interna. Com alívio, o centro
    // da fresa vai até a quina (a ponta redonda limpa a unha); sem alívio,
    // para a meia-fresa antes. Do outro lado os dois vão até a borda da peça:
    // ali o centro para EM CIMA da borda e a ponta redonda sai fora da chapa,
    // que é o que garante saída limpa.
    // O rasgo VERTICAL (x constante) corre ao longo de Y, então o
    // comprimento dele é a altura do retângulo; o HORIZONTAL, a largura.
    // No modo 'um-corte' quem avança é o mais longo: é o passe principal, o
    // curto só arremata.
    const compVert = rect.y1 - rect.y0, compHoriz = rect.x1 - rect.x0;
    const modo = USINAGEM.alivio_canto;
    const avancaVert = (modo === 'dois-cortes') || (modo === 'um-corte' && compVert >= compHoriz);
    const avancaHoriz = (modo === 'dois-cortes') || (modo === 'um-corte' && compHoriz > compVert);
    const recuoVert = avancaVert ? 0 : w / 2;
    const recuoHoriz = avancaHoriz ? 0 : w / 2;
    const fimY = emY0 ? rect.y1 - recuoVert : rect.y0 + recuoVert;   // fim do rasgo vertical
    const fimX = emX0 ? rect.x1 - recuoHoriz : rect.x0 + recuoHoriz; // fim do rasgo horizontal
    return [
      { x0: cx, x1: cx, y0: emY0 ? rect.y0 : fimY, y1: emY0 ? fimY : rect.y1,
        width: w, depth: rect.depth, passante: true },
      { x0: emX0 ? rect.x0 : fimX, x1: emX0 ? fimX : rect.x1, y0: cy, y1: cy,
        width: w, depth: rect.depth, passante: true }
    ];
  }

  // C no meio da aresta, passante: TRÊS rasgos (os dois lados e o fundo do
  // C) dentro do retalho, e ele cai — mesma ideia do canto. Só pro DESENHO
  // do visualizador: o que a máquina corta é o <Outline> (outlineBan).
  function edgeNotchSlots(rect, C, L) {
    if (!rect.passante || !rect.meio) return null;
    const w = Math.max(USINAGEM.ferramenta_mm, 0.5), tol = 0.05;
    if ((rect.x1 - rect.x0) < w || (rect.y1 - rect.y0) < w) return null;
    const emY0 = rect.y0 <= tol, emYL = rect.y1 >= L - tol, emX0 = rect.x0 <= tol, emXC = rect.x1 >= C - tol;
    const sl = function (x0, y0, x1, y1) { return { x0: x0, y0: y0, x1: x1, y1: y1, width: w, depth: rect.depth, passante: true }; };
    const ix0 = rect.x0 + w / 2, ix1 = rect.x1 - w / 2, iy0 = rect.y0 + w / 2, iy1 = rect.y1 - w / 2;
    if (emY0 || emYL) { // aberto pra borda y: lados em x, fundo em y
      const fy = emY0 ? iy1 : iy0, by = emY0 ? rect.y0 : rect.y1;
      return [sl(ix0, by, ix0, fy), sl(ix1, by, ix1, fy), sl(ix0, fy, ix1, fy)];
    }
    if (emX0 || emXC) {
      const fx = emX0 ? ix1 : ix0, bx = emX0 ? rect.x0 : rect.x1;
      return [sl(bx, iy0, fx, iy0), sl(bx, iy1, fx, iy1), sl(fx, iy0, fx, iy1)];
    }
    return null;
  }

  function rectToSlots(rect, C, L) {
    if (USINAGEM.estrategia === 'contorno') {
      const corte = rect.meio ? edgeNotchSlots(rect, C, L) : cornerCutSlots(rect, C, L);
      if (corte) return corte;
    }
    const wMax = Math.max(USINAGEM.ferramenta_mm, 0.5);
    const passo = Math.max(wMax - USINAGEM.sobreposicao_mm, 0.5);
    const dx = rect.x1 - rect.x0, dy = rect.y1 - rect.y0;
    if (!(dx > 0) || !(dy > 0)) return [];
    const aoLongoDeX = dx >= dy;
    const faixa = aoLongoDeX ? dy : dx;
    const w = Math.min(wMax, faixa);
    const n = Math.max(1, Math.ceil((faixa - w) / passo) + 1);
    const c0 = (aoLongoDeX ? rect.y0 : rect.x0) + w / 2;
    const c1 = (aoLongoDeX ? rect.y1 : rect.x1) - w / 2;
    const slots = [];
    for (let i = 0; i < n; i++) {
      const c = (n === 1) ? (c0 + c1) / 2 : c0 + (c1 - c0) * (i / (n - 1));
      slots.push(aoLongoDeX
        ? { x0: rect.x0, x1: rect.x1, y0: c, y1: c, width: w, depth: rect.depth, passante: rect.passante }
        : { x0: c, x1: c, y0: rect.y0, y1: rect.y1, width: w, depth: rect.depth, passante: rect.passante });
    }
    return slots;
  }

  // ---- LED EMBUTIDO: rasgo cego -> <SlotL> em passadas (2026-09-30) ------
  //
  // Matt: "onde foi colocado naquela peça deverá ser incluído no .ban um
  // rasgo (slot) conforme o usuário configurou". O perfil de hoje é 17,5 de
  // largura × 7,5 de profundidade — e é EXATAMENTE a receita do .ban real que
  // ele mandou em 16/08 (três SlotL de Ø6 em 475,5 / 481 / 487 varrendo
  // 472,5–490 = 17,5mm, Z=-7, IsCuted=0, Face B): o arquivo de exemplo da
  // máquina já ERA um rasgo de LED. Então aqui é bolsão cego (rectToSlots,
  // passes paralelos), IsCuted="0", e — ao contrário do L do toe, que saiu do
  // SlotL e foi pro <Outline> porque é passante — o LED vai mesmo em SlotL.
  //
  // Geometria (peça HORIZONTAL — base/topo/prateleira/peça livre deitada):
  // u = LARGURA (X do módulo, 0 na esquerda), v = PROFUNDIDADE (0 no FUNDO).
  // O rasgo corre em u de margem a faceA - margem; em v começa a
  // dist_fundo_mm do fundo (borda do rasgo, não o centro) e tem largura_mm.
  // Face: 'superior' = Face A (a de cima, a mesma que a broca de cima fura);
  // 'inferior' = Face B (a de baixo) — é a do exemplo real.
  // 2ª rodada (2026-09-30): LED em QUALQUER peça, horizontal ou vertical na
  // vista, margem por ponta — a geometria mora em Pricing.ledLayout (a MESMA
  // que o 3D, a foto, o preço e a vista 2D da janela usam). Aqui só se leva
  // o retângulo dos eixos do módulo pro plano local (u,v) da peça, aplica o
  // espelho da gêmea (lateral direita 'v', fundo virado 'u' — mesmo
  // emitLocalHole dos furos) e decide a face da máquina: Face A é o lado
  // POSITIVO do eixo da espessura, ou o NEGATIVO na peça espelhada (é o lado
  // que a furadeira fura por cima). Coordenadas no mesmo plano pras duas
  // faces, como o SlotL Face B do exemplo real.
  // Prateleira com os copos Ø16 (mesma regra do desenho em holesNoModulo:
  // drill_shelf_support + chapa deitada). Nela a Face A do .ban é a de baixo.
  function ehPrateleiraFaceAEmbaixo(part, e) {
    return !!(part && part.drill_shelf_support && e && e.tAxis === 'y');
  }
  function ledRect(part, led) {
    if (!part || !led || typeof Pricing === 'undefined' || !Pricing.ledEixos) return null;
    const e = Pricing.ledEixos(part);
    const L = e && Pricing.ledLayout(led, e.sizes, e.tAxis);
    if (!L || L.erro) return null;
    const t = { thickness: e.thickness, faceA: e.faceA, faceB: e.faceB };
    let u = L.ranges[e.uAxis].slice(), v = L.ranges[e.vAxis].slice();
    // PRATELEIRA = FACE A EMBAIXO (2026-10-20, Matt: "todo furo de prateleira
    // fica pra baixo e não pra cima"; lote com LED saiu com o rasgo Under em
    // Face B e os copos Ø16 em Face A — faces opostas). Os copos Ø16 da
    // prateleira são furados pela Face A e ficam na face de BAIXO da peça
    // montada (o 3D já desenha assim, ver holesNoModulo COPO_PRATELEIRA).
    // Ou seja: no .ban da prateleira a Face A É a face de baixo. O LED segue
    // a mesma regra: Under -> Face A (junto dos Ø16), Top -> Face B. Virar a
    // chapa de barriga pra cima é girar em torno do eixo frente-trás:
    // frente/fundo ficam onde estão no arquivo, esquerda/direita trocam
    // (u espelhado — só muda algo se as margens das pontas forem diferentes).
    const viradaPraBaixo = !e.mirror && ehPrateleiraFaceAEmbaixo(part, e);
    const mirror = viradaPraBaixo ? 'u' : e.mirror;
    if (mirror === 'v') v = [t.faceB - v[1], t.faceB - v[0]];
    else if (mirror === 'u') u = [t.faceA - u[1], t.faceA - u[0]];
    // quiralidade (2026-10-21, ver espelhaNaMaquina) — mesma inversão dos
    // furos da peça; não mexe na face (ladoA abaixo)
    if (espelhaNaMaquina(eixoEspessuraDaPeca(part), part)) u = [t.faceA - u[1], t.faceA - u[0]];
    const ladoA = mirror ? -1 : 1;
    const p0 = localToMachine(t, u[0], v[0]);
    const p1 = localToMachine(t, u[1], v[1]);
    return {
      x0: Math.min(p0.x, p1.x), x1: Math.max(p0.x, p1.x),
      y0: Math.min(p0.y, p1.y), y1: Math.max(p0.y, p1.y),
      depth: L.led.profundidade_mm, passante: false,
      face: L.lado === ladoA ? 'A' : 'B'
    };
  }

  // Um bolsão por LED (a peça pode ter vários — Pricing.ledLista).
  function ledSlotsDaPeca(part) {
    if (!part || !part.led || typeof Pricing === 'undefined' || !Pricing.ledLista) return [];
    const e = Pricing.ledEixos(part);
    const m = machineDims({ thickness: e.thickness, faceA: e.faceA, faceB: e.faceB });
    const out = [];
    Pricing.ledLista(part.led).forEach(function (led) {
      const r = ledRect(part, led);
      if (!r) return;
      // bolsão SEMPRE (rasgo cego não tem retalho pra cair). As passadas do
      // bolsão vão de BORDA a borda do retângulo pelo CENTRO da fresa — aqui
      // a ponta redonda comeria meia-fresa (3mm) ALÉM da margem em cada
      // ponta. Recua meia-fresa nas pontas: o rasgo termina exatamente na
      // margem (com o raio de 3mm da fresa nos cantos, que o perfil cobre).
      rectToSlots(r, m.C, m.L).forEach(function (sl) {
        const meia = sl.width / 2;
        if (sl.y0 === sl.y1) { sl.x0 += meia; sl.x1 -= meia; }
        else { sl.y0 += meia; sl.y1 -= meia; }
        out.push(Object.assign(sl, { face: r.face, led: true }));
      });
    });
    return out;
  }

  // Ranhuras do painel da tampa curva: rasgo CEGO na Face A, 2 passadas da Ø6 por
  // canal, de ponta a ponta na altura, só no trecho da curva.
  function curvaSlots(part) {
    const CC = global.CantoCurvo, f = CC && CC.forma(part);
    if (!f || f.tipo !== 'painel' || !part._curvaMod) return [];
    const t = splitThickness(part.width_mm, part.height_mm, part.depth_mm, part.positioning), m = machineDims(t), out = [];
    const lim = function (v, max) { return Math.min(Math.max(v, 0), max); };
    CC.canais(f, part._curvaMod.W, part._curvaMod.D, t.thickness).forEach(function (u) {
      [-CC.DESLOCA_MM, CC.DESLOCA_MM].forEach(function (dx) {
        const a = localToMachine(t, u + dx, 0), b = localToMachine(t, u + dx, t.faceB);
        out.push({ x0: lim(a.x, m.C), y0: lim(a.y, m.L), x1: lim(b.x, m.C), y1: lim(b.y, m.L), width: CC.FRESA_MM, depth: t.thickness - CC.PELE_MM, passante: false, face: 'A', curva: true });
      });
    });
    return out;
  }

  // Todos os passes de uma peça, prontos pro .ban.
  function slotsDaPeca(part) {
    const curva = curvaSlots(part);
    if (curva.length) return curva;
    // o chanfro NÃO vira SlotL: ele só existe no contorno (<Outline>), que é
    // o que a máquina de fato corta (ver outlineBan)
    const rects = recorteRects(part).filter(function (r) { return !r.chanfro; });
    const led = ledSlotsDaPeca(part);
    const reb = rebaixoPushSlots(part);
    if (!rects.length) return led.concat(reb);
    const m = machineDims(splitThickness(part.width_mm || 0, part.height_mm || 0, part.depth_mm || 0, part.positioning));
    const out = [];
    rects.forEach(function (r) {
      rectToSlots(r, m.C, m.L).forEach(function (s) { out.push(s); });
    });
    return out.concat(led, reb);
  }

  // ---- formatador .ban (MicroDrawBan_XML v3.0) --------------------------
  // Estrutura copiada dos .ban de exemplo da máquina do usuário. Y é
  // NEGATIVO no arquivo (cadastro/geração usam y positivo, negado aqui).
  function holeToXml(hole, C, L, E) {
    const dia = fmt(hole.diameter);
    const depth = Math.min(hole.depth, hole.face === 'face' || hole.face === 'verso' ? E : Math.max(C, L));
    switch (hole.face) {
      case 'face': // HoleV entrando pela face de cima
        return '<HoleV Name="" Face="A" Start="' + fmt(hole.x) + ' -' + fmt(hole.y) + ' -0" End="'
          + fmt(hole.x) + ' -' + fmt(hole.y) + ' -' + fmt(depth) + '" Diameter="' + dia + '" IsCuted="0"/>';
      case 'verso': // PALPITE (sem exemplo real com Face B) — entra por baixo
        return '<HoleV Name="" Face="B" Start="' + fmt(hole.x) + ' -' + fmt(hole.y) + ' -' + fmt(E) + '" End="'
          + fmt(hole.x) + ' -' + fmt(hole.y) + ' -' + fmt(E - depth) + '" Diameter="' + dia + '" IsCuted="0"/>';
      case 'borda_esq': // HoleH na borda x=0 (Face L confirmado nos exemplos)
        return '<HoleH Name="" Face="L" Start="0 -' + fmt(hole.y) + ' -' + fmt(E / 2) + '" End="'
          + fmt(depth) + ' -' + fmt(hole.y) + ' -' + fmt(E / 2) + '" Diameter="' + dia + '" IsCuted="0"/>';
      case 'borda_dir': // HoleH na borda x=Width (Face R confirmado)
        return '<HoleH Name="" Face="R" Start="' + fmt(C) + ' -' + fmt(hole.y) + ' -' + fmt(E / 2) + '" End="'
          + fmt(C - depth) + ' -' + fmt(hole.y) + ' -' + fmt(E / 2) + '" Diameter="' + dia + '" IsCuted="0"/>';
      /* BORDAS DO Y = Face "U" (上面, upper) e "D" (下面, lower) — 2026-10-09.
         Antes era "T"/"B", PALPITE nunca confirmado, e "B" é o código da FACE
         DE BAIXO (背面B, o mesmo do 'verso' acima): a máquina lia o furo de
         borda como furo de face. Matt, LT-26-0015 (base/topo chanfro 45°
         573×573): "os furos horizontais da parte de trás e da frente da
         peça foram pra máquina como furos de face". Mesmo sintoma do
         PC-002278 de 24/09 (ver nota do machineDims). Códigos da spec do
         MicroDraw (cnblogs.com/asuo/p/5225938 — "正面A 背面B 左面L 右面R
         上面U 下面D"; exemplo: D em Y=0, U em Y=Hight, eixo Y pra cima).
         Nos nossos .ban o Y é negado: a borda y=0 do cadastro fica em Y=0,
         que é o Y MAIOR do plano (0 > -Hight) -> U; a borda y=Hight fica em
         Y=-Hight, o Y menor -> D. Coordenadas não mudam, só o código. */
      case 'borda_sup': // HoleH na borda Y=0 do arquivo (o Y maior) -> U
        return '<HoleH Name="" Face="U" Start="' + fmt(hole.x) + ' 0 -' + fmt(E / 2) + '" End="'
          + fmt(hole.x) + ' -' + fmt(depth) + ' -' + fmt(E / 2) + '" Diameter="' + dia + '" IsCuted="0"/>';
      case 'borda_inf': // HoleH na borda Y=-Hight do arquivo (o Y menor) -> D
        return '<HoleH Name="" Face="D" Start="' + fmt(hole.x) + ' -' + fmt(L) + ' -' + fmt(E / 2) + '" End="'
          + fmt(hole.x) + ' -' + fmt(L - depth) + ' -' + fmt(E / 2) + '" Diameter="' + dia + '" IsCuted="0"/>';
      default:
        return '';
    }
  }

  function slotToXml(s) {
    // Face por rasgo (LED em cima = A, embaixo = B); sem ela, a de sempre.
    return '<SlotL Name="" Face="' + (s.face || USINAGEM.face) + '" Start="' + fmt(s.x0) + ' -' + fmt(s.y0)
      + ' -' + fmt(s.depth) + '" End="' + fmt(s.x1) + ' -' + fmt(s.y1) + ' -' + fmt(s.depth)
      + '" Width="' + s.width.toFixed(1) + '" IsCuted="'
      + (s.passante ? USINAGEM.is_cuted_passante : '0') + '"/>';
  }

  // CONTORNO do .ban com o recorte em L descontado (2026-09-24). Matt testou
  // na máquina um .ban da lateral PC-002259 com o <Outline> de 7 pontos
  // (o retângulo menos o L de 114×76) e "funcionou perfeitamente": a máquina
  // corta o <Outline>. Então o recorte de toe/gola vai AQUI, no mesmo
  // arquivo dos furos — nem SlotL (não cortava) nem corte.xml separado.
  // Mesmo polígono de contornoComRecortes, só que no sentido e ponto de
  // partida do .ban testado: (114,609) (876,609) (876,0) (0,0) (0,533)
  // (114,533) e fecha — Y negado na escrita, como todo o resto do .ban.
  function outlineBan(C, L, rects) {
    const ciclo = contornoComRecortes(C, L, rects || []).slice().reverse();
    // começa no ponto de y = L com menor x (no retângulo puro é o (0,L) de sempre)
    let ini = 0;
    ciclo.forEach(function (p, i) {
      const q = ciclo[ini];
      if (Math.abs(p[1] - L) < 0.01 && (Math.abs(q[1] - L) >= 0.01 || p[0] < q[0])) ini = i;
    });
    const pts = ciclo.slice(ini).concat(ciclo.slice(0, ini));
    pts.push(pts[0]);
    return pts;
  }

  // SOBRECORTE DO CONTORNO (2026-10-21). Matt, peças chanfradas do aéreo de
  // canto 45° e prateleiras com recorte em curva: "precisam ir com a fresa até
  // o final da peça, porque estão ficando com dente da fresa". A máquina usa o
  // Thickness do <Plane> como profundidade do corte do <Outline> — com a
  // espessura exata (19,5) a fresa para rente ao fundo e deixa o dente. Peça
  // com contorno recortado (chanfro, L do rodapé/gola, C no meio da borda) sai
  // com Thickness = espessura + este valor (19,5 -> 20, o que ele validou em
  // 21/10). Peça retangular não muda. Os furos continuam calculados na
  // espessura REAL (Z do HoleH = E/2 etc.) — só o número do Plane muda.
  // A peça tem que estar sobre a base de sacrifício (a fresa passa do fundo).
  const SOBRECORTE_CONTORNO_MM = 0.5;
  // LIMITE DA FURADEIRA (2026-12-31, PC-007321/L0055): CAM Parameter
  // MaxDepthForMain = 20. Chapa de 20 + 0,5 = 20,5 e a máquina recusava a peça
  // ("Depth for milling is error"). Chapa até 20 nunca passa de 20 no Plane;
  // a mais grossa fica como estava (limitar deixaria o corte pela metade).
  const FRESA_MAX_MM = 20;

  function buildBanXml(name, C, L, E, holes, slots, recortes) {
    const temContorno = !!(recortes && recortes.length);
    const sobre = E + SOBRECORTE_CONTORNO_MM;
    const espessuraPlano = !temContorno ? E : (E <= FRESA_MAX_MM ? Math.min(sobre, FRESA_MAX_MM) : sobre);
    const now = new Date();
    const pad = function (n) { return String(n).padStart(2, '0'); };
    const time = now.getFullYear() + '/' + pad(now.getMonth() + 1) + '/' + pad(now.getDate())
      + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
    const lines = [];
    lines.push('<MicroDrawBan_XML Version="3.0" Time="' + time + '" Source="" SourceType="BAN">');
    lines.push('<Plane Name="' + esc(name) + '" Code="' + esc(name) + '" Material="" PlaneNo=" " Width="'
      + C.toFixed(1) + '" Hight="' + L.toFixed(1) + '" Thickness="' + fmt(espessuraPlano)
      + '" Grain="DIR_NONE" EdgeFBLR="0 ,0 ,0 ,0" PlaneSize="1" MachineBase="-1">');
    lines.push('<Outline>');
    outlineBan(C, L, recortes).forEach(function (p) {
      const x = p[0] === 0 ? '0' : p[0].toFixed(1);
      const y = p[1] === 0 ? '0' : '-' + p[1].toFixed(1);
      lines.push('<Point Value="' + x + ' ' + y + ' 0"/>');
    });
    lines.push('</Outline>');
    holes.forEach(function (h) {
      const xml = holeToXml(h, C, L, E);
      if (xml) lines.push(xml);
    });
    // usinagem depois dos furos, dentro do mesmo <Plane> — é onde os SlotL
    // aparecem no arquivo de exemplo da máquina.
    (slots || []).forEach(function (s) { lines.push(slotToXml(s)); });
    lines.push('</Plane>');
    lines.push('</MicroDrawBan_XML>');
    return lines.join('\r\n') + '\r\n'; // CRLF, igual aos arquivos da máquina
  }

  // ---- formatador do RECORTE (contorno) — XML "WEIHONG Cabinets" ----------
  //
  // Matt, 2026-09-24 (LT-26-0014, lateral do módulo 2, PC-002259): "a lateral
  // levou o slot pra máquina fazer o recorte do toekick mas não cortou, então
  // gerei um modelo novo que coloquei na máquina e funcionou... só a parte do
  // recorte". O modelo que funcionou NÃO é o .ban: é um XML separado no
  // formato "Cabinets" da Weihong, onde a peça vai com o CONTORNO inteiro
  // como polilinha (Machining Type=3, Face=5) já com o L descontado — a
  // máquina corta o contorno e o canto sai sozinho. Reproduzido aqui
  // byte a byte do arquivo dele (WHPC-002259corte.xml):
  //
  //   <Panel Id="PC-002259" Name="PC-002259" Width="609.00" Length="876.00"
  //          Thickness="18.00" Grain="None" HasSetSort="False" IsAccurate="1">
  //     <EdgeGroup Is4Sides="false"> 4 × <Edge Face="n" Thickness="0"/> </EdgeGroup>
  //     <Machines><Machining ID="0" Type="3" Face="5" X="0.00" Y="0.00" GrooveType="0" IsClosed="false">
  //       <Lines><Line LineID="1" EndX="876.00" EndY="0.00" Angle="0.00"/> ... </Lines>
  //
  // Eixos: Length = X = o COMPRIMENTO da máquina (o mesmo C/Width do .ban),
  // Width = Y = a largura (o mesmo L/Hight do .ban), Y POSITIVO (no .ban é
  // negado). No arquivo dele o L de 114 × 76 ficou em x 0..114 (pé da
  // lateral) e y 533..609 (frente) — exatamente o retângulo que recorteRects
  // devolve pra 'frente-baixo', sem conversão nenhuma.
  //
  // O polígono: anda (0,0) -> (C,0) -> (C,L) -> (0,L) -> (0,0) e, em cada
  // canto que tem recorte, troca a quina pelos 3 pontos do L. Os furos
  // continuam no .ban; o SlotL saiu do .ban (era o que não cortava).
  function contornoComRecortes(C, L, rects) {
    const eps = 0.05;
    const noCanto = function (cx, cy) {
      return (rects || []).find(function (r) {
        if (r.meio) return false;
        return (cx === 0 ? r.x0 <= eps : r.x1 >= C - eps) && (cy === 0 ? r.y0 <= eps : r.y1 >= L - eps);
      }) || null;
    };
    // Chanfro (r.chanfro, aéreo de canto 45°): a quina vira UMA diagonal —
    // são os mesmos dois pontos das pontas do L, sem o ponto do meio.
    // C no meio de uma aresta (r.meio): toca UMA borda só. Entra entre os
    // dois cantos daquela aresta, na ordem em que o contorno anda por ela.
    const meios = (rects || []).filter(function (m) { return m && m.meio && !m.chanfro; });
    const naAresta = function (qual) {
      const lista = meios.filter(function (m) {
        if (qual === 'y0') return m.y0 <= eps && m.y1 < L - eps;
        if (qual === 'xC') return m.x1 >= C - eps && m.x0 > eps;
        if (qual === 'yL') return m.y1 >= L - eps && m.y0 > eps;
        return m.x0 <= eps && m.x1 < C - eps; // 'x0'
      });
      const out = [];
      if (qual === 'y0') lista.sort(function (a, b) { return a.x0 - b.x0; }).forEach(function (m) { out.push([m.x0, 0], [m.x0, m.y1], [m.x1, m.y1], [m.x1, 0]); });
      if (qual === 'xC') lista.sort(function (a, b) { return a.y0 - b.y0; }).forEach(function (m) { out.push([C, m.y0], [m.x0, m.y0], [m.x0, m.y1], [C, m.y1]); });
      if (qual === 'yL') lista.sort(function (a, b) { return b.x1 - a.x1; }).forEach(function (m) { out.push([m.x1, L], [m.x1, m.y0], [m.x0, m.y0], [m.x0, L]); });
      if (qual === 'x0') lista.sort(function (a, b) { return b.y1 - a.y1; }).forEach(function (m) { out.push([0, m.y1], [m.x1, m.y1], [m.x1, m.y0], [0, m.y0]); });
      return out;
    };
    const pts = [];
    // quina: reta (chanfro 45°) ou redonda (r.arco, 1 ponto a cada 1,5°). K = o canto vivo.
    const quina = function (r, P, Q, K) {
      if (!r.arco) { pts.push(P, Q); return; }
      const c = [P[0] + Q[0] - K[0], P[1] + Q[1] - K[1]];
      for (let g = 0; g <= 60; g++) {
        const k = g * Math.PI / 120;
        pts.push([c[0] + (P[0] - c[0]) * Math.cos(k) + (Q[0] - c[0]) * Math.sin(k), c[1] + (P[1] - c[1]) * Math.cos(k) + (Q[1] - c[1]) * Math.sin(k)]);
      }
    };
    let r;
    r = noCanto(0, 0);   if (r) { if (r.chanfro) quina(r, [0, r.y1], [r.x1, 0], [0, 0]); else pts.push([0, r.y1], [r.x1, r.y1], [r.x1, 0]); } else pts.push([0, 0]);
    naAresta('y0').forEach(function (p) { pts.push(p); });
    r = noCanto(C, 0);   if (r) { if (r.chanfro) quina(r, [r.x0, 0], [C, r.y1], [C, 0]); else pts.push([r.x0, 0], [r.x0, r.y1], [C, r.y1]); } else pts.push([C, 0]);
    naAresta('xC').forEach(function (p) { pts.push(p); });
    r = noCanto(C, L);   if (r) { if (r.chanfro) quina(r, [C, r.y0], [r.x0, L], [C, L]); else pts.push([C, r.y0], [r.x0, r.y0], [r.x0, L]); } else pts.push([C, L]);
    naAresta('yL').forEach(function (p) { pts.push(p); });
    r = noCanto(0, L);   if (r) { if (r.chanfro) quina(r, [r.x1, L], [0, r.y0], [0, L]); else pts.push([r.x1, L], [r.x1, r.y0], [0, r.y0]); } else pts.push([0, L]);
    naAresta('x0').forEach(function (p) { pts.push(p); });
    return pts;
  }
  function buildCorteXml(name, C, L, E, rects) {
    const f2 = function (n) { return (Math.round(n * 100) / 100).toFixed(2); };
    const pts = contornoComRecortes(C, L, rects);
    const lines = [];
    lines.push('<?xml version="1.0" encoding="utf-8"?>');
    lines.push('<Root Name="WEIHONG" ContentType="Cabinets">');
    lines.push('  <Cabinets>');
    lines.push('    <Cabinet>');
    lines.push('      <Panels>');
    lines.push('        <Panel Id="' + esc(name) + '" Name="' + esc(name) + '" Width="' + f2(L) + '" Length="' + f2(C)
      + '" Thickness="' + f2(E) + '" Grain="None" HasSetSort="False" IsAccurate="1">');
    lines.push('          <EdgeGroup Is4Sides="false">');
    for (let i = 1; i <= 4; i++) lines.push('            <Edge Face="' + i + '" Thickness="0" />');
    lines.push('          </EdgeGroup>');
    lines.push('          <Machines>');
    const p0 = pts[0];
    lines.push('            <Machining ID="0" Type="3" Face="5" X="' + f2(p0[0]) + '" Y="' + f2(p0[1]) + '" GrooveType="0" IsClosed="false">');
    lines.push('              <Lines>');
    const seq = pts.slice(1).concat([p0]); // fecha no ponto de partida
    seq.forEach(function (pt, i) {
      lines.push('                <Line LineID="' + (i + 1) + '" EndX="' + f2(pt[0]) + '" EndY="' + f2(pt[1]) + '" Angle="0.00" />');
    });
    lines.push('              </Lines>');
    lines.push('            </Machining>');
    lines.push('          </Machines>');
    lines.push('          <MachineSorts />');
    lines.push('        </Panel>');
    lines.push('      </Panels>');
    lines.push('    </Cabinet>');
    lines.push('  </Cabinets>');
    lines.push('</Root>');
    return lines.join('\r\n'); // CRLF, sem quebra no fim — igual ao arquivo dele
  }

  // ---- entrada principal -------------------------------------------------
  // items: [{ moduleName, parts, W, H, D, quantity }] — um por order_item,
  //        parts já resolvidos (resolvePiecesForViewer) e quantity = qty do
  //        item no carrinho (multiplica todas as peças de dentro).
  // config: { drillingsByComponent: {component_id: [rows]},
  //           settings: {row de drilling_settings} }
  //        (config.touchHoles, do padrão global antigo, é IGNORADO —
  //        migration 043 trocou o toque global pela propagação por
  //        componente.)
  // Coleta e DEDUPLICA as peças furadas (sem formatar em XML) — usada pelo
  // generateOrderFiles (export .ban) e pela visualização de furação do admin
  // (Teste de cálculo do módulo), pra desenho e arquivo nunca divergirem.
  // A lateral direita (espelhada) gera assinatura própria — nunca agrupa com
  // a esquerda.
  // Devolve [{ module_name, reference, comprimento_mm, largura_mm,
  //            espessura_mm, holes: [{face,x,y,diameter,depth}], quantity }].
  function collectOrderPieces(items, config) {
    const fileMap = new Map(); // assinatura -> registro agregado

    (items || []).forEach(function (item) {
      const store = new Map(); // part -> [holes]
      collectAssembly(store, item.parts, item.W, item.H, item.D, config);

      // TODAS as peças-folha de fabricação entram (peça sem furo nenhum
      // NÃO gera arquivo — máquina não precisa de .ban vazio)
      const walk = function (parts) {
        (parts || []).forEach(function (part) {
          if (part.is_module) { walk(part.child_pieces); return; }
          let holes = store.get(part) || [];
          if (part.origin === 'comprado') return; // ferragem comprada não fura
          const slots = slotsDaPeca(part);
          // COR E SENTIDO DO VEIO — só pro DESENHO (visualizador de furação do
          // lote). O .ban não leva cor nenhuma; isto viaja no registro e o
          // formatador ignora.
          //
          // O eixo do veio no plano da máquina sai de graça da convenção do
          // formato: X é SEMPRE a maior das duas faces (machineDims escolhe
          // C = max(faceA, faceB)), e "comprimento" é justamente a maior. Logo
          // veio no comprimento = veio no X, largura = Y. Não precisa olhar o
          // flip — ele já foi resolvido ao escolher C.
          // swatch_hex pode estar VAZIO numa cor de textura (a foto da chapa
          // é o que representa ela; o hex é só o quadradinho da interface e
          // nem sempre foi preenchido). Sem ele a peça saía branca e parecia
          // que a cor não tinha chegado — mesmo com o nome certo na tela.
          // Aqui isso vira um bege de madeira neutro, e `cor_sem_swatch`
          // avisa a interface pra dizer POR QUE a cor não é a de verdade.
          // A COR DE VERDADE PODE ESTAR NA TEXTURA. Cor de madeira é
          // cadastrada com foto da chapa, e o swatch_hex fica no '#cccccc'
          // que o formulário preenche sozinho — foi o caso do Honey Carini:
          // a peça era pintada de cinza claro a 30% sobre branco, ou seja,
          // de nada. Quando existe textura, ela é o fundo; o hex vira só
          // reserva. '#cccccc' é tratado como "não escolhido" de propósito.
          const swatchBruto = (part.color && part.color.swatch_hex) || null;
          const swatch = (swatchBruto && swatchBruto.toLowerCase() !== '#cccccc') ? swatchBruto : null;
          const textura = (part.color && part.color.texture_url) || null;
          const corPeca = swatch || (part.color ? '#d7c4a3' : null);
          const semSwatch = !!(part.color && !swatch && !textura);
          // VEIO EFETIVO = veio da COR **ou** veio exigido pela peça.
          //
          // É a regra da migration 083, e errei ela na 1ª versão: lia só o
          // `veio` do componente e ignorava o `has_grain` da cor. Na linha
          // flatbord o componente é sempre 'livre' (a chapa crua não exige
          // orientação nenhuma), então marcar "tem veio" no Honey não mudava
          // nada na tela — foi o que o Matt viu. Quem sabe se o material TEM
          // veio é a cor; o componente só diz se aquela peça precisa de um
          // sentido ESPECÍFICO.
          //
          // Direção: a 083 trava "comprimento sempre no sentido do veio", e no
          // plano da máquina o X é sempre a maior face (machineDims escolhe
          // C = max). Logo veio da cor = veio no X. Só um componente pedindo
          // 'largura' explicitamente sai do X.
          const veioPeca = part.grain_dir || part.veio || 'livre';
          const corTemVeio = !!(part.color && part.color.has_grain);
          const veioEixo = veioPeca === 'largura' ? 'y'
            : ((veioPeca === 'comprimento' || corTemVeio) ? 'x' : null);
          // Peça sem furo NEM usinagem não gera arquivo (máquina não precisa
          // de .ban vazio). Com recorte e sem furo, GERA: o entalhe do toe 4½
          // é trabalho de máquina igual — antes desta linha a condição era só
          // `!holes.length` e a peça saía de fora.
          // Chanfro 45° (2026-09-29): a prateleira do canto pode não ter
          // furo nenhum (o suporte dela é furado na LATERAL) e mesmo assim
          // precisa do .ban — é nele que vai o contorno com a diagonal.
          const rects = recorteRects(part);
          if (!holes.length && !slots.length && !rects.length) return;
          const t = splitThickness(part.width_mm, part.height_mm, part.depth_mm, part.positioning);
          const m = machineDims(t);
          // BORDA DE CIMA/BAIXO -> GIRA PRA VIRAR ESQ/DIR (2026-09-24, PC-002263
          // fundo de gaveta: "furo que está na face e deve ser [de borda]").
          // Os códigos de face "T"/"B" do HoleH pra borda_sup/borda_inf nunca
          // foram confirmados na máquina (holeToXml) — e "B" é o código que a
          // máquina usa pra FACE DE TRÁS, então furo de borda de baixo virava
          // furo de face. Só L (x=0) e R (x=Width) são confirmados. Quando TODOS
          // os furos de borda da peça estão em cima/baixo, gira a peça 90° no
          // arquivo (mesma rotação rígida do flip de machineDims) e eles caem
          // em L/R. Peça que precisa das duas duplas de borda (ou tem
          // recorte) fica como está até termos os códigos certos.
          if (!m.flip && !slots.length && !rects.length && t.faceA <= FURADEIRA_LADO_MAX_MM
              && holes.some(function (h) { return h.face === 'borda_sup' || h.face === 'borda_inf'; })
              && !holes.some(function (h) { return h.face === 'borda_esq' || h.face === 'borda_dir'; })) {
            const trocaFace = { borda_sup: 'borda_dir', borda_inf: 'borda_esq' };
            holes = holes.map(function (h) {
              return Object.assign({}, h, { x: t.faceB - h.y, y: h.x, face: trocaFace[h.face] || h.face });
            });
            m.flip = true; m.C = mmCorte(t.faceB); m.L = mmCorte(t.faceA);
          }
          // ordena furos (face primeiro, depois posição) pra assinatura ser
          // estável entre instâncias idênticas
          const sorted = holes.slice().sort(function (a, b) {
            return (a.face > b.face ? 1 : a.face < b.face ? -1 : 0) || (a.x - b.x) || (a.y - b.y) || (a.diameter - b.diameter);
          });
          const signature = [item.moduleName, part.reference, m.C.toFixed(1), m.L.toFixed(1), m.E.toFixed(1),
            JSON.stringify(sorted.map(function (h) { return [h.face, Math.round(h.x * 10), Math.round(h.y * 10), h.diameter, Math.round(h.depth * 10)]; })),
            // a usinagem entra na assinatura: duas peças com a MESMA furação e
            // recortes diferentes (lateral de toe 4½ x lateral lisa) não podem
            // colapsar no mesmo arquivo.
            JSON.stringify(slots.map(function (sl) { return [Math.round(sl.x0 * 10), Math.round(sl.y0 * 10), Math.round(sl.x1 * 10), Math.round(sl.y1 * 10), sl.width, Math.round(sl.depth * 10), sl.passante ? 1 : 0, sl.face || '']; })),
            // o contorno também: chapa chanfrada (aéreo 45°) e chapa reta de
            // mesma medida/furação são arquivos diferentes na máquina
            JSON.stringify(rects.map(function (r) { return [Math.round(r.x0 * 10), Math.round(r.y0 * 10), Math.round(r.x1 * 10), Math.round(r.y1 * 10), r.chanfro ? 1 : 0]; }))
          ].join('|');
          if (!fileMap.has(signature)) {
            fileMap.set(signature, {
              module_name: item.moduleName,
              reference: part.reference || 'peca',
              comprimento_mm: m.C, largura_mm: m.L, espessura_mm: m.E,
              holes: sorted, slots: slots, recortes: rects, quantity: 0,
              // Só os rasgos do LED vão como <SlotL> pro .ban (os do L do
              // toe/gola saíram pro <Outline>, ver outlineBan); `slots`
              // inteiro continua indo pro DESENHO (screens-furacao).
              ledSlots: slots.filter(function (sl) { return sl.led || sl.curva; }),   // + ranhuras da tampa curva (28/12)
              // cor NÃO entra na assinatura de propósito: a furação de duas
              // peças iguais em cores diferentes é a MESMA, e separar os
              // arquivos por cor faria a máquina furar duas vezes o que é um
              // programa só. Quando isso acontece, cor_mista avisa o desenho
              // pra não mentir mostrando uma cor que vale só pra parte delas.
              cor: corPeca, cor_nome: (part.color && part.color.name) || null,
              cor_mista: false, cor_sem_swatch: semSwatch, textura: textura,
              veio: veioPeca, cor_tem_veio: corTemVeio, veio_eixo: veioEixo
            });
          }
          const reg = fileMap.get(signature);
          reg.quantity += (item.quantity || 1);
          // números dos módulos (MOD 016...) que caíram neste arquivo — o
          // filtro por módulo da tela de furação (2026-10-09). Só tela: o
          // .ban não muda.
          if (item.moduleNumber) {
            if (!reg.module_numbers) reg.module_numbers = [];
            if (reg.module_numbers.indexOf(item.moduleNumber) < 0) reg.module_numbers.push(item.moduleNumber);
          }
          if (corPeca && reg.cor && corPeca !== reg.cor) reg.cor_mista = true;
          if (!reg.cor && corPeca) reg.cor = corPeca;
        });
      };
      walk(item.parts);
    });

    return Array.from(fileMap.values());
  }

  function generateOrderFiles(items, config) {
    const sanitize = function (s) {
      return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'peca';
    };

    let seq = 0;
    return collectOrderPieces(items, config).map(function (rec) {
      seq += 1;
      const base = String(seq).padStart(3, '0') + '_' + sanitize(rec.reference) + '_'
        + Math.round(rec.comprimento_mm) + 'x' + Math.round(rec.largura_mm) + 'x' + Math.round(rec.espessura_mm);
      // Mesma receita do lote (erp/js/furacao-lote.js, testada na máquina em
      // 24/09): recorte em L e chanfro 45° vão no <Outline> do próprio .ban,
      // sem SlotL (não cortava). Até 2026-09-29 este caminho mandava o SlotL e
      // o contorno retangular — divergia do lote.
      return {
        filename: base + '.ban',
        content: buildBanXml(base, rec.comprimento_mm, rec.largura_mm, rec.espessura_mm, rec.holes, rec.ledSlots || [], rec.recortes),
        quantity: rec.quantity,
        reference: rec.reference,
        module_name: rec.module_name,
        comprimento_mm: rec.comprimento_mm,
        largura_mm: rec.largura_mm,
        espessura_mm: rec.espessura_mm,
        holes_count: rec.holes.length,
        slots_count: (rec.slots || []).length
      };
    });
  }

  // ==========================================================================
  // FURO NO ESPAÇO DO MÓDULO — pra desenhar a FERRAGEM no 3D (2026-10-15,
  // Matt: "conseguimos colocar os pinos minifix, tambores e cavilhas,
  // corrediças, dobradiças e calços, tudo que envolve ferragem, suportes de
  // shelf fixos e reguláveis, no desenho 3D?").
  // Roda o MESMO collectAssembly do .ban (o que está no arquivo da máquina é
  // o que aparece no desenho) e desfaz o caminho de emitLocalHole: furo da
  // máquina (x,y,face) -> plano local (u,v) -> caixa da peça no módulo.
  // Devolve [{ x,y,z (mm, canto chão-fundo-esquerda do módulo, pé incluído —
  // mesmo referencial de buildBoxes), nx,ny,nz (normal pra FORA da peça, na
  // boca do furo), diameter, depth, tipo, borda (bool), peca }].
  // Peça sem caixa reconstituível (frente com papel 'front', peça girada fora
  // de 90°) fica de fora — melhor faltar um parafuso no desenho do que
  // desenhar no lugar errado.
  const BORDA_LOCAL_FLIP = { borda_sup: 'u0', borda_inf: 'u1', borda_dir: 'v0', borda_esq: 'v1' };
  // Só marca as alturas desviadas das dobradiças (part._hingeVs) em toda a árvore do módulo, sem
  // gerar furo nenhum — pro desenho 3D da dobradiça (viewer3d placeDoorHinges) bater com o .ban (08/12).
  function marcaDesvioDobradicas(parts, W, H, D, settings) {
    const s = Object.assign({ hinge_enabled: true }, settings || {});
    const marca = function (lista, w, h, d, ctx) {
      if (!lista || !lista.length) return;
      const built = buildBoxes(lista, w, h, d);
      const todasLocal = built.boxes.concat(boxesAninhadas(lista, w, h, d));
      const raiz = ctx || { origem: { x: 0, y: 0, z: 0 }, todas: todasLocal };
      const legH = legHeightMm(lista);
      collectHingePlates(new Map(), lista, raiz.todas, s, { x: raiz.origem.x, y: raiz.origem.y + legH, z: raiz.origem.z });
      const caixas = caixasDasPecasModulo(lista, w, h, d);
      lista.forEach(function (part) {
        if (!part || !part.is_module || !part.child_pieces || !part.child_pieces.length) return;
        const box = caixas.get(part);
        marca(part.child_pieces, part.width_mm, part.height_mm, part.depth_mm,
          box ? { origem: { x: raiz.origem.x + box.x0, y: raiz.origem.y + box.y0, z: raiz.origem.z + box.z0 }, todas: raiz.todas } : null);
      });
    };
    try { marcaFrentePorta(parts); marca(parts, W, H, D, null); } catch (e) { /* desenho segue com a posição padrão */ }
  }

  function holesNoModulo(parts, W, H, D, config) {
    const store = new Map();
    (function limpa(l) { (l || []).forEach(function (p) { if (p) { delete p._furoOutroLado; limpa(p.child_pieces); } }); })(parts);
    try { collectAssembly(store, parts, W, H, D, config || {}); } catch (e) { return []; }
    const abs = new Map();
    try {
      buildBoxes(parts, W, H, D).boxes.forEach(function (b) { abs.set(b.part, b); });
      boxesAninhadas(parts, W, H, D).forEach(function (b) { if (!abs.has(b.part)) abs.set(b.part, b); });
    } catch (e) { return []; }
    const out = [];
    store.forEach(function (holes, part) {
      const b = abs.get(part);
      if (!b || !b.t) return;
      const t = b.t;
      const mirror = b.mirrorAxis || (b.role === 'right' ? 'v' : null);
      const porta = !!hingeSideOf(part);
      (holes || []).forEach(function (h) {
        const l = machineToLocal(t, h.x, h.y);
        let u = l.u, v = l.v;
        if (h._eu) u = t.faceA - u;   // desfaz a inversão de quiralidade (emitLocalHole)
        if (mirror === 'v') v = t.faceB - v;
        else if (mirror === 'u') u = t.faceA - u;
        const P = { x: 0, y: 0, z: 0 }, N = { x: 0, y: 0, z: 0 };
        P[b.uAxis] = b[b.uAxis + '0'] + u;
        P[b.vAxis] = b[b.vAxis + '0'] + v;
        const t0 = b[b.tAxis + '0'], sT = b['s' + b.tAxis];
        const ehBorda = /^borda_/.test(h.face || '');
        if (!ehBorda) {
          let positivo = (h.face === 'face') !== !!mirror;
          if (part._furoOutroLado && (h.tipo === 'proprio_face' || h.tipo === 'proprio_face_tambor')) positivo = !positivo;
          // copo/marcação de dobradiça: sempre na face de DENTRO da porta
          // (15/10, 2ª: vale também pra peça de porta de MODELO — montante da
          // Shaker/vidro não carrega hinge_side, quem carrega é o módulo.
          // Peça com espessura em Z = frente: o copo é sempre na face de trás.)
          if ((h.tipo === 'copo_dobradica' || h.tipo === 'marcacao_dobradica') && b.tAxis === 'z') positivo = false;
          // COPOS Ø16 DA PRATELEIRA (conector do suporte) ficam na face de
          // BAIXO (Matt, 15/10: "a ferragem fica na parte de baixo da
          // prateleira"). O .ban continua furando pela Face A — o padrão dos
          // 4 copos é simétrico, então furar com a prateleira de barriga pra
          // cima dá a mesma peça (e a Face B nunca foi confirmada na máquina).
          if (part.drill_shelf_support && b.tAxis === 'y' && Math.abs((Number(h.diameter) || 0) - COPO_PRATELEIRA.diameter) < 0.6) positivo = false;
          P[b.tAxis] = t0 + (positivo ? sT : 0);
          N[b.tAxis] = positivo ? 1 : -1;
        } else {
          const m = machineDims(t);
          let e = m.flip ? BORDA_LOCAL_FLIP[h.face] : REAL_EDGE_OF_FACE[h.face];
          if (h._eu && e) e = e === 'u0' ? 'u1' : (e === 'u1' ? 'u0' : e);
          if (mirror === 'u' && e) e = e === 'u0' ? 'u1' : (e === 'u1' ? 'u0' : e);
          if (mirror === 'v' && e) e = e === 'v0' ? 'v1' : (e === 'v1' ? 'v0' : e);
          P[b.tAxis] = t0 + sT / 2;
          if (e === 'u0') { P[b.uAxis] = b[b.uAxis + '0']; N[b.uAxis] = -1; }
          else if (e === 'u1') { P[b.uAxis] = b[b.uAxis + '0'] + t.faceA; N[b.uAxis] = 1; }
          else if (e === 'v0') { P[b.vAxis] = b[b.vAxis + '0']; N[b.vAxis] = -1; }
          else if (e === 'v1') { P[b.vAxis] = b[b.vAxis + '0'] + t.faceB; N[b.vAxis] = 1; }
          else return;
        }
        // furo da PRÓPRIA peça inclinada: no 3D ele gira junto com ela
        if (b._tilt) {
          const g = giraTilt(b, P.y, P.z); P.y = g.y; P.z = g.z;
          const a = b._tilt.deg * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
          const ny = N.y * c - N.z * sn, nz = N.y * sn + N.z * c; N.y = ny; N.z = nz;
        }
        out.push({
          x: P.x, y: P.y, z: P.z, nx: N.x, ny: N.y, nz: N.z,
          diameter: Number(h.diameter) || 0, depth: Number(h.depth) || 0,
          tipo: h.tipo || null, borda: ehBorda, extra: h.extra || null,
          peca: part.reference || null,
          // caixa da peça dona do furo (mm, mesmo referencial) — o passo a passo
          // de montagem (portal-40) usa pra saber em qual chapa cada ferragem vai
          cx: [b.x0, b.y0, b.z0, b.sx, b.sy, b.sz].map(function (v) { return Math.round(v * 10) / 10; }).join(','),
          // prateleira regulável apoiada logo acima deste furo? (pino desenhado)
          _part: part
        });
      });
    });
    // LINHA DA REGULÁVEL: pino só onde a prateleira pousa (base = furo + 3,
    // ver layout-engine FUROS_PRATELEIRA.apoio); o resto fica furo vazio.
    const regs = [];
    abs.forEach(function (b, p) { if (p && p.prateleira_regulavel && b.tAxis === 'y') regs.push(b); });
    out.forEach(function (o) {
      if (o.tipo !== 'linha_prateleira') return;
      o.comPino = regs.some(function (r) {
        const dy = r.y0 - o.y;
        if (dy < 0.5 || dy > 8) return false;
        if (o.z < r.z0 - 1 || o.z > r.z0 + r.sz + 1) return false;
        return Math.abs(o.x - r.x0) <= 8 || Math.abs(o.x - (r.x0 + r.sx)) <= 8;
      });
      delete o._part;
    });
    out.forEach(function (o) { delete o._part; });
    return out;
  }

  // ==========================================================================
  // CANAL DO LED x FERRAGEM (2026-10-15, Matt: "quando inserir os LEDs,
  // avisar quando ele pega em cima de alguma furação, por exemplo no
  // minifix... pode acontecer em outro hardware também, como um calço de
  // corrediça... dar um aviso quando for colocar o LED").
  // Tudo em caixas alinhadas no referencial do módulo (mm, o mesmo de
  // holesNoModulo/buildBoxes):
  //   canal = caixa da peça + Pricing.ledLayout(...).ranges (já inclui a
  //           profundidade do lado A/B)
  //   furo  = da boca, entrando pela normal até a profundidade, ± raio
  //   placa da corrediça = na face da lateral, comprimento do trilho ×
  //           (−31,5 … +45 mm) da base da gaveta (mesmo perfil do 3D)
  // ==========================================================================
  function caixasAbsolutas(parts, W, H, D) {
    const abs = new Map();
    try {
      buildBoxes(parts, W, H, D).boxes.forEach(function (b) { abs.set(b.part, b); });
      boxesAninhadas(parts, W, H, D).forEach(function (b) { if (!abs.has(b.part)) abs.set(b.part, b); });
    } catch (e) { /* sem caixas */ }
    return abs;
  }
  // [{ piece_id, peca, aabb:{x0,x1,y0,y1,z0,z1}, linha }] de todo LED do módulo
  function ledVolumesNoModulo(parts, W, H, D) {
    const out = [];
    if (typeof Pricing === 'undefined' || !Pricing.ledLista || !Pricing.ledLayoutDaPeca) return out;
    caixasAbsolutas(parts, W, H, D).forEach(function (b, part) {
      if (!part) return;
      const reb = rebaixoPush(part);   // gaveta de toque: a faixa rebaixada aparece na vista Ferragens
      const ar = reb && ledAabbNaCaixa(part, b, reb);
      if (ar) out.push({ piece_id: part.piece_id, peca: part.reference || null, aabb: ar, linha: 0, push: true });
      if (!part.led) return;
      Pricing.ledLista(part.led).forEach(function (led, i) {
        const a = ledAabbNaCaixa(part, b, led);
        if (a) out.push({ piece_id: part.piece_id, peca: part.reference || null, aabb: a, linha: i });
      });
    });
    return out;
  }
  function ledAabbNaCaixa(part, b, led) {
    const L = Pricing.ledLayoutDaPeca(part, led);
    if (!L || L.erro || !L.ranges) return null;
    const r = L.ranges;
    if (!r.x || !r.y || !r.z) return null;
    return { x0: b.x0 + r.x[0], x1: b.x0 + r.x[1], y0: b.y0 + r.y[0], y1: b.y0 + r.y[1], z0: b.z0 + r.z[0], z1: b.z0 + r.z[1] };
  }
  function aabbDoFuro(h) {
    const r = (h.diameter || 0) / 2, p = h.depth || 0;
    const c = { x: h.x, y: h.y, z: h.z }, n = { x: h.nx, y: h.ny, z: h.nz };
    const o = {};
    ['x', 'y', 'z'].forEach(function (k) {
      if (n[k]) { const fim = c[k] - n[k] * p; o[k + '0'] = Math.min(c[k], fim); o[k + '1'] = Math.max(c[k], fim); }
      else { o[k + '0'] = c[k] - r; o[k + '1'] = c[k] + r; }
    });
    return o;
  }
  function cruza(a, b, folga) {
    const f = folga || 0;
    return a.x0 < b.x1 + f && a.x1 > b.x0 - f && a.y0 < b.y1 + f && a.y1 > b.y0 - f && a.z0 < b.z1 + f && a.z1 > b.z0 - f;
  }
  // Placas de corrediça (uma por trilho) a partir dos furos 'corredica'
  function placasDeCorredica(holes) {
    const grupos = {};
    (holes || []).forEach(function (h) {
      if (h.tipo !== 'corredica' || !h.extra) return;
      const k = [h.peca, Math.round(h.y), h.nx, h.nz, Math.round(h.x)].join('|');
      (grupos[k] = grupos[k] || []).push(h);
    });
    return Object.keys(grupos).map(function (k) {
      const h = grupos[k][0], ex = h.extra;
      const frente = h.z + (ex.distFrente || 0), tras = frente - (ex.railLen || 0);
      const yb = h.y - (ex.altura != null ? ex.altura : 37);
      // 1 mm pra dentro da lateral + 1,5 mm de placa pra fora
      const xa = h.x - h.nx * 1, xb = h.x + h.nx * 1.5;
      return { tipo: 'placa_corredica', peca: h.peca, diameter: 0,
        aabb: { x0: Math.min(xa, xb), x1: Math.max(xa, xb), y0: yb - 10, y1: yb + 45, z0: Math.min(tras, frente), z1: Math.max(tras, frente) } };
    });
  }
  // Conflitos do(s) LED(s) `ledList` na peça `pieceId` — holes = holesNoModulo
  // já calculado (não depende do LED; quem chama guarda em cache).
  function conflitosLed(parts, W, H, D, holes, pieceId, ledList) {
    const out = [];
    const abs = caixasAbsolutas(parts, W, H, D);
    let part = null, box = null;
    abs.forEach(function (b, p) { if (!part && p && String(p.piece_id) === String(pieceId)) { part = p; box = b; } });
    if (!part || !box || typeof Pricing === 'undefined') return out;
    const vistos = {};
    const placas = placasDeCorredica(holes);
    (Pricing.ledLista ? Pricing.ledLista(ledList) : []).forEach(function (led, linha) {
      const canal = ledAabbNaCaixa(part, box, led);
      if (!canal) return;
      (holes || []).forEach(function (h) {
        if (h.tipo === 'marcacao_dobradica') return;
        if (!cruza(canal, aabbDoFuro(h), 0.5)) return;
        const k = linha + '|' + h.tipo + '|' + Math.round(h.diameter) + '|' + h.peca;
        if (vistos[k]) { vistos[k].n += 1; return; }
        vistos[k] = { linha: linha, tipo: h.tipo, diameter: h.diameter, borda: h.borda, peca: h.peca, n: 1 };
        out.push(vistos[k]);
      });
      placas.forEach(function (pl) {
        if (!cruza(canal, pl.aabb, 0.5)) return;
        const k = linha + '|placa|' + pl.peca;
        if (vistos[k]) return;
        vistos[k] = { linha: linha, tipo: 'placa_corredica', diameter: 0, peca: pl.peca, n: 1 };
        out.push(vistos[k]);
      });
    });
    return out;
  }

  global.Drilling = {
    generateOrderFiles: generateOrderFiles,
    collectOrderPieces: collectOrderPieces,
    buildBanXml: buildBanXml,
    buildCorteXml: buildCorteXml,
    // expostos pra teste/diagnóstico (e pra prévia 2D do admin usar a MESMA
    // correção de sentido do gerador — resolveDrillingHoleXY)
    // ======================================================================
    // CONTAGEM REAL DE FUROS POR PEÇA (2026-08-15)
    // ======================================================================
    // Devolve { [piece_id]: nº de furos } — o número que a peça DE FATO
    // recebe, incluindo os propagados (contra-furo de cavilha/minifix) e os
    // de dobradiça/corrediça/suporte de prateleira.
    //
    // Por que existe: o custo de furação usava `furos_equivalentes`, um número
    // digitado à mão no cadastro, com a convenção "quem define a junta paga
    // pelos dois lados". Funciona, mas desatualiza sozinho: mudou o programa,
    // o número fica velho — e a LATERAL, que só recebe contra-furo, aparecia
    // pagando zero de variável (foi o que o Matt viu).
    //
    // Aqui o número sai do MESMO gerador que produz o .ban. Se o furo existe
    // no arquivo da máquina, ele é cobrado; se não existe, não é. Não há como
    // divergir, e não há nada pra manter.
    //
    // Reaproveita collectAssembly inteiro de propósito — inclusive
    // buildBoxes, que é a parte cara. Quem chama deve guardar o resultado
    // enquanto as medidas não mudarem (ver o cache em portal.js).
    countHolesByPiece: function (parts, W, H, D, config) {
      const out = {};
      // SEMEIA 0 PRA TODA PEÇA ANTES DE CONTAR (2026-08-19). `store` (abaixo)
      // só ganha uma entrada quando addHole/emitLocalHole roda pelo menos uma
      // vez — uma peça com furação REAL zero (ex: fundo sem furo, peça que só
      // recebe contra-furo em outro módulo) nunca aparecia em `store`, então
      // `out[chave]` nunca era criado. `processLaborFor` (pricing.js) lê
      // "chave ausente" como "sem contagem, cai no furos_equivalentes do
      // cadastro" — o MESMO sinal de "não roda contagem nenhuma". Resultado:
      // peça com zero furos reais cobrava o número digitado no cadastro em
      // vez de zero, quebrando bem a garantia do comentário logo abaixo
      // ("CONTAGEM REAL ganha do número digitado quando publicada"). Semear
      // aqui faz "contei e deu zero" virar 0 de verdade, disponível pro
      // lookup, e só a peça de fato NUNCA resolvida (fora de `parts`) continua
      // caindo no fallback.
      //
      // PRECISA DESCER EM child_pieces (2026-08-19, Matt: "quando eu coloco
      // direto a gaveta no ambiente ele calcula certo... ja quando eu insiro
      // ela com construtor de armario ela nao sai certo"). Uma gaveta inserida
      // via agregado `child_module_id` chega aqui como UM item de `parts` com
      // is_module=true e as peças de verdade (BACK, LEFT SIDE, RIGHT SIDE,
      // Stretcher…) dentro de `part.child_pieces` — collectAssembly (abaixo)
      // JÁ recursava nesses child_pieces pra desenhar o furo real, mas este
      // semeio parava no nível de cima e pulava is_module inteiro. Resultado:
      // as peças aninhadas nunca ganhavam `out[chave]=0`, e uma peça aninhada
      // com furação real zero caía no furos_equivalentes do cadastro — o
      // mesmíssimo bug do comentário acima, só que só pra peça vinda do
      // construtor. Peça inserida direto no ambiente nunca teve esse nível de
      // aninhamento (é ela mesma o topo de `parts`), por isso sempre calculou
      // certo.
      (function semear(lista) {
        (lista || []).forEach(function (part) {
          if (!part) return;
          if (part.is_module) {
            if (part.child_pieces && part.child_pieces.length) semear(part.child_pieces);
            return;
          }
          const chave = part.piece_id || part.id;
          if (chave) out[chave] = 0;
        });
      })(parts);
      const store = new Map();
      try {
        collectAssembly(store, parts, W, H, D, config || {});
      } catch (e) {
        return {};   // furação quebrada não pode derrubar o preço
      }
      store.forEach(function (holes, part) {
        // piece_id é o id da LINHA module_components (o mesmo que o preço usa
        // pra achar a peça). part.id existe como reserva pros caminhos que
        // não passam por resolvePiecesForViewer.
        const chave = part.piece_id || part.id;
        if (!chave) return;
        out[chave] = (out[chave] || 0) + holes.length;
      });
      return out;
    },

    // ======================================================================
    // FUROS DO MÓDULO AGRUPADOS POR ASSINATURA (2026-08-18, migration 119)
    // ======================================================================
    // Devolve [{ tipo, diameter_mm, face_kind, count }] — TODOS os furos do
    // módulo (recursão nos aninhados incluída), agrupados pelo que identifica
    // a ferragem que entra neles.
    //
    // É a matéria-prima do js/hardware.js: as regras de consumo casam contra
    // estas três chaves. Sai do MESMO collectAssembly que escreve o .ban, de
    // propósito — lista de compra e furadeira não podem divergir, porque são
    // a mesma passagem de código. Se o furo existe no arquivo da máquina, a
    // ferragem dele está na caixa; se não existe, não está.
    //
    // face_kind é 'borda' pra qualquer face 'borda_*' e 'face' pro resto
    // (face/verso). A distinção esquerda/direita não interessa a ferragem
    // nenhuma — o que interessa é se a broca entrou pelo topo ou pela face.
    //
    // Mesma advertência de custo do countHolesByPiece: buildBoxes é a parte
    // cara. Quem chama guarda o resultado enquanto as medidas não mudarem.
    holesBySignature: function (parts, W, H, D, config) {
      const store = new Map();
      try {
        collectAssembly(store, parts, W, H, D, config || {});
      } catch (e) {
        return [];   // furação quebrada não pode derrubar o preço
      }
      const acc = {};
      store.forEach(function (holes) {
        holes.forEach(function (h) {
          let tipo = h.tipo || 'desconhecido';
          let faceKind = /^borda_/.test(h.face || '') ? 'borda' : 'face';
          // JUNÇÃO BORDA COM BORDA (2026-11-16, Matt, bases em L do canto 90°:
          // "faltando esse pino... e cavilha nessa parte também"). A regra da
          // ferragem é "só furo de FACE conta", porque numa junta comum a
          // borda é o outro lado do mesmo pino que já contou na face. Quando
          // uma base encosta na BORDA da outra não há furo de face: o
          // contra-furo de borda dessa junção conta como o contra-furo de
          // face que ele substitui (Ø5 = pino, Ø8 = cavilha), uma vez por
          // junta. Os outros furos de borda continuam fora da conta.
          if (tipo === 'contrafuro_borda' && h.extra && h.extra.bordaComBorda) { tipo = 'contrafuro_face'; faceKind = 'face'; }
          // Ø arredondado a 2 casas: o cadastro é numeric(6,2) e comparar
          // float cru com o que veio do banco erra por 0.0000001.
          const d = Math.round((Number(h.diameter) || 0) * 100) / 100;
          const k = tipo + '|' + d + '|' + faceKind;
          if (!acc[k]) acc[k] = { tipo: tipo, diameter_mm: d, face_kind: faceKind, count: 0 };
          acc[k].count += 1;
        });
      });
      return Object.keys(acc).map(function (k) { return acc[k]; });
    },

    // Agrupa as linhas de drilling_pattern_holes por programa, no formato que
    // collectAssembly espera em config.holesByPattern (migration 105).
    // Existe aqui, e não copiado em cada tela, porque são 5 chamadores (admin,
    // teste de cálculo, .ban do pedido, lote, portal) e um deles esquecer o
    // agrupamento significaria peça saindo sem furo na fábrica.
    groupPatternHoles: function (rows) {
      const map = {};
      (rows || []).forEach(function (r) {
        if (!map[r.pattern_id]) map[r.pattern_id] = [];
        map[r.pattern_id].push(r);
      });
      return map;
    },
    // Parâmetros da usinagem (SlotL). Expostos pra dar pra ajustar ferramenta,
    // sobreposição, Face e IsCuted sem editar o arquivo — os dois últimos
    // ainda esperam confirmação na máquina.
    USINAGEM: USINAGEM,
    // Aéreo de canto 45° (2026-09-29): profundidade das laterais que fecham
    // o canto — define onde a diagonal da chapa chanfrada começa.
    CHANFRO45_LATERAL_MM: CHANFRO45_LATERAL_MM,
    holesNoModulo: holesNoModulo,
    ledVolumesNoModulo: ledVolumesNoModulo,
    conflitosLed: conflitosLed,
    _internals: { espelhaNaMaquina, eixoEspessuraDaPeca, emitLocalHole, ledRect, ledSlotsDaPeca, splitThickness, machineDims, localToMachine, machineToLocal, edgeFace, edgeRealUV, resolveDrillingHoleXY, pieceBox, buildBoxes, boxesAninhadas, furosDaPeca, recorteRects, rectToSlots, cornerCutSlots, slotsDaPeca, TIP_ON, contornoComRecortes, outlineBan, chanfroDaPeca, chanfroRect, collectAssembly, hingeVsDesviados }, marcaDesvioDobradicas
  };
})(typeof window !== 'undefined' ? window : globalThis);
// migration 043 — propagação por componente + espelhamento esq/dir
// migration 054 — contra-furo reverso: furo de FACE propaga borda+copo na peça apoiada
