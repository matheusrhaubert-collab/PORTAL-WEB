/* RESOLVEDOR DE PEÇAS DE UM MÓDULO — a ÚNICA cópia.
 *
 * Por que este arquivo existe (2026-08-15)
 * ----------------------------------------
 * `loadRecursivePiecesForModule` estava DUPLICADO em quatro arquivos:
 * js/admin.js, js/client.js, js/portal.js e erp/js/adm/11-modulo-3d.js. Cada
 * um com o próprio `.select(...)` das colunas de module_components e a
 * própria montagem do objeto `part`.
 *
 * Isso queimou de verdade: na migration 105 (programas de furação) o campo
 * `drilling_pattern_id` foi adicionado só numa das cópias. A tela do ERP usa
 * outra — e passou a mostrar "Nenhum furo gerado", SEM erro no console,
 * enquanto o resto parecia funcionar. Peça sem furo não é erro de tela: é
 * peça perdida na fábrica. O Matt: "isso é perigoso, por isso que não achei
 * furação nova."
 *
 * Agora é uma só. Coluna nova entra AQUI e vale para o portal, o ERP e a
 * calculadora legada de uma vez.
 *
 * Quem carrega: portal.html, erp/index.html e calculadora-legado.html — antes
 * do respectivo portal.js / 11-modulo-3d.js / client.js.
 *
 * A ÚNICA diferença de comportamento que existia entre as cópias era como
 * reportar erro de carregamento (o ERP usa showError('module-image-error'),
 * o portal usa I18n). Virou o gancho abaixo: cada página define o seu se
 * quiser; sem isso, cai no console.
 */
function modulePiecesReportarErro(error) {
  if (typeof MODULE_PIECES_ON_ERROR === 'function') { MODULE_PIECES_ON_ERROR(error); return; }
  console.error('[module-pieces] falha ao carregar as peças do módulo:', error);
}

async function loadRecursivePiecesForModule(moduleId) {
  const { data, error } = await supabaseClient
    .from('module_components')
    .select('id, component_id, child_module_id, quantity_override, sort_order, width_formula_override, height_formula_override, depth_formula_override, offset_x_mm, offset_y_mm, offset_z_mm, quantity_configurable, quantity_min, quantity_max, quantity_default, client_optional, client_optional_default_on, position_role, color_role_id, opening_type, slides_per_unit, visibility_dimension, visibility_min_mm, visibility_max_mm, reference_override, client_dimension_configurable, width_min_mm, width_default_mm, width_max_mm, height_min_mm, height_default_mm, height_max_mm, depth_min_mm, depth_default_mm, depth_max_mm, client_color_configurable, tilt_angle_deg, rotation_y_deg, usinagem_m, usinagem_formula, producao_extra_w_mm, producao_extra_h_mm, recortes, abre_recorte, drilling_pattern_id, grain_dir, auto_join_adjacent, join_max_length_mm, drill_shelf_support, drilling_patterns(furos_equivalentes, fura), components(*, labor_types(*), component_types(*))')
    .eq('module_id', moduleId)
    .order('sort_order');
  if (error) { modulePiecesReportarErro(error); return []; }

  const result = [];
  for (const row of (data || [])) {
    if (row.component_id) {
      if (!row.components || !row.components.active) continue;
      const quantity = (row.quantity_override !== null && row.quantity_override !== undefined)
        ? row.quantity_override
        : row.components.quantity;
      const labor_cost_per_unit = row.components.labor_types ? row.components.labor_types.price_per_unit : 0;
      // Papel de cor (migration 035) vem do tipo do componente, não mais de
      // um boolean is_front fixo.
      const color_role_id = row.components.component_types ? row.components.component_types.color_role_id : null;
      // Posicionamento (migration 024) — eixo de espessura explícito no 3D,
      // ver client.js/viewer3d.js. null = automático (comportamento antigo).
      const positioning = row.components.component_types ? row.components.component_types.positioning : null;
      const width_formula = row.width_formula_override || row.components.width_formula;
      const height_formula = row.height_formula_override || row.components.height_formula;
      const depth_formula = row.depth_formula_override || row.components.depth_formula;
      result.push({
        ...row.components,
        // Programa de furação + veio POR USO (migration 105). Este arquivo é
        // UMA DAS QUATRO cópias do resolvedor (admin.js, client.js, portal.js,
        // erp/js/adm/11-modulo-3d.js) — todas precisam carregar os mesmos
        // campos. Uma ficar pra trás significa peça saindo SEM FURO, e em
        // silêncio: foi assim que a tela do ERP passou a mostrar "nenhum furo
        // gerado" enquanto o admin antigo funcionava.
        drilling_pattern_id: row.drilling_pattern_id || null,
        grain_dir: row.grain_dir || null,
        // O NÚMERO DE FUROS VEM DO PROGRAMA quando existe um (2026-08-15).
        //
        // `furos_equivalentes` é o que o custo de mão de obra usa pra cobrar a
        // parte VARIÁVEL da furação (Pricing.processLaborFor: furacao_peca +
        // furos × furacao_furo). Ele sempre morou em `components` — e na linha
        // "flatbord" isso dá ZERO, porque a chapa crua não tem furo nenhum: o
        // furo é do USO. Resultado: a furação cobrava só a parcela fixa por
        // peça, e o Matt viu "não está somando valor por furo na conta".
        //
        // Mesma lógica de `fura`: peça cujo programa diz que não leva furo não
        // paga furação, mesmo que o componente diga o contrário.
        //
        // Sem programa, cai no componente — módulos antigos não mudam nada.
        furos_equivalentes: row.drilling_patterns
          ? (Number(row.drilling_patterns.furos_equivalentes) || 0)
          : (row.components ? row.components.furos_equivalentes : 0),
        fura: row.drilling_patterns
          ? row.drilling_patterns.fura !== false
          : (row.components ? row.components.fura !== false : true),
        // id vira o da LINHA (row.id), não o do catálogo — migration 025
        // permite repetir o mesmo componente em 2+ linhas do mesmo módulo;
        // sem isso, as instâncias colidiriam em selectedOptionalComponentIds/
        // shelfQuantities (keyed por piece.id em client.js/portal.js/pricing.js).
        id: row.id,
        // Posição desta linha na lista do cadastro (1 = primeira, por sort_order)
        // — vira Wn/Hn/Dn nas fórmulas das peças vizinhas (ver recordSiblingVars
        // em pricing.js, 2026-10-06). Conta a linha mesmo se ela for pulada.
        seq: data.indexOf(row) + 1,
        // Id do CATÁLOGO (components.id) — o spread acima o perde (id vira o
        // da linha, migration 025). A furação padrão do COMPONENTE precisa
        // dele. O portal não carregava este campo; ao unificar, passa a
        // carregar (inofensivo lá, indispensável no ERP).
        component_id: row.component_id,
        // Nome customizado desta instância (migration 032) — sobrescreve o
        // nome do catálogo só na exibição (balão do 3D). Fica DEPOIS do
        // ...row.components pra não ser apagado pelo spread.
        reference: row.reference_override || row.components.reference,
        // nome do CATÁLOGO, mesmo com nome customizado nesta instância (ex.:
        // "Porta A (asa em X)" é a "Porta Flat · Canto 90 (dobradiça 165)")
        component_reference: row.components.reference || null,
        // LADO DA DOBRADIÇA (25/10, Matt: "não está pedindo nem hinge no
        // orçamento" — canto 90°): porta cadastrada só com a ABERTURA do uso
        // (module_components.opening_type = hinge_left/right) e sem
        // components.hinge_side abria no 3D mas não cobrava dobradiça (o preço
        // conta pela hinge_side). Sem hinge_side no componente, vale a abertura.
        hinge_side: row.components.hinge_side
          || (/^hinge_(left|right)$/.test(String(row.opening_type || row.components.opening_type || ''))
            ? String(row.opening_type || row.components.opening_type).slice(6) : null),
        quantity, labor_cost_per_unit, positioning,
        /* Migration 090 — POSIÇÃO E COR PASSAM A SER DO USO, não da peça.
           A peça genérica ("Flatbord 2C") é a mesma chapa em qualquer lugar
           do módulo; o que ela vira — base, divisória, topo — é decidido
           aqui, na linha que diz "este módulo usa esta peça".

           As duas colunas já existiam em module_components e já eram lidas
           na peça-MÓDULO; a peça-folha simplesmente nunca as leu. O schema
           inclusive documenta a intenção: "componente usa
           components.position_role" quando nulo.

           Seguro por construção: o admin grava null em toda linha de
           peça-folha (13-modulo-pecas.js), então nulo continua herdando e
           nenhum módulo existente se mexe. */
        position_role: row.position_role || row.components.position_role,
        color_role_id: row.color_role_id || color_role_id,
        // Metros de usinagem DESTE uso (migration 092) — a mesma lateral é
        // entalhada numa carcaça e lisa em outra, por isso vem da linha do
        // módulo e não do componente.
        usinagem_m: row.usinagem_m || 0,
        // USINAGEM POR FÓRMULA (migration 198, Shaker Glass Door: "uma
        // usinagem no comprimento de cada peça") — 'h' no montante, 'w' na
        // travessa. Avaliada em Pricing.processLaborFor; quando preenchida
        // ganha do número fixo acima.
        usinagem_formula: row.usinagem_formula || null,
        // MEDIDA DE PRODUÇÃO (migration 198): mm somados à largura/altura SÓ
        // no preço/breakdown/plano de corte (Pricing.calculatePiece com
        // produção=true). O 3D, a furação e o Construtor ficam com a medida
        // FINAL. Montante/travessa da Shaker: final 60, corte 76 (refile
        // depois de montada).
        producao_extra_w_mm: Number(row.producao_extra_w_mm) || 0,
        producao_extra_h_mm: Number(row.producao_extra_h_mm) || 0,
        // Recortes em L DESTE uso (migration 094) — lista de {canto, h, d}.
        // Mesmo motivo de estar na linha do módulo: a mesma lateral é
        // entalhada numa carcaça e lisa em outra. Lista e não um recorte só
        // porque a carcaça gola + toe 4½ leva os dois na mesma peça. Só
        // desenho: a chapa continua sendo cortada retangular.
        recortes: Array.isArray(row.recortes) ? row.recortes : [],
        // migration 111 — esta peça ENTALHA quem ela cruzar (gola, toe 4½).
        // Quem lê é recortarInternosContraCasco, em portal.js.
        abre_recorte: !!row.abre_recorte,
        // Veio e "leva furo" (migration 086) — o Construtor valida o CASCO
        // contra a chapa com estes dois, exatamente como valida as peças da
        // árvore. Sem eles, uma peça grande demais pra chapa passava batido.
        veio: row.components.veio || 'livre',
        fura: row.components.fura !== false,
        // Junção automática de peças adjacentes (migration 137) — pedido do
        // Matt (2026-08-23): rodapé de 2 módulos encostados vira 1 peça só.
        // Vem do USO (row.auto_join_adjacent), NÃO do catálogo — corrigido
        // no mesmo dia: a 1ª versão morava em components e o Matt apontou
        // que o mesmo Flatbord 2C/4L vira prateleira/divisória/rodapé/topo
        // em módulos diferentes, então um toggle por COMPONENTE ligaria/
        // desligaria em TODO uso de uma vez. Mesmo raciocínio de
        // usinagem_m/recortes/grain_dir acima, que também são por linha do
        // módulo. null (linha antiga, de antes deste campo existir, ou
        // peça-módulo aninhada que ainda não tem este campo na tela) = usa
        // o padrão (true) — só false explícito desliga esta linha.
        auto_join_adjacent: row.auto_join_adjacent !== false,
        // Ligado EXPLICITAMENTE (true, não null) — é o que vale pra peça
        // 'free' (gola em L, 2026-10-08): só rodapé usa o padrão "null = sim".
        auto_join_explicit: row.auto_join_adjacent === true,
        join_max_length_mm: row.join_max_length_mm != null ? Number(row.join_max_length_mm) : 2700,
        // FUROS DE SUPORTE DE PRATELEIRA POR USO (migration 162, 2026-09-24,
        // Matt: "as prateleiras não saíram com furação, nem na prateleira nem
        // na lateral"). Drilling.collectShelfSupportHoles só abre os 4 furos
        // Ø3 na lateral quando a peça tem drill_shelf_support — que até aqui
        // só existia em `components` (migration 045, marcado só no
        // componente SHELF antigo). Desde a migration 090 a prateleira é a
        // MESMA chapa genérica (Flatbord 2C) que vira base/topo/divisória, e
        // uma flag por componente ligaria os furos em todo uso ou em nenhum
        // — na prática ficou em nenhum. Agora é por vínculo: null herda o
        // componente (linha antiga não muda), true/false decidem.
        drill_shelf_support: row.drill_shelf_support != null ? !!row.drill_shelf_support : !!row.components.drill_shelf_support,
        // Limite do lado no plano da máquina (migration 090)
        lado_min_mm: row.components.lado_min_mm || null,
        lado_max_mm: row.components.lado_max_mm || null,
        width_formula, height_formula, depth_formula,
        offset_x_formula: row.offset_x_mm || '0',
        offset_y_formula: row.offset_y_mm || '0',
        offset_z_formula: row.offset_z_mm || '0',
        quantity_configurable: !!row.quantity_configurable,
        quantity_min: row.quantity_min,
        quantity_max: row.quantity_max,
        quantity_default: row.quantity_default,
        client_optional: !!row.client_optional,
        client_optional_default_on: !!row.client_optional_default_on,
        visibility_dimension: row.visibility_dimension || null,
        visibility_min_mm: row.visibility_min_mm,
        visibility_max_mm: row.visibility_max_mm,
        // Cor configurável separadamente (migration 046, generalizado pra
        // peça-folha 2026-07-19) — "cliente pode escolher a cor desta peça
        // separadamente", ver collectColorConfigurablePieces/
        // renderColorRoleSwatchGroups. Antes só existia em peça-módulo.
        client_color_configurable: !!row.client_color_configurable,
        is_module: false
      });
    } else if (row.child_module_id) {
      const [fixedDepths, childPieces, lockedPresets, ownHingeSlide] = await Promise.all([
        fetchModuleFixedDepths(row.child_module_id),
        loadRecursivePiecesForModule(row.child_module_id),
        fetchModuleLockedDimensionPresets(row.child_module_id),
        fetchModuleOwnHingeAndSlideModels(row.child_module_id)
      ]);
      result.push({
        // id vira o da LINHA (row.id) em vez do child_module_id — mesmo
        // motivo do branch de componente acima (migration 025).
        id: row.id,
        // Posição desta linha na lista do cadastro (1 = primeira, por sort_order)
        // — vira Wn/Hn/Dn nas fórmulas das peças vizinhas (ver recordSiblingVars
        // em pricing.js, 2026-10-06). Conta a linha mesmo se ela for pulada.
        seq: data.indexOf(row) + 1,
        is_module: true,
        // reference_override (migration 032) tem prioridade; sem ele, cai no
        // fallback module_name já existente em resolvePiecesForViewer
        // (piece.reference || piece.module_name).
        reference: row.reference_override || null,
        position_role: row.position_role || 'other',
        color_role_id: row.color_role_id || null,
        opening_type: row.opening_type || 'none',
        slides_per_unit: row.slides_per_unit || 0,
        tilt_angle_deg: row.tilt_angle_deg || 0, // migration 066 — inclinação do conjunto (só 'shelf')
        rotation_y_deg: row.rotation_y_deg || 0, // migration 067 — giro de canto do conjunto (só 'free')
        width_formula: row.width_formula_override,
        height_formula: row.height_formula_override,
        depth_formula: row.depth_formula_override,
        offset_x_formula: row.offset_x_mm || '0',
        offset_y_formula: row.offset_y_mm || '0',
        offset_z_formula: row.offset_z_mm || '0',
        quantity: (row.quantity_override !== null && row.quantity_override !== undefined) ? row.quantity_override : 1,
        quantity_configurable: !!row.quantity_configurable,
        quantity_min: row.quantity_min,
        quantity_max: row.quantity_max,
        quantity_default: row.quantity_default,
        client_optional: !!row.client_optional,
        client_optional_default_on: !!row.client_optional_default_on,
        visibility_dimension: row.visibility_dimension || null,
        visibility_min_mm: row.visibility_min_mm,
        visibility_max_mm: row.visibility_max_mm,
        // Sub-configuração de medidas (migration 036) — "cliente pode
        // configurar as medidas desta peça", ver renderModuleNestedRow no
        // admin. Só existe em peça-módulo (mesmo raciocínio de position_role/
        // cor/abertura acima).
        client_dimension_configurable: !!row.client_dimension_configurable,
        // Cor configurável por instância (migration 046) — "cliente pode
        // escolher a cor desta peça separadamente", ver
        // collectColorConfigurablePieces/renderColorRoleSwatchGroups. Só
        // existe (e só é gravado) numa peça-módulo, mesmo raciocínio de
        // client_dimension_configurable acima.
        client_color_configurable: !!row.client_color_configurable,
        // Junção automática de rodapé (migration 137) — mesmo campo do
        // branch de peça-componente acima; a UI de editar isso ainda só
        // existe pra peça-componente (erp/js/adm/13-modulo-pecas.js,
        // renderModuleComponentRow), então uma peça-módulo aninhada usada
        // como rodapé sempre cai no default (true/2700) por enquanto — sem
        // efeito nenhum até existir um caso de uso real.
        auto_join_adjacent: row.auto_join_adjacent !== false,
        // Ligado EXPLICITAMENTE (true, não null) — é o que vale pra peça
        // 'free' (gola em L, 2026-10-08): só rodapé usa o padrão "null = sim".
        auto_join_explicit: row.auto_join_adjacent === true,
        join_max_length_mm: row.join_max_length_mm != null ? Number(row.join_max_length_mm) : 2700,
        width_min_mm: row.width_min_mm,
        width_default_mm: row.width_default_mm,
        width_max_mm: row.width_max_mm,
        height_min_mm: row.height_min_mm,
        height_default_mm: row.height_default_mm,
        height_max_mm: row.height_max_mm,
        depth_min_mm: row.depth_min_mm,
        depth_default_mm: row.depth_default_mm,
        depth_max_mm: row.depth_max_mm,
        fixed_depths: fixedDepths,
        locked_width_presets: lockedPresets.width,
        locked_height_presets: lockedPresets.height,
        locked_depth_presets: lockedPresets.depth,
        // Presets COM rótulo (ex: '55"') — pros dropdowns de tamanho
        // (renderOptionalComponents e renderPieceDimensionSubconfigs); o
        // cálculo usa os arrays sem rótulo acima.
        locked_width_preset_options: lockedPresets.widthLabeled,
        locked_height_preset_options: lockedPresets.heightLabeled,
        locked_depth_preset_options: lockedPresets.depthLabeled,
        // Módulo filho decorativo (migration 039) — o "Configurar peça" só
        // mostra dropdowns de eixo travado (ex: polegada da TV), nunca
        // sliders livres (ver renderPieceDimensionSubconfigs).
        is_decoration: lockedPresets.is_decoration,
        own_hinge_model: ownHingeSlide.hinge,
        own_slide_model: ownHingeSlide.slide,
        // Todos os modelos de corrediça vinculados a este módulo filho
        // (migration 127) — não só o "primeiro ativo" acima. Usado por
        // Pricing.pickSlideModelByDepth pra escolher o preço certo conforme
        // a profundidade real da gaveta. Lista vazia (nenhum com
        // rail_length_mm cadastrado) = cai no own_slide_model de sempre.
        own_slide_models: ownHingeSlide.slides || [],
        // Limite de tamanho PRÓPRIO do módulo filho (sempre ativo, ver
        // fetchModuleLockedDimensionPresets) — clampado em
        // resolvePiecesForViewer/Pricing.calculateModulePiece.
        own_width_min_mm: lockedPresets.ownWidthMinMm,
        own_width_max_mm: lockedPresets.ownWidthMaxMm,
        own_height_min_mm: lockedPresets.ownHeightMinMm,
        own_height_max_mm: lockedPresets.ownHeightMaxMm,
        own_depth_min_mm: lockedPresets.ownDepthMinMm,
        own_depth_max_mm: lockedPresets.ownDepthMaxMm,
        // Nome do módulo filho — só pra dar nome à peça no painel de
        // duplo-clique do 3D (viewer3d.js); nada de cálculo depende disso.
        module_name: lockedPresets.name,
        child_pieces: childPieces
      });
    }
  }
  return result;
}


