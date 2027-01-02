/* App do celular da fábrica (erp/celular.html) — 27/11/2026.
 *
 * Matt: "app pra celular so pra apontamento das pecas, retalhos, processos do
 * ERP. uma peca que estragou: refazer peca estragada, leio a etiqueta e ele gera
 * um plano de corte automatico e manda pra maquina, uma ou mais pecas" +
 * "apontar qualquer peca da pilha, abre o lote e cor e botao confirmar
 * laminacao" + "pouquissimos botoes, muito simples".
 *
 * 4 botões: Apontar · Refazer peça · Laminação · Retalho. Cada tela já abre a
 * câmera (código de barras Code 39 da etiqueta, PC-000123 / RET-000123).
 * Leitor: BarcodeDetector (Android/Chrome) ou ZXing carregado da internet
 * (iPhone). Leitor bluetooth/USB também funciona: ele "digita" + Enter no campo.
 *
 * Refazer: cria lote novo "Refazer · …" com cópia das peças (sem order_id — o
 * Packing do portal não conta em dobro), roda o MESMO otimizador do ERP
 * (NESTING.run + LOTES.savePlan) com o perfil padrão de parâmetros, marca o
 * plano origem='celular', põe o lote no topo da Programação e manda sozinho pra
 * máquina (29/12, CEL.refazEnviar). Se o envio falhar, o plano espera na "Fila do
 * celular" (ERP › Plano de corte — erp/js/celular-fila.js).
 * Apontar a peça refeita aponta também a original.
 * Banco: migration 355.
 */
const CEL = { tela: 'home', scan: null, ultimo: null, refazer: [], ret: null, _apCont: 0 };

CEL.esc = function (s) { return UI.esc(s); };
CEL.$ = function (id) { return document.getElementById(id); };
CEL.erp = function () { return LOTES.erp(); };
CEL.mm = function (v) { const n = Number(v) || 0; return (Math.round(n * 10) / 10).toString().replace('.', ','); };
CEL.quem = function () { return DATA.user ? (DATA.user.email || '') : ''; };
CEL.hora = function (iso) { const d = new Date(iso); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
CEL.erro = function (e) { try { return LOTES.explainError(e); } catch (x) { return String((e && e.message) || e); } };

CEL.render = function (html) { CEL.pararCamera(); document.getElementById('app').innerHTML = html; window.scrollTo(0, 0); };

CEL.topo = function (titulo) {
  return '<div class="cel-top"><button class="cel-back" onclick="CEL.home()">‹</button><h1>' + titulo + '</h1></div>';
};

/* ---------------- Início / login ---------------- */
CEL.boot = async function () {
  if (!DATA.sb()) { CEL.render('<div class="cel-msg">' + CEL.esc(DATA.connectionProblem() || 'Sem conexão.') + '</div>'); return; }
  try { await DATA.loadSession(); } catch (e) { /* sem rede: cai no login */ }
  if (!DATA.user) return CEL.login();
  if (!DATA.isEquipe) {
    return CEL.render('<div class="cel-login"><h1>Sem acesso</h1><p>Este login não é da equipe da fábrica.</p>' +
      '<button class="cel-go gray" style="width:100%;margin:16px 0" onclick="CEL.sair()">Sair</button></div>');
  }
  if (location.hash === '#financeiro' && DATA.isAdmin) { history.replaceState(null, '', location.pathname); return CEL.telaFinanceiro('avisos'); }
  if (location.hash === '#leads' && DATA.isAdmin) { history.replaceState(null, '', location.pathname); return CEL.telaLeads(); }
  if (location.hash === '#programacao') { history.replaceState(null, '', location.pathname); return CEL.telaProgramacao(); }
  CEL.home();
};

CEL.login = function (erro) {
  CEL.render('<div class="cel-login"><h1>Fábrica</h1>' +
    '<div class="cel-form" style="margin:0">' +
      '<label>E-mail<input id="lg-e" type="email" autocomplete="username"></label>' +
      '<label>Senha<input id="lg-s" type="password" autocomplete="current-password" onkeydown="if(event.key===\'Enter\')CEL.entrar(CEL.$(\'lg-b\'))"></label>' +
    '</div>' + (erro ? '<div class="cel-card err" style="margin:12px 0">' + CEL.esc(erro) + '</div>' : '') +
    '<button class="cel-go" id="lg-b" style="width:100%;margin:16px 0" onclick="CEL.entrar(this)">Entrar</button></div>');
};
CEL.entrar = async function (btn) {
  if (btn) btn.disabled = true;
  try { await DATA.signIn(CEL.$('lg-e').value.trim(), CEL.$('lg-s').value); CEL.boot(); }
  catch (e) { CEL.login('Não entrou: ' + (e.message || e)); }
};
/* sair desliga o sininho deste celular: senão quem entrar depois recebe os avisos do outro (23/12) */
CEL.sair = async function () {
  try { const s = await CEL.sinoSub(); if (s) { await DATA.sb().from('app_push_subs').delete().eq('endpoint', s.endpoint); await s.unsubscribe(); } } catch (e) { /* sai do mesmo jeito */ }
  await DATA.signOut(); CEL.login();
};

CEL.home = function () {
  CEL.tela = 'home'; CEL._religa = null;
  CEL.render('<div class="cel-top"><h1>Fábrica</h1><div class="cel-quem">' + CEL.esc(CEL.quem()) + '<br><button onclick="CEL.sair()">sair</button></div></div>' +
    '<div class="cel-home">' +
      '<button class="cel-big c-ap" onclick="CEL.telaApontar()"><span>✓</span>Apontar peça</button>' +
      '<button class="cel-big c-rf" onclick="CEL.telaRefazer()"><span>↻</span>Refazer peça</button>' +
      '<button class="cel-big c-lm" onclick="CEL.telaLaminacao()"><span>▤</span>Laminação</button>' +
      '<button class="cel-big c-rt" onclick="CEL.telaRetalho()"><span>▭</span>Retalho</button>' +
      '<button class="cel-big c-bp" onclick="CEL.telaBuscar()"><span>⌕</span>Buscar no projeto</button>' +
      '<button class="cel-big c-cl" onclick="CEL.telaColeta()"><span>🚚</span>Coleta</button>' +
      '<button class="cel-big c-rc" onclick="CEL.telaRecebimento()"><span>📦</span>Recebimento</button>' +
      '<button class="cel-big c-pg" onclick="CEL.telaProgramacao()"><span>☰</span>Programação<b id="pg-badge" class="cel-badge" style="display:none"></b></button>' +
      '<button class="cel-big c-cp" onclick="CEL.telaControle()"><span>📈</span>Controle de produção</button>' +
      '<button class="cel-big c-et" onclick="CEL.telaEtiqueta()"><span>🏷</span>Reimprimir etiqueta</button>' +
      (DATA.isAdmin ? '<button class="cel-big c-fin" onclick="CEL.telaFinanceiro()"><span>💵</span>Financeiro<b id="fin-badge" class="cel-badge" style="display:none"></b></button>' : '') +
      (DATA.isAdmin ? '<button class="cel-big c-dia" onclick="CEL.telaDia()"><span>📊</span>Acompanhamento</button>' : '') +
      (DATA.isAdmin ? '<button class="cel-big c-ld" onclick="CEL.telaLeads()"><span>🔔</span>Leads<b id="ld-badge" class="cel-badge" style="display:none"></b></button>' : '') +
    '</div>');
  if (DATA.isAdmin) { CEL.leadsBadge(); CEL.finBadge(); }
  CEL.pgBadge();
};

/* ---------------- Câmera / leitor ---------------- */
CEL.leitorHtml = function () {
  return '<div class="cel-cam" onclick="CEL.alternaTrava()"><video id="cel-video" playsinline muted></video><div class="mira"></div><div class="dica" id="cel-dica"></div><div class="camerr" id="cel-camerr" style="display:none"></div></div>' +
    '<div class="cel-dig"><input id="cel-cod" placeholder="ou digite o código" autocapitalize="characters" autocomplete="off" ' +
      'onkeydown="if(event.key===\'Enter\'){CEL.digitado();}"><button onclick="CEL.digitado()">OK</button></div>';
};
CEL.digitado = function () {
  const el = CEL.$('cel-cod'); if (!el) return;
  const v = el.value; el.value = '';
  if (v.trim()) CEL.lido(v, true);
};
/* "pc-930", "PC000930", "*PC-000930*" → "PC-000930" */
CEL.normaliza = function (raw) {
  let s = String(raw || '').toUpperCase().replace(/\s+/g, '').replace(/^\*|\*$/g, '');
  const m = s.match(/^(PC|RET|FE)-?(\d{1,9})$/);
  if (m) s = m[1] + '-' + m[2].padStart(6, '0');
  return s;
};
CEL.lido = function (raw, manual) {
  const code = CEL.normaliza(raw);
  if (!code) return;
  const agora = Date.now();
  // mesma etiqueta parada na frente da câmera não conta de novo
  if (!manual && CEL.ultimo && CEL.ultimo.code === code && agora - CEL.ultimo.t < 3000) { CEL.ultimo.t = agora; return; }
  CEL.ultimo = { code: code, t: agora };
  try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {}
  CEL.bip();
  if (CEL.onCodigo) CEL.onCodigo(code);
};
CEL.bip = function () {
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    CEL._ac = CEL._ac || new C();
    const o = CEL._ac.createOscillator(), g = CEL._ac.createGain();
    o.frequency.value = 1500; g.gain.value = 0.08; o.connect(g); g.connect(CEL._ac.destination);
    o.start(); o.stop(CEL._ac.currentTime + 0.08);
  } catch (e) {}
};
CEL.carregaZxing = function () {
  if (window.ZXing) return Promise.resolve();
  if (CEL._zx) return CEL._zx;
  CEL._zx = new Promise(function (ok, ruim) {
    const s = document.createElement('script');
    s.src = 'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js';
    s.onload = ok; s.onerror = function () { CEL._zx = null; ruim(new Error('não carregou o leitor de código de barras')); };
    document.head.appendChild(s);
  });
  return CEL._zx;
};
/* TRAVAR A IMAGEM (27/11, Matt: "melhor clicar pra travar a imagem, porque
   conforme mexe o celular ele vai se perdendo. aperta na tela e ele trava,
   depois aperta e libera"). Ao vivo continua lendo sozinho; tocar na imagem
   congela o quadro (video.pause) e procura o código NESSA foto parada, com mais
   tentativas (quadro inteiro, faixa do meio e girado 90°). Toque de novo solta. */
CEL.ligarCamera = async function (onCodigo) {
  CEL.onCodigo = onCodigo;
  const video = CEL.$('cel-video');
  const erro = function (t) { const e = CEL.$('cel-camerr'); if (e) { e.style.display = 'flex'; e.textContent = t; } };
  if (!video) return;
  CEL.dicaCam('Aponte pra etiqueta — toque pra travar a imagem');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { erro('Câmera indisponível neste navegador. Digite o código abaixo.'); return; }
  const token = { video: video, frozen: false }; CEL.scan = token;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    if (CEL.scan !== token) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
    token.stream = stream;
    video.srcObject = stream;
    await video.play();
    token.det = await CEL.detectorNativo();
    if (!token.det) { await CEL.carregaZxing(); token.zx = CEL.leitorZxing(); }
    if (CEL.scan !== token) return;
    const loop = async function () {
      if (CEL.scan !== token) return;
      if (!token.frozen && !token.busy) {
        try {
          const raw = token.det ? await CEL.lerNativo(token.det, video) : CEL.lerZxing(token.zx, video, false);
          if (raw && !token.frozen) CEL.lido(raw);
        } catch (e) {}
      }
      setTimeout(loop, token.det ? 180 : 220);
    };
    loop();
  } catch (e) {
    erro(/Permission|NotAllowed/i.test(String(e && (e.name || e.message))) ? 'Libere a câmera pra esta página. Ou digite o código abaixo.' : 'Não abriu a câmera: ' + (e.message || e) + '. Digite o código abaixo.');
  }
};

CEL.detectorNativo = async function () {
  if (!('BarcodeDetector' in window)) return null;
  try {
    const fmts = await window.BarcodeDetector.getSupportedFormats();
    if (fmts.indexOf('code_39') < 0) return null;
    return new window.BarcodeDetector({ formats: ['code_39', 'code_128', 'qr_code'].filter(function (f) { return fmts.indexOf(f) >= 0; }) });
  } catch (e) { return null; }
};
CEL.lerNativo = async function (det, fonte) {
  const r = await det.detect(fonte);
  return r && r.length ? r[0].rawValue : null;
};
CEL.leitorZxing = function () {
  const Z = window.ZXing;
  const hints = new Map();
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.QR_CODE]);
  hints.set(Z.DecodeHintType.TRY_HARDER, true);
  const reader = new Z.MultiFormatReader(); reader.setHints(hints);
  return reader;
};
/* fonte = video ou canvas. faixaToda=false: só a faixa do meio (mira), mais
   rápido ao vivo. */
CEL.lerZxing = function (reader, fonte, faixaToda, girar) {
  const Z = window.ZXing;
  const vw = fonte.videoWidth || fonte.width, vh = fonte.videoHeight || fonte.height;
  if (!vw || !vh) return null;
  const y0 = faixaToda ? 0 : vh * 0.3, sh = faixaToda ? vh : vh * 0.4;
  const esc = Math.min(1, 1200 / vw);
  let cw = Math.round(vw * esc), ch = Math.round(sh * esc);
  const c = CEL._cv || (CEL._cv = document.createElement('canvas'));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (girar) { c.width = ch; c.height = cw; ctx.save(); ctx.translate(ch, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(fonte, 0, y0, vw, sh, 0, 0, cw, ch); ctx.restore(); }
  else { c.width = cw; c.height = ch; ctx.drawImage(fonte, 0, y0, vw, sh, 0, 0, cw, ch); }
  try {
    const res = reader.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(c))));
    return res ? res.getText() : null;
  } catch (e) { return null; }
};

/* Procura com calma num quadro parado: nativo no quadro inteiro; senão ZXing
   (quadro inteiro, faixa do meio, girado). */
CEL.lerQuadroParado = async function (token) {
  const v = token.video;
  const c = document.createElement('canvas');
  c.width = v.videoWidth; c.height = v.videoHeight;
  c.getContext('2d').drawImage(v, 0, 0);
  if (token.det) { try { const r = await CEL.lerNativo(token.det, c); if (r) return r; } catch (e) {} }
  try { await CEL.carregaZxing(); } catch (e) { return null; }
  token.zx = token.zx || CEL.leitorZxing();
  return CEL.lerZxing(token.zx, c, true, false) || CEL.lerZxing(token.zx, c, false, false) ||
         CEL.lerZxing(token.zx, c, true, true);
};

CEL.dicaCam = function (t, cls) {
  const d = CEL.$('cel-dica'); if (!d) return;
  d.textContent = t; d.className = 'dica' + (cls ? ' ' + cls : '');
};

CEL.alternaTrava = async function () {
  const t = CEL.scan; if (!t || !t.stream) return;
  if (t.frozen) {
    t.frozen = false;
    try { await t.video.play(); } catch (e) {}
    CEL.dicaCam('Aponte pra etiqueta — toque pra travar a imagem');
    return;
  }
  t.frozen = true; t.busy = true;
  t.video.pause();
  CEL.dicaCam('Travada · lendo…', 'trava');
  let raw = null;
  try { raw = await CEL.lerQuadroParado(t); } catch (e) {}
  t.busy = false;
  if (CEL.scan !== t || !t.frozen) return;
  if (raw) { CEL.dicaCam('Travada · lido ✓ — toque pra soltar', 'trava ok'); CEL.lido(raw, true); }
  else { CEL.dicaCam('Não achei o código nessa imagem — toque pra soltar e tente de novo', 'trava ruim'); try { if (navigator.vibrate) navigator.vibrate([40, 60, 40]); } catch (e) {} }
};

CEL.pararCamera = function () {
  const t = CEL.scan; CEL.scan = null; CEL.onCodigo = null;
  if (t && t.stream) t.stream.getTracks().forEach(function (x) { x.stop(); });
};
document.addEventListener('visibilitychange', function () {
  if (document.hidden) { const r = CEL._religa; CEL.pararCamera(); CEL._religa = r; }
  else if (CEL._religa && CEL.$('cel-video')) CEL._religa();
});

/* ---------------- Busca da peça pela etiqueta ---------------- */
/* Devolve { cpp, plan, bp, batch, unit } ou lança Error com texto pro operador. */
CEL.peca = async function (code) {
  if (!/^PC-/.test(code)) throw new Error(code + ' não é etiqueta de peça (PC-…).');
  const erp = CEL.erp();
  const { data: cpp, error } = await erp.from('cut_plan_pieces').select('*').eq('piece_code', code).maybeSingle();
  if (error) throw error;
  if (!cpp) throw new Error('Etiqueta ' + code + ' não existe em nenhum plano.');
  const [pl, irmas] = await Promise.all([
    erp.from('cut_plans').select('id, code, batch_id, status').eq('id', cpp.plan_id).maybeSingle(),
    cpp.batch_piece_id ? erp.from('cut_plan_pieces').select('piece_code').eq('plan_id', cpp.plan_id).eq('batch_piece_id', cpp.batch_piece_id) : Promise.resolve({ data: [] })
  ]);
  if (pl.error) throw pl.error;
  const plan = pl.data;
  const [bpR, btR] = await Promise.all([
    cpp.batch_piece_id ? erp.from('batch_pieces').select('*').eq('id', cpp.batch_piece_id).maybeSingle() : Promise.resolve({ data: null }),
    plan ? erp.from('batches').select('id, code, name').eq('id', plan.batch_id).maybeSingle() : Promise.resolve({ data: null })
  ]);
  // N etiquetas da mesma linha = unidades 1..N em ordem de código (igual ao Apontar do ERP)
  const cods = (irmas.data || []).map(function (r) { return r.piece_code; }).sort();
  const unit = Math.max(1, cods.indexOf(code) + 1);
  return { cpp: cpp, plan: plan, bp: bpR.data || null, batch: btR.data || null, unit: unit };
};
CEL.descPeca = function (p) {
  const c = p.cpp;
  return '<div class="s"><b>' + CEL.esc(c.reference || c.label || 'Peça') + '</b>' +
    (c.module_name || c.client_name ? ' — ' + CEL.esc([c.module_name, c.client_name].filter(Boolean).join(' · ')) : '') + '</div>' +
    '<div class="k">' + CEL.esc(c.piece_code) + ' · ' + CEL.mm(p.bp ? p.bp.comprimento_mm : c.w_mm) + ' × ' + CEL.mm(p.bp ? p.bp.largura_mm : c.h_mm) +
      ' · ' + CEL.esc(c.color_name || '') + ' ' + CEL.mm(c.espessura_mm) + ' mm' + (p.batch ? ' · lote ' + CEL.esc(p.batch.code) : '') + '</div>';
};
CEL.card = function (id, tipo, html) { const el = CEL.$(id); if (el) { el.className = 'cel-card ' + (tipo || ''); el.innerHTML = html; el.style.display = ''; } };

