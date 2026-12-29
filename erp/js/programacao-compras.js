/* ============================================================
   PROGRAMAÇÃO MASTER › COMPRAS SUGERIDAS com valores (24/12/2026, migration 437)
   ============================================================
   Matt: "quero ver os valores aqui, só adm. Total se comprar só o necessário,
   por lote e todos os faltantes. E comprando por pallet, 31 chapas, fitas pro
   3/4 sempre de 4 em 4 rolos, fita grossa de 1 em 1."
   - Lote e pallet: toda a equipe usa. DINHEIRO: só DATA.isAdmin.
   - Preço: erp.purchase_prices (RLS só admin; chapa por chapa, fita por ROLO,
     price_pallet = preço no pallet fechado). Sem linha lá = custo do cadastro
     (o mesmo do pricing.js), marcado "cadastro". Sem nenhum = fora do total,
     com aviso. Nunca muda preço de venda nem o cadastro. */
PROG.PALLET = 31;       // chapas de 3/4
PROG.CAIXA_FITA = 4;    // rolos da fita de 3/4
PROG.vista = { lote: null, pal: (function () { try { return localStorage.getItem('erp_prog_pal') === '1'; } catch (e) { return false; } })() };

/* ---- PREÇOS (só adm) ---- */
PROG.carregaPrecos = async function (S) {
  S.precos = {}; S.cad = {}; S.pi = [];
  if (!DATA.isAdmin) return;
  const cad = await DATA._once('erp_prog_cad', async function () {
    const sb = DATA.sb(), r = await Promise.all([sb.from('purchased_items').select('code, name, kind, unit, purchase_price'), sb.from('hinge_models').select('name, price_per_unit'), sb.from('slide_models').select('name, price_per_unit')]);
    const m = {}, pi = r[0].data || [];
    [r[1], r[2]].forEach(function (x) { (x.data || []).forEach(function (h) { m['it|' + h.name] = Number(h.price_per_unit) || 0; }); });
    pi.forEach(function (p) { m['it|' + (p.code || p.name)] = Number(p.purchase_price) || 0; });
    return { m: m, pi: pi };
  });
  S.cad = cad.m; S.pi = cad.pi;
  const t = await PROG.erp().from('purchase_prices').select('item_key, price, price_pallet, note');
  if (t.error) { S.semTabela = true; console.warn('[programacao] preços', t.error.message); return; }
  (t.data || []).forEach(function (p) { S.precos[p.item_key] = p; });
};
PROG.precoCadastro = function (i) {
  const S = PROG.S, c = i.cor || {}, n = function (v) { return Number(v) || 0; }, k = i.k;
  if (/^ch\|/.test(k)) { const s = S.size[i.size_id]; return c.is_special && n(c.special_sheet_price) ? n(c.special_sheet_price) : s ? n(c.sheet_price_per_m2) * n(s.width_mm) * n(s.height_mm) / 1e6 : 0; }
  if (/^ft\|/.test(k)) return c.is_special && n(c.special_roll_price) ? n(c.special_roll_price) : n(c.edge_price_per_linear_m) * n(i.rolo);
  if (/^f40\|/.test(k)) return n(c.edge_wide_price_per_linear_m) * n(i.rolo);
  if (/^esp\|dov\|/.test(k)) return n(S.cad['it|HDD-BOX']);
  if (/^esp\|vidro\|/.test(k)) {
    const m = k.match(/^esp\|vidro\|(.+), (\d+) × (\d+) mm$/); if (!m) return 0;
    const p = S.pi.find(function (x) { return x.kind === 'vidro' && String(x.name).replace(/\s*\(m²\)\s*$/, '').toLowerCase() === m[1].toLowerCase(); });
    return p ? n(p.purchase_price) * m[2] * m[3] / 1e6 : 0;
  }
  if (/^esp\|/.test(k)) return n(S.cad['it|' + k.split('|')[1]]);
  return n(S.cad[k]);
};
/* valor de `n` unidades de compra (chapa, rolo, un, m) */
PROG.valor = function (i, n) {
  const p = PROG.S.precos[i.k];
  if (!p) { const v = PROG.precoCadastro(i); return v > 0 ? { v: v * n, un: v, de: 'cadastro' } : null; }
  const a = Number(p.price) || 0, b = Number(p.price_pallet) || 0;
  if (!(a > 0 || b > 0)) return null;
  const av = a || b, fech = i.cat === 'chapa' && b > 0 ? Math.floor(n / PROG.PALLET) * PROG.PALLET : 0, v = fech * b + (n - fech) * av;
  return { v: v, un: n > 0 ? v / n : av, de: 'compra', nota: p.note || '', misto: fech > 0 && fech < n && av !== b };
};

