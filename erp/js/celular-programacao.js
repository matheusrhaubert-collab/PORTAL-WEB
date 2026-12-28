/* App do celular — PROGRAMAÇÃO (23/12/2026, migration 434). Toda a equipe.
 *
 * Matt: "uma tela no app pra adm e perfil de produção também, mostrando os blocos
 * da programação, o que está na serra; quando entra lote novo ele dá sininho e
 * mostra o lote novo. Não precisa mostrar as compras, só o bloco com os materiais".
 *
 * SÓ LÊ. A fila é a mesma da Programação Master (batches.queue_pos; lote novo que
 * ela ainda não numerou aparece no fim, por ordem de chegada). Materiais = previsão
 * gravada pelo ERP (batches.forecast.chapas). Mudar ordem e enviar continua no ERP.
 */
CEL.PG_VISTO = 'cel_prog_visto';
CEL.pgVisto = function () { try { return localStorage.getItem(CEL.PG_VISTO) || ''; } catch (e) { return ''; } };

CEL.pgCarrega = async function () {
  const erp = CEL.erp(), ck = function (r) { if (r.error) throw r.error; return r.data || []; };
  const q = await Promise.all([
    erp.from('batches').select('id, code, name, created_at, auto_at, target_date, queue_pos, queue_out, queue_sent_at, forecast, batch_pieces(quantity, duplado_role), batch_orders(order_id), cut_plans(id, code, status, kind)')
      .not('status', 'in', '(concluido,cancelado)').order('created_at').limit(300),
    erp.from('machine_jobs').select('id, plan_id, batch_id, status, cut_status, sheets_cut, sheets_total, created_at').eq('machine', 'seccionadora').neq('status', 'cancelado').order('created_at', { ascending: false }).limit(300),
    LOTES.colors()
  ]);
  const lotes = ck(q[0]), jobs = {}, cor = {};
  ck(q[1]).forEach(function (j) { if (j.plan_id && !jobs[j.plan_id]) jobs[j.plan_id] = j; });   // o envio mais novo de cada plano
  q[2].forEach(function (c) { cor[c.id] = c; });
  lotes.forEach(function (b) {
    b._pecas = (b.batch_pieces || []).reduce(function (n, p) { return n + (p.duplado_role === 'blank' ? 0 : Number(p.quantity) || 0); }, 0);
    b._todos = (b.cut_plans || []).filter(function (p) { return p.status !== 'cancelado'; });
    b._planos = b._todos.filter(function (p) { return p.kind !== 'duplado'; });
    b._ativos = b._todos.filter(function (p) { const j = jobs[p.id]; return p.status !== 'cortado' && j && j.status !== 'erro' && j.cut_status !== 'cortado'; });
  });
  const cortado = function (b) { return b._planos.length > 0 && b._planos.every(function (p) { const j = jobs[p.id]; return p.status === 'cortado' || (j && j.cut_status === 'cortado'); }); };
  let serra = lotes.filter(function (b) { return b._ativos.length || (b.queue_sent_at && !cortado(b)); });
  let fila = lotes.filter(function (b) { return serra.indexOf(b) < 0 && !b.queue_sent_at && !b.queue_out && (b.queue_pos != null || (!b._planos.length && (b.batch_pieces || []).length)); });
  // finalizado (entregue, coleta liberada ou 100% apontado) não aparece: mesma regra da Programação Master
  const cand = serra.concat(fila), ids = Array.from(new Set(cand.reduce(function (l, b) { return l.concat((b.batch_orders || []).map(function (o) { return o.order_id; })); }, []).filter(Boolean)));
  const fim = {}, sai = new Set();
  for (let i = 0; i < ids.length; i += 150) {
    ck(await DATA.sb().from('orders').select('id, status, delivered_at, pickup_released_at').in('id', ids.slice(i, i + 150)))
      .forEach(function (o) { fim[o.id] = (o.delivered_at || o.status === 'delivered') ? true : (o.pickup_released_at || false); });
  }
  await Promise.all(cand.map(async function (b) {
    const os = (b.batch_orders || []).map(function (o) { return o.order_id; }).filter(Boolean);
    if (os.length && os.every(function (id) { const f = fim[id]; return f === true || (!!f && !(new Date(f) < new Date(b.created_at))); })) { sai.add(b.id); return; }
    if (!b._pecas) return;
    const c = await erp.from('piece_scans').select('id', { count: 'exact', head: true }).eq('batch_id', b.id);
    if (!c.error && c.count >= b._pecas) sai.add(b.id);
  }));
  serra = serra.filter(function (b) { return !sai.has(b.id); });
  fila = fila.filter(function (b) { return !sai.has(b.id); }).sort(function (a, b) {
    if ((a.queue_pos == null) !== (b.queue_pos == null)) return a.queue_pos == null ? 1 : -1;
    return a.queue_pos != null ? a.queue_pos - b.queue_pos : (a.created_at < b.created_at ? -1 : 1);
  });
  // chapas do que está na serra, por cor
  const pids = serra.reduce(function (l, b) { return l.concat(b._ativos.map(function (p) { return p.id; })); }, []), chapas = {};
  if (pids.length) {
    ck(await erp.from('cut_plan_sheets').select('plan_id, color_id, color_name, cut_at').in('plan_id', pids).limit(1000))
      .forEach(function (s) { (chapas[s.plan_id] = chapas[s.plan_id] || []).push(s); });
  }
  serra.forEach(function (b) {
    const m = {}; b._cut = 0; b._tot = 0;
    b._espera = b._ativos.length > 0 && b._ativos.every(function (p) { const s = jobs[p.id].status; return s === 'enviado' || s === 'montando'; });
    b._ativos.forEach(function (p) {
      const j = jobs[p.id], l = chapas[p.id] || [];
      b._tot += j.sheets_total || l.length;
      b._cut += Math.min(Math.max(j.sheets_cut || 0, l.filter(function (s) { return s.cut_at; }).length), j.sheets_total || l.length);
      l.forEach(function (s) { const k = s.color_id || s.color_name, x = m[k] || (m[k] = { color_id: s.color_id, nome: s.color_name, q: 0, c: 0 }); x.q++; if (s.cut_at) x.c++; });
    });
    b._mats = Object.keys(m).map(function (k) { return m[k]; });
  });
  return { serra: serra, fila: fila, cor: cor, ult: lotes.reduce(function (u, b) { return b.created_at > u ? b.created_at : u; }, '') };
};

