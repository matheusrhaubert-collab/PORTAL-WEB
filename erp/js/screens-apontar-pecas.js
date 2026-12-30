/* Legno ERP — Produção → Apontar peças (#/apontar-pecas)
 *
 * Matt (2026-11-18): "preciso uma tela que eu possa apontar peça a peça, eu
 * escolho o lote, e aparece uma lista de peças do lote, eu vou apontando uma
 * a uma, o sistema vai dando como ok, grava data e hora do apontamento. Essa
 * informação deve aparecer lá no portal pro cliente ver o andamento, pode
 * colocar 1/100, 2/100 e a barra verde ficando completa."
 *
 * Peças = erp.batch_pieces do lote (as peças FÍSICAS congeladas no lote),
 * uma linha por UNIDADE (quantity 3 = 3 linhas). Apontar = insert em
 * erp.piece_scans (migration 305), com data e hora; clicar de novo numa
 * apontada pergunta e desfaz (delete). O gatilho da 305 avisa o portal
 * (order_tracking_pulse) e a barra do cliente anda sozinha.
 *
 * Leitor de código de barras: o campo de cima aceita o código da etiqueta da
 * peça (PC-000123, cut_plan_pieces do plano mais novo do lote) + Enter. Sem
 * código, o mesmo campo filtra a lista (peça, módulo, pedido).
 */

const APONTAR = {};
APONTAR._d = null;   // { lote, unidades: [], porKey: {}, porCodigo: {}, scans: {} }

APONTAR.load = async function (p) {
  const batches = (await LOTES.batches()).filter(function (b) { return b.status !== 'cancelado'; });
  return { batches: batches, batchId: p && p.id };
};

APONTAR.render = function (params, d) {
  const sel = d.batchId || '';
  const ops = '<option value="">— escolha o lote —</option>' + d.batches.map(function (b) {
    const n = (b.batch_pieces || []).reduce(function (s, x) { return s + (Number(x.quantity) || 0); }, 0);
    const st = (LOTES_UI.BATCH_STATUS && LOTES_UI.BATCH_STATUS[b.status] || {}).label || b.status || '';
    return '<option value="' + UI.esc(b.id) + '"' + (b.id === sel ? ' selected' : '') + '>' + UI.esc(b.code) +
      (b.name ? ' · ' + UI.esc(b.name) : '') + ' — ' + n + ' peças' + (st ? ' (' + UI.esc(st) + ')' : '') + '</option>';
  }).join('');
  return UI.head('Apontar peças',
    'Escolha o lote e vá apontando peça por peça (clique na linha ou bipe a etiqueta). Cada apontamento grava data e hora e aparece no portal do cliente como andamento do pedido.') +
    '<div class="ap-top">' +
      '<label class="ap-lbl">Lote<select id="ap-lote" class="erp-input">' + ops + '</select></label>' +
      '<label class="ap-lbl">Juntar com lote<select id="ap-junta" class="erp-input"' + (sel ? '' : ' disabled') + '>' + APONTAR._juntaOps(d.batches, sel) + '</select></label>' +
      '<label class="ap-lbl ap-grow">Bipar etiqueta ou buscar<input id="ap-busca" class="erp-input" type="search" autocomplete="off" placeholder="PC-000123 + Enter, ou nome da peça / módulo / pedido"></label>' +
      '<label class="ap-lbl">Pedido<select id="ap-pedido" class="erp-input"><option value="">Todos</option></select></label>' +
      '<label class="ap-chk"><input type="checkbox" id="ap-esconde"> Esconder apontadas</label>' +
    '</div>' +
    '<div id="ap-prog" class="ap-prog" style="display:none"></div>' +
    '<div id="ap-msg" class="ap-msg"></div>' +
    '<div id="ap-lista" class="ap-lista"><div class="erp-muted">Escolha um lote.</div></div>' +
    APONTAR._css();
};

/* JUNTAR LOTES (20/11, Matt: lote complemento com as gavetas/etiquetas certas;
   "deixar o apontamento pegar as peças novas no lote antigo pra unificar").
   O lote principal guarda UM lote junto (localStorage legno_ap_junta =
   { principal: complemento }). As peças do complemento entram na mesma lista
   e cada apontamento é gravado no lote DONO da peça (batch_id certo), então
   o portal e os relatórios seguem corretos. */
APONTAR._juntaMapa = function () {
  try { return JSON.parse(localStorage.getItem('legno_ap_junta') || '{}') || {}; } catch (e) { return {}; }
};
APONTAR._juntaDe = function (id) { return id ? (APONTAR._juntaMapa()[id] || '') : ''; };
APONTAR._juntaGrava = function (id, extra) {
  const m = APONTAR._juntaMapa();
  if (extra) m[id] = extra; else delete m[id];
  try { localStorage.setItem('legno_ap_junta', JSON.stringify(m)); } catch (e) { /* ok */ }
};
APONTAR._juntaOps = function (batches, sel) {
  const atual = APONTAR._juntaDe(sel);
  return '<option value="">— nenhum —</option>' + batches.filter(function (b) { return b.id !== sel; }).map(function (b) {
    const n = (b.batch_pieces || []).reduce(function (s, x) { return s + (Number(x.quantity) || 0); }, 0);
    return '<option value="' + UI.esc(b.id) + '"' + (b.id === atual ? ' selected' : '') + '>' + UI.esc(b.code) +
      (b.name ? ' · ' + UI.esc(b.name) : '') + ' — ' + n + ' peças</option>';
  }).join('');
};

