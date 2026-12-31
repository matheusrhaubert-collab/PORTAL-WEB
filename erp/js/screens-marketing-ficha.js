/* Central de Negócios — FICHA DO LEAD (31/12, migration 456). Rota #/marketing/<id>.
 *
 * Matt: "tem que ter o histórico… os projetos… os documentos todos desses
 * leads… apertar um botão e poder ligar… não deixar sair nada do controle".
 * Só administrador (RLS is_admin()). Carrega DEPOIS do screens-marketing.js.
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
MKT.nomeStatus = function (k) { const s = MKT.STATUS.find(function (x) { return x[0] === k; }); return s ? s[1] : k; };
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
MKT.loadFicha = async function (params) {
  const id = params && params.id ? params.id : decodeURIComponent((location.hash.match(/^#\/marketing\/([^/?]+)/) || [])[1] || '');
  const sb = DATA.sb();
  const l = await sb.from('site_leads').select('*').eq('id', id).maybeSingle();
  if (l.error) throw l.error;
  if (!l.data) throw new Error('Lead não encontrado.');
  const f = { lead: l.data, eventos: [], docs: [], projetos: [], falta456: false };
  const r = await Promise.all([
    sb.from('site_lead_eventos').select('*').eq('lead_id', id).order('quando', { ascending: false }).limit(500),
    sb.from('site_lead_docs').select('*').eq('lead_id', id).order('created_at', { ascending: false }),
    sb.from('site_lead_projetos').select('project_id').eq('lead_id', id)
  ]);
  const erro = r.map(function (x) { return x.error; }).filter(Boolean)[0];
  if (erro) { if (!MKT.semTabela(erro)) throw erro; f.falta456 = true; } else {
    f.eventos = r[0].data || []; f.docs = r[1].data || [];
    const ids = (r[2].data || []).map(function (x) { return x.project_id; });
    if (ids.length) {
      const p = await sb.from('user_projects').select('id, project_number, name, client_folder, updated_at, archived_at, lost_at').in('id', ids);
      if (p.error) throw p.error;
      f.projetos = p.data || [];
    }
  }
  MKT._f = f;
  return f;
};

MKT.cssFicha = function () {
  if (document.getElementById('mktf-css')) return;
  const s = document.createElement('style'); s.id = 'mktf-css';
  s.textContent = [
    '.mktf-topo{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 14px}',
    '.mktf-topo select{padding:8px 10px;font-size:14px;width:auto;min-width:130px}',
    '.mktf-item a,.mkt-t a{color:var(--info)}',
    '.mktf{display:grid;grid-template-columns:minmax(300px,380px) minmax(0,1fr);gap:16px;align-items:start}',
    '@media(max-width:1000px){.mktf{grid-template-columns:minmax(0,1fr)}}',
    '.mktf label{display:block;font-size:12px;color:var(--muted);margin:0 0 9px}',
    '.mktf label input,.mktf textarea{display:block;width:100%;margin-top:3px;font-size:14px;padding:7px 9px;border:1px solid var(--border);border-radius:7px;color:var(--text);background:#fff;font-family:inherit}',
    '.mktf-2{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}',
    '.mktf-tipos{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:9px}',
    '.mktf-tipos button{border:1px solid var(--border);background:#fff;color:var(--text);border-radius:999px;padding:6px 12px;font-size:13px}',
    '.mktf-tipos button.on{background:var(--accent);border-color:var(--accent);color:#fff}',
    '.mktf-linha{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:9px}',
    '.mktf-linha select{width:auto}.mktf-linha input,.mktf-linha select{font-size:13px;padding:6px 8px;border:1px solid var(--border);border-radius:7px;background:#fff}',
    '.mktf-ev{display:grid;grid-template-columns:28px minmax(0,1fr);gap:4px 8px;padding:11px 0;border-top:1px solid var(--border)}',
    '.mktf-ev:first-child{border-top:0;padding-top:2px}',
    '.mktf-ev .c{font-size:12px;color:var(--muted)}.mktf-ev .c b{color:var(--text);font-size:13px}',
    '.mktf-ev .t{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:3px;line-height:1.45}',
    '.mktf-item{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--border)}',
    '.mktf-item:first-child{border-top:0}.mktf-item>div{min-width:0;overflow-wrap:anywhere}.mktf-item small{color:var(--muted)}',
    '.mktf-x{background:none!important;color:var(--muted)!important;border:0;padding:4px 8px}.mktf-x:hover{color:var(--danger)!important}',
    '.mktf-atraso{color:var(--danger);font-weight:600}',
    '.mktf-vazio{color:var(--muted);font-size:13px;margin:0}',
    '.mkt-t tbody tr[data-lead]{cursor:pointer}.mkt-t tbody tr[data-lead]:hover{background:#faf8f4}'
  ].join('');
  document.head.appendChild(s);
};

/* ---------- desenho ---------- */
MKT.renderFicha = function (params, f) {
  MKT.css(); MKT.cssFicha();
  const l = f.lead, tel = MKT.fone(l.telefone);
  const st = '<select aria-label="Status do lead" onchange="MKT.fichaSalva({status:this.value})">' + MKT.STATUS.map(function (s) {
    return '<option value="' + s[0] + '"' + (s[0] === l.status ? ' selected' : '') + '>' + s[1] + '</option>';
  }).join('') + '</select>';
  const campo = function (k, rot, tipo) {
    return '<label>' + rot + '<input type="' + (tipo || 'text') + '" value="' + UI.esc(l[k] || '') + '" onchange="MKT.fichaSalva({' + k + ':this.value.trim()||null})"></label>';
  };
  const trava = f.falta456 ? ' disabled' : '';
  const atrasado = l.proximo_em && l.proximo_em < MKT.hojeIso() && ['fechado', 'perdido', 'spam'].indexOf(l.status) < 0;

  return UI.crumb([{ label: 'Central de Negócios', href: '#/marketing' }, { label: l.empresa || l.nome || 'Lead' }]) +
    UI.head(l.empresa || l.nome || 'Lead', UI.esc([l.empresa ? l.nome : '', l.tipo, 'chegou em ' + MKT.dataCurta(l.created_at), l.landing || l.origem].filter(Boolean).join(' · ')),
      '<a class="erp-btn erp-btn-secondary" href="#/marketing">Voltar</a>') +
    (f.falta456 ? UI.errorBox('Falta rodar a migration 456 no Supabase', 'Sem ela dá pra ver o lead, mas o histórico, os documentos e os projetos não gravam.') : '') +
    '<div class="mktf-topo">' + st +
      (tel ? '<a class="erp-btn" href="tel:+' + tel + '" onclick="MKT.prepara(\'ligacao\')">Ligar</a>' +
        '<a class="erp-btn" href="https://wa.me/' + tel + '" target="_blank" rel="noopener" onclick="MKT.prepara(\'whatsapp\')">WhatsApp</a>' : '') +
      (l.email ? '<a class="erp-btn" href="mailto:' + encodeURIComponent(l.email).replace(/%40/g, '@') + '" onclick="MKT.prepara(\'email\')">E-mail</a>' : '') +
      '<button class="erp-btn-secondary" onclick="MKT.abreCentral()">Projetos na Central</button>' +
    '</div>' +
    '<div class="mktf"><div>' +
      UI.panel('Próximo passo', '<label>O que fazer<input value="' + UI.esc(l.proximo_passo || '') + '" placeholder="ex.: mandar catálogo e amostras"' + trava + ' onchange="MKT.fichaSalva({proximo_passo:this.value.trim()||null})"></label>' +
        '<div class="mktf-2"><label>Quando' + (atrasado ? ' <span class="mktf-atraso">atrasado</span>' : '') + '<input type="date" value="' + UI.esc(l.proximo_em || '') + '"' + trava + ' onchange="MKT.fichaSalva({proximo_em:this.value||null})"></label>' +
        '<label>Responsável<input list="mktf-gente" value="' + UI.esc(l.responsavel || '') + '"' + trava + ' onchange="MKT.fichaSalva({responsavel:this.value.trim()||null})"></label></div>' +
        '<datalist id="mktf-gente"><option value="Matt"><option value="Ronaldo"></datalist>') +
      UI.panel('Contato', campo('empresa', 'Empresa') + campo('nome', 'Pessoa') + campo('email', 'E-mail', 'email') + campo('telefone', 'Telefone', 'tel') +
        '<div class="mktf-2">' + campo('tipo', 'Tipo') + (f.falta456 ? '' : campo('cidade', 'Cidade / estado')) + '</div>') +
      UI.panel('Projetos', MKT.projetosHtml(f)) +
      UI.panel('Documentos', MKT.docsHtml(f)) +
    '</div><div>' +
      UI.panel('Registrar contato', MKT.registroHtml(f)) +
      UI.panel('Histórico', '<div id="mktf-hist">' + MKT.historicoHtml(f) + '</div>') +
    '</div></div>';
};

