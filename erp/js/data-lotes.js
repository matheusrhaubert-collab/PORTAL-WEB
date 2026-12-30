/* Legno ERP — camada de dados do Lote e do Plano de Corte (migration 081).
 *
 * Tudo aqui vive no schema `erp` do MESMO Supabase. O acesso é por
 * supabaseClient.schema('erp') — exige que `erp` esteja em Settings -> API ->
 * Exposed schemas (o cabeçalho da migration 081 explica). Se faltar, a API
 * responde 404 e DATA.explainError não ajuda, então LOTES.explainError trata
 * esse caso por nome.
 *
 * REGRA QUE NÃO SE QUEBRA: nada aqui cria ou altera cadastro do portal. Os
 * pedidos, as cores e os tamanhos de chapa são LEITURA de public. A única
 * escrita fora do schema erp é... nenhuma.
 */

const LOTES = {};

LOTES.erp = function () {
  const sb = DATA.sb();
  return sb ? sb.schema('erp') : null;
};

LOTES.explainError = function (err) {
  const msg = (err && err.message) || String(err);
  /* "Invalid schema: erp" é o texto que o Supabase devolve hoje; versões
     anteriores do PostgREST diziam "The schema must be one of the following".
     Os três padrões significam a mesma coisa e pedem a mesma correção. */
  if (/invalid schema/i.test(msg) || /schema must be one of|The schema must be/i.test(msg) || /PGRST106/.test(msg)) {
    return 'O schema "erp" existe no banco mas não está liberado na API — por isso a requisição nem chega nas tabelas.\n\n' +
      'Como resolver, no painel do Supabase:\n' +
      '1. Project Settings → API (ou Data API, dependendo da versão do painel)\n' +
      '2. Procure o campo "Exposed schemas" — hoje ele tem public e graphql_public\n' +
      '3. Acrescente erp à lista e salve\n' +
      '4. Volte aqui e clique em "Tentar de novo"\n\n' +
      'Isso é feito uma vez só. Se ainda não rodou o database/migration_081_erp_lotes_plano_de_corte.sql, ' +
      'rode antes — o passo acima libera o acesso, mas as tabelas precisam existir.';
  }
  /* CUIDADO ao mexer daqui pra baixo: a primeira versão marcava QUALQUER
     "does not exist" como "falta rodar a 081", e isso escondeu por um bom
     tempo um erro que era outra coisa (uma coluna de public que faltava).
     Palpite errado com cara de certeza é pior que erro cru. Agora cada ramo
     exige evidência específica, e o texto do banco sempre aparece no fim. */
  if (/relation "?erp\./i.test(msg) || /'erp\.\w+'/.test(msg)) {
    return 'A tabela do schema erp não existe neste banco — falta rodar ' +
      'database/migration_081_erp_lotes_plano_de_corte.sql. Detalhe: ' + msg;
  }
  const col = msg.match(/column ([\w.]+) does not exist/i);
  if (col) {
    return 'A coluna ' + col[1] + ' não existe neste banco. Isso é uma migration anterior pendente, ' +
      'não a 081 — o Postgres derruba a consulta inteira quando UMA coluna pedida falta. ' +
      'Rode as migrations que estão faltando (a pasta database/ está numerada em ordem). Detalhe: ' + msg;
  }
  if (/does not exist/i.test(msg)) {
    return 'Algo que a consulta pediu não existe neste banco — provavelmente uma migration pendente. ' +
      'Detalhe: ' + msg;
  }
  return DATA.explainError(err);
};

/* ============================================================
   Cores e tamanhos de chapa (leitura de public — fonte única)
   ============================================================ */
LOTES.colors = function () {
  return DATA._once('erp_colors', async function () {
    const { data, error } = await DATA.sb().from('colors').select('*').order('name');
    if (error) throw error;
    return data || [];
  });
};

/* Pedra decorativa ("Stone · …", migration 362): só existe pra desenhar a
   bancada no portal. Não é material da fábrica, então não entra em estoque. */
LOTES.ehPedraDecor = function (c) { return !!c && c.render_kind === 'pedra'; };

LOTES.sheetSizes = function () {
  return DATA._once('erp_sheet_sizes', async function () {
    const { data, error } = await DATA.sb()
      .from('cutting_list_sheet_sizes').select('*').eq('active', true).order('sort_order');
    if (error) throw error;
    return data || [];
  });
};

/* ============================================================
   Parâmetros do plano
   ============================================================ */
LOTES.PARAM_DEFAULTS = {
  name: 'Novo perfil',
  kerf_mm: 4,
  trim_left_mm: 10, trim_right_mm: 10, trim_top_mm: 10, trim_bottom_mm: 10,
  trim_retalho_mm: 15, // refile menor, nos 4 lados, quando a chapa é um retalho do estoque
  strategy: 'guilhotina',
  first_cut: 'auto',
  allow_rotation: true,
  respect_grain: true,
  use_offcuts: true,
  offcut_priority: 'menor_primeiro',
  min_offcut_width_mm: 200,
  min_offcut_height_mm: 200,
  label_prefix: 'PC',
  label_show_client: true,
  label_show_module: true,
  label_show_edge: true,
  active: true
};

LOTES.params = async function () {
  const { data, error } = await LOTES.erp()
    .from('cut_plan_params').select('*').eq('active', true)
    .order('is_default', { ascending: false }).order('name');
  if (error) throw error;
  return data || [];
};

LOTES.paramById = async function (id) {
  const { data, error } = await LOTES.erp().from('cut_plan_params').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
};

LOTES.saveParams = async function (row) {
  const erp = LOTES.erp();
  /* Só um padrão por vez — o índice único no banco garante, mas ele ERRA em
     vez de trocar. Desmarcar antes deixa a tela funcionar como o usuário
     espera: marcar um novo padrão simplesmente troca o anterior. */
  if (row.is_default) {
    const q = erp.from('cut_plan_params').update({ is_default: false }).eq('is_default', true);
    if (row.id) q.neq('id', row.id);
    const { error: e0 } = await q;
    if (e0) throw e0;
  }
  const payload = Object.assign({}, row, { updated_at: new Date().toISOString() });
  /* trim_retalho_mm chegou na migration 159. Se o banco ainda não tem a
     coluna, salva o resto e avisa — o valor digitado ainda vale na geração
     (vai no params_snapshot do plano), só não fica gravado no perfil. */
  const semColuna = function (e) { return e && /trim_retalho_mm/.test(String(e.message || '')); };
  const grava = async function (pl) {
    if (pl.id) return erp.from('cut_plan_params').update(pl).eq('id', pl.id).select().maybeSingle();
    const ins = Object.assign({}, pl); delete ins.id;
    return erp.from('cut_plan_params').insert(ins).select().maybeSingle();
  };
  let r = await grava(payload);
  if (r.error && semColuna(r.error)) {
    const pl2 = Object.assign({}, payload); delete pl2.trim_retalho_mm;
    r = await grava(pl2);
    if (!r.error) LOTES.paramsMigrationPending = 'Refile do retalho não foi gravado no perfil: falta rodar a migration 159 (database/migration_159_refile_retalho.sql).';
  }
  if (r.error) throw r.error;
  return r.data;
};

LOTES.deleteParams = async function (id) {
  /* Soft delete: plano antigo aponta pra este perfil (params_id) e o histórico
     não pode perder a referência. active=false some da lista de escolha. */
  const { error } = await LOTES.erp().from('cut_plan_params').update({ active: false }).eq('id', id);
  if (error) throw error;
};

/* ============================================================
   Explosão de peças — de PEDIDO pra PEÇA de chapa
   ============================================================
   Duas origens, porque o portal grava pedido de dois jeitos:

   a) order_type 'modules' e 'project' → public.order_items.breakdown (jsonb).
      É a árvore calculada por Pricing.calculateAssembly. Peça-módulo
      (is_module) é sub-montagem, não peça física — precisa achatar até a
      folha. Peça com origin='comprado' (puxador, pé, ferragem) NÃO é cortada,
      fica de fora.

   b) order_type 'cutting_list' → public.cutting_list_items. A peça já vem
      pronta: comprimento, largura, espessura, cor, fita, veio.

   Isto é uma reimplementação deliberada de flattenOrderItemBreakdown +
   sortPieceCutDims (js/admin.js). Copiar 40 linhas é mais barato que fazer o
   ERP carregar admin.js inteiro — mas se a convenção de dimensão mudar lá,
   tem que mudar aqui junto.
*/

/* Espessura = menor das 3 dimensões, largura = a do meio, comprimento = maior.
   width/height/depth sozinhos não dizem qual é qual: depende de como a peça
   foi montada no módulo. Toda peça de chapa é fina num dos eixos. */
LOTES.sortCutDims = function (w, h, d) {
  const s = [Number(w) || 0, Number(h) || 0, Number(d) || 0].sort(function (a, b) { return a - b; });
  return { espessura_mm: s[0], largura_mm: LOTES.mmCorte(s[1]), comprimento_mm: LOTES.mmCorte(s[2]) };
};

/* Medida de corte inteira — regra do Matt (16/10): até ,7 pra baixo, de ,8
   pra cima (Pricing.arredondaMm, js/pricing.js). Comprimento e largura da
   peça NASCEM inteiros aqui, então plano, máquina, etiqueta e estoque de
   retalho só veem milímetro inteiro. Espessura fica de fora (19,5). */
/* Comprimento × largura REAIS da peça gravada no plano (erp.cut_plan_pieces).
   w_mm/h_mm são as medidas COMO A PEÇA FICOU NA CHAPA: quando o nesting gira
   a peça (rotated = true), w vira a largura e h o comprimento. Etiqueta,
   CSV e qualquer material pro operador têm que mostrar sempre comprimento ×
   largura do cadastro — senão sai trocado (erro visto 13/11: Stretcher
   (drawer) 508 × 162 saiu "162 × 508" na etiqueta). Posição na chapa
   (padrões de corte, XML, desenho) continua usando w/h como estão. */
LOTES.dimsPeca = function (p) {
  const w = Number(p.w_mm) || 0, h = Number(p.h_mm) || 0;
  return p.rotated ? { c: h, l: w } : { c: w, l: h };
};

LOTES.mmCorte = function (v) {
  return (typeof Pricing !== 'undefined' && Pricing.arredondaMm) ? Pricing.arredondaMm(v) : Math.round(Number(v) || 0);
};

/* COMPRIMENTO NO SENTIDO DO VEIO (2026-09-24). Matt, com o LT-26-0014 já
   cortado: "as portas do módulo 11 estão na horizontal e deveriam estar na
   vertical... painéis que mostram na vertical no projeto foram cortados na
   horizontal". O nesting põe o comprimento sempre no sentido do veio
   (NESTING, "peça com grain=true nunca gira"), e sortCutDims acima dizia que
   comprimento = maior medida — logo o veio seguia o LADO LONGO: porta mais
   larga que alta (377×328) saía deitada, painel "Vertical no Plano" largo,
   idem. O 3D nunca fez isso (lê positioning/veio/papel).

   Agora a peça de módulo traz `grain_axis` no breakdown ('w'|'h'|'d', a
   MESMA regra do desenho — Pricing.grainAxisForPiece): comprimento = medida
   nesse eixo, largura = a outra medida que não é a espessura. Pode ficar
   comprimento < largura (porta 328 × 377) — é o esperado: comprimento é
   "no sentido do veio", não "o maior". Sem grain_axis (pedido antigo) ou
   material SEM veio (aí a orientação não importa e o nesting gira à
   vontade), cai no sortCutDims de sempre. */
LOTES.cutDimsPeloVeio = function (leaf, hasGrain) {
  const base = LOTES.sortCutDims(leaf.width_mm, leaf.height_mm, leaf.depth_mm);
  const eixo = leaf && leaf.grain_axis;
  /* SEM VEIO TAMBÉM (2026-11-19, Matt, LT-26-0025 já cortado: Bottom Inf do
     módulo 8 — 502 de largura × 533 de fundo, Beige Textile sem veio — saiu
     "532 × 502" com EDGEBAND 2: a fita ia nas laterais da base, não na
     frente). A regra de 09/10 (comprimento no sentido do desenho: base/topo
     pela largura do módulo, lateral pela altura) só valia pra material com
     veio; sem veio caía no lado longo e invertia em módulo mais fundo que
     largo. Agora vale pra todo material. `hasGrain` só decide se o nesting
     pode girar (isso é no NESTING, não aqui). */
  if (eixo !== 'w' && eixo !== 'h' && eixo !== 'd') return base;
  const dims = { w: Number(leaf.width_mm) || 0, h: Number(leaf.height_mm) || 0, d: Number(leaf.depth_mm) || 0 };
  const fino = ['w', 'h', 'd'].reduce(function (a, k) { return dims[k] < dims[a] ? k : a; }, 'w');
  if (eixo === fino) return base; // dado ruim: veio no eixo da espessura
  const outro = ['w', 'h', 'd'].find(function (k) { return k !== fino && k !== eixo; });
  return { espessura_mm: dims[fino], largura_mm: LOTES.mmCorte(dims[outro]), comprimento_mm: LOTES.mmCorte(dims[eixo]) };
};

/* ESPESSURA = A DA COR, SEMPRE (2026-10-15, Matt, LT-26-0016 saiu com 3
   espessuras de White Tossini — 19, 19.5 e 20 — e virou 3 grupos de chapa).
   A medida "fina" da peça não é confiável como espessura: peça do
   Construtor vem em milímetro inteiro (layout-engine arredonda as bordas,
   19.5 vira 19 ou 20). Chapa é UM material: a espessura vem do cadastro da
   COR (colors.thickness_mm — plywood 18) e, sem valor cadastrado, 19.5
   (Egger/MDF — mesmo padrão do E em pricing.js). Sem cor nenhuma, fica a
   medida que veio. */
LOTES.ESPESSURA_PADRAO_MM = 19.5;
LOTES.espessuraDaCor = function (color, medida) {
  if (color) {
    const t = Number(color.thickness_mm);
    return t > 0 ? t : LOTES.ESPESSURA_PADRAO_MM;
  }
  /* SEM COR (27/11, pedido 00048 / L0030: frente sem cor saiu com 20 e,
     quando a cor foi corrigida, ficou num grupo separado do 19,5). Matt:
     "só existe 19,5 pra EGGER". Medida de 19 a 20 é o 19,5 arredondado pelo
     Construtor — volta pra 19,5. Outras (plywood 18, 38 colado) ficam. */
  const m = Number(medida) || 0;
  return (m >= 19 && m <= 20) ? LOTES.ESPESSURA_PADRAO_MM : m;
};

LOTES.flattenBreakdown = function (breakdown, multiplier, out, nomeDoPai, emGaveta, herdado) {
  out = out || [];
  // INCLINAÇÃO HERDADA (18/11): sub-módulo inclinado (migration 066) inclina
  // as peças de dentro. `herdado.tilt` = ângulo do conjunto pai;
  // `herdado.ids` = piece_id dos sub-módulos acima (pra pedido antigo buscar
  // a inclinação no cadastro — ver explodeOrders).
  herdado = herdado || { tilt: 0, ids: [] };
  // PEÇA DE GAVETA COM "(drawer)" NO NOME (2026-10-08, Matt: "componentes de
  // gaveta como stretcher e side quero ver em parênteses (drawer)... no back
  // também"). Toda peça cortada que mora dentro de um sub-módulo de gaveta
  // (nome com drawer/gaveta/caixote — ex. "Drawer Soft Closet Externa 2")
  // sai como "Stretcher (drawer)", "BACK (drawer)", "LEFT SIDE (drawer)"...
  // pra não confundir com o stretcher/back do casco na produção. A frente de
  // gaveta (sub-módulo de 1 peça só, "Front Drawer") não entra: já sai com o
  // nome próprio pelo nomeDoPai.
  const RE_GAVETA = /drawer|gaveta|caixote/i;
  (breakdown || []).forEach(function (p) {
    const qty = (p.quantity || 1) * multiplier;
    if (p.is_module) {
      // Sub-módulo de UMA peça cortada só (2026-09-25, Matt, lote LT-26-0014:
      // "as frentes de gaveta vem com nome porta, confunde muito"): o módulo
      // "Front Drawer" do catálogo é uma chapa só por dentro, e a chapa se
      // chama "Porta" no cadastro de componentes — o achatamento descia até
      // a folha e jogava fora o nome que o Matt deu à linha do módulo
      // ("Front Drawer 2", "Porta esquerda (2 folhas)", ...). Quando o
      // sub-módulo tem exatamente 1 peça de fabricação (comprado não conta:
      // puxador etc.) e nenhum sub-módulo aninhado, ele É essa peça — a
      // folha herda o nome do sub-módulo (reference_override, senão o nome
      // do módulo do catálogo — é o que pricing.js já põe em `reference`
      // da peça-módulo). Gaveta/casco (várias peças) continuam como antes.
      const filhos = p.child_breakdown || [];
      const cortadas = filhos.filter(function (c) { return !c.is_module && (c.origin || 'fabricacao') !== 'comprado'; });
      const temSubModulo = filhos.some(function (c) { return c.is_module; });
      const nomeUnico = (cortadas.length === 1 && !temSubModulo && p.reference) ? p.reference : null;
      // Só os filhos DIRETOS do sub-módulo de gaveta (não propaga pra baixo):
      // "Oven Tower > Base gaveta" é um conjunto casco+gaveta — o casco dele
      // não é peça de gaveta; a gaveta de verdade ("Gaveta rasa") é outro
      // sub-módulo dentro, que casa com o nome sozinho.
      const subGaveta = !nomeUnico && RE_GAVETA.test(String(p.reference || ''));
      LOTES.flattenBreakdown(filhos, qty, out, nomeUnico, subGaveta, {
        tilt: (Number(p.tilt_angle_deg) || 0) || herdado.tilt,
        ids: p.piece_id ? herdado.ids.concat([p.piece_id]) : herdado.ids
      });
      return;
    }
    // PEÇA SÓ DE MÃO DE OBRA (migration 198, "Montagem de porta"): 0×0×0,
    // sem chapa — não é folha de corte nem linha de etiqueta/pacote.
    if ((p.origin || 'fabricacao') !== 'comprado' && !(Number(p.width_mm) > 0) && !(Number(p.height_mm) > 0)) return;
    out.push({
      reference: (function () {
        const ref0 = (nomeDoPai && (p.origin || 'fabricacao') !== 'comprado') ? nomeDoPai : (p.reference || '—');
        // VEIO INVERTIDO (15/11, Matt: "coloca em letra maiúscula INVERTIDA na
        // descrição da peça pra sair na etiqueta e o operador saber"). Frente
        // com veio horizontal escolhido no projeto (grain_forced). Sempre no
        // FIM do nome — furacao-lote.js tira o sufixo pra casar peça × furo.
        const inv = (p.grain_forced && (p.origin || 'fabricacao') !== 'comprado') ? ' INVERTIDA' : '';
        const ref = ref0 + (Number(p.refilar_mm) > 0 ? ' REFILAR ' + Math.round(p.refilar_mm) : '');   // tampa curva (28/12)
        if (!emGaveta || nomeDoPai || (p.origin || 'fabricacao') === 'comprado') return ref + inv;
        return (RE_GAVETA.test(ref) ? ref : ref + ' (drawer)') + inv;
      })(),
      description: p.description || '—',
      origin: p.origin || 'fabricacao',
      color_role_id: p.color_role_id,
      width_mm: p.width_mm, height_mm: p.height_mm, depth_mm: p.depth_mm,
      edge_band_m: Number(p.edge_band_m) || 0,
      quantity: qty,
      // Pareamento de produção (migration 145) — carrega até explodeOrders
      // poder trocar "N peças vendidas" por "ceil(N/pair_group_size) peças
      // físicas de pair_physical_width_mm" na hora de montar o lote. Ver
      // Pricing.calculateLeafPiece (js/pricing.js) — mesmo par de campos.
      pair_group_size: p.pair_group_size || null,
      pair_physical_width_mm: p.pair_physical_width_mm || null,
      // Fita do cadastro (0/1/2/4, ver js/pricing.js calculateLeafPiece) —
      // pedido do Matt (21/09): a etiqueta precisa mostrar isso "conforme
      // cadastro", não só o metro linear (edge_band_m acima).
      edge_banding: (typeof p.edge_banding === 'number') ? p.edge_banding : null,
      // Eixo do veio (2026-09-24, ver LOTES.cutDimsPeloVeio) — null em
      // pedido gravado antes.
      grain_axis: p.grain_axis || null,
      grain_forced: !!p.grain_forced, // veio escolhido no projeto (15/11) — grainAxisDoLeaf não recalcula
      // Componente de origem (public.components.id) — pra buscar a fita no
      // cadastro quando o snapshot do pedido é anterior ao campo acima.
      piece_id: p.piece_id || null,
      // Modelo de gaveta (migration 203) — só o caixote comprado tem. Usado
      // pela tela de processos do lote (LOTES.processos).
      drawer_model: p.drawer_model || null,
      // Inclinação da peça (ou do conjunto pai) — vira ' INCLINADA' no nome
      // em explodeOrders. tilt_parent_ids: fallback pro pedido antigo.
      tilt_angle_deg: (Number(p.tilt_angle_deg) || 0) || herdado.tilt || 0,
      tilt_parent_ids: herdado.ids,
      especial_color_id: p.especial_color_id || null, // cor especial da peça (pricing, migration 408)
      // Painel 1 1/2" duplado (migration 385) — vira duplado_role 'final' no lote
      duplado: !!p.duplado
    });
  });
  return out;
};

