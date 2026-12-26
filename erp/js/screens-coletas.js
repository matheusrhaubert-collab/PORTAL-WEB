/* Coletas (03/12/2026, migration 383) — Matt: "anexa na central e no ERP pra
 * consulta". Lista as coletas registradas no app do celular (botão Coleta):
 * invoice, loja, cliente, responsável, data/hora, volumes, peso, fotos,
 * rubrica e o PDF do comprovante. Só leitura. */
const COLETAS = {};
COLETAS.load = async function () {
  const sb = DATA.sb();
  const r = await sb.from('order_pickups').select('*').order('picked_at', { ascending: false }).limit(500);
  if (r.error) return { erro: /order_pickups/.test(r.error.message || '') ? 'Falta rodar a migration 383 no Supabase.' : r.error.message, lista: [] };
  const ids = Array.from(new Set((r.data || []).reduce(function (a, p) { return a.concat(p.order_ids || []); }, [])));
  const ord = {};
  for (let i = 0; i < ids.length; i += 150) {
    const o = await sb.from('orders').select('id, factory_number, client_name, po_name, account_id').in('id', ids.slice(i, i + 150));
    (o.data || []).forEach(function (x) { ord[x.id] = x; });
  }
  const accIds = Array.from(new Set(Object.values(ord).map(function (x) { return x.account_id; }).filter(Boolean)));
  const acc = {};
  if (accIds.length) { const a = await sb.from('accounts').select('id, trade_name, legal_name').in('id', accIds); (a.data || []).forEach(function (x) { acc[x.id] = x.trade_name || x.legal_name; }); }
  (r.data || []).forEach(function (p) {
    const os = (p.order_ids || []).map(function (id) { return ord[id]; }).filter(Boolean);
    p._nos = os.map(function (o) { return String(o.factory_number || '').padStart(5, '0'); }).join(', ');
    p._cli = Array.from(new Set(os.map(function (o) { return o.client_name; }).filter(Boolean))).join(', ');
    p._po = Array.from(new Set(os.map(function (o) { return o.po_name; }).filter(Boolean))).join(', ');
    p._loja = Array.from(new Set(os.map(function (o) { return acc[o.account_id]; }).filter(Boolean))).join(', ');
  });
  COLETAS._lista = r.data || [];
  return { lista: COLETAS._lista };
};
COLETAS.hora = function (iso) { const d = new Date(iso); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
COLETAS.render = function (params, d) {
  const rows = (d.lista || []).map(function (p) {
    return {
      quando: '<b>' + COLETAS.hora(p.picked_at) + '</b>' + (p.late_entry ? '<div class="erp-xs erp-muted">lançada depois, em ' + COLETAS.hora(p.entered_at) + (p.late_reason ? '<br>Motivo: ' + UI.esc(p.late_reason) : '') + '</div>' : ''),
      inv: UI.esc(p.invoice_number || '—'),
      loja: '<b>' + UI.esc(p._loja || '—') + '</b>',
      cli: UI.esc(p._cli || '—') + (p._po ? '<div class="erp-xs erp-muted">' + UI.esc(p._po) + '</div>' : ''),
      ped: UI.esc(p._nos || '—'),
      resp: UI.esc(p.responsible_name) + '<div class="erp-xs erp-muted">' + UI.esc(String(p.picked_by_email || '').split('@')[0]) + '</div>',
      vol: p.volumes_n != null ? String(p.volumes_n) : '—',
      peso: p.weight_kg != null ? UI.esc(p.weight_kg + ' kg') : '—',
      fotos: '<button class="erp-btn erp-btn-secondary" onclick="COLETAS.abre(\'' + p.id + '\')">📷 ' + (p.photos || []).length + '</button>' +
        (p.pdf_path ? ' <button class="erp-btn" onclick="COLETAS.pdf(\'' + p.id + '\')">📄 PDF</button>' : '')
    };
  });
  return UI.head('Coletas', 'Registradas pelo app do celular (botão Coleta): fotos do carregamento, rubrica de quem coletou e PDF do comprovante.') +
    (d.erro ? UI.errorBox('Coletas', UI.esc(d.erro)) : '') +
    UI.panel('', UI.table([
      { key: 'quando', label: 'Data / hora' }, { key: 'inv', label: 'Invoice' }, { key: 'loja', label: 'Loja' }, { key: 'cli', label: 'Cliente / PO' },
      { key: 'ped', label: 'Pedidos' }, { key: 'resp', label: 'Responsável' }, { key: 'vol', label: 'Volumes', align: 'right' }, { key: 'peso', label: 'Peso', align: 'right' }, { key: 'fotos', label: '' }
    ], rows), true);
};
COLETAS.url = async function (path) { if (!path) return null; const r = await DATA.sb().storage.from('pickup-photos').createSignedUrl(path, 3600); return r.error ? null : r.data.signedUrl; };
COLETAS.pdf = async function (id) {
  const p = (COLETAS._lista || []).find(function (x) { return x.id === id; }); if (!p) return;
  const w = window.open('', '_blank'); const u = await COLETAS.url(p.pdf_path);
  if (u) { if (w) w.location = u; else location.href = u; } else { if (w) w.close(); alert('Não consegui abrir o PDF.'); }
};
COLETAS.abre = async function (id) {
  const p = (COLETAS._lista || []).find(function (x) { return x.id === id; }); if (!p) return;
  const velho = document.getElementById('col-ov'); if (velho) velho.remove();
  const ov = document.createElement('div'); ov.id = 'col-ov';
  ov.style.cssText = 'position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center';
  ov.innerHTML = '<div style="background:#fff;border-radius:14px;width:min(980px,94vw);max-height:92vh;overflow:auto;padding:20px 24px">' +
    '<h2 style="margin:0">Coleta · Invoice ' + UI.esc(p.invoice_number || '—') + '</h2>' +
    '<div class="erp-muted">' + COLETAS.hora(p.picked_at) + ' · ' + UI.esc(p.responsible_name) + (p._loja ? ' · ' + UI.esc(p._loja) : '') + '</div>' +
    (p.late_reason ? '<p><b>Lançada depois. Motivo:</b> ' + UI.esc(p.late_reason) + '</p>' : '') +
    (p.note ? '<p><b>OBS:</b> ' + UI.esc(p.note) + '</p>' : '') +
    '<div id="col-sig" style="margin:10px 0;display:inline-block;border:1px solid #e6e1d8;border-radius:10px;padding:6px;background:#faf8f5">…</div>' +
    '<div id="col-g" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px">' + (p.photos || []).map(function () { return '<img style="width:100%;height:170px;object-fit:cover;border-radius:10px;background:#eee;cursor:zoom-in">'; }).join('') + '</div>' +
    '<div style="text-align:right;margin-top:14px"><button class="erp-btn erp-btn-secondary" onclick="document.getElementById(\'col-ov\').remove()">Fechar</button></div></div>';
  document.body.appendChild(ov);
  ov.addEventListener('click', function (e) { const im = e.target.closest('#col-g img'); if (im && im.src) window.open(im.src, '_blank'); });
  const su = await COLETAS.url(p.signature_path); const sg = document.getElementById('col-sig');
  if (sg) sg.innerHTML = su ? '<img src="' + su + '" style="height:70px;display:block">' : '<span class="erp-muted">sem rubrica</span>';
  const imgs = document.querySelectorAll('#col-g img');
  (p.photos || []).forEach(async function (f, i) { const u = await COLETAS.url(f.path); if (u && imgs[i]) imgs[i].src = u; });
};
