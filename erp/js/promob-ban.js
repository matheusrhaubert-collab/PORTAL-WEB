/* Legno ERP — Furação (.ban) que vem pronta do PROMOB (02/12/2026, migration 370)
   ------------------------------------------------------------------------
   Matt (L0031): "a etiqueta tá com número da peça do nosso sistema, mas a
   furação puxa pelo número do plano de corte enviado, preciso um conversor
   dos .ban pra máquina conseguir encontrar as peças" + "na mesma aba, um
   botão do lado do outro, lista de peças e .ban" + "quando importar o lote
   todo do .ban já colocar um certinho nos pedidos que ele encontrou".

   COMO É O .ban DO PROMOB (pasta "Furações 536", 140 arquivos):
     nome do arquivo = id da peça no PROMOB (1058205.ban), o mesmo id da
     coluna 7 do CSV — a Lista PROMOB grava ele na obs ("PROMOB 1058205"),
     que vira erp.batch_pieces.description. Dentro: <Plane Name="NOME_PC"
     Code="NOME_PC" ...>. Conferido no L0031: os 140 casam 100% pelo id e a
     medida bate em todos.

   O QUE FAZ
   1) Lista PROMOB › "Furação (.ban)": solta a pasta/zip/arquivos do lote
      inteiro (ou de um pedido). Cada .ban é casado pelo id com as listas de
      peças dos pedidos PROMOB, gravado em erp.promob_bans (original, sem
      mexer nos furos) e a tabela de pedidos ganha "✓ n .ban".
   2) Baixar a furação do lote (FURACAO_LOTE.gerar, botão de sempre): cada
      .ban PROMOB sai com o código da NOSSA etiqueta — PC-xxxxxx.ban, e o
      Name/Code de dentro também. Código de TODOS os planos do lote (o lote
      pode ter um plano por cor). Peça sem etiqueta ainda (cor sem plano)
      fica de fora e é avisada.
   3) Bolinha "tem furação" na etiqueta (FURACAO_LOTE.marcarPecasFuradas):
      peça PROMOB com .ban importado ganha a bolinha.
*/
const PROMOBBAN = {};

PROMOBBAN.idDe = function (texto) { const m = String(texto || '').match(/PROMOB\s+(\d+)/); return m ? m[1] : null; };

/* ---------- ler a pasta / zip / arquivos ---------- */
PROMOBBAN._dec = function (buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); }
};
PROMOBBAN._um = function (nome, texto) {
  const base = String(nome || '').split(/[\\/]/).pop();
  const m = /^(\d+)\.ban$/i.exec(base);
  if (!m || !/<Plane\b/.test(texto)) return null;
  const w = /Width="([\d.]+)"/.exec(texto), h = /Hight="([\d.]+)"/.exec(texto);
  return { id: m[1], nome: base, content: texto, w: w ? Number(w[1]) : null, h: h ? Number(h[1]) : null };
};
PROMOBBAN.lerArquivos = async function (files) {
  const out = [], ignorados = [];
  for (const f of Array.from(files || [])) {
    if (/\.zip$/i.test(f.name)) {
      if (typeof JSZip === 'undefined') throw new Error('A biblioteca de ZIP não carregou — recarregue a página.');
      const zip = await JSZip.loadAsync(await f.arrayBuffer());
      for (const n of Object.keys(zip.files)) {
        const z = zip.files[n]; if (z.dir) continue;
        if (!/\.ban$/i.test(n)) { if (!/(^|\/)(__MACOSX|\.)/.test(n)) ignorados.push(n); continue; }
        const r = PROMOBBAN._um(n, PROMOBBAN._dec(await z.async('arraybuffer')));
        if (r) out.push(r); else ignorados.push(n);
      }
    } else if (/\.ban$/i.test(f.name)) {
      const r = PROMOBBAN._um(f.name, PROMOBBAN._dec(await f.arrayBuffer()));
      if (r) out.push(r); else ignorados.push(f.name);
    } else ignorados.push(f.name);
  }
  const vistos = {}; const unicos = [];
  out.forEach(function (b) { if (!vistos[b.id]) { vistos[b.id] = 1; unicos.push(b); } });
  return { bans: unicos, ignorados: ignorados };
};