APONTAR._css = function () {
  return '<style>' +
    '.ap-top{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;margin:0 0 14px}' +
    '.ap-lbl{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#666;font-weight:600;text-transform:uppercase;letter-spacing:.03em}' +
    '.ap-lbl .erp-input{min-width:220px;font-size:15px;padding:9px 10px}' +
    '.ap-grow{flex:1;min-width:260px}.ap-grow .erp-input{width:100%}' +
    '.ap-chk{display:flex;gap:6px;align-items:center;font-size:14px;padding-bottom:10px}' +
    '.ap-prog{background:#fff;border:1px solid #e6e1d8;border-radius:12px;padding:14px 16px;margin:0 0 12px}' +
    '.ap-prog-txt{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 8px;font-size:15px}' +
    '.ap-prog-txt strong{font-size:26px}' +
    '.ap-bar{height:14px;border-radius:7px;background:#ece8e1;overflow:hidden}' +
    '.ap-bar > div{height:100%;background:#22a447;transition:width .3s}' +
    '.ap-msg{min-height:22px;margin:0 0 8px;font-size:15px;font-weight:600}' +
    '.ap-msg.ok{color:#178a3a}.ap-msg.err{color:#b42318}.ap-msg.warn{color:#a15c07}' +
    '.ap-ped{margin:16px 0 4px;font-size:15px;font-weight:700}' +
    '.ap-mod{background:#fff;border:1px solid #e6e1d8;border-radius:10px;margin:0 0 10px;overflow:hidden}' +
    '.ap-mod-h{display:flex;justify-content:space-between;gap:10px;padding:8px 12px;background:#f6f3ee;font-size:14px;font-weight:600}' +
    '.ap-mod-h .ap-mini{flex:0 0 120px;height:8px;border-radius:4px;background:#e2ddd4;overflow:hidden;align-self:center}' +
    '.ap-mod-h .ap-mini > div{height:100%;background:#22a447}' +
    '.ap-row{display:flex;align-items:center;gap:12px;padding:10px 12px;border-top:1px solid #f0ece6;cursor:pointer;user-select:none;font-size:15px}' +
    '.ap-row:hover{background:#faf8f4}' +
    '.ap-ck{flex:0 0 30px;height:30px;border-radius:50%;border:2px solid #c9c2b6;display:flex;align-items:center;justify-content:center;font-weight:800;color:#fff}' +
    '.ap-row.on .ap-ck{background:#22a447;border-color:#22a447}' +
    '.ap-row.on{background:#f1faf3}' +
    '.ap-ref{flex:1;min-width:0}.ap-ref b{font-weight:600}.ap-ref small{display:block;color:#888;font-size:12px}' +
    '.ap-quando{flex:0 0 auto;font-size:12px;color:#178a3a;text-align:right;white-space:nowrap}' +
    '.ap-row.flash{animation:apflash .9s}' +
    '@keyframes apflash{0%{background:#b8ecc6}100%{background:#f1faf3}}' +
    '.ap-row.hide{display:none}' +
    '.ap-msg.alarm{color:#fff;background:#b42318;padding:10px 12px;border-radius:8px;font-size:18px;animation:apalarm .35s 6 alternate}' +
    '@keyframes apalarm{0%{background:#b42318}100%{background:#f04438}}' +
    '.ap-confirm{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999}' +
    '.ap-confirm-box{background:#fff;border-radius:12px;padding:20px 22px;max-width:440px;width:92%;box-shadow:0 10px 40px rgba(0,0,0,.3)}' +
    '.ap-confirm-box p{margin:0 0 6px;font-size:16px;font-weight:600}.ap-confirm-box small{color:#777}' +
    '.ap-confirm-bt{display:flex;gap:10px;justify-content:flex-end;margin-top:16px}' +
    '.ap-confirm-bt button{font-size:15px;padding:9px 18px;border-radius:8px;border:1px solid #ccc;background:#fff;cursor:pointer}' +
    '.ap-confirm-bt .ap-ok{background:#b42318;border-color:#b42318;color:#fff}' +
    '</style>';
};

APONTAR.after = function (params, d) {
  const sel = document.getElementById('ap-lote');
  const busca = document.getElementById('ap-busca');
  sel.addEventListener('change', function () {
    if (sel.value) location.hash = '#/apontar-pecas/' + sel.value;
  });
  document.getElementById('ap-junta').addEventListener('change', function () {
    if (!d.batchId) return;
    APONTAR._juntaGrava(d.batchId, this.value);
    APONTAR.carrega(d.batchId);
  });
  document.getElementById('ap-pedido').addEventListener('change', APONTAR._filtra);
  document.getElementById('ap-esconde').addEventListener('change', APONTAR._filtra);
  busca.addEventListener('input', APONTAR._filtra);
  busca.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    const lido = String(busca.value || '').trim();
    if (!lido || !APONTAR._d) return;
    const fe = String(lido).toUpperCase().match(/^FE\W?(\d{3,})$/);
    if (fe) { busca.value = ''; APONTAR._filtra(); APONTAR._bipaFerragem(parseInt(fe[1], 10)); return; }
    const num = APONTAR._numCodigo(lido);
    if (num == null) return;   // texto de busca: Enter não faz nada, o filtro já está aplicado
    // leitor: limpa SEMPRE e o campo continua com o foco, pronto pro próximo bipe
    busca.value = '';
    APONTAR._filtra();
    const cod = 'PC-' + String(num).padStart(6, '0');
    const u = APONTAR._d.porCodigo[num];
    // OUTRO LOTE (18/11, Matt: "se apontar peça de outro lote quero que dê um
    // alarme"): sirene + faixa vermelha piscando; diz de qual lote é.
    if (!u) { APONTAR._outroLote(cod); return; }
    // peça do lote original que o complemento substitui (ver _marcaSubstituidas)
    if (u.fora && !APONTAR._d.scans[u.key]) {
      const outro = (APONTAR._d.lotes || []).filter(function (l) { return l.id !== APONTAR._d.lote.id; }).map(function (l) { return l.code; }).join(', ');
      if (u.fora === 'gaveta') {
        APONTAR._aviso('⛔ ' + cod + ' · ' + (u.p.reference || 'peça') + ' — GAVETA ERRADA do lote original. NÃO APONTA, separe a peça. A certa é do ' + outro + '.', 'alarm', true);
        return;
      }
      // ETIQUETA ANTIGA DE PEÇA QUE EXISTE (23/11, Matt: "eu bipei uma peça
      // física com essa etiqueta" / "o complemento não pode duplicar peças").
      // A tela casa original × complemento por peça IGUAL, não por etiqueta:
      // com peças gêmeas (mesma peça 2x no módulo, uma cortada no original e
      // outra que ficou pro complemento) ela escondia a gêmea errada. Se a
      // etiqueta foi bipada, a peça foi cortada: aponta e refaz a marcação —
      // a vaga do complemento passa pra uma gêmea ainda não apontada. Se não
      // sobrar gêmea, a peça está nos DOIS lotes: avisa (possível corte 2x).
      const d0 = APONTAR._d, k0 = u.key;
      APONTAR.aponta(k0, cod).then(function () {
        if (APONTAR._d !== d0 || !d0.scans[k0]) return;
        APONTAR._marcaSubstituidas(d0, d0.lote.id);
        APONTAR._desenha();
        APONTAR._mostra(k0);
        if (u.fora) APONTAR._aviso('⚠ ' + cod + ' · ' + (u.p.reference || 'peça') + ' apontada — ATENÇÃO: essa mesma peça também está no ' + outro + '. Confira se não foi cortada 2 vezes.', 'warn', true);
        else APONTAR._aviso('✓ ' + cod + ' · ' + (u.p.reference || 'peça') + ' apontada (etiqueta do lote original, peça já cortada).', 'ok', false);
      });
      return;
    }
    // REPETIDA (18/11, Matt: "se apontar 2x a mesma peça não faz nada, só dá
    // um som diferente mas mantém a peça apontada"). Desapontar só no mouse.
    if (APONTAR._d.scans[u.key]) { APONTAR._aviso('↺ ' + cod + ' já estava apontada (' + APONTAR._hora(APONTAR._d.scans[u.key].scanned_at) + ') — continua apontada.', 'warn', true); APONTAR._mostra(u.key); return; }
    APONTAR.aponta(u.key, cod);
    APONTAR._mostra(u.key);
  });
  document.getElementById('ap-lista').addEventListener('click', function (ev) {
    const row = ev.target.closest('.ap-row');
    if (!row || !APONTAR._d) return;
    const k = row.getAttribute('data-k');
    if (APONTAR._d.scans[k]) {
      const u = APONTAR._d.porKey[k];
      // DESAPONTAR SÓ COM MOUSE (18/11): janela própria no lugar do
      // confirm() — o Enter do leitor confirmava o confirm() sozinho.
      APONTAR._confirmaDesfazer(k, u);
      return;
    } else {
      APONTAR.aponta(k, null);
    }
    APONTAR._foco();
  });
  ['ap-pedido', 'ap-esconde'].forEach(function (id) { document.getElementById(id).addEventListener('change', APONTAR._foco); });
  // LEITOR SEM CLICAR EM NADA (18/11, Matt: "quero rodar só no leitor de
  // código de barras, então depois de lido deve ficar pronto pro próximo
  // bipe sem ter que clicar em nada"): qualquer tecla digitada fora de um
  // campo (o leitor "digita" o código + Enter) volta o foco pro campo do
  // bipe antes do caractere cair — nada se perde se alguém clicou na tela.
  if (!APONTAR._teclaLigada) {
    APONTAR._teclaLigada = true;
    document.addEventListener('keydown', function (ev) {
      if (!/^#\/apontar-pecas/.test(location.hash)) return;
      const b = document.getElementById('ap-busca');
      if (!b || document.activeElement === b) return;
      const t = document.activeElement;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'checkbox') return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key.length === 1) b.focus();
    }, true);
  }
  if (d.batchId) APONTAR.carrega(d.batchId); else setTimeout(function () { sel.focus(); }, 50);
};

