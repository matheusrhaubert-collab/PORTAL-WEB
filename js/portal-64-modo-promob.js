// ==========================================================================
// MODO PROMOB (2026-11-29) — opcional, desligado por padrão.
// Matt: "quero copiar as funções de mouse do Promob e fazer uma versão PROMOB
// lá nos controles do sistema, porque vou virar muita gente que trabalha com
// Promob. Quero manter o que está como padrão, mas nas configurações
// adicionar uma opção Promob" + "deixa isso tudo só como opcional e não mexa
// nada do que já funciona hoje".
//
// Liga/desliga na tela de Atalhos (botão no topo das duas abas). Salvo NA
// CONTA (user_shortcuts.bindings.__promob = '1' | '0') e no navegador
// (localStorage legno_modo_promob). DESLIGADO = nada deste arquivo age: todo
// listener sai na 1ª linha.
//
// Mouse: o Promob é rodinha = mover, rodinha + direito = girar, direito
// arrastando de um módulo pro outro = Reposicionar, roda = zoom no cursor —
// igual ao padrão Legno, então nada muda. A mais no modo Promob:
//   · Ctrl + arrastar em área vazia = janela de seleção (no Legno é Shift,
//     que continua valendo). Implementado reenviando o pointerdown com Shift.
//   · Ferramentas que ficam LIGADAS no botão esquerdo (como no Promob):
//     R = Girar, P = Pan, Z = Zoom (arrasta pra cima aproxima), W = Zoom
//     janela (desenha o retângulo vermelho). M ou Esc volta pra Selecionar.
// Teclado (só no modo Promob; tecla que não está aqui segue o atalho Legno):
//   I espelhar (inverte o lado das portas de giro do módulo)
//   U agrupar · Ctrl+U desagrupar · S substituir · E propriedades
//   A agregados (Construtor) · O ocultar/mostrar · D régua (calcular distância)
//   B liga/desliga Colisão · F5 vista frontal + enquadrar · F6 zoom total
//   F8 perspectiva/ortogonal · Ctrl+A (Ctrl+T é do navegador) selecionar tudo
//   Ctrl + ← → ↑ ↓ = leva o módulo até o máximo (parede, teto/chão, vizinho)
//   X / Y seguram a trava de eixo de sempre (portal-57).
// ==========================================================================
(function () {
  const LS = 'legno_modo_promob';

  const TXT = {
    pt: {
      titulo: 'Modo PROMOB', on: 'Ligado', off: 'Desligado',
      sub: 'Teclas e ferramentas iguais às do Promob. Desligado, tudo funciona como hoje.',
      mouse: 'Mouse: igual ao Promob (rodinha move, rodinha + direito gira, direito arrastando = Reposicionar, roda = zoom). Ctrl + arrastar no vazio abre a janela de seleção.',
      salvo: 'Modo Promob salvo na sua conta.',
      t_rotate: 'Girar', t_pan: 'Pan', t_zoom: 'Zoom', t_zoomwin: 'Zoom janela',
      selo: 'Ferramenta: {f} — M ou Esc pra voltar',
      lista: [
        ['R / P / Z', 'Ferramenta Girar / Pan / Zoom no botão esquerdo'], ['W', 'Zoom janela'], ['M ou Esc', 'Selecionar/Mover'],
        ['I', 'Espelhar (inverte o lado das portas)'], ['U', 'Agrupar'], ['Ctrl + U', 'Desagrupar'], ['S', 'Substituir'],
        ['E', 'Propriedades do módulo'], ['A', 'Agregados (Construtor)'], ['O', 'Ocultar / mostrar'], ['D', 'Régua (calcular distância)'],
        ['B', 'Colisão liga/desliga'], ['X / Y (segurar)', 'Trava o eixo'], ['F5', 'Vista frontal + enquadrar'], ['F6', 'Zoom total'],
        ['F8', 'Perspectiva / ortogonal'], ['Ctrl + A', 'Selecionar tudo'], ['Ctrl + setas', 'Leva o módulo até o máximo'],
        ['Del · Ctrl+D · Ctrl+C/V · Ctrl+Z', 'Iguais ao Legno']
      ],
      ungroup_q: 'Desagrupar "{n}"?', sem_portas: 'Este módulo não tem porta de giro pra espelhar.'
    },
    en: {
      titulo: 'PROMOB mode', on: 'On', off: 'Off',
      sub: 'Keys and tools like Promob. Off, everything works as today.',
      mouse: 'Mouse: same as Promob (wheel button pans, wheel + right rotates, right-drag = Reposition, wheel = zoom). Ctrl + drag on empty space opens the selection window.',
      salvo: 'Promob mode saved to your account.',
      t_rotate: 'Rotate', t_pan: 'Pan', t_zoom: 'Zoom', t_zoomwin: 'Zoom window',
      selo: 'Tool: {f} — M or Esc to go back',
      lista: [
        ['R / P / Z', 'Rotate / Pan / Zoom tool on the left button'], ['W', 'Zoom window'], ['M or Esc', 'Select/Move'],
        ['I', 'Mirror (flips the door side)'], ['U', 'Group'], ['Ctrl + U', 'Ungroup'], ['S', 'Replace'],
        ['E', 'Cabinet properties'], ['A', 'Aggregates (Builder)'], ['O', 'Hide / show'], ['D', 'Ruler (measure distance)'],
        ['B', 'Collision on/off'], ['X / Y (hold)', 'Lock axis'], ['F5', 'Front view + fit'], ['F6', 'Zoom all'],
        ['F8', 'Perspective / orthographic'], ['Ctrl + A', 'Select all'], ['Ctrl + arrows', 'Move the cabinet to the limit'],
        ['Del · Ctrl+D · Ctrl+C/V · Ctrl+Z', 'Same as Legno']
      ],
      ungroup_q: 'Ungroup "{n}"?', sem_portas: 'This cabinet has no hinged door to mirror.'
    },
    es: {
      titulo: 'Modo PROMOB', on: 'Activado', off: 'Desactivado',
      sub: 'Teclas y herramientas como en Promob. Desactivado, todo funciona como hoy.',
      mouse: 'Ratón: igual que Promob (ruedita mueve, ruedita + derecho gira, derecho arrastrando = Reposicionar, rueda = zoom). Ctrl + arrastrar en vacío abre la ventana de selección.',
      salvo: 'Modo Promob guardado en tu cuenta.',
      t_rotate: 'Girar', t_pan: 'Pan', t_zoom: 'Zoom', t_zoomwin: 'Zoom ventana',
      selo: 'Herramienta: {f} — M o Esc para volver',
      lista: [
        ['R / P / Z', 'Herramienta Girar / Pan / Zoom en el botón izquierdo'], ['W', 'Zoom ventana'], ['M o Esc', 'Seleccionar/Mover'],
        ['I', 'Espejar (invierte el lado de las puertas)'], ['U', 'Agrupar'], ['Ctrl + U', 'Desagrupar'], ['S', 'Sustituir'],
        ['E', 'Propiedades del módulo'], ['A', 'Agregados (Constructor)'], ['O', 'Ocultar / mostrar'], ['D', 'Regla (calcular distancia)'],
        ['B', 'Colisión sí/no'], ['X / Y (mantener)', 'Bloquea el eje'], ['F5', 'Vista frontal + encuadrar'], ['F6', 'Zoom total'],
        ['F8', 'Perspectiva / ortogonal'], ['Ctrl + A', 'Seleccionar todo'], ['Ctrl + flechas', 'Lleva el módulo hasta el máximo'],
        ['Del · Ctrl+D · Ctrl+C/V · Ctrl+Z', 'Iguales a Legno']
      ],
      ungroup_q: '¿Desagrupar "{n}"?', sem_portas: 'Este módulo no tiene puerta de giro para espejar.'
    }
  };
  function lang() {
    try { const l = (typeof currentLang !== 'undefined' && currentLang) || document.documentElement.lang || 'pt'; return String(l).slice(0, 2); } catch (e) { return 'pt'; }
  }
  function t(k, v) {
    const d = TXT[lang()] || TXT.en;
    let s = d[k] != null ? d[k] : TXT.en[k];
    if (typeof s === 'string' && v) Object.keys(v).forEach((x) => { s = s.replace('{' + x + '}', v[x]); });
    return s;
  }

  // ---------- liga/desliga ----------
  function ligado() {
    try {
      const c = (typeof atalhoConta !== 'undefined' && atalhoConta) ? atalhoConta.__promob : null;
      if (c === '1' || c === '0') return c === '1';
      return localStorage.getItem(LS) === '1';
    } catch (e) { return false; }
  }
  async function salvar(on) {
    const v = on ? '1' : '0';
    try { localStorage.setItem(LS, v); } catch (e) { /* ok */ }
    if (typeof atalhoConta !== 'undefined') atalhoConta = Object.assign({}, atalhoConta || {}, { __promob: v });
    if (!on) setFerramenta('select');
    if (typeof atalhoUid !== 'function' || typeof supabaseClient === 'undefined') return;
    const uid = await atalhoUid();
    if (!uid) return;
    const { error } = await supabaseClient.from('user_shortcuts')
      .upsert({ user_id: uid, bindings: atalhoConta, updated_at: new Date().toISOString() });
    if (error) throw error;
  }
  // O Salvar da tela de Atalhos grava o rascunho aberto antes do clique no
  // modo Promob — sem isto ele voltaria o __promob antigo. Padrão de fábrica
  // nunca leva o modo Promob (é escolha de cada um).
  if (typeof atalhoSalvar === 'function') {
    const orig = atalhoSalvar;
    atalhoSalvar = function (rascunho, comoFabrica) {
      const r = Object.assign({}, rascunho || {});
      if (comoFabrica) delete r.__promob;
      else if (typeof atalhoConta !== 'undefined' && atalhoConta && atalhoConta.__promob) r.__promob = atalhoConta.__promob;
      return orig(r, comoFabrica);
    };
  }

  // ---------- guardas ----------
  function abaProjetos() { const tb = document.getElementById('po-tab-projects'); return !!(tb && tb.style.display !== 'none'); }
  function emCampo(el) { return !!(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || ''))); }
  function modalAberto() { return (typeof atalhoModalAberto === 'function') && atalhoModalAberto(); }
  function canvas() {
    try { return (typeof ViewerProjectEdit !== 'undefined' && ViewerProjectEdit.getDomElement) ? ViewerProjectEdit.getDomElement() : null; } catch (e) { return null; }
  }
  function slotSel() {
    if (typeof selectedProjectSlotId === 'undefined' || selectedProjectSlotId == null) return null;
    return (projectSlots || []).find((s) => s.id === selectedProjectSlotId) || null;
  }
  function clica(id) {
    const b = document.getElementById(id);
    if (b && !b.disabled) { b.click(); return true; }
    return false;
  }

  // ---------- ações ----------
  function espelhar() {
    const s = slotSel();
    if (!s || typeof projectSlotHingedDoors !== 'function') return false;
    const portas = projectSlotHingedDoors(s);
    if (!portas.length) { alert(t('sem_portas')); return true; }
    if (typeof pushProjectUndoState === 'function') pushProjectUndoState();
    const todos = Object.assign({}, s.pieceAdjustments || {});
    portas.forEach((d) => {
      todos[d.id] = Object.assign({}, todos[d.id] || {}, { hinge: d.lado === 'left' ? 'right' : 'left' });
    });
    s.pieceAdjustments = todos;
    try { recomputeProjectSlotPricing(s); } catch (e) { console.error('[Promob · espelhar]', e); }
    renderProjectCanvas();
    if (typeof renderProjectConfigPanel === 'function') renderProjectConfigPanel();
    markProjectDirty();
    return true;
  }
  function agrupar() {
    const ids = new Set(typeof projectMultiSelectIds !== 'undefined' ? projectMultiSelectIds : []);
    if (ids.size < 2 || typeof createProjectSlotGroup !== 'function') return false;
    const sl = projectSlots.filter((x) => ids.has(x.id));
    if (sl[0] && sl[0].group_id && sl.every((x) => x.group_id === sl[0].group_id)) return true; // já é um grupo
    createProjectSlotGroup(ids);
    return true;
  }
  function desagrupar() {
    let ids = new Set(typeof projectMultiSelectIds !== 'undefined' ? projectMultiSelectIds : []);
    const s = slotSel();
    if (ids.size < 2 && s && s.group_id) ids = new Set(projectSlots.filter((x) => x.group_id === s.group_id).map((x) => x.id));
    const first = projectSlots.find((x) => ids.has(x.id) && x.group_id);
    if (!first || typeof ungroupProjectSlots !== 'function') return false;
    const nome = first.group_name || I18n.t('project.group_default_name');
    if (confirm(t('ungroup_q', { n: nome }))) ungroupProjectSlots(ids);
    if (typeof refreshProjectGroupToolbar === 'function') refreshProjectGroupToolbar();
    return true;
  }
  function selecionarTudo() {
    const todos = (projectSlots || []).filter((s) => !s.oculto && !s.hidden);
    if (!todos.length) return false;
    if (todos.length === 1) { selectProjectSlot(todos[0].id); return true; }
    projectMultiSelectIds = new Set(todos.map((s) => s.id));
    if (typeof refreshProject3DMultiHighlight === 'function') refreshProject3DMultiHighlight();
    if (typeof refreshProjectGroupToolbar === 'function') refreshProjectGroupToolbar();
    return true;
  }
  function propriedades() {
    const s = slotSel();
    if (!s || typeof openProjectSlotProps !== 'function') return false;
    openProjectSlotProps(s.id);
    return true;
  }
  function perspOrto() {
    const v = (typeof ViewerProjectEdit !== 'undefined') ? ViewerProjectEdit : null;
    const atual = v && v.getCameraProjection ? v.getCameraProjection() : 'perspectiva';
    return clica(atual === 'paralela' ? 'po-proj-camproj-btn' : 'po-proj-camproj-orto-btn');
  }
  function frontalEnquadra() {
    const a = clica('po-proj-view-front-btn');
    setTimeout(() => clica('po-proj-fit-btn'), 60);
    return a;
  }

  // Ctrl + setas: anda até o máximo — fim útil da parede / chão / teto /
  // ambiente, e para ENCOSTADO no 1º módulo no caminho. Grupo não (o grupo
  // continua andando pelas setas normais).
  function ateMaximo(dir) {
    const s = slotSel();
    if (!s) return false;
    if (typeof projectMultiSelectIds !== 'undefined' && projectMultiSelectIds.size >= 2) return true;
    const chao = (typeof isFloorSlot === 'function') && isFloorSlot(s);
    const campo = chao ? ((dir === 'left' || dir === 'right') ? 'floor_x_mm' : 'floor_z_mm')
      : ((dir === 'left' || dir === 'right') ? 'x_mm' : 'floor_height_mm');
    // ilha: ↑ = pra trás (-z), igual às setas do Legno
    const sinal = (dir === 'right' || (dir === 'up' && !chao) || (dir === 'down' && chao)) ? 1 : -1;
    const snap = { x_mm: s.x_mm, floor_height_mm: s.floor_height_mm, floor_x_mm: s.floor_x_mm, floor_z_mm: s.floor_z_mm };
    const restaura = () => Object.assign(s, snap);
    const v0 = Number(s[campo] || 0);
    const prende = () => { if (chao) clampFloorSlotIntoRoom(s); else clampProjectSlotPosition(s); };
    const EPS = (typeof PROJECT_COLLISION_EPS_MM !== 'undefined') ? PROJECT_COLLISION_EPS_MM : 0.5;
    let obst = [];
    try {
      const c0 = projectSlotCollisionBox3D(s);
      obst = (projectAllOtherSlotWorldBoxes(s) || []).filter((o) => !slotsOverlap3D(c0, o, EPS));
    } catch (e) { obst = []; }
    const tenta = (v) => {
      s[campo] = v;
      let real = v, bate = false;
      try { prende(); real = Number(s[campo] || 0); const b = projectSlotCollisionBox3D(s); bate = !!b && obst.some((o) => slotsOverlap3D(b, o, EPS)); } catch (e) { /* ok */ }
      restaura();
      return { real, bate };
    };
    const lim = tenta(v0 + sinal * 1e6).real;
    let alvo = lim;
    if (Math.abs(lim - v0) < 0.5) return true;
    // varre o caminho (o vizinho pode estar no meio, com o fim livre) e acha o
    // 1º trecho que bate; depois afina por busca binária entre o livre e ele
    const total = Math.abs(lim - v0);
    const PASSO = 20;
    let livre = 0, bateEm = null;
    for (let d = PASSO; d < total + PASSO; d += PASSO) {
      const dd = Math.min(d, total);
      if (tenta(v0 + sinal * dd).bate) { bateEm = dd; break; }
      livre = dd;
      if (dd === total) break;
    }
    if (bateEm != null) {
      let lo = livre, hi = bateEm;
      for (let i = 0; i < 40 && hi - lo > 0.05; i++) {
        const mid = (lo + hi) / 2;
        if (tenta(v0 + sinal * mid).bate) hi = mid; else lo = mid;
      }
      const passo = Math.floor(Math.max(0, lo - EPS) * 10) / 10;
      alvo = v0 + sinal * passo;
    }
    const delta = alvo - v0;
    if (Math.abs(delta) < 0.5) return true;
    if (typeof pushProjectUndoState === 'function') pushProjectUndoState();
    if (chao) nudgeProjectFloorSlot(s, campo === 'floor_x_mm' ? 'x' : 'z', delta);
    else nudgeProjectWallSlot(s, campo === 'x_mm' ? 'x' : 'y', delta);
    if (typeof renderProjectConfigPanel === 'function') renderProjectConfigPanel();
    return true;
  }

  const TECLAS = {
    'R': () => setFerramenta('rotate'), 'P': () => setFerramenta('pan'),
    'Z': () => setFerramenta('zoom'), 'W': () => setFerramenta('zoomwin'), 'M': () => setFerramenta('select'),
    'I': espelhar, 'U': agrupar, 'Mod+U': desagrupar,
    'S': () => !!slotSel() && clica('po-proj-slot-replace-btn'),
    'E': propriedades,
    'A': () => !!slotSel() && clica('po-proj-slot-customize-btn'),
    'O': () => clica('po-proj-tb-ocultar-btn'),
    'D': () => clica('po-proj-ruler-btn'),
    'B': () => clica('po-proj-collision-btn'),
    'F5': frontalEnquadra, 'F6': () => clica('po-proj-fit-btn'), 'F8': perspOrto,
    'Mod+A': selecionarTudo, 'Mod+T': selecionarTudo,
    'Mod+ArrowLeft': () => ateMaximo('left'), 'Mod+ArrowRight': () => ateMaximo('right'),
    'Mod+ArrowUp': () => ateMaximo('up'), 'Mod+ArrowDown': () => ateMaximo('down')
  };

  window.addEventListener('keydown', (ev) => {
    if (!ligado() || ev.defaultPrevented) return;
    if (!abaProjetos() || emCampo(ev.target) || emCampo(document.activeElement) || modalAberto()) return;
    if (document.body.classList.contains('po-proj-3d-overlay')) return;
    if (ev.key === 'Escape' && ferramenta !== 'select') {
      setFerramenta('select'); ev.preventDefault(); ev.stopImmediatePropagation(); return;
    }
    if (ev.repeat) return;
    if (typeof atalhoTeclaDoEvento !== 'function') return;
    const combo = atalhoTeclaDoEvento(ev);
    const fn = combo && TECLAS[combo];
    if (!fn) return;
    // Z segurado continua sendo a trava de eixo Z do Legno só fora do modo
    // Promob — aqui Z é a ferramenta Zoom (o Promob não tem trava em Z).
    // Tecla que não se aplica agora (ex.: A sem módulo selecionado) cai no
    // atalho Legno de sempre. F5 nunca deixa a página recarregar.
    let fez = false;
    try { fez = fn() !== false; } catch (e) { console.error('[Promob · tecla ' + combo + ']', e); fez = true; }
    if (fez || combo === 'F5') { ev.preventDefault(); ev.stopImmediatePropagation(); }
  }, true);

  // ---------- ferramentas no botão esquerdo ----------
  let ferramenta = 'select';
  let drag = null;
  let fimDragAt = 0;
  function selo() {
    let b = document.getElementById('po-pm-selo');
    if (!b) {
      b = document.createElement('div'); b.id = 'po-pm-selo';
      b.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:3700;padding:7px 16px;border-radius:999px;font:600 13px system-ui,sans-serif;color:#fff;background:#8a5a2b;pointer-events:none;display:none;box-shadow:0 4px 14px rgba(0,0,0,.25)';
      document.body.appendChild(b);
    }
    const nomes = { rotate: t('t_rotate'), pan: t('t_pan'), zoom: t('t_zoom'), zoomwin: t('t_zoomwin') };
    if (ferramenta === 'select') { b.style.display = 'none'; return; }
    b.textContent = t('selo', { f: nomes[ferramenta] });
    b.style.display = 'block';
  }
  function setFerramenta(f) {
    ferramenta = f || 'select';
    const c = canvas();
    if (c) c.style.cursor = { rotate: 'grab', pan: 'move', zoom: 'zoom-in', zoomwin: 'crosshair' }[ferramenta] || '';
    selo();
    return true;
  }
  function retangulo(x0, y0, x1, y1) {
    let r = document.getElementById('po-pm-zoomwin');
    if (!r) {
      r = document.createElement('div'); r.id = 'po-pm-zoomwin';
      r.style.cssText = 'position:fixed;z-index:3600;border:2px solid #d0342c;background:rgba(208,52,44,.08);pointer-events:none;display:none';
      document.body.appendChild(r);
    }
    if (x0 == null) { r.style.display = 'none'; return; }
    r.style.left = Math.min(x0, x1) + 'px'; r.style.top = Math.min(y0, y1) + 'px';
    r.style.width = Math.abs(x1 - x0) + 'px'; r.style.height = Math.abs(y1 - y0) + 'px';
    r.style.display = 'block';
  }
  function zoomNoPonto(c, x, y, dy) {
    c.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  }

  let reenviando = false;
  window.addEventListener('pointerdown', (ev) => {
    if (reenviando || !ligado() || ev.pointerType !== 'mouse' || ev.button !== 0) return;
    const c = canvas();
    if (!c || ev.target !== c || !abaProjetos()) return;
    // Ctrl + arrastar no vazio = janela de seleção (reenvia como Shift)
    if (ferramenta === 'select' && (ev.ctrlKey || ev.metaKey) && !ev.altKey) {
      let hit = null;
      try {
        hit = ViewerProjectEdit.pickAssemblyAtSticky(ev.clientX, ev.clientY,
          typeof projectActiveWallIndex !== 'undefined' ? projectActiveWallIndex : 0,
          typeof selectedProjectSlotId !== 'undefined' ? selectedProjectSlotId : null, 0);
      } catch (e) { hit = null; }
      if (hit && hit.slotId != null) return;   // Ctrl + clique no módulo = marca/desmarca, igual hoje
      ev.preventDefault();
      ev.stopImmediatePropagation();
      const novo = new PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, composed: true, pointerId: ev.pointerId, pointerType: 'mouse', isPrimary: ev.isPrimary,
        button: 0, buttons: ev.buttons || 1, clientX: ev.clientX, clientY: ev.clientY, screenX: ev.screenX, screenY: ev.screenY,
        shiftKey: true, ctrlKey: false, metaKey: false, altKey: false
      });
      reenviando = true;
      try { c.dispatchEvent(novo); } finally { reenviando = false; }
      return;
    }
    if (ferramenta === 'select') return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    drag = { x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, acc: 0, id: ev.pointerId };
    try { c.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
    if (ferramenta === 'zoomwin') retangulo(ev.clientX, ev.clientY, ev.clientX, ev.clientY);
  }, true);
  window.addEventListener('pointermove', (ev) => {
    if (!drag || ev.pointerId !== drag.id) return;
    ev.stopImmediatePropagation();
    const v = ViewerProjectEdit;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    drag.x = ev.clientX; drag.y = ev.clientY;
    if (ferramenta === 'rotate' && v.navRotateBy) v.navRotateBy(dx, dy);
    else if (ferramenta === 'pan' && v.navPanBy) v.navPanBy(dx, dy);
    else if (ferramenta === 'zoom') {
      drag.acc += dy;
      const c = canvas();
      while (c && Math.abs(drag.acc) >= 6) {
        const passo = drag.acc > 0 ? 6 : -6;
        zoomNoPonto(c, drag.sx, drag.sy, passo > 0 ? 100 : -100);   // pra cima aproxima
        drag.acc -= passo;
      }
    } else if (ferramenta === 'zoomwin') retangulo(drag.sx, drag.sy, ev.clientX, ev.clientY);
  }, true);
  function fimDrag(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    ev.stopImmediatePropagation();
    const d = drag; drag = null; fimDragAt = Date.now();
    if (ferramenta !== 'zoomwin') return;
    retangulo(null);
    const c = canvas();
    const rw = Math.abs(ev.clientX - d.sx), rh = Math.abs(ev.clientY - d.sy);
    if (!c || rw < 8 || rh < 8) return;
    const rect = c.getBoundingClientRect();
    const rcx = (ev.clientX + d.sx) / 2, rcy = (ev.clientY + d.sy) / 2;
    const v = ViewerProjectEdit;
    if (v.navPanBy) v.navPanBy(rect.left + rect.width / 2 - rcx, rect.top + rect.height / 2 - rcy);
    const f = Math.max(rw / rect.width, rh / rect.height);
    if (v.zoomByStep && f < 1) v.zoomByStep(Math.max(f, 0.05));
  }
  window.addEventListener('pointerup', fimDrag, true);
  window.addEventListener('pointercancel', (ev) => { if (drag && ev.pointerId === drag.id) { drag = null; retangulo(null); } }, true);
  window.addEventListener('click', (ev) => {
    const c = canvas();
    if (c && ev.target === c && Date.now() - fimDragAt < 300) { ev.stopImmediatePropagation(); ev.preventDefault(); }
  }, true);

  // ---------- tela de Atalhos ----------
  function caixaHtml() {
    const on = ligado();
    const lista = on ? `<div class="po-pm-lista">${t('lista').map((l) => `<div><kbd>${l[0]}</kbd><span>${l[1]}</span></div>`).join('')}</div><p class="hint">${t('mouse')}</p>` : '';
    return `<div class="po-pm-box${on ? ' on' : ''}">
      <div class="po-pm-cab"><div><b>${t('titulo')}</b><span>${t('sub')}</span></div>
      <button type="button" class="po-pm-toggle" data-pm-toggle="1">${on ? '● ' + t('on') : '○ ' + t('off')}</button></div>${lista}</div>`;
  }
  function css() {
    if (document.getElementById('po-pm-css')) return;
    const st = document.createElement('style'); st.id = 'po-pm-css';
    st.textContent = `.po-pm-box{border:1px solid #d9cdbd;border-radius:10px;padding:10px 12px;margin:0 0 12px;background:#faf7f2}
.po-pm-box.on{border-color:#8a5a2b;background:#f6eee3}
.po-pm-cab{display:flex;align-items:center;gap:12px;justify-content:space-between}
.po-pm-cab b{display:block;font-size:14px;color:#3d2c1e}.po-pm-cab span{font-size:12px;color:#6b5a48}
.po-pm-toggle{min-width:118px;padding:6px 12px;border-radius:999px;border:1px solid #8a5a2b;background:#fff;color:#8a5a2b;font-weight:600;cursor:pointer}
.po-pm-box.on .po-pm-toggle{background:#8a5a2b;color:#fff}
.po-pm-lista{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:4px 14px;margin-top:10px}
.po-pm-lista div{display:flex;gap:8px;align-items:baseline;font-size:12px;color:#3d2c1e}
.po-pm-lista kbd{flex:0 0 auto;min-width:64px;padding:1px 6px;border:1px solid #cdbfae;border-radius:4px;background:#fff;font:600 11px system-ui,sans-serif;text-align:center}`;
    document.head.appendChild(st);
  }
  function injeta() {
    const m = document.getElementById('po-sc-modal');
    const corpo = m && m.querySelector('.po-sc-corpo');
    if (!corpo || corpo.querySelector('.po-pm-box')) return;
    css();
    corpo.insertAdjacentHTML('afterbegin', caixaHtml());
  }
  if (typeof atalhoRenderTela === 'function') {
    const origRender = atalhoRenderTela;
    atalhoRenderTela = function () { origRender.apply(this, arguments); try { injeta(); } catch (e) { /* ok */ } };
  }
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-pm-toggle]');
    if (!b) return;
    ev.stopPropagation();
    const novo = !ligado();
    try {
      await salvar(novo);
      if (typeof atalhoMsg === 'function') atalhoMsg(t('salvo'));
    } catch (e) {
      if (typeof atalhoMsg === 'function') atalhoMsg((e && e.message) || String(e), true);
    }
    if (typeof atalhoRenderTela === 'function') atalhoRenderTela();
  }, true);

  window.LegnoModoPromob = { ligado, ferramenta: () => ferramenta, setFerramenta };
})();
