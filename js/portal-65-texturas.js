/* ==========================================================================
 * MINHAS TEXTURAS — textura enviada pelo usuário (2026-11-29, migration 361)
 * Matt: "quero uma opção de colocar uma textura manual, pra todas
 * geometrias, que eu suba em algum lugar do sistema. possa usar pra pedras,
 * paredes, pisos, pra colocar dentro da tv ou quadro. não pode ser usada em
 * componentes fabricados."
 *
 * - Biblioteca por usuário: tabela user_textures + bucket PÚBLICO
 *   user-textures (<uid>/<uuid>.jpg e _thumb.jpg). A imagem é reduzida no
 *   navegador (lado maior 2048 px, JPEG) antes de subir.
 * - Quem usa guarda uma CÓPIA { id, url, thumb, t: [largura, altura] mm, n,
 *   px: [w, h] } no próprio projeto — a vista 3D, a foto realista e o 3D
 *   público abrem sem consultar a tabela. Excluir da biblioteca não estraga
 *   projeto antigo (o arquivo fica no bucket).
 * - Onde entra: Piso (portal-28), Bancada de pedra (portal-30, aba "Minhas
 *   texturas"), Geometria (portal-29: "Textura própria" em todo elemento +
 *   tipo novo "Quadro / TV / imagem"), Paredes (janela "Textura das paredes"
 *   abaixo; guardado em floor_texture.walls, sem coluna nova).
 * - NUNCA em módulo/chapa fabricada: o seletor de cor dos módulos não chama
 *   nada daqui.
 * - API: window.LegnoTexturas = { escolher(opts) → Promise<cópia|null>,
 *   mapa(THREE, url, ctx), uvNoGrupo(grupo, mapa, tex), t(k) }.
 * ========================================================================== */
