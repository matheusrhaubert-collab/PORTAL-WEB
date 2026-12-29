// portal-10-proposta.js — parte 10/10 de js/portal.js (ver
// portal-01-core-catalogo.js pro contexto da divisão). Gerador de
// "Proposta" (PDF) pro DEALER apresentar pro cliente FINAL dele.
//
// Pedido original do usuário (2026-08-24): "quero colcoar um gerador de
// proposta no portal depois de salvar e gerar render no pedido. a proposta
// deve ter a lista de modulos, render do projeto, vista paralelo de todas
// as paredes e topo com cotas (isso deve gerar sozinho) pode fazer
// separado, e deixar abaixo dos renders. preciso da logo do cliente em
// cima bonito com os dados da loja dele. o preco deve ser a margem dele em
// cima valor da fabrica (ja com margem e claro). o foco e o dealer poder
// aprosentar uma porposta bonita pro seu cliente."
//
// Decisões (AskUserQuestion, mesma sessão):
//  1) Render = foto realista (Photoreal) se já foi gerada nesse projeto
//     antes de enviar pro pedido, senão o snapshot 3D rápido — os dois são
//     CONGELADOS no momento do envio (sendProjectToOrder, portal-08, ver
//     migration 139: orders.project_photoreal_url/project_thumbnail_data_url),
//     NUNCA regenerados aqui.
//  2) Formato = PDF de verdade, via jsPDF (mesma biblioteca que
//     generateOrderPDF, portal-02-pedidos.js, já usa pro "Gerar PDF" da
//     lista de pedidos — esta é a versão bonita pro cliente FINAL, com
//     logo/render/desenhos, não o resumo interno de sempre).
//  3) Dados da loja = nome + telefone (user_profiles.store_name/store_phone,
//     migration 138), mesmo padrão self-service da logo/margem de revenda.
//
// RODADA 2 (mesmo dia, feedback do Matt vendo o 1º PDF gerado — prints do
// resultado + lista de pedidos): "pode colocar o botao la na tela do
// projeto mesmo la em cima inclusive. aqui colocar as pecas uma a uma com
// icone que vem do pedido mesmo. nao esta bonita a apresentacao ta bem
// seco, da uma trabalhada com alguma skill de grafique designer. nao tem
// logo (no meu caso adm e legno). vi paredes vazias, nao e necessario
// colocar se estao vazias. as cotas devem ficar por fora do movel
// alinhadas abaixo e dos lados. mostrando as cotas como linhas e mostrar o
// movel tambem desnehado. nao linhas. mostrar o nome da empresa, o nome
// dos daods do cliente... faz uma proposta bacana! made in amercia
// bandeira dos estados unidos." Nesta rodada:
//  - Botão "Proposta" foi pra 2 lugares agora: tela do Pedido (como antes,
//    #po-order-detail-proposal-btn) E na barra de ferramentas de cima da
//    aba Projetos (#po-proj-proposal-btn, generateProjectProposalPDF) — dá
//    pra gerar uma prévia direto do projeto ainda não enviado, sem precisar
//    congelar um pedido primeiro (buildProposalItemFromSlot monta os itens
//    a partir de projectSlots ao vivo, no mesmo formato que
//    sendProjectToOrder grava no banco).
//  - Ícone por peça na lista de módulos: já existia (thumbnail_data_url,
//    congelado por item desde a 1ª rodada) mas não estava sendo desenhado
//    no PDF — corrigido.
//  - Direção de arte (skill graphic-designer): paleta reaproveitada 1:1 do
//    --accent do próprio portal (css/style.css: #8a5a34/#6e4527, o marrom
//    "madeira" da marca) + tom neutro quente (#2b2621/#766f64/#e0ddd6) —
//    cabeçalhos de seção em versalete com fio, cards com selo numerado
//    (mesmo número da lista de módulos, cross-reference com os desenhos),
//    zebra sutil na lista, faixa de total em destaque.
//  - Sem logo própria cadastrada (perfil sem logo_url — comum pra
//    administrador testando, ou dealer que ainda não subiu a logo): cai
//    pro wordmark "LEGNO" em vez de ficar em branco.
//  - Paredes SEM nenhum módulo não entram mais nos desenhos (proposalWallList
//    agora filtra por proposalItemsOnWall(...).length > 0).
//  - Cotas viraram cotas de verdade (linha de cota + linhas de extensão +
//    marcas de topo, com o texto NA linha) em vez de texto solto dentro do
//    retângulo — largura por baixo (segmentada por módulo, mais uma cota
//    total da parede), altura/profundidade do lado de fora de cada peça. O
//    móvel continua desenhado como retângulo (não virou só linhas).
//  - Rodapé em toda página: nome da loja + "MADE IN USA" com uma bandeira
//    americana simplificada desenhada em vetor (sem imagem externa).
//
// GAP CONHECIDO E DELIBERADO (não mudou nesta rodada): as elevações e a
// planta baixa continuam desenhadas só com os primitivos vetoriais do
// próprio jsPDF a partir de order_items.project_placement — são
// ESQUEMÁTICAS (retângulo por módulo + cota), não desenham porta/gaveta
// peça a peça como o 3D real, e a "planta baixa" desenha cada parede como
// uma tira reta separada (não a trigonometria de canto real que
// getProjectWallGeometry usa pro 3D). Só funciona pra pedidos/projetos com
// project_placement preenchido; sem isso as duas seções mostram o aviso
// proposal.layout_missing e o resto (logo/render/lista/preço) segue normal.

const PROPOSAL_MARGIN_MM = 14;
const PROPOSAL_VALIDITY_DAYS = 25;
const PROPOSAL_WALL_ROLES_BY_SHAPE = { single: ['main'], double: ['main', 'right'], u: ['left', 'main', 'right'] };

// Paleta — mesma do css/style.css (--accent/--accent-dark/--text/--muted/
// --border), pra Proposta ficar visualmente igual ao resto do portal.
const PROPOSAL_COLOR_ACCENT = [138, 90, 52];
const PROPOSAL_COLOR_ACCENT_DARK = [110, 69, 39];
const PROPOSAL_COLOR_TEXT = [43, 38, 33];
const PROPOSAL_COLOR_MUTED = [118, 111, 100];
const PROPOSAL_COLOR_BORDER = [224, 221, 214];
const PROPOSAL_COLOR_BORDER_SOFT = [214, 208, 198];
const PROPOSAL_COLOR_ZEBRA = [250, 249, 247];
const PROPOSAL_COLOR_CARD_FILL = [246, 240, 232];

function proposalItemsOnWall(items, wallIndex) {
  return (items || []).filter((it) => it.project_placement && Number(it.project_placement.wall_index || 0) === wallIndex);
}

// Lista de paredes A DESENHAR — só as que têm pelo menos 1 módulo (pedido
// do usuário: "vi paredes vazias, nao e necessario colocar se estao
// vazias"). displayIndex é o número mostrado ("Parede 1", "Parede 2"...),
// sequencial só entre as paredes exibidas — não pula número quando uma
// parede do meio está vazia e é descartada.
//
// "PAREDE DESENHADA VENCE" (2026-09-04, mesma regra de
// getProjectWallCount/getProjectWallWidthMm em
// portal-06a-projetos-canvas-core.js chegando aqui) — bug relatado pelo
// usuário: "nao esta mostrando as cotas de todas as paredes", só "Wall 1"
// aparecia. Esta função só conhecia o sistema ANTIGO de forma fixa
// (wall_shape/wall_widths_mm, até 3 paredes), aposentado em 13/08/2026
// quando as paredes viraram planta desenhada (projectWallSegments) — mas
// nunca foi atualizada pra saber disso, nem quando migration 139 (24/08,
// 11 dias DEPOIS da planta desenhada já existir) congelou geometria no
// pedido. 3 fontes, em ordem de prioridade:
//   1) order.wall_segments — planta desenhada congelada (migration 153).
//      Só existe em pedidos enviados DEPOIS dela.
//   2) order.wall_shape/wall_widths_mm — forma fixa legada (1-3 paredes
//      retas). Cobre pedidos de antes da planta desenhada existir.
//   3) Nem uma nem outra bateu com o que os ITENS realmente usam: o MAIOR
//      wall_index citado em project_placement decide quantas paredes
//      existem (pedidos enviados ENTRE a planta desenhada nascer e a
//      migration 153 — como o pedido que motivou este ajuste — têm
//      wall_index certo no item, mas nenhuma das 2 fontes acima "sabe" que
//      aquela parede existe). Largura, nesse caso, não é a parede "de
//      verdade" (não temos a medida) — é o alcance real dos módulos nela
//      mais uma folga, só pra caber tudo no desenho.
function proposalWallList(order, items) {
  const segs = Array.isArray(order && order.wall_segments) ? order.wall_segments : null;
  const widths = Array.isArray(order && order.wall_widths_mm) && order.wall_widths_mm.length
    ? order.wall_widths_mm
    : null;
  const roles = (order && order.wall_shape && PROPOSAL_WALL_ROLES_BY_SHAPE[order.wall_shape]) || null;

  const maxItemWallIndex = (items || []).reduce((max, it) => {
    const wi = (it && it.project_placement) ? Number(it.project_placement.wall_index || 0) : -1;
    return Math.max(max, wi);
  }, -1);

  const wallCount = Math.max(segs ? segs.length : 0, roles ? roles.length : 0, maxItemWallIndex + 1);
  if (wallCount <= 0) return [];

  // Centro do ambiente (só usado pela fonte 1) — mesma conta de
  // projectWallsCentroM (portal-08-projetos-paredes.js), em mm em vez de
  // metros: decide de que lado de cada segmento fica "dentro".
  let centroX = 0, centroZ = 0;
  if (segs && segs.length) {
    let sx = 0, sz = 0, n = 0;
    segs.forEach((s) => { sx += Number(s.ax || 0) + Number(s.bx || 0); sz += Number(s.az || 0) + Number(s.bz || 0); n += 2; });
    if (n) { centroX = sx / n; centroZ = sz / n; }
  }
  const mainIdx = roles ? roles.indexOf('main') : -1;
  const mainWidthMm = (roles && widths) ? (Number(widths[mainIdx >= 0 ? mainIdx : 0]) || 3000) : 3000;

  // Cursor de encadeamento — só a fonte 3 (parede sem geometria nenhuma,
  // nem desenhada nem legada) usa: continua RETO a partir de onde a última
  // parede COM geometria de verdade terminou (o "menos errado" possível
  // sem nenhuma informação de ângulo). Sem nenhuma parede com geometria
  // antes dela, começa na origem olhando pro eixo +X.
  let cursorX = 0, cursorZ = 0, cursorDirX = 1, cursorDirZ = 0;

  const all = [];
  for (let i = 0; i < wallCount; i++) {
    let widthMm = 0;
    let originXMm, originZMm, alongDirX, alongDirZ, intoDirX, intoDirZ;
    let thicknessMm = 150;
    const seg = segs && segs[i];
    const role = roles && roles[i];

    if (seg) {
      // FONTE 1 — planta desenhada de verdade (migration 153). Mesma
      // fórmula de projectWallSegmentGeometry: "dentro" é o lado da normal
      // que aponta pro centro do ambiente; inverterLado (botão ⇋ do
      // editor) vira por cima disso.
      const dx = Number(seg.bx || 0) - Number(seg.ax || 0);
      const dz = Number(seg.bz || 0) - Number(seg.az || 0);
      widthMm = Math.hypot(dx, dz) || 1;
      alongDirX = dx / widthMm; alongDirZ = dz / widthMm;
      let ix = -alongDirZ, iz = alongDirX;
      const mx = (Number(seg.ax || 0) + Number(seg.bx || 0)) / 2, mz = (Number(seg.az || 0) + Number(seg.bz || 0)) / 2;
      if ((centroX - mx) * ix + (centroZ - mz) * iz < -1e-6) { ix = -ix; iz = -iz; }
      if (seg.inverterLado) { ix = -ix; iz = -iz; }
      intoDirX = ix; intoDirZ = iz;
      originXMm = Number(seg.ax || 0); originZMm = Number(seg.az || 0);
      thicknessMm = Number(seg.thicknessMm) || 150;
      cursorX = Number(seg.bx || 0); cursorZ = Number(seg.bz || 0); cursorDirX = alongDirX; cursorDirZ = alongDirZ;
    } else if (role) {
      // FONTE 2 — forma fixa legada (single/double/U, sempre 90°). Mesma
      // fórmula do ramo sem segmentos de getProjectWallGeometry.
      widthMm = (widths && widths[i]) ? Number(widths[i]) : 3000;
      if (role === 'left') { originXMm = -mainWidthMm / 2; originZMm = 0; alongDirX = 0; alongDirZ = 1; intoDirX = 1; intoDirZ = 0; }
      else if (role === 'right') { originXMm = mainWidthMm / 2; originZMm = 0; alongDirX = 0; alongDirZ = 1; intoDirX = -1; intoDirZ = 0; }
      else { originXMm = -mainWidthMm / 2; originZMm = 0; alongDirX = 1; alongDirZ = 0; intoDirX = 0; intoDirZ = 1; }
      cursorX = originXMm + alongDirX * widthMm; cursorZ = originZMm + alongDirZ * widthMm;
      cursorDirX = alongDirX; cursorDirZ = alongDirZ;
    } else {
      // FONTE 3 — nem planta desenhada nem forma legada pra esta posição
      // (pedido enviado ENTRE a planta desenhada nascer e a migration 153
      // existir — o caso que motivou este ajuste). Largura vem do alcance
      // real dos módulos, com uma folga de 150mm.
      const reach = proposalItemsOnWall(items, i).reduce((max, it) => {
        const p = it.project_placement;
        return Math.max(max, Number(p.x_mm || 0) + Number(it.width_mm || 0));
      }, 0);
      widthMm = reach > 0 ? reach + 150 : 3000;
      originXMm = cursorX; originZMm = cursorZ;
      alongDirX = cursorDirX; alongDirZ = cursorDirZ;
      intoDirX = -alongDirZ; intoDirZ = alongDirX;
      cursorX = originXMm + alongDirX * widthMm; cursorZ = originZMm + alongDirZ * widthMm;
    }

    all.push({ wallIndex: i, widthMm, originXMm, originZMm, alongDirX, alongDirZ, intoDirX, intoDirZ, thicknessMm });
  }
  const withItems = all.filter((w) => proposalItemsOnWall(items, w.wallIndex).length > 0);
  withItems.forEach((w, i) => { w.displayIndex = i + 1; });
  return withItems;
}

function proposalHasLayoutData(order, items) {
  if (!order) return false;
  if (!(items || []).some((it) => it && it.project_placement && typeof it.project_placement === 'object')) return false;
  return proposalWallList(order, items).length > 0;
}

// ---------- Imagem (logo/render/ícone por peça) ----------

// jsPDF 2.5.1 (addImage) precisa de um data: URI — não baixa URL remota
// sozinho. thumbnail_data_url já É um data: URI (base64 inline, migration
// 069); logo_url/ai_preview_url são URLs públicas do Storage e precisam ser
// baixadas primeiro. Falha (rede, imagem removida do Storage, CORS) não
// derruba o PDF inteiro — a seção correspondente só fica sem imagem.
async function proposalUrlToDataUrl(url) {
  if (!url) return null;
  if (url.indexOf('data:') === 0) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch (e) { return null; }
}

