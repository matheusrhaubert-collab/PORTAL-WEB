// portal-09-projetos-final.js — parte 9/9 (ÚLTIMO — tem que ser o ÚLTIMO
// <script> a carregar) de js/portal.js (ver portal-01-core-catalogo.js).
// Salvar projeto, favoritos de projeto, totais, geração de imagem por IA a
// partir de um Projeto, modal de login/logout, tooltip de peça — e, no fim
// do arquivo, o BOOT do portal inteiro ((async function init(){...})()):
// inicializa o Viewer3D e decide tela logada/deslogada. Só roda depois que
// TODOS os outros 8 arquivos já carregaram (é por isso que tem que ser o
// último <script> no portal.html).

// ==========================================================================
// SALVAR PROJETO NA BARRA DE AÇÕES (2026-08-16)
// ==========================================================================
// Matt: "aqui nao quero enviar direto pra ordem, quero salvar projeto
// primeiro". O "💾 Salvar projeto" existia só no painel lateral, longe do
// "Enviar pro pedido" — dava pra mandar pro pedido sem nunca ter salvo.
//
// DELEGA, não duplica: no clique ele aciona o botão real do painel. Toda a
// regra de "projeto novo x projeto carregado" (loadedProjectFavorite, nome,
// thumbnail, foto realista) mora lá e continua num lugar só — copiar a
// chamada aqui é como as telas de furação divergirem, erro que esta base já
// pagou caro.
//
// O RÓTULO SEGUE O ESTADO: com um projeto carregado ele vira "Salvar
// alterações", igual ao do painel. refreshProjectFavoriteButtons chama isto.
function syncProjToolbarSaveButton() {
  const barra = document.getElementById('po-proj-toolbar-save-btn');
  if (!barra) return;
  // Só o RÓTULO troca de texto (2026-09-02: o botão virou ícone 💾 + <span>,
  // pra poder encolher só pro ícone em tela estreita — ver
  // #po-proj-canvas-tools .po-tb-seg-btn span no CSS). Escrever em
  // barra.textContent como antes apagaria o ícone junto.
  const label = document.getElementById('po-proj-toolbar-save-label') || barra;
  const updateBtn = document.getElementById('po-proj-update-fav-btn');
  const editando = updateBtn && updateBtn.style.display !== 'none' && updateBtn.textContent;
  const texto = editando ? updateBtn.textContent : I18n.t('project.save_label');
  label.textContent = texto;
  // 2026-09-08: o botão virou só-ícone (texto do <span> escondido no CSS,
  // ver #po-proj-canvas-tools .po-tb-seg-plano .po-tb-seg-btn span) — sem
  // isto aqui o hover ficaria PRESO no title="Salvar projeto" estático do
  // HTML, mesmo depois de virar "Salvar alterações".
  barra.title = texto;
  barra.setAttribute('aria-label', texto);
}

function bindProjToolbarSaveButton() {
  const barra = document.getElementById('po-proj-toolbar-save-btn');
  if (!barra || barra.dataset.bound) return;
  barra.dataset.bound = '1';
  barra.addEventListener('click', () => {
    const updateBtn = document.getElementById('po-proj-update-fav-btn');
    // Projeto carregado da lista: "Salvar alterações" (atualiza o registro).
    // Projeto novo: "Salvar projeto" (cria). É a mesma escolha que ele faria
    // no painel, sem obrigá-lo a abrir o painel.
    if (updateBtn && updateBtn.style.display !== 'none') { updateBtn.click(); return; }
    const saveBtn = document.getElementById('po-proj-save-fav-btn');
    if (saveBtn) saveBtn.click();
  });
  syncProjToolbarSaveButton();
}

// Indicador PERSISTENTE de salvo/não salvo, ao lado do botão da barra de
// ferramentas (Matt, 2026-08-28: "deixa um verdinho dizendo que o projeto ta
// salvo, e se alterei alguma coisa sai o verde... pra eu saber se ta salvo ou
// nao"). Diferente de #po-proj-fav-status — aquele span é uma mensagem de
// alguns segundos que some sozinha (setTimeout) e é reaproveitado por vários
// fluxos (salvar projeto, salvar peça do Construtor...); este aqui fica
// ligado o tempo todo, refletindo `projectDirty` ao vivo, sem timeout nenhum.
//
// forceState opcional ('saving') pra cobrir a JANELA ASSÍNCRONA do próprio
// salvar (entre o clique e a resposta do banco) — sem isso o indicador
// ficaria mostrando "não salvo" (vazio) até a resposta chegar, mesmo com o
// salvamento já em andamento. Sem argumento, deriva o estado direto de
// projectDirty (o caso normal: toda mutação do projeto passa por
// markProjectDirty, ver portal-06a-projetos-canvas-core.js).
function refreshProjectSaveIndicator(forceState) {
  const el = document.getElementById('po-proj-save-indicator');
  if (!el) return;
  // "Salvo" só quando o editor está amarrado a um projeto gravado (10/11):
  // projeto importado por link/galeria abre sem vínculo e não está salvo.
  const amarrado = (typeof loadedProjectFavorite !== 'undefined') && loadedProjectFavorite && loadedProjectFavorite.id;
  const state = forceState || (((typeof projectDirty !== 'undefined' && projectDirty) || !amarrado) ? 'dirty' : 'saved');
  el.classList.remove('is-saved', 'is-saving');
  if (state === 'saving') {
    el.classList.add('is-saving');
    el.textContent = I18n.t('project.save_indicator_saving');
  } else if (state === 'saved') {
    el.classList.add('is-saved');
    el.textContent = I18n.t('project.save_indicator_saved');
  } else {
    el.textContent = ''; // 'dirty' — nada a mostrar, é o próprio sumiço do verde que avisa
  }
}

// NOME DO PROJETO NA TELA (02/11, Matt: "quero que aqui na tela do projeto
// mesmo no canto superior esquerdo mostre o nome do projeto"). Mostra
// "pasta › nome" quando o projeto tem pasta. Chamado daqui e do começo de
// renderProjectCanvas (portal-06c) — este segundo pega os caminhos que zeram
// loadedProjectFavorite sem passar por refreshProjectFavoriteButtons.
function refreshProjectCanvasName() {
  const el = document.getElementById('po-proj-canvas-name');
  if (!el) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f = (typeof loadedProjectFavorite !== 'undefined') ? loadedProjectFavorite : null;
  let html, title;
  if (f && f.name) {
    const pasta = f.client_folder ? String(f.client_folder) : '';
    html = (pasta ? '<span class="po-proj-canvas-name-folder">' + esc(pasta) + ' ›</span> ' : '') + esc(f.name);
    title = (pasta ? pasta + ' › ' : '') + f.name;
  } else if (window.projectImportedName) {
    // projeto aberto por link/código de outro usuário (10/11): mostra o nome
    // do projeto original enquanto ainda não foi salvo
    const nao = I18n.t('project.name_import_unsaved');
    title = window.projectImportedName + ' ' + nao;
    html = esc(window.projectImportedName) + ' <span class="po-proj-canvas-name-unsaved">' + esc(nao) + '</span>';
  } else {
    title = I18n.t('project.name_unsaved');
    html = '<span class="po-proj-canvas-name-unsaved">' + esc(title) + '</span>';
  }
  if (el.innerHTML !== html) { el.innerHTML = html; el.title = title; }
}
document.addEventListener('po:lang-changed', () => { try { refreshProjectCanvasName(); } catch (e) {} });

function refreshProjectFavoriteButtons() {
  refreshProjectCanvasName();
  const updateBtn = document.getElementById('po-proj-update-fav-btn');
  // Grade de fotos realistas salvas (migration 077) segue o projeto
  // "amarrado" na tela — mesmos 3 pontos que chamam esta função (salvou
  // novo, restaurou da lista, excluiu o carregado) precisam recarregar.
  refreshProjectPhotorealGallery();
  if (!updateBtn) return;
  if (loadedProjectFavorite) {
    updateBtn.textContent = I18n.t('fav.update_btn', { name: loadedProjectFavorite.name });
    updateBtn.style.display = 'inline-block';
  } else {
    updateBtn.style.display = 'none';
  }
  syncProjToolbarSaveButton();
}

// Miniatura do PROJETO INTEIRO (todas as paredes juntas), pra mostrar na
// lista "Meus Projetos" (pedido do usuário 2026-08-02: "preciso o 3d...
// quadrado para cada pedido" — hoje só existe thumbnail POR MÓDULO dentro de
// slots, não do projeto todo). Mesma técnica de
// generateAiPreviewForProjectGallery/publishProjectToGallery:
// renderProjectForAiSnapshot() monta uma cena "limpa" (sem cotas/ambiente
// decorativo) e funciona mesmo com o canvas #po-proj-3d-canvas escondido
// (display:none não impede o WebGL de renderizar pro buffer — só afeta o
// que aparece na tela; ver comentário de fallback de tamanho em
// viewer3d_composition.js/init). SEMPRE restaura a cena normal depois
// (generateProject3D()), mesmo em erro — nunca deixa o "Visualizar 3D" da
// sessão do usuário mostrando a versão "limpa" por engano.
async function captureProjectThumbnail() {
  if (!projectSlots.length) return null;
  const usedCleanScene = renderProjectForAiSnapshot();
  try {
    if (!ViewerProject || !ViewerProject.snapshot) return null;
    const snapshotOptions = getProjectWallCount() > 1 ? { angle: 'corner' } : { frontal: true };
    const raw = ViewerProject.snapshot(snapshotOptions);
    return raw ? await trimTransparentPng(raw) : null;
  } catch (e) {
    return null; // sem miniatura nunca deve travar o "Salvar"
  } finally {
    if (usedCleanScene) generateProject3D();
  }
}

// Trava de reentrância do salvar (BUG corrigido 2026-08-08, relato do usuário:
// "coloquei gerar imagem realista sem salvar, ele pediu pra salvar 2x, gerou 2
// projetos iguais"). Salvar é uma sequência LONGA e assíncrona — captura da
// miniatura 3D + cálculo do valor + insert — com um prompt() de nome no meio.
// Qualquer segundo disparo nessa janela (toque duplicado no iPad, clique
// impaciente, ou um segundo caminho de código chamando a mesma função) entrava
// em paralelo, cada um com seu prompt, e cada um fazia o SEU insert: dois
// projetos idênticos no banco. A trava é global (e não só um `disabled` no
// botão) porque a função tem mais de um chamador — o botão Salvar, o botão
// Atualizar e o fluxo da foto realista.
let projectSaveInFlight = false;

// opts (01/10, "Projeto a partir de PDF"): { name, clientFolder } — salva
// sem prompt, já com nome e pasta do cliente final. Devolve o id salvo
// (null se não salvou); com opts, erro de gravação é RELANÇADO pro lote saber.
async function saveProjectFavorite(overwriteId, opts) {
  if (projectSaveInFlight) return null;
  projectSaveInFlight = true;
  // JANELA "SALVANDO…" (24/11, Matt: "uma janela com salvando em andamento e
  // quando tiver salvo fechar, e congelar tudo antes, só pra garantir que o
  // processo foi concluído"). Trava a tela inteira até o banco responder.
  // Lotes (opts: PDF, enviar pasta…) têm o próprio aviso — não abre aqui.
  const janela = !opts;
  if (janela) projSaveVeu('saving');
  let id = null;
  try {
    id = await saveProjectFavoriteInner(overwriteId, opts);
    // Central desatualizada (28/11, Matt: "não subiu projeto que eu salvei"):
    // ela relê a lista na próxima vez que abrir (cuShow).
    if (id) window.LEGNO_CENTRAL_SUJA = true;
    return id;
  } finally {
    projectSaveInFlight = false;
    if (janela) {
      const ok = !!id && !projectDirty;
      if (ok) { projSaveVeu('saved'); setTimeout(() => projSaveVeu(null), 700); }
      else projSaveVeu(null); // cancelou ou deu erro: a mensagem de erro fica na tela
    }
  }
}

// Véu do salvar: estado 'saving' (rodinha), 'saved' (✓), 'hidden' (some por
// um instante — ex.: a janela de escolher loja do admin precisa de clique) e
// null (fecha). Bloqueia clique, roda do mouse e teclado enquanto aberto.
function projSaveVeu(estado) {
  let v = document.getElementById('po-save-veu');
  if (!estado) { if (v) v.remove(); return; }
  if (!v) {
    v = document.createElement('div');
    v.id = 'po-save-veu';
    v.setAttribute('role', 'alertdialog');
    v.style.cssText = 'position:fixed;inset:0;z-index:3000;background:rgba(20,20,20,.45);display:flex;align-items:center;justify-content:center;cursor:wait;';
    v.innerHTML = '<div style="background:#fff;color:#222;border-radius:12px;padding:22px 30px;min-width:260px;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.3);font:15px/1.4 system-ui,sans-serif">'
      + '<div class="psv-ico" style="width:34px;height:34px;margin:0 auto 10px;border:4px solid #ddd;border-top-color:#2f6f4f;border-radius:50%;animation:psvGira .8s linear infinite"></div>'
      + '<div class="psv-txt" style="font-weight:600"></div>'
      + '<div class="psv-sub" style="font-size:12px;color:#777;margin-top:4px"></div></div>'
      + '<style>@keyframes psvGira{to{transform:rotate(360deg)}}</style>';
    ['pointerdown', 'mousedown', 'click', 'dblclick', 'wheel', 'contextmenu', 'touchstart'].forEach((t) => v.addEventListener(t, (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false }));
    document.body.appendChild(v);
  }
  const T = (k, d) => { try { const r = I18n.t(k); return r && r !== k ? r : d; } catch (e) { return d; } };
  v.style.display = estado === 'hidden' ? 'none' : 'flex';
  const ico = v.querySelector('.psv-ico');
  if (estado === 'saved') {
    ico.style.animation = 'none'; ico.style.border = '4px solid #2f6f4f';
    ico.innerHTML = '<span style="display:block;line-height:26px;color:#2f6f4f;font-weight:700;font-size:20px">✓</span>';
    v.querySelector('.psv-txt').textContent = T('project.save_veu_done', 'Projeto salvo');
    v.querySelector('.psv-sub').textContent = '';
  } else {
    ico.style.animation = ''; ico.style.border = '4px solid #ddd'; ico.style.borderTopColor = '#2f6f4f'; ico.innerHTML = '';
    v.querySelector('.psv-txt').textContent = T('project.save_veu_saving', 'Salvando o projeto…');
    v.querySelector('.psv-sub').textContent = T('project.save_veu_wait', 'Não feche nem recarregue a página.');
  }
}
// teclado travado enquanto salva (Delete, Ctrl+Z, atalhos do editor…)
document.addEventListener('keydown', (e) => {
  const v = document.getElementById('po-save-veu');
  if (v && v.style.display !== 'none') { e.preventDefault(); e.stopPropagation(); }
}, true);

async function saveProjectFavoriteInner(overwriteId, opts) {
  const statusEl = document.getElementById('po-proj-fav-status');
  const errorEl = document.getElementById('po-proj-error');
  errorEl.style.display = 'none';
  statusEl.textContent = '';
  if (!currentUser) {
    errorEl.textContent = I18n.t('fav.need_login');
    errorEl.style.display = 'block';
    return;
  }
  if (projectSlots.length === 0) {
    errorEl.textContent = I18n.t('project.need_slots');
    errorEl.style.display = 'block';
    return;
  }
  refreshProjectSaveIndicator('saving');
  try {
    // wall_width_mm (coluna antiga, só 1 número) continua gravada com a
    // largura da parede 'main' pra qualquer projeto salvo antes desta
    // funcionalidade que ainda dependa dela — wall_shape/wall_widths_mm
    // (migration 058) é quem manda de verdade a partir de agora.
    const mainWidthMm = getProjectWallWidthMm(Math.max(getProjectWallRoles().indexOf('main'), 0));
    // Miniatura automática (ver captureProjectThumbnail acima) — só entra no
    // payload se REALMENTE capturou algo; se falhar (sem 3D disponível etc.),
    // não sobrescreve com null uma miniatura boa que já estava salva.
    const thumbnailDataUrl = await captureProjectThumbnail();
    // Valor cacheado (migration 076) — calculado AGORA, no salvar, pra o
    // card de "Meus Projetos" mostrar direto sem recalcular a lista toda
    // (pedido do usuário 2026-08-03). skipped>0 → não grava (valor parcial
    // fixo seria mentira; card recalcula em background até resolver).
    // Se a migration 076 ainda não rodou, o update/insert com a coluna
    // falharia e DERRUBARIA o salvar inteiro — por isso o retry sem a
    // coluna no catch mais abaixo.
    const slotsPayload = serializeProjectSlots();
    let cachedValueUsd = null;
    try {
      cachedValueUsd = await computeOpenProjectLiveTotal();
    } catch (e) { /* sem cache — card recalcula em background */ }
    const basePayload = {
      slots: slotsPayload,
      wall_width_mm: mainWidthMm,
      wall_shape: projectWallShape,
      wall_widths_mm: projectWallWidthsMm,
      // Paredes desenhadas (2026-08-13). Vai junto com as antigas de propósito:
      // projeto salvo no modelo velho continua abrindo pelo caminho de sempre,
      // e projeto novo ignora as duas de cima. Cabe no jsonb que já existe.
      wall_segments: projectWallSegments.length ? projectWallSegments : null,
      ...(thumbnailDataUrl ? { thumbnail_data_url: thumbnailDataUrl } : {}),
      ...(cachedValueUsd !== null ? { cached_value_usd: cachedValueUsd } : {})
    };
    // Roda a operação; se falhar POR CAUSA de uma coluna que ainda não existe
    // no banco (migration pendente), TIRA essa coluna do payload e tenta de
    // novo — uma por vez, até passar. Salvar projeto nunca pode quebrar por
    // causa de um campo acessório: o essencial (slots + paredes) tem que ir
    // pro banco mesmo com o schema atrasado. Era só cached_value_usd
    // (migration 076); em 2026-08-14 o wall_segments (migration 100) caiu no
    // mesmo buraco e derrubou o salvar inteiro com "Could not find the
    // 'wall_segments' column of 'user_projects' in the schema cache"
    // (PGRST204) — daí a lista, em vez de um if por coluna.
    // Pasta do cliente final (migration 184) — só vai no payload quando quem
    // chama manda uma; sem a migration, o fallback abaixo tira a coluna.
    if (opts && opts.clientFolder) basePayload.client_folder = String(opts.clientFolder).trim().slice(0, 80);
    // Dados do cliente final (migration 199, ver portal-15-dados-cliente.js) —
    // vai sempre (null limpa o que estava salvo).
    if (typeof getProjectClientInfo === 'function') basePayload.client_info = getProjectClientInfo();
    // Piso do ambiente (migration 221, js/portal-28-piso.js) — vai sempre.
    if (typeof getProjectFloorForSave === 'function') basePayload.floor_texture = getProjectFloorForSave();
    // Geometria da parede (migration 222, js/portal-29-geometria.js).
    if (typeof getProjectGeometriaForSave === 'function') basePayload.geometria = getProjectGeometriaForSave();
    // Bancada de pedra (migration 223, js/portal-30-bancada.js).
    if (typeof getProjectBancadaForSave === 'function') basePayload.bancada = getProjectBancadaForSave();
    // Loja + PO do projeto (migration 310, js/portal-44-central-plus.js) — 20/11,
    // Matt: "administrador não pode fazer projeto, sempre que eu fizer preciso
    // ligar esse projeto a uma loja... já no salvar, selecionar a loja e colocar
    // Nome da PO". Só pergunta pro admin e só enquanto o projeto não tem loja;
    // pros outros devolve null (o banco põe a empresa de quem criou). false =
    // cancelou: não salva.
    // PROJETO NOVO (05/12): uma janela só com nome do projeto (ambiente),
    // pasta (cliente/obra) e — admin — loja + PO. Ver cxSaveNewDialog (portal-44).
    let novoDlg = null;
    if (!overwriteId && !opts && typeof cxSaveNewDialog === 'function') {
      if (document.getElementById('po-save-veu')) projSaveVeu('hidden');
      novoDlg = await cxSaveNewDialog(window.projectImportedName || I18n.t('project.default_name'));
      if (novoDlg === false) { refreshProjectSaveIndicator(); return null; }
      projSaveVeu('saving');
      if (novoDlg.client_folder) basePayload.client_folder = String(novoDlg.client_folder).slice(0, 80);
      if (novoDlg.account_id) { basePayload.account_id = novoDlg.account_id; basePayload.po_name = novoDlg.po_name; }
    } else if (typeof getProjectStoreForSave === 'function') {
      if (document.getElementById('po-save-veu')) projSaveVeu('hidden'); // a janela da loja precisa de clique
      const lojaPo = await getProjectStoreForSave({ projectId: overwriteId || null });
      if (!opts && lojaPo !== false) projSaveVeu('saving');
      if (lojaPo === false) return null;
      if (lojaPo) Object.assign(basePayload, lojaPo);
    }
    const OPTIONAL_COLUMNS = ['wall_segments', 'cached_value_usd', 'thumbnail_data_url', 'client_folder', 'client_info', 'floor_texture', 'geometria', 'bancada', 'account_id', 'po_name'];
    const runWithCacheFallback = async (op) => {
      let payload = basePayload;
      let res = await op(payload);
      for (let i = 0; i < OPTIONAL_COLUMNS.length; i++) {
        if (!res.error) break;
        const msg = res.error.message || '';
        const missing = OPTIONAL_COLUMNS.find((c) => (c in payload) && msg.includes(c));
        if (!missing) break;
        payload = { ...payload };
        delete payload[missing];
        res = await op(payload);
      }
      return res;
    };
    if (overwriteId) {
      // .select('id') no UPDATE não é decoração: sem ele, o Supabase devolve
      // {error: null} mesmo quando o RLS bloqueia a linha (auth.uid() !=
      // client_user_id — ex.: login trocado no meio da sessão, ou o projeto
      // pertence a outra conta) e ZERO linhas são gravadas. O código antigo só
      // checava `error`, então mostrava "atualizado" com a atualização
      // silenciosamente descartada — exatamente o "salvei mas não salvou"
      // (Matt, 2026-09-14). Com `.select()`, `data` vem vazio quando nenhuma
      // linha bateu no RLS, e isso vira erro visível em vez de sumir calado.
      // CONFLITO (24/11, caso joackim): o projeto foi salvo DEPOIS que esta tela
      // abriu (outra aba, outro login, outro aparelho, ou versão velha na tela).
      // Antes, salvar sobrescrevia calado e a outra versão sumia. Agora pergunta.
      const lf = (loadedProjectFavorite && loadedProjectFavorite.id === overwriteId) ? loadedProjectFavorite : null;
      if (!opts && lf && lf.updated_at) {
        try {
          const { data: atual } = await supabaseClient.from('user_projects').select('updated_at').eq('id', overwriteId).maybeSingle();
          const tBanco = atual && atual.updated_at ? Date.parse(atual.updated_at) : 0;
          const tTela = Date.parse(lf.updated_at) || 0;
          if (tBanco && tTela && tBanco - tTela > 2000) {
            const quando = new Date(tBanco).toLocaleString();
            if (!confirm(I18n.t('project.save_conflict', { when: quando }))) { refreshProjectSaveIndicator(); return null; }
          }
        } catch (e) { /* sem conferência — segue salvando como antes */ }
      }
      const agoraIso = new Date().toISOString();
      const { data, error } = await runWithCacheFallback((payload) => supabaseClient
        .from('user_projects')
        .update({ ...payload, updated_at: agoraIso })
        .eq('id', overwriteId)
        .select('id'));
      if (error) throw error;
      if (!data || !data.length) throw new Error(I18n.t('project.update_blocked'));
      if (lf) lf.updated_at = agoraIso;
      statusEl.textContent = I18n.t('project.updated_status', { name: loadedProjectFavorite ? loadedProjectFavorite.name : '' });
    } else {
      const name = (opts && opts.name) ? String(opts.name).trim()
        : novoDlg ? novoDlg.name
        : (prompt(I18n.t('project.name_prompt'), window.projectImportedName || I18n.t('project.default_name')) || '').trim();
      if (!name) return null;
      const { data, error } = await runWithCacheFallback((payload) => supabaseClient
        .from('user_projects')
        .insert({ client_user_id: currentUser.id, name, ...payload })
        .select('id, name')
        .single());
      if (error) throw error;
      loadedProjectFavorite = { id: data.id, name: data.name, ai_preview_url: null, updated_at: new Date().toISOString(), client_folder: (opts && opts.clientFolder) ? String(opts.clientFolder).trim().slice(0, 80) : ((novoDlg && novoDlg.client_folder) || null) };
      window.projectImportedName = null;
      statusEl.textContent = I18n.t('project.saved_status');
    }
    refreshProjectFavoriteButtons();
    projectDirty = false; // acabou de salvar — pedido do usuário 2026-07-29 ("preciso... uma mensagem salvar alteracoes")
    refreshProjectSaveIndicator();
    setTimeout(() => { statusEl.textContent = ''; }, 4000);
    const idSalvo = overwriteId || (loadedProjectFavorite && loadedProjectFavorite.id) || null;
    // Imagens de referência pendentes (PDF/prints, portal-13) sobem agora
    // que o projeto tem id. Falha aqui não desfaz o salvar.
    if (idSalvo && typeof flushProjectReferencePending === 'function') {
      try { await flushProjectReferencePending(idSalvo); } catch (e) { console.error('[referencias]', e); }
    }
    return idSalvo;
  } catch (err) {
    errorEl.textContent = err.message || String(err);
    errorEl.style.display = 'block';
    refreshProjectSaveIndicator(); // salvar falhou — sai do "Salvando…", volta a refletir projectDirty (continua true)
    if (opts) throw err;
    return null;
  }
}

bindProjToolbarSaveButton();
const projSaveFavBtn = document.getElementById('po-proj-save-fav-btn');
if (projSaveFavBtn) projSaveFavBtn.addEventListener('click', () => saveProjectFavorite(null));
const projUpdateFavBtn = document.getElementById('po-proj-update-fav-btn');
if (projUpdateFavBtn) {
  projUpdateFavBtn.addEventListener('click', () => {
    if (loadedProjectFavorite) saveProjectFavorite(loadedProjectFavorite.id);
  });
}

// Grid de cards quadrados (pedido do usuário 2026-08-02: "essa tela ta
// muito baguncada... quer mais alinhados, quadrado para cada pedido") —
// mesmo padrão visual de .po-gallery-card (Galeria pública), só com a
// imagem em 1:1 em vez de 4:3 e um "split" quando o projeto tem os DOIS
// tipos de imagem (thumbnail_data_url = snapshot 3D automático, ver
// captureProjectThumbnail; ai_preview_url = última imagem de IA publicada,
// ver publishProjectToGallery) — "ambos pra dar zoom se precisar" veio
// literal: os dois ficam visíveis e cada um abre sozinho no lightbox
// (openGalleryLightbox, reaproveitado da Galeria).
// Recalcula o preço total de um projeto salvo SEM carregá-lo no editor —
// usado só pra mostrar o valor no card da lista "Meus Projetos" (pedido do
// usuário 2026-08-02). Reaproveita a mesma lógica de precificação de
// restoreFavoriteProject (busca colors/hinge/slide em lote, Pricing.
// calculateModulePrice por slot) mas SEM montar os slots completos pro
// canvas/3D — só soma result.total. Sequencial de propósito, mesmo motivo de
// restoreFavoriteProject: loadModuleColors mexe no global moduleColorsByRole.
// VALOR DO PROJETO ABERTO, igual ao modal $ Orçamento e à Proposta (01/10,
// Matt: "os valores não batem") — soma o slot.result.total de cada módulo
// (já com interno do Construtor, furação, LED…) depois de reprecificar.
// computeProjectSlotsTotal (abaixo) recalcula a partir do JSON salvo e NÃO
// enxerga os internos do Construtor (slot.layout) nem a furação — por isso
// o card de Meus projetos mostrava outro número. Ele continua só pro card
// de projeto que ainda não tem valor guardado.
async function computeOpenProjectLiveTotal() {
  try { if (typeof ensureProjectDrillingCatalog === 'function') await ensureProjectDrillingCatalog(); } catch (e) { /* segue */ }
  // 22/11 (valor da Central muito abaixo do editor): sem o catálogo de
  // agregados carregado o interior do módulo (cabide, gaveta, prateleira do
  // Construtor) sai com 0 peças e o valor gravado fica só com a caixa.
  try { if (typeof ensureAccessoryCatalog === 'function') await ensureAccessoryCatalog(); } catch (e) { /* segue */ }
  try { if (typeof repriceAllProjectSlots === 'function') repriceAllProjectSlots(); } catch (e) { /* segue */ }
  let total = 0;
  for (const s of projectSlots) {
    if (s.module && s.module.visual_only) continue;
    if (!s.result) return null; // algum módulo sem preço: não grava número parcial
    total += Number(s.result.total) || 0;
  }
  return total;
}

async function computeProjectSlotsTotal(slotConfigs) {
  if (!Array.isArray(slotConfigs) || slotConfigs.length === 0) return { total: 0, skipped: 0 };
  if (!allModules.length) await loadModules();
  const pieceColorOverrideColorIds = slotConfigs.flatMap((s) =>
    Object.values(s.piece_color_overrides || {}).flatMap((perRole) => Object.values(perRole).map((e) => e.color_id))
  );
  const colorIds = [...new Set(
    slotConfigs.flatMap((s) => (s.selected_colors || []).map((c) => c.color_id))
      .concat(pieceColorOverrideColorIds)
      .filter(Boolean)
  )];
  const hingeIds = [...new Set(slotConfigs.map((s) => s.hinge_model_id).filter(Boolean))];
  const slideIds = [...new Set(slotConfigs.map((s) => s.slide_model_id).filter(Boolean))];
  const [colorsRes, hingeRes, slideRes] = await Promise.all([
    colorIds.length ? supabaseClient.from('colors').select('*').in('id', colorIds) : { data: [] },
    hingeIds.length ? supabaseClient.from('hinge_models').select('*').in('id', hingeIds) : { data: [] },
    slideIds.length ? supabaseClient.from('slide_models').select('*').in('id', slideIds) : { data: [] }
  ]);
  const colorById = new Map((colorsRes.data || []).map((c) => [c.id, c]));
  const hingeById = new Map((hingeRes.data || []).map((h) => [h.id, h]));
  const slideById = new Map((slideRes.data || []).map((s) => [s.id, s]));

  let total = 0;
  let skipped = 0;
  for (const cfg of slotConfigs) {
    const module = allModules.find((m) => m.id === cfg.module_id);
    if (!module) { skipped += 1; continue; }
    // 22/11: este cálculo (só pro card de projeto antigo sem valor gravado)
    // lê as peças do CADASTRO — não enxerga o interior do Construtor
    // (cfg.layout). Módulo com interior conta como "não calculado": o total
    // fica marcado como parcial e NÃO é gravado como valor fixo (gravava só o
    // preço da caixa, e a Central mostrava esse número).
    if (cfg.layout) { skipped += 1; continue; }
    try {
      const piecesList = await loadRecursivePiecesForModule(module.id);
      if (!piecesList || piecesList.length === 0) { skipped += 1; continue; }
      const optionalIds = cfg.selected_optional_ids || [];
      const removedIds = cfg.removed_piece_ids || [];
      // + LED embutido (2026-09-30): a usinagem por metro entra no valor salvo
      const effectivePieces = applyLedConfigsDeep(filterRemovedPiecesDeep(piecesList
        .filter((p) => !p.client_optional || optionalIds.includes(p.id)), removedIds), cfg.led_configs || null);
      const effectivePiecesAj = (typeof applyPieceAdjustmentsDeep === 'function')
        ? applyPieceAdjustmentsDeep(effectivePieces, cfg.piece_adjustments || null) : effectivePieces;
      await loadModuleColors(module.id); // preenche moduleColorsByRole pra ESTE módulo, igual restoreFavoriteProject
      const colorsByRole = {};
      (cfg.selected_colors || []).forEach((sc) => {
        const color = colorById.get(sc.color_id);
        if (color) colorsByRole[sc.role_id] = color;
      });
      collectUsedColorRoleIds(effectivePieces).forEach((roleId) => {
        if (colorsByRole[roleId]) return;
        const fallback = (moduleColorsByRole[roleId] || [])[0];
        if (fallback) colorsByRole[roleId] = fallback;
      });
      const hingeModel = cfg.hinge_model_id ? (hingeById.get(cfg.hinge_model_id) || null) : null;
      const slideModel = cfg.slide_model_id ? (slideById.get(cfg.slide_model_id) || null) : null;
      const pieceColorOverrides = {};
      Object.keys(cfg.piece_color_overrides || {}).forEach((pieceId) => {
        const perRole = cfg.piece_color_overrides[pieceId];
        const resolved = {};
        Object.keys(perRole).forEach((roleId) => {
          const color = colorById.get(perRole[roleId].color_id);
          if (color) resolved[roleId] = color;
        });
        if (Object.keys(resolved).length) pieceColorOverrides[pieceId] = resolved;
      });
      const result = module.is_decoration
        ? { total: 0 }
        : Pricing.calculateModulePrice({
          module, pieces: effectivePiecesAj, colorsByRole, hingeModel, slideModel,
          shelfQuantities: cfg.shelf_quantities || {}, dimOverrides: cfg.dim_overrides || {},
          pieceColorOverrides,
          width_mm: cfg.width_mm, height_mm: cfg.height_mm, depth_mm: cfg.depth_mm,
          markupMultiplier: resolveMarkupMultiplierForModule(module)
        });
      total += Number(result.total) || 0;
    } catch (calcErr) { skipped += 1; } // catálogo mudou e a config não fecha mais — não entra na soma
  }
  return { total, skipped };
}

// Seletor "Projetos de:" (migration 265) — só aparece pro dealer com pelo
// menos 1 vendedor. Repreenchido toda vez que a lista da equipe carrega.
function refreshProjectOwnerFilter() {
  const row = document.getElementById('po-proj-owner-filter-row');
  const sel = document.getElementById('po-proj-owner-filter');
  if (!row || !sel) return;
  const sellers = (typeof hasDealerTools === 'function' && hasDealerTools() && typeof dealerTeamSellers !== 'undefined') ? dealerTeamSellers : [];
  if (!sellers.length) { row.style.display = 'none'; sel.innerHTML = ''; return; }
  if (projectOwnerFilter !== 'mine' && projectOwnerFilter !== 'team' && !sellers.some((x) => x.user_id === projectOwnerFilter)) projectOwnerFilter = 'mine';
  const esc = (t) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  sel.innerHTML = `<option value="mine">${esc(I18n.t('fav.owner_filter_mine'))}</option>`
    + `<option value="team">${esc(I18n.t('fav.owner_filter_team'))}</option>`
    + sellers.map((x) => `<option value="${esc(x.user_id)}">${esc(x.full_name || x.email)}${x.active ? '' : ' (' + esc(I18n.t('nav.dealer_team_inactive')) + ')'}</option>`).join('');
  sel.value = projectOwnerFilter;
  row.style.display = '';
}
(function bindProjectOwnerFilter() {
  const sel = document.getElementById('po-proj-owner-filter');
  if (!sel) return;
  sel.addEventListener('change', () => { projectOwnerFilter = sel.value || 'mine'; loadProjectFavoritesList(); });
})();