/* ---------------- 1) Apontar ---------------- */
CEL.telaApontar = function () {
  CEL.tela = 'apontar';
  CEL.render(CEL.topo('Apontar peça') + CEL.leitorHtml() + '<div id="ap-res" class="cel-card" style="display:none"></div>' +
    '<div class="cel-msg" id="ap-cont">' + (CEL._apCont ? CEL._apCont + ' peça(s) apontada(s) agora.' : 'Leia a etiqueta da peça.') + '</div>');
  CEL._religa = function () { CEL.ligarCamera(CEL.aponta); };
  CEL._religa();
};
CEL.aponta = async function (code) {
  if (/^FE-?\d{3,}$/i.test(String(code || '').trim())) return CEL.apontaFerragem(String(code).trim().toUpperCase());
  CEL.card('ap-res', '', '<div class="s">Procurando ' + CEL.esc(code) + '…</div>');
  try {
    const p = await CEL.peca(code);
    if (!p.bp) throw new Error('A peça ' + code + ' não está ligada a nenhuma linha do lote.');
    if ((await CEL.retDaPeca([code]))[code]) throw new Error('Esta peça estragou e virou retalho. Aponte a peça nova, com a etiqueta nova.');
    const erp = CEL.erp();
    const reg = { batch_id: p.bp.batch_id, batch_piece_id: p.bp.id, unit_idx: p.unit, order_id: p.bp.order_id || null, piece_code: code, scanned_by_name: CEL.quem() };
    const { data, error } = await erp.from('piece_scans').insert(reg).select('id, scanned_at, batch_piece_id, piece_code').maybeSingle();
    let ja = null;
    if (error) {
      if (error.code !== '23505') throw error;
      const r = await erp.from('piece_scans').select('scanned_at, scanned_by_name').eq('batch_piece_id', p.bp.id).eq('unit_idx', p.unit).maybeSingle();
      ja = r.data || {};
    }
    // peça refeita: aponta também a original (é ela que o pedido espera)
    let orig = '';
    const rw = await erp.from('piece_rework').select('*').eq('new_batch_piece_id', p.bp.id).limit(50);
    if (!rw.error && rw.data && rw.data.length) {
      const r0 = rw.data[Math.min(rw.data.length, p.unit) - 1];
      if (r0 && r0.orig_batch_piece_id && r0.orig_batch_id) {
        const ro = await erp.from('piece_scans').insert({ batch_id: r0.orig_batch_id, batch_piece_id: r0.orig_batch_piece_id, unit_idx: r0.orig_unit_idx || 1,
          order_id: r0.order_id, piece_code: code, scanned_by_name: CEL.quem() });
        if (!ro.error || ro.error.code === '23505') orig = '<div class="k">Substitui a ' + CEL.esc(r0.orig_piece_code || '') + ' (peça estragada).</div>';
      }
    }
    if (ja) {
      CEL.card('ap-res', 'warn', '<div class="t">⚠ Já estava apontada</div>' + CEL.descPeca(p) +
        '<div class="k">' + (ja.scanned_at ? CEL.hora(ja.scanned_at) : '') + (ja.scanned_by_name ? ' · ' + CEL.esc(ja.scanned_by_name) : '') + '</div>' + orig);
      return;
    }
    CEL._apCont++;
    CEL.card('ap-res', 'ok', '<div class="t">✓ Apontada</div>' + CEL.descPeca(p) + orig +
      '<button class="cel-link" style="margin:8px 0 0" onclick="CEL.desfazApont(\'' + data.id + '\')">desfazer</button>');
    const c = CEL.$('ap-cont'); if (c) c.textContent = CEL._apCont + ' peça(s) apontada(s) agora.';
  } catch (e) {
    CEL.card('ap-res', 'err', '<div class="t">✕ ' + CEL.esc(code) + '</div><div class="s">' + CEL.esc(CEL.erro(e)) + '</div>');
  }
};
/* FERRAGEM / ITEM ESPECIAL (15/12, migration 419): FE-000123 = a linha do
   checklist (ex.: 8 dobradiças). Cada leitura aponta a próxima unidade. */
CEL.apontaFerragem = async function (code) {
  CEL.card('ap-res', '', '<div class="s">Procurando ' + CEL.esc(code) + '…</div>');
  try {
    const n = parseInt(code.replace(/\D/g, ''), 10);
    const erp = CEL.erp();
    const { data: h, error } = await erp.from('batch_hardware').select('*').eq('code_num', n).maybeSingle();
    if (error) throw error;
    if (!h) throw new Error('O código ' + code + ' não existe em nenhum lote.');
    const r = await erp.from('hardware_scans').select('unit_idx').eq('hardware_id', h.id);
    if (r.error) throw r.error;
    const feitos = new Set((r.data || []).map(function (x) { return x.unit_idx; }));
    let idx = 0; for (let i = 1; i <= h.quantity; i++) { if (!feitos.has(i)) { idx = i; break; } }
    const desc = '<div class="s"><b>' + CEL.esc(h.name) + '</b></div><div class="k">' + CEL.esc(code) + (h.qty_text ? ' · ' + CEL.esc(h.qty_text) : '') + '</div>';
    if (!idx) { CEL.card('ap-res', 'warn', '<div class="t">⚠ Já está completo (' + h.quantity + '/' + h.quantity + ')</div>' + desc); return; }
    const ins = await erp.from('hardware_scans').insert({ hardware_id: h.id, batch_id: h.batch_id, order_id: h.order_id, unit_idx: idx, scanned_by_name: CEL.quem() }).select('id').maybeSingle();
    if (ins.error) throw ins.error;
    CEL._apCont++;
    CEL.card('ap-res', 'ok', '<div class="t">✓ Apontado ' + idx + '/' + h.quantity + '</div>' + desc +
      '<button class="cel-link" style="margin:8px 0 0" onclick="CEL.desfazFerragem(\'' + ins.data.id + '\')">desfazer</button>');
    const c = CEL.$('ap-cont'); if (c) c.textContent = CEL._apCont + ' item(ns) apontado(s) agora.';
  } catch (e) {
    CEL.card('ap-res', 'err', '<div class="t">✕ ' + CEL.esc(code) + '</div><div class="s">' + CEL.esc(CEL.erro(e)) + '</div>');
  }
};
CEL.desfazFerragem = async function (id) {
  const { error } = await CEL.erp().from('hardware_scans').delete().eq('id', id);
  if (error) { CEL.card('ap-res', 'err', '<div class="s">Não desfez: ' + CEL.esc(error.message) + '</div>'); return; }
  CEL._apCont = Math.max(0, CEL._apCont - 1);
  CEL.card('ap-res', '', '<div class="s">Apontamento desfeito.</div>');
};
CEL.desfazApont = async function (id) {
  const { data: apagou, error } = await CEL.erp().from('piece_scans').delete().eq('id', id).select('batch_piece_id, piece_code');
  if (!error) try { await LOTES.desapontaOriginal((apagou || [])[0]); } catch (e) { console.warn('[apontar] original', e); }
  if (error) { CEL.card('ap-res', 'err', '<div class="s">Não desfez: ' + CEL.esc(error.message) + '</div>'); return; }
  CEL._apCont = Math.max(0, CEL._apCont - 1);
  CEL.ultimo = null;
  CEL.card('ap-res', '', '<div class="s">Apontamento desfeito.</div>');
  const c = CEL.$('ap-cont'); if (c) c.textContent = CEL._apCont + ' peça(s) apontada(s) agora.';
};

/* ---------------- 2) Refazer peça ---------------- */
CEL.MOTIVOS = ['Peça quebrada', 'Mancha de melamina', 'Fora do tamanho', 'Peça riscada', 'Fita', 'Furação', 'Outro'];   // 29/12: os 4 primeiros são os principais
CEL.telaRefazer = function (volta) {
  CEL.tela = 'refazer';
  if (volta !== true) CEL.refazer = [];
  CEL.render(CEL.topo('Refazer peça') + '<div id="rf-na"></div>' + CEL.leitorHtml() + '<div id="rf-res" class="cel-card" style="display:none"></div>' +
    '<div id="rf-lista"></div>');
  CEL._religa = function () { CEL.ligarCamera(CEL.refazAdd); };
  CEL._religa();
  CEL.refazLista();
  CEL.refazEsperaCarrega();
  CEL.rfMaqCarrega();
};
/* NA MÁQUINA (29/12, Matt: "enquanto ela não cortar ele fica pendente, na máquina tal,
   e embaixo pode fazer mais um lote; some quando tiver cortado"). Todo celular vê.
   Cortado = plano ou envio 'cortado' (vigia das etiquetas, MAQD.fechaPlanos, a cada
   2 min). Peça única às vezes a máquina não confirma: daí o botão "Já cortou". */
CEL.rfMaqCarrega = async function () {
  if (CEL.tela !== 'refazer') return;
  try {
    const erp = CEL.erp(), ck = function (r) { if (r.error) throw r.error; return r.data || []; };
    const rw = ck(await erp.from('piece_rework').select('new_plan_id, orig_piece_code').not('new_plan_id', 'is', null).gte('created_at', new Date(Date.now() - 14 * 86400000).toISOString()).limit(500));
    const ids = Array.from(new Set(rw.map(function (r) { return r.new_plan_id; })));
    let h = '';
    if (ids.length) {
      const q = await Promise.all([
        erp.from('cut_plans').select('id, code, status, created_at').in('id', ids).eq('origem', 'celular').order('created_at'),
        erp.from('machine_jobs').select('plan_id, status, cut_status, sheets_cut, sheets_total, created_at').eq('machine', 'seccionadora').in('plan_id', ids).neq('status', 'cancelado').order('created_at', { ascending: false })
      ]);
      const jobs = ck(q[1]);
      h = ck(q[0]).filter(function (p) { return p.status !== 'cortado' && p.status !== 'cancelado'; }).map(function (p) {
        const j = jobs.find(function (x) { return x.plan_id === p.id; });
        if (j && j.cut_status === 'cortado') return '';
        const pc = rw.filter(function (r) { return r.new_plan_id === p.id; }).map(function (r) { return r.orig_piece_code; });
        const na = j && j.status === 'na_maquina';
        const st = na ? (j.cut_status === 'cortando' ? 'Cortando na seccionadora, ' + (j.sheets_cut || 0) + ' de ' + (j.sheets_total || '?') : '✓ Na seccionadora, falta cortar')
          : j && j.status !== 'erro' ? 'Enviado, esperando a seccionadora pegar' : '⚠ Não chegou na máquina';
        return '<div class="cel-card ' + (na ? 'ok' : j && j.status !== 'erro' ? 'warn' : 'err') + '"><div class="s"><b>' + st + '</b></div><div class="k">' + CEL.esc(p.code || '') + ' · ' + pc.length + (pc.length > 1 ? ' peças: ' : ' peça: ') + CEL.esc(pc.join(', ')) + '</div>' +
          (na ? '<button class="cel-link" style="margin:6px 0 0;padding:4px 0" onclick="CEL.rfJaCortou(\'' + p.id + '\')">Já cortou</button>'
            : !j || j.status === 'erro' ? '<button class="cel-link" style="margin:6px 0 0;padding:4px 0" onclick="CEL.rfManda(\'' + p.id + '\',\'' + CEL.esc(p.code || '') + '\')">Mandar de novo</button>' : '') + '</div>';
      }).join('');
    }
    const el = CEL.$('rf-na'); if (el && el._h !== h) { el._h = h; el.innerHTML = h; }
  } catch (e) { console.warn('[refazer] na máquina', e); }
};
CEL.rfManda = function (planId, code) { CEL.pararCamera(); CEL._religa = null; CEL.rfEnvio = { planId: planId, resumo: 'Plano ' + CEL.esc(code) }; return CEL.refazEnviar(); };
CEL.rfJaCortou = async function (planId) {
  if (!confirm('A seccionadora já cortou este lote?')) return;
  try { await LOTES.setPlanStatus(planId, 'cortado'); } catch (e) { CEL.card('rf-res', 'err', '<div class="s">' + CEL.esc(CEL.erro(e)) + '</div>'); }
  CEL.rfMaqCarrega();
};
setInterval(function () { if (CEL.tela === 'refazer' && !document.hidden) CEL.rfMaqCarrega(); }, 10000);
/* ESPERANDO (29/12, Matt: "se for precisar pegar chapa nova eu espero até o final do
   processo pra ver se não vai ter mais nenhum e fazer uma vez só"): fica no banco,
   piece_rework sem lote novo (new_batch_id vazio), então todo celular enxerga. */
CEL.refazEsperaCarrega = async function () {
  const { data, error } = await CEL.erp().from('piece_rework').select('id, orig_piece_code, reason, created_at, created_by_name').is('new_batch_id', null).order('created_at').limit(100);
  if (error) { console.warn('[refazer] espera', error); return; }
  let ret = {}; try { ret = await CEL.retDaPeca((data || []).map(function (w) { return w.orig_piece_code; })); } catch (e) { console.warn('[refazer] retalho da espera', e); }
  CEL.rfEspera = (data || []).map(function (w) { w._ret = ret[w.orig_piece_code] || null; return w; });
  if (CEL.tela === 'refazer') CEL.refazLista();
  CEL.refazEsperaVe();
};
CEL.refazEsperaHtml = function () {
  const l = (CEL.rfEspera || []).filter(function (w) { return !CEL.refazer.some(function (p) { return p.cpp.piece_code === w.orig_piece_code; }); });
  if (!l.length) return '';
  return '<div class="cel-card warn"><div class="s"><b>Esperando pra refazer: ' + l.length + '</b></div>' + l.map(function (w) {
      return '<div class="k rf-esp">' + CEL.esc(w.orig_piece_code) + ' · ' + CEL.esc(w.reason || '') + ' · ' + CEL.hora(w.created_at) + ' <button onclick="CEL.refazEsperaTira(\'' + w.id + '\')">tirar</button>' +
        (w._ret ? '<br>✓ No estoque de retalhos: ' + CEL.mm(w._ret.width_mm) + ' × ' + CEL.mm(w._ret.height_mm) : '') + '</div>';
    }).join('') + (CEL.rfEspVe && CEL.rfEspVe.sig === CEL.rfEspera.map(function (w) { return w.id; }).join() ? '<div class="rf-ve">' + CEL.rfEspVe.html + '</div>' : '') +
    '<button class="cel-go gray" style="width:100%;margin:10px 0 0;font-size:18px;padding:14px" onclick="CEL.refazJunta(this)">Juntar com esta lista</button></div>';
};
CEL.refazEsperaTira = async function (id) {
  if (!confirm('Tirar da espera? Esta peça não vai ser refeita.')) return;
  const { data, error } = await CEL.erp().from('piece_rework').delete().eq('id', id).is('new_batch_id', null).select('id');
  if (error || !(data || []).length) CEL.card('rf-res', 'err', '<div class="s">Não consegui tirar' + (error ? ': ' + CEL.esc(CEL.erro(error)) : '. Ela pode já ter sido enviada.') + '</div>');
  CEL.refazEsperaCarrega();
};
CEL.refazJunta = async function (btn) {
  btn.disabled = true; btn.textContent = 'Juntando…';
  for (const w of (CEL.rfEspera || []).slice()) await CEL.refazAdd(w.orig_piece_code);
};
CEL.refazAdd = async function (code) {
  if (CEL.refazer.some(function (x) { return x.cpp.piece_code === code; })) { CEL.card('rf-res', 'warn', '<div class="s">' + CEL.esc(code) + ' já está na lista.</div>'); return; }
  CEL.card('rf-res', '', '<div class="s">Procurando ' + CEL.esc(code) + '…</div>');
  try {
    const p = await CEL.peca(code);
    if (!p.bp) throw new Error('Essa etiqueta não tem a peça do lote ligada — refaça pelo ERP.');
    if (p.bp.duplado_role || p.cpp.duplado_code) throw new Error('Painel 1 1/2" duplado tem corte especial: refaça pelo ERP.');
    const ja = await CEL.erp().from('piece_rework').select('id, created_at, reason, new_batch_id').eq('orig_piece_code', code).order('created_at', { ascending: false }).limit(20);
    if (ja.error) throw ja.error;
    const esp = ja.data.find(function (x) { return !x.new_batch_id; }), foi = ja.data.find(function (x) { return x.new_batch_id; });
    if (esp) { p._rwId = esp.id; p._motivo = esp.reason || ''; }
    /* 30/12 (Matt lançou a mesma peça duas vezes e o retalho entrou em dobro): refazer
       de novo a mesma etiqueta só com um "sim" (a peça nova tem etiqueta própria). */
    if (foi) {
      const bt = await CEL.erp().from('batches').select('code').eq('id', foi.new_batch_id).maybeSingle();
      if (bt.data && !confirm('ESTA PEÇA JÁ FOI MANDADA REFAZER em ' + CEL.hora(foi.created_at) + ', no lote ' + bt.data.code + '.\n\nSe mandar de novo, ela sai duas vezes. Se a peça NOVA também estragou, cancele e leia a etiqueta nova.\n\nMandar outra igual mesmo assim?')) {
        CEL.card('rf-res', 'warn', '<div class="t">Já está sendo refeita</div><div class="s">' + CEL.esc(code) + ' · lote ' + CEL.esc(bt.data.code) + '. Não entrou na lista.</div>'); return;
      }
      p._ja = foi.created_at;
    }
    p._jaIds = ja.data.filter(function (x) { return x.new_batch_id; }).map(function (x) { return x.id; });
    const ret = (await CEL.retDaPeca([code]))[code];   // já virou retalho: não entra duas vezes
    if (ret) { p._retId = ret.id; p._retCode = ret.code; }
    if (CEL.refazer.some(function (x) { return x.cpp.piece_code === code; })) return;
    CEL.refazer.push(p);
    CEL.$('rf-res').style.display = 'none';
    CEL.refazLista();
  } catch (e) {
    CEL.card('rf-res', 'err', '<div class="t">✕ ' + CEL.esc(code) + '</div><div class="s">' + CEL.esc(CEL.erro(e)) + '</div>');
  }
};
CEL.refazLista = function () {
  const el = CEL.$('rf-lista'); if (!el) return;
  const n = CEL.refazer.length;
  if (!n) { el.innerHTML = '<div class="cel-msg">Leia a etiqueta da peça estragada. Pode ler várias.</div>' + CEL.refazEsperaHtml(); return; }
  // 29/12 (Matt: "quero botar um motivo por peça"): cada peça com o seu
  const falta = CEL.refazer.filter(function (p) { return !p._motivo; }).length;
  el.innerHTML = CEL.refazer.map(function (p, i) {
      const c = p.cpp;
      return '<div class="cel-card rf-pc"><div class="cel-item"><div><b>' + CEL.esc(c.reference || 'Peça') + '</b><small>' + CEL.esc(c.piece_code) + ' · ' +
        CEL.mm(p.bp.comprimento_mm) + '×' + CEL.mm(p.bp.largura_mm) + ' · ' + CEL.esc(c.color_name || '') + '</small>' +
        (p._ja ? '<small class="rf-ja">⚠ Já mandaram refazer em ' + CEL.hora(p._ja) + '</small>' : '') + '</div>' +
        '<button onclick="CEL.refazTira(' + i + ')">×</button></div>' +
        '<div class="cel-chips">' + CEL.MOTIVOS.map(function (m, k) {
          return '<button class="cel-chip' + (p._motivo === m ? ' on' : '') + '" onclick="CEL.refazMotivo(' + i + ',' + k + ')">' + m + '</button>';
        }).join('') + '</div></div>';
    }).join('') +
    '<button class="cel-go red" ' + (falta ? 'disabled' : '') + ' onclick="CEL.rfPerg=false;CEL.refazPrevia(this)">Refazer ' + n + ' peça' + (n > 1 ? 's' : '') + '</button>' +
    (falta ? '<div class="cel-msg" style="text-align:center">' + (n === 1 ? 'Escolha o motivo.' : 'Escolha o motivo de cada peça. Falta' + (falta > 1 ? 'm ' : ' ') + falta + '.') + '</div>' : '') + CEL.refazEsperaHtml();
};
CEL.refazMotivo = function (i, k) { CEL.refazer[i]._motivo = CEL.MOTIVOS[k]; CEL.refazLista(); };
CEL.refazTira = function (i) { CEL.refazer.splice(i, 1); CEL.refazLista(); };

