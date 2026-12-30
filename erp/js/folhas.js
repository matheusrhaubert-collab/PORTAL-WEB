/* ============================================================
   FOLHAS DO LOTE NA IMPRESSORA (23/12/2026, migration 432)
   ============================================================
   Matt: "quando envia pra máquina, ela envia pra impressão a separação de chapas,
   de retalhos, de ferragens, alumínios… enfim tudo que tiver pra fazer. A impressora
   liga todo dia e desliga no fim do turno, deve ficar em uma fila" + "só não quero que
   imprima o que não tem nada pra ser feito".

   FOLHAS.docs(batchId)  → só as folhas COM conteúdo (chapas, retalhos, sobras de cada
                           plano salvo; ferragens, alumínio, vidros, montagem, dovetail).
   FOLHAS.enfileira(...) → desenha em canvas (Letter), converte pro formato da impressora
                           e grava em erp.print_jobs. Quem imprime é o monitor da
                           seccionadora (IPP direto na HP, sem driver).
   Pedido PROMOB: ferragens, vidros e dovetail vêm do XML (PROG.lerXml + PROG.iguais,
   a MESMA leitura que dá baixa no estoque do lote).
   Folha já na fila ou impressa não entra de novo sozinha; reimprimir é no quadro.
   WHITE LABEL: nada de nome da fábrica na folha. */