/* ==========================================================================
   O RESTO DA FAMÍLIA — unificado em 2026-08-15 ("unifica tudo que puder")
   ==========================================================================
   Estas funções andam juntas com o resolvedor acima e estavam duplicadas nos
   mesmos arquivos (portal.js, client.js, erp/js/adm/11-modulo-3d.js e
   12-modulo-medidas.js). Auditoria do dia:

     resolvePiecesForViewer             3 cópias
     fetchModuleFixedDepths             3 cópias  (idênticas)
     fetchModuleLockedDimensionPresets  3 cópias
     fetchModuleOwnHingeAndSlideModels  3 cópias  (idênticas)
     collectUsedColorRoleIds            2 cópias  (idênticas)

   A versão do PORTAL virou a canônica por ser sempre a mais completa. Onde
   as cópias divergiam, o resultado é a UNIÃO — as diferenças eram
   complementares, não conflitantes:

     · resolvePiecesForViewer: o portal tinha cor por peça
       (pieceColorOverrides); o ERP tinha os campos da furação (component_id,
       fura, veio, lado_min/max). Agora tem os dois.
     · fetchModuleLockedDimensionPresets: a do portal já era superconjunto
       (is_decoration + presets com rótulo). Campo a mais não atrapalha quem
       não usa.
   ========================================================================== */
// ==========================================================================
// REMOVER PEÇA ANINHADA (2026-09-29) — Matt: "tiro a porta do módulo, aparece
// eliminada na lista mas continua no ambiente e cobrando". Causa: a porta
// (e a prateleira) de vários módulos é uma PEÇA-MÓDULO (is_module, com
// child_pieces — ex. "Porta (1 folha)" → peça "Porta"). A lista "Peças do
// móvel" mostra a peça de DENTRO e grava o id DELA em removed_piece_ids, mas
// todos os filtros (preço, 3D, pedido, furação) só olhavam o 1º nível —
// o id interno nunca batia e a porta seguia viva. Este é o filtro ÚNICO,
// recursivo, que todos os pontos usam agora:
//   - remove peça de qualquer nível cujo id esteja em removedIds;
//   - peça-módulo que ficou SEM nenhum filho sai inteira (senão a dobradiça /
//     corrediça que mora nela continuaria sendo cobrada);
//   - nunca muta o array original (slot.pieces é reaproveitado pra restaurar).
// Limitação que já existia continua: o mesmo id interno usado em N cópias
// (ex. 2 folhas da mesma porta, N prateleiras) sai junto.
function filterRemovedPiecesDeep(piecesList, removedIds) {
  if (!Array.isArray(piecesList)) return piecesList;
  if (!removedIds || !removedIds.length) return piecesList;
  const out = [];
  piecesList.forEach((p) => {
    if (!p || removedIds.includes(p.id)) return;
    if (Array.isArray(p.child_pieces) && p.child_pieces.length) {
      const kids = filterRemovedPiecesDeep(p.child_pieces, removedIds);
      if (!kids.length) return;
      out.push(kids.length === p.child_pieces.length ? p : Object.assign({}, p, { child_pieces: kids }));
      return;
    }
    out.push(p);
  });
  return out;
}

// ==========================================================================
// LED EMBUTIDO (2026-09-30) — Matt: "nesse botão o usuário escolhe qual peça
// vai querer o LED, se é em cima ou embaixo, qual a distância do fundo da
// peça e quanto de margem fica entre as pontas. Onde foi colocado naquela
// peça deverá ser incluído no .ban um rasgo (slot)".
//
// ledConfigs = { [piece_id]: { modelo_id, modelo_nome, largura_mm,
//   profundidade_mm, face: 'inferior'|'superior', dist_fundo_mm, margem_mm } }
// (slot.ledConfigs no projeto, order_items.led_configs no pedido).
//
// Mesmo desenho de filterRemovedPiecesDeep logo acima: aplicado UMA vez no
// ponto de junção (projectSlotEffectivePieces no portal, e nas três telas do
// ERP que reconstroem o pedido), recursivo, nunca muta o original. A peça
// ganha `led`; daí pra frente preço (usinagem por metro), 3D, foto e .ban
// leem o campo sem saber de onde ele veio.
function applyLedConfigsDeep(piecesList, ledConfigs) {
  if (!Array.isArray(piecesList)) return piecesList;
  if (!ledConfigs || typeof ledConfigs !== 'object' || !Object.keys(ledConfigs).length) return piecesList;
  return piecesList.map((p) => {
    if (!p) return p;
    let out = p;
    const cfg = p.id != null ? ledConfigs[p.id] : null;
    if (cfg && (!Array.isArray(cfg) || cfg.length)) out = Object.assign({}, out, { led: cfg }); // 1 LED (objeto) ou vários (lista)
    if (Array.isArray(p.child_pieces) && p.child_pieces.length) {
      const kids = applyLedConfigsDeep(p.child_pieces, ledConfigs);
      if (kids !== p.child_pieces) out = Object.assign({}, out, { child_pieces: kids });
    }
    return out;
  });
}

// ==========================================================================
// AJUSTE MANUAL DE PEÇA (2026-10-02) — Matt: "dar dois cliques rápidos em
// qualquer peça do ambiente, tipo uma porta, e poder deletar ou esticar,
// mover". O ajuste é por piece.id, em mm, somado às fórmulas da peça:
//   pieceAdjustments = { [piece_id]: { dx, dy, dz, dw, dh, dd } }
// (slot.pieceAdjustments no projeto, order_items.piece_adjustments no pedido).
// Mesmo desenho de applyLedConfigsDeep: aplicado UMA vez no ponto de junção
// (projectSlotEffectivePieces no portal e as telas do ERP que reconstroem o
// pedido), recursivo, nunca muta o original. Como mexe na FÓRMULA, a medida
// nova vale pra tudo que vem depois: 3D, preço, lista de corte, etiqueta e
// .ban — sem nenhum desses saber que houve ajuste.
function adjustFormula(f, deltaMm) {
  const n = Number(deltaMm) || 0;
  if (!n) return f;
  const base = (f == null || f === '') ? '0' : String(f);
  return '(' + base + ')+(' + (Math.round(n * 10) / 10) + ')';
}
// PUXADOR ACOMPANHA A DOBRADIÇA (2026-11-28, Matt: "quando muda dobradiça,
// mudar o puxador também"). O puxador é posto ANTES dos ajustes de peça (em
// todo lugar: portal, .ban por pedido/lote, 3D da peça) e lê o lado da
// dobradiça na hora — a troca de lado (a.hinge) vinha depois e o puxador
// ficava do lado antigo. Quem põe puxador passa antes por esta: aplica SÓ o
// lado da dobradiça; os outros ajustes continuam depois, como sempre (aplicar
// a.hinge de novo não muda nada).
function applyHingeAdjustmentsDeep(piecesList, adjustments) {
  if (!adjustments || typeof adjustments !== 'object') return piecesList;
  const so = {};
  Object.keys(adjustments).forEach((k) => {
    const a = adjustments[k];
    if (a && (a.hinge === 'left' || a.hinge === 'right')) so[k] = { hinge: a.hinge };
  });
  return Object.keys(so).length ? applyPieceAdjustmentsDeep(piecesList, so) : piecesList;
}

function applyPieceAdjustmentsDeep(piecesList, adjustments) {
  if (!Array.isArray(piecesList)) return piecesList;
  if (!adjustments || typeof adjustments !== 'object' || !Object.keys(adjustments).length) return piecesList;
  return piecesList.map((p) => {
    if (!p) return p;
    let out = p;
    const a = p.id != null ? adjustments[p.id] : null;
    if (a && (a.dx || a.dy || a.dz || a.dw || a.dh || a.dd)) {
      out = Object.assign({}, out, {
        _semTrava: !!a.sem_trava || !!out._semTrava,
        width_formula: adjustFormula(p.width_formula, a.dw),
        height_formula: adjustFormula(p.height_formula, a.dh),
        depth_formula: adjustFormula(p.depth_formula, a.dd),
        offset_x_formula: adjustFormula(p.offset_x_formula, a.dx),
        offset_y_formula: adjustFormula(p.offset_y_formula, a.dy),
        offset_z_formula: adjustFormula(p.offset_z_formula, a.dz),
        _adjusted: true
      });
    }
    // TRAVESSA EM PÉ (2026-10-25, Matt: "sempre que for sink deve ser girada
    // pra ficar com 76mm no frontal" / "1mm pra dentro + espessura dele").
    // a.em_pe = true gira a peça 90° no eixo X: altura <-> profundidade, topo
    // continua no mesmo lugar e a face da frente fica 1 mm pra dentro da
    // frente original. Por FÓRMULA (não por número) pra valer em qualquer
    // espessura de chapa. Mora no piece_adjustments: vai no pedido e o ERP
    // aplica igual (.ban/3D/plano de corte) — mesma função, mesmo arquivo.
    if (a && a.em_pe === true && !out.is_module) {
      const h0 = String(out.height_formula == null || out.height_formula === '' ? '0' : out.height_formula);
      const d0 = String(out.depth_formula == null || out.depth_formula === '' ? '0' : out.depth_formula);
      const y0 = String(out.offset_y_formula == null || out.offset_y_formula === '' ? '0' : out.offset_y_formula);
      const z0 = String(out.offset_z_formula == null || out.offset_z_formula === '' ? '0' : out.offset_z_formula);
      out = Object.assign({}, out, {
        height_formula: d0,
        depth_formula: h0,
        offset_y_formula: '(' + y0 + ')+(' + h0 + ')-(' + d0 + ')',
        offset_z_formula: '(' + z0 + ')+(' + d0 + ')-1-(' + h0 + ')',
        _adjusted: true
      });
    }
    // LADO DA PORTA (2026-10-15, Matt: "uma opção pra quando for porta, abrir
    // pra direita ou esquerda"). a.hinge = 'left'|'right' troca o lado da
    // dobradiça da porta de giro: folha (hinge_side) ou peça-módulo/modelo
    // de porta (opening_type). Mora no piece_adjustments de propósito: já é
    // salvo no pedido e aplicado pelo ERP (.ban/3D) — copo e chapinha furam
    // do lado certo sem coluna nova.
    if (a && (a.hinge === 'left' || a.hinge === 'right')) {
      if (out.is_module && /^hinge_(left|right)$/.test(String(out.opening_type || ''))) {
        out = Object.assign({}, out, { opening_type: 'hinge_' + a.hinge });
      } else if (out.hinge_side === 'left' || out.hinge_side === 'right') {
        out = Object.assign({}, out, { hinge_side: a.hinge,
          opening_type: /^hinge_/.test(String(out.opening_type || '')) ? 'hinge_' + a.hinge : out.opening_type });
      }
    }
    // SÓ O RECORTE (2026-11-24, gola do meio unida com o vizinho). A vista da
    // gola do módulo da direita sai da produção (a do 1º módulo é esticada até
    // o total), mas o C que ela abre nas laterais DESTE módulo tem que ficar —
    // senão a lateral é cortada inteira e a gola única bate nela. a.so_recorte
    // marca a peça: o resolvedor usa ela só pro C e tira da lista; o preço
    // (Pricing.calculateAssembly) pula. Mora no piece_adjustments: vai no
    // pedido e o ERP aplica igual (.ban/3D/lote).
    if (a && a.so_recorte === true && out.recorte_casco) {
      out = Object.assign({}, out, { _soRecorte: true });
    }
    if (Array.isArray(p.child_pieces) && p.child_pieces.length) {
      const kids = applyPieceAdjustmentsDeep(p.child_pieces, adjustments);
      if (kids !== p.child_pieces) out = Object.assign({}, out, { child_pieces: kids });
    }
    return out;
  });
}

// RECORTE "C" NO MEIO DA BORDA (2026-10-08, gaveteiro gola de 2 gavetas) —
// {canto: 'frente-meio' | 'fundo-meio', h, d, y}: `y` é onde o C começa,
// medido de BAIXO da própria peça, e pode ser FÓRMULA (string) com H/W/D/E
// da PEÇA (H = altura da lateral). Resolve aqui, uma vez, pra todo mundo que
// lê part.recortes (viewer3d, photoreal, drilling/.ban) receber número em mm
// e não precisar saber de fórmula. Recorte de canto passa intacto.
function resolveRecortesMeio(lista, vars) {
  if (!Array.isArray(lista) || !lista.length) return lista || [];
  return lista.map(function (r) {
    if (!r || (r.canto !== 'frente-meio' && r.canto !== 'fundo-meio')) return r;
    let y = NaN;
    if (typeof r.y === 'number') y = r.y;
    else if (r.y !== null && r.y !== undefined && String(r.y).trim() !== '') {
      try { y = Pricing.evalFormula(String(r.y), Object.assign({ h: vars.H, w: vars.W, d: vars.D }, vars)); } catch (e) { y = NaN; }
    }
    // Sem y válido: centraliza o C na altura da peça.
    if (!isFinite(y)) y = ((Number(vars.H) || 0) - (Number(r.h) || 0)) / 2;
    return Object.assign({}, r, { y_formula: r.y, y: Math.round(y * 10) / 10 });
  });
}

// GOLA DO MEIO DO CONSTRUTOR ABRE O C NA LATERAL DO CASCO (2026-10-08) —
// o inverso de recortarInternosContraCasco (portal-07): lá a peça do
// construtor é entalhada pelo casco; aqui a peça do construtor (a vista da
// gola em L, `recorte_casco: {h, d}`) entalha as LATERAIS do casco. A
// lateral é linha de module_components (não dá pra cadastrar o C nela, a
// altura depende de onde o cliente pôs a gola), então o recorte entra por
// instância, aqui no resolvedor — o único caminho por onde passam 3D, foto,
// furação (.ban) e lote. Procura lateral no mesmo nível ou dentro de um
// casco aninhado (somando a posição dele). y do C = altura da gola medida
// de baixo da lateral.
function aplicarRecorteCascoNasLaterais(parts) {
  const golas = (parts || []).filter((p) => p && p.recorte_casco && !p.is_module);
  if (!golas.length) return;
  const visita = (lista, dx, dy, dz) => (lista || []).forEach((p) => {
    if (!p) return;
    if (p.is_module && Array.isArray(p.child_pieces)) {
      visita(p.child_pieces, dx + (Number(p.offset_x_mm) || 0), dy + (Number(p.offset_y_mm) || 0), dz + (Number(p.offset_z_mm) || 0));
      return;
    }
    if (p.position_role !== 'left' && p.position_role !== 'right') return;
    const ly = dy + (Number(p.offset_y_mm) || 0), lh = Number(p.height_mm) || 0;
    const lx = dx + (Number(p.offset_x_mm) || 0), lw = Number(p.width_mm) || 0;
    golas.forEach((g) => {
      const gy = Number(g.offset_y_mm) || 0, gx = Number(g.offset_x_mm) || 0, gw = Number(g.width_mm) || 0;
      const h = Number(g.recorte_casco.h) || 0, d = Number(g.recorte_casco.d) || 0;
      // a gola tem que atravessar a lateral em X e caber dentro dela em altura
      if (!(h > 0) || !(d > 0) || gx > lx + 0.5 || gx + gw < lx + lw - 0.5) return;
      const y = gy - ly;
      if (!(y > 0.5) || y + h > lh - 0.5) return;
      const lista2 = Array.isArray(p.recortes) ? p.recortes.slice() : [];
      if (lista2.some((r) => r && r.canto === 'frente-meio' && Math.abs(Number(r.y) - y) < 0.5)) return;
      lista2.push({ canto: 'frente-meio', h: h, d: d, y: Math.round(y * 10) / 10, origem: 'construtor' });
      p.recortes = lista2;
    });
  });
  visita(parts, 0, 0, 0);
}

