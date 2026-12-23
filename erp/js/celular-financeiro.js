/* App do celular — FINANCEIRO e sininho (22/12/2026, migration 426). Só administrador.
 *
 * Matt: "botão financeiro ... que enxerga as notas geradas e pagamentos ligados
 * nessas notas, valores" + "sininho quando tiver pagamento ou pedido novo".
 *
 * "bem simples e botão confirmar: você atualiza o QuickBooks e depois o sistema se
 * atualiza com o QuickBooks. A informação vem do Quick".
 *
 * Em cima: Zelles esperando. Confirmar = a função app-financeiro lança no QuickBooks
 * SÓ nas invoices escolhidas e o portal relê o QuickBooks. Esta tela nunca grava "pago".
 * Embaixo: invoices, RPC app_financeiro_invoices (mesma conta de pago da Central).
 * Tocar numa invoice: função app-financeiro lê os pagamentos dela no QuickBooks.
 */
CEL.FIN_VISTO = 'cel_fin_visto';
CEL.din = function (v) { return '$' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
CEL.finVisto = function () { try { return localStorage.getItem(CEL.FIN_VISTO) || ''; } catch (e) { return ''; } };
CEL.finFuncao = async function (corpo) {
  const r = await DATA.sb().functions.invoke('app-financeiro', { body: corpo });
  if (r.error) {
    let m = r.error.message; try { const j = await r.error.context.json(); if (j && j.error) m = j.error; } catch (e) { /* sem corpo */ }
    throw new Error(m);
  }
  return r.data;
};

/* ---------------- botão com o número de avisos novos ---------------- */
CEL.finBadge = async function () {
  try {
    const desde = CEL.finVisto() || new Date(Date.now() - 86400000).toISOString();
    const r = await DATA.sb().from('app_avisos').select('id', { count: 'exact', head: true }).not('tipo', 'in', '(lote,lead)').gt('created_at', desde);
    const b = CEL.$('fin-badge'); if (b && r.count) { b.textContent = r.count; b.style.display = ''; }
  } catch (e) { /* sem a migration 426: só não mostra o número */ }
};

/* ---------------- tela ---------------- */
CEL.telaFinanceiro = function (aba) {
  if (!DATA.isAdmin) return CEL.home();
  CEL.tela = 'financeiro'; CEL._religa = null; CEL.finAba = aba || 'invoices';
  const ab = function (k, l) { return '<button class="cel-chip' + (CEL.finAba === k ? ' on' : '') + '" onclick="CEL.telaFinanceiro(\'' + k + '\')">' + l + '</button>'; };
  CEL.render(CEL.topo('Financeiro') + '<div id="fin-sino"></div>' +
    '<div class="cel-chips">' + ab('invoices', 'Invoices') + ab('avisos', '🔔 Avisos') + '</div>' +
    '<div id="fin-corpo"><div class="cel-msg">Carregando…</div></div>' +
    '<button class="cel-link" onclick="CEL.telaFinanceiro(\'' + CEL.finAba + '\')">↻ atualizar</button>');
  CEL.sinoBarra();
  if (CEL.finAba === 'avisos') CEL.finAvisos(); else CEL.finInvoices();
};
CEL.finErro = function (aba, e) {
  if (CEL.tela !== 'financeiro' || CEL.finAba !== aba) return;
  const el = CEL.$('fin-corpo'); if (!el) return;
  const m = String((e && e.message) || e);
  el.innerHTML = '<div class="cel-card err"><div class="s">' + CEL.esc(m) + '</div>' + (/app_(financeiro|avisos)/.test(m) ? '<div class="k">Falta rodar a migration 426 no Supabase.</div>' : '') + '</div>';
};
CEL.finInvoices = async function () {
  const r = await DATA.sb().rpc('app_financeiro_invoices');
  if (r.error) return CEL.finErro('invoices', r.error);
  if (CEL.tela !== 'financeiro' || CEL.finAba !== 'invoices') return;
  CEL.finDados = (r.data || []).filter(function (i) { return CEL.FIN_TESTE.indexOf(String(i.invoice || '')) < 0; }); CEL.finFiltro = CEL.finFiltro || 'aberto';
  const el = CEL.$('fin-corpo'); if (!el) return;
  el.innerHTML = '<div id="fin-z"></div><div id="fin-tot"></div><div class="cel-form"><input id="fin-q" placeholder="Buscar loja, invoice, pasta…" value="' + CEL.esc(CEL.finQ || '') + '" oninput="CEL.finQ=this.value;CEL.finLista()"></div>' +
    '<div class="cel-chips" id="fin-f"></div><div id="fin-lista"></div>';
  CEL.finLista(); CEL.finZelle();
};
// invoice de teste (Matt, 22/12): não aparece em aberto nem soma; a lista é a mesma do portal-44 (CX_INV_TESTE)
CEL.FIN_TESTE = ['INV-000005'];
CEL.finSit = function (i) { const s = Number(i.total) - Number(i.pago); return s < 0.01 ? 'pago' : Number(i.pago) > 0.009 ? 'parcial' : 'nada'; };
CEL.finLista = function () {
  const el = CEL.$('fin-lista'); if (!el) return;
  const q = String(CEL.finQ || '').trim().toLowerCase();
  const da = CEL.finDados.filter(function (i) { return !q || [i.loja, i.invoice, i.pasta, i.pedidos].join(' ').toLowerCase().indexOf(q) >= 0; });
  const abertas = da.filter(function (i) { return CEL.finSit(i) !== 'pago'; }), pagas = da.filter(function (i) { return CEL.finSit(i) === 'pago'; });
  const l = CEL.finFiltro === 'pago' ? pagas : CEL.finFiltro === 'todas' ? da : abertas;
  const chip = function (k, t) { return '<button class="cel-chip' + (CEL.finFiltro === k ? ' on' : '') + '" onclick="CEL.finFiltro=\'' + k + '\';CEL.finLista()">' + t + '</button>'; };
  CEL.$('fin-f').innerHTML = chip('aberto', 'Em aberto ' + abertas.length) + chip('pago', 'Pagas ' + pagas.length) + chip('todas', 'Todas');
  const soma = function (c) { return l.reduce(function (t, i) { return t + (c === 'saldo' ? Math.max(0, i.total - i.pago) : Number(i[c]) || 0); }, 0); };
  CEL.$('fin-tot').innerHTML = '<div class="cel-card fin-tot"><div><span class="k">TOTAL</span><b>' + CEL.din(soma('total')) + '</b></div><div><span class="k">PAGO</span><b class="fin-ok">' + CEL.din(soma('pago')) + '</b></div><div><span class="k">FALTA</span><b class="fin-fal">' + CEL.din(soma('saldo')) + '</b></div></div>';
  el.innerHTML = l.map(function (i) {
    const st = CEL.finSit(i), saldo = Math.max(0, i.total - i.pago), n = CEL.finDados.indexOf(i);
    return '<div class="cel-card fin-inv fin-' + st + '"><button class="fin-abre" onclick="CEL.finAbre(' + n + ')">' +
      '<div class="fin-l1"><b>Invoice ' + CEL.esc(i.invoice || '—') + '</b><b>' + CEL.din(i.total) + '</b></div>' +
      '<div class="s">' + CEL.esc([i.loja, i.pasta].filter(Boolean).join(' · ')) + '</div>' +
      '<div class="fin-l1 s"><span class="fin-ok">Pago ' + CEL.din(i.pago) + '</span><span>' + (st === 'pago' ? '✓ Quitada' : '<b class="fin-fal">Falta ' + CEL.din(saldo) + '</b>') + '</span></div>' +
      (st !== 'pago' && i.entregue ? '<div class="k fin-fal">Já entregue, com saldo em aberto</div>' : '') +
      '</button><div class="fin-pg" id="fin-pg-' + n + '" style="display:none"></div></div>';
  }).join('') || '<div class="cel-msg">Nenhuma invoice aqui.</div>';
};
CEL.finAbre = async function (n) {
  const el = CEL.$('fin-pg-' + n), i = CEL.finDados[n]; if (!el || !i) return;
  if (el.style.display !== 'none') { el.style.display = 'none'; return; }
  el.style.display = '';
  const cab = '<div class="k">Pedidos ' + CEL.esc(i.pedidos || '—') + (i.emitida ? ' · ' + new Date(i.emitida).toLocaleDateString('pt-BR') : '') + ' · tax ' + CEL.din(i.tax) + '</div>';
  el.innerHTML = cab + '<div class="s">Lendo os pagamentos no QuickBooks…</div>';
  let r; try { r = await CEL.finFuncao({ action: 'pagamentos', invoice: i.invoice, qbo_id: i.qbo_id }); } catch (e) { r = { ok: false, motivo: e.message }; }
  if (!el.isConnected) return;
  if (!r || !r.ok) { el.innerHTML = cab + '<div class="s">' + CEL.esc((r && r.motivo) || 'Não consegui ler o QuickBooks.') + '</div>'; return; }
  const dif = Math.abs((Number(r.total) - Number(r.saldo)) - Number(i.pago)) >= 0.01 || Math.abs(Number(r.total) - Number(i.total)) >= 0.01;
  el.innerHTML = cab + '<div class="k" style="margin-top:10px">PAGAMENTOS NO QUICKBOOKS</div>' +
    (r.pagamentos.map(function (p) {
      const d = String(p.data || '').split('-');
      return '<div class="fin-p"><div><b>' + CEL.din(p.valor) + '</b><small>' + CEL.esc([p.ref ? 'nº ' + p.ref : '', Math.abs(p.total - p.valor) >= 0.01 ? 'parte de um pagamento de ' + CEL.din(p.total) : ''].filter(Boolean).join(' · ')) + '</small></div><span>' + (d.length === 3 ? d[2] + '/' + d[1] + '/' + d[0] : '') + '</span></div>';
    }).join('') || '<div class="s">Nenhum pagamento lançado nesta invoice.</div>') +
    (dif ? '<div class="fin-dif">No QuickBooks está diferente do portal: total ' + CEL.din(r.total) + ', falta ' + CEL.din(r.saldo) + '.</div>' : '');
};
CEL.finAvisos = async function () {
  const visto = CEL.finVisto();
  const r = await DATA.sb().from('app_avisos').select('id, created_at, tipo, titulo, texto').not('tipo', 'in', '(lote,lead)').order('created_at', { ascending: false }).limit(60);
  if (r.error) return CEL.finErro('avisos', r.error);
  if (CEL.tela !== 'financeiro' || CEL.finAba !== 'avisos') return;
  const l = r.data || []; const IC = { pedido: '📦', pagamento: '💵', zelle: '🏦' };
  CEL.$('fin-corpo').innerHTML = l.map(function (a) {
    return '<div class="cel-card' + (!visto || a.created_at > visto ? ' fin-novo' : '') + '"><b>' + (IC[a.tipo] || '🔔') + ' ' + CEL.esc(a.titulo) + '</b>' + (a.texto ? '<div class="s">' + CEL.esc(a.texto) + '</div>' : '') + '<div class="k">' + CEL.hora(a.created_at) + '</div></div>';
  }).join('') || '<div class="cel-msg">Nenhum aviso ainda. Pagamento e pedido novo aparecem aqui.</div>';
  if (l.length) try { localStorage.setItem(CEL.FIN_VISTO, l[0].created_at); } catch (e) { /* sem memória */ }
};

/* ---------------- Zelle esperando: escolher invoice e confirmar ---------------- */
CEL.finZelle = async function () {
  const r = await DATA.sb().from('bank_deposits').select('id, amount, payer, confirmation, received_at, accounts(trade_name, legal_name)').in('status', ['suggested', 'unmatched']).order('received_at', { ascending: true }).limit(40);
  const el = CEL.$('fin-z'); if (!el || r.error) return;
  CEL.finZ = r.data || [];
  el.innerHTML = CEL.finZ.length ? '<div class="fin-tit">PRA CONFIRMAR</div>' + CEL.finZ.map(function (d, n) {
    const loja = d.accounts && (d.accounts.trade_name || d.accounts.legal_name);
    return '<div class="cel-card fin-zc"><div class="fin-l1"><b style="font-size:22px">' + CEL.din(d.amount) + '</b><span>Zelle</span></div>' +
      '<div class="s">' + CEL.esc(loja ? loja + ' (' + d.payer + ')' : d.payer || '—') + '</div><div class="k">' + (d.received_at ? CEL.hora(d.received_at) : '') + (d.confirmation ? ' · nº ' + CEL.esc(d.confirmation) : '') + '</div>' +
      '<div id="fin-zb-' + n + '"><button class="cel-go blue fin-bt" onclick="CEL.finZAbre(' + n + ')">Ver invoice</button></div></div>';
  }).join('') : '';
};
CEL.finZAbre = async function (n, conta) {
  const d = CEL.finZ[n], el = CEL.$('fin-zb-' + n); if (!d || !el) return;
  if (conta) d.conta = conta;
  el.innerHTML = '<div class="s">Lendo o QuickBooks…</div>';
  let r; try { r = await CEL.finFuncao({ action: 'abrir', deposit_id: d.id, account_id: d.conta }); } catch (e) { r = { ok: false, motivo: e.message }; }
  if (!el.isConnected) return;
  const ja = '<button class="cel-link" onclick="CEL.finZJa(' + n + ')">Já lancei este no QuickBooks</button>';
  if (!r.ok) { el.innerHTML = '<div class="fin-dif">' + CEL.esc(r.motivo || 'Não consegui ler o QuickBooks.') + '</div>' + ja; return; }
  if (r.escolher_loja) {
    el.innerHTML = '<div class="cel-form" style="margin:10px 0 0"><label>De qual loja é este pagamento?<select onchange="if(this.value)CEL.finZAbre(' + n + ',this.value)"><option value="">Escolha</option>' +
      r.escolher_loja.map(function (l) { return '<option value="' + CEL.esc(l.id) + '">' + CEL.esc(l.nome) + '</option>'; }).join('') + '</select></label></div>' + ja;
    return;
  }
  d.inv = r.invoices || []; d.loja = r.loja; d.val = {}; d.outro = false; d.regra = r.sugestao ? r.sugestao.regra : '';
  if (r.sugestao) r.sugestao.linhas.forEach(function (l) { d.val[l.id] = l.valor; });
  d.todas = !r.sugestao;
  CEL.finZMostra(n);
};
CEL.finZMostra = function (n, msg) {
  const d = CEL.finZ[n], el = CEL.$('fin-zb-' + n); if (!el) return;
  const l = d.todas ? d.inv : d.inv.filter(function (i) { return d.val[i.id]; });
  el.innerHTML = (d.regra && !d.todas ? '<div class="k" style="margin-top:10px">' + CEL.esc(d.regra).toUpperCase() + '</div>' : d.todas ? '<div class="s" style="margin-top:10px">' + (d.regra ? '' : 'O valor não bate sozinho com nenhuma invoice. ') + 'Toque na invoice que este Zelle paga.</div>' : '') +
    (l.map(function (i) {
      const v = d.val[i.id], resta = i.saldo - (v || 0);
      return '<div class="fin-zi' + (v != null ? ' on' : '') + '"><button onclick="CEL.finZToca(' + n + ',\'' + i.id + '\')"' + (d.todas ? '' : ' disabled') + '><b>Invoice ' + CEL.esc(i.doc) + '</b><small>Em aberto ' + CEL.din(i.saldo) + (v != null ? ' · depois fica ' + CEL.din(resta) : '') + '</small></button>' +
        (v == null ? '' : d.todas ? '<input inputmode="decimal" value="' + (v || '') + '" onchange="CEL.finZValor(' + n + ',\'' + i.id + '\',this.value)">' : '<b>' + CEL.din(v) + '</b>') + '</div>';
    }).join('') || '<div class="s">Este cliente não tem invoice em aberto no QuickBooks.</div>') +
    (msg ? '<div class="fin-dif">' + CEL.esc(msg) + '</div>' : '') + '<div class="s" id="fin-zf-' + n + '"></div>' +
    '<button class="cel-go fin-bt" id="fin-zc-' + n + '" onclick="CEL.finZConfirma(' + n + ')">' + (d.outro ? 'É outro pagamento, confirmar' : '✓ Confirmar') + '</button>' +
    (d.todas ? '' : '<button class="cel-link" onclick="CEL.finZ[' + n + '].todas=true;CEL.finZMostra(' + n + ')">Trocar a invoice</button>') +
    '<button class="cel-link" onclick="CEL.finZJa(' + n + ')">Já lancei este no QuickBooks</button>';
  const falta = CEL.finZFalta(d); CEL.$('fin-zc-' + n).disabled = falta !== 0;
  if (falta !== 0 && Object.keys(d.val).length) CEL.$('fin-zf-' + n).textContent = falta > 0 ? 'Falta distribuir ' + CEL.din(falta) : 'Passou ' + CEL.din(-falta) + ' do Zelle';
};
CEL.finZFalta = function (d) { return Math.round(Number(d.amount) * 100 - Object.keys(d.val).reduce(function (t, k) { return t + Math.round((Number(d.val[k]) || 0) * 100); }, 0)) / 100; };
CEL.finZToca = function (n, id) {
  const d = CEL.finZ[n]; d.outro = false;
  if (d.val[id] != null) delete d.val[id];
  else { const i = d.inv.find(function (x) { return x.id === id; }); d.val[id] = Math.max(0, Math.min(i.saldo, CEL.finZFalta(d))); }
  CEL.finZMostra(n);
};
CEL.finZValor = function (n, id, t) { const v = Number(String(t).replace(/[$\s]/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.')); CEL.finZ[n].val[id] = v > 0 ? Math.round(v * 100) / 100 : 0; CEL.finZ[n].outro = false; CEL.finZMostra(n); };
CEL.finZConfirma = async function (n) {
  const d = CEL.finZ[n], el = CEL.$('fin-zb-' + n), b = CEL.$('fin-zc-' + n); if (!b || b.disabled || d.indo) return;
  d.indo = true; b.disabled = true; b.textContent = 'Lançando no QuickBooks…';
  const linhas = Object.keys(d.val).filter(function (k) { return d.val[k] > 0; }).map(function (k) { return { id: k, valor: d.val[k] }; });
  let r; try { r = await CEL.finFuncao({ action: 'confirmar', deposit_id: d.id, account_id: d.conta, linhas: linhas, outro: d.outro }); }
  catch (e) { r = { ok: false, motivo: 'Sem resposta. Atualize a tela antes de tentar de novo. ' + e.message }; }
  d.indo = false; if (!el.isConnected) return;
  if (!r.ok) { d.outro = !!r.parecido; CEL.finZMostra(n, r.motivo); return; }
  el.innerHTML = '<div class="fin-feito"><b>✓ Lançado no QuickBooks</b>' + (r.saldos || []).map(function (s) { return '<div>Invoice ' + CEL.esc(s.doc) + ': ' + CEL.din(s.valor) + (s.saldo < 0.01 ? ' · quitada' : ' · falta ' + CEL.din(s.saldo)) + '</div>'; }).join('') + '</div>' +
    (r.avisos || []).map(function (a) { return '<div class="fin-dif">' + CEL.esc(a) + '</div>'; }).join('') +
    ((r.liberar || []).length ? '<div class="s">Produção ainda não liberada: ' + r.liberar.map(function (o) { return String(o.n || '').padStart(5, '0'); }).join(', ') + '</div><button class="cel-go fin-bt" onclick="CEL.finLibera(this,' + n + ')">Liberar produção</button>' : '');
  d.liberar = r.liberar || [];
  const x = await DATA.sb().rpc('app_financeiro_invoices'); if (!x.error && CEL.$('fin-lista')) { CEL.finDados = x.data || []; CEL.finLista(); }
};
CEL.finLibera = async function (btn, n) {
  btn.disabled = true;
  // igual à Central: só grava em quem ainda não estava liberado
  const r = await DATA.sb().from('orders').update({ finance_released_at: new Date().toISOString(), finance_released_by: DATA.user.id }).in('id', CEL.finZ[n].liberar.map(function (o) { return o.id; })).is('finance_released_at', null).select('id');
  if (r.error) { btn.disabled = false; alert('Não liberou: ' + r.error.message); return; }
  btn.textContent = '✓ Produção liberada';
};
CEL.finZJa = async function (n) {
  if (!confirm('Tirar este Zelle da lista? O app não vai lançar nada no QuickBooks.')) return;
  try { await CEL.finFuncao({ action: 'ja_lancado', deposit_id: CEL.finZ[n].id }); CEL.finZelle(); } catch (e) { alert('Não salvou: ' + e.message); }
};

/* ---------------- sininho (notificação no celular) ---------------- */
CEL.sinoDa = function () { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; };
CEL.sinoSub = async function () { const g = await navigator.serviceWorker.getRegistration('./'); return g ? g.pushManager.getSubscription() : null; };
CEL.sinoBarra = async function (msg) {
  const el = CEL.$('fin-sino'); if (!el) return;
  const nota = msg ? '<div class="cel-msg">' + CEL.esc(msg) + '</div>' : '';
  if (!CEL.sinoDa()) { el.innerHTML = '<div class="cel-msg">Pra receber o sininho no iPhone, abra este app pelo ícone da tela inicial.</div>'; return; }
  if (Notification.permission === 'denied') { el.innerHTML = '<div class="cel-card warn"><div class="s">O sininho está bloqueado neste celular. Toque no ícone à esquerda do endereço, em Permissões, e libere Notificações.</div></div>'; return; }
  let s = null; try { s = await CEL.sinoSub(); } catch (e) { /* segue como desligado */ }
  if (!el.isConnected) return;
  el.innerHTML = nota + (s && Notification.permission === 'granted'
    ? '<div class="fin-sl">🔔 Sininho ligado neste celular <button onclick="CEL.sinoTeste()">testar</button><button onclick="CEL.sinoDesliga()">desligar</button></div>'
    : '<button class="cel-go blue" onclick="CEL.sinoLiga(this)">🔔 Ligar sininho</button>');
};
CEL.sinoLiga = async function (btn) {
  btn.disabled = true;
  try {
    if (await Notification.requestPermission() !== 'granted') return CEL.sinoBarra('Sem a permissão do celular o sininho não toca.');
    const c = (await CEL.finFuncao({ action: 'chave' })).chave;
    await navigator.serviceWorker.register('celular-sw.js', { scope: './' });
    const g = await navigator.serviceWorker.ready;
    const velha = await g.pushManager.getSubscription(); if (velha) await velha.unsubscribe();
    const bin = atob(c.replace(/-/g, '+').replace(/_/g, '/')), k = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) k[i] = bin.charCodeAt(i);
    const s = await g.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }), j = s.toJSON();
    const r = await DATA.sb().from('app_push_subs').upsert({ endpoint: s.endpoint, user_id: DATA.user.id, p256dh: j.keys.p256dh, auth: j.keys.auth, aparelho: navigator.userAgent.slice(0, 200) });
    if (r.error) { await s.unsubscribe(); throw r.error; }
    await CEL.finFuncao({ action: 'teste', endpoint: s.endpoint });
    CEL.sinoBarra();
  } catch (e) { CEL.sinoBarra('Não ligou: ' + ((e && e.message) || e)); }
};
CEL.sinoTeste = async function () {
  try { const s = await CEL.sinoSub(); const r = await CEL.finFuncao({ action: 'teste', endpoint: s.endpoint }); CEL.sinoBarra(r.ok ? 'Aviso de teste enviado.' : 'O aviso não saiu. Desligue e ligue o sininho de novo.'); }
  catch (e) { CEL.sinoBarra('Não testou: ' + ((e && e.message) || e)); }
};
CEL.sinoDesliga = async function () {
  try { const s = await CEL.sinoSub(); if (s) { await DATA.sb().from('app_push_subs').delete().eq('endpoint', s.endpoint); await s.unsubscribe(); } } catch (e) { /* mostra o estado real */ }
  CEL.sinoBarra();
};
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) { if (e.data === 'financeiro' && DATA.isAdmin) CEL.telaFinanceiro('avisos'); });
