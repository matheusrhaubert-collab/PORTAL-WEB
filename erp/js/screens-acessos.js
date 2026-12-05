/* ERP › Administrativo › Acessos (04/12/2026, migration 386).
 * Matt: "coloca essa tela de acessos igualzinha lá no ERP e um botão pra eu
 * liberar ou travar pra cada usuário de cada linha".
 * Catálogo em ../js/acessos-catalogo.js (o mesmo que o portal usa).
 * Cada célula com interruptor grava em public.role_access só quando DIFERE do
 * padrão; voltar ao padrão apaga a linha. O portal aplica no próximo login /
 * recarga (js/portal-69-acessos.js). */
const ACESSOS = { _mapa: {}, _sec: 'all', _q: '' };
ACESSOS.load = async function () {
  const sb = DATA.sb();
  const r = await sb.from('role_access').select('feature,role,allowed,updated_at');
  ACESSOS._sem386 = !!r.error;
  ACESSOS._mapa = {};
  (r.data || []).forEach(function (x) { ACESSOS._mapa[x.feature + '|' + x.role] = x.allowed; });
  return {};
};
ACESSOS.css = function () {
  if (document.getElementById('ac-css')) return;
  const st = document.createElement('style'); st.id = 'ac-css';
  st.textContent = [
    '.ac{font-family:"Hanken Grotesk",system-ui,sans-serif;color:#1d1a17}',
    '.ac h1{font-size:clamp(28px,3.6vw,44px);line-height:1.05;margin:0 0 8px;font-weight:800;letter-spacing:-.02em}',
    '.ac .lead{color:#7a7068;max-width:72ch;margin:0}',
    '.ac-tiers{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:28px 0 8px;align-items:end}',
    '.ac-tier{border-radius:18px;padding:20px 18px;color:#fff;position:relative;box-shadow:0 14px 34px rgba(60,40,20,.14)}',
    '.ac-tier h2{margin:0;font-size:22px;color:inherit}.ac-tier .who{opacity:.85;font-size:13.5px;margin-top:4px}',
    '.ac-tier .n{font-size:40px;font-weight:800;line-height:1;margin-top:12px}.ac-tier .n small{font-size:14px;font-weight:500;opacity:.85;margin-left:6px}',
    '.ac-tier .ch{font-size:13px;margin-top:8px;opacity:.9}',
    '.ac-t1{background:#d9c6ae;color:#2b1d12;min-height:170px}.ac-t2{background:#b98d5f;min-height:190px}.ac-t3{background:#7a5230;min-height:210px}.ac-t4{background:#2b1d12;min-height:230px}',
    '.ac-bar{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid #ebe5dd;display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:12px 0}',
    '.ac-chip{font:inherit;font-size:14px;font-weight:600;border:1px solid #ebe5dd;background:#f6f2ec;color:#1d1a17;border-radius:99px;padding:8px 14px;cursor:pointer}',
    '.ac-chip[aria-pressed=true]{background:#7a5230;border-color:#7a5230;color:#fff}',
    '.ac-q{font:inherit;font-size:15px;border:1px solid #ebe5dd;border-radius:10px;padding:8px 12px;margin-left:auto;width:220px}',
    '.ac-leg{display:flex;gap:18px;flex-wrap:wrap;color:#7a7068;font-size:13.5px;margin:14px 0 4px;align-items:center}',
    'table.ac-m{width:100%;border-collapse:collapse}',
    '.ac-m th,.ac-m td{padding:10px 12px;border-bottom:1px solid #ebe5dd;text-align:center;vertical-align:middle}',
    '.ac-m th:first-child,.ac-m td:first-child{text-align:left}',
    '.ac-m thead th{position:sticky;top:var(--acbh,60px);background:#fff;z-index:2;border-bottom:2px solid #1d1a17;font-size:14.5px}',
    '.ac-m .cd{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:1px}',
    '.ac-m tr.sec td{background:#f6f2ec;font-weight:800;font-size:16px;padding-top:16px}',
    '.ac-m tr.sec td small{font-weight:500;color:#7a7068;font-size:13px;margin-left:8px}',
    '.ac-m td.f b{font-weight:600}.ac-m td.f span{display:block;color:#7a7068;font-size:13px;line-height:1.35}',
    '.ac-y{color:#2f6f4f;font-weight:800;font-size:19px}.ac-n{color:#d6cfc5;font-size:19px}',
    '.ac-p{display:inline-block;font-size:12px;font-weight:700;color:#7a5230;background:#f6f2ec;border:1px solid #ebe5dd;border-radius:8px;padding:3px 8px}',
    '.ac-sw{position:relative;display:inline-flex;align-items:center;gap:6px;border:0;background:none;cursor:pointer;padding:4px;font:inherit}',
    '.ac-sw i{width:42px;height:24px;border-radius:12px;background:#d6cfc5;position:relative;transition:background .15s}',
    '.ac-sw i::after{content:"";position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:left .15s}',
    '.ac-sw.on i{background:#2f6f4f}.ac-sw.on i::after{left:21px}',
    '.ac-sw.mud::before{content:"";position:absolute;top:0;right:-2px;width:8px;height:8px;border-radius:50%;background:#e07b1a}',
    '.ac-sw:disabled{opacity:.5;cursor:wait}.ac-sw:focus-visible{outline:3px solid #2f6f4f;outline-offset:2px;border-radius:14px}',
    '.ac-notes{color:#7a7068;font-size:13.5px;margin-top:22px;max-width:90ch}',
    '.ac-warn{background:#fff1d6;color:#9a6a00;border-radius:10px;padding:10px 14px;margin:14px 0;font-weight:600}',
    '@media(max-width:760px){.ac-tiers{grid-template-columns:repeat(2,minmax(0,1fr))}.ac-tier{min-height:0!important}}'
  ].join('\n');
  document.head.appendChild(st);
};
ACESSOS.cnt = function () {
  const A = window.LEGNO_ACESSOS; const c = { u: 0, v: 0, d: 0, a: 0 }, ch = { u: 0, v: 0, d: 0 };
  A.linhas.forEach(function (l) { ['u', 'v', 'd', 'a'].forEach(function (p) { if (A.vale(l, p, ACESSOS._mapa)) c[p]++; }); ['u', 'v', 'd'].forEach(function (p) { if (A.mexivel(l, p) && A.vale(l, p, ACESSOS._mapa) !== !!l.pad[p]) ch[p]++; }); });
  return { c: c, ch: ch };
};
ACESSOS.render = function () {
  const A = window.LEGNO_ACESSOS;
  if (!A) return UI.errorBox('Falta o catálogo', 'O arquivo ../js/acessos-catalogo.js não carregou.');
  ACESSOS.css();
  const n = ACESSOS.cnt(), tot = A.linhas.length;
  const cls = { u: 'ac-t1', v: 'ac-t2', d: 'ac-t3', a: 'ac-t4' };
  const tiers = A.papeis.map(function (p) {
    return '<div class="ac-tier ' + cls[p.k] + '"><h2>' + UI.esc(p.nome) + '</h2><div class="who">' + UI.esc(p.det) + '</div><div class="n" id="ac-n-' + p.k + '">' + n.c[p.k] + '<small>de ' + tot + '</small></div>'
      + '<div class="ch" id="ac-ch-' + p.k + '">' + (p.k === 'a' ? 'sempre tudo' : (n.ch[p.k] ? n.ch[p.k] + ' mudança(s) do padrão' : 'no padrão')) + '</div></div>';
  }).join('');
  const chips = [['all', 'Tudo']].concat(A.secoes.map(function (s) { return [s.k, s.nome]; }))
    .map(function (c) { return '<button type="button" class="ac-chip" data-sec="' + c[0] + '" aria-pressed="' + (ACESSOS._sec === c[0]) + '">' + UI.esc(c[1]) + '</button>'; }).join('');
  return '<div class="ac">'
    + '<h1>Quem vê cada botão do portal</h1><p class="lead">Ligue ou desligue cada ferramenta por tipo de usuário. Vale pro portal no próximo login ou recarga da página. Admin sempre tem tudo.</p>'
    + (ACESSOS._sem386 ? '<div class="ac-warn">Falta rodar a migration 386 no Supabase. Até lá a tela mostra só o padrão e não grava.</div>' : '')
    + '<div class="ac-tiers">' + tiers + '</div>'
    + '<div class="ac-bar" id="ac-bar">' + chips + '<input class="ac-q" id="ac-q" type="search" placeholder="Buscar ferramenta…" value="' + UI.esc(ACESSOS._q) + '"></div>'
    + '<div class="ac-leg"><span><b class="ac-y">✓</b> fixo, tem</span><span><b class="ac-n">—</b> fixo, não tem</span><span><span class="ac-sw on"><i></i></span> liga e desliga</span><span>● laranja = mudado do padrão</span></div>'
    + '<table class="ac-m"><thead><tr><th>Ferramenta</th>' + A.papeis.map(function (p) { return '<th style="width:14%"><span class="cd" style="background:' + { u: '#d9c6ae', v: '#b98d5f', d: '#7a5230', a: '#2b1d12' }[p.k] + '"></span>' + UI.esc(p.nome) + '</th>'; }).join('') + '</tr></thead><tbody id="ac-tb"></tbody></table>'
    + '<p class="ac-notes"><b>Como funciona:</b> as linhas com interruptor dependem só do botão na tela, então dá pra travar e (nas marcadas "livre") também liberar. Onde aparece ✓ ou — sem interruptor, a regra mora no código ou no banco (preço, pagamento, liberação, essenciais do editor) e não muda por aqui. Vendedor = equipe de uma loja; Dealer = perfil de dono da loja (lojista).</p>'
    + '</div>';
};
ACESSOS.cell = function (l, p) {
  const A = window.LEGNO_ACESSOS;
  if (!A.mexivel(l, p) || ACESSOS._sem386) {
    const v = l.pad[p];
    return v === 1 ? '<span class="ac-y">✓</span>' : v ? '<span class="ac-p">' + UI.esc(String(v)) + '</span>' : '<span class="ac-n">—</span>';
  }
  const on = A.vale(l, p, ACESSOS._mapa), mud = on !== !!l.pad[p];
  return '<button type="button" class="ac-sw' + (on ? ' on' : '') + (mud ? ' mud' : '') + '" data-k="' + UI.esc(l.k) + '" data-p="' + p + '" aria-pressed="' + on + '" title="' + (on ? 'Liberado' : 'Travado') + (mud ? ' (mudado do padrão)' : '') + '"><i></i></button>';
};
ACESSOS.tabela = function () {
  const A = window.LEGNO_ACESSOS, q = ACESSOS._q.toLowerCase();
  const tb = document.getElementById('ac-tb'); if (!tb) return;
  tb.innerHTML = A.secoes.filter(function (s) { return ACESSOS._sec === 'all' || s.k === ACESSOS._sec; }).map(function (s) {
    const rows = A.linhas.filter(function (l) { return l.sec === s.k && (!q || (l.nome + ' ' + l.det).toLowerCase().indexOf(q) >= 0); });
    if (!rows.length) return '';
    return '<tr class="sec"><td colspan="5">' + UI.esc(s.nome) + '<small>' + rows.length + ' itens</small></td></tr>'
      + rows.map(function (l) { return '<tr><td class="f"><b>' + UI.esc(l.nome) + '</b>' + (l.det ? '<span>' + UI.esc(l.det) + '</span>' : '') + '</td>' + ['u', 'v', 'd', 'a'].map(function (p) { return '<td>' + ACESSOS.cell(l, p) + '</td>'; }).join('') + '</tr>'; }).join('');
  }).join('') || '<tr><td colspan="5" style="color:#7a7068;padding:24px">Nenhuma ferramenta com esse nome.</td></tr>';
};
ACESSOS.topo = function () {
  const n = ACESSOS.cnt();
  ['u', 'v', 'd', 'a'].forEach(function (p) {
    const e = document.getElementById('ac-n-' + p); if (e) e.firstChild.nodeValue = n.c[p];
    const c = document.getElementById('ac-ch-' + p); if (c && p !== 'a') c.textContent = n.ch[p] ? n.ch[p] + ' mudança(s) do padrão' : 'no padrão';
  });
};
ACESSOS.troca = async function (b) {
  const A = window.LEGNO_ACESSOS;
  const l = A.linhas.find(function (x) { return x.k === b.dataset.k; }); const p = b.dataset.p;
  if (!l) return;
  const novo = !A.vale(l, p, ACESSOS._mapa);
  b.disabled = true;
  const sb = DATA.sb();
  let r;
  if (novo === !!l.pad[p]) r = await sb.from('role_access').delete().eq('feature', l.k).eq('role', p);
  else r = await sb.from('role_access').upsert({ feature: l.k, role: p, allowed: novo, updated_at: new Date().toISOString() }, { onConflict: 'feature,role' });
  b.disabled = false;
  if (r.error) { window.alert('Não gravou: ' + r.error.message); return; }
  if (novo === !!l.pad[p]) delete ACESSOS._mapa[l.k + '|' + p]; else ACESSOS._mapa[l.k + '|' + p] = novo;
  b.outerHTML = ACESSOS.cell(l, p);
  ACESSOS.topo();
};
ACESSOS.after = function () {
  ACESSOS.tabela();
  const bar = document.getElementById('ac-bar');
  const root = document.querySelector('.ac');
  if (bar && root) {
    const set = function () { root.style.setProperty('--acbh', bar.offsetHeight + 'px'); };
    set(); if (window.ResizeObserver) { ACESSOS._ro && ACESSOS._ro.disconnect(); ACESSOS._ro = new ResizeObserver(set); ACESSOS._ro.observe(bar); }
  }
  if (!root) return;
  root.addEventListener('click', function (e) {
    const c = e.target.closest('.ac-chip');
    if (c) { ACESSOS._sec = c.dataset.sec; root.querySelectorAll('.ac-chip').forEach(function (x) { x.setAttribute('aria-pressed', x === c); }); ACESSOS.tabela(); return; }
    const s = e.target.closest('.ac-sw[data-k]'); if (s) ACESSOS.troca(s);
  });
  const q = document.getElementById('ac-q');
  if (q) q.addEventListener('input', function () { ACESSOS._q = q.value.trim(); ACESSOS.tabela(); });
};