function resolvePiecesForViewer(piecesList, containerDims, colorsByRole, shelfQuantities, dimOverrides, pieceColorOverrides) {
  // canto 45°: corte do canto por módulo (ver Pricing.applyCanto45Corte)
  if (Pricing.applyVeioFrentes) piecesList = Pricing.applyVeioFrentes(piecesList, dimOverrides); // veio das frentes (15/11)
  if (Pricing.applyCabide) piecesList = Pricing.applyCabide(piecesList, dimOverrides); // acabamento do cabide (12/12)
  if (Pricing.applyCanto45Corte) piecesList = Pricing.applyCanto45Corte(piecesList, dimOverrides);
  // canto 90°: profundidade de cada asa por módulo (ver Pricing.applyCanto90Asas)
  if (Pricing.applyCanto90Asas) piecesList = Pricing.applyCanto90Asas(piecesList, dimOverrides);
  if (Pricing.applyPush) piecesList = Pricing.applyPush(piecesList, dimOverrides, containerDims); // push (02/01/2027)
  const { bodyDims } = Pricing.resolveBodyDims(piecesList, containerDims);
  // E — ESPESSURA DA CHAPA (2026-09-24, plywood 18mm). Ver Pricing.
  // thicknessForPiece. Espessura do casco deste nível = fallback pra peça
  // sem cor. Precisa ser a MESMA conta de Pricing.calculateAssembly, senão
  // preço e desenho/plano/furação divergem na medida.
  const cascoE = Pricing.cascoThicknessMm(piecesList, colorsByRole, pieceColorOverrides);
  // Wn/Hn/Dn das peças já resolvidas deste nível — MESMA regra de
  // Pricing.calculateAssembly (ver recordSiblingVars), senão preço e
  // desenho divergem numa torre de forno / pai com filhos empilhados.
  const sibVars = {};
  const parts = [];
  (piecesList || []).forEach((piece) => {
    const pieceContainerDims = piece.position_role === 'leg' ? containerDims : bodyDims;
    const quantityOverride = piece.quantity_configurable ? shelfQuantities[piece.id] : undefined;
    // Sub-configuração de medidas (migration 036) — mesma peça, mesmo id
    // (module_components.id) usado em Pricing.calculateAssembly, pra 3D e
    // preço nunca divergirem (ver comentário em calculatePiece/pricing.js).
    const dimOverride = piece.client_dimension_configurable && dimOverrides ? dimOverrides[piece.id] : undefined;
    // Cor própria desta instância (migration 046) — resolvida ANTES das
    // medidas desde 24/09, porque a espessura (E) da fórmula vem da cor.
    // Se pieceColorOverrides tiver uma entrada pra este piece.id, ela
    // substitui só os papéis que tem, mantendo os demais herdados do pai; o
    // resultado (não o colorsByRole original) desce pra child_pieces mais
    // abaixo, pra um módulo aninhado ainda mais fundo com override PRÓPRIO
    // continuar vencendo sobre este.
    const effectiveColorsByRole = Pricing.effectiveColorsForPiece(piece, colorsByRole, pieceColorOverrides);
    // Peça-módulo (gaveta, prateleira-módulo, casco aninhado): E = espessura
    // do CASCO deste nível, não da cor dela — a fórmula dela fala do vão em
    // que ela cabe. Mesma regra de Pricing.calculateModulePiece (24/09).
    const pieceE = piece.is_module
      ? (cascoE || Pricing.DEFAULT_THICKNESS_MM || 19.5)
      : Pricing.thicknessForPiece(piece, effectiveColorsByRole, cascoE);
    const dims = Pricing.calculatePiece(piece, pieceContainerDims, quantityOverride, dimOverride, Object.assign({}, sibVars, { E: pieceE }));

    // Visibilidade condicional (migration 031) — mesma checagem do preço
    // (Pricing.calculateAssembly), pra 3D e preço nunca divergirem: sem isso
    // aqui, uma peça escondida do preço continuaria aparecendo no desenho.
    if (!Pricing.isPieceVisible(piece, pieceContainerDims)) return;

    // Peça-módulo com dimensão TRAVADA (locked_*_presets) que não cabe nem
    // no MENOR valor cadastrado nessa dimensão: essa peça NÃO EXISTE nessa
    // configuração (mesma regra de Pricing.calculateModulePiece, pra preço e
    // 3D nunca divergirem) — some do desenho em vez de aparecer menor do que
    // qualquer configuração real dela permite.
    if (Pricing.isBelowMinLockedPreset(piece.locked_width_presets, dims.width_mm)
      || Pricing.isBelowMinLockedPreset(piece.locked_height_presets, dims.height_mm)
      || Pricing.isBelowMinLockedPreset(piece.locked_depth_presets, dims.depth_mm)) {
      return;
    }

    const color = effectiveColorsByRole && effectiveColorsByRole[piece.color_role_id];
    const roundedQty = Math.round(dims.quantity);
    const qty = Math.max(isNaN(roundedQty) ? 1 : roundedQty, 0);

    // Profundidade FIXA (module_fixed_depths, generaliza o antigo
    // drawer_type_depths) tem prioridade sobre locked_depth_presets (sistema
    // mais antigo, específico de gaveta/corrediça — não muda nada em
    // módulos que já usam module_fixed_depths).
    let resolvedDepthMm = dims.depth_mm;
    if (piece.fixed_depths && piece.fixed_depths.length > 0) {
      resolvedDepthMm = Pricing.pickDrawerDepth(piece.fixed_depths, dims.depth_mm);
    } else if (piece.locked_depth_presets && piece.locked_depth_presets.length > 0) {
      resolvedDepthMm = Pricing.pickNearestPreset(piece.locked_depth_presets, dims.depth_mm);
    }
    // Largura/altura TRAVADAS no módulo FILHO (migration 028) — mesma ideia
    // acima, generalizada: o módulo usado como peça só existe nesses valores.
    let resolvedWidthMm = dims.width_mm;
    if (piece.locked_width_presets && piece.locked_width_presets.length > 0) {
      resolvedWidthMm = Pricing.pickNearestPreset(piece.locked_width_presets, dims.width_mm);
    }
    let resolvedHeightMm = dims.height_mm;
    if (piece.locked_height_presets && piece.locked_height_presets.length > 0) {
      resolvedHeightMm = Pricing.pickNearestPreset(piece.locked_height_presets, dims.height_mm);
    }

    // LIMITE PRÓPRIO do módulo filho (sempre ativo, mesma trava de
    // Pricing.calculateModulePiece — ver comentário lá) — pedido do
    // usuário: "quando um modulo e inserido em outro, ele respeite os
    // limites de tamanho do modulo filho". Peça-folha nunca tem
    // own_*_min/max_mm setado (undefined), então isto não afeta ela.
    // Só o TETO (max), nunca o piso (min) — 2026-10-09, ver o mesmo ponto
    // em Pricing.calculateModulePiece: o mínimo próprio inflava a Shelf
    // aninhada de 193 pra 200 num Wall Cabinet de 229 (prateleira entrando
    // 7 mm na lateral).
    resolvedWidthMm = Pricing.clampToOwnRange(resolvedWidthMm, null, piece.own_width_max_mm);
    resolvedHeightMm = Pricing.clampToOwnRange(resolvedHeightMm, null, piece.own_height_max_mm);
    resolvedDepthMm = Pricing.clampToOwnRange(resolvedDepthMm, null, piece.own_depth_max_mm);

    // TRAVA DE SEGURANÇA: uma peça (folha ou módulo aninhado) nunca pode
    // ficar maior que o espaço disponível no container que a recebe
    // (locked_*_presets pode arredondar pro valor mais PRÓXIMO, não
    // necessariamente o que CABE). Clampa sempre, nos 3 eixos — EXCETO pra
    // position_role='free' (ver client.js pro histórico completo).
    //
    // REVERTIDO (2026-07-07): tentei liberar isso só pra peça-folha (is_module)
    // — quebrou o desenho 3D em cascata, porque is_module não diz nada sobre
    // COMO a peça se posiciona.
    // CORRIGIDO (2026-07-09): condição certa é position_role==='free', que já
    // ignora vão-interno/empilhamento automático em placePieceInBox — só
    // faltava a MEDIDA também não ser clampada aqui.
    // _semTrava (25/10): peça esticada DE PROPÓSITO pra fora do módulo — o
    // rodapé que vai até o blind corner (piece_adjustments.sem_trava). Sem
    // isto a trava cortava de volta pra largura do módulo e o rodapé não
    // esticava no 3D (no preço já esticava).
    if (piece.position_role !== 'free' && !piece._semTrava) {
      resolvedWidthMm = Math.min(resolvedWidthMm, pieceContainerDims.W + Pricing.sobraDoTampoMm(piece));
      resolvedHeightMm = Math.min(resolvedHeightMm, pieceContainerDims.H);
      resolvedDepthMm = Math.min(resolvedDepthMm, pieceContainerDims.D);
    }
    Pricing.recordSiblingVars(sibVars, piece, resolvedWidthMm, resolvedHeightMm, resolvedDepthMm);

    // Deslocamento é uma fórmula — avaliada contra o MESMO container que a
    // peça usa pras próprias dimensões, MAIS as próprias dimensões
    // RESOLVIDAS (já travadas/clampadas acima) desta peça, disponíveis em
    // minúsculo (w/h/d) — mesma convenção já usada em area_m2_formula/
    // edge_band_linear_m_formula (Pricing.calculatePiece). Isso permite
    // fórmulas como "D-d" (Posição Z), que encostam a peça na FRENTE do vão
    // (D = profundidade do container, d = profundidade da PRÓPRIA peça) —
    // funciona pra QUALQUER container, ao contrário de um valor fixo tipo
    // "20" (calibrado só pra um módulo pai específico).
    let childParts = null;
    if (piece.is_module && piece.child_pieces && piece.child_pieces.length) {
      const childContainerDims = { W: resolvedWidthMm, H: resolvedHeightMm, D: resolvedDepthMm };
      childParts = resolvePiecesForViewer(piece.child_pieces, childContainerDims, effectiveColorsByRole, shelfQuantities, dimOverrides, pieceColorOverrides);
    }

    // N/COUNT (pedido do usuário 2026-07-15, ESPELHA admin.js/client.js):
    // quando esta peça se repete (qty>1 — ex: várias prateleiras 'free' com
    // "cliente escolhe a quantidade"), o deslocamento agora é avaliado
    // DENTRO do loop, uma vez por cópia — cada cópia ganha N (seu número,
    // 1..qty) e COUNT (qty total) na fórmula, além de W/H/D/w/h/d de sempre.
    // Antes offset_x/y/z_mm era calculado uma vez só e repetido em toda
    // cópia — por isso N cópias de 'free' nasciam empilhadas na mesma
    // posição. Com qty=1 (caso mais comum), N=1/COUNT=1 sempre — fórmulas
    // antigas sem N/COUNT continuam se comportando exatamente como antes.
    for (let i = 0; i < qty; i++) {
      const offsetVars = {
        ...sibVars,
        W: pieceContainerDims.W, H: pieceContainerDims.H, D: pieceContainerDims.D,
        w: resolvedWidthMm, h: resolvedHeightMm, d: resolvedDepthMm,
        N: i + 1, COUNT: qty,
        // E (24/09): offset com espessura embutida ('W-E' da lateral
        // direita, 'D-E' de porta) segue a chapa desta peça, igual L/A/P.
        E: pieceE
      };
      let offset_x_mm = 0, offset_y_mm = 0, offset_z_mm = 0;
      try { offset_x_mm = Pricing.evalFormula(piece.offset_x_formula, offsetVars); } catch (e) { /* ignora, usa 0 */ }
      try { offset_y_mm = Pricing.evalFormula(piece.offset_y_formula, offsetVars); } catch (e) { /* ignora, usa 0 */ }
      try { offset_z_mm = Pricing.evalFormula(piece.offset_z_formula, offsetVars); } catch (e) { /* ignora, usa 0 */ }

      // GAVETA (PEÇA DO CONSTRUTOR) COM PROFUNDIDADE FIXA (2026-08-18, Matt:
      // "a gaveta subiu e ficou no fundo... posicionamento da profundidade
      // pra jogar pra alinhar pela frente" — regressão do fix anterior de
      // 20->2mm em LayoutEngine.emitContent).
      //
      // LayoutEngine.toPieceRows (js/layout-engine.js) escreve
      // offset_z_formula como NÚMERO LITERAL ('864', não uma fórmula) —
      // "a geometria calculada [na árvore] é a palavra final, sem depender
      // de W/H/D do módulo pai" (comentário lá). Esse literal já nasce
      // calculado pra deixar a peça alinhada 2mm pra dentro da FRENTE do
      // vão, assumindo que a profundidade da peça É a `prof` que
      // emitContent calculou.
      //
      // Só que module_fixed_depths (acima, `resolvedDepthMm`) pode trocar
      // essa profundidade pela corrediça cadastrada mais próxima — um
      // número BEM diferente de `prof` — DEPOIS que o literal do Z já foi
      // escrito. O literal não é fórmula, não sabe se ajustar: a peça
      // continua "grudada" no Z antigo (calibrado pra profundidade grande)
      // com uma caixa bem mais rasa (ou mais funda) por baixo — sobra vão
      // na frente (gaveta "cai pro fundo") ou, se a profundidade escolhida
      // for maior que o vão real, a caixa nova estoura a frente do casco.
      //
      // Corrige deslocando o Z exatamente pela diferença entre a
      // profundidade PEDIDA (dims.depth_mm, o literal de toPieceRows) e a
      // profundidade que realmente coube (resolvedDepthMm) — preserva a
      // FRENTE (offset_z_mm + profundidade = constante), que é o que
      // toPieceRows sempre quis. Só peças do CONSTRUTOR (_layoutNodeId
      // presente — marcado só por toPieceRows, nunca em module_components
      // do cadastro manual, cujo offset_z_formula pode ser uma fórmula de
      // verdade tipo "D-d" que já se autoajusta e não deve ser tocada de novo).
      if (piece._layoutNodeId != null && resolvedDepthMm !== dims.depth_mm) {
        offset_z_mm += (dims.depth_mm - resolvedDepthMm);
      }

      parts.push({
        // Nome pra exibir no balão de duplo-clique (viewer3d.js/portal.js):
        // peça-folha usa a referência do catálogo (piece.reference,
        // espalhado via loadRecursivePiecesForModule); peça-módulo aninhada
        // usa o nome do módulo filho (module_name). Nunca inclui preço.
        // Campos que só a cópia do ERP carregava — vieram junto na unificação
        // (2026-08-15). São os que a FURAÇÃO e o custo por processo usam:
        // component_id acha a furação do componente, `fura` diz se a peça leva
        // furo, `veio` e lado_min/max valem pra chapa genérica (migration 090).
        // No portal eram simplesmente ausentes — inofensivo lá, indispensável
        // no ERP; juntar evita que a próxima coluna suma numa das pontas.
        component_id: piece.component_id || null,
        // color_role_id (2026-08-20): faltava no `part` — só existia na
        // `piece` de origem. Modal "Peças do móvel" (portal-06c) precisa
        // dele pra saber que papel de cor cada linha usa, e assim montar o
        // seletor de cor por peça (slot.colorOptionsByRole[role_id]).
        color_role_id: piece.color_role_id || null,
        // PROGRAMA DE FURAÇÃO (migration 105) — precisa estar AQUI, no `part`,
        // e não só na `piece`: o drilling.js recebe o part, e é ele que
        // decide de onde vêm os furos (furosDaPeca). Carregar do banco e
        // esquecer de propagar aqui foi por que o módulo continuou "sem furo
        // gerado" mesmo com programa escolhido e 94 furos no catálogo — o
        // dado existia e morria nesta fronteira.
        drilling_pattern_id: piece.drilling_pattern_id || null,
        grain_dir: piece.grain_dir || null,
        piece_id: piece.id || null,
        origin: piece.origin || 'fabricacao',
        drill_shelf_support: !!piece.drill_shelf_support,
        // Prateleira regulável (migration 204): sem furo próprio + furação em
        // linha na lateral do vão (drilling.js collectAdjustableShelfLineHoles).
        prateleira_regulavel: !!piece.prateleira_regulavel,
        prateleira_vidro: !!piece.prateleira_vidro, // migration 387 (suportes cromados no 3D/.ban)
        vidro_folga_mm: piece.vidro_folga_mm || null,
        linha_furos: piece.linha_furos || null, // grade de furos do VÃO (layout-engine gradeFurosVao)
        veio: piece.veio || 'livre',
        veio_forcado: piece.veio_forcado || null,
        fura: piece.fura !== false,
        lado_min_mm: piece.lado_min_mm || null,
        lado_max_mm: piece.lado_max_mm || null,
        reference: piece.reference || piece.module_name || null,
        position_role: piece.position_role,
        shape_type: piece.shape_type, // migration 062 — desenho 3D (caixa/cabide tubular oval)
        rod_finish: piece.rod_finish || null, // cabide: 'chrome' | 'gold' | null = preto (12/12, Pricing.applyCabide)
        model_path: piece.model_path || null, // decor_glb (28/11): arquivo .glb do modelo pronto
        chanfro_corte_mm: piece.chanfro_corte_mm || null, // canto 45°: perna do corte (null = 304)
        tilt_angle_deg: piece.tilt_angle_deg || 0, // migration 065 — inclinação (só 'shelf')
        rotation_y_deg: piece.rotation_y_deg || 0, // migration 067 — giro de canto (só 'free')
        // Recortes em L (migration 094) — entalhes do toe/gola na lateral,
        // ver viewer3d.js buildPanelGeometry. [] = peça inteira.
        recortes: resolveRecortesMeio(piece.recortes || [], {
          H: resolvedHeightMm, W: resolvedWidthMm, D: resolvedDepthMm, E: pieceE
        }),
        abre_recorte: !!piece.abre_recorte,
        // Junção com o módulo vizinho (migration 137) — antes não passava do
        // `piece` pro `part`, então o 3D sempre via o padrão (sim, 2700mm).
        auto_join_adjacent: piece.auto_join_adjacent !== false,
        auto_join_explicit: !!piece.auto_join_explicit,
        join_max_length_mm: piece.join_max_length_mm != null ? Number(piece.join_max_length_mm) : 2700,
        // LED embutido (2026-09-30, ver applyLedConfigsDeep) — rasgo no .ban e
        // desenho no 3D/foto. Sem esta linha o dado morreria aqui, como já
        // aconteceu com drilling_pattern_id e slide_distance_mm.
        led: piece.led || null,
        // Puxador (2026-11-13, ver applyHandleConfigDeep) — 3D, foto e marcação no .ban.
        handle: piece.handle || null,
        // Abertura por toque (Pricing.applyPush): furos, rebaixo da lateral e Tip-On no drilling.js
        push_slide: piece.push_slide || null, push_tip: piece.push_tip || null, push_avanco_mm: Number(piece.push_avanco_mm) || 0,
        push_rebaixo: piece.push_rebaixo || null, push_gancho: !!piece.push_gancho,
        width_mm: resolvedWidthMm,
        height_mm: resolvedHeightMm,
        depth_mm: resolvedDepthMm,
        color,
        offset_x_mm, offset_y_mm, offset_z_mm,
        hinge_side: piece.hinge_side,
        // nome de catálogo: componente, ou o MÓDULO filho (porta-módulo
        // "Porta Flat · Canto 90° (dobradiça 165°)" usada como "Porta A")
        component_reference: piece.component_reference || (piece.is_module ? piece.module_name : null) || null,
        is_module: !!piece.is_module,
        opening_type: piece.opening_type,
        slides_per_unit: piece.slides_per_unit,
        // Distância de abertura da FRENTE de gaveta agregada (2026-08-20,
        // ver comentário grande em layout-engine.js emitContent/toPieceRows)
        // — sem propagar aqui, viewer3d.js placePieceInBox (role 'free')
        // cai no fallback genérico baseado na PRÓPRIA profundidade da
        // frente (~19.5mm), que quase não anda; o caixote (com d de
        // verdade, cadastro normal) andava até 400mm — resultado era a
        // frente "travada" enquanto a gaveta saía sozinha (Matt, 2026-08-21:
        // "as frentes não estão abrindo com as gavetas"). Esta linha faltava
        // no whitelist de campos copiados de `piece` pra `part` — o resto do
        // pipeline (emitContent -> toPieceRows -> slot.layoutPieces) já
        // carregava o valor certo, só morria aqui.
        slide_distance_mm: piece.slide_distance_mm != null ? Number(piece.slide_distance_mm) : null,
        // Gaveta interna sem porta (2026-10-04, layout-engine.js
        // emitGavetaInterna): caixote 25mm mais fundo que o normal — o
        // drilling.js desloca o furo da corrediça na lateral por isto.
        slide_recuo_extra_mm: Number(piece.slide_recuo_extra_mm) || 0,
        positioning: piece.positioning,
        // Fita de borda (migration 088) — o 3D usa junto com positioning
        // pra decidir qual face leva fita e qual mostra o miolo da chapa
        // (js/viewer3d.js makeBoxMaterials). null = componente ainda na
        // fórmula antiga: desenha como sempre, material único.
        edge_banding: piece.edge_banding == null ? null : Number(piece.edge_banding),
        countertop: !!piece.countertop,   // Melamine Countertop (388): melamina na frente e nas pontas
        child_pieces: childParts,
        // Rastro da árvore do Construtor (ver comentário grande logo
        // abaixo, "sincroniza a frente com a profundidade REAL do
        // caixote") — só peça vinda de LayoutEngine.toPieceRows carrega
        // isto (marcado lá, nunca em module_components do cadastro manual).
        _layoutNodeId: piece._layoutNodeId,
        _layoutKind: piece._layoutKind,
        recorte_casco: piece.recorte_casco || null,
        _soRecorte: !!piece._soRecorte
      });
    }
  });
  aplicarRecorteCascoNasLaterais(parts);
  // peça marcada "só o recorte" (ver applyPieceAdjustmentsDeep) já abriu o C:
  // sai daqui — não desenha, não fura, não vai pro plano de corte
  for (let i = parts.length - 1; i >= 0; i--) { if (parts[i] && parts[i]._soRecorte) parts.splice(i, 1); }

  // SINCRONIZA a distância de abertura da FRENTE de gaveta com a
  // profundidade REAL do caixote — 2ª causa do mesmo bug (Matt, 2026-08-21:
  // "as frente nao estao abrindo suficiente e a gaveta esta passando pela
  // frentes"). A causa 1 (slide_distance_mm morrendo aqui dentro, linha
  // ~498 acima) já tinha sido corrigida, mas o VALOR que `slide_distance_mm`
  // carrega vem de `layout-engine.js:emitContent`, calculado a partir da
  // profundidade LITERAL do vão (`prof`, no MOMENTO em que a árvore foi
  // resolvida) — só que essa profundidade pode mudar DEPOIS, bem aqui em
  // cima (`resolvedDepthMm`, linhas ~324-329): gaveta com corrediça
  // cadastrada (`piece.fixed_depths`/`module_fixed_depths`) troca a
  // profundidade PEDIDA pela profundidade REAL da corrediça mais próxima
  // (ex: pediu 480mm, só existe corrediça de 450mm ou 500mm) — o caixote
  // (`kind:'content'`) já sabe disso (é ele quem tem `fixed_depths`, `dims`
  // acima já usa `resolvedDepthMm`), mas a FRENTE (`kind:'front'`, peça
  // IRMÃ, sem `fixed_depths` nenhum — ela não é gaveta, só cobre o vão da
  // gaveta) continuava com o `slide_distance_mm` calculado em cima da
  // profundidade ANTIGA, pré-corrediça. Caixote e frente divergiam — a
  // frente abria menos (ou mais) do que o caixote atrás dela, e o caixote
  // acabava passando por dentro da frente quando abria mais.
  //
  // Fix: depois que TODAS as peças deste nível já foram resolvidas (e
  // `resolvedDepthMm` de cada uma já é definitivo), agrupa por
  // `_layoutNodeId` (caixote e frente da MESMA gaveta sempre compartilham
  // o mesmo `node.id` — `push()` em layout-engine.js grava
  // `p.nodeId = node.id` em toda peça gerada pelo mesmo vão, gaveteiro de
  // 2+ incluído) e força a frente a usar a MESMA fórmula de distância que
  // viewer3d.js já usa pro caixote (`Math.min(d * 0.7, 0.4)`, aqui em mm:
  // `Math.min(depth_mm * 0.7, 400)`), mas com o `depth_mm` FINAL do
  // caixote — não o literal antigo. Zero efeito em peça sem `_layoutNodeId`
  // (module_components de cadastro manual, nunca teve esse bug) nem em
  // gaveta sem corrediça de profundidade fixa (`resolvedDepthMm ===
  // dims.depth_mm` pro caixote, então o valor já bate igual antes).
  const porNodeId = {};
  parts.forEach((p) => {
    if (p._layoutNodeId == null) return;
    (porNodeId[p._layoutNodeId] = porNodeId[p._layoutNodeId] || []).push(p);
  });
  Object.keys(porNodeId).forEach((nodeId) => {
    const grupo = porNodeId[nodeId];
    const caixote = grupo.find((p) => p._layoutKind === 'content');
    if (!caixote) return;
    grupo.forEach((p) => {
      if (p !== caixote && p._layoutKind === 'front' && p.opening_type === 'slide_out') {
        p.slide_distance_mm = Math.min(caixote.depth_mm * 0.7, 400);
      }
    });
  });

  return parts;
}

