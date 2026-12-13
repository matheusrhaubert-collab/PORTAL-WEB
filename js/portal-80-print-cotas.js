// PRINT COM AS COTAS (13/12, Matt: "se quiser marcar uma cota especial, fazer um
// print e marcar a imagem com estrela pra subir na proposta e plano técnico").
// A régua (#po-proj-ruler-svg) e o número das Cotas entre módulos
// (.po-proj-dim-label) são desenhados POR CIMA do 3D, em HTML/SVG — o
// ViewerProjectEdit.snapshot() lê só o WebGL e eles não saíam no Print.
// Aqui o snapshot sem ângulo (Print, Salvar imagem da Vista com Cotas) ganha
// por cima as medidas da régua e os números das cotas, desenhados à mão num
// canvas 2D, na mesma posição da tela. Falhou qualquer coisa = imagem de antes.
(function () {
  // ViewerProjectEdit é const global (não fica em window)
  const viewer = () => (typeof ViewerProjectEdit !== 'undefined' ? ViewerProjectEdit : window.ViewerProjectEdit);
  function embrulha() {
    const V = viewer();
    if (window.__legnoPrintCotas) return true;
    if (!V || typeof V.snapshot !== 'function') return false;
    const orig = V.snapshot;
    const novo = function (opts) {
      const url = orig.apply(this, arguments);
      if (!url || (opts && (opts.angle || opts.frontal))) return url;
      try { return comCotas(url) || url; } catch (e) { return url; }
    };
    V.snapshot = novo; window.__legnoPrintCotas = true;
    return true;
  }
  function itensRegua() {
    const svg = document.getElementById('po-proj-ruler-svg');
    if (!svg || !svg.children.length) return [];
    const out = [];
    for (const el of svg.children) {
      const tag = el.tagName.toLowerCase();
      const fill = el.getAttribute('fill') || '', stroke = el.getAttribute('stroke') || '';
      if (tag === 'line' && (stroke === '#e6007e' || stroke === 'rgba(230,0,126,0.55)')) out.push(el);
      else if (tag === 'circle' && Number(el.getAttribute('r')) <= 4.5) out.push(el);
      else if (tag === 'rect' && fill === '#e6007e' && Number(el.getAttribute('height')) <= 17) out.push(el);
      else if (tag === 'text' && fill === '#fff' && Number(el.getAttribute('font-size')) <= 11) out.push(el);
    }
    return out;
  }
  function itensCotas() {
    const box = document.getElementById('po-proj-dim-labels');
    if (!box) return [];
    return [...box.querySelectorAll('.po-proj-dim-label')].filter((s) => s.style.display !== 'none' && s.getBoundingClientRect().width > 0 && s.textContent.trim());
  }
  function comCotas(url) {
    const regua = itensRegua(), cotas = itensCotas();
    if (!regua.length && !cotas.length) return null;
    const V = viewer(); const dom = V && V.getDomElement && V.getDomElement();
    if (!dom || !dom.width) return null;
    const r = dom.getBoundingClientRect();
    if (!r.width) return null;
    const k = dom.width / r.width;
    const cv = document.createElement('canvas'); cv.width = dom.width; cv.height = dom.height;
    const g = cv.getContext('2d');
    g.drawImage(dom, 0, 0); // mesmo quadro que o snapshot acabou de desenhar
    const X = (x) => (Number(x) - r.left) * k, Y = (y) => (Number(y) - r.top) * k;
    const num = (el, a, d) => { const v = Number(el.getAttribute(a)); return isFinite(v) ? v : d; };
    for (const el of regua) {
      const tag = el.tagName.toLowerCase();
      g.save();
      if (tag === 'line') {
        g.strokeStyle = el.getAttribute('stroke'); g.lineWidth = num(el, 'stroke-width', 1) * k;
        const da = (el.getAttribute('stroke-dasharray') || '').split(/[\s,]+/).map(Number).filter((n) => n > 0);
        if (da.length) g.setLineDash(da.map((n) => n * k));
        g.beginPath(); g.moveTo(X(el.getAttribute('x1')), Y(el.getAttribute('y1'))); g.lineTo(X(el.getAttribute('x2')), Y(el.getAttribute('y2'))); g.stroke();
      } else if (tag === 'circle') {
        g.beginPath(); g.arc(X(el.getAttribute('cx')), Y(el.getAttribute('cy')), num(el, 'r', 4) * k, 0, Math.PI * 2);
        g.fillStyle = el.getAttribute('fill') || '#e6007e'; g.fill();
        if (el.getAttribute('stroke')) { g.strokeStyle = el.getAttribute('stroke'); g.lineWidth = num(el, 'stroke-width', 1) * k; g.stroke(); }
      } else if (tag === 'rect') {
        const x = X(el.getAttribute('x')), y = Y(el.getAttribute('y')), w = num(el, 'width', 0) * k, h = num(el, 'height', 0) * k, rr = num(el, 'rx', 0) * k;
        g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, rr); else g.rect(x, y, w, h);
        g.fillStyle = el.getAttribute('fill'); g.fill();
      } else if (tag === 'text') {
        g.fillStyle = el.getAttribute('fill') || '#fff';
        g.font = (el.getAttribute('font-weight') || '700') + ' ' + (num(el, 'font-size', 11) * k) + 'px Inter, system-ui, sans-serif';
        const a = el.getAttribute('text-anchor'); g.textAlign = a === 'middle' ? 'center' : a === 'end' ? 'right' : 'left';
        g.textBaseline = 'alphabetic';
        g.fillText(el.textContent, X(el.getAttribute('x')), Y(el.getAttribute('y')));
      }
      g.restore();
    }
    for (const s of cotas) {
      const b = s.getBoundingClientRect(), cs = getComputedStyle(s);
      const x = X(b.left), y = Y(b.top), w = b.width * k, h = b.height * k;
      g.save();
      g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, 5 * k); else g.rect(x, y, w, h);
      g.fillStyle = cs.backgroundColor || '#2b6cb0'; g.fill();
      g.fillStyle = cs.color || '#fff';
      g.font = (cs.fontWeight || '700') + ' ' + (parseFloat(cs.fontSize) || 11) * k + 'px Inter, system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(s.textContent.trim(), x + w / 2, y + h / 2 + 0.5 * k);
      g.restore();
    }
    return cv.toDataURL('image/png');
  }
  if (!embrulha()) { let n = 0; const iv = setInterval(() => { if (embrulha() || ++n > 120) clearInterval(iv); }, 500); }
})();