/* Perfil padrão de parâmetros do plano (ERP › Parâmetros de corte), no mesmo
   formato do LOTES_UI.readParams da tela de gerar plano. */
CEL.paramsPadrao = async function () {
  const lista = await LOTES.params().catch(function () { return []; });
  const row = lista.find(function (p) { return p.is_default; }) || lista[0] || {};
  const num = function (v, d) { const n = Number(v); return (v == null || v === '' || isNaN(n)) ? d : n; };
  return {
    id: row.id || null, name: row.name || 'Padrão',
    kerf_mm: num(row.kerf_mm, 4),
    trim_left_mm: num(row.trim_left_mm, 10), trim_right_mm: num(row.trim_right_mm, 10),
    trim_top_mm: num(row.trim_top_mm, 10), trim_bottom_mm: num(row.trim_bottom_mm, 10),
    trim_retalho_mm: num(row.trim_retalho_mm, NESTING.RETALHO_TRIM_DEFAULT_MM),
    min_offcut_width_mm: num(row.min_offcut_width_mm, 300), min_offcut_height_mm: num(row.min_offcut_height_mm, 100),
    offcut_priority: row.offcut_priority || 'menor_primeiro',
    strategy: row.strategy || 'guilhotina', first_cut: row.first_cut || 'auto',
    stack_mode: row.stack_mode || 'material', deep_search: false, offcut_big_m2: num(row.offcut_big_m2, 1),
    allow_rotation: row.allow_rotation != null ? !!row.allow_rotation : false,
    respect_grain: row.respect_grain != null ? !!row.respect_grain : true,
    use_offcuts: row.use_offcuts != null ? !!row.use_offcuts : true,
    label_prefix: row.label_prefix || 'PC'
  };
};

/* 29/12 (Matt: "já que a peça tá morta, pergunta se dá pra usar como retalho…
   muitas vezes quebra uma grande e uma pequena, já tira a pequena da grande").
   Começa tudo em "Não". A medida é só da parte BOA, por isso dá pra mudar.
   Só pergunta na hora de mandar pra máquina (Matt, 29/12 11h30: "deixa ele tomar a
   decisão quando realmente for pra máquina; enquanto isso não coloca em retalho"). */
CEL.refazPergunta = function () {
  if (!CEL.refazer.length || CEL.refazer.some(function (p) { return !p._motivo; })) return;
  CEL.tela = 'refazer-retalho'; CEL._religa = null;
  const algum = CEL.refazer.some(function (p) { return p._apr && p._apr.on && !p._retCode; });
  CEL.render(CEL.topo('Aproveitar como retalho?') +
    '<div class="cel-msg">Alguma peça estragada ainda serve? O que você marcar entra no estoque de retalhos agora e já pode ser usado neste corte.</div>' +
    CEL.refazer.map(function (p, i) {
      const a = p._apr = p._apr || { on: false, c: Math.round(Number(p.bp.comprimento_mm)), l: Math.round(Number(p.bp.largura_mm)) };
      return '<div class="cel-card"><div class="s"><b>' + CEL.esc(p.cpp.reference || 'Peça') + '</b></div><div class="k">' + CEL.esc(p.cpp.piece_code) + ' · ' +
          CEL.mm(p.bp.comprimento_mm) + ' × ' + CEL.mm(p.bp.largura_mm) + ' · ' + CEL.esc(p.cpp.color_name || '') + '</div>' +
        (p._retCode ? '<div class="k">✓ Já está no estoque de retalhos: ' + CEL.esc(p._retCode) + '</div>' :
        '<div class="cel-chips" style="margin:10px 0 0"><button class="cel-chip' + (a.on ? '' : ' on') + '" onclick="CEL.refazApr(' + i + ',false)">Não, descartar</button>' +
          '<button class="cel-chip' + (a.on ? ' on' : '') + '" onclick="CEL.refazApr(' + i + ',true)">Sim, vira retalho</button></div>' +
        (a.on ? '<div class="cel-form" style="margin:10px 0 0"><div class="k">Medida só da parte boa, sem o estrago e sem furo:</div><div class="cel-row">' +
          '<label>Comprimento (veio) mm<input type="number" inputmode="numeric" value="' + a.c + '" oninput="CEL.refazer[' + i + ']._apr.c=Number(this.value)"></label>' +
          '<label>Largura mm<input type="number" inputmode="numeric" value="' + a.l + '" oninput="CEL.refazer[' + i + ']._apr.l=Number(this.value)"></label></div></div>' : '')) + '</div>';
    }).join('') + '<div id="rf-res" class="cel-card" style="display:none"></div>' +
    '<button class="cel-go' + (algum ? '' : ' red') + '" onclick="CEL.refazResp(this)">' + (algum ? 'Refazer a conta com o retalho' : 'Mandar pra máquina') + '</button>' +
    '<button class="cel-link" onclick="CEL.refazPrevia(this)">Voltar</button>');
};
CEL.refazResp = function (btn) {   // marcou alguma: mostra a conta nova antes de mandar
  CEL.rfPerg = true;
  return CEL.refazer.some(function (p) { return p._apr && p._apr.on && !p._retCode; }) ? CEL.refazPrevia(btn) : CEL.refazGerar(btn);
};
CEL.refazManda = function (btn) {   // botão "Enviar pra máquina" da prévia
  return CEL.rfPerg || CEL.refazer.every(function (p) { return p._retCode; }) ? CEL.refazGerar(btn) : CEL.refazPergunta();
};
CEL.RET_DE = 'peça estragada ';   // offcuts.location = RET_DE + código da peça
/* 29/12 (Matt: "vou deixar a mesma etiqueta da peça, ela vai entrar como retalho"):
   a etiqueta PC-… da peça estragada passa a valer como etiqueta do retalho. */
CEL.retDaPeca = async function (codes) {
  if (!codes.length) return {};
  const { data, error } = await CEL.erp().from('offcuts').select('*').in('location', codes.map(function (c) { return CEL.RET_DE + c; })).neq('status', 'descartado').order('created_at');
  if (error) throw error;
  const m = {}; (data || []).forEach(function (o) { m[String(o.location).slice(CEL.RET_DE.length)] = o; });
  return m;
};
/* Confere tudo e calcula o corte SEM gravar nada (peça marcada como retalho entra na
   conta como se já estivesse no estoque). `novos` = linhas já gravadas do lote. */
CEL.refazCalc = async function (itens, novos) {
  const [colors, sizes, params, estoque] = await Promise.all([LOTES.colors(), LOTES.sheetSizes(), CEL.paramsPadrao(), LOTES.sheetStock().catch(function () { return []; })]);
  params.use_offcuts = true;   // refazer sempre tenta o retalho primeiro
  const rows = novos || itens.map(function (p) { return Object.assign({}, p.bp, { quantity: 1, id: 'v' + p.cpp.piece_code }); });
  const de = {}; rows.forEach(function (x, i) { de[x.id] = itens[i].cpp.piece_code; });
  const chapaDe = function (g) { return sizes.find(function (s) { return g.color && s.id === g.color.default_sheet_size_id; }); };
  const ruins = [], grupos = LOTES.groupPieces(rows, colors);
  grupos.forEach(function (g) {
    const size = chapaDe(g);
    if (!g.color_id) ruins.push('peça sem cor');
    else if (g.barra) ruins.push(g.color_name + ': countertop sai em plano separado, pelo ERP');
    else if (!size) ruins.push(g.color_name + ': cor sem chapa padrão');
    else LOTES.expandForNesting(g.rows).forEach(function (x) { if (!NESTING.pieceFitsSheet(x, size.width_mm, size.height_mm, params)) ruins.push(g.color_name + ': ' + x.label + ' não cabe na chapa'); });
  });
  itens.forEach(function (p) {
    const a = p._apr; if (!a || !a.on || p._retCode) return;
    const nome = (p.cpp.reference || 'peça') + ' ' + p.cpp.piece_code;
    if (!(a.c > 0) || !(a.l > 0)) ruins.push(nome + ': preencha as duas medidas do retalho');
    else if (a.c > Number(p.bp.comprimento_mm) + 1 || a.l > Number(p.bp.largura_mm) + 1) ruins.push(nome + ': o retalho não pode ser maior que a peça');
  });
  if (ruins.length) throw new Error(ruins.join('. ') + '.');
  const out = [];
  for (const g of grupos) {
    const size = chapaDe(g);
    const est = (await LOTES.availableOffcutsFor(g.color_id, g.espessura_mm, params.offcut_priority)).map(function (o) {
      return { id: o.id, code: o.code, w: Number(o.width_mm), h: Number(o.height_mm), location: o.location };
    });
    const virt = novos ? [] : itens.filter(function (p) { return p._apr && p._apr.on && !p._retCode && p.bp.color_id === g.color_id && Number(p.bp.espessura_mm) === g.espessura_mm; }).map(function (p) {
      return { id: 'v' + p.cpp.piece_code, code: '', w: Math.round(p._apr.c), h: Math.round(p._apr.l), location: CEL.RET_DE + p.cpp.piece_code };
    });
    const daPeca = function (o) { const l = String(o.location || ''); return l.indexOf(CEL.RET_DE) === 0 ? l.slice(CEL.RET_DE.length) : ''; };
    const naMao = function (o) { const c = daPeca(o); return c && itens.some(function (p) { return p.cpp.piece_code === c; }) ? 1 : 0; };
    let bins = est.concat(virt).sort(function (a, b) { return naMao(b) - naMao(a); }), r;   // a que está na mão vem primeiro
    for (;;) {
      r = NESTING.run({ pieces: LOTES.expandForNesting(g.rows), offcutBins: bins, params: params,
        newSheet: { sheet_size_id: size.id, name: size.name, w: Number(size.width_mm), h: Number(size.height_mm) } });
      // a peça nova não pode sair dela própria (o estrago está lá)
      const nela = r.sheets.filter(function (s) { return s.offcut && s.placed.some(function (x) { return de[x.piece.batch_piece_id] === daPeca(s.offcut); }); }).map(function (s) { return s.offcut.id; });
      if (!nela.length) break;
      bins = bins.filter(function (o) { return nela.indexOf(o.id) < 0; });
    }
    if (r.summary.pieces_unplaced) throw new Error(g.color_name + ': ' + r.summary.pieces_unplaced + ' peça(s) sem lugar no plano.');
    const st = estoque.find(function (x) { return x.color_id === g.color_id && x.sheet_size_id === size.id; });
    out.push({ group: g, result: r, sheetSize: size, _tem: st ? Number(st.quantity) || 0 : null });
  }
  return { out: out, params: params, de: de, novas: out.reduce(function (n, o) { return n + o.result.summary.sheets_new; }, 0) };
};
CEL.refazUsa = function (out) {
  const l = [];
  out.forEach(function (o) {
    const n = o.result.summary.sheets_new;
    if (n) l.push(o.group.color_name + ': ' + n + (n > 1 ? ' chapas inteiras' : ' chapa inteira'));
    o.result.sheets.forEach(function (s) { if (s.offcut) l.push(o.group.color_name + ': retalho ' + [s.offcut.code, s.offcut.location ? '(' + s.offcut.location + ')' : ''].filter(Boolean).join(' ')); });
  });
  return l;
};

/* RETALHOS A SEREM GERADOS (29/12, Matt: "tem um plano que vai gerar um retalho pra
   fazer essas peças? só avisa, não linka, pra gente tomar uma decisão"). Só leitura:
   nada é reservado. Pega as peças que iam pra chapa inteira e testa em cada sobra
   'aguardando' (plano salvo, chapa ainda não confirmada como cortada) da mesma cor e
   espessura, com o mesmo refile e veio do plano de verdade. */
CEL.nest = function (o) {   // conta fora da tela (igual LOTES_UI.nestRun do ERP): o app não trava
  const aqui = function () { return new Promise(function (ok, ruim) { setTimeout(function () { try { ok(NESTING.run(o)); } catch (e) { ruim(e); } }, 30); }); };
  let w; try {
    const sc = Array.prototype.find.call(document.scripts, function (x) { return /\/nesting\.js/.test(x.src || ''); });
    w = new Worker(URL.createObjectURL(new Blob(['importScripts(' + JSON.stringify(sc.src) + ');onmessage=function(e){postMessage(NESTING.run(e.data));};'], { type: 'application/javascript' })));
  } catch (e) { return aqui(); }
  return new Promise(function (ok, ruim) {
    w.onmessage = function (e) { w.terminate(); ok(e.data); };
    w.onerror = function (e) { try { e.preventDefault(); } catch (x) { /* ok */ } w.terminate(); aqui().then(ok, ruim); };
    w.postMessage(o);
  });
};
CEL.refazFuturo = async function (c) {
  const erp = CEL.erp(), ck = function (r) { if (r.error) throw r.error; return r.data || []; };
  const res = { itens: [], firme: true, tudo: true, fila: [] };   // firme = só com plano salvo; tudo = contando a previsão
  const gs = c.out.filter(function (o) { return o.result.summary.sheets_new > 0; });
  if (!gs.length) return res;
  let porLote = null;
  for (const o of gs) {
    const g = o.group, size = o.sheetSize;
    const pecas = o.result.sheets.filter(function (s) { return !s.offcut; }).reduce(function (l, s) { return l.concat(s.placed.map(function (x) { return x.piece; })); }, []);
    const ret = ck(await erp.from('offcuts').select('id, code, width_mm, height_mm, origin_plan_id').eq('status', 'aguardando').eq('color_id', g.color_id).eq('espessura_mm', g.espessura_mm).limit(500));
    const pids = Array.from(new Set(ret.map(function (x) { return x.origin_plan_id; }).filter(Boolean))), plano = {}, lote = {}, job = {};
    for (let i = 0; i < pids.length; i += 100) {
      const q = await Promise.all([
        erp.from('cut_plans').select('id, code, status, batch_id').in('id', pids.slice(i, i + 100)).eq('status', 'salvo'),
        erp.from('machine_jobs').select('plan_id, status, cut_status, created_at').eq('machine', 'seccionadora').in('plan_id', pids.slice(i, i + 100)).neq('status', 'cancelado').order('created_at', { ascending: false })
      ]);
      ck(q[0]).forEach(function (p) { plano[p.id] = p; });
      ck(q[1]).forEach(function (j) { if (!job[j.plan_id]) job[j.plan_id] = j; });
    }
    const bids = Array.from(new Set(Object.values(plano).map(function (p) { return p.batch_id; })));
    if (bids.length) ck(await erp.from('batches').select('id, code, name').in('id', bids)).forEach(function (b) { lote[b.id] = b; });
    const roda = function (bins) {
      return NESTING.run({ pieces: pecas.slice(), params: c.params, offcutBins: bins, newSheet: { sheet_size_id: size.id, name: size.name, w: Number(size.width_mm), h: Number(size.height_mm) } });
    };
    const bins = ret.filter(function (x) { return plano[x.origin_plan_id]; }).map(function (x) { return { id: x.id, code: x.code, w: Number(x.width_mm), h: Number(x.height_mm), _p: x.origin_plan_id }; })
      .sort(function (a, b) { return a.w * a.h - b.w * b.h; });
    const servem = [];
    bins.forEach(function (b) {
      const dentro = roda([b]).sheets.filter(function (s) { return s.offcut; }).reduce(function (l, s) { return l.concat(s.placed.map(function (x) { return x.piece; })); }, []);
      if (!dentro.length) return;
      servem.push(b);
      const p = plano[b._p], j = job[b._p];
      res.itens.push({ cor: g.color_name, w: b.w, h: b.h, code: b.code, plano: p.code, lote: lote[p.batch_id] || {}, todas: dentro.length === pecas.length,
        pecas: dentro.map(function (x) { return c.de[x.batch_piece_id] + ' ' + (x.label || ''); }),
        onde: j && j.cut_status === 'cortando' ? 'cortando agora' : j && j.status === 'na_maquina' ? 'já na seccionadora' : j && j.status === 'enviado' ? 'enviado, esperando a seccionadora' : 'ainda não foi pra máquina' });
    });
    /* Lote da fila com peça desta cor AINDA SEM PLANO (ex.: esperando a chapa chegar):
       faz a conta do plano só pra ver a sobra, sem gravar nada. É previsão. */
    if (!porLote) porLote = ck(await erp.from('batches').select('id, code, name, queue_out, forecast').not('status', 'in', '(concluido,cancelado)').order('queue_pos').limit(200));
    const cand = porLote.filter(function (b) { return !b.queue_out && ((b.forecast && b.forecast.chapas) || []).some(function (y) { return y.color_id === g.color_id; }); }).slice(0, 5);
    const prev = [];
    for (const b of cand) {
      const bp = ck(await erp.from('batch_pieces').select('*').eq('batch_id', b.id).eq('color_id', g.color_id).eq('espessura_mm', g.espessura_mm).limit(1000)).filter(function (x) { return x.duplado_role !== 'final'; });
      const pls = ck(await erp.from('cut_plans').select('id').eq('batch_id', b.id).neq('status', 'cancelado')).map(function (x) { return x.id; }), feitas = new Set();
      if (pls.length) for (let de = 0; ; de += 1000) {
        const q = ck(await erp.from('cut_plan_pieces').select('batch_piece_id').in('plan_id', pls).order('id').range(de, de + 999));
        q.forEach(function (x) { feitas.add(x.batch_piece_id); }); if (q.length < 1000) break;
      }
      const falta = LOTES.expandForNesting(bp.filter(function (x) { return !feitas.has(x.id); })).filter(function (x) { return NESTING.pieceFitsSheet(x, size.width_mm, size.height_mm, c.params); });
      if (!falta.length) continue;
      const par = Object.assign({}, c.params, { use_offcuts: true, min_offcut_width_mm: 400, min_offcut_height_mm: 350 });   // = envio da Programação Master
      const est = (await LOTES.availableOffcutsFor(g.color_id, g.espessura_mm, par.offcut_priority)).map(function (x) { return { id: x.id, code: x.code, w: Number(x.width_mm), h: Number(x.height_mm) }; });
      const n = await CEL.nest({ pieces: falta, params: par, offcutBins: est, newSheet: { sheet_size_id: size.id, name: size.name, w: Number(size.width_mm), h: Number(size.height_mm) } });
      let achou = null;
      n.sheets.forEach(function (sh) { (sh.offcuts || []).forEach(function (o2) {
        const m = NESTING.offcutCleanSize(sh, o2, par), bin = { id: 'prev' + prev.length + b.id + Math.random(), w: LOTES.mmCorte(m.w), h: LOTES.mmCorte(m.h) };
        const dentro = roda([bin]).sheets.filter(function (z) { return z.offcut; }).reduce(function (l, z) { return l.concat(z.placed.map(function (y) { return y.piece; })); }, []);
        if (!dentro.length) return;
        prev.push(bin);
        if (!achou || dentro.length > achou.d.length || (dentro.length === achou.d.length && bin.w * bin.h < achou.b.w * achou.b.h)) achou = { b: bin, d: dentro };   // um por lote: o melhor
      }); });
      if (!achou) { res.fila.push(b.code); continue; }
      const semChapa = o._tem != null && n.summary.sheets_new > o._tem;
      res.itens.push({ prev: true, cor: g.color_name, w: achou.b.w, h: achou.b.h, lote: b, todas: achou.d.length === pecas.length,
        pecas: achou.d.map(function (x) { return c.de[x.batch_piece_id] + ' ' + (x.label || ''); }), onde: semChapa ? 'na fila, falta chapa no estoque' : 'na fila' });
    }
    if (!servem.length || roda(servem).summary.sheets_new) res.firme = false;
    const todosBins = servem.concat(prev);
    if (!todosBins.length || roda(todosBins).summary.sheets_new) res.tudo = false;
  }
  res.itens.sort(function (a, b) { return (a.prev ? 1 : 0) - (b.prev ? 1 : 0) || b.pecas.length - a.pecas.length; });
  return res;
};
CEL.refazFuturoHtml = function (f) {
  if (!f.itens.length) return '<div class="k">Nenhum lote pra cortar vai gerar retalho que sirva.' + (f.fila.length ? ' Olhei também a previsão de: ' + CEL.esc(Array.from(new Set(f.fila)).join(', ')) + '.' : '') + '</div>';
  return (f.itens.length ? '<div class="s"><b>⚠ Atenção: ' + (f.itens.some(function (x) { return !x.prev; }) ? 'vai sair retalho que serve' : 'deve sair retalho que serve') + '</b></div><div class="k">' + (f.firme ? 'Se esperar esses cortes, não precisa pegar chapa.' : f.tudo ? 'Pela previsão, se esperar não deve precisar de outra chapa.' : 'Resolve só parte. O resto ainda precisa de chapa.') + '</div>' +
      f.itens.slice(0, 8).map(function (x) {
        return '<div class="s rf-fut">Lote ' + CEL.esc(x.lote.code || '') + (x.prev ? ', ainda sem plano (previsão)' : ', plano ' + CEL.esc(x.plano || '')) + '<small>Retalho de ' + CEL.mm(x.w) + ' × ' + CEL.mm(x.h) + ', ' + CEL.esc(x.cor) + ' · ' + x.onde + '</small>' +
          '<small>Dá pra fazer ' + (x.todas && x.pecas.length > 1 ? 'as ' + x.pecas.length + ': ' : '') + CEL.esc(x.pecas.join(', ')) + '</small></div>';
      }).join('') + (f.itens.length > 8 ? '<div class="k">e mais ' + (f.itens.length - 8) + '</div>' : '') + '<div class="k">É só aviso: nenhum retalho foi reservado.</div>' : '') +
    '';
};
/* peças que estão esperando: o que já dá pra fazer com retalho do estoque e o que vai sair */
CEL.refazEsperaVe = async function () {
  const l = CEL.rfEspera || [], sig = l.map(function (w) { return w.id; }).join();
  if (!l.length || CEL._rfVendo || (CEL.rfEspVe && CEL.rfEspVe.sig === sig && Date.now() - CEL.rfEspVe.t < 60000)) return;
  CEL._rfVendo = true;
  try {
    const itens = [];
    for (const w of l.slice(0, 40)) { const p = await CEL.peca(w.orig_piece_code); if (p.bp) itens.push(p); }
    const c = await CEL.refazCalc(itens);
    const ja = CEL.refazUsa(c.out).filter(function (t) { return /: retalho /.test(t); });
    const f = c.novas ? await CEL.refazFuturo(c) : null;
    CEL.rfEspVe = { sig: sig, t: Date.now(), html: (!c.novas ? '<div class="s"><b>✓ Já tem retalho no estoque pra todas</b></div>' : ja.length ? '<div class="s"><b>Já tem retalho no estoque pra parte</b></div>' : '') +
      ja.map(function (t) { return '<div class="k">' + CEL.esc(t) + '</div>'; }).join('') + (f ? CEL.refazFuturoHtml(f) : '') };
  } catch (e) { console.warn('[refazer] retalho pra espera', e); CEL.rfEspVe = { sig: sig, t: Date.now(), html: '<div class="k">Não consegui ver os retalhos: ' + CEL.esc(CEL.erro(e)) + '</div>' }; }
  finally { CEL._rfVendo = false; }
  if (CEL.tela === 'refazer') CEL.refazLista();
};

