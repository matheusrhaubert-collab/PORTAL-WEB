// ============================================================
// MOTOR ÚNICO DO VALOR DO PROJETO (2026-12-07)
// ============================================================
// Matt (07/12, pasta "Strange - Alex custom" importada pela Amy, CLOSET ELIZA
// aparecendo $0 na Central): "eu quero justamente fazer com que o sistema
// calcule as coisas, não só copie... o valor é uma consequência das peças".
//
// O que estava errado:
//   1. importar pasta (importSharedFolderByCode) gravava as cópias SEM valor;
//   2. o card da lista tentava preencher com um cálculo SIMPLIFICADO
//      (computeProjectSlotsTotal) que não enxerga o interior do Construtor —
//      o Eliza é 6 módulos de Construtor, então ficou sem valor nenhum;
//   3. a Central lia o vazio como $0.
//
// Agora existe UM cálculo só: o do editor (restoreFavoriteProject +
// projectWaitInteriorsReady + computeOpenProjectLiveTotal — o mesmo do $
// Orçamento, da Proposta e do "Atualizar preços"). O cálculo simplificado foi
// apagado do portal-09. Este arquivo é a rotina que aplica o motor completo
// em vários projetos de uma vez (hoje: logo depois de importar uma pasta).
//
// TRAVA (Matt: "o recálculo não pode acontecer para projeto em produção.
// Jamais"): projeto que virou pedido (frozen_order_id) nunca é recalculado —
//   - aqui: relê a linha do banco antes de abrir e pula se tem pedido;
//   - na gravação: update só passa com frozen_order_id IS NULL;
//   - no banco: migration 391 (gatilho) devolve o valor antigo se alguém
//     tentar mudar cached_value_usd de projeto com pedido.
(function () {
  'use strict';
  const TXT = {
    pt: { tit: 'Calculando os valores', sub: '{n} projeto(s) — cada um é aberto e calculado peça por peça.', prog: 'Calculando {i}/{n} — {nome}…',
      ok: 'Valores calculados', parcial: 'Calculados {ok} de {n}', fechar: 'Fechar', pulado: 'já é pedido (valor congelado)',
      falhou: 'não calculou', sem_preco: 'sem preço no catálogo: {lista}', sujo: 'O projeto aberto no editor tem alterações não salvas. Continuar mesmo assim?',
      ocupado: 'Já tem um cálculo rodando.', aviso_save: 'O valor deste projeto não fechou: {lista} sem preço no catálogo. O projeto foi salvo, mas sem valor — avise a fábrica.' },
    en: { tit: 'Calculating values', sub: '{n} project(s) — each one is opened and priced piece by piece.', prog: 'Calculating {i}/{n} — {nome}…',
      ok: 'Values calculated', parcial: 'Calculated {ok} of {n}', fechar: 'Close', pulado: 'already an order (frozen value)',
      falhou: 'not calculated', sem_preco: 'no catalog price: {lista}', sujo: 'The project open in the editor has unsaved changes. Continue anyway?',
      ocupado: 'A calculation is already running.', aviso_save: 'This project\'s value did not close: {lista} has no catalog price. The project was saved, but without a value — please tell the factory.' },
    es: { tit: 'Calculando los valores', sub: '{n} proyecto(s) — cada uno se abre y se calcula pieza por pieza.', prog: 'Calculando {i}/{n} — {nome}…',
      ok: 'Valores calculados', parcial: 'Calculados {ok} de {n}', fechar: 'Cerrar', pulado: 'ya es pedido (valor congelado)',
      falhou: 'no se calculó', sem_preco: 'sin precio en el catálogo: {lista}', sujo: 'El proyecto abierto en el editor tiene cambios sin guardar. ¿Continuar igual?',
      ocupado: 'Ya hay un cálculo en curso.', aviso_save: 'El valor de este proyecto no cerró: {lista} sin precio en el catálogo. El proyecto se guardó, pero sin valor — avisa a la fábrica.' }
  };
  const lang = () => { try { return (typeof I18n !== 'undefined' && I18n.getLanguage && I18n.getLanguage()) || 'en'; } catch (e) { return 'en'; } };
  const t = (k, v) => { let s = (TXT[lang()] || TXT.en)[k]; if (s == null) s = TXT.en[k] || k; Object.keys(v || {}).forEach((x) => { s = s.split('{' + x + '}').join(v[x]); }); return s; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const st = { rodando: false };

  // Módulos do projeto ABERTO que ficaram sem preço (computeOpenProjectLiveTotal devolve null)
  function modulosSemPreco() {
    if (typeof projectSlots === 'undefined' || !Array.isArray(projectSlots)) return [];
    return projectSlots
      .filter((s) => !(s.module && s.module.visual_only) && !s.result)
      .map((s) => (s.module && (s.module.reference || s.module.name)) || '?');
  }

  // Aviso no SALVAR (portal-09): valor não fechou → diz qual módulo, em vez de gravar calado sem valor.
  function avisoSemPreco() {
    const lista = modulosSemPreco();
    if (!lista.length) return;
    alert(t('aviso_save', { lista: Array.from(new Set(lista)).join(', ') }));
  }

  // Calcula UM projeto pelo motor completo e grava. Projeto com pedido: não toca.
  async function recalcularUm(id) {
    const { data: row, error } = await supabaseClient.from('user_projects').select('*').eq('id', id).single();
    if (error) throw error;
    const nome = row.name || '';
    if (row.frozen_order_id) return { nome, pulado: true };
    try {
      row._fullRow = true;
      if (typeof projectDirty !== 'undefined') projectDirty = false;
      const ok = await restoreFavoriteProject(row, true);
      if (!ok || ok.ok === false) throw (ok && ok.error) || new Error('load');
      if (typeof projectWaitInteriorsReady === 'function') await projectWaitInteriorsReady();
      const total = await computeOpenProjectLiveTotal();
      if (total == null) {
        const falta = modulosSemPreco();
        throw new Error(falta.length ? t('sem_preco', { lista: Array.from(new Set(falta)).join(', ') }) : t('falhou'));
      }
      // cached_value_at: o banco troca pela hora dele (migration 392) — marca "calculado agora"
      const { data: upd, error: e2 } = await supabaseClient.from('user_projects')
        .update({ cached_value_usd: total, cached_value_at: new Date().toISOString() }).eq('id', row.id).is('frozen_order_id', null).select('id');
      if (e2) throw e2;
      if (typeof projectDirty !== 'undefined') projectDirty = false;
      return { nome, total, pulado: !(upd && upd.length) };
    } catch (err) {
      return { nome, erro: (err && err.message) || String(err) };
    }
  }

  function css() {
    if (document.getElementById('rcl-css')) return;
    const s = document.createElement('style'); s.id = 'rcl-css';
    s.textContent = '#rcl-ov{position:fixed;inset:0;background:rgba(20,16,12,.45);z-index:100000;display:flex;align-items:center;justify-content:center}'
      + '#rcl-box{background:#fff;border-radius:10px;padding:20px 22px;width:min(460px,92vw);max-height:80vh;overflow:auto;font:14px/1.4 system-ui,sans-serif;color:#2b2520;box-shadow:0 10px 40px rgba(0,0,0,.25)}'
      + '#rcl-box h3{margin:0 0 4px;font-size:17px}#rcl-box .rcl-sub{color:#7a7065;font-size:12.5px;margin-bottom:12px}'
      + '#rcl-box .rcl-prog{font-weight:600;margin:8px 0}#rcl-box ul{list-style:none;padding:0;margin:8px 0}#rcl-box li{padding:3px 0;border-bottom:1px solid #f0ebe4}'
      + '#rcl-box .rcl-x{color:#b3261e}#rcl-box .rcl-p{color:#7a7065}#rcl-box .rcl-bt{text-align:right;margin-top:12px}'
      + '#rcl-box button{background:#5a4632;color:#fff;border:0;border-radius:6px;padding:7px 16px;cursor:pointer}';
    document.head.appendChild(s);
  }

  // Vários projetos (ids), com janela de progresso. No fim o editor volta como
  // estava e a tela volta pra aba de onde veio. Devolve a lista de resultados.
  async function recalcularVarios(ids) {
    ids = (ids || []).filter(Boolean);
    if (!ids.length) return [];
    if (st.rodando) { alert(t('ocupado')); return []; }
    if (typeof projectSlots !== 'undefined' && projectSlots.length && typeof projectDirty !== 'undefined' && projectDirty && !confirm(t('sujo'))) return [];
    st.rodando = true;
    css();
    let ov = document.getElementById('rcl-ov'); if (ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'rcl-ov';
    ov.innerHTML = '<div id="rcl-box"><h3>' + esc(t('tit')) + '</h3><div class="rcl-sub">' + esc(t('sub', { n: ids.length })) + '</div>'
      + '<div class="rcl-prog" id="rcl-prog"></div><ul id="rcl-res"></ul><div class="rcl-bt" id="rcl-bt"></div></div>';
    document.body.appendChild(ov);
    const prog = ov.querySelector('#rcl-prog');
    const ul = ov.querySelector('#rcl-res');
    const abaAntes = document.querySelector('#po-sidebar .portal-tab-btn.active');
    const abertoAntes = (typeof loadedProjectFavorite !== 'undefined' && loadedProjectFavorite && loadedProjectFavorite.id) ? loadedProjectFavorite.id : null;
    const res = [];
    let abriuEditor = false;
    try {
      for (let i = 0; i < ids.length; i++) {
        prog.textContent = t('prog', { i: i + 1, n: ids.length, nome: '' });
        let r;
        try {
          abriuEditor = true;
          r = await recalcularUm(ids[i]);
        } catch (err) {
          r = { nome: '', erro: (err && err.message) || String(err) };
        }
        res.push(r);
        const li = document.createElement('li');
        li.innerHTML = r.erro ? '<span class="rcl-x">✕ ' + esc(r.nome || '') + ' — ' + esc(r.erro) + '</span>'
          : r.pulado ? '<span class="rcl-p">• ' + esc(r.nome) + ' — ' + esc(t('pulado')) + '</span>'
          : '✓ ' + esc(r.nome);
        ul.appendChild(li);
      }
    } finally {
      if (abriuEditor) {
        try {
          if (typeof projectDirty !== 'undefined') projectDirty = false;
          if (abertoAntes) {
            const { data } = await supabaseClient.from('user_projects').select('*').eq('id', abertoAntes).single();
            if (data) { data._fullRow = true; await restoreFavoriteProject(data, true); }
          } else if (typeof resetProject === 'function') { projectSlots = []; resetProject(); }
        } catch (e) { console.error('[recálculo] reabrir:', e); }
        try { if (abaAntes) abaAntes.click(); } catch (e) { /* fica */ }
      }
      st.rodando = false;
      window.LEGNO_CENTRAL_SUJA = true;
      try { if (typeof cxState !== 'undefined' && cxState) cxState.scope = null; } catch (e) { /* sem a Central nova */ }
      try { if (typeof loadProjectFavoritesList === 'function') loadProjectFavoritesList(); } catch (e) { /* ok */ }
      try { if (typeof mpLoad === 'function') mpLoad(); } catch (e) { /* ok */ }
    }
    const okN = res.filter((r) => !r.erro).length;
    prog.textContent = okN === res.length ? t('ok') : t('parcial', { ok: okN, n: res.length });
    const bt = ov.querySelector('#rcl-bt');
    bt.innerHTML = '<button type="button">' + esc(t('fechar')) + '</button>';
    bt.querySelector('button').addEventListener('click', () => ov.remove());
    return res;
  }

  // ---------- ETAPA 2 (opção A): projetos DESATUALIZADOS ----------
  // migration 392: o banco marca price_catalog_state.changed_at toda vez que
  // muda uma tabela que entra no preço; cada projeto guarda cached_value_at
  // (quando foi calculado). Desatualizado = em design (sem pedido, não
  // arquivado) e calculado antes da última mudança, ou nunca calculado.
  // Botão só do admin, no título da Central: "Recalcular desatualizados (N)".
  const TXT2 = {
    pt: { btn: 'Recalcular desatualizados ({n})', tip: 'Projetos em design calculados antes da última mudança de preço no catálogo. Projetos que já são pedido nunca entram.', conf: 'Recalcular {n} projeto(s) pelo motor completo? Leva alguns segundos por projeto e o editor fica ocupado até terminar.' },
    en: { btn: 'Recalculate outdated ({n})', tip: 'Projects in design priced before the last catalog price change. Projects that are already orders never enter.', conf: 'Recalculate {n} project(s) with the full engine? It takes a few seconds per project and the editor stays busy until it ends.' },
    es: { btn: 'Recalcular desactualizados ({n})', tip: 'Proyectos en diseño calculados antes del último cambio de precio en el catálogo. Los que ya son pedido nunca entran.', conf: '¿Recalcular {n} proyecto(s) con el motor completo? Tarda unos segundos por proyecto y el editor queda ocupado hasta terminar.' }
  };
  const t2 = (k, v) => { let s = (TXT2[lang()] || TXT2.en)[k]; Object.keys(v || {}).forEach((x) => { s = s.split('{' + x + '}').join(v[x]); }); return s; };

  async function idsDesatualizados() {
    const { data: est, error: e1 } = await supabaseClient.from('price_catalog_state').select('changed_at').eq('id', 1).maybeSingle();
    if (e1 || !est) return null; // migration 392 não rodou
    const ids = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await supabaseClient.from('user_projects').select('id')
        .is('frozen_order_id', null).is('archived_at', null)
        .or('cached_value_at.is.null,cached_value_at.lt."' + est.changed_at + '"')
        .order('updated_at', { ascending: false }).range(de, de + 999);
      if (error) return null;
      (data || []).forEach((r) => ids.push(r.id));
      if (!data || data.length < 1000) break;
    }
    return ids;
  }

  let botaoOcupado = false;
  async function atualizaBotao() {
    if (window.LEGNO_IS_ADMIN !== true) return;
    const h = document.querySelector('h2[data-i18n="my_orders.title"]');
    if (!h) return;
    let b = document.getElementById('rcl-desat');
    const ids = await idsDesatualizados();
    if (ids == null || !ids.length) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button');
      b.type = 'button'; b.id = 'rcl-desat';
      b.style.cssText = 'margin-left:12px;font-size:12.5px;padding:4px 10px;border-radius:6px;border:1px solid #c9a227;background:#fff8e1;color:#5a4632;cursor:pointer;vertical-align:middle';
      h.appendChild(b);
      b.addEventListener('click', async (e) => {
        e.preventDefault(); e.stopPropagation();
        if (botaoOcupado || st.rodando) return;
        const lista = await idsDesatualizados();
        if (!lista || !lista.length) { b.remove(); return; }
        if (!confirm(t2('conf', { n: lista.length }))) return;
        botaoOcupado = true;
        try { await recalcularVarios(lista); } finally { botaoOcupado = false; atualizaBotao(); }
      });
    }
    b.textContent = t2('btn', { n: ids.length });
    b.title = t2('tip');
  }
  // atualiza ao entrar na Central (e uma vez depois do login)
  document.addEventListener('click', (e) => {
    const tab = e.target.closest && e.target.closest('.portal-tab-btn[data-tab="po-tab-my-orders"]');
    if (tab) setTimeout(() => { atualizaBotao().catch(() => {}); }, 300);
  });
  setTimeout(() => { atualizaBotao().catch(() => {}); }, 8000);

  window.LegnoRecalculo = { recalcularUm, recalcularVarios, modulosSemPreco, avisoSemPreco, idsDesatualizados, atualizaBotao };
})();
