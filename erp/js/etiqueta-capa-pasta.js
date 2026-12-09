/* Legno ERP — CAPA DA PASTA DO PLANO TÉCNICO (½ Letter, 1 por pedido)
 *
 * Pedido do Matt (08/12): "vou enviar uma pasta com o plano técnico de cada
 * pedido. pra colocar como capa dessa pasta quero uma etiqueta de meia página
 * letter, igual as etiquetas dos módulos... com nome do cliente, nome do
 * projeto, data de fabricação, lote, desenho do projeto, informações
 * importantes e o principal detalhamento técnico escrito (inglês sempre)...
 * imprimir junto com as do módulo (1 por pedido) ou no lote, aí imprimo todo
 * o lote de uma vez".
 *
 * Mesmo tamanho/folha da etiqueta de módulo (etiqueta-modulo.js): 2 meias
 * folhas por Letter. Ao gerar as etiquetas de módulo do lote, a CAPA de cada
 * pedido vem antes do 1º módulo dele. Na janela dá pra escolher "Tudo",
 * "Só capas" ou "Só módulos" antes de imprimir.
 *
 * De onde vem cada coisa (tudo do PEDIDO congelado):
 *   projeto         user_projects.name do projeto de origem (source_project_id);
 *                   senão orders.room_name; senão po_name
 *   desenho         project_photoreal_photos do projeto de origem: ★ capa →
 *                   render normal → print → render com IA; sem nenhuma =
 *                   miniatura do projeto (user_projects.thumbnail_data_url);
 *                   sem ela = mosaico das miniaturas dos módulos
 *   fabricação      data do lote (erp.batches.created_at)
 *   prazo           liberação da produção + 15 dias corridos
 *   especificação   breakdown dos order_items (cores por papel, dobradiça,
 *                   corrediça, gaveta, itens comprados, LED, vidro…)
 * Texto impresso SEMPRE em inglês. Só leitura, nada é gravado.
 */