/* 29/12 (Matt: "uma mensagem antes de enviar, mostrando se vai precisar pegar chapa
   nova ou se tem retalho… e um botão de enviar pra máquina ou não"). */
CEL.refazPrevia = async function (btn, mudou) {
  if (CEL._rfOcup || !CEL.refazer.length || CEL.refazer.some(function (p) { return !p._motivo; })) return;
  CEL._rfOcup = true;
  const rot = btn ? btn.textContent : '', de = CEL.tela;
  if (btn) { btn.disabled = true; btn.textContent = 'Vendo chapa e retalho…'; }
  try {
    await new Promise(function (r) { setTimeout(r, 30); });
    const c = await CEL.refazCalc(CEL.refazer);
    if (CEL.tela !== de) return;
    CEL.pararCamera(); CEL._religa = null;
    CEL.rfPrevia = { novas: c.novas };
    CEL.tela = 'refazer-previa';
    const n = CEL.refazer.length;
    CEL.render(CEL.topo('Refazer ' + n + (n > 1 ? ' peças' : ' peça')) +
      (mudou ? '<div class="cel-msg">⚠ O estoque de retalhos mudou agora. Confira de novo.</div>' : '') +
      '<div class="cel-card ' + (c.novas ? 'warn' : 'ok') + '"><div class="t">' + (c.novas ? 'Precisa de ' + c.novas + (c.novas > 1 ? ' chapas inteiras' : ' chapa inteira') : 'Tem retalho pra tudo') + '</div>' +
        '<div class="s">' + CEL.refazUsa(c.out).map(CEL.esc).join('<br>') + '</div>' +
        c.out.filter(function (o) { return o._tem != null && o.result.summary.sheets_new > o._tem; }).map(function (o) { return '<div class="k">⚠ ' + CEL.esc(o.group.color_name) + ': o estoque mostra ' + o._tem + ' chapa(s)</div>'; }).join('') + '</div>' +
      (c.novas ? '<div id="rf-fut" class="cel-card"><div class="k">Vendo se algum plano vai gerar retalho que serve…</div></div>' : '') +
      '<div id="rf-res" class="cel-card" style="display:none"></div>' +
      '<button class="cel-go red" onclick="CEL.refazManda(this)">Enviar pra máquina</button>' +
      '<button class="cel-go gray" onclick="CEL.refazEsperar(this)">Deixar esperando</button>' +
      (CEL.refazer.some(function (p) { return p._apr && p._apr.on && !p._retCode; }) ? '<div class="cel-msg" style="text-align:center">O retalho que você marcou só entra no estoque se mandar pra máquina.</div>' : CEL.rfPerg ? '' : '<div class="cel-msg" style="text-align:center">Se alguma peça estragada servir de retalho, eu pergunto na hora de mandar.</div>') +
      '<button class="cel-link" onclick="CEL.telaRefazer(true)">Voltar pra lista</button>');
    // não trava: os botões já funcionam enquanto procura
    const alvo = CEL.$('rf-fut');
    if (alvo) CEL.refazFuturo(c).then(function (f) { alvo.innerHTML = CEL.refazFuturoHtml(f); if (f.itens.length) alvo.className = 'cel-card rf-tem'; },
      function (e) { console.warn('[refazer] futuro', e); alvo.innerHTML = '<div class="k">Não consegui ver os retalhos que vão sair: ' + CEL.esc(CEL.erro(e)) + '</div>'; });
  } catch (e) {
    console.error(e);
    if (btn) { btn.disabled = false; btn.textContent = rot; }
    CEL.card('rf-res', 'err', '<div class="s">' + CEL.esc(CEL.erro(e)) + '</div>');
  } finally { CEL._rfOcup = false; }
};

/* peça estragada que ainda serve → estoque de retalhos (uma vez só, mesmo tentando de novo) */
CEL.refazGuardaRetalhos = async function (itens) {
  for (const p of itens) {
    if (!p._apr || !p._apr.on || p._retCode) continue;
    const r = await CEL.erp().from('offcuts').insert({
      color_id: p.bp.color_id, color_name: p.bp.color_name || p.cpp.color_name, espessura_mm: p.bp.espessura_mm,
      width_mm: Math.round(p._apr.c), height_mm: Math.round(p._apr.l), status: 'disponivel', location: CEL.RET_DE + p.cpp.piece_code,
      notes: 'Peça ' + p.cpp.piece_code + ' estragada (' + p._motivo + '), aproveitada no celular por ' + CEL.quem()
    }).select('id, code').maybeSingle();
    if (r.error) throw r.error;
    p._retId = r.data.id; p._retCode = r.data.code; p._retNovo = true;
  }
};
CEL.refazRetTxt = function (itens, out) {
  return itens.filter(function (p) { return p._retNovo && !(out || []).some(function (o) { return o.result.sheets.some(function (s) { return s.offcut && s.offcut.id === p._retId; }); }); })
    .map(function (p) { return 'No estoque: ' + p._retCode + ', ' + Math.round(p._apr.c) + ' × ' + Math.round(p._apr.l) + ' (pode deixar a etiqueta ' + p.cpp.piece_code + ' na peça, o app reconhece)'; });
};
/* de onde a peça veio; refazendo uma que já era refeita, liga na ORIGINAL (é ela que o pedido espera) */
CEL.refazRaiz = async function (p) {
  const ant = await CEL.erp().from('piece_rework').select('orig_batch_id, orig_batch_piece_id, orig_unit_idx, order_id').eq('new_batch_piece_id', p.bp.id).limit(1);
  if (ant.error) throw /piece_rework/.test(ant.error.message || '') ? new Error('Falta rodar a migration 355 no Supabase.') : ant.error;
  const z = (ant.data || [])[0] || { orig_batch_id: p.bp.batch_id, orig_batch_piece_id: p.bp.id, orig_unit_idx: p.unit, order_id: p.bp.order_id || null };
  return { created_by_name: CEL.quem(), reason: p._motivo, orig_piece_code: p.cpp.piece_code,
    orig_batch_id: z.orig_batch_id, orig_batch_piece_id: z.orig_batch_piece_id, orig_unit_idx: z.orig_unit_idx, order_id: z.order_id };
};
CEL.refazEsperar = async function (btn) {
  if (CEL._rfOcup) return;
  CEL._rfOcup = true; btn.disabled = true; btn.textContent = 'Guardando…';
  const itens = CEL.refazer.slice();
  try {   // esperando = NADA vira retalho; decide quando for pra máquina
    for (const p of itens) {
      if (p._rwId) {   // já estava esperando: só o motivo pode ter mudado
        const u = await CEL.erp().from('piece_rework').update({ reason: p._motivo }).eq('id', p._rwId).is('new_batch_id', null);
        if (u.error) throw u.error;
        continue;
      }
      const r = await CEL.erp().from('piece_rework').insert(await CEL.refazRaiz(p)).select('id').maybeSingle();
      if (r.error) throw r.error;
      p._rwId = r.data.id;
    }
    CEL.refazer = [];
    CEL.tela = 'refazer-guardou';
    CEL.render(CEL.topo('Refazer peça') + '<div class="cel-card ok"><div class="t">✓ Guardado</div><div class="s">' + itens.length + (itens.length > 1 ? ' peças esperando' : ' peça esperando') + '. Nada foi pra máquina.</div>' +
      '<div class="k">No fim, abra Refazer peça e toque em "Juntar com esta lista".</div></div>' +
      '<button class="cel-go red" onclick="CEL.telaRefazer()">Refazer outra</button><button class="cel-link" onclick="CEL.home()">Voltar ao início</button>');
  } catch (e) {
    console.error(e); btn.disabled = false; btn.textContent = 'Deixar esperando';
    CEL.card('rf-res', 'err', '<div class="t">Não guardou</div><div class="s">' + CEL.esc(CEL.erro(e)) + '</div>');
  } finally { CEL._rfOcup = false; }
};
CEL.refazApr = function (i, on) { if (CEL._rfOcup) return; CEL.refazer[i]._apr.on = on; CEL.refazPergunta(); };

/* 29/12 (Matt: "gerou, botou na programação, subiu na cabeça e já manda pra
   máquina"): confere TUDO antes de criar o lote (agora ninguém olha o plano antes
   de cortar), cria lote no topo da fila, plano com retalho e envia sozinho. */
CEL.refazGerar = async function (btn) {
  if (!CEL.refazer.length || CEL.refazer.some(function (p) { return !p._motivo; }) || CEL._rfOcup) return;
  CEL._rfOcup = true;
  btn.disabled = true; btn.textContent = 'Gerando plano…';
  const erp = CEL.erp();
  const itens = CEL.refazer.slice();
  let batch = null, planId = null, resumo = '';
  try {
    const antes = await CEL.refazCalc(itens);
    if (!CEL.rfPrevia || antes.novas > CEL.rfPrevia.novas) { CEL._rfOcup = false; return CEL.refazPrevia(null, true); }   // alguém usou o retalho: pergunta de novo
    const esp = itens.map(function (p) { return p._rwId; }).filter(Boolean);
    if (esp.length) {
      const v = await erp.from('piece_rework').select('id').in('id', esp).is('new_batch_id', null);
      if (v.error) throw v.error;
      if (v.data.length < esp.length) throw new Error('Alguma peça que estava esperando já foi enviada ou tirada por outro celular. Volte ao início e abra de novo.');
    }
    // outro celular (ou outro toque) mandou a mesma peça enquanto esta lista estava aberta
    const dup = await erp.from('piece_rework').select('id, orig_piece_code').in('orig_piece_code', itens.map(function (p) { return p.cpp.piece_code; })).not('new_batch_id', 'is', null);
    if (dup.error) throw dup.error;
    const nova = (dup.data || []).filter(function (x) { return !itens.some(function (p) { return (p._jaIds || []).indexOf(x.id) >= 0; }); });
    if (nova.length) throw new Error('Já mandaram refazer agora há pouco: ' + Array.from(new Set(nova.map(function (x) { return x.orig_piece_code; }))).join(', ') + '. Volte e tire da lista, senão sai em dobro.');
    await CEL.refazGuardaRetalhos(itens);
    const origLotes = Array.from(new Set(itens.map(function (p) { return p.batch ? p.batch.code : ''; }).filter(Boolean)));
    const cods = itens.map(function (p) { return p.cpp.piece_code; });
    const raizes = []; for (const p of itens) raizes.push(await CEL.refazRaiz(p));
    batch = await LOTES.createBatch({
      code: await LOTES.codigoRetrabalho(raizes.map(function (z) { return z.orig_batch_id; })),   // L0052-R1
      name: 'Refazer · ' + (origLotes.join(', ') || cods[0]),
      notes: 'Celular (' + CEL.quem() + ') — ' + itens.map(function (p) { return p.cpp.piece_code + ': ' + p._motivo; }).join('; ')
    });
    const topo = await erp.from('batches').update({ queue_pos: 0 }).eq('id', batch.id);   // na frente de todo mundo
    if (topo.error) throw topo.error;
    // cópia das peças, 1 unidade cada, sem order_id (o Packing do portal não conta em dobro)
    const novos = [];
    for (let i = 0; i < itens.length; i++) {
      const p = itens[i];
      const raiz = await CEL.refazRaiz(p), mot = raiz.reason;
      const copia = Object.assign({}, p.bp);
      ['id', 'created_at', 'updated_at'].forEach(function (k) { delete copia[k]; });
      copia.batch_id = batch.id; copia.source = 'manual'; copia.quantity = 1; copia.order_id = null;
      copia.description = 'Refazer ' + p.cpp.piece_code + (p.batch ? ' (' + p.batch.code + ')' : '') + ' — ' + mot;
      // linha de lote antigo com vários módulos ou várias unidades: vale o que está na ETIQUETA lida
      copia.module_number = p.cpp.module_number || copia.module_number;
      if ((p.cpp.order_item_ids || []).length) copia.order_item_ids = p.cpp.order_item_ids;
      if (Number(p.bp.quantity) > 1 && copia.edge_band_m != null) copia.edge_band_m = Number(copia.edge_band_m) / Number(p.bp.quantity);
      const { data, error } = await erp.from('batch_pieces').insert(copia).select().maybeSingle();
      if (error) throw error;
      novos.push(data);
      const liga = { new_batch_id: batch.id, new_batch_piece_id: data.id };
      const rw = p._rwId ? await erp.from('piece_rework').update(Object.assign({ reason: p._motivo }, liga)).eq('id', p._rwId) : await erp.from('piece_rework').insert(Object.assign(raiz, liga));
      if (rw.error) throw rw.error;
    }
    const c = await CEL.refazCalc(itens, novos), out = c.out, params = c.params;   // mesmo otimizador do ERP, por material
    const res = await LOTES.savePlan({ batchId: batch.id, batchCode: batch.code, groups: out, params: params });
    planId = res.plan.id;
    const up = await erp.from('cut_plans').update({ origem: 'celular' }).eq('id', planId);
    if (up.error) console.warn('[refazer] origem', up.error);
    await erp.from('piece_rework').update({ new_plan_id: planId }).eq('new_batch_id', batch.id);
    const linhas = CEL.refazUsa(out).concat(CEL.refazRetTxt(itens, out));
    resumo = 'Lote ' + batch.code + ' · ' + itens.length + (itens.length > 1 ? ' peças' : ' peça') + '<br>' + linhas.map(CEL.esc).join('<br>');
  } catch (e) {
    console.error(e);
    btn.disabled = false; btn.textContent = 'Tentar de novo';
    CEL.card('rf-res', 'err', '<div class="t">Não gerou</div><div class="s">' + CEL.esc(CEL.erro(e)) +
      (batch ? ' (o lote ' + CEL.esc(batch.code) + ' já foi criado: apague ele no ERP antes de tentar de novo, senão a peça sai duas vezes)' : '') + '</div>');
    return;
  } finally { CEL._rfOcup = false; }
  CEL.refazer = []; CEL._religa = null;
  CEL.rfEnvio = { planId: planId, resumo: resumo };
  return CEL.refazEnviar();
};

/* O envio (XML, etiquetas .emf, furação) precisa dos módulos 3D/furação do ERP, que
   não cabem no app: abre o ERP num quadro escondido, com o mesmo login, e chama
   MAQ_ENVIO.enviarRefazer lá dentro. Falhou = o plano está salvo e o botão tenta
   de novo; também aparece em ERP › Plano de corte › Fila do celular. */