/* ---------- casar com as listas dos pedidos PROMOB e gravar ---------- */
PROMOBBAN.importar = async function (bans, pedidoIds) {
  const sb = DATA.sb();
  const porId = {};
  for (let i = 0; i < pedidoIds.length; i += 100) {
    let from = 0;
    while (true) {
      const r = await sb.from('cutting_list_items').select('order_id, obs, part_name, comprimento_mm, largura_mm')
        .in('order_id', pedidoIds.slice(i, i + 100)).range(from, from + 999);
      if (r.error) throw r.error;
      (r.data || []).forEach(function (x) { const id = PROMOBBAN.idDe(x.obs); if (id) porId[id] = x; });
      if (!r.data || r.data.length < 1000) break;
      from += 1000;
    }
  }
  const ok = [], semPedido = [], medidaDif = [];
  bans.forEach(function (b) {
    const x = porId[b.id];
    if (!x) { semPedido.push(b.id); return; }
    if (b.w && b.h) {
      const a = [Number(x.comprimento_mm), Number(x.largura_mm)].sort(function (p, q) { return q - p; });
      const c = [b.w, b.h].sort(function (p, q) { return q - p; });
      if (Math.abs(a[0] - c[0]) > 1.5 || Math.abs(a[1] - c[1]) > 1.5) medidaDif.push(b.id + ' (' + (x.part_name || '') + ': lista ' + a.join('×') + ', .ban ' + c.join('×') + ')');
    }
    const lote = (String(x.obs || '').match(/lote\s+(\S+)/) || [])[1] || null;
    ok.push({ promob_id: b.id, order_id: x.order_id, file_name: b.nome, content: b.content, width_mm: b.w, height_mm: b.h, lote_promob: lote, imported_at: new Date().toISOString() });
  });
  const erp = LOTES.erp();
  for (let i = 0; i < ok.length; i += 50) {
    const r = await erp.from('promob_bans').upsert(ok.slice(i, i + 50), { onConflict: 'promob_id' });
    if (r.error) throw r.error;
  }
  const porPedido = {};
  ok.forEach(function (b) { porPedido[b.order_id] = (porPedido[b.order_id] || 0) + 1; });
  return { gravados: ok.length, porPedido: porPedido, semPedido: semPedido, medidaDif: medidaDif };
};

PROMOBBAN.contagem = async function (pedidoIds) {
  const out = {};
  const erp = LOTES.erp();
  for (let i = 0; i < pedidoIds.length; i += 100) {
    let from = 0;
    while (true) {
      const r = await erp.from('promob_bans').select('order_id').in('order_id', pedidoIds.slice(i, i + 100)).range(from, from + 999);
      if (r.error) throw r.error;
      (r.data || []).forEach(function (x) { out[x.order_id] = (out[x.order_id] || 0) + 1; });
      if (!r.data || r.data.length < 1000) break;
      from += 1000;
    }
  }
  return out;
};