async function loadProjectFavoritesList() {
  const listEl = document.getElementById('po-proj-fav-list');
  const errorEl = document.getElementById('po-proj-fav-error');
  if (!listEl) return;
  refreshProjectOwnerFilter();
  errorEl.style.display = 'none';
  listEl.className = 'po-myproj-grid';
  listEl.innerHTML = '';
  // Colunas de migration recente (076 = cached_value_usd, 100 =
  // wall_segments): se a migration ainda não rodou no banco, o select com a
  // coluna falha inteiro. Mesma ideia do salvar: tira a coluna que faltou e
  // refaz, uma por vez, até a lista carregar. Sem cached_value_usd os cards
  // caem no recálculo em background de antes; sem wall_segments o projeto
  // abre pelo caminho das paredes antigas (wall_shape/wall_widths_mm).
  // LISTA LEVE (2026-10-26): "canceling statement due to statement timeout"
  // — a lista puxava slots/geometria/bancada e as imagens base64
  // (thumbnail_data_url, ai_preview_url) de TODOS os projetos numa consulta
  // só. Agora vem só o que o card precisa pra aparecer; imagem + nº de
  // módulos chegam depois em lotes pequenos (carregaPesadosDosCards, abaixo)
  // e a linha completa só é buscada ao Carregar/Duplicar
  // (fetchProjectFullRow).
  const BASE_COLS = ['id', 'name', 'updated_at', 'client_user_id'];
  const OPTIONAL_COLS = ['cached_value_usd', 'share_code', 'view3d_code', 'view3d_expires_at', 'frozen_order_id', 'client_folder', 'client_info'];
  let optional = OPTIONAL_COLS.slice();
  // FILTRO POR DONO (02/10): "Meus Projetos" tem que mostrar SÓ os projetos
  // da conta logada. Sem esse .eq, o RLS de SELECT deixa passar também os
  // projetos de OUTRAS contas pro admin (migration 078, is_admin()) e pro
  // dealer (149, vendedores dele) — o card aparecia normal, mas UPDATE é só
  // do dono (056), então "Ver em 3D", "Compartilhar" e "Salvar" falhavam com
  // "não consegui gerar o link" / "o servidor não encontrou o projeto nessa
  // conta" (Matt, card "Roberta Closet 1"). Duplicar continua funcionando
  // como jeito de trazer uma cópia pra conta própria.
  const runSelect = () => {
    let q = supabaseClient
      .from('user_projects')
      .select(BASE_COLS.concat(optional).join(', '));
    // EQUIPE DO DEALER (migration 265, 03/11): o dealer escolhe em
    // "Projetos de:" — só os dele, a equipe toda (ele + vendedores) ou 1
    // vendedor. Sempre lista explícita de donos: admin lê tudo pelo RLS,
    // então "sem filtro" nunca é opção. Vendedor e demais: só os próprios.
    if (currentUser && currentUser.id) {
      const sellers = (typeof hasDealerTools === 'function' && hasDealerTools() && typeof dealerTeamSellers !== 'undefined') ? dealerTeamSellers : [];
      const sellerIds = sellers.map((x) => x.user_id);
      const filtro = (typeof projectOwnerFilter !== 'undefined') ? projectOwnerFilter : 'mine';
      if (filtro === 'team' && sellerIds.length) q = q.in('client_user_id', [currentUser.id].concat(sellerIds));
      else if (filtro !== 'mine' && sellerIds.includes(filtro)) q = q.eq('client_user_id', filtro);
      else q = q.eq('client_user_id', currentUser.id);
    }
    return q.order('updated_at', { ascending: false });
  };
  let { data, error } = await runSelect();
  for (let i = 0; i < OPTIONAL_COLS.length; i++) {
    if (!error) break;
    const msg = error.message || '';
    const missing = optional.find((c) => msg.includes(c));
    if (!missing) break;
    optional = optional.filter((c) => c !== missing);
    ({ data, error } = await runSelect());
  }
  const cacheColumnAvailable = optional.includes('cached_value_usd');
  if (error) { errorEl.textContent = error.message; errorEl.style.display = 'block'; return; }
  if (!data || data.length === 0) {
    listEl.className = ''; // sem grid pro texto solo de "lista vazia"
    listEl.innerHTML = `<p class="hint">${I18n.t('project.saved_list_empty')}</p>`;
    return;
  }
  // PASTAS DE CLIENTE FINAL (01/10, migration 184) — Matt: "podemos criar
  // pasta de cliente final para ajudar na organização em meus projetos".
  // Só muda o layout quando algum projeto TEM pasta: aí cada pasta vira uma
  // seção recolhível (<details>) com a própria grade, e os sem pasta ficam
  // numa seção "Sem pasta" no fim. Sem nenhuma pasta, a grade é a de sempre.
  const folderColumn = optional.includes('client_folder');
  const hasFolders = folderColumn && data.some((p) => p.client_folder);
  const folderGrids = new Map();
  if (hasFolders) {
    listEl.className = 'po-myproj-folders';
    const nomes = [...new Set(data.map((p) => p.client_folder).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (data.some((p) => !p.client_folder)) nomes.push('');
    let fechadas = {};
    try { fechadas = JSON.parse(localStorage.getItem('legno_myproj_folders_closed') || '{}') || {}; } catch (e) { /* ok */ }
    nomes.forEach((nome) => {
      const det = document.createElement('details');
      det.className = 'po-myproj-folder';
      det.dataset.folder = nome || '__none__'; // o painel novo (fim deste arquivo) acha a grade da pasta por aqui
      det.open = !fechadas[nome || '__none__'];
      const n = data.filter((p) => (p.client_folder || '') === nome).length;
      const sum = document.createElement('summary');
      sum.textContent = (nome ? '📁 ' + nome : I18n.t('fav.folder_none')) + ' · ' + I18n.t('fav.folder_count', { n });
      // PROPOSTA DO CLIENTE (01/10, Matt: "quero um botão para uma proposta
      // com todos os projetos do cliente") — só em pasta com nome e pra
      // quem gera Proposta. Ver generateClientProposalPDF (portal-10).
      if (nome && typeof generateClientProposalPDF === 'function' && (typeof canGenerateProposal !== 'function' || canGenerateProposal())) {
        const pbtn = document.createElement('button');
        pbtn.type = 'button';
        pbtn.className = 'secondary po-myproj-folder-proposal';
        pbtn.textContent = I18n.t('fav.folder_proposal_btn');
        const pst = document.createElement('span');
        pst.className = 'hint po-myproj-folder-proposal-status';
        pbtn.addEventListener('click', async (ev) => {
          ev.preventDefault(); ev.stopPropagation(); // não abre/fecha a pasta
          const rowsDaPasta = data.filter((p) => (p.client_folder || '') === nome && !p.frozen_order_id);
          pbtn.disabled = true;
          try { await generateClientProposalPDF(nome, rowsDaPasta, pst); } finally { pbtn.disabled = false; }
        });
        sum.appendChild(pbtn);
        sum.appendChild(pst);
      }
      // COMPARTILHAR A PASTA INTEIRA (10/10, Matt: "quero enviar uma folder
      // toda pra outro usuário"). Só pasta com nome. Ver shareProjectFolder.
      if (nome) {
        const sbtn = document.createElement('button');
        sbtn.type = 'button';
        sbtn.className = 'secondary po-myproj-folder-share';
        sbtn.textContent = I18n.t('fav.folder_share_btn');
        sbtn.addEventListener('click', async (ev) => {
          ev.preventDefault(); ev.stopPropagation(); // não abre/fecha a pasta
          sbtn.disabled = true;
          try { await shareProjectFolder(nome); } finally { sbtn.disabled = false; }
        });
        sum.appendChild(sbtn);
        // RENOMEAR A PASTA (10/11, Matt: "quero poder trocar o nome da pasta")
        const rbtn = document.createElement('button');
        rbtn.type = 'button';
        rbtn.className = 'secondary po-myproj-folder-share';
        rbtn.textContent = I18n.t('fav.folder_rename_btn');
        rbtn.addEventListener('click', async (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          rbtn.disabled = true;
          try { await renameProjectFolder(nome, data.filter((p) => (p.client_folder || '') === nome)); } finally { rbtn.disabled = false; }
        });
        sum.appendChild(rbtn);
        // ENVIAR A PASTA TODA PRA PRODUÇÃO (10/11): um pedido por ambiente,
        // cada projeto congelado — igual ao botão de um por vez.
        if (typeof isRetailClientAccount !== 'function' || !isRetailClientAccount()) {
          const obtn = document.createElement('button');
          obtn.type = 'button';
          obtn.className = 'secondary po-myproj-folder-share';
          obtn.textContent = I18n.t('fav.folder_send_btn');
          const ost = document.createElement('span');
          ost.className = 'hint po-myproj-folder-proposal-status';
          obtn.addEventListener('click', async (ev) => {
            ev.preventDefault(); ev.stopPropagation();
            obtn.disabled = true;
            try { await sendProjectFolderToOrders(nome, data.filter((p) => (p.client_folder || '') === nome), ost); } finally { obtn.disabled = false; }
          });
          sum.appendChild(obtn);
          sum.appendChild(ost);
        }
        // DELETAR A PASTA (10/11) — só se nenhum projeto dela foi pra produção
        const dbtn = document.createElement('button');
        dbtn.type = 'button';
        dbtn.className = 'secondary po-myproj-folder-share po-myproj-folder-delete';
        dbtn.textContent = I18n.t('fav.folder_delete_btn');
        dbtn.addEventListener('click', async (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          dbtn.disabled = true;
          try { await deleteProjectFolder(nome, data.filter((p) => (p.client_folder || '') === nome)); } finally { dbtn.disabled = false; }
        });
        sum.appendChild(dbtn);
      }
      det.appendChild(sum);
      const grid = document.createElement('div');
      grid.className = 'po-myproj-grid';
      det.appendChild(grid);
      det.addEventListener('toggle', () => {
        fechadas[nome || '__none__'] = !det.open;
        try { localStorage.setItem('legno_myproj_folders_closed', JSON.stringify(fechadas)); } catch (e) { /* ok */ }
      });
      listEl.appendChild(det);
      folderGrids.set(nome, grid);
    });
  }
  const totalSpans = []; // preenchido no forEach abaixo, usado depois pra calcular o valor em background (sem travar o render da lista)
  data.forEach((proj) => {
    const card = document.createElement('div');
    card.className = 'po-myproj-card';
    card.dataset.projId = proj.id; // Central (15/11): linha de projeto solto acha o cartão por aqui
    const slots = Array.isArray(proj.slots) ? proj.slots : [];
    const dateStr = proj.updated_at ? new Date(proj.updated_at).toLocaleString() : '—';
    // UMA imagem só por card (Matt, 02/09: "quero so a foto renderizada ou
    // se nao tiver render a imagem 3d centralizada do ambiente, nao duas
    // imagens como esta mostrando agora") — antes, com as duas presentes,
    // o card dividia a largura ao meio (3D | IA) lado a lado; agora prioriza
    // a foto realista (ai_preview_url) e só cai pro 3D (thumbnail_data_url)
    // se não tiver render nenhum ainda. .po-myproj-card-image já centraliza
    // via object-fit — a "imagem-split"/badge 3D-IA saiu de uso.
    // imagem chega depois (carregaPesadosDosCards) — começa vazia
    const imageHtml = `<div class="po-myproj-card-image-empty"></div>`;
    card.innerHTML = `
      <div class="po-myproj-card-image-wrap">${imageHtml}</div>
      <div class="po-myproj-card-body">
        <div class="po-myproj-card-name"></div>
        <div class="po-myproj-card-meta hint"><span class="po-myproj-card-count">${I18n.t('fav.modules_label', { n: '…' })}</span> · ${I18n.t('project.updated_label', { date: dateStr })}</div>
        <div class="po-myproj-card-total hint">${I18n.t('fav.total_calculating')}</div>
        <div class="po-myproj-card-actions">
          <button type="button" class="po-proj-fav-load">${I18n.t('project.load_btn')}</button>
          <button type="button" class="secondary po-proj-fav-rename">${I18n.t('fav.rename_btn')}</button>
          <button type="button" class="secondary po-proj-fav-duplicate">${I18n.t('fav.duplicate_btn')}</button>
          <button type="button" class="secondary po-proj-fav-share">${I18n.t('project.share_btn')}</button>
          <button type="button" class="secondary po-proj-fav-view3d">${I18n.t('fav.view3d_btn')}</button>
          ${folderColumn ? `<button type="button" class="secondary po-proj-fav-folder">${I18n.t('fav.folder_btn')}</button>` : ''}
          <button type="button" class="secondary po-proj-fav-delete">${I18n.t('fav.delete_btn')}</button>
        </div>
      </div>
    `;
    card.querySelector('.po-myproj-card-name').textContent = proj.name; // textContent: nome é texto livre do cliente
    // Projeto de vendedor (dealer vendo a equipe, migration 265): etiqueta
    // com o nome do vendedor; Excluir some (só o dono exclui — o RLS
    // bloquearia calado). Abrir/salvar/renomear/compartilhar funcionam.
    if (proj.client_user_id && currentUser && proj.client_user_id !== currentUser.id) {
      const seller = (typeof dealerTeamSellers !== 'undefined' ? dealerTeamSellers : []).find((x) => x.user_id === proj.client_user_id);
      const tag = document.createElement('div');
      tag.className = 'po-myproj-card-owner hint';
      tag.textContent = I18n.t('fav.owner_seller', { name: seller ? (seller.full_name || seller.email) : '—' });
      card.querySelector('.po-myproj-card-name').after(tag);
      card.classList.add('po-myproj-card-seller');
      const del = card.querySelector('.po-proj-fav-delete');
      if (del) del.remove();
    }
    // PROJETO CONGELADO (migration 179): já virou pedido — não abre no
    // editor nem apaga. "Ver" abre o link 3D só-leitura; pra alterar, Duplicar
    // (a cópia nasce sem frozen_order_id, editável).
    if (proj.frozen_order_id) {
      card.classList.add('po-myproj-card-frozen');
      const badge = document.createElement('div');
      badge.className = 'po-myproj-card-frozen-badge';
      badge.textContent = I18n.t('fav.frozen_badge');
      card.querySelector('.po-myproj-card-name').after(badge);
      const loadBtn = card.querySelector('.po-proj-fav-load');
      loadBtn.textContent = I18n.t('fav.frozen_view_btn');
      loadBtn.classList.add('po-proj-fav-frozen-view');
      loadBtn.classList.remove('po-proj-fav-load');
      loadBtn.addEventListener('click', async () => {
        const win = window.open('', '_blank'); // abre no clique (bloqueador de pop-up)
        try {
          const { link } = await generateOrGetView3DLink(proj);
          if (win) win.location.href = link; else window.location.href = link;
        } catch (err) {
          if (win) win.close();
          errorEl.textContent = err.message || String(err); errorEl.style.display = 'block';
        }
      });
      const delFrozen = card.querySelector('.po-proj-fav-delete'); // já pode ter saído (projeto de vendedor)
      if (delFrozen) delFrozen.remove();
      // ABRIR SÓ LEITURA (19/11) — ver openFrozenProjectReadOnly no fim do arquivo
      const roBtn = document.createElement('button');
      roBtn.type = 'button';
      roBtn.className = 'secondary po-proj-fav-readonly';
      roBtn.textContent = I18n.t('fav.frozen_open_btn');
      roBtn.addEventListener('click', () => openFrozenProjectReadOnly(proj, errorEl));
      loadBtn.after(roBtn);
    }
    card.querySelectorAll('.po-myproj-card-image').forEach((img) => {
      img.addEventListener('click', () => openGalleryLightbox(img.src));
    });
    const loadBtnNormal = card.querySelector('.po-proj-fav-load');
    if (loadBtnNormal) loadBtnNormal.addEventListener('click', async () => {
      try { await fetchProjectFullRow(proj); }
      catch (err) { errorEl.textContent = err.message || String(err); errorEl.style.display = 'block'; return; }
      restoreFavoriteProject(proj);
    });
    card.querySelector('.po-proj-fav-share').addEventListener('click', () => shareProjectFavorite(proj));
    card.querySelector('.po-proj-fav-view3d').addEventListener('click', () => view3DFavoriteProject(proj));
    const folderBtn = card.querySelector('.po-proj-fav-folder');
    if (folderBtn) folderBtn.addEventListener('click', async () => {
      const resp = typeof window.legnoPedePasta === 'function'
        ? await window.legnoPedePasta({ titulo: I18n.t('fav.folder_prompt'), atual: proj.client_folder || '', dono: proj.client_user_id, permiteVazio: true })
        : prompt(I18n.t('fav.folder_prompt'), proj.client_folder || '');
      if (resp === null) return;
      const novo = resp.trim().slice(0, 80) || null;
      if (novo === (proj.client_folder || null)) return;
      const { error: fErr } = await supabaseClient.from('user_projects').update({ client_folder: novo }).eq('id', proj.id);
      if (fErr) { errorEl.textContent = fErr.message; errorEl.style.display = 'block'; return; }
      loadProjectFavoritesList();
    });
    card.querySelector('.po-proj-fav-rename').addEventListener('click', async () => {
      const newName = (prompt(I18n.t('project.name_prompt'), proj.name) || '').trim();
      if (!newName || newName === proj.name) return;
      // .select('id') pela mesma razão do saveProjectFavoriteInner: sem ele,
      // um UPDATE bloqueado pelo RLS (linha de outra conta) devolve error:null
      // com zero linhas afetadas, e a tela renomearia "com sucesso" sem ter
      // mudado nada no banco.
      const { data: renameData, error: renameErr } = await supabaseClient
        .from('user_projects')
        .update({ name: newName, updated_at: new Date().toISOString() })
        .eq('id', proj.id)
        .select('id');
      if (renameErr) { errorEl.textContent = renameErr.message; errorEl.style.display = 'block'; return; }
      if (!renameData || !renameData.length) { errorEl.textContent = I18n.t('project.update_blocked'); errorEl.style.display = 'block'; return; }
      if (loadedProjectFavorite && loadedProjectFavorite.id === proj.id) { loadedProjectFavorite.name = newName; refreshProjectFavoriteButtons(); }
      loadProjectFavoritesList();
    });
    if (card.querySelector('.po-proj-fav-delete')) card.querySelector('.po-proj-fav-delete').addEventListener('click', async () => {
      if (!confirm(I18n.t('project.delete_confirm', { name: proj.name }))) return;
      const { error: delErr } = await supabaseClient.from('user_projects').delete().eq('id', proj.id);
      if (delErr) { errorEl.textContent = delErr.message; errorEl.style.display = 'block'; return; }
      if (loadedProjectFavorite && loadedProjectFavorite.id === proj.id) { loadedProjectFavorite = null; refreshProjectFavoriteButtons(); }
      loadProjectFavoritesList();
    });
    // Duplicar projeto (Matt, 02/09: "quero um botao de duplicar projeto,
    // onde eu possa duplicar e trocar o nome do cliente, pra poder usar um
    // projeto ja feito e agilizar meu processo para um outro cliente que
    // quer algo parecido") — pergunta o nome NA HORA (não cria "cópia de X"
    // pra depois renomear em 2 passos) e insere uma linha NOVA em
    // user_projects com os mesmos dados. `proj` aqui já É a linha inteira
    // que a lista carregou (BASE_COLS + as colunas opcionais que existirem
    // no banco desta sessão) — não precisa buscar de novo no Supabase.
    // client_user_id sempre currentUser.id (é sempre um projeto SEU sendo
    // duplicado, "select own projects" não deixaria ver de outro dono
    // mesmo que tentasse). share_code NUNCA copiado de propósito: tem
    // índice ÚNICO (migration 147) — se o original já foi compartilhado,
    // copiar o código quebraria o insert (ou pior, os dois projetos
    // passariam a abrir pelo MESMO código de importação). O histórico de
    // fotos realistas alternativas (project_photoreal_photos, migration
    // 077) NÃO é duplicado — só a última (ai_preview_url) vai junto, que é
    // a mesma foto que o card já estava mostrando.
    card.querySelector('.po-proj-fav-duplicate').addEventListener('click', async () => {
      const suggested = proj.name + I18n.t('fav.duplicate_name_suffix');
      const newName = (prompt(I18n.t('fav.duplicate_name_prompt'), suggested) || '').trim();
      if (!newName) return;
      try { await fetchProjectFullRow(proj); }
      catch (err) { errorEl.textContent = err.message || String(err); errorEl.style.display = 'block'; return; }
      const dupPayload = {
        client_user_id: currentUser.id,
        name: newName,
        slots: proj.slots,
        wall_width_mm: proj.wall_width_mm,
        wall_shape: proj.wall_shape,
        wall_widths_mm: proj.wall_widths_mm,
        ...(proj.wall_segments ? { wall_segments: proj.wall_segments } : {}),
        ...(proj.floor_texture ? { floor_texture: proj.floor_texture } : {}),
        ...(proj.geometria ? { geometria: proj.geometria } : {}),
        ...(proj.bancada ? { bancada: proj.bancada } : {}),
        ...(proj.thumbnail_data_url ? { thumbnail_data_url: proj.thumbnail_data_url } : {}),
        ...(proj.ai_preview_url ? { ai_preview_url: proj.ai_preview_url } : {}),
        ...(proj.cached_value_usd != null ? { cached_value_usd: proj.cached_value_usd } : {}),
        ...(proj.client_folder ? { client_folder: proj.client_folder } : {})
      };
      const { error: dupErr } = await supabaseClient.from('user_projects').insert(dupPayload);
      if (dupErr) { errorEl.textContent = dupErr.message; errorEl.style.display = 'block'; return; }
      loadProjectFavoritesList();
    });
    (hasFolders ? folderGrids.get(proj.client_folder || '') : listEl).appendChild(card);
    totalSpans.push({ el: card.querySelector('.po-myproj-card-total'), slots, proj, card });
  });

  // Formata "Value: X" a partir de um total já conhecido.
  //
  // SIMPLIFICADO (2026-09-03, pedido do usuário depois de ver a versão com
  // "Value: $27550.37 · Final cost w/ discount: $15703.71" na tela: "aqui
  // deixa so valor sugerido, melhor pros vendedores nao verem. esse valor
  // total nao precisa de qualqwuer forma aparecer") — o valor de fábrica
  // CRU (sem desconto de fábrica nem margem) não aparece mais NUNCA neste
  // card, nem uma linha extra ao lado dele: o card sempre mostra só UM
  // número, já resolvido (getDisplayPrice — desconto de fábrica + margem,
  // quando o dealer tem isso configurado em Margens/self-service). Não tem
  // mais distinção seller/dealer aqui — getDisplayPrice() já resolve isso
  // sozinho por dentro (RPC get_display_resale_margin_pct devolve a margem
  // certa pra cada papel, computeCustoBase só desconta pra quem é dealer de
  // verdade), e o resultado pros dois é o mesmo tipo de número: "o que o
  // cliente final pagaria", nunca o custo de fábrica. Sem nada configurado
  // (a imensa maioria das contas), getDisplayPrice(total) === total —
  // idêntico ao que sempre apareceu.
  const renderCardTotal = (el, total, skipped) => {
    const displayTotal = getDisplayPrice(total);
    el.textContent = I18n.t('fav.total_label', { total: formatMoney(displayTotal) })
      + (skipped > 0 ? ' ' + I18n.t('project.load_partial', { n: skipped }) : '');
  };

  // VALOR CACHEADO (migration 076, pedido do usuário 2026-08-03: "fica
  // calculando valor e perde tempo, deixa o valor fixo e só quando abre
  // recalcula") — antes TODO projeto recalculava em background a cada
  // abertura da aba ("Calculating value…" demorado, sequencial). Agora:
  // 1) cached_value_usd preenchido → mostra NA HORA, zero cálculo;
  // 2) NULL (projeto antigo, pré-migration) → calcula UMA vez em background
  //    (comportamento antigo) e PERSISTE na linha — da próxima vez cai no
  //    caso 1. O cache é re-gravado ao salvar (saveProjectFavorite) e ao
  //    abrir (restoreFavoriteProject) o projeto.
  const legacySpans = [];
  // 30/11: desconto/margem relidos do banco antes de desenhar os valores
  // (mesma base da Central — ver ensurePricingConfigFresh, portal-05)
  if (typeof ensurePricingConfigFresh === 'function') { try { await ensurePricingConfigFresh(); } catch (e) { /* segue */ } }
  totalSpans.forEach(({ el, slots, proj }) => {
    if (!el) return;
    if (proj.cached_value_usd !== null && proj.cached_value_usd !== undefined) {
      renderCardTotal(el, Number(proj.cached_value_usd), 0);
    } else {
      legacySpans.push({ el, slots, proj });
    }
  });
  // Imagem + nº de módulos (+ slots pro backfill de valor abaixo) em lotes
  // de 4 projetos — cada consulta lê poucas linhas pesadas, nunca estoura o
  // statement timeout. Lote com erro cai pra um projeto por vez.
  const aplicaPesados = (row) => {
    const item = totalSpans.find((t) => t.proj.id === row.id);
    if (!item) return;
    const { proj, card } = item;
    proj.slots = row.slots;
    proj.thumbnail_data_url = row.thumbnail_data_url;
    proj.ai_preview_url = row.ai_preview_url;
    item.slots = Array.isArray(row.slots) ? row.slots : [];
    const countEl = card.querySelector('.po-myproj-card-count');
    if (countEl) countEl.textContent = I18n.t('fav.modules_label', { n: item.slots.length });
    const src = row.ai_preview_url || row.thumbnail_data_url;
    const wrap = card.querySelector('.po-myproj-card-image-wrap');
    if (src && wrap) {
      wrap.innerHTML = `<img alt="" class="po-myproj-card-image" /><div class="po-myproj-card-image-zoom-hint">🔍</div>`;
      const img = wrap.querySelector('img');
      img.src = src;
      img.addEventListener('click', () => openGalleryLightbox(img.src));
    }
  };
  const PESADOS = 'id, slots, thumbnail_data_url, ai_preview_url';
  for (let i = 0; i < totalSpans.length; i += 4) {
    const ids = totalSpans.slice(i, i + 4).map((t) => t.proj.id);
    const { data: rows, error: e1 } = await supabaseClient.from('user_projects').select(PESADOS).in('id', ids);
    if (!e1) { (rows || []).forEach(aplicaPesados); continue; }
    for (const id of ids) {
      const { data: row } = await supabaseClient.from('user_projects').select(PESADOS).eq('id', id).maybeSingle();
      if (row) aplicaPesados(row);
    }
  }
  legacySpans.forEach((l) => {
    const t = totalSpans.find((x) => x.proj === l.proj);
    if (t) l.slots = t.slots;
  });

  // Backfill sequencial de propósito (mesmo motivo interno de
  // computeProjectSlotsTotal/restoreFavoriteProject: loadModuleColors mexe
  // no global moduleColorsByRole).
  for (const { el, slots, proj } of legacySpans) {
    try {
      const { total, skipped } = await computeProjectSlotsTotal(slots);
      renderCardTotal(el, total, skipped);
      // Persiste SÓ se calculou tudo (skipped=0) — um total parcial salvo
      // viraria um valor "fixo" errado pra sempre; parcial continua
      // recalculando nas próximas aberturas até o catálogo se resolver.
      if (skipped === 0 && cacheColumnAvailable) {
        supabaseClient.from('user_projects').update({ cached_value_usd: total }).eq('id', proj.id)
          .then(() => {}, () => {});
      }
    } catch (err) {
      el.textContent = '';
    }
  }
}

// Toggle antigo (po-proj-fav-list-toggle-btn/po-proj-fav-list-wrap) foi
// REMOVIDO do HTML — a lista agora vive na aba própria "Meus Projetos"
// (po-tab-my-projects, carregada no listener de troca de aba, ver
// 'po-tab-my-projects' perto do fim deste arquivo). loadProjectFavoritesList
// continua igual, só passou a escrever direto em po-proj-fav-list (mesmo id,
// só mudou de aba-pai).

// ---------- COMPARTILHAR / IMPORTAR PROJETO ENTRE USUÁRIOS (migration 147) ----------
// Pedido do Matt (2026-08-28): "quero passar um projeto de um usuario pra
// outro... exportar projeto, outro usuario pode abrir, ou o dealer passar
// pro cliente". Em vez de transferir a linha (client_user_id fixo, precisa
// de acesso direto ao banco), o dono gera um CÓDIGO curto; quem recebe cola
// o link/código e abre uma cópia no editor da aba Projetos (mesmo caminho
// de "Personalizar" um post da Galeria — restoreGalleryPostAsProject usa o
// mesmo restoreFavoriteProject abaixo) — depois é só clicar em "Salvar"
// pra virar um projeto próprio, dono original nunca perde o dele.

// Gera um código curto (8 caracteres, base36 maiúsculo) — não precisa ser
// criptograficamente perfeito, só difícil de adivinhar por acaso; unicidade
// de verdade é garantida pelo índice único (migration 147), com retry aqui
// se colidir.
function generateProjectShareCode() {
  const rnd = crypto.getRandomValues(new Uint32Array(2));
  return Array.from(rnd, (n) => n.toString(36)).join('').toUpperCase().slice(0, 8);
}

async function shareProjectFavorite(proj) {
  const errorEl = document.getElementById('po-proj-fav-error');
  if (errorEl) errorEl.style.display = 'none';
  try {
    let code = proj.share_code || null;
    if (!code) {
      // .select('id') no update é DE PROPÓSITO (achado 28/08, testando com
      // o Matt: 1º código gerado dava "Invalid code" na hora de importar) —
      // .update() sem .select() no supabase-js usa Prefer: return=minimal,
      // que NÃO acusa erro nenhum se o UPDATE bater 0 linhas (RLS silenciosa
      // filtrando a linha, id errado, etc.) — parecia "sucesso" e mostrava
      // um link com um código que nunca foi gravado. Com .select('id'), dá
      // pra saber de verdade se a linha voltou.
      for (let attempt = 0; attempt < 5 && !code; attempt++) {
        const candidate = generateProjectShareCode();
        const { data, error } = await supabaseClient.from('user_projects').update({ share_code: candidate }).eq('id', proj.id).select('id');
        if (!error && data && data.length) { code = candidate; proj.share_code = candidate; }
        else if (error && !/duplicate key|unique/i.test(error.message || '')) throw error; // erro real (ex.: migration 147 não rodou) — não adianta tentar de novo
        else if (!error && (!data || !data.length)) throw new Error('Não consegui gravar o código nesse projeto (a atualização não encontrou a linha — recarregue a página e tente de novo).');
      }
      if (!code) throw new Error(I18n.t('project.share_error_retry'));
    }
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = ''; // link limpo (achado 28/08: um '#' solto sobrevivia da URL de origem e ficava pendurado no fim do link, confuso de colar embora o import já ignorasse)
    url.searchParams.set('importProject', code);
    const link = url.toString();
    try { await navigator.clipboard.writeText(link); } catch (e) { /* clipboard pode não estar disponível (http/permissão) — o alert abaixo mostra o link igual */ }
    alert(`${I18n.t('project.share_link_label')}\n${link}\n\n${I18n.t('project.share_code_hint', { code })}`);
  } catch (err) {
    if (errorEl) { errorEl.textContent = err.message || String(err); errorEl.style.display = 'block'; }
  }
}

// Link de visualização 3D pública (view3d, NOVO 02/09) — pedido do Matt:
// "quero um botao pra compartilhar um link so do 3d, para por exemplo um
// cliente poder ver. ou um montador poder consultar o projeto... o cliente
// nao pode mudar nada, so opcao de visualizar rotacionar e dar zoom".
// Diferente do "Compartilhar" acima (share_code — exige login, abre uma
// CÓPIA editável): este é um código separado (view3d_code, migration 148),
// não exige login nenhum e EXPIRA sozinho em 30 dias (esclarecido com o
// Matt via pergunta: link com validade, não permanente). Mesmo cuidado do
// bug de 28/08 documentado acima em shareProjectFavorite: .update() só
// conta como sucesso com .select('id') retornando a linha de volta.
const PROJECT_VIEW3D_LINK_DAYS = 30;

async function generateOrGetView3DLink(proj) {
  // SEM VALIDADE (24/09, Matt: "pode tirar o link necessário... não tem
  // problema se alguém tiver o 3D e porque faz parte do projeto. fica mais
  // simples") — antes expirava em 30 dias. O código, uma vez gerado, é
  // permanente: view3d_expires_at fica null (get_view3d_project já trata
  // null como "não expira"). Link antigo que ainda tinha data ganha null
  // ao ser reaproveitado, pra não morrer no meio da montagem.
  const now = Date.now();
  const temCodigo = !!proj.view3d_code;
  if (temCodigo && proj.view3d_expires_at) {
    const { error } = await supabaseClient.from('user_projects')
      .update({ view3d_expires_at: null }).eq('id', proj.id);
    if (!error) proj.view3d_expires_at = null;
  }
  if (!temCodigo) {
    let code = null;
    const newExpiresAt = null;
    for (let attempt = 0; attempt < 5 && !code; attempt++) {
      const candidate = generateProjectShareCode();
      const { data, error } = await supabaseClient.from('user_projects')
        .update({ view3d_code: candidate, view3d_expires_at: newExpiresAt })
        .eq('id', proj.id).select('id');
      if (!error && data && data.length) { code = candidate; proj.view3d_code = candidate; proj.view3d_expires_at = newExpiresAt; }
      else if (error && !/duplicate key|unique/i.test(error.message || '')) throw error; // erro real (ex.: migration 148 não rodou) — não adianta tentar de novo
      else if (!error && (!data || !data.length)) throw new Error(I18n.t('fav.view3d_error'));
    }
    if (!code) throw new Error(I18n.t('fav.view3d_error'));
  }
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = ''; // link limpo, mesmo cuidado de shareProjectFavorite
  url.searchParams.set('view3d', proj.view3d_code);
  return { link: url.toString(), expiresAt: proj.view3d_expires_at };
}

async function view3DFavoriteProject(proj) {
  const errorEl = document.getElementById('po-proj-fav-error');
  if (errorEl) errorEl.style.display = 'none';
  try {
    const { link } = await generateOrGetView3DLink(proj);
    try { await navigator.clipboard.writeText(link); } catch (e) { /* clipboard pode não estar disponível — o alert abaixo mostra o link igual */ }
    alert(`${I18n.t('fav.view3d_link_label')}\n${link}\n\n${I18n.t('fav.view3d_link_copied')}`);
  } catch (err) {
    if (errorEl) { errorEl.textContent = err.message || String(err); errorEl.style.display = 'block'; }
  }
}

// ---------- COMPARTILHAR / IMPORTAR UMA PASTA INTEIRA (migration 195) ----------
// Matt (10/10): "quero enviar uma folder toda pra outro usuário. hoje pode
// dar share em cada projeto mas quero mandar uma pasta inteira". Mesma
// filosofia do projeto (147): código curto, quem recebe ganha CÓPIAS. A
// diferença: aqui a importação já GRAVA os projetos na conta de quem
// recebe (dentro de uma pasta com o mesmo nome) — abrir N projetos no
// editor um por um, cada um esperando "Salvar", não faria sentido.
async function shareProjectFolder(folder) {
  const errorEl = document.getElementById('po-proj-fav-error');
  if (errorEl) errorEl.style.display = 'none';
  try {
    if (!currentUser) throw new Error(I18n.t('fav.need_login'));
    // reaproveita o código se essa pasta já foi compartilhada antes
    let code = null;
    const { data: existente, error: selErr } = await supabaseClient.from('project_folder_shares')
      .select('code').eq('owner_id', currentUser.id).eq('folder', folder).limit(1);
    if (selErr) throw selErr; // ex.: migration 195 não rodou
    if (existente && existente.length) code = existente[0].code;
    for (let attempt = 0; attempt < 5 && !code; attempt++) {
      const candidate = generateProjectShareCode();
      const { data, error } = await supabaseClient.from('project_folder_shares')
        .insert({ code: candidate, owner_id: currentUser.id, folder: folder }).select('code');
      if (!error && data && data.length) code = candidate;
      else if (error && !/duplicate key|unique/i.test(error.message || '')) throw error;
    }
    if (!code) throw new Error(I18n.t('project.share_error_retry'));
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('importFolder', code);
    const link = url.toString();
    try { await navigator.clipboard.writeText(link); } catch (e) { /* o alert mostra o link igual */ }
    alert(`${I18n.t('fav.folder_share_link_label', { folder })}\n${link}\n\n${I18n.t('project.share_code_hint', { code })}`);
  } catch (err) {
    if (errorEl) { errorEl.textContent = err.message || String(err); errorEl.style.display = 'block'; }
  }
}

// RENOMEAR PASTA (10/11). A pasta é só o texto client_folder de cada
// projeto: troca em todos os projetos dela (inclusive os já enviados) e no
// link de compartilhamento da pasta, se existir.
async function renameProjectFolder(oldName, rows) {
  const errorEl = document.getElementById('po-proj-fav-error');
  if (errorEl) errorEl.style.display = 'none';
  const resp = prompt(I18n.t('fav.folder_rename_prompt'), oldName);
  if (resp === null) return;
  const novo = resp.trim().slice(0, 80);
  if (!novo || novo === oldName) return;
  const ids = (rows || []).map((p) => p.id).filter(Boolean);
  if (!ids.length) return;
  try {
    const { data, error } = await supabaseClient.from('user_projects')
      .update({ client_folder: novo }).in('id', ids).select('id');
    if (error) throw error;
    if (!data || data.length < ids.length) {
      throw new Error(I18n.t('fav.folder_rename_partial', { n: (data || []).length, total: ids.length }));
    }
    // link da pasta compartilhada continua valendo com o nome novo
    try {
      if (currentUser) await supabaseClient.from('project_folder_shares')
        .update({ folder: novo }).eq('owner_id', currentUser.id).eq('folder', oldName);
    } catch (e) { /* migration 195 ausente — sem link de pasta, nada a fazer */ }
    // documentos presos ao nome da pasta vão junto (portal-41)
    try { if (typeof docRenameFolder === 'function') await docRenameFolder(oldName, novo); } catch (e) { /* ok */ }
    // pasta aberta/fechada continua igual
    try {
      const fechadas = JSON.parse(localStorage.getItem('legno_myproj_folders_closed') || '{}') || {};
      if (oldName in fechadas) { fechadas[novo] = fechadas[oldName]; delete fechadas[oldName]; }
      localStorage.setItem('legno_myproj_folders_closed', JSON.stringify(fechadas));
    } catch (e) { /* ok */ }
    if (typeof loadedProjectFavorite !== 'undefined' && loadedProjectFavorite && ids.includes(loadedProjectFavorite.id)) {
      loadedProjectFavorite.client_folder = novo;
      refreshProjectCanvasName();
    }
  } catch (err) {
    if (errorEl) { errorEl.textContent = err.message || String(err); errorEl.style.display = 'block'; }
  }
  loadProjectFavoritesList();
}

// DELETAR PASTA (10/11, Matt: "botão de deletar pasta, caso não tenham ido
// pra produção ainda"). Apaga TODOS os projetos da pasta — por isso recusa
// se algum já virou pedido (congelado) ou se é projeto de vendedor (só o
// dono exclui, igual ao Excluir do card). Confirma duas vezes.
async function deleteProjectFolder(folder, rows) {
  const errorEl = document.getElementById('po-proj-fav-error');
  if (errorEl) errorEl.style.display = 'none';
  rows = rows || [];
  const enviados = rows.filter((p) => p.frozen_order_id);
  if (enviados.length) { alert(I18n.t('fav.folder_delete_has_sent', { folder, n: enviados.length })); return; }
  // admin apaga pasta de outra conta (24/11; banco: migration 327 = só projeto não enviado)
  const souAdmin = window.LEGNO_IS_ADMIN === true || (typeof mpAdminCache !== 'undefined' && mpAdminCache === true);
  const deOutros = souAdmin ? [] : rows.filter((p) => currentUser && p.client_user_id && p.client_user_id !== currentUser.id);
  if (deOutros.length) { alert(I18n.t('fav.folder_delete_not_owner', { folder, n: deOutros.length })); return; }
  if (!confirm(I18n.t('fav.folder_delete_confirm', { folder, n: rows.length }))) return;
  const resp = prompt(I18n.t('fav.folder_delete_type_name', { folder }), '');
  if (resp === null) return;
  if (resp.trim() !== folder) { alert(I18n.t('fav.folder_delete_name_mismatch')); return; }
  const ids = rows.map((p) => p.id).filter(Boolean);
  try {
    const { data, error } = await supabaseClient.from('user_projects').delete().in('id', ids).select('id');
    if (error) throw error;
    const apagados = (data || []).map((r) => r.id);
    if (typeof loadedProjectFavorite !== 'undefined' && loadedProjectFavorite && apagados.includes(loadedProjectFavorite.id)) {
      loadedProjectFavorite = null; refreshProjectFavoriteButtons();
    }
    // link de compartilhamento da pasta deixa de existir
    try { if (currentUser) await supabaseClient.from('project_folder_shares').delete().eq('owner_id', currentUser.id).eq('folder', folder); } catch (e) { /* ok */ }
    if (apagados.length < ids.length) throw new Error(I18n.t('fav.folder_delete_partial', { n: apagados.length, total: ids.length }));
  } catch (err) {
    if (errorEl) { errorEl.textContent = err.message || String(err); errorEl.style.display = 'block'; }
  }
  loadProjectFavoritesList();
}

// Espera o interior de fábrica / modelos de porta e gaveta montarem (no
// abrir normal isso roda em segundo plano — ver hydrateProjectLayoutPieces);
// no envio em lote o pedido não pode sair antes.
async function projectWaitInteriorsReady() {
  try { if (typeof ensureProjectDrillingCatalog === 'function') await ensureProjectDrillingCatalog(); } catch (e) { /* preço cai pro furos_equivalentes */ }
  if (!projectSlots.some((s) => s.layout || (typeof projectSlotUsaModeloPorta === 'function' ? projectSlotUsaModeloPorta(s) : s.doorModelId) || s.drawerModelId)) return;
  if (typeof ensureAccessoryCatalog === 'function') await ensureAccessoryCatalog();
  if (projectSlots.some((s) => s.drawerModelId) && typeof ensureProjectDrawerModels === 'function') {
    try {
      await ensureProjectDrawerModels();
      await Promise.all(projectSlots.map((s) => { const m = projectSlotDrawerModel(s); return m ? loadDoorModelExtras(m.child_module_id).catch(() => null) : null; }));
    } catch (e) { /* segue Standard */ }
  }
  if (projectSlots.some((s) => projectSlotUsaModeloPorta(s)) && typeof ensureProjectDoorModels === 'function') {
    try {
      await ensureProjectDoorModels();
      await Promise.all(projectSlots.map((s) => projectSlotCarregaModelos(s)));
    } catch (e) { /* segue Flat */ }
  }
  projectSlots.forEach((slot) => {
    if (slot.layout && !(slot.layoutPieces || []).length) { try { rebuildProjectSlotLayoutPieces(slot); } catch (e) { /* o envio acusa */ } }
    if (!slot.layout && projectSlotUsaModeloPorta(slot)) { try { applySlotDoorModelColors(slot); } catch (e) { /* ok */ } }
  });
}

// ENVIAR A PASTA TODA PRA PRODUÇÃO (10/11, Matt: "um botão pra enviar todos
// os pedidos pra produção, travando os mesmos igual ao processo fazendo um
// por vez, deixando cada ambiente e pedido separado"). Abre cada projeto
// ainda não enviado no editor e chama o MESMO sendProjectToOrder (modo
// lote): um pedido por ambiente, projeto congelado. Projeto com módulo que
// não carregou NÃO é enviado (vai pra lista de falhas).
async function sendProjectFolderToOrders(folder, rows, stEl) {
  if (typeof isRetailClientAccount === 'function' && isRetailClientAccount()) { showBecomeDealerModal(); return; }
  const pend = (rows || []).filter((p) => !p.frozen_order_id);
  const jaEnviados = (rows || []).length - pend.length;
  if (!pend.length) { alert(I18n.t('fav.folder_send_none', { folder })); return; }
  if (!confirm(I18n.t('fav.folder_send_confirm', { folder, n: pend.length, sent: jaEnviados }))) return;
  if (typeof projectDirty !== 'undefined' && projectDirty && projectSlots.length && !confirm(I18n.t('project_pdf.confirm_unsaved'))) return;
  const ok = [];
  const falhas = [];
  const setSt = (txt) => { if (stEl) stEl.textContent = txt; };
  for (let i = 0; i < pend.length; i++) {
    const proj = pend[i];
    setSt(I18n.t('fav.folder_send_progress', { i: i + 1, n: pend.length, name: proj.name }));
    try {
      await fetchProjectFullRow(proj);
      const r = await restoreFavoriteProject(proj);
      if (!r || !r.ok) throw (r && r.error) || new Error('load');
      if (r.skipped > 0) throw new Error(I18n.t('fav.folder_send_skipped_mods', { n: r.skipped }));
      await projectWaitInteriorsReady();
      await sendProjectToOrder({ bulk: true, poName: proj.name, clientNameFallback: folder });
      ok.push(proj.name);
    } catch (err) {
      falhas.push(proj.name + ' — ' + (err && err.message || String(err)));
    }
  }
  setSt('');
  myOrdersLoaded = false;
  loadProjectFavoritesList();
  let msg = I18n.t('fav.folder_send_done', { ok: ok.length, n: pend.length });
  if (falhas.length) msg += '\n\n' + I18n.t('fav.folder_send_failed') + '\n• ' + falhas.join('\n• ');
  alert(msg);
}

// Importa a pasta pelo código. Devolve true se achou a pasta (mesmo que o
// usuário cancele), false se o código não é de pasta — quem chama usa isso
// pra cair no código de projeto.
async function importSharedFolderByCode(code) {
  const errorEl = document.getElementById('po-proj-fav-error');
  const statusEl = document.getElementById('po-proj-import-status');
  const { data, error } = await supabaseClient.rpc('get_shared_folder', { p_code: code });
  if (error) {
    // migration 195 não rodou: não é erro de pasta, deixa o fluxo de projeto seguir
    if (/get_shared_folder|function|does not exist/i.test(error.message || '')) return false;
    throw error;
  }
  const rows = Array.isArray(data) ? data : (data ? [data] : []);
  if (!rows.length) return false;
  const folder = rows[0].folder;
  if (!confirm(I18n.t('fav.folder_import_confirm', { folder, n: rows.length }))) return true;
  const payloads = rows.map((r) => ({
    client_user_id: currentUser.id,
    name: r.name,
    slots: r.slots,
    wall_width_mm: r.wall_width_mm,
    wall_shape: r.wall_shape,
    wall_widths_mm: r.wall_widths_mm,
    ...(r.wall_segments ? { wall_segments: r.wall_segments } : {}),
    ...(r.thumbnail_data_url ? { thumbnail_data_url: r.thumbnail_data_url } : {}),
    ...(r.ai_preview_url ? { ai_preview_url: r.ai_preview_url } : {}),
    client_folder: folder
  }));
  const { data: ins, error: insErr } = await supabaseClient.from('user_projects').insert(payloads).select('id');
  if (insErr) throw insErr;
  const input = document.getElementById('po-proj-import-code');
  if (input) input.value = '';
  if (statusEl) statusEl.textContent = I18n.t('fav.folder_import_success', { folder, n: (ins || []).length });
  if (errorEl) errorEl.style.display = 'none';
  if (typeof loadProjectFavoritesList === 'function') loadProjectFavoritesList();
  return true;
}

// Busca um projeto pelo código (function SECURITY DEFINER get_shared_project,
// migration 147 — não é uma policy de SELECT aberta, só devolve a linha
// exata que bate com o código) e abre no editor, SEM salvar sozinho — quem
// importou revisa e decide clicando em "Salvar" (vira INSERT novo,
// client_user_id = quem está logado, dono original intacto).
async function openSharedProjectByCode(rawCode) {
  const errorEl = document.getElementById('po-proj-fav-error');
  const statusEl = document.getElementById('po-proj-import-status');
  if (errorEl) errorEl.style.display = 'none';
  if (statusEl) statusEl.textContent = '';
  if (!currentUser) {
    if (errorEl) { errorEl.textContent = I18n.t('fav.need_login'); errorEl.style.display = 'block'; }
    return;
  }
  // Aceita tanto o link inteiro colado quanto só o código.
  let code = (rawCode || '').trim();
  const fromLink = code.match(/[?&]importProject=([A-Za-z0-9]+)/i);
  const fromFolderLink = code.match(/[?&]importFolder=([A-Za-z0-9]+)/i);
  if (fromLink) code = fromLink[1];
  if (fromFolderLink) code = fromFolderLink[1];
  code = code.toUpperCase();
  if (!code) return;
  try {
    // link de PASTA (migration 195): importa a pasta e para por aqui
    if (fromFolderLink) {
      if (!(await importSharedFolderByCode(code)) && errorEl) {
        errorEl.textContent = I18n.t('project.import_error_notfound'); errorEl.style.display = 'block';
      }
      return;
    }
    const { data, error } = await supabaseClient.rpc('get_shared_project', { p_code: code });
    if (error) throw error;
    const source = Array.isArray(data) ? data[0] : data;
    if (!source) {
      // código solto colado na caixa: pode ser de PASTA
      if (!fromLink && await importSharedFolderByCode(code)) return;
      if (errorEl) { errorEl.textContent = I18n.t('project.import_error_notfound'); errorEl.style.display = 'block'; }
      return;
    }
    const input = document.getElementById('po-proj-import-code');
    if (input) input.value = '';
    await restoreFavoriteProject({
      id: null, // força INSERT novo ao salvar — nunca aponta pro projeto do dono original
      name: I18n.t('project.import_copy_name', { name: source.name }),
      slots: source.slots,
      wall_width_mm: source.wall_width_mm,
      wall_shape: source.wall_shape,
      wall_widths_mm: source.wall_widths_mm,
      wall_segments: source.wall_segments,
      floor_texture: source.floor_texture || null,
      geometria: source.geometria || null,
      bancada: source.bancada || null,
      ai_preview_url: null
    }, false);
    // nome do projeto original (10/11, Matt): aparece no canto da tela e já
    // vem preenchido quando clicar em Salvar
    window.projectImportedName = source.name || null;
    projectDirty = true; // cópia ainda não gravada na conta de quem abriu
    refreshProjectSaveIndicator();
    if (typeof refreshProjectCanvasName === 'function') refreshProjectCanvasName();
    if (statusEl) statusEl.textContent = I18n.t('project.import_success', { name: source.name });
  } catch (err) {
    if (errorEl) { errorEl.textContent = err.message || String(err); errorEl.style.display = 'block'; }
  }
}

const projImportBtn = document.getElementById('po-proj-import-btn');
const projImportInput = document.getElementById('po-proj-import-code');
if (projImportBtn && projImportInput) {
  projImportBtn.addEventListener('click', () => openSharedProjectByCode(projImportInput.value));
  projImportInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') openSharedProjectByCode(projImportInput.value); });
}

// Link clicado direto (?importProject=CODE) — abre sozinho assim que há
// sessão, mesmo padrão de maybeOpenSharedGalleryPost (portal-04-galeria.js)
// pro post de Galeria compartilhado: chamado depois de showLoggedIn (usa
// currentUser) tanto no init() quanto no submit do login. Tira o parâmetro
// da URL depois de abrir — um F5 acidental não deve reabrir por cima de
// alterações que o cliente já tenha feito.
async function maybeOpenSharedProjectImport() {
  const folderCode = new URLSearchParams(window.location.search).get('importFolder');
  if (folderCode && currentUser) {
    await openSharedProjectByCode('?importFolder=' + folderCode);
    const u = new URL(window.location.href);
    u.searchParams.delete('importFolder');
    window.history.replaceState({}, '', u);
  }
  const code = new URLSearchParams(window.location.search).get('importProject');
  if (!code || !currentUser) return;
  await openSharedProjectByCode(code);
  const url = new URL(window.location.href);
  url.searchParams.delete('importProject');
  window.history.replaceState({}, '', url);
}

// Reconstrói projectSlots a partir da configuração salva (ver
// restoreFavoriteComposition acima pro mesmo raciocínio linha a linha, não
// repetido aqui) — as diferenças: x_mm/z_order em vez de stack_on_id,
// wall_width_mm próprio (ver setProjectWallWidthMm), e cada slot precisa de
// colorOptionsByRole recarregado (loadModuleColors) pra alimentar o painel
// de swatch inline (renderProjectConfigPanel) — a Composição não tem esse
// painel inline, só o configurador completo, então não precisa disso.
// Linha COMPLETA do projeto (slots, paredes, geometria, bancada, imagens…)
// — a lista de "My Projects" só traz o básico (ver loadProjectFavoritesList).
// select('*') pega as colunas opcionais que existirem no banco.
async function fetchProjectFullRow(proj) {
  // SEMPRE relê do banco (24/11, caso joackim: "perdi 2x o projeto salvo").
  // Antes, linha já buscada uma vez (_fullRow) não era buscada de novo: abrir,
  // salvar, voltar pra lista e abrir DE NOVO o mesmo card trazia a versão
  // ANTIGA guardada na memória — e salvar em cima dela apagava o que estava
  // salvo de verdade. Uma consulta a mais por abertura; nunca versão velha.
  if (!proj || !proj.id) return proj;
  const { data, error } = await supabaseClient.from('user_projects').select('*').eq('id', proj.id).single();
  if (error) throw error;
  Object.assign(proj, data, { _fullRow: true });
  return proj;
}

// Monta slots de projeto a partir de configs salvas (formato de
// serializeProjectSlots). Extraído de restoreFavoriteProject em 15/11 pra
// Galeria de Favoritos (portal-39) inserir módulos/grupos salvos no projeto
// aberto com o MESMO motor da abertura de projeto. Não mexe em projectSlots.
async function buildProjectSlotsFromConfigs(slotConfigs) {
  slotConfigs = Array.isArray(slotConfigs) ? slotConfigs : [];
  if (!allModules.length) await loadModules();
  // (slotConfigs vem do parâmetro)

  const pieceColorOverrideColorIds = slotConfigs.flatMap((s) =>
    Object.values(s.piece_color_overrides || {}).flatMap((perRole) => Object.values(perRole).map((e) => e.color_id))
  );
  const colorIds = [...new Set(
    slotConfigs.flatMap((s) => (s.selected_colors || []).map((c) => c.color_id))
      .concat(pieceColorOverrideColorIds)
      .filter(Boolean)
  )];
  const hingeIds = [...new Set(slotConfigs.map((s) => s.hinge_model_id).filter(Boolean))];
  const slideIds = [...new Set(slotConfigs.map((s) => s.slide_model_id).filter(Boolean))];
  const [colorsRes, hingeRes, slideRes] = await Promise.all([
    colorIds.length ? supabaseClient.from('colors').select('*').in('id', colorIds) : { data: [] },
    hingeIds.length ? supabaseClient.from('hinge_models').select('*').in('id', hingeIds) : { data: [] },
    slideIds.length ? supabaseClient.from('slide_models').select('*').in('id', slideIds) : { data: [] }
  ]);
  const colorById = new Map((colorsRes.data || []).map((c) => [c.id, c]));
  const hingeById = new Map((hingeRes.data || []).map((h) => [h.id, h]));
  const slideById = new Map((slideRes.data || []).map((s) => [s.id, s]));

  // ABRIR RÁPIDO (13/10, Matt: "tá demorando pra dar load nos projetos").
  // Medido no closet de 15 módulos: 10 s, 62 requisições EM SÉRIE (4 por
  // slot — peças, cores, presets, módulo), repetindo o mesmo módulo 11×.
  // Agora: busca cada módulo DISTINTO uma vez só, todos em paralelo, e cada
  // slot recebe a própria CÓPIA (peças clonadas; mapa de cores copiado) —
  // o Construtor muda slot.colorOptionsByRole/pieces por slot, então
  // compartilhar o objeto entre slots vazaria. O global moduleColorsByRole
  // continua sendo setado por slot, igual loadModuleColors fazia (o
  // fallback de cor abaixo lê dele).
  const distinctIds = [...new Set(slotConfigs.map((c) => c.module_id).filter((id) => allModules.some((m) => m.id === id)))];
  const moduleData = new Map();
  await Promise.all(distinctIds.map(async (id) => {
    const [pieces, colorsByRoleRaw, presets] = await Promise.all([
      loadRecursivePiecesForModule(id),
      fetchModuleColorsByRoleRaw(id),
      fetchModuleLockedDimensionPresets(id)
    ]);
    moduleData.set(id, { pieces: pieces || [], colorsByRoleRaw: colorsByRoleRaw || {}, presets });
  }));
  const clonePieces = (list) => { try { return structuredClone(list); } catch (e) { return JSON.parse(JSON.stringify(list)); } };

  const restored = [];
  let skipped = 0;
  for (const cfg of slotConfigs) {
    const module = allModules.find((m) => m.id === cfg.module_id);
    if (!module) { skipped += 1; continue; }
    const md = moduleData.get(module.id);
    const piecesList = md ? clonePieces(md.pieces) : [];
    if (!piecesList || piecesList.length === 0) { skipped += 1; continue; }
    const optionalIds = cfg.selected_optional_ids || [];
    const effectivePieces = piecesList.filter((p) => !p.client_optional || optionalIds.includes(p.id));
    moduleColorsByRole = Object.assign({}, md.colorsByRoleRaw); // cópia por slot do mesmo global que loadModuleColors preenchia
    // Valores de largura/altura TRAVADOS (module.width_locked/height_locked)
    // — precisa buscar de novo aqui (o slot restaurado é um objeto NOVO,
    // não carrega nada do que insertProjectModuleDefault já tinha buscado
    // da 1ª vez) pras setinhas de esticar do canvas funcionarem também num
    // projeto salvo recarregado (pedido do usuário 2026-07-26, ver
    // widthPresetsMm/heightPresetsMm no slot).
    const lockedDimensionPresets = md.presets;
    const selectedColorsResolved = [...(cfg.selected_colors || [])];
    const colorsByRole = {};
    selectedColorsResolved.forEach((sc) => {
      const color = colorById.get(sc.color_id);
      if (color) colorsByRole[sc.role_id] = color;
    });
    // Autocura (2026-07-21) — projetos salvos ANTES do fix de
    // insertProjectModuleDefault (clicar na biblioteca insere direto)
    // gravaram selected_colors VAZIO mesmo com peça exigindo cor, e o
    // slot inteiro era pulado no restore ("Nenhuma cor selecionada para a
    // peça X", relatado pelo usuário — projeto "bed3"). Em vez de só
    // corrigir daqui pra frente, preenche aqui também qualquer papel de
    // cor que as peças REALMENTE usam (recursivo, ver
    // collectUsedColorRoleIds) mas que ficou faltando — com a 1ª opção
    // disponível do catálogo, mesmo critério de "cor padrão" que
    // insertProjectModuleDefault já usa pra módulo novo. Atualiza
    // selectedColorsResolved junto, pra "Salvar alterações" gravar o
    // preenchimento de volta e o projeto parar de precisar disso a cada load.
    collectUsedColorRoleIds(effectivePieces).forEach((roleId) => {
      if (colorsByRole[roleId]) return;
      const fallback = (moduleColorsByRole[roleId] || [])[0];
      if (!fallback) return;
      colorsByRole[roleId] = fallback;
      const idx = selectedColorsResolved.findIndex((sc) => sc.role_id === roleId);
      const entry = { role_id: roleId, role_name: (colorRolesCache.find((r) => r.id === roleId) || {}).name || null, color_id: fallback.id, color_name: fallback.name };
      if (idx >= 0) selectedColorsResolved[idx] = entry; else selectedColorsResolved.push(entry);
    });
    const hingeModel = cfg.hinge_model_id ? (hingeById.get(cfg.hinge_model_id) || null) : null;
    const slideModel = cfg.slide_model_id ? (slideById.get(cfg.slide_model_id) || null) : null;
    const pieceColorOverrides = {};
    Object.keys(cfg.piece_color_overrides || {}).forEach((pieceId) => {
      const perRole = cfg.piece_color_overrides[pieceId];
      const resolved = {};
      Object.keys(perRole).forEach((roleId) => {
        const color = colorById.get(perRole[roleId].color_id);
        if (color) resolved[roleId] = color;
      });
      if (Object.keys(resolved).length) pieceColorOverrides[pieceId] = resolved;
    });
    let result;
    try {
      result = module.is_decoration
        ? { total: 0, breakdown: [] }
        : Pricing.calculateModulePrice({
          module, pieces: effectivePieces, colorsByRole, hingeModel, slideModel,
          shelfQuantities: cfg.shelf_quantities || {}, dimOverrides: cfg.dim_overrides || {},
          pieceColorOverrides,
          width_mm: cfg.width_mm, height_mm: cfg.height_mm, depth_mm: cfg.depth_mm,
          markupMultiplier: resolveMarkupMultiplierForModule(module)
        });
    } catch (calcErr) { skipped += 1; continue; } // catálogo mudou e a config não fecha mais
    restored.push({
      id: cfg.id || newProjectSlotId(),
      wall_index: Number(cfg.wall_index || 0), // clampado mais abaixo, depois que a forma/parede é restaurada
      x_mm: Number(cfg.x_mm || 0),
      floor_height_mm: Number(cfg.floor_height_mm || 0),
      z_order: Number(cfg.z_order || 0),
      // Módulo ILHA (2026-08-08, ver isFloorSlot) — projeto salvo antes
      // disso não tem `placement` nenhum e cai em 'wall', idêntico a antes.
      placement: cfg.placement === 'floor' ? 'floor' : 'wall',
      floor_x_mm: Number(cfg.floor_x_mm || 0),
      floor_z_mm: Number(cfg.floor_z_mm || 0),
      floor_rotation_deg: Number(cfg.floor_rotation_deg || 0),
      // Movimentação/Rotação fina 3 eixos (2026-08-23) — ver
      // serializeProjectSlots (portal-08-projetos-paredes.js). Projeto
      // salvo antes disso não tem essas chaves, cai no default 0.
      fineOffsetZMm: Number(cfg.fine_offset_z_mm || 0),
      // filho de painel (modo ocupação, 02/12): volta o vínculo salvo
      ...(cfg.ocupacao_anexo && cfg.ocupacao_anexo.to != null ? {
        attached_to_slot_id: cfg.ocupacao_anexo.to, attached_face: cfg.ocupacao_anexo.face,
        attached_slide_right_mm: Number(cfg.ocupacao_anexo.r || 0), attached_slide_up_mm: Number(cfg.ocupacao_anexo.u || 0),
        attached_slide_normal_mm: Number(cfg.ocupacao_anexo.n || 0), attached_rotation_offset_deg: 0,
        attached_free_position: true, attached_via_ocupacao: true
      } : {}),
      fineOffsetYMm: Number(cfg.fine_offset_y_mm || 0),
      tampFloorExtraMm: Number(cfg.tamp_floor_extra_mm || 0),
      fineRotXDeg: Number(cfg.fine_rot_x_deg || 0),
      fineRotYDeg: Number(cfg.fine_rot_y_deg || 0),
      fineRotZDeg: Number(cfg.fine_rot_z_deg || 0),
      module,
      pieces: effectivePieces,
      colorOptionsByRole: moduleColorsByRole,
      colorsByRole,
      selectedColors: selectedColorsResolved,
      pieceColorOverrides,
      userTex: cfg.user_tex || null, // textura própria (30/11, portal-65 reaplica)
      hingeModel, slideModel,
      width_mm: cfg.width_mm, height_mm: cfg.height_mm, depth_mm: cfg.depth_mm,
      shelfQuantities: cfg.shelf_quantities || {},
      dimOverrides: cfg.dim_overrides || {},
      selectedOptionalIds: optionalIds,
      // removedPieceIds (2026-08-20): peça removida manualmente pelo
      // cliente ("Peças do móvel") — fica de fora de `pieces` acima (que
      // guarda a árvore INTEIRA, igual selectedOptionalIds) e é filtrada
      // depois por projectSlotEffectivePieces junto com layoutPieces.
      removedPieceIds: cfg.removed_piece_ids || [],
      ledConfigs: cfg.led_configs || {}, // LED embutido (2026-09-30)
      pieceAdjustments: cfg.piece_adjustments || {}, // ajuste manual de peça (2026-10-02)
      // Construtor de armário: a árvore volta como veio (o motor só a lê
      // quando a janela abre). Projeto salvo antes disso não tem a chave.
      layout: cfg.layout || null,
      // Modelo de porta (migration 188) — sem a chave = Flat (padrão).
      doorModelId: cfg.door_model_id || null,
      // Modelo só de uma porta (2026-12-03) — { chave: modelId | '' }
      doorModelPorPeca: cfg.door_model_por_peca || null,
      // Modelo de gaveta (migration 203) — sem a chave = Standard.
      drawerModelId: cfg.drawer_model_id || null,
      // Puxador (2026-11-13) — sem a chave = sem puxador.
      handle: cfg.handle || null,
      // Grupo de módulos (2026-09-03) — projeto salvo antes disso não tem
      // essas chaves, cai em null/null (avulso), igual sempre foi. Ver
      // serializeProjectSlots (portal-08-projetos-paredes.js).
      group_id: cfg.group_id || null,
      group_name: cfg.group_name || null,
      result,
      thumbnail_data_url: cfg.thumbnail_data_url || null,
      widthPresetsMm: lockedDimensionPresets.width,
      heightPresetsMm: lockedDimensionPresets.height,
      // Ver mesmo comentário em insertProjectModuleDefault — dropdown de
      // SKU no painel da direita precisa do rótulo, não só do mm.
      widthPresetsLabeled: lockedDimensionPresets.widthLabeled,
      heightPresetsLabeled: lockedDimensionPresets.heightLabeled
    });
  }
  return { restored, skipped };
}

async function restoreFavoriteProject(fav, bindAsFavorite = true) {
  // projeto congelado (migration 179) nunca vira o projeto "em edição" —
  // se chegar aqui por algum caminho, abre como rascunho sem vínculo
  if (fav && fav.frozen_order_id) bindAsFavorite = false;
  window.projectImportedName = null; // outro projeto abriu: esquece o nome do importado
  if (typeof projSearchLembraAbas !== 'undefined') projSearchLembraAbas = false; // outro projeto: "Add cabinet" na 1ª aba
  const errorEl = document.getElementById('po-proj-fav-error') || document.getElementById('po-proj-error');
  if (errorEl) errorEl.style.display = 'none';
  try {
    // Corrida no login: allModules só fica pronto depois de um showLoggedIn()
    // assíncrono (loadColorRoles → ... → loadModules, no fim da cadeia — ver
    // showLoggedIn). Clicar "Carregar no Projeto" rápido demais (ex.: acabou
    // de logar/recarregar a página) pega allModules ainda vazio ([]) — e
    // TODO módulo salvo é pulado por engano (.find nunca acha nada num
    // array vazio), mesmo o módulo existindo de verdade no catálogo. Isso
    // bate exatamente com o relato do usuário: "6 de 6" pulados, 100% —
    // sinal de allModules vazio, não de módulo realmente apagado.
    const { restored, skipped } = await buildProjectSlotsFromConfigs(Array.isArray(fav.slots) ? fav.slots : []);


    // Vai pra aba Projetos ANTES de atribuir os dados novos — o canvas
    // (renderProjectCanvas) mede o clientWidth do wrap pra calcular a escala
    // px/mm, e isso só funciona com display:block (mesmo motivo do
    // comentário em "if (btn.dataset.tab === 'po-tab-projects')" no listener
    // de troca de aba, mais abaixo neste arquivo).
    const projTabBtn = document.querySelector('#po-sidebar .portal-tab-btn[data-tab="po-tab-projects"]');
    if (projTabBtn) projTabBtn.click();

    // Forma/largura das paredes (migration 058) — projeto salvo ANTES desta
    // funcionalidade não tem wall_shape/wall_widths_mm, só o wall_width_mm
    // antigo (1 parede só): cai em 'single' com essa largura, mesmo
    // comportamento de sempre.
    const restoredShape = (fav.wall_shape && PROJECT_WALL_ROLES_BY_SHAPE[fav.wall_shape]) ? fav.wall_shape : 'single';
    const restoredRoleCount = PROJECT_WALL_ROLES_BY_SHAPE[restoredShape].length;
    let restoredWidths = Array.isArray(fav.wall_widths_mm) ? fav.wall_widths_mm.map((w) => Number(w) || PROJECT_WALL_WIDTH_DEFAULT_MM) : [];
    if (!restoredWidths.length) restoredWidths = [Number(fav.wall_width_mm) || PROJECT_WALL_WIDTH_DEFAULT_MM];
    while (restoredWidths.length < restoredRoleCount) restoredWidths.push(PROJECT_WALL_WIDTH_DEFAULT_MM);
    restoredWidths = restoredWidths.slice(0, restoredRoleCount).map((w) => clamp(w, PROJECT_WALL_WIDTH_MIN_MM, PROJECT_WALL_WIDTH_MAX_MM));

    projectWallShape = restoredShape;
    projectWallWidthsMm = restoredWidths;
    // Paredes desenhadas, quando o projeto foi salvo com elas. Sem esta chave
    // (projeto antigo), a lista fica vazia e getProjectWallGeometry segue pelo
    // caminho das formas fixas, exatamente como sempre foi.
    projectWallSegments = Array.isArray(fav.wall_segments) ? fav.wall_segments : [];
    // Piso do ambiente (migration 221) — sem a chave: piso liso de sempre.
    if (typeof restoreProjectFloor === 'function') restoreProjectFloor(fav.floor_texture || null);
    if (typeof restoreProjectGeometria === 'function') restoreProjectGeometria(fav.geometria || null);
    if (typeof restoreProjectBancada === 'function') restoreProjectBancada(fav.bancada || null);
    projectActiveWallIndex = Math.max(PROJECT_WALL_ROLES_BY_SHAPE[restoredShape].indexOf('main'), 0);
    persistProjectWallConfig();
    refreshProjectWallShapeButtons();
    refreshProjectWallTabs();

    // Só agora dá pra clampar wall_index com segurança (já sabemos quantas
    // paredes o ambiente restaurado tem de verdade) — módulo apontando pra
    // uma parede que não existe mais cai na primeira.
    //
    // BUG CORRIGIDO (2026-09-03, relato do usuário: "salvei um projeto bem
    // grande com 3 paredes de moveis, ao reabri-lo... todos os modulos das
    // outras paredes foram parar na primeira parede"). Usava
    // restoredRoleCount — PROJECT_WALL_ROLES_BY_SHAPE[restoredShape].length,
    // do sistema ANTIGO de formas fixas (single/double/U). Desde a "Ajustar
    // paredes" (2026-08-13) o ambiente é uma PLANTA DESENHADA
    // (projectWallSegments) e wall_shape fica 'single' PRA SEMPRE em
    // qualquer projeto novo — restoredRoleCount vinha sempre 1, e todo
    // módulo de wall_index >= 1 (ou seja, de qualquer parede que não a
    // primeira) era jogado de volta pra 0 aqui, mesmo com o dado certo já
    // salvo no banco. Mesma classe de bug já corrigida em
    // getProjectWallCount() (ver comentário lá, "QUANTAS PAREDES O AMBIENTE
    // TEM, DE VERDADE") — esta chamada específica tinha ficado de fora
    // daquela auditoria. getProjectWallCount() já lê projectWallSegments
    // (atribuído 3 linhas acima) quando existe, senão cai no mesmo legado
    // de antes — projeto salvo no modelo velho continua funcionando igual.
    const restoredWallCount = getProjectWallCount();
    restored.forEach((slot) => {
      if (isFloorSlot(slot)) return; // ilha não pertence a parede nenhuma
      if (slot.wall_index < 0 || slot.wall_index >= restoredWallCount) slot.wall_index = 0;
    });

    projectSlots = restored;
    // Construtor de armário: o projeto salvo traz a ÁRVORE (slot.layout), não
    // as peças. Carrega o catálogo de agregados e refaz a geometria em
    // background — ver hydrateProjectLayoutPieces.
    hydrateProjectLayoutPieces();
    selectedProjectSlotId = null;
    project3DLastFitKey = null; // projeto TROCOU inteiro — reenquadra a câmera 3D mesmo se a chave coincidir (ver comentário na declaração)
    refreshProjectWallWidthInput();
    loadedProjectFavorite = bindAsFavorite ? { id: fav.id, name: fav.name, ai_preview_url: fav.ai_preview_url || null, client_folder: fav.client_folder || null, updated_at: fav.updated_at || null } : null;
    // dados do cliente vêm junto do projeto salvo; projeto importado de
    // link/galeria chega sem (não carrega dado de cliente de outra conta)
    if (typeof setProjectClientInfo === 'function') setProjectClientInfo(fav.client_info || null);
    refreshProjectFavoriteButtons();
    renderProjectCanvas();
    projectDirty = false; // acabou de carregar do banco, nada pendente ainda
    refreshProjectSaveIndicator();
    resetProjectUndo();    // projeto TROCOU inteiro — ver comentário em resetProjectUndo

    const statusEl = document.getElementById('po-proj-fav-status');
    if (statusEl) {
      statusEl.textContent = I18n.t('project.loaded_status', { name: fav.name })
        + (skipped > 0 ? ' ' + I18n.t('project.load_partial', { n: skipped }) : '');
      setTimeout(() => { statusEl.textContent = ''; }, 6000);
    }
    const restoreResult = { ok: true, skipped }; // usado pelo envio da pasta inteira (10/11)

    // Recálculo do valor cacheado AO ABRIR (migration 076 — "só quando abre
    // ele recalcula"): atualiza cached_value_usd em background com os preços
    // ATUAIS do catálogo (o cache do salvar pode ter ficado velho se preço/
    // margem mudou desde então). Fire-and-forget de propósito: roda DEPOIS
    // do restore completo (computeProjectSlotsTotal mexe no global
    // moduleColorsByRole — não pode rodar em paralelo com o restore), nunca
    // atrasa a abertura nem quebra nada se falhar (coluna ausente, rede).
    // Só o projeto que abriu — a lista continua sem recálculo em massa.
    if (bindAsFavorite && fav.id) {
      (async () => {
        try {
          const total = await computeOpenProjectLiveTotal();
          if (total != null && loadedProjectFavorite && loadedProjectFavorite.id === fav.id) {
            await supabaseClient.from('user_projects').update({ cached_value_usd: total }).eq('id', fav.id);
            // 22/11: a Central guarda a lista em memória — sem isto ela seguia com o
            // valor velho do projeto depois de ele ser recalculado aqui.
            try { if (typeof cxState !== 'undefined' && cxState) cxState.scope = null; } catch (eCx) { /* sem a Central nova */ }
          }
        } catch (e) { /* silencioso — cache é só conveniência */ }
      })();
    }
    return restoreResult;
  } catch (err) {
    if (errorEl) {
      errorEl.textContent = I18n.t('project.load_error', { msg: err.message || String(err) });
      errorEl.style.display = 'block';
    }
    return { ok: false, error: err };
  }
}

// ---------- GERAR IMAGEM COM IA + GALERIA PARA PROJETOS (migration 056) ----------
// Cópia adaptada do bloco da Composição (generateAiPreviewForGallery/
// publishCompositionToGallery e os helpers que eles chamam — ver comentários
// perto de cada um lá pro raciocínio completo, não repetido aqui) operando
// em cima de projectSlots/ViewerProject em vez de compositionSlots/
// ViewerComposition. gallery_posts ganha source_type='project' +
// wall_width_mm (migration 056) pra "Personalizar" saber reconstruir de
// volta na aba Projetos (ver restoreGalleryPostAsProject mais abaixo).

// Largura = a da PAREDE (getProjectWallWidthMm), não a soma dos módulos
// (teria vãos vazios contados errado) — equivalente a
// computeCompositionTotalsMm(), que soma colunas em vez disso.
function computeProjectTotalsMm() {
  if (projectSlots.length === 0) return null;
  let totalHeight = 0;
  let totalDepth = 0;
  projectSlots.forEach((s) => {
    totalHeight = Math.max(totalHeight, Number(s.floor_height_mm || 0) + Number(s.height_mm || 0));
    totalDepth = Math.max(totalDepth, Number(s.depth_mm || 0));
  });
  return { totalWidth: getProjectWallWidthMm(), totalHeight, totalDepth };
}

function aggregateColorsUsedForProject() {
  const byColorId = new Map();
  projectSlots.forEach((slot) => {
    (slot.selectedColors || []).forEach((c) => { if (c.color_id) byColorId.set(c.color_id, c); });
    Object.values(slot.pieceColorOverrides || {}).forEach((perRole) => {
      Object.keys(perRole).forEach((roleId) => {
        const color = perRole[roleId];
        if (color && color.id && !byColorId.has(color.id)) {
          byColorId.set(color.id, { role_id: roleId, role_name: null, color_id: color.id, color_name: color.name });
        }
      });
    });
  });
  return [...byColorId.values()];
}

function aggregateColorsUsedPerModuleForProject() {
  const byModule = new Map(); // moduleName -> Map(colorId -> colorEntry)
  projectSlots.forEach((slot) => {
    const moduleName = (slot.module && slot.module.name) || '?';
    if (!byModule.has(moduleName)) byModule.set(moduleName, new Map());
    const colorMap = byModule.get(moduleName);
    (slot.selectedColors || []).forEach((c) => { if (c.color_id) colorMap.set(c.color_id, c); });
    Object.values(slot.pieceColorOverrides || {}).forEach((perRole) => {
      Object.keys(perRole).forEach((roleId) => {
        const color = perRole[roleId];
        if (color && color.id && !colorMap.has(color.id)) {
          colorMap.set(color.id, { role_id: roleId, role_name: null, color_id: color.id, color_name: color.name });
        }
      });
    });
  });
  return [...byModule.entries()].map(([moduleName, colorMap]) => ({ moduleName, colors: [...colorMap.values()] }));
}

async function buildColorDescriptionForProject() {
  const perModule = aggregateColorsUsedPerModuleForProject();
  if (!perModule.length) return null;
  const allColorIds = [...new Set(perModule.flatMap((m) => m.colors.map((c) => c.color_id)).filter(Boolean))];
  const hexByColorId = new Map();
  if (allColorIds.length) {
    try {
      const { data } = await supabaseClient.from('colors').select('id, swatch_hex').in('id', allColorIds);
      (data || []).forEach((c) => { if (c.swatch_hex) hexByColorId.set(c.id, c.swatch_hex); });
    } catch (err) { /* segue só com o nome, sem hex */ }
  }
  const moduleLabels = perModule
    .map(({ moduleName, colors }) => {
      const names = [...new Set(colors
        .map((c) => {
          if (!c.color_name) return null;
          const hex = hexByColorId.get(c.color_id);
          return hex ? `${c.color_name} (hex aproximado ${hex})` : c.color_name;
        })
        .filter(Boolean))];
      return names.length ? `${moduleName}: ${names.join(', ')}` : null;
    })
    .filter(Boolean);
  return moduleLabels.length ? moduleLabels.join('; ') : null;
}

const MAX_COLOR_REF_PHOTOS_PROJECT = 4;
async function buildColorReferencesForProject() {
  const perModule = aggregateColorsUsedPerModuleForProject();
  if (!perModule.length) return [];
  const colorIds = [...new Set(perModule.flatMap((m) => m.colors.map((c) => c.color_id)).filter(Boolean))];
  if (!colorIds.length) return [];
  const modulesByColorId = new Map();
  perModule.forEach(({ moduleName, colors }) => {
    colors.forEach((c) => {
      if (!c.color_id) return;
      if (!modulesByColorId.has(c.color_id)) modulesByColorId.set(c.color_id, new Set());
      modulesByColorId.get(c.color_id).add(moduleName);
    });
  });
  try {
    const { data } = await supabaseClient.from('colors').select('id, name, texture_url').in('id', colorIds);
    const withPhoto = (data || []).filter((c) => c.texture_url).slice(0, MAX_COLOR_REF_PHOTOS_PROJECT);
    const images = (await Promise.all(withPhoto.map(async (c) => {
      const rawDataUrl = await fetchUrlAsDataUrl(c.texture_url);
      if (!rawDataUrl) return null;
      const dataUrl = await toJpegDataUrl(rawDataUrl);
      const moduleNames = [...(modulesByColorId.get(c.id) || [])].join(', ');
      const label = moduleNames ? `${moduleNames}: ${c.name}` : c.name;
      return { label, dataUrl };
    }))).filter(Boolean);
    return images;
  } catch (err) {
    return [];
  }
}

const MAX_MODULE_REF_PHOTOS_PROJECT = 3;
async function fetchReferencePhotosForProject() {
  const moduleNameById = new Map();
  projectSlots.forEach((s) => { if (s.module && s.module.id) moduleNameById.set(s.module.id, s.module.name); });
  const moduleIds = [...moduleNameById.keys()];
  if (!moduleIds.length) return { moduleRefImages: [] };
  try {
    const { data } = await supabaseClient.from('reference_photos').select('id, module_id, photo_url').in('module_id', moduleIds);
    const firstPhotoByModule = new Map();
    (data || []).forEach((p) => { if (!firstPhotoByModule.has(p.module_id)) firstPhotoByModule.set(p.module_id, p.photo_url); });
    const chosen = [...firstPhotoByModule.entries()].slice(0, MAX_MODULE_REF_PHOTOS_PROJECT);
    const moduleRefImages = (await Promise.all(chosen.map(async ([moduleId, photoUrl]) => {
      const dataUrl = await fetchUrlAsDataUrl(photoUrl);
      return dataUrl ? { moduleName: moduleNameById.get(moduleId) || null, dataUrl } : null;
    }))).filter(Boolean);
    return { moduleRefImages };
  } catch (err) {
    return { moduleRefImages: [] };
  }
}

async function captureProjectAngleReferences() {
  if (!ViewerProject || !ViewerProject.snapshot) return [];
  const angles = [
    { angle: 'three_quarter', label: 'vista 3/4 (referência de geometria)' },
    { angle: 'side', label: 'vista lateral (referência de geometria)' }
  ];
  const images = [];
  for (const { angle, label } of angles) {
    const raw = ViewerProject.snapshot({ angle });
    if (!raw) continue;
    const trimmed = await trimTransparentPng(raw);
    if (trimmed) images.push({ label, dataUrl: trimmed });
  }
  return images;
}

// Versão "limpa" da cena do Projeto só pra tirar o(s) print(s) que viram
// base pra IA — mesmo princípio de renderCompositionForAiSnapshot (ver
// comentário lá). SEMPRE temporária: quem chamar isto tem que chamar
// generateProject3D() de novo depois, pra devolver a cena normal.
function renderProjectForAiSnapshot() {
  if (!ViewerProject || !ViewerProject.available()
    || typeof Viewer3D === 'undefined' || !Viewer3D.buildStandaloneAssembly) {
    return false;
  }
  const cleanSlots = projectSlots.filter((slot) => !(slot.module && slot.module.is_decoration));
  if (!cleanSlots.length) return false;
  const room = { ...viewerRoomEnvConfig(), minimal: true };
  ViewerProject.init('po-proj-3d-canvas');
  // Mesma ramificação single vs. dupla/C-U de generateProject3D (ver
  // comentário lá) — só muda a origem dos slots (cleanSlots, sem decoração).
  // Módulos ILHA (2026-08-08) forçam o caminho multi-parede, mesmo com uma
  // parede só — é renderFreeformWalls quem sabe posicionar por coordenada de
  // mundo (ver a mesma ramificação em generateProject3D).
  const floorAssemblies = buildProjectAssemblies(cleanSlots.filter(isFloorSlot));
  // PLANTA DESENHADA SEMPRE PELO CAMINHO MULTI-PAREDE (2026-08-18): so quem
  // NAO tem wall_segments (projeto salvo no modelo velho de forma fixa) cai
  // no renderFreeform de uma parede centrada na origem. Com planta desenhada
  // a parede pode estar em qualquer lugar/angulo, e quem sabe posicionar por
  // coordenada de mundo e o renderFreeformWalls — mesmo caminho da cena de
  // edicao (renderProjectCanvasFrontCorner), pra os dois 3D concordarem.
  if (!projectWallSegments.length && getProjectWallCount() <= 1 && !floorAssemblies.length) {
    const assemblies = buildProjectAssemblies(cleanSlots);
    ViewerProject.renderFreeform(assemblies, getProjectWallWidthMm() / 1000, room);
  } else {
    const wallsData = getProjectWallGeometry().map((wall) => ({
      ...wall,
      assemblies: buildProjectAssemblies(cleanSlots.filter((s) => !isFloorSlot(s) && Number(s.wall_index || 0) === wall.wallIndex))
    }));
    ViewerProject.renderFreeformWalls(wallsData, room, null, { floorAssemblies });
  }
  return true;
}

let projectGalleryAiPreviewImage = null;
let projectGalleryAiPreviewStatus = null;

const projGalleryPublishToggleBtn = document.getElementById('po-proj-gallery-publish-toggle-btn');
if (projGalleryPublishToggleBtn) {
  projGalleryPublishToggleBtn.addEventListener('click', () => {
    const form = document.getElementById('po-proj-gallery-publish-form');
    if (!form) return;
    const isHidden = form.style.display === 'none';
    if (isHidden) {
      populateGalleryFamilySelect(document.getElementById('po-proj-gallery-room-type'), false);
      projectGalleryAiPreviewImage = null;
      projectGalleryAiPreviewStatus = null;
      document.getElementById('po-proj-gallery-ai-preview-wrap').style.display = 'none';
      const baseWrap = document.getElementById('po-proj-gallery-base-preview-wrap');
      if (baseWrap) baseWrap.style.display = 'none';
    }
    form.style.display = isHidden ? 'block' : 'none';
  });
}

async function generateAiPreviewForProjectGallery() {
  const btn = document.getElementById('po-proj-gallery-generate-ai-btn');
  const previewWrap = document.getElementById('po-proj-gallery-ai-preview-wrap');
  const previewImg = document.getElementById('po-proj-gallery-ai-preview-img');
  const previewHint = document.getElementById('po-proj-gallery-ai-preview-hint');
  const basePreviewWrap = document.getElementById('po-proj-gallery-base-preview-wrap');
  const basePreviewImg = document.getElementById('po-proj-gallery-base-preview-img');
  const errorEl = document.getElementById('po-proj-gallery-publish-error');
  errorEl.style.display = 'none';
  if (!projectSlots.length) {
    errorEl.textContent = I18n.t('fav.need_slots');
    errorEl.style.display = 'block';
    return;
  }
  btn.disabled = true;
  const originalLabel = btn.textContent;
  btn.textContent = I18n.t('gallery.generating_ai_status');
  // Base fixa (2026-08-03, pedido do usuário: "quero que a IA use dessa nova
  // imagem renderizada como base"): se existe foto realista salva pra este
  // projeto (loadedProjectFavorite.ai_preview_url, ver
  // savePhotorealRenderToProject/photoreal.js), ela vira a base mandada ao
  // Gemini em vez de tirar um screenshot novo do 3D — sempre no MESMO
  // tamanho/proporção (4:3 travado no photoreal.js), então
  // padImageToAspectRatio mais abaixo vira no-op pra ela (já bate exato) e a
  // IA nunca precisa redimensionar/inventar nada pra encaixar formato. Sem
  // foto salva, cai no comportamento de sempre (screenshot da cena limpa).
  const photorealBaseUrl = loadedProjectFavorite && loadedProjectFavorite.ai_preview_url;
  let usedCleanScene = false;
  try {
    let trimmedSnapshot;
    if (photorealBaseUrl) {
      trimmedSnapshot = await fetchUrlAsDataUrl(photorealBaseUrl);
    } else {
      usedCleanScene = renderProjectForAiSnapshot();
      // 2+ paredes (L/C-U) usa angle:'corner' (pedido do usuário 2026-07-26:
      // "Imagem de IA 2 paredes ou 3 paredes, camera pegando as duas
      // paredes") — {frontal:true} é quase Z puro, pensado pra 1 parede só,
      // e cortava as laterais fora do print principal. Ver comentário grande
      // em snapshot()/lastFitDir (viewer3d_composition.js).
      const snapshotOptions = getProjectWallCount() > 1 ? { angle: 'corner' } : { frontal: true };
      const rawSnapshot = (ViewerProject && ViewerProject.snapshot) ? ViewerProject.snapshot(snapshotOptions) : null;
      trimmedSnapshot = rawSnapshot ? await trimTransparentPng(rawSnapshot) : null;
    }
    if (!trimmedSnapshot) {
      errorEl.textContent = I18n.t('gallery.generate_ai_no_3d_error');
      errorEl.style.display = 'block';
      return;
    }
    const roomFamilyId = document.getElementById('po-proj-gallery-room-type').value || null;
    const roomLabel = roomFamilyId ? galleryFamilyName(roomFamilyId) : null;
    const aspectRatio = currentGalleryAspectRatio(await getImageAspectRatio(trimmedSnapshot));
    // Preenche a imagem ANTES de mandar pro Gemini, pra ela já sair
    // exatamente na proporção pedida acima (nunca corta/estica o projeto) —
    // ver padImageToAspectRatio, corrige o "muda o projeto pra caber".
    const sourceImageForAi = (await padImageToAspectRatio(trimmedSnapshot, aspectRatioLabelToValue(aspectRatio))) || trimmedSnapshot;

    if (basePreviewImg && basePreviewWrap) {
      basePreviewImg.src = sourceImageForAi;
      basePreviewWrap.style.display = 'block';
    }

    let imageDataUrl = sourceImageForAi;
    let renderStatus = 'failed';
    try {
      const angleRefImages = await captureProjectAngleReferences();
      const [{ moduleRefImages }, colorLabel, colorRefImages] = await Promise.all([
        fetchReferencePhotosForProject(),
        buildColorDescriptionForProject(),
        buildColorReferencesForProject()
      ]);
      const { data: renderData, error: renderError } = await supabaseClient.functions.invoke('generate-gallery-render', {
        body: { imageDataUrl: sourceImageForAi, moduleRefImages, colorLabel, colorRefImages, angleRefImages, roomLabel, aspectRatio }
      });
      if (!renderError && renderData && renderData.imageDataUrl) {
        imageDataUrl = renderData.imageDataUrl;
        renderStatus = 'ready';
      } else {
        console.error('generate-gallery-render falhou (projeto):', renderError, renderData);
        if (renderError && typeof renderError.context?.json === 'function') {
          renderError.context.json().then((body) => console.error('Corpo do erro:', body)).catch(() => {});
        }
      }
    } catch (aiErr) {
      console.error('generate-gallery-render: erro ao chamar a function (projeto):', aiErr);
    }

    projectGalleryAiPreviewImage = imageDataUrl;
    projectGalleryAiPreviewStatus = renderStatus;
    previewImg.src = imageDataUrl;
    previewHint.textContent = renderStatus === 'ready'
      ? I18n.t('gallery.generate_ai_ready_hint')
      : I18n.t('gallery.generate_ai_fallback_hint');
    previewWrap.style.display = 'block';
  } finally {
    if (usedCleanScene) generateProject3D();
    btn.disabled = false;
    btn.textContent = originalLabel;
  }
}

const projGalleryGenerateAiBtn = document.getElementById('po-proj-gallery-generate-ai-btn');
if (projGalleryGenerateAiBtn) projGalleryGenerateAiBtn.addEventListener('click', generateAiPreviewForProjectGallery);

const projGalleryAiPreviewImgEl = document.getElementById('po-proj-gallery-ai-preview-img');
if (projGalleryAiPreviewImgEl) {
  projGalleryAiPreviewImgEl.addEventListener('click', () => {
    if (projGalleryAiPreviewImgEl.src) openGalleryLightbox(projGalleryAiPreviewImgEl.src);
  });
}
const projGalleryBasePreviewImgEl = document.getElementById('po-proj-gallery-base-preview-img');
if (projGalleryBasePreviewImgEl) {
  projGalleryBasePreviewImgEl.addEventListener('click', () => {
    if (projGalleryBasePreviewImgEl.src) openGalleryLightbox(projGalleryBasePreviewImgEl.src);
  });
}

// "⬇️ Baixar" / "↗️ Compartilhar" — mesma coisa da Composição (ver
// downloadGeneratedImage/shareGeneratedImage acima), só lendo
// projectGalleryAiPreviewImage em vez de galleryAiPreviewImage.
const projGalleryAiDownloadBtn = document.getElementById('po-proj-gallery-ai-download-btn');
if (projGalleryAiDownloadBtn) {
  projGalleryAiDownloadBtn.addEventListener('click', () => downloadGeneratedImage(projectGalleryAiPreviewImage, 'projeto'));
}
const projGalleryAiShareBtn = document.getElementById('po-proj-gallery-ai-share-btn');
if (projGalleryAiShareBtn) {
  projGalleryAiShareBtn.addEventListener('click', () => shareGeneratedImage(projectGalleryAiPreviewImage, 'projeto', document.getElementById('po-proj-gallery-ai-preview-hint')));
}

async function publishProjectToGallery() {
  const errorEl = document.getElementById('po-proj-gallery-publish-error');
  const statusEl = document.getElementById('po-proj-gallery-publish-status');
  errorEl.style.display = 'none';
  statusEl.textContent = '';
  if (!currentUser) {
    errorEl.textContent = I18n.t('fav.need_login');
    errorEl.style.display = 'block';
    return;
  }
  if (!projectSlots.length) {
    errorEl.textContent = I18n.t('fav.need_slots');
    errorEl.style.display = 'block';
    return;
  }
  const submitBtn = document.getElementById('po-proj-gallery-publish-submit-btn');
  submitBtn.disabled = true;
  try {
    let imageDataUrl;
    let renderStatus;
    if (projectGalleryAiPreviewImage) {
      imageDataUrl = projectGalleryAiPreviewImage;
      renderStatus = projectGalleryAiPreviewStatus;
    } else {
      // Mesma preferência de generateAiPreviewForProjectGallery: foto
      // realista salva (loadedProjectFavorite.ai_preview_url) vira a base,
      // sem screenshot novo nem re-render da cena limpa.
      const photorealBaseUrlFallback = loadedProjectFavorite && loadedProjectFavorite.ai_preview_url;
      const usedCleanSceneFallback = photorealBaseUrlFallback ? false : renderProjectForAiSnapshot();
      let trimmedSnapshot;
      if (photorealBaseUrlFallback) {
        trimmedSnapshot = await fetchUrlAsDataUrl(photorealBaseUrlFallback);
      } else {
        const rawSnapshot = (ViewerProject && ViewerProject.snapshot) ? ViewerProject.snapshot({ frontal: true }) : null;
        trimmedSnapshot = rawSnapshot ? await trimTransparentPng(rawSnapshot) : null;
      }
      imageDataUrl = trimmedSnapshot;
      renderStatus = trimmedSnapshot ? 'pending' : 'failed';
      if (trimmedSnapshot) {
        try {
          const fallbackFamilyId = document.getElementById('po-proj-gallery-room-type').value || null;
          const fallbackRoomLabel = fallbackFamilyId ? galleryFamilyName(fallbackFamilyId) : null;
          const fallbackAspectRatio = currentGalleryAspectRatio(await getImageAspectRatio(trimmedSnapshot));
          // Mesma correção do preview: preenche pra bater exatamente a
          // proporção pedida ao Gemini antes de mandar (ver padImageToAspectRatio).
          const fallbackSourceImage = (await padImageToAspectRatio(trimmedSnapshot, aspectRatioLabelToValue(fallbackAspectRatio))) || trimmedSnapshot;
          imageDataUrl = fallbackSourceImage;
          const fallbackAngleRefImages = await captureProjectAngleReferences();
          const [{ moduleRefImages }, fallbackColorLabel, fallbackColorRefImages] = await Promise.all([
            fetchReferencePhotosForProject(),
            buildColorDescriptionForProject(),
            buildColorReferencesForProject()
          ]);
          const { data: renderData, error: renderError } = await supabaseClient.functions.invoke('generate-gallery-render', {
            body: { imageDataUrl: fallbackSourceImage, moduleRefImages, colorLabel: fallbackColorLabel, colorRefImages: fallbackColorRefImages, angleRefImages: fallbackAngleRefImages, roomLabel: fallbackRoomLabel, aspectRatio: fallbackAspectRatio }
          });
          if (!renderError && renderData && renderData.imageDataUrl) {
            imageDataUrl = renderData.imageDataUrl;
            renderStatus = 'ready';
          }
        } catch (aiErr) {
          // segue com o screenshot 3D mesmo (renderStatus continua 'pending')
        } finally {
          if (usedCleanSceneFallback) generateProject3D();
        }
      } else if (usedCleanSceneFallback) {
        generateProject3D();
      }
    }

    try {
      imageDataUrl = await uploadGalleryImageToStorage(imageDataUrl);
    } catch (uploadErr) {
      console.error('Falha ao subir imagem da Galeria pro Storage (projeto), mantendo base64:', uploadErr);
    }

    const totalsMm = computeProjectTotalsMm();
    const priceSale = projectSlots.reduce((sum, slot) => sum + Number((slot.result && slot.result.total) || 0), 0);
    const priceCost = projectSlots.reduce((sum, slot) => sum + Number((slot.result && slot.result.cost_total) || 0), 0);
    const isAnonymous = !!document.getElementById('po-proj-gallery-anonymous-chk').checked;
    const familyId = document.getElementById('po-proj-gallery-room-type').value || null;

    const payload = {
      author_user_id: currentUser.id,
      author_display_name: currentUser.email || null,
      is_anonymous: isAnonymous,
      status: 'pending',
      render_status: renderStatus,
      ai_image_data_url: imageDataUrl,
      composition_name: loadedProjectFavorite ? loadedProjectFavorite.name : null,
      family_id: familyId,
      source_type: 'project',
      // Sempre a largura da parede 'main' (não a da parede ativa no
      // momento de publicar) — gallery_posts só guarda 1 número (não passou
      // pela migration 058 de wall_shape/wall_widths_mm ainda), então isso é
      // só um resumo aproximado pra forma dupla/C-U (a peça "Personalizar"
      // de um post assim reabre em 'single', só com essa largura — gap
      // conhecido, não implementado).
      wall_width_mm: getProjectWallWidthMm(Math.max(getProjectWallRoles().indexOf('main'), 0)),
      total_width_mm: totalsMm ? totalsMm.totalWidth : null,
      total_height_mm: totalsMm ? totalsMm.totalHeight : null,
      total_depth_mm: totalsMm ? totalsMm.totalDepth : null,
      price_sale: priceSale,
      price_cost: priceCost,
      colors_used: aggregateColorsUsedForProject(),
      slots: serializeProjectSlots()
    };
    const { error } = await supabaseClient.from('gallery_posts').insert(payload);
    if (error) throw error;
    // Vincula a imagem de IA final (já em URL pública do Storage, ver
    // uploadGalleryImageToStorage acima) ao projeto salvo, se este publish
    // veio de um projeto vinculado em "Meus Projetos" (migration 069) — pra
    // ela também aparecer no card do grid, além de ir pra Galeria pública.
    // Não crítico: publicar sem projeto salvo (loadedProjectFavorite null)
    // ou essa gravação falhando não deve travar o fluxo, a Galeria já foi
    // publicada de qualquer jeito.
    if (loadedProjectFavorite && loadedProjectFavorite.id) {
      try {
        await supabaseClient.from('user_projects').update({ ai_preview_url: imageDataUrl }).eq('id', loadedProjectFavorite.id);
        loadedProjectFavorite.ai_preview_url = imageDataUrl; // mesma base que a próxima geração de IA vai preferir (ver generateAiPreviewForProjectGallery)
      } catch (linkErr) { /* card de "Meus Projetos" só fica sem a imagem de IA */ }
    }
    statusEl.textContent = I18n.t('gallery.publish_success');
    document.getElementById('po-proj-gallery-anonymous-chk').checked = false;
    projectGalleryAiPreviewImage = null;
    projectGalleryAiPreviewStatus = null;
    document.getElementById('po-proj-gallery-ai-preview-wrap').style.display = 'none';
    const baseWrapAfterPublish = document.getElementById('po-proj-gallery-base-preview-wrap');
    if (baseWrapAfterPublish) baseWrapAfterPublish.style.display = 'none';
    setTimeout(() => {
      statusEl.textContent = '';
      document.getElementById('po-proj-gallery-publish-form').style.display = 'none';
    }, 4000);
  } catch (err) {
    errorEl.textContent = err.message || String(err);
    errorEl.style.display = 'block';
  } finally {
    submitBtn.disabled = false;
  }
}

const projGalleryPublishSubmitBtn = document.getElementById('po-proj-gallery-publish-submit-btn');
if (projGalleryPublishSubmitBtn) projGalleryPublishSubmitBtn.addEventListener('click', publishProjectToGallery);

// "Personalizar" num post de PROJETO (source_type='project') — mesma ideia
// de restoreGalleryPostAsComposition (ver acima), só que carrega em
// projectSlots (ver restoreFavoriteProject) + a largura do ambiente salva
// junto (post.wall_width_mm). id null: não existe (nem poderia, RLS
// owner-only) nenhuma user_projects correspondente a um post de outra
// pessoa.
function restoreGalleryPostAsProject(post) {
  restoreFavoriteProject({ id: null, name: post.composition_name || I18n.t('gallery.untitled'), slots: post.slots, wall_width_mm: post.wall_width_mm }, false);
}

// Despacha "Personalizar" pro restore certo conforme source_type do post
// (migration 056) — composição (coluna empilhada, sem largura de ambiente)
// ou projeto (módulos soltos, com wall_width_mm). Usada nos 3 pontos que
// abrem um post da Galeria fora da própria tela (card "Personalizar", link
// compartilhado ?galleryPost=, retomada de login pendente) — cada restore já
// troca de aba sozinho (Composição ou Projetos), então quem chama isto não
// precisa mais decidir a aba na mão.
function restoreGalleryPostBySourceType(post) {
  if (post && post.source_type === 'project') restoreGalleryPostAsProject(post);
  else restoreGalleryPostAsComposition(post);
}

// Delete/Backspace remove o módulo SELECIONADO do projeto (pedido do
// usuário, 2026-07-21: "clicando no modulo e delete ele deve ser deletado
// do projeto") — só age quando: a aba Projetos está visível, tem um módulo
// selecionado (ver selectProjectSlot) e o foco NÃO está num campo de texto
// (senão apagaria o módulo enquanto o cliente só queria apagar uma letra
// digitando a largura/nome de busca, etc.).
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Delete' && ev.key !== 'Backspace') return;
  if (!selectedProjectSlotId) return;
  const projectsTab = document.getElementById('po-tab-projects');
  if (!projectsTab || projectsTab.style.display === 'none') return;
  const active = document.activeElement;
  const tag = active && active.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (active && active.isContentEditable)) return;
  ev.preventDefault();
  removeProjectSlot(selectedProjectSlotId);
});