/* select paginado (o PostgREST corta em 1000 linhas) */
APONTAR._todas = async function (mk) {
  const out = [];
  for (let de = 0; de < 50000; de += 1000) {
    const r = await mk().range(de, de + 999);
    if (r.error) throw r.error;
    out.push.apply(out, r.data || []);
    if (!r.data || r.data.length < 1000) break;
  }
  return out;
};

/* PEÇAS DO LOTE ORIGINAL QUE O COMPLEMENTO SUBSTITUI (20/11, Matt: "coloca um
   erro ao apontar as gavetas erradas cortadas do lote original. E não quero
   ver as peças que não foram cortadas do primeiro lote").
   Só com lote junto. Cada unidade do ORIGINAL recebe `u.fora`:
   - 'complemento': o complemento tem a MESMA peça (pedido + nº do módulo +
     nome + medidas + cor) — ela vai ser cortada lá, com a etiqueta nova. As
     unidades do complemento "cancelam" as do original uma a uma, começando
     pelas ainda não apontadas.
   - 'gaveta': peça de gaveta do original num módulo em que o complemento traz
     gaveta (a certa), sem peça igual — é a gaveta errada.
   Não apontada + `fora` = some da lista e da contagem; bipar dá erro e não
   grava. Já apontada continua na lista (dá pra desfazer no mouse). */
APONTAR._RE_GAVETA = /drawer|gaveta|caixote/i;
APONTAR._chavePeca = function (p) {
  const r = function (v) { return Math.round(Number(v) || 0); };
  const ref = String(p.reference || p.description || '').replace(/\s+(INVERTIDA|INCLINADA)\b/g, '').trim().toLowerCase();
  return [p.order_id || '', p.module_number || '', ref, r(p.comprimento_mm), r(p.largura_mm), Number(p.espessura_mm) || 0, p.color_name || ''].join('§');
};
// GAVETA ERRADA = só a peça de gaveta que o complemento REFEZ (23/11, Matt:
// "era só stretcher e fundo, as laterais não precisavam ser refeitas porque
// servem"). Antes bastava o complemento trazer QUALQUER peça de gaveta no
// módulo pra bloquear todas as do original — bloqueava a lateral boa. Agora
// casa por pedido + módulo + NOME da peça (medida diferente = a refeita).
APONTAR._chaveGaveta = function (p) {
  const ref = String(p.reference || p.description || '').replace(/\s+(INVERTIDA|INCLINADA)\b/g, '').trim().toLowerCase();
  return (p.order_id || '') + '§' + (p.module_number || '') + '§' + ref;
};
APONTAR._marcaSubstituidas = function (d, principalId) {
  const comp = {};
  // pode rodar de novo (depois de apontar uma etiqueta antiga): parte sempre
  // da lista completa e limpa a marcação anterior
  d.todas = d.todas || d.unidades.slice();
  d.todas.forEach(function (u) { delete u.fora; });
  d.unidades = d.todas.slice();
  const r = function (v) { return Math.round(Number(v) || 0); };
  const ehGaveta = function (u) { return APONTAR._RE_GAVETA.test(String(u.p.reference || '')); };
  const orig = d.unidades.filter(function (u) { return u.p._batchId === principalId && !u.p._hw; });
  const origTem = {};
  orig.forEach(function (u) { origTem[APONTAR._chavePeca(u.p)] = true; });
  // GAVETA REFEITA (23/11, 3ª rodada, módulo 003 do L0021/L0026: laterais
  // 381×193 e 381×194 no original, só a 193 no complemento — a 194 era
  // bloqueada só por ter o mesmo NOME). Peça de gaveta do complemento com
  // medida que NÃO existe no original = peça refeita (BACK 508 -> 520,
  // Stretcher 508 -> 520). Só ela torna "errada" a do original, e só a de
  // mesmo nome que divide com ela o comprimento OU a largura.
  const refeitas = {};
  const compTem = {};
  d.unidades.forEach(function (u) {
    if (u.p._batchId === principalId || u.p._hw) return;
    const k = APONTAR._chavePeca(u.p);
    comp[k] = (comp[k] || 0) + 1;
    compTem[k] = true;
    if (ehGaveta(u) && !origTem[k]) {
      const g = APONTAR._chaveGaveta(u.p);
      (refeitas[g] = refeitas[g] || []).push({ c: r(u.p.comprimento_mm), l: r(u.p.largura_mm) });
    }
  });
  // não apontadas primeiro: é delas que o complemento "toma o lugar"
  orig.slice().sort(function (a, b) { return (d.scans[a.key] ? 1 : 0) - (d.scans[b.key] ? 1 : 0); }).forEach(function (u) {
    const k = APONTAR._chavePeca(u.p);
    if (comp[k] > 0) { comp[k]--; u.fora = 'complemento'; return; }
    if (compTem[k] || !ehGaveta(u)) return;   // peça igual à do complemento nunca é gaveta errada
    const c = r(u.p.comprimento_mm), l = r(u.p.largura_mm);
    if ((refeitas[APONTAR._chaveGaveta(u.p)] || []).some(function (n) { return n.c === c || n.l === l; })) u.fora = 'gaveta';
  });
  d.ocultas = 0;
  d.unidades = d.unidades.filter(function (u) {
    if (u.fora && !d.scans[u.key]) { d.ocultas++; return false; }
    return true;
  });
};

