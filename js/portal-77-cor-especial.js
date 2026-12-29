/* ==========================================================================
   portal-77 — COR ESPECIAL (material fora do portfólio) — 12/12/2026
   Migration 408 (rodar no SQL Editor antes de usar).

   Matt: "o projeto não sabe o tamanho da chapa, quanto custa o material nem
   qual é a cor especial. Sempre que um projeto precisa de um material fora do
   portfólio deve ter a opção NOVA COR: textura, tamanho da chapa, valor da
   chapa, veio sim/não. Só administradores cadastram, assinando um termo.
   Preço: quantas chapas são necessárias — 1 peça = 1 chapa inteira, 1 e meia
   = 2…; rolo de fita também inteiro (valor do rolo + metros/pés). Quebra de
   20% pra fita e 20% pras chapas."

   O que este arquivo faz (sem mexer na lógica dos outros):
   1. Põe as cores especiais nas opções de cor de TODO papel de CHAPA de cada
      módulo — caixa, porta/frente, painel (12/12, Matt: "libera pra painel,
      caixa ou portas, não faz diferença") — em slot.colorOptionsByRole. Admin vê todas as especiais; os outros
      só as que já estão no projeto aberto (o admin aplicou pra eles).
   2. No painel do módulo (só admin) acrescenta o cartão "+ Nova cor" em cada
      papel de chapa → janela de cadastro com o termo (nome + "concordo").
      Clicar fora NÃO fecha (regra do Matt pra tela com formulário).
   3. Conta do PROJETO (12/12, 2ª rodada — Matt: "não é somar a metragem,
      deve se fazer um plano de corte; dependendo do tamanho meia chapa
      significa uma chapa. A quebra de 20% é sobre o valor do que for usado"):
        chapas = chapas do PLANO DE CORTE (NESTING do ERP, guilhotina, com
                 refile/serra/veio do perfil padrão, sem retalho) das peças
                 da cor (breakdown.especial_color_id, pricing.js)
        rolos  = teto(metros de fita ÷ metros do rolo)
        3ª regra (12/12, Matt: "margem só sobre o m² utilizado; da sobra
        cobrar só o custo"):
        usado  = m² das peças × (valor da chapa ÷ área) + metros de fita ×
                 (valor do rolo ÷ metros) → leva a margem do módulo (pricing.js)
        sobra  = chapas/rolos inteiros − usado        → pelo CUSTO
        seguro = 20% do usado                          → pelo CUSTO
        sobra + seguro entram fora da margem e divididos por (1 − desconto de
        fábrica de quem paga), pra fábrica receber exatamente o custo depois do
        desconto do dealer. Publica em Pricing.setEspecialRates o custo por m²/metro que faz a soma
      das peças fechar EXATAMENTE em chapas + rolos inteiros. Recalcula os
      módulos que usam a cor. Roda depois de qualquer recálculo (adiado 1 tick
      pra juntar vários) e na hora (síncrono) antes de salvar, de calcular o
      valor do projeto e de enviar pedido.
   4. Resumo do projeto ganha a linha "Material especial: N chapas · M rolos"
      com o aviso de preço/prazo do fornecedor (sem valor pro vendedor).
   ========================================================================== */