async function fetchModuleFixedDepths(moduleId) {
  const { data, error } = await supabaseClient.from('module_fixed_depths').select('depth_mm').eq('module_id', moduleId);
  if (error) { console.error(error); return []; }
  return (data || []).map((r) => Number(r.depth_mm));
}

async function fetchModuleLockedDimensionPresets(moduleId) {
  const [moduleRes, presetsRes] = await Promise.all([
    supabaseClient.from('modules').select('name, width_locked, height_locked, depth_locked, is_decoration, width_min_mm, width_max_mm, height_min_mm, height_max_mm, depth_min_mm, depth_max_mm').eq('id', moduleId).single(),
    supabaseClient.from('module_dimension_presets').select('dimension, value_mm, label, sort_order').eq('module_id', moduleId).order('sort_order')
  ]);
  const mod = moduleRes.data || {};
  const byDim = { width: [], height: [], depth: [] };
  // Versão com rótulo (label do admin, ex: '55"', 'Queen') — usada pelo
  // dropdown de tamanho ao lado do opcional (ver renderOptionalComponents).
  const byDimLabeled = { width: [], height: [], depth: [] };
  (presetsRes.data || []).forEach((row) => {
    if (!byDim[row.dimension]) return;
    byDim[row.dimension].push(Number(row.value_mm));
    byDimLabeled[row.dimension].push({ value_mm: Number(row.value_mm), label: row.label || null });
  });
  return {
    // Nome do módulo — reaproveitado aqui (já busca a linha de `modules`)
    // pra dar nome à peça aninhada nos parts do 3D (ver
    // loadRecursivePiecesForModule abaixo e o duplo-clique em viewer3d.js).
    name: mod.name || null,
    is_decoration: !!mod.is_decoration,
    width: mod.width_locked ? byDim.width : [],
    height: mod.height_locked ? byDim.height : [],
    depth: mod.depth_locked ? byDim.depth : [],
    widthLabeled: mod.width_locked ? byDimLabeled.width : [],
    heightLabeled: mod.height_locked ? byDimLabeled.height : [],
    depthLabeled: mod.depth_locked ? byDimLabeled.depth : [],
    // Limite PRÓPRIO do módulo (sempre existe, migration original de
    // modules.width_min_mm/max_mm etc) — até agora só era buscado/respeitado
    // quando o admin ligava "cliente pode configurar as medidas desta peça"
    // (client_dimension_configurable, migration 036). Pedido do usuário:
    // "quando um modulo e inserido em outro, ele respeite os limites de
    // tamanho do modulo filho" — regra fundamental, sempre ativa, não
    // opt-in. Ver clamp em resolvePiecesForViewer/pricing.js.
    ownWidthMinMm: mod.width_min_mm,
    ownWidthMaxMm: mod.width_max_mm,
    ownHeightMinMm: mod.height_min_mm,
    ownHeightMaxMm: mod.height_max_mm,
    ownDepthMinMm: mod.depth_min_mm,
    ownDepthMaxMm: mod.depth_max_mm
  };
}

async function fetchModuleOwnHingeAndSlideModels(moduleId) {
  const [hingeRes, slideRes, purchasedSlideRes] = await Promise.all([
    supabaseClient.from('module_hinge_models').select('hinge_model_id, hinge_models(*)').eq('module_id', moduleId),
    supabaseClient.from('module_slide_models').select('slide_model_id, slide_models(*)').eq('module_id', moduleId),
    // Migration 128 — a corrediça de verdade mora em Itens Comprados
    // (purchased_items, kind='corredica'), não em slide_models. Matt,
    // 2026-08-19: "estao cadastradas certinhas" nos comprados; duplicar em
    // slide_models só pra ganhar rail_length_mm era retrabalho.
    // module_purchased_slides vincula o item comprado ao módulo-gaveta,
    // mesmo papel que module_slide_models sempre teve.
    supabaseClient.from('module_purchased_slides').select('purchased_item_id, purchased_items(*)').eq('module_id', moduleId)
  ]);
  const hinge = (hingeRes.data || []).map((r) => r.hinge_models).find((h) => h && h.active) || null;
  // TODOS os modelos de corrediça ativos vinculados (migration 127, não só
  // "o primeiro ativo") — Matt pode vincular vários com comprimento de
  // trilho (rail_length_mm) diferente no mesmo módulo-gaveta, e
  // Pricing.pickSlideModelByDepth escolhe o certo pela profundidade real da
  // peça. `slide` (singular) continua igual — quem usava só ele (furação,
  // 3D) não muda nada.
  const slideList = (slideRes.data || []).map((r) => r.slide_models).filter((s) => s && s.active);
  // Itens comprados (kind=corredica) convertidos pro MESMO formato que
  // slide_models sempre teve aqui — {id, price_per_unit, rail_length_mm,
  // active}. purchase_price é custo de compra, sem margem, exatamente como
  // slide_models.price_per_unit sempre foi tratado neste caminho (a margem
  // do módulo entra uma vez só, no topo, em Pricing.calculateModulePrice) —
  // ver cabeçalho da migration 128.
  const purchasedSlideList = (purchasedSlideRes.data || [])
    .map((r) => r.purchased_items)
    .filter((it) => it && it.active && it.kind === 'corredica')
    .map((it) => ({
      id: it.id,
      name: it.name,
      // PREÇO É DO PAR (2026-10-15, Matt, $ Fábrica mostrando "5 pairs ·
      // $150" com o par a $15 no ERP: "pelo ERP cada par está a metade do
      // preço (já o par)"). O item comprado da corrediça é cadastrado pelo
      // PAR, mas todo o motor (calculateModulePiece/calculateLeafPiece/
      // gaveta solta) faz price_per_unit × slides_per_unit (= 2 trilhos por
      // gaveta) — herança de slide_models, onde o preço era por trilho.
      // Resultado: cada gaveta pagava 2 pares. Aqui o item vira preço POR
      // TRILHO (par ÷ 2), e os × 2 de sempre dão exatamente 1 par por gaveta.
      // slide_models (tabela antiga) continua por trilho, sem mudança.
      price_per_unit: (Number(it.purchase_price) || 0) / 2,
      purchase_price_par: Number(it.purchase_price) || 0,
      rail_length_mm: it.rail_length_mm,
      active: true
    }));
  // União, não substituição: quem ainda tem corrediça vinculada via
  // slide_models (127) continua funcionando igual; itens comprados (128) só
  // somam à lista que Pricing.pickSlideModelByDepth escolhe.
  const combinedSlideList = slideList.concat(purchasedSlideList);
  const slide = combinedSlideList[0] || null;
  return { hinge, slide, slides: combinedSlideList };
}

function collectUsedColorRoleIds(piecesList) {
  const ids = new Set();
  (piecesList || []).forEach((p) => {
    if (p.color_role_id) ids.add(p.color_role_id);
    if (p.is_module && p.child_pieces) {
      collectUsedColorRoleIds(p.child_pieces).forEach((id) => ids.add(id));
    }
  });
  return ids;
}

// ==========================================================================
// MODELO DE PORTA (migration 188, 2026-10-02) — troca as portas de abrir giro
// do Construtor pela engenharia de um modelo (ex.: Glass Aluminium = perfil
// de alumínio + vidro). Aqui (e não em portal-07) porque o ERP precisa da
// MESMA resolução pra refazer a furação a partir da geometria congelada no
// pedido (order_items.layout): a peça trocada carrega um accKey sintético
// 'dm:<child_module_id>:<accKey original>', e qualquer catálogo de agregados
// (portal ou ERP) ganha a entrada correspondente por estas funções — sem a
// entrada, LayoutEngine.toPieceRows simplesmente não gera a peça.
// Flat (padrão) = nenhuma troca; nada disto roda.
// ==========================================================================
const DOOR_MODEL_KEY_PREFIX = 'dm:';
const doorModelExtrasCache = {};      // { [child_module_id]: extras }
// Nome do MODELO (door_models.name) por engenharia — publicado pelo portal ao
// carregar os modelos (portal-07 ensureProjectDoorModels). Vai pro breakdown
// (pricing.js door_model) e o pedido/etiqueta mostram "Modelo de porta".
const doorModelNameByChild = {};
const doorModelExtrasLoading = {};    // { [child_module_id]: Promise }

function doorModelKey(childModuleId, accKey) {
  return DOOR_MODEL_KEY_PREFIX + childModuleId + ':' + accKey;
}
function parseDoorModelKey(key) {
  if (typeof key !== 'string' || key.indexOf(DOOR_MODEL_KEY_PREFIX) !== 0) return null;
  const resto = key.slice(DOOR_MODEL_KEY_PREFIX.length);
  const i = resto.indexOf(':');
  if (i < 0) return null;
  return { childModuleId: resto.slice(0, i), accKey: resto.slice(i + 1) };
}