APONTAR._planoPrincipal = function (lotes, batchId) {
  const lt = lotes.filter(function (l) { return l.id === batchId; })[0];
  return lt && lt._plans && lt._plans[0] ? lt._plans[0].id : null;
};

APONTAR.carrega = async function (batchId) {
  const lista = document.getElementById('ap-lista');
  lista.innerHTML = '<div class="erp-muted">Carregando peças do lote…</div>';
  try {
    const erp = LOTES.erp();
    const lote = await LOTES.batch(batchId);
    if (!lote) { lista.innerHTML = '<div class="erp-muted">Lote não encontrado.</div>'; return; }
    // lote principal + lote junto (complemento), se tiver
    const lotes = [lote];
    const extraId = APONTAR._juntaDe(batchId);
    if (extraId && extraId !== batchId) {
      const ex = await LOTES.batch(extraId);
      if (ex) lotes.push(ex); else APONTAR._juntaGrava(batchId, '');
    }
    let scans = [], codigos = [], todasPecas = [];
    const planos = [];
    const pedNome = {};
    for (const lt of lotes) {
      const sc = await APONTAR._todas(function () { return erp.from('piece_scans').select('*').eq('batch_id', lt.id); });
      scans = scans.concat(sc);
      const pl = (lt._plans || []).concat(lt._dupPlans || []).map(function (p) { return p.id; });   // + refilo dos duplados (385)
      planos.push.apply(planos, pl);
      for (const planoId of pl) {
        const c = await APONTAR._todas(function () { return erp.from('cut_plan_pieces').select('piece_code, batch_piece_id').eq('plan_id', planoId); });
        c.forEach(function (x) { x._plano = planoId; });
        codigos = codigos.concat(c);
      }
      (lt._orders || []).forEach(function (o) {
        const n = Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') + ' · ' : '';
        pedNome[o.id] = n + (o.po_name || o.client_name || 'Pedido');
      });
      (lt._pieces || []).forEach(function (p) {
        if (p.duplado_role === 'blank') return;   // flatbord do duplado (385): sem código, não se aponta
        p._batchId = lt.id; p._batchCode = lt.code; todasPecas.push(p);
      });
      // FERRAGENS E ITENS ESPECIAIS (15/12, migration 419): cada linha vira uma
      // "peça" do apontamento, com N unidades e o código FE-000123.
      try {
        const hw = await APONTAR._todas(function () { return erp.from('batch_hardware').select('*').eq('batch_id', lt.id).order('sort_order'); });
        const hs = await APONTAR._todas(function () { return erp.from('hardware_scans').select('*').eq('batch_id', lt.id); });
        hw.forEach(function (h) {
          todasPecas.push({ id: 'hw:' + h.id, _hw: h, order_id: h.order_id, reference: h.name, quantity: h.quantity,
            module_number: '', module_name: APONTAR.HW_GRUPO, sort_order: h.sort_order, _batchId: lt.id, _batchCode: lt.code });
        });
        hs.forEach(function (x) { x._hw = true; scans.push(x); });
      } catch (eH) { if (!/batch_hardware|hardware_scans|does not exist|schema cache/i.test(String((eH && eH.message) || eH))) console.warn('[apontar] ferragens', eH); }
    }
    const pecas = todasPecas.slice().sort(function (a, b) {
      const pa = pedNome[a.order_id] || a.po_name || '', pb = pedNome[b.order_id] || b.po_name || '';
      return pa.localeCompare(pb) || ((a._hw ? 1 : 0) - (b._hw ? 1 : 0)) || String(a.module_number || '').localeCompare(String(b.module_number || ''), undefined, { numeric: true }) ||
        (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0);
    });
    const d = { lote: lote, lotes: lotes, unidades: [], porKey: {}, porCodigo: {}, porFE: {}, scans: {}, pedNome: pedNome };
    pecas.forEach(function (p) {
      const q = Math.max(1, Number(p.quantity) || 1);
      for (let i = 1; i <= q; i++) {
        const u = { key: p.id + '|' + i, p: p, idx: i, q: q };
        if (p._hw) { u.code = LOTES.hardwareCode(p._hw.code_num); (d.porFE[Number(p._hw.code_num)] = d.porFE[Number(p._hw.code_num)] || []).push(u); }
        d.unidades.push(u); d.porKey[u.key] = u;
      }
    });
    // código da etiqueta → unidade (as N etiquetas da mesma linha, em ordem de código)
    // por plano: as N etiquetas da mesma linha viram as unidades 1..N (em ordem de código)
    const porPeca = {};
    codigos.forEach(function (c) { if (c.batch_piece_id) { const k = c._plano + '§' + c.batch_piece_id; (porPeca[k] = porPeca[k] || []).push(c.piece_code); } });
    Object.keys(porPeca).forEach(function (k) {
      const bp = k.split('§')[1];
      porPeca[k].sort().forEach(function (code, i) {
        const u = d.porKey[bp + '|' + (i + 1)];
        const n = APONTAR._numCodigo(code);
        if (u && n != null) { d.porCodigo[n] = u; if (!u.code || APONTAR._planoPrincipal(lotes, u.p._batchId) === k.split('§')[0]) u.code = code; }
      });
    });
    scans.forEach(function (s) { d.scans[(s._hw ? 'hw:' + s.hardware_id : s.batch_piece_id) + '|' + s.unit_idx] = s; });
    // peças deste lote que foram mandadas refazer (selo na linha + aceita a etiqueta nova)
    d.refeitas = {};
    try {
      const rw = await APONTAR._todas(function () { return erp.from('piece_rework').select('*').in('orig_batch_id', lotes.map(function (l) { return l.id; })).order('created_at'); });
      const ids = Array.from(new Set(rw.map(function (r) { return r.new_batch_id; }).filter(Boolean)));
      const nb = ids.length ? (await erp.from('batches').select('id, code').in('id', ids)).data || [] : [];
      rw.forEach(function (r) { const b = nb.find(function (x) { return x.id === r.new_batch_id; }); if (r.new_batch_id && !b) return; r._lote = b ? b.code : ''; d.refeitas[r.orig_batch_piece_id + '|' + (r.orig_unit_idx || 1)] = r; });
    } catch (eR) { console.warn('[apontar] refeitas', eR); }
    if (lotes.length > 1) APONTAR._marcaSubstituidas(d, lote.id);
    APONTAR._d = d;
    // filtro de pedido
    const ps = document.getElementById('ap-pedido');
    const ids = []; d.unidades.forEach(function (u) { if (u.p.order_id && ids.indexOf(u.p.order_id) === -1) ids.push(u.p.order_id); });
    ps.innerHTML = '<option value="">Todos (' + ids.length + ')</option>' + ids.map(function (id) { return '<option value="' + UI.esc(id) + '">' + UI.esc(pedNome[id] || id) + '</option>'; }).join('');
    APONTAR._desenha();
    setTimeout(function () { const b = document.getElementById('ap-busca'); if (b) b.focus(); }, 50);
  } catch (err) {
    console.error('[apontar]', err);
    const bruto = String((err && (err.message || err.details || err.hint)) || err) + (err && err.code ? ' [' + err.code + ']' : '');
    const msg = (err && /piece_scans/.test(bruto))
      ? 'O banco respondeu: ' + bruto + ' — se a migration 305 já rodou, rode no SQL Editor: notify pgrst, \'reload schema\'; e recarregue (F5).'
      : (LOTES.explainError ? LOTES.explainError(err) : bruto);
    lista.innerHTML = UI.errorBox ? UI.errorBox('Não consegui carregar o lote', UI.esc(msg)) : '<div class="erp-muted">' + UI.esc(msg) + '</div>';
  }
};