MKT.registroHtml = function (f) {
  const d = f.falta456 ? ' disabled' : '';
  return '<div class="mktf-tipos">' + MKT.TIPOS.map(function (t) {
      return '<button type="button" data-t="' + t[0] + '" class="' + (t[0] === MKT._tipo ? 'on' : '') + '" onclick="MKT.tipo(\'' + t[0] + '\')">' + t[1] + '</button>';
    }).join('') + '</div>' +
    '<textarea id="mktf-txt" rows="3" placeholder="O que foi conversado, o que ficou combinado"' + d + '></textarea>' +
    '<div class="mktf-linha"><select id="mktf-dir" aria-label="Direção"' + (MKT._tipo === 'nota' ? ' style="display:none"' : '') + '><option value="saiu">Nós falamos com ele</option><option value="entrou">Ele falou com a gente</option></select>' +
    '<input id="mktf-quem" list="mktf-gente" aria-label="Quem" placeholder="Quem" value="' + UI.esc(MKT.quemSou()) + '" style="width:130px">' +
    '<input id="mktf-quando" type="datetime-local" aria-label="Quando" title="Vazio = agora">' +
    '<button type="button" id="mktf-ok" onclick="MKT.registra()"' + d + '>Registrar</button></div>';
};
MKT.quemSou = function () { try { return localStorage.getItem('erp_mkt_quem') || 'Matt'; } catch (e) { return 'Matt'; } };

