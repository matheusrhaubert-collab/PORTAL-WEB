// ==========================================================================
// ORGANIZADORES DE GAVETA — botão novo na barra da aba Projetos, SÓ ADMIN
// (06/12, Matt: "coloca essa tela como uma aba dentro do nosso studio legno.
// um botao novo que abre essa tela, ele encontra as gavetas, o usuario
// seleciona a gaveta e comeca a configurar. so pro adm ver isso por enquanto")
//
//  - O botão só aparece com window.LEGNO_IS_ADMIN === true (rpc is_admin(), portal-26).
//  - Abre uma janela por cima do portal: à esquerda as GAVETAS do projeto
//    (achadas na cena 3D: peças que deslizam, ViewerProjectEdit.listDrawerGroups),
//    à direita a tela organizadores-gaveta.html num iframe (mesma origem).
//  - A medida INTERNA de cada gaveta sai das peças dela na cena: laterais
//    (finas em X), fundo (fino em Y), frente/traseira da caixa (finas em Z).
//    O usuário pode corrigir a medida na própria tela.
//  - Cada gaveta tem uma chave (projeto + módulo + nº da gaveta); a tela
//    salva o que foi montado nessa chave, então voltar na mesma gaveta abre
//    o que já estava feito.
//  - Textos pt/en/es aqui mesmo (mesmo padrão do portal-71).
// ==========================================================================
(function () {
  'use strict';
  if (window.__legnoOrganizadores) return;
  window.__legnoOrganizadores = true;

  const VERSAO = '202612131730';
  const TXT = {
    pt: { btn: 'Organizadores de gaveta', titulo: 'Organizadores de gaveta', gavetas: 'Gavetas do projeto', nenhuma: 'Nenhuma gaveta neste projeto. Coloque um módulo com gaveta (ou abra um projeto) e clique em Atualizar.', atualizar: 'Atualizar', fechar: 'Fechar', gaveta: 'Gaveta', escolha: 'Escolha uma gaveta à esquerda para começar.', interno: 'interno', semvista: 'Abra a vista 3D do projeto para eu encontrar as gavetas.' },
    en: { btn: 'Drawer organizers', titulo: 'Drawer organizers', gavetas: 'Project drawers', nenhuma: 'No drawers in this project. Add a cabinet with drawers (or open a project) and click Refresh.', atualizar: 'Refresh', fechar: 'Close', gaveta: 'Drawer', escolha: 'Pick a drawer on the left to start.', interno: 'inside', semvista: 'Open the project 3D view so I can find the drawers.' },
    es: { btn: 'Organizadores de cajón', titulo: 'Organizadores de cajón', gavetas: 'Cajones del proyecto', nenhuma: 'No hay cajones en este proyecto. Agregue un módulo con cajones (o abra un proyecto) y haga clic en Actualizar.', atualizar: 'Actualizar', fechar: 'Cerrar', gaveta: 'Cajón', escolha: 'Elija un cajón a la izquierda para empezar.', interno: 'interior', semvista: 'Abra la vista 3D del proyecto para encontrar los cajones.' }
  };
  const lang = () => { try { const l = (window.I18n && I18n.getLanguage && I18n.getLanguage()) || document.documentElement.lang || 'pt'; return TXT[String(l).slice(0, 2)] ? String(l).slice(0, 2) : 'pt'; } catch (e) { return 'pt'; } };
  const t = (k) => TXT[lang()][k] || TXT.pt[k];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------------- medida interna de uma gaveta, a partir das peças da cena ----------------
  // peça "dona" do mesh (sobe a árvore até achar o userData.pieceInfo que o viewer grava em cada peça)
  function donoPeca(o, raiz) {
    let x = o;
    while (x && x !== raiz.parent) { if (x.userData && x.userData.pieceInfo) return x; x = x.parent; }
    return null;
  }
  function materialDe(mesh) {
    const mm = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    // peça com vários materiais (face + borda com miolo MDP/MDF à mostra): pega o da FACE MAIOR,
    // senão vinha a textura do miolo (aquele fundo manchado amarelo) em vez da cor da chapa
    let m = mm[0];
    const g = mesh.geometry, pos = g && g.attributes && g.attributes.position;
    if (mm.length > 1 && pos && g.groups && g.groups.length) {
      const idx = g.index, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), area = {};
      g.groups.forEach((gr) => {
        for (let i = gr.start; i < gr.start + gr.count; i += 3) {
          const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
          a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
          area[gr.materialIndex] = (area[gr.materialIndex] || 0) + b.sub(a).cross(c.sub(a)).length() / 2;
        }
      });
      let best = -1;
      Object.keys(area).forEach((k) => { if (area[k] > best && mm[k]) { best = area[k]; m = mm[k]; } });
    } else m = mm.find((q) => q && (q.map || q.color)) || mm[0];
    if (!m) return null;
    const out = { cor: m.color ? '#' + m.color.getHexString() : null, textura: null };
    const img = m.map && m.map.image;
    if (img) {
      try {
        if (img.toDataURL) out.textura = img.toDataURL('image/jpeg', 0.85);        // textura desenhada (canvas)
        else if (img.currentSrc || img.src) out.textura = img.currentSrc || img.src; // imagem do catálogo
      } catch (e) { out.textura = img.currentSrc || img.src || null; }
    }
    return out;
  }
  function medirGaveta(group) {
    if (typeof THREE === 'undefined' || !group) return null;
    group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const caixas = [];
    group.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      // os organizadores que este arquivo coloca DENTRO da gaveta não entram na medida (senão a medida
      // mudava a cada volta, os blocos eram remontados mais pra trás e ficavam indo e voltando)
      for (let x = o; x && x !== group; x = x.parent) if (x.userData && x.userData.__ehOrganizador) return;
      // só peças de verdade da CAIXA da gaveta: fora frente/fachada, puxador e decoração
      const dono = donoPeca(o, group);
      if (!dono || dono.userData.isFrontPiece || dono.userData.isDecorPiece) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const b = o.geometry.boundingBox.clone().applyMatrix4(m);
      const s = new THREE.Vector3(); b.getSize(s);
      if (s.x > 0 && s.y > 0 && s.z > 0) caixas.push({ b, s, mesh: o, info: dono.userData.pieceInfo });
    });
    if (!caixas.length) return null;
    const tudo = new THREE.Box3(); caixas.forEach((c) => tudo.union(c.b));
    const T = tudo.getSize(new THREE.Vector3()), C = tudo.getCenter(new THREE.Vector3());
    const FINO = 0.03; // 30 mm (unidade da cena = metro)
    if (T.z < 0.05 || T.x < 0.06) return null;   // só a frente desliza: não é caixa de gaveta
    const lat = caixas.filter((c) => c.s.x < FINO && c.s.y > FINO && c.s.z > FINO);
    const fun = caixas.filter((c) => c.s.y < FINO && c.s.x > FINO && c.s.z > FINO);
    const fz = caixas.filter((c) => c.s.z < FINO && c.s.x > FINO && c.s.y > FINO);
    let xi0 = tudo.min.x, xi1 = tudo.max.x, yi0 = tudo.min.y, yi1 = tudo.max.y, zi0 = tudo.min.z, zi1 = tudo.max.z;
    const cen = (c) => c.b.getCenter(new THREE.Vector3());
    const esq = lat.filter((c) => cen(c).x < C.x), dir = lat.filter((c) => cen(c).x >= C.x);
    if (esq.length) xi0 = Math.max(...esq.map((c) => c.b.max.x));
    if (dir.length) xi1 = Math.min(...dir.map((c) => c.b.min.x));
    let fundo = null;
    if (fun.length) { fundo = fun.reduce((a, c) => (c.s.x * c.s.z > a.s.x * a.s.z ? c : a)); yi0 = fundo.b.max.y; }
    if (lat.length) yi1 = Math.max(...lat.map((c) => c.b.max.y));
    const tras = fz.filter((c) => cen(c).z < C.z), fre = fz.filter((c) => cen(c).z >= C.z);
    if (tras.length) zi0 = Math.max(...tras.map((c) => c.b.max.z));
    if (fre.length) zi1 = Math.min(...fre.map((c) => c.b.min.z));
    let W = (xi1 - xi0) * 1000, D = (zi1 - zi0) * 1000, H = (yi1 - yi0) * 1000;
    const exato = lat.length >= 2 && fz.length >= 1 && !!fundo;
    if (!lat.length) W = T.x * 1000 - 30;
    if (!fz.length) D = T.z * 1000 - 30;
    if (!fundo || !lat.length) H = T.y * 1000 - 15;
    if (!(W > 30 && D > 30 && H > 10)) return null;
    // COR / MATERIAL: o da lateral (cai pro fundo); nome da cor vem do catálogo (pieceInfo.color_name)
    const ref = lat[0] || fundo || caixas[0];
    const mat = materialDe(ref.mesh) || {};
    mat.nome = (ref.info && ref.info.color_name) || null;
    const matFundo = fundo ? Object.assign(materialDe(fundo.mesh) || {}, { nome: fundo.info && fundo.info.color_name }) : null;
    const r1 = (v) => Math.round(v * 10) / 10;
    return { W: r1(W), D: r1(D), H: r1(H), exato, mat, matFundo, ori: { x: xi0, y: yi0, zFrente: zi1, zFundo: zi0 } };
  }

  function listarGavetas() {
    const v = (typeof ViewerProjectEdit !== 'undefined' && ViewerProjectEdit) ? ViewerProjectEdit : null;
    if (!v || typeof v.listDrawerGroups !== 'function') return null;
    const slots = (typeof projectSlots !== 'undefined' && Array.isArray(projectSlots)) ? projectSlots : [];
    const porSlot = new Map();
    v.listDrawerGroups().forEach((d) => {
      const med = medirGaveta(d.group);
      if (!med) return;
      if (!porSlot.has(d.slotId)) porSlot.set(d.slotId, []);
      d.group.updateMatrixWorld(true);
      const y = new THREE.Vector3().setFromMatrixPosition(d.group.matrixWorld).y;
      porSlot.get(d.slotId).push({ ...med, y, group: d.group });
    });
    const proj = (typeof loadedProjectFavorite !== 'undefined' && loadedProjectFavorite && loadedProjectFavorite.id) ? String(loadedProjectFavorite.id) : 'sem-projeto';
    const nomeProj = (typeof loadedProjectFavorite !== 'undefined' && loadedProjectFavorite && loadedProjectFavorite.name) ? loadedProjectFavorite.name : '';
    const out = [];
    porSlot.forEach((lista, slotId) => {
      lista.sort((a, b) => b.y - a.y); // de cima pra baixo
      const slot = slots.find((s) => s.id === slotId) || {};
      const nomeMod = (slot.module && (slot.module.name || slot.module.reference)) || ('#' + slotId);
      lista.forEach((g, i) => out.push({
        chave: proj + ':' + slotId + ':' + (i + 1),
        rotulo: nomeMod + ' — ' + t('gaveta') + ' ' + (i + 1) + (lista.length > 1 ? '/' + lista.length : ''),
        nomeProj, W: g.W, D: g.D, H: g.H, exato: g.exato, mat: g.mat, matFundo: g.matFundo, group: g.group, ori: g.ori
      }));
    });
    return out;
  }

  // ---------------- ORGANIZADORES DENTRO DA GAVETA, NO 3D DO PROJETO (06/12) ----------------
  // Matt: "quero ver os divisores nas gavetas". O que foi montado na tela (salvo por gaveta, chave
  // projeto:módulo:nº) vira 3D dentro do GRUPO da própria gaveta — então abre e fecha junto com ela.
  // A cena é remontada a cada mudança do projeto: confere de tempos em tempos e recoloca.
  const K_PROJ = 'legno_org_projetos_v1', K_CFG = 'legno_org_cfg_v5';
  const CFG_PADRAO = { folga: 0.6, parede: 1.6, fundo: 1.0, raio: 4, camada: 0.2 };
  let carregandoCore = false;
  function garanteCore() {
    if (window.OrgCore) return true;
    if (!carregandoCore) {
      carregandoCore = true;
      const sc = document.createElement('script'); sc.src = 'js/organizadores-core.js?v=' + VERSAO; document.head.appendChild(sc);
    }
    return false;
  }
  function lerJSON(k) { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } }
  function montarOrganizadores(est, cfg) {
    const C = window.OrgCore, TH = THREE;
    const raiz = new TH.Group(); raiz.name = 'organizadores'; raiz.userData.__ehOrganizador = true;
    const dentro = new TH.Group(); dentro.rotation.x = -Math.PI / 2; raiz.add(dentro);   // mm da tela -> eixos da gaveta
    raiz.scale.setScalar(0.001);                                                        // cena em metro
    const D = (+est.gD || 0) * (est.unid === 'pol' ? 25.4 : 1);
    (est.blocos || []).forEach((b) => {
      try {
        const p = C.blocoParams({ ...b, textura: b.textura || 'liso', direcao: b.direcao || 'profundidade' }, cfg);
        const m = C.meshOrganizador(p);
        const mesh = new TH.Mesh(C.geometriaComUV(TH, m), C.materialFilamento(TH, false));
        mesh.position.set(b.x + cfg.folga / 2, D - b.y - b.d + cfg.folga / 2, 0);
        mesh.castShadow = true; mesh.receiveShadow = true;
        dentro.add(mesh);
        const ar = C.arestas(TH, mesh.geometry); ar.position.copy(mesh.position); dentro.add(ar);   // linhas cinzas
        if (b.tipo === 'vinho' && C.garrafasVinho) { const gv = C.garrafasVinho(TH, p); gv.position.copy(mesh.position); dentro.add(gv); }
        if (C.decoracao) { const dc = C.decoracao(TH, p); if (dc) { dc.position.copy(mesh.position); dentro.add(dc); } }   // closet (13/12)
        if (m.tapete) { const tp = new TH.Mesh(C.geometriaComUV(TH, m.tapete), new TH.MeshLambertMaterial({ color: m.corTapete || 0x3b3b3e })); tp.position.copy(mesh.position); dentro.add(tp); }   // tapete TPU (13/12)
        if (b.tipo === 'temperos' && C.potesTemperos) {                                             // os próprios potes
          const pt = C.potesTemperos(TH, p, false); pt.position.copy(mesh.position); dentro.add(pt);
        }
      } catch (e) { /* bloco com problema não derruba a cena */ }
    });
    return raiz;
  }
  function aplicarNoProjeto() {
    if (typeof THREE === 'undefined' || !garanteCore()) return;
    const lst = listarGavetas(); if (!lst) return;
    const salvos = lerJSON(K_PROJ), cfg = Object.assign({}, CFG_PADRAO, lerJSON(K_CFG), { parede: 1.6 });   // parede fixa 1,6 (08/12)
    lst.forEach((g) => {
      const est = salvos[g.chave], grp = g.group;
      const sig = est ? (est.quando || '') + '|' + (est.blocos || []).length + '|' + [g.ori.x, g.ori.y, g.ori.zFrente].map((v) => Math.round(v * 1000)).join(',') : '';
      if (grp.userData.__orgSig === sig) return;
      if (grp.userData.__orgObj) { grp.remove(grp.userData.__orgObj); grp.userData.__orgObj.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); grp.userData.__orgObj = null; }
      grp.userData.__orgSig = sig;
      if (!est || !(est.blocos || []).length) return;
      const obj = montarOrganizadores(est, cfg);
      // origem = canto esquerdo/frente da parte de DENTRO da gaveta, em cima do fundo
      // sobe 3 mm acima do fundo: no 3D do projeto (cena em metro) 1 mm de piso do organizador
      // brigava com o fundo da gaveta e a madeira aparecia por baixo dos blocos
      obj.position.set(g.ori.x, g.ori.y + 0.003, g.ori.zFrente);
      grp.add(obj); grp.userData.__orgObj = obj;
    });
  }
  setInterval(() => { try { if (window.LEGNO_IS_ADMIN === true) aplicarNoProjeto(); } catch (e) { /* cena ainda montando */ } }, 1500);

  // ---------------- janela ----------------
  let overlay = null, frame = null, frameOk = false, fila = null, escolhida = null;
  function enviar(msg) {
    if (frameOk && frame && frame.contentWindow) frame.contentWindow.postMessage(msg, '*');
    else fila = msg;
  }
  function pintarLista() {
    const box = overlay.querySelector('#org-lista');
    const lst = listarGavetas();
    if (lst === null) { box.innerHTML = '<p class="org-vazio">' + esc(t('semvista')) + '</p>'; return; }
    if (!lst.length) { box.innerHTML = '<p class="org-vazio">' + esc(t('nenhuma')) + '</p>'; return; }
    box.innerHTML = lst.map((g, i) => '<button type="button" class="org-gav' + (escolhida === g.chave ? ' on' : '') + '" data-i="' + i + '">'
      + '<b>' + esc(g.rotulo) + '</b><span>' + g.W + ' × ' + g.D + ' × ' + g.H + ' mm ' + esc(t('interno')) + (g.exato ? '' : ' ≈') + '</span>'
      + (g.mat && (g.mat.nome || g.mat.cor) ? '<span class="org-mat"><i style="background:' + esc(g.mat.cor || '#ccc') + (g.mat.textura && /^(data:|https?:)/.test(g.mat.textura) ? ';background-image:url(' + esc(g.mat.textura) + ');background-size:cover' : '') + '"></i>' + esc(g.mat.nome || '') + '</span>' : '')
      + '</button>').join('');
    box.onclick = (e) => {
      const b = e.target.closest('.org-gav'); if (!b) return;
      const g = lst[+b.dataset.i]; escolhida = g.chave;
      box.querySelectorAll('.org-gav').forEach((x) => x.classList.toggle('on', x === b));
      overlay.querySelector('#org-dica').style.display = 'none';
      enviar({ tipo: 'legno-gaveta', chave: g.chave, nome: (g.nomeProj ? g.nomeProj + ' · ' : '') + g.rotulo, W: g.W, D: g.D, H: g.H, exato: g.exato, mat: g.mat, matFundo: g.matFundo });
    };
  }
  function abrir() {
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'org-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.innerHTML = '<style>'
        + '#org-overlay{position:fixed;inset:0;z-index:2147483000;background:rgba(20,18,16,.55);display:flex;flex-direction:column;padding:12px;box-sizing:border-box;font-family:inherit}'
        + '#org-overlay .org-bar{display:flex;align-items:center;gap:8px;margin-bottom:8px;color:#fff}'
        + '#org-overlay .org-bar h2{flex:1;margin:0;font-size:16px;font-weight:600}'
        + '#org-overlay .org-bar button{border:1px solid rgba(255,255,255,.45);background:transparent;color:#fff;border-radius:6px;padding:6px 12px;cursor:pointer;font:inherit;font-size:13px}'
        + '#org-overlay .org-bar button.org-x{background:#fff;color:#1f1d1a;border:0;font-weight:600}'
        + '#org-overlay .org-corpo{flex:1;display:flex;gap:10px;min-height:0}'
        + '#org-overlay .org-lado{width:270px;flex:none;background:#fff;border-radius:12px;padding:12px;overflow:auto}'
        + '#org-overlay .org-lado h3{margin:0 0 8px;font-size:14px}'
        + '#org-overlay .org-gav{display:block;width:100%;text-align:left;border:1px solid #e3ded5;background:#faf8f4;border-radius:8px;padding:9px 10px;margin-bottom:6px;cursor:pointer;font:inherit;color:#1f1d1a}'
        + '#org-overlay .org-gav b{display:block;font-size:13px}#org-overlay .org-gav span{font-size:12px;color:#6b6f76}'
        + '#org-overlay .org-gav.on{border-color:#f06a1d;box-shadow:0 0 0 2px #f06a1d inset;background:#fff}'
        + '#org-overlay .org-vazio{font-size:13px;color:#6b6f76}'
        + '#org-overlay .org-mat{display:flex!important;align-items:center;gap:6px;margin-top:4px}#org-overlay .org-mat i{width:16px;height:16px;border-radius:4px;border:1px solid #d8d2c8;flex:none}'
        + '#org-overlay .org-tela{flex:1;position:relative;min-width:0}'
        + '#org-overlay iframe{width:100%;height:100%;border:0;border-radius:12px;background:#f4f1ec}'
        + '#org-overlay #org-dica{position:absolute;left:50%;top:14px;transform:translateX(-50%);background:#1f1d1a;color:#fff;padding:8px 14px;border-radius:8px;font-size:13px}'
        + '@media(max-width:800px){#org-overlay .org-corpo{flex-direction:column}#org-overlay .org-lado{width:auto;max-height:30vh}}'
        + '</style>'
        + '<div class="org-bar"><h2 id="org-tit"></h2><button type="button" id="org-atu"></button><button type="button" class="org-x" id="org-fechar"></button></div>'
        + '<div class="org-corpo"><div class="org-lado"><h3 id="org-gtit"></h3><div id="org-lista"></div></div>'
        + '<div class="org-tela"><iframe id="org-frame" title="Organizadores"></iframe><div id="org-dica"></div></div></div>';
      document.body.appendChild(overlay);
      frame = overlay.querySelector('#org-frame');
      frame.addEventListener('load', () => { frameOk = true; if (fila) { const m = fila; fila = null; enviar(m); } });
      frame.src = 'organizadores-gaveta.html?embed=1&v=' + VERSAO;
      overlay.querySelector('#org-fechar').onclick = () => { overlay.style.display = 'none'; };
      overlay.querySelector('#org-atu').onclick = pintarLista;
      document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && overlay && overlay.style.display !== 'none') overlay.style.display = 'none'; });
    }
    overlay.querySelector('#org-tit').textContent = t('titulo');
    overlay.querySelector('#org-gtit').textContent = t('gavetas');
    overlay.querySelector('#org-atu').textContent = t('atualizar');
    overlay.querySelector('#org-fechar').textContent = t('fechar');
    const dica = overlay.querySelector('#org-dica');
    dica.textContent = t('escolha'); dica.style.display = escolhida ? 'none' : '';
    overlay.style.display = 'flex';
    pintarLista();
  }

  // ---------------- botão na barra da aba Projetos (só admin) ----------------
  function criarBotao() {
    if (document.getElementById('po-proj-tb-org-btn')) return;
    const ref = document.getElementById('po-proj-tb-drawers-btn');
    if (!ref || !ref.parentNode) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'po-proj-tb-org-btn';
    b.className = 'po-tb-icon-card po-tb-icon-only po-tb-so-icone';
    b.title = t('btn'); b.setAttribute('aria-label', t('btn'));
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">'
      + '<rect x="3" y="6" width="18" height="13" rx="1.5"/><path d="M10 6v13M3 12.5h7M14 10h4v6h-4z"/></svg>';
    b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); abrir(); });
    ref.parentNode.insertBefore(b, ref.nextSibling);
  }
  function removerBotao() { const b = document.getElementById('po-proj-tb-org-btn'); if (b) b.remove(); }
  setInterval(() => {
    try { if (window.LEGNO_IS_ADMIN === true) criarBotao(); else removerBotao(); } catch (e) { /* aba ainda não carregou */ }
  }, 1500);
  window.legnoAbrirOrganizadores = abrir;
})();