/* "PC-000123", "pc000123", "PC'000123" (teclado ABNT troca o hífen), "000123"
   → 123. Texto que não é código → null (vira busca). */
APONTAR._numCodigo = function (txt) {
  const t = String(txt || '').trim().toUpperCase();
  const m = t.match(/^(?:PC\W?)?(\d{3,})$/);
  return m ? parseInt(m[1], 10) : null;
};
APONTAR._foco = function () {
  setTimeout(function () { const b = document.getElementById('ap-busca'); if (b && !document.querySelector('.ap-confirm')) b.focus(); }, 0);
};

APONTAR._hora = function (iso) {
  if (!iso) return '';
  const t = new Date(iso);
  return t.toLocaleDateString('pt-BR') + ' ' + t.toLocaleTimeString('pt-BR');
};
APONTAR._med = function (p) {
  const r = function (v) { return Math.round(Number(v) || 0); };
  return r(p.comprimento_mm) + ' × ' + r(p.largura_mm) + ' × ' + (Number(p.espessura_mm) || 0);
};

APONTAR.HW_GRUPO = 'Ferragens e itens especiais';
APONTAR.HW_KIND = { vidro: 'VIDRO · compra por demanda', dovetail: 'GAVETA DOVETAIL · compra por demanda' };
APONTAR._rowHtml = function (u) {
  const s = APONTAR._d.scans[u.key];
  const p = u.p;
  if (p._hw) {
    const h = p._hw;
    return '<div class="ap-row ap-hw' + (s ? ' on' : '') + '" data-k="' + UI.esc(u.key) + '" data-o="' + UI.esc(p.order_id || '') + '" data-t="' +
      UI.esc(((h.name || '') + ' ' + APONTAR.HW_GRUPO + ' ' + (APONTAR._d.pedNome[p.order_id] || '') + ' ' + (u.code || '') + ' ferragem').toLowerCase()) + '">' +
      '<div class="ap-ck">' + (s ? '✓' : '') + '</div>' +
      '<div class="ap-ref"><b>' + UI.esc(h.name || 'Ferragem') + '</b>' + (u.q > 1 ? ' <span class="erp-muted">(' + u.idx + '/' + u.q + ')</span>' : '') +
        '<small>' + UI.esc([h.qty_text, u.code, APONTAR.HW_KIND[h.kind] || null].filter(Boolean).join(' · ')) + '</small></div>' +
      '<div class="ap-quando">' + (s ? '✓ ' + UI.esc(APONTAR._hora(s.scanned_at)) : '') + '</div>' +
    '</div>';
  }
  return '<div class="ap-row' + (s ? ' on' : '') + '" data-k="' + UI.esc(u.key) + '" data-o="' + UI.esc(p.order_id || '') + '" data-t="' +
    UI.esc(((p.reference || '') + ' ' + (p.module_name || '') + ' ' + (p.module_number || '') + ' ' + (APONTAR._d.pedNome[p.order_id] || '') + ' ' + (u.code || '')).toLowerCase()) + '">' +
    '<div class="ap-ck">' + (s ? '✓' : '') + '</div>' +
    '<div class="ap-ref"><b>' + UI.esc(p.reference || p.description || 'Peça') + '</b>' + (u.q > 1 ? ' <span class="erp-muted">(' + u.idx + '/' + u.q + ')</span>' : '') +
      '<small>' + UI.esc(APONTAR._med(p)) + ' mm · ' + UI.esc(p.color_name || '') + (u.code ? ' · ' + UI.esc(u.code) : '') + ((APONTAR._d.lotes || []).length > 1 && p._batchCode ? ' · ' + UI.esc(p._batchCode) : '') + '</small>' +
      (u.fora === 'gaveta' ? '<small style="color:#b42318;font-weight:700">GAVETA ERRADA (lote original)</small>' : u.fora ? '<small style="color:#a15c07;font-weight:700">Substituída pelo complemento</small>' : '') +
      ((APONTAR._d.refeitas || {})[u.key] ? '<small style="color:' + (s ? '#2e7d32' : '#b42318') + ';font-weight:700">' + (s ? 'Refeita' : APONTAR._d.refeitas[u.key].new_batch_id ? 'Refazendo' : 'Esperando pra refazer') +
        (APONTAR._d.refeitas[u.key]._lote ? ' no ' + UI.esc(APONTAR._d.refeitas[u.key]._lote) : '') + (s ? '' : ' · bipe a etiqueta nova') + '</small>' : '') + '</div>' +
    '<div class="ap-quando">' + (s ? '✓ ' + UI.esc(APONTAR._hora(s.scanned_at)) : '') + '</div>' +
  '</div>';
};

