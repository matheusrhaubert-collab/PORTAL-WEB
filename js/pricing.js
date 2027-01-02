// Motor de cálculo de preço — LEGNO PORTAL WEB
//
// Regra: o preço do módulo PAI é a soma do cálculo de cada peça, conforme as
// medidas (W, H, D) e a cor escolhidas pelo cliente para o pai. Cada peça tem
// dimensões próprias (por fórmula), área de chapa (m2), metro linear de fita,
// e mão de obra (custo fixo por unidade).
//
// MÓDULO-COMO-COMPONENTE (migration 023): uma "peça" dentro da lista de
// pieces de um módulo pode ser OU um componente de catálogo normal (peça-
// componente) OU outro módulo inteiro usado como sub-montagem (peça-módulo,
// piece.is_module === true, com piece.child_pieces = as peças DESSE módulo
// filho, na mesma forma recursiva). calculateAssembly() resolve isso agora
// numa função SÓ, recursiva, em qualquer profundidade — antes disso existiam
// DUAS funções especiais e paralelas (calculateSubAssembly, chamada só pra
// "modelo de porta"/"modelo de gaveta" via uses_door_style/uses_drawer_type),
// que cobriam só esses dois casos fixos. Essa migration generaliza: uma porta
// Shaker, uma caixa de gaveta, ou qualquer outra sub-montagem agora é só um
// módulo comum (normalmente marcado invisível pro cliente) usado como peça —
// sem código especial nenhum aqui pra cada caso novo.
//
// A responsabilidade de MONTAR essa estrutura de pieces (buscar
// module_components, e para cada linha com child_module_id, buscar
// recursivamente as peças do módulo filho + seus module_fixed_depths, e
// "achatar" tudo isso no formato que calculateAssembly espera) fica na camada
// de carregamento de dados (client.js/portal.js/admin.js) — pricing.js só
// recebe a árvore já montada e calcula em cima dela.

