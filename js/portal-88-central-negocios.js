// CENTRAL DE NEGÓCIOS DENTRO DO PORTAL (31/12, Matt: "eu quero no portal").
// Botão no menu: ADMIN (vê todos) e VENDEDOR da Central (01/01, só os clientes dele,
// rpc site_vendedor_meu). Abre a
// MESMA tela do ERP (#/marketing) num quadro embaixo do menu, sem o menu do ERP
// (?embed=1, regra em erp/index.html + erp/css/erp.css): uma tela só pra manter.
// Não mexe nas abas nem no projeto aberto: é uma camada por cima, e clicar em
// qualquer aba do portal fecha. Quem protege os dados é o RLS (migration_459_vendedores_central).
(function () {
  let camada = null, quadro = null, vendedor = false, quem = null;
  const confere = async (ses) => {
    const id = (ses && ses.user && ses.user.id) || null;
    if (id === quem) return;
    quem = id; vendedor = false; tira(); /* trocou de login: nada do anterior fica na tela */
    if (!id) return;
    try { const r = await supabaseClient.rpc('site_vendedor_meu'); if (quem === id) vendedor = !r.error && !!r.data; } catch (e) { /* fica sem o botão */ }
  };
  // mesmo ?v= deste arquivo no quadro: sem isso o navegador segura a tela velha até 10 min depois do subir (01/01)
  const VERSAO = ((document.currentScript && document.currentScript.src) || '').split('?v=')[1] || Date.now();
  const nome = () => {
    let l = 'en'; try { l = (window.I18n && (I18n.lang || (I18n.getLang && I18n.getLang()))) || document.documentElement.lang || 'en'; } catch (e) { /* inglês */ }
    l = String(l).slice(0, 2).toLowerCase();
    return l === 'pt' ? 'Central de Negócios' : (l === 'es' ? 'Central de Negocios' : 'Business Center');
  };
  function posiciona() {
    if (!camada) return;
    const nav = document.getElementById('po-sidebar');
    const barra = nav && (nav.closest('.po-topnav') || nav.closest('header') || nav.parentElement.parentElement);
    const r = barra ? barra.getBoundingClientRect() : { bottom: 56 };
    camada.style.top = Math.max(0, Math.round(r.bottom)) + 'px';
  }
  function abre(contato) {
    const rota = '#/marketing' + (typeof contato === 'string' && contato ? '/' + encodeURIComponent(contato) : '');
    if (!camada) {
      camada = document.createElement('div');
      camada.id = 'po-negocios';
      quadro = document.createElement('iframe');
      quadro.title = nome();
      quadro.src = 'erp/index.html?embed=1&v=' + VERSAO + rota;
      camada.appendChild(quadro);
      document.body.appendChild(camada);
    } else if (rota !== '#/marketing') { try { quadro.contentWindow.location.hash = rota; } catch (e) { /* quadro ainda abrindo */ } }
    camada.style.display = 'block';
    document.documentElement.classList.add('po-negocios-on');
    posiciona();
  }
  function fecha() {
    if (camada) camada.style.display = 'none';
    document.documentElement.classList.remove('po-negocios-on');
  }
  function estilo() {
    if (document.getElementById('po-negocios-css')) return;
    const s = document.createElement('style');
    s.id = 'po-negocios-css';
    s.textContent = '#po-negocios{position:fixed;left:0;right:0;bottom:0;top:56px;z-index:900;background:#fff;display:none}'
      + '#po-negocios iframe{width:100%;height:100%;border:0;display:block}'
      + 'html.po-negocios-on,html.po-negocios-on body{overflow:hidden}'
      + 'html.po-negocios-on #po-sidebar .portal-tab-btn.active{border-bottom-color:transparent!important;box-shadow:none!important;font-weight:500}'
      + 'html.po-negocios-on #po-sidebar .portal-tab-btn.active::after{display:none}';
    document.head.appendChild(s);
  }
  function cria() {
    let b = document.getElementById('po-negocios-btn');
    if (!b) {
      const nav = document.getElementById('po-sidebar');
      const ref = nav && nav.querySelector('.portal-tab-btn[data-tab="po-tab-my-orders"]');
      if (!ref) return;
      estilo();
      b = document.createElement('button');
      b.type = 'button'; b.id = 'po-negocios-btn';
      // visual da aba comum (sem a classe dela: o código das abas procura por data-tab)
      const c = getComputedStyle(nav.querySelector('.portal-tab-btn[data-tab="po-tab-projects"]') || ref);
      b.style.cssText = 'background:transparent;border:0;cursor:pointer;white-space:nowrap;';
      ['font', 'padding', 'margin', 'color', 'letterSpacing', 'textTransform', 'lineHeight', 'height'].forEach((k) => { b.style[k] = c[k]; });
      b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); abre(); });
      ref.insertAdjacentElement('afterend', b);
      // qualquer outro botão do menu fecha (captura: antes de a aba trocar)
      nav.addEventListener('click', (ev) => { if (!ev.target.closest('#po-negocios-btn') && ev.target.closest('button,a')) fecha(); }, true);
    }
    const t = nome();
    if (b.textContent !== t) b.textContent = t;
    const on = document.documentElement.classList.contains('po-negocios-on');
    b.style.boxShadow = on ? 'inset 0 -2px 0 #1a1815' : 'none';
    b.style.fontWeight = on ? '600' : '500';
  }
  function tira() {
    const b = document.getElementById('po-negocios-btn'); if (b) b.remove();
    fecha(); if (camada) { camada.remove(); camada = null; quadro = null; }
  }
  window.addEventListener('resize', posiciona);
  try {
    supabaseClient.auth.getSession().then(({ data }) => confere(data && data.session)).catch(() => {});
    /* fora do aviso de login: chamar o banco ali dentro trava o supabase-js */
    supabaseClient.auth.onAuthStateChange((_ev, ses) => { setTimeout(() => confere(ses), 0); });
  } catch (e) { /* sem supabase: sem botão */ }
  setInterval(() => { if (window.LEGNO_IS_ADMIN === true || vendedor) cria(); else if (camada || document.getElementById('po-negocios-btn')) tira(); }, 700);

  // "Projetos na Central" da ficha, quando ela está aqui dentro: fecha a camada e
  // busca na Order Center que já está aberta, sem abrir outra aba do navegador.
  // "Abrir" na lista de projetos da ficha (02/01/2027): mesmo caminho do abrir da Order
  // Center. A camada fecha sozinha quando o restore clica na aba Projects (captura acima).
  // Projeto que já virou pedido abre só pra leitura.
  async function projeto(id) {
    if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) throw new Error('id');
    if (typeof projectDirty !== 'undefined' && projectDirty && typeof projectSlots !== 'undefined' && projectSlots.length
      && !confirm(I18n.t('project_pdf.confirm_unsaved'))) return false;
    const proj = { id };
    await fetchProjectFullRow(proj);
    if (proj.frozen_order_id && typeof openFrozenProjectReadOnly === 'function') { await openFrozenProjectReadOnly(proj); fecha(); return true; }
    const r = await restoreFavoriteProject(proj);
    if (!r || !r.ok) throw (r && r.error) || new Error('load');
    fecha();
    return true;
  }
  // portal.html?projeto=<id>: o mesmo botão quando a Central está aberta fora do portal.
  (function doLink() {
    let id = null;
    try { id = new URLSearchParams(window.location.search).get('projeto'); } catch (e) { /* sem link */ }
    if (!id) return;
    let n = 0;
    const tenta = () => {
      const pronto = typeof currentUser !== 'undefined' && currentUser && typeof allModules !== 'undefined' && allModules.length;
      if (!pronto) { if (++n < 120) setTimeout(tenta, 500); return; }
      try { const u = new URL(window.location.href); u.searchParams.delete('projeto'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { /* fica */ }
      projeto(id).catch((e) => alert((e && e.message) || String(e)));
    };
    setTimeout(tenta, 800);
  })();

  window.LegnoNegocios = {
    projeto,
    abrir: () => abre(), contato: abre, fechar: fecha, // contato(id): abre direto na ficha (Order Center, 01/01)
    projetos(q) {
      fecha();
      const tab = document.querySelector('.portal-tab-btn[data-tab="po-tab-my-orders"]'); if (tab) tab.click();
      let n = 0;
      const poe = () => {
        const i = document.querySelector('#po-tab-my-orders .mp-search-input');
        if (!i) { if (++n < 40) setTimeout(poe, 300); return; }
        i.value = q || ''; i.dispatchEvent(new Event('input', { bubbles: true }));
      };
      setTimeout(poe, 200);
    }
  };
})();
