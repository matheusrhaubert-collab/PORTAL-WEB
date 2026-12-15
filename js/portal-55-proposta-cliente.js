// =============================================================================
// PROPOSTA DO CLIENTE + LINK DE APROVAÇÃO (2026-11-28, migration 356)
// =============================================================================
// Matt: "quero proposta cliente (na proposta cliente quero poder alterar os
// valores que o cliente quer). Quando clico em proposta, abre uma tela com o
// projeto ou com todos os projetos (se for uma pasta) com valor sugerido pro
// cliente e ao lado um box pra colocar valor manual; o que vale pra proposta e
// pro pedido é o valor manual (se não colocar nada, usar o sugerido)" +
// "botão enviar pro cliente, que manda um link para uma aprovação oficial do
// cliente... proposta completa, com valores e os termos de aceite, tipo um
// contrato... nome do vendedor e o nome da loja... com nome e aceite, esse
// documento deve estar disponível nesse quadro".
// Escolhas do Matt: valor manual REPARTIDO nos módulos; aceite = nome + concordo.
//
// - LegnoPropostaCliente.abrir({ pids, pasta, sugeridos, nomes, cliente, loja, vendedor })
//   janela: projeto(s) | sugerido | manual · cliente · idioma · Salvar / Gerar PDF / Enviar pro cliente.
//   Valor manual grava em user_projects.client_price (vale na Central também).
// - Enviar: gera a proposta de sempre (generateClientProposalPDF, portal-10, com
//   os manuais), sobe o PDF (bucket client-proposals) e cria o link
//   (RPC client_proposal_create) → aprovar.html?t=<token> (página pública).
// - LegnoPropostaCliente.docsHtml(pid): documentos no quadro do projeto
//   (cartão de etapas, portal-44): Proposta (PDF), situação do link, Aceite do cliente.
//
// Os termos do cliente são RASCUNHO feito pela IA a partir dos termos
// dealer→fábrica (order-terms.js). NÃO é conselho jurídico.
// =============================================================================
(function () {
  const TERMS_VERSION = 'cliente-2026-11-28';
  const VALIDADE_DIAS = 7; // padrão 7 dias (28/11, Matt); cada loja muda no My company › Proposta, e dá pra ajustar na janela antes de enviar

  const TXT = {
    pt: { titulo: 'Proposta do cliente', pasta: 'Pasta', proj: 'Projeto', sug: 'Valor sugerido', man: 'Valor manual', vale: 'Vale', total: 'Total',
      dica: 'Deixe em branco pra usar o sugerido. O valor manual vale pra proposta e pro pedido (é repartido nos módulos na proposta).',
      cliente: 'Nome do cliente', vend: 'Vendedor', novo_cli: '+ Novo cliente', c_email: 'E-mail do cliente', c_tel: 'Telefone', c_end: 'Endereço da obra', c_dica: 'O cliente confere e completa estes dados no link, na hora de aprovar.', validade: 'Validade (dias)', ate: 'válida até {d}', termos_de: 'Termos do link: {m}', m_padrao: 'padrão do portal', m_proprio: 'texto da loja', m_aprovacao: 'só aprovação do projeto', doc_alt: 'Alteração pedida', doc_rec: 'Recusada', motivo: 'Mensagem do cliente', idioma: 'Idioma da proposta e do link', salvar: 'Salvar', gerar: 'Gerar proposta (PDF)', enviar: 'Enviar pro cliente',
      fechar: 'Fechar', salvo: 'Valores salvos.', gerando: 'Gerando a proposta… (a tela de trás pisca enquanto os projetos são lidos)', pdf_ok: 'Proposta gerada e baixada (veja a pasta Downloads). Ela também fica nos documentos do card.', subindo: 'Subindo o PDF…', criando: 'Criando o link…',
      link_ok: 'Link de aprovação pronto. Mande pro cliente:', copiar: 'Copiar link', copiado: 'Copiado!', whats: 'WhatsApp', email: 'E-mail', abrir: 'Abrir',
      need356: 'Falta rodar a migration 356 no Supabase (proposta do cliente).', erro: 'Não deu: ',
      st_env: 'Novo · proposta enviada', st_ok: 'Proposta aprovada', st_alt: 'Alteração pedida', st_rec: 'Proposta recusada', st_venc: 'Proposta vencida', doc_prop: 'Proposta (PDF)', doc_env: 'Link enviado', doc_vista: 'Vista pelo cliente', doc_aceite: 'Aceite do cliente', doc_venc: 'Link vencido', doc_link: 'Copiar link',
      doc_btn: 'Proposta', msg: 'Olá {c}! Segue a proposta de {l} para sua aprovação: {u}', assunto: 'Proposta para aprovação — {l}',
      rec: 'Aceite da proposta pelo cliente', quem: 'Assinado por', quando: 'Data e hora (servidor)', ip: 'IP', nav: 'Navegador', hash: 'Impressão digital do texto (SHA-256)', valores: 'Valores aceitos', imprimir: 'Imprimir' },
    en: { titulo: 'Client proposal', pasta: 'Folder', proj: 'Project', sug: 'Suggested price', man: 'Manual price', vale: 'Final', total: 'Total',
      dica: 'Leave blank to use the suggested price. The manual price is used in the proposal and the order (spread across the modules in the proposal).',
      cliente: 'Client name', vend: 'Salesperson', novo_cli: '+ New client', c_email: 'Client email', c_tel: 'Phone', c_end: 'Job site address', c_dica: 'The client checks and completes these details on the link when approving.', validade: 'Valid for (days)', ate: 'valid until {d}', termos_de: 'Link terms: {m}', m_padrao: 'portal standard', m_proprio: 'store text', m_aprovacao: 'project approval only', doc_alt: 'Changes requested', doc_rec: 'Declined', motivo: 'Client message', idioma: 'Proposal and link language', salvar: 'Save', gerar: 'Generate proposal (PDF)', enviar: 'Send to client',
      fechar: 'Close', salvo: 'Prices saved.', gerando: 'Generating the proposal… (the screen behind flickers while projects are read)', pdf_ok: 'Proposal generated and downloaded (check your Downloads folder). It is also saved in the card documents.', subindo: 'Uploading the PDF…', criando: 'Creating the link…',
      link_ok: 'Approval link ready. Send it to the client:', copiar: 'Copy link', copiado: 'Copied!', whats: 'WhatsApp', email: 'Email', abrir: 'Open',
      need356: 'Migration 356 must be run in Supabase (client proposal).', erro: 'Could not: ',
      st_env: 'New · proposal sent', st_ok: 'Proposal approved', st_alt: 'Changes requested', st_rec: 'Proposal declined', st_venc: 'Proposal expired', doc_prop: 'Proposal (PDF)', doc_env: 'Link sent', doc_vista: 'Viewed by client', doc_aceite: 'Client acceptance', doc_venc: 'Link expired', doc_link: 'Copy link',
      doc_btn: 'Proposal', msg: 'Hi {c}! Here is the proposal from {l} for your approval: {u}', assunto: 'Proposal for approval — {l}',
      rec: 'Client acceptance of the proposal', quem: 'Signed by', quando: 'Date and time (server)', ip: 'IP', nav: 'Browser', hash: 'Text fingerprint (SHA-256)', valores: 'Accepted prices', imprimir: 'Print' },
    es: { titulo: 'Propuesta del cliente', pasta: 'Carpeta', proj: 'Proyecto', sug: 'Precio sugerido', man: 'Precio manual', vale: 'Final', total: 'Total',
      dica: 'Déjalo en blanco para usar el sugerido. El precio manual vale para la propuesta y el pedido (se reparte entre los módulos).',
      cliente: 'Nombre del cliente', vend: 'Vendedor', novo_cli: '+ Nuevo cliente', c_email: 'Correo del cliente', c_tel: 'Teléfono', c_end: 'Dirección de la obra', c_dica: 'El cliente revisa y completa estos datos en el enlace al aprobar.', validade: 'Validez (días)', ate: 'válida hasta {d}', termos_de: 'Términos del enlace: {m}', m_padrao: 'estándar del portal', m_proprio: 'texto de la tienda', m_aprovacao: 'solo aprobación del proyecto', doc_alt: 'Cambios pedidos', doc_rec: 'Rechazada', motivo: 'Mensaje del cliente', idioma: 'Idioma de la propuesta y del enlace', salvar: 'Guardar', gerar: 'Generar propuesta (PDF)', enviar: 'Enviar al cliente',
      fechar: 'Cerrar', salvo: 'Precios guardados.', gerando: 'Generando la propuesta… (la pantalla de atrás parpadea mientras se leen los proyectos)', pdf_ok: 'Propuesta generada y descargada (revisa la carpeta Descargas). También queda en los documentos de la tarjeta.', subindo: 'Subiendo el PDF…', criando: 'Creando el enlace…',
      link_ok: 'Enlace de aprobación listo. Envíalo al cliente:', copiar: 'Copiar enlace', copiado: '¡Copiado!', whats: 'WhatsApp', email: 'Correo', abrir: 'Abrir',
      need356: 'Falta ejecutar la migration 356 en Supabase (propuesta del cliente).', erro: 'No se pudo: ',
      st_env: 'Nuevo · propuesta enviada', st_ok: 'Propuesta aprobada', st_alt: 'Cambios pedidos', st_rec: 'Propuesta rechazada', st_venc: 'Propuesta vencida', doc_prop: 'Propuesta (PDF)', doc_env: 'Enlace enviado', doc_vista: 'Vista por el cliente', doc_aceite: 'Aceptación del cliente', doc_venc: 'Enlace vencido', doc_link: 'Copiar enlace',
      doc_btn: 'Propuesta', msg: '¡Hola {c}! Aquí está la propuesta de {l} para tu aprobación: {u}', assunto: 'Propuesta para aprobación — {l}',
      rec: 'Aceptación de la propuesta por el cliente', quem: 'Firmado por', quando: 'Fecha y hora (servidor)', ip: 'IP', nav: 'Navegador', hash: 'Huella del texto (SHA-256)', valores: 'Precios aceptados', imprimir: 'Imprimir' }
  };
  function lang() { try { const l = (typeof I18n !== 'undefined' && I18n.getLanguage) ? I18n.getLanguage() : 'pt'; return TXT[l] ? l : 'en'; } catch (e) { return 'en'; } }
  function t(k, v) { let s = (TXT[lang()] || TXT.en)[k] || TXT.en[k] || k; if (v) Object.keys(v).forEach((x) => { s = s.split('{' + x + '}').join(v[x]); }); return s; }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (v) => (typeof formatMoney === 'function' ? formatMoney(Number(v) || 0) : '$' + (Number(v) || 0).toFixed(2));

  // ---------- termos do cliente (loja → cliente final) ----------
  const TERMOS = {
    en: { title: 'Proposal Acceptance — Terms and Conditions', clauses: [
      ['Parties', 'SELLER: {loja} (the "Store"), represented by its salesperson {vendedor}. BUYER: {cliente} (the "Client"). This agreement is between the Store and the Client only. The cabinets are manufactured by an independent supplier of the Store, which is not a party to this agreement.'],
      ['What is included', 'This proposal covers ONLY the cabinets, panels and components listed in it, at the prices shown. Anything not listed — such as installation, countertops and stone, appliances, plumbing, electrical, lighting, decoration or construction work — is NOT included, unless the Store confirms it in writing.'],
      ['Design and measurements', 'The cabinets will be manufactured exactly as shown in this proposal (modules, dimensions, colors and positions). By accepting, the Client confirms the layout, dimensions and finishes. Changes after acceptance are a new order and may change price and lead time.'],
      ['Images and colors', 'Renders and images, including AI-generated images, are illustrative only. Actual colors and finishes may vary slightly from screens, renders and samples. The drawings and the list of modules in the proposal are what will be produced.'],
      ['Price, payment and validity', 'Prices are those in this proposal and are valid until the date shown. Payment terms, deposits and delivery conditions are those agreed with the Store. Production starts only after the Client\'s acceptance and the payment required by the Store.'],
      ['Lead time', 'Lead times are ESTIMATES and start after acceptance and payment. Delays in materials, manufacturing or transport may occur and do not entitle the Client to cancel the order.'],
      ['Defects', 'Manufacturing defects must be reported to the Store, which will handle the replacement of the affected part. Installation, assembly and adjustments are handled as agreed between the Store and the Client.'],
      ['Acceptance', 'By typing their full name and checking the acceptance box, the Client confirms they have read and agree to this proposal and these terms, and that this electronic acceptance (typed name, date, time and access data) has the same value as a handwritten signature. This agreement is governed by the laws of the state where the Store is located.']] },
    es: { title: 'Aceptación de la propuesta — Términos y condiciones', clauses: [
      ['Partes', 'VENDEDOR: {loja} (la "Tienda"), representada por su vendedor {vendedor}. COMPRADOR: {cliente} (el "Cliente"). Este acuerdo es solo entre la Tienda y el Cliente. Los gabinetes los fabrica un proveedor independiente de la Tienda, que no es parte de este acuerdo.'],
      ['Qué incluye', 'Esta propuesta cubre SOLO los gabinetes, paneles y componentes listados en ella, a los precios indicados. Lo que no esté listado — instalación, encimeras y piedra, electrodomésticos, plomería, electricidad, iluminación, decoración u obra — NO está incluido, salvo que la Tienda lo confirme por escrito.'],
      ['Diseño y medidas', 'Los gabinetes se fabricarán exactamente como en esta propuesta (módulos, medidas, colores y posiciones). Al aceptar, el Cliente confirma el diseño, las medidas y los acabados. Cambios después de la aceptación son un pedido nuevo y pueden cambiar precio y plazo.'],
      ['Imágenes y colores', 'Los renders e imágenes, incluidas las generadas por IA, son solo ilustrativos. Los colores y acabados reales pueden variar levemente. Lo que se fabrica son los dibujos y la lista de módulos de la propuesta.'],
      ['Precio, pago y validez', 'Los precios son los de esta propuesta y valen hasta la fecha indicada. Las condiciones de pago, anticipo y entrega son las acordadas con la Tienda. La producción empieza solo después de la aceptación y del pago requerido por la Tienda.'],
      ['Plazo', 'Los plazos son ESTIMADOS y cuentan desde la aceptación y el pago. Puede haber atrasos en materiales, fabricación o transporte, que no dan derecho a cancelar el pedido.'],
      ['Defectos', 'Los defectos de fabricación se informan a la Tienda, que gestiona el reemplazo de la pieza afectada. Instalación, montaje y ajustes según lo acordado entre la Tienda y el Cliente.'],
      ['Aceptación', 'Al escribir su nombre completo y marcar la casilla, el Cliente confirma que leyó y acepta esta propuesta y estos términos, y que esta aceptación electrónica (nombre, fecha, hora y datos de acceso) tiene el mismo valor que una firma. Rigen las leyes del estado donde está la Tienda.']] },
    pt: { title: 'Aceite da proposta — Termos e condições', clauses: [
      ['Partes', 'VENDEDOR: {loja} (a "Loja"), representada pelo vendedor {vendedor}. COMPRADOR: {cliente} (o "Cliente"). Este acordo é somente entre a Loja e o Cliente. Os móveis são fabricados por um fornecedor independente da Loja, que não é parte deste acordo.'],
      ['O que está incluso', 'Esta proposta cobre SOMENTE os gabinetes, painéis e componentes listados nela, pelos valores indicados. O que não estiver listado — instalação, bancadas e pedras, eletrodomésticos, hidráulica, elétrica, iluminação, decoração ou obra — NÃO está incluso, a não ser que a Loja confirme por escrito.'],
      ['Projeto e medidas', 'Os móveis serão fabricados exatamente como nesta proposta (módulos, medidas, cores e posições). Ao aceitar, o Cliente confirma o projeto, as medidas e os acabamentos. Mudanças depois do aceite são um novo pedido e podem mudar valor e prazo.'],
      ['Imagens e cores', 'Renders e imagens, inclusive as geradas por IA, são apenas ilustrativos. As cores e acabamentos reais podem variar um pouco. O que é produzido são os desenhos e a lista de módulos da proposta.'],
      ['Valor, pagamento e validade', 'Os valores são os desta proposta e valem até a data indicada. Condições de pagamento, entrada e entrega são as combinadas com a Loja. A produção só começa depois do aceite do Cliente e do pagamento exigido pela Loja.'],
      ['Prazo', 'Os prazos são ESTIMADOS e contam a partir do aceite e do pagamento. Pode haver atraso de material, fabricação ou transporte, o que não dá direito a cancelar o pedido.'],
      ['Defeitos', 'Defeitos de fabricação devem ser informados à Loja, que cuida da troca da peça afetada. Instalação, montagem e ajustes conforme combinado entre a Loja e o Cliente.'],
      ['Aceite', 'Ao digitar o nome completo e marcar o aceite, o Cliente confirma que leu e concorda com esta proposta e estes termos, e que este aceite eletrônico (nome digitado, data, hora e dados de acesso) tem o mesmo valor de uma assinatura. Valem as leis do estado onde fica a Loja.']] }
  };
  // Cláusula fixa que a loja NÃO tira (protege a fábrica): fornecedor independente.
  const FIXA = {
    en: 'The cabinets are manufactured by an independent supplier of the Store, which is not a party to this agreement and has no obligation to the Client.',
    es: 'Los gabinetes los fabrica un proveedor independiente de la Tienda, que no es parte de este acuerdo ni tiene obligaciones con el Cliente.',
    pt: 'Os móveis são fabricados por um fornecedor independente da Loja, que não é parte deste acordo e não tem obrigação com o Cliente.'
  };
  const SO_APROVACAO = {
    en: 'PROJECT APPROVAL\n\nSELLER: {loja}, salesperson {vendedor}. CLIENT: {cliente}.\n\nBy approving, the Client confirms the design, dimensions, finishes and prices shown in this proposal. Commercial terms (payment, delivery, installation and warranty) are those of the Store\'s own agreement with the Client. Renders and AI images are illustrative only.',
    es: 'APROBACIÓN DEL PROYECTO\n\nVENDEDOR: {loja}, vendedor {vendedor}. CLIENTE: {cliente}.\n\nAl aprobar, el Cliente confirma el diseño, las medidas, los acabados y los precios de esta propuesta. Las condiciones comerciales (pago, entrega, instalación y garantía) son las del contrato propio de la Tienda con el Cliente. Los renders e imágenes de IA son ilustrativos.',
    pt: 'APROVAÇÃO DO PROJETO\n\nVENDEDOR: {loja}, vendedor {vendedor}. CLIENTE: {cliente}.\n\nAo aprovar, o Cliente confirma o projeto, as medidas, os acabamentos e os valores desta proposta. As condições comerciais (pagamento, entrega, instalação e garantia) são as do contrato próprio da Loja com o Cliente. Renders e imagens de IA são apenas ilustrativos.'
  };
  function termosParaEnvio(l, dados, cfg) {
    const sub = (x) => String(x || '').replace(/\{loja\}/g, dados.loja || '—').replace(/\{vendedor\}/g, dados.vendedor || '—').replace(/\{cliente\}/g, dados.cliente || '—');
    const modo = (cfg && cfg.terms_mode) || 'padrao';
    if (modo === 'proprio' && cfg.terms_text && cfg.terms_text.trim().length > 50) return sub(cfg.terms_text.trim()) + '\n\n' + (FIXA[l] || FIXA.en);
    if (modo === 'aprovacao') return sub(SO_APROVACAO[l] || SO_APROVACAO.en) + '\n\n' + (FIXA[l] || FIXA.en);
    return termosTexto(l, dados);
  }
  function termosTexto(l, dados) {
    const T = TERMOS[l] || TERMOS.en;
    const sub = (s) => s.replace(/\{loja\}/g, dados.loja || '—').replace(/\{vendedor\}/g, dados.vendedor || '—').replace(/\{cliente\}/g, dados.cliente || '—');
    return T.title + '\n\n' + T.clauses.map((c, i) => (i + 1) + '. ' + c[0].toUpperCase() + '\n' + sub(c[1])).join('\n\n');
  }

  // ---------- janela ----------
  let st = null; // { pids, pasta, nomes, sugeridos, rows, loja, vendedor }
  function css() {
    if (document.getElementById('pcl-css')) return;
    const s = document.createElement('style'); s.id = 'pcl-css';
    s.textContent = `
#pcl{position:fixed;inset:0;z-index:10070;background:rgba(20,18,16,.55);display:flex;align-items:center;justify-content:center;padding:16px}
#pcl .pcl-box{background:#fff;border-radius:14px;width:100%;max-width:780px;max-height:92vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.3);padding:22px 24px;font-family:inherit;color:#2b2621}
#pcl h3{margin:0 0 2px;font-size:18px}#pcl .pcl-sub{color:#7a7268;font-size:12.5px;margin-bottom:14px}
#pcl table{width:100%;border-collapse:collapse;font-size:13px}#pcl th{text-align:left;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#8a8073;padding:6px 8px;border-bottom:1px solid #e8e2d8}
#pcl td{padding:8px;border-bottom:1px solid #f0ebe3;vertical-align:middle}#pcl td.r,#pcl th.r{text-align:right}
#pcl .pcl-in{width:130px;padding:7px 9px;border:1.5px solid #d8d0c3;border-radius:8px;font:inherit;font-size:14px;text-align:right}
#pcl .pcl-in:focus{outline:none;border-color:#2b2621}
#pcl tfoot td{font-weight:700;font-size:14px;border-bottom:0}
#pcl .pcl-dica{font-size:12px;color:#8a8073;margin:8px 0 14px}
#pcl .pcl-row{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px}#pcl .pcl-row label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;color:#5c564d;flex:1 1 220px}
#pcl .pcl-row input,#pcl .pcl-row select{padding:8px 10px;border:1.5px solid #d8d0c3;border-radius:8px;font:inherit;font-size:14px}
#pcl .pcl-acts{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#pcl .pcl-b{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;vertical-align:middle;margin:0;text-decoration:none;line-height:1;height:36px;padding:0 16px;border-radius:8px;border:1.5px solid #d8d0c3;background:#fff;color:#2b2621;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
#pcl .pcl-b.pri{background:#2b2621;color:#fff;border-color:#2b2621}#pcl .pcl-b.go{background:#1f7a4d;color:#fff;border-color:#1f7a4d}#pcl .pcl-b:disabled{opacity:.45;cursor:default}
#pcl .pcl-msg{font-size:13px;margin-top:10px;min-height:18px}
#pcl .pcl-link{margin-top:14px;padding:14px;border-radius:10px;background:#eef6ef;border:1px solid #bcdcc4}
#pcl .pcl-link input{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #bcdcc4;border-radius:8px;font:inherit;font-size:13px;margin:8px 0}
.pcl-docs{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.pcl-chip{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 10px;border-radius:13px;font-size:11.5px;font-weight:600;border:1px solid #e0d9cd;background:#fff;color:#3d3730;text-decoration:none;cursor:pointer;white-space:nowrap}
.mp-chip.st-lost{background:#f8e3e0;color:#9a2b1e}.mp-chip.st-draft{background:#eeeae4;color:#6b6259}
.pcl-chip.ok{background:#e3f1e6;border-color:#bcdcc4;color:#2f6b3a}.pcl-chip.wait{background:#fbefdc;border-color:#f0d9b0;color:#8a5a14}.pcl-chip.off{color:#9a9186}`;
    document.head.appendChild(s);
  }
  function fecha() { const m = document.getElementById('pcl'); if (m) m.remove(); }
  function valoresDaTela() {
    const m = {};
    document.querySelectorAll('#pcl .pcl-in').forEach((i) => { const v = parseFloat(String(i.value).replace(/[^0-9.]/g, '')); m[i.dataset.pid] = v > 0 ? Math.round(v * 100) / 100 : null; });
    return m;
  }
  function recalcula() {
    const m = valoresDaTela(); let tot = 0;
    st.pids.forEach((pid) => {
      const v = m[pid] != null ? m[pid] : (Number(st.sugeridos[pid]) || 0);
      tot += v;
      const c = document.querySelector('#pcl [data-vale="' + pid + '"]'); if (c) c.textContent = money(v);
    });
    const tt = document.getElementById('pcl-tot'); if (tt) tt.textContent = money(tot);
    return { m, tot };
  }
  function msg(txt, cor) { const e = document.getElementById('pcl-msg'); if (e) { e.textContent = txt || ''; e.style.color = cor || '#6b6259'; } }
  function trava(on) { const ov = document.getElementById('pcl'); if (ov) ov.style.background = on ? 'rgba(20,18,16,.96)' : ''; document.querySelectorAll('#pcl .pcl-b').forEach((b) => { if (b.dataset.a !== 'fechar') b.disabled = on; }); }

  // Equipe da loja (account_team, migration 308) → opções do dropdown de vendedor.
  // Nome: o mesmo que a Central mostra (cxState.scope.nomes); sem nome, o e-mail.
  async function carregaVendedores() {
    const sel = document.getElementById('pcl-vend'); if (!sel) return;
    try {
      const card = await supabaseClient.rpc('my_account_card');
      const cd = card.data && (Array.isArray(card.data) ? (card.data[0] || {}) : card.data);
      const conta = cd && cd.id;
      // vendedor logado vê só ele mesmo (28/11, Matt); dono/gerente/financeiro/admin veem a equipe toda
      const eu = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : null;
      const soEu = !!(cd && cd.role === 'seller' && !(typeof cxAdmin === 'function' && cxAdmin()));
      const tm = await supabaseClient.rpc('account_team', conta ? { p_account: conta } : {});
      if (tm.error) throw tm.error;
      const nomes = (typeof cxState !== 'undefined' && cxState.scope && cxState.scope.nomes) || {};
      const lista = [];
      (tm.data || []).filter((x) => x.active !== false && (!conta || x.account_id === conta) && (!soEu || x.user_id === eu)).forEach((x) => {
        const n = String(nomes[x.user_id] || x.email || '').trim();
        if (n && lista.indexOf(n) < 0) lista.push(n);
      });
      if (soEu && lista.length) { st.vendedor = lista[0]; sel.disabled = lista.length < 2; }
      if (!soEu && st.vendedor && lista.indexOf(st.vendedor) < 0) lista.unshift(st.vendedor);
      if (!lista.length) return;
      sel.innerHTML = lista.map((n) => '<option' + (n === st.vendedor ? ' selected' : '') + '>' + esc(n) + '</option>').join('');
      if (!st.vendedor) st.vendedor = sel.value;
    } catch (e) { console.warn('[proposta] vendedores', e); }
  }
  async function abrir(o) {
    css();
    st = { pids: (o.pids || []).filter(Boolean), pasta: o.pasta || null, nomes: o.nomes || {}, sugeridos: o.sugeridos || {}, loja: o.loja || '', vendedor: o.vendedor || '', cliente: o.cliente || '' };
    if (!st.pids.length) return;
    fecha();
    const m = document.createElement('div'); m.id = 'pcl';
    m.innerHTML = '<div class="pcl-box"><h3>' + esc(t('titulo')) + '</h3><div class="pcl-sub" id="pcl-sub"></div><div id="pcl-tab">…</div>'
      + '<div class="pcl-dica">' + esc(t('dica')) + '</div>'
      // 28/11 (Matt): vendedor num dropdown com a equipe da loja + botão Novo cliente
      + '<div class="pcl-row" style="align-items:flex-end"><label>' + esc(t('vend')) + '<select id="pcl-vend"><option>' + esc(st.vendedor || '—') + '</option></select></label>'
      + '<button type="button" class="pcl-b" data-a="detcli" style="flex:0 0 auto;height:38px">' + esc(DC().botao) + '</button>'
      + '<button type="button" class="pcl-b" data-a="novocli" style="flex:0 0 auto;height:38px">' + esc(t('novo_cli')) + '</button></div>'
      + '<div class="pcl-row"><label>' + esc(t('cliente')) + '<input id="pcl-cli" type="text" autocomplete="off" value="' + esc(st.cliente) + '"></label>'
      + '<label>' + esc(t('c_email')) + '<input id="pcl-mail" type="email" autocomplete="off"></label></div>'
      + '<div class="pcl-row"><label>' + esc(t('c_tel')) + '<input id="pcl-tel" type="tel" autocomplete="off"></label>'
      + '<label style="flex-basis:340px">' + esc(t('c_end')) + '<input id="pcl-end" type="text" autocomplete="off"></label></div>'
      + '<div class="pcl-dica" style="margin-top:-6px">' + esc(t('c_dica')) + '</div>'
      + '<div class="pcl-row"><label style="flex:0 0 200px">' + esc(t('validade')) + '<input id="pcl-dias" type="number" min="1" max="90" value="' + VALIDADE_DIAS + '"><small id="pcl-ate" style="font-weight:400;color:#8a8073"></small></label>'
      + '<label>' + esc(t('idioma')) + '<select id="pcl-lang" title="Idioma da proposta (PDF) e do link"><option value="en">English</option><option value="es">Español</option><option value="pt">Português</option></select></label></div>'
      + '<div class="pcl-acts"><button class="pcl-b" data-a="salvar">' + esc(t('salvar')) + '</button><button class="pcl-b" data-a="gerar">' + esc(t('gerar')) + '</button>'
      + '<button class="pcl-b go" data-a="enviar">' + esc(t('enviar')) + '</button><span style="flex:1"></span><button class="pcl-b" data-a="fechar">' + esc(t('fechar')) + '</button></div>'
      + '<div class="pcl-msg" id="pcl-msg"></div><div id="pcl-link"></div></div>';
    document.body.appendChild(m);
    m.querySelector('#pcl-dias').addEventListener('input', mostraAte);
    m.querySelector('#pcl-vend').addEventListener('change', (e) => { st.vendedor = e.target.value; m.querySelector('#pcl-sub').textContent = [st.pasta ? t('pasta') + ': ' + st.pasta : '', st.loja, st.vendedor].filter(Boolean).join(' · '); });
    carregaVendedores();
    m.querySelector('#pcl-sub').textContent = [st.pasta ? t('pasta') + ': ' + st.pasta : '', st.loja, st.vendedor].filter(Boolean).join(' · ');
    m.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('.pcl-b'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'fechar') return fecha();
      if (a === 'novocli') { ['pcl-cli', 'pcl-mail', 'pcl-tel', 'pcl-end'].forEach((id) => { const i = document.getElementById(id); if (i) i.value = ''; }); const c = document.getElementById('pcl-cli'); if (c) c.focus(); return; }
      if (a === 'detcli') return detalhesCliente();
      if (a === 'salvar') return salvar(true);
      if (a === 'gerar') return gerar(false);
      if (a === 'enviar') return gerar(true);
      if (a === 'copiar') { const i = document.getElementById('pcl-url'); i.select(); try { navigator.clipboard.writeText(i.value); } catch (er) { document.execCommand('copy'); } b.textContent = t('copiado'); }
    });
    // projetos (linha completa: o gerador da proposta abre cada um no editor)
    try {
      const r = await supabaseClient.from('user_projects').select('*').in('id', st.pids);
      if (r.error) throw r.error;
      st.rows = r.data || [];
    } catch (e) { msg(t('erro') + (e.message || e), '#8a3b2e'); return; }
    st.rows.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true }));
    st.pids = st.rows.map((r) => r.id);
    const ci = (st.rows.find((r) => r.client_info) || {}).client_info || {};
    const pf = (id, v) => { const el = document.getElementById(id); if (el && !el.value && v) el.value = v; };
    pf('pcl-cli', ci.name); pf('pcl-mail', ci.email); pf('pcl-tel', ci.phone); pf('pcl-end', ci.address);
    // idioma e vendedor salvos (12/12)
    if (ci._lang) { const ls = document.getElementById('pcl-lang'); if (ls && [...ls.options].some((o) => o.value === ci._lang)) ls.value = ci._lang; }
    if (ci._seller) {
      st.vendedor = ci._seller;
      const vs = document.getElementById('pcl-vend');
      if (vs) {
        if (![...vs.options].some((o) => o.value === ci._seller || o.text === ci._seller)) vs.insertAdjacentHTML('afterbegin', '<option>' + esc(ci._seller) + '</option>');
        vs.value = ci._seller;
      }
    }
    // configuração da loja (My company › Proposta): validade padrão e termos
    st.cfg = { valid_days: VALIDADE_DIAS, terms_mode: 'padrao' };
    try {
      const acc = (st.rows.find((r) => r.account_id) || {}).account_id || null;
      const c = await supabaseClient.rpc('client_proposal_settings_get', { p_account: acc });
      if (!c.error && c.data) st.cfg = c.data;
    } catch (e) { /* sem a 356: padrão */ }
    const dEl = document.getElementById('pcl-dias'); if (dEl) dEl.value = Number(ci._valid_days) || st.cfg.valid_days || VALIDADE_DIAS;
    const sub0 = document.getElementById('pcl-sub');
    if (sub0) sub0.textContent += (sub0.textContent ? ' · ' : '') + t('termos_de', { m: t('m_' + (st.cfg.terms_mode || 'padrao')) });
    mostraAte();
    const temCol = st.rows.length && Object.prototype.hasOwnProperty.call(st.rows[0], 'client_price');
    st.temCol = temCol;
    document.getElementById('pcl-tab').innerHTML = '<table><thead><tr><th>' + esc(t('proj')) + '</th><th class="r">' + esc(t('sug')) + '</th><th class="r">' + esc(t('man')) + '</th><th class="r">' + esc(t('vale')) + '</th></tr></thead><tbody>'
      + st.rows.map((r) => {
        if (st.sugeridos[r.id] == null) st.sugeridos[r.id] = Number(r.cached_value_usd) || 0;
        const man = r.client_price != null ? Number(r.client_price) : '';
        return '<tr><td>' + esc(r.name || st.nomes[r.id] || '—') + '</td><td class="r">' + esc(money(st.sugeridos[r.id])) + '</td>'
          + '<td class="r"><input class="pcl-in" inputmode="decimal" data-pid="' + esc(r.id) + '" placeholder="' + esc(money(st.sugeridos[r.id])) + '" value="' + esc(man === '' ? '' : man.toFixed(2)) + '"></td>'
          + '<td class="r" data-vale="' + esc(r.id) + '"></td></tr>';
      }).join('') + '</tbody><tfoot><tr><td colspan="3">' + esc(t('total')) + '</td><td class="r" id="pcl-tot"></td></tr></tfoot></table>';
    document.querySelectorAll('#pcl .pcl-in').forEach((i) => i.addEventListener('input', recalcula));
    if (!temCol) msg(t('need356'), '#8a3b2e');
    recalcula();
  }

  // ---------- DETALHES DO CLIENTE (12/12, Matt: "coloca uma opção pra ver
  // detalhes do cliente") — ficha com os dados do cliente e o histórico das
  // propostas destes projetos (client_proposals): enviada, vista, aceita (nome
  // assinado, IP), alteração/recusa (mensagem) e os dados que o CLIENTE
  // confirmou no aceite (client_confirmed), com "Usar estes dados".
  const DCT = {
    pt: { botao: 'Ver detalhes do cliente', tit: 'Detalhes do cliente', dados: 'Dados nesta proposta', hist: 'Propostas enviadas', nenhuma: 'Nenhuma proposta enviada ainda para estes projetos.',
      nome: 'Nome', email: 'E-mail', tel: 'Telefone', end: 'Endereço da obra', enviada: 'Enviada', validade: 'Válida até', total: 'Total', vista: 'Vista pelo cliente', nao_vista: 'Ainda não aberta',
      sent: 'Enviada', accepted: 'Aceita', changes: 'Pediu alteração', declined: 'Recusada', canceled: 'Cancelada', expirada: 'Vencida',
      assinou: 'Assinado por', ip: 'IP', msg: 'Mensagem do cliente', confirmados: 'Dados confirmados pelo cliente no aceite', usar: 'Usar estes dados', pdf: 'Abrir PDF', link: 'Abrir link', vendedor: 'Vendedor', fechar: 'Fechar', vazio: '—' },
    en: { botao: 'Client details', tit: 'Client details', dados: 'Details in this proposal', hist: 'Proposals sent', nenhuma: 'No proposal sent yet for these projects.',
      nome: 'Name', email: 'Email', tel: 'Phone', end: 'Job site address', enviada: 'Sent', validade: 'Valid until', total: 'Total', vista: 'Viewed by client', nao_vista: 'Not opened yet',
      sent: 'Sent', accepted: 'Accepted', changes: 'Changes requested', declined: 'Declined', canceled: 'Canceled', expirada: 'Expired',
      assinou: 'Signed by', ip: 'IP', msg: 'Client message', confirmados: 'Details confirmed by the client on acceptance', usar: 'Use these details', pdf: 'Open PDF', link: 'Open link', vendedor: 'Salesperson', fechar: 'Close', vazio: '—' },
    es: { botao: 'Ver detalles del cliente', tit: 'Detalles del cliente', dados: 'Datos en esta propuesta', hist: 'Propuestas enviadas', nenhuma: 'Aún no se envió ninguna propuesta para estos proyectos.',
      nome: 'Nombre', email: 'Correo', tel: 'Teléfono', end: 'Dirección de la obra', enviada: 'Enviada', validade: 'Válida hasta', total: 'Total', vista: 'Vista por el cliente', nao_vista: 'Aún no abierta',
      sent: 'Enviada', accepted: 'Aceptada', changes: 'Pidió cambios', declined: 'Rechazada', canceled: 'Cancelada', expirada: 'Vencida',
      assinou: 'Firmado por', ip: 'IP', msg: 'Mensaje del cliente', confirmados: 'Datos confirmados por el cliente al aceptar', usar: 'Usar estos datos', pdf: 'Abrir PDF', link: 'Abrir enlace', vendedor: 'Vendedor', fechar: 'Cerrar', vazio: '—' }
  };
  function DC() { let l = 'en'; try { l = (window.I18n && I18n.getLanguage && I18n.getLanguage()) || 'en'; } catch (e) { /* en */ } return DCT[l] || DCT.en; }
  async function detalhesCliente() {
    const d = DC();
    const velho = document.getElementById('pcl-det'); if (velho) velho.remove();
    if (!document.getElementById('pcl-det-css')) {
      const c = document.createElement('style'); c.id = 'pcl-det-css';
      c.textContent = '#pcl-det{position:fixed;inset:0;z-index:100001;background:rgba(20,16,12,.45);display:flex;align-items:center;justify-content:center;padding:16px}'
        + '#pcl-det .pd-box{background:#fff;border-radius:12px;width:min(620px,96vw);max-height:90vh;overflow:auto;padding:18px 20px;font:13px/1.45 system-ui,sans-serif;color:#2b2520;box-shadow:0 14px 44px rgba(0,0,0,.28)}'
        + '#pcl-det h3{margin:0 0 10px;font-size:17px}#pcl-det h4{margin:14px 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#7a5a32;border-bottom:1px solid #ece5db;padding-bottom:3px}'
        + '#pcl-det dl{display:grid;grid-template-columns:150px 1fr;gap:3px 10px;margin:0}#pcl-det dt{color:#7a7065}#pcl-det dd{margin:0;font-weight:600;word-break:break-word}'
        + '#pcl-det .pd-prop{border:1px solid #ece5db;border-radius:8px;padding:9px 11px;margin:8px 0}#pcl-det .pd-top{display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:6px}'
        + '#pcl-det .pd-st{font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:10px;background:#f1ece4;color:#5a4632}#pcl-det .pd-st.accepted{background:#e3f1e5;color:#2f6b3a}#pcl-det .pd-st.changes{background:#fff1dd;color:#9a5b13}#pcl-det .pd-st.declined,#pcl-det .pd-st.expirada{background:#f8e3e0;color:#9a2b1e}'
        + '#pcl-det .pd-conf{background:#f6faf6;border-radius:6px;padding:7px 9px;margin-top:6px}#pcl-det .pd-note{background:#fff7ed;border-radius:6px;padding:7px 9px;margin-top:6px;white-space:pre-wrap}'
        + '#pcl-det a{color:#5a4632;font-weight:600;margin-right:12px}#pcl-det button{background:#5a4632;color:#fff;border:0;border-radius:6px;padding:6px 12px;cursor:pointer;font-weight:600}#pcl-det button.sec{background:#ece5db;color:#2b2520}'
        + '#pcl-det .pd-bts{display:flex;justify-content:flex-end;margin-top:12px}';
      document.head.appendChild(c);
    }
    const ov = document.createElement('div'); ov.id = 'pcl-det';
    const cli = dadosCliente();
    const vz = (v) => esc(v || d.vazio);
    const dados = (o) => '<dl><dt>' + esc(d.nome) + '</dt><dd>' + vz(o.name) + '</dd><dt>' + esc(d.email) + '</dt><dd>' + vz(o.email) + '</dd><dt>' + esc(d.tel) + '</dt><dd>' + vz(o.phone) + '</dd><dt>' + esc(d.end) + '</dt><dd>' + vz(o.address) + '</dd></dl>';
    ov.innerHTML = '<div class="pd-box" role="dialog" aria-modal="true"><h3>' + esc(d.tit) + '</h3><h4>' + esc(d.dados) + '</h4>' + dados(cli)
      + '<h4>' + esc(d.hist) + '</h4><div id="pd-hist">…</div><div class="pd-bts"><button type="button" class="sec" data-pd="fechar">' + esc(d.fechar) + '</button></div></div>';
    document.body.appendChild(ov);
    // clicar fora NÃO fecha (regra de 21/11)
    ov.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('[data-pd]'); if (!b) return;
      if (b.dataset.pd === 'fechar') { ov.remove(); return; }
      if (b.dataset.pd === 'usar') {
        try {
          const o = JSON.parse(decodeURIComponent(b.dataset.c || '{}'));
          const set = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
          set('pcl-cli', o.name); set('pcl-mail', o.email); set('pcl-tel', o.phone); set('pcl-end', o.address);
        } catch (er) { /* ok */ }
        ov.remove();
      }
    });
    let rows = [];
    try {
      const r = await supabaseClient.from('client_proposals')
        .select('id, token, project_ids, pdf_url, status, viewed_at, accepted_at, signed_name, valid_until, created_at, responded_at, response_note, response_name, total, seller_name, client, client_confirmed, ip')
        .overlaps('project_ids', st.pids || []).order('created_at', { ascending: false });
      rows = (r && r.data) || [];
    } catch (e) { rows = []; }
    const box = ov.querySelector('#pd-hist'); if (!box) return;
    if (!rows.length) { box.innerHTML = '<p style="color:#7a7065">' + esc(d.nenhuma) + '</p>'; return; }
    const dt = (v) => v ? new Date(v).toLocaleString() : '';
    const hoje = new Date().toISOString().slice(0, 10);
    box.innerHTML = rows.map((p) => {
      let sk = p.status || 'sent';
      if (sk === 'sent' && p.valid_until && String(p.valid_until) < hoje) sk = 'expirada';
      const conf = p.client_confirmed && typeof p.client_confirmed === 'object' ? p.client_confirmed : null;
      const url = linkDe(p.token || '');
      return '<div class="pd-prop"><div class="pd-top"><b>' + esc(d.enviada) + ' ' + esc(dt(p.created_at)) + '</b><span class="pd-st ' + esc(sk) + '">' + esc(d[sk] || sk) + '</span></div>'
        + '<dl>'
        + (p.client && p.client.name ? '<dt>' + esc(d.nome) + '</dt><dd>' + esc(p.client.name) + '</dd>' : '')
        + (p.seller_name ? '<dt>' + esc(d.vendedor) + '</dt><dd>' + esc(p.seller_name) + '</dd>' : '')
        + (p.total != null ? '<dt>' + esc(d.total) + '</dt><dd>$' + Number(p.total).toFixed(2) + '</dd>' : '')
        + (p.valid_until ? '<dt>' + esc(d.validade) + '</dt><dd>' + esc(new Date(p.valid_until + 'T12:00:00').toLocaleDateString()) + '</dd>' : '')
        + '<dt>' + esc(d.vista) + '</dt><dd>' + esc(p.viewed_at ? dt(p.viewed_at) : d.nao_vista) + '</dd>'
        + (p.accepted_at ? '<dt>' + esc(d.assinou) + '</dt><dd>' + esc((p.signed_name || '') + ' · ' + dt(p.accepted_at)) + '</dd>' : '')
        + (p.accepted_at && p.ip ? '<dt>' + esc(d.ip) + '</dt><dd>' + esc(p.ip) + '</dd>' : '')
        + '</dl>'
        + (p.response_note ? '<div class="pd-note"><b>' + esc(d.msg) + (p.response_name ? ' — ' + esc(p.response_name) : '') + ':</b>\n' + esc(p.response_note) + '</div>' : '')
        + (conf ? '<div class="pd-conf"><b>' + esc(d.confirmados) + '</b>' + dados(conf)
          + '<div style="text-align:right;margin-top:6px"><button type="button" data-pd="usar" data-c="' + encodeURIComponent(JSON.stringify(conf)) + '">' + esc(d.usar) + '</button></div></div>' : '')
        + '<div style="margin-top:6px">' + (p.pdf_url ? '<a href="' + esc(p.pdf_url) + '" target="_blank" rel="noopener">' + esc(d.pdf) + '</a>' : '')
        + (p.token ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(d.link) + '</a>' : '') + '</div></div>';
    }).join('');
  }

  async function salvar(aviso) {
    const { m } = recalcula();
    if (!st.temCol) { msg(t('need356'), '#8a3b2e'); return false; }
    const cli = dadosCliente();
    for (const pid of st.pids) {
      const row0 = st.rows.find((x) => x.id === pid) || {};
      const info = Object.assign({}, row0.client_info || {});
      // 12/12 (Matt: "deixa salvo as informações colocadas"): o que está no campo
      // vale, inclusive apagado; e guarda vendedor, validade e idioma da janela
      Object.keys(cli).forEach((k) => { info[k] = cli[k] || ''; });
      info._seller = st.vendedor || '';
      info._valid_days = diasValidade();
      info._lang = ((document.getElementById('pcl-lang') || {}).value) || 'en';
      const r = await supabaseClient.from('user_projects').update({ client_price: m[pid], client_info: Object.keys(info).length ? info : null }).eq('id', pid);
      if (!r.error) row0.client_info = info;
      if (r.error) { msg(t('erro') + r.error.message, '#8a3b2e'); return false; }
      const row = st.rows.find((x) => x.id === pid); if (row) row.client_price = m[pid];
    }
    // Central: o valor de venda passa a ser o manual (portal-44 cxAplicaValorManual)
    try { if (window.LegnoCentralValorManual) window.LegnoCentralValorManual(m); } catch (e) { /* ok */ }
    if (aviso) msg(t('salvo'), '#2f6b3a');
    return true;
  }

  function diasValidade() { const v = parseInt((document.getElementById('pcl-dias') || {}).value, 10); return v >= 1 && v <= 90 ? v : VALIDADE_DIAS; }
  function mostraAte() {
    const d = new Date(); d.setDate(d.getDate() + diasValidade());
    const el = document.getElementById('pcl-ate'); if (el) el.textContent = t('ate', { d: d.toLocaleDateString() });
  }
  function dadosCliente() {
    const v = (id) => ((document.getElementById(id) || {}).value || '').trim();
    return { name: v('pcl-cli'), email: v('pcl-mail'), phone: v('pcl-tel'), address: v('pcl-end') };
  }
  async function gerar(enviar) {
    if (typeof generateClientProposalPDF !== 'function') return;
    trava(true);
    try {
      if (!(await salvar(false))) return;
      const { m, tot } = recalcula();
      const cliente = (document.getElementById('pcl-cli').value || '').trim();
      const titulo = st.pasta || (st.rows[0] && st.rows[0].name) || '';
      msg(t('gerando'));
      // PDF INTEIRO no idioma do cliente (28/11, Matt: "tem coisa em português e
      // inglês na mesma proposta") — o mesmo idioma dos termos do link.
      const lingua = (document.getElementById('pcl-lang') || {}).value || 'en';
      let blob = null;
      try {
        if (typeof I18n !== 'undefined' && I18n.forceLanguage) I18n.forceLanguage(lingua);
        blob = await generateClientProposalPDF(titulo, st.rows, document.getElementById('pcl-msg'), { manuais: m, retornaBlob: enviar, cliente: cliente || null, validadeDias: diasValidade() });
      } finally {
        if (typeof I18n !== 'undefined' && I18n.forceLanguage) I18n.forceLanguage(null);
      }
      if (!enviar) { msg(blob ? t('pdf_ok') : '', '#1f7a3a'); return; }
      if (!blob) throw new Error('PDF');
      msg(t('subindo'));
      const path = crypto.randomUUID() + '.pdf';
      const up = await supabaseClient.storage.from('client-proposals').upload(path, blob, { contentType: 'application/pdf', upsert: false });
      if (up.error) throw new Error(/bucket|not found/i.test(up.error.message || '') ? t('need356') : up.error.message);
      const pdfUrl = supabaseClient.storage.from('client-proposals').getPublicUrl(path).data.publicUrl;
      msg(t('criando'));
      const l = document.getElementById('pcl-lang').value || 'en';
      const texto = termosParaEnvio(l, { loja: st.loja, vendedor: st.vendedor, cliente: cliente }, st.cfg);
      const items = st.rows.map((r) => ({ project_id: r.id, name: r.name || '', suggested: Number(st.sugeridos[r.id]) || 0, value: m[r.id] != null ? m[r.id] : (Number(st.sugeridos[r.id]) || 0) }));
      const rpc = await supabaseClient.rpc('client_proposal_create', {
        p_project_ids: st.pids, p_folder: st.pasta, p_items: items, p_total: Math.round(tot * 100) / 100, p_pdf_url: pdfUrl,
        p_client_name: cliente, p_store_name: st.loja, p_seller_name: st.vendedor,
        p_terms_version: TERMS_VERSION, p_terms_lang: l, p_terms_text: texto, p_valid_days: diasValidade(), p_client: dadosCliente()
      });
      if (rpc.error) throw new Error(/client_proposal_create|schema cache|does not exist/i.test(rpc.error.message || '') ? t('need356') : rpc.error.message);
      const url = linkDe(rpc.data.token);
      st.pids.forEach((pid) => { delete cache[pid]; });
      msg('');
      const txtMsg = t('msg', { c: cliente || '', l: st.loja || '', u: url });
      document.getElementById('pcl-link').innerHTML = '<div class="pcl-link"><b>' + esc(t('link_ok')) + '</b><input id="pcl-url" readonly value="' + esc(url) + '">'
        + '<div class="pcl-acts"><button class="pcl-b pri" data-a="copiar">' + esc(t('copiar')) + '</button>'
        + '<a class="pcl-b" style="display:inline-flex;align-items:center;text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(txtMsg) + '">' + esc(t('whats')) + '</a>'
        + '<a class="pcl-b" style="display:inline-flex;align-items:center;text-decoration:none" href="mailto:?subject=' + encodeURIComponent(t('assunto', { l: st.loja || '' })) + '&body=' + encodeURIComponent(txtMsg) + '">' + esc(t('email')) + '</a>'
        + '<a class="pcl-b" style="display:inline-flex;align-items:center;text-decoration:none" target="_blank" rel="noopener" href="' + esc(url) + '">' + esc(t('abrir')) + '</a></div></div>';
      if (typeof mpRender === 'function') mpRender();
    } catch (e) {
      console.error('[proposta do cliente]', e);
      msg(t('erro') + (e && e.message ? e.message : e), '#8a3b2e');
    } finally { trava(false); }
  }
  function linkDe(token) {
    const base = location.origin + location.pathname.replace(/[^/]*$/, '');
    return base + 'aprovar.html?t=' + encodeURIComponent(token);
  }

  // ---------- documentos no quadro do projeto ----------
  const cache = {}; const pend = new Set(); let tm = null;
  function carrega(pid) {
    if (!pid || pid in cache || pend.has(pid)) return;
    pend.add(pid); clearTimeout(tm);
    tm = setTimeout(async () => {
      const ids = Array.from(pend); pend.clear();
      try {
        const r = await supabaseClient.from('client_proposals').select('id, token, project_ids, pdf_url, status, viewed_at, accepted_at, signed_name, valid_until, created_at, responded_at, response_note, response_name').overlaps('project_ids', ids).order('created_at', { ascending: false });
        const rows = (r && r.data) || [];
        // TODAS as versões do projeto, mais nova primeiro (28/11: v1, v2… — migration 358)
        ids.forEach((pid) => { cache[pid] = rows.filter((x) => (x.project_ids || []).includes(pid)); });
      } catch (e) { ids.forEach((pid) => { cache[pid] = []; }); }
      if (typeof mpRender === 'function') mpRender();
    }, 80);
  }
  function docsHtml(pid) {
    if (!pid) return '';
    if (!(pid in cache)) { carrega(pid); return ''; }
    const p = (cache[pid] || [])[0]; if (!p) return '';
    const hoje = new Date().toISOString().slice(0, 10);
    let sit;
    if (p.responded_at && p.status === 'changes') sit = '<button type="button" class="pcl-chip wait" data-pcl="nota" data-id="' + esc(p.id) + '">✎ ' + esc(t('doc_alt')) + '</button>';
    else if (p.responded_at && p.status === 'declined') sit = '<button type="button" class="pcl-chip" style="color:#9a2b1e;border-color:#e6c3be" data-pcl="nota" data-id="' + esc(p.id) + '">✕ ' + esc(t('doc_rec')) + '</button>';
    else if (p.accepted_at) sit = '<button type="button" class="pcl-chip ok" data-pcl="aceite" data-id="' + esc(p.id) + '">✓ ' + esc(t('doc_aceite')) + ' · ' + esc(p.signed_name || '') + '</button>';
    else if (p.valid_until && p.valid_until < hoje) sit = '<span class="pcl-chip off">' + esc(t('doc_venc')) + '</span>';
    else sit = '<span class="pcl-chip wait">' + esc(p.viewed_at ? t('doc_vista') : t('doc_env')) + '</span><button type="button" class="pcl-chip" data-pcl="copiar" data-tok="' + esc(p.token) + '">' + esc(t('doc_link')) + '</button>';
    return '<div class="pcl-docs">' + (p.pdf_url ? '<a class="pcl-chip" target="_blank" rel="noopener" href="' + esc(p.pdf_url) + '">📄 ' + esc(t('doc_prop')) + '</a>' : '') + sit + '</div>';
  }
  // Status do projeto na Central (28/11, Matt: "depois de proposta enviada, manter
  // em projetos em construção com status novo (proposta enviada); após aprovada,
  // status proposta aprovada" — quem aprova é o cliente do dealer; produção só
  // quando o dealer envia pra fábrica). Devolve o chip ou '' (sem proposta).
  function statusHtml(pid) {
    if (!pid) return '';
    if (!(pid in cache)) { carrega(pid); return ''; }
    const p = (cache[pid] || [])[0]; if (!p) return '';
    css();
    const hoje = new Date().toISOString().slice(0, 10);
    let cls, k;
    if (p.accepted_at) { cls = 'pr-done'; k = 'st_ok'; }
    else if (p.responded_at && p.status === 'declined') { cls = 'st-lost'; k = 'st_rec'; }
    else if (p.responded_at) { cls = 'st-proposal'; k = 'st_alt'; }
    else if (p.valid_until && p.valid_until < hoje) { cls = 'st-draft'; k = 'st_venc'; }
    else { cls = 'st-dev'; k = 'st_env'; }
    return '<span class="mp-chip ' + cls + '">' + esc(t(k)) + '</span>';
  }
  // STATUS DA PROPOSTA NA PASTA (15/12, Matt: "quero saber na pasta do pedido
  // se a proposta foi aprovada ou só enviada, ou não enviada"). Junta os
  // projetos da pasta: vale a proposta MAIS NOVA entre eles. Nenhuma = "não
  // enviada"; projeto da pasta fora de qualquer proposta = "+ n sem proposta".
  // '' enquanto carrega (a tela redesenha quando chega).
  const FT = {
    pt: { nao: 'Proposta não enviada', env: 'Proposta enviada', vista: 'Proposta vista pelo cliente', sem: '{n} sem proposta' },
    en: { nao: 'Proposal not sent', env: 'Proposal sent', vista: 'Proposal viewed by client', sem: '{n} without proposal' },
    es: { nao: 'Propuesta no enviada', env: 'Propuesta enviada', vista: 'Propuesta vista por el cliente', sem: '{n} sin propuesta' }
  };
  function ft(k, v) { let x = (FT[lang()] || FT.en)[k] || FT.en[k]; if (v) Object.keys(v).forEach((c) => { x = x.split('{' + c + '}').join(v[c]); }); return x; }
  function folderStatusHtml(pids) {
    const ids = Array.from(new Set((pids || []).filter(Boolean)));
    if (!ids.length) return '';
    let falta = false;
    ids.forEach((pid) => { if (!(pid in cache)) { carrega(pid); falta = true; } });
    if (falta) return '';
    css();
    let p = null;
    ids.forEach((pid) => { const x = (cache[pid] || [])[0]; if (x && (!p || String(x.created_at) > String(p.created_at))) p = x; });
    if (!p) return '<span class="mp-chip pr-waiting" title="' + esc(ft('nao')) + '">' + esc(ft('nao')) + '</span>';
    const hoje = new Date().toISOString().slice(0, 10);
    let cls, txt;
    if (p.accepted_at) { cls = 'pr-done'; txt = t('st_ok'); }
    else if (p.responded_at && p.status === 'declined') { cls = 'st-lost'; txt = t('st_rec'); }
    else if (p.responded_at) { cls = 'st-proposal'; txt = t('st_alt'); }
    else if (p.valid_until && p.valid_until < hoje) { cls = 'st-draft'; txt = t('st_venc'); }
    else { cls = 'st-dev'; txt = p.viewed_at ? ft('vista') : ft('env'); }
    const fora = ids.filter((pid) => !(cache[pid] || []).length).length;
    const quando = p.accepted_at || p.responded_at || p.created_at;
    const tip = txt + (p.signed_name ? ' · ' + p.signed_name : '') + (quando ? ' · ' + String(quando).slice(0, 10) : '');
    return '<span class="mp-chip ' + cls + '" title="' + esc(tip) + '">' + esc(txt) + '</span>'
      + (fora ? ' <small class="hint">' + esc(ft('sem', { n: fora })) + '</small>' : '');
  }
  async function verAceite(id) {
    const r = await supabaseClient.from('client_proposals').select('*').eq('id', id).maybeSingle();
    if (r.error || !r.data) return alert(t('erro') + ((r.error && r.error.message) || '—'));
    const a = r.data;
    const dh = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString() + ' (' + d.toISOString() + ')'; };
    const w = window.open('', '_blank'); if (!w) return;
    w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(t('rec')) + '</title><style>body{font-family:Arial,sans-serif;color:#222;max-width:820px;margin:28px auto;padding:0 22px;font-size:13px;line-height:1.5}h1{font-size:20px}table{border-collapse:collapse;width:100%;margin:10px 0}td{padding:4px 8px;border-bottom:1px solid #e5e5e5;vertical-align:top}td:first-child{color:#666;width:230px}pre{white-space:pre-wrap;font-family:inherit;background:#f6f4f0;border:1px solid #e0ddd6;border-radius:6px;padding:12px 14px}.mono{font-family:monospace;font-size:11.5px;word-break:break-all}@media print{.np{display:none}}</style></head><body>'
      + '<div class="np" style="text-align:right"><button onclick="print()">' + esc(t('imprimir')) + '</button></div><h1>' + esc(t('rec')) + '</h1>'
      + '<table><tr><td>' + esc(t('quem')) + '</td><td><b>' + esc(a.signed_name || '') + '</b></td></tr><tr><td>' + esc(t('quando')) + '</td><td>' + esc(dh(a.accepted_at)) + '</td></tr>'
      + '<tr><td>' + esc(t('cliente')) + '</td><td>' + esc(((a.client_confirmed || {}).name) || a.client_name || '') + '</td></tr>'
      + '<tr><td>' + esc(t('c_email')) + '</td><td>' + esc((a.client_confirmed || {}).email || '') + '</td></tr>'
      + '<tr><td>' + esc(t('c_tel')) + '</td><td>' + esc((a.client_confirmed || {}).phone || '') + '</td></tr>'
      + '<tr><td>' + esc(t('c_end')) + '</td><td>' + esc((a.client_confirmed || {}).address || '') + '</td></tr><tr><td>Store / Seller</td><td>' + esc([a.store_name, a.seller_name].filter(Boolean).join(' · ')) + '</td></tr>'
      + '<tr><td>' + esc(t('ip')) + '</td><td class="mono">' + esc(a.ip || '—') + '</td></tr><tr><td>' + esc(t('nav')) + '</td><td class="mono">' + esc(a.user_agent || '—') + '</td></tr>'
      + '<tr><td>' + esc(t('hash')) + '</td><td class="mono">' + esc(a.terms_sha256 || '') + '</td></tr>'
      + '<tr><td>' + esc(t('doc_prop')) + '</td><td>' + (a.pdf_url ? '<a href="' + esc(a.pdf_url) + '">' + esc(a.pdf_url) + '</a>' : '—') + '</td></tr></table>'
      + '<h3>' + esc(t('valores')) + '</h3><table>' + (a.items || []).map((i) => '<tr><td>' + esc(i.name || '') + '</td><td><b>' + esc(money(i.value)) + '</b></td></tr>').join('') + '<tr><td><b>' + esc(t('total')) + '</b></td><td><b>' + esc(money(a.total)) + '</b></td></tr></table>'
      + '<pre>' + esc(a.terms_text || '') + '</pre></body></html>');
    w.document.close();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-pcl]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (b.dataset.pcl === 'aceite') return verAceite(b.dataset.id);
    if (b.dataset.pcl === 'nota') {
      const p = [].concat(...Object.values(cache).map((x) => x || [])).find((x) => x && x.id === b.dataset.id);
      if (p) alert(t(p.status === 'declined' ? 'doc_rec' : 'doc_alt') + (p.response_name ? ' — ' + p.response_name : '') + (p.responded_at ? ' (' + new Date(p.responded_at).toLocaleString() + ')' : '') + '\n\n' + t('motivo') + ':\n' + (p.response_note || '—'));
      return;
    }
    if (b.dataset.pcl === 'copiar') { try { navigator.clipboard.writeText(linkDe(b.dataset.tok)); b.textContent = t('copiado'); } catch (er) { prompt('', linkDe(b.dataset.tok)); } }
  }, true);

  // ---------- My company › aba "Proposta" (28/11): validade padrão + termos do link ----------
  const MC = {
    pt: { tab: 'Proposta', h: 'Proposta para o cliente', hint: 'Como sai o link de aprovação que a loja manda pro cliente final. A validade pode ser ajustada em cada envio.', dias: 'Validade padrão (dias)',
      modo: 'Termos no link', padrao: 'Termos padrão do portal', proprio: 'Texto da loja (cole o seu contrato)', aprovacao: 'Só aprovação do projeto e dos valores (contrato comercial por fora)',
      texto: 'Texto da loja', texto_dica: 'Pode usar {loja}, {vendedor} e {cliente}. No fim entra sempre uma frase fixa: os móveis são feitos por fornecedor independente, que não é parte do acordo.', ver: 'Ver como fica', salvar: 'Salvar', salvo: 'Salvo.', so_dono: 'Só o dono ou gerente da loja muda isso.' },
    en: { tab: 'Proposal', h: 'Client proposal', hint: 'How the approval link the store sends to the end client works. The validity can be adjusted on each send.', dias: 'Default validity (days)',
      modo: 'Terms on the link', padrao: 'Portal standard terms', proprio: 'Store text (paste your own contract)', aprovacao: 'Project and price approval only (commercial contract handled separately)',
      texto: 'Store text', texto_dica: 'You can use {loja}, {vendedor} and {cliente}. A fixed sentence is always added at the end: the cabinets are made by an independent supplier that is not a party to the agreement.', ver: 'Preview', salvar: 'Save', salvo: 'Saved.', so_dono: 'Only the store owner or manager can change this.' },
    es: { tab: 'Propuesta', h: 'Propuesta al cliente', hint: 'Cómo sale el enlace de aprobación que la tienda manda al cliente final. La validez se puede ajustar en cada envío.', dias: 'Validez por defecto (días)',
      modo: 'Términos en el enlace', padrao: 'Términos estándar del portal', proprio: 'Texto de la tienda (pega tu contrato)', aprovacao: 'Solo aprobación del proyecto y los precios (contrato comercial aparte)',
      texto: 'Texto de la tienda', texto_dica: 'Puedes usar {loja}, {vendedor} y {cliente}. Al final siempre va una frase fija: los gabinetes los hace un proveedor independiente que no es parte del acuerdo.', ver: 'Vista previa', salvar: 'Guardar', salvo: 'Guardado.', so_dono: 'Solo el dueño o gerente de la tienda cambia esto.' }
  };
  const mc = (k) => (MC[lang()] || MC.en)[k] || MC.en[k] || k;
  let mcCfg = null;
  function mcPode() { try { return !!(meState.card && ['owner', 'manager'].includes(meState.card.role)); } catch (e) { return false; } }
  function mcView() {
    if (!mcCfg) {
      supabaseClient.rpc('client_proposal_settings_get', { p_account: null }).then((r) => { mcCfg = (r && r.data) || { valid_days: VALIDADE_DIAS, terms_mode: 'padrao' }; if (typeof meRender === 'function') meRender(); }, () => { mcCfg = { valid_days: VALIDADE_DIAS, terms_mode: 'padrao' }; });
      return '<p class="hint">…</p>';
    }
    const opt = (v) => '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0;cursor:pointer"><input type="radio" name="pcl-mc-modo" value="' + v + '"' + ((mcCfg.terms_mode || 'padrao') === v ? ' checked' : '') + ' style="width:auto;margin-top:3px"> <span>' + esc(mc(v)) + '</span></label>';
    return '<div style="max-width:720px"><h4 style="margin:0 0 4px">' + esc(mc('h')) + '</h4><p class="hint" style="margin:0 0 14px">' + esc(mc('hint')) + '</p>'
      + '<label style="display:flex;flex-direction:column;gap:4px;font-weight:600;max-width:220px;margin-bottom:14px">' + esc(mc('dias')) + '<input id="pcl-mc-dias" type="number" min="1" max="90" value="' + esc(mcCfg.valid_days || VALIDADE_DIAS) + '"></label>'
      + '<div style="font-weight:600;margin-bottom:4px">' + esc(mc('modo')) + '</div>' + opt('padrao') + opt('proprio') + opt('aprovacao')
      + '<div id="pcl-mc-txtbox" style="margin-top:10px;' + ((mcCfg.terms_mode === 'proprio') ? '' : 'display:none') + '"><div style="font-weight:600;margin-bottom:4px">' + esc(mc('texto')) + '</div>'
      + '<textarea id="pcl-mc-txt" rows="12" style="width:100%;box-sizing:border-box;font:inherit;font-size:13px;padding:10px;border:1px solid #d8d2c8;border-radius:8px">' + esc(mcCfg.terms_text || '') + '</textarea><p class="hint" style="margin:4px 0 0">' + esc(mc('texto_dica')) + '</p></div>'
      + '<div style="display:flex;gap:8px;margin-top:14px"><button type="button" id="pcl-mc-salvar"' + (mcPode() ? '' : ' disabled title="' + esc(mc('so_dono')) + '"') + '>' + esc(mc('salvar')) + '</button><button type="button" class="secondary" id="pcl-mc-ver">' + esc(mc('ver')) + '</button><span id="pcl-mc-msg" class="hint" style="align-self:center"></span></div>'
      + '<pre id="pcl-mc-prev" style="display:none;white-space:pre-wrap;font-family:inherit;font-size:12.5px;background:#f6f4f0;border:1px solid #e0ddd6;border-radius:8px;padding:12px;margin-top:12px;max-height:300px;overflow:auto"></pre></div>';
  }
  function mcLiga() {
    const box = document.querySelector('.me-body'); if (!box) return;
    box.querySelectorAll('input[name="pcl-mc-modo"]').forEach((r) => r.addEventListener('change', () => { const tb = document.getElementById('pcl-mc-txtbox'); if (tb) tb.style.display = r.value === 'proprio' && r.checked ? '' : 'none'; }));
    const cfgDaTela = () => ({ valid_days: parseInt((document.getElementById('pcl-mc-dias') || {}).value, 10) || VALIDADE_DIAS,
      terms_mode: ((box.querySelector('input[name="pcl-mc-modo"]:checked') || {}).value) || 'padrao', terms_text: (document.getElementById('pcl-mc-txt') || {}).value || '' });
    const ver = document.getElementById('pcl-mc-ver');
    if (ver) ver.addEventListener('click', () => { const pv = document.getElementById('pcl-mc-prev'); const loja = (meState.card && (meState.card.trade_name || meState.card.legal_name)) || ''; pv.textContent = termosParaEnvio(lang() === 'pt' ? 'pt' : lang(), { loja, vendedor: '(vendedor)', cliente: '(cliente)' }, cfgDaTela()); pv.style.display = 'block'; });
    const sv = document.getElementById('pcl-mc-salvar');
    if (sv) sv.addEventListener('click', async () => {
      const c = cfgDaTela(); const msgEl = document.getElementById('pcl-mc-msg');
      const r = await supabaseClient.rpc('client_proposal_settings_set', { p_valid_days: c.valid_days, p_mode: c.terms_mode, p_text: c.terms_text });
      if (r.error) { msgEl.style.color = '#8a3b2e'; msgEl.textContent = /settings_set|schema cache|does not exist/i.test(r.error.message || '') ? t('need356') : r.error.message; return; }
      mcCfg = r.data; msgEl.style.color = '#2f6b3a'; msgEl.textContent = mc('salvo');
    });
  }
  (function ligaMyCompany() {
    if (typeof meTabs !== 'function' || typeof meRender !== 'function') return;
    try { Object.keys(ME_TXT).forEach((l) => { ME_TXT[l].t_proposta = (MC[l] || MC.en).tab; }); } catch (e) { /* rótulo cai no padrão */ }
    const tabsOrig = meTabs;
    window.meTabs = function () {
      const tabs = tabsOrig.apply(this, arguments);
      if (meState.card && !tabs.includes('proposta')) { const i = tabs.indexOf('conta'); tabs.splice(i >= 0 ? i : tabs.length, 0, 'proposta'); }
      return tabs;
    };
    const renderOrig = meRender;
    window.meRender = function () {
      if (meState.tab !== 'proposta') return renderOrig.apply(this, arguments);
      const ov = meEl();
      ov.innerHTML = meFrame(mcView());
      mcLiga();
    };
  })();

  window.LegnoPropostaCliente = { abrir, docsHtml, statusHtml, folderStatusHtml, info: (pid) => { if (!pid) return null; if (!(pid in cache)) { carrega(pid); return null; } return (cache[pid] || [])[0] || null; },
    // versões: [{...proposta, versao: n}] mais nova primeiro; espera carregar se preciso
    versoes: async (pid) => {
      if (!pid) return [];
      if (!(pid in cache)) { carrega(pid); for (let i = 0; i < 40 && !(pid in cache); i++) await new Promise((r) => setTimeout(r, 100)); }
      const l = (cache[pid] || []).slice(); const n = l.length;
      return l.map((x, i) => Object.assign({}, x, { versao: n - i }));
    },
    apagar: async (id) => {
      const r = await supabaseClient.rpc('client_proposal_delete', { p_id: id });
      if (r.error) throw new Error(/client_proposal_delete|schema cache|does not exist/i.test(r.error.message || '') ? 'Rode a migration 358 no Supabase.' : r.error.message);
      Object.keys(cache).forEach((k) => { if ((cache[k] || []).some((x) => x.id === id)) delete cache[k]; });
      if (typeof mpRender === 'function') mpRender();
    },
    linkDe, label: () => t('doc_btn'), termosTexto, termosParaEnvio };
})();
