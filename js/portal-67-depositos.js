// portal-67 — DEPÓSITOS DO BANCO e PAGADORES CONHECIDOS (03/12/2026, migration 373 + função pay-agent).
// Matt: "vamos fazer os pagamentos funcionarem" — o agente lê o aviso de Zelle/wire, acha a invoice e dá
// baixa no QuickBooks; quando fica em dúvida, a fábrica escolhe aqui.
//  * Rodapé da Central (admin): link "Depósitos (n)" ao lado do QuickBooks → janela #pg-dep:
//    depósitos a confirmar com as invoices prováveis ("Aplicar aqui"), "Ignorar", colar um aviso pra testar,
//    e o liga/desliga do modo teste (modo teste = o agente só sugere).
//  * Ficha da empresa (My company › People): bloco "Pagadores do Zelle/wire" (account_payers).
// Não edita nenhum arquivo: embrulha cxQbFoot (portal-44) e pcTaxDocsHtml/pcTaxDocsLoad (portal-43).
(function () {
  if (typeof window === 'undefined') return;
  const TXT = {
    pt: { link: 'Depósitos', title: 'Depósitos do banco', none: 'Nenhum depósito esperando confirmação.', apply: 'Aplicar aqui', ignore: 'Ignorar', cand: 'Invoices em aberto prováveis', nocand: 'Nenhuma invoice em aberto com esse valor/pagador.', test: 'Testar: cole o texto de um aviso do banco', run: 'Processar aviso', mode_on: 'Modo teste LIGADO (o agente só sugere)', mode_off: 'Baixa automática LIGADA', toggle: 'Trocar', recent: 'Últimos aplicados', st_suggested: 'a confirmar', st_unmatched: 'sem par', st_auto: 'automático', st_resolved: 'confirmado', st_ignored: 'ignorado', st_test: 'teste', inv: 'Invoice', open: 'em aberto', role_full: 'total', role_deposit: 'entrada 50%', role_balance: 'saldo 50%', q_apply: 'Aplicar {v} de {p} nessas invoices e registrar no QuickBooks?', q_mode: 'Trocar o modo do agente?', need: 'Falta rodar a migration 373 no Supabase.', close: 'Fechar', payers: 'Pagadores do Zelle/wire', payers_hint: 'Nomes que aparecem no aviso do banco quando esta loja paga. O agente aprende sozinho quando você confirma um depósito.', add: '+ Adicionar', q_name: 'Nome exatamente como aparece no banco:', learned: 'aprendido', manual: 'manual', del: 'tirar' },
    en: { link: 'Deposits', title: 'Bank deposits', none: 'No deposits waiting for confirmation.', apply: 'Apply here', ignore: 'Ignore', cand: 'Likely open invoices', nocand: 'No open invoice with this amount/payer.', test: 'Test: paste the text of a bank notice', run: 'Process notice', mode_on: 'TEST mode ON (the agent only suggests)', mode_off: 'Automatic posting ON', toggle: 'Switch', recent: 'Recently applied', st_suggested: 'to confirm', st_unmatched: 'no match', st_auto: 'automatic', st_resolved: 'confirmed', st_ignored: 'ignored', st_test: 'test', inv: 'Invoice', open: 'open', role_full: 'full', role_deposit: '50% deposit', role_balance: '50% balance', q_apply: 'Apply {v} from {p} to these invoices and record it in QuickBooks?', q_mode: "Switch the agent's mode?", need: 'Migration 373 still has to be run in Supabase.', close: 'Close', payers: 'Zelle/wire payers', payers_hint: 'Names that show up on the bank notice when this store pays. The agent learns them when you confirm a deposit.', add: '+ Add', q_name: 'Name exactly as the bank shows it:', learned: 'learned', manual: 'manual', del: 'remove' },
    es: { link: 'Depósitos', title: 'Depósitos del banco', none: 'Ningún depósito esperando confirmación.', apply: 'Aplicar aquí', ignore: 'Ignorar', cand: 'Facturas abiertas probables', nocand: 'Ninguna factura abierta con este valor/pagador.', test: 'Probar: pegue el texto de un aviso del banco', run: 'Procesar aviso', mode_on: 'Modo prueba ACTIVO (el agente solo sugiere)', mode_off: 'Cobro automático ACTIVO', toggle: 'Cambiar', recent: 'Últimos aplicados', st_suggested: 'por confirmar', st_unmatched: 'sin par', st_auto: 'automático', st_resolved: 'confirmado', st_ignored: 'ignorado', st_test: 'prueba', inv: 'Factura', open: 'abierto', role_full: 'total', role_deposit: 'anticipo 50%', role_balance: 'saldo 50%', q_apply: '¿Aplicar {v} de {p} a estas facturas y registrarlo en QuickBooks?', q_mode: '¿Cambiar el modo del agente?', need: 'Falta ejecutar la migration 373 en Supabase.', close: 'Cerrar', payers: 'Pagadores de Zelle/wire', payers_hint: 'Nombres que aparecen en el aviso del banco cuando esta tienda paga. El agente los aprende al confirmar un depósito.', add: '+ Agregar', q_name: 'Nombre exactamente como lo muestra el banco:', learned: 'aprendido', manual: 'manual', del: 'quitar' }
  };
  const lang = () => { try { const l = (window.I18n && I18n.lang && I18n.lang()) || document.documentElement.lang || 'en'; return /^pt/.test(l) ? 'pt' : /^es/.test(l) ? 'es' : 'en'; } catch (e) { return 'en'; } };
  const T = (k, v) => { let t = (TXT[lang()] || TXT.en)[k] || TXT.en[k] || k; Object.keys(v || {}).forEach((x) => { t = t.split('{' + x + '}').join(v[x]); }); return t; };
  const E = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const M = (v) => '$' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const admin = () => (typeof cxAdmin === 'function' ? cxAdmin() : window.LEGNO_IS_ADMIN === true);
  const st = { n: 0, rows: [], recent: [], cfg: null, ok: true, busy: false, msg: '', orders: {}, accNames: {} };

  async function contar() {
    if (!admin() || typeof supabaseClient === 'undefined') return;
    try {
      const r = await supabaseClient.from('bank_deposits').select('id', { count: 'exact', head: true }).in('status', ['suggested', 'unmatched']);
      if (!r.error) { st.n = r.count || 0; st.ok = true; } else st.ok = false;
    } catch (e) { st.ok = false; }
  }
  async function chama(body) {
    const { data, error } = await supabaseClient.functions.invoke('pay-agent', { body });
    if (error) { let m = error.message; try { const j = await error.context.json(); if (j && j.error) m = j.error; } catch (e) { /* genérica */ } throw new Error(m); }
    if (data && data.error) throw new Error(data.error);
    return data || {};
  }
  async function carrega() {
    const a = await supabaseClient.from('bank_deposits').select('*').in('status', ['suggested', 'unmatched']).order('created_at', { ascending: false }).limit(50);
    if (a.error) { st.ok = false; return; }
    st.ok = true;
    st.rows = a.data || [];
    const b = await supabaseClient.from('bank_deposits').select('*').in('status', ['auto', 'resolved', 'ignored']).order('created_at', { ascending: false }).limit(15);
    st.recent = b.error ? [] : (b.data || []);
    const c = await supabaseClient.from('pay_agent_settings').select('*').eq('id', 1).maybeSingle();
    st.cfg = c.error ? null : c.data;
    // números dos pedidos e nomes das lojas das invoices candidatas
    const ids = new Set(); const accs = new Set();
    st.rows.concat(st.recent).forEach((d) => { (d.candidates || []).forEach((u) => { (u.orders || []).forEach((x) => ids.add(x)); if (u.account_id) accs.add(u.account_id); }); (d.order_ids || []).forEach((x) => ids.add(x)); if (d.account_id) accs.add(d.account_id); });
    if (ids.size) { const o = await supabaseClient.from('orders').select('id, factory_number, po_name, invoice_number').in('id', Array.from(ids)); (o.data || []).forEach((r) => { st.orders[r.id] = r; }); }
    if (accs.size) { try { const t = await supabaseClient.rpc('account_tree'); (t.data || []).forEach((r) => { st.accNames[r.id] = r.trade_name || r.legal_name; }); } catch (e) { /* sem nomes */ } }
    st.n = st.rows.length;
  }
  const num = (id) => { const o = st.orders[id]; return o ? (Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : (o.po_name || id.slice(0, 6))) : id.slice(0, 6); };
  function linhaDep(d, comAcoes) {
    const cands = d.candidates || [];
    return '<div class="pgd-dep"><div class="pgd-h"><b>' + E(M(d.amount)) + '</b> · ' + E(d.payer || '—') + ' <small>' + E((d.source || '').toUpperCase()) + (d.confirmation ? ' #' + E(d.confirmation) : '') + ' · ' + E(new Date(d.received_at || d.created_at).toLocaleString()) + '</small> <span class="pgd-st pgd-' + E(d.status) + '">' + E(T('st_' + d.status)) + '</span></div>'
      + (d.reason ? '<div class="pgd-why">' + E(d.reason) + '</div>' : '')
      + (comAcoes
        ? (cands.length ? '<div class="pgd-cands"><small>' + E(T('cand')) + '</small>' + cands.map((u) => '<div class="pgd-c"><span>' + E(st.accNames[u.account_id] || '—') + ' · ' + E(T('inv')) + ' ' + E(u.invoice_id) + ' (' + E(T('role_' + (u.role || 'full'))) + ') · ' + E(T('open')) + ' <b>' + E(M(u.open)) + '</b> · ' + E((u.orders || []).map(num).join(', ')) + '</span><button type="button" data-pgd="apply" data-dep="' + E(d.id) + '" data-orders="' + E((u.orders || []).join(',')) + '">' + E(T('apply')) + '</button></div>').join('') + '</div>' : '<div class="pgd-why">' + E(T('nocand')) + '</div>')
          + '<div class="pgd-act"><button type="button" class="secondary" data-pgd="ignore" data-dep="' + E(d.id) + '">' + E(T('ignore')) + '</button></div>'
        : (d.order_ids && d.order_ids.length ? '<div class="pgd-why">→ ' + E(d.order_ids.map(num).join(', ')) + '</div>' : ''))
      + '</div>';
  }
  function render() {
    let ov = document.getElementById('pg-dep');
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'pg-dep';
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:10006;display:flex;align-items:flex-start;justify-content:center;padding:24px 12px;overflow:auto';
      ov.addEventListener('click', clique);   // clicar fora NÃO fecha
      document.body.appendChild(ov);
      if (!document.getElementById('pg-dep-css')) {
        const css = document.createElement('style'); css.id = 'pg-dep-css';
        css.textContent = '#pg-dep .pgd-box{background:#fff;border-radius:12px;max-width:900px;width:100%;padding:18px 20px;color:#222}#pg-dep h3{margin:0 0 10px}#pg-dep .pgd-dep{border:1px solid #e5e0d8;border-radius:8px;padding:10px 12px;margin:8px 0}#pg-dep .pgd-h small{color:#777}#pg-dep .pgd-why{font-size:12px;color:#6b5a3a;margin-top:4px}#pg-dep .pgd-c{display:flex;gap:8px;align-items:center;justify-content:space-between;border-top:1px dashed #eee;padding:5px 0;font-size:13px}#pg-dep .pgd-st{font-size:11px;padding:2px 7px;border-radius:10px;background:#eee;margin-left:6px}#pg-dep .pgd-suggested{background:#fff3cd;color:#7a5a00}#pg-dep .pgd-unmatched{background:#fde2e1;color:#9a2b1e}#pg-dep .pgd-auto,#pg-dep .pgd-resolved{background:#dff3e4;color:#23793c}#pg-dep button{color:#222}#pg-dep .pgd-act{margin-top:6px}#pg-dep textarea{width:100%;min-height:70px}#pg-dep .pgd-mode{display:flex;gap:10px;align-items:center;margin:6px 0 10px;font-size:13px}';
        document.head.appendChild(css);
      }
    }
    const c = st.cfg || { test_mode: true };
    ov.innerHTML = '<div class="pgd-box"><div style="display:flex;justify-content:space-between;align-items:center"><h3>' + E(T('title')) + '</h3><button type="button" class="secondary" data-pgd="close">' + E(T('close')) + '</button></div>'
      + (!st.ok ? '<p class="error">' + E(T('need')) + '</p>' : '')
      + '<div class="pgd-mode"><b style="color:' + (c.test_mode ? '#7a5a00' : '#23793c') + '">' + E(c.test_mode ? T('mode_on') : T('mode_off')) + '</b><button type="button" class="secondary" data-pgd="mode">' + E(T('toggle')) + '</button></div>'
      + (st.msg ? '<p class="me-msg ok">' + E(st.msg) + '</p>' : '')
      + (st.rows.length ? st.rows.map((d) => linhaDep(d, true)).join('') : '<p class="hint">' + E(T('none')) + '</p>')
      + '<details style="margin-top:12px"><summary>' + E(T('test')) + '</summary><textarea id="pgd-txt" placeholder="We have successfully deposited the $1,150.00 payment from ..."></textarea><button type="button" data-pgd="ingest">' + E(T('run')) + '</button></details>'
      + (st.recent.length ? '<details style="margin-top:8px"><summary>' + E(T('recent')) + '</summary>' + st.recent.map((d) => linhaDep(d, false)).join('') + '</details>' : '')
      + '</div>';
  }
  async function abrir() { st.msg = ''; try { await carrega(); } catch (e) { st.ok = false; } render(); }
  async function clique(e) {
    const b = e.target.closest('[data-pgd]'); if (!b || st.busy) return;
    const a = b.getAttribute('data-pgd');
    if (a === 'close') { const ov = document.getElementById('pg-dep'); if (ov) ov.remove(); await contar(); if (typeof mpRender === 'function') mpRender(); return; }
    st.busy = true; b.disabled = true;
    try {
      if (a === 'mode') { if (confirm(T('q_mode'))) { const r = await chama({ action: 'settings', test_mode: !(st.cfg ? st.cfg.test_mode !== false : true) }); st.cfg = Object.assign({}, st.cfg, r); } }
      if (a === 'ignore') { await chama({ action: 'ignore', deposit_id: b.getAttribute('data-dep') }); }
      if (a === 'apply') {
        const d = st.rows.find((x) => x.id === b.getAttribute('data-dep'));
        if (d && confirm(T('q_apply', { v: M(d.amount), p: d.payer || '—' }))) { await chama({ action: 'resolve', deposit_id: d.id, order_ids: (b.getAttribute('data-orders') || '').split(',').filter(Boolean), learn: true }); }
      }
      if (a === 'ingest') {
        const t = (document.getElementById('pgd-txt') || {}).value || '';
        if (t.trim()) { const r = await chama({ action: 'ingest', text: t, subject: 'manual test' }); st.msg = (r.status || r.decision || '') + ' — ' + (r.reason || (r.not_a_deposit ? 'not a deposit' : r.duplicate ? 'duplicate' : '')); }
      }
      await carrega();
    } catch (err) { alert((err && err.message) || String(err)); }
    st.busy = false; render();
  }

  // ---- rodapé da Central: link "Depósitos (n)" ----
  function liga() {
    if (typeof window.cxQbFoot !== 'function') return false;
    if (window.cxQbFoot.__pgd) return true;
    const orig = window.cxQbFoot;
    window.cxQbFoot = function () {
      const h = orig.apply(this, arguments);
      if (!admin()) return h;
      return h + '<button type="button" class="cx-link" data-pgd-open="1"' + (st.n ? ' style="font-weight:700;color:#9a5a00"' : '') + '>' + E(T('link')) + (st.n ? ' (' + st.n + ')' : '') + '</button>';
    };
    window.cxQbFoot.__pgd = true;
    document.addEventListener('click', (e) => { if (e.target.closest('[data-pgd-open]')) { e.preventDefault(); e.stopPropagation(); abrir(); } }, true);
    contar().then(() => { if (st.n && typeof mpRender === 'function') mpRender(); });
    setInterval(() => { contar(); }, 60000);
    return true;
  }

  // ---- ficha da empresa: pagadores conhecidos ----
  function pcAtual() { try { return (typeof meState !== 'undefined' && meState && meState.pc) || null; } catch (e) { return null; } }
  function ligaFicha() {
    if (typeof window.pcTaxDocsHtml !== 'function' || typeof window.pcTaxDocsLoad !== 'function') return false;
    if (window.pcTaxDocsHtml.__pgd) return true;
    const origH = window.pcTaxDocsHtml; const origL = window.pcTaxDocsLoad;
    window.pcTaxDocsLoad = async function (c) {
      await origL.apply(this, arguments);
      c.payers = []; c.payersErr = false;
      if (!c.acc) return;
      try { const r = await supabaseClient.from('account_payers').select('*').eq('account_id', c.acc.id).order('created_at'); if (!r.error) c.payers = r.data || []; else c.payersErr = true; } catch (e) { c.payersErr = true; }
      // cliente do QuickBooks ligado à loja (migration 378)
      c.qbc = null;
      try { const r = await supabaseClient.from('accounts').select('qbo_customer_id, qbo_customer_name').eq('id', c.acc.id).maybeSingle(); if (!r.error && r.data) c.qbc = r.data; } catch (e) { /* sem a 378 */ }
    };
    window.pcTaxDocsHtml = function (c, fab) {
      const h = origH.apply(this, arguments);
      if (c.payersErr) return h;
      const lista = (c.payers || []).map((p) => '<span style="display:inline-flex;gap:4px;align-items:center;border:1px solid #ddd;border-radius:12px;padding:2px 8px;margin:2px;font-size:12px">' + E(p.payer_name) + ' <small style="color:#888">' + E(T(p.source === 'learned' ? 'learned' : 'manual')) + '</small>' + (fab ? ' <a href="#" data-pgp="del" data-id="' + E(p.id) + '" style="color:#9a2b1e">' + E(T('del')) + '</a>' : '') + '</span>').join('');
      // 03/12 (Matt: "colocar esse cadastro no cadastro do dealer, pra sempre dar match"): cliente do QuickBooks da loja
      const QC = { pt: ['Cliente no QuickBooks', 'Não ligado — a invoice não é gerada até escolher.', 'Escolher cliente', 'Trocar', 'Desligar'], es: ['Cliente en QuickBooks', 'Sin vincular — la factura no se genera hasta elegirlo.', 'Elegir cliente', 'Cambiar', 'Desvincular'] }[lang()] || ['QuickBooks customer', 'Not linked — no invoice is created until one is chosen.', 'Choose customer', 'Change', 'Unlink'];
      const qbBloco = !fab || !c.qbc ? '' : '<div style="margin:8px 0 4px"><b style="font-size:13px">' + E(QC[0]) + '</b><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px">'
        + (c.qbc.qbo_customer_id ? '<span style="border:1px solid #9fd3b6;color:#1f7a4d;border-radius:12px;padding:2px 10px;font-size:13px">✓ ' + E(c.qbc.qbo_customer_name || ('#' + c.qbc.qbo_customer_id)) + '</span><button type="button" class="secondary" data-pgq="pick">' + E(QC[3]) + '</button><a href="#" data-pgq="unlink" style="color:#9a2b1e;font-size:12px">' + E(QC[4]) + '</a>'
          : '<span class="hint" style="color:#9a5b12">' + E(QC[1]) + '</span><button type="button" data-pgq="pick">' + E(QC[2]) + '</button>') + '</div></div>';
      return h + qbBloco + '<div style="margin:8px 0 4px"><b style="font-size:13px">' + E(T('payers')) + '</b><p class="hint" style="margin:2px 0">' + E(T('payers_hint')) + '</p>' + lista + ' <button type="button" class="secondary" data-pgp="add">' + E(T('add')) + '</button></div>';
    };
    window.pcTaxDocsHtml.__pgd = true;
    // escolher / desligar o cliente do QuickBooks da loja
    document.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-pgq]'); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      const c = pcAtual(); if (!c || !c.acc) return;
      const call = async (body) => { const { data, error } = await supabaseClient.functions.invoke('qbo-invoice', { body }); if (error) { let m = error.message; try { const j = await error.context.json(); if (j && j.error) m = j.error; } catch (x) { /* */ } throw new Error(m); } if (data && data.error) throw new Error(data.error); return data || {}; };
      try {
        const a = b.getAttribute('data-pgq');
        if (a === 'unlink') { if (!confirm('OK?')) return; await call({ action: 'unlink_customer', account_id: c.acc.id }); }
        else if (a === 'pick') {
          // 08/12 (Matt: "não estou encontrando o customer... dropdown com todos"): lista TODOS
          // os clientes do QuickBooks, com busca que filtra enquanto digita (nome, empresa, e-mail).
          document.getElementById('pg-qbc')?.remove();
          const ov = document.createElement('div'); ov.id = 'pg-qbc';
          ov.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;padding:16px';
          const LQ = { pt: ['Cliente no QuickBooks', 'Buscar por nome, empresa ou e-mail…', 'Carregando os clientes do QuickBooks…', 'Nenhum cliente com esse nome.', 'clientes', 'Cancelar'], es: ['Cliente en QuickBooks', 'Buscar por nombre, empresa o e-mail…', 'Cargando los clientes de QuickBooks…', 'Ningún cliente con ese nombre.', 'clientes', 'Cancelar'] }[lang()] || ['QuickBooks customer', 'Search by name, company or e-mail…', 'Loading QuickBooks customers…', 'No customer with that name.', 'customers', 'Cancel'];
          ov.innerHTML = '<div style="background:#fff;border-radius:10px;padding:18px 20px;width:min(560px,94vw);max-height:calc(100vh - 32px);display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.25);font-size:14px;color:#222">'
            + '<h3 style="margin:0 0 10px;font-size:16px">' + E(LQ[0]) + '</h3>'
            + '<input type="search" id="pg-qbc-q" placeholder="' + E(LQ[1]) + '" style="width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #ccc;border-radius:8px;font-size:14px;margin-bottom:6px">'
            + '<div id="pg-qbc-n" style="font-size:12px;color:#888;margin-bottom:6px">' + E(LQ[2]) + '</div>'
            + '<div id="pg-qbc-l" style="overflow:auto;flex:1;min-height:120px"></div>'
            + '<div style="text-align:right;margin-top:8px"><button type="button" data-pgqc="" style="color:#333;background:#fff;border:1px solid #ccc;border-radius:6px;padding:6px 12px">' + E(LQ[5]) + '</button></div></div>';
          document.body.appendChild(ov);
          const inp = ov.querySelector('#pg-qbc-q'); inp.value = c.acc.trade_name || c.acc.legal_name || ''; inp.focus(); inp.select();
          let todos = null;
          const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
          const pinta = () => {
            if (!todos) return;
            const termo = sem(inp.value).trim().split(/\s+/).filter(Boolean);
            const lst = todos.filter((x) => { const t = sem([x.name, x.company, x.email].join(' ')); return termo.every((w) => t.includes(w)); });
            ov.querySelector('#pg-qbc-n').textContent = lst.length ? lst.length + ' / ' + todos.length + ' ' + LQ[4] : LQ[3] + ' (' + todos.length + ' ' + LQ[4] + ')';
            ov.querySelector('#pg-qbc-l').innerHTML = lst.slice(0, 300).map((x) => '<button type="button" data-pgqc="' + E(x.id) + '" style="display:block;width:100%;text-align:left;margin:0 0 6px;padding:8px 10px;border:1px solid #ddd;border-radius:8px;background:#fff;color:#222;cursor:pointer"><b>' + E(x.name) + '</b>' + (x.company && x.company !== x.name ? ' <span style="color:#777">· ' + E(x.company) + '</span>' : '') + (x.email ? '<br><small style="color:#888">' + E(x.email) + '</small>' : '') + '</button>').join('');
          };
          inp.addEventListener('input', pinta);
          const cidP = new Promise((ok) => {
            ov.addEventListener('click', (ev) => { const x = ev.target.closest('[data-pgqc]'); if (x) ok(x.getAttribute('data-pgqc')); });
            inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { const f = ov.querySelector('#pg-qbc-l [data-pgqc]'); if (f) ok(f.getAttribute('data-pgqc')); } if (ev.key === 'Escape') ok(''); });
          });
          call({ action: 'customers', q: '' }).then((r) => { todos = r.customers || []; pinta(); }, (err) => { ov.querySelector('#pg-qbc-n').textContent = (err && err.message) || String(err); });
          const cid = await cidP;
          ov.remove();
          if (!cid) return;
          await call({ action: 'link_customer', account_id: c.acc.id, customer_id: cid });
        }
        await window.pcTaxDocsLoad(c);
        if (typeof mePersonRender === 'function') mePersonRender();
      } catch (err) { alert((err && err.message) || String(err)); }
    }, true);
    document.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-pgp]'); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      const c = pcAtual(); if (!c || !c.acc) return;
      try {
        if (b.getAttribute('data-pgp') === 'add') {
          const nome = prompt(T('q_name'), ''); if (!nome || !nome.trim()) return;
          const key = nome.toUpperCase().replace(/\b(LLC|L L C|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LTD|THE|GROUP)\b/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
          const r = await supabaseClient.from('account_payers').insert({ account_id: c.acc.id, payer_name: nome.trim(), payer_key: key, source: 'manual' });
          if (r.error) throw r.error;
        } else {
          const r = await supabaseClient.from('account_payers').delete().eq('id', b.getAttribute('data-id'));
          if (r.error) throw r.error;
        }
        await window.pcTaxDocsLoad(c);
        if (typeof mePersonRender === 'function') mePersonRender();
      } catch (err) { alert((err && err.message) || String(err)); }
    }, true);
    return true;
  }

  let tent = 0;
  const iv = setInterval(() => { const a = liga(); const b = ligaFicha(); if ((a && b) || ++tent > 60) clearInterval(iv); }, 500);
  window.LegnoDepositos = { abrir, contar };
})();