// Decide formato (PNG/JPEG) e a razão largura/altura real da imagem (pra
// não distorcer ao encaixar num retângulo do PDF) carregando num <img>
// temporário fora do DOM.
function proposalImageMeta(dataUrl) {
  return new Promise((resolve) => {
    if (!dataUrl) { resolve(null); return; }
    const img = new Image();
    img.onload = () => resolve({ dataUrl, w: img.naturalWidth || 1, h: img.naturalHeight || 1, format: dataUrl.indexOf('image/png') !== -1 ? 'PNG' : 'JPEG' });
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

// Encaixa a imagem dentro de maxW x maxH (mm) preservando proporção,
// centralizada horizontalmente a partir de x. Retorna as coordenadas/
// tamanho REAIS usados (pra quem quiser desenhar uma moldura exata em
// volta, por exemplo), não só a altura como antes.
function proposalFitImage(doc, meta, x, y, maxW, maxH) {
  const ratio = Math.min(maxW / meta.w, maxH / meta.h);
  const w = meta.w * ratio;
  const h = meta.h * ratio;
  const drawX = x + (maxW - w) / 2;
  doc.addImage(meta.dataUrl, meta.format, drawX, y, w, h);
  return { x: drawX, y, w, h };
}

// Variante centralizada nos 2 eixos, pro ícone quadrado de cada peça na
// lista de módulos (thumbnail_data_url costuma vir recortado/retangular,
// não exatamente quadrado — ver trimTransparentPng).
function proposalFitImageCentered(doc, meta, x, y, boxW, boxH) {
  const ratio = Math.min(boxW / meta.w, boxH / meta.h);
  const w = meta.w * ratio;
  const h = meta.h * ratio;
  doc.addImage(meta.dataUrl, meta.format, x + (boxW - w) / 2, y + (boxH - h) / 2, w, h);
}

// ---------- Elementos de direção de arte (skill graphic-designer) ----------

// Cabeçalho de seção em versalete + fio (em vez de um <h3> solto) — mesmo
// recurso em toda a Proposta (render, elevações, planta, módulos) pra dar
// consistência/repetição, um dos princípios centrais do design editorial.
function proposalSectionHeader(doc, text, x, y, width) {
  const label = String(text).toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor.apply(doc, PROPOSAL_COLOR_ACCENT_DARK);
  doc.text(label, x, y);
  const textW = doc.getTextWidth(label);
  doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER);
  doc.setLineWidth(0.3);
  if (x + textW + 3 < x + width) doc.line(x + textW + 3, y - 1.2, x + width, y - 1.2);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(0);
}

// "LEGNO" desenhado como wordmark — fallback quando o perfil não tem
// logo_url própria (pedido do usuário: "nao tem logo (no meu caso adm e
// legno)" — testando como administrador, sem logo de dealer cadastrada).
function proposalLegnoWordmark(doc, x, y) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor.apply(doc, PROPOSAL_COLOR_ACCENT);
  doc.text('LEGNO', x, y, { charSpace: 1.4 });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(0);
}

// Bandeira dos EUA simplificada (7 faixas em vez de 13, cantão com 6
// estrelas em vez de 50) — desenhada em vetor puro (rect/circle do próprio
// jsPDF), sem depender de imagem externa. Uso: rodapé "MADE IN USA".
function proposalUsFlag(doc, x, y, w, h) {
  const stripes = 7;
  const stripeH = h / stripes;
  for (let i = 0; i < stripes; i++) {
    if (i % 2 === 0) doc.setFillColor(178, 34, 52); else doc.setFillColor(255, 255, 255);
    doc.rect(x, y + i * stripeH, w, stripeH, 'F');
  }
  const cantonW = w * 0.42;
  const cantonH = stripeH * 4;
  doc.setFillColor(60, 59, 110);
  doc.rect(x, y, cantonW, cantonH, 'F');
  doc.setFillColor(255, 255, 255);
  const cols = 3, rows = 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      doc.circle(x + (cantonW / (cols + 1)) * (c + 1), y + (cantonH / (rows + 1)) * (r + 1), 0.22, 'F');
    }
  }
  doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER_SOFT);
  doc.setLineWidth(0.1);
  doc.rect(x, y, w, h, 'S');
}

// Rodapé — chamado em TODAS as páginas depois do documento inteiro montado
// (loop sobre doc.internal.getNumberOfPages()), não seção por seção.
function proposalFooter(doc, pageWidth, pageHeight, pageNum, totalPages, storeName) {
  const fy = pageHeight - 8;
  doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER);
  doc.setLineWidth(0.2);
  doc.line(PROPOSAL_MARGIN_MM, fy - 4, pageWidth - PROPOSAL_MARGIN_MM, fy - 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
  doc.text(storeName || 'Legno', PROPOSAL_MARGIN_MM, fy);
  doc.text(String(pageNum) + ' / ' + String(totalPages), pageWidth / 2, fy, { align: 'center' });

  // "Made in USA" + bandeira — pedido do usuário 2026-08-24: "made in
  // amercia bandeira dos estados unidos".
  const flagW = 6.5, flagH = 4.3;
  const tag = I18n.t('proposal.made_in_usa');
  const tagW = doc.getTextWidth(tag);
  const flagX = pageWidth - PROPOSAL_MARGIN_MM - flagW;
  doc.text(tag, flagX - 2 - tagW, fy);
  proposalUsFlag(doc, flagX, fy - flagH + 1.1, flagW, flagH);
  doc.setTextColor(0);
}

// ---------- Cotas técnicas (linha de cota + extensão + marcas) ----------
// Convenção de desenho técnico: linha de extensão fina saindo da peça,
// linha de cota com marcas nas pontas e o texto da medida NA linha (com um
// vão no meio pro texto não ficar em cima do traço). Pedido do usuário:
// "as cotas devem ficar por fora do movel alinhadas abaixo e dos lados.
// mostrando as cotas como linhas e mostrar o movel tambem desnehado. nao
// linhas" — ou seja: linhas de cota de verdade, FORA da peça, e a peça
// continua desenhada como retângulo (não vira só linha).

function proposalExtLineV(doc, x, yFrom, yTo) {
  doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER_SOFT);
  doc.setLineWidth(0.1);
  doc.line(x, yFrom, x, yTo);
}
function proposalExtLineH(doc, y, xFrom, xTo) {
  doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER_SOFT);
  doc.setLineWidth(0.1);
  doc.line(xFrom, y, xTo, y);
}

// Cota horizontal entre xA e xB, na altura y — usada pra largura (embaixo
// da peça/parede).
function proposalDimSegmentH(doc, xA, xB, y, label) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  const textW = doc.getTextWidth(label);
  const mid = (xA + xB) / 2;
  const gap = textW / 2 + 1.2;
  doc.setDrawColor.apply(doc, PROPOSAL_COLOR_MUTED);
  doc.setLineWidth(0.15);
  if (xB - xA > gap * 2 + 3) {
    doc.line(xA, y, mid - gap, y);
    doc.line(mid + gap, y, xB, y);
  } else if (xB > xA) {
    doc.line(xA, y, xB, y);
  }
  const tick = 0.9;
  doc.line(xA, y - tick, xA, y + tick);
  doc.line(xB, y - tick, xB, y + tick);
  doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
  doc.text(label, mid, y, { align: 'center', baseline: 'middle' });
  doc.setTextColor(0);
}

// Cota vertical entre yA (topo) e yB (base), na posição x — usada pra
// altura/profundidade (do lado da peça). Texto rotacionado 90° pra correr
// junto com a linha.
function proposalDimSegmentV(doc, x, yA, yB, label) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  const textW = doc.getTextWidth(label);
  const mid = (yA + yB) / 2;
  const gap = textW / 2 + 1.2;
  doc.setDrawColor.apply(doc, PROPOSAL_COLOR_MUTED);
  doc.setLineWidth(0.15);
  if (yB - yA > gap * 2 + 3) {
    doc.line(x, yA, x, mid - gap);
    doc.line(x, mid + gap, x, yB);
  } else if (yB > yA) {
    doc.line(x, yA, x, yB);
  }
  const tick = 0.9;
  doc.line(x - tick, yA, x + tick, yA);
  doc.line(x - tick, yB, x + tick, yB);
  doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
  doc.text(label, x, mid, { align: 'center', baseline: 'middle', angle: 90 });
  doc.setTextColor(0);
}

// Espaçamento vertical entre linhas de cota empilhadas (ver
// proposalDimAssignRows logo abaixo).
const PROPOSAL_DIM_ROW_STEP = 4.2;

// Separa uma "cota corrida" (vários segmentos lado a lado, ex.: largura de
// cada módulo embaixo da parede) em quantas LINHAS forem necessárias pra
// nenhum texto encostar no vizinho — em vez de só centralizar cada rótulo
// no meio do próprio segmento e torcer pra não bater (o que quebrava toda
// vez que um módulo era mais estreito que o próprio texto da medida, tipo
// "13 7/16\"" numa peça de filete). Mesma ideia de desenho técnico de
// verdade: quando não cabe, a cota sobe uma linha, não espreme o texto.
// Só calcula os segmentos e decide as linhas; quem desenha é
// proposalDimDrawRows, chamada depois de já saber quantas linhas vão
// existir (pra poder desenhar as linhas de extensão até o fundo certo).
function proposalDimAssignRows(doc, boundaries, originX, scale, pdfUnit) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  const rows = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const xA = originX + boundaries[i] * scale;
    const xB = originX + boundaries[i + 1] * scale;
    const label = formatDimension(boundaries[i + 1] - boundaries[i], pdfUnit);
    const textW = doc.getTextWidth(label);
    const mid = (xA + xB) / 2;
    const seg = { xA, xB, label, labelL: mid - textW / 2 - 0.8, labelR: mid + textW / 2 + 0.8 };
    const row = rows.find((r) => seg.labelL >= r[r.length - 1].labelR);
    if (row) row.push(seg);
    else rows.push([seg]);
  }
  return rows;
}

// Desenha as linhas já decididas por proposalDimAssignRows, uma abaixo da
// outra a cada PROPOSAL_DIM_ROW_STEP.
function proposalDimDrawRows(doc, rows, y) {
  rows.forEach((row, i) => {
    const rowY = y + i * PROPOSAL_DIM_ROW_STEP;
    row.forEach((seg) => proposalDimSegmentH(doc, seg.xA, seg.xB, rowY, seg.label));
  });
}

// Mesma ideia de proposalDimAssignRows, só que no outro eixo: a cota de
// altura/profundidade de um módulo MUITO estreito (um filete de 3/4", por
// exemplo) nasce a poucos milímetros da cota do vizinho — mesmo a cota
// rodada 90° "engordando" só pela espessura da própria fonte, isso já
// bastava pra uma escrever em cima da outra (visto no PDF de teste: duas
// "34 1/32\"" empilhadas e ilegíveis). Ordena os módulos da esquerda pra
// direita e empurra pra fora quem estiver mais perto do que
// PROPOSAL_DIM_COL_GAP do vizinho anterior — a peça em si não se move, só a
// cota (e a linha de chamada até ela) esticam mais longe quando precisa.
const PROPOSAL_DIM_COL_GAP = 4.5;

function proposalDimAssignColumns(entries, maxX) {
  const sorted = entries.slice().sort((a, b) => a.naturalAnchorX - b.naturalAnchorX);
  let lastAnchorX = -Infinity;
  sorted.forEach((e) => {
    let anchor = Math.max(e.naturalAnchorX, lastAnchorX + PROPOSAL_DIM_COL_GAP);
    // TRAVA DE SEGURANÇA (2026-09-04, "coisa passando pra fora da
    // pagina"): módulos estreitos demais acumulam empurrão sem teto — sem
    // isto a cota do último módulo de uma parede cheia podia nascer bem
    // depois da margem direita da folha, fora da área imprimível.
    if (maxX != null) anchor = Math.min(anchor, maxX);
    e.dimAnchorX = anchor;
    lastAnchorX = anchor;
  });
}