// ---------- Abas ----------

document.getElementById('po-sidebar').querySelectorAll('.portal-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    // Aviso de alterações não salvas (pedido do usuário 2026-07-29: "depois
    // que mudo a cor dos modulos ja inseridos no projeto ele nao salva essa
    // alteracao... preciso no botao voltar uma mensagem salvar alteracoes")
    // — Projetos SEMPRE foi só-salva-manual (troca de cor, mover, redimensionar,
    // forma da parede... nada disso grava sozinho, só o botão "Salvar
    // projeto"/"Salvar alterações", ver saveProjectFavorite); antes disso não
    // existia nenhum aviso ao sair da aba, então dava pra perder edição sem
    // perceber. projectDirty (ver markProjectDirty) fica true a partir da
    // primeira edição de verdade e só volta a false ao salvar/carregar um
    // projeto — checado aqui, ANTES de qualquer outra coisa no handler, pra
    // cancelar a troca de aba inteira se o cliente desistir no confirm().
    if (
      document.getElementById('po-tab-projects').style.display !== 'none' &&
      btn.dataset.tab !== 'po-tab-projects' &&
      projectDirty &&
      !confirm(I18n.t('project.unsaved_changes_confirm'))
    ) {
      return;
    }
    // Mesmo aviso, agora pra tela do pedido (ver orderDetailHasUnsavedChanges/
    // po-order-detail-back-btn acima) — trocar de aba pelo menu lateral
    // enquanto a tela do pedido está aberta é OUTRO jeito de "sair" dela além
    // do botão "Voltar", e tinha o mesmo buraco (perdia troca de cor em massa
    // pendente/quantidade digitada sem confirmar).
    if (
      document.getElementById('po-order-detail-section').style.display !== 'none' &&
      btn.dataset.tab !== 'po-tab-my-orders' &&
      orderDetailHasUnsavedChanges() &&
      !confirm(I18n.t('order_detail.unsaved_changes_confirm'))
    ) {
      return;
    }
    // Segurança: se o cliente clicar numa aba de verdade enquanto o modal de
    // "escolher módulo da composição" está aberto por cima (ver
    // startCompositionSlotConfig), fecha o modal primeiro — equivalente a
    // cancelar, evita addTargetSlotIndex ficar "preso" e o botão de
    // "Adicionar" com o texto errado na próxima vez.
    if (addTargetSlotIndex !== null) {
      exitCompositionSlotConfig();
    }
    // Mesma segurança acima, pro modal de "configurar módulo do Projeto"
    // (ver startProjectSlotConfig) — nunca fica setado ao mesmo tempo que
    // addTargetSlotIndex.
    if (addTargetProjectSlotId !== null) {
      exitProjectSlotConfig();
    }
    document.getElementById('po-sidebar').querySelectorAll('.portal-tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.portal-tab-page').forEach((page) => { page.style.display = 'none'; });
    const target = document.getElementById(btn.dataset.tab);
    if (target) target.style.display = 'block';
    // Tela cheia ANTES de renderizar: renderProjectCanvas mede o clientWidth
    // do wrap pra calcular a escala px/mm — se a largura mudasse depois, o
    // desenho ficaria na escala da largura antiga até o próximo redraw.
    setProjectFullBleed(btn.dataset.tab === 'po-tab-projects');
    if (btn.dataset.tab === 'po-tab-projects') {
      // display:block já aplicado logo acima — canvas consegue medir
      // clientWidth do wrap agora pra calcular a escala px/mm (ver
      // renderProjectCanvas). Biblioteca reconstruída toda vez (barata,
      // allModules já está em memória) pra pegar módulo novo/alterado.
      renderProjectLibraryFilterBars();
      renderProjectLibrary();
      refreshProjectWallWidthInput();
      renderProjectCanvas();
    }
    if (btn.dataset.tab === 'po-tab-my-orders' && !myOrdersLoaded) {
      loadMyOrders();
    }
    // Recarrega a lista de módulos disponíveis pra colar na foto sempre que
    // a aba abre — o carrinho pode ter mudado desde a última visita.
    if (btn.dataset.tab === 'po-tab-room-view') {
      renderRoomCartPicker();
    }
    if (btn.dataset.tab === 'po-tab-composition') {
      renderCompositionSlots();
    }
    // Favoritos (migration 042) — recarrega a lista a cada visita (pode ter
    // salvo/renomeado/excluído desde a última vez).
    if (btn.dataset.tab === 'po-tab-favorites') {
      loadFavoritesList();
    }
    // Meus Projetos (pedido do usuário, 2026-07-24) — mesma ideia de
    // Favoritos: recarrega a cada visita (loadProjectFavoritesList já
    // existia, só rodava atrás do toggle antigo dentro da aba Projetos).
    if (btn.dataset.tab === 'po-tab-my-projects') {
      loadProjectFavoritesList();
    }
    // Galeria pública (migration 048) — recarrega a cada visita (outros
    // clientes podem ter publicado desde a última vez).
    if (btn.dataset.tab === 'po-tab-gallery') {
      loadGalleryList();
    }
    // Plano de Corte (migration 051) — carrega o catálogo de cores só na
    // primeira visita (cutlistInitialized), já parte com 1 linha vazia.
    if (btn.dataset.tab === 'po-tab-cutting-list') {
      initCuttingListTabIfNeeded();
    }
  });
});

