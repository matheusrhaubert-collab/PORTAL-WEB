/* Legno ERP — Produção → Corte ao vivo (TESTE) (#/corte-ao-vivo)
 *
 * Matt (2026-11-18): "quero melhorar o processo de empilhamento das peças e
 * controle do processo. Com o monitor da máquina podemos criar uma solução
 * just in time mostrando numa nova tela em cima da máquina em qual posição a
 * peça que acabou de ser cortada deve ficar e onde e como a etiqueta deve
 * ser posicionada na peça. A ideia é levar as peças prontas pra laminação de
 * forma mais simples de serem abastecidas. Quero um ambiente de teste
 * primeiro, podemos usar o lote 26-016 que já foi produzido, só pra testar,
 * não interferir em nada. (...) peça sem laminação num lugar, peça flatbord
 * 2C deixar na posição pronta pra entrar na máquina, 4L de outra forma,
 * peças muito grandes num carrinho separado (sempre conduzida por duas
 * pessoas)."
 *
 * SÓ LEITURA: lê o plano de corte do lote (cut_plans/cut_plan_sheets/
 * cut_plan_pieces) e não grava nada em lugar nenhum. A ordem das peças é a
 * ordem REAL de saída da máquina (LOTES.piecesInOutputOrder = a mesma da
 * numeração das etiquetas impressas e do XML), e a etiqueta desenhada é a
 * mesma que a máquina imprime (MAQUINA_EXPORT._buildLabelOps).
 *
 * AO VIVO (01/12, migration 368): a peça "atual" vem do monitor da
 * seccionadora (erp.machine_events / erp.machine_status). A PanelSaw imprime
 * a etiqueta como "Print Document" (sem o N.emf, às vezes 6 etiquetas num
 * trabalho só), então label_no vem vazio: a posição sai da CONTAGEM —
 *   chapa  = chapa que o operador disse ao ligar + cada CompleteBoardId a -> b
 *   peça   = soma das "paginas" das etiquetas desde a última chapa concluída.
 * Ordem pelo relógio DA MÁQUINA (event_at), nunca o do navegador (o PC da
 * máquina está com fuso/hora diferentes). O monitor manda a cada ~1 min, então
 * a tela anda com até ~1–2 min de atraso (monitor antigo) ou ~3–5 s
 * (monitor com vigia, 2 s — migration 369). Tela lê eventos a cada 2 s. ◀ ▶ corrigem a peça e ⏮ ⏭ a chapa
 * (ficam salvos neste navegador, legno_cav_vivo). Chapas empilhadas contam
 * como UMA chapa da máquina (suposição — não conferido com pilha real).
 *
 * Regras (ajustáveis na engrenagem, ficam salvas neste navegador):
 *   GRANDE  comprimento ≥ grandeC ou largura ≥ grandeL → carrinho de grandes, 2 pessoas
 *   4L      edge_banding 4 → fita nos 4 lados
 *   2C      edge_banding 2 → fita nos 2 lados compridos
 *   0       sem fita → direto pra furação/montagem
 */

const CAV = {};
CAV._s = null;        // estado da simulação
CAV._timer = null;

CAV.CFG_PADRAO = { grandeC: 2000, grandeL: 900, segPorPeca: 6, margemEtq: 30 };
CAV.cfg = function () {
  let c = {};
  try { c = JSON.parse(localStorage.getItem('legno_cav_cfg') || '{}') || {}; } catch (e) { c = {}; }
  return Object.assign({}, CAV.CFG_PADRAO, c);
};
CAV.salvaCfg = function (c) { try { localStorage.setItem('legno_cav_cfg', JSON.stringify(c)); } catch (e) { /* ok */ } };

CAV.DEST = {
  '0':  { nome: 'SEM FITA', cart: 'Carrinho 1', cor: '#6b7280', ico: '▭',
          como: 'Empilhe DEITADA. Maior embaixo. Vai direto pra furação / montagem.' },
  '2C': { nome: 'FITA 2C', cart: 'Carrinho 2', cor: '#2563eb', ico: '⇆',
          como: 'Empilhe DEITADA com o LADO COMPRIDO virado pra frente do carrinho — já na posição de entrar na coladeira.' },
  '4L': { nome: 'FITA 4L', cart: 'Carrinho 3', cor: '#16a34a', ico: '⬚',
          como: 'Empilhe DEITADA, lado comprido pra frente. Fita nos 4 lados: passa na coladeira nos curtos e nos compridos.' },
  'G':  { nome: 'GRANDE', cart: 'Carrinho 4', cor: '#dc2626', ico: '⚠',
          como: 'PEÇA GRANDE: SEMPRE 2 PESSOAS. Carrinho separado, em pé, encostada.' }
};

CAV.destino = function (p, cfg) {
  const d = LOTES.dimsPeca(p);
  if (d.c >= cfg.grandeC || d.l >= cfg.grandeL) return 'G';
  const e = Number(p.edge_banding) || 0;
  return e >= 4 ? '4L' : e >= 2 ? '2C' : '0';
};

/* ---------------------------------------------------------------- rota */
CAV.load = async function (p) {
  const batches = (await LOTES.batches()).filter(function (b) { return (b.cut_plans || []).length; });
  let id = p && p.id;
  if (!id) {
    const viv = CAV.vivoSalvo();
    const b = (viv && batches.find(function (x) { return x.id === viv.batchId; })) || batches[0];
    id = b && b.id;
  }
  return { batches: batches, batchId: id };
};

