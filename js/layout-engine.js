// layout-engine.js — CONSTRUTOR DE ARMÁRIOS: árvore de vãos -> peças
//
// Ler docs/criador-de-modulos-spec.md antes de mexer aqui.
// Protótipo navegável: teste-construtor-modulo.html (mesma lógica, com tela).
//
// ==========================================================================
// O QUE É
// ==========================================================================
// O interior de um módulo é uma ÁRVORE DE VÃOS. Um vão é um paralelepípedo
// vazio que pode:
//   dividir-se  — em X (divisória vertical) ou Y (prateleira). Gera N filhos,
//                 que também são vãos, e N-1 peças de separação.
//   preencher   — gaveta, cabide, cesto, ripado: ocupa o vão inteiro.
//   fechar      — porta: cobre a frente do vão (ou uma faixa de filhos).
// Recursivo. Três regras cobrem quase todo o catálogo.
//
// PRATELEIRA É UMA DIVISÃO, NÃO UM CONTEÚDO. Prateleira cria espaço novo:
// tratando como divisão em Y, a faixa entre duas prateleiras vira um vão de
// verdade e aceita porta, gaveta e cabide sem uma linha de código a mais.
//
// ==========================================================================
// A REGRA QUE SEGURA O PROJETO INTEIRO
// ==========================================================================
// Este módulo NÃO substitui o motor de peças. Ele GERA LINHAS no mesmo
// formato que loadRecursivePiecesForModule (portal.js/client.js/admin.js)
// devolve — as mesmas que Pricing.calculateAssembly e resolvePiecesForViewer
// já consomem hoje.
//
// Por isso: pricing.js, viewer3d.js, drilling.js, o plano de corte e o lote
// do ERP NÃO MUDAM. Um módulo antigo (lista plana em module_components) e um
// módulo montado por árvore convivem no mesmo projeto sem nenhum "if"
// espalhado — a diferença morre aqui dentro.
//
// Se algum dia precisar de um "if" no pricing.js pra entender uma peça vinda
// da árvore, o desenho está errado e é hora de parar.
//
// A peça gerada sai sempre com position_role='free' e offset ABSOLUTO em mm
// (o "zero absoluto" do viewer3d.placePieceInBox: canto chão-fundo-esquerda
// do módulo). É o papel mais simples e o único sem comportamento automático
// por cima — que é exatamente o que queremos, já que a posição foi calculada
// aqui com precisão.
//
// ==========================================================================
// MILÍMETRO INTEIRO, SEMPRE
// ==========================================================================
// A soma dos filhos SEMPRE fecha o vão do pai, ao milímetro. O resto do
// arredondamento vai todo pro último filho elástico. Isso não é preciosismo:
// o contra-furo por propagação (migrations 043/054) só encontra o par quando
// as peças ENCOSTAM de verdade — 0,5mm de folga e a furação sai errada.
(function (global) {
  'use strict';

  var uid = 0;
  function nid() { uid += 1; return 'v' + uid + '_' + Math.random().toString(36).slice(2, 7); }

  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }

  // ------------------------------------------------------------------------
  // NÓ DA ÁRVORE
  // ------------------------------------------------------------------------
  // splitAxis/splitAcc  — como me divido (null = vão folha)
  // sizeMode/sizeValue  — meu tamanho dentro do pai ('fill' | 'fixed')
  // content             — {acc, params} que me preenche (só vão folha)
  // fronts              — [{acc, params, from, to}] que fecham minha frente.
  //                       LISTA, não um só: um mesmo nível pode ter uma porta
  //                       de duas colunas ao lado de outra de uma coluna.
  //                       from/to = índices dos filhos cobertos; null = tudo.
  // locked              — estrutural: o CLIENTE não mexe (a engenharia sim).
  //                       É esta flag que separa "o módulo" de "as opções do
  //                       módulo".
  function newVoid(extra) {
    var n = {
      id: nid(), children: [],
      splitAxis: null, splitAcc: null,
      sizeMode: 'fill', sizeValue: null,
      content: null, fronts: [],
      params: {}, locked: false
    };
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) n[k] = extra[k];
    return n;
  }

  function serialize(n) {
    return {
      id: n.id, splitAxis: n.splitAxis, splitAcc: n.splitAcc,
      sizeMode: n.sizeMode, sizeValue: n.sizeValue,
      content: n.content, fronts: n.fronts || [], params: n.params || {},
      locked: !!n.locked,
      children: (n.children || []).map(serialize)
    };
  }
  function deserialize(o) {
    if (!o) return newVoid();
    var n = newVoid(o);
    n.id = o.id || nid();
    n.fronts = o.fronts || [];
    n.children = (o.children || []).map(deserialize);
    return n;
  }

  function findNode(root, id) {
    if (!root) return null;
    if (root.id === id) return root;
    for (var i = 0; i < root.children.length; i++) {
      var r = findNode(root.children[i], id);
      if (r) return r;
    }
    return null;
  }
  function findParent(root, id, par) {
    if (!root) return null;
    if (root.id === id) return par || null;
    for (var i = 0; i < root.children.length; i++) {
      var r = findParent(root.children[i], id, root);
      if (r) return r;
    }
    return null;
  }

  // ------------------------------------------------------------------------
  // OPERAÇÕES
  // ------------------------------------------------------------------------
  // Dividir. Prateleira e divisória são a MESMA operação — só muda o eixo,
  // que vem do agregado escolhido.
  function applySplit(node, accKey, qtd, cat) {
    var acc = cat[accKey];
    if (!acc) return;
    var n = Math.max(1, Math.round(qtd || 1)) + 1;   // N divisórias => N+1 vãos
    node.splitAxis = acc.axis;
    node.splitAcc = accKey;
    node.content = null;
    var antigos = node.children;
    node.children = [];
    for (var i = 0; i < n; i++) {
      var kid = antigos[i] || newVoid();
      kid.sizeMode = 'fill'; kid.sizeValue = null;
      node.children.push(kid);
    }
  }
  function applyContent(node, accKey, cat) {
    node.splitAxis = null; node.splitAcc = null; node.children = [];
    node.content = { acc: accKey, params: Object.assign({}, (cat[accKey] || {}).params) };
  }
  // from/to null = cobre o vão inteiro, e nesse caso SUBSTITUI uma frente de
  // vão inteiro já existente em vez de empilhar duas portas na mesma cara.
  function applyFront(node, accKey, from, to, cat) {
    node.fronts = node.fronts || [];
    if (from == null) node.fronts = node.fronts.filter(function (f) { return f.from != null; });
    node.fronts.push({
      acc: accKey,
      params: Object.assign({}, (cat[accKey] || {}).params),
      from: from == null ? null : from,
      to: to == null ? null : to
    });
  }
  // GAVETA INTERNA SEM PORTA (2026-10-04, Matt: "nao pode ter porta na
  // frente") — a UI (portal-07-construtor.js e erp/js/screens-construtor.js)
  // pergunta aqui ANTES de inserir. true = bloqueia:
  //   - porta/frente sobre um vão (ou faixa from..to de filhos) que tem
  //     gaveta interna sem porta em algum lugar dentro;
  //   - gaveta interna sem porta num vão que já está atrás de uma porta
  //     (do próprio vão ou de um pai cobrindo ele).
  function temGavetaSemPorta(n, cat) {
    if (!n) return false;
    if (n.content && modeloGavetaInterna(cat[n.content.acc], n.content.params) === 'sem_porta') return true;
    return (n.children || []).some(function (k) { return temGavetaSemPorta(k, cat); });
  }
  function vaoTemPortaNaFrente(root, node) {
    if ((node.fronts || []).length) return true;
    var filho = node, pai = findParent(root, node.id);
    while (pai) {
      var idx = pai.children.indexOf(filho);
      var cobre = (pai.fronts || []).some(function (f) {
        return f.from == null || (idx >= f.from && idx <= f.to);
      });
      if (cobre) return true;
      filho = pai; pai = findParent(root, pai.id);
    }
    return false;
  }
  function bloqueiaGavetaSemPorta(root, node, accKey, cat, from, to) {
    var acc = cat[accKey];
    if (!acc || !node) return false;
    if (acc.role === 'front') {
      var alvos = from != null ? node.children.slice(from, to + 1) : [node];
      return alvos.some(function (k) { return temGavetaSemPorta(k, cat); });
    }
    if (acc.role === 'content' && modeloGavetaInterna(acc, acc.params) === 'sem_porta') {
      return vaoTemPortaNaFrente(root, node);
    }
    return false;
  }
  // DIVISÓRIA STRETCHER VERTICAL (2026-11-21, Matt: "quando colocarmos uma
  // divisória stretcher vertical, não podemos colocar gavetas, nem prateleiras
  // nem nada que precise ir até o fundo do móvel"). Ela é só uma travessa em
  // pé na FRENTE (stretcher_d_mm de profundidade): atrás dela não existe
  // lateral pra segurar corrediça, suporte de prateleira, cabide, base...
  // Num vão ao lado dela (em qualquer nível abaixo) só entram: portas/frentes,
  // Painel Fixo e outras travessas de frente (stretcher em pé ou deitada).
  // Exceção de fábrica: vão com `prateleira_largura_total` (blind corner) —
  // ali a prateleira vai de lateral a lateral do casco, com entalhe na travessa.
  // Regra de TELA (portal); a árvore de fábrica e o ERP não passam por aqui.
  function vaoAoLadoDeStretcherVertical(root, node, cat) {
    var n = node;
    while (n) {
      var pai = findParent(root, n.id);
      if (!pai) return false;
      var a = pai.splitAcc && cat ? cat[pai.splitAcc] : null;
      if (a && pai.splitAxis === 'x' && num((a.params || {}).stretcher_d_mm) > 0) return true;
      n = pai;
    }
    return false;
  }
  function bloqueiaStretcherVertical(root, node, accKey, cat) {
    var acc = cat ? cat[accKey] : null;
    if (!acc || !node) return false;
    if (acc.role === 'front' || acc.slug === 'painel_fixo' || acc.slug === 'painel_fixo_horizontal') return false;
    if (!vaoAoLadoDeStretcherVertical(root, node, cat)) return false;
    if (acc.role === 'split') {
      if (num((acc.params || {}).stretcher_d_mm) > 0) return false;
      if (acc.axis === 'y' && (node.params || {}).prateleira_largura_total) return false;
    }
    return true;
  }
  // AGREGADO DE LARGURA FIXA (2026-11-21, Matt: "trash e spice só têm medidas
  // fixas, então não podem entrar em qualquer módulo, só quando tiver as
  // medidas exatas igual ao que se encontra em kitchens padrão... largura
  // exata, altura mínima e profundidade mínima"). A peça é comprada pronta:
  // só entra em vão com a largura INTERNA de um gabinete padrão (largura do
  // gabinete − 2 laterais). Altura e profundidade mínimas continuam vindo do
  // cadastro do agregado (min_void_h_mm / min_void_d_mm — cabeNoVao).
  // Larguras de GABINETE por agregado; `default_params.larguras_gabinete_mm`
  // no cadastro (lista) vence esta tabela.
  var LARGURA_FIXA_GABINETE_MM = {
    trash_dovetail: [381, 457],   // 15" e 18" (Base Cabinet Trash, BWB15/BWB18)
    spice_pullout: [229, 305]     // 9" e 12" (Spice Pull-out, BPO9/BPO12)
  };
  var LARGURA_FIXA_TOL_MM = 2;
  function largurasFixasDoVao(acc, espessuraCasco) {
    if (!acc) return null;
    var lista = (acc.params && acc.params.larguras_gabinete_mm) || LARGURA_FIXA_GABINETE_MM[acc.slug];
    if (!lista || !lista.length) return null;
    var e = num(espessuraCasco) > 0 ? num(espessuraCasco) : 19.5;
    return lista.map(function (w) { return num(w) - 2 * e; });
  }
  // true = agregado de largura fixa e o vão NÃO tem nenhuma das larguras
  function bloqueiaLarguraFixa(acc, box, espessuraCasco) {
    var ok = largurasFixasDoVao(acc, espessuraCasco);
    if (!ok || !box) return false;
    if (ok.some(function (w) { return Math.abs(num(box.w) - w) <= LARGURA_FIXA_TOL_MM; })) return false;
    // A espessura informada pode não ser a das laterais DESTE casco (21/11,
    // Matt: nicho de 18" não mostrou o Trash). Aceita o vão de qualquer casco
    // de 15 a 20 mm de lateral: gabinete − 40 .. gabinete − 30 (± tolerância).
    var lista = (acc.params && acc.params.larguras_gabinete_mm) || LARGURA_FIXA_GABINETE_MM[acc.slug] || [];
    var bw = num(box.w);
    return !lista.some(function (g) {
      return bw >= num(g) - 40 - LARGURA_FIXA_TOL_MM && bw <= num(g) - 30 + LARGURA_FIXA_TOL_MM;
    });
  }
  // PORTA LIFT (basculante, Blum AVENTOS HK-XS) SÓ NA FAIXA DE ALTURA DO
  // MÓDULO (2026-12-01, Matt: "não tem segurança nenhuma pra esse módulo com
  // essa porta. cria uma segurança pra porta sumir se o módulo ficar maior ou
  // menor do que o padrão"). A Blum indica o HK-XS pra caixa de 240 a 600 mm
  // de altura EXTERNA. Fora disso a porta não é montada (some do desenho,
  // preço, corte e pedido) mas continua gravada na árvore: voltou pra faixa,
  // ela volta. Faixa por agregado: default_params.lift_kh_min_mm / _max_mm.
  // Só age com opts.alturaModuloMm (o portal manda; ERP e quem não manda:
  // igual antes). basculante_inverso (dobradiça embaixo) não usa o HK-XS.
  var LIFT_KH_MIN_MM = 240, LIFT_KH_MAX_MM = 600;
  function liftForaDaFaixa(acc, alturaModuloMm) {
    if (!acc || acc.door_mechanism !== 'basculante') return null;
    var h = num(alturaModuloMm);
    if (!(h > 0)) return null;
    var p = acc.params || {};
    var mn = num(p.lift_kh_min_mm) || LIFT_KH_MIN_MM;
    var mx = num(p.lift_kh_max_mm) || LIFT_KH_MAX_MM;
    return (h < mn - 0.5 || h > mx + 0.5) ? { min: mn, max: mx, h: h } : null;
  }
  // PESO/LARGURA DA PORTA LIFT (2026-12-01, 2ª rodada — Matt: "qual largura
  // pra bater no peso máximo necessário? essa conta deve ser levada em
  // consideração além do mínimo e máximo"). Fator de força da Blum (mesma
  // conta de Pricing.liftKitFor): FF = altura do módulo (mm) × (peso da porta
  // + 2 × 0,3 kg do puxador). O mais forte (20K1501) vai até 1800 por
  // mecanismo; com 2 (um de cada lado) = 3600. Passou disso, ou da largura
  // máxima da Blum (1828 mm = 72"), a porta também não é montada.
  // Por agregado: default_params.lift_ff_max / lift_largura_max_mm.
  var LIFT_FF_MAX = 3600, LIFT_LARGURA_MAX_MM = 1828, LIFT_PUXADORES_KG = 0.6, LIFT_DENS_PADRAO = 700;
  function liftExcedePeso(acc, alturaModuloMm, w, h, esp, densKgM3) {
    if (!acc || acc.door_mechanism !== 'basculante') return null;
    var kh = num(alturaModuloMm);
    if (!(kh > 0) || !(w > 0) || !(h > 0)) return null;
    var p = acc.params || {};
    var ffMax = num(p.lift_ff_max) || LIFT_FF_MAX;
    var wMax = num(p.lift_largura_max_mm) || LIFT_LARGURA_MAX_MM;
    var dens = num(densKgM3) || LIFT_DENS_PADRAO;
    var e = num(esp) || 19.5;
    var kgPorMm = h * e * dens / 1e9;              // peso de 1 mm de largura
    var peso = w * kgPorMm;
    var ff = kh * (peso + LIFT_PUXADORES_KG);
    var larguraMaxPeso = (ffMax / kh - LIFT_PUXADORES_KG) / kgPorMm;
    var larguraMax = Math.floor(Math.max(0, Math.min(wMax, larguraMaxPeso)));
    if (w <= larguraMax + 0.5) return null;
    return { tipo: w > wMax + 0.5 && larguraMaxPeso >= wMax ? 'lift_largura' : 'lift_peso', nome: acc.name || '',
      w: w, larguraMax: larguraMax, peso: Math.round(peso * 10) / 10, ff: Math.round(ff), ffMax: ffMax };
  }
  function removeFront(node, i) { (node.fronts || []).splice(i, 1); }
  function clearNode(node, what) {
    if (what === 'split') { node.splitAxis = null; node.splitAcc = null; node.children = []; }
    if (what === 'content') node.content = null;
    if (what === 'front') node.fronts = [];
  }
  function clearAll(node) { clearNode(node, 'split'); clearNode(node, 'content'); clearNode(node, 'front'); }

  // ------------------------------------------------------------------------
  // ZONA INTERNA — a raiz da árvore
  // ------------------------------------------------------------------------
  // Depois da migration 085 isto vem pronto de modules.inner_*_formula. Sem
  // ela (todo módulo de hoje), DEDUZ do casco: desconta as peças que já estão
  // encostadas nas paredes do módulo. Deduzir é palpite razoável pra abrir um
  // módulo antigo no construtor; a fórmula explícita do cadastro é melhor e
  // ganha quando existir.
  function innerZoneFromParts(parts, W, H, D) {
    var x0 = 0, y0 = 0, z0 = 0, x1 = W, y1 = H, z1 = D;
    (parts || []).forEach(function (p) {
      var w = num(p.width_mm), h = num(p.height_mm), d = num(p.depth_mm);
      var x = num(p.offset_x_mm), y = num(p.offset_y_mm), z = num(p.offset_z_mm);
      var role = p.position_role;
      if (role === 'left') x0 = Math.max(x0, x + w);
      else if (role === 'right') x1 = Math.min(x1, x);
      else if (role === 'bottom') y0 = Math.max(y0, y + h);
      else if (role === 'top') y1 = Math.min(y1, y);
      else if (role === 'back') z0 = Math.max(z0, z + d);
    });
    // Casco não cadastrado com esses papéis: não inventa zona interna maior
    // que o módulo, mas também não devolve caixa vazia.
    return {
      x: x0, y: y0, z: z0,
      w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0), d: Math.max(1, z1 - z0)
    };
  }

  // ------------------------------------------------------------------------
  // DIVISÃO ENTRE IRMÃOS
  // ------------------------------------------------------------------------
  // 'fixed' come o valor cravado, 'fill' rateia o resto. Se NENHUM for
  // elástico (acontece depois de arrastar todas as divisórias à mão), o
  // ÚLTIMO absorve a diferença assim mesmo — senão aumentar o módulo deixaria
  // espaço sem dono, com as peças parando no meio e a lateral boiando.
  // ------------------------------------------------------------------------
  // PRATELEIRA REGULÁVEL — O VÃO GERA A FURAÇÃO (migration 204, 2026-10-15).
  // Matt: "aqui na verdade é o vão que gera as furações e as prateleiras são
  // o detalhe. é o vão que toca nas laterais que gera as furações, não a
  // prateleira. ela pode ser colocada em qualquer furo das laterais que o
  // vão gerou."
  //   Vão dividido por prateleira regulável (split 'y' com acc
  //   .prateleira_regulavel) -> GRADE de furos do vão inteiro:
  //     colunas  z = 30 mm da borda de TRÁS e 50 mm da borda da FRENTE do vão
  //     linhas   a cada 68 mm, centrada na altura do vão (mín. 32 mm do
  //              topo/base), em mm inteiro
  //   e cada prateleira POUSA num furo: a base dela fica em (centro do furo
  //   + PINO_APOIO_MM). A distribuição normal (igual / tamanho fixo do
  //   arraste) dá o alvo; a prateleira vai pro furo livre mais perto.
  //   A grade viaja na peça (linha_furos, RELATIVA à prateleira — sobrevive
  //   ao desconto do pé e ao congelamento no pedido) e é usada por
  //   drilling.js (.ban das laterais) e viewer3d.js (furos no 3D).
  // ------------------------------------------------------------------------
  var FUROS_PRATELEIRA = { tras: 30, frente: 50, passo: 68, margem: 32, apoio: 3 };
  // `faixa` (2026-10-18, Matt: "prateleira inferior de bases deve ser
  // regulável, porém só com regulagem numa faixa central do meio em 250mm
  // seguindo o padrão de furação") — opcional, vem de node.params.
  // faixa_furos_mm do vão dividido. A grade é a MESMA de sempre (passo 68,
  // centrada no vão); a faixa só deixa os furos que caem dentro dos
  // `faixa` mm centrais. Sem faixa (todo vão existente): igual a antes.
  // `recuoFrente` (2026-10-18, Matt: "quero que a prateleira do inferior
  // fique 100mm pra dentro... a furação da prateleira regulável deve
  // acompanhar pra dentro também") — a coluna da FRENTE anda junto com o
  // recuo da prateleira (fica a 50 mm da frente DA PRATELEIRA, não do vão).
  // Só chega aqui com node.params.furos_acompanham_recuo; sem isso, 0.
  function gradeFurosVao(box, faixa, recuoFrente) {
    var F = FUROS_PRATELEIRA;
    var util = box.h - 2 * F.margem;
    var zs = [box.z + F.tras, box.z + box.d - F.frente - (recuoFrente > 0 ? recuoFrente : 0)];
    if (!(util >= 0) || !(zs[1] > zs[0])) return null;
    var n = Math.floor(util / F.passo + 1e-6) + 1;
    var primeiro = Math.round(box.y + (box.h - (n - 1) * F.passo) / 2);
    var ys = [];
    for (var i = 0; i < n; i++) ys.push(primeiro + i * F.passo);
    if (faixa > 0) {
      var meio = box.y + box.h / 2;
      var naFaixa = ys.filter(function (y) { return Math.abs(y - meio) <= faixa / 2 + 1e-6; });
      if (naFaixa.length) ys = naFaixa;
    }
    return { ys: ys, zs: zs };
  }
  // sizes (de splitSizes) -> sizes com cada prateleira pousada num furo.
  // Sem furo que caiba pra alguma prateleira: devolve null (fica como veio).
  function encaixaPrateleirasNosFuros(box, sizes, th, ys) {
    var F = FUROS_PRATELEIRA;
    var nPrat = sizes.length - 1;
    var cands = ys.map(function (y) { return y + F.apoio; })
      .filter(function (b) { return b >= box.y && b + th <= box.y + box.h; });
    var pos = [], cur = box.y, usado = -1;
    for (var i = 0; i < nPrat; i++) {
      cur += sizes[i];
      var alvo = cur;
      var minimo = i ? pos[i - 1] + th : box.y;
      var melhor = -1;
      for (var k = usado + 1; k < cands.length; k++) {
        if (cands[k] < minimo) continue;
        if (cands.length - k < nPrat - i) break;      // sobra furo pras de cima
        if (melhor < 0 || Math.abs(cands[k] - alvo) < Math.abs(cands[melhor] - alvo)) melhor = k;
      }
      if (melhor < 0) return null;
      pos.push(cands[melhor]); usado = melhor;
      cur += th;
    }
    var out = [], ant = box.y;
    pos.forEach(function (b) { out.push(b - ant); ant = b + th; });
    out.push(box.y + box.h - ant);
    return out;
  }

  function splitSizes(total, kids, thickness) {
    var n = kids.length;
    var avail = total - thickness * (n - 1);
    var fixed = kids.map(function (k) {
      return k.sizeMode === 'fixed' ? Math.max(0, Math.round(num(k.sizeValue))) : null;
    });
    var somaFixed = fixed.reduce(function (a, b) { return a + (b || 0); }, 0);
    var fillIdx = [];
    fixed.forEach(function (v, i) { if (v === null) fillIdx.push(i); });
    // FIXOS MAIORES QUE O VÃO (2026-10-12, Matt: Stretcher · Toe 4½ · Back
    // baixado pra 279 de altura — o layout padrão do cadastro foi feito pra
    // 900, com vão fixo de 280 num vão raiz de 146, e as portas/prateleira
    // saíram boiando acima do móvel). Quando o que é cravado não cabe, cada
    // elástico fica com uma parte igual (avail / nº de filhos) e os fixos
    // dividem o resto NA MESMA PROPORÇÃO entre si. Com espaço sobrando, nada
    // muda.
    var reservaFill = fillIdx.length ? Math.floor(avail / n) * fillIdx.length : 0;
    if (somaFixed > 0 && somaFixed > avail) {
      var fator = Math.max(0, avail - reservaFill) / somaFixed;
      fixed = fixed.map(function (v) { return v === null ? null : Math.max(1, Math.floor(v * fator)); });
      somaFixed = fixed.reduce(function (a, b) { return a + (b || 0); }, 0);
    }
    var sizes = fixed.slice();
    if (fillIdx.length) {
      var each = Math.floor((avail - somaFixed) / fillIdx.length);
      fillIdx.forEach(function (i) { sizes[i] = Math.max(1, each); });
      var soma = sizes.reduce(function (a, b) { return a + b; }, 0);
      sizes[fillIdx[fillIdx.length - 1]] += avail - soma;
    } else {
      sizes[n - 1] = Math.max(1, sizes[n - 1] + (avail - somaFixed));
    }
    return sizes;
  }

  // ------------------------------------------------------------------------
  // PORTA EMBUTIDA COME PROFUNDIDADE
  // ------------------------------------------------------------------------
  // Sobreposta: 0 — fica NA FRENTE do módulo (z = D), não rouba nada de
  // dentro. Embutida: a própria espessura + folga da dobradiça. É por isso
  // que os internos recuam; sem isso a prateleira encosta na porta e ela não
  // fecha. Só o vão COBERTO recua — vizinho sem porta mantém a profundidade.
  function consumoFrente(node, childIdx, cat, esp, folgaDob) {
    var c = 0;
    (node.fronts || []).forEach(function (f) {
      var cobre = (f.from == null) || (childIdx != null && childIdx >= f.from && childIdx <= f.to);
      if (!cobre) return;
      var p = Object.assign({}, (cat[f.acc] || {}).params, f.params || {});
      if (!p.sobrepoe) c = Math.max(c, esp + folgaDob);
    });
    return c;
  }
  function consumoMax(node, cat, esp, folgaDob) {
    return consumoFrente(node, null, cat, esp, folgaDob) ||
      (node.fronts || []).reduce(function (acc, f) {
        var p = Object.assign({}, (cat[f.acc] || {}).params, f.params || {});
        return !p.sobrepoe ? Math.max(acc, esp + folgaDob) : acc;
      }, 0);
  }

  // ------------------------------------------------------------------------
  // RESOLVER
  // ------------------------------------------------------------------------
  // Devolve peças GEOMÉTRICAS (mm absolutos) + a lista de vãos clicáveis.
  // Quem transforma isso em linha de module_components é toPieceRows.
  // Folga TRASEIRA do caixote (gaveta/gaveteiro/cesto/Drawer agregado),
  // 2026-08-19 — Matt: "as gavetas estao invadindo o fundo... precisamos de
  // 20mm de afastamento além do fundo (quando tem)". REVISADO no mesmo dia
  // (2ª rodada), depois de reportar que a folga "não está valendo": "eu fui
  // muito esplicito quando pedi. 20mm de seguranca alem do fundo. ou seja,
  // se a gaveta tem 305mm o espaco minimo pra ela caber e de 325[mm], se
  // tiver fundo, 345mm" — ou seja DUAS folgas que SOMAM, não uma só:
  //   MECANISMO (20mm) — SEMPRE, existe mesmo sem fundo físico: é o espaço
  //   que a ferragem da corrediça (bracket/curso) precisa atrás da gaveta,
  //   qualquer que seja o vão.
  //   FUNDO (+20mm) — só quando `opts.temFundo` confirma que a zona achou
  //   um fundo de verdade (`dedu.d`/`zona.d`, o VÃO LIVRE, já descontam a
  //   ESPESSURA do fundo — ver computeProjectSlotInnerZone no portal e
  //   CST.zonaDoCasco no ERP — mas isso por si só não garante folga
  //   nenhuma de AR entre a gaveta e o fundo).
  // 305mm de gaveta -> 325mm de vão mínimo sem fundo, 345mm com fundo —
  // bate com os dois números do Matt. Conceito irmão de
  // DRAWER_DEPTH_CLEARANCE_MM em pricing.js (mesma soma, 40mm com fundo),
  // mas esse é do sistema de módulo com fixed_depths — este é do construtor
  // de vãos (aqui).
  var FOLGA_CAIXOTE_MECANISMO_MM = 20;
  var FOLGA_CAIXOTE_FUNDO_MM = 20;

  // Folga de ALTURA na divisão do vão entre N caixotes empilhados
  // (2026-08-19, Matt: "as gavetas precisams ter mais folga, considera uma
  // folga de 50mm alem do tamanho da gaveta pra dividir ela melhor no
  // construtor. quando e so uma gaveta ela pode ter a folga bem menor de
  // 20mm"). Antes o corte de cada célula (emitContent, ramo caixote) sempre
  // descontava 20mm fixos da altura de cada gaveta, mesmo com várias
  // empilhadas — ficavam com pouco espaço de mecanismo/folga entre elas.
  // Com mais de uma gaveta no mesmo vão (quantidade > 1) o desconto por
  // gaveta sobe pra 50mm; com uma só, continua nos 20mm de antes.
  var FOLGA_CAIXOTE_ALTURA_MULTIPLA_MM = 50;
  var FOLGA_CAIXOTE_ALTURA_UNICA_MM = 20;
  // CORPO DA GAVETA 10mm MAIS PRA CIMA (2026-10-08, Matt: "quero que o corpo
  // de todas gavetas fiquem 10mm mais pra cima quando inseridos no
  // construtor. a frente permanece igual, o vão interno igual... quando mais
  // que uma jogar todas 10mm mais pra cima"). Só o CAIXOTE sobe: frente,
  // vão e altura do caixote não mudam. Cabe sempre na gaveta normal (sobra
  // em cima = folga de altura - 4 = 16 ou 46mm); na interna o deslocamento é
  // limitado pro caixote de cima não passar do topo do vão.
  var GAVETA_CAIXOTE_SUBIR_MM = 10;
  // CORREÇÃO 2026-11-17 (protótipo B12 SAMPLE / Rocco Stones, pedido 40:
  // "a corrediça ficou muito pra cima e ela não encaixa na altura"). A
  // subida acima moveu junto o furo da corrediça (drilling.js fura a
  // slide_height_mm acima da BASE do caixote) — corrediça 10 mm mais alta
  // que antes de 08/10, e a gaveta de verdade (que assenta na corrediça)
  // batia no stretcher de cima. Correção em drilling.js (regra única pra
  // toda gaveta): corrediça 14 mm abaixo da base do caixote — com o caixote
  // a 4 + 10 mm do piso, a corrediça assenta no piso do vão.
  //
  // LARGURA DO CAIXOTE = VÃO INTERNO − 12 (6 mm de cada lado) — regra do
  // Matt pra corrediça undermount Häfele (17/11: "descontar 6 mm de cada
  // lado"). Antes o Construtor tirava 12 de cada lado (vão − 24): no B12
  // (vão 269 em plywood) o caixote saiu 245 em vez de 257 e não engatou.
  var GAVETA_FOLGA_LADO_MM = 6;

  // Afastamento do CABIDE (acc.forma === 'barra') em relação ao FUNDO do vão
  // (2026-08-20, Matt, 1º pedido: "quero que o rod entre sempre a 270mm
  // afastado da parte de tras, essa medida serve perfeitamente para colocar
  // o cabide. mesmo que o vao tenha 300, ele deve ficar 270mm do fundo").
  // Antes emitContent centralizava o cabide no MEIO da profundidade do vão
  // (box.z + box.d/2) — um vão mais raso ou mais fundo mudava a posição do
  // cabide sozinho, sem controle.
  //
  // REGRA CORRIGIDA no mesmo dia (Matt: "desculpe, esqueci, a regra do rod e
  // a seguinte se a profundidade for menor do que 540, deixa 270mm afastado.
  // se for mais do que 540 pode dividir no meio."): 270mm fixo SÓ vale pra
  // vão raso; vão fundo (>=540mm) volta a CENTRALIZAR — nesse caso 270mm
  // deixaria sobrando muito espaço vazio atrás do cabide, então divide a
  // profundidade ao meio como antes do 1º pedido.
  var AFASTAMENTO_CABIDE_FUNDO_MM = 270;
  var LIMIAR_CABIDE_CENTRALIZA_MM = 540;
  // Folga do cabide em cada ponta (até a lateral) — 4 mm, total -8 mm.
  var CABIDE_FOLGA_LADO_MM = 4;

  // --------------------------------------------------------------------
  // PORTA — regras de inclusão/posicionamento (2026-08-20, migration 132).
  // Ver docs/modelos-de-porta-frente-spec.md seção 8 pro pedido completo.
  //
  //   externa — porta MAIOR que o vão (sobrepõe): soma folga nos 2 lados da
  //     largura e, na altura, desce ABAIXO do vão e sobe ACIMA dele (valores
  //     diferentes pra cada lado).
  //   interna — porta MENOR que o vão (embute, com reveal): desconta folga
  //     nos 2 lados, largura e altura.
  //   Sem acc.door_position (agregados antigos porta_ext/porta_int/
  //     porta_dupla, ou qualquer front cadastrado antes desta migration) —
  //     cai no comportamento de sempre (folgas_mm simétrico via params),
  //     retrocompatível, zero mudança.
  // Valores pra casco de 19,5. Dentro de build() viram a sobreposição real
  // pela espessura do casco (ver ajCasco lá).
  var PORTA_EXTERNA_LARGURA_FOLGA_MM_BASE = 17;
  var PORTA_EXTERNA_ALTURA_BAIXO_MM_BASE = 17.5;
  var PORTA_EXTERNA_ALTURA_CIMA_MM_BASE = 15.5;
  var PORTA_INTERNA_LARGURA_FOLGA_MM = 4;
  var PORTA_INTERNA_ALTURA_FOLGA_MM = 3;

  // Frente de gaveta AGREGADA (2026-08-20, pedido do Matt: "preciso agora
  // colocar a frente de gaveta. ela nao e um item separado do construtor,
  // ela pode ate ficar oculta no construtor. ela vai agregada com a propria
  // gaveta. cubrindo o mesmo espaco da porta e ela tem abertura igual da
  // gaveta. modelo front tambem"). Reaproveita o agregado
  // `frente_gaveta_externa` já existente (migration 132 — component_id =
  // Flatbord 4L, color_role_id = Porta/Frente, role='front') só que NUNCA
  // como escolha manual do cliente: emitContent (ver abaixo) sintetiza uma
  // instância dele sozinho, pro MESMO vão, sempre que o acessório inserido
  // é uma gaveta (acc.group_name==='Gavetas' — gaveta/gaveta_afast/
  // gaveteiro, migration 087). Igual ao filler de lateral compartilhada
  // (LATERAL_COMPARTILHADA_FILLER_ACCKEY), a UI (portal-07-construtor.js
  // fillProjectBuilderLibGrid) filtra este slug da biblioteca — o cliente
  // nunca arrasta "Frente de Gaveta" pro vão, ela só aparece grudada na
  // gaveta. "modelo front também": kind:'front' + accKey de um agregado
  // role='front' de verdade, pra essa frente poder ganhar um MODELO de
  // porta/frente (Flat/Shaker..., migration 103, ainda pendente) no dia
  // que essa rodada chegar, do mesmo jeito que uma porta comum ganharia.
  var FRENTE_GAVETA_ACCKEY = 'frente_gaveta_externa';
  // Folga entre 2 frentes de gaveta empilhadas (gaveteiro, quantidade>1) —
  // mesmos 3mm que já separam os CAIXOTES entre si (var `gap` dentro do
  // loop) — reveal pequeno, igual um gaveteiro de verdade.
  var GAP_ENTRE_FRENTES_GAVETA_MM = 3;
  // FOLGA ENTRE FRENTES DO GAVETEIRO COMUM (05/12, Matt: "gaveta externa tá
  // ficando 6 mm de afastamento uma da outra, pode deixar 4 mm, mas embaixo e
  // em cima mantém o alinhamento de hoje"). Antes: 3 mm entre caixotes + 3 mm
  // de folga = 6 mm. Agora a folga fica centrada no vão entre os caixotes com
  // 4 mm; a base da 1ª frente e o topo da última não mudam. Gaveteiros de
  // fábrica com base/topo definidos (distribGav) seguem com os 3 mm deles.
  var GAP_REAL_GAVETEIRO_MM = 4;

  // GAVETA INTERNA (2026-10-04, pedido do Matt) — 2 modelos, cada um um card
  // próprio na biblioteca (agregado com default_params.gaveta_interna =
  // 'sem_porta' | 'com_porta', ver migration 191). A frente NÃO é a
  // frente_gaveta_externa sintetizada de sempre (que sobrepõe o casco): é a
  // frente_gaveta_interna (migration 132), embutida DENTRO do vão — nunca
  // sai pra fora dele, então não participa da lateral compartilhada.
  //
  //   sem_porta — "nao pode ter porta na frente" (o Construtor bloqueia).
  //     Caixote 25mm mais pra dentro que a gaveta normal (normal = 2mm da
  //     frente do vão -> 27mm). Frente "flat com a lateral do movel, na
  //     verdade 2mm pra dentro": face de fora a 2mm da frente do vão.
  //     Largura do caixote = a de sempre. Frente = vão - 4mm de cada lado,
  //     4mm embaixo, 4mm em cima e 4mm entre frentes empilhadas.
  //   com_porta — fica ATRÁS de uma porta, com afastador pra corrediça
  //     passar das dobradiças (espessura do afastador: a decidir). Caixote
  //     com a face da frente a 90mm da frente do vão; a frente encosta nele
  //     (face de fora a 90 - espessura = ~70mm). Caixote E frente 39mm
  //     menores de cada lado (a folga da corrediça já está dentro dos 39).
  //     Altura das frentes: mesma regra de 4mm do sem_porta.
  // A distância é medida da frente do vão CHEIO (node._boxFull — antes de
  // descontar porta embutida), não do `dentro`.
  var GAVETA_INTERNA_SEM_PORTA_RECUO_EXTRA_MM = 25;   // além dos 2mm normais
  var GAVETA_INTERNA_SEM_PORTA_FRENTE_RECUO_MM = 2;   // face da frente
  var GAVETA_INTERNA_SEM_PORTA_FOLGA_MM = 4;          // lados/baixo/cima/entre
  var GAVETA_INTERNA_COM_PORTA_CAIXOTE_RECUO_MM = 90; // face do caixote
  var GAVETA_INTERNA_COM_PORTA_LATERAL_MM = 39;       // de cada lado (caixote e frente)
  var GAVETA_INTERNA_COM_PORTA_FOLGA_MM = 4;          // baixo/cima/entre
  // AFASTADOR (08/12, Matt: "uma peça de 39 mm dobrada, como se fosse uma lateral de cada lado dessa
  // gaveta... pra gaveta abrir sem pegar na dobradiça. Quando inserida já deve vir com o afastador.
  // Alinhado com as frentes; as frentes 4 mm mais pra dentro que os 39; a gaveta 12 mm menor que o vão
  // entre as duas placas"). Painel 1 1/2 duplado (migration 385) via agregado interno (migration 398).
  var AFASTADOR_ACCKEY = '_afastador_gaveta_interna';
  var AFASTADOR_FRENTE_FOLGA_MM = 4;    // frente -> afastador, de cada lado
  var AFASTADOR_CAIXOTE_FOLGA_MM = 6;   // caixote -> afastador, de cada lado (12 no total)
  var FRENTE_GAVETA_INTERNA_ACCKEY = 'frente_gaveta_interna';
  // 2026-10-04, 2ª rodada (Matt, com print): "as frentes nao podem ficar
  // encostada na base da gaveta, o corpo deve subir um pouco pra ficar uns
  // 15mm pra cima da frente na parte de baixo". O caixote de cada gaveta
  // passa a seguir a SUA frente: base do caixote = base da frente + 15mm,
  // topo nunca passa do topo da frente. Vale pros 2 modelos.
  var GAVETA_INTERNA_CAIXOTE_ACIMA_FRENTE_MM = 15;
  function modeloGavetaInterna(acc, p) {
    var v = (p && p.gaveta_interna) || (acc && acc.params && acc.params.gaveta_interna);
    return (v === 'sem_porta' || v === 'com_porta') ? v : null;
  }
  // BUG achado 2026-08-20 (Matt, "a gaveta entra sem a frente", 2ª causa —
  // a 1ª foi o group_name 'Drawers' x 'Gavetas' logo acima em emitContent):
  // `catalogo`/`cat` em TODO O RESTO deste arquivo é indexado por accKey =
  // accessory_types.id (UUID) — é como node.content.acc/f.acc/node.splitAcc
  // sempre chegam (a UI grava o id da linha escolhida, nunca o slug). Só
  // este ponto (frente de gaveta sintetizada) não tem um id conhecido de
  // antemão pra gravar num node — o slug 'frente_gaveta_externa' é fixo no
  // CÓDIGO, não escolhido pelo cliente — então `cat[FRENTE_GAVETA_ACCKEY]`
  // fazia um lookup por CHAVE=slug num objeto indexado por CHAVE=id: nunca
  // batia (cat['frente_gaveta_externa'] sempre undefined, mesmo com a linha
  // migration 132 cadastrada e com id de verdade), `frenteAcc` saía sempre
  // null e NENHUMA gaveta jamais ganhava frente, catálogo passado ou não.
  // Fix: busca por `.slug` (campo já selecionado em projectBuilderAccessoryEntry
  // e no espelho do ERP, catalogoDoBanco) em vez de indexação direta.
  function findAccBySlug(cat, slug) {
    for (var id in cat) {
      if (Object.prototype.hasOwnProperty.call(cat, id) && cat[id] && cat[id].slug === slug) {
        return cat[id];
      }
    }
    return null;
  }

  // Lateral compartilhada (2026-08-20, regra revista com o Matt depois de
  // testar migration 132 ao vivo no navegador dele): duas portas EXTERNAS
  // vizinhas, cada uma sobrepondo pra dentro do vão do lado (17mm na
  // divisória X, 17.5/15.5mm na prateleira Y), SE TOCAM/se entrelaçam numa
  // divisória/prateleira mais fina que a soma das duas sobreposições —
  // colisão física. A resolução NÃO é mais simétrica (as duas recuando):
  //
  //   Divisória vertical (X) — a porta da DIREITA sempre recua
  //   LATERAL_COMPARTILHADA_REDUCAO_MM (19.5mm) e ganha 1 peça de "vista"
  //   nova (altura CHEIA do vão × LATERAL_COMPARTILHADA_FILLER_MM de
  //   profundidade, largura = a redução) — "como se fosse outra lateral"
  //   (Matt), cobrindo o vão que a porta abriu mão. A porta da ESQUERDA
  //   fica normal, cobrindo a divisória como se fosse a lateral externa do
  //   módulo. Só 1 vista por par (antes eram 2, uma pra cada lado).
  //
  //   Prateleira (Y, empilhado) — REVISTO em 2026-08-20, mesmo dia, depois
  //   de testar a 1ª versão (só a de baixo recuava) ao vivo: "a regra da
  //   porta de baixo diminuir nao ficou boa por que a porta de baixo perde
  //   a base da divisoria como batente" (Matt) — jogar TODA a redução numa
  //   porta só podia fazer ela recuar até nem tocar mais a prateleira,
  //   perdendo a referência/apoio (o "batente") que a base da prateleira dá
  //   pra porta encostar. Regra nova: "entao a regra (so pra casos
  //   verticais) e deixar o vao de 4mm bem no meio da divisoria. dividir o
  //   espaco entre as duas portas" — a redução necessária pra sobrar
  //   GAP_ENTRE_PORTAS_EMPILHADAS_MM (4mm) é dividida IGUALMENTE entre as 2
  //   portas do par: a de cima recua a descida (sua sobreposição por baixo)
  //   pela metade da redução, a de baixo recua a subida (sua sobreposição
  //   por cima) pela outra metade — cada uma mantém pelo menos metade do
  //   contato normal com a prateleira, e o vão de 4mm sobra perto do meio
  //   da espessura dela, não encostado numa porta só. Sem vista aqui (só a
  //   divisória X ganha vista — a prateleira não fica com face grande
  //   exposta que precise ser coberta). Só vale pro eixo Y (pedido do Matt:
  //   "so pra casos verticais") — a divisória X continua com a regra
  //   assimétrica de cima (só a da direita recua, ganha vista). O tanto que
  //   cada porta recua depende da espessura REAL da prateleira entre os 2
  //   vãos (varia por acessório) — por isso é calculado a partir da
  //   posição de verdade dos vãos vizinhos (`_boxFull`), não de uma
  //   constante fixa (ver resolveLateralSharing). Generaliza sozinho pra
  //   pilha de 3+ portas: um vão do MEIO de uma pilha tem vizinho embaixo E
  //   em cima, e recebe as duas reduções independentes (uma por par).
  //
  // Confirmado ao vivo no navegador do Matt (Porta Giro Externa, X).
  var LATERAL_COMPARTILHADA_REDUCAO_MM_BASE = 19.5;   // casco 19,5; dentro de build() segue a chapa (ajCasco)
  var LATERAL_COMPARTILHADA_FILLER_MM = 76;
  var LATERAL_COMPARTILHADA_FILLER_ACCKEY = '_filler_lateral_porta';
  var GAP_ENTRE_PORTAS_EMPILHADAS_MM = 4;

  // Porta Giro — dobra automática 1x2 folhas por largura do vão (mm), 2026-
  // 08-20: "portas de ate 600mm colocar so uma porta, acima de 600 duas
  // portas... de 500 a 600 podera ter opcao de 2 OU 1 porta para o cliente
  // escolher". Só vale pra acc.door_mechanism === 'porta_giro' — basculante/
  // frente de gaveta não dobram por este mecanismo.
  // 25/10 (Matt: "quero uma opção de 2 portas na largura de 24 polegadas
  // até 21") — era 500; o vão de um módulo de 21" (533) dá ~497 e ficava
  // de fora. 480 deixa 21" a 24" na faixa de escolha (padrão continua 1).
  var PORTA_GIRO_1_FOLHA_ATE_MM = 480;   // <=480: sempre 1 folha
  var PORTA_GIRO_2_FOLHAS_DE_MM = 600;   // >600: sempre 2 folhas, automático
  // 500 < largura <= 600: front.params.folhas_escolha ('1'|'2', gravado pelo
  // toggle do Construtor) decide; sem escolha ainda, default 1 folha.
  function folhasEfetivas(acc, boxW, p) {
    if (!acc || acc.door_mechanism !== 'porta_giro') return (acc && acc.folhas === 2) ? 2 : 1;
    if (boxW > PORTA_GIRO_2_FOLHAS_DE_MM) return 2;
    if (boxW <= PORTA_GIRO_1_FOLHA_ATE_MM) return 1;
    return (p.folhas_escolha === '2' || p.folhas_escolha === 2) ? 2 : 1;
  }

  // Mecanismo -> opening_type real da peça. O opening_type do CATÁLOGO
  // (accessory_types.opening_type) é só documentação/padrão — pra role=
  // 'front' o valor que sai na peça sempre vem recalculado aqui (era assim
  // antes desta mudança também, só que sempre hinge_left/right pra
  // qualquer front). Só porta_giro tem dobradiça de embutir de verdade;
  // frente de gaveta não abre sozinha ('none' — quem abre é a gaveta atrás
  // dela). Agregado sem door_mechanism (antigos porta_ext/porta_int/
  // porta_dupla) mantém o comportamento de sempre: sempre dobradiça.
  //
  // 2026-08-20 (pedido do Matt, com foto de referência): basculante/
  // basculante inverso GANHAM eixo de abertura — só que HORIZONTAL (na
  // LARGURA da porta, não no comprimento), diferente da dobradiça de
  // embutir de porta_giro (vertical, na altura). 'lado' (esquerda/direita)
  // não faz sentido pra estes 2 — ignorado de propósito.
  // Convenção confirmada com o Matt (a foto mostra a porta ABRINDO PRA
  // BAIXO): 'basculante' = dobradiça em CIMA, a porta desce/abre pra baixo
  // e pra fora (opening_type 'hinge_top'); 'basculante_inverso' = o
  // espelho, dobradiça EMBAIXO, a porta sobe/abre pra cima e pra fora
  // ('hinge_bottom'). viewer3d.js (resolveHingeSide/positionWithOpening)
  // gira em torno do eixo X pra estes 2 valores (Y pra hinge_left/right).
  // drilling.js/pricing.js seguem SÓ olhando hinge_side==='left'/'right'
  // pra dobradiça de embutir (copo 35mm) — basculante não usa esse
  // hardware, então propositalmente não fura/cobra dobradiça de embutir
  // (ver placeFlapHardware em viewer3d.js pro pistão a gás, que é a
  // ferragem de verdade destes 2 mecanismos; custo do pistão ainda não tem
  // catálogo — PENDENTE, ver docs/modelos-de-porta-frente-spec.md).
  function openingTypeParaMecanismo(acc, lado) {
    if (acc && acc.door_mechanism === 'basculante') return 'hinge_top';
    if (acc && acc.door_mechanism === 'basculante_inverso') return 'hinge_bottom';
    if (acc && acc.door_mechanism && acc.door_mechanism !== 'porta_giro') return 'none';
    return lado === 'right' ? 'hinge_right' : 'hinge_left';
  }

  function build(root, zona, opts) {
    opts = opts || {};
    var cat = opts.catalogo || {};
    var esp = num(opts.espessura) || 18;
    // ESPESSURA DO CASCO (2026-09-24, migration 160/161 — plywood 18mm):
    // divisória/prateleira do construtor é chapa do MESMO material do casco,
    // então a espessura dela segue a cor do casco (opts.espessuraCasco =
    // Pricing.cascoThicknessMm do slot), não a de porta/frente (`esp`, que
    // continua sendo a espessura de referência da frente — porta nunca é
    // plywood). Agregado com thickness_formula NUMÉRICA própria ('15') não
    // segue nada; só quem tem 'E' (espessura: null no catálogo) cai aqui.
    // Sem opts.espessuraCasco (ERP, projeto sem cor): igual a antes (esp).
    var espCasco = num(opts.espessuraCasco) || esp;
    // SOBREPOSIÇÃO DA PORTA/FRENTE EXTERNA SEGUE A CHAPA DO CASCO (2026-11-28,
    // Matt: "coloco uma porta numa caixa de 19.5 EGGER e troco a caixa pra
    // plywood 18mm, a porta aumenta... o espaço entre as portas fica
    // comprometido"). As sobreposições 17 / 17,5 / 15,5 foram medidas pra
    // lateral de 19,5 (sobram 2,5 / 2 / 4 mm até a borda do casco). Com
    // plywood o vão cresce 1,5 mm de cada lado e a porta crescia junto. Agora
    // a sobreposição desconta a diferença, então a porta fica do MESMO
    // tamanho e com as mesmas folgas em qualquer chapa. Só quando o portal
    // manda opts.espessuraCasco (ERP e quem não manda: igual antes).
    var ajCasco = num(opts.espessuraCasco) > 0 ? num(opts.espessuraCasco) - 19.5 : 0;
    if (Math.abs(ajCasco) > 5) ajCasco = 0;
    var PORTA_EXTERNA_LARGURA_FOLGA_MM = PORTA_EXTERNA_LARGURA_FOLGA_MM_BASE + ajCasco;
    var PORTA_EXTERNA_ALTURA_BAIXO_MM = PORTA_EXTERNA_ALTURA_BAIXO_MM_BASE + ajCasco;
    var PORTA_EXTERNA_ALTURA_CIMA_MM = PORTA_EXTERNA_ALTURA_CIMA_MM_BASE + ajCasco;
    // Porta da direita de um par lado a lado: recua a espessura da divisória
    // (e a vista de preenchimento tem essa largura) — mantém os 5 mm entre elas.
    var LATERAL_COMPARTILHADA_REDUCAO_MM = LATERAL_COMPARTILHADA_REDUCAO_MM_BASE + ajCasco;
    var folgaDob = num(opts.folgaDobradica) || 2;
    var folgaFundo = FOLGA_CAIXOTE_MECANISMO_MM + (opts.temFundo ? FOLGA_CAIXOTE_FUNDO_MM : 0);

    var out = [], voids = [], avisos = [], virtuais = [];

    // FRENTE ABAIXO DO TOPO DO CASCO (2026-10-18, Matt: "as portas do base
    // são 10mm pra baixo do topo pra dar espaço da pedra"). Liga pelo
    // root.params.frente_topo_abaixo_casco_mm da árvore (só o interior de
    // fábrica da linha NEW Classic grava isso). Vale pra porta externa e
    // frente de gaveta externa cujo VÃO encosta no topo da zona: o topo da
    // frente vira (topo da zona + espessura do casco − folga). Sem o param
    // (todo layout existente): nada muda.
    var topoCascoFolga = num(((root && root.params) || {}).frente_topo_abaixo_casco_mm);
    var arvoreDeFabrica = !!(root && root.params && root.params.fabrica === true);
    // GOLA EM CIMA (2026-11-23, Matt: "sempre que tiver gola e precisar colocar
    // porta ou frente, preciso considerar o tamanho da porta 30mm menor" + "todo
    // gola o vão deveria mostrar o interno por baixo da gola, e aí seria aumentar
    // a frente ou a porta"). O portal manda opts.golaFrenteTopo = altura do
    // módulo − 30 (no mesmo sistema da zona, que já começa EMBAIXO da gola):
    // porta e frente de gaveta EXTERNAS cujo vão encosta no TOPO da zona têm o
    // topo levado até esse valor — sobem por cima da gola e param 30 mm antes do
    // topo do casco (o vão da pegada). A base não muda. Não soma com as regras
    // de topo da fábrica: frente_topo_abaixo_casco_mm (raiz) ou
    // topo_frente_abaixo_casco_mm (vão) ganham. Sem o opt (ERP, tudo que
    // existia): nada muda.
    var golaFrenteTopo = num(opts.golaFrenteTopo);
    function topoGola(node, vaoTopo) {
      if (!(golaFrenteTopo > 0) || topoCascoFolga > 0 || !zona) return null;
      if (num(((node && node.params) || {}).topo_frente_abaixo_casco_mm) > 0) return null;
      return Math.abs(vaoTopo - (zona.y + zona.h)) <= 1 ? golaFrenteTopo : null;
    }
    // GOLA DO MEIO (2026-11-23, Matt: "a gaveta de baixo não subiu a mesma coisa
    // que a frente da gaveta de cima, e ficou sem espaço pra colocar a mão pra
    // puxar"). Mesma ideia da gola de cima: a frente do vão que fica EMBAIXO de
    // uma gola em L do Construtor (agregado com params.gola_l) sobe por cima da
    // gola e para opts.golaRebaixoMm (o portal manda 40) abaixo do topo dela.
    // As frentes são montadas DEPOIS das divisórias (fila), então a vista da
    // gola já está em `out` quando isto roda. Sem o opt: nada muda.
    var golaRebaixo = num(opts.golaRebaixoMm);
    function topoGolaMeio(node, vaoTopo, x0, x1) {
      if (!(golaRebaixo > 0) || topoCascoFolga > 0) return null;
      if (num(((node && node.params) || {}).topo_frente_abaixo_casco_mm) > 0) return null;
      for (var gi = 0; gi < out.length; gi++) {
        var gp = out[gi];
        if (gp.kind !== 'split' || !gp.recorte_casco) continue;
        var ga = cat[gp.accKey];
        if (!ga || !(ga.params || {}).gola_l) continue;
        if (Math.abs(gp.y - vaoTopo) > 1) continue;
        if (Math.min(gp.x + gp.w, x1) - Math.max(gp.x, x0) < 1) continue;
        return gp.y + gp.h - golaRebaixo;
      }
      return null;
    }
    // E a frente do vão de CIMA da gola do meio não desce por cima dela (a
    // sobreposição normal de 17,5 mm tapava a pegada): a base fica no topo da
    // gola. Só sobe a base — nunca desce. Assim sobram os mesmos 40 mm livres
    // da gola de cima pra pôr a mão.
    function baseGolaMeio(node, vaoBase, x0, x1) {
      if (!(golaRebaixo > 0)) return null;
      for (var gi = 0; gi < out.length; gi++) {
        var gp = out[gi];
        if (gp.kind !== 'split' || !gp.recorte_casco) continue;
        var ga = cat[gp.accKey];
        if (!ga || !(ga.params || {}).gola_l) continue;
        if (Math.abs(gp.y + gp.h - vaoBase) > 1) continue;
        if (Math.min(gp.x + gp.w, x1) - Math.max(gp.x, x0) < 1) continue;
        return gp.y + gp.h;
      }
      return null;
    }
    function topoFrenteAlvo(vaoTopo) {
      if (!(topoCascoFolga > 0) || !zona) return null;
      var zonaTopo = zona.y + zona.h;
      if (Math.abs(vaoTopo - zonaTopo) > 1) return null;
      return zonaTopo + espCasco - topoCascoFolga;
    }
    // AJUSTE DA FRENTE POR VÃO (2026-10-18, Matt: "essa frente de cima tem
    // que ficar com 158mm" / "4mm de afastamento das portas de baixo").
    // node.params.topo_frente_abaixo_casco_mm = topo da frente medido do
    // TOPO DO CASCO pra baixo (vale pro vão estar onde estiver);
    // node.params.frente_altura_mm = altura fixa da frente, contada do topo
    // pra baixo. Medido do casco, não do vão: não depende da espessura da
    // chapa (19,5 ou plywood 18). Sem os params: nada muda.
    // node.params.base_frente_acima_casco_mm (2026-10-18, Matt: aéreos de
    // 12" "descontar 5: 2 embaixo e 3 em cima") = base da frente medida da
    // BASE DO CASCO pra cima (zona.y − espessura). Junto com o topo dá a
    // porta exata independente da chapa.
    function ajustaFrentePorNo(node, y0, y1) {
      var pr = node.params || {};
      var topoNo = num(pr.topo_frente_abaixo_casco_mm), alt = num(pr.frente_altura_mm);
      var baseNo = pr.base_frente_acima_casco_mm != null ? Number(pr.base_frente_acima_casco_mm) : NaN;
      if (topoNo > 0 && zona) y1 = zona.y + zona.h + espCasco - topoNo;
      // ALTURA CONTADA DE BAIXO (2026-10-27, Base Microwave: "gaveta de 10
      // de altura" embaixo do nicho aberto): base + altura SEM topo = a
      // frente nasce na base pedida e sobe `alt`. Nenhum vão gravado antes
      // tinha os dois sem o topo, então nada existente muda.
      if (alt > 0 && !(topoNo > 0) && isFinite(baseNo) && zona) {
        y0 = zona.y - espCasco + baseNo;
        y1 = y0 + alt;
      }
      else if (alt > 0) y0 = y1 - alt;
      else if (isFinite(baseNo) && zona) y0 = zona.y - espCasco + baseNo;
      return [y0, y1];
    }

    function push(node, p) {
      p.nodeId = node.id;
      p.position_role = p.position_role || 'free';
      out.push(p);
    }

    function emitDivider(node, acc, axis, pos, box, th, i, cons) {
      var recuo = num((node.params || {}).recuo_mm != null
        ? node.params.recuo_mm : (acc.params || {}).recuo_mm);
      if (axis === 'x' && num((acc.params || {}).stretcher_d_mm) > 0) {
        // DIVISÓRIA STRETCHER VERTICAL (2026-10-18, Matt — blind corner:
        // "precisamos criar uma divisória stretcher, assim como separamos a
        // gaveta das portas, agora precisamos uma vertical, pra colocar atrás
        // do painel"). Divide o vão em esquerda/direita como a Lateral
        // Divisória, mas a peça é uma TRAVESSA EM PÉ na frente (profundidade
        // stretcher_d_mm), não uma chapa da profundidade inteira. Prateleira
        // de largura cheia (node.params.prateleira_largura_total) ganha o
        // entalhe em volta dela — ver o pós-processo no fim do build.
        var sdv = num(acc.params.stretcher_d_mm);
        var frenteV = box.z + Math.max(60, box.d - recuo - cons);
        push(node, {
          kind: 'split', accKey: node.splitAcc, divIndex: i, label: acc.name,
          x: pos, y: box.y, z: frenteV - sdv,
          w: th, h: box.h, d: sdv, _stretcherV: true
        });
        return;
      }
      if (axis === 'x') {
        // O RECUO VALE NOS DOIS EIXOS (2026-08-15, Matt: "divisórias fixas
        // (bases) 1mm menor e pra trás da lateral, horizontais E verticais").
        // Só o ramo horizontal aplicava recuo; a divisória VERTICAL nascia
        // rente à frente do vão, encostando na lateral — que é justamente o
        // que dá problema na montagem.
        // O RECUO SAI NA FRENTE, NÃO ATRÁS (2026-08-15). Antes era
        // `z: box.z + recuo`, que empurra a peça pra FRENTE e deixa a folga
        // ATRÁS — a divisória ficava rente à frente da lateral (o "ficou 1mm
        // pra fora e não pra dentro" do Matt). Mantendo z e só encurtando a
        // profundidade, o fundo fica alinhado e a folga aparece na FRENTE:
        // é isso que "1mm menor e pra trás da lateral" quer dizer.
        // LATERAL DE CAIXA (25/12/2026, mesas com gaveteiro): o agregado com
        // `encosta_fundo` é a lateral de um gaveteiro com fundo próprio — vai até
        // a face de trás do móvel (z = 0), e o fundo entra entre as duas laterais.
        var tras = (acc.params || {}).encosta_fundo ? Math.max(0, box.z) : 0;
        push(node, {
          kind: 'split', accKey: node.splitAcc, divIndex: i, label: acc.name,
          x: pos, y: box.y, z: box.z - tras,
          w: th, h: box.h, d: Math.max(60, box.d + tras - recuo - cons)
        });
      } else if ((acc.params || {}).gola_l) {
        // GOLA EM L NO MEIO (2026-10-08, Matt: caixa gola de 2 gavetas — "a
        // gola do meio vira peça do Construtor"). Divide o vão em cima/baixo
        // como uma prateleira fixa de espessura `th` (= altura da gola, 76),
        // mas em vez de uma chapa entre as laterais emite o L igual ao
        // "Gola L 3/4" do casco: VISTA (th × E) atrás e RIPA (E × E) na frente
        // embaixo, as duas com a LARGURA CHEIA do módulo (passam por dentro
        // do recorte em C das laterais: box.x - E até box.x + box.w + E).
        // `recorte_casco` na vista manda o resolvedor (module-pieces.js)
        // abrir o C de th × recorte_d na FRENTE das laterais do casco nessa
        // altura — 3D, foto e .ban leem dali. `auto_join` = junta com a gola
        // do módulo vizinho encostado (viewer3d_composition).
        var E = espCasco;
        var frente = box.z + box.d;
        var gx = box.x - E, gw = box.w + 2 * E;
        var recD = num((acc.params || {}).recorte_d_mm) || 40;
        push(node, {
          kind: 'split', accKey: node.splitAcc, divIndex: i, label: acc.name + ' · vista',
          x: gx, y: pos, z: frente - 2 * E, w: gw, h: th, d: E,
          auto_join: true, recorte_casco: { h: th, d: recD }
        });
        push(node, {
          kind: 'split', accKey: node.splitAcc, divIndex: i, label: acc.name + ' · ripa',
          x: gx, y: pos, z: frente - E, w: gw, h: E, d: E,
          auto_join: true
        });
      } else if (num((acc.params || {}).stretcher_d_mm) > 0) {
        // DIVISÓRIA STRETCHER (2026-10-18, Matt: "não temos um módulo padrão
        // com um stretcher separando a gaveta de cima com a porta de baixo,
        // temos que criar uma divisora stretcher no construtor"). Divide o vão
        // em cima/baixo igual uma prateleira fixa, mas a peça é uma TRAVESSA
        // na frente (profundidade stretcher_d_mm), não uma chapa inteira —
        // mesmo desenho do stretcher de topo do casco.
        var sd = num(acc.params.stretcher_d_mm);
        var frenteSt = box.z + Math.max(60, box.d - recuo - cons);
        if ((node.params || {}).stretcher_em_pe) {
          // TRAVESSA EM PÉ (2026-10-25, Matt: "pras sinks ele deve ser
          // vertical na frente... posicionar ele vertical 1mm pra dentro +
          // espessura dele"). Mesma travessa (sd de altura, th de espessura),
          // girada: em pé, com a face da frente 1 mm pra dentro da frente do
          // vão, subindo a partir da linha da divisão (o vão de cima da sink
          // é a frente falsa — ela fica escondida atrás dela).
          push(node, {
            kind: 'split', accKey: node.splitAcc, divIndex: i, label: acc.name,
            x: box.x, y: pos, z: box.z + box.d - 1 - th,
            w: box.w, h: sd, d: th, _stretcherEmPe: true
          });
          return;
        }
        push(node, {
          kind: 'split', accKey: node.splitAcc, divIndex: i, label: acc.name,
          x: box.x, y: pos, z: frenteSt - sd,
          w: box.w, h: th, d: sd
        });
      } else if ((acc.params || {}).prateleira_vidro) {
        // PRATELEIRA DE VIDRO (2026-12-05, migration 387): vidro 1/4" apoiado
        // em 4 suportes cromados (2 por lateral). Mais estreito que o vão
        // (vidro_folga_lateral_mm, 7 = 3,5 por lado) — o suporte fica na folga.
        var fv = num(acc.params.vidro_folga_lateral_mm) || 7;
        push(node, {
          kind: 'split', accKey: node.splitAcc, divIndex: i, label: acc.name,
          x: box.x + fv / 2, y: pos, z: box.z,
          w: Math.max(20, box.w - fv), h: th, d: Math.max(60, box.d - recuo - cons),
          _vidroPrat: true, vidro_folga_mm: fv
        });
      } else {
        push(node, {
          kind: 'split', accKey: node.splitAcc, divIndex: i, label: acc.name,
          x: box.x, y: pos, z: box.z,
          w: box.w, h: th, d: Math.max(60, box.d - recuo - cons),
          // Ângulo do vão; sem ele, o padrão do agregado (Prateleira
          // inclinada, 18/11 — o vão nem sempre recebe cópia do default).
          tilt_deg: num((node.params || {}).angulo_deg != null ? node.params.angulo_deg : (acc.params || {}).angulo_deg)
        });
      }
    }

    function emitContent(node, box, boxFull) {
      var key = node.content.acc, acc = cat[key];
      if (!acc) return;
      var p = Object.assign({}, acc.params, node.content.params || {});
      var recuo = num(p.recuo_mm);
      // O vão ocupado continua sendo alvo de clique — sem isso não há como
      // selecionar (nem apagar) uma gaveta já inserida.
      voids.push({ nodeId: node.id, box: box, locked: !!node.locked, occupied: true });

      if (acc.forma === 'barra') {
        // Fundo do cabide a 100 mm do topo do vão (era 60): alinhado com o
        // suporte em L do closet canto 90°, que tem 100 mm de altura (Matt,
        // 16/11: "alinha todos os demais cabides com o 100mm também pra ficar
        // tudo alinhado"). O cadastro do agregado manda (migration 300 troca
        // o 60 por 100 lá); este é só o padrão de quem não tem o campo.
        // O 60 ANTIGO FICA GRAVADO NO VÃO: ao inserir o cabide, o Construtor
        // copia os parâmetros padrão pra dentro do vão (setContent, acima) —
        // então módulo de catálogo salvo no Construtor e projeto já montado
        // carregam "60" escrito, e trocar o padrão do agregado não chegava
        // neles (Matt, mesmo dia: "atualizei, troquei o módulo e ainda os
        // cabides não estão alinhados").
        // CONFERIDO NO BANCO (16/11, 3ª rodada, Matt: "confere 100% dos
        // cabides"): o agregado estava com 80, não 60 — por isso a regra "só o
        // 60 vira 100" não pegou. Regra final: 100 é o MÍNIMO (é a altura do
        // suporte em L; cabide mais perto da prateleira que isso desalinha do
        // canto). Valor MAIOR que 100 digitado no vão continua valendo.
        var offCad = num(p.altura_do_topo_mm);
        var off = Math.max(offCad || 100, 100);
        // Vão raso (< 540mm): fixo a 270mm do FUNDO — ver
        // AFASTAMENTO_CABIDE_FUNDO_MM/LIMIAR_CABIDE_CENTRALIZA_MM acima.
        // Vão fundo (>= 540mm): CENTRALIZA (box.d/2), senão sobra vão vazio
        // atrás do cabide. Clampa em box.d só pra não estourar a frente num
        // vão mais raso que o afastamento fixo (defensivo).
        var afastamentoFundo = box.d < LIMIAR_CABIDE_CENTRALIZA_MM
          ? Math.min(num(p.afastamento_fundo_mm) || AFASTAMENTO_CABIDE_FUNDO_MM, box.d)
          : box.d / 2;
        // Comprimento = interno do vão - 8 mm (4 mm de cada lado) — Matt,
        // 2026-10-29: "o desconto certo é interno do móvel -8mm total". Antes
        // era 12 mm de cada lado (-24), o corte saía curto.
        push(node, {
          kind: 'content', accKey: key, label: acc.name, shape_type: 'oval_rod',
          x: box.x + CABIDE_FOLGA_LADO_MM, y: box.y + box.h - off, z: box.z + afastamentoFundo - 15,
          w: box.w - 2 * CABIDE_FOLGA_LADO_MM, h: 30, d: 15
        });
        return;
      }
      if (acc.forma === 'ripas') {
        var passo = Math.max(30, num(p.passo_mm) || 60);
        var espR = num(p.espessura_mm) || 15;
        var n = Math.max(1, Math.floor(box.w / passo));
        var larg = Math.max(12, passo * 0.62);
        for (var i = 0; i < n; i++) {
          push(node, {
            kind: 'content', accKey: key, label: acc.name + ' ' + (i + 1),
            x: box.x + i * passo + (passo - larg) / 2, y: box.y, z: box.z,
            w: larg, h: box.h, d: espR
          });
        }
        return;
      }
      // caixote (gaveta, gaveteiro, cesto, Drawer agregado): N empilhados no
      // vão, SEMPRE alinhados pela FRENTE do vão (Matt, 2026-08-18: "as
      // gavetas ficam alinhadas por trás do módulo, preciso que elas
      // alinhem pela frente do módulo e recuem 2mm pra dentro").
      //
      // z nasce no canto de TRÁS (box.z + recuo — recuo é o parâmetro de
      // sempre, gap opcional em relação ao FUNDO, 0 se não cadastrado) e a
      // peça se estende pra FRENTE por `prof`. Antes `prof` deixava 20mm de
      // folga fixa na FRENTE (box.d - recuo - 20) — com recuo=0 (o caso
      // comum, nenhuma gaveta tem recuo_mm cadastrado) a peça saía ENCOSTADA
      // no fundo e a folga toda sobrava na frente, o oposto do que devia.
      // Trocando a folga fixa da frente pra 2mm, a face frontal da peça
      // sempre cai em `box.z + box.d - 2` — 2mm pra dentro da frente do vão
      // — INDEPENDENTE do valor de `recuo` (recuo só ainda controla a folga
      // do FUNDO, pra quem cadastrar recuo_mm por outro motivo).
      // recuoCaixote é o recuo EFETIVO em relação ao fundo: o maior entre o
      // `recuo_mm` cadastrado (motivo manual do acessório) e a folga de
      // fundo automática (folgaFundo, acima) — nunca os dois somados, senão
      // quem já cadastrasse recuo_mm=20 dobraria pra 40 à toa.
      var recuoCaixote = Math.max(recuo, folgaFundo);
      var qtd = Math.max(1, Math.round(num(p.quantidade) || 1));
      var folgaAltura = qtd > 1 ? FOLGA_CAIXOTE_ALTURA_MULTIPLA_MM : FOLGA_CAIXOTE_ALTURA_UNICA_MM;
      var gap = 3, hCada = (box.h - gap * (qtd - 1)) / qtd;
      // Frente agregada (ver FRENTE_GAVETA_ACCKEY acima) — só pro grupo
      // "Gavetas" do catálogo (gaveta/gaveta_afast/gaveteiro); cesto
      // aramado/cabide/ripado passam por este mesmo bloco de caixote mas
      // não têm frente (são vistos "abertos" de propósito).
      //
      // RETROCOMPATIBILIDADE: projeto salvo ANTES desta mudança pode já ter
      // uma frente_gaveta_externa/interna colocada À MÃO (node.fronts) no
      // MESMO vão da gaveta — o único jeito de ter frente antes de hoje.
      // Sem esta checagem, a frente sintetizada aqui SOMARIA com a manual
      // já salva (2 painéis sobrepostos, preço em dobro). A biblioteca não
      // oferece mais esses 2 slugs pra escolher (fillProjectBuilderLibGrid),
      // então isto só protege quem já tinha salvo — não é um caminho novo.
      var jaTemFrenteGavetaManual = (node.fronts || []).some(function (f) {
        return f.acc === 'frente_gaveta_externa' || f.acc === 'frente_gaveta_interna';
      });
      // Grupo do catálogo (2026-08-20, bug do Matt: "a gaveta entra sem a
      // frente"): o comentário logo acima já previa "gaveta, gaveteiro,
      // cesto, Drawer agregado" passando por este bloco de caixote — mas só
      // gaveta/gaveteiro deviam ganhar frente (cesto/cabide/ripado ficam
      // "abertos" de propósito). O cadastro real deste banco usa o grupo
      // 'Drawers' (inglês) pro agregado child_module_id "Drawer", não
      // 'Gavetas' — o check original só olhava 'Gavetas' e nunca batia com
      // 'Drawers', então TODA gaveta cadastrada assim entrava sem frente
      // nenhuma. 'Gavetas' continua aceito pra quem cadastrar gaveta/
      // gaveta_afast/gaveteiro simples nesse grupo em português.
      var grupoGanhaFrente = acc.group_name === 'Gavetas' || acc.group_name === 'Drawers';
      var frenteAcc = (grupoGanhaFrente && !jaTemFrenteGavetaManual) ? findAccBySlug(cat, FRENTE_GAVETA_ACCKEY) : null;
      var modeloInt = modeloGavetaInterna(acc, p);
      if (modeloInt) {
        emitGavetaInterna(node, key, acc, box, boxFull || box, modeloInt,
          qtd, hCada, gap, folgaAltura, recuoCaixote);
        return;
      }
      var prof = Math.max(120, box.d - recuoCaixote - 2);
      // CAIXOTE DE CIMA MAIS ALTO (2026-11-24, Matt — Gola Base 3 Drawers:
      // "sobe o corpo da gaveta de cima pra corrediça não pegar na de
      // baixo"). node.params.caixote_cima_subir_mm sobe SÓ o caixote da
      // última gaveta do vão (a de cima); a corrediça vai junto (drilling.js
      // fura pela base do caixote). Nunca passa do topo do vão (2 mm de
      // folga). Frente e vão não mudam. Sem o param: nada muda.
      var subirCima = num((node.params || {}).caixote_cima_subir_mm);
      for (var j = 0; j < qtd; j++) {
        var y = box.y + j * (hCada + gap);
        var yCx = y + 4 + GAVETA_CAIXOTE_SUBIR_MM;
        var hCx = Math.max(20, hCada - folgaAltura);
        if (subirCima > 0 && j === qtd - 1) {
          yCx += Math.max(0, Math.min(subirCima, box.y + box.h - 2 - (yCx + hCx)));
        }
        push(node, {
          kind: 'content', accKey: key, label: acc.name + (qtd > 1 ? ' ' + (j + 1) : ''),
          x: box.x + GAVETA_FOLGA_LADO_MM, y: yCx, z: box.z + recuoCaixote,
          w: box.w - 2 * GAVETA_FOLGA_LADO_MM, h: hCx, d: prof,
          opening_type: 'slide_out',
          // folga de CADA lado entre o caixote e a lateral do vão (onde a
          // corrediça fixa) — o modelo Hardwood Dovetail usa pra sair com
          // vão − 12 (module-pieces.js swapDrawerBodyRows)
          folga_corredica_mm: GAVETA_FOLGA_LADO_MM
        });
      }
      if (frenteAcc) {
        // NÃO emite a frente aqui mais (2026-08-21, Matt: "frente de gaveta
        // quando tem divisoria horizontal ou vertical deve reduzir pra dar
        // espaco entre elas... estao pegando uma na outra"). emitContent
        // roda DURANTE resolve(), vão por vão, em ordem — quando o vão A é
        // resolvido, o vão IRMÃO B (do outro lado da mesma divisória/
        // prateleira) pode ainda nem ter sido visitado, então não dá pra
        // saber aqui se ele TAMBÉM vai ganhar frente e, se sim, encolher os
        // dois pra não se sobrepor na divisória — exatamente o mesmo motivo
        // pelo qual a porta comum (migration 132) só emite sua frente numa
        // 2ª passada, depois que a árvore INTEIRA termina (ver comentário
        // grande logo acima de `pendingFronts`/`resolveLateralSharing`).
        // Fix: só GUARDA a receita da frente da gaveta no nó (mesmas contas
        // de sempre: folga PORTA_EXTERNA_* nos 2 lados, folga pequena entre
        // gavetas empilhadas do MESMO caixote) — quem emite de verdade é
        // `resolveGavetaLateralSharing`/`emitGavetaFrontResolvido`, na
        // mesma 2ª passada da porta, já sabendo se o vão irmão (porta OU
        // outra gaveta) também tem frente — ver `nodeGeraFrenteExterna`.
        node._gavetaFrontPending = {
          frenteAcc: frenteAcc, label: acc.name, qtd: qtd, hCada: hCada, gap: gap,
          boxY: box.y, boxZ: box.z, boxD: box.d, esp: esp,
          slideDistanceMm: Math.min(prof * 0.7, 400)
        };
      }
    }

    // GAVETA INTERNA (ver constantes GAVETA_INTERNA_* lá em cima). Mesmo
    // empilhamento de caixotes da gaveta normal (qtd/hCada/gap/folgaAltura
    // vêm de emitContent), só muda Z/largura do caixote e a frente, que sai
    // aqui mesmo (embutida, não precisa esperar a 2ª passada da lateral
    // compartilhada — não colide com vizinho nenhum).
    function emitGavetaInterna(node, key, acc, box, boxFull, modelo, qtd, hCada, gap, folgaAltura, recuoCaixote) {
      var frenteVao = boxFull.z + boxFull.d;   // frente do vão cheio
      var comPorta = modelo === 'com_porta';
      var recuoCaixoteFrente = comPorta
        ? GAVETA_INTERNA_COM_PORTA_CAIXOTE_RECUO_MM
        : 2 + GAVETA_INTERNA_SEM_PORTA_RECUO_EXTRA_MM;
      var zCaixote = box.z + recuoCaixote;
      var prof = Math.max(120, (frenteVao - recuoCaixoteFrente) - zCaixote);
      var lat = comPorta ? GAVETA_INTERNA_COM_PORTA_LATERAL_MM : GAVETA_FOLGA_LADO_MM;
      var afAcc = comPorta ? findAccBySlug(cat, AFASTADOR_ACCKEY) : null;
      if (afAcc) lat = GAVETA_INTERNA_COM_PORTA_LATERAL_MM + AFASTADOR_CAIXOTE_FOLGA_MM;   // caixote 6 mm de cada afastador
      // Frentes primeiro: o caixote de cada gaveta se ancora na frente dela.
      var folga = comPorta ? GAVETA_INTERNA_COM_PORTA_FOLGA_MM : GAVETA_INTERNA_SEM_PORTA_FOLGA_MM;
      var hF = (box.h - folga * 2 - folga * (qtd - 1)) / qtd;
      var acima = GAVETA_INTERNA_CAIXOTE_ACIMA_FRENTE_MM;
      var hCx = Math.max(20, Math.min(hCada - folgaAltura, hF - acima));
      var topoUltimo = box.y + folga + (qtd - 1) * (hF + folga) + acima + hCx;
      var subir = Math.max(0, Math.min(GAVETA_CAIXOTE_SUBIR_MM, box.y + box.h - topoUltimo));
      for (var j = 0; j < qtd; j++) {
        var fy = box.y + folga + j * (hF + folga);
        push(node, {
          kind: 'content', accKey: key, label: acc.name + (qtd > 1 ? ' ' + (j + 1) : ''),
          x: box.x + lat, y: fy + acima + subir, z: zCaixote,
          w: Math.max(60, box.w - lat * 2),
          h: Math.max(20, Math.min(hCada - folgaAltura, hF - acima)), d: prof,
          opening_type: 'slide_out',
          // com porta: os 39 mm incluem o espaçador — superfície da corrediça
          // desconhecida aqui, então não informa (dovetail fica na largura padrão)
          folga_corredica_mm: afAcc ? AFASTADOR_CAIXOTE_FOLGA_MM : (comPorta ? null : lat),
          // Furação da corrediça na lateral (drilling.js collectSlideHoles):
          // a tabela de furos é medida da FRENTE da lateral pensando na
          // gaveta normal (2mm). O caixote sem porta está 25mm mais pra
          // dentro — os furos têm que acompanhar. (O com porta fica a 39mm
          // da lateral, fora do alcance de 30mm do contra-furo: a corrediça
          // vai parafusada no AFASTADOR, que ainda não existe como peça.)
          slide_recuo_extra_mm: comPorta ? (afAcc ? 17.5 : 0) : GAVETA_INTERNA_SEM_PORTA_RECUO_EXTRA_MM   // com afastador: caixote 19,5 - 2 atrás da frente dele
        });
      }

      var frenteAcc = findAccBySlug(cat, FRENTE_GAVETA_INTERNA_ACCKEY);
      if (!frenteAcc) return;   // sem o agregado cadastrado: entra sem frente
      var espF = num(frenteAcc.espessura) || esp;
      var latF = comPorta ? GAVETA_INTERNA_COM_PORTA_LATERAL_MM + (afAcc ? AFASTADOR_FRENTE_FOLGA_MM : 0) : GAVETA_INTERNA_SEM_PORTA_FOLGA_MM;
      var fx = box.x + latF;
      var fw = box.w - latF * 2;
      var fz = comPorta
        ? frenteVao - GAVETA_INTERNA_COM_PORTA_CAIXOTE_RECUO_MM          // encosta no caixote
        : frenteVao - GAVETA_INTERNA_SEM_PORTA_FRENTE_RECUO_MM - espF;   // face a 2mm da frente
      for (var k = 0; k < qtd; k++) {
        push(node, {
          kind: 'front', accKey: frenteAcc.id,
          label: 'Frente da ' + acc.name + (qtd > 1 ? ' ' + (k + 1) : ''),
          x: fx, y: box.y + folga + k * (hF + folga), z: fz,
          w: Math.max(20, fw), h: Math.max(20, hF), d: espF,
          opening_type: 'slide_out',
          slide_distance_mm: Math.min(prof * 0.7, 400)
        });
      }
      // afastadores (DEPOIS do caixote: module-pieces pega o 1º 'content' do vão como caixote)
      if (afAcc) {
        var AF = GAVETA_INTERNA_COM_PORTA_LATERAL_MM, faceFrente = fz + espF;
        [box.x, box.x + box.w - AF].forEach(function (ax, i) {
          push(node, {
            kind: 'content', accKey: afAcc.id, label: 'Afastador ' + (i ? 'direito' : 'esquerdo'),
            x: ax, y: box.y, z: box.z, w: AF, h: box.h, d: Math.max(50, faceFrente - box.z),
            opening_type: 'none', afastador: true
          });
        });
      }
    }

    // Frentes por ÚLTIMO: uma porta pode cobrir só uma faixa de filhos, e pra
    // saber onde ela começa e termina é preciso que as caixas dos filhos já
    // estejam calculadas. Desde 2026-08-20 (migration 132) a EMISSÃO em si
    // (emitFrontsResolvidos) só roda DEPOIS que a árvore INTEIRA terminou de
    // resolver (resolveLateralSharing, chamada depois do resolve(root,...)
    // lá embaixo) — só assim dá pra saber se o vão IRMÃO também tem porta
    // externa na mesma divisória (lateral compartilhada, ver constantes
    // LATERAL_COMPARTILHADA_* acima). Por isso resolve() só EMPILHA aqui.
    var pendingFronts = []; // {node, box, parent, siblingIndex}
    function queueFronts(node, box, parent, siblingIndex) {
      if ((node.fronts || []).length) {
        pendingFronts.push({ node: node, box: box, parent: parent || null, siblingIndex: siblingIndex });
      }
    }

    // Fila IRMÃ de `pendingFronts`, só pra frente de gaveta agregada (ver
    // comentário grande em `emitContent`/`node._gavetaFrontPending` acima) —
    // mesmo motivo, mesma 2ª passada (`resolveGavetaLateralSharing`, chamada
    // logo depois de `resolveLateralSharing`).
    var pendingGavetaFronts = []; // {node, box, parent, siblingIndex}
    function queueGavetaFront(node, box, parent, siblingIndex) {
      if (node._gavetaFrontPending) {
        pendingGavetaFronts.push({ node: node, box: box, parent: parent || null, siblingIndex: siblingIndex });
      }
    }

    // sharing — preenchido por resolveLateralSharing quando um vão IRMÃO
    // também tem front próprio 'externa' (colisão física de sobreposição):
    // { recuaEsquerda: true } no eixo X (divisória vertical — só a porta da
    // direita recua, ganha vista); { empilhada: { vizinhoAcimaBoxY?,
    // vizinhoAbaixoBoxYH? } } no eixo Y (prateleira — a redução é dividida
    // entre as 2 portas do par, ver constantes LATERAL_COMPARTILHADA_*).
    function emitFrontsResolvidos(node, box, sharing) {
      (node.fronts || []).forEach(function (f, fi) {
        var acc = cat[f.acc];
        if (!acc) return;
        var foraLift = liftForaDaFaixa(acc, opts.alturaModuloMm);
        if (foraLift) {
          avisos.push({ tipo: 'lift_fora_da_faixa', accKey: f.acc, nome: acc.name || '', min: foraLift.min, max: foraLift.max, h: foraLift.h });
          return;
        }
        var p = Object.assign({}, acc.params, f.params || {});

        var a = box;
        if (f.from != null && node.children.length) {
          var ks = node.children.slice(f.from, f.to + 1)
            .map(function (k) { return k._boxFull; })
            .filter(Boolean);
          if (ks.length) {
            var x1 = Math.min.apply(null, ks.map(function (k) { return k.x; }));
            var x2 = Math.max.apply(null, ks.map(function (k) { return k.x + k.w; }));
            var y1 = Math.min.apply(null, ks.map(function (k) { return k.y; }));
            var y2 = Math.max.apply(null, ks.map(function (k) { return k.y + k.h; }));
            a = { x: x1, y: y1, z: box.z, w: x2 - x1, h: y2 - y1, d: box.d };
          }
        }
        // Sobreposta a z = fim do vão (protrui pra frente, mesmo que
        // viewer3d.placeFrontGroupInBox já faz). Embutida recua a espessura.
        var z = p.sobrepoe ? a.z + a.d : a.z + a.d - esp;

        // ---- SEM door_position (agregados de antes da migration 132:
        // porta_ext/porta_int/porta_dupla, ou qualquer front cadastrado
        // antes) — POSIÇÃO/TAMANHO continuam byte a byte retrocompatíveis
        // (x/w/h/z abaixo não mudaram). O opening_type de cada folha, porém,
        // foi corrigido em 2026-08-20 (Matt: "as portas abriram mas olha
        // lá como elas estão abrindo e ajusta") — não é uma mudança de
        // comportamento visual PRÉ-EXISTENTE: hinge_side só passou a abrir
        // porta de verdade no 3D HOJE (bug #2, toPieceRows nunca propagava
        // hinge_side pra peça is_module:false), então nenhum projeto nunca
        // viu essa dobradiça abrir antes — não tem "comportamento antigo"
        // pra preservar aqui, só um bug pra corrigir. O array abaixo tinha
        // ['right','left'] com i=0 (folha da ESQUERDA, x menor) recebendo
        // lado='right' — dobradiça da folha esquerda saía encostada na
        // divisória CENTRAL (lado direito DELA) em vez da lateral externa
        // esquerda do vão, e vice-versa pra folha da direita: as duas folhas
        // giravam a dobradiça pro centro e se CRUZAVAM ao abrir em vez de
        // abrir uma pra cada lado. Fix: i=0 (esquerda) = hinge_left, i=1
        // (direita) = hinge_right — dobradiça na lateral EXTERNA de cada
        // folha, abrindo pra fora, uma de cada lado (confirmado no
        // navegador real via Porta Giro Externa 2 folhas, mesmo código do
        // ramo novo abaixo).
        if (!acc.door_position) {
          var folga = num(p.folgas_mm) || 0;
          if (acc.folhas === 2) {
            var wCadaOld = (a.w - folga * 3) / 2;
            ['left', 'right'].forEach(function (lado, i) {
              push(node, {
                kind: 'front', accKey: f.acc, frontIndex: fi, embutida: !p.sobrepoe,
                label: acc.name + ' ' + (i + 1),
                x: a.x + folga + i * (wCadaOld + folga), y: a.y + folga, z: z,
                w: wCadaOld, h: a.h - folga * 2, d: esp,
                opening_type: lado === 'left' ? 'hinge_left' : 'hinge_right'
              });
            });
            return;
          }
          push(node, {
            kind: 'front', accKey: f.acc, frontIndex: fi, embutida: !p.sobrepoe,
            label: acc.name,
            x: a.x + folga, y: a.y + folga, z: z,
            w: a.w - folga * 2, h: a.h - folga * 2, d: esp,
            opening_type: p.lado === 'right' ? 'hinge_right' : 'hinge_left'
          });
          return;
        }

        // ---- MODELO de porta (migration 132): door_position 'externa'/
        // 'interna' + lateral compartilhada + porta giro com folhas
        // automáticas. ----
        // recuaEsquerda (X) — só é true pra porta da DIREITA de um par que
        // se toca (ver comentário nas constantes LATERAL_COMPARTILHADA_*).
        var recuaEsquerda = !!(sharing && sharing.recuaEsquerda);
        var efetiva = a;
        if (recuaEsquerda) {
          efetiva = Object.assign({}, a);
          efetiva.x += LATERAL_COMPARTILHADA_REDUCAO_MM;
          efetiva.w -= LATERAL_COMPARTILHADA_REDUCAO_MM;
          push(node, {
            kind: 'front', accKey: LATERAL_COMPARTILHADA_FILLER_ACCKEY, frontIndex: fi,
            label: 'Vista de preenchimento',
            x: a.x, y: a.y, z: a.z + a.d - LATERAL_COMPARTILHADA_FILLER_MM,
            w: LATERAL_COMPARTILHADA_REDUCAO_MM, h: a.h, d: LATERAL_COMPARTILHADA_FILLER_MM,
            opening_type: 'none'
          });
        }

        var geo;
        if (acc.door_position === 'externa') {
          // empilhada (Y) — sharing.empilhada.vizinhoAcimaBoxY existe quando
          // o vizinho de CIMA também tem porta externa (reduz alturaCima,
          // a sobreposição por cima); .vizinhoAbaixoBoxYH existe quando o
          // vizinho de BAIXO também tem (reduz alturaBaixo). Um vão do meio
          // de uma pilha de 3+ portas tem os dois ao mesmo tempo — cada
          // redução é calculada em cima do PAR correspondente, independente
          // uma da outra. A redução de cada par é dividida ENTRE AS DUAS
          // portas do par (2026-08-20, Matt: "a porta de baixo perde a base
          // da divisoria como batente"/"dividir o espaco entre as duas
          // portas" — ver comentário nas constantes LATERAL_COMPARTILHADA_*
          // acima pro histórico da 1ª versão, assimétrica, que foi trocada
          // por esta). Posições vêm da posição REAL dos vãos vizinhos
          // (`_boxFull`), não de uma constante fixa, porque a espessura da
          // prateleira entre os 2 vãos pode variar por acessório.
          var alturaCima = PORTA_EXTERNA_ALTURA_CIMA_MM;
          var alturaBaixo = PORTA_EXTERNA_ALTURA_BAIXO_MM;
          var emp = sharing && sharing.empilhada;
          if (emp && emp.vizinhoAcimaBoxY != null) {
            // Espessura real da prateleira entre este vão e o de cima.
            var thCima = emp.vizinhoAcimaBoxY - (efetiva.y + efetiva.h);
            var reducaoCima = (PORTA_EXTERNA_ALTURA_CIMA_MM + PORTA_EXTERNA_ALTURA_BAIXO_MM)
              - (thCima - GAP_ENTRE_PORTAS_EMPILHADAS_MM);
            // Metade da redução fica com esta porta (a de baixo do par); a
            // outra metade é aplicada do lado da porta de cima (mesma conta,
            // rodando quando for a vez DELA resolver, com vizinhoAbaixoBoxYH
            // apontando pra este vão). Só ENCOLHE (nunca aumenta) — Math.min
            // trava no valor normal; sem chão em 0 de propósito: se a
            // prateleira for fina o bastante mesmo dividido ao meio, a porta
            // pode precisar recuar até nem alcançar o topo do próprio vão, e
            // é isso mesmo que garante os 4mm — travar em 0 quebraria a
            // garantia do gap.
            alturaCima = Math.min(PORTA_EXTERNA_ALTURA_CIMA_MM, PORTA_EXTERNA_ALTURA_CIMA_MM - reducaoCima / 2);
          }
          if (emp && emp.vizinhoAbaixoBoxYH != null) {
            // Espessura real da prateleira entre este vão e o de baixo.
            var thBaixo = efetiva.y - emp.vizinhoAbaixoBoxYH;
            var reducaoBaixo = (PORTA_EXTERNA_ALTURA_CIMA_MM + PORTA_EXTERNA_ALTURA_BAIXO_MM)
              - (thBaixo - GAP_ENTRE_PORTAS_EMPILHADAS_MM);
            alturaBaixo = Math.min(PORTA_EXTERNA_ALTURA_BAIXO_MM, PORTA_EXTERNA_ALTURA_BAIXO_MM - reducaoBaixo / 2);
          }
          var fxP = frenteExternaX(efetiva, sharing);
          geo = {
            x: fxP.x,
            w: fxP.w,
            y: efetiva.y - alturaBaixo,
            h: efetiva.h + alturaBaixo + alturaCima
          };
          var alvoTopoPorta = topoFrenteAlvo(efetiva.y + efetiva.h);
          if (alvoTopoPorta != null) geo.h = alvoTopoPorta - geo.y;
          else {
            var tg = topoGola(node, efetiva.y + efetiva.h);
            if (tg == null) tg = topoGolaMeio(node, efetiva.y + efetiva.h, efetiva.x, efetiva.x + efetiva.w);
            if (tg != null) geo.h = tg - geo.y;
          }
          var bgP = baseGolaMeio(node, efetiva.y, efetiva.x, efetiva.x + efetiva.w);
          if (bgP != null && bgP > geo.y) { geo.h -= bgP - geo.y; geo.y = bgP; }
          var ajP = ajustaFrentePorNo(node, geo.y, geo.y + geo.h);
          geo.y = ajP[0]; geo.h = ajP[1] - ajP[0];
        } else { // 'interna'
          geo = {
            x: efetiva.x + PORTA_INTERNA_LARGURA_FOLGA_MM,
            w: efetiva.w - PORTA_INTERNA_LARGURA_FOLGA_MM * 2,
            y: efetiva.y + PORTA_INTERNA_ALTURA_FOLGA_MM,
            h: efetiva.h - PORTA_INTERNA_ALTURA_FOLGA_MM * 2
          };
        }

        // Largura de REFERÊNCIA pra decidir 1×2 folhas é a do VÃO (após a
        // redução de lateral compartilhada, mas ANTES da folga externa/
        // interna) — "portas de até 600mm" é sobre o vão que a porta fecha,
        // não sobre o contorno já com sobreposição somada.
        var folhas = folhasEfetivas(acc, efetiva.w, p);
        // vão na faixa em que o cliente escolhe 1 ou 2 folhas — o painel de
        // propriedades (projectDoorSideBlock) mostra o botão "2 portas"
        var folhasOpcao = !!(acc && acc.door_mechanism === 'porta_giro'
          && efetiva.w > PORTA_GIRO_1_FOLHA_ATE_MM && efetiva.w <= PORTA_GIRO_2_FOLHAS_DE_MM);
        if (folhas === 2) {
          // Folga ENTRE as 2 folhas (não é a folga externa/interna de cima,
          // que já foi aplicada no contorno geo inteiro) — cadastro
          // (params.folgas_mm) ou 3mm default.
          var folgaEntreFolhas = num(p.folgas_mm) || 3;
          var wCadaNovo = (geo.w - folgaEntreFolhas) / 2;
          // 2026-08-20 (Matt: "as portas abriram mas olha lá como elas
          // estão abrindo e ajusta") — mesmo bug do ramo antigo acima:
          // ['right','left'] fazia i=0 (folha esquerda, x menor) receber
          // lado='right', ou seja dobradiça na divisória central em vez da
          // lateral externa — as 2 folhas abriam se CRUZANDO no meio em vez
          // de abrir cada uma pro seu lado. Confirmado ao vivo no navegador
          // (Porta Giro Externa, vão >600mm, 2 folhas automáticas). Fix:
          // i=0 (esquerda) = 'left', i=1 (direita) = 'right'.
          ['left', 'right'].forEach(function (lado, i) {
            push(node, {
              kind: 'front', accKey: f.acc, frontIndex: fi, embutida: !p.sobrepoe,
              label: acc.name + ' ' + (i + 1),
              x: geo.x + i * (wCadaNovo + folgaEntreFolhas), y: geo.y, z: z,
              w: wCadaNovo, h: geo.h, d: esp,
              opening_type: openingTypeParaMecanismo(acc, lado),
              folhas: 2, folhas_opcao: folhasOpcao
            });
          });
          return;
        }
        push(node, {
          kind: 'front', accKey: f.acc, frontIndex: fi, embutida: !p.sobrepoe,
          label: acc.name,
          x: geo.x, y: geo.y, z: z,
          w: geo.w, h: geo.h, d: esp,
          opening_type: openingTypeParaMecanismo(acc, p.lado === 'right' ? 'right' : 'left'),
          folhas: 1, folhas_opcao: folhasOpcao
        });
      });
    }

    // Um vão gera front "de verdade" (porta) OU front SINTETIZADA (frente de
    // gaveta agregada, ver `node._gavetaFrontPending` em `emitContent`) — as
    // duas colidem do MESMO jeito físico numa divisória/prateleira comum, e
    // por isso as duas precisam contar como "tenho porta externa" pro vão
    // IRMÃO decidir se recua (2026-08-21, Matt: "frente de gaveta quando tem
    // divisoria horizontal ou vertical deve reduzir pra dar espaco entre
    // elas... estao pegando uma na outra" — até aqui só porta-com-porta
    // considerava o vizinho; porta-com-gaveta e gaveta-com-gaveta nunca
    // recuavam, por isso se sobrepunham). `node._gavetaFrontPending` só
    // existe depois que `resolve()` visitou o nó (emitContent já rodou),
    // então esta função só pode ser chamada na 2ª passada, igual
    // `resolveLateralSharing`/`resolveGavetaLateralSharing` de baixo.
    function nodeGeraFrenteExterna(node) {
      if (!node) return false;
      if (node._gavetaFrontPending) return true;
      return (node.fronts || []).some(function (f) {
        var acc = cat[f.acc];
        return acc && acc.door_position === 'externa';
      });
    }

    // Olha os 2 vãos IRMÃOS de cada lado (mesma divisória X ou mesma
    // prateleira Y) e devolve o mesmo formato `sharing` que
    // `emitFrontsResolvidos`/`emitGavetaFrontResolvido` esperam — extraído
    // de dentro de `resolveLateralSharing` (que só olhava porta) pra
    // `resolveGavetaLateralSharing` (gaveta) poder reusar a MESMA regra
    // (ver constantes LATERAL_COMPARTILHADA_* pro histórico completo da
    // regra). Só o CALLER decide se `siblingIndex`/`parent` fazem sentido
    // pra este nó (vão-folha com front próprio 'externa' ou com gaveta).
    // contorno em X da frente externa: 17 mm de sobreposição de cada lado, ou o
    // que calcSharing mandou (divisória única)
    function frenteExternaX(b, sharing) {
      var m = (sharing && sharing.meioX) || {};
      var e = m.esq != null ? Math.min(PORTA_EXTERNA_LARGURA_FOLGA_MM, m.esq) : PORTA_EXTERNA_LARGURA_FOLGA_MM;
      var d = m.dir != null ? Math.min(PORTA_EXTERNA_LARGURA_FOLGA_MM, m.dir) : PORTA_EXTERNA_LARGURA_FOLGA_MM;
      return { x: b.x - e, w: b.w + e + d };
    }
    // tem frente externa em algum lugar desta coluna? (gaveta/porta dentro de vão dividido conta)
    function colunaTemExterna(n) {
      return !!n && (nodeGeraFrenteExterna(n) || (n.children || []).some(colunaTemExterna));
    }
    // SÓ PRA GAVETA (25/12, Matt: "quando tiver porta, aí tem que ter lateral dupla;
    // quando tem só gaveta, pode ter uma lateral simples"): a dobradiça da fábrica
    // (Cermag reta) é só cobertura total. Módulo com porta não recebe divisoria_unica.
    // DIVISÓRIA ÚNICA: sobe até a divisão em X que cerca este vão (passando por
    // divisões em Y: pedestal de mesa, gaveta rasa) e devolve quanto a frente pode
    // cobrir da chapa de cada lado pra sobrar 4 mm no meio
    function meioDaDivisoria(pai, idx) {
      var p = pai, i = idx;
      while (p && p.splitAxis !== 'x') { i = p._idx; p = p._pai; }
      if (!p || !(p.params || {}).divisoria_unica) return null;
      var b = p.children[i]._boxFull, m = null;
      if (i > 0 && colunaTemExterna(p.children[i - 1])) {
        var e = p.children[i - 1]._boxFull;
        m = { esq: (b.x - (e.x + e.w) - GAP_ENTRE_PORTAS_EMPILHADAS_MM) / 2 };
      }
      if (i < p.children.length - 1 && colunaTemExterna(p.children[i + 1])) {
        m = m || {};
        m.dir = (p.children[i + 1]._boxFull.x - (b.x + b.w) - GAP_ENTRE_PORTAS_EMPILHADAS_MM) / 2;
      }
      return m;
    }
    function calcSharing(parent, siblingIndex) {
      var sharing = null;
      var vizinhoTemExterna = function (i) {
        return nodeGeraFrenteExterna(parent.children[i]);
      };
      if (parent.splitAxis === 'x') {
        // "Sou a porta/gaveta da direita de algum par" = meu vizinho da
        // ESQUERDA (índice anterior) também tem front externo. Regra do
        // Matt: a da direita sempre recua, a da esquerda nunca.
        // DIVISÓRIA ÚNICA (25/12, Matt, ilha de closet: "tem duas laterais
        // internas, deveria ser uma só... as frentes têm que ser diminuídas,
        // sempre 4 mm de afastamento"): params.divisoria_unica no vão dividido
        // = as 2 frentes do par param no meio da divisória com 4 mm entre
        // elas (igual à regra empilhada), sem vista de preenchimento. Sem o
        // param nada muda.
        if ((parent.params || {}).divisoria_unica) {
          // resolvido embaixo (meioDaDivisoria), que também enxerga coluna dividida em altura
        } else if (siblingIndex > 0 && vizinhoTemExterna(siblingIndex - 1)) {
          sharing = { recuaEsquerda: true };
        }
      } else if (parent.splitAxis === 'y') {
        // Empilhada: cada front pode ter um vizinho de CIMA (índice
        // seguinte — y cresce pra cima, ver cabeçalho do arquivo: "canto
        // chão-fundo-esquerda" é o zero) E/OU um vizinho de BAIXO (índice
        // anterior) com front externo próprio — um vão do MEIO de uma
        // pilha de 3+ tem os dois ao mesmo tempo. As DUAS do par dividem a
        // redução entre si (ver constantes LATERAL_COMPARTILHADA_* e
        // emitFrontsResolvidos/emitGavetaFrontResolvido). Aqui só detecta e
        // empacota as posições reais dos vizinhos (`_boxFull`, já setado
        // pra TODO nó antes desta passada); a conta da divisão em si mora
        // em quem EMITE.
        var empilhada = null;
        if (siblingIndex < parent.children.length - 1 && vizinhoTemExterna(siblingIndex + 1)) {
          var vizinhoAcima = parent.children[siblingIndex + 1];
          empilhada = empilhada || {};
          empilhada.vizinhoAcimaBoxY = vizinhoAcima._boxFull.y;
        }
        if (siblingIndex > 0 && vizinhoTemExterna(siblingIndex - 1)) {
          var vizinhoAbaixo = parent.children[siblingIndex - 1];
          empilhada = empilhada || {};
          empilhada.vizinhoAbaixoBoxYH = vizinhoAbaixo._boxFull.y + vizinhoAbaixo._boxFull.h;
        }
        if (empilhada) sharing = { empilhada: empilhada };
      }
      var meio = meioDaDivisoria(parent, siblingIndex);
      if (meio) { sharing = sharing || {}; sharing.meioX = meio; }
      return sharing;
    }

    // Segunda passada, DEPOIS que resolve(root,...) terminou a árvore
    // inteira: só então dá pra olhar o vão IRMÃO (mesma divisória X ou
    // mesma prateleira Y) e saber se ele também tem porta 'externa' — decide
    // quem recua (ver comentário nas constantes LATERAL_COMPARTILHADA_*: só
    // 1 dos 2 vãos de cada par recua, nunca os 2). Só entra nessa conta
    // vão-FOLHA (sem split) cujo PAI divide em X OU em Y, e cujo próprio
    // front já é do sistema novo (door_position==='externa' — agregado de
    // antes da 132 nunca compara, e 'interna' não sobrepõe, não colide).
    function resolveLateralSharing() {
      pendingFronts.forEach(function (ctx) {
        var sharing = null;
        var node = ctx.node, parent = ctx.parent;
        // Árvore de FÁBRICA (NEW Classic, 2026-10-18): porta num vão que tem
        // prateleira dentro (vão dividido) também divide a sobreposição com a
        // porta/gaveta de cima/baixo — sem isso as duas avançam sobre a
        // travessa (pantry com 2 portas, gaveta + porta). Árvore comum:
        // igual a antes (só vão-folha).
        var ehFolha = !(node.splitAxis && node.children.length > 1) || arvoreDeFabrica;
        if (ehFolha && parent && parent.children && parent.children.length > 1) {
          var meuAcc = null;
          (node.fronts || []).forEach(function (f) { if (!meuAcc) meuAcc = cat[f.acc]; });
          if (meuAcc && meuAcc.door_position === 'externa') {
            sharing = calcSharing(parent, ctx.siblingIndex);
          }
        }
        emitFrontsResolvidos(ctx.node, ctx.box, sharing);
      });
    }

    // Irmã de `resolveLateralSharing`, só que pra frente de gaveta agregada
    // (`node._gavetaFrontPending`, ver `emitContent`) — MESMA regra de
    // lateral compartilhada (`calcSharing`, generalizada acima pra também
    // enxergar gaveta como vizinho), só que quem desenha a peça é
    // `emitGavetaFrontResolvido` (precisa repetir o loop de gavetas
    // empilhadas dentro do MESMO caixote, que `emitFrontsResolvidos` não
    // tem). Frente de gaveta é SEMPRE 'externa' (sobrepõe) — não tem o
    // equivalente de door_position 'interna'/sem-modelo, então não precisa
    // do mesmo gate que `resolveLateralSharing` faz em cima de `meuAcc`.
    function resolveGavetaLateralSharing() {
      pendingGavetaFronts.forEach(function (ctx) {
        var parent = ctx.parent;
        var sharing = (parent && parent.children && parent.children.length > 1)
          ? calcSharing(parent, ctx.siblingIndex)
          : null;
        emitGavetaFrontResolvido(ctx.node, ctx.box, sharing);
      });
    }

    // Desenha a(s) frente(s) de UMA gaveta/gaveteiro a partir da receita
    // guardada em `node._gavetaFrontPending` (ver `emitContent`) + o
    // `sharing` calculado por `calcSharing` — mesmas 2 reduções que
    // `emitFrontsResolvidos` aplica pra porta 'externa' (recuo X com vista
    // de preenchimento; recuo Y dividido entre o par empilhado), só que
    // aplicadas nas PONTAS do empilhamento de gavetas do MESMO caixote (só a
    // 1ª instância usa `alturaBaixo`, só a ÚLTIMA usa `alturaCima` — as do
    // MEIO, se houver 3+, continuam com a folga pequena de sempre entre
    // gavetas do mesmo caixote, sem relação nenhuma com o vão vizinho).
    function emitGavetaFrontResolvido(node, box, sharing) {
      var rec = node._gavetaFrontPending;
      if (!rec) return;

      var efetivaX = box.x, efetivaW = box.w;
      if (sharing && sharing.recuaEsquerda) {
        efetivaX = box.x + LATERAL_COMPARTILHADA_REDUCAO_MM;
        efetivaW = box.w - LATERAL_COMPARTILHADA_REDUCAO_MM;
        push(node, {
          kind: 'front', accKey: LATERAL_COMPARTILHADA_FILLER_ACCKEY,
          label: 'Vista de preenchimento',
          x: box.x, y: box.y, z: box.z + box.d - LATERAL_COMPARTILHADA_FILLER_MM,
          w: LATERAL_COMPARTILHADA_REDUCAO_MM, h: box.h, d: LATERAL_COMPARTILHADA_FILLER_MM,
          opening_type: 'none'
        });
      }

      var alturaCima = PORTA_EXTERNA_ALTURA_CIMA_MM;
      var alturaBaixo = PORTA_EXTERNA_ALTURA_BAIXO_MM;
      var emp = sharing && sharing.empilhada;
      if (emp && emp.vizinhoAcimaBoxY != null) {
        var thCima = emp.vizinhoAcimaBoxY - (box.y + box.h);
        var reducaoCima = (PORTA_EXTERNA_ALTURA_CIMA_MM + PORTA_EXTERNA_ALTURA_BAIXO_MM)
          - (thCima - GAP_ENTRE_PORTAS_EMPILHADAS_MM);
        alturaCima = Math.min(PORTA_EXTERNA_ALTURA_CIMA_MM, PORTA_EXTERNA_ALTURA_CIMA_MM - reducaoCima / 2);
      }
      if (emp && emp.vizinhoAbaixoBoxYH != null) {
        var thBaixo = box.y - emp.vizinhoAbaixoBoxYH;
        var reducaoBaixo = (PORTA_EXTERNA_ALTURA_CIMA_MM + PORTA_EXTERNA_ALTURA_BAIXO_MM)
          - (thBaixo - GAP_ENTRE_PORTAS_EMPILHADAS_MM);
        alturaBaixo = Math.min(PORTA_EXTERNA_ALTURA_BAIXO_MM, PORTA_EXTERNA_ALTURA_BAIXO_MM - reducaoBaixo / 2);
      }

      // GAVETEIRO COM TOPO DEFINIDO (2026-10-18, NEW Classic): 2+ gavetas no
      // mesmo vão com node.params.topo_frente_abaixo_casco_mm — as frentes
      // dividem POR IGUAL o espaço entre o rodapé (como sempre) e o topo
      // pedido, com o mesmo gap de 3 mm entre frentes. Sem o param: igual.
      // params.gap_frentes_mm (25/12, Matt: "sempre deixar 4 milímetros, em cima e embaixo"): só nos módulos novos
      var gapFr = num((node.params || {}).gap_frentes_mm) || GAP_ENTRE_FRENTES_GAVETA_MM;
      var distribGav = null;
      if (rec.qtd > 1 && num((node.params || {}).topo_frente_abaixo_casco_mm) > 0 && zona) {
        var yBotG = rec.boxY - alturaBaixo;
        var yTopG = ajustaFrentePorNo({ params: { topo_frente_abaixo_casco_mm: node.params.topo_frente_abaixo_casco_mm } }, 0, 0)[1];
        var hG = (yTopG - yBotG - gapFr * (rec.qtd - 1)) / rec.qtd;
        if (hG > 0) distribGav = { y0: yBotG, h: hG };
      }
      // GAVETEIRO COM BASE DEFINIDA (2026-11-24, Gola Base 3 Drawers): 2+
      // gavetas no vão com node.params.base_frente_acima_casco_mm (e sem o
      // topo acima) — a 1ª frente nasce na base pedida (medida da base do
      // casco) e o topo é o de sempre da última frente (gola de cima, gola do
      // meio, regra da fábrica ou sobreposição normal). As frentes dividem
      // POR IGUAL, com o mesmo gap de 3 mm. Sem o param: nada muda.
      var pBaseG = (node.params || {}).base_frente_acima_casco_mm;
      if (!distribGav && rec.qtd > 1 && pBaseG != null && isFinite(Number(pBaseG)) && zona) {
        var yBotB = zona.y - espCasco + Number(pBaseG);
        var yUlt = rec.boxY + (rec.qtd - 1) * (rec.hCada + rec.gap);
        var yTopB = yUlt + rec.hCada + alturaCima;
        var alvoB = topoFrenteAlvo(box.y + box.h);
        if (alvoB != null) yTopB = alvoB;
        else {
          var tgB = topoGola(node, box.y + box.h);
          if (tgB == null) tgB = topoGolaMeio(node, box.y + box.h, box.x, box.x + box.w);
          if (tgB != null) yTopB = tgB;
        }
        var hB = (yTopB - yBotB - gapFr * (rec.qtd - 1)) / rec.qtd;
        if (hB > 0) distribGav = { y0: yBotB, h: hB };
      }

      var fxG = frenteExternaX({ x: efetivaX, w: efetivaW }, sharing);
      for (var j = 0; j < rec.qtd; j++) {
        var y = rec.boxY + j * (rec.hCada + rec.gap);
        var frenteY0 = (j === 0)
          ? y - alturaBaixo
          : y - rec.gap / 2 + GAP_REAL_GAVETEIRO_MM / 2;
        if (j === 0) { var bgG = baseGolaMeio(node, box.y, box.x, box.x + box.w); if (bgG != null && bgG > frenteY0) frenteY0 = bgG; }
        var frenteY1 = (j === rec.qtd - 1)
          ? y + rec.hCada + alturaCima
          : y + rec.hCada + rec.gap / 2 - GAP_REAL_GAVETEIRO_MM / 2;
        if (j === rec.qtd - 1) {
          var alvoTopoGaveta = topoFrenteAlvo(box.y + box.h);
          if (alvoTopoGaveta != null) frenteY1 = alvoTopoGaveta;
          else {
            var tgG = topoGola(node, box.y + box.h);
            if (tgG == null) tgG = topoGolaMeio(node, box.y + box.h, box.x, box.x + box.w);
            if (tgG != null) frenteY1 = tgG;
          }
          if (rec.qtd === 1) {
            var ajG = ajustaFrentePorNo(node, frenteY0, frenteY1);
            frenteY0 = ajG[0]; frenteY1 = ajG[1];
          }
        }
        if (distribGav) {
          frenteY0 = distribGav.y0 + j * (distribGav.h + gapFr);
          frenteY1 = frenteY0 + distribGav.h;
        }
        push(node, {
          kind: 'front', accKey: rec.frenteAcc.id,
          label: 'Frente da ' + rec.label + (rec.qtd > 1 ? ' ' + (j + 1) : ''),
          x: fxG.x,
          y: frenteY0, z: rec.boxZ + rec.boxD,
          w: fxG.w, h: frenteY1 - frenteY0, d: rec.esp,
          opening_type: 'slide_out',
          slide_distance_mm: rec.slideDistanceMm
        });
      }
    }

    function resolve(node, box, parent, siblingIndex) {
      node._boxFull = box; // não enumerável: a árvore é gravada em JSON e não pode ganhar referência circular
      Object.defineProperty(node, '_pai', { value: parent || null, writable: true, configurable: true, enumerable: false }); Object.defineProperty(node, '_idx', { value: siblingIndex, writable: true, configurable: true, enumerable: false });

      if (node.splitAxis && node.children.length > 1) {
        var acc = cat[node.splitAcc];
        if (!acc) { node._box = box; voids.push({ nodeId: node.id, box: box, locked: !!node.locked }); return; }
        // DIVISÃO DE VÃO SEM PEÇA (2026-12-14, Matt: "preciso uma divisória
        // só do vão, sem nenhuma peça, pra colocar uma gaveta menor e outras
        // maiores embaixo sem divisão em peças"). acc.params.sem_peca: divide
        // o vão com espessura 0 e NÃO emite peça (sem chapa, preço, furo);
        // a fronteira vai em `virtuais` só pro Construtor desenhar/arrastar.
        var semPeca = !!((acc.params || {}).sem_peca);
        var th = semPeca ? 0 : (num(acc.espessura) || espCasco);
        var axis = node.splitAxis;
        var sizes = splitSizes(axis === 'x' ? box.w : box.h, node.children, th);
        // Prateleira regulável: o VÃO gera a grade e a prateleira pousa num furo.
        var npr = node.params || {};
        var grade = (axis === 'y' && acc.prateleira_regulavel)
          ? gradeFurosVao(box, num(npr.faixa_furos_mm), npr.furos_acompanham_recuo ? num(npr.recuo_mm) : 0)
          : null;
        if (grade) sizes = encaixaPrateleirasNosFuros(box, sizes, th, grade.ys) || sizes;
        var consDiv = consumoMax(node, cat, esp, folgaDob);
        node._box = box;
        var cur = axis === 'x' ? box.x : box.y;
        node.children.forEach(function (kid, i) {
          var kb = axis === 'x'
            ? { x: cur, y: box.y, z: box.z, w: sizes[i], h: box.h, d: box.d }
            : { x: box.x, y: cur, z: box.z, w: box.w, h: sizes[i], d: box.d };
          var c = consumoFrente(node, i, cat, esp, folgaDob);
          resolve(kid, Object.assign({}, kb, { d: Math.max(60, kb.d - c) }), node, i);
          cur += sizes[i];
          if (i < node.children.length - 1 && semPeca) {
            virtuais.push(axis === 'x'
              ? { kind: 'split', virtual: true, nodeId: node.id, accKey: node.splitAcc, divIndex: i, x: cur, y: box.y, z: box.z, w: 0, h: box.h, d: box.d }
              : { kind: 'split', virtual: true, nodeId: node.id, accKey: node.splitAcc, divIndex: i, x: box.x, y: cur, z: box.z, w: box.w, h: 0, d: box.d });
          } else if (i < node.children.length - 1) {
            emitDivider(node, acc, axis, cur, box, th, i, consDiv);
            // PRATELEIRA NA LARGURA CHEIA DO MÓVEL (2026-10-18, blind corner:
            // "deixar as prateleiras inteiras na largura do móvel") — o vão
            // da porta divide as prateleiras, mas elas atravessam o lado cego
            // até a outra lateral do casco (zona inteira). Entalhe em volta da
            // stretcher vertical no pós-processo.
            var larguraTotal = axis === 'y' && npr.prateleira_largura_total && zona;
            if (larguraTotal) {
              var spL = out[out.length - 1];
              spL.x = zona.x; spL.w = zona.w; spL._larguraTotal = true;
            }
            // grade ABSOLUTA por enquanto — vira relativa depois do arredondamento
            if (grade) out[out.length - 1]._gradeVao = larguraTotal
              ? { x0: zona.x, x1: zona.x + zona.w, ys: grade.ys, zs: grade.zs }
              : { x0: box.x, x1: box.x + box.w, ys: grade.ys, zs: grade.zs };
            cur += th;
          }
        });
        queueFronts(node, box, parent, siblingIndex);
        return;
      }

      var dentro = Object.assign({}, box, {
        d: Math.max(60, box.d - consumoFrente(node, null, cat, esp, folgaDob))
      });
      node._box = dentro;
      if (node.content) emitContent(node, dentro, box);
      else voids.push({ nodeId: node.id, box: dentro, locked: !!node.locked });
      queueFronts(node, box, parent, siblingIndex);
      queueGavetaFront(node, dentro, parent, siblingIndex);
    }

    resolve(root, zona, null, 0);
    resolveLateralSharing();
    resolveGavetaLateralSharing();
    // FRENTES EMPILHADAS QUE SE TOCAM NA DIVISÓRIA HORIZONTAL (2026-10-25,
    // Matt: "quando tiver divisória horizontal em cima e embaixo ver
    // espaçamento das portas e frentes, porque elas estão pegando umas nas
    // outras. talvez considerar sempre na divisória cobrir só 16.5mm (só nas
    // divisórias)"). A regra do par de portas externas (4 mm no meio, acima)
    // só pega porta × porta de vãos vizinhos; frente de gaveta, porta que
    // cobre faixa de vãos e combinações misturadas escapavam e se
    // sobrepunham. Aqui é a REDE DE SEGURANÇA geral: duas frentes externas
    // no mesmo plano, uma em cima da outra, com menos de 4 mm entre elas (ou
    // sobrepostas), encolhem por igual até sobrar 4 mm — centrados na
    // divisória quando ela existe (Matt corrigiu no mesmo dia: "o
    // espaçamento deve ser de 4mm", não os 16,5 de cobertura). Quem já tem
    // 4 mm (os pares da regra de cima) não é tocado. Só ENCOLHE.
    (function separaFrentesEmpilhadas() {
      var FOLGA_MM = GAP_ENTRE_PORTAS_EMPILHADAS_MM;   // 4 mm
      var frentes = out.filter(function (p) {
        return p.kind === 'front' && !p.embutida && p.accKey !== LATERAL_COMPARTILHADA_FILLER_ACCKEY && p.w > 20 && p.h > 20;
      });
      var divisorias = out.filter(function (p) {
        return p.kind === 'split' && p.h >= 8 && p.h <= 45 && p.w > p.h * 3;
      });
      for (var i = 0; i < frentes.length; i++) {
        for (var j = 0; j < frentes.length; j++) {
          if (i === j) continue;
          var A = frentes[i], B = frentes[j];   // A embaixo, B em cima
          if (!(A.y < B.y)) continue;
          if (Math.abs((A.z + A.d) - (B.z + B.d)) > 25) continue;              // planos diferentes
          var sobreX = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x);
          if (sobreX < 20) continue;                                          // não estão uma sobre a outra
          var topoA = A.y + A.h;
          if (B.y - topoA >= FOLGA_MM - 0.01) continue;                        // já tem os 4 mm
          if (topoA - B.y > Math.min(A.h, B.h) / 2) continue;                  // sobreposição absurda: não é vizinha
          var meio = (topoA + B.y) / 2, folga = FOLGA_MM;
          var div = null, dMin = 1e9;
          divisorias.forEach(function (d) {
            var sx = Math.min(d.x + d.w, A.x + A.w, B.x + B.w) - Math.max(d.x, A.x, B.x);
            if (sx < 20) return;
            var c = d.y + d.h / 2, dd = Math.abs(c - meio);
            if (dd < 40 && dd < dMin) { dMin = dd; div = d; }
          });
          if (div) meio = div.y + div.h / 2;                                  // folga no meio da divisória
          var novoTopoA = meio - folga / 2, novaBaseB = meio + folga / 2;
          if (novoTopoA < topoA && novoTopoA - A.y > 20) A.h = novoTopoA - A.y;
          if (novaBaseB > B.y && (B.y + B.h) - novaBaseB > 20) { B.h = (B.y + B.h) - novaBaseB; B.y = novaBaseB; }
        }
      }
    })();
    // ENTALHE DA PRATELEIRA EM VOLTA DA STRETCHER VERTICAL (2026-10-18, Matt:
    // "as prateleiras deverão receber um recorte pra encaixar nessa travessa
    // vertical... uns 5mm de folga ao redor do stretcher de onde tocar na
    // prateleira"). Recorte 'frente-meio' (mesmo formato do C da gola: y = de
    // onde começa ao longo da LARGURA da prateleira, h = largura do entalhe,
    // d = profundidade a partir da frente) — viewer3d, photoreal e o .ban
    // (drilling.recorteRects) já leem esse formato. Prateleira recuada que
    // nem chega na travessa (base: 100 mm pra dentro) não ganha nada.
    var FOLGA_ENTALHE_STRETCHER_MM = 5;
    var stretchersV = out.filter(function (p) { return p._stretcherV; });
    out.forEach(function (p) {
      if (!p._larguraTotal) return;
      stretchersV.forEach(function (s) {
        if (s.y >= p.y + p.h || s.y + s.h <= p.y) return;
        if (s.x + s.w <= p.x || s.x >= p.x + p.w) return;
        var F = FOLGA_ENTALHE_STRETCHER_MM;
        var nd = (p.z + p.d) - (s.z - F);
        if (!(nd > 0)) return;
        nd = Math.min(nd, p.d - 1);
        var x0 = Math.max(1, s.x - F - p.x);
        var wN = Math.min(p.w - x0 - 1, s.w + 2 * F);
        if (!(wN > 0)) return;
        p.recortes = (Array.isArray(p.recortes) ? p.recortes : []).concat([{
          canto: 'frente-meio', y: Math.round(x0 * 10) / 10, h: Math.round(wN * 10) / 10,
          d: Math.round(nd * 10) / 10, origem: 'stretcher_vertical'
        }]);
      });
    });
    out.forEach(function (p) { delete p._larguraTotal; delete p._stretcherV; });
    // Milímetro inteiro — ver comentário no topo do arquivo.
    out.forEach(function (p) {
      // ARREDONDA AS BORDAS, NÃO posição e tamanho separados (2026-10-15,
      // Matt: lateral divisória "deslocada pra dentro da peça de baixo").
      // Com chapa de 19.5 e vão começando em .5 (zona 95.5), arredondar y e
      // h cada um por si dava base divisória em 541+20 = 561 e a peça de
      // cima começando em 560 — 1 mm enfiada uma na outra (ou 1 mm de
      // folga, conforme o meio-milímetro caísse). Arredondando cada BORDA
      // (início e fim), duas peças que encostam no valor exato continuam
      // encostando no mm inteiro, que é o que a regra do topo do arquivo
      // pede. A espessura pode sair 19 ou 20 em vez de 19.5→20 sempre — o
      // material/E da peça vem da cor, não daqui.
      [['x', 'w'], ['y', 'h'], ['z', 'd']].forEach(function (par) {
        var a = p[par[0]], t = p[par[1]];
        if (!isFinite(a) || !isFinite(t)) { p[par[0]] = Math.round(a); p[par[1]] = Math.round(t); return; }
        var e0 = Math.round(a), e1 = Math.round(a + t);
        p[par[0]] = e0;
        p[par[1]] = (e1 - e0 > 0 || !(t > 0)) ? e1 - e0 : Math.max(1, Math.round(t));
      });
      // Grade de furos do vão (prateleira regulável) em coordenadas
      // ABSOLUTAS do módulo (mesmo referencial de x/y/z da peça). ABSOLUTA de
      // propósito (2ª rodada, 15/10): o portal recorta a profundidade da
      // prateleira contra o casco DEPOIS do build (clipProjectInternalsAgainst
      // Casco muda p.z) — a grade é do VÃO e não pode andar junto. Quem usa
      // converte com a posição ATUAL da peça (furo − offset da peça). O único
      // deslocamento do referencial inteiro (desconto do pé, portal-07
      // projectLayoutRowsForSlot) desloca a grade junto.
      if (p._gradeVao) {
        var gv = p._gradeVao;
        p.linha_furos = { abs: true, xs: [gv.x0, gv.x1], ys: gv.ys.slice(), zs: gv.zs.slice() };
        delete p._gradeVao;
      }
    });
    // porta lift pesada ou larga demais pro HK-XS: sai (ver liftExcedePeso)
    if (num(opts.alturaModuloMm) > 0) {
      for (var li = out.length - 1; li >= 0; li--) {
        var lp = out[li];
        if (lp.kind !== 'front') continue;
        var lx = liftExcedePeso(cat[lp.accKey], opts.alturaModuloMm, lp.w, lp.h, lp.d || esp, opts.liftDensidadeKgM3);
        if (lx) { lx.accKey = lp.accKey; avisos.push(lx); out.splice(li, 1); }
      }
    }
    return { pieces: out, voids: voids, zona: zona, avisos: avisos, virtuais: virtuais };
  }

  // ------------------------------------------------------------------------
  // A PONTE — peça geométrica -> LINHA no formato de module_components
  // ------------------------------------------------------------------------
  // É aqui que a árvore some. A linha devolvida é indistinguível de uma linha
  // vinda de loadRecursivePiecesForModule, então Pricing.calculateAssembly e
  // resolvePiecesForViewer tratam ela como qualquer outra peça.
  //
  // catalogo[accKey].componente = o registro de "components" já carregado
  //   (com labor_types e component_types embutidos, igual a query do portal).
  //
  // catalogo[accKey].child_module_id (+ .module_meta/.child_pieces/
  //   .fixed_depths/.locked_presets/.own_hinge_slide) = ALTERNATIVA a
  //   .componente (migration 103 — MODELO DE PORTA/FRENTE). O agregado não é
  //   uma peça de catálogo, é um MÓDULO INVISÍVEL inteiro usado como peça
  //   aninhada — a "engenharia própria" do modelo (ex: Shaker = montantes +
  //   travessas + painel), resolvida recursivamente ANTES de chegar aqui,
  //   mesmíssimo shape que o branch child_module_id de
  //   loadRecursivePiecesForModule produz em portal.js (module_meta = a linha
  //   de `modules`; child_pieces = o resultado recursivo daquela função).
  //   toPieceRows só CONSOME esse resultado já resolvido — quem decide QUAL
  //   child_module_id vale pra um accKey com is_door_model_slot=true (o
  //   modelo escolhido pelo cliente, ou o is_default da whitelist
  //   module_door_models) é quem MONTA catalogo, não esta função. Ver
  //   docs/modelos-de-porta-frente-spec.md — hoje (2026-08-16) essa resolução
  //   ainda não está ligada: nenhum catalogo real popula child_module_id, o
  //   branch abaixo fica morto até o carregador do catálogo (portal.js)
  //   passar a fazer isso.
  //
  //   Sem .componente NEM .child_module_id o agregado não pode ser usado —
  //   sem peça real não há preço.
  //
  // As fórmulas saem como NÚMERO LITERAL em texto ('864'): o avaliador aceita,
  // e assim a geometria calculada aqui é a palavra final, sem depender de W/H/D
  // do módulo pai.
  // REASSINA id/piece_id em CADA peça de um `child_pieces` (recursivo), com
  // um prefixo ÚNICO POR NÓ DA ÁRVORE (2026-08-19, Matt: "nao tem variavel
  // tamanho no calculo... entao o calculo continua errado" — furação vindo
  // 3× maior numa gaveta via construtor, exatamente o número de vezes que o
  // MESMO agregado de gaveta aparecia no vão).
  //
  // POR QUÊ: um agregado child_module_id (migration 103 — gaveta/porta como
  // MÓDULO inteiro) busca as peças do módulo filho UMA VEZ só
  // (loadRecursivePiecesForModule em ensureAccessoryCatalog/loadProjectBuilderCatalog)
  // e guarda no catálogo (acc.child_pieces). Cada peça ali carrega o id da
  // LINHA de module_components do módulo filho — o MESMO sempre, porque é a
  // mesma consulta no banco. Se esse MESMO agregado aparece 2+ vezes na
  // árvore (2 gavetas do mesmo tipo empilhadas no vão — exatamente o caso
  // "Drawer 1"/"Drawer 2"), toPieceRows cria uma linha-wrapper NOVA e única
  // pra cada instância (id: 'lay:'+nodeId+':'+i, já era assim), mas até aqui
  // as DUAS instâncias apontavam pro MESMO array `acc.child_pieces` — as
  // peças de dentro (BACK/LEFT SIDE/RIGHT SIDE/Stretcher) continuavam com o
  // MESMO id do catálogo nas duas.
  //
  // Drilling.countHolesByPiece e Pricing.processLaborFor agregam furos POR
  // CHAVE (piece.id/piece_id) — dois wrappers diferentes, mas com peças
  // filhas de MESMO id, jogam os furos das duas instâncias na MESMA gaveta
  // do mapa (out[chave] += holes.length, chamado uma vez por instância). Com
  // 3 gavetas iguais no mesmo vão, cada peça acumulava 3×. O preço de chapa/
  // fita/corte não sofria (aqueles são resolvidos e somados por INSTÂNCIA,
  // não por um mapa global keyed por id) — só a furação, que é keyed.
  //
  // O fix: cada NÓ da árvore (cada instância de agregado) recebe sua PRÓPRIA
  // cópia de child_pieces com ids prefixados por row.id (já único por nó) —
  // assim duas gavetas iguais nunca mais colidem na chave, em nenhum dos
  // dois lados (pricing.js calculateAssembly e module-pieces.js
  // resolvePiecesForViewer/Drilling.countHolesByPiece leem os MESMOS objetos
  // desta árvore, então um fix só aqui vale pros dois).
  // 2026-08-19, MESMO DIA — o fix acima (comentário longo) tinha um furo: ele
  // reescreve `cp.id`, mas os itens de `acc.child_pieces` NUNCA TÊM `.id` —
  // vêm de `loadRecursivePiecesForModule` (module-pieces.js), que só grava
  // `piece_id` (a linha de module_components), nunca `id` puro (conferido: a
  // lista fechada de campos do `parts.push({...})` de lá não tem `id`). Então
  // `cp.id` é sempre `undefined`, e TODA peça da gaveta (BACK, LEFT SIDE,
  // RIGHT SIDE, Stretcher…) saía com o MESMO `id` sintético — literalmente
  // `prefix + ':undefined'`, igual pra todas.
  //
  // Consequência (achada 19/08, Matt: furação de LEFT SIDE/RIGHT SIDE saindo
  // menor que o certo e a de Stretcher saindo maior, só quando a gaveta é
  // inserida via Construtor — testado direto no módulo e bateu certo):
  // `Drilling.countHolesByPiece` indexa o mapa por `part.piece_id || part.id`
  // (piece_id primeiro — e piece_id AQUI continua sendo o id ORIGINAL, não
  // prefixado, porque só `id` era reescrito). `Pricing.processLaborFor` lê
  // por `piece.id || piece.piece_id` (id primeiro) — e `id` É o prefixado.
  // Ou seja: o mapa de furos reais é guardado com uma chave, e o preço
  // procura com OUTRA. Nunca bate: toda peça aninhada via Construtor cai no
  // fallback `furos_equivalentes` do cadastro (um número ESTÁTICO por
  // componente), não na contagem real — e como várias peças diferentes hoje
  // compartilham o mesmo componente genérico Flatbord (ver
  // [[peca_generica_e_labor_por_processo]]), várias saem com o MESMO valor
  // errado.
  //
  // Fix: reescrever OS DOIS campos (`id` e `piece_id`), cada um a partir do
  // valor que a peça realmente tinha (fallback pro outro campo quando um
  // estiver ausente) — assim os dois lados (drilling.js e pricing.js), não
  // importa qual campo cada um prefere, leem a MESMA chave prefixada, única
  // por instância de agregado.
  function reidChildPieces(list, prefix) {
    return (list || []).map(function (cp) {
      var baseId = cp.id != null ? cp.id : cp.piece_id;
      var basePieceId = cp.piece_id != null ? cp.piece_id : cp.id;
      var clone = Object.assign({}, cp, {
        id: baseId != null ? prefix + ':' + baseId : cp.id,
        piece_id: basePieceId != null ? prefix + ':' + basePieceId : cp.piece_id
      });
      if (clone.is_module && clone.child_pieces && clone.child_pieces.length) {
        clone.child_pieces = reidChildPieces(clone.child_pieces, prefix);
      }
      return clone;
    });
  }

  // VARIANTE POR PROFUNDIDADE (migration 126, 2026-08-19 — Matt: "quero ter
  // um modelo de gaveta, por que quando troco modelo troca corpo e
  // corredica. entao acho melhor ligarmos via componentes"). Vários
  // agregados podem ser a MESMA oferta pro cliente (um único "Gaveta" no
  // menu — ver o filtro em fillProjectBuilderLibGrid, portal-07-construtor.js,
  // que esconde quem tem depth_variant_of), cada um apontando pra um
  // módulo-corpo DIFERENTE — com a corrediça certa já embutida nele via
  // module_slide_models/own_slide_model (mecanismo que já existia, migration
  // 044/103; nada mudou ali). A escolha de QUAL módulo entra é automática:
  // bate a profundidade REAL do vão (p.d, mm) contra a faixa cadastrada
  // (depth_bracket_min_mm/max_mm) em cada agregado da família.
  //
  // Família = todo agregado cujo depth_variant_of aponta pro mesmo
  // "representante" (o que aparece no menu) + o próprio representante (ele
  // também pode ter faixa própria — ex: a faixa "padrão"). Sem faixa
  // cadastrada em ninguém da família (o caso de sempre, catálogo antigo
  // inteiro), devolve `acc` sem tocar em nada — zero efeito colateral em
  // quem não usa isto. Faixa existe mas nenhuma bate a profundidade deste
  // vão: cai no `acc` original (nunca some a peça por faixa mal cadastrada,
  // erra pro lado de aparecer errado, não de sumir).
  function resolveDepthVariant(acc, catalogo, depthMm) {
    if (!acc) return acc;
    var familyRoot = acc.depth_variant_of || acc.id;
    var sawBracket = false;
    var best = null;
    for (var k in catalogo) {
      var e = catalogo[k];
      if (!e || (e.id !== familyRoot && e.depth_variant_of !== familyRoot)) continue;
      if (e.depth_bracket_min_mm == null && e.depth_bracket_max_mm == null) continue;
      sawBracket = true;
      if (e.depth_bracket_min_mm != null && depthMm < e.depth_bracket_min_mm) continue;
      if (e.depth_bracket_max_mm != null && depthMm > e.depth_bracket_max_mm) continue;
      best = e;
      break;
    }
    if (!sawBracket) return acc;
    return best || acc;
  }

  // Dobradiça padrão = a do agregado de PORTA GIRO (externa primeiro) que
  // tem modelo próprio (own_hinge_slide.hinge do módulo-porta). null se o
  // catálogo não tem nenhuma — aí vale a do módulo, como antes.
  function dobradicaPadraoDoCatalogo(catalogo) {
    var melhor = null;
    Object.keys(catalogo || {}).forEach(function (k) {
      var a = catalogo[k];
      var h = a && a.door_mechanism === 'porta_giro' && a.own_hinge_slide && a.own_hinge_slide.hinge;
      if (!h || h.active === false) return;
      if (!melhor || (a.door_position === 'externa' && melhor.pos !== 'externa')) melhor = { h: h, pos: a.door_position };
    });
    if (melhor) return melhor.h;
    // sem porta giro com dobradiça própria: qualquer frente do catálogo que
    // tenha, menos a de 165° (canto).
    var outra = null;
    Object.keys(catalogo || {}).forEach(function (k) {
      var a = catalogo[k];
      var h = a && a.own_hinge_slide && a.own_hinge_slide.hinge;
      if (!outra && h && h.active !== false && !/165/.test(String(h.name || ''))) outra = h;
    });
    return outra;
  }

  // PÉ NO MESMO NÍVEL DO CONSTRUTOR (21/12, pedido 00066: base da dobradiça 114 mm acima na lateral).
  // O layout congelado no pedido tem Y ABSOLUTO (do chão). Quando a caixa do módulo tem o pé direto na raiz
  // (ex.: "Stretcher · Plastic feets 4 1/2"), quem monta as peças soma o pé de novo — o portal já desconta
  // (projectLayoutRowsForSlot); o ERP (.ban) chama isto antes de toPieceRows. Devolve CÓPIA; sem pé = igual.
  function layoutRelativoAoCorpo(geradas, legH_mm) {
    var leg = Number(legH_mm) || 0;
    if (!leg) return geradas || [];
    return (geradas || []).map(function (p) {
      var q = Object.assign({}, p, { y: (Number(p.y) || 0) - leg });
      if (p.linha_furos && p.linha_furos.abs) q.linha_furos = Object.assign({}, p.linha_furos, { ys: p.linha_furos.ys.map(function (y) { return y - leg; }) });
      return q;
    });
  }

  function toPieceRows(geradas, catalogo) {
    var rows = [];
    (geradas || []).forEach(function (p, i) {
      var acc = catalogo[p.accKey];
      acc = resolveDepthVariant(acc, catalogo, p.d);
      var comp = acc && acc.componente;
      var childModuleId = acc && acc.child_module_id;
      if (!comp && !childModuleId) return;    // sem peça real cadastrada, não gera

      if (comp) {
        var ct = comp.component_types || {};
        var row = Object.assign({}, comp, {
          // id sintético e ESTÁVEL dentro do mesmo layout: shelfQuantities,
          // pieceColorOverrides e selectedOptionalIds são keyed por id.
          id: 'lay:' + p.nodeId + ':' + i,
          // FURAÇÃO DA PEÇA DO CONSTRUTOR (2026-08-16, Matt: "essa divisória
          // deve gerar contra furo inclusive").
          //
          // A linha acima destrói `comp.id` — `id` aqui é o id SINTÉTICO da
          // linha do layout, e precisa ser (shelfQuantities, cores e
          // opcionais são keyed por ele). Só que `component_id` é o ÚNICO
          // caminho que Drilling.furosDaPeca conhece além do programa:
          //   drilling_pattern_id -> holesByPattern
          //   component_id        -> component_drillings
          // Sem ele a divisória entrava na furação como peça MUDA: recebia
          // contra-furo das outras (a caixa dela existe, pieceBox conhece
          // 'free') e nunca propagava nenhum. Era o "programa de furação
          // sumiu aqui" que o comentário do `recortes` logo abaixo cita.
          component_id: comp.id || null,
          // O programa POR USO (migration 105) mora em module_components, e a
          // peça do construtor não passa por lá. Fica lendo do agregado: o
          // catálogo é carregado com select('*'), então no dia em que
          // accessory_types ganhar a coluna isto começa a valer sozinho.
          drilling_pattern_id: acc.drilling_pattern_id || null,
          // Suporte de prateleira POR USO (migration 162): o agregado
          // "Prateleira" liga os 4 furos Ø3 na lateral mesmo que o
          // componente seja a chapa genérica (que não pode ter a flag,
          // senão base/topo/divisória ganhariam furo de suporte também).
          // null no agregado = herda do componente, como sempre foi.
          drill_shelf_support: acc.drill_shelf_support != null ? !!acc.drill_shelf_support : !!comp.drill_shelf_support,
          // PRATELEIRA REGULÁVEL (migration 204, por agregado): a peça não
          // leva furo (drilling.js furosDaPeca), o vão ganha a furação em
          // linha nas laterais, e cada prateleira leva o kit de pinos
          // (support_purchased_item_* do agregado — 4 por prateleira),
          // cobrado em pricing.js mesmo sendo peça fabricada.
          prateleira_regulavel: !!acc.prateleira_regulavel,
          // grade de furos do VÃO (ver gradeFurosVao) — relativa à peça
          linha_furos: p.linha_furos || null,
          // PRATELEIRA DE VIDRO (migration 387): kit de 4 suportes cromados do
          // agregado + furos Ø5 nas laterais (drilling.js) + desenho dos suportes.
          prateleira_vidro: !!(acc.params || {}).prateleira_vidro,
          vidro_folga_mm: (acc.params || {}).prateleira_vidro ? (num((acc.params || {}).vidro_folga_lateral_mm) || 7) : null,
          support_purchased_item_id: (acc.prateleira_regulavel || (acc.params || {}).prateleira_vidro) ? (acc.support_purchased_item_id || null) : (comp.support_purchased_item_id || null),
          support_purchased_item_qty: (acc.prateleira_regulavel || (acc.params || {}).prateleira_vidro) ? (Number(acc.support_purchased_item_qty) || 4) : comp.support_purchased_item_qty,
          reference: p.label || comp.reference,
          quantity: 1,
          labor_cost_per_unit: comp.labor_types ? comp.labor_types.price_per_unit : 0,
          color_role_id: acc.color_role_id || ct.color_role_id || null,
          positioning: ct.positioning || null,
          // VEIO da frente/porta (2026-08-21, Matt: "as frentes estao com
          // veio horizontais, e sao verticais"). Porta e frente de gaveta
          // SEMPRE precisam de veio vertical, independente da proporção
          // W×H — é regra ESTÉTICA de fábrica ("porta e frente têm veio
          // 'vertical' cadastrado", premissa documentada em
          // viewer3d.js:resolveGrainRotate), não física, e não deveria
          // depender de proporção nenhuma. Sem esta linha, `row` (acima,
          // `Object.assign({}, comp, {...})`) herdava `comp.veio` cru do
          // componente vinculado ao acessório de porta/frente escolhido —
          // e a frente/porta SINTETIZADA pelo Construtor (`kind:'front'`,
          // ver emitFrontsResolvidos/emitGavetaFrontResolvido acima) usa
          // `position_role:'free'` (padrão de toda peça da árvore, ver
          // `push()`), que É um dos papéis que `PAPEIS_VEIO_PELO_FORMATO`
          // decide pelo FORMATO quando não há veio cadastrado/travado
          // ('livre'): deita no lado longo. Frente é sempre mais larga que
          // alta -> saía sempre 'horizontal', ao contrário do que a
          // fábrica exige. Trava aqui no código — não depende mais do
          // componente vinculado ter `veio` cadastrado certo no catálogo.
          veio: p.kind === 'front' ? ((acc.params || {}).veio_horizontal ? 'horizontal' : 'vertical') : comp.veio,
          // PAINEL FIXO HORIZONTAL (28/12): o agregado pede veio deitado só
          // nesta peça (default_params.veio_horizontal). `veio_forcado` é o
          // que 3D, render, corte e lote já leem primeiro (applyVeioFrentes).
          veio_forcado: (p.kind === 'front' && (acc.params || {}).veio_horizontal) ? 'horizontal' : null,
          // geometria: literais em mm
          width_formula: String(p.w),
          height_formula: String(p.h),
          depth_formula: String(p.d),
          offset_x_formula: String(p.x),
          offset_y_formula: String(p.y),
          offset_z_formula: String(p.z),
          // 'free' vem DEPOIS do spread de comp — o componente do catálogo tem
          // position_role próprio e ele não vale aqui: a posição já foi
          // calculada pela árvore, em absoluto.
          position_role: 'free',
          opening_type: p.opening_type || 'none',
          // BUG achado 2026-08-20 (Matt: "eu quero que ela abra no ambiente
          // 3d"): esta linha nasce de `Object.assign({}, comp, {...})` —
          // `comp` é a linha CRUA de `components` (Flatbord 4L etc.), que
          // sempre traz hinge_side='none' (default da coluna, migration
          // 013). Só sobrescrevíamos opening_type; hinge_side ficava
          // 'none' de propósito nenhum. Só que viewer3d.resolveHingeSide
          // só lê opening_type pra peça-módulo (is_module=true) — pra
          // peça-componente comum (is_module=false, é O CASO de toda porta
          // do Construtor) ele lê hinge_side, não opening_type. Mesma
          // coisa em drilling.js:collectHingeHoles e
          // pricing.js (custo de dobradiça) — os DOIS só olham
          // part.hinge_side, nunca opening_type. Resultado: toda porta
          // gerada pelo Construtor (não só as de hoje — porta_ext/
          // porta_dupla também, desde sempre) nunca abria no 3D, nunca
          // furava copo de dobradiça e nunca cobrava dobradiça no preço —
          // js/portal-07-construtor.js:2228 já tinha até uma trava
          // pronta pra "sem modelo de dobradiça no slot, zera hinge_side",
          // esperando um campo que nunca chegava preenchido. Corrigido
          // aqui, no ÚNICO lugar que monta a linha.
          // 2026-08-20: basculante/basculante inverso somam 'hinge_top'/
          // 'hinge_bottom' (eixo horizontal, ver openingTypeParaMecanismo
          // acima) — mesmo espírito do fix de hinge_left/right logo acima
          // (comentário grande), só que pros 2 mecanismos novos.
          hinge_side: p.opening_type === 'hinge_left' ? 'left'
            : p.opening_type === 'hinge_right' ? 'right'
            : p.opening_type === 'hinge_top' ? 'top'
            : p.opening_type === 'hinge_bottom' ? 'bottom' : 'none',
          // 2026-11-22 (Matt: "é a mesma soft close que temos, a standard"):
          // basculante superior/inferior é chapa solta — leva a dobradiça
          // PADRÃO (a da Porta Giro do catálogo) na própria peça, pra não
          // depender de o casco ter modelo de dobradiça vinculado.
          own_hinge_model: (p.opening_type === 'hinge_top' || p.opening_type === 'hinge_bottom')
            ? dobradicaPadraoDoCatalogo(catalogo) : null,
          // slide_distance_mm setado (só na frente de gaveta sintetizada por
          // emitContent, ver comentário dela abaixo) é o sinal de "isto é um
          // PAINEL decorativo, não a gaveta de verdade" — NÃO conta corrediça
          // própria (slides_per_unit teria dobrado o custo/furação de
          // corrediça: uma vez no caixote, de novo na frente que só cobre a
          // mesma gaveta por fora). pricing.js (slide_cost) e drilling.js
          // (collectSlideHoles) confiam neste campo pra não tratar a frente
          // como se fosse ela mesma uma gaveta com corrediça própria.
          slides_per_unit: (p.opening_type === 'slide_out' && p.slide_distance_mm == null) ? 2 : 0,
          // Frente de gaveta agregada (2026-08-20) — a frente precisa abrir
          // JUNTO com o caixote da gaveta que ela cobre, mas a distância de
          // abertura genérica de viewer3d.js (Math.min(d*0.7, 0.4)) usa a
          // PRÓPRIA profundidade da peça — certo pro caixote (~500mm de
          // gaveta), errado pra frente (só ~19.5mm de espessura, quase não
          // andaria). emitContent grava aqui a distância JÁ CALCULADA a
          // partir da profundidade do caixote irmão (mesmo vão), em mm —
          // null pra qualquer peça que não seja essa frente sintetizada
          // (cai no cálculo genérico de sempre).
          slide_distance_mm: p.slide_distance_mm != null ? num(p.slide_distance_mm) : null,
          // Gaveta interna sem porta (2026-10-04) — ver emitGavetaInterna.
          slide_recuo_extra_mm: num(p.slide_recuo_extra_mm) || 0,
          shape_type: p.shape_type || comp.shape_type || null,
          tilt_angle_deg: num(p.tilt_deg),
          rotation_y_deg: 0,
          quantity_configurable: false,
          client_optional: false,
          client_optional_default_on: false,
          visibility_dimension: null,
          visibility_min_mm: null,
          visibility_max_mm: null,
          client_color_configurable: false,
          client_dimension_configurable: false,
          is_module: false,
          // ENTALHE DERIVADO (2026-08-16). A peça do construtor que cruza uma
          // peça de casco marcada `abre_recorte` (gola, toe 4½) recebe o
          // recorte em `p.recortes`, calculado em portal.js. Sem esta linha o
          // campo morria aqui: a linha é montada com lista FECHADA de campos,
          // o mesmo lugar onde o programa de furação já sumiu uma vez.
          recortes: Array.isArray(p.recortes) ? p.recortes : null,
          // Gola do meio (2026-10-08): abre o C nas laterais do casco
          // (module-pieces.js aplicarRecorteCascoNasLaterais) e junta com o
          // vizinho encostado no 3D.
          recorte_casco: p.recorte_casco || null,
          auto_join_adjacent: p.auto_join ? true : null,
          auto_join_explicit: !!p.auto_join,
          join_max_length_mm: 2700,
          // rastro pra interface (a árvore que gerou esta linha)
          _layoutNodeId: p.nodeId,
          _layoutKind: p.kind
        });
        rows.push(row);
        return;
      }

      // Peça-módulo (MODELO de porta/frente, migration 103) — mesmo shape do
      // branch child_module_id de loadRecursivePiecesForModule (portal.js),
      // só que a geometria vem da árvore de vãos (literal em mm) em vez de
      // width_formula_override/offset_*_mm de uma linha de module_components.
      var meta = acc.module_meta || {};
      var lp = acc.locked_presets || {};
      var hs = acc.own_hinge_slide || {};
      var rowId = 'lay:' + p.nodeId + ':' + i;
      rows.push(Object.assign({}, meta, {
        id: rowId,
        is_module: true,
        reference: p.label || meta.name || null,
        position_role: 'free',
        color_role_id: acc.color_role_id || null,
        opening_type: p.opening_type || 'none',
        // FRENTE de gaveta com modelo (Shaker Panel, 2026-12-03) vira peça-
        // módulo também: slide_distance_mm = "é só o painel da frente" — não
        // conta corrediça de novo (mesma regra da linha-componente acima).
        slides_per_unit: (p.opening_type === 'slide_out' && p.slide_distance_mm == null) ? 2 : 0,
        slide_distance_mm: p.slide_distance_mm != null ? num(p.slide_distance_mm) : null,
        // Gaveta interna sem porta (2026-10-04) — ver emitGavetaInterna.
        slide_recuo_extra_mm: num(p.slide_recuo_extra_mm) || 0,
        folga_corredica_mm: p.folga_corredica_mm != null ? num(p.folga_corredica_mm) : null,
        tilt_angle_deg: num(p.tilt_deg),
        rotation_y_deg: 0,
        width_formula: String(p.w),
        height_formula: String(p.h),
        depth_formula: String(p.d),
        offset_x_formula: String(p.x),
        offset_y_formula: String(p.y),
        offset_z_formula: String(p.z),
        quantity: 1,
        quantity_configurable: false,
        client_optional: false,
        client_optional_default_on: false,
        visibility_dimension: null,
        visibility_min_mm: null,
        visibility_max_mm: null,
        client_dimension_configurable: false,
        client_color_configurable: false,
        fixed_depths: acc.fixed_depths || [],
        locked_width_presets: lp.width || [],
        locked_height_presets: lp.height || [],
        locked_depth_presets: lp.depth || [],
        locked_width_preset_options: lp.widthLabeled || [],
        locked_height_preset_options: lp.heightLabeled || [],
        locked_depth_preset_options: lp.depthLabeled || [],
        is_decoration: !!lp.is_decoration,
        own_hinge_model: hs.hinge || null,
        own_slide_model: hs.slide || null,
        // Todos os modelos de corrediça vinculados (migration 127) — espelha
        // js/module-pieces.js loadRecursivePiecesForModule, mesmo campo.
        // Pricing.pickSlideModelByDepth escolhe o certo pela profundidade.
        own_slide_models: hs.slides || [],
        own_width_min_mm: lp.ownWidthMinMm != null ? lp.ownWidthMinMm : null,
        own_width_max_mm: lp.ownWidthMaxMm != null ? lp.ownWidthMaxMm : null,
        own_height_min_mm: lp.ownHeightMinMm != null ? lp.ownHeightMinMm : null,
        own_height_max_mm: lp.ownHeightMaxMm != null ? lp.ownHeightMaxMm : null,
        own_depth_min_mm: lp.ownDepthMinMm != null ? lp.ownDepthMinMm : null,
        own_depth_max_mm: lp.ownDepthMaxMm != null ? lp.ownDepthMaxMm : null,
        module_name: meta.name || null,
        // REASSINADO POR INSTÂNCIA (2026-08-19) — ver comentário de
        // reidChildPieces acima. Sem isso, 2+ gavetas iguais no mesmo vão
        // colidiam na chave de furação (Drilling.countHolesByPiece/
        // Pricing.processLaborFor) e a furação saía multiplicada pelo número
        // de instâncias.
        child_pieces: reidChildPieces(acc.child_pieces || [], rowId),
        // rastro pra interface (a árvore que gerou esta linha)
        _layoutNodeId: p.nodeId,
        _layoutKind: p.kind
      }));
    });
    return rows;
  }

  // ------------------------------------------------------------------------
  // VALIDAÇÃO — os limites são CADASTRO, não constante
  // ------------------------------------------------------------------------
  // limites = {
  //   chapa:  {largura, comprimento},         // por cor (migration 063)
  //   maquina:{largura, comprimento},         // mesa da furadeira
  //   porPeca:{ <chave>: {minW,maxW,minH,maxH,minD,maxD, fura, veio, obs} }
  // }
  // Duas famílias independentes e vence a mais apertada:
  //   (A) limite próprio da peça — manuseio, empeno, ferragem
  //   (B) caber no material E na máquina — e são coisas DIFERENTES: uma peça
  //       pode caber folgada na chapa e não entrar na mesa da furadeira.
  // veio: 'livre' segue o lado longo (é o caso do FUNDO — passou da largura
  // da chapa, o veio deita e o outro lado passa a ser o limitado);
  // 'vertical'/'horizontal' é exigência estética e não tem jeitinho.
  function validar(pecas, limites) {
    var probs = [];
    var chapa = (limites && limites.chapa) || null;
    var maq = (limites && limites.maquina) || null;
    var porPeca = (limites && limites.porPeca) || {};

    // TRADUÇÃO COM REDE DE SEGURANÇA (2026-08-18) — este arquivo roda no portal
    // (que carrega js/i18n.js) E no ERP (que não carrega, ver cabeçalho do
    // i18n.js). Sem I18n, cai no texto em português de sempre.
    var tr = function (chave, vars, padrao) {
      if (typeof I18n !== 'undefined' && I18n && I18n.t) {
        var v = I18n.t(chave, vars);
        if (v !== chave) return v;
      }
      return padrao;
    };
    (pecas || []).forEach(function (p) {
      if (p.shape_type === 'oval_rod') { p.veio = null; return; }
      var lim = porPeca[p.accKey] || porPeca[p.position_role] || {};
      var nome = p.label || p.accKey || p.position_role;

      [['largura', 'w', 'W', 'layout.dim_width'], ['altura', 'h', 'H', 'layout.dim_height'], ['profundidade', 'd', 'D', 'layout.dim_depth']].forEach(function (t) {
        var v = p[t[1]], mx = lim['max' + t[2]], mn = lim['min' + t[2]];
        var dim = tr(t[3], null, t[0]);
        if (mx && v > mx) probs.push({ peca: nome, nodeId: p.nodeId, grave: true,
          msg: tr('layout.err_above_max', { peca: nome, dim: dim, v: Math.round(v), mx: mx },
            nome + ': ' + t[0] + ' ' + Math.round(v) + ' passa do máximo ' + mx + 'mm')
            + (lim.obs ? ' (' + lim.obs + ')' : '') });
        if (mn && v < mn) probs.push({ peca: nome, nodeId: p.nodeId, grave: true,
          msg: tr('layout.err_below_min', { peca: nome, dim: dim, v: Math.round(v), mn: mn },
            nome + ': ' + t[0] + ' ' + Math.round(v) + ' está abaixo do mínimo ' + mn + 'mm') });
      });

      p.fura = lim.fura !== false;
      var cur = Math.min(p.w, p.h), lon = Math.max(p.w, p.h);

      if (maq && p.fura) {
        if (cur > maq.largura) probs.push({ peca: nome, nodeId: p.nodeId, grave: true,
          msg: tr('layout.err_drill_table_width', { peca: nome, w: Math.round(p.w), h: Math.round(p.h), c: Math.round(cur), l: maq.largura },
            nome + ': ' + Math.round(p.w) + '×' + Math.round(p.h)
            + ' leva furação e não entra na furadeira (lado curto ' + Math.round(cur)
            + ' > ' + maq.largura + 'mm de mesa)') });
        else if (lon > maq.comprimento) probs.push({ peca: nome, nodeId: p.nodeId, grave: true,
          msg: tr('layout.err_drill_table_length', { peca: nome, n: Math.round(lon), c: maq.comprimento },
            nome + ': ' + Math.round(lon) + 'mm leva furação e passa do comprimento da furadeira ('
            + maq.comprimento + 'mm)') });
      }

      // VEIO DO CADASTRO preservado pro DESENHO (2026-09-22). Daí pra baixo
      // `p.veio` vira o veio da MÁQUINA — quando o cadastro diz 'livre', o
      // lado longo manda — e é isso que plano de corte, preço e .ban
      // precisam. O 3D precisa do contrário (o que está no CADASTRO), senão
      // a peça vira a textura sozinha ao ser redimensionada; ver
      // resolveGrainRotate em js/viewer3d.js. Grava UMA vez só: validar()
      // roda de novo a cada edição e na 2ª vez `p.veio` já seria o valor da
      // máquina.
      if (p.veio_declarado === undefined) p.veio_declarado = p.veio || null;
      if (!chapa) { p.veio = lim.veio || null; return; }
      var exig = lim.veio || 'livre';
      if (exig === 'livre') {
        p.veio = p.w >= p.h ? 'horizontal' : 'vertical';
        if (cur > chapa.largura) probs.push({ peca: nome, nodeId: p.nodeId, grave: true,
          msg: tr('layout.err_sheet_no_fit', { peca: nome, w: Math.round(p.w), h: Math.round(p.h), c: Math.round(cur), l: chapa.largura },
            nome + ': ' + Math.round(p.w) + '×' + Math.round(p.h)
            + ' não cabe na chapa em nenhum sentido (lado curto ' + Math.round(cur)
            + ' > ' + chapa.largura + 'mm)') });
        else if (lon > chapa.comprimento) probs.push({ peca: nome, nodeId: p.nodeId, grave: true,
          msg: tr('layout.err_sheet_too_long', { peca: nome, n: Math.round(lon), c: chapa.comprimento },
            nome + ': ' + Math.round(lon) + 'mm é mais comprido que a chapa ('
            + chapa.comprimento + 'mm)') });
      } else {
        p.veio = exig;
        var trans = exig === 'vertical' ? p.w : p.h;
        var along = exig === 'vertical' ? p.h : p.w;
        if (trans > chapa.largura) probs.push({ peca: nome, nodeId: p.nodeId, grave: true,
          msg: tr('layout.err_grain_no_fit', { peca: nome, n: Math.round(trans), v: exig, l: chapa.largura },
            nome + ': ' + Math.round(trans) + 'mm com veio ' + exig
            + ' obrigatório não cabe na chapa (' + chapa.largura + 'mm)') });
        else if (along > chapa.comprimento) probs.push({ peca: nome, nodeId: p.nodeId, grave: true,
          msg: tr('layout.err_grain_too_long', { peca: nome, n: Math.round(along), c: chapa.comprimento },
            nome + ': ' + Math.round(along) + 'mm passa do comprimento da chapa ('
            + chapa.comprimento + 'mm)') });
      }
    });
    return probs;
  }

  // Filtro de OFERTA (≠ limite de fabricação): só oferece o agregado se o vão
  // comporta. O mínimo efetivo é o MAIOR entre o do catálogo e o do módulo
  // (module_accessory_options) — um módulo pode ser mais exigente que o
  // catálogo, nunca menos.
  function cabeNoVao(acc, box, porModulo) {
    if (!acc || !box) return false;
    var pm = porModulo || {};
    var mw = Math.max(num(acc.minW), num(pm.min_void_w_mm));
    var mh = Math.max(num(acc.minH), num(pm.min_void_h_mm));
    var md = Math.max(num(acc.minD), num(pm.min_void_d_mm));
    // Vão MÁXIMO (migration 336, 2026-11-22 — porta lift Blum HK-XS só
    // trabalha numa faixa de altura/largura). 0/vazio = sem teto, como sempre.
    var xw = num(acc.maxW), xh = num(acc.maxH);
    if (xw > 0 && box.w > xw) return false;
    if (xh > 0 && box.h > xh) return false;
    return box.w >= mw && box.h >= mh && box.d >= md;
  }

  global.LayoutEngine = {
    newVoid: newVoid,
    serialize: serialize,
    deserialize: deserialize,
    findNode: findNode,
    findParent: findParent,
    applySplit: applySplit,
    applyContent: applyContent,
    applyFront: applyFront,
    modeloGavetaInterna: modeloGavetaInterna,
    bloqueiaGavetaSemPorta: bloqueiaGavetaSemPorta,
    bloqueiaStretcherVertical: bloqueiaStretcherVertical,
    bloqueiaLarguraFixa: bloqueiaLarguraFixa,
    liftForaDaFaixa: liftForaDaFaixa,
    liftExcedePeso: liftExcedePeso,
    largurasFixasDoVao: largurasFixasDoVao,
    vaoAoLadoDeStretcherVertical: vaoAoLadoDeStretcherVertical,
    removeFront: removeFront,
    clearNode: clearNode,
    clearAll: clearAll,
    innerZoneFromParts: innerZoneFromParts,
    splitSizes: splitSizes,
    build: build,
    toPieceRows: toPieceRows,
    layoutRelativoAoCorpo: layoutRelativoAoCorpo,
    validar: validar,
    cabeNoVao: cabeNoVao,
    // Exposta pra UI (js/portal-07-construtor.js) decidir se mostra o
    // toggle 1×2 folhas/lado sem duplicar a regra de largura da porta giro
    // (migration 132) — mesma função que o resolvedor usa internamente.
    folhasEfetivas: folhasEfetivas,
    PORTA_GIRO_1_FOLHA_ATE_MM: PORTA_GIRO_1_FOLHA_ATE_MM,
    PORTA_GIRO_2_FOLHAS_DE_MM: PORTA_GIRO_2_FOLHAS_DE_MM
  };
})(typeof window !== 'undefined' ? window : this);