// ---------- Autenticação ----------

// Guarda a composição que o VISITANTE tentou abrir/curtir sem estar logado
// — usada pra retomar a ação assim que o login (email/senha OU Google)
// terminar, em vez de simplesmente cair na tela normal sem contexto. Ver
// openAuthModal/resumePendingGalleryAction.
let pendingGalleryPostForAuth = null;

// Modal de login (pedido do usuário 2026-07-20: "deixa a pagina GALLERY
// publica... ao clicar customizar pedir login") — reaproveita o MESMO
// #po-auth-section de sempre (forms/ids intocados), só que agora abre por
// cima em vez de ser a única coisa na tela. `post` é opcional — quando
// existe, é a composição que o visitante estava tentando abrir (guardada
// em pendingGalleryPostForAuth pra retomar depois do login).
function openAuthModal(post) {
  pendingGalleryPostForAuth = post || null;
  document.getElementById('po-auth-section').classList.add('open');
  document.getElementById('po-login-error').style.display = 'none';
  document.getElementById('po-login-email').focus();
}

function closeAuthModal() {
  document.getElementById('po-auth-section').classList.remove('open');
}

// Chamada depois de login/cadastro bem-sucedido (email+senha OU Google via
// redirect, ver maybeOpenSharedGalleryPost/init) — se o visitante tinha
// clicado em "Customizar" numa composição específica antes de ser
// interrompido pelo login, abre ela agora em vez de só cair na tela normal.
function resumePendingGalleryAction() {
  if (!pendingGalleryPostForAuth) return;
  const post = pendingGalleryPostForAuth;
  pendingGalleryPostForAuth = null;
  restoreGalleryPostBySourceType(post);
}

function showLoggedOut() {
  currentUser = null;
  currentUserProfile = null;
  if (typeof refreshDealerUiVisibility === 'function') refreshDealerUiVisibility();
  closeAuthModal();
  document.getElementById('po-content').style.display = 'block';
  document.getElementById('po-logout-btn').style.display = 'none';
  // Modo visitante (pedido do usuário: Galeria pública) — só a aba Galeria
  // fica acessível na navegação (ver CSS #po-sidebar.guest-mode); o resto
  // do app continua exigindo conta de verdade.
  const sidebar = document.getElementById('po-sidebar');
  if (sidebar) sidebar.classList.add('guest-mode');
  const guestLoginBtn = document.getElementById('po-guest-login-btn');
  if (guestLoginBtn) guestLoginBtn.style.display = 'inline-block';
  const userChip = document.getElementById('po-user-chip');
  if (userChip) userChip.style.display = 'none';
  // Nomes de família (usados em galleryFamilyName, pro filtro/legenda de
  // cada card) normalmente só carregavam em showLoggedIn — visitante
  // também precisa, senão o "Ambiente" do card fica em branco. Tabela
  // pública (sem dado sensível), então seguro tentar mesmo sem sessão; se
  // a RLS um dia mudar pra exigir login, isso só volta a ficar vazio (sem
  // travar nada, ver loadTaxonomyFilters).
  if (typeof loadTaxonomyFilters === 'function') loadTaxonomyFilters().catch(() => {});
  // GALERIA DESLIGADA (15/11, Matt: "galeria pode desativar, não vamos usar
  // isso por hora. quando alguém entrar pode mandar direto pro projeto").
  // Visitante sem conta: nenhuma página aberta, só o login. Religar =
  // PORTAL_GALLERY_ON = true (e tirar o display:none do botão no portal.html).
  if (!PORTAL_GALLERY_ON) {
    document.querySelectorAll('.portal-tab-page').forEach((page) => { page.style.display = 'none'; });
    if (typeof openAuthModal === 'function') openAuthModal();
    return;
  }
  const galleryTabBtn = document.querySelector('#po-sidebar .portal-tab-btn[data-tab="po-tab-gallery"]');
  if (galleryTabBtn) galleryTabBtn.click();
}
const PORTAL_GALLERY_ON = false;