// Peças (do módulo de engenharia) + cores permitidas por papel (module_colors
// do módulo de engenharia — é de lá que saem as opções "Perfil alumínio" e
// "Vidro" no painel). Cacheado por módulo.
async function loadDoorModelExtras(childModuleId) {
  if (!childModuleId) return null;
  if (doorModelExtrasCache[childModuleId]) return doorModelExtrasCache[childModuleId];
  if (doorModelExtrasLoading[childModuleId]) return doorModelExtrasLoading[childModuleId];
  doorModelExtrasLoading[childModuleId] = (async () => {
    const [fixedDepths, childPieces, lockedPresets, ownHingeSlide, cores] = await Promise.all([
      fetchModuleFixedDepths(childModuleId),
      loadRecursivePiecesForModule(childModuleId),
      fetchModuleLockedDimensionPresets(childModuleId),
      fetchModuleOwnHingeAndSlideModels(childModuleId),
      supabaseClient.from('module_colors').select('color_role_id, colors(*)').eq('module_id', childModuleId)
    ]);
    const colorOptionsByRole = {};
    ((cores && cores.data) || []).forEach((r) => {
      if (!r.colors || r.colors.active === false) return;
      if (/^\s*especial\b/i.test(String(r.colors.name || ''))) return; // cor Especial fora (05/12)
      (colorOptionsByRole[r.color_role_id] = colorOptionsByRole[r.color_role_id] || []).push(r.colors);
    });
    Object.keys(colorOptionsByRole).forEach((k) => {
      colorOptionsByRole[k].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || String(a.name).localeCompare(String(b.name)));
    });
    const extras = {
      module_meta: { name: lockedPresets.name },
      fixed_depths: fixedDepths,
      locked_presets: lockedPresets,
      own_hinge_slide: ownHingeSlide,
      child_pieces: childPieces || [],
      color_options_by_role: colorOptionsByRole
    };
    doorModelExtrasCache[childModuleId] = extras;
    delete doorModelExtrasLoading[childModuleId];
    return extras;
  })();
  return doorModelExtrasLoading[childModuleId];
}

// Entrada de catálogo pra um accKey sintético — a porta original (mesmo
// agregado: papel de cor, mecanismo, posição) com a engenharia do modelo no
// lugar do componente. null se a porta original ou a engenharia não estão
// carregadas.
function doorModelCatalogEntry(catalogo, key) {
  const k = parseDoorModelKey(key);
  if (!k || !catalogo) return null;
  const orig = catalogo[k.accKey];
  const ex = doorModelExtrasCache[k.childModuleId];
  if (!orig || !ex) return null;
  return Object.assign({}, orig, {
    componente: null,
    child_module_id: k.childModuleId,
    module_meta: Object.assign({}, ex.module_meta, { door_model_name: doorModelNameByChild[k.childModuleId] || null }),
    fixed_depths: ex.fixed_depths,
    locked_presets: ex.locked_presets,
    own_hinge_slide: ex.own_hinge_slide,
    child_pieces: ex.child_pieces
  });
}

// Catálogo (cópia rasa) com as entradas sintéticas que `pieces` usa. SÍNCRONA:
// só resolve engenharia já carregada (o portal chama dentro do recálculo de
// preço, que roda a cada arraste). Sem accKey sintético, devolve o próprio
// catálogo (zero custo, zero mudança).
function doorModelCatalogFor(catalogo, pieces) {
  const keys = (pieces || []).map((p) => p && p.accKey).filter((k) => parseDoorModelKey(k));
  if (!keys.length) return catalogo;
  const cat = Object.assign({}, catalogo || {});
  keys.forEach((k) => {
    if (cat[k]) return;
    const e = doorModelCatalogEntry(catalogo, k);
    if (e) cat[k] = e;
  });
  return cat;
}

// Versão ASSÍNCRONA (ERP: furação do lote / .ban por pedido) — carrega a
// engenharia que faltar antes de montar o catálogo.
async function ensureDoorModelCatalog(catalogo, pieces) {
  const ids = Array.from(new Set((pieces || []).map((p) => {
    const k = parseDoorModelKey(p && p.accKey);
    return k ? k.childModuleId : null;
  }).filter(Boolean)));
  if (!ids.length) return catalogo;
  await Promise.all(ids.map((id) => loadDoorModelExtras(id).catch((e) => { console.error('[modelo de porta]', e); return null; })));
  return doorModelCatalogFor(catalogo, pieces);
}

// ==========================================================================
// MODELO DE GAVETA (migration 203, 2026-10-15) — troca o CORPO (caixote) de
// toda gaveta por outro modelo, ex.: "Hardwood Dovetail" (caixote COMPRADO
// montado, peça única). Matt: "assim como funcionam as portas glass/shaker...
// usar mesma corrediça. só muda corpo... qualquer gaveta tanto do construtor
// como dos módulos prontos podem ter a opção de troca".
//
// Aqui (e não em portal-07) porque o ERP (.ban por pedido e por lote) refaz
// a furação do pedido e precisa da MESMA troca (order_items.drawer_model_id)
// — senão geraria .ban de lateral/fundo de gaveta que não vai ser cortada.
//
// Gaveta = peça-módulo que DESLIZA (opening_type 'slide_out' + corrediça) e
// não é frente, com caixote FABRICADO dentro (2+ peças de chapa — cesto
// aramado e lixeira, que são comprados, ficam de fora). A linha da gaveta
// (envelope) fica intacta: medida, posição, corrediça própria
// (own_slide_model/own_slide_models/slides_per_unit), profundidade fixa,
// id (peça removida/ajuste continuam valendo). Só `child_pieces` vira a
// engenharia do modelo (carregada pelo MESMO loadDoorModelExtras/cache dos
// modelos de porta — é só "módulo invisível + cores"), com id próprio por
// instância (2 gavetas iguais não colidem no preço/furação).
// Standard (padrão, sem engenharia) = nada roda, mesmo array de sempre.
// ==========================================================================
function drawerModelFabLeafCount(list) {
  let n = 0;
  (list || []).forEach((c) => {
    if (!c) return;
    if (c.is_module) { n += drawerModelFabLeafCount(c.child_pieces); return; }
    if ((c.origin || 'fabricacao') !== 'comprado') n += 1;
  });
  return n;
}

function isDrawerBodyRow(p) {
  return !!p && !!p.is_module && !p._drawerModelSwap
    && p.opening_type === 'slide_out' && Number(p.slides_per_unit) > 0
    && p.position_role !== 'front'
    && drawerModelFabLeafCount(p.child_pieces) >= 2;
}

// Tem alguma gaveta trocável na lista (recursivo)? — decide se o seletor
// "Modelo de gaveta" aparece no painel do módulo.
function piecesHaveDrawerBody(list) {
  return (list || []).some((p) => {
    if (!p) return false;
    if (isDrawerBodyRow(p) || p._drawerModelSwap) return true;
    return !!(p.is_module && Array.isArray(p.child_pieces) && piecesHaveDrawerBody(p.child_pieces));
  });
}

// Filho da gaveta que NÃO é caixote: frente (papel 'front' ou nome
// "Frente…/Front…", nunca contra-frente/sub-front), peça comprada (puxador)
// e sub-módulo aninhado (ex.: "Front Drawer" — o caixote é sempre chapa solta).
function isDrawerNonBodyChild(c) {
  if (!c) return false;
  if (c.is_module) return true;
  if (c.position_role === 'front') return true;
  if ((c.origin || 'fabricacao') === 'comprado') return true;
  const ref = String(c.reference || '');
  return /^\s*(frente|front)\b/i.test(ref) && !/(contra|sub|\(drawer\))/i.test(ref);
}

function reidDrawerModelChildPieces(list, prefix, modelName) {
  return (list || []).map((cp) => {
    const baseId = cp.id != null ? cp.id : cp.piece_id;
    const basePieceId = cp.piece_id != null ? cp.piece_id : cp.id;
    const clone = Object.assign({}, cp, {
      id: baseId != null ? prefix + ':' + baseId : cp.id,
      piece_id: basePieceId != null ? prefix + ':' + basePieceId : cp.piece_id,
      // vai pro breakdown (pricing.js calculateLeafPiece -> drawer_model) —
      // a etiqueta A5 do módulo (ERP) mostra o modelo a partir disto
      drawer_model_name: modelName || null
    });
    if (clone.is_module && clone.child_pieces && clone.child_pieces.length) {
      clone.child_pieces = reidDrawerModelChildPieces(clone.child_pieces, prefix, modelName);
    }
    return clone;
  });
}

/* LARGURA DO CAIXOTE DOVETAIL = VÃO INTERNO − 12 (Matt, 15/10: "preciso
   de 12mm menos do que o vão interno do móvel, aí já vem o corpo da
   gaveta"). O módulo de gaveta padrão não tem sempre a mesma folga:
     - catálogo (Drawer Soft Closet Externa): W − 2E − 12 → já é vão − 12;
     - Construtor (gaveta / gaveta interna sem porta): vão − 24 (12 de cada
       lado) → o caixote dovetail saía 12 mm estreito (LT-26-0016, MÓD 011:
       622 num vão de 646,8).
   O Construtor informa folga_corredica_mm (por lado); a engenharia do
   modelo (W, offset 0) é alargada pra sobrar 6 mm por lado. Layout salvo
   antes do campo: peça 'lay:' de gaveta que não é "com porta" = 12. */
const DOVETAIL_FOLGA_LADO_MM = 6;
function folgaCorredicaDoRow(p) {
  if (p && p.folga_corredica_mm != null && Number(p.folga_corredica_mm) > 0) return Number(p.folga_corredica_mm);
  if (p && String(p.id || '').indexOf('lay:') === 0 && !/com porta/i.test(String(p.reference || ''))) return 12;
  return null;
}
function alargaCaixoteDovetail(filhos, folgaLado) {
  const extra = folgaLado != null ? folgaLado - DOVETAIL_FOLGA_LADO_MM : 0;
  if (!(extra > 0)) return filhos;
  return filhos.map((c) => (c && !c.is_module) ? Object.assign({}, c, {
    width_formula: '(' + (c.width_formula || 'W') + ')+' + (2 * extra),
    offset_x_formula: '(' + (c.offset_x_formula || '0') + ')-' + extra
  }) : c);
}

function swapDrawerBodyRows(list, model, extras) {
  let mudou = false;
  const out = (list || []).map((p) => {
    if (!p) return p;
    if (isDrawerBodyRow(p)) {
      mudou = true;
      return Object.assign({}, p, {
        _drawerModelSwap: model.id,
        drawer_model_name: model.name || null,
        // frente/puxador que morem DENTRO do módulo da gaveta não são corpo:
        // ficam. Sai só o caixote fabricado (laterais, traseira, fundo,
        // contra-frente).
        child_pieces: (p.child_pieces || []).filter(isDrawerNonBodyChild)
          .concat(alargaCaixoteDovetail(reidDrawerModelChildPieces(extras.child_pieces || [], 'gm:' + p.id, model.name), folgaCorredicaDoRow(p)))
      });
    }
    if (p.is_module && Array.isArray(p.child_pieces)) {
      const filhos = swapDrawerBodyRows(p.child_pieces, model, extras);
      if (filhos !== p.child_pieces) { mudou = true; return Object.assign({}, p, { child_pieces: filhos }); }
    }
    return p;
  });
  return mudou ? out : list;
}

// model = linha de drawer_models; extras = doorModelExtrasCache[child_module_id].
// Sem modelo/engenharia = devolve o MESMO array. Cacheado por array (roda em
// todo desenho/preço; slot.pieces e slot.layoutPieces só são trocados inteiros).
const drawerModelSwapCache = new WeakMap();
function applyDrawerModelToPieces(pieces, model, extras) {
  if (!Array.isArray(pieces) || !model || !model.child_module_id || !extras) return pieces;
  const hit = drawerModelSwapCache.get(pieces);
  if (hit && hit.modelId === model.id && hit.extras === extras) return hit.out;
  const out = swapDrawerBodyRows(pieces, model, extras);
  drawerModelSwapCache.set(pieces, { modelId: model.id, extras, out });
  return out;
}

// ERP (.ban por pedido / por lote): resolve order_items.drawer_model_id ->
// linha do modelo + engenharia e aplica a troca. Sem modelo = mesmo array.
const drawerModelRowCache = {};
async function applyOrderItemDrawerModel(pieces, drawerModelId) {
  if (!drawerModelId || !Array.isArray(pieces)) return pieces;
  try {
    if (!drawerModelRowCache[drawerModelId]) {
      const { data, error } = await supabaseClient.from('drawer_models').select('*').eq('id', drawerModelId).maybeSingle();
      if (error) throw error;
      drawerModelRowCache[drawerModelId] = data || { id: drawerModelId, child_module_id: null };
    }
    const m = drawerModelRowCache[drawerModelId];
    if (!m.child_module_id) return pieces;
    const ex = await loadDoorModelExtras(m.child_module_id);
    return applyDrawerModelToPieces(pieces, m, ex);
  } catch (e) {
    console.error('[modelo de gaveta]', e);
    return pieces;
  }
}

// ==========================================================================
// PUXADORES (2026-11-13) — Matt: "na aba direita, assim como a escolha do
// modelo de gaveta, escolha do puxador e posição do puxador... marcação da
// furação na parte de trás da porta/frente, conforme a furação do puxador".
//
// CATÁLOGO = itens comprados com kind 'puxador' (ERP > Itens comprados). Cada
// item é UMA escolha, com a cor junto ("Knob oval — dourado"). attrs:
//   { tipo: 'knob'|'barra', furos: 1|2, entre_furos_mm, comprimento_mm,
//     largura_mm, altura_mm (quanto sai da porta), cor_hex }
//
// cfg (slot.handle resolvido no projeto, order_items.handle_config no pedido)
//   = { item_id, name, tipo, furos, entre_furos_mm, comprimento_mm,
//       largura_mm, altura_mm, cor_hex, door_pos, drawer_pos }
//
// Mesmo desenho do LED (applyLedConfigsDeep): aplicado UMA vez no ponto de
// junção, recursivo, nunca muta o original. Cada porta/frente de gaveta:
//   - ganha `handle` (posição + medidas) -> 3D, foto e marcação no .ban;
//   - ganha uma linha IRMÃ comprada "Puxador ..." (papel 'other' = sem
//     desenho, medida 0) -> preço, $ Fábrica e lista de compra, sem nenhum
//     deles saber que puxador existe.
// POSIÇÕES PADRÃO: tudo em HANDLE_POS, num lugar só.
// ==========================================================================
const HANDLE_POS = {
  // Matt, 13/11: "distância do primeiro furo a 30 e 30 das pontas, em cima e
  // embaixo" — a medida é do FURO (parafuso) até as duas bordas da porta.
  furo_borda_lateral_mm: 30,  // 1º furo até a borda lateral (lado oposto à dobradiça)
  furo_borda_ponta_mm: 30,    // 1º furo até a borda de cima / de baixo
  gaveta_min_alto_mm: 110,    // frente mais baixa que isto: sempre no centro
  marca_diametro_mm: 3,
  marca_profundidade_mm: 2,
  // PUXADOR DE BORDA (2026-11-15): a aba dele passa por cima da borda da
  // porta, então a porta encolhe isto do lado em que ele entra.
  borda_recuo_mm: 1,
  borda_furo_mm: 10,          // furo (atrás) até a borda onde o puxador entra
  // ROMA DEITADO (2026-12-05, Matt: "puxador Roma para porta abaixo de 1 metro
  // de altura sempre entrar horizontal"): porta mais baixa que isto, no
  // sentido automático, leva o Roma deitado (borda de cima).
  roma_deitado_ate_mm: 1000,
  // PORTA ALTA (2026-12-14, Matt: "puxador acima de 1 metro, deixa posição
  // dele pra baixo assim como nos aéreos"): no automático, porta cujo PÉ fica
  // a 900 mm do chão ou mais leva o puxador embaixo — ex.: porta de torre de
  // closet em cima do gaveteiro. Vale porta por porta (cfg.door_pos_auto).
  // 900 (14/12, 2ª rodada): com 1000 a porta em cima de 3 gavetas (pé ~950)
  // ficava de fora; 900 é o mesmo corte do aéreo (autoPorta, portal-07).
  porta_alta_baixo_mm: 900
};
// Pé da porta (mm do chão do módulo): offset_y numérico ou fórmula com o
// W/H/D do módulo. null = não dá pra saber (fica a posição do módulo).
function handlePortaPeMm(p, dims) {
  if (p && isFinite(Number(p.offset_y_mm)) && p.offset_y_mm != null && p.offset_y_formula == null) return Number(p.offset_y_mm);
  const f = p && p.offset_y_formula;
  if (f == null || String(f).trim() === '') return p && isFinite(Number(p.offset_y_mm)) && p.offset_y_mm != null ? Number(p.offset_y_mm) : null;
  const n = Number(f);
  if (isFinite(n)) return n;
  if (!dims || typeof Pricing === 'undefined' || !Pricing.evalFormula) return null;
  try { const v = Number(Pricing.evalFormula(f, { W: Number(dims.W) || 0, H: Number(dims.H) || 0, D: Number(dims.D) || 0 })); return isFinite(v) ? v : null; }
  catch (e) { return null; }
}
// Altura da porta (mm) pra regra do Roma: número direto ou fórmula com o
// W/H/D do módulo (cfg.dims, mandado pelo portal). Sem dado = 0 (não decide).
function handlePortaAlturaMm(p, dims) {
  const f = p && p.height_formula;
  const n = Number(f);
  if (f != null && String(f).trim() !== '' && isFinite(n)) return n;
  if (!dims || typeof Pricing === 'undefined' || !Pricing.evalFormula) return 0;
  try { return Number(Pricing.evalFormula(f, { W: Number(dims.W) || 0, H: Number(dims.H) || 0, D: Number(dims.D) || 0 })) || 0; }
  catch (e) { return 0; }
}

