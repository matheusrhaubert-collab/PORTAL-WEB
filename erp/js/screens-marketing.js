/* Marketing e leads — Comercial → Marketing e leads (16/12, migration 421)
 *
 * Matt: "deixei ótimos leads passarem batidos sem resposta" + "só cria um
 * botão novo pra ver esse gerenciamento de marketing e os leads. bem simples".
 *
 * Lista os pedidos de contato do formulário de legnocabinets.com
 * (public.site_leads — o Apps Script do formulário grava ali além de mandar o
 * e-mail pro sales@). Status muda direto na linha; "Novo" há mais de 24 h
 * fica vermelho. O botão "Painel de redes" abre o painel de redes/site/leads
 * que o Claude mantém (posts, alcance, visitas do site).
 * Só admin (RLS is_admin()).
 */
const MKT = {};
MKT.PAINEL = 'https://claude.ai/artifact/1tGpMbSMFHBv5QJPizKkZ5';
MKT.STATUS = [
  ['novo', 'Novo'], ['contatado', 'Contatado'], ['orcamento', 'Orçamento'],
  ['fechado', 'Fechado'], ['perdido', 'Perdido'], ['spam', 'Spam']
];
MKT._filtro = 'ativos';
MKT._leads = [];

MKT.load = async function () {
  const { data, error } = await DATA.sb().from('site_leads')
    .select('*').order('created_at', { ascending: false }).limit(1000);
  if (error) throw error;
  MKT._leads = data || [];
  return { leads: MKT._leads, at: new Date() };
};

MKT.css = function () {
  if (document.getElementById('mkt-css')) return;
  const s = document.createElement('style'); s.id = 'mkt-css';
  s.textContent = [
    '.mkt-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:14px}',
    '@media(max-width:1000px){.mkt-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}',
    '.mkt-filtros{display:flex;gap:6px;margin:0 0 10px}',
    '.mkt-filtros button{border:1px solid var(--border);background:var(--panel);color:var(--text);border-radius:999px;padding:5px 12px;cursor:pointer;font-size:13px}',
    '.mkt-filtros button.on{background:var(--accent);color:#fff;border-color:var(--accent)}',
    '.mkt-t{width:100%;border-collapse:collapse;font-size:13px;background:var(--panel)}',
    '.mkt-t th{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);text-align:left;padding:8px;border-bottom:1px solid var(--border)}',
    '.mkt-t td{padding:8px;border-bottom:1px solid var(--border);vertical-align:top}',
    '.mkt-t tr.atrasado td:first-child{box-shadow:inset 4px 0 0 #c62828}',
    '.mkt-t tr.atrasado .mkt-idade{color:#c62828;font-weight:600}',
    '.mkt-msg{color:var(--muted);max-width:420px;white-space:normal;font-size:12px;margin-top:3px}',
    '.mkt-t select{font-size:13px;padding:3px 6px}',
    '.mkt-nota{width:100%;min-width:160px;font-size:12px;padding:4px 6px;border:1px solid var(--border);border-radius:6px}'
  ].join('');
  document.head.appendChild(s);
};

MKT.idade = function (iso) {
  const h = (Date.now() - new Date(iso).getTime()) / 3600000;
  if (h < 1) return 'agora';
  if (h < 24) return Math.floor(h) + ' h';
  return Math.floor(h / 24) + ' d';
};

MKT.kpis = function (leads) {
  const reais = leads.filter(function (l) { return l.status !== 'spam'; });
  const d30 = reais.filter(function (l) { return Date.now() - new Date(l.created_at) < 30 * 864e5; }).length;
  const semResp = reais.filter(function (l) { return l.status === 'novo'; }).length;
  const hoje = reais.filter(function (l) { return l.proximo_em && l.proximo_em <= MKT.hojeIso() && ['fechado', 'perdido'].indexOf(l.status) < 0; }).length;
  return '<div class="mkt-kpis">' +
    UI.kpi('Leads · últimos 30 dias', String(d30)) +
    UI.kpi('Sem resposta', '<span style="color:' + (semResp ? '#c62828' : 'inherit') + '">' + semResp + '</span>', 'status Novo') +
    UI.kpi('Leads reais · total', String(reais.length)) +
    UI.kpi('Passos pra hoje', '<span style="color:' + (hoje ? '#c62828' : 'inherit') + '">' + hoje + '</span>', 'vencidos ou de hoje') +
    '</div>';
};