/* ---------------- botão da tela inicial: quantos lotes novos ---------------- */
CEL.pgBadge = async function () {
  try {
    const r = await CEL.erp().from('batches').select('id', { count: 'exact', head: true }).not('status', 'in', '(concluido,cancelado)')
      .gt('created_at', CEL.pgVisto() || new Date(Date.now() - 86400000).toISOString());
    const b = CEL.$('pg-badge'); if (b && r.count) { b.textContent = r.count; b.style.display = ''; }
  } catch (e) { /* só não mostra o número */ }
};

/* ---------------- tela ---------------- */
CEL.telaProgramacao = function () {
  CEL.tela = 'programacao'; CEL._religa = null;
  CEL.pg = { desde: CEL.pgVisto() || new Date(Date.now() - 86400000).toISOString(), html: '', ids: null };
  CEL.render(CEL.topo('Programação') + '<div id="fin-sino"></div><div id="pg-corpo"><div class="cel-msg">Carregando…</div></div>');
  CEL.sinoBarra();
  return CEL.pgAtualiza();
};
CEL.pgAtualiza = async function () {
  const P = CEL.pg; if (!P || P.lendo) return;
  P.lendo = true;
  try {
    const D = await CEL.pgCarrega();
    if (CEL.tela !== 'programacao' || CEL.pg !== P) return;
    const ids = D.serra.concat(D.fila).map(function (b) { return b.id; });
    if (P.ids && ids.some(function (i) { return P.ids.indexOf(i) < 0; })) { CEL.bip(); try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) { /* ok */ } }
    P.ids = ids;
    const h = CEL.pgHtml(D);
    if (h !== P.html) { P.html = h; CEL.$('pg-corpo').innerHTML = h; }   // igual = não mexe na rolagem
    if (D.ult) try { localStorage.setItem(CEL.PG_VISTO, D.ult); } catch (e) { /* sem memória */ }
  } catch (e) {
    if (CEL.tela === 'programacao' && CEL.pg === P && !P.html) CEL.$('pg-corpo').innerHTML = '<div class="cel-card err"><div class="s">' + CEL.esc(CEL.erro(e)) + '</div></div>';
  } finally { P.lendo = false; }
};
CEL.pgMat = function (D, x, txt) {
  const c = D.cor[x.color_id] || {};
  return '<span class="pg-mat"><i class="cel-sw" style="background:' + CEL.esc(c.swatch_hex || '#d9d4cc') + (c.texture_url ? ' url(\'' + CEL.esc(c.texture_url) + '\') center/cover' : '') + '"></i>' + CEL.esc(x.nome || 'sem cor') + ' <b>' + txt + '</b></span>';
};
CEL.pgCab = function (b) {
  const n = (b.batch_orders || []).length;
  return '<div class="t">' + CEL.esc(b.code) + (b.created_at > CEL.pg.desde ? ' <span class="pg-novo">NOVO</span>' : '') + '</div>' +
    (b.name ? '<div class="pg-nm">' + CEL.esc(b.name) + '</div>' : '') +
    '<div class="s">' + (n ? n + (n > 1 ? ' pedidos, ' : ' pedido, ') : '') + b._pecas.toLocaleString('pt-BR') + ' peças' + (b.target_date ? ', entrega ' + b.target_date.slice(8, 10) + '/' + b.target_date.slice(5, 7) : '') + '</div>';
};
CEL.pgHtml = function (D) {
  const serra = D.serra.map(function (b) {
    return '<div class="cel-card pg-serra">' + CEL.pgCab(b) +
      (!b._ativos.length ? '<div class="fin-dif">O envio não chegou na serra. Confira na Programação Master.</div>'
        : '<div class="pg-bar"><i style="width:' + (b._tot ? 100 * b._cut / b._tot : 0) + '%"></i></div><div class="s">' + (b._espera ? 'Esperando a máquina, ' + b._tot + ' chapas' : b._cut + ' de ' + b._tot + ' chapas cortadas') + '</div>') +
      '<div class="pg-mats">' + b._mats.map(function (x) { return CEL.pgMat(D, x, x.c + ' de ' + x.q); }).join('') + '</div></div>';
  }).join('') || '<div class="cel-msg">Nenhum lote na serra agora.</div>';
  const fila = D.fila.map(function (b, i) {
    const f = b.forecast, ch = (f && f.chapas) || [];
    return '<div class="cel-card pg-lote' + (i ? '' : ' pg-prox') + '"><div class="pg-num">' + (i + 1) + '</div><div class="pg-c">' + CEL.pgCab(b) +
      '<div class="pg-mats">' + (ch.map(function (x) { return CEL.pgMat(D, x, x.q); }).join('') || '<span class="s">' + (f ? 'Todas as chapas já têm plano.' : 'Calculando os materiais…') + '</span>') + '</div></div></div>';
  }).join('') || '<div class="cel-msg">Nenhum lote na fila.</div>';
  const tot = D.fila.reduce(function (t, b) { return t + ((b.forecast && b.forecast.chapas) || []).reduce(function (m, x) { return m + (Number(x.q) || 0); }, 0); }, 0);
  return '<h2 class="pg-h">Na serra</h2>' + serra + '<h2 class="pg-h">Fila <small>' + D.fila.length + (D.fila.length === 1 ? ' lote, ' : ' lotes, ') + tot + ' chapas</small></h2>' + fila;
};
setInterval(function () { if (CEL.tela === 'programacao' && !document.hidden) CEL.pgAtualiza(); }, 20000);
document.addEventListener('visibilitychange', function () { if (CEL.tela === 'programacao' && !document.hidden) CEL.pgAtualiza(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) { if (e.data === 'programacao' && DATA.isEquipe) CEL.telaProgramacao(); });