// PORTA DE VIDRO SEM MADEIRA não leva puxador que parafusa pela frente (Matt,
// 13/11) — é a porta de perfil de alumínio + vidro (nenhuma chapa fabricada).
// A Shaker Glass TEM moldura de madeira de 60 mm: leva puxador, no meio da
// moldura (14/11: "na porta shaker o puxador não fica no meio do frame").
function handleFrontIsGlass(p) {
  if (!p || !p.is_module || !(p.child_pieces || []).length) return false;
  let temChapa = false;
  (function anda(list) {
    (list || []).forEach((c) => {
      if (!c) return;
      if (c.is_module) anda(c.child_pieces);
      else if ((c.origin || 'fabricacao') !== 'comprado') temChapa = true;
    });
  })(p.child_pieces);
  return !temChapa;
}

// Largura do MONTANTE (moldura em pé) de uma porta de modelo — peça em pé na
// borda, com largura fixa em mm e altura que acompanha a porta. null = porta
// lisa. O puxador vai no MEIO dele.
function handleStileWidthMm(p) {
  if (!p || !p.is_module) return null;
  let achou = null;
  (function anda(list) {
    (list || []).forEach((c) => {
      if (!c || achou) return;
      if (c.is_module) { anda(c.child_pieces); return; }
      if ((c.origin || 'fabricacao') === 'comprado') return;
      const w = Number(c.width_formula);
      if (isFinite(w) && w >= 30 && w <= 150 && /h/i.test(String(c.height_formula || ''))) achou = w;
    });
  })(p.child_pieces);
  return achou;
}

function handleHingeSideOfRow(p) {
  if (!p) return null;
  if (['left', 'right', 'top', 'bottom'].includes(p.hinge_side)) return p.hinge_side;
  const m = /^hinge_(left|right|top|bottom)$/.exec(String(p.opening_type || ''));
  return m ? m[1] : null;
}

// Que tipo de frente é esta linha? 'door' | 'lift' | 'flap' | 'drawer' | null
// (painel fixo, frente falsa e qualquer peça que não é frente = null).
function handleFrontKind(p, insideDrawer) {
  if (!p || p._handleRow) return null;
  if ((p.origin || 'fabricacao') === 'comprado' && !p.is_module) return null;
  const ehFrente = p._layoutKind === 'front' || p.position_role === 'front';
  if (!ehFrente) return null;
  // Porta de vidro com perfil de alumínio: continua sendo frente, mas só aceita
  // o puxador de BORDA (Roma) — ver applyHandleConfigDeepInner (27/11).
  const hs = handleHingeSideOfRow(p);
  if (hs === 'left' || hs === 'right') return 'door';
  if (hs === 'top') return 'lift';
  if (hs === 'bottom') return 'flap';
  if (p.slide_distance_mm != null || p.opening_type === 'slide_out' || insideDrawer) return 'drawer';
  return null;
}

function piecesHaveHandleFront(list, insideDrawer) {
  return (list || []).some((p) => {
    if (!p) return false;
    if (handleFrontKind(p, insideDrawer)) return true;
    return !!(p.is_module && Array.isArray(p.child_pieces)
      && piecesHaveHandleFront(p.child_pieces, insideDrawer || p.opening_type === 'slide_out'));
  });
}

// Linha de purchased_items (kind 'puxador') -> modelo com números prontos.
function handleModelFromItem(it) {
  if (!it) return null;
  const a = it.attrs || {};
  const tipo = a.tipo === 'barra' ? 'barra' : 'knob';
  // PUXADOR DE BORDA (formato 'borda'): parafusado por TRÁS, pode ter 3 furos.
  const borda = a.formato === 'borda';
  const furos = borda ? Math.max(2, Math.round(Number(a.furos) || 2))
    : (Number(a.furos) === 2 || (tipo === 'barra' && a.furos == null) ? 2 : 1);
  return {
    item_id: it.id, name: it.name || '', code: it.code || null, tipo, furos,
    entre_furos_mm: furos >= 2 ? (Number(a.entre_furos_mm) || 160) : 0,
    furo_borda_mm: borda ? (Number(a.furo_borda_mm) || HANDLE_POS.borda_furo_mm) : null,
    comprimento_mm: Number(a.comprimento_mm) || (tipo === 'barra' ? 182 : 37.6),
    largura_mm: Number(a.largura_mm) || (tipo === 'barra' ? 11 : 18),
    altura_mm: Number(a.altura_mm) || 23,
    cor_hex: a.cor_hex || '#c9a45c',
    // PEARL (2026-11-15): knob REDONDO com tampo de outra cor (madrepérola)
    formato: ['redondo', 'aro', 'cilindro', 'tubo', 'borda', 'quadrado'].indexOf(a.formato) >= 0 ? a.formato : null, tampo_hex: a.tampo_hex || null,
    base_hex: a.base_hex || null, // ROVERO knob: anel de baixo em outra cor
    // foto real do cartão: attrs.foto_url, senão assets/handles/<código>.jpg
    foto_url: a.foto_url || (it.code ? 'assets/handles/' + it.code + '.jpg' : null)
  };
}

// A peça `pieceId` (id da linha ou piece_id) é uma frente que leva puxador?
// Devolve 'door' | 'drawer' | 'lift' | 'flap' | null. Desce nos módulos.
function handleFrontKindById(pieces, pieceId, insideDrawer) {
  let achou = null;
  (pieces || []).some((p) => {
    if (!p) return false;
    const kind = handleFrontKind(p, insideDrawer);
    if (kind) { if (p.id === pieceId || p.piece_id === pieceId) achou = kind; return !!achou; }
    if (p.is_module && Array.isArray(p.child_pieces)) achou = handleFrontKindById(p.child_pieces, pieceId, insideDrawer || p.opening_type === 'slide_out');
    return !!achou;
  });
  return achou;
}

// PUXADOR DE BORDA (2026-11-15, Matt: "esse não é pela frente, ele é fixado por
// trás e fica na borda da porta, pode ficar vertical ou horizontal. Quando ele
// é selecionado a porta deve diminuir 1mm no sentido que ele entra").
// Em que borda da frente ele entra: 'left' | 'right' | 'top' | 'bottom'.
//   porta      em pé (padrão) = borda do lado oposto à dobradiça
//              deitado        = borda de cima (posição "embaixo" = de baixo)
//   gaveta     deitado (padrão) = borda de cima; em pé = borda direita
//   basculante (abre pra cima)  = borda de baixo;  flap = borda de cima
function handleEdgeSide(kind, hinge, orient, pos) {
  const emPe = orient === 'vertical' ? true : orient === 'horizontal' ? false : kind === 'door';
  if (kind === 'door') {
    if (emPe) return hinge === 'left' ? 'right' : 'left';
    return String(pos || '').replace(/^center_/, '') === 'bottom' ? 'bottom' : 'top';
  }
  if (emPe) return 'right';
  return kind === 'lift' ? 'bottom' : 'top';
}
// A frente encolhe `mm` na borda onde o puxador entra (mesma conta por fórmula
// do ajuste manual de peça: vale pro 3D, preço, corte, etiqueta e .ban).
function handleEdgeShrink(p, edge, mm) {
  const n = Number(mm) || 0;
  if (!n || !edge) return p;
  if (edge === 'left' || edge === 'right') {
    return Object.assign({}, p, { width_formula: adjustFormula(p.width_formula, -n),
      offset_x_formula: edge === 'left' ? adjustFormula(p.offset_x_formula, n) : p.offset_x_formula });
  }
  return Object.assign({}, p, { height_formula: adjustFormula(p.height_formula, -n),
    offset_y_formula: edge === 'bottom' ? adjustFormula(p.offset_y_formula, n) : p.offset_y_formula });
}

// Quantos puxadores vão nesta frente: 2 só em frente de GAVETA, com knob
// (1 furo) e cfg.drawer_qty = 2. Barra e porta são sempre 1.
// A frente `pieceId` é porta de vidro com alumínio (só aceita puxador de borda)?
function handleFrontIsGlassById(pieces, pieceId) {
  let achou = false;
  (function anda(list) {
    (list || []).some((p) => {
      if (!p || achou) return achou;
      if (p.id === pieceId || p.piece_id === pieceId) { achou = handleFrontIsGlass(p); return true; }
      if (p.is_module && Array.isArray(p.child_pieces)) anda(p.child_pieces);
      return achou;
    });
  })(pieces);
  return achou;
}

function handleQtyOnFront(cfg, kind) {
  // knob = tudo que não é barra (o knob Turim tem 2 parafusos a 16 mm e conta como knob)
  return (kind === 'drawer' && cfg && Number(cfg.drawer_qty) === 2 && cfg.tipo !== 'barra') ? 2 : 1;
}

function applyHandleConfigDeepInner(list, cfg, insideDrawer, nivel) {
  let mudou = false;
  const out = [];
  (list || []).forEach((p) => {
    if (!p) { out.push(p); return; }
    let kind = handleFrontKind(p, insideDrawer);
    // cfg.sem_porta: o modelo de porta do módulo é de vidro (portal-07) — só
    // as gavetas levam puxador.
    if (kind && kind !== 'drawer' && cfg.sem_porta) { out.push(p); return; }
    // PUXADOR SÓ DESTA FRENTE (2026-11-15, Matt: "quando dou dois cliques na
    // porta quero poder trocar o puxador só daquela porta"): cfg.por_peca =
    // { <id da frente>: modelo | null }. null = esta frente fica sem puxador.
    // Sem entrada vale o puxador do módulo (cfg.item_id; sem ele, nenhum).
    if (kind) {
      const cfgMod = cfg;
      const pp = cfgMod.por_peca || null;
      const chave = pp ? (Object.prototype.hasOwnProperty.call(pp, p.id) ? p.id
        : (p.piece_id != null && Object.prototype.hasOwnProperty.call(pp, p.piece_id) ? p.piece_id : null)) : null;
      if (chave !== null) {
        if (!pp[chave] || !pp[chave].item_id) { out.push(p); return; }
        cfg = Object.assign({}, cfgMod, pp[chave]);
      } else if (!cfgMod.item_id) { out.push(p); return; }
      const cfgDaPeca = cfg;
      cfg = cfgMod;
      // VIDRO + ALUMÍNIO (2026-11-27, Matt: "porta de vidro alumínio só pode
      // usar o puxador sobreposto"): só o de borda (Roma, formato 'borda');
      // qualquer outro = esta porta fica sem puxador.
      if (handleFrontIsGlass(p) && cfgDaPeca.formato !== 'borda') { out.push(p); return; }
      p = Object.assign({}, p, { _handleCfg: cfgDaPeca });
    }
    if (kind) {
      const cfgMod2 = cfg;
      cfg = p._handleCfg;
      p = Object.assign({}, p); delete p._handleCfg;
      mudou = true;
      const hs = handleHingeSideOfRow(p);
      // porta alta no automático → embaixo (só no nível de cima: peça de
      // módulo aninhado tem a fórmula no referencial do filho)
      if (kind === 'door' && cfg.door_pos_auto && !nivel && cfg.door_pos !== 'bottom') {
        const pe = handlePortaPeMm(p, cfg.dims);
        if (pe != null && (Number(cfg.door_pos_auto.chao_mm) || 0) + pe >= HANDLE_POS.porta_alta_baixo_mm - 0.5) {
          cfg = Object.assign({}, cfg, { door_pos: 'bottom' });
        }
      }
      const posDaFrente = kind === 'drawer' ? (cfg.drawer_pos || 'center') : (cfg.door_pos || 'top');
      let orientDaFrente = (kind === 'drawer' ? cfg.drawer_orient : cfg.door_orient) || 'auto';
      if (cfg.formato === 'borda' && kind === 'door' && orientDaFrente === 'auto') {
        const alt = handlePortaAlturaMm(p, cfg.dims);
        if (alt > 0 && alt < HANDLE_POS.roma_deitado_ate_mm) orientDaFrente = 'horizontal';
      }
      const bordaLado = cfg.formato === 'borda' ? handleEdgeSide(kind, hs, orientDaFrente, posDaFrente) : null;
      if (bordaLado) p = handleEdgeShrink(p, bordaLado, HANDLE_POS.borda_recuo_mm);
      out.push(Object.assign({}, p, {
        handle: {
          borda: bordaLado, furo_borda_mm: bordaLado ? (Number(cfg.furo_borda_mm) || HANDLE_POS.borda_furo_mm) : null,
          item_id: cfg.item_id, name: cfg.name, tipo: cfg.tipo, furos: cfg.furos,
          entre_furos_mm: cfg.entre_furos_mm, comprimento_mm: cfg.comprimento_mm,
          largura_mm: cfg.largura_mm, altura_mm: cfg.altura_mm, cor_hex: cfg.cor_hex,
          formato: cfg.formato || null, tampo_hex: cfg.tampo_hex || null, base_hex: cfg.base_hex || null,
          kind, hinge: hs, pos: kind === 'drawer' ? (cfg.drawer_pos || 'center') : (cfg.door_pos || 'top'),
          orient: orientDaFrente,
          // 2 KNOBS NA MESMA FRENTE DE GAVETA (2026-11-15, Matt, foto das
          // gavetas com dois knobs): só gaveta + puxador de 1 furo.
          qty: handleQtyOnFront(cfg, kind),
          // porta com moldura: furo no meio do montante (senão vale o padrão)
          lateral_mm: (kind === 'door' && handleStileWidthMm(p)) ? handleStileWidthMm(p) / 2 : null
        }
      }));
      out.push({
        id: 'hdl:' + p.id, piece_id: 'hdl:' + p.id, _handleRow: true,
        is_module: false, origin: 'comprado', purchased_item_id: cfg.item_id,
        reference: 'Puxador ' + (cfg.name || ''), position_role: 'other',
        color_role_id: null, labor_cost_per_unit: 0, fura: false,
        width_formula: '0', height_formula: '0', depth_formula: '0',
        offset_x_formula: '0', offset_y_formula: '0', offset_z_formula: '0',
        quantity: ((typeof p.quantity === 'number' && p.quantity > 0) ? p.quantity : 1) * handleQtyOnFront(cfg, kind),
        quantity_configurable: false, client_optional: false, client_optional_default_on: false,
        client_color_configurable: false, client_dimension_configurable: false,
        // some junto com a porta que só existe numa faixa de medida
        visibility_dimension: p.visibility_dimension || null,
        visibility_min_mm: p.visibility_min_mm != null ? p.visibility_min_mm : null,
        visibility_max_mm: p.visibility_max_mm != null ? p.visibility_max_mm : null
      });
      cfg = cfgMod2;
      return;
    }
    if (p.is_module && Array.isArray(p.child_pieces) && p.child_pieces.length) {
      const filhos = applyHandleConfigDeepInner(p.child_pieces, cfg, insideDrawer || p.opening_type === 'slide_out', (nivel || 0) + 1);
      if (filhos !== p.child_pieces) { mudou = true; out.push(Object.assign({}, p, { child_pieces: filhos })); return; }
    }
    out.push(p);
  });
  return mudou ? out : list;
}

const handleApplyCache = new WeakMap();
function applyHandleConfigDeep(piecesList, cfg) {
  if (!Array.isArray(piecesList) || !cfg || (!cfg.item_id && !(cfg.por_peca && Object.keys(cfg.por_peca).length))) return piecesList;
  const chave = JSON.stringify(cfg);
  const hit = handleApplyCache.get(piecesList);
  if (hit && hit.chave === chave) return hit.out;
  const out = applyHandleConfigDeepInner(piecesList, cfg, false);
  handleApplyCache.set(piecesList, { chave, out });
  return out;
}