APONTAR._desenha = function () {
  const d = APONTAR._d;
  const lista = document.getElementById('ap-lista');
  if (!d.unidades.length) { lista.innerHTML = '<div class="erp-muted">Este lote não tem peças.</div>'; APONTAR._progresso(); return; }
  let html = '', pedAtual = null, modAtual = null;
  d.unidades.forEach(function (u) {
    const ped = u.p.order_id || '';
    const mod = ped + '§' + (u.p.module_number || '') + '§' + (u.p.module_name || '');
    if (ped !== pedAtual) {
      if (modAtual !== null) html += '</div>';
      modAtual = null;
      html += '<div class="ap-ped" data-ped="' + UI.esc(ped) + '">' + UI.esc(d.pedNome[ped] || u.p.po_name || u.p.client_name || 'Sem pedido') + '</div>';
      pedAtual = ped;
    }
    if (mod !== modAtual) {
      if (modAtual !== null) html += '</div>';
      html += '<div class="ap-mod" data-mod="' + UI.esc(mod) + '" data-o="' + UI.esc(ped) + '"><div class="ap-mod-h"><span>' +
        (u.p._hw ? '🔩 ' : '') + UI.esc((u.p.module_number ? u.p.module_number + ' · ' : '') + (u.p.module_name || 'Peças avulsas')) +
        (u.p._hw ? ' <button type="button" class="erp-btn-ghost erp-btn-sm ap-hw-print" data-o="' + UI.esc(ped) + '" style="margin-left:8px">Imprimir checklist</button>' : '') +
        '</span><span class="ap-mod-n"></span><span class="ap-mini"><div></div></span></div>';
      modAtual = mod;
    }
    html += APONTAR._rowHtml(u);
  });
  html += '</div>';
  lista.innerHTML = html;
  APONTAR._filtra();
  APONTAR._progresso();
};

APONTAR._progresso = function () {
  const d = APONTAR._d;
  const total = d.unidades.length;
  const feitas = d.unidades.filter(function (u) { return d.scans[u.key]; }).length;
  const pct = total ? Math.round(100 * feitas / total) : 0;
  const el = document.getElementById('ap-prog');
  el.style.display = '';
  el.innerHTML = '<div class="ap-prog-txt"><span><strong>' + feitas + '/' + total + '</strong> peças apontadas · ' + UI.esc((d.lotes || [d.lote]).map(function (l) { return l.code || ''; }).join(' + ')) + (d.ocultas ? ' <span class="erp-muted">(' + d.ocultas + ' do original escondidas: substituídas pelo complemento)</span>' : '') + '</span><span>' + pct + '%</span></div>' +
    '<div class="ap-bar"><div style="width:' + pct + '%"></div></div>';
  // contagem por módulo
  const porMod = {};
  d.unidades.forEach(function (u) {
    const mod = (u.p.order_id || '') + '§' + (u.p.module_number || '') + '§' + (u.p.module_name || '');
    const m = porMod[mod] = porMod[mod] || { t: 0, f: 0 };
    m.t++; if (d.scans[u.key]) m.f++;
  });
  document.querySelectorAll('#ap-lista .ap-mod').forEach(function (box) {
    const m = porMod[box.getAttribute('data-mod')];
    if (!m) return;
    box.querySelector('.ap-mod-n').textContent = m.f + '/' + m.t;
    box.querySelector('.ap-mini > div').style.width = Math.round(100 * m.f / m.t) + '%';
  });
};

APONTAR._filtra = function () {
  if (!APONTAR._d) return;
  const q = String((document.getElementById('ap-busca') || {}).value || '').trim().toLowerCase();
  const ped = (document.getElementById('ap-pedido') || {}).value || '';
  const esconde = !!(document.getElementById('ap-esconde') || {}).checked;
  document.querySelectorAll('#ap-lista .ap-row').forEach(function (r) {
    const k = r.getAttribute('data-k');
    const ok = (!ped || r.getAttribute('data-o') === ped) && (!q || r.getAttribute('data-t').indexOf(q) !== -1) && !(esconde && APONTAR._d.scans[k]);
    r.classList.toggle('hide', !ok);
  });
  document.querySelectorAll('#ap-lista .ap-mod').forEach(function (m) {
    m.style.display = m.querySelector('.ap-row:not(.hide)') ? '' : 'none';
  });
  document.querySelectorAll('#ap-lista .ap-ped').forEach(function (h) {
    const id = h.getAttribute('data-ped');
    let vis = false;
    document.querySelectorAll('#ap-lista .ap-mod').forEach(function (m) { if (m.getAttribute('data-o') === id && m.style.display !== 'none') vis = true; });
    h.style.display = vis ? '' : 'none';
  });
};

APONTAR._atualizaLinha = function (k, flash) {
  const u = APONTAR._d.porKey[k];
  let row = null;
  document.querySelectorAll('#ap-lista .ap-row').forEach(function (r) { if (r.getAttribute('data-k') === k) row = r; });
  if (!row || !u) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = APONTAR._rowHtml(u);
  const novo = tmp.firstChild;
  row.replaceWith(novo);
  if (flash) novo.classList.add('flash');
  APONTAR._progresso();
  APONTAR._filtra();
};
APONTAR._mostra = function (k) {
  document.querySelectorAll('#ap-lista .ap-row').forEach(function (r) {
    if (r.getAttribute('data-k') === k) { r.scrollIntoView({ block: 'center', behavior: 'smooth' }); r.classList.remove('flash'); void r.offsetWidth; r.classList.add('flash'); }
  });
};
APONTAR._aviso = function (txt, tipo, som) {
  const el = document.getElementById('ap-msg');
  if (el) { el.className = 'ap-msg ' + (tipo || ''); el.textContent = txt; }
  if (som) APONTAR._som(tipo);
};
// SONS (18/11, Matt): cada situação com um som que dá pra reconhecer sem
// olhar a tela, todos no volume máximo (onda quadrada, corta barulho de
// máquina).
//   ok     1 bip agudo curto
//   warn   2 bips médios (peça repetida — continua apontada)
//   err    1 bip grave longo (não gravou)
//   alarm  sirene grave/agudo ~1,6 s (peça de OUTRO lote)
APONTAR._tom = function (hz, ini, dur) {
  const ac = APONTAR._ac;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = 'square'; o.frequency.value = hz;
  const t = ac.currentTime + ini;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(1, t + 0.005);
  g.gain.setValueAtTime(1, t + dur - 0.02);
  g.gain.linearRampToValueAtTime(0, t + dur); // sem estalo
  o.connect(g); g.connect(ac.destination);
  o.start(t); o.stop(t + dur);
};
APONTAR._som = function (tipo) {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    APONTAR._ac = APONTAR._ac || new C();
    if (APONTAR._ac.state === 'suspended' && APONTAR._ac.resume) APONTAR._ac.resume();
    const tom = APONTAR._tom;
    if (tipo === 'ok') tom(1000, 0, 0.25);
    else if (tipo === 'warn') { tom(620, 0, 0.12); tom(620, 0.2, 0.12); }
    else if (tipo === 'alarm') { for (let i = 0; i < 8; i++) tom(i % 2 ? 1400 : 700, i * 0.2, 0.2); }
    else tom(220, 0, 0.5);
  } catch (e) { /* sem som */ }
};
APONTAR._bip = function (hz) { APONTAR._som(hz >= 440 ? 'ok' : 'err'); }; // compatibilidade

