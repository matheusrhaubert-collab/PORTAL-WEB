// ============================================================
// ATUALIZAR PREÇOS de vários projetos de uma vez (2026-11-29)
// ============================================================
// Matt: "cria uma opção atualizar preços. eu gerei vários preços mas mudei
// minha margem lá em Pessoas pra esse dealer, e preciso que o preço seja
// atualizado, mas não quero entrar um por um pra fazer isso".
//
// Caso real: pasta Ross and Sandra — 6 projetos na conta do Matt, feitos pro
// Dan (Mr. Manatee), sem "Preço de" marcado → a Central calculava com a
// margem do PRÓPRIO Matt e mudar a margem do Dan em Pessoas não mexia em nada.
//
// Onde: menu ⋯ da pasta na Central ("Atualizar preços da pasta") e Ações do
// cartão do projeto ("Atualizar preços"). Janela própria (#atp-ov), não fecha
// por clique fora.
// O que faz, por projeto em construção (enviado fica de fora — preço congelado):
//   1. Admin: grava "Preço de" (client_info.price_user_id, o mesmo do botão
//      do editor, portal-47). A Central (portal-44 cxLoadPricing, campo _pu)
//      passa a calcular a linha com a config DESSA pessoa — desconto do dealer
//      + margem dela — e acompanha sozinha toda mudança futura em Pessoas.
//   2. (opcional, ligado) recalcula o valor de tabela com o catálogo de hoje:
//      abre o projeto no editor (igual o Plano técnico da pasta), soma
//      computeOpenProjectLiveTotal e grava cached_value_usd. No fim o editor
//      volta como estava e a tela volta pra Central.
// Proposta já enviada ao cliente NÃO muda (é o registro do que foi mandado):
// gere outra pelo menu.
(function () {
  'use strict';
  const TXT = {
    pt: { menu_pasta: 'Atualizar preços da pasta', menu_proj: 'Atualizar preços', tit: 'Atualizar preços', n: '{n} projeto(s)', enviados: '{n} já enviado(s) pra fábrica ficam de fora (preço congelado).',
      de: 'Preço de', eu: 'Eu (meu preço)', manter: 'Manter o de cada projeto', loja: 'Sem loja', fab: 'Fábrica',
      de_hint: 'O preço de venda segue a margem desta pessoa — e continua acompanhando se você mudar a margem dela em Pessoas.',
      recalc: 'Recalcular também pelo catálogo de hoje', recalc_hint: 'Abre cada projeto sozinho no editor (alguns segundos por projeto) e volta pra Central no fim.',
      cancelar: 'Cancelar', ir: 'Atualizar', fechar: 'Fechar', prog: 'Atualizando {i}/{n} — {nome}…', pronto: 'Preços atualizados', falhou: 'Não atualizou',
      col_proj: 'Projeto', col_tab: 'Tabela', col_cli: 'Preço do cliente', sem_mud: 'sem mudança', nada: 'Nenhum projeto em construção pra atualizar.',
      prop: 'Propostas já enviadas ao cliente não mudam — gere uma nova pelo menu, se precisar.', sujo: 'O projeto aberto no editor tem alterações não salvas. Continuar mesmo assim?', ocupado: 'Já tem uma atualização rodando.' },
    en: { menu_pasta: 'Update folder prices', menu_proj: 'Update prices', tit: 'Update prices', n: '{n} project(s)', enviados: '{n} already sent to the factory are left out (frozen price).',
      de: 'Pricing for', eu: 'Me (my pricing)', manter: "Keep each project's", loja: 'No store', fab: 'Factory',
      de_hint: "The selling price follows this person's margin — and keeps following it if you change their margin in People.",
      recalc: "Also recalculate with today's catalog", recalc_hint: 'Opens each project in the editor by itself (a few seconds each) and returns to the Order Center at the end.',
      cancelar: 'Cancel', ir: 'Update', fechar: 'Close', prog: 'Updating {i}/{n} — {nome}…', pronto: 'Prices updated', falhou: 'Not updated',
      col_proj: 'Project', col_tab: 'List', col_cli: 'Client price', sem_mud: 'no change', nada: 'No project in design to update.',
      prop: 'Proposals already sent to the client do not change — generate a new one from the menu if needed.', sujo: 'The project open in the editor has unsaved changes. Continue anyway?', ocupado: 'An update is already running.' },
    es: { menu_pasta: 'Actualizar precios de la carpeta', menu_proj: 'Actualizar precios', tit: 'Actualizar precios', n: '{n} proyecto(s)', enviados: '{n} ya enviado(s) a la fábrica quedan fuera (precio congelado).',
      de: 'Precio de', eu: 'Yo (mi precio)', manter: 'Mantener el de cada proyecto', loja: 'Sin tienda', fab: 'Fábrica',
      de_hint: 'El precio de venta sigue el margen de esta persona — y lo sigue si cambias su margen en Personas.',
      recalc: 'Recalcular también con el catálogo de hoy', recalc_hint: 'Abre cada proyecto solo en el editor (unos segundos cada uno) y vuelve a la Central al final.',
      cancelar: 'Cancelar', ir: 'Actualizar', fechar: 'Cerrar', prog: 'Actualizando {i}/{n} — {nome}…', pronto: 'Precios actualizados', falhou: 'No se actualizó',
      col_proj: 'Proyecto', col_tab: 'Lista', col_cli: 'Precio del cliente', sem_mud: 'sin cambio', nada: 'Ningún proyecto en diseño para actualizar.',
      prop: 'Las propuestas ya enviadas al cliente no cambian — genera una nueva desde el menú si hace falta.', sujo: 'El proyecto abierto en el editor tiene cambios sin guardar. ¿Continuar igual?', ocupado: 'Ya hay una actualización en curso.' }
  };
  const lang = () => { try { return (typeof I18n !== 'undefined' && I18n.getLanguage && I18n.getLanguage()) || 'en'; } catch (e) { return 'en'; } };
  const t = (k, v) => { let s = (TXT[lang()] || TXT.en)[k]; if (s == null) s = TXT.en[k] || k; Object.keys(v || {}).forEach((x) => { s = s.split('{' + x + '}').join(v[x]); }); return s; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (v) => (typeof cMoney === 'function' ? cMoney(v) : '$' + (Number(v) || 0).toFixed(2));
  const admin = () => window.LEGNO_IS_ADMIN === true;
  const temPrecoDe = () => admin() && typeof pdCarregaPerfis === 'function' && typeof pdCfgDe === 'function';
  const st = { lista: [], rodando: false };

  function css() {
    if (document.getElementById('atp-css')) return;
    const s = document.createElement('style'); s.id = 'atp-css';
    s.textContent = '#atp-ov{position:fixed;inset:0;z-index:4200;background:rgba(30,26,22,.45);display:flex;align-items:center;justify-content:center}'
      + '#atp-box{background:#fff;border-radius:14px;width:min(560px,94vw);max-height:90vh;overflow:auto;padding:20px 22px;box-shadow:0 18px 50px rgba(0,0,0,.25);font-size:13.5px;color:#2b2621}'
      + '#atp-box h3{margin:0 0 4px;font-size:17px}#atp-box .atp-sub{color:#7a7268;margin-bottom:14px}#atp-box label.atp-l{display:block;font-weight:600;margin:12px 0 5px}'
      + '#atp-box select{width:100%;padding:8px;border:1px solid #d8d0c4;border-radius:8px;font:inherit}#atp-box .atp-h{color:#7a7268;font-size:12px;margin-top:4px}'
      + '#atp-box .atp-ck{display:flex;gap:9px;align-items:flex-start;margin-top:14px;cursor:pointer}#atp-box .atp-ck input{width:auto;margin-top:3px}'
      + '#atp-box .atp-bt{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}#atp-box .atp-bt button{padding:9px 16px;border-radius:9px;border:1px solid #d8d0c4;background:#fff;color:#2b2621;font:inherit;font-weight:600;cursor:pointer}'
      + '#atp-box .atp-bt .atp-go{background:#6e4527;border-color:#6e4527;color:#fff}#atp-box .atp-bt button:disabled{opacity:.5;cursor:default}'
      + '#atp-box .atp-prog{margin-top:12px;color:#6e4527;font-weight:600}#atp-box table{width:100%;border-collapse:collapse;margin-top:10px}#atp-box td,#atp-box th{padding:6px 4px;border-bottom:1px solid #efe9e0;text-align:left;font-size:12.5px}'
      + '#atp-box td.r,#atp-box th.r{text-align:right;white-space:nowrap}#atp-box .atp-x{color:#a3352b}#atp-box .atp-nota{color:#7a7268;font-size:12px;margin-top:10px}'
      + '.cx-fmi[data-v="prices"]::before{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%235c564d\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4\'/%3E%3C/svg%3E")}';
    document.head.appendChild(s);
  }

  function pessoasHtml(atual) {
    const P = (typeof pdState !== 'undefined' && pdState.perfis) || {};
    const me = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : null;
    const nome = (p) => (typeof pdNome === 'function' ? pdNome(p) : (p.store_name || p.email || ''));
    const pct = (u) => (typeof pdPct === 'function' ? pdPct(u) : '');
    const op = (p, ind) => '<option value="' + esc(p.user_id) + '"' + (atual === p.user_id ? ' selected' : '') + '>' + (ind ? '   └ ' : '') + esc(nome(p) + (p.email && nome(p) !== p.email ? ' — ' + p.email : '') + (pct(p.user_id) ? '  (' + pct(p.user_id) + ')' : '')) + '</option>';
    const todos = Object.values(P).filter((p) => p.user_id !== me);
    const ord = (a, b) => nome(a).toLowerCase().localeCompare(nome(b).toLowerCase());
    const dealers = todos.filter((p) => p.role === 'lojista').sort(ord);
    const ids = {}; dealers.forEach((d) => { ids[d.user_id] = true; });
    let h = '<option value="__keep"' + (atual === '__keep' ? ' selected' : '') + '>' + esc(t('manter')) + '</option>'
      + '<option value=""' + (atual === '' ? ' selected' : '') + '>' + esc(t('eu')) + '</option>';
    dealers.forEach((d) => {
      h += op(d, false);
      todos.filter((v) => v.role === 'vendedor' && v.parent_dealer_user_id === d.user_id).sort(ord).forEach((v) => { h += op(v, true); });
    });
    const fab = todos.filter((p) => p.role === 'administrador').sort(ord);
    if (fab.length) h += '<optgroup label="' + esc(t('fab')) + '">' + fab.map((p) => op(p, false)).join('') + '</optgroup>';
    const soltos = todos.filter((p) => p.role !== 'lojista' && p.role !== 'administrador' && !(p.role === 'vendedor' && ids[p.parent_dealer_user_id])).sort(ord);
    if (soltos.length) h += '<optgroup label="' + esc(t('loja')) + '">' + soltos.map((p) => op(p, false)).join('') + '</optgroup>';
    return h;
  }

  async function abrir(lista, nomePasta) {
    // vendedor não usa (a tabela do resultado mostra valor de tabela); o preço dele já segue a margem sozinho
    if (typeof isSellerAccount === 'function' && isSellerAccount()) return;
    if (st.rodando) { alert(t('ocupado')); return; }
    css();
    const todos = (lista || []).filter(Boolean);
    const vivos = todos.filter((p) => !p.frozen_order_id);
    st.lista = vivos;
    // padrão do "Preço de": o mesmo de todos os projetos, se for igual; senão "manter"
    const pus = Array.from(new Set(vivos.map((p) => (p.client_info && p.client_info.price_user_id) || '')));
    const atual = pus.length === 1 ? pus[0] : '__keep';
    let ov = document.getElementById('atp-ov'); if (ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'atp-ov';
    ov.innerHTML = '<div id="atp-box"><h3>' + esc(t('tit')) + '</h3>'
      + '<div class="atp-sub">' + esc((nomePasta ? nomePasta + ' · ' : '') + t('n', { n: vivos.length })) + (todos.length > vivos.length ? '<br>' + esc(t('enviados', { n: todos.length - vivos.length })) : '') + '</div>'
      + (vivos.length ? '' : '<p>' + esc(t('nada')) + '</p>')
      + (vivos.length && temPrecoDe() ? '<label class="atp-l">' + esc(t('de')) + '</label><select id="atp-de"><option>…</option></select><div class="atp-h">' + esc(t('de_hint')) + '</div>' : '')
      + (vivos.length ? '<label class="atp-ck"><input type="checkbox" id="atp-rc" checked><span><b>' + esc(t('recalc')) + '</b><br><span class="atp-h">' + esc(t('recalc_hint')) + '</span></span></label>' : '')
      + '<div class="atp-prog" id="atp-prog"></div><div id="atp-res"></div>'
      + '<div class="atp-bt"><button type="button" id="atp-no">' + esc(t('cancelar')) + '</button>' + (vivos.length ? '<button type="button" class="atp-go" id="atp-go">' + esc(t('ir')) + '</button>' : '') + '</div></div>';
    document.body.appendChild(ov);
    ov.querySelector('#atp-no').addEventListener('click', () => { if (!st.rodando) ov.remove(); });
    const go = ov.querySelector('#atp-go'); if (go) go.addEventListener('click', rodar);
    if (vivos.length && temPrecoDe()) {
      const sel = ov.querySelector('#atp-de');
      try { await pdCarregaPerfis(); } catch (e) { /* lista vazia */ }
      sel.innerHTML = pessoasHtml(atual);
    }
  }

  // config de preço de quem vai no "Preço de" (null = eu, mesma conta do portal-05)
  async function cfgDe(uid) {
    if (!uid) {
      return { desc: typeof getFactoryDiscountPct === 'function' ? Number(getFactoryDiscountPct()) || 0 : 0,
        mg: typeof getResaleMarginPct === 'function' ? Number(getResaleMarginPct()) || 0 : 0,
        extras: typeof resolveDealerPricingExtras === 'function' ? resolveDealerPricingExtras('custo').concat(resolveDealerPricingExtras('margem')) : [] };
    }
    if (typeof pdCarregaExtras === 'function' && typeof pdDono === 'function') { try { await pdCarregaExtras(pdDono(uid)); } catch (e) { /* sem extras */ } }
    return typeof pdCfgDe === 'function' ? pdCfgDe(uid) : null;
  }
  function venda(tab, c) {
    if (!c) return null;
    const ap = (b, l) => (typeof applyPricingExtras === 'function' ? applyPricingExtras(b, tab, l) : b);
    const custo = ap(tab * (1 - (c.desc || 0) / 100), (c.extras || []).filter((x) => x.side === 'custo'));
    return ap(c.mg > 0 ? custo * (1 + c.mg / 100) : custo, (c.extras || []).filter((x) => x.side === 'margem'));
  }

  async function rodar() {
    if (st.rodando) return;
    const box = document.getElementById('atp-box');
    const selEl = box.querySelector('#atp-de');
    const escolha = selEl ? selEl.value : '__keep';
    const recalc = !!(box.querySelector('#atp-rc') || {}).checked;
    const lista = st.lista.slice();
    if (recalc && typeof projectSlots !== 'undefined' && projectSlots.length && typeof projectDirty !== 'undefined' && projectDirty && !confirm(t('sujo'))) return;
    st.rodando = true;
    box.querySelectorAll('button, select, input').forEach((b) => { b.disabled = true; });
    const prog = box.querySelector('#atp-prog');
    const abertoAntes = (typeof loadedProjectFavorite !== 'undefined' && loadedProjectFavorite && loadedProjectFavorite.id) ? loadedProjectFavorite.id : null;
    const res = [];
    let abriuEditor = false;
    try {
      for (let i = 0; i < lista.length; i++) {
        const row = lista[i];
        prog.textContent = t('prog', { i: i + 1, n: lista.length, nome: row.name || '' });
        const r = { nome: row.name || '', antes: Number(row.cached_value_usd) || 0, depois: Number(row.cached_value_usd) || 0, pu: (row.client_info && row.client_info.price_user_id) || '', erro: null };
        try {
          // 1. "Preço de" (só admin)
          if (escolha !== '__keep' && admin()) {
            const ci = Object.assign({}, row.client_info || {});
            if (escolha) ci.price_user_id = escolha; else delete ci.price_user_id;
            if (((row.client_info && row.client_info.price_user_id) || '') !== escolha) {
              const { error } = await supabaseClient.from('user_projects').update({ client_info: ci }).eq('id', row.id);
              if (error) throw error;
            }
            row.client_info = ci; r.pu = escolha;
          }
          // 2. valor de tabela pelo catálogo de hoje
          if (recalc) {
            if (typeof projectDirty !== 'undefined') projectDirty = false;
            row._fullRow = true;
            const ok = await restoreFavoriteProject(row, true);
            abriuEditor = true;
            if (!ok || ok.ok === false) throw (ok && ok.error) || new Error('load');
            if (typeof projectWaitInteriorsReady === 'function') await projectWaitInteriorsReady();
            const total = await computeOpenProjectLiveTotal();
            if (total == null) throw new Error('—');
            const { error } = await supabaseClient.from('user_projects').update({ cached_value_usd: total, cached_value_at: new Date().toISOString() }).eq('id', row.id).is('frozen_order_id', null);
            if (error) throw error;
            r.depois = total;
            if (typeof projectDirty !== 'undefined') projectDirty = false;
          }
        } catch (err) { r.erro = (err && err.message) || String(err); }
        res.push(r);
      }
    } finally {
      if (abriuEditor) {
        try {
          if (typeof projectDirty !== 'undefined') projectDirty = false;
          if (abertoAntes) {
            const { data } = await supabaseClient.from('user_projects').select('*').eq('id', abertoAntes).single();
            if (data) { data._fullRow = true; await restoreFavoriteProject(data, true); }
          } else if (typeof resetProject === 'function') { projectSlots = []; resetProject(); }
        } catch (e) { console.error('[atualizar preços] reabrir:', e); }
        try { const b = document.querySelector('.portal-tab-btn[data-tab="po-tab-my-orders"]'); if (b) b.click(); } catch (e) { /* fica */ }
      }
      st.rodando = false;
      window.LEGNO_CENTRAL_SUJA = true;
      try { if (typeof cxState !== 'undefined' && cxState) cxState.scope = null; } catch (e) { /* sem a Central nova */ }
      try { if (typeof mpLoad === 'function') mpLoad(); } catch (e) { /* ok */ }
    }
    // resultado
    const cfgs = {};
    for (const r of res) { if (!(r.pu in cfgs)) cfgs[r.pu] = await cfgDe(r.pu || null); }
    prog.textContent = res.some((r) => r.erro) ? t('pronto') + ' (' + res.filter((r) => !r.erro).length + '/' + res.length + ')' : t('pronto');
    box.querySelector('#atp-res').innerHTML = '<table><tr><th>' + esc(t('col_proj')) + '</th><th class="r">' + esc(t('col_tab')) + '</th><th class="r">' + esc(t('col_cli')) + '</th></tr>'
      + res.map((r) => {
        if (r.erro) return '<tr><td>' + esc(r.nome) + '</td><td colspan="2" class="r atp-x">' + esc(t('falhou')) + ': ' + esc(r.erro) + '</td></tr>';
        const mudou = Math.abs(r.depois - r.antes) > 0.5;
        const v = venda(r.depois, cfgs[r.pu]);
        return '<tr><td>' + esc(r.nome) + '</td><td class="r">' + (mudou ? '<s style="color:#9a9083">' + esc(money(r.antes)) + '</s> ' : '') + esc(money(r.depois)) + (mudou ? '' : ' <small style="color:#9a9083">' + esc(t('sem_mud')) + '</small>') + '</td><td class="r"><b>' + (v != null ? esc(money(v)) : '—') + '</b></td></tr>';
      }).join('') + '</table><div class="atp-nota">' + esc(t('prop')) + '</div>';
    const bt = box.querySelector('.atp-bt');
    bt.innerHTML = '<button type="button" class="atp-go" id="atp-ok">' + esc(t('fechar')) + '</button>';
    bt.querySelector('#atp-ok').addEventListener('click', () => { const o = document.getElementById('atp-ov'); if (o) o.remove(); });
  }

  // Ações do cartão do projeto (portal-44 põe data-atp="<project id>")
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-atp]');
    if (!b) return;
    e.preventDefault();
    const id = b.getAttribute('data-atp');
    const { data, error } = await supabaseClient.from('user_projects').select('*').eq('id', id).single();
    if (error || !data) { alert((error && error.message) || 'Project not found'); return; }
    abrir([data], data.client_folder || '');
  });

  window.LegnoAtualizaPrecos = { abrir, t };
})();
