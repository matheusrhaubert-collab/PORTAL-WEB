// ==========================================================================
// REFERÊNCIAS NA GALERIA (2026-11-29) — Matt: "essas imagens podem ficar lá
// na galeria, não aqui na lateral da direita".
// O bloco "Referências do projeto" (#po-proj-ref-wrap, portal-13) sai da
// coluna da direita e passa a morar no fim da janela Imagens (Render ›
// Imagens, #po-acervo, portal-48). É o MESMO elemento (anexar, apagar, ver
// grande continuam do portal-13); fora da janela ele fica guardado num
// cofre invisível. Continua entrando na Proposta como antes.
// ==========================================================================
(function () {
  function cofre() {
    let c = document.getElementById('po-ref-cofre');
    if (!c) { c = document.createElement('div'); c.id = 'po-ref-cofre'; c.style.display = 'none'; document.body.appendChild(c); }
    return c;
  }
  function wrap() { return document.getElementById('po-proj-ref-wrap'); }
  function guarda() { const w = wrap(); if (w && w.parentElement !== cofre()) cofre().appendChild(w); }
  function acervoAberto() { const m = document.getElementById('po-acervo'); return !!(m && m.classList.contains('open')); }
  function poeNaJanela() {
    const m = document.getElementById('po-acervo');
    const corpo = m && m.querySelector('.ac-corpo');
    const w = wrap();
    if (!corpo || !w) return;
    let sec = corpo.querySelector('.ac-refs');
    if (!sec) { sec = document.createElement('div'); sec.className = 'ac-refs'; corpo.appendChild(sec); }
    sec.appendChild(w);
    if (typeof renderProjectReferenceGallery === 'function') { try { renderProjectReferenceGallery(); } catch (e) { /* ok */ } }
  }

  // tirar da coluna da direita (o portal-06a devolve ele pra lá ao entrar na aba)
  if (typeof projectMoveExtrasPraColuna === 'function') {
    const orig = projectMoveExtrasPraColuna;
    // eslint-disable-next-line no-global-assign
    projectMoveExtrasPraColuna = function () { const r = orig.apply(this, arguments); if (!acervoAberto()) guarda(); return r; };
  }
  // a janela redesenha o miolo inteiro: guarda antes, põe de volta depois
  if (typeof acervoDesenha === 'function') {
    const orig = acervoDesenha;
    // eslint-disable-next-line no-global-assign
    acervoDesenha = function () { guarda(); const r = orig.apply(this, arguments); if (acervoAberto()) poeNaJanela(); return r; };
  }
  if (typeof acervoFecha === 'function') {
    const orig = acervoFecha;
    // eslint-disable-next-line no-global-assign
    acervoFecha = function () { const r = orig.apply(this, arguments); guarda(); return r; };
  }

  function css() {
    if (document.getElementById('po-ref-galeria-css')) return;
    const st = document.createElement('style'); st.id = 'po-ref-galeria-css';
    st.textContent = '#po-acervo .ac-refs{border-top:1px solid var(--border,#ddd6cb);margin-top:14px;padding-top:4px}'
      + '#po-acervo .ac-refs #po-proj-ref-wrap{margin-top:8px!important}'
      + '#po-acervo .po-proj-ref-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}'
      + '#po-acervo .po-proj-ref-item{width:auto}'
      + '#po-acervo .po-proj-ref-item img{height:170px}'
      // ver grande por cima da janela Imagens
      + '#po-gallery-lightbox{z-index:3500!important}';
    document.head.appendChild(st);
  }
  function inicio() { css(); guarda(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inicio); else inicio();
  setTimeout(guarda, 1500);
})();
