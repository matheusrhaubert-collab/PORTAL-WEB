// =====================================================================
// portal-76 — EDITOR DAS PRATELEIRAS DO CLOSET CANTO 90° (2026-12-07)
// =====================================================================
// Matt: "esse closet custom, preciso alterar as bases dele de lugar, aumentar,
// descer, remover, preciso opção de mais shelfs... clicar no lápis
// (construtor)... de frente mostrando as duas laterais, não só uma delas".
//
// O lápis (✎) de um módulo com prateleiras em L do closet canto 90°
// (Pricing.canto90TemNiveis, sem porta) abre esta janela no lugar do
// Construtor: as 2 paredes desdobradas lado a lado, de frente. Cada
// prateleira é um par (asa A + asa B) — sobe/desce arrastando ou digitando,
// sai na lixeira, ganha/perde cabide; "+ Prateleira" / "+ Cabide" entram no
// maior vão. Base de baixo e base de cima são estrutura (fixas).
// Grava em slot.dimOverrides.__canto90.niveis = [{ y_mm, cabide }] (face de
// baixo, do chão) — quem monta as peças é Pricing.applyCanto90Asas (preço,
// 3D, foto, corte, furação, ERP). Nada aqui edita outro arquivo: embrulha
// openProjectModuleBuilder.
// =====================================================================
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  const TXT = {
    pt: {
      titulo: 'Prateleiras do closet de canto', paredeA: 'Parede A (asa em X)', paredeB: 'Parede B (asa em Z)', canto: 'canto',
      addP: 'Prateleira', addC: 'Cabide', lista: 'Neste módulo', base: 'Base de baixo', topo: 'Base de cima',
      prat: 'Prateleira', pratC: 'Prateleira com cabide', fixa: 'Estrutura do módulo: fica fixa.',
      altura: 'Altura do chão até embaixo da prateleira', porCab: 'Pôr cabide', tirarCab: 'Tirar cabide', remover: 'Remover',
      dica: 'Arraste uma prateleira no desenho ou clique numa linha da lista. Shift = sem passo de 5 mm.',
      vaoPeq: 'Vão de {v} acima de {n} é pequeno demais (mín. 150 mm).',
      cabPeq: 'Cabide a {y}: só {v} livre embaixo pra pendurar.',
      semVao: 'Não cabe mais prateleira: nenhum vão com 340 mm livres.',
      padrao: 'Voltar ao padrão', cancelar: 'Cancelar', salvar: 'Salvar', sair: 'Sair sem salvar as mudanças?',
      portas: 'Portas', semPortas: 'Sem portas', comPortas: 'Com portas',
      portasDica: '2 portas, uma de cada lado, com dobradiça 165° soft close. Abrem pras laterais; a menor encaixa atrás da maior no canto.',
      portaA: 'Porta A', portaB: 'Porta B', portaLarga: 'Porta {n} com {v} de largura: acima de 600 mm fica pesada pra uma folha só.'
    },
    en: {
      titulo: 'Corner closet shelves', paredeA: 'Wall A (X wing)', paredeB: 'Wall B (Z wing)', canto: 'corner',
      addP: 'Shelf', addC: 'Hanging rod', lista: 'In this cabinet', base: 'Bottom base', topo: 'Top base',
      prat: 'Shelf', pratC: 'Shelf with hanging rod', fixa: 'Cabinet structure: fixed.',
      altura: 'Height from floor to shelf underside', porCab: 'Add rod', tirarCab: 'Remove rod', remover: 'Remove',
      dica: 'Drag a shelf in the drawing or click a row in the list. Shift = no 5 mm step.',
      vaoPeq: 'The {v} gap above the {n} is too small (min. 150 mm).',
      cabPeq: 'Rod at {y}: only {v} of hanging space below.',
      semVao: 'No room for another shelf: no gap with 340 mm free.',
      padrao: 'Reset to default', cancelar: 'Cancel', salvar: 'Save', sair: 'Leave without saving changes?',
      portas: 'Doors', semPortas: 'No doors', comPortas: 'With doors',
      portasDica: '2 doors, one on each side, with 165° soft-close hinges. They open toward the side panels; the smaller one closes behind the larger one at the corner.',
      portaA: 'Door A', portaB: 'Door B', portaLarga: 'Door {n} is {v} wide: over 600 mm is heavy for a single door.'
    },
    es: {
      titulo: 'Estantes del clóset esquinero', paredeA: 'Pared A (ala en X)', paredeB: 'Pared B (ala en Z)', canto: 'esquina',
      addP: 'Estante', addC: 'Barra', lista: 'En este módulo', base: 'Base inferior', topo: 'Base superior',
      prat: 'Estante', pratC: 'Estante con barra', fixa: 'Estructura del módulo: fija.',
      altura: 'Altura del piso hasta debajo del estante', porCab: 'Poner barra', tirarCab: 'Quitar barra', remover: 'Quitar',
      dica: 'Arrastre un estante en el dibujo o haga clic en una línea de la lista. Shift = sin paso de 5 mm.',
      vaoPeq: 'El espacio de {v} sobre {n} es muy pequeño (mín. 150 mm).',
      cabPeq: 'Barra a {y}: solo {v} libres abajo para colgar.',
      semVao: 'No cabe otro estante: ningún espacio con 340 mm libres.',
      padrao: 'Volver al estándar', cancelar: 'Cancelar', salvar: 'Guardar', sair: '¿Salir sin guardar los cambios?',
      portas: 'Puertas', semPortas: 'Sin puertas', comPortas: 'Con puertas',
      portasDica: '2 puertas, una de cada lado, con bisagra 165° cierre suave. Abren hacia los laterales; la menor cierra detrás de la mayor en la esquina.',
      portaA: 'Puerta A', portaB: 'Puerta B', portaLarga: 'La puerta {n} tiene {v} de ancho: más de 600 mm es pesada para una sola hoja.'
    }
  };
  function t(k, v) {
    let l = 'pt';
    try { l = (window.I18n && I18n.getLang && I18n.getLang()) || 'pt'; } catch (e) { /* pt */ }
    let s = (TXT[l] || TXT.pt)[k] || TXT.pt[k] || k;
    if (v) Object.keys(v).forEach(function (c) { s = s.split('{' + c + '}').join(v[c]); });
    return s;
  }

  const TOE = 76, PASSO = 5;
  let st = null;   // { slot, W, D, H, E, espelhado, niveis: [{y, cab, id}], sel, sujo }
  let seq = 0;

  function unit() { const s = document.getElementById('po-unit-select'); return (s && s.value) || 'mm'; }
  function fmt(mm) {
    try { return formatDimensionNumber(mm, unit()) + ' ' + unitAbbrev(unit()); } catch (e) { return Math.round(mm) + ' mm'; }
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function pecasDo(slot) { try { return projectSlotEffectivePieces(slot); } catch (e) { return null; } }
  // módulo pro editor: canto 90° com prateleiras do closet (com ou sem as
  // portas opcionais — 14/12, migration 416)
  function ehCloset(slot) {
    if (!slot || !slot.module || typeof Pricing === 'undefined' || !Pricing.canto90TemNiveis) return false;
    const p = pecasDo(slot);
    return !!(p && Pricing.canto90TemAsas(p) && Pricing.canto90TemNiveis(p));
  }
  // PORTAS OPCIONAIS (14/12, Matt: "opção de porta de cada lado, uma menor que
  // a outra pra encaixar, abrindo das laterais pra fora, dobradiça 165").
  // Linhas "Porta A/B (asa em X/Z)" do cadastro com client_optional (migration
  // 416): ligar = os ids entram em slot.selectedOptionalIds — mesmo caminho de
  // qualquer opcional (preço, 3D, corte, furação, pedido, ERP).
  const RE_PORTA = /^Porta [AB] \(asa em [XZ]\)/i;
  function portasDo(slot) {
    return (slot && slot.pieces || []).filter(function (p) { return p && p.client_optional && RE_PORTA.test(String(p.reference || '')); });
  }
  function portasLigadas(slot) {
    const ps = portasDo(slot), sel = slot.selectedOptionalIds || [];
    return ps.length > 0 && ps.every(function (p) { return sel.indexOf(p.id) >= 0; });
  }
  function aplicaPortas(slot, on) {
    const ps = portasDo(slot);
    const ids = ps.map(function (p) { return p.id; });
    let sel = (slot.selectedOptionalIds || []).filter(function (id) { return ids.indexOf(id) < 0; });
    if (on) sel = sel.concat(ids);
    slot.selectedOptionalIds = sel;
    // projeto antigo (antes da 416) não tem a cor da porta escolhida: usa a da caixa
    const role = on && ps[0] && ps[0].color_role_id;
    if (role && !(slot.colorsByRole || {})[role] && typeof applyColorToProjectSlot === 'function') {
      const opts = (slot.colorOptionsByRole || {})[role] || [];
      const caixa = Object.keys(slot.colorsByRole || {}).map(function (k) { return slot.colorsByRole[k]; }).find(Boolean);
      const c = (caixa && opts.find(function (o) { return o && o.id === caixa.id; })) || opts[0] || caixa;
      if (c) { try { applyColorToProjectSlot(slot, role, c); } catch (e) { /* fica sem cor própria */ } }
    }
  }
  // larguras das 2 portas (mesmas contas da migration 416, com a asa editada)
  function larguraPortas() {
    const p = pecasDo(st.slot) || [];
    const asas = Pricing.canto90AsasDe(st.slot.dimOverrides, Pricing.canto90PadraoDe(p));
    return { A: st.W - asas.b - 2.5, B: st.D - asas.a - 4.5 - st.E };
  }
  function espessura(slot, p) {
    try { return Pricing.cascoThicknessMm(p, slot.colorsByRole || {}, slot.pieceColorOverrides || {}) || Pricing.DEFAULT_THICKNESS_MM || 19.5; }
    catch (e) { return 19.5; }
  }
  function niveisPadrao(slot) {
    const p = pecasDo(slot) || [];
    const dims = { W: Number(slot.width_mm), H: Number(slot.height_mm), D: Number(slot.depth_mm) };
    const semNiveis = Object.assign({}, slot.dimOverrides || {});
    if (semNiveis.__canto90) { semNiveis.__canto90 = Object.assign({}, semNiveis.__canto90); delete semNiveis.__canto90.niveis; }
    return Pricing.canto90NiveisDe(p, dims, semNiveis, espessura(slot, p));
  }
  function yMin() { return TOE + st.E + 150; }
  function yMax() { return st.H - 2 * st.E - 150; }
  function lim(y) { return Math.max(yMin(), Math.min(yMax(), Math.round(y * 10) / 10)); }
  function ordena() { st.niveis.sort(function (a, b) { return a.y - b.y; }); }
  // todos os níveis (com a base de baixo e a de cima) pra medir os vãos
  function tudo() {
    ordena();
    return [{ y: TOE, fixo: 'base', id: 'base' }].concat(st.niveis, [{ y: st.H - st.E, fixo: 'topo', id: 'topo' }]);
  }
  function nome(l) { return l.fixo === 'base' ? t('base') : l.fixo === 'topo' ? t('topo') : (l.cab ? t('pratC') : t('prat')); }

  // ---------------------------------------------------------------- janela
  function css() {
    if (document.getElementById('c90p-css')) return;
    const s = document.createElement('style');
    s.id = 'c90p-css';
    s.textContent = [
      '#c90p-ov{position:fixed;inset:0;z-index:2600;background:rgba(20,16,12,.45);display:flex;align-items:center;justify-content:center}',
      '#c90p-ov .c90p-box{background:#fff;color:#2a2420;border-radius:12px;width:min(1180px,96vw);height:min(860px,94vh);display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.25);font-size:14px}',
      '#c90p-ov .c90p-top{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #eee}',
      '#c90p-ov .c90p-top h3{margin:0;font-size:17px;font-weight:600;flex:1}',
      '#c90p-ov .c90p-sub{color:#7a7068;font-size:13px}',
      '#c90p-ov .c90p-main{flex:1;display:grid;grid-template-columns:minmax(0,1fr) 300px;min-height:0}',
      '#c90p-ov .c90p-stage{position:relative;padding:12px;min-height:0;display:flex;align-items:center;justify-content:center;background:#faf8f5}',
      '#c90p-ov .c90p-stage svg{width:100%;height:100%;touch-action:none;user-select:none}',
      '#c90p-ov .c90p-side{border-left:1px solid #eee;padding:14px;overflow:auto;display:flex;flex-direction:column;gap:12px}',
      '#c90p-ov button.c90p-b{background:#fff;color:#2a2420;border:1px solid #d6cec4;border-radius:8px;padding:7px 12px;cursor:pointer;font:inherit}',
      '#c90p-ov button.c90p-b:hover{background:#f4efe8}',
      '#c90p-ov button.c90p-pri{background:#6b4f35;border-color:#6b4f35;color:#fff}',
      '#c90p-ov button.c90p-pri:hover{background:#5a422c}',
      '#c90p-ov button.c90p-del{color:#b42318}',
      '#c90p-ov .c90p-row{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:8px;cursor:pointer}',
      '#c90p-ov .c90p-row:hover{background:#f6f2ec}',
      '#c90p-ov .c90p-row.on{background:#e6f1fb;color:#0c447c}',
      '#c90p-ov .c90p-row .c90p-h{margin-left:auto;color:#7a7068;font-variant-numeric:tabular-nums}',
      '#c90p-ov .c90p-ed{border:1px solid #eee;border-radius:10px;padding:12px}',
      '#c90p-ov .c90p-ed input{width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid #d6cec4;border-radius:8px;font:inherit;margin:6px 0 10px;color:#2a2420;background:#fff}',
      '#c90p-ov .c90p-av{color:#8a5a00;font-size:13px;line-height:1.45}',
      '#c90p-ov .c90p-bot{display:flex;gap:8px;padding:12px 18px;border-top:1px solid #eee;align-items:center}',
      '#c90p-ov .c90p-dica{color:#7a7068;font-size:12.5px}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function abrir(slot) {
    css();
    const p = pecasDo(slot) || [];
    const ini = (slot.dimOverrides && slot.dimOverrides.__canto90 && Array.isArray(slot.dimOverrides.__canto90.niveis))
      ? Pricing.canto90NiveisDe(p, {}, slot.dimOverrides) : niveisPadrao(slot);
    st = {
      slot, W: Number(slot.width_mm), D: Number(slot.depth_mm), H: Number(slot.height_mm), E: espessura(slot, p),
      espelhado: Pricing.canto90Espelhado ? Pricing.canto90Espelhado(p) : false,
      niveis: ini.map(function (n) { return { y: n.y_mm, cab: !!n.cabide, id: 'n' + (++seq) }; }),
      sel: null, sujo: false,
      portasOpc: portasDo(slot).length === 2, portas: portasLigadas(slot)
    };
    st.portas0 = st.portas;
    let ov = document.getElementById('c90p-ov');
    if (ov) ov.remove();
    ov = document.createElement('div');
    ov.id = 'c90p-ov';
    ov.innerHTML = '<div class="c90p-box" role="dialog" aria-modal="true">'
      + '<div class="c90p-top"><h3>' + esc(t('titulo')) + '</h3><span class="c90p-sub">' + esc(slot.module.name || '') + ' · '
      + esc(fmt(st.W)) + ' × ' + esc(fmt(st.D)) + ' × ' + esc(fmt(st.H)) + '</span></div>'
      + '<div class="c90p-main"><div class="c90p-stage"><svg id="c90p-svg"></svg></div>'
      + '<div class="c90p-side"><div style="display:flex;gap:8px"><button class="c90p-b" data-a="addP" style="flex:1">+ ' + esc(t('addP')) + '</button>'
      + '<button class="c90p-b" data-a="addC" style="flex:1">+ ' + esc(t('addC')) + '</button></div>'
      + '<div id="c90p-portas"></div><div id="c90p-lista"></div><div id="c90p-ed" class="c90p-ed"></div><div id="c90p-av" class="c90p-av"></div></div></div>'
      + '<div class="c90p-bot"><button class="c90p-b" data-a="padrao">' + esc(t('padrao')) + '</button>'
      + (window.LegnoGuiasVizinhos ? '<button class="c90p-b" data-a="guias" title="' + esc(LegnoGuiasVizinhos.t('dica')) + '">'
        + esc(LegnoGuiasVizinhos.t(LegnoGuiasVizinhos.modo())) + '</button>' : '')
      + '<span class="c90p-dica" style="flex:1">'
      + esc(t('dica')) + '</span><button class="c90p-b" data-a="cancelar">' + esc(t('cancelar')) + '</button>'
      + '<button class="c90p-b c90p-pri" data-a="salvar">' + esc(t('salvar')) + '</button></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', clique);
    const svg = ov.querySelector('#c90p-svg');
    svg.addEventListener('pointermove', arrasta);
    svg.addEventListener('pointerup', solta);
    svg.addEventListener('pointercancel', solta);
    document.addEventListener('keydown', tecla, true);
    desenha();
  }
  function fechar() {
    const ov = document.getElementById('c90p-ov');
    if (ov) ov.remove();
    document.removeEventListener('keydown', tecla, true);
    st = null;
  }
  function cancelar() {
    if (st && st.sujo && !confirm(t('sair'))) return;
    fechar();
  }

  // ---------------------------------------------------------------- desenho
  const VW = 1000, VH = 700, M = 40;
  let geo = null;
  function desenha() {
    if (!st) return;
    const svg = document.getElementById('c90p-svg');
    if (!svg) return;
    svg.setAttribute('viewBox', '0 0 ' + VW + ' ' + VH);
    const GAP = 26;
    const lenB = st.D, lenA = st.W;               // asa B corre na profundidade, asa A na largura
    // GUIAS DOS VIZINHOS (14/12, portal-81): faixa do módulo encostado de
    // cada lado, com as prateleiras dele; reserva espaço só se existir.
    const GV = window.LegnoGuiasVizinhos || null;
    const viz = GV ? GV.vizinhos(st.slot) : {};
    const FX = 64, FG = 14;
    const resE = viz.esq ? FX + FG : 0, resD = viz.dir ? FX + FG : 0;
    const S = Math.min((VW - 2 * M - GAP - 110 - resE - resD) / (lenA + lenB), (VH - 2 * M - 30) / st.H);
    const larg = (lenA + lenB) * S + GAP;
    const x0 = (VW - 110 - larg - resE - resD) / 2 + 10 + resE, y0 = M;
    // Left: parede B à esquerda (frente do closet na ponta de fora), A à direita.
    // Right (espelhado): A à esquerda, B à direita.
    const painel = st.espelhado
      ? [{ x: x0, w: lenA * S, n: t('paredeA') }, { x: x0 + lenA * S + GAP, w: lenB * S, n: t('paredeB') }]
      : [{ x: x0, w: lenB * S, n: t('paredeB') }, { x: x0 + lenB * S + GAP, w: lenA * S, n: t('paredeA') }];
    const yPx = function (y) { return y0 + (st.H - y) * S; };
    geo = { S, yPx };
    const e = st.E * S;
    let h = '';
    painel.forEach(function (pn) {
      h += '<rect x="' + pn.x + '" y="' + yPx(st.H) + '" width="' + pn.w + '" height="' + (st.H * S) + '" fill="#fff" stroke="#c9bfb2" stroke-width="1"/>';
      h += '<rect x="' + pn.x + '" y="' + yPx(st.H) + '" width="' + e + '" height="' + (st.H * S) + '" fill="#d9cfc0"/>';
      h += '<rect x="' + (pn.x + pn.w - e) + '" y="' + yPx(st.H) + '" width="' + e + '" height="' + (st.H * S) + '" fill="#d9cfc0"/>';
      h += '<rect x="' + (pn.x + e) + '" y="' + yPx(TOE) + '" width="' + (pn.w - 2 * e) + '" height="' + (TOE * S) + '" fill="#cdbfa9"/>';
      h += '<text x="' + (pn.x + pn.w / 2) + '" y="' + (yPx(0) + 22) + '" text-anchor="middle" font-size="14" fill="#7a7068">' + esc(pn.n) + '</text>';
    });
    const xc = painel[0].x + painel[0].w + GAP / 2;
    h += '<line x1="' + xc + '" y1="' + (yPx(st.H) - 8) + '" x2="' + xc + '" y2="' + (yPx(0) + 6) + '" stroke="#a59a8e" stroke-dasharray="3 4"/>';
    h += '<text x="' + xc + '" y="' + (yPx(st.H) - 13) + '" text-anchor="middle" font-size="12" fill="#a59a8e">' + esc(t('canto')) + '</text>';
    const todos = tudo();
    // vãos (no meio da parede da esquerda)
    for (let i = 0; i < todos.length - 1; i++) {
      const a = todos[i], b = todos[i + 1];
      const v = b.y - (a.y + st.E);
      const ym = yPx(a.y + st.E + v / 2);
      const cor = v < 150 ? '#b42318' : '#a59a8e';
      h += '<text x="' + (painel[0].x + painel[0].w / 2) + '" y="' + (ym + 5) + '" text-anchor="middle" font-size="13" fill="' + cor + '">' + esc(fmt(v)) + '</text>';
    }
    const linhasViz = GV ? GV.todasLinhas(viz) : [];
    todos.forEach(function (l) {
      const on = st.sel === l.id;
      const fixo = !!l.fixo;
      const yy = yPx(l.y + st.E);
      const alin = !fixo && GV && GV.modo() !== 'off' && GV.alinhada(l.y + st.E, linhasViz);
      painel.forEach(function (pn, k) {
        const cor = on ? '#185FA5' : (alin ? '#1D9E75' : (fixo ? '#a8977d' : '#c2a982'));
        h += '<rect data-n="' + l.id + '" x="' + (pn.x + e) + '" y="' + yy + '" width="' + (pn.w - 2 * e) + '" height="' + Math.max(e, 5)
          + '" rx="1" fill="' + cor + '" style="cursor:' + (fixo ? 'pointer' : 'ns-resize') + '"/>';
        // faixa invisível maior pra pegar com o dedo
        h += '<rect data-n="' + l.id + '" x="' + (pn.x + e) + '" y="' + (yy - 7) + '" width="' + (pn.w - 2 * e) + '" height="' + (Math.max(e, 5) + 14)
          + '" fill="transparent" style="cursor:' + (fixo ? 'pointer' : 'ns-resize') + '"/>';
        if (l.cab) {
          const ry = yPx(l.y - 85);
          h += '<rect x="' + (pn.x + e + 5) + '" y="' + (ry - 4) + '" width="' + (pn.w - 2 * e - 10) + '" height="8" rx="4" fill="#2c2c2a" pointer-events="none"/>';
          // suporte em L no canto
          const naEsq = (k === 1);
          h += '<rect x="' + (naEsq ? pn.x + e : pn.x + pn.w - e - 12) + '" y="' + yPx(l.y) + '" width="12" height="' + (100 * S) + '" fill="#444441" pointer-events="none"/>';
        }
      });
      const xl = painel[1].x + painel[1].w + 8 + resD;
      h += '<text x="' + xl + '" y="' + (yy + 5) + '" font-size="13" fill="' + (on ? '#185FA5' : '#5f5e5a') + '">' + esc(fmt(l.y)) + '</text>';
    });
    if (GV) {
      h += '<g pointer-events="none">' + GV.ladosSvg({
        v: viz, yPx: yPx, xEsq: painel[0].x, xDir: painel[1].x + painel[1].w, larg: FX, gap: FG,
        topo: st.H, chao: 0, sw: 1, fs: 14, arrastando: !!dr,
        tops: todos.map(function (l) { return l.fixo === 'topo' ? st.H : l.y + st.E; }),
        atravessa: painel.map(function (pn) { return [pn.x + e, pn.x + pn.w - e]; }),
        etiqueta: dr && dr.snap ? { x: painel[0].x + e + 4, y: dr.snap.y, nome: dr.snap.nome } : null
      }) + '</g>';
    }
    // portas: contorno tracejado por cima de cada parede, dobradiças na ponta
    // de FORA (longe do canto) — painel 0 abre pela esquerda, painel 1 pela direita
    if (st.portas) {
      const lp = larguraPortas();
      painel.forEach(function (pn, k) {
        const ehA = st.espelhado ? k === 0 : k === 1;
        const lado = ehA ? 'A' : 'B';
        const yT = yPx(st.H - 2), yB = yPx(78);
        h += '<rect x="' + (pn.x + 1) + '" y="' + yT + '" width="' + (pn.w - 2) + '" height="' + (yB - yT) + '" fill="rgba(107,79,53,.06)" stroke="#6b4f35" stroke-width="1.5" stroke-dasharray="7 5" pointer-events="none"/>';
        const xh = k === 0 ? pn.x + 7 : pn.x + pn.w - 7;
        [0.12, 0.5, 0.88].forEach(function (f) {
          h += '<circle cx="' + xh + '" cy="' + (yT + (yB - yT) * f) + '" r="4" fill="#6b4f35" pointer-events="none"/>';
        });
        h += '<text x="' + (pn.x + pn.w / 2) + '" y="' + (yT + 18) + '" text-anchor="middle" font-size="13" fill="#6b4f35" pointer-events="none">'
          + esc(t(lado === 'A' ? 'portaA' : 'portaB') + ' · ' + fmt(lp[lado]) + ' · 165°') + '</text>';
      });
    }
    svg.innerHTML = h;
    svg.querySelectorAll('rect[data-n]').forEach(function (r) { r.addEventListener('pointerdown', pega); });
    portasUi();
    lista();
    editor();
    avisos();
  }
  function portasUi() {
    const d = document.getElementById('c90p-portas');
    if (!d) return;
    if (!st.portasOpc) { d.innerHTML = ''; return; }
    d.innerHTML = '<div style="color:#7a7068;margin-bottom:6px">' + esc(t('portas')) + '</div>'
      + '<div style="display:flex;gap:8px"><button class="c90p-b' + (st.portas ? '' : ' c90p-pri') + '" data-a="portasOff" style="flex:1">' + esc(t('semPortas')) + '</button>'
      + '<button class="c90p-b' + (st.portas ? ' c90p-pri' : '') + '" data-a="portasOn" style="flex:1">' + esc(t('comPortas')) + '</button></div>'
      + (st.portas ? '<div class="c90p-dica" style="margin-top:6px">' + esc(t('portasDica')) + '</div>' : '');
  }

  function lista() {
    const d = document.getElementById('c90p-lista');
    if (!d) return;
    const todos = tudo().slice().reverse();
    d.innerHTML = '<div style="color:#7a7068;margin-bottom:6px">' + esc(t('lista')) + ' (' + st.niveis.length + ')</div>'
      + todos.map(function (l) {
        return '<div class="c90p-row' + (st.sel === l.id ? ' on' : '') + '" data-sel="' + l.id + '"><span>' + (l.cab ? '⌒ ' : '— ') + esc(nome(l))
          + '</span><span class="c90p-h">' + esc(fmt(l.y)) + '</span></div>';
      }).join('');
  }
  function editor() {
    const d = document.getElementById('c90p-ed');
    if (!d) return;
    const l = tudo().find(function (x) { return x.id === st.sel; });
    d.style.display = l ? '' : 'none';
    if (!l) { d.innerHTML = ''; return; }
    if (l.fixo) { d.innerHTML = '<b>' + esc(nome(l)) + '</b><div style="color:#7a7068;margin-top:4px">' + esc(t('fixa')) + '</div>'; return; }
    let val = '';
    try { val = formatDimensionNumber(l.y, unit()); } catch (e) { val = String(Math.round(l.y)); }
    d.innerHTML = '<b>' + esc(nome(l)) + '</b><div style="color:#7a7068;margin-top:8px;font-size:13px">' + esc(t('altura')) + ' (' + esc(unitAbbrev(unit())) + ')</div>'
      + '<input id="c90p-y" type="text" value="' + esc(val) + '">'
      + '<div style="display:flex;gap:8px"><button class="c90p-b" data-a="cab" style="flex:1">' + esc(l.cab ? t('tirarCab') : t('porCab')) + '</button>'
      + '<button class="c90p-b c90p-del" data-a="del">' + esc(t('remover')) + '</button></div>';
    const inp = document.getElementById('c90p-y');
    const aplica = function () {
      let v = NaN;
      try { v = parseDimensionInput(inp.value, unit()); } catch (e) { v = parseFloat(inp.value); }
      if (!isFinite(v)) return;
      l.y = lim(v); st.sujo = true; desenha();
    };
    inp.addEventListener('change', aplica);
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); aplica(); } });
  }
  function avisos() {
    const d = document.getElementById('c90p-av');
    if (!d) return;
    const todos = tudo(), out = [];
    for (let i = 0; i < todos.length - 1; i++) {
      const a = todos[i], b = todos[i + 1];
      const v = b.y - (a.y + st.E);
      if (v < (Pricing.CANTO90_NIVEL_MIN_VAO_MM || 150)) out.push(t('vaoPeq', { v: fmt(v), n: nome(a).toLowerCase() }));
      if (b.cab && v - 100 < 600) out.push(t('cabPeq', { y: fmt(b.y), v: fmt(Math.max(0, v - 100)) }));
    }
    if (st.portas) {
      const lp = larguraPortas();
      ['A', 'B'].forEach(function (n) { if (lp[n] > 600) out.push(t('portaLarga', { n: n, v: fmt(lp[n]) })); });
    }
    d.innerHTML = out.map(function (s) { return '<div style="margin-bottom:5px">⚠ ' + esc(s) + '</div>'; }).join('');
  }

  // ---------------------------------------------------------------- ações
  function add(cab) {
    const todos = tudo();
    let bi = -1, bv = -1;
    for (let i = 0; i < todos.length - 1; i++) {
      const v = todos[i + 1].y - (todos[i].y + st.E);
      if (v > bv) { bv = v; bi = i; }
    }
    if (bi < 0 || bv < 2 * 150 + st.E + 1) { alert(t('semVao')); return; }
    const y = lim(todos[bi].y + st.E + (bv - st.E) / 2);
    const n = { y, cab: !!cab, id: 'n' + (++seq) };
    st.niveis.push(n);
    st.sel = n.id; st.sujo = true;
    desenha();
  }
  function clique(ev) {
    const b = ev.target.closest('[data-a]');
    const r = ev.target.closest('[data-sel]');
    if (r) { st.sel = r.getAttribute('data-sel'); desenha(); return; }
    if (!b) return;
    const a = b.getAttribute('data-a');
    const l = st.niveis.find(function (x) { return x.id === st.sel; });
    if (a === 'addP') add(false);
    else if (a === 'addC') add(true);
    else if (a === 'portasOn' || a === 'portasOff') { st.portas = a === 'portasOn'; st.sujo = true; desenha(); }
    else if (a === 'cab' && l) { l.cab = !l.cab; st.sujo = true; desenha(); }
    else if (a === 'del' && l) { st.niveis = st.niveis.filter(function (x) { return x !== l; }); st.sel = null; st.sujo = true; desenha(); }
    else if (a === 'padrao') {
      st.niveis = niveisPadrao(st.slot).map(function (n) { return { y: n.y_mm, cab: !!n.cabide, id: 'n' + (++seq) }; });
      st.sel = null; st.sujo = true; st.voltouPadrao = true; desenha();
    }
    else if (a === 'guias' && window.LegnoGuiasVizinhos) {
      const G = LegnoGuiasVizinhos, ms = ['arrasto', 'sempre', 'off'];
      G.setModo(ms[(ms.indexOf(G.modo()) + 1) % ms.length]);
      b.textContent = G.t(G.modo());
      desenha();
    }
    else if (a === 'cancelar') cancelar();
    else if (a === 'salvar') salvar();
  }
  let dr = null;
  function pega(ev) {
    const id = ev.currentTarget.getAttribute('data-n');
    st.sel = id;
    const l = st.niveis.find(function (x) { return x.id === id; });
    if (l) {
      dr = { l, y0: ev.clientY, v0: l.y };
      try { ev.currentTarget.ownerSVGElement.setPointerCapture(ev.pointerId); } catch (e) { /* sem captura */ }
      ev.preventDefault();
    }
    desenha();
  }
  function arrasta(ev) {
    if (!dr || !geo) return;
    const svg = document.getElementById('c90p-svg');
    const r = svg.getBoundingClientRect();
    const k = Math.max(VW / r.width, VH / r.height);   // preserveAspectRatio meet
    let v = dr.v0 - (ev.clientY - dr.y0) * k / geo.S;
    if (!ev.shiftKey) v = Math.round(v / PASSO) * PASSO;
    // ímã na prateleira do vizinho (portal-81): face de cima com face de cima; Alt solta
    dr.snap = null;
    const GV = window.LegnoGuiasVizinhos;
    if (GV && GV.modo() !== 'off' && !ev.altKey) {
      const viz = GV.vizinhos(st.slot);
      const s = GV.imaY(v + st.E, GV.todasLinhas(viz));
      if (s && lim(s.y - st.E) === Math.round((s.y - st.E) * 10) / 10) { v = s.y - st.E; dr.snap = { y: s.y, nome: GV.nomeDaLinha(viz, s.linha) }; }
    }
    const novo = lim(v);
    if (novo !== dr.l.y) { dr.l.y = novo; st.sujo = true; desenha(); }
  }
  function solta() { const tinha = !!dr; dr = null; if (tinha && st) desenha(); }
  function tecla(ev) {
    if (!st) return;
    const emCampo = ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName);
    if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); cancelar(); return; }
    if (emCampo) return;
    const l = st.niveis.find(function (x) { return x.id === st.sel; });
    if (!l) return;
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      ev.preventDefault(); ev.stopPropagation();
      const p = ev.shiftKey ? 1 : PASSO;
      l.y = lim(l.y + (ev.key === 'ArrowUp' ? p : -p)); st.sujo = true; desenha();
    } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault(); ev.stopPropagation();
      st.niveis = st.niveis.filter(function (x) { return x !== l; }); st.sel = null; st.sujo = true; desenha();
    }
  }

  // ---------------------------------------------------------------- gravar
  function iguais(a, b) {
    if (a.length !== b.length) return false;
    return a.every(function (n, i) { return Math.abs(n.y_mm - b[i].y_mm) < 0.5 && !!n.cabide === !!b[i].cabide; });
  }
  function setNiveis(slot, niveis) {
    pushProjectUndoState();
    gravaNiveis(slot, niveis);
    atualiza(slot);
  }
  function gravaNiveis(slot, niveis) {
    const novo = Object.assign({}, slot.dimOverrides || {});
    const c = Object.assign({}, novo.__canto90 || {});
    if (niveis) { c.niveis = niveis; delete c.cabide_mm; } else delete c.niveis;
    if (Object.keys(c).length) novo.__canto90 = c; else delete novo.__canto90;
    slot.dimOverrides = novo;
  }
  function atualiza(slot) {
    try { recomputeProjectSlotPricing(slot); } catch (e) { /* preço antigo continua */ }
    try { renderProjectCanvas(); } catch (e) { /* */ }
    try { renderProjectConfigPanel(); } catch (e) { /* */ }
    try { refreshProject3DResizeArrows(); } catch (e) { /* */ }
    markProjectDirty();
  }
  function salvar() {
    if (!st) return;
    ordena();
    const niveis = st.niveis.map(function (n) { return { y_mm: Math.round(n.y * 10) / 10, cabide: !!n.cab }; });
    const slot = st.slot;
    if (!st.sujo) { fechar(); return; }
    // igual ao padrão do cadastro (com a altura de cabide de sempre) = tira a chave
    const temChave = slot.dimOverrides && slot.dimOverrides.__canto90 && Array.isArray(slot.dimOverrides.__canto90.niveis);
    const pad = niveisPadrao(slot);
    const semCabideMm = !(slot.dimOverrides && slot.dimOverrides.__canto90 && slot.dimOverrides.__canto90.cabide_mm);
    const portasMudou = st.portasOpc && st.portas !== st.portas0;
    const portasOn = st.portas;
    fechar();
    // undefined = prateleiras sem mudança
    let novos = niveis;
    if (iguais(niveis, pad) && semCabideMm) novos = temChave ? null : undefined;
    if (novos === undefined && !portasMudou) return;
    pushProjectUndoState();
    if (portasMudou) aplicaPortas(slot, portasOn);
    if (novos !== undefined) gravaNiveis(slot, novos);
    atualiza(slot);
  }

  // ---------------------------------------------------------------- lápis
  function embrulha() {
    if (typeof window.openProjectModuleBuilder !== 'function' || window.openProjectModuleBuilder.__c90p) return false;
    const orig = window.openProjectModuleBuilder;
    const novo = function (slotId) {
      try {
        const slot = (typeof projectSlots !== 'undefined' ? projectSlots : []).find(function (s) { return s.id === slotId; });
        if (slot && ehCloset(slot)) { abrir(slot); return Promise.resolve(); }
      } catch (e) { /* cai no Construtor de sempre */ }
      return orig.apply(this, arguments);
    };
    novo.__c90p = true;
    window.openProjectModuleBuilder = novo;
    return true;
  }
  if (!embrulha()) document.addEventListener('DOMContentLoaded', embrulha);

  window.LegnoCanto90Prateleiras = { abrir: abrir, ehCloset: ehCloset, setNiveis: setNiveis, portasDo: portasDo, aplicaPortas: aplicaPortas };
})();