(function () {
  'use strict';
  if (window.__legnoCorEspecial) return;
  window.__legnoCorEspecial = true;

  const TXT = {
    pt: {
      nova: 'Nova cor', novaTip: 'Material fora do portfólio (só administrador)',
      tit: 'Nova cor — material especial', sub: 'Material fora do nosso portfólio padrão. Cadastrado só para projetos que precisam dele.',
      nome: 'Nome da cor (como o fornecedor chama)', textura: 'Textura (foto da chapa)', escolher: 'Escolher imagem…',
      chapa: 'Tamanho da chapa', largura: 'Largura', comprimento: 'Comprimento (sentido do veio)', espessura: 'Espessura (mm)',
      precoChapa: 'Valor da chapa (US$)', veio: 'Tem veio?', sim: 'Sim', nao: 'Não',
      fita: 'Fita de borda (comprada em rolo inteiro)', precoRolo: 'Valor do rolo (US$)', metrosRolo: 'Metragem do rolo',
      calc: 'Cálculo: plano de corte das peças nesta chapa. O m² e a fita usados levam a margem normal; a sobra das chapas/rolos inteiros e o seguro de 20% sobre o usado são cobrados pelo custo.',
      termoTit: 'Termo de material especial',
      termo: 'Declaro que este material é uma CHAPA ESPECIAL, fora do portfólio padrão da fábrica. As condições de preço e de entrega dependem da disponibilidade do fornecedor e podem impactar o preço e o prazo do pedido. A fábrica não se responsabiliza por problemas decorrentes do material especial, inclusive o descumprimento de prazos de entrega.',
      assinatura: 'Nome completo (assinatura)', concordo: 'Li e concordo com o termo acima.',
      cancelar: 'Cancelar', salvar: 'Cadastrar e aplicar', salvando: 'Salvando…',
      errNome: 'Preencha o nome da cor.', errTex: 'Escolha a imagem da textura.', errMedida: 'A chapa ficaria com {m}. Confira: a tela está em {u}. Mude a unidade ou digite a medida nessa unidade.', errChapa: 'Tamanho da chapa inválido.',
      errPreco: 'Valor da chapa inválido.', errRolo: 'Preencha o valor e a metragem do rolo.', errTermo: 'Assine o termo (nome completo) e marque "Li e concordo".',
      errBanco: 'Não salvou: ', semMigration: 'Falta rodar a migration 408 no SQL Editor.',
      resumo: 'Material especial', chapas: 'chapa(s) no plano de corte', rolos: 'rolo(s) de fita', aprov: 'aproveitamento', usado: 'custo usado (com margem)', sobra: 'sobra (custo)', seguro: 'seguro 20% (custo)', naoCabe: 'peça(s) maior(es) que a chapa — confira', semMotor: 'plano de corte indisponível — conta por área',
      aviso: 'Preço e prazo dependem da disponibilidade do fornecedor.', badge: 'Especial'
    },
    en: {
      nova: 'New color', novaTip: 'Material outside the portfolio (admin only)',
      tit: 'New color — special material', sub: 'Material outside our standard portfolio. Registered only for projects that need it.',
      nome: 'Color name (as the supplier calls it)', textura: 'Texture (board photo)', escolher: 'Choose image…',
      chapa: 'Board size', largura: 'Width', comprimento: 'Length (grain direction)', espessura: 'Thickness (mm)',
      precoChapa: 'Board price (US$)', veio: 'Has grain?', sim: 'Yes', nao: 'No',
      fita: 'Edge banding (bought by the full roll)', precoRolo: 'Roll price (US$)', metrosRolo: 'Roll length',
      calc: 'Calculation: cutting plan of the pieces on this board. The m² and edge banding used carry the normal margin; the leftover of the whole boards/rolls and the 20% insurance on what is used are charged at cost.',
      termoTit: 'Special material terms',
      termo: 'I declare that this material is a SPECIAL BOARD, outside the factory\'s standard portfolio. Price and delivery conditions depend on supplier availability and may affect the order price and lead time. The factory is not responsible for any problems arising from the special material, including missed delivery deadlines.',
      assinatura: 'Full name (signature)', concordo: 'I have read and agree to the terms above.',
      cancelar: 'Cancel', salvar: 'Register and apply', salvando: 'Saving…',
      errNome: 'Fill in the color name.', errTex: 'Choose the texture image.', errMedida: 'The sheet would be {m}. Check it: the screen is set to {u}. Change the unit or enter the size in that unit.', errChapa: 'Invalid board size.',
      errPreco: 'Invalid board price.', errRolo: 'Fill in the roll price and length.', errTermo: 'Sign the terms (full name) and check "I agree".',
      errBanco: 'Not saved: ', semMigration: 'Migration 408 has not been run yet.',
      resumo: 'Special material', chapas: 'board(s) in the cutting plan', rolos: 'edge roll(s)', aprov: 'yield', usado: 'used cost (with margin)', sobra: 'leftover (cost)', seguro: '20% insurance (cost)', naoCabe: 'piece(s) larger than the board — check', semMotor: 'cutting plan unavailable — counted by area',
      aviso: 'Price and lead time depend on supplier availability.', badge: 'Special'
    },
    es: {
      nova: 'Nuevo color', novaTip: 'Material fuera del portafolio (solo administrador)',
      tit: 'Nuevo color — material especial', sub: 'Material fuera de nuestro portafolio estándar. Se registra solo para proyectos que lo necesitan.',
      nome: 'Nombre del color (como lo llama el proveedor)', textura: 'Textura (foto del tablero)', escolher: 'Elegir imagen…',
      chapa: 'Tamaño del tablero', largura: 'Ancho', comprimento: 'Largo (sentido de la veta)', espessura: 'Espesor (mm)',
      precoChapa: 'Precio del tablero (US$)', veio: '¿Tiene veta?', sim: 'Sí', nao: 'No',
      fita: 'Canto (se compra por rollo entero)', precoRolo: 'Precio del rollo (US$)', metrosRolo: 'Largo del rollo',
      calc: 'Cálculo: plan de corte de las piezas en este tablero. Los m² y el canto usados llevan el margen normal; el sobrante de los tableros/rollos enteros y el seguro de 20% sobre lo usado se cobran al costo.',
      termoTit: 'Términos de material especial',
      termo: 'Declaro que este material es un TABLERO ESPECIAL, fuera del portafolio estándar de la fábrica. Las condiciones de precio y entrega dependen de la disponibilidad del proveedor y pueden afectar el precio y el plazo del pedido. La fábrica no se responsabiliza por problemas derivados del material especial, incluido el incumplimiento de los plazos de entrega.',
      assinatura: 'Nombre completo (firma)', concordo: 'Leí y acepto los términos anteriores.',
      cancelar: 'Cancelar', salvar: 'Registrar y aplicar', salvando: 'Guardando…',
      errNome: 'Completa el nombre del color.', errTex: 'Elige la imagen de la textura.', errMedida: 'La placa quedaría de {m}. Revise: la pantalla está en {u}. Cambie la unidad o escriba la medida en esa unidad.', errChapa: 'Tamaño de tablero inválido.',
      errPreco: 'Precio del tablero inválido.', errRolo: 'Completa el precio y el largo del rollo.', errTermo: 'Firma los términos (nombre completo) y marca "Acepto".',
      errBanco: 'No se guardó: ', semMigration: 'Falta ejecutar la migration 408.',
      resumo: 'Material especial', chapas: 'tablero(s) en el plan de corte', rolos: 'rollo(s) de canto', aprov: 'aprovechamiento', usado: 'costo usado (con margen)', sobra: 'sobrante (costo)', seguro: 'seguro 20% (costo)', naoCabe: 'pieza(s) más grande(s) que el tablero — revisa', semMotor: 'plan de corte no disponible — calculado por área',
      aviso: 'Precio y plazo dependen de la disponibilidad del proveedor.', badge: 'Especial'
    }
  };
  const lang = () => { try { return (window.I18n && I18n.getLanguage && I18n.getLanguage()) || 'en'; } catch (e) { return 'en'; } };
  const t = (k) => { const d = TXT[lang()] || TXT.en; return d[k] != null ? d[k] : (TXT.en[k] || k); };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (x) => { const n = parseFloat(x); return isFinite(n) ? n : 0; };
  const souAdmin = () => window.LEGNO_IS_ADMIN === true;
  const slots = () => (typeof projectSlots !== 'undefined' && Array.isArray(projectSlots)) ? projectSlots : [];

  const ESP = {
    lista: [],          // cores especiais ativas (admin)
    carregou: false,
    timer: null,
    dentro: false,
    resumo: {}          // colorId -> { nome, chapas, rolos, area, fita }
  };
  window.LegnoCorEspecial = ESP;

  // ---------- cadastro ----------
  async function carregaLista() {
    if (typeof supabaseClient === 'undefined') return;
    try {
      const { data, error } = await supabaseClient.from('colors').select('*').eq('is_special', true).eq('active', true).order('created_at');
      if (!error) ESP.lista = data || [];
    } catch (e) { /* sem a 408: lista vazia */ }
    ESP.carregou = true;
  }
  ESP.carregaLista = carregaLista;

  // Especiais já usadas no projeto aberto (o vendedor/dealer escolhe entre elas)
  function especiaisDoProjeto() {
    const m = new Map();
    slots().forEach((s) => {
      Object.values(s.colorsByRole || {}).forEach((c) => { if (c && c.is_special) m.set(c.id, c); });
      Object.values(s.pieceColorOverrides || {}).forEach((per) => {
        Object.values(per || {}).forEach((c) => { if (c && c.is_special) m.set(c.id, c); });
      });
    });
    return m;
  }

  // Papel de cor que é de CHAPA fabricada (não vidro/perfil, barra, pedra,
  // painel 1/4"): só esses recebem cor especial.
  function corEhChapa(c) {
    if (!c || c.is_special) return false;
    if (c.purchased_item_id) return false;
    if (num(c.bar_length_mm) > 0) return false;
    if (c.render_kind === 'pedra') return false;
    const e = num(c.thickness_mm) || 19.5;
    return e >= 15 && e <= 25;
  }
  function papelEhChapa(slot, roleId) {
    const opts = (slot && slot.colorOptionsByRole && slot.colorOptionsByRole[roleId]) || [];
    return opts.some(corEhChapa);
  }

  function injeta(slot) {
    if (!slot || !slot.module || slot.module.is_decoration || slot.module.visual_only) return;
    if (!slot.colorOptionsByRole) return;
    const add = new Map();
    if (souAdmin()) ESP.lista.forEach((c) => add.set(c.id, c));
    especiaisDoProjeto().forEach((c, id) => { if (!add.has(id)) add.set(id, c); });
    if (!add.size) return;
    Object.keys(slot.colorOptionsByRole).forEach((roleId) => {
      if (!papelEhChapa(slot, roleId)) return;
      const opts = slot.colorOptionsByRole[roleId];
      const tem = new Set(opts.map((c) => c && c.id));
      add.forEach((c, id) => { if (!tem.has(id)) opts.push(c); });
    });
  }
  ESP.injeta = injeta;

  // ---------- conta do projeto ----------
  function agrega() {
    const m = {};
    const anda = (rows, mult) => {
      (rows || []).forEach((r) => {
        if (!r) return;
        if (r.is_module) { anda(r.child_breakdown, mult * (Number(r.quantity) || 1)); return; }
        if (!r.especial_color_id) return;
        const q = Number(r.quantity) || 0;
        const a = m[r.especial_color_id] || (m[r.especial_color_id] = { area: 0, fita: 0, pecas: [] });
        a.area += num(r.area_m2) * q * mult;
        a.fita += num(r.edge_band_m) * q * mult;
        const n = Math.round(q * mult);
        if (n > 0) a.pecas.push({ leaf: r, n: n });
      });
    };
    slots().forEach((s) => { if (s.result && s.result.breakdown) anda(s.result.breakdown, 1); });
    return m;
  }

  function corPorId() {
    const m = especiaisDoProjeto();
    ESP.lista.forEach((c) => { if (!m.has(c.id)) m.set(c.id, c); });
    return m;
  }

  // Medida de corte no sentido do veio — mesma regra do ERP
  // (LOTES.cutDimsPeloVeio, erp/js/data-lotes.js): comprimento = medida no
  // eixo do veio (grain_axis), largura = a outra que não é a espessura; sem
  // grain_axis, comprimento = a maior.
  const mmCorte = (v) => (window.Pricing && Pricing.arredondaMm) ? Pricing.arredondaMm(v) : Math.round(num(v));
  function dimsCorte(leaf) {
    const d = { w: num(leaf.width_mm), h: num(leaf.height_mm), d: num(leaf.depth_mm) };
    const ord = Object.keys(d).sort((a, b) => d[a] - d[b]);
    const fino = ord[0];
    let eixo = leaf.grain_axis;
    if (eixo !== 'w' && eixo !== 'h' && eixo !== 'd' || eixo === fino) eixo = ord[2];
    const outro = ['w', 'h', 'd'].find((k) => k !== fino && k !== eixo);
    return { c: mmCorte(d[eixo]), l: mmCorte(d[outro]) };
  }
  // Parâmetros = perfil padrão do ERP (LOTES.PARAM_DEFAULTS), sem retalho
  // (material especial é comprado novo) e sem empilhar (não muda a contagem).
  const PARAMS = { kerf_mm: 4, trim_left_mm: 10, trim_right_mm: 10, trim_top_mm: 10, trim_bottom_mm: 10,
    strategy: 'guilhotina', first_cut: 'auto', allow_rotation: true, respect_grain: true, use_offcuts: false,
    min_offcut_width_mm: 200, min_offcut_height_mm: 200, stack_mode: 'nenhum' };
  const cachePlano = new Map();
  function planoDeCorte(c, s) {
    const W = num(c.special_sheet_h_mm), H = num(c.special_sheet_w_mm); // NESTING: w = comprimento
    if (typeof NESTING === 'undefined' || !NESTING.run || !(W > 0) || !(H > 0)) return null;
    const grain = !!c.has_grain;
    const pecas = [];
    s.pecas.forEach((p, i) => {
      const dm = dimsCorte(p.leaf);
      if (!(dm.c > 0) || !(dm.l > 0)) return;
      for (let k = 0; k < p.n; k++) pecas.push({ key: i + '.' + k, w: dm.c, h: dm.l, grain: grain, label: p.leaf.reference || '' });
    });
    if (!pecas.length) return { chapas: 0, naoCabe: 0, aprov: 0 };
    const chave = c.id + '|' + W + 'x' + H + '|' + grain + '|' + pecas.map((p) => p.w + 'x' + p.h).sort().join(',');
    if (cachePlano.has(chave)) return cachePlano.get(chave);
    let r;
    try {
      const res = NESTING.run({ pieces: pecas, offcutBins: [], newSheet: { sheet_size_id: null, name: c.name, w: W, h: H }, params: Object.assign({}, PARAMS) });
      const naoCabe = (res.unplaced || []).length;
      const chapas = (res.summary && res.summary.sheets_new) || 0;
      const usado = (res.sheets || []).reduce((a, sh) => a + num(sh.usedArea), 0);
      r = { chapas: chapas + naoCabe, naoCabe: naoCabe, aprov: chapas ? usado / (chapas * W * H) : 0 };
    } catch (e) { console.warn('[cor especial] plano de corte:', e); r = null; }
    if (cachePlano.size > 200) cachePlano.clear();
    cachePlano.set(chave, r);
    return r;
  }

  // chapas (plano de corte) e rolos inteiros, +20% no valor; publica o custo
  // por m²/metro que faz a soma das peças fechar exatamente nesse valor
  function taxas(soma) {
    const cores = corPorId();
    const rates = {};
    const resumo = {};
    Object.keys(soma).forEach((id) => {
      const c = cores.get(id);
      if (!c) return;
      const s = soma[id];
      const quebra = 1 + (c.special_waste_pct != null ? num(c.special_waste_pct) : 20) / 100;
      const areaChapa = num(c.special_sheet_w_mm) * num(c.special_sheet_h_mm) / 1000000;
      const rolo = num(c.special_roll_m);
      const plano = planoDeCorte(c, s);
      // sem o motor (não devia acontecer): por área, arredondando pra cima
      const chapas = plano ? plano.chapas
        : ((s.area > 0 && areaChapa > 0) ? Math.max(1, Math.ceil(s.area / areaChapa - 1e-9)) : 0);
      const rolos = (s.fita > 0 && rolo > 0) ? Math.max(1, Math.ceil(s.fita / rolo - 1e-9)) : 0;
      const nominal = (window.Pricing && Pricing.especialNominal) ? Pricing.especialNominal(c) : { m2: 0, edge_m: 0 };
      const usadoChapa = s.area * nominal.m2;              // com margem (na peça)
      const usadoFita = s.fita * nominal.edge_m;
      const sobraChapa = Math.max(0, chapas * num(c.special_sheet_price) - usadoChapa);
      const sobraFita = Math.max(0, rolos * num(c.special_roll_price) - usadoFita);
      const seguroChapa = usadoChapa * (quebra - 1);
      const seguroFita = usadoFita * (quebra - 1);
      const d = desconto();
      rates[id] = {
        m2: nominal.m2, edge_m: nominal.edge_m,
        pass_m2: s.area > 0 ? (sobraChapa + seguroChapa) / (1 - d) / s.area : 0,
        pass_edge_m: s.fita > 0 ? (sobraFita + seguroFita) / (1 - d) / s.fita : 0
      };
      resumo[id] = { nome: c.name, chapas, rolos, area: s.area, fita: s.fita,
        usado: usadoChapa + usadoFita, sobra: sobraChapa + sobraFita, seguro: seguroChapa + seguroFita, desconto: d,
        custo: chapas * num(c.special_sheet_price) + rolos * num(c.special_roll_price) + seguroChapa + seguroFita,
        aprov: plano ? plano.aprov : null, naoCabe: plano ? plano.naoCabe : 0, semMotor: !plano };
    });
    return { rates, resumo };
  }

  // desconto de fábrica de quem paga (dealer dono; vendedor herda o do dealer;
  // admin com "Preço de" = o do usuário escolhido — portal-05/47)
  function desconto() {
    let d = 0;
    try { if (typeof getFactoryDiscountPct === 'function') d = num(getFactoryDiscountPct()) / 100; } catch (e) { d = 0; }
    return Math.min(Math.max(d, 0), 0.95);
  }
  const CAMPOS = ['m2', 'edge_m', 'pass_m2', 'pass_edge_m'];
  const mesma = (a, b) => {
    const ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every((k) => b[k] && CAMPOS.every((f) => Math.abs(num(a[k][f]) - num(b[k][f])) < 1e-9));
  };

  function slotUsaEspecial(s) {
    if (Object.values(s.colorsByRole || {}).some((c) => c && c.is_special)) return true;
    return Object.values(s.pieceColorOverrides || {}).some((per) => Object.values(per || {}).some((c) => c && c.is_special));
  }

  // Roda até estabilizar (área não depende do preço: fecha na 2ª volta).
  function passo() {
    if (ESP.timer) { clearTimeout(ESP.timer); ESP.timer = null; }
    if (!window.Pricing || !Pricing.setEspecialRates || ESP.dentro) return;
    ESP.dentro = true;
    let mudou = false;
    try {
      for (let volta = 0; volta < 3; volta++) {
        const { rates, resumo } = taxas(agrega());
        ESP.resumo = resumo;
        if (mesma(rates, Pricing.getEspecialRates() || {})) break;
        Pricing.setEspecialRates(rates);
        mudou = true;
        slots().forEach((s) => {
          if (!slotUsaEspecial(s)) return;
          try { recomputaOriginal(s); } catch (e) { /* fica com o anterior, _priceError anotado */ }
        });
      }
    } finally { ESP.dentro = false; }
    if (mudou) { try { if (typeof renderProjectSummary === 'function') origSummary(); } catch (e) { /* tela não montada */ } }
    desenhaResumo();
  }
  ESP.passo = passo;

  function agenda() {
    if (ESP.dentro) return;
    if (ESP.timer) clearTimeout(ESP.timer);
    ESP.timer = setTimeout(passo, 0);
  }

  // ---------- embrulhos ----------
  let recomputaOriginal = (s) => window.recomputeProjectSlotPricing(s);
  let origSummary = () => {};

  function embrulha() {
    if (typeof window.recomputeProjectSlotPricing === 'function' && !window.recomputeProjectSlotPricing.__esp) {
      const orig = window.recomputeProjectSlotPricing;
      recomputaOriginal = orig;
      const w = function (slot) {
        try { return orig.apply(this, arguments); }
        finally {
          if (!ESP.dentro && ((slot && slotUsaEspecial(slot)) || Object.keys((window.Pricing && Pricing.getEspecialRates && Pricing.getEspecialRates()) || {}).length)) agenda();
        }
      };
      w.__esp = true;
      window.recomputeProjectSlotPricing = w;
    }
    if (typeof window.repriceAllProjectSlots === 'function' && !window.repriceAllProjectSlots.__esp) {
      const orig = window.repriceAllProjectSlots;
      const w = function () { const r = orig.apply(this, arguments); passo(); return r; };
      w.__esp = true;
      window.repriceAllProjectSlots = w;
    }
    if (typeof window.serializeProjectSlots === 'function' && !window.serializeProjectSlots.__esp) {
      const orig = window.serializeProjectSlots;
      const w = function () { if (ESP.timer) passo(); return orig.apply(this, arguments); };
      w.__esp = true;
      window.serializeProjectSlots = w;
    }
    if (typeof window.sendProjectToOrder === 'function' && !window.sendProjectToOrder.__esp) {
      const orig = window.sendProjectToOrder;
      const w = async function () { passo(); return orig.apply(this, arguments); };
      w.__esp = true;
      window.sendProjectToOrder = w;
    }
    if (typeof window.renderProjectSummary === 'function' && !window.renderProjectSummary.__esp) {
      const orig = window.renderProjectSummary;
      origSummary = function () { return orig.apply(this, arguments); };
      const w = function () { const r = orig.apply(this, arguments); desenhaResumo(); return r; };
      w.__esp = true;
      window.renderProjectSummary = w;
    }
    if (typeof window.loadProjectColorRoleGroups === 'function' && !window.loadProjectColorRoleGroups.__esp) {
      const orig = window.loadProjectColorRoleGroups;
      const w = async function () { slots().forEach(injeta); return orig.apply(this, arguments); };
      w.__esp = true;
      window.loadProjectColorRoleGroups = w;
    }
    if (typeof window.renderProjectConfigPanel === 'function' && !window.renderProjectConfigPanel.__esp) {
      const orig = window.renderProjectConfigPanel;
      const w = function () {
        const s = slots().find((x) => typeof selectedProjectSlotId !== 'undefined' && x.id === selectedProjectSlotId);
        if (s) injeta(s);
        const r = orig.apply(this, arguments);
        try { decoraPainel(s); } catch (e) { console.warn('[cor especial] painel:', e); }
        return r;
      };
      w.__esp = true;
      window.renderProjectConfigPanel = w;
    }
  }

  // ---------- painel do módulo ----------
  function decoraPainel(slot) {
    const panel = document.getElementById('po-proj-config-panel');
    if (!panel || !slot) return;
    css();
    const ids = new Set(Array.from(corPorId().keys()));
    panel.querySelectorAll('.po-proj-color-swatch[data-color-id]').forEach((el) => {
      // estrela num elemento próprio: o Seletor B (portal-70) usa ::after +
      // title pra escrever o nome embaixo do cartão — não mexer em nenhum dos dois
      if (ids.has(el.dataset.colorId) && !el.querySelector('.po-esp-star')) {
        el.classList.add('po-esp-sw');
        const st = document.createElement('b'); st.className = 'po-esp-star'; st.textContent = '★'; st.title = t('badge');
        el.appendChild(st);
      }
    });
    if (!souAdmin()) return;
    panel.querySelectorAll('.po-proj-color-role-group').forEach((g) => {
      const sw = g.querySelector('.po-proj-color-swatch[data-role-id]');
      const box = g.querySelector('.po-proj-color-swatches');
      if (!sw || !box || box.querySelector('.po-esp-nova')) return;
      const roleId = sw.dataset.roleId;
      if (!papelEhChapa(slot, roleId)) return;
      const b = document.createElement('div');
      b.className = 'po-esp-nova';
      b.title = t('novaTip');
      b.dataset.roleId = roleId;
      b.innerHTML = '<div class="po-esp-tile">+</div><small>' + esc(t('nova')) + '</small>';
      box.appendChild(b);
    });
  }

  // Cartão "+ Nova cor" da troca em TODOS os módulos (28/12, Matt com o print de "Panels ·
  // On all cabinets": "independe da categoria de cores quero que essa ferramenta funcione").
  // O portal-70 pede o cartão e diz o que fazer com a cor criada. null = não cabe aqui.
  ESP.cartaoTodos = function (roleId, slotIds, aoCriar) {
    if (!souAdmin()) return null;
    const ids = new Set(Array.from(slotIds || []));
    if (!slots().some((s) => ids.has(s.id) && papelEhChapa(s, roleId))) return null;
    css();
    const b = document.createElement('div');
    b.className = 'po-esp-nova';
    b.title = t('novaTip');
    b.dataset.roleId = roleId;
    b._aoCriar = aoCriar;
    b.innerHTML = '<div class="po-esp-tile">+</div><small>' + esc(t('nova')) + '</small>';
    return b;
  };

  document.addEventListener('click', (ev) => {
    const b = ev.target && ev.target.closest && ev.target.closest('.po-esp-nova');
    if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    if (!souAdmin()) return;
    if (b._aoCriar) { abreJanela(null, b.dataset.roleId, b._aoCriar); return; }
    const slot = slots().find((x) => typeof selectedProjectSlotId !== 'undefined' && x.id === selectedProjectSlotId);
    abreJanela(slot ? slot.id : null, b.dataset.roleId);
  }, true);

  // ---------- resumo ----------
  function desenhaResumo() {
    const tot = document.getElementById('po-proj-total');
    if (!tot) return;
    const ancora = tot.closest('div') || tot.parentElement;
    let el = document.getElementById('po-esp-resumo');
    const itens = Object.values(ESP.resumo || {}).filter((r) => r.chapas > 0 || r.rolos > 0);
    const ativo = slots().some(slotUsaEspecial);
    if (!itens.length || !ativo) { if (el) el.remove(); return; }
    css();
    if (!el) {
      el = document.createElement('div');
      el.id = 'po-esp-resumo';
      if (ancora && ancora.parentElement) ancora.parentElement.insertBefore(el, ancora.nextSibling);
      else return;
    }
    el.innerHTML = '<b>★ ' + esc(t('resumo')) + '</b>'
      + itens.map((r) => '<div>' + esc(r.nome) + ': ' + r.chapas + ' ' + esc(t('chapas'))
        + (r.aprov ? ' (' + esc(t('aprov')) + ' ' + Math.round(r.aprov * 100) + '%)' : '')
        + ' · ' + r.rolos + ' ' + esc(t('rolos')) + '</div>'
        + (souAdmin() ? '<div class="po-esp-det">' + esc(t('usado')) + ' $' + r.usado.toFixed(2) + ' · ' + esc(t('sobra')) + ' $' + r.sobra.toFixed(2)
          + ' · ' + esc(t('seguro')) + ' $' + r.seguro.toFixed(2) + '</div>' : '')
        + (r.naoCabe ? '<div class="po-esp-err2">⚠ ' + r.naoCabe + ' ' + esc(t('naoCabe')) + '</div>' : '')
        + (r.semMotor ? '<div class="po-esp-err2">⚠ ' + esc(t('semMotor')) + '</div>' : '')).join('')
      + '<div class="po-esp-aviso">' + esc(t('aviso')) + '</div>';
  }

  // ---------- janela NOVA COR ----------
  function unidadeTela() { return ((document.getElementById('po-unit-select') || {}).value) || 'mm'; }
  function mmDe(txt) {
    const u = unidadeTela();
    try { if (typeof parseDimensionInput === 'function') { const v = parseDimensionInput(String(txt || ''), u); return v > 0 ? v : null; } } catch (e) { /* cai no número */ }
    const v = num(String(txt || '').replace(',', '.'));
    return v > 0 ? v : null;
  }
  function corMedia(file) {
    return new Promise((res) => {
      try {
        const img = new Image();
        img.onload = () => {
          try {
            const c = document.createElement('canvas'); c.width = 16; c.height = 16;
            const x = c.getContext('2d'); x.drawImage(img, 0, 0, 16, 16);
            const d = x.getImageData(0, 0, 16, 16).data;
            let r = 0, g = 0, b = 0, n = 0;
            for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
            const h = (v) => ('0' + Math.round(v / n).toString(16)).slice(-2);
            res('#' + h(r) + h(g) + h(b));
          } catch (e) { res('#cccccc'); }
        };
        img.onerror = () => res('#cccccc');
        img.src = URL.createObjectURL(file);
      } catch (e) { res('#cccccc'); }
    });
  }

  function abreJanela(slotId, roleId, aoCriar) {
    css();
    const velho = document.getElementById('po-esp-ov'); if (velho) velho.remove();
    const u = unidadeTela();
    const uTxt = (typeof unitAbbrev === 'function') ? unitAbbrev(u) : u;
    const ov = document.createElement('div');
    ov.id = 'po-esp-ov';
    ov.innerHTML = '<div id="po-esp-box" role="dialog" aria-modal="true">'
      + '<h3>' + esc(t('tit')) + '</h3><p class="po-esp-sub">' + esc(t('sub')) + '</p>'
      + '<label>' + esc(t('nome')) + '<input id="pe-nome" type="text" maxlength="80"></label>'
      + '<label>' + esc(t('textura')) + '<span class="pe-tex"><span id="pe-prev"></span><input id="pe-file" type="file" accept="image/*"></span></label>'
      + '<fieldset><legend>' + esc(t('chapa')) + '</legend><div class="pe-row">'
      + '<label>' + esc(t('comprimento')) + ' (' + esc(uTxt) + ')<input id="pe-h" type="text" inputmode="decimal"></label>'
      + '<label>' + esc(t('largura')) + ' (' + esc(uTxt) + ')<input id="pe-w" type="text" inputmode="decimal"></label>'
      + '<label>' + esc(t('espessura')) + '<select id="pe-e"><option value="19.5">19,5 mm (3/4″ EGGER)</option><option value="18">18 mm (plywood)</option></select></label></div>'
      + '<div class="pe-row"><label>' + esc(t('precoChapa')) + '<input id="pe-p" type="text" inputmode="decimal"></label>'
      + '<label>' + esc(t('veio')) + '<select id="pe-veio"><option value="0">' + esc(t('nao')) + '</option><option value="1">' + esc(t('sim')) + '</option></select></label></div></fieldset>'
      + '<fieldset><legend>' + esc(t('fita')) + '</legend><div class="pe-row">'
      + '<label>' + esc(t('precoRolo')) + '<input id="pe-rp" type="text" inputmode="decimal"></label>'
      + '<label>' + esc(t('metrosRolo')) + '<span class="pe-un"><input id="pe-rm" type="text" inputmode="decimal"><select id="pe-ru"><option value="m">m</option><option value="ft">ft</option></select></span></label></div></fieldset>'
      + '<p class="po-esp-calc">' + esc(t('calc')) + '</p>'
      + '<div class="pe-termo"><b>' + esc(t('termoTit')) + '</b><p>' + esc(t('termo')) + '</p>'
      + '<label>' + esc(t('assinatura')) + '<input id="pe-ass" type="text" maxlength="120"></label>'
      + '<label class="pe-ck"><input id="pe-ok" type="checkbox"> ' + esc(t('concordo')) + '</label></div>'
      + '<p id="pe-err" class="po-esp-err"></p>'
      + '<div class="pe-bts"><button type="button" id="pe-cancel" class="pe-sec">' + esc(t('cancelar')) + '</button>'
      + '<button type="button" id="pe-save">' + esc(t('salvar')) + '</button></div></div>';
    document.body.appendChild(ov);
    const $ = (id) => ov.querySelector('#' + id);
    // pés no seletor do rolo quando a tela está em polegada
    if (/^(in|ft|inch)/i.test(u)) $('pe-ru').value = 'ft';
    $('pe-file').addEventListener('change', () => {
      const f = $('pe-file').files && $('pe-file').files[0];
      $('pe-prev').innerHTML = f ? '<img src="' + URL.createObjectURL(f) + '" alt="">' : '';
    });
    $('pe-cancel').addEventListener('click', () => ov.remove());
    // clicar fora NÃO fecha (21/11, Matt perdeu o que tinha preenchido)
    ov.addEventListener('pointerdown', (e) => e.stopPropagation(), true);
    $('pe-nome').focus();

    $('pe-save').addEventListener('click', async () => {
      const err = $('pe-err'); err.textContent = '';
      const nome = $('pe-nome').value.trim();
      const file = $('pe-file').files && $('pe-file').files[0];
      const h = mmDe($('pe-h').value), w = mmDe($('pe-w').value);
      // espessura entra no motor (E das fórmulas: laterais, vãos, furação) e no lote do ERP
      const e = $('pe-e').value === '18' ? 18 : 19.5;
      const preco = num(String($('pe-p').value).replace(/[$\s]/g, '').replace(',', '.'));
      const rp = num(String($('pe-rp').value).replace(/[$\s]/g, '').replace(',', '.'));
      let rm = num(String($('pe-rm').value).replace(',', '.'));
      if ($('pe-ru').value === 'ft') rm = rm * 0.3048;
      const ass = $('pe-ass').value.trim();
      if (!nome) { err.textContent = t('errNome'); return; }
      if (!file) { err.textContent = t('errTex'); return; }
      if (!(h > 0) || !(w > 0)) { err.textContent = t('errChapa'); return; }
      // 28/12: 2750 × 1830 digitado com a tela em polegadas virou 69.850 × 46.482 mm (Milkshake)
      if (Math.max(h, w) > 4000 || Math.min(h, w) < 300) { err.textContent = t('errMedida').replace('{m}', Math.round(h) + ' × ' + Math.round(w) + ' mm').replace('{u}', uTxt); return; }
      if (!(preco > 0)) { err.textContent = t('errPreco'); return; }
      if (!(rp > 0) || !(rm > 0)) { err.textContent = t('errRolo'); return; }
      if (!ass || !$('pe-ok').checked) { err.textContent = t('errTermo'); return; }
      const bt = $('pe-save'); bt.disabled = true; bt.textContent = t('salvando');
      try {
        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
        const path = 'colors/especial-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.' + ext;
        const up = await supabaseClient.storage.from('textures').upload(path, file, { cacheControl: '3600', upsert: false });
        if (up.error) throw up.error;
        const url = supabaseClient.storage.from('textures').getPublicUrl(path).data.publicUrl;
        const hex = await corMedia(file);
        const { data, error } = await supabaseClient.rpc('admin_cria_cor_especial', { p: {
          name: nome, texture_url: url, swatch_hex: hex, has_grain: $('pe-veio').value === '1', thickness_mm: e,
          sheet_w_mm: Math.round(w * 10) / 10, sheet_h_mm: Math.round(h * 10) / 10, sheet_price: preco,
          roll_price: rp, roll_m: Math.round(rm * 100) / 100,
          terms_text: t('termo'), terms_name: ass
        } });
        if (error) {
          if (/admin_cria_cor_especial|could not find the function|is_special/i.test(error.message || '')) throw new Error(t('semMigration'));
          throw error;
        }
        const cor = Array.isArray(data) ? data[0] : data;
        if (!cor || !cor.id) throw new Error('?');
        ESP.lista.push(cor);
        ov.remove();
        if (aoCriar) { slots().forEach(injeta); await aoCriar(cor); return; }
        const slot = slots().find((x) => x.id === slotId);
        if (slot) {
          injeta(slot);
          if (roleId && typeof updateProjectSlotColor === 'function') updateProjectSlotColor(slot, roleId, cor);
        }
        if (typeof renderProjectConfigPanel === 'function') window.renderProjectConfigPanel();
      } catch (ex) {
        err.textContent = t('errBanco') + ((ex && ex.message) || String(ex));
        bt.disabled = false; bt.textContent = t('salvar');
      }
    });
  }

  function css() {
    if (document.getElementById('po-esp-css')) return;
    const s = document.createElement('style'); s.id = 'po-esp-css';
    s.textContent = ''
      // painel antigo: quadradinho de 44 px como as cores
      + '.po-esp-nova{display:inline-flex;flex-direction:column;align-items:center;vertical-align:top;cursor:pointer;color:#5a4632;line-height:1}'
      + '.po-esp-nova .po-esp-tile{width:44px;height:44px;box-sizing:border-box;border:1.5px dashed #8a7a66;border-radius:6px;background:#faf7f2;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:600}'
      + '.po-esp-nova small{font-size:9px;margin-top:3px;text-align:center}'
      + '.po-esp-nova:hover .po-esp-tile{background:#f1e9dd}'
      // Seletor B (portal-70): mesmo tamanho dos cartões da grade, nome embaixo
      + '.psb-bd .po-esp-nova{display:flex;width:auto;gap:6px}'
      + '.psb-bd .po-esp-nova .po-esp-tile{width:100%;height:auto;aspect-ratio:1.3;border-radius:12px;font-size:30px;font-weight:400;color:#8a7a66}'
      + '.psb-bd .po-esp-nova small{font-size:12.5px;font-weight:600;margin:0;color:#1d1b18}'
      + '.po-esp-sw{position:relative}'
      + '.po-esp-star{position:absolute;top:-5px;right:-5px;z-index:2;background:#b45309;color:#fff;font-size:10px;font-weight:400;line-height:16px;width:16px;height:16px;border-radius:50%;text-align:center;pointer-events:none;box-shadow:0 0 0 2px #fff}'
      + '#po-esp-resumo{margin:6px 0 0;padding:7px 9px;border-radius:6px;background:#fff7ed;border:1px solid #f3d3a8;font-size:12px;color:#5a3d1a}'
      + '#po-esp-resumo .po-esp-aviso{margin-top:3px;color:#9a5b13;font-size:11px}#po-esp-resumo .po-esp-err2{color:#b3261e;font-size:11px}#po-esp-resumo .po-esp-det{color:#7a5a32;font-size:11px}'
      + '#po-esp-ov{position:fixed;inset:0;background:rgba(20,16,12,.45);z-index:100000;display:flex;align-items:center;justify-content:center}'
      + '#po-esp-box{background:#fff;border-radius:10px;padding:18px 20px;width:min(560px,94vw);max-height:92vh;overflow:auto;font:13px/1.4 system-ui,sans-serif;color:#2b2520;box-shadow:0 10px 40px rgba(0,0,0,.25)}'
      + '#po-esp-box h3{margin:0 0 2px;font-size:17px}#po-esp-box .po-esp-sub{margin:0 0 10px;color:#7a7065;font-size:12px}'
      + '#po-esp-box label{display:block;margin:6px 0;font-weight:600;font-size:12px}'
      + '#po-esp-box input[type=text],#po-esp-box select{display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:6px 8px;border:1px solid #d6cdc1;border-radius:5px;font:13px system-ui,sans-serif}'
      + '#po-esp-box fieldset{border:1px solid #ece5db;border-radius:6px;margin:8px 0;padding:4px 10px 6px}#po-esp-box legend{font-weight:700;font-size:12px;padding:0 4px}'
      + '#po-esp-box .pe-row{display:flex;gap:10px}#po-esp-box .pe-row>label{flex:1}'
      + '#po-esp-box .pe-un{display:flex;gap:6px}#po-esp-box .pe-un input{flex:1}#po-esp-box .pe-un select{width:64px}'
      + '#po-esp-box .pe-tex{display:flex;align-items:center;gap:10px;margin-top:3px;font-weight:400}#pe-prev img{width:54px;height:54px;object-fit:cover;border-radius:5px;border:1px solid #d6cdc1}'
      + '#po-esp-box .po-esp-calc{font-size:11.5px;color:#5a4632;background:#f7f3ed;border-radius:5px;padding:6px 8px}'
      + '#po-esp-box .pe-termo{border:1px solid #f3d3a8;background:#fff7ed;border-radius:6px;padding:8px 10px;margin-top:8px}#po-esp-box .pe-termo p{margin:4px 0;font-size:12px}'
      + '#po-esp-box .pe-ck{display:flex;align-items:center;gap:6px;font-weight:600}'
      + '#po-esp-box .po-esp-err{color:#b3261e;min-height:16px;margin:6px 0 0}'
      + '#po-esp-box .pe-bts{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}'
      + '#po-esp-box button{background:#5a4632;color:#fff;border:0;border-radius:6px;padding:8px 16px;cursor:pointer;font-weight:600}#po-esp-box button.pe-sec{background:#ece5db;color:#2b2520}#po-esp-box button:disabled{opacity:.6}';
    document.head.appendChild(s);
  }

  embrulha();
  // admin carrega a lista ao abrir; os outros não precisam (só veem as do projeto)
  const tenta = (n) => {
    if (window.LEGNO_IS_ADMIN === true) { carregaLista().then(() => { try { if (typeof selectedProjectSlotId !== 'undefined' && selectedProjectSlotId != null) window.renderProjectConfigPanel(); } catch (e) { /* ok */ } }); return; }
    if (n > 0) setTimeout(() => tenta(n - 1), 1500);
  };
  tenta(20);
})();