/* LISTA DE COMPRA — GAVETAS DOVETAIL (2026-10-15, Matt: "quando for gaveta
   dovetail um botão com uma lista de gavetas com largura, altura e
   profundidade necessárias pra comprar"). O caixote é item COMPRADO, então
   não entra em batch_pieces (o lote só guarda o que se corta): lê direto o
   breakdown dos pedidos do lote. Agrupa por medida; cada linha diz em quais
   módulos ela vai (mesma numeração de 3 dígitos da etiqueta). */
LOTES.ehGavetaDovetail = function (leaf) {
  return !!leaf && (leaf.origin === 'comprado') &&
    (!!leaf.drawer_model || /^DOVETAIL\b/i.test(String(leaf.reference || '')));
};

/* Peças de um conjunto de pedidos, já agrupadas (mesma peça = mesma linha com
   quantidade somada). Devolve o formato de erp.batch_pieces, sem batch_id. */
/* Cor efetiva de uma peça do pedido (17/12). Devolve no formato de selected_colors
   ({ role_id, color_id, color_name }) ou o próprio sc0 (cor do papel). */
LOTES.corDaPecaNoPedido = function (item, leaf, sc0, colorById) {
  const pco = (item && item.piece_color_overrides) || {};
  const role = leaf && leaf.color_role_id;
  if (role) {
    const ids = [leaf.piece_id].concat((leaf.tilt_parent_ids || []).slice().reverse()).filter(Boolean);
    for (let i = 0; i < ids.length; i++) {
      const ov = pco[ids[i]] && pco[ids[i]][role];
      if (ov && ov.color_id) return { role_id: role, color_id: ov.color_id, color_name: ov.color_name || ((colorById[ov.color_id] || {}).name) || null };
    }
  }
  if (leaf && leaf.especial_color_id && colorById[leaf.especial_color_id]) {
    return { role_id: role || null, color_id: leaf.especial_color_id, color_name: colorById[leaf.especial_color_id].name };
  }
  return sc0;
};

