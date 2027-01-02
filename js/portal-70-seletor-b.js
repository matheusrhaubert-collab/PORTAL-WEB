/* ==========================================================================
   portal-70 — SELETOR B (acabamento em resumo + painel lateral)
   2026-12-04, Matt: "a versão B das opções gostaria de visualizar só no
   perfil administrador por enquanto".

   SÓ ADMIN (window.LEGNO_IS_ADMIN === true). Não muda nenhum arquivo do
   portal: embrulha renderProjectConfigPanel e, depois que o painel do módulo
   é desenhado do jeito de sempre, MOVE os blocos de modelo da porta, modelo
   da gaveta, puxador e cada papel de cor pra um painel grande que abre ao
   lado da coluna da direita. Na coluna fica só um resumo (uma linha por
   bloco: foto do escolhido, nome, "Trocar ›").

   Os blocos movidos continuam DENTRO de #po-proj-config-panel (o painel
   grande é filho dele, com position:fixed), então todos os cliques e
   leituras do portal-06c/07 seguem funcionando igual — escolher redesenha o
   painel, e este embrulho põe o bloco novo no painel grande de novo.

   Desligar: localStorage.legno_seletorb_off = '1'.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__legnoSeletorB) return;
  window.__legnoSeletorB = true;

  const TXT = {
    pt: { change: 'Trocar ›', finish: 'Acabamento', done: 'Pronto', close: 'Fechar', search: 'Buscar', door: 'Modelo da porta', drawer: 'Modelo da gaveta', handle: 'Puxador', none: '—', tag: '', all: 'Todas', pulls: 'Alças', edge: 'Borda', solid: 'Lisas', wood: 'Madeiradas', mixed: 'Vários', black: 'Preto', fixed: 'só preto', allMods: 'Em todos os módulos', rod: 'Cabide', push: 'Abertura por toque' },
    en: { change: 'Change ›', finish: 'Finish', done: 'Done', close: 'Close', search: 'Search', door: 'Door model', drawer: 'Drawer model', handle: 'Handle', none: '—', tag: '', all: 'All', pulls: 'Pulls', edge: 'Edge', solid: 'Solids', wood: 'Woodgrains', mixed: 'Mixed', black: 'Black', fixed: 'black only', allMods: 'On all cabinets', rod: 'Closet rod', push: 'Push to open' },
    es: { change: 'Cambiar ›', finish: 'Acabado', done: 'Listo', close: 'Cerrar', search: 'Buscar', door: 'Modelo de puerta', drawer: 'Modelo de cajón', handle: 'Tirador', none: '—', tag: '', all: 'Todos', pulls: 'Tiradores', edge: 'Borde', solid: 'Lisos', wood: 'Maderados', mixed: 'Varios', black: 'Negro', fixed: 'solo negro', allMods: 'En todos los módulos', rod: 'Barra de colgar', push: 'Apertura por toque' }
  };
  const t = (k) => { const l = (window.I18n && I18n.getLanguage && I18n.getLanguage()) || (document.documentElement.lang || 'en').slice(0, 2); return (TXT[l] || TXT.en)[k] || TXT.en[k]; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ligado = () => {
    try { if (localStorage.getItem('legno_seletorb_off') === '1') return false; } catch (e) { /* sem storage */ }
    return true;
  };

  let aberto = null;      // chave do bloco aberto no painel grande
  let busca = '';
  let filtroCor = 'all';
  let filtroPux = 'all';   // aba do puxador: all | knob | pull | pull:128 | edge
  let abertoTodos = null, seqTodos = 0;
  let slotDoAberto = null;

  function css() {
    if (document.getElementById('psb-css')) return;
    const s = document.createElement('style');
    s.id = 'psb-css';
    s.textContent = `
.psb-rows{display:flex;flex-direction:column;gap:4px;margin:8px 0 10px}
.psb-rows h4{margin:2px 2px 0;font-size:12px;font-weight:600;color:#6b645b;display:flex;justify-content:space-between;align-items:baseline}
.psb-rows h4 small{font-weight:600;font-size:10px;color:#8a6a3b}
.psb-row{display:flex;align-items:center;gap:14px;width:100%;min-height:76px;margin:0!important;padding:7px 12px 7px 7px;border-radius:12px;border:1px solid #e6e2dc;background:#fff;color:#1d1b18;text-align:left;cursor:pointer}
.psb-row:hover{background:#faf7f2}
.psb-row.on{border:2px solid #8a6a3b;background:#f6f1e8}
.psb-th{width:62px;height:62px;flex:none;border-radius:8px;border:0;background:#fff;overflow:hidden;display:flex;align-items:center;justify-content:center}
.psb-th>*{margin:auto!important;flex:none}
.psb-th>svg{width:80%!important;height:80%!important}
.psb-th>img:not(.psb-foto),.psb-th>span[style*="background"]{width:100%!important;height:100%!important;object-fit:cover}
.psb-th>img.psb-foto{width:100%!important;height:100%!important;object-fit:contain!important}
.psb-row[data-psb="drawer"] .psb-th>*,.psb-row[data-psbt="drawer"] .psb-th>*{width:86%!important;height:86%!important;object-fit:contain!important}
.psb-th .po-proj-handle-foto{display:flex!important;align-items:center;justify-content:center;width:100%;height:100%}
.psb-th .po-proj-handle-foto img{width:100%!important;height:100%!important;object-fit:contain!important;border-radius:0!important}
.psb-th .po-proj-handle-foto svg{width:80%!important;height:80%!important}
.psb-row.on .psb-th{background:#fff}
.psb-th img,.psb-th span{width:100%;height:100%;object-fit:cover;display:block}
.psb-th svg{max-width:100%;max-height:100%}
.psb-th-multi{width:auto!important;height:auto!important;gap:6px;background:none!important;overflow:visible;align-items:flex-start!important}
.psb-th-multi>.psb-mini{width:62px!important;height:auto!important;margin:0!important;display:flex;flex-direction:column;align-items:center;gap:3px;cursor:pointer;background:none!important}
.psb-th-multi .psb-mini-q{display:block;width:62px!important;height:62px!important;border-radius:8px;overflow:hidden;box-shadow:0 0 0 1px #e6e2dc}
.psb-th-multi>.psb-mini:hover .psb-mini-q,.psb-th-multi>.psb-mini.on .psb-mini-q{box-shadow:0 0 0 2px #8a6a3b}
.psb-th-multi .psb-mini-q>img,.psb-th-multi .psb-mini-q>span{width:100%!important;height:100%!important;object-fit:cover;display:block}
.psb-th-multi>.psb-mini>em{display:block;width:62px;font-style:normal;font-size:9.5px;line-height:1.15;color:#6b645b;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.psb-th-4>.psb-mini,.psb-th-4 .psb-mini-q,.psb-th-4>.psb-mini>em{width:50px!important}
.psb-th-4 .psb-mini-q{height:50px!important}
.psb-th-4{gap:4px}
.psb-th-4~.psb-tx strong{font-size:13px}
.psb-th-multi>.psb-mais{width:28px!important;height:50px!important;justify-content:center;background:#f1eee9!important;border-radius:8px;color:#6b645b;font-size:12px;font-weight:700;cursor:default}
.psb-tx{flex:1;display:flex;flex-direction:column;min-width:0}
.psb-tx small{font-size:12.5px;color:#6b645b}
.psb-tx strong{font-size:15.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.psb-go{font-size:13px;font-weight:600;color:#8a6a3b;white-space:nowrap}
.psb-fixo{cursor:default}.psb-fixo .psb-go-fixo{color:#9a958d;font-weight:500;font-size:12px}
.psb-cofre{display:none}
.psb-pux{display:flex;flex-direction:column;gap:8px;padding:8px 10px 10px;border:1px solid #e6e2dc;border-radius:12px;background:#fff;color:#1d1b18}
.psb-pux .po-proj-handle-so-peca{margin:0!important}
.psb-pux .po-proj-handle-peca-reset{width:auto!important;flex:none;margin:0!important}
.psb-pux .po-proj-handle-opts{gap:2px}
.psb-pux .po-proj-handle-opt svg[viewBox="0 0 30 42"]{width:28px;height:39px}
.psb-pux .po-proj-handle-quadro{flex-direction:column;margin:0;padding:0;border:0}
.psb-pux .po-proj-handle-col+.po-proj-handle-col{border-left:0;padding-left:0;border-top:1px solid #f0ece6;padding-top:8px}
.psb-pux-usados .hint{display:block;font-size:11px;margin:0 0 3px}
.psb-pux-usados>div{display:flex;flex-wrap:wrap;gap:6px}
.psb-pux-usados button{width:46px;height:46px;min-width:0;min-height:0;margin:0;padding:2px;border-radius:8px;border:1px solid #e2ddd6;background:#fff;overflow:hidden;cursor:pointer;display:flex;align-items:center;justify-content:center}
.psb-pux-usados button:hover{border-color:#c3a679}
.psb-pux-usados button.on{border:2px solid #8a6a3b}
.psb-pux-usados .po-proj-handle-foto{display:flex!important;align-items:center;justify-content:center;width:100%;height:100%}
.psb-pux-usados img,.psb-pux-usados svg{width:100%!important;height:100%!important;object-fit:contain!important}
.psb-fly{position:fixed;z-index:1200;background:#fff;color:#1d1b18;border-radius:16px;box-shadow:0 14px 44px rgba(40,30,15,.26);display:flex;flex-direction:column;overflow:hidden}
.psb-hd{display:flex;align-items:center;gap:10px;padding:14px 16px 10px;border-bottom:1px solid #f0ece6}
.psb-hd h3{margin:0;flex:1;font-size:18px;line-height:1.2;color:#1d1b18}
.psb-hd input{width:160px;height:38px!important;min-height:0!important;margin:0!important;box-sizing:border-box;align-self:center;border:1px solid #ddd7cf;border-radius:19px;padding:0 14px;font-size:13px;background:#fff;color:#1d1b18}
.psb-x{width:38px!important;height:38px!important;min-width:0!important;min-height:0!important;margin:0!important;padding:0!important;box-sizing:border-box;flex:none;align-self:center;display:flex!important;align-items:center;justify-content:center;border-radius:50%!important;border:1px solid #e2ddd6;background:#fff;color:#6b645b;line-height:0;cursor:pointer}
.psb-x svg{display:block;width:14px;height:14px}
.psb-bd{flex:1;overflow:auto;padding:14px 16px}
.psb-ft{display:flex;justify-content:flex-end;padding:10px 16px;border-top:1px solid #f0ece6}
.psb-ok{min-height:42px;padding:0 22px;border:0;border-radius:10px;background:#8a6a3b;color:#fff;font-weight:600;cursor:pointer}
.psb-bd>.po-proj-config-door-models>.po-proj-config-section-label,.psb-bd>.po-proj-color-role-group>label{display:none}
.psb-bd .po-proj-door-model-cards{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.psb-bd .po-proj-door-model-card:not(.po-proj-handle-card){width:auto!important;min-height:0;height:auto!important;padding:10px 8px!important;border-radius:12px}
.psb-bd .po-proj-door-model-card:not(.po-proj-handle-card) svg{width:100%!important;height:auto!important;max-height:170px}
.psb-bd .po-proj-door-model-card span{font-size:13px;font-weight:600}
.psb-bd .po-proj-color-swatches{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px 12px}
.psb-bd .po-proj-color-swatch{width:auto!important;height:auto!important;border:0!important;background:none!important;padding:0!important;display:flex;flex-direction:column;gap:6px;cursor:pointer}
.psb-bd .po-proj-color-swatch img,.psb-bd .po-proj-color-swatch span{width:100%!important;height:auto!important;aspect-ratio:1.3;border-radius:12px;border:1px solid #e2ddd6;box-sizing:border-box}
.psb-bd .po-proj-color-swatch::after{content:attr(title);font-size:12.5px;font-weight:600;text-align:center;line-height:1.2;color:#1d1b18}
.psb-bd .po-proj-color-swatch.selected img,.psb-bd .po-proj-color-swatch.selected span{outline:3px solid #8a6a3b;outline-offset:-1px}
.psb-bd .po-proj-color-swatch:hover img{outline:2px solid #c3a679}
.psb-bd .po-proj-handle-details>summary{display:none!important}
.psb-bd .po-proj-handle-card{width:auto!important}
.psb-bd [data-psb-hide]{display:none!important}
.psb-bd .po-proj-color-swatch,.psb-bd .po-proj-color-swatch:hover,.psb-bd .po-proj-color-swatch.selected{box-shadow:none!important;border-radius:0!important;overflow:visible!important}
.psb-bd .po-proj-color-swatch img,.psb-bd .po-proj-color-swatch span{display:block!important;object-fit:cover}
.psb-flt{display:flex;flex-wrap:wrap;gap:6px;padding:10px 16px 0}
.psb-flt button{min-height:34px;border-radius:17px;padding:0 14px;font-size:13px;font-weight:600;border:1px solid #ddd7cf;background:#fff;color:#1d1b18;cursor:pointer}
.psb-flt .psb-sep{width:1px;align-self:stretch;margin:4px 2px;background:#e2ddd6}
.psb-bd .po-proj-handle-grupo[data-psb-hide],.psb-bd .psb-pux-antes[data-psb-hide]{display:none!important}
.psb-flt button.on{background:#1d1b18;border-color:#1d1b18;color:#fff}
.psb-bd .po-proj-door-model-card .psb-foto{display:block;width:100%;aspect-ratio:0.82;object-fit:cover;border-radius:10px;background:#f6f5f3}
.psb-bd .po-proj-door-model-card:not(.po-proj-handle-card){background:#fff!important;color:#1d1b18!important;border:1px solid #e2ddd6!important;box-shadow:none!important;display:flex!important;flex-direction:column;gap:6px;align-items:stretch}
.psb-bd .po-proj-door-model-card.selected:not(.po-proj-handle-card){border:3px solid #8a6a3b!important}
.psb-th .psb-foto{width:100%;height:100%;object-fit:cover}
body.psb-aberto #po-proj-canvas-camera-hud{visibility:hidden}
body.psb-todos-on #po-proj-side-color-panel{display:none!important}
body.psb-todos-on #po-proj-side-model-panel .po-proj-side-model>label,body.psb-todos-on #po-proj-side-model-panel .po-proj-side-model>.hint:not(.po-proj-side-model-aviso){display:none}
.psb-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px 12px}
.psb-sw{display:flex;flex-direction:column;gap:6px;padding:0;border:0;background:none;cursor:pointer;color:#1d1b18;text-align:center}
.psb-sw img,.psb-sw i{display:block;width:100%;aspect-ratio:1.3;object-fit:cover;border-radius:12px;border:1px solid #e2ddd6;box-sizing:border-box}
.psb-sw span{font-size:12.5px;font-weight:600;line-height:1.2}
.psb-sw.on img,.psb-sw.on i{outline:3px solid #8a6a3b;outline-offset:-1px}
.psb-sw:hover img,.psb-sw:hover i{outline:2px solid #c3a679}
.psb-sw small{display:block;font-size:11px;font-weight:400;color:#6f675d;line-height:1.25;margin-top:2px}
@media(max-width:1100px){.psb-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:1100px){.psb-bd .po-proj-color-swatches{grid-template-columns:repeat(3,minmax(0,1fr))}}
`;
    document.head.appendChild(s);
  }

  // Thumb do item escolhido de um bloco.
  function thumbDe(sel) {
    if (!sel) return '';
    const im = sel.querySelector('img');
    if (im) return `<img src="${esc(im.getAttribute('src'))}" alt="">`;
    const sp = sel.querySelector('span[style*="background"]');
    if (sp) return `<span style="${esc(sp.getAttribute('style'))}"></span>`;
    const sv = sel.querySelector('svg');
    if (sv) return sv.outerHTML;
    return '';
  }

  // Miniatura do puxador: o visual inteiro do cartão (foto, ou o desenho quando
  // não tem foto / "sem puxador"), centralizado pelo CSS.
  function thumbPux(sel) {
    if (!sel) return '';
    const f = sel.querySelector('.po-proj-handle-foto');
    if (f) return f.outerHTML;
    const sv = sel.querySelector('svg');
    return sv ? sv.outerHTML : thumbDe(sel);
  }
  // COLUNA DA DIREITA 40% MAIS LARGA (05/12, Matt: "aumentar essa barra lateral
  // toda da direita mais 40% na largura") — uma vez por navegador, a partir da
  // largura que a pessoa já tinha; depois ela continua ajustável na alça.
  function alargaColunaUmaVez() {
    try {
      if (localStorage.getItem('legno_psb_largura_v1') === '1') return;
      if (typeof projectConfigWidthPx === 'undefined' || typeof applyProjectColumnWidths !== 'function') return;
      const max = typeof PROJECT_COLUMN_MAX_PX !== 'undefined' ? PROJECT_COLUMN_MAX_PX : 460;
      projectConfigWidthPx = Math.min(max, Math.round(projectConfigWidthPx * 1.4));
      localStorage.setItem('legno_project_config_width_px', String(projectConfigWidthPx));
      localStorage.setItem('legno_psb_largura_v1', '1');
      applyProjectColumnWidths();
      window.dispatchEvent(new Event('resize'));
    } catch (e) { /* sem storage: fica como está */ }
  }

  // Cabide (Rod) é item comprado, só existe preto (05/12, Matt): linha fixa,
  // sem "Trocar", nos dois modos.
  const ROD_RE = /\brod\b|cabide|perchero|var[aã]o/i;
  function ehRod(nome) { return ROD_RE.test(String(nome || '')); }
  const THUMB_PRETO = '<span style="display:block;width:100%;height:100%;border-radius:8px;background:#1f1f1f"></span>';
  // CORES MISTURADAS (05/12, Matt: "quando tem mais de uma, cabem uns 3
  // quadrinhos lado a lado; se passar de 3 coloca +... o usuário pode trocar só
  // os selecionados daquela cor e não interfere nos outros"): um quadrinho por
  // cor (as 3 mais usadas, depois "+N"). Clicar num quadrinho abre a troca SÓ
  // pros módulos que estão com aquela cor (abertoTodos = 'tc:<papel>|<cor>').
  function multiHtml(b) {
    const l = b.multi || [];
    const mostra = l.slice(0, 4); // até 4 quadrados (nome embaixo); mais que isso = 4 + "+N"
    const resto = l.length - mostra.length;
    return `<span class="psb-th psb-th-multi${l.length >= 4 ? ' psb-th-4' : ''}">${mostra.map((x) => `<span class="psb-mini${String(abertoTodos || '') === b.key + '|' + x.c.id ? ' on' : ''}" data-psb-sub="${esc(x.c.id)}" title="${esc(x.c.name)} (${x.n})"><span class="psb-mini-q">${thumbCor(x.c)}</span><em>${esc(x.c.name)}</em></span>`).join('')}${resto > 0 ? `<span class="psb-mini psb-mais" title="${esc(l.slice(mostra.length).map((x) => x.c.name).join(', '))}">+${resto}</span>` : ''}</span>`;
  }
  function linhaHtml(b, attr, on) {
    if (b.fixo) return `<div class="psb-row psb-fixo"><span class="psb-th">${THUMB_PRETO}</span><span class="psb-tx"><small>${esc(b.label)}</small><strong>${esc(t('black'))}</strong></span><span class="psb-go psb-go-fixo">${esc(t('fixed'))}</span></div>`;
    return `<button type="button" class="psb-row${on ? ' on' : ''}" ${attr}="${esc(b.key)}" aria-expanded="${on}">
        ${b.multi ? multiHtml(b) : `<span class="psb-th">${b.thumb}</span>`}
        <span class="psb-tx"><small>${esc(b.label)}</small><strong>${esc(b.value)}</strong></span>
</button>`;
  }

  // Lê os blocos que o painel do módulo acabou de desenhar.
  function blocos(panel) {
    const out = [];
    panel.querySelectorAll(':scope > .po-proj-config-door-models').forEach((el) => {
      if (el.classList.contains('po-proj-config-handles')) {
        const sel = el.querySelector('.po-proj-handle-card.selected');
        out.push({ key: 'handle', el, label: t('handle'), value: sel ? (sel.getAttribute('title') || '') : t('none'), thumb: thumbPux(sel) });
      } else if (el.classList.contains('po-proj-config-drawer-models')) {
        const sel = el.querySelector('.po-proj-door-model-card.selected');
        out.push({ key: 'drawer', el, label: t('drawer'), value: sel ? (sel.getAttribute('title') || '') : t('none'), thumb: thumbDe(sel) });
      } else if (el.classList.contains('po-proj-config-rod-models')) {
        // cabide preto/cromado/dourado (12/12, portal-78)
        const sel = el.querySelector('.po-rod-card.selected');
        out.push({ key: 'rod', el, label: t('rod'), value: sel ? (sel.getAttribute('title') || '') : t('none'), thumb: thumbDe(sel) });
      } else if (el.classList.contains('po-proj-config-push-models')) {
        // abertura por toque (02/01/2027, portal-89)
        const sel = el.querySelector('.po-push-card.selected');
        out.push({ key: 'push', el, label: t('push'), value: sel ? (sel.getAttribute('title') || '') : t('none'), thumb: thumbDe(sel) });
      } else if (el.querySelector('[data-door-model-id]')) {
        const sel = el.querySelector('.po-proj-door-model-card.selected');
        out.push({ key: 'door', el, label: t('door'), value: sel ? (sel.getAttribute('title') || '') : t('none'), thumb: (sel && fotoPorta(sel.getAttribute('title'))) ? `<img class="psb-foto" src="${esc(fotoPorta(sel.getAttribute('title')))}" alt="">` : thumbDe(sel) });
      }
    });
    const cores = panel.querySelector(':scope > .po-proj-config-colors');
    if (cores) {
      cores.querySelectorAll('.po-proj-color-role-group').forEach((g, i) => {
        const sel = g.querySelector('.po-proj-color-swatch.selected');
        const lab = (g.querySelector('label') || {}).textContent || '';
        out.push({ key: 'cor:' + i + ':' + lab, el: g, label: lab, value: sel ? (sel.getAttribute('title') || '') : t('none'), thumb: thumbDe(sel), cor: true, fixo: ehRod(lab) });
      });
    }
    return out;
  }

  // Foto da porta (Gemini, 04/12) no lugar do desenho, pelo nome do modelo
  const FOTO_BASE = 'assets/door-models/';
  function fotoPorta(nome) {
    const n = String(nome || '').toLowerCase();
    let k = null;
    if (/flat/.test(n)) k = /horiz/.test(n) ? 'flat_h' : 'flat_v';
    else if (/shaker/.test(n) && /(glass|vidro|vidrio)/.test(n)) k = 'shaker_glass';
    else if (/shaker/.test(n)) k = 'shaker_panel';
    else if (/(glass|vidro|vidrio)/.test(n) && /alum/.test(n)) k = 'glass_alu';
    return k ? FOTO_BASE + k + '.jpg?v=20261205b' : null;
  }
  function trocaFotos(raiz) {
    raiz.querySelectorAll('.po-proj-door-model-card:not(.po-proj-handle-card):not(.po-proj-drawer-model-card)').forEach((c) => {
      const f = fotoPorta(c.getAttribute('title'));
      const sv = c.querySelector('svg');
      if (!f || !sv || c.querySelector('.psb-foto')) return;
      const im = document.createElement('img'); im.className = 'psb-foto'; im.src = f; im.alt = '';
      sv.replaceWith(im);
    });
  }
  // lisa x madeirada pela cor do cadastro (has_grain)
  function marcaVeio(raiz) {
    const slot = (typeof projectSlots !== 'undefined' && typeof selectedProjectSlotId !== 'undefined') ? projectSlots.find((s) => s.id === selectedProjectSlotId) : null;
    if (!slot || typeof projectSlotColorOptions !== 'function') return false;
    let algum = false;
    raiz.querySelectorAll('.po-proj-color-swatch[data-color-id]').forEach((el) => {
      let c = null;
      try { c = (projectSlotColorOptions(slot, el.dataset.roleId) || []).find((x) => String(x.id) === el.dataset.colorId); } catch (e) { c = null; }
      if (!c) return;
      el.setAttribute('data-psb-grain', c.has_grain ? 'w' : 's'); algum = true;
    });
    return algum;
  }
  function posiciona(fly, panel) {
    const r = panel.getBoundingClientRect();
    const larg = Math.min(560, r.left - 40);
    if (larg >= 340) {
      fly.style.width = larg + 'px';
      fly.style.left = (r.left - 12 - larg) + 'px';
      fly.style.top = Math.max(12, r.top) + 'px';
      fly.style.bottom = '16px';
      fly.style.right = 'auto';
    } else {                       // tela estreita: centralizado
      fly.style.left = '12px'; fly.style.right = '12px'; fly.style.top = '60px'; fly.style.bottom = '16px'; fly.style.width = 'auto';
    }
  }

  function filtra(fly) {
    const q = busca.trim().toLowerCase();
    fly.querySelectorAll('.psb-bd .po-proj-color-swatch, .psb-bd .po-proj-handle-card, .psb-bd .po-proj-door-model-card, .psb-bd .psb-sw').forEach((el) => {
      const g = el.getAttribute('data-psb-grain');
      const okF = filtroCor === 'all' || !g || (filtroCor === 'w' ? g === 'w' : g === 's');
      const ok = okF && (!q || (el.getAttribute('title') || el.textContent || '').toLowerCase().includes(q));
      if (ok) el.removeAttribute('data-psb-hide'); else el.setAttribute('data-psb-hide', '');
    });
    // abas do puxador: some o grupo fora da aba e o grupo sem cartão visível
    fly.querySelectorAll('.psb-bd [data-psb-pt]').forEach((gr) => {
      const tp = gr.getAttribute('data-psb-pt');
      let ok = filtroPux === 'all' || tp === filtroPux || (filtroPux === 'pull' && tp.indexOf('pull:') === 0);
      if (ok && gr.querySelector('.po-proj-handle-card') && !gr.querySelector('.po-proj-handle-card:not([data-psb-hide])')) ok = false;
      if (ok) gr.removeAttribute('data-psb-hide'); else gr.setAttribute('data-psb-hide', '');
    });
  }

  // ABAS POR TIPO DE PUXADOR (2026-12-05, Matt: "colocar as abas com tipos
  // de puxador pra filtrar melhor"): Todos · Knobs · Alças (todas) · Borda,
  // e cada medida de alça. Tipo de cada grupo tirado do título que o
  // portal-07 põe (projectHandleGroups); "Sem puxador" fica só em Todos.
  function abasPux(fly) {
    const bd = fly.querySelector('.psb-bd');
    const grupos = bd ? Array.from(bd.querySelectorAll('.po-proj-handle-grupo')) : [];
    if (grupos.length < 2) return;
    const tr = (k) => { try { return (window.I18n && I18n.t(k)) || ''; } catch (e) { return ''; } };
    const tKnob = tr('project.handle_group_knobs'), tEdge = tr('project.handle_group_edge');
    const medidas = [];
    grupos.forEach((gr) => {
      const tit = ((gr.querySelector('.po-proj-handle-grupo-titulo') || {}).textContent || '').replace(/\s*·\s*\d+\s*$/, '').trim();
      let tp;
      if (tKnob && tit === tKnob) tp = 'knob';
      else if (tEdge && tit === tEdge) tp = 'edge';
      else { const mm = (tit.match(/(\d+)\s*mm/i) || [])[1]; tp = mm ? 'pull:' + mm : 'pull:?'; if (mm) medidas.push(mm); }
      gr.setAttribute('data-psb-pt', tp);
    });
    Array.from(bd.querySelectorAll('.po-proj-door-model-cards')).forEach((c) => {
      if (!c.closest('.po-proj-handle-grupo') && c.querySelector('.po-proj-handle-card')) { c.classList.add('psb-pux-antes'); c.setAttribute('data-psb-pt', 'none'); }
    });
    const tem = (tp) => grupos.some((g) => g.getAttribute('data-psb-pt') === tp);
    const abas = [['all', t('all')]];
    if (tem('knob')) abas.push(['knob', 'Knobs']);
    if (medidas.length) abas.push(['pull', t('pulls')]);
    if (tem('edge')) abas.push(['edge', t('edge')]);
    const sub = medidas.length > 1 ? medidas.map((mm) => ['pull:' + mm, mm + ' mm']) : [];
    if (!abas.concat(sub).some((a) => a[0] === filtroPux)) filtroPux = 'all';
    const flt = document.createElement('div'); flt.className = 'psb-flt psb-flt-pux';
    const bt = (a) => `<button type="button" data-psb-p="${esc(a[0])}" class="${filtroPux === a[0] ? 'on' : ''}">${esc(a[1])}</button>`;
    flt.innerHTML = abas.map(bt).join('') + (sub.length ? '<span class="psb-sep"></span>' + sub.map(bt).join('') : '');
    fly.insertBefore(flt, bd);
    flt.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-psb-p]'); if (!b) return;
      filtroPux = b.dataset.psbP;
      flt.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      filtra(fly);
      bd.scrollTop = 0;
    });
  }

  // PUXADOR À MÃO NA COLUNA (29/12, Matt: "quando eu seleciono um módulo eu
  // preciso escolher o puxador e o posicionamento dele... tem que ficar do
  // ladinho, uma coisa mais rápida"). O quadro de posição/sentido/quantidade
  // só aparecia no FIM do painel grande, embaixo de todas as fotos. Agora ele
  // é movido (com os cliques do portal-06c) pra logo abaixo da linha Puxador,
  // mais uma fileira com os puxadores já usados no projeto (1 clique troca).
  // Duplo clique numa porta segue valendo só pra ela (o quadro vira o dela).
  const TXT_PUX = { pt: 'Usados neste projeto', en: 'Used in this project', es: 'Usados en este proyecto' };
  function tiposDeFrente(slot) {
    const r = { porta: false, gaveta: false };
    if (!slot || typeof handleFrontKind !== 'function') return r;
    let pecas = null;
    try { pecas = projectSlotAllPiecesBeforeRemoval(slot); } catch (e) { pecas = slot.pieces; }
    (function anda(lista, dentroGaveta) {
      (lista || []).forEach((p) => {
        if (!p) return;
        const k = handleFrontKind(p, dentroGaveta);
        if (k === 'drawer') r.gaveta = true; else if (k) r.porta = true;
        if (p.is_module && Array.isArray(p.child_pieces)) anda(p.child_pieces, dentroGaveta || p.opening_type === 'slide_out');
      });
    })(pecas, false);
    return r;
  }
  function puxadorNaColuna(rows, bloco) {
    if (!bloco) return;
    const linha = rows.querySelector('[data-psb="handle"]');
    if (!linha) return;
    const slot = projectSlots.find((s) => s.id === selectedProjectSlotId);
    const caixa = document.createElement('div');
    caixa.className = 'psb-pux';
    const faixa = bloco.el.querySelector('.po-proj-handle-so-peca');
    if (faixa) caixa.appendChild(faixa);
    // puxadores já usados no projeto
    const cartoes = [...bloco.el.querySelectorAll('.po-proj-handle-card[data-handle-id]')];
    const usados = new Map();
    projectSlots.forEach((s) => {
      const h = s.handle; if (!h) return;
      [h.itemId].concat(Object.values(h.porPeca || {})).forEach((id) => { if (id) usados.set(String(id), (usados.get(String(id)) || 0) + 1); });
    });
    const lista = [...usados.entries()].sort((a, b) => b[1] - a[1])
      .map(([id]) => cartoes.find((c) => c.dataset.handleId === id)).filter(Boolean).slice(0, 6);
    if (lista.some((c) => !c.classList.contains('selected'))) {
      const l = (window.I18n && I18n.getLanguage && I18n.getLanguage()) || 'en';
      const f = document.createElement('div');
      f.className = 'psb-pux-usados';
      f.innerHTML = `<span class="hint">${esc(TXT_PUX[l] || TXT_PUX.en)}</span><div>${lista.map((c, i) => `<button type="button" data-i="${i}" class="${c.classList.contains('selected') ? 'on' : ''}" title="${esc(c.title)}" aria-label="${esc(c.title)}">${thumbPux(c)}</button>`).join('')}</div>`;
      f.addEventListener('click', (ev) => { const b = ev.target.closest('[data-i]'); if (b) lista[Number(b.dataset.i)].click(); });
      caixa.appendChild(f);
    }
    // posição, sentido e quantidade
    const quadro = bloco.el.querySelector('.po-proj-handle-quadro');
    if (quadro) {
      const cols = quadro.querySelectorAll(':scope > .po-proj-handle-col');
      if (cols.length === 2) {   // módulo inteiro: só o que ele tem (porta e/ou gaveta)
        const tp = tiposDeFrente(slot);
        if (tp.porta !== tp.gaveta) (tp.porta ? cols[1] : cols[0]).remove();
      }
      caixa.appendChild(quadro);
    }
    if (caixa.childNodes.length) linha.after(caixa);
  }

  function fecha() {
    aberto = null; busca = '';
    const panel = document.getElementById('po-proj-config-panel');
    if (panel && typeof window.renderProjectConfigPanel === 'function') window.renderProjectConfigPanel();
  }

  function monta() {
    const panel = document.getElementById('po-proj-config-panel');
    if (!panel || !ligado()) return;
    const slotId = typeof selectedProjectSlotId !== 'undefined' ? selectedProjectSlotId : null;
    if (!slotId) { aberto = null; montaTodos(); return; }
    document.body.classList.remove('psb-todos-on'); abertoTodos = null;
    if (panel.querySelector('.po-group-panel')) { aberto = null; document.body.classList.remove('psb-aberto'); return; }
    if (slotDoAberto !== slotId) { aberto = null; busca = ''; filtroCor = 'all'; filtroPux = 'all'; slotDoAberto = slotId; }
    const bs = blocos(panel);
    if (!bs.length) { document.body.classList.remove('psb-aberto'); return; }
    css();
    alargaColunaUmaVez();

    // onde fica o resumo: no lugar do 1º bloco (modelo da porta normalmente)
    const cofre = document.createElement('div');
    cofre.className = 'psb-cofre';
    const rows = document.createElement('div');
    rows.className = 'psb-rows';
    // âncora = o filho DIRETO do painel que contém o 1º bloco (num painel/
    // tamponamento o 1º bloco é uma cor, que mora dentro do quadro "Cores" —
    // e esse quadro é escondido logo abaixo; o resumo não pode ir junto)
    let primeiro = bs[0].el;
    while (primeiro.parentNode && primeiro.parentNode !== panel) primeiro = primeiro.parentNode;
    panel.insertBefore(rows, primeiro.parentNode === panel ? primeiro : panel.firstChild);
    rows.innerHTML = `<h4>${esc(t('finish'))}</h4>` + bs.map((b) => linhaHtml(b, 'data-psb', aberto === b.key)).join('');
    panel.appendChild(cofre);
    bs.forEach((b) => cofre.appendChild(b.el));
    try { puxadorNaColuna(rows, bs.find((b) => b.key === 'handle')); } catch (e) { console.warn('[seletor B] puxador', e); }
    // o quadro "Cores" ficou vazio: some
    const cores = panel.querySelector(':scope > .po-proj-config-colors');
    if (cores && !cores.querySelector('.po-proj-color-role-group')) cores.style.display = 'none';

    rows.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-psb]');
      if (!b) return;
      aberto = aberto === b.dataset.psb ? null : b.dataset.psb;
      busca = ''; filtroCor = 'all'; filtroPux = 'all';
      window.renderProjectConfigPanel();
    });

    const blocoAberto = bs.find((b) => b.key === aberto);
    document.body.classList.toggle('psb-aberto', !!blocoAberto);
    if (!blocoAberto) { aberto = null; return; }
    const fly = document.createElement('section');
    fly.className = 'psb-fly';
    fly.setAttribute('aria-label', blocoAberto.label);
    const temBusca = blocoAberto.cor || blocoAberto.key === 'handle';
    fly.innerHTML = `<div class="psb-hd"><h3>${esc(blocoAberto.label)}</h3>${temBusca ? `<input type="search" aria-label="${esc(t('search'))}" placeholder="${esc(t('search'))}" value="${esc(busca)}">` : ''}<button type="button" class="psb-x" aria-label="${esc(t('close'))}"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2L12 12M12 2L2 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div><div class="psb-bd"></div><div class="psb-ft"><button type="button" class="psb-ok">${esc(t('done'))}</button></div>`;
    panel.appendChild(fly);   // filho do painel: os seletores do portal continuam achando tudo
    fly.querySelector('.psb-bd').appendChild(blocoAberto.el);
    trocaFotos(fly);
    if (blocoAberto.key === 'handle') abasPux(fly);
    if (blocoAberto.cor && marcaVeio(fly)) {
      const flt = document.createElement('div'); flt.className = 'psb-flt';
      flt.innerHTML = [['all', t('all')], ['s', t('solid')], ['w', t('wood')]].map((f) => `<button type="button" data-psb-f="${f[0]}" class="${filtroCor === f[0] ? 'on' : ''}">${esc(f[1])}</button>`).join('');
      fly.insertBefore(flt, fly.querySelector('.psb-bd'));
      flt.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-psb-f]'); if (!b) return;
        filtroCor = b.dataset.psbF;
        flt.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        filtra(fly);
      });
    }
    filtra(fly);
    const det = blocoAberto.el.querySelector('details.po-proj-handle-details');
    if (det) det.open = true;
    posiciona(fly, panel);
    fly.querySelector('.psb-x').addEventListener('click', fecha);
    fly.querySelector('.psb-ok').addEventListener('click', fecha);
    const inp = fly.querySelector('input[type=search]');
    if (inp) {
      inp.addEventListener('input', () => { busca = inp.value; filtra(fly); });
      filtra(fly);
    }
  }


  // ==========================================================================
  // MODO "TODOS" — nenhum módulo selecionado (clicou no chão). Painel de
  // sempre = cores por abas (renderProjectSideColorPanel) + modelos/puxador
  // em todos (renderProjectSideModelPanel). Aqui vira o mesmo resumo + painel
  // grande. Modelos/puxador: o bloco do portal é movido (cliques iguais).
  // Cores: grade própria que chama applyColorRoleToAllProjectSlots.
  // ==========================================================================
  function corDoModulo(slot, roleId) {
    const c = slot && slot.colorsByRole ? slot.colorsByRole[roleId] : null;
    return c && c.id != null ? c : null;
  }
  function corComum(g) {
    let comum = null, primeira = null;
    const cont = new Map(); // id da cor -> { c, n } (05/12: quadrinhos das cores quando misturado)
    for (const id of g.slotIds) {
      const s = projectSlots.find((x) => x.id === id);
      const c = corDoModulo(s, g.roleId);
      if (!c) continue;
      if (!primeira) primeira = c;
      if (comum === null) comum = c; else if (comum && String(comum.id) !== String(c.id)) comum = false;
      const k = String(c.id);
      if (!cont.has(k)) cont.set(k, { c, n: 0 });
      cont.get(k).n++;
    }
    const lista = [...cont.values()].sort((a, b) => b.n - a.n);
    if (lista.length) primeira = lista[0].c; // miniatura = a mais usada
    return { comum: comum || null, misto: comum === false, primeira, lista };
  }
  // Troca a cor do papel SÓ nos módulos que estão com `deId` (mesmas regras de
  // applyColorRoleToAllProjectSlots: cor permitida no módulo, plywood > 2400).
  function aplicaSoDaCor(g, deId, cor) {
    projectSlots.forEach((slot) => {
      if (g.slotIds && g.slotIds.has && !g.slotIds.has(slot.id)) return;
      const atual = corDoModulo(slot, g.roleId);
      if (!atual || String(atual.id) !== String(deId)) return;
      const ok = g._bySlot ? (g.slotColorIds && g.slotColorIds.get(slot.id)) : (g.moduleColorIds && slot.module && g.moduleColorIds.get(slot.module.id));
      if (ok && ok.has && !ok.has(cor.id)) return;
      if (typeof projectPlywoodBlocked === 'function' && projectPlywoodBlocked(slot, cor)) return;
      try { applyColorToProjectSlot(slot, g.roleId, cor); recomputeProjectSlotPricing(slot); } catch (e) { console.warn('[seletor B]', e); }
    });
    if (typeof renderProjectCanvas === 'function') renderProjectCanvas();
    if (typeof markProjectDirty === 'function') markProjectDirty();
  }
  const thumbCor = (c) => c ? (c.texture_url ? `<img src="${esc(c.texture_url)}" alt="">` : `<span style="background:${esc(c.swatch_hex || '#ccc')}"></span>`) : '';
  async function montaTodos() {
    const panel = document.getElementById('po-proj-config-panel');
    if (!panel || !ligado()) { document.body.classList.remove('psb-todos-on'); return; }
    if (typeof selectedProjectSlotId !== 'undefined' && selectedProjectSlotId) return;
    const box = document.getElementById('po-proj-side-model-panel');
    if (!box || !panel.contains(box)) return;
    const meu = ++seqTodos;
    let groups = [];
    try { groups = typeof loadProjectColorRoleGroups === 'function' ? await loadProjectColorRoleGroups() : []; } catch (e) { groups = []; }
    if (meu !== seqTodos || !panel.contains(box)) return;
    if (typeof selectedProjectSlotId !== 'undefined' && selectedProjectSlotId) return;
    css();
    alargaColunaUmaVez();
    document.body.classList.add('psb-todos-on');
    let cofre = panel.querySelector(':scope > .psb-cofre-todos');
    if (!cofre) { cofre = document.createElement('div'); cofre.className = 'psb-cofre psb-cofre-todos'; panel.appendChild(cofre); }
    const velho = panel.querySelector(':scope > .psb-fly');
    const frescos = [...box.querySelectorAll('.po-proj-side-model > .po-proj-config-door-models')];
    if (frescos.length) { cofre.innerHTML = ''; frescos.forEach((b) => cofre.appendChild(b)); }
    else if (velho) velho.querySelectorAll('.psb-bd > .po-proj-config-door-models').forEach((b) => cofre.appendChild(b));
    if (velho) velho.remove();
    const rowsVelhas = panel.querySelector(':scope > .psb-rows'); if (rowsVelhas) rowsVelhas.remove();

    const itens = [];
    [...cofre.children].forEach((el) => {
      if (el.classList.contains('po-proj-config-handles')) {
        const sel = el.querySelector('.po-proj-handle-card.selected');
        itens.push({ key: 'handle', el, label: t('handle'), value: sel ? sel.getAttribute('title') : t('mixed'), thumb: thumbPux(sel) });
      } else if (el.classList.contains('po-proj-config-drawer-models')) {
        const sel = el.querySelector('.po-proj-door-model-card.selected');
        itens.push({ key: 'drawer', el, label: t('drawer'), value: sel ? sel.getAttribute('title') : t('mixed'), thumb: thumbDe(sel) });
      } else if (el.classList.contains('po-proj-config-rod-models')) {
        const sel = el.querySelector('.po-rod-card.selected');
        itens.push({ key: 'rod', el, label: t('rod'), value: sel ? sel.getAttribute('title') : t('mixed'), thumb: thumbDe(sel) });
      } else if (el.classList.contains('po-proj-config-push-models')) {
        const sel = el.querySelector('.po-push-card.selected');
        itens.push({ key: 'push', el, label: t('push'), value: sel ? sel.getAttribute('title') : t('mixed'), thumb: thumbDe(sel) });
      } else if (el.querySelector('.po-proj-all-door-model')) {
        const sel = el.querySelector('.po-proj-door-model-card.selected');
        const fp = sel ? fotoPorta(sel.getAttribute('title')) : null;
        itens.unshift({ key: 'door', el, label: t('door'), value: sel ? sel.getAttribute('title') : t('mixed'), thumb: fp ? `<img class="psb-foto" src="${esc(fp)}" alt="">` : thumbDe(sel) });
      }
    });
    groups.forEach((g) => {
      const cc = corComum(g);
      const nome = (g.roleName && window.I18n && I18n.role) ? I18n.role(g.roleName) : (g.roleName || '');
      itens.push({ fixo: ehRod(g.roleName) || ehRod(nome), key: 'tc:' + g.roleId, grupo: g, comum: cc.comum, label: nome, value: cc.comum ? cc.comum.name : (cc.misto ? t('mixed') : t('none')), thumb: thumbCor(cc.comum || cc.primeira), multi: cc.misto ? cc.lista : null });
    });
    if (!itens.length) return;
    const rows = document.createElement('div');
    rows.className = 'psb-rows';
    rows.innerHTML = `<h4>${esc(t('allMods'))}</h4>` + itens.map((b) => linhaHtml(b, 'data-psbt', String(abertoTodos || '').split('|')[0] === b.key)).join('');
    const hint = panel.querySelector('#po-proj-config-empty-hint');
    if (hint && hint.parentNode === panel) hint.after(rows); else panel.prepend(rows);
    rows.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-psbt]'); if (!b) return;
      const sub = ev.target.closest('[data-psb-sub]');
      const chave = sub ? b.dataset.psbt + '|' + sub.dataset.psbSub : b.dataset.psbt;
      abertoTodos = abertoTodos === chave ? null : chave;
      busca = ''; filtroCor = 'all'; filtroPux = 'all';
      montaTodos();
    });

    const [abKey, abSub] = String(abertoTodos || '').split('|');
    const it = itens.find((b) => b.key === abKey);
    // quadrinho de uma cor só: a cor ainda existe no papel? (senão abre o geral)
    const subCor = (it && abSub && it.multi) ? (it.multi.find((x) => String(x.c.id) === abSub) || null) : null;
    document.body.classList.toggle('psb-aberto', !!it);
    if (!it) { abertoTodos = null; return; }
    const fly = document.createElement('section');
    fly.className = 'psb-fly';
    fly.setAttribute('aria-label', it.label);
    const ehCor = !!it.grupo;
    const temBusca = ehCor || it.key === 'handle';
    fly.innerHTML = `<div class="psb-hd"><h3>${esc(it.label)} · ${esc(subCor ? subCor.c.name + ' (' + subCor.n + ')' : t('allMods'))}</h3>${temBusca ? `<input type="search" aria-label="${esc(t('search'))}" placeholder="${esc(t('search'))}" value="${esc(busca)}">` : ''}<button type="button" class="psb-x" aria-label="${esc(t('close'))}"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2L12 12M12 2L2 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div><div class="psb-bd"></div><div class="psb-ft"><button type="button" class="psb-ok">${esc(t('done'))}</button></div>`;
    panel.appendChild(fly);
    const bd = fly.querySelector('.psb-bd');
    if (ehCor) {
      const g = it.grupo;
      bd.innerHTML = `<div class="psb-grid">${g.colors.map((c) => `<button type="button" class="psb-sw${(subCor ? String(subCor.c.id) === String(c.id) : (it.comum && String(it.comum.id) === String(c.id))) ? ' on' : ''}" data-cid="${esc(c.id)}" title="${esc(c.name)}" data-psb-grain="${c.has_grain ? 'w' : 's'}">${c.texture_url ? `<img src="${esc(c.texture_url)}" alt="">` : `<i style="background:${esc(c.swatch_hex || '#ccc')}"></i>`}<span>${esc(c.name)}${window.legnoCorDica && legnoCorDica(c.name) ? `<small>${esc(legnoCorDica(c.name))}</small>` : ''}</span></button>`).join('')}</div>`;
      bd.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-cid]'); if (!b) return;
        const c = g.colors.find((x) => String(x.id) === b.dataset.cid);
        if (!c || typeof applyColorRoleToAllProjectSlots !== 'function') return;
        if (subCor) {
          // só os módulos que estavam com a cor do quadrinho; o resto não muda
          aplicaSoDaCor(g, subCor.c.id, c);
          abertoTodos = it.key + '|' + c.id; // segue aberto na cor nova
          montaTodos();
          return;
        }
        Promise.resolve(applyColorRoleToAllProjectSlots(g, c)).then(() => montaTodos(), () => montaTodos());
      });
      // "+ Nova cor" (só admin, portal-77): cria e já aplica igual a clicar numa cor daqui
      const nova = (window.LegnoCorEspecial && LegnoCorEspecial.cartaoTodos) ? LegnoCorEspecial.cartaoTodos(g.roleId, g.slotIds, async (cor) => {
        const g2 = (await loadProjectColorRoleGroups()).find((x) => x.roleId === g.roleId);
        if (g2) {
          if (subCor) { aplicaSoDaCor(g2, subCor.c.id, cor); abertoTodos = it.key + '|' + cor.id; }
          else applyColorRoleToAllProjectSlots(g2, cor);
        }
        montaTodos();
      }) : null;
      if (nova) bd.querySelector('.psb-grid').prepend(nova);
      const flt = document.createElement('div'); flt.className = 'psb-flt';
      flt.innerHTML = [['all', t('all')], ['s', t('solid')], ['w', t('wood')]].map((f) => `<button type="button" data-psb-f="${f[0]}" class="${filtroCor === f[0] ? 'on' : ''}">${esc(f[1])}</button>`).join('');
      fly.insertBefore(flt, bd);
      flt.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-psb-f]'); if (!b) return;
        filtroCor = b.dataset.psbF;
        flt.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        filtra(fly);
      });
    } else {
      bd.appendChild(it.el);
      trocaFotos(fly);
      if (it.key === 'handle') abasPux(fly);
    }
    posiciona(fly, panel);
    const fechaT = () => { abertoTodos = null; busca = ''; montaTodos(); };
    fly.querySelector('.psb-x').addEventListener('click', fechaT);
    fly.querySelector('.psb-ok').addEventListener('click', fechaT);
    const inp = fly.querySelector('input[type=search]');
    if (inp) inp.addEventListener('input', () => { busca = inp.value; filtra(fly); });
    filtra(fly);
  }
  function embrulhaTodos() {
    let ok = true;
    ['renderProjectSideModelPanel', 'renderProjectSideColorPanel'].forEach((nome) => {
      const f = window[nome];
      if (typeof f !== 'function') { ok = false; return; }
      if (f.__psb) return;
      const novo = function () {
        const r = f.apply(this, arguments);
        Promise.resolve(r).then(() => { try { montaTodos(); } catch (e) { console.warn('[seletor B]', e); } });
        return r;
      };
      novo.__psb = true;
      window[nome] = novo;
    });
    return ok;
  }

  function embrulha() {
    if (typeof window.renderProjectConfigPanel !== 'function') return false;
    embrulhaTodos();
    if (window.renderProjectConfigPanel.__psb) return true;
    const orig = window.renderProjectConfigPanel;
    const novo = function () {
      const r = orig.apply(this, arguments);
      try { monta(); } catch (e) { console.warn('[seletor B]', e); }
      return r;
    };
    novo.__psb = true;
    window.renderProjectConfigPanel = novo;
    return true;
  }

  // reposiciona com a janela; Esc fecha
  window.addEventListener('resize', () => {
    const fly = document.querySelector('.psb-fly'), panel = document.getElementById('po-proj-config-panel');
    if (fly && panel) posiciona(fly, panel);
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && document.querySelector('.psb-fly')) {
      if (aberto) { ev.stopPropagation(); fecha(); }
      else if (abertoTodos) { ev.stopPropagation(); abertoTodos = null; busca = ''; montaTodos(); }
    }
  }, true);
  // a coluna da direita rola por dentro: o painel grande acompanha o topo
  document.addEventListener('scroll', () => {
    const fly = document.querySelector('.psb-fly'), panel = document.getElementById('po-proj-config-panel');
    if (fly && panel) posiciona(fly, panel);
  }, true);

  if (!embrulha()) {
    let n = 0;
    const iv = setInterval(() => { if (embrulha() || ++n > 60) clearInterval(iv); }, 500);
  }
})();

