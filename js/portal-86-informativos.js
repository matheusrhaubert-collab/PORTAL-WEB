// portal-86-informativos.js — INFORMATIVOS com histórico e "visto" (28/12/2026, migration 451)
//
// Matt: "quero criar um histórico de informativos, esses popups podem subir novidades,
// correções, avisos importantes. e deixa eles numa tela por data e com check ao lado tipo
// visto" / "o botão pode ter ver depois, ou visto. e sempre que ele abre o portal o popup
// aparece se ele não der visto" / "se ele não entrar por muito tempo, vai ter vários popups".
//
// POPUP: ao abrir o portal logado, um por vez ("1 de 3"), importantes primeiro e depois do
//   mais antigo pro mais novo. "Visto" grava e passa pro próximo. "Ver depois" fecha todos e
//   eles voltam na próxima abertura. Clicar fora não fecha. Espera Termos/cadastro/vídeo.
// TELA: botão "Informativos" na barra de cima (número = não vistos): lista por data, com o
//   check de cada um. Clicar abre o informativo.
// ADMIN: na mesma tela, criar / editar / publicar / ocultar e ver quem deu visto.
//
// Banco: my_notices(), notice_mark_seen(id), notice_seen_by(id); tabela portal_notices.
// SEM a 451 rodada: funciona só com o aviso do reajuste (portal-85) e o visto fica neste
// navegador; quando a 451 entrar, o visto local é mandado pro banco sozinho.
// Informativo com desenho próprio = slug + objeto { slug, titulo, desenha(el, lang) } em DESENHOS.
// Desligar: localStorage.legno_informativos_off = '1'.
(function () {
  'use strict';
  if (window.LegnoInformativos) return;
  try { if (localStorage.getItem('legno_informativos_off') === '1') return; } catch (e) { /* ok */ }

  const DESENHOS = {};
  if (window.LegnoAvisoReajuste) DESENHOS[window.LegnoAvisoReajuste.slug] = window.LegnoAvisoReajuste;

  const TXT = {
    en: {
      btn: 'Updates', tela: 'Updates and notices', vazio: 'No notices yet.',
      news: 'New', fix: 'Fix', important: 'Important', de: '{a} of {b}',
      depois: 'See later', visto: 'Seen', fechar: 'Close', q: 'Questions?', visto_em: 'Seen {d}', falta: 'Not seen yet', todos: 'All caught up.', n1: '1 not seen yet', nn: '{n} not seen yet',
      novo: '+ New notice', rascunho: 'Draft', viram: '{n} seen', editar: 'Edit', ninguem: 'Nobody yet.', popup_ate: 'Popup until {d}',
      f_novo: 'New notice', f_edit: 'Edit notice', f_tipo: 'Type', f_tit: 'Title', f_txt: 'Text', f_dica: 'Start a line with "- " for a list item. Use **bold** to highlight.', f_en: 'English (required)', f_pt: 'Portuguese', f_es: 'Spanish', f_vazio: 'If Portuguese or Spanish is empty, that customer sees the English version.',
      f_img: 'Picture (optional)', f_tira: 'Remove picture', f_ate: 'Show the popup until (optional)', f_ate_d: 'After this date it stays only in the history.', f_ver: 'Preview', f_rasc: 'Save as draft', f_pub: 'Publish', f_salvar: 'Save', f_ocultar: 'Hide from customers', f_volta: 'Cancel',
      f_conf: 'Publish now? Every user will see this popup the next time they open the portal.', f_conf_oc: 'Hide this notice from everyone?', e_tit: 'Write the title in English.', e_img: 'Could not read this picture.', e_salvar: 'Could not save: ', e_data: 'The popup date has already passed.', fixo: 'This notice has its own design in the code. Here you can change only the date and hide it.', sem_banco: 'To create notices, run migration 451 in Supabase first.'
    },
    pt: {
      btn: 'Informativos', tela: 'Informativos', vazio: 'Nenhum informativo ainda.',
      news: 'Novidade', fix: 'Correção', important: 'Importante', de: '{a} de {b}',
      depois: 'Ver depois', visto: 'Visto', fechar: 'Fechar', q: 'Dúvidas?', visto_em: 'Visto em {d}', falta: 'Ainda não visto', todos: 'Tudo visto.', n1: '1 ainda não visto', nn: '{n} ainda não vistos',
      novo: '+ Novo informativo', rascunho: 'Rascunho', viram: '{n} viram', editar: 'Editar', ninguem: 'Ninguém ainda.', popup_ate: 'Popup até {d}',
      f_novo: 'Novo informativo', f_edit: 'Editar informativo', f_tipo: 'Tipo', f_tit: 'Título', f_txt: 'Texto', f_dica: 'Comece a linha com "- " pra virar item de lista. Use **negrito** pra destacar.', f_en: 'Inglês (obrigatório)', f_pt: 'Português', f_es: 'Espanhol', f_vazio: 'Se o português ou o espanhol ficar vazio, esse cliente vê a versão em inglês.',
      f_img: 'Imagem (opcional)', f_tira: 'Tirar imagem', f_ate: 'Mostrar o popup até (opcional)', f_ate_d: 'Depois dessa data ele fica só no histórico.', f_ver: 'Ver como fica', f_rasc: 'Salvar rascunho', f_pub: 'Publicar', f_salvar: 'Salvar', f_ocultar: 'Ocultar dos clientes', f_volta: 'Cancelar',
      f_conf: 'Publicar agora? Todos os usuários vão ver este popup na próxima vez que abrirem o portal.', f_conf_oc: 'Ocultar este informativo de todo mundo?', e_tit: 'Escreva o título em inglês.', e_img: 'Não consegui ler esta imagem.', e_salvar: 'Não deu pra salvar: ', e_data: 'A data do popup já passou.', fixo: 'Este informativo tem desenho próprio no código. Aqui dá pra mudar só a data e ocultar.', sem_banco: 'Pra criar informativos, rode antes a migration 451 no Supabase.'
    },
    es: {
      btn: 'Comunicados', tela: 'Comunicados', vazio: 'Todavía no hay comunicados.',
      news: 'Novedad', fix: 'Corrección', important: 'Importante', de: '{a} de {b}',
      depois: 'Ver después', visto: 'Visto', fechar: 'Cerrar', q: '¿Preguntas?', visto_em: 'Visto el {d}', falta: 'Aún no visto', todos: 'Todo visto.', n1: '1 aún no visto', nn: '{n} aún no vistos',
      novo: '+ Nuevo comunicado', rascunho: 'Borrador', viram: '{n} lo vieron', editar: 'Editar', ninguem: 'Nadie todavía.', popup_ate: 'Popup hasta el {d}',
      f_novo: 'Nuevo comunicado', f_edit: 'Editar comunicado', f_tipo: 'Tipo', f_tit: 'Título', f_txt: 'Texto', f_dica: 'Empiece la línea con "- " para un ítem de lista. Use **negrita** para destacar.', f_en: 'Inglés (obligatorio)', f_pt: 'Portugués', f_es: 'Español', f_vazio: 'Si el portugués o el español queda vacío, ese cliente ve la versión en inglés.',
      f_img: 'Imagen (opcional)', f_tira: 'Quitar imagen', f_ate: 'Mostrar el popup hasta (opcional)', f_ate_d: 'Después de esa fecha queda solo en el historial.', f_ver: 'Vista previa', f_rasc: 'Guardar borrador', f_pub: 'Publicar', f_salvar: 'Guardar', f_ocultar: 'Ocultar a los clientes', f_volta: 'Cancelar',
      f_conf: '¿Publicar ahora? Todos los usuarios verán este popup la próxima vez que abran el portal.', f_conf_oc: '¿Ocultar este comunicado a todos?', e_tit: 'Escriba el título en inglés.', e_img: 'No se pudo leer esta imagen.', e_salvar: 'No se pudo guardar: ', e_data: 'La fecha del popup ya pasó.', fixo: 'Este comunicado tiene diseño propio en el código. Aquí solo se puede cambiar la fecha y ocultarlo.', sem_banco: 'Para crear comunicados, ejecute antes la migration 451 en Supabase.'
    }
  };
  function lang() { let l = 'en'; try { if (typeof I18n !== 'undefined' && I18n.getLanguage) l = String(I18n.getLanguage()).slice(0, 2); } catch (e) { /* en */ } return TXT[l] ? l : 'en'; }
  function T(k, v) { let s = TXT[lang()][k] || TXT.en[k] || k; Object.keys(v || {}).forEach(function (x) { s = s.replace('{' + x + '}', v[x]); }); return s; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function naLingua(o) { o = o || {}; const v = function (l) { return String(o[l] || '').trim(); }; return v(lang()) || v('en') || v('pt') || v('es'); }
  function dia(iso, comAno) {
    const d = new Date(iso); if (isNaN(d)) return '';
    return d.toLocaleDateString({ pt: 'pt-BR', en: 'en-US', es: 'es-ES' }[lang()], comAno ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });
  }
  // texto do admin → HTML seguro: escapa tudo e só depois troca **negrito** e "- item"
  function formata(txt) {
    let lista = false, h = '';
    esc(txt).split(/\r?\n/).forEach(function (l) {
      const it = /^\s*[-•]\s+/.test(l), c = l.replace(/^\s*[-•]\s+/, '').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      if (it !== lista) { h += it ? '<ul>' : '</ul>'; lista = it; }
      if (it) h += '<li>' + c + '</li>'; else if (c.trim()) h += '<p>' + c + '</p>';
    });
    return h + (lista ? '</ul>' : '');
  }

  const st = { uid: null, itens: [], banco: false, pronto: false, carregando: false, adiado: false, fila: [], total: 0 };
  const sb = function () { return typeof supabaseClient !== 'undefined' ? supabaseClient : null; };
  function usuario() { return (typeof currentUser !== 'undefined' && currentUser && currentUser.id) ? currentUser.id : null; }
  function admin() { return window.LEGNO_IS_ADMIN === true && st.banco; }
  function ocupado() { return !!document.querySelector('#dt-ov,#bv-ov,#bv-vid,#po-acesso-bloq,#inf-ov,#inf-tela'); }
  function chave(slugOuId) { return 'legno_informativo_visto_' + st.uid + '_' + slugOuId; }
  const naVisita = {};
  function vistoLocal(i) { const k = chave(i.slug || i.id); if (naVisita[k]) return naVisita[k]; try { return localStorage.getItem(k); } catch (e) { return null; } }
  function marcaLocal(i, iso) { const k = chave(i.slug || i.id); naVisita[k] = iso; try { localStorage.setItem(k, iso); } catch (e) { /* ok */ } }
  function pendente(i) { return i.active && !i.seen_at && i.popup && !(i.popup_until && Date.parse(i.popup_until) <= Date.now()); }
  function naoVistos() { return st.itens.filter(function (i) { return i.active && !i.seen_at && i.conta; }).length; }

  // ------------------------------------------------------------------ dados
  function fixos() {
    return Object.keys(DESENHOS).map(function (s) {
      const d = DESENHOS[s];
      return { id: s, slug: s, kind: d.kind, title: d.titulo, body: {}, active: true, published_at: d.data, popup_until: d.ate, popup: true, local: true };
    });
  }
  async function carrega() {
    const uid = usuario(); if (!uid || !sb() || st.carregando) return;
    st.carregando = true;
    try {
      const r = await sb().rpc('my_notices');
      if (usuario() !== uid) return;
      st.uid = uid;
      if (r.error) {
        // função não existe = 451 ainda não rodada → só o aviso fixo. Outro erro (rede) = tenta depois, sem incomodar.
        if (!/PGRST202|42883|could not find the function/i.test((r.error.code || '') + ' ' + (r.error.message || ''))) return;
        st.banco = false; st.itens = fixos();
      } else { st.banco = true; st.itens = r.data || []; }
      st.itens.forEach(function (i) {
        const v = !i.seen_at && vistoLocal(i);
        if (v) { i.seen_at = v; if (st.banco && i.active) grava(i); }   // visto dado sem banco/sem rede: manda agora
        i.conta = i.popup || !!i.seen_at;                              // antigo demais pra conta nova não vira "não visto"
      });
      st.pronto = true;
      pintaBotao(); if (document.getElementById('inf-tela')) pintaTela();
    } catch (e) { console.warn('[informativos]', e); } finally { st.carregando = false; }
  }
  function grava(i) { if (!st.banco || i.local) return; sb().rpc('notice_mark_seen', { p_id: i.id }).then(function (r) { if (r.error) console.warn('[informativos] visto:', r.error.message); }, function () { /* fica no navegador e vai na próxima */ }); }
  function daVisto(i) { if (i.seen_at) return; i.seen_at = new Date().toISOString(); marcaLocal(i, i.seen_at); grava(i); pintaBotao(); if (document.getElementById('inf-tela')) pintaTela(); }

  // ------------------------------------------------------------------ visual
  function css() {
    if (document.getElementById('inf-css')) return;
    const s = document.createElement('style'); s.id = 'inf-css';
    s.textContent =
      '.inf-fundo{position:fixed;inset:0;background:rgba(20,17,13,.66);display:flex;align-items:center;justify-content:center;padding:14px}#inf-tela{z-index:3650}#inf-ov{z-index:3700}' +
      '.inf-box{box-sizing:border-box;background:#fff;color:#2a241d;border-radius:16px;width:min(600px,100%);max-height:96vh;overflow:auto;padding:22px 26px;box-shadow:0 24px 60px rgba(0,0,0,.35);font-size:14px;line-height:1.45;text-align:left}' +
      '#inf-tela .inf-box{width:min(720px,100%);height:min(760px,94vh);padding:0;display:flex;flex-direction:column;overflow:hidden}' +
      '.inf-box h3{margin:0 0 16px;font-size:24px;line-height:1.2;color:#5b3b22}' +
      '.inf-cab{display:flex;align-items:center;gap:10px;margin-bottom:10px;color:#6b6157;font-size:13px}.inf-cab .inf-n{margin-left:auto;font-weight:700}' +
      '.inf-tag{display:inline-block;border-radius:99px;padding:3px 11px;font-size:12px;font-weight:700;white-space:nowrap}.inf-tag.news{background:#e6f1e6;color:#1f4a2a}.inf-tag.fix{background:#e5edf6;color:#1f4468}.inf-tag.important{background:#fbe6e3;color:#8f1d15}.inf-tag.rasc{background:#eee9e1;color:#5c564d}' +
      '.inf-corpo{font-size:15px}.inf-corpo p{margin:0 0 10px}.inf-corpo ul{margin:0 0 10px;padding-left:20px}.inf-corpo li{margin-bottom:5px}.inf-corpo img{display:block;width:100%;max-height:340px;object-fit:contain;border-radius:12px;margin-bottom:14px;background:#f4f0ea}' +
      '.inf-pe{display:flex;gap:10px;align-items:center;margin-top:18px}.inf-pe>div{margin-right:auto}.inf-box a{color:#8a5a33}' +
      '.inf-box button.inf-b{width:auto;margin:0;border:1px solid #8a5a33;border-radius:9px;padding:11px 24px;font-size:15px;font-weight:700;line-height:1.2;cursor:pointer;background:#8a5a33;color:#fff;box-shadow:none}.inf-box button.inf-b.sec{background:#fff;color:#6e4527;border-color:#d8cbbb}.inf-box button.inf-b.peq{padding:7px 14px;font-size:13px}.inf-box button.inf-b:disabled{opacity:.55;cursor:default}' +
      '.inf-box button:focus-visible{outline:3px solid #d9b48f;outline-offset:2px}' +
      '.inf-topo{display:flex;align-items:center;gap:12px;padding:20px 24px 14px;border-bottom:1px solid #ece5db}.inf-topo h3{margin:0;font-size:21px}.inf-topo span{color:#6b6157;font-size:13px}.inf-topo .inf-b{margin-left:auto!important}.inf-box button.inf-x{width:36px;height:36px;padding:0;margin:0;border:0;background:none;color:#5c564d;font-size:24px;line-height:1;cursor:pointer;border-radius:8px;box-shadow:none}.inf-topo .inf-x:only-of-type{margin-left:auto}' +
      '.inf-lista{overflow:auto;padding:6px 24px 24px;flex:1}.inf-dia{margin:18px 0 6px;font-size:13px;font-weight:700;color:#6b6157}' +
      '.inf-it{display:flex;align-items:center;gap:12px;border:1px solid #e3dacf;border-radius:12px;margin-bottom:8px;background:#fff}.inf-it.novo{background:#fdf7ef;border-color:#dcc3a6}' +
      '.inf-box button.inf-abre{flex:1;min-width:0;display:block;width:auto;margin:0;border:0;background:none;box-shadow:none;text-align:left;padding:13px 0 13px 16px;cursor:pointer;color:#2a241d;font:inherit;border-radius:12px}.inf-abre strong{display:block;font-size:15px;margin-top:5px;line-height:1.3}.inf-it:hover{border-color:#b98d5f}' +
      '.inf-ck{display:flex;align-items:center;gap:8px;padding-right:16px;font-size:13px;color:#6b6157;white-space:nowrap}.inf-ck i{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;border:2px solid #cbbba8;box-sizing:border-box;font-style:normal;font-size:14px;font-weight:700;color:#fff;flex:none}.inf-ck.ok i{background:#2f6b3c;border-color:#2f6b3c}.inf-ck.ok{color:#1f4a2a}' +
      '.inf-adm{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin:-3px 0 12px 16px;font-size:13px;color:#6b6157}.inf-box .inf-adm button{width:auto;margin:0;padding:2px 0;border:0;background:none;box-shadow:none;color:#8a5a33;font-size:13px;font-weight:600;text-decoration:underline;cursor:pointer}.inf-quem{flex-basis:100%;background:#f7f3ed;border-radius:8px;padding:8px 12px;max-height:150px;overflow:auto;color:#2a241d}' +
      '.inf-form{overflow:auto;padding:16px 24px 24px;flex:1}.inf-form label{display:block;margin:0 0 5px;font-weight:700;font-size:13px;color:#2a241d}.inf-form input:not([type=file]),.inf-form textarea,.inf-form select{display:block;width:100%;box-sizing:border-box;margin:0 0 10px;padding:9px 11px;border:1px solid #d8cbbb;border-radius:8px;font:inherit;font-size:14px;background:#fff;color:#2a241d}.inf-form textarea{min-height:84px;resize:vertical}.inf-form fieldset{border:1px solid #e3dacf;border-radius:12px;padding:12px 14px 4px;margin:0 0 12px}.inf-form legend{padding:0 6px;font-weight:700;color:#5b3b22}.inf-form small{display:block;color:#6b6157;margin:-4px 0 12px;font-size:12.5px}.inf-dois{display:grid;grid-template-columns:1fr 1fr;gap:14px}.inf-mini{max-width:180px;max-height:110px;border-radius:8px;display:block;margin:6px 0}.inf-erro{color:#8f1d15;font-weight:600;min-height:20px;margin:4px 0}.inf-form .inf-pe{flex-wrap:wrap;margin-top:8px}' +
      '#inf-btn{position:relative}#inf-btn b{min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#c0392b;color:#fff;font-size:11px;font-weight:700;line-height:18px;text-align:center;box-sizing:border-box}' +
      '@media(max-width:560px){.inf-box{padding:18px 16px}.inf-box h3{font-size:21px;margin-bottom:12px}.inf-topo{padding:14px 16px 12px;flex-wrap:wrap}.inf-topo span{order:5;flex-basis:100%}.inf-lista,.inf-form{padding-left:16px;padding-right:16px}.inf-it{flex-direction:column;align-items:stretch;gap:0}.inf-box button.inf-abre{padding:12px 14px 8px}.inf-ck{padding:0 14px 12px}#inf-ov .inf-pe{flex-wrap:wrap}#inf-ov .inf-pe>div{flex-basis:100%;text-align:center}#inf-ov .inf-pe .inf-b{flex:1;padding-left:10px;padding-right:10px}.inf-dois{grid-template-columns:1fr;gap:0}}';
    document.head.appendChild(s);
  }
  // atalhos do editor 3D (Delete, setas, Ctrl+Z...) não podem agir por trás da janela; Tab fica dentro
  function prende(ov) {
    ov.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key !== 'Tab') return;
      const f = Array.from(ov.querySelectorAll('a[href],button:not(:disabled),input,textarea,select')).filter(function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      const a = document.activeElement;
      if (e.shiftKey && (a === f[0] || !ov.contains(a))) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (a === f[f.length - 1] || !ov.contains(a))) { e.preventDefault(); f[0].focus(); }
    });
  }
  function janela(id, rotulo) {
    css();
    const ov = document.createElement('div'); ov.id = id; ov.className = 'inf-fundo';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', rotulo);
    prende(ov); document.body.appendChild(ov); return ov;
  }
  function tag(k) { return '<em class="inf-tag ' + esc(k) + '" style="font-style:normal">' + esc(T(k)) + '</em>'; }

  function corpo(el, i) {
    const d = i.slug && DESENHOS[i.slug];
    if (d) { d.desenha(el, lang()); return; }
    el.innerHTML = formata(naLingua(i.body));
    const poe = function (src) { if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src || '')) return; const im = document.createElement('img'); im.alt = ''; im.src = src; el.insertBefore(im, el.firstChild); };
    if (i.image) poe(i.image);
    else if (i.has_image && sb()) sb().from('portal_notices').select('image').eq('id', i.id).maybeSingle().then(function (r) { if (r.data) { i.image = r.data.image; poe(i.image); } }, function () { /* sem imagem, o texto basta */ });
  }
  // modo: 'fila' (ao abrir o portal) · 'ler' (pela tela) · 'previa' (admin)
  function abre(i, modo) {
    const velho = document.getElementById('inf-ov'); if (velho) velho.remove();
    const volta = document.activeElement;
    const ov = janela('inf-ov', naLingua(i.title));
    const pos = st.total - st.fila.length + 1;
    const ja = !!i.seen_at || modo === 'previa' || !i.active;
    ov.innerHTML = '<div class="inf-box"><div class="inf-cab">' + tag(i.kind) + '<span>' + esc(dia(i.published_at || new Date())) + '</span>' +
      (modo === 'fila' && st.total > 1 ? '<span class="inf-n">' + esc(T('de', { a: pos, b: st.total })) + '</span>' : '') + '</div>' +
      '<h3>' + esc(naLingua(i.title)) + '</h3><div class="inf-corpo"></div>' +
      '<div class="inf-pe"><div>' + esc(T('q')) + ' <a href="mailto:sales@legnocabinets.com">sales@legnocabinets.com</a></div>' +
      (ja ? '<button type="button" class="inf-b" data-a="fecha">' + esc(T('fechar')) + '</button>'
        : '<button type="button" class="inf-b sec" data-a="depois">' + esc(T('depois')) + '</button><button type="button" class="inf-b" data-a="visto">✓ ' + esc(T('visto')) + '</button>') + '</div></div>';
    corpo(ov.querySelector('.inf-corpo'), i);
    const sai = function () { ov.remove(); if (volta && volta.isConnected && volta.focus) volta.focus({ preventScroll: true }); };
    ov.addEventListener('click', function (e) {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.getAttribute('data-a');
      if (a === 'visto') daVisto(i);
      sai();
      if (modo !== 'fila') return;
      if (a === 'depois') { st.adiado = true; st.fila = []; return; }   // volta tudo na próxima abertura
      st.fila.shift(); if (st.fila.length) abre(st.fila[0], 'fila');
    });
    ov.querySelector('.inf-pe .inf-b:last-child').focus({ preventScroll: true });
  }
  function comecaFila() {
    st.fila = st.itens.filter(pendente).sort(function (a, b) {
      return ((b.kind === 'important') - (a.kind === 'important')) || (Date.parse(a.published_at) - Date.parse(b.published_at));
    });
    st.total = st.fila.length;
    if (st.total) abre(st.fila[0], 'fila');
  }

  // ------------------------------------------------------------------ botão e tela
  function pintaBotao() {
    let b = document.getElementById('inf-btn');
    if (!st.pronto || !usuario()) { if (b) b.style.display = 'none'; return; }
    if (!b) {
      const ref = document.getElementById('po-help-btn'); if (!ref) return;
      css(); b = document.createElement('button'); b.type = 'button'; b.id = 'inf-btn'; b.className = 'po-help-link';
      b.addEventListener('click', abreTela); ref.parentNode.insertBefore(b, ref);
    }
    const n = naoVistos();
    b.style.display = ''; b.innerHTML = esc(T('btn')) + (n ? '<b>' + n + '</b>' : '');
  }
  function abreTela() {
    if (document.getElementById('inf-tela')) return;
    const ov = janela('inf-tela', T('tela')); ov.innerHTML = '<div class="inf-box"></div>';
    ov.addEventListener('mousedown', function (e) { if (e.target === ov && !ov.querySelector('.inf-form')) ov.remove(); });
    ov.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !ov.querySelector('.inf-form')) ov.remove(); });
    ov.querySelector('.inf-box').addEventListener('click', cliqueTela);
    pintaTela(); const x = ov.querySelector('.inf-x'); if (x) x.focus();
    carrega();
  }
  function pintaTela() {
    const box = document.querySelector('#inf-tela .inf-box'); if (!box || box.querySelector('.inf-form')) return;
    const rolagem = (box.querySelector('.inf-lista') || {}).scrollTop || 0, n = naoVistos(); let ultimo = '';
    box.innerHTML = '<div class="inf-topo"><h3>' + esc(T('tela')) + '</h3>' + (st.itens.length ? '<span>' + esc(n === 1 ? T('n1') : n ? T('nn', { n: n }) : T('todos')) + '</span>' : '') +
      (admin() ? '<button type="button" class="inf-b peq" data-t="novo">' + esc(T('novo')) + '</button>' : '') + '<button type="button" class="inf-x" data-t="fecha" aria-label="' + esc(T('fechar')) + '"' + (admin() ? '' : ' style="margin-left:auto"') + '>×</button></div>' +
      '<div class="inf-lista">' + (window.LEGNO_IS_ADMIN === true && !st.banco ? '<p style="color:#8f1d15">' + esc(T('sem_banco')) + '</p>' : '') + (st.itens.map(function (i) {
        const d = i.active ? dia(i.published_at, true) : T('rascunho'), cab = d !== ultimo ? '<div class="inf-dia">' + esc(d) + '</div>' : ''; ultimo = d;
        const ok = !!i.seen_at, novo = i.active && !ok && i.conta;
        return cab + '<div class="inf-it' + (novo ? ' novo' : '') + '"><button type="button" class="inf-abre" data-t="ler" data-id="' + esc(i.id) + '">' + tag(i.kind) + '<strong>' + esc(naLingua(i.title)) + '</strong></button>' +
          (i.active ? '<div class="inf-ck' + (ok ? ' ok' : '') + '"><i aria-hidden="true">' + (ok ? '✓' : '') + '</i>' + esc(ok ? T('visto_em', { d: dia(i.seen_at) }) : T('falta')) + '</div>' : '') + '</div>' +
          (admin() ? '<div class="inf-adm">' + (i.active ? '<button type="button" data-t="quem" data-id="' + esc(i.id) + '">' + esc(T('viram', { n: i.seen_count || 0 })) + '</button>' : '') + '<button type="button" data-t="edita" data-id="' + esc(i.id) + '">' + esc(T('editar')) + '</button>' + (i.popup_until ? '<span>' + esc(T('popup_ate', { d: dia(diaDe(i.popup_until) + 'T12:00:00') })) + '</span>' : '') + '</div>' : '');
      }).join('') || '<p>' + esc(T('vazio')) + '</p>') + '</div>';
    box.querySelector('.inf-lista').scrollTop = rolagem;
  }
  function cliqueTela(e) {
    const b = e.target.closest('[data-t]'); if (!b) return;
    const a = b.getAttribute('data-t'), i = st.itens.find(function (x) { return x.id === b.getAttribute('data-id'); });
    if (a === 'fecha') document.getElementById('inf-tela').remove();
    else if (a === 'ler' && i) abre(i, 'ler');
    else if (a === 'novo') form(null);
    else if (a === 'edita' && i) form(i);
    else if (a === 'quem' && i) {
      const p = b.parentNode, ja = p.querySelector('.inf-quem'); if (ja) { ja.remove(); return; }
      const q = document.createElement('div'); q.className = 'inf-quem'; q.textContent = '…'; p.appendChild(q);
      sb().rpc('notice_seen_by', { p_id: i.id }).then(function (r) { q.innerHTML = r.error ? esc(r.error.message) : (r.data || []).map(function (x) { return '<div>✓ ' + esc(x.email) + ' · ' + esc(dia(x.seen_at)) + '</div>'; }).join('') || esc(T('ninguem')); }, function (er) { q.textContent = String(er); });
    }
  }

  // ------------------------------------------------------------------ admin: criar/editar
  // fim do dia escolhido no horário da Flórida (verão -04, inverno -05)
  function fimDoDia(d) {
    for (const f of ['-04:00', '-05:00']) {
      const t = new Date(d + 'T23:59:59' + f);
      if (t.toLocaleString('en-US', { timeZone: 'America/New_York', hour: '2-digit', hourCycle: 'h23' }).indexOf('23') === 0) return new Date(t.getTime() + 1000).toISOString();
    }
    return new Date(d + 'T23:59:59-05:00').toISOString();
  }
  function diaDe(iso) { return iso ? new Date(Date.parse(iso) - 1000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) : ''; }
  function reduz(file) {
    return new Promise(function (ok, erro) {
      const u = URL.createObjectURL(file), im = new Image();
      im.onerror = function () { URL.revokeObjectURL(u); erro(new Error('img')); };
      im.onload = function () {
        URL.revokeObjectURL(u); let lado = 1200;
        for (let k = 0; k < 6; k++) {
          const f = Math.min(1, lado / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(im.naturalWidth * f)); c.height = Math.max(1, Math.round(im.naturalHeight * f));
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
          const s = c.toDataURL('image/jpeg', 0.82); if (s.length < 600000) { ok(s); return; }
          lado = Math.round(lado * 0.75);
        }
        erro(new Error('img'));
      };
      im.src = u;
    });
  }
  function form(i) {
    const box = document.querySelector('#inf-tela .inf-box'), fixo = !!(i && i.slug && DESENHOS[i.slug]);
    const S = { image: null, mudouImg: false };
    const campo = function (l) {
      return '<fieldset><legend>' + esc(T('f_' + l)) + '</legend><label for="inf-t-' + l + '">' + esc(T('f_tit')) + '</label><input id="inf-t-' + l + '" maxlength="140" value="' + esc(i && i.title && i.title[l]) + '">' +
        '<label for="inf-x-' + l + '">' + esc(T('f_txt')) + '</label><textarea id="inf-x-' + l + '">' + esc(i && i.body && i.body[l]) + '</textarea></fieldset>';
    };
    const op = function (k) { return '<option value="' + k + '"' + (i && i.kind === k ? ' selected' : '') + '>' + esc(T(k)) + '</option>'; };
    box.innerHTML = '<div class="inf-topo"><h3>' + esc(T(i ? 'f_edit' : 'f_novo')) + '</h3></div><div class="inf-form">' + (fixo ? '<p>' + esc(T('fixo')) + '</p>' : '') +
      '<div class="inf-dois"><div' + (fixo ? ' hidden' : '') + '><label for="inf-tipo">' + esc(T('f_tipo')) + '</label><select id="inf-tipo">' + op('news') + op('fix') + op('important') + '</select></div>' +
      '<div><label for="inf-ate">' + esc(T('f_ate')) + '</label><input type="date" id="inf-ate" value="' + esc(diaDe(i && i.popup_until)) + '"><small>' + esc(T('f_ate_d')) + '</small></div></div>' +
      (fixo ? '' : campo('en') + campo('pt') + campo('es') + '<small>' + esc(T('f_dica')) + ' ' + esc(T('f_vazio')) + '</small>' +
        '<label for="inf-img">' + esc(T('f_img')) + '</label><input type="file" id="inf-img" accept="image/*"><div id="inf-img-v"></div>') +
      '<div class="inf-erro" role="alert"></div><div class="inf-pe"><button type="button" class="inf-b sec" data-f="volta">' + esc(T('f_volta')) + '</button>' +
      (i && i.active ? '<button type="button" class="inf-b sec" data-f="oculta">' + esc(T('f_ocultar')) + '</button>' : '') + '<div></div>' +
      '<button type="button" class="inf-b sec" data-f="ver">' + esc(T('f_ver')) + '</button>' +
      (i && i.active ? '<button type="button" class="inf-b" data-f="salva">' + esc(T('f_salvar')) + '</button>'
        : '<button type="button" class="inf-b sec" data-f="rasc">' + esc(T('f_rasc')) + '</button><button type="button" class="inf-b" data-f="pub">' + esc(T('f_pub')) + '</button>') + '</div></div>';
    const $ = function (s) { return box.querySelector(s); }, erro = function (m) { $('.inf-erro').textContent = m || ''; };
    const pintaImg = function () {
      const v = $('#inf-img-v'); if (!v) return;
      v.innerHTML = S.image ? '<img class="inf-mini" alt=""><button type="button" class="inf-b sec peq" data-f="tira">' + esc(T('f_tira')) + '</button>' : '';
      if (S.image) v.querySelector('img').src = S.image;
    };
    if (i && i.has_image) {
      sb().from('portal_notices').select('image').eq('id', i.id).maybeSingle().then(function (r) { if (r.data && !S.mudouImg) { S.image = r.data.image; pintaImg(); } }, function () { /* ok */ });
    }
    if (!fixo) $('#inf-img').addEventListener('change', function () {
      const f = this.files && this.files[0]; if (!f) return; erro('');
      reduz(f).then(function (s) { S.image = s; S.mudouImg = true; pintaImg(); }, function () { erro(T('e_img')); });
    });
    const junta = function (p) { const o = {}; ['en', 'pt', 'es'].forEach(function (l) { const v = $('#inf-' + p + '-' + l).value.trim(); if (v) o[l] = v; }); return o; };
    const dados = function () {
      const d = { popup_until: $('#inf-ate').value ? fimDoDia($('#inf-ate').value) : null };
      if (!fixo) { d.kind = $('#inf-tipo').value; d.title = junta('t'); d.body = junta('x'); }
      return d;
    };
    const fim = function () { $('.inf-form').remove(); pintaTela(); };
    $('.inf-form').addEventListener('click', async function (e) {
      const b = e.target.closest('[data-f]'); if (!b) return;
      const a = b.getAttribute('data-f'); erro('');
      if (a === 'volta') { fim(); return; }
      if (a === 'tira') { S.image = null; S.mudouImg = true; $('#inf-img').value = ''; pintaImg(); return; }
      const d = dados();
      if (a === 'ver') { abre(Object.assign({}, i || {}, d, { image: S.image, has_image: false }), 'previa'); return; }
      if (a !== 'oculta' && !fixo && !d.title.en) { erro(T('e_tit')); $('#inf-t-en').focus(); return; }
      const publica = a === 'pub' || (a === 'salva' && i.active);
      if (a === 'pub' && d.popup_until && Date.parse(d.popup_until) <= Date.now()) { erro(T('e_data')); return; }
      if (a === 'pub' && !confirm(T('f_conf'))) return;
      if (a === 'oculta' && !confirm(T('f_conf_oc'))) return;
      const linha = a === 'oculta' ? { active: false } : Object.assign(d, { active: publica });
      if (a === 'pub') linha.published_at = new Date().toISOString();
      if (a !== 'oculta' && !fixo && S.mudouImg) linha.image = S.image;
      const bs = box.querySelectorAll('[data-f]'); bs.forEach(function (x) { x.disabled = true; });
      let r;
      try { r = i ? await sb().from('portal_notices').update(linha).eq('id', i.id).select('id') : await sb().from('portal_notices').insert(linha).select('id'); } catch (er) { r = { error: er }; }
      if (r.error || !(r.data || []).length) { bs.forEach(function (x) { x.disabled = false; }); erro(T('e_salvar') + ((r.error && r.error.message) || '0')); return; }
      fim(); carrega();
    });
  }

  window.LegnoInformativos = { abrir: abreTela, atualizar: carrega, estado: function () { return st; } };

  // ------------------------------------------------------------------ partida
  let livre = 0, tentou = 0, idioma = '';
  setInterval(function () {
    const id = usuario();
    if (id !== st.uid && st.uid) { st.uid = null; st.pronto = false; st.itens = []; st.adiado = false; st.fila = []; livre = 0; tentou = 0; ['inf-ov', 'inf-tela'].forEach(function (x) { const el = document.getElementById(x); if (el) el.remove(); }); pintaBotao(); }
    if (!id) return;
    if (!st.pronto) { if (!st.carregando && Date.now() - tentou > 20000) { tentou = Date.now(); carrega(); } return; }
    if (idioma !== lang() || !document.getElementById('inf-btn')) { idioma = lang(); pintaBotao(); }
    if (st.adiado) return;
    if (ocupado()) { livre = 0; return; }
    if (++livre === 4) { st.adiado = true; comecaFila(); }   // ~3 s livre: Termos/cadastro abrem antes. Uma vez por abertura.
  }, 800);
})();