CEL.refazEnviar = async function () {
  const E = CEL.rfEnvio; if (!E || CEL._rfOcup) return;
  CEL._rfOcup = true;
  CEL.tela = 'refazer-envio';
  const na = function () { return CEL.tela === 'refazer-envio' && CEL.rfEnvio === E; };
  const mostra = function (tipo, tit, extra, botoes) {
    if (!na()) return;
    CEL.render('<div class="cel-top"><h1>Refazer peça</h1></div><div class="cel-card ' + tipo + '"><div class="t">' + tit + '</div><div class="s">' + E.resumo + '</div>' + extra + '</div>' + (botoes || ''));
  };
  const diz = function (t) { const el = CEL.$('rf-passo'); if (el) el.textContent = t; };
  const fim = '<button class="cel-go red" onclick="CEL.telaRefazer()">Refazer outra</button><button class="cel-link" onclick="CEL.home()">Voltar ao início</button>';
  mostra('warn', 'Mandando pra máquina…', '<div class="k" id="rf-passo">Preparando…</div><div class="k">Não feche o app até terminar.</div>');
  let fr = null;
  try {
    fr = document.createElement('iframe');
    fr.className = 'cel-frame'; fr.setAttribute('aria-hidden', 'true');
    fr.src = 'index.html?refazer=' + Date.now() + '#/parametros-corte';
    document.body.appendChild(fr);
    const pronto = "typeof MAQ_ENVIO !== 'undefined' && !!MAQ_ENVIO.enviarRefazer && typeof FURACAO_LOTE !== 'undefined' && typeof FOLHAS !== 'undefined' && document.readyState === 'complete' && DATA.isEquipe";
    const t0 = Date.now(); let ok = false;
    while (!ok) {
      if (Date.now() - t0 > 90000) throw new Error('o sistema demorou demais pra abrir. Confira a internet.');
      await new Promise(function (r) { setTimeout(r, 300); });
      try { ok = !!fr.contentWindow.eval(pronto); } catch (e) { ok = false; }
    }
    const r = await fr.contentWindow.eval('MAQ_ENVIO.enviarRefazer')(E.planId, diz);
    CEL.rfVigia(E.planId, E.resumo.split('<br>')[0]);
    mostra(r.avisos.length ? 'warn' : 'ok', '<span id="rf-maq">Enviado, esperando a máquina pegar…</span>', '<div class="k">Urgente, no topo da programação. Na seccionadora a pasta começa com "URGENTE REFAZER".</div>' +
      r.avisos.map(function (a) { return '<div class="k">⚠ ' + CEL.esc(a) + '</div>'; }).join(''),
      (r.avisos.some(function (a) { return /^A furação NÃO foi/.test(a); }) ? '<button class="cel-go" onclick="CEL.refazEnviar()">Mandar a furação de novo</button>' : '') + fim);
  } catch (e) {
    console.error('[refazer] envio', e);
    mostra('err', 'Plano pronto, mas não foi pra máquina', '<div class="k">' + CEL.esc(CEL.erro(e)) + '</div><div class="k">Não gere de novo: toque em Mandar de novo, ou use a Fila do celular em ERP › Plano de corte.</div>',
      '<button class="cel-go red" onclick="CEL.refazEnviar()">Mandar de novo</button><button class="cel-link" onclick="CEL.home()">Voltar ao início</button>');
  } finally { CEL._rfOcup = false; if (fr) fr.remove(); }
};

/* AVISO "JÁ ESTÁ NA MÁQUINA" (29/12, Matt): o monitor da seccionadora confirma quando
   grava a pasta (machine_jobs 'na_maquina', ~10 s). O app pergunta a cada 5 s, em
   qualquer tela, e avisa com som e faixa. Fica guardado neste celular: se o app for
   fechado, avisa quando abrir de novo. */
CEL.RF_VIGIA = 'legno_cel_rf_vigia';
CEL.rfVigias = function (novo) {
  try {
    if (novo) localStorage.setItem(CEL.RF_VIGIA, JSON.stringify(novo));
    return JSON.parse(localStorage.getItem(CEL.RF_VIGIA) || '[]') || [];
  } catch (e) { return novo || []; }
};
CEL.rfVigia = function (planId, nome) {
  CEL.rfVigias(CEL.rfVigias().filter(function (v) { return v.id !== planId; }).concat([{ id: planId, nome: nome, t: Date.now() }]));
};
CEL.rfFaixa = function (tipo, html) {
  let el = CEL.$('rf-faixa');
  if (!el) { el = document.createElement('div'); el.id = 'rf-faixa'; el.onclick = function () { el.remove(); }; document.body.appendChild(el); }
  el.className = tipo; el.innerHTML = html + '<small>toque pra fechar</small>';
};
CEL.rfConfere = async function () {
  const l = CEL.rfVigias();
  if (!l.length || document.hidden || CEL._rfConf || !DATA.isEquipe) return;
  CEL._rfConf = true;
  try {
    const { data, error } = await CEL.erp().from('machine_jobs').select('plan_id, status, detail, created_at').eq('machine', 'seccionadora')
      .in('plan_id', l.map(function (v) { return v.id; })).order('created_at', { ascending: false });
    if (error) return;
    const fica = [];
    l.forEach(function (v) {
      const j = (data || []).find(function (x) { return x.plan_id === v.id; }), st = j ? j.status : '';
      const el = CEL.tela === 'refazer-envio' && CEL.rfEnvio && CEL.rfEnvio.planId === v.id ? CEL.$('rf-maq') : null;
      if (st === 'na_maquina') {
        if (el) el.textContent = '✓ Já está na máquina';
        CEL.rfFaixa('ok', '<b>✓ Já está na máquina</b>' + CEL.esc(v.nome));
        CEL.bip(); try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) { /* ok */ }
      } else if (st === 'erro') {
        if (el) el.textContent = 'A máquina não recebeu';
        CEL.rfFaixa('err', '<b>A máquina não recebeu</b>' + CEL.esc(v.nome + (j.detail ? ' · ' + j.detail : '')));
      } else if (st === 'cancelado' || Date.now() - v.t > 86400000) { if (el) el.textContent = 'Envio cancelado'; }
      else {
        if (!v.avisou && Date.now() - v.t > 180000) { v.avisou = true; CEL.rfFaixa('warn', '<b>A máquina ainda não pegou</b>' + CEL.esc(v.nome) + '. O computador da seccionadora está ligado?'); }
        fica.push(v);
      }
    });
    // junta com o que entrou enquanto perguntava
    CEL.rfVigias(fica.concat(CEL.rfVigias().filter(function (v) { return !l.some(function (x) { return x.id === v.id; }); })));
  } catch (e) { /* sem rede: tenta na próxima */ } finally { CEL._rfConf = false; }
};
setInterval(function () { CEL.rfConfere(); }, 5000);

/* ---------------- 3) Laminação (por lote + cor) ---------------- */
CEL.telaLaminacao = function () {
  CEL.tela = 'laminacao';
  CEL.render(CEL.topo('Laminação') + CEL.leitorHtml() + '<div id="lm-res" class="cel-card" style="display:none"></div>' +
    '<div class="cel-msg" id="lm-msg">Leia qualquer peça da pilha.</div><div id="lm-acao"></div>');
  CEL._religa = function () { CEL.ligarCamera(CEL.laminaLe); };
  CEL._religa();
};
CEL.laminaLe = async function (code) {
  CEL.$('lm-acao').innerHTML = '';
  const msg = CEL.$('lm-msg'); if (msg) msg.style.display = 'none';
  CEL.card('lm-res', '', '<div class="s">Procurando ' + CEL.esc(code) + '…</div>');
  try {
    const p = await CEL.peca(code);
    if (!p.batch) throw new Error('Não achei o lote dessa peça.');
    const erp = CEL.erp();
    const cor = p.cpp.color_name || (p.bp && p.bp.color_name) || '';
    const esp = Number(p.cpp.espessura_mm || (p.bp && p.bp.espessura_mm) || 0);
    const [pc, ja, cores] = await Promise.all([
      erp.from('batch_pieces').select('quantity, edge_banding, edge_band_m, espessura_mm, color_name, color_id').eq('batch_id', p.batch.id).eq('color_name', cor),
      erp.from('lamination_done').select('*').eq('batch_id', p.batch.id).eq('color_name', cor).eq('espessura_mm', esp).maybeSingle(),
      LOTES.colors().catch(function () { return []; })
    ]);
    if (ja.error) throw (/lamination_done/.test(ja.error.message || '') ? new Error('Falta rodar a migration 355 no Supabase.') : ja.error);
    const linhas = (pc.data || []).filter(function (r) { return Math.abs(Number(r.espessura_mm) - esp) < 0.01; });
    let total = 0, fita = 0;
    linhas.forEach(function (r) { total += r.quantity; if ((r.edge_banding || 0) > 0 || Number(r.edge_band_m) > 0) fita += r.quantity; });
    const colorId = (linhas[0] && linhas[0].color_id) || (p.bp && p.bp.color_id) || null;
    const c = cores.find(function (x) { return x.id === colorId; });
    const sw = c ? '<span class="cel-sw" style="background-color:' + CEL.esc(c.swatch_hex || '#888') + (c.texture_url ? ';background-image:url(\'' + CEL.esc(c.texture_url) + '\')' : '') + '"></span>' : '';
    CEL._lam = { batch_id: p.batch.id, color_id: colorId, color_name: cor, espessura_mm: esp, pieces: fita || total };
    const corpo = '<div class="t">' + sw + CEL.esc(cor || 'Sem cor') + '</div>' +
      '<div class="s">Lote ' + CEL.esc(p.batch.code) + (p.batch.name ? ' · ' + CEL.esc(p.batch.name) : '') + ' · ' + CEL.mm(esp) + ' mm</div>' +
      '<div class="k">' + fita + ' peça(s) com fita nessa cor · ' + total + ' no total</div>';
    if (ja.data) {
      CEL.card('lm-res', 'ok', corpo + '<div class="k">✓ Laminação já confirmada · ' + CEL.hora(ja.data.done_at) + (ja.data.done_by_name ? ' · ' + CEL.esc(ja.data.done_by_name) : '') + '</div>');
      CEL.$('lm-acao').innerHTML = '<button class="cel-link" onclick="CEL.laminaDesfaz(\'' + ja.data.id + '\')">desfazer confirmação</button>';
      return;
    }
    CEL.card('lm-res', '', corpo);
    CEL.$('lm-acao').innerHTML = '<button class="cel-go blue" onclick="CEL.laminaOk(this)">Confirmar laminação</button>';
  } catch (e) {
    CEL.card('lm-res', 'err', '<div class="t">✕ ' + CEL.esc(code) + '</div><div class="s">' + CEL.esc(CEL.erro(e)) + '</div>');
  }
};
CEL.laminaOk = async function (btn) {
  const l = CEL._lam; if (!l) return;
  btn.disabled = true;
  const { error } = await CEL.erp().from('lamination_done').insert(Object.assign({ done_by_name: CEL.quem() }, l));
  if (error && error.code !== '23505') { btn.disabled = false; CEL.card('lm-res', 'err', '<div class="s">Não gravou: ' + CEL.esc(error.message) + '</div>'); return; }
  CEL.$('lm-acao').innerHTML = '';
  CEL.ultimo = null;
  CEL.card('lm-res', 'ok', '<div class="t">✓ Laminação confirmada</div><div class="s">' + CEL.esc(l.color_name) + ' · ' + CEL.mm(l.espessura_mm) + ' mm · ' + l.pieces + ' peça(s)</div>');
};
CEL.laminaDesfaz = async function (id) {
  if (!confirm('Desfazer a confirmação da laminação dessa cor?')) return;
  const { error } = await CEL.erp().from('lamination_done').delete().eq('id', id);
  CEL.$('lm-acao').innerHTML = '';
  CEL.ultimo = null;
  CEL.card('lm-res', error ? 'err' : '', '<div class="s">' + (error ? 'Não desfez: ' + CEL.esc(error.message) : 'Confirmação desfeita.') + '</div>');
};

/* ---------------- 4) Retalho ---------------- */
CEL.STATUS_RET = { disponivel: 'Em estoque', reservado: 'Reservado', consumido: 'Usado', descartado: 'Descartado' };
CEL.telaRetalho = function () {
  CEL.tela = 'retalho';
  CEL.render(CEL.topo('Retalho') + CEL.leitorHtml() + '<div id="rt-res" class="cel-card" style="display:none"></div><div id="rt-acao"></div>' +
    '<button class="cel-go gray" onclick="CEL.retNovo()">＋ Novo retalho</button>' +
    '<button class="cel-go blue" onclick="CEL.retConsulta()">🔍 Consultar retalhos</button>');
  CEL._religa = function () { CEL.ligarCamera(CEL.retLe); };
  CEL._religa();
};
CEL.retLe = async function (code) {
  CEL.$('rt-acao').innerHTML = '';
  let o = null, error = null;
  if (/^PC-/.test(code)) {   // peça estragada que virou retalho e ficou com a etiqueta dela
    try { o = (await CEL.retDaPeca([code]))[code] || null; } catch (e) { error = e; }
    if (!o && !error) { CEL.card('rt-res', 'err', '<div class="s">A peça ' + CEL.esc(code) + ' não está no estoque de retalhos.</div>'); return; }
  } else {
    if (!/^RET-/.test(code)) { CEL.card('rt-res', 'err', '<div class="s">' + CEL.esc(code) + ' não é etiqueta de retalho (RET-…).</div>'); return; }
    const q = await CEL.erp().from('offcuts').select('*').eq('code', code).maybeSingle(); o = q.data; error = q.error;
  }
  if (error || !o) { CEL.card('rt-res', 'err', '<div class="s">' + (error ? CEL.esc(error.message) : 'Retalho ' + CEL.esc(code) + ' não encontrado.') + '</div>'); return; }
  CEL.ret = o;
  CEL.card('rt-res', o.status === 'disponivel' ? '' : 'warn', '<div class="t">' + CEL.mm(o.width_mm) + ' × ' + CEL.mm(o.height_mm) + ' mm</div>' +
    '<div class="s">' + CEL.esc(o.color_name || '') + ' · ' + CEL.mm(o.espessura_mm) + ' mm' + (o.location ? ' · ' + CEL.esc(o.location) : '') + '</div>' +
    '<div class="k">' + CEL.esc(o.code) + ' · ' + (CEL.STATUS_RET[o.status] || o.status) + '</div>');
  CEL.$('rt-acao').innerHTML = (o.status === 'disponivel' || o.status === 'reservado')
    ? '<button class="cel-go" onclick="CEL.retStatus(\'consumido\')">Usei</button><button class="cel-go red" onclick="CEL.retStatus(\'descartado\')">Descartar</button>'
    : '<button class="cel-go gray" onclick="CEL.retStatus(\'disponivel\')">Voltar pro estoque</button>';
};
CEL.retStatus = async function (st) {
  const o = CEL.ret; if (!o) return;
  try {
    await LOTES.setOffcutStatus(o.id, st);
    CEL.$('rt-acao').innerHTML = '';
    CEL.ultimo = null;
    CEL.card('rt-res', 'ok', '<div class="t">✓ ' + CEL.esc(o.code) + '</div><div class="s">' + (CEL.STATUS_RET[st] || st) + '</div>');
  } catch (e) { CEL.card('rt-res', 'err', '<div class="s">' + CEL.esc(CEL.erro(e)) + '</div>'); }
};
/* COR FIXA (30/11, Matt: "cadastro uns 10 retalhos da mesma cor, aí troco"):
   caixinha "Manter cor e local pro próximo" — ligada, o formulário volta com a
   última cor e o último local já escolhidos e, depois de salvar, já abre o
   próximo (com o ✓ do anterior em cima). Fica guardado neste celular. */
CEL.RET_FIXA = 'legno_cel_ret_fixa';
CEL.RET_ULT = 'legno_cel_ret_ultimo';
CEL.retFixa = function () { try { return localStorage.getItem(CEL.RET_FIXA) === '1'; } catch (e) { return false; } };
CEL.retUlt = function () { try { return JSON.parse(localStorage.getItem(CEL.RET_ULT) || '{}') || {}; } catch (e) { return {}; } };
CEL.retNovo = async function (okHtml) {
  CEL.tela = 'retalho-novo'; CEL._religa = null;
  const cores = (await LOTES.colors().catch(function () { return []; })).filter(function (c) { return c.active !== false && !LOTES.ehPedraDecor(c); });
  CEL._cores = cores;
  const fixa = CEL.retFixa(); const ult = fixa ? CEL.retUlt() : {};
  CEL.render(CEL.topo('Novo retalho') + (typeof okHtml === 'string' ? okHtml : '') + '<div class="cel-form">' +
    '<label>Cor<select id="rn-cor"><option value="">— escolha —</option>' + cores.map(function (c) { return '<option value="' + c.id + '"' + (ult.cor === c.id ? ' selected' : '') + '>' + CEL.esc(c.name) + '</option>'; }).join('') + '</select></label>' +
    '<label style="display:flex;gap:10px;align-items:center;font-weight:600"><input type="checkbox" id="rn-fixa" style="width:24px;height:24px"' + (fixa ? ' checked' : '') +
      ' onchange="try{localStorage.setItem(CEL.RET_FIXA,this.checked?\'1\':\'0\')}catch(e){}">Manter cor e local pro próximo</label>' +
    '<div class="cel-row"><label>Comprimento (veio) mm<input id="rn-c" type="number" inputmode="numeric"></label>' +
    '<label>Largura mm<input id="rn-l" type="number" inputmode="numeric"></label></div>' +
    '<label>Onde está (opcional)<input id="rn-loc" placeholder="ex.: cavalete 2" value="' + CEL.esc(ult.loc || '') + '"></label>' +
    '</div><div id="rn-res" class="cel-card" style="display:none"></div>' +
    '<button class="cel-go" onclick="CEL.retSalvar(this)">Salvar retalho</button>' +
    '<button class="cel-link" onclick="CEL.telaRetalho()">Voltar</button>');
  if (ult.cor) { const el = CEL.$('rn-c'); if (el) try { el.focus(); } catch (e) { /* ok */ } }
};
CEL.retSalvar = async function (btn) {
  const cor = (CEL._cores || []).find(function (c) { return c.id === CEL.$('rn-cor').value; });
  const c = Math.round(Number(CEL.$('rn-c').value)), l = Math.round(Number(CEL.$('rn-l').value));
  if (!cor || !(c > 0) || !(l > 0)) { CEL.card('rn-res', 'err', '<div class="s">Escolha a cor e preencha as duas medidas.</div>'); return; }
  btn.disabled = true;
  try {
    const { data, error } = await CEL.erp().from('offcuts').insert({
      color_id: cor.id, color_name: cor.name, espessura_mm: LOTES.espessuraDaCor(cor),
      width_mm: c, height_mm: l, location: CEL.$('rn-loc').value.trim() || null, status: 'disponivel',
      notes: 'Cadastrado no celular por ' + CEL.quem()
    }).select('code').maybeSingle();
    if (error) throw error;
    const loc = CEL.$('rn-loc').value.trim();
    try { localStorage.setItem(CEL.RET_ULT, JSON.stringify({ cor: cor.id, loc: loc })); } catch (e) { /* sem storage */ }
    if (CEL.$('rn-fixa') && CEL.$('rn-fixa').checked) {
      return CEL.retNovo('<div class="cel-card ok"><div class="t">✓ ' + CEL.esc(data.code) + '</div><div class="s">' + c + ' × ' + l + ' mm · ' + CEL.esc(cor.name) + '</div></div>');
    }
    CEL.render(CEL.topo('Novo retalho') + '<div class="cel-card ok"><div class="t">✓ ' + CEL.esc(data.code) + '</div>' +
      '<div class="s">' + c + ' × ' + l + ' mm · ' + CEL.esc(cor.name) + '</div><div class="k">Escreva o código no retalho (ou imprima a etiqueta pelo ERP › Retalhos).</div></div>' +
      '<button class="cel-go gray" onclick="CEL.retNovo()">＋ Outro retalho</button><button class="cel-link" onclick="CEL.home()">Voltar ao início</button>');
  } catch (e) { btn.disabled = false; CEL.card('rn-res', 'err', '<div class="s">' + CEL.esc(CEL.erro(e)) + '</div>'); }
};