async function showLoggedIn(user) {
  currentUser = user;
  closeAuthModal();
  document.getElementById('po-content').style.display = 'block';
  document.getElementById('po-logout-btn').style.display = 'inline-block';
  // Sai do modo visitante — nav completa de volta, chip de usuário no lugar
  // do botão "Entrar".
  const sidebar = document.getElementById('po-sidebar');
  if (sidebar) sidebar.classList.remove('guest-mode');
  const guestLoginBtn = document.getElementById('po-guest-login-btn');
  if (guestLoginBtn) guestLoginBtn.style.display = 'none';
  const userChip = document.getElementById('po-user-chip');
  if (userChip) userChip.style.display = 'flex';
  // Chip de usuário no nav superior (reskin 2026-07-09) — só exibe o e-mail
  // da sessão logada, não há tabela de perfil/nome cadastrado pra puxar daqui.
  const userNameEl = document.getElementById('po-user-name');
  const userAvatarEl = document.getElementById('po-user-avatar');
  if (userNameEl) userNameEl.textContent = user.email || I18n.t('account.my_account');
  if (userAvatarEl) userAvatarEl.textContent = (user.email || '?').charAt(0).toUpperCase();
  myOrdersLoaded = false;
  currentDraftOrderId = null;
  cartItems = [];
  await loadColorRoles();
  await loadPricingMarkup();
  // Perfil (migration 051) — decide se a aba "Plano de Corte" aparece
  // (só Contractor/Administrador). Precisa vir antes de
  // applyCuttingListTabVisibility, e a config de preço do plano de corte
  // pode carregar em paralelo (não bloqueia o resto do login).
  await ensureOwnUserProfile();
  // Vendedor desativado com sessão ainda aberta (o ban do auth só barra a
  // renovação do token) — sai na hora. Migration 265.
  if (currentUserProfile && currentUserProfile.role === 'vendedor' && currentUserProfile.seller_active === false) {
    alert(I18n.t('nav.dealer_team_login_blocked'));
    try { await supabaseClient.auth.signOut(); } catch (e) { /* ok */ }
    window.location.reload();
    return;
  }
  touchLastActive();
  startActivityHeartbeat();
  await resolveDisplayMarginPct();
  if (typeof loadSellerPricingConfig === 'function') await loadSellerPricingConfig(); // migration 265: vendedor = mesmo preço do dealer
  refreshResaleMarginInput();
  refreshDealerUiVisibility();
  applyCuttingListTabVisibility();
  loadCuttingListPricingSettings();
  await loadTaxonomyFilters();
  await loadModules();
  // Depois de loadModules: refreshProjectAiButton() precisa de allModules
  // preenchido pra saber se existe módulo com função cadastrada.
  await loadProjectAiConfig();
  await loadDraftOrderIfAny();
  // Primeira tela ao entrar = Projetos (pedido do Matt, 13/10: "quando entro
  // no portal a primeira página deve ser a de projects"). Só troca se ainda
  // está na aba padrão do HTML (Novo Orçamento) — link compartilhado/galeria
  // que já levou pra outra aba não é atropelado. Clique de verdade no botão
  // pra passar pelo listener das abas (tela larga, biblioteca e canvas), e
  // DEPOIS de loadModules, senão a biblioteca nasce vazia.
  const abaAtiva = document.querySelector('#po-sidebar .portal-tab-btn.active');
  if (!abaAtiva || abaAtiva.dataset.tab === 'po-tab-new-order' || (!PORTAL_GALLERY_ON && abaAtiva.dataset.tab === 'po-tab-gallery')) {
    // 28/11 (Matt: "quando abre o portal quero direcionar o usuário sempre pra Central de Pedidos").
    // Sem a aba da Central (escondida pra esse usuário), cai em Projetos como antes.
    const centralBtn = document.querySelector('#po-sidebar .portal-tab-btn[data-tab="po-tab-my-orders"]');
    const projBtn = document.querySelector('#po-sidebar .portal-tab-btn[data-tab="po-tab-projects"]');
    if (centralBtn && centralBtn.style.display !== 'none') centralBtn.click();
    else if (projBtn && projBtn.style.display !== 'none') projBtn.click();
  }
}

document.getElementById('po-show-signup').addEventListener('click', (e) => {
  e.preventDefault();
  document.getElementById('po-login-block').style.display = 'none';
  document.getElementById('po-signup-block').style.display = 'block';
});
document.getElementById('po-show-login').addEventListener('click', (e) => {
  e.preventDefault();
  document.getElementById('po-signup-block').style.display = 'none';
  document.getElementById('po-login-block').style.display = 'block';
});

document.getElementById('po-login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errorEl = document.getElementById('po-login-error');
  errorEl.style.display = 'none';
  const email = document.getElementById('po-login-email').value.trim();
  const password = document.getElementById('po-login-password').value;
  const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    // Vendedor desativado pelo dealer (migration 265) = login banido no auth.
    errorEl.textContent = /banned/i.test(error.message || '') ? I18n.t('nav.dealer_team_login_blocked') : error.message;
    errorEl.style.display = 'block';
    return;
  }
  await showLoggedIn(data.user);
  await maybeOpenSharedGalleryPost();
  await maybeOpenSharedProjectImport();
  resumePendingGalleryAction();
});

// Fechar o modal de login: botão X, clicar no fundo escuro, ou Esc — igual
// ao padrão já usado no lightbox da galeria (openGalleryLightbox). Guest
// pode desistir e continuar navegando a Galeria sem logar.
//
// EXCEÇÃO — cadastro (pedido do usuário 2026-09-04: "no cadastro, ao tocar
// fora da tela de login o login fecha"): no celular é fácil tocar fora sem
// querer enquanto preenche nome/e-mail/telefone/senha, e isso fechava o
// modal e jogava tudo digitado fora. Clicar fora só fecha durante a tela de
// LOGIN (2 campos, pouco a perder); durante o CADASTRO (po-signup-block
// visível) só fecha pelo X ou Esc.
document.getElementById('po-auth-modal-close').addEventListener('click', () => { pendingGalleryPostForAuth = null; closeAuthModal(); });
document.getElementById('po-auth-section').addEventListener('click', (ev) => {
  if (ev.target.id !== 'po-auth-section') return;
  const cadastroAberto = document.getElementById('po-signup-block').style.display !== 'none';
  if (cadastroAberto) return;
  pendingGalleryPostForAuth = null;
  closeAuthModal();
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && document.getElementById('po-auth-section').classList.contains('open')) {
    pendingGalleryPostForAuth = null;
    closeAuthModal();
  }
});

// Botão "Entrar" do topo (visitante, modo guest) — abre o modal sem
// composição pendente nenhuma (é só o cliente pedindo pra entrar direto,
// não uma ação interrompida).
const guestLoginBtnEl = document.getElementById('po-guest-login-btn');
if (guestLoginBtnEl) guestLoginBtnEl.addEventListener('click', () => openAuthModal(null));

// Login com Google (pedido do usuário 2026-07-20: "faz ligar com google da
// pessoa pra ser rapido") — supabaseClient.auth.signInWithOAuth manda a
// pessoa pro Google e VOLTA pra esta mesma URL (redirectTo). Se tinha uma
// composição pendente (pendingGalleryPostForAuth), embute ?galleryPost=<id>
// no redirect — maybeOpenSharedGalleryPost() já roda no init() assim que a
// sessão voltar, então reabre a composição certa sozinho, sem precisar de
// nenhum código extra pra esse caminho (diferente do login por senha, que
// não recarrega a página e por isso chama resumePendingGalleryAction()
// direto). Só funciona depois do Matt configurar o provider Google no
// painel do Supabase (Authentication > Providers) + OAuth client no Google
// Cloud Console — sem isso, o Supabase devolve um erro claro (mostrado
// em po-login-error), não trava nada.
document.getElementById('po-google-login-btn').addEventListener('click', async () => {
  const errorEl = document.getElementById('po-login-error');
  errorEl.style.display = 'none';
  const basePath = `${window.location.origin}${window.location.pathname}`;
  const redirectTo = pendingGalleryPostForAuth ? `${basePath}?galleryPost=${pendingGalleryPostForAuth.id}` : basePath;
  const { error } = await supabaseClient.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
  if (error) {
    errorEl.textContent = error.message;
    errorEl.style.display = 'block';
  }
});

document.getElementById('po-signup-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errorEl = document.getElementById('po-signup-error');
  const successEl = document.getElementById('po-signup-success');
  errorEl.style.display = 'none';
  successEl.style.display = 'none';
  const name = document.getElementById('po-signup-name').value.trim();
  const phone = document.getElementById('po-signup-phone').value.trim();
  const email = document.getElementById('po-signup-email').value.trim();
  const password = document.getElementById('po-signup-password').value;
  const { data, error } = await supabaseClient.auth.signUp({
    email, password,
    options: { data: { name, phone } }
  });
  if (error) {
    errorEl.textContent = error.message;
    errorEl.style.display = 'block';
    return;
  }
  // Se o projeto Supabase exige confirmação de e-mail, não há sessão ainda
  // — pede pra checar o e-mail e ir pra tela de login depois de confirmar.
  if (data.session) {
    await showLoggedIn(data.user);
    resumePendingGalleryAction();
  } else {
    successEl.textContent = I18n.t('auth.signup_success');
    successEl.style.display = 'block';
    document.getElementById('po-signup-form').reset();
  }
});

// Mesmo guard de "alterações não salvas" que já existia pra troca de aba
// (ver po-sidebar .portal-tab-btn acima) — faltava aqui, então deslogar
// direto (sem salvar) descartava silenciosamente troca de cor/medida/posição
// feita na aba Projetos ou na tela do pedido: o próximo login carregava de
// novo os dados do banco (a última versão SALVA), que pareciam "voltar pro
// antigo" porque a edição nunca tinha sido persistida.
document.getElementById('po-logout-btn').addEventListener('click', async () => {
  if (
    document.getElementById('po-tab-projects').style.display !== 'none' &&
    projectDirty &&
    !confirm(I18n.t('project.unsaved_changes_confirm'))
  ) {
    return;
  }
  if (
    document.getElementById('po-order-detail-section').style.display !== 'none' &&
    orderDetailHasUnsavedChanges() &&
    !confirm(I18n.t('order_detail.unsaved_changes_confirm'))
  ) {
    return;
  }
  await supabaseClient.auth.signOut();
  showLoggedOut();
});

// Balão de info da peça (duplo-clique no 3D) — mesma lógica de client.js,
// só que lendo a unidade e escrevendo no tooltip com prefixo "po-" (ver
// portal.html). Mostra nome/referência, L/A/P e cor — nunca preço.
function showPieceInfoTooltip(info, clientX, clientY) {
  const tooltip = document.getElementById('po-piece-info-tooltip');
  if (!tooltip) return;
  const unitSelect = document.getElementById('po-unit-select');
  const unit = unitSelect ? unitSelect.value : 'mm';
  const dims = `${I18n.t('dims.width_abbrev')} ${formatDimension(info.width_mm, unit)} × ${I18n.t('dims.height_abbrev')} ${formatDimension(info.height_mm, unit)} × ${I18n.t('dims.depth_abbrev')} ${formatDimension(info.depth_mm, unit)}`;
  tooltip.innerHTML = `
    <button type="button" class="piece-info-close" aria-label="${I18n.t('tooltip.close_label')}">&times;</button>
    <strong>${info.reference || I18n.t('tooltip.piece_fallback')}</strong>
    <div>${dims}</div>
    ${info.color_name ? `<div>${info.color_name}</div>` : ''}
  `;
  tooltip.style.display = 'block';
  positionPieceInfoTooltip(tooltip, clientX, clientY);
  const closeBtn = tooltip.querySelector('.piece-info-close');
  if (closeBtn) closeBtn.addEventListener('click', () => { tooltip.style.display = 'none'; });
}

function positionPieceInfoTooltip(tooltip, clientX, clientY) {
  const rect = tooltip.getBoundingClientRect();
  let left = clientX + 14;
  let top = clientY + 14;
  if (left + rect.width > window.innerWidth) left = clientX - rect.width - 14;
  if (top + rect.height > window.innerHeight) top = clientY - rect.height - 14;
  tooltip.style.left = Math.max(8, left) + 'px';
  tooltip.style.top = Math.max(8, top) + 'px';
}

document.addEventListener('click', (e) => {
  const tooltip = document.getElementById('po-piece-info-tooltip');
  if (tooltip && tooltip.style.display !== 'none' && !tooltip.contains(e.target)) {
    tooltip.style.display = 'none';
  }
});

// Re-renderiza o conteúdo montado dinamicamente em JS (galeria, carrinho,
// meus pedidos, slots de composição) sempre que o idioma muda — esses
// pedaços já chamam I18n.t() na hora de montar a string, então não têm
// data-i18n pra applyStaticTranslations() re-aplicar sozinha, e ficariam
// "congelados" no idioma antigo até o próximo re-render natural.
if (typeof I18n !== 'undefined' && I18n.onLanguageChange) {
  I18n.onLanguageChange(() => {
    if (typeof allModules !== 'undefined' && allModules.length) renderModuleGallery();
    renderCart();
    if (myOrdersLoaded) loadMyOrders();
    if (compositionSlots.length) renderCompositionSlots();
    // Rótulos das linhas do ambiente (Ceiling/altura máx) traduzidos.
    applyViewerRoomEnvironment();
    // Cabeçalho/hint de unidade + textos traduzidos (Sim/Não do veio etc.)
    // da tabela do Plano de Corte — sem data-i18n porque o hint de limites
    // mistura tradução com valor formatado na unidade global (ver
    // updateCutlistUnitLabels/commitCutlistDimensionInput).
    if (typeof cutlistRows !== 'undefined' && cutlistRows.length) renderCutlistTable();
    else if (typeof updateCutlistUnitLabels === 'function') updateCutlistUnitLabels();
  });
}

// ==========================================================================
// Link público de visualização 3D (view3d, NOVO 02/09) — pedido do Matt:
// cliente/montador SEM CONTA abre um link e só vê a cena 3D pronta,
// podendo girar/dar zoom (OrbitControls nativo), sem nenhuma opção de
// editar.
//
// 1ª versão (mesmo dia) reaproveitava o painel "Visualizar 3D" aposentado
// (#po-proj-3d-wrap/generateProject3D) por parecer mais seguro (nunca teve
// arrastar/editar módulo) — só que o Matt testou ao vivo e voltou bugado:
// "depois que subiu jogou todos modulos na primeira parede". Esse painel é
// um caminho raro (só usado por foto realista/exportação AR), enquanto a
// Vista de Canto normal (ViewerProjectEdit, renderProjectCanvas) é o que
// TODO projeto salvo já renderiza certo todo dia — então a troca foi usar
// ESSA MESMA vista também pro visitante (restoreFavoriteProject já a
// desenha sozinho, não precisa chamar mais nada) e, pra não reabrir a porta
// de editar, travar na ORIGEM: attachProject3DEditDrag (o ÚNICO lugar que
// liga clique/arrastar/redimensionar nela, ver portal-06c-projetos-canvas-
// 3d-acoes.js) agora sai cedo se window.PO_VIEW3D_READONLY, setado bem no
// início desta função. O resto da interface (nav, login, biblioteca, painel
// de config, barra de ferramentas inteira, Salvar/Proposta/Enviar/$) fica
// escondido via CSS (body.po-view3d-guest, ver style.css) +
// simplifyToolbarForGuestView (abaixo) — ver bootView3DGuestView, chamado
// no init() ANTES de getSession(), pulando login por completo.
function endView3DBootOverlay() {
  // Tira o overlay "Carregando projeto..." (anti-flash inline no <head>/
  // topo do <body>) — precisa rodar tanto no sucesso quanto no erro, senão
  // um link com código inválido/expirado fica preso na tela de loading pra
  // sempre.
  document.documentElement.classList.remove('po-view3d-boot');
}

async function bootView3DGuestView(code) {
  // Trava attachProject3DEditDrag (portal-06c-projetos-canvas-3d-acoes.js) —
  // é o ÚNICO lugar que liga clique/arrastar/redimensionar na Vista de
  // Canto, então bloquear ALI é suficiente pra reaproveitar essa MESMA vista
  // (a que todo projeto salvo já desenha certo, ao contrário do painel
  // aposentado) sem abrir edição nenhuma pro visitante.
  window.PO_VIEW3D_READONLY = true;
  // Modo leve do renderer (ver viewer3d_composition.js init) — precisa
  // estar setado ANTES da 1ª montagem da cena.
  window.PO_VIEW3D_LIGHT = true;
  // Paredes/piso escondidos de saída (camada "paredes" do botão Camadas) —
  // Matt, 24/09: "deixa invisível as paredes pra agilizar a visualização".
  // applyProjectLayerVisibility roda depois de todo render da Vista de
  // Canto, então basta a camada já estar no conjunto de ocultas.
  if (typeof projectHiddenLayers !== 'undefined' && typeof PROJECT_LAYER_WALLS !== 'undefined') projectHiddenLayers.add(PROJECT_LAYER_WALLS);
  document.body.classList.add('po-view3d-guest');
  // LINHA GROSSA por padrão no link público (Matt, 24/09: "deixa por padrão
  // estilo de linha mais grossa pra ver melhor") — direto no Viewer3D, sem
  // gravar no localStorage (não muda a preferência de quem usa o portal
  // no mesmo navegador). Precisa ser antes da 1ª montagem da cena.
  try { if (typeof Viewer3D !== 'undefined' && Viewer3D.setDrawStyle) Viewer3D.setDrawStyle({ textura: true, contorno: 'grosso', face: 'solido' }); if (typeof pintaBotaoEstilo === 'function') pintaBotaoEstilo('textura_grossas'); } catch (e) { /* segue no padrão */ }
  attachView3DGuestFit();
  const contentEl = document.getElementById('po-content');
  if (contentEl) contentEl.style.display = 'block';
  const errorEl = document.getElementById('po-view3d-guest-error');
  try {
    const { data, error } = await supabaseClient.rpc('get_view3d_project', { p_code: code });
    const source = Array.isArray(data) ? data[0] : data;
    if (error || !source) {
      if (errorEl) { errorEl.textContent = I18n.t('view3d.not_found'); errorEl.style.display = 'block'; }
      endView3DBootOverlay();
      return;
    }
    await restoreFavoriteProject({
      id: null,
      name: source.name,
      slots: source.slots,
      wall_width_mm: source.wall_width_mm,
      wall_shape: source.wall_shape,
      wall_widths_mm: source.wall_widths_mm,
      wall_segments: source.wall_segments,
      floor_texture: source.floor_texture || null,
      geometria: source.geometria || null,
      bancada: source.bancada || null,
      ai_preview_url: null
    }, false);
    // restoreFavoriteProject() já chama renderProjectCanvas() por dentro,
    // que desenha a Vista de Canto (ViewerProjectEdit) sozinha — NÃO chamar
    // generateProject3D() aqui (1ª versão chamava): aquilo pinta um painel
    // separado e raramente exercitado (#po-proj-3d-wrap/ViewerProject, só
    // usado hoje por foto realista/exportação AR) que não estava dando conta
    // de layouts com mais de uma parede direito.
    renderView3DGuestHeader(source.name);
    // white label (Matt, 24/09): a aba do navegador do visitante mostra só o
    // nome do projeto — nada de marca
    document.title = source.name || '3D';
    attachView3DLocatePiece(code);
    simplifyToolbarForGuestView();
  } catch (err) {
    if (errorEl) { errorEl.textContent = I18n.t('view3d.not_found'); errorEl.style.display = 'block'; }
  } finally {
    endView3DBootOverlay();
    // A cena é medida ENQUANTO o overlay de boot ainda esconde o <body>
    // (display:none no html.po-view3d-boot) e o CSS de visitante troca o
    // grid pra 1 coluna — o canvas nascia com a largura errada (Matt, 24/09:
    // "o link abre estranho e depois de clicar em algum botão lá em cima
    // ele fica visualmente melhor"). Um resize depois de o layout assentar
    // faz o ViewerProjectEdit (onResize) reler o tamanho real.
    const remedir = () => { fitView3DGuestCanvas(); try { window.dispatchEvent(new Event('resize')); } catch (e) { /* ignora */ } };
    requestAnimationFrame(remedir);
    setTimeout(remedir, 250);
    // Ainda abria em meia tela até clicar numa vista (Matt, 24/09) — o clique
    // na vista só faz renderProjectCanvas() de novo. Faz o mesmo aqui, já com
    // o layout de visitante assentado e o overlay fora, e remede por cima.
    setTimeout(() => {
      try { if (typeof renderProjectCanvas === 'function' && (projectSlots || []).length) renderProjectCanvas(); } catch (e) { /* mantém o que já desenhou */ }
      remedir();
    }, 400);
    setTimeout(remedir, 1200);
  }
}

// Barra de ferramentas do editor normal (#po-proj-canvas-tools) tem MUITO
// botão que não serve pro visitante (Matt, 02/09, depois de ver o link ao
// vivo: "ainda tem toda aba la em cima, so quero maximo abertura. e vistas.
// mas os botoes salvar, enviar ordem, proposta, preco isso deve ser
// eliminado dessa visualizacao simples. nao precisa renderizar nem
// linhas..."). Em vez de reescrever a barra inteira só pro modo visitante,
// esconde grupo por grupo (cada grupo é um <div class="po-tb-group"> ou
// "po-tb-group-solo", ver portal.html) que NÃO tem nenhum dos botões que
// ficam — Vista (Frontal/Superior) e Projeção (Perspectiva/Paralelo). Tela
// cheia também fica (ajuda o "máximo abertura" pedido). Os filetes
// separadores (.po-tb-sep) somem juntos — o gap do flex já dá o espaçamento
// entre os grupos que sobraram, não precisam de linha divisória.
function simplifyToolbarForGuestView() {
  const tools = document.getElementById('po-proj-canvas-tools');
  if (!tools) return;
  const KEEP_BTN_IDS = [
    'po-proj-view-front-btn', 'po-proj-view-top-btn',
    'po-proj-camproj-btn', 'po-proj-camproj-orto-btn',
    'po-proj-fullscreen-btn'
  ];
  tools.querySelectorAll(':scope > .po-tb-group, :scope > .po-tb-group-solo').forEach((group) => {
    const keep = KEEP_BTN_IDS.some((id) => group.querySelector('#' + id));
    if (!keep) group.style.display = 'none';
  });
  // Tela cheia mora no grupo Projeto desde 25/10 (ao lado do pino): nesse
  // grupo esconde todo o resto (salvar, enviar pro pedido, novo projeto...).
  const fs = document.getElementById('po-proj-fullscreen-btn');
  const fsRow = fs && fs.parentElement;
  if (fsRow) {
    Array.from(fsRow.children).forEach((el) => {
      if (el === fs || KEEP_BTN_IDS.some((id) => el.id === id || el.querySelector('#' + id))) return;
      el.style.display = 'none';
    });
    const lbl = fsRow.parentElement && fsRow.parentElement.querySelector(':scope > .po-tb-label');
    if (lbl && !fsRow.parentElement.querySelector('#po-proj-view-front-btn')) lbl.style.display = 'none';
  }
  tools.querySelectorAll(':scope > .po-tb-sep').forEach((sep) => { sep.style.display = 'none'; });
}

function renderView3DGuestHeader(name) {
  const headerEl = document.getElementById('po-view3d-guest-header');
  const nameEl = document.getElementById('po-view3d-guest-name');
  const toggleBtn = document.getElementById('po-view3d-measurements-toggle-btn');
  if (!headerEl) return;
  headerEl.style.display = 'flex';
  if (nameEl) nameEl.textContent = name || '';
  // Painéis laterais (medidas / lista de itens): um aberto de cada vez, e
  // cada um com o próprio X (24/09, Matt: "quando clico no show measures
  // ele não sai mais dessa tela, não tem fechar" — no celular o painel
  // cobre o botão do topo).
  const itemsBtn = document.getElementById('po-view3d-items-toggle-btn');
  const setMeasureLabel = (open) => { if (toggleBtn) toggleBtn.textContent = I18n.t(open ? 'view3d.measurements_btn_hide' : 'view3d.measurements_btn_show'); };
  window.closeView3DGuestPanels = () => {
    ['po-view3d-guest-measurements', 'po-view3d-guest-items'].forEach((id) => { const el = document.getElementById(id); if (el) el.style.display = 'none'; });
    setMeasureLabel(false);
  };
  if (toggleBtn) {
    setMeasureLabel(false);
    toggleBtn.addEventListener('click', () => {
      const panel = document.getElementById('po-view3d-guest-measurements');
      if (!panel) return;
      const showing = panel.style.display === 'block';
      window.closeView3DGuestPanels();
      if (!showing) { renderView3DGuestMeasurements(); panel.style.display = 'block'; setMeasureLabel(true); }
    });
  }
  if (itemsBtn) {
    itemsBtn.textContent = I18n.t('view3d.items_btn');
    itemsBtn.addEventListener('click', () => {
      const panel = document.getElementById('po-view3d-guest-items');
      if (!panel) return;
      const showing = panel.style.display === 'block';
      window.closeView3DGuestPanels();
      if (!showing) { renderView3DGuestItems(); panel.style.display = 'block'; }
    });
  }
}

function view3DPanelHead(titulo) {
  return `<div class="po-view3d-panel-head"><h3>${titulo}</h3>` +
    `<button type="button" class="po-view3d-panel-close" title="${I18n.t('view3d.close')}" onclick="window.closeView3DGuestPanels && window.closeView3DGuestPanels()">&times;</button></div>`;
}

// LISTA DE ITENS NUMERADA COMO A ETIQUETA (24/09, Matt: "um botão pra abrir
// uma janela e mostrar todos itens numerados conforme a etiqueta (ID) de
// cada um, do 1 até o último, com o ícone do lado igual a proposta").
// Numeração = projectSlotsOrderSequence (portal-08): a MESMA conta que dá o
// sort_order do pedido (módulos antes de painéis, ordem do projeto) — o
// "Mód 032" da etiqueta. Ícone = miniatura do slot; quando o projeto não tem
// uma salva, gera na hora com o viewer escondido (renderProjectSlotThumbnail
// Fallback, o mesmo da Proposta), uma por vez, preenchendo a lista aos
// poucos. Clicar numa linha pisca o módulo na cena e leva a câmera até ele.
let view3DItemsThumbRun = 0;
function renderView3DGuestItems() {
  const panel = document.getElementById('po-view3d-guest-items');
  if (!panel) return;
  const unit = 'in';
  const fmt = (mm) => `${formatDimensionNumber(mm, unit)}${unitAbbrev(unit)}`;
  const seq = (typeof projectSlotsOrderSequence === 'function') ? projectSlotsOrderSequence() : [];
  const rows = seq.map(({ slot, numero }) => {
    const num = String(numero).padStart(3, '0');
    const nome = (slot.module && slot.module.name) || '';
    const dims = `${fmt(slot.width_mm)} × ${fmt(slot.height_mm)} × ${fmt(slot.depth_mm)}`;
    const thumb = slot.thumbnail_data_url || '';
    return `<div class="po-view3d-item-row" data-slot-id="${slot.id}">` +
      `<div class="po-view3d-item-num">${num}</div>` +
      `<img class="po-view3d-item-thumb${thumb ? '' : ' pending'}" data-slot-id="${slot.id}" alt="" ${thumb ? `src="${thumb}"` : ''}>` +
      `<div><div class="po-view3d-item-name">${nome}</div><div>${dims}</div></div></div>`;
  }).join('');
  panel.innerHTML = view3DPanelHead(I18n.t('view3d.items_title')) +
    `<p class="hint" style="margin:0 0 8px;font-size:11px;">${I18n.t('view3d.items_hint')}</p>` + rows;
  panel.querySelectorAll('.po-view3d-item-row').forEach((rowEl) => {
    rowEl.addEventListener('click', () => {
      panel.querySelectorAll('.po-view3d-item-row.active').forEach((r) => r.classList.remove('active'));
      rowEl.classList.add('active');
      const slot = (projectSlots || []).find((s) => String(s.id) === rowEl.dataset.slotId);
      const g = slot && ViewerProjectEdit.findGroupBySlotId ? ViewerProjectEdit.findGroupBySlotId(slot.id) : null;
      if (!g) return;
      blinkView3DObjects([g]);
      frameView3DObjects([g], g);
    });
  });
  // miniaturas que faltam, uma por vez (viewer escondido é singleton)
  const run = ++view3DItemsThumbRun;
  (async () => {
    for (const { slot } of seq) {
      if (run !== view3DItemsThumbRun) return;
      if (slot.thumbnail_data_url || typeof renderProjectSlotThumbnailFallback !== 'function') continue;
      let url = null;
      try { url = await renderProjectSlotThumbnailFallback(slot); } catch (e) { url = null; }
      if (run !== view3DItemsThumbRun) return;
      if (url) {
        slot.thumbnail_data_url = url;
        const img = panel.querySelector(`.po-view3d-item-thumb[data-slot-id="${slot.id}"]`);
        if (img) { img.src = url; img.classList.remove('pending'); }
      }
    }
  })();
}

// ==========================================================================
// LOCALIZAR PEÇA PELO CÓDIGO DA ETIQUETA (24/09) — Matt, montando o 1º lote
// real: "preciso encontrar onde vai alguns painéis dentro do projeto... já
// temos um visualizador pro cliente, podemos usar ele e colocar um campo
// onde se busque o ID da peça e ela pisque no projeto mostrando onde deve
// ser instalado."
//
// Fluxo: código da etiqueta (PC-002297, ou só os dígitos) -> RPC
// get_view3d_piece (migration 166, anon, só peças de pedidos do MESMO dono
// do projeto) -> devolve o módulo (module_id + project_placement congelado
// no pedido, migration 139), o número do módulo na etiqueta e a peça
// (referência + medidas) -> aqui acha o slot na cena (mesmo módulo e mesma
// posição; se a posição mudou depois do pedido, cai em "mesmo módulo") e,
// dentro do group desse slot (userData.slotId), a peça desenhada pelo
// userData.pieceInfo (tagPieceUserData, viewer3d.js) com a MESMA regra de
// casamento do .ban por peça (referência + medidas ±1mm, espessura ±2mm;
// senão só medidas). Pisca com setMultiHighlight (a caixa vermelha da
// seleção de grupo) e leva a câmera até a peça (frameDirection).
// Sem achar a peça mas achando o módulo: pisca o módulo inteiro e avisa.
// ==========================================================================
let view3DLocateBlinkTimer = null;

// O que foi digitado: { tipo: 'peca', code: 'PC-002297' } ou
// { tipo: 'modulo', numero: 32 } (número da etiqueta "Mód 032": até 3
// dígitos, com ou sem M/MOD na frente). 4+ dígitos ou "PC" = código de peça.
function parseView3DLocateInput(raw) {
  const t = String(raw || '').trim().toUpperCase();
  if (!t) return null;
  const mod = t.match(/^(?:M(?:[OÓ]D?)?[-\s]?)?([0-9]{1,3})$/);
  if (mod) return { tipo: 'modulo', numero: Number(mod[1]) };
  const digits = t.replace(/[^0-9]/g, '');
  if (/^(PC[-\s]?)?[0-9]{1,6}$/.test(t) && digits) return { tipo: 'peca', code: 'PC-' + digits.padStart(6, '0') };
  return { tipo: 'peca', code: t };
}
function normalizeView3DPieceCode(raw) {
  const p = parseView3DLocateInput(raw);
  return p && p.tipo === 'peca' ? p.code : '';
}

function view3DPieceDims(a, b, c) {
  return [Number(a) || 0, Number(b) || 0, Number(c) || 0].sort((x, y) => y - x);
}
function view3DSameDims(d1, d2) {
  return Math.abs(d1[0] - d2[0]) <= 1 && Math.abs(d1[1] - d2[1]) <= 1 && Math.abs(d1[2] - d2[2]) <= 2;
}

// Slots candidatos pro item do pedido: mesmo módulo E mesma posição
// congelada (parede/x/altura) — se nenhum bate na posição (projeto editado
// depois do pedido), todos os slots do mesmo módulo.
function view3DSlotsForOrderItem(row) {
  let mesmoModulo = (projectSlots || []).filter((s) => s.module && s.module.id === row.module_id);
  // mesmo módulo E mesmas medidas do item pedido (2 armários iguais de
  // larguras diferentes não se confundem) — só se a RPC trouxe as medidas
  if (row.item_w_mm != null && mesmoModulo.length > 1) {
    const mesmaMedida = mesmoModulo.filter((s) =>
      Math.abs(Number(s.width_mm || 0) - Number(row.item_w_mm)) <= 1 &&
      Math.abs(Number(s.height_mm || 0) - Number(row.item_h_mm)) <= 1 &&
      Math.abs(Number(s.depth_mm || 0) - Number(row.item_d_mm)) <= 1);
    if (mesmaMedida.length) mesmoModulo = mesmaMedida;
  }
  const pl = row.project_placement || null;
  if (pl && mesmoModulo.length > 1) {
    const naPosicao = mesmoModulo.filter((s) =>
      Number(s.wall_index || 0) === Number(pl.wall_index || 0) &&
      Math.abs(Number(s.x_mm || 0) - Number(pl.x_mm || 0)) <= 1 &&
      Math.abs(Number(s.floor_height_mm || 0) - Number(pl.floor_height_mm || 0)) <= 1);
    if (naPosicao.length) return naPosicao;
  }
  return mesmoModulo;
}

// Object3D das peças que casam com a linha, dentro do group do slot.
function view3DPieceObjectsInGroup(group, row) {
  if (!group) return [];
  const alvo = view3DPieceDims(row.w_mm, row.h_mm, row.espessura_mm);
  const ref = String(row.reference || '').trim().toLowerCase();
  const porRefEDims = [], porDims = [], soRef = [], vistas = [];
  group.traverse((obj) => {
    const info = obj.userData && obj.userData.pieceInfo;
    if (!info) return;
    const d = view3DPieceDims(info.width_mm, info.height_mm, info.depth_mm);
    const mesmaRef = ref && String(info.reference || '').trim().toLowerCase() === ref;
    vistas.push((info.reference || '?') + ' ' + d.map(Math.round).join('×'));
    if (view3DSameDims(d, alvo)) { if (mesmaRef) porRefEDims.push(obj); else porDims.push(obj); }
    else if (mesmaRef) soRef.push(obj);
  });
  // 1º referência + medidas; 2º só medidas; 3º só referência (a peça
  // desenhada hoje pode ter medida diferente da congelada no pedido — ex.:
  // módulo mexido depois, ou fundo/rodapé juntado — ver o console).
  const achou = porRefEDims.length ? porRefEDims : (porDims.length ? porDims : soRef);
  if (!achou.length) console.warn('[view3d] peça ' + (row.piece_code || '') + ' (' + ref + ' ' + alvo.map(Math.round).join('×') + ') não casou com nenhuma do módulo. Peças desenhadas:', vistas);
  return achou;
}

// Abre o módulo EXPLODIDO (modal "Peças do móvel", portal-06c) com a peça
// piscando lá dentro — Matt, 24/09: "quando for peça de módulo (construtor
// ou não) quero que ele abra o módulo explodido, só o módulo, e mostre a
// peça piscando vermelho no módulo". Reaproveita openProjectSlotPieces +
// blinkProjectSlotPieceInViewer (o pisca da listagem de peças, 12/09), pelo
// piece_id que o Object3D da cena principal já carrega (userData.pieceId).
function openView3DPieceInExplodedModule(slot, obj) {
  if (typeof openProjectSlotPieces !== 'function') return false;
  const pieceId = obj && obj.userData ? obj.userData.pieceId : null;
  openProjectSlotPieces(slot.id);
  // celular: o desenho do módulo só ganha tamanho depois que o modal empilha
  // (3D em cima, lista embaixo) — um resize faz o viewer do modal remedir
  [80, 300].forEach((ms) => setTimeout(() => { try { window.dispatchEvent(new Event('resize')); } catch (e) { /* ignora */ } }, ms));
  if (pieceId != null && typeof blinkProjectSlotPieceInViewer === 'function') {
    // o assembly explodido é montado no openProjectSlotPieces; um tique
    // depois pra garantir que a cena do modal já existe
    setTimeout(() => blinkProjectSlotPieceInViewer(pieceId), 60);
  }
  return true;
}

// Módulo pelo NÚMERO da etiqueta ("Mód 032") — pisca o módulo inteiro no
// projeto (Matt, 24/09: "quando colocar o ID inteiro do módulo ele mostre
// piscando no projeto"). RPC get_view3d_module (migration 168).
async function locateView3DModule(viewCode, numero, setStatus) {
  let rows;
  try {
    const { data, error } = await supabaseClient.rpc('get_view3d_module', { p_code: viewCode, p_module_number: numero });
    if (error) throw error;
    rows = Array.isArray(data) ? data : (data ? [data] : []);
  } catch (err) {
    console.error('[view3d] localizar módulo:', err);
    setStatus(I18n.t('view3d.locate_error'), 'err');
    return;
  }
  showView3DModuleRows(rows, String(numero).padStart(3, '0'), setStatus);
}

