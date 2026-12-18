// portal-50-boas-vindas.js — Boas-vindas do 1º acesso (2026-11-25, migration 349)
//
// Matt: "antes da pessoa clicar em qualquer coisa abrir uma tela pedindo o
// telefone, nome, empresa, endereço... salva no banco" + "subir um projeto de
// uma cozinha como exemplo, com um rápido tutorial em vídeo" + "a cozinha
// montada na abertura é só pra usuários novos, primeira vez entrando".
//
// Ordem no login (cada etapa espera a anterior sumir):
//   1. Termos de privacidade (data-terms.js, #dt-ov, z 4000) — já existia.
//   2. Cadastro obrigatório (#bv-ov, z 3900): nome, telefone, empresa
//      (ou "sou homeowner"), endereço. Sem fechar por fora; só "Sair".
//      Quem vê: novos E antigos sem esses dados. Fora: admin e vendedor
//      criado pelo dealer (decidido no banco, my_onboarding()).
//   3. SÓ USUÁRIO NOVO (criado depois da 349): copia a cozinha de exemplo
//      (my_onboarding_copy_example) e abre no Projetos.
//   4. SÓ USUÁRIO NOVO: vídeo tutorial (#bv-vid), na língua do portal:
//      assets/tutorial/tutorial-<en|pt|es>.mp4. Sem o arquivo, pula.
// Botão "Vídeo tutorial" no grupo HELP da barra do projeto, pra todo mundo.
//
// Sem a 349 rodada: my_onboarding dá erro → nada aparece, ninguém trava.
// Desligar: localStorage.legno_boasvindas_off = '1'.
// Admin escolhe a cozinha modelo: LegnoBoasVindas.definirExemplo() com o
// projeto aberto (ou o botão "Usar como exemplo" que aparece pro admin).
(function () {
  'use strict';
  if (window.LegnoBoasVindas) return;
  try { if (localStorage.getItem('legno_boasvindas_off') === '1') return; } catch (e) { /* ok */ }

  const TXT = {
    en: {
      t: 'Welcome to Legno! Tell us about you',
      sub: 'We need this once so we can serve you and prepare your quotes.',
      name: 'Full name', phone: 'Phone', company: 'Company',
      homeowner: "I'm a homeowner (no company)",
      line1: 'Address', line2: 'Suite / unit (optional)', city: 'City', state: 'State', zip: 'ZIP code',
      go: 'Continue', out: 'Sign out', saving: 'Saving…',
      e_name: 'Please type your full name.', e_phone: 'Please type a valid phone number.',
      e_company: 'Please type your company (or check "homeowner").', e_address: 'Please fill in the address, city, state and ZIP code.',
      e_gen: 'Could not save. Try again.',
      loading_ex: 'Opening your example kitchen…',
      vid_t: 'Quick tour — 2 minutes', vid_skip: 'Skip', vid_close: 'Start designing',
      vid_btn: 'Tutorial videos', vid_btn_t: 'Choose a tutorial video to watch',
      ex_btn: 'Use as example', ex_q: 'Make THIS saved project the example kitchen that every NEW user gets?', ex_ok: 'Done: new users will get this project.', ex_need: 'Save the project first.'
    },
    pt: {
      t: 'Bem-vindo à Legno! Conte quem é você',
      sub: 'Pedimos só uma vez, pra te atender e preparar seus orçamentos.',
      name: 'Nome completo', phone: 'Telefone', company: 'Empresa',
      homeowner: 'Sou dono(a) do imóvel (sem empresa)',
      line1: 'Endereço', line2: 'Complemento (opcional)', city: 'Cidade', state: 'Estado', zip: 'CEP / ZIP',
      go: 'Continuar', out: 'Sair', saving: 'Salvando…',
      e_name: 'Digite seu nome completo.', e_phone: 'Digite um telefone válido.',
      e_company: 'Digite sua empresa (ou marque "dono do imóvel").', e_address: 'Preencha endereço, cidade, estado e CEP.',
      e_gen: 'Não deu pra salvar. Tente de novo.',
      loading_ex: 'Abrindo sua cozinha de exemplo…',
      vid_t: 'Tour rápido — 2 minutos', vid_skip: 'Pular', vid_close: 'Começar a projetar',
      vid_btn: 'Vídeos tutoriais', vid_btn_t: 'Escolha um vídeo tutorial pra assistir',
      ex_btn: 'Usar como exemplo', ex_q: 'Usar ESTE projeto salvo como a cozinha de exemplo que todo usuário NOVO recebe?', ex_ok: 'Pronto: usuários novos vão receber este projeto.', ex_need: 'Salve o projeto primeiro.'
    },
    es: {
      t: '¡Bienvenido a Legno! Cuéntanos quién eres',
      sub: 'Lo pedimos una sola vez, para atenderte y preparar tus cotizaciones.',
      name: 'Nombre completo', phone: 'Teléfono', company: 'Empresa',
      homeowner: 'Soy propietario(a) de la casa (sin empresa)',
      line1: 'Dirección', line2: 'Apto / suite (opcional)', city: 'Ciudad', state: 'Estado', zip: 'Código postal',
      go: 'Continuar', out: 'Salir', saving: 'Guardando…',
      e_name: 'Escribe tu nombre completo.', e_phone: 'Escribe un teléfono válido.',
      e_company: 'Escribe tu empresa (o marca "propietario").', e_address: 'Completa dirección, ciudad, estado y código postal.',
      e_gen: 'No se pudo guardar. Intenta de nuevo.',
      loading_ex: 'Abriendo tu cocina de ejemplo…',
      vid_t: 'Recorrido rápido — 2 minutos', vid_skip: 'Saltar', vid_close: 'Empezar a diseñar',
      vid_btn: 'Videos tutoriales', vid_btn_t: 'Elige un video tutorial para ver',
      ex_btn: 'Usar como ejemplo', ex_q: '¿Usar ESTE proyecto guardado como la cocina de ejemplo que recibe todo usuario NUEVO?', ex_ok: 'Listo: los usuarios nuevos recibirán este proyecto.', ex_need: 'Guarda el proyecto primero.'
    }
  };
  function lang() { let l = 'en'; try { if (typeof I18n !== 'undefined' && I18n.getLanguage) l = String(I18n.getLanguage()).slice(0, 2); } catch (e) { /* en */ } return TXT[l] ? l : 'en'; }
  function T(k) { return TXT[lang()][k] || TXT.en[k] || k; }
  function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const temTermos = () => !!document.getElementById('dt-ov');
  const ehAdmin = () => window.LEGNO_IS_ADMIN === true;

  function css() {
    if (document.getElementById('bv-css')) return;
    const s = document.createElement('style'); s.id = 'bv-css';
    s.textContent = [
      '#bv-ov{position:fixed;inset:0;z-index:3900;background:rgba(20,17,13,.66);display:flex;align-items:center;justify-content:center;padding:16px}',
      '#bv-ov .bv-box{background:#fff;color:#2a241d;border-radius:14px;width:min(560px,100%);max-height:94vh;overflow:auto;padding:26px 28px;box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:inherit}',
      '#bv-ov h3{margin:0 0 4px;font-size:22px;color:#5b3b22}',
      '#bv-ov .bv-sub{margin:0 0 18px;color:#6b6157;font-size:14px}',
      '#bv-ov .bv-g{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px}',
      '#bv-ov .bv-g .bv-w{grid-column:1/-1}',
      '#bv-ov label.bv-f{display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:600;color:#4a4038}',
      '#bv-ov label.bv-f input{width:100%;box-sizing:border-box;padding:9px 11px;border:1px solid #d6cbbd;border-radius:8px;font-size:14.5px;font-weight:400;color:#2a241d;background:#fff}',
      '#bv-ov label.bv-f input:focus{outline:2px solid #8a5a33;border-color:#8a5a33}',
      '#bv-ov label.bv-f select{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #d6cbbd;border-radius:8px;font-size:14px;font-weight:400;color:#2a241d;background:#fff}',
      '#bv-ov .bv-pref{margin-top:16px;padding-top:12px;border-top:1px solid #eee4d8}',
      '#bv-ov .bv-pref>b{display:block;font-size:13px;color:#5b3b22;margin-bottom:8px}',
      '#bv-ov .bv-g3{grid-template-columns:1fr 1fr 1fr}',
      '#bv-ov label.bv-f input:disabled{background:#f3efe9;color:#8a8076}',
      '#bv-ov label.bv-chk{grid-column:1/-1;display:flex;align-items:center;gap:8px;font-size:13px;color:#4a4038;cursor:pointer}',
      '#bv-ov label.bv-chk input{width:auto;margin:0}',
      '#bv-ov .bv-err{color:#b3261e;font-size:13px;min-height:18px;margin:12px 0 0}',
      '#bv-ov .bv-acts{display:flex;justify-content:space-between;align-items:center;margin-top:14px}',
      '#bv-ov .bv-out{background:none;border:0;color:#6b6157;text-decoration:underline;cursor:pointer;font-size:13px;padding:6px}',
      '#bv-ov .bv-go{background:#8a5a33;color:#fff;border:0;border-radius:9px;padding:11px 26px;font-size:15px;font-weight:700;cursor:pointer}',
      '#bv-ov .bv-go:disabled{opacity:.55;cursor:default}',
      '@media (max-width:520px){#bv-ov .bv-g{grid-template-columns:1fr}}',
      '#bv-msg{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:3850;background:#2a241d;color:#fff;padding:11px 20px;border-radius:24px;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.3)}',
      '#bv-vid{position:fixed;inset:0;z-index:3800;background:rgba(15,12,9,.82);display:flex;align-items:center;justify-content:center;padding:16px}',
      '#bv-vid .bv-vbox{background:#1d1915;border-radius:14px;width:min(1100px,100%);padding:14px 16px 16px;box-shadow:0 24px 60px rgba(0,0,0,.5)}',
      '#bv-vid .bv-vhead{display:flex;justify-content:space-between;align-items:center;color:#f3ece3;margin:0 2px 10px;font-size:16px;font-weight:700}',
      '#bv-vid video{width:100%;max-height:76vh;border-radius:8px;background:#000;display:block}',
      '#bv-vid .bv-vacts{display:flex;justify-content:flex-end;gap:10px;margin-top:12px}',
      '#bv-vid button{border:0;border-radius:9px;padding:9px 18px;font-size:14px;font-weight:700;cursor:pointer}',
      '#bv-vid .bv-skip{background:transparent;color:#cfc4b6;text-decoration:underline}',
      '#bv-vid .bv-start{background:#8a5a33;color:#fff}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function mensagem(txt) {
    let m = document.getElementById('bv-msg');
    if (!txt) { if (m) m.remove(); return; }
    css();
    if (!m) { m = document.createElement('div'); m.id = 'bv-msg'; document.body.appendChild(m); }
    m.textContent = txt;
  }

  // ---------- 2. Cadastro obrigatório ----------
  // Preferências (Matt, 25/11: "aproveitar e colocar língua, unidade de medida
  // e peso"). São os MESMOS seletores do menu ⚙ da barra: mudar aqui = mudar lá.
  const UNIT_KEY = 'legno_dim_unit';
  const UNITS = [['in', 'in (1/32")'], ['ft', 'ft'], ['mm', 'mm'], ['cm', 'cm'], ['m', 'm']];
  const PREF_TXT = {
    en: { pref: 'Preferences', lang: 'Language', unit: 'Measurements', weight: 'Weight' },
    pt: { pref: 'Preferências', lang: 'Idioma', unit: 'Medidas', weight: 'Peso' },
    es: { pref: 'Preferencias', lang: 'Idioma', unit: 'Medidas', weight: 'Peso' }
  };
  const P = (k) => (PREF_TXT[lang()] || PREF_TXT.en)[k];
  const unitAtual = () => (document.getElementById('po-unit-select') || {}).value || 'in';
  const pesoAtual = () => (document.getElementById('po-weight-unit-select') || {}).value || 'lb';
  function aplicaSelect(id, v) {
    const s = document.getElementById(id);
    if (!s || !v || s.value === v) return;
    s.value = v;
    s.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function aplicaPrefs(l, u, w) {
    if (l && l !== lang() && typeof I18n !== 'undefined' && I18n.setLanguage) {
      I18n.setLanguage(l);
      const ls = document.getElementById('po-lang-select'); if (ls) ls.value = l;
    }
    aplicaSelect('po-unit-select', u);
    aplicaSelect('po-weight-unit-select', w);
  }
  // A unidade de medida não ficava salva (voltava pra polegada a cada
  // recarga). Agora fica, igual ao peso.
  function lembraUnidade() {
    const s = document.getElementById('po-unit-select');
    if (!s || s.dataset.bvUnit) return;
    s.dataset.bvUnit = '1';
    let salva = null; try { salva = localStorage.getItem(UNIT_KEY); } catch (e) { /* ok */ }
    if (salva && UNITS.some((x) => x[0] === salva) && salva !== s.value) aplicaSelect('po-unit-select', salva);
    s.addEventListener('change', () => { try { localStorage.setItem(UNIT_KEY, s.value); } catch (e) { /* ok */ } });
  }

  function pedeCadastro(known) {
    return new Promise((resolve) => {
      css();
      const k = Object.assign({}, known || {});
      if (!k._lang) k._lang = lang();
      if (!k._unit) k._unit = unitAtual();
      if (!k._weight) {
        let w = null; try { w = localStorage.getItem('legno_weight_unit'); } catch (e) { /* ok */ }
        k._weight = w || 'lb';   // EUA: libra por padrão no 1º acesso
      }
      const velho = document.getElementById('bv-ov'); if (velho) velho.remove();
      const ov = document.createElement('div'); ov.id = 'bv-ov';
      const f = (id, lab, val, cls, extra) => '<label class="bv-f ' + (cls || '') + '">' + esc(lab) + '<input id="' + id + '" value="' + esc(val || '') + '" ' + (extra || '') + '></label>';
      const sel = (id, lab, ops, val) => '<label class="bv-f">' + esc(lab) + '<select id="' + id + '">'
        + ops.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === val ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';
      ov.innerHTML = '<form class="bv-box" role="dialog" aria-modal="true" novalidate><h3>' + esc(T('t')) + '</h3><p class="bv-sub">' + esc(T('sub')) + '</p>'
        + '<div class="bv-g">'
        + f('bv-name', T('name'), k.name, 'bv-w', 'autocomplete="name" maxlength="120"')
        + f('bv-phone', T('phone'), k.phone, '', 'type="tel" autocomplete="tel" maxlength="40"')
        + f('bv-company', T('company'), k.company === 'Homeowner' ? '' : k.company, '', 'autocomplete="organization" maxlength="120"')
        + '<label class="bv-chk"><input type="checkbox" id="bv-home"' + (k.company === 'Homeowner' ? ' checked' : '') + '><span>' + esc(T('homeowner')) + '</span></label>'
        + f('bv-line1', T('line1'), k.line1, 'bv-w', 'autocomplete="address-line1" maxlength="160"')
        + f('bv-line2', T('line2'), k.line2, 'bv-w', 'autocomplete="address-line2" maxlength="80"')
        + f('bv-city', T('city'), k.city, '', 'autocomplete="address-level2" maxlength="80"')
        + f('bv-state', T('state'), k.state, '', 'autocomplete="address-level1" maxlength="40"')
        + f('bv-zip', T('zip'), k.zip, '', 'autocomplete="postal-code" maxlength="12"')
        + '</div>'
        + '<div class="bv-pref"><b>' + esc(P('pref')) + '</b><div class="bv-g bv-g3">'
        + sel('bv-lang', P('lang'), [['en', 'English'], ['pt', 'Português'], ['es', 'Español']], k._lang)
        + sel('bv-unit', P('unit'), UNITS, k._unit)
        + sel('bv-weight', P('weight'), [['lb', 'lb'], ['kg', 'kg']], k._weight)
        + '</div></div>'
        + '<p class="bv-err" id="bv-err"></p>'
        + '<div class="bv-acts"><button type="button" class="bv-out" id="bv-out">' + esc(T('out')) + '</button>'
        + '<button type="submit" class="bv-go" id="bv-go">' + esc(T('go')) + '</button></div></form>';
      document.body.appendChild(ov);
      const $ = (q) => ov.querySelector(q);
      const home = $('#bv-home'), comp = $('#bv-company');
      const syncHome = () => { comp.disabled = home.checked; if (home.checked) comp.value = ''; };
      home.addEventListener('change', syncHome); syncHome();
      const valores = () => {
        const g = (id) => ($(id) ? $(id).value : '');
        return { name: g('#bv-name'), phone: g('#bv-phone'), company: home.checked ? 'Homeowner' : g('#bv-company'),
          line1: g('#bv-line1'), line2: g('#bv-line2'), city: g('#bv-city'), state: g('#bv-state'), zip: g('#bv-zip'),
          _lang: g('#bv-lang'), _unit: g('#bv-unit'), _weight: g('#bv-weight') };
      };
      // trocar a língua já muda o portal e redesenha a janela nela (mantém o digitado)
      $('#bv-lang').addEventListener('change', () => {
        const v = valores();
        aplicaPrefs(v._lang, null, null);
        ov.remove();
        pedeCadastro(v).then(resolve);
      });
      // nada atrás recebe teclado enquanto a janela está aberta
      ov.addEventListener('keydown', (e) => e.stopPropagation());
      $('#bv-out').addEventListener('click', async () => {
        try { await supabaseClient.auth.signOut(); } catch (e) { /* sai de qualquer jeito */ }
        window.location.reload();
      });
      ov.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const v = (id) => ($(id).value || '').trim();
        const err = $('#bv-err'); err.textContent = '';
        if (v('#bv-name').length < 2) { err.textContent = T('e_name'); $('#bv-name').focus(); return; }
        if (v('#bv-phone').replace(/\D/g, '').length < 7) { err.textContent = T('e_phone'); $('#bv-phone').focus(); return; }
        if (!home.checked && !v('#bv-company')) { err.textContent = T('e_company'); comp.focus(); return; }
        if (!v('#bv-line1') || !v('#bv-city') || !v('#bv-state') || !v('#bv-zip')) { err.textContent = T('e_address'); return; }
        const go = $('#bv-go'); go.disabled = true; go.textContent = T('saving');
        const r = await supabaseClient.rpc('my_onboarding_submit', {
          p_name: v('#bv-name'), p_phone: v('#bv-phone'), p_company: home.checked ? '' : v('#bv-company'),
          p_line1: v('#bv-line1'), p_line2: v('#bv-line2'), p_city: v('#bv-city'), p_state: v('#bv-state'), p_zip: v('#bv-zip'),
          p_homeowner: home.checked
        });
        if (r.error) {
          const m = String(r.error.message || '');
          err.textContent = /name_required/.test(m) ? T('e_name') : /phone_required/.test(m) ? T('e_phone')
            : /company_required/.test(m) ? T('e_company') : /address_required/.test(m) ? T('e_address') : T('e_gen') + ' ' + m;
          go.disabled = false; go.textContent = T('go');
          return;
        }
        aplicaPrefs($('#bv-lang').value, $('#bv-unit').value, $('#bv-weight').value);
        ov.remove();
        resolve(true);
      });
      setTimeout(() => { const n = $('#bv-name'); (n.value ? $('#bv-phone') : n).focus(); }, 60);
    });
  }

  // ---------- 3. Cozinha de exemplo (só usuário novo) ----------
  async function abreExemplo() {
    // catálogo de módulos precisa estar carregado (ver restoreFavoriteProject)
    for (let i = 0; i < 120; i++) {
      if (typeof modulesCatalogLoaded !== 'undefined' && modulesCatalogLoaded) break;
      await espera(250);
    }
    mensagem(T('loading_ex'));
    try {
      const r = await supabaseClient.rpc('my_onboarding_copy_example');
      const d = (r && r.data) || {};
      if (r.error || !d.ok || !d.project_id) return false;
      const row = await supabaseClient.from('user_projects').select('*').eq('id', d.project_id).maybeSingle();
      if (row.error || !row.data) return false;
      const btn = document.querySelector('#po-sidebar .portal-tab-btn[data-tab="po-tab-projects"]');
      if (btn && document.getElementById('po-tab-projects') && document.getElementById('po-tab-projects').style.display === 'none') btn.click();
      if (typeof restoreFavoriteProject === 'function') await restoreFavoriteProject(row.data);
      return true;
    } catch (e) {
      console.warn('[boas-vindas] exemplo', e);
      return false;
    } finally { mensagem(''); }
  }

  // ---------- 4. Vídeo ----------
  function videoUrl(l, nome) { return 'assets/tutorial/' + (nome || 'tutorial') + '-' + l + '.mp4?v=20261216'; }
  async function videoExiste(url) {
    try { const r = await fetch(url, { method: 'HEAD', cache: 'no-store' }); return r.ok; } catch (e) { return false; }
  }
  // nome: 'tutorial' (boas-vindas) ou 'central' (Central de Pedidos, 28/11) — um arquivo por idioma
  async function abreVideo(marcar, nome, titulo) {
    css();
    let url = videoUrl(lang(), nome);
    if (!(await videoExiste(url))) { url = videoUrl('en', nome); if (!(await videoExiste(url))) return false; }
    const velho = document.getElementById('bv-vid'); if (velho) velho.remove();
    const ov = document.createElement('div'); ov.id = 'bv-vid';
    ov.innerHTML = '<div class="bv-vbox" role="dialog" aria-modal="true"><div class="bv-vhead"><span>' + esc(titulo || T('vid_t')) + '</span></div>'
      + '<video src="' + esc(url) + '" controls playsinline preload="auto"></video>'
      + '<div class="bv-vacts"><button type="button" class="bv-skip">' + esc(T('vid_skip')) + '</button><button type="button" class="bv-start">' + esc(T('vid_close')) + '</button></div></div>';
    document.body.appendChild(ov);
    const vid = ov.querySelector('video');
    const fecha = () => {
      try { vid.pause(); } catch (e) { /* ok */ }
      ov.remove();
      if (marcar) supabaseClient.rpc('my_onboarding_video_seen').then(() => {}, () => {});
    };
    ov.querySelector('.bv-skip').addEventListener('click', fecha);
    ov.querySelector('.bv-start').addEventListener('click', fecha);
    ov.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') fecha(); });
    // clicar fora NÃO fecha (regra do portal pra janela importante)
    vid.play().catch(() => { /* navegador pediu clique: fica o play */ });
    return true;
  }

  // ---------- 4b. Escolher o vídeo (30/11, Matt: "subaba nos vídeos
  // tutoriais com cada tutorial — boas-vindas, favoritos... a pessoa escolhe
  // qual quer assistir"). Vídeo novo = 1 linha em VIDEOS + arquivos
  // assets/tutorial/<nome>-<pt|en|es>.mp4 e o pôster <nome>-<lang>.jpg.
  // NUMERADOS (12/12, Matt: "precisamos numerar os tutoriais"): o número é a
  // posição nesta lista (selo na miniatura, "N. título" no cartão e no player).
  const VIDEOS = [
    { nome: 'tutorial', dur: '3:00',
      t: { pt: 'Boas-vindas: tour rápido', en: 'Welcome: quick tour', es: 'Bienvenida: recorrido rápido' },
      s: { pt: 'Paredes, módulos, cores, render, plano técnico e proposta.', en: 'Walls, cabinets, colors, render, technical plan and proposal.', es: 'Paredes, módulos, colores, render, plano técnico y propuesta.' } },
    { nome: 'central', dur: '1:13',
      t: { pt: 'Central de Pedidos', en: 'Order Center', es: 'Central de Pedidos' },
      s: { pt: 'Pastas, projetos, envio pra fábrica e acompanhamento dos pedidos.', en: 'Folders, projects, sending to the factory and tracking orders.', es: 'Carpetas, proyectos, envío a la fábrica y seguimiento de pedidos.' } },
    { nome: 'favoritos', dur: '1:30',
      t: { pt: 'Favoritos', en: 'Favorites', es: 'Favoritos' },
      s: { pt: 'Salve uma composição e reuse em outro projeto, esticando as medidas.', en: 'Save a composition and reuse it in another project, stretching the sizes.', es: 'Guarda una composición y reutilízala en otro proyecto, estirando las medidas.' } },
    { nome: 'pedido', dur: '2:07',
      t: { pt: 'Do projeto à coleta', en: 'From project to pickup', es: 'Del proyecto a la recogida' },
      s: { pt: 'Enviar pra fábrica, termos, invoice, pagamento, produção, embalagem e coleta.', en: 'Send to factory, terms, invoice, payment, production, packing and pickup.', es: 'Enviar a la fábrica, términos, factura, pago, producción, embalaje y recogida.' } },
    { nome: 'paredes', dur: '3:08',
      t: { pt: 'Paredes, piso e estruturas', en: 'Walls, floor and structures', es: 'Paredes, piso y estructuras' },
      s: { pt: 'Planta, portas e janelas, parede solta, parede inclinada, piso e tomadas/canos. Novo: ímã entre paredes, medida livre, cotas da parede e rebaixar com 2 cliques.', en: 'Floor plan, doors and windows, free wall, sloped wall, floor and outlets/pipes. New: wall snapping, clear length, wall dimensions and lowering walls with a double-click.', es: 'Planta, puertas y ventanas, pared suelta, pared inclinada, piso y enchufes/caños. Nuevo: imán entre paredes, medida libre, cotas de la pared y bajar paredes con doble clic.' } },
    { nome: 'conectar', dur: '2:31',
      t: { pt: 'Conectar e mover os móveis', en: 'Connecting and moving cabinets', es: 'Conectar y mover los muebles' },
      s: { pt: 'Parede e chão com o mouse, encostar um no outro, colisão, ímã, junção de rodapé/gola e teclas X, Y e Z.', en: 'Walls and floor with the mouse, butting cabinets together, collision, magnet, toe kick/handle channel join and the X, Y and Z keys.', es: 'Pared y piso con el ratón, arrimar un mueble a otro, colisión, imán, unión de zócalo/gola y las teclas X, Y y Z.' } },
    { nome: 'mac', dur: '1:35',
      t: { pt: 'Mac: só com o touchpad', en: 'Mac: touchpad only', es: 'Mac: solo con el touchpad' },
      s: { pt: 'Sem mouse: levar o móvel de uma parede pra outra e pro chão (segurar parado ou ⌥ Option), zoom, girar e mover a vista.', en: 'No mouse: move a cabinet to another wall or the floor (hold still or ⌥ Option), zoom, rotate and move the view.', es: 'Sin ratón: llevar el mueble a otra pared o al piso (mantener quieto u ⌥ Option), zoom, girar y mover la vista.' } },
    { nome: 'modelos', dur: '0:35',
      t: { pt: 'Escolha de modelos e cores', en: 'Choosing models and colors', es: 'Elegir modelos y colores' },
      s: { pt: 'O painel da direita: porta, gaveta, puxador e cores, num módulo ou em todos.', en: 'The right panel: door, drawer, handle and colors, on one cabinet or all.', es: 'El panel derecho: puerta, cajón, tirador y colores, en un módulo o en todos.' } },
    { nome: 'estudio', dur: '0:28',
      t: { pt: 'Versão estúdio e LED', en: 'Studio mode and LED', es: 'Modo estudio y LED' },
      s: { pt: 'Visual mais bonito no 3D; com o mouse parado fica ainda melhor.', en: 'A nicer 3D look; it gets even better when the mouse is still.', es: 'Un 3D más bonito; con el mouse quieto queda aún mejor.' } },
    { nome: 'led', dur: '2:35',
      t: { pt: 'LED embutido', en: 'Built-in LED', es: 'LED empotrado' },
      s: { pt: 'Escolher a peça e o lado, o perfil (canaleta), vários LEDs na mesma peça, duplicar e ver a luz no 3D.', en: 'Pick the piece and the side, the profile (channel), several LEDs on one piece, duplicate and see the light in 3D.', es: 'Elegir la pieza y el lado, el perfil (canal), varios LED en la misma pieza, duplicar y ver la luz en 3D.' } },
    { nome: 'closet', dur: '4:02',
      t: { pt: 'Closets', en: 'Closets', es: 'Clósets' },
      s: { pt: 'Canto 90° (lados com profundidades diferentes, cabides e prateleiras), Construtor com gavetas, porta e prateleira inclinada, puxadores e LED.', en: '90° corner (sides with different depths, rods and shelves), Builder with drawers, door and slanted shelf, handles and LED.', es: 'Esquina de 90° (lados con profundidades distintas, barras y repisas), Constructor con cajones, puerta y estante inclinado, tiradores y LED.' } },
    { nome: 'construtor', dur: '4:27',
      t: { pt: 'Construtor de armário', en: 'Cabinet Builder', es: 'Creador de armarios' },
      s: { pt: 'Divisórias, Stretcher, gavetas, portas, prateleiras e cabide; vários vãos de uma vez, medidas digitadas e esticar depois de pronto.', en: 'Dividers, Stretcher, drawers, doors, shelves and rod; several openings at once, typed sizes and stretching when done.', es: 'Divisores, Stretcher, cajones, puertas, estantes y barral; varios huecos a la vez, medidas escritas y estirar ya terminado.' } },
    { nome: 'render-ia', dur: '3:08',
      t: { pt: 'Render com IA', en: 'AI render', es: 'Render con IA' },
      s: { pt: 'Enquadrar com as Linhas, gerar a imagem com IA, pedir mudança na decoração, assinar o termo e ver a galeria.', en: 'Frame with the Guides, generate the AI image, ask for a decoration change, sign the acknowledgment and see the gallery.', es: 'Encuadrar con las Líneas, generar la imagen con IA, pedir un cambio en la decoración, firmar el término y ver la galería.' } },
    { nome: 'cotas', dur: '2:42',
      t: { pt: 'Réguas e cotas', en: 'Rulers and dimensions', es: 'Reglas y cotas' },
      s: { pt: 'Cotas entre módulos, régua, apagar medidas, Vista com Cotas, Print com ★ pra proposta, e o Plano técnico que cota sozinho.', en: 'Dimensions between cabinets, ruler, clearing measurements, Dimensioned View, Print with ★ for the proposal, and the Technical Plan that dimensions on its own.', es: 'Cotas entre módulos, regla, borrar medidas, Vista con Cotas, Print con ★ para la propuesta, y el Plano técnico que acota solo.' } },
    { nome: 'reportar', dur: '0:36',
      t: { pt: 'Reportar problema ou sugestão', en: 'Report a problem or suggestion', es: 'Reportar problema o sugerencia' },
      s: { pt: 'Mande print ou vídeo, acompanhe o número e a resposta da fábrica.', en: 'Send a screenshot or video, track the number and the factory reply.', es: 'Envíe captura o video, siga el número y la respuesta de la fábrica.' } }
  ];
  const VT = {
    pt: { tit: 'Vídeos tutoriais', sub: 'Escolha o que você quer assistir.', fechar: 'Fechar' },
    en: { tit: 'Tutorial videos', sub: 'Pick the one you want to watch.', fechar: 'Close' },
    es: { tit: 'Videos tutoriales', sub: 'Elige el que quieres ver.', fechar: 'Cerrar' }
  };
  function escolheVideo() {
    css();
    if (!document.getElementById('bv-esc-css')) {
      const st = document.createElement('style'); st.id = 'bv-esc-css';
      st.textContent = '#bv-esc{position:fixed;inset:0;z-index:3790;background:rgba(15,12,9,.6);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto}'
        + '#bv-esc .bv-ebox{margin:auto 0;flex-shrink:0;background:#fbf8f3;border-radius:16px;width:min(860px,100%);padding:22px 24px 18px;box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:inherit}'
        + '#bv-esc h3{margin:0;font-size:22px;color:#201c18}#bv-esc .bv-esub{color:#706860;margin:4px 0 16px;font-size:14px}'
        + '#bv-esc .bv-egrid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}'
        + '#bv-esc .bv-ecard{all:unset;cursor:pointer;background:#fff;border:1px solid #e6ddd2;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;transition:transform .12s,box-shadow .12s}'
        + '#bv-esc .bv-ecard:hover,#bv-esc .bv-ecard:focus-visible{transform:translateY(-2px);box-shadow:0 10px 24px rgba(60,40,20,.14);border-color:#8a5a34}'
        + '#bv-esc .bv-eimg{position:relative;aspect-ratio:16/9;background:#f3ede4 center/cover no-repeat}'
        + '#bv-esc .bv-eplay{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(32,28,24,.78);display:flex;align-items:center;justify-content:center}'
        + '#bv-esc .bv-enum{position:absolute;left:8px;top:8px;min-width:26px;height:26px;padding:0 6px;box-sizing:border-box;border-radius:13px;background:#8a5a34;color:#fff;font-size:14px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.25)}'
        + '#bv-esc .bv-edur{position:absolute;right:8px;bottom:8px;background:rgba(32,28,24,.82);color:#fff;font-size:12px;font-weight:600;padding:2px 7px;border-radius:6px}'
        + '#bv-esc .bv-etxt{padding:10px 12px 12px}#bv-esc .bv-et{font-weight:700;font-size:15px;color:#201c18}#bv-esc .bv-es{font-size:12.5px;color:#706860;margin-top:3px;line-height:1.35}'
        + '#bv-esc .bv-eacts{display:flex;justify-content:flex-end;margin-top:14px}#bv-esc .bv-efech{all:unset;cursor:pointer;color:#201c18;font-weight:600;padding:8px 14px;border-radius:8px;border:1px solid #d8cfc4;background:#fff}'
        + '@media (max-width:640px){#bv-esc .bv-egrid{grid-template-columns:1fr}}';
      document.head.appendChild(st);
    }
    const velho = document.getElementById('bv-esc'); if (velho) velho.remove();
    const l = lang(), vt = VT[l] || VT.en;
    const ov = document.createElement('div'); ov.id = 'bv-esc';
    ov.innerHTML = '<div class="bv-ebox" role="dialog" aria-modal="true"><h3>' + esc(vt.tit) + '</h3><div class="bv-esub">' + esc(vt.sub) + '</div><div class="bv-egrid">'
      + VIDEOS.map((v, i) => '<button type="button" class="bv-ecard" data-i="' + i + '"><div class="bv-eimg" style="background-image:url(\'assets/tutorial/' + v.nome + '-' + l + '.jpg\')">'
        + '<span class="bv-enum">' + (i + 1) + '</span><span class="bv-eplay"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="#fff"/></svg></span><span class="bv-edur">' + esc(v.dur) + '</span></div>'
        + '<div class="bv-etxt"><div class="bv-et">' + (i + 1) + '. ' + esc(v.t[l] || v.t.en) + '</div><div class="bv-es">' + esc(v.s[l] || v.s.en) + '</div></div></button>').join('')
      + '</div><div class="bv-eacts"><button type="button" class="bv-efech">' + esc(vt.fechar) + '</button></div></div>';
    document.body.appendChild(ov);
    const fecha = () => ov.remove();
    ov.querySelector('.bv-efech').addEventListener('click', fecha);
    ov.addEventListener('click', (e) => {
      if (e.target === ov) { fecha(); return; }
      const c = e.target.closest('.bv-ecard'); if (!c) return;
      const n = Number(c.dataset.i), v = VIDEOS[n]; fecha();
      abreVideo(false, v.nome, (n + 1) + '. ' + (v.t[l] || v.t.en));
    });
    ov.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') fecha(); });
    const pri = ov.querySelector('.bv-ecard'); if (pri) pri.focus();
  }

  // Botão no grupo HELP da barra do projeto (todo mundo)
  function montaBotao() {
    const row = document.querySelector('#po-proj-tb-help .po-tb-icons-row');
    if (!row) return;
    if (!row.querySelector('#po-bv-video-btn')) montaVideoBtn(row);
    if (ehAdmin() && !row.querySelector('#po-bv-ex-btn')) montaExBtn(row);
  }
  function montaVideoBtn(row) {
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'po-bv-video-btn'; b.className = 'po-tb-icon-card po-tb-icon-only';
    b.title = T('vid_btn_t'); b.setAttribute('aria-label', T('vid_btn'));
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10.2 9.2v5.6l4.6-2.8z" fill="currentColor"/></svg>';
    b.addEventListener('click', () => escolheVideo());
    row.appendChild(b);
  }
  function montaExBtn(row) {
    {
      const a = document.createElement('button');
      a.type = 'button'; a.id = 'po-bv-ex-btn'; a.className = 'po-tb-icon-card po-tb-icon-only';
      a.title = T('ex_btn'); a.setAttribute('aria-label', T('ex_btn'));
      a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.8z"/></svg>';
      a.addEventListener('click', () => definirExemplo());
      row.appendChild(a);
    }
  }

  async function definirExemplo() {
    const p = (typeof loadedProjectFavorite !== 'undefined') ? loadedProjectFavorite : null;
    if (!p || !p.id) { alert(T('ex_need')); return; }
    if (!confirm(T('ex_q') + '\n\n"' + (p.name || '') + '"')) return;
    const r = await supabaseClient.rpc('admin_set_onboarding_example', { p_project: p.id, p_name: null });
    alert(r.error ? (T('e_gen') + ' ' + r.error.message) : T('ex_ok'));
  }

  // ---------- Fluxo ----------
  let feitoPara = null, rodando = false;
  async function fluxo() {
    if (rodando || typeof currentUser === 'undefined' || !currentUser || typeof supabaseClient === 'undefined') {
      if (typeof currentUser === 'undefined' || !currentUser) feitoPara = null;
      return;
    }
    if (feitoPara === currentUser.id) return;
    rodando = true;
    try {
      const r = await supabaseClient.rpc('my_onboarding');
      if (r.error) { feitoPara = currentUser.id; return; }          // sem a migration 349: não trava ninguém
      feitoPara = currentUser.id;
      let s = r.data || {};
      if (s.needed) {
        while (temTermos()) await espera(400);                       // Termos primeiro
        await pedeCadastro(s.known);
      }
      if (s.example_needed) await abreExemplo();
      if (s.video_needed) {
        while (temTermos() || document.getElementById('bv-ov')) await espera(400);
        await espera(600);
        await abreVideo(true);
      }
    } catch (e) {
      console.warn('[boas-vindas]', e);
    } finally { rodando = false; }
  }

  window.LegnoBoasVindas = { fluxo, abreVideo: () => abreVideo(false), abreVideoCentral: (titulo) => abreVideo(false, 'central', titulo), escolheVideo, definirExemplo, cadastro: (k) => pedeCadastro(k) };
  setInterval(() => { try { montaBotao(); lembraUnidade(); } catch (e) { /* ok */ } fluxo(); }, 800);
})();
