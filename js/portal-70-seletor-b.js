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
    pt: { change: 'Trocar ›', finish: 'Acabamento', done: 'Pronto', close: 'Fechar', search: 'Buscar', door: 'Modelo da porta', drawer: 'Modelo da gaveta', handle: 'Puxador', none: '—', tag: 'Seletor B (só admin)', all: 'Todas', solid: 'Lisas', wood: 'Madeiradas' },
    en: { change: 'Change ›', finish: 'Finish', done: 'Done', close: 'Close', search: 'Search', door: 'Door model', drawer: 'Drawer model', handle: 'Handle', none: '—', tag: 'Selector B (admin only)', all: 'All', solid: 'Solids', wood: 'Woodgrains' },
    es: { change: 'Cambiar ›', finish: 'Acabado', done: 'Listo', close: 'Cerrar', search: 'Buscar', door: 'Modelo de puerta', drawer: 'Modelo de cajón', handle: 'Tirador', none: '—', tag: 'Selector B (solo admin)', all: 'Todos', solid: 'Lisos', wood: 'Maderados' }
  };
  const t = (k) => { const l = (window.I18n && I18n.getLanguage && I18n.getLanguage()) || (document.documentElement.lang || 'en').slice(0, 2); return (TXT[l] || TXT.en)[k] || TXT.en[k]; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ligado = () => {
    if (window.LEGNO_IS_ADMIN !== true) return false;
    try { if (localStorage.getItem('legno_seletorb_off') === '1') return false; } catch (e) { /* sem storage */ }
    return true;
  };

  let aberto = null;      // chave do bloco aberto no painel grande
  let busca = '';
  let filtroCor = 'all';
  let slotDoAberto = null;

  function css() {
    if (document.getElementById('psb-css')) return;
    const s = document.createElement('style');
    s.id = 'psb-css';
    s.textContent = `
.psb-rows{display:flex;flex-direction:column;gap:6px;margin:10px 0 12px}
.psb-rows h4{margin:2px 2px 0;font-size:12px;font-weight:600;color:#6b645b;display:flex;justify-content:space-between;align-items:baseline}
.psb-rows h4 small{font-weight:600;font-size:10px;color:#8a6a3b}
.psb-row{display:flex;align-items:center;gap:12px;width:100%;min-height:58px;padding:8px 10px;border-radius:12px;border:1px solid #e6e2dc;background:#fff;color:#1d1b18;text-align:left;cursor:pointer}
.psb-row:hover{background:#faf7f2}
.psb-row.on{border:2px solid #8a6a3b;background:#f6f1e8}
.psb-th{width:48px;height:48px;flex:none;border-radius:8px;border:1px solid #e2ddd6;background:#f7f5f1;overflow:hidden;display:grid;place-items:center}
.psb-th img,.psb-th span{width:100%;height:100%;object-fit:cover;display:block}
.psb-th svg{max-width:100%;max-height:100%}
.psb-tx{flex:1;display:flex;flex-direction:column;min-width:0}
.psb-tx small{font-size:11.5px;color:#6b645b}
.psb-tx strong{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.psb-go{font-size:12.5px;font-weight:600;color:#8a6a3b;white-space:nowrap}
.psb-cofre{display:none}
.psb-fly{position:fixed;z-index:1200;background:#fff;color:#1d1b18;border-radius:16px;box-shadow:0 14px 44px rgba(40,30,15,.26);display:flex;flex-direction:column;overflow:hidden}
.psb-hd{display:flex;align-items:center;gap:10px;padding:14px 16px 10px;border-bottom:1px solid #f0ece6}
.psb-hd h3{margin:0;flex:1;font-size:18px;line-height:1.2;color:#1d1b18}
.psb-hd input{width:160px;min-height:38px;border:1px solid #ddd7cf;border-radius:19px;padding:0 14px;font-size:13px;background:#fff;color:#1d1b18}
.psb-x{width:40px;height:40px;flex:none;border-radius:20px;border:1px solid #e2ddd6;background:#fff;color:#6b645b;font-size:20px;cursor:pointer}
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
.psb-flt button.on{background:#1d1b18;border-color:#1d1b18;color:#fff}
.psb-bd .po-proj-door-model-card .psb-foto{display:block;width:100%;aspect-ratio:0.82;object-fit:cover;border-radius:10px;background:#f6f5f3}
.psb-bd .po-proj-door-model-card:not(.po-proj-handle-card){background:#fff!important;color:#1d1b18!important;border:1px solid #e2ddd6!important;box-shadow:none!important;display:flex!important;flex-direction:column;gap:6px;align-items:stretch}
.psb-bd .po-proj-door-model-card.selected:not(.po-proj-handle-card){border:3px solid #8a6a3b!important}
.psb-th .psb-foto{width:100%;height:100%;object-fit:cover}
body.psb-aberto #po-proj-canvas-camera-hud{visibility:hidden}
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

  // Lê os blocos que o painel do módulo acabou de desenhar.
  function blocos(panel) {
    const out = [];
    panel.querySelectorAll(':scope > .po-proj-config-door-models').forEach((el) => {
      if (el.classList.contains('po-proj-config-handles')) {
        const sel = el.querySelector('.po-proj-handle-card.selected');
        out.push({ key: 'handle', el, label: t('handle'), value: sel ? (sel.getAttribute('title') || '') : t('none'), thumb: thumbDe(sel) });
      } else if (el.classList.contains('po-proj-config-drawer-models')) {
        const sel = el.querySelector('.po-proj-door-model-card.selected');
        out.push({ key: 'drawer', el, label: t('drawer'), value: sel ? (sel.getAttribute('title') || '') : t('none'), thumb: thumbDe(sel) });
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
        out.push({ key: 'cor:' + i + ':' + lab, el: g, label: lab, value: sel ? (sel.getAttribute('title') || '') : t('none'), thumb: thumbDe(sel), cor: true });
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
    return k ? FOTO_BASE + k + '.jpg' : null;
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
    fly.querySelectorAll('.psb-bd .po-proj-color-swatch, .psb-bd .po-proj-handle-card, .psb-bd .po-proj-door-model-card').forEach((el) => {
      const g = el.getAttribute('data-psb-grain');
      const okF = filtroCor === 'all' || !g || (filtroCor === 'w' ? g === 'w' : g === 's');
      const ok = okF && (!q || (el.getAttribute('title') || el.textContent || '').toLowerCase().includes(q));
      if (ok) el.removeAttribute('data-psb-hide'); else el.setAttribute('data-psb-hide', '');
    });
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
    if (!slotId || panel.querySelector('.po-group-panel')) { aberto = null; document.body.classList.remove('psb-aberto'); return; }
    if (slotDoAberto !== slotId) { aberto = null; busca = ''; filtroCor = 'all'; slotDoAberto = slotId; }
    const bs = blocos(panel);
    if (!bs.length) { document.body.classList.remove('psb-aberto'); return; }
    css();

    // onde fica o resumo: no lugar do 1º bloco (modelo da porta normalmente)
    const cofre = document.createElement('div');
    cofre.className = 'psb-cofre';
    const rows = document.createElement('div');
    rows.className = 'psb-rows';
    const primeiro = bs[0].el;
    primeiro.parentNode.insertBefore(rows, primeiro);
    rows.innerHTML = `<h4>${esc(t('finish'))}<small>${esc(t('tag'))}</small></h4>` + bs.map((b) =>
      `<button type="button" class="psb-row${aberto === b.key ? ' on' : ''}" data-psb="${esc(b.key)}" aria-expanded="${aberto === b.key}">
        <span class="psb-th">${b.thumb}</span>
        <span class="psb-tx"><small>${esc(b.label)}</small><strong>${esc(b.value)}</strong></span>
        <span class="psb-go">${esc(t('change'))}</span></button>`).join('');
    panel.appendChild(cofre);
    bs.forEach((b) => cofre.appendChild(b.el));
    // o quadro "Cores" ficou vazio: some
    const cores = panel.querySelector(':scope > .po-proj-config-colors');
    if (cores && !cores.querySelector('.po-proj-color-role-group')) cores.style.display = 'none';

    rows.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-psb]');
      if (!b) return;
      aberto = aberto === b.dataset.psb ? null : b.dataset.psb;
      busca = ''; filtroCor = 'all';
      window.renderProjectConfigPanel();
    });

    const blocoAberto = bs.find((b) => b.key === aberto);
    document.body.classList.toggle('psb-aberto', !!blocoAberto);
    if (!blocoAberto) { aberto = null; return; }
    const fly = document.createElement('section');
    fly.className = 'psb-fly';
    fly.setAttribute('aria-label', blocoAberto.label);
    const temBusca = blocoAberto.cor || blocoAberto.key === 'handle';
    fly.innerHTML = `<div class="psb-hd"><h3>${esc(blocoAberto.label)}</h3>${temBusca ? `<input type="search" aria-label="${esc(t('search'))}" placeholder="${esc(t('search'))}" value="${esc(busca)}">` : ''}<button type="button" class="psb-x" aria-label="${esc(t('close'))}">×</button></div><div class="psb-bd"></div><div class="psb-ft"><button type="button" class="psb-ok">${esc(t('done'))}</button></div>`;
    panel.appendChild(fly);   // filho do painel: os seletores do portal continuam achando tudo
    fly.querySelector('.psb-bd').appendChild(blocoAberto.el);
    trocaFotos(fly);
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

  function embrulha() {
    if (typeof window.renderProjectConfigPanel !== 'function') return false;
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
    if (ev.key === 'Escape' && aberto && document.querySelector('.psb-fly')) { ev.stopPropagation(); fecha(); }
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