const FOLHAS = { DPI: 300, FORMATO: 'image/pwg-raster' };
FOLHAS.NOMES = { chapas: 'Chapas', retalhos: 'Retalhos a pegar', sobras: 'Conferência das sobras', ferragens: 'Ferragens', aluminio: 'Alumínio', vidros: 'Vidros', montagem: 'Portas pra montar', dovetail: 'Gavetas dovetail', teste: 'Teste' };
FOLHAS.ORDEM = ['chapas', 'retalhos', 'ferragens', 'aluminio', 'vidros', 'montagem', 'dovetail', 'sobras'];
FOLHAS.erp = function () { return LOTES.erp(); };
FOLHAS.ck = function (r) { if (r.error) throw r.error; return r; };
FOLHAS.semTabela = function (e) { return /print_jobs|print_printers|schema cache/i.test((e && e.message) || ''); };
FOLHAS.n = function (v) { return (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('pt-BR'); };

/* ---- PAPEL: Letter em pontos (612 × 792), tabela com quebra de linha e de página ---- */
FOLHAS.Papel = function (titulo, sub, lote) {
  this.titulo = titulo; this.sub = sub; this.lote = lote;
  this.pags = []; this.M = 34; this.W = 612; this.H = 792; this.L = this.W - 2 * this.M; this.fim = this.H - 40;
  this.nova();
};
FOLHAS.Papel.prototype.fonte = function (s, b) { this.c.font = (b ? '700 ' : '400 ') + s + 'px Arial, Helvetica, sans-serif'; };
FOLHAS.Papel.prototype.txt = function (t, x, y, s, b, al) { this.fonte(s, b); this.c.textAlign = al || 'left'; this.c.fillText(t, x, y); };
FOLHAS.Papel.prototype.corta = function (t, s, b, larg) {
  this.fonte(s, b); const c = this.c, out = [];
  String(t == null ? '' : t).split('\n').forEach(function (par) {
    let lin = '';
    par.split(/ +/).forEach(function (w) {
      const j = lin ? lin + ' ' + w : w;
      if (lin && c.measureText(j).width > larg) { out.push(lin); lin = w; } else lin = j;
      while (c.measureText(lin).width > larg && lin.length > 1) { let k = lin.length - 1; while (k > 1 && c.measureText(lin.slice(0, k)).width > larg) k--; out.push(lin.slice(0, k)); lin = lin.slice(k); }
    });
    out.push(lin);
  });
  return out;
};
FOLHAS.Papel.prototype.nova = function () {
  const cv = document.createElement('canvas'), k = FOLHAS.DPI / 72;
  cv.width = Math.round(this.W * k); cv.height = Math.round(this.H * k);
  const c = this.c = cv.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.scale(k, k); c.fillStyle = '#000'; c.strokeStyle = '#000';
  this.pags.push(cv);
  const M = this.M, l = this.lote;
  this.txt(l.code, this.W - M, M + 20, 26, true, 'right');
  this.txt(this.titulo, M, M + 18, 20, true);
  let y = M + 32;
  /* 30/12: nome do lote GRANDE, linha inteira, em toda página; peça refeita = tarja preta */
  const nm = FOLHAS.nomeLote(l.nome);
  if (nm.texto) {
    const s = nm.urg ? 17 : 16, ls = this.corta(nm.texto, s, true, this.L - (nm.urg ? 16 : 0)), v = ls.slice(0, 2);
    if (ls.length > 2) v[1] = v[1].replace(/.{1,2}$/, '') + '…';
    if (nm.urg) { c.fillRect(M, y - 2, this.L, v.length * 20 + 7); c.fillStyle = '#fff'; }
    v.forEach(function (t, i) { this.txt(t, M + (nm.urg ? 8 : 0), y + 16 + i * 20, s, true); }, this);
    c.fillStyle = '#000'; y += v.length * 20 + (nm.urg ? 18 : 12);
  }
  const subs = this.corta(this.sub || '', 9.5, false, this.L).slice(0, 4);
  subs.forEach(function (t, i) { this.txt(t, M, y + i * 11.5, 9.5, false); }, this);
  y += subs.length * 11.5 - 2;
  c.lineWidth = 1.6; c.beginPath(); c.moveTo(M, y); c.lineTo(this.W - M, y); c.stroke();
  this.y = y + 6;
  if (this.cols) this.cab();
};
/* o nome no banco continua "Refazer · L0052" (LOTES.ehRefazer depende dele); só a folha muda */
FOLHAS.nomeLote = function (nome) {
  const t = String(nome || '').trim(), m = /^Refazer ·\s*(.*)$/.exec(t);
  return m ? { urg: true, texto: 'URGENTE · PEÇAS REFEITAS' + (m[1] ? ' · ' + m[1] : '') } : { urg: false, texto: t };
};
FOLHAS.Papel.prototype.cab = function () {
  let x = this.M; const c = this.c;
  this.cols.forEach(function (q) { this.txt(q.t.toUpperCase(), q.a === 'c' ? x + q.w / 2 : x + 3, this.y + 9, 7.5, true, q.a === 'c' ? 'center' : 'left'); x += q.w; }, this);
  this.y += 13; c.lineWidth = 0.9; c.beginPath(); c.moveTo(this.M, this.y); c.lineTo(this.W - this.M, this.y); c.stroke();
};
/* colunas em fração da largura */
FOLHAS.Papel.prototype.tabela = function (cols) {
  const tot = cols.reduce(function (s, q) { return s + q.w; }, 0), L = this.L;
  this.cols = cols.map(function (q) { return { t: q.t, a: q.a, w: q.w / tot * L }; });
  if (this.y + 45 > this.fim) this.nova(); else this.cab();
};
FOLHAS.Papel.prototype.secao = function (t, dir) {
  this.cols = null;
  if (this.y + 70 > this.fim) this.nova();
  const c = this.c; this.y += 6;
  c.fillStyle = '#e6e6e6'; c.fillRect(this.M, this.y, this.L, 19); c.fillStyle = '#000';
  this.txt(t, this.M + 6, this.y + 13.5, 11.5, true);
  if (dir) this.txt(dir, this.W - this.M - 6, this.y + 13, 9.5, false, 'right');
  this.y += 23;
};
/* célula: texto | {t, s, b, sub, box, bar, img:{im,w,h}, linha} */
FOLHAS.Papel.prototype.linha = function (cels) {
  const eu = this, c0 = this.c;
  const pr = cels.map(function (ce, i) {
    const o = typeof ce === 'object' && ce ? ce : { t: ce }, w = eu.cols[i].w - 6, s = o.s || 10;
    const l = o.t == null || o.t === '' ? [] : eu.corta(o.t, s, o.b, w), sb = o.sub ? eu.corta(o.sub, 8, false, w) : [];
    let h = l.length * s * 1.2 + sb.length * 9.8;
    if (o.box) h = 14; if (o.bar) h += 21; if (o.img) h = Math.max(h, o.img.h); if (o.linha) h = 20;
    return { o: o, l: l, sb: sb, s: s, h: h, w: w };
  });
  let H = Math.max.apply(null, pr.map(function (p) { return p.h; })) + 9;
  if (this.y + H > this.fim) { this.nova(); }
  let x = this.M; const c = this.c;
  pr.forEach(function (p, i) {
    const q = this.cols[i], ctr = q.a === 'c', tx = ctr ? x + q.w / 2 : x + 3; let y = this.y + 4.5;
    if (p.o.box) { c.lineWidth = 1.1; c.strokeRect(x + q.w / 2 - 6.5, this.y + H / 2 - 6.5, 13, 13); }
    else if (p.o.linha) { c.lineWidth = 0.6; c.beginPath(); c.moveTo(x + 5, this.y + H - 6); c.lineTo(x + q.w - 5, this.y + H - 6); c.stroke(); }
    else if (p.o.img) c.drawImage(p.o.img.im, x + 2, y, p.o.img.w, p.o.img.h);
    else {
      p.l.forEach(function (t) { this.txt(t, tx, y + p.s * 0.95, p.s, p.o.b, ctr ? 'center' : 'left'); y += p.s * 1.2; }, this);
      p.sb.forEach(function (t) { this.txt(t, tx, y + 7.5, 8, false, ctr ? 'center' : 'left'); y += 9.8; }, this);
      if (p.o.bar) { const b = BARCODE.rects(p.o.bar, { height: 17, narrow: 0.72, ratio: 2.5 }), k = Math.min(1, p.w / b.totalWidth); b.rects.forEach(function (r) { c.fillRect(tx + r.x * k, y + 2 + r.y, r.w * k, r.h); }); }
    }
    x += q.w;
  }, this);
  this.y += H; c.lineWidth = 0.45; c.beginPath(); c.moveTo(this.M, this.y); c.lineTo(this.W - this.M, this.y); c.stroke();
};
FOLHAS.Papel.prototype.nota = function (t) {
  this.cols = null; const ls = this.corta(t, 9.5, false, this.L);
  if (this.y + ls.length * 12 + 8 > this.fim) this.nova();
  ls.forEach(function (x) { this.y += 12; this.txt(x, this.M, this.y, 9.5, false); }, this); this.y += 4;
};
FOLHAS.Papel.prototype.fecha = function () {
  const n = this.pags.length, k = FOLHAS.DPI / 72, eu = this, hoje = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  this.pags.forEach(function (cv, i) {
    const c = eu.c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = '#000';
    eu.txt(eu.lote.code + ' · ' + eu.titulo + ' · ' + hoje, eu.M, eu.H - 26, 8, false);
    eu.txt('página ' + (i + 1) + ' de ' + n, eu.W - eu.M, eu.H - 26, 8, true, 'right');
  });
  return this.pags;
};

/* ---- FORMATO DA IMPRESSORA (raster 8 bits cinza, PWG 5102.4 ou URF) ---- */
FOLHAS.linhas = function (cv) {   // RLE por linha: igual nos dois formatos
  const W = cv.width, H = cv.height, c = cv.getContext('2d'), out = [], FX = 256;
  let ant = null, rep = 0, dados = null, tam = 0;
  const solta = function () { if (ant) { out.push(new Uint8Array([rep - 1])); out.push(dados); tam += 1 + dados.length; } };
  for (let y0 = 0; y0 < H; y0 += FX) {
    const h = Math.min(FX, H - y0), px = c.getImageData(0, y0, W, h).data;
    for (let y = 0; y < h; y++) {
      const l = new Uint8Array(W); let igual = !!ant && rep < 256;
      for (let x = 0, p = y * W * 4; x < W; x++, p += 4) {
        const v = Math.round((px[p] * 77 + px[p + 1] * 150 + px[p + 2] * 29) / 256 / 36.4286) * 36.4286;   // 8 tons
        l[x] = v; if (igual && l[x] !== ant[x]) igual = false;
      }
      if (igual) { rep++; continue; }
      solta(); ant = l; rep = 1;
      const b = []; let i = 0;
      while (i < W) {
        let r = 1; while (r < 128 && i + r < W && l[i + r] === l[i]) r++;
        if (r > 1 || i === W - 1) { b.push(r - 1, l[i]); i += r; continue; }
        let k = 1; while (k < 128 && i + k < W && !(i + k + 1 < W && l[i + k] === l[i + k + 1])) k++;
        if (k === 1) b.push(0, l[i]); else { b.push(257 - k); for (let j = 0; j < k; j++) b.push(l[i + j]); }
        i += k;
      }
      dados = Uint8Array.from(b);
    }
  }
  solta();
  return { partes: out, tam: tam };
};
FOLHAS.codifica = function (pags, fmt) {
  const n = pags.length, tudo = [], asc = function (t) { return Uint8Array.from(t, function (x) { return x.charCodeAt(0); }); };
  if (fmt === 'image/urf') { const h = new Uint8Array(12); h.set(asc('UNIRAST')); new DataView(h.buffer).setUint32(8, n); tudo.push(h); } else tudo.push(asc('RaS2'));
  pags.forEach(function (cv) {
    const W = cv.width, H = cv.height, D = FOLHAS.DPI;
    if (fmt === 'image/urf') {
      const h = new Uint8Array(32), v = new DataView(h.buffer); h[0] = 8; h[1] = 0; h[2] = 1; h[3] = 4; v.setUint32(12, W); v.setUint32(16, H); v.setUint32(20, D); tudo.push(h);
    } else {
      const h = new Uint8Array(1796), v = new DataView(h.buffer), s = function (o, t) { h.set(asc(t), o); }, u = function (o, x) { v.setUint32(o, x); };
      s(0, 'PwgRaster'); s(128, 'stationery'); u(276, D); u(280, D); u(340, 1); u(352, 612); u(356, 792); u(372, W); u(376, H);
      u(384, 8); u(388, 8); u(392, W); u(400, 18); u(420, 1); u(452, n); u(456, 1); u(460, 1); u(472, W); u(476, H); u(480, 0xffffff); u(484, 4); s(1732, 'na_letter_8.5x11in');
      tudo.push(h);
    }
    FOLHAS.linhas(cv).partes.forEach(function (p) { tudo.push(p); });
  });
  return new Blob(tudo, { type: 'application/octet-stream' });
};
FOLHAS.gz64 = async function (blob) {
  const buf = await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  return await new Promise(function (ok, no) { const f = new FileReader(); f.onload = function () { ok(String(f.result).split(',')[1]); }; f.onerror = no; f.readAsDataURL(buf); });
};

/* ---- O QUE TEM PRA FAZER ---- */
FOLHAS.svg = function (txt, larg) {   // desenho da porta → imagem
  return new Promise(function (ok) {
    const m = txt.match(/width="([\d.]+)" height="([\d.]+)"/); if (!m) return ok(null);
    const im = new Image(); im.onload = function () { ok({ im: im, w: larg, h: larg * m[2] / m[1] }); }; im.onerror = function () { ok(null); };
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(txt.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/class="lp-svg-cota"/g, 'font-size="9" font-family="Arial" fill="#000"'));
  });
};
/* cabide e perfil do XML vêm por metro, um item por pedaço: medida de cada corte */
FOLHAS.cortesXml = function (texto) {
  const doc = new DOMParser().parseFromString(texto, 'application/xml'), out = [], els = doc.getElementsByTagName('ITEM');
  const num = function (v) { const n = Number(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; };
  for (let i = 0; i < els.length; i++) {
    const el = els[i]; if ((el.getAttribute('UNIT') || '').toUpperCase() !== 'M' || el.getAttribute('FAMILY') !== 'Hardwares') continue;
    const desc = (el.getAttribute('DESCRIPTION') || '').replace(/\s+/g, ' ').trim(), len = num(el.getAttribute('WIDTH'));
    if (/^(EDGE ?BAND|FITA|EB\d)/i.test(desc) || !(len > 0)) continue;
    let q = num(el.getAttribute('QUANTITY')) * 1000 / len;
    for (let p = el.parentNode; p && p.nodeType === 1; p = p.parentNode) if (p.nodeName === 'ITEM') q *= num(p.getAttribute('QUANTITY')) || 1;
    q = Math.round(q); if (q < 1) continue;
    out.push({ nome: desc.replace(/^[A-Z]+\d+\w*\s*-\s*/i, '').replace(/\s+\d+([.,]\d+)?$/, ''), len: len, q: q });
  }
  return out;
};
/* pedidos PROMOB do lote: itens do XML, somados por item e por pedido */
FOLHAS.promob = async function (batchId) {
  const bo = FOLHAS.ck(await FOLHAS.erp().from('batch_orders').select('order_id').eq('batch_id', batchId)).data || [];
  const out = { itens: [], sem: [], cortes: [], studio: false }; if (!bo.length) return out;
  const os = FOLHAS.ck(await DATA.sb().from('orders').select('id, order_type, factory_number, po_name, client_name, promob_meta').in('id', bo.map(function (x) { return x.order_id; }))).data || [];
  out.studio = os.some(function (x) { return x.order_type !== 'promob'; });   // só o Studio tem minifix contado pelos furos (demorado)
  const ac = {};
  for (const o of os.filter(function (x) { return x.order_type === 'promob'; }).sort(function (a, b) { return (a.factory_number || 0) - (b.factory_number || 0); })) {
    const rot = String(o.factory_number || '').padStart(5, '0') + ' ' + (o.po_name || o.client_name || ''), path = o.promob_meta && o.promob_meta.xml_path;
    if (!path) { out.sem.push(rot); continue; }
    try {
      const d = await DATA.sb().storage.from('promob-xml').download(path); if (d.error) throw d.error;
      const xml = await d.data.text();
      FOLHAS.cortesXml(xml).forEach(function (c) { out.cortes.push(Object.assign({ ped: rot }, c)); });
      PROG.lerXml(xml).forEach(function (i0) {
        PROG.iguais(i0).forEach(function (i) {
          const k = (i.esp ? 'e|' : 'i|') + i.k, a = ac[k] || (ac[k] = { nome: i.nome, un: i.un, cat: i.cat, esp: !!i.esp, total: 0, ped: {} });
          a.total += i.q; a.ped[rot] = (a.ped[rot] || 0) + i.q;
        });
      });
    } catch (e) { console.error('[folhas] XML', rot, e); out.sem.push(rot); }
  }
  out.itens = Object.keys(ac).map(function (k) { return ac[k]; }).sort(function (a, b) { return a.nome.localeCompare(b.nome); });
  return out;
};
FOLHAS.docs = async function (batchId, avisa) {
  const erp = FOLHAS.erp(), out = [], mm = LOTES_UI.mm, avisar = avisa || function () {};
  avisar('Lendo o lote…');
  const lote = await LOTES.batch(batchId), d = await LOTES.processos(batchId), pb = await FOLHAS.promob(batchId);
  const L = { code: lote.code, nome: lote.name || '' }, varios = (d.pedidos || []).length > 1;
  const onde = function (o) { return LOTES_UI._ondeTxt(o, varios); };
  const add = function (kind, plan, faz) { out.push({ kind: kind, plan_id: plan ? plan.id : null, titulo: FOLHAS.NOMES[kind] + (plan ? ' ' + (plan.code || '') : ''), desenha: faz }); };
  const med = function (w, h) { return mm(w) + ' × ' + mm(h); };

  /* chapas, retalhos e sobras: por plano salvo (o já cortado não tem mais o que separar) */
  for (const p0 of (lote._plans || []).filter(function (p) { return p.status === 'salvo'; }).sort(function (a, b) { return a.version - b.version; })) {
    const plan = await RETALHOS_PDF._carregar(p0.id), nm = LOTES.sheetMachineNo(plan), porId = {};
    const sh = plan._sheets.slice().sort(function (a, b) { return a.index_no - b.index_no; }), novas = sh.filter(function (s) { return s.source !== 'retalho'; }), ret = sh.filter(function (s) { return s.source === 'retalho'; });
    plan._ocUsados.concat(plan._ocGerados).forEach(function (o) { porId[o.id] = o; }); sh.forEach(function (s) { porId['s' + s.id] = s; });
    const veio = function (o) { return RETALHOS_PDF._veio(plan, o.color_id, o.width_mm) || ''; };
    if (novas.length) add('chapas', plan, function () {
      const g = {}; novas.forEach(function (s) { const k = [s.color_name, s.espessura_mm, s.width_mm, s.height_mm].join('|'); (g[k] = g[k] || []).push(s); });
      const P = new FOLHAS.Papel('SEPARAR CHAPAS', novas.length + ' chapa(s) inteira(s). Plano ' + (plan.code || ''), L);
      P.tabela([{ t: '', w: 6, a: 'c' }, { t: 'Qtd', w: 11, a: 'c' }, { t: 'Cor', w: 40 }, { t: 'Chapa', w: 28 }, { t: 'Nº na máquina', w: 18 }]);
      Object.keys(g).sort().forEach(function (k) {
        const s = g[k][0], ns = g[k].map(function (x) { return nm[x.id].n; }).sort(function (a, b) { return a - b; });
        P.linha([{ box: 1 }, { t: String(g[k].length), s: 22, b: 1 }, { t: s.color_name, s: 15, b: 1, sub: LOTES_UI.esp(s.espessura_mm) + ' mm' }, { t: med(s.width_mm, s.height_mm), s: 11 }, { t: ns.length === 1 ? String(ns[0]) : ns[ns.length - 1] - ns[0] === ns.length - 1 ? ns[0] + ' a ' + ns[ns.length - 1] : ns.join(', '), s: 11 }]);
      });
      return P;
    });
    if (ret.length) add('retalhos', plan, function () {
      const P = new FOLHAS.Papel('PEGAR RETALHOS', ret.length + ' retalho(s), na ordem em que entram na máquina. Plano ' + (plan.code || ''), L);
      P.tabela([{ t: 'Pego', w: 7, a: 'c' }, { t: 'Código', w: 26 }, { t: 'Cor', w: 24 }, { t: 'Medida', w: 22 }, { t: 'Local', w: 14 }, { t: 'Nº máq.', w: 10, a: 'c' }]);
      ret.forEach(function (s) { const o = porId[s.offcut_id]; P.linha([{ box: 1 }, { t: o ? o.code : 'retalho', s: 11, b: 1, bar: o ? o.code : null }, { t: s.color_name, s: 11, b: 1 }, { t: med(s.width_mm, s.height_mm), s: 12, b: 1, sub: veio(s) }, { t: (o && o.location) || '—', s: 12, b: 1 }, { t: String(nm[s.id].n), s: 11 }]); });
      P.nota('Não achou ou a medida não bate? Não corte: avise antes.');
      return P;
    });
    if (plan._ocGerados.length) add('sobras', plan, function () {
      const P = new FOLHAS.Papel('CONFERIR AS SOBRAS', plan._ocGerados.length + ' sobra(s) que voltam pro estoque depois do corte. Plano ' + (plan.code || ''), L);
      P.tabela([{ t: 'Ok', w: 7, a: 'c' }, { t: 'Código', w: 26 }, { t: 'Cor', w: 22 }, { t: 'Medida prevista', w: 22 }, { t: 'Nº máq.', w: 9, a: 'c' }, { t: 'Medida real', w: 16 }, { t: 'Local', w: 13 }]);
      plan._ocGerados.slice().sort(function (a, b) { const f = function (o) { const s = porId['s' + o.origin_sheet_id]; return s ? s.index_no : 9999; }; return f(a) - f(b) || String(a.code).localeCompare(String(b.code)); }).forEach(function (o) {
        P.linha([{ box: 1 }, { t: o.code, s: 11, b: 1, bar: o.code }, { t: o.color_name, s: 10.5 }, { t: med(o.width_mm, o.height_mm), s: 11, b: 1, sub: veio(o) }, { t: nm[o.origin_sheet_id] ? String(nm[o.origin_sheet_id].n) : '', s: 11 }, { linha: 1 }, { linha: 1 }]);
      });
      return P;
    });
  }

  /* ferragens: Studio por módulo + PROMOB por pedido (XML) */
  let mont = [], avMont = '';
  avisar('Contando minifix e cavilha…');
  if (pb.studio) try { mont = (await LOTES.ferragemMontagem(batchId, avisar)).linhas || []; } catch (e) { console.error('[folhas] montagem', e); avMont = 'Minifix e cavilha do Studio não entraram nesta folha: ' + (e.message || e); }
  const fer = (d.ferragens || []).concat(mont).filter(function (f) { return f.total > 0; });
  const pbF = pb.itens.filter(function (i) { return !i.esp || ['puxador', 'lixeira', 'tempero'].indexOf(i.cat) >= 0; });
  const pbDe = function (cat) { return pb.itens.filter(function (i) { return i.esp && i.cat === cat; }); };
  const linhasPb = function (P, lista) {
    P.tabela([{ t: '', w: 6, a: 'c' }, { t: 'Total', w: 17 }, { t: 'Item', w: 40 }, { t: 'Por pedido', w: 45 }]);
    lista.forEach(function (i) { P.linha([{ box: 1 }, { t: PROG.unidade(i.total, i.un), s: 12.5, b: 1 }, { t: i.nome, s: 11, b: 1 }, { t: Object.keys(i.ped).map(function (k) { return k + ': ' + FOLHAS.n(i.ped[k]); }).join('\n'), s: 9.5 }]); });
  };
  if (fer.length || pbF.length || pb.sem.length) add('ferragens', null, function () {
    const P = new FOLHAS.Papel('SEPARAR FERRAGENS', 'Tudo que é comprado pronto, pra separar antes da montagem.', L);
    if (pbF.length) { P.secao('Pedidos PROMOB', pbF.length + ' itens'); linhasPb(P, pbF); }
    LOTES.CATS_FERRAGEM.forEach(function (c) {
      const l = fer.filter(function (f) { return f.cat === c.id; }); if (!l.length) return;
      P.secao(c.label); P.tabela([{ t: '', w: 6, a: 'c' }, { t: 'Total', w: 13 }, { t: 'Item', w: 36 }, { t: 'Por módulo', w: 53 }]);
      l.forEach(function (f) { P.linha([{ box: 1 }, { t: LOTES_UI._qtdFer(f.total, f.unit), s: 13, b: 1 }, { t: f.nome, s: 10.5, b: 1, sub: f.code || '' }, { t: FOLHAS.porMod(f.porMod, varios, f.unit), s: 9 }]); });
    });
    if (pb.sem.length) P.nota('SEM XML (ferragens não contadas): ' + pb.sem.join('; '));
    if (avMont) P.nota(avMont);
    return P;
  });
  if (d.aluminio.length || pb.cortes.length) add('aluminio', null, function () {
    const P = new FOLHAS.Papel('CORTAR ALUMÍNIO', 'Medida e ângulo de cada corte, e como aproveitar a barra.', L);
    d.aluminio.forEach(function (g) {
      P.secao(g.material, g.totalPecas + ' corte(s) · ' + FOLHAS.n(g.totalMm / 1000) + ' m');
      P.tabela([{ t: '', w: 6, a: 'c' }, { t: 'Qtd', w: 9 }, { t: 'Comprimento', w: 18 }, { t: 'Corte', w: 13 }, { t: 'Peça', w: 28 }, { t: 'Módulos', w: 30 }]);
      g.cortes.forEach(function (ct) { P.linha([{ box: 1 }, { t: ct.quantity + '×', s: 13, b: 1 }, { t: mm(ct.len) + ' mm', s: 13, b: 1 }, { t: ct.angulo }, { t: (ct.furo ? LOTES_UI._furoTxt(ct) + '\n' : '') + ct.ref, s: 9.5, sub: ct.portas.length ? 'porta: ' + ct.portas.join(', ') : '' }, { t: onde(ct.onde), s: 9 }]); });
      if (g.barras && g.barras.length) P.nota('Barras de ' + mm(g.barra_mm) + ' mm:\n' + g.barras.map(function (b, i) { return '#' + (i + 1) + ' = ' + b.cortes.map(function (c) { return mm(c.len); }).join(' + ') + ' (sobra ' + mm(Math.max(0, g.barra_mm - b.usado)) + ')'; }).join('\n'));
    });
    const gr = {}; pb.cortes.forEach(function (c) { const a = gr[c.nome] = gr[c.nome] || { m: 0, n: 0, l: {} }; a.m += c.len * c.q; a.n += c.q; const x = a.l[c.len] = a.l[c.len] || {}; x[c.ped] = (x[c.ped] || 0) + c.q; });
    Object.keys(gr).sort().forEach(function (k) {
      const a = gr[k]; P.secao(k + ' (PROMOB)', a.n + ' corte(s) · ' + FOLHAS.n(a.m / 1000) + ' m');
      P.tabela([{ t: '', w: 6, a: 'c' }, { t: 'Qtd', w: 10 }, { t: 'Comprimento', w: 22 }, { t: 'Pedido', w: 65 }]);
      Object.keys(a.l).map(Number).sort(function (x, y) { return y - x; }).forEach(function (len) { const x = a.l[len]; P.linha([{ box: 1 }, { t: Object.keys(x).reduce(function (s, p) { return s + x[p]; }, 0) + '×', s: 13, b: 1 }, { t: mm(len) + ' mm', s: 13, b: 1 }, { t: Object.keys(x).map(function (p) { return p + ': ' + x[p]; }).join('\n'), s: 9.5 }]); });
    });
    return P;
  });
  if (d.vidros.length || pbDe('vidro').length) add('vidros', null, function () {
    const P = new FOLHAS.Papel('VIDROS', 'Largura × altura.', L);
    if (d.vidros.length) {
      P.tabela([{ t: '', w: 6, a: 'c' }, { t: 'Qtd', w: 9 }, { t: 'Medida', w: 27 }, { t: 'Espessura', w: 12 }, { t: 'Vidro', w: 24 }, { t: 'Módulos', w: 28 }]);
      d.vidros.forEach(function (v) { P.linha([{ box: 1 }, { t: v.quantity + '×', s: 13, b: 1 }, { t: LOTES_UI._pol(v.w) + ' × ' + LOTES_UI._pol(v.h), s: 11.5, b: 1, sub: med(v.w, v.h) + ' mm' }, { t: LOTES_UI._pol(v.esp) }, { t: v.tipo }, { t: onde(v.onde), s: 9, sub: v.portas.join(', ') }]); });
    }
    if (pbDe('vidro').length) { P.secao('Pedidos PROMOB'); linhasPb(P, pbDe('vidro')); }
    return P;
  });
  if (d.montagem.length) add('montagem', null, async function () {
    const P = new FOLHAS.Papel('MONTAR PORTAS E PAINÉIS', 'O que sai do corte e precisa ser montado.', L);
    for (const t of LOTES.TIPOS_MONTAGEM) {
      const l = d.montagem.filter(function (m) { return m.tipo === t.id; }); if (!l.length) continue;
      P.secao(t.label, l.reduce(function (s, m) { return s + Math.round(m.quantity); }, 0) + '');
      P.tabela([{ t: '', w: 6, a: 'c' }, { t: 'Desenho', w: 15 }, { t: 'Módulo', w: 17 }, { t: 'Porta / painel', w: 34 }, { t: 'Partes', w: 38 }]);
      for (const m of l) {
        const im = await FOLHAS.svg(LOTES_UI._svgPorta(m), 62);
        P.linha([{ box: 1 }, im ? { img: im } : '', { t: 'MÓD ' + m.mod + (m.quantity > 1 ? '\n' + Math.round(m.quantity) + '×' : ''), s: 11.5, b: 1, sub: varios ? m.pedido : '' },
          { t: m.ref + '\n' + mm(m.w) + ' × ' + mm(m.h) + ' × ' + LOTES_UI.esp(m.t) + ' mm', s: 10, b: 1, sub: [m.movel || ''].concat(LOTES_UI._portaInfo(m).map(function (i) { return i.rot + ': ' + i.val; })).filter(Boolean).join('\n') },
          { t: (m.partes || []).map(function (p) { return (p.quantity > 1 ? Math.round(p.quantity) + '× ' : '') + p.ref + ' — ' + [p.w, p.h, p.d].filter(function (x) { return x > 0; }).map(function (x) { return mm(x); }).join(' × ') + (p.furo ? ' COM FURO' : ''); }).join('\n'), s: 9 }]);
      }
    }
    return P;
  });
  if (d.dovetail.length || pbDe('dovetail').length) add('dovetail', null, function () {
    const P = new FOLHAS.Papel('GAVETAS DOVETAIL', 'Caixotes comprados. Birch 15,9 mm, medida externa.', L);
    if (d.dovetail.length) {
      P.tabela([{ t: '', w: 6, a: 'c' }, { t: 'Qtd', w: 10 }, { t: 'Largura × altura × profundidade', w: 40 }, { t: 'Módulos', w: 45 }]);
      d.dovetail.forEach(function (g) { P.linha([{ box: 1 }, { t: g.quantity + '×', s: 13, b: 1 }, { t: mm(g.w) + ' × ' + mm(g.h) + ' × ' + mm(g.d) + ' mm', s: 12, b: 1, sub: g.reference }, { t: onde(g.onde), s: 9.5 }]); });
    }
    if (pbDe('dovetail').length) { P.secao('Pedidos PROMOB'); linhasPb(P, pbDe('dovetail')); }
    return P;
  });
  return out.sort(function (a, b) { return FOLHAS.ORDEM.indexOf(a.kind) - FOLHAS.ORDEM.indexOf(b.kind); });
};
FOLHAS.porMod = function (l, varios, un) {
  const g = {}; l.forEach(function (m) { const k = varios ? m.pedido || '' : ''; (g[k] = g[k] || []).push(('M' + m.mod + ': ' + LOTES_UI._qtdFer(m.qtd, un)).replace(/ /g, '\u00a0')); });
  return Object.keys(g).map(function (k) { return (k ? k + ' → ' : '') + g[k].join('\u00a0 · '); }).join('\n');
};

/* ---- FILA ---- */
FOLHAS.grava = async function (batchId, doc) {
  const P = await doc.desenha(), pags = P.fecha();
  const b64 = await FOLHAS.gz64(FOLHAS.codifica(pags, FOLHAS.FORMATO)), erp = FOLHAS.erp();
  const j = FOLHAS.ck(await erp.from('print_jobs').insert({ batch_id: batchId, plan_id: doc.plan_id || null, kind: doc.kind, title: (P.lote.code + ' ' + doc.titulo).trim(), pages: pags.length, format: FOLHAS.FORMATO, status: 'montando' }).select('id').single()).data;
  FOLHAS.ck(await erp.from('print_job_files').insert({ job_id: j.id, gz_b64: b64 }));
  FOLHAS.ck(await erp.from('print_jobs').update({ status: 'fila' }).eq('id', j.id));
  return pags.length;
};
/* só o que ainda não foi pra fila; devolve { folhas, paginas, ja } */
FOLHAS.enfileira = async function (batchId, avisa) {
  const ex = FOLHAS.ck(await FOLHAS.erp().from('print_jobs').select('kind, plan_id, status').eq('batch_id', batchId).in('status', ['fila', 'imprimindo', 'impresso'])).data || [];
  const tem = new Set(ex.map(function (x) { return x.kind + '|' + (x.plan_id || ''); })), docs = await FOLHAS.docs(batchId, avisa), r = { folhas: 0, paginas: 0, ja: 0 };
  for (const d of docs) {
    if (tem.has(d.kind + '|' + (d.plan_id || ''))) { r.ja++; continue; }
    if (avisa) avisa('Folha: ' + FOLHAS.NOMES[d.kind] + '…');
    r.paginas += await FOLHAS.grava(batchId, d); r.folhas++;
  }
  return r;
};
/* depois do envio pra máquina: erro aqui nunca desfaz o envio */
FOLHAS.doEnvio = async function (batchId, avisa) {
  try { return await FOLHAS.enfileira(batchId, avisa); }
  catch (e) {
    console.error('[folhas]', e);
    alert('O lote foi para a máquina, mas as folhas não entraram na fila da impressora: ' + (FOLHAS.semTabela(e) ? 'falta rodar a migration 432.' : (e && e.message) || e) + '\n\nNa tela do lote dá para mandar de novo em "Folhas do lote".');
    return null;
  }
};

/* ---- QUADRO NA TELA DO LOTE + AVISO NA PROGRAMAÇÃO ---- */
FOLHAS.ST = { montando: ['montando', 'erp-pill-warn'], fila: ['na fila', 'erp-pill-warn'], imprimindo: ['imprimindo', 'erp-pill-warn'], impresso: ['impressa', 'erp-pill-ok'], erro: ['não saiu', 'erp-pill-danger'], cancelado: ['cancelada', ''] };
FOLHAS.impressora = async function () {
  const r = await FOLHAS.erp().from('machine_status').select('estado, received_at').eq('machine', 'seccionadora').maybeSingle();
  const e = (r.data && r.data.estado) || {}, vivo = r.data && Date.now() - new Date(r.data.received_at).getTime() < 120000, i = e.impressora || null;
  if (!vivo) return { ok: false, txt: 'o computador da seccionadora está desligado; as folhas esperam' };
  if (!i) return { ok: false, txt: 'aguardando a primeira resposta da impressora' };
  return i.ligada ? { ok: !i.problema, txt: i.problema ? 'impressora ligada, com aviso: ' + i.problema : 'impressora ligada' } : { ok: false, txt: 'impressora desligada; as folhas esperam ela ligar' };
};
FOLHAS.quadro = async function (el) {
  const id = el.dataset.folhasB, E = UI.esc;
  let js, imp;
  try { js = FOLHAS.ck(await FOLHAS.erp().from('print_jobs').select('id, kind, title, pages, status, detail, created_at, printed_at').eq('batch_id', id).neq('status', 'cancelado').order('seq', { ascending: false }).limit(40)).data || []; imp = await FOLHAS.impressora(); }
  catch (e) { el.innerHTML = FOLHAS.semTabela(e) ? '' : '<div class="erp-error">Folhas: ' + E(e.message || String(e)) + '</div>'; return; }
  const esp = js.filter(function (j) { return ['fila', 'imprimindo'].indexOf(j.status) >= 0; }).length;
  const dt = function (x) { return new Date(x).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };
  const h = '<div class="erp-panel" style="padding:12px 14px;margin:0 0 14px"><div style="display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center"><b>Folhas do lote</b>' +
    '<span class="erp-muted">' + E(imp.txt) + (esp ? ' · ' + esp + ' na fila' : '') + '</span><button class="erp-btn-secondary erp-btn-sm" style="margin-left:auto" data-folhas-manda="' + id + '">' + (js.length ? 'Mandar o que falta' : 'Mandar para a impressora') + '</button></div>' +
    (js.length ? '<div style="display:flex;flex-wrap:wrap;gap:6px 8px;margin-top:9px">' + js.map(function (j) {
      const s = FOLHAS.ST[j.status] || [j.status, ''];
      return '<span style="display:inline-flex;gap:7px;align-items:center;border:1px solid var(--border);border-radius:8px;padding:4px 6px 4px 9px;font-size:13px" title="' + E((j.detail || '') + ' ' + dt(j.printed_at || j.created_at)) + '">' + E(FOLHAS.NOMES[j.kind] || j.title) + (j.pages > 1 ? ' <span class="erp-muted">' + j.pages + ' págs.</span>' : '') + ' ' + UI.pill(s[0] + (j.status === 'impresso' ? ' ' + dt(j.printed_at) : ''), s[1]) +
        (j.status === 'fila' ? '<button class="erp-btn-secondary erp-btn-sm" data-folha-x="' + j.id + '" title="Tirar da fila">✕</button>' : j.status === 'impresso' || j.status === 'erro' ? '<button class="erp-btn-secondary erp-btn-sm" data-folha-re="' + j.id + '" title="Imprimir de novo">↻</button>' : '') + '</span>';
    }).join('') + '</div>' : '') + '</div>';
  if (el._h !== h) { el._h = h; el.innerHTML = h; }
};
FOLHAS.pinta = function () { document.querySelectorAll('[data-folhas-b]').forEach(function (el) { FOLHAS.quadro(el); }); };
document.addEventListener('click', async function (e) {
  const b = e.target.closest && e.target.closest('[data-folhas-manda],[data-folha-x],[data-folha-re]'); if (!b || b.disabled) return;
  const d = b.dataset; b.disabled = true; let tr = null;
  try {
    if (d.folhasManda) {
      tr = UI.trava('Montando as folhas do lote', [{ k: 'f', label: 'Folhas', peso: 1, seg: 20 }]); tr.etapa('f');
      const r = await FOLHAS.enfileira(d.folhasManda, function (t) { tr.msg(t); }); tr.fim(); tr = null;
      alert(r.folhas ? r.folhas + ' folha(s) na fila da impressora (' + r.paginas + ' página(s)).' : r.ja ? 'Todas as folhas deste lote já estão na fila ou impressas. Para repetir uma, use ↻.' : 'Este lote não tem nada para separar.');
    } else if (d.folhaX) FOLHAS.ck(await FOLHAS.erp().from('print_jobs').update({ status: 'cancelado' }).eq('id', d.folhaX).eq('status', 'fila'));
    else FOLHAS.ck(await FOLHAS.erp().from('print_jobs').update({ status: 'fila', tries: 0, detail: null, printed_at: null, ipp_job: null }).eq('id', d.folhaRe).in('status', ['impresso', 'erro']));
  } catch (x) { console.error('[folhas]', x); alert(FOLHAS.semTabela(x) ? 'Falta rodar a migration 432 no Supabase.' : 'Não consegui: ' + ((x && x.message) || x)); }
  finally { if (tr) tr.fim(); b.disabled = false; FOLHAS.pinta(); }
});
setInterval(function () {
  document.querySelectorAll('[data-folhas-b]').forEach(function (el) { if (!el._h || Date.now() - (el._t || 0) > 15000) { el._t = Date.now(); el._h = el._h || ' '; FOLHAS.quadro(el); } });
}, 1500);
