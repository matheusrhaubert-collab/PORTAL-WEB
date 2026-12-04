// PAINEL OVERSIZE (04/12, Matt): "quando o usuário insere um painel que ultrapassa 1000 x 1000 mm
// (as duas dimensões), mensagem de alerta: o painel não cabe no pallet e será cobrada uma fee de 25%
// do valor do painel. Precisa sempre de 2 pessoas, leva mais tempo, carrega mais risco e baixa muito
// a produtividade. Painéis já inseridos não cobram, só daqui pra frente. Qualquer cor."
// - Marca o painel inserido/trocado a partir de agora: slot.dimOverrides.__oversize = { on: 1 }
//   (vai salvo no projeto e no pedido, order_items.dim_overrides, igual ao __canto45).
// - A conta da fee mora no Pricing.calculateModulePrice (oversize_fee, somada no total).
// - Aviso na tela quando um painel marcado passa a ser oversize (inserir ou esticar).
(function () {
  if (typeof Pricing === 'undefined' || !Pricing.isOversizePanel) return;
  const TX = {
    pt: { t: 'Painel oversize', m: 'Este painel passa de {min} × {min} mm nas duas medidas e não cabe no pallet. Ele precisa sempre de 2 pessoas pra manusear, leva mais tempo, tem mais risco e baixa muito a produtividade. Por isso será cobrada uma taxa de {pct}% do valor do painel ({fee}).', ok: 'Entendi' },
    en: { t: 'Oversize panel', m: 'This panel exceeds {min} × {min} mm in both dimensions and does not fit on the pallet. It always needs 2 people to handle, takes longer, carries more risk and greatly lowers productivity. An oversize fee of {pct}% of the panel value will be charged ({fee}).', ok: 'Got it' },
    es: { t: 'Panel sobredimensionado', m: 'Este panel supera {min} × {min} mm en las dos medidas y no cabe en el pallet. Siempre necesita 2 personas para manipularlo, lleva más tiempo, tiene más riesgo y baja mucho la productividad. Por eso se cobrará un cargo de {pct}% del valor del panel ({fee}).', ok: 'Entendido' }
  };
  const lang = () => { const l = String((typeof I18n !== 'undefined' && (I18n.lang || (I18n.getLang && I18n.getLang()))) || 'en').slice(0, 2); return TX[l] ? l : 'en'; };
  const ehPainel = (slot) => !!(slot && slot.module && !slot.module.is_decoration
    && (/pain[eé]|panel/i.test(String(slot.module.family || '')) || /painel|panel/i.test(String(slot.module.name || ''))));
  const ehOver = (slot) => ehPainel(slot) && Pricing.isOversizePanel(slot.module, slot.width_mm, slot.height_mm, slot.depth_mm);
  // 04/12 (Matt: "sempre preço final do usuário, nunca brecha pra mostrar custo"): mesma conta do
  // preço do módulo na tela (desconto + margem + extras %, sem extra fixo — ver getDisplayPriceRatioOnly).
  // Sem essa função: não mostra valor (nunca cai no valor de tabela/fábrica).
  const dinheiro = (v) => { try { return typeof getDisplayPriceRatioOnly === 'function' ? '$' + getDisplayPriceRatioOnly(v).toFixed(2) : null; } catch (e) { return null; } };

  function aviso(slot) {
    const T = TX[lang()];
    const fee = slot.result && slot.result.oversize_fee;
    document.getElementById('po-oversize-aviso')?.remove();
    const ov = document.createElement('div');
    ov.id = 'po-oversize-aviso';
    ov.style.cssText = 'position:fixed;inset:0;z-index:6000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center';
    const msg = T.m.replace(/\{min\}/g, Pricing.OVERSIZE.min_mm).replace('{pct}', Pricing.OVERSIZE.pct).replace(' ({fee})', fee && dinheiro(fee) ? ' (' + dinheiro(fee) + ')' : '').replace('{fee}', '');
    ov.innerHTML = '<div style="background:#fff;border-radius:10px;padding:20px 22px;width:min(440px,92vw);box-shadow:0 10px 40px rgba(0,0,0,.25);font-size:14px;color:#222;border-top:5px solid #d08a12">'
      + '<h3 style="margin:0 0 8px;font-size:17px">⚠ ' + T.t + '</h3><p style="margin:0 0 14px;line-height:1.45"></p>'
      + '<div style="text-align:right"><button type="button" style="color:#fff;background:#d08a12;border:0;border-radius:6px;padding:8px 18px;cursor:pointer">' + T.ok + '</button></div></div>';
    ov.querySelector('p').textContent = msg;
    ov.querySelector('button').onclick = () => ov.remove();
    document.body.appendChild(ov);
  }
  // avisa quando um painel MARCADO vira oversize (uma vez por vez que entra na faixa)
  function confere(slot) {
    if (!slot || !slot.dimOverrides || !slot.dimOverrides.__oversize) return;
    const over = ehOver(slot);
    // projeto aberto/restaurado: 1ª conferência só anota (não avisa ao abrir)
    if (slot._oversizeAvisado === undefined && !slot._oversizeNovo) { slot._oversizeAvisado = over; return; }
    if (over && !slot._oversizeAvisado) { slot._oversizeAvisado = true; setTimeout(() => aviso(slot), 50); }
    else if (!over) slot._oversizeAvisado = false;
  }
  function marca(slot) {
    if (!ehPainel(slot)) return false;
    slot.dimOverrides = slot.dimOverrides || {};
    if (slot.dimOverrides.__oversize) return false;
    slot.dimOverrides.__oversize = { on: 1 };
    slot._oversizeNovo = true;
    return true;
  }
  function reprecifica(slot) {
    try { recomputeProjectSlotPricing(slot); } catch (e) { /* preço anterior fica */ }
    try { if (typeof renderProjectSummary === 'function') renderProjectSummary(); } catch (e) { /* */ }
    try { if (typeof renderProjectConfigPanel === 'function' && typeof selectedProjectSlotId !== 'undefined' && selectedProjectSlotId === slot.id) renderProjectConfigPanel(); } catch (e) { /* */ }
  }

  if (typeof recomputeProjectSlotPricing === 'function') {
    const orig = recomputeProjectSlotPricing;
    recomputeProjectSlotPricing = function (slot) {
      const r = orig.apply(this, arguments);
      try { confere(slot); } catch (e) { /* */ }
      try { confereFitaLarga(slot); } catch (e) { /* */ }
      return r;
    };
  }
  if (typeof insertProjectModuleDefault === 'function') {
    const orig = insertProjectModuleDefault;
    insertProjectModuleDefault = async function () {
      const slot = await orig.apply(this, arguments);
      try { if (slot && marca(slot)) reprecifica(slot); } catch (e) { /* */ }
      return slot;
    };
  }
  if (typeof replaceProjectSlotModule === 'function') {
    const orig = replaceProjectSlotModule;
    replaceProjectSlotModule = async function (slotId) {
      const r = await orig.apply(this, arguments);
      try {
        const slot = (typeof projectSlots !== 'undefined' ? projectSlots : []).find((s) => s.id === slotId);
        if (slot && marca(slot)) reprecifica(slot);
      } catch (e) { /* */ }
      return r;
    };
  }
  // FITA 1 1/2" SEM PREÇO (04/12, Matt: "não tenta adivinhar nenhum preço, isso é sério"): o painel
  // duplado cobra SÓ a fita larga da cor; sem preço cadastrado ela sai $0 e o administrador é avisado
  // (uma vez por cor na sessão) pra cadastrar em ERP › Cadastro de cores.
  const fitaAvisada = new Set();
  function semPrecoFita(lista, out) {
    (lista || []).forEach((p) => { if (!p) return; if (p.duplado_fita_sem_preco) out.add(p); if (p.child_breakdown) semPrecoFita(p.child_breakdown, out); });
    return out;
  }
  function confereFitaLarga(slot) {
    if (window.LEGNO_IS_ADMIN !== true || !slot || !slot.result) return;
    if (!semPrecoFita(slot.result.breakdown, new Set()).size) return;
    const cores = Object.values(slot.colorsByRole || {}).map((c) => c && c.name).filter(Boolean);
    const chave = cores.join('|') || '?';
    if (fitaAvisada.has(chave)) return;
    fitaAvisada.add(chave);
    const L = lang();
    const msg = { pt: 'Painel 1 1/2" duplado sem preço de fita 1 1/2" na cor ' + (cores[0] || '') + '. A fita está saindo $0 — cadastre o preço em ERP › Cadastro de cores.',
      es: 'Panel 1 1/2" doble sin precio de canto 1 1/2" en el color ' + (cores[0] || '') + '. El canto sale $0 — registre el precio en ERP › Colores.' }[L]
      || ('1 1/2" laminated panel has no 1 1/2" edgeband price for ' + (cores[0] || 'this color') + '. The edgeband is priced at $0 — set the price in ERP › Colors.');
    setTimeout(() => {
      document.getElementById('po-fita-larga-aviso')?.remove();
      const ov = document.createElement('div');
      ov.id = 'po-fita-larga-aviso';
      ov.style.cssText = 'position:fixed;inset:0;z-index:6000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center';
      ov.innerHTML = '<div style="background:#fff;border-radius:10px;padding:20px 22px;width:min(440px,92vw);box-shadow:0 10px 40px rgba(0,0,0,.25);font-size:14px;color:#222;border-top:5px solid #b3261e"><h3 style="margin:0 0 8px;font-size:17px">\u26a0 ' + (L === 'pt' ? 'Preço faltando' : L === 'es' ? 'Precio faltante' : 'Missing price') + '</h3><p style="margin:0 0 14px;line-height:1.45"></p><div style="text-align:right"><button type="button" style="color:#fff;background:#b3261e;border:0;border-radius:6px;padding:8px 18px;cursor:pointer">OK</button></div></div>';
      ov.querySelector('p').textContent = msg;
      ov.querySelector('button').onclick = () => ov.remove();
      document.body.appendChild(ov);
    }, 80);
  }
  window.LegnoOversize = { marca, ehOver };
})();