/* etiqueta NOVA lida com o lote ANTIGO aberto: é a peça refeita dele, vale. */
APONTAR._refeitaDaqui = async function (cod) {
  const d = APONTAR._d, erp = LOTES.erp(), n = APONTAR._numCodigo(cod);
  if (!d || n == null || !d.refeitas || !Object.keys(d.refeitas).length) return false;
  const c = await erp.from('cut_plan_pieces').select('plan_id, batch_piece_id').eq('piece_code', cod).limit(1).maybeSingle();
  if (!c.data || !c.data.batch_piece_id) return false;
  const k = Object.keys(d.refeitas).find(function (x) { return d.refeitas[x].new_batch_piece_id === c.data.batch_piece_id; });
  if (!k || !d.porKey[k]) return false;
  const rw = d.refeitas[k], us = (typeof DATA !== 'undefined' && DATA.user) || null;
  const s = await erp.from('piece_scans').insert({ batch_id: rw.new_batch_id, batch_piece_id: rw.new_batch_piece_id, unit_idx: 1, order_id: null, piece_code: cod, scanned_by_name: us ? us.email : null });
  if (s.error && s.error.code !== '23505') throw s.error;
  if (d.scans[k]) APONTAR._aviso('↺ ' + cod + ' é a peça refeita e já estava apontada.', 'warn', true); else await APONTAR.aponta(k, cod);
  APONTAR._mostra(k);
  return true;
};
APONTAR._outroLote = async function (cod) {
  try { if (await APONTAR._refeitaDaqui(cod)) return; } catch (e) { console.warn('[apontar] refeita', e); }
  APONTAR._aviso('⛔ ' + cod + ' NÃO É DESTE LOTE — separe a peça.' + (APONTAR._d && APONTAR._d.lotes && APONTAR._d.lotes.length > 1 ? '' : ' (É do complemento? Escolha em "Juntar com lote".)'), 'alarm', true);
  try { // de qual lote é (só pra informar; se falhar, fica o aviso acima)
    const erp = LOTES.erp();
    const { data: pc } = await erp.from('cut_plan_pieces').select('plan_id').eq('piece_code', cod).limit(1).maybeSingle();
    if (!pc || !pc.plan_id) return;
    const { data: pl } = await erp.from('cut_plans').select('batch_id').eq('id', pc.plan_id).maybeSingle();
    if (!pl || !pl.batch_id) return;
    const { data: b } = await erp.from('batches').select('code').eq('id', pl.batch_id).maybeSingle();
    const el = document.getElementById('ap-msg');
    if (b && b.code && el && el.textContent.indexOf(cod) !== -1) el.textContent = '⛔ ' + cod + ' NÃO É DESTE LOTE — é do ' + b.code + '. Separe a peça.';
  } catch (e) { /* ok */ }
};

// Janela de desfazer: só fecha/confirma com CLIQUE. Enquanto aberta, engole
// as teclas (o leitor manda código + Enter) e avisa com o som de erro — o
// bipe feito com ela aberta não conta; Esc cancela.
APONTAR._confirmaDesfazer = function (k, u) {
  if (document.querySelector('.ap-confirm')) return;
  const div = document.createElement('div');
  div.className = 'ap-confirm';
  div.innerHTML = '<div class="ap-confirm-box"><p>Desfazer o apontamento de "' + UI.esc(u.p.reference || 'peça') + '"?</p>'
    + '<small>' + UI.esc((u.code ? u.code + ' · ' : '') + 'apontada ' + APONTAR._hora(APONTAR._d.scans[k].scanned_at)) + '</small>'
    + '<div class="ap-confirm-bt"><button type="button" class="ap-cancel">Cancelar</button><button type="button" class="ap-ok">OK, desfazer</button></div></div>';
  let fechou = false;
  const tecla = function (ev) {
    ev.preventDefault(); ev.stopPropagation();
    if (ev.key === 'Escape') { fecha(); return; }
    if (ev.key === 'Enter') APONTAR._aviso('Feche a janela de desfazer antes de bipar (bipe não contou).', 'err', true);
  };
  const fecha = function () {
    if (fechou) return; fechou = true;
    document.removeEventListener('keydown', tecla, true);
    div.remove();
    APONTAR._foco();
  };
  // só clique de verdade (mouse/toque) — ev.detail 0 = "clique" gerado por teclado
  div.addEventListener('click', function (ev) {
    if (ev.detail === 0) return;
    if (ev.target.closest('.ap-ok')) { fecha(); APONTAR.desfaz(k); }
    else if (ev.target.closest('.ap-cancel') || ev.target === div) fecha();
  });
  document.addEventListener('keydown', tecla, true);
  document.body.appendChild(div);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
};