// Selo numerado no canto da peça desenhada — mesmo número da lista de
// módulos (it._num), pra dar pra cruzar "isso aqui no desenho é qual item
// da lista" (pedido do usuário: peças "uma a uma" identificáveis).
function proposalNumberBadge(doc, cx, cy, r, num) {
  doc.setFillColor.apply(doc, PROPOSAL_COLOR_ACCENT_DARK);
  doc.circle(cx, cy, r, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(r * 2.6);
  doc.setTextColor(255, 255, 255);
  doc.text(String(num), cx, cy, { align: 'center', baseline: 'middle' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(0);
}

// ---------- Documento ----------

// PROPOSTA DE VÁRIOS PROJETOS (01/10, Matt: "quero um botão para uma
// proposta com todos os projetos do cliente") — `multi` = lista
// [{ order, items }], um por ambiente. `order` (1º argumento) vira só a
// CAPA (título/cliente/data/nome do arquivo). Cada ambiente ganha a sua
// seção completa (vista, referências, elevações, planta, módulos +
// subtotal) e a faixa de total no fim soma todos. Sem `multi`, é a
// Proposta de sempre (1 projeto).
// VOLUME E PESO na Proposta (02/10, Matt: "nesse proposal eu preciso peso e
// volume"). Item montado do projeto ao vivo (buildProposalItemFromSlot) já
// traz volume_m3/weight_kg calculados com a densidade da COR de cada peça
// (itemVolumeAndWeightKg); item de pedido salvo cai no breakdown com a
// densidade global (mesma regra do card do pedido). Decoração = 0.
function proposalItemVW(it) {
  if (it && it.volume_m3 != null) return { m3: Number(it.volume_m3) || 0, kg: Number(it.weight_kg) || 0 };
  if (!it || typeof itemVolumeM3 !== 'function') return { m3: 0, kg: 0 };
  const m3 = itemVolumeM3(it.breakdown || [], it.quantity || 1);
  return { m3, kg: m3 * (typeof materialDensityKgPerM3 === 'number' ? materialDensityKgPerM3 : 0) };
}
function proposalSumVW(items) {
  return (items || []).reduce((acc, it) => { const v = proposalItemVW(it); acc.m3 += v.m3; acc.kg += v.kg; return acc; }, { m3: 0, kg: 0 });
}
function proposalVWText(vw) {
  return formatVolumeM3(vw.m3) + ' · ' + formatWeightKg(vw.kg);
}

async function generateOrderProposalPDF(order, items, multi, opts) {
  // opts.retornaBlob (28/11, proposta enviada ao cliente — portal-55): não baixa, devolve o PDF.
  opts = opts || {};
  let blobSaida = null;
  const projects = Array.isArray(multi) && multi.length ? multi : [{ order, items }];
  // VALOR MANUAL (28/11, migration 356): projects[i].manual = valor de venda que o
  // dealer digitou pro projeto. Reparte nos módulos na mesma proporção (Matt
  // escolheu "reparte nos módulos") e substitui o sugerido nos totais.
  const ratio = (v) => getDisplayPriceRatioOnly(v);
  let ajusteManual = 0;
  projects.forEach((p) => {
    const its = p.items || [];
    const fab = its.reduce((a, it) => a + Number(it.total_price || 0), 0);
    const sug = ratio(fab);
    const man = Number(p.manual);
    p._clienteTotal = man > 0 ? Math.round(man * 100) / 100 : sug;
    const k = man > 0 && sug > 0 ? man / sug : null;
    let soma = 0;
    its.forEach((it, i) => {
      if (k == null) { it._cliente = ratio(Number(it.total_price || 0)); return; }
      it._cliente = i === its.length - 1 ? Math.round((p._clienteTotal - soma) * 100) / 100 : Math.round(ratio(Number(it.total_price || 0)) * k * 100) / 100;
      soma += it._cliente;
    });
    if (man > 0) ajusteManual += p._clienteTotal - sug;
  });
  const isMulti = Array.isArray(multi) && multi.length > 0;
  const statusEl = document.getElementById('po-order-detail-proposal-status');
  const btn = document.getElementById('po-order-detail-proposal-btn');
  if (!order || typeof window.jspdf === 'undefined') {
    alert(I18n.t('pdf.not_available'));
    return;
  }
  if (btn) btn.disabled = true;
  if (statusEl) { statusEl.style.display = 'block'; statusEl.textContent = I18n.t('proposal.generating'); }
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const contentWidth = pageWidth - PROPOSAL_MARGIN_MM * 2;
    const pdfUnit = (document.getElementById('po-unit-select') || {}).value || 'mm';
    // Migration 151 (2026-09-03): marginPct não é mais lido direto aqui —
    // getDisplayPriceRatioOnly()/getDisplayPrice() (portal-05-cutlist.js)
    // já encapsulam desconto de fábrica + margem + extras do dealer. Ver
    // os 2 usos abaixo: preço POR ITEM usa a versão só-proporcional (um
    // extra fixo não pode entrar 1x por item — viraria "frete × nº de
    // itens"); o TOTAL FINAL usa a versão completa, com extras fixos
    // somados 1x só no agregado.
    let y = PROPOSAL_MARGIN_MM;


    function ensureSpace(next) {
      if (y + next > pageHeight - PROPOSAL_MARGIN_MM) { doc.addPage('a4', 'portrait'); y = PROPOSAL_MARGIN_MM; }
    }
    // Folha de ESPECIFICAÇÃO TÉCNICA do projeto (28/11) — ver proposalSpecDoProjeto
    function desenhaSpec(spec, nomeProj) {
      const lg = (typeof I18n !== 'undefined' && I18n.getLanguage) ? I18n.getLanguage() : 'en';
      const S = PROPOSAL_SPEC_TXT[lg] || PROPOSAL_SPEC_TXT.en;
      if (spec.qr3d) proposalSpecTopoComQr(S, nomeProj, spec.qr3d);
      else newPage(S.titulo + (nomeProj ? ' — ' + nomeProj : ''));
      const sub = (tit) => { ensureSpace(14); y += 2; doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor.apply(doc, PROPOSAL_COLOR_ACCENT_DARK); doc.text(tit.toUpperCase(), PROPOSAL_MARGIN_MM, y); doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER); doc.setLineWidth(0.2); doc.line(PROPOSAL_MARGIN_MM, y + 1.8, PROPOSAL_MARGIN_MM + contentWidth, y + 1.8); y += 7; doc.setFont('helvetica', 'normal'); doc.setTextColor(0); };
      const linha = (rot, val) => {
        const larg = contentWidth - 50;
        doc.setFontSize(9); doc.setFont('helvetica', 'bold');   // a quebra usa a fonte em que o texto vai sair
        const partes = doc.splitTextToSize(String(val || '—'), larg);
        doc.setFont('helvetica', 'normal');
        ensureSpace(5 * partes.length + 2);
        doc.setFontSize(9); doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED); doc.text(String(rot), PROPOSAL_MARGIN_MM, y);
        doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT); doc.setFont('helvetica', 'bold'); doc.text(partes, PROPOSAL_MARGIN_MM + 48, y); doc.setFont('helvetica', 'normal');
        y += 5 * partes.length + 1.5;
      };
      const hexRgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
      // 1) CORES EM EVIDÊNCIA — cartões com a amostra grande
      sub(S.cores);
      const cols = 3, gap = 4, cw = (contentWidth - gap * (cols - 1)) / cols, ch = 24;
      (spec.cores.length ? spec.cores : []).forEach((c, i) => {
        if (i % cols === 0) { ensureSpace(ch + 4); if (i) y += ch + gap; }
        const x = PROPOSAL_MARGIN_MM + (i % cols) * (cw + gap);
        doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER); doc.setLineWidth(0.25); doc.setFillColor(255, 255, 255);
        doc.roundedRect(x, y, cw, ch, 1.5, 1.5, 'FD');
        const rgb = hexRgb(c.hex) || [220, 214, 204];
        doc.setFillColor(rgb[0], rgb[1], rgb[2]); doc.roundedRect(x + 2.5, y + 2.5, 19, ch - 5, 1, 1, 'F');
        if (c.texData) { try { doc.addImage(c.texData, 'JPEG', x + 2.5, y + 2.5, 19, ch - 5); } catch (e) { /* fica a cor */ } }
        doc.setFontSize(7.5); doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED); doc.text(String(c.papel).toUpperCase(), x + 24.5, y + 7);
        doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
        doc.text(doc.splitTextToSize(c.nome + (c.vidro ? ' (' + S.vidro + ')' : c.metal ? ' (' + S.metal + ')' : ''), cw - 27).slice(0, 2), x + 24.5, y + 12.5);
        doc.setFont('helvetica', 'normal');
      });
      if (spec.cores.length) y += ch + 6;
      // 2) MATERIAL E CONSTRUÇÃO
      sub(S.material);
      linha(S.chapa, S.chapa_v);
      linha(S.fita, S.fita_v);
      linha(S.caixa, S.caixa_v);
      // PORTA DE VIDRO (28/11, Matt: "perfil alumínio black ou champagne anodizado,
      // com vidro 1/8 incolor, bronze ou fumê"): sai das cores de vidro/metal do projeto
      const vidros = spec.cores.filter((c) => c.vidro), perfis = spec.cores.filter((c) => c.metal);
      if (vidros.length || perfis.length) {
        const tipoPerfil = (n) => /champ/i.test(n) ? S.p_champ : S.p_black;
        const tipoVidro = (n) => /bronz/i.test(n) ? S.v_brz : /fum|smok/i.test(n) ? S.v_fum : S.v_inc;
        const ps = [...new Set((perfis.length ? perfis : [{ nome: 'black' }]).map((c) => tipoPerfil(c.nome)))].join(' / ');
        const vs = [...new Set((vidros.length ? vidros : [{ nome: '' }]).map((c) => tipoVidro(c.nome)))].join(' / ');
        linha(S.pv, S.pv_v.replace('{perfil}', ps).replace('{vidro}', vs));
      }
      const fer = Object.keys(spec.ferragem);
      linha(S.fix, S.fix_v + (fer.length ? ' — ' + fer.map((k) => k + ' (' + Math.round(spec.ferragem[k].qty) + ' ' + (spec.ferragem[k].unit === 'm' ? S.m : S.un) + ')').join('; ') : ''));
      // 3) FERRAGENS
      sub(S.ferr);
      const cor = Object.keys(spec.corredicas), dob = Object.keys(spec.dobradicas), gav = Object.keys(spec.gavetas);
      // CORREDIÇA (28/11, Matt: "independente se for dovetail ou standard, esse modelo de gaveta é HÄFELE…
      // e capacidade"): a corrediça é sempre a Häfele Matrix UM A35 (Itens Comprados, migration 128).
      // Nome do cadastro vira o nome técnico + medida do trilho; o modelo genérico ("HAFELE undermount…")
      // e a gaveta dovetail sem corrediça no orçamento entram como a mesma Matrix UM A35.
      const corPorTam = {};
      cor.forEach((k) => {
        const mm = String(k).match(/\b(12|15|18|21|24)\b/);
        const tam = mm ? mm[1] : '';
        corPorTam[tam] = (corPorTam[tam] || 0) + Math.round(spec.corredicas[k].qty / 2);
      });
      let paresTot = Object.keys(corPorTam).reduce((a, k) => a + corPorTam[k], 0);
      const gavTot = gav.reduce((a, k) => a + Math.round(spec.gavetas[k].qty), 0);
      if (!paresTot && gavTot) { corPorTam[''] = gavTot; paresTot = gavTot; }
      const IN_MM = { 12: 305, 15: 381, 18: 457, 21: 533, 24: 610 };
      const corLinhas = Object.keys(corPorTam).sort().map((tam) => 'Häfele Matrix UM A35' + (tam ? ' ' + tam + '" (' + IN_MM[tam] + ' mm)' : '') + ' — ' + corPorTam[tam] + ' ' + S.pares);
      linha(S.corr, corLinhas.length ? corLinhas.join('\n') + '\n' + S.corr_v : '—');
      linha(S.dob, dob.length ? dob.map((k) => k + ' — ' + Math.round(spec.dobradicas[k].qty) + ' ' + S.un).join('\n') : '—');
      // CAIXOTE DA GAVETA (12/12, Matt: "não aparece a gaveta na proposta"): ícone + "Standard — <cor>" + qtd
      const caix = spec.caixotes || [];
      if (caix.length) {
        caix.forEach((g, i) => {
          ensureSpace(15);
          doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
          if (i === 0) doc.text(String(S.gav), PROPOSAL_MARGIN_MM, y);
          if (g.icone) { try { doc.addImage(g.icone, /^data:image\/png/i.test(g.icone) ? 'PNG' : 'JPEG', PROPOSAL_MARGIN_MM + 48, y - 4, 17, 12.75); } catch (e) { /* sem ícone */ } }
          doc.setFont('helvetica', 'bold'); doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
          doc.text(doc.splitTextToSize(g.modelo + (g.cor ? ' — ' + g.cor.nome : ''), contentWidth - 70 - 20).slice(0, 2), PROPOSAL_MARGIN_MM + 68, y + 1);
          doc.setFont('helvetica', 'normal'); doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
          doc.text(Math.round(g.qty) + ' ' + S.un, PROPOSAL_MARGIN_MM + contentWidth, y + 1, { align: 'right' });
          doc.setTextColor(0);
          y += 14.5;
        });
      } else if (gav.length) linha(S.gav, gav.map((k) => k + ' — ' + Math.round(spec.gavetas[k].qty) + ' ' + S.un).join('\n'));
      // 4) PUXADORES E ACESSÓRIOS — cada item com a descrição e a quantidade
      // 28/11 (Matt: "deve estar separado nos acessórios"): Puxadores e
      // Acessórios em seções separadas — puxador = item que bate com um
      // modelo do seletor de puxador (spec.fotos); o resto é acessório.
      const comp = Object.keys(spec.comprados).sort();
      const ehPux = (k) => !!(spec.fotos && Object.prototype.hasOwnProperty.call(spec.fotos, k));
      const puxs = comp.filter(ehPux), accs = comp.filter((k) => !ehPux(k));
      const qtdTxt = (e) => e.unit === 'm' ? (Math.round(e.qty * 100) / 100) + ' ' + S.m : Math.round(e.qty) + ' ' + S.un;
      sub(S.pux || S.acess);
      if (!puxs.length) linha('', S.nenhum);
      const comFoto = puxs.filter((k) => spec.fotosData && spec.fotosData[k]);
      const semFoto = puxs.filter((k) => !(spec.fotosData && spec.fotosData[k]));
      if (comFoto.length) {
        const fc = 3, fg = 4, fw = (contentWidth - fg * (fc - 1)) / fc, fh = 32;
        comFoto.forEach((k, i) => {
          if (i % fc === 0) { ensureSpace(fh + 4); if (i) y += fh + fg; }
          const x = PROPOSAL_MARGIN_MM + (i % fc) * (fw + fg);
          doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER); doc.setLineWidth(0.25); doc.setFillColor(255, 255, 255);
          doc.roundedRect(x, y, fw, fh, 1.5, 1.5, 'FD');
          try { const d = spec.fotosData[k]; doc.addImage(d, /^data:image\/png/i.test(d) ? 'PNG' : 'JPEG', x + 2.5, y + 2.5, fh - 5, fh - 5); } catch (e) { /* imagem ruim: fica o cartão */ }
          doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
          doc.text(doc.splitTextToSize(k, fw - fh - 1).slice(0, 3), x + fh, y + 8);
          doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
          doc.text(qtdTxt(spec.comprados[k]), x + fh, y + fh - 4);
        });
        y += fh + 6; doc.setTextColor(0);
      }
      semFoto.forEach((k) => { linha(qtdTxt(spec.comprados[k]), k); });
      y += 2;
      sub(S.acc || S.acess);
      if (!accs.length) linha('', S.nenhum);
      accs.forEach((k) => { linha(qtdTxt(spec.comprados[k]), k); });
      y += 4;
    }
    // Topo da Especificação técnica com o QR do 3D no canto direito (29/12)
    function proposalSpecTopoComQr(S, nomeProj, qr) {
      const lado = 22, topo = PROPOSAL_MARGIN_MM - 4, qx = pageWidth - PROPOSAL_MARGIN_MM - lado;
      const largTit = contentWidth - lado - 5;
      doc.addPage('a4', 'portrait');
      // nome de projeto comprido não pode passar por cima do QR
      let tit = S.titulo + (nomeProj ? ' — ' + nomeProj : '');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5);
      if (doc.getTextWidth(tit.toUpperCase()) > largTit) {
        while (tit.length > 10 && doc.getTextWidth(tit.toUpperCase() + '...') > largTit) tit = tit.slice(0, -1);
        tit = tit.trim() + '...';
      }
      proposalSectionHeader(doc, tit, PROPOSAL_MARGIN_MM, PROPOSAL_MARGIN_MM + 4, largTit);
      proposalDrawQr(doc, qr.mods, qx, topo, lado);
      const tx = qx - 4;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor.apply(doc, PROPOSAL_COLOR_ACCENT_DARK);
      doc.text(S.qr_tit, tx, topo + 14.5, { align: 'right' });
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
      doc.text(S.qr_txt, tx, topo + 18.7, { align: 'right' });
      const lw = doc.getTextWidth(S.qr_txt);
      doc.link(tx - lw, topo + 11, lw + 4, lado - 11, { url: qr.link });
      doc.link(qx, topo, lado, lado, { url: qr.link });
      doc.setTextColor(0);
      y = topo + lado + 3;
    }
    function newPage(sectionTitle) {
      doc.addPage('a4', 'portrait');
      y = PROPOSAL_MARGIN_MM;
      proposalSectionHeader(doc, sectionTitle, PROPOSAL_MARGIN_MM, y + 4, contentWidth);
      y += 13;
    }

    // ---------- Cabeçalho: logo + dados da loja ----------
    // WHITE LABEL (26/10, Matt: "coloca a logo do dealer em todos os PDF,
    // não coloca o nome da Legno em nenhum lugar"): pedido gerado pelo admin
    // usa a logo/loja do DEALER DONO DO PEDIDO (trkDealerProfile, portal-31);
    // sem logo, sai sem logo — o wordmark "LEGNO" de antes saiu.
    const brandPf = (order && order.client_user_id && typeof trkDealerProfile === 'function')
      ? ((await trkDealerProfile(order)) || currentUserProfile)
      // "Preço de:" (portal-47, 23/11): admin fazendo o projeto pra um dealer = logo/loja dele
      : ((window.LegnoPrecoDe && window.LegnoPrecoDe.marca()) || currentUserProfile);
    const logoMeta = await proposalImageMeta(await proposalUrlToDataUrl(brandPf && brandPf.logo_url));
    let headerBottom = PROPOSAL_MARGIN_MM;
    if (logoMeta) {
      const fit = proposalFitImage(doc, logoMeta, PROPOSAL_MARGIN_MM, y, 50, 22);
      headerBottom = Math.max(headerBottom, fit.y + fit.h);
    }
    const storeName = (brandPf && brandPf.store_name) || '';
    const storePhone = (brandPf && brandPf.store_phone) || '';
    doc.setFontSize(11);
    let storeInfoY = y + 2;
    const storeInfoX = logoMeta ? PROPOSAL_MARGIN_MM + 55 : PROPOSAL_MARGIN_MM;
    if (storeName) { doc.setFont('helvetica', 'bold'); doc.text(storeName, storeInfoX, storeInfoY); doc.setFont('helvetica', 'normal'); storeInfoY += 6; }
    if (storePhone) { doc.setFontSize(9); doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED); doc.text(I18n.t('pdf.phone', { phone: storePhone }), storeInfoX, storeInfoY); doc.setTextColor(0); storeInfoY += 5; }
    headerBottom = Math.max(headerBottom, storeInfoY);
    y = headerBottom + 5;

    doc.setDrawColor.apply(doc, PROPOSAL_COLOR_ACCENT);
    doc.setLineWidth(0.7);
    doc.line(PROPOSAL_MARGIN_MM, y, pageWidth - PROPOSAL_MARGIN_MM, y);
    y += 10;

    // ---------- Título + referência/data + cliente ----------
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
    doc.text(I18n.t('proposal.title'), PROPOSAL_MARGIN_MM, y); y += 8;
    doc.setFont('helvetica', 'normal');

    doc.setFontSize(9);
    doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
    const title = order.po_name || order.client_name || I18n.t('pdf.order_fallback');
    doc.text(I18n.t('pdf.reference', { title }), PROPOSAL_MARGIN_MM, y);
    // DATA + VALIDADE (17/11, Matt: "coloca validade da proposta em 25 dias
    // corridos do dia que foi gerada") — a data é a do dia em que o PDF foi
    // gerado (não a do envio do pedido), e a validade conta 25 dias corridos
    // a partir dela.
    const geradaEm = new Date();
    // proposta pro cliente (portal-55, 28/11): a validade é a escolhida na janela (a mesma do link de aprovação)
    const diasVal = Number(opts && opts.validadeDias) > 0 ? Number(opts.validadeDias) : PROPOSAL_VALIDITY_DAYS;
    const validaAte = new Date(geradaEm.getFullYear(), geradaEm.getMonth(), geradaEm.getDate() + diasVal);
    const date = geradaEm.toLocaleDateString(currentLocale());
    doc.text(I18n.t('pdf.date', { date }), pageWidth - PROPOSAL_MARGIN_MM, y, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor.apply(doc, PROPOSAL_COLOR_ACCENT_DARK);
    doc.text(I18n.t('proposal.valid_until', { date: validaAte.toLocaleDateString(currentLocale()), days: diasVal }), pageWidth - PROPOSAL_MARGIN_MM, y + 4.5, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0);
    y += 9;

    if (order.client_name) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
      const label = I18n.t('proposal.prepared_for');
      doc.text(label, PROPOSAL_MARGIN_MM, y);
      doc.setFont('helvetica', 'normal');
      doc.text(order.client_name, PROPOSAL_MARGIN_MM + doc.getTextWidth(label) + 3, y);
      doc.setTextColor(0);
      y += 8;
    } else {
      y += 3;
    }

    // ---------- Resumo dos ambientes (só na Proposta de vários) ----------
    let factoryTotal = 0;
    const refsJaUsadas = new Set(); // prancha geral repetida em vários ambientes entra 1x só
    if (isMulti) {
      proposalSectionHeader(doc, I18n.t('proposal.rooms_summary'), PROPOSAL_MARGIN_MM, y, contentWidth); y += 9;
      doc.setFontSize(10);
      projects.forEach((p, pi) => {
        ensureSpace(8);
        const sub = (p.items || []).reduce((acc, it) => acc + Number(it.total_price || 0), 0);
        doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
        doc.text(`${pi + 1}. ${p.order.po_name || '—'}  (${I18n.t('proposal.modules_count', { n: (p.items || []).length })})`, PROPOSAL_MARGIN_MM + 2, y);
        doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
        doc.setFontSize(8.5);
        doc.text(proposalVWText(proposalSumVW(p.items)), pageWidth - PROPOSAL_MARGIN_MM - 40, y, { align: 'right' });
        doc.setFontSize(10);
        doc.setTextColor.apply(doc, PROPOSAL_COLOR_ACCENT_DARK);
        doc.text(formatMoney(p._clienteTotal != null ? p._clienteTotal : getDisplayPriceRatioOnly(sub)), pageWidth - PROPOSAL_MARGIN_MM - 2, y, { align: 'right' });
        doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER);
        doc.setLineWidth(0.15);
        doc.line(PROPOSAL_MARGIN_MM, y + 2.5, pageWidth - PROPOSAL_MARGIN_MM, y + 2.5);
        y += 7.5;
      });
      // SOMATÓRIO na capa (01/10, Matt: "coloca somatório") — mesmo valor
      // da faixa de total do fim (getDisplayPrice: margem + extras fixos 1x).
      const somaFabrica = projects.reduce((acc, p) => acc + (p.items || []).reduce((a2, it) => a2 + Number(it.total_price || 0), 0), 0);
      ensureSpace(14);
      y += 1;
      const capaBandH = 11;
      doc.setFillColor.apply(doc, PROPOSAL_COLOR_TEXT);
      doc.roundedRect(PROPOSAL_MARGIN_MM, y, contentWidth, capaBandH, 1.2, 1.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(224, 217, 206);
      doc.text(I18n.t('proposal.total_all_label'), PROPOSAL_MARGIN_MM + 4, y + capaBandH / 2, { baseline: 'middle' });
      doc.setFontSize(13);
      doc.setTextColor(255, 255, 255);
      doc.text(formatMoney(getDisplayPrice(somaFabrica) + ajusteManual), pageWidth - PROPOSAL_MARGIN_MM - 4, y + capaBandH / 2, { align: 'right', baseline: 'middle' });
      doc.setFont('helvetica', 'normal');
      y += capaBandH + 4;
      doc.setFontSize(9.5);
      doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
      doc.text(I18n.t('proposal.volume_weight_total', { vw: proposalVWText(projects.reduce((acc, p) => {
        const v = proposalSumVW(p.items); acc.m3 += v.m3; acc.kg += v.kg; return acc;
      }, { m3: 0, kg: 0 })) }), pageWidth - PROPOSAL_MARGIN_MM - 2, y, { align: 'right' });
      y += 6;
      doc.setTextColor(0);
    }

    for (let pi = 0; pi < projects.length; pi++) {
    const order = projects[pi].order;
    const items = projects[pi].items || [];
    // Numeração estável (lista de módulos <-> desenhos), por ambiente.
    items.forEach((it, i) => { it._num = i + 1; });
    const projLabel = isMulti ? ((order.po_name || '—') + ' · ') : '';
    if (isMulti) {
      // cada ambiente começa numa folha nova, com o nome dele em destaque
      doc.addPage('a4', 'portrait');
      y = PROPOSAL_MARGIN_MM;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor.apply(doc, PROPOSAL_COLOR_ACCENT_DARK);
      doc.text(`${pi + 1}. ${order.po_name || '—'}`, PROPOSAL_MARGIN_MM, y + 6);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(0);
      y += 14;
    }

    // ---------- Render(es) do projeto ----------
    // GRADE inteira (2026-09-04, pedido do usuário: "quero que a proposta
    // carregue todas as imagens renderizadas do projeto") — antes só a
    // foto realista MAIS RECENTE (ou o snapshot rápido, sem foto nenhuma
    // salva) aparecia aqui, mesmo quando o projeto tinha várias fotos
    // salvas (📸 grade de fotos realistas, project_photoreal_photos,
    // migration 077). project_photoreal_urls (plural, migration 153) é
    // essa grade INTEIRA, congelada no pedido no momento do envio; sem ela
    // (pedido enviado antes da migration, ou projeto sem nenhuma foto na
    // grade) cai pro campo antigo (singular), igual já funcionava.
    proposalSectionHeader(doc, I18n.t('proposal.render_section'), PROPOSAL_MARGIN_MM, y, contentWidth); y += 8;
    const renderUrls = Array.isArray(order.project_photoreal_urls) && order.project_photoreal_urls.length
      ? order.project_photoreal_urls
      : [order.project_photoreal_url || order.project_thumbnail_data_url || null].filter(Boolean);
    let renderedAny = false;
    for (let ri = 0; ri < renderUrls.length; ri++) {
      const renderMeta = await proposalImageMeta(await proposalUrlToDataUrl(renderUrls[ri]));
      if (!renderMeta) continue;
      renderedAny = true;
      ensureSpace(90);
      const availH = Math.min(140, pageHeight - y - PROPOSAL_MARGIN_MM);
      const fit = proposalFitImage(doc, renderMeta, PROPOSAL_MARGIN_MM, y, contentWidth, availH);
      doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER);
      doc.setLineWidth(0.3);
      doc.rect(fit.x, fit.y, fit.w, fit.h, 'S');
      y += fit.h + 8;
    }
    if (!renderedAny) {
      doc.setFontSize(10);
      doc.setTextColor(150);
      doc.text(I18n.t('proposal.render_missing'), PROPOSAL_MARGIN_MM, y);
      doc.setTextColor(0);
      y += 10;
    }

    // ---------- Elevações + planta baixa (esquemáticas, só paredes com peça) ----------
    // PROJETO DE REFERÊNCIA (migration 185, pedido do Matt 01/10: "subir as
    // imagens técnicas e renders originais do pdf pro projeto [...] anexa na
    // proposta") — cada prancha/render/print numa página própria, inteira,
    // com o rótulo (ex.: "PDF p. 6") em cima.
    const refs = Array.isArray(order.project_reference_urls) ? order.project_reference_urls : [];
    for (let k = 0; k < refs.length; k++) {
      const ref = refs[k];
      const refUrl = typeof ref === 'string' ? ref : (ref && ref.url);
      if (!refUrl) continue;
      const refKey = (ref && ref.label) || refUrl;
      if (isMulti && refsJaUsadas.has(refKey)) continue;
      refsJaUsadas.add(refKey);
      const refMeta = await proposalImageMeta(await proposalUrlToDataUrl(refUrl));
      if (!refMeta) continue;
      newPage(projLabel + I18n.t('proposal.references_section'));
      const refLabel = ref && ref.label ? String(ref.label) : '';
      if (refLabel) {
        doc.setFontSize(9);
        doc.setTextColor(120);
        doc.text(refLabel, PROPOSAL_MARGIN_MM, y);
        doc.setTextColor(0);
        y += 5;
      }
      const refFit = proposalFitImage(doc, refMeta, PROPOSAL_MARGIN_MM, y, contentWidth, pageHeight - y - PROPOSAL_MARGIN_MM - 8);
      doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER);
      doc.setLineWidth(0.3);
      doc.rect(refFit.x, refFit.y, refFit.w, refFit.h, 'S');
      y += refFit.h + 8;
    }

    const walls = proposalWallList(order, items);
    const hasLayout = proposalHasLayoutData(order, items);
    const techDrawings = Array.isArray(order.tech_drawings) ? order.tech_drawings : [];
    if (techDrawings.length) {
      // MESMOS DESENHOS DO PLANO TÉCNICO (17/11, Matt: "tirar essas cotas
      // todas aqui com esses quadrados estranhos e colocar o mesmo do plano
      // técnico") — planta e paredes com portas, renderizadas do 3D pelo
      // portal-14 (ptProposalDrawings), cada uma numa folha deitada pra
      // caber grande. Sem a cena 3D (pedido sem projeto de origem) cai no
      // desenho antigo, logo abaixo.
      for (const d of techDrawings) {
        doc.addPage('a4', 'landscape');
        const lw = doc.internal.pageSize.getWidth(), lh = doc.internal.pageSize.getHeight();
        const lcw = lw - PROPOSAL_MARGIN_MM * 2;
        proposalSectionHeader(doc, projLabel + I18n.t('proposal.elevations_section'), PROPOSAL_MARGIN_MM, PROPOSAL_MARGIN_MM + 4, lcw);
        let ly = PROPOSAL_MARGIN_MM + 13;
        doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
        doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
        doc.text(String(d.title || ''), PROPOSAL_MARGIN_MM, ly);
        const titleW = doc.getTextWidth(String(d.title || ''));
        if (d.sub) {
          doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
          doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
          doc.text('—  ' + String(d.sub), PROPOSAL_MARGIN_MM + titleW + 3, ly);
        }
        doc.setFont('helvetica', 'normal'); doc.setTextColor(0);
        ly += 4;
        const boxH = lh - ly - PROPOSAL_MARGIN_MM - 6;
        // mesmo teto de escala do plano técnico (0.12 mm/px) — desenho pequeno
        // não estoura com texto gigante
        const r = Math.min(lcw / d.w, boxH / d.h, 0.12);
        const iw = d.w * r, ih = d.h * r;
        try { doc.addImage(d.dataUrl, 'JPEG', PROPOSAL_MARGIN_MM + (lcw - iw) / 2, ly + (boxH - ih) / 2, iw, ih); } catch (e) { console.warn('[proposta] desenho', e); }
      }
    } else if (hasLayout && walls.length > 0) {
      newPage(projLabel + I18n.t('proposal.elevations_section'));
      walls.forEach((wall, idx) => {
        // 1 PAREDE = 1 PÁGINA (2026-09-04, bug relatado pelo usuário:
        // "muito amontuado os valores sem visibilidade, coisa passando pra
        // fora da pagina") — a altura de uma parede não é fixa (depende de
        // quantas linhas de cota ela precisa), então um chute de espaço
        // (ensureSpace) podia ficar curto pra parede cheia de módulos.
        // newPage() garante a folha inteira em branco pra cada parede,
        // sempre.
        if (idx > 0) newPage(projLabel + I18n.t('proposal.elevations_section'));
        y = proposalDrawElevation(doc, wall, proposalItemsOnWall(items, wall.wallIndex), y, contentWidth, pdfUnit);
        y += 10;
      });

      // PLANTA BAIXA — UM AMBIENTE SÓ (2026-09-04, "nao tem a principla que
      // e a planta baixa em paralelo de todo ambiente") — 1 página, 1
      // desenho, paredes conectadas nos cantos de verdade (ver comentário
      // grande em proposalDrawUnifiedFloorPlan).
      newPage(projLabel + I18n.t('proposal.top_view_section'));
      const floorPlanMaxH = pageHeight - y - PROPOSAL_MARGIN_MM - 4;
      proposalDrawUnifiedFloorPlan(doc, walls, items, PROPOSAL_MARGIN_MM, y + 4, contentWidth, floorPlanMaxH, pdfUnit);
    } else {
      ensureSpace(20);
      proposalSectionHeader(doc, I18n.t('proposal.elevations_section'), PROPOSAL_MARGIN_MM, y, contentWidth); y += 8;
      doc.setFontSize(10);
      doc.setTextColor(150);
      doc.text(I18n.t('proposal.layout_missing'), PROPOSAL_MARGIN_MM, y);
      doc.setTextColor(0);
      y += 10;
    }

    // ---------- Lista de módulos (com ícone por peça) + preço ----------
    newPage(projLabel + I18n.t('pdf.modules'));
    let projFactory = 0;
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const colorLine = formatColorsLine(it);
      const cardH = 20;
      ensureSpace(cardH + 2);
      const cardY = y;

      if (idx % 2 === 1) {
        doc.setFillColor.apply(doc, PROPOSAL_COLOR_ZEBRA);
        doc.rect(PROPOSAL_MARGIN_MM, cardY, contentWidth, cardH, 'F');
      }

      // Ícone da peça — vem do próprio pedido/projeto (thumbnail_data_url
      // já congelado por item desde o envio, pedido do usuário: "aqui
      // colocar as pecas uma a uma com icone que vem do pedido mesmo").
      const iconBox = 16;
      const iconX = PROPOSAL_MARGIN_MM + 1;
      const iconY = cardY + (cardH - iconBox) / 2;
      doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER);
      doc.setLineWidth(0.2);
      doc.roundedRect(iconX, iconY, iconBox, iconBox, 1, 1, 'S');
      if (it.thumbnail_data_url) {
        const iconMeta = await proposalImageMeta(it.thumbnail_data_url);
        if (iconMeta) proposalFitImageCentered(doc, iconMeta, iconX, iconY, iconBox, iconBox);
      }

      const textX = iconX + iconBox + 5;
      const textW = contentWidth - iconBox - 5 - 30;
      let ty = cardY + 5.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
      doc.text(`${it._num}. ${(typeof I18n !== 'undefined' && I18n.nome ? I18n.nome(it.module_name) : it.module_name)}`, textX, ty, { maxWidth: textW });
      ty += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
      const itVW = proposalItemVW(it);
      const vwSuffix = (itVW.m3 > 0 || itVW.kg > 0) ? '   ·   ' + proposalVWText(itVW) : '';
      doc.text(`${formatDimension(it.width_mm, pdfUnit)} x ${formatDimension(it.height_mm, pdfUnit)} x ${formatDimension(it.depth_mm, pdfUnit)}${vwSuffix}`, textX, ty);
      if (colorLine) { ty += 4.3; doc.text(colorLine, textX, ty, { maxWidth: textW }); }
      doc.setTextColor(0);

      const itemFactoryTotal = Number(it.total_price || 0);
      factoryTotal += itemFactoryTotal;
      projFactory += itemFactoryTotal;
      const itemResaleTotal = it._cliente != null ? it._cliente : getDisplayPriceRatioOnly(itemFactoryTotal);
      const qty = it.quantity || 1;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor.apply(doc, PROPOSAL_COLOR_ACCENT_DARK);
      doc.text(formatMoney(itemResaleTotal), pageWidth - PROPOSAL_MARGIN_MM - 2, cardY + cardH / 2 - (qty > 1 ? 2.2 : 0), { align: 'right', baseline: 'middle' });
      if (qty > 1) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
        doc.text(`x${qty}`, pageWidth - PROPOSAL_MARGIN_MM - 2, cardY + cardH / 2 + 3.4, { align: 'right' });
      }
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(0);

      doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER);
      doc.setLineWidth(0.15);
      doc.line(PROPOSAL_MARGIN_MM, cardY + cardH, PROPOSAL_MARGIN_MM + contentWidth, cardY + cardH);

      y += cardH;
    }

    if (isMulti) {
      ensureSpace(12);
      y += 3;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
      doc.text(I18n.t('proposal.subtotal_label', { name: order.po_name || '—' }), PROPOSAL_MARGIN_MM + 2, y);
      doc.setTextColor.apply(doc, PROPOSAL_COLOR_ACCENT_DARK);
      doc.text(formatMoney(projects[pi]._clienteTotal != null ? projects[pi]._clienteTotal : getDisplayPriceRatioOnly(projFactory)), pageWidth - PROPOSAL_MARGIN_MM - 2, y, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
      y += 5;
      doc.text(proposalVWText(proposalSumVW(items)), pageWidth - PROPOSAL_MARGIN_MM - 2, y, { align: 'right' });
      doc.setTextColor(0);
      y += 6;
    }
    if (projects[pi].spec) desenhaSpec(projects[pi].spec, order.po_name || '');
    } // fim do loop por ambiente

    // ---------- Faixa de total (com a margem de revenda) ----------
    ensureSpace(28);
    y += 4;
    const finalTotal = getDisplayPrice(factoryTotal) + ajusteManual;
    const bandH = 16;
    doc.setFillColor.apply(doc, PROPOSAL_COLOR_TEXT);
    doc.roundedRect(PROPOSAL_MARGIN_MM, y, contentWidth, bandH, 1.2, 1.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(224, 217, 206);
    doc.text(I18n.t(isMulti ? 'proposal.total_all_label' : 'proposal.total_label'), PROPOSAL_MARGIN_MM + 6, y + bandH / 2, { baseline: 'middle' });
    doc.setFontSize(16);
    doc.setTextColor(255, 255, 255);
    doc.text(formatMoney(finalTotal), pageWidth - PROPOSAL_MARGIN_MM - 6, y + bandH / 2, { align: 'right', baseline: 'middle' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0);
    y += bandH + 6;
    // volume / peso total (todos os itens de todos os ambientes)
    doc.setFontSize(10);
    doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
    doc.text(I18n.t('proposal.volume_weight_total', { vw: proposalVWText(projects.reduce((acc, p) => {
      const v = proposalSumVW(p.items); acc.m3 += v.m3; acc.kg += v.kg; return acc;
    }, { m3: 0, kg: 0 })) }), pageWidth - PROPOSAL_MARGIN_MM - 2, y, { align: 'right' });
    doc.setTextColor(0);
    y += 7;
    // Migration 151: hint só aparece se NADA (margem, desconto ou extra
    // dos 2 lados) mudou o total em relação ao preço de fábrica cru —
    // antes só checava a margem simples.
    if (Math.abs(finalTotal - factoryTotal) < 0.005) {
      doc.setFontSize(9);
      doc.setTextColor(150);
      doc.text(I18n.t('proposal.margin_not_set_hint'), PROPOSAL_MARGIN_MM, y);
      doc.setTextColor(0);
    }

    // ---------- Rodapé (todas as páginas) ----------
    const totalPages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      proposalFooter(doc, doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight(), p, totalPages, storeName);
    }

    const filenameBase = (order.po_name || order.client_name || I18n.t('proposal.filename_fallback'))
      .toLowerCase().normalize('NFD').replace(new RegExp('[\\u0300-\\u036f]', 'g'), '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || I18n.t('proposal.filename_fallback');
    const nomeArq = `${I18n.t('proposal.filename_fallback')}-${filenameBase}.pdf`;
    if (opts.retornaBlob) { blobSaida = doc.output('blob'); }
    else doc.save(nomeArq);
    // guarda nos Documentos (portal-41) — o novo troca o anterior. Proposta
    // da PASTA (multi) fica na pasta; de pedido, no pedido/projeto de origem;
    // prévia do projeto, no projeto salvo.
    try {
      if (typeof docGuardarPdf === 'function') {
        const fav = (typeof loadedProjectFavorite !== 'undefined') ? loadedProjectFavorite : null;
        const info = multi ? { folder: order.po_name || null }
          : order.id ? { order_id: order.id, project_id: order.source_project_id || null }
            : (fav && fav.id) ? { project_id: fav.id, folder: fav.client_folder || null } : null;
        if (info && (info.folder || info.order_id || info.project_id)) docGuardarPdf(doc, Object.assign({ kind: 'proposal', name: nomeArq }, info));
      }
    } catch (e) { /* só conveniência */ }
    if (statusEl) { statusEl.textContent = ''; statusEl.style.display = 'none'; }
  } catch (err) {
    if (statusEl) { statusEl.textContent = (err && err.message) || String(err); }
    console.error('Falha ao gerar a Proposta:', err);
  } finally {
    if (btn) btn.disabled = false;
  }
  return blobSaida;
}

