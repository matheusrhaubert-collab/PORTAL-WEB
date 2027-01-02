/* Central de Negócios — LISTA (v2, 31/12, migrations 421 + 456 + 457).
 *
 * Matt: "mais tipo Order Center… aperta no cliente e carrega todas as
 * informações dele"; pessoa E empresa; ícone e cor por tipo; coluna de onde
 * veio; e-mail e mensagem só dentro da ficha; repetido condensado no mesmo;
 * atendimento aqui, status de fechado/perdido vem do PROJETO; números
 * pequenos nos filtros no lugar dos quatro blocos; busca nas conversas.
 *
 * Lista e ficha são a MESMA tela: #/marketing (só a lista) e #/marketing/<id>
 * (lista estreita à esquerda + ficha à direita, screens-marketing-ficha.js).
 * Admin vê todos; vendedor só os clientes dele (RLS, migration_459_vendedores_central).
 */
const MKT = {};
MKT.PAINEL = 'https://claude.ai/artifact/1tGpMbSMFHBv5QJPizKkZ5';
/* ATENDIMENTO. 'novo' é o nome no banco de "Não atendido". */
MKT.STATUS = [
  ['novo', 'Não atendido', '#b3261e'], ['responder', 'Precisa responder', '#b8480b'], ['contatado', 'Atendido', '#2e7d4f'], ['aguardando', 'Aguardando retorno', '#8f5b00'],
  ['descartado', 'Afastado', '#6f6a62'], ['spam', 'Spam', '#6f6a62']
];
MKT.STATUS_ANTIGO = { orcamento: 'Orçamento', fechado: 'Fechado', perdido: 'Perdido' };
/* STATUS DO PROJETO: calculado, ninguém digita */
MKT.PROJ = {
  fechado: ['Fechado', '#2e7d4f'], pedido: ['Pedido enviado', '#2f5fa8'], orcamento: ['Em orçamento', '#8f5b00'],
  perdido: ['Perdido', '#b3261e'], nenhum: ['Sem projeto', '#6f6a62']
};
/* TIPO: nome, cor, desenho (traço, 24x24) */
MKT.CAT = {
  consumidor: ['Consumidor final', '#7a4fb5', '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'],
  builder: ['Builder', '#c8610a', '<path d="M3 17h18v2.5H3z"/><path d="M5 17v-3a7 7 0 0 1 14 0v3"/><path d="M10 7.5V13M14 7.5V13"/>'],
  contractor: ['Contractor', '#8a6a00', '<path d="m4 20 9-9"/><path d="m10 6 8 8 3-3-8-8-5 1z"/>'],
  designer: ['Designer', '#c2337a', '<path d="m4 20 1-5L16 4l4 4L9 19z"/><path d="m13.5 6.5 4 4"/>'],
  dealer: ['Dealer', '#2f5fa8', '<path d="M4 10v10h16V10"/><path d="M3 10 5 4h14l2 6z"/><path d="M10 20v-6h4v6"/>'],
  marceneiro: ['Marceneiro', '#7b4a21', '<rect x="4" y="3" width="16" height="18"/><path d="M12 3v18M9.5 11v2M14.5 11v2"/>'],
  fornecedor: ['Fornecedor', '#1f7a7a', '<path d="M2 6h12v11H2zM14 10h4l4 4v3h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/>'],
  pessoal: ['Pessoal (amigo)', '#c2334d', '<path d="M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.200a4.300 4.300 0 0 1 7.500 2.600C19.500 15.400 12 20 12 20z"/>'],
  interno: ['Time interno', '#3d5a40', '<circle cx="8.5" cy="9" r="3"/><circle cx="16" cy="9.5" r="2.5"/><path d="M3 19c0-3 2.4-5 5.500-5s5.500 2 5.500 5M15.500 14.200c3-.3 5.500 1.600 5.500 4.300"/>'],
  outro: ['Tipo a definir', '#6f6a62', '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1 1-1.1 1.8M12 16.6v.2"/>']
};
/* VENDEDOR (01/01, Matt): cada cliente tem um. Sem vendedor = LEGNO, fábrica
   direto; o administrador direciona. Grava em site_leads.responsavel (vazio = Legno).
   Vendedor novo e login de cada um: botão Vendedores (tabela site_vendedores).
   [gravado no banco, outros jeitos já usados] */
MKT.adm = function () { return DATA.isAdmin === true; };
MKT.VEND = [['Matheus', ['matt', 'matheus haubert']], ['Natália', ['natalia']], ['Ronaldo Camargo', ['ronaldo']]];
MKT.LEGNO = 'Legno (fábrica direto)';
MKT.vendDe = function (l) {
  const r = MKT.limpo(l.responsavel).trim(); if (!r) return '';
  const v = MKT.VEND.find(function (x) { return MKT.limpo(x[0]) === r || x[1].indexOf(r) >= 0; });
  return v ? v[0] : String(l.responsavel).trim();
};
/* UNIDADE (01/01, Matt: todos são do Design Center LEGNO HOME, de Clermont; "pode ser
   que eu abra outra em outra região"). É a loja do portal (accounts). */
MKT._unis = [];
MKT.uniDe = function (nome) { const v = (MKT._vends || []).find(function (x) { return x.nome === nome; }); return (v && v.account_id) || ''; };
MKT.uniNome = function (id) {
  const a = MKT._unis.find(function (x) { return x.id === id; }); if (!a) return 'Sem unidade';
  const cid = String(a.billing_city || '').trim().toLowerCase().replace(/(^|\s)\S/g, function (t) { return t.toUpperCase(); });
  return (a.trade_name || a.legal_name || 'Loja') + (cid ? ' · ' + cid : '');
};
/* nomes agrupados por unidade: [[id, [nomes]]] */
MKT.porUni = function (ns) {
  const g = []; ns.forEach(function (n) { const u = MKT.uniDe(n); let x = g.find(function (y) { return y[0] === u; }); if (!x) g.push(x = [u, []]); x[1].push(n); });
  return g;
};
MKT.opVend = function (v) {
  const ns = MKT.VEND.map(function (x) { return x[0]; }); if (v && ns.indexOf(v) < 0) ns.push(v);
  return '<option value="">' + MKT.LEGNO + '</option>' + MKT.porUni(ns).map(function (g) {
    return '<optgroup label="' + UI.esc(MKT.uniNome(g[0])) + '">' + g[1].map(function (n) { return '<option value="' + UI.esc(n) + '"' + (n === v ? ' selected' : '') + '>' + UI.esc(n) + '</option>'; }).join('') + '</optgroup>';
  }).join('');
};
MKT._vend = ''; /* filtro: '' todos, '-' Legno, '@id' a unidade inteira, ou o nome */
MKT.noVend = function (c) { return !MKT._vend || (MKT._vend === '-' ? !c.vend : MKT._vend.charAt(0) === '@' ? !!c.vend && MKT.uniDe(c.vend) === MKT._vend.slice(1) : c.vend === MKT._vend); };
/* ---------- POR ONDE FOI O ÚLTIMO CONTATO (02/01/2027, Matt: "um símbolo que é o último tipo de contato
 * feito… e um filtro lá em cima") ---------- */