MKT.lista = function () {
  const f = MKT._filtro;
  const rows = MKT._leads.filter(function (l) {
    if (f === 'ativos') return ['novo', 'contatado', 'orcamento'].indexOf(l.status) >= 0;
    if (f === 'todos') return l.status !== 'spam';
    return l.status === f;
  });
  const sel = function (l) {
    return '<select onchange="MKT.salva(\'' + l.id + '\',{status:this.value})">' +
      MKT.STATUS.map(function (s) { return '<option value="' + s[0] + '"' + (s[0] === l.status ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') +
      '</select>';
  };
  const body = rows.length ? rows.map(function (l) {
    const atrasado = l.status === 'novo' && Date.now() - new Date(l.created_at) > 24 * 3600000;
    const contato = [l.email ? '<a href="mailto:' + UI.esc(l.email) + '">' + UI.esc(l.email) + '</a>' : '',
      l.telefone ? UI.esc(l.telefone) : ''].filter(Boolean).join('<br>');
    return '<tr data-lead="' + l.id + '" onclick="MKT.abre(event,\'' + l.id + '\')" class="' + (atrasado ? 'atrasado' : '') + '">' +
      '<td>' + new Date(l.created_at).toLocaleDateString('pt-BR') + '<div class="mkt-idade">' + MKT.idade(l.created_at) + '</div></td>' +
      '<td><a href="#/marketing/' + l.id + '"><b>' + UI.esc(l.empresa || l.nome || '—') + '</b></a><br>' + UI.esc(l.empresa ? l.nome || '' : '') +
        (l.mensagem ? '<div class="mkt-msg">' + UI.esc(l.mensagem) + '</div>' : '') + '</td>' +
      '<td>' + UI.esc(l.tipo || '—') + '<br><span style="color:var(--muted);font-size:12px">' + UI.esc(l.landing || l.origem || '') + '</span></td>' +
      '<td>' + (contato || '—') + '</td>' +
      '<td>' + sel(l) + (l.contatado_em ? '<div style="font-size:11px;color:var(--muted)">contato ' + new Date(l.contatado_em).toLocaleDateString('pt-BR') + '</div>' : '') + '</td>' +
      '<td>' + MKT.passoTxt(l) + '</td>' +
      '<td><input class="mkt-nota" value="' + UI.esc(l.notas || '') + '" placeholder="anotação…" onchange="MKT.salva(\'' + l.id + '\',{notas:this.value})"></td>' +
      '</tr>';
  }).join('') : '<tr><td colspan="7" style="color:var(--muted)">Nenhum lead aqui.</td></tr>';
  const btn = function (k, label) { return '<button class="' + (f === k ? 'on' : '') + '" onclick="MKT.filtra(\'' + k + '\')">' + label + '</button>'; };
  return '<div id="mkt-lista"><div class="mkt-filtros">' + btn('ativos', 'Em aberto') + btn('novo', 'Sem resposta') +
    btn('fechado', 'Fechados') + btn('perdido', 'Perdidos') + btn('todos', 'Todos') + btn('spam', 'Spam') + '</div>' +
    '<table class="mkt-t"><thead><tr><th>Chegou</th><th>Empresa / pessoa</th><th>Tipo · página</th><th>Contato</th><th>Status</th><th>Próximo passo</th><th>Notas</th></tr></thead><tbody>' +
    body + '</tbody></table></div>';
};

MKT.render = function (params, d) {
  MKT.css();
  if (MKT.cssFicha) MKT.cssFicha();
  return UI.head('Central de Negócios',
    'Todos os leads num lugar só. Clique no lead pra abrir a ficha. "Novo" há mais de 24 h fica vermelho.',
    '<button onclick="MKT.novoLead()">+ Novo lead</button>' +
    '<a class="erp-btn erp-btn-secondary" href="' + MKT.PAINEL + '" target="_blank" rel="noopener">Painel de redes e site ↗</a>' +
    '<button class="erp-btn-secondary" onclick="APP.reload()">Atualizar</button>') +
    '<div id="mkt-kpis-box">' + MKT.kpis(d.leads) + '</div>' + MKT.lista();
};

MKT.redesenha = function () {
  const k = document.getElementById('mkt-kpis-box'); if (k) k.innerHTML = MKT.kpis(MKT._leads);
  const l = document.getElementById('mkt-lista');
  if (l) { const t = document.createElement('div'); t.innerHTML = MKT.lista(); l.replaceWith(t.firstChild); }
};

MKT.filtra = function (k) { MKT._filtro = k; MKT.redesenha(); };

MKT.salva = async function (id, campos) {
  const { data, error } = await DATA.sb().from('site_leads').update(campos).eq('id', id).select().single();
  if (error) { alert('Não salvou: ' + error.message); return; }
  MKT._leads = MKT._leads.map(function (l) { return l.id === id ? data : l; });
  if (campos.status) MKT.redesenha();
};

/* clique na linha abre a ficha; em campo, link ou botão, não (31/12) */
MKT.abre = function (ev, id) {
  if (ev.target.closest('a,button,select,input,textarea') || String(window.getSelection() || '')) return;
  location.hash = '#/marketing/' + id;
};
MKT.passoTxt = function (l) {
  if (!l.proximo_passo && !l.proximo_em) return '<span style="color:var(--muted)">—</span>';
  const venc = l.proximo_em && l.proximo_em <= MKT.hojeIso() && ['fechado', 'perdido', 'spam'].indexOf(l.status) < 0;
  return UI.esc(l.proximo_passo || '') + (l.proximo_em ? '<div style="font-size:12px;' + (venc ? 'color:#c62828;font-weight:600' : 'color:var(--muted)') + '">' + MKT.dataCurta(l.proximo_em) + (l.responsavel ? ' · ' + UI.esc(l.responsavel) : '') + '</div>' : '');
};