// Desenha 1 parede em elevação (visão de frente, largura x altura) — cada
// módulo vira um retângulo posicionado por x_mm/floor_height_mm, com selo
// numerado (cross-reference com a lista) e cotas de verdade FORA da peça:
// altura à direita de cada módulo, largura numa cota corrida embaixo de
// toda a parede (segmentada por módulo) mais uma cota total por baixo.
function proposalDrawElevation(doc, wall, wallItems, y, contentWidth, pdfUnit) {
  const wallHeightMm = Math.max(2400, ...wallItems.map((it) => Number(it.project_placement.floor_height_mm || 0) + Number(it.height_mm || 0)), 0);
  // Prioriza ocupar a largura da folha inteira (pedido do Matt, 03/09:
  // "pegam o floor plan todo, preencher toda a folha") — antes a escala
  // sempre cedia pra caber na altura (drawAreaH), sobrando espaço em branco
  // do lado em paredes largas/baixas, que é o caso comum. O teto de altura
  // continua existindo só pra não deixar uma parede muito alta estourar a
  // página.
  const drawAreaH = 90;
  const scale = Math.min(contentWidth / wall.widthMm, drawAreaH / wallHeightMm);
  const drawW = wall.widthMm * scale;
  const drawH = wallHeightMm * scale;
  const originX = PROPOSAL_MARGIN_MM;
  const originY = y + 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
  doc.text(I18n.t('proposal.wall_label', { n: wall.displayIndex }), originX, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(0);

  // Linha do piso (referência visual, não é cota)
  doc.setDrawColor.apply(doc, PROPOSAL_COLOR_BORDER_SOFT);
  doc.setLineWidth(0.2);
  doc.line(originX, originY + drawH, originX + drawW, originY + drawH);

  const elevEntries = wallItems.map((it) => {
    const p = it.project_placement;
    const xMm = Number(p.x_mm || 0);
    const hMm = Number(p.floor_height_mm || 0);
    const wMm = Number(it.width_mm || 0);
    const iH = Number(it.height_mm || 0);
    const rectX = originX + xMm * scale;
    const rectY = originY + (wallHeightMm - hMm - iH) * scale;
    const rectW = wMm * scale;
    const rectH = iH * scale;
    return { it, rectX, rectY, rectW, rectH, iH, naturalAnchorX: rectX + rectW + 2.5 };
  });
  proposalDimAssignColumns(elevEntries, PROPOSAL_MARGIN_MM + contentWidth - 2);

  elevEntries.forEach((e) => {
    const { it, rectX, rectY, rectW, rectH, iH } = e;
    doc.setFillColor.apply(doc, PROPOSAL_COLOR_CARD_FILL);
    doc.setDrawColor.apply(doc, PROPOSAL_COLOR_ACCENT);
    doc.setLineWidth(0.25);
    doc.roundedRect(rectX, rectY, rectW, rectH, 0.6, 0.6, 'FD');

    // SEM miniatura dentro do bloco (2026-09-04, pedido do usuário: "tira
    // as imagens icones de dentro dos blocos na proposta, ficou muito
    // poluido, mas a numeracao ficou boa") — testado numa rodada anterior
    // e revertido; o selo numerado (linha abaixo) é o que ele confirmou
    // que funciona bem pra identificar a peça, sem poluir o desenho.
    if (it._num) proposalNumberBadge(doc, rectX + 3, rectY + 3, 2, it._num);

    // Cota de altura, do lado de fora (direita) da peça — a linha de
    // chamada estica até onde a cota precisou ir (proposalDimAssignColumns)
    // quando o módulo é estreito demais pra caber do lado do vizinho.
    proposalExtLineH(doc, rectY, rectX + rectW, e.dimAnchorX + 0.7);
    proposalExtLineH(doc, rectY + rectH, rectX + rectW, e.dimAnchorX + 0.7);
    proposalDimSegmentV(doc, e.dimAnchorX, rectY, rectY + rectH, formatDimension(iH, pdfUnit));
  });

  // Cota de largura corrida embaixo de toda a parede, segmentada nos
  // limites de cada módulo (padrão de desenho de marcenaria) — empilha
  // sozinha em mais de uma linha quando um módulo é estreito demais pro
  // próprio texto da medida (proposalDimAssignRows), em vez de deixar os
  // números se atropelarem uns nos outros.
  const dimY = originY + drawH + 6;
  const boundaries = Array.from(new Set(wallItems.flatMap((it) => {
    const p = it.project_placement;
    const x0 = Math.round(Number(p.x_mm || 0));
    return [x0, Math.round(x0 + Number(it.width_mm || 0))];
  }))).sort((a, b) => a - b);
  const dimRows = proposalDimAssignRows(doc, boundaries, originX, scale, pdfUnit);
  const segmentedBottomY = dimY + (dimRows.length - 1) * PROPOSAL_DIM_ROW_STEP;
  boundaries.forEach((xMm) => proposalExtLineV(doc, originX + xMm * scale, originY + drawH, segmentedBottomY + 1.2));
  proposalDimDrawRows(doc, dimRows, dimY);

  // Cota total da parede, uma linha abaixo da última linha da segmentada.
  const totalDimY = segmentedBottomY + 6;
  proposalExtLineV(doc, originX, segmentedBottomY, totalDimY + 1.2);
  proposalExtLineV(doc, originX + drawW, segmentedBottomY, totalDimY + 1.2);
  proposalDimSegmentH(doc, originX, originX + drawW, totalDimY, formatDimension(wall.widthMm, pdfUnit));

  return totalDimY + 4;
}

// PLANTA BAIXA — UM AMBIENTE SÓ (2026-09-04, pedido do usuário: "nao tem a
// principla que e a planta baixa em paralelo de todo ambiente") — antes
// cada parede virava uma TIRA RETA separada, empilhada solta na página,
// sem canto nenhum entre elas; agora é UM desenho só, com as paredes na
// posição/ângulo de VERDADE (mesma geometria de proposalWallList — planta
// desenhada quando existe, forma fixa legada senão) e os módulos
// desenhados no lugar certo do mundo, encostados no canto de verdade —
// exatamente como a Vista de Canto do editor mostra.
//
// Armário de PAREDE (superior — floor_height_mm alto, mora acima da
// bancada) ocupa a MESMA área de piso que o que fica embaixo dele — é
// fisicamente assim (ele projeta pra baixo em cima do móvel de base). Vira
// contorno TRACEJADO por cima do móvel de base cheio, convenção normal de
// planta baixa de verdade pra "isto aqui está por cima, não do lado".
const PROPOSAL_WALL_CABINET_HEIGHT_MM = 600;

// Caixa delimitadora do ambiente inteiro, em mm de mundo — pontas de TODAS
// as paredes + o alcance dos módulos pra dentro do ambiente (senão um
// módulo fundo cortaria fora do desenho). Devolve null sem parede nenhuma
// (hasLayout já filtra isso antes de chamar, mas fica a prova de bala).
const PROPOSAL_ROOM_MARGIN_MM = 220;
function proposalRoomBoundsMm(walls, items) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const consider = (x, z) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); };
  (walls || []).forEach((w) => {
    consider(w.originXMm, w.originZMm);
    const bx = w.originXMm + w.alongDirX * w.widthMm, bz = w.originZMm + w.alongDirZ * w.widthMm;
    consider(bx, bz);
    const wallItems = proposalItemsOnWall(items, w.wallIndex);
    const reachMm = wallItems.reduce((max, it) => Math.max(max, Number(it.depth_mm || 0)), 300) + w.thicknessMm;
    consider(w.originXMm + w.intoDirX * reachMm, w.originZMm + w.intoDirZ * reachMm);
    consider(bx + w.intoDirX * reachMm, bz + w.intoDirZ * reachMm);
  });
  if (!isFinite(minX)) return null;
  return { minX: minX - PROPOSAL_ROOM_MARGIN_MM, maxX: maxX + PROPOSAL_ROOM_MARGIN_MM, minZ: minZ - PROPOSAL_ROOM_MARGIN_MM, maxZ: maxZ + PROPOSAL_ROOM_MARGIN_MM };
}