MKT.CANAL = {
  whatsapp: ['WhatsApp', '#1d7f45'], email: ['E-mail', '#2f5fa8'], ligacao: ['Ligação', '#8f5b00'], sms: ['SMS', '#1f7a7a'],
  reuniao: ['Reunião', '#6a4a8a'], site: ['Formulário do site', '#7b4a21'], outro: ['Sem conversa', '#6f6a62']
};
MKT.canalDe = function (c) {
  const e = c.falas.reduce(function (m, x) { return !m || new Date(x.quando) > new Date(m.quando) ? x : m; }, null);
  const s = c.entradas.find(function (l) { return /formul/i.test(l.origem || ''); }); /* já vem do mais novo pro mais velho */
  if (e && !(s && new Date(s.created_at) > new Date(e.quando))) return { k: e.tipo, q: e.quando, d: e.direcao };
  if (s) return { k: 'site', q: s.created_at, d: 'entrou' };
  const o = String(c.lead.origem || ''), k = /whats/i.test(o) ? 'whatsapp' : /e-?mail/i.test(o) ? 'email' : /sms/i.test(o) ? 'sms' : 'outro';
  return { k: k, q: c.lead.created_at, d: k === 'outro' ? '' : 'entrou' };
};
MKT.canalIc = function (c) {
  const u = c.canal, x = MKT.CANAL[u.k], n = {};
  c.falas.forEach(function (e) { n[e.tipo] = (n[e.tipo] || 0) + 1; });
  const m = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; })[0];
  const t = u.k === 'outro' ? x[0] : 'Último contato: ' + x[0] + ', ' + MKT.dataCurta(u.q) + (u.d === 'saiu' ? ' (nosso)' : ' (do cliente)') + (m ? '. Mais usado: ' + MKT.CANAL[m][0] + ' (' + n[m] + ')' : '');
  /* todos os canais que já teve (apagados) e o último em destaque, do lado da data */
  const site = c.entradas.some(function (l) { return /formul/i.test(l.origem || ''); });
  const ja = Object.keys(MKT.CANAL).filter(function (k) { return k !== u.k && (n[k] || (k === 'site' && site)); });
  const tt = t + (ja.length ? '. Também: ' + ja.map(function (k) { return MKT.CANAL[k][0]; }).join(', ') : '');
  return '<span class="mk-can" role="img" title="' + tt + '" aria-label="' + tt + '">' + ja.map(function (k) { return MKT.ic(k, 15); }).join('') +
    '<b style="color:' + x[1] + ';background:' + x[1] + '1f">' + MKT.ic(u.k === 'outro' ? 'hist' : u.k, 17) + '</b></span>';
};
MKT._canal = '';
MKT.noCanal = function (c) { return !MKT._canal || c.canal.k === MKT._canal; };
MKT.filtraCanal = function (k) { MKT._canal = k; MKT.redesenha(true); };
MKT.filtraVend = function (k) { MKT._vend = k; MKT.redesenha(true); };
MKT._filtro = 'abertos'; MKT._cat = ''; MKT._q = ''; MKT._sel = null; MKT._f = null;
MKT._leads = []; MKT._cli = []; MKT._antigos = false;

/* ---------- dados ---------- */
MKT.catDe = function (l) {
  if (l.categoria && MKT.CAT[l.categoria]) return l.categoria;
  const t = String(l.tipo || '').toLowerCase();
  if (/design|architect|arquitet/.test(t)) return 'designer';
  if (/dealer|retail|showroom|distribut|lojista|loja/.test(t)) return 'dealer';
  if (/millwork|carpent|cabinet ?maker|marcen/.test(t)) return 'marceneiro';
  if (/contractor|remodel|empreiteir/.test(t)) return 'contractor';
  if (/builder|developer|construtor/.test(t)) return 'builder';
  if (/supplier|vendor|fornecedor/.test(t)) return 'fornecedor';
  if (/home ?owner|consum|final/.test(t)) return 'consumidor';
  return 'outro';
};
MKT.icone = function (cat, tam) {
  const c = MKT.CAT[cat] || MKT.CAT.outro, n = tam || 30, d = Math.round(n * 0.6);
  return '<span class="mk-ico" title="' + c[0] + '" style="width:' + n + 'px;height:' + n + 'px;color:' + c[1] + ';background:' + c[1] + '1c"><svg viewBox="0 0 24 24" width="' + d + '" height="' + d + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="' + c[0] + '">' + c[2] + '</svg></span>';
};
/* de onde veio: [nome curto, detalhe] */
MKT.origemDe = function (l) {
  const o = String(l.origem || ''), p = String(l.landing || '').replace(/^LEGNO (Landing|Website)\s*\|?\s*/i, '').trim();
  if (/formul/i.test(o)) {
    if (/design-center/i.test(p)) return ['Site · Design Center', p];
    if (p) return ['Site · ' + p.replace(/-/g, ' '), p];
    return ['Site', 'Formulário do site'];
  }
  return [o || 'Não informado', p];
};
MKT.statusProjeto = function (ps) {
  const k = ps.map(function (p) {
    if (p.lost_at) return 'perdido';
    if (['approved', 'paid', 'delivered'].indexOf(p._pedido) >= 0) return 'fechado';
    if (p._pedido === 'submitted') return 'pedido';
    return p.archived_at ? 'nenhum' : 'orcamento';
  });
  return ['fechado', 'pedido', 'orcamento', 'perdido'].find(function (x) { return k.indexOf(x) >= 0; }) || 'nenhum';
};
MKT.limpo = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
MKT.tudo = async function (monta) { /* o Supabase devolve no máximo 1000 por vez */
  let saida = [];
  for (let i = 0; i < 10; i++) {
    const r = await monta().range(i * 1000, i * 1000 + 999);
    if (r.error) return r;
    saida = saida.concat(r.data || []);
    if (!r.data || r.data.length < 1000) break;
  }
  return { data: saida, error: null };
};
MKT.carregaLista = async function () {
  const sb = DATA.sb(), adm = MKT.adm();
  if (adm) {
    const v = await sb.rpc('site_vendedores_lista'); MKT._vends = v.error ? null : v.data || [];
    const un = await sb.from('accounts').select('id, trade_name, legal_name, billing_city').eq('kind', 'dealer').eq('status', 'active').order('trade_name'); MKT._unis = un.data || [];
    (MKT._vends || []).forEach(function (x) { if (!MKT.VEND.some(function (y) { return MKT.limpo(y[0]) === MKT.limpo(x.nome); })) MKT.VEND.push([x.nome, []]); });
  }
  /* 458 já rodou? sem ela o banco recusa 'responder', então a opção não aparece */
  if (!MKT._tem458) { try { const v = await sb.rpc('site_lead_versao'); MKT._tem458 = !v.error && v.data >= 458; } catch (e) { MKT._tem458 = false; } }
  const r = await Promise.all([
    MKT.tudo(function () { return sb.from('site_leads').select('*').order('created_at', { ascending: false }).order('id'); }),
    MKT.tudo(function () { return sb.from('site_lead_eventos').select('*').order('quando', { ascending: false }).order('id'); }),
    MKT.tudo(function () { return sb.from('site_lead_projetos').select('lead_id, project_id').order('project_id').order('lead_id'); }),
    MKT.tudo(function () { return sb.from('site_lead_docs').select('*').order('created_at', { ascending: false }).order('id'); })
  ]);
  if (r[0].error) throw r[0].error;
  MKT._falta456 = false;
  [r[1], r[2], r[3]].forEach(function (x) { if (x.error) { if (!MKT.semTabela(x.error)) throw x.error; MKT._falta456 = true; } });
  const leads = r[0].data, evs = r[1].data || [], liga = r[2].data || [];
  MKT._falta457 = leads.length > 0 && !('principal_id' in leads[0]);

  const projs = {};
  if (!adm) { /* vendedor: nome e situação do projeto, sem preço nenhum */
    const p = await sb.rpc('site_vendedor_projetos'); if (p.error) throw p.error;
    (p.data || []).forEach(function (x) { projs[x.id] = Object.assign({}, x, { _pedido: x.pedido }); });
  }
  const ids = !adm ? [] : Array.from(new Set(liga.map(function (x) { return x.project_id; })));
  for (let i = 0; i < ids.length; i += 100) {
    const p = await sb.from('user_projects').select('id, project_number, name, client_folder, updated_at, archived_at, lost_at, frozen_order_id').in('id', ids.slice(i, i + 100));
    if (p.error) throw p.error;
    (p.data || []).forEach(function (x) { projs[x.id] = x; });
  }
  const lp = Object.keys(projs).map(function (k) { return projs[k]; });
  const ped = Array.from(new Set(lp.map(function (p) { return p.frozen_order_id; }).filter(Boolean)));
  for (let i = 0; i < ped.length; i += 100) {
    const o = await sb.from('orders').select('id, status').in('id', ped.slice(i, i + 100));
    if (o.error) throw o.error;
    (o.data || []).forEach(function (x) { lp.forEach(function (p) { if (p.frozen_order_id === x.id) p._pedido = x.status; }); });
  }

  /* um CLIENTE = lead principal + os repetidos dele */
  const mapa = {}, dono = {};
  const novo = function (l) { mapa[l.id] = { lead: l, id: l.id, entradas: [l], eventos: [], projetos: [], docs: [] }; };
  leads.forEach(function (l) { if (!l.principal_id) novo(l); });
  leads.forEach(function (l) { if (l.principal_id) { if (mapa[l.principal_id]) mapa[l.principal_id].entradas.push(l); else novo(l); } });
  Object.keys(mapa).forEach(function (k) { mapa[k].entradas.forEach(function (l) { dono[l.id] = mapa[k]; }); });
  evs.forEach(function (e) { if (dono[e.lead_id]) dono[e.lead_id].eventos.push(e); });
  liga.forEach(function (x) { const c = dono[x.lead_id], p = projs[x.project_id]; if (c && p && c.projetos.indexOf(p) < 0) c.projetos.push(p); });
  MKT._docs = (r[3].data || []).filter(function (d) { return dono[d.lead_id]; });
  MKT._docs.forEach(function (d) { dono[d.lead_id].docs.push(d); });
  MKT._cli = Object.keys(mapa).map(function (k) { return MKT.montaCliente(mapa[k]); })
    .sort(function (a, b) { return new Date(b.ultima) - new Date(a.ultima); });
  MKT._leads = leads;
  MKT._visto = leads.map(function (l) { return l.updated_at || ''; }).sort().pop() || null;
};
/* o mesmo e-mail aparecia duas vezes: a anotação feita à mão e o e-mail de verdade, que entra pela caixa do
 * Sales (02/01/2027, Venezia). Mostra só o de verdade; a anotação continua guardada no banco. Muda a lista no lugar. */