/* ---- QUANTIDADE A COMPRAR ---- */
PROG.vaiNoPallet = function (i) {
  const c = i.cor || {};
  return i.cat === 'chapa' && !/1\/4/.test(i.nome) && !(Number(c.thickness_mm) > 0 && Number(c.thickness_mm) < 15) && !c.is_special && !(Number(c.bar_price) > 0);
};
/* n = o que se pede (chapas, rolos, un) · base = o mesmo na unidade do estoque */
PROG.qtd = function (i, falta, pal) {
  if (!(falta > 0)) return { n: 0, un: i.un, base: 0 };
  if (i.rolo) {
    let r = Math.ceil(falta / i.rolo - 1e-6);
    if (pal && /^ft\|/.test(i.k)) r = Math.ceil(r / PROG.CAIXA_FITA) * PROG.CAIXA_FITA;
    return { n: r, un: 'rolo', base: Math.round(r * i.rolo * 100) / 100 };
  }
  let q = falta;
  if (i.cat === 'chapa') { q = Math.ceil(falta); if (pal && PROG.vaiNoPallet(i)) q = Math.ceil(q / PROG.PALLET) * PROG.PALLET; }
  return { n: q, un: i.un, base: q };
};

/* ---- RECORTE: todos · um lote · lotes já enviados ('_env') ---- */
PROG.recorte = function (c, lote) {
  const S = PROG.S;
  if (!lote) return c.lista.map(function (i) { return { i: i, precisa: i.precisa, falta: i.comprar, vem: i.caminho }; });
  if (lote === '_env') return c.lista.map(function (i) {
    const f = S.fila.reduce(function (t, b) { return t + ((c.falta[b.id] || {})[i.k] || 0); }, 0), r = Math.round((i.comprar - f) * 100) / 100;
    return { i: i, precisa: r, falta: r };
  }).filter(function (x) { return x.falta > 0.01; });
  const u = c.usa[lote] || {}, f = c.falta[lote] || {}, w = (c.espera || {})[lote] || {};
  return Object.keys(u).map(function (k) { return { i: c.item[k], precisa: u[k], falta: f[k] || 0, vem: w[k] || 0 }; });
};
PROG.recorteEsp = function (c, lote) {
  return c.esp.map(function (x, idx) { return { x: x, idx: idx }; }).filter(function (o) { return !lote || (lote === '_env' ? !!o.x.b.queue_sent_at : o.x.b.id === lote); });
};
PROG.total = function (c, lote, pal) {
  const t = { v: 0, itens: 0, cat: {}, sem: [] };
  const soma = function (i, n, cat) {
    if (!(n > 0)) return;
    t.itens++;
    if (!DATA.isAdmin) return;
    const p = PROG.valor(i, n);
    if (!p) { t.sem.push(i.nome); return; }
    t.v += p.v; t.cat[cat] = (t.cat[cat] || 0) + p.v;
  };
  PROG.recorte(c, lote).forEach(function (r) { soma(r.i, PROG.qtd(r.i, r.falta, pal).n, r.i.cat); });
  PROG.recorteEsp(c, lote).forEach(function (o) { soma(o.x, o.x.comprar, 'especial'); });
  return t;
};
PROG.din = function (v) { return '$' + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: v > 0 && v < 0.1 ? 4 : 2 }); };

