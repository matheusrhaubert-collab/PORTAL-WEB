// ==========================================================================
// VÍDEO DO PROJETO (2026-12-26) — Matt: "é possível fazer um vídeo fazendo
// algumas tomadas, tipo uma porta abrindo, uma porta fechando, LED acendendo…
// tem que ser do real mesmo" / "quero uma opção pro usuário poder gerar esses
// vídeos… curto, tipo 30 segundos".
//
// · Botão no menu Render. Filma o 3D do PRÓPRIO projeto (nada de IA): câmera
//   geral a partir da vista que está na tela → porta abre e fecha → gaveta
//   abre e fecha → LED acende → vista geral final. O que o projeto não tem
//   (gaveta, LED…) sai do roteiro e o tempo é redistribuído.
// · Quadro a quadro (viewer.filmeQuadro, viewer3d_composition.js): PC lento só
//   demora mais, o vídeo sai liso igual. MP4 H.264 por WebCodecs + mp4-muxer.
// · Não mexe no projeto: câmera, portas, LED e tamanho voltam no fim.
// · SO_ADMIN: em teste. Pra liberar pra todos, trocar pra false.
// ==========================================================================
(function () {
  const SO_ADMIN = true;
  const FPS = 30;
  const FORMATOS = { h: [1920, 1080], v: [1080, 1920], q: [1080, 1080] };
  const TX = {
    pt: { btn: 'Vídeo do projeto', tit: 'Vídeo do projeto', txt: 'Filma o seu projeto em 3D: vista geral, porta e gaveta abrindo e LED acendendo. O vídeo começa na vista que está na tela agora.',
      dur: 'Duração', s: '{{n}} segundos', fmt: 'Formato', h: 'Deitado (TV, YouTube)', v: 'Em pé (Reels, WhatsApp)', q: 'Quadrado', gerar: 'Gerar vídeo', cancela: 'Cancelar', fecha: 'Fechar', baixa: 'Baixar vídeo', outro: 'Gerar outro',
      prep: 'Preparando a cena…', and: 'Filmando {{p}}% · faltam cerca de {{t}}', min: '{{n}} min', seg: '{{n}} s', aberta: 'Deixe esta aba aberta até terminar.', vazio: 'Coloque módulos no projeto primeiro.', nav: 'Este navegador não gera vídeo. Use o Chrome ou o Edge atualizado.', erro: 'Não consegui gerar o vídeo: ' },
    en: { btn: 'Project video', tit: 'Project video', txt: 'Films your 3D project: overview, a door and a drawer opening, and the LED turning on. The video starts from the view on your screen now.',
      dur: 'Length', s: '{{n}} seconds', fmt: 'Format', h: 'Landscape (TV, YouTube)', v: 'Portrait (Reels, WhatsApp)', q: 'Square', gerar: 'Create video', cancela: 'Cancel', fecha: 'Close', baixa: 'Download video', outro: 'Create another',
      prep: 'Preparing the scene…', and: 'Filming {{p}}% · about {{t}} left', min: '{{n}} min', seg: '{{n}} s', aberta: 'Keep this tab open until it finishes.', vazio: 'Add cabinets to the project first.', nav: 'This browser cannot create videos. Use an updated Chrome or Edge.', erro: 'Could not create the video: ' },
    es: { btn: 'Video del proyecto', tit: 'Video del proyecto', txt: 'Filma su proyecto en 3D: vista general, puerta y cajón abriéndose y el LED encendiéndose. El video empieza en la vista que está en pantalla ahora.',
      dur: 'Duración', s: '{{n}} segundos', fmt: 'Formato', h: 'Horizontal (TV, YouTube)', v: 'Vertical (Reels, WhatsApp)', q: 'Cuadrado', gerar: 'Generar video', cancela: 'Cancelar', fecha: 'Cerrar', baixa: 'Descargar video', outro: 'Generar otro',
      prep: 'Preparando la escena…', and: 'Filmando {{p}}% · faltan unos {{t}}', min: '{{n}} min', seg: '{{n}} s', aberta: 'Deje esta pestaña abierta hasta terminar.', vazio: 'Agregue módulos al proyecto primero.', nav: 'Este navegador no genera video. Use Chrome o Edge actualizado.', erro: 'No se pudo generar el video: ' }
  };
  const T = (k, v) => { let l = 'pt'; try { l = String(I18n.getLanguage() || 'pt').slice(0, 2); } catch (e) { /* pt */ } let s = (TX[l] || TX.pt)[k]; Object.keys(v || {}).forEach((x) => { s = s.replace('{{' + x + '}}', v[x]); }); return s; };

  // ---------------- contas de câmera ----------------
  const V = (x, y, z) => ({ x, y, z });
  const soma = (a, b, k) => V(a.x + b.x * (k == null ? 1 : k), a.y + b.y * (k == null ? 1 : k), a.z + b.z * (k == null ? 1 : k));
  const mix = (a, b, t) => V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const suave = (t) => { const x = Math.max(0, Math.min(1, t)); return x * x * x * (x * (x * 6 - 15) + 10); };
  const rampa = (t, a, b) => suave((t - a) / (b - a));
  // câmera em volta do alvo: gira `graus` e multiplica a distância
  function orbita(pos, alvo, graus, k, dy) {
    const a = graus * Math.PI / 180, dx = pos.x - alvo.x, dz = pos.z - alvo.z;
    return V(alvo.x + (dx * Math.cos(a) - dz * Math.sin(a)) * k, alvo.y + (pos.y - alvo.y) * k + (dy || 0), alvo.z + (dx * Math.sin(a) + dz * Math.cos(a)) * k);
  }

  // ---------------- roteiro ----------------
  function roteiro(vw, dur, w, h) {
    const cam = vw.getCameraState(), P = cam.position, A = cam.target, fov = cam.fov || 35;
    const estreito = h > w ? Math.min(2.2, (cam.aspect || 1.5) / (w / h)) : Math.max(1, (cam.aspect || 1.5) / (w / h)); // cabe na largura
    const kG = Math.max(1, estreito * 0.92);
    const ab = vw.filmeAberturas(), leds = vw.filmeLeds();
    const tan = Math.tan(fov * Math.PI / 360), asp = w / h;
    // tomada de perto de uma porta/gaveta: de frente, um pouco de lado, sem nada na frente
    function perto(o, folga) {
      const lado = V(o.n.z, 0, -o.n.x);
      const precisa = Math.max(o.a / 2 / tan, o.l / 2 / (tan * asp)) * folga + (o.tipo === 'slide' ? 0.45 : o.l * 0.8);
      const D = Math.max(1.35, Math.min(3.4, precisa));
      for (const k of [1, 0.85, 0.7]) for (const s of (o.lado === 'left' ? [1, -1] : [-1, 1])) {
        const pos = V(o.c.x + (o.n.x * 0.88 + lado.x * 0.48 * s) * D * k, Math.max(1.05, Math.min(1.95, o.c.y + (o.tipo === 'slide' ? 0.75 : 0.3))), o.c.z + (o.n.z * 0.88 + lado.z * 0.48 * s) * D * k);
        if (vw.filmeLivre(pos, soma(o.c, o.n, 0.09))) return { pos, alvo: soma(o.c, o.n, 0.05), s, D: D * k };
      }
      return null;
    }
    const nota = (o) => dist(o.c, A) * 0.5 + (o.n.x * (P.x - o.c.x) + o.n.z * (P.z - o.c.z) < 0 ? 3 : 0);
    const escolhe = (tipo, amin, foge) => ab.filter((o) => o.tipo === tipo && !o.ferragem && o.a > amin && o.l > 0.15 && (!foge || foge(o))).sort((a, b) => nota(a) - nota(b)).slice(0, 24)
      .map((o) => ({ o, c: perto(o, 1.75) })).find((x) => x.c) || null;
    const porta = escolhe('hinge', 0.25, (o) => o.c.y < 1.2) || escolhe('hinge', 0.25);
    const porta2 = dur > 20 && porta ? escolhe('hinge', 0.25, (o) => (porta.o.c.y < 1.2 ? o.c.y >= 1.2 : o.c.y < 1.2)) : null;
    const gav = escolhe('slide', 0.08, (o) => o.l > 0.3 && o.c.y > 0.45) || escolhe('slide', 0.08);
    // a porta par (mesmo módulo, mesma altura) abre junto; a gaveta leva a ferragem dela
    const junto = (x) => ab.filter((o) => o.slotId === x.o.slotId && o.tipo === x.o.tipo && (o.i === x.o.i
      || (o.tipo === 'hinge' && Math.abs(o.c.y - x.o.c.y) < 0.05 && dist(o.c, x.o.c) < 1.1)
      || (o.ferragem && Math.abs(o.c.y - x.o.c.y) < 0.2 && dist(o.c, x.o.c) < 0.9))).map((o) => o.i);
    // passeio: anda ao longo da maior fileira de frentes, na altura do olho
    const filas = {};
    ab.filter((o) => !o.ferragem).forEach((o) => { const k = [Math.round(o.n.x * 4), Math.round(o.n.z * 4), Math.round((o.c.x * o.n.x + o.c.z * o.n.z) / 0.4)].join(); (filas[k] = filas[k] || []).push(o); });
    let passeio = null;
    Object.values(filas).map((f) => {
      const n = f[0].n, lado = V(n.z, 0, -n.x), s = f.map((o) => o.c.x * lado.x + o.c.z * lado.z), a = Math.min(...s), b = Math.max(...s), pl = f.reduce((m, o) => Math.max(m, o.c.x * n.x + o.c.z * n.z), -1e9);
      return { n, lado, a, b, pl, nota: (b - a) - 0.12 * Math.abs(pl - (P.x * n.x + P.z * n.z)) };
    }).filter((f) => f.b - f.a > 1.2).sort((x, y) => y.nota - x.nota).slice(0, 5).some((f) => {
      const pt = (s, d, y) => V(f.lado.x * s + f.n.x * (f.pl + d), y, f.lado.z * s + f.n.z * (f.pl + d));
      const L = f.b - f.a, a = f.a + L * 0.12, b = f.b - L * 0.3;
      for (const D of [2.5, 2.1, 1.8, 1.5, 1.3]) {
        const ok = [0, 0.33, 0.66, 1].every((t) => { const s = a + (b - a) * t; const av = Math.min(1.1, L * 0.3), cam = pt(s - av * 0.6, D, 1.58); return [-0.9, 0, 0.9, 1.6].every((e) => { const q = s + av * 0.7 + e; return q < f.a - 0.1 || q > f.b + 0.1 || (vw.filmeLivre(cam, pt(q, 0.12, 0.12)) && vw.filmeLivre(cam, pt(q, 0.12, 0.8))); }); });
        if (ok) { passeio = (u) => { const s = a + (b - a) * u, av = Math.min(1.1, L * 0.3); return { pos: pt(s - av * 0.6, D, 1.58), alvo: pt(s + av * 0.7, 0, 1.02) }; }; return true; }
      }
      return false;
    });
    let led = null;
    if (leds.length) {
      const alvo = leds.slice().sort((a, b) => dist(a, A) - dist(b, A))[0];
      const d = V(P.x - alvo.x, 0, P.z - alvo.z), n = Math.hypot(d.x, d.z) || 1, D = Math.max(1.9, Math.min(3.2, n * 0.55)) * Math.max(1, estreito * 0.75);
      led = { alvo: V(alvo.x, Math.max(0.8, Math.min(1.7, alvo.y)), alvo.z), pos: V(alvo.x + d.x / n * D, 1.5, alvo.z + d.z / n * D) };
    }
    // peso de cada tomada; o que não existe cede o tempo pras outras
    const T0 = [{ id: 'geral', p: 5.5 }];
    if (passeio && dur > 20) T0.push({ id: 'passeio', p: 6 });
    if (porta) T0.push({ id: 'porta', p: 5 });
    if (porta2) T0.push({ id: 'porta2', p: 4.8 });
    if (gav) T0.push({ id: 'gaveta', p: 4.8 });
    if (led) T0.push({ id: 'led', p: 5 });
    T0.push({ id: 'final', p: 5.6 });
    const tot = T0.reduce((s, x) => s + x.p, 0);
    let ini = 0; T0.forEach((x) => { x.t0 = ini; x.d = x.p / tot * dur; ini += x.d; });
    // no final as portas da frente abrem em onda e fecham
    const onda = ab.filter((o) => !o.ferragem && o.tipo === 'hinge').sort((a, b) => dist(a.c, P) - dist(b.c, P)).slice(0, 14).map((o) => o.i);
    const j1 = porta ? junto(porta) : [], j2 = porta2 ? junto(porta2) : [], jg = gav ? junto(gav) : [];
    return {
      tomadas: T0,
      quadro(t) {
        const s = T0.slice().reverse().find((x) => t >= x.t0) || T0[0], u = Math.max(0, Math.min(1, (t - s.t0) / s.d)), abre = {};
        let pos = P, alvo = A, l = 0;
        const abreFecha = (ids, a, b, c, d) => { const f = rampa(u, a, b) * (1 - rampa(u, c, d)); ids.forEach((i) => { abre[i] = f; }); };
        const deLado = (x, ids) => { const c = x.c; pos = orbita(c.pos, c.alvo, -c.s * 9 * (u - 0.35), 1.1 - 0.16 * u); alvo = c.alvo; abreFecha(ids, 0.1, 0.44, 0.64, 0.94); };
        if (s.id === 'geral') pos = orbita(P, A, 9 - 11 * u, kG * (0.98 - 0.16 * u));
        if (s.id === 'passeio') { const c = passeio(0.04 + 0.92 * (u * 0.6 + suave(u) * 0.4)); pos = c.pos; alvo = c.alvo; }
        if (s.id === 'porta') deLado(porta, j1);
        if (s.id === 'porta2') deLado(porta2, j2);
        if (s.id === 'gaveta') { const c = gav.c; pos = orbita(c.pos, c.alvo, -c.s * 8 * (u - 0.4), 1.08 - 0.14 * u, 0.1 * u); alvo = c.alvo; abreFecha(jg, 0.1, 0.44, 0.64, 0.94); }
        if (s.id === 'led') { pos = mix(orbita(led.pos, led.alvo, 7, 1.08), orbita(led.pos, led.alvo, -6, 0.92), u); alvo = led.alvo; l = rampa(u, 0.22, 0.52); }
        if (s.id === 'final') {
          pos = orbita(P, A, -8 + 9 * u, kG * (0.84 + 0.12 * u)); l = led ? 1 : 0;
          onda.forEach((i, k) => { const a = 0.04 + 0.22 * k / Math.max(1, onda.length); abre[i] = 0.92 * rampa(u, a, a + 0.24) * (1 - rampa(u, a + 0.42, a + 0.68)); });
        }
        return { id: s.id, novo: t - s.t0, pos, alvo, abre, led: l, fov };
      }
    };
  }

  // ---------------- gravação ----------------
  const respira = () => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => ok(); c.port2.postMessage(0); });
  function carregaMuxer() {
    if (window.Mp4Muxer) return Promise.resolve();
    return new Promise((ok, erro) => { const s = document.createElement('script'); s.src = 'js/vendor/mp4-muxer.js'; s.onload = ok; s.onerror = () => erro(new Error('mp4-muxer')); document.head.appendChild(s); });
  }
  async function codec(w, h) {
    for (const c of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) {
      const cfg = { codec: c, width: w, height: h, bitrate: 4600000, framerate: FPS, latencyMode: 'quality' };
      try { const r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return cfg; } catch (e) { /* próximo */ }
    }
    return null;
  }
  async function grava(op) {
    const vw = ViewerProjectEdit, [w, h] = FORMATOS[op.formato] || FORMATOS.h;
    const cfg = (typeof VideoEncoder !== 'undefined') ? await codec(w, h) : null;
    if (!cfg) throw new Error(T('nav'));
    await carregaMuxer();
    const era = { estudio: vw.isStudioMode(), led: vw.isStudioLed(), nova: vw.isStudioNova && vw.isStudioNova(), proj: vw.getCameraProjection() };
    let enc = null, comecou = false;
    try {
      deselectProjectSlot();
      if (era.proj === 'paralela') vw.setCameraProjection('perspectiva');
      if (!era.estudio) await vw.setStudioMode(true);
      if (vw.setStudioNova && !era.nova) await vw.setStudioNova(true); // luz realista (a mesma do render)
      await vw.setStudioLed(true);
      for (let i = 0; i < 80 && !vw.filmePronto(); i++) await new Promise((r) => setTimeout(r, 100));
      await new Promise((r) => setTimeout(r, 600)); // texturas e LED montados
      if (!vw.filmeComeca(w, h)) throw new Error('3D');
      comecou = true;
      const rt = roteiro(vw, op.dur, w, h), N = Math.round(op.dur * FPS);
      const mux = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: 'avc', width: w, height: h, frameRate: FPS }, fastStart: 'in-memory' });
      let falha = null;
      enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: (e) => { falha = e; } });
      enc.configure(cfg);
      const tela = document.createElement('canvas'); tela.width = w; tela.height = h;
      const cx = tela.getContext('2d', { alpha: false });
      const ant = document.createElement('canvas'); ant.width = w; ant.height = h; const cxA = ant.getContext('2d', { alpha: false });
      const FUSAO = 0.45, t0 = performance.now();
      let tomada = null;
      for (let i = 0; i < N; i++) {
        if (op.parou()) return null;
        if (falha) throw falha;
        const t = i / FPS, q = rt.quadro(t);
        if (tomada && tomada !== q.id) cxA.drawImage(tela, 0, 0); // último quadro da tomada anterior, pra fusão
        const primeira = !tomada || (rt.tomadas[0].id === q.id);
        tomada = q.id;
        const gl = vw.filmeQuadro(q);
        cx.globalAlpha = 1; cx.drawImage(gl, 0, 0, w, h);
        if (!primeira && q.novo < FUSAO) { cx.globalAlpha = 1 - suave(q.novo / FUSAO); cx.drawImage(ant, 0, 0); cx.globalAlpha = 1; }
        // entra e sai do claro
        const claro = Math.max(1 - t / 0.5, 1 - (op.dur - t) / 0.6);
        if (claro > 0) { cx.fillStyle = 'rgba(255,255,255,' + suave(claro).toFixed(3) + ')'; cx.fillRect(0, 0, w, h); }
        const f = new VideoFrame(tela, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
        enc.encode(f, { keyFrame: i % (FPS * 2) === 0 }); f.close();
        while (enc.encodeQueueSize > 6 && !falha) await new Promise((r) => setTimeout(r, 4));
        if (i % 3 === 0) { const seg = (performance.now() - t0) / (i + 1) * (N - i - 1) / 1000; op.anda((i + 1) / N, seg, tela); }
        await respira();
      }
      await enc.flush(); if (falha) throw falha;
      mux.finalize();
      return new Blob([mux.target.buffer], { type: 'video/mp4' });
    } finally {
      try { if (enc && enc.state !== 'closed') enc.close(); } catch (e) { /* ok */ }
      if (comecou) vw.filmeFim();
      try {
        if (!era.led) await vw.setStudioLed(false);
        if (!era.nova && vw.setStudioNova) await vw.setStudioNova(false);
        if (!era.estudio) await vw.setStudioMode(false);
        if (era.proj === 'paralela') vw.setCameraProjection('paralela');
      } catch (e) { console.warn('[vídeo] voltar a tela', e); }
    }
  }

  // ---------------- janela ----------------
  let caixa = null, parar = false, url = null;
  function monta() {
    if (caixa) return caixa;
    const st = document.createElement('style');
    st.textContent = '#po-video{position:fixed;inset:0;z-index:2600;background:rgba(20,18,16,.5);display:none;align-items:center;justify-content:center;padding:16px}#po-video.on{display:flex}'
      + '#po-video .vd{background:#fff;color:#1f1b17;border-radius:12px;width:min(620px,100%);max-height:94vh;overflow:auto;padding:22px;display:grid;gap:14px}'
      + '#po-video h3{margin:0;font-size:20px}#po-video p{margin:0;font-size:14px;line-height:1.5;color:#544b43}'
      + '#po-video fieldset{border:0;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}#po-video legend{font-size:13px;font-weight:700;margin-bottom:6px;padding:0}'
      + '#po-video .op{display:inline-flex;flex-direction:row;align-items:center;margin:0;color:#1f1b17;border:1.5px solid #ddd5cc;border-radius:8px;padding:9px 13px;font-size:14px;cursor:pointer}#po-video .op:has(input:checked){border-color:#5a3a26;background:#f6efe8;font-weight:700}#po-video .op input{margin:0 7px 0 0;width:auto;flex:none;accent-color:#5a3a26}'
      + '#po-video .bt{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}#po-video .bt button,#po-video .bt a{padding:10px 18px;border-radius:8px;border:1px solid #d3cac1;background:#fff;color:#1f1b17;font-size:14px;font-weight:700;cursor:pointer;text-decoration:none}#po-video .bt .pri{background:#1f1b17;border-color:#1f1b17;color:#fff}'
      + '#po-video video,#po-video canvas{width:100%;max-height:52vh;object-fit:contain;background:#ece9e4;border-radius:8px;display:block}'
      + '#po-video .bar{height:8px;border-radius:9px;background:#eee7df;overflow:hidden}#po-video .bar i{display:block;height:100%;width:0;background:#5a3a26}#po-video .er{color:#a3291b}';
    document.head.appendChild(st);
    caixa = document.createElement('div'); caixa.id = 'po-video'; caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-modal', 'true');
    document.body.appendChild(caixa);
    return caixa;
  }
  const fecha = () => { parar = true; if (caixa) { caixa.classList.remove('on'); caixa.innerHTML = ''; } if (url) { URL.revokeObjectURL(url); url = null; } };
  function telaOpcoes(erro) {
    monta(); parar = false;
    const rad = (n, v, r, on) => '<label class="op"><input type="radio" name="' + n + '" value="' + v + '"' + (on ? ' checked' : '') + '>' + r + '</label>';
    caixa.innerHTML = '<div class="vd"><h3>' + T('tit') + '</h3><p>' + T('txt') + '</p>'
      + '<fieldset><legend>' + T('dur') + '</legend>' + [15, 30, 45].map((n) => rad('vd-dur', n, T('s', { n }), n === 30)).join('') + '</fieldset>'
      + '<fieldset><legend>' + T('fmt') + '</legend>' + ['h', 'v', 'q'].map((k) => rad('vd-fmt', k, T(k), k === 'h')).join('') + '</fieldset>'
      + '<p class="er"></p><div class="bt"><button type="button" data-a="x">' + T('cancela') + '</button><button type="button" class="pri" data-a="go">' + T('gerar') + '</button></div></div>';
    if (erro) caixa.querySelector('.er').textContent = erro;
    caixa.querySelector('[data-a=x]').onclick = fecha;
    caixa.querySelector('[data-a=go]').onclick = () => gera(Number(caixa.querySelector('[name=vd-dur]:checked').value), caixa.querySelector('[name=vd-fmt]:checked').value);
    caixa.classList.add('on');
  }
  async function gera(dur, formato) {
    if (!projectSlots.length) { telaOpcoes(T('vazio')); return; }
    parar = false;
    caixa.innerHTML = '<div class="vd"><h3>' + T('tit') + '</h3><canvas width="640" height="360"></canvas><div class="bar"><i></i></div><p class="st" role="status">' + T('prep') + '</p><p>' + T('aberta') + '</p><div class="bt"><button type="button" data-a="x">' + T('cancela') + '</button></div></div>';
    caixa.querySelector('[data-a=x]').onclick = fecha;
    const cv = caixa.querySelector('canvas'), bar = caixa.querySelector('.bar i'), st = caixa.querySelector('.st'), [w, h] = FORMATOS[formato];
    cv.width = Math.round(640 * Math.min(1, w / h)); cv.height = Math.round(cv.width * h / w);
    const cx = cv.getContext('2d');
    try {
      const blob = await grava({ dur, formato, parou: () => parar, anda: (p, seg, tela) => {
        bar.style.width = (p * 100).toFixed(1) + '%'; cx.drawImage(tela, 0, 0, cv.width, cv.height);
        st.textContent = T('and', { p: Math.round(p * 100), t: seg > 75 ? T('min', { n: Math.round(seg / 60) }) : T('seg', { n: Math.max(1, Math.round(seg)) }) });
      } });
      if (!blob || parar) return;
      window.LegnoVideo.ultimo = blob;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      const nome = String((typeof loadedProjectFavorite !== 'undefined' && loadedProjectFavorite && loadedProjectFavorite.name) || 'project').replace(/[^\w\- ]+/g, '').trim() || 'project';
      caixa.innerHTML = '<div class="vd"><h3>' + T('tit') + '</h3><video controls autoplay muted loop playsinline></video><div class="bt"><button type="button" data-a="x">' + T('fecha') + '</button><button type="button" data-a="o">' + T('outro') + '</button><a class="pri" data-a="b">' + T('baixa') + '</a></div></div>';
      caixa.querySelector('video').src = url;
      const a = caixa.querySelector('[data-a=b]'); a.href = url; a.download = nome + '.mp4';
      caixa.querySelector('[data-a=x]').onclick = fecha; caixa.querySelector('[data-a=o]').onclick = () => telaOpcoes();
    } catch (e) { console.error('[vídeo]', e); if (!parar) telaOpcoes(T('erro') + ((e && e.message) || e)); }
  }
  function botao() {
    const ia = document.getElementById('po-proj-render-ia-btn');
    if (!ia || document.getElementById('po-proj-video-btn')) return;
    if (SO_ADMIN && window.LEGNO_IS_ADMIN !== true) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'po-proj-video-btn'; b.className = 'po-tb-seg-btn po-tb-so-icone';
    b.title = T('btn'); b.setAttribute('aria-label', T('btn'));
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><rect x="2.5" y="6" width="13" height="12" rx="2"/><path d="M15.5 10.5l6-3.2v9.4l-6-3.2z"/></svg>';
    b.addEventListener('click', () => telaOpcoes());
    ia.parentNode.insertBefore(b, ia.nextSibling);
  }
  // o admin só é conhecido depois do login
  let n = 0; const espera = setInterval(() => { botao(); if (document.getElementById('po-proj-video-btn') || ++n > 120) clearInterval(espera); }, 1000);
  document.addEventListener('po:lang-changed', () => { const b = document.getElementById('po-proj-video-btn'); if (b) { b.title = T('btn'); b.setAttribute('aria-label', T('btn')); } });
  window.LegnoVideo = { abre: telaOpcoes, grava, roteiro, ultimo: null };
})();