APONTAR.aponta = async function (k, codigo) {
  const d = APONTAR._d;
  const u = d.porKey[k];
  if (!u || d.scans[k]) return;
  const agora = new Date().toISOString();
  // otimista: marca na hora, desfaz se o banco recusar
  d.scans[k] = { batch_piece_id: u.p.id, unit_idx: u.idx, scanned_at: agora, _pend: true };
  APONTAR._atualizaLinha(k, true);
  APONTAR._aviso('✓ ' + (codigo ? codigo + ' · ' : '') + (u.p.reference || 'Peça') + (u.p.module_name ? ' — ' + u.p.module_name : '') + ' · ' + APONTAR._hora(agora), 'ok', true);
  const user = (typeof DATA !== 'undefined' && DATA.user) || null;
  const { data, error } = u.p._hw
    ? await LOTES.erp().from('hardware_scans').insert({
      hardware_id: u.p._hw.id, batch_id: u.p._batchId || d.lote.id, unit_idx: u.idx, order_id: u.p.order_id || null,
      scanned_at: agora, scanned_by_name: user ? (user.email || null) : null
    }).select().maybeSingle()
    : await LOTES.erp().from('piece_scans').insert({
      batch_id: u.p._batchId || d.lote.id, batch_piece_id: u.p.id, unit_idx: u.idx, order_id: u.p.order_id || null,
      piece_code: codigo || u.code || null, scanned_at: agora, scanned_by_name: user ? (user.email || null) : null
    }).select().maybeSingle();
  if (error) {
    delete d.scans[k];
    APONTAR._atualizaLinha(k, false);
    if (error.code === '23505') { APONTAR._aviso('⚠ Essa peça já tinha sido apontada por outra pessoa — recarregando.', 'warn', true); APONTAR.carrega(d.lote.id); return; }
    APONTAR._aviso('Não gravou: ' + (error.message || error), 'err', true);
    return;
  }
  d.scans[k] = data;
  APONTAR._atualizaLinha(k, false);
  if (!u.p._hw && LOTES.ehRefazer((d.lotes || [d.lote]).find(function (l) { return l.id === (u.p._batchId || d.lote.id); }))) {   // peça refeita: fecha também a do lote antigo
    try {
      const o = await LOTES.apontaOriginal(u.p.id, u.idx, codigo || u.code, user ? user.email : null);
      if (o) APONTAR._aviso('✓ ' + (codigo || u.code || '') + ' apontada. A peça estragada ' + (o.orig_piece_code || '') + ' também fechou no lote antigo.', 'ok', false);
    } catch (e) { console.error('[apontar] original', e); APONTAR._aviso('A peça nova foi apontada, mas a do lote antigo não: ' + (e.message || e) + '. Aponte ela no lote antigo.', 'err', true); }
  }
};

APONTAR.desfaz = async function (k) {
  const d = APONTAR._d;
  const s = d.scans[k];
  if (!s || !s.id) return;
  const { error } = await LOTES.erp().from(d.porKey[k] && d.porKey[k].p._hw ? 'hardware_scans' : 'piece_scans').delete().eq('id', s.id);
  if (error) { APONTAR._aviso('Não desfez: ' + (error.message || error), 'err', true); return; }
  if (!(d.porKey[k] && d.porKey[k].p._hw)) try { await LOTES.desapontaOriginal(s); } catch (e) { console.warn('[apontar] original', e); }
  delete d.scans[k];
  APONTAR._atualizaLinha(k, false);
  APONTAR._aviso('Apontamento desfeito.', 'warn', false);
  APONTAR._foco();
};


/* FERRAGEM PELO LEITOR (15/12): FE-000123 é o código da LINHA (ex.: 8
   dobradiças) — cada bipe aponta a próxima unidade ainda não apontada. */
APONTAR._bipaFerragem = function (num) {
  const d = APONTAR._d;
  const cod = LOTES.hardwareCode(num);
  const us = (d.porFE || {})[num];
  if (!us || !us.length) { APONTAR._aviso('⛔ ' + cod + ' NÃO É DESTE LOTE — separe o item.', 'alarm', true); return; }
  const prox = us.filter(function (u) { return !d.scans[u.key]; })[0];
  if (!prox) { APONTAR._aviso('↺ ' + cod + ' · ' + (us[0].p._hw.name || '') + ' — já está completo (' + us.length + '/' + us.length + ').', 'warn', true); APONTAR._mostra(us[0].key); return; }
  APONTAR.aponta(prox.key, cod);
  APONTAR._mostra(prox.key);
};

/* CHECKLIST IMPRESSO das ferragens de um pedido: uma linha por item com o
   código de barras (FE-…) pra bipar na embalagem. Sem a marca da fábrica. */
APONTAR._imprimeChecklist = function (orderId) {
  const d = APONTAR._d; if (!d) return;
  const linhas = [], vistos = {};
  d.unidades.forEach(function (u) {
    if (!u.p._hw || (orderId && u.p.order_id !== orderId) || vistos[u.p._hw.id]) return;
    vistos[u.p._hw.id] = true; linhas.push(u);
  });
  if (!linhas.length) return;
  const svg = function (txt) { try { return BARCODE.svg(txt, { height: 38 }); } catch (e) { return ''; } };
  const corpo = linhas.map(function (u) {
    const h = u.p._hw;
    return '<tr><td style="width:28px;font-size:20px">☐</td><td><b>' + UI.esc(h.name) + '</b><br><small>' + UI.esc([h.qty_text, APONTAR.HW_KIND[h.kind]].filter(Boolean).join(' · ')) + '</small></td>' +
      '<td style="text-align:center;font-size:18px;font-weight:700">' + u.q + '</td><td style="text-align:center">' + svg(u.code) + '<div style="font:11px monospace">' + UI.esc(u.code) + '</div></td></tr>';
  }).join('');
  const w = window.open('', '_blank');
  if (!w) { alert('Libere as janelas pop-up pra imprimir o checklist.'); return; }
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Checklist de ferragens</title><style>body{font:13px system-ui,sans-serif;margin:18px}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #ccc;padding:6px;vertical-align:middle}th{text-align:left;font-size:11px;text-transform:uppercase;color:#666}svg{max-width:240px;height:38px}</style></head><body>' +
    '<h2 style="margin:0 0 4px">Ferragens e itens especiais</h2><div style="margin:0 0 12px;color:#555">' + UI.esc((d.pedNome[orderId] || '') + ' · ' + ((d.lotes || [d.lote]).map(function (l) { return l.code; }).join(' + '))) + '</div>' +
    '<table><thead><tr><th></th><th>Item</th><th style="text-align:center">Qtd</th><th style="text-align:center">Código</th></tr></thead><tbody>' + corpo + '</tbody></table>' +
    '<script>setTimeout(function(){window.print()},300)<\/script></body></html>');
  w.document.close();
};
document.addEventListener('click', function (ev) {
  const b = ev.target.closest && ev.target.closest('.ap-hw-print');
  if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  APONTAR._imprimeChecklist(b.getAttribute('data-o'));
}, true);
