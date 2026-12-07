/* Rolagem segura (07/12/2026)
 * Janela por cima da tela (fixa) que fica maior que o monitor ganha rolagem
 * sozinha, em vez de cortar a parte de baixo sem dar pra rolar.
 * Vale pro portal, ERP, app do celular e página de aprovação.
 * Só age quando o conteúdo REALMENTE passa da tela; janela que cabe não muda.
 * Desligar: localStorage.legno_rolagem_off = '1'.
 */
(function () {
  'use strict';
  try { if (localStorage.getItem('legno_rolagem_off') === '1') return; } catch (e) {}

  var MARGEM = 8;

  function visivel(el, cs) {
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    return el.offsetWidth > 0 || el.offsetHeight > 0;
  }
  function rola(cs) { return cs.overflowY === 'auto' || cs.overflowY === 'scroll'; }

  // Tela cheia (véu): rola o próprio véu.
  function consertaVeu(ov, cs) {
    var h = ov.clientHeight, maior = null;
    for (var i = 0; i < ov.children.length; i++) {
      var c = ov.children[i], ccs = getComputedStyle(c);
      if (ccs.position === 'fixed' || ccs.position === 'absolute' || !visivel(c, ccs)) continue;
      var alto = c.offsetHeight + (parseFloat(ccs.marginTop) || 0) + (parseFloat(ccs.marginBottom) || 0);
      if (alto > h - 2) { maior = c; break; }
      // caixa com altura máxima mas sem rolagem e conteúdo passando
      if (ccs.maxHeight !== 'none' && !rola(ccs) && ccs.overflowY !== 'visible' && c.scrollHeight > c.clientHeight + 2 && c.tagName !== 'CANVAS') {
        c.style.overflowY = 'auto';
      }
    }
    if (!maior) return;
    if (!rola(cs)) ov.style.overflowY = 'auto';
    ov.style.overscrollBehavior = 'contain';
    if (cs.display.indexOf('flex') >= 0) {
      // centralizado + maior que a tela = topo some sem rolar. Começa em cima,
      // e as margens automáticas mantêm no meio quando couber.
      var col = cs.flexDirection.indexOf('column') === 0;
      if (col) { if (cs.justifyContent !== 'flex-start') ov.style.justifyContent = 'flex-start'; }
      else if (cs.alignItems !== 'flex-start') ov.style.alignItems = 'flex-start';
      var mcs = getComputedStyle(maior);
      if (!col && (parseFloat(mcs.marginTop) || 0) === 0 && (parseFloat(mcs.marginBottom) || 0) === 0) {
        maior.style.marginTop = 'auto'; maior.style.marginBottom = 'auto';
      }
    }
    maior.style.flexShrink = '0';
  }

  // Caixa fixa solta (centralizada por transform ou com top) maior que a tela.
  function consertaCaixa(el, cs, r) {
    if (rola(cs) && el.dataset.rolSeg !== '1') return;
    var topo = r.top < 0 ? MARGEM : r.top;
    var max = Math.max(160, window.innerHeight - topo - MARGEM);
    if (el.dataset.rolSeg === '1' || r.top < -1 || r.bottom > window.innerHeight + 1) {
      el.style.maxHeight = max + 'px';
      el.style.overflowY = 'auto';
      el.style.overscrollBehavior = 'contain';
      el.dataset.rolSeg = '1';
    }
  }

  function candidatos() {
    return document.querySelectorAll('body > *, body > * > *, [id*="modal"], [class*="modal"], [id$="-ov"], [id*="overlay"], [class*="overlay"]');
  }

  function passa() {
    if (!document.body) return;
    var W = window.innerWidth, H = window.innerHeight, vistos = new Set();
    var lista = candidatos();
    for (var i = 0; i < lista.length; i++) {
      var el = lista[i];
      if (vistos.has(el)) continue; vistos.add(el);
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'CANVAS' || el.dataset.rolNo) continue;
      var cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || !visivel(el, cs)) continue;
      var r = el.getBoundingClientRect();
      if (r.width >= W * 0.85 && r.height >= H * 0.85) consertaVeu(el, cs);
      else if (r.height > 120) consertaCaixa(el, cs, r);
    }
  }

  var agendado = false;
  function agenda() {
    if (agendado) return; agendado = true;
    setTimeout(function () { agendado = false; try { passa(); } catch (e) {} }, 120);
  }
  function liga() {
    try { new MutationObserver(agenda).observe(document.body, { childList: true, subtree: false, attributes: true, attributeFilter: ['style', 'class'] }); } catch (e) {}
    window.addEventListener('resize', agenda);
    document.addEventListener('click', agenda, true);
    setInterval(agenda, 1500);
    agenda();
  }
  if (document.body) liga(); else document.addEventListener('DOMContentLoaded', liga);
  window.LegnoRolagemSegura = { passa: passa };
})();