/* ---- DESENHO ---- */
PROG.cssCompras = function () {
  if (document.getElementById('prog-css2')) return;
  const st = document.createElement('style'); st.id = 'prog-css2';
  st.textContent = '#prog-corpo .pm-modo{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px}' +
    '#prog-corpo .pm-modo button,#prog-corpo .pm-lts button{display:block;background:#fff;color:var(--text);border:1px solid var(--border);text-align:left;font-weight:400;height:auto;white-space:normal;line-height:1.35;box-shadow:none}' +
    '#prog-corpo .pm-modo button{border-radius:12px;padding:10px 14px}#prog-corpo .pm-modo b{display:block;font-size:21px;font-variant-numeric:tabular-nums}#prog-corpo .pm-modo small,#prog-corpo .pm-lts small{display:block;font-size:12px;color:var(--muted)}' +
    '#prog-corpo .pm-lts{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}#prog-corpo .pm-lts button{border-radius:8px;padding:5px 11px;font-size:13px}#prog-corpo .pm-lts small{max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#prog-corpo .pm-modo button.on,#prog-corpo .pm-lts button.on{border-color:#3d3d3d;box-shadow:inset 0 0 0 1px #3d3d3d;background:#faf9f6}' +
    '#prog-corpo .pm-res{font-size:13px;color:var(--muted);margin:0 0 10px;line-height:1.5}#prog-corpo .pm-res b{color:var(--text)}#prog-corpo .pm-res .f{color:var(--danger)}' +
    '#prog-corpo .pm-it.v{grid-template-columns:minmax(0,1.45fr) repeat(3,minmax(0,.5fr)) minmax(0,.95fr) minmax(0,.95fr) 104px}#prog-corpo .pm-it.e.v{grid-template-columns:minmax(0,1.5fr) minmax(0,.7fr) minmax(0,.7fr) minmax(0,.9fr) 104px}' +
    '#prog-corpo .pm-it .vl{font-weight:700}#prog-corpo .pm-it .vl button.st{font-size:12px;font-weight:400;color:var(--muted);height:auto;box-shadow:none}#prog-corpo .pm-it .vl button.st.f{color:var(--danger)}' +
    '@media(max-width:600px){#prog-corpo .pm-it.v,#prog-corpo .pm-it.e.v{grid-template-columns:repeat(2,minmax(0,1fr))}}';
  document.head.appendChild(st);
};
PROG.celValor = function (i, n) {
  if (!DATA.isAdmin) return '';
  if (!(n > 0)) return '<span></span>';   // Matt: "valores só do que está faltando de compra"
  const E = UI.esc, un = i.rolo ? 'rolo' : i.un === 'chapa' || i.un === 'un' ? 'cada' : i.un;
  const p = PROG.valor(i, n);
  if (!p) return '<span data-l="Valor" class="vl"><button class="st f" data-preco="' + E(i.k) + '">pôr preço</button></span>';
  return '<span data-l="Valor" class="vl">' + PROG.din(p.v) + '<small><button class="st" data-preco="' + E(i.k) + '" title="' + E((p.de === 'cadastro' ? 'Custo do cadastro de cores e itens. ' : p.nota ? p.nota + '. ' : '') + 'Clique para mudar') + '">' +
    PROG.din(p.un) + ' ' + E(un) + (p.misto ? ' (média)' : '') + (p.de === 'cadastro' ? ', cadastro' : '') + '</button></small></span>';
};
PROG.comprasHtml = function (c, S, so) {
  PROG.cssCompras();
  const V = PROG.vista, E = UI.esc, n = PROG.n, adm = DATA.isAdmin === true, vc = adm ? ' v' : '';
  const temEnv = PROG.recorte(c, '_env').length > 0 || c.esp.some(function (x) { return x.b.queue_sent_at && x.comprar > 0; });
  if (V.lote && !(V.lote === '_env' ? temEnv : S.fila.some(function (b) { return b.id === V.lote; }))) V.lote = null;
  const nec = PROG.total(c, V.lote, false), pal = PROG.total(c, V.lote, true), at = V.pal ? pal : nec;
  const modo = function (p, nome, sub, t) { return '<button data-modo="' + p + '" aria-pressed="' + (!!p === V.pal) + '"' + (!!p === V.pal ? ' class="on"' : '') + '>' + nome + (adm ? '<b>' + PROG.din(t.v) + '</b>' : '') + '<small>' + sub + '</small></button>'; };
  const chip = function (id, nome, sub) {
    const w = id && id !== '_env' ? Object.keys((c.espera || {})[id] || {}).length : id ? 0 : c.lista.some(function (i) { return i.caminho > 0; });
    const t = PROG.total(c, id, V.pal), on = (V.lote || '') === (id || '');
    return '<button data-vlote="' + (id || '') + '" aria-pressed="' + on + '"' + (on ? ' class="on"' : '') + '><b>' + E(nome) + '</b> ' + (t.itens ? adm ? PROG.din(t.v) : t.itens + (t.itens > 1 ? ' itens' : ' item') : w ? 'a caminho' : 'completo') + '<small>' + E(sub) + '</small></button>';
  };
  const cats = PROG.CATS.concat([['especial', 'Especiais']]).filter(function (x) { return at.cat[x[0]] > 0; });
  const topo = '<div class="pm-modo">' + modo(0, 'Só o necessário', 'chapa avulsa, fita em rolo inteiro', nec) + modo(1, 'Pallet fechado', PROG.PALLET + ' chapas por cor, fita 3/4 de ' + PROG.CAIXA_FITA + ' em ' + PROG.CAIXA_FITA + ' rolos, fita grossa de 1 em 1', pal) + '</div>' +
    '<div class="pm-lts">' + chip(null, 'Todos os lotes', 'tudo o que falta') + S.fila.map(function (b) { return chip(b.id, b.code, b.name || ''); }).join('') + (temEnv ? chip('_env', 'Já enviados', 'falta de lote na máquina') : '') + '</div>' +
    '<div class="pm-res">' + (adm && cats.length ? cats.map(function (x) { return x[1] + ' <b>' + PROG.din(at.cat[x[0]]) + '</b>'; }).join(' · ') + '<br>' : '') +
      (V.lote && V.lote !== '_env' ? 'Falta deste lote depois que os lotes acima dele usam o estoque. Aqui o arredondamento é só para ele, então a soma dos lotes pode passar do total de Todos.<br>' : '') +
      (adm && at.sem.length ? '<span class="f">Fora do total, sem preço: ' + at.sem.map(E).join(', ') + '.</span><br>' : '') +
      (adm && S.semTabela ? '<span class="f">Mostrando o custo do cadastro. Rode a migration 437 para usar os preços de compra.</span>' : '') + '</div>';

  const rs = PROG.recorte(c, V.lote);
  let comp = '';
  PROG.CATS.forEach(function (ct) {
    const xs = rs.filter(function (r) { return r.i.cat === ct[0] && (r.falta > 0 || r.vem > 0 || !so); }).sort(function (a, b) { return (b.falta > 0) - (a.falta > 0) || (b.vem > 0) - (a.vem > 0) || a.i.nome.localeCompare(b.i.nome); });
    if (!xs.length) return;
    comp += '<div class="pm-cat"><span>' + ct[1] + '</span><span>' + xs.filter(function (r) { return r.falta > 0; }).length + ' a comprar' + (at.cat[ct[0]] ? ', ' + PROG.din(at.cat[ct[0]]) : '') + (xs.some(function (r) { return r.vem > 0; }) ? ' · ' + xs.filter(function (r) { return r.vem > 0; }).length + ' a caminho' : '') + '</span></div>' + xs.map(function (r) {
      const i = r.i, q = PROG.qtd(i, r.falta, V.pal), sobra = Math.round((q.base - r.falta) * 10) / 10;
      const sub = !(r.falta > 0) ? '' : V.pal && i.cat === 'chapa' && sobra > 0 ? 'falta ' + n(r.falta) + ', sobra ' + n(sobra) : i.rolo ? 'falta ' + n(r.falta) + ' m' : '';
      const onde = !V.lote && i.onde ? i.onde : V.lote && V.lote !== '_env' && r.falta > r.precisa - Math.max(0, i.estoque) - i.caminho + 0.01 ? 'estoque já reservado' : '';
      return '<div class="pm-it' + vc + '"><span class="nm">' + (i.cor ? LOTES_UI.corQuadro(i.cor, 28) : '') + '<span>' + E(i.nome) + (i.contado ? '' : '<small>estoque ainda não contado</small>') + '</span></span>' +
        '<span data-l="Precisa">' + n(r.precisa) + '</span><span data-l="Estoque">' + (i.manual ? '<button class="st" data-conta="' + E(i.k) + '" title="Digitar a contagem">' + n(i.estoque) + '</button>' : '<a href="#/materiais" title="Ajustar em Materiais">' + n(i.estoque) + '</a>') + '</span><span data-l="A caminho">' + n(i.caminho) + '</span>' +
        '<span data-l="Comprar" class="buy" style="color:' + (r.falta > 0 ? 'var(--danger)' : r.vem > 0 ? '#8a6318' : 'var(--ok)') + '">' + (r.falta > 0 ? PROG.unidade(q.n, q.un) : r.vem > 0 ? 'comprado<small>esperando chegar</small>' : 'ok') + (sub ? '<small>' + sub + '</small>' : '') + (onde && r.falta > 0 ? '<small>' + E(onde) + '</small>' : '') + '</span>' + PROG.celValor(i, q.n) +
        '<span>' + (r.falta > 0 ? '<button class="erp-btn-secondary erp-btn-sm" data-ped="' + E(i.k) + '">Pedido feito</button>' : '') + '</span></div>';
    }).join('');
  });
  let esp = '';
  const es = PROG.recorteEsp(c, V.lote);
  Object.keys(PROG.ESP).forEach(function (k) {
    const xs = es.filter(function (o) { return o.x.cat === k && (o.x.comprar > 0 || !so); });
    if (!xs.length) return;
    esp += '<div class="pm-cat"><span>' + PROG.ESP[k] + '</span><span>' + xs.filter(function (o) { return o.x.comprar > 0; }).length + ' a comprar</span></div>' + xs.map(function (o) {
      const x = o.x;
      return '<div class="pm-it e' + vc + '"><span class="nm"><span>' + E(x.nome) + '</span></span><span data-l="Lote">' + E(x.b.code) + (x.b.queue_sent_at ? '<small>já enviado</small>' : '') + '</span>' +
        '<span data-l="Comprar" class="buy" style="color:var(--' + (x.comprar ? 'danger' : 'ok') + ')">' + (x.comprar ? PROG.unidade(x.comprar, x.un) : 'pedido') + '</span>' + PROG.celValor(x, x.comprar) + '<span>' + (x.comprar ? '<button class="erp-btn-secondary erp-btn-sm" data-pesp="' + o.idx + '">Pedido feito</button>' : '') + '</span></div>';
    }).join('');
  });
  return '<div class="pm-hd"><h2>Compras sugeridas</h2><label style="display:flex;gap:8px;align-items:center;font-weight:600;cursor:pointer"><input type="checkbox" id="prog-so"' + (so ? ' checked' : '') + '> Só o que falta comprar ou chegar</label></div>' + topo +
    '<div class="pm-box">' + (comp ? '<div class="pm-it h' + vc + '"><span>Item</span><span>Precisa</span><span>Estoque</span><span>A caminho</span><span>Comprar</span>' + (adm ? '<span>Valor</span>' : '') + '<span></span></div>' + comp : '<div class="erp-empty">Nada para comprar. O estoque cobre ' + (V.lote ? 'este lote' : 'todos os lotes da fila') + '.</div>') + '</div>' +
    '<div class="pm-hd"><h2>Compras especiais</h2><span class="erp-muted">compradas para cada lote, sem estoque</span></div><div class="pm-box">' + (esp || '<div class="erp-empty">Nenhuma compra especial pendente.</div>') + '</div>';
};
/* quantidade que o "Pedido feito" já traz: a que está na tela */
PROG.sugestao = function (i) {
  const r = PROG.recorte(PROG._c, PROG.vista.lote).find(function (x) { return x.i.k === i.k; });
  return PROG.qtd(i, r ? r.falta : i.comprar, PROG.vista.pal).n;
};