(function () {
  if (typeof ETIQUETA_MODULO === 'undefined') return;
  const E = ETIQUETA_MODULO;
  const PRAZO_DIAS = 15;

  Object.assign(E.EN, {
    'painel shaker': 'Shaker panel', 'vidro': 'Glass', 'rod': 'Closet rod', 'cabide': 'Closet rod',
    'perfil': 'Profile', 'puxador': 'Handle', 'pedra': 'Stone'
  });

  // nomes de itens cadastrados em português (só exibição) — mesma lista da Proposta
  const TR = [
    [/^Cabide \(metro\)$/i, 'Closet rod (per meter)'],
    [/^Kit suporte cabide/i, 'Closet rod support kit'],
    [/^Suporte de prateleira de vidro|^Suporte.*vidro/i, 'Glass shelf clip'],
    [/^Suporte de prateleira VB/i, 'Shelf support pin (VB)'],
    [/^Suporte em L/i, 'L bracket for oval closet rod'],
    [/^Pino minifix/i, 'Minifix bolt'], [/^Tambor minifix/i, 'Minifix cam'],
    [/^Cavilha/i, 'Wood dowel'],
    [/^Dobradiça 165°/i, '165° soft-close hinge'], [/^Dobradiça 135°/i, '135° soft-close hinge'],
    [/^Dobradiça/i, 'Hinge'], [/^Pé plástico|^Pés plásticos/i, 'Plastic leg'],
    [/^Barra de LED/i, 'LED bar 2 m (profile + diffuser)']
  ];
  const tr = function (n) {
    let s = String(n || '').replace(/\balça\b/gi, 'bar pull').replace(/\bpreto\b/gi, 'black').replace(/\bdourado\b/gi, 'gold');
    for (let i = 0; i < TR.length; i++) if (TR[i][0].test(s)) return TR[i][1];
    return s;
  };
  const dataUS = function (d) {
    if (!d) return '—';
    const x = new Date(d); if (isNaN(x)) return '—';
    return String(x.getMonth() + 1).padStart(2, '0') + '/' + String(x.getDate()).padStart(2, '0') + '/' + x.getFullYear();
  };

  E.CSS += `
  .cv { grid-template-rows:auto 1fr auto; }
  .cv .head { grid-template-columns:1.25in 1fr auto; }
  .cv .num small { letter-spacing:1.5px; }
  .cv .num b { font-size:30px; padding:4px 0 3px; }
  .cv h1 { font-size:26px; }
  .cv .tag { display:inline-block; font-size:9px; letter-spacing:2px; text-transform:uppercase; background:var(--accent-soft); border:1px solid var(--line); border-radius:999px; padding:1px 8px; margin-bottom:3px; color:var(--muted); }
  .cv .meta .lote { font-size:22px; font-weight:900; color:var(--ink); line-height:1; display:block; }
  .cv .cvb { display:grid; grid-template-columns:3.05in 1fr; gap:0.16in; min-height:0; }
  .cv .cvl { display:grid; grid-template-rows:1.8in auto 1fr; gap:0.07in; min-height:0; }
  .cv .pic { border:1px solid var(--line); border-radius:10px; overflow:hidden; background:#fff; display:flex; align-items:center; justify-content:center; position:relative; }
  .cv .pic img { width:100%; height:100%; object-fit:contain; display:block; }
  .cv .pic .mos { display:grid; width:100%; height:100%; gap:2px; padding:4px; }
  .cv .pic .mos img { object-fit:contain; }
  .cv .pic .cap { position:absolute; left:6px; bottom:4px; font-size:8px; letter-spacing:1px; color:var(--muted); background:rgba(255,255,255,.85); padding:0 4px; border-radius:4px; text-transform:uppercase; }
  .cv .dates { display:grid; grid-template-columns:repeat(3,1fr); gap:0.05in; }
  .cv .dates div { border:1.5px solid var(--ink); border-radius:8px; padding:3px 5px; text-align:center; }
  .cv .dates .k { font-size:8px; letter-spacing:1.5px; color:var(--muted); text-transform:uppercase; display:block; }
  .cv .dates b { font-size:14px; }
  .cv .imp { border:1px solid var(--line); border-radius:10px; background:var(--accent-soft); padding:5px 8px; font-size:9.5px; line-height:1.35; overflow:hidden; }
  .cv .imp .k, .cv .spec .k { font-size:8.5px; letter-spacing:1.5px; color:var(--muted); text-transform:uppercase; }
  .cv .imp b { color:var(--ink); }
  .cv .spec { display:flex; flex-direction:column; gap:0.06in; min-height:0; overflow:hidden; }
  .cv .spec h2 { margin:0; font-size:12px; letter-spacing:2.5px; text-transform:uppercase; border-bottom:1.5px solid var(--ink); padding-bottom:2px; display:flex; justify-content:space-between; align-items:baseline; }
  .cv .spec h2 small { font-size:9px; letter-spacing:1px; color:var(--muted); font-weight:600; }
  .cv .cvc { display:grid; grid-template-columns:1fr 1fr; gap:0.05in; }
  .cv .cvc > div { display:grid; grid-template-columns:0.5in 1fr; border:1px solid var(--line); border-radius:8px; overflow:hidden; min-height:0.44in; }
  .cv .cvc .sw { background-size:cover; background-position:center; }
  .cv .cvc .t { padding:3px 6px; display:flex; flex-direction:column; justify-content:center; line-height:1.15; }
  .cv .cvc .t b { font-size:12px; }
  .cv .cvc .t span { font-size:8.5px; color:var(--muted); }
  .cv .rows { display:grid; grid-template-columns:1.05in 1fr; font-size:10px; line-height:1.3; }
  .cv .rows > div { padding:2px 0; border-bottom:1px dotted #e3ded4; }
  .cv .rows > div:nth-child(odd) { font-size:8.5px; letter-spacing:1.2px; text-transform:uppercase; color:var(--muted); padding-top:3px; }
  .cv .flags { display:flex; flex-wrap:wrap; gap:4px; }
  .cv .flags span { font-size:9px; font-weight:800; letter-spacing:.5px; border:1.5px solid #b4561f; color:#b4561f; border-radius:6px; padding:1px 6px; text-transform:uppercase; }
  .cv .foot .qr { width:0.62in; height:0.62in; display:inline-block; vertical-align:middle; margin-left:8px; }
  .cv .foot .qr svg { width:100%; height:100%; }
  .cv .inside { font-size:11px; color:var(--ink); font-weight:700; }
  `;

  /* -------------------------------------------------- dados extras */
  E.capaExtras = async function (dados) {
    const sb = DATA.sb();
    const pedidos = dados.pedidos || [];
    dados.capa = { projetos: {}, fotos: {}, lojas: {} };
    const pids = Array.from(new Set(pedidos.map(function (o) { return o.source_project_id; }).filter(Boolean)));
    const aids = Array.from(new Set(pedidos.map(function (o) { return o.account_id; }).filter(Boolean)));
    const tarefas = [];
    if (pids.length) {
      tarefas.push(sb.from('user_projects').select('id, name, thumbnail_data_url').in('id', pids).then(function (r) {
        (r.data || []).forEach(function (p) { dados.capa.projetos[p.id] = p; });
      }, function () {}));
      tarefas.push((async function () {
        let r = await sb.from('project_photoreal_photos').select('project_id, image_url, is_cover, camera_state, created_at').in('project_id', pids).order('created_at', { ascending: false });
        if (r.error) r = await sb.from('project_photoreal_photos').select('project_id, image_url, created_at').in('project_id', pids).order('created_at', { ascending: false });
        const por = {};
        (r.data || []).forEach(function (f) { (por[f.project_id] = por[f.project_id] || []).push(f); });
        Object.keys(por).forEach(function (pid) {
          const l = por[pid], cs = function (f) { return f.camera_state || {}; };
          const ia = function (f) { return !!(cs(f).decorated || cs(f).ai_render); };
          const f = l.find(function (x) { return x.is_cover; }) ||
            l.find(function (x) { return !ia(x) && !cs(x).print; }) ||
            l.find(function (x) { return cs(x).print; }) || l[0];
          if (f) dados.capa.fotos[pid] = { url: f.image_url, tipo: f.is_cover ? 'cover' : ia(f) ? 'ai' : cs(f).print ? 'print' : 'render' };
        });
      })().catch(function () {}));
    }
    if (aids.length) {
      tarefas.push(sb.from('accounts').select('id, trade_name, legal_name').in('id', aids).then(function (r) {
        (r.data || []).forEach(function (a) { dados.capa.lojas[a.id] = a.trade_name || a.legal_name || ''; });
      }, function () {}));
    }
    await Promise.all(tarefas);
  };

  /* -------------------------------------------------- especificação */
  function especificacao(itensDoPedido) {
    const sp = { cores: [], dob: {}, corr: {}, gav: {}, comp: {}, ledM: 0, vidro: false, lift: false, duplado: false, countertop: false, pecas: 0, gavetas: 0, gavStd: 0, peso: 0 };
    const add = function (m, k, n) { if (!k || !(Number(n) > 0)) return; m[k] = (m[k] || 0) + Number(n); };
    const visto = {};
    itensDoPedido.forEach(function (x) {
      sp.peso += x.pesoKg || 0;
      x.cores.forEach(function (c) {
        const rod = /^rod$|cabide|varão|varao|hanging/i.test(c.papel || '');
        const papel = E.en(c.papel) || '—';
        const nome = rod ? 'Matte black' : c.cor;
        const k = papel + '|' + nome;
        if (visto[k]) return; visto[k] = 1;
        if (/vidro|glass/i.test(c.papel + ' ' + c.cor)) sp.vidro = true;
        sp.cores.push(rod ? { papel: papel, cor: nome, hex: '#1f1f1f', tex: null, sub: 'Purchased' } : { papel: papel, cor: c.cor, hex: c.hex, tex: c.textura, sub: ((c.substrato || '').toUpperCase() + ' ' + c.espessura + ' mm' + (c.veio ? ' · grain' : '')).trim() });
      });
      const q0 = Number(x.item.quantity) || 1;
      const anda = function (rows, mult) {
        (rows || []).forEach(function (r) {
          if (!r) return;
          const q = (Number(r.quantity) || 1) * mult;
          const comprado = (r.origin || 'fabricacao') === 'comprado';
          if (!r.is_module && !comprado) sp.pecas += q;
          if (r.duplado) sp.duplado = true;
          if (r.countertop) sp.countertop = true;
          if (Number(r.led_m) > 0 && !r.is_module) sp.ledM += Number(r.led_m) * mult;
          if (r.hinge_model_name && Number(r.hinge_count) > 0) add(sp.dob, r.hinge_model_name, Number(r.hinge_count) * q);
          else if (Number(r.hinge_count) > 0) add(sp.dob, 'Soft-close hinge', Number(r.hinge_count) * q);
          if (r.slide_model_name || Number(r.slide_cost) > 0) {
            const pares = Number(r.slides_per_unit) > 0 ? Number(r.slides_per_unit) * q / 2 : q;
            add(sp.corr, r.slide_model_name || 'Drawer slide', pares);
            sp.gavetas += q;
            if (!r.drawer_model) sp.gavStd += q;
          }
          if (r.drawer_model) add(sp.gav, r.drawer_model, q);
          if (r.purchased_item_name) add(sp.comp, tr(r.purchased_item_name), Number(r.purchased_item_qty) > 0 ? Number(r.purchased_item_qty) * mult : q);
          (r.lift_kit || []).forEach(function (k) { if (k) { sp.lift = true; add(sp.comp, tr(k.purchased_item_name || k.code), (Number(k.qty) || 1) * mult); } });
          if (r.support_purchased_item_name && Number(r.support_purchased_item_qty) > 0) add(sp.comp, tr(r.support_purchased_item_name), Number(r.support_purchased_item_qty) * mult);
          if (r.is_module) anda(r.child_breakdown, q);
        });
      };
      anda(Array.isArray(x.item.breakdown) ? x.item.breakdown : [], q0);
    });
    const ordem = function (p) { p = String(p).toLowerCase(); return /box|caixa/.test(p) ? 0 : /door|front|porta/.test(p) ? 1 : /panel|painel/.test(p) ? 2 : 3; };
    sp.cores.sort(function (a, b) { return ordem(a.papel) - ordem(b.papel); });
    return sp;
  }
  const lista = function (m, sufixo) {
    const ks = Object.keys(m);
    if (!ks.length) return '—';
    return ks.sort(function (a, b) { return m[b] - m[a]; }).map(function (k) {
      const n = Math.round(m[k] * 10) / 10;
      return '<b>' + n + '×</b> ' + UI.esc(k) + (sufixo || '');
    }).join(' · ');
  };

  /* -------------------------------------------------- capa (½ Letter) */
  E.capa = function (ped, dados, idx) {
    const esc = UI.esc, lote = dados.lote || {}, extra = dados.capa || { projetos: {}, fotos: {}, lojas: {} };
    const itens = (dados.todos || []).filter(function (x) { return x.item.order_id === ped.id; });
    const mods = (dados.itens || []).filter(function (x) { return x.item.order_id === ped.id; });
    const sp = especificacao(itens);
    const proj = extra.projetos[ped.source_project_id] || null;
    const nomeProj = (proj && proj.name) || ped.room_name || ped.po_name || 'Project';
    const loja = extra.lojas[ped.account_id] || '';
    const numero = ped.factory_number != null ? String(ped.factory_number).padStart(5, '0') : String(ped.po_name || '—');
    const cliente = ped.client_name || (DATA.clientLabel ? DATA.clientLabel(ped) : '') || '—';

    // desenho do projeto
    const foto = extra.fotos[ped.source_project_id];
    let pic;
    if (foto && foto.url) pic = '<img src="' + esc(foto.url) + '" alt=""><span class="cap">' + (foto.tipo === 'ai' ? 'AI render — illustrative' : foto.tipo === 'print' ? 'Project view' : 'Project render') + '</span>';
    else if (proj && proj.thumbnail_data_url) pic = '<img src="' + proj.thumbnail_data_url + '" alt=""><span class="cap">Project view</span>';
    else {
      const th = itens.map(function (x) { return x.item.thumbnail_data_url; }).filter(Boolean).slice(0, 9);
      const n = Math.max(1, Math.ceil(Math.sqrt(th.length)));
      pic = th.length ? '<div class="mos" style="grid-template-columns:repeat(' + n + ',1fr)">' + th.map(function (u) { return '<img src="' + u + '" alt="">'; }).join('') + '</div><span class="cap">Modules</span>'
        : '<span class="erp-muted" style="font-size:10px;color:#9a9388">no project image</span>';
    }

    // datas
    const lib = ped.finance_released_at || ped.pay_half_at || null;
    let prazo = null;
    if (lib) { prazo = new Date(lib); prazo.setDate(prazo.getDate() + PRAZO_DIAS); }
    const dates = '<div class="dates">' +
      '<div><span class="k">Fabrication</span><b>' + dataUS(lote.created_at) + '</b></div>' +
      '<div><span class="k">Released</span><b>' + dataUS(lib) + '</b></div>' +
      '<div><span class="k">Ready by</span><b>' + (prazo ? dataUS(prazo) : '—') + '</b></div></div>';

    // informações importantes
    const notas = ped.notes || ped.client_notes || ped.observations || '';
    const imp = '<div class="imp"><div class="k">Important</div>' +
      (ped.delivery_address ? '<b>Ship to:</b> ' + esc(ped.delivery_address) + '<br>' : '') +
      (ped.client_phone ? '<b>Phone:</b> ' + esc(ped.client_phone) + '<br>' : '') +
      (ped.room_name && ped.room_name !== nomeProj ? '<b>Room:</b> ' + esc(ped.room_name) + '<br>' : '') +
      '<b>Content:</b> items 001–' + String(itens.length).padStart(3, '0') + ' = ' + mods.length + ' module' + (mods.length !== 1 ? 's' : '') +
      (itens.length - mods.length > 0 ? ' + ' + (itens.length - mods.length) + ' loose panel/part' + (itens.length - mods.length > 1 ? 's' : '') : '') +
      ' · ' + sp.pecas + ' cut parts<br>' +
      (notas ? '<b>Notes:</b> ' + esc(String(notas).slice(0, 220)) : '') +
      (ped.order_type === 'promob' ? '<br><b>PROMOB order</b> — machining from PROMOB files' : '') +
      '</div>';

    // especificação técnica
    const cores = sp.cores.slice(0, 6).map(function (c) {
      const bg = c.tex ? 'background-image:url(' + esc(c.tex) + ')' : 'background:' + esc(c.hex || '#ddd');
      return '<div><div class="sw" style="' + bg + '"></div><div class="t"><span>' + esc(c.papel) + '</span><b>' + esc(c.cor) + '</b><span>' + esc(c.sub || '') + '</span></div></div>';
    }).join('') + (sp.cores.length > 6 ? '<div style="display:flex;align-items:center;justify-content:center;font-size:10px;color:#6b665c">+' + (sp.cores.length - 6) + ' more color(s)</div>' : '');
    const rows = [
      ['Material', '3/4" TFL particleboard EGGER (CARB2 / TSCA VI), 1 mm PVC edge banding'],
      ['Construction', '3/4" box with structural back · Minifix cam + 8 mm dowel assembly'],
      ['Hinges', lista(sp.dob)],
      ['Drawer slides', Object.keys(sp.corr).length ? lista(sp.corr, ' (pair)') : '—'],
      ['Drawer boxes', sp.gavetas ? (Object.keys(sp.gav).length ? lista(sp.gav) + (sp.gavStd ? ' · ' : '') : '') + (sp.gavStd ? '<b>' + sp.gavStd + '×</b> standard box (made here)' : '') : '—'],
      ['Handles / accessories', lista(sp.comp)],
      ['Weight (approx.)', '<b>' + Math.round(sp.peso * 2.20462) + ' lb</b> · ' + Math.round(sp.peso) + ' kg']
    ].map(function (kv) { return '<div>' + kv[0] + '</div><div>' + kv[1] + '</div>'; }).join('');
    const flags = [];
    if (sp.vidro) flags.push('Glass — handle with care');
    if (sp.ledM > 0) flags.push('LED ' + (Math.round(sp.ledM * 10) / 10) + ' m');
    if (sp.lift) flags.push('Lift-up door');
    if (Object.keys(sp.gav).length) flags.push('Purchased drawer boxes');
    if (sp.duplado) flags.push('1 1/2" panels');
    if (sp.countertop) flags.push('Countertop');

    const codigo = 'ORD-' + numero;
    const qr = dados.view3d && dados.view3d[ped.id] ? '<span class="qr">' + E.qrSvg(E.PORTAL_URL + '?view3d=' + encodeURIComponent(dados.view3d[ped.id])) + '</span>' : '';

    return '<div class="label cv">' + (idx % 2 === 1 ? '<span class="cut">✂ cut here</span>' : '') +
      '<div class="head">' +
        '<div class="num"><small>ORDER</small><b>' + esc(numero) + '</b></div>' +
        '<div class="title"><span class="tag">Project folder · Technical plan</span><h1>' + esc(nomeProj) + '</h1>' +
          '<div class="sub">Customer: <b>' + esc(cliente) + '</b>' + (ped.po_name ? ' · PO: <b>' + esc(ped.po_name) + '</b>' : '') + (loja ? ' · Dealer: <b>' + esc(loja) + '</b>' : '') + '</div></div>' +
        '<div class="meta">Batch<span class="lote">' + esc(lote.code || '—') + '</span>' + itens.length + ' item' + (itens.length !== 1 ? 's' : '') + '</div>' +
      '</div>' +
      '<div class="cvb">' +
        '<div class="cvl"><div class="pic">' + pic + '</div>' + dates + imp + '</div>' +
        '<div class="spec"><h2>Technical specification<small>' + sp.cores.length + ' color' + (sp.cores.length !== 1 ? 's' : '') + '</small></h2>' +
          '<div class="cvc">' + (cores || '<div>—</div>') + '</div>' +
          '<div class="rows">' + rows + '</div>' +
          (flags.length ? '<div class="flags">' + flags.map(function (f) { return '<span>⚠ ' + esc(f) + '</span>'; }).join('') + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="foot">' +
        '<div class="inside">📁 Technical plan inside · check colors and dimensions before assembly</div>' +
        '<div class="bc">' + E.code39(codigo) + '<b>' + esc(codigo) + '</b>' + qr + '</div>' +
      '</div>' +
    '</div>';
  };

  /* -------------------------------------------------- janela: capas + módulos */
  E.html = function (dados) {
    const esc = UI.esc;
    const pedidos = (dados.pedidos || []).slice().sort(function (a, b) { return (Number(a.factory_number) || 0) - (Number(b.factory_number) || 0); });
    const folhas = function (labels) {
      let h = '';
      for (let i = 0; i < labels.length; i += 2) h += '<div class="sheet">' + labels[i](0) + (labels[i + 1] ? labels[i + 1](1) : '') + '</div>\n';
      return h;
    };
    const capaDe = function (o) { return function (k) { return E.capa(o, dados, k); }; };
    const modDe = function (x) { return function (k) { return E.label(x, dados.lote, k); }; };
    const tudo = [], capas = [], mods = [];
    pedidos.forEach(function (o) {
      capas.push(capaDe(o)); tudo.push(capaDe(o));
      dados.itens.filter(function (x) { return x.item.order_id === o.id; }).forEach(function (x) { tudo.push(modDe(x)); mods.push(modDe(x)); });
    });
    const modo = dados.modo === 'capas' ? 'capas' : dados.modo === 'modulos' ? 'modulos' : 'tudo';
    const titulo = (modo === 'capas' ? 'Capas de pasta — ' : 'Etiquetas — ') + (dados.lote.code || '') + (pedidos.length === 1 ? ' · ' + (pedidos[0].po_name || '') : '');
    const bloco = function (id, labels) { return '<div class="grupo" id="g-' + id + '"' + (id === modo ? '' : ' style="display:none"') + '>' + folhas(labels) + '</div>'; };
    const botao = function (id, txt, n) { return '<button data-g="' + id + '"' + (id === modo ? ' style="background:#1f1d18;color:#fff"' : '') + '>' + txt + ' (' + n + ')</button>'; };
    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + esc(titulo) + '</title><style>' + E.CSS + '</style></head><body>' +
      '<div class="toolbar"><b>' + esc(titulo) + '</b>' +
        botao('tudo', 'Capas + módulos', tudo.length) + botao('capas', 'Só capas', capas.length) + botao('modulos', 'Só módulos', mods.length) +
        '<span>2 por folha Letter. Ctrl+P: Letter, margens Nenhuma, "Gráficos de fundo" ligado.</span>' +
        '<button onclick="window.print()">🖨️ Imprimir</button></div>' +
      bloco('tudo', tudo) + bloco('capas', capas) + bloco('modulos', mods) +
      '<script>document.querySelectorAll("[data-g]").forEach(function(b){b.onclick=function(){var g=b.getAttribute("data-g");' +
        'document.querySelectorAll(".grupo").forEach(function(d){d.style.display=d.id==="g-"+g?"":"none";});' +
        'document.querySelectorAll("[data-g]").forEach(function(x){x.style.background=x===b?"#1f1d18":"#fff";x.style.color=x===b?"#fff":"";});};});<\/script>' +
      '</body></html>';
  };
})();