// Preenche/traça um polígono (fechado) a partir de uma lista de pontos JÁ
// EM COORDENADA DE PÁGINA — jsPDF não tem "polígono de N pontos" pronto,
// mas doc.lines() aceita uma sequência de deltas a partir de um ponto
// inicial e fecha sozinho (closed=true) voltando pro início.
function proposalFillQuad(doc, pts, style) {
  if (!pts || pts.length < 3) return;
  const segs = [];
  for (let i = 1; i < pts.length; i++) segs.push([pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y]);
  doc.lines(segs, pts[0].x, pts[0].y, [1, 1], style || 'S', true);
}

function proposalDrawUnifiedFloorPlan(doc, walls, items, originPageX, originPageY, maxW, maxH, pdfUnit) {
  const bounds = proposalRoomBoundsMm(walls, items);
  if (!bounds) return originPageY;
  const bboxWMm = Math.max(1, bounds.maxX - bounds.minX);
  const bboxHMm = Math.max(1, bounds.maxZ - bounds.minZ);
  const scale = Math.min(maxW / bboxWMm, maxH / bboxHMm);
  const toPage = (xMm, zMm) => ({ x: originPageX + (xMm - bounds.minX) * scale, y: originPageY + (zMm - bounds.minZ) * scale });

  // Paredes — tira cheia, espessura de verdade, cantos conectados.
  walls.forEach((w) => {
    const ax = w.originXMm, az = w.originZMm;
    const bx = ax + w.alongDirX * w.widthMm, bz = az + w.alongDirZ * w.widthMm;
    const aOutX = ax - w.intoDirX * w.thicknessMm, aOutZ = az - w.intoDirZ * w.thicknessMm;
    const bOutX = bx - w.intoDirX * w.thicknessMm, bOutZ = bz - w.intoDirZ * w.thicknessMm;
    doc.setFillColor(200, 197, 190);
    proposalFillQuad(doc, [toPage(ax, az), toPage(bx, bz), toPage(bOutX, bOutZ), toPage(aOutX, aOutZ)], 'F');
  });

  // Módulos — base (cheio) primeiro, depois armário de parede (tracejado,
  // por cima, mesma faixa de piso — ver comentário grande acima).
  const drawTier = (isUpperTier) => {
    walls.forEach((w) => {
      proposalItemsOnWall(items, w.wallIndex)
        .filter((it) => (Number(it.project_placement.floor_height_mm || 0) > PROPOSAL_WALL_CABINET_HEIGHT_MM) === isUpperTier)
        .forEach((it) => {
          const p = it.project_placement;
          const a0 = Number(p.x_mm || 0), a1 = a0 + Number(it.width_mm || 0);
          const n0 = 0, n1 = Number(it.depth_mm || 0);
          const corner = (a, n) => toPage(w.originXMm + w.alongDirX * a + w.intoDirX * n, w.originZMm + w.alongDirZ * a + w.intoDirZ * n);
          const pts = [corner(a0, n0), corner(a1, n0), corner(a1, n1), corner(a0, n1)];
          doc.setDrawColor.apply(doc, PROPOSAL_COLOR_ACCENT);
          doc.setLineWidth(0.25);
          if (isUpperTier) {
            doc.setLineDashPattern([0.9, 0.7], 0);
            proposalFillQuad(doc, pts, 'S');
            doc.setLineDashPattern([], 0);
          } else {
            doc.setFillColor.apply(doc, PROPOSAL_COLOR_CARD_FILL);
            proposalFillQuad(doc, pts, 'FD');
          }
          if (it._num) proposalNumberBadge(doc, pts[0].x + 2.4, pts[0].y + 2.4, 1.7, it._num);
        });
    });
  };
  drawTier(false);
  drawTier(true);

  // Cotas — marca de limite (tick) em cada fronteira de módulo + 1 texto de
  // comprimento total por parede. Deliberadamente MAIS LEVE que a cota
  // corrida da elevação (proposalDimAssignRows) — foi exatamente o texto
  // segmentado empilhado que amontoou antes (relato do usuário: "muito
  // amontuado os valores sem visibilidade"); aqui, sem texto por segmento,
  // não tem como colidir.
  doc.setFont('helvetica', 'normal');
  walls.forEach((w) => {
    const wallItems = proposalItemsOnWall(items, w.wallIndex);
    const outX = -w.intoDirX, outZ = -w.intoDirZ; // sentido pra FORA do ambiente
    const tickReachMm = w.thicknessMm + 6 / scale;
    const boundariesMm = Array.from(new Set(wallItems.flatMap((it) => {
      const x0 = Math.round(Number(it.project_placement.x_mm || 0));
      return [x0, Math.round(x0 + Number(it.width_mm || 0))];
    }).concat([0, Math.round(w.widthMm)]))).sort((a, b) => a - b);
    doc.setDrawColor.apply(doc, PROPOSAL_COLOR_MUTED);
    doc.setLineWidth(0.12);
    boundariesMm.forEach((a) => {
      const baseX = w.originXMm + w.alongDirX * a, baseZ = w.originZMm + w.alongDirZ * a;
      const tipX = baseX + outX * tickReachMm, tipZ = baseZ + outZ * tickReachMm;
      const pA = toPage(baseX, baseZ), pB = toPage(tipX, tipZ);
      doc.line(pA.x, pA.y, pB.x, pB.y);
    });
    const vertical = Math.abs(w.alongDirZ) > Math.abs(w.alongDirX);
    const labelReachMm = w.thicknessMm + 11 / scale;

    // Nome da parede — perto do INÍCIO dela (a = pouco depois da ponta,
    // pra não empilhar em cima da marca de limite do canto), mesmo texto
    // "Parede N" que a Elevação já usa (proposal.wall_label), pra bater com
    // o resto da Proposta.
    const nameA = Math.min(w.widthMm * 0.22, 55);
    const nameX = w.originXMm + w.alongDirX * nameA + outX * labelReachMm;
    const nameZ = w.originZMm + w.alongDirZ * nameA + outZ * labelReachMm;
    const pName = toPage(nameX, nameZ);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor.apply(doc, PROPOSAL_COLOR_TEXT);
    doc.text(I18n.t('proposal.wall_label', { n: w.displayIndex }), pName.x, pName.y, { align: 'center', baseline: 'middle', angle: vertical ? 90 : 0 });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0);

    // Comprimento total — no MEIO da parede, texto único, sem vizinho pra
    // colidir (nem com o nome, que fica perto da ponta).
    const midA = w.widthMm / 2;
    const labelX = w.originXMm + w.alongDirX * midA + outX * labelReachMm;
    const labelZ = w.originZMm + w.alongDirZ * midA + outZ * labelReachMm;
    const pLabel = toPage(labelX, labelZ);
    doc.setFontSize(7);
    doc.setTextColor.apply(doc, PROPOSAL_COLOR_MUTED);
    doc.text(formatDimension(w.widthMm, pdfUnit), pLabel.x, pLabel.y, { align: 'center', baseline: 'middle', angle: vertical ? 90 : 0 });
    doc.setTextColor(0);
  });

  return originPageY + bboxHMm * scale + 10;
}