// ?item=<order_item id> — QR da etiqueta de módulo (migration 179): o item
// EXATO do pedido, sem a ambiguidade do número entre pedidos do mesmo dono.
async function locateView3DModuleByItem(viewCode, itemId, setStatus) {
  let rows;
  try {
    const { data, error } = await supabaseClient.rpc('get_view3d_module_by_item', { p_code: viewCode, p_item_id: itemId });
    if (error) throw error;
    rows = Array.isArray(data) ? data : (data ? [data] : []);
  } catch (err) {
    console.error('[view3d] localizar módulo (item):', err);
    setStatus(I18n.t('view3d.locate_error'), 'err');
    return;
  }
  const num = rows[0] && rows[0].module_number ? String(rows[0].module_number).padStart(3, '0') : '—';
  const input = document.getElementById('po-view3d-locate-input');
  if (input && rows[0] && rows[0].module_number) input.value = num;
  showView3DModuleRows(rows, num, setStatus);
}

function showView3DModuleRows(rows, num, setStatus) {
  if (!rows.length) { setStatus(I18n.t('view3d.locate_module_not_found', { num }), 'err'); return; }
  // pode haver o mesmo número em 2 pedidos do dono — fica com o 1º cujo
  // módulo existe neste projeto
  let slots = [], row = null;
  for (const r of rows) { const s = view3DSlotsForOrderItem(r); if (s.length) { slots = s; row = r; break; } }
  if (!row) { setStatus(I18n.t('view3d.locate_no_slot', { code: I18n.t('view3d.locate_module_word') + ' ' + num, num, module: rows[0].module_name || '' }), 'err'); return; }
  const groups = slots.map((s) => ViewerProjectEdit.findGroupBySlotId ? ViewerProjectEdit.findGroupBySlotId(s.id) : null).filter(Boolean);
  if (!groups.length) { setStatus(I18n.t('view3d.locate_no_slot', { code: num, num, module: row.module_name || '' }), 'err'); return; }
  const alvo = [groups[0]];
  blinkView3DObjects(alvo);
  frameView3DObjects(alvo, groups[0]);
  const wh = Math.round(row.item_w_mm) + '×' + Math.round(row.item_h_mm) + '×' + Math.round(row.item_d_mm);
  setStatus(I18n.t('view3d.locate_module_found', { num, module: row.module_name || '', dims: wh }) +
    (groups.length > 1 ? ' — ' + I18n.t('view3d.locate_equal_modules', { n: groups.length }) : ''), 'ok');
  // Vista 2D da parede com cotas, junto do 3D (Matt, 24/09: "os dois na
  // mesma página") — abre sozinha ao localizar.
  view3DWallSlot = slots[0];
  openView3DWallPanel(slots[0], num);
}

// ==========================================================================
// VISTA DA PAREDE (2D) — instalador (24/09). Metade de baixo da tela:
// elevação da parede do módulo, vista de DENTRO do ambiente, com todos os
// módulos daquela parede numerados como a etiqueta, o módulo procurado em
// laranja e as cotas dele até as paredes dos lados e até o chão. O 3D
// continua em cima, piscando o mesmo módulo. Botão no cabeçalho alterna.
// Posições = os MESMOS campos que o painel de medidas usa (x_mm/
// floor_height_mm/projectWallSlotXBoundsMm) — nunca diverge do 3D.
// ==========================================================================
let view3DWallSlot = null;

// TUDO DENTRO DA TELA DO CELULAR (Matt, 24/09: "ao abrir no celular o
// ambiente tem muita altura, e confunde... tudo deve ficar dentro da tela de
// um celular"). O CSS dava 96vh fixo pro 3D, MAIS o cabeçalho e a barra em
// cima — no celular passava da tela e a página rolava junto com o gesto.
// Aqui a altura é a que SOBRA de verdade: da borda de cima do 3D até o fim
// da tela (ou até a vista da parede, quando ela está aberta).
function fitView3DGuestCanvas() {
  if (!document.body.classList.contains('po-view3d-guest')) return;
  const el = document.getElementById('po-proj-canvas-3d-edit');
  if (!el) return;
  const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  const topo = el.getBoundingClientRect().top + (window.scrollY || 0);
  const parede = document.body.classList.contains('po-view3d-wall-open');
  const fim = parede ? vh * 0.52 : vh;
  const h = Math.max(220, Math.floor(fim - topo - 6));
  el.style.setProperty('height', h + 'px', 'important');
}
let view3DGuestFitTimer = null;
function attachView3DGuestFit() {
  if (window.__view3DGuestFit) return;
  window.__view3DGuestFit = true;
  const agenda = () => {
    clearTimeout(view3DGuestFitTimer);
    view3DGuestFitTimer = setTimeout(() => {
      const el = document.getElementById('po-proj-canvas-3d-edit');
      const antes = el ? el.style.height : '';
      fitView3DGuestCanvas();
      // só avisa o viewer se a altura mudou (evita laço resize -> resize)
      if (el && el.style.height !== antes) { try { window.dispatchEvent(new Event('resize')); } catch (e) { /* ignora */ } }
    }, 120);
  };
  window.addEventListener('resize', agenda);
  window.addEventListener('orientationchange', agenda);
}
let view3DWallNum = '';

function view3DWallFmt(mm) {
  const polegada = `${formatDimensionNumber(mm, 'in')}"`;
  return `${polegada} (${Math.round(mm)} mm)`;
}

function openView3DWallPanel(slot, num) {
  if (!slot) return;
  view3DWallSlot = slot;
  if (num) view3DWallNum = num;
  let panel = document.getElementById('po-view3d-guest-wall');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'po-view3d-guest-wall';
    panel.className = 'po-view3d-guest-wall';
    document.body.appendChild(panel);
  }
  const wallBtn = document.getElementById('po-view3d-wall-toggle-btn');
  if (wallBtn) { wallBtn.style.display = ''; wallBtn.textContent = I18n.t('view3d.wall_btn_hide'); }
  document.body.classList.add('po-view3d-wall-open');
  panel.style.display = 'flex';
  const fechar = `<button type="button" class="po-view3d-panel-close" title="${I18n.t('view3d.close')}" onclick="window.closeView3DWallPanel && window.closeView3DWallPanel()">&times;</button>`;
  if (isFloorSlot(slot)) {
    panel.innerHTML = `<div class="po-view3d-panel-head"><h3>${I18n.t('view3d.wall_title_floor', { num: view3DWallNum })}</h3>${fechar}</div>` +
      `<p class="hint">${I18n.t('view3d.wall_floor_hint')}</p>`;
    return;
  }
  const wi = Number(slot.wall_index || 0);
  panel.innerHTML = `<div class="po-view3d-panel-head"><h3>${I18n.t('view3d.wall_title', { wall: wi + 1, num: view3DWallNum })}</h3>${fechar}</div>` +
    `<div class="po-view3d-wall-hint">${I18n.t('view3d.wall_hint')}</div>` +
    `<div class="po-view3d-wall-svg">${buildView3DWallSvg(slot)}</div>`;
  // redimensiona o 3D pra metade de cima
  fitView3DGuestCanvas();
  try { window.dispatchEvent(new Event('resize')); } catch (e) { /* ignora */ }
}

window.closeView3DWallPanel = function () {
  const panel = document.getElementById('po-view3d-guest-wall');
  if (panel) panel.style.display = 'none';
  document.body.classList.remove('po-view3d-wall-open');
  const wallBtn = document.getElementById('po-view3d-wall-toggle-btn');
  if (wallBtn) wallBtn.textContent = I18n.t('view3d.wall_btn_show');
  fitView3DGuestCanvas();
  try { window.dispatchEvent(new Event('resize')); } catch (e) { /* ignora */ }
};

function buildView3DWallSvg(alvo) {
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const wi = Number(alvo.wall_index || 0);
  const W = getProjectWallWidthMm(wi);
  const recuo = (typeof projectWallCornerInsetMm === 'function') ? projectWallCornerInsetMm(wi) : { ini: 0, fim: 0 };
  const xIni = recuo.ini, xFim = W - recuo.fim;
  const naParede = (projectSlots || []).filter((s) => !isFloorSlot(s) && Number(s.wall_index || 0) === wi && !(s.module && s.module.visual_only));
  const topo = naParede.reduce((m, s) => Math.max(m, Number(s.floor_height_mm || 0) + Number(s.height_mm || 0)), 0);
  const tetoCfg = (typeof roomSettings !== 'undefined' && roomSettings && Number(roomSettings.ceiling_mm)) || 0;
  const H = Math.max(tetoCfg || 2440, topo + 100);
  const numero = {};
  ((typeof projectSlotsOrderSequence === 'function') ? projectSlotsOrderSequence() : []).forEach((x) => { numero[x.slot.id] = String(x.numero).padStart(3, '0'); });

  const escala = Math.max(W, H);
  const fs = Math.max(55, escala / 38);           // fonte (mm do desenho)
  const padL = fs * 5.5, padR = fs * 1.5, padT = fs * 2.2, padB = fs * 5.2;
  const vbW = W + padL + padR, vbH = H + padT + padB;
  const X = (mm) => padL + mm;
  const Y = (mm) => padT + (H - mm);             // chão embaixo
  const sw = escala / 600;
  let g = '';
  // parede + chão
  g += `<rect x="${X(0)}" y="${Y(H)}" width="${W}" height="${H}" fill="#f7f4ee" stroke="#b9b2a5" stroke-width="${sw}"/>`;
  g += `<line x1="${X(-fs)}" y1="${Y(0)}" x2="${X(W + fs)}" y2="${Y(0)}" stroke="#4a443a" stroke-width="${sw * 3}"/>`;
  if (recuo.ini > 0) g += `<rect x="${X(0)}" y="${Y(H)}" width="${recuo.ini}" height="${H}" fill="#d9d3c7"/>`;
  if (recuo.fim > 0) g += `<rect x="${X(W - recuo.fim)}" y="${Y(H)}" width="${recuo.fim}" height="${H}" fill="#d9d3c7"/>`;
  // módulos (alvo por último, por cima)
  const ordem = naParede.filter((s) => s !== alvo).concat(naParede.includes(alvo) ? [alvo] : []);
  ordem.forEach((s) => {
    const x0 = Number(s.x_mm || 0), y0 = Number(s.floor_height_mm || 0);
    const w = Number(s.width_mm || 0), h = Number(s.height_mm || 0);
    const ehAlvo = s === alvo;
    g += `<rect x="${X(x0)}" y="${Y(y0 + h)}" width="${w}" height="${h}" fill="${ehAlvo ? '#f2a23a' : '#e4dfd6'}" stroke="${ehAlvo ? '#5a2d0c' : '#8f887b'}" stroke-width="${ehAlvo ? sw * 4 : sw * 1.5}"/>`;
    const n = numero[s.id];
    if (n) {
      const f = Math.min(ehAlvo ? fs * 1.9 : fs * 1.2, w * 0.42, h * 0.5);
      g += `<text x="${X(x0 + w / 2)}" y="${Y(y0 + h / 2) + f * 0.35}" font-size="${f}" font-weight="${ehAlvo ? 900 : 700}" text-anchor="middle" fill="${ehAlvo ? '#3a1d05' : '#6b665c'}">${n}</text>`;
    }
  });
  // cotas do alvo
  const ax0 = Number(alvo.x_mm || 0), aw = Number(alvo.width_mm || 0);
  const ay0 = Number(alvo.floor_height_mm || 0), ah = Number(alvo.height_mm || 0);
  const cor = '#b3261e';
  const tick = fs * 0.35;
  const cotaH = (a, b, y, txt) => {
    if (b - a < 1) return '';
    return `<line x1="${X(a)}" y1="${y}" x2="${X(b)}" y2="${y}" stroke="${cor}" stroke-width="${sw * 1.6}"/>` +
      `<line x1="${X(a)}" y1="${y - tick}" x2="${X(a)}" y2="${y + tick}" stroke="${cor}" stroke-width="${sw * 1.6}"/>` +
      `<line x1="${X(b)}" y1="${y - tick}" x2="${X(b)}" y2="${y + tick}" stroke="${cor}" stroke-width="${sw * 1.6}"/>` +
      `<text x="${X((a + b) / 2)}" y="${y - fs * 0.35}" font-size="${fs * 0.95}" font-weight="700" text-anchor="middle" fill="${cor}" stroke="#fff" stroke-width="${fs * 0.22}" paint-order="stroke">${esc(txt)}</text>`;
  };
  const cotaV = (a, b, x, txt) => {
    if (b - a < 1) return '';
    const ym = (Y(a) + Y(b)) / 2;
    return `<line x1="${x}" y1="${Y(a)}" x2="${x}" y2="${Y(b)}" stroke="${cor}" stroke-width="${sw * 1.6}"/>` +
      `<line x1="${x - tick}" y1="${Y(a)}" x2="${x + tick}" y2="${Y(a)}" stroke="${cor}" stroke-width="${sw * 1.6}"/>` +
      `<line x1="${x - tick}" y1="${Y(b)}" x2="${x + tick}" y2="${Y(b)}" stroke="${cor}" stroke-width="${sw * 1.6}"/>` +
      `<text x="${x - fs * 0.4}" y="${ym}" font-size="${fs * 0.95}" font-weight="700" text-anchor="middle" fill="${cor}" stroke="#fff" stroke-width="${fs * 0.22}" paint-order="stroke" transform="rotate(-90 ${x - fs * 0.4} ${ym})">${esc(txt)}</text>`;
  };
  // linhas de chamada do alvo até as cotas de baixo
  const yC1 = Y(0) + fs * 1.8, yC2 = Y(0) + fs * 3.9;
  g += `<line x1="${X(ax0)}" y1="${Y(ay0)}" x2="${X(ax0)}" y2="${yC2 + tick}" stroke="${cor}" stroke-width="${sw}" stroke-dasharray="${fs * 0.3} ${fs * 0.2}"/>`;
  g += `<line x1="${X(ax0 + aw)}" y1="${Y(ay0)}" x2="${X(ax0 + aw)}" y2="${yC2 + tick}" stroke="${cor}" stroke-width="${sw}" stroke-dasharray="${fs * 0.3} ${fs * 0.2}"/>`;
  g += cotaH(xIni, ax0, yC1, view3DWallFmt(ax0 - xIni));
  g += cotaH(ax0 + aw, xFim, yC1, view3DWallFmt(xFim - ax0 - aw));
  g += cotaH(ax0, ax0 + aw, yC2, view3DWallFmt(aw));
  // altura: do chão até a base do alvo, e a altura dele
  const xV1 = X(0) - fs * 1.4, xV2 = X(0) - fs * 3.6;
  g += `<line x1="${X(ax0)}" y1="${Y(ay0 + ah)}" x2="${xV2 - tick}" y2="${Y(ay0 + ah)}" stroke="${cor}" stroke-width="${sw}" stroke-dasharray="${fs * 0.3} ${fs * 0.2}"/>`;
  if (ay0 > 0) g += `<line x1="${X(ax0)}" y1="${Y(ay0)}" x2="${xV1 - tick}" y2="${Y(ay0)}" stroke="${cor}" stroke-width="${sw}" stroke-dasharray="${fs * 0.3} ${fs * 0.2}"/>`;
  g += cotaV(0, ay0, xV1, view3DWallFmt(ay0));
  g += cotaV(ay0, ay0 + ah, xV2, view3DWallFmt(ah));
  return `<svg viewBox="0 0 ${vbW} ${vbH}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" style="font-family:-apple-system,'Segoe UI',Arial,sans-serif">${g}</svg>`;
}

function stopView3DLocateBlink() {
  if (view3DLocateBlinkTimer) { clearInterval(view3DLocateBlinkTimer); view3DLocateBlinkTimer = null; }
}

function blinkView3DObjects(objs) {
  stopView3DLocateBlink();
  if (typeof ViewerProjectEdit === 'undefined' || !ViewerProjectEdit.setMultiHighlight) return;
  let on = false, n = 0;
  ViewerProjectEdit.setMultiHighlight(objs);
  on = true;
  view3DLocateBlinkTimer = setInterval(() => {
    n += 1;
    on = !on;
    ViewerProjectEdit.setMultiHighlight(on ? objs : []);
    // 8 trocas (~3s) e termina ACESO, pra ficar marcado enquanto o montador olha.
    if (n >= 8) { stopView3DLocateBlink(); ViewerProjectEdit.setMultiHighlight(objs); }
  }, 350);
}

// Câmera olhando pra peça pela FRENTE do módulo (eixo +Z local do group,
// com um pouco de cima), a 2.5m. Sem THREE/camera disponível, só pisca.
function frameView3DObjects(objs, group) {
  try {
    if (!objs.length || typeof THREE === 'undefined' || !ViewerProjectEdit.frameDirection) return;
    const box = new THREE.Box3();
    objs.forEach((o) => { o.updateWorldMatrix(true, false); box.expandByObject(o); });
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const dir = new THREE.Vector3(0.35, 0.45, 1);
    if (group) { group.updateWorldMatrix(true, false); dir.applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion())); }
    // celular em pé: tela estreita corta o módulo nas laterais — afasta a
    // câmera na proporção (e um pouco pelo tamanho do alvo)
    const cv = document.getElementById('po-proj-canvas-3d-edit');
    const aspecto = cv && cv.clientHeight ? cv.clientWidth / cv.clientHeight : 1.6;
    const tam = box.getSize(new THREE.Vector3());
    const base = Math.max(2.2, Math.max(tam.x, tam.y, tam.z) * 2.2);
    const dist = base * Math.max(1, 1.25 / aspecto);
    ViewerProjectEdit.frameDirection({ x: dir.x, y: dir.y, z: dir.z }, { x: c.x, y: c.y, z: c.z }, dist);
  } catch (e) { /* enquadrar é cortesia; o pisca-pisca já mostra a peça */ }
}

async function locateView3DPiece(viewCode, raw) {
  const statusEl = document.getElementById('po-view3d-locate-status');
  const setStatus = (txt, cls) => { if (statusEl) { statusEl.textContent = txt; statusEl.className = 'po-view3d-locate-status' + (cls ? ' ' + cls : ''); } };
  const pedido = parseView3DLocateInput(raw);
  if (!pedido) return;
  setStatus(I18n.t('view3d.locate_searching'), '');
  if (pedido.tipo === 'modulo') { await locateView3DModule(viewCode, pedido.numero, setStatus); return; }
  const code = pedido.code;
  const input = document.getElementById('po-view3d-locate-input');
  if (input) input.value = code;
  let rows;
  try {
    const { data, error } = await supabaseClient.rpc('get_view3d_piece', { p_code: viewCode, p_piece_code: code });
    if (error) throw error;
    rows = Array.isArray(data) ? data : (data ? [data] : []);
  } catch (err) {
    console.error('[view3d] localizar peça:', err);
    setStatus(I18n.t('view3d.locate_error'), 'err');
    return;
  }
  if (!rows.length) { setStatus(I18n.t('view3d.locate_not_found', { code }), 'err'); return; }
  const row = rows[0]; // plano mais recente primeiro (order by version desc)
  const num = String(row.module_number || '').padStart(3, '0');
  const dims = Math.round(row.w_mm) + '×' + Math.round(row.h_mm) + '×' + Math.round(Number(row.espessura_mm) * 10) / 10;
  const slots = view3DSlotsForOrderItem(row);
  if (!slots.length) { setStatus(I18n.t('view3d.locate_no_slot', { code, num, module: row.module_name || '' }), 'err'); return; }
  const objs = [], groups = [];
  slots.forEach((slot) => {
    const g = ViewerProjectEdit.findGroupBySlotId ? ViewerProjectEdit.findGroupBySlotId(slot.id) : null;
    if (!g) return;
    groups.push(g);
    view3DPieceObjectsInGroup(g, row).forEach((o) => objs.push(o));
  });
  if (objs.length) {
    // PEÇAS IGUAIS NO MESMO MÓDULO (Matt, 24/09: "apontei uma porta do
    // módulo 48, ele mostrou todas as portas"): 3 portas idênticas casam as
    // 3 — e o código da etiqueta não distingue uma da outra (o .ban por
    // peça as numera em sequência; são intercambiáveis). Pisca UMA e avisa
    // quantas iguais existem.
    const alvo = [objs[0]];
    // No projeto: o MÓDULO da peça fica marcado (pra saber onde ele está
    // quando fechar o modal); a peça em si pisca no módulo explodido.
    blinkView3DObjects([groups[0]]);
    frameView3DObjects(alvo, groups[0]);
    const slotDaPeca = slots.find((s) => ViewerProjectEdit.findGroupBySlotId(s.id) === groups[0]) || slots[0];
    openView3DPieceInExplodedModule(slotDaPeca, objs[0]);
    const iguais = objs.length > 1 ? ' — ' + I18n.t('view3d.locate_equal_pieces', { n: objs.length }) : '';
    setStatus(I18n.t('view3d.locate_found', { num, module: row.module_name || '', ref: row.reference || '', dims }) + iguais, 'ok');
  } else if (groups.length) {
    blinkView3DObjects(groups);
    frameView3DObjects(groups, groups[0]);
    setStatus(I18n.t('view3d.locate_module_only', { num, module: row.module_name || '', ref: row.reference || '', dims }), 'ok');
  } else {
    setStatus(I18n.t('view3d.locate_no_slot', { code, num, module: row.module_name || '' }), 'err');
  }
}

function attachView3DLocatePiece(viewCode) {
  const form = document.getElementById('po-view3d-locate-form');
  const input = document.getElementById('po-view3d-locate-input');
  const btn = document.getElementById('po-view3d-locate-btn');
  if (!form || !input || !btn) return;
  input.placeholder = I18n.t('view3d.locate_placeholder');
  btn.textContent = I18n.t('view3d.locate_btn');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    locateView3DPiece(viewCode, input.value);
  });
  // ?peca=PC-002297 na URL já localiza ao abrir (dá pra gerar link direto da etiqueta)
  const qs = new URLSearchParams(window.location.search);
  const pre = qs.get('peca');
  // ?item=<order_item id> (QR da etiqueta de módulo) / ?mod=032 — já abre no módulo
  const item = qs.get('item');
  const mod = qs.get('mod');
  if (pre) { input.value = pre; locateView3DPiece(viewCode, pre); }
  else if (item) {
    const statusEl = document.getElementById('po-view3d-locate-status');
    const setStatus = (txt, cls) => { if (statusEl) { statusEl.textContent = txt; statusEl.className = 'po-view3d-locate-status' + (cls ? ' ' + cls : ''); } };
    setStatus(I18n.t('view3d.locate_searching'), '');
    // a cena termina de assentar ~400ms depois do boot (ver bootView3DGuestView)
    setTimeout(() => locateView3DModuleByItem(viewCode, item, setStatus), 700);
  } else if (mod) { input.value = mod; setTimeout(() => locateView3DPiece(viewCode, mod), 700); }
  // botão da vista da parede (aparece depois de localizar um módulo)
  const header = document.getElementById('po-view3d-guest-header');
  if (header && !document.getElementById('po-view3d-wall-toggle-btn')) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'po-view3d-wall-toggle-btn';
    b.className = 'secondary po-view3d-measurements-toggle-btn';
    b.style.display = 'none';
    b.textContent = I18n.t('view3d.wall_btn_show');
    b.addEventListener('click', () => {
      if (document.body.classList.contains('po-view3d-wall-open')) window.closeView3DWallPanel();
      else openView3DWallPanel(view3DWallSlot);
    });
    header.insertBefore(b, document.getElementById('po-view3d-items-toggle-btn'));
  }
}

// Lista de medidas (montador: "preciso saber medida, nao so olhar") —
// tamanho de cada módulo + distância até o chão/parede mais próxima,
// reaproveitando as MESMAS funções de limite que o painel "Posição no
// ambiente" do editor usa (projectFloorRoomBoundsMm/projectWallSlotXBoundsMm,
// 02/09) — o número aqui nunca diverge do que o app realmente desenhou.
// Unidade fixa em polegada (padrão do app pra público US, ver po-unit-select
// no HTML) — não depende de nenhuma preferência de conta, visitante não tem.
function renderView3DGuestMeasurements() {
  const panel = document.getElementById('po-view3d-guest-measurements');
  if (!panel) return;
  const unit = 'in';
  const fmt = (mm) => `${formatDimensionNumber(mm, unit)}${unitAbbrev(unit)}`;
  const rows = (projectSlots || []).map((slot) => {
    const dims = `${I18n.t('view3d.measurements_dims_label')}: ${fmt(slot.width_mm)} × ${fmt(slot.height_mm)} × ${fmt(slot.depth_mm)}`;
    let posLine;
    if (isFloorSlot(slot)) {
      const b = projectFloorRoomBoundsMm(slot);
      const left = Number(slot.floor_x_mm || 0) - b.xMin;
      const floorY = Number(slot.fineOffsetYMm || 0);
      posLine = `${I18n.t('project.position_left_label')}: ${fmt(left)} · ${I18n.t('project.position_floor_label')}: ${fmt(floorY)}`;
    } else {
      const b = projectWallSlotXBoundsMm(slot);
      const left = Number(slot.x_mm || 0) - b.min;
      posLine = `${I18n.t('project.position_left_label')}: ${fmt(left)} · ${I18n.t('project.position_floor_label')}: ${fmt(slot.floor_height_mm || 0)}`;
    }
    const nameLabel = (slot.module && slot.module.name) || '';
    return `<div class="po-view3d-measure-row"><strong>${nameLabel}</strong><br>${dims}<br>${posLine}</div>`;
  }).join('');
  panel.innerHTML = view3DPanelHead(I18n.t('view3d.measurements_title')) + rows;
}

(async function init() {
  try {
    Viewer3D.init('po-viewer3d-canvas');
    // Configurador: só gira, sem zoom/pan (2026-10-24, ver setLockedView).
    if (Viewer3D.setLockedView) Viewer3D.setLockedView(true);
    Viewer3D.onPieceDoubleClick(showPieceInfoTooltip);
  } catch (err) {
    // Sem Three.js/WebGL o portal continua funcionando, só sem o 3D.
  }

  // Link público de visualização 3D (view3d, NOVO 02/09) — ?view3d=CODE na
  // URL pula LOGIN INTEIRO (é o ponto da feature: cliente/montador sem
  // conta) e cai direto no modo visitante-kiosk. Checado ANTES de
  // getSession() de propósito — nem tenta achar sessão nenhuma.
  const view3dCode = new URLSearchParams(window.location.search).get('view3d');
  if (view3dCode) {
    await bootView3DGuestView(view3dCode);
    return;
  }

  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) {
    await showLoggedIn(session.user);
    // Precisa vir DEPOIS de showLoggedIn (usa currentUser) — ver
    // maybeLoadGalleryPostForAdminEdit.
    await maybeLoadGalleryPostForAdminEdit();
    await maybeOpenSharedGalleryPost();
    await maybeOpenSharedProjectImport();
  } else {
    showLoggedOut();
  }

  supabaseClient.auth.onAuthStateChange(async (event) => {
    if (event === 'SIGNED_OUT') showLoggedOut();
  });
})();
// fim de portal.js

// ============================================================
// MEUS PROJETOS — PAINEL POR PASTA (2026-11-11) — SÓ ADMINISTRADOR
// ============================================================
// Matt mandou o desenho: "olha como quero transformar nossa pasta de meus
// projetos. faz só pra administrador primeiro." Em vez da grade de cartões
// dentro de cada pasta, uma TABELA de pastas: cliente, nº de projetos,
// status do projeto, produção, última atualização e um menu "⋯" com as
// ações da pasta. Em cima: totais, busca, filtros e abas (Todos / Recentes
// / Arquivados).
//
// LIGAR PRA TODO MUNDO: trocar MP_SO_ADMIN pra false.
//
// O QUE É REAPROVEITADO (nada de lógica duplicada):
// - As ações da pasta são as funções de sempre do portal-09/10
//   (generateClientProposalPDF, shareProjectFolder, renameProjectFolder,
//   sendProjectFolderToOrders, deleteProjectFolder).
// - Os CARTÕES dos projetos também: loadProjectFavoritesList continua
//   montando a lista antiga (escondida) e, ao abrir uma pasta aqui, a grade
//   de cartões dela é MOVIDA pra dentro da linha — Carregar, Renomear,
//   Duplicar, Compartilhar, Ver em 3D, Pasta e Excluir seguem funcionando
//   sem uma linha de código nova.
//
// DE ONDE VEM CADA COLUNA
//   Cliente            user_projects.client_info.name (o mais usado na pasta)
//   Status do projeto  Aprovado          = projeto virou pedido APROVADO
//                      Proposta enviada  = virou pedido, ainda pendente
//                      Em desenvolvimento = o resto
//   Produção           Aguardando  = nenhum pedido aprovado
//                      Programado  = aprovado, ainda fora de lote
//                      Em produção = algum pedido já em lote
//                      Concluído   = todos entregues
//   Arquivar           user_projects.archived_at (migration 288). Sem a
//                      migration o item fica desligado e o resto funciona.
//
// Mora no fim do portal-09 de propósito: arquivo novo não sobe sozinho pelo
// subir.ps1 (git add -u) e exigiria um git add no terminal.

const MP_SO_ADMIN = false; // 23/11: LIBERADO pros dealers (Matt: "libera a central order e my company pros dealers")
const MP_RECENT_DAYS = 14;
const MP_NONE = '__none__';

const mpState = {
  rows: [], ordersById: {}, trackByOrder: {}, archCol: true,
  tab: 'all', status: 'all', client: 'all', sort: 'updated', dir: 'desc', q: '',
  open: new Set(), menu: null, loadSeq: 0, loaded: false,
  central: false, ctab: 'build', projOpen: new Set(), totals: {} // modo Central de Pedidos (15/11, ver CU_ no fim do arquivo)
};

function mpT(k, vars) { return I18n.t('mp.' + k, vars); }
function mpEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function mpLocale() { return (typeof currentLocale === 'function') ? currentLocale() : undefined; }
function mpDate(d) {
  if (!d) return '—';
  const x = new Date(d);
  if (isNaN(x)) return '—';
  return x.toLocaleDateString(mpLocale(), { day: '2-digit', month: 'short', year: 'numeric' })
    + ' ' + x.toLocaleTimeString(mpLocale(), { hour: '2-digit', minute: '2-digit' });
}

let mpAdminCache = null;
async function mpCanSee() {
  if (!MP_SO_ADMIN) return true;
  if (window.LEGNO_IS_ADMIN === true) return true;
  if (mpAdminCache !== null) return mpAdminCache;
  try {
    const { data, error } = await supabaseClient.rpc('is_admin');
    mpAdminCache = !error && data === true;
  } catch (e) { mpAdminCache = false; }
  return mpAdminCache;
}

function mpSection() {
  const page = document.getElementById('po-tab-my-projects');
  return page ? page.querySelector('section.panel') : null;
}
function mpBox() {
  let box = document.getElementById('po-mp-v2');
  if (box) return box;
  const sec = mpSection();
  if (!sec) return null;
  box = document.createElement('div');
  box.id = 'po-mp-v2';
  sec.insertBefore(box, sec.firstChild);
  box.addEventListener('click', mpOnClick);
  box.addEventListener('input', mpOnInput);
  box.addEventListener('change', mpOnInput);
  box.addEventListener('keydown', (ev) => {
    const r = ev.target.closest && ev.target.closest('.cu-order');
    if (r && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); if (typeof openOrderDetail === 'function') openOrderDetail(r.dataset.order); }
  });
  box.addEventListener('toggle', (ev) => {
    const d = ev.target;
    if (d && d.classList && d.classList.contains('cu-projs')) { if (d.open) mpState.projOpen.add(d.dataset.k); else mpState.projOpen.delete(d.dataset.k); }
  }, true);
  document.addEventListener('pointerdown', (ev) => {
    if (mpState.menu && !ev.target.closest('.mp-menu, .mp-dots')) { mpState.menu = null; mpRender(); }
  });
  const antigo = document.getElementById('po-proj-fav-list');
  if (antigo && typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => { mpAttachCards(); }).observe(antigo, { childList: true });
  }
  return box;
}

// ---------- dados ----------
async function mpLoad() {
  const seq = ++mpState.loadSeq;
  const box = mpBox();
  if (!box || !currentUser) return;
  if (!mpState.loaded) box.innerHTML = '<p class="hint">' + mpEsc(mpT('loading')) + '</p>';
  const BASE = ['id', 'name', 'updated_at', 'client_user_id'];
  let opt = ['cached_value_usd', 'frozen_order_id', 'client_folder', 'client_info', 'archived_at'];
  const run = () => supabaseClient.from('user_projects').select(BASE.concat(opt).join(', '))
    .eq('client_user_id', currentUser.id).order('updated_at', { ascending: false });
  let { data, error } = await run();
  for (let i = 0; i < 5 && error; i++) {
    const falta = opt.find((c) => (error.message || '').includes(c));
    if (!falta) break;
    opt = opt.filter((c) => c !== falta);
    ({ data, error } = await run());
  }
  if (seq !== mpState.loadSeq) return;
  if (error) { box.innerHTML = '<p class="error">' + mpEsc(error.message) + '</p>'; return; }
  mpState.archCol = opt.includes('archived_at');
  mpState.rows = data || [];

  // pedidos de origem (projeto congelado) + andamento de fábrica
  const orderIds = [...new Set(mpState.rows.map((p) => p.frozen_order_id).filter(Boolean))];
  const ordersById = {};
  // Central (15/11): TODOS os pedidos da conta — os sem projeto (New Quote)
  // viram a pasta "Pedidos sem projeto" — com os campos que o "Liberar
  // todos" e a faixa de etapas usam.
  const OCOLS = 'id, status, order_type, source_project_id, finance_released_at, pickup_released_at, delivered_at, approved_at, submitted_at, factory_number, po_name, client_name, client_phone, client_email, delivery_address';
  try {
    const { data: os, error: oErr } = await supabaseClient.from('orders').select(OCOLS)
      .eq('client_user_id', currentUser.id).in('status', ['submitted', 'saved', 'approved', 'paid', 'delivered'])
      .order('submitted_at', { ascending: false });
    if (oErr) throw oErr;
    (os || []).forEach((o) => { ordersById[o.id] = o; });
  } catch (e) {
    for (let i = 0; i < orderIds.length; i += 100) {
      try {
        const { data: os } = await supabaseClient.from('orders')
          .select('id, status, finance_released_at, delivered_at, factory_number, po_name, submitted_at').in('id', orderIds.slice(i, i + 100));
        (os || []).forEach((o) => { ordersById[o.id] = o; });
      } catch (e2) { /* sem pedidos: tudo cai em "em desenvolvimento" */ }
    }
  }
  let track = {};
  const aprovados = Object.values(ordersById).filter((o) => ['approved', 'paid', 'delivered'].includes(o.status)).map((o) => o.id);
  if (aprovados.length) {
    try {
      const { data: tr, error: trErr } = await supabaseClient.rpc('portal_order_tracking', { p_order_ids: aprovados });
      if (!trErr) (tr || []).forEach((r) => { track[r.order_id] = r; });
    } catch (e) { /* sem a RPC: "em produção" vira "programado" */ }
  }
  // peças apontadas por pedido (migration 305) — 100% apontado conta como
  // embalado na coluna Production (mpProdEmbalagem)
  let pecas = {};
  if (aprovados.length) {
    try {
      const { data: pc, error: pcErr } = await supabaseClient.rpc('portal_order_pieces_progress', { p_order_ids: aprovados });
      if (!pcErr) (pc || []).forEach((r) => { pecas[r.order_id] = r; });
    } catch (e) { /* sem a RPC: só os volumes contam */ }
  }
  if (seq !== mpState.loadSeq) return;
  mpState.ordersById = ordersById;
  mpState.trackByOrder = track;
  mpState.piecesByOrder = pecas;
  mpState.loaded = true;
  mpRender();
  // documentos de cada pasta/projeto (portal-41, migration 301)
  if (typeof docLoad === 'function') docLoad().then(() => { if (seq === mpState.loadSeq) mpRender(); });
}

// etapa de UM projeto: dev | sent | prod | done  (+ emLote)
function mpProjStage(p) {
  const o = p.frozen_order_id ? mpState.ordersById[p.frozen_order_id] : null;
  if (!o) return { st: 'dev', emLote: false };
  if (o.status === 'delivered') return { st: 'done', emLote: true };
  if (o.status === 'approved' || o.status === 'paid') {
    const t = mpState.trackByOrder[o.id];
    return { st: 'prod', emLote: !!(t && t.batch_code) };
  }
  return { st: 'sent', emLote: false };
}

