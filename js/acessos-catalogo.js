/* Mapa de acessos (04/12/2026, Matt: "coloca essa tela de acessos igualzinha
 * no ERP e um botão pra eu liberar ou travar"). Catálogo ÚNICO usado por:
 *   - erp/js/screens-acessos.js  (tela ERP › Administrativo › Acessos)
 *   - js/portal-69-acessos.js     (portal esconde/mostra conforme o papel)
 * Linha = [chave, seção, nome, detalhe, padrão {u,v,d,a}, modo, seletores, ids]
 *   padrão: 1 = tem, 0 = não tem, texto = parcial (mostrado como etiqueta)
 *   modo  : 'livre' = dá pra travar E liberar (a trava do código é só o botão)
 *           'trava' = só dá pra TIRAR de quem tem hoje (a regra mora no código/banco)
 *           'fixo'  = sem interruptor (essencial, ou regra de negócio/servidor)
 *   seletores: CSS que some quando travado (vale pra botão desenhado depois)
 *   ids: botões que o portal mostra à força quando um 'livre' é liberado
 * Papel: u = usuário comum (cliente), v = vendedor, d = dealer (lojista), a = admin (sempre fixo).
 * Chave nova = linha nova aqui; a tabela role_access (migration 386) guarda só o que mudou do padrão. */
