// portal-85-aviso-reajuste.js — CONTEÚDO do informativo: reajuste de 17/01/2027 e mudança de cores (28/12/2026)
//
// Matt: "o portal vou avisar direto no portal com um popup".
// Este arquivo só tem o DESENHO deste aviso. Quem abre o popup, guarda o "visto"
// e mostra o histórico é o portal-86-informativos.js (slug 'reajuste-2027-01').
//
// Fox Grey = "Grey Tossini" no portal (NÃO é o Fog Grey). REGRA (Matt, 28/12):
// pedido LIBERADO PRA PRODUÇÃO até 16/01 (basta 50% pago) mantém o preço; o resto
// vai pro preço novo. Mostra só a MÉDIA (~4%, estimada nos pedidos reais de
// dez/2026: deu 4,5%). Cita algumas cores que pesam mais, sem dizer "most change".
// Não fala em custo nem fornecedor.
(function () {
  'use strict';
  if (window.LegnoAvisoReajuste) return;

  // cor que sai de linha (nome igual ao cadastro, pra puxar a textura)
  const SAI = 'Grey Tossini';

  const TXT = {
    en: {
      t: 'Prices change on January 17, 2027',
      n: 'average increase', n2: '<b>Vicenza, White Tossini</b> and a few others went up more in 2026, so they weigh more here. The other colors only get the minimum.',
      g: "Want to keep today's price?", g2: 'Pay at least <b>50% by January 16</b>. Your order goes to production at today\'s price.',
      r: 'Projects not paid by then update to the new price automatically.',
      d0: 'Leaves on January 4', d1: 'Fox Grey Tossini', d2: 'Leaving the line. "Grey Tossini" in the portal',
      e2: 'Coming in 2027', e0: 'In the works, with many other updates', e1: '5 new colors'
    },
    pt: {
      t: 'Os preços mudam em 17 de janeiro de 2027',
      n: 'de aumento médio', n2: '<b>Vicenza, White Tossini</b> e algumas outras tiveram reajuste maior em 2026 e pesam mais. Nas outras cores foi só o mínimo.',
      g: 'Quer manter o preço de hoje?', g2: 'Pague pelo menos <b>50% até 16 de janeiro</b>. Seu pedido entra em produção com o preço de hoje.',
      r: 'O que não for pago até lá passa para o preço novo automaticamente.',
      d0: 'Sai em 4 de janeiro', d1: 'Fox Grey Tossini', d2: 'Sai de linha. "Grey Tossini" no portal',
      e2: 'Em 2027', e0: 'Em preparo, com muitas outras novidades', e1: '5 cores novas'
    },
    es: {
      t: 'Los precios cambian el 17 de enero de 2027',
      n: 'de aumento promedio', n2: '<b>Vicenza, White Tossini</b> y algunos otros subieron más en 2026 y pesan más. En los demás colores fue solo el mínimo.',
      g: '¿Quiere mantener el precio de hoy?', g2: 'Pague al menos el <b>50% hasta el 16 de enero</b>. Su pedido entra en producción con el precio de hoy.',
      r: 'Lo que no se pague hasta esa fecha pasa al precio nuevo automáticamente.',
      d0: 'Sale el 4 de enero', d1: 'Fox Grey Tossini', d2: 'Sale de línea. "Grey Tossini" en el portal',
      e2: 'En 2027', e0: 'En preparación, con muchas otras novedades', e1: '5 colores nuevos'
    }
  };
  function css() {
    if (document.getElementById('ar-css')) return;
    const s = document.createElement('style'); s.id = 'ar-css';
    s.textContent =
      '.ar-c .ar-n{display:flex;gap:16px;align-items:center;background:#5b3b22;color:#fff;border-radius:12px;padding:14px 20px}.ar-c .ar-n>b{font-size:46px;line-height:1;letter-spacing:-.02em;white-space:nowrap}.ar-c .ar-n strong{display:block;font-size:18px;line-height:1.25}.ar-c .ar-n span{color:#f1e8df}' +
      '.ar-c .ar-h{margin-top:12px;background:#e6f1e6;color:#1f4a2a;border-radius:12px;padding:14px 20px;font-size:15px}.ar-c .ar-h strong{display:block;font-size:18px;margin-bottom:2px}' +
      '.ar-c .ar-r{margin:10px 2px 0;color:#6b6157;font-size:13px}' +
      '.ar-c i{display:block;font-style:normal}' +
      '.ar-c .ar-l{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:18px}.ar-c .ar-k{border:1px solid #e3dacf;border-radius:12px;overflow:hidden}' +
      '.ar-c .ar-g{position:relative;height:104px;background:#e6dfd5 center/cover no-repeat}' +
      '.ar-c .ar-g em{position:absolute;left:10px;top:10px;background:#b3261e;color:#fff;border-radius:99px;padding:4px 12px;font-size:12px;font-weight:700;font-style:normal}.ar-c .ar-g.ar-v em{background:#2f6b3c}' +
      // cores novas: manchas borradas inventadas, só suspense (não são as cores de verdade)
      '.ar-c .ar-v{display:flex;overflow:hidden}.ar-c .ar-v i{flex:1;margin:-14px -6px;filter:blur(9px)}' +
      '.ar-c .ar-v i:nth-of-type(1){background:repeating-linear-gradient(94deg,#b98d5f 0 9px,#a67a4d 9px 15px,#c79d70 15px 26px)}.ar-c .ar-v i:nth-of-type(2){background:repeating-linear-gradient(88deg,#8d9488 0 12px,#7c8478 12px 19px,#9aa195 19px 31px)}.ar-c .ar-v i:nth-of-type(3){background:repeating-linear-gradient(92deg,#6d5546 0 10px,#5a4538 10px 17px,#7d6453 17px 28px)}' +
      '.ar-c .ar-v i:nth-of-type(4){background:#8fa3b3}.ar-c .ar-v i:nth-of-type(5){background:#e2d8c8}' +
      '.ar-c .ar-g em{z-index:1}' +
      '.ar-c .ar-p{padding:10px 14px 12px}.ar-c .ar-p strong{display:block;font-size:17px;line-height:1.25}.ar-c .ar-p span{font-size:13px;color:#6b6157}' +
      '@media(max-width:520px){.ar-c .ar-n,.ar-c .ar-h{padding:12px 14px}.ar-c .ar-n{gap:12px;align-items:flex-start}.ar-c .ar-n>b{font-size:34px}.ar-c .ar-n strong,.ar-c .ar-h strong{font-size:16px}.ar-c .ar-l{gap:8px;margin-top:14px}.ar-c .ar-g{height:92px}.ar-c .ar-p{padding:9px 11px 11px}.ar-c .ar-p strong{font-size:15px}.ar-c .ar-p span{display:block;line-height:1.3}}';
    document.head.appendChild(s);
  }

  // textura real de cada cor, do cadastro. Falhou = fica o quadrado neutro com o nome.
  function amostras(ov) {
    if (typeof supabaseClient === 'undefined') return;
    supabaseClient.from('colors').select('name, texture_url').in('name', [SAI]).then(function (r) {
      (r.data || []).forEach(function (c) {
        const i = c.texture_url && ov.querySelector('[data-cor="' + c.name + '"]');
        if (i) i.style.backgroundImage = 'url("' + String(c.texture_url).replace(/["\\\n]/g, '') + '")';
      });
    }, function () { /* ok */ });
  }

  window.LegnoAvisoReajuste = {
    slug: 'reajuste-2027-01',
    kind: 'important',
    data: '2026-12-28T08:00:00-05:00',
    ate: '2027-01-17T00:00:00-05:00',   // meia-noite na Flórida: dali em diante o popup para, fica só no histórico
    titulo: { en: TXT.en.t, pt: TXT.pt.t, es: TXT.es.t },
    desenha: function (el, lang) {
      css();
      const T = TXT[lang] || TXT.en;
      el.innerHTML = '<div class="ar-c"><div class="ar-n"><b>≈ 4%</b><div><strong>' + T.n + '</strong><span>' + T.n2 + '</span></div></div>' +
        '<div class="ar-h"><strong>' + T.g + '</strong>' + T.g2 + '</div><p class="ar-r">' + T.r + '</p>' +
        '<div class="ar-l"><div class="ar-k"><div class="ar-g" data-cor="' + SAI + '"><em>' + T.d0 + '</em></div><div class="ar-p"><strong>' + T.d1 + '</strong><span>' + T.d2 + '</span></div></div>' +
        '<div class="ar-k"><div class="ar-g ar-v"><em>' + T.e2 + '</em><i></i><i></i><i></i><i></i><i></i></div><div class="ar-p"><strong>' + T.e1 + '</strong><span>' + T.e0 + '</span></div></div></div></div>';
      amostras(el);
    }
  };
})();
