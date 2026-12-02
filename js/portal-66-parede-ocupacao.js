// ==========================================================================
// BOTÃO DE TESTE — MODO OCUPAÇÃO DA PAREDE (02/12/2026)
// ==========================================================================
// Matt: "quero só testar no meu portal essa forma de ocupar a parede".
// Só o ADMIN vê o botão. Liga/desliga a chave localStorage
// 'legno_parede_ocupacao' (vale só neste navegador) e redesenha o ambiente.
// A regra em si mora em portal-06b (projectWallOcupacaoAtiva /
// projectSlotWallStandoffOcupacaoMm). Desligado = tudo como antes.
(function attachParedeOcupacaoTeste() {
  const KEY = 'legno_parede_ocupacao';
  const ID = 'po-parede-ocupacao-teste';

  // Sempre ativo desde 02/12 (Matt: "não precisa de botão") — o botão rosa
  // de teste saiu; fica só o Desassociar da barra do módulo.
  function ativo() { return true; }

  function pintar(btn) {
    const on = ativo();
    btn.textContent = on ? '🧪 Parede: ocupação (LIGADO)' : '🧪 Parede: ocupação (desligado)';
    btn.style.background = on ? '#e6007e' : '#ffffff';
    btn.style.color = on ? '#ffffff' : '#333333';
    btn.title = on
      ? 'Teste ligado: o módulo nunca muda de Z sozinho — bate no painel de lado. Pra pôr na frente do painel: segure o módulo e clique com o botão direito na frente do painel. Clique aqui pra voltar à regra antiga.'
      : 'Clique pra testar a nova regra de ocupação da parede (só neste navegador).';
  }

  function criar() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = ID;
    btn.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9000;padding:6px 12px;'
      + 'border:1px solid #e6007e;border-radius:16px;font-size:12px;font-weight:600;cursor:pointer;'
      + 'box-shadow:0 2px 6px rgba(0,0,0,.15);display:none;';
    btn.addEventListener('click', () => {
      try { localStorage.setItem(KEY, ativo() ? '0' : '1'); } catch (e) { /* ok */ }
      pintar(btn);
      if (typeof renderProjectCanvas === 'function') {
        try { renderProjectCanvas(); } catch (e) { console.warn('[parede-ocupacao] render', e); }
      }
    });
    pintar(btn);
    document.body.appendChild(btn);
    return btn;
  }

  // Botão DESASSOCIAR na barra do módulo (02/12, Matt: "posicionei o módulo
  // e não quero mais mexer nele, mas preciso mudar o painel, aí eu desassocio
  // o módulo do painel e posso mexer o painel sem mexer no módulo").
  function slotSelecionado() {
    if (typeof selectedProjectSlotId === 'undefined' || selectedProjectSlotId == null) return null;
    return (projectSlots || []).find((s) => s.id === selectedProjectSlotId) || null;
  }
  function tickDesassociar() {
    const b = document.getElementById('po-proj-slot-desassociar-btn');
    if (!b) return;
    if (!b.dataset.ligado) {
      b.dataset.ligado = '1';
      b.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const slot = slotSelecionado();
        if (!slot || typeof projectOcupacaoDesassociar !== 'function') return;
        if (!projectOcupacaoDesassociar(slot)) return;
        if (typeof renderProjectCanvas === 'function') renderProjectCanvas();
        if (typeof markProjectDirty === 'function') markProjectDirty();
        b.style.display = 'none';
      });
    }
    const slot = slotSelecionado();
    const mostra = ativo() && !!slot && slot.attached_to_slot_id != null;
    b.style.display = mostra ? '' : 'none';
  }

  function tick() {
    try { tickDesassociar(); } catch (e) { /* ok */ }
    const velho = document.getElementById(ID);
    if (velho) velho.remove();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setInterval(tick, 400));
  else setInterval(tick, 400);
})();