(function () {
  var L = [
    ['proj', 'Projeto e desenho', 'editor da aba Projetos'],
    ['vista', 'Visualização e documentos', ''],
    ['ia', 'Inteligência artificial e importação', ''],
    ['preco', 'Preço e proposta', ''],
    ['central', 'Central de Pedidos', ''],
    ['empresa', 'My company e equipe', ''],
    ['suporte', 'Ajuda e fábrica', '']
  ];
  var R = [
    ['paredes', 'proj', 'Paredes, portas e janelas', 'editor de paredes, altura por parede, corte de parede', [1,1,1,1], 'fixo'],
    ['piso', 'proj', 'Piso, bancada e Geometria', 'piso, pedra da bancada, bloco de pedra, quadro/TV', [1,1,1,1], 'trava', '#po-proj-floor-btn,#po-proj-countertop-btn,#po-proj-geometry-btn,#po-proj-structures-btn'],
    ['texturas', 'proj', 'Minhas texturas', 'imagem própria pra piso, parede, bancada e geometria', [1,1,1,1], 'trava', '#po-proj-wall-tex-btn,#po-proj-tex-lib-btn,.ltx-slot,.po-geo-tex-topo'],
    ['catalogo', 'proj', 'Catálogo de módulos', '+ Cabinet, famílias, busca, "Qual a diferença?"', [1,1,1,1], 'fixo'],
    ['construtor', 'proj', 'Construtor', 'interior: portas, gavetas, prateleiras, cabide, trash, spice', [1,1,1,1], 'fixo'],
    ['cores', 'proj', 'Cores, modelo de porta, veio e puxadores', 'por módulo, por porta e "aplicar em todos"', [1,1,1,1], 'fixo'],
    ['mover', 'proj', 'Duplicar, esticar, agrupar, reposicionar', 'setas, duplo clique até o vizinho, grupo', [1,1,1,1], 'fixo'],
    ['tamp', 'proj', 'Tamponamento e fillers', 'End panels, painel ou filler 3"', [1,1,1,1], 'trava', '#po-proj-slot-tamp-btn'],
    ['favoritos', 'proj', 'Favoritos', 'salvar composição e reusar em outro projeto', [1,1,1,1], 'trava', '#po-proj-slot-fav-btn,[data-group-action="favorite"]'],
    ['regua', 'proj', 'Régua, cotas, colisão, ocultar, camadas', '', [1,1,1,1], 'fixo'],
    ['portas', 'proj', 'Abrir portas (O) e gavetas (D)', '', [1,1,1,1], 'fixo'],
    ['promobmodo', 'proj', 'Modo PROMOB nos atalhos', 'teclas e mouse do Promob, opcional', [1,1,1,1], 'trava', '.po-pm-box'],
    ['salvar', 'proj', 'Salvar projeto e pastas', '', [1,1,1,1], 'fixo'],
    ['clientefinal', 'proj', 'Dados do cliente final', 'nome, contato e endereço no projeto', [1,1,1,1], 'trava', '#po-proj-client-btn'],
    ['novomodulo', 'proj', 'Novo módulo próprio', '', [1,1,1,1], 'trava', '#po-proj-new-module-btn'],
    ['precode', 'proj', '"Preço de:" outra pessoa', 'fazer o projeto com a margem de um dealer', [0,0,0,1], 'fixo'],

    ['vista3d', 'vista', 'Vista 3D, frontal, topo, perspectiva', '', [1,1,1,1], 'fixo'],
    ['render', 'vista', 'Render realista', 'foto salva no projeto', [1,1,1,1], 'trava', '#po-proj-render-btn,#po-proj-photoreal-btn'],
    ['renderia', 'vista', 'Render com IA', 'com termo assinado', [1,1,1,1], 'trava', '#po-proj-render-ia-btn'],
    ['acervo', 'vista', 'Acervo de imagens do projeto', 'prints e renders, ★ capa', [1,1,1,1], 'trava', '#po-proj-acervo-btn'],
    ['plano', 'vista', 'Plano técnico em PDF', 'capa, blocos, cotas', [1,1,1,1], 'trava', '#po-proj-techplan-btn'],
    ['sketchup', 'vista', 'Exportar SketchUp e print da tela', '', [1,1,1,1], 'trava', '#po-proj-export-sketchup-btn,#po-proj-print-view-btn'],
    ['decorado', 'vista', 'Render decorado (IA)', 'foto realista decorada por IA', [0,1,1,1], 'livre', '#po-proj-decor-render-btn', ['po-proj-decor-render-btn']],

    ['iaprojeto', 'ia', 'Gerar projeto por IA', 'a partir de uma descrição', [1,1,1,1], 'trava', '#po-proj-ai-open-btn'],
    ['iafoto', 'ia', 'Ler foto do ambiente', '', [0,0,1,1], 'livre', '#po-proj-photo-open-btn', ['po-proj-photo-open-btn']],
    ['iapdf', 'ia', 'Ler PDF de projeto', '', [0,0,1,1], 'livre', '#po-proj-pdf-open-btn', ['po-proj-pdf-open-btn']],
    ['iaimport', 'ia', 'Importar do 2020 e do .promob', '', [0,0,1,1], 'livre', '#po-proj-import2020-open-btn,#po-proj-importpromob-open-btn', ['po-proj-import2020-open-btn', 'po-proj-importpromob-open-btn']],
    ['iaeditar', 'ia', 'IA paredes e IA editar', '', [0,0,1,1], 'livre', '#po-proj-ai-walls-btn,#po-proj-ai-edit-btn', ['po-proj-ai-walls-btn', 'po-proj-ai-edit-btn']],
    ['ensinar', 'ia', 'Ensinar a IA', 'aulas pra leitura de projetos', [0,0,0,1], 'fixo'],
    ['sahra', 'ia', 'SAHRA (designer de IA)', 'conversa, voz, crítica de projeto', [0,0,0,1], 'fixo'],

    ['clientquote', 'preco', '$ Client quote', 'preço de venda ao cliente final', [1,1,1,1], 'fixo'],
    ['orderquote', 'preco', '$ Order quote', 'o que a loja paga à fábrica, com senha', [0,0,1,1], 'trava', '[data-money-tab="pedido"]'],
    ['fabrica', 'preco', '$ Fábrica', 'custo de material e mão de obra', [0,0,0,1], 'fixo'],
    ['proposta', 'preco', 'Proposta em PDF', '', [1,1,1,1], 'trava', '#po-proj-proposal-btn'],
    ['propostalink', 'preco', 'Proposta com link de aprovação', 'cliente final aprova e assina no celular', [0,1,1,1], 'trava', '[data-cx="cprop"]'],
    ['margens', 'preco', 'Margens da loja', 'margem de revenda e extras', [0,0,1,1], 'fixo'],
    ['margemvend', 'preco', 'Margem por vendedor', '', [0,0,1,1], 'fixo'],
    ['desconto', 'preco', 'Desconto de fábrica', '', [0,0,'vê',1], 'fixo'],
    ['atualizapreco', 'preco', 'Atualizar preços da pasta', '', [0,0,1,1], 'trava', '[data-atp],[data-cx="fact"][data-v="prices"]'],
    ['orcpasta', 'preco', 'Orçamento da pasta (fábrica × loja)', '', [0,0,0,1], 'fixo'],

    ['projetos', 'central', 'Projetos e pastas da conta', '', [1,1,1,1], 'fixo'],
    ['equipe', 'central', 'Projetos da equipe', '', [0,'os dele',1,1], 'fixo'],
    ['perdido', 'central', 'Projeto perdido (motivo)', '', [1,1,1,1], 'trava', '[data-cx="lost"]'],
    ['sendfab', 'central', 'SEND TO FACTORY + termos', 'enviar e aprovar o pedido', [0,0,1,1], 'trava', '[data-cx="sendfab"]'],
    ['promobped', 'central', 'Importar pedido PROMOB', '', [0,0,'se liberado',1], 'trava', '#pb-imp'],
    ['geraninv', 'central', 'Gerar invoice da pasta', 'pasta = 1 invoice', [0,0,1,1], 'trava', '[data-cx="fqb"]'],
    ['valores', 'central', 'Valor base, tax e invoice total', '', [0,0,1,1], 'fixo'],
    ['pagar', 'central', 'Pagar: Zelle, wire ou QuickBooks', 'plano total ou 50/50, comprovante', [0,0,1,1], 'trava', '[data-cx="payopen"],[data-cx="paylink"]'],
    ['status', 'central', 'Status, Packing e dias em produção', '', [0,1,1,1], 'fixo'],
    ['recibo', 'central', 'Recibo de coleta em PDF', '', [0,0,1,1], 'trava', '[data-cx="rcpdf"]'],
    ['voltar', 'central', 'Voltar ao projeto / excluir pedido', 'antes do pagamento', [0,0,1,1], 'trava', '[data-cx="backproj"],[data-cx="delorder"]'],
    ['liberar', 'central', 'Liberar produção e coleta, marcar entregue', '', [0,0,0,1], 'fixo'],
    ['regpag', 'central', 'Registrar pagamento e depósitos', '', [0,0,0,1], 'fixo'],
    ['invman', 'central', 'Invoice manual e trocar invoice', '', [0,0,0,1], 'fixo'],
    ['trocaloja', 'central', 'Trocar a loja do pedido', '', [0,0,0,1], 'fixo'],

    ['conta', 'empresa', 'Minha conta', 'logo, dados da loja, senha', [1,1,1,1], 'fixo'],
    ['painelemp', 'empresa', 'Painel da empresa e Perdidos', '', [0,0,1,1], 'fixo'],
    ['people', 'empresa', 'People: árvore da equipe', 'só a própria loja pra baixo', [0,0,1,1], 'trava', '.me-tab[data-t="pessoas"]'],
    ['addpessoa', 'empresa', '+ Pessoa, bloquear, tipo e cadastro', 'na própria loja', [0,0,1,1], 'trava', '.pp-addbtn'],
    ['propostatermos', 'empresa', 'Proposta: validade e termos da loja', '', [0,0,1,1], 'fixo'],
    ['virardealer', 'empresa', 'Solicitar virar dealer', '', [1,0,0,0], 'fixo'],
    ['moverpessoas', 'empresa', 'Mover pessoas entre lojas, tornar dealer', '', [0,0,0,1], 'fixo'],
    ['taxqb', 'empresa', 'Tax exemption, cliente QuickBooks, liberar PROMOB', '', [0,0,0,1], 'fixo'],

    ['tutorial', 'suporte', 'Tutorial (?), vídeos e Auditor', '', [1,1,1,1], 'trava', '#po-proj-helper-btn,#po-bv-video-btn,#po-proj-audit-btn'],
    ['suporte', 'suporte', 'Reportar problema e acompanhar', '', [1,1,1,1], 'trava', '#po-sup-btn,#po-proj-hm-sup'],
    ['sininho', 'suporte', 'Sininho', '', ['respostas','respostas','respostas',1], 'fixo'],
    ['responder', 'suporte', 'Responder solicitações', '', [0,0,0,1], 'fixo'],
    ['erp', 'suporte', 'ERP e app do celular da fábrica', 'também a equipe da fábrica', [0,0,0,1], 'fixo']
  ];
  var PAPEIS = [['u', 'Usuário', 'Conta comum, sem loja'], ['v', 'Vendedor', 'Equipe de uma loja'], ['d', 'Dealer', 'Dono, gerente ou financeiro'], ['a', 'Admin', 'A fábrica']];
  var linhas = R.map(function (r) { return { k: r[0], sec: r[1], nome: r[2], det: r[3], pad: { u: r[4][0], v: r[4][1], d: r[4][2], a: r[4][3] }, modo: r[5], sel: r[6] || '', ids: r[7] || [] }; });
  // dá pra mexer nesse papel nesta linha?
  function mexivel(l, p) {
    if (p === 'a' || l.modo === 'fixo') return false;
    if (l.modo === 'livre') return true;
    return !!l.pad[p]; // 'trava': só tira de quem tem
  }
  // valor final: o que foi gravado (override) ou o padrão
  function vale(l, p, mapa) {
    var o = mapa && mapa[l.k + '|' + p];
    if (o === true || o === false) return mexivel(l, p) ? o : !!l.pad[p];
    return !!l.pad[p];
  }
  window.LEGNO_ACESSOS = { secoes: L.map(function (s) { return { k: s[0], nome: s[1], det: s[2] }; }), linhas: linhas, papeis: PAPEIS.map(function (p) { return { k: p[0], nome: p[1], det: p[2] }; }), mexivel: mexivel, vale: vale };
})();