// TUDO EMBALADO (18/11, Matt, coluna Production: "trocar quando tiver tudo
// embalado pra liberar pickup"). Se todo pedido ainda não coletado já está
// aprovado e com TODOS os volumes embalados (portal_order_tracking), a coluna
// sai de "Em produção" pra:
//   packed  embalado, falta liberar a coleta (liberação financeira final)
//   ready   embalado e coleta liberada (orders.pickup_released_at)
// Devolve null quando não é o caso (segue a regra de antes).
function mpProdEmbalagem(ords) {
  const LIB = ['approved', 'paid'];
  const abertos = (ords || []).filter((o) => o && o.status !== 'delivered');
  if (!abertos.length) return null;
  // embalado = todos os volumes fechados OU 100% das peças apontadas
  // (18/11, 2ª rodada: o pedido 00020 com 104/104 apontadas continuava "In
  // Production" porque os volumes ainda não estavam fechados)
  const embalado = (o) => {
    if (!LIB.includes(o.status)) return false;
    const t = mpState.trackByOrder[o.id];
    if (t && Number(t.n_volumes) > 0 && Number(t.n_embalados) === Number(t.n_volumes)) return true;
    const pc = (mpState.piecesByOrder || {})[o.id];
    return !!(pc && Number(pc.total) > 0 && Number(pc.feitas) >= Number(pc.total));
  };
  if (!abertos.every(embalado)) return null;
  return abertos.every((o) => !!o.pickup_released_at) ? 'ready' : 'packed';
}

// EMBALAGEM EM ANDAMENTO (19/11, Matt: "quando packing começar eu quero
// mostrar do lado do status In Production o packing com o progresso andando.
// mas só quando começar"). Soma dos pedidos da linha: peças apontadas
// (portal_order_pieces_progress, migration 305) — senão volumes embalados
// (portal_order_tracking). Nada apontado/embalado = '' (fica como estava).
// Só aparece com o status In Production (packed/ready já dizem que acabou).
function mpPackingChip(ords) {
  const LIB = ['approved', 'paid'];
  let feitas = 0, total = 0, vEmb = 0, vTot = 0;
  (ords || []).forEach((o) => {
    if (!o || !LIB.includes(o.status)) return;
    const pc = (mpState.piecesByOrder || {})[o.id];
    if (pc && Number(pc.total) > 0) { feitas += Math.min(Number(pc.feitas) || 0, Number(pc.total)); total += Number(pc.total); }
    const t = mpState.trackByOrder[o.id];
    if (t && Number(t.n_volumes) > 0) { vEmb += Number(t.n_embalados) || 0; vTot += Number(t.n_volumes); }
  });
  let pct = null;
  if (total > 0 && feitas > 0) pct = feitas / total;
  else if (vTot > 0 && vEmb > 0) pct = vEmb / vTot;
  if (pct == null) return '';
  const n = Math.max(1, Math.min(100, Math.round(pct * 100)));
  return '<span class="mp-chip pr-packing" title="' + mpEsc(total > 0 ? feitas + '/' + total : vEmb + '/' + vTot) + '">'
    + mpEsc(mpT('pr_packing')) + ' <span class="mp-pack-bar"><i style="width:' + n + '%"></i></span> ' + n + '%</span>';
}

function mpFolders() {
  if (mpState.central) return cuRows();
  const map = new Map();
  mpState.rows.forEach((p) => {
    const k = p.client_folder || MP_NONE;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(p);
  });
  const out = [];
  map.forEach((lista, k) => {
    const est = lista.map(mpProjStage);
    const nAprov = est.filter((e) => e.st === 'prod' || e.st === 'done').length;
    const nSent = est.filter((e) => e.st === 'sent').length;
    const nDone = est.filter((e) => e.st === 'done').length;
    const status = nAprov > 0 ? 'approved' : (nSent > 0 ? 'proposal' : 'dev');
    const ordsDaPasta = lista.map((p) => p.frozen_order_id && mpState.ordersById[p.frozen_order_id]).filter(Boolean);
    const prod = (nDone === lista.length) ? 'done'
      : (ordsDaPasta.length === lista.length && mpProdEmbalagem(ordsDaPasta)) ? mpProdEmbalagem(ordsDaPasta)
      : est.some((e) => e.st === 'prod' && e.emLote) ? 'in_prod'
        : nAprov > 0 ? 'scheduled' : 'waiting';
    // cliente: o nome mais repetido nos "Dados do cliente" dos projetos
    const conta = {};
    lista.forEach((p) => { const n = p.client_info && p.client_info.name ? String(p.client_info.name).trim() : ''; if (n) conta[n] = (conta[n] || 0) + 1; });
    const cliente = Object.keys(conta).sort((a, b) => conta[b] - conta[a])[0] || '';
    const upd = lista.reduce((m, p) => (p.updated_at && (!m || p.updated_at > m) ? p.updated_at : m), null);
    out.push({
      key: k, nome: k === MP_NONE ? '' : k, titulo: k === MP_NONE ? I18n.t('fav.folder_none') : k,
      lista, n: lista.length, nAprov, status, prod, cliente, upd,
      arquivada: mpState.archCol && lista.every((p) => p.archived_at),
      orders: lista.map((p) => p.frozen_order_id && mpState.ordersById[p.frozen_order_id]).filter(Boolean)
    });
  });
  if (mpState.central) {
    const ligados = new Set(mpState.rows.map((p) => p.frozen_order_id).filter(Boolean));
    const soltos = Object.values(mpState.ordersById).filter((o) => !ligados.has(o.id));
    if (soltos.length) {
      const LIB = ['approved', 'paid', 'delivered'];
      const nLib = soltos.filter((o) => LIB.includes(o.status)).length;
      const nEnt = soltos.filter((o) => o.status === 'delivered').length;
      const emLote = soltos.some((o) => { const t = mpState.trackByOrder[o.id]; return t && t.batch_code; });
      out.push({
        key: CU_LOOSE, nome: '', titulo: I18n.t('cu.loose'), lista: [], n: soltos.length, nAprov: nLib,
        status: nLib ? 'approved' : 'proposal',
        prod: nEnt === soltos.length ? 'done' : mpProdEmbalagem(soltos) || (emLote ? 'in_prod' : nLib ? 'scheduled' : 'waiting'),
        cliente: '', upd: soltos[0].submitted_at || null, arquivada: false, orders: soltos
      });
    }
  }
  return out;
}
const CU_LOOSE = '__loose__';

// CENTRAL: PROJETOS E PEDIDOS SEPARADOS (15/11, 4ª rodada — Matt: "acabei de
// salvar um pedido em construção e foi parar no filtro dos pedidos já
// prontos, por que está na pasta sem pasta... precisamos criar uma pasta pra
// cada projeto em construção, e quando vai pra pedidos deve ser criada uma
// pasta (pode ser a mesma) mas só pra pedidos. pedidos uma coisa e projetos
// outra"). Linhas da Central:
//   · kind 'build'  — projetos ainda NÃO enviados. Por pasta (só os não
//     enviados dela); projeto SEM pasta vira a SUA PRÓPRIA linha.
//   · kind 'orders' — pedidos (pendentes, aprovados, em produção,
//     entregues). Por pasta do projeto de origem; pedido sem pasta = linha
//     própria, com o nome do projeto/ambiente.
// Uma pasta pode aparecer nos dois lados (o que ainda está sendo desenhado e
// o que já virou pedido). Ordenação padrão = atualização mais recente, então
// o projeto recém-salvo aparece em cima.
function cuRows() {
  const out = [];
  const LIB = ['approved', 'paid', 'delivered'];
  const clienteDe = (lista) => {
    const conta = {};
    lista.forEach((p) => { const n = p.client_info && p.client_info.name ? String(p.client_info.name).trim() : ''; if (n) conta[n] = (conta[n] || 0) + 1; });
    return Object.keys(conta).sort((a, b) => conta[b] - conta[a])[0] || '';
  };
  const maxData = (arr) => arr.reduce((m, d) => (d && (!m || d > m) ? d : m), null);
  // ---- projetos em construção
  const porPasta = new Map();
  mpState.rows.forEach((p) => {
    if (p.frozen_order_id) return;
    if (!p.client_folder) {
      out.push({
        kind: 'build', key: 'p:' + p.id, single: p, nome: '', titulo: p.name || '—',
        lista: [p], todos: [p], n: 1, nAprov: 0, status: 'dev', prod: 'waiting', cliente: clienteDe([p]),
        upd: p.updated_at || null, arquivada: mpState.archCol && !!p.archived_at, orders: []
      });
      return;
    }
    if (!porPasta.has(p.client_folder)) porPasta.set(p.client_folder, []);
    porPasta.get(p.client_folder).push(p);
  });
  porPasta.forEach((lista, nome) => {
    out.push({
      kind: 'build', key: 'b:' + nome, nome, titulo: nome, lista,
      todos: mpState.rows.filter((p) => p.client_folder === nome),
      n: lista.length, nAprov: 0, status: 'dev', prod: 'waiting', cliente: clienteDe(lista),
      upd: maxData(lista.map((p) => p.updated_at)), arquivada: mpState.archCol && lista.every((p) => p.archived_at), orders: []
    });
  });
  // ---- pedidos
  const projDoPedido = {};
  mpState.rows.forEach((p) => { if (p.frozen_order_id) projDoPedido[p.frozen_order_id] = p; });
  const projPorId = {};
  mpState.rows.forEach((p) => { projPorId[p.id] = p; });
  const grupos = new Map();
  Object.values(mpState.ordersById).forEach((o) => {
    const proj = projDoPedido[o.id] || (o.source_project_id ? projPorId[o.source_project_id] : null);
    const pasta = proj && proj.client_folder ? proj.client_folder : '';
    const k = pasta ? 'o:' + pasta : 'o1:' + o.id;
    if (!grupos.has(k)) grupos.set(k, { pasta, orders: [], projs: [] });
    const g = grupos.get(k);
    g.orders.push(o);
    if (proj && !g.projs.includes(proj)) g.projs.push(proj);
  });
  grupos.forEach((g, k) => {
    const ords = g.orders;
    const nLib = ords.filter((o) => LIB.includes(o.status)).length;
    const nEnt = ords.filter((o) => o.status === 'delivered').length;
    const emLote = ords.some((o) => { const t = mpState.trackByOrder[o.id]; return LIB.includes(o.status) && t && t.batch_code; });
    const um = ords[0];
    const tituloSolto = (g.projs[0] && g.projs[0].name) || um.po_name || um.client_name || '—';
    out.push({
      kind: 'orders', key: k, nome: g.pasta, titulo: g.pasta || tituloSolto, lista: g.projs, todos: g.projs,
      n: ords.length, nAprov: nLib, status: nLib ? 'approved' : 'proposal',
      prod: (nEnt === ords.length) ? 'done' : mpProdEmbalagem(ords) || (emLote ? 'in_prod' : nLib ? 'scheduled' : 'waiting'),
      cliente: clienteDe(g.projs) || (um.client_name || ''),
      upd: maxData(ords.map((o) => maxData([o.submitted_at, o.approved_at, o.finance_released_at, o.delivered_at]))),
      arquivada: false, orders: ords,
      extra: ords.map((o) => (o.po_name || '') + ' ' + (o.client_name || '') + ' ' + (Number(o.factory_number) > 0 ? String(Number(o.factory_number)).padStart(5, '0') : '')).join(' ').toLowerCase()
    });
  });
  return out;
}

function mpVisible(folders) {
  const q = mpState.q.toLowerCase();
  const limite = Date.now() - MP_RECENT_DAYS * 86400000;
  let v = folders.filter((f) => {
    if (mpState.central) {
      // Central de Pedidos: Em construção | Em produção | Entregues | Arquivados
      if (mpState.ctab === 'archived') { if (!f.arquivada) return false; }
      else if (f.arquivada) return false;
      else if (mpState.ctab !== 'all' && mpFolderPhase(f) !== mpState.ctab) return false;
    } else {
    if (mpState.tab === 'archived') { if (!f.arquivada) return false; }
    else if (f.arquivada) return false;
    if (mpState.tab === 'recent' && !(f.upd && new Date(f.upd).getTime() >= limite)) return false;
    }
    if (mpState.status !== 'all' && f.status !== mpState.status) return false;
    if (mpState.client !== 'all' && f.cliente !== mpState.client) return false;
    if (!q) return true;
    return f.titulo.toLowerCase().includes(q) || f.cliente.toLowerCase().includes(q)
      || (f.extra && f.extra.includes(q))
      || f.lista.some((p) => String(p.name || '').toLowerCase().includes(q)
        || (p.client_info && String(p.client_info.address || '').toLowerCase().includes(q)));
  });
  const s = mpState.dir === 'asc' ? 1 : -1;
  v.sort((a, b) => {
    if (a.key === CU_LOOSE) return 1;            // "Pedidos sem projeto" no fim de tudo
    if (b.key === CU_LOOSE) return -1;
    if (a.key === MP_NONE) return 1;             // "Sem pasta" sempre no fim
    if (b.key === MP_NONE) return -1;
    if (mpState.sort === 'name') return s * a.titulo.localeCompare(b.titulo);
    // ORDENAR POR COLUNA (15/11, Matt: "quero que esse filtro quando clique
    // classifique e ordene por status ou coluna, assim como última
    // atualização faz"). Status/produção seguem a ordem do andamento.
    if (mpState.sort === 'client') return s * (a.cliente || '\uffff').localeCompare(b.cliente || '\uffff') || a.titulo.localeCompare(b.titulo);
    if (mpState.sort === 'count') return s * (a.n - b.n) || a.titulo.localeCompare(b.titulo);
    if (mpState.sort === 'status') return s * (MP_ORD_STATUS.indexOf(a.status) - MP_ORD_STATUS.indexOf(b.status)) || String(b.upd || '').localeCompare(String(a.upd || ''));
    if (mpState.sort === 'prod') return s * (MP_ORD_PROD.indexOf(a.prod) - MP_ORD_PROD.indexOf(b.prod)) || String(b.upd || '').localeCompare(String(a.upd || ''));
    return s * String(a.upd || '').localeCompare(String(b.upd || ''));
  });
  return v;
}

// Fase da pasta na Central (15/11): nada aprovado ainda = em construção;
// algo aprovado = em produção; tudo entregue = entregues.
function mpFolderPhase(f) {
  if (f.kind === 'build') return 'build';
  if (f.kind === 'orders') return f.prod === 'done' ? 'done' : 'prod';
  if (f.prod === 'done') return 'done';
  if (f.status === 'approved') return 'prod';
  return 'build';
}

// Pedidos da pasta, uma linha por ambiente enviado (só na Central).
function mpOrdersHtml(f) {
  const enviados = f.lista.filter((p) => p.frozen_order_id && mpState.ordersById[p.frozen_order_id]);
  if (!enviados.length) return '';
  const linha = (p) => {
    const o = mpState.ordersById[p.frozen_order_id];
    const est = mpProjStage(p);
    const emb = est.st === 'prod' ? mpProdEmbalagem([o]) : null; // packed | ready
    const prodSt = est.st === 'done' ? 'done' : est.st === 'prod' ? (emb || (est.emLote ? 'in_prod' : 'scheduled')) : '';
    const prodRot = prodSt ? mpT('pr_' + prodSt) : '';
    const num = Number(o.factory_number) > 0 ? '<span class="po-order-factory-no">' + String(Number(o.factory_number)).padStart(5, '0') + '</span>' : '';
    return '<div class="cu-order">' + num
      + '<strong>' + mpEsc(p.name || o.po_name || '—') + '</strong>'
      + '<span class="mp-chip">' + mpEsc(typeof orderStatusLabel === 'function' ? orderStatusLabel(o.status) : o.status) + '</span>'
      + (prodRot ? '<span class="mp-chip pr-' + prodSt + '">' + mpEsc(prodRot) + '</span>' : '')
      + (prodSt === 'in_prod' ? mpPackingChip([o]) : '')
      + '<button type="button" class="secondary" data-act="order" data-order="' + mpEsc(o.id) + '">' + mpEsc(I18n.t('cu.view_order')) + '</button></div>';
  };
  return '<div class="cu-orders"><div class="cu-sub">' + mpEsc(I18n.t('cu.orders')) + '</div>' + enviados.map(linha).join('') + '</div>'
    + '<div class="cu-sub">' + mpEsc(I18n.t('cu.projects')) + '</div>';
}

const MP_ORD_STATUS = ['dev', 'proposal', 'approved'];
const MP_ORD_PROD = ['waiting', 'scheduled', 'in_prod', 'packed', 'ready', 'done'];
// Cabeçalho da tabela: toda coluna ordena ao clicar (de novo = inverte).
function mpHeadCells() {
  const col = (key, rot) => '<th class="mp-th-sort' + (mpState.sort === key ? ' is-sorted' : '') + '" data-act="sortcol" data-col="' + key + '">'
    + mpEsc(rot) + ' ' + (mpState.sort === key ? (mpState.dir === 'desc' ? '↓' : '↑') : '↕') + '</th>';
  return col('name', mpT('col_project')) + col('client', mpT('col_client')) + col('count', mpT('col_count'))
    + col('status', mpT('col_status')) + col('prod', mpT('col_prod')) + col('updated', mpT('col_updated'));
}

// PASTA ABERTA NA CENTRAL (15/11, 2ª rodada — Matt: "quero colocar todas
// informações dentro dos pedidos, numa só tela, na pasta com status. quando
// clica em cada um abre as informações. pra ficar a tela mais limpa
// possível"). Resumo (último pedido / pedidos / liberados / valor), faixa de
// etapas da fábrica (trkFolderStages, portal-31), Liberar todos, e uma linha
// por pedido (clique = tela do pedido). Projetos ficam recolhidos embaixo.
function cuMoney(v) { return typeof formatMoney === 'function' ? formatMoney(v) : '$' + Number(v || 0).toFixed(2); }
function cuOrderTotal(o) {
  const t = mpState.totals[o.id];
  if (t == null) return null;
  return (typeof isSellerAccount === 'function' && isSellerAccount() && typeof getDisplayPrice === 'function') ? getDisplayPrice(t) : t;
}
let cuTotalsBusy = false;
async function cuEnsureTotals(orders) {
  const falta = orders.filter((o) => mpState.totals[o.id] == null).map((o) => o.id);
  if (!falta.length || cuTotalsBusy) return;
  cuTotalsBusy = true;
  try {
    falta.forEach((id) => { mpState.totals[id] = 0; });
    for (let i = 0; i < falta.length; i += 100) {
      const parte = falta.slice(i, i + 100);
      const { data } = await supabaseClient.from('order_items').select('order_id, total_price').in('order_id', parte);
      (data || []).forEach((it) => { mpState.totals[it.order_id] = (mpState.totals[it.order_id] || 0) + Number(it.total_price || 0); });
    }
  } catch (e) { /* sem valor: fica 0 */ }
  cuTotalsBusy = false;
  mpRender();
}
function cuFolderHtml(f) {
  const ords = (f.orders || []).slice().sort((a, b) => String(b.submitted_at || '').localeCompare(String(a.submitted_at || '')));
  if (!ords.length) return '<p class="hint cu-noorders">' + mpEsc(I18n.t('cu.no_orders')) + '</p>';
  const LIB = ['approved', 'paid', 'delivered'];
  const nLib = ords.filter((o) => LIB.includes(o.status)).length;
  const nPend = ords.filter((o) => o.status === 'submitted' && o.order_type !== 'cutting_list').length;
  const vals = ords.map(cuOrderTotal);
  const soma = vals.every((v) => v == null) ? null : vals.reduce((a, v) => a + (v || 0), 0);
  const ult = ords[0].submitted_at ? new Date(ords[0].submitted_at).toLocaleDateString(mpLocale()) : '—';
  const projNome = {};
  f.lista.forEach((p) => { if (p.frozen_order_id) projNome[p.frozen_order_id] = p.name; });
  const stat = (k, v) => '<div><span>' + mpEsc(I18n.t('my_orders.' + k)) + '</span><strong>' + v + '</strong></div>';
  const linha = (o) => {
    const t = mpState.trackByOrder[o.id];
    const prodSt = o.status === 'delivered' ? 'done' : LIB.includes(o.status) ? (mpProdEmbalagem([o]) || ((t && t.batch_code) ? 'in_prod' : 'scheduled')) : null;
    const v = cuOrderTotal(o);
    const num = Number(o.factory_number) > 0 ? '<span class="po-order-factory-no">' + String(Number(o.factory_number)).padStart(5, '0') + '</span>' : '';
    return '<div class="cu-order" data-act="order" data-order="' + mpEsc(o.id) + '" role="button" tabindex="0">' + num
      + '<strong>' + mpEsc(projNome[o.id] || o.po_name || o.client_name || '—') + '</strong>'
      + '<span class="cu-o-val">' + (v == null ? '' : mpEsc(cuMoney(v))) + '</span>'
      + '<span class="mp-chip' + (LIB.includes(o.status) ? ' st-approved' : ' st-proposal') + '">' + mpEsc(typeof orderStatusLabel === 'function' ? orderStatusLabel(o.status) : o.status) + '</span>'
      + (prodSt ? '<span class="mp-chip pr-' + prodSt + '">' + mpEsc(mpT('pr_' + prodSt)) + '</span>' : '')
      + (prodSt === 'in_prod' ? mpPackingChip([o]) : '')
      + '<span class="cu-o-go">›</span></div>';
  };
  return '<div class="cu-sum">'
    + '<div class="cu-stats">' + stat('stat_last', mpEsc(ult)) + stat('stat_orders', ords.length) + stat('stat_released', nLib + '/' + ords.length)
    + stat('stat_value', soma == null ? '…' : mpEsc(cuMoney(soma))) + '</div>'
    + (nPend && f.key !== CU_LOOSE ? '<div class="cu-approve"><button type="button" class="secondary" data-act="approve">' + mpEsc(I18n.t('my_orders.folder_approve_btn', { n: nPend })) + '</button><span class="hint cu-approve-st"></span></div>' : '')
    + '</div>'
    + '<div class="cu-stages" data-stages="' + mpEsc(f.key) + '"></div>'
    + '<div class="cu-orders">' + ords.map(linha).join('') + '</div>';
}
// depois de desenhar: valores e faixa de etapas das pastas abertas
function cuAfterRender(folders) {
  if (!mpState.central) return;
  const abertas = folders.filter((f) => mpState.open.has(f.key) && (f.orders || []).length);
  const todos = abertas.reduce((a, f) => a.concat(f.orders), []);
  if (todos.length) cuEnsureTotals(todos);
  abertas.forEach((f) => {
    let el = null;
    document.querySelectorAll('#po-mp-v2 .cu-stages').forEach((x) => { if (x.dataset.stages === f.key) el = x; });
    if (el && typeof trkFolderStages === 'function') trkFolderStages(f.orders, el);
  });
}

// ---------- desenho ----------
const MP_ICO = {
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/></svg>',
  factory: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 21V10l6 4v-4l6 4V5h4v16z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>'
};

function mpRender() {
  const box = mpBox();
  if (!box || !mpState.loaded) return;
  const foco = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('mp-search-input');
  mpParkCards();
  const folders = mpFolders();
  const ativos = folders.filter((f) => !f.arquivada);
  const projs = ativos.reduce((a, f) => a.concat(f.lista), []);
  const est = projs.map(mpProjStage);
  const nProd = est.filter((e) => e.st === 'prod').length;
  const nDone = est.filter((e) => e.st === 'done').length;
  const nDev = projs.length - nProd - nDone;
  const nPastas = ativos.filter((f) => f.key !== MP_NONE).length;
  const clientes = [...new Set(folders.map((f) => f.cliente).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const vis = mpVisible(folders);
  const nTab = (t) => { const antes = mpState.tab; mpState.tab = t; const n = mpVisible(folders).length; mpState.tab = antes; return n; };
  const stat = (cls, ico, rot, n) => '<div class="mp-stat ' + cls + '"><span class="mp-stat-ico">' + ico + '</span><div><span>' + mpEsc(rot) + '</span><strong>' + n + '</strong></div></div>';
  const opt = (v, rot, sel) => '<option value="' + mpEsc(v) + '"' + (sel === v ? ' selected' : '') + '>' + mpEsc(rot) + '</option>';
  const chip = (cls, rot) => '<span class="mp-chip ' + cls + '">' + mpEsc(rot) + '</span>';

  const linhas = vis.map((f) => {
    const aberta = mpState.open.has(f.key);
    const stRot = mpT('st_' + f.status) + (f.status === 'approved' && f.nAprov < f.n ? ' ' + f.nAprov + '/' + f.n : '');
    const menu = (mpState.menu === f.key) ? mpMenuHtml(f) : '';
    return '<tr class="mp-row' + (aberta ? ' is-open' : '') + '" data-k="' + mpEsc(f.key) + '">'
      + '<td class="mp-c-name"><span class="mp-chev">' + MP_ICO.chev + '</span><span class="mp-fold' + (f.kind === 'orders' ? ' cu-ico-orders' : '') + '">' + (f.kind === 'orders' ? MP_ICO.factory : f.single ? MP_ICO.layers : MP_ICO.folder) + '</span><strong>' + mpEsc(f.titulo) + '</strong>'
        + (mpState.central && mpState.ctab === 'all' ? ' <span class="cu-kind">' + mpEsc(I18n.t(f.kind === 'orders' ? 'cu.kind_orders' : 'cu.kind_project')) + '</span>' : '') + '</td>'
      + '<td>' + (f.cliente ? mpEsc(f.cliente) : '—') + '</td>'
      + '<td class="mp-c-n"><span class="mp-lay">' + MP_ICO.layers + '</span><strong>' + f.n + '</strong></td>'
      + '<td>' + chip('st-' + f.status, stRot) + '</td>'
      + '<td>' + (f.kind === 'build' ? '—' : chip('pr-' + f.prod, mpT('pr_' + f.prod)) + (f.prod === 'in_prod' ? ' ' + mpPackingChip(f.orders) : '')) + '</td>'
      + '<td class="mp-c-date">' + mpEsc(mpDate(f.upd)) + '</td>'
      + '<td class="mp-c-menu">' + (f.key !== MP_NONE && f.key !== CU_LOOSE && f.kind !== 'orders' && !f.single ? '<button type="button" class="mp-dots" data-act="menu" aria-label="' + mpEsc(mpT('menu')) + '">⋯</button>' + menu : '') + '</td>'
      + '</tr>'
      + (aberta ? '<tr class="mp-exp"><td colspan="7">'
        + (f.kind === 'orders' ? cuFolderHtml(f) : '')
        // PROJETOS DO PEDIDO (18/11, Matt: "preciso enviar o 3D pro montador,
        // mas não aparece mais o compartilhamento depois de ir pra produção,
        // também não consigo mais duplicar ou dar share"). Pasta de pedidos
        // mostra o cartão do projeto congelado (Ver 3D / Duplicar /
        // Compartilhar) — mesmo cartão da lista antiga, via mpAttachCards.
        + (f.kind === 'orders' && (f.lista || []).length
          ? '<div class="cu-ordprojs"><h4>' + mpEsc(I18n.t('cu.order_projects')) + '</h4>'
            + f.lista.map((p) => '<div class="mp-exp-box cu-ordproj" data-proj="' + mpEsc(p.id) + '"><p class="hint">' + mpEsc(mpT('loading')) + '</p></div>').join('')
            + '</div>'
          : '')
        + '<div class="mp-exp-status hint" data-st="' + mpEsc(f.key) + '"></div>'
        + (f.kind === 'orders' || f.key === CU_LOOSE ? ''
          : f.single
            ? '<div class="mp-exp-box cu-build cu-single" data-proj="' + mpEsc(f.single.id) + '"><p class="hint">' + mpEsc(mpT('loading')) + '</p></div>'
            : '<div class="mp-exp-box' + (f.kind === 'build' ? ' cu-build' : '') + '" data-folder="' + mpEsc(f.kind === 'build' ? f.nome : f.key) + '"><p class="hint">' + mpEsc(mpT('loading')) + '</p></div>')
        + (typeof docFolderHtml === 'function' ? docFolderHtml(f) : '')
        + '</td></tr>' : '');
  }).join('');

  if (mpState.central) {
    // CENTRAL DE PEDIDOS (15/11, Matt: "tudo num só lugar... bem claro e
    // intuitivo, sem muita coisa na tela"): só busca + 4 abas + a tabela.
    const nC = (t) => { const a = mpState.ctab; mpState.ctab = t; const n = mpVisible(folders).length; mpState.ctab = a; return n; };
    box.innerHTML = ''
      + '<div class="mp-head"><div><h2>' + mpEsc(I18n.t('my_orders.title')) + '</h2><p class="hint">' + mpEsc(I18n.t('cu.subtitle')) + '</p></div>'
      // ▶ vídeo tutorial da Central, um por idioma (28/11, Matt) — assets/tutorial/central-<en|es|pt>.mp4, portal-50
      + '<div style="display:flex;gap:10px;align-items:center">' + (window.LegnoBoasVindas && LegnoBoasVindas.abreVideoCentral ? '<button type="button" class="cu-tut" data-cu-tut="1"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10.2 9.2v5.6l4.6-2.8z" fill="currentColor"/></svg>' + mpEsc({ pt: 'Como funciona', en: 'How it works', es: 'Cómo funciona' }[(I18n.getLanguage && I18n.getLanguage()) || 'en'] || 'How it works') + '</button>' : '')
      + '<button type="button" class="mp-new" data-act="new">+ ' + mpEsc(mpT('new_project')) + '</button></div></div>'
      + '<div class="cu-bar"><div class="mp-tabs cu-tabs">'
      + ['build', 'prod', 'done'].map((t) => '<button type="button" class="mp-tab cu-tab cu-' + t + (mpState.ctab === t ? ' is-on' : '') + '" data-act="ctab" data-tab="' + t + '">' + mpEsc((t === 'all' ? mpT('tab_all') : I18n.t('cu.tab_' + t))) + ' <span class="cu-n">' + nC(t) + '</span></button>').join('')
      + '</div>'
      + '<label class="mp-search">' + MP_ICO.search + '<input type="search" class="mp-search-input" placeholder="' + mpEsc(mpT('search_ph')) + '" value="' + mpEsc(mpState.q) + '"></label>'
      + (mpState.archCol ? '<button type="button" class="cu-arch' + (mpState.ctab === 'archived' ? ' is-on' : '') + '" data-act="ctab" data-tab="archived">' + mpEsc(mpT('tab_archived')) + ' (' + nC('archived') + ')</button>' : '')
      + '</div>'
      + (vis.length
        ? '<div class="mp-table-wrap"><table class="mp-table"><thead><tr>'
          + mpHeadCells() + '<th></th>'
          + '</tr></thead><tbody>' + linhas + '</tbody></table></div>'
        : '<p class="hint mp-empty">' + mpEsc(I18n.t(mpState.rows.length ? 'cu.empty_tab' : 'cu.none_yet')) + '</p>');
    if (foco) {
      const inp = box.querySelector('.mp-search-input');
      if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) { /* ok */ } }
    }
    mpAttachCards();
    cuAfterRender(folders);
    return;
  }
  box.innerHTML = ''
    + '<div class="mp-head"><div><h2>' + mpEsc(I18n.t('project.my_projects_title')) + '</h2><p class="hint">' + mpEsc(mpT('subtitle')) + '</p></div>'
    + '<button type="button" class="mp-new" data-act="new">+ ' + mpEsc(mpT('new_project')) + '</button></div>'
    + '<div class="mp-stats">'
    + stat('s-folders', MP_ICO.folder, mpT('stat_folders'), nPastas)
    + stat('s-projects', MP_ICO.layers, mpT('stat_projects'), projs.length)
    + stat('s-prod', MP_ICO.factory, mpT('stat_prod'), nProd)
    + stat('s-dev', MP_ICO.clock, mpT('stat_dev'), nDev)
    + stat('s-done', MP_ICO.check, mpT('stat_done'), nDone)
    + '</div>'
    + '<div class="mp-filters">'
    + '<label class="mp-search">' + MP_ICO.search + '<input type="search" class="mp-search-input" placeholder="' + mpEsc(mpT('search_ph')) + '" value="' + mpEsc(mpState.q) + '"></label>'
    + '<select data-f="status">' + opt('all', mpT('f_status_all'), mpState.status) + opt('dev', mpT('f_status') + ' ' + mpT('st_dev'), mpState.status) + opt('proposal', mpT('f_status') + ' ' + mpT('st_proposal'), mpState.status) + opt('approved', mpT('f_status') + ' ' + mpT('st_approved'), mpState.status) + '</select>'
    + '<select data-f="client">' + opt('all', mpT('f_client_all'), mpState.client) + clientes.map((c) => opt(c, c, mpState.client)).join('') + '</select>'
    + '<select data-f="sort">' + opt('updated', mpT('sort_updated'), mpState.sort) + opt('name', mpT('sort_name'), mpState.sort) + '</select>'
    + '</div>'
    + '<div class="mp-tabs">'
    + ['all', 'recent', 'archived'].map((t) => '<button type="button" class="mp-tab' + (mpState.tab === t ? ' is-on' : '') + '" data-act="tab" data-tab="' + t + '">' + mpEsc(mpT('tab_' + t)) + ' (' + nTab(t) + ')</button>').join('')
    + '</div>'
    + (vis.length
      ? '<div class="mp-table-wrap"><table class="mp-table"><thead><tr>'
        + mpHeadCells() + '<th></th>'
        + '</tr></thead><tbody>' + linhas + '</tbody></table></div>'
      : '<p class="hint mp-empty">' + mpEsc(mpT(mpState.rows.length ? 'none_match' : 'none_yet')) + '</p>');

  if (foco) {
    const inp = box.querySelector('.mp-search-input');
    if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) { /* ok */ } }
  }
  mpAttachCards();
}

function mpMenuHtml(f) {
  const it = (act, rot, cls, off) => '<button type="button" class="mp-menu-item' + (cls ? ' ' + cls : '') + '" data-act="' + act + '"' + (off ? ' disabled title="' + mpEsc(off) + '"' : '') + '>' + mpEsc(rot) + '</button>';
  const podeProposta = typeof generateClientProposalPDF === 'function' && (typeof canGenerateProposal !== 'function' || canGenerateProposal());
  const podeEnviar = typeof isRetailClientAccount !== 'function' || !isRetailClientAccount();
  return '<div class="mp-menu">'
    + (podeProposta ? it('proposal', I18n.t('fav.folder_proposal_btn')) : '')
    + it('share', I18n.t('fav.folder_share_btn'))
    + it('rename', I18n.t('fav.folder_rename_btn'))
    + (podeEnviar ? it('send', I18n.t('fav.folder_send_btn')) : '')
    + (window.LEGNO_IS_ADMIN === true || mpAdminCache === true ? it('budget', mpT('budget_btn')) : '')
    // Arquivar oculto (28/11, Matt) — só aparece pra DESARQUIVAR o que já está arquivado
    + (f.arquivada ? it('archive', mpT('unarchive')) : '')
    + it('delete', I18n.t('fav.folder_delete_btn'), 'is-danger')
    + '</div>';
}

// Cartões que estavam numa pasta aberta voltam pra um "estacionamento"
// escondido antes de a tabela ser redesenhada — senão o innerHTML novo os
// apagaria e a pasta reabriria vazia até a lista antiga recarregar.
const mpParked = new Map(); // chave da pasta -> grade de cartões
function mpParkCards() {
  const box = document.getElementById('po-mp-v2');
  if (!box) return;
  // cartão de projeto solto (linha própria na Central) volta pra grade dele
  box.querySelectorAll('.mp-exp-box[data-proj] .po-myproj-card').forEach((c) => {
    if (c._home && document.body.contains(c._home)) c._home.appendChild(c); else c.remove();
  });
  box.querySelectorAll('.mp-exp-box').forEach((alvo) => {
    const grid = alvo.querySelector('.po-myproj-grid');
    if (grid && grid.querySelector('.po-myproj-card')) { mpParked.set(alvo.dataset.folder, grid); grid.remove(); }
  });
}

// Move a grade de cartões (lista antiga ou estacionamento) pra pasta aberta.
function mpAttachCards() {
  const box = document.getElementById('po-mp-v2');
  const antigo = document.getElementById('po-proj-fav-list');
  if (!box || !antigo) return;
  box.querySelectorAll('.mp-exp-box[data-proj]').forEach((alvo) => {
    if (alvo.querySelector('.po-myproj-card')) return;
    let card = null;
    antigo.querySelectorAll('.po-myproj-card').forEach((c) => { if (c.dataset.projId === alvo.dataset.proj) card = c; });
    if (!card) return;
    if (!card._home || !antigo.contains(card._home)) card._home = card.parentNode;
    const grid = document.createElement('div');
    grid.className = 'po-myproj-grid';
    grid.appendChild(card);
    alvo.innerHTML = '';
    alvo.appendChild(grid);
  });
  box.querySelectorAll('.mp-exp-box[data-folder]').forEach((alvo) => {
    const k = alvo.dataset.folder;
    let grid = null;
    antigo.querySelectorAll('details.po-myproj-folder').forEach((d) => { if (d.dataset.folder === k) grid = d.querySelector('.po-myproj-grid'); });
    if (!grid && k === MP_NONE && !antigo.querySelector('details.po-myproj-folder')) {
      // conta sem pasta nenhuma: a lista antiga é uma grade só
      const soltos = antigo.querySelectorAll(':scope > .po-myproj-card');
      if (soltos.length) { grid = document.createElement('div'); grid.className = 'po-myproj-grid'; soltos.forEach((c) => grid.appendChild(c)); }
    }
    // a lista antiga acabou de refazer esta pasta: vale a versão nova
    if (grid && grid.querySelector('.po-myproj-card')) { mpParked.delete(k); alvo.innerHTML = ''; alvo.appendChild(grid); return; }
    if (alvo.querySelector('.po-myproj-card')) return; // já tem
    const guardada = mpParked.get(k);
    if (guardada) { mpParked.delete(k); alvo.innerHTML = ''; alvo.appendChild(guardada); }
  });
}