// AMOSTRA GRANDE + DICA (30/12, Matt: "o Vicenza e o Honey Carini estão muito
// parecidos na hora de escolher"): na miniatura o veio some. Passar o mouse em
// qualquer amostra de cor abre a textura grande com o nome e o que a diferencia.
(function () {
  const DICAS = {
    'vicenza': { pt: 'Carvalho claro, mais amarelado, veio fino', en: 'Light oak, more yellow, fine grain', es: 'Roble claro, más amarillo, veta fina' },
    'honey carini': { pt: 'Nogueira clara, mais rosada, veio largo', en: 'Light walnut, pinker, wide grain', es: 'Nogal claro, más rosado, veta ancha' },
    'natural carini': { pt: 'Nogueira média', en: 'Medium walnut', es: 'Nogal medio' },
    'chocolate carini': { pt: 'Nogueira escura', en: 'Dark walnut', es: 'Nogal oscuro' },
    'natural halifax': { pt: 'Carvalho rústico, com nós', en: 'Rustic oak, with knots', es: 'Roble rústico, con nudos' }
  };
  window.legnoCorDica = function (nome) {
    const d = DICAS[String(nome || '').toLowerCase().split('·')[0].trim()];
    if (!d) return '';
    const l = ((window.I18n && I18n.getLanguage && I18n.getLanguage()) || 'en').slice(0, 2);
    return d[l] || d.en;
  };
  let cx = null;
  const some = () => { if (cx) cx.style.display = 'none'; };
  document.addEventListener('mouseover', (ev) => {
    const el = ev.target.closest && ev.target.closest('.psb-sw,.color-swatch,.po-proj-color-swatch');
    const img = el && el.querySelector('img');
    if (!img) { some(); return; }
    if (!cx) {
      cx = document.createElement('div');
      cx.style.cssText = 'position:fixed;z-index:100000;pointer-events:none;width:300px;background:#fff;border-radius:12px;padding:8px;box-shadow:0 12px 40px rgba(0,0,0,.28);font-size:14px;color:#1d1b18';
      cx.innerHTML = '<div style="height:260px;border-radius:8px;background-size:cover;background-position:center"></div><b style="display:block;margin:8px 4px 0"></b><span style="display:block;margin:2px 4px 4px;font-size:12.5px;color:#6f675d"></span>';
      document.body.appendChild(cx);
    }
    const nome = el.title || img.alt || '', q = el.getBoundingClientRect(), L = 316, A = 340;
    cx.children[0].style.backgroundImage = 'url("' + img.src.replace(/"/g, '%22') + '")';
    cx.children[1].textContent = nome; cx.children[2].textContent = window.legnoCorDica(nome);
    cx.style.display = 'block';
    cx.style.left = Math.max(8, q.left - L - 10 > 8 ? q.left - L - 10 : Math.min(q.right + 10, innerWidth - L - 8)) + 'px';
    cx.style.top = Math.max(8, Math.min(q.top - 40, innerHeight - A - 8)) + 'px';
  });
  document.addEventListener('mousedown', some, true);
  document.addEventListener('scroll', some, true);
})();