// ONDE o puxador fica numa frente de wMm × hMm, vista DE FRENTE (u = da
// esquerda, v = de baixo). points = centro de cada parafuso (é o que a
// furadeira marca atrás). Única conta — 3D, foto e .ban leem daqui.
function handlePlacement(handle, wMm, hMm) {
  if (!handle || !(wMm > 0) || !(hMm > 0)) return null;
  const P = HANDLE_POS;
  const s = handle.furos === 2 ? (Number(handle.entre_furos_mm) || 0) : 0;
  const L = Number(handle.comprimento_mm) || 0;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // PUXADOR DE BORDA: o centro fica NA borda (cu/cv na linha da borda) e os
  // parafusos atrás, a `furo_borda_mm` dela. Ao longo da borda: porta em pé
  // segue em cima / meio / embaixo (ponta a 30 da ponta da porta); deitado na
  // porta fica do lado oposto à dobradiça (ou no meio, nas posições centrais);
  // gaveta e basculante = no meio.
  if (handle.formato === 'borda' && handle.borda) {
    const edge = handle.borda, emPe = edge === 'left' || edge === 'right';
    const n = Math.max(2, Math.round(Number(handle.furos) || 2));
    const sp = Number(handle.entre_furos_mm) || 0;
    const fb = Number(handle.furo_borda_mm) || P.borda_furo_mm;
    const fim = Number(P.furo_borda_ponta_mm) || 30;
    const pb = String(handle.pos || '').replace(/^center_/, '');
    let cu, cv;
    if (emPe) {
      cu = edge === 'right' ? wMm : 0;
      if (handle.kind !== 'door' || pb === 'middle' || hMm < L + 2 * fim) cv = hMm / 2;
      else cv = pb === 'bottom' ? fim + L / 2 : hMm - fim - L / 2;
    } else {
      cv = edge === 'top' ? hMm : 0;
      if (handle.kind !== 'door' || /^center_/.test(String(handle.pos || '')) || wMm < L + 2 * fim) cu = wMm / 2;
      else cu = handle.hinge === 'left' ? wMm - fim - L / 2 : fim + L / 2;
    }
    const pts = [];
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * sp;
      pts.push(emPe ? { u: edge === 'right' ? wMm - fb : fb, v: cv + off } : { u: cu + off, v: edge === 'top' ? hMm - fb : fb });
    }
    return { cu, cv, vertical: emPe, edge, centers: [{ cu, cv }],
      points: pts.filter((p) => p.u >= 0 && p.u <= wMm && p.v >= 0 && p.v <= hMm) };
  }
  // SENTIDO (Matt, 13/11: "pode colocar ele deitado ou em pé também"):
  // orient 'vertical' | 'horizontal' vence; sem ele vale o padrão do tipo
  // (porta = em pé, gaveta/basculante = deitado).
  const ehPorta = handle.kind === 'door';
  // CENTRAL na porta (2026-11-15, Matt: "mais uma opção central cima, central
  // meio, central baixo"): 'center_top' | 'center_middle' | 'center_bottom' =
  // mesma altura de top/middle/bottom, mas no MEIO da largura da porta (em vez
  // de encostado no lado oposto à dobradiça).
  const centroLargura = ehPorta && /^center_/.test(String(handle.pos || ''));
  const pos = String(handle.pos || '').replace(/^center_/, '');
  // TURIM (aro): aplicado ele vai DEITADO também na porta (foto do Matt,
  // 15/11) — o padrão do aro é deitado em qualquer frente.
  const vertical = handle.orient === 'vertical' ? true : handle.orient === 'horizontal' ? false : (ehPorta && handle.formato !== 'aro');
  // Medida sempre do FURO: `fl` até a borda lateral, `fp` até a borda de
  // cima/baixo. No sentido do comprimento o centro fica a (entre-furos / 2)
  // do 1º furo; knob (1 furo) = o próprio centro.
  const fl = Number(handle.lateral_mm) || Number(P.furo_borda_lateral_mm) || 30, fp = Number(P.furo_borda_ponta_mm) || 30;
  // KNOB T (Rovero knob T: barrinha de 55 mm num pé só — formato 'tubo' com 1
  // furo). Matt, 15/11: "considerar o knob T para alinhar ele pela PONTA, não
  // pelo furo. Ele ficou passando da porta" (furo a 30 + meia barra de 27,5 =
  // ponta a 2,5 da borda). Só nele: no sentido do comprimento os 30 mm contam
  // da ponta da barrinha, então o furo fica a 30 + metade do comprimento.
  const meiaBarra = (handle.formato === 'tubo' && !(s > 0)) ? L / 2 : 0;
  const ponta = s / 2 + fp + meiaBarra;       // centro -> borda, ao longo do puxador, pela ponta
  const pontaLado = s / 2 + fl + meiaBarra;   // idem, quando o comprimento corre na largura da porta
  let cu, cv;
  if (ehPorta) {
    const ladoDir = handle.hinge === 'left';       // puxador do lado oposto à dobradiça
    if (vertical) {
      const lado = Math.min(fl, wMm / 2);
      cu = ladoDir ? wMm - lado : lado;
      if (pos === 'middle' || hMm < 2 * ponta) cv = hMm / 2;
      else cv = pos === 'bottom' ? ponta : hMm - ponta;
    } else {
      const lado = wMm < 2 * pontaLado ? wMm / 2 : pontaLado;
      cu = ladoDir ? wMm - lado : lado;
      const borda = Math.min(fp, hMm / 2);
      cv = pos === 'middle' ? hMm / 2 : (pos === 'bottom' ? borda : hMm - borda);
    }
  }
  if (centroLargura) cu = wMm / 2;
  if (!ehPorta) {
    cu = wMm / 2;
    const borda = vertical ? Math.min(ponta, hMm / 2) : Math.min(fp, hMm / 2);
    if (handle.kind === 'lift') cv = borda;
    else if (handle.kind === 'flap') cv = hMm - borda;
    else cv = (pos === 'top' && hMm >= P.gaveta_min_alto_mm) ? hMm - borda : hMm / 2;
  }
  // TURIM (aro) deitado perto da borda de BAIXO (porta de aéreo, basculante):
  // o suporte fica em cima e o aro desce a partir dos furos, então os furos
  // sobem o tamanho do aro — a ponta de baixo do aro é que fica a 30 da borda.
  if (handle.formato === 'aro' && !vertical && ((ehPorta && pos === 'bottom') || handle.kind === 'lift')) {
    cv = Math.min(fp + (Number(handle.largura_mm) || 0), hMm / 2);
  }
  cu = clamp(cu, 0, wMm); cv = clamp(cv, 0, hMm);
  // 2 knobs na frente de gaveta: a 1/4 e a 3/4 da largura, na mesma altura.
  const dois = Number(handle.qty) === 2 && handle.kind === 'drawer' && handle.tipo !== 'barra';
  const centers = dois ? [{ cu: wMm / 4, cv }, { cu: (wMm * 3) / 4, cv }] : [{ cu, cv }];
  let points = [];
  centers.forEach((c) => {
    points = points.concat(s > 0
      ? (vertical ? [{ u: c.cu, v: c.cv - s / 2 }, { u: c.cu, v: c.cv + s / 2 }] : [{ u: c.cu - s / 2, v: c.cv }, { u: c.cu + s / 2, v: c.cv }])
      : [{ u: c.cu, v: c.cv }]);
  });
  return { cu, cv, vertical, centers, points: points.filter((p) => p.u >= 0 && p.u <= wMm && p.v >= 0 && p.v <= hMm) };
}

// Desenho do puxador (viewer3d.js e photoreal.js — cada um passa a SUA
// instância do three). Grupo em METROS com a origem no CENTRO do puxador,
// encostado na face da porta, +Z pra fora. `metal` = brilho (a foto usa mais).
// RECARTILHADO (2026-11-15, Matt: "pode colocar algum detalhe nesse desenho
// do Rovero pra mostrar esse puxador melhor"). O Rovero tem o miolo
// recartilhado (losangos) e as pontas lisas. Aqui o recartilhado é uma
// textura desenhada num canvas (losangos escuros/claros sobre a cor do metal),
// repetida pelo tamanho real: voltas = perímetro / 5 mm, comprimento / 5 mm.
// Só no 3D do portal (metal < 0.6); na foto realista o miolo sai só mais
// fosco. Sem canvas (bancada node) ou sem CanvasTexture: devolve null.
const handleKnurlCache = {};
function handleKnurlMaterial(T, corHex, metal, perimetroM, comprimentoM) {
  if (metal != null && metal >= 0.6) return new T.MeshStandardMaterial({ color: new T.Color(corHex), metalness: metal, roughness: 0.62 });
  if (typeof document === 'undefined' || typeof T.CanvasTexture !== 'function') return null;
  try {
    let base = handleKnurlCache[corHex];
    if (!base) {
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = corHex; x.fillRect(0, 0, 64, 64);
      const risca = (cor, desloc) => {
        x.strokeStyle = cor; x.lineWidth = 3;
        for (let k = -64; k <= 128; k += 16) {
          x.beginPath(); x.moveTo(k + desloc, 0); x.lineTo(k + desloc + 64, 64); x.stroke();
          x.beginPath(); x.moveTo(k + desloc + 64, 0); x.lineTo(k + desloc, 64); x.stroke();
        }
      };
      risca('rgba(0,0,0,0.34)', 0);
      risca('rgba(255,255,255,0.30)', 4);
      base = handleKnurlCache[corHex] = c;
    }
    const tex = new T.CanvasTexture(base);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(Math.max(2, Math.round(perimetroM / 0.005)), Math.max(1, Math.round(comprimentoM / 0.005)));
    const mk = new T.MeshStandardMaterial({ color: 0xffffff, map: tex, metalness: metal != null ? metal : 0.35, roughness: 0.6 });
    const cb = new T.Color(corHex); mk.userData.puxEscuro = cb.r * 0.3 + cb.g * 0.6 + cb.b * 0.1 < 0.25; // lido pela Luz nova (viewer3d_composition)
    return mk;
  } catch (e) { return null; }
}

// CABIDE EM METAL PRETO FOSCO (2026-12-05, Matt: "esse preto do rod tá muito
// fechado, ele é um metal preto em matte. ele tem textura e recebe reflexos").
// Antes: preto puro #000 com o material de chapa (rough 0.85, sem metal) = um
// risco chapado. Agora: grafite (#2e2f32), metal 0.6, rugosidade 0.45, grão
// fino de jateado (canvas de ruído em bumpMap + roughnessMap). `proprioEnv`
// (vista 3D do editor, que não tem luz de ambiente fora do modo estúdio):
// mapa de reflexo próprio, um degradê claro em cima / escuro embaixo com 2
// faixas de "janela", pra o metal ter brilho e reflexo mesmo sem ambiente.
// A foto realista usa o ambiente dela (passa proprioEnv = false).
const rodMetalCache = new WeakMap();
function rodMetalMaterial(T, proprioEnv, acabamento) {
  // cromado / dourado (12/12, migration 410): metal liso e brilhante
  if (acabamento === 'chrome' || acabamento === 'gold') {
    const m = rodMetalMaterial(T, proprioEnv);
    m.color = new T.Color(acabamento === 'gold' ? 0xc9a44f : 0xd4d7da);
    m.metalness = 1; m.roughness = acabamento === 'gold' ? 0.22 : 0.14;
    m.bumpMap = null; m.roughnessMap = null;
    if (proprioEnv && m.envMap) m.envMapIntensity = 1.15;
    m.needsUpdate = true;
    return m;
  }
  const mat = new T.MeshStandardMaterial({ color: 0x2e2f32, metalness: 0.6, roughness: 0.45 });
  if (typeof document === 'undefined' || typeof T.CanvasTexture !== 'function') return mat;
  try {
    let c = rodMetalCache.get(T);
    if (!c) {
      c = {};
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const x = cv.getContext('2d'), img = x.createImageData(128, 128);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = 128 + Math.round((Math.random() - 0.5) * 90);
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      c.grao = new T.CanvasTexture(cv);
      c.grao.wrapS = c.grao.wrapT = T.RepeatWrapping;
      c.grao.repeat.set(6, 6);
      const ev = document.createElement('canvas'); ev.width = 256; ev.height = 128;
      const e = ev.getContext('2d');
      const g = e.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, '#f2f2f0'); g.addColorStop(0.42, '#c9c7c2'); g.addColorStop(0.5, '#8d8a85');
      g.addColorStop(0.62, '#4a4845'); g.addColorStop(1, '#222222');
      e.fillStyle = g; e.fillRect(0, 0, 256, 128);
      e.fillStyle = 'rgba(255,255,255,0.85)'; e.fillRect(40, 22, 34, 30); e.fillRect(160, 26, 26, 24);
      c.env = new T.CanvasTexture(ev);
      if (T.EquirectangularReflectionMapping) c.env.mapping = T.EquirectangularReflectionMapping;
      if (T.sRGBEncoding && 'encoding' in c.env) c.env.encoding = T.sRGBEncoding;
      else if (T.SRGBColorSpace && 'colorSpace' in c.env) c.env.colorSpace = T.SRGBColorSpace;
      rodMetalCache.set(T, c);
    }
    mat.bumpMap = c.grao; mat.bumpScale = 0.0006;
    mat.roughnessMap = c.grao;
    if (proprioEnv) { mat.envMap = c.env; mat.envMapIntensity = 0.9; }
    mat.needsUpdate = true;
  } catch (e) { /* fica o material liso */ }
  return mat;
}
if (typeof window !== 'undefined') window.rodMetalMaterial = rodMetalMaterial;

// SUPORTE CROMADO DA PRATELEIRA DE VIDRO (2026-12-05, migration 387 — Amazon
// B07SB4X7CV: 22 × 16 × 18 mm, vidro de 5 a 8 mm, pino Ø5). 2 por lateral, a
// 50 mm da frente e de trás do vidro (mesma conta dos furos em drilling.js
// collectGlassShelfClipHoles). Desenho: "U" deitado (aba de baixo, aba de cima
// e costas encostadas na lateral) abraçando a ponta do vidro. `content` = o
// vidro, centrado na origem, em metros (W em X, espessura em Y, fundo em Z).
function chromeMaterial(T, proprioEnv) {
  const m = rodMetalMaterial(T, proprioEnv);
  m.color = new T.Color(0xd4d7da); m.metalness = 1; m.roughness = 0.16;
  m.bumpMap = null; m.roughnessMap = null;
  if (proprioEnv && m.envMap) m.envMapIntensity = 1.15;
  m.needsUpdate = true;
  return m;
}
function attachGlassShelfClips(T, content, part, proprioEnv) {
  if (!part || !part.prateleira_vidro || !content) return;
  const w = (Number(part.width_mm) || 0) / 1000, h = (Number(part.height_mm) || 6.35) / 1000, d = (Number(part.depth_mm) || 0) / 1000;
  if (!(w > 0) || !(d > 0)) return;
  const folga = (Number(part.vidro_folga_mm) || 7) / 2000;
  const CX = 0.018, CY = 0.016, CZ = 0.022, COSTA = 0.003;
  const jaw = Math.max(0.002, (CY - h) / 2);
  const mat = chromeMaterial(T, proprioEnv);
  const zs = d > 0.12 ? [d / 2 - 0.05, -d / 2 + 0.05] : [0];
  const g = new T.Group(); g.name = 'suportes-vidro';
  [-1, 1].forEach((lado) => {
    const parede = lado * (w / 2 + folga);            // face da lateral
    const dentro = parede - lado * CX;                 // ponta do suporte dentro do vão
    const cx = (parede + dentro) / 2;
    zs.forEach((z) => {
      const caixa = (sx, sy, sz, x, y) => { const m = new T.Mesh(new T.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); g.add(m); };
      caixa(CX, jaw, CZ, cx, -h / 2 - jaw / 2);          // aba de baixo (o vidro pousa nela)
      caixa(CX * 0.82, jaw, CZ, parede - lado * CX * 0.41, h / 2 + jaw / 2); // aba de cima (parafuso de aperto)
      caixa(COSTA, CY, CZ, parede - lado * COSTA / 2, 0); // costas na lateral
    });
  });
  content.add(g);
}
if (typeof window !== 'undefined') window.attachGlassShelfClips = attachGlassShelfClips;