(function () {
  'use strict';
  if (window.LegnoTexturas) return;

  const BUCKET = 'user-textures';
  const MAX_PX = 2048, THUMB_PX = 320;

  const TX = {
    pt: {
      mine: 'Minhas texturas', open_lib: 'Minhas texturas…', title: 'Minhas texturas',
      t_piso: 'Textura do piso', t_parede: 'Textura da parede', t_pedra: 'Textura da pedra', t_imagem: 'Imagem do quadro / TV', t_textura: 'Textura própria',
      sub: 'Suba uma foto e use em piso, paredes, pedra, Geometria e dentro de quadro ou TV. Não vale para móveis fabricados.',
      up_title: 'Enviar nova', drop: 'Clique para escolher, arraste a imagem aqui ou cole (Ctrl+V)',
      name: 'Nome', size: 'Tamanho real de uma imagem', size_w: 'Largura', size_h: 'Altura',
      size_hint: 'Quanto um quadro da foto mede de verdade — a textura se repete nessa medida (ex.: uma lajota de 60 × 60 cm).',
      img_hint: 'A imagem é esticada inteira no quadro/TV (a proporção da foto define a altura).',
      send: 'Enviar e usar', sending: 'Enviando…', lib: 'Já enviadas', empty: 'Nenhuma textura ainda.',
      use: 'Usar', del: 'Excluir', del_q: 'Excluir "{n}" da biblioteca? Projetos que já usam continuam com ela.',
      login: 'Entre na sua conta para enviar texturas.', need361: 'A biblioteca ainda não está ligada no banco (migration 361).',
      err: 'Não deu pra enviar: {e}', not_img: 'Esse arquivo não é uma imagem.', close: 'Fechar', cancel: 'Cancelar',
      walls_btn: 'Textura das paredes', walls_title: 'Textura das paredes', walls_sub: 'Escolha uma textura para todas as paredes ou só para uma. Só visual — fora do orçamento.',
      all_walls: 'Todas as paredes', wall_n: 'Parede {n}', plain: 'Lisa (cor da parede)', follows_all: 'Segue "todas"', choose: 'Escolher', remove: 'Tirar',
      lib_btn: 'Minhas texturas', slot_use: '🖼 Usar minha textura', slot_none: 'Pedra do catálogo'
    },
    en: {
      mine: 'My textures', open_lib: 'My textures…', title: 'My textures',
      t_piso: 'Floor texture', t_parede: 'Wall texture', t_pedra: 'Stone texture', t_imagem: 'Picture / TV image', t_textura: 'Custom texture',
      sub: 'Upload a photo and use it on floors, walls, stone, Geometry and inside a picture frame or TV. Not available for manufactured cabinets.',
      up_title: 'Upload new', drop: 'Click to choose, drag the image here or paste (Ctrl+V)',
      name: 'Name', size: 'Real size of one image', size_w: 'Width', size_h: 'Height',
      size_hint: 'How big one copy of the photo is in real life — the texture repeats at this size (e.g. a 24" × 24" tile).',
      img_hint: 'The whole image is stretched into the picture/TV (the photo proportion sets the height).',
      send: 'Upload and use', sending: 'Uploading…', lib: 'Already uploaded', empty: 'No textures yet.',
      use: 'Use', del: 'Delete', del_q: 'Delete "{n}" from the library? Projects already using it keep it.',
      login: 'Sign in to upload textures.', need361: 'The library is not enabled in the database yet (migration 361).',
      err: 'Upload failed: {e}', not_img: 'This file is not an image.', close: 'Close', cancel: 'Cancel',
      walls_btn: 'Wall texture', walls_title: 'Wall texture', walls_sub: 'Pick a texture for all walls or just one. Visual only — not in the quote.',
      all_walls: 'All walls', wall_n: 'Wall {n}', plain: 'Plain (wall color)', follows_all: 'Follows "all"', choose: 'Choose', remove: 'Remove',
      lib_btn: 'My textures', slot_use: '🖼 Use my texture', slot_none: 'Catalog stone'
    },
    es: {
      mine: 'Mis texturas', open_lib: 'Mis texturas…', title: 'Mis texturas',
      t_piso: 'Textura del piso', t_parede: 'Textura de la pared', t_pedra: 'Textura de la piedra', t_imagem: 'Imagen del cuadro / TV', t_textura: 'Textura propia',
      sub: 'Sube una foto y úsala en pisos, paredes, piedra, Geometría y dentro de un cuadro o TV. No sirve para muebles fabricados.',
      up_title: 'Subir nueva', drop: 'Haz clic para elegir, arrastra la imagen aquí o pega (Ctrl+V)',
      name: 'Nombre', size: 'Tamaño real de una imagen', size_w: 'Ancho', size_h: 'Alto',
      size_hint: 'Cuánto mide de verdad una copia de la foto — la textura se repite en esa medida (ej.: una baldosa de 60 × 60 cm).',
      img_hint: 'La imagen entera se estira en el cuadro/TV (la proporción de la foto define la altura).',
      send: 'Subir y usar', sending: 'Subiendo…', lib: 'Ya subidas', empty: 'Ninguna textura todavía.',
      use: 'Usar', del: 'Eliminar', del_q: '¿Eliminar "{n}" de la biblioteca? Los proyectos que ya la usan la mantienen.',
      login: 'Inicia sesión para subir texturas.', need361: 'La biblioteca aún no está activada en la base (migration 361).',
      err: 'No se pudo subir: {e}', not_img: 'Este archivo no es una imagen.', close: 'Cerrar', cancel: 'Cancelar',
      walls_btn: 'Textura de las paredes', walls_title: 'Textura de las paredes', walls_sub: 'Elige una textura para todas las paredes o solo una. Solo visual — fuera del presupuesto.',
      all_walls: 'Todas las paredes', wall_n: 'Pared {n}', plain: 'Lisa (color de la pared)', follows_all: 'Sigue "todas"', choose: 'Elegir', remove: 'Quitar',
      lib_btn: 'Mis texturas', slot_use: '🖼 Usar mi textura', slot_none: 'Piedra del catálogo'
    }
  };
  function lang() { try { return (typeof I18n !== 'undefined' && I18n.getLanguage && I18n.getLanguage()) || 'pt'; } catch (e) { return 'pt'; } }
  function t(k, vars) {
    let s = (TX[lang()] && TX[lang()][k]) || TX.pt[k] || k;
    if (vars) Object.keys(vars).forEach((v) => { s = s.replace('{' + v + '}', vars[v]); });
    return s;
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const logado = () => typeof currentUser !== 'undefined' && !!currentUser && typeof supabaseClient !== 'undefined';
  const uni = () => (document.getElementById('po-unit-select') || {}).value || 'mm';
  function fmt(mm) { try { return (typeof formatDimensionNumber === 'function') ? formatDimensionNumber(mm, uni()) : String(Math.round(mm)); } catch (e) { return String(Math.round(mm)); } }
  function parse(txt) {
    try { const v = (typeof parseDimensionInput === 'function') ? parseDimensionInput(txt, uni()) : parseFloat(txt); return (v === null || isNaN(v) || v <= 0) ? null : v; } catch (e) { return null; }
  }

  // ------------------------------------------------------------ biblioteca
  let lista = null;
  let semTabela = false;
  function copia(r) {
    return { id: r.id, url: r.url, thumb: r.thumb_url || r.url, t: [Number(r.tile_w_mm) || 1000, Number(r.tile_h_mm) || 1000], n: r.name || '', px: [Number(r.px_w) || 0, Number(r.px_h) || 0] };
  }
  // Lista já carregada (sem esperar). Se ainda não veio do banco, busca e
  // chama aoChegar() — usado pelas grades de pedra (Geometria e Bancada).
  let buscando = null;
  function listaSync(aoChegar) {
    if (lista) return lista;
    if (logado() && !buscando) {
      buscando = carregaLista(false).then(() => { buscando = null; if (typeof aoChegar === 'function') { try { aoChegar(); } catch (e) { /* ok */ } } });
    }
    return [];
  }
  async function carregaLista(force) {
    if (!logado()) return [];
    if (lista && !force) return lista;
    const { data, error } = await supabaseClient.from('user_textures').select('*').eq('user_id', currentUser.id).order('created_at', { ascending: false });
    if (error) { semTabela = /user_textures|relation|schema cache/i.test(error.message || ''); lista = []; return lista; }
    semTabela = false;
    lista = (data || []).map(copia);
    return lista;
  }
  function lerImagem(file) {
    return new Promise((ok, falha) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => { URL.revokeObjectURL(url); falha(new Error(t('not_img'))); };
      img.src = url;
    });
  }
  function paraJpeg(img, max, q) {
    const k = Math.min(1, max / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);   // PNG transparente vira fundo branco
    g.drawImage(img, 0, 0, w, h);
    return new Promise((ok, falha) => c.toBlob((b) => (b ? ok({ blob: b, w, h }) : falha(new Error('canvas'))), 'image/jpeg', q));
  }
  function novoId() {
    try { if (crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* ok */ }
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  async function enviar(img, nome, wmm, hmm) {
    const grande = await paraJpeg(img, MAX_PX, 0.88);
    const mini = await paraJpeg(img, THUMB_PX, 0.8);
    const base = currentUser.id + '/' + novoId();
    const st = supabaseClient.storage.from(BUCKET);
    const a = await st.upload(base + '.jpg', grande.blob, { contentType: 'image/jpeg', upsert: false });
    if (a.error) throw a.error;
    const b = await st.upload(base + '_thumb.jpg', mini.blob, { contentType: 'image/jpeg', upsert: false });
    const url = st.getPublicUrl(base + '.jpg').data.publicUrl;
    const thumb = b.error ? url : st.getPublicUrl(base + '_thumb.jpg').data.publicUrl;
    const { data, error } = await supabaseClient.from('user_textures').insert({
      user_id: currentUser.id, name: nome || '', url, thumb_url: thumb, path: base + '.jpg',
      tile_w_mm: Math.round(wmm), tile_h_mm: Math.round(hmm), px_w: grande.w, px_h: grande.h
    }).select('*').single();
    if (error) throw error;
    const c = copia(data);
    if (lista) lista.unshift(c);
    return c;
  }
  async function excluir(id) {
    const { error } = await supabaseClient.from('user_textures').delete().eq('id', id);
    if (error) throw error;
    if (lista) lista = lista.filter((x) => x.id !== id);
  }

  // ------------------------------------------------------------ janela
  const PADRAO_MM = { piso: 600, parede: 1000, pedra: 1500, textura: 1000, imagem: 1000 };
  const st = { aberto: false, modo: 'textura', resolve: null, img: null, file: null, enviando: false, erro: '' };

  function css() {
    if (document.getElementById('ltx-css')) return;
    const s = document.createElement('style'); s.id = 'ltx-css';
    s.textContent = '#ltx-ov{position:fixed;inset:0;z-index:3600;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:18px}'
      + '#ltx-ov .ltx-box{background:#fff;border-radius:14px;width:760px;max-width:100%;max-height:92vh;overflow:auto;padding:20px 22px;color:#2b2621;box-shadow:0 12px 40px rgba(0,0,0,.25);position:relative}'
      + '#ltx-ov h2{margin:0 0 4px;font-size:19px}#ltx-ov .ltx-sub{margin:0 0 14px;color:#6b645b;font-size:13px}'
      + '#ltx-ov .ltx-x{position:absolute;top:10px;right:12px;border:0;background:none;font-size:24px;line-height:1;color:#6b645b;cursor:pointer;padding:4px 8px}'
      + '#ltx-ov h4{margin:14px 0 8px;font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:#6e4527}'
      + '#ltx-ov .ltx-drop{border:2px dashed #cdbfae;border-radius:10px;padding:14px;display:flex;gap:14px;align-items:center;cursor:pointer;background:#faf7f3;color:#6b645b;font-size:13px;min-height:84px}'
      + '#ltx-ov .ltx-drop.on{border-color:#6e4527;background:#f3ebe1}#ltx-ov .ltx-drop img{width:96px;height:96px;object-fit:cover;border-radius:8px;border:1px solid #ddd}'
      + '#ltx-ov .ltx-campos{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:10px;margin-top:10px}#ltx-ov label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#5c564d}'
      + '#ltx-ov input[type=text]{padding:7px 9px;border:1px solid #d8d0c4;border-radius:7px;font-size:13px;color:#2b2621;background:#fff;width:100%;box-sizing:border-box}'
      + '#ltx-ov .ltx-hint{font-size:11.5px;color:#7a7268;margin:6px 0 0}#ltx-ov .ltx-erro{color:#b3261e;font-size:12.5px;margin-top:8px}'
      + '#ltx-ov .ltx-acoes{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}#ltx-ov .ltx-acoes button{padding:8px 16px;border-radius:8px;font-size:13px;cursor:pointer}'
      + '#ltx-ov .ltx-go{background:#6e4527;color:#fff;border:0}#ltx-ov .ltx-go:disabled{opacity:.5;cursor:default}#ltx-ov .ltx-no{background:#fff;color:#2b2621;border:1px solid #d8d0c4}'
      + '#ltx-ov .ltx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:10px}'
      + '#ltx-ov .ltx-card{position:relative;border:2px solid transparent;border-radius:10px;background:#f7f4ef;padding:4px;cursor:pointer;display:flex;flex-direction:column;gap:3px;text-align:left;color:#2b2621}'
      + '#ltx-ov .ltx-card:hover{border-color:#cdbfae}#ltx-ov .ltx-card.sel{border-color:#6e4527}#ltx-ov .ltx-card img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:7px;display:block}'
      + '#ltx-ov .ltx-card b{font-size:11.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#ltx-ov .ltx-card small{font-size:10.5px;color:#7a7268}'
      + '#ltx-ov .ltx-del{position:absolute;top:6px;right:6px;width:22px;height:22px;border-radius:50%;border:0;background:rgba(0,0,0,.55);color:#fff;font-size:13px;line-height:22px;padding:0;cursor:pointer}'
      + '#ltx-ov .ltx-vazio{color:#7a7268;font-size:13px}'
      + '#ltx-pw .ltx-linha{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #efe9e1}#ltx-pw .ltx-linha img{width:42px;height:42px;object-fit:cover;border-radius:6px;border:1px solid #ddd}'
      + '#ltx-pw .ltx-linha .ltx-sem{width:42px;height:42px;border-radius:6px;background:#efebe4;border:1px solid #ddd;display:inline-block}'
      + '#po-proj-config-panel .ltx-slot{display:flex;align-items:center;gap:8px;background:#f7f1ea;border:1px solid #e3d6c6;border-radius:9px;padding:7px 8px;margin:6px 0 8px}#po-proj-config-panel .ltx-slot img,#po-proj-config-panel .ltx-slot-sem{width:40px;height:40px;flex:none;object-fit:cover;border-radius:6px;border:1px solid #d8d0c4}'
      + '#po-proj-config-panel .ltx-slot-sem{display:inline-block;background:repeating-linear-gradient(45deg,#e9e2d8 0 6px,#f4efe8 6px 12px)}#po-proj-config-panel .ltx-slot span{flex:1;min-width:0;display:flex;flex-direction:column;font-size:12.5px;color:#2b2621}'
      + '#po-proj-config-panel .ltx-slot small{font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:#8a6f55}#po-proj-config-panel .ltx-slot em{font-style:normal;color:#6b645b}#po-proj-config-panel .ltx-slot b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '#po-proj-config-panel .ltx-slot button{padding:6px 10px;border-radius:7px;font-size:12px;cursor:pointer;white-space:nowrap;background:#fff;color:#2b2621;border:1px solid #d8d0c4}#po-proj-config-panel .ltx-slot .ltx-slot-go{background:#6e4527;color:#fff;border:0;font-weight:600}'
      + '#ltx-pw .ltx-linha span{flex:1;font-size:13px}#ltx-pw .ltx-linha small{display:block;color:#7a7268;font-size:11.5px}#ltx-pw .ltx-linha button{padding:5px 12px;border-radius:7px;font-size:12.5px;cursor:pointer;background:#fff;color:#2b2621;border:1px solid #d8d0c4}';
    document.head.appendChild(s);
  }

  function tamanhoTxt(x) { return fmt(x.t[0]) + ' × ' + fmt(x.t[1]) + ' ' + uni(); }

  async function render() {
    const ov = document.getElementById('ltx-ov');
    if (!ov) return;
    const box = ov.querySelector('.ltx-box');
    const ehImg = st.modo === 'imagem';
    const titulo = t('t_' + st.modo) || t('title');
    let h = '<button type="button" class="ltx-x" data-ltx="fechar" aria-label="×">&times;</button>'
      + '<h2>' + esc(titulo) + '</h2><p class="ltx-sub">' + esc(t('sub')) + '</p>';
    if (!logado()) {
      box.innerHTML = h + '<p class="ltx-vazio">' + esc(t('login')) + '</p>';
      return;
    }
    const itens = await carregaLista(false);
    if (!document.getElementById('ltx-ov')) return;
    // enviar nova
    h += '<h4>' + esc(t('up_title')) + '</h4>'
      + '<div class="ltx-drop" data-ltx="arquivo">' + (st.img ? '<img src="' + esc(st.img.src) + '" alt="">' : '') + '<span>' + esc(t('drop')) + '</span></div>'
      + '<input type="file" accept="image/*" id="ltx-file" style="display:none">';
    if (st.img) {
      const pw = st.img.naturalWidth || 1, ph = st.img.naturalHeight || 1;
      const base = PADRAO_MM[st.modo] || 1000;
      if (st.wmm == null) { st.wmm = base; st.hmm = Math.round(base * ph / pw); }
      h += '<div class="ltx-campos"><label>' + esc(t('name')) + '<input type="text" id="ltx-nome" value="' + esc(st.nome || '') + '"></label>'
        + (ehImg ? '' : '<label>' + esc(t('size_w')) + ' (' + esc(uni()) + ')<input type="text" id="ltx-w" value="' + esc(fmt(st.wmm)) + '"></label>'
        + '<label>' + esc(t('size_h')) + ' (' + esc(uni()) + ')<input type="text" id="ltx-h" value="' + esc(fmt(st.hmm)) + '"></label>')
        + '</div><p class="ltx-hint">' + esc(ehImg ? t('img_hint') : t('size') + ': ' + t('size_hint')) + '</p>'
        + (st.erro ? '<p class="ltx-erro">' + esc(st.erro) + '</p>' : '')
        + '<div class="ltx-acoes"><button type="button" class="ltx-go" data-ltx="enviar"' + (st.enviando ? ' disabled' : '') + '>' + esc(st.enviando ? t('sending') : t('send')) + '</button></div>';
    } else if (st.erro) h += '<p class="ltx-erro">' + esc(st.erro) + '</p>';
    // biblioteca
    h += '<h4>' + esc(t('lib')) + '</h4>';
    if (semTabela) h += '<p class="ltx-erro">' + esc(t('need361')) + '</p>';
    else if (!itens.length) h += '<p class="ltx-vazio">' + esc(t('empty')) + '</p>';
    else {
      const atual = st.atual && String(st.atual.id || '').replace(/^u:/, '');
      h += '<div class="ltx-grid">' + itens.map((x) => '<div class="ltx-card' + (atual === x.id ? ' sel' : '') + '" data-ltx-usar="' + esc(x.id) + '" title="' + esc(x.n) + '">'
        + '<img src="' + esc(x.thumb) + '" alt="" loading="lazy"><b>' + esc(x.n || '—') + '</b>' + (ehImg ? '' : '<small>' + esc(tamanhoTxt(x)) + '</small>')
        + '<button type="button" class="ltx-del" data-ltx-del="' + esc(x.id) + '" title="' + esc(t('del')) + '">&times;</button></div>').join('') + '</div>';
    }
    h += '<div class="ltx-acoes"><button type="button" class="ltx-no" data-ltx="fechar">' + esc(t('close')) + '</button></div>';
    box.innerHTML = h;
  }

  function fecha(resultado) {
    const ov = document.getElementById('ltx-ov');
    if (ov) ov.remove();
    document.removeEventListener('paste', aoColar, true);
    st.aberto = false;
    const r = st.resolve; st.resolve = null;
    if (r) r(resultado || null);
  }
  function guardaCampos() {
    const n = document.getElementById('ltx-nome'); if (n) st.nome = n.value;
    const w = document.getElementById('ltx-w'), hh = document.getElementById('ltx-h');
    if (w) { const v = parse(w.value); if (v) st.wmm = v; }
    if (hh) { const v = parse(hh.value); if (v) st.hmm = v; }
  }
  async function pegaArquivo(file) {
    if (!file) return;
    if (!/^image\//.test(file.type || '')) { st.erro = t('not_img'); render(); return; }
    try {
      guardaCampos();
      st.img = await lerImagem(file);
      st.file = file;
      st.erro = '';
      st.wmm = null; st.hmm = null;
      if (!st.nome) st.nome = String(file.name || '').replace(/\.[a-z0-9]+$/i, '').slice(0, 60);
    } catch (e) { st.erro = e.message || String(e); }
    render();
  }
  function aoColar(ev) {
    if (!st.aberto) return;
    const its = (ev.clipboardData && ev.clipboardData.items) || [];
    for (let i = 0; i < its.length; i++) {
      if (its[i].kind === 'file' && /^image\//.test(its[i].type)) { ev.preventDefault(); pegaArquivo(its[i].getAsFile()); return; }
    }
  }

  function escolher(opts) {
    opts = opts || {};
    if (st.aberto) fecha(null);
    css();
    Object.assign(st, { aberto: true, modo: opts.modo || 'textura', atual: opts.atual || null, img: null, file: null, nome: '', wmm: null, hmm: null, enviando: false, erro: '' });
    const ov = document.createElement('div');
    ov.id = 'ltx-ov';
    ov.innerHTML = '<div class="ltx-box" role="dialog" aria-modal="true"></div>';
    document.body.appendChild(ov);
    // clicar fora NÃO fecha (regra das telas com formulário) — só × / Fechar
    ov.addEventListener('click', async (ev) => {
      const a = ev.target.closest('[data-ltx]');
      const del = ev.target.closest('[data-ltx-del]');
      if (del) {
        ev.stopPropagation();
        const x = (lista || []).find((q) => q.id === del.dataset.ltxDel);
        if (!x || !confirm(t('del_q', { n: x.n || '—' }))) return;
        try { await excluir(x.id); } catch (e) { st.erro = t('err', { e: e.message || e }); }
        render();
        return;
      }
      const usar = ev.target.closest('[data-ltx-usar]');
      if (usar) { const x = (lista || []).find((q) => q.id === usar.dataset.ltxUsar); if (x) fecha(JSON.parse(JSON.stringify(x))); return; }
      if (!a) return;
      const k = a.dataset.ltx;
      if (k === 'fechar') { fecha(null); return; }
      if (k === 'arquivo') { const f = document.getElementById('ltx-file'); if (f) f.click(); return; }
      if (k === 'enviar' && st.img && !st.enviando) {
        guardaCampos();
        if (st.modo === 'imagem') { st.wmm = 1000; st.hmm = Math.round(1000 * (st.img.naturalHeight || 1) / (st.img.naturalWidth || 1)); }
        if (!(st.wmm > 0 && st.hmm > 0)) return;
        st.enviando = true; st.erro = ''; render();
        try {
          const c = await enviar(st.img, (st.nome || '').trim(), st.wmm, st.hmm);
          st.enviando = false;
          fecha(c);
        } catch (e) {
          st.enviando = false;
          st.erro = /user_textures|relation|schema cache|Bucket not found/i.test(String(e.message || e)) ? t('need361') : t('err', { e: e.message || e });
          render();
        }
      }
    });
    ov.addEventListener('change', (ev) => { if (ev.target.id === 'ltx-file') pegaArquivo(ev.target.files && ev.target.files[0]); });
    ov.addEventListener('input', (ev) => { if (ev.target.id === 'ltx-nome') st.nome = ev.target.value; });
    ov.addEventListener('dragover', (ev) => { ev.preventDefault(); const d = ov.querySelector('.ltx-drop'); if (d) d.classList.add('on'); });
    ov.addEventListener('dragleave', () => { const d = ov.querySelector('.ltx-drop'); if (d) d.classList.remove('on'); });
    ov.addEventListener('drop', (ev) => { ev.preventDefault(); const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]; pegaArquivo(f); });
    ov.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); fecha(null); } });
    document.addEventListener('paste', aoColar, true);
    render();
    return new Promise((ok) => { st.resolve = ok; });
  }

  // ------------------------------------------------------------ 3D
  // Textura no editor (THREE global r128): cache por url; quando a imagem
  // chega, redesenha. No render realista (ctx.carregaTextura) usa o
  // carregador de lá (o THREE é outro). Repeat sempre 1: o UV é que vem em
  // "medida real" (uvNoGrupo / paredes).
  const CACHE = {};
  let redPend = false;
  function redesenha() {
    if (redPend) return;
    redPend = true;
    setTimeout(() => {
      redPend = false;
      try { if (typeof renderProjectCanvas === 'function') renderProjectCanvas(); } catch (e) { /* ok */ }
      try {
        const w = document.getElementById('po-proj-3d-wrap');
        if (w && w.style.display !== 'none' && typeof generateProject3D === 'function') generateProject3D();
      } catch (e) { /* ok */ }
    }, 60);
  }
  function mapa(T, url, ctx) {
    if (!url || !T) return null;
    if (ctx && ctx.carregaTextura) {
      const m = ctx.carregaTextura(url);
      if (m) { m.wrapS = m.wrapT = T.RepeatWrapping; m.repeat.set(1, 1); }
      return m;
    }
    if (ctx && ctx.foto) return null;
    let tx = CACHE[url];
    if (!tx) {
      const ld = new T.TextureLoader();
      if (ld.setCrossOrigin) ld.setCrossOrigin('anonymous');
      tx = CACHE[url] = ld.load(url, () => redesenha(), undefined, () => console.warn('[texturas] não abriu', url));
      tx.wrapS = tx.wrapT = T.RepeatWrapping;
      if (T.sRGBEncoding) tx.encoding = T.sRGBEncoding;
      try { const r = ctx && ctx.renderer; if (r && r.capabilities) tx.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy()); } catch (e) { /* ok */ }
    }
    return tx;
  }
  // UV "caixa" em metros / medida real, por face (normal dominante), no
  // referencial do grupo do elemento — as peças da mesma geometria continuam
  // a textura uma na outra.
  function uvNoGrupo(g, m, tex) {
    if (!g || !m) return;
    const tw = (Number(tex && tex.t && tex.t[0]) || 1000) / 1000;
    const th = (Number(tex && tex.t && tex.t[1]) || Number(tex && tex.t && tex.t[0]) || 1000) / 1000;
    g.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.material || o.material.map !== m) return;
      const geo = o.geometry, pos = geo.attributes && geo.attributes.position;
      if (!pos) return;
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const nor = geo.attributes.normal;
      const ox = o.position ? o.position.x : 0, oy = o.position ? o.position.y : 0, oz = o.position ? o.position.z : 0;
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + ox, y = pos.getY(i) + oy, z = pos.getZ(i) + oz;
        const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
        let u, v;
        if (nx >= ny && nx >= nz) { u = z; v = y; } else if (ny >= nx && ny >= nz) { u = x; v = z; } else { u = x; v = y; }
        uv[i * 2] = u / tw; uv[i * 2 + 1] = v / th;
      }
      // construtor do PRÓPRIO THREE da geometria (vista 3D r128 × foto realista r181)
      geo.setAttribute('uv', new pos.constructor(uv, 2));
    });
  }

  // ------------------------------------------------------------ paredes
  // { '*': cópia (todas), '<segmentId>': cópia } — salvo dentro de
  // user_projects.floor_texture.walls (o jsonb do piso já é copiado em
  // duplicar/enviar/compartilhar; sem coluna nova).
  let paredesTex = {};
  window.projectWallTexDe = function (seg) {
    const k = seg && seg.id;
    return (k && paredesTex[k]) || paredesTex['*'] || null;
  };
  function paredesMudou() {
    try { if (typeof markProjectDirty === 'function') markProjectDirty(); } catch (e) { /* ok */ }
    redesenha();
  }
  (function embrulhaPiso() {
    if (typeof getProjectFloorForSave === 'function') {
      const orig = getProjectFloorForSave;
      window.getProjectFloorForSave = function () {
        const f = orig.apply(this, arguments);
        if (!Object.keys(paredesTex).length) return f;
        return Object.assign({}, f || { id: null }, { walls: JSON.parse(JSON.stringify(paredesTex)) });
      };
    }
    if (typeof restoreProjectFloor === 'function') {
      const orig = restoreProjectFloor;
      window.restoreProjectFloor = function (v) {
        paredesTex = (v && v.walls && typeof v.walls === 'object') ? JSON.parse(JSON.stringify(v.walls)) : {};
        const r = orig.apply(this, arguments);
        const m = document.getElementById('ltx-pw');
        if (m) renderParedes();
        return r;
      };
    }
  })();

  function paredesLista() {
    try { return (typeof getProjectWallGeometry === 'function' ? getProjectWallGeometry() : []) || []; } catch (e) { return []; }
  }
  function renderParedes() {
    const ov = document.getElementById('ltx-pw');
    if (!ov) return;
    const linha = (chave, rotulo, tx, herda) => '<div class="ltx-linha">'
      + (tx ? '<img src="' + esc(tx.thumb || tx.url) + '" alt="">' : '<i class="ltx-sem"></i>')
      + '<span>' + esc(rotulo) + '<small>' + esc(tx ? (tx.n || '—') + ' · ' + tamanhoTxt(tx) : (herda ? t('follows_all') : t('plain'))) + '</small></span>'
      + (tx && paredesTex[chave] ? '<button type="button" data-pw-off="' + esc(chave) + '">' + esc(t('remove')) + '</button>' : '')
      + '<button type="button" data-pw="' + esc(chave) + '">' + esc(t('choose')) + '</button></div>';
    let h = '<button type="button" class="ltx-x" data-pw-fechar="1" aria-label="×">&times;</button><h2>' + esc(t('walls_title')) + '</h2><p class="ltx-sub">' + esc(t('walls_sub')) + '</p>';
    h += linha('*', t('all_walls'), paredesTex['*'] || null, false);
    paredesLista().forEach((w) => {
      const k = w.segmentId;
      if (!k) return;
      h += linha(k, t('wall_n', { n: (Number(w.wallIndex) || 0) + 1 }), paredesTex[k] || paredesTex['*'] || null, !paredesTex[k] && !!paredesTex['*']);
    });
    h += '<div class="ltx-acoes"><button type="button" class="ltx-no" data-pw-fechar="1">' + esc(t('close')) + '</button></div>';
    ov.querySelector('.ltx-box').innerHTML = h;
  }
  function abreParedes() {
    css();
    let ov = document.getElementById('ltx-pw');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'ltx-pw';
      ov.innerHTML = '<div class="ltx-box" role="dialog" aria-modal="true" style="width:520px"></div>';
      // mesmo visual do #ltx-ov
      ov.style.cssText = 'position:fixed;inset:0;z-index:3550;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:18px';
      document.body.appendChild(ov);
      const b = ov.querySelector('.ltx-box');
      b.style.cssText = 'background:#fff;border-radius:14px;width:520px;max-width:100%;max-height:90vh;overflow:auto;padding:20px 22px;color:#2b2621;position:relative;box-shadow:0 12px 40px rgba(0,0,0,.25)';
      ov.addEventListener('click', (ev) => {
        if (ev.target === ov || ev.target.closest('[data-pw-fechar]')) { ov.remove(); return; }
        const off = ev.target.closest('[data-pw-off]');
        if (off) { delete paredesTex[off.dataset.pwOff]; paredesMudou(); renderParedes(); return; }
        const p = ev.target.closest('[data-pw]');
        if (p) {
          const k = p.dataset.pw;
          escolher({ modo: 'parede', atual: paredesTex[k] || null }).then((tx) => {
            if (!tx) return;
            paredesTex[k] = tx;
            paredesMudou();
            renderParedes();
          });
        }
      });
    }
    renderParedes();
  }


  // ------------------------------------------------------------ decoração (módulo)
  // 30/11 (Matt, print do "Countertop Stone Block": "não encontro como usar minhas
  // texturas nesse componente"). O bloco de pedra virou MÓDULO de decoração
  // (migration 362), então a textura entra no papel de cor dele: a cor de pedra
  // continua sendo a do catálogo (mesmo id — salvar/abrir/pedido não mudam), só
  // ganha texture_url + user_tex por cima. slot.userTex = { tex, base: {roleId:
  // colorId} } vai em order_items/slots (user_tex) e é reaplicado ao abrir.
  // Só decoração com cor de textura (pedra): NUNCA em módulo fabricado.
  function slotAceita(slot) {
    if (!slot || !slot.module || !slot.module.is_decoration || !slot.colorsByRole) return false;
    return Object.keys(slot.colorsByRole).some((r) => { const c = slot.colorsByRole[r]; return c && (c.render_kind === 'pedra' || c.user_tex); });
  }
  function sobrepoe(slot) {
    const ut = slot && slot.userTex;
    if (!ut || !ut.tex || !ut.tex.url || !slot.colorsByRole) return;
    slot._texOrig = slot._texOrig || {};
    Object.keys(ut.base || {}).forEach((r) => {
      const c = slot.colorsByRole[r];
      if (!c || c.id !== ut.base[r]) return;
      const orig = c.user_tex ? (slot._texOrig[r] || c) : c;
      slot._texOrig[r] = orig;
      slot.colorsByRole[r] = Object.assign({}, orig, { texture_url: ut.tex.url, user_tex: ut.tex, name: (ut.tex.n || orig.name) });
    });
  }
  function aplicaNoSlot(slot, tx) {
    if (!slot || !slot.colorsByRole) return;
    const base = {};
    slot._texOrig = slot._texOrig || {};
    Object.keys(slot.colorsByRole).forEach((r) => {
      const c = slot.colorsByRole[r];
      if (!c) return;
      if (c.user_tex) { base[r] = c.id; return; }
      if (c.render_kind === 'pedra' || c.texture_url) { base[r] = c.id; slot._texOrig[r] = c; }
    });
    slot.userTex = { tex: tx, base };
    sobrepoe(slot);
    slotMudou(slot);
  }
  function tiraDoSlot(slot) {
    if (!slot) return;
    Object.keys((slot.userTex && slot.userTex.base) || {}).forEach((r) => {
      if (slot._texOrig && slot._texOrig[r]) slot.colorsByRole[r] = slot._texOrig[r];
    });
    slot.userTex = null;
    slot._texOrig = {};
    slotMudou(slot);
  }
  function slotMudou(slot) {
    try { if (typeof recomputeProjectSlotPricing === 'function') recomputeProjectSlotPricing(slot); } catch (e) { /* ok */ }
    try { if (typeof renderProjectCanvas === 'function') renderProjectCanvas(); } catch (e) { /* ok */ }
    try { if (typeof markProjectDirty === 'function') markProjectDirty(); } catch (e) { /* ok */ }
    try { if (typeof renderProjectConfigPanel === 'function') renderProjectConfigPanel(); } catch (e) { /* ok */ }
  }
  function slotSel() {
    try {
      if (typeof selectedProjectSlotId === 'undefined' || !selectedProjectSlotId || typeof projectSlots === 'undefined') return null;
      return projectSlots.find((s) => s.id === selectedProjectSlotId) || null;
    } catch (e) { return null; }
  }
  function blocoPainel() {
    const panel = document.getElementById('po-proj-config-panel');
    const slot = slotSel();
    if (!panel || !slotAceita(slot) || panel.querySelector('.ltx-slot')) return;
    css();
    const tx = slot.userTex && slot.userTex.tex;
    const d = document.createElement('div');
    d.className = 'ltx-slot';
    d.innerHTML = (tx ? '<img src="' + esc(tx.thumb || tx.url) + '" alt="">' : '<i class="ltx-slot-sem"></i>')
      + '<span><small>' + esc(t('t_textura')) + '</small>' + (tx ? '<b>' + esc(tx.n || '—') + '</b>' : '<em>' + esc(t('slot_none')) + '</em>') + '</span>'
      + (tx ? '<button type="button" class="ltx-slot-off">' + esc(t('remove')) + '</button>' : '')
      + '<button type="button" class="ltx-slot-go">' + esc(t('slot_use')) + '</button>';
    d.addEventListener('click', (ev) => {
      if (ev.target.closest('.ltx-slot-off')) { tiraDoSlot(slot); return; }
      if (ev.target.closest('.ltx-slot-go')) {
        escolher({ modo: 'pedra', atual: tx || null }).then((novo) => { if (novo) aplicaNoSlot(slot, novo); });
      }
    });
    const cor = panel.querySelector('.po-proj-color-role-group');
    if (cor && cor.parentNode) cor.parentNode.insertBefore(d, cor); else panel.appendChild(d);
  }
  (function embrulhaPainel() {
    if (typeof renderProjectConfigPanel === 'function') {
      const orig = renderProjectConfigPanel;
      window.renderProjectConfigPanel = function () {
        const r = orig.apply(this, arguments);
        try { blocoPainel(); } catch (e) { console.warn('[texturas] painel', e); }
        return r;
      };
    }
    // trocar a cor pela paleta = volta pra pedra do catálogo (tira a textura própria)
    if (typeof applyColorToProjectSlot === 'function') {
      const orig = applyColorToProjectSlot;
      window.applyColorToProjectSlot = function (slot, roleId, color) {
        if (slot && slot.userTex && color && !color.user_tex && slot.userTex.base && slot.userTex.base[roleId]) {
          Object.keys(slot.userTex.base).forEach((r) => { if (r !== roleId && slot._texOrig && slot._texOrig[r]) slot.colorsByRole[r] = slot._texOrig[r]; });
          slot.userTex = null; slot._texOrig = {};
        }
        return orig.apply(this, arguments);
      };
    }
    // abrir projeto / favoritos / colar: reaplica por cima da cor de catálogo
    if (typeof buildProjectSlotsFromConfigs === 'function') {
      const orig = buildProjectSlotsFromConfigs;
      window.buildProjectSlotsFromConfigs = async function () {
        const r = await orig.apply(this, arguments);
        // devolve { restored, skipped } (não um array — 30/11: por isso a textura sumia ao abrir e no link 3D)
        try { (Array.isArray(r) ? r : ((r && r.restored) || [])).forEach((s) => { if (s && s.userTex) sobrepoe(s); }); } catch (e) { /* ok */ }
        return r;
      };
    }
  })();

  // Botões no menu Paredes (ao lado de Piso)
  function botoes() {
    const painel = document.getElementById('po-proj-dd-walls-panel');
    const piso = document.getElementById('po-proj-floor-btn');
    if (!painel || document.getElementById('po-proj-wall-tex-btn')) return;
    const mk = (id, svg, txt, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.id = id; b.className = 'po-tb-icon-card po-tb-icon-only';
      b.title = txt; b.setAttribute('aria-label', txt);
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">' + svg + '</svg><span>' + esc(txt) + '</span>';
      b.addEventListener('click', () => {
        try { if (window.LegnoTbMenus) window.LegnoTbMenus.menus.forEach((x) => x.fechar()); } catch (e) { /* ok */ }
        fn();
      });
      return b;
    };
    const bW = mk('po-proj-wall-tex-btn', '<rect x="3" y="4" width="18" height="16"/><path d="M3 9h18M3 14h18M9 4v5M15 9v5M9 14v6"/>', t('walls_btn'), abreParedes);
    const bL = mk('po-proj-tex-lib-btn', '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8" r="1.6"/>', t('lib_btn'), () => escolher({ modo: 'textura' }));
    if (piso && piso.parentNode === painel) { piso.after(bW); bW.after(bL); } else { painel.appendChild(bW); painel.appendChild(bL); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', botoes); else botoes();

  // troca de conta: biblioteca de outro usuário não pode ficar na memória
  let ultimoUid = null;
  setInterval(() => {
    const uid = logado() ? currentUser.id : null;
    if (uid !== ultimoUid) { ultimoUid = uid; lista = null; }
  }, 3000);

  window.LegnoTexturas = { escolher, mapa, uvNoGrupo, t, carregaLista, listaSync, aplicaNoSlot, tiraDoSlot };
})();
