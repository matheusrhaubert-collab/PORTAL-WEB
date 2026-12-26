// Histórico de versões do portal — alimenta o selo de versão e o modal
// "Novidades" (js/version-news.js). Pedido do Matt, 2026-09-07: "do lado da
// versao quero um botao curiosidade ou news, que mostre o historico de
// melhorias de cada versao. tipo v1.001 data da versao. v1.002 -data e o que
// foi melhoraqdo em topicos. pode salvar isso pra usuario saber o que
// melhorou desde a versao que ele estava usando."
//
// Arquivo puro (sem DOM, sem banco) — só dados, igual layout-engine.js no
// espírito. Ordem: MAIS NOVA PRIMEIRO (índice 0 = versão atual, é o que vira
// o número do selo).
//
// TRADUZIDO (2026-09-07, mesmo dia — Matt: "informacoes da atualizacao em
// portungues e meu cadastro esta ingles"). Antes "items" era um array só,
// sempre em português, com um comentário dizendo de propósito que isso NÃO
// passava pelo dicionário de js/i18n.js (raciocínio: era "conteúdo pro
// cliente ler", igual nome de módulo de catálogo) — mas o Matt deixou claro
// que o modal de Novidades É interface, não dado de catálogo: ele espera ler
// no idioma da conta dele, igual o resto da tela. Agora "items" é um objeto
// {pt, en, es} — cada versão nova precisa escrever as 3 (ver passo 3 abaixo).
// version-news.js escolhe o array certo pelo idioma atual (I18n.getLanguage()),
// caindo pro pt se faltar alguma tradução numa versão antiga.
//
// Pra lançar uma versão nova:
//   1. Copia o bloco de baixo, cola no TOPO do array (antes do de 2026-09-07).
//   2. Troca version/date pros novos.
//   3. Lista o que mudou em items.pt — frases curtas, em português — E
//      TRADUZ pra items.en/items.es também (não é interface fixa como o
//      resto de js/i18n.js, mas o cliente lê isso na tela dele, então
//      precisa acompanhar o idioma escolhido).
// Não precisa mexer em mais nada: o número do selo (#po-version-badge) e a
// bolinha de "tem novidade" atualizam sozinhos a partir do item [0] daqui.
window.LEGNO_CHANGELOG = [
  {
    version: '1.013',
    date: '2026-12-25',
    items: {
      pt: [
        "COZINHAS NOVAS: linha Custom Kitchens com mais de 30 módulos (Base, Wall, Tall, Display Cabinets, Trash e Spice), com o interior todo editável no Construtor de Armário.",
        "CLOSETS NOVOS: closets sem fundo, guarda-roupas com porta ou gaveta, ilhas de closet e closet com prateleiras inclinadas.",
        "QUARTO E ESCRITÓRIO: cômodas, criados-mudos (até 36\" de largura), penteadeiras e a família nova Office, com mesas, armários e estantes.",
        "VANITIES: gabinetes de banheiro suspensos e de piso sob medida, com porta, gavetas ou pia, além de aéreo com prateleiras de vidro e torre alta.",
        "Closet de canto 90°: clique no lápis pra subir, descer, tirar ou incluir prateleiras e cabides vendo as duas paredes de frente. Agora a partir de 20\" × 20\".",
        "Porta Shaker Panel: moldura shaker com painel de 1/4\" em White Classic, Fog Grey, Cashemere e Vicenza. Vale também pra frente de gaveta.",
        "Painéis novos: Painel 1 1/2\" e Melamine Countertop de 1 1/8\" em mármore branco, que já entra com o espelho de trás (backsplash).",
        "Cabide preto, cromado ou dourado, com os suportes na mesma cor. A escolha aparece no 3D, na proposta e no plano técnico.",
        "Construtor de Armário: prateleira de vidro, divisão de vão sem peça, gaveta interna que abre sem bater na porta e guias que alinham com o móvel vizinho.",
        "Móveis com 2 ou 3 colunas só de gavetas usam uma lateral interna única, com 4 mm entre as frentes.",
        "Mais firmeza: móveis com rodapé de 3\" ganharam também um rodapé atrás, embaixo da base. O tampo dos móveis ficou 1 mm maior de cada lado.",
        "FERRAGENS EM 3D: dobradiça e corrediça Häfele Matrix redesenhadas a partir das medidas do fabricante. A dobradiça se articula com a porta e a corrediça abre em 2 etapas.",
        "Ver por baixo: a câmera do 3D agora desce abaixo do piso, e o piso some pra você ver a parte de baixo do móvel.",
        "VERSÃO ESTÚDIO: visual mais bonito no 3D, com sombras, madeira mais fiel e a luz do LED acesa. O botão Luz realista calcula sol, janelas e luz do teto.",
        "DECORAÇÃO NOVA: mais de 400 itens com modelos novos e escolha de cor, entre eles janelas com persiana, quadros, espelhos, louças, itens de closet, Natal, pets e linha retrô. A janela abre o vão na parede sozinha.",
        "Minhas texturas: envie a sua imagem e use em piso, parede, bancada, bloco de pedra, TV ou quadro. Ela não vale pra peças fabricadas.",
        "Painel de modelos e cores novo: porta, gaveta, puxador e cores numa lista só, por módulo ou pra todos. Com vários módulos selecionados, a troca vale pra todos eles.",
        "Editor de paredes: parede inclinada, vista de frente com medidas clicáveis, prévia em 3D, zoom na planta e piso que pode ser esticado.",
        "Tamponamento com 4 opções: painel 3/4\", filler 3\", painel 1 1/2\" e filler de borda. Tampo comprido é dividido em peças sozinho.",
        "Mover com precisão: segure X, Y ou Z pra andar num eixo só, também em componentes; com Shift o movimento fica fino. Botão Centralizar no painel de posição e colisão também ao esticar pela seta.",
        "Modo PROMOB (opcional, na tela de Atalhos): use o teclado e o mouse do jeito que você já conhece do Promob.",
        "PLANO TÉCNICO: os móveis que se tocam saem juntos, em blocos vistos de frente, com capa nova, especificação numa página só, gavetas e caixotes desenhados e nomes no idioma escolhido.",
        "Cotas e régua agora saem no Print. As portas que você deixa abertas no 3D também saem abertas no render realista.",
        "PDF pela IA mais fiel: em plantas com desenho vetorial, as paredes saem das linhas do próprio arquivo. PDFs de closet com paredes numeradas também são entendidos.",
        "LED: clique na peça direto no 3D da janela pra escolher onde ele vai. A janela mostra os metros e as barras de 2 m usadas no projeto.",
        "Segurança na fabricação: a dobradiça desvia sozinha de prateleira ou base fixa, e a porta lift avisa e não entra quando o tamanho ou o peso passa do limite da ferragem.",
        "Valor do projeto: um cálculo só em todas as telas, com aviso quando o valor está desatualizado ou falta preço em algum módulo. Projeto em produção nunca é recalculado.",
        "Painel oversize: painel novo com as duas maiores medidas acima de 1100 mm tem acréscimo de 20%, e o portal avisa na hora.",
        "CENTRAL DE PEDIDOS: uma invoice por pasta, com pagamento total ou 50/50 na mesma invoice. O dono da loja gera a invoice, e pago e saldo aparecem conforme o QuickBooks.",
        "Proposta: o botão Salvar guarda cliente, vendedor, validade e idioma. Ver detalhes do cliente mostra o histórico das propostas enviadas.",
        "VÍDEOS TUTORIAIS com narração em português, inglês e espanhol, em Ajuda: paredes, conectar móveis, closets, Construtor, LED, render com IA, réguas, Mac com touchpad e mais."
      ],
      en: [
        "NEW KITCHENS: Custom Kitchens line with more than 30 cabinets (Base, Wall, Tall, Display Cabinets, Trash and Spice), with an interior you can fully edit in the Cabinet Builder.",
        "NEW CLOSETS: closets without a back, wardrobes with doors or drawers, closet islands and a closet with slanted shelves.",
        "BEDROOM AND OFFICE: dressers, nightstands (up to 36\" wide), makeup vanities and the new Office family, with desks, cabinets and bookcases.",
        "VANITIES: custom floating and floor-standing bathroom cabinets with doors, drawers or sink, plus a wall cabinet with glass shelves and a tall cabinet.",
        "90° corner closet: click the pencil to raise, lower, remove or add shelves and rods while seeing both walls from the front. Now starting at 20\" × 20\".",
        "Shaker Panel door: shaker frame with a 1/4\" panel in White Classic, Fog Grey, Cashemere and Vicenza. Also available for drawer fronts.",
        "New panels: 1 1/2\" Panel and 1 1/8\" Melamine Countertop in white marble, which already comes with its backsplash.",
        "Closet rod in black, chrome or gold, with matching supports. Your choice shows in 3D, in the proposal and in the technical plan.",
        "Cabinet Builder: glass shelf, space division without a part, inner drawer that opens clear of the door, and guides that line up with the neighboring cabinet.",
        "Furniture with 2 or 3 drawer-only columns now uses a single inner partition, with 4 mm between fronts.",
        "Sturdier: furniture with a 3\" toe kick now also has a rear toe kick under the base. Furniture tops are now 1 mm larger on each side.",
        "3D HARDWARE: hinge and Häfele Matrix slide redrawn from the manufacturer's dimensions. The hinge moves with the door and the slide opens in 2 stages.",
        "View from below: the 3D camera now goes under the floor, and the floor disappears so you can see the underside of the furniture.",
        "STUDIO MODE: a nicer 3D look, with shadows, truer wood colors and the LED lights on. The Realistic light button calculates sun, windows and ceiling light.",
        "NEW DECORATION: more than 400 items with new models and color choices, including windows with blinds, wall art, mirrors, dishes, closet items, Christmas, pets and a retro line. Windows cut their own opening in the wall.",
        "My textures: upload your own image and use it on floors, walls, countertops, stone blocks, TVs or pictures. Not available for manufactured parts.",
        "New models and colors panel: door, drawer, handle and colors in a single list, per cabinet or for all. With several cabinets selected, the change applies to all of them.",
        "Wall editor: sloped walls, front view with clickable dimensions, 3D preview, zoom on the floor plan and a floor you can stretch.",
        "End panels with 4 options: 3/4\" panel, 3\" filler, 1 1/2\" panel and edge filler. Long tops are split into pieces automatically.",
        "Precise moves: hold X, Y or Z to move along one axis, including components; add Shift for fine movement. Center button in the position panel, and collision now works when stretching with the arrows too.",
        "PROMOB mode (optional, in the Shortcuts screen): use the keyboard and mouse the way you already know from Promob.",
        "TECHNICAL PLAN: cabinets that touch are shown together as blocks seen from the front, with a new cover, a one-page specification, drawings of drawers and drawer boxes, and names in the chosen language.",
        "Dimensions and rulers now show in the Print. Doors you leave open in 3D also come out open in the realistic render.",
        "More faithful AI PDF import: for vector floor plans, walls come from the lines in the file itself. Closet PDFs with numbered walls are understood too.",
        "LED: click the part right in the window's 3D view to choose where it goes. The window shows the length and the 2 m bars used in the project.",
        "Built-in checks: hinges move on their own to avoid fixed shelves or bases, and lift doors warn you and are not added when size or weight exceeds the hardware limit.",
        "Project price: a single calculation on every screen, with a warning when the price is outdated or a cabinet has no price. Projects in production are never recalculated.",
        "Oversize panel: a new panel with its two largest dimensions above 1100 mm has a 20% surcharge, and the portal warns you right away.",
        "ORDER CENTER: one invoice per folder, paid in full or 50/50 on the same invoice. The store owner can generate the invoice, and paid and balance amounts follow QuickBooks.",
        "Proposal: the Save button keeps customer, salesperson, validity and language. View customer details shows the history of proposals sent.",
        "TUTORIAL VIDEOS narrated in Portuguese, English and Spanish, under Help: walls, connecting cabinets, closets, Cabinet Builder, LED, AI render, rulers, Mac with touchpad and more."
      ],
      es: [
        "COCINAS NUEVAS: línea Custom Kitchens con más de 30 módulos (Base, Wall, Tall, Display Cabinets, Trash y Spice), con el interior totalmente editable en el Creador de Armarios.",
        "CLÓSETS NUEVOS: clósets sin fondo, roperos con puertas o cajones, islas de clóset y clóset con estantes inclinados.",
        "DORMITORIO Y OFICINA: cómodas, mesas de noche (hasta 36\" de ancho), tocadores y la nueva familia Office, con escritorios, gabinetes y libreros.",
        "VANITIES: muebles de baño suspendidos y de piso a medida, con puerta, cajones o lavabo, además de un aéreo con estantes de vidrio y una torre alta.",
        "Clóset de esquina 90°: haz clic en el lápiz para subir, bajar, quitar o agregar estantes y barras viendo las dos paredes de frente. Ahora desde 20\" × 20\".",
        "Puerta Shaker Panel: marco shaker con panel de 1/4\" en White Classic, Fog Grey, Cashemere y Vicenza. También para frentes de cajón.",
        "Paneles nuevos: Panel de 1 1/2\" y Melamine Countertop de 1 1/8\" en mármol blanco, que ya viene con su backsplash.",
        "Barra de clóset negra, cromada o dorada, con los soportes del mismo color. La elección aparece en el 3D, en la propuesta y en el plano técnico.",
        "Creador de Armarios: estante de vidrio, división de espacio sin pieza, cajón interno que abre sin chocar con la puerta y guías que alinean con el mueble vecino.",
        "Los muebles con 2 o 3 columnas solo de cajones usan una sola lateral interna, con 4 mm entre los frentes.",
        "Más firmeza: los muebles con zócalo de 3\" ahora tienen también un zócalo trasero debajo de la base. La tapa de los muebles quedó 1 mm más grande de cada lado.",
        "HERRAJES EN 3D: bisagra y corredera Häfele Matrix rediseñadas a partir de las medidas del fabricante. La bisagra se articula con la puerta y la corredera abre en 2 etapas.",
        "Ver desde abajo: la cámara del 3D ahora baja por debajo del piso, y el piso desaparece para que veas la parte inferior del mueble.",
        "MODO ESTUDIO: un 3D más bonito, con sombras, madera más fiel y la luz del LED encendida. El botón Luz realista calcula sol, ventanas y luz del techo.",
        "DECORACIÓN NUEVA: más de 400 objetos con modelos nuevos y elección de color, entre ellos ventanas con persiana, cuadros, espejos, vajilla, artículos de clóset, Navidad, mascotas y línea retro. La ventana abre sola el hueco en la pared.",
        "Mis texturas: sube tu propia imagen y úsala en piso, pared, encimera, bloque de piedra, TV o cuadro. No vale para piezas fabricadas.",
        "Panel nuevo de modelos y colores: puerta, cajón, tirador y colores en una sola lista, por módulo o para todos. Con varios módulos seleccionados, el cambio vale para todos.",
        "Editor de paredes: pared inclinada, vista de frente con medidas en las que puedes hacer clic, vista previa en 3D, zoom en la planta y piso que se puede estirar.",
        "Paneles de terminación con 4 opciones: panel 3/4\", filler 3\", panel 1 1/2\" y filler de borde. Las tapas largas se dividen solas en piezas.",
        "Mover con precisión: mantén X, Y o Z para moverte en un solo eje, también en componentes; con Shift el movimiento es fino. Botón Centrar en el panel de posición y colisión también al estirar con la flecha.",
        "Modo PROMOB (opcional, en la pantalla de Atajos): usa el teclado y el mouse como ya los conoces de Promob.",
        "PLANO TÉCNICO: los muebles que se tocan salen juntos, en bloques vistos de frente, con portada nueva, especificación en una sola página, cajones dibujados y nombres en el idioma elegido.",
        "Las cotas y la regla ahora salen en el Print. Las puertas que dejas abiertas en el 3D también salen abiertas en el render realista.",
        "Importación de PDF con IA más fiel: en plantas vectoriales, las paredes salen de las líneas del propio archivo. También entiende los PDF de clósets con paredes numeradas.",
        "LED: haz clic en la pieza directamente en el 3D de la ventana para elegir dónde va. La ventana muestra los metros y las barras de 2 m usadas en el proyecto.",
        "Seguridad en la fabricación: la bisagra se desplaza sola para evitar estantes o bases fijas, y la puerta lift avisa y no entra cuando el tamaño o el peso supera el límite del herraje.",
        "Valor del proyecto: un solo cálculo en todas las pantallas, con aviso cuando el valor está desactualizado o falta precio en algún módulo. Un proyecto en producción nunca se recalcula.",
        "Panel oversize: un panel nuevo con sus dos medidas mayores por encima de 1100 mm tiene un recargo del 20%, y el portal avisa al momento.",
        "CENTRAL DE PEDIDOS: una factura por carpeta, con pago total o 50/50 en la misma factura. El dueño de la tienda genera la factura, y lo pagado y el saldo aparecen según QuickBooks.",
        "Propuesta: el botón Guardar conserva cliente, vendedor, validez e idioma. Ver detalles del cliente muestra el historial de las propuestas enviadas.",
        "VIDEOS TUTORIALES narrados en portugués, inglés y español, en Ayuda: paredes, conectar muebles, clósets, Creador de Armarios, LED, render con IA, reglas, Mac con touchpad y más."
      ]
    }
  },
  {
    version: '1.012',
    date: '2026-11-29',
    items: {
      pt: [
        "ÍMÃ: módulo ou painel solto no chão agora se aproxima e se encaixa no vizinho — encosta lado com lado e alinha frente, fundo e pontas. Novo botão Ímã na barra (ao lado do Colisão) liga e desliga todos os ímãs.",
        "Copiar e colar GRUPO: com o grupo (ou vários módulos) selecionado, Ctrl+C e Ctrl+V colam o conjunto inteiro onde está o mouse, mantendo a posição de cada peça. Grupo salvo vira um grupo novo \"(cópia)\".",
        "Grupo editável como composição de fábrica: grupo selecionado ganha setas pra esticar largura, altura e profundidade do conjunto inteiro. Peças de medida fixa (ex.: painel de 19 mm) ficam iguais, o resto estica, sempre dentro do mínimo e máximo de cada peça. Vale pra grupos vindos dos Favoritos.",
        "Medidas do grupo no painel da direita: largura, altura e profundidade do conjunto, com a faixa possível embaixo. Digite (aceita fração e conta, ex.: +10) e o grupo se ajusta.",
        "Decoração em 3D: 148 itens novos na família Decoration — eletrodomésticos, banheiro, lavanderia, sala, jantar, quarto, escritório, tapetes, luminárias, acessórios e plantas. Sofás e poltronas em tecido bege ou cinza; eletrodomésticos em inox, preto fosco ou branco.",
        "Decoração nunca entra no pedido, no orçamento, na proposta nem no plano técnico — serve só pra apresentar o ambiente.",
        "Render com IA: caixa pra pedir uma mudança (ex.: \"troca o piso por madeira clara\") e refazer só aquilo. Porta lisa continua lisa e vidro continua vidro.",
        "Foto realista: paredes com a altura de cada uma, portas e janelas recortadas, piso com a textura escolhida, Geometria e LED mais forte.",
        "Bancada: as setas da pedra agora pegam em qualquer ponto da seta, e o backsplash acompanha sempre a largura da pedra, com setas próprias pra esticar e pra mudar a altura.",
        "Trocar a caixa de EGGER pra plywood não faz mais a porta ou a frente crescer: as folgas entre portas continuam as mesmas.",
        "Trocar o lado da dobradiça leva o puxador junto pro lado certo (no 3D e na furação).",
        "Central de Pedidos atualiza sozinha depois de renomear, salvar ou gerar render — sem precisar dar F5."
      ],
      en: [
        "MAGNET: a cabinet or panel loose on the floor now snaps to its neighbor — touches side to side and lines up front, back and ends. New Magnet button on the toolbar (next to Collision) turns every magnet on or off.",
        "Copy and paste a GROUP: with the group (or several cabinets) selected, Ctrl+C and Ctrl+V paste the whole set where the mouse is, keeping each piece's position. A saved group becomes a new \"(copy)\" group.",
        "Editable group like a factory composition: a selected group gets arrows to stretch the width, height and depth of the whole set. Fixed-size pieces (e.g. a 19 mm panel) stay the same, the rest stretches, always within each piece's minimum and maximum. Works for groups from Favorites.",
        "Group sizes in the right panel: width, height and depth of the whole set, with the possible range below. Type a value (fractions and math like +10 work) and the group adjusts.",
        "3D decoration: 148 new items in the Decoration family — appliances, bathroom, laundry, living, dining, bedroom, office, rugs, lighting, accessories and plants. Sofas and armchairs in beige or gray fabric; appliances in stainless, matte black or white.",
        "Decoration never goes into the order, quote, proposal or technical plan — it's only for presenting the room.",
        "AI render: a box to ask for a change (e.g. \"make the floor light wood\") and redo only that. Flat doors stay flat and glass stays glass.",
        "Photoreal render: walls with their own height, door and window openings, the chosen floor texture, Geometry and stronger LED.",
        "Countertop: the stone arrows now grab anywhere along the arrow, and the backsplash always follows the stone width, with its own arrows to stretch it and change its height.",
        "Switching the box from EGGER to plywood no longer makes the door or front grow: the gaps between doors stay the same.",
        "Switching the hinge side moves the handle to the right side too (in 3D and in the drilling).",
        "The Order Center refreshes on its own after renaming, saving or rendering — no F5 needed."
      ],
      es: [
        "IMÁN: un módulo o panel suelto en el piso ahora se acerca y se encaja con el vecino — toca lado con lado y alinea frente, fondo y puntas. Nuevo botón Imán en la barra (al lado de Colisión) activa y desactiva todos los imanes.",
        "Copiar y pegar un GRUPO: con el grupo (o varios módulos) seleccionado, Ctrl+C y Ctrl+V pegan el conjunto entero donde está el mouse, manteniendo la posición de cada pieza. Un grupo guardado se vuelve un grupo nuevo \"(copia)\".",
        "Grupo editable como composición de fábrica: el grupo seleccionado tiene flechas para estirar ancho, alto y profundidad del conjunto entero. Las piezas de medida fija (ej.: panel de 19 mm) quedan iguales, el resto se estira, siempre dentro del mínimo y máximo de cada pieza. Vale para grupos de Favoritos.",
        "Medidas del grupo en el panel derecho: ancho, alto y profundidad del conjunto, con el rango posible debajo. Escribe un valor (acepta fracciones y cuentas, ej.: +10) y el grupo se ajusta.",
        "Decoración en 3D: 148 objetos nuevos en la familia Decoration — electrodomésticos, baño, lavandería, sala, comedor, dormitorio, oficina, alfombras, lámparas, accesorios y plantas. Sofás y sillones en tela beige o gris; electrodomésticos en inox, negro mate o blanco.",
        "La decoración nunca entra en el pedido, el presupuesto, la propuesta ni el plano técnico — sirve solo para presentar el ambiente.",
        "Render con IA: una caja para pedir un cambio (ej.: \"cambia el piso por madera clara\") y rehacer solo eso. La puerta lisa sigue lisa y el vidrio sigue siendo vidrio.",
        "Foto realista: paredes con su propia altura, puertas y ventanas recortadas, piso con la textura elegida, Geometría y LED más fuerte.",
        "Encimera: las flechas de la piedra ahora se agarran en cualquier punto de la flecha, y el backsplash sigue siempre el ancho de la piedra, con flechas propias para estirarlo y cambiar su altura.",
        "Cambiar la caja de EGGER a plywood ya no hace crecer la puerta o el frente: las holguras entre puertas siguen iguales.",
        "Cambiar el lado de la bisagra lleva el tirador al lado correcto (en el 3D y en la perforación).",
        "La Central de Pedidos se actualiza sola después de renombrar, guardar o generar un render — sin F5."
      ]
    }
  },
  {
    version: '1.011',
    date: '2026-11-28',
    items: {
      pt: [
        "A Central de Pedidos agora é a primeira tela ao entrar no portal.",
        "Cartão do projeto mais limpo: Abrir no editor, Documentos ▾ (propostas, termos, imagens, referências e arquivos) e Ações ▾ (proposta ao cliente, 3D, renomear, duplicar, pasta, compartilhar, perdido, excluir). A foto do cartão tem setas e abre todas as imagens em tela cheia; em Documentos › Imagens dá pra apagar imagens.",
        "Pedidos de fábrica: invoice, pagamento, comprovante, abrir, voltar pra design e excluir ficaram em Ações do quadro Pedido de fábrica. A coluna Pagamento mostra Aguardando pagamento, Entrada paga (50%) ou Pago.",
        "Filtro Cliente na Central (Fábrica › Dealer › Vendedor › Cliente › PO), pra todos os usuários.",
        "PROPOSTA AO CLIENTE: valor manual por projeto (vale pra proposta e pro pedido), vendedor da equipe e + Novo cliente, validade em dias e idioma da proposta. Enviar pro cliente gera o PDF e um link de aprovação pra mandar por WhatsApp ou e-mail.",
        "No link, o cliente confere os dados, lê os termos e aprova com nome + concordo, pede alteração ou recusa. O projeto continua em construção com o status Novo · proposta enviada / Proposta aprovada; só vira pedido quando você envia pra fábrica.",
        "Versões da proposta (v1, v2, v3…) com o status de cada uma e lixeira pra apagar as não aceitas. My company › Proposta: validade padrão e termos do link (padrão, texto da loja ou só aprovação).",
        "Especificação técnica em cada projeto da proposta: cores em destaque com a textura real, chapa EGGER TFL 3/4\" CARB2, fita PVC 1 mm, caixa 3/4\" com fundo estrutural, minifix, corrediças Häfele Matrix UM A35 (35 kg/75 lb por par), porta de vidro (perfil e vidro), puxadores com foto e acessórios. Desenhos técnicos com e sem portas, com cotas internas. Proposta inteira no idioma escolhido.",
        "RENDER COM IA: render realista + IA com a mesma câmera, ambiente realista (piso, teto, bancada), LED só se o projeto tiver. Termo assinado antes de baixar, registrado no pedido, e aviso \"Imagem gerada por IA\" gravado na imagem.",
        "Render realista: bancada, piso e porta de vidro transparente (deixando a luz entrar no móvel) agora aparecem.",
        "Boas-vindas com cozinha de exemplo e vídeo, Reportar problema / solicitação, e bancada no canto em L."
      ],
      en: [
        "The Order Center is now the first screen when you log in.",
        "Cleaner project card: Open in editor, Documents ▾ (proposals, terms, images, references and files) and Actions ▾ (client proposal, 3D, rename, duplicate, folder, share, lost, delete). The card photo has arrows and opens all images in full screen; in Documents › Images you can delete images.",
        "Factory orders: invoice, payment, receipt, open, back to design and delete moved to Actions in the Factory order box. The Payment column shows Awaiting payment, Deposit paid (50%) or Paid.",
        "Client filter in the Order Center (Factory › Dealer › Salesperson › Client › PO), for every user.",
        "CLIENT PROPOSAL: manual price per project (applies to the proposal and the order), salesperson from the team and + New client, validity in days and proposal language. Send to client creates the PDF and an approval link to send by WhatsApp or email.",
        "On the link, the client checks the details, reads the terms and approves with name + agree, asks for changes or declines. The project stays in design with the status New · proposal sent / Proposal approved; it only becomes an order when you send it to the factory.",
        "Proposal versions (v1, v2, v3…) with the status of each and a trash icon to delete the ones not accepted. My company › Proposal: default validity and link terms (standard, store text or approval only).",
        "Technical specification for each project in the proposal: highlighted colors with the real texture, EGGER TFL 3/4\" CARB2 panels, 1 mm PVC edge, 3/4\" box with structural back, minifix, Häfele Matrix UM A35 slides (35 kg/75 lb per pair), glass doors (frame and glass), handles with photo and accessories. Technical drawings with and without doors, with internal dimensions. The whole proposal in the chosen language.",
        "AI RENDER: photoreal render + AI with the same camera, realistic room (floor, ceiling, countertop), LED only if the project has it. Signed acknowledgment before download, recorded in the order, and an \"AI-generated image\" notice burned into the image.",
        "Photoreal render: countertop, floor and transparent glass doors (letting light into the cabinet) now show.",
        "Welcome with a sample kitchen and video, Report a problem / request, and L-shaped corner countertop."
      ],
      es: [
        "La Central de Pedidos ahora es la primera pantalla al entrar al portal.",
        "Tarjeta del proyecto más limpia: Abrir en el editor, Documentos ▾ (propuestas, términos, imágenes, referencias y archivos) y Acciones ▾ (propuesta al cliente, 3D, renombrar, duplicar, carpeta, compartir, perdido, eliminar). La foto de la tarjeta tiene flechas y abre todas las imágenes en pantalla completa; en Documentos › Imágenes puedes borrar imágenes.",
        "Pedidos de fábrica: factura, pago, comprobante, abrir, volver a diseño y eliminar pasaron a Acciones del recuadro Pedido de fábrica. La columna Pago muestra Esperando pago, Anticipo pagado (50%) o Pagado.",
        "Filtro Cliente en la Central (Fábrica › Dealer › Vendedor › Cliente › PO), para todos los usuarios.",
        "PROPUESTA AL CLIENTE: valor manual por proyecto (vale para la propuesta y el pedido), vendedor del equipo y + Nuevo cliente, validez en días e idioma de la propuesta. Enviar al cliente genera el PDF y un enlace de aprobación para mandar por WhatsApp o correo.",
        "En el enlace, el cliente revisa los datos, lee los términos y aprueba con nombre + acepto, pide cambios o rechaza. El proyecto sigue en construcción con el estado Nuevo · propuesta enviada / Propuesta aprobada; solo se convierte en pedido cuando lo envías a fábrica.",
        "Versiones de la propuesta (v1, v2, v3…) con el estado de cada una y papelera para borrar las no aceptadas. My company › Propuesta: validez por defecto y términos del enlace (estándar, texto de la tienda o solo aprobación).",
        "Especificación técnica de cada proyecto en la propuesta: colores destacados con la textura real, tablero EGGER TFL 3/4\" CARB2, canto PVC 1 mm, caja 3/4\" con fondo estructural, minifix, correderas Häfele Matrix UM A35 (35 kg/75 lb por par), puerta de vidrio (perfil y vidrio), tiradores con foto y accesorios. Dibujos técnicos con y sin puertas, con cotas internas. Toda la propuesta en el idioma elegido.",
        "RENDER CON IA: render realista + IA con la misma cámara, ambiente realista (piso, techo, encimera), LED solo si el proyecto lo tiene. Término firmado antes de descargar, registrado en el pedido, y aviso \"Imagen generada por IA\" grabado en la imagen.",
        "Render realista: encimera, piso y puerta de vidrio transparente (dejando entrar la luz al mueble) ahora aparecen.",
        "Bienvenida con cocina de ejemplo y video, Reportar problema / solicitud, y encimera en esquina en L."
      ]
    }
  },
  {
    version: '1.010',
    date: '2026-11-24',
    items: {
      pt: [
        "Central de Pedidos e My company liberados pra todos os dealers: projetos e pedidos numa lista só, por pasta, com a etapa de cada um em cores (aguardando aprovação, liberação, agendado, em produção com a % de embalagem, embalado, pronto pra coleta, entregue).",
        "Na Central, a seta ▾ no fim da linha abre o projeto ou o pedido embaixo, com os botões (abrir no editor, duplicar, compartilhar, 3D, pasta, excluir). O botão Folder manda o projeto pra uma pasta nova ou já existente; o menu ⋯ da pasta tem proposta, plano técnico da pasta inteira (um PDF só, com índice), compartilhar, renomear, arquivar e excluir.",
        "ENVIAR PRA FÁBRICA na própria linha do projeto: informe PO, ambiente e endereço da obra, leia e aceite os Termos e Condições do Pedido (com seu nome) e o pedido já sai aprovado. O aceite fica registrado no pedido.",
        "Pagamento do pedido pelo botão Pay: pagamento total antes da produção ganha 3% de desconto; Zelle ou wire somam mais 3%. Também dá pra pagar 50% de entrada e 50% antes de carregar, ou pelo link (QuickBooks). A invoice já sai com o desconto e o imposto corretos, e você anexa o comprovante ali mesmo.",
        "Projeto perdido: marque com o motivo (preço, prazo, concorrência, cliente desistiu, duplicado, só teste…). Ele sai da lista e fica na aba Lost. Projetos parados há 30 dias vão pra Arquivados por inatividade e voltam sozinhos quando você salva.",
        "Pedido aguardando aprovação pode ser excluído, e pedido ainda não pago pode voltar pro projeto pra ser editado.",
        "Recibo de coleta em PDF (sem marca), com todas as peças, a data e a hora em que cada uma foi embalada e o quadro de assinatura. Aparece quando o pedido está todo embalado.",
        "My company › People: sua equipe em árvore. Adicione pessoas com e-mail e senha (+ Pessoa), marque o tipo (salesperson, contractor, millworker, designer, dealer, homeowner), faça o cadastro de cada um, bloqueie ou libere o acesso e defina uma margem própria pra cada vendedor.",
        "O vendedor vê só o preço final de venda, nunca o desconto de fábrica nem a margem. A aba Margens ficou dentro do My company, e seus dados, logo e senha em Minha conta.",
        "$ Client quote (preço de venda) e $ Order quote (o que você paga à fábrica). O Order quote só abre com uma senha que você cria no primeiro clique.",
        "Imagens: cada print e render fica guardado no projeto (Render › Imagens). Marque com ★ as que vão na capa; a proposta e o plano técnico usam essas imagens.",
        "Salvar ficou mais seguro: a tela trava com uma janela de Salvando… até o banco confirmar, o projeto sempre abre da versão mais nova salva, o portal avisa se ele foi salvo em outro lugar depois que você abriu e o navegador avisa antes de fechar com alteração não salva.",
        "Custom Kitchens: Gola Base 2 Drawers e 3 Drawers, Base Gola Sink e Base Sink (sem gola), com pia e torneira. O handle channel do meio sai na cor da porta.",
        "Gola: o vão do Construtor mostra só o espaço embaixo da gola, e a porta ou frente de gaveta já entra parando 40 mm abaixo do topo (também embaixo da gola do meio).",
        "Rodapé de 4½\" sempre na cor da porta e emendado numa peça só entre módulos iguais lado a lado; os cascos com pés plásticos ganharam rodapé.",
        "Botão What's the difference? no + Módulo: explica o que quer dizer cada parte do nome do gabinete (topo, base, fundo) e compara dois gabinetes lado a lado, com desenho.",
        "Duplicar: escolha a direção com setas, a quantidade e o espaço entre as cópias (ex.: 4\"). A janela só fecha no × ou em Cancelar.",
        "Duplo clique numa seta de esticar: o móvel vai até o máximo ou para no primeiro objeto que encontrar. Peça de espessura fixa não mostra mais seta de espessura.",
        "Altura da parede aceita fração em polegadas (ex.: 94 1/2).",
        "Itens decorativos (geladeira, forno, cooktop, coifa, TV, pia, tomada…) ajustáveis em largura, altura e profundidade.",
        "Painel: seta pra baixo (o topo fica parado) e, solto no chão, seta de trás.",
        "Construtor: ✕ azul em cada porta e frente pra tirar só ela, e coluna Neste módulo à esquerda listando portas, gavetas e divisórias, com lixeira. A janela do Construtor ficou maior.",
        "Trash e Spice Pull-out: só entram no vão do tamanho certo (15\"/18\" e 9\"/12\") e travam a largura do gabinete; versão em plywood.",
        "Porta basculante com 1 ou 2 mecanismos conforme a largura; cada agregado respeita o vão máximo.",
        "Novo Custom Closet Corner 90° (Left e Right), em 2 caixas, com cabideiro duplo e suporte em L.",
        "Bancada: móvel suspenso ou baixo pode receber a pedra com um clique na planta; waterfall de cada ponta por botão com desenho; clicar fora fecha a janela.",
        "LED: medidas na unidade escolhida (aceita fração em polegada) e zoom na vista da peça.",
        "Plano técnico: abre com perspectivas internas (ou as suas imagens com ★), mostra cotas internas na vista sem portas, descreve o interior quando você mudou no Construtor e a planta de uma parede só sai inteira.",
        "Documentos da pasta: plano técnico e proposta ficam guardados na pasta do cliente, e você pode anexar contrato, referências e outros arquivos.",
        "Aba Projetos sem rolagem: o desenho ocupa a tela toda e só a coluna da direita rola. No Mac, o Espaço não abre mais as portas sozinho.",
        "Duplo clique num módulo que está dentro de outro seleciona o de dentro. A janela + Módulo volta na aba onde você estava."
      ],
      en: [
        "Order Center and My company open to every dealer: projects and orders in one list, by folder, with each one's stage in color (waiting approval, waiting release, scheduled, in production with the packing %, packed, ready for pickup, completed).",
        "In the Order Center, the ▾ at the end of a row opens the project or order underneath, with its buttons (open in editor, duplicate, share, 3D, folder, delete). The Folder button moves the project to a new or existing folder; the folder's ⋯ menu has proposal, technical plan for the whole folder (a single PDF with an index), share, rename, archive and delete.",
        "SEND TO FACTORY right on the project row: enter the PO, room and job site address, read and accept the Order Terms and Conditions (with your name) and the order goes out already approved. The acceptance is recorded on the order.",
        "Pay for the order with the Pay button: paying in full before production gets 3% off; Zelle or wire add another 3%. You can also pay 50% deposit and 50% before loading, or by link (QuickBooks). The invoice already shows the right discount and tax, and you attach the receipt right there.",
        "Lost project: mark it with the reason (price, lead time, competitor, client gave up, duplicate, just a test…). It leaves the list and goes to the Lost tab. Projects idle for 30 days go to Archived for inactivity and come back on their own when you save.",
        "An order waiting approval can be deleted, and an unpaid order can go back to the project to be edited.",
        "Pickup receipt in PDF (unbranded), with every part, the date and time each one was packed, and a signature box. It shows up once the whole order is packed.",
        "My company › People: your team as a tree. Add people with email and password (+ Person), set the type (salesperson, contractor, millworker, designer, dealer, homeowner), fill in each one's record, block or allow access, and set a margin for each salesperson.",
        "Salespeople only see the final selling price, never the factory discount or the margin. The Margins tab moved into My company, and your details, logo and password into My account.",
        "$ Client quote (selling price) and $ Order quote (what you pay the factory). The Order quote only opens with a password you create on the first click.",
        "Images: every print and render is kept in the project (Render › Images). Star ★ the ones for the cover; the proposal and the technical plan use those images.",
        "Saving is safer: the screen locks with a Saving… window until the database confirms, the project always opens from the latest saved version, the portal warns you if it was saved somewhere else after you opened it, and the browser warns before closing with unsaved changes.",
        "Custom Kitchens: Gola Base 2 Drawers and 3 Drawers, Base Gola Sink and Base Sink (no gola), with sink and faucet. The middle handle channel comes in the door color.",
        "Gola: the Builder space shows only the area below the gola, and the door or drawer front already stops 40 mm below the top (also below the middle gola).",
        "4½\" toe kick always in the door color and joined into a single piece across identical cabinets side by side; the plastic-leg carcasses now get a toe kick.",
        "What's the difference? button in + Cabinet: explains what each part of the cabinet name means (top, bottom, back) and compares two cabinets side by side, with drawings.",
        "Duplicate: pick the direction with arrows, the quantity and the gap between copies (e.g. 4\"). The window only closes with × or Cancel.",
        "Double-click a stretch arrow: the cabinet goes to its maximum or stops at the first object in the way. Parts with a fixed thickness no longer show a thickness arrow.",
        "Wall height accepts inch fractions (e.g. 94 1/2).",
        "Decorative items (fridge, oven, cooktop, hood, TV, sink, outlet…) adjustable in width, height and depth.",
        "Panels: downward arrow (the top stays put) and, when free on the floor, a back arrow.",
        "Builder: blue ✕ on each door and front to remove just that one, and an In this cabinet column on the left listing doors, drawers and dividers, with a trash can. The Builder window is bigger.",
        "Trash and Spice Pull-out: only fit a space of the right size (15\"/18\" and 9\"/12\") and lock the cabinet width; plywood version.",
        "Lift door with 1 or 2 mechanisms depending on the width; each insert respects its maximum space.",
        "New Custom Closet Corner 90° (Left and Right), in 2 boxes, with double hanging rod and L bracket.",
        "Countertop: a floating or low cabinet can get stone with one click on the plan; waterfall at each end with a picture button; clicking outside closes the window.",
        "LED: sizes in the chosen unit (inch fractions accepted) and zoom on the part view.",
        "Technical plan: opens with interior perspectives (or your ★ images), shows inside dimensions on the doorless view, describes the interior when you changed it in the Builder, and a single-wall floor plan comes out whole.",
        "Folder documents: the technical plan and proposal are kept in the client's folder, and you can attach the contract, references and other files.",
        "Projects tab without scrolling: the drawing fills the screen and only the right column scrolls. On Mac, Space no longer opens the doors by itself.",
        "Double-clicking a cabinet that sits inside another selects the inner one. The + Cabinet window comes back on the tab you were on."
      ],
      es: [
        "Central de Pedidos y My company abiertos a todos los dealers: proyectos y pedidos en una sola lista, por carpeta, con la etapa de cada uno en colores (esperando aprobación, liberación, programado, en producción con el % de embalaje, embalado, listo para retirar, entregado).",
        "En la Central, la flecha ▾ al final de la fila abre el proyecto o el pedido debajo, con sus botones (abrir en el editor, duplicar, compartir, 3D, carpeta, borrar). El botón Folder manda el proyecto a una carpeta nueva o existente; el menú ⋯ de la carpeta tiene propuesta, plano técnico de toda la carpeta (un solo PDF con índice), compartir, renombrar, archivar y borrar.",
        "ENVIAR A FÁBRICA en la misma fila del proyecto: indica PO, ambiente y dirección de la obra, lee y acepta los Términos y Condiciones del Pedido (con tu nombre) y el pedido sale ya aprobado. La aceptación queda registrada en el pedido.",
        "Pago del pedido con el botón Pay: el pago total antes de la producción tiene 3% de descuento; Zelle o wire suman otro 3%. También puedes pagar 50% de anticipo y 50% antes de cargar, o por enlace (QuickBooks). La factura ya sale con el descuento y el impuesto correctos, y adjuntas el comprobante ahí mismo.",
        "Proyecto perdido: márcalo con el motivo (precio, plazo, competencia, el cliente desistió, duplicado, solo prueba…). Sale de la lista y queda en la pestaña Lost. Los proyectos sin cambios por 30 días van a Archivados por inactividad y vuelven solos cuando guardas.",
        "Un pedido esperando aprobación se puede borrar, y un pedido no pagado puede volver al proyecto para editarlo.",
        "Recibo de retiro en PDF (sin marca), con todas las piezas, la fecha y hora en que cada una se embaló y el cuadro de firma. Aparece cuando el pedido está todo embalado.",
        "My company › People: tu equipo en árbol. Agrega personas con correo y contraseña (+ Persona), marca el tipo (salesperson, contractor, millworker, designer, dealer, homeowner), completa el registro de cada uno, bloquea o libera el acceso y define un margen propio para cada vendedor.",
        "El vendedor ve solo el precio final de venta, nunca el descuento de fábrica ni el margen. La pestaña Márgenes pasó a My company, y tus datos, logo y contraseña a Mi cuenta.",
        "$ Client quote (precio de venta) y $ Order quote (lo que pagas a la fábrica). El Order quote solo abre con una contraseña que creas en el primer clic.",
        "Imágenes: cada captura y render queda guardado en el proyecto (Render › Imágenes). Marca con ★ las de la portada; la propuesta y el plano técnico usan esas imágenes.",
        "Guardar es más seguro: la pantalla se bloquea con una ventana de Guardando… hasta que la base de datos confirma, el proyecto siempre abre desde la última versión guardada, el portal avisa si se guardó en otro lugar después de que lo abriste y el navegador avisa antes de cerrar con cambios sin guardar.",
        "Custom Kitchens: Gola Base 2 Drawers y 3 Drawers, Base Gola Sink y Base Sink (sin gola), con fregadero y grifo. El handle channel del medio sale en el color de la puerta.",
        "Gola: el espacio del Constructor muestra solo el área debajo de la gola, y la puerta o frente de cajón ya entra terminando 40 mm por debajo del tope (también debajo de la gola del medio).",
        "Zócalo de 4½\" siempre en el color de la puerta y unido en una sola pieza entre módulos iguales lado a lado; los cascos con patas plásticas ahora tienen zócalo.",
        "Botón What's the difference? en + Módulo: explica qué significa cada parte del nombre del gabinete (tapa, base, fondo) y compara dos gabinetes lado a lado, con dibujos.",
        "Duplicar: elige la dirección con flechas, la cantidad y el espacio entre las copias (ej.: 4\"). La ventana solo se cierra con × o Cancelar.",
        "Doble clic en una flecha de estirar: el mueble va hasta su máximo o se detiene en el primer objeto que encuentre. Una pieza de espesor fijo ya no muestra flecha de espesor.",
        "La altura de la pared acepta fracciones de pulgada (ej.: 94 1/2).",
        "Objetos decorativos (refrigerador, horno, cocina, campana, TV, fregadero, enchufe…) ajustables en ancho, alto y profundidad.",
        "Panel: flecha hacia abajo (la parte de arriba queda fija) y, suelto en el piso, flecha de atrás.",
        "Constructor: ✕ azul en cada puerta y frente para quitar solo esa, y columna En este módulo a la izquierda con puertas, cajones y divisiones, con papelera. La ventana del Constructor es más grande.",
        "Trash y Spice Pull-out: solo entran en el espacio del tamaño correcto (15\"/18\" y 9\"/12\") y traban el ancho del gabinete; versión en plywood.",
        "Puerta abatible hacia arriba con 1 o 2 mecanismos según el ancho; cada agregado respeta su espacio máximo.",
        "Nuevo Custom Closet Corner 90° (Left y Right), en 2 cajas, con barra doble y soporte en L.",
        "Encimera: un mueble suspendido o bajo puede recibir la piedra con un clic en la planta; waterfall de cada extremo con botón con dibujo; hacer clic fuera cierra la ventana.",
        "LED: medidas en la unidad elegida (acepta fracciones de pulgada) y zoom en la vista de la pieza.",
        "Plano técnico: abre con perspectivas internas (o tus imágenes con ★), muestra cotas internas en la vista sin puertas, describe el interior cuando lo cambiaste en el Constructor y la planta de una sola pared sale entera.",
        "Documentos de la carpeta: el plano técnico y la propuesta quedan guardados en la carpeta del cliente, y puedes adjuntar contrato, referencias y otros archivos.",
        "Pestaña Proyectos sin desplazamiento: el dibujo ocupa toda la pantalla y solo la columna derecha se desplaza. En Mac, la barra espaciadora ya no abre las puertas sola.",
        "Doble clic en un módulo que está dentro de otro selecciona el de adentro. La ventana + Módulo vuelve en la pestaña donde estabas."
      ]
    }
  },
  {
    version: '1.009',
    date: '2026-11-15',
    items: {
      pt: [
        "Projetos: a tela fica travada no tamanho do monitor — o ambiente não desce mais; só a coluna da direita rola. O resumo, o salvar e o rodapé saíram de baixo do desenho (estão na barra); referências e fotos realistas ficam no fim da coluna da direita.",
        "Bancada: móvel suspenso ou baixo (fora da altura de bancada) aparece na planta dos Ajustes como sem pedra — clique nele para agregar a pedra; clique de novo para tirar.",
        "LED: distâncias, margens, comprimento e as cotas da vista 2D aparecem na unidade escolhida (polegadas, cm…), não só em milímetros. A vista 2D ganhou zoom: botões − / +, roda do mouse e arrastar o fundo para mover.",
        "Módulo dentro de outro: duplo clique no módulo de fora (onde não tem porta na frente) seleciona o de dentro, que então pode ser movido, esticado ou apagado.",
        "No Mac: o Espaço do gesto de mover a vista não aciona mais o último botão clicado da barra (as portas abriam sozinhas).",
        "Favoritos: selecione um módulo (com o que você montou no Construtor) ou um grupo e clique na ★ da barrinha, ou no ★ Favoritar do menu do grupo (botão direito). Dê um nome e escolha a pasta. Fica salvo na sua conta.",
        "Os favoritos aparecem na aba ★ Favoritos dentro do + Módulo, separados por pasta. Um clique insere no projeto aberto, já com cores, puxador, LED e interior. Em Gerenciar pastas você cria, renomeia, move (arrastando o card pra pasta) e exclui; o ↻ refaz o ícone.",
        "Grupo agora funciona como um objeto único: ao arrastar, trocar de parede ou chegar no fim da parede, todos os módulos andam e giram juntos, sem desmontar. Os módulos do próprio grupo não travam nem puxam uns aos outros.",
        "Puxadores com fotos reais e separados por tipo (knobs e alças por entre-furos): linhas Oslo, Pearl (madrepérola), Turim (aro), Rovero (recartilhado em black, gold e rose — knob, knob T e alças de 160 e 320) e Edge (de borda, preso por trás da porta; a porta diminui 1 mm desse lado). Duplo clique na foto amplia.",
        "Posição e sentido do puxador escolhidos por desenhos: na porta em cima, no meio, embaixo ou centralizado; na gaveta no centro ou no topo; em pé ou deitado. Opção de 2 knobs por gaveta.",
        "Puxador em todos os módulos de uma vez (painel sem nada selecionado) ou só numa porta: dê duplo clique na porta e use Puxador ▾. Porta de vidro sem chapa não leva puxador; na Shaker Glass ele fica no meio do montante.",
        "Base Canto 45° editável (Custom Kitchens › Bases › Corners), com pés plásticos: largura e profundidade livres e porta sempre a 45°. A seta laranja na porta aumenta ou diminui o corte do canto sem mudar o tamanho do móvel; o painel mostra as medidas das laterais e da porta.",
        "Aéreo Canto 45° também editável. Cantos 45° e 90° podem ir até a altura máxima das Pantry e têm quantidade de prateleiras ajustável (− n +, de 1 a 8).",
        "Novo Base Blind Corner · Right (lado cego à direita) e Base Canto 90° disponível em Custom Kitchens › Bases › Corners.",
        "Plywood: peça e módulo de plywood nunca passam de 2400 mm — a cor plywood some quando o módulo é maior. O Auditor confere o tamanho da chapa pela cor de cada peça (EGGER 2750 × 1830, plywood 1220 × 2440).",
        "Pastas de cliente: enviar a pasta inteira pra produção (um pedido por ambiente), renomear e apagar a pasta. Na Central de Pedidos os pedidos aparecem agrupados por pasta, com as etapas e o botão de liberar todos.",
        "Vendedores do dealer: ativar e desativar cada vendedor, ver os projetos da equipe em Meus Projetos (Projetos de:) e o vendedor vê o mesmo preço de venda do dealer.",
        "Altura do módulo não é mais limitada pela altura da parede: um módulo mais alto fica no chão e passa por cima (o Auditor avisa).",
        "Módulo na frente de um painel de parede recua sozinho pela espessura do painel, continuando ligado à parede.",
        "No Mac: segure Option durante o arraste pra soltar o módulo livre na parede ou no chão.",
        "Construtor: as divisórias se movem arrastando pelos pegadores; um clique só seleciona.",
        "A câmera do 3D gira em volta do ponto onde está o mouse.",
        "Plano Técnico com o ícone de cada módulo na lista.",
        "Enquanto o catálogo carrega aparece Carregando módulos… em vez de Nenhum módulo encontrado.",
        "Porta Lift (basculante que abre para cima, Blum AVENTOS HK-XS): agora leva 1 mecanismo quando a porta tem até 600 mm de largura e o peso permite, e 2 quando a porta é grande — com 1 placa no corpo e 1 na porta por mecanismo. O Construtor só oferece a porta Lift em vão que o sistema comporta (largura de 250 a 1200 mm, altura de 200 a 560 mm)."
      ],
      en: [
        "Projects: the screen is locked to the monitor size — the room no longer scrolls down; only the right column scrolls. The summary, save and footer left the area under the drawing (they are on the toolbar); references and realistic photos sit at the end of the right column.",
        "Countertop: a floating or low cabinet (outside counter height) shows on the Adjustments plan as no stone — click it to add the stone; click again to remove it.",
        "LED: distances, margins, length and the 2D view dimensions follow the chosen unit (inches, cm…), not only millimeters. The 2D view has zoom: − / + buttons, mouse wheel, and drag the background to pan.",
        "Cabinet inside another: double-click the outer cabinet (where there is no door in front) to select the inner one, which can then be moved, stretched or deleted.",
        "On Mac: the Space key of the pan gesture no longer triggers the last toolbar button clicked (doors were opening by themselves).",
        "Favorites: select a cabinet (with whatever you built in the Builder) or a group and click the ★ on the small toolbar, or ★ Favorite in the group menu (right click). Give it a name and pick a folder. It is saved to your account.",
        "Favorites show up in the ★ Favorites tab inside + Cabinet, split by folder. One click inserts it into the open project, already with colors, handles, LED and interior. In Manage folders you create, rename, move (drag the card onto a folder) and delete; ↻ redoes the icon.",
        "A group now works as a single object: when you drag it, move it to another wall or reach the end of the wall, all its cabinets move and turn together without coming apart. Cabinets in the same group no longer block or snap to each other.",
        "Handles with real photos, grouped by type (knobs and pulls by hole spacing): Oslo, Pearl (mother-of-pearl), Turim (loop), Rovero (knurled in black, gold and rose — knob, T knob and 160 and 320 pulls) and Edge (edge pull fixed behind the door; the door gets 1 mm shorter on that side). Double-click the photo to enlarge.",
        "Handle position and direction picked from drawings: on doors at the top, middle, bottom or centered; on drawers centered or at the top; vertical or horizontal. Option for 2 knobs per drawer.",
        "Handle on every cabinet at once (panel with nothing selected) or on a single door: double-click the door and use Handle ▾. Glass doors without a panel get no handle; on Shaker Glass it sits in the middle of the stile.",
        "Editable Base Corner 45° (Custom Kitchens › Bases › Corners), with plastic legs: free width and depth, door always at 45°. The orange arrow on the door makes the corner cut bigger or smaller without changing the cabinet size; the panel shows the side and door sizes.",
        "Wall Corner 45° is editable too. 45° and 90° corners can go up to the Pantry's maximum height and have an adjustable shelf count (− n +, 1 to 8).",
        "New Base Blind Corner · Right (blind side on the right), and Base Corner 90° available in Custom Kitchens › Bases › Corners.",
        "Plywood: plywood parts and cabinets never go over 2400 mm — the plywood color disappears when the cabinet is bigger. The Auditor checks the sheet size by each part's color (EGGER 2750 × 1830, plywood 1220 × 2440).",
        "Client folders: send the whole folder to production (one order per room), rename and delete the folder. In the Order Center, orders are grouped by folder, with their stages and a release-all button.",
        "Dealer sellers: activate and deactivate each seller, see the team's projects in My Projects (Projects of:), and sellers see the same selling price as the dealer.",
        "Cabinet height is no longer limited by the wall height: a taller cabinet stays on the floor and goes past the top (the Auditor warns).",
        "A cabinet in front of a wall panel steps forward by the panel thickness on its own, still attached to the wall.",
        "On Mac: hold Option while dragging to drop the cabinet freely on a wall or the floor.",
        "Builder: dividers move by dragging their handles; a click only selects.",
        "The 3D camera orbits around the point under the mouse.",
        "Technical Plan with an icon for each cabinet in the list.",
        "While the catalog loads you see Loading cabinets… instead of No cabinets found.",
        "Lift door (opens upward, Blum AVENTOS HK-XS): now uses 1 lift mechanism when the door is up to 600 mm wide and light enough, and 2 when the door is large — with 1 cabinet plate and 1 door plate per mechanism. The Cabinet Builder only offers the Lift door in openings the system supports (250 to 1200 mm wide, 200 to 560 mm high)."
      ],
      es: [
        "Proyectos: la pantalla queda fija al tamaño del monitor — el ambiente ya no baja; solo la columna derecha se desplaza. El resumen, guardar y el pie salieron de debajo del dibujo (están en la barra); referencias y fotos realistas quedan al final de la columna derecha.",
        "Encimera: un mueble suspendido o bajo (fuera de la altura de encimera) aparece en la planta de Ajustes como sin piedra — haz clic en él para agregar la piedra; otro clic la quita.",
        "LED: distancias, márgenes, largo y las cotas de la vista 2D salen en la unidad elegida (pulgadas, cm…), no solo en milímetros. La vista 2D tiene zoom: botones − / +, rueda del mouse y arrastrar el fondo para mover.",
        "Módulo dentro de otro: doble clic en el módulo de afuera (donde no hay puerta delante) selecciona el de adentro, que luego se puede mover, estirar o borrar.",
        "En Mac: la tecla Espacio del gesto de mover la vista ya no acciona el último botón de la barra (las puertas se abrían solas).",
        "Favoritos: selecciona un módulo (con lo que armaste en el Constructor) o un grupo y haz clic en la ★ de la barrita, o en ★ Favorito del menú del grupo (clic derecho). Dale un nombre y elige la carpeta. Queda guardado en tu cuenta.",
        "Los favoritos aparecen en la pestaña ★ Favoritos dentro de + Módulo, separados por carpeta. Un clic lo inserta en el proyecto abierto, ya con colores, tirador, LED e interior. En Gestionar carpetas creas, renombras, mueves (arrastrando la tarjeta a la carpeta) y eliminas; ↻ rehace el ícono.",
        "El grupo ahora funciona como un solo objeto: al arrastrarlo, cambiarlo de pared o llegar al final de la pared, todos los módulos se mueven y giran juntos, sin desarmarse. Los módulos del mismo grupo ya no se traban ni se atraen entre sí.",
        "Tiradores con fotos reales y separados por tipo (pomos y tiradores por distancia entre agujeros): líneas Oslo, Pearl (nácar), Turim (aro), Rovero (moleteado en black, gold y rose — pomo, pomo T y tiradores de 160 y 320) y Edge (de canto, fijado por detrás de la puerta; la puerta se reduce 1 mm de ese lado). Doble clic en la foto la amplía.",
        "Posición y sentido del tirador elegidos con dibujos: en la puerta arriba, en el medio, abajo o centrado; en el cajón en el centro o arriba; vertical u horizontal. Opción de 2 pomos por cajón.",
        "Tirador en todos los módulos a la vez (panel sin nada seleccionado) o solo en una puerta: doble clic en la puerta y usa Tirador ▾. La puerta de vidrio sin placa no lleva tirador; en la Shaker Glass queda en el medio del larguero.",
        "Base Esquina 45° editable (Custom Kitchens › Bases › Corners), con patas plásticas: ancho y profundidad libres y puerta siempre a 45°. La flecha naranja en la puerta agranda o achica el corte de la esquina sin cambiar el tamaño del mueble; el panel muestra las medidas de los laterales y de la puerta.",
        "Alto Esquina 45° también editable. Las esquinas de 45° y 90° pueden llegar a la altura máxima de las Pantry y tienen cantidad de estantes ajustable (− n +, de 1 a 8).",
        "Nuevo Base Blind Corner · Right (lado ciego a la derecha) y Base Esquina 90° disponible en Custom Kitchens › Bases › Corners.",
        "Plywood: pieza y módulo de plywood nunca pasan de 2400 mm — el color plywood desaparece cuando el módulo es mayor. El Auditor revisa el tamaño de la placa por el color de cada pieza (EGGER 2750 × 1830, plywood 1220 × 2440).",
        "Carpetas de cliente: enviar la carpeta entera a producción (un pedido por ambiente), renombrar y borrar la carpeta. En la Central de Pedidos los pedidos aparecen agrupados por carpeta, con las etapas y el botón de liberar todos.",
        "Vendedores del dealer: activar y desactivar cada vendedor, ver los proyectos del equipo en Mis Proyectos (Proyectos de:) y el vendedor ve el mismo precio de venta del dealer.",
        "La altura del módulo ya no está limitada por la altura de la pared: un módulo más alto queda en el piso y sobrepasa (el Auditor avisa).",
        "Un módulo delante de un panel de pared se adelanta solo por el espesor del panel, sin dejar de estar unido a la pared.",
        "En Mac: mantén Option durante el arrastre para soltar el módulo libre en la pared o en el piso.",
        "Constructor: las divisiones se mueven arrastrando por sus tiradores; un clic solo selecciona.",
        "La cámara 3D gira alrededor del punto donde está el mouse.",
        "Plano Técnico con el ícono de cada módulo en la lista.",
        "Mientras el catálogo carga aparece Cargando módulos… en vez de No se encontraron módulos.",
        "Puerta Lift (abre hacia arriba, Blum AVENTOS HK-XS): ahora lleva 1 mecanismo cuando la puerta tiene hasta 600 mm de ancho y el peso lo permite, y 2 cuando la puerta es grande — con 1 placa en el cuerpo y 1 en la puerta por mecanismo. El Constructor solo ofrece la puerta Lift en huecos que el sistema admite (ancho de 250 a 1200 mm, alto de 200 a 560 mm)."
      ]
    }
  },
  {
    version: '1.008',
    date: '2026-11-01',
    items: {
      pt: [
        "Novo Auditor (grupo Help da barra): confere o projeto antes de enviar e lista erros, avisos e dicas — peça maior que a chapa ou pequena demais, prateleira com vão grande, frente de gaveta baixa, rodapé duplicado, módulo acima do teto ou fora da parede, sobreposição, folga pequena entre vizinhos, topos e profundidades desalinhados. Ver leva ao módulo; Corrigir resolve sozinho quando dá.",
        "Auditor também avisa: peças uma dentro da outra (no mesmo módulo ou entre módulos vizinhos), portas sobrepostas, duas portas apoiando dobradiça na mesma divisória, tamponamento fora da profundidade (caixa + 1\") e painel horizontal solto na parede (precisa de fixação reforçada, responsabilidade do projetista).",
        "Tutorial no grupo Help da barra, com mais de 230 perguntas e respostas em português, inglês e espanhol, por categoria. O que não estiver lá, pergunte à IA pelo próprio Tutorial.",
        "Contorno verde de encaixe perfeito: aparece por cima do vermelho quando o módulo selecionado está encostado no vizinho com a mesma altura e profundidade (lado a lado) ou a mesma largura e profundidade (em cima/embaixo).",
        "Altura por parede: cada parede pode ter o seu pé-direito, e o 3D, a área amarela e o limite de altura dos módulos seguem a altura daquela parede.",
        "Tamponamento: o painel aparece na hora ao clicar; no Pronto, se a lateral encosta no chão, o sistema pergunta se quer 1\" a mais pra baixo para recortar na obra caso o chão tenha desnível.",
        "Travessa da frente: com gaveta no vão de cima ela fica sempre deitada (a opção em pé fica desabilitada).",
        "Reposicionar refeito no modelo do Promob: arraste com o botão direito de um módulo e solte em outro; posição X/Y/Z e giro em relação ao módulo de referência, encaixe nas bordas e vistas com zoom.",
        "Projeto por PDF com IA mais fiel: as cotas são copiadas do texto do PDF, cada vista da prancha é recortada e lida em alta resolução, e uma conferência automática corrige peça passando do teto, sobre porta ou janela, sobreposta ou com medida que não bate com a cota. O que sobrar aparece como aviso na revisão.",
        "IA na leitura: duas portas lado a lado viram uma porta de 2 folhas (sem divisória no meio); fora de cozinha usa só caixas de Componentes com fundo e painéis; peça fora do chão nunca leva rodapé; gaveta nunca abaixo de 100 mm; móvel baixo fora de cozinha ganha tampo; peças iguais saem na mesma cor; nunca cobre porta ou janela.",
        "Espelhar ambiente lido do PDF: o botão ↔ no cartão do ambiente recria tudo invertido, se ele saiu ao contrário.",
        "Tela de carregamento da IA mostra a etapa atual, uma barra de progresso e o tempo que falta.",
        "Medida travada: módulo que só aceita medidas da lista (como a Pantry) entra sempre com o valor mais próximo da lista, venha da IA, do PDF, do Promob, do 2020 ou do SKU.",
        "Oven Tower (Classic) refeita com lateral inteira do chão ao topo: gaveta embaixo alinhada com o drawer de 18\", nicho do forno e portas em cima. O rodapé junta com o das bases.",
        "Base Stove Cabinet and Cooktop (Classic): painel cobrindo a frente com forno embutido no meio.",
        "Novo Base Microwave na aba Appliances: altura normal, gaveta embaixo e micro-ondas em cima.",
        "Kitchens › Classic Base e Kitchens › Wall saíram do catálogo (a família Kitchens agora se chama Custom Kitchens) — use a Classic Kitchens, revisada.",
        "Catálogo reorganizado: Classic Kitchens (a antiga NEW Classic) e a nova Classic Vanities logo depois; a família Kitchens antiga virou Custom Kitchens.",
        "Blind corner: o filler sai na mesma cor das portas.",
        "Cabide: o tubo agora tem o interno do vão menos 8 mm (4 mm de cada lado); antes saía curto.",
        "Pedidos: só dealers enviam pedido. Contas de cliente orçam e veem o contato de vendas (e-mail, WhatsApp e telefone) com o convite become a dealer."
      ],
      en: [
        "New Auditor (Help group on the toolbar): checks the project before sending and lists errors, warnings and tips — part bigger than the sheet or too small, long shelf span, short drawer front, duplicate toe kick, cabinet above the ceiling or past the wall, overlaps, tiny gaps between neighbors, misaligned tops and depths. View takes you to the cabinet; Fix solves it automatically when possible.",
        "The Auditor also warns about: parts inside each other (in the same cabinet or between neighboring cabinets), overlapping doors, two doors hinging on the same divider, end panels at the wrong depth (box + 1\") and horizontal panels loose on the wall (they need reinforced support, the designer's responsibility).",
        "Tutorial in the Help group of the toolbar, with over 230 questions and answers in Portuguese, English and Spanish, by category. If it isn't there, ask the AI from the Tutorial itself.",
        "Green perfect-join outline: shows over the red one when the selected cabinet touches its neighbor with the same height and depth (side by side) or the same width and depth (stacked).",
        "Height per wall: each wall can have its own ceiling height, and the 3D, the yellow area and the cabinet height limit follow that wall's height.",
        "End panels: the panel appears right when you click; on Done, if the side panel reaches the floor, you're asked whether to add 1\" below so it can be scribed on site if the floor is uneven.",
        "Front rail: with a drawer in the top opening it is always flat (the upright option is disabled).",
        "Reposition redone on the Promob model: right-drag from one cabinet and drop on another; X/Y/Z position and rotation relative to the reference cabinet, snapping to edges and zoomable views.",
        "AI project from PDF is more faithful: dimensions are copied from the PDF text, each view on the sheet is cropped and read in high resolution, and an automatic check fixes parts above the ceiling, over doors or windows, overlapping, or not matching a dimension. Anything left shows as a warning in the review.",
        "AI reading: two doors side by side become one 2-leaf door (no divider in the middle); outside kitchens it uses only Components boxes with a back and panels; off-floor pieces never get a toe kick; drawers never under 100 mm; low furniture outside kitchens gets a top; matching pieces get the same color; doors and windows are never covered.",
        "Mirror a room read from a PDF: the ↔ button on the room card recreates it flipped, if it came out reversed.",
        "The AI loading screen shows the current step, a progress bar and the time left.",
        "Locked sizes: cabinets that only accept sizes from a list (like the Pantry) always come in at the nearest listed value, whether from the AI, PDF, Promob, 2020 or SKU.",
        "Oven Tower (Classic) redone with full-height sides from floor to top: drawer at the bottom lined up with the 18\" drawer cabinet, oven niche and doors above. Its toe kick joins the base cabinets'.",
        "Base Stove Cabinet and Cooktop (Classic): a panel covers the front with a built-in oven in the middle.",
        "New Base Microwave in the Appliances tab: standard height, drawer at the bottom and microwave on top.",
        "Kitchens › Classic Base and Kitchens › Wall were removed from the catalog (the Kitchens family is now called Custom Kitchens) — use the revised Classic Kitchens.",
        "Catalog reorganized: Classic Kitchens (formerly NEW Classic) followed by the new Classic Vanities; the old Kitchens family is now Custom Kitchens.",
        "Blind corner: the filler comes in the door color.",
        "Closet rod: the rod is now the inside opening minus 8 mm (4 mm each side); it used to come out short.",
        "Orders: only dealers can send orders. Client accounts can quote and see the sales contact (e-mail, WhatsApp and phone) with the become a dealer invite."
      ],
      es: [
        "Nuevo Auditor (grupo Help de la barra): revisa el proyecto antes de enviarlo y lista errores, avisos y consejos — pieza mayor que la placa o demasiado pequeña, estante con mucha luz, frente de cajón bajo, zócalo duplicado, módulo sobre el techo o fuera de la pared, superposiciones, holguras pequeñas entre vecinos, topes y profundidades desalineados. Ver te lleva al módulo; Corregir lo resuelve solo cuando se puede.",
        "El Auditor también avisa: piezas una dentro de otra (en el mismo módulo o entre módulos vecinos), puertas superpuestas, dos puertas con bisagra en la misma división, tamponamiento fuera de profundidad (caja + 1\") y panel horizontal suelto en la pared (necesita fijación reforzada, responsabilidad del proyectista).",
        "Tutorial en el grupo Help de la barra, con más de 230 preguntas y respuestas en portugués, inglés y español, por categoría. Si no está, pregunta a la IA desde el mismo Tutorial.",
        "Contorno verde de encaje perfecto: aparece sobre el rojo cuando el módulo seleccionado toca al vecino con la misma altura y profundidad (lado a lado) o el mismo ancho y profundidad (arriba/abajo).",
        "Altura por pared: cada pared puede tener su propia altura de techo, y el 3D, el área amarilla y el límite de altura de los módulos siguen la altura de esa pared.",
        "Tamponamiento: el panel aparece al hacer clic; en Listo, si el lateral toca el piso, el sistema pregunta si quieres 1\" más hacia abajo para recortarlo en obra si el piso tiene desnivel.",
        "Travesaño frontal: con cajón en el hueco de arriba queda siempre acostado (la opción de pie queda deshabilitada).",
        "Reposicionar rehecho con el modelo de Promob: arrastra con el botón derecho desde un módulo y suelta en otro; posición X/Y/Z y giro respecto al módulo de referencia, encaje en los bordes y vistas con zoom.",
        "Proyecto desde PDF con IA más fiel: las cotas se copian del texto del PDF, cada vista de la lámina se recorta y se lee en alta resolución, y una verificación automática corrige piezas que pasan del techo, sobre puertas o ventanas, superpuestas o con medidas que no coinciden con la cota. Lo que quede aparece como aviso en la revisión.",
        "IA en la lectura: dos puertas lado a lado pasan a ser una puerta de 2 hojas (sin división en el medio); fuera de la cocina usa solo cajas de Componentes con fondo y paneles; las piezas fuera del piso nunca llevan zócalo; cajón nunca menor de 100 mm; mueble bajo fuera de la cocina lleva tapa; piezas iguales salen del mismo color; nunca cubre puertas ni ventanas.",
        "Espejar un ambiente leído del PDF: el botón ↔ de la tarjeta del ambiente lo recrea invertido, si salió al revés.",
        "La pantalla de carga de la IA muestra la etapa actual, una barra de progreso y el tiempo restante.",
        "Medidas fijas: los módulos que solo aceptan medidas de una lista (como la Pantry) entran siempre con el valor más cercano de la lista, vengan de la IA, el PDF, Promob, 2020 o el SKU.",
        "Oven Tower (Classic) rehecha con lateral entero del piso al tope: cajón abajo alineado con el drawer de 18\", nicho del horno y puertas arriba. Su zócalo se une con el de las bases.",
        "Base Stove Cabinet and Cooktop (Classic): un panel cubre el frente con un horno empotrado en el medio.",
        "Nuevo Base Microwave en la pestaña Appliances: altura normal, cajón abajo y microondas arriba.",
        "Kitchens › Classic Base y Kitchens › Wall salieron del catálogo (la familia Kitchens ahora se llama Custom Kitchens) — usa la Classic Kitchens, revisada.",
        "Catálogo reorganizado: Classic Kitchens (la antigua NEW Classic) y justo después la nueva Classic Vanities; la familia Kitchens antigua ahora es Custom Kitchens.",
        "Blind corner: el filler sale del color de las puertas.",
        "Barral de colgar: ahora mide el interior del hueco menos 8 mm (4 mm de cada lado); antes salía corto.",
        "Pedidos: solo los dealers envían pedidos. Las cuentas de cliente cotizan y ven el contacto de ventas (e-mail, WhatsApp y teléfono) con la invitación become a dealer."
      ]
    }
  },
  {
    version: '1.007',
    date: '2026-10-25',
    items: {
      pt: [
        "Canto 90°: a dobradiça de 165° agora aparece no orçamento e no relatório da fábrica com o nome do modelo (Dobradiça 165° soft close).",
        "Canto 90°: prateleira no meio do vão interno (antes ficava um pouco baixa) e fita de borda da prateleira e da base do lado esquerdo corrigida.",
        "Módulos de canto não mostram mais a opção de travessa deitada/em pé.",
        "Blind corner: o filler agora colide — o módulo ao lado encosta nele e não entra mais por dentro."
      ],
      en: [
        "90° corner: the 165° hinge now shows in the quote and in the factory report with its model name (165° soft close hinge).",
        "90° corner: shelf centered in the inside opening (it sat a little low) and the edge banding of the left shelf and bottom fixed.",
        "Corner cabinets no longer show the flat/upright front rail option.",
        "Blind corner: the filler now collides — the cabinet next to it butts against it instead of going inside it."
      ],
      es: [
        "Esquina 90°: la bisagra de 165° ahora aparece en el presupuesto y en el informe de fábrica con el nombre del modelo (bisagra 165° soft close).",
        "Esquina 90°: estante en el medio del hueco interior (quedaba un poco bajo) y canto del estante y de la base del lado izquierdo corregido.",
        "Los módulos de esquina ya no muestran la opción de travesaño acostado/de pie.",
        "Blind corner: el filler ahora choca — el módulo de al lado se apoya en él y ya no entra por dentro."
      ]
    }
  },
  {
    version: '1.006',
    date: '2026-10-25',
    items: {
      pt: [
        "Novo: bancada de pedra (menu Paredes → Bancada). Um clique e a pedra entra sozinha em todos os balcões — bases, ilhas, gabinetes de banheiro suspensos e por cima da lava-louças — 1\" à frente da porta (2\" à frente da caixa sem porta). 57 pedras: Cambria, Silestone, Caesarstone, MSI, granitos (Verde Ubatuba, Black Galaxy…), mármores, quartzitos (Taj Mahal…) e travertinos.",
        "Bancada: backsplash sem / baixo 4\" / até os aéreos (uma placa só, sem emenda, mais baixa embaixo da janela) e waterfall na ilha. Pia e cooktop ficam em cima da pedra, com o recorte da cuba. Só visual — não entra no orçamento.",
        "Bancada: nos cantos em L e U a pedra cobre o canto inteiro, mesmo sem móvel embaixo, e sai numa peça só — sem emenda e com o veio contínuo.",
        "Bancada no 3D: clique na pedra para selecionar; as setas vermelhas esticam ou encurtam as pontas, a frente e a parte de trás da ilha (banquetas). Delete tira a pedra daquele trecho.",
        "Visualização 3D: novo botão Apresentação — sombras suaves, luz de ambiente com reflexo e sem as linhas de contorno, para mostrar ao cliente. As teclas O (portas) e G (gavetas) também funcionam dentro da Visualização 3D.",
        "Visualização 3D: os botões Abrir portas / Abrir gavetas agora aparecem também para portas e gavetas feitas no Construtor (NEW Classic, Base 4 Drawers…).",
        "Piso: texturas refeitas, sem a repetição em faixas e com as réguas no mesmo tom; as réguas claras não estouram mais em branco no 3D.",
        "Base Cabinet Trash (NEW Classic): agora é um trash pull-out — caixa dovetail com 2 baldes, frente de gaveta e corrediça Häfele (1 par), larguras 15\" e 18\". A caixa entra na lista de compra com preço fixo por tamanho.",
        "Novos Base Cabinet Trash 1 Drawer 15\" (BWBD15) e 18\" (BWBD18): gaveta em cima e trash pull-out embaixo. Os 2 baldes ficam um na frente do outro. Item comprado sem preço aparece no orçamento com aviso.",
        "Base Spice Pull-out (NEW Classic): agora é um spice rack pull-out comprado de 9\" ou 12\" (3 bandejas), que abre como gaveta, com corrediça Häfele (1 par).",
        "Base 4 Drawers (NEW Classic): 4 gavetas iguais, sem travessa, alinhadas com o módulo de 2 gavetas.",
        "Novos módulos editáveis (NEW Classic): Wall Cabinet CUSTOM (largura e altura), Base Full High Cabinet CUSTOM e Base Cabinet CUSTOM (largura).",
        "Novo Base 3 Drawer Cooktop: frente falsa em cima, 2 gavetas e cooktop decorativo, de 24\" a 42\" (com 33\"). O Base 2 Drawer Cabinet Cooktop também ganhou o cooktop decorativo.",
        "Portas de 21\" a 24\": continuam com 1 porta, mas agora dá pra escolher 2 portas nas propriedades (e no New Quote).",
        "Módulos de pia (Sink, Full High Sink, Farm Sink, Corner Sink) mostram a pia decorativa. Decorativos dentro do módulo (pia, cooktop, micro-ondas) não entram no orçamento nem no pedido.",
        "Travessa de cima da frente deitada ou em pé (76 mm na frente): escolha no painel da direita. Nas sinks ela já vem em pé.",
        "Base Farm Sink refeito: frente falsa de 12\", pia farm de cerâmica com avental de 9\" pra fora e bancada aberta na frente em volta dela. Base Corner Sink saiu do catálogo (continua na importação do 2020).",
        "Blind corners: ficam a 4 3/4\" da parede do canto e já vêm com o filler de 3\" na frente; o rodapé do módulo encostado neles estica até o rodapé do blind. Canto 90°: portas abrem 165° com a dobradiça de 165 (também com outro modelo de porta). Base Lazy Susan saiu do catálogo (era igual ao Canto 90°). Bancada passa por cima de painel lateral e fecha o canto em L.",
        "Construtor: portas e frentes de gaveta empilhadas não se encostam mais na divisória horizontal — ficam com 4 mm de folga entre elas, no meio da divisória. A medida digitada no desenho do Construtor agora segue a unidade escolhida (polegadas com fração).",
        "Gaveta dovetail com veio de birch de verdade (mel/âmbar), em escala real.",
        "Barra do Projetos: Tela cheia foi para o fim da barra, ao lado do pino; menu Vista com ícone de tela."
      ],
      en: [
        "New: stone countertop (Walls menu → Countertop). One click and the stone goes on every counter — base cabinets, islands, floating bathroom vanities and over the dishwasher — 1\" past the door (2\" past the box when there is no door). 57 stones: Cambria, Silestone, Caesarstone, MSI, granites (Verde Ubatuba, Black Galaxy…), marbles, quartzites (Taj Mahal…) and travertines.",
        "Countertop: backsplash none / short 4\" / up to the uppers (one piece, no seams, lower under the window) and island waterfall. Sink and cooktop sit on the stone, with the sink cutout. Visual only — not in the quote.",
        "Countertop: in L and U corners the stone covers the whole corner, even with no cabinet under it, in one piece — no seam and continuous veining.",
        "Countertop in 3D: click the stone to select it; the red arrows stretch or shorten the ends, the front and the back of the island (seating). Delete removes the stone from that run.",
        "3D view: new Presentation button — soft shadows, ambient light with reflections and no outline lines, to show the client. The O (doors) and G (drawers) keys also work inside the 3D view.",
        "3D view: the Open doors / Open drawers buttons now also show for doors and drawers made in the Builder (NEW Classic, Base 4 Drawers…).",
        "Floor: textures redone, without the striped repetition and with planks in a more even tone; light planks no longer blow out to white in 3D.",
        "Base Cabinet Trash (NEW Classic): now a trash pull-out — dovetail box with 2 bins, drawer front and Häfele slides (1 pair), 15\" and 18\" wide. The box goes on the purchase list at a fixed price per size.",
        "New Base Cabinet Trash 1 Drawer 15\" (BWBD15) and 18\" (BWBD18): drawer on top, trash pull-out below. The 2 bins sit front and back. Purchased items with no price show in the quote with a warning.",
        "Base Spice Pull-out (NEW Classic): now a purchased 9\" or 12\" spice rack pull-out (3 shelves) that opens like a drawer, with Häfele slides (1 pair).",
        "Base 4 Drawers (NEW Classic): 4 equal drawers, no rail between them, lined up with the 2-drawer cabinet.",
        "New editable cabinets (NEW Classic): Wall Cabinet CUSTOM (width and height), Base Full High Cabinet CUSTOM and Base Cabinet CUSTOM (width).",
        "New Base 3 Drawer Cooktop: false front on top, 2 drawers and a decorative cooktop, 24\" to 42\" (including 33\"). The Base 2 Drawer Cabinet Cooktop also shows the decorative cooktop.",
        "21\" to 24\" doors: still 1 door by default, but you can now pick 2 doors in the properties panel (and in New Quote).",
        "Sink cabinets (Sink, Full High Sink, Farm Sink, Corner Sink) now show a decorative sink. Decorative items inside a cabinet (sink, cooktop, microwave) are left out of the quote and the order.",
        "Front rail flat or upright: choose it in the right panel. Sink cabinets come with it upright.",
        "Base Farm Sink redone: 12\" false front, ceramic farmhouse sink with a 9\" apron sticking out, and the countertop open at the front around it. Base Corner Sink removed from the catalog (still used by the 2020 import).",
        "Blind corners: kept 4 3/4\" from the corner wall and come with the 3\" filler on the front; the toe kick of the cabinet against them stretches to the blind's toe kick. 90° corner: doors open 165° with the 165° hinge (also with other door models). Base Lazy Susan removed from the catalog (same as the 90° corner). Countertop now covers side panels and closes the corner in a clean L.",
        "Builder: stacked doors and drawer fronts no longer touch at a horizontal divider — they keep a 4 mm gap, centered on the divider. The size you type on the Builder drawing now follows your unit (inches with fractions).",
        "Dovetail drawer with real birch grain (honey/amber), at real scale.",
        "Projects toolbar: Full screen moved to the end of the bar, next to the pin; View menu with a screen icon."
      ],
      es: [
        "Nuevo: encimera de piedra (menú Paredes → Encimera). Un clic y la piedra va sola en todas las encimeras — bases, islas, muebles de baño suspendidos y sobre el lavavajillas — 1\" delante de la puerta (2\" delante de la caja sin puerta). 57 piedras: Cambria, Silestone, Caesarstone, MSI, granitos (Verde Ubatuba, Black Galaxy…), mármoles, cuarcitas (Taj Mahal…) y travertinos.",
        "Encimera: salpicadero sin / bajo 4\" / hasta los altos (una sola pieza, sin juntas, más bajo bajo la ventana) y waterfall en la isla. Fregadero y placa quedan sobre la piedra, con el corte de la tarja. Solo visual — no entra en el presupuesto.",
        "Encimera: en las esquinas en L y U la piedra cubre toda la esquina, aunque no haya mueble debajo, en una sola pieza — sin juntas y con la veta continua.",
        "Encimera en el 3D: haz clic en la piedra para seleccionarla; las flechas rojas estiran o acortan las puntas, el frente y la parte de atrás de la isla (taburetes). Supr quita la piedra de ese tramo.",
        "Vista 3D: nuevo botón Presentación — sombras suaves, luz ambiente con reflejos y sin líneas de contorno, para mostrar al cliente. Las teclas O (puertas) y G (cajones) también funcionan dentro de la Vista 3D.",
        "Vista 3D: los botones Abrir puertas / Abrir cajones ahora aparecen también para puertas y cajones hechos en el Constructor (NEW Classic, Base 4 Drawers…).",
        "Piso: texturas rehechas, sin la repetición en franjas y con las tablas en un tono más parejo; las tablas claras ya no se ven blancas en el 3D.",
        "Base Cabinet Trash (NEW Classic): ahora es un basurero extraíble — caja dovetail con 2 cubos, frente de cajón y correderas Häfele (1 par), anchos 15\" y 18\". La caja va a la lista de compra con precio fijo por tamaño.",
        "Nuevos Base Cabinet Trash 1 Drawer 15\" (BWBD15) y 18\" (BWBD18): cajón arriba y basurero extraíble abajo. Los 2 cubos van uno delante del otro. Los artículos comprados sin precio aparecen en el presupuesto con aviso.",
        "Base Spice Pull-out (NEW Classic): ahora es un especiero extraíble comprado de 9\" o 12\" (3 bandejas), que abre como cajón, con correderas Häfele (1 par).",
        "Base 4 Drawers (NEW Classic): 4 cajones iguales, sin travesaño, alineados con el módulo de 2 cajones.",
        "Nuevos módulos editables (NEW Classic): Wall Cabinet CUSTOM (ancho y alto), Base Full High Cabinet CUSTOM y Base Cabinet CUSTOM (ancho).",
        "Nuevo Base 3 Drawer Cooktop: frente falso arriba, 2 cajones y cooktop decorativo, de 24\" a 42\" (con 33\"). El Base 2 Drawer Cabinet Cooktop también muestra el cooktop decorativo.",
        "Puertas de 21\" a 24\": siguen con 1 puerta, pero ahora se pueden elegir 2 puertas en las propiedades (y en New Quote).",
        "Los módulos de fregadero (Sink, Full High Sink, Farm Sink, Corner Sink) muestran el fregadero decorativo. Los decorativos dentro del módulo (fregadero, cooktop, microondas) no entran en el presupuesto ni en el pedido.",
        "Travesaño frontal acostado o de pie: elíjalo en el panel derecho. En los fregaderos ya viene de pie.",
        "Base Farm Sink rehecho: frente falso de 12\", fregadero farm de cerámica con faldón de 9\" hacia afuera y encimera abierta al frente alrededor. Base Corner Sink salió del catálogo (sigue en la importación del 2020).",
        "Blind corners: quedan a 4 3/4\" de la pared de la esquina y ya vienen con el filler de 3\" al frente; el zócalo del módulo junto a ellos se estira hasta el zócalo del blind. Esquina 90°: las puertas abren 165° con la bisagra de 165 (también con otro modelo de puerta). Base Lazy Susan salió del catálogo (era igual a la esquina 90°). La encimera cubre los paneles laterales y cierra la esquina en L.",
        "Constructor: puertas y frentes de cajón apilados ya no se tocan en la división horizontal — quedan con 4 mm de holgura entre ellos, en el medio de la división. La medida escrita en el dibujo del Constructor ahora sigue tu unidad (pulgadas con fracción).",
        "Cajón dovetail con veta de abedul de verdad (miel/ámbar), a escala real.",
        "Barra de Proyectos: Pantalla completa pasó al final de la barra, junto al pin; menú Vista con ícono de pantalla."
      ]
    }
  },
  {
    version: '1.005',
    date: '2026-10-24',
    items: {
      pt: [
        "Novo Orçamento: os módulos da linha NEW Classic agora entram completos — com portas, frentes de gaveta e prateleiras — no 3D, no preço, na miniatura e no pedido. O preço do Novo Orçamento passou a usar o mesmo cálculo da aba Projetos.",
        "Novo Orçamento: o 3D da configuração ficou fixo na tela, sem o ambiente em volta e sem zoom — só gira, abre portas e gavetas. Novo ícone no canto do 3D para escolher a quantidade de prateleiras, o lado de abertura da porta, o modelo de porta e o modelo de gaveta.",
        "Novo: tela de Atalhos (ícone de teclado na barra do Projetos, ou a tecla ?). Mostra todas as ferramentas com a tecla de cada uma e os gestos do mouse/trackpad (Windows e Mac). Dá para trocar qualquer atalho e escolher quais botões do mouse movem e giram a vista — fica salvo na sua conta e vale em qualquer computador.",
        "Novo: mover e girar a vista pelo teclado (Ctrl + setas move, Ctrl + Shift + setas gira) e mover o módulo selecionado com as setas (Shift + setas anda 10×). W leva o módulo para a próxima parede.",
        "Novo: Geometria da parede (menu Paredes → Geometria) — pilar, coluna redonda, viga, sanca/rebaixo, caixa de tubulação, mureta, arco de passagem, nicho, escada reta, corrimão e lareira. Ficam na cor da parede, não entram no orçamento nem no pedido, e são salvos no projeto. O Bloco saiu da biblioteca de móveis.",
        "Novo: piso do ambiente (menu Paredes → Piso) — 34 opções entre vinílico/laminado, madeira, porcelanato, cimento queimado e carpete, no tamanho real das réguas e peças, com o sentido das réguas ajustável. Fica salvo no projeto.",
        "Visualização 3D saiu de baixo do projeto e virou o item \"Visualização 3D\" no menu Render — abre por cima do projeto e fecha no Esc.",
        "Projetos: a troca de abertura da porta (esquerda/direita) agora aparece para cada porta sozinha, inclusive em torres com uma porta embaixo e outra em cima.",
        "Construtor: ícone da Divisória Stretcher na horizontal; o Painel Fixo foi para o grupo Frentes, com ícone sem puxador e sem dobradiça.",
        "Porta Lift (basculante): abre para cima, como o pistão de verdade, também no 3D do Projetos. Dobradiça de copo no topo (desenho e furação da porta e do tampo) e 2 mecanismos Blum AVENTOS HK-XS por porta (o modelo certo é escolhido pelo tamanho e peso da porta), com as placas de fixação, somados no orçamento do móvel."
      ],
      en: [
        "New Quote: NEW Classic cabinets now come complete — doors, drawer fronts and shelves — in the 3D view, the price, the thumbnail and the order. New Quote pricing now uses the same calculation as the Projects tab.",
        "New Quote: the configuration 3D view is now fixed on screen, with no room around it and no zoom — it only rotates and opens doors and drawers. A new icon in the corner of the 3D view lets you choose the number of shelves, the door swing, the door model and the drawer box.",
        "New: Shortcuts screen (keyboard icon on the Projects toolbar, or the ? key). It lists every tool with its key and the mouse/trackpad gestures (Windows and Mac). You can change any shortcut and choose which mouse buttons move and rotate the view — saved to your account and works on any computer.",
        "New: move and rotate the view with the keyboard (Ctrl + arrows moves, Ctrl + Shift + arrows rotates) and move the selected cabinet with the arrows (Shift + arrows moves 10×). W sends the cabinet to the next wall.",
        "New: Wall geometry (Walls menu → Geometry) — pillar, round column, beam, soffit/bulkhead, pipe chase, half wall, archway, niche, straight stairs, handrail and fireplace. They take the wall color, stay out of the quote and order, and are saved with the project. The Block was removed from the furniture library.",
        "New: room floor (Walls menu → Floor) — 34 options across vinyl plank/laminate, wood, porcelain, polished concrete and carpet, at the real plank/tile size, with adjustable plank direction. Saved with the project.",
        "The 3D view moved from below the project to the \"3D view\" item in the Render menu — it opens on top of the project and closes with Esc.",
        "Projects: the door swing toggle (left/right) now shows for each single door, including tall units with one door at the bottom and another at the top.",
        "Builder: the Stretcher Divider icon is now horizontal; Fixed Panel moved to the Fronts group, with an icon without handle or hinges.",
        "Lift door: opens upward like the real gas strut, in the Projects 3D view too. Cup hinges at the top (drawing and drilling on the door and the top panel) and 2 Blum AVENTOS HK-XS lift mechanisms per door (the right model is picked from the door size and weight), with mounting plates, added to the cabinet quote."
      ],
      es: [
        "Nuevo Presupuesto: los módulos de la línea NEW Classic ahora vienen completos — con puertas, frentes de cajón y estantes — en el 3D, el precio, la miniatura y el pedido. El precio del Nuevo Presupuesto usa el mismo cálculo de la pestaña Proyectos.",
        "Nuevo Presupuesto: el 3D de la configuración quedó fijo en pantalla, sin el ambiente alrededor y sin zoom — solo gira y abre puertas y cajones. Nuevo ícono en la esquina del 3D para elegir la cantidad de estantes, el lado de apertura de la puerta, el modelo de puerta y el modelo de cajón.",
        "Nuevo: pantalla de Atajos (ícono de teclado en la barra de Proyectos, o la tecla ?). Muestra todas las herramientas con su tecla y los gestos del ratón/trackpad (Windows y Mac). Se puede cambiar cualquier atajo y elegir qué botones del ratón mueven y giran la vista — se guarda en tu cuenta y vale en cualquier computadora.",
        "Nuevo: mover y girar la vista con el teclado (Ctrl + flechas mueve, Ctrl + Shift + flechas gira) y mover el módulo seleccionado con las flechas (Shift + flechas avanza 10×). W lleva el módulo a la siguiente pared.",
        "Nuevo: Geometría de la pared (menú Paredes → Geometría) — pilar, columna redonda, viga, plafón, caja de tuberías, muro bajo, arco de paso, nicho, escalera recta, pasamanos y chimenea. Toman el color de la pared, no entran en el presupuesto ni en el pedido y se guardan en el proyecto. El Bloque salió de la biblioteca de muebles.",
        "Nuevo: piso del ambiente (menú Paredes → Piso) — 34 opciones entre vinílico/laminado, madera, porcelanato, cemento pulido y alfombra, con el tamaño real de tablas y piezas y sentido ajustable. Se guarda en el proyecto.",
        "La vista 3D salió de debajo del proyecto y pasó al ítem \"Vista 3D\" del menú Render — abre encima del proyecto y se cierra con Esc.",
        "Proyectos: el cambio de apertura de la puerta (izquierda/derecha) ahora aparece para cada puerta sola, incluso en torres con una puerta abajo y otra arriba.",
        "Creador: el ícono de la División Stretcher quedó horizontal; el Panel Fijo pasó al grupo Frentes, con ícono sin tirador ni bisagra.",
        "Puerta Lift (basculante): abre hacia arriba como el pistón real, también en el 3D de Proyectos. Bisagra de cazoleta arriba (dibujo y perforación de la puerta y del techo) y 2 mecanismos Blum AVENTOS HK-XS por puerta (el modelo correcto se elige por el tamaño y peso de la puerta), con las placas de fijación, sumados al presupuesto del mueble."
      ]
    }
  },
  {
    version: '1.004',
    date: '2026-09-30',
    items: {
      pt: [
        "Novo módulo Aéreo de Canto 45°: porta na diagonal (encaixada no vão entre as laterais), dobradiça 135° com amortecedor, prateleira chanfrada e veio da porta na vertical.",
        "Novo módulo Base de Canto 90° (em L): duas portas com dobradiça 165°, larguras de cada lado independentes, prateleiras, e opção de rodapé (toe) ou pés plásticos.",
        "Nova ferramenta LED embutido na barra do módulo: qualquer peça (base, prateleira, lateral, fundo, porta), em qualquer face, na horizontal ou na vertical, com distância e margem de cada ponta separadas, e quantos LEDs precisar na mesma peça. Botões Top/Under, vista 2D da peça com o LED tracejado e as cotas (dá pra arrastar a linha e as pontas com o mouse), e o 3D gira por baixo. O LED aparece no 3D e na foto realista, o rasgo sai no arquivo da máquina e a usinagem por metro entra no orçamento.",
        "Novo: conectar um módulo a qualquer face de outro módulo ou parede (botão direito), com a janela \"Reposicionar\" em duas vistas para ajustar a posição e girar.",
        "Novo: duplicar módulo agora pergunta a direção (esquerda, direita, cima, baixo, frente, atrás) e quantas cópias.",
        "Novo: Ctrl+C num módulo e Ctrl+V no ponto do ambiente onde está o mouse para colar uma cópia ali.",
        "Novo: clicar numa parede ou no piso mostra nome e medidas no canto do visualizador 3D; a parede pode ser esticada pelas setas das pontas sem mexer os móveis.",
        "Novo: clicar numa peça da listagem de peças faz ela piscar no desenho 3D.",
        "Arrastar um módulo até a esquina agora trava no canto, sem pular sozinho para a parede vizinha.",
        "Peças chanfradas e em L saem com o contorno certo no arquivo da máquina; furação de borda a borda entre bases e travessas vizinhas; travessa longa vai até o fundo.",
        "Corrigido: salvar/atualizar projeto podia mostrar sucesso sem gravar — agora avisa quando não foi salvo.",
        "Corrigido: porta inserida no Construtor depois de ajustar o vão saía na posição antiga.",
        "Corrigido: fita de borda aparecendo trocada em peças longas no 3D, e contra-furo fantasma em peças estreitas."
      ],
      en: [
        "New 45° Corner Wall Cabinet: diagonal door (fitted in the opening between the sides), 135° soft-close hinge, chamfered shelf and vertical door grain.",
        "New 90° Corner Base Cabinet (L-shaped): two doors with 165° hinges, independent widths for each side, shelves, and toe kick or plastic legs option.",
        "New built-in LED tool in the module toolbar: any part (bottom, shelf, side, back, door), on either face, horizontal or vertical, with its own distance and a separate margin at each end, and as many LEDs as needed on the same part. Top/Under buttons, 2D view of the part with the LED dashed and dimensioned (drag the line and its ends with the mouse), and the 3D rotates to look underneath. The LED shows in 3D and in the photorealistic render, the groove goes into the machine file and machining per meter is added to the quote.",
        "New: connect a module to any face of another module or wall (right click), with the \"Reposition\" window in two views to adjust position and rotate.",
        "New: duplicating a module now asks for the direction (left, right, up, down, front, back) and how many copies.",
        "New: Ctrl+C on a module and Ctrl+V at the spot in the room where the mouse is to paste a copy there.",
        "New: clicking a wall or the floor shows its name and size in the corner of the 3D viewer; walls can be stretched with the end arrows without moving the furniture.",
        "New: clicking a piece in the parts list makes it blink in the 3D drawing.",
        "Dragging a module to the corner now stops at the corner, without jumping to the next wall on its own.",
        "Chamfered and L-shaped pieces get the right outline in the machine file; edge-to-edge drilling between neighboring bottoms and stretchers; the long stretcher now reaches the back panel.",
        "Fixed: saving/updating a project could show success without saving — it now warns when nothing was saved.",
        "Fixed: a door inserted in the Builder after adjusting the opening came out in the old position.",
        "Fixed: edge banding showing on the wrong side of long pieces in 3D, and phantom counter-holes on narrow pieces."
      ],
      es: [
        "Nuevo módulo Aéreo de Esquina 45°: puerta en diagonal (encajada en el hueco entre los laterales), bisagra 135° con cierre suave, estante chaflanado y veta de la puerta en vertical.",
        "Nuevo módulo Base de Esquina 90° (en L): dos puertas con bisagra 165°, anchos independientes de cada lado, estantes y opción de zócalo o patas plásticas.",
        "Nueva herramienta LED empotrado en la barra del módulo: cualquier pieza (base, estante, lateral, fondo, puerta), en cualquier cara, horizontal o vertical, con distancia y margen de cada punta por separado, y tantos LED como hagan falta en la misma pieza. Botones Top/Under, vista 2D de la pieza con el LED punteado y acotado (se arrastra la línea y sus puntas con el mouse), y el 3D gira por debajo. El LED aparece en el 3D y en la foto realista, la ranura sale en el archivo de la máquina y el mecanizado por metro entra en el presupuesto.",
        "Nuevo: conectar un módulo a cualquier cara de otro módulo o pared (botón derecho), con la ventana \"Reposicionar\" en dos vistas para ajustar la posición y girar.",
        "Nuevo: duplicar módulo ahora pregunta la dirección (izquierda, derecha, arriba, abajo, adelante, atrás) y cuántas copias.",
        "Nuevo: Ctrl+C en un módulo y Ctrl+V en el punto del ambiente donde está el mouse para pegar una copia allí.",
        "Nuevo: hacer clic en una pared o en el piso muestra nombre y medidas en la esquina del visor 3D; la pared se puede estirar con las flechas de las puntas sin mover los muebles.",
        "Nuevo: hacer clic en una pieza de la lista de piezas la hace parpadear en el dibujo 3D.",
        "Arrastrar un módulo hasta la esquina ahora se detiene en el rincón, sin saltar solo a la pared vecina.",
        "Piezas chaflanadas y en L salen con el contorno correcto en el archivo de la máquina; perforación de canto a canto entre bases y travesaños vecinos; el travesaño largo llega hasta el fondo.",
        "Corregido: guardar/actualizar el proyecto podía mostrar éxito sin guardar — ahora avisa cuando no se guardó.",
        "Corregido: la puerta insertada en el Constructor después de ajustar el hueco salía en la posición anterior.",
        "Corregido: tapacanto apareciendo del lado equivocado en piezas largas en el 3D, y contraperforación fantasma en piezas angostas."
      ]
    }
  },
  {
    version: '1.003',
    date: '2026-09-07',
    items: {
      pt: [
        'Barra de ferramentas da tela de Projetos reorganizada em categorias (Paredes, Vista, Ferramentas, Camadas, Render, Orçamento, Projeto), com um textinho identificando cada grupo.',
        'Novo botão "Refazer" ao lado do "Desfazer", pra reverter um desfazer feito a mais.',
        'Corrigido a exportação para o SketchUp: uma caixa invisível usada só pra clicar no móvel na tela não sai mais junto como um bloco sólido atrapalhando o desenho.',
        'Corrigido o ícone do menu "Visual" que aparecia mais baixo que os outros ícones da categoria Vista.',
        'Na categoria Camadas, ocultar um móvel agora destaca o botão em rosa, igual aos outros indicadores da barra.',
        'Botão "Enviar pro pedido" passou a usar o mesmo ícone preto e branco dos outros botões da barra, sem o fundo preto.',
        'Corrigido bug que, depois de gerar uma Proposta, trocava o ícone do botão pela palavra "Proposal" e não voltava mais sem recarregar a página.',
        'Ícones da barra reaproximados do texto de cada categoria, ocupando um pouco menos de altura.',
        'Corrigido a exportação para o SketchUp: peças com o mesmo acabamento agora viram UM material só (antes cada peça virava um material separado, mesmo usando a mesma textura, e era preciso trocar face por face).',
        'Corrigido a exportação para o SketchUp: textura que ainda estivesse carregando no momento do export não sai mais como "imagem não encontrada" no material.',
        'Novo: ferramenta de Régua na categoria Ferramentas — clique em 2 pontos do desenho pra ver a distância entre eles. O ponto desliza acompanhando o mouse ao longo da aresta (não pula mais pro canto mais próximo), com ímã só perto das pontas e do meio da aresta, uma linha guia mostrando o alinhamento, dá pra arrastar um ponto já marcado pra ajustar, e um botão "Limpar cotas" pra apagar as medições.',
        'Novo: botão "Print" na categoria Render — tira uma foto da vista atual (portas, móveis ocultos e estilo de traço exatamente como estão na tela) e guarda direto na galeria de fotos realistas.',
        'Câmera do visualizador de projeto agora gira quase até ficar totalmente de frente/paralela a uma parede, sem parar sempre um pouco de cima.',
        'Régua: agora dá pra clicar na linha da medição e arrastar pra afastar o traço/número da peça (sem mudar os pontos medidos), e clicar numa medição e apertar Delete pra apagar só ela.',
        'Corrigido a régua: ao ocultar uma camada (ex.: Porta/Frente) pra ver os internos do móvel, ela agora ignora de vez as peças ocultas — antes o clique ainda "via" a peça escondida, como se ela ainda estivesse lá.',
        'Corrigido a régua: selecionar e apagar (Delete) uma medição já feita agora funciona mesmo com a ferramenta de régua desligada — antes só dava pra mexer numa medição existente com a régua ligada.',
        'Modal "Novidades" (esta lista aqui) agora aparece traduzido no idioma da conta, em vez de sempre em português.',
        'Exportação para o SketchUp ganhou um botão "Cor sólida" ao lado: liga pra exportar sem as imagens de textura, usando no lugar uma cor parecida com cada textura — útil quando a textura chega toda preta/"não encontrada" ao importar no SketchUp.'
      ],
      en: [
        'Projects screen toolbar reorganized into categories (Walls, View, Tools, Layers, Render, Budget, Project), with a small label identifying each group.',
        'New "Redo" button next to "Undo", to bring back a change you undid one too many times.',
        'Fixed SketchUp export: an invisible box used only for clicking the piece on screen no longer comes along as a solid block cluttering the drawing.',
        'Fixed the "Style" menu icon that was sitting lower than the other icons in the View category.',
        'In the Layers category, hiding a piece of furniture now highlights the button in pink, like the other indicators in the toolbar.',
        'The "Send to order" button now uses the same black-and-white icon as the other toolbar buttons, without the black background.',
        'Fixed a bug where, after generating a Proposal, the button icon got replaced by the word "Proposal" and never came back without reloading the page.',
        'Toolbar icons moved closer to each category label, taking up a bit less height.',
        'Fixed SketchUp export: pieces with the same finish now become a SINGLE material (before, each piece became a separate material even when using the same texture, and you had to swap it face by face).',
        'Fixed SketchUp export: a texture still loading at the moment of export no longer shows up as "image not found" on the material.',
        'New: Ruler tool in the Tools category — click 2 points on the drawing to see the distance between them. The point slides along with the mouse following the edge (it no longer jumps to the nearest corner), with a magnet only near the ends and the middle of the edge, a guide line showing the alignment, you can drag an already-placed point to adjust it, and a "Clear measurements" button to remove them.',
        'New: "Print" button in the Render category — takes a photo of the current view (doors, hidden furniture and outline style exactly as shown on screen) and saves it straight to the photorealistic gallery.',
        'The project viewer camera now rotates almost all the way to a fully front-on/parallel view of a wall, instead of always stopping a bit from above.',
        'Ruler: you can now click the measurement line and drag it to move the line/number away from the piece (without changing the measured points), and click a measurement and press Delete to remove just that one.',
        'Fixed the ruler: hiding a layer (e.g. Door/Front) to see the inside of a piece of furniture now makes it fully ignore the hidden pieces — before, clicks could still "see" the hidden piece, as if it were still there.',
        'Fixed the ruler: selecting and deleting (Delete) an existing measurement now works even with the ruler tool turned off — before, you could only interact with an existing measurement while the ruler was on.',
        'The "What\'s New" modal (this list) now shows up translated in the account\'s language, instead of always in Portuguese.',
        'SketchUp export now has a "Solid color" toggle next to it: turn it on to export without texture images, using a similar solid color instead for each texture — useful when textures come in all black/"not found" after importing into SketchUp.'
      ],
      es: [
        'Barra de herramientas de la pantalla de Proyectos reorganizada en categorías (Paredes, Vista, Herramientas, Capas, Render, Presupuesto, Proyecto), con un textito identificando cada grupo.',
        'Nuevo botón "Rehacer" al lado de "Deshacer", para revertir un deshacer hecho de más.',
        'Corregida la exportación a SketchUp: una caja invisible usada solo para hacer clic en el mueble en la pantalla ya no sale junto como un bloque sólido que estorba el dibujo.',
        'Corregido el ícono del menú "Estilo" que aparecía más abajo que los demás íconos de la categoría Vista.',
        'En la categoría Capas, ocultar un mueble ahora resalta el botón en rosa, igual que los demás indicadores de la barra.',
        'El botón "Enviar al pedido" ahora usa el mismo ícono blanco y negro de los demás botones de la barra, sin el fondo negro.',
        'Corregido un error que, después de generar una Propuesta, cambiaba el ícono del botón por la palabra "Proposal" y no volvía sin recargar la página.',
        'Íconos de la barra reacercados al texto de cada categoría, ocupando un poco menos de altura.',
        'Corregida la exportación a SketchUp: piezas con el mismo acabado ahora se convierten en UN solo material (antes cada pieza se convertía en un material separado, aunque usara la misma textura, y había que cambiarlo cara por cara).',
        'Corregida la exportación a SketchUp: una textura que todavía estuviera cargando en el momento de exportar ya no aparece como "imagen no encontrada" en el material.',
        'Nuevo: herramienta de Regla en la categoría Herramientas — haz clic en 2 puntos del dibujo para ver la distancia entre ellos. El punto se desliza siguiendo el mouse a lo largo de la arista (ya no salta a la esquina más cercana), con un imán solo cerca de las puntas y del medio de la arista, una línea guía mostrando la alineación, se puede arrastrar un punto ya marcado para ajustarlo, y un botón "Borrar cotas" para eliminar las mediciones.',
        'Nuevo: botón "Print" en la categoría Render — toma una foto de la vista actual (puertas, muebles ocultos y estilo de trazo exactamente como están en la pantalla) y la guarda directo en la galería de fotos realistas.',
        'La cámara del visualizador de proyecto ahora gira casi hasta quedar totalmente de frente/paralela a una pared, sin detenerse siempre un poco desde arriba.',
        'Regla: ahora se puede hacer clic en la línea de la medición y arrastrarla para alejar el trazo/número de la pieza (sin cambiar los puntos medidos), y hacer clic en una medición y presionar Delete para borrar solo esa.',
        'Corregida la regla: al ocultar una capa (ej.: Puerta/Frente) para ver el interior del mueble, ahora ignora por completo las piezas ocultas — antes el clic todavía "veía" la pieza escondida, como si siguiera ahí.',
        'Corregida la regla: seleccionar y borrar (Delete) una medición ya hecha ahora funciona incluso con la herramienta de regla apagada — antes solo se podía interactuar con una medición existente con la regla encendida.',
        'El modal "Novedades" (esta lista) ahora aparece traducido en el idioma de la cuenta, en vez de siempre en portugués.',
        'La exportación a SketchUp ahora tiene un botón "Color sólido" al lado: actívalo para exportar sin las imágenes de textura, usando en su lugar un color parecido a cada textura — útil cuando la textura llega toda negra/"no encontrada" al importar en SketchUp.'
      ]
    }
  },
  {
    version: '1.002',
    date: '2026-09-07',
    items: {
      pt: [
        'Corrigido bug que fazia o menu "Visual" (estilos de desenho: textura, contorno fino/grosso, técnico) sumir da barra de ferramentas em telas de notebook.',
        'Novo botão "Exportar SketchUp" na tela de Projetos: baixa o móvel/ambiente 3D com as texturas, pronto pra abrir no SketchUp.'
      ],
      en: [
        'Fixed a bug that made the "Style" menu (drawing styles: texture, thin/thick outline, technical) disappear from the toolbar on laptop screens.',
        'New "Export SketchUp" button on the Projects screen: downloads the 3D furniture/room with textures, ready to open in SketchUp.'
      ],
      es: [
        'Corregido un error que hacía que el menú "Estilo" (estilos de dibujo: textura, contorno fino/grueso, técnico) desapareciera de la barra de herramientas en pantallas de notebook.',
        'Nuevo botón "Exportar SketchUp" en la pantalla de Proyectos: descarga el mueble/ambiente 3D con las texturas, listo para abrir en SketchUp.'
      ]
    }
  },
  {
    version: '1.001',
    date: '2026-09-07',
    items: {
      pt: [
        'Número da versão do portal agora aparece na tela.',
        'Botão de novidades ao lado da versão, com o histórico do que mudou em cada versão.'
      ],
      en: [
        'The portal\'s version number now appears on the screen.',
        'A "What\'s new" button next to the version, with the history of what changed in each version.'
      ],
      es: [
        'El número de versión del portal ahora aparece en la pantalla.',
        'Botón de novedades al lado de la versión, con el historial de lo que cambió en cada versión.'
      ]
    }
  }
];