function buildHandleObject3D(T, handle, vertical, metal, espessuraM) {
  const g = new T.Group();
  if (handle.formato === 'borda') {
    // PUXADOR DE BORDA (2026-11-15): chapa parafusada ATRÁS da porta, aba de
    // 1 mm por cima da borda (no espaço que a porta encolheu) saindo ~10 mm
    // pra frente, com uma dobra curta pra pegar com o dedo. Origem = centro do
    // puxador na borda, no plano da frente da porta. Desenhado pra borda de
    // CIMA (comprimento em X) e girado pras outras.
    const matB = new T.MeshStandardMaterial({ color: new T.Color(handle.cor_hex || '#1a1a1a'), metalness: metal != null ? metal : 0.35, roughness: 0.42 });
    const Lb = (Number(handle.comprimento_mm) || 152) / 1000;
    const chapa = (Number(handle.largura_mm) || 42) / 1000;
    const esp = espessuraM > 0 ? espessuraM : 0.0195;
    const t = (Number(HANDLE_POS.borda_recuo_mm) || 1) / 1000;
    // PERFIL (2ª rodada, 15/11 — Matt, com a foto do perfil: "menos atrás e
    // mais robusto na frente"): atrás só uma aba curta (altura_mm, ~18) onde
    // vão os parafusos; por cima da borda 1 mm; na FRENTE uma asa curva que
    // sai da borda e desce, engrossando até a ponta (largura_mm = borda +
    // asa). Um contorno só, extrudado no comprimento.
    const aba = Math.min(Math.max((Number(handle.altura_mm) || 18) / 1000, 0.008), 0.03);
    const e = 0.0015;
    const F = Math.min(Math.max(chapa - esp, 0.016), 0.03);   // quanto a asa sai pra frente
    const desce = F * 0.55, ponta = 0.0035;
    const dentro = new T.Group();
    if (T.Shape && T.ExtrudeGeometry) {
      // contorno em (u = pra frente, v = pra cima); (0,0) = quina da frente da porta
      const sh = new T.Shape();
      sh.moveTo(-esp - e, t);
      sh.lineTo(0, t);
      sh.quadraticCurveTo(F * 0.7, t, F, -desce);                      // costas da asa
      sh.lineTo(F - ponta * 0.75, -desce - ponta * 0.7);                // ponta grossa
      sh.quadraticCurveTo(F * 0.5, -0.0015, 0.0006, 0);                 // barriga da asa
      sh.lineTo(-esp, 0);
      sh.lineTo(-esp, -aba);                                            // aba de trás (parafusos)
      sh.lineTo(-esp - e, -aba);
      sh.lineTo(-esp - e, t);
      const geo = new T.ExtrudeGeometry(sh, { depth: Lb, bevelEnabled: false, curveSegments: 14 });
      const perfil = new T.Mesh(geo, matB);
      perfil.rotation.y = -Math.PI / 2;      // u -> +Z (pra fora da porta), extrusão -> X
      perfil.position.x = Lb / 2;
      dentro.add(perfil);
    } else {
      const cx = (sx, sy, sz, y, z) => { const m = new T.Mesh(new T.BoxGeometry(sx, sy, sz), matB); m.position.set(0, y, z); dentro.add(m); };
      cx(Lb, t, esp + F, t / 2, (F - esp) / 2);
      cx(Lb, desce, ponta, t - desce / 2, F - ponta / 2);
      cx(Lb, aba, e, t - aba / 2, -esp - e / 2);
    }
    dentro.rotation.z = handle.borda === 'right' ? -Math.PI / 2 : handle.borda === 'left' ? Math.PI / 2 : handle.borda === 'bottom' ? Math.PI : 0;
    g.add(dentro);
    g.userData.puxador = true;
    return g;
  }
  const mat = new T.MeshStandardMaterial({ color: new T.Color(handle.cor_hex || '#c9a45c'), metalness: metal != null ? metal : 0.35, roughness: 0.38 });
  const L = (Number(handle.comprimento_mm) || 40) / 1000;
  const Wd = (Number(handle.largura_mm) || 12) / 1000;
  const Hh = (Number(handle.altura_mm) || 23) / 1000;
  const caixa = (sx, sy, sz, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); g.add(m); };
  if (handle.formato === 'cilindro') {
    // ROVERO knob (2026-11-15): cilindro recartilhado — pescoço e anel de
    // baixo na cor da base (preto no "blackrose"), corpo e tampa no metal.
    const raio = Math.max(L, Wd) / 2;
    const matBase = handle.base_hex ? new T.MeshStandardMaterial({ color: new T.Color(handle.base_hex), metalness: 0.2, roughness: 0.55 }) : mat;
    const cilZ = (r0, r1, alt, z, m) => { const c = new T.Mesh(new T.CylinderGeometry(r1, r0, alt, 36), m); c.rotation.x = Math.PI / 2; c.position.set(0, 0, z + alt / 2); g.add(c); };
    const pesc = Hh * 0.16, anel = Hh * 0.24;
    // lateral recartilhada (corpo e anel de baixo); tampa e base lisas
    const per = 2 * Math.PI * raio;
    const corCorpo = handle.cor_hex || '#c9a45c';
    const knCorpo = handleKnurlMaterial(T, corCorpo, metal, per, Hh - pesc - anel);
    const knBase = handleKnurlMaterial(T, handle.base_hex || corCorpo, metal, per, anel);
    // material ÚNICO por malha (nada de array): o portal mexe em mesh.material
    // direto (piscar peça, camadas, transparência) e um array quebraria isso.
    const lados = (kn, liso) => (kn || liso);
    cilZ(raio * 0.8, raio * 0.8, pesc, 0, matBase);   // base Ø 20 num knob de Ø 25
    cilZ(raio, raio, anel, pesc, lados(knBase, matBase));
    cilZ(raio, raio, Hh - pesc - anel - 0.002, pesc + anel, lados(knCorpo, mat));
    // tampa: degrau + disco polido um pouco menor (como na foto)
    const matPolido = new T.MeshStandardMaterial({ color: new T.Color(corCorpo), metalness: metal != null ? Math.max(metal, 0.5) : 0.5, roughness: 0.2 });
    cilZ(raio * 0.9, raio * 0.9, 0.0012, Hh - 0.002, mat);
    cilZ(raio * 0.84, raio * 0.84, 0.0012, Hh - 0.0008, matPolido);
  } else if (handle.formato === 'tubo') {
    // ROVERO alça (2026-11-15): barra REDONDA sobre dois pés redondos.
    // Detalhe (2ª rodada, pela foto): miolo RECARTILHADO entre os pés, pontas
    // lisas e polidas, e um friso fino perto de cada ponta.
    const s = (Number(handle.entre_furos_mm) || 160) / 1000;
    const r = Wd / 2;
    const cor = handle.cor_hex || '#c9a45c';
    const zB = Hh - r;
    const matLiso = new T.MeshStandardMaterial({ color: new T.Color(cor), metalness: metal != null ? Math.max(metal, 0.5) : 0.5, roughness: 0.24 });
    const trecho = (x0, x1, raio, m) => {
      const c = new T.Mesh(new T.CylinderGeometry(raio, raio, x1 - x0, 32), m);
      c.rotation.z = Math.PI / 2; c.position.set((x0 + x1) / 2, 0, zB); g.add(c);
    };
    // KNOB T (2026-11-15, Rovero knob T): 1 furo só = UM pé no meio, com a
    // base mais larga encostada na porta, e o recartilhado quase até as pontas.
    const umPe = Number(handle.furos) !== 2;
    const meio = umPe ? Math.max(L / 2 - 0.008, L * 0.15) : Math.max(s / 2 - 0.018, L * 0.15);   // onde o recartilhado acaba, de cada lado
    const kn = handleKnurlMaterial(T, cor, metal, 2 * Math.PI * r, 2 * meio);
    if (kn && meio < L / 2 - 0.004) {
      trecho(-meio, meio, r * 1.03, kn);                      // miolo recartilhado, um fio mais grosso
      trecho(-L / 2, -meio, r, matLiso);
      trecho(meio, L / 2, r, matLiso);
    } else trecho(-L / 2, L / 2, r, matLiso);
    // friso perto de cada ponta
    const matFriso = new T.MeshStandardMaterial({ color: new T.Color(cor).multiplyScalar(0.55), metalness: 0.3, roughness: 0.6 });
    if (!umPe) [-1, 1].forEach((sg) => { const xf = sg * (L / 2 - 0.004); trecho(xf - 0.0004, xf + 0.0004, r * 1.004, matFriso); });
    if (umPe) {
      const base = new T.Mesh(new T.CylinderGeometry(r * 1.05, r * 1.05, 0.007, 28), matLiso);
      base.rotation.x = Math.PI / 2; base.position.set(0, 0, 0.0035); g.add(base);
    }
    (umPe ? [0] : [-s / 2, s / 2]).forEach((x) => {
      const pe = new T.Mesh(new T.CylinderGeometry(r * 0.85, r * 0.85, Hh - r, 24), matLiso);
      pe.rotation.x = Math.PI / 2; pe.position.set(x, 0, (Hh - r) / 2); g.add(pe);
    });
  } else if (handle.formato === 'aro') {
    // TURIM (2026-11-15, pelas fotos do Matt): ARO retangular PARALELO à
    // porta, afastado dela por dois pés no lado onde vão os parafusos; o aro
    // se estende pro outro lado (largura_mm = quanto). comprimento_mm = lado
    // dos parafusos; altura_mm = afastamento da porta.
    const t = Math.min(0.008, Wd * 0.22, L * 0.22);          // parede do aro
    const esp = Math.min(0.007, Hh * 0.4);                   // espessura do aro
    const zc = Hh - esp / 2;
    // pra onde o aro vai (antes do giro): -Y = pra baixo. Deitado é SEMPRE
    // suporte em cima e aro pra baixo, também no aéreo (Matt, 15/11: "deve
    // girar ele com o suporte pra cima, igual da base") — quem sobe é o furo
    // (handlePlacement). Em pé, o giro leva -Y pra +X; o aro vai pro MEIO da
    // porta, não pra borda.
    let sg = -1;
    if (vertical && handle.hinge === 'left') sg = 1;
    const sf = (Number(handle.entre_furos_mm) || 0) / 1000;
    const pes = sf > 0.03 ? [-sf / 2, sf / 2] : [0];          // knob: um pé só no meio
    if (T.Shape && T.Path && T.ExtrudeGeometry) {
      // DESENHO MAIS PRÓXIMO DO REAL (2026-11-15, Matt com a foto do Turim:
      // "deixar o desenho do portal mais próximo do verdadeiro"): aro de
      // cantos ARREDONDADOS (por fora e no vão), com as quinas quebradas, e o
      // suporte como um PESCOÇO curvo que nasce largo na porta e sobe até o
      // lado dos parafusos — em vez de caixas retas.
      const cantos = (p, x0, y0, x1, y1, r) => {
        p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.quadraticCurveTo(x1, y0, x1, y0 + r);
        p.lineTo(x1, y1 - r); p.quadraticCurveTo(x1, y1, x1 - r, y1);
        p.lineTo(x0 + r, y1); p.quadraticCurveTo(x0, y1, x0, y1 - r);
        p.lineTo(x0, y0 + r); p.quadraticCurveTo(x0, y0, x0 + r, y0);
      };
      const ya = Math.min(0, sg * Wd), yb = Math.max(0, sg * Wd);
      const rFora = Math.min(L, Wd) * 0.24, rVao = Math.max(rFora - t * 0.7, 0.0015);
      const bis = Math.min(0.0009, esp * 0.2);                // quina quebrada
      const aro = new T.Shape(); cantos(aro, -L / 2 + bis, ya + bis, L / 2 - bis, yb - bis, rFora);
      const vao = new T.Path(); cantos(vao, -L / 2 + t, ya + t, L / 2 - t, yb - t, rVao);
      aro.holes.push(vao);
      const mAro = new T.Mesh(new T.ExtrudeGeometry(aro, { depth: esp - 2 * bis, bevelEnabled: true, bevelThickness: bis, bevelSize: bis, bevelSegments: 2, curveSegments: 10 }), mat);
      mAro.position.z = Hh - esp + bis;
      g.add(mAro);
      // pescoço: contorno em (altura, pra onde o aro vai), extrudado na largura
      const zTopo = Hh - esp * 0.5;
      const pesc = new T.Shape();
      pesc.moveTo(0, sg * -0.25 * t);
      pesc.lineTo(0, sg * 1.7 * t);
      pesc.quadraticCurveTo(zTopo * 0.45, sg * 1.05 * t, zTopo, sg * t);
      pesc.lineTo(zTopo, sg * bis);
      pesc.quadraticCurveTo(zTopo * 0.55, sg * -0.05 * t, 0, sg * -0.25 * t);
      pes.forEach((x) => {
        const larg = sf > 0.03 ? Math.max(t * 1.8, 0.012) : Math.max(L - 2 * rFora * 0.55, sf + t);
        const m = new T.Mesh(new T.ExtrudeGeometry(pesc, { depth: larg, bevelEnabled: false, curveSegments: 10 }), mat);
        m.rotation.y = -Math.PI / 2;           // contorno: x -> +Z (altura), y -> Y; extrusão -> X
        m.position.x = x + larg / 2;
        g.add(m);
      });
    } else {
      caixa(L, t, esp, 0, sg * t / 2, zc);                      // lado dos parafusos
      caixa(L, t, esp, 0, sg * (Wd - t / 2), zc);               // lado da pega
      [-(L - t) / 2, (L - t) / 2].forEach((x) => caixa(t, Wd, esp, x, sg * Wd / 2, zc));
      pes.forEach((x) => caixa(sf > 0.03 ? t * 1.4 : Math.max(sf + t, t * 2), t, Hh - esp, x, sg * t / 2, (Hh - esp) / 2));
    }
  } else if (handle.formato === 'quadrado') {
    // ASTI (2026-11-15, migration 299): barra de seção QUADRADA (largura_mm)
    // dobrada em U — dois pés quadrados nas pontas, não nos furos: os pés
    // ficam nas extremidades (comprimento_mm) e os parafusos entram neles.
    const lado = Math.min(Wd, Hh * 0.6);
    const s = (Number(handle.entre_furos_mm) || 128) / 1000;
    const vao = Math.max(L, s + lado);
    caixa(vao, lado, lado, 0, 0, Hh - lado / 2);                                  // barra
    [-(vao - lado) / 2, (vao - lado) / 2].forEach((x) => caixa(lado, lado, Hh - lado, x, 0, (Hh - lado) / 2)); // pés
  } else if (handle.tipo === 'barra') {
    const s = (Number(handle.entre_furos_mm) || 160) / 1000;
    const esp = Math.min(0.008, Hh * 0.4);
    // Barra com as PONTAS OVAIS (Matt, 13/11: "ele tem um formato oval nas
    // pontas"): trecho reto + meia-lua em cada ponta; pés redondos.
    const cil = (raio, alt, x, z) => {
      const c = new T.Mesh(new T.CylinderGeometry(raio, raio, alt, 24), mat);
      c.rotation.x = Math.PI / 2; c.position.set(x, 0, z); g.add(c);
    };
    const reto = Math.max(L - Wd, 0.0005);
    caixa(reto, Wd, esp, 0, 0, Hh - esp / 2);
    [-reto / 2, reto / 2].forEach((x) => cil(Wd / 2, esp, x, Hh - esp / 2));
    [-s / 2, s / 2].forEach((x) => cil(Wd / 2, Hh - esp, x, (Hh - esp) / 2));
  } else if (handle.formato === 'redondo') {
    // PEARL (2026-11-15): knob redondo — pé em cone, cabeça em disco com
    // aro de metal e tampo claro (madrepérola) por cima.
    const raio = Math.max(L, Wd) / 2;
    const cab = Math.min(0.011, Hh * 0.42);
    const pe = new T.Mesh(new T.CylinderGeometry(raio * 0.30, raio * 0.48, Hh - cab, 24), mat);
    pe.rotation.x = Math.PI / 2; pe.position.set(0, 0, (Hh - cab) / 2); g.add(pe);
    const cabeca = new T.Mesh(new T.CylinderGeometry(raio, raio * 0.92, cab, 40), mat);
    cabeca.rotation.x = Math.PI / 2; cabeca.position.set(0, 0, Hh - cab / 2); g.add(cabeca);
    const matTampo = new T.MeshStandardMaterial({ color: new T.Color(handle.tampo_hex || '#f3ead8'), metalness: 0.05, roughness: 0.3 });
    const tampo = new T.Mesh(new T.CylinderGeometry(raio * 0.88, raio * 0.88, 0.0006, 40), matTampo);
    tampo.rotation.x = Math.PI / 2; tampo.position.set(0, 0, Hh + 0.0002); g.add(tampo);
  } else {
    const esp = Math.min(0.007, Hh * 0.35);
    const reto = Math.max(L - Wd, 0.0005);
    caixa(reto, Wd, esp, 0, 0, Hh - esp / 2);              // cabeça oval = caixa + 2 meias-luas
    [-reto / 2, reto / 2].forEach((x) => {
      const c = new T.Mesh(new T.CylinderGeometry(Wd / 2, Wd / 2, esp, 20), mat);
      c.rotation.x = Math.PI / 2; c.position.set(x, 0, Hh - esp / 2); g.add(c);
    });
    caixa(Math.min(0.0084, reto), Math.min(0.008, Wd * 0.6), Hh - esp, 0, 0, (Hh - esp) / 2); // haste
  }
  if (vertical) g.rotation.z = Math.PI / 2;
  g.userData.puxador = true;
  return g;
}

// Pendura o puxador num objeto do 3D que É a porta/frente (folha ou modelo):
// mede a caixa do objeto no referencial DELE (independe de a porta estar
// aberta) e põe o puxador na face da frente (+Z). Só age se a caixa bate com
// a medida da peça (evita pendurar numa chapa de dentro do modelo).
function attachHandleToObject3D(T, obj, part, metal) {
  const h = part && part.handle;
  if (!h || !obj || (obj.userData && obj.userData.puxadorFeito)) return;
  const box = new T.Box3();
  const tmp = new T.Box3();
  const m4 = new T.Matrix4();
  let achou = false;
  obj.traverse((n) => {
    if (!n.isMesh || !n.geometry || (n.userData && n.userData.puxador)) return;
    let p = n, dentroDePuxador = false;
    m4.identity();
    while (p && p !== obj) { if (p.userData && p.userData.puxador) dentroDePuxador = true; p.updateMatrix(); m4.premultiply(p.matrix); p = p.parent; }
    if (dentroDePuxador || !p) return;
    if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
    tmp.copy(n.geometry.boundingBox).applyMatrix4(m4);
    box.union(tmp); achou = true;
  });
  if (!achou) return;
  const wMm = (box.max.x - box.min.x) * 1000, hMm = (box.max.y - box.min.y) * 1000;
  if (Math.abs(wMm - (Number(part.width_mm) || 0)) > 6 || Math.abs(hMm - (Number(part.height_mm) || 0)) > 6) return;
  const pl = handlePlacement(h, wMm, hMm);
  if (!pl) return;
  (pl.centers || [{ cu: pl.cu, cv: pl.cv }]).forEach((c) => {
    const g = buildHandleObject3D(T, h, pl.vertical, metal, box.max.z - box.min.z);
    g.position.set(box.min.x + c.cu / 1000, box.min.y + c.cv / 1000, box.max.z);
    obj.add(g);
  });
  obj.userData.puxadorFeito = true;
}

// ERP (.ban por pedido / por lote, 3D da peça): order_items.handle_config já
// vem resolvido do portal. Sem puxador = o mesmo array.
function applyOrderItemHandle(pieces, item) {
  const cfg = item && item.handle_config;
  return (cfg && (cfg.item_id || cfg.por_peca)) ? applyHandleConfigDeep(pieces, cfg) : pieces;
}

if (typeof window !== 'undefined') {
  window.applyOrderItemHandle = applyOrderItemHandle;
  window.HANDLE_POS = HANDLE_POS;
  window.applyHandleConfigDeep = applyHandleConfigDeep;
  window.handlePlacement = handlePlacement;
  window.handleEdgeSide = handleEdgeSide;
  window.handleModelFromItem = handleModelFromItem;
  window.piecesHaveHandleFront = piecesHaveHandleFront;
  window.handleFrontIsGlassById = handleFrontIsGlassById;
  window.attachHandleToObject3D = attachHandleToObject3D;
}

// Grade de furos da prateleira regulável -> coordenadas LOCAIS da peça (mm a
// partir do canto chão-fundo-esquerda dela). Aceita o formato absoluto
// (layout-engine, 2ª rodada) e o relativo antigo. Usada por drilling.js e
// viewer3d.js.
function linhaFurosLocal(part) {
  const lf = part && part.linha_furos;
  if (!lf) return null;
  if (lf.abs) {
    const ox = Number(part.offset_x_mm) || 0, oy = Number(part.offset_y_mm) || 0, oz = Number(part.offset_z_mm) || 0;
    return { dxs: lf.xs.map((x) => x - ox), dys: lf.ys.map((y) => y - oy), dzs: lf.zs.map((z) => z - oz) };
  }
  return Array.isArray(lf.dys) && Array.isArray(lf.dzs) ? lf : null;
}
if (typeof window !== 'undefined') window.linhaFurosLocal = linhaFurosLocal;
