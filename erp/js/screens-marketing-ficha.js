/* Central de Negócios — FICHA DO LEAD (31/12, migration 456). Rota #/marketing/<id>.
 * v2 (457): a ficha abre AO LADO da lista (MKT.render, screens-marketing.js); os envios
 * repetidos do mesmo cliente aparecem juntos; histórico tem filtro de e-mails.
 *
 * Matt: "tem que ter o histórico… os projetos… os documentos todos desses
 * leads… apertar um botão e poder ligar… não deixar sair nada do controle".
 * Administrador, e vendedor só nos clientes dele (RLS). Carrega DEPOIS do screens-marketing.js.
 *
 * Histórico = site_lead_eventos. Status e "saiu de Novo" são gravados pelo
 * banco (gatilhos da 456), não aqui. Ligar/WhatsApp/E-mail abrem o app do
 * aparelho e já deixam o registro preparado, porque o ERP não enxerga o que
 * acontece fora dele (isso é a fase 2 e a 3).
 */
MKT.TIPOS = [
  ['ligacao', 'Ligação', '📞'], ['whatsapp', 'WhatsApp', '💬'], ['email', 'E-mail', '✉'],
  ['sms', 'SMS', '📱'], ['reuniao', 'Reunião', '🤝'], ['nota', 'Nota', '📝']
];
MKT.TIPO_NOME = { status: ['Status', '🔁'], documento: ['Documento', '📎'] };
MKT.TIPOS.forEach(function (t) { MKT.TIPO_NOME[t[0]] = [t[1], t[2]]; });
MKT.BUCKET = 'lead-documents';
MKT._f = null;
MKT._tipo = 'ligacao';