// ---------- ações ----------
function mpFolderByKey(k) { return mpFolders().find((f) => f.key === k) || null; }

async function mpArchive(f) {
  const ids = f.lista.map((p) => p.id);
  const valor = f.arquivada ? null : new Date().toISOString();
  const { data, error } = await supabaseClient.from('user_projects').update({ archived_at: valor }).in('id', ids).select('id');
  const errorEl = document.getElementById('po-proj-fav-error');
  if (error || !data || data.length < ids.length) {
    if (errorEl) { errorEl.textContent = error ? error.message : mpT('archive_partial', { n: (data || []).length, total: ids.length }); errorEl.style.display = 'block'; }
  }
  mpLoad();
}

// ORÇAMENTO DA PASTA (12/11, Matt: "quero um orçamento pra ver número de
// peças e valor fábrica da pasta toda (só admin)"). Abre cada projeto da
// pasta no editor (mesmo caminho da Proposta do cliente / Enviar pasta),
// reprecifica e roda o MESMO collectProjectCostReport do "$ Fábrica" — os
// números batem com o que a aba Fábrica mostra projeto a projeto.
// Peças = pecasCorte (regra do plano de corte / lote do ERP). No fim
// devolve o editor como estava. Só admin, mesmo se MP_SO_ADMIN virar false.
let mpBudgetRunning = false;
async function mpFolderBudget(f, stEl) {
  if (mpBudgetRunning || !f || !f.lista.length) return;
  if (window.LEGNO_IS_ADMIN !== true) {
    let admin = false;
    try { const { data, error } = await supabaseClient.rpc('is_admin'); admin = !error && data === true; } catch (e) { /* não */ }
    if (!admin) return;
  }
  if (typeof collectProjectCostReport !== 'function') return;
  if (projectSlots.length && projectDirty && !confirm(I18n.t('proposal.client_confirm_unsaved'))) return;
  mpBudgetRunning = true;
  const say = (msg) => { if (stEl) stEl.textContent = msg || ''; };
  const abertoAntes = loadedProjectFavorite && loadedProjectFavorite.id ? loadedProjectFavorite.id : null;
  const lista = f.lista.slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true }));
  const linhas = [];
  const falhas = [];
  // 29/11 (Matt: "quero os valores com desconto, valor pro cliente e quanto a loja fica
  // de margem"): config de preço de quem é o projeto ("Preço de" ou o dono), mesma regra
  // da Central/portal-47 — perfis carregados uma vez.
  try { if (typeof pdCarregaPerfis === 'function') await pdCarregaPerfis(); } catch (e) { /* sem perfis: usa a minha */ }
  try {
    for (let i = 0; i < lista.length; i++) {
      const row = lista[i];
      say(mpT('budget_progress', { i: i + 1, n: lista.length, name: row.name || '' }));
      try {
        await fetchProjectFullRow(row);
        const r = await restoreFavoriteProject(row, false);
        if (!r || !r.ok) throw (r && r.error) || new Error('load');
        await projectWaitInteriorsReady();
        if (typeof ensureAccessoryCatalog === 'function') await ensureAccessoryCatalog();
        if (typeof repriceAllProjectSlots === 'function') repriceAllProjectSlots();
        const slots = projectSlots.filter((s) => !(s.module && s.module.visual_only));
        const rel = collectProjectCostReport(projectSlots);
        linhas.push({
          nome: row.name || '—',
          enviado: !!row.frozen_order_id,
          modulos: slots.length,
          pecas: rel.pecasCorte,
          // mesma divisão da aba $ Fábrica (renderMoneyFabrica): ferragem e
          // peça comprada contam como matéria-prima
          materia: Object.keys(rel.material).reduce((a, k) => a + rel.material[k].custo, 0)
            + Object.keys(rel.fita).reduce((a, k) => a + rel.fita[k].custo, 0)
            + rel.ferragem.dobradica.custo + rel.ferragem['corrediça'].custo
            + Object.keys(rel.ferragemMontagem).reduce((a, k) => a + rel.ferragemMontagem[k].custo, 0)
            + Object.keys(rel.pecasCompradas).reduce((a, k) => a + rel.pecasCompradas[k].custo, 0),
          mo: Object.keys(rel.labor).reduce((a, k) => a + (Number(rel.labor[k]) || 0), 0),
          custo: rel.totalCusto,
          venda: rel.totalVenda,
          faltou: r.skipped || 0,
          preco: await mpBudgetPreco(row, rel.totalVenda)
        });
      } catch (err) {
        falhas.push((row.name || row.id) + ' — ' + ((err && err.message) || String(err)));
      }
    }
  } finally {
    try {
      if (abertoAntes) {
        const { data } = await supabaseClient.from('user_projects').select('*').eq('id', abertoAntes).single();
        if (data) await restoreFavoriteProject(data, true);
      } else {
        projectSlots = [];
        resetProject();
      }
    } catch (e) { console.error('[orçamento da pasta] reabrir:', e); }
    mpBudgetRunning = false;
    say('');
  }
  mpBudgetModal(f.nome || I18n.t('fav.folder_none'), linhas, falhas);
}

// Venda do projeto pra quem ele é: tabela → (−desconto da loja, extras de custo) =
// o que a fábrica recebe → (+margem, extras de margem) = venda ao cliente. Valor
// manual da proposta (user_projects.client_price, migration 356) vence a conta.
async function mpBudgetPreco(row, tabela) {
  const me = (typeof currentUser !== 'undefined' && currentUser) ? currentUser.id : null;
  const uid = (row.client_info && row.client_info.price_user_id) || row.client_user_id || me;
  let cfg = null;
  if (typeof pdCfgDe === 'function') {
    try { if (typeof pdCarregaExtras === 'function' && typeof pdDono === 'function') await pdCarregaExtras(pdDono(uid)); } catch (e) { /* sem extras */ }
    cfg = pdCfgDe(uid);
  }
  if (!cfg) {
    cfg = { desc: typeof getFactoryDiscountPct === 'function' ? Number(getFactoryDiscountPct()) || 0 : 0,
      mg: typeof getResaleMarginPct === 'function' ? Number(getResaleMarginPct()) || 0 : 0,
      extras: typeof resolveDealerPricingExtras === 'function' ? resolveDealerPricingExtras('custo').concat(resolveDealerPricingExtras('margem')) : [] };
  }
  const ex = cfg.extras || [];
  const ap = (v, side) => (typeof applyPricingExtras === 'function' ? applyPricingExtras(v, tabela, ex.filter((x) => x.side === side)) : v);
  const net = ap(tabela * (1 - (cfg.desc || 0) / 100), 'custo');
  const calc = ap(cfg.mg > 0 ? net * (1 + cfg.mg / 100) : net, 'margem');
  const manual = Number(row.client_price) > 0 ? Number(row.client_price) : null;
  let quem = '';
  try {
    const P = (typeof pdState !== 'undefined' && pdState.perfis) || {};
    const p = P[uid]; const loja = p && p.role === 'vendedor' && p.parent_dealer_user_id ? P[p.parent_dealer_user_id] : p;
    quem = [p && String(p.email || '').split('@')[0], loja && loja.store_name].filter(Boolean).join(' · ');
  } catch (e) { /* sem nome */ }
  return { uid, quem, desc: cfg.desc || 0, mg: cfg.mg || 0, net, cliente: manual != null ? manual : calc, manual: manual != null };
}

function mpBudgetModal(pasta, linhas, falhas) {
  const old = document.getElementById('po-mp-budget');
  if (old) old.remove();
  const L = ({
    pt: { tit: 'Orçamento — {p}', fab: 'Fábrica', loja: 'Loja', cli: 'Cliente', custo: 'Custo de produção', recebe: 'Fábrica recebe', mfab: 'Margem da fábrica', vende: 'Venda ao cliente', mloja: 'Margem da loja', tab: 'Tabela', desc: 'desconto', mat: 'matéria-prima', mo: 'mão de obra', mods: 'mód.', pcs: 'peças', proj: 'Projeto', total: 'Total da pasta', manual: 'valor manual da proposta', de: 'Preço de', barra: 'Pra onde vai o dinheiro do cliente', sobre_rec: 'do que recebe', sobre_cli: 'da venda',
      nota: 'Custo = mesmo cálculo da aba $ Fábrica (matéria-prima inclui chapa, fita, ferragem e itens comprados). Fábrica recebe = tabela − desconto da loja (+ extras de custo). Venda ao cliente = o que a loja paga + margem dela (+ extras de margem), ou o valor manual da proposta. Tabela é só referência.' },
    en: { tit: 'Budget — {p}', fab: 'Factory', loja: 'Store', cli: 'Client', custo: 'Production cost', recebe: 'Factory receives', mfab: 'Factory margin', vende: 'Client price', mloja: 'Store margin', tab: 'List', desc: 'discount', mat: 'materials', mo: 'labor', mods: 'mod.', pcs: 'pcs', proj: 'Project', total: 'Folder total', manual: 'manual proposal price', de: 'Pricing for', barra: "Where the client's money goes", sobre_rec: 'of what it receives', sobre_cli: 'of the sale',
      nota: 'Cost = same as the $ Factory tab (materials include board, edge band, hardware and purchased items). Factory receives = list − store discount (+ cost extras). Client price = what the store pays + its margin (+ margin extras), or the manual proposal price. List is reference only.' },
    es: { tit: 'Presupuesto — {p}', fab: 'Fábrica', loja: 'Tienda', cli: 'Cliente', custo: 'Costo de producción', recebe: 'Fábrica recibe', mfab: 'Margen de la fábrica', vende: 'Venta al cliente', mloja: 'Margen de la tienda', tab: 'Lista', desc: 'descuento', mat: 'materia prima', mo: 'mano de obra', mods: 'mód.', pcs: 'piezas', proj: 'Proyecto', total: 'Total de la carpeta', manual: 'valor manual de la propuesta', de: 'Precio de', barra: 'A dónde va el dinero del cliente', sobre_rec: 'de lo que recibe', sobre_cli: 'de la venta',
      nota: 'Costo = mismo cálculo de la pestaña $ Fábrica. Fábrica recibe = lista − descuento de la tienda (+ extras de costo). Venta al cliente = lo que paga la tienda + su margen (+ extras de margen), o el valor manual de la propuesta. La lista es solo referencia.' }
  })[(typeof I18n !== 'undefined' && I18n.getLanguage && I18n.getLanguage()) || 'pt'] || null;
  const T = L || ({}).pt;
  const money = (v) => (typeof formatMoney === 'function' ? formatMoney(v) : '$' + Number(v || 0).toFixed(2));
  const pct = (a, b) => (b > 0 ? ((a / b) * 100).toFixed(1) + '%' : '—');
  const C = { custo: '#6b7280', fab: '#8a5a2b', cli: '#15803d', loja: '#1d4ed8' };
  const BG = { custo: '#f3f4f6', fab: '#f6ede3', cli: '#e8f5ec', loja: '#e8eefc' };
  const ls = linhas.map((l) => {
    const p = l.preco || { net: l.venda, cliente: l.venda, desc: 0, mg: 0 };
    return Object.assign({}, l, { net: p.net, cli: p.cliente, mfab: p.net - l.custo, mloja: p.cliente - p.net, p });
  });
  const tot = ls.reduce((a, l) => ({ modulos: a.modulos + l.modulos, pecas: a.pecas + l.pecas, materia: a.materia + l.materia, mo: a.mo + l.mo, custo: a.custo + l.custo, venda: a.venda + l.venda, net: a.net + l.net, cli: a.cli + l.cli, mfab: a.mfab + l.mfab, mloja: a.mloja + l.mloja }),
    { modulos: 0, pecas: 0, materia: 0, mo: 0, custo: 0, venda: 0, net: 0, cli: 0, mfab: 0, mloja: 0 });
  const quems = Array.from(new Set(ls.map((l) => (l.p.quem || '') + ' (−' + l.p.desc + '% · +' + l.p.mg + '%)')));
  const card = (cor, bg, tit, big, sub) => '<div style="flex:1;min-width:150px;background:' + bg + ';border-left:4px solid ' + cor + ';border-radius:10px;padding:10px 14px;">'
    + '<div style="font-size:11.5px;font-weight:600;color:' + cor + ';text-transform:uppercase;letter-spacing:.03em;">' + mpEsc(tit) + '</div>'
    + '<div style="font-size:22px;font-weight:800;color:#1f1b16;margin-top:2px;">' + big + '</div>'
    + (sub ? '<div style="font-size:11.5px;color:#7a7268;margin-top:2px;">' + sub + '</div>' : '') + '</div>';
  const seta = '<div style="align-self:center;color:#b8afa3;font-size:20px;">→</div>';
  const cards = '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:stretch;margin-bottom:12px;">'
    + card(C.custo, BG.custo, T.custo, mpEsc(money(tot.custo)), mpEsc(money(tot.materia) + ' ' + T.mat + ' · ' + money(tot.mo) + ' ' + T.mo))
    + seta + card(C.fab, BG.fab, T.recebe, mpEsc(money(tot.net)), '<b style="color:' + C.fab + '">+' + mpEsc(money(tot.mfab)) + '</b> ' + mpEsc(T.mfab.toLowerCase()) + ' · ' + mpEsc(pct(tot.mfab, tot.net) + ' ' + T.sobre_rec))
    + seta + card(C.cli, BG.cli, T.vende, mpEsc(money(tot.cli)), '<b style="color:' + C.loja + '">+' + mpEsc(money(tot.mloja)) + '</b> ' + mpEsc(T.mloja.toLowerCase()) + ' · ' + mpEsc(pct(tot.mloja, tot.cli) + ' ' + T.sobre_cli))
    + '</div>';
  // barra: o dinheiro do cliente dividido em custo / margem fábrica / margem loja
  const w = (v) => (tot.cli > 0 ? Math.max(0, v / tot.cli * 100) : 0);
  const seg = (v, cor, rot) => '<div title="' + mpEsc(rot + ' ' + money(v)) + '" style="width:' + w(v).toFixed(2) + '%;background:' + cor + ';color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;white-space:nowrap;overflow:hidden;">' + (w(v) > 9 ? mpEsc(rot + ' ' + pct(v, tot.cli)) : '') + '</div>';
  const barra = '<div style="font-size:11.5px;color:#7a7268;margin:2px 0 4px;">' + mpEsc(T.barra) + '</div>'
    + '<div style="display:flex;height:22px;border-radius:6px;overflow:hidden;margin-bottom:6px;">'
    + seg(tot.custo, C.custo, T.custo) + seg(tot.mfab, C.fab, T.mfab) + seg(tot.mloja, C.loja, T.mloja) + '</div>'
    + '<div style="font-size:11.5px;color:#9a9083;margin-bottom:14px;">' + mpEsc(T.de) + ': ' + mpEsc(quems.join(' / ')) + ' · <span>' + mpEsc(T.tab) + ' ' + mpEsc(money(tot.venda)) + ' (−' + mpEsc(pct(tot.venda - tot.net, tot.venda)) + ' ' + mpEsc(T.desc) + ')</span></div>';
  const td = 'padding:7px 10px;border-bottom:1px solid #eee;';
  const num = td + 'text-align:right;white-space:nowrap;';
  const pq = 'display:block;font-size:11px;font-weight:500;';
  const col = (v, cor, sub, forte) => '<td style="' + num + (forte ? 'font-weight:700;' : '') + 'color:' + cor + ';">' + mpEsc(money(v)) + (sub ? '<span style="' + pq + 'color:#9a9083;">' + sub + '</span>' : '') + '</td>';
  const linha = (l, total) => '<tr style="' + (total ? 'font-weight:700;background:#faf7f2;' : '') + '"><td style="' + td + '">' + mpEsc(total ? T.total : l.nome)
    + (!total && l.enviado ? ' <span style="color:#15803d;font-size:11px;">' + mpEsc(mpT('budget_sent')) + '</span>' : '')
    + (!total && l.faltou ? ' <span style="color:#b45309;font-size:11px;">⚠ ' + mpEsc(mpT('budget_missing', { n: l.faltou })) + '</span>' : '')
    + '<span style="' + pq + 'color:#9a9083;">' + l.modulos + ' ' + mpEsc(T.mods) + ' · ' + l.pecas + ' ' + mpEsc(T.pcs) + '</span></td>'
    + col(l.custo, C.custo, mpEsc(money(l.materia) + ' + ' + money(l.mo)))
    + col(l.net, C.fab, mpEsc(T.tab + ' ' + money(l.venda)), true)
    + col(l.mfab, C.fab, mpEsc(pct(l.mfab, l.net)))
    + col(l.cli, C.cli, !total && l.p && l.p.manual ? mpEsc('✎ ' + T.manual) : '', true)
    + col(l.mloja, C.loja, mpEsc(pct(l.mloja, l.cli)))
    + '</tr>';
  const th = (txt, cor) => '<th style="padding:7px 10px;border-bottom:2px solid ' + (cor || '#ddd') + ';text-align:right;font-weight:700;color:' + (cor || '#444') + ';font-size:12.5px;">' + mpEsc(txt) + '</th>';
  const ov = document.createElement('div');
  ov.id = 'po-mp-budget';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:1500;display:flex;align-items:center;justify-content:center;';
  ov.innerHTML = '<div style="background:#fff;border-radius:12px;max-width:1150px;width:95%;max-height:88vh;overflow:auto;padding:20px 22px;box-shadow:0 10px 40px rgba(0,0,0,.25);font-size:14px;">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">'
    + '<h3 style="margin:0;">' + mpEsc(T.tit.replace('{p}', pasta)) + ' <small style="font-weight:500;color:#9a9083;font-size:13px;">· ' + ls.length + ' ' + mpEsc(mpT('budget_projects').toLowerCase()) + '</small></h3>'
    + '<button type="button" class="secondary" data-x="1">✕</button></div>'
    + cards + barra
    + '<table style="width:100%;border-collapse:collapse;"><thead><tr>'
    + '<th style="padding:7px 10px;border-bottom:2px solid #ddd;text-align:left;font-size:12.5px;">' + mpEsc(T.proj) + '</th>'
    + th(T.custo, C.custo) + th(T.recebe, C.fab) + th(T.mfab, C.fab) + th(T.vende, C.cli) + th(T.mloja, C.loja)
    + '</tr></thead><tbody>' + ls.map((l) => linha(l, false)).join('') + linha(tot, true) + '</tbody></table>'
    + '<p class="hint" style="margin-top:10px;font-size:11.5px;">' + mpEsc(T.nota) + '</p>'
    + (falhas.length ? '<p class="error" style="white-space:pre-line;">' + mpEsc(mpT('budget_failed') + '\n• ' + falhas.join('\n• ')) + '</p>' : '')
    + '</div>';
  ov.addEventListener('click', (ev) => { if (ev.target.closest('[data-x]')) ov.remove(); });
  document.body.appendChild(ov);
}

function mpStatusEl(key) {
  let achou = null;
  document.querySelectorAll('#po-mp-v2 .mp-exp-status').forEach((el) => { if (el.dataset.st === key) achou = el; });
  return achou;
}

function mpOnClick(ev) {
  const actEl = ev.target.closest('[data-act]');
  const row = ev.target.closest('.mp-row');
  if (actEl) {
    const act = actEl.dataset.act;
    if (act === 'new') {
      const tab = document.querySelector('.portal-tab-btn[data-tab="po-tab-projects"]');
      if (tab) tab.click();
      if (typeof resetProject === 'function') resetProject();
      return;
    }
    if (act === 'tab') { mpState.tab = actEl.dataset.tab; mpState.menu = null; mpRender(); return; }
    if (act === 'ctab') { mpState.ctab = actEl.dataset.tab; mpState.menu = null; mpRender(); return; }
    if (act === 'order') { if (typeof openOrderDetail === 'function') openOrderDetail(actEl.dataset.order); return; }
    if (act === 'sortcol') {
      const c = actEl.dataset.col;
      if (mpState.sort === c) mpState.dir = mpState.dir === 'desc' ? 'asc' : 'desc';
      else { mpState.sort = c; mpState.dir = (c === 'name' || c === 'client') ? 'asc' : 'desc'; }
      mpRender(); return;
    }
    if (act === 'sortdate') {
      if (mpState.sort === 'updated') mpState.dir = mpState.dir === 'desc' ? 'asc' : 'desc';
      else { mpState.sort = 'updated'; mpState.dir = 'desc'; }
      mpRender(); return;
    }
    if (act === 'approve') {
      const exp = actEl.closest('tr.mp-exp');
      const prev = exp ? exp.previousElementSibling : null;
      const fa = prev ? mpFolderByKey(prev.dataset.k) : null;
      if (!fa) return;
      const stEl = exp.querySelector('.cu-approve-st');
      const errEl = document.getElementById('po-orders-error');
      actEl.disabled = true;
      approveFolderOrders(fa.nome || fa.titulo, fa.orders, stEl, errEl).finally(() => { mpLoad(); });
      return;
    }
    if (!row) return;
    const f = mpFolderByKey(row.dataset.k);
    if (!f) return;
    if (act === 'menu') { mpState.menu = (mpState.menu === f.key) ? null : f.key; mpRender(); return; }
    mpState.menu = null;
    // o andamento das ações demoradas aparece dentro da pasta (abre na hora)
    const comStatus = act === 'proposal' || act === 'send' || act === 'budget';
    if (comStatus) mpState.open.add(f.key);
    mpRender();
    const stEl = comStatus ? mpStatusEl(f.key) : null;
    if (act === 'proposal') generateClientProposalPDF(f.nome, f.lista.filter((p) => !p.frozen_order_id), stEl);
    else if (act === 'share') shareProjectFolder(f.nome);
    else if (act === 'rename') { mpState.open.delete(f.key); renameProjectFolder(f.nome, f.todos || f.lista); }
    else if (act === 'send') sendProjectFolderToOrders(f.nome, f.lista, stEl);
    else if (act === 'budget') mpFolderBudget(f, stEl);
    else if (act === 'archive') { if (mpState.archCol) mpArchive(f); }
    else if (act === 'delete') deleteProjectFolder(f.nome, f.todos || f.lista);
    return;
  }
  if (row && !ev.target.closest('.mp-menu')) {
    const k = row.dataset.k;
    if (mpState.open.has(k)) mpState.open.delete(k); else mpState.open.add(k);
    mpState.menu = null;
    mpRender();
  }
}
function mpOnInput(ev) {
  const t = ev.target;
  if (t.classList && t.classList.contains('mp-search-input')) { if (ev.type === 'input') { mpState.q = t.value.trim(); mpRender(); } return; }
  if (ev.type !== 'change' || !t.dataset || !t.dataset.f) return;
  if (t.dataset.f === 'status') mpState.status = t.value;
  else if (t.dataset.f === 'client') mpState.client = t.value;
  else if (t.dataset.f === 'sort') { mpState.sort = t.value; mpState.dir = t.value === 'name' ? 'asc' : 'desc'; }
  mpRender();
}

// ---------- gancho: toda recarga da lista antiga recarrega o painel ----------
let mpOrigLoadList = null;
(function mpHook() {
  if (typeof loadProjectFavoritesList !== 'function') return;
  mpOrigLoadList = loadProjectFavoritesList;
  loadProjectFavoritesList = async function () {
    const sec = mpSection();
    let admin = false;
    try { admin = await mpCanSee(); } catch (e) { admin = false; }
    if (sec) sec.classList.toggle('po-myproj-v2-on', admin);
    if (!admin) {
      const box = document.getElementById('po-mp-v2');
      if (box) box.innerHTML = '';
      return mpOrigLoadList.apply(this, arguments);
    }
    mpBox(); // garante o observador antes de a lista antiga refazer os cartões
    const p = mpOrigLoadList.apply(this, arguments);
    mpLoad();
    return p;
  };
  document.addEventListener('po:lang-changed', () => { try { mpRender(); } catch (e) { /* ok */ } });
})();


// ============================================================
// CENTRAL DE PEDIDOS UNIFICADA (2026-11-15) — TESTE, SÓ ADMINISTRADOR
// ============================================================
// Matt: "colocar meus projetos na central de pedidos. pra ficar tudo num só
// lugar... bem claro e intuitivo, sem muita coisa na tela" / "gosto mais da
// versão meus projetos, com as pastas status" / "separar o que já está em
// produção, fechado, entregue, e o que está sendo construído" / "ao clicar
// puxa as informações completas e projetos" / "antes de rodar isso quero
// testar".
// Ao abrir a Central, o MESMO painel por pasta de cima (#po-mp-v2, mpState)
// é MOVIDO pra lá em modo central (mpState.central): abas Em construção /
// Em produção / Entregues (+ Arquivados), busca, e ao abrir a pasta os
// pedidos dela (Ver pedido -> openOrderDetail) + os cartões dos projetos. A
// lista antiga de pedidos continua embaixo, recolhida ("Todos os pedidos"),
// pra conferir durante o teste e pros pedidos sem projeto (New Quote).
// Voltar pra Meus Projetos devolve o painel pra lá, no modo de sempre.
// LIGAR PRA TODO MUNDO: CU_SO_ADMIN = false (e MP_SO_ADMIN = false, que é
// quem decide se o painel por pasta existe pra conta).
const CU_SO_ADMIN = false; // 23/11: LIBERADO pros dealers (Matt: "libera a central order e my company pros dealers")

async function cuCanSee() {
  if (!(await mpCanSee())) return false;
  if (!CU_SO_ADMIN) return true;
  return window.LEGNO_IS_ADMIN === true || mpAdminCache === true;
}

function cuMoveTo(central) {
  const box = mpBox();
  const lista = document.getElementById('po-proj-fav-list');
  if (!box || !lista) return;
  const ordersPanel = document.getElementById('po-orders-list-panel');
  const mpSec = mpSection();
  if (central && ordersPanel) {
    ordersPanel.classList.add('cu-on');
    if (box.parentNode !== ordersPanel) ordersPanel.insertBefore(box, ordersPanel.firstChild);
    if (lista.parentNode !== ordersPanel) ordersPanel.appendChild(lista);
    // lista antiga de pedidos recolhida embaixo
    const antiga = document.getElementById('po-orders-list');
    if (antiga && !document.getElementById('cu-old-orders')) {
      const det = document.createElement('details');
      det.id = 'cu-old-orders';
      det.className = 'cu-old-orders';
      const sum = document.createElement('summary');
      sum.textContent = I18n.t('cu.all_orders');
      det.appendChild(sum);
      antiga.parentNode.insertBefore(det, antiga);
      det.appendChild(antiga);
    }
  } else if (mpSec) {
    if (ordersPanel) ordersPanel.classList.remove('cu-on');
    if (box.parentNode !== mpSec) mpSec.insertBefore(box, mpSec.firstChild);
    if (lista.parentNode !== mpSec) mpSec.appendChild(lista);
  }
  mpState.central = !!central;
  mpState.menu = null;
}

async function cuShow(tab) {
  let ok = false;
  try { ok = await cuCanSee(); } catch (e) { ok = false; }
  if (!ok) return;
  if (tab === 'po-tab-my-orders') {
    // salvou projeto / gerou render desde a última leitura: relê a lista da
    // Central (cópia em cxState.scope, portal-44) e os cartões dos projetos
    if (window.LEGNO_CENTRAL_SUJA) {
      window.LEGNO_CENTRAL_SUJA = false;
      try { if (typeof cxState !== 'undefined') { cxState.scope = null; cxState.projCard = {}; } } catch (e) { /* sem a Central+ */ }
      try { if (window.LegnoGaleriaProjeto && LegnoGaleriaProjeto.limpa) LegnoGaleriaProjeto.limpa(); } catch (e) { /* ok */ }
    }
    cuMoveTo(true);
    if (!mpState.loaded) loadProjectFavoritesList(); else { mpRender(); mpLoad(); }
  } else if (tab === 'po-tab-my-projects') {
    // UMA TELA SÓ (15/11, Matt: "deixa só em uma tela as duas, só central
    // de pedidos"): com a Central unificada ligada, Meus Projetos não existe
    // mais como aba — quem cair nela (ex.: "Ver projetos" da equipe) vai pra
    // Central.
    const central = document.querySelector('#po-sidebar .portal-tab-btn[data-tab="po-tab-my-orders"]');
    if (central) { central.click(); return; }
    cuMoveTo(false);
    if (mpState.loaded) mpRender();
  }
}

// Esconde o botão Meus Projetos e traz "Recebeu um projeto?" pra Central
// (recolhido, embaixo) assim que se sabe que a conta vê a Central unificada.
function cuApplySidebar() {
  const btn = document.querySelector('#po-sidebar .portal-tab-btn[data-tab="po-tab-my-projects"]');
  if (btn) btn.style.display = 'none';
  const ordersPanel = document.getElementById('po-orders-list-panel');
  const imp = document.querySelector('#po-tab-my-projects .po-proj-import-box');
  if (ordersPanel && imp && !document.getElementById('cu-import')) {
    const det = document.createElement('details');
    det.id = 'cu-import';
    det.className = 'cu-old-orders';
    const sum = document.createElement('summary');
    sum.textContent = I18n.t('project.import_title');
    det.appendChild(sum);
    det.appendChild(imp);
    ordersPanel.appendChild(det);
  }
}
(function cuWatchAdmin() {
  let feito = false;
  const tick = async () => {
    if (feito || typeof currentUser === 'undefined' || !currentUser) return;
    if (window.LEGNO_IS_ADMIN !== true && CU_SO_ADMIN) return;
    let ok = false;
    try { ok = await cuCanSee(); } catch (e) { ok = false; }
    if (!ok) return;
    feito = true;
    cuApplySidebar();
  };
  setInterval(tick, 1500);
})();

(function cuHook() {
  const side = document.getElementById('po-sidebar');
  if (!side) return;
  side.addEventListener('click', (ev) => {
    const btn = ev.target.closest('.portal-tab-btn');
    if (!btn) return;
    const tab = btn.dataset.tab;
    if (tab !== 'po-tab-my-orders' && tab !== 'po-tab-my-projects') return;
    setTimeout(() => cuShow(tab), 0); // depois da troca de aba de sempre
  });
  document.addEventListener('po:lang-changed', () => {
    const sum = document.querySelector('#cu-old-orders > summary');
    if (sum) sum.textContent = I18n.t('cu.all_orders');
  });
})();

// ==========================================================================
// PROJETO DO PEDIDO EM SÓ LEITURA (2026-11-19)
// ==========================================================================
// Matt (pedido 00044 pra embarcar): "não consigo gerar plano técnico, ele não
// deixa mais eu abrir, conferir uma medida, dar um clique no móvel. Deve
// travar qualquer alteração de cor, tamanho, modelo — isso está certo — mas
// deveria deixar abrir e analisar, emitir plano técnico, pegar uma cota".
//
// Abre o projeto congelado no editor SEM vínculo (restoreFavoriteProject com
// bindAsFavorite=false — o mesmo caminho do Plano Técnico do pedido) e liga
// projectReadOnly. Toda alteração de verdade passa por markProjectDirty (regra
// do 06a), então lá é o ponto único da trava: com o modo ligado, a alteração
// é desfeita na hora (volta pra foto de antes) e aparece o aviso. Seleção,
// câmera, vistas, cotas, abrir portas, Plano Técnico e 3D ficam livres (não
// chamam markProjectDirty). Salvar e "+ Módulo" ficam escondidos. Carregar
// outro projeto, "Novo" ou Fechar no aviso desliga o modo.
let projectReadOnly = null; // { orderId, label, name } quando ligado
let projectReadOnlyAvisoEm = 0;

async function openFrozenProjectReadOnly(proj, errorEl) {
  try { await fetchProjectFullRow(proj); }
  catch (err) { if (errorEl) { errorEl.textContent = err.message || String(err); errorEl.style.display = 'block'; } return; }
  let label = '';
  try {
    const { data } = await supabaseClient.from('orders').select('factory_number').eq('id', proj.frozen_order_id).maybeSingle();
    if (data && Number(data.factory_number) > 0) label = String(Number(data.factory_number)).padStart(5, '0');
  } catch (e) { /* sem número: o aviso usa o nome */ }
  await restoreFavoriteProject(proj, false);
  projectReadOnly = { orderId: proj.frozen_order_id, label: label, name: proj.name };
  projectDirty = false;
  resetProjectUndo();
  projectReadOnlyRefresh();
}

function projectReadOnlyRefresh() {
  document.body.classList.toggle('po-proj-readonly', !!projectReadOnly);
  let bar = document.getElementById('po-proj-readonly-bar');
  if (!projectReadOnly) { if (bar) bar.remove(); return; }
  if (!bar) {
    const ref = document.getElementById('po-proj-error');
    if (!ref || !ref.parentNode) return;
    bar = document.createElement('div');
    bar.id = 'po-proj-readonly-bar';
    ref.parentNode.insertBefore(bar, ref);
  }
  bar.innerHTML = '';
  const txt = document.createElement('span');
  txt.textContent = I18n.t('project.readonly_banner', { n: projectReadOnly.label || projectReadOnly.name || '' });
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'secondary';
  close.textContent = I18n.t('project.readonly_close');
  close.addEventListener('click', () => { projectReadOnly = null; projectReadOnlyRefresh(); if (typeof resetProject === 'function') resetProject(); });
  bar.append(txt, close);
}

(function projectReadOnlyHooks() {
  const origDirty = markProjectDirty;
  markProjectDirty = function () {
    if (!projectReadOnly) return origDirty.apply(this, arguments);
    // a foto de ANTES da alteração ainda é a baseline (origDirty não rodou):
    // empilha e desfaz = volta exatamente pro que estava
    if (projectUndoBaseline) {
      projectUndoStack.push(projectUndoBaseline);
      try { undoProjectChange(); } catch (e) { console.warn('[só leitura] desfazer', e); }
      projectRedoStack = [];
      refreshProjectRedoButton();
      refreshProjectUndoButton();
    }
    projectDirty = false;
    if (typeof refreshProjectSaveIndicator === 'function') refreshProjectSaveIndicator();
    const agora = Date.now();
    if (agora - projectReadOnlyAvisoEm > 2500) {
      projectReadOnlyAvisoEm = agora;
      const el = document.getElementById('po-proj-error');
      const msg = I18n.t('project.readonly_blocked');
      if (el) {
        el.textContent = msg;
        el.style.display = 'block';
        setTimeout(() => { if (el.textContent === msg) el.style.display = 'none'; }, 3500);
      }
    }
  };
  const origRestore = restoreFavoriteProject;
  restoreFavoriteProject = function () {
    if (projectReadOnly) { projectReadOnly = null; projectReadOnlyRefresh(); }
    return origRestore.apply(this, arguments);
  };
  if (typeof resetProject === 'function') {
    const origReset = resetProject;
    resetProject = function () {
      if (projectReadOnly) { projectReadOnly = null; projectReadOnlyRefresh(); }
      return origReset.apply(this, arguments);
    };
  }
  // Plano Técnico com o nome do projeto (sem vínculo, loadedProjectFavorite é
  // null e o PDF sairia "sem título")
  if (typeof generateProjectTechPlan === 'function') {
    const origPlan = generateProjectTechPlan;
    generateProjectTechPlan = function (opts) {
      if (projectReadOnly && !(opts && opts.projectName)) opts = Object.assign({}, opts || {}, { projectName: projectReadOnly.name });
      return origPlan.call(this, opts);
    };
  }
  document.addEventListener('po:lang-changed', projectReadOnlyRefresh);
})();


// AVISO AO SAIR (24/11, caso joackim): fechar a aba, recarregar (F5) ou sair
// do portal com alteração não salva perdia tudo sem perguntar. Agora o
// navegador mostra o aviso padrão dele ("sair do site? alterações podem não
// ser salvas"). Só quando há projeto na tela com alteração pendente.
window.addEventListener('beforeunload', (ev) => {
  try {
    if (projectSaveInFlight || (typeof projectDirty !== 'undefined' && projectDirty && Array.isArray(projectSlots) && projectSlots.length)) {
      ev.preventDefault();
      ev.returnValue = '';
      return '';
    }
  } catch (e) { /* nada */ }
});