/* ---------- o conversor: .ban do PROMOB → PC-xxxxxx.ban do lote ---------- */
PROMOBBAN.renomeia = function (content, code) {
  return String(content).replace(/(<Plane\b[^>]*?\bName=")[^"]*(")/, '$1' + code + '$2')
    .replace(/(<Plane\b[^>]*?\bCode=")[^"]*(")/, '$1' + code + '$2');
};
PROMOBBAN._cache = {};
PROMOBBAN.paraLote = async function (batchId) {
  const c = PROMOBBAN._cache[batchId];
  if (c && Date.now() - c.t < 20000) return c.v;
  const erp = LOTES.erp();
  let pecas = [], from = 0;
  while (true) {
    const r = await erp.from('batch_pieces').select('id, description, source, order_item_id, reference, module_name, comprimento_mm, largura_mm, espessura_mm').eq('batch_id', batchId).range(from, from + 999);
    if (r.error) throw r.error;
    pecas = pecas.concat(r.data || []);
    if (!r.data || r.data.length < 1000) break;
    from += 1000;
  }
  const vazio = { files: [], codigos: {}, total: 0, semEtiqueta: 0, temOutros: false, lote: '' };
  const comId = pecas.filter(function (p) { return PROMOBBAN.idDe(p.description); });
  vazio.temOutros = pecas.some(function (p) { return p.source === 'order_item'; });
  if (!comId.length) { PROMOBBAN._cache[batchId] = { t: Date.now(), v: vazio }; return vazio; }
  const ids = comId.map(function (p) { return PROMOBBAN.idDe(p.description); });
  const bans = {};
  for (let i = 0; i < ids.length; i += 100) {
    const r = await erp.from('promob_bans').select('promob_id, content').in('promob_id', ids.slice(i, i + 100));
    if (r.error) throw r.error;
    (r.data || []).forEach(function (b) { bans[b.promob_id] = b.content; });
  }
  const lb = await erp.from('batches').select('code').eq('id', batchId).maybeSingle();
  // códigos de TODOS os planos do lote (um plano por cor); o mais novo vence
  const pl = await erp.from('cut_plans').select('id, version').eq('batch_id', batchId).order('version', { ascending: true });
  if (pl.error) throw pl.error;
  const codes = {};
  for (const plano of (pl.data || [])) {
    let f = 0; const doPlano = {};
    while (true) {
      const r = await erp.from('cut_plan_pieces').select('piece_code, batch_piece_id').eq('plan_id', plano.id).range(f, f + 999);
      if (r.error) throw r.error;
      (r.data || []).forEach(function (x) { if (x.batch_piece_id && x.piece_code) (doPlano[x.batch_piece_id] = doPlano[x.batch_piece_id] || []).push(x.piece_code); });
      if (!r.data || r.data.length < 1000) break;
      f += 1000;
    }
    Object.keys(doPlano).forEach(function (k) { codes[k] = doPlano[k]; });
  }
  const v = { files: [], codigos: {}, total: 0, semEtiqueta: 0, temOutros: vazio.temOutros, lote: (lb.data && lb.data.code) || '', semEtiquetaLista: [] };
  comId.forEach(function (p) {
    const id = PROMOBBAN.idDe(p.description);
    const ban = bans[id]; if (!ban) return;
    v.total += 1;
    const cs = (codes[p.id] || []).slice().sort();
    if (!cs.length) { v.semEtiqueta += 1; v.semEtiquetaLista.push(id + ' ' + (p.reference || '')); return; }
    cs.forEach(function (code) {
      v.codigos[code] = true;
      v.files.push({ filename: code + '.ban', content: PROMOBBAN.renomeia(ban, code), piece_code: code, promob_id: id,
        module_name: p.module_name, reference: p.reference, comprimento_mm: p.comprimento_mm, largura_mm: p.largura_mm, espessura_mm: p.espessura_mm });
    });
  });
  v.files.sort(function (a, b) { return a.filename.localeCompare(b.filename); });
  PROMOBBAN._cache[batchId] = { t: Date.now(), v: v };
  return v;
};

/* ---------- ligação com a furação do lote ---------- */
(function () {
  if (typeof FURACAO_LOTE === 'undefined') return;
  const linhaIndice = function (f) {
    return [f.filename, f.piece_code, f.module_name, f.reference, Math.round(f.comprimento_mm || 0), Math.round(f.largura_mm || 0),
      Math.round(f.espessura_mm || 0), 1, 'PROMOB ' + f.promob_id, ''].join(';');
  };
  const origGerar = FURACAO_LOTE.gerar;
  FURACAO_LOTE.gerar = async function (batchId, btn, opts) {
    let prom = null;
    try { delete PROMOBBAN._cache[batchId]; prom = await PROMOBBAN.paraLote(batchId); } catch (e) { console.warn('[promob-ban] sem furação PROMOB:', e); }
    if (!prom || !prom.total) { FURACAO_LOTE._extras = null; return origGerar.apply(this, arguments); }
    const aviso = function (msg, erro) {
      if (!btn) return;
      let el = btn.parentNode.querySelector('.erp-furacao-status');
      if (!el) { el = document.createElement('span'); el.className = 'erp-furacao-status erp-xs'; btn.parentNode.appendChild(el); }
      el.style.color = erro ? 'var(--danger)' : 'var(--muted)'; el.textContent = msg;
    };
    const extraMsg = ' PROMOB: ' + prom.files.length + ' .ban com código da etiqueta' +
      (prom.semEtiqueta ? ' — ' + prom.semEtiqueta + ' peça(s) com .ban ainda sem etiqueta (cor sem plano de corte salvo; ficaram de fora)' : '') + '.';
    if (prom.semEtiqueta) console.warn('[promob-ban] .ban sem etiqueta no lote:', prom.semEtiquetaLista);
    if (prom.temOutros) {
      // lote misto: a furação de sempre + os PROMOB no mesmo zip
      FURACAO_LOTE._extras = { files: prom.files, linha: linhaIndice };
      try { await origGerar.apply(this, arguments); } finally { FURACAO_LOTE._extras = null; }
      const el = btn && btn.parentNode.querySelector('.erp-furacao-status');
      if (el) el.textContent += extraMsg;
      return;
    }
    if (!prom.files.length) { aviso('As ' + prom.total + ' peças com .ban PROMOB ainda não têm etiqueta — salve o plano de corte antes.', true); return; }
    if (typeof JSZip === 'undefined') { aviso('A biblioteca de ZIP não carregou — recarregue a página.', true); return; }
    const texto = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Gerando…'; }
    try {
      const zip = new JSZip();
      const indice = ['arquivo;codigo_peca;modulo;peca;comprimento_mm;largura_mm;espessura_mm;quantidade;origem;usinagem'];
      prom.files.forEach(function (f) { zip.file(f.filename, f.content); indice.push(linhaIndice(f)); });
      zip.file('00_indice.txt', indice.join('\r\n') + '\r\n');
      const blob = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'furacao_' + String(prom.lote || batchId).replace(/[^a-zA-Z0-9_-]+/g, '_') + '.zip';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      aviso(extraMsg.trim(), !!prom.semEtiqueta);
    } catch (e) {
      console.error('[promob-ban]', e); aviso(DATA.explainError ? DATA.explainError(e) : String(e), true);
    } finally { if (btn) { btn.disabled = false; btn.textContent = texto; } }
  };

  const origMarca = FURACAO_LOTE.marcarPecasFuradas;
  FURACAO_LOTE.marcarPecasFuradas = async function (batchId, pecasPlano) {
    let n = 0, erroOrig = null;
    try { n = await origMarca.apply(this, arguments); } catch (e) { erroOrig = e; }
    let prom = null;
    try { prom = await PROMOBBAN.paraLote(batchId); } catch (e) { console.warn('[promob-ban] bolinha PROMOB indisponível:', e); }
    if (prom && prom.files.length) {
      (pecasPlano || []).forEach(function (p) { if (prom.codigos[p.piece_code] && !p._furado) { p._furado = true; n += 1; } });
    }
    if (erroOrig && !(prom && prom.files.length)) throw erroOrig;
    return n;
  };
})();

/* ---------- tela: botão "Furação (.ban)" na Lista PROMOB ---------- */
(function () {
  if (typeof PROMOBL === 'undefined') return;
  const origResto = PROMOBL.renderResto;
  PROMOBL.renderResto = function (d, linhas) {
    let h = origResto.call(this, d, linhas);
    h = h.replace('<input type="file" id="pl-csv1"',
      '<label class="pl-file pl-banbtn">Furação (.ban) <input type="file" id="pl-ban" accept=".ban,.zip" multiple></label>' +
      '<label class="pl-file pl-banbtn">pasta de .ban <input type="file" id="pl-ban-dir" webkitdirectory multiple></label>' +
      '<input type="file" id="pl-csv1"');
    h = h.replace('<div id="pl-grupos"></div>', '<div id="pl-banres"></div><div id="pl-grupos"></div>');
    h = h.replace('<th>Lista de peças</th>', '<th>Lista de peças</th><th>Furação</th>');
    return h + '<style>.pl-banbtn{border-left:1px solid #d8cfc2;padding-left:12px}.pl-banres{border:1px solid #cfe3d6;background:#f3faf5;border-radius:10px;padding:10px 14px;margin:0 0 12px;font-size:13px}</style>';
  };
  const origLinha = PROMOBL.linhaHtml;
  PROMOBL.linhaHtml = function (o, d) {
    const h = origLinha.call(this, o, d);
    const n = d.bans ? d.bans[o.id] : null;
    const cel = n ? '<td><span class="pl-ok" title=".ban do PROMOB importados — vão pra furadeira com o código PC-… da etiqueta">✓ ' + n + ' .ban</span></td>'
      : '<td><span class="pl-hint">—</span></td>';
    // depois da célula "Lista de peças" (5ª)
    let k = 0;
    return h.replace(/<\/td>/g, function (m) { k += 1; return k === 5 ? m + cel : m; });
  };
  const origAfter = PROMOBL.after;
  PROMOBL.after = function (params, d) {
    origAfter.apply(this, arguments);
    if (d.err) return;
    const ids = d.pedidos.map(function (o) { return o.id; });
    PROMOBBAN.contagem(ids).then(function (c) {
      d.bans = c; ids.forEach(function (id) { if (c[id]) PROMOBL.atualizaLinha(id); });
    }).catch(function (e) {
      const box = document.getElementById('pl-banres');
      if (box && /promob_bans|does not exist|schema cache/i.test((e && e.message) || '')) box.innerHTML = '<div class="pl-err">Rode a migration 370 no Supabase pra importar a furação do PROMOB.</div>';
    });
    const roda = async function (files) {
      const box = document.getElementById('pl-banres');
      box.innerHTML = '<div class="pl-banres">Lendo os .ban…</div>';
      try {
        const lidos = await PROMOBBAN.lerArquivos(files);
        if (!lidos.bans.length) { box.innerHTML = '<div class="pl-err">Nenhum .ban do PROMOB encontrado (o nome tem que ser o id da peça, ex. 1058205.ban).</div>'; return; }
        box.innerHTML = '<div class="pl-banres">Casando ' + lidos.bans.length + ' .ban com as listas de peças…</div>';
        const r = await PROMOBBAN.importar(lidos.bans, ids);
        PROMOBBAN._cache = {};
        const c = await PROMOBBAN.contagem(ids); d.bans = c;
        ids.forEach(function (id) { PROMOBL.atualizaLinha(id); });
        const nomePed = function (id) { const o = d.pedidos.find(function (x) { return x.id === id; }); return o ? PROMOBL.num(o) + ' · ' + (o.po_name || '') : id; };
        box.innerHTML = '<div class="pl-banres"><b class="pl-ok">✓ ' + r.gravados + ' de ' + lidos.bans.length + ' .ban importados</b>' +
          '<div style="margin-top:6px">' + Object.keys(r.porPedido).map(function (id) { return '✓ ' + UI.esc(nomePed(id)) + ' — ' + r.porPedido[id] + ' .ban'; }).join('<br>') + '</div>' +
          (r.semPedido.length ? '<div class="pl-err" style="margin-top:6px">' + r.semPedido.length + ' .ban sem peça em nenhuma lista PROMOB (suba a lista do pedido antes): ' + UI.esc(r.semPedido.slice(0, 12).join(', ')) + (r.semPedido.length > 12 ? '…' : '') + '</div>' : '') +
          (r.medidaDif.length ? '<div class="pl-falta" style="margin-top:6px">⚠ medida diferente da lista em ' + r.medidaDif.length + ': ' + UI.esc(r.medidaDif.slice(0, 6).join('; ')) + '</div>' : '') +
          (lidos.ignorados.length ? '<div class="pl-hint" style="margin-top:6px">' + lidos.ignorados.length + ' arquivo(s) ignorados (não são .ban do PROMOB).</div>' : '') +
          '<div class="pl-hint" style="margin-top:6px">Na furação do lote (botão Furação (.ban) do lote) eles saem como PC-xxxxxx.ban, o código da etiqueta, e a etiqueta ganha a bolinha.</div></div>';
      } catch (e) {
        const m = (e && e.message) || String(e);
        box.innerHTML = '<div class="pl-err">' + UI.esc(/promob_bans|does not exist|schema cache/i.test(m) ? 'Rode a migration 370 no Supabase.' : m) + '</div>';
      }
    };
    ['pl-ban', 'pl-ban-dir'].forEach(function (idInp) {
      const inp = document.getElementById(idInp); if (!inp) return;
      inp.addEventListener('change', function () { const fs = Array.from(inp.files || []); inp.value = ''; if (fs.length) roda(fs); });
    });
  };
})();
