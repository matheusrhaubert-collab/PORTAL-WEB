/* ==========================================================================
   portal-71 — botão "Versão estúdio" no menu Vista (2026-12-04) — SÓ ADMIN
   Matt: "coloca um botão versão estúdio (com os pontos que eu apliquei, 6)
   só pra administrador por enquanto, no botão viewer".
   Liga/desliga ViewerProjectEdit.setStudioMode (viewer3d_composition.js,
   bloco VERSÃO ESTÚDIO): fundo de estúdio, sombra de contato, luz de
   estúdio, linhas leves, desenhar só quando precisa, qualidade extra ao parar.
   Lembra a escolha neste navegador (localStorage legno_estudio_on).
   ========================================================================== */
(function () {
  'use strict';
  if (window.__legnoVersaoEstudio) return;
  window.__legnoVersaoEstudio = true;
  const TXT = { pt: 'Versão estúdio', en: 'Studio version', es: 'Versión estudio' };
  const DICA = { pt: 'Fundo, sombra de contato, luz de estúdio, linhas leves, desenha só quando precisa e mais nítido ao parar',
    en: 'Studio background, contact shadows, studio light, light lines, renders only when needed, sharper when idle',
    es: 'Fondo, sombra de contacto, luz de estudio, líneas suaves, dibuja solo cuando hace falta y más nítido al parar' };
  const lang = () => ((window.I18n && I18n.getLanguage && I18n.getLanguage()) || 'en').slice(0, 2);
  const viewer = () => (typeof ViewerProjectEdit !== 'undefined' && ViewerProjectEdit && ViewerProjectEdit.setStudioMode) ? ViewerProjectEdit : null;
  const lembra = (v) => { try { if (v) localStorage.setItem('legno_estudio_on', '1'); else localStorage.removeItem('legno_estudio_on'); } catch (e) { /* sem storage */ } };
  const lembrado = () => { try { return localStorage.getItem('legno_estudio_on') === '1'; } catch (e) { return false; } };
  // LUZ DO LED (05/12) — acende só com a cena parada (ver setStudioLed no viewer)
  const TXT_LED = { pt: 'Luz do LED (parado)', en: 'LED light (when still)', es: 'Luz del LED (quieto)' };
  const DICA_LED = { pt: 'Mostra a luz dos LEDs do projeto quando a cena para (liga a Versão estúdio junto)', en: 'Shows the project LEDs lighting when the scene stops (turns on Studio version too)', es: 'Muestra la luz de los LED del proyecto cuando la escena se detiene (enciende también la Versión estudio)' };
  const lembraLed = (v) => { try { if (v) localStorage.setItem('legno_estudio_led', '1'); else localStorage.removeItem('legno_estudio_led'); } catch (e) { /* sem storage */ } };
  const lembradoLed = () => { try { return localStorage.getItem('legno_estudio_led') === '1'; } catch (e) { return false; } };

  // LUZ NOVA (25/12) — TESTE, SÓ ADMIN (ver bloco LUZ NOVA no viewer3d_composition.js).
  // Mostra no próprio botão quanto tempo o acabamento levou neste computador.
  const TXT_NOVA = { pt: 'Luz nova (teste)', en: 'New light (test)', es: 'Luz nueva (prueba)' };
  const DICA_NOVA = { pt: 'Luz e sombra de janela, metal com reflexo e cor lisa igual à cadastrada. O acabamento entra com a cena parada. Só o admin vê este botão.',
    en: 'Window light and shadows, metal reflections, true solid colors. The finish comes in when the scene is still. Admin only.',
    es: 'Luz y sombra de ventana, metal con reflejo y color liso real. El acabado entra con la escena quieta. Solo admin.' };
  const lembraNova = (v) => { try { if (v) localStorage.setItem('legno_estudio_nova', '1'); else localStorage.removeItem('legno_estudio_nova'); } catch (e) { /* sem storage */ } };
  const lembradoNova = () => { try { return localStorage.getItem('legno_estudio_nova') === '1'; } catch (e) { return false; } };
  const ehAdmin = () => window.LEGNO_IS_ADMIN === true;
  function pintaNova() {
    const painel = document.getElementById('po-proj-dd-view-panel'), v = viewer();
    let b = document.getElementById('po-proj-estudio-nova-btn');
    if (!painel || !v || !v.setStudioNova) return;
    if (!ehAdmin()) { if (b) b.parentNode.remove(); if (v.isStudioNova()) v.setStudioNova(false); return; }
    if (!b) {
      const seg = document.createElement('div');
      seg.className = 'po-tb-seg po-tb-seg-icone';
      seg.innerHTML = '<button type="button" class="po-tb-seg-btn" id="po-proj-estudio-nova-btn" aria-pressed="false">'
        + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/></svg><span></span></button>';
      painel.appendChild(seg);
      b = seg.querySelector('button');
      b.addEventListener('click', () => {
        const vv = viewer(); if (!vv) return;
        const on = !vv.isStudioNova();
        if (on && vv.isStudioLed && vv.isStudioLed()) { vv.setStudioLed(false); lembraLed(false); }
        Promise.resolve(vv.setStudioNova(on)).then(() => { lembraNova(on); if (on) lembra(true); pinta(); pintaNova(); });
      });
    }
    const on = v.isStudioMode() && v.isStudioNova(), inf = v.studioNovaInfo();
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.title = DICA_NOVA[lang()] || DICA_NOVA.en;
    b.querySelector('span').textContent = (TXT_NOVA[lang()] || TXT_NOVA.en) + (on && inf.amostras ? ' · ' + (inf.ms / 1000).toFixed(1) + ' s' : '');
  }

  function botao() {
    const painel = document.getElementById('po-proj-dd-view-panel');
    if (!painel) return null;
    let b = document.getElementById('po-proj-estudio-btn');
    if (b) return b;
    const seg = document.createElement('div');
    seg.className = 'po-tb-seg po-tb-seg-icone';
    seg.innerHTML = '<button type="button" class="po-tb-seg-btn" id="po-proj-estudio-btn" aria-pressed="false">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.6 3.9L17.5 8l-3.2 2.6L15.3 15 12 12.8 8.7 15l1-4.4L6.5 8l3.9-1.1z"/><path d="M4 20h16"/></svg>'
      + '<span></span></button>';
    painel.appendChild(seg);
    const segL = document.createElement('div');
    segL.className = 'po-tb-seg po-tb-seg-icone';
    segL.innerHTML = '<button type="button" class="po-tb-seg-btn" id="po-proj-estudio-led-btn" aria-pressed="false">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 8h16"/><path d="M7 11l-2 5M12 11v6M17 11l2 5"/></svg>'
      + '<span></span></button>';
    painel.appendChild(segL);
    segL.querySelector('button').addEventListener('click', () => {
      const v = viewer(); if (!v || !v.setStudioLed) return;
      const on = !v.isStudioLed();
      Promise.resolve(v.setStudioLed(on)).then(() => { lembraLed(on); if (on) lembra(true); pinta(); });
    });
    b = seg.querySelector('button');
    b.addEventListener('click', () => {
      const v = viewer(); if (!v) return;
      const on = !v.isStudioMode();
      if (!on && v.setStudioLed && v.isStudioLed && v.isStudioLed()) { v.setStudioLed(false); lembraLed(false); }
      if (!on && v.isStudioNova && v.isStudioNova()) { v.setStudioNova(false); lembraNova(false); }
      Promise.resolve(v.setStudioMode(on)).then(() => { lembra(on); pinta(); });
    });
    return b;
  }
  function pinta() {
    const b = document.getElementById('po-proj-estudio-btn'); if (!b) return;
    const v = viewer(), on = !!(v && v.isStudioMode());
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.title = DICA[lang()] || DICA.en;
    b.querySelector('span').textContent = TXT[lang()] || TXT.en;
    const bl = document.getElementById('po-proj-estudio-led-btn');
    if (bl) {
      const onL = !!(v && v.isStudioLed && v.isStudioLed());
      bl.classList.toggle('active', onL);
      bl.setAttribute('aria-pressed', onL ? 'true' : 'false');
      bl.title = DICA_LED[lang()] || DICA_LED.en;
      bl.querySelector('span').textContent = TXT_LED[lang()] || TXT_LED.en;
    }
  }
  let ligadoUmaVez = false, novaUmaVez = false;
  function tenta() {
    if (!viewer()) return; // liberado pra todos os usuários (05/12)
    if (!botao()) return;
    if (!ligadoUmaVez && lembrado()) {
      ligadoUmaVez = true;
      Promise.resolve(viewer().setStudioMode(true)).then(() => (lembradoLed() && viewer().setStudioLed ? viewer().setStudioLed(true) : null)).then(pinta);
    }
    pinta();
    if (!novaUmaVez && ehAdmin() && lembradoNova() && !lembradoLed()) { novaUmaVez = true; Promise.resolve(viewer().setStudioNova(true)).then(() => { pinta(); pintaNova(); }); }
    pintaNova();
  }
  // o admin só é conhecido depois do login: confere de tempos em tempos (barato)
  setInterval(tenta, 2000);
  setTimeout(tenta, 600);
})();