const orderDetailProposalBtnEl = document.getElementById('po-order-detail-proposal-btn');
if (orderDetailProposalBtnEl) {
  orderDetailProposalBtnEl.addEventListener('click', async () => {
    if (!currentOrderDetail) return;
    const order = currentOrderDetail.order, items = currentOrderDetail.items;
    // desenhos do plano técnico vêm do PROJETO de origem (cena 3D) — mesmo
    // caminho do botão "Technical drawings" (portal-31): abre uma cópia só
    // leitura na aba Projetos, tira os desenhos e volta pro pedido.
    if (order.source_project_id && typeof restoreFavoriteProject === 'function' && typeof ptProposalDrawings === 'function'
      && confirm(I18n.t('proposal.confirm_open_project'))
      && !(typeof projectDirty !== 'undefined' && projectDirty && !confirm(I18n.t('project_pdf.confirm_unsaved')))) {
      let drawings = [];
      try {
        const { data: proj } = await supabaseClient.from('user_projects').select('*').eq('id', order.source_project_id).single();
        if (proj) {
          proj._fullRow = true;
          if (typeof projectDirty !== 'undefined') projectDirty = false;
          await restoreFavoriteProject(proj, false);
          if (typeof trkWaitProjectScene === 'function') await trkWaitProjectScene();
          drawings = await proposalTechDrawingsSafe();
        }
      } catch (e) { console.warn('[proposta] projeto de origem', e); }
      finally {
        if (typeof projectDirty !== 'undefined') projectDirty = false;
        if (typeof trkBackToOrder === 'function') await trkBackToOrder(order.id);
      }
      await generateOrderProposalPDF(Object.assign({}, order, { tech_drawings: drawings }), items);
      return;
    }
    generateOrderProposalPDF(order, items);
  });
}

// ---------- Proposta direto da aba Projetos (sem precisar enviar pro pedido) ----------
// Pedido do usuário, 2ª rodada (2026-08-24): "pode colocar o botao la na
// tela do projeto mesmo la em cima inclusive." Monta um "pedido" (order) e
// uma lista de itens ao vivo, no MESMO formato que sendProjectToOrder
// (portal-08) grava no banco — sem inserir nada, é só uma prévia — e
// reaproveita o mesmo gerador. Sem projeto salvo com Photoreal/miniatura, o
// snapshot é gerado na hora (captureProjectThumbnail, portal-09).

// ASYNC desde 2026-08-26 (Matt: "na proposta nem no pedido ta aparecendo
// os modulos no icones") — antes lia só `slot.thumbnail_data_url || null`,
// que é SEMPRE null pra um módulo da aba Projetos (nunca é calculado nesse
// fluxo, só zerado — ver renderProjectSlotThumbnailFallback, portal-08),
// então a prévia de Proposta gerada direto da aba Projetos saía com TODOS
// os ícones em branco, sem exceção nenhuma. Agora reaproveita o mesmo
// fallback de render que "Enviar pro pedido" já usava.
async function buildProposalItemFromSlot(slot) {
  // volume/peso com a densidade da cor de cada peça (mesmo número do painel
  // do módulo na aba Projetos); decoração não conta (igual o card).
  const decor = !!(slot.module && slot.module.is_decoration);
  const vw = (!decor && typeof itemVolumeAndWeightKg === 'function')
    ? itemVolumeAndWeightKg((slot.result && slot.result.breakdown) || [], 1, slot.colorsByRole)
    : { m3: 0, kg: 0 };
  return {
    volume_m3: vw.m3,
    weight_kg: vw.kg,
    // nome descritivo quando o interior foi mudado no Construtor (portal-14,
    // ptPreparaNomes — chamado no começo de generateProjectProposalPDF)
    module_name: (typeof ptNomeDoSlot === 'function' && ptNomeDoSlot(slot)) || slot.module.name,
    selected_colors: (typeof projectSlotSyncSelectedColors === 'function') ? projectSlotSyncSelectedColors(slot) : slot.selectedColors,
    width_mm: slot.width_mm,
    height_mm: slot.height_mm,
    depth_mm: slot.depth_mm,
    quantity: 1,
    total_price: (slot.result && slot.result.total) || 0,
    thumbnail_data_url: await renderProjectSlotThumbnailFallback(slot),
    project_placement: {
      wall_index: Number(slot.wall_index || 0),
      x_mm: Number(slot.x_mm || 0),
      floor_height_mm: Number(slot.floor_height_mm || 0),
      z_order: Number(slot.z_order || 0)
    }
  };
}

// Mesma ordem do pedido/etiqueta/plano técnico (projectSlotsOrderSequence,
// portal-08) — assim o número do módulo na lista bate com o número do
// desenho do plano técnico.
function proposalSlotsInOrder() {
  if (typeof projectSlotsOrderSequence === 'function') return projectSlotsOrderSequence().map((x) => x.slot);
  return (projectSlots || []).filter((s) => !(s.module && s.module.visual_only));
}

async function proposalTechDrawingsSafe() {
  try { return (typeof ptProposalDrawings === 'function') ? await ptProposalDrawings() : []; } catch (e) { return []; }
}

async function generateProjectProposalPDF() {
  const errorEl = document.getElementById('po-proj-error');
  if (errorEl) errorEl.style.display = 'none';
  if (!projectSlots.length) {
    if (errorEl) { errorEl.textContent = I18n.t('proposal.empty_error'); errorEl.style.display = 'block'; }
    return;
  }
  try { if (typeof ptPreparaNomes === 'function') await ptPreparaNomes(); } catch (e) { /* nome do catálogo */ }
  // (2026-09-07, Matt: "uma vez que ue gere a proposal ele fica aparecendo
  // a escrita proposal e escolnde o icone") -- btn.textContent = ... aqui
  // embaixo reescrevia TODO o conteúdo do <button> (SVG do ícone + <span>
  // do texto), trocando os dois por um texto solto -- e o texto que
  // "voltava" no finally era justamente esse texto solto (originalLabel),
  // então o ícone NUNCA mais reaparecia depois da 1ª geração, só
  // recarregando a página. Fix: mexe só no <span> (que já fica escondido
  // por CSS, .po-tb-icon-card span { display:none }), o <svg> do ícone
  // nunca é tocado.
  const btn = document.getElementById('po-proj-proposal-btn');
  const labelEl = btn ? btn.querySelector('span[data-i18n="project.proposal_btn"]') : null;
  const originalLabel = labelEl ? labelEl.textContent : '';
  if (btn) btn.disabled = true;
  if (labelEl) labelEl.textContent = I18n.t('proposal.generating');
  try {
    const cliProposta = (typeof getProjectClientInfo === 'function') ? (getProjectClientInfo() || {}) : {};
    const liveOrder = {
      po_name: loadedProjectFavorite ? loadedProjectFavorite.name : null,
      client_name: cliProposta.name || null,
      client_phone: cliProposta.phone || null,
      delivery_address: cliProposta.address || null,
      submitted_at: null,
      wall_shape: projectWallShape,
      wall_widths_mm: (projectWallWidthsMm || []).slice(),
      wall_segments: projectWallSegments.length ? projectWallSegments : null,
      project_photoreal_url: (loadedProjectFavorite && loadedProjectFavorite.ai_preview_url) || null,
      // capa/prints primeiro (acervo, portal-48) — a 1ª imagem é a da 1ª folha
      project_photoreal_urls: ((window.LegnoAcervo ? window.LegnoAcervo.ordena(projectPhotorealPhotos || []) : (projectPhotorealPhotos || []))).map((p) => p.image_url).filter(Boolean),
      project_reference_urls: (typeof projectReferenceListForProposal === 'function') ? projectReferenceListForProposal() : null,
      project_thumbnail_data_url: null
    };
    if (!liveOrder.project_photoreal_url) {
      try { liveOrder.project_thumbnail_data_url = await captureProjectThumbnail(); } catch (e) { /* segue sem render — a Proposta avisa na seção */ }
    }
    // Sequencial de propósito (não Promise.all) — renderProjectSlotThumbnailFallback
    // reaproveita o MESMO viewer escondido (singleton) pra cada módulo sem
    // thumbnail salvo; rodar em paralelo faria um render pisar no outro.
    // mesmo preço do modal $ Orçamento: reprecifica antes (o slot.result
    // pode estar velho — calculado antes do catálogo de furação chegar)
    try { if (typeof ensureProjectDrillingCatalog === 'function') await ensureProjectDrillingCatalog(); if (typeof repriceAllProjectSlots === 'function') repriceAllProjectSlots(); } catch (e) { /* segue com o preço que tem */ }
    const liveItems = [];
    for (const slot of proposalSlotsInOrder()) {
      // Bloco — Cor da Parede (visual_only, migration 156): ambientação, não
      // um item pra cotar — fora da prévia de Proposta pelo mesmo motivo de
      // sendProjectToOrder (a Proposta de um PEDIDO já enviado nunca vê isto,
      // porque o slot nunca virou order_item — este é só o caminho da
      // prévia AO VIVO, direto de projectSlots, antes de enviar).
      if (slot.module && slot.module.visual_only) continue;
      liveItems.push(await buildProposalItemFromSlot(slot));
    }
    liveOrder.tech_drawings = await proposalTechDrawingsSafe();
    await generateOrderProposalPDF(liveOrder, liveItems);
  } finally {
    if (btn) btn.disabled = false;
    if (labelEl) labelEl.textContent = originalLabel;
  }
}