MKT.historicoHtml = function (f) {
  const l = f.lead;
  const evs = f.eventos.map(function (e) {
    const n = MKT.TIPO_NOME[e.tipo] || [e.tipo, '•'];
    const dir = e.direcao === 'saiu' ? ' · nós' : e.direcao === 'entrou' ? ' · dele' : '';
    const txt = e.tipo === 'status' ? MKT.nomeStatus((e.meta || {}).de) + ' → ' + MKT.nomeStatus((e.meta || {}).para) : (e.resumo || '');
    const apaga = ['status', 'documento'].indexOf(e.tipo) < 0 && !e.ref_externa
      ? '<button type="button" class="mktf-x" title="Apagar este registro" onclick="MKT.apagaEvento(\'' + e.id + '\')">✕</button>' : '';
    return '<div class="mktf-ev"><div>' + n[1] + '</div><div><div class="c"><b>' + n[0] + '</b>' + dir + (e.quem ? ' · ' + UI.esc(e.quem) : '') + ' · ' + MKT.quandoTxt(e.quando) + apaga + '</div>' +
      (txt ? '<div class="t">' + UI.esc(txt) + '</div>' : '') + '</div></div>';
  });
  /* anotação antiga (coluna Notas da lista) e a chegada fecham a linha do tempo */
  if (l.notas) evs.push('<div class="mktf-ev"><div>📝</div><div><div class="c"><b>Anotação da lista</b></div><div class="t">' + UI.esc(l.notas) + '</div></div></div>');
  evs.push('<div class="mktf-ev"><div>🌐</div><div><div class="c"><b>Entrou por ' + UI.esc(l.origem || 'site') + '</b> · ' + MKT.quandoTxt(l.created_at) + '</div>' +
    (l.mensagem ? '<div class="t">' + UI.esc(l.mensagem) + '</div>' : '') + '</div></div>');
  return evs.join('');
};