/* ---- AÇÕES ---- */
PROG.leValor = function (t) {
  t = String(t).replace(/[^\d.,]/g, '');
  const v = t.lastIndexOf(','), p = t.lastIndexOf('.');
  if (v >= 0 && p >= 0) t = v > p ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else t = t.replace(',', '.');
  const x = Number(t); return t !== '' && isFinite(x) ? x : null;
};
PROG.mudaPreco = function (k) {
  if (!DATA.isAdmin) return;
  const S = PROG.S, i = PROG._c.item[k] || PROG._c.esp.find(function (x) { return x.k === k; }); if (!i) return;
  if (S.semTabela) { alert('Para gravar preço, rode antes a migration 437 no Supabase.'); return; }
  const p = S.precos[k] || {}, un = i.rolo ? 'por rolo de ' + PROG.n(i.rolo) + ' m' : 'por ' + i.un, pede = function (tit, at) {
    const r = prompt(tit, at > 0 ? String(Math.round(at * 10000) / 10000) : ''); if (r == null) return undefined;
    if (r.trim() === '') return null;
    const v = PROG.leValor(r); if (v == null) { alert('Valor inválido.'); return undefined; } return v;
  };
  const a = pede('Preço de compra em dólar, ' + un + '\n' + i.nome, p.price != null ? Number(p.price) : PROG.precoCadastro(i)); if (a === undefined) return;
  let b = null;
  if (PROG.vaiNoPallet(i)) { b = pede('Preço por chapa no pallet fechado de ' + PROG.PALLET + '\n' + i.nome + '\n(vazio = o mesmo preço)', Number(p.price_pallet) || 0); if (b === undefined) return; }
  PROG.faz(async function () {
    if (!a && !b) return PROG.ck(await PROG.erp().from('purchase_prices').delete().eq('item_key', k));
    PROG.ck(await PROG.erp().from('purchase_prices').upsert({ item_key: k, name: i.nome, price: a || b, price_pallet: b || null, note: 'Digitado em ' + new Date().toLocaleDateString('pt-BR'), updated_at: new Date().toISOString() }));
  });
};
document.addEventListener('click', function (e) {
  const b = e.target.closest && e.target.closest('#prog-corpo button'); if (!b || !PROG.naTela()) return;
  const d = b.dataset;
  if (d.modo != null) { PROG.vista.pal = d.modo === '1'; try { localStorage.setItem('erp_prog_pal', d.modo); } catch (x) { /* ok */ } PROG.desenha(); }
  else if (d.vlote != null) { PROG.vista.lote = d.vlote || null; PROG.desenha(); }
  else if (d.preco) PROG.mudaPreco(d.preco);
});
