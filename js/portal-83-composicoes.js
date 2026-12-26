// ==========================================================================
// COMPOSIÇÕES PRONTAS (2026-12-25) — Matt: "criar vários modelos prontos de
// painel de TV pros usuários poderem esticarem e editarem conforme querem.
// Hall de entrada, painéis de TV, buffet com painéis pra dining room…
// separados certinho nas abas pra não confundir" / "poder dois cliques e
// mudar algum módulo da composição" / "entra em cada aba do room".
//
// · Dados: js/composicoes-dados.js (window.LEGNO_COMPOSICOES) = RECEITAS em mm
//   com módulos de verdade do catálogo. Preço, peças e furos são calculados ao
//   inserir. Banheiro liga a bancada de pedra do portal (portal-30), decorativa.
// · Janela "+ Módulo": aba "Composições" dentro de Living Rooms, Hall Entrance
//   e Dining Rooms (as duas últimas não tinham módulo nenhum: a aba da família
//   aparece por causa das composições).
// · Inserir = LegnoFavoritos.insert (portal-39), entra como GRUPO.
// · slot.compFixo ({ w, h, livre }): só existe em peça de composição. w/h =
//   não estica nesse sentido quando estica o conjunto; livre = peça solta por
//   cima do painel (TV, quadro, decoração): só acompanha o centro. Quem usa é
//   o portal-59. Salvo em comp_fixo (portal-08/09).
// · Dois cliques num módulo da composição = seleciona SÓ ele (painel, setas,
//   Construtor, ⇄ trocar). Dois cliques de novo = a porta/peça dele. Clicar
//   fora sai; clicar na composição de novo pega o conjunto.
// · SO_ADMIN: em teste. Pra liberar pra todos, trocar pra false.
// ==========================================================================
(function () {
  const SO_ADMIN = true;
  const FAMILIAS = ['Living Rooms', 'Hall Entrance', 'Dining Rooms', 'Vanities'];
  const TX = {
    pt: { aba: 'Composições', hint: 'Dois cliques num módulo pra mudar só ele.', carregando: 'Montando…', erro: 'Não consegui inserir: ', mod: '{{n}} peças' },
    en: { aba: 'Compositions', hint: 'Double-click a cabinet to change only that one.', carregando: 'Building…', erro: 'Could not insert: ', mod: '{{n}} items' },
    es: { aba: 'Composiciones', hint: 'Doble clic en un módulo para cambiar solo ese.', carregando: 'Armando…', erro: 'No se pudo insertar: ', mod: '{{n}} piezas' }
  };
  const T = (k) => { let l = 'pt'; try { l = String(I18n.getLanguage() || 'pt').slice(0, 2); } catch (e) { /* pt */ } return (TX[l] || TX.pt)[k]; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dados = () => (Array.isArray(window.LEGNO_COMPOSICOES) ? window.LEGNO_COMPOSICOES : []);
  const pode = () => !SO_ADMIN || window.LEGNO_IS_ADMIN === true;

  // ---------------- dois cliques: entrar na composição ----------------
  let dentroId = null; // group_id em que o usuário está editando módulo a módulo
  const ehComp = (s) => !!(s && s.group_id && s.compFixo);
  function entra(slot) {
    if (!ehComp(slot) || dentroId === slot.group_id) return false;
    dentroId = slot.group_id;
    selectProjectSlot(slot.id);
    return true;
  }
  const dentro = (slot) => !!(slot && dentroId && slot.group_id === dentroId);
  if (typeof selectProjectSlot === 'function' && typeof deselectProjectSlot === 'function') {
    const origSel = selectProjectSlot;
    // eslint-disable-next-line no-global-assign
    selectProjectSlot = function (id) {
      const s = projectSlots.find((x) => x.id === id);
      if (!dentro(s)) { dentroId = null; return origSel.apply(this, arguments); }
      // Mesmo caminho da seleção normal, com o módulo fora do grupo só durante
      // a chamada: contorno, painel, setas e barrinha saem os do MÓDULO.
      const g = s.group_id;
      s.group_id = null;
      try { return origSel.apply(this, arguments); } finally { s.group_id = g; }
    };
    const origDes = deselectProjectSlot;
    // eslint-disable-next-line no-global-assign
    deselectProjectSlot = function () { dentroId = null; return origDes.apply(this, arguments); };
  }
  window.LegnoComp = { entra, dentro };

  // ---------------- receita -> módulos do projeto ----------------
  const MOD = {
    gola: 'niche.34.top3.bot0.back', gola_pe: 'niche.34.top3.toe45.back', caixa: 'niche.34.top0.bot0.back', caixa_pe: 'niche.34.top0.toe45.back',
    ripado: 'Panel Slats Vertical Wall', liso: 'Panel Vertical Wall', prat: 'Painel 1 1/2 · Horizontal',
    h: 'Painel 3/4 · Horizontal', v: 'Painel 3/4 · Vertical', hp: 'Painel 3/4 · Horizontal no Plano', vp: 'Painel 3/4 · Vertical no Plano',
    regua: 'Filler 3/4 · Vertical', filler: 'Filler 3/4 · Vertical no Plano'
  };
  const PUX_ALTO = 'Rovero — alça 320 mm black', PUX = 'Rovero — alça 160 mm black';
  const achaMod = (m) => { const k = MOD[m] || m; return allModules.find((x) => x.slug === k) || allModules.find((x) => x.name === k && !x.oculto_catalogo) || null; };
  let agregados = null;
  async function carregaAgregados() {
    if (agregados) return agregados;
    const { data, error } = await supabaseClient.from('accessory_types').select('id,slug,name,active');
    if (error) throw error;
    const slug = (s) => (data.find((a) => a.slug === s && a.active) || {}).id, nome = (n) => (data.find((a) => a.name === n && a.active) || {}).id;
    agregados = { DR: 'b5b89bdf-fd6e-4a6d-b794-37cbbf4bac45', LD: nome('Lateral Divisoria'), PR: slug('prat_regulavel'), CB: slug('cabide'), PF: slug('prat_fixa'), PG: slug('porta_giro_externa'), PX: slug('painel_fixo') };
    return agregados;
  }
  let puxadores = null;
  async function carregaPuxadores() {
    if (puxadores) return puxadores;
    const { data } = await supabaseClient.from('purchased_items').select('id,name').in('name', [PUX, PUX_ALTO]);
    puxadores = {}; (data || []).forEach((p) => { puxadores[p.name] = p.id; });
    return puxadores;
  }
  const novoId = () => ((window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'n' + Date.now() + Math.random().toString(16).slice(2));
  const no = (n, A) => ({
    id: novoId(), splitAxis: n.a || null, splitAcc: n.s ? A[n.s] : null, sizeMode: n.z != null ? 'fixed' : 'fill', sizeValue: n.z != null ? n.z : null,
    content: n.c ? { acc: A[n.c], params: n.q ? { quantidade: n.q } : {} } : null, fronts: n.f ? [{ to: null, acc: A[n.f], from: null, params: {} }] : [],
    params: {}, locked: false, children: (n.k || []).map((x) => no(x, A))
  });
  const nomePapel = (id) => ((colorRolesCache || []).find((r) => String(r.id) === String(id)) || {}).name || '';
  function pinta(slot, p) {
    const cor = { 'Caixa': p.c[0], 'Painel': p.c[0], 'Porta/Frente': p.c[1] || p.c[0] };
    const op = slot.colorOptionsByRole || {}, todas = [].concat(...Object.values(op).map((l) => l || []));
    new Set([...Object.keys(op), ...Object.keys(slot.colorsByRole || {})]).forEach((rid) => {
      const quer = cor[nomePapel(rid)]; if (!quer) return;
      const c = (op[rid] || []).find((x) => x.name === quer) || todas.find((x) => x.name === quer);
      if (c) applyColorToProjectSlot(slot, rid, c);
    });
    if (p.n) {
      const fundo = (slot.pieces || []).find((x) => x.position_role === 'back'), c = todas.find((x) => x.name === p.n);
      if (fundo && c) slot.pieceColorOverrides = Object.assign({}, slot.pieceColorOverrides, { [fundo.id]: { [fundo.color_role_id]: c } });
    }
  }
  function acende(slot, L) {
    const pecas = projectLedPecasElegiveis(slot).map((x) => x.p), novo = {};
    const vol = (q) => q.width_mm * q.height_mm * q.depth_mm;
    L.forEach(([papel, face, pos, sentido, margem]) => {
      const alvo = papel === 'prat' ? pecas.filter((q) => /prateleira/i.test(q.reference || ''))
        : papel === 'maior' ? pecas.slice().sort((a, b) => vol(b) - vol(a)).slice(0, 1) : pecas.filter((q) => q.position_role === papel);
      alvo.forEach((q) => {
        const l = ledLinhaPadrao(q, null);
        if (sentido) l.orientacao = sentido;
        l.face = (face === 'A' || face === 'B') ? face : ledFaceDoBotao(q, face);
        l.pos_mm = sentido ? pos : ledPosGravar(q, l, pos);
        if (margem) { l.margem_ini_mm = margem; l.margem_fim_mm = margem; }
        const c = ledConfigDaLinha(l), av = ledAvaliar(c, q);
        if (av.erro) console.warn('[composições] LED', slot.module.name, papel, av.erro);
        else (novo[q.piece_id] = novo[q.piece_id] || []).push(c);
      });
    });
    slot.ledConfigs = novo;
  }
  async function insere(c) {
    const [A, PX] = await Promise.all([carregaAgregados(), carregaPuxadores(), typeof ensureAccessoryCatalog === 'function' ? ensureAccessoryCatalog() : null, ensureProjectDoorModels()]);
    const receita = c.monta(), falta = [], cfgs = [];
    receita.forEach((p, i) => {
      const m = achaMod(p.m);
      if (!m) { falta.push(p.m); return; }
      cfgs.push({
        module_id: m.id, wall_index: 0, x_mm: p.x, floor_height_mm: p.y || 0, fine_offset_z_mm: p.z || 0,
        width_mm: p.w || m.width_default_mm, height_mm: p.h || m.height_default_mm, depth_mm: p.d || m.depth_default_mm,
        layout: p.t ? no(p.t, A) : null, comp_fixo: Object.assign({ _i: i }, p.fx || {})
      });
    });
    if (falta.length) console.warn('[composições] sem módulo no catálogo:', falta.join(', '));
    const jaTinha = projectSlots.map((s) => s.id);
    const vidro = (projectDoorModelsCache || []).find((x) => /alumin/i.test(x.name + ' ' + x.slug));
    return window.LegnoFavoritos.insert({
      name: c.name, slots: cfgs,
      depois: async (novos) => {
        // módulo do catálogo (vanity) entra com o interior de fábrica: portas e gavetas
        for (const s of novos) { const p = receita[s.compFixo._i]; if (!s.layout && !MOD[p.m] && !s.module.is_decoration) await applyProjectFactoryLayout(s); }
        novos.forEach((s) => { if (s.layout) rebuildProjectSlotLayoutPieces(s); }); // interior já montado antes de pintar e acender
        for (const s of novos) {
          const p = receita[s.compFixo._i];
          delete s.compFixo._i;
          try {
            if (p.vid && vidro) await setProjectSlotDoorModel(s, vidro.id, { lote: true });
            if (p.c) pinta(s, p);
            if (p.led) acende(s, p.led);
            if (!s.module.is_decoration && !/^gola/.test(p.m) && projectSlotHasFronts(s)) {
              const item = PX[p.h > 1500 ? PUX_ALTO : PUX];
              if (item) s.handle = { itemId: item, doorPos: 'auto', drawerPos: 'center' };
            }
            recomputeProjectSlotPricing(s);
          } catch (e) { console.error('[composições]', p.m, e); }
        }
        // Painel de TV, hall e buffet já têm tampo próprio: a pedra do projeto não entra por cima
        if (!c.bancada && typeof bancadaCfg === 'function' && bancadaCfg() && projectBancada) {
          projectBancada.excluidos = [...new Set([...(projectBancada.excluidos || []), ...novos.map((s) => s.id)])];
          banCache.chave = null;
        }
        // Pedra decorativa do banheiro: só liga se o projeto ainda não tem bancada, e só nesta composição
        if (c.bancada && typeof bancadaNormaliza === 'function' && !bancadaCfg()) {
          projectBancada = bancadaNormaliza({ ativo: true, pedra: c.bancada, excluidos: jaTinha });
          banCache.chave = null;
          if (typeof atualizaBotaoBancada === 'function') atualizaBotaoBancada();
        }
      }
    });
  }
  window.LegnoComp.insere = (id) => { const c = dados().find((x) => x.id === id); return c ? insere(c) : null; };

  // ---------------- aba na janela "+ Módulo" ----------------
  if (typeof renderProjectSearchModalFilterBars !== 'function' || typeof renderProjectSearchModalGrid !== 'function') return;
  let famOn = null; // nome da família com a aba Composições aberta
  const famDe = (nome) => (familiesCacheList || []).find((f) => f.name === nome);
  const tem = (nome) => dados().some((c) => c.fam === nome);
  function pilula(txt, ativa, fn, cls) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'po-tab-pill ' + cls + (ativa ? ' active' : ''); b.textContent = txt;
    b.addEventListener('click', fn);
    return b;
  }
  function refaz() { renderProjectSearchModalFilterBars(); renderProjectSearchModalGrid(); }
  const origBars = renderProjectSearchModalFilterBars;
  // eslint-disable-next-line no-global-assign
  renderProjectSearchModalFilterBars = function () {
    const r = origBars.apply(this, arguments);
    try { barras(); } catch (e) { console.warn('[composições] abas', e); }
    return r;
  };
  function barras() {
    const fam = document.getElementById('po-proj-search-filter-family');
    const cat = document.getElementById('po-proj-search-filter-category');
    const sub = document.getElementById('po-proj-search-filter-subcategory');
    if (!fam || !cat || !pode() || !dados().length) return;
    if (!fam._compCap) {
      fam._compCap = true;
      fam.addEventListener('click', (e) => { const p = e.target.closest('.po-tab-pill'); if (p && !p.classList.contains('po-comp-fam')) famOn = null; }, true);
      cat.addEventListener('click', (e) => { const p = e.target.closest('.po-tab-pill'); if (p && !p.classList.contains('po-comp-cat')) famOn = null; }, true);
    }
    // Família sem módulo no catálogo (Hall Entrance, Dining Rooms): a aba nasce aqui
    const pills = () => Array.from(fam.querySelectorAll('.po-tab-pill'));
    let ultima = pills().find((p) => p.textContent === FAMILIAS[0]) || null;
    FAMILIAS.forEach((nome) => {
      if (!tem(nome)) return;
      let p = pills().find((x) => x.textContent === nome);
      if (!p) {
        p = pilula(nome, famOn === nome, () => { famOn = nome; refaz(); }, 'po-comp-fam');
        fam.insertBefore(p, ultima ? ultima.nextSibling : fam.lastElementChild);
      }
      ultima = p;
    });
    if (famOn) {
      pills().forEach((p) => p.classList.toggle('active', p.textContent === famOn));
      if (sub) { sub.innerHTML = ''; sub.style.display = 'none'; }
    }
    // 2ª fileira: "Composições" vem primeiro
    const atual = famOn || ((familiesCacheList || []).find((f) => f.id === projSearchModalFamilyId) || {}).name;
    if (!tem(atual)) return;
    const f = famDe(atual);
    if (famOn && !(f && f.id === projSearchModalFamilyId)) cat.innerHTML = '';
    if (famOn) cat.querySelectorAll('.po-tab-pill').forEach((p) => p.classList.remove('active'));
    cat.style.display = '';
    cat.insertBefore(pilula(T('aba'), !!famOn, () => { famOn = atual; refaz(); }, 'po-comp-cat'), cat.firstChild);
  }
  const origGrid = renderProjectSearchModalGrid;
  // eslint-disable-next-line no-global-assign
  renderProjectSearchModalGrid = function () {
    if (!famOn || !pode()) return origGrid.apply(this, arguments);
    const grid = document.getElementById('po-proj-search-modal-grid');
    if (!grid) return undefined;
    grid.innerHTML = '<div class="po-comp-hint">' + esc(T('hint')) + '</div>';
    const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
    dados().filter((c) => c.fam === famOn).forEach((c) => {
      if (!c._n) {
        const l = c.monta().filter((p) => !(p.fx && p.fx.livre && !MOD[p.m]));
        c._n = l.length; c._w = Math.max(...l.map((p) => p.x + p.w)) - Math.min(...l.map((p) => p.x)); c._h = Math.max(...l.map((p) => p.y + p.h));
      }
      const card = document.createElement('div');
      card.className = 'po-proj-library-card po-comp-card';
      card.title = c.name;
      card.innerHTML = '<img src="' + esc(c.thumb) + '" alt="" loading="lazy"/>'
        + '<div class="po-proj-library-card-name">' + esc(c.name) + '</div>'
        + '<div class="po-proj-library-card-dims">' + esc(formatDimension(c._w, unit) + ' x ' + formatDimension(c._h, unit)) + ' · ' + esc(T('mod').replace('{{n}}', c._n)) + '</div>';
      card.addEventListener('click', async () => {
        if (card._busy) return;
        card._busy = true; card.classList.add('busy'); card.setAttribute('data-msg', T('carregando'));
        try {
          if (typeof projectReplaceSlotId !== 'undefined') projectReplaceSlotId = null;
          if (typeof pushProjectUndoState === 'function') pushProjectUndoState();
          const ok = await insere(c);
          if (ok) closeProjectSearchModal();
        } catch (e) {
          console.error('[composições]', e);
          alert(T('erro') + ((e && e.message) || e));
        } finally { card._busy = false; card.classList.remove('busy'); }
      });
      grid.appendChild(card);
    });
    return undefined;
  };
  const st = document.createElement('style');
  st.textContent = '.po-comp-hint{grid-column:1/-1;width:100%;font-size:13px;color:#5b616e}'
    + '.po-comp-card{position:relative}.po-comp-card img{width:100%;height:auto;aspect-ratio:4/3;object-fit:contain;background:#fff;border-radius:6px}'
    + '.po-comp-card.busy{pointer-events:none}.po-comp-card.busy::after{content:attr(data-msg);position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.82);font-weight:700;border-radius:8px}';
  document.head.appendChild(st);
})();