MKT.docsHtml = function (f) {
  return '<div id="mktf-docs">' + (f.docs.length ? f.docs.map(function (d) {
      return '<div class="mktf-item"><div><a href="#" onclick="MKT.abreDoc(\'' + d.id + '\');return false">' + UI.esc(d.nome) + '</a><br><small>' + MKT.dataCurta(d.created_at) +
        (d.size_bytes ? ' · ' + (d.size_bytes > 1048576 ? (d.size_bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(d.size_bytes / 1024)) + ' KB') : '') + '</small></div>' +
        '<button type="button" class="mktf-x" title="Apagar arquivo" onclick="MKT.apagaDoc(\'' + d.id + '\')">✕</button></div>';
    }).join('') : '<p class="mktf-vazio">Nenhum arquivo ainda.</p>') + '</div>' +
    (f.falta456 ? '' : '<div class="mktf-linha"><input type="file" id="mktf-file" multiple aria-label="Escolher arquivos" onchange="MKT.enviaDocs(this)"><span id="mktf-file-st" class="mktf-vazio"></span></div>');
};

MKT.projetosHtml = function (f) {
  return (f.projetos.length ? f.projetos.map(function (p) {
      return '<div class="mktf-item"><div><b>' + UI.esc(p.name || 'Projeto') + '</b>' + (p.project_number ? ' <small>nº ' + p.project_number + '</small>' : '') + '<br><small>' +
        UI.esc([p.client_folder, p.lost_at ? 'perdido' : p.archived_at ? 'arquivado' : '', 'atualizado ' + MKT.dataCurta(p.updated_at)].filter(Boolean).join(' · ')) + '</small></div>' +
        '<button type="button" class="mktf-x" title="Desligar do lead (o projeto continua no portal)" onclick="MKT.desligaProjeto(\'' + p.id + '\')">✕</button></div>';
    }).join('') : '<p class="mktf-vazio">Nenhum projeto ligado.</p>') +
    (f.falta456 ? '' : '<div class="mktf-linha"><input id="mktf-pq" aria-label="Buscar projeto" placeholder="Nome, pasta ou número" style="flex:1;min-width:120px" onkeydown="if(event.key===\'Enter\')MKT.buscaProjeto()"><button type="button" class="erp-btn-secondary" onclick="MKT.buscaProjeto()">Buscar</button></div><div id="mktf-pr"></div>');
};