MKT.semTabela = function (e) { return !!e && (e.code === '42P01' || e.code === 'PGRST205' || /schema cache|does not exist/i.test(e.message || '')); };
MKT.nomeStatus = function (k) { const s = MKT.STATUS.find(function (x) { return x[0] === k; }); return s ? s[1] : MKT.STATUS_ANTIGO[k] || k; };
/* telefone só com dígitos e código do país; 10 dígitos = EUA */
MKT.fone = function (v) {
  let t = String(v || '').trim(); const mais = t.charAt(0) === '+';
  t = t.replace(/\D/g, ''); if (!t) return '';
  return !mais && t.length === 10 ? '1' + t : t;
};
MKT.foneBonito = function (v) {
  const t = MKT.fone(v);
  return t.length === 11 && t.charAt(0) === '1' ? '(' + t.slice(1, 4) + ') ' + t.slice(4, 7) + '-' + t.slice(7) : String(v || '');
};
MKT.hojeIso = function () { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
MKT.dataCurta = function (iso) { if (String(iso || '').length > 10) return new Date(iso).toLocaleDateString('pt-BR'); const p = String(iso || '').slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; };
MKT.quandoTxt = function (iso) { return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };

/* ---------- busca ---------- */
MKT._hist = 'tudo';
MKT.carregaFicha = async function (id) {
  /* link antigo de um envio repetido abre o cliente dono dele */
  const c = MKT._cli.find(function (x) { return x.id === id || x.entradas.some(function (l) { return l.id === id; }); });
  if (!c) throw new Error('Contato não encontrado.');
  return { id: c.id, cli: c, lead: c.lead, entradas: c.entradas, eventos: c.eventos, projetos: c.projetos, docs: c.docs, falta456: MKT._falta456 };
};
MKT.loadFicha = function (p) { return MKT.load(p); };
MKT.renderFicha = function (p, d) { return MKT.render(p, d); };

MKT.cssFicha = function () {
  if (document.getElementById('mktf-css')) return;
  const s = document.createElement('style'); s.id = 'mktf-css';
  s.textContent = [
    '.mktf-topo{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 14px}',
    '.mktf-topo select{padding:8px 10px;font-size:14px;width:auto;min-width:130px}',
    '.mktf-item a{color:var(--info)}',
    '.mktf{display:grid;grid-template-columns:minmax(260px,330px) minmax(0,1fr);gap:0 16px;align-items:start}',
    '@media(max-width:1250px){.mktf{grid-template-columns:minmax(0,1fr)}}',
    '.mktf label{display:block;font-size:12px;color:var(--muted);margin:0 0 9px}',
    '.mktf label input,.mktf textarea{display:block;width:100%;margin-top:3px;font-size:14px;padding:7px 9px;border:1px solid var(--border);border-radius:7px;color:var(--text);background:#fff;font-family:inherit}',
    '.mktf-2{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}',
    '.mktf-tipos{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:9px}',
    '.mktf-tipos button{border:1px solid var(--border);background:#fff;color:var(--text);border-radius:999px;padding:6px 12px;font-size:13px}',
    '.mktf-tipos button.on{background:var(--accent);border-color:var(--accent);color:#fff}',
    '.mktf-linha{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:9px}',
    '.mktf-linha select{width:auto}.mktf-linha input,.mktf-linha select{font-size:13px;padding:6px 8px;border:1px solid var(--border);border-radius:7px;background:#fff}',
    '.mktf-ev{display:grid;grid-template-columns:28px minmax(0,1fr);gap:4px 8px;padding:11px 0;border-top:1px solid var(--border)}',
    '.mktf-ev:first-child{border-top:0;padding-top:2px}.mktf-ev{grid-template-columns:32px minmax(0,1fr);column-gap:12px}.mktf-ev .ic{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center}',
    '.mktf-tempo{position:relative;margin-top:12px}.mktf-tempo:before{content:"";position:absolute;left:15px;top:8px;bottom:20px;width:2px;background:var(--border)}.mktf-tempo .mktf-ev{border-top:0;padding:7px 0 11px;position:relative}.mktf-tempo .mktf-ev>div:last-child{padding-top:6px}',
    '.mktf-tempo .dia{position:relative;display:inline-block;background:#f1ece3;color:var(--text);font-size:12px;font-weight:600;border-radius:999px;padding:3px 11px;margin:6px 0 5px}.mktf-tempo .leve .ic{width:22px;height:22px;margin:3px 5px}.mktf-tempo .leve .ic svg{width:13px;height:13px}.mktf-tempo .leve{font-size:13px;color:var(--muted)}',
    '.mktf-ev .c{font-size:12px;color:var(--muted)}.mktf-ev .c b{color:var(--text);font-size:13px}',
    '.mktf-ev .t{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:3px;line-height:1.45}',
    '.mktf-item{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--border)}',
    '.mktf-item:first-child{border-top:0}.mktf-item>div{min-width:0;overflow-wrap:anywhere}.mktf-item small{color:var(--muted)}',
    '.mktf-x{background:none!important;color:var(--muted)!important;border:0;padding:4px 8px}.mktf-x:hover{color:var(--danger)!important}',
    '.mktf-atraso{color:var(--danger);font-weight:600}',
    '.mktf-vazio{color:var(--muted);font-size:13px;margin:0}',
    '.mktf-cab{display:flex;gap:12px;align-items:center;margin:0 0 12px}.mktf-cab h2{font-size:20px;margin:0;font-weight:600;overflow-wrap:anywhere}.mktf-cab p{margin:2px 0 0;color:var(--muted);font-size:13px}.mktf-cab>div{min-width:0;flex:1}',
    '.mktf select.cx{display:block;width:100%;margin-top:3px;font-size:14px;padding:7px 9px;border:1px solid var(--border);border-radius:7px;background:#fff;color:var(--text)}',
    '.mktf-ev .a{font-weight:600;margin-top:3px;overflow-wrap:anywhere}.mktf-ev details summary{cursor:pointer;color:var(--info);font-size:13px;margin-top:3px}',
    '.mktf-mostra{display:inline-flex;flex-wrap:wrap;gap:6px;align-items:center;margin-left:auto;font-size:13px;color:var(--muted)}',
    '.mktf-ver{display:flex;flex-wrap:wrap;gap:2px 12px;align-items:center;margin-top:4px;font-size:12px;color:var(--muted)}',
    '.mktf-ver button{background:none;border:0;border-bottom:2px solid transparent;border-radius:0;color:var(--muted);padding:2px 0;font-size:12px}.mktf-ver button.on{color:var(--text);font-weight:600;border-bottom-color:var(--accent)}',
    '.mktf-conv{max-height:420px;overflow:auto;display:flex;flex-direction:column;gap:8px;margin-bottom:10px}',
    '.mktf-b{align-self:flex-start;max-width:82%;background:#f4f1eb;border-radius:12px;padding:8px 12px;overflow-wrap:anywhere;line-height:1.45}.mktf-b>div{white-space:pre-wrap}.mktf-b.nosso{align-self:flex-end;background:#e3f1e6}.mktf-b.erro{background:#fde8e4}',
    '.mktf-b i{display:block;font-style:normal;color:var(--muted);margin-top:4px;padding-top:4px;border-top:1px solid rgba(0,0,0,.08)}.mktf-b small{display:block;color:var(--muted);font-size:12px;margin-top:3px}.mktf-b a{display:block;color:var(--info);margin-top:4px}',
    '.mktf-ic{flex:none;vertical-align:-3px}.mktf-topo .mktf-ic,.mktf-acao .mktf-ic{margin-right:6px}',
    '.mktf-abas{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;margin:0 0 16px}@media(max-width:1100px){.mktf-abas{grid-template-columns:repeat(4,minmax(0,1fr))}}',
    '.mktf-abas button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 4px;background:#fff;color:var(--c);border:1px solid var(--border);border-radius:10px;font-size:13px}.mktf-abas button span{color:var(--text)}',
    '.mktf-abas button:hover{background:#faf8f4}.mktf-abas button[aria-pressed=true]{background:var(--c);border-color:var(--c);color:#fff}.mktf-abas button[aria-pressed=true] span{color:#fff;font-weight:600}',
    '.mktf-pane[hidden]{display:none}.mktf-acao{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin:0 0 12px;color:var(--muted);font-size:14px;overflow-wrap:anywhere}',
    '.mktf-mails{max-height:560px;overflow:auto}',
    '.mktf-ia{background:#f3eff8;border-radius:10px;padding:10px;margin:0 0 10px;font-size:14px}.mktf-ia .l{display:flex;flex-wrap:wrap;gap:8px}.mktf-ia textarea{flex:1 1 240px;min-width:0;font-size:15px;padding:9px 11px;border:1px solid var(--border);border-radius:8px;background:#fff;color:var(--text);font-family:inherit;resize:vertical;line-height:1.4}',
    '.mktf-ia .l button{background:#6a4a8a;border-color:#6a4a8a;color:#fff}.mktf-ia .l .m{background:#fff;color:#6a4a8a;display:inline-flex;align-items:center;gap:6px;min-width:44px;justify-content:center}.mktf-ia .l .m.on{background:#b3261e;border-color:#b3261e;color:#fff}',
    '.mktf-ia p{margin:8px 2px 0;line-height:1.5}.mktf-ia .e{color:var(--danger)}.mktf-ia details{margin:8px 2px 0}.mktf-ia summary{cursor:pointer;color:var(--muted);font-size:13px}.mktf-ia details div{white-space:pre-wrap;line-height:1.5;margin-top:4px;overflow-wrap:anywhere}',
    '.mktf-lng{display:flex;justify-content:flex-end;margin:0 0 8px}.mktf-lng button{background:#fff;color:var(--muted);border:1px solid var(--border);padding:5px 12px;font-size:13px;border-radius:0}.mktf-lng button:first-child{border-radius:8px 0 0 8px}.mktf-lng button:last-child{border-radius:0 8px 8px 0;border-left:0}.mktf-lng button[aria-pressed=true]{background:#efebe3;color:var(--text);font-weight:600}',
    '.mktf-or{font-size:13px;color:var(--muted);white-space:pre-wrap;margin-top:3px}.mktf-or summary{cursor:pointer;font-size:12px}',
    '.mktf-mailw{display:grid;gap:8px;margin:0 0 18px}.mktf-mailw>input,.mktf-mailw>textarea{width:100%;font-size:15px;padding:9px 11px;border:1px solid var(--border);border-radius:8px;background:#fff;color:var(--text);font-family:inherit;line-height:1.5}.mktf-mailw .mktf-linha{margin-top:0}',
    '.mktf-anx summary{cursor:pointer;font-size:14px}.mktf-anx label{display:block;padding:4px 0;font-size:14px;overflow-wrap:anywhere}',
    '.mktf-dados{display:flex;flex-wrap:wrap;gap:10px 32px;margin:0 0 14px}.mktf-dados div{min-width:0}.mktf-dados small,.mktf-fala small{display:block;font-size:12px;color:var(--muted);margin-bottom:1px}.mktf-dados span{font-size:15px;overflow-wrap:anywhere}',
    '.mktf-fala{background:#faf8f4;border-radius:8px;padding:10px 14px;margin:0 0 14px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}',
    '.mktf-resumo .mktf-topo{margin:0}.mktf-cab{flex-wrap:wrap}.mktf-cab>div{min-width:160px!important}',
    '.mktf.mktf-ed{grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:4px 16px;margin-top:14px;padding-top:14px;border-top:1px solid var(--border)}.mktf-ed[hidden]{display:none!important}',
    '.mktf-ev .an{font-size:12px;color:var(--muted);margin-top:4px}'
  ].join('');
  document.head.appendChild(s);
};

/* ---------- FALAR COM O CLIENTE (02/01/2027, Matt: "mais visual", com ícones) ----------
   Um quadro só, com uma aba por assunto: nada de caixinhas separadas. */
MKT.IC = {
  whatsapp: '<path d="M4 20l1.3-3.9A8 8 0 1 1 8.2 19z"/><path d="M9 9.2c0 3 2.8 5.8 5.8 5.8l1-1.6-2-1-1 .9a5 5 0 0 1-2-2l.9-1-1-2z"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>',
  ligacao: '<path d="M5 3h4l2 5-2.5 1.8a12 12 0 0 0 5.700 5.700L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  nota: '<path d="M5 3h14v12l-6 6H5z"/><path d="M19 15h-6v6M8.500 8h7M8.500 12h4"/>',
  sms: '<path d="M4 5h16v11H10l-4 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
  reuniao: '<circle cx="9" cy="8" r="3"/><path d="M3.500 19a5.500 5.500 0 0 1 11 0M16 5.500a3 3 0 0 1 0 5M17.500 14a5.500 5.500 0 0 1 3 5"/>',
  site: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  docs: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  hist: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
  projetos: '<path d="M3 6h7l2 2h9v11H3z"/>'
};
MKT.ic = function (k, t) { return '<svg class="mktf-ic" viewBox="0 0 24 24" width="' + (t || 22) + '" height="' + (t || 22) + '" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + MKT.IC[k] + '</svg>'; };
MKT.ABAS = [['whatsapp', 'WhatsApp', '#1d7f45'], ['email', 'E-mail', '#2f5fa8'], ['ligacao', 'Ligação', '#8f5b00'], ['nota', 'Anotação', '#6a4a8a'],
  ['docs', 'Documentos', '#1f7a7a'], ['projetos', 'Projetos', '#7b4a21'], ['hist', 'Histórico', '#55504a']];
MKT._aba = 'whatsapp'; MKT._abaDe = null; MKT._edita = false;
MKT.canaisHtml = function (f) {
  const l = f.lead, tel = MKT.fone(l.telefone);
  const qtd = { email: f.eventos.filter(function (e) { return e.tipo === 'email'; }).length, docs: f.docs.length, projetos: f.projetos.length };
  const p = function (ks, h) { return '<div class="mktf-pane" data-p="' + ks + '"' + (ks.split(' ').indexOf(MKT._aba) < 0 ? ' hidden' : '') + '>' + h + '</div>'; };
  return '<div class="erp-panel"><div class="mktf-abas" role="group" aria-label="Falar com o cliente">' + MKT.ABAS.map(function (a) {
      return '<button type="button" data-a="' + a[0] + '" style="--c:' + a[2] + '" aria-pressed="' + (a[0] === MKT._aba) + '" onclick="MKT.aba(\'' + a[0] + '\')">' + MKT.ic(a[0], 26) + '<span>' + a[1] + (qtd[a[0]] ? ' ' + qtd[a[0]] : '') + '</span></button>';
    }).join('') + '</div>' +
    p('whatsapp', MKT.zapHtml(f)) +
    p('email', '<div id="mktf-mail">' + MKT.mailEscreve(f) + '</div>' +
      MKT.lngHtml() + '<div id="mktf-mails" class="mktf-mails">' + MKT.mailsHtml(f) + '</div>') +
    p('ligacao', tel ? '<div class="mktf-acao"><a class="erp-btn" href="tel:+' + tel + '">' + MKT.ic('ligacao', 16) + 'Ligar</a><span>' + UI.esc(MKT.foneBonito(l.telefone)) + '</span></div>' : '<p class="mktf-vazio">Este contato não tem telefone.</p>') +
    p('ligacao nota', MKT.registroHtml(f)) + p('docs', MKT.docsHtml(f)) + p('projetos', MKT.projetosHtml(f)) +
    p('hist', '<div id="mktf-hist">' + MKT.historicoHtml(f) + '</div>') + '</div>';
};
MKT.aba = function (k) {
  MKT._aba = k;
  document.querySelectorAll('.mktf-abas button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.a === k)); });
  document.querySelectorAll('.mktf-pane').forEach(function (p) { p.hidden = p.dataset.p.split(' ').indexOf(k) < 0; });
  if (k === 'ligacao') MKT.tipo('ligacao'); else if (k === 'nota') MKT.tipo('nota');
  if (k === 'whatsapp') MKT.zapFim();
};
/* ---------- E-MAIL DO SALES (02/01/2027, função email-sales) ----------
   Sai da Central como sales@; o que chega entra sozinho enquanto a Central está aberta.
   Sem a senha da caixa no Supabase, o botão abre o programa de e-mail, como antes. */
MKT._mail = null; MKT._rasc = {}; /* rascunho por cliente: não some quando a tela se atualiza */
MKT.mailChama = async function (corpo) {
  let r; try { r = await DATA.sb().functions.invoke('email-sales', { body: corpo }); } catch (e) { r = { error: e }; }
  if (!r.error) return r.data || {};
  let m = ''; try { m = (await r.error.context.json()).error; } catch (e) { /* sem detalhe */ }
  return { error: m || 'Não consegui falar com o servidor. Confira a internet. Se estava enviando, veja na lista abaixo se o e-mail saiu.' };
};
MKT.mailPergunta = async function () {
  if (MKT._mailPediu) return; MKT._mailPediu = true;
  const r = await MKT.mailChama({ acao: 'estado' });
  MKT._mail = r.conectado === true; MKT._mailConta = r.conta || 'sales@legnocabinets.com'; MKT._mailNome = r.nome || '';
  if (r.error) setTimeout(function () { MKT._mailPediu = false; }, 300000);
  MKT.mailTela(); if (MKT._mail) MKT.mailBusca();
};
MKT.mailTela = function () { const d = document.getElementById('mktf-mail'); if (d && MKT._f) d.innerHTML = MKT.mailEscreve(MKT._f); };
MKT.mailRasc = function (f) {
  if (!MKT._rasc[f.id]) {
    const u = f.eventos.filter(function (e) { return e.tipo === 'email' && (e.meta || {}).assunto; }).sort(function (a, b) { return new Date(b.quando) - new Date(a.quando); })[0];
    const as = u ? String(u.meta.assunto).trim() : '', eu = MKT._mailNome || '';
    const ass = (eu ? eu + '\n' : '') + 'LEGNO Cabinets\n(352) 988-8801\nwww.legnocabinets.com';
    MKT._rasc[f.id] = { a: as ? (/^re:/i.test(as) ? as : 'Re: ' + as) : '', t: '\n\n' + ass, s: ass, d: [] };
  }
  return MKT._rasc[f.id];
};
/* o texto sem a assinatura */
MKT.mailCorpo = function (r) { const t = r.t.trimEnd(); return (t.slice(-r.s.length) === r.s ? t.slice(0, -r.s.length) : t).trim(); };
/* ---------- IA QUE ESCREVE (02/01/2027, função ia-escreve) ----------
   Matt: "eu quero escrever com a ajuda da IA… falar também". Fala ou escreve em português, sai na
   língua do cliente com a tradução embaixo. Nunca envia: só preenche o campo, e a pessoa clica em Enviar. */
MKT._ia = {}; MKT._voz = null;
MKT.iaDe = function (f, k) { const c = f.id + k; return MKT._ia[c] = MKT._ia[c] || { q: '' }; };
MKT.iaHtml = function (f, k) {
  const r = MKT.iaDe(f, k), v = MKT._voz && MKT._voz.r === r, t = r.indo ? ' disabled' : '';
  return '<div class="mktf-ia"><div class="l"><textarea rows="1" data-ia="' + k + '" aria-label="Dizer para a IA o que responder" placeholder="' + (v ? 'Ouvindo… fale normalmente' : 'Diga em português o que quer responder') + '" oninput="MKT.iaGuarda(this)" onkeydown="if(event.key===\'Enter\'&&!event.shiftKey){event.preventDefault();MKT.iaPede(\'' + k + '\')}"' + t + '>' + UI.esc(r.q) + '</textarea>' +
    (window.SpeechRecognition || window.webkitSpeechRecognition ? '<button type="button" class="m' + (v ? ' on' : '') + '" aria-pressed="' + !!v + '" aria-label="' + (v ? 'Parar e escrever' : 'Falar') + '" title="' + (v ? 'Parar e escrever' : 'Falar') + '" onclick="MKT.iaFala(\'' + k + '\')"' + t + '>' + MKT.ic('mic', 20) + (v ? '<span>Parar</span>' : '') + '</button>' : '') +
    '<button type="button" onclick="MKT.iaPede(\'' + k + '\')"' + t + '>' + (r.indo ? 'Escrevendo…' : 'Escrever com IA') + '</button></div>' +
    (r.erro ? '<p class="e" role="alert">' + UI.esc(r.erro) + '</p>' : '') +
    (r.aviso ? '<p class="v"><b>Confira:</b> ' + UI.esc(r.aviso) + '</p>' : '') +
    (r.pt ? '<details open><summary>O que a mensagem diz, em português</summary><div>' + UI.esc(r.pt) + '</div></details>' : '') + '</div>';
};
MKT.iaTela = function (f, k) { const d = document.getElementById('mktf-ia-' + k); if (d && MKT._f && MKT._f.id === f.id) d.innerHTML = MKT.iaHtml(f, k); };
MKT.iaGuarda = function (t) { if (MKT._f) MKT.iaDe(MKT._f, t.dataset.ia).q = t.value; };
MKT.iaFala = function (k) {
  const f = MKT._f; if (!f) return;
  if (MKT._voz) { MKT._voz.sr.stop(); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, sr = new SR(), r = MKT.iaDe(f, k), antes = r.q.trim() ? r.q.trim() + ' ' : '';
  sr.lang = 'pt-BR'; sr.continuous = true; sr.interimResults = true; r.erro = '';
  let ouviu = false;
  sr.onresult = function (ev) {
    let t = ''; for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
    ouviu = !!t.trim(); r.q = antes + t.trim();
    const c = document.querySelector('[data-ia="' + k + '"]'); if (c && MKT._f === f) c.value = r.q;
  };
  sr.onerror = function (ev) { r.erro = ev.error === 'not-allowed' ? 'O navegador não deixou usar o microfone. Libere no cadeado ao lado do endereço.' : ev.error === 'no-speech' ? 'Não ouvi nada. Tente de novo.' : ev.error === 'aborted' ? '' : 'O microfone não funcionou (' + ev.error + ').'; };
  sr.onend = function () { MKT._voz = null; MKT.iaTela(f, k); if (ouviu && !r.erro) MKT.iaPede(k, f); };
  MKT._voz = { sr: sr, r: r }; sr.start(); MKT.iaTela(f, k);
};
MKT.iaPede = async function (k, deF) {
  const f = deF || MKT._f; if (!f) return;
  if (MKT._voz) { MKT._voz.sr.stop(); return; } /* ainda falando: ao parar ele escreve sozinho */
  const r = MKT.iaDe(f, k); if (r.indo) return;
  if (!r.q.trim()) { r.erro = 'Diga o que você quer responder.'; MKT.iaTela(f, k); return; }
  const aqui = function () { return MKT._f && MKT._f.id === f.id; }, z = aqui() && document.getElementById('mktf-zap');
  const m = k === 'email' ? MKT.mailRasc(f) : null, ras = m ? MKT.mailCorpo(m) : z ? z.value.trim() : '';
  r.indo = true; r.erro = r.aviso = r.pt = ''; MKT.iaTela(f, k);
  let x; try { x = await DATA.sb().functions.invoke('ia-escreve', { body: { lead_id: f.id, canal: k, pedido: r.q.trim(), rascunho: ras } }); } catch (e) { x = { error: e }; }
  r.indo = false;
  if (x.error || !x.data || !x.data.texto) {
    let d = ''; try { d = (await x.error.context.json()).error; } catch (e) { /* sem detalhe */ }
    r.erro = d || 'A IA não respondeu. Tente de novo.'; MKT.iaTela(f, k); return;
  }
  r.pt = x.data.pt || ''; r.aviso = x.data.aviso || ''; r.q = '';
  if (m) { m.t = x.data.texto + '\n\n' + m.s; if (x.data.assunto && !m.a.trim()) m.a = x.data.assunto; m.diz = ''; if (aqui()) MKT.mailTela(); return; }
  const c = aqui() && document.getElementById('mktf-zap');
  if (c) { c.value = x.data.texto; c.rows = Math.min(8, 2 + Math.ceil(x.data.texto.length / 110)); c.focus(); }
  else r.erro = 'O texto ficou pronto, mas você saiu deste cliente. Peça de novo.';
  MKT.iaTela(f, k);
};
/* o que fica escrito embaixo não vale mais depois de enviar */
MKT.iaLimpa = function (f, k) { delete MKT._ia[f.id + k]; MKT.iaTela(f, k); };
MKT.lngHtml = function () {
  return '<div class="mktf-lng" role="group" aria-label="Idioma das mensagens">' + [['pt', 'Traduzido'], ['orig', 'Original']].map(function (v) {
    return '<button type="button" data-v="' + v[0] + '" aria-pressed="' + (v[0] === MKT._msgVer) + '" onclick="MKT.mostraMsg(\'' + v[0] + '\')">' + v[1] + '</button>'; }).join('') + '</div>';
};
/* ficha com mais de uma pessoa: os e-mails dela, [endereço, nome]; o último que escreveu já vem escolhido */
MKT.mailsDe = function (f) {
  const l = [];
  [f.lead].concat(f.entradas).forEach(function (x) { const e = String(x.email || '').trim().toLowerCase(); if (e && !l.some(function (y) { return y[0] === e; })) l.push([e, x.nome || '']); });
  return l;
};
MKT.mailPara = function (f) {
  const l = MKT.mailsDe(f), r = MKT.mailRasc(f); if (r.p && l.some(function (x) { return x[0] === r.p; })) return r.p;
  const u = f.eventos.filter(function (e) { return e.tipo === 'email' && e.direcao === 'entrou' && (e.meta || {}).de; }).sort(function (a, b) { return new Date(b.quando) - new Date(a.quando); })[0];
  const a = u && l.find(function (x) { return String(u.meta.de).toLowerCase().indexOf(x[0]) >= 0; });
  return (a || l[0] || [''])[0];
};
MKT.mailEscreve = function (f) {
  const l = f.lead;
  if (!MKT.mailsDe(f).length) return '<p class="mktf-vazio">Este contato não tem e-mail. Clique em Editar dados para colocar.</p>';
  if (!MKT._mail) { setTimeout(MKT.mailPergunta, 0); return '<div class="mktf-acao"><a class="erp-btn" href="mailto:' + encodeURIComponent(MKT.mailPara(f)).replace(/%40/g, '@') + '">' + MKT.ic('email', 16) + 'Escrever e-mail</a><span>' + UI.esc(MKT.mailPara(f)) + '</span></div>'; }
  const r = MKT.mailRasc(f), t = r.indo ? ' disabled' : '';
  return '<div class="mktf-mailw"><p class="mktf-vazio">De <b>' + UI.esc(MKT._mailConta) + '</b> para ' + (MKT.mailsDe(f).length > 1 ? '<select id="mktf-mail-p" aria-label="Para quem" style="width:auto;max-width:100%" onchange="MKT.mailGuarda()"' + t + '>' + MKT.mailsDe(f).map(function (x) {
      return '<option value="' + UI.esc(x[0]) + '"' + (x[0] === MKT.mailPara(f) ? ' selected' : '') + '>' + UI.esc((x[1] ? x[1] + ', ' : '') + x[0]) + '</option>'; }).join('') + '</select>' : '<b>' + UI.esc(MKT.mailPara(f)) + '</b>') + '</p>' +
    '<div id="mktf-ia-email">' + MKT.iaHtml(f, 'email') + '</div>' +
    '<input id="mktf-mail-a" aria-label="Assunto" placeholder="Assunto" maxlength="300" value="' + UI.esc(r.a) + '" oninput="MKT.mailGuarda()"' + t + '>' +
    '<textarea id="mktf-mail-t" aria-label="Mensagem do e-mail" rows="9" oninput="MKT.mailGuarda()"' + t + '>\n' + UI.esc(r.t) + '</textarea>' +
    (f.docs.length ? '<details class="mktf-anx"' + (r.d.length ? ' open' : '') + '><summary>Anexar documentos desta ficha</summary>' + f.docs.map(function (d) {
      return '<label><input type="checkbox" class="mktf-mail-d" value="' + d.id + '"' + (r.d.indexOf(d.id) >= 0 ? ' checked' : '') + ' onchange="MKT.mailGuarda()"' + t + '> ' + UI.esc(d.nome) + '</label>'; }).join('') + '</details>' : '') +
    '<div class="mktf-linha"><button type="button" id="mktf-mail-ok" onclick="MKT.mailEnvia()"' + t + '>' + MKT.ic('email', 16) + ' Enviar e-mail</button><span id="mktf-mail-st" class="mktf-vazio" role="status">' + UI.esc(r.diz || '') + '</span></div></div>';
};
MKT.mailGuarda = function () {
  const g = function (i) { return document.getElementById(i); }; if (!MKT._f || !g('mktf-mail-t')) return;
  const r = MKT.mailRasc(MKT._f); if (g('mktf-mail-p')) r.p = g('mktf-mail-p').value; r.a = g('mktf-mail-a').value; r.t = g('mktf-mail-t').value; r.diz = '';
  r.d = Array.from(document.querySelectorAll('.mktf-mail-d:checked')).map(function (c) { return c.value; });
};
MKT.mailEnvia = async function () {
  const f = MKT._f; if (!f) return; MKT.mailGuarda();
  const r = MKT.mailRasc(f); if (r.indo) return;
  const diz = function (m) { r.diz = m; if (MKT._f && MKT._f.id === f.id) MKT.mailTela(); };
  const corpo = MKT.mailCorpo(r);
  if (!r.a.trim()) { diz('Escreva o assunto.'); return; }
  if (!corpo) { diz('Escreva a mensagem.'); return; }
  r.indo = true; diz('Enviando…');
  const x = await MKT.mailChama({ acao: 'enviar', lead_id: f.id, chave: crypto.randomUUID(), assunto: r.a.trim(), texto: r.t.trim(), doc_ids: r.d, para: MKT.mailPara(f) });
  r.indo = false;
  if (x.error) { diz(x.error); await MKT.mailTraz(f); return; }
  MKT.iaLimpa(f, 'email'); delete MKT._rasc[f.id]; MKT.mailRasc(f).diz = 'E-mail enviado.';
  if (MKT._f && MKT._f.id === f.id) await MKT.recarrega(); else await MKT.carregaLista();
};
/* recarrega só os e-mails do cliente aberto */
MKT.mailTraz = async function (f) {
  const r = await DATA.sb().from('site_lead_eventos').select('*').in('lead_id', f.entradas.map(function (l) { return l.id; })).eq('tipo', 'email').order('quando', { ascending: false }).limit(60);
  if (r.error || MKT._f !== f) return;
  r.data.forEach(function (e) { const i = f.eventos.findIndex(function (x) { return x.id === e.id; }); if (i >= 0) f.eventos[i] = e; else f.eventos.push(e); });
  MKT.semRepetido(f.eventos);
  f.eventos.sort(function (a, b) { return new Date(b.quando) - new Date(a.quando); }); MKT.redesenhaHist();
};
/* traz a caixa do Sales; quem redesenha a tela é a atualização automática da Central */
MKT.mailBusca = async function () {
  if (MKT._mailIndo) return; MKT._mailIndo = true;
  let dias = 3; const hoje = MKT.hojeIso();
  try { if (localStorage.getItem('erp_mkt_mail') !== hoje) dias = 15; } catch (e) { /* sem memória: tudo bem */ }
  const r = await MKT.mailChama({ acao: 'buscar', dias: dias }); MKT._mailIndo = false; MKT._mailErro = r.error || '';
  if (!r.error && !r.falta) { try { localStorage.setItem('erp_mkt_mail', hoje); } catch (e) { /* tudo bem */ } }
  if (r.novos && MKT._f) MKT.mailTraz(MKT._f);
};
setInterval(function () { if (!document.hidden && document.getElementById('mk')) { if (MKT._mail) MKT.mailBusca(); else if (MKT._mail === null) MKT.mailPergunta(); } }, 60000);
MKT.mailsHtml = function (f) {
  const m = f.eventos.filter(function (e) { return e.tipo === 'email'; }).sort(function (a, b) { return new Date(b.quando) - new Date(a.quando); });
  return m.length ? m.map(MKT.eventoHtml).join('') : '<p class="mktf-vazio">Nenhum e-mail ainda.</p>';
};

/* ---------- desenho ---------- */
MKT.fichaHtml = function (f) {
  const l = f.lead, c = f.cli, n = MKT.nomes(c), tel = MKT.fone(l.telefone), o = MKT.origemDe(f.entradas[f.entradas.length - 1]);
  const campo = function (k, rot, tipo) {
    return '<label>' + rot + '<input type="' + (tipo || 'text') + '" value="' + UI.esc(l[k] || '') + '" onchange="MKT.fichaSalva({' + k + ':this.value.trim()||null})"></label>';
  };
  const trava = f.falta456 ? ' disabled' : '', p = MKT.PROJ[c.proj];
  const sel = '<select class="cx" onchange="MKT.fichaSalva({categoria:this.value})">' + Object.keys(MKT.CAT).map(function (k) {
    return '<option value="' + k + '"' + (k === c.cat ? ' selected' : '') + '>' + MKT.CAT[k][0] + '</option>';
  }).join('') + '</select>';
  if (MKT._abaDe !== f.id) { /* outro cliente: começa pelo canal que ele tem, com os dados fechados */
    MKT._abaDe = f.id; MKT._edita = false; MKT._tipo = 'nota';
    MKT._aba = tel || l.wa_id || !l.email ? 'whatsapp' : 'email';
  }
  const dado = function (rot, v) { return v ? '<div><small>' + rot + '</small><span>' + UI.esc(v) + '</span></div>' : ''; };
  const dele = c.falas.find(function (e) { return e.direcao === 'entrou' && e.resumo; }), ia = (f.entradas.find(function (x) { return x.mensagem; }) || {});
  const fala = dele ? dele.resumo : (ia.mensagem_ia || {}).resumo || ia.mensagem || '', curta = fala.length > 320 ? fala.slice(0, 320).replace(/\s+\S*$/, '') + '…' : fala;

  /* 02/01/2027, Matt: uma coluna só, tudo em leitura, "bonita, limpa"; o que não se usa toda hora fica fechado */
  return '<div class="erp-panel mktf-resumo"><div class="mktf-cab">' + MKT.icone(c.cat, 46) + '<div><h2>' + UI.esc(n.pessoa || n.empresa || 'Contato') + '</h2><p>' +
      UI.esc([n.pessoa ? n.empresa : '', MKT.CAT[c.cat][0]].filter(Boolean).join(' · ')) + '</p></div>' +
      '<button type="button" class="erp-btn-secondary" id="mktf-bed" aria-expanded="' + !!MKT._edita + '" aria-controls="mktf-ed" onclick="MKT.edita()">' + (MKT._edita ? 'Fechar dados' : 'Editar dados') + '</button>' +
      '<button type="button" class="erp-btn-secondary" onclick="MKT.fecha()">Limpar tela</button></div>' +
    '<div class="mktf-dados">' + dado('Telefone', MKT.foneBonito(l.telefone)) + dado('E-mail', l.email) + dado('Cidade', l.cidade) +
      dado('Veio de', o[0] + (f.entradas.length > 1 ? ' (' + f.entradas.length + ' envios)' : '')) + dado('Cliente desde', MKT.dataCurta(f.entradas[f.entradas.length - 1].created_at)) + '</div>' +
    (curta ? '<div class="mktf-fala"><small>Última mensagem dele</small>' + UI.esc(curta) + '</div>' : '') +
    '<div class="mktf-topo"><select aria-label="Atendimento" style="font-weight:600;color:' + MKT.corStatus(l.status) + '" onchange="MKT.fichaSalva({status:this.value})">' + MKT.opStatus(l.status) + '</select>' +
      (!MKT.adm() ? '' : '<select aria-label="Vendedor" title="Vendedor responsável por este cliente"' + trava + ' onchange="MKT.fichaSalva({responsavel:this.value||null})">' + MKT.opVend(c.vend) + '</select>') +
      '<span title="Vem do projeto ligado">' + MKT.pill('Projeto: ' + p[0], p[1]) + '</span>' +
      '<button class="erp-btn-secondary" onclick="MKT.abreCentral()">' + MKT.ic('projetos', 16) + 'Projetos na Central</button></div>' +
    '<div id="mktf-ed" class="mktf mktf-ed"' + (MKT._edita ? '' : ' hidden') + '><label>Tipo' + sel + '</label>' + campo('nome', 'Pessoa') + campo('empresa', 'Empresa') + campo('email', 'E-mail', 'email') + campo('telefone', 'Telefone', 'tel') +
      (f.falta456 ? '' : campo('cidade', 'Cidade / estado')) + campo('notas', 'Anotação fixa') + campo('proximo_passo', 'Lembrete: o que fazer') + campo('proximo_em', 'Lembrete: quando', 'date') + MKT.juntarHtml(f) +
      '<div class="mktf-linha">' + (MKT.fora(c) ? '<button class="erp-btn-secondary" onclick="MKT.fichaSalva({status:\'novo\'})">Voltar pra lista</button>'
        : '<button class="erp-btn-secondary" onclick="MKT.fichaSalva({status:\'descartado\'})" title="Sai da lista, mas nada é apagado">Descartar contato</button>') + '</div></div></div>' +
    '<datalist id="mktf-gente"><option value="Matt"><option value="Natália"><option value="Ronaldo"></datalist>' + MKT.canaisHtml(f);
};
MKT.edita = function () {
  MKT._edita = !MKT._edita;
  const e = document.getElementById('mktf-ed'), b = document.getElementById('mktf-bed');
  if (e) e.hidden = !MKT._edita; if (b) { b.textContent = MKT._edita ? 'Fechar dados' : 'Editar dados'; b.setAttribute('aria-expanded', String(MKT._edita)); }
};

/* ---------- WHATSAPP NA FICHA (01/01/2027, migration 461, função mensagens) ----------
   Conversa = eventos tipo 'whatsapp'. Enquanto o número não estiver conectado, o
   quadro só mostra o que já existe e o botão WhatsApp abre o aplicativo, como antes. */
MKT._zap = null; /* null = ainda não perguntou; true/false = conectado */
MKT.ENTREGA = { enviando: 'enviando…', enviada: '✓ enviada', entregue: '✓✓ entregue', lida: '✓✓ lida', falhou: 'não enviada' };
MKT.zapChama = async function (corpo) {
  let r; try { r = await DATA.sb().functions.invoke('mensagens', { body: corpo }); } catch (e) { r = { error: e }; }
  if (!r.error) return r.data || {};
  let m = ''; try { m = (await r.error.context.json()).error; } catch (e) { /* sem detalhe */ }
  return { error: m || 'Não consegui falar com o servidor. Confira a internet e tente de novo.' };
};
MKT.zapPergunta = async function () {
  if (MKT._zapPediu) return; MKT._zapPediu = true;
  const r = await MKT.zapChama({ acao: 'estado' });
  MKT._zap = r.conectado === true; MKT._zapAviso = r.aviso || '';
  if (MKT._zapAviso) setTimeout(function () { MKT._zapPediu = false; MKT.zapPergunta(); }, 60000); /* pergunta de novo até ficar ativo */
  if (MKT._zap) { const m = await MKT.zapChama({ acao: 'modelos' }); MKT._modelos = m.modelos || []; }
  if (r.error) setTimeout(function () { MKT._zapPediu = false; }, 300000);
  MKT.zapAtualiza();
};
MKT.zapDe = function (f) { return f.eventos.filter(function (e) { return e.tipo === 'whatsapp'; }).sort(function (a, b) { return new Date(a.quando) - new Date(b.quando); }); };
/* texto livre só até 24 h depois da última mensagem dele (regra do WhatsApp) */
MKT.zapAberta = function (f) { return !!f && f.eventos.some(function (e) { return e.tipo === 'whatsapp' && e.direcao === 'entrou' && e.ref_externa && Date.now() - new Date(e.quando) < 86400000; }); };
MKT.zapLinhas = function (f) {
  const l = MKT.zapDe(f).slice(-60);
  if (!l.length) return '<p class="mktf-vazio">Nenhuma conversa ainda.</p>';
  return l.map(function (e) {
    const m = e.meta || {}, tr = MKT._msgVer !== 'orig' && m.pt, nosso = e.direcao !== 'entrou', docs = f.docs.filter(function (d) { return d.evento_id === e.id; });
    return '<div class="mktf-b' + (nosso ? ' nosso' : '') + (e.entrega === 'falhou' ? ' erro' : '') + '"><div>' + UI.esc(tr ? m.pt : m.original || e.resumo || '') + '</div>' +
      (tr ? '<details class="mktf-or"><summary>Original' + (MKT.IDIOMA[m.idioma] ? ' (' + MKT.IDIOMA[m.idioma] + ')' : '') + '</summary>' + UI.esc(m.original || e.resumo || '') + '</details>' : '') +
      docs.map(function (d) { return '<a href="#" onclick="MKT.abreDoc(\'' + d.id + '\');return false">📎 ' + UI.esc(d.nome) + '</a>'; }).join('') +
      '<small>' + [e.quem ? UI.esc(e.quem) : '', MKT.quandoTxt(e.quando), m.editada ? 'editada' : '', m.apagada ? 'ele apagou' : '', nosso && e.entrega ? MKT.ENTREGA[e.entrega] || '' : ''].filter(Boolean).join(' · ') +
      (e.entrega_erro ? '<br>' + UI.esc(e.entrega_erro) : '') + '</small></div>';
  }).join('');
};
MKT.zapPe = function (f) {
  if (MKT._zap === null) return '';
  if (!MKT._zap) return '<p class="mktf-vazio">O número ainda não está conectado. Por enquanto, use o aplicativo.</p>' +
    (MKT.fone(f.lead.telefone) ? '<div class="mktf-acao"><a class="erp-btn" href="https://wa.me/' + MKT.fone(f.lead.telefone) + '" target="_blank" rel="noopener">Abrir no aplicativo</a></div>' : '');
  if (MKT._zapAviso) return '<p class="mktf-vazio">' + UI.esc(MKT._zapAviso) + '</p>';
  if (!MKT.fone(f.lead.telefone) && !f.lead.wa_id) return '<p class="mktf-vazio">Este contato não tem telefone.</p>';
  const ok = '<button type="button" id="mktf-zap-ok" onclick="MKT.zapEnvia()">Enviar</button><span id="mktf-zap-st" class="mktf-vazio" role="status"></span></div>';
  if (!MKT.zapAberta(f)) { /* começar conversa, ou passou de 24 h: só com modelo aprovado */
    const ms = MKT._modelos;
    if (!ms) return '<p class="mktf-vazio">Carregando os modelos de mensagem…</p>';
    if (!ms.length) return '<p class="mktf-vazio">Para começar a conversa, ou depois de 24 horas da última mensagem dele, o WhatsApp exige um modelo aprovado. Ainda não há nenhum.</p>';
    return '<label>Modelo de mensagem<select class="cx" id="mktf-mod" onchange="MKT.zapModelo()"><option value="">Escolha…</option>' + ms.map(function (m, i) { return '<option value="' + i + '">' + UI.esc(m.nome.replace(/_/g, ' ') + ' (' + (MKT.IDIOMA[String(m.idioma).slice(0, 2)] || m.idioma) + ')') + '</option>'; }).join('') + '</select></label><div id="mktf-mod-c"></div><div class="mktf-linha">' + ok;
  }
  return '<textarea id="mktf-zap" data-lead="' + f.id + '" rows="2" maxlength="4000" aria-label="Mensagem de WhatsApp" placeholder="Responder no WhatsApp" onkeydown="if(event.key===\'Enter\'&&(event.ctrlKey||event.metaKey))MKT.zapEnvia()"></textarea>' +
    '<div class="mktf-linha">' + (f.docs.length ? '<select id="mktf-zap-doc" aria-label="Anexar arquivo desta ficha" style="max-width:220px"><option value="">Sem anexo</option>' + f.docs.map(function (d) { return '<option value="' + d.id + '">' + UI.esc(d.nome) + '</option>'; }).join('') + '</select>' : '') + ok;
};
/* mostra o texto do modelo e um campo para cada {{1}}, {{2}}… (o 1º já vem com o primeiro nome) */
MKT.zapModelo = function () {
  const m = MKT._modelos[document.getElementById('mktf-mod').value], c = document.getElementById('mktf-mod-c');
  const nome = m ? String(MKT.nomes(MKT._f.cli).pessoa || '').split(' ')[0] : '';
  c.innerHTML = !m ? '' : '<div class="mktf-b nosso" style="max-width:none;margin-bottom:8px"><div>' + UI.esc(m.texto) + '</div></div>' + Array.from({ length: m.n }, function (_, i) {
    return '<label>{{' + (i + 1) + '}}<input class="mktf-var" value="' + (i ? '' : UI.esc(nome)) + '"></label>';
  }).join('');
};
MKT.zapHtml = function (f) {
  setTimeout(function () { MKT.zapPergunta(); MKT.zapFim(); }, 0);
  return MKT.lngHtml() + '<div id="mktf-conv" class="mktf-conv">' + MKT.zapLinhas(f) + '</div>' + (MKT.zapAberta(f) ? '<div id="mktf-ia-whatsapp">' + MKT.iaHtml(f, 'whatsapp') + '</div>' : '') + '<div id="mktf-zpe">' + MKT.zapPe(f) + '</div>';
};
MKT.zapFim = function () { const c = document.getElementById('mktf-conv'); if (c) c.scrollTop = c.scrollHeight; };
/* redesenha só a conversa; o texto que está sendo escrito nunca some */
MKT.zapAtualiza = function () {
  const c = document.getElementById('mktf-conv'), p = document.getElementById('mktf-zpe'), f = MKT._f; if (!c || !f) return;
  const fim = c.scrollHeight - c.scrollTop - c.clientHeight < 60, h = MKT.zapLinhas(f);
  if (c._h !== h) { c.innerHTML = h; c._h = h; if (fim) MKT.zapFim(); }
  const t = document.getElementById('mktf-zap'), novo = MKT.zapPe(f);
  const md = document.getElementById('mktf-mod'), dc = document.getElementById('mktf-zap-doc');
  if (!(t && (t.value.trim() || document.activeElement === t)) && !(md && md.value) && !(dc && dc.value) && p && p._h !== novo) { p.innerHTML = novo; p._h = novo; }
};
MKT.zapEnvia = async function () {
  const g = function (i) { return document.getElementById(i); }, f = MKT._f, t = g('mktf-zap'), b = g('mktf-zap-ok'), md = g('mktf-mod'), dc = g('mktf-zap-doc');
  const diz = function (m) { const s = g('mktf-zap-st'); if (s) s.textContent = m; };
  if (!b || b.disabled) return;
  const corpo = { acao: 'enviar', lead_id: f.id, chave: crypto.randomUUID() };
  if (md) {
    const m = MKT._modelos[md.value]; if (!m) { diz('Escolha o modelo.'); return; }
    const v = Array.from(document.querySelectorAll('.mktf-var')).map(function (x) { return x.value.trim(); });
    if (v.some(function (x) { return !x; })) { diz('Preencha todos os campos.'); return; }
    corpo.modelo = { nome: m.nome, idioma: m.idioma, valores: v };
  } else {
    corpo.texto = t.value.trim(); if (dc && dc.value) corpo.doc_id = dc.value;
    if (!corpo.texto && !corpo.doc_id) return;
  }
  b.disabled = true; if (t) t.disabled = true; diz('Enviando…');
  const r = await MKT.zapChama(corpo);
  b.disabled = false; if (t) t.disabled = false;
  if (!r.error) { MKT.iaLimpa(f, 'whatsapp'); if (t) t.value = ''; if (dc) dc.value = ''; if (md) { md.value = ''; MKT.zapModelo(); } }
  if (MKT._f === f) { await MKT.zapBusca(f); diz(r.error || ''); }
  if (!r.error) { MKT.zapFim(); const n = g('mktf-zap'); if (n && MKT._f === f) n.focus(); }
};
/* a cada 5 s, só a conversa do cliente aberto (o resto da tela segue nos 15 s de sempre) */
MKT.zapBusca = async function (f) {
  const ids = f.entradas.map(function (l) { return l.id; }), sb = DATA.sb();
  const r = await sb.from('site_lead_eventos').select('*').in('lead_id', ids).eq('tipo', 'whatsapp').order('quando', { ascending: false }).limit(60);
  if (r.error || MKT._f !== f) return;
  const ach = {}; r.data.forEach(function (e) { ach[e.id] = e; });
  const novas = r.data.filter(function (e) { return !f.eventos.some(function (x) { return x.id === e.id; }); });
  f.eventos.forEach(function (e, i) { if (ach[e.id]) f.eventos[i] = ach[e.id]; });
  novas.forEach(function (e) { f.eventos.push(e); });
  f.eventos.sort(function (a, b) { return new Date(b.quando) - new Date(a.quando); });
  /* o arquivo chega uns segundos depois da mensagem */
  const d = await sb.from('site_lead_docs').select('*').in('lead_id', ids).not('evento_id', 'is', null);
  if (MKT._f !== f) return;
  (d.data || []).forEach(function (x) { if (!f.docs.some(function (y) { return y.id === x.id; })) { f.docs.unshift(x); if (MKT._docs.indexOf(x) < 0 && f.docs !== MKT._docs) MKT._docs.unshift(x); } });
  MKT.zapAtualiza();
  if (novas.length) { MKT.redesenhaHist(); MKT.traduzFalta(f).then(MKT.zapAtualiza); }
};
setInterval(function () {
  if (MKT._zap && MKT._f && !document.hidden && document.getElementById('mktf-conv') && !MKT._zapIndo) {
    MKT._zapIndo = true; MKT.zapBusca(MKT._f).catch(function () { /* sem internet: tenta no próximo */ }).then(function () { MKT._zapIndo = false; });
  }
}, 5000);

/* ---------- mesma pessoa com outro e-mail/telefone: junta na mão ---------- */
MKT.juntarHtml = function (f) {
  if (MKT._falta457 || !MKT.adm()) return ''; /* juntar e separar: só administrador */
  const outros = MKT._cli.filter(function (c) { return c.id !== f.id && c.lead.status !== 'spam'; }).map(function (c) {
    const n = MKT.nomes(c); return { id: c.id, t: [n.pessoa, n.empresa].filter(Boolean).join(' · ') || 'Sem nome' };
  }).sort(function (a, b) { return a.t.localeCompare(b.t); });
  return '<label>É a mesma pessoa de outra ficha?<select class="cx" onchange="MKT.junta(this)"><option value="">Juntar com…</option>' +
    outros.map(function (o) { return '<option value="' + o.id + '">' + UI.esc(o.t) + '</option>'; }).join('') + '</select></label>';
};
MKT.junta = async function (sel) {
  const alvo = sel.value, eu = MKT._f; if (!alvo) return;
  if (!confirm('Juntar esta ficha com "' + sel.options[sel.selectedIndex].text + '"? O histórico das duas fica junto.')) { sel.value = ''; return; }
  const ids = eu.entradas.map(function (l) { return l.id; });
  const { error } = await DATA.sb().from('site_leads').update({ principal_id: alvo, nao_juntar: false }).in('id', ids);
  if (error) { MKT.falhou('Não juntou', error); return; }
  /* a ficha que fica sem vendedor herda o desta */
  const fica = MKT._cli.find(function (c) { return c.id === alvo; });
  if (eu.cli.vend && fica && !fica.vend) { const h = await DATA.sb().from('site_leads').update({ responsavel: eu.cli.vend }).eq('id', alvo); if (h.error) MKT.falhou('Juntou, mas não passou o vendedor', h.error); }
  await MKT.carregaLista(); MKT._f = await MKT.carregaFicha(alvo); MKT.vaiPra(alvo); MKT.redesenha();
};
MKT.separa = async function (id) {
  if (!confirm('Separar este envio em uma ficha própria?')) return;
  const { error } = await DATA.sb().from('site_leads').update({ principal_id: null, nao_juntar: true }).eq('id', id);
  if (error) { MKT.falhou('Não separou', error); return; }
  await MKT.recarrega();
};

MKT.PERGUNTA = { ligacao: 'Como foi a ligação? O que ficou combinado?', nota: 'Escreva uma anotação. Só a equipe vê.', reuniao: 'Como foi a reunião? O que ficou combinado?', sms: 'O que foi conversado por SMS?' };
MKT.registroHtml = function (f) {
  const d = f.falta456 ? ' disabled' : '';
  const lig = MKT._tipo === 'ligacao';
  return '<div class="mktf-tipos" id="mktf-tps"' + (lig ? ' style="display:none"' : '') + '>' + MKT.TIPOS.filter(function (t) { return ['nota', 'reuniao', 'sms'].indexOf(t[0]) >= 0; }).map(function (t) {
      return '<button type="button" data-t="' + t[0] + '" class="' + (t[0] === MKT._tipo ? 'on' : '') + '" onclick="MKT.tipo(\'' + t[0] + '\')">' + t[1] + '</button>';
    }).join('') + '</div>' +
    '<textarea id="mktf-txt" data-lead="' + f.id + '" rows="3" aria-label="Anotação" placeholder="' + (MKT.PERGUNTA[MKT._tipo] || MKT.PERGUNTA.nota) + '"' + d + '></textarea>' +
    '<div class="mktf-linha"><select id="mktf-dir" aria-label="Direção"' + (MKT._tipo === 'nota' ? ' style="display:none"' : '') + '><option value="saiu">Nós falamos com ele</option><option value="entrou">Ele falou com a gente</option></select>' +
    '<input id="mktf-quem" list="mktf-gente" aria-label="Quem" placeholder="Quem" value="' + UI.esc(MKT.quemSou()) + '" style="width:130px">' +
    '<input id="mktf-quando" type="datetime-local" aria-label="Quando" title="Vazio = agora">' +
    '<button type="button" id="mktf-ok" onclick="MKT.registra()"' + d + '>Salvar</button></div>';
};
MKT.quemSou = function () { const eu = DATA.vendedor || 'Matt'; try { return localStorage.getItem('erp_mkt_quem') || eu; } catch (e) { return eu; } };

MKT.HIST = [['tudo', 'Tudo'], ['whatsapp', 'WhatsApp'], ['email', 'E-mail'], ['ligacao', 'Ligação'], ['sms', 'SMS'], ['reuniao', 'Reunião'], ['site', 'Site'], ['nota', 'Notas']];
MKT.histDe = function (e) { return ['email', 'ligacao', 'whatsapp', 'sms', 'reuniao', 'nota'].indexOf(e.tipo) >= 0 ? e.tipo : 'outro'; };
/* linha do tempo (02/01/2027, Matt: "o símbolo do WhatsApp… numa linha de tempo"): bolinha com o símbolo do canal */
MKT.histIc = function (k) {
  const c = (MKT.CANAL[k] || [])[1] || { nota: '#6a4a8a', documento: '#1f7a7a' }[k] || '#6f6a62', i = k === 'documento' ? 'docs' : MKT.IC[k] ? k : 'hist';
  return '<div class="ic" style="color:' + c + ';background:color-mix(in srgb,' + c + ' 12%,#fff)">' + MKT.ic(i, 17) + '</div>';
};
MKT.diaTxt = function (q) {
  const d = new Date(q), h = new Date(), o = new Date(); o.setDate(o.getDate() - 1);
  return d.toDateString() === h.toDateString() ? 'Hoje' : d.toDateString() === o.toDateString() ? 'Ontem' : d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
};
MKT.vaiHist = function (k) { MKT._hist = k; const h = document.getElementById('mktf-hist'); if (h) h.innerHTML = MKT.historicoHtml(MKT._f); };
/* ORIGINAL | TRADUZIDA | PRÉVIA (01/01/2027). Evento: meta.original, meta.pt, meta.idioma; a prévia é o resumo.
   Formulário do site: mensagem + mensagem_ia (migration 460). Quem traduz é a função traduz-mensagem,
   chamada sozinha ao abrir a ficha, uma vez por mensagem: fica gravado. */
MKT.VER = [['previa', 'Prévia'], ['pt', 'Traduzida'], ['orig', 'Original']];
MKT.IDIOMA = { en: 'inglês', es: 'espanhol', pt: 'português', fr: 'francês', it: 'italiano', de: 'alemão', zh: 'chinês', ru: 'russo' };
/* _msgVer e não _ver: _ver é a aba Contatos/Documentos, e as duas se atropelavam (corrigido em 02/01/2027) */
MKT._msgVer = (function () { try { const v = localStorage.getItem('erp_mkt_ver'); return ['previa', 'pt', 'orig'].indexOf(v) >= 0 ? v : 'pt'; } catch (e) { return 'pt'; } })();
MKT._verUma = {}; MKT._trad = {};
MKT.redesenhaHist = function () { const g = function (i) { return document.getElementById(i); }, h = g('mktf-hist'), m = g('mktf-mails'); if (h && MKT._f) h.innerHTML = MKT.historicoHtml(MKT._f); if (m && MKT._f) m.innerHTML = MKT.mailsHtml(MKT._f); };
MKT.mostraMsg = function (v) { MKT._msgVer = v; MKT._verUma = {}; try { localStorage.setItem('erp_mkt_ver', v); } catch (e) { /* sem memória: tudo bem */ } MKT.redesenhaHist(); MKT.zapAtualiza(); document.querySelectorAll('.mktf-lng button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === v)); }); };
MKT.mostraUma = function (id, v) { MKT._verUma[id] = v; MKT.redesenhaHist(); };
MKT.msgDe = function (e) {
  const m = e.meta || {}, doScript = e.tipo === 'email' && e.ref_externa && e.resumo && !/^\(Resumo\)/.test(e.resumo);
  const orig = m.original || (doScript ? e.resumo : '');
  return { id: e.id, orig: orig, pt: m.pt || '', idioma: m.idioma || '', previa: e.resumo && e.resumo !== orig ? e.resumo : '' };
};
MKT.msgDoLead = function (l) { const a = l.mensagem_ia || {}; return { id: l.id, orig: l.mensagem || '', pt: a.pt || '', idioma: a.idioma || '', previa: a.resumo || '' }; };
MKT.msgHtml = function (g) {
  const corta = function (t) { const longo = t.length > 260 || t.split('\n').length > 5; return longo ? t.slice(0, 260).split('\n').slice(0, 5).join('\n').trim() + '…' : t; };
  const ehPt = g.idioma === 'pt', v = MKT._verUma[g.id] || MKT._msgVer, ver = MKT.VER.filter(function (x) { return !(ehPt && x[0] === 'pt'); });
  const qual = ehPt && v === 'pt' ? 'orig' : v;
  let t, aviso = '';
  if (qual === 'orig') t = g.orig;
  else if (qual === 'previa') t = g.previa || corta(g.pt || g.orig);
  else if (g.pt) t = g.pt;
  else { t = g.orig; aviso = MKT._trad[g.id] === 'indo' ? 'Traduzindo…' : 'Ainda sem tradução: esta é a original.'; }
  return '<div class="mktf-ver">' + ver.map(function (x) {
      return '<button type="button" class="' + (x[0] === qual ? 'on' : '') + '" aria-pressed="' + (x[0] === qual) + '" onclick="MKT.mostraUma(\'' + g.id + '\',\'' + x[0] + '\')">' + x[1] + (x[0] === 'orig' && MKT.IDIOMA[g.idioma] ? ' (' + MKT.IDIOMA[g.idioma] + ')' : '') + '</button>';
    }).join('') + (aviso ? '<span>' + aviso + '</span>' : '') + '</div><div class="t">' + UI.esc(t) + '</div>';
};
/* traduz o que esta ficha ainda não tem; falhou = fica a original e tenta de novo na próxima abertura */
MKT.traduzFalta = async function (f) {
  if (!f || MKT._semTradutor) return;
  const ev = f.eventos.filter(function (e) { const g = MKT.msgDe(e); return g.orig && !g.idioma && !MKT._trad[e.id]; }).slice(0, 12);
  const ld = f.entradas.filter(function (l) { return l.mensagem && 'mensagem_ia' in l && !l.mensagem_ia && !MKT._trad[l.id]; }).slice(0, 12);
  if (!ev.length && !ld.length) return;
  ev.concat(ld).forEach(function (x) { MKT._trad[x.id] = 'indo'; });
  MKT.redesenhaHist();
  const pega = function (l) { return l.map(function (x) { return x.id; }); };
  let r; try { r = await DATA.sb().functions.invoke('traduz-mensagem', { body: { eventos: pega(ev), leads: pega(ld) } }); } catch (e) { r = { error: e }; }
  ev.concat(ld).forEach(function (x) { MKT._trad[x.id] = 'foi'; });
  if (r.error || !r.data) { if (r.error && [undefined, 404].indexOf((r.error.context || {}).status) >= 0) MKT._semTradutor = true; MKT.redesenhaHist(); return; }
  (r.data.eventos || []).forEach(function (n) { const e = ev.find(function (x) { return x.id === n.id; }); if (e) { e.meta = n.meta || e.meta; e.resumo = n.resumo; } });
  (r.data.leads || []).forEach(function (n) { const l = ld.find(function (x) { return x.id === n.id; }); if (l) l.mensagem_ia = n.mensagem_ia; });
  MKT.redesenhaHist();
};
MKT.historicoHtml = function (f) {
  if (!f._pediuTrad) { f._pediuTrad = true; setTimeout(function () { MKT.traduzFalta(f); }, 50); }
  const it = f.eventos.map(function (e) { return { q: e.quando, k: MKT.histDe(e), h: MKT.eventoHtml(e) }; });
  f.entradas.forEach(function (l) {
    const o = MKT.origemDe(l);
    if (l.notas) it.push({ q: l.created_at, k: 'nota', h: '<div class="mktf-ev">' + MKT.histIc('nota') + '<div><div class="c"><b>Anotação</b></div><div class="t">' + UI.esc(l.notas) + '</div></div></div>' });
    const kc = /formul/i.test(l.origem || '') ? 'site' : /whats/i.test(l.origem || '') ? 'whatsapp' : /e-?mail/i.test(l.origem || '') ? 'email' : 'outro';
    it.push({ q: l.created_at, k: kc, h: '<div class="mktf-ev">' + MKT.histIc(kc) + '<div><div class="c"><b>Entrou por ' + UI.esc(o[0]) + '</b> · ' + MKT.quandoTxt(l.created_at) +
      (l.principal_id && MKT.adm() ? '<button type="button" class="mktf-x" style="font-size:12px" onclick="MKT.separa(\'' + l.id + '\')">separar</button>' : '') + '</div>' +
      (l.mensagem ? MKT.msgHtml(MKT.msgDoLead(l)) : '') + '</div></div>' });
  });
  it.sort(function (a, b) { return new Date(b.q) - new Date(a.q); });
  const hk = it.some(function (x) { return x.k === MKT._hist; }) ? MKT._hist : 'tudo', vis = hk === 'tudo' ? it : it.filter(function (x) { return x.k === hk; }); let dia = '';
  return '<div class="mktf-tipos">' + MKT.HIST.map(function (h) {
      const n = h[0] === 'tudo' ? it.length : it.filter(function (x) { return x.k === h[0]; }).length;
      return !n && h[0] !== 'tudo' ? '' : '<button type="button" class="' + (h[0] === hk ? 'on' : '') + '" onclick="MKT.vaiHist(\'' + h[0] + '\')">' + h[1] + ' ' + n + '</button>';
    }).join('') + '<span class="mktf-mostra">Mostrar:' + MKT.VER.map(function (v) {
      return '<button type="button" class="' + (v[0] === MKT._msgVer ? 'on' : '') + '" aria-pressed="' + (v[0] === MKT._msgVer) + '" onclick="MKT.mostraMsg(\'' + v[0] + '\')">' + v[1] + '</button>';
    }).join('') + '</span></div>' + (vis.length ? '<div class="mktf-tempo">' + vis.map(function (x) { const d = MKT.diaTxt(x.q), s = d !== dia ? '<div class="dia">' + d + '</div>' : ''; dia = d; return s + x.h; }).join('') + '</div>' : '<p class="mktf-vazio">Nada aqui ainda.</p>');
};
MKT.eventoHtml = function (e) {
  const n = MKT.TIPO_NOME[e.tipo] || [e.tipo, '•'], m = e.meta || {};
  const dir = e.tipo === 'email' && e.direcao ? (e.direcao === 'saiu' ? ' enviado' : ' recebido') : e.direcao === 'saiu' ? ' · nós' : e.direcao === 'entrou' ? ' · dele' : '';
  const txt = e.tipo === 'status' ? MKT.nomeStatus(m.de) + ' → ' + MKT.nomeStatus(m.para) : (e.resumo || '');
  const longo = txt.length > 420 || txt.split('\n').length > 7;
  const curto = longo ? txt.slice(0, 260).split('\n').slice(0, 5).join('\n') : txt;
  const apaga = MKT.adm() && ['status', 'documento'].indexOf(e.tipo) < 0 && !e.ref_externa
    ? '<button type="button" class="mktf-x" title="Apagar este registro" aria-label="Apagar este registro" onclick="MKT.apagaEvento(\'' + e.id + '\')">✕</button>' : '';
  const an = Array.isArray(m.anexos) ? m.anexos : [], g = MKT.msgDe(e);
  const semOrig = !g.orig && e.tipo === 'email' && MKT._msgVer !== 'previa' ? '<div class="mktf-ver"><span>Desta só temos a prévia: o texto original não foi guardado.</span></div>' : '';
  return '<div class="mktf-ev' + (e.tipo === 'status' ? ' leve' : '') + '">' + MKT.histIc(e.tipo) + '<div><div class="c"><b>' + n[0] + dir + '</b>' + (e.quem ? ' · ' + UI.esc(e.quem) : '') + ' · ' + MKT.quandoTxt(e.quando) + apaga + '</div>' +
    (m.assunto ? '<div class="a">' + UI.esc(m.assunto) + '</div>' : '') +
    (g.orig ? MKT.msgHtml(g) : semOrig + (txt ? '<div class="t">' + UI.esc(curto) + (longo ? '…' : '') + '</div>' : '') +
    (longo ? '<details><summary>Ler inteiro</summary><div class="t">' + UI.esc(txt) + '</div></details>' : '')) +
    (an.length ? '<div class="an">📎 ' + UI.esc(an.join(', ')) + '</div>' : '') +
    (e.tipo === 'email' && e.entrega === 'falhou' ? '<div class="an" style="color:var(--danger)">Não enviado: ' + UI.esc(e.entrega_erro || '') + '</div>' : e.tipo === 'email' && e.entrega === 'enviando' ? '<div class="an">enviando…</div>' : '') + '</div></div>';
};

MKT.docsHtml = function (f) {
  return '<div id="mktf-docs">' + (f.docs.length ? f.docs.map(function (d) {
      return '<div class="mktf-item"><div><a href="#" onclick="MKT.abreDoc(\'' + d.id + '\');return false">' + UI.esc(d.nome) + '</a><br><small>' + MKT.dataCurta(d.created_at) + ' · ' + MKT.docDe(d) +
        (d.size_bytes ? ' · ' + (d.size_bytes > 1048576 ? (d.size_bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(d.size_bytes / 1024)) + ' KB') : '') + '</small></div>' +
        (MKT.adm() ? '<button type="button" class="mktf-x" title="Apagar arquivo" onclick="MKT.apagaDoc(\'' + d.id + '\')">✕</button>' : '') + '</div>';
    }).join('') : '<p class="mktf-vazio">Nenhum arquivo ainda.</p>') + '</div>' +
    (f.falta456 ? '' : '<div class="mktf-linha"><select id="mktf-deq" aria-label="De quem é"><option value="cliente">O cliente mandou</option><option value="nosso">Nós fizemos (foto, medida)</option></select><input type="file" id="mktf-file" multiple aria-label="Escolher arquivos" onchange="MKT.enviaDocs(this)"><span id="mktf-file-st" class="mktf-vazio"></span></div>');
};

MKT.projetosHtml = function (f) {
  return (f.projetos.length ? f.projetos.map(function (p) {
      return '<div class="mktf-item"><div><b>' + UI.esc(p.name || 'Projeto') + '</b>' + (p.project_number ? ' <small>nº ' + p.project_number + '</small>' : '') + '<br><small>' +
        UI.esc([p.client_folder, MKT.PROJ[MKT.statusProjeto([p])][0].toLowerCase(), 'atualizado ' + MKT.dataCurta(p.updated_at)].filter(Boolean).join(' · ')) + '</small></div>' +
        '<button type="button" class="erp-btn-secondary" style="margin-left:auto;flex:none" onclick="MKT.abreProjeto(\'' + p.id + '\',this)">Abrir</button>' +
        (MKT.adm() ? '<button type="button" class="mktf-x" title="Desligar do lead (o projeto continua no portal)" onclick="MKT.desligaProjeto(\'' + p.id + '\')">✕</button>' : '') + '</div>';
    }).join('') : '<p class="mktf-vazio">Nenhum projeto ligado.</p>') +
    (f.falta456 ? '' : '<div class="mktf-linha"><input id="mktf-pq" aria-label="Buscar projeto" placeholder="Nome, pasta ou número" style="flex:1;min-width:120px" onkeydown="if(event.key===\'Enter\')MKT.buscaProjeto()"><button type="button" class="erp-btn-secondary" onclick="MKT.buscaProjeto()">Buscar</button></div><div id="mktf-pr"></div>');
};

/* ---------- ações ---------- */
MKT.recarrega = async function () {
  const y = window.scrollY, id = MKT._f && MKT._f.id;
  try { await MKT.carregaLista(); MKT._f = id ? await MKT.carregaFicha(id).catch(function () { return null; }) : null; }
  catch (e) { MKT.falhou('Não atualizou', e); return; }
  MKT.redesenha(); window.scrollTo(0, y);
};
MKT.falhou = function (o, e) {
  alert(o + ': ' + (MKT.semTabela(e) ? 'falta rodar as migrations 456 e 457 no Supabase.' : (e && e.message) || e));
};
MKT.fichaSalva = async function (campos) {
  const { error } = await DATA.sb().from('site_leads').update(campos).eq('id', MKT._f.id).select('id').single();
  if (error) { MKT.falhou('Não salvou', error); return; }
  await MKT.recarrega();
};
MKT.tipo = function (k) {
  MKT._tipo = k;
  document.querySelectorAll('.mktf-tipos button[data-t]').forEach(function (b) { b.classList.toggle('on', b.dataset.t === k); });
  const d = document.getElementById('mktf-dir'); if (d) d.style.display = k === 'nota' ? 'none' : '';
  const c = document.getElementById('mktf-tps'); if (c) c.style.display = k === 'ligacao' ? 'none' : '';
  const t = document.getElementById('mktf-txt'); if (t) t.placeholder = MKT.PERGUNTA[k] || MKT.PERGUNTA.nota;
};
MKT.registra = async function () {
  const v = function (i) { const e = document.getElementById(i); return e ? e.value.trim() : ''; };
  const txt = v('mktf-txt'), quem = v('mktf-quem'), quando = v('mktf-quando');
  if (MKT._tipo === 'nota' && !txt) { alert('Escreva a anotação antes de salvar.'); return; }
  const b = document.getElementById('mktf-ok'); if (b) { if (b.disabled) return; b.disabled = true; }
  const ev = { lead_id: MKT._f.lead.id, tipo: MKT._tipo, direcao: MKT._tipo === 'nota' ? null : v('mktf-dir'), resumo: txt || null, quem: quem || null };
  if (quando) ev.quando = new Date(quando).toISOString();
  const { error } = await DATA.sb().from('site_lead_eventos').insert(ev);
  if (error) { if (b) b.disabled = false; MKT.falhou('Não registrou', error); return; }
  try { localStorage.setItem('erp_mkt_quem', quem); } catch (e) { /* sem memória: tudo bem */ }
  document.getElementById('mktf-txt').value = '';
  await MKT.recarrega();
};
MKT.apagaEvento = async function (id) {
  if (!confirm('Apagar este registro do histórico?')) return;
  const { error } = await DATA.sb().from('site_lead_eventos').delete().eq('id', id);
  if (error) { MKT.falhou('Não apagou', error); return; }
  await MKT.recarrega();
};

MKT.enviaDocs = async function (inp) {
  const fs = Array.from(inp.files || []), st = document.getElementById('mktf-file-st'), lead = MKT._f.lead.id, sb = DATA.sb();
  if (!fs.length) return;
  inp.disabled = true; const erros = [], deq = (document.getElementById('mktf-deq') || {}).value || 'manual';
  for (let i = 0; i < fs.length; i++) {
    const a = fs[i]; if (st) st.textContent = 'Enviando ' + (i + 1) + ' de ' + fs.length + '…';
    if (a.size > 50 * 1048576) { erros.push(a.name + ': passa de 50 MB'); continue; }
    const ext = (a.name.match(/\.([a-z0-9]{1,8})$/i) || [])[1];
    const path = lead + '/' + crypto.randomUUID() + (ext ? '.' + ext.toLowerCase() : '');
    const up = await sb.storage.from(MKT.BUCKET).upload(path, a, { contentType: a.type || 'application/octet-stream', upsert: false });
    if (up.error) { erros.push(a.name + ': ' + up.error.message); continue; }
    const r = await sb.from('site_lead_docs').insert({ lead_id: lead, nome: a.name, storage_path: path, mime: a.type || null, size_bytes: a.size, origem: deq });
    if (r.error) { await sb.storage.from(MKT.BUCKET).remove([path]); erros.push(a.name + ': ' + r.error.message); continue; }
    await sb.from('site_lead_eventos').insert({ lead_id: lead, tipo: 'documento', resumo: a.name, quem: MKT.quemSou() });
  }
  if (erros.length) alert('Não entrou:\n' + erros.join('\n'));
  await MKT.recarrega();
};
MKT.abreDoc = async function (id) {
  const d = MKT._docs.find(function (x) { return x.id === id; }); if (!d) return;
  const w = window.open('', '_blank'); if (w) w.opener = null;
  const { data, error } = await DATA.sb().storage.from(MKT.BUCKET).createSignedUrl(d.storage_path, 3600);
  if (error) { if (w) w.close(); MKT.falhou('Não abriu', error); return; }
  if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
};
MKT.apagaDoc = async function (id) {
  const d = MKT._docs.find(function (x) { return x.id === id; }); if (!d || !confirm('Apagar "' + d.nome + '"? Não dá pra desfazer.')) return;
  const { error } = await DATA.sb().from('site_lead_docs').delete().eq('id', id);
  if (error) { MKT.falhou('Não apagou', error); return; }
  await DATA.sb().storage.from(MKT.BUCKET).remove([d.storage_path]);
  await MKT.recarrega();
};

MKT.buscaProjeto = async function () {
  const box = document.getElementById('mktf-pr'), q = document.getElementById('mktf-pq').value.trim(); if (!q) return;
  box.innerHTML = '<p class="mktf-vazio">Buscando…</p>';
  const limpo = q.replace(/[%,()"\\*]/g, ' ').trim();
  let s = DATA.sb().from('user_projects').select('id, project_number, name, client_folder').is('archived_at', null).order('updated_at', { ascending: false }).limit(30);
  s = /^\d+$/.test(q) ? s.eq('project_number', Number(q)) : s.or('name.ilike."%' + limpo + '%",client_folder.ilike."%' + limpo + '%"');
  const { data, error } = await s;
  if (error) { box.innerHTML = '<p class="mktf-vazio">' + UI.esc(error.message) + '</p>'; return; }
  const ja = MKT._f.projetos.map(function (p) { return p.id; });
  MKT._achados = (data || []).filter(function (p) { return ja.indexOf(p.id) < 0; });
  box.innerHTML = MKT._achados.length ? '<div class="mktf-linha"><button type="button" onclick="MKT.ligaProjetos(null)">Ligar todos (' + MKT._achados.length + ')</button></div>' + MKT._achados.map(function (p) {
    return '<div class="mktf-item"><div>' + UI.esc(p.name || 'Projeto') + ' <small>' + UI.esc([p.client_folder, p.project_number ? 'nº ' + p.project_number : ''].filter(Boolean).join(' · ')) + '</small></div><button type="button" class="erp-btn-secondary" onclick="MKT.ligaProjetos(\'' + p.id + '\')">Ligar</button></div>';
  }).join('') : '<p class="mktf-vazio">Nada encontrado.</p>';
};
MKT.ligaProjetos = async function (id) {
  const ids = id ? [id] : (MKT._achados || []).map(function (p) { return p.id; });
  const { error } = await DATA.sb().from('site_lead_projetos').upsert(ids.map(function (p) { return { lead_id: MKT._f.lead.id, project_id: p }; }), { onConflict: 'lead_id,project_id', ignoreDuplicates: true });
  if (error) { MKT.falhou('Não ligou', error); return; }
  await MKT.recarrega();
};
MKT.desligaProjeto = async function (id) {
  const { error } = await DATA.sb().from('site_lead_projetos').delete().eq('lead_id', MKT._f.lead.id).eq('project_id', id);
  if (error) { MKT.falhou('Não desligou', error); return; }
  await MKT.recarrega();
};
/* Central de Pedidos já filtrada: o texto vai pelo navegador (mesma origem), não pelo endereço. portal-44 cxBuscaDoErp. */
MKT.abreCentral = function () {
  const f = MKT._f, p = f.projetos[0];
  const q = (p && (p.client_folder || p.name)) || f.lead.empresa || f.lead.nome || '';
  /* dentro do portal (js/portal-88): busca na Order Center que já está aberta */
  try { if (window.parent !== window && window.parent.LegnoNegocios) { window.parent.LegnoNegocios.projetos(q); return; } } catch (e) { /* segue pela aba nova */ }
  try { localStorage.setItem('legno_central_busca', q); } catch (e) { /* abre sem filtro */ }
  window.open('../portal.html?central=1', '_blank');
};

/* "Abrir" em cada projeto da ficha (02/01/2027, Matt): leva pro projeto no editor.
   Dentro do portal (portal-88) abre na mesma tela; no ERP sozinho, em outra aba. */
MKT.abreProjeto = async function (id, b) {
  let pai = null;
  try { if (window.parent !== window && window.parent.LegnoNegocios && window.parent.LegnoNegocios.projeto) pai = window.parent.LegnoNegocios; } catch (e) { /* fora do portal */ }
  if (!pai) { window.open('../portal.html?projeto=' + encodeURIComponent(id), '_blank'); return; }
  if (b) { b.disabled = true; b.textContent = 'Abrindo…'; }
  try { await pai.projeto(id); } catch (e) { MKT.falhou('Não abriu o projeto', e); }
  if (b) { b.disabled = false; b.textContent = 'Abrir'; }
};

/* ---------- contato novo digitado (quem ligou ou escreveu direto) ---------- */
MKT.novoLead = async function () {
  const nome = (prompt('Nome da pessoa (ou da empresa):') || '').trim(); if (!nome) return;
  const origem = (prompt('Por onde chegou? (Ligação, WhatsApp, E-mail, Indicação, Instagram…)', 'Ligação') || '').trim(); if (!origem) return;
  const { data, error } = await DATA.sb().from('site_leads').insert(Object.assign({ nome: nome, origem: origem, status: 'novo' }, DATA.vendedor ? { responsavel: DATA.vendedor } : {})).select('id').single();
  if (error) { MKT.falhou('Não criou', error); return; }
  MKT._q = ''; MKT._cat = ''; MKT._canal = ''; MKT._ver = 'contatos';
  await MKT.carregaLista(); MKT._f = await MKT.carregaFicha(data.id); MKT.vaiPra(data.id); APP.render();
};

/* ---------- CENTRAL DE DOCUMENTOS (31/12, Matt: "uma central de documentos que
 * mostre tudo que cada cliente trouxe, ou que a gente foi tirar foto") ---------- */
MKT._ver = 'contatos'; MKT._dtipo = ''; MKT._docs = []; MKT._mini = {};
MKT.docDe = function (d) { return d.origem === 'nosso' ? 'nosso' : d.origem === 'cliente' ? 'do cliente' : 'arquivo'; };
MKT.docTipo = function (d) {
  const e = (String(d.nome).match(/\.([a-z0-9]+)$/i) || [])[1] || '';
  if (/^image\//.test(d.mime || '') || /^(jpe?g|png|webp|gif|heic|heif)$/i.test(e)) return 'foto';
  if (/^(pdf|dwg|dxf|skp|kit|rvt)$/i.test(e)) return 'planta';
  return 'outro';
};
MKT.DTIPOS = [['', 'Tudo', function () { return true; }], ['foto', 'Fotos', function (d) { return MKT.docTipo(d) === 'foto'; }], ['planta', 'PDFs e plantas', function (d) { return MKT.docTipo(d) === 'planta'; }],
  ['outro', 'Outros', function (d) { return MKT.docTipo(d) === 'outro'; }], null, ['cliente', 'Do cliente', function (d) { return d.origem === 'cliente'; }], ['nosso', 'Nossos', function (d) { return d.origem === 'nosso'; }]];
MKT.docsCentral = function () {
  const regra = MKT.DTIPOS.find(function (x) { return x && x[0] === MKT._dtipo; })[2], pal = MKT.limpo(MKT._q).split(/\s+/).filter(Boolean);
  const fil = '<div class="mk-fil">' + MKT.DTIPOS.map(function (t) {
    return t ? '<button type="button" class="' + (MKT._dtipo === t[0] ? 'on' : '') + '" onclick="MKT._dtipo=\'' + t[0] + '\';MKT.redesenha()">' + t[1] + '<b>' + MKT._docs.filter(t[2]).length + '</b></button>' : '<span class="sep"></span>';
  }).join('') + '</div>';
  const g = MKT._cli.map(function (c) {
    const n = MKT.nomes(c), quem = MKT.limpo([n.pessoa, n.empresa].join(' '));
    const ds = c.docs.filter(function (d) { const t = quem + ' ' + MKT.limpo(d.nome); return regra(d) && pal.every(function (p) { return t.indexOf(p) >= 0; }); });
    if (!ds.length) return '';
    return '<div class="mk-dg"><div class="mk-dc" role="button" tabindex="0" onclick="MKT.abre(event,\'' + c.id + '\')" onkeydown="if(event.key===\'Enter\')MKT.abre(event,\'' + c.id + '\')">' + MKT.icone(c.cat, 30) + '<b>' + UI.esc(n.pessoa || n.empresa || '—') + '</b><span>' + UI.esc(n.pessoa ? n.empresa : '') + '</span><i>' + ds.length + (ds.length === 1 ? ' arquivo' : ' arquivos') + '</i></div><div class="mk-dl">' +
      ds.map(function (d) {
        const ext = ((String(d.nome).match(/\.([a-z0-9]{1,5})$/i) || [])[1] || 'arq').toUpperCase(), mini = MKT._mini[d.storage_path];
        return '<a href="#" class="mk-d" onclick="MKT.abreDoc(\'' + d.id + '\');return false"><span class="m">' + (mini ? '<img loading="lazy" alt="" src="' + UI.esc(mini) + '">' : ext) + '</span><span class="n" title="' + UI.esc(d.nome) + '">' + UI.esc(d.nome) + '</span><small>' + MKT.dataCurta(d.created_at) + ' · ' + MKT.docDe(d) + '</small></a>';
      }).join('') + '</div></div>';
  }).join('');
  return fil + (g || '<p class="mk-vazio">' + (MKT._docs.length ? 'Nenhum arquivo com esse filtro.' : 'Nenhum documento ainda. Abra um contato e envie as fotos, plantas ou PDFs na parte Documentos: tudo aparece aqui, separado por cliente.') + '</p>');
};
/* miniaturas: links temporários (1 h) do arquivo privado */
MKT.miniaturas = async function () {
  const f = MKT._docs.filter(function (d) { return MKT.docTipo(d) === 'foto' && !/hei[cf]$/i.test(d.nome) && !MKT._mini[d.storage_path]; }).slice(0, 200).map(function (d) { return d.storage_path; });
  if (!f.length) return;
  const r = await DATA.sb().storage.from(MKT.BUCKET).createSignedUrls(f, 3600);
  (r.data || []).forEach(function (x) { if (x.signedUrl) MKT._mini[x.path] = x.signedUrl; });
  if (MKT._ver === 'docs' && !MKT._f) MKT.redesenha();
};
MKT.ver = function (k) { MKT._ver = k; if (MKT._f) { MKT._f = null; MKT.vaiPra(null); } MKT.redesenha(); if (k === 'docs') MKT.miniaturas(); };
