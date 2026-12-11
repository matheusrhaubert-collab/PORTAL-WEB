// ============================================================================
// CARTÃO DO PROJETO — 3 botões: Abrir no editor · Documentos · Ações (28/11)
// ============================================================================
// Matt: "ficou muito poluído esse visual, quero um botão com documentos do
// projeto (proposta, aceite dos termos, imagens, referências, todos documentos
// anexados no pedido) e outro botão com os comandos (renomear, duplicar,
// compartilhar, proposta, ver em 3D, pasta, perdido ou excluir). Deixa só de
// fora o abrir no editor. Visual clean, mas fácil de encontrar tudo."
//
// O cartão (portal-44, cxCartaoEtapas) desenha só os botões com data-lcm.
// Este arquivo abre o menu flutuante (fixo no body, não é cortado pelo cartão
// de altura fixa). Os itens de AÇÕES chegam prontos do portal-44
// (window.LegnoCartaoMenu.acoes[id]) e reusam os data-cx de sempre — o clique
// cai no mesmo tratador da Central. DOCUMENTOS é montado aqui, na hora:
//   · Proposta ao cliente (portal-55): PDF, aceite / alteração / link
//   · Termos: aceite do pedido (order-terms) e termo da imagem de IA (portal-53)
//   · Imagens: galeria do projeto (portal-54) e referências (portal-41)
//   · Arquivos: gerados e anexados (portal-41, project_documents) + anexar
(function () {
  const TX = {
    pt: { xml: 'XML do PROMOB', xml_sem: 'importado antes de 10/12 — sem XML guardado', xml_err: 'Não deu pra abrir o XML:', invoice: 'Invoice', comprov: 'Comprovante de pagamento', pedido: 'Pedido de fábrica', pv: 'Proposta', aceita: 'Aceita', recusada: 'Recusada', apagar_p: 'Apagar esta proposta', apagar_pq: 'Apagar a proposta v{v}? O link do cliente para de funcionar.', apagar_pqa: 'Esta proposta foi ACEITA pelo cliente (registro da assinatura). Apagar mesmo a v{v}?', trava: 'Aceita pelo cliente: fica guardada como registro da assinatura', docs: 'Documentos', acts: 'Ações', prop: 'Proposta ao cliente', pdf: 'Proposta (PDF)', aceite: 'Aceite do cliente', alt: 'Alteração pedida', rec: 'Proposta recusada',
      env: 'Link enviado', vista: 'Vista pelo cliente', venc: 'Link vencido', copiar: 'Copiar link de aprovação', copiado: 'Link copiado',
      termos: 'Termos', t_ped: 'Termos do pedido', t_ia: 'Termo da imagem de IA', imgs: 'Imagens', gal: 'Galeria do projeto', refs: 'Referências',
      arqs: 'Arquivos', anexar: 'Anexar arquivo', nada: 'Nenhum documento ainda.', carregando: 'Carregando…', ia_tit: 'Termo da imagem de IA', apagar: 'Apagar imagem', apagar_q: 'Apagar esta imagem do projeto? Não dá pra desfazer.', apagar_err: 'Não deu pra apagar:' },
    en: { xml: 'PROMOB XML', xml_sem: 'imported before 12/10 — no XML saved', xml_err: 'Could not open the XML:', invoice: 'Invoice', comprov: 'Payment receipt', pedido: 'Factory order', pv: 'Proposal', aceita: 'Accepted', recusada: 'Declined', apagar_p: 'Delete this proposal', apagar_pq: 'Delete proposal v{v}? The client link will stop working.', apagar_pqa: 'This proposal was ACCEPTED by the client (signature record). Delete v{v} anyway?', trava: 'Accepted by the client: kept as the signature record', docs: 'Documents', acts: 'Actions', prop: 'Client proposal', pdf: 'Proposal (PDF)', aceite: 'Client acceptance', alt: 'Changes requested', rec: 'Proposal declined',
      env: 'Link sent', vista: 'Viewed by client', venc: 'Link expired', copiar: 'Copy approval link', copiado: 'Link copied',
      termos: 'Terms', t_ped: 'Order terms', t_ia: 'AI image acknowledgment', imgs: 'Images', gal: 'Project gallery', refs: 'References',
      arqs: 'Files', anexar: 'Attach file', nada: 'No documents yet.', carregando: 'Loading…', ia_tit: 'AI image acknowledgment', apagar: 'Delete image', apagar_q: 'Delete this image from the project? This cannot be undone.', apagar_err: 'Could not delete:' },
    es: { xml: 'XML de PROMOB', xml_sem: 'importado antes del 10/12 — sin XML guardado', xml_err: 'No se pudo abrir el XML:', invoice: 'Factura', comprov: 'Comprobante de pago', pedido: 'Pedido de fábrica', pv: 'Propuesta', aceita: 'Aceptada', recusada: 'Rechazada', apagar_p: 'Borrar esta propuesta', apagar_pq: '¿Borrar la propuesta v{v}? El enlace del cliente dejará de funcionar.', apagar_pqa: 'Esta propuesta fue ACEPTADA por el cliente (registro de la firma). ¿Borrar la v{v} igual?', trava: 'Aceptada por el cliente: queda guardada como registro de la firma', docs: 'Documentos', acts: 'Acciones', prop: 'Propuesta al cliente', pdf: 'Propuesta (PDF)', aceite: 'Aceptación del cliente', alt: 'Cambios pedidos', rec: 'Propuesta rechazada',
      env: 'Enlace enviado', vista: 'Vista por el cliente', venc: 'Enlace vencido', copiar: 'Copiar enlace de aprobación', copiado: 'Enlace copiado',
      termos: 'Términos', t_ped: 'Términos del pedido', t_ia: 'Término de la imagen IA', imgs: 'Imágenes', gal: 'Galería del proyecto', refs: 'Referencias',
      arqs: 'Archivos', anexar: 'Adjuntar archivo', nada: 'Aún no hay documentos.', carregando: 'Cargando…', ia_tit: 'Término de la imagen IA', apagar: 'Borrar imagen', apagar_q: '¿Borrar esta imagen del proyecto? No se puede deshacer.', apagar_err: 'No se pudo borrar:' }
  };
  const lang = () => { try { const l = I18n.getLanguage(); return TX[l] ? l : 'en'; } catch (e) { return 'en'; } };
  const t = (k) => (TX[lang()] || TX.en)[k] || TX.en[k] || k;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dia = (v) => { if (!v) return ''; const d = new Date(v); return isNaN(d) ? '' : d.toLocaleDateString(); };

  // ícones de traço fino (mesma família dos menus da pasta)
  const P = {
    doc: '<path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    sign: '<path d="M4 20h16"/><path d="M6 16l9-9 3 3-9 9H6z"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    img: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15l5-5 4 4 3-3 6 6"/>',
    ref: '<path d="M8 4h8a1 1 0 0 1 1 1v15l-5-3-5 3V5a1 1 0 0 1 1-1z"/>',
    clip: '<path d="M20 11.5l-8 8a5 5 0 0 1-7-7l8-8a3.3 3.3 0 0 1 4.7 4.7l-8 8a1.7 1.7 0 0 1-2.4-2.4l7.3-7.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    ai: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z"/>',
    file: '<path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z"/><path d="M14 3v4h4"/>',
    send: '<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>',
    cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
    rename: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    folder: '<path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
    share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    lost: '<circle cx="12" cy="12" r="8.5"/><path d="M9 9l6 6M15 9l-6 6"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    dots: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    car: '<path d="M6 9l6 6 6-6"/>',
    pay: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h3"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
  };
  const ico = (k, cor) => '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="' + (cor || '#5c564d') + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (P[k] || P.file) + '</svg>';

  function css() {
    if (document.getElementById('lcm-css')) return;
    const s = document.createElement('style'); s.id = 'lcm-css';
    s.textContent = `

.lc-btns:has(.lc-mb) .lc-b{padding:0 10px!important}
.lc-btns .lc-mb{gap:6px!important}
.lc-btns .lc-mb svg{flex:none}
.lc-btns .lc-mb .lcm-car{width:9px;height:9px;opacity:.55;margin-left:1px}
.lc-btns .lc-mb.is-on{background:#f1ece4!important;border-color:#cfc6b8!important}
.lc-btns .lc-mb .lcm-n{min-width:17px;height:17px;padding:0 5px;border-radius:9px;background:#efe9df;color:#5c564d;font-size:10.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box}
.lc-btns .lc-mb .lcm-dot{width:7px;height:7px;border-radius:50%;display:inline-block}
#lcm-pop{position:fixed;z-index:10060;width:336px;max-height:min(460px,70vh);overflow:auto;background:#fff;border:1px solid #ded7cb;border-radius:12px;box-shadow:0 16px 40px rgba(30,24,18,.18);padding:6px;font-family:inherit;color:#2b2621;animation:lcmIn .12s ease-out}
@keyframes lcmIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
#lcm-pop .lcm-g{padding:4px 0}
#lcm-pop .lcm-g+.lcm-g{border-top:1px solid #efe9df}
#lcm-pop .lcm-h{font-size:10.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#9a9083;padding:7px 12px 3px}
#lcm-pop .lcm-i{display:flex;align-items:center;gap:11px;width:100%;box-sizing:border-box;padding:8px 12px;border:0;border-radius:8px;background:none;font:inherit;font-size:13px;font-weight:500;color:#2b2621;text-align:left;cursor:pointer;text-decoration:none;line-height:1.25}
#lcm-pop .lcm-i:hover{background:#f6f2ec}
#lcm-pop .lcm-i svg{flex:none}
#lcm-pop .lcm-i .lcm-tx{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#lcm-pop .lcm-i .lcm-s{font-size:11.5px;font-weight:500;color:#9a9083;white-space:nowrap}
#lcm-pop .lcm-i.ok .lcm-s{color:#2f6b3a}#lcm-pop .lcm-i.wait .lcm-s{color:#8a5a14}
#lcm-pop .lcm-i.is-danger{color:#9a2b1e}#lcm-pop .lcm-i.is-danger:hover{background:#fbeeec}
#lcm-pop .lcm-i.add{color:#6e4527;font-weight:600}
#lcm-pop .lcm-pv{display:flex;align-items:center;gap:6px;padding:4px 6px 4px 12px;border-radius:8px}
#lcm-pop .lcm-pv:hover{background:#f6f2ec}
#lcm-pop .lcm-pv-a{display:flex;align-items:center;gap:11px;flex:1;min-width:0;text-decoration:none;color:#2b2621;padding:4px 0}
#lcm-pop .lcm-pv-t{display:flex;flex-direction:column;min-width:0;line-height:1.2}
#lcm-pop .lcm-pv-t b{font-size:13px;font-weight:600}
#lcm-pop .lcm-pv-t small{font-size:11px;color:#9a9083;white-space:nowrap}
#lcm-pop .lcm-pill{border:0;border-radius:10px;padding:3px 8px;font:inherit;font-size:11px;font-weight:600;white-space:nowrap;max-width:118px;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
#lcm-pop .lcm-pill[disabled]{cursor:default}
#lcm-pop .lcm-pill.ok{background:#e3f1e6;color:#2f6b3a}#lcm-pop .lcm-pill.no{background:#f8e3e0;color:#9a2b1e}
#lcm-pop .lcm-pill.wait{background:#fbefdc;color:#8a5a14}#lcm-pop .lcm-pill.off{background:#eeeae4;color:#6b6259}
#lcm-pop .lcm-pv-del,#lcm-pop .lcm-pv-lock{width:26px;height:26px;flex:none;display:flex;align-items:center;justify-content:center;border:0;border-radius:7px;background:none;padding:0}
#lcm-pop .lcm-pv-del{cursor:pointer;opacity:.55}#lcm-pop .lcm-pv-del:hover{opacity:1;background:#fbeeec}
#lcm-pop .lcm-pv-del svg,#lcm-pop .lcm-pv-lock svg{width:14px;height:14px}
#lcm-pop .lcm-th{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:4px 12px 8px}
#lcm-pop .lcm-tb{position:relative;aspect-ratio:4/3;border-radius:7px;overflow:hidden;background:#efe9df;cursor:zoom-in;outline:1px solid #e6dfd3}
#lcm-pop .lcm-tb img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .15s}
#lcm-pop .lcm-tb:hover img{transform:scale(1.06)}
#lcm-pop .lcm-ia{position:absolute;left:4px;bottom:4px;font-size:9px;font-weight:800;letter-spacing:.04em;color:#fff;background:rgba(110,69,39,.92);padding:1px 5px;border-radius:5px}
#lcm-pop .lcm-del{position:absolute;top:3px;right:3px;width:22px;height:22px;border:0;border-radius:6px;background:rgba(154,43,30,.92);display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;opacity:0;transition:opacity .12s}
#lcm-pop .lcm-del svg{width:13px;height:13px}
#lcm-pop .lcm-tb:hover .lcm-del,#lcm-pop .lcm-del:focus{opacity:1}
@media (hover:none){#lcm-pop .lcm-del{opacity:.9}}
button.cu-tut{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 16px;border-radius:10px;border:1.5px solid #d8cfc2;background:#fff;color:#3d3730;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
button.cu-tut:hover{background:#f6f2ec;border-color:#b8ac9c}
#lcm-pop .lcm-vz{padding:10px 12px;font-size:12.5px;color:#9a9083}`;
    document.head.appendChild(s);
  }

  const item = (icone, txt, sub, attrs, cls, cor) => '<button type="button" class="lcm-i' + (cls ? ' ' + cls : '') + '" ' + (attrs || '') + '>' + ico(icone, cor)
    + '<span class="lcm-tx">' + esc(txt) + '</span>' + (sub ? '<span class="lcm-s">' + esc(sub) + '</span>' : '') + '</button>';
  const grupo = (tit, html) => html ? '<div class="lcm-g">' + (tit ? '<div class="lcm-h">' + esc(tit) + '</div>' : '') + html + '</div>' : '';

  // ---------- conteúdo de DOCUMENTOS ----------
  const iaCache = {};
  async function iaTermos(pid) {
    if (pid in iaCache) return iaCache[pid];
    try {
      const r = await supabaseClient.from('ai_render_acceptances').select('id, signed_name, accepted_at').eq('project_id', pid);
      iaCache[pid] = r.error ? [] : (r.data || []);
    } catch (e) { iaCache[pid] = []; }
    return iaCache[pid];
  }
  function propostaInfo(pid) {
    const L = window.LegnoPropostaCliente;
    if (!L || !L.info) return null;
    return L.info(pid);
  }
  function docsDoCartao(b) {
    const pid = b.dataset.pid || '', oid = b.dataset.oid || '', pasta = b.dataset.folder || '';
    const rows = (typeof docState !== 'undefined' && docState.rows) || [];
    // 28/11 (Matt: "nada duplicado"): quadro do PEDIDO mostra só o que é do pedido; o do PROJETO, o resto
    if (b.dataset.scope === 'ped') return rows.filter((d) => oid && d.order_id === oid);
    return rows.filter((d) => (pid && d.project_id === pid) || (oid && d.order_id === oid) || (!d.project_id && !d.order_id && pasta && d.client_folder === pasta));
  }
  async function htmlDocs(b) {
    const pid = b.dataset.pid || '', oid = b.dataset.oid || '';
    let h = '';
    // 1) propostas ao cliente — uma linha por versão (v1, v2…), com o status de cada uma e apagar (28/11)
    const L = window.LegnoPropostaCliente;
    const vs = pid && L && L.versoes ? await L.versoes(pid) : [];
    if (vs.length) {
      const hoje = new Date().toISOString().slice(0, 10);
      const adm = typeof cxAdmin === 'function' && cxAdmin();
      const it = vs.map((p) => {
        let st, cls, acao = '';
        if (p.accepted_at) { st = t('aceita') + (p.signed_name ? ' · ' + p.signed_name : ''); cls = 'ok'; acao = 'data-pcl="aceite" data-id="' + esc(p.id) + '"'; }
        else if (p.responded_at && p.status === 'declined') { st = t('recusada'); cls = 'no'; acao = 'data-pcl="nota" data-id="' + esc(p.id) + '"'; }
        else if (p.responded_at) { st = t('alt'); cls = 'wait'; acao = 'data-pcl="nota" data-id="' + esc(p.id) + '"'; }
        else if (p.valid_until && p.valid_until < hoje) { st = t('venc'); cls = 'off'; }
        else { st = p.viewed_at ? t('vista') : t('env'); cls = 'wait'; acao = 'data-lcm-copy="' + esc(p.token) + '"'; }
        const podeApagar = !p.accepted_at || adm;
        return '<div class="lcm-pv">'
          + (p.pdf_url ? '<a class="lcm-pv-a" target="_blank" rel="noopener" href="' + esc(p.pdf_url) + '">' : '<span class="lcm-pv-a">') + ico('doc')
          + '<span class="lcm-pv-t"><b>' + esc(t('pv')) + ' v' + p.versao + '</b><small>' + esc(dia(p.created_at)) + (p.total != null ? ' · $' + Number(p.total).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '') + '</small></span>'
          + (p.pdf_url ? '</a>' : '</span>')
          + '<button type="button" class="lcm-pill ' + cls + '" ' + (acao || 'disabled') + ' title="' + esc(cls === 'wait' && !p.responded_at ? t('copiar') : st) + '">' + esc(st) + '</button>'
          + (podeApagar ? '<button type="button" class="lcm-pv-del" data-lcm-delprop="' + esc(p.id) + '" data-aceita="' + (p.accepted_at ? '1' : '') + '" title="' + esc(t('apagar_p')) + '" aria-label="' + esc(t('apagar_p')) + '">' + ico('trash', '#9a2b1e') + '</button>' : '<span class="lcm-pv-lock" title="' + esc(t('trava')) + '">' + ico('lock', '#9a9083') + '</span>')
          + '</div>';
      }).join('');
      h += grupo(t('prop'), it);
    }
    // 2) pedido de fábrica: invoice e comprovante (quadro 2, 28/11)
    let pd = '';
    if (oid && b.dataset.inv) pd += item('doc', t('invoice') + (b.dataset.inv !== '-' ? ' ' + b.dataset.inv : ''), '', 'data-cx="inv" data-id="' + esc(oid) + '"');
    if (oid && b.dataset.rcpt) pd += item('check', t('comprov'), '', 'data-cx="rcptview" data-id="' + esc(oid) + '"', 'ok', '#2f6b3a');
    // XML original do PROMOB (10/12, migration 404): bucket promob-xml, caminho em promob_meta.xml_path
    if (oid && b.dataset.promob === '1') {
      try {
        const rx = await supabaseClient.from('orders').select('promob_meta').eq('id', oid).limit(1);
        const mx = rx.data && rx.data[0] && rx.data[0].promob_meta;
        if (mx && mx.xml_path) pd += item('file', t('xml'), mx.file || '', 'data-lcm-xml="' + esc(mx.xml_path) + '"');
        else pd += item('file', t('xml'), t('xml_sem'), 'disabled', 'off');
      } catch (e) { /* sem acesso: não mostra */ }
    }
    h += grupo(t('pedido'), pd);
    // 3) termos
    let tm = '';
    if (oid && window.LegnoOrderTerms && b.dataset.terms === '1') tm += item('sign', t('t_ped'), '', 'data-cx="termsview" data-id="' + esc(oid) + '"');
    const ia = pid ? await iaTermos(pid) : [];
    if (ia.length) tm += item('ai', t('t_ia'), ia.length > 1 ? ia.length + '×' : (ia[0].signed_name || ''), 'data-lcm-ia="' + esc(pid) + '"');
    h += grupo(t('termos'), tm);
    // 3) imagens
    let im = '';
    if (pid && window.LegnoGaleriaProjeto) {
      let fs = [];
      try { fs = LegnoGaleriaProjeto.fotos ? await LegnoGaleriaProjeto.fotos(pid) : []; } catch (e) { fs = []; }
      if (fs.length) {
        im += '<div class="lcm-th">' + fs.map((f) => '<div class="lcm-tb' + (f.tipo === 'ai' ? ' ia' : '') + '" data-lcm-gal="' + esc(pid) + '" data-src="' + esc(f.url) + '" title="' + esc(dia(f.quando)) + '">'
          + '<img src="' + esc(f.url) + '" alt="" loading="lazy">' + (f.tipo === 'ai' ? '<span class="lcm-ia">IA</span>' : '')
          + (f.id ? '<button type="button" class="lcm-del" data-lcm-delimg="' + esc(f.id) + '" data-pid="' + esc(pid) + '" title="' + esc(t('apagar')) + '" aria-label="' + esc(t('apagar')) + '">' + ico('trash', '#fff') + '</button>' : '') + '</div>').join('') + '</div>';
      } else im += item('img', t('gal'), '', 'data-lcm-gal="' + esc(pid) + '"');
    }
    if (pid && typeof docEnsureRefs === 'function') {
      if (!docState.refs.has(pid)) { try { await docEnsureRefs([pid]); } catch (e) { /* sem refs */ } }
      (docState.refs.get(pid) || []).forEach((r) => {
        im += '<a class="lcm-i" target="_blank" rel="noopener" href="' + esc(r.image_url) + '">' + ico('ref') + '<span class="lcm-tx">' + esc(r.label || t('refs')) + '</span><span class="lcm-s">' + esc(t('refs')) + '</span></a>';
      });
    }
    h += grupo(t('imgs'), im);
    // 4) arquivos (gerados + anexados) e anexar
    let ar = docsDoCartao(b).map((d) => item(d.kind === 'reference' ? 'clip' : 'file', d.name, dia(d.updated_at || d.created_at), 'data-lcm-doc="' + esc(d.id) + '"')).join('');
    if ((pid || oid) && typeof docUploadFiles === 'function' && !(typeof docState !== 'undefined' && docState.missing)) ar += item('plus', t('anexar'), '', pid ? 'data-lcm-attach="' + esc(pid) + '"' : 'data-lcm-attach-o="' + esc(oid) + '"', 'add', '#6e4527');
    h += grupo(t('arqs'), ar);
    return h || '<div class="lcm-vz">' + esc(t('nada')) + '</div>';
  }

  // ---------- popover ----------
  let aberto = null; // botão que abriu
  let acompanha = null;
  function fecha() {
    const p = document.getElementById('lcm-pop'); if (p) p.remove();
    document.querySelectorAll('.lc-mb.is-on').forEach((x) => x.classList.remove('is-on'));
    ultimoRect = null;
    if (aberto) aberto.classList.remove('is-on');
    aberto = null;
  }
  // A Central redesenha os cartões (mpRender) enquanto o menu carrega — aí o botão
  // original sai da página e o retângulo dele vira 0,0 (28/11: o menu ia pro canto
  // de cima). Pega o botão novo (mesmo data-lcm + data-id) ou a última posição boa.
  let ultimoRect = null;
  function botaoVivo(b) {
    if (b && b.isConnected) return b;
    const n = b && document.querySelector('[data-lcm="' + b.dataset.lcm + '"][data-id="' + (window.CSS && CSS.escape ? CSS.escape(b.dataset.id) : b.dataset.id) + '"]');
    if (n) n.classList.add('is-on');
    return n;
  }
  function posiciona(pop, b) {
    const vivo = botaoVivo(b);
    const r0 = vivo ? vivo.getBoundingClientRect() : null;
    const r = (r0 && (r0.width || r0.height)) ? (ultimoRect = r0) : ultimoRect;
    if (!r) return;
    const w = pop.offsetWidth, hgt = pop.offsetHeight;
    let left = Math.min(r.left, window.innerWidth - w - 10); left = Math.max(10, left);
    let top = r.bottom + 6;
    if (top + hgt > window.innerHeight - 10 && r.top - hgt - 6 > 10) top = r.top - hgt - 6;
    pop.style.left = left + 'px'; pop.style.top = Math.max(10, top) + 'px';
  }
  async function abre(b) {
    const mesmo = aberto && aberto.dataset.id === b.dataset.id && aberto.dataset.lcm === b.dataset.lcm;
    fecha();
    if (mesmo) return;
    css();
    aberto = b; b.classList.add('is-on');
    const pop = document.createElement('div'); pop.id = 'lcm-pop';
    pop.setAttribute('role', 'menu');
    if (b.dataset.lcm === 'acts') {
      pop.innerHTML = (window.LegnoCartaoMenu.acoes[b.dataset.id] || '') || '<div class="lcm-vz">—</div>';
    } else {
      pop.innerHTML = '<div class="lcm-vz">' + esc(t('carregando')) + '</div>';
    }
    document.body.appendChild(pop);
    posiciona(pop, b);
    if (b.dataset.lcm === 'docs') {
      const h = await htmlDocs(b);
      if (aberto !== b) return;
      pop.innerHTML = h; posiciona(pop, b);
    }
    // redesenho da Central com o menu aberto: acompanha o botão novo
    clearInterval(acompanha);
    acompanha = setInterval(() => { const p = document.getElementById('lcm-pop'); if (!p || !aberto) { clearInterval(acompanha); return; } if (!aberto.isConnected) posiciona(p, aberto); }, 250);
  }

  // botões do cartão
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-lcm]');
    if (b) { e.preventDefault(); e.stopPropagation(); abre(b); return; }
    const pop = document.getElementById('lcm-pop');
    if (!pop) return;
    if (!pop.contains(e.target)) { fecha(); return; }
    const dp = e.target.closest('[data-lcm-delprop]');
    if (dp) {
      e.preventDefault(); e.stopPropagation();
      const row = dp.closest('.lcm-pv'); const v = ((row && row.querySelector('.lcm-pv-t b')) || {}).textContent || '';
      const num = (v.match(/v(\d+)/) || [])[1] || '';
      if (!confirm(t(dp.dataset.aceita ? 'apagar_pqa' : 'apagar_pq').replace('{v}', num))) return;
      if (row) row.style.opacity = '.35';
      window.LegnoPropostaCliente.apagar(dp.dataset.lcmDelprop).then(() => {
        if (row) { const g = row.parentElement; row.remove(); if (g && !g.querySelector('.lcm-pv')) g.remove(); }
      }, (er) => { if (row) row.style.opacity = ''; alert((er && er.message) || er); });
      return;
    }
    const cp = e.target.closest('.lcm-pill[data-lcm-copy]');
    if (cp) {
      e.preventDefault(); e.stopPropagation();
      const base = location.origin + location.pathname.replace(/[^/]*$/, '');
      const url = base + 'aprovar.html?t=' + encodeURIComponent(cp.dataset.lcmCopy);
      try { navigator.clipboard.writeText(url); } catch (er) { prompt('', url); }
      cp.textContent = t('copiado'); setTimeout(fecha, 800); return;
    }
    if (e.target.closest('.lcm-pv-a') || e.target.closest('.lcm-pill[data-pcl]')) { setTimeout(fecha, 0); return; }
    const xb = e.target.closest('[data-lcm-xml]');
    if (xb) {
      e.preventDefault(); e.stopPropagation();
      const caminho = xb.dataset.lcmXml, nome = caminho.split('/').pop();
      supabaseClient.storage.from('promob-xml').createSignedUrl(caminho, 600, { download: nome }).then((r) => {
        if (r.error || !r.data) throw r.error || new Error('?');
        const a = document.createElement('a'); a.href = r.data.signedUrl; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
        fecha();
      }).catch((er) => alert(t('xml_err') + ' ' + ((er && er.message) || er)));
      return;
    }
    const del = e.target.closest('[data-lcm-delimg]');
    if (del) {
      e.preventDefault(); e.stopPropagation();
      if (!confirm(t('apagar_q'))) return;
      const tb = del.closest('.lcm-tb'); if (tb) tb.style.opacity = '.35';
      LegnoGaleriaProjeto.apaga(del.dataset.pid, del.dataset.lcmDelimg).then(() => {
        if (tb) { const g = tb.parentElement; tb.remove(); if (g && !g.children.length) g.remove(); }
        try { if (typeof mpRender === 'function') mpRender(); } catch (er) { /* ok */ }
      }, (er) => { if (tb) tb.style.opacity = ''; alert(t('apagar_err') + ' ' + ((er && er.message) || er)); });
      return;
    }
    const tb = e.target.closest('.lcm-tb');
    if (tb) {
      e.preventDefault(); e.stopPropagation();
      fecha(); try { LegnoGaleriaProjeto.abrir(tb.dataset.lcmGal, tb.dataset.src); } catch (er) { /* sem galeria */ }
      return;
    }
    const i = e.target.closest('.lcm-i'); if (!i) return;
    // itens próprios deste menu
    if (i.dataset.lcmCopy) {
      e.preventDefault(); e.stopPropagation();
      const base = location.origin + location.pathname.replace(/[^/]*$/, '');
      const url = base + 'aprovar.html?t=' + encodeURIComponent(i.dataset.lcmCopy);
      try { navigator.clipboard.writeText(url); } catch (er) { prompt('', url); }
      const tx = i.querySelector('.lcm-tx'); if (tx) tx.textContent = t('copiado');
      setTimeout(fecha, 700); return;
    }
    if (i.dataset.lcmGal) {
      e.preventDefault(); e.stopPropagation();
      const img = document.querySelector('img.cx-pimg[data-pid="' + i.dataset.lcmGal + '"]');
      fecha(); try { LegnoGaleriaProjeto.abrir(i.dataset.lcmGal, img ? img.getAttribute('src') : null); } catch (er) { /* sem galeria */ }
      return;
    }
    if (i.dataset.lcmDoc) { e.preventDefault(); e.stopPropagation(); fecha(); if (typeof docOpen === 'function') docOpen(i.dataset.lcmDoc); return; }
    if (i.dataset.lcmIa) {
      e.preventDefault(); e.stopPropagation();
      const pid = i.dataset.lcmIa; fecha();
      const w = window.open('', '_blank');
      Promise.resolve(window.LegnoRenderIA && LegnoRenderIA.recordsHtml ? LegnoRenderIA.recordsHtml(pid) : '').then((h) => {
        if (!w) return;
        w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(t('ia_tit')) + '</title><style>body{font-family:Arial,sans-serif;max-width:820px;margin:30px auto;padding:0 18px;color:#2b2621}table{border-collapse:collapse;width:100%;margin:8px 0 14px}td{border-bottom:1px solid #eee;padding:7px 8px;font-size:13px;vertical-align:top}td:first-child{color:#7a7268;width:170px}.mono{font-family:monospace;font-size:11px;word-break:break-all}pre{white-space:pre-wrap;background:#f7f4ef;padding:12px;border-radius:8px;font-size:12px}h2{font-size:16px;margin-top:26px}</style></head><body>' + (h || '—') + '</body></html>');
        w.document.close();
      });
      return;
    }
    if (i.dataset.lcmAttachO) {
      e.preventDefault(); e.stopPropagation();
      const oid = i.dataset.lcmAttachO; fecha();
      const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true;
      inp.addEventListener('change', async () => {
        if (!inp.files || !inp.files.length) return;
        await docUploadFiles({ key: 'lco:' + oid, todos: [], lista: [], orders: [{ id: oid }], nome: '' }, 'other', Array.from(inp.files));
        try { if (typeof mpRender === 'function') mpRender(); } catch (er) { /* ok */ }
      });
      inp.click();
      return;
    }
    if (i.dataset.lcmAttach) {
      e.preventDefault(); e.stopPropagation();
      const pid = i.dataset.lcmAttach; fecha();
      const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true;
      inp.addEventListener('change', async () => {
        if (!inp.files || !inp.files.length) return;
        await docUploadFiles({ key: 'lc:' + pid, todos: [{ id: pid }], lista: [], orders: [], nome: '' }, 'reference', Array.from(inp.files));
        try { if (typeof mpRender === 'function') mpRender(); } catch (er) { /* ok */ }
      });
      inp.click();
      return;
    }
    // os demais (data-cx / data-pcl / link) seguem pro tratador de sempre; o menu fecha depois
    setTimeout(fecha, 0);
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecha(); });
  // ▶ Como funciona (vídeo da Central, no idioma da tela) — botão no topo da Central (portal-09)
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-cu-tut]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const tit = { pt: 'Central de Pedidos — como funciona', en: 'Order Center — how it works', es: 'Central de Pedidos — cómo funciona' }[lang()] || 'Order Center — how it works';
    // 03/12 (Matt: "esse botão não funciona"): mostra que está carregando e avisa se o vídeo não abrir
    const falha = { pt: 'Não consegui abrir o vídeo agora. Tente de novo em alguns segundos.', en: 'Could not open the video right now. Please try again in a few seconds.', es: 'No pude abrir el video ahora. Intenta de nuevo en unos segundos.' }[lang()] || 'Could not open the video right now.';
    if (!(window.LegnoBoasVindas && LegnoBoasVindas.abreVideoCentral)) { alert(falha); return; }
    if (b.dataset.busy) return;
    b.dataset.busy = '1'; b.style.opacity = '.6'; b.style.cursor = 'wait';
    Promise.resolve(LegnoBoasVindas.abreVideoCentral(tit)).then((ok) => { if (ok === false) alert(falha); }, () => alert(falha))
      .then(() => { delete b.dataset.busy; b.style.opacity = ''; b.style.cursor = ''; });
  });
  window.addEventListener('resize', fecha);
  document.addEventListener('scroll', (e) => { const p = document.getElementById('lcm-pop'); if (p && !p.contains(e.target)) fecha(); }, true);

  window.LegnoCartaoMenu = { acoes: {}, ico, t, css };
  css();
})();