/* ---------- ações ---------- */
MKT.recarrega = async function () {
  const y = window.scrollY, t = document.getElementById('mktf-txt'), txt = t ? t.value : '';
  await APP.render();
  const n = document.getElementById('mktf-txt'); if (n && txt) n.value = txt;
  window.scrollTo(0, y);
};
MKT.falhou = function (o, e) {
  alert(o + ': ' + (MKT.semTabela(e) ? 'falta rodar a migration 456 no Supabase.' : (e && e.message) || e));
};
MKT.fichaSalva = async function (campos) {
  const { data, error } = await DATA.sb().from('site_leads').update(campos).eq('id', MKT._f.lead.id).select().single();
  if (error) { MKT.falhou('Não salvou', error); return; }
  MKT._f.lead = data;
  if (['status', 'proximo_em', 'telefone', 'email', 'empresa', 'nome'].some(function (k) { return k in campos; })) await MKT.recarrega();
};
MKT.tipo = function (k) {
  MKT._tipo = k;
  document.querySelectorAll('.mktf-tipos button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === k); });
  const d = document.getElementById('mktf-dir'); if (d) d.style.display = k === 'nota' ? 'none' : '';
};
/* clicou em Ligar/WhatsApp/E-mail: deixa o registro pronto pra completar na volta */
MKT.prepara = function (k) {
  MKT.tipo(k);
  const d = document.getElementById('mktf-dir'); if (d) d.value = 'saiu';
  const t = document.getElementById('mktf-txt'); if (t) { t.placeholder = 'Como foi? Escreva e clique em Registrar pra ficar no histórico'; setTimeout(function () { t.focus(); }, 300); }
};
MKT.registra = async function () {
  const v = function (i) { const e = document.getElementById(i); return e ? e.value.trim() : ''; };
  const txt = v('mktf-txt'), quem = v('mktf-quem'), quando = v('mktf-quando');
  if (MKT._tipo === 'nota' && !txt) { alert('Escreva a nota antes de registrar.'); return; }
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
  inp.disabled = true; const erros = [];
  for (let i = 0; i < fs.length; i++) {
    const a = fs[i]; if (st) st.textContent = 'Enviando ' + (i + 1) + ' de ' + fs.length + '…';
    if (a.size > 50 * 1048576) { erros.push(a.name + ': passa de 50 MB'); continue; }
    const ext = (a.name.match(/\.([a-z0-9]{1,8})$/i) || [])[1];
    const path = lead + '/' + crypto.randomUUID() + (ext ? '.' + ext.toLowerCase() : '');
    const up = await sb.storage.from(MKT.BUCKET).upload(path, a, { contentType: a.type || 'application/octet-stream', upsert: false });
    if (up.error) { erros.push(a.name + ': ' + up.error.message); continue; }
    const r = await sb.from('site_lead_docs').insert({ lead_id: lead, nome: a.name, storage_path: path, mime: a.type || null, size_bytes: a.size });
    if (r.error) { await sb.storage.from(MKT.BUCKET).remove([path]); erros.push(a.name + ': ' + r.error.message); continue; }
    await sb.from('site_lead_eventos').insert({ lead_id: lead, tipo: 'documento', resumo: a.name, quem: MKT.quemSou() });
  }
  if (erros.length) alert('Não entrou:\n' + erros.join('\n'));
  await MKT.recarrega();
};
MKT.abreDoc = async function (id) {
  const d = MKT._f.docs.find(function (x) { return x.id === id; }); if (!d) return;
  const w = window.open('', '_blank'); if (w) w.opener = null;
  const { data, error } = await DATA.sb().storage.from(MKT.BUCKET).createSignedUrl(d.storage_path, 3600);
  if (error) { if (w) w.close(); MKT.falhou('Não abriu', error); return; }
  if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
};
MKT.apagaDoc = async function (id) {
  const d = MKT._f.docs.find(function (x) { return x.id === id; }); if (!d || !confirm('Apagar "' + d.nome + '"? Não dá pra desfazer.')) return;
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
  const { error } = await DATA.sb().from('site_lead_projetos').upsert(ids.map(function (p) { return { lead_id: MKT._f.lead.id, project_id: p }; }), { onConflict: 'lead_id,project_id' });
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

/* ---------- lead novo digitado (quem ligou ou escreveu direto) ---------- */
MKT.novoLead = async function () {
  const nome = (prompt('Empresa ou nome de quem entrou em contato:') || '').trim(); if (!nome) return;
  const origem = (prompt('Por onde chegou? (Ligação, WhatsApp, E-mail, Indicação, Instagram…)', 'Ligação') || '').trim(); if (!origem) return;
  const { data, error } = await DATA.sb().from('site_leads').insert({ empresa: nome, origem: origem, status: 'novo' }).select('id').single();
  if (error) { MKT.falhou('Não criou', error); return; }
  location.hash = '#/marketing/' + data.id;
};