LOTES.explodeOrders = async function (orderIds) {
  if (!orderIds || !orderIds.length) return [];
  const sb = DATA.sb();
  const colors = await LOTES.colors();
  const colorById = {};
  const colorByName = {};
  colors.forEach(function (c) { colorById[c.id] = c; colorByName[(c.name || '').toLowerCase()] = c; });

  const { data: orders, error: eo } = await sb.from('orders').select('*').in('id', orderIds);
  if (eo) throw eo;

  /* order_type só existe a partir da migration 051. Se o banco for anterior,
     o campo vem undefined — e undefined !== 'cutting_list' cai no ramo de
     módulo, que é justamente o comportamento correto pra um banco que ainda
     não tinha pedido de planilha. */
  /* PEDIDO PROMOB (27/11, migration 352): os itens do XML não têm peças — as
     peças vêm da lista que a fábrica sobe no ERP, gravada em cutting_list_items
     do pedido, igual ao pedido de plano de corte. */
  const porLista = function (o) { return o.order_type === 'cutting_list' || o.order_type === 'promob'; };
  const moduleOrderIds = (orders || []).filter(function (o) { return !porLista(o); }).map(function (o) { return o.id; });
  const cutlistOrderIds = (orders || []).filter(porLista).map(function (o) { return o.id; });

  const [itemsRes, cutRes] = await Promise.all([
    moduleOrderIds.length
      ? sb.from('order_items').select('id, order_id, module_name, quantity, selected_colors, piece_color_overrides, breakdown, sort_order').in('order_id', moduleOrderIds).order('sort_order')
      : Promise.resolve({ data: [] }),
    cutlistOrderIds.length
      ? sb.from('cutting_list_items').select('*').in('order_id', cutlistOrderIds).order('sort_order')
      : Promise.resolve({ data: [] })
  ]);
  if (itemsRes.error) throw itemsRes.error;
  if (cutRes.error) throw cutRes.error;

  const orderById = {};
  (orders || []).forEach(function (o) { orderById[o.id] = o; });

  /* Fita "conforme cadastro" pra pedido ANTIGO. order_items.breakdown é um
     snapshot gravado na hora do orçamento; `edge_banding` só passou a
     entrar nele em 21/09 (js/pricing.js). Todo pedido orçado antes disso
     não tem a chave — e o lote saía com EDGEBAND 0 em TODAS as peças, mesmo
     com metro de fita > 0 (achado do Matt no LT-26-0014, 21/09-9). Pra
     essas, busca o valor atual em public.components pelo piece_id do leaf.
     Pedido novo continua usando o snapshot (é o que estava valendo no
     orçamento). */
  /* Mesma rede de segurança pro VEIO (2026-09-24, ver cutDimsPeloVeio):
     `grain_axis` só entra no breakdown a partir de hoje. Pedido antigo (o
     KITCHEN01 inteiro, e tudo que já estava orçado) não tem — e cairia no
     lado longo, que é exatamente o erro (porta larga deitada). Pra essas,
     recalcula o eixo com Pricing.grainAxisForPiece a partir do cadastro
     ATUAL da peça (papel, positioning do tipo, veio do componente), pelo
     piece_id. Peça do Construtor de pedido antigo (piece_id 'lay:...', não
     existe no catálogo) fica sem — só o pedido novo cobre essas. */
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const missingPieceIds = new Set();
  const missingGrainIds = new Set();
  (itemsRes.data || []).forEach(function (item) {
    LOTES.flattenBreakdown(item.breakdown, 1).forEach(function (leaf) {
      /* Só id de CADASTRO (uuid de module_components). Peça do Construtor
         ('lay:<nó>:<i>:<id>') ou de modelo trocado ('dm:…'/'gm:…') não existe
         no catálogo — e um id assim no .in() derrubava a consulta inteira:
         "invalid input syntax for type uuid" ao criar o lote (Matt,
         15/10). Essas ficam com o snapshot do pedido. */
      if (typeof leaf.edge_banding !== 'number' && leaf.piece_id && UUID_RE.test(String(leaf.piece_id))) missingPieceIds.add(leaf.piece_id);
      /* 2026-10-09 (LT-26-0015): TODA peça de catálogo recalcula o eixo do
         veio pelo cadastro, não só a que não tem snapshot — o grain_axis
         gravado no pedido antes de hoje caía no LADO LONGO pra
         base/topo/prateleira/lateral sem positioning (base 497 × 590 saiu
         com o veio de frente pra trás). Ver Pricing.grainAxisForPiece. Só id
         uuid (module_components.id); peça do Construtor ('lay:...') fica no
         snapshot. */
      if (leaf.piece_id && UUID_RE.test(String(leaf.piece_id))) missingGrainIds.add(leaf.piece_id);
      // Inclinação (18/11): sub-módulos acima da peça também entram — o
      // conjunto inclinado (migration 066) mora no link do sub-módulo.
      (leaf.tilt_parent_ids || []).forEach(function (id) { if (UUID_RE.test(String(id))) missingGrainIds.add(id); });
    });
  });
  const compEdge = {}; // piece_id (module_components.id) -> components.edge_banding
  /* Pareamento pelo cadastro ATUAL (10/11, Ripa horizontal): o breakdown do
     pedido é uma foto do dia do envio — peça que passou a ser pareada DEPOIS
     (pair_group_size preenchido no componente) entrava solta no lote de
     pedido já enviado. O que está no pedido continua valendo; o cadastro só
     completa quando o pedido não tem. */
  const compPair = {}; // piece_id -> { n, w }
  const compVeio = {}; // piece_id -> { position_role, positioning, veio } (pro grain_axis de pedido antigo)
  const compTilt = {}; // piece_id -> ângulo de inclinação (peça ou sub-módulo) pelo cadastro atual
  const todosIds = Array.from(new Set(Array.from(missingPieceIds).concat(Array.from(missingGrainIds))));
  if (todosIds.length) {
    // piece_id do breakdown é public.module_components.id (a posição da peça
    // no módulo); a fita/veio moram em public.components (component_id) e o
    // positioning no tipo do componente.
    // Em blocos de 120 ids: desde 09/10 entra TODA peça do lote (não só a
    // sem snapshot), e a lista inteira num .in() estoura o tamanho da URL.
    async function emBlocos(tabela, cols, ids) {
      const out = [];
      for (let i = 0; i < ids.length; i += 120) {
        const { data, error } = await sb.from(tabela).select(cols).in('id', ids.slice(i, i + 120));
        if (error) throw error;
        (data || []).forEach(function (r) { out.push(r); });
      }
      return out;
    }
    let mcs;
    try {
      mcs = await emBlocos('module_components', 'id, component_id, position_role, tilt_angle_deg, grain_dir', todosIds);
    } catch (e) { // banco sem a coluna (anterior à migration 066): segue sem inclinação do conjunto
      mcs = await emBlocos('module_components', 'id, component_id, position_role', todosIds);
    }
    const compIds = Array.from(new Set((mcs || []).map(function (m) { return m.component_id; }).filter(Boolean)));
    const comps = compIds.length
      ? await emBlocos('components', 'id, edge_banding, veio, position_role, pair_group_size, pair_physical_width_mm, tilt_angle_deg, component_types(positioning)', compIds)
      : [];
    const ebByComp = {}, veioByComp = {}, pairByComp = {}, tiltByComp = {};
    (comps || []).forEach(function (cp) {
      ebByComp[cp.id] = cp.edge_banding;
      if (Number(cp.tilt_angle_deg)) tiltByComp[cp.id] = Number(cp.tilt_angle_deg);
      if (cp.pair_group_size > 1 && cp.pair_physical_width_mm > 0) pairByComp[cp.id] = { n: cp.pair_group_size, w: cp.pair_physical_width_mm };
      veioByComp[cp.id] = {
        veio: cp.veio || 'livre',
        position_role: cp.position_role || null,
        positioning: cp.component_types ? cp.component_types.positioning : null
      };
    });
    (mcs || []).forEach(function (m) {
      compEdge[m.id] = ebByComp[m.component_id];
      const tl = Number(m.tilt_angle_deg) || tiltByComp[m.component_id] || 0;
      if (tl) compTilt[m.id] = tl;
      if (pairByComp[m.component_id]) compPair[m.id] = pairByComp[m.component_id];
      const v = veioByComp[m.component_id];
      // grain_dir = veio de uso da linha (29/11, closet canto 90°) — Pricing.grainAxisForPiece respeita
      if (v) compVeio[m.id] = Object.assign({}, v, { position_role: m.position_role || v.position_role || 'other', grain_dir: m.grain_dir || null });
    });
  }
  // Eixo do veio: recalculado do cadastro ATUAL (regra corrigida em 09/10)
  // sempre que der; o snapshot do pedido só vale pra peça sem cadastro
  // (Construtor) — ver nota em missingGrainIds acima.
  /* PRATELEIRA INCLINADA (18/11, Matt, foto da etiqueta do FAST CLOSET 9
     INCLINED SHELF que saiu só "FAST SHELF": "quando a prateleira for
     inclinada deve mostrar no nome da peça"). Inclinada = a peça ou algum
     sub-módulo acima dela tem tilt_angle_deg ≠ 0 — no snapshot do pedido
     (pedido novo) ou no cadastro atual (pedido antigo). Sufixo no FIM do
     nome, igual ao INVERTIDA; furacao-lote.js tira os dois pra casar furo. */
  function nomeComInclinacao(leaf) {
    const ref = leaf.reference || '—';
    if (/\bINCLINADA\b/.test(ref)) return ref;
    // Ripa da prateleira inclinada (Ripa horizontal, pareada 2×76) não leva
    // o aviso: é peça pareada — o nome tem que bater pra juntar no par.
    if (leaf.pair_group_size > 1 || (leaf.piece_id && compPair[leaf.piece_id])) return ref;
    let incl = !!Number(leaf.tilt_angle_deg);
    if (!incl && leaf.piece_id && compTilt[leaf.piece_id]) incl = true;
    if (!incl) incl = (leaf.tilt_parent_ids || []).some(function (id) { return !!compTilt[id]; });
    return incl ? ref + ' INCLINADA' : ref;
  }
  function grainAxisDoLeaf(leaf) {
    // veio escolhido no projeto (frentes na horizontal, 15/11): vale o do pedido
    if (leaf.grain_forced && leaf.grain_axis) return leaf.grain_axis;
    const cad = leaf.piece_id ? compVeio[leaf.piece_id] : null;
    if (cad && typeof Pricing !== 'undefined' && Pricing.grainAxisForPiece) {
      const eixo = Pricing.grainAxisForPiece(cad, leaf);
      if (eixo) return eixo;
    }
    return leaf.grain_axis || null;
  }

  const grouped = new Map();
  function add(row) {
    /* Chave de agrupamento: o que faz duas peças serem A MESMA peça pro corte.
       Módulo entra na chave de propósito — na bancada importa saber de qual
       móvel a peça é, mesmo que a medida bata com a de outro. */
    /* NÚMERO do módulo também entra na chave (pedido do Matt, 21/09-10):
       2 módulos idênticos do mesmo pedido geravam UMA linha com quantidade
       somada e a etiqueta saía "MÓD 47, 48, 51" em todas — ele quer cada
       peça física apontando pra UM módulo só ("fica mais fácil de separar
       e organizar"). Exceção: peça com pareamento de produção (migration
       145, pair_group_size > 1) continua fundindo entre módulos, senão o
       ceil(vendidos / pair) viraria 1 chapa por módulo em vez de 1 pra
       cada N — nessa a etiqueta segue listando os módulos. */
    const moduleKey = (row.pair_group_size > 1) ? '' : (row.module_number || '');
    const key = [row.order_id, row.module_name, moduleKey, row.reference, row.description,
      row.comprimento_mm.toFixed(1), row.largura_mm.toFixed(1), row.espessura_mm.toFixed(1),
      row.color_id || row.color_name, row.edge_banding, row.has_grain].join('|');
    if (!grouped.has(key)) grouped.set(key, Object.assign({}, row, { quantity: 0, edge_band_m: 0, _moduleNumbers: new Set(), _orderItemIds: new Set() }));
    const g = grouped.get(key);
    g.quantity += row.quantity;
    g.edge_band_m += row.edge_band_m || 0;
    // Normalmente 1 módulo só, mas se o MESMO módulo aparecer 2x no pedido
    // como itens separados (em vez de aumentar a quantidade), a peça funde
    // (module_name entra na chave) e os dois números precisam sobreviver.
    if (row.module_number) g._moduleNumbers.add(row.module_number);
    // order_item_id (migration 158) — mesma lógica: guarda TODOS os
    // order_items que caíram nesta linha fundida, pro visor 3D da peça
    // (#/peca/:codigo) saber qual(is) módulo(s) reabrir.
    if (row.order_item_id) g._orderItemIds.add(row.order_item_id);
  }

  // Número do módulo "conforme listagem" (pedido do Matt, 21/09) — mesma
  // convenção do portal (js/portal-02-pedidos.js renderOrderDetailItemCard:
  // `idx+1`, 2 dígitos) sobre o MESMO array já ordenado por sort_order, só
  // que contado por pedido em vez de por índice de array (itemsRes.data
  // mistura itens de vários pedidos numa única query .in(...)).
  const moduleSeq = {};
  (itemsRes.data || []).forEach(function (item) {
    const order = orderById[item.order_id] || {};
    moduleSeq[item.order_id] = (moduleSeq[item.order_id] || 0) + 1;
    // 3 algarismos (pedido do Matt, 21/09, especificamente pra etiqueta
    // impressa — "deixa 3 algarismos"). Diverge de propósito do Detalhe
    // do Pedido no Portal, que usa 2 (js/portal-02-pedidos.js
    // renderOrderDetailItemCard) — são 2 públicos diferentes, o Portal não
    // muda aqui.
    const moduleNumber = String(moduleSeq[item.order_id]).padStart(3, '0');
    LOTES.flattenBreakdown(item.breakdown, item.quantity || 1).forEach(function (leaf) {
      if (leaf.origin === 'comprado') return; // ferragem não se corta
      /* Cor por papel (migration 035): selected_colors é o jsonb do pedido,
         casado pelo role_id da peça. */
      const sc0 = (item.selected_colors || []).find(function (x) { return x.role_id === leaf.color_role_id; });
      /* COR POR PEÇA (17/12, Matt: "criei um pedido com a cor nova Milkshake e foi produzido em BRANCO"):
         a cor trocada só em algumas peças (piece_color_overrides, migration 046) nunca chegava no lote —
         o lote só olhava a cor do papel (selected_colors). Ordem: override da própria peça → do
         sub-módulo mais próximo acima dela → cor especial gravada na peça pelo preço → cor do papel. */
      const sc = LOTES.corDaPecaNoPedido(item, leaf, sc0, colorById);
      const color = sc && sc.color_id ? colorById[sc.color_id] : null;
      // comprimento no sentido do VEIO quando o material tem veio (ver
      // LOTES.cutDimsPeloVeio) — antes era sempre o lado longo
      const dims = LOTES.cutDimsPeloVeio(Object.assign({}, leaf, { grain_axis: grainAxisDoLeaf(leaf) }), !!(color && color.has_grain));
      if (!(dims.comprimento_mm > 0) || !(dims.largura_mm > 0)) return;
      add({
        order_id: item.order_id,
        source: 'order_item',
        client_name: order.client_name || null,
        module_name: item.module_name || '—',
        reference: nomeComInclinacao(leaf),
        description: leaf.description,
        comprimento_mm: dims.comprimento_mm,
        largura_mm: dims.largura_mm,
        /* PAINEL 1 1/2" DUPLADO (04/12, migration 385): a peça do pedido é a
           FINAL (2 chapas coladas) — espessura 2× a da cor. As 2 flatbords
           (+20 mm, sem fita) saem pelo botão "Preparar duplados" do lote
           (erp/js/duplados.js), depois de olhar o estoque de refugo. */
        espessura_mm: leaf.duplado ? 2 * LOTES.espessuraDaCor(color, dims.espessura_mm / 2) : LOTES.espessuraDaCor(color, dims.espessura_mm),
        duplado_role: leaf.duplado ? 'final' : undefined,
        quantity: leaf.quantity,
        color_id: color ? color.id : (sc ? sc.color_id : null),
        color_name: sc ? sc.color_name : null,
        // Antes disto era sempre 0 (hardcoded) — bug real, achado 21/09: a
        // etiqueta nunca conseguia mostrar "2 lados"/"4 lados" pra peça de
        // módulo, só o metro linear. `leaf.edge_banding` já vem clampado a
        // 0/1/2/4 em Pricing.calculateLeafPiece; aqui só falta descartar o 1
        // (Flatbord 1C sem pareamento não deveria existir, mas o CHECK de
        // erp.batch_pieces só aceita 0/2/4 — mesma regra do comentário da
        // migration 145 logo abaixo, sobre o pareamento forçar 2).
        edge_banding: (function () {
          const eb = (typeof leaf.edge_banding === 'number') ? leaf.edge_banding
            : (leaf.piece_id && typeof compEdge[leaf.piece_id] === 'number' ? compEdge[leaf.piece_id] : null);
          return (eb === 2 || eb === 4) ? eb : 0;
        })(),
        edge_band_m: (leaf.edge_band_m || 0) * leaf.quantity,
        /* Veio vem do MATERIAL (migration 083), não da peça. Pedido de módulo
           nunca teve esse dado por peça mesmo — a cor é a única fonte. */
        has_grain: !!(color && color.has_grain),
        // Pareamento de produção (migration 145) — mesma referência/dims/cor
        // dentro do MESMO pedido soma quantidade normal em `add()`; o
        // pareamento em si (virar N vendidos em ceil(N/pair_group_size)
        // peças físicas mais largas) só acontece DEPOIS, com o total já
        // fechado — ver o passo logo antes de `const rows = ...` abaixo.
        pair_group_size: leaf.pair_group_size || (compPair[leaf.piece_id] ? compPair[leaf.piece_id].n : null),
        pair_physical_width_mm: leaf.pair_physical_width_mm || (compPair[leaf.piece_id] ? compPair[leaf.piece_id].w : null),
        // Módulo/pedido (pedido do Matt, 21/09) — ver moduleSeq acima e
        // migration 157.
        module_number: moduleNumber,
        po_name: order.po_name || null,
        // Vínculo com o order_item de origem (migration 158) — o visor 3D
        // da peça (#/peca/:codigo) usa isto pra reconstruir o módulo.
        order_item_id: item.id
      });
    });
  });

  (cutRes.data || []).forEach(function (r) {
    const order = orderById[r.order_id] || {};
    const color = r.color_id ? colorById[r.color_id] : null;
    add({
      order_id: r.order_id,
      source: 'cutting_list',
      client_name: order.client_name || null,
      module_name: r.op || order.po_name || 'Plano de corte',
      reference: r.part_name || '—',
      description: r.obs || '—',   // a coluna é 'obs' (migration 051), não 'notes'
      comprimento_mm: LOTES.mmCorte(Number(r.comprimento_mm) || 0),
      largura_mm: LOTES.mmCorte(Number(r.largura_mm) || 0),
      espessura_mm: LOTES.espessuraDaCor(color, r.espessura_mm),
      quantity: Math.max(1, Math.round(Number(r.quantity)) || 1),
      color_id: r.color_id || null,
      color_name: color ? color.name : null,
      edge_banding: Number(r.edge_banding) || 0,
      edge_band_m: 0,
      /* OR, não substituição: a cor decide o padrão (migration 083) e a peça
         só sabe ACRESCENTAR veio — pra travar a orientação de uma peça
         específica por desenho, mesmo num material liso. Peça nunca remove o
         veio de um material que tem. */
      has_grain: !!(color && color.has_grain) || !!r.has_grain,
      // Plano de corte não tem "módulo" (é planilha avulsa, r.op já vira
      // module_name acima) — só o número do pedido mesmo.
      module_number: null,
      po_name: order.po_name || null,
      // Sem order_item (migration 158) — plano de corte avulso não tem
      // módulo nenhum pra reabrir no visor 3D.
      order_item_id: null
    });
  });

  /* ============================================================
     Pareamento de produção (migration 145) — "Flatbord 1C" / Ripa
     ============================================================
     Matt, 27/08: a Ripa é vendida em metade de uma chapa (Flatbord 1C,
     38mm de largura de face) — mas se corta em pares: 1 chapa de 76mm de
     largura, fitada nos 2 comprimentos, DEPOIS partida ao meio. "se eu
     cobrar 2 pra todos, fica caro. se eu nao juntar no plano de corte vai
     dar problema [...] pra cada 2 vendidos ele gere uma peça com
     comprimento dele e 76mm de largura. 2c."
     
     O PREÇO que o cliente paga (sheet_cost/edge_cost em pricing.js) já é
     por unidade — metade da chapa + 1 fita — e este passo NÃO mexe nisso,
     só troca o que vai pro PLANO DE CORTE: agora que `g.quantity` já é o
     total vendido desta referência+medida+cor NESTE pedido (grouped por
     `add()` acima), quantas peças físicas produzir é
     ceil(quantidade_vendida / pair_group_size) — e cada uma sai na largura
     cheia (pair_physical_width_mm), fitada nos 2 comprimentos (a peça
     física é fitada INTEIRA antes de ser partida — cada metade fica com
     fita só de 1 lado, que é o que o preço por unidade já cobra).
     Ímpar sempre arredonda pra CIMA: vender 1 produz 1 chapa (2 metades,
     1 sobra física — o Matt lida com isso na bancada, o sistema não
     rastreia sobra de peça já cortada, só de chapa inteira). Vender 2
     produz exatamente 1 chapa, sem sobra.
     
     Só afeta linhas cujo componente tem `pair_group_size` configurado
     (migration 145) — a imensa maioria das peças não passa por aqui. */
  grouped.forEach(function (g) {
    if (!(g.pair_group_size > 1) || !(g.pair_physical_width_mm > 0)) return;
    const vendidos = g.quantity;
    const chapas = Math.ceil(vendidos / g.pair_group_size);
    g.description = (g.description && g.description !== '—' ? g.description + ' — ' : '')
      + 'peça física pareada (' + g.pair_group_size + '×) — ' + vendidos + ' vendido' + (vendidos === 1 ? '' : 's');
    g.quantity = chapas;
    g.largura_mm = g.pair_physical_width_mm;
    g.edge_banding = 2; // fitada nos 2 comprimentos ANTES de partir ao meio
    g.edge_band_m = 2 * (g.comprimento_mm / 1000) * chapas;
  });

  /* pair_group_size/pair_physical_width_mm só existem pra este passo de
     pareamento (chegam via flattenBreakdown/add acima) — erp.batch_pieces
     NÃO tem essas colunas (migration 145 só as criou em public.components;
     de propósito, ver cabeçalho da 145: "Nao mexi nos CHECKs de
     erp.batch_pieces"). Se sobrar essa chave no objeto (mesmo como null),
     o insert de erp.batch_pieces quebra com "Could not find the
     'pair_group_size' column of 'batch_pieces' in the schema cache" —
     bug real, achado 21/09 com o Matt testando o primeiro pedido de
     verdade (nenhuma peça carregava, sem nenhum erro visível na tela até
     ele clicar em "Recarregar peças"). Apagar as duas chaves aqui, DEPOIS
     de consumidas pelo pareamento acima, é o que faz o comentário da
     função (linha ~200: "Devolve o formato de erp.batch_pieces, sem
     batch_id") ser verdade de fato. */
  grouped.forEach(function (g) {
    delete g.pair_group_size;
    delete g.pair_physical_width_mm;
    // _moduleNumbers era só um Set de trabalho (ver add() acima) — vira o
    // texto final da coluna module_number ("01" sozinho, ou "01, 03" quando
    // 2 módulos idênticos do mesmo pedido se fundiram na mesma linha).
    g.module_number = (g._moduleNumbers && g._moduleNumbers.size)
      ? Array.from(g._moduleNumbers).sort().join(', ') : null;
    delete g._moduleNumbers;
    // order_item_ids (migration 158) — mesmo padrão do module_number logo
    // acima, só que vira array (não texto): #/peca/:codigo lê isto pra
    // saber qual(is) order_item(s) reconstruir no visor 3D.
    g.order_item_ids = (g._orderItemIds && g._orderItemIds.size) ? Array.from(g._orderItemIds) : [];
    delete g._orderItemIds;
    // order_item_id (singular, SEM S) só existe pra add() poder alimentar o
    // Set acima (ver leaf/cutlist add({...}), abaixo) — Object.assign(g,
    // row, ...) na criação do grupo copia TODAS as chaves de `row`, essa
    // incluída. erp.batch_pieces só tem a coluna order_item_ids (plural);
    // sem apagar a singular aqui, o insert quebra com "Could not find the
    // 'order_item_id' column of 'batch_pieces' in the schema cache" —
    // MESMO bug de pair_group_size logo acima (achado pelo Matt, 21/09,
    // testando esta função pela 2ª vez: "deu isso no f12 e nao puxou
    // nenhuma peca").
    delete g.order_item_id;
  });

  const rows = Array.from(grouped.values()).filter(function (r) {
    return r.comprimento_mm > 0 && r.largura_mm > 0 && r.espessura_mm > 0;
  });
  rows.sort(function (a, b) {
    return String(a.color_name || '').localeCompare(String(b.color_name || '')) ||
      (a.espessura_mm - b.espessura_mm) ||
      String(a.module_name).localeCompare(String(b.module_name)) ||
      String(a.reference).localeCompare(String(b.reference));
  });
  rows.forEach(function (r, i) { r.sort_order = i; });
  return rows;
};

/* ============================================================
   Lotes
   ============================================================ */
LOTES.batches = async function () {
  const sel = function (extra) {
    return LOTES.erp().from('batches')
      .select('*, batch_orders(order_id), batch_pieces(id, quantity' + extra + '), cut_plans(id, version, total_sheets, created_at' + extra.replace('duplado_role', 'kind') + ')')
      .order('created_at', { ascending: false }).limit(200);
  };
  /* duplado_role (migration 385): as 2 flatbords do painel 1 1/2" não contam
     como peça do lote (não têm código, não são apontadas); plano do refilo
     (kind 'duplado') não é o "plano do lote". Sem a 385 cai na consulta antiga. */
  let { data, error } = await sel(', duplado_role');
  if (error) ({ data, error } = await sel(''));
  if (error) throw error;
  (data || []).forEach(function (b) {
    b.batch_pieces = (b.batch_pieces || []).filter(function (p) { return p.duplado_role !== 'blank'; });
    b.cut_plans = (b.cut_plans || []).filter(function (p) { return p.kind !== 'duplado'; });
  });
  return data || [];
};