CAV.render = function (params, d) {
  const ops = d.batches.map(function (b) {
    return '<option value="' + UI.esc(b.id) + '"' + (b.id === d.batchId ? ' selected' : '') + '>' + UI.esc(b.code) + (b.name ? ' · ' + UI.esc(b.name) : '') + '</option>';
  }).join('');
  return CAV._css() +
    '<div id="cav" class="cav">' +
      '<div class="cav-top">' +
        '<div class="cav-tag" id="cav-tag">SIMULAÇÃO</div>' +
        '<select id="cav-lote" class="cav-sel" title="Lote">' + ops + '</select>' +
        '<div class="cav-info" id="cav-info"></div>' +
        '<div class="cav-ctl">' +
          '<button id="cav-vivo" title="Seguir a máquina de verdade">● Ao vivo</button>' +
          '<button id="cav-cprev" title="Chapa anterior (ao vivo)" style="display:none">⏮</button>' +
          '<button id="cav-prev" title="Peça anterior (←)">◀</button>' +
          '<button id="cav-play" title="Play / pausa (espaço)">▶</button>' +
          '<button id="cav-next" title="Próxima peça (→)">▶|</button>' +
          '<button id="cav-cnext" title="Próxima chapa (ao vivo)" style="display:none">⏭</button>' +
          '<select id="cav-vel" title="Velocidade"><option value="1">1×</option><option value="2">2×</option><option value="5">5×</option><option value="10">10×</option></select>' +
          '<button id="cav-cfg" title="Regras">⚙</button>' +
          '<button id="cav-full" title="Tela cheia (TV)">⛶</button>' +
        '</div>' +
      '</div>' +
      '<div id="cav-maq" class="cav-maq"></div>' +
      '<div id="cav-vivobox" class="cav-cfgbox" style="display:none"></div>' +
      '<div id="cav-cfgbox" class="cav-cfgbox" style="display:none"></div>' +
      '<div class="cav-main">' +
        '<div class="cav-col cav-chapa"><div class="cav-h">Chapa na máquina</div><div id="cav-chapa"></div><div class="cav-h" style="margin-top:14px">Próximas</div><div id="cav-fila"></div></div>' +
        '<div class="cav-col cav-peca"><div id="cav-peca"></div></div>' +
        '<div class="cav-col cav-dest"><div id="cav-dest"></div></div>' +
      '</div>' +
      '<div class="cav-carts" id="cav-carts"></div>' +
    '</div>';
};

CAV._css = function () {
  return '<style>' +
    '.cav{background:#111418;color:#f3f4f6;border-radius:14px;padding:14px 16px;min-height:calc(100vh - 150px);display:flex;flex-direction:column;gap:12px;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}' +
    '.cav:fullscreen{border-radius:0;min-height:100vh;padding:18px 22px}' +
    '.cav-top{display:flex;align-items:center;gap:14px;flex-wrap:wrap}' +
    '.cav-tag{background:#f59e0b;color:#111;font-weight:800;font-size:12px;padding:4px 10px;border-radius:6px;letter-spacing:.05em}' +
    '.cav-sel,.cav-ctl select{background:#1f2937;color:#f3f4f6;border:1px solid #374151;border-radius:8px;padding:7px 10px;font-size:14px}' +
    '.cav-info{flex:1;font-size:18px;font-weight:600;color:#d1d5db}.cav-info b{color:#fff;font-size:22px}' +
    '.cav-ctl{display:flex;gap:6px}.cav-ctl button{background:#1f2937;color:#f3f4f6;border:1px solid #374151;border-radius:8px;padding:7px 12px;font-size:15px;cursor:pointer}' +
    '.cav-ctl button.on{background:#f59e0b;color:#111;border-color:#f59e0b}' +
    '.cav-cfgbox{background:#1f2937;border-radius:10px;padding:12px 14px;display:flex;gap:16px;flex-wrap:wrap;align-items:flex-end;font-size:13px}' +
    '.cav-cfgbox label{display:flex;flex-direction:column;gap:4px;color:#9ca3af}.cav-cfgbox input{width:110px;background:#111418;color:#fff;border:1px solid #374151;border-radius:6px;padding:6px}' +
    '.cav-cfgbox button{background:#f59e0b;border:0;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer}' +
    '.cav-main{display:grid;grid-template-columns:minmax(220px,24%) 1fr minmax(280px,30%);gap:14px;flex:1;min-height:0}' +
    '.cav-col{background:#1a1f26;border-radius:12px;padding:14px;min-height:0;overflow:hidden}' +
    '.cav-h{font-size:12px;color:#9ca3af;text-transform:uppercase;letter-spacing:.08em;font-weight:700;margin:0 0 8px}' +
    '.cav-chapa svg{width:100%;height:auto;display:block}' +
    '.cav-fila-i{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #262c35;font-size:14px;color:#d1d5db}' +
    '.cav-fila-i i{flex:0 0 12px;height:12px;border-radius:3px}' +
    '.cav-fila-i span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.cav-peca{display:flex;flex-direction:column}' +
    '.cav-pnome{font-size:30px;font-weight:800;line-height:1.1}.cav-psub{font-size:17px;color:#9ca3af;margin:4px 0 10px}' +
    '.cav-pmed{font-size:26px;font-weight:700;color:#fbbf24}' +
    '.cav-desenho{flex:1;min-height:200px;display:flex;align-items:center;justify-content:center}.cav-desenho svg{width:100%;max-height:52vh}' +
    '.cav-etqtxt{font-size:17px;color:#e5e7eb;margin-top:8px;padding:10px 12px;background:#111418;border-radius:8px;border-left:5px solid #fbbf24}' +
    '.cav-dest{display:flex;flex-direction:column;gap:12px}' +
    '.cav-dcard{border-radius:14px;padding:18px;color:#fff;text-align:center}' +
    '.cav-dcart{font-size:22px;font-weight:700;opacity:.9}.cav-dnome{font-size:46px;font-weight:900;line-height:1.05;margin:6px 0}' +
    '.cav-dico{font-size:54px;line-height:1}.cav-dcomo{font-size:18px;line-height:1.35;text-align:left;background:#111418;border-radius:10px;padding:12px 14px;color:#e5e7eb}' +
    '.cav-2p{background:#dc2626;color:#fff;font-weight:900;font-size:26px;text-align:center;border-radius:10px;padding:10px;animation:cavpisca 1s infinite}' +
    '@keyframes cavpisca{50%{opacity:.55}}' +
    '.cav-etqprev{background:#fff;border-radius:6px;padding:4px}.cav-etqprev svg{width:100%;height:auto;display:block}' +
    '.cav-carts{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}' +
    '.cav-cart{background:#1a1f26;border-radius:12px;padding:10px 14px;border-top:6px solid #555;transition:transform .2s}' +
    '.cav-cart.ativo{transform:translateY(-4px);box-shadow:0 0 0 3px #fbbf24}' +
    '.cav-cart b{font-size:16px}.cav-cart .n{font-size:28px;font-weight:800}.cav-cart small{color:#9ca3af;font-size:13px}' +
    '.cav-cbar{height:8px;border-radius:4px;background:#2b313b;overflow:hidden;margin-top:6px}.cav-cbar div{height:100%}' +
    '.cav-tag.vivo{background:#16a34a;color:#fff}' +
    '.cav-ctl button.vivo{background:#16a34a;color:#fff;border-color:#16a34a}' +
    '.cav-maq{display:flex;gap:18px;flex-wrap:wrap;align-items:center;font-size:14px;color:#9ca3af;background:#1a1f26;border-radius:10px;padding:8px 14px}' +
    '.cav-maq b{color:#f3f4f6}.cav-maq i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:middle}' +
    '.cav-cfgbox select{background:#111418;color:#fff;border:1px solid #374151;border-radius:6px;padding:6px;min-width:260px}' +
    '.cav-esp{color:#fbbf24;font-weight:800}' +
    '.cav-msg{padding:40px;text-align:center;color:#9ca3af;font-size:18px}' +
    '@media (max-width:1100px){.cav-main{grid-template-columns:1fr}.cav-carts{grid-template-columns:repeat(2,1fr)}}' +
    '</style>';
};

