/* Portal aplica o MAPA DE ACESSOS (04/12/2026, migration 386).
 * Catálogo em js/acessos-catalogo.js; a fábrica liga/desliga em ERP › Administrativo › Acessos.
 * Travado  = CSS display:none!important nos seletores da linha (vale pra botão desenhado depois).
 * Liberado além do padrão (modo 'livre') = os ids da linha são mostrados à força,
 *   mesmo que o código antigo tenha escondido (ex.: botões de IA só de dealer).
 * Admin nunca é afetado. Sem a 386 rodada: nada muda (fica o padrão do código).
 * Papel: lojista = dealer, vendedor = vendedor, resto = usuário comum. */
(function () {
  const A = window.LEGNO_ACESSOS;
  if (!A || typeof supabaseClient === 'undefined') return;
  let forcar = [];          // ids que precisam ficar visíveis
  let obs = null;

  function css(txt) {
    let st = document.getElementById('lg-acessos-css');
    if (!st) { st = document.createElement('style'); st.id = 'lg-acessos-css'; document.head.appendChild(st); }
    st.textContent = txt;
  }
  function mostraForcados() {
    forcar.forEach((id) => { const b = document.getElementById(id); if (b && b.style.display === 'none') b.style.display = ''; });
  }
  async function papel() {
    const { data: s } = await supabaseClient.auth.getSession();
    const uid = s && s.session && s.session.user && s.session.user.id;
    if (!uid) return null;
    const adm = await supabaseClient.rpc('is_admin');
    if (!adm.error && adm.data === true) return 'a';
    const { data: p } = await supabaseClient.from('user_profiles').select('role').eq('user_id', uid).maybeSingle();
    const r = p && p.role;
    return r === 'lojista' ? 'd' : r === 'vendedor' ? 'v' : 'u';
  }
  async function aplica() {
    let p = null, mapa = {};
    try {
      p = await papel();
      if (p && p !== 'a') {
        const { data, error } = await supabaseClient.from('role_access').select('feature,allowed').eq('role', p);
        if (!error) (data || []).forEach((x) => { mapa[x.feature + '|' + p] = x.allowed; });
      }
    } catch (e) { p = null; }
    if (!p || p === 'a') { css(''); forcar = []; return; }
    const esconde = [];
    forcar = [];
    A.linhas.forEach((l) => {
      const ok = A.vale(l, p, mapa);
      if (!ok && l.sel) esconde.push(l.sel);
      if (ok && !l.pad[p] && l.modo === 'livre') forcar = forcar.concat(l.ids);
    });
    css(esconde.length ? esconde.join(',') + '{display:none!important}' : '');
    mostraForcados();
    if (forcar.length && !obs) {
      obs = new MutationObserver(mostraForcados);
      obs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'] });
    }
    window.LEGNO_ACESSO_PAPEL = p;
  }
  window.LegnoAcessos = { aplica };
  aplica();
  try { supabaseClient.auth.onAuthStateChange(() => setTimeout(aplica, 600)); } catch (e) { /* sem listener */ }
  // o código antigo esconde/mostra botões no login (alguns segundos depois): reaplica
  setTimeout(aplica, 3000);
})();