LOTES.batch = async function (id) {
  const erp = LOTES.erp();
  const [b, pieces, plans, orders] = await Promise.all([
    erp.from('batches').select('*').eq('id', id).maybeSingle(),
    erp.from('batch_pieces').select('*').eq('batch_id', id).order('sort_order'),
    erp.from('cut_plans').select('*').eq('batch_id', id).order('version', { ascending: false }),
    erp.from('batch_orders').select('order_id, added_at').eq('batch_id', id)
  ]);
  if (b.error) throw b.error;
  if (!b.data) return null;
  if (pieces.error) throw pieces.error;
  if (plans.error) throw plans.error;
  if (orders.error) throw orders.error;

  const batch = b.data;
  // Lote antigo (antes de 16/10) ainda tem medida quebrada gravada:
  // arredonda na leitura, pra plano/etiqueta novos já saírem inteiros.
  batch._pieces = (pieces.data || []).map(function (p) {
    return Object.assign({}, p, { comprimento_mm: LOTES.mmCorte(p.comprimento_mm), largura_mm: LOTES.mmCorte(p.largura_mm) });
  });
  /* Plano do REFILO do painel 1 1/2" (migration 385, kind 'duplado', código
     D0001, versão negativa) não é o plano do lote: fica em _dupPlans. Telas
     que procuram código de peça (Apontar) olham os dois. */
  batch._plans = (plans.data || []).filter(function (p) { return p.kind !== 'duplado'; });
  batch._dupPlans = (plans.data || []).filter(function (p) { return p.kind === 'duplado'; });
  batch._orderIds = (orders.data || []).map(function (r) { return r.order_id; });
  /* EDIÇÃO MANUAL DE PEÇA (migration 396): histórico de quem mudou o quê.
     Sem a 396 fica vazio, sem derrubar a tela. */
  batch._edits = [];
  try {
    const ed = await erp.from('batch_piece_edits').select('*').eq('batch_id', id).order('edited_at', { ascending: false });
    if (!ed.error) batch._edits = ed.data || [];
  } catch (e) { /* sem a 396 */ }

  /* Os pedidos vêm de public — leitura, nunca cópia. */
  if (batch._orderIds.length) {
    const { data: ords } = await DATA.sb()
      .from('orders').select('*')   // mesmo motivo de availableOrders: coluna pendente derruba a consulta toda
      .in('id', batch._orderIds);
    batch._orders = ords || [];
    /* Tabela "Pedidos do lote" (22/11): quando entrou no lote e o nome da LOJA
       (accounts, migration 306 — sem ela a coluna fica vazia, sem derrubar). */
    const entrou = {};
    (orders.data || []).forEach(function (r) { entrou[r.order_id] = r.added_at; });
    batch._orders.forEach(function (o) { o._added_at = entrou[o.id] || null; });
    const accIds = batch._orders.map(function (o) { return o.account_id; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
    if (accIds.length) {
      try {
        const r = await DATA.sb().from('accounts').select('id, trade_name, legal_name').in('id', accIds);
        const nome = {};
        (r.data || []).forEach(function (a) { nome[a.id] = a.trade_name || a.legal_name || ''; });
        batch._orders.forEach(function (o) { o._store = nome[o.account_id] || ''; });
      } catch (e) { /* sem a 306: sem loja */ }
    }
    batch._orders.sort(function (a, b) { return (Number(a.factory_number) || 0) - (Number(b.factory_number) || 0); });
  } else {
    batch._orders = [];
  }
  return batch;
};

/* Cria o lote E congela as peças dos pedidos escolhidos. É uma operação só do
   ponto de vista do usuário, mas são 3 inserts — se o de peças falhar, o lote
   fica vazio (dá pra recarregar as peças pela tela do lote). Sem transação
   porque PostgREST não expõe uma; o preço disso é esse. */
LOTES.createBatch = async function (opts) {
  if (!String((opts && opts.name) || '').trim()) throw new Error('Coloque o nome do lote antes de fechar.');   // 23/12: nome obrigatório
  const erp = LOTES.erp();
  const user = DATA.user;
  const linha = {
    name: opts.name || null,
    target_date: opts.target_date || null,
    notes: opts.notes || null,
    params_id: opts.params_id || null,
    created_by: user ? user.id : null
  };
  if (opts.code) linha.code = opts.code;   // retrabalho: L0052-R1 (sem código = próximo da sequência)
  const { data: batch, error } = await erp.from('batches').insert(linha).select().maybeSingle();
  if (error) throw error;

  if (opts.orderIds && opts.orderIds.length) {
    const { error: e1 } = await erp.from('batch_orders').insert(
      opts.orderIds.map(function (oid) { return { batch_id: batch.id, order_id: oid }; }));
    if (e1) throw e1;
    await LOTES.reloadPieces(batch.id, opts.orderIds);
  }
  return batch;
};

/* Refaz o snapshot de peças a partir dos pedidos do lote.
   Só é permitido enquanto o lote não tem plano SALVO — depois disso mexer nas
   peças faria o plano do chão de fábrica não bater com a lista. */
LOTES.reloadPieces = async function (batchId, orderIds) {
  const erp = LOTES.erp();
  if (!orderIds) {
    const { data } = await erp.from('batch_orders').select('order_id').eq('batch_id', batchId);
    orderIds = (data || []).map(function (r) { return r.order_id; });
  }
  const rows = await LOTES.explodeOrders(orderIds);
  const { error: eDel } = await erp.from('batch_pieces').delete().eq('batch_id', batchId).neq('source', 'manual');
  if (eDel) throw eDel;
  if (!rows.length) return [];
  const payload = rows.map(function (r) { return Object.assign({ batch_id: batchId }, r); });
  const { data, error } = await erp.from('batch_pieces').insert(payload).select();
  if (error) throw error;
  return data || [];
};

/* TIRAR UM PEDIDO DO LOTE (22/11/2026, Matt: pedido substituído por um
   revisado "ficou no limbo, nunca foi cortado... quero voltar da forma certa").
   Tira o vínculo (batch_orders) e SÓ as peças daquele pedido (batch_pieces com
   o order_id dele, menos as manuais) — as peças dos outros pedidos do lote não
   são reexplodidas. O pedido volta a "liberado, sem lote" (Scheduled no portal)
   e pode entrar em outro lote ou ser excluído na Central.
   Recusa (mesma regra do "Recarregar peças") quando o lote já tem plano salvo,
   e também quando o pedido já tem peça apontada ou volume criado: aí a fábrica
   já trabalhou em cima dele. */
LOTES.removeOrderFromBatch = async function (batchId, orderId) {
  const erp = LOTES.erp();
  const conta = async function (tabela) {
    const r = await erp.from(tabela).select('id', { count: 'exact', head: true }).eq('batch_id', batchId).eq('order_id', orderId);
    if (r.error) { if (/does not exist|schema cache|relation/i.test(r.error.message || '')) return 0; throw r.error; }   // tabela de migration ainda não rodada
    return r.count || 0;
  };
  const planos = await erp.from('cut_plans').select('id', { count: 'exact', head: true }).eq('batch_id', batchId);
  if (planos.error) throw planos.error;
  if (planos.count) throw new Error('Este lote já tem plano de corte salvo. Apague o plano antes (Histórico de planos) — senão o plano do chão de fábrica deixa de bater com a lista de peças.');
  if (await conta('piece_scans')) throw new Error('Este pedido já tem peça apontada neste lote. Desfaça os apontamentos em Produção › Apontar peças antes de tirar.');
  if (await conta('packages')) throw new Error('Este pedido já tem volumes criados neste lote. Apague os volumes do lote antes de tirar.');
  if (await conta('hardware_scans')) throw new Error('Este pedido já tem ferragem apontada neste lote. Desfaça os apontamentos em Produção › Apontar peças antes de tirar.');
  { const rh = await erp.from('batch_hardware').delete().eq('batch_id', batchId).eq('order_id', orderId);
    if (rh.error && !/does not exist|schema cache|relation/i.test(rh.error.message || '')) throw rh.error; }
  const pecas = await erp.from('batch_pieces').delete().eq('batch_id', batchId).eq('order_id', orderId).neq('source', 'manual').select('id');
  if (pecas.error) throw pecas.error;
  const vinc = await erp.from('batch_orders').delete().eq('batch_id', batchId).eq('order_id', orderId).select('id');
  if (vinc.error) throw vinc.error;
  if (!(vinc.data || []).length) throw new Error('O pedido não estava mais neste lote.');
  return { pecas: (pecas.data || []).length };
};

/* Andamento de cada pedido DENTRO de um lote (lista de lotes, ▾ — 22/11).
   Só leitura. Por pedido: peças do lote (soma de batch_pieces.quantity),
   quantas já foram apontadas (piece_scans), volumes e quantos estão
   completos/embalados (packages), peças já postas em volume (package_pieces).
   Tabela de migration que ainda não rodou conta como zero. */
LOTES.batchOrdersStatus = async function (batchId) {
  const erp = LOTES.erp();
  const falta = function (e) { return /does not exist|schema cache|relation|Could not find/i.test((e && e.message) || ''); };
  const todas = async function (monta) {            // pagina de 1000 em 1000 (teto do Supabase)
    const out = [];
    for (let de = 0; de < 20000; de += 1000) {
      const r = await monta().range(de, de + 999);
      if (r.error) { if (falta(r.error)) return []; throw r.error; }
      out.push.apply(out, r.data || []);
      if ((r.data || []).length < 1000) break;
    }
    return out;
  };
  const vinc = await erp.from('batch_orders').select('order_id, added_at').eq('batch_id', batchId);
  if (vinc.error) throw vinc.error;
  const ids = (vinc.data || []).map(function (r) { return r.order_id; });
  if (!ids.length) return [];
  const res = await Promise.all([
    DATA.sb().from('orders').select('*').in('id', ids),
    todas(function () { return erp.from('batch_pieces').select('order_id, quantity').eq('batch_id', batchId); }),
    todas(function () { return erp.from('piece_scans').select('order_id').eq('batch_id', batchId); }),
    todas(function () { return erp.from('packages').select('id, order_id, status').eq('batch_id', batchId); }),
    todas(function () { return erp.from('package_pieces').select('package_id, apontado_at').eq('batch_id', batchId).not('apontado_at', 'is', null); }),
    todas(function () { return erp.from('cut_plans').select('status').eq('batch_id', batchId); })
  ]);
  if (res[0].error) throw res[0].error;
  const ords = res[0].data || [];
  /* plano marcado como CORTADO (botão do plano de corte) = lote cortado */
  const loteCortado = res[5].some(function (p) { return p.status === 'cortado'; });
  const z = {}; ids.forEach(function (id) { z[id] = { pecas: 0, cortadas: 0, volumes: 0, completos: 0, embalados: 0, pecasEmbaladas: 0, loteCortado: loteCortado }; });
  res[1].forEach(function (p) { if (z[p.order_id]) z[p.order_id].pecas += Number(p.quantity) || 0; });
  res[2].forEach(function (p) { if (z[p.order_id]) z[p.order_id].cortadas += 1; });
  const donoDoVolume = {};
  res[3].forEach(function (p) {
    donoDoVolume[p.id] = p.order_id; const a = z[p.order_id]; if (!a) return;
    a.volumes += 1; if (p.status === 'completo' || p.status === 'embalado') a.completos += 1; if (p.status === 'embalado') a.embalados += 1;
  });
  res[4].forEach(function (p) { const a = z[donoDoVolume[p.package_id]]; if (a) a.pecasEmbaladas += 1; });
  const loja = {};
  const accIds = ords.map(function (o) { return o.account_id; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
  if (accIds.length) {
    try {
      const r = await DATA.sb().from('accounts').select('id, trade_name, legal_name').in('id', accIds);
      (r.data || []).forEach(function (a) { loja[a.id] = a.trade_name || a.legal_name || ''; });
    } catch (e) { /* sem a 306 */ }
  }
  return ords.sort(function (a, b) { return (Number(a.factory_number) || 0) - (Number(b.factory_number) || 0); })
    .map(function (o) { return Object.assign({ order: o, store: loja[o.account_id] || '' }, z[o.id]); });
};

LOTES.updateBatch = async function (id, patch) {
  const { error } = await LOTES.erp().from('batches')
    .update(Object.assign({}, patch, { updated_at: new Date().toISOString() })).eq('id', id);
  if (error) throw error;
};

LOTES.deleteBatch = async function (id) {
  const { error } = await LOTES.erp().from('batches').delete().eq('id', id);
  if (error) throw error;
};

LOTES.addPiece = async function (batchId, row) {
  const { data, error } = await LOTES.erp().from('batch_pieces')
    .insert(Object.assign({ batch_id: batchId, source: 'manual' }, row,
      row && row.comprimento_mm != null ? { comprimento_mm: LOTES.mmCorte(row.comprimento_mm) } : {},
      row && row.largura_mm != null ? { largura_mm: LOTES.mmCorte(row.largura_mm) } : {})).select().maybeSingle();
  if (error) throw error;
  return data;
};

LOTES.deletePiece = async function (id) {
  const { error } = await LOTES.erp().from('batch_pieces').delete().eq('id', id);
  if (error) throw error;
};

/* Pedidos que a fábrica pode lotear: SÓ os liberados pelo financeiro
   (finance_released_at, migration 082). Regra do Matt — "aqui só pedido
   liberado pelo financeiro". Pedido implantado mas não liberado não aparece:
   se aparecesse, alguém cortaria chapa de um pedido que o financeiro ainda
   está segurando, e chapa cortada não volta atrás.

   Marca também quais já estão em outro lote, pra não cortar duas vezes. */
LOTES.availableOrders = async function () {
  /* select('*') de propósito, mesma razão de DATA.modules em data.js: pedir
     coluna por coluna quebra a consulta INTEIRA se UMA delas ainda não existe
     neste banco ("column orders.cached_value_usd does not exist" derrubou a
     tela por causa de um dado que nem era usado). Como as migrations são
     rodadas à mão e podem estar em pé diferente em cada ambiente, o ERP lê
     tudo e trata campo ausente como undefined. */
  const { data, error } = await DATA.sb()
    .from('orders')
    .select('*')
    .not('finance_released_at', 'is', null)
    .order('finance_released_at', { ascending: false }).limit(200);
  if (error) throw error;
  const { data: taken } = await LOTES.erp().from('batch_orders').select('order_id, batch_id');
  const takenBy = {};
  (taken || []).forEach(function (t) { takenBy[t.order_id] = t.batch_id; });
  (data || []).forEach(function (o) { o._batch_id = takenBy[o.id] || null; });
  /* Coluna DEALER do Novo lote (27/11): nome da loja (accounts, 306); pedido
     sem account_id cai na loja do perfil de quem fez (user_profiles.store_name).
     Falhou a consulta = coluna vazia, a tela não cai. */
  const ords = data || [];
  const accIds = ords.map(function (o) { return o.account_id; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
  if (accIds.length) {
    try {
      const r = await DATA.sb().from('accounts').select('id, trade_name, legal_name').in('id', accIds);
      const nome = {};
      (r.data || []).forEach(function (x) { nome[x.id] = x.trade_name || x.legal_name || ''; });
      ords.forEach(function (o) { o._store = nome[o.account_id] || ''; });
    } catch (e) { /* sem a 306 */ }
  }
  const semLoja = ords.filter(function (o) { return !o._store && o.client_user_id; })
    .map(function (o) { return o.client_user_id; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
  if (semLoja.length) {
    try {
      const r = await DATA.sb().from('user_profiles').select('user_id, store_name').in('user_id', semLoja);
      const nome = {};
      (r.data || []).forEach(function (x) { nome[x.user_id] = x.store_name || ''; });
      ords.forEach(function (o) { if (!o._store) o._store = nome[o.client_user_id] || ''; });
    } catch (e) { /* ok */ }
  }
  return ords;
};

/* ============================================================
   Agrupamento das peças pro nesting
   ============================================================
   Uma chapa é sempre de UM material: mesma cor E mesma espessura. Peça sem
   cor definida fica num grupo à parte, sinalizado — não some da tela, porque
   sumir calado é pior que aparecer com problema. */
/* PEÇAS DUPLADAS (coladas) SEPARADAS NA LISTA (01/12/2026, Matt: "deixa no
   mesmo lote, só separa na lista de peças", "de qualquer cor"). Duplada =
   peça de lista (PROMOB/plano de corte) com "duplado"/"duplagem" no nome ou na
   observação (PROMOB: "Painel para duplado" / "Enc. para duplagem"). Ficam no
   lote, mas num grupo próprio (chave "...|duplada") — bloco separado na lista
   de peças e linha separada no Gerar plano, que já vem DESMARCADA. A cor
   (color_name) não muda: etiqueta e chapa saem com a cor normal. */
LOTES.ehDuplada = function (row) {
  if (!row || row.source !== 'cutting_list' || row.duplado_role) return false;
  return /duplag|duplad/i.test(String(row.reference || '') + ' ' + String(row.description || ''));
};

/* Cor vendida/comprada em BARRA (migration 388 — Melamine Countertop). */
LOTES.ehBarra = function (color) { return !!(color && Number(color.bar_length_mm) > 0); };

LOTES.groupPieces = function (pieces, colors) {
  const colorById = {};
  (colors || []).forEach(function (c) { colorById[c.id] = c; });
  const map = new Map();
  (pieces || []).forEach(function (p) {
    /* 21/12, Matt: "corte do duplado na mesma cor pode colocar no mesmo plano,
       são mesmo material" — a flatbord do PROMOB não tem mais grupo próprio.
       Quem transforma o par em duplado (final + D0001) é DUPLADOS.preparar. */
    const dup = false;
    const d39 = p.duplado_role === 'final';   // painel 1 1/2" (migration 385)
    const key = (p.color_id || 'sem-cor') + '|' + Number(p.espessura_mm) + (dup ? '|duplada' : '') + (d39 ? '|duplado39' : '');
    if (!map.has(key)) {
      const corG = p.color_id ? (colorById[p.color_id] || null) : null;
      map.set(key, {
        key: key,
        duplada: dup,
        duplado39: d39,
        /* MELAMINE COUNTERTOP (migration 388): cor comprada em barra
           (colors.bar_length_mm) — plano ESPECIAL, só corte de comprimento
           (Matt 06/12), separado das chapas. Ver LOTES.ehBarra. */
        barra: LOTES.ehBarra(corG),
        color_id: p.color_id || null,
        color: p.color_id ? (colorById[p.color_id] || null) : null,
        color_name: p.color_name || (colorById[p.color_id] && colorById[p.color_id].name) || 'Sem cor definida',
        espessura_mm: Number(p.espessura_mm),
        rows: [], qty: 0, area_m2: 0, edge_m: 0
      });
    }
    const g = map.get(key);
    g.rows.push(p);
    g.qty += p.quantity;
    g.area_m2 += (p.comprimento_mm / 1000) * (p.largura_mm / 1000) * p.quantity;
    /* Fita: quem veio da planilha fala em lados, quem veio de módulo já vem em
       metro calculado. Os dois somam no mesmo total. */
    if (p.edge_banding === 4) g.edge_m += 2 * ((p.comprimento_mm + p.largura_mm) / 1000) * p.quantity;
    // 2C = os dois lados do COMPRIMENTO (1ª medida da etiqueta) — é o que o
    // operador lê. Desde 19/11 o comprimento segue o desenho (base: largura
    // do módulo = frente/trás), então nem sempre é o lado maior.
    else if (p.edge_banding === 2) g.edge_m += 2 * (p.comprimento_mm / 1000) * p.quantity;
    g.edge_m += Number(p.edge_band_m) || 0;
  });
  return Array.from(map.values()).sort(function (a, b) {
    return (a.duplada ? 1 : 0) - (b.duplada ? 1 : 0) || (a.duplado39 ? 1 : 0) - (b.duplado39 ? 1 : 0) ||
      String(a.color_name).localeCompare(String(b.color_name)) || a.espessura_mm - b.espessura_mm;
  });
};

/* Explode a linha (quantidade N) em N unidades físicas pro nesting. */
/* Regra EXATA, pedido do Matt (21/09-12): só filler de 2700 x 76 mm, em
   qualquer cor. 2699 de comprimento ou qualquer largura diferente de 76
   NÃO entra — refila normal. Tolerância de 0,05mm é só ruído de float
   (2700.0000001), não "quase 2700". */
LOTES.FULL_LENGTH_RULE = { reference: /filler/i, comprimento_mm: 2700, largura_mm: 76 };
LOTES.isFullLengthPiece = function (row) {
  const R = LOTES.FULL_LENGTH_RULE;
  return R.reference.test(String(row.reference || '')) &&
    Math.abs(Number(row.comprimento_mm) - R.comprimento_mm) < 0.05 &&
    Math.abs(Number(row.largura_mm) - R.largura_mm) < 0.05;
};

LOTES.expandForNesting = function (rows) {
  const out = [];
  (rows || []).forEach(function (r) {
    /* Linha de lote ANTIGA que fundiu módulos idênticos ("047, 048, 051",
       quantidade somada — antes de 21/09-10 explodeOrders fazia isso): cada
       peça física tem que pertencer a UM módulo só (pedido do Matt,
       22/09-10). Distribui as unidades entre os módulos da linha, na ordem,
       igualmente (módulos idênticos têm a mesma quantidade da peça); se não
       dividir exato, os primeiros levam a sobra. Lote novo já vem com uma
       linha por módulo e não passa por aqui. */
    const mods = String(r.module_number || '').split(', ').filter(Boolean);
    const itemIds = Array.isArray(r.order_item_ids) ? r.order_item_ids : [];
    const split = mods.length > 1;
    for (let i = 0; i < r.quantity; i++) {
      let meta = r;
      if (split) {
        const k = Math.floor(i * mods.length / r.quantity); // 0..mods.length-1, blocos iguais
        meta = Object.assign({}, r, {
          module_number: mods[k],
          order_item_ids: itemIds.length === mods.length ? [itemIds[k]] : itemIds
        });
      }
      out.push({
        key: r.id + '#' + i,
        batch_piece_id: r.id,
        w: Number(r.comprimento_mm),
        h: Number(r.largura_mm),
        grain: !!r.has_grain,
        label: r.reference || r.module_name || '—',
        // Pode sair no comprimento inteiro da chapa, sem refilar os topos
        // (pedido do Matt, 21/09-12, pro filler de 2700x76) — ver
        // NESTING._packBin. Hoje a regra é pelo nome; se precisar de mais
        // peça nesse regime, vira uma marcação no cadastro do componente.
        full_length_ok: LOTES.isFullLengthPiece(r),
        meta: meta
      });
    }
  });
  return out;
};

/* ============================================================
   Retalhos
   ============================================================ */
LOTES.offcuts = async function (filter) {
  filter = filter || {};
  let q = LOTES.erp().from('offcuts').select('*').order('created_at', { ascending: false }).limit(500);
  if (filter.status) q = q.eq('status', filter.status);
  if (filter.color_id) q = q.eq('color_id', filter.color_id);
  if (filter.espessura_mm) q = q.eq('espessura_mm', filter.espessura_mm);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
};

/* Retalhos que servem pra este grupo, já na ordem que o parâmetro pede.
   'menor_primeiro' é o default e o mais sensato: gasta a sobra pequena antes
   de picar uma grande, senão o estoque vira um monte de pedaço inútil. */
LOTES.availableOffcutsFor = async function (colorId, espessuraMm, priority) {
  if (!colorId) return [];
  const { data, error } = await LOTES.erp().from('offcuts')
    .select('*').eq('status', 'disponivel').eq('color_id', colorId).eq('espessura_mm', espessuraMm);
  if (error) throw error;
  const list = data || [];
  list.sort(function (a, b) {
    if (priority === 'maior_primeiro') return (b.width_mm * b.height_mm) - (a.width_mm * a.height_mm);
    if (priority === 'mais_antigo') return new Date(a.created_at) - new Date(b.created_at);
    return (a.width_mm * a.height_mm) - (b.width_mm * b.height_mm);
  });
  return list;
};

LOTES.saveOffcut = async function (row) {
  const erp = LOTES.erp();
  const payload = Object.assign({}, row, { updated_at: new Date().toISOString() });
  if (payload.id) {
    const { error } = await erp.from('offcuts').update(payload).eq('id', payload.id);
    if (error) throw error;
    return;
  }
  delete payload.id;
  const { error } = await erp.from('offcuts').insert(payload);
  if (error) throw error;
};

LOTES.setOffcutStatus = async function (id, status) {
  const { error } = await LOTES.erp().from('offcuts')
    .update({ status: status, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
};

/* ============================================================
   Materiais: tamanho de chapa, estoque de chapa e fita (migration 083)
   ============================================================
   cutting_list_sheet_sizes vive em public (migration 063) porque o portal
   também usa. O ERP escreve nela — a policy "admin write sheet sizes" já
   existe desde a 063, não precisou de nada novo. */
LOTES.saveSheetSize = async function (row) {
  const sb = DATA.sb();
  const payload = {
    name: row.name, width_mm: row.width_mm, height_mm: row.height_mm,
    kerf_mm: row.kerf_mm, active: row.active !== false, sort_order: row.sort_order || 0
  };
  if (row.id) {
    const { error } = await sb.from('cutting_list_sheet_sizes').update(payload).eq('id', row.id);
    if (error) throw error;
  } else {
    const { error } = await sb.from('cutting_list_sheet_sizes').insert(payload);
    if (error) throw error;
  }
  delete DATA._cache.erp_sheet_sizes;
};

/* A cor guarda o veio (083) e a chapa padrão (063) — as duas coisas que o
   nesting pergunta ao material. Escrita em colors: policy de admin já existe
   no schema.sql. */
LOTES.saveColorMaterial = async function (colorId, patch) {
  const { error } = await DATA.sb().from('colors').update(patch).eq('id', colorId);
  if (error) throw error;
  delete DATA._cache.erp_colors;
};

LOTES.sheetStock = async function () {
  const { data, error } = await LOTES.erp().from('sheet_stock').select('*');
  if (error) throw error;
  return data || [];
};

LOTES.saveSheetStock = async function (row) {
  const erp = LOTES.erp();
  /* upsert pela chave natural (cor + tamanho): a tela edita "quantas chapas
     brancas 5x9 eu tenho", não uma linha com id que o usuário conhece. */
  const { data, error } = await erp.from('sheet_stock').upsert({
    id: row.id || undefined,
    color_id: row.color_id,
    sheet_size_id: row.sheet_size_id,
    quantity: Math.round(Number(row.quantity) || 0),
    min_quantity: Math.round(Number(row.min_quantity) || 0),
    location: row.location || null,
    updated_at: new Date().toISOString()
  }, { onConflict: 'color_id,sheet_size_id' }).select().maybeSingle();
  if (error) throw error;
  return data;
};

LOTES.edgeTapes = async function () {
  const { data, error } = await LOTES.erp().from('edge_tapes').select('*').eq('active', true).order('width_mm');
  if (error) throw error;
  return data || [];
};

LOTES.saveEdgeTape = async function (row) {
  const erp = LOTES.erp();
  if (row.is_default && row.color_id) {
    /* Um padrão por cor. O índice único no banco erraria em vez de trocar;
       desmarcar antes faz a tela se comportar como o usuário espera. */
    const q = erp.from('edge_tapes').update({ is_default: false }).eq('color_id', row.color_id).eq('is_default', true);
    if (row.id) q.neq('id', row.id);
    const { error: e0 } = await q;
    if (e0) throw e0;
  }
  const payload = Object.assign({}, row, { updated_at: new Date().toISOString() });
  if (payload.id) {
    const { error } = await erp.from('edge_tapes').update(payload).eq('id', payload.id);
    if (error) throw error;
  } else {
    delete payload.id;
    const { error } = await erp.from('edge_tapes').insert(payload);
    if (error) throw error;
  }
};

LOTES.deleteEdgeTape = async function (id) {
  const { error } = await LOTES.erp().from('edge_tapes').update({ active: false }).eq('id', id);
  if (error) throw error;
};

/* Movimentação = extrato. Toda mudança de saldo passa por aqui, senão o
   estoque vira número que muda sozinho. */
LOTES.addStockMove = async function (move) {
  const { error } = await LOTES.erp().from('stock_moves').insert(
    Object.assign({ created_by: DATA.user ? DATA.user.id : null }, move));
  if (error) throw error;
};

LOTES.stockMoves = async function (limit) {
  const { data, error } = await LOTES.erp().from('stock_moves')
    .select('*').order('created_at', { ascending: false }).limit(limit || 60);
  if (error) throw error;
  return data || [];
};

/* Ajuste manual com extrato junto — usado pela entrada de chapa e de fita.
   delta positivo entra, negativo sai. */
LOTES.adjustSheetStock = async function (stockRow, delta, reason, note) {
  const novo = Math.round((Number(stockRow.quantity) || 0) + delta);
  const { error } = await LOTES.erp().from('sheet_stock')
    .update({ quantity: novo, updated_at: new Date().toISOString() }).eq('id', stockRow.id);
  if (error) throw error;
  await LOTES.addStockMove({
    kind: 'chapa', sheet_stock_id: stockRow.id, color_id: stockRow.color_id,
    quantity: delta, reason: reason || 'ajuste', note: note || null
  });
};

/* Fita em ROLOS (2026-12-09, migration 399): o saldo é em metros (stock_m);
   roll_m = metros por rolo daquela fita. Sem roll_m devolve null. */
LOTES.fitaRolos = function (tape, metros) {
  const r = Number(tape && tape.roll_m);
  if (!(r > 0)) return null;
  return (metros == null ? Number(tape.stock_m) || 0 : Number(metros) || 0) / r;
};
LOTES.fitaTxt = function (tape, metros) {
  const m = metros == null ? Number(tape.stock_m) || 0 : Number(metros) || 0;
  const r = LOTES.fitaRolos(tape, m);
  const mt = m.toFixed(1).replace('.', ',') + ' m';
  return r == null ? mt : String(Math.round(r * 10) / 10).replace('.', ',') + ' rolo(s) / ' + mt;
};

/* Relê a fita antes de mexer no saldo: um plano salvo em outro computador
   pode ter baixado metros depois que a tela abriu. */
LOTES.edgeTape = async function (id) {
  const { data, error } = await LOTES.erp().from('edge_tapes').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
};

LOTES.setEdgeTapeRollM = async function (id, rollM) {
  const { error } = await LOTES.erp().from('edge_tapes')
    .update({ roll_m: rollM, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
};

LOTES.adjustEdgeTape = async function (tape, deltaM, reason, note) {
  const novo = Math.round(((Number(tape.stock_m) || 0) + deltaM) * 100) / 100;
  const { error } = await LOTES.erp().from('edge_tapes')
    .update({ stock_m: novo, updated_at: new Date().toISOString() }).eq('id', tape.id);
  if (error) throw error;
  await LOTES.addStockMove({
    kind: 'fita', edge_tape_id: tape.id, color_id: tape.color_id,
    quantity: deltaM, reason: reason || 'ajuste', note: note || null
  });
};

/* ============================================================
   Salvar o plano
   ============================================================
   O que "salvar" faz, em ordem:
     1. cria a VERSÃO nova (nunca sobrescreve — é isso o histórico)
     2. grava as chapas e as peças posicionadas (cada peça ganha código, que é
        o que vai na etiqueta)
     3. DÁ BAIXA nos retalhos usados (status 'consumido')
     4. cadastra as sobras novas como retalho disponível
   Os passos 3 e 4 são o pedido "dar baixa nos retalhos" — e é aqui, no salvar,
   não na geração: gerar plano é rascunho, dá pra gerar dez e descartar nove
   sem mexer no estoque.
*/
LOTES.savePlan = async function (opts) {
  const erp = LOTES.erp();
  const batchId = opts.batchId;
  const groups = opts.groups;        // [{ group, result, sheetSize }]
  const params = opts.params;

  const { data: last } = await erp.from('cut_plans')
    .select('version').eq('batch_id', batchId).gt('version', 0).order('version', { ascending: false }).limit(1);   // > 0: refilo do duplado tem versão negativa
  const version = ((last && last[0] && last[0].version) || 0) + 1;

  let totalSheets = 0, totalOffcutsUsed = 0, totalPieces = 0, usedArea = 0, totalArea = 0, edgeM = 0;
  groups.forEach(function (g) {
    totalSheets += g.result.summary.sheets_new;
    totalOffcutsUsed += g.result.summary.offcuts_used;
    totalPieces += g.result.summary.pieces_placed;
    usedArea += g.result.summary.used_area_mm2;
    totalArea += g.result.summary.total_area_mm2;
    edgeM += g.group.edge_m || 0;
  });

  const { data: plan, error: ePlan } = await erp.from('cut_plans').insert({
    batch_id: batchId,
    version: version,
    code: (opts.batchCode || 'L') + '-P' + version,
    params_id: params.id || null,
    params_snapshot: params,
    total_pieces: totalPieces,
    total_sheets: totalSheets,
    total_offcuts_used: totalOffcutsUsed,
    total_edge_m: Math.round(edgeM * 100) / 100,
    used_area_mm2: Math.round(usedArea),
    waste_pct: totalArea > 0 ? Math.round((1 - usedArea / totalArea) * 10000) / 100 : 0,
    notes: opts.notes || null,
    created_by: DATA.user ? DATA.user.id : null
  }).select().maybeSingle();
  if (ePlan) throw ePlan;

  let index = 0;
  const consumedOffcutIds = [];
  const newOffcuts = [];

  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    for (let si = 0; si < g.result.sheets.length; si++) {
      const sh = g.result.sheets[si];
      index += 1;
      const { data: sheetRow, error: eSheet } = await erp.from('cut_plan_sheets').insert({
        plan_id: plan.id,
        index_no: index,
        source: sh.source,
        offcut_id: sh.offcut ? sh.offcut.id : null,
        sheet_size_id: sh.sheet_size_id,
        sheet_size_name: sh.sheet_size_name,
        color_id: g.group.color_id,
        color_name: g.group.color_name,
        espessura_mm: g.group.espessura_mm,
        width_mm: sh.width,
        height_mm: sh.height,
        used_pct: Math.round(sh.usedPct * 10000) / 100,
        offcuts_json: sh.offcuts
      }).select().maybeSingle();
      if (eSheet) throw eSheet;

      if (sh.offcut) consumedOffcutIds.push(sh.offcut.id);

      const piecesPayload = sh.placed.map(function (p) {
        const m = p.piece.meta || {};
        return Object.assign({
          plan_id: plan.id,
          sheet_id: sheetRow.id,
          batch_piece_id: m.id || null,
          x_mm: Math.round(p.x * 10) / 10,
          y_mm: Math.round(p.y * 10) / 10,
          w_mm: Math.round(p.w * 10) / 10,
          h_mm: Math.round(p.h * 10) / 10,
          rotated: !!p.rotated,
          label: p.piece.label,
          client_name: m.client_name || null,
          module_name: m.module_name || null,
          reference: m.reference || null,
          color_name: g.group.color_name,
          espessura_mm: g.group.espessura_mm,
          edge_banding: m.edge_banding || 0,
          edge_band_m: m.quantity ? (Number(m.edge_band_m) || 0) / m.quantity : 0,
          has_grain: !!m.has_grain,
          // Módulo (01/02/...) e pedido (po_name) — pedido do Matt (21/09)
          // pra aparecer na etiqueta impressa. Cópia de erp.batch_pieces,
          // mesmo motivo do resto desta lista: "sem join nenhum" na hora de
          // imprimir (ver comentário da tabela na migration 081/157).
          module_number: m.module_number || null,
          po_name: m.po_name || null,
          // Vínculo com o(s) order_item(s) de origem (migration 158) — o
          // visor 3D da peça (#/peca/:codigo) lê isto pra reabrir o módulo.
          order_item_ids: m.order_item_ids || []
        }, m.duplado_code ? { duplado_code: m.duplado_code } : {});   // flatbord do duplado (385): etiqueta DUPLADO
      });
      if (piecesPayload.length) {
        const { error: ePieces } = await erp.from('cut_plan_pieces').insert(piecesPayload);
        if (ePieces) throw ePieces;
      }

      sh.offcuts.forEach(function (r) {
        // Medida física (sem a serra) — é o que o operador mede no retalho e
        // o que a etiqueta OC mostra (NESTING.offcutCleanSize).
        const clean = NESTING.offcutCleanSize(sh, r, params || {});
        newOffcuts.push({
          color_id: g.group.color_id,
          color_name: g.group.color_name,
          espessura_mm: g.group.espessura_mm,
          width_mm: LOTES.mmCorte(clean.w),
          height_mm: LOTES.mmCorte(clean.h),
          status: 'aguardando',   // 384: só vira disponível quando a chapa é cortada
          origin_plan_id: plan.id,
          origin_sheet_id: sheetRow.id,
          notes: 'Sobra da chapa ' + index + ' do plano ' + plan.code
        });
      });
    }
  }

  /* Baixa dos retalhos usados */
  if (consumedOffcutIds.length) {
    // 384: fica RESERVADO (comprometido) até a chapa ser cortada; aí vira consumido
    const { error: eCons } = await erp.from('offcuts').update({
      status: 'reservado',
      consumed_by_plan_id: plan.id,
      consumed_at: null,
      updated_at: new Date().toISOString()
    }).in('id', consumedOffcutIds);
    if (eCons) throw eCons;
  }

  /* Entrada das sobras novas */
  if (newOffcuts.length) {
    let { error: eNew } = await erp.from('offcuts').insert(newOffcuts);
    // sem a migration 384 o banco não conhece 'aguardando': entra como antes (disponível)
    if (eNew && /check|status/i.test(eNew.message || '')) {
      ({ error: eNew } = await erp.from('offcuts').insert(newOffcuts.map(function (o) { return Object.assign({}, o, { status: 'disponivel' }); })));
    }
    if (eNew) throw eNew;
  }

  /* ---- Baixa de chapa nova e de fita (migration 083) ----
     Depois de tudo o mais dar certo, de propósito: se o estoque não estiver
     cadastrado, o plano continua salvo e a tela avisa o que não deu pra
     baixar. Estoque incompleto não pode impedir de planejar o corte — seria
     inverter a prioridade entre o que é essencial (o plano) e o que é
     controle (o saldo). */
  const estoqueAvisos = [];
  const stockAll = await LOTES.sheetStock().catch(function () { return []; });
  const tapesAll = await LOTES.edgeTapes().catch(function () { return []; });

  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    const novas = g.result.summary.sheets_new;
    const sizeId = g.sheetSize ? g.sheetSize.id : null;

    if (novas > 0 && sizeId) {
      const linha = stockAll.find(function (s) { return s.color_id === g.group.color_id && s.sheet_size_id === sizeId; });
      if (!linha) {
        estoqueAvisos.push(novas + ' chapa(s) de ' + g.group.color_name + ' não foram baixadas: ' +
          'essa combinação de cor e tamanho não tem estoque cadastrado em Materiais.');
      } else {
        const restante = linha.quantity - novas;
        await erp.from('sheet_stock').update({ quantity: restante, updated_at: new Date().toISOString() }).eq('id', linha.id);
        await LOTES.addStockMove({
          kind: 'chapa', sheet_stock_id: linha.id, color_id: g.group.color_id,
          quantity: -novas, reason: 'plano', plan_id: plan.id,
          note: 'Plano ' + plan.code
        });
        linha.quantity = restante;
        if (restante < 0) {
          estoqueAvisos.push('Estoque de ' + g.group.color_name + ' ficou NEGATIVO (' + restante + '). ' +
            'O cadastro dizia menos chapa do que o plano consumiu — confira o inventário.');
        } else if (restante <= linha.min_quantity) {
          estoqueAvisos.push('Chapa ' + g.group.color_name + ': restam ' + restante + ' (mínimo ' + linha.min_quantity + ').');
        }
      }
    }

    const metros = Math.round((g.group.edge_m || 0) * 100) / 100;
    if (metros > 0) {
      const daCor = tapesAll.filter(function (t) { return t.color_id === g.group.color_id; });
      const fita = daCor.find(function (t) { return t.is_default; }) || daCor[0];
      if (!fita) {
        estoqueAvisos.push(metros.toFixed(1).replace('.', ',') + ' m de fita de ' + g.group.color_name +
          ' não foram baixados: essa cor não tem fita cadastrada em Materiais.');
      } else {
        const restante = Math.round((Number(fita.stock_m) - metros) * 100) / 100;
        await erp.from('edge_tapes').update({ stock_m: restante, updated_at: new Date().toISOString() }).eq('id', fita.id);
        await LOTES.addStockMove({
          kind: 'fita', edge_tape_id: fita.id, color_id: g.group.color_id,
          quantity: -metros, reason: 'plano', plan_id: plan.id,
          note: 'Plano ' + plan.code
        });
        fita.stock_m = restante;
        if (restante < 0) {
          estoqueAvisos.push('Fita de ' + g.group.color_name + ' ficou NEGATIVA (' +
            LOTES.fitaTxt(fita, restante) + ') — falta fita pra colar este lote.');
        } else if (restante <= Number(fita.min_stock_m)) {
          estoqueAvisos.push('Fita de ' + g.group.color_name + ': restam ' +
            LOTES.fitaTxt(fita, restante) + ' (mínimo ' + LOTES.fitaTxt(fita, fita.min_stock_m) + ').');
        }
      }
    }
  }

  /* APONTAMENTO DE FERRAGENS (15/12, migration 419): salvar o plano gera as
     linhas de ferragem/especial de cada pedido do lote. Falha aqui não
     derruba o plano (ele já está salvo) — vira aviso. */
  try {
    const fr = await LOTES.gerarFerragens(batchId);
    if (fr && fr.linhas) estoqueAvisos.push(fr.linhas + ' linha(s) de ferragem/itens especiais entraram no apontamento do lote.');
  } catch (eF) {
    console.warn('[ferragens do apontamento]', eF);
    if (!/batch_hardware|does not exist|schema cache/i.test(String((eF && eF.message) || eF))) estoqueAvisos.push('Ferragens do apontamento não foram geradas: ' + ((eF && eF.message) || eF));
  }

  return {
    plan: plan,
    consumed: consumedOffcutIds.length,
    generated: newOffcuts.length,
    estoqueAvisos: estoqueAvisos
  };
};

/* ============================================================
   FERRAGENS NO APONTAMENTO (15/12, migration 419 — Matt: "preciso um
   apontamento pras ferragens, pra não esquecer de embalar… igual das peças,
   inclusive os itens especiais (vidros, dovetail, lixeira)" / "só os que já
   estão 100% não mexe").
   Pra cada pedido do lote que ainda NÃO tem linhas de ferragem: monta a
   lista com a mesma separação do lote (LOTES.processosDosItens — dobradiça,
   corrediça, lift, kits de suporte, itens comprados como lixeira/puxador/LED,
   vidros e gavetas dovetail) e grava em erp.batch_hardware.
   NÃO mexe em pedido que já tem peça apontada neste lote (lote que já estava
   rodando antes disto), nem em pedido entregue.
   Ferragem de montagem (minifix, cavilha, tambor) não entra: nasce da
   furação, não do pedido. Quantidade não inteira (cabide em metros) vira 1
   linha com o texto da medida.
   ============================================================ */
LOTES.gerarFerragens = async function (batchId) {
  const erp = LOTES.erp(), sb = DATA.sb();
  const [bo, ja, sc] = await Promise.all([
    erp.from('batch_orders').select('order_id').eq('batch_id', batchId),
    erp.from('batch_hardware').select('order_id').eq('batch_id', batchId),
    erp.from('piece_scans').select('order_id').eq('batch_id', batchId).limit(5000)
  ]);
  if (ja.error) throw ja.error;
  if (bo.error) throw bo.error;
  const tem = new Set((ja.data || []).map(function (r) { return r.order_id; }));
  const rodando = new Set(((sc && sc.data) || []).map(function (r) { return r.order_id; }));
  let ids = (bo.data || []).map(function (r) { return r.order_id; }).filter(function (id) { return id && !tem.has(id) && !rodando.has(id); });
  if (!ids.length) return { linhas: 0 };
  const [ordRes, itRes, piRes] = await Promise.all([
    sb.from('orders').select('id, client_name, po_name, status, delivered_at').in('id', ids),
    sb.from('order_items').select('id, order_id, module_name, quantity, breakdown, sort_order').in('order_id', ids).order('sort_order'),
    sb.from('purchased_items').select('id, code, name, kind, unit, attrs')
  ]);
  if (ordRes.error) throw ordRes.error;
  if (itRes.error) throw itRes.error;
  const orderById = {}, piById = {};
  (ordRes.data || []).forEach(function (o) { orderById[o.id] = o; });
  (piRes.error ? [] : (piRes.data || [])).forEach(function (p) { piById[p.id] = p; });
  ids = ids.filter(function (id) { const o = orderById[id]; return o && !o.delivered_at && o.status !== 'delivered'; });   // coleta liberada = pago, não produzido (27/12)
  const INTEIRA = /^(un|und|unid|unidade|pc|pç|pc\.|peça|peca|par|pares|kit|jogo|cx|caixa|barra)$/i;
  const rows = [];
  ids.forEach(function (oid) {
    const its = (itRes.data || []).filter(function (it) { return it.order_id === oid; });
    if (!its.length) return;
    const pr = LOTES.processosDosItens(its, orderById, piById);
    let ord = 0;
    const add = function (kind, cat, name, code, unit, qtd) {
      const q = Number(qtd) || 0;
      if (!(q > 0)) return;
      const inteira = INTEIRA.test(String(unit || 'un').trim()) || unit == null;
      const qi = inteira ? Math.max(1, Math.ceil(q - 1e-6)) : 1;
      rows.push({ batch_id: batchId, order_id: oid, kind: kind, cat: cat, name: String(name || '—').slice(0, 300), item_code: code || null,
        unit: unit || 'un', quantity: qi, qty_text: inteira ? null : (Math.round(q * 100) / 100) + ' ' + (unit || ''), sort_order: ++ord });
    };
    (pr.ferragens || []).forEach(function (f) {
      if (f.daFuracao) return;
      add('ferragem', f.cat, f.nome, f.code, f.unit, f.total);
    });
    (pr.vidros || []).forEach(function (v) {
      add('vidro', 'vidro', 'Vidro ' + v.tipo + ' — ' + Math.round(v.w) + ' × ' + Math.round(v.h) + ' mm', null, 'un', v.quantity);
    });
    (pr.dovetail || []).forEach(function (g) {
      add('dovetail', 'dovetail', 'Gaveta dovetail ' + (g.reference && /^DOVETAIL\b/i.test(g.reference) ? g.reference : Math.round(g.w) + ' × ' + Math.round(g.h) + ' × ' + Math.round(g.d) + ' mm'), null, 'un', g.quantity);
    });
  });
  if (!rows.length) return { linhas: 0 };
  for (let i = 0; i < rows.length; i += 200) {
    const r = await erp.from('batch_hardware').insert(rows.slice(i, i + 200));
    if (r.error) throw r.error;
  }
  return { linhas: rows.length };
};
LOTES.hardwareCode = function (n) { return 'FE-' + String(Number(n) || 0).padStart(6, '0'); };

/* Uma peça de plano de corte já salva, pelo código de barras impresso na
   etiqueta (PC-000930...). Usado pelo visor 3D da peça (#/peca/:codigo,
   erp/js/screens-peca3d.js) — aberto ao clicar numa peça no nesting, ou
   digitando/escaneando o código direto (pensado pra ser reaproveitado na
   bancada de montagem: mesma tela, mesmo código de barras que já sai
   impresso, ver migration 158). */
LOTES.pieceByCode = async function (code) {
  const erp = LOTES.erp();
  const { data, error } = await erp.from('cut_plan_pieces').select('*').eq('piece_code', code).maybeSingle();
  if (error) throw error;
  return data || null;
};

LOTES.plan = async function (planId) {
  const erp = LOTES.erp();
  const [p, sheets, pieces] = await Promise.all([
    erp.from('cut_plans').select('*').eq('id', planId).maybeSingle(),
    erp.from('cut_plan_sheets').select('*').eq('plan_id', planId).order('index_no'),
    erp.from('cut_plan_pieces').select('*').eq('plan_id', planId)
  ]);
  if (p.error) throw p.error;
  if (!p.data) return null;
  if (sheets.error) throw sheets.error;
  if (pieces.error) throw pieces.error;

  const plan = p.data;
  plan._sheets = sheets.data || [];
  plan._pieces = pieces.data || [];
  const bySheet = {};
  plan._pieces.forEach(function (pc) { (bySheet[pc.sheet_id] = bySheet[pc.sheet_id] || []).push(pc); });
  plan._sheets.forEach(function (s) { s._pieces = bySheet[s.id] || []; });

  const { data: batch } = await erp.from('batches').select('*').eq('id', plan.batch_id).maybeSingle();
  plan._batch = batch || null;
  /* ETIQUETA NOVA (30/11): letra do pedido no lote (A, B, C… AA), nº do pedido
     e código do lote em cada peça. Letra = ordem do nº de fábrica entre TODOS
     os pedidos do lote, então o mesmo pedido tem a mesma letra no P1 e no P2.
     Falhou = etiqueta sai sem letra (nunca impede de imprimir). */
  try {
    plan._pieces.forEach(function (pc) { pc._lote = batch ? batch.code : ''; });
    // peças do lote de 1000 em 1000 pelo lote (antes: de 150 em 150 por id, lento em lote grande)
    const bpOrd = {};
    for (let de = 0; ; de += 1000) {
      const r = await erp.from('batch_pieces').select('id, order_id').eq('batch_id', plan.batch_id).range(de, de + 999);
      if (r.error) throw r.error;
      (r.data || []).forEach(function (x) { bpOrd[x.id] = x.order_id; });
      if (!r.data || r.data.length < 1000) break;
    }
    const bo = await erp.from('batch_orders').select('order_id').eq('batch_id', plan.batch_id);
    const ids = Array.from(new Set(((bo.data || []).map(function (x) { return x.order_id; })).concat(Object.keys(bpOrd).map(function (k) { return bpOrd[k]; })).filter(Boolean)));
    if (ids.length) {
      const od = await DATA.sb().from('orders').select('id, factory_number').in('id', ids);
      const ords = (od.data || []).slice().sort(function (a, b) {
        const na = Number(a.factory_number) || 1e12, nb = Number(b.factory_number) || 1e12;
        return na - nb || String(a.id).localeCompare(String(b.id));
      });
      const info = {};
      ords.forEach(function (o, i) {
        info[o.id] = { letra: typeof MAQUINA_EXPORT !== 'undefined' && MAQUINA_EXPORT.letraDoPedido ? MAQUINA_EXPORT.letraDoPedido(i) : String.fromCharCode(65 + (i % 26)),
          num: Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : '' };
      });
      plan._pieces.forEach(function (pc) {
        const oid = bpOrd[pc.batch_piece_id]; const f = oid && info[oid];
        pc._orderId = oid || null; pc._letra = f ? f.letra : ''; pc._pedNum = f ? f.num : '';
      });
    }
    if (batch && LOTES.ehRefazer(batch)) await LOTES._letraRefazer(plan);
  } catch (e) { console.warn('[plano] letra do pedido:', e); }
  return plan;
};

/* LOTE DE REFAZER (29/12, Matt: "a mesma etiqueta, com as informações todas"):
   a peça copiada não tem order_id (pra não contar em dobro), então a letra e o
   nº do pedido vêm do lote ORIGINAL, pelo piece_rework. */
LOTES.ehRefazer = function (b) { return /^Refazer ·/.test(String((b && b.name) || '')); };
LOTES.idsRefazer = async function () {   // lotes de retrabalho: não contam como produção
  const r = await LOTES.erp().from('batches').select('id').like('name', 'Refazer ·%').limit(1000);
  if (r.error) throw r.error;
  return new Set((r.data || []).map(function (b) { return b.id; }));
};
/* 30/12: PEÇA REFEITA × LOTE ANTIGO. A peça nova mora no lote "Refazer", mas quem o
   pedido espera é a ORIGINAL. Apontar a nova aponta a original (celular e computador);
   desfazer a nova desfaz a original, só se foi a nova que a apontou. */
/* Matt, 30/12: "teria que ser o mesmo lote… lote e retrabalho": o retrabalho leva o número
   do PRÓPRIO lote (L0052-R1, L0052-R2…). Peças de 2 ou 3 lotes juntas: L0052-L0055-R1;
   de mais de 3, número normal. Só letra, número e hífen: a pasta da máquina e a da furação
   são lidas assim (MAQD.lerArquivo, monitor-furadeira.ps1). */
LOTES.codigoRetrabalho = async function (batchIds) {
  const ids = Array.from(new Set((batchIds || []).filter(Boolean)));
  if (!ids.length) return null;
  const erp = LOTES.erp(), r = await erp.from('batches').select('id, code').in('id', ids);
  if (r.error) throw r.error;
  const base = Array.from(new Set((r.data || []).map(function (b) { return String(b.code).replace(/-R\d+$/, ''); }))).sort();
  if (!base.length || base.length > 3) return null;
  const pre = base.join('-') + '-R', ja = await erp.from('batches').select('code').like('code', pre + '%').limit(1000);
  if (ja.error) throw ja.error;
  const n = (ja.data || []).reduce(function (m, b) { const x = /^\d+$/.exec(String(b.code).slice(pre.length)); return x ? Math.max(m, Number(x[0])) : m; }, 0);
  return pre + (n + 1);
};
LOTES.origensRefeita = async function (novaBpId) {
  const r = await LOTES.erp().from('piece_rework').select('*').eq('new_batch_piece_id', novaBpId).order('created_at').limit(50);
  if (r.error) throw r.error;
  return r.data || [];
};
LOTES.apontaOriginal = async function (novaBpId, unit, code, quem) {
  const l = await LOTES.origensRefeita(novaBpId), o = l[Math.min(l.length, unit || 1) - 1];
  if (!o || !o.orig_batch_piece_id || !o.orig_batch_id) return null;
  const r = await LOTES.erp().from('piece_scans').insert({ batch_id: o.orig_batch_id, batch_piece_id: o.orig_batch_piece_id, unit_idx: o.orig_unit_idx || 1,
    order_id: o.order_id, piece_code: code || null, scanned_by_name: quem || null });
  if (r.error && r.error.code !== '23505') throw r.error;
  return o;
};
LOTES.desapontaOriginal = async function (scan) {
  if (!scan || !scan.batch_piece_id || !scan.piece_code) return;
  for (const o of await LOTES.origensRefeita(scan.batch_piece_id)) {
    if (!o.orig_batch_piece_id) continue;
    const r = await LOTES.erp().from('piece_scans').delete().eq('batch_piece_id', o.orig_batch_piece_id).eq('unit_idx', o.orig_unit_idx || 1).eq('piece_code', scan.piece_code);
    if (r.error) throw r.error;
  }
};
/* MÉDIA POR DIA DE TRABALHO (Matt, 30/12): "segunda a sexta sempre conta, se for zero cai a
   média"; sábado, domingo e feriado não contam (só se teve produção: aí entra o dia e as
   peças). Hoje só entra depois das 17h, senão o dia pela metade derruba a média. Dia antes
   do 1º registro não conta. Uma regra só pro ERP e pro app. */
LOTES.FIM_EXPEDIENTE = 17;
LOTES.feriado = function (d) {
  const m = d.getMonth() + 1, x = d.getDate(), s = d.getDay();
  if (m === 1 && x === 1) return 'Ano Novo';
  if (m === 5 && s === 1 && x > 24) return 'Memorial Day';
  if (m === 7 && x === 4) return '4 de Julho';
  if (m === 9 && s === 1 && x < 8) return 'Labor Day';
  if (m === 11 && s === 4 && x > 21 && x < 29) return 'Thanksgiving';
  if (m === 12 && x === 25) return 'Natal';
  return '';
};
LOTES.diaUtil = function (d) { return d.getDay() > 0 && d.getDay() < 6 && !LOTES.feriado(d); };
LOTES.contaNaMedia = function (d, n, inicio, agora) {
  const h = agora || new Date(), z = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
  if (z(d) > z(h) || (z(d) === z(h) && h.getHours() < LOTES.FIM_EXPEDIENTE)) return false;
  if (n > 0) return true;
  return LOTES.diaUtil(d) && !!inicio && z(d) >= z(new Date(inicio));
};
/* lista = [{ d: Date, n: número }] → { med, dias, zeros } */
LOTES.mediaDias = function (lista, inicio, agora) {
  const l = lista.filter(function (x) { return LOTES.contaNaMedia(x.d, x.n, inicio, agora); });
  return { med: l.length ? l.reduce(function (a, x) { return a + x.n; }, 0) / l.length : 0, dias: l.length, zeros: l.filter(function (x) { return !(x.n > 0); }).length };
};
LOTES._inicioDe = {};
LOTES.inicioApontamento = async function () {   // 1ª peça apontada na história
  if (LOTES._inicioDe.ap) return LOTES._inicioDe.ap;
  const r = await LOTES.erp().from('piece_scans').select('scanned_at').order('scanned_at').limit(1);
  if (r.error) throw r.error;
  return (LOTES._inicioDe.ap = ((r.data || [])[0] || {}).scanned_at || null);
};
LOTES.inicioMaquina = async function (maq) {   // 1º corte que o monitor viu
  if (LOTES._inicioDe[maq]) return LOTES._inicioDe[maq];
  const r = await LOTES.erp().from('machine_events').select('event_at').eq('machine', maq).eq('tipo', 'contador').order('event_at').limit(1);
  if (r.error) throw r.error;
  return (LOTES._inicioDe[maq] = ((r.data || [])[0] || {}).event_at || null);
};
/* ITEM INATIVO DE FERRAGEM (Matt, 30/12: BUTTON-FIX K02002 do PROMOB "é coisa antiga, não mando
   isso… inativa e ignora quando entrar num pedido"). Some da leitura do XML, previsão, compras,
   estoque, folhas e recebimento; o saldo velho fica no banco, sem uso. */
LOTES.ITENS_INATIVOS = [/\bbutton[\s_-]*fix\b/i, /^pb\|K02002$/i];
LOTES.itemInativo = function (k, nome) { return LOTES.ITENS_INATIVOS.some(function (r) { return r.test(String(k || '')) || r.test(String(nome || '')); }); };
LOTES._letraRefazer = async function (plan) {
  const erp = LOTES.erp();
  const rw = await erp.from('piece_rework').select('new_batch_piece_id, orig_batch_id, order_id').eq('new_batch_id', plan.batch_id);
  if (rw.error) throw rw.error;
  const linhas = (rw.data || []).filter(function (r) { return r.order_id && r.orig_batch_id; });
  const info = {};   // lote original → pedido → { letra, num }
  for (const bid of Array.from(new Set(linhas.map(function (r) { return r.orig_batch_id; })))) {
    const bo = await erp.from('batch_orders').select('order_id').eq('batch_id', bid);
    if (bo.error) throw bo.error;
    const ids = Array.from(new Set((bo.data || []).map(function (x) { return x.order_id; })
      .concat(linhas.filter(function (r) { return r.orig_batch_id === bid; }).map(function (r) { return r.order_id; })).filter(Boolean)));
    const od = await DATA.sb().from('orders').select('id, factory_number').in('id', ids);
    if (od.error) throw od.error;
    info[bid] = {};
    (od.data || []).slice().sort(function (a, b) {
      return (Number(a.factory_number) || 1e12) - (Number(b.factory_number) || 1e12) || String(a.id).localeCompare(String(b.id));
    }).forEach(function (o, i) {
      info[bid][o.id] = { letra: typeof MAQUINA_EXPORT !== 'undefined' ? MAQUINA_EXPORT.letraDoPedido(i) : String.fromCharCode(65 + (i % 26)),
        num: Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : '' };
    });
  }
  plan._pieces.forEach(function (pc) {
    const r = linhas.find(function (x) { return x.new_batch_piece_id === pc.batch_piece_id; }), f = r && info[r.orig_batch_id][r.order_id];
    if (f) { pc._letra = f.letra; pc._pedNum = f.num; }
  });
};

/* Pilhas num plano SALVO (empilhamento, ver NESTING._solveStacked): chapas
   consecutivas do mesmo material com a mesma geometria. Devolve
   { byId: { sheetId: { leaderId, members, pos } }, groups: [[sheetIds]] }. */
LOTES.planStacks = function (plan) {
  const sheets = (plan._sheets || []).slice().sort(function (a, b) { return a.index_no - b.index_no; });
  return NESTING.detectStacks(sheets, function (s) {
    return NESTING.sheetSignature(s.width_mm, s.height_mm, (s.color_name || '') + '|' + s.espessura_mm + '|' + s.source,
      (s._pieces || []).map(function (p) { return { x: p.x_mm, y: p.y_mm, w: p.w_mm, h: p.h_mm }; }), s.offcuts_json || []);
  }, function (s) { return s.id; });
};

/* Ordem de SAÍDA das peças na máquina — a ordem da etiqueta impressa e da
   numeração da pasta pra máquina: chapa 1 do começo ao fim, depois chapa 2.
   Com pilha, as duas chapas saem juntas: posição 1 da de cima, posição 1 da
   de baixo, posição 2 da de cima... (pedido do Matt, 21/09-13: "a etiqueta
   sai uma de cada pra cada peça cortada empilhada"). */
/* Número da chapa COMO A MÁQUINA MOSTRA. O plano numera as chapas de 1 ao
   fim (index_no, todos os materiais juntos), mas a máquina recebe um XML
   por material e numera os painéis 1, 2, 3… dentro de cada arquivo — a
   chapa 27 do plano é o painel 03 do Vicenza. Pedido do Matt (22/09-18):
   "a numeração do ERP sobre as chapas está diferente da numeração de corte
   da máquina… tem como alinhar?". Aqui: ordinal dentro do material (mesmo
   agrupamento de MAQUINA_EXPORT._agruparPorMaterial: cor + espessura, na
   ordem de index_no). Vale pra tela do plano, etiqueta e PDFs; index_no
   continua sendo a ordem geral do plano (e a ordem das etiquetas). */
LOTES.sheetMachineNo = function (plan) {
  const out = {};
  const count = {};
  const sheets = (plan._sheets || []).slice().sort(function (a, b) { return a.index_no - b.index_no; });
  sheets.forEach(function (s) {
    const k = (s.color_name || '—') + '|' + s.espessura_mm;
    count[k] = (count[k] || 0) + 1;
    out[s.id] = { n: count[k], key: k, material: s.color_name || 'material' };
  });
  Object.keys(out).forEach(function (id) { out[id].total = count[out[id].key]; });
  return out;
};

LOTES.piecesInOutputOrder = function (plan) {
  const sheetById = {};
  (plan._sheets || []).forEach(function (s) { sheetById[s.id] = s; });
  const stacks = LOTES.planStacks(plan);
  const leaderIndex = function (s) {
    const st = stacks.byId[s.id];
    return st ? sheetById[st.leaderId].index_no : s.index_no;
  };
  /* Posição DENTRO da chapa: a ordem real em que a máquina solta as peças
     (última faixa primeiro — MAQUINA_EXPORT.ordemNaChapa, a mesma árvore do
     XML). Sem o exportador carregado, ou se a árvore não fechar, cai na
     ordem simples de cima pra baixo. */
  const posInSheet = {};
  (plan._sheets || []).forEach(function (s) {
    let ordem = null;
    if (typeof MAQUINA_EXPORT !== 'undefined' && MAQUINA_EXPORT.ordemNaChapa) ordem = MAQUINA_EXPORT.ordemNaChapa(s, plan.params_snapshot);
    if (!ordem) ordem = (s._pieces || []).slice().sort(function (a, b) { return (a.y_mm - b.y_mm) || (a.x_mm - b.x_mm); });
    ordem.forEach(function (p, i) { posInSheet[p.id] = i; });
  });
  return (plan._pieces || []).slice().sort(function (a, b) {
    const sa = sheetById[a.sheet_id], sb = sheetById[b.sheet_id];
    if (!sa || !sb) return 0;
    return (leaderIndex(sa) - leaderIndex(sb)) || ((posInSheet[a.id] || 0) - (posInSheet[b.id] || 0)) || (sa.index_no - sb.index_no);
  });
};

LOTES.setPlanStatus = async function (planId, status) {
  const { error } = await LOTES.erp().from('cut_plans').update({ status: status }).eq('id', planId);
  if (error) throw error;
};

/* Apagar um plano devolve o mundo ao que era: retalho consumido volta pra
   'disponivel', sobra que ele gerou some. Sem isso o estoque mentiria depois
   de um plano gerado por engano. */
LOTES.deletePlan = async function (planId) {
  const erp = LOTES.erp();

  /* Estorno de chapa e fita ANTES de apagar o plano: as linhas de movimento
     apontam pra ele (plan_id) e o delete as levaria junto. O extrato é a
     única fonte de "quanto este plano consumiu" — sem ele, o estorno viraria
     recálculo, e recálculo sobre dado que já mudou erra. */
  const { data: moves } = await erp.from('stock_moves').select('*').eq('plan_id', planId).eq('reason', 'plano');
  for (let i = 0; i < (moves || []).length; i++) {
    const m = moves[i];
    if (m.kind === 'chapa' && m.sheet_stock_id) {
      const { data: linha } = await erp.from('sheet_stock').select('*').eq('id', m.sheet_stock_id).maybeSingle();
      if (linha) {
        await erp.from('sheet_stock').update({
          quantity: linha.quantity - m.quantity,   // m.quantity é negativo: subtrair devolve
          updated_at: new Date().toISOString()
        }).eq('id', linha.id);
      }
    } else if (m.kind === 'fita' && m.edge_tape_id) {
      const { data: fita } = await erp.from('edge_tapes').select('*').eq('id', m.edge_tape_id).maybeSingle();
      if (fita) {
        await erp.from('edge_tapes').update({
          stock_m: Math.round((Number(fita.stock_m) - Number(m.quantity)) * 100) / 100,
          updated_at: new Date().toISOString()
        }).eq('id', fita.id);
      }
    }
    await LOTES.addStockMove({
      kind: m.kind, sheet_stock_id: m.sheet_stock_id, edge_tape_id: m.edge_tape_id,
      color_id: m.color_id, quantity: -m.quantity, reason: 'estorno_plano',
      note: 'Estorno do plano apagado'
    });
  }

  const { error: e1 } = await erp.from('offcuts').delete().eq('origin_plan_id', planId);
  if (e1) throw e1;
  const { error: e2 } = await erp.from('offcuts').update({
    status: 'disponivel', consumed_by_plan_id: null, consumed_at: null
  }).eq('consumed_by_plan_id', planId);
  if (e2) throw e2;
  const { error: e3 } = await erp.from('cut_plans').delete().eq('id', planId);
  if (e3) throw e3;
};

/* ============================================================
   Todos os planos, de todos os lotes (a aba "Plano de Corte")
   ============================================================ */
LOTES.allPlans = async function () {
  const erp = LOTES.erp();
  const { data, error } = await erp.from('cut_plans')
    .select('*, batches(id, code, name, status)')
    .order('created_at', { ascending: false }).limit(300);
  if (error) throw error;
  return data || [];
};

/* ============================================================
   PROCESSOS FORA DA CHAPA (2026-10-15, Matt: "além das peças de corte,
   quero peça de alumínio... vara de cabide, portas de vidro que tem
   alumínio pra ser cortado; outro botão com as compras de vidros; outro
   mostrando montagem de portas shaker vidro, shaker madeira, glass door,
   ripados, peças dupladas... bem visual, lincada ao lote").
   ============================================================
   batch_pieces só guarda o que vai pra seccionadora (comprado fica de
   fora), então isto lê o breakdown dos pedidos do lote na hora:
     - ALUMÍNIO: item comprado linear (perfil de porta, perfil de LED,
       vara de cabide — unidade m/barra) → lista de cortes + plano de barra.
     - VIDROS: item comprado kind 'vidro' → lista de compra (medida, m²).
     - MONTAGEM: sub-módulo que é porta montada (montante/travessa = shaker,
       perfil = glass door), ripado, peça duplada.
     - GAVETAS DOVETAIL: caixote comprado (migration 203).
   A classificação é pelo CADASTRO do item comprado (purchased_items.kind/
   unit) e, sem cadastro, pelo nome — item novo de vidro ou alumínio entra
   sozinho na lista certa. */
LOTES.KERF_ALU_MM = 4;          // perda da serra por corte de alumínio
LOTES.RE_MONTANTE = /montante|travessa|\bstile|\brail/i;
LOTES.RE_PERFIL = /perfil|profile/i;
LOTES.RE_RIPADO = /\bripa|ripad|\bslat/i;
LOTES.RE_DUPLADA = /duplad|doubled|engrossad/i;
LOTES.TIPOS_MONTAGEM = [
  { id: 'shaker_vidro',   label: 'Shaker vidro',   cor: '#3b6ea5' },
  { id: 'shaker_madeira', label: 'Shaker madeira', cor: '#8a5a34' },
  { id: 'glass_door',     label: 'Glass door (alumínio)', cor: '#5f6b73' },
  { id: 'ripado',         label: 'Ripados',        cor: '#6d7f3f' },
  { id: 'duplada',        label: 'Peças dupladas', cor: '#8b4f8a' }
];

LOTES.barraDoItem = function (leaf, it) {
  const b = Number(leaf && leaf.material_bar_mm);
  if (b > 0) return b;
  const at = (it && it.attrs) || {};
  const a = Number(at.barra_mm || at.bar_mm || at.comprimento_barra_mm || at.comprimento_mm);
  if (a > 0) return a;
  const m = String((it && it.name) || '').match(/barra\s*([\d.,]+)\s*m\b/i);
  return m ? Math.round(parseFloat(m[1].replace(',', '.')) * 1000) : null;
};

/* Plano de barra: first-fit decrescente, com perda de serra por corte. */
LOTES.planoBarras = function (cortes, barraMm, kerf) {
  if (!(barraMm > 0)) return null;
  kerf = kerf == null ? LOTES.KERF_ALU_MM : kerf;
  const pecas = [];
  cortes.forEach(function (c) { for (let i = 0; i < c.quantity; i++) pecas.push(c); });
  pecas.sort(function (a, b) { return b.len - a.len; });
  const barras = [];
  pecas.forEach(function (c) {
    if (c.len > barraMm) { barras.push({ cortes: [c], usado: c.len, estoura: true }); return; }
    let alvo = barras.find(function (b) { return !b.estoura && b.usado + kerf + c.len <= barraMm; });
    if (!alvo) { alvo = { cortes: [], usado: -kerf }; barras.push(alvo); }
    alvo.usado += kerf + c.len;
    alvo.cortes.push(c);
  });
  return barras;
};

/* Puro (sem banco) — pra testar. items = order_items com breakdown. */
LOTES.processosDosItens = function (items, orderById, piById) {
  piById = piById || {};
  orderById = orderById || {};
  const itemDe = function (l) { return piById[l.purchased_item_id] || piById[l.material_item_id] || null; };
  const comprado = function (l) { return !l.is_module && (l.origin || 'fabricacao') === 'comprado'; };
  const ehVidro = function (l) {
    if (!comprado(l)) return false;
    const it = itemDe(l);
    if (it && it.kind) return it.kind === 'vidro';
    return /vidro|glass/i.test(String(l.reference || ''));
  };
  const ehAluminio = function (l) {
    if (!comprado(l) || ehVidro(l) || LOTES.ehGavetaDovetail(l)) return false;
    const it = itemDe(l);
    if (it && it.kind) {
      if (it.kind === 'perfil_aluminio' || it.kind === 'led_perfil') return true;
      if (['vidro', 'gaveta', 'corredica', 'dobradica', 'ferragem_montagem', 'suporte'].indexOf(it.kind) >= 0) return false;
      return it.unit === 'm' || it.unit === 'barra';
    }
    const u = String(l.purchased_item_unit || l.material_unit || '');
    return u === 'm' || u === 'barra' || LOTES.RE_PERFIL.test(String(l.reference || '')) || /cabide|closet rod|alum/i.test(String(l.reference || ''));
  };
  const r1 = function (v) { return Math.round((Number(v) || 0) * 10) / 10; };
  const tipoMontagem = function (mod, filhos) {
    const folhas = (filhos || []).filter(function (c) { return !c.is_module; });
    const temPerfil = folhas.some(function (c) { return ehAluminio(c) && LOTES.RE_PERFIL.test(String(c.reference || '')); });
    const temMont = folhas.some(function (c) { return !comprado(c) && LOTES.RE_MONTANTE.test(String(c.reference || '')); });
    const temVidro = folhas.some(ehVidro);
    if (temPerfil) return 'glass_door';
    if (temMont) return temVidro ? 'shaker_vidro' : 'shaker_madeira';
    if (LOTES.RE_RIPADO.test(String(mod.reference || '')) || folhas.some(function (c) { return LOTES.RE_RIPADO.test(String(c.reference || '')); })) return 'ripado';
    if (LOTES.RE_DUPLADA.test(String(mod.reference || '')) || folhas.some(function (c) { return LOTES.RE_DUPLADA.test(String(c.reference || '')); })) return 'duplada';
    return null;
  };

  const alu = new Map(), vid = new Map(), dov = new Map(), montagem = [];
  /* PORTA: lado da dobradiça, cor do alumínio e do vidro (29/10, Matt:
     "coloca as dobradiças, as cores do alumínio e do vidro" + no alumínio
     "coloca o que tem furo"). Lado vem do opening_type/hinge_side gravado no
     breakdown (pedidos novos) ou do nome "Dobradiça Esq./Dir." (antigos). */
  const ladoDe = function (p, nomeItem) {
    const ot = String(p.opening_type || p.hinge_side || '');
    if (/left/.test(ot)) return 'esq';
    if (/right/.test(ot)) return 'dir';
    if (/top/.test(ot)) return 'cima';
    const nomes = [p.reference, p.door_model, nomeItem].map(function (x) { return String(x || ''); }).join(' | ');
    const m = nomes.match(/dobradi[cç]a\s*(esq|dir)|hinge\s*(left|right)/i);
    if (!m) return null;
    return /esq|left/i.test(m[1] || m[2]) ? 'esq' : 'dir';
  };
  const nomeCurto = function (n) {
    return String(n || '').replace(/\s*[—–-]\s*barra\b.*$/i, '').replace(/\s*\((m²|m2)\)\s*$/i, '').trim();
  };
  const addDob = function (porta, p, q) {
    if (!porta || !(Number(p.hinge_count) > 0)) return;
    const d = porta.dobradica || (porta.dobradica = { n: 0, modelo: null });
    d.n += Number(p.hinge_count) * q / (porta.quantity || 1);
    if (!d.modelo && p.hinge_model_name) d.modelo = p.hinge_model_name;
    if (!porta.lado) porta.lado = ladoDe(p, null);
  };
  const furoDoPerfil = function (porta, ref) {
    if (!porta || !porta.lado) return false;
    if (porta.lado === 'esq') return /esq|left/i.test(ref);
    if (porta.lado === 'dir') return /\bdir|right/i.test(ref);
    if (porta.lado === 'cima') return /superior|\btop/i.test(ref);
    return false;
  };
  const addSet = function (arr, v) { if (v && arr.indexOf(v) < 0) arr.push(v); };
  /* FERRAGENS (separação, 15/10 — Matt: "corrediças, dobradiças, minifix,
     cavilha, sistema prateleira... tudo que é comprado, menos processado").
     Daqui (breakdown) saem: dobradiça, corrediça, peça comprada pronta e kit
     de suporte. Minifix/cavilha/tambor/suporte de furo NÃO estão no pedido
     (nascem da furação) — LOTES.ferragemMontagem calcula à parte. */
  const fer = new Map();
  const somaFer = function (cat, chave, nome, code, unit, qtd, pedido, mod, extra) {
    if (!(qtd > 0)) return;
    const k = cat + '|' + chave;
    if (!fer.has(k)) fer.set(k, Object.assign({ cat: cat, nome: nome, code: code || null, unit: unit || 'un', total: 0, porMod: {} }, extra || {}));
    const f = fer.get(k);
    f.total += qtd;
    const lm = (pedido ? pedido + '|' : '|') + mod;
    f.porMod[lm] = (f.porMod[lm] || 0) + qtd;
  };
  const catDoItem = function (it, l) {
    const k = it && it.kind;
    if (k === 'dobradica') return 'dobradica';
    if (k === 'corredica') return 'corredica';
    if (k === 'ferragem_montagem' || k === 'suporte') return 'montagem';
    if (/dobradi|hinge/i.test(String((it && it.name) || l.reference || ''))) return 'dobradica';
    return 'comprado';
  };
  const seq = {};
  (items || []).forEach(function (item) {
    seq[item.order_id] = (seq[item.order_id] || 0) + 1;
    const mod = String(seq[item.order_id]).padStart(3, '0');
    const o = orderById[item.order_id] || {};
    const pedido = o.po_name || o.client_name || String(item.order_id || '').slice(0, 8);
    const base = { mod: mod, pedido: pedido, movel: item.module_name || '—' };
    const ondeTxt = function (ctx) { return ctx.porta ? ctx.porta.ref : null; };

    (function walk(nodes, mult, ctx) {
      (nodes || []).forEach(function (p) {
        const q = (Number(p.quantity) || 1) * mult;
        // dobradiça/corrediça: valem pra peça-módulo E pra folha
        if (Number(p.hinge_count) > 0) {
          somaFer('dobradica', p.hinge_model_id || p.hinge_model_name || '?', p.hinge_model_name || 'Dobradiça (modelo não definido no pedido)',
            null, 'un', Number(p.hinge_count) * q, pedido, mod);
        }
        if (Number(p.slide_cost) > 0) {
          const spu = Number(p.slides_per_unit) > 0 ? Number(p.slides_per_unit) : 2;
          const rail = p.slide_model_rail_length_mm ? Math.round(p.slide_model_rail_length_mm) : null;
          somaFer('corredica', (p.slide_model_id || p.slide_model_name || '?') + '|' + (rail || ''),
            (p.slide_model_name || 'Corrediça (modelo não definido)') + (rail && !/\d{3}/.test(String(p.slide_model_name || '')) ? ' — ' + rail + ' mm' : ''),
            null, 'par', spu / 2 * q, pedido, mod);
        }
        // porta lift (2026-10-24): mecanismos Blum HK-XS + placas
        (p.lift_kit || []).forEach(function (k) {
          const its = piById[k.purchased_item_id];
          somaFer('montagem', k.purchased_item_id || k.code, (its && its.name) || k.purchased_item_name || k.code,
            (its && its.code) || k.code, (its && its.unit) || k.unit || 'un', (Number(k.qty) || 0) * mult, pedido, mod);
        });
        // kit de suporte que vai junto da peça (pinos da prateleira regulável…)
        if (Number(p.support_purchased_item_qty) > 0 && (p.support_purchased_item_id || p.support_purchased_item_name)) {
          const its = piById[p.support_purchased_item_id];
          somaFer('montagem', p.support_purchased_item_id || p.support_purchased_item_name, (its && its.name) || p.support_purchased_item_name,
            its && its.code, (its && its.unit) || 'un', Number(p.support_purchased_item_qty) * mult, pedido, mod);
        }
        if (p.is_module) {
          const filhos = p.child_breakdown || [];
          const tipo = tipoMontagem(p, filhos);
          let porta = ctx.porta;
          if (tipo) {
            porta = Object.assign({}, base, {
              tipo: tipo, ref: p.reference || '—', quantity: q,
              w: r1(p.width_mm), h: r1(p.height_mm), t: r1(p.depth_mm), partes: [],
              lado: ladoDe(p, item.module_name), dobradica: null, aluminio: [], vidro: []
            });
            montagem.push(porta);
          }
          addDob(porta, p, q);
          walk(filhos, q, { porta: tipo ? porta : ctx.porta, raizPorta: !!tipo });
          return;
        }
        const ref = String(p.reference || '—');
        const dims = [r1(p.width_mm), r1(p.height_mm), r1(p.depth_mm)];
        // peça direta da porta montada → lista de partes da montagem
        // (peça só de mão de obra, 0×0×0 — "Montagem de porta" — não é parte física)
        addDob(ctx.porta, p, q);
        if (ctx.porta && ctx.raizPorta && (dims[0] > 0 || dims[1] > 0)) {
          const classe = ehVidro(p) ? 'vidro' : (ehAluminio(p) ? 'aluminio' : (comprado(p) ? 'comprado' : 'madeira'));
          const itP = itemDe(p);
          const nomeMat = nomeCurto((itP && itP.name) || p.material_item_name || p.purchased_item_name || '');
          if (classe === 'aluminio') addSet(ctx.porta.aluminio, nomeMat);
          if (classe === 'vidro') addSet(ctx.porta.vidro, nomeMat);
          ctx.porta.partes.push({
            ref: ref, w: dims[0], h: dims[1], d: dims[2],
            quantity: q / (ctx.porta.quantity || 1),
            classe: classe,
            furo: classe === 'aluminio' && furoDoPerfil(ctx.porta, ref)
          });
        }
        // PEÇA COMPRADA PRONTA (pé, puxador, LED avulso…) → separação de
        // ferragens. Vidro/alumínio (processados) e caixote dovetail (seção
        // própria) ficam de fora.
        // Decorativo (micro-ondas, pia, cooktop... "Decor — ...") sem item
        // comprado cadastrado é só desenho do 3D, não vai pra separação
        // (2026-10-18). Decorativo LIGADO a item comprado (ex: Wine Rack)
        // continua entrando — esse a fábrica compra e separa.
        const soDesenho = /^decor\b/i.test(ref) && !p.purchased_item_id;
        if (comprado(p) && !soDesenho && !ehVidro(p) && !ehAluminio(p) && !LOTES.ehGavetaDovetail(p)) {
          const it = itemDe(p);
          const unit = (it && it.unit) || p.purchased_item_unit || 'un';
          const qtd = Number(p.purchased_item_qty) > 0 ? Number(p.purchased_item_qty) * mult : q;
          somaFer(catDoItem(it, p), (it && it.id) || p.purchased_item_name || ref, (it && it.name) || p.purchased_item_name || ref,
            it && it.code, unit, qtd, pedido, mod, (p.led_barras != null || (it && it.kind === 'led_barra')) ? { ledBarra: true } : undefined);
        }
        if (LOTES.ehGavetaDovetail(p)) {
          const k = /^DOVETAIL\b/i.test(ref) ? ref : dims.join('x');
          if (!dov.has(k)) dov.set(k, { reference: ref, w: dims[0], h: dims[1], d: dims[2], quantity: 0, onde: {} });
          const g = dov.get(k); g.quantity += q; (g.onde[pedido] = g.onde[pedido] || new Set()).add(mod);
          return;
        }
        if (ehVidro(p)) {
          const it = itemDe(p);
          const sorted = dims.slice().sort(function (a, b) { return a - b; });
          const esp = Math.round((Number([p.width_mm, p.height_mm, p.depth_mm].map(Number).sort(function (a, b) { return a - b; })[0]) || 0) * 100) / 100;
          // largura × altura como a peça foi desenhada (porta em pé = altura maior)
          const w = dims[0] === sorted[0] ? dims[2] : dims[0];
          const h = dims[1] === sorted[0] ? dims[2] : dims[1];
          const tipoVidro = (it && it.name) || p.material_item_name || p.purchased_item_name || ref;
          const k = tipoVidro + '|' + w + '|' + h;
          if (!vid.has(k)) vid.set(k, { tipo: tipoVidro, esp: esp, w: w, h: h, quantity: 0, onde: {}, portas: new Set() });
          const g = vid.get(k); g.quantity += q; (g.onde[pedido] = g.onde[pedido] || new Set()).add(mod);
          if (ondeTxt(ctx)) g.portas.add(ondeTxt(ctx));
          return;
        }
        if (ehAluminio(p)) {
          const it = itemDe(p);
          const material = (it && it.name) || p.material_item_name || p.purchased_item_name || ref;
          if (!alu.has(material)) alu.set(material, { material: material, kind: it ? it.kind : null, barra_mm: LOTES.barraDoItem(p, it), cortes: new Map() });
          const G = alu.get(material);
          const len = Math.max.apply(null, dims);
          const angulo = /45/.test(ref) ? '45°' : '90°';
          // Peças da MESMA medida juntas, separando só o que tem furo
          // (perfil do lado da dobradiça) do que não tem — Matt, 29/10:
          // "pode unificar as peças do mesmo tamanho (só separar o que tem
          // furo do que não tem)". Antes era uma linha por módulo.
          const furo = furoDoPerfil(ctx.porta, ref);
          const nDob = furo && ctx.porta.dobradica ? Math.round(ctx.porta.dobradica.n) : 0;
          const k = len + '|' + angulo + '|' + (furo ? 'F' + nDob : '-');
          if (!G.cortes.has(k)) G.cortes.set(k, { len: len, angulo: angulo, refs: new Set(), quantity: 0, onde: {}, portas: new Set(), furo: furo, furos_dobradica: nDob });
          const c = G.cortes.get(k); c.quantity += q; (c.onde[pedido] = c.onde[pedido] || new Set()).add(mod);
          c.refs.add(ref);
          if (ondeTxt(ctx)) c.portas.add(ondeTxt(ctx));
        }
      });
    })(item.breakdown, Number(item.quantity) || 1, { porta: null });
  });

  const onde = function (o) {
    const ks = Object.keys(o);
    return ks.map(function (k) { return { pedido: k, mods: Array.from(o[k]).sort() }; });
  };
  const aluminio = Array.from(alu.values()).map(function (G) {
    const cortes = Array.from(G.cortes.values()).map(function (c) {
      return Object.assign({}, c, { ref: Array.from(c.refs).join(' / '), refs: undefined, quantity: Math.round(c.quantity), onde: onde(c.onde), portas: Array.from(c.portas) });
    }).sort(function (a, b) { return (b.len - a.len) || ((b.furo ? 1 : 0) - (a.furo ? 1 : 0)); });
    const totalPecas = cortes.reduce(function (s, c) { return s + c.quantity; }, 0);
    const totalMm = cortes.reduce(function (s, c) { return s + c.len * c.quantity; }, 0);
    return { material: G.material, kind: G.kind, barra_mm: G.barra_mm, cortes: cortes, totalPecas: totalPecas, totalMm: totalMm,
      barras: LOTES.planoBarras(cortes, G.barra_mm) };
  }).sort(function (a, b) { return a.material.localeCompare(b.material); });
  const vidros = Array.from(vid.values()).map(function (g) {
    return Object.assign({}, g, { quantity: Math.round(g.quantity), onde: onde(g.onde), portas: Array.from(g.portas),
      m2: g.w * g.h / 1e6 * Math.round(g.quantity) });
  }).sort(function (a, b) { return a.tipo.localeCompare(b.tipo) || (b.h - a.h) || (b.w - a.w); });
  const porTipoVidro = {};
  vidros.forEach(function (v) { const t = (porTipoVidro[v.tipo] = porTipoVidro[v.tipo] || { tipo: v.tipo, pecas: 0, m2: 0 }); t.pecas += v.quantity; t.m2 += v.m2; });
  const dovetail = Array.from(dov.values()).map(function (g) {
    return Object.assign({}, g, { quantity: Math.round(g.quantity), onde: onde(g.onde) });
  }).sort(function (a, b) { return (b.w - a.w) || (b.d - a.d) || (b.h - a.h); });
  const cont = {
    aluminio: aluminio.reduce(function (s, g) { return s + g.totalPecas; }, 0),
    vidros: vidros.reduce(function (s, v) { return s + v.quantity; }, 0),
    montagem: montagem.reduce(function (s, m) { return s + Math.round(m.quantity); }, 0),
    dovetail: dovetail.reduce(function (s, g) { return s + g.quantity; }, 0),
    ferragens: fer.size
  };
  // BARRA DE LED (08/12, migration 397): cada módulo leva a FRAÇÃO de barra
  // que usa (o cliente corta e divide) — na separação vai a barra inteira,
  // sempre arredondada pra cima no total.
  fer.forEach(function (f) {
    if (f.ledBarra && f.total > 0) {
      f.total = Math.ceil(f.total - 1e-6);
      Object.keys(f.porMod).forEach(function (k) { f.porMod[k] = Math.round(f.porMod[k] * 100) / 100; });
    }
  });
  const ferragens = LOTES.listaFerragens(Array.from(fer.values()));
  return { aluminio: aluminio, vidros: vidros, vidrosPorTipo: Object.keys(porTipoVidro).map(function (k) { return porTipoVidro[k]; }),
    montagem: montagem, dovetail: dovetail, ferragens: ferragens, contagem: cont };
};

LOTES.CATS_FERRAGEM = [
  { id: 'dobradica', label: 'Dobradiças',          icone: '🔗' },
  { id: 'corredica', label: 'Corrediças',          icone: '↔' },
  { id: 'montagem',  label: 'Ferragem de montagem (minifix, cavilha, suporte)', icone: '🔩' },
  { id: 'comprado',  label: 'Outros itens comprados', icone: '📦' }
];
/* porMod {'pedido|mod': qtd} → [{pedido, mod, qtd}] ordenado; total arredondado. */
LOTES.listaFerragens = function (linhas) {
  const ordemCat = {}; LOTES.CATS_FERRAGEM.forEach(function (c, i) { ordemCat[c.id] = i; });
  return (linhas || []).map(function (f) {
    const pm = Object.keys(f.porMod).map(function (k) {
      const i = k.indexOf('|');
      return { pedido: k.slice(0, i), mod: k.slice(i + 1), qtd: Math.round(f.porMod[k] * 1000) / 1000 };
    }).sort(function (a, b) { return a.pedido.localeCompare(b.pedido) || a.mod.localeCompare(b.mod); });
    return Object.assign({}, f, { total: Math.round(f.total * 1000) / 1000, porMod: pm });
  }).sort(function (a, b) { return (ordemCat[a.cat] - ordemCat[b.cat]) || a.nome.localeCompare(b.nome); });
};

/* Ferragem de MONTAGEM (minifix, tambor, cavilha, suporte de prateleira):
   não fica gravada no pedido — o portal conta na hora a partir dos FUROS
   (Hardware.consumoDoModulo + regras hardware_rules). Aqui faz a mesma
   conta com as peças que a furação do lote resolve (FURACAO_LOTE.coletar),
   módulo a módulo. Lento (resolve o cadastro de cada módulo) — a tela chama
   depois de abrir. */
LOTES.ferragemMontagem = async function (batchId, avisar) {
  if (typeof Hardware === 'undefined' || typeof FURACAO_LOTE === 'undefined') throw new Error('hardware.js/furacao-lote.js não carregados no ERP');
  if (!Hardware.isLoaded()) {
    const sb = DATA.sb();
    const [pi, hr] = await Promise.all([sb.from('purchased_items').select('*'), sb.from('hardware_rules').select('*')]);
    if (pi.error) throw pi.error;
    if (hr.error) throw hr.error;
    Hardware.setCatalog(pi.data || [], hr.data || []);
  }
  const col = await FURACAO_LOTE.coletar(batchId, avisar);
  const nomePedido = {};
  try {
    const bo = await LOTES.erp().from('batch_orders').select('order_id').eq('batch_id', batchId);
    const ids = (bo.data || []).map(function (r) { return r.order_id; });
    if (ids.length > 1) {
      const o = await DATA.sb().from('orders').select('id, po_name, client_name').in('id', ids);
      (o.data || []).forEach(function (x) { nomePedido[x.id] = x.po_name || x.client_name || ''; });
    }
  } catch (e) { /* só rótulo */ }
  const acc = new Map();
  (col.itens || []).forEach(function (it) {
    let lista = [];
    try { lista = Hardware.consumoDoModulo(it.parts, it.W, it.H, it.D, col.config) || []; }
    catch (e) { console.warn('[ferragem] módulo', it.moduleNumber, e); }
    lista.forEach(function (l) {
      const q = (Number(l.qty) || 0) * (it.quantity || 1);
      if (!(q > 0)) return;
      if (!acc.has(l.item_id)) acc.set(l.item_id, { cat: (l.kind === 'dobradica' ? 'dobradica' : l.kind === 'corredica' ? 'corredica' : 'montagem'),
        nome: l.name, code: l.code, unit: l.unit || 'un', total: 0, porMod: {}, daFuracao: true });
      const f = acc.get(l.item_id);
      f.total += q;
      const k = (nomePedido[it.orderId] || '') + '|' + it.moduleNumber;
      f.porMod[k] = (f.porMod[k] || 0) + q;
    });
  });
  return { linhas: LOTES.listaFerragens(Array.from(acc.values())), semCadastro: col.semCadastro || 0 };
};

LOTES._procCache = {};
LOTES.processos = async function (batchId, usarCache) {
  const c = LOTES._procCache[batchId];
  if (usarCache && c && Date.now() - c.t < 120000) return c.v;
  const sb = DATA.sb();
  const [bRes, bo] = await Promise.all([
    LOTES.erp().from('batches').select('id, code, name, status, created_at, target_date').eq('id', batchId).maybeSingle(),
    LOTES.erp().from('batch_orders').select('order_id').eq('batch_id', batchId)
  ]);
  if (bRes.error) throw bRes.error;
  if (bo.error) throw bo.error;
  const orderIds = (bo.data || []).map(function (r) { return r.order_id; });
  let items = [], orders = [], pis = [];
  if (orderIds.length) {
    const [ordRes, itRes, piRes] = await Promise.all([
      sb.from('orders').select('id, client_name, po_name').in('id', orderIds),
      sb.from('order_items').select('id, order_id, module_name, quantity, breakdown, sort_order').in('order_id', orderIds).order('sort_order'),
      sb.from('purchased_items').select('id, code, name, kind, unit, attrs')
    ]);
    if (ordRes.error) throw ordRes.error;
    if (itRes.error) throw itRes.error;
    orders = ordRes.data || []; items = itRes.data || []; pis = piRes.error ? [] : (piRes.data || []);
  }
  const orderById = {}, piById = {};
  orders.forEach(function (o) { orderById[o.id] = o; });
  pis.forEach(function (p) { piById[p.id] = p; });
  const v = Object.assign({ batch: bRes.data, pedidos: orders }, LOTES.processosDosItens(items, orderById, piById));
  LOTES._procCache[batchId] = { t: Date.now(), v: v };
  return v;
};