/* ---------------- 5) Buscar no projeto ---------------- */
/* 27/11, Matt: "botão novo, buscar no projeto: lê o código de barra da
   etiqueta e puxa o visualizador 3D com a peça piscando no projeto".
   Reaproveita o 3D público do portal (portal.html?view3d=CODE&peca=PC-…, o
   mesmo do QR do montador — locateView3DPiece em portal-09): ele já pisca o
   módulo no projeto e abre a peça no módulo explodido. O código do projeto
   vem de erp_view3d_codes_for_orders (migration 179/192; cria se faltar).
   Peça refeita (lote Refazer, sem order_id) usa a original do piece_rework. */
CEL.telaBuscar = function () {
  CEL.tela = 'buscar';
  CEL.render(CEL.topo('Buscar no projeto') + CEL.leitorHtml() + '<div id="bp-res" class="cel-card" style="display:none"></div>' +
    '<div class="cel-msg">Leia a etiqueta da peça: abre o projeto em 3D com ela piscando.</div>');
  CEL._religa = function () { CEL.ligarCamera(CEL.busca); };
  CEL._religa();
};
CEL.busca = async function (code) {
  CEL.card('bp-res', '', '<div class="s">Procurando ' + CEL.esc(code) + '…</div>');
  try {
    const p = await CEL.peca(code);
    const erp = CEL.erp();
    let orderId = p.bp && p.bp.order_id, codigo = code;
    if (!orderId && p.bp) {
      const rw = await erp.from('piece_rework').select('order_id, orig_piece_code').eq('new_batch_piece_id', p.bp.id).limit(1);
      const r0 = rw.data && rw.data[0];
      if (r0 && r0.order_id) { orderId = r0.order_id; codigo = r0.orig_piece_code || code; }
    }
    if (!orderId) throw new Error('Essa peça não é de pedido (lista de corte avulsa ou peça manual) — não tem projeto em 3D.');
    const { data, error } = await DATA.sb().rpc('erp_view3d_codes_for_orders', { p_order_ids: [orderId] });
    if (error) throw error;
    const v = (data || [])[0];
    if (!v || !v.view3d_code) throw new Error('O pedido dessa peça não veio de um projeto do portal (ex.: PROMOB ou pedido antigo) — não tem 3D do projeto.');
    CEL.card('bp-res', 'ok', '<div class="t">Abrindo o projeto…</div>' + CEL.descPeca(p));
    CEL.pararCamera();
    location.href = '../portal.html?view3d=' + encodeURIComponent(v.view3d_code) + '&peca=' + encodeURIComponent(codigo);
  } catch (e) {
    CEL.card('bp-res', 'err', '<div class="t">✕ ' + CEL.esc(code) + '</div><div class="s">' + CEL.esc(CEL.erro(e)) + '</div>');
  }
};

/* EM PÉ (27/11, Matt: "deixa ele em pé, só tá rodando deitado"): o manifest
   pede portrait, e aqui trava também pelo navegador (vale no app instalado
   no Android; no iPhone quem manda é a trava de rotação do aparelho). */
CEL.travaEmPe = function () {
  try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(function () {}); } catch (e) {}
};
document.addEventListener('pointerdown', CEL.travaEmPe, { once: true });
CEL.travaEmPe();

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', CEL.boot); else CEL.boot(); // espera o celular-financeiro.js

/* ---------------- COLETA (03/12, migration 383) ----------------
 * Matt: "botão coleta: escolhe a invoice (carrega cliente e loja), tira fotos
 * do carregamento — mais de uma, direto da câmera — coloca um responsável da
 * coleta e marca como coletado; o portal e o ERP atualizam; as fotos ficam
 * pra abrir em 'coleta realizada', com data e hora".
 * Fotos: <input capture> (câmera do celular), reduzidas pra 1600 px JPEG e
 * enviadas pro bucket pickup-photos/<id da coleta>/. Depois a RPC
 * erp_pickup_register grava a coleta e marca os pedidos como entregues. */
CEL.COL_RESP = 'cel_coleta_resp';
CEL.telaColeta = async function () {
  CEL.tela = 'coleta'; CEL._religa = null; CEL.col = null;
  if (!CEL.colAba) CEL.colAba = 'lib';
  CEL.render(CEL.topo('Coleta') + '<div class="cel-chips" id="cl-abas"></div><div class="cel-dig"><input id="cl-busca" placeholder="buscar invoice, cliente ou loja" oninput="CEL.colLista()" style="text-transform:none"></div><div id="cl-lista" class="cel-lista"><div class="cel-msg">Carregando invoices…</div></div>');
  const [ri, rp] = await Promise.all([DATA.sb().rpc('erp_pickup_open_invoices'), DATA.isAdmin ? { data: true } : DATA.sb().rpc('pode_coleta_retroativa')]);
  const data = ri.data, error = ri.error;
  CEL.podePassada = DATA.isAdmin || (!rp.error && rp.data === true); // 450: Vitor e Eduardo também
  if (error) { CEL.$('cl-lista').innerHTML = '<div class="cel-card err"><div class="s">' + CEL.esc(/erp_pickup_open_invoices/.test(error.message || '') ? 'Falta rodar a migration 383 no Supabase.' : CEL.erro(error)) + '</div></div>'; return; }
  CEL.colInvs = data || [];
  CEL.colLista();
};
// 23/12 (430): mostruário / assistência / protótipo vêm sem invoice, com o tipo no lugar do número
CEL.colSemCob = function (r) { return !/^(\d|INV-)/.test(String((r && r.invoice_number) || '')); };
CEL.colNome = function (r) { return (CEL.colSemCob(r) ? '' : 'Invoice ') + String((r && r.invoice_number) || ''); };
CEL.colLista = function () {
  const el = CEL.$('cl-lista'); if (!el) return;
  const q = ((CEL.$('cl-busca') || {}).value || '').toLowerCase().trim();
  // abas LIBERADAS / NÃO LIBERADAS (03/12, Matt)
  const todas = CEL.colInvs || [];
  const nLib = todas.filter(function (r) { return r.pickup_released; }).length;
  const ab = CEL.$('cl-abas');
  if (ab) ab.innerHTML = '<button class="cel-chip' + (CEL.colAba === 'lib' ? ' on' : '') + '" onclick="CEL.colAba=\'lib\';CEL.colLista()">Liberadas (' + nLib + ')</button>' +
    '<button class="cel-chip' + (CEL.colAba === 'nao' ? ' on' : '') + '" onclick="CEL.colAba=\'nao\';CEL.colLista()">Não liberadas (' + (todas.length - nLib) + ')</button>';
  const lista = todas.filter(function (r) { return (CEL.colAba === 'nao') === !r.pickup_released; })
    .filter(function (r) { return !q || [r.invoice_number, r.client, r.store, r.po].join(' ').toLowerCase().indexOf(q) >= 0; });
  if (!lista.length) { el.innerHTML = '<div class="cel-msg">' + (CEL.colAba === 'nao' ? 'Nenhuma invoice esperando liberação.' : 'Nenhuma coleta liberada agora.') + '</div>'; return; }
  el.innerHTML = lista.map(function (r) {
    const i = CEL.colInvs.indexOf(r);
    const sel = r.pickup_released ? (CEL.colSemCob(r) ? '<small style="color:#9fd8b4">coleta liberada · sem cobrança</small>' : r.paid ? '<small style="color:#9fd8b4">coleta liberada · pago</small>' : '<small style="color:#f0c36a">coleta liberada · falta pagar</small>') : '<small style="color:#f0a39c">coleta NÃO liberada</small>';
    return '<button class="cel-item" style="width:100%;text-align:left;color:#f4f1ea;border:0" onclick="CEL.colEscolhe(' + i + ')"><div><b>' + CEL.esc(CEL.colNome(r)) + ' · ' + CEL.esc(r.store || '—') + '</b>' +
      '<small>' + CEL.esc(r.client || '—') + (r.po ? ' · ' + CEL.esc(r.po) : '') + ' · ' + r.orders_n + ' pedido(s)</small><br>' + sel + '</div><span style="font-size:24px">›</span></button>';
  }).join('');
};
CEL.colEscolhe = function (i) {
  const r = CEL.colInvs[i]; if (!r) return;
  let resp = ''; try { resp = localStorage.getItem(CEL.COL_RESP) || ''; } catch (e) { /* ok */ }
  CEL.col = { inv: r, fotos: [], id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : null };
  CEL.render(CEL.topo('Coleta') +
    '<div class="cel-card"><div class="t">' + CEL.esc(CEL.colNome(r)) + '</div><div class="s">' + CEL.esc(r.store || '—') + ' · ' + CEL.esc(r.client || '—') + '</div>' +
    '<div class="k">' + (r.po ? CEL.esc(r.po) + ' · ' : '') + r.orders_n + ' pedido(s)</div></div>' +
    (!r.pickup_released ? '<div class="cel-card warn"><div class="s">A coleta desta invoice ainda NÃO foi liberada no portal.</div></div>' : !r.paid ? '<div class="cel-card warn"><div class="s">Atenção: ainda tem saldo a pagar nesta invoice.</div></div>' : '') +
    // COLETA QUE JÁ FOI FEITA (25/12, migrations 449/450): administrador, Vitor e Eduardo
    (CEL.podePassada ? '<div class="cel-chips" id="cl-modo"><button class="cel-chip on" onclick="CEL.colModo(false)">Coleta agora</button><button class="cel-chip" onclick="CEL.colModo(true)">Já foi feita</button></div>' +
      '<div class="cel-form" id="cl-qd-bx" style="display:none"><label>Data e hora em que foi coletado<input id="cl-qd" type="datetime-local" max="' + CEL.colLocal(new Date()) + '"></label>' +
      '<label>Por que não foi registrado na hora?' + (DATA.isAdmin ? ' (se quiser)' : '') + '<input id="cl-mot" placeholder="motivo" style="text-transform:none"></label></div>' : '') +
    '<div class="cel-form"><label>Responsável pela coleta<input id="cl-resp" value="' + CEL.esc(resp) + '" placeholder="nome de quem está levando" style="text-transform:none"></label>' +
    '<label>OBS (se necessário)<textarea id="cl-obs" rows="2" style="width:100%;font-size:17px;padding:12px;border-radius:12px;border:0;background:#33302b;color:#fff;margin-top:4px;font-family:inherit"></textarea></label></div>' +
    '<input type="file" id="cl-cam" accept="image/*" capture="environment" style="display:none" onchange="CEL.colFoto(this)">' +
    '<input type="file" id="cl-gal" accept="image/*" multiple style="display:none" onchange="CEL.colFoto(this)">' +
    '<button class="cel-go blue" id="cl-fbt" onclick="CEL.$(CEL.col && CEL.col.passada ? \'cl-gal\' : \'cl-cam\').click()">📷 Tirar foto do carregamento</button>' +
    '<div id="cl-fotos" class="cel-chips"></div>' +
    '<div id="cl-sig-bx"><div class="cel-form"><label>Rubrica de quem está coletando</label></div>' +
    '<div style="margin:0 14px;position:relative"><canvas id="cl-sig" style="width:100%;height:170px;background:#fff;border-radius:12px;touch-action:none;display:block"></canvas>' +
    '<button onclick="CEL.colSigLimpa()" style="position:absolute;top:6px;right:8px;border:0;background:#4a463f;color:#fff;border-radius:8px;padding:4px 10px;font-size:13px">limpar</button>' +
    '<div class="cel-msg" style="margin:4px 0 0">' + CEL.esc(new Date().toLocaleString('pt-BR')) + '</div></div></div>' +
    '<div id="cl-res"></div>' +
    '<button class="cel-go" id="cl-ok" onclick="CEL.colSalvar(this)">✓ Marcar como coletado</button>' +
    '<button class="cel-link" onclick="CEL.telaColeta()">voltar pras invoices</button>');
  CEL.colFotos();
  CEL.colSigLiga();
};
/* COLETA QUE JÁ FOI FEITA (25/12, migration 449) — Matt: "tenho a foto, mas ele só permite
 * na hora, o que é certo; mas eu, como administrador, gostaria de dar a baixa". Data/hora
 * real da coleta, foto da galeria, sem rubrica. 450: Vitor e Eduardo também podem, com MOTIVO
 * obrigatório; o resto da equipe continua só na hora. */