MKT.semRepetido = function (evs) {
  const mao = evs.filter(function (e) { return e.tipo === 'email' && !e.ref_externa && e.direcao; }), fora = [];
  evs.forEach(function (r) {
    if (r.tipo !== 'email' || !/^gmail:/.test(r.ref_externa || '')) return;
    const d = function (e) { return Math.abs(new Date(e.quando) - new Date(r.quando)); };
    const m = mao.filter(function (e) { return e.direcao === r.direcao && fora.indexOf(e) < 0 && d(e) <= 5 * 60000; }).sort(function (a, b) { return d(a) - d(b); })[0];
    if (m) fora.push(m);
  });
  fora.forEach(function (e) { evs.splice(evs.indexOf(e), 1); });
};
MKT.montaCliente = function (c) {
  MKT.semRepetido(c.eventos);
  const l = c.lead, junta = function (a, s) { return a.filter(Boolean).join(s || ' · '); };
  c.entradas.sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); });
  c.falas = c.eventos.filter(function (e) { return e.direcao && ['ligacao', 'whatsapp', 'email', 'sms', 'reuniao'].indexOf(e.tipo) >= 0; });
  c.sit = l.status === 'novo' && c.falas[0] && c.falas[0].direcao === 'entrou' && c.falas.some(function (e) { return e.direcao === 'saiu'; }) ? 'responder' : l.status;
  c.canal = MKT.canalDe(c);
  c.cat = MKT.catDe(l); c.vend = MKT.vendDe(l); c.proj = MKT.statusProjeto(c.projetos);
  /* time interno (464, 02/01/2027): conversa nossa não vira pendente, não pisca e não pede follow-up */
  if (c.cat === 'interno' && (c.sit === 'novo' || c.sit === 'responder')) c.sit = 'contatado';
  const dele = c.eventos.find(function (e) { return e.direcao === 'entrou'; });
  c.ultima = dele && new Date(dele.quando) > new Date(c.entradas[0].created_at) ? dele.quando : c.entradas[0].created_at;
  c.textos = [];
  c.entradas.forEach(function (x) {
    c.textos.push(['', junta([x.nome, x.empresa, x.email, x.telefone, x.cidade, x.tipo, x.origem, x.landing])]);
    if (x.mensagem) c.textos.push(['Mensagem', x.mensagem]);
    if (x.notas) c.textos.push(['Anotação', x.notas]);
  });
  c.textos.push(['Vendedor', c.vend || MKT.LEGNO]);
  if (l.proximo_passo) c.textos.push(['Próximo passo', l.proximo_passo]);
  c.projetos.forEach(function (p) { c.textos.push(['Projeto', junta([p.name, p.client_folder, p.project_number])]); });
  c.docs.forEach(function (d) { c.textos.push(['Documento', d.nome]); });
  c.eventos.forEach(function (e) { if (e.tipo !== 'status' && e.tipo !== 'documento') c.textos.push([(MKT.TIPO_NOME[e.tipo] || ['Conversa'])[0], junta([(e.meta || {}).assunto, e.resumo, (e.meta || {}).pt, (e.meta || {}).original], ' — ')]); });
  c.busca = c.textos.map(function (t) { return MKT.limpo(t[1]); });
  return c;
};
/* duas colunas: com cliente aberto, ou na tela larga com a direita limpa */
MKT.duas = function () { return !!MKT._sel || (!MKT.emDocs() && window.innerWidth > 900); };
MKT.classe = function () { return 'mk' + (MKT.duas() ? ' aberta' : '') + (MKT._sel ? '' : ' limpa'); };
MKT.direita = function () {
  if (MKT._f) return MKT.fichaHtml(MKT._f);
  return MKT.duas() ? '<p class="mk-limpa"><span>Nenhum cliente aberto.<br>Clique em um nome na lista para ver a ficha.</span></p>' : '';
};
MKT.idDaRota = function () { return decodeURIComponent((location.hash.match(/^#\/marketing\/([^/?]+)/) || [])[1] || '') || null; };
MKT.load = async function () {
  const id = MKT.idDaRota();
  await MKT.carregaLista();
  /* abre com a lista na esquerda e a direita LIMPA: a ficha só aparece quando ele
     clica em alguém (02/01, Matt; antes abria o primeiro da lista) */
  MKT._f = id ? await MKT.carregaFicha(id) : null;
  return { at: new Date() };
};

/* ---------- visual ---------- */
MKT.css = function () {
  if (document.getElementById('mkt-css')) return;
  const s = document.createElement('style'); s.id = 'mkt-css';
  s.textContent = [
    /* largura toda do monitor, só nesta tela (01/01, Matt) */
    'main:has(#mk){max-width:none;padding:16px 20px 40px}',
    '.mk-topo{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:0 0 10px}.mk-topo h1{font-size:19px;margin:0;font-weight:600}',
    '.mk-topo .dir{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap}.mk-topo .dir .erp-btn,.mk-topo .dir button{padding:6px 11px;font-size:13px}',
    '.mk-can{display:inline-flex;align-items:center;gap:3px;vertical-align:-6px;margin-right:6px;color:#8d867c}.mk-can b{display:inline-flex;padding:2px;border-radius:6px}',
    '.mk-fil{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 8px}',
    '.mk-fil select{width:auto;min-width:210px;max-width:100%;border:1px solid var(--border);background:#fff;color:var(--text);border-radius:8px;padding:7px 10px;font-size:14px;cursor:pointer}@media(max-width:560px){.mk-fil select{flex:1 1 140px;min-width:0}}',
    '.mk-fil button{border:1px solid var(--border);background:#fff;color:var(--text);border-radius:999px;padding:4px 11px;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}',
    '.mk-fil button:hover{background:#f6f3ee;color:var(--text)}.mk-fil button.on,.mk-fil button.on:hover{background:var(--accent);border-color:var(--accent);color:#fff}',
    '.mk-fil button b{font-weight:500;font-size:12px;opacity:.75;font-variant-numeric:tabular-nums}.mk-fil button.urg:not(.on) b{color:#b3261e;opacity:1;font-weight:700}',
    '.mk-topo input.mk-busca{width:340px;max-width:100%;font-size:14px;padding:7px 11px;border:1px solid var(--border);border-radius:8px;background:#fff;color:var(--text)}',
    '.mk-ico{display:inline-flex;align-items:center;justify-content:center;border-radius:50%;flex:none}',
    '.mk{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}.mk.aberta{grid-template-columns:clamp(300px,24vw,460px) minmax(0,1fr)}.mk-g{font-size:12px;font-weight:600;color:var(--muted);background:#faf8f4;padding:7px 11px;border-bottom:1px solid var(--border)}.mk-g b{color:#b3261e;margin-left:3px}',
    '.mk-rola{overflow-x:auto}.mk.aberta .mk-lista{position:sticky;top:8px;max-height:calc(100vh - 16px);overflow:auto;border:1px solid var(--border);border-radius:10px}',
    '@media(max-width:900px){.mk.aberta{grid-template-columns:minmax(0,1fr)}.mk.aberta .mk-lista{display:none}.mk.limpa .mk-lista{display:block!important}.mk.limpa .mk-limpa{display:none}}',
    '.mk-limpa{margin:0;min-height:60vh;display:flex;align-items:center;justify-content:center;text-align:center;color:var(--muted);line-height:1.6}',
    '.mk-t{width:100%;border-collapse:collapse;font-size:14px;min-width:1060px}',
    '.mk-t th{font-size:12px;color:var(--muted);text-align:left;font-weight:600;padding:7px 9px;border-bottom:1px solid var(--border);white-space:nowrap}',
    '.mk-t td{padding:8px 9px;border-bottom:1px solid var(--border);vertical-align:middle}.mk-t tr[data-c]{cursor:pointer}.mk-t tr[data-c]:hover{background:#faf8f4}',
    '.mk-t select{font-size:13px;padding:4px 6px;width:auto;font-weight:600;border:1px solid var(--border);border-radius:7px;background:#fff}',
    '.mk-t .q{color:var(--muted);font-size:12px;white-space:nowrap}.mk-t .q.at{color:#b3261e;font-weight:600}',
    '.mk-nome{font-weight:600;color:var(--text);text-decoration:none}.mk-n{display:inline-block;margin-left:6px;font-size:11px;font-weight:600;color:var(--muted);border:1px solid var(--border);border-radius:999px;padding:0 6px;white-space:nowrap}',
    '.mk-org{font-size:13px;white-space:nowrap}.mk-pi{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;white-space:nowrap}.mk-pi::before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor;flex:none}',
    '.mk-ach{font-size:12px;color:var(--muted);margin-top:2px;overflow-wrap:anywhere}.mk-ach mark{background:#ffe9a8;color:inherit;padding:0 1px}',
    '.mk-c{display:grid;grid-template-columns:30px minmax(0,1fr) auto;gap:2px 10px;padding:9px 11px;border-bottom:1px solid var(--border);cursor:pointer;align-items:center}.mk-c:hover{background:#faf8f4}.mk-c.on{background:#f1ece3}',
    '.mk-c .n{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mk-c .e{font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mk-c .d{font-size:12px;color:var(--muted);text-align:right}.mk-c .mk-pi{font-size:12px}.mk-c .mk-ach{grid-column:2/4}',
    '.mk-abas{display:inline-flex;border:1px solid var(--border);border-radius:8px;overflow:hidden}.mk-abas button{border:0;border-radius:0;background:#fff;color:var(--text);padding:7px 13px;font-size:13px}.mk-abas button.on{background:var(--accent);color:#fff}',
    '.mk-dg{margin:0 0 20px}.mk-dc{display:flex;gap:10px;align-items:center;cursor:pointer;padding:6px 0;border-bottom:1px solid var(--border);margin-bottom:10px}.mk-dc span:not(.mk-ico){color:var(--muted);font-size:13px}.mk-dc i{margin-left:auto;font-style:normal;color:var(--muted);font-size:12px}',
    '.mk-dl{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}.mk-d{color:var(--text);text-decoration:none;min-width:0;display:block}.mk-d .m{display:flex;align-items:center;justify-content:center;height:108px;border:1px solid var(--border);border-radius:8px;background:#f7f4ef;color:var(--muted);font-weight:700;overflow:hidden}.mk-d .m img{width:100%;height:100%;object-fit:cover}.mk-d .n{display:block;font-size:13px;margin-top:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mk-d small{color:var(--muted);font-size:12px}',
    '.mk-pd{border:1px solid var(--border);border-radius:10px;background:#fff;margin:0 0 14px;overflow:hidden}.mk-pd h2{font-size:15px;font-weight:600;margin:0;padding:10px 14px}.mk-pd h2 b{color:#b3261e;font-variant-numeric:tabular-nums;margin-left:4px}.mk-pd .mk-vazio{padding:0 14px 12px}',
    '.mk-p{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:4px 12px;padding:10px 14px;border-top:1px solid var(--border);cursor:pointer;align-items:start}.mk-p:hover,.mk-p:focus-visible{background:#faf8f4}.mk-p .q span,.mk-p .d{color:var(--muted);font-size:13px}.mk-p .q b{font-weight:600}.mk-p .t{font-size:13px;line-height:1.45;margin-top:3px;max-width:110ch;overflow-wrap:anywhere}.mk-p .t.fraco{color:var(--muted)}.mk-p .t i{font-style:normal;font-weight:600}.mk-p .d{text-align:right;white-space:nowrap}.mk-p .d .at{color:#b3261e;font-weight:600}',
    '.mk-pd .mais{display:block;width:100%;border:0;border-top:1px solid var(--border);border-radius:0;background:#faf8f4;color:var(--text);padding:9px 14px;font-size:13px;text-align:left;cursor:pointer}.mk-pd .mais:hover{background:#f1ece3;color:var(--text)}@media(max-width:600px){.mk-p{grid-template-columns:32px minmax(0,1fr)}.mk-p .d{grid-column:2;text-align:left}.mk-p .d br{display:none}.mk-p .d .mk-pi{margin-right:8px}}',
    /* não atendido pisca até alguém atender (31/12, Matt) */
    '@keyframes mkpisca{0%,100%{background-color:transparent}50%{background-color:#ffdcd6}}.mk-t tr.pisca td,.mk-c.pisca{animation:mkpisca 1.6s ease-in-out infinite}.mk-t tr.pisca:hover td,.mk-c.pisca:hover{animation-play-state:paused}@media(prefers-reduced-motion:reduce){.mk-t tr.pisca td,.mk-c.pisca{animation:none;background:#fff0ed}}',
    '@keyframes mkquente{0%,100%{background-color:transparent}50%{background-color:#ffedb8}}.mk-t tr.pisca.quente td,.mk-c.pisca.quente{animation-name:mkquente}@media(prefers-reduced-motion:reduce){.mk-t tr.pisca.quente td,.mk-c.pisca.quente{animation:none;background:#fff6dc}}',
    '.mk-vazio{color:var(--muted);padding:22px 12px;margin:0}'
  ].join('');
  document.head.appendChild(s);
};
MKT.idade = function (iso) {
  const h = (Date.now() - new Date(iso).getTime()) / 3600000;
  return h < 1 ? 'agora' : h < 24 ? 'há ' + Math.floor(h) + ' h' : 'há ' + Math.floor(h / 24) + ' d';
};
MKT.pende = function (c) { return c.sit === 'novo' || c.sit === 'responder'; }; /* a bola está com a gente */
MKT.atrasado = function (c) { return MKT.pende(c) && Date.now() - new Date(c.ultima) > 24 * 3600000; };
/* CONTATO QUENTE NÃO MORRE (31/12, Matt: "não quero um contato morrendo"): já
   atendido, mas chegou a data do próximo passo, ou não tem data e faz 4 dias que
   ninguém fala com ele. Pisca em amarelo até alguém registrar um contato, marcar
   nova data ou passar pra Afastado. Fornecedor não entra. */
MKT.FOLLOW = 4;
MKT.ultContato = function (c) {
  return c.falas.map(function (e) { return e.quando; }).concat(c.entradas.map(function (l) { return l.contatado_em || l.created_at; }))
    .map(function (d) { return new Date(d).getTime(); }).filter(Boolean).sort(function (a, b) { return b - a; })[0] || 0;
};
MKT.follow = function (c) {
  if (MKT.pende(c) || MKT.fora(c) || c.cat === 'fornecedor' || c.cat === 'interno' || c.proj === 'fechado' || c.proj === 'perdido') return false;
  return c.lead.proximo_em ? c.lead.proximo_em <= MKT.hojeIso() : Date.now() - MKT.ultContato(c) > MKT.FOLLOW * 86400000;
};
MKT.fora = function (c) { return c.lead.status === 'descartado' || c.lead.status === 'spam'; };
MKT.pill = function (nome, cor) { return '<span class="mk-pi" style="color:' + cor + '">' + nome + '</span>'; };
MKT.corStatus = function (k) { return (MKT.STATUS.find(function (s) { return s[0] === k; }) || [])[2] || '#6f6a62'; };

/* chave, nome, regra, 1 = número vermelho quando tem alguém */
MKT.FILTROS = [
  ['abertos', 'Em aberto', function (c) { return !MKT.fora(c) && c.proj !== 'fechado' && c.proj !== 'perdido'; }],
  ['responder', 'Precisa responder', function (c) { return c.sit === 'responder'; }, 1],
  ['novo', 'Não atendidos', function (c) { return c.sit === 'novo'; }, 1],
  ['aguardando', 'Aguardando retorno', function (c) { return c.lead.status === 'aguardando'; }],
  ['contatado', 'Atendidos', function (c) { return c.lead.status === 'contatado'; }],
  ['follow', 'Fazer follow-up', function (c) { return MKT.follow(c); }, 1],
  ['hoje', 'Passos pra hoje', function (c) { return !!c.lead.proximo_em && c.lead.proximo_em <= MKT.hojeIso() && !MKT.fora(c); }, 1],
  null,
  ['fechado', 'Projeto fechado', function (c) { return c.proj === 'fechado'; }],
  ['perdido', 'Projeto perdido', function (c) { return c.proj === 'perdido'; }],
  null,
  ['todos', 'Todos', function (c) { return c.lead.status !== 'spam'; }],
  ['descartado', 'Afastados', function (c) { return c.lead.status === 'descartado'; }],
  ['spam', 'Spam', function (c) { return c.lead.status === 'spam'; }]
];
MKT.regra = function () { return MKT.FILTROS.find(function (x) { return x && x[0] === MKT._filtro; })[2]; };
MKT.filtrados = function () {
  const regra = MKT.regra(), pal = MKT.limpo(MKT._q).split(/\s+/).filter(Boolean);
  return MKT._cli.filter(function (c) {
    c.achou = null;
    if (MKT._cat && c.cat !== MKT._cat) return false;
    if (!MKT.noVend(c) || !MKT.noCanal(c)) return false;
    if (!pal.length) return regra(c);
    /* buscando: procura em TODOS, menos spam; todas as palavras no mesmo cliente */
    if (c.lead.status === 'spam' && MKT._filtro !== 'spam') return false;
    const junto = c.busca.join('\n');
    if (!pal.every(function (p) { return junto.indexOf(p) >= 0; })) return false;
    let i = c.busca.findIndex(function (t) { return pal.every(function (p) { return t.indexOf(p) >= 0; }); });
    if (i < 0) i = c.busca.findIndex(function (t) { return t.indexOf(pal[0]) >= 0; });
    if (i >= 0 && c.textos[i][0]) c.achou = MKT.trecho(c.textos[i], pal[0]);
    return true;
  });
};
MKT.trecho = function (t, p) {
  const txt = String(t[1]).normalize('NFC').replace(/\s+/g, ' ');
  let i = MKT.limpo(txt).indexOf(p); if (i < 0) i = 0;
  const a = Math.max(0, i - 45), f = i + p.length, b = Math.min(txt.length, f + 70);
  return '<b>' + UI.esc(t[0]) + ':</b> ' + (a ? '…' : '') + UI.esc(txt.slice(a, i)) + '<mark>' + UI.esc(txt.slice(i, f)) + '</mark>' + UI.esc(txt.slice(f, b)) + (b < txt.length ? '…' : '');
};

/* drop-downs (o terceiro, vendedor, é de 01/01) no lugar das fileiras de botões (01/01, Matt: "tem muita
 * informação… só dois drop-down que tu clica e escolhe"): atendimento e tipo */
MKT.filtrosHtml = function () {
  const regra = MKT.regra(), noTipo = function (c) { return (!MKT._cat || c.cat === MKT._cat) && MKT.noVend(c) && MKT.noCanal(c); };
  const op = function (v, nome, n, sel) { return '<option value="' + v + '"' + (sel ? ' selected' : '') + '>' + nome + ' (' + n + ')</option>'; };
  const a = MKT.FILTROS.map(function (f) {
    return f ? op(f[0], f[1], MKT._cli.filter(function (c) { return noTipo(c) && f[2](c); }).length, MKT._filtro === f[0]) : '<hr>';
  }).join('');
  const daqui = MKT._cli.filter(function (c) { return regra(c) && MKT.noVend(c) && MKT.noCanal(c); });
  const b = op('', 'Todos os tipos', daqui.length, !MKT._cat) + Object.keys(MKT.CAT).map(function (k) {
    const n = daqui.filter(function (c) { return c.cat === k; }).length;
    return n || MKT._cat === k ? op(k, MKT.CAT[k][0], n, MKT._cat === k) : '';
  }).join('');
  const dv = MKT._cli.filter(function (c) { return regra(c) && MKT.noCanal(c) && (!MKT._cat || c.cat === MKT._cat); }), nv = MKT.VEND.map(function (x) { return x[0]; });
  MKT._cli.forEach(function (c) { if (c.vend && nv.indexOf(c.vend) < 0) nv.push(c.vend); });
  const v = op('', 'Todos os vendedores', dv.length, !MKT._vend) + op('-', MKT.LEGNO, dv.filter(function (c) { return !c.vend; }).length, MKT._vend === '-') +
    MKT.porUni(nv).map(function (g) {
      const k = '@' + g[0];
      return '<optgroup label="' + UI.esc(MKT.uniNome(g[0])) + '">' + op(k, 'Toda a unidade', dv.filter(function (c) { return g[1].indexOf(c.vend) >= 0; }).length, MKT._vend === k) +
        g[1].map(function (n) { return op(UI.esc(n), UI.esc(n), dv.filter(function (c) { return c.vend === n; }).length, MKT._vend === n); }).join('') + '</optgroup>';
    }).join('');
  const selV = MKT.adm() ? '<select aria-label="Vendedor" onchange="MKT.filtraVend(this.value)">' + v + '</select>' : '';
  const dc = MKT._cli.filter(function (c) { return regra(c) && MKT.noVend(c) && (!MKT._cat || c.cat === MKT._cat); });
  const selC = '<select aria-label="Último contato por" onchange="MKT.filtraCanal(this.value)">' + op('', 'Último contato: todos', dc.length, !MKT._canal) + Object.keys(MKT.CANAL).map(function (k) {
    const n = dc.filter(function (c) { return c.canal.k === k; }).length;
    return n || MKT._canal === k ? op(k, MKT.CANAL[k][0], n, MKT._canal === k) : '';
  }).join('') + '</select>';
  return '<div class="mk-fil"><select aria-label="Atendimento" onchange="MKT.filtra(this.value)">' + a + '</select>' +
    '<select aria-label="Tipo de contato" onchange="MKT.filtraCat(this.value)">' + b + '</select>' + selC + selV + '</div>';
};
/* ---------- PENDENTES DE HOJE (31/12, Matt: "tenho três tarefas pendentes pra
 * hoje e isso precisa aparecer na Central") ---------- */
MKT.RECENTE = 3; /* dias: não atendido mais velho que isso vai pro "mais antigos" */
MKT.pendentes = function () {
  const espera = function (a, b) { return new Date(a.ultima) - new Date(b.ultima); }, lim = Date.now() - MKT.RECENTE * 86400000;
  const meus = MKT._cli.filter(function (c) { return MKT.noVend(c) && MKT.noCanal(c); }), novos = meus.filter(function (c) { return c.sit === 'novo'; });
  return {
    responder: meus.filter(function (c) { return c.sit === 'responder'; }).sort(espera),
    novos: novos.filter(function (c) { return new Date(c.ultima) >= lim; }).sort(espera),
    passos: meus.filter(function (c) { return MKT.follow(c) || (!MKT.pende(c) && !MKT.fora(c) && c.lead.proximo_em && c.lead.proximo_em <= MKT.hojeIso()); })
      .sort(function (a, b) { return MKT.ultContato(a) - MKT.ultContato(b); }),
    antigos: novos.filter(function (c) { return new Date(c.ultima) < lim; }).sort(espera).reverse()
  };
};
/* o que a pessoa pediu: as frases com pergunta ou pedido da última mensagem DELA */
MKT.pedidoDe = function (c) {
  const ev = c.falas.find(function (e) { return e.direcao === 'entrou' && e.resumo; }), en = c.entradas.find(function (l) { return l.mensagem; });
  const usaEv = ev && (!en || new Date(ev.quando) >= new Date(en.created_at)), t = String(usaEv ? ev.resumo : en ? en.mensagem : '').replace(/https?:\/\/\S+/g, '').replace(/[ \t]+/g, ' ').trim();
  if (!t) return '';
  const fr = t.split(/(?<=[.!?])\s+|\n+/).map(function (f) { return f.trim(); }).filter(function (f) { return f.length > 8; });
  const q = fr.filter(function (f) { return /\?|\b(could|can|would|will) you\b|\bplease\b|looking for|would (like|love)|\bneed|interested|\bquote|\bpric(e|ing)|gostaria|preciso|poderia|pode me|quanto|or[çc]amento/i.test(f) && !/^(hope|thank)/i.test(f); });
  const s = (q.length ? q : fr).join(' ');
  return s.length > 260 ? s.slice(0, 260).replace(/\s+\S*$/, '') + '…' : s;
};
MKT.pendLinha = function (c, rot, cor) {
  const n = MKT.nomes(c), l = c.lead, ped = MKT.pedidoDe(c), ab = 'MKT.abre(event,\'' + c.id + '\')';
  return '<div class="mk-p" role="button" tabindex="0" data-p="' + c.id + '" onclick="' + ab + '" onkeydown="if(event.key===\'Enter\')' + ab + '">' + MKT.icone(c.cat, 32) +
    '<div class="q"><div><b>' + UI.esc(n.pessoa || n.empresa || '—') + '</b>' + (n.pessoa && n.empresa ? ' <span>' + UI.esc(n.empresa) + '</span>' : '') + '</div>' +
      (l.proximo_passo ? '<div class="t"><i>Fazer:</i> ' + UI.esc(l.proximo_passo) + '</div>' : '') +
      (ped ? '<div class="t' + (l.proximo_passo ? ' fraco' : '') + '"><i>Pediu:</i> ' + UI.esc(ped) + '</div>' : '') + '</div>' +
    '<div class="d">' + MKT.pill(rot, cor) + ' <br><span class="' + (MKT.atrasado(c) ? 'at' : '') + '">' + (MKT.pende(c) ? 'espera ' + MKT.idade(c.ultima) : l.proximo_em ? MKT.dataCurta(l.proximo_em) : 'último contato ' + MKT.idade(MKT.ultContato(c))) + '</span></div></div>';
};
MKT.pendentesHtml = function () {
  if (MKT.emDocs() || MKT.duas() || MKT._q) return '';
  const p = MKT.pendentes(), n = p.responder.length + p.novos.length + p.passos.length, S = function (k) { return function (c) { return MKT.pendLinha(c, MKT.nomeStatus(k), MKT.corStatus(k)); }; };
  if (!n && !p.antigos.length) return '<div class="mk-pd"><h2>Pendentes de hoje</h2><p class="mk-vazio">Tudo respondido.</p></div>';
  return '<div class="mk-pd"><h2>Pendentes de hoje <b>' + n + '</b></h2>' + (n ? '' : '<p class="mk-vazio">Nada de hoje.</p>') +
    p.responder.map(S('responder')).join('') + p.novos.map(S('novo')).join('') + p.passos.map(function (c) { return MKT.pendLinha(c, MKT.follow(c) ? 'Fazer follow-up' : 'Passo pra hoje', MKT.follow(c) ? '#8f5b00' : '#2f5fa8'); }).join('') +
    (p.antigos.length ? (MKT._antigos ? p.antigos.map(S('novo')).join('') : '') + '<button type="button" class="mais" onclick="MKT._antigos=!MKT._antigos;MKT.redesenha(true)">' +
      (MKT._antigos ? 'Esconder os mais antigos' : '+ ' + p.antigos.length + ' não atendido' + (p.antigos.length > 1 ? 's' : '') + ' mais antigo' + (p.antigos.length > 1 ? 's' : '')) + '</button>' : '') + '</div>';
};
MKT.nomes = function (c) { /* se o primeiro contato veio sem nome, usa o dos outros envios */
  const v = function (k) { const l = [c.lead].concat(c.entradas).find(function (x) { return x[k]; }); return l ? l[k] : ''; };
  return { pessoa: v('nome'), empresa: v('empresa') };
};
/* na lista da esquerda, os pendentes de hoje vêm primeiro */
MKT.hojeNaLista = function (cs) {
  if (MKT._q || ['abertos', 'todos'].indexOf(MKT._filtro) < 0) return [];
  const p = MKT.pendentes();
  return p.responder.concat(p.novos, p.passos).filter(function (c) { return cs.indexOf(c) >= 0; });
};
MKT.emOrdem = function () {
  const cs = MKT.filtrados(), h = MKT.hojeNaLista(cs);
  return h.concat(cs.filter(function (c) { return h.indexOf(c) < 0; }));
};
MKT.cartoes = function (cs) {
  const h = MKT.hojeNaLista(cs), resto = cs.filter(function (c) { return h.indexOf(c) < 0; });
  return (h.length ? '<div class="mk-g">Pendentes de hoje <b>' + h.length + '</b></div>' + h.map(MKT.cartao).join('') + (resto.length ? '<div class="mk-g">Outros contatos</div>' : '') : '') + resto.map(MKT.cartao).join('');
};
MKT.listaHtml = function () {
  const cs = MKT.filtrados();
  if (!cs.length) return '<p class="mk-vazio">' + (MKT._q ? 'Nada encontrado para "' + UI.esc(MKT._q) + '".' : 'Ninguém aqui.') + '</p>';
  return MKT.duas() ? MKT.cartoes(cs) :
    '<div class="mk-rola"><table class="mk-t"><thead><tr><th></th><th>Pessoa</th><th>Empresa</th><th>De onde veio</th><th>Última entrada</th>' + (MKT.adm() ? '<th>Vendedor</th>' : '') + '<th>Atendimento</th><th>Projeto</th><th>Próximo passo</th></tr></thead><tbody>' + cs.map(MKT.linha).join('') + '</tbody></table></div>';
};
MKT.cartao = function (c) {
  const n = MKT.nomes(c), ab = 'MKT.abre(event,\'' + c.id + '\')';
  return '<div class="mk-c' + (c.id === MKT._sel ? ' on' : MKT.pende(c) ? ' pisca' : MKT.follow(c) ? ' pisca quente' : '') + '" data-c="' + c.id + '" tabindex="0" role="button" onclick="' + ab + '" onkeydown="if(event.key===\'Enter\')' + ab + '">' + MKT.icone(c.cat) +
    '<div style="min-width:0"><div class="n">' + UI.esc(n.pessoa || n.empresa || '—') + '</div><div class="e">' + UI.esc([n.pessoa ? n.empresa : '', MKT.adm() ? c.vend || 'Legno' : ''].filter(Boolean).join(' · ')) + '</div></div>' +
    '<div class="d">' + MKT.canalIc(c) + MKT.dataCurta(c.ultima).slice(0, 5) + '<br>' + MKT.pill(MKT.nomeStatus(c.sit), MKT.corStatus(c.sit)) + '</div>' +
    (c.achou ? '<div class="mk-ach">' + c.achou + '</div>' : '') + '</div>';
};
MKT.linha = function (c) {
  const n = MKT.nomes(c), l = c.lead, o = MKT.origemDe(c.entradas[c.entradas.length - 1]), p = MKT.PROJ[c.proj];
  return '<tr data-c="' + c.id + '"' + (MKT.pende(c) ? ' class="pisca"' : MKT.follow(c) ? ' class="pisca quente"' : '') + ' onclick="MKT.abre(event,\'' + c.id + '\')"><td style="width:46px">' + MKT.icone(c.cat, 32) + '</td>' +
    '<td><a class="mk-nome" href="#/marketing/' + c.id + '" onclick="MKT.abre(event,\'' + c.id + '\',1)">' + UI.esc(n.pessoa || '—') + '</a>' +
      (c.entradas.length > 1 ? '<span class="mk-n" title="Mandou ' + c.entradas.length + ' vezes, tudo na mesma ficha">' + c.entradas.length + ' envios</span>' : '') +
      (c.achou ? '<div class="mk-ach">' + c.achou + '</div>' : '') + '</td>' +
    '<td>' + UI.esc(n.empresa || '—') + '</td><td class="mk-org" title="' + UI.esc(o[1]) + '">' + UI.esc(o[0]) + '</td>' +
    '<td style="white-space:nowrap">' + MKT.canalIc(c) + MKT.dataCurta(c.ultima) + ' <span class="q' + (MKT.atrasado(c) ? ' at' : '') + '">' + MKT.idade(c.ultima) + '</span></td>' +
    (!MKT.adm() ? '' : '<td><select aria-label="Vendedor" style="font-weight:' + (c.vend ? 600 : 400) + '" onchange="MKT.salva(\'' + c.id + '\',{responsavel:this.value||null})">' + MKT.opVend(c.vend) + '</select></td>') +
    '<td><select aria-label="Atendimento" style="color:' + MKT.corStatus(l.status) + '" onchange="MKT.salva(\'' + c.id + '\',{status:this.value})">' + MKT.opStatus(l.status) + '</select></td>' +
    '<td>' + MKT.pill(p[0], p[1]) + (c.projetos.length > 1 ? '<span class="mk-n">' + c.projetos.length + '</span>' : '') + '</td><td>' + MKT.passoTxt(l) + '</td></tr>';
};
MKT.opStatus = function (st) {
  return (MKT.STATUS_ANTIGO[st] ? '<option value="' + st + '" selected>' + MKT.STATUS_ANTIGO[st] + '</option>' : '') +
    MKT.STATUS.filter(function (s) { return s[0] !== 'responder' || MKT._tem458 || st === 'responder'; }).map(function (s) { return '<option value="' + s[0] + '"' + (s[0] === st ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('');
};
MKT.passoTxt = function (l) {
  if (!l.proximo_passo && !l.proximo_em) return '<span style="color:var(--muted)">—</span>';
  const venc = l.proximo_em && l.proximo_em <= MKT.hojeIso();
  return UI.esc(l.proximo_passo || '') + (l.proximo_em ? '<div style="font-size:12px;' + (venc ? 'color:#b3261e;font-weight:600' : 'color:var(--muted)') + '">' + MKT.dataCurta(l.proximo_em) + '</div>' : '');
};

MKT.render = function () {
  MKT.css(); MKT.cssFicha();
  MKT._sel = MKT._f ? MKT._f.id : null;
  return '<div class="mk-topo"><h1>Central de Negócios</h1><div id="mk-abas" class="mk-abas">' + MKT.abasHtml() + '</div>' +
      '<input class="mk-busca" id="mk-q" type="search" value="' + UI.esc(MKT._q) + '" placeholder="Buscar pessoa, empresa, assunto ou conversa" aria-label="Buscar" oninput="MKT.busca(this.value)">' +
      '<div class="dir"><button onclick="MKT.novoLead()">+ Novo contato</button>' +
      (!MKT.adm() ? '' : '<button class="erp-btn-secondary" onclick="MKT.vendedores()">Vendedores</button>' +
      '<a class="erp-btn erp-btn-secondary" href="' + MKT.PAINEL + '" target="_blank" rel="noopener">Redes e site ↗</a>') +
      '<button class="erp-btn-secondary" onclick="MKT.recarrega()">Atualizar</button></div></div>' +
    (MKT._falta456 ? UI.errorBox('Falta rodar a migration 456 no Supabase', 'Sem ela o histórico, os documentos e os projetos não gravam.') :
      MKT._falta457 ? UI.errorBox('Falta rodar a migration 457 no Supabase', 'Sem ela os repetidos não se juntam e os tipos e status novos não gravam.') : '') +
    '<div id="mk-vend"></div><div id="mk-pend">' + MKT.pendentesHtml() + '</div>' +
    '<div id="mk-fil">' + (MKT.emDocs() ? '' : MKT.filtrosHtml()) + '</div>' +
    '<div class="' + MKT.classe() + '" id="mk"><div class="mk-lista" id="mk-lista">' + (MKT.emDocs() ? MKT.docsCentral() : MKT.listaHtml()) + '</div><div id="mk-ficha">' + MKT.direita() + '</div></div>';
};
/* VENDEDORES (01/01): liga o login do portal ao nome. Com login, a pessoa abre a
   Central e só enxerga os clientes dela; administrador continua vendo todos. */
MKT.vendedores = function (fica) {
  const d = document.getElementById('mk-vend'); if (!d) return;
  if (d.innerHTML && !fica) { d.innerHTML = ''; return; }
  const cab = '<div class="mk-pd"><h2>Vendedores</h2>';
  if (!MKT._vends) { d.innerHTML = cab + '<p class="mk-vazio">Falta rodar o arquivo migration_459_vendedores_central.sql no Supabase.</p></div>'; return; }
  const padrao = (MKT._vends[0] || {}).account_id; /* vendedor novo começa na unidade do primeiro */
  const lin = function (v) {
    return '<form class="mk-fil" style="margin:0;padding:8px 14px;border-top:1px solid var(--border)" onsubmit="MKT.vendSalva(event,this)">' +
      (v ? '<b style="width:190px">' + UI.esc(v.nome) + '</b><input type="hidden" name="n" value="' + UI.esc(v.nome) + '">' : '<input name="n" required placeholder="Novo vendedor" aria-label="Nome do novo vendedor" style="width:190px">') +
      '<input name="e" type="email" value="' + UI.esc((v && v.email) || '') + '" placeholder="E-mail do login no portal" aria-label="E-mail do login" style="width:280px;max-width:100%">' +
      '<select name="u" required aria-label="Unidade"><option value="">Unidade…</option>' + MKT._unis.map(function (a) { return '<option value="' + a.id + '"' + (a.id === (v ? v.account_id : padrao) ? ' selected' : '') + '>' + UI.esc(MKT.uniNome(a.id)) + '</option>'; }).join('') + '</select>' +
      '<button type="submit">' + (v ? 'Salvar' : 'Adicionar') + '</button>' +
      (v && v.email && !v.na_unidade ? '<span style="color:#b3261e;font-size:13px">Este login ainda não está nesta loja no portal.</span>' : '') + '</form>';
  };
  d.innerHTML = cab + '<p class="mk-vazio" style="padding-bottom:10px">Crie o cadastro no portal e coloque aqui o mesmo e-mail. A pessoa passa a abrir a Central e vê só os clientes dela. Sem e-mail, não abre. Administradores veem todos.</p>' + MKT._vends.map(lin).join('') + lin(null) + '</div>';
};
MKT.vendSalva = async function (ev, f) {
  ev.preventDefault();
  const b = f.querySelector('button'), nome = f.elements.n.value.trim(), email = f.elements.e.value.trim(), antes = (MKT._vends.find(function (v) { return v.nome === nome; }) || {}).email;
  if (!nome || (antes && !email && !confirm('Tirar o acesso de ' + nome + ' à Central?'))) return;
  b.disabled = true;
  const r = await DATA.sb().rpc('site_vendedor_salva', { p_nome: nome, p_email: email, p_unidade: f.elements.u.value || null });
  if (r.error) { b.disabled = false; alert(r.error.message); return; }
  await MKT.recarrega(); MKT.vendedores(true);
};
MKT.emDocs = function () { return MKT._ver === 'docs' && !MKT._f; };
MKT.abasHtml = function () {
  const d = MKT.emDocs();
  return '<button type="button" class="' + (d ? '' : 'on') + '" onclick="MKT.ver(\'contatos\')">Contatos</button><button type="button" class="' + (d ? 'on' : '') + '" onclick="MKT.ver(\'docs\')">Documentos ' + MKT._docs.length + '</button>';
};
/* redesenha sem recarregar a página nem perder o texto sendo escrito */
MKT.redesenha = function (soLista) {
  const g = function (i) { return document.getElementById(i); };
  if (!g('mk')) return;
  MKT._sel = MKT._f ? MKT._f.id : null;
  g('mk').className = MKT.classe();
  g('mk-abas').innerHTML = MKT.abasHtml();
  if (g('mk-pend')) g('mk-pend').innerHTML = MKT.pendentesHtml();
  g('mk-fil').innerHTML = MKT.emDocs() ? '' : MKT.filtrosHtml();
  const y = g('mk-lista').scrollTop; g('mk-lista').innerHTML = MKT.emDocs() ? MKT.docsCentral() : MKT.listaHtml(); g('mk-lista').scrollTop = y;
  if (soLista) return;
  const z = g('mktf-zap'), zt = z && z.dataset.lead === MKT._sel ? z.value : '';
  const t = g('mktf-txt'), txt = t && t.dataset.lead === MKT._sel ? t.value : '';
  g('mk-ficha').innerHTML = MKT.direita();
  if (txt && g('mktf-txt')) g('mktf-txt').value = txt;
  if (zt && g('mktf-zap')) g('mktf-zap').value = zt;
};
MKT.filtra = function (k) { MKT._filtro = k; MKT._q = ''; const q = document.getElementById('mk-q'); if (q) q.value = ''; MKT.redesenha(true); };
MKT.filtraCat = function (k) { MKT._cat = k; MKT.redesenha(true); };
MKT.busca = function (v) { MKT._q = v; clearTimeout(MKT._tq); MKT._tq = setTimeout(function () { MKT.redesenha(true); }, 180); };

/* endereço muda sem recarregar tudo; o Voltar do navegador passa pelo APP.render */
MKT.vaiPra = function (id) { history.pushState(null, '', location.pathname + location.search + '#/marketing' + (id ? '/' + id : '')); };
MKT.abre = async function (ev, id, link) {
  if (link) {
    ev.stopPropagation();
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault();
  } else if (ev && ev.target.closest('a,button,select,input,textarea')) return;
  const vez = MKT._vez = (MKT._vez || 0) + 1;
  let f; try { f = await MKT.carregaFicha(id); } catch (e) { MKT.falhou('Não abriu', e); return; }
  if (vez !== MKT._vez) return;
  MKT._f = f; MKT._hist = 'tudo';
  MKT.vaiPra(id); MKT.redesenha(); window.scrollTo(0, 0);
};
MKT.fecha = function () { MKT._vez = (MKT._vez || 0) + 1; MKT._f = null; MKT.vaiPra(null); MKT.redesenha(); if (MKT.emDocs()) MKT.miniaturas(); };
MKT.salva = async function (id, campos) {
  const { error } = await DATA.sb().from('site_leads').update(campos).eq('id', id).select().single();
  if (error) MKT.falhou('Não salvou', error);
  await MKT.recarrega();
};

/* A Central se atualiza sozinha (31/12, Matt: "que não precise dar F5"): confere a
   cada 15 s e na hora em que a tela volta a aparecer. Só espera quando recarregar
   apagaria algo que está sendo escrito na ficha, ou quando uma lista de opções acabou
   de ser aberta. O foco que sobra num select já usado, ou na busca, não trava mais. */
MKT._toque = 0;
['pointerdown', 'keydown'].forEach(function (e) { document.addEventListener(e, function () { MKT._toque = Date.now(); }, true); });
MKT.ocupado = function () {
  const a = document.activeElement, t = document.getElementById('mktf-txt');
  const z = document.getElementById('mktf-zap');
  if ((t && t.value.trim()) || (z && z.value.trim()) || (document.getElementById('mktf-mod') || {}).value || (document.getElementById('mktf-zap-doc') || {}).value) return true;
  if (!a || a.id === 'mk-q') return false;
  if (/^(INPUT|TEXTAREA)$/.test(a.tagName)) return a.id !== 'mktf-txt' || Date.now() - MKT._toque < 30000;
  return a.tagName === 'SELECT' && Date.now() - MKT._toque < 20000;
};
MKT.confere = async function () {
  if (document.hidden || !document.getElementById('mk') || MKT._conferindo || MKT.ocupado()) return;
  MKT._conferindo = true;
  try {
    const ult = function (tab, col) { return DATA.sb().from(tab).select(col).order(col, { ascending: false }).limit(1); };
    const r = await Promise.all([ult('site_leads', 'updated_at'), ult('site_lead_eventos', 'created_at')]);
    const u = r[0].data && r[0].data[0] && r[0].data[0].updated_at, c = (r[1].data && r[1].data[0] && r[1].data[0].created_at) || '';
    if (MKT._vistoConversa === undefined) MKT._vistoConversa = c;
    if (u && (u !== MKT._visto || c !== MKT._vistoConversa) && !MKT.ocupado()) { await MKT.recarrega(); MKT._visto = u; MKT._vistoConversa = c; }
  } catch (e) { /* sem internet: tenta no próximo */ }
  MKT._conferindo = false;
};
setInterval(MKT.confere, 15000);
document.addEventListener('visibilitychange', MKT.confere);
window.addEventListener('focus', MKT.confere);