(function (global) {
  'use strict';

  // ---- Avaliador seguro de fórmulas (sem eval) ----
  // Suporta + - * / ( ) números e variáveis. Nunca executa código arbitrário.

  function tokenize(str) {
    const tokens = [];
    let i = 0;
    while (i < str.length) {
      const ch = str[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9.]/.test(ch)) {
        let num = '';
        while (i < str.length && /[0-9.]/.test(str[i])) { num += str[i]; i++; }
        tokens.push({ type: 'num', value: parseFloat(num) });
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        let name = '';
        while (i < str.length && /[A-Za-z0-9_]/.test(str[i])) { name += str[i]; i++; }
        tokens.push({ type: 'var', value: name });
        continue;
      }
      if ('+-*/(),'.includes(ch)) {
        tokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }
      throw new Error(tr('pricing.formula_invalid_char', { ch }, 'Caractere inválido na fórmula: "' + ch + '"'));
    }
    return tokens;
  }

  function Parser(tokens, variables) {
    this.tokens = tokens;
    this.pos = 0;
    this.variables = variables || {};
  }
  Parser.prototype.peek = function () { return this.tokens[this.pos]; };
  // TRADUÇÃO COM REDE DE SEGURANÇA (2026-08-18)
  // Este arquivo roda em DOIS lugares: o portal (que carrega js/i18n.js) e o
  // ERP (que não carrega — ver o cabeçalho do i18n.js). Chamar I18n.t direto
  // aqui derrubaria o ERP com "I18n is not defined" na primeira fórmula
  // inválida. Sem I18n, cai no texto em português, que é o que o ERP sempre
  // mostrou.
  function tr(chave, vars, padrao) {
    if (typeof I18n !== 'undefined' && I18n && I18n.t) {
      const v = I18n.t(chave, vars);
      if (v !== chave) return v;
    }
    return padrao;
  }

  Parser.prototype.next = function () { return this.tokens[this.pos++]; };
  Parser.prototype.expectEnd = function () {
    if (this.pos < this.tokens.length) {
      throw new Error(tr('pricing.formula_unexpected_end', null, 'Fórmula inválida: caracteres inesperados no final.'));
    }
  };
  Parser.prototype.parseExpression = function () {
    let value = this.parseTerm();
    while (this.peek() && this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.next().value;
      const rhs = this.parseTerm();
      value = op === '+' ? value + rhs : value - rhs;
    }
    return value;
  };
  Parser.prototype.parseTerm = function () {
    let value = this.parseUnary();
    while (this.peek() && this.peek().type === 'op' && (this.peek().value === '*' || this.peek().value === '/')) {
      const op = this.next().value;
      const rhs = this.parseUnary();
      value = op === '*' ? value * rhs : value / rhs;
    }
    return value;
  };
  Parser.prototype.parseUnary = function () {
    if (this.peek() && this.peek().type === 'op' && this.peek().value === '-') {
      this.next();
      return -this.parseUnary();
    }
    return this.parsePrimary();
  };
  // FUNÇÕES NA FÓRMULA (2026-09-24). Matt, gaveta de 210 mm (PC-002194):
  // "para gavetas altas... acima de 130 mm coloca mais um minifix no
  // stretcher e consequentemente na lateral. só acima de 130, abaixo mantém
  // igual". Isso é uma linha de furação CONDICIONAL — e a fórmula só tinha
  // + - * / ( ). Entram funções, chamadas como em qualquer planilha:
  //   min(a,b,...)  max(a,b,...)  abs(a)  floor(a)  ceil(a)  round(a)
  //   maior(a,b)  -> 1 se a > b, senão 0     (ex: repetições = maior(H,130))
  //   menor(a,b)  -> 1 se a < b, senão 0
  //   se(cond,a,b)-> a se cond ≠ 0, senão b  (ex: y = se(maior(H,130),H-40,H/2))
  // Nome de função só vale seguido de "(" — variável com o mesmo nome (não
  // há nenhuma hoje) continuaria funcionando sem parêntese.
  const FUNCOES = {
    min: function (a) { return Math.min.apply(null, a); },
    max: function (a) { return Math.max.apply(null, a); },
    abs: function (a) { return Math.abs(a[0]); },
    floor: function (a) { return Math.floor(a[0]); },
    ceil: function (a) { return Math.ceil(a[0]); },
    round: function (a) { return Math.round(a[0]); },
    maior: function (a) { return a[0] > a[1] ? 1 : 0; },
    menor: function (a) { return a[0] < a[1] ? 1 : 0; },
    se: function (a) { return a[0] ? a[1] : (a.length > 2 ? a[2] : 0); }
  };
  Parser.prototype.parseArgs = function () {
    // já consumiu o nome; consome "(" args ")"
    this.next();
    const args = [];
    if (this.peek() && this.peek().type === 'op' && this.peek().value === ')') { this.next(); return args; }
    for (;;) {
      args.push(this.parseExpression());
      const t = this.next();
      if (!t) throw new Error(tr('pricing.formula_unclosed_paren', null, 'Fórmula inválida: parêntese não fechado.'));
      if (t.value === ')') return args;
      if (t.value !== ',') throw new Error(tr('pricing.formula_invalid', null, 'Fórmula inválida.'));
    }
  };
  Parser.prototype.parsePrimary = function () {
    const tok = this.peek();
    if (!tok) throw new Error(tr('pricing.formula_abrupt_end', null, 'Fórmula inválida: fim inesperado.'));
    if (tok.type === 'num') { this.next(); return tok.value; }
    if (tok.type === 'var') {
      this.next();
      const nomeFn = tok.value.toLowerCase();
      const abre = this.peek();
      if (FUNCOES[nomeFn] && abre && abre.type === 'op' && abre.value === '(') {
        const args = this.parseArgs();
        if (!args.length) throw new Error(tr('pricing.formula_invalid', null, 'Fórmula inválida.'));
        return FUNCOES[nomeFn](args);
      }
      if (!(tok.value in this.variables)) {
        throw new Error(tr('pricing.formula_unknown_var', { name: tok.value }, 'Variável desconhecida na fórmula: "' + tok.value + '"'));
      }
      return this.variables[tok.value];
    }
    if (tok.type === 'op' && tok.value === '(') {
      this.next();
      const value = this.parseExpression();
      const close = this.next();
      if (!close || close.value !== ')') throw new Error(tr('pricing.formula_unclosed_paren', null, 'Fórmula inválida: parêntese não fechado.'));
      return value;
    }
    throw new Error(tr('pricing.formula_invalid', null, 'Fórmula inválida.'));
  };

  // ---- Variáveis GLOBAIS de fórmula ----
  // Valores do AMBIENTE do cliente (não da peça/módulo) disponíveis em
  // QUALQUER fórmula — hoje: RODAPE (alias RB) = altura do baseboard da casa
  // em mm (pedido do usuário: posicionar painel/peça a partir do topo do
  // rodapé, ex: Posição Y = "RODAPE"). O portal chama setFormulaGlobals com
  // o valor digitado pelo cliente (roomSettings); admin/client.js usam o
  // padrão 5 1/2" pra pré-visualizar. Merge: a variável local (W,H,D,w,h,d)
  // vence se tiver o mesmo nome.
  // E (2026-09-24) = ESPESSURA da chapa da peça, em mm. Nasceu porque o
  // plywood do Matt tem 18mm e todo o resto 19.5 — e a espessura estava
  // cravada como número nas fórmulas (migrations 101/102: '19.5', 'W-39',
  // 'W-19.5'). A migration 160 troca esses literais por 'E' / '2*E', e
  // calculatePiece/resolvePiecesForViewer/calculateAssembly passam o E REAL
  // da peça (colors.thickness_mm da cor dela, ver thicknessForPiece). Este
  // valor global é só a REDE: qualquer chamador que avalie fórmula sem
  // saber a cor (admin, validação, pré-visualização, pé) recebe 19.5 —
  // exatamente o número que estava escrito na fórmula antes da 160, então
  // pra ele nada muda.
  const DEFAULT_THICKNESS_MM = 19.5;
  let formulaGlobals = { RODAPE: 5.5 * 25.4, RB: 5.5 * 25.4, E: DEFAULT_THICKNESS_MM };
  // ==========================================================================
  // VARIÁVEIS DE IRMÃO (2026-10-06, torre de forno) — Matt: "pai com 3
  // módulos dentro... se eu precisar aumentar o forno pra mais ou menos, ou
  // o aéreo, teria que conseguir". Antes a fórmula de uma peça só enxergava
  // o container (W/H/D) — nunca a peça vizinha. Agora, dentro do MESMO nível
  // (mesmo módulo pai), Wn/Hn/Dn = medida JÁ RESOLVIDA da peça nº n da lista
  // (n = posição na lista de peças do cadastro, 1 = primeira, pela ordem de
  // sort_order — ver `seq` em loadRecursivePiecesForModule). Vale em L/A/P e
  // nas posições X/Y/Z. Ex. torre de forno: 1 = base (slider), 2 = forno
  // (slider), 3 = aéreo com altura "H-H1-H2" e posição Y "H1+H2".
  // Regras: só enxerga peça ACIMA na lista (a de baixo ainda não foi
  // calculada = 0); peça escondida/removida/inexistente = 0. O default 0
  // aqui também faz a validação de fórmula do ERP aceitar H1/H2/... .
  const SIBLING_VAR_MAX = 30;
  for (let i = 1; i <= SIBLING_VAR_MAX; i++) {
    formulaGlobals['W' + i] = 0; formulaGlobals['H' + i] = 0; formulaGlobals['D' + i] = 0;
  }
  // Grava as medidas finais da peça em sibVars (Wn/Hn/Dn) — chamada por
  // calculateAssembly e resolvePiecesForViewer, sempre DEPOIS de todas as
  // travas, pra preço e desenho verem o mesmo número.
  function recordSiblingVars(sibVars, piece, w, h, d) {
    if (!sibVars || !piece || !piece.seq || piece.seq > SIBLING_VAR_MAX) return;
    sibVars['W' + piece.seq] = Number(w) || 0;
    sibVars['H' + piece.seq] = Number(h) || 0;
    sibVars['D' + piece.seq] = Number(d) || 0;
  }
  function setFormulaGlobals(vars) {
    formulaGlobals = Object.assign({}, formulaGlobals, vars || {});
  }

  function evalFormula(expression, variables) {
    if (expression === null || expression === undefined || String(expression).trim() === '') return 0;
    const tokens = tokenize(String(expression));
    const parser = new Parser(tokens, Object.assign({}, formulaGlobals, variables));
    const result = parser.parseExpression();
    parser.expectEnd();
    if (!isFinite(result)) throw new Error(tr('pricing.formula_invalid_result', null, 'Fórmula resultou em valor inválido (divisão por zero?).'));
    return result;
  }

  // ---- Cálculo de dimensões/quantidade por peça ----
  // dims = { W, H, D } dimensões do CONTAINER desta peça (módulo pai, ou
  // corpo do módulo pai já descontado o pé — ver resolveBodyDims; para uma
  // peça dentro de uma peça-módulo, é o W/H/D JÁ RESOLVIDO dessa peça-módulo,
  // não do módulo raiz — é isso que torna o cálculo recursivo).
  // quantityOverride, se informado, substitui piece.quantity (usado por
  // peças com quantidade configurável pelo cliente, ex: prateleiras).
  //
  // dimOverride (migration 036), se informado, substitui width_mm/height_mm/
  // depth_mm calculados pela fórmula — usado por peça-módulo aninhada com
  // "cliente pode configurar as medidas desta peça" ligado (ver
  // client_dimension_configurable em module_components/renderModuleNestedRow
  // no admin). Mesma regra de quantityOverride: quando informado, SEMPRE
  // vale (não é "só se preenchido tudo") — cada eixo (w/h/d) é substituído
  // individualmente, então um dimOverride parcial (ex: só width_mm) ainda
  // deixa os outros dois na fórmula. Aplicado ANTES do cálculo de área/fita
  // (ctx usa w/h/d minúsculo já resolvidos), pra área/fita nunca divergirem
  // do tamanho que o cliente efetivamente escolheu pra peça.
  // ==========================================================================
  // A PEÇA NO PLANO DA MÁQUINA (migration 088)
  // ==========================================================================
  // "Podemos usar a mesma base de peça e só rotacionar depois" (Matt).
  //
  // Pra fábrica, uma peça é sempre ESPESSURA × COMPRIMENTO × LARGURA. É nesse
  // plano que ela é cortada, furada (js/drilling.js machineDims) e fitada. No
  // ambiente ela aparece rotacionada — o comprimento pode ser a altura de uma
  // lateral, a largura de uma prateleira ou a profundidade de um fundo — mas
  // isso é assunto de quem DESENHA, não de quem cadastra.
  //
  // Esta função é a tradução, e mora aqui (e não no viewer3d) porque preço,
  // desenho e plano de corte precisam da MESMA resposta. Se cada um decidisse
  // por conta o que é "o comprimento", a fita cobrada e a fita desenhada
  // divergiriam — e ninguém descobriria até a peça chegar sem acabamento.
  //
  // Devolve também de que EIXO do módulo (w/h/d) cada medida veio, que é o
  // que permite ao 3D pintar a face certa:
  //   tKey  eixo da espessura   — as duas faces grandes, que levam a cor
  //   cKey  eixo do comprimento — atravessado pelos lados da LARGURA
  //   lKey  eixo da largura     — atravessado pelos lados do COMPRIMENTO
  //
  // A última linha é a que engana: os "2 comprimentos" são os lados que MEDEM
  // o comprimento, e pra ir de um ao outro você anda no eixo da largura. Numa
  // prateleira 800(w) × 18(h) × 500(d): comprimento 800 em w, largura 500 em
  // d, e os dois lados fitados são a frente e o fundo — as faces ±Z, que são
  // as perpendiculares a d. Daí lKey ser o eixo dos lados do comprimento.
  function pecaNaMaquina(w, h, d, positioning) {
    const dims = { w: w, h: h, d: d };
    let tKey;
    // Mesma escolha de eixo de splitThickness (viewer3d.js) e
    // splitThicknessAxes (drilling.js): positioning do tipo de componente
    // manda; sem ele, a menor das três é a espessura.
    if (positioning === 'horizontal') tKey = 'h';
    else if (positioning === 'vertical') tKey = 'w';
    else if (positioning === 'vertical_no_plano' || positioning === 'horizontal_no_plano') tKey = 'd';
    else {
      const arr = [w, h, d];
      tKey = ['w', 'h', 'd'][arr.indexOf(Math.min(w, h, d))];
    }
    const resto = ['w', 'h', 'd'].filter(function (k) { return k !== tKey; });
    // Comprimento é o maior dos dois que sobraram — a mesma convenção da
    // lista de corte (C = maior, L = média) e do .ban.
    const maior = dims[resto[0]] >= dims[resto[1]] ? resto[0] : resto[1];
    const menor = maior === resto[0] ? resto[1] : resto[0];
    return {
      espessura: dims[tKey], comprimento: dims[maior], largura: dims[menor],
      tKey: tKey, cKey: maior, lKey: menor
    };
  }

  // ==========================================================================
  // EIXO DO VEIO DA PEÇA (2026-09-24)
  // ==========================================================================
  // Matt, 1º lote real (LT-26-0014), depois de tudo cortado: "surgiram peças
  // com veio trocado. as portas do módulo 11 estão na horizontal e deveriam
  // estar na vertical. painéis que mostram na vertical no projeto foram
  // cortados na horizontal."
  //
  // CAUSA: o plano de corte (erp/js/data-lotes.js, LOTES.sortCutDims) definia
  // COMPRIMENTO = maior medida, e o nesting põe o comprimento sempre no
  // sentido do veio. Ou seja: o veio seguia o LADO LONGO — porta mais larga
  // que alta (377×328) saía com veio deitado; painel "Vertical no Plano" mais
  // largo que alto, idem. O 3D não faz isso: ele lê positioning/veio/papel
  // (viewer3d.resolveGrainRotate, 3 rodadas de pedido do Matt em set/26:
  // "se o painel é horizontal independente do seu tamanho ele deve ter a
  // textura horizontal, mesma regra pro vertical"). Corte e desenho
  // divergiam — e o corte é o que custa chapa.
  //
  // Esta função é a MESMA regra do desenho, traduzida pra "em qual eixo do
  // módulo (w/h/d) o veio corre", pra viajar no breakdown (grain_axis) e o
  // plano de corte orientar comprimento = medida no eixo do veio.
  //
  //   rotate=false no 3D = veio "em pé"  -> eixo h (numa peça DEITADA, eixo d)
  //   rotate=true  no 3D = veio "deitado"-> eixo w (numa LATERAL, eixo d)
  //
  // Precedência (igual ao viewer): papel free/other/baseboard com
  // positioning -> positioning manda; senão `veio` cadastrado
  // ('horizontal'/'vertical'); fundo sem veio -> lado longo (limitação da
  // chapa, pedido explícito pra não mexer); free/other/baseboard sem nada ->
  // eixo fino (peça deitada = deitado, em pé de canto = em pé, no plano =
  // deitado); demais papéis (lateral, base, topo, porta, prateleira) ->
  // positioning do tipo; sem positioning -> o fallback do papel no 3D
  // (lateral = em pé; base/topo/prateleira = deitado — fix 09/10, ver
  // abaixo); resto -> lado longo.
  function grainAxisForPiece(piece, dims) {
    const w = Number(dims && dims.width_mm) || 0;
    const h = Number(dims && dims.height_mm) || 0;
    const d = Number(dims && dims.depth_mm) || 0;
    if (!(w > 0) || !(h > 0) || !(d > 0)) return null;
    const role = (piece && piece.position_role) || 'other';
    const positioning = (piece && piece.positioning) || null;
    const veio = piece && (piece.veio_declarado != null ? piece.veio_declarado : piece.veio);
    const m = pecaNaMaquina(w, h, d, positioning);
    const tKey = m.tKey;
    const eixo = function (rotate) {
      if (rotate === false) return tKey === 'h' ? 'd' : 'h';
      return tKey === 'w' ? 'd' : 'w';
    };
    // VEIO FORÇADO (15/11, veio das frentes por módulo — ver applyVeioFrentes):
    // vence cadastro, positioning e formato.
    if (piece && piece.veio_forcado === 'horizontal') return eixo(true);
    if (piece && piece.veio_forcado === 'vertical') return eixo(false);
    // VEIO DE USO da linha do módulo (module_components.grain_dir, migration
    // 105). 29/11, Matt: bases/prateleiras da asa esquerda do Closet Canto 90°
    // (marcadas 'comprimento' na 300) saíam com o veio na largura no 3D e no
    // corte — só a fita e o .ban liam a marca. 'comprimento' = lado maior
    // (mesma convenção do .ban, drilling.js veioEixo), 'largura' = o outro.
    const gd = piece && piece.grain_dir;
    if (gd === 'comprimento') return m.cKey;
    if (gd === 'largura') return m.lKey;
    const pelaPos = function () {
      if (positioning === 'horizontal' || positioning === 'horizontal_no_plano') return eixo(true);
      if (positioning === 'vertical' || positioning === 'vertical_no_plano') return eixo(false);
      return null;
    };
    const longo = function () { return m.cKey; };
    if ((role === 'free' || role === 'other' || role === 'baseboard') && positioning) {
      const r = pelaPos();
      if (r) return r;
    }
    if (veio === 'horizontal') return eixo(true);
    if (veio === 'vertical') return eixo(false);
    const semVeio = !veio || veio === 'livre';
    if (role === 'back' && semVeio) return longo();
    if ((role === 'free' || role === 'other' || role === 'baseboard') && semVeio) {
      const fino = Math.min(w, h, d);
      if (h === fino) return eixo(true);
      if (w === fino) return eixo(false);
      return eixo(true);
    }
    const r = pelaPos();
    if (r) return r;
    /* PAPEL SEM POSITIONING (2026-10-09, LT-26-0015). Matt: "peças que
       giraram 90 graus... a peça com veio nunca pode girar em hipótese
       nenhuma". Base de 497 de largura × 590 de fundo saiu com o veio de
       frente pra trás. Causa: os tipos de componente dessas peças não têm
       `positioning`, então pelaPos() dava null e caía no lado longo — com
       módulo mais LARGO que fundo o lado longo é a largura e acerta por
       sorte; com módulo ESTREITO (≤ 590) o veio virava. O 3D nunca fez
       isso: em viewer3d.placePart cada papel tem o seu `fallback` fixo em
       resolveGrainRotate — lateral (left/right) = false (veio na altura),
       base/topo/prateleira (bottom/top/shelf) = true (veio na largura).
       Mesma regra aqui, independente do tamanho. Lateral de gaveta
       (drawer_side) continua no lado longo — é o que o 3D mostra (a
       profundidade é sempre a maior medida dela). */
    if (role === 'left' || role === 'right') return eixo(false);
    if (role === 'bottom' || role === 'top' || role === 'shelf') return eixo(true);
    return longo();
  }

  // ==========================================================================
  // MÃO DE OBRA POR PROCESSO (migration 090)
  // ==========================================================================
  // "vamos agregar as labors por processo: um por cutting, um por 2C, outro
  // por 4L, outro por furação" (Matt, 2026-08-11).
  //
  // O ponto é que os quatro processos são DEDUTÍVEIS do que a peça já é —
  // ninguém escolhe mão de obra por componente:
  //   corte    origin != 'comprado'
  //   fita     edge_banding 2 ou 4     (migration 088)
  //   furação  fura != false           (migration 086)
  //
  // Furação por `fura` e não por "tem furo cadastrado" é o que faz as
  // LATERAIS entrarem: elas têm zero furo próprio e recebem tudo por
  // propagação (043/054). Era o pedido literal — "furação direto ou
  // contrafuro".
  //
  // Os preços entram por setProcessLabor, e não por parâmetro, porque são da
  // FÁBRICA e não da peça — mesma natureza do RODAPE em formulaGlobals.
  // Threading mais um argumento por dez chamadas posicionais de
  // calculateModulePrice seria dez chances de esquecer um.
  //
  // Nascem em zero. Peça em processo numa instalação que não configurou os
  // preços sai SEM mão de obra — visível no breakdown (labor_breakdown), que
  // é onde se confere, e melhor do que inventar um número numa tabela de
  // custo.
  let processLabor = {
    corte_peca: 0, corte_m2: 0,   // corte_m2: era corte_metro (perímetro) até 2026-08-15
    fita_passada: 0, fita_metro: 0,
    furacao_peca: 0, furacao_furo: 0,
    usinagem_peca: 0, usinagem_metro: 0,
    duplagem_peca: 0, duplagem_m2: 0   // painel 1 1/2" duplado (migration 385)
  };
  function setProcessLabor(v) {
    processLabor = {
      corte_peca: num(v && v.corte_peca),
      // Aceita corte_m2 (novo) e corte_metro (chamador antigo), pra a troca
      // não zerar o corte em nenhuma tela que ainda não foi atualizada.
      corte_m2: num((v && v.corte_m2) != null && v.corte_m2 !== undefined ? v.corte_m2 : (v && v.corte_metro)),
      fita_passada: num(v && v.fita_passada), fita_metro: num(v && v.fita_metro),
      furacao_peca: num(v && v.furacao_peca), furacao_furo: num(v && v.furacao_furo),
      usinagem_peca: num(v && v.usinagem_peca), usinagem_metro: num(v && v.usinagem_metro),
      duplagem_peca: num(v && v.duplagem_peca), duplagem_m2: num(v && v.duplagem_m2)
    };
  }
  function num(x) { const n = parseFloat(x); return isFinite(n) ? n : 0; }

  // Contagem REAL de furos por peça, publicada pelo chamador antes de pedir o
  // preço (ver Drilling.countHolesByPiece). Vazio = cai no furos_equivalentes
  // do cadastro, que era o único caminho até 2026-08-15.
  //
  // Fica em módulo, e não em parâmetro, pelo mesmo motivo de processLabor: são
  // ~8 pontos que chamam calculateModulePrice, e acrescentar argumento em
  // todos convidaria a esquecer um — e esquecer aqui significa peça cobrando
  // furação errada, em silêncio.
  let holeCounts = null;
  function setHoleCounts(map) { holeCounts = map || null; }
  // COR ESPECIAL (12/12/2026, migration 408 — Matt: "o projeto não sabe o
  // tamanho da chapa, quanto custa nem qual é a cor; cobra chapa inteira e rolo
  // inteiro, quebra de 20%"). A conta de quantas chapas/rolos é do PROJETO
  // inteiro (portal-77-cor-especial.js), não da peça: ela publica aqui, por
  // cor, o custo por m² e por metro de fita que faz a soma das peças fechar
  // exatamente em N chapas inteiras + M rolos inteiros. Sem publicação (ERP,
  // tela de teste) vale o nominal: preço da chapa ÷ área, preço do rolo ÷ metros.
  let especialRates = {};
  function setEspecialRates(map) { especialRates = map || {}; }
  function getEspecialRates() { return especialRates; }
  // 2ª regra (12/12, Matt: "não quero cobrar margem sobre a sobra do
  // material, só no m² utilizado; se sobrar meia chapa, minha margem só
  // sobre o valor usado e só o custo do que sobra"): a peça paga o m²/metro
  // NOMINAL (preço da chapa ÷ área, rolo ÷ metros) e isso leva a margem do
  // módulo como qualquer chapa. A sobra das chapas/rolos inteiros + o seguro
  // de 20% entram FORA da margem, como taxa por m²/metro de peça
  // (rates.pass_m2 / pass_edge_m, já compensada pelo desconto de fábrica no
  // portal-77) — calculateModulePrice soma em especial_fee.
  function especialFeeDoBreakdown(rows, mult) {
    let s = 0;
    (rows || []).forEach(function (r) {
      if (!r) return;
      if (r.is_module) { s += especialFeeDoBreakdown(r.child_breakdown, mult * (Number(r.quantity) || 1)); return; }
      const rt = r.especial_color_id ? especialRates[r.especial_color_id] : null;
      if (!rt) return;
      const q = Number(r.quantity) || 0;
      s += (num(r.area_m2) * num(rt.pass_m2) + num(r.edge_band_m) * num(rt.pass_edge_m)) * q * mult;
    });
    return s;
  }
  function especialNominal(color) {
    const area = num(color.special_sheet_w_mm) * num(color.special_sheet_h_mm) / 1000000;
    const m2 = area > 0 ? num(color.special_sheet_price) / area : num(color.sheet_price_per_m2);
    const rolo = num(color.special_roll_m);
    const edge = rolo > 0 ? num(color.special_roll_price) / rolo : num(color.edge_price_per_linear_m);
    return { m2: m2, edge_m: edge };
  }

  // ======================================================================
  // ITENS COMPRADOS (migration 119) — bucket próprio, margem própria
  // ======================================================================
  // Matt, 2026-08-18: "quero que os itens comprados apareçam no orçamento
  // fábrica junto com os raw materials. e quero ter uma margem especifica
  // pra eles."
  //
  // Duas coisas mudam, e é bom separá-las porque só a segunda mexe no preço:
  //
  //  1. CLASSIFICAÇÃO. O comprado saía somado em `labor_cost` — porque o
  //     preço de compra dele era, literalmente, um labor_type. No relatório
  //     isso jogava ferragem na coluna de mão de obra, que é justamente a
  //     divisão que a fábrica usa pra decidir coisa diferente: matéria-prima
  //     se compra e se estoca, mão de obra é capacidade de máquina e de
  //     gente. Agora vai em `purchased_cost`. O NÚMERO É O MESMO — só troca
  //     de coluna.
  //
  //  2. MARGEM. O comprado passa a poder ter margem própria, vinda de um
  //     perfil de margin_profiles (o mesmo cadastro que família/categoria
  //     usam) apontado em pricing_settings.purchased_margin_profile_id, com
  //     override por item.
  //
  // purchasedMarkup = null é o estado logo depois da migration: o comprado
  // segue com a margem do MÓDULO, centavo por centavo como hoje. Nada muda
  // até alguém escolher o perfil na tela. Isso é de propósito — reclassificar
  // e reprecificar no mesmo deploy deixaria impossível saber qual dos dois
  // mexeu no número, num caminho de preço que já causou regressão em cascata.
  let purchasedMarkup = null;
  function setPurchasedMarkup(m) {
    const n = parseFloat(m);
    purchasedMarkup = (isFinite(n) && n > 0) ? n : null;
  }
  // Margem por ITEM (purchased_items.margin_profile_id -> multiplicador).
  // { [margin_profile_id]: multiplicador }
  let purchasedMarkupByProfile = {};
  function setPurchasedMarkupByProfile(map) { purchasedMarkupByProfile = map || {}; }

  // Ferragem consumida pelo módulo, publicada pelo chamador ANTES de pedir o
  // preço — mesma mecânica (e mesmo motivo) do setHoleCounts. Vem de
  // Hardware.consumoDoModulo, que conta a partir dos furos que o .ban
  // realmente gera. null = catálogo ainda não carregou; [] = carregou e não
  // há ferragem. Os dois são coisas diferentes e o relatório distingue.
  let moduleHardware = null;
  function setModuleHardware(list) { moduleHardware = list || null; }

  // Catálogo de itens comprados, { [purchased_items.id]: item }. Publicado
  // pelo chamador junto com o resto do catálogo.
  //
  // Por que um MAPA aqui em vez de embutir `purchased_items(*)` no select de
  // module_components: o embed é um join declarado no PostgREST e, num banco
  // onde a migration 119 ainda não rodou, ele não falha bonito — derruba a
  // consulta inteira e o módulo carrega SEM PEÇA NENHUMA. Já
  // `piece.purchased_item_id` vem de graça no `components(*)` que já existe,
  // e um id que não resolve neste mapa só cai no preço antigo.
  let purchasedItemsById = {};
  function setPurchasedItems(map) { purchasedItemsById = map || {}; }

  // PORTA LIFT (basculante, dobradiça EM CIMA — hinge_side/opening_type
  // 'top'), 2026-10-24. Matt: "os furos são como na porta de abrir"
  // (dobradiça de copo no topo, quantidade pela LARGURA da porta) e, no
  // mesmo dia, trocou o pistão genérico pelo Blum AVENTOS HK-XS niquelado,
  // "hoje só com puxador" (TIP-ON fica pro futuro). Migration 220.
  //
  // Por porta lift: 1 OU 2 mecanismos HK-XS (2026-11-22, Matt: "opção de 1
  // até 2 se a porta for grande" — antes eram sempre 2) + 1 placa de fixação
  // no corpo (20K5101) e 1 placa na porta (20K4101) POR MECANISMO. O MODELO
  // do mecanismo sai do fator de força da Blum:
  //   FF = altura do módulo (mm) × (peso da porta + 2 × peso do puxador) (kg)
  // e com 2 mecanismos a faixa de cada modelo DOBRA.
  // Quantos: 1 só (de um lado) quando a porta tem até LIFT_UM_LADO_ATE_MM de
  // largura E o FF cabe na faixa de 1 mecanismo; senão 2 (um de cada lado).
  // Ordem da escolha: 1 com folga → 2 com folga → 1 que cobre → 2 que cobre
  // (folga = ≥ 5% acima do mínimo e ≤ 90% do máximo — a Blum pede teste
  // perto dos limites); fora de todos, o mais fraco (abaixo) ou 2 do mais
  // forte (acima) + aviso (lift_warning).
  // Faixas: attrs.pf_min/pf_max do item comprado (ERP), senão as da Blum.
  // Largura-limite de 1 lado: attrs.um_lado_ate_mm de qualquer mecanismo
  // (ERP), senão LIFT_UM_LADO_ATE_MM.
  const LIFT_POR_PORTA_MAX = 2;
  const LIFT_UM_LADO_ATE_MM = 600;
  const LIFT_PUXADOR_KG = 0.3;
  const LIFT_MECANISMOS = [
    { code: 'BLUM-20K1101', min: 200, max: 1000 },
    { code: 'BLUM-20K1301', min: 500, max: 1500 },
    { code: 'BLUM-20K1501', min: 800, max: 1800 }
  ];
  const LIFT_PLACAS = ['BLUM-20K5101', 'BLUM-20K4101'];
  // Nome quando o item ainda não está cadastrado no ERP (migration 220 não
  // rodou) — sem isto o orçamento mostrava só os 3 códigos e parecia que
  // eram 3 mecanismos (Matt, 24/10: "trouxe 6 unidades de HKX, 2 de cada").
  const LIFT_NOMES = {
    'BLUM-20K1101': 'Blum HK-XS 20K1101 — mecanismo lift',
    'BLUM-20K1301': 'Blum HK-XS 20K1301 — mecanismo lift',
    'BLUM-20K1501': 'Blum HK-XS 20K1501 — mecanismo lift',
    'BLUM-20K5101': 'Blum HK-XS 20K5101 — placa de fixação no corpo',
    'BLUM-20K4101': 'Blum HK-XS 20K4101 — placa de fixação na porta'
  };
  let densidadePadraoKgM3 = 700;
  function setDefaultDensity(d) { const n = Number(d); if (n > 0) densidadePadraoKgM3 = n; }
  function itemPorCodigo(code) {
    const alvo = String(code || '').toUpperCase();
    const ids = Object.keys(purchasedItemsById || {});
    for (let i = 0; i < ids.length; i++) {
      const it = purchasedItemsById[ids[i]];
      if (it && it.active !== false && String(it.code || '').toUpperCase() === alvo) return it;
    }
    return null;
  }
  // kh_mm = altura do módulo; pesoPortaKg = 1 porta; qty = nº de portas;
  // larguraPortaMm = largura de 1 porta (sem ela, decide só pelo FF).
  function liftKitFor(kh_mm, pesoPortaKg, qty, larguraPortaMm) {
    const ff = Number(kh_mm || 0) * (Number(pesoPortaKg || 0) + 2 * LIFT_PUXADOR_KG);
    let umLadoAte = LIFT_UM_LADO_ATE_MM;
    const faixas = LIFT_MECANISMOS.map((m) => {
      const it = itemPorCodigo(m.code);
      const a = (it && it.attrs) || {};
      const min = Number(a.pf_min) > 0 ? Number(a.pf_min) : m.min;
      const max = Number(a.pf_max) > 0 ? Number(a.pf_max) : m.max;
      if (Number(a.um_lado_ate_mm) > 0) umLadoAte = Number(a.um_lado_ate_mm);
      return { code: m.code, item: it, lo: min, hi: max };
    });
    const larg = Number(larguraPortaMm) || 0;
    const podeUm = !(larg > umLadoAte);
    const comFolga = (n) => faixas.find((f) => ff >= f.lo * n * 1.05 && ff <= f.hi * n * 0.9);
    const cobre = (n) => faixas.find((f) => ff >= f.lo * n && ff <= f.hi * n);
    let esc = null;
    let porPorta = LIFT_POR_PORTA_MAX;
    const tenta = (n, fn) => { if (!esc) { const f = fn(n); if (f) { esc = f; porPorta = n; } } };
    if (podeUm) tenta(1, comFolga);
    tenta(LIFT_POR_PORTA_MAX, comFolga);
    if (podeUm) tenta(1, cobre);
    tenta(LIFT_POR_PORTA_MAX, cobre);
    let aviso = null;
    if (!esc) {
      const nMin = podeUm ? 1 : LIFT_POR_PORTA_MAX;
      if (ff < faixas[0].lo * nMin) { esc = faixas[0]; porPorta = nMin; aviso = 'lift_abaixo_da_faixa'; }
      else { esc = faixas[faixas.length - 1]; porPorta = LIFT_POR_PORTA_MAX; aviso = 'lift_acima_da_faixa'; }
    }
    const itens = [];
    let custo = 0;
    const poe = (it, code) => {
      const n = porPorta * qty;
      const c = it ? Number(it.purchase_price || 0) * n : 0;
      custo += c;
      itens.push({
        purchased_item_id: it ? it.id : null, code: code,
        purchased_item_name: it ? it.name : (LIFT_NOMES[code] || code), unit: (it && it.unit) || 'un',
        kind: (it && it.kind) || 'acessorio', qty: n, cost: c
      });
    };
    poe(esc.item, esc.code);
    LIFT_PLACAS.forEach((code) => poe(itemPorCodigo(code), code));
    return { itens, custo, ff: Math.round(ff), modelo: esc.code, aviso, mecanismos: porPorta };
  }
  function ehPortaLift(piece) {
    return !!piece && (piece.hinge_side === 'top' || piece.opening_type === 'hinge_top');
  }

  // Custo de mão de obra de UMA unidade da peça, aberto por processo. O
  // detalhe vai pro breakdown de propósito: é o que transforma "quanto custa
  // fitar" e "quantas peças passam na furadeira" em consulta, em vez de
  // estimativa — base do apontamento por máquina.
  // pieceDims = saída de calculatePiece (width_mm/height_mm/depth_mm e
  // edge_band_m já resolvidos). Precisa das medidas REAIS porque a parte
  // variável é toda em cima delas.
  // LED EMBUTIDO (2026-09-30) — GEOMETRIA ÚNICA do LED. Preço (metros de
  // usinagem), 3D (viewer3d), foto (photoreal), .ban (drilling) e a janela
  // do LED (portal-06c, vista 2D) leem TODOS daqui, então o desenho, o
  // arquivo da máquina e o orçamento nunca discordam.
  //
  // 2ª rodada (mesmo dia), Matt: "todas as peças devem poder receber o canal
  // do LED, lateral, fundo..." + "olhando de frente qualquer peça, o LED pode
  // ser horizontal ou vertical e começar e parar onde precisar (a margem das
  // bordas deve ser individual)". Então o LED deixou de ser "na largura da
  // peça deitada, X do fundo" e passou a ser um retângulo na VISTA 2D da peça:
  //
  //   vista (a = horizontal 0..W da esquerda, b = vertical 0..H de cima):
  //     espessura em Y (base/topo/prateleira): vista de CIMA — a = X, b = Z
  //       (fundo em cima, frente embaixo)
  //     espessura em X (laterais): vista pelo lado ESQUERDO — a = Z (fundo à
  //       esquerda, frente à direita), b = altura (cima em cima)
  //     espessura em Z (fundo, porta, rodapé): vista de FRENTE — a = X, b = Y
  //
  //   led = { orientacao: 'h'|'v', face: 'A'|'B', pos_mm, margem_ini_mm,
  //           margem_fim_mm, largura_mm, profundidade_mm, modelo_id, ... }
  //     'h': corre na horizontal da vista, de margem_ini (esquerda) até
  //          W - margem_fim (direita); a borda de cima do rasgo fica a pos_mm
  //          da borda de CIMA da vista.
  //     'v': corre na vertical, de margem_ini (cima) até H - margem_fim
  //          (baixo); a borda esquerda do rasgo fica a pos_mm da ESQUERDA.
  //     face 'A' = lado POSITIVO do eixo da espessura (em cima / lado direito
  //          / frente), 'B' = negativo (embaixo / lado esquerdo / trás).
  //
  // Config da 1ª rodada (face 'superior'|'inferior', dist_fundo_mm,
  // margem_mm) continua valendo — ledNormaliza traduz: era sempre peça
  // deitada, 'h', pos = distância do fundo, margem igual nas duas pontas.
  function ledSplitAxes(w, h, d, positioning) {
    let tKey;
    if (positioning === 'horizontal') tKey = 'h';
    else if (positioning === 'vertical') tKey = 'w';
    else if (positioning === 'vertical_no_plano' || positioning === 'horizontal_no_plano') tKey = 'd';
    else { const arr = [w, h, d]; tKey = ['w', 'h', 'd'][arr.indexOf(Math.min(w, h, d))]; }
    const dims = { w: w, h: h, d: d };
    const rest = ['w', 'h', 'd'].filter(function (k) { return k !== tKey; });
    return { thickness: dims[tKey], faceA: dims[rest[0]], faceB: dims[rest[1]], tKey: tKey, aKey: rest[0], bKey: rest[1] };
  }
  // Eixos da peça no MÓDULO — mesma tabela de drilling.pieceBox (u/v = plano
  // local da furação, t = espessura). sizes = medida em cada eixo do módulo.
  function ledEixos(part) {
    if (!part) return null;
    const s = ledSplitAxes(num(part.width_mm), num(part.height_mm), num(part.depth_mm), part.positioning);
    const role = part.position_role || 'other';
    let tAxis, uAxis, vAxis, faceA = s.faceA, faceB = s.faceB, mirror = null;
    if (role === 'left' || role === 'right') {
      tAxis = 'x'; uAxis = 'y'; vAxis = 'z'; if (role === 'right') mirror = 'v';
    } else if (role === 'drawer_side') {
      tAxis = 'x'; uAxis = 'y'; vAxis = 'z';
      faceA = Math.min(s.faceA, s.faceB); faceB = Math.max(s.faceA, s.faceB);
    } else if (role === 'top' || role === 'bottom' || role === 'countertop' || role === 'shelf') {
      tAxis = 'y'; uAxis = 'x'; vAxis = 'z';
    } else if (role === 'back' || role === 'baseboard') {
      tAxis = 'z'; uAxis = 'x'; vAxis = 'y'; if (part._viradaU) mirror = 'u';
    } else {
      const ax = { w: 'x', h: 'y', d: 'z' };
      tAxis = ax[s.tKey]; uAxis = ax[s.aKey]; vAxis = ax[s.bKey];
    }
    const sizes = {};
    sizes[tAxis] = s.thickness; sizes[uAxis] = faceA; sizes[vAxis] = faceB;
    return { sizes: sizes, tAxis: tAxis, uAxis: uAxis, vAxis: vAxis, mirror: mirror, thickness: s.thickness, faceA: faceA, faceB: faceB };
  }
  // Vista 2D por eixo da espessura. bordas = nome de cada borda da vista
  // (chave de i18n led.edge_*), faces = nome do lado A/B (led.side_*).
  const LED_VISTAS = {
    y: { h: 'x', v: 'z', vInverte: false, nome: 'cima',
      bordas: { esq: 'esquerda', dir: 'direita', cima: 'fundo', baixo: 'frente' }, faces: { A: 'cima', B: 'baixo' } },
    x: { h: 'z', v: 'y', vInverte: true, nome: 'lado',
      bordas: { esq: 'fundo', dir: 'frente', cima: 'cima', baixo: 'baixo' }, faces: { A: 'direita', B: 'esquerda' } },
    z: { h: 'x', v: 'y', vInverte: true, nome: 'frente',
      bordas: { esq: 'esquerda', dir: 'direita', cima: 'cima', baixo: 'baixo' }, faces: { A: 'frente', B: 'tras' } }
  };
  function ledNormaliza(led) {
    if (!led || typeof led !== 'object') return null;
    const out = Object.assign({}, led);
    out.orientacao = led.orientacao === 'v' ? 'v' : 'h';
    out.face = (led.face === 'A' || led.face === 'B') ? led.face : (led.face === 'superior' ? 'A' : 'B');
    const m = led.margem_mm;
    out.pos_mm = Math.max(num(led.pos_mm != null ? led.pos_mm : led.dist_fundo_mm), 0);
    out.margem_ini_mm = Math.max(num(led.margem_ini_mm != null ? led.margem_ini_mm : m), 0);
    out.margem_fim_mm = Math.max(num(led.margem_fim_mm != null ? led.margem_fim_mm : m), 0);
    out.largura_mm = num(led.largura_mm);
    out.profundidade_mm = num(led.profundidade_mm);
    return out;
  }
  // Retângulo do rasgo: na vista (a0..a1 × b0..b1) e nos eixos do módulo
  // (ranges[x|y|z] = [de, até] em mm a partir do canto mínimo da peça,
  // espessura incluída: o rasgo entra `profundidade_mm` pelo lado escolhido).
  // erro: null | 'modelo' | 'espessura' | 'curto' | 'fora'.
  function ledLayout(ledIn, sizes, tAxis) {
    const led = ledNormaliza(ledIn);
    const vi = LED_VISTAS[tAxis];
    if (!led || !sizes || !vi) return null;
    const W = num(sizes[vi.h]), H = num(sizes[vi.v]), T = num(sizes[tAxis]);
    const larg = led.largura_mm, prof = led.profundidade_mm;
    let a0, a1, b0, b1;
    if (led.orientacao === 'v') { a0 = led.pos_mm; a1 = a0 + larg; b0 = led.margem_ini_mm; b1 = H - led.margem_fim_mm; }
    else { a0 = led.margem_ini_mm; a1 = W - led.margem_fim_mm; b0 = led.pos_mm; b1 = b0 + larg; }
    const comprimento = led.orientacao === 'v' ? b1 - b0 : a1 - a0;
    let erro = null;
    if (!(larg > 0) || !(prof > 0)) erro = 'modelo';
    else if (prof >= T) erro = 'espessura';
    else if (!(comprimento > 0)) erro = 'curto';
    else if (a1 > W + 0.01 || b1 > H + 0.01) erro = 'fora';
    const ranges = {};
    ranges[vi.h] = [a0, a1];
    ranges[vi.v] = vi.vInverte ? [H - b1, H - b0] : [b0, b1];
    const lado = led.face === 'A' ? 1 : -1;
    ranges[tAxis] = lado > 0 ? [T - prof, T] : [0, prof];
    return {
      led: led, vista: vi, W: W, H: H, T: T, a0: a0, a1: a1, b0: b0, b1: b1,
      comprimento_mm: Math.max(comprimento, 0),
      eixoComprimento: led.orientacao === 'v' ? vi.v : vi.h,
      eixoLargura: led.orientacao === 'v' ? vi.h : vi.v,
      posMax: Math.max((led.orientacao === 'v' ? W : H) - larg, 0),
      ranges: ranges, lado: lado, erro: erro
    };
  }
  function ledLayoutDaPeca(part, led) {
    const e = ledEixos(part);
    return e ? ledLayout(led || (part && part.led), e.sizes, e.tAxis) : null;
  }
  // VÁRIOS LEDs NA MESMA PEÇA (2026-09-30, 3ª rodada — Matt: "preciso uma
  // linha pra colocar mais de um led, tipo 2 ou mais"). part.led pode ser um
  // objeto (1 LED, formato das rodadas anteriores) ou uma LISTA — ledLista
  // devolve sempre a lista, e todo mundo (preço, .ban, 3D, foto) percorre ela.
  function ledLista(led) {
    if (Array.isArray(led)) return led.filter(function (x) { return x && typeof x === 'object'; });
    return (led && typeof led === 'object') ? [led] : [];
  }
  // metros de rasgo (usinagem por metro no orçamento) — soma de todos
  function ledComprimentoMm(led, part) {
    if (!led || !part) return 0;
    return ledLista(led).reduce(function (tot, um) {
      const L = ledLayoutDaPeca(part, um);
      return tot + ((L && !L.erro) ? L.comprimento_mm : 0);
    }, 0);
  }
  function ledMetros(piece, pieceDims) {
    if (!piece || !piece.led || !pieceDims) return 0;
    const dims = Object.assign({}, piece, {
      width_mm: pieceDims.width_mm, height_mm: pieceDims.height_mm, depth_mm: pieceDims.depth_mm
    });
    return ledComprimentoMm(piece.led, dims) / 1000;
  }

  function processLaborFor(piece, pieceDims, containerDims) {
    const zero = { corte: 0, fita: 0, furacao: 0, usinagem: 0, total: 0 };
    // Peça COMPRADA não passa por processo nenhum: não é cortada, não é
    // fitada e não é furada — o drilling.js a pula pelo mesmo motivo
    // ("ferragem comprada não fura"). O custo dela é o preço de compra, que
    // continua vindo de labor_type_id. Sem esta saída um pé comprado pagava
    // furação; foi o que o teste pegou.
    if (piece.origin === 'comprado') return zero;

    const m = pecaNaMaquina(pieceDims.width_mm, pieceDims.height_mm, pieceDims.depth_mm, piece.positioning);

    // CORTE — por peça (montar, alinhar, tirar) + por M² da peça.
    //
    // MUDOU EM 2026-08-15 (pedido do Matt: "preciso um valor fixo por peça +
    // m² da peça"). Antes a parcela variável era o PERÍMETRO do plano da
    // máquina — o caminho da serra em volta da peça. Passou a ser a ÁREA.
    //
    // A diferença não é cosmética e muda o preço relativo entre peças: duas
    // peças de mesmo perímetro podem ter áreas bem diferentes (1000×100 e
    // 550×550 têm perímetro parecido, mas 0,1 m² contra 0,3 m²). Área é como
    // a chapa é consumida e faturada, e é o que o Matt usa na fábrica.
    //
    // area_m2 vem de calculatePiece, e já respeita `area_auto` (migration
    // 090): na chapa genérica ela é comprimento × largura do plano da
    // máquina, não `w*h` cru — que pegaria a espessura como face e daria
    // 0,04 m² numa peça de 1,12.
    const areaM2 = num(pieceDims.area_m2);
    // PAINEL DUPLADO (04/12, Matt): o corte conta 3 peças — as 2 flatbords + o refilo da peça final.
    const corte = (processLabor.corte_peca + processLabor.corte_m2 * areaM2) * (piece.duplado ? 3 : 1);

    // FITA — por passada + por metro. `edge_banding` já É a contagem de
    // passadas (0, 1, 2 ou 4 bordas = 0, 1, 2 ou 4 passadas na coladeira),
    // então não existe número novo pra cadastrar.
    // edge_banding nulo (componente ainda na fórmula antiga) = zero passadas:
    // sem a receita não dá pra saber quantas são, e chutar viraria custo
    // inventado. Esses componentes não estão em processo mesmo.
    // receita 1 (migration 145, "Flatbord 1C"): só UM dos dois comprimentos
    // leva fita — peça que nasce cortada ao meio de uma chapa mais larga já
    // fitada nas duas bordas (ver Ripa em [[flatbord_1c_ripa_pareamento]]).
    const ebEf = receitaFita(piece, pieceDims && pieceDims.width_mm, pieceDims && pieceDims.height_mm, pieceDims && pieceDims.depth_mm);
    const passadas = piece.countertop ? 2 : ebEf === 2 ? 2 : ebEf === 4 ? 4 : ebEf === 1 ? 1 : 0;
    const fita = passadas
      ? passadas * processLabor.fita_passada + num(pieceDims.edge_band_m) * processLabor.fita_metro
      : 0;

    // FURAÇÃO — por peça + por furo. furos_equivalentes conta os furos
    // próprios MAIS os que esta peça gera na vizinha por propagação (ver
    // migration 091): quem define a junta paga pelos dois lados, e aí o total
    // do módulo fecha exato sem precisar rodar a propagação aqui.
    // CONTAGEM REAL ganha do número digitado (2026-08-15). holeCounts vem de
    // Drilling.countHolesByPiece — os furos que a peça de fato recebe no .ban,
    // incluindo os PROPAGADOS. É o que faz a lateral, que não tem furação
    // própria, pagar pelos contra-furos que ela leva.
    //
    // Sem a contagem (chamador que não a forneceu), cai no
    // `furos_equivalentes` do cadastro — comportamento anterior, intacto.
    //
    // Os dois NUNCA se somam: seria cobrar o mesmo furo duas vezes, já que a
    // convenção antiga ("quem define a junta paga pelos dois lados") e a
    // contagem real descrevem o mesmo furo por ângulos diferentes.
    const chaveFuros = piece.id || piece.piece_id;
    const contados = (holeCounts && chaveFuros != null) ? holeCounts[chaveFuros] : undefined;
    const furos = contados !== undefined ? num(contados) : num(piece.furos_equivalentes);
    const furacao = piece.fura === false
      ? 0
      : processLabor.furacao_peca + furos * processLabor.furacao_furo;

    // USINAGEM (migration 092) — o entalhe do toe 4½, o canal da gola, o rasgo
    // do LED. Os metros vêm do USO (module_components.usinagem_m): a mesma
    // lateral é entalhada numa carcaça e lisa em outra.
    // Sem metros não há usinagem, e aí a parte fixa também não é cobrada —
    // peça sem entalhe não passa na fresadora.
    // + o rasgo do LED embutido (2026-09-30), que é usinagem por metro igual.
    // USINAGEM POR FÓRMULA (migration 198): 'h' no montante da Shaker Glass
    // Door = o comprimento dele; 'w' na travessa. Em mm, com W/H/D do
    // container e w/h/d da peça (já com a sobra de produção). Preenchida,
    // ganha do número fixo usinagem_m.
    let usinagemBase = num(piece.usinagem_m);
    if (piece.usinagem_formula && String(piece.usinagem_formula).trim()) {
      try {
        const cd = containerDims || {};
        usinagemBase = evalFormula(String(piece.usinagem_formula), {
          W: num(cd.W), H: num(cd.H), D: num(cd.D),
          w: num(pieceDims.width_mm), h: num(pieceDims.height_mm), d: num(pieceDims.depth_mm)
        }) / 1000;
      } catch (e) { usinagemBase = num(piece.usinagem_m); }
    }
    const usinagemM = usinagemBase + ledMetros(piece, pieceDims)
      + (piece.push_rebaixo ? Math.max(pieceDims.depth_mm || 0, 0) / 1000 : 0); // rebaixo de 16 mm da lateral (push)
    const usinagem = usinagemM > 0
      ? processLabor.usinagem_peca + usinagemM * processLabor.usinagem_metro * ((global.CantoCurvo && global.CantoCurvo.ehPainel(piece)) ? global.CantoCurvo.RANHURA_FATOR : 1)   // tampa curva: preço próprio da ranhura
      : 0;

    return {
      corte: corte, fita: fita, furacao: furacao, usinagem: usinagem,
      total: corte + fita + furacao + usinagem
    };
  }

  // Metragem linear de fita, em metros. edge_banding (0/2/4) vence quando
  // cadastrado; NULL cai na fórmula de sempre — ver o cabeçalho da migration
  // 088 pro motivo de NULL não ser 0.
  //
  // ctx é o MESMO escopo que a fórmula de área usa ({W,H,D} do container +
  // {w,h,d} da peça já resolvidos). Passar o ctx inteiro, em vez de só as
  // medidas da peça, é o que mantém o caminho antigo idêntico: existe fórmula
  // cadastrada em cima de W/H/D (a 071 corrigiu as erradas, mas não proibiu
  // as legítimas), e reconstruir um ctx reduzido aqui mudaria o resultado
  // delas sem ninguém pedir.
  // LATERAL BAIXA "2C" (2026-12-01, Matt, foto do Topcover · Topcover com
  // porta lift: "a lateral do top cover tá com fita trocada, posição
  // trocada"). Receita 2 = fita nos 2 COMPRIMENTOS (lado maior). Na lateral
  // isso só cai na frente/trás enquanto ela é mais ALTA que funda; num módulo
  // baixo (ex.: 240 de altura, lateral de 201 × 300) o lado maior vira o de
  // cima/baixo, a fita ia pra lá e a FRENTE ficava sem fita — no desenho e na
  // peça de verdade (a coladeira passa nos comprimentos). Regra: lateral
  // (papel left/right) com receita 2 e altura < profundidade sai como 4L
  // (fita em volta), que garante a frente e vai pro preço, etiqueta,
  // carrinho e 3D igual. Lateral alta: nada muda.
  function receitaFita(piece, w, h, d) {
    const eb = piece ? piece.edge_banding : null;
    if (eb === 2 && piece && (piece.position_role === 'left' || piece.position_role === 'right')
      && num(h) > 0 && num(d) > 0 && num(h) < num(d)) return 4;
    return eb;
  }
  function edgeBandMeters(piece, ctx) {
    // MELAMINE COUNTERTOP (migration 388, Matt 06/12: "cobrar fita nas
    // pontas"): a barra já vem com a lista da frente; fita só nos 2 topos
    // cortados = os 2 lados CURTOS (largura do plano da máquina).
    if (piece && piece.countertop) {
      const mc = pecaNaMaquina(ctx.w, ctx.h, ctx.d, piece.positioning);
      return 2 * mc.largura / 1000;
    }
    const receita = receitaFita(piece, ctx && ctx.w, ctx && ctx.h, ctx && ctx.d);
    if (receita === 0) return 0;
    if (receita === 1 || receita === 2 || receita === 4) {
      const m = pecaNaMaquina(ctx.w, ctx.h, ctx.d, piece.positioning);
      // receita 1 (migration 145, "Flatbord 1C"): só UM comprimento, não os
      // dois — peça que sai da metade de uma chapa mais larga já fitada nos
      // dois lados antes de ser partida (ver Ripa, [[flatbord_1c_ripa_pareamento]]).
      const mm = receita === 1
        ? m.comprimento
        : receita === 2
          ? 2 * m.comprimento
          : 2 * (m.comprimento + m.largura);
      return mm / 1000;
    }
    return evalFormula((piece && piece.edge_band_linear_m_formula) || '0', ctx);
  }

  // extraVars (2026-09-24): variáveis a mais pra fórmula de L/A/P — hoje só
  // { E } (espessura da chapa desta peça, ver thicknessForPiece). Opcional:
  // sem ele, E cai no global (19.5) e o resultado é o mesmo de antes.
  // producao (migration 198, 6º argumento, só o preço passa true): soma
  // producao_extra_w_mm/producao_extra_h_mm à medida resolvida — a SOBRA
  // DE REFILE da peça (montante/travessa da Shaker Glass Door: final 60,
  // corte 76). Área, fita e mão de obra saem da medida de corte; o 3D e a
  // furação (resolvePiecesForViewer) chamam sem a flag e ficam com a final.
  function calculatePiece(piece, dims, quantityOverride, dimOverride, extraVars, producao) {
    const { W, H, D } = dims;
    const fv = Object.assign({ W, H, D }, extraVars || {});
    let w = evalFormula(piece.width_formula, fv);
    let h = evalFormula(piece.height_formula, fv);
    let d = evalFormula(piece.depth_formula, fv);
    if (dimOverride) {
      if (dimOverride.width_mm !== undefined && dimOverride.width_mm !== null && isFinite(dimOverride.width_mm)) w = dimOverride.width_mm;
      if (dimOverride.height_mm !== undefined && dimOverride.height_mm !== null && isFinite(dimOverride.height_mm)) h = dimOverride.height_mm;
      if (dimOverride.depth_mm !== undefined && dimOverride.depth_mm !== null && isFinite(dimOverride.depth_mm)) d = dimOverride.depth_mm;
    }
    if (producao) {
      if (w > 0) w += num(piece.producao_extra_w_mm);
      if (h > 0) h += num(piece.producao_extra_h_mm);
    }
    const ctx = { W, H, D, w, h, d };
    // Área: calculada quando a peça é genérica (migration 090). A fórmula
    // assume quais eixos são as faces — `w*h` numa peça 20×2000×560 devolve
    // 0,04 m² em vez de 1,12, porque pega a espessura como face. Numa peça
    // que roda conforme o uso não existe fórmula que acerte nas duas
    // orientações, e não dá pra escrever melhor: o avaliador não tem max/min.
    // TRAVA (2026-10-27, Matt: "isso nao pode acontecer. principalmente os
    // flatbords"): componente FABRICADO com fórmula de área '0'/vazia e
    // area_auto desligado saía com 0 m² — chapa e mão de obra de graça, só a
    // fita cobrava (caso do "Flatbord 4L - Porta/Frente"). Fórmula zerada
    // numa peça de verdade (2 medidas > 0) nunca é intencional: cai pra área
    // automática. Peça comprada e peça só de mão de obra (0×0×0) ficam fora.
    const formulaAreaZerada = !String(piece.area_m2_formula || '').trim() ||
      /^0+(\.0+)?$/.test(String(piece.area_m2_formula).trim());
    const ladosReais = [w, h, d].filter(function (v) { return v > 0; }).length >= 2;
    const areaAutoEfetiva = piece.area_auto ||
      (formulaAreaZerada && ladosReais && piece.origin !== 'comprado');
    const areaM2 = areaAutoEfetiva
      ? (function () {
        const m = pecaNaMaquina(w, h, d, piece.positioning);
        return m.comprimento * m.largura / 1000000;
      })()
      : evalFormula(piece.area_m2_formula || '0', ctx);
    // Fita: a receita da máquina (0/2/4, migration 088) ganha da fórmula
    // quando cadastrada. Ver edgeBandMeters — e repare que ela recebe as
    // medidas JÁ RESOLVIDAS, não as fórmulas: é o tamanho real da peça neste
    // módulo que decide qual lado é o comprimento.
    const edgeM = edgeBandMeters(piece, ctx);
    const quantity = quantityOverride !== undefined && quantityOverride !== null ? quantityOverride : piece.quantity;
    return { width_mm: w, height_mm: h, depth_mm: d, area_m2: areaM2, edge_band_m: edgeM, quantity };
  }

  // Se a lista de peças (do módulo pai OU de uma peça-módulo aninhada — a
  // regra é a mesma em qualquer nível) tem uma com position_role='leg' (pé
  // regulável), o CORPO (todas as peças, exceto o próprio pé) ocupa uma
  // altura menor que a H total do container — o pé preenche o vão de baixo.
  // Sem isso, uma fórmula de altura como "H" (comum em laterais/portas)
  // resolvia pra H TOTAL, maior que o espaço que sobra de verdade acima do
  // pé. Devolve dims sem alteração se não houver pé (comportamento de
  // sempre) — legH_mm resolvido com as dims ORIGINAIS (o pé normalmente usa
  // uma fórmula fixa, ex: "114", que não depende de H mesmo).
  function resolveBodyDims(pieces, dims) {
    const legPiece = (pieces || []).find(function (p) { return p.position_role === 'leg'; });
    if (!legPiece) return { bodyDims: dims, legH_mm: 0 };
    const legH_mm = calculatePiece(legPiece, dims).height_mm;
    return {
      bodyDims: { W: dims.W, H: dims.H - legH_mm, D: dims.D },
      legH_mm: legH_mm
    };
  }

  // Regra de negócio: quantas dobradiças uma PORTA precisa, pela altura da
  // PRÓPRIA PORTA (não do container). Fonte única usada tanto no cálculo de
  // custo quanto no desenho 3D (viewer3d.js), pra nunca divergir entre o que
  // é cobrado e o que é desenhado: 2 até 1m, 3 de 1 a 1.4m, 4 de 1.4 a 2m, 5
  // de 2 a 2.5m. Acima de 2.5m (fora da faixa combinada), mantém 5 como piso
  // em vez de deixar a porta sem dobradiça nenhuma.
  function hingeCountForDoorHeight(height_mm) {
    if (height_mm <= 1000) return 2;
    if (height_mm <= 1400) return 3;
    if (height_mm <= 2000) return 4;
    return 5;
  }

  // DOBRADIÇA EM PORTA BAIXA E COMPRIDA (19/11, Matt: "essas portas quando
  // são baixas e compridas, a regra da dobradiça de 100mm afastada da ponta
  // deve mudar, pra dar mais sustentação. 50mm das pontas, mas só nesses
  // casos"). Porta de abrir (dobradiça na lateral) com a altura MENOR que a
  // largura e altura até PORTA_BAIXA_MAX_MM: copo a 50 mm das pontas. Resto
  // segue a margem da configuração (hinge_edge_margin_mm, padrão 100).
  // alongMm = medida ao longo da borda da dobradiça (altura da porta),
  // acrossMm = a outra (largura). Fonte única: drilling.js (copo, marcação,
  // base na lateral) e viewer3d.js (desenho).
  const PORTA_BAIXA_MAX_MM = 400;
  const PORTA_BAIXA_MARGEM_MM = 50;
  function hingeEdgeMarginMm(alongMm, acrossMm, baseMarginMm) {
    const base = Number(baseMarginMm) || 100;
    const a = Number(alongMm) || 0, c = Number(acrossMm) || 0;
    if (a > 0 && c > a && a <= PORTA_BAIXA_MAX_MM) return Math.min(base, PORTA_BAIXA_MARGEM_MM);
    return base;
  }

  // Folga fixa descontada da profundidade disponível antes de escolher qual
  // profundidade FIXA cabe no espaço (usado tanto por peça-módulo com
  // fixed_depths quanto, no futuro, por qualquer peça-componente que precise
  // da mesma regra) — espaço que o fundo do container + o curso da corrediça
  // precisam, senão a peça bateria atrás.
  const DRAWER_DEPTH_CLEARANCE_MM = 40;

  // Generaliza a antiga regra "gaveta não estica pra qualquer profundidade":
  // QUALQUER peça-módulo com module_fixed_depths cadastrado só existe num
  // punhado de profundidades FIXAS (ex: corrediças de 300/350/400/450mm).
  // Dado o espaço disponível (profundidade já resolvida pela fórmula desta
  // peça-módulo dentro do container pai), escolhe a MAIOR profundidade fixa
  // que caiba, descontando a folga de fundo/trilho. Se nenhuma couber
  // (container raso demais pra qualquer opção), cai pra menor disponível em
  // vez de travar o cálculo — melhor mostrar o preço "espremido" do que
  // quebrar a tela.
  function pickDrawerDepth(depths, availableDepthMm) {
    const validDepths = (depths || []).filter(function (d) { return d !== null && d !== undefined && isFinite(d); });
    if (validDepths.length === 0) return availableDepthMm;
    const sorted = validDepths.slice().sort(function (a, b) { return a - b; });
    const targetMax = availableDepthMm - DRAWER_DEPTH_CLEARANCE_MM;
    const fitting = sorted.filter(function (d) { return d <= targetMax; });
    return fitting.length > 0 ? fitting[fitting.length - 1] : sorted[0];
  }

  // Trava de EXISTÊNCIA pra profundidade fixa (2026-08-18, Matt: "profundidade
  // travada em algumas opções que sempre deve caber no módulo, se o módulo
  // ficar menor, a gaveta deve ser removida"). Mesma ideia de
  // isBelowMinLockedPreset, mas pro sistema de fixed_depths acima: se nem a
  // MENOR profundidade cadastrada cabe no espaço disponível (descontada a
  // MESMA folga de fundo/trilho que pickDrawerDepth usa pra escolher), a peça
  // não existe nessa configuração — ela deve SUMIR, não "espremer" pra um
  // tamanho que não corresponde a nenhuma gaveta real. Chamar ANTES de
  // pickDrawerDepth: o fallback "cai pra menor disponível" dele continua
  // existindo como rede de segurança pra quem não checar esta trava antes,
  // mas com ela em uso o caminho "nenhuma cabe" nunca chega lá.
  // Sem fixed_depths cadastrado, nunca bloqueia (devolve false) — mesmo
  // contrato de isBelowMinLockedPreset.
  function isBelowMinFixedDepth(depths, availableDepthMm) {
    const valid = (depths || []).filter(function (d) { return d !== null && d !== undefined && isFinite(d); });
    if (valid.length === 0) return false;
    const minDepth = Math.min.apply(null, valid);
    return (availableDepthMm - DRAWER_DEPTH_CLEARANCE_MM) < minDepth;
  }

  // Generaliza pra QUALQUER dimensão (não só profundidade de gaveta/
  // corrediça): dado um conjunto de valores PERMITIDOS (module_dimension_presets
  // de um módulo TRAVADO — migration 028 — na dimensão width/height/depth) e o
  // valor "bruto" que a fórmula da peça-módulo calculou a partir do container
  // pai, devolve o valor PERMITIDO mais próximo. Existe porque um módulo
  // travado (o cliente só escolhe entre N valores quando configura ele
  // DIRETO) perdia essa trava completamente quando usado como peça DENTRO de
  // outro módulo — a fórmula (ex: "D-20") sempre dava um valor contínuo,
  // ignorando que esse módulo na vida real só existe nesses N tamanhos. Ao
  // contrário de pickDrawerDepth, não desconta nenhuma folga (isso é
  // específico de profundidade de gaveta/corrediça) — aqui é só "qual desses
  // valores cadastrados está mais perto do que a fórmula pediu".
  function pickNearestPreset(values, targetMm) {
    const valid = (values || []).filter(function (v) { return v !== null && v !== undefined && isFinite(v); });
    if (valid.length === 0) return targetMm;
    return valid.reduce(function (best, v) {
      return Math.abs(v - targetMm) < Math.abs(best - targetMm) ? v : best;
    }, valid[0]);
  }

  // CORREDIÇA POR PROFUNDIDADE (migration 127, 2026-08-19 — Matt: "eu so
  // preciso puxar o preco certo conforme a profundidade"). Vários modelos de
  // corrediça (slide_models) podem estar vinculados ao MESMO módulo-gaveta
  // (module_slide_models — vínculo que já existia, ver
  // fetchModuleOwnHingeAndSlideModels em js/module-pieces.js), cada um com
  // seu próprio comprimento de trilho (rail_length_mm) e preço. Escolhe o de
  // MAIOR rail_length_mm que ainda caiba na profundidade REAL desta peça —
  // mesma lógica (arredonda pra baixo) que Drilling.parseSlideHoles já usa
  // pra escolher a tabela de posição de furo por comprimento, só que aqui é
  // o PREÇO, não a posição do furo.
  //
  // Sem NENHUM modelo com rail_length_mm cadastrado na lista, devolve null —
  // quem chama cai no comportamento de sempre (own_slide_model singular, "o
  // primeiro ativo", preço fixo). Zero efeito em módulo que não usa isto.
  function pickSlideModelByDepth(models, depthMm) {
    const candidatos = (models || []).filter(function (m) {
      return m && m.rail_length_mm !== null && m.rail_length_mm !== undefined && isFinite(m.rail_length_mm);
    });
    if (!candidatos.length) return null;
    const ordenados = candidatos.slice().sort(function (a, b) { return a.rail_length_mm - b.rail_length_mm; });
    let escolhido = null;
    ordenados.forEach(function (m) { if (m.rail_length_mm <= depthMm + 0.5) escolhido = m; });
    // Profundidade menor que a MENOR corrediça cadastrada: usa a menor mesmo
    // assim (nunca fica sem hardware nenhum por causa de um vão raso demais
    // — errar pro lado de cobrar a corrediça mais barata, não de sumir com
    // o custo inteiro).
    return escolhido || ordenados[0];
  }

  // Uma peça-módulo com dimensão TRAVADA (locked_*_presets) só existe nos
  // valores cadastrados — se o espaço disponível de verdade (valor BRUTO
  // calculado pela fórmula, antes de qualquer arredondamento) é MENOR que o
  // menor valor cadastrado, essa peça não cabe em NENHUM tamanho real dela,
  // não só no "ideal". Ex: gaveta com profundidades possíveis
  // [305,381,457,533] — se o vão que sobrou é 180mm, não existe gaveta de
  // verdade pra colocar ali; diferente de "espremer" ela pra 180mm (que não
  // corresponde a nenhuma gaveta configurada), o certo é essa peça NÃO
  // EXISTIR nessa configuração (ver calculateModulePiece, que devolve null
  // quando isto é true, e calculateAssembly, que filtra os nulls do
  // breakdown). Sem presets configurados, nunca bloqueia (devolve false).
  function isBelowMinLockedPreset(presets, rawValueMm) {
    const valid = (presets || []).filter(function (v) { return v !== null && v !== undefined && isFinite(v); });
    if (valid.length === 0) return false;
    return rawValueMm < Math.min.apply(null, valid);
  }

  // TAMPO MAIOR QUE O MÓVEL DE PROPÓSITO (25/12, Matt: "o tampo tem que ficar 2 mm
  // maior, 1 mm de cada lado", todo módulo com Topcover). Tampo/base com largura
  // "W+n" no cadastro (até 10 mm) pode passar da largura do módulo; sem isto a trava
  // do desenho e da lista de corte cortava ele de volta em W.
  function sobraDoTampoMm(piece) {
    if (!piece || !/^(top|bottom|countertop)$/.test(piece.position_role || '')) return 0;
    const m = /^\s*W\s*\+\s*([0-9]+(?:\.[0-9]+)?)\s*$/.exec(String(piece.width_formula || ''));
    const n = m ? Number(m[1]) : 0;
    return n > 0 && n <= 10 ? n : 0;
  }

  // Clampa um valor contra um min/max PRÓPRIO (ex: modules.height_max_mm do
  // módulo filho) — usado pra uma peça-módulo aninhada nunca ultrapassar o
  // limite inerente DELA MESMA, independente do container pai. Antes disso
  // só existia a trava "nunca maior que o container pai" (ver calculateModulePiece/
  // resolvePiecesForViewer), então um módulo pai bem maior deixava uma
  // peça-módulo pequena (ex: uma gaveta com height_max_mm=200) esticar até
  // qualquer altura, respeitando só o espaço disponível, nunca o próprio
  // teto. min/max null/undefined = sem limite nesse lado (não trava).
  function clampToOwnRange(value, min, max) {
    let v = value;
    if (min !== null && min !== undefined && isFinite(min)) v = Math.max(v, min);
    if (max !== null && max !== undefined && isFinite(max)) v = Math.min(v, max);
    return v;
  }

  // Visibilidade condicional de peça (migration 031) — por VÍNCULO módulo x
  // peça (module_components.visibility_*), não pela peça/componente em si:
  // o mesmo componente pode ter uma condição diferente (ou nenhuma)
  // dependendo do módulo em que é usado. Sem piece.visibility_dimension
  // cadastrado, sempre visível — preserva 100% o comportamento de qualquer
  // peça que nunca configurou isso.
  //
  // containerDims é o mesmo container (W/H/D em mm) usado pras fórmulas de
  // L/A/P desta peça — ou seja, a condição é sobre o TAMANHO DO MÓDULO PAI
  // (ou, se esta peça estiver dentro de uma peça-módulo aninhada, o
  // container local dessa peça-módulo), nunca a dimensão já resolvida da
  // própria peça (minúsculo w/h/d) — mesma convenção de width_formula/
  // offset_x_mm, que também usam W/H/D maiúsculo pro container. Como tudo
  // aqui já está em mm (a conversão de unidade é só na camada de exibição
  // do portal), a condição funciona igual não importa a unidade escolhida
  // pelo cliente.
  function isPieceVisible(piece, containerDims) {
    const dimKey = piece.visibility_dimension;
    if (!dimKey) return true;
    const value = containerDims[dimKey];
    if (value === undefined || value === null || !isFinite(value)) return true;
    const min = piece.visibility_min_mm;
    const max = piece.visibility_max_mm;
    if (min !== null && min !== undefined && isFinite(min) && value < min) return false;
    if (max !== null && max !== undefined && isFinite(max) && value > max) return false;
    return true;
  }

  // ---- Peça-COMPONENTE (folha — vem do catálogo "components") ----
  // colorsByRole: mapa { [color_role_id]: registro de "colors" } — migration
  // 035 substitui o par fixo boxColor/doorColor por um mapa de tamanho
  // livre, um por papel de cor cadastrado (ver color_roles no admin).
  // pieceColorOverrides (migration 046): { [module_components.id]: { [color_role_id]: registro
  // de "colors" } } — override de cor por INSTÂNCIA de peça-módulo aninhada (ver
  // client_color_configurable/effectiveColorsForPiece abaixo). Uma peça-folha comum nunca
  // aparece como chave aqui hoje (só a UI do portal expõe isso pra peça-módulo, ver portal.js
  // collectColorConfigurablePieces), mas o merge funciona igual pra qualquer piece.id.
  function effectiveColorsForPiece(piece, colorsByRole, pieceColorOverrides) {
    const override = pieceColorOverrides && pieceColorOverrides[piece.id];
    return override ? Object.assign({}, colorsByRole, override) : colorsByRole;
  }

  // ---- E: espessura da chapa (2026-09-24, plywood 18mm) ----
  // colors.thickness_mm (migration 160) — null = padrão 19.5. Só o plywood
  // do Matt tem valor cadastrado; MDF/MDP ficam nulos e caem no 19.5 de
  // sempre, o que reproduz byte a byte as fórmulas de antes da 160.
  function colorThicknessMm(color) {
    const t = color ? Number(color.thickness_mm) : NaN;
    return isFinite(t) && t > 0 ? t : null;
  }

  // Espessura do CASCO desta lista de peças = a da cor da lateral (left/
  // right); sem lateral com cor, a primeira peça com cor que tenha espessura
  // cadastrada; sem nada, 19.5. Serve de E pra peça que NÃO tem cor própria
  // resolvível (peça-módulo aninhada sem papel de cor, peça comprada): a
  // fórmula dela ('W-2*E' = cabe entre as laterais) fala da espessura de
  // QUEM a cerca, não da dela.
  function cascoThicknessMm(pieces, colorsByRole, pieceColorOverrides) {
    const list = pieces || [];
    const lateral = list.filter(function (p) { return (p.position_role === 'left' || p.position_role === 'right') && p.color_role_id; });
    const cands = lateral.concat(list);
    for (let i = 0; i < cands.length; i++) {
      const p = cands[i];
      if (!p.color_role_id) continue;
      const cores = effectiveColorsForPiece(p, colorsByRole, pieceColorOverrides) || {};
      const t = colorThicknessMm(cores[p.color_role_id]);
      if (t) return t;
    }
    return DEFAULT_THICKNESS_MM;
  }

  // E de UMA peça: a espessura da cor dela (própria ou herdada pelo papel);
  // cor sem espessura cadastrada = 19.5; peça sem cor nenhuma = a do casco.
  //
  // LIMITE CONHECIDO: E tem um significado só por peça. Numa prateleira de
  // MDF (19.5) dentro de um casco de plywood (18), 'W-2*E' deveria usar o E
  // do casco e a espessura dela o E próprio — não dá pra saber pela fórmula
  // qual dos dois cada '19.5' antigo queria dizer. Hoje isso não acontece
  // (Matt, 24/09: só o casco é plywood; porta nunca é), por isso a regra é
  // "E = a chapa desta peça" e o casco só entra como fallback.
  // Sobra de cada flatbord do painel duplado: 20 mm a mais na largura e no
  // comprimento (10 mm por lado, tirados no refilo depois da colagem).
  const DUPLADO_SOBRA_MM = 20;
  function thicknessForPiece(piece, effectiveColors, cascoE) {
    const color = effectiveColors && piece && piece.color_role_id ? effectiveColors[piece.color_role_id] : null;
    if (color) return colorThicknessMm(color) || DEFAULT_THICKNESS_MM;
    return cascoE || DEFAULT_THICKNESS_MM;
  }

  // Migration 187 — custo de UMA unidade da peça quando a cor dela é um item
  // comprado (perfil de alumínio / vidro). Devolve { custo, qtd, unit,
  // barra_mm } com qtd na unidade do RELATÓRIO ('m' ou 'm2'); null quando o
  // item não tem unidade de medida (un/par/jogo não fazem sentido como cor).
  function materialDaCor(item, pieceDims) {
    const lados = [pieceDims.width_mm || 0, pieceDims.height_mm || 0, pieceDims.depth_mm || 0]
      .map(Number).sort(function (a, b) { return b - a; });
    const preco = Number(item.purchase_price) || 0;
    if (item.unit === 'm2') {
      const m2 = (lados[0] * lados[1]) / 1000000;
      return { custo: preco * m2, qtd: m2, unit: 'm2', barra_mm: null };
    }
    if (item.unit === 'm' || item.unit === 'barra') {
      const m = lados[0] / 1000;
      const barraMm = item.unit === 'barra'
        ? (Number(item.attrs && item.attrs.comprimento_mm) || 2600) : null;
      const precoMetro = barraMm ? preco / (barraMm / 1000) : preco;
      return { custo: precoMetro * m, qtd: m, unit: 'm', barra_mm: barraMm };
    }
    return null;
  }

  // mm -> polegada com fração de 1/16 ("33 3/4\""), pra nome de item comprado.
  function polegadas(mm) {
    const v = (Number(mm) || 0) / 25.4;
    let w = Math.floor(v + 1e-9);
    let n = Math.round((v - w) * 16);
    if (n === 16) { w += 1; n = 0; }
    if (!n) return w + '"';
    let d = 16;
    while (n % 2 === 0) { n /= 2; d /= 2; }
    return (w ? w + ' ' : '') + n + '/' + d + '"';
  }

  function calculateLeafPiece(piece, dims, colorsByRole, hingeModel, slideModel, shelfQuantities, dimOverrides, pieceColorOverrides, cascoE, sibVars) {
    const quantityOverride = piece.quantity_configurable ? shelfQuantities[piece.id] : undefined;
    const dimOverride = piece.client_dimension_configurable && dimOverrides ? dimOverrides[piece.id] : undefined;
    // E (espessura da chapa desta peça) entra na fórmula de L/A/P — precisa
    // ser o MESMO E que resolvePiecesForViewer usa, senão preço e desenho/
    // plano de corte divergem na medida da peça.
    const pieceE = thicknessForPiece(piece, effectiveColorsForPiece(piece, colorsByRole, pieceColorOverrides), cascoE);
    const pieceDims = calculatePiece(piece, dims, quantityOverride, dimOverride, Object.assign({}, sibVars || {}, { E: pieceE }), true);
    const qty = pieceDims.quantity;
    // PEÇA SÓ DE MÃO DE OBRA (migration 198, "Montagem de porta (mão de
    // obra)"): 0 × 0 × 0, área 0 — existe só pra cobrar labor_type_id por
    // porta montada. Não tem chapa, então também não exige cor.
    const soMaoDeObra = !(pieceDims.width_mm > 0) && !(pieceDims.height_mm > 0) && !(pieceDims.depth_mm > 0);

    // Peça COMPRADA (migration 119/120) não exige cor cadastrada: ferragem
    // como o pé ("Plastic feet 4 1/2") não tem papel de cor nenhum — o 3D já
    // ignora a cor dela de propósito (viewer3d.js: "Pé sempre preto e
    // cilíndrico... a cor da peça no cadastro é ignorada aqui") e ela nasce
    // com area_m2_formula/edge_band_linear_m_formula = '0', então sheet_cost/
    // edge_cost dela são sempre zero mesmo — exigir uma cor só pra multiplicar
    // por zero travava o cálculo do módulo inteiro com "Nenhuma cor
    // selecionada" numa peça que o cliente nunca vê pintada de nada.
    const comprado = piece.origin === 'comprado';
    const effectiveColors = effectiveColorsForPiece(piece, colorsByRole, pieceColorOverrides);
    const color = effectiveColors && effectiveColors[piece.color_role_id];
    if (!color && !comprado && !soMaoDeObra) throw new Error(tr('pricing.no_color_for_piece', { ref: piece.reference }, 'Nenhuma cor selecionada para a peça "' + piece.reference + '".'));
    const corParaChapa = color || { sheet_price_per_m2: 0, edge_price_per_linear_m: 0 };

    // MATERIAL COMPRADO PELA COR (migration 187 — porta de vidro). A "cor"
    // escolhida pelo cliente É um item comprado (colors.purchased_item_id):
    // perfil de alumínio (unit 'barra' = preço da barra inteira, a porta paga
    // o metro usado ÷ attrs.comprimento_mm; 'm' = por metro) ou vidro (unit
    // 'm2'). Cobra o item no lugar de chapa+fita e vai pro balde de
    // COMPRADOS (matéria-prima no $ Fábrica). Comprimento = maior lado da
    // peça; área = os 2 maiores lados (a espessura é sempre o menor).
    const itemDaCor = (color && color.purchased_item_id) ? (purchasedItemsById[color.purchased_item_id] || null) : null;
    const materialCor = itemDaCor ? materialDaCor(itemDaCor, pieceDims) : null;
    let sheet_cost = materialCor ? 0 : pieceDims.area_m2 * corParaChapa.sheet_price_per_m2 * qty;
    let edge_cost = materialCor ? 0 : pieceDims.edge_band_m * corParaChapa.edge_price_per_linear_m * qty;
    // PAINEL 1 1/2" DUPLADO (2026-12-04, migration 385, components.duplado).
    // Matt: "2 flatbords de 3/4 sem fita, 20 mm maior na largura e no
    // comprimento, coladas e refiladas 10 mm de cada lado; 4 lados com a fita
    // maior (mais cara); cobrando duplo mais 4 lados de fita especial".
    //   chapa = 2 × (comprimento + 20) × (largura + 20) — as 2 flatbords;
    //   fita  = metro dos 4 lados da peça FINAL × preço da fita larga da cor
    //           (colors.edge_wide_price_per_linear_m; sem preço = $0 e
    //           marcado em duplado_fita_sem_preco pra aparecer o aviso);
    //   duplagem (colar + refilar) entra na mão de obra, mais abaixo.
    // A peça desenhada/vendida é a final (39 mm = 2 × E pela fórmula).
    const ehDuplado = !!piece.duplado && !materialCor && !soMaoDeObra && !comprado;
    let dupladoInfo = null;
    if (ehDuplado) {
      const mq = pecaNaMaquina(pieceDims.width_mm, pieceDims.height_mm, pieceDims.depth_mm, piece.positioning);
      const areaChapa = 2 * (mq.comprimento + DUPLADO_SOBRA_MM) * (mq.largura + DUPLADO_SOBRA_MM) / 1000000;
      const precoLarga = num(corParaChapa.edge_wide_price_per_linear_m);
      sheet_cost = areaChapa * corParaChapa.sheet_price_per_m2 * qty;
      // 04/12 (Matt: "usa sempre a certa; se tiver zero mostra a mensagem e eu corrijo"): só a fita
      // larga. Sem preço cadastrado = $0 + duplado_fita_sem_preco (aviso no $ Fábrica e no projeto).
      edge_cost = pieceDims.edge_band_m * (precoLarga > 0 ? precoLarga : 0) * qty;
      dupladoInfo = { area_chapa_m2: areaChapa, fita_sem_preco: !(precoLarga > 0) };
    }
    // MATERIAL EM BARRA POR METRO LINEAR (migration 388, Melamine Countertop).
    // Matt (06/12): "compro sempre em barra de 120 polegadas, só uma
    // profundidade; preciso cobrar por metro linear; quebra de 30%" + "cálculo
    // de peça fabricada variável mais mão de obra". A cor com bar_length_mm
    // troca o m² de chapa por:
    //   comprimento (m) × (bar_price ÷ barra em m) × (1 + bar_waste_pct/100)
    // Fita (2 pontas) e mão de obra seguem como peça fabricada. Barra sem
    // preço = $0 + countertop_sem_preco (REGRA: preço que falta nunca é
    // substituído por outro — mostra $0 e avisa).
    let barraInfo = null;
    if (!materialCor && !soMaoDeObra && !comprado && color && num(color.bar_length_mm) > 0) {
      const mqB = pecaNaMaquina(pieceDims.width_mm, pieceDims.height_mm, pieceDims.depth_mm, piece.positioning);
      const metros = mqB.comprimento / 1000;
      const precoBarra = num(color.bar_price);
      const quebra = num(color.bar_waste_pct);
      const precoMetro = precoBarra > 0 ? precoBarra / (num(color.bar_length_mm) / 1000) : 0;
      sheet_cost = metros * precoMetro * (1 + quebra / 100) * qty;
      barraInfo = { metros: metros, preco_metro: precoMetro, quebra_pct: quebra, sem_preco: !(precoBarra > 0) };
    }
    let especialInfo = null;
    if (!materialCor && !soMaoDeObra && !comprado && !ehDuplado && !barraInfo && color && color.is_special) {
      const r = especialRates[color.id] || especialNominal(color);
      sheet_cost = pieceDims.area_m2 * r.m2 * qty;
      edge_cost = pieceDims.edge_band_m * r.edge_m * qty;
      especialInfo = { color_id: color.id };
    }
    // TAMPA CURVA (28/12, js/canto-curvo.js): o painel ranhurado racha fácil — material e
    // mão de obra DELE entram 2× (RISCO_FATOR). As outras peças do módulo cobram normal.
    const risco = (global.CantoCurvo && !comprado && global.CantoCurvo.ehPainel(piece)) ? global.CantoCurvo.RISCO_FATOR : 1;
    if (risco > 1) { sheet_cost *= risco; edge_cost *= risco; }
    // Mão de obra: por processo (migration 090) ou pela labor do componente,
    // NUNCA as duas. Os 62 componentes antigos apontam pra uma labor que já
    // embute cortar+fitar+furar; somar processos em cima cobraria duas vezes.
    // Por isso labor_por_processo é opt-in por peça, e não um interruptor
    // geral.
    // Peça comprada fica FORA do processo mesmo com o interruptor ligado: o
    // custo dela é o preço de compra, que mora em labor_type_id. Sem esta
    // ressalva, marcar "por processo" num pé zeraria o preço dele.
    const proc = (piece.labor_por_processo && piece.origin !== 'comprado')
      ? processLaborFor(piece, pieceDims, dims) : null;
    if (proc && risco > 1) ['corte', 'fita', 'furacao', 'usinagem', 'total'].forEach(function (k) { proc[k] *= risco; });
    // LED em peça do cadastro ANTIGO (sem mão de obra por processo): a labor
    // do componente não sabe do rasgo, então a usinagem dele entra à parte —
    // senão o LED sairia de graça justamente nas peças antigas.
    const ledAntigoM = (!proc && piece.origin !== 'comprado') ? ledMetros(piece, pieceDims) : 0;
    const ledAntigo = ledAntigoM > 0
      ? (processLabor.usinagem_peca + ledAntigoM * processLabor.usinagem_metro) : 0;
    const duplagem_cost = ehDuplado
      ? (processLabor.duplagem_peca + processLabor.duplagem_m2 * num(pieceDims.area_m2)) * qty : 0;
    const custoUnitario = (proc
      ? proc.total * qty
      : ((piece.labor_cost_per_unit || 0) + ledAntigo) * qty * risco) + duplagem_cost;

    // COMPRADO x FABRICADO (migration 119). A peça comprada (um pé, um
    // puxador — peça de verdade, com posição e desenho, mas que a fábrica
    // compra pronta) tem o custo dela reclassificado de mão de obra pra
    // comprado. Mesmo valor, outra natureza.
    //
    // purchase_price do cadastro novo ganha do labor_type_id quando existe:
    // é pra onde o preço de ferragem está mudando de casa. Enquanto o
    // componente não estiver ligado a um purchased_item, o número antigo
    // continua valendo — a migration 119 liga todos os que já existiam.
    // (comprado já foi calculado mais acima, junto da checagem de cor.)
    const itemComprado = piece.purchased_item
      || (piece.purchased_item_id ? purchasedItemsById[piece.purchased_item_id] : null)
      || null;
    // Migration 129: item comprado por METRO (unit === 'm', ex: "Cabide
    // (metro)") cobra pelo COMPRIMENTO real da peça (pieceDims.width_mm),
    // não pela quantidade de instâncias — todo item 'un'/'par'/'jogo'
    // existente (pé, puxador, corrediça...) continua exatamente como antes,
    // só entra neste ramo novo quando unit==='m'.
    const metrosComprado = pieceDims.width_mm / 1000;
    // Migration 203 (Hardwood Dovetail, 2026-10-15): item comprado com
    // attrs.preco_por_ft2 cobra FIXO + POR PÉ² da área largura × profundidade
    // da peça — Matt: "valor fixo de 40 dólares + 5 dólares por pé²
    // (largura x profundidade)". purchase_price = a parte fixa. Por unidade,
    // × qty. Nenhum item antigo tem essa chave: nada muda pra eles.
    const porFt2 = itemComprado && itemComprado.attrs && itemComprado.attrs.preco_por_ft2 != null
      ? Number(itemComprado.attrs.preco_por_ft2) : null;
    const ft2Comprado = (Number(pieceDims.width_mm) || 0) * (Number(pieceDims.depth_mm) || 0) / 92903.04;
    const precoComprado = (itemComprado && itemComprado.purchase_price != null)
      ? (porFt2 != null && isFinite(porFt2)
        ? (Number(itemComprado.purchase_price) + porFt2 * ft2Comprado) * qty
        : Number(itemComprado.purchase_price) * (itemComprado.unit === 'm' ? metrosComprado : qty))
      : custoUnitario;
    // Migration 129: kit de suporte — item comprado SECUNDÁRIO que "vai
    // junto" com a peça principal (ex: kit suporte de um cabide). Quantidade
    // fixa por peça (support_purchased_item_qty, default 1 — regra
    // confirmada pelo Matt: não escala com o comprimento), multiplicada por
    // qty igual a qualquer outro custo de peça comprada.
    const itemSuporte = piece.support_purchased_item_id
      ? purchasedItemsById[piece.support_purchased_item_id]
      : null;
    // Migration 204: a PRATELEIRA REGULÁVEL é fabricada, mas leva o kit de
    // pinos (4 por prateleira) — mesmo mecanismo do kit do cabide, liberado
    // só pra ela (nenhuma outra peça fabricada cobra kit, como antes).
    const levaKit = comprado || !!piece.prateleira_regulavel || !!piece.prateleira_vidro; // + prateleira de vidro (migration 387)
    const support_cost = (levaKit && itemSuporte && itemSuporte.purchase_price != null)
      ? Number(itemSuporte.purchase_price) * (piece.support_purchased_item_qty || 1) * qty
      : 0;
    // Porta lift: kit Blum HK-XS (ver liftKitFor). Peso da porta = volume da
    // chapa × densidade da cor (ou a padrão de pricing_settings).
    let liftKit = null;
    if (ehPortaLift(piece)) {
      const dens = (color && Number(color.density_kg_per_m3) > 0) ? Number(color.density_kg_per_m3) : densidadePadraoKgM3;
      const pesoPorta = (Number(pieceDims.width_mm) || 0) * (Number(pieceDims.height_mm) || 0) * (Number(pieceDims.depth_mm) || 0) / 1e9 * dens;
      liftKit = liftKitFor(dims && dims.H, pesoPorta, qty, pieceDims.width_mm);
    }
    const lift_cost = liftKit ? liftKit.custo : 0;
    const material_cor_cost = materialCor ? materialCor.custo * qty : 0;
    const purchased_cost = (comprado ? (precoComprado + support_cost) : support_cost) + material_cor_cost + lift_cost;
    const labor_cost = comprado ? 0 : custoUnitario;

    // Dobradiça só se aplica a PORTAS: hinge_side definido, qualquer que
    // seja a Posição no módulo ('none' é frente fixa, não abre, não usa
    // dobradiça). Não exige mais position_role==='front' — a posição
    // "Frente/porta" tem bugs de posicionamento no 3D, então o admin passou
    // a usar "Peça livre" pras portas, confiando só no campo hinge_side pra
    // marcar que abre (ver mesma mudança em portal.js/client.js
    // setupOptionVisibility, senão o preço cobraria dobradiça em portas que
    // o 3D já mostra como abríveis, ou vice-versa). A quantidade vem da
    // regra de negócio por altura da PORTA (ver hingeCountForDoorHeight
    // acima), pra sempre bater com o desenho 3D.
    let hinge_cost = 0;
    let hinge_count = 0;
    // 2026-08-20: hinge_side também vale 'top'/'bottom' (basculante/
    // basculante inverso) — NÃO entra aqui: dobradiça de embutir
    // (hingeModel/hinge_count) é um produto diferente do pistão a gás que
    // esses 2 mecanismos usam de verdade (ver viewer3d.js
    // placeFlapHardware). Custo do pistão ainda não tem catálogo — fica
    // hinge_cost=0 de propósito até essa peça ganhar cadastro próprio
    // (PENDENTE, ver docs/modelos-de-porta-frente-spec.md).
    // 2026-11-22 (Matt: "essas hinge é a mesma soft close que temos, a
    // standard mesmo — da porta basculante inferior e superior"): a
    // basculante do Construtor é chapa solta (não é peça-módulo com
    // dobradiça própria) e ficava sem modelo quando o casco não tem
    // dobradiça vinculada ("Hinges — Unidentified model", $0). Agora a peça
    // traz a dobradiça padrão do catálogo em own_hinge_model
    // (layout-engine toPieceRows) e ela vale antes da do módulo. A
    // basculante INFERIOR (dobradiça embaixo) passa a contar dobradiça
    // igual a superior: pela LARGURA.
    if (piece.hinge_side === 'top' || piece.hinge_side === 'bottom') hingeModel = piece.own_hinge_model || hingeModel;
    if (piece.hinge_side === 'top' || piece.hinge_side === 'bottom') {
      // Lift: dobradiça de copo igual porta de abrir, no TOPO — quantidade
      // pela largura (a borda da dobradiça). Ver ehPortaLift.
      hinge_count = hingeCountForDoorHeight(pieceDims.width_mm);
      hinge_cost = hingeModel ? (hingeModel.price_per_unit * hinge_count * qty) : 0;
    }
    if (piece.hinge_side === 'left' || piece.hinge_side === 'right') {
      hinge_count = hingeCountForDoorHeight(pieceDims.height_mm);
      // NÃO joga mais erro (e não derruba o preço do módulo inteiro) quando
      // falta hingeModel (2026-08-20, Matt: "a abertura deve vir única e
      // exclusivamente da porta ou modelo. não pode ser diferente" / "não
      // pode vir do módulo, e sim da porta sempre"). ANTES disso existia uma
      // trava em js/portal-07-construtor.js (rebuild das peças do
      // Construtor) que zerava hinge_side inteiro quando o MÓDULO não tinha
      // nenhum modelo de dobradiça vinculado (module_hinge_models) — ou
      // seja, a porta deixava de "ter dobradiça" (não abria no 3D, não
      // furava copo) por causa de um cadastro do módulo, não da porta. Essa
      // trava foi removida: hinge_side agora É SEMPRE o que a peça/o modelo
      // de porta define, ponto. O que pode faltar é só o CUSTO da dobradiça
      // (qual peça física cobrar) — igual já acontece com papel de cor sem
      // opção escolhida (cai numa cor que o slot já usa) ou corrediça sem
      // hardware: melhor a peça aparecer certa no desenho/furação com um
      // custo incompleto do que o módulo inteiro perder o preço.
      hinge_cost = hingeModel ? (hingeModel.price_per_unit * hinge_count * qty) : 0;
    }

    let slide_cost = 0;
    if (piece.slides_per_unit > 0) {
      if (!slideModel) throw new Error(tr('pricing.no_slide_for_piece', { ref: piece.reference }, 'Nenhum modelo de corrediça selecionado para a peça "' + piece.reference + '".'));
      slide_cost = slideModel.price_per_unit * piece.slides_per_unit * qty;
    }

    const piece_total = sheet_cost + edge_cost + labor_cost + purchased_cost + hinge_cost + slide_cost;

    // CAIXOTE DOVETAIL COMPRADO (migration 203) — nome = o que vai pro
    // fornecedor (Matt, 15/10: "DOVETAIL BIRCH DRAWER LARGURA X ALTURA X
    // PROFUNDIDADE"), em polegadas, medida real desta gaveta. Vale pro
    // $ Fábrica, lista de compra, etiqueta e pedido (tudo lê o breakdown).
    const nomeDovetail = piece.drawer_model_name
      ? 'DOVETAIL BIRCH DRAWER ' + polegadas(pieceDims.width_mm) + ' x ' + polegadas(pieceDims.height_mm) + ' x ' + polegadas(pieceDims.depth_mm)
      : null;
    return {
      piece_id: piece.id,
      reference: nomeDovetail || piece.reference,
      // Descrição do componente (campo "notes" do cadastro, ver admin.js) —
      // usada só pra listagem/lista de peças (corte), não afeta cálculo
      // nenhum. Ausente em pedidos gravados ANTES desta mudança (o
      // breakdown é um retrato congelado do momento do pedido).
      description: piece.notes || null,
      // Origem (migration 034) — 'fabricacao' (padrão) vira linha na lista
      // de corte; 'comprado' vira linha na lista de compra separada (ver
      // admin.js, aba Pedidos). Só uso na listagem, não afeta cálculo.
      origin: piece.origin || 'fabricacao',
      // Pareamento de produção (migration 145, "Flatbord 1C"/Ripa). NÃO
      // afeta o preço desta peça (sheet_cost/edge_cost acima já são o custo
      // REAL por unidade vendida, metade da chapa + 1 fita) — só viaja até
      // aqui pra `LOTES.explodeOrders` (erp/js/data-lotes.js) saber, na hora
      // de montar o plano de corte, que cada N unidades vendidas desta
      // referência viram 1 peça física de largura pair_physical_width_mm.
      // null em toda peça que não usa isso (imensa maioria) — ver
      // [[flatbord_1c_ripa_pareamento]].
      pair_group_size: piece.pair_group_size || null,
      pair_physical_width_mm: piece.pair_physical_width_mm || null,
      // Receita de fita do CADASTRO (migration 088/145: null/0/1/2/4 —
      // null quando o componente ainda usa a fórmula antiga
      // edge_band_linear_m_formula em vez da contagem por lados). Pedido do
      // Matt (21/09): a etiqueta da peça precisa mostrar 0/2/4 "conforme
      // cadastro", não só o metro linear calculado (edge_band_m abaixo) —
      // antes esse número existia só como INPUT desta função (`piece.
      // edge_banding`, usado em processLaborFor/edgeBandMeters) e nunca
      // saía no breakdown. Viaja até LOTES.explodeOrders (erp/js/
      // data-lotes.js), que hoje ZERA isso pra peça de módulo — ver o
      // comentário lá sobre por que 1 nunca pode chegar em erp.batch_pieces
      // (CHECK só aceita 0/2/4).
      edge_banding: (function () {
        const eb = receitaFita(piece, pieceDims.width_mm, pieceDims.height_mm, pieceDims.depth_mm);
        return (eb === 0 || eb === 1 || eb === 2 || eb === 4) ? eb : null;
      })(),
      is_module: false,
      quantity: qty,
      color_role_id: piece.color_role_id,
      width_mm: pieceDims.width_mm,
      height_mm: pieceDims.height_mm,
      depth_mm: pieceDims.depth_mm,
      // Eixo do módulo em que o VEIO corre ('w'|'h'|'d', ver
      // grainAxisForPiece) + positioning do tipo — pro plano de corte
      // (LOTES.explodeOrders) pôr o comprimento no sentido do veio em vez de
      // no lado longo. Ausente em pedido gravado antes de 2026-09-24.
      grain_axis: grainAxisForPiece(piece, pieceDims),
      grain_forced: piece.veio_forcado ? true : undefined, // lote não recalcula pelo cadastro (data-lotes)
      // Inclinação (18/11, Matt: prateleira inclinada tem que sair com o nome
      // na etiqueta) — o lote (data-lotes) põe ' INCLINADA' no nome da peça.
      tilt_angle_deg: Number(piece.tilt_angle_deg) || undefined,
      // Painel 1 1/2" duplado (migration 385): o lote (data-lotes) põe a
      // espessura 2× a da cor e prepara as 2 flatbords (+20 mm, sem fita).
      // LED embutido (08/12): metros de fita nesta peça (todas as unidades) —
      // calculateModulePrice soma e manda as BARRAS de 2 m (ver ledBarrasDoModulo).
      led_m: piece.led ? (ledMetros(piece, pieceDims) * qty || undefined) : undefined,
      led_m_por_modelo: piece.led ? ledMetrosPorModelo(piece, pieceDims, qty) : undefined,
      // Painel da tampa curva: sai 100 mm maior da máquina; a etiqueta diz onde refilar.
      refilar_mm: (global.CantoCurvo && global.CantoCurvo.ehPainel(piece)) ? arredondaMm(pieceDims.width_mm) - global.CantoCurvo.SOBRA_MM : undefined,
      risco_fator: risco > 1 ? risco : undefined,
      duplado: ehDuplado ? true : undefined,
      duplado_area_chapa_m2: dupladoInfo ? dupladoInfo.area_chapa_m2 : undefined,
      duplado_fita_sem_preco: dupladoInfo && dupladoInfo.fita_sem_preco ? true : undefined,
      // Melamine Countertop (migration 388): metro linear da barra
      countertop_metros: barraInfo ? barraInfo.metros : undefined,
      countertop_preco_metro: barraInfo ? barraInfo.preco_metro : undefined,
      countertop_quebra_pct: barraInfo ? barraInfo.quebra_pct : undefined,
      countertop_sem_preco: barraInfo && barraInfo.sem_preco ? true : undefined,
      // Cor especial (migration 408): o projeto soma área/fita destas peças pra
      // fechar chapas e rolos inteiros (portal-77).
      especial_color_id: especialInfo ? especialInfo.color_id : undefined,
      duplagem_cost: ehDuplado ? duplagem_cost : undefined,
      positioning: piece.positioning || null,
      area_m2: pieceDims.area_m2,
      edge_band_m: pieceDims.edge_band_m,
      sheet_cost: sheet_cost,
      edge_cost: edge_cost,
      labor_cost: labor_cost,
      // Custo de COMPRA desta peça (migration 119). Zero em peça fabricada.
      // Sai separado de labor_cost pra o relatório de fábrica poder somar
      // ferragem junto com chapa e fita, e não junto com a coladeira.
      purchased_cost: purchased_cost,
      purchased_item_id: (itemComprado && itemComprado.id) || piece.purchased_item_id || (itemDaCor && itemDaCor.id) || null,
      // Material comprado pela cor (migration 187): qual item, quanto (na
      // unidade do relatório: 'm' pra perfil/barra, 'm2' pra vidro) e o
      // comprimento da barra — a lista de corte do pedido usa isto pra
      // montar o plano de barras e a lista de compra de vidro.
      material_item_id: itemDaCor ? itemDaCor.id : null,
      material_item_name: itemDaCor ? itemDaCor.name : null,
      material_unit: materialCor ? materialCor.unit : null,
      material_qty: materialCor ? materialCor.qtd * qty : 0,
      material_bar_mm: materialCor ? materialCor.barra_mm : null,
      // Nome/unidade do item comprado (2026-08-20) — mesmo motivo de
      // hinge_model_name/slide_model_name logo abaixo: o relatório $ Fábrica
      // precisa saber QUAL peça comprada pagou por este custo pra poder abrir
      // uma linha própria (ex: "Cabide (metro)"), não só o valor. qty é a
      // quantidade consumida NA UNIDADE do item (metros quando unit='m',
      // senão a mesma contagem de instâncias da peça) — pro relatório poder
      // mostrar "12,4 m" em vez de só "1 peça".
      purchased_item_name: (itemComprado && itemComprado.name) || (itemDaCor && itemDaCor.name) || null,
      purchased_item_unit: (itemComprado && itemComprado.unit) || (materialCor && materialCor.unit) || null,
      purchased_item_qty: itemComprado ? (itemComprado.unit === 'm' ? metrosComprado * qty : qty)
        : (materialCor ? materialCor.qtd * qty : 0),
      purchased_margin_profile_id: (itemComprado && itemComprado.margin_profile_id) || (itemDaCor && itemDaCor.margin_profile_id) || null,
      // Custo do kit de suporte (migration 129) já somado dentro de
      // purchased_cost acima — exposto separado só pro relatório $ Fábrica
      // poder abrir numa linha própria, se quiser (mesmo padrão de
      // hinge_cost/slide_cost, que também são subtotais dentro do total).
      support_cost: support_cost,
      // Modelo de gaveta (migration 203) — nome do modelo quando esta peça
      // veio da troca de corpo de gaveta (js/module-pieces.js
      // applyDrawerModelToPieces). A etiqueta A5 do módulo (ERP) lê daqui.
      drawer_model: piece.drawer_model_name || null,
      // Peso de peça comprada OCA (caixote de gaveta): espessura da parede em
      // mm (attrs.espessura_mm) — calculateWeightKg conta 4 lados + fundo em
      // vez do volume cheio.
      weight_shell_mm: (itemComprado && itemComprado.kind === 'gaveta' && itemComprado.attrs && Number(itemComprado.attrs.espessura_mm) > 0)
        ? Number(itemComprado.attrs.espessura_mm) : null,
      support_purchased_item_id: (itemSuporte && itemSuporte.id) || piece.support_purchased_item_id || null,
      support_purchased_item_name: (itemSuporte && itemSuporte.name) || null,
      support_purchased_item_qty: itemSuporte ? (piece.support_purchased_item_qty || 1) * qty : 0,
      // Porta lift (HK-XS + placas) — já somado em purchased_cost; aberto
      // aqui pro relatório $, lista de compra do ERP e separação do lote.
      lift_kit: liftKit ? liftKit.itens : null,
      lift_cost: lift_cost,
      lift_power_factor: liftKit ? liftKit.ff : null,
      lift_model: liftKit ? liftKit.modelo : null,
      lift_mechanisms: liftKit ? liftKit.mecanismos : null,
      lift_warning: liftKit ? liftKit.aviso : null,
      // Aberto por processo quando a peça está em processo (migration 090);
      // null nas peças antigas, que têm uma labor só e nada a abrir.
      labor_breakdown: proc
        ? {
          corte: proc.corte * qty, fita: proc.fita * qty,
          furacao: proc.furacao * qty, usinagem: proc.usinagem * qty,
          duplagem: ehDuplado ? duplagem_cost : 0   // "Montar duplado" (já dentro do labor_cost)
        }
        : null,
      hinge_cost: hinge_cost,
      hinge_count: hinge_count, // uso interno/admin — quantas dobradiças foram cobradas nesta peça
      hinge_side: hinge_count > 0 ? (piece.hinge_side || null) : null, // 29/10 — lado da dobradiça pro lote
      // Modelo REALMENTE usado (2026-08-19) — mesmo motivo do
      // calculateModulePiece logo abaixo: o relatório $ Fábrica precisa
      // saber QUAL corrediça/dobradiça pagou por este custo, não só o valor.
      hinge_model_id: hinge_count > 0 && hingeModel ? hingeModel.id : null,
      hinge_model_name: hinge_count > 0 && hingeModel ? hingeModel.name : null,
      slide_cost: slide_cost,
      // Modelo sai mesmo com preço 0 (27/10, Matt: corrediça/dobradiça a $0
      // tem que aparecer COM AVISO no $ Fábrica/Orçamento, igual item comprado).
      slide_model_id: piece.slides_per_unit > 0 && slideModel ? slideModel.id : null,
      slide_model_name: piece.slides_per_unit > 0 && slideModel ? slideModel.name : null,
      slide_model_rail_length_mm: piece.slides_per_unit > 0 && slideModel ? slideModel.rail_length_mm : null,
      piece_total: piece_total
    };
  }

  // ---- Peça-MÓDULO (piece.is_module === true — sub-montagem aninhada) ----
  // Não tem chapa/fita/mão de obra PRÓPRIA — quem tem isso são as peças
  // FOLHA lá dentro de child_pieces, calculadas recursivamente. Por isso
  // labor_cost desta peça-módulo em si é sempre 0: dar um custo de mão de
  // obra aqui, EM CIMA do custo de mão de obra de cada peça filha, contaria a
  // mão de obra da sub-montagem DUAS vezes (esse era um risco do desenho
  // antigo do sistema de door_style/drawer_type, corrigido aqui).
  function calculateModulePiece(piece, dims, colorsByRole, hingeModel, slideModel, shelfQuantities, dimOverrides, pieceColorOverrides, cascoE, sibVars) {
    const quantityOverride = piece.quantity_configurable ? shelfQuantities[piece.id] : undefined;
    const dimOverride = piece.client_dimension_configurable && dimOverrides ? dimOverrides[piece.id] : undefined;
    // E de uma PEÇA-MÓDULO = a espessura do CASCO que a cerca, nunca a da
    // cor dela (2026-09-24, Matt: "mexeu no cálculo das gavetas internas dos
    // módulos já cadastrados quando mexeu no E, agora elas estão erradas").
    // A fórmula de uma gaveta aninhada ('W-2*E', offset x = 'E') descreve o
    // VÃO entre as laterais do pai — é a chapa das laterais que manda. A
    // cor da gaveta (caixote) é outra, e desde a 160 o E dela estava
    // entrando nessa conta, mudando a largura da gaveta com o material do
    // caixote. Com E = casco, casco de 19.5 volta a dar exatamente o 39 de
    // antes da 160; casco de plywood (18) dá o vão real. Igual em
    // resolvePiecesForViewer (js/module-pieces.js).
    const pieceE = cascoE || DEFAULT_THICKNESS_MM;
    const pieceDims = calculatePiece(piece, dims, quantityOverride, dimOverride, Object.assign({}, sibVars || {}, { E: pieceE }));
    const qty = pieceDims.quantity;

    // Peça-módulo com dimensão TRAVADA (locked_*_presets) que não cabe nem
    // no MENOR valor cadastrado nessa dimensão: essa peça NÃO EXISTE nessa
    // configuração (ver isBelowMinLockedPreset) — devolve null em vez de
    // "espremer" ela num tamanho que não corresponde a nenhuma peça real
    // (ex: cliente diminuiu a profundidade do módulo pai até sobrar menos
    // espaço do que a menor gaveta configurada cabe; a gaveta some do
    // preço/desenho em vez de aparecer menor do que deveria existir).
    // Comparado contra o valor BRUTO (antes de qualquer arredondamento),
    // porque é isso que representa o espaço realmente disponível.
    if (isBelowMinLockedPreset(piece.locked_width_presets, pieceDims.width_mm)
      || isBelowMinLockedPreset(piece.locked_height_presets, pieceDims.height_mm)
      || isBelowMinLockedPreset(piece.locked_depth_presets, pieceDims.depth_mm)) {
      return null;
    }

    // Mesma ideia, pro sistema de profundidade FIXA (fixed_depths): se nem a
    // menor opção cabe no vão disponível, a gaveta não existe nessa
    // configuração — ver isBelowMinFixedDepth. Checado contra o valor BRUTO
    // (antes de pickDrawerDepth escolher/espremer), igual ao bloco acima.
    if (isBelowMinFixedDepth(piece.fixed_depths, pieceDims.depth_mm)) {
      return null;
    }

    // Peça-módulo com profundidade FIXA (ex: um módulo de gaveta usado como
    // sub-montagem, com module_fixed_depths cadastrado) — sobrescreve a
    // profundidade "disponível" (resolvida pela fórmula) pela profundidade
    // FIXA real mais próxima que caiba, pra breakdown e desenho 3D baterem
    // com a peça de verdade, não com o espaço bruto disponível. Tem
    // prioridade sobre locked_depth_presets (sistema mais antigo,
    // específico de gaveta/corrediça, com folga própria — não muda
    // comportamento de módulos que já usam isso).
    if (piece.fixed_depths && piece.fixed_depths.length > 0) {
      pieceDims.depth_mm = pickDrawerDepth(piece.fixed_depths, pieceDims.depth_mm);
    } else if (piece.locked_depth_presets && piece.locked_depth_presets.length > 0) {
      pieceDims.depth_mm = pickNearestPreset(piece.locked_depth_presets, pieceDims.depth_mm);
    }
    // Largura/altura TRAVADAS (module_dimension_presets + width_locked/
    // height_locked no módulo filho — migration 028): mesma ideia acima,
    // generalizada — o módulo usado como peça só existe nesses valores.
    if (piece.locked_width_presets && piece.locked_width_presets.length > 0) {
      pieceDims.width_mm = pickNearestPreset(piece.locked_width_presets, pieceDims.width_mm);
    }
    if (piece.locked_height_presets && piece.locked_height_presets.length > 0) {
      pieceDims.height_mm = pickNearestPreset(piece.locked_height_presets, pieceDims.height_mm);
    }

    // LIMITE PRÓPRIO do módulo filho (modules.width_min_mm/max_mm etc,
    // sempre existem — ver fetchModuleLockedDimensionPresets em
    // admin.js/client.js/portal.js) — regra FUNDAMENTAL, sempre ativa, não
    // depende de client_dimension_configurable. Pedido do usuário: "quando
    // um modulo e inserido em outro, ele respeite os limites de tamanho do
    // modulo filho" — ex: uma gaveta com height_max_mm=200 não pode subir a
    // 500mm só porque o módulo pai ficou mais alto. Aplicada ANTES da trava
    // de segurança contra o container abaixo, que continua existindo pro
    // caso do container pai ser menor que o próprio módulo filho permite.
    //
    // SÓ O TETO (max), NUNCA O PISO (min) — 2026-10-09, LT-26-0015 módulo
    // 025 (Wall Cabinet 42" de 229 de largura): o vão interno é 193, mas a
    // peça-módulo "Shelf" aninhada tem mínimo próprio de 200 e o min a
    // INFLAVA pra 200 — prateleira 7 mm maior que o vão, entrando na lateral
    // direita (cortada assim, e a lateral ficou sem o furo de suporte porque
    // a ponta "não encostava"). O mínimo do módulo é pra quando ele é
    // vendido/esticado sozinho; aninhado, a medida vem da fórmula contra o
    // pai, e crescer além dela é sempre peça que não cabe. O pedido original
    // era o teto (gaveta não passar de 200 de altura) — esse continua.
    pieceDims.width_mm = clampToOwnRange(pieceDims.width_mm, null, piece.own_width_max_mm);
    pieceDims.height_mm = clampToOwnRange(pieceDims.height_mm, null, piece.own_height_max_mm);
    pieceDims.depth_mm = clampToOwnRange(pieceDims.depth_mm, null, piece.own_depth_max_mm);

    // TRAVA DE SEGURANÇA: uma peça-módulo NUNCA pode ficar maior que o
    // espaço disponível no container (dims) que a recebe — locked_*_presets
    // arredonda pro valor mais PRÓXIMO, não necessariamente o que CABE, e
    // isso faria a sub-montagem "vazar" pra fora do corpo do módulo pai (ex:
    // gaveta mais funda que o vão que a recebe). Clampa sempre, pros 3
    // eixos, pra breakdown/preço nunca divergir do que o 3D (client.js/
    // portal.js resolvePiecesForViewer, mesma trava) efetivamente desenha.
    pieceDims.width_mm = Math.min(pieceDims.width_mm, dims.W);
    pieceDims.height_mm = Math.min(pieceDims.height_mm, dims.H);
    pieceDims.depth_mm = Math.min(pieceDims.depth_mm, dims.D);

    // Modelo de dobradiça/corrediça PRÓPRIO do módulo filho (ver
    // fetchModuleOwnHingeAndSlideModels em client.js/portal.js) tem
    // prioridade sobre o modelo escolhido pelo cliente no módulo raiz —
    // hardware FIXO da peça (ex: "Drawer Soft Closet" só existe com
    // corrediça HAFELE undermount SOFT CLOSET) não deve depender do cliente
    // escolher um modelo lá em cima, nem exigir que o módulo pai também
    // tenha um vinculado só pra essa peça funcionar. Sem modelo próprio,
    // cai pro modelo global (hingeModel/slideModel), igual sempre foi. Passa
    // pra frente na recursão (childResult) pra peças-módulo aninhadas AINDA
    // MAIS fundo herdarem o modelo resolvido aqui, se elas mesmas não
    // tiverem um próprio (mais próximo na árvore vence).
    // own_slide_models (plural, migration 127) = todos os modelos de
    // corrediça vinculados a este módulo filho com rail_length_mm
    // cadastrado. pieceDims.depth_mm já está TOTALMENTE resolvido aqui
    // (fixed_depths/locked_depth_presets/clamps acima já rodaram) — é a
    // profundidade REAL desta gaveta, a mesma que o 3D desenha e a furação
    // usa. Sem candidato por profundidade, cai no de sempre.
    const slidePorProfundidade = pickSlideModelByDepth(piece.own_slide_models, pieceDims.depth_mm);
    const effectiveHingeModel = piece.own_hinge_model || hingeModel;
    const effectiveSlideModel = slidePorProfundidade || piece.own_slide_model || slideModel;

    // Cor própria desta instância (migration 046, client_color_configurable) — se o cliente
    // escolheu uma cor separada pra ESTA peça-módulo (ver pieceColorOverrides no topo do
    // arquivo/portal.js), o merge substitui só os papéis que ela tem override, mantendo os
    // demais herdados do pai — e o resultado desce pra TODA a sub-árvore (child_pieces), então
    // um módulo aninhado ainda mais fundo que também tenha override próprio (mais específico)
    // continua vencendo sobre este.
    const effectiveColorsByRole = effectiveColorsForPiece(piece, colorsByRole, pieceColorOverrides);

    const childDims = { W: pieceDims.width_mm, H: pieceDims.height_mm, D: pieceDims.depth_mm };
    const childResult = calculateAssembly(
      piece.child_pieces || [], childDims, effectiveColorsByRole, effectiveHingeModel, effectiveSlideModel, shelfQuantities, dimOverrides, pieceColorOverrides
    );
    const child_total = childResult.total * qty;

    // Abertura genérica (opening_type): hinge_left/hinge_right = gira em
    // torno de uma borda (mesma regra/custo de dobradiça de uma porta
    // comum); slide_out = desliza (mesma regra/custo de corrediça de uma
    // gaveta comum). 'none' = não abre, sem custo de ferragem de abertura.
    let hinge_cost = 0;
    let hinge_count = 0;
    if (piece.opening_type === 'hinge_top' || piece.opening_type === 'hinge_bottom') {
      // Lift (ver ehPortaLift) e basculante inferior (22/11): dobradiça de copo pela LARGURA.
      hinge_count = hingeCountForDoorHeight(pieceDims.width_mm);
      hinge_cost = effectiveHingeModel ? (effectiveHingeModel.price_per_unit * hinge_count * qty) : 0;
    }
    if (piece.opening_type === 'hinge_left' || piece.opening_type === 'hinge_right') {
      hinge_count = hingeCountForDoorHeight(pieceDims.height_mm);
      // Mesma mudança de calculateLeafPiece acima (2026-08-20, Matt: "a
      // abertura deve vir única e exclusivamente da porta ou modelo" — este
      // é exatamente o caso "modelo", peça-módulo/MODELO de porta aninhado):
      // sem effectiveHingeModel (nem próprio da peça, nem do módulo raiz),
      // não lança mais erro — só fica sem custo de dobradiça. A peça-módulo
      // continua abrindo (opening_type já resolvido, sem depender de
      // hingeModel nenhum — ver viewer3d.resolveHingeSide).
      hinge_cost = effectiveHingeModel ? (effectiveHingeModel.price_per_unit * hinge_count * qty) : 0;
    }

    let slide_cost = 0;
    if (piece.opening_type === 'slide_out' && piece.slides_per_unit > 0) {
      if (!effectiveSlideModel) throw new Error(tr('pricing.no_slide_for_piece', { ref: piece.reference || piece.module_name }, 'Nenhum modelo de corrediça selecionado para a peça "' + (piece.reference || piece.module_name) + '".'));
      slide_cost = effectiveSlideModel.price_per_unit * piece.slides_per_unit * qty;
    }

    // Porta lift de MODELO: o par de pistões vai na peça-módulo (as filhas
    // são as chapas da porta). Mesmos campos de kit da peça-folha.
    let liftKitMod = null;
    if (ehPortaLift(piece)) {
      let pesoPorta = 0;
      try { pesoPorta = calculateWeightKg(childResult.breakdown, effectiveColorsByRole, densidadePadraoKgM3); } catch (e) { pesoPorta = 0; }
      liftKitMod = liftKitFor(dims && dims.H, pesoPorta, qty, pieceDims.width_mm);
    }
    const lift_cost_mod = liftKitMod ? liftKitMod.custo : 0;
    const piece_total = child_total + hinge_cost + slide_cost + lift_cost_mod;

    return {
      lift_kit: liftKitMod ? liftKitMod.itens : null,
      lift_cost: lift_cost_mod,
      lift_power_factor: liftKitMod ? liftKitMod.ff : null,
      lift_model: liftKitMod ? liftKitMod.modelo : null,
      lift_mechanisms: liftKitMod ? liftKitMod.mecanismos : null,
      lift_warning: liftKitMod ? liftKitMod.aviso : null,
      piece_id: piece.id,
      reference: piece.reference || piece.module_name,
      is_module: true,
      quantity: qty,
      color_role_id: piece.color_role_id,
      width_mm: pieceDims.width_mm,
      height_mm: pieceDims.height_mm,
      depth_mm: pieceDims.depth_mm,
      // Modelo de porta / de gaveta trocado nesta peça-módulo (2026-10-15) —
      // o pedido (portal-02) e a etiqueta mostram de qual modelo é.
      door_model: piece.door_model_name || null,
      drawer_model: piece.drawer_model_name || null,
      // Lado de abertura (29/10) — a folha de montagem/alumínio do lote diz
      // de que lado vai a dobradiça e qual perfil leva furo.
      opening_type: piece.opening_type || null,
      tilt_angle_deg: Number(piece.tilt_angle_deg) || undefined, // conjunto inclinado (migration 066) — filhos herdam no lote
      child_breakdown: childResult.breakdown, // composição da sub-montagem, uso interno/admin
      child_total: childResult.total,         // preço da sub-montagem (1 unidade), uso interno/admin
      labor_cost: 0, // sempre 0 nesta peça — mão de obra já está nas peças filha (ver comentário acima)
      hinge_cost: hinge_cost,
      hinge_count: hinge_count,
      // Modelo REALMENTE usado (2026-08-19, Matt: "nao esta especificando
      // qual corredica nem tamanho" no $ Fábrica) — sem isto, o relatório só
      // via um número, nunca "qual corrediça"/"qual comprimento" pagou por
      // ele. effectiveHingeModel/effectiveSlideModel já carregam name (e
      // rail_length_mm, quando vem de own_slide_models/pickSlideModelByDepth
      // — migration 127/128) — só precisa sair no breakdown.
      hinge_model_id: hinge_count > 0 && effectiveHingeModel ? effectiveHingeModel.id : null,
      hinge_model_name: hinge_count > 0 && effectiveHingeModel ? effectiveHingeModel.name : null,
      slide_cost: slide_cost,
      slide_model_id: piece.opening_type === 'slide_out' && piece.slides_per_unit > 0 && effectiveSlideModel ? effectiveSlideModel.id : null,
      slide_model_name: piece.opening_type === 'slide_out' && piece.slides_per_unit > 0 && effectiveSlideModel ? effectiveSlideModel.name : null,
      slide_model_rail_length_mm: piece.opening_type === 'slide_out' && piece.slides_per_unit > 0 && effectiveSlideModel ? effectiveSlideModel.rail_length_mm : null,
      piece_total: piece_total
    };
  }

  // ---- Motor recursivo — substitui o antigo par calculateModulePrice +
  // calculateSubAssembly (este último só cobria door_style/drawer_type). ----
  // pieces: lista de peças no formato já achatado pela camada de dados —
  // cada item é OU uma peça-componente (folha) OU uma peça-módulo
  // (piece.is_module=true, piece.child_pieces=[...] na mesma forma
  // recursiva). dims = { W, H, D } do container desta lista (módulo raiz, ou
  // já as dimensões locais de uma peça-módulo pai, se estivermos recursando).
  // ==========================================================================
  // CANTO 45° — CORTE DO CANTO POR MÓDULO (2026-11-15)
  // ==========================================================================
  // Matt: "as setas laterais mudariam o fundo e lateral, mas quando a porta
  // entrar ou sair muda as laterais e não muda o fundo. Um resolve o tamanho
  // total do móvel e o outro interfere na profundidade da lateral."
  //
  // O canto cortado tinha perna FIXA de 304 mm (migration 291: laterais
  // D−304 / W−304, porta (304−E)·√2 − 2, pés em −304). Agora a perna é uma
  // medida do módulo: dimOverrides.__canto45 = { corte_mm: K }. Mora no MESMO
  // mapa dos ajustes de medida de peça de propósito — ele já é salvo no
  // projeto, copiado no desfazer, mandado pro pedido (order_items.
  // dim_overrides) e lido pelo ERP (.ban), então nada novo pra encanar.
  //
  // Como aplica: na lista de peças que TEM chapa chanfrada (o nível do
  // módulo de canto — nunca os filhos, a porta não tem chanfro), todo "304"
  // solto nas fórmulas vira K e a chapa chanfrada ganha chanfro_corte_mm = K
  // (lido por drilling.js / viewer3d.js / photoreal.js). Sem a chave, ou com
  // K = 304, devolve a MESMA lista — nada muda em módulo nenhum.
  // Chamado no começo de calculateAssembly (preço/pedido/plano de corte) e de
  // resolvePiecesForViewer (3D/furação) — as duas portas de entrada.
  const CANTO45_CORTE_PADRAO_MM = 304;
  const CANTO45_PORTA_MIN_MM = 300;     // largura mínima da porta
  const CANTO45_PORTA_MAX_MM = 600;     // Matt: porta até 600
  const CANTO45_LATERAL_MIN_MM = 150;   // o que sobra de cada lateral
  function canto45TemChanfro(pieces) {
    return (pieces || []).some(function (p) {
      return p && !p.is_module && (p.shape_type === 'chanfro45' || p.shape_type === 'chanfro45_reg');
    });
  }
  function canto45CorteDe(dimOverrides) {
    const c = dimOverrides && dimOverrides.__canto45;
    const k = c ? Number(c.corte_mm) : NaN;
    return (isFinite(k) && k > 0) ? k : CANTO45_CORTE_PADRAO_MM;
  }
  // porta = (K − E)·√2 − 2  <->  K = (porta + 2)/√2 + E
  function canto45PortaDoCorte(k, e) { return (k - (Number(e) || DEFAULT_THICKNESS_MM || 19.5)) * 1.41421 - 2; }
  function canto45CorteDaPorta(porta, e) { return (porta + 2) / 1.41421 + (Number(e) || DEFAULT_THICKNESS_MM || 19.5); }
  // Faixa do corte pra um módulo W × D: porta entre 300 e 600 e cada lateral
  // (W − K, D − K) com pelo menos 150 mm.
  function canto45FaixaCorte(W, D, e) {
    const min = canto45CorteDaPorta(CANTO45_PORTA_MIN_MM, e);
    let max = canto45CorteDaPorta(CANTO45_PORTA_MAX_MM, e);
    const menor = Math.min(Number(W) || 0, Number(D) || 0);
    if (menor > 0) max = Math.min(max, menor - CANTO45_LATERAL_MIN_MM);
    return { min: Math.min(min, max), max: max };
  }
  const CANTO45_RE_304 = /(^|[^0-9.A-Za-z_])304(?![0-9.A-Za-z_])/g;
  function applyCanto45Corte(pieces, dimOverrides) {
    if (!dimOverrides || !dimOverrides.__canto45) return pieces;
    const k = canto45CorteDe(dimOverrides);
    if (Math.abs(k - CANTO45_CORTE_PADRAO_MM) < 0.01 || !canto45TemChanfro(pieces)) return pieces;
    const kTxt = String(Math.round(k * 100) / 100);
    return pieces.map(function (p) {
      if (!p) return p;
      const novo = Object.assign({}, p);
      Object.keys(novo).forEach(function (chave) {
        if (!/_formula$/.test(chave) || typeof novo[chave] !== 'string' || novo[chave].indexOf('304') < 0) return;
        novo[chave] = novo[chave].replace(CANTO45_RE_304, function (m, antes) { return antes + kTxt; });
      });
      if (!novo.is_module && (novo.shape_type === 'chanfro45' || novo.shape_type === 'chanfro45_reg')) novo.chanfro_corte_mm = k;
      return novo;
    });
  }

  // ==========================================================================
  // CANTO 90° — PROFUNDIDADE DE CADA ASA POR MÓDULO (2026-11-15)
  // ==========================================================================
  // Matt (Base Canto 90° selecionado): "quero poder editar a profundidade de
  // cada lateral também". As duas asas tinham 609 FIXO (o `P` da migration
  // 182, cravado em todas as fórmulas: 609, 589 = P−20, 533 = P−76,
  // 611 / 611.5 / 613.5 = P + folga das portas). Agora cada asa tem a sua:
  //   dimOverrides.__canto90 = { asa_a_mm, asa_b_mm }
  //     asa_a_mm = profundidade da LATERAL A (direita; corre em Z)
  //     asa_b_mm = profundidade da LATERAL B (da frente; corre em X)
  // Mesmo transporte do canto 45° (dimOverrides já é salvo no projeto, vai no
  // desfazer, no pedido e no ERP). Só age na lista que TEM as peças do canto
  // 90° (referência "... (asa em X)" / "... (asa em Z)"). Qual asa cada número
  // segue sai do EIXO do campo: largura / offset X = eixo X = asa B;
  // profundidade / offset Z = eixo Z = asa A; fórmula de largura que usa D
  // (a porta B, girada 90°) segue a asa A, e de profundidade que usa W, a B.
  // Sem a chave, ou com as duas em 609, devolve a MESMA lista.
  //
  // CLOSET CANTO 90° (2026-11-16): a mesma ideia serve pro canto de closet
  // (sem porta, 533 de asa). O PADRÃO da asa não é mais fixo em 609: é lido
  // da própria lista (profundidade da "Lateral A (asa em X)", número puro na
  // fórmula) — base = 609, closet = 533. Os números trocados são sempre
  // padrão + {0, −20, −76, +2, +2,5, +4,5} (na base: 609/589/533/611/611,5/
  // 613,5, os de sempre). Módulo SEM porta: a faixa da asa é a do closet
  // (vão aberto do outro lado de 300 a 1050).
  // ALTURA DO CABIDE (closet): dimOverrides.__canto90.cabide_mm = centro do
  // cabide a partir do chão. Nas fórmulas de posição Y das peças do canto o
  // número 1870 (padrão; era 1910 até o suporte em L ser medido: 100 mm de altura) é trocado por ele — prateleira do cabide, cabides,
  // suporte em L e a prateleira do meio acompanham.
  const CANTO90_ASA_PADRAO_MM = 609;
  const CANTO90_ASA_MIN_MM = 250;
  const CANTO90_ASA_MAX_MM = 700;
  const CANTO90_PORTA_MIN_MM = 100;
  const CANTO90_PORTA_MAX_MM = 600;
  // 07/12 (Matt: "20 x 20 inches mínimo de cada lado, bem pequeno mesmo"): asa 250 e vão aberto 100
  const CANTO90_CLOSET_ASA_MIN_MM = 250;
  const CANTO90_CLOSET_ASA_MAX_MM = 800;
  const CANTO90_CLOSET_VAO_MIN_MM = 100;
  // 1019: o fundo da asa em X (W − E − asa B) tem que caber na máquina (≤ 1000)
  const CANTO90_CLOSET_VAO_MAX_MM = 1019;
  const CANTO90_CABIDE_PADRAO_MM = 1870;
  const CANTO90_CABIDE_MIN_MM = 1300;
  const CANTO90_DELTAS = [0, -20, -76, 2, 2.5, 4.5];
  const CANTO90_RE_ASA = /\(asa em [XZ]\)/i;
  const CANTO90_RE_CABIDE = /(^|[^0-9.A-Za-z_])1870(?![0-9.A-Za-z_])/g;
  function canto90TemAsas(pieces) {
    let n = 0;
    (pieces || []).forEach(function (p) { if (p && CANTO90_RE_ASA.test(String(p.reference || ''))) n++; });
    return n >= 4;
  }
  // Padrão da asa desta lista (profundidade da Lateral A); 609 se não achar.
  function canto90PadraoDe(pieces) {
    const lat = (pieces || []).find(function (p) { return p && /^Lateral A \(asa em X\)/i.test(String(p.reference || '')); });
    const v = lat ? Number(String(lat.depth_formula == null ? '' : lat.depth_formula).trim()) : NaN;
    return (isFinite(v) && v > 0) ? v : CANTO90_ASA_PADRAO_MM;
  }
  // Módulo ESPELHADO (closet canto 90° · Right, 16/11): a Lateral A fica em
  // x = 0 (no normal fica em x = W−E). Só muda o rótulo no painel.
  function canto90Espelhado(pieces) {
    const lat = (pieces || []).find(function (p) { return p && /^Lateral A \(asa em X\)/i.test(String(p.reference || '')); });
    if (!lat) return false;
    try { return evalFormula(lat.offset_x_formula == null ? '0' : lat.offset_x_formula, { W: 1000, H: 1000, D: 1000, E: 20, w: 20, h: 1000, d: 500, N: 1, COUNT: 1 }) < 500; }
    catch (e) { return false; }
  }
  function canto90TemPorta(pieces) {
    return (pieces || []).some(function (p) { return p && /^Porta /i.test(String(p.reference || '')) && CANTO90_RE_ASA.test(String(p.reference || '')); });
  }
  function canto90TemCabide(pieces) {
    return (pieces || []).some(function (p) {
      if (!p || !CANTO90_RE_ASA.test(String(p.reference || ''))) return false;
      CANTO90_RE_CABIDE.lastIndex = 0;
      return CANTO90_RE_CABIDE.test(String(p.offset_y_formula || ''));
    });
  }
  // padrao: o da lista (canto90PadraoDe); sem ele, 609 (base, como sempre).
  function canto90AsasDe(dimOverrides, padrao) {
    const P0 = Number(padrao) > 0 ? Number(padrao) : CANTO90_ASA_PADRAO_MM;
    const c = (dimOverrides && dimOverrides.__canto90) || {};
    const a = Number(c.asa_a_mm), b = Number(c.asa_b_mm), k = Number(c.cabide_mm);
    return { a: (isFinite(a) && a > 0) ? a : P0, b: (isFinite(b) && b > 0) ? b : P0,
      cab: (isFinite(k) && k > 0) ? k : CANTO90_CABIDE_PADRAO_MM };
  }
  // Faixa da profundidade de uma asa. `medida` = a medida do módulo que cruza
  // a asa (asa B: largura W; asa A: profundidade D) — a porta daquele lado
  // (medida − asa) tem que ficar entre 100 e 600. opts.semPorta (closet): o
  // vão aberto daquele lado fica entre 300 e 1050 e a asa entre 300 e 800.
  function canto90FaixaAsa(medida, opts) {
    const m = Number(medida) || 0;
    const sem = !!(opts && opts.semPorta);
    let min = sem ? CANTO90_CLOSET_ASA_MIN_MM : CANTO90_ASA_MIN_MM, max = sem ? CANTO90_CLOSET_ASA_MAX_MM : CANTO90_ASA_MAX_MM;
    const vMin = sem ? CANTO90_CLOSET_VAO_MIN_MM : CANTO90_PORTA_MIN_MM, vMax = sem ? CANTO90_CLOSET_VAO_MAX_MM : CANTO90_PORTA_MAX_MM;
    if (m > 0) { min = Math.max(min, m - vMax); max = Math.min(max, m - vMin); }
    return { min: Math.min(min, max), max: max };
  }
  // Faixa da altura do cabide (centro, do chão) pra um módulo de altura H.
  function canto90FaixaCabide(H, E) {
    const e = Number(E) > 0 ? Number(E) : DEFAULT_THICKNESS_MM;
    const max = (Number(H) || 0) - 2 * e - 150 - 85;   // 85 = prateleira até o centro do cabide (suporte de 100, cabide de 30 apoiado na ponta de baixo)
    return { min: Math.min(CANTO90_CABIDE_MIN_MM, max), max: max };
  }
  function canto90RegexNums(P0) {
    const nums = CANTO90_DELTAS.map(function (dl) { return String(Math.round((P0 + dl) * 100) / 100).replace('.', '\\.'); })
      .sort(function (x, y) { return y.length - x.length; });
    return new RegExp('(^|[^0-9.A-Za-z_])(' + nums.join('|') + ')(?![0-9.A-Za-z_])', 'g');
  }
  const CANTO90_RE_W = /(^|[^A-Za-z_0-9])W(?![A-Za-z_0-9])/, CANTO90_RE_D = /(^|[^A-Za-z_0-9])D(?![A-Za-z_0-9])/;
  // PRATELEIRAS DO CLOSET CANTO 90° (07/12, Matt: "alterar as bases de lugar,
  // aumentar, descer, remover, mais shelfs"). dimOverrides.__canto90.niveis =
  // [{ y_mm, cabide }] = face de BAIXO de cada prateleira em L (as 2 asas
  // juntas), do chão. Sem a chave = as 2 do cadastro (meio + cabide). Com a
  // chave, as linhas "Prateleira do meio/do cabide", os cabides e os suportes
  // em L do cadastro viram MODELO: cada nível copia o par de prateleiras (abaixo
  // de 1600 = a do meio, tambor embaixo; acima = a do cabide) e, com cabide,
  // os 2 cabides + suporte em L 100 abaixo. 1º uso de cada modelo mantém o id
  // do cadastro; as cópias ganham id "<id>~n<k>". Posição presa por fórmula
  // (min(y, H-2*E-150)) pra nunca passar do topo se a altura mudar.
  const CANTO90_RE_PRAT = /^Prateleira do (meio|cabide) ([AB]) \(asa em/i;
  const CANTO90_RE_ROD = /^Cabide( de baixo)? ([AB]) \(asa em/i;
  const CANTO90_RE_SUP = /^Suporte em L/i;
  const CANTO90_NIVEL_MIN_VAO_MM = 150;
  const CANTO90_NIVEL_TROCA_MODELO_MM = 1600;
  function canto90TemNiveis(pieces) {
    return (pieces || []).some(function (p) { return p && CANTO90_RE_PRAT.test(String(p.reference || '')); });
  }
  // Níveis atuais pro editor: os da chave, senão os do cadastro calculados.
  function canto90NiveisDe(pieces, dims, dimOverrides, E) {
    const c = dimOverrides && dimOverrides.__canto90;
    if (c && Array.isArray(c.niveis)) {
      return c.niveis.map(function (n) { return { y_mm: Number(n.y_mm) || 0, cabide: !!n.cabide }; })
        .filter(function (n) { return n.y_mm > 0; }).sort(function (a, b) { return a.y_mm - b.y_mm; });
    }
    const e = Number(E) > 0 ? Number(E) : DEFAULT_THICKNESS_MM;
    const cab = canto90AsasDe(dimOverrides, canto90PadraoDe(pieces)).cab;
    const vars = { W: Number(dims && dims.W) || 0, H: Number(dims && dims.H) || 0, D: Number(dims && dims.D) || 0, E: e, w: e, h: 0, d: 0, N: 1, COUNT: 1 };
    const out = [];
    const rods = (pieces || []).filter(function (p) { return p && CANTO90_RE_ROD.test(String(p.reference || '')); });
    ['meio', 'cabide'].forEach(function (tipo) {
      const pr = (pieces || []).find(function (p) {
        const m = p && CANTO90_RE_PRAT.exec(String(p.reference || ''));
        return m && m[1].toLowerCase() === tipo;
      });
      if (!pr) return;
      CANTO90_RE_CABIDE.lastIndex = 0;
      const f = String(pr.offset_y_formula == null ? '0' : pr.offset_y_formula).replace(CANTO90_RE_CABIDE, function (m, antes) { return antes + cab; });
      let y = 0;
      try { y = evalFormula(f, vars); } catch (err) { return; }
      const temRod = rods.some(function (r) { return /de baixo/i.test(String(r.reference)) === (tipo === 'meio'); });
      out.push({ y_mm: Math.round(y * 10) / 10, cabide: temRod });
    });
    return out.sort(function (a, b) { return a.y_mm - b.y_mm; });
  }
  function canto90AplicaNiveis(pieces, niveis) {
    if (!Array.isArray(niveis)) return pieces;
    const modelo = { meio: {}, cabide: {}, rod: {}, sup: null };
    let primeiro = -1;
    const resto = [];
    pieces.forEach(function (p) {
      const ref = String((p && p.reference) || '');
      let m = CANTO90_RE_PRAT.exec(ref);
      if (m) { const t = m[1].toLowerCase(); if (!modelo[t][m[2].toUpperCase()]) modelo[t][m[2].toUpperCase()] = p; if (primeiro < 0) primeiro = resto.length; return; }
      m = CANTO90_RE_ROD.exec(ref);
      if (m) { if (!modelo.rod[m[2].toUpperCase()]) modelo.rod[m[2].toUpperCase()] = p; return; }
      if (CANTO90_RE_SUP.test(ref) && CANTO90_RE_ASA.test(ref)) { if (!modelo.sup) modelo.sup = p; return; }
      resto.push(p);
    });
    if (primeiro < 0) return pieces;
    const usados = {};
    const copia = function (p, ref, yForm) {
      const n = usados[p.id] = (usados[p.id] || 0) + 1;
      return Object.assign({}, p, { id: n === 1 ? p.id : (String(p.id) + '~n' + n), reference: ref, offset_y_formula: yForm });
    };
    const novas = [];
    niveis.slice().sort(function (a, b) { return Number(a.y_mm) - Number(b.y_mm); }).forEach(function (nv, i) {
      const y = Math.round(Number(nv.y_mm) * 10) / 10;
      if (!(y > 0)) return;
      const yF = 'min(' + y + ',H-2*E-150)';
      const alto = y >= CANTO90_NIVEL_TROCA_MODELO_MM;
      ['B', 'A'].forEach(function (L) {
        const t = (alto ? (modelo.cabide[L] || modelo.meio[L]) : (modelo.meio[L] || modelo.cabide[L]));
        if (!t) return;
        novas.push(copia(t, 'Prateleira ' + (i + 1) + ' ' + L + ' (asa em ' + (L === 'A' ? 'X' : 'Z') + ')', yF));
      });
      if (nv.cabide) {
        ['A', 'B'].forEach(function (L) {
          const r = modelo.rod[L];
          if (r) novas.push(copia(r, 'Cabide ' + (i + 1) + ' ' + L + ' (asa em ' + (L === 'A' ? 'X' : 'Z') + ')', yF + '-100'));
        });
        if (modelo.sup) novas.push(copia(modelo.sup, 'Suporte em L ' + (i + 1) + ' (asa em X)', yF + '-100'));
      }
    });
    return resto.slice(0, primeiro).concat(novas, resto.slice(primeiro));
  }
  function applyCanto90Asas(pieces, dimOverrides) {
    if (!dimOverrides || !dimOverrides.__canto90) return pieces;
    if (!canto90TemAsas(pieces)) return pieces;
    if (Array.isArray(dimOverrides.__canto90.niveis) && canto90TemNiveis(pieces)) {
      pieces = canto90AplicaNiveis(pieces, dimOverrides.__canto90.niveis);
    }
    const P0 = canto90PadraoDe(pieces);
    const asas = canto90AsasDe(dimOverrides, P0);
    const mudaAsas = !(Math.abs(asas.a - P0) < 0.01 && Math.abs(asas.b - P0) < 0.01);
    const mudaCabide = Math.abs(asas.cab - CANTO90_CABIDE_PADRAO_MM) >= 0.01;
    if (!mudaAsas && !mudaCabide) return pieces;
    const reNum = canto90RegexNums(P0);
    const troca = function (txt, asa) {
      return txt.replace(reNum, function (m, antes, num) {
        return antes + String(Math.round((asa + (Number(num) - P0)) * 100) / 100);
      });
    };
    return pieces.map(function (p) {
      if (!p) return p;
      const novo = Object.assign({}, p);
      if (mudaAsas) {
        ['width_formula', 'depth_formula', 'offset_x_formula', 'offset_z_formula'].forEach(function (chave) {
          const v = novo[chave];
          if (typeof v !== 'string' || !/\d{3}/.test(v)) return;
          let eixoX = chave === 'width_formula' || chave === 'offset_x_formula';
          if (chave === 'width_formula' && CANTO90_RE_D.test(v) && !CANTO90_RE_W.test(v)) eixoX = false;
          if (chave === 'depth_formula' && CANTO90_RE_W.test(v) && !CANTO90_RE_D.test(v)) eixoX = true;
          novo[chave] = troca(v, eixoX ? asas.b : asas.a);
          // cabide do closet (centro a 270 do fundo): asa MENOR que o padrão
          // centraliza o cabide na asa quando 270 passa do meio (07/12, closet raso)
          novo[chave] = novo[chave].replace(/se\(menor\(([0-9.]+)-E,540\),270,/g, function (m0, n) {
            return Number(n) < P0 - 0.01 ? 'se(menor(' + n + '-E,540),min(270,(' + n + '-E)/2),' : m0;
          });
        });
      }
      if (mudaCabide && typeof novo.offset_y_formula === 'string' && CANTO90_RE_ASA.test(String(p.reference || ''))) {
        novo.offset_y_formula = novo.offset_y_formula.replace(CANTO90_RE_CABIDE, function (m, antes) {
          return antes + String(Math.round(asas.cab * 100) / 100);
        });
      }
      return novo;
    });
  }

  // ==========================================================================
  // VEIO DAS FRENTES POR MÓDULO (2026-11-15)
  // ==========================================================================
  // Matt: "todas nossas portas flat são veio vertical, quero criar uma de
  // veio horizontal (serve pra todas as portas e frentes de gaveta)".
  // Mora em dimOverrides.__veio_frentes = { dir: 'horizontal' } (sem a chave =
  // como sempre foi) — mesmo motivo do __canto45: já é salvo no projeto,
  // copiado no desfazer, vai em order_items.dim_overrides e o ERP passa pro
  // resolvedor, sem coluna nova. Marca `veio_forcado` em toda FRENTE fabricada
  // (porta, basculante, frente de gaveta — papel 'front' ou frente do
  // Construtor), em qualquer nível. Quem lê: grainAxisForPiece (corte/lote),
  // viewer3d e photoreal (resolveGrainRotate).
  function veioFrentesDe(dimOverrides) {
    const c = dimOverrides && dimOverrides.__veio_frentes;
    const d = c && (c.dir || c);
    return (d === 'horizontal' || d === 'vertical') ? d : null;
  }
  // ACABAMENTO DO CABIDE (12/12, migration 410 — Matt: "opção cabide cromado
  // e gold; metro do gold 48, cromo mesmo valor do black; deixa um só").
  // Escolha do MÓDULO em dimOverrides.__cabide ('chrome' | 'gold'; sem chave =
  // preto). Toda peça oval_rod (ou ligada ao CAB-M) troca o item comprado pelo
  // do acabamento (código CAB-M-CR / CAB-M-GD) e ganha rod_finish pro 3D.
  // Sem o item no catálogo (410 não rodou), a peça fica no preto.
  // Todo item do cabide tem versão -CR / -GD (migration 410): tubo (CAB-M),
  // kit das pontas (CAB-SUP), suporte em L do canto 90° (CAB-SUP-L) e suporte
  // central (CAB-SUP-C). Troca o item da peça E o kit de suporte dela.
  const CABIDE_BASES = { 'CAB-M': 1, 'CAB-SUP': 1, 'CAB-SUP-L': 1, 'CAB-SUP-C': 1 };
  const CABIDE_SUFIXO = { chrome: '-CR', gold: '-GD' };
  function cabideDe(dimOverrides) {
    const v = dimOverrides && dimOverrides.__cabide;
    return (v === 'chrome' || v === 'gold') ? v : null;
  }
  function itemPorCodigo(code) {
    for (const id in purchasedItemsById) { const it = purchasedItemsById[id]; if (it && it.code === code) return it; }
    return null;
  }
  // item do cabide (preto) → o do acabamento; null = não é do cabide ou não cadastrado
  function variante(item, fin) {
    if (!item || !CABIDE_BASES[item.code]) return null;
    return itemPorCodigo(item.code + CABIDE_SUFIXO[fin]);
  }
  function applyCabide(pieces, dimOverrides) {
    const fin = cabideDe(dimOverrides);
    if (!fin) return pieces;
    const visita = function (lista) {
      return (lista || []).map(function (p) {
        if (!p) return p;
        if (p.is_module && Array.isArray(p.child_pieces)) return Object.assign({}, p, { child_pieces: visita(p.child_pieces) });
        const it = p.purchased_item || (p.purchased_item_id ? purchasedItemsById[p.purchased_item_id] : null);
        const sup = p.support_purchased_item_id ? purchasedItemsById[p.support_purchased_item_id] : null;
        const desenho = p.shape_type === 'oval_rod' || p.shape_type === 'suporte_cabide_canto';
        const vIt = variante(it, fin), vSup = variante(sup, fin);
        if (!desenho && !vIt && !vSup) return p;
        const novo = Object.assign({}, p, { rod_finish: fin });
        if (vIt) { novo.purchased_item_id = vIt.id; if (p.purchased_item) novo.purchased_item = vIt; }
        if (vSup) novo.support_purchased_item_id = vSup.id;
        return novo;
      });
    };
    return visita(pieces);
  }

  // ==========================================================================
  // ABERTURA POR TOQUE (PUSH) — 2027-01-02, migration 462
  // ==========================================================================
  // Matt: corrediça Salice Push A7557 Futura 16 nas gavetas + Tip-On Häfele
  // 372.91.471 nas portas; "a frente da gaveta deve ficar uns 4 ou mais
  // milímetros pra frente, que ao empurrar ela ativa o sistema... isso deve ser
  // considerado pra posicionar as peças no desenho e as furações no móvel".
  // Escolha do MÓDULO: dimOverrides.__push = { gavetas, portas, embaixo } (viaja
  // com projeto, desfazer, pedido e ERP, igual __canto45/__cabide).
  // Medidas do catálogo Salice Futura USA (D0CASAA04USA, págs. 6, 7, 10, 30 e 31).
  const PUSH = {
    folga_frente_mm: 4,          // entre a frente do móvel e as costas da porta/frente
    folga_lado_mm: 4.5,          // caixote = vão - 9 (lateral de 16 mm)
    lateral_max_mm: 16,          // lateral da gaveta onde ela entra na corrediça
    fundo_apoio_mm: 31.5,        // costas do fundo da gaveta acima da base da corrediça
    rebaixo_fundo_mm: 10,        // rebaixo do fundo no caixote EGGER
    rebaixo_dovetail_mm: 12.7,   // rebaixo do fundo na gaveta dovetail (1/2", NÃO confirmado)
    furo_altura_mm: 29,          // 1a linha de furos acima da base (a outra é a 41)
    gancho_dentro_mm: 7,         // gancho de trás: 7 mm da face de dentro da lateral
    // furos medidos da FRENTE do móvel, por comprimento (corpo = trilho de verdade)
    trilhos: {
      305: { code: '433.17.830', corpo: 313, furos: [37, 293] },
      381: { code: '433.17.838', corpo: 390, furos: [37, 357] },
      457: { code: '433.17.845', corpo: 466, furos: [37, 261, 453] },
      533: { code: '433.17.853', corpo: 542, furos: [37, 261, 517] }
    },
    clip: '421.23.001', tip: '372.91.471'
  };
  function pushDe(dimOverrides) {
    const c = dimOverrides && dimOverrides.__push;
    if (!c || (!c.gavetas && !c.portas)) return null;
    return { gavetas: !!c.gavetas, portas: !!c.portas, embaixo: !!c.embaixo };
  }
  function pushModelos() {
    return Object.keys(PUSH.trilhos).map(function (mm) {
      const t = PUSH.trilhos[mm], it = itemPorCodigo(t.code);
      return { id: it ? it.id : t.code, name: it ? it.name : 'Push Salice A7557 Futura 16 - ' + mm + ' mm',
        price_per_unit: (it ? Number(it.purchase_price) || 0 : 0) / 2,   // por trilho; x2 = 1 par
        rail_length_mm: Number(mm), active: true };
    });
  }
  function pushSoma(f, n) { const b = (f === null || f === undefined || f === '') ? '0' : f; return n ? '(' + b + ')' + (n > 0 ? '+' : '-') + Math.abs(n) : f; }
  // quanto esta frente já está afastada do móvel (null = embutida / não dá pra saber)
  function pushAfastamento(p, dims) {
    let z = 0;
    try { z = evalFormula(p.offset_z_formula || '0', { W: dims.W, H: dims.H, D: dims.D, w: 0, h: 0, d: 0, E: DEFAULT_THICKNESS_MM, N: 1, COUNT: 1 }); } catch (e) { return null; }
    if (p.position_role === 'front') return 2 + z;      // desenhada a 2 mm do casco
    const a = z - dims.D;
    return a > -1 ? a : null;
  }
  function pushCompra(id, code, qty, de) {
    const it = itemPorCodigo(code);
    if (!it) return null;
    return { id: id, piece_id: id, _handleRow: true, _push: true, is_module: false, origin: 'comprado', purchased_item_id: it.id,
      reference: it.name, position_role: 'other', color_role_id: null, labor_cost_per_unit: 0, fura: false,
      width_formula: '0', height_formula: '0', depth_formula: '0', offset_x_formula: '0', offset_y_formula: '0', offset_z_formula: '0',
      quantity: qty, quantity_configurable: false, client_optional: false, client_optional_default_on: false,
      client_color_configurable: false, client_dimension_configurable: false,
      visibility_dimension: de.visibility_dimension || null,
      visibility_min_mm: de.visibility_min_mm != null ? de.visibility_min_mm : null,
      visibility_max_mm: de.visibility_max_mm != null ? de.visibility_max_mm : null };
  }
  function pushEhCaixote(p) {
    return !!p && p.is_module && p.opening_type === 'slide_out' && Number(p.slides_per_unit) > 0 && p.slide_distance_mm == null
      && p.position_role !== 'front' && (p.child_pieces || []).some(function (c) {
        return c && (c.shape_type === 'gaveta_dovetail' || c.position_role === 'drawer_side' || /\bside\b|lateral/i.test(String(c.reference || '') + ' ' + String(c.component_reference || '')));
      });
  }
  function pushFolgaAtual(p, dims) {
    if (Number(p.folga_corredica_mm) > 0) return Number(p.folga_corredica_mm);
    if (p._layoutNodeId != null) return 6;
    // módulo pronto: vão entre as laterais - largura da gaveta
    return 6;
  }
  function pushCaixote(p, dims, avanco) {
    const dove = (p.child_pieces || []).some(function (c) { return c && c.shape_type === 'gaveta_dovetail'; });
    const abre = pushFolgaAtual(p, dims) - PUSH.folga_lado_mm;            // o que cresce de cada lado
    const base = PUSH.fundo_apoio_mm - (dove ? PUSH.rebaixo_dovetail_mm : PUSH.rebaixo_fundo_mm);
    const sobe = base - 14;                                               // hoje o caixote fica 14 acima da base da corrediça
    return Object.assign({}, p, {
      _push: true, push_slide: { base: base },
      width_formula: pushSoma(p.width_formula, 2 * abre), offset_x_formula: pushSoma(p.offset_x_formula, -abre),
      height_formula: pushSoma(p.height_formula, -sobe), offset_y_formula: pushSoma(p.offset_y_formula, sobe),
      offset_z_formula: pushSoma(p.offset_z_formula, avanco),
      own_slide_models: pushModelos(), own_slide_model: null,
      child_pieces: (p.child_pieces || []).map(function (c) {
        if (!c || c.is_module || (c.origin || 'fabricacao') === 'comprado') return c && Object.assign({}, c, { _push: true });
        const nome = String(c.reference || '') + ' ' + String(c.component_reference || '');
        if (c.position_role === 'drawer_side' || /\bside\b|lateral/i.test(nome)) {
          const dir = /right|direit/i.test(nome) || /W/.test(String(c.offset_x_formula || ''));
          return Object.assign({}, c, { _push: true, push_rebaixo: { face: dir ? 'B' : 'A', altura_mm: PUSH.rebaixo_fundo_mm } });
        }
        return Object.assign({}, c, { _push: true, push_gancho: true });
      })
    });
  }
  function applyPush(pieces, dimOverrides, dims) {
    const cfg = pushDe(dimOverrides);
    if (!cfg || !dims || (pieces || []).some(function (p) { return p && p._push; })) return pieces;
    const canto = canto45TemChanfro(pieces) || canto90TemAsas(pieces);     // porta girada: fica como é
    const visita = function (lista, D) {
      const abreDe = function (p) {
        if (!p || p._handleRow) return null;
        if (!(p._layoutKind === 'front' || p.position_role === 'front' || (p.opening_type && p.opening_type !== 'none') || (p.hinge_side && p.hinge_side !== 'none'))) return null;
        if ((p.origin || 'fabricacao') === 'comprado' && !p.is_module) return null;
        if (pushEhCaixote(p)) return 'caixote';
        const hs = /^(left|right|top|bottom)$/.test(p.hinge_side || '') ? p.hinge_side : ((/^hinge_(\w+)$/.exec(String(p.opening_type || '')) || [])[1] || null);
        if (hs === 'left' || hs === 'right') return canto || Number(p.rotation_y_deg) ? null : 'porta';
        if (hs) return null;                                               // lift/basculante: mecanismo próprio
        if (p.opening_type === 'slide_out' || p.slide_distance_mm != null) return 'frente';
        return null;
      };
      let avancoGaveta = null;
      const avancoNo = {};                                                 // Construtor: cada caixote anda com a frente do vão dele
      (lista || []).forEach(function (p) {
        if (!cfg.gavetas || abreDe(p) !== 'frente') return;
        const a = pushAfastamento(p, D);
        const av = a != null ? Math.max(0, PUSH.folga_frente_mm - a) : 0;
        if (p._layoutNodeId != null) avancoNo[p._layoutNodeId] = av;
        if (a != null) avancoGaveta = Math.max(avancoGaveta || 0, av);
      });
      if (avancoGaveta == null) {
        // frente cadastrada DENTRO do módulo da gaveta: o caixote termina 2 mm atrás/rente ao casco
        const dentro = (lista || []).some(function (p) { return pushEhCaixote(p) && p.child_pieces.some(function (c) { return c && c.position_role === 'front'; }); });
        avancoGaveta = dentro ? PUSH.folga_frente_mm - 2 : 0;
      }
      const out = [];
      (lista || []).forEach(function (p) {
        const k = abreDe(p);
        if (k === 'caixote' && cfg.gavetas) {
          out.push(pushCaixote(p, D, p._layoutNodeId != null ? (avancoNo[p._layoutNodeId] || 0) : avancoGaveta));
          const q = (typeof p.quantity === 'number' && p.quantity > 0) ? p.quantity : 1;
          const c = pushCompra('push-clip:' + p.id, PUSH.clip, q, p); if (c) out.push(c);
          return;
        }
        if ((k === 'frente' && cfg.gavetas) || (k === 'porta' && cfg.portas)) {
          const a = pushAfastamento(p, D);
          if (a == null) { out.push(p); return; }                          // embutida: fica como é
          const av = Math.max(0, PUSH.folga_frente_mm - a);
          out.push(Object.assign({}, p, { _push: true, push_avanco_mm: av, offset_z_formula: pushSoma(p.offset_z_formula, av) },
            k === 'porta' ? { push_tip: { embaixo: cfg.embaixo } } : {}));
          if (k === 'porta') {
            const q = (typeof p.quantity === 'number' && p.quantity > 0) ? p.quantity : 1;
            const c = pushCompra('push-tip:' + p.id, PUSH.tip, q, p); if (c) out.push(c);
          }
          return;
        }
        out.push(p);
      });
      return out;
    };
    return visita(pieces, dims);
  }

  function applyVeioFrentes(pieces, dimOverrides) {
    const dir = veioFrentesDe(dimOverrides);
    if (!dir) return pieces;
    const fabricada = function (p) { return p && !p._handleRow && (p.origin || 'fabricacao') !== 'comprado'; };
    // dentroDeFrente: a frente é um MÓDULO ("Porta (1 folha)" → peça "Porta").
    // Só vale quando ele tem UMA chapa fabricada (porta lisa); porta de
    // moldura (Shaker: montantes + travessas + almofada) fica como é.
    const visita = function (lista, dentroDeFrente) {
      return (lista || []).map(function (p) {
        if (!p) return p;
        const ehFrente = (p._layoutKind === 'front' || p.position_role === 'front') && !p._handleRow
          && !((p.origin || 'fabricacao') === 'comprado' && !p.is_module);
        const temFilhos = p.is_module && Array.isArray(p.child_pieces);
        if (temFilhos) {
          const folhas = p.child_pieces.filter(function (c) { return c && !(c.is_module && Array.isArray(c.child_pieces)) && fabricada(c); });
          const lisa = ehFrente && folhas.length === 1;
          return Object.assign({}, p, { child_pieces: visita(p.child_pieces, lisa) });
        }
        if ((ehFrente || dentroDeFrente) && fabricada(p)) return Object.assign({}, p, { veio_forcado: dir });
        return p;
      });
    };
    return visita(pieces, false);
  }

  // DOBRADIÇA PADRÃO (30/11, Matt: "Cermag Soft Closet" é a padrão; "padrão no
  // código"): porta sem modelo de dobradiça (casco de Componentes sem vínculo
  // em module_hinge_models + porta do Construtor) contava as dobradiças mas
  // saía sem nome e a $0 no preço/especificação. Agora usa a padrão, que o
  // portal registra em setDefaultHingeModel. Módulo com modelo próprio ou
  // vinculado continua com o dele. Sem registro (ERP), igual antes.
  let defaultHingeModel = null;
  function setDefaultHingeModel(h) { defaultHingeModel = h || null; }
  function calculateAssembly(pieces, dims, colorsByRole, hingeModel, slideModel, shelfQuantities, dimOverrides, pieceColorOverrides) {
    hingeModel = hingeModel || defaultHingeModel;
    pieces = applyVeioFrentes(pieces, dimOverrides);
    pieces = applyCabide(pieces, dimOverrides);
    pieces = applyCanto45Corte(pieces, dimOverrides);
    pieces = applyCanto90Asas(pieces, dimOverrides);
    pieces = applyPush(pieces, dimOverrides, dims); // gaveta/porta de toque (02/01/2027)
    const { bodyDims } = resolveBodyDims(pieces, dims);
    // Espessura do casco deste nível (fallback de E pra peça sem cor) —
    // calculada uma vez por lista, mesma conta de resolvePiecesForViewer.
    const cascoE = cascoThicknessMm(pieces, colorsByRole, pieceColorOverrides);
    // Wn/Hn/Dn das peças já calculadas deste nível (ver recordSiblingVars).
    const sibVars = {};
    const breakdown = (pieces || []).map(function (piece) {
      const pieceContainerDims = piece.position_role === 'leg' ? dims : bodyDims;
      // Visibilidade condicional (migration 031) — checada ANTES de calcular
      // qualquer coisa (evita erro de "nenhuma cor selecionada"/dobradiça
      // faltando numa peça que nem deveria existir nesta configuração).
      // Aplica-se igual a peça-componente e peça-módulo, por isso fica aqui,
      // no ponto comum às duas, em vez de duplicado nas duas funções abaixo.
      if (!isPieceVisible(piece, pieceContainerDims)) return null;
      // Só o recorte da gola unida com o vizinho (applyPieceAdjustmentsDeep,
      // module-pieces.js, 24/11): abre o C na lateral, não é peça produzida.
      if (piece._soRecorte) return null;
      // PEÇA DECORATIVA dentro de módulo de verdade (pia, cooktop, micro-ondas
      // — shape_type decor_*, 25/10, Matt: "colocar a sink decorativa no
      // módulo, sem mostrar no orçamento nem no pedido, como todos os
      // decorativos"). Só desenho: fica fora do breakdown, então não entra
      // no preço, no pedido nem na produção do ERP (que lê o breakdown). O
      // 3D desenha pelas peças, não pelo breakdown, então continua aparecendo.
      // Exceção: decorativo ligado a ITEM COMPRADO (ex.: Wine Rack da
      // Amazon, migration 215) é cobrado e vai no pedido.
      if (!piece.is_module && /^decor_/.test(String(piece.shape_type || '')) && !piece.purchased_item_id) return null;
      const r = piece.is_module
        ? calculateModulePiece(piece, pieceContainerDims, colorsByRole, hingeModel, slideModel, shelfQuantities, dimOverrides, pieceColorOverrides, cascoE, sibVars)
        : calculateLeafPiece(piece, pieceContainerDims, colorsByRole, hingeModel, slideModel, shelfQuantities, dimOverrides, pieceColorOverrides, cascoE, sibVars);
      if (r) recordSiblingVars(sibVars, piece, r.width_mm, r.height_mm, r.depth_mm);
      return r;
    // calculateModulePiece devolve null quando a peça-módulo tem dimensão
    // travada que não cabe nem no menor valor configurado (ver
    // isBelowMinLockedPreset) — filtra fora do breakdown, ela simplesmente
    // não existe nessa configuração (não entra no preço nem no desenho).
    }).filter(function (p) { return p !== null; });
    const total = breakdown.reduce(function (sum, p) { return sum + p.piece_total; }, 0);
    return { breakdown: breakdown, total: total };
  }

  // ---- Custo COMPRADO dentro do breakdown, agrupado por perfil de margem ----
  // (migration 119) Mesma travessia recursiva do calculateVolumeM3: peça-módulo
  // não tem custo próprio, o dela está nas child_breakdown e precisa ser
  // multiplicado pela quantidade da peça-módulo que a contém.
  //
  // Agrupa por perfil porque a margem do comprado pode ser POR ITEM — somar
  // tudo num número só e aplicar uma margem média daria o total certo por
  // acidente hoje e errado no dia em que os perfis divergirem.
  // Chave '' = item sem perfil próprio (cai no padrão dos comprados).
  function collectPurchasedCost(breakdown) {
    const out = { total: 0, porPerfil: {} };
    const anda = function (lista, fator) {
      (lista || []).forEach(function (p) {
        if (!p) return;
        if (p.is_module) { anda(p.child_breakdown, fator * (p.quantity || 1)); return; }
        const v = (Number(p.purchased_cost) || 0) * fator;
        if (!v) return;
        const k = p.purchased_margin_profile_id || '';
        out.porPerfil[k] = (out.porPerfil[k] || 0) + v;
        out.total += v;
      });
    };
    anda(breakdown, 1);
    return out;
  }

  // ---- Cálculo do módulo PAI (topo da árvore) ----
  //
  // params:
  //   module                        — módulo raiz (só usado pra id/name no retorno)
  //   pieces                        — peças do módulo raiz, formato recursivo (ver calculateAssembly)
  //   colorsByRole                  — mapa { [color_role_id]: registro de "colors" } — migration 035,
  //                                    um por papel de cor que o módulo realmente usa (antes eram os
  //                                    2 parâmetros fixos boxColor/doorColor)
  //   hingeModel                    — { price_per_unit } modelo de dobradiça escolhido (opcional)
  //   slideModel                    — { price_per_unit } modelo de corrediça escolhido (opcional)
  //   shelfQuantities               — { [piece_id]: quantidade escolhida } para peças quantity_configurable
  //   dimOverrides                   — { [piece_id]: { width_mm, height_mm, depth_mm } } para peças-módulo
  //                                    com client_dimension_configurable (migration 036)
  //   pieceColorOverrides            — { [piece_id]: { [color_role_id]: registro de "colors" } } para
  //                                    peças-módulo com client_color_configurable (migration 046) — cor
  //                                    própria por INSTÂNCIA, cascateando pra toda a sub-árvore dela (ver
  //                                    effectiveColorsForPiece); default {} preserva o comportamento
  //                                    antigo (um só colorsByRole valendo pra tudo, sem overrides)
  //   width_mm, height_mm, depth_mm — medidas do módulo pai escolhidas pelo cliente
  //   markupMultiplier              — (migration 037) multiplicador de margem sobre o CUSTO total
  //                                    (ex: 1.35 = +35%), configurado no admin (pricing_settings).
  //                                    Aplicado UMA VEZ, só aqui no topo — nunca dentro de
  //                                    calculateAssembly/calculateModulePiece, senão uma peça-módulo
  //                                    aninhada "composta" margem dentro de margem (juros sobre
  //                                    juros) em vez de uma margem só sobre o custo real do conjunto.
  //                                    Default 1 (sem margem) — quem não passar este param (ex: o
  //                                    "Teste de cálculo" do admin, que quer ver o CUSTO puro) continua
  //                                    com o comportamento de sempre.
  //
  // Retorna breakdown completo (uso interno/admin, pode ter várias camadas de
  // child_breakdown se houver peças-módulo aninhadas, sempre em base de
  // CUSTO) + cost_total (custo puro, uso interno/admin) + total (custo x
  // margem — o único valor que o cliente deve ver).
  // ==========================================================================
  // BARRAS DE LED (2026-12-08, Matt: "vamos fornecer a barra de led inteira
  // sempre. se precisar mais de uma enviamos duas. nunca vamos cortar a barra.
  // a barra tem 2 metros, o custo é 7 dólares... calcular e enviar as barras
  // (sempre a mais) como item de almoxarifado"). A barra = perfil de alumínio
  // + difusor de plástico, item comprado código LED-BARRA-2M (migration 397,
  // attrs.comprimento_mm). Soma os metros de LED de TODAS as peças do módulo
  // (led_m do breakdown, × quantidade das peças-módulo) e arredonda PRA CIMA
  // em barras inteiras. Por MÓDULO: cada módulo leva as barras dele (o LED
  // não emenda de um móvel pro outro). Sem o item cadastrado: 2000 mm e $0
  // com aviso (nunca adivinhar preço).
  // LIGADA AO MODELO DE PERFIL (08/12, 2ª rodada — Matt: "vender a barra por
  // unidade... calcula quantas unidades conforme os rasgos do led. preciso
  // linkar ela lá no model profile"): o perfil (item led_perfil, o modelo da
  // janela do LED) aponta pra barra vendida em attrs.barra_item_id (ERP >
  // Itens comprados, campo "Barra de LED vendida"). Sem link = barra padrão
  // LED-BARRA-2M. Cada barra diferente vira uma linha.
  const LED_BARRA_CODIGO = 'LED-BARRA-2M';
  function ledBarraDoModelo(modeloId) {
    const mod = modeloId != null ? purchasedItemsById[modeloId] : null;
    const a = (mod && mod.attrs) || {};
    if (a.barra_item_id && purchasedItemsById[a.barra_item_id]) return purchasedItemsById[a.barra_item_id];
    if (a.barra_codigo) { const x = itemPorCodigo(a.barra_codigo); if (x) return x; }
    return itemPorCodigo(LED_BARRA_CODIGO);
  }
  function ledMetrosPorModelo(piece, pieceDims, qty) {
    if (!piece || !piece.led || !pieceDims) return undefined;
    const part = Object.assign({}, piece, { width_mm: pieceDims.width_mm, height_mm: pieceDims.height_mm, depth_mm: pieceDims.depth_mm });
    const out = {};
    ledLista(piece.led).forEach(function (um) {
      const L = ledLayoutDaPeca(part, um);
      if (!L || L.erro || !(L.comprimento_mm > 0)) return;
      const k = um.modelo_id != null ? String(um.modelo_id) : '';
      out[k] = (out[k] || 0) + L.comprimento_mm / 1000 * (qty || 1);
    });
    return Object.keys(out).length ? out : undefined;
  }
  function ledMetrosDoBreakdown(lista, fator, acc) {
    (lista || []).forEach(function (p) {
      if (!p) return;
      if (p.is_module) { ledMetrosDoBreakdown(p.child_breakdown, fator * (p.quantity || 1), acc); return; }
      const pm = p.led_m_por_modelo || (Number(p.led_m) > 0 ? { '': Number(p.led_m) } : null);
      if (!pm) return;
      Object.keys(pm).forEach(function (k) { acc[k] = (acc[k] || 0) + (Number(pm[k]) || 0) * fator; });
    });
    return acc;
  }
  // -> lista [{ item, barras, barra_mm, metros, custo, sem_preco }], uma por barra
  function ledBarrasDoModulo(breakdown) {
    const porModelo = ledMetrosDoBreakdown(breakdown, 1, {});
    const porBarra = {};
    Object.keys(porModelo).forEach(function (mid) {
      const m = porModelo[mid];
      if (!(m > 0.0005)) return;
      const it = ledBarraDoModelo(mid || null);
      const k = it ? String(it.id) : '';
      if (!porBarra[k]) porBarra[k] = { item: it, metros: 0 };
      porBarra[k].metros += m;
    });
    return Object.keys(porBarra).map(function (k) {
      const it = porBarra[k].item, metros = porBarra[k].metros;
      const barraMm = (it && it.attrs && Number(it.attrs.comprimento_mm) > 0) ? Number(it.attrs.comprimento_mm) : 2000;
      // SOMA NO PROJETO (08/12, Matt: "ele pode cortar sim / pode somar"): o
      // módulo paga a FRAÇÃO de barra que usa (metros ÷ comprimento da barra);
      // o arredondamento pra barra inteira é no TOTAL (separação do lote e
      // resumo do projeto: Pricing.ledBarrasInteiras).
      const barras = Math.round(metros * 1000 / barraMm * 10000) / 10000;
      const unit = it ? Number(it.purchase_price) || 0 : 0;
      return { item: it, barras: barras, barra_mm: barraMm, metros: metros, custo: unit * barras, sem_preco: !(unit > 0) };
    });
  }
  // Barras inteiras de uma lista de breakdowns (projeto/pedido): soma as
  // frações por barra e arredonda pra cima. -> [{ item_id, nome, barras, metros }]
  function ledBarrasInteiras(breakdowns) {
    const acc = {};
    (breakdowns || []).forEach(function (bd) {
      (bd || []).forEach(function (p) {
        if (!p || !/^led-barras/.test(String(p.piece_id))) return;
        const k = p.purchased_item_id || '';
        if (!acc[k]) acc[k] = { item_id: p.purchased_item_id || null, nome: p.purchased_item_name, fracao: 0, metros: 0 };
        acc[k].fracao += Number(p.led_barras) || 0;
        acc[k].metros += Number(p.led_total_m) || 0;
      });
    });
    return Object.keys(acc).map(function (k) {
      const a = acc[k];
      return { item_id: a.item_id, nome: a.nome, barras: Math.ceil(a.fracao - 1e-6), metros: Math.round(a.metros * 1000) / 1000 };
    });
  }
  const OVERSIZE = { min_mm: 1100, pct: 20 };
  function isOversizePanel(module, w, h, d) {
    const m = module || {};
    if (!(/pain[eé]|panel/i.test(String(m.family || '')) || /painel|panel/i.test(String(m.name || '')))) return false;
    const med = [Number(w) || 0, Number(h) || 0, Number(d) || 0].sort(function (x, y) { return y - x; });
    return med[0] > OVERSIZE.min_mm && med[1] > OVERSIZE.min_mm;
  }
  function calculateModulePrice(params) {
    const module = params.module;
    const pieces = params.pieces;
    const colorsByRole = params.colorsByRole || {};
    const hingeModel = params.hingeModel || defaultHingeModel || null;
    const slideModel = params.slideModel || null;
    const shelfQuantities = params.shelfQuantities || {};
    const dimOverrides = params.dimOverrides || {};
    const pieceColorOverrides = params.pieceColorOverrides || {};
    const width_mm = params.width_mm;
    const height_mm = params.height_mm;
    const depth_mm = params.depth_mm;
    const markupMultiplier = params.markupMultiplier || 1;

    const moduleDims = { W: width_mm, H: height_mm, D: depth_mm };
    const result = calculateAssembly(pieces, moduleDims, colorsByRole, hingeModel, slideModel, shelfQuantities, dimOverrides, pieceColorOverrides);

    // GAVETA SOLTA NO AMBIENTE (2026-10-12, Matt: "coloquei uma gaveta solta
    // e não está mostrando a corrediça no custo"). A corrediça sempre foi
    // cobrada pelo USO: slides_per_unit na linha do módulo PAI (ou no
    // agregado do Construtor) — a gaveta como peça-módulo paga 2 trilhos
    // (calculateModulePiece). Inserida DIRETO no ambiente ela é o módulo
    // raiz, não tem linha de uso nenhuma, e nenhuma peça dela carrega
    // slides_per_unit: saía sem corrediça, calada. Regra: módulo raiz que É
    // uma caixa de gaveta (tem lateral de gaveta, 'drawer_side', e nenhum
    // sub-módulo) paga 2 trilhos — o modelo próprio por profundidade
    // (params.ownSlideModels = module_slide_models + module_purchased_slides,
    // mesma escolha da peça-módulo), senão o do slot. Entra como linha
    // própria no breakdown (sem chapa: não corta, não desenha).
    const ehGavetaSolta = (pieces || []).some(function (p) { return p && p.position_role === 'drawer_side'; })
      && !(pieces || []).some(function (p) { return p && p.is_module; });
    if (ehGavetaSolta) {
      const escolhida = pickSlideModelByDepth(params.ownSlideModels, depth_mm) || params.ownSlideModel || slideModel;
      const trilhos = 2;
      if (escolhida && escolhida.price_per_unit > 0) {
        const custoCorredica = Number(escolhida.price_per_unit) * trilhos;
        result.breakdown.push({
          piece_id: 'corredica-raiz', reference: tr('pricing.slide_row', null, 'Corrediça'),
          description: null, origin: 'fabricacao', is_module: false, quantity: 1,
          width_mm: 0, height_mm: 0, depth_mm: 0, area_m2: 0, edge_band_m: 0,
          sheet_cost: 0, edge_cost: 0, labor_cost: 0, purchased_cost: 0, hinge_cost: 0, hinge_count: 0,
          slide_cost: custoCorredica, slides_per_unit: trilhos,
          slide_model_id: escolhida.id, slide_model_name: escolhida.name,
          slide_model_rail_length_mm: escolhida.rail_length_mm != null ? escolhida.rail_length_mm : null,
          piece_total: custoCorredica, labor_breakdown: null
        });
        result.total += custoCorredica;
      }
    }

    // Barras de LED do módulo inteiro (08/12) — linha comprada própria, entra
    // na margem dos comprados, no pedido, no $ Fábrica e na separação do lote.
    ledBarrasDoModulo(result.breakdown).forEach(function (ledBarras, n) {
      const itB = ledBarras.item;
      result.breakdown.push({
        piece_id: n ? 'led-barras-' + n : 'led-barras',
        reference: tr('pricing.led_bar_row', null, 'LED bar 2 m (profile + diffuser)'),
        description: null, origin: 'comprado', is_module: false, quantity: ledBarras.barras,
        width_mm: 0, height_mm: 0, depth_mm: 0, area_m2: 0, edge_band_m: 0,
        sheet_cost: 0, edge_cost: 0, labor_cost: 0, hinge_cost: 0, hinge_count: 0, slide_cost: 0,
        purchased_cost: ledBarras.custo,
        purchased_item_id: itB ? itB.id : null,
        purchased_item_name: (itB && itB.name) || 'LED bar 2 m',
        purchased_item_unit: 'un',
        purchased_item_qty: ledBarras.barras,
        purchased_margin_profile_id: (itB && itB.margin_profile_id) || null,
        led_barras: ledBarras.barras, led_barra_mm: ledBarras.barra_mm,
        led_total_m: Math.round(ledBarras.metros * 1000) / 1000,
        led_barra_sem_preco: ledBarras.sem_preco ? true : undefined,
        piece_total: ledBarras.custo, labor_breakdown: null
      });
      result.total += ledBarras.custo;
    });

    // ======================================================================
    // ITENS COMPRADOS (migration 119) — margem própria, aplicada aqui no topo
    // ======================================================================
    // Duas fontes de comprado, somadas no mesmo bucket:
    //   a) PEÇA comprada (um pé, um puxador — está no breakdown, tem posição
    //      e desenho): purchased_cost de cada folha;
    //   b) FERRAGEM DE MONTAGEM (tambor, pino, cavilha, suporte): não é peça
    //      de módulo nenhum, é consequência da FURAÇÃO. Vem de fora, por
    //      setModuleHardware, contada por Hardware.consumoDoModulo a partir
    //      dos furos que o .ban gera.
    //
    // A margem sai da mesma regra dos dois: perfil do ITEM > perfil padrão
    // dos comprados > margem do módulo. O último degrau é o que faz esta
    // mudança nascer neutra: sem perfil configurado, o comprado é
    // multiplicado exatamente pelo mesmo markup de antes.
    //
    // Aplicada AQUI e só aqui, pelo mesmo motivo do markupMultiplier: dentro
    // de calculateAssembly, uma peça-módulo aninhada componha margem sobre
    // margem.
    const markupComprado = function (perfilId) {
      if (perfilId && purchasedMarkupByProfile[perfilId] > 0) return purchasedMarkupByProfile[perfilId];
      if (purchasedMarkup > 0) return purchasedMarkup;
      return markupMultiplier;
    };

    const compradosPecas = collectPurchasedCost(result.breakdown);
    const ferragem = moduleHardware || [];
    const custoFerragem = ferragem.reduce(function (s, l) { return s + (Number(l.cost) || 0); }, 0);

    let vendaComprados = 0;
    Object.keys(compradosPecas.porPerfil).forEach(function (k) {
      vendaComprados += compradosPecas.porPerfil[k] * markupComprado(k);
    });
    ferragem.forEach(function (l) {
      vendaComprados += (Number(l.cost) || 0) * markupComprado(l.margin_profile_id);
    });

    // O que sobra depois de tirar o comprado leva a margem do MÓDULO.
    const custoFabricacao = result.total - compradosPecas.total;
    const custoTotal = result.total + custoFerragem;
    const totalSemFee = custoFabricacao * markupMultiplier + vendaComprados;
    // PAINEL OVERSIZE (04/12, Matt): painel com as DUAS maiores medidas acima de 1000 mm não cabe no
    // pallet, precisa de 2 pessoas, leva mais tempo e tem mais risco → fee de 25% do valor do painel.
    // Só painel inserido a partir de 04/12: o portal marca dimOverrides.__oversize na inserção; sem a
    // chave (painel antigo, pedido antigo, ERP) não cobra. Qualquer cor.
    const oversizeFee = (dimOverrides && dimOverrides.__oversize && isOversizePanel(module, width_mm, height_mm, depth_mm))
      ? Math.round(totalSemFee * OVERSIZE.pct) / 100 : 0;
    // Cor especial (408): sobra + seguro pelo custo, fora da margem
    const especialFee = especialFeeDoBreakdown(result.breakdown, 1);

    return {
      module_id: module.id,
      module_name: module.name,
      width_mm: width_mm,
      height_mm: height_mm,
      depth_mm: depth_mm,
      hinge_model_id: hingeModel ? hingeModel.id : null,
      slide_model_id: slideModel ? slideModel.id : null,
      shelf_quantities: shelfQuantities,
      dim_overrides: dimOverrides,
      breakdown: result.breakdown,       // uso interno/admin — NÃO mostrar ao cliente (custo puro)
      // Ferragem de montagem consumida por este módulo (migration 119) —
      // [{ item_id, name, unit, qty, unit_cost, cost }]. Uso interno/admin:
      // é o que alimenta a linha de comprados do $ Fábrica e a lista de
      // compra do pedido. null = catálogo de ferragem ainda não carregou
      // (que é diferente de "não leva ferragem", e o relatório precisa saber
      // a diferença pra não mostrar zero com cara de verdade).
      hardware: moduleHardware,
      purchased_cost: compradosPecas.total + custoFerragem,  // custo puro dos comprados
      cost_total: custoTotal,            // custo puro (sem margem) — uso interno/admin
      oversize_fee: oversizeFee,         // fee de painel oversize (já somada no total)
      especial_fee: especialFee || undefined, // cor especial: sobra + seguro 20% (custo, já somado no total)
      total: totalSemFee + oversizeFee + especialFee   // único valor que o cliente deve ver
    };
  }

  // ---- Volume (m³) — pedido do usuário: mostrar metragem cúbica/peso junto
  // com o preço, pro módulo/projeto/pedido. Mesma origem que já existe pro
  // preço (width_mm/height_mm/depth_mm de cada PEÇA-COMPONENTE, folha do
  // breakdown), só que somando volume em vez de custo. Peça-módulo
  // (is_module:true) NUNCA soma volume próprio — ela é só um container (as
  // dimensões dela são do vão, não de uma chapa real) — só as peças FOLHA
  // dentro de child_breakdown contam, recursivamente, na mesma lógica que
  // child_total já usa pra preço (child_total = childResult.total * qty,
  // pricing.js:500): o volume da sub-montagem também precisa multiplicar
  // pela quantidade da peça-módulo que a contém.
  function calculateVolumeM3(breakdown) {
    return (breakdown || []).reduce(function (sum, p) {
      if (!p) return sum;
      if (p.is_module) {
        return sum + calculateVolumeM3(p.child_breakdown) * (p.quantity || 1);
      }
      const pieceVolumeMm3 = (p.width_mm || 0) * (p.height_mm || 0) * (p.depth_mm || 0) * (p.quantity || 1);
      return sum + pieceVolumeMm3 / 1e9; // mm³ -> m³
    }, 0);
  }

  // ---- Peso (kg) com densidade POR COR — migration 152 (2026-09-03, pedido
  // do usuário: "o plywood... tem densidades diferentes, talvez tenhamos que
  // tirar a densidade das margens e colocar nas cores"). Mesma travessia
  // recursiva de calculateVolumeM3 (peça-módulo nunca soma peso próprio, só
  // as peças FOLHA em child_breakdown), mas em vez de multiplicar o volume
  // TOTAL por uma densidade global só no final, cada peça FOLHA resolve a
  // SUA PRÓPRIA densidade — via p.color_role_id (papel de cor da peça,
  // sempre presente no breakdown) buscado em colorsByRole (mesmo mapa que
  // resolvePiecesForViewer/nomeCor já usam) — e cai pra fallbackDensity
  // (a densidade global de sempre, pricing_settings.weight_density_kg_per_m3)
  // quando a cor não tem density_kg_per_m3 preenchido (null) ou colorsByRole
  // não foi passado. É por isso que "deixar tudo como padrão que existe
  // hoje" funciona sozinho: nenhuma cor tem density_kg_per_m3 até o usuário
  // preencher uma manualmente no ERP.
  function calculateWeightKg(breakdown, colorsByRole, fallbackDensityKgPerM3) {
    return (breakdown || []).reduce(function (sum, p) {
      if (!p) return sum;
      if (p.is_module) {
        return sum + calculateWeightKg(p.child_breakdown, colorsByRole, fallbackDensityKgPerM3) * (p.quantity || 1);
      }
      const t = Number(p.weight_shell_mm) || 0;
      const w = p.width_mm || 0, h = p.height_mm || 0, d = p.depth_mm || 0;
      // caixote comprado oco (migration 203): 2 laterais + frente + traseira + fundo
      const pieceVolumeM3 = (t > 0 ? (2 * h * d + 2 * h * w + w * d) * t : w * h * d) * (p.quantity || 1) / 1e9;
      const color = (colorsByRole || {})[p.color_role_id];
      const ownDensity = color ? Number(color.density_kg_per_m3) : NaN;
      const density = Number.isFinite(ownDensity) && ownDensity > 0 ? ownDensity : (Number(fallbackDensityKgPerM3) || 700);
      return sum + pieceVolumeM3 * density;
    }, 0);
  }

  /* MEDIDA DE CORTE INTEIRA (Matt, 16/10/2026): "0,alguma coisa em
     milímetro não funciona na prática". Regra dele: fração até ,7 (incluso)
     arredonda pra BAIXO, de ,8 (incluso) pra CIMA — 500,4 e 500,7 -> 500;
     500,8 -> 501. Vale pra comprimento/largura de peça e retalho, em tela,
     etiqueta, plano e máquina. NÃO vale pra espessura (19,5 é a chapa).
     Arredonda primeiro em 0,1 pra 500,8 não virar 500,7999 no float. */
  function arredondaMm(v) {
    const n = Number(v);
    if (!isFinite(n)) return v;
    const t = Math.round(n * 10) / 10;
    const base = Math.floor(t);
    const decimo = Math.round((t - base) * 10);
    return decimo >= 8 ? base + 1 : base;
  }

  const Pricing = {
    arredondaMm,
    evalFormula,
    setFormulaGlobals,
    applyVeioFrentes, veioFrentesDe, applyCabide, cabideDe, applyPush, pushDe, PUSH, itemPorCodigo,
    applyCanto90Asas, canto90AsasDe, canto90TemAsas, canto90FaixaAsa, CANTO90_ASA_PADRAO_MM,
    CANTO90_CLOSET_VAO_MIN_MM, canto90PadraoDe, canto90Espelhado, canto90TemPorta, canto90TemCabide, canto90TemNiveis, canto90NiveisDe, CANTO90_NIVEL_MIN_VAO_MM, canto90FaixaCabide, CANTO90_CABIDE_PADRAO_MM,
    applyCanto45Corte, canto45CorteDe, canto45TemChanfro, canto45FaixaCorte, canto45PortaDoCorte, canto45CorteDaPorta,
    CANTO45_CORTE_PADRAO_MM, CANTO45_PORTA_MIN_MM, CANTO45_PORTA_MAX_MM, CANTO45_LATERAL_MIN_MM,
    calculatePiece,
    // Espessura da chapa (2026-09-24, plywood 18mm) — E das fórmulas.
    // resolvePiecesForViewer (module-pieces.js) usa os três pra chegar no
    // MESMO E que calculateAssembly usa aqui.
    DEFAULT_THICKNESS_MM,
    colorThicknessMm,
    cascoThicknessMm,
    thicknessForPiece,
    effectiveColorsForPiece,
    // Migration 088 — a peça no plano da máquina (espessura/comprimento/
    // largura + de que eixo cada uma veio) e a metragem de fita derivada da
    // receita 0/2/4. Exportadas porque viewer3d.js precisa da MESMA resposta
    // pra pintar a face certa, e o cadastro precisa dela pra mostrar a
    // metragem antes de salvar.
    pecaNaMaquina,
    grainAxisForPiece,
    edgeBandMeters,
    // Migration 090 — preços dos quatro processos (corte, fita 2C, fita 4L,
    // furação). Chamado uma vez, logo depois de carregar pricing_settings.
    setProcessLabor,
    DUPLADO_SOBRA_MM,
    setHoleCounts,
    processLaborFor,
    setEspecialRates, getEspecialRates, especialNominal,
    ledComprimentoMm, ledMetros, ledEixos, ledBarrasDoModulo, ledBarrasInteiras, LED_BARRA_CODIGO, ledLayout, ledLayoutDaPeca, ledNormaliza, ledLista,
    // Migration 119 — itens comprados. Os três são publicadores (o chamador
    // avisa ANTES de pedir o preço), mesma mecânica de setProcessLabor/
    // setHoleCounts e pelo mesmo motivo: são ~8 pontos chamando
    // calculateModulePrice e acrescentar parâmetro em todos convida a
    // esquecer um. setModuleHardware é POR MÓDULO — quem calcula vários
    // módulos num laço publica antes de cada um.
    setPurchasedMarkup,
    setPurchasedMarkupByProfile,
    setPurchasedItems,
    setDefaultDensity, liftKitFor, receitaFita,
    setModuleHardware,
    setDefaultHingeModel,
    collectPurchasedCost,
    resolveBodyDims,
    hingeCountForDoorHeight,
    hingeEdgeMarginMm,
    materialDaCor,
    pickDrawerDepth,
    isBelowMinFixedDepth,
    pickNearestPreset,
    isBelowMinLockedPreset,
    clampToOwnRange,
    sobraDoTampoMm,
    recordSiblingVars,
    isPieceVisible,
    calculateAssembly,
    calculateModulePrice,
    isOversizePanel,
    OVERSIZE,
    calculateVolumeM3,
    calculateWeightKg
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Pricing;
  } else {
    global.Pricing = Pricing;
    global.arredondaMm = arredondaMm;
  }
})(typeof window !== 'undefined' ? window : globalThis);