CAV.after = function (params, d) {
  const $ = function (id) { return document.getElementById(id); };
  $('cav-lote').addEventListener('change', function () { location.hash = '#/corte-ao-vivo/' + this.value; });
  $('cav-prev').addEventListener('click', function () { CAV.vai(-1); });
  $('cav-next').addEventListener('click', function () { CAV.vai(1); });
  $('cav-play').addEventListener('click', CAV.alternaPlay);
  $('cav-vel').addEventListener('change', function () { if (CAV._s) CAV._s.vel = Number(this.value) || 1; });
  $('cav-full').addEventListener('click', function () {
    const el = $('cav');
    if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen();
  });
  $('cav-cfg').addEventListener('click', CAV.abreCfg);
  $('cav-vivo').addEventListener('click', CAV.abreVivo);
  $('cav-cprev').addEventListener('click', function () { CAV.ajustaChapa(-1); });
  $('cav-cnext').addEventListener('click', function () { CAV.ajustaChapa(1); });
  CAV.ligaMaquina();
  if (!CAV._teclas) {
    CAV._teclas = true;
    document.addEventListener('keydown', function (ev) {
      if (!/^#\/corte-ao-vivo/.test(location.hash) || !CAV._s) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName)) return;
      if (ev.key === ' ') { ev.preventDefault(); CAV.alternaPlay(); }
      else if (ev.key === 'ArrowRight') CAV.vai(1);
      else if (ev.key === 'ArrowLeft') CAV.vai(-1);
    });
  }
  if (d.batchId) CAV.carrega(d.batchId);
  else $('cav-peca').innerHTML = '<div class="cav-msg">Nenhum lote com plano de corte.</div>';
};

CAV.carrega = async function (batchId) {
  const alvo = document.getElementById('cav-peca');
  alvo.innerHTML = '<div class="cav-msg">Carregando o plano do lote…</div>';
  try {
    const lote = await LOTES.batch(batchId);
    if (!lote || !lote._plans.length) { alvo.innerHTML = '<div class="cav-msg">Lote sem plano de corte.</div>'; return; }
    const plan = await LOTES.plan(lote._plans[0].id);
    const ordem = LOTES.piecesInOutputOrder(plan);
    const numero = MAQUINA_EXPORT._numerarPecas(plan);
    const machineNo = LOTES.sheetMachineNo(plan);
    const sheetById = {};
    plan._sheets.forEach(function (s) { sheetById[s.id] = s; });
    const cfg = CAV.cfg();
    const pecas = ordem.map(function (p) { return { p: p, n: numero[p.id], dest: CAV.destino(p, cfg), sh: sheetById[p.sheet_id] }; });
    if (CAV._timer) clearInterval(CAV._timer);
    CAV._s = { lote: lote, plan: plan, pecas: pecas, i: 0, tocando: false, vel: Number(document.getElementById('cav-vel').value) || 1, t: 0, machineNo: machineNo,
               grupos: CAV._grupos(plan, pecas), modo: 'sim', vivo: null };
    CAV.desenha();
    const viv = CAV.vivoSalvo();
    if (viv && viv.planId === plan.id) CAV.ligaVivo(viv);
    CAV._timer = setInterval(CAV._tick, 200);
  } catch (err) {
    console.error('[corte ao vivo]', err);
    alvo.innerHTML = '<div class="cav-msg">Não consegui carregar: ' + UI.esc(LOTES.explainError ? LOTES.explainError(err) : (err.message || err)) + '</div>';
  }
};

CAV._tick = function () {
  if (!/^#\/corte-ao-vivo/.test(location.hash) || !document.getElementById('cav')) { clearInterval(CAV._timer); CAV._timer = null; return; }
  const s = CAV._s;
  if (!s || !s.tocando || s.modo === 'vivo') return;
  s.t += 0.2 * s.vel;
  if (s.t >= CAV.cfg().segPorPeca) {
    s.t = 0;
    if (s.i >= s.pecas.length - 1) { s.tocando = false; CAV._botaoPlay(); return; }
    s.i++; CAV.desenha();
  }
};
CAV.alternaPlay = function () { if (!CAV._s) return; CAV._s.tocando = !CAV._s.tocando; CAV._s.t = 0; CAV._botaoPlay(); };
CAV._botaoPlay = function () {
  const b = document.getElementById('cav-play');
  if (b) { b.textContent = CAV._s && CAV._s.tocando ? '❚❚' : '▶'; b.classList.toggle('on', !!(CAV._s && CAV._s.tocando)); }
};
CAV.vai = function (delta) {
  const s = CAV._s;
  if (!s) return;
  if (s.modo === 'vivo') { CAV.ajustaPeca(delta); return; }
  s.i = Math.max(0, Math.min(s.pecas.length - 1, s.i + delta)); s.t = 0;
  CAV.desenha();
};

CAV.abreCfg = function () {
  const box = document.getElementById('cav-cfgbox');
  if (box.style.display !== 'none') { box.style.display = 'none'; return; }
  const c = CAV.cfg();
  const campo = function (k, rot) { return '<label>' + rot + '<input type="number" id="cav-c-' + k + '" value="' + c[k] + '"></label>'; };
  box.innerHTML = campo('grandeC', 'Grande: comprimento ≥ (mm)') + campo('grandeL', 'Grande: largura ≥ (mm)') +
    campo('margemEtq', 'Etiqueta: distância da borda (mm)') + campo('segPorPeca', 'Simulação: segundos por peça') +
    '<button id="cav-c-ok">Aplicar</button>';
  box.style.display = '';
  document.getElementById('cav-c-ok').addEventListener('click', function () {
    const n = {};
    Object.keys(CAV.CFG_PADRAO).forEach(function (k) { const v = Number(document.getElementById('cav-c-' + k).value); n[k] = v > 0 ? v : CAV.CFG_PADRAO[k]; });
    CAV.salvaCfg(n);
    box.style.display = 'none';
    if (CAV._s) { CAV._s.pecas.forEach(function (x) { x.dest = CAV.destino(x.p, n); }); CAV.desenha(); }
  });
};

/* ------------------------------------------------------------- desenho */
CAV.desenha = function () {
  const s = CAV._s;
  if (!s || !s.pecas.length) return;
  const atual = s.pecas[s.i];
  const cfg = CAV.cfg();
  const sh = atual.sh;
  const nChapa = s.machineNo[sh.id] || { n: sh.index_no, total: '?', material: sh.color_name };
  const naChapa = s.pecas.filter(function (x) { return x.sh.id === sh.id; });
  const posNaChapa = naChapa.indexOf(atual) + 1;
  document.getElementById('cav-info').innerHTML =
    (s.modo === 'vivo' && s.esperando ? '<span class="cav-esp">AGUARDANDO A 1ª PEÇA DA CHAPA · </span>' : '') +
    (s.modo === 'vivo' && s.vivoErro ? '<span style="color:#f87171">sem leitura da máquina: ' + UI.esc(s.vivoErro) + ' · </span>' : '') +
    (s.modo === 'vivo' && s.fimPlano ? '<span class="cav-esp">PLANO TERMINOU · </span>' : '') +
    UI.esc(s.lote.code) + ' · Peça <b>' + (s.i + 1) + '/' + s.pecas.length + '</b> · Chapa <b>' + nChapa.n + '/' + nChapa.total + '</b> ' +
    UI.esc(nChapa.material) + ' · ' + posNaChapa + 'ª de ' + naChapa.length + ' nesta chapa';
  document.getElementById('cav-chapa').innerHTML = CAV._svgChapa(sh, s, atual);
  document.getElementById('cav-fila').innerHTML = s.pecas.slice(s.i + 1, s.i + 7).map(function (x) {
    const D = CAV.DEST[x.dest];
    return '<div class="cav-fila-i"><i style="background:' + D.cor + '"></i><span>#' + x.n + ' ' + UI.esc(x.p.reference || '') + '</span><small>' + D.nome + '</small></div>';
  }).join('') || '<div class="cav-fila-i">Fim do lote</div>';
  // peça atual
  const p = atual.p;
  const dm = LOTES.dimsPeca(p);
  const D = CAV.DEST[atual.dest];
  document.getElementById('cav-peca').innerHTML =
    '<div class="cav-pnome">#' + atual.n + ' · ' + UI.esc(p.reference || 'Peça') + '</div>' +
    '<div class="cav-psub">' + UI.esc([p.po_name, p.module_number ? 'Mód ' + p.module_number : '', p.module_name].filter(Boolean).join(' · ')) + '</div>' +
    '<div class="cav-pmed">' + Math.round(dm.c) + ' × ' + Math.round(dm.l) + ' × ' + (Number(p.espessura_mm) || 0) + ' mm</div>' +
    '<div class="cav-desenho">' + CAV._svgPeca(p, dm, atual.dest, cfg) + '</div>' +
    '<div class="cav-etqtxt">🏷️ ' + CAV._textoEtiqueta(dm, atual.dest, cfg) + '</div>';
  // destino
  document.getElementById('cav-dest').innerHTML =
    '<div class="cav-dcard" style="background:' + D.cor + '"><div class="cav-dico">' + D.ico + '</div><div class="cav-dcart">' + D.cart + '</div><div class="cav-dnome">' + D.nome + '</div></div>' +
    (atual.dest === 'G' ? '<div class="cav-2p">👥 2 PESSOAS</div>' : '') +
    '<div class="cav-dcomo">' + D.como + '</div>' +
    '<div class="cav-h">Etiqueta que saiu agora</div><div class="cav-etqprev">' + CAV._svgEtiqueta(p, atual.n, nChapa.n) + '</div>';
  // carrinhos
  const tot = {}, feitas = {};
  s.pecas.forEach(function (x, k) { tot[x.dest] = (tot[x.dest] || 0) + 1; if (k < s.i || (k === s.i && !(s.modo === 'vivo' && s.esperando))) feitas[x.dest] = (feitas[x.dest] || 0) + 1; });
  document.getElementById('cav-carts').innerHTML = ['0', '2C', '4L', 'G'].map(function (k) {
    const C = CAV.DEST[k], t = tot[k] || 0, f = feitas[k] || 0;
    return '<div class="cav-cart' + (k === atual.dest ? ' ativo' : '') + '" style="border-top-color:' + C.cor + '"><b>' + C.cart + ' · ' + C.nome + '</b>' +
      '<div><span class="n">' + f + '</span><small> / ' + t + ' peças</small></div>' +
      '<div class="cav-cbar"><div style="width:' + (t ? Math.round(100 * f / t) : 0) + '%;background:' + C.cor + '"></div></div></div>';
  }).join('');
};

// chapa com as peças: já saiu (apagada), agora (amarela), ainda vai sair (contorno na cor do destino)
CAV._svgChapa = function (sh, s, atual) {
  const W = Number(sh.width_mm) || 2750, H = Number(sh.height_mm) || 1830;
  const idx = {};
  s.pecas.forEach(function (x, k) { idx[x.p.id] = k; });
  const r = (sh._pieces || []).map(function (p) {
    const k = idx[p.id], x = s.pecas[k];
    const cor = x ? CAV.DEST[x.dest].cor : '#666';
    const ehAtual = p.id === atual.p.id, saiu = k < s.i;
    return '<rect x="' + p.x_mm + '" y="' + p.y_mm + '" width="' + p.w_mm + '" height="' + p.h_mm + '" fill="' +
      (ehAtual ? '#fbbf24' : saiu ? '#2b313b' : cor + '55') + '" stroke="' + (ehAtual ? '#fff' : cor) + '" stroke-width="' + (ehAtual ? 14 : 5) + '"/>' +
      (Math.min(p.w_mm, p.h_mm) > 160 ? '<text x="' + (p.x_mm + p.w_mm / 2) + '" y="' + (p.y_mm + p.h_mm / 2) + '" fill="' + (ehAtual ? '#111' : saiu ? '#555' : '#e5e7eb') + '" font-size="110" font-weight="700" text-anchor="middle" dominant-baseline="middle">' + (x ? x.n : '') + '</text>' : '');
  }).join('');
  return '<svg viewBox="-20 -20 ' + (W + 40) + ' ' + (H + 40) + '"><rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#0d1014" stroke="#4b5563" stroke-width="8"/>' + r + '</svg>';
};

// peça vista de cima, lado comprido na horizontal, fitas em laranja, etiqueta em escala no lugar certo
CAV._svgPeca = function (p, dm, dest, cfg) {
  const C = dm.c, L = dm.l, m = Math.max(C, L) * 0.08;
  const e = Number(p.edge_banding) || 0;
  const fw = Math.max(C, L) * 0.012;
  const fita = '#f97316';
  let bordas = '';
  // fita desenhada POR FORA da peça (não cobre a etiqueta)
  if (e >= 2) bordas += '<rect x="0" y="' + (-fw * 1.6) + '" width="' + C + '" height="' + fw * 1.6 + '" fill="' + fita + '"/><rect x="0" y="' + L + '" width="' + C + '" height="' + fw * 1.6 + '" fill="' + fita + '"/>';
  if (e >= 4) bordas += '<rect x="' + (-fw * 1.6) + '" y="0" width="' + fw * 1.6 + '" height="' + L + '" fill="' + fita + '"/><rect x="' + C + '" y="0" width="' + fw * 1.6 + '" height="' + L + '" fill="' + fita + '"/>';
  const et = CAV._posEtiqueta(C, L, cfg);
  // anel amarelo piscando em volta da etiqueta: ela é pequena perto de peça grande
  const anel = Math.max(et.w, et.h) * 0.9 + Math.max(C, L) * 0.03;
  const etq = '<circle cx="' + (et.x + et.w / 2) + '" cy="' + (et.y + et.h / 2) + '" r="' + anel + '" fill="none" stroke="#fbbf24" stroke-width="' + fw * 0.8 + '"><animate attributeName="opacity" values="1;.25;1" dur="1s" repeatCount="indefinite"/></circle>' +
    '<g transform="translate(' + et.x + ',' + et.y + ')"><rect width="' + et.w + '" height="' + et.h + '" fill="#fff" stroke="#111" stroke-width="' + fw * 0.4 + '"/>' +
    '<rect x="' + et.w * 0.1 + '" y="' + et.h * 0.25 + '" width="' + et.w * 0.8 + '" height="' + et.h * 0.18 + '" fill="#111"/>' +
    '<rect x="' + et.w * 0.1 + '" y="' + et.h * 0.58 + '" width="' + et.w * 0.5 + '" height="' + et.h * 0.08 + '" fill="#555"/></g>';
  // seta do canto de referência (perto do operador)
  const fs = Math.max(C, L) * 0.045;
  const cotas = '<text x="' + C / 2 + '" y="' + (L + m * 0.75) + '" fill="#9ca3af" font-size="' + fs + '" text-anchor="middle">' + Math.round(C) + ' mm</text>' +
    '<text x="' + (-m * 0.35) + '" y="' + L / 2 + '" fill="#9ca3af" font-size="' + fs + '" text-anchor="middle" transform="rotate(-90 ' + (-m * 0.35) + ' ' + L / 2 + ')">' + Math.round(L) + ' mm</text>';
  const legenda = e ? '<text x="' + C + '" y="' + (-m * 0.35) + '" fill="' + fita + '" font-size="' + fs + '" text-anchor="end" font-weight="700">' + (e >= 4 ? 'FITA NOS 4 LADOS' : 'FITA NOS 2 LADOS COMPRIDOS') + '</text>'
    : '<text x="' + C + '" y="' + (-m * 0.35) + '" fill="#9ca3af" font-size="' + fs + '" text-anchor="end">SEM FITA</text>';
  return '<svg viewBox="' + (-m) + ' ' + (-m) + ' ' + (C + 2 * m) + ' ' + (L + 2 * m) + '">' +
    '<rect x="0" y="0" width="' + C + '" height="' + L + '" fill="#d6c3a5" stroke="#f3f4f6" stroke-width="' + fw * 0.5 + '"/>' +
    bordas + etq + cotas + legenda + '</svg>';
};

// etiqueta 76,2 × 50,8: no canto de baixo/esquerda (perto do operador), a `margemEtq` das bordas,
// texto no sentido do comprimento. Peça pequena demais pra margem: no centro.
CAV._posEtiqueta = function (C, L, cfg) {
  const w = 76.2, h = 50.8, mg = cfg.margemEtq;
  if (C >= w + 2 * mg && L >= h + 2 * mg) return { x: mg, y: L - mg - h, w: w, h: h, canto: true };
  return { x: Math.max(0, (C - w) / 2), y: Math.max(0, (L - h) / 2), w: Math.min(w, C), h: Math.min(h, L), canto: false };
};
CAV._textoEtiqueta = function (dm, dest, cfg) {
  const et = CAV._posEtiqueta(dm.c, dm.l, cfg);
  const base = et.canto
    ? 'Cole na <b>face de cima</b>, no <b>canto mais perto de você</b> (esquerda, embaixo), a <b>' + cfg.margemEtq / 10 + ' cm</b> das bordas, com o texto no sentido do comprimento.'
    : 'Peça pequena: cole <b>no centro</b> da face de cima, com o texto no sentido do comprimento.';
  return base + (dest === '2C' || dest === '4L' || dest === 'G' ? ' Nunca encostada na borda que leva fita.' : '');
};

// a etiqueta impressa de verdade (MAQUINA_EXPORT._buildLabelOps) em SVG
CAV._svgEtiqueta = function (p, n, nChapa) {
  try { return MAQUINA_EXPORT.opsToSvg(MAQUINA_EXPORT._buildLabelOps(p, n, nChapa)); }
  catch (e) { return '<div style="color:#111;padding:8px">#' + n + ' ' + UI.esc(p.piece_code || '') + '</div>'; }
};

/* ============================================================== AO VIVO
   Dados do monitor da seccionadora (migration 368). Só leitura. */
CAV.MAQ = 'seccionadora';
CAV.VIVO_KEY = 'legno_cav_vivo';
CAV.vivoSalvo = function () { try { return JSON.parse(localStorage.getItem(CAV.VIVO_KEY) || 'null'); } catch (e) { return null; } };
CAV.salvaVivo = function (v) { try { if (v) localStorage.setItem(CAV.VIVO_KEY, JSON.stringify(v)); else localStorage.removeItem(CAV.VIVO_KEY); } catch (e) { /* ok */ } };

// "chapa da máquina" = sequência de peças de uma chapa (ou de uma pilha, que sai junta)
CAV._grupos = function (plan, pecas) {
  let lider = {};
  try { const st = LOTES.planStacks(plan); Object.keys(st.byId || {}).forEach(function (id) { lider[id] = st.byId[id].leaderId; }); } catch (e) { lider = {}; }
  const out = [];
  let atual = null;
  pecas.forEach(function (x, k) {
    const chave = lider[x.sh.id] || x.sh.id;
    if (!atual || atual.chave !== chave) { atual = { chave: chave, sh: x.sh, ini: k, n: 0 }; out.push(atual); }
    atual.n++;
  });
  return out;
};
CAV._nomeGrupo = function (s, g, k) {
  const mn = s.machineNo[g.sh.id] || { n: g.sh.index_no, total: '?', material: g.sh.color_name };
  return (k + 1) + '. ' + (mn.material || 'material') + ' · painel ' + mn.n + '/' + mn.total + ' · ' + g.n + ' peças';
};

// faixa de status da máquina (sempre visível na tela), lida a cada 15 s
CAV.ligaMaquina = function () {
  if (CAV._maqTimer) clearInterval(CAV._maqTimer);
  const lerStatus = async function () {
    if (!/^#\/corte-ao-vivo/.test(location.hash) || !document.getElementById('cav-maq')) { clearInterval(CAV._maqTimer); CAV._maqTimer = null; return; }
    const alvo = document.getElementById('cav-maq');
    try {
      const { data, error } = await LOTES.erp().from('machine_status').select('*').eq('machine', CAV.MAQ).maybeSingle();
      if (error) throw error;
      if (!data) { alvo.innerHTML = '<span><i style="background:#6b7280"></i>Máquina ainda não mandou dados (monitor instalado? migration 368 rodada?)</span>'; return; }
      const est = data.estado || {}, cont = est.contadores || {};
      const seg = Math.max(0, Math.round((Date.now() - new Date(data.received_at).getTime()) / 1000));
      const online = seg < 90;
      const ha = seg < 90 ? seg + ' s' : Math.round(seg / 60) + ' min';
      alvo.innerHTML =
        '<span><i style="background:' + (online ? '#16a34a' : '#dc2626') + '"></i><b>Seccionadora</b> ' + (online ? 'online' : 'SEM SINAL') + ' · último contato há ' + ha + '</span>' +
        '<span>PanelSaw <b>' + UI.esc(est.panelsaw || '?') + '</b></span>' +
        '<span>Etiquetas hoje <b>' + (est.etiquetas_hoje != null ? est.etiquetas_hoje : '?') + '</b></span>' +
        '<span>Chapas concluídas (contador) <b>' + UI.esc(cont.CompleteBoardId || '?') + '</b></span>' +
        '<span>Alarmes hoje <b>' + (est.alarmes_hoje != null ? est.alarmes_hoje : '?') + '</b></span>' +
        (est.versao_monitor ? '<span>Monitor <b>' + UI.esc(est.versao_monitor) + '</b></span>' : '') +
        (est.erros && est.erros.length ? '<span style="color:#f87171">Monitor: ' + UI.esc(String(est.erros[0]).slice(0, 80)) + '</span>' : '');
    } catch (err) {
      alvo.innerHTML = '<span><i style="background:#dc2626"></i>Não consegui ler a máquina: ' + UI.esc(err.message || String(err)) + '</span>';
    }
  };
  lerStatus();
  CAV._maqTimer = setInterval(lerStatus, 5000);
};

// janela "ligar ao vivo": em qual chapa a máquina está e quantas etiquetas já saíram dela
CAV.abreVivo = function () {
  const s = CAV._s;
  const box = document.getElementById('cav-vivobox');
  if (!s) return;
  if (s.modo === 'vivo') { CAV.desligaVivo(); return; }
  if (box.style.display !== 'none') { box.style.display = 'none'; return; }
  const ops = s.grupos.map(function (g, k) { return '<option value="' + k + '"' + (k === CAV._grupoDoIndice(s.i) ? ' selected' : '') + '>' + UI.esc(CAV._nomeGrupo(s, g, k)) + '</option>'; }).join('');
  box.innerHTML = '<label>A máquina está cortando agora a chapa<select id="cav-v-g">' + ops + '</select></label>' +
    '<label>Etiquetas que JÁ saíram dela<input type="number" id="cav-v-e" value="0" min="0"></label>' +
    '<button id="cav-v-ok">Seguir a máquina</button>' +
    '<span style="color:#9ca3af;max-width:420px">Daqui pra frente a tela conta as etiquetas impressas e as chapas concluídas que o monitor manda (com o monitor em tempo real: uns 3–5 s de atraso; com o antigo: 1–2 min). Se escorregar, corrija com ◀ ▶ (peça) e ⏮ ⏭ (chapa).</span>';
  box.style.display = '';
  document.getElementById('cav-v-ok').addEventListener('click', async function () {
    const g = Number(document.getElementById('cav-v-g').value) || 0;
    const e = Math.max(0, Number(document.getElementById('cav-v-e').value) || 0);
    this.disabled = true; this.textContent = 'Ligando…';
    try {
      // âncora = último evento que a máquina já mandou (relógio DA MÁQUINA)
      const { data, error } = await LOTES.erp().from('machine_events').select('id, event_at').eq('machine', CAV.MAQ)
        .order('event_at', { ascending: false }).order('id', { ascending: false }).limit(1);
      if (error) throw error;
      const ult = (data || [])[0];
      const v = { planId: s.plan.id, batchId: s.lote.id, grupo: g, etq: e, at: ult ? ult.event_at : '1970-01-01T00:00:00Z', id: ult ? ult.id : 0 };
      CAV.salvaVivo(v);
      box.style.display = 'none';
      CAV.ligaVivo(v);
    } catch (err) {
      this.disabled = false; this.textContent = 'Seguir a máquina';
      alert('Não consegui ler os eventos da máquina: ' + (err.message || err));
    }
  });
};
CAV._grupoDoIndice = function (i) {
  const s = CAV._s; let r = 0;
  (s.grupos || []).forEach(function (g, k) { if (i >= g.ini) r = k; });
  return r;
};

CAV.ligaVivo = function (v) {
  const s = CAV._s;
  if (!s) return;
  s.modo = 'vivo'; s.vivo = v; s.tocando = false; CAV._botaoPlay();
  const tag = document.getElementById('cav-tag');
  if (tag) { tag.textContent = 'AO VIVO'; tag.classList.add('vivo'); }
  const b = document.getElementById('cav-vivo');
  if (b) { b.textContent = '■ Parar ao vivo'; b.classList.add('vivo'); }
  ['cav-cprev', 'cav-cnext'].forEach(function (id) { const el = document.getElementById(id); if (el) el.style.display = ''; });
  ['cav-play', 'cav-vel'].forEach(function (id) { const el = document.getElementById(id); if (el) el.style.display = 'none'; });
  if (CAV._vivoTimer) clearInterval(CAV._vivoTimer);
  CAV.atualizaVivo();
  CAV._vivoTimer = setInterval(CAV.atualizaVivo, 2000);
};
CAV.desligaVivo = function () {
  const s = CAV._s;
  if (CAV._vivoTimer) { clearInterval(CAV._vivoTimer); CAV._vivoTimer = null; }
  CAV.salvaVivo(null);
  if (s) { s.modo = 'sim'; s.vivo = null; s.esperando = false; s.fimPlano = false; }
  const tag = document.getElementById('cav-tag');
  if (tag) { tag.textContent = 'SIMULAÇÃO'; tag.classList.remove('vivo'); }
  const b = document.getElementById('cav-vivo');
  if (b) { b.textContent = '● Ao vivo'; b.classList.remove('vivo'); }
  ['cav-cprev', 'cav-cnext'].forEach(function (id) { const el = document.getElementById(id); if (el) el.style.display = 'none'; });
  ['cav-play', 'cav-vel'].forEach(function (id) { const el = document.getElementById(id); if (el) el.style.display = ''; });
  if (s) CAV.desenha();
};

// correção manual = nova âncora no último evento já recebido, com a chapa/peça que o operador vê
CAV._reancora = function (grupo, etq) {
  const s = CAV._s, v = s && s.vivo;
  if (!v) return;
  const ev = s.vivoEventos || [];
  const ult = ev[ev.length - 1];
  if (ult) { v.at = ult.event_at; v.id = ult.id; }
  v.grupo = Math.max(0, Math.min(s.grupos.length - 1, grupo));
  v.etq = Math.max(0, Math.min(s.grupos[v.grupo].n, etq));
  s.vivoEventos = [];
  CAV.salvaVivo(v); CAV._calculaVivo(); CAV.desenha();
};
CAV.ajustaPeca = function (d) { const s = CAV._s; if (s && s.vivo) CAV._reancora(s.vivoGrupo, (s.vivoEtq || 0) + d); };
CAV.ajustaChapa = function (d) { const s = CAV._s; if (s && s.vivo) CAV._reancora((s.vivoGrupo || 0) + d, 0); };

CAV.atualizaVivo = async function () {
  const s = CAV._s;
  if (!s || s.modo !== 'vivo' || !/^#\/corte-ao-vivo/.test(location.hash) || !document.getElementById('cav')) {
    if (CAV._vivoTimer && !document.getElementById('cav')) { clearInterval(CAV._vivoTimer); CAV._vivoTimer = null; }
    return;
  }
  const v = s.vivo;
  try {
    const { data, error } = await LOTES.erp().from('machine_events').select('id, event_at, tipo, detalhe')
      .eq('machine', CAV.MAQ).in('tipo', ['etiqueta', 'contador']).gte('event_at', v.at)
      .order('event_at', { ascending: true }).order('id', { ascending: true }).limit(5000);
    if (error) throw error;
    const t0 = new Date(v.at).getTime();
    s.vivoEventos = (data || []).filter(function (e) { const t = new Date(e.event_at).getTime(); return t > t0 || (t === t0 && e.id > v.id); });
    s.vivoErro = null;
  } catch (err) {
    s.vivoErro = err.message || String(err);
  }
  CAV._calculaVivo();
  CAV.desenha();
};

// regra da contagem (separada pra dar pra testar sem banco)
CAV._contaVivo = function (v, eventos) {
  let g = v.grupo, etq = v.etq;
  (eventos || []).forEach(function (e) {
    if (e.tipo === 'contador') {
      const m = /CompleteBoardId:\s*(\d+)\s*->\s*(\d+)/.exec(e.detalhe || '');
      if (m) {
        const a = Number(m[1]), b = Number(m[2]);
        const inc = b > a ? b - a : 0; // contador zerado (dia/plano novo) não anda chapa
        if (inc) { g += inc; etq = 0; }
      }
    } else if (e.tipo === 'etiqueta') {
      const p = /paginas=(\d+)/.exec(e.detalhe || '');
      etq += p ? Math.max(1, Number(p[1])) : 1;
    }
  });
  return { grupo: g, etq: etq };
};

CAV._calculaVivo = function () {
  const s = CAV._s, v = s && s.vivo;
  if (!v) return;
  const r = CAV._contaVivo(v, s.vivoEventos);
  s.vivoGrupo = r.grupo;
  s.fimPlano = r.grupo >= s.grupos.length;
  if (s.fimPlano) { s.i = s.pecas.length - 1; s.esperando = false; s.vivoEtq = 0; return; }
  const gr = s.grupos[r.grupo];
  const etq = Math.max(0, Math.min(gr.n, r.etq));
  s.vivoEtq = etq;
  s.esperando = etq === 0;
  s.i = gr.ini + Math.max(0, etq - 1);
};