const projProposalBtnEl = document.getElementById('po-proj-proposal-btn');
if (projProposalBtnEl) {
  projProposalBtnEl.addEventListener('click', () => generateProjectProposalPDF());
}

// ---------- Proposta do CLIENTE: todos os projetos da pasta (01/10) ----------
// Matt: "quero um botão para uma proposta com todos os projetos do cliente"
// — botão "📄 Proposta do cliente" no cabeçalho de cada pasta de Meus
// projetos. Abre cada projeto da pasta no editor (sem amarrar como
// favorito), monta os itens do MESMO jeito da prévia de 1 projeto
// (buildProposalItemFromSlot), e gera UM PDF com todos. No fim, reabre o
// projeto que estava aberto antes (ou deixa o editor vazio).
// rows = linhas de user_projects (com slots), já da lista.
let clientProposalRunning = false;
// ============================================================================
// ESPECIFICAÇÃO TÉCNICA POR PROJETO (28/11, Matt: "na proposta quero acrescentar
// as especificações técnicas dos projetos, com a cor em evidência, usando TFL
// particleboard EGGER 3/4 CARB2 compliance... a cor escolhida pra caixas, portas,
// painéis; fita 1 mm PVC; caixa em estrutura 3/4 com fundo estrutural; modelo
// das corrediças Häfele, dobradiça, sistema de fixação com minifix; puxador e
// acessórios com uma descrição certinha de cada item; tudo muito técnico, uma
// folha pra cada projeto").
// Lê do PROJETO ABERTO (projectSlots): cores por papel (colorsByRole), e do
// breakdown de cada módulo: corrediça (slide_model_name × slides_per_unit),
// dobradiça (hinge_model_name × hinge_count), item comprado (purchased_item_*),
// suporte, modelo de gaveta; ferragem de montagem em slot.result.hardware.
// ============================================================================
function proposalSpecDoProjeto() {
  const spec = { cores: [], corredicas: {}, dobradicas: {}, comprados: {}, ferragem: {}, gavetas: {} };
  const add = (map, k, n, unit) => { if (!k || !(Number(n) > 0)) return; const e = map[k] || (map[k] = { qty: 0, unit: unit || 'un' }); e.qty += Number(n); };
  const papeis = (typeof colorRolesCache !== 'undefined' && colorRolesCache) || [];
  const coresVistas = {};
  const anda = (rows, mult) => (rows || []).forEach((r) => {
    if (!r) return;
    const q = (Number(r.quantity) || 1) * mult;
    if (r.slide_model_name && Number(r.slides_per_unit) > 0) add(spec.corredicas, r.slide_model_name, Number(r.slides_per_unit) * q, 'rail');
    // gaveta do Construtor (30/11): a linha da gaveta traz o modelo da corrediça
    // (ex.: "Undermount Slide 21 Matrix UM A35") sem slides_per_unit — 1 par por gaveta
    else if (r.slide_model_name) add(spec.corredicas, r.slide_model_name, 2 * q, 'rail');
    if (r.hinge_model_name && Number(r.hinge_count) > 0) add(spec.dobradicas, r.hinge_model_name, Number(r.hinge_count) * q);
    // item comprado entra mesmo sem qtd cadastrada (28/11, Matt: "tem uma trash e não mostrou como acessório")
    if (r.purchased_item_name) add(spec.comprados, r.purchased_item_name, Number(r.purchased_item_qty) > 0 ? r.purchased_item_qty : 1, r.purchased_item_unit || 'un');
    (r.lift_kit || []).forEach((k) => { if (k) add(spec.comprados, k.purchased_item_name || k.code, Number(k.qty) || 1, k.unit || 'un'); });
    if (r.support_purchased_item_name && Number(r.support_purchased_item_qty) > 0) add(spec.comprados, r.support_purchased_item_name, r.support_purchased_item_qty, 'un');
    if (r.drawer_model) add(spec.gavetas, r.drawer_model, q);
    if (Array.isArray(r.breakdown)) anda(r.breakdown, q);
    if (Array.isArray(r.children)) anda(r.children, q);
    // módulo dentro de módulo (Construtor: Trash, Spice…) vem em child_breakdown
    if (Array.isArray(r.child_breakdown)) anda(r.child_breakdown, r.is_module ? q : mult);
  });
  (typeof proposalSlotsInOrder === 'function' ? proposalSlotsInOrder() : (projectSlots || [])).forEach((slot) => {
    if (!slot || !slot.module || slot.module.visual_only || slot.module.is_decoration) return;
    const res = slot.result || {};
    anda(res.breakdown, 1);
    (res.hardware || []).forEach((h) => { if (h && h.name) add(spec.ferragem, h.name, h.qty, h.unit || 'un'); });
    Object.keys(slot.colorsByRole || {}).forEach((roleId) => {
      const c = slot.colorsByRole[roleId]; if (!c || !c.name) return;
      const papelCru = (papeis.find((x) => x.id === roleId) || {}).name || '—';
      // nome do papel na língua da tela (30/11: "escritas em português na proposta em inglês")
      const papel = (typeof I18n !== 'undefined' && I18n.role) ? I18n.role(papelCru) : papelCru;
      // ROD = cabide: sai SEMPRE preto fosco no 3D, qualquer cor gravada no papel (30/11, Matt: "o rod é padrão preto matte")
      const ehRod = /^rod$|cabide|varão|varao|hanging/i.test(papelCru);
      // acabamento do cabide escolhido no módulo (12/12, portal-78): preto / cromado / dourado
      const rodAcab = (ehRod && typeof projectRodAcabamentoDoSlot === 'function') ? projectRodAcabamentoDoSlot(slot) : 'black';
      const nomeCor = ehRod ? (typeof projectRodNome === 'function' ? projectRodNome(rodAcab) : proposalTrNome('Matte black')) : c.name;
      const k = papel + '|' + nomeCor;
      if (coresVistas[k]) return; coresVistas[k] = 1;
      spec.cores.push(ehRod
        ? { papel, nome: nomeCor, hex: (typeof projectRodHex === 'function' ? projectRodHex(rodAcab) : '#1f1f1f'), tex: (typeof projectRodFoto === 'function' ? projectRodFoto(rodAcab) : null), vidro: false, metal: false }
        : { papel, nome: (typeof I18n !== 'undefined' && I18n.nome ? I18n.nome(c.name) : c.name), hex: c.swatch_hex || null, tex: c.texture_url || null, vidro: c.render_kind === 'vidro', metal: c.render_kind === 'metal' });
    });
  });
  // cabide sem papel Rod no módulo (Construtor): entra pelo acabamento do módulo
  if (typeof projectSlotTemCabide === 'function' && typeof projectRodNome === 'function') {
    const papelRod = (typeof I18n !== 'undefined' && I18n.role) ? I18n.role('Rod') : 'Rod';
    (typeof proposalSlotsInOrder === 'function' ? proposalSlotsInOrder() : (projectSlots || [])).forEach((slot) => {
      if (!slot || !projectSlotTemCabide(slot)) return;
      const a = projectRodAcabamentoDoSlot(slot), nome = projectRodNome(a);
      if (spec.cores.some((x) => x.nome === nome && /rod|cabide|barra|closet/i.test(String(x.papel)))) return;
      spec.cores.push({ papel: papelRod, nome, hex: projectRodHex(a), tex: projectRodFoto(a), vidro: false, metal: false });
    });
  }
  spec.cores.sort((a, b) => String(a.papel).localeCompare(String(b.papel)));
  // CAIXOTE DAS GAVETAS (12/12, Matt: "render só do corpo da gaveta na cor certa
  // dela, dizendo que é standard com a cor escolhida") — por módulo: modelo
  // (Standard = fabricado; Dovetail = comprado) + cor das chapas do caixote
  // (papel da peça, com a troca por peça) + quantidade de gavetas.
  spec.caixotes = [];
  try {
    const porChave = {};
    const padrao = ((typeof projectDrawerModelsCache !== 'undefined' && projectDrawerModelsCache) || []).find((m) => !m.child_module_id);
    (typeof proposalSlotsInOrder === 'function' ? proposalSlotsInOrder() : (projectSlots || [])).forEach((slot) => {
      if (!slot || !slot.module || slot.module.visual_only || slot.module.is_decoration) return;
      if (typeof isDrawerBodyRow !== 'function') return;
      const modelo = (typeof projectSlotDrawerModel === 'function') ? projectSlotDrawerModel(slot) : null;
      // mesmas listas que decidem o seletor "Modelo de gaveta" (projectSlotHasDrawerBody):
      // as peças do catálogo e as do Construtor (layoutPieces)
      const pecas = [].concat(slot.pieces || [], slot.layoutPieces || []);
      const removidas = new Set((slot.removedPieceIds || []).map(String));
      const corDaPeca = (p) => {
        const ov = slot.pieceColorOverrides && slot.pieceColorOverrides[p.id];
        return (ov && ov[p.color_role_id]) || (slot.colorsByRole && slot.colorsByRole[p.color_role_id]) || null;
      };
      (function anda(lista, mult) {
        (lista || []).forEach((p) => {
          if (!p || !p.is_module || removidas.has(String(p.id))) return;
          const qv = (slot.shelfQuantities && slot.shelfQuantities[p.id] != null) ? slot.shelfQuantities[p.id] : p.quantity;
          const q = mult * (Number(qv) > 0 ? Number(qv) : 1);
          if (isDrawerBodyRow(p) || p._drawerModelSwap) {
            const folha = (p.child_pieces || []).find((c) => c && !c.is_module && c.color_role_id && !(typeof isDrawerNonBodyChild === 'function' && isDrawerNonBodyChild(c)));
            const cor = modelo ? null : (folha ? corDaPeca(folha) : null);
            const nomeModelo = modelo ? modelo.name : ((padrao && padrao.name) || 'Standard');
            const k = nomeModelo + '|' + (cor ? cor.id : '');
            if (!porChave[k]) {
              porChave[k] = { modelo: nomeModelo, dovetail: !!modelo, qty: 0,
                cor: cor ? { nome: (typeof I18n !== 'undefined' && I18n.nome ? I18n.nome(cor.name) : cor.name), hex: cor.swatch_hex || null, tex: cor.texture_url || null } : null };
              spec.caixotes.push(porChave[k]);
            }
            porChave[k].qty += q;
            return;
          }
          anda(p.child_pieces, q);
        });
      })(pecas, 1);
    });
  } catch (e) { console.warn('[especificação] caixotes', e); }
  // FOTO DOS PUXADORES (28/11, Matt: "carrega a foto dos puxadores na proposta
  // também"): casa o item comprado com o modelo de puxador pelo nome (lista do
  // seletor, projectHandleModels) → assets/handles/<código>.jpg
  spec.fotos = {};
  try {
    const modelos = (typeof projectHandleModels === 'function') ? projectHandleModels() : [];
    Object.keys(spec.comprados).forEach((nome) => {
      const m = modelos.find((x) => x && String(x.name || '').trim().toLowerCase() === String(nome).trim().toLowerCase());
      if (!m) return;
      spec.fotos[nome] = m.code ? 'assets/handles/' + m.code + '.jpg' : ((typeof projectHandleFotoUrl === 'function' && projectHandleFotoUrl(m)) || null);
    });
  } catch (e) { /* sem fotos: segue em texto */ }
  // ITENS CADASTRADOS EM PORTUGUÊS (30/11): troca o nome na hora de mostrar,
  // na língua da tela (o cadastro continua como está — é o que a fábrica usa)
  ['comprados', 'ferragem', 'dobradicas', 'gavetas', 'fotos'].forEach((campo) => {
    const velho = spec[campo] || {}, novo = {};
    Object.keys(velho).forEach((k) => {
      const t = proposalTrNome(k);
      if (novo[t] && typeof novo[t] === 'object' && typeof velho[k] === 'object') novo[t].qty += velho[k].qty;
      else novo[t] = velho[k];
    });
    spec[campo] = novo;
  });
  return spec;
}
// Tradução de nomes de itens cadastrados em português (só exibição).
// pt = devolve como está. Item novo em português = 1 linha a mais aqui.
const PROPOSAL_NOMES_TR = [
  [/^Matte black$/i, { pt: 'Preto fosco', en: 'Matte black', es: 'Negro mate' }],
  [/^Cabide \(metro\)$/i, { en: 'Closet rod (per meter)', es: 'Barra de colgar (por metro)' }],
  [/^Suporte central p\/ cabide oval/i, { en: 'Center support for oval closet rod', es: 'Soporte central para barra oval' }],
  [/^Kit suporte cabide/i, { en: 'Closet rod support kit', es: 'Kit de soportes de barra' }],
  [/^Suporte de prateleira VB/i, { en: 'Shelf support pin (VB)', es: 'Soporte de estante (VB)' }],
  [/^Suporte em L p\/ cabide oval/i, { en: 'L bracket for oval closet rod (90° corner)', es: 'Soporte en L para barra oval (esquina 90°)' }],
  [/^Pino minifix/i, { en: 'Minifix bolt', es: 'Perno minifix' }],
  [/^Tambor minifix/i, { en: 'Minifix cam', es: 'Excéntrica minifix' }],
  [/^Cavilha 8 ?mm/i, { en: '8 mm wood dowel', es: 'Tarugo de madera 8 mm' }],
  [/^Cavilha/i, { en: 'Wood dowel', es: 'Tarugo de madera' }],
  [/^Dobradiça 165°/i, { en: '165° soft-close hinge', es: 'Bisagra 165° cierre suave' }],
  [/^Dobradiça 135°/i, { en: '135° soft-close hinge (45° corner)', es: 'Bisagra 135° cierre suave (esquina 45°)' }],
  [/^Dobradiça/i, { en: 'Hinge', es: 'Bisagra' }],
  [/^Pé plástico|^Pés plásticos/i, { en: 'Plastic leg', es: 'Pata plástica' }],
  [/^Puxador/i, { en: 'Handle', es: 'Tirador' }]
];
function proposalTrNome(nome) {
  const lg = (typeof I18n !== 'undefined' && I18n.getLanguage) ? I18n.getLanguage() : 'en';
  let s = String(nome || '');
  // cabide/suporte cromado ou dourado (12/12, migration 410): traduz o nome base
  // e devolve o acabamento no fim ("Closet rod (per meter) — gold")
  const acab = s.match(/^(.*\S)\s+(cromado|dourado)$/i);
  if (acab && /cabide|suporte/i.test(acab[1])) {
    const fin = { cromado: { pt: 'cromado', en: 'chrome', es: 'cromado' }, dourado: { pt: 'dourado', en: 'gold', es: 'dorado' } }[acab[2].toLowerCase()];
    return proposalTrNome(acab[1]) + (lg === 'pt' ? ' ' : ' — ') + (fin[lg] || fin.en);
  }
  // "Rovero — alça 160 mm black": só a palavra em português do meio
  if (lg !== 'pt') s = s.replace(/\balça\b/gi, lg === 'es' ? 'asa' : 'bar pull').replace(/\bpreto\b/gi, lg === 'es' ? 'negro' : 'black').replace(/\bdourado\b/gi, lg === 'es' ? 'dorado' : 'gold');
  for (const [re, t] of PROPOSAL_NOMES_TR) {
    if (re.test(s)) return t[lg] || (lg === 'pt' ? s : s);
  }
  // o resto passa pelo tradutor geral dos nomes do cadastro (i18n.js)
  return (typeof I18n !== 'undefined' && I18n.nome) ? I18n.nome(s, lg) : s;
}
// Foto → dataURL (jsPDF só desenha imagem carregada). Falhou = sem foto.
async function proposalFotoDataUrl(url) {
  if (!url) return null;
  if (String(url).startsWith('data:')) return url;
  try {
    const r = await fetch(url, { cache: 'force-cache' });
    if (!r.ok) return null;
    const b = await r.blob();
    return await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => ok(null); fr.readAsDataURL(b); });
  } catch (e) { return null; }
}
// Textura da cor (EGGER etc.) → recorte quadrado JPEG pequeno pro cartão da
// especificação (28/11, Matt: "não subiu as cores nos quadrinhos" — o
// swatch_hex dessas cores é cinza; a cor de verdade está na textura).
async function proposalTexturaDataUrl(url) {
  if (!url) return null;
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const lado = Math.min(img.naturalWidth, img.naturalHeight); if (!lado) return null;
    const cv = document.createElement('canvas'); cv.width = cv.height = 240;
    cv.getContext('2d').drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, 240, 240);
    return cv.toDataURL('image/jpeg', 0.85);
  } catch (e) { return null; }
}
// ============================================================================
// QR DO 3D NA ESPECIFICAÇÃO TÉCNICA (29/12, Matt: "bota um QR Code mostrando o
// 3D View, a pessoa entrar para olhar o 3D View... sem pesar muito").
// Mesmo link público do "Ver em 3D" (generateOrGetView3DLink, portal-09): só
// olhar, sem login, sem validade. O QR sai em VETOR (retângulos), não em
// imagem. Qualquer falha = a folha sai como antes, sem QR.
// ============================================================================
function proposalLoadQrLib() {
  if (typeof window.qrcode === 'function') return Promise.resolve();
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'erp/js/vendor/qrcode.js'; // a mesma lib MIT da etiqueta do ERP
    s.onload = ok; s.onerror = () => no(new Error('qrcode.js'));
    document.head.appendChild(s);
  });
}
async function proposalQr3D(row) {
  try {
    if (!row || !row.id || typeof generateOrGetView3DLink !== 'function') return null;
    await proposalLoadQrLib();
    // o código JÁ gravado sempre vale: a linha da lista pode vir sem ele, e
    // gerar outro por cima mataria o link e o QR já entregues ao cliente
    const { data, error } = await supabaseClient.from('user_projects').select('id, view3d_code, view3d_expires_at').eq('id', row.id).single();
    if (error || !data) throw (error || new Error('projeto'));
    const u = new URL((await generateOrGetView3DLink(data)).link);
    // o 3D abre no mesmo idioma em que a proposta está saindo
    try { u.searchParams.set('lang', I18n.getLanguage()); } catch (e) { /* idioma do aparelho */ }
    const link = u.toString();
    const q = window.qrcode(0, 'M'); q.addData(link); q.make();
    const n = q.getModuleCount(), mods = [];
    for (let r = 0; r < n; r++) { mods.push([]); for (let c = 0; c < n; c++) mods[r].push(q.isDark(r, c)); }
    return { link, mods };
  } catch (e) { console.warn('[proposta] sem QR do 3D:', e && e.message ? e.message : e); return null; }
}
function proposalDrawQr(doc, mods, x, y, lado) {
  const n = mods.length, m = lado / n;
  doc.setFillColor(0, 0, 0);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!mods[r][c]) continue;
      let fim = c; while (fim + 1 < n && mods[r][fim + 1]) fim++;
      doc.rect(x + c * m, y + r * m, (fim - c + 1) * m, m + 0.02, 'F'); // 0,02: sem risco branco entre as linhas
      c = fim;
    }
  }
}
const PROPOSAL_SPEC_TXT = {
  pt: { titulo: 'Especificação técnica', qr_tit: 'Ver o projeto em 3D', qr_txt: 'Aponte a câmera do celular ou clique aqui', cores: 'Cores e acabamentos', material: 'Material e construção', ferr: 'Ferragens', acess: 'Puxadores e acessórios', pux: 'Puxadores', acc: 'Acessórios', fix: 'Fixação',
    chapa: 'Chapa', chapa_v: 'TFL particleboard EGGER 3/4" (19 mm) — CARB2 compliant (TSCA Title VI)', fita: 'Fita de borda', fita_v: 'PVC 1 mm, aplicada em todas as bordas (inclusive as que não aparecem), selando o substrato',
    caixa: 'Caixa', caixa_v: 'Estrutura em 3/4" (19 mm) com fundo estrutural em 3/4"', fix_v: 'Sistema de fixação com minifix e cavilhas',
    corr: 'Corrediças', corr_v: 'Corrediça oculta (undermount) Häfele, extração total, amortecimento soft close integrado, aço galvanizado — capacidade de carga 35 kg (75 lb) por par', dob: 'Dobradiças', gav: 'Gavetas', pares: 'pares', un: 'un', m: 'm', nenhum: 'Nenhum item neste projeto.', vidro: 'vidro', metal: 'alumínio',
    pv: 'Porta de vidro', pv_v: 'Perfil de alumínio anodizado {perfil} com vidro 1/8" (3 mm) {vidro}', p_black: 'preto', p_champ: 'champagne', v_inc: 'incolor', v_brz: 'bronze', v_fum: 'fumê' },
  en: { titulo: 'Technical specification', qr_tit: 'View this project in 3D', qr_txt: 'Scan with your phone camera or click here', cores: 'Colors and finishes', material: 'Material and construction', ferr: 'Hardware', acess: 'Handles and accessories', pux: 'Handles', acc: 'Accessories', fix: 'Assembly',
    chapa: 'Panels', chapa_v: 'TFL particleboard EGGER 3/4" (19 mm) — CARB2 compliant (TSCA Title VI)', fita: 'Edge banding', fita_v: '1 mm PVC, applied on all edges (including non-visible ones), sealing the substrate',
    caixa: 'Cabinet box', caixa_v: '3/4" (19 mm) structure with 3/4" structural back', fix_v: 'Minifix cam-lock and dowel assembly system',
    corr: 'Drawer slides', corr_v: 'Häfele concealed undermount slide, full extension, integrated soft close, galvanized steel — load capacity 35 kg (75 lb) per pair', dob: 'Hinges', gav: 'Drawers', pares: 'pairs', un: 'pcs', m: 'm', nenhum: 'No items in this project.', vidro: 'glass', metal: 'aluminum',
    pv: 'Glass doors', pv_v: '{perfil} anodized aluminum frame with 1/8" (3 mm) {vidro} glass', p_black: 'Black', p_champ: 'Champagne', v_inc: 'clear', v_brz: 'bronze', v_fum: 'smoked' },
  es: { titulo: 'Especificación técnica', qr_tit: 'Ver el proyecto en 3D', qr_txt: 'Escanee con la cámara del celular o haga clic aquí', cores: 'Colores y acabados', material: 'Material y construcción', ferr: 'Herrajes', acess: 'Tiradores y accesorios', pux: 'Tiradores', acc: 'Accesorios', fix: 'Fijación',
    chapa: 'Tablero', chapa_v: 'TFL particleboard EGGER 3/4" (19 mm) — CARB2 compliant (TSCA Title VI)', fita: 'Canto', fita_v: 'PVC 1 mm, aplicado en todos los cantos (incluso los no visibles), sellando el sustrato',
    caixa: 'Caja', caixa_v: 'Estructura en 3/4" (19 mm) con fondo estructural de 3/4"', fix_v: 'Sistema de fijación con minifix y tarugos',
    corr: 'Correderas', corr_v: 'Corredera oculta (undermount) Häfele, extracción total, cierre suave integrado, acero galvanizado — capacidad de carga 35 kg (75 lb) por par', dob: 'Bisagras', gav: 'Cajones', pares: 'pares', un: 'un', m: 'm', nenhum: 'Ningún ítem en este proyecto.', vidro: 'vidrio', metal: 'aluminio',
    pv: 'Puertas de vidrio', pv_v: 'Perfil de aluminio anodizado {perfil} con vidrio 1/8" (3 mm) {vidro}', p_black: 'negro', p_champ: 'champagne', v_inc: 'incoloro', v_brz: 'bronce', v_fum: 'ahumado' }
};

