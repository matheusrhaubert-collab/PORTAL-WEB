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
  const DICA = { pt: 'Teste só admin: fundo, sombra de contato, luz de estúdio, linhas leves, desenha só quando precisa e mais nítido ao parar',
    en: 'Admin-only test: studio background, contact shadows, studio light, light lines, renders only when needed, sharper when idle',
    es: 'Prueba solo admin: fondo, sombra de contacto, luz de estudio, líneas suaves, dibuja solo cuando hace falta y más nítido al parar' };
  const lang = () => ((window.I18n && I18n.getLanguage && I18n.getLanguage()) || 'en').slice(0, 2);
  const viewer = () => (typeof ViewerProjectEdit !== 'undefined' && ViewerProjectEdit && ViewerProjectEdit.setStudioMode) ? ViewerProjectEdit : null;
  const lembra = (v) => { try { if (v) localStorage.setItem('legno_estudio_on', '1'); else localStorage.removeItem('legno_estudio_on'); } catch (e) { /* sem storage */ } };
  const lembrado = () => { try { return localStorage.getItem('legno_estudio_on') === '1'; } catch (e) { return false; } };
  // LUZ DO LED (05/12) — acende só com a cena parada (ver setStudioLed no viewer)
  const TXT_LED = { pt: 'Luz do LED (parado)', en: 'LED light (when still)', es: 'Luz del LED (quieto)' };
  const DICA_LED = { pt: 'Mostra a luz dos LEDs do projeto quando a cena para (liga a Versão estúdio junto)', en: 'Shows the project LEDs lighting when the scene stops (turns on Studio version too)', es: 'Muestra la luz de los LED del proyecto cuando la escena se detiene (enciende también la Versión estudio)' };
  const lembraLed = (v) => { try { if (v) localStorage.setItem('legno_estudio_led', '1'); else localStorage.removeItem('legno_estudio_led'); } catch (e) { /* sem storage */ } };
  const lembradoLed = () => { try { return localStorage.getItem('legno_estudio_led') === '1'; } catch (e) { return false; } };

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
  let ligadoUmaVez = false;
  function tenta() {
    if (window.LEGNO_IS_ADMIN !== true || !viewer()) {
      ['po-proj-estudio-btn', 'po-proj-estudio-led-btn'].forEach((id) => { const b = document.getElementById(id); if (b) b.parentNode.remove(); });
      return;
    }
    if (!botao()) return;
    if (!ligadoUmaVez && lembrado()) {
      ligadoUmaVez = true;
      Promise.resolve(viewer().setStudioMode(true)).then(() => (lembradoLed() && viewer().setStudioLed ? viewer().setStudioLed(true) : null)).then(pinta);
    }
    pinta();
  }
  // o admin só é conhecido depois do login: confere de tempos em tempos (barato)
  setInterval(tenta, 2000);
  setTimeout(tenta, 600);
})();