CEL.colLocal = function (d) { return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
CEL.colModo = function (passada) {
  if (!CEL.col || !CEL.podePassada) return;
  CEL.col.passada = !!passada;
  const b = document.querySelectorAll('#cl-modo .cel-chip');
  if (b[0]) b[0].classList.toggle('on', !passada);
  if (b[1]) b[1].classList.toggle('on', !!passada);
  CEL.$('cl-qd-bx').style.display = passada ? '' : 'none';
  CEL.$('cl-sig-bx').style.display = passada ? 'none' : '';
  CEL.$('cl-fbt').textContent = passada ? '🖼️ Escolher fotos salvas' : '📷 Tirar foto do carregamento';
  CEL.$('cl-res').innerHTML = '';
  CEL.colFotos();
};
// RUBRICA (03/12, Matt: "deve assinar que coletou no celular mesmo, só uma rubrica")
CEL.colSigLiga = function () {
  const cv = CEL.$('cl-sig'); if (!cv) return;
  const r = cv.getBoundingClientRect(); const k = window.devicePixelRatio || 1;
  cv.width = Math.round(r.width * k); cv.height = Math.round(r.height * k);
  const ctx = cv.getContext('2d'); ctx.scale(k, k); ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
  CEL.colSigOk = false; let dn = false;
  const pt = function (e) { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  cv.onpointerdown = function (e) { dn = true; cv.setPointerCapture(e.pointerId); const p = pt(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
  cv.onpointermove = function (e) { if (!dn) return; const p = pt(e); ctx.lineTo(p.x, p.y); ctx.stroke(); CEL.colSigOk = true; };
  cv.onpointerup = cv.onpointercancel = function () { dn = false; };
};
CEL.colSigLimpa = function () { const cv = CEL.$('cl-sig'); if (!cv) return; cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); CEL.colSigOk = false; };
CEL.colReduz = function (file, maior) {
  return new Promise(function (ok, erro) {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = function () {
      const max = maior || 1600; let w = img.naturalWidth, h = img.naturalHeight; const k = Math.min(1, max / Math.max(w, h));
      w = Math.round(w * k); h = Math.round(h * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      c.toBlob(function (b) { b ? ok(b) : erro(new Error('foto')); }, 'image/jpeg', 0.82);
    };
    img.onerror = function () { URL.revokeObjectURL(url); erro(new Error('Não consegui ler a foto.')); };
    img.src = url;
  });
};
CEL.colFoto = async function (inp) {
  const fs = Array.from(inp.files || []); inp.value = ''; // copia antes de limpar: a lista do input esvazia junto
  const col = CEL.col; if (!fs.length || !col) return;
  for (const f of fs) {
    try { const b = await CEL.colReduz(f); if (CEL.col !== col) return; col.fotos.push({ blob: b, url: URL.createObjectURL(b) }); CEL.colFotos(); }
    catch (e) { CEL.card('cl-res', 'err', '<div class="s">' + CEL.esc(e.message || e) + '</div>'); }
  }
};
CEL.colFotos = function () {
  const el = CEL.$('cl-fotos'); if (!el || !CEL.col) return;
  el.innerHTML = CEL.col.fotos.map(function (f, i) {
    return '<div style="position:relative"><img src="' + f.url + '" style="width:96px;height:96px;object-fit:cover;border-radius:10px;display:block">' +
      '<button onclick="CEL.colTira(' + i + ')" style="position:absolute;top:2px;right:2px;border:0;border-radius:50%;width:26px;height:26px;background:#a3362e;color:#fff">×</button></div>';
  }).join('') + (CEL.col.fotos.length ? '' : '<div class="cel-msg" style="margin:0">Nenhuma foto ainda (' + (CEL.col.passada ? 'escolha' : 'tire') + ' pelo menos uma).</div>');
};
CEL.colTira = function (i) { if (CEL.col) { CEL.col.fotos.splice(i, 1); CEL.colFotos(); } };
CEL.colSalvar = async function (btn) {
  const c = CEL.col; if (!c) return;
  const resp = ((CEL.$('cl-resp') || {}).value || '').trim();
  if (!resp) { CEL.card('cl-res', 'err', '<div class="s">Coloque o nome do responsável pela coleta.</div>'); return; }
  if (!c.fotos.length) { CEL.card('cl-res', 'err', '<div class="s">' + (c.passada ? 'Escolha' : 'Tire') + ' pelo menos uma foto do carregamento.</div>'); return; }
  const passada = !!c.passada && CEL.podePassada;
  const motivo = passada ? ((CEL.$('cl-mot') || {}).value || '').trim() : '';
  const quando = passada ? new Date((CEL.$('cl-qd') || {}).value || '') : new Date();
  if (passada && isNaN(quando)) { CEL.card('cl-res', 'err', '<div class="s">Coloque a data e a hora em que foi coletado.</div>'); return; }
  if (passada && quando > new Date()) { CEL.card('cl-res', 'err', '<div class="s">A data da coleta não pode ser no futuro.</div>'); return; }
  if (passada && !motivo && !DATA.isAdmin) { CEL.card('cl-res', 'err', '<div class="s">Escreva por que a coleta não foi registrada na hora.</div>'); return; }
  if (!passada && !CEL.colSigOk) { CEL.card('cl-res', 'err', '<div class="s">Falta a rubrica de quem está coletando.</div>'); return; }
  const obs = ((CEL.$('cl-obs') || {}).value || '').trim();
  const sigUrl = passada ? null : CEL.$('cl-sig').toDataURL('image/png');
  try { localStorage.setItem(CEL.COL_RESP, resp); } catch (e) { /* ok */ }
  btn.disabled = true;
  const id = c.id || ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, function (x) { return (x ^ Math.random() * 16 >> x / 4).toString(16); });
  const fotos = [];
  try {
    for (let i = 0; i < c.fotos.length; i++) {
      btn.textContent = 'Enviando foto ' + (i + 1) + ' de ' + c.fotos.length + '…';
      const path = id + '/' + String(i + 1).padStart(2, '0') + '.jpg';
      const up = await DATA.sb().storage.from('pickup-photos').upload(path, c.fotos[i].blob, { contentType: 'image/jpeg', upsert: true });
      if (up.error) throw up.error;
      fotos.push({ path: path, name: String(i + 1).padStart(2, '0') + '.jpg' });
    }
    // rubrica
    let sigPath = null;
    if (sigUrl) {
      btn.textContent = 'Enviando a rubrica…';
      const sigBlob = await (await fetch(sigUrl)).blob();
      sigPath = id + '/rubrica.png';
      const us = await DATA.sb().storage.from('pickup-photos').upload(sigPath, sigBlob, { contentType: 'image/png', upsert: true });
      if (us.error) throw us.error;
    }
    // volumes e peso (erp.packages dos pedidos)
    let vol = null, peso = null;
    try {
      const pk = await CEL.erp().from('packages').select('peso_kg').in('order_id', c.inv.order_ids);
      if (!pk.error && (pk.data || []).length) { vol = pk.data.length; peso = Math.round(pk.data.reduce(function (t, x) { return t + (Number(x.peso_kg) || 0); }, 0) * 10) / 10; }
    } catch (e) { /* sem volumes */ }
    // PDF do comprovante
    btn.textContent = 'Montando o PDF…';
    let pdfPath = null;
    try {
      const pdf = await CEL.colPdf({ inv: c.inv, resp: resp, obs: obs, quando: quando, sig: sigUrl, fotos: c.fotos, vol: vol, peso: peso, quem: CEL.quem() });
      pdfPath = id + '/comprovante-coleta-' + String(c.inv.invoice_number).replace(/[^\w-]+/g, '_') + '.pdf';
      const upp = await DATA.sb().storage.from('pickup-photos').upload(pdfPath, pdf, { contentType: 'application/pdf', upsert: true });
      if (upp.error) throw upp.error;
    } catch (e) { console.warn('[coleta] pdf', e); pdfPath = null; }
    btn.textContent = 'Gravando a coleta…';
    const r = passada ? await DATA.sb().rpc('admin_pickup_register_past', { p_id: id, p_invoice: c.inv.invoice_number, p_order_ids: c.inv.order_ids, p_responsible: resp, p_picked_at: quando.toISOString(), p_photos: fotos, p_note: obs,
      p_extra: { pdf_path: pdfPath, volumes_n: vol, weight_kg: peso, late_reason: motivo } })
      : await DATA.sb().rpc('erp_pickup_register', { p_id: id, p_invoice: c.inv.invoice_number, p_order_ids: c.inv.order_ids, p_responsible: resp, p_photos: fotos, p_note: obs,
      p_extra: { signature_path: sigPath, pdf_path: pdfPath, volumes_n: vol, weight_kg: peso } });
    if (r.error) throw r.error;
    CEL.render(CEL.topo('Coleta') + '<div class="cel-card ok"><div class="t">✓ Coletado</div><div class="s">' + CEL.esc(CEL.colNome(c.inv)) + ' · ' + CEL.esc(c.inv.store || '') + '</div>' +
      '<div class="k">' + CEL.esc(resp) + ' · ' + fotos.length + ' foto(s) · ' + CEL.hora(quando.toISOString()) + (vol ? ' · ' + vol + ' volume(s)' : '') + (peso ? ' · ' + peso + ' kg' : '') + '</div>' +
      (pdfPath ? '<div class="k">PDF do comprovante salvo (Central e ERP).</div>' : '<div class="k">Coleta gravada, mas o PDF não foi gerado.</div>') + '</div>' +
      '<button class="cel-go" onclick="CEL.telaColeta()">Outra coleta</button><button class="cel-link" onclick="CEL.home()">início</button>');
    CEL.col = null;
  } catch (e) {
    btn.disabled = false; btn.textContent = '✓ Marcar como coletado';
    CEL.card('cl-res', 'err', '<div class="s">Não gravou: ' + CEL.esc(/admin_pickup_register_past/.test((e && e.message) || '') ? 'falta rodar a migration 449 no Supabase.' : CEL.erro(e)) + '</div>');
  }
};

// PDF DO COMPROVANTE DE COLETA (jsPDF carregado só aqui). White label: sem a marca da fábrica.
CEL.colJsPdf = function () {
  if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  return new Promise(function (ok, erro) {
    const sc = document.createElement('script');
    sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
    sc.onload = function () { ok(window.jspdf.jsPDF); }; sc.onerror = function () { erro(new Error('Sem internet pra montar o PDF.')); };
    document.head.appendChild(sc);
  });
};
CEL.colDataUrl = function (blob) { return new Promise(function (ok) { const fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.readAsDataURL(blob); }); };
CEL.colTam = function (url) { return new Promise(function (ok) { const i = new Image(); i.onload = function () { ok({ w: i.naturalWidth, h: i.naturalHeight }); }; i.onerror = function () { ok({ w: 4, h: 3 }); }; i.src = url; }); };
CEL.colPdf = async function (d) {
  const JsPDF = await CEL.colJsPdf();
  const doc = new JsPDF({ unit: 'mm', format: 'letter' });
  const W = 215.9, M = 14; let y = 16;
  const dt = d.quando.toLocaleDateString('en-US') + ' ' + d.quando.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  doc.setFillColor(31, 29, 26); doc.rect(0, 0, W, 26, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text('PICKUP RECEIPT', M, 15);
  doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.text('Comprovante de coleta', M, 21);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(CEL.colSemCob(d.inv) ? 'Order ' + (d.inv.order_nos || []).join(', ') + ' (no charge)' : 'Invoice ' + String(d.inv.invoice_number), W - M, 15, { align: 'right' });
  doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.text(dt, W - M, 21, { align: 'right' });
  y = 36; doc.setTextColor(40, 36, 30);
  const linha = function (rot, val, x, yy) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(120, 112, 100); doc.text(rot.toUpperCase(), x, yy); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(40, 36, 30); doc.text(String(val || '—'), x, yy + 6); };
  linha('Store', d.inv.store, M, y); linha('Client', d.inv.client, M + 95, y); y += 16;
  linha('PO', d.inv.po, M, y); linha('Orders', (d.inv.order_nos || []).join(', ') || d.inv.orders_n, M + 95, y); y += 16;
  linha('Volumes', d.vol != null ? d.vol : '—', M, y); linha('Weight', d.peso != null ? d.peso + ' kg (' + Math.round(d.peso * 2.20462) + ' lb)' : '—', M + 48, y); linha('Pickup date / time', dt, M + 95, y); y += 18;
  if (d.obs) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(120, 112, 100); doc.text('NOTES / OBS', M, y); doc.setTextColor(40, 36, 30); doc.setFontSize(11); const l = doc.splitTextToSize(d.obs, W - 2 * M); doc.text(l, M, y + 6); y += 8 + l.length * 5; }
  // assinatura
  doc.setDrawColor(200, 192, 180); doc.roundedRect(M, y, W - 2 * M, 40, 2, 2);
  if (d.sig) doc.addImage(d.sig, 'PNG', M + 4, y + 2, 80, 26);
  else { doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(120, 112, 100); doc.text('No signature - entered later, on ' + new Date().toLocaleDateString('en-US'), M + 4, y + 18); doc.setTextColor(40, 36, 30); }
  doc.line(M + 4, y + 30, M + 90, y + 30);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(d.resp, M + 4, y + 35);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(120, 112, 100);
  doc.text((d.sig ? 'Picked up by (signature) — ' : 'Picked up by — ') + dt, M + 4, y + 39);
  doc.text('Registered by: ' + (d.quem || '—'), W - M - 4, y + 39, { align: 'right' });
  doc.setTextColor(40, 36, 30);
  y += 48;
  // fotos, 2 por linha
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('Load photos (' + d.fotos.length + ')', M, y); y += 4;
  const cw = (W - 2 * M - 6) / 2; let rowH = 0;
  for (let i = 0; i < d.fotos.length; i++) {
    const url = await CEL.colDataUrl(d.fotos[i].blob); const t = await CEL.colTam(url);
    const h = Math.min(cw * t.h / t.w, 110);
    const w = h * t.w / t.h;
    const col = i % 2;
    if (col === 0 && y + 110 > 270) { doc.addPage(); y = 16; }
    doc.addImage(url, 'JPEG', M + col * (cw + 6) + (cw - w) / 2, y, w, h);
    rowH = Math.max(rowH, h);
    if (col === 1 || i === d.fotos.length - 1) { y += rowH + 6; rowH = 0; }
  }
  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) { doc.setPage(p); doc.setFontSize(8); doc.setTextColor(150, 142, 130); doc.text((CEL.colSemCob(d.inv) ? 'Order ' + (d.inv.order_nos || []).join(', ') : 'Invoice ' + d.inv.invoice_number) + ' · ' + dt + ' · page ' + p + '/' + n, W / 2, 274, { align: 'center' }); }
  return doc.output('blob');
};

/* CONSULTAR RETALHOS (03/12, Matt: "escolhe a cor lá em cima e consulta todos os retalhos
 * em disponibilidade e os em estoque porém já comprometidos com próximos planos").
 * Disponível = status disponivel; Comprometido = status reservado (consumed_by_plan_id =
 * plano que vai usar). Só leitura. */
CEL.retConsulta = async function () {
  CEL.tela = 'retalho-consulta'; CEL._religa = null;
  CEL.render(CEL.topo('Consultar retalhos') + '<div class="cel-form"><label>Cor<select id="rc-cor" onchange="CEL.retConsLista()"><option value="">Carregando…</option></select></label></div><div id="rc-lista" class="cel-lista"></div>');
  const r = await CEL.erp().from('offcuts').select('id, code, color_id, color_name, espessura_mm, width_mm, height_mm, status, location, consumed_by_plan_id, created_at').in('status', ['disponivel', 'reservado', 'aguardando']).limit(3000);
  if (r.error) { CEL.$('rc-lista').innerHTML = '<div class="cel-card err"><div class="s">' + CEL.esc(CEL.erro(r.error)) + '</div></div>'; return; }
  CEL.retTodos = r.data || [];
  const pids = Array.from(new Set(CEL.retTodos.map(function (o) { return o.consumed_by_plan_id; }).filter(Boolean)));
  CEL.retPlanos = {};
  if (pids.length) {
    try {
      const p = await CEL.erp().from('cut_plans').select('id, code, version, batch_id, batches(code)').in('id', pids);
      (p.data || []).forEach(function (x) { CEL.retPlanos[x.id] = x.code || ((x.batches && x.batches.code) ? x.batches.code + ' v' + x.version : 'plano'); });
    } catch (e) { /* sem nome do plano */ }
  }
  const cores = {};
  CEL.retTodos.forEach(function (o) { if (o.status === 'aguardando') return; const k = o.color_name || '—'; cores[k] = (cores[k] || 0) + 1; });
  let ult = ''; try { ult = localStorage.getItem('cel_ret_cons_cor') || ''; } catch (e) { /* ok */ }
  const nomes = Object.keys(cores).sort(function (a, b) { return a.localeCompare(b); });
  CEL.$('rc-cor').innerHTML = '<option value="">— escolha a cor —</option>' + nomes.map(function (n) { return '<option value="' + CEL.esc(n) + '"' + (n === ult ? ' selected' : '') + '>' + CEL.esc(n) + ' (' + cores[n] + ')</option>'; }).join('');
  CEL.retConsLista();
};
CEL.retConsLista = function () {
  const el = CEL.$('rc-lista'); if (!el) return;
  const cor = (CEL.$('rc-cor') || {}).value || '';
  try { localStorage.setItem('cel_ret_cons_cor', cor); } catch (e) { /* ok */ }
  if (!cor) { el.innerHTML = '<div class="cel-msg">Escolha a cor lá em cima.</div>'; return; }
  const da = (CEL.retTodos || []).filter(function (o) { return (o.color_name || '—') === cor; })
    .sort(function (a, b) { return (b.width_mm * b.height_mm) - (a.width_mm * a.height_mm); });
  const item = function (o) {
    const plano = o.status === 'reservado' ? (CEL.retPlanos[o.consumed_by_plan_id] || 'próximo plano') : '';
    return '<div class="cel-item"><div><b>' + CEL.mm(o.width_mm) + ' × ' + CEL.mm(o.height_mm) + ' mm · ' + CEL.mm(o.espessura_mm) + '</b>' +
      '<small>' + CEL.esc(o.code) + (o.location ? ' · 📍 ' + CEL.esc(o.location) : '') + (plano ? ' · vai pro ' + CEL.esc(plano) : '') + '</small></div>' +
      (o.status === 'disponivel' ? '<button title="Tirar do estoque" onclick="CEL.retConsTira(\'' + o.id + '\')" style="color:#f0a39c">🗑</button>' : '') + '</div>';
  };
  const disp = da.filter(function (o) { return o.status === 'disponivel'; });
  const res = da.filter(function (o) { return o.status === 'reservado'; });
  const agu = da.filter(function (o) { return o.status === 'aguardando'; });
  const m2 = function (l) { return (l.reduce(function (t, o) { return t + o.width_mm * o.height_mm; }, 0) / 1e6).toFixed(2).replace('.', ','); };
  el.innerHTML = '<div class="cel-card ok" style="margin:6px 0 8px"><div class="s">Disponíveis: <b>' + disp.length + '</b> · ' + m2(disp) + ' m²</div></div>' +
    (disp.length ? disp.map(item).join('') : '<div class="cel-msg">Nenhum disponível.</div>') +
    '<div class="cel-card warn" style="margin:14px 0 8px"><div class="s">Comprometidos com próximos planos: <b>' + res.length + '</b> · ' + m2(res) + ' m²</div></div>' +
    (res.length ? res.map(item).join('') : '<div class="cel-msg">Nenhum comprometido.</div>') +
    (agu.length ? '<div class="cel-card" style="margin:14px 0 8px"><div class="s">Ainda vão sair do corte (planos não cortados): <b>' + agu.length + '</b> · ' + m2(agu) + ' m²</div></div>' + agu.map(item).join('') : '');
};

// tirar do estoque um retalho NÃO comprometido (03/12, Matt). Vira 'descartado' (fica no
// histórico do ERP, dá pra reativar lá); comprometido com plano não tem o botão.
CEL.retConsTira = async function (id) {
  const o = (CEL.retTodos || []).find(function (x) { return x.id === id; }); if (!o) return;
  if (o.status !== 'disponivel') return;
  if (!confirm('Tirar do estoque o retalho ' + o.code + ' (' + CEL.mm(o.width_mm) + ' × ' + CEL.mm(o.height_mm) + ' mm)?')) return;
  const { error } = await CEL.erp().from('offcuts').update({ status: 'descartado', updated_at: new Date().toISOString() }).eq('id', id).eq('status', 'disponivel');
  if (error) { alert('Não deu: ' + CEL.erro(error)); return; }
  CEL.retTodos = CEL.retTodos.filter(function (x) { return x.id !== id; });
  CEL.retConsLista();
};

/* ACOMPANHAMENTO DIÁRIO — só administrador (04/12, Matt: "botão só pra adm de
 * acompanhamento diário, com peças apontadas, entradas de pedidos pagos").
 * Dia escolhido (hoje por padrão, ‹ › muda): peças apontadas (por lote), pedidos
 * pagos (entrada/total, com valor), pedidos liberados pra produção e coletas.
 * Só leitura. Datas no fuso do celular. */
CEL.telaDia = function (desloc) {
  if (!DATA.isAdmin) return CEL.home();
  CEL.tela = 'dia'; CEL._religa = null;
  if (desloc == null) CEL.diaRef = new Date(); else { const d = new Date(CEL.diaRef || new Date()); d.setDate(d.getDate() + desloc); CEL.diaRef = d; }
  const d = CEL.diaRef;
  const hoje = new Date(); const ehHoje = d.toDateString() === hoje.toDateString();
  CEL.render(CEL.topo('Acompanhamento') +
    '<div style="display:flex;align-items:center;gap:8px;margin:0 14px 6px">' +
      '<button class="cel-chip" onclick="CEL.telaDia(-1)">‹</button>' +
      '<div style="flex:1;text-align:center;font-size:18px;font-weight:700">' + (ehHoje ? 'Hoje · ' : '') + d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) + '</div>' +
      '<button class="cel-chip" onclick="CEL.telaDia(1)"' + (ehHoje ? ' disabled style="opacity:.3"' : '') + '>›</button>' +
    '</div><div id="dia-val"></div><div id="dia-res"><div class="cel-msg">Carregando…</div></div>' +
    '<div id="dia-hist"></div>' +
    '<button class="cel-link" onclick="CEL.telaDia(0)">↻ atualizar</button>');
  CEL.diaCarrega(d);
  CEL.diaValorCarrega(d);
};
CEL.diaCarrega = async function (d) {
  const ini = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const fim = new Date(ini.getTime() + 86400000);
  const a = ini.toISOString(), b = fim.toISOString();
  const sb = DATA.sb(); const erp = CEL.erp();
  const din = function (v) { return '$' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  const no = function (o) { return String(o.factory_number || '').padStart(5, '0'); };
  let html = '';
  // 1) peças apontadas
  try {
    let ap = []; for (let de = 0; de < 50000; de += 1000) { const r = await erp.from('piece_scans').select('batch_id').gte('scanned_at', a).lt('scanned_at', b).range(de, de + 999); if (r.error) throw r.error; ap = ap.concat(r.data || []); if ((r.data || []).length < 1000) break; }
    const por = {}; ap.forEach(function (x) { por[x.batch_id] = (por[x.batch_id] || 0) + 1; });
    const todos = Object.keys(por); const cod = {}, rt = {};
    if (todos.length) { const r = await erp.from('batches').select('id, code, name').in('id', todos); (r.data || []).forEach(function (x) { cod[x.id] = x.code + (x.name ? ' · ' + x.name : ''); if (LOTES.ehRefazer(x)) rt[x.id] = true; }); }
    // 29/12 (Matt: "não contabilizam como produção, é retrabalho"): lote de refazer à parte
    const cartao = function (tit, cls, ids) {
      return '<div class="cel-card ' + cls + '"><div class="k">' + tit + '</div><div class="t">' + ids.reduce(function (n, id) { return n + por[id]; }, 0) + '</div>' +
        ids.sort(function (x, y) { return por[y] - por[x]; }).map(function (id) { return '<div class="s">' + CEL.esc(cod[id] || 'lote') + ' — <b>' + por[id] + '</b></div>'; }).join('') + '</div>';
    };
    const idsRt = todos.filter(function (id) { return rt[id]; });
    html += cartao('PEÇAS APONTADAS', 'ok', todos.filter(function (id) { return !rt[id]; })) + (idsRt.length ? cartao('RETRABALHO (peças refeitas, fora da produção)', 'err', idsRt) : '');
  } catch (e) { html += '<div class="cel-card err"><div class="s">Peças: ' + CEL.esc(CEL.erro(e)) + '</div></div>'; }
  // 2) pedidos pagos no dia (total ou entrada/50%)
  try {
    const cols = 'id, factory_number, po_name, client_name, account_id, invoice_number, invoice_total, price_net_total, amount_paid, paid_at, qbo_paid_at, pay_deposit_at, pay_half_at, finance_released_at';
    let r = await sb.from('orders').select(cols).or('paid_at.gte.' + a + ',qbo_paid_at.gte.' + a + ',pay_deposit_at.gte.' + a + ',pay_half_at.gte.' + a + ',finance_released_at.gte.' + a).limit(1000);
    if (r.error) r = await sb.from('orders').select(cols.replace(', pay_half_at', '')).or('paid_at.gte.' + a + ',qbo_paid_at.gte.' + a + ',pay_deposit_at.gte.' + a + ',finance_released_at.gte.' + a).limit(1000);
    if (r.error) throw r.error;
    const no_dia = function (v) { return v && v >= a && v < b; };
    const os = r.data || [];
    const accIds = Array.from(new Set(os.map(function (o) { return o.account_id; }).filter(Boolean))); const loja = {};
    if (accIds.length) { const ra = await sb.from('accounts').select('id, trade_name, legal_name').in('id', accIds); (ra.data || []).forEach(function (x) { loja[x.id] = x.trade_name || x.legal_name; }); }
    const tot = function (o) { return Number(o.invoice_total) || Number(o.price_net_total) || 0; };
    const pagos = os.filter(function (o) { return no_dia(o.paid_at) || no_dia(o.qbo_paid_at); });
    const entradas = os.filter(function (o) { return !pagos.includes(o) && (no_dia(o.pay_deposit_at) || no_dia(o.pay_half_at)); });
    const lib = os.filter(function (o) { return no_dia(o.finance_released_at); });
    const linha = function (o, v) { return '<div class="s">' + no(o) + ' · ' + CEL.esc(loja[o.account_id] || '—') + ' · ' + CEL.esc(o.po_name || o.client_name || '') + (v != null ? ' — <b>' + din(v) + '</b>' : '') + '</div>'; };
    const somaP = pagos.reduce(function (t, o) { return t + tot(o); }, 0);
    const somaE = entradas.reduce(function (t, o) { return t + (Number(o.amount_paid) || tot(o) / 2); }, 0);
    html += '<div class="cel-card" style="background:#1f3d5a"><div class="k">PEDIDOS PAGOS (TOTAL)</div><div class="t">' + pagos.length + ' · ' + din(somaP) + '</div>' + pagos.map(function (o) { return linha(o, tot(o)); }).join('') + '</div>';
    html += '<div class="cel-card" style="background:#3d3560"><div class="k">ENTRADAS (50%)</div><div class="t">' + entradas.length + ' · ' + din(somaE) + '</div>' + entradas.map(function (o) { return linha(o, Number(o.amount_paid) || tot(o) / 2); }).join('') + '</div>';
    html += '<div class="cel-card"><div class="k">LIBERADOS PRA PRODUÇÃO</div><div class="t">' + lib.length + '</div>' + lib.map(function (o) { return linha(o, null); }).join('') + '</div>';
  } catch (e) { html += '<div class="cel-card err"><div class="s">Pedidos: ' + CEL.esc(CEL.erro(e)) + '</div></div>'; }
  // 3) coletas (migration 383)
  try {
    const r = await sb.from('order_pickups').select('invoice_number, responsible_name, volumes_n, picked_at').gte('picked_at', a).lt('picked_at', b);
    if (!r.error) html += '<div class="cel-card" style="background:#4d3c14"><div class="k">COLETAS</div><div class="t">' + (r.data || []).length + '</div>' +
      (r.data || []).map(function (p) { return '<div class="s">' + CEL.esc(p.invoice_number ? CEL.colNome(p) : 'Invoice —') + ' · ' + CEL.esc(p.responsible_name) + (p.volumes_n ? ' · ' + p.volumes_n + ' vol.' : '') + ' · ' + new Date(p.picked_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '</div>'; }).join('') + '</div>';
  } catch (e) { /* sem a 383 */ }
  const el = CEL.$('dia-res'); if (el) el.innerHTML = html;
};

/* VALOR PROCESSADO (04/12, Matt: "quanto cobramos cada peça apontada, valor total
 * processado no dia, com histórico"). Cada peça vale o líquido do pedido (sem tax:
 * price_net_total, senão invoice_total − tax) ÷ nº de peças do pedido (soma de
 * batch_pieces.quantity em todos os lotes). Peça sem pedido (refazer) = $0.
 * Histórico = últimos 30 dias até o dia escolhido. */
CEL.DIA_HIST = 30;
CEL.diaValorCarrega = async function (d) {
  const din = function (v) { return '$' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  const fim = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  const ini = new Date(fim.getTime() - CEL.DIA_HIST * 86400000);
  const erp = CEL.erp(), sb = DATA.sb();
  try {
    let sc = [];
    for (let de = 0; de < 300000; de += 1000) {
      const r = await erp.from('piece_scans').select('batch_id, order_id, batch_piece_id, scanned_at').gte('scanned_at', ini.toISOString()).lt('scanned_at', fim.toISOString()).range(de, de + 999);
      if (r.error) throw r.error; sc = sc.concat(r.data || []); if ((r.data || []).length < 1000) break;
    }
    const oids = Array.from(new Set(sc.map(function (x) { return x.order_id; }).filter(Boolean)));
    const valor = {}, pecas = {};
    for (let i = 0; i < oids.length; i += 150) {
      const part = oids.slice(i, i + 150);
      const ro = await sb.from('orders').select('id, price_net_total, invoice_total, tax_amount').in('id', part);
      (ro.data || []).forEach(function (o) { valor[o.id] = o.price_net_total != null ? Number(o.price_net_total) : (Number(o.invoice_total) || 0) - (Number(o.tax_amount) || 0); });
      for (let de = 0; de < 100000; de += 1000) {
        const rp = await erp.from('batch_pieces').select('order_id, quantity').in('order_id', part).range(de, de + 999);
        if (rp.error) break;
        (rp.data || []).forEach(function (p) { pecas[p.order_id] = (pecas[p.order_id] || 0) + (Number(p.quantity) || 0); });
        if ((rp.data || []).length < 1000) break;
      }
    }
    const porPeca = function (oid) { return oid && pecas[oid] > 0 ? (valor[oid] || 0) / pecas[oid] : 0; };
    // CUSTO DE MATERIAL da peça (04/12, Matt: "custo de cada peça, com referência nossos custos,
    // sem mão de obra, só material"): chapa (área × colors.sheet_price_per_m2) + fita
    // (metros × colors.edge_price_per_linear_m), a mesma conta do pricing.js. Ferragem não entra.
    const bpIds = Array.from(new Set(sc.map(function (x) { return x.batch_piece_id; }).filter(Boolean)));
    const bp = {};
    for (let i = 0; i < bpIds.length; i += 150) {
      const r = await erp.from('batch_pieces').select('id, comprimento_mm, largura_mm, color_id, edge_banding, edge_band_m').in('id', bpIds.slice(i, i + 150));
      (r.data || []).forEach(function (p) { bp[p.id] = p; });
    }
    const corIds = Array.from(new Set(Object.values(bp).map(function (p) { return p.color_id; }).filter(Boolean)));
    const cor = {};
    if (corIds.length) { const rc = await sb.from('colors').select('id, sheet_price_per_m2, edge_price_per_linear_m').in('id', corIds); (rc.data || []).forEach(function (c) { cor[c.id] = c; }); }
    const custoPeca = function (bid) {
      const p = bp[bid]; if (!p) return 0; const c = cor[p.color_id] || {};
      const C = Number(p.comprimento_mm) / 1000, L = Number(p.largura_mm) / 1000;
      const fita = Number(p.edge_band_m) > 0 ? Number(p.edge_band_m) : (p.edge_banding === 4 ? 2 * (C + L) : p.edge_banding === 2 ? 2 * C : 0);
      return C * L * (Number(c.sheet_price_per_m2) || 0) + fita * (Number(c.edge_price_per_linear_m) || 0);
    };
    const dias = {}, rtb = await LOTES.idsRefazer();
    sc.forEach(function (x) {
      const t = new Date(x.scanned_at); const k = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
      const dd = dias[k] || (dias[k] = { n: 0, v: 0, c: 0 }); if (rtb.has(x.batch_id)) dd.r = (dd.r || 0) + 1; else dd.n += 1; dd.v += porPeca(x.order_id); dd.c += custoPeca(x.batch_piece_id);
    });
    // FERRAGENS saem com a COLETA (04/12, Matt): custo das ferragens do pedido inteiro
    // (dobradiça, corrediça, lift, suporte, itens comprados — do breakdown do pedido)
    // entra no dia em que o pedido foi coletado (order_pickups, migration 383).
    const hwDe = function (lista, mult) {
      let t = 0;
      (lista || []).forEach(function (e) {
        if (!e) return;
        // peça-folha: purchased_cost já inclui suporte e lift (pricing.js); peça-módulo: lift à parte
        t += ((Number(e.hinge_cost) || 0) + (Number(e.slide_cost) || 0) + (e.is_module ? (Number(e.lift_cost) || 0) : (Number(e.purchased_cost) || 0))) * mult;
        if (Array.isArray(e.child_breakdown) && e.child_breakdown.length) t += hwDe(e.child_breakdown, mult * (Number(e.quantity) || 1));
      });
      return t;
    };
    try {
      const rp = await sb.from('order_pickups').select('order_ids, picked_at').gte('picked_at', ini.toISOString()).lt('picked_at', fim.toISOString());
      if (!rp.error && (rp.data || []).length) {
        const ids = Array.from(new Set(rp.data.reduce(function (a, p) { return a.concat(p.order_ids || []); }, [])));
        const hwPed = {};
        for (let i = 0; i < ids.length; i += 50) {
          const ri = await sb.from('order_items').select('order_id, quantity, breakdown').in('order_id', ids.slice(i, i + 50));
          (ri.data || []).forEach(function (it) { hwPed[it.order_id] = (hwPed[it.order_id] || 0) + hwDe(it.breakdown, Number(it.quantity) || 1); });
        }
        rp.data.forEach(function (p) {
          const t = new Date(p.picked_at); const k = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
          const dd = dias[k] || (dias[k] = { n: 0, v: 0, c: 0 });
          dd.f = (dd.f || 0) + (p.order_ids || []).reduce(function (a, id) { return a + (hwPed[id] || 0); }, 0);
        });
      }
    } catch (e) { /* sem a 383 */ }
    const kD = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const hoje = dias[kD] || { n: 0, v: 0, c: 0 }; hoje.f = hoje.f || 0;
    const ev = CEL.$('dia-val');
    if (ev) ev.innerHTML = '<div class="cel-card" style="background:#2f5d3f"><div class="k">VALOR PROCESSADO NO DIA (peças apontadas × valor da peça, sem tax)</div>' +
      '<div class="t">' + din(hoje.v) + '</div><div class="s">' + hoje.n + ' peça(s) · média ' + din(hoje.n ? hoje.v / hoje.n : 0) + ' por peça</div>' +
      '<div class="s" style="margin-top:8px">Custo de material (chapa + fita): <b>' + din(hoje.c) + '</b> · média ' + din(hoje.n ? hoje.c / hoje.n : 0) + ' por peça</div>' +
      (hoje.r ? '<div class="s">Retrabalho: <b>' + hoje.r + ' peça(s)</b>, fora da conta de peças. O material delas entra no custo.</div>' : '') +
      '<div class="s">Ferragens dos pedidos coletados no dia: <b>' + din(hoje.f) + '</b></div>' +
      '<div class="t" style="margin-top:6px;color:' + (hoje.v - hoje.c - hoje.f >= 0 ? '#bff0cf' : '#ffb4ab') + '">Resto: ' + din(hoje.v - hoje.c - hoje.f) + (hoje.v > 0 ? ' <small style="font-size:14px">(' + Math.round((hoje.v - hoje.c - hoje.f) / hoje.v * 100) + '%)</small>' : '') + '</div>' +
      '<div class="k">Resto = vendido − material − ferragens (ferragem conta no dia da coleta do pedido). Mão de obra não entra. Pedido PROMOB não tem ferragem detalhada.</div></div>';
    const lista = []; let max = 0, somaV = 0, somaN = 0, somaC = 0, somaF = 0;
    for (let i = 0; i < CEL.DIA_HIST; i++) {
      const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() - i);
      const k = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
      const x = dias[k] || { n: 0, v: 0, c: 0 }; const f = x.f || 0; lista.push({ t: t, n: x.n, v: x.v, c: x.c, f: f }); max = Math.max(max, x.v); somaV += x.v; somaN += x.n; somaC += x.c; somaF += f;
    }
    let ini0 = null; try { ini0 = await LOTES.inicioApontamento(); } catch (e) { /* conta só dia com peça */ }
    const conta = lista.filter(function (x) { return LOTES.contaNaMedia(x.t, x.n, ini0); }), uteis = conta.length, somaU = conta.reduce(function (a, x) { return a + x.v; }, 0);   // 30/12: segunda a sexta sempre conta
    const eh = CEL.$('dia-hist');
    if (eh) eh.innerHTML = '<div class="cel-card"><div class="k">HISTÓRICO · ' + CEL.DIA_HIST + ' DIAS</div>' +
      '<div class="s">Vendido ' + din(somaV) + ' · material ' + din(somaC) + ' · ferragens ' + din(somaF) + ' · resto <b>' + din(somaV - somaC - somaF) + '</b></div>' +
      '<div class="s">' + somaN + ' peças · média ' + din(uteis ? somaU / uteis : 0) + ' por dia de trabalho</div>' +
      lista.map(function (x) {
        const w = max ? Math.round(x.v / max * 100) : 0;
        return '<div style="display:flex;align-items:center;gap:8px;margin-top:6px;font-size:13px"><span style="width:62px;opacity:.75">' + x.t.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '') + '</span>' +
          '<span style="flex:1;height:10px;border-radius:5px;background:#3a3732;overflow:hidden"><i style="display:block;height:100%;width:' + w + '%;background:#5fae7f"></i></span>' +
          '<span style="width:88px;text-align:right">' + (x.n || x.f || LOTES.contaNaMedia(x.t, 0, ini0) ? din(x.v) : '—') + '</span><span style="width:80px;text-align:right;color:#bff0cf" title="resto">' + (x.n || x.f ? din(x.v - x.c - x.f) : '') + '</span><span style="width:36px;text-align:right;opacity:.65">' + (x.n || '') + '</span></div>';
      }).join('') + '</div>';
  } catch (e) {
    const ev = CEL.$('dia-val'); if (ev) ev.innerHTML = '<div class="cel-card err"><div class="s">Valor processado: ' + CEL.esc(CEL.erro(e)) + '</div></div>';
  }
};


/* ---------------- Leads do site (16/12, migration 421) ----------------
 * Matt: "quero no app que vejo no celular". Só admin. Lista os pedidos de
 * contato do site (public.site_leads): ligar, WhatsApp, e-mail e mudar o
 * status com um toque. Badge no botão = quantos estão em "novo". */
CEL.LD_ST = [['novo', 'Não atendido'], ['responder', 'Precisa responder'], ['contatado', 'Atendido'], ['aguardando', 'Aguardando retorno'], ['descartado', 'Descartado'], ['spam', 'Spam']]; /* 457: fechado/perdido vêm do projeto */
CEL.leadsBadge = async function () {
  try {
    const { count } = await DATA.sb().from('site_leads').select('id', { count: 'exact', head: true }).in('status', ['novo', 'responder']).is('principal_id', null).or('categoria.is.null,categoria.neq.interno'); /* time interno não conta (464) */
    const b = CEL.$('ld-badge'); if (b && count) { b.textContent = count; b.style.display = ''; }
  } catch (e) { /* sem a migration 421: só não mostra o número */ }
};
CEL.telaLeads = async function (filtro) {
  if (!DATA.isAdmin) return CEL.home();
  CEL.tela = 'leads'; CEL._religa = null; CEL.ldFiltro = filtro || CEL.ldFiltro || 'abertos';
  const chip = function (k, l) { return '<button class="cel-chip' + (CEL.ldFiltro === k ? ' on' : '') + '" onclick="CEL.telaLeads(\'' + k + '\')">' + l + '</button>'; };
  CEL.render(CEL.topo('Leads do site') + '<div id="fin-sino"></div>' +
    '<div style="display:flex;gap:6px;margin:0 14px 6px;flex-wrap:wrap">' + chip('abertos', 'Em aberto') + chip('novo', 'Sem resposta') + chip('todos', 'Todos') + '</div>' +
    '<div id="ld-lista"><div class="cel-msg">Carregando…</div></div>' +
    '<button class="cel-link" onclick="CEL.telaLeads()">↻ atualizar</button>');
  CEL.sinoBarra();
  let q = DATA.sb().from('site_leads').select('*').order('created_at', { ascending: false }).limit(200);
  if (CEL.ldFiltro === 'abertos') q = q.in('status', ['novo', 'responder', 'contatado', 'aguardando']);
  else if (CEL.ldFiltro === 'novo') q = q.in('status', ['novo', 'responder']);
  else q = q.neq('status', 'spam');
  const { data, error } = await q;
  const box = CEL.$('ld-lista'); if (!box) return;
  if (error) { box.innerHTML = '<div class="cel-card err">' + CEL.esc(error.message) + '<div class="k">Falta rodar a migration 421 no Supabase?</div></div>'; return; }
  CEL.ldDados = (data || []).filter(function (l) { return !l.principal_id; }); /* repetido fica na ficha do primeiro */
  CEL.ldDados.sort(function (a, b) { return new Date(b.ultima_entrada || b.created_at) - new Date(a.ultima_entrada || a.created_at); });
  if (!CEL.ldDados.length) { box.innerHTML = '<div class="cel-msg">Nenhum lead aqui.</div>'; return; }
  box.innerHTML = CEL.ldDados.map(function (l, i) {
    const h = (Date.now() - new Date(l.ultima_entrada || l.created_at)) / 3600000, pende = l.status === 'novo' || l.status === 'responder'; /* 458 */
    const idade = h < 1 ? 'agora' : h < 24 ? Math.floor(h) + ' h' : Math.floor(h / 24) + ' d';
    const atras = pende && h > 24;
    const tel = String(l.telefone || '').replace(/[^0-9+]/g, '');
    const wa = tel ? (tel.length === 10 ? '1' + tel : tel.replace(/^\+/, '')) : '';
    return '<div class="cel-card' + (atras ? ' err' : pende ? ' warn' : '') + '">' +
      '<div class="t">' + CEL.esc(l.empresa || l.nome || '—') + '</div>' +
      '<div class="s">' + CEL.esc(l.nome || '') + (l.tipo ? ' · ' + CEL.esc(l.tipo) : '') + '</div>' +
      (l.mensagem ? '<div class="s" style="margin-top:6px">' + CEL.esc(l.mensagem) + '</div>' : '') +
      '<div class="k">' + CEL.hora(l.ultima_entrada || l.created_at) + ' · há ' + idade + (l.landing ? ' · ' + CEL.esc(l.landing) : '') + '</div>' +
      '<div class="ld-acoes">' +
        (tel ? '<a class="cel-chip" href="tel:' + CEL.esc(tel) + '">📞 Ligar</a><a class="cel-chip" href="https://wa.me/' + CEL.esc(wa) + '" target="_blank">WhatsApp</a>' : '') +
        (l.email ? '<a class="cel-chip" href="mailto:' + CEL.esc(l.email) + '">✉ E-mail</a>' : '') +
      '</div>' +
      '<div class="ld-acoes">' + CEL.LD_ST.map(function (st) {
        return '<button class="cel-chip' + (st[0] === l.status ? ' on' : '') + '" onclick="CEL.ldStatus(' + i + ',\'' + st[0] + '\')">' + st[1] + '</button>';
      }).join('') + '</div></div>';
  }).join('');
};
CEL.ldStatus = async function (i, st) {
  const l = CEL.ldDados[i]; if (!l || l.status === st) return;
  const { error } = await DATA.sb().from('site_leads').update({ status: st }).eq('id', l.id);
  if (error) { alert('Não salvou: ' + error.message); return; }
  CEL.telaLeads();
};
/* sininho de lead novo (23/12, migration 435): tocar no aviso abre esta tela */
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) { if (e.data === 'leads' && DATA.isAdmin) CEL.telaLeads('abertos'); });