async function generateClientProposalPDF(folderName, rows, statusEl, opts) {
  // opts (28/11, portal-55): manuais = { projectId: valor }, retornaBlob = devolve o PDF sem baixar
  opts = opts || {};
  let blobSaida = null;
  if (clientProposalRunning || !rows || !rows.length) return null;
  if (typeof window.jspdf === 'undefined') { alert(I18n.t('pdf.not_available')); return; }
  if (projectSlots.length && projectDirty && !confirm(I18n.t('proposal.client_confirm_unsaved'))) return;
  clientProposalRunning = true;
  const say = (msg) => { if (statusEl) statusEl.textContent = msg || ''; };
  const abertoAntes = loadedProjectFavorite && loadedProjectFavorite.id ? loadedProjectFavorite.id : null;
  // 28/11 (Matt: "saiu da tela onde eu tava… abriu um projeto vazio"): lembra a aba e a rolagem pra voltar nelas no fim
  const abaAntesBtn = document.querySelector('#po-sidebar .portal-tab-btn.active');
  const abaAntes = abaAntesBtn ? abaAntesBtn.dataset.tab : null;
  const rolagemAntes = window.scrollY || 0;
  const lista = rows.slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true }));
  const projects = [];
  try {
    for (let i = 0; i < lista.length; i++) {
      const row = lista[i];
      say(I18n.t('proposal.client_progress', { i: i + 1, n: lista.length, name: row.name || '' }));
      await restoreFavoriteProject(row, false);
      // mesmo preço do modal $ Orçamento: reprecifica antes (o slot.result
      // pode estar velho — calculado antes do catálogo de furação chegar)
      try { if (typeof ensureProjectDrillingCatalog === 'function') await ensureProjectDrillingCatalog(); if (typeof repriceAllProjectSlots === 'function') repriceAllProjectSlots(); } catch (e) { /* segue com o preço que tem */ }
      // desenhos do plano técnico: espera a cena 3D do projeto recém-aberto
      try { if (typeof trkWaitProjectScene === 'function') await trkWaitProjectScene(); } catch (e) { /* ok */ }
      const techDrawings = await proposalTechDrawingsSafe();
      const items = [];
      for (const slot of proposalSlotsInOrder()) {
        if (slot.module && slot.module.visual_only) continue;
        items.push(await buildProposalItemFromSlot(slot));
      }
      // deixa o card de Meus projetos com o MESMO valor da proposta
      try {
        const vivo = items.reduce((acc, it) => acc + Number(it.total_price || 0), 0);
        if (row.id && vivo > 0) await supabaseClient.from('user_projects').update({ cached_value_usd: vivo, cached_value_at: new Date().toISOString() }).eq('id', row.id).is('frozen_order_id', null);
      } catch (e) { /* só conveniência */ }
      let photos = [];
      let refs = [];
      try {
        const { data } = await supabaseClient.from('project_photoreal_photos').select('*')
          .eq('project_id', row.id).order('created_at', { ascending: false });
        photos = (window.LegnoAcervo ? window.LegnoAcervo.ordena(data || []) : (data || [])).map((p) => p.image_url).filter(Boolean);
      } catch (e) { /* tabela ausente: segue sem */ }
      try {
        const { data } = await supabaseClient.from('project_reference_images').select('image_url, label, kind, sort_order, created_at')
          .eq('project_id', row.id).order('sort_order', { ascending: true }).order('created_at', { ascending: true });
        refs = (data || []).map((r) => ({ url: r.image_url, label: r.label || '', kind: r.kind || '' }));
      } catch (e) { /* tabela ausente: segue sem */ }
      projects.push({
        order: {
          po_name: row.name || null,
          client_name: null,
          submitted_at: null,
          wall_shape: projectWallShape,
          wall_widths_mm: (projectWallWidthsMm || []).slice(),
          wall_segments: projectWallSegments.length ? JSON.parse(JSON.stringify(projectWallSegments)) : null,
          project_photoreal_url: row.ai_preview_url || null,
          project_photoreal_urls: photos,
          project_reference_urls: refs,
          project_thumbnail_data_url: row.thumbnail_data_url || null,
          tech_drawings: techDrawings
        },
        items,
        spec: await (async () => {
          try {
            const sp = proposalSpecDoProjeto();
            sp.qr3d = await proposalQr3D(row);
            sp.fotosData = {};
            for (const nome of Object.keys(sp.fotos || {})) { const d = await proposalFotoDataUrl(sp.fotos[nome]); if (d) sp.fotosData[nome] = d; }
            for (const c of (sp.cores || [])) { if (c.tex) c.texData = await proposalTexturaDataUrl(c.tex); }
            // ícone do caixote (12/12, igual ao plano técnico — ptIconeCaixote, portal-14)
            for (const g of (sp.caixotes || [])) {
              try {
                if (g.dovetail) g.icone = (typeof DRAWER_MODEL_FOTOS !== 'undefined' && DRAWER_MODEL_FOTOS.dovetail) || null;
                else if (typeof ptIconeCaixote === 'function') g.icone = await ptIconeCaixote(g.cor && g.cor.hex, (g.cor && g.cor.tex) ? await proposalTexturaDataUrl(g.cor.tex) : null);
              } catch (e) { g.icone = null; }
            }
            return sp;
          } catch (e) { console.warn('[proposta] especificação', e); return null; }
        })(),
        manual: (opts.manuais && Number(opts.manuais[row.id]) > 0) ? Number(opts.manuais[row.id]) : null
      });
    }
    say(I18n.t('proposal.generating'));
    const capa = { po_name: folderName, client_name: opts.cliente || folderName, submitted_at: null };
    blobSaida = (await generateOrderProposalPDF(capa, [], projects, { retornaBlob: !!opts.retornaBlob, validadeDias: opts.validadeDias })) || (opts.retornaBlob ? null : true); // true = baixou
  } catch (err) {
    console.error('[proposta do cliente]', err);
    alert((err && err.message) || String(err));
  } finally {
    // devolve o editor como estava
    try {
      if (abertoAntes) {
        const { data } = await supabaseClient.from('user_projects').select('*').eq('id', abertoAntes).single();
        if (data) await restoreFavoriteProject(data, true);
      } else {
        projectSlots = [];
        resetProject();
      }
    } catch (e) { console.error('[proposta do cliente] reabrir:', e); }
    try {
      if (abaAntes && abaAntes !== 'po-tab-projects') {
        const volta = document.querySelector('#po-sidebar .portal-tab-btn[data-tab="' + abaAntes + '"]');
        if (volta) volta.click();
      }
      setTimeout(() => window.scrollTo(0, rolagemAntes), 60);
    } catch (e) { /* ok */ }
    clientProposalRunning = false;
    say('');
    if (typeof loadProjectFavoritesList === 'function') loadProjectFavoritesList(); // cards com o valor atualizado
  }
  return blobSaida;
}
