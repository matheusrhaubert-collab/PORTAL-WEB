// Banco extra de perguntas do Tutorial (Help). Gerado em lotes (lote 1 = 156, lote 2 = 79, lote 3 = 30 em 15/11, lote 4 = 22 em 24/11, lote 5 = 11 novas + 5 revistas em 28/11, lote 6 = 12 em 29/11, +1 proposta da pasta 29/11); cada item tem resposta escrita (resp) em pt/en/es.
// Formato: {id, cat, alvo, kw, pt, en, es, resp:{pt,en,es}}. Carregado antes do portal-24, que funde em HELPER_PERGUNTAS.
window.HELPER_PERGUNTAS_EXTRA = [
 {
  "id": "x-projeto-o-que-e",
  "cat": "projeto",
  "alvo": null,
  "kw": "o que e projeto aba projetos what is project que es proyecto",
  "pt": "O que é a aba Projetos?",
  "en": "What is the Projects tab?",
  "es": "¿Qué es la pestaña Proyectos?",
  "resp": {
   "pt": "É onde você monta o ambiente completo: paredes, módulos, cores, iluminação e o preço de tudo junto. O orçamento rápido de um módulo só fica em New Quote.",
   "en": "It is where you build the whole room: walls, cabinets, colors, lighting and the total price. A quick quote for a single cabinet lives in New Quote.",
   "es": "Es donde armas el ambiente completo: paredes, módulos, colores, iluminación y el precio total. El presupuesto rápido de un solo módulo está en New Quote."
  }
 },
 {
  "id": "x-projeto-autosave",
  "cat": "projeto",
  "alvo": "#po-proj-toolbar-save-btn",
  "kw": "salva sozinho automatico autosave perder trabalho auto save lose work guarda solo",
  "pt": "O projeto salva sozinho?",
  "en": "Does the project save automatically?",
  "es": "¿El proyecto se guarda solo?",
  "resp": {
   "pt": "Não. Salve com o botão Salvar na barra (ícone de disquete) ou Ctrl+S. Ao salvar, a tela trava com a janela Salvando… e só libera quando o salvamento terminou de verdade. Se tentar fechar ou recarregar a página com alteração não salva, o navegador avisa.",
   "en": "No. Save with the Save button on the toolbar (disk icon) or Ctrl+S. While saving, the screen locks with a Saving… window and only frees up when the save is really done. If you try to close or reload the page with unsaved changes, the browser warns you.",
   "es": "No. Guarda con el botón Guardar de la barra (ícono de disquete) o Ctrl+S. Al guardar, la pantalla se bloquea con la ventana Guardando… y solo se libera cuando terminó de verdad. Si intentas cerrar o recargar la página con cambios sin guardar, el navegador avisa."
  }
 },
 {
  "id": "x-projeto-undo",
  "cat": "projeto",
  "alvo": "#po-proj-undo-btn",
  "kw": "desfazer voltar atras ctrl z undo redo deshacer",
  "pt": "Como desfaço a última ação?",
  "en": "How do I undo the last action?",
  "es": "¿Cómo deshago la última acción?",
  "resp": {
   "pt": "Ctrl+Z desfaz e Ctrl+Y (ou Ctrl+Shift+Z) refaz. Os botões ↶ ↷ da barra fazem o mesmo. Vale pra mover, redimensionar, apagar, trocar cor e o Construtor.",
   "en": "Ctrl+Z undoes and Ctrl+Y (or Ctrl+Shift+Z) redoes. The ↶ ↷ toolbar buttons do the same. It covers move, resize, delete, color changes and the Builder.",
   "es": "Ctrl+Z deshace y Ctrl+Y (o Ctrl+Shift+Z) rehace. Los botones ↶ ↷ de la barra hacen lo mismo. Vale para mover, redimensionar, borrar, cambiar color y el Constructor."
  }
 },
 {
  "id": "x-projeto-pasta-cliente",
  "cat": "projeto",
  "alvo": "#po-proj-fav-list",
  "kw": "pasta cliente meus projetos organizar folder client my projects carpeta",
  "pt": "Como organizo os projetos por cliente?",
  "en": "How do I organize projects by client?",
  "es": "¿Cómo organizo los proyectos por cliente?",
  "resp": {
   "pt": "Na Central de Pedidos, abra o projeto pela seta ▾ e clique em Ações › Pasta: escreva o nome da pasta (nova ou já existente) e salve. Dá pra trocar de pasta quantas vezes quiser. Pra achar tudo de um cliente, use o filtro Cliente no topo.",
   "en": "In the Order Center, open the project with the ▾ arrow and click Actions › Folder: type the folder name (new or existing) and save. You can change folders as often as you like. To find everything for one client, use the Client filter at the top.",
   "es": "En la Central de Pedidos, abre el proyecto con la flecha ▾ y haz clic en Acciones › Carpeta: escribe el nombre de la carpeta (nueva o existente) y guarda. Puedes cambiarla cuantas veces quieras. Para encontrar todo de un cliente, usa el filtro Cliente arriba."
  }
 },
 {
  "id": "x-projeto-renomear",
  "cat": "projeto",
  "alvo": "#po-proj-fav-list",
  "kw": "renomear nome projeto rename name renombrar",
  "pt": "Como renomeio um projeto?",
  "en": "How do I rename a project?",
  "es": "¿Cómo renombro un proyecto?",
  "resp": {
   "pt": "Em Meus projetos, abra o projeto e salve de novo com o nome novo (Salvar como). O antigo pode ser apagado na lista.",
   "en": "In My Projects, open it and save again with the new name (Save as). Delete the old one from the list.",
   "es": "En Mis proyectos, ábrelo y guárdalo de nuevo con el nombre nuevo (Guardar como). El viejo se borra en la lista."
  }
 },
 {
  "id": "x-projeto-apagar",
  "cat": "projeto",
  "alvo": "#po-proj-fav-list",
  "kw": "apagar excluir deletar projeto delete remove project borrar",
  "pt": "Como apago um projeto salvo?",
  "en": "How do I delete a saved project?",
  "es": "¿Cómo borro un proyecto guardado?",
  "resp": {
   "pt": "Na Central de Pedidos, abra o projeto pela seta ▾ e clique em Ações › Excluir. Projeto que já virou pedido não pode ser excluído; ele continua no pedido (dá pra voltar o pedido pra design em Ações do quadro Pedido de fábrica enquanto não estiver pago).",
   "en": "In the Order Center, open the project with the ▾ arrow and click Actions › Delete. A project that already became an order cannot be deleted; it stays in the order (you can send the order back to design in Actions of the Factory order box while it is unpaid).",
   "es": "En la Central de Pedidos, abre el proyecto con la flecha ▾ y haz clic en Acciones › Eliminar. Un proyecto que ya se convirtió en pedido no se puede eliminar; queda en el pedido (puedes volver el pedido a diseño en Acciones del recuadro Pedido de fábrica mientras no esté pagado)."
  }
 },
 {
  "id": "x-projeto-compartilhar",
  "cat": "projeto",
  "alvo": "#po-proj-share-btn",
  "kw": "compartilhar codigo enviar colega share code send compartir",
  "pt": "Como compartilho um projeto com outra pessoa?",
  "en": "How do I share a project with someone?",
  "es": "¿Cómo comparto un proyecto con otra persona?",
  "resp": {
   "pt": "Use Compartilhar na barra: ele gera um código. A outra pessoa cola o código em Importar por código e abre uma cópia do projeto.",
   "en": "Use Share on the toolbar: it creates a code. The other person pastes it in Import by code and opens a copy of the project.",
   "es": "Usa Compartir en la barra: genera un código. La otra persona lo pega en Importar por código y abre una copia del proyecto."
  }
 },
 {
  "id": "x-projeto-referencias",
  "cat": "projeto",
  "alvo": "#po-proj-ref-btn",
  "kw": "referencias imagens anexar fotos proposta references images attach referencias",
  "pt": "Pra que servem as imagens de Referência do projeto?",
  "en": "What are the project Reference images for?",
  "es": "¿Para qué sirven las imágenes de Referencia?",
  "resp": {
   "pt": "São fotos ou pranchas do cliente anexadas ao projeto. Entram na Proposta em PDF e ajudam quem produz. Projetos criados de PDF já recebem as páginas como referência.",
   "en": "They are the client's photos or drawings attached to the project. They go into the PDF Proposal and help production. Projects created from a PDF get its pages as references automatically.",
   "es": "Son fotos o planos del cliente adjuntos al proyecto. Entran en la Propuesta en PDF y ayudan a producción. Los proyectos creados desde PDF reciben sus páginas como referencia."
  }
 },
 {
  "id": "x-projeto-atalhos",
  "cat": "projeto",
  "alvo": "#po-proj-shortcuts-btn",
  "kw": "atalhos teclado mouse configurar shortcuts keyboard atajos",
  "pt": "Onde configuro os atalhos de teclado e mouse?",
  "en": "Where do I set keyboard and mouse shortcuts?",
  "es": "¿Dónde configuro los atajos de teclado y mouse?",
  "resp": {
   "pt": "Na barra, botão Atalhos. Dá pra trocar teclas das ferramentas, escolher qual botão do mouse gira/move a câmera, e ativar o arraste livre ao segurar um módulo.",
   "en": "On the toolbar, Shortcuts. You can remap tool keys, choose which mouse button orbits/pans, and enable free drag when holding a cabinet.",
   "es": "En la barra, Atajos. Puedes cambiar teclas, elegir qué botón del mouse gira/mueve la cámara y activar el arrastre libre al sostener un módulo."
  }
 },
 {
  "id": "x-projeto-tela-cheia",
  "cat": "projeto",
  "alvo": "#po-proj-fullscreen-btn",
  "kw": "tela cheia fullscreen maximizar pantalla completa",
  "pt": "Como deixo o 3D em tela cheia?",
  "en": "How do I make the 3D full screen?",
  "es": "¿Cómo pongo el 3D en pantalla completa?",
  "resp": {
   "pt": "Botão de tela cheia no fim da barra (⛶). Esc sai.",
   "en": "Full-screen button at the end of the toolbar (⛶). Esc exits.",
   "es": "Botón de pantalla completa al final de la barra (⛶). Esc sale."
  }
 },
 {
  "id": "x-projeto-ipad",
  "cat": "projeto",
  "alvo": null,
  "kw": "ipad tablet toque dedo touch tablet",
  "pt": "Funciona no iPad?",
  "en": "Does it work on the iPad?",
  "es": "¿Funciona en iPad?",
  "resp": {
   "pt": "Sim. Toque curto seleciona, segurar arma o arraste livre (leva pra outra parede ou pro chão), dois dedos giram/aproximam a câmera e o modo Câmera deixa o dedo só pra câmera.",
   "en": "Yes. A short tap selects, holding arms free drag (to another wall or the floor), two fingers orbit/zoom, and Camera mode gives the finger to the camera only.",
   "es": "Sí. Toque corto selecciona, mantener activa el arrastre libre (a otra pared o al piso), dos dedos giran/acercan y el modo Cámara deja el dedo solo para la cámara."
  }
 },
 {
  "id": "x-parede-altura-propria",
  "cat": "paredes",
  "alvo": "#po-proj-wall-editor-btn",
  "kw": "altura parede diferente baixa meia parede wall height different low half pared altura",
  "pt": "Como faço uma parede mais baixa que as outras?",
  "en": "How do I make one wall lower than the others?",
  "es": "¿Cómo hago una pared más baja que las otras?",
  "resp": {
   "pt": "No editor de paredes, selecione a parede e preencha Altura desta parede. Paredes sem valor próprio seguem o pé-direito do ambiente.",
   "en": "In the wall editor, select the wall and fill in Height of this wall. Walls without their own value follow the room ceiling height.",
   "es": "En el editor de paredes, selecciona la pared y completa Altura de esta pared. Las paredes sin valor propio siguen la altura del ambiente."
  }
 },
 {
  "id": "x-parede-espessura",
  "cat": "paredes",
  "alvo": "#po-proj-wall-editor-btn",
  "kw": "espessura parede grossa fina thickness wall espesor",
  "pt": "Como mudo a espessura da parede?",
  "en": "How do I change the wall thickness?",
  "es": "¿Cómo cambio el espesor de la pared?",
  "resp": {
   "pt": "No editor de paredes, campo Espessura de cada parede. Só muda o desenho: o módulo continua medido pela face interna.",
   "en": "In the wall editor, Thickness for each wall. It only changes the drawing: cabinets are still measured from the inner face.",
   "es": "En el editor de paredes, campo Espesor de cada pared. Solo cambia el dibujo: el módulo sigue medido por la cara interna."
  }
 },
 {
  "id": "x-parede-ocultar",
  "cat": "paredes",
  "alvo": "#po-proj-wall-editor-btn",
  "kw": "ocultar esconder parede nao mostrar hide wall ocultar pared",
  "pt": "Como escondo uma parede sem apagar?",
  "en": "How do I hide a wall without deleting it?",
  "es": "¿Cómo oculto una pared sin borrarla?",
  "resp": {
   "pt": "No editor de paredes, selecione a parede e clique em Ocultar. Ela some do 3D e das vistas, mas os módulos dela continuam no projeto e no pedido.",
   "en": "In the wall editor, select the wall and click Hide. It disappears from the 3D and the views, but its cabinets stay in the project and the order.",
   "es": "En el editor de paredes, selecciona la pared y pulsa Ocultar. Desaparece del 3D y las vistas, pero sus módulos siguen en el proyecto y el pedido."
  }
 },
 {
  "id": "x-parede-inverter",
  "cat": "paredes",
  "alvo": "#po-proj-wall-editor-btn",
  "kw": "inverter lado parede virar flip wall side invertir pared",
  "pt": "A parede ficou virada pro lado errado. Como inverto?",
  "en": "The wall is facing the wrong way. How do I flip it?",
  "es": "La pared quedó al revés. ¿Cómo la invierto?",
  "resp": {
   "pt": "No editor de paredes, selecione a parede e clique em Inverter (⇋). O lado onde os módulos encostam troca.",
   "en": "In the wall editor, select the wall and click Flip (⇋). The side where cabinets attach swaps.",
   "es": "En el editor de paredes, selecciona la pared y pulsa Invertir (⇋). Cambia el lado donde apoyan los módulos."
  }
 },
 {
  "id": "x-parede-fechar",
  "cat": "paredes",
  "alvo": "#po-proj-wall-editor-btn",
  "kw": "fechar ambiente contorno fechado close room outline cerrar",
  "pt": "Como fecho o ambiente (quatro paredes)?",
  "en": "How do I close the room (four walls)?",
  "es": "¿Cómo cierro el ambiente (cuatro paredes)?",
  "resp": {
   "pt": "No editor de paredes, clique em Fechar: a última parede é ligada à primeira. Pra abrir de novo, segure Shift e arraste um canto.",
   "en": "In the wall editor, click Close: the last wall is joined to the first. To open it again, hold Shift and drag a corner.",
   "es": "En el editor de paredes, pulsa Cerrar: la última pared se une a la primera. Para abrir de nuevo, mantén Shift y arrastra una esquina."
  }
 },
 {
  "id": "x-parede-livre",
  "cat": "paredes",
  "alvo": "#po-proj-wall-editor-btn",
  "kw": "parede livre divisoria meio ambiente free wall divider pared libre",
  "pt": "Como coloco uma parede solta no meio do ambiente?",
  "en": "How do I add a free-standing wall in the middle of the room?",
  "es": "¿Cómo pongo una pared suelta en medio del ambiente?",
  "resp": {
   "pt": "No editor de paredes, + livre cria uma divisória solta. Pra unir dois contornos, solte a ponta de um em cima da ponta do outro.",
   "en": "In the wall editor, + free creates a free-standing divider. To join two outlines, drop the end of one onto the end of the other.",
   "es": "En el editor de paredes, + libre crea una división suelta. Para unir dos contornos, suelta el extremo de uno sobre el extremo del otro."
  }
 },
 {
  "id": "x-parede-angulo",
  "cat": "paredes",
  "alvo": "#po-proj-wall-editor-btn",
  "kw": "angulo parede 45 chanfro giro angle wall angulo pared",
  "pt": "Como faço uma parede em ângulo (45°)?",
  "en": "How do I make an angled wall (45°)?",
  "es": "¿Cómo hago una pared en ángulo (45°)?",
  "resp": {
   "pt": "No editor, cada parede tem o Giro em relação à anterior. Digite 45 (ou 135) em vez de 90.",
   "en": "In the editor each wall has a Turn relative to the previous one. Type 45 (or 135) instead of 90.",
   "es": "En el editor cada pared tiene el Giro respecto a la anterior. Escribe 45 (o 135) en vez de 90."
  }
 },
 {
  "id": "x-parede-janela-medida",
  "cat": "paredes",
  "alvo": "#po-proj-wall-editor-btn",
  "kw": "janela medida posicao peitoril altura window size sill ventana medida",
  "pt": "Como ajusto a posição e o tamanho da janela?",
  "en": "How do I adjust the window position and size?",
  "es": "¿Cómo ajusto la posición y el tamaño de la ventana?",
  "resp": {
   "pt": "No editor de paredes, na seção Portas e janelas da parede: X (da esquerda), Largura, Peitoril e Altura. O 3D recorta o vão.",
   "en": "In the wall editor, under Doors and windows for that wall: X (from the left), Width, Sill and Height. The 3D cuts the opening.",
   "es": "En el editor de paredes, en Puertas y ventanas de esa pared: X (desde la izquierda), Ancho, Antepecho y Alto. El 3D recorta el hueco."
  }
 },
 {
  "id": "x-parede-rodape-ambiente",
  "cat": "paredes",
  "alvo": "#po-proj-wall-editor-btn",
  "kw": "rodape ambiente chao altura rodape baseboard room zocalo",
  "pt": "Pra que serve o Rodapé no editor de paredes?",
  "en": "What is the Baseboard in the wall editor for?",
  "es": "¿Para qué sirve el Zócalo en el editor de paredes?",
  "resp": {
   "pt": "É o rodapé do ambiente (da obra), não do móvel. Ele entra no desenho e nas fórmulas que recuam o módulo da parede quando preciso.",
   "en": "It is the room's baseboard (the building's), not the cabinet's. It shows in the drawing and feeds the formulas that offset cabinets from the wall when needed.",
   "es": "Es el zócalo del ambiente (de la obra), no del mueble. Entra en el dibujo y en las fórmulas que separan el módulo de la pared cuando hace falta."
  }
 },
 {
  "id": "x-parede-piso",
  "cat": "paredes",
  "alvo": "#po-proj-floor-btn",
  "kw": "piso textura chao madeira porcelanato floor texture piso",
  "pt": "Como mudo o piso do ambiente?",
  "en": "How do I change the room floor?",
  "es": "¿Cómo cambio el piso del ambiente?",
  "resp": {
   "pt": "Menu Paredes › Piso: escolha a textura (madeira, porcelanato…) e o giro. É só visual, não entra no preço.",
   "en": "Walls menu › Floor: pick the texture (wood, tile…) and rotation. Visual only, not priced.",
   "es": "Menú Paredes › Piso: elige la textura (madera, porcelanato…) y el giro. Es solo visual, no entra en el precio."
  }
 },
 {
  "id": "x-parede-geometria",
  "cat": "paredes",
  "alvo": "#po-proj-geometry-btn",
  "kw": "geometria pilar viga coluna caixa de ar geometry column beam geometria",
  "pt": "Como represento um pilar ou uma viga?",
  "en": "How do I represent a column or a beam?",
  "es": "¿Cómo represento un pilar o una viga?",
  "resp": {
   "pt": "Menu Paredes › Geometria: cria caixas sólidas (pilar, viga, rebaixo) com medida e posição. Os módulos param nelas.",
   "en": "Walls menu › Geometry: creates solid boxes (column, beam, soffit) with size and position. Cabinets stop at them.",
   "es": "Menú Paredes › Geometría: crea cajas sólidas (pilar, viga, rebaje) con medida y posición. Los módulos paran en ellas."
  }
 },
 {
  "id": "x-parede-bancada",
  "cat": "paredes",
  "alvo": "#po-proj-countertop-btn",
  "kw": "bancada pedra countertop granito quartzo cuba cooktop piedra",
  "pt": "Como coloco a bancada de pedra?",
  "en": "How do I add the stone countertop?",
  "es": "¿Cómo pongo la encimera de piedra?",
  "resp": {
   "pt": "Menu Paredes › Bancada: a pedra é gerada sobre as bases automaticamente (parede, ilha, canto em L); escolha a pedra e os acabamentos. Fica fora do preço dos módulos.",
   "en": "Walls menu › Countertop: the stone is generated over the bases automatically (wall, island, L corner); choose the stone and finishes. It is outside the cabinet price.",
   "es": "Menú Paredes › Encimera: la piedra se genera sobre las bases automáticamente (pared, isla, esquina en L); elige la piedra y los acabados. Queda fuera del precio de los módulos."
  }
 },
 {
  "id": "x-modulo-familias",
  "cat": "modulos",
  "alvo": "#po-proj-add-cabinet-btn",
  "kw": "familia classic custom componentes paineis o que e family",
  "pt": "Qual a diferença entre as famílias de módulos?",
  "en": "What is the difference between the cabinet families?",
  "es": "¿Cuál es la diferencia entre las familias de módulos?",
  "resp": {
   "pt": "Classic Kitchens: módulos de cozinha com referência (B, W, SB…) e interior de fábrica. Componentes: caixas cruas pra montar no Construtor. Painéis: chapas soltas. Custom: módulos só editáveis.",
   "en": "Classic Kitchens: kitchen cabinets with references (B, W, SB…) and factory interiors. Components: raw boxes to build in the Builder. Panels: loose boards. Custom: fully editable cabinets.",
   "es": "Classic Kitchens: módulos de cocina con referencia (B, W, SB…) e interior de fábrica. Componentes: cajas crudas para armar en el Constructor. Paneles: tableros sueltos. Custom: módulos solo editables."
  }
 },
 {
  "id": "x-modulo-referencia",
  "cat": "modulos",
  "alvo": "#po-proj-add-cabinet-btn",
  "kw": "referencia sku b24 w3030 codigo reference sku referencia",
  "pt": "O que significa a referência B24, W3030, SB36?",
  "en": "What do references like B24, W3030, SB36 mean?",
  "es": "¿Qué significan las referencias B24, W3030, SB36?",
  "resp": {
   "pt": "É o padrão americano: letra = tipo (B base, W aéreo, SB base de pia, DB gaveteiro, BWB/BBC cantos…) e número = largura em polegadas (e altura no aéreo: W3030 = 30\" × 30\").",
   "en": "It is the US standard: letter = type (B base, W wall, SB sink base, DB drawer base, BWB/BBC corners…) and number = width in inches (and height for wall cabinets: W3030 = 30\" × 30\").",
   "es": "Es el estándar americano: letra = tipo (B base, W aéreo, SB base de fregadero, DB cajonera, BWB/BBC esquinas…) y número = ancho en pulgadas (y alto en el aéreo: W3030 = 30\" × 30\")."
  }
 },
 {
  "id": "x-modulo-largura-fora-padrao",
  "cat": "modulos",
  "alvo": null,
  "kw": "largura fora padrao medida exata qualquer medida any width custom size medida exacta",
  "pt": "Posso usar uma largura fora do padrão (ex.: 27 5/8\")?",
  "en": "Can I use a non-standard width (e.g. 27 5/8\")?",
  "es": "¿Puedo usar un ancho fuera de estándar (ej.: 27 5/8\")?",
  "resp": {
   "pt": "Sim. Todo módulo é feito sob medida a cada 1/32\". Digite a medida no painel da direita ou puxe a seta de redimensionar. O que não pode é passar do mínimo/máximo do módulo.",
   "en": "Yes. Every cabinet is made to measure to 1/32\". Type the size in the right panel or pull the resize arrow. You just can't go past the cabinet's min/max.",
   "es": "Sí. Todo módulo se hace a medida cada 1/32\". Escribe la medida en el panel derecho o tira de la flecha. Solo no puedes pasar el mínimo/máximo del módulo."
  }
 },
 {
  "id": "x-modulo-setas",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "setas redimensionar esticar arrastar arrows resize stretch flechas",
  "pt": "Pra que servem as setas em volta do módulo?",
  "en": "What are the arrows around the cabinet for?",
  "es": "¿Para qué sirven las flechas alrededor del módulo?",
  "resp": {
   "pt": "Arraste uma seta pra esticar largura, altura ou profundidade. Dois cliques numa seta fazem o móvel ir até o máximo ou parar no primeiro objeto que encontrar.",
   "en": "Drag an arrow to stretch width, height or depth. Double-clicking an arrow makes the cabinet go to its maximum or stop at the first object in the way.",
   "es": "Arrastra una flecha para estirar ancho, alto o profundidad. Doble clic en una flecha hace que el mueble vaya a su máximo o se detenga en el primer objeto que encuentre."
  }
 },
 {
  "id": "x-modulo-esticar-ate",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "esticar ate encostar preencher vao stretch to fit fill gap estirar hasta",
  "pt": "Como faço o módulo preencher o vão até a parede?",
  "en": "How do I make the cabinet fill the gap up to the wall?",
  "es": "¿Cómo hago que el módulo rellene el hueco hasta la pared?",
  "resp": {
   "pt": "Dê dois cliques na seta de largura (ou de altura): o módulo estica até encostar no vizinho, na parede ou até a medida máxima dele. Também dá pra digitar a medida no painel.",
   "en": "Double-click the width (or height) arrow: the cabinet stretches until it touches the neighbor, the wall, or reaches its maximum size. You can also type the size in the panel.",
   "es": "Haz doble clic en la flecha de ancho (o de alto): el módulo se estira hasta tocar el vecino, la pared o llegar a su medida máxima. También puedes escribir la medida en el panel."
  }
 },
 {
  "id": "x-modulo-altura-chao",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "altura do chao subir aereo suspender floor height raise altura del piso",
  "pt": "Como subo um módulo do chão (aéreo ou suspenso)?",
  "en": "How do I raise a cabinet off the floor (wall-hung)?",
  "es": "¿Cómo subo un módulo del piso (aéreo o suspendido)?",
  "resp": {
   "pt": "Selecione o módulo e mude Altura do chão no painel da direita, ou arraste a seta de cima com a tecla de mover em altura. Aéreos já nascem na altura padrão.",
   "en": "Select it and change Floor height in the right panel, or drag the top arrow with the move-up key. Wall cabinets already start at the standard height.",
   "es": "Selecciona el módulo y cambia Altura del piso en el panel derecho, o arrastra la flecha superior con la tecla de mover en altura. Los aéreos ya nacen a la altura estándar."
  }
 },
 {
  "id": "x-modulo-mover-parede",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "mover outra parede levar jogar parede move to another wall mover a otra pared",
  "pt": "Como levo um módulo pra outra parede?",
  "en": "How do I move a cabinet to another wall?",
  "es": "¿Cómo llevo un módulo a otra pared?",
  "resp": {
   "pt": "No iPad, segure o módulo e arraste até a parede. No mouse, ative Atalhos › Segurar um módulo › Arraste livre e faça o mesmo. Ou use Reposicionar (botão direito arrastando de um módulo pra outro).",
   "en": "On the iPad, hold the cabinet and drag it to the wall. With a mouse, enable Shortcuts › Hold a cabinet › Free drag and do the same. Or use Reposition (right-drag from one cabinet to another).",
   "es": "En iPad, sostén el módulo y arrástralo hasta la pared. Con mouse, activa Atajos › Sostener un módulo › Arrastre libre y haz lo mismo. O usa Reposicionar (arrastre con botón derecho de un módulo a otro)."
  }
 },
 {
  "id": "x-modulo-chao-solto",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "ilha solto no chao meio ambiente island floor loose isla suelto",
  "pt": "Como coloco uma ilha ou um módulo solto no chão?",
  "en": "How do I place an island or a free-standing cabinet?",
  "es": "¿Cómo pongo una isla o un módulo suelto en el piso?",
  "resp": {
   "pt": "Arraste o módulo pra fora da parede (segurando, no iPad, ou com arraste livre no mouse) e solte no piso. Depois gire com a alça de rotação ou digite o ângulo no painel.",
   "en": "Drag the cabinet away from the wall (holding on iPad, or free drag with the mouse) and drop it on the floor. Then rotate with the handle or type the angle in the panel.",
   "es": "Arrastra el módulo fuera de la pared (sosteniendo en iPad, o arrastre libre con mouse) y suéltalo en el piso. Luego gíralo con la manija o escribe el ángulo en el panel."
  }
 },
 {
  "id": "x-modulo-reposicionar",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "reposicionar encostar em outro modulo alinhar face reposition snap reposicionar",
  "pt": "O que é o Reposicionar?",
  "en": "What is Reposition?",
  "es": "¿Qué es Reposicionar?",
  "resp": {
   "pt": "Arraste com o botão direito de um módulo e solte em outro: abre uma janela pra encostar o módulo numa face do outro (em cima, do lado, atrás), com giro e deslocamento, igual ao Promob.",
   "en": "Right-drag from one cabinet and drop it on another: a window opens to snap the cabinet to a face of the other (on top, beside, behind), with rotation and offset, like Promob.",
   "es": "Arrastra con botón derecho desde un módulo y suelta en otro: se abre una ventana para apoyar el módulo en una cara del otro (arriba, al lado, atrás), con giro y desplazamiento, como Promob."
  }
 },
 {
  "id": "x-modulo-duplicar",
  "cat": "modulos",
  "alvo": "#po-proj-slot-dup-btn",
  "kw": "duplicar copiar modulo ctrl d duplicate copy duplicar",
  "pt": "Como duplico um módulo?",
  "en": "How do I duplicate a cabinet?",
  "es": "¿Cómo duplico un módulo?",
  "resp": {
   "pt": "Selecione e clique em Duplicar (primeiro botão da barrinha embaixo do módulo). Na janela escolha a direção pelas setas, a quantidade e o espaço entre as cópias (ex.: 4\"). As cópias saem com as mesmas cores e interior.",
   "en": "Select it and click Duplicate (first button on the small bar under the cabinet). In the window pick the direction with the arrows, the quantity and the gap between copies (e.g. 4\"). Copies keep the same colors and interior.",
   "es": "Selecciónalo y haz clic en Duplicar (primer botón de la barrita debajo del módulo). En la ventana elige la dirección con las flechas, la cantidad y el espacio entre copias (ej.: 4\"). Las copias salen con los mismos colores e interior."
  }
 },
 {
  "id": "x-modulo-substituir",
  "cat": "modulos",
  "alvo": "#po-proj-slot-swap-btn",
  "kw": "substituir trocar modulo outro manter posicao replace swap sustituir",
  "pt": "Como troco um módulo por outro mantendo a posição?",
  "en": "How do I swap a cabinet for another keeping the position?",
  "es": "¿Cómo cambio un módulo por otro manteniendo la posición?",
  "resp": {
   "pt": "Selecione e use Substituir (⇄ na barrinha flutuante): escolha o módulo novo e ele entra no mesmo lugar e largura.",
   "en": "Select it and use Replace (⇄ on the floating bar): pick the new cabinet and it takes the same spot and width.",
   "es": "Selecciona y usa Sustituir (⇄ en la barra flotante): elige el nuevo módulo y entra en el mismo lugar y ancho."
  }
 },
 {
  "id": "x-modulo-selecao-multipla",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "selecionar varios ctrl clique shift janela grupo multi select seleccionar varios",
  "pt": "Como seleciono vários módulos de uma vez?",
  "en": "How do I select several cabinets at once?",
  "es": "¿Cómo selecciono varios módulos a la vez?",
  "resp": {
   "pt": "Ctrl+clique adiciona à seleção; Shift+arrastar em área vazia desenha uma janela de seleção. Com vários selecionados dá pra mover, apagar e trocar cor junto.",
   "en": "Ctrl+click adds to the selection; Shift+drag on an empty area draws a selection box. With several selected you can move, delete and recolor together.",
   "es": "Ctrl+clic agrega a la selección; Shift+arrastrar en área vacía dibuja un recuadro. Con varios seleccionados puedes mover, borrar y cambiar color juntos."
  }
 },
 {
  "id": "x-modulo-grupo",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-tools",
  "kw": "agrupar grupo salvar conjunto group save set agrupar",
  "pt": "Como agrupo módulos pra mover juntos?",
  "en": "How do I group cabinets to move them together?",
  "es": "¿Cómo agrupo módulos para moverlos juntos?",
  "resp": {
   "pt": "Selecione vários com Ctrl+clique (ou Shift+arrastar uma janela), clique com o botão direito e escolha Criar grupo. O grupo se move, gira e troca de parede como um objeto só; no mesmo menu dá pra Renomear, Duplicar, ver o orçamento, Favoritar ou Desagrupar.",
   "en": "Select several with Ctrl+click (or Shift+drag a window), right-click and choose Create group. The group moves, turns and changes walls as a single object; the same menu lets you Rename, Duplicate, see the quote, Favorite or Ungroup.",
   "es": "Selecciona varios con Ctrl+clic (o Shift+arrastrar una ventana), haz clic derecho y elige Crear grupo. El grupo se mueve, gira y cambia de pared como un solo objeto; en el mismo menú puedes Renombrar, Duplicar, ver el presupuesto, Favorito o Desagrupar."
  }
 },
 {
  "id": "x-modulo-colisao",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "colisao atravessar sobrepor empurra collision overlap colision",
  "pt": "Os módulos podem se sobrepor?",
  "en": "Can cabinets overlap?",
  "es": "¿Los módulos pueden superponerse?",
  "resp": {
   "pt": "Ao arrastar, o módulo para no vizinho. Projetos vindos da IA respeitam a posição lida mesmo com colisão, pra você ajustar depois.",
   "en": "When dragging, a cabinet stops at its neighbor. AI-generated projects keep the read position even if colliding, so you can adjust afterwards.",
   "es": "Al arrastrar, el módulo se detiene en el vecino. Los proyectos de la IA respetan la posición leída aunque haya colisión, para que ajustes después."
  }
 },
 {
  "id": "x-modulo-encaixe-verde",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "contorno verde encaixe perfeito lado a lado green frame joined verde",
  "pt": "O que é o contorno verde que aparece no módulo?",
  "en": "What is the green outline on the cabinet?",
  "es": "¿Qué es el contorno verde que aparece en el módulo?",
  "resp": {
   "pt": "Indica encaixe perfeito com o vizinho: lado a lado com mesma altura e profundidade, ou em cima/embaixo com mesma largura e profundidade, encostados sem folga.",
   "en": "It marks a perfect join with the neighbor: side by side with the same height and depth, or stacked with the same width and depth, touching with no gap.",
   "es": "Indica encaje perfecto con el vecino: lado a lado con mismo alto y profundidad, o encimados con mismo ancho y profundidad, tocándose sin holgura."
  }
 },
 {
  "id": "x-modulo-contorno-vermelho",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "contorno vermelho selecionado red outline selected rojo",
  "pt": "O que é o contorno vermelho?",
  "en": "What is the red outline?",
  "es": "¿Qué es el contorno rojo?",
  "resp": {
   "pt": "É o módulo selecionado. O painel da direita mostra as medidas e opções dele; a barrinha flutuante traz duplicar, editar, apagar, substituir, preço, LED e peças.",
   "en": "It is the selected cabinet. The right panel shows its sizes and options; the floating bar has duplicate, edit, delete, replace, price, LED and pieces.",
   "es": "Es el módulo seleccionado. El panel derecho muestra sus medidas y opciones; la barra flotante trae duplicar, editar, borrar, sustituir, precio, LED y piezas."
  }
 },
 {
  "id": "x-modulo-amarelo-face",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "amarelo face parede conectado yellow face pared amarillo",
  "pt": "O que é a área amarela na parede quando seleciono um módulo?",
  "en": "What is the yellow area on the wall when I select a cabinet?",
  "es": "¿Qué es el área amarilla en la pared al seleccionar un módulo?",
  "resp": {
   "pt": "Mostra em qual superfície o módulo está conectado: a parede, o piso ou a face de outro módulo. É só indicação.",
   "en": "It shows which surface the cabinet is attached to: the wall, the floor or another cabinet's face. Indication only.",
   "es": "Muestra a qué superficie está conectado el módulo: la pared, el piso o la cara de otro módulo. Es solo indicación."
  }
 },
 {
  "id": "x-modulo-profundidade",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "profundidade 24 27 torre 12 depth profundidad",
  "pt": "Quais profundidades existem?",
  "en": "Which depths are available?",
  "es": "¿Qué profundidades existen?",
  "resp": {
   "pt": "Bases 24\", aéreos 12\" (13\" nos Deeper), torres 24\" e 27\", vanity 21\". Módulos Custom têm profundidade fixa; Componentes aceitam qualquer uma dentro do limite.",
   "en": "Bases 24\", wall cabinets 12\" (13\" on Deeper), towers 24\" and 27\", vanity 21\". Custom cabinets have a fixed depth; Components accept any within the limit.",
   "es": "Bases 24\", aéreos 12\" (13\" en Deeper), torres 24\" y 27\", vanity 21\". Los Custom tienen profundidad fija; Componentes aceptan cualquiera dentro del límite."
  }
 },
 {
  "id": "x-modulo-forno-torre",
  "cat": "modulos",
  "alvo": "#po-proj-add-cabinet-btn",
  "kw": "oven tower torre forno forno duplo oven tower torre horno",
  "pt": "Como coloco uma torre de forno?",
  "en": "How do I add an oven tower?",
  "es": "¿Cómo pongo una torre de horno?",
  "resp": {
   "pt": "Classic Kitchens › Appliances › Oven Tower (24\" ou 27\"). Ela já vem com gaveta de 18\" embaixo, painel do forno e portas em cima; o forno é só desenho.",
   "en": "Classic Kitchens › Appliances › Oven Tower (24\" or 27\"). It comes with an 18\" drawer below, the oven panel and doors above; the oven is a drawing only.",
   "es": "Classic Kitchens › Appliances › Oven Tower (24\" o 27\"). Ya viene con cajón de 18\" abajo, panel del horno y puertas arriba; el horno es solo dibujo."
  }
 },
 {
  "id": "x-modulo-eletro",
  "cat": "modulos",
  "alvo": "#po-proj-add-cabinet-btn",
  "kw": "geladeira fogao micro lava loucas eletrodomestico appliances electrodomesticos",
  "pt": "Como represento geladeira, fogão e lava-louças?",
  "en": "How do I represent the fridge, range and dishwasher?",
  "es": "¿Cómo represento la heladera, la cocina y el lavavajillas?",
  "resp": {
   "pt": "Família Decoration / Appliances: são módulos decorativos (ocupam espaço, aparecem no 3D) sem preço. Os painéis de acabamento ao lado deles estão em Panels.",
   "en": "Decoration / Appliances family: decorative cabinets (take space, show in 3D) with no price. The finishing panels next to them are in Panels.",
   "es": "Familia Decoration / Appliances: módulos decorativos (ocupan espacio, aparecen en 3D) sin precio. Los paneles de terminación al lado están en Panels."
  }
 },
 {
  "id": "x-modulo-canto",
  "cat": "modulos",
  "alvo": "#po-proj-library-search-btn",
  "kw": "canto 90 45 lazy susan blind corner esquina",
  "pt": "Quais módulos de canto existem?",
  "en": "Which corner cabinets exist?",
  "es": "¿Qué módulos de esquina existen?",
  "resp": {
   "pt": "Em + Módulo: Base Canto 90°, Lazy Susan, Blind Corner (esquerdo e Right), Base Canto 45° editável com pés e Aéreo Canto 45°. Os de Custom Kitchens ficam em Bases › Corners. Fora de cozinha use Componentes.",
   "en": "In + Cabinet: Base Corner 90°, Lazy Susan, Blind Corner (left and Right), editable Base Corner 45° with legs and Wall Corner 45°. The Custom Kitchens ones are in Bases › Corners. Outside kitchens use Components.",
   "es": "En + Módulo: Base Esquina 90°, Lazy Susan, Blind Corner (izquierdo y Right), Base Esquina 45° editable con patas y Alto Esquina 45°. Los de Custom Kitchens están en Bases › Corners. Fuera de cocina usa Componentes."
  }
 },
 {
  "id": "x-modulo-apagar-varios",
  "cat": "modulos",
  "alvo": "#po-proj-slot-del-btn",
  "kw": "apagar varios delete selecionados borrar varios",
  "pt": "Como apago vários módulos de uma vez?",
  "en": "How do I delete several cabinets at once?",
  "es": "¿Cómo borro varios módulos a la vez?",
  "resp": {
   "pt": "Selecione com Ctrl+clique ou janela (Shift+arrastar) e aperte Delete. Ctrl+Z traz de volta.",
   "en": "Select with Ctrl+click or a box (Shift+drag) and press Delete. Ctrl+Z brings them back.",
   "es": "Selecciona con Ctrl+clic o recuadro (Shift+arrastrar) y pulsa Delete. Ctrl+Z los recupera."
  }
 },
 {
  "id": "x-modulo-travado",
  "cat": "modulos",
  "alvo": null,
  "kw": "medida travada nao deixa mudar altura fixa locked size medida bloqueada",
  "pt": "Por que não consigo mudar a altura de um módulo?",
  "en": "Why can't I change a cabinet's height?",
  "es": "¿Por qué no puedo cambiar el alto de un módulo?",
  "resp": {
   "pt": "Módulos da linha Classic têm medidas de catálogo travadas (só as referências). Pra medida livre, use um módulo Custom ou uma caixa de Componentes.",
   "en": "Classic line cabinets have locked catalog sizes (references only). For free sizes use a Custom cabinet or a Components box.",
   "es": "Los módulos de la línea Classic tienen medidas de catálogo bloqueadas (solo referencias). Para medida libre usa un módulo Custom o una caja de Componentes."
  }
 },
 {
  "id": "x-modulo-numero",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "numero modulo ordem etiqueta number order numero",
  "pt": "Como vejo o número de cada módulo?",
  "en": "How do I see each cabinet's number?",
  "es": "¿Cómo veo el número de cada módulo?",
  "resp": {
   "pt": "Camadas › Números liga a etiqueta numerada em cada módulo. É a mesma numeração do Plano Técnico, da Proposta e do pedido.",
   "en": "Layers › Numbers turns on the numbered tag on each cabinet. Same numbering as the Technical Plan, the Proposal and the order.",
   "es": "Capas › Números enciende la etiqueta numerada en cada módulo. Es la misma numeración del Plano Técnico, la Propuesta y el pedido."
  }
 },
 {
  "id": "x-construtor-o-que-e",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "o que e construtor configurador interior what is builder constructor",
  "pt": "O que é o Construtor?",
  "en": "What is the Builder?",
  "es": "¿Qué es el Constructor?",
  "resp": {
   "pt": "É a tela onde você divide o interior de um módulo em vãos e coloca portas, gavetas, prateleiras, divisórias e cabides. Abre pelo lápis da barrinha flutuante ou duplo clique no módulo.",
   "en": "It is the screen where you split a cabinet's interior into openings and add doors, drawers, shelves, dividers and rods. Open it from the pencil on the floating bar or double-click the cabinet.",
   "es": "Es la pantalla donde divides el interior de un módulo en vanos y pones puertas, cajones, estantes, divisiones y barrales. Se abre con el lápiz de la barra flotante o doble clic en el módulo."
  }
 },
 {
  "id": "x-construtor-dividir",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "dividir vao divisoria vertical horizontal split opening dividir vano",
  "pt": "Como divido um vão em dois?",
  "en": "How do I split an opening in two?",
  "es": "¿Cómo divido un vano en dos?",
  "resp": {
   "pt": "Arraste uma divisória da biblioteca (Lateral Divisória = vertical; Prateleira fixa ou Base Divisória = horizontal) pra dentro do vão. A divisória nasce no meio; arraste a linha pra ajustar.",
   "en": "Drag a divider from the library (Side Divider = vertical; Fixed Shelf or Base Divider = horizontal) into the opening. It starts centered; drag the line to adjust.",
   "es": "Arrastra una división de la biblioteca (Lateral Divisoria = vertical; Estante fijo o Base Divisoria = horizontal) dentro del vano. Nace al medio; arrastra la línea para ajustar."
  }
 },
 {
  "id": "x-construtor-medida-vao",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "medida vao digitar exata numero cota type opening size medida vano",
  "pt": "Como digito a medida exata de um vão?",
  "en": "How do I type an exact opening size?",
  "es": "¿Cómo escribo la medida exacta de un vano?",
  "resp": {
   "pt": "Clique no número da cota do vão (sublinhado) e digite. O vizinho cede o espaço; a soma não muda. Aceita polegadas com fração (7 1/16).",
   "en": "Click the opening's dimension number (underlined) and type. The neighbor gives up the space; the total stays. Accepts inches with fractions (7 1/16).",
   "es": "Haz clic en el número de la cota del vano (subrayado) y escribe. El vecino cede el espacio; la suma no cambia. Acepta pulgadas con fracción (7 1/16)."
  }
 },
 {
  "id": "x-construtor-varios-vaos",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "selecionar varios vaos ctrl juntar select several openings seleccionar varios vanos",
  "pt": "Como seleciono vários vãos ao mesmo tempo?",
  "en": "How do I select several openings at once?",
  "es": "¿Cómo selecciono varios vanos a la vez?",
  "resp": {
   "pt": "Ctrl+clique nos vãos. Todos ficam com contorno laranja e o item arrastado entra em todos; também dá pra colocar uma porta cobrindo os vãos selecionados.",
   "en": "Ctrl+click the openings. They all get an orange outline and a dragged item goes into all of them; you can also place one door covering the selected openings.",
   "es": "Ctrl+clic en los vanos. Todos quedan con contorno naranja y el ítem arrastrado entra en todos; también puedes poner una puerta cubriendo los vanos seleccionados."
  }
 },
 {
  "id": "x-construtor-porta-varios",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "porta cobrindo varios vaos uma porta dois vaos door covering several puerta varios vanos",
  "pt": "Como faço uma porta cobrir dois vãos?",
  "en": "How do I make one door cover two openings?",
  "es": "¿Cómo hago que una puerta cubra dos vanos?",
  "resp": {
   "pt": "Selecione os vãos com Ctrl+clique e arraste a porta: ela cobre o conjunto. A prateleira interna continua dividindo por dentro.",
   "en": "Select the openings with Ctrl+click and drag the door: it covers the set. The internal shelf still divides inside.",
   "es": "Selecciona los vanos con Ctrl+clic y arrastra la puerta: cubre el conjunto. El estante interno sigue dividiendo por dentro."
  }
 },
 {
  "id": "x-construtor-lado-porta",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "lado porta esquerda direita dobradica door side hinge lado puerta",
  "pt": "Como escolho o lado de abertura da porta?",
  "en": "How do I choose the door's opening side?",
  "es": "¿Cómo elijo el lado de apertura de la puerta?",
  "resp": {
   "pt": "No Construtor, clique na porta e escolha Esquerda/Direita (ou 2 folhas). No projeto, o painel da direita também tem Lado da porta.",
   "en": "In the Builder, click the door and choose Left/Right (or 2 leaves). In the project, the right panel also has Door side.",
   "es": "En el Constructor, haz clic en la puerta y elige Izquierda/Derecha (o 2 hojas). En el proyecto, el panel derecho también tiene Lado de la puerta."
  }
 },
 {
  "id": "x-construtor-2-folhas",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "duas folhas porta dupla two leaves double door dos hojas",
  "pt": "Quando a porta vira duas folhas?",
  "en": "When does a door become two leaves?",
  "es": "¿Cuándo la puerta pasa a dos hojas?",
  "resp": {
   "pt": "Vão até 600 mm = 1 folha; acima disso vira 2 folhas automaticamente. Entre 600 e 1200 você pode escolher 1 ou 2 no botão da porta.",
   "en": "Openings up to 600 mm = 1 leaf; wider becomes 2 leaves automatically. Between 600 and 1200 you can choose 1 or 2 on the door button.",
   "es": "Vano hasta 600 mm = 1 hoja; más ancho pasa a 2 hojas automáticamente. Entre 600 y 1200 puedes elegir 1 o 2 en el botón de la puerta."
  }
 },
 {
  "id": "x-construtor-gaveta-min",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "gaveta minima altura 100 mm menor nao cabe drawer minimum cajon minimo",
  "pt": "Qual a altura mínima de uma gaveta?",
  "en": "What is the minimum drawer height?",
  "es": "¿Cuál es la altura mínima de un cajón?",
  "resp": {
   "pt": "Frente de gaveta nunca abaixo de 100 mm. Acima de 400 mm de altura ou 1200 mm de largura o sistema troca a gaveta por porta.",
   "en": "Drawer fronts never below 100 mm. Above 400 mm tall or 1200 mm wide the system switches the drawer to a door.",
   "es": "Frente de cajón nunca por debajo de 100 mm. Por encima de 400 mm de alto o 1200 mm de ancho el sistema cambia el cajón por puerta."
  }
 },
 {
  "id": "x-construtor-gaveta-modelo",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "modelo gaveta dovetail madeira caixote drawer model hardwood dovetail modelo cajon",
  "pt": "Como troco o modelo da gaveta (Hardwood Dovetail)?",
  "en": "How do I change the drawer model (Hardwood Dovetail)?",
  "es": "¿Cómo cambio el modelo del cajón (Hardwood Dovetail)?",
  "resp": {
   "pt": "No projeto, selecione o módulo e use Modelo de gaveta no painel da direita (ou Troca rápida pra todo o ambiente). O caixote muda; corrediça e frente ficam.",
   "en": "In the project, select the cabinet and use Drawer model in the right panel (or Quick swap for the whole room). The box changes; slide and front stay.",
   "es": "En el proyecto, selecciona el módulo y usa Modelo de cajón en el panel derecho (o Cambio rápido para todo el ambiente). Cambia el cajón; corredera y frente quedan."
  }
 },
 {
  "id": "x-construtor-gaveta-interna",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "gaveta interna atras da porta internal drawer behind door cajon interno",
  "pt": "Como coloco uma gaveta interna atrás da porta?",
  "en": "How do I add an internal drawer behind the door?",
  "es": "¿Cómo pongo un cajón interno detrás de la puerta?",
  "resp": {
   "pt": "Arraste a Gaveta interna pro vão e depois a Porta por cima: a gaveta fica embutida atrás, sem frente externa.",
   "en": "Drag the Internal drawer into the opening and then the Door over it: the drawer sits inside, behind the door, with no outer front.",
   "es": "Arrastra el Cajón interno al vano y luego la Puerta encima: el cajón queda detrás, sin frente externo."
  }
 },
 {
  "id": "x-construtor-regulavel",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "prateleira regulavel furos pinos adjustable shelf estante regulable",
  "pt": "Qual a diferença entre prateleira fixa e regulável?",
  "en": "What is the difference between fixed and adjustable shelves?",
  "es": "¿Cuál es la diferencia entre estante fijo y regulable?",
  "resp": {
   "pt": "Fixa é uma divisória com minifix (divide o vão). Regulável vai sobre pinos numa linha de furos e pode subir/descer na obra; o kit de pinos entra no preço.",
   "en": "Fixed is a divider with cam locks (splits the opening). Adjustable sits on pins in a line of holes and can move on site; the pin kit is priced.",
   "es": "Fijo es una división con minifix (divide el vano). Regulable va sobre pines en una línea de agujeros y se mueve en obra; el kit de pines entra en el precio."
  }
 },
 {
  "id": "x-construtor-stretcher",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "stretcher travessa divisoria stretcher travesaño",
  "pt": "O que é a Divisória Stretcher?",
  "en": "What is the Stretcher Divider?",
  "es": "¿Qué es la Divisoria Stretcher?",
  "resp": {
   "pt": "É uma travessa (deitada ou em pé) que separa gaveta de porta sem uma prateleira inteira: padrão das bases de cozinha. A versão vertical é usada no Blind Corner.",
   "en": "A rail (flat or upright) that separates a drawer from a door without a full shelf: the kitchen base standard. The vertical version is used in the Blind Corner.",
   "es": "Es un travesaño (acostado o de pie) que separa cajón de puerta sin un estante entero: estándar de las bases de cocina. La versión vertical se usa en el Blind Corner."
  }
 },
 {
  "id": "x-construtor-cabide",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "cabide tubular closet roupa hanging rod barral",
  "pt": "Como coloco cabide em um closet?",
  "en": "How do I add a hanging rod to a closet?",
  "es": "¿Cómo pongo un barral en un closet?",
  "resp": {
   "pt": "Arraste Cabide tubular pro vão. Ele é cobrado por metro e já traz os suportes. Cabide curto ~1,0 m de altura de vão; longo ~1,6 m.",
   "en": "Drag the Tubular rod into the opening. It is priced per meter and comes with supports. Short hang ~1.0 m of opening; long ~1.6 m.",
   "es": "Arrastra el Barral tubular al vano. Se cobra por metro e incluye soportes. Colgado corto ~1,0 m de vano; largo ~1,6 m."
  }
 },
 {
  "id": "x-construtor-basculante",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "basculante lift up pistao blum aereo flap lift basculante",
  "pt": "Como faço uma porta basculante (lift-up)?",
  "en": "How do I make a lift-up (flap) door?",
  "es": "¿Cómo hago una puerta basculante (lift-up)?",
  "resp": {
   "pt": "Arraste Basculante pro vão do aéreo. O sistema escolhe o pistão/ferragem (Blum) pelo tamanho da porta e inclui no preço.",
   "en": "Drag Flap into the wall cabinet opening. The system picks the lift hardware (Blum) by door size and prices it.",
   "es": "Arrastra Basculante al vano del aéreo. El sistema elige el pistón/herraje (Blum) por el tamaño de la puerta y lo incluye en el precio."
  }
 },
 {
  "id": "x-construtor-trash",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "lixeira trash pull out basura",
  "pt": "Como coloco uma lixeira deslizante?",
  "en": "How do I add a pull-out trash?",
  "es": "¿Cómo pongo un cubo de basura deslizante?",
  "resp": {
   "pt": "Arraste Trash Pull-out (grupo Gavetas) pro vão: ele ganha frente de gaveta e corrediças, e usa a caixa de 15\" ou 18\" conforme a largura.",
   "en": "Drag Trash Pull-out (Drawers group) into the opening: it gets a drawer front and slides, and uses the 15\" or 18\" bin by width.",
   "es": "Arrastra Trash Pull-out (grupo Cajones) al vano: recibe frente de cajón y correderas, y usa el cubo de 15\" o 18\" según el ancho."
  }
 },
 {
  "id": "x-construtor-painel-fixo",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "painel fixo frente fixa falsa fixed panel panel fijo",
  "pt": "O que é o Painel Fixo?",
  "en": "What is the Fixed Panel?",
  "es": "¿Qué es el Panel Fijo?",
  "resp": {
   "pt": "Uma frente fixa (sem dobradiça) cobrindo o vão: usada no lado cego do Blind Corner, atrás do forno e como frente falsa de pia. Aceita os mesmos modelos da frente de gaveta: Flat vertical, Flat horizontal e Shaker Panel.",
   "en": "A fixed front (no hinge) covering the opening: used on the blind side of the Blind Corner, behind the oven and as a sink false front. It takes the same models as a drawer front: Flat vertical, Flat horizontal and Shaker Panel.",
   "es": "Un frente fijo (sin bisagra) que cubre el vano: se usa en el lado ciego del Blind Corner, detrás del horno y como frente falso de fregadero. Acepta los mismos modelos que el frente de cajón: Flat vertical, Flat horizontal y Shaker Panel."
  }
 },
 {
  "id": "x-construtor-desfazer",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "desfazer construtor undo builder deshacer constructor",
  "pt": "Errei no Construtor. Como volto?",
  "en": "I made a mistake in the Builder. How do I go back?",
  "es": "Me equivoqué en el Constructor. ¿Cómo vuelvo?",
  "resp": {
   "pt": "Ctrl+Z dentro do Construtor desfaz passo a passo. O botão ↺ volta o módulo ao interior de fábrica.",
   "en": "Ctrl+Z inside the Builder undoes step by step. The ↺ button returns the cabinet to its factory interior.",
   "es": "Ctrl+Z dentro del Constructor deshace paso a paso. El botón ↺ vuelve el módulo al interior de fábrica."
  }
 },
 {
  "id": "x-construtor-salvar",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "salvar construtor aplicar fechar save builder apply guardar constructor",
  "pt": "Como aplico o que montei no Construtor?",
  "en": "How do I apply what I built in the Builder?",
  "es": "¿Cómo aplico lo que armé en el Constructor?",
  "resp": {
   "pt": "Clique em Salvar no alto do Construtor. O módulo recebe as peças, o preço recalcula e o 3D atualiza. Fechar sem salvar descarta.",
   "en": "Click Save at the top of the Builder. The cabinet gets the pieces, the price recalculates and the 3D updates. Closing without saving discards.",
   "es": "Pulsa Guardar arriba en el Constructor. El módulo recibe las piezas, el precio se recalcula y el 3D se actualiza. Cerrar sin guardar descarta."
  }
 },
 {
  "id": "x-construtor-interior-fabrica",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "interior de fabrica padrao new classic arvore factory interior interior de fabrica",
  "pt": "O que é o interior de fábrica?",
  "en": "What is the factory interior?",
  "es": "¿Qué es el interior de fábrica?",
  "resp": {
   "pt": "Os módulos da Classic Kitchens já nascem com portas, gavetas e prateleiras no padrão Legno (porta 10 mm abaixo do topo, travessa, regulável). Você pode mexer no Construtor ou voltar ao padrão com ↺.",
   "en": "Classic Kitchens cabinets come with doors, drawers and shelves in the Legno standard (door 10 mm below the top, stretcher, adjustable shelf). You can edit in the Builder or reset with ↺.",
   "es": "Los módulos Classic Kitchens ya nacen con puertas, cajones y estantes en el estándar Legno (puerta 10 mm bajo el tope, travesaño, regulable). Puedes editarlos en el Constructor o volver al estándar con ↺."
  }
 },
 {
  "id": "x-construtor-unidade",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "polegada milimetro construtor medidas unidade inches builder pulgadas",
  "pt": "As medidas do Construtor estão em polegadas?",
  "en": "Are the Builder sizes in inches?",
  "es": "¿Las medidas del Constructor están en pulgadas?",
  "resp": {
   "pt": "Seguem o seletor de unidade do portal (mm ou polegadas com fração). Por dentro tudo é calculado em mm.",
   "en": "They follow the portal unit selector (mm or inches with fractions). Internally everything is computed in mm.",
   "es": "Siguen el selector de unidad del portal (mm o pulgadas con fracción). Por dentro todo se calcula en mm."
  }
 },
 {
  "id": "x-construtor-vidro",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "porta vidro aluminio glass door puerta vidrio",
  "pt": "Como coloco porta de vidro?",
  "en": "How do I add a glass door?",
  "es": "¿Cómo pongo puerta de vidrio?",
  "resp": {
   "pt": "A porta é a mesma; o vidro vem do Modelo de porta (Glass Aluminium ou Shaker Glass) no painel da direita ou na Troca rápida de modelo.",
   "en": "The door is the same; glass comes from the Door model (Glass Aluminium or Shaker Glass) in the right panel or the Quick model swap.",
   "es": "La puerta es la misma; el vidrio viene del Modelo de puerta (Glass Aluminium o Shaker Glass) en el panel derecho o el Cambio rápido de modelo."
  }
 },
 {
  "id": "x-construtor-spice",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "spice pull out tempero porta temperos",
  "pt": "Como coloco um porta-temperos deslizante?",
  "en": "How do I add a spice pull-out?",
  "es": "¿Cómo pongo un especiero deslizante?",
  "resp": {
   "pt": "Use o módulo Base Spice Pull-out (Classic) ou arraste o acessório de pull-out num vão estreito de 6\" a 9\".",
   "en": "Use the Base Spice Pull-out cabinet (Classic) or drag the pull-out accessory into a narrow 6\" to 9\" opening.",
   "es": "Usa el módulo Base Spice Pull-out (Classic) o arrastra el accesorio pull-out en un vano angosto de 6\" a 9\"."
  }
 },
 {
  "id": "x-import-o-que-aceita",
  "cat": "importar",
  "alvo": "#po-proj-photo-btn",
  "kw": "importar foto pdf planta o que aceita import photo pdf importar",
  "pt": "O que posso importar pra criar um projeto?",
  "en": "What can I import to create a project?",
  "es": "¿Qué puedo importar para crear un proyecto?",
  "resp": {
   "pt": "Foto de um móvel ou ambiente, PDF de projeto (Promob, AutoCAD, desenho à mão escaneado) ou um código compartilhado. A IA lê paredes, módulos e cotas e monta o projeto.",
   "en": "A photo of a cabinet or room, a project PDF (Promob, AutoCAD, scanned hand drawing) or a shared code. The AI reads walls, cabinets and dimensions and builds the project.",
   "es": "Foto de un mueble o ambiente, PDF de proyecto (Promob, AutoCAD, dibujo a mano escaneado) o un código compartido. La IA lee paredes, módulos y cotas y arma el proyecto."
  }
 },
 {
  "id": "x-import-pdf-como",
  "cat": "importar",
  "alvo": "#po-proj-pdf-btn",
  "kw": "importar pdf passo a passo como import pdf steps importar pdf",
  "pt": "Como importo um PDF?",
  "en": "How do I import a PDF?",
  "es": "¿Cómo importo un PDF?",
  "resp": {
   "pt": "Menu IA › Importar PDF › escolha o arquivo. A IA separa os ambientes, lê as vistas (planta, elevações) e as cotas. Confira a lista de ambientes, clique em Criar e aguarde a barra chegar ao fim.",
   "en": "AI menu › Import PDF › pick the file. The AI splits the rooms, reads the views (plan, elevations) and dimensions. Check the room list, click Create and wait for the bar to finish.",
   "es": "Menú IA › Importar PDF › elige el archivo. La IA separa los ambientes, lee las vistas (planta, elevaciones) y las cotas. Revisa la lista de ambientes, pulsa Crear y espera a que la barra termine."
  }
 },
 {
  "id": "x-import-pdf-tempo",
  "cat": "importar",
  "alvo": "#po-proj-pdf-btn",
  "kw": "demora tempo quanto tempo pdf lento time how long tarda",
  "pt": "Quanto tempo leva pra importar um PDF?",
  "en": "How long does a PDF import take?",
  "es": "¿Cuánto tarda importar un PDF?",
  "resp": {
   "pt": "De 30 s a 2 min por ambiente. A tela mostra as etapas (ler, casar com o catálogo, conferir) e um robô animado enquanto espera. Se passar de 3 min, a leitura falhou: tente de novo com menos páginas.",
   "en": "30 s to 2 min per room. The screen shows the stages (read, match the catalog, check) and an animated robot while waiting. Past 3 min the read failed: try again with fewer pages.",
   "es": "De 30 s a 2 min por ambiente. La pantalla muestra las etapas (leer, casar con el catálogo, revisar) y un robot animado mientras esperas. Si pasa de 3 min, falló: intenta con menos páginas."
  }
 },
 {
  "id": "x-import-pdf-paginas",
  "cat": "importar",
  "alvo": "#po-proj-pdf-btn",
  "kw": "pdf muitas paginas limite tamanho pages limit paginas",
  "pt": "O PDF tem limite de páginas?",
  "en": "Is there a page limit for the PDF?",
  "es": "¿El PDF tiene límite de páginas?",
  "resp": {
   "pt": "Até 20 páginas por leitura. Pra pranchas maiores, separe por ambiente antes de importar; a leitura fica mais fiel.",
   "en": "Up to 20 pages per read. For bigger sets, split by room before importing; the read is more faithful.",
   "es": "Hasta 20 páginas por lectura. Para láminas mayores, separa por ambiente antes de importar; la lectura es más fiel."
  }
 },
 {
  "id": "x-import-foto-dicas",
  "cat": "importar",
  "alvo": "#po-proj-photo-btn",
  "kw": "foto boa dica enquadrar luz photo tips foto consejos",
  "pt": "Que foto funciona melhor pra IA?",
  "en": "Which photo works best for the AI?",
  "es": "¿Qué foto funciona mejor para la IA?",
  "resp": {
   "pt": "Frontal, com o móvel inteiro e um pouco de parede e chão em volta, boa luz e sem pessoas na frente. Render do Promob ou foto de catálogo são ótimos.",
   "en": "Frontal, with the whole cabinet and a bit of wall and floor around it, good light and nobody in front. Promob renders or catalog photos are great.",
   "es": "Frontal, con el mueble entero y algo de pared y piso alrededor, buena luz y sin personas delante. Renders de Promob o fotos de catálogo son ideales."
  }
 },
 {
  "id": "x-import-conferir",
  "cat": "importar",
  "alvo": "#po-proj-pdf-btn",
  "kw": "conferir resultado avisos amarelo nao achou check warnings revisar avisos",
  "pt": "Depois de importar, o que devo conferir?",
  "en": "After importing, what should I check?",
  "es": "Después de importar, ¿qué debo revisar?",
  "resp": {
   "pt": "Abra a faixa de avisos (amarela) acima do projeto: lista o que a IA não encontrou ou mudou (gaveta pequena, módulo fora do catálogo, janela coberta). Depois compare parede por parede com o desenho original.",
   "en": "Open the warnings strip (yellow) above the project: it lists what the AI could not find or changed (small drawer, cabinet outside the catalog, covered window). Then compare wall by wall with the original drawing.",
   "es": "Abre la franja de avisos (amarilla) sobre el proyecto: lista lo que la IA no encontró o cambió (cajón pequeño, módulo fuera del catálogo, ventana cubierta). Luego compara pared por pared con el dibujo original."
  }
 },
 {
  "id": "x-import-espelhar",
  "cat": "importar",
  "alvo": "#po-proj-pdf-btn",
  "kw": "espelhar invertido paredes trocadas mirror flipped espejar",
  "pt": "O ambiente ficou espelhado. O que faço?",
  "en": "The room came out mirrored. What do I do?",
  "es": "El ambiente quedó espejado. ¿Qué hago?",
  "resp": {
   "pt": "Na faixa verde Projeto gerado, clique em Espelhar: ele recria o ambiente invertido (paredes e módulos) sem ler o PDF de novo.",
   "en": "On the green Project created strip, click Mirror: it recreates the room flipped (walls and cabinets) without re-reading the PDF.",
   "es": "En la franja verde Proyecto generado, pulsa Espejar: recrea el ambiente invertido (paredes y módulos) sin volver a leer el PDF."
  }
 },
 {
  "id": "x-import-medidas-erradas",
  "cat": "importar",
  "alvo": "#po-proj-pdf-btn",
  "kw": "medida errada cota diferente ia leu errado wrong size cota equivocada",
  "pt": "A IA leu uma medida errada. Como corrijo?",
  "en": "The AI read a wrong dimension. How do I fix it?",
  "es": "La IA leyó una medida mal. ¿Cómo la corrijo?",
  "resp": {
   "pt": "Selecione o módulo e digite a medida certa no painel da direita. Se o erro se repete sempre, abra Ensinar a IA e registre uma aula explicando a regra.",
   "en": "Select the cabinet and type the right size in the right panel. If the error keeps repeating, open Teach the AI and add a lesson explaining the rule.",
   "es": "Selecciona el módulo y escribe la medida correcta en el panel derecho. Si el error se repite siempre, abre Enseñar a la IA y registra una lección con la regla."
  }
 },
 {
  "id": "x-import-ensinar",
  "cat": "importar",
  "alvo": "#po-proj-teach-btn",
  "kw": "ensinar ia aula regra teach ai lesson ensenar",
  "pt": "O que é Ensinar a IA?",
  "en": "What is Teach the AI?",
  "es": "¿Qué es Enseñar a la IA?",
  "resp": {
   "pt": "É uma lista de aulas (regras em texto) que a IA lê antes de interpretar qualquer foto ou PDF. Ex.: 'prateleira solta na parede = Painel 3/4 Horizontal'. Só a equipe Legno edita; vale pra todos.",
   "en": "A list of lessons (rules in text) the AI reads before interpreting any photo or PDF. E.g. 'loose shelf on the wall = 3/4 Horizontal Panel'. Only the Legno team edits; applies to everyone.",
   "es": "Es una lista de lecciones (reglas en texto) que la IA lee antes de interpretar cualquier foto o PDF. Ej.: 'estante suelto en la pared = Panel 3/4 Horizontal'. Solo el equipo Legno edita; vale para todos."
  }
 },
 {
  "id": "x-import-catalogo-nao-achou",
  "cat": "importar",
  "alvo": "#po-proj-pdf-btn",
  "kw": "modulo nao existe fora do catalogo caixa generica not in catalog no existe",
  "pt": "A IA colocou uma caixa genérica no lugar do módulo. Por quê?",
  "en": "The AI placed a generic box instead of the cabinet. Why?",
  "es": "La IA puso una caja genérica en vez del módulo. ¿Por qué?",
  "resp": {
   "pt": "Não achou módulo parecido no catálogo. Fora de cozinha ela usa só Componentes e Painéis e monta o interior pelas regras. Use Substituir pra trocar pelo módulo certo.",
   "en": "It found no similar cabinet in the catalog. Outside kitchens it only uses Components and Panels and builds the interior by the rules. Use Replace to swap in the right cabinet.",
   "es": "No encontró un módulo parecido en el catálogo. Fuera de cocina usa solo Componentes y Paneles y arma el interior por las reglas. Usa Sustituir para cambiarlo por el módulo correcto."
  }
 },
 {
  "id": "x-import-posicao-colisao",
  "cat": "importar",
  "alvo": null,
  "kw": "ia nao empurra posicao lida colisao ai keeps position posicion leida",
  "pt": "Por que módulos importados ficam atravessados um no outro?",
  "en": "Why do imported cabinets overlap each other?",
  "es": "¿Por qué los módulos importados quedan uno dentro del otro?",
  "resp": {
   "pt": "Regra do sistema: a posição lida no desenho é a posição. A IA não empurra módulo por colisão, pra não bagunçar o layout. Se sobrepôs, a cota do desenho estava inconsistente: ajuste na mão.",
   "en": "System rule: the position read from the drawing is the position. The AI never pushes cabinets on collision, so it won't scramble the layout. If they overlap, the drawing's dimension was inconsistent: adjust by hand.",
   "es": "Regla del sistema: la posición leída en el dibujo es la posición. La IA no empuja módulos por colisión, para no desordenar el layout. Si se superponen, la cota del dibujo era inconsistente: ajusta a mano."
  }
 },
 {
  "id": "x-import-codigo",
  "cat": "importar",
  "alvo": "#po-proj-import-code-btn",
  "kw": "importar codigo colar import code codigo",
  "pt": "Como importo um projeto por código?",
  "en": "How do I import a project by code?",
  "es": "¿Cómo importo un proyecto por código?",
  "resp": {
   "pt": "Menu IA › Importar por código › cole o código recebido. Abre uma cópia independente; mudanças não afetam o original.",
   "en": "AI menu › Import by code › paste the code you received. It opens an independent copy; changes don't affect the original.",
   "es": "Menú IA › Importar por código › pega el código recibido. Abre una copia independiente; los cambios no afectan el original."
  }
 },
 {
  "id": "x-import-promob",
  "cat": "importar",
  "alvo": "#po-proj-importpromob-open-btn",
  "kw": "promob xml importar plano promob",
  "pt": "Dá pra importar direto do Promob?",
  "en": "Can I import straight from Promob?",
  "es": "¿Se puede importar directo de Promob?",
  "resp": {
   "pt": "Sim. Em Importar › Importar do Promob, anexe o arquivo .promob: paredes e posições vêm do Promob e você escolhe o módulo Legno de cada tipo (a escolha fica lembrada). Também dá pra importar o PDF do Promob pela leitura de PDF com IA.",
   "en": "Yes. In Import › Import from Promob, attach the .promob file: walls and positions come from Promob and you choose the Legno cabinet for each type (the choice is remembered). You can also import Promob's PDF through the AI PDF read.",
   "es": "Sí. En Importar › Importar de Promob, adjunta el archivo .promob: paredes y posiciones vienen de Promob y eliges el módulo Legno de cada tipo (la elección se recuerda). También puedes importar el PDF de Promob con la lectura de PDF con IA."
  }
 },
 {
  "id": "x-import-varios-ambientes",
  "cat": "importar",
  "alvo": "#po-proj-pdf-btn",
  "kw": "varios ambientes pdf cozinha closet mesmo arquivo several rooms varios ambientes",
  "pt": "O PDF tem vários ambientes. Vira um projeto só?",
  "en": "The PDF has several rooms. Does it become one project?",
  "es": "El PDF tiene varios ambientes. ¿Se vuelve un solo proyecto?",
  "resp": {
   "pt": "Não: cada ambiente vira um projeto na pasta do cliente. Na lista antes de Criar você desmarca os que não quer.",
   "en": "No: each room becomes a project in the client's folder. In the list before Create you can untick the ones you don't want.",
   "es": "No: cada ambiente se vuelve un proyecto en la carpeta del cliente. En la lista antes de Crear puedes desmarcar los que no quieres."
  }
 },
 {
  "id": "x-led-onde",
  "cat": "led",
  "alvo": "#po-proj-slot-led-btn",
  "kw": "led onde coloco fita iluminacao where led donde led",
  "pt": "Como adiciono LED num módulo?",
  "en": "How do I add LED to a cabinet?",
  "es": "¿Cómo agrego LED a un módulo?",
  "resp": {
   "pt": "Selecione o módulo e clique no ícone de lâmpada da barrinha flutuante. Escolha a posição (embaixo do aéreo, prateleira, interno) e a fita; ele calcula metros e fonte.",
   "en": "Select the cabinet and click the bulb icon on the floating bar. Choose the position (under the wall cabinet, shelf, inside) and the strip; it computes meters and driver.",
   "es": "Selecciona el módulo y pulsa el ícono de lámpara en la barra flotante. Elige la posición (bajo el aéreo, estante, interno) y la cinta; calcula metros y fuente."
  }
 },
 {
  "id": "x-led-preco",
  "cat": "led",
  "alvo": "#po-proj-slot-led-btn",
  "kw": "led preco metro fonte custo led price cost precio led",
  "pt": "Como o LED é cobrado?",
  "en": "How is LED priced?",
  "es": "¿Cómo se cobra el LED?",
  "resp": {
   "pt": "Por metro de fita + perfil, mais a fonte dimensionada pelo total de watts do ambiente e o sensor/interruptor escolhido. Aparece separado no resumo de preço.",
   "en": "Per meter of strip + profile, plus the driver sized by the room's total watts and the chosen sensor/switch. It appears separately in the price summary.",
   "es": "Por metro de cinta + perfil, más la fuente dimensionada por los watts totales del ambiente y el sensor/interruptor elegido. Aparece aparte en el resumen de precio."
  }
 },
 {
  "id": "x-led-sensor",
  "cat": "led",
  "alvo": "#po-proj-slot-led-btn",
  "kw": "sensor porta abrir acende interruptor door sensor sensor",
  "pt": "Dá pra acender o LED ao abrir a porta?",
  "en": "Can the LED turn on when the door opens?",
  "es": "¿El LED puede encender al abrir la puerta?",
  "resp": {
   "pt": "Sim: no painel de LED escolha o acionamento Sensor de porta (ou de gaveta). Pra closet, sensor de presença.",
   "en": "Yes: in the LED panel choose the Door sensor (or drawer) trigger. For closets, a motion sensor.",
   "es": "Sí: en el panel de LED elige el accionamiento Sensor de puerta (o de cajón). Para closet, sensor de presencia."
  }
 },
 {
  "id": "x-led-cor",
  "cat": "led",
  "alvo": "#po-proj-slot-led-btn",
  "kw": "cor led quente fria 3000k 4000k color temperature color led",
  "pt": "Qual temperatura de cor do LED?",
  "en": "Which LED color temperature?",
  "es": "¿Qué temperatura de color del LED?",
  "resp": {
   "pt": "Branco quente 3000K (padrão), neutro 4000K ou frio 6000K; escolha no painel de LED. O render mostra a diferença.",
   "en": "Warm white 3000K (default), neutral 4000K or cool 6000K; choose in the LED panel. The render shows the difference.",
   "es": "Blanco cálido 3000K (estándar), neutro 4000K o frío 6000K; elige en el panel de LED. El render muestra la diferencia."
  }
 },
 {
  "id": "x-led-todos",
  "cat": "led",
  "alvo": "#po-proj-slot-led-btn",
  "kw": "led todos aereos de uma vez apply all led todos",
  "pt": "Como coloco LED em todos os aéreos de uma vez?",
  "en": "How do I add LED to all wall cabinets at once?",
  "es": "¿Cómo pongo LED en todos los aéreos a la vez?",
  "resp": {
   "pt": "Selecione vários aéreos (Ctrl+clique) e abra o LED: a configuração vale pra todos. Ou configure um e use Aplicar aos iguais.",
   "en": "Select several wall cabinets (Ctrl+click) and open LED: the settings apply to all. Or set one and use Apply to similar.",
   "es": "Selecciona varios aéreos (Ctrl+clic) y abre LED: la configuración vale para todos. O configura uno y usa Aplicar a iguales."
  }
 },
 {
  "id": "x-led-remover",
  "cat": "led",
  "alvo": "#po-proj-slot-led-btn",
  "kw": "tirar led remover remove led quitar",
  "pt": "Como removo o LED de um módulo?",
  "en": "How do I remove LED from a cabinet?",
  "es": "¿Cómo quito el LED de un módulo?",
  "resp": {
   "pt": "Abra o painel de LED do módulo e clique em Remover. O preço e a fonte recalculam.",
   "en": "Open the cabinet's LED panel and click Remove. Price and driver recalculate.",
   "es": "Abre el panel de LED del módulo y pulsa Quitar. El precio y la fuente se recalculan."
  }
 },
 {
  "id": "x-pecas-ver",
  "cat": "pecas",
  "alvo": "#po-proj-slot-pieces-btn",
  "kw": "ver pecas lista corte chapa pieces list piezas",
  "pt": "Como vejo a lista de peças de um módulo?",
  "en": "How do I see a cabinet's piece list?",
  "es": "¿Cómo veo la lista de piezas de un módulo?",
  "resp": {
   "pt": "Selecione o módulo e clique em Peças na barrinha flutuante: mostra cada peça (lateral, fundo, porta…) com medida final, material, fita de borda e furação.",
   "en": "Select the cabinet and click Pieces on the floating bar: it shows each piece (side, back, door…) with final size, material, edge banding and drilling.",
   "es": "Selecciona el módulo y pulsa Piezas en la barra flotante: muestra cada pieza (lateral, fondo, puerta…) con medida final, material, canto y perforación."
  }
 },
 {
  "id": "x-pecas-formulas",
  "cat": "pecas",
  "alvo": "#po-proj-slot-pieces-btn",
  "kw": "formula w h d calculo medida peca formula calculo pieza",
  "pt": "Como as medidas das peças são calculadas?",
  "en": "How are piece sizes calculated?",
  "es": "¿Cómo se calculan las medidas de las piezas?",
  "resp": {
   "pt": "Cada peça tem uma fórmula com W, H, D do módulo e a espessura da chapa (ex.: lateral = H × D; porta = vão − 3 mm). Quando você muda o módulo, tudo recalcula.",
   "en": "Each piece has a formula using the cabinet's W, H, D and the board thickness (e.g. side = H × D; door = opening − 3 mm). When you change the cabinet, everything recalculates.",
   "es": "Cada pieza tiene una fórmula con W, H, D del módulo y el espesor del tablero (ej.: lateral = H × D; puerta = vano − 3 mm). Al cambiar el módulo, todo se recalcula."
  }
 },
 {
  "id": "x-pecas-fita",
  "cat": "pecas",
  "alvo": "#po-proj-slot-pieces-btn",
  "kw": "fita de borda lados colados edge banding canto",
  "pt": "Como sei quais lados levam fita de borda?",
  "en": "How do I know which edges get banding?",
  "es": "¿Cómo sé qué lados llevan canto?",
  "resp": {
   "pt": "Na lista de peças, a coluna Fita mostra os lados (F = frente, T, E, D). Frentes levam fita nos 4 lados; laterais só na frente.",
   "en": "In the piece list, the Edge column shows the sides (F = front, T, L, R). Fronts get banding on all 4; sides only on the front.",
   "es": "En la lista de piezas, la columna Canto muestra los lados (F = frente, T, I, D). Los frentes llevan canto en los 4 lados; los laterales solo al frente."
  }
 },
 {
  "id": "x-pecas-exportar",
  "cat": "pecas",
  "alvo": "#po-proj-export-btn",
  "kw": "exportar pecas excel csv corte export pieces exportar piezas",
  "pt": "Como exporto a lista de peças do projeto?",
  "en": "How do I export the project's piece list?",
  "es": "¿Cómo exporto la lista de piezas del proyecto?",
  "resp": {
   "pt": "Menu Exportar › Lista de peças: gera Excel/CSV com todas as peças de todos os módulos, pronta pra otimizador de corte. Só a equipe Legno vê esse botão.",
   "en": "Export menu › Piece list: generates Excel/CSV with every piece of every cabinet, ready for the cut optimizer. Only the Legno team sees this button.",
   "es": "Menú Exportar › Lista de piezas: genera Excel/CSV con todas las piezas de todos los módulos, lista para el optimizador de corte. Solo el equipo Legno ve ese botón."
  }
 },
 {
  "id": "x-pecas-fundo",
  "cat": "pecas",
  "alvo": "#po-proj-slot-pieces-btn",
  "kw": "fundo espessura 1/4 3/4 back panel fondo",
  "pt": "Qual a espessura do fundo?",
  "en": "How thick is the back panel?",
  "es": "¿Qué espesor tiene el fondo?",
  "resp": {
   "pt": "Padrão 1/4\" (6 mm) encaixado no rasgo; nos Componentes dá pra escolher fundo 3/4\" pra móvel suspenso ou com porta de correr.",
   "en": "Standard 1/4\" (6 mm) in a groove; on Components you can choose a 3/4\" back for wall-hung units or sliding doors.",
   "es": "Estándar 1/4\" (6 mm) en ranura; en Componentes puedes elegir fondo 3/4\" para mueble suspendido o con puerta corrediza."
  }
 },
 {
  "id": "x-pecas-rodape",
  "cat": "pecas",
  "alvo": "#po-proj-slot-pieces-btn",
  "kw": "rodape toe kick 4 1/2 altura rodape zocalo mueble",
  "pt": "Qual a altura do rodapé dos módulos?",
  "en": "How tall is the cabinet toe kick?",
  "es": "¿Qué altura tiene el zócalo de los módulos?",
  "resp": {
   "pt": "Linha Classic: 4½\" (114 mm) recuado 3\". Componentes: rodapé de 3\" ou 4½\", ou sem rodapé (apoiado/suspenso). Rodapés de módulos vizinhos se alinham.",
   "en": "Classic line: 4½\" (114 mm) set back 3\". Components: 3\" or 4½\" toe, or none (set on floor/wall-hung). Toe kicks of neighbors line up.",
   "es": "Línea Classic: 4½\" (114 mm) retraído 3\". Componentes: zócalo de 3\" o 4½\", o sin zócalo (apoyado/suspendido). Los zócalos vecinos se alinean."
  }
 },
 {
  "id": "x-pecas-furacao",
  "cat": "pecas",
  "alvo": "#po-proj-slot-pieces-btn",
  "kw": "furacao dobradica sistema 32 cnc drilling perforacion",
  "pt": "As peças já vêm com furação?",
  "en": "Do pieces come pre-drilled?",
  "es": "¿Las piezas vienen perforadas?",
  "resp": {
   "pt": "Sim: o sistema gera a furação de dobradiça (35 mm), linha de furos 32 mm pra prateleira regulável e minifix nas divisórias. Sai na lista de peças e vai pra CNC.",
   "en": "Yes: the system generates hinge drilling (35 mm), the 32 mm hole line for adjustable shelves and cam locks on dividers. It's on the piece list and goes to the CNC.",
   "es": "Sí: el sistema genera la perforación de bisagra (35 mm), la línea de agujeros 32 mm para estante regulable y minifix en divisiones. Sale en la lista de piezas y va al CNC."
  }
 },
 {
  "id": "x-cores-trocar-um",
  "cat": "cores",
  "alvo": "#po-proj-slot-color-btn",
  "kw": "trocar cor um modulo material acabamento change color material cambiar color",
  "pt": "Como troco a cor de um módulo só?",
  "en": "How do I change the color of one cabinet?",
  "es": "¿Cómo cambio el color de un solo módulo?",
  "resp": {
   "pt": "Selecione o módulo e use Cores no painel da direita: Caixa, Frente e Interior separados. Clique na amostra pra escolher.",
   "en": "Select the cabinet and use Colors in the right panel: Box, Front and Interior separately. Click the swatch to pick.",
   "es": "Selecciona el módulo y usa Colores en el panel derecho: Caja, Frente e Interior por separado. Haz clic en la muestra para elegir."
  }
 },
 {
  "id": "x-cores-todos",
  "cat": "cores",
  "alvo": "#po-proj-colors-btn",
  "kw": "trocar cor todos ambiente inteiro change all colors cambiar todos",
  "pt": "Como troco a cor de todo o ambiente?",
  "en": "How do I change the color of the whole room?",
  "es": "¿Cómo cambio el color de todo el ambiente?",
  "resp": {
   "pt": "Menu Cores (barra de cima): Caixa, Frente e Interior do ambiente. Módulos com cor própria perguntam se devem seguir.",
   "en": "Colors menu (top bar): Box, Front and Interior for the room. Cabinets with their own color ask whether to follow.",
   "es": "Menú Colores (barra superior): Caja, Frente e Interior del ambiente. Los módulos con color propio preguntan si deben seguir."
  }
 },
 {
  "id": "x-cores-frente-diferente",
  "cat": "cores",
  "alvo": "#po-proj-slot-color-btn",
  "kw": "frente cor diferente caixa duas cores two tone frente distinta",
  "pt": "Posso ter frente de uma cor e caixa de outra?",
  "en": "Can the front be one color and the box another?",
  "es": "¿Puedo tener frente de un color y caja de otro?",
  "resp": {
   "pt": "Sim. Caixa, Frente e Interior são independentes, por módulo ou pro ambiente. É comum caixa branca por dentro e frente colorida.",
   "en": "Yes. Box, Front and Interior are independent, per cabinet or for the room. White inside with a colored front is common.",
   "es": "Sí. Caja, Frente e Interior son independientes, por módulo o para el ambiente. Es común caja blanca por dentro y frente de color."
  }
 },
 {
  "id": "x-cores-materiais",
  "cat": "cores",
  "alvo": "#po-proj-colors-btn",
  "kw": "materiais melamina laca madeira textura quais materials materiales",
  "pt": "Quais materiais existem?",
  "en": "Which materials are available?",
  "es": "¿Qué materiales hay?",
  "resp": {
   "pt": "Melamina/TFL (lisos e amadeirados), laca (pintura, cor sob medida), e portas Shaker/Glass por modelo. Cada material tem preço próprio por pé quadrado.",
   "en": "Melamine/TFL (solids and woodgrains), lacquer (paint, custom color) and Shaker/Glass doors by model. Each material has its own price per square foot.",
   "es": "Melamina/TFL (lisos y maderas), laca (pintura, color a medida) y puertas Shaker/Glass por modelo. Cada material tiene precio propio por pie cuadrado."
  }
 },
 {
  "id": "x-cores-laca-custom",
  "cat": "cores",
  "alvo": "#po-proj-colors-btn",
  "kw": "laca cor personalizada ral sherwin lacquer custom color laca personalizada",
  "pt": "Dá pra pedir uma cor de laca personalizada?",
  "en": "Can I order a custom lacquer color?",
  "es": "¿Puedo pedir un color de laca personalizado?",
  "resp": {
   "pt": "Sim: em Cores escolha Laca › Cor personalizada e informe o código (RAL, Sherwin, Benjamin Moore). O preço é o da laca; a cor é confirmada na produção.",
   "en": "Yes: in Colors pick Lacquer › Custom color and enter the code (RAL, Sherwin, Benjamin Moore). Price is the lacquer's; the color is confirmed in production.",
   "es": "Sí: en Colores elige Laca › Color personalizado e informa el código (RAL, Sherwin, Benjamin Moore). El precio es el de laca; el color se confirma en producción."
  }
 },
 {
  "id": "x-cores-veio",
  "cat": "cores",
  "alvo": "#po-proj-slot-color-btn",
  "kw": "veio madeira direcao vertical horizontal grain direction veta",
  "pt": "Como mudo a direção do veio da madeira?",
  "en": "How do I change the wood grain direction?",
  "es": "¿Cómo cambio la dirección de la veta?",
  "resp": {
   "pt": "No painel da direita, Veio: Vertical (padrão) ou Horizontal, por módulo. Afeta corte e preço das frentes amadeiradas.",
   "en": "In the right panel, Grain: Vertical (default) or Horizontal, per cabinet. It affects cut and price of woodgrain fronts.",
   "es": "En el panel derecho, Veta: Vertical (estándar) u Horizontal, por módulo. Afecta corte y precio de los frentes de madera."
  }
 },
 {
  "id": "x-cores-puxador",
  "cat": "cores",
  "alvo": "#po-proj-config-panel",
  "kw": "puxador modelo perfil gola handle pull tirador",
  "pt": "Como escolho o puxador?",
  "en": "How do I choose the handle?",
  "es": "¿Cómo elijo el tirador?",
  "resp": {
   "pt": "Com o módulo selecionado, abra Puxador no painel da direita e escolha pela foto (knobs primeiro, depois alças por entre-furos). Embaixo escolha posição e sentido na porta e na gaveta. Sem nada selecionado, o mesmo painel aplica o puxador em todos os módulos.",
   "en": "With the cabinet selected, open Handle in the right panel and pick by photo (knobs first, then pulls by hole spacing). Below, choose position and direction for doors and drawers. With nothing selected, the same panel applies the handle to every cabinet.",
   "es": "Con el módulo seleccionado, abre Tirador en el panel derecho y elige por la foto (pomos primero, luego tiradores por distancia entre agujeros). Abajo elige posición y sentido en la puerta y en el cajón. Sin nada seleccionado, el mismo panel aplica el tirador a todos los módulos."
  }
 },
 {
  "id": "x-cores-modelo-porta",
  "cat": "cores",
  "alvo": "#po-proj-door-model-btn",
  "kw": "modelo porta shaker slab lisa 5 piece door model modelo puerta",
  "pt": "Como troco o modelo da porta (Shaker, lisa)?",
  "en": "How do I change the door model (Shaker, slab)?",
  "es": "¿Cómo cambio el modelo de puerta (Shaker, lisa)?",
  "resp": {
   "pt": "Menu Modelo de porta (ou Troca rápida): Slab lisa, Shaker, Shaker Glass, Glass Aluminium. Muda o 3D, as peças e o preço.",
   "en": "Door model menu (or Quick swap): Slab, Shaker, Shaker Glass, Glass Aluminium. It changes the 3D, the pieces and the price.",
   "es": "Menú Modelo de puerta (o Cambio rápido): Slab lisa, Shaker, Shaker Glass, Glass Aluminium. Cambia el 3D, las piezas y el precio."
  }
 },
 {
  "id": "x-cores-copiar",
  "cat": "cores",
  "alvo": "#po-proj-slot-color-btn",
  "kw": "copiar cor de um pra outro pincel copy color copiar color",
  "pt": "Como copio as cores de um módulo pra outros?",
  "en": "How do I copy one cabinet's colors to others?",
  "es": "¿Cómo copio los colores de un módulo a otros?",
  "resp": {
   "pt": "Selecione o módulo de referência e use Aplicar aos iguais (ou selecione vários com Ctrl e escolha a cor uma vez).",
   "en": "Select the reference cabinet and use Apply to similar (or select several with Ctrl and pick the color once).",
   "es": "Selecciona el módulo de referencia y usa Aplicar a iguales (o selecciona varios con Ctrl y elige el color una vez)."
  }
 },
 {
  "id": "x-vista-camera",
  "cat": "vista",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "girar camera mover zoom orbit camera girar camara",
  "pt": "Como giro e aproximo a câmera?",
  "en": "How do I orbit and zoom the camera?",
  "es": "¿Cómo giro y acerco la cámara?",
  "resp": {
   "pt": "Botão direito arrasta pra girar, roda do mouse aproxima, botão do meio (ou Shift+direito) desloca. No iPad, dois dedos. Em Atalhos dá pra trocar os botões.",
   "en": "Right-drag orbits, mouse wheel zooms, middle button (or Shift+right) pans. On iPad, two fingers. Shortcuts lets you swap the buttons.",
   "es": "Botón derecho arrastra para girar, rueda acerca, botón del medio (o Shift+derecho) desplaza. En iPad, dos dedos. En Atajos puedes cambiar los botones."
  }
 },
 {
  "id": "x-vista-frontal",
  "cat": "vista",
  "alvo": "#po-proj-view-btn",
  "kw": "vista frontal elevacao parede de frente front view elevation vista frontal",
  "pt": "Como vejo uma parede de frente (elevação)?",
  "en": "How do I see a wall head-on (elevation)?",
  "es": "¿Cómo veo una pared de frente (elevación)?",
  "resp": {
   "pt": "Menu Vista › Frontal e escolha a parede, ou clique no número da parede no mini-mapa. A tecla F volta pra frontal da parede selecionada.",
   "en": "View menu › Front and choose the wall, or click the wall number on the mini-map. The F key returns to the selected wall's front view.",
   "es": "Menú Vista › Frontal y elige la pared, o haz clic en el número de pared en el minimapa. La tecla F vuelve a la frontal de la pared seleccionada."
  }
 },
 {
  "id": "x-vista-planta",
  "cat": "vista",
  "alvo": "#po-proj-view-btn",
  "kw": "vista de cima planta top view planta",
  "pt": "Como vejo o ambiente de cima (planta)?",
  "en": "How do I see the room from above (plan)?",
  "es": "¿Cómo veo el ambiente desde arriba (planta)?",
  "resp": {
   "pt": "Menu Vista › Planta (tecla T). Nessa vista dá pra arrastar módulos no piso e ver as cotas das paredes.",
   "en": "View menu › Plan (T key). In this view you can drag cabinets on the floor and see wall dimensions.",
   "es": "Menú Vista › Planta (tecla T). En esa vista puedes arrastrar módulos en el piso y ver las cotas de las paredes."
  }
 },
 {
  "id": "x-vista-camadas",
  "cat": "vista",
  "alvo": "#po-proj-layers-btn",
  "kw": "camadas esconder portas cotas numeros layers ocultar capas",
  "pt": "Pra que serve o menu Camadas?",
  "en": "What is the Layers menu for?",
  "es": "¿Para qué sirve el menú Capas?",
  "resp": {
   "pt": "Liga/desliga o que aparece: portas (pra ver o interior), cotas, números dos módulos, bancada, eletros, paredes transparentes e grade do piso.",
   "en": "Toggles what shows: doors (to see the interior), dimensions, cabinet numbers, countertop, appliances, transparent walls and floor grid.",
   "es": "Enciende/apaga lo que se ve: puertas (para ver el interior), cotas, números de módulos, encimera, electros, paredes transparentes y grilla del piso."
  }
 },
 {
  "id": "x-vista-sem-portas",
  "cat": "vista",
  "alvo": "#po-proj-layers-btn",
  "kw": "ver interior sem portas abrir portas see inside no doors ver interior",
  "pt": "Como vejo o interior dos módulos sem as portas?",
  "en": "How do I see inside the cabinets without doors?",
  "es": "¿Cómo veo el interior de los módulos sin puertas?",
  "resp": {
   "pt": "Camadas › Portas desligado. As portas somem só na tela; continuam no projeto e no preço.",
   "en": "Layers › Doors off. Doors vanish on screen only; they stay in the project and the price.",
   "es": "Capas › Puertas apagado. Las puertas desaparecen solo en pantalla; siguen en el proyecto y el precio."
  }
 },
 {
  "id": "x-vista-cotas",
  "cat": "vista",
  "alvo": "#po-proj-layers-btn",
  "kw": "cotas medidas na tela mostrar dimensions on screen cotas",
  "pt": "Como mostro as cotas no 3D?",
  "en": "How do I show dimensions in the 3D?",
  "es": "¿Cómo muestro las cotas en el 3D?",
  "resp": {
   "pt": "Camadas › Cotas. Mostra largura de cada módulo, vãos até a parede e altura do chão. Na vista Frontal fica igual a uma elevação técnica.",
   "en": "Layers › Dimensions. Shows each cabinet's width, gaps to the wall and floor height. In Front view it looks like a technical elevation.",
   "es": "Capas › Cotas. Muestra el ancho de cada módulo, huecos hasta la pared y altura del piso. En vista Frontal queda como una elevación técnica."
  }
 },
 {
  "id": "x-vista-parede-transparente",
  "cat": "vista",
  "alvo": "#po-proj-layers-btn",
  "kw": "parede atrapalha ver transparente wall in the way transparent pared transparente",
  "pt": "A parede da frente atrapalha a visão. Como resolvo?",
  "en": "The front wall blocks the view. How do I fix it?",
  "es": "La pared de adelante tapa la vista. ¿Cómo lo resuelvo?",
  "resp": {
   "pt": "As paredes viradas pra câmera já ficam transparentes sozinhas. Se precisar, Camadas › Paredes transparentes ou oculte a parede no editor.",
   "en": "Walls facing the camera already turn transparent on their own. If needed, Layers › Transparent walls or hide the wall in the editor.",
   "es": "Las paredes de frente a la cámara ya se vuelven transparentes solas. Si hace falta, Capas › Paredes transparentes u oculta la pared en el editor."
  }
 },
 {
  "id": "x-vista-minimapa",
  "cat": "vista",
  "alvo": "#po-proj-minimap",
  "kw": "mini mapa numeros paredes canto minimap minimapa",
  "pt": "O que é o mini-mapa no canto?",
  "en": "What is the mini-map in the corner?",
  "es": "¿Qué es el minimapa de la esquina?",
  "resp": {
   "pt": "A planta pequena com as paredes numeradas. Clique numa parede pra ir à frontal dela; o ponto mostra onde a câmera está.",
   "en": "The small plan with numbered walls. Click a wall to go to its front view; the dot shows where the camera is.",
   "es": "La planta pequeña con las paredes numeradas. Haz clic en una pared para ir a su frontal; el punto muestra dónde está la cámara."
  }
 },
 {
  "id": "x-vista-passeio",
  "cat": "vista",
  "alvo": "#po-proj-view-btn",
  "kw": "andar dentro primeira pessoa passeio walkthrough first person recorrido",
  "pt": "Dá pra andar dentro do ambiente?",
  "en": "Can I walk inside the room?",
  "es": "¿Puedo caminar dentro del ambiente?",
  "resp": {
   "pt": "Ainda não tem modo de andar dentro do ambiente. Gire e aproxime a câmera até a altura dos olhos, ou use Testar em AR (Android) pra ver os móveis no espaço real.",
   "en": "There is no walk-through mode yet. Rotate and zoom the camera down to eye level, or use Try in AR (Android) to see the cabinets in the real space.",
   "es": "Todavía no hay modo para caminar dentro del ambiente. Gira y acerca la cámara a la altura de los ojos, o usa Probar en AR (Android) para ver los muebles en el espacio real."
  }
 },
 {
  "id": "x-render-como",
  "cat": "render",
  "alvo": "#po-proj-render-btn",
  "kw": "render imagem realista gerar render realistic imagen render",
  "pt": "Como gero um render realista?",
  "en": "How do I create a realistic render?",
  "es": "¿Cómo genero un render realista?",
  "resp": {
   "pt": "Posicione a câmera como quer a foto e clique em Render (ícone de câmera). Escolha qualidade e proporção; a imagem vai pra galeria do projeto.",
   "en": "Position the camera the way you want the shot and click Render (camera icon). Pick quality and aspect; the image goes to the project gallery.",
   "es": "Ubica la cámara como quieres la foto y pulsa Render (ícono de cámara). Elige calidad y proporción; la imagen va a la galería del proyecto."
  }
 },
 {
  "id": "x-render-ia",
  "cat": "render",
  "alvo": "#po-proj-render-btn",
  "kw": "render ia inteligencia artificial foto realista ai render render ia",
  "pt": "O que é o Render com IA?",
  "en": "What is the AI Render?",
  "es": "¿Qué es el Render con IA?",
  "resp": {
   "pt": "No editor, Render › Render com IA: o portal faz o render realista e depois a IA transforma em uma foto de ambiente real (piso, teto, bancada, luz), com a mesma câmera e sem mudar os móveis. LED só aparece se o projeto tiver LED. Pra baixar, você lê e assina o termo (nome + concordo); a imagem sai com o aviso \"Imagem gerada por IA… mera imagem ilustrativa aproximada\" gravado no rodapé, e o termo fica registrado no projeto e no pedido. Vale sempre o projeto do portal.",
   "en": "In the editor, Render › AI render: the portal makes the photoreal render and then the AI turns it into a real-room photo (floor, ceiling, countertop, light), with the same camera and without changing the cabinets. LED only shows if the project has LED. To download, you read and sign the acknowledgment (name + agree); the image carries the notice \"AI-generated image… approximate illustrative image only\" burned into the bottom, and the acknowledgment is recorded in the project and the order. The portal project always prevails.",
   "es": "En el editor, Render › Render con IA: el portal hace el render realista y luego la IA lo convierte en una foto de ambiente real (piso, techo, encimera, luz), con la misma cámara y sin cambiar los muebles. El LED solo aparece si el proyecto tiene LED. Para descargar, lees y firmas el término (nombre + acepto); la imagen sale con el aviso \"Imagen generada por IA… imagen ilustrativa aproximada\" grabado abajo, y el término queda registrado en el proyecto y en el pedido. Siempre vale el proyecto del portal."
  }
 },
 {
  "id": "x-render-galeria",
  "cat": "render",
  "alvo": "#po-proj-gallery-btn",
  "kw": "galeria renders salvos baixar gallery saved galeria",
  "pt": "Onde ficam os renders que já fiz?",
  "en": "Where are the renders I made?",
  "es": "¿Dónde quedan los renders que hice?",
  "resp": {
   "pt": "Em Render › Imagens: todo print e render do projeto fica guardado ali. Dá pra ver grande, baixar, excluir e marcar com ★ as que vão na capa da proposta e do plano técnico.",
   "en": "In Render › Images: every print and render of the project is kept there. You can view it large, download, delete and star ★ the ones for the cover of the proposal and technical plan.",
   "es": "En Render › Imágenes: cada captura y render del proyecto queda guardado ahí. Puedes verlo grande, descargar, borrar y marcar con ★ las de la portada de la propuesta y del plano técnico."
  }
 },
 {
  "id": "x-render-luz",
  "cat": "render",
  "alvo": "#po-proj-render-btn",
  "kw": "luz ambiente escuro claro iluminacao render lighting dark iluminacion",
  "pt": "O render ficou escuro. Como melhoro?",
  "en": "The render came out dark. How do I improve it?",
  "es": "El render salió oscuro. ¿Cómo lo mejoro?",
  "resp": {
   "pt": "No painel de Render ajuste Luz ambiente e Hora do dia, ou ligue os LEDs dos módulos. Paredes claras também ajudam.",
   "en": "In the Render panel adjust Ambient light and Time of day, or turn on the cabinets' LEDs. Light walls help too.",
   "es": "En el panel de Render ajusta Luz ambiente y Hora del día, o enciende los LED de los módulos. Las paredes claras también ayudan."
  }
 },
 {
  "id": "x-render-cor-parede",
  "cat": "render",
  "alvo": "#po-proj-wall-editor-btn",
  "kw": "cor parede pintura textura wall color paint color pared",
  "pt": "Como mudo a cor da parede?",
  "en": "How do I change the wall color?",
  "es": "¿Cómo cambio el color de la pared?",
  "resp": {
   "pt": "No editor de paredes, cada parede tem Cor/Textura (pintura, azulejo, tijolo). Só visual.",
   "en": "In the wall editor each wall has Color/Texture (paint, tile, brick). Visual only.",
   "es": "En el editor de paredes cada pared tiene Color/Textura (pintura, azulejo, ladrillo). Solo visual."
  }
 },
 {
  "id": "x-render-plano-tecnico",
  "cat": "render",
  "alvo": "#po-proj-plan-btn",
  "kw": "plano tecnico pdf elevacao cotas technical plan plano tecnico",
  "pt": "Como gero o Plano Técnico?",
  "en": "How do I generate the Technical Plan?",
  "es": "¿Cómo genero el Plano Técnico?",
  "resp": {
   "pt": "Menu Exportar › Plano Técnico: PDF com planta cotada, elevação de cada parede, lista de módulos numerados e medidas. Sai em mm ou polegadas.",
   "en": "Export menu › Technical Plan: PDF with dimensioned plan, elevation of each wall, numbered cabinet list and sizes. In mm or inches.",
   "es": "Menú Exportar › Plano Técnico: PDF con planta acotada, elevación de cada pared, lista de módulos numerados y medidas. En mm o pulgadas."
  }
 },
 {
  "id": "x-render-proposta",
  "cat": "render",
  "alvo": "#po-proj-proposal-btn",
  "kw": "proposta pdf cliente orcamento bonito proposal pdf propuesta",
  "pt": "Como gero a Proposta pro cliente?",
  "en": "How do I generate the client Proposal?",
  "es": "¿Cómo genero la Propuesta para el cliente?",
  "resp": {
   "pt": "Menu Exportar › Proposta: PDF com renders escolhidos, lista de módulos com preço (ou só total), referências e seus dados. Você escolhe se mostra o preço por item.",
   "en": "Export menu › Proposal: PDF with chosen renders, cabinet list with price (or total only), references and your details. You choose whether to show per-item prices.",
   "es": "Menú Exportar › Propuesta: PDF con renders elegidos, lista de módulos con precio (o solo total), referencias y tus datos. Eliges si muestra el precio por ítem."
  }
 },
 {
  "id": "x-preco-ver",
  "cat": "preco",
  "alvo": "#po-proj-price-btn",
  "kw": "ver preco total projeto resumo price total precio",
  "pt": "Onde vejo o preço do projeto?",
  "en": "Where do I see the project price?",
  "es": "¿Dónde veo el precio del proyecto?",
  "resp": {
   "pt": "Botão Preço na barra: resumo por módulo, LED, bancada e total. O preço de um módulo só aparece no ícone $ da barrinha flutuante.",
   "en": "Price button on the toolbar: summary per cabinet, LED, countertop and total. A single cabinet's price is under the $ icon on the floating bar.",
   "es": "Botón Precio en la barra: resumen por módulo, LED, encimera y total. El precio de un solo módulo aparece en el ícono $ de la barra flotante."
  }
 },
 {
  "id": "x-preco-como-calcula",
  "cat": "preco",
  "alvo": "#po-proj-price-btn",
  "kw": "como calcula preco pe quadrado material how is price computed como se calcula",
  "pt": "Como o preço é calculado?",
  "en": "How is the price calculated?",
  "es": "¿Cómo se calcula el precio?",
  "resp": {
   "pt": "Peça por peça: área de chapa × preço do material + fita de borda + ferragens (dobradiças, corrediças, pinos) + mão de obra por módulo. Por isso muda ao mexer no Construtor ou nas cores.",
   "en": "Piece by piece: board area × material price + edge banding + hardware (hinges, slides, pins) + labor per cabinet. That's why it changes when you edit the Builder or colors.",
   "es": "Pieza por pieza: área de tablero × precio del material + canto + herrajes (bisagras, correderas, pines) + mano de obra por módulo. Por eso cambia al tocar el Constructor o los colores."
  }
 },
 {
  "id": "x-preco-desconto",
  "cat": "preco",
  "alvo": "#po-proj-price-btn",
  "kw": "desconto margem markup revenda discount descuento",
  "pt": "Como aplico desconto ou margem?",
  "en": "How do I apply a discount or markup?",
  "es": "¿Cómo aplico descuento o margen?",
  "resp": {
   "pt": "No resumo de Preço, campo Ajuste (%): positivo é margem, negativo desconto. Vale pra Proposta; o pedido pra fábrica usa o preço de tabela.",
   "en": "In the Price summary, Adjustment (%): positive is markup, negative discount. Applies to the Proposal; the factory order uses list price.",
   "es": "En el resumen de Precio, campo Ajuste (%): positivo es margen, negativo descuento. Vale para la Propuesta; el pedido a fábrica usa precio de lista."
  }
 },
 {
  "id": "x-preco-mudou",
  "cat": "preco",
  "alvo": "#po-proj-price-btn",
  "kw": "preco mudou sozinho diferente ontem price changed precio cambio",
  "pt": "O preço mudou sem eu mexer. Por quê?",
  "en": "The price changed without me touching it. Why?",
  "es": "El precio cambió sin que tocara nada. ¿Por qué?",
  "resp": {
   "pt": "Tabelas de material e ferragem são atualizadas pela Legno; ao reabrir o projeto, ele recalcula com a tabela do dia. Um pedido já enviado mantém o preço fechado.",
   "en": "Material and hardware tables are updated by Legno; when you reopen a project it recalculates with today's table. A sent order keeps its closed price.",
   "es": "Las tablas de material y herrajes las actualiza Legno; al reabrir el proyecto recalcula con la tabla del día. Un pedido enviado mantiene el precio cerrado."
  }
 },
 {
  "id": "x-preco-bancada",
  "cat": "preco",
  "alvo": "#po-proj-price-btn",
  "kw": "bancada entra no preco pedra countertop included encimera precio",
  "pt": "A bancada entra no preço?",
  "en": "Is the countertop included in the price?",
  "es": "¿La encimera entra en el precio?",
  "resp": {
   "pt": "Aparece em linha separada no resumo, só como estimativa por pé quadrado da pedra escolhida. Não vai no pedido de módulos.",
   "en": "It shows as a separate line in the summary, as an estimate per square foot of the chosen stone only. It is not part of the cabinet order.",
   "es": "Aparece en línea separada en el resumen, solo como estimación por pie cuadrado de la piedra elegida. No va en el pedido de módulos."
  }
 },
 {
  "id": "x-preco-instalacao",
  "cat": "preco",
  "alvo": "#po-proj-price-btn",
  "kw": "instalacao entrega frete incluso installation delivery instalacion",
  "pt": "Instalação e entrega estão no preço?",
  "en": "Are installation and delivery in the price?",
  "es": "¿Instalación y entrega están en el precio?",
  "resp": {
   "pt": "Não. O preço é dos módulos montados na fábrica. Entrega e instalação são cotadas à parte no pedido.",
   "en": "No. The price is for cabinets assembled at the factory. Delivery and installation are quoted separately on the order.",
   "es": "No. El precio es de los módulos armados en fábrica. Entrega e instalación se cotizan aparte en el pedido."
  }
 },
 {
  "id": "x-preco-unidade",
  "cat": "preco",
  "alvo": "#po-proj-unit-toggle",
  "kw": "polegada milimetro trocar unidade inches mm unit pulgadas",
  "pt": "Como troco entre polegadas e milímetros?",
  "en": "How do I switch between inches and millimeters?",
  "es": "¿Cómo cambio entre pulgadas y milímetros?",
  "resp": {
   "pt": "Seletor de unidade no canto superior (mm / in). Muda cotas, painéis e PDFs; por dentro tudo é mm, então nada se perde.",
   "en": "Unit selector in the top corner (mm / in). It changes dimensions, panels and PDFs; internally everything is mm, so nothing is lost.",
   "es": "Selector de unidad en la esquina superior (mm / in). Cambia cotas, paneles y PDFs; por dentro todo es mm, así que nada se pierde."
  }
 },
 {
  "id": "x-preco-new-quote",
  "cat": "preco",
  "alvo": "#po-nav-quote",
  "kw": "new quote orcamento rapido um modulo quick quote presupuesto rapido",
  "pt": "Pra que serve o New Quote?",
  "en": "What is New Quote for?",
  "es": "¿Para qué sirve New Quote?",
  "resp": {
   "pt": "Orçamento rápido de um módulo só: escolha, meça, veja o preço e as peças sem montar ambiente. Dá pra mandar pro carrinho ou pra um projeto.",
   "en": "Quick quote for a single cabinet: pick, size, see price and pieces without building a room. You can send it to the cart or a project.",
   "es": "Presupuesto rápido de un solo módulo: elige, mide, ve el precio y las piezas sin armar ambiente. Puedes mandarlo al carrito o a un proyecto."
  }
 },
 {
  "id": "x-pedido-enviar",
  "cat": "pedidos",
  "alvo": "#po-proj-order-btn",
  "kw": "enviar pedido fabrica fechar send order enviar pedido",
  "pt": "Como envio o projeto como pedido?",
  "en": "How do I send the project as an order?",
  "es": "¿Cómo envío el proyecto como pedido?",
  "resp": {
   "pt": "Na Central de Pedidos, clique em ENVIAR PRA FÁBRICA na linha do projeto. Informe PO, ambiente e endereço da obra, leia e aceite os Termos e Condições do Pedido. O projeto fica congelado e o pedido já sai aprovado.",
   "en": "In the Order Center, click SEND TO FACTORY on the project row. Enter the PO, room and job site address, then read and accept the Order Terms and Conditions. The project is frozen and the order goes out already approved.",
   "es": "En la Central de Pedidos, haz clic en ENVIAR A FÁBRICA en la fila del proyecto. Indica PO, ambiente y dirección de la obra, y lee y acepta los Términos y Condiciones del Pedido. El proyecto queda congelado y el pedido sale ya aprobado."
  }
 },
 {
  "id": "x-pedido-status",
  "cat": "pedidos",
  "alvo": "#po-nav-orders",
  "kw": "status pedido producao andamento order status estado pedido",
  "pt": "Como acompanho o status do pedido?",
  "en": "How do I track the order status?",
  "es": "¿Cómo sigo el estado del pedido?",
  "resp": {
   "pt": "Na Central de Pedidos cada pedido mostra a etapa em cores: Waiting approval, Waiting release, Scheduled, In Production (com a % de embalagem), Packed, Ready for pickup e Completed. A seta ▾ abre os detalhes.",
   "en": "In the Order Center each order shows its stage in color: Waiting approval, Waiting release, Scheduled, In Production (with the packing %), Packed, Ready for pickup and Completed. The ▾ arrow opens the details.",
   "es": "En la Central de Pedidos cada pedido muestra la etapa en colores: Waiting approval, Waiting release, Scheduled, In Production (con el % de embalaje), Packed, Ready for pickup y Completed. La flecha ▾ abre los detalles."
  }
 },
 {
  "id": "x-pedido-alterar",
  "cat": "pedidos",
  "alvo": "#po-nav-orders",
  "kw": "alterar pedido enviado mudar depois change sent order cambiar pedido",
  "pt": "Posso alterar um pedido já enviado?",
  "en": "Can I change an order after sending it?",
  "es": "¿Puedo cambiar un pedido ya enviado?",
  "resp": {
   "pt": "Enquanto está em Recebido/Em revisão, sim: abra o pedido › Editar, ajuste e reenvie (vira revisão 2). Depois de Aprovado, fale com a Legno pelo chat do pedido.",
   "en": "While it is Received/In review, yes: open the order › Edit, adjust and resend (becomes revision 2). After Approved, contact Legno through the order chat.",
   "es": "Mientras está en Recibido/En revisión, sí: abre el pedido › Editar, ajusta y reenvía (pasa a revisión 2). Después de Aprobado, habla con Legno por el chat del pedido."
  }
 },
 {
  "id": "x-pedido-cancelar",
  "cat": "pedidos",
  "alvo": "#po-nav-orders",
  "kw": "cancelar pedido cancel order cancelar",
  "pt": "Como cancelo um pedido?",
  "en": "How do I cancel an order?",
  "es": "¿Cómo cancelo un pedido?",
  "resp": {
   "pt": "Abra o pedido e clique em Cancelar (só antes de Produção). Depois disso, peça pelo chat do pedido; pode haver custo de material já cortado.",
   "en": "Open the order and click Cancel (only before Production). After that, ask through the order chat; there may be a cost for material already cut.",
   "es": "Abre el pedido y pulsa Cancelar (solo antes de Producción). Después, pide por el chat del pedido; puede haber costo de material ya cortado."
  }
 },
 {
  "id": "x-pedido-carrinho",
  "cat": "pedidos",
  "alvo": "#po-nav-cart",
  "kw": "carrinho adicionar modulo solto cart carrito",
  "pt": "Pra que serve o carrinho?",
  "en": "What is the cart for?",
  "es": "¿Para qué sirve el carrito?",
  "resp": {
   "pt": "Pra pedir módulos soltos (de New Quote) sem montar projeto: peças de reposição, um módulo extra. Projetos completos vão direto como pedido.",
   "en": "To order loose cabinets (from New Quote) without a project: replacement parts, one extra cabinet. Full projects go straight as an order.",
   "es": "Para pedir módulos sueltos (de New Quote) sin armar proyecto: repuestos, un módulo extra. Los proyectos completos van directo como pedido."
  }
 },
 {
  "id": "x-pedido-prazo",
  "cat": "pedidos",
  "alvo": "#po-nav-orders",
  "kw": "prazo entrega quanto tempo lead time plazo",
  "pt": "Qual o prazo de produção?",
  "en": "What is the production lead time?",
  "es": "¿Cuál es el plazo de producción?",
  "resp": {
   "pt": "Aparece no pedido depois da aprovação, conforme a fila e os materiais. Lacas e cores especiais levam mais. Qualquer alteração reinicia a contagem.",
   "en": "It shows on the order after approval, according to the queue and materials. Lacquer and special colors take longer. Any change restarts the count.",
   "es": "Aparece en el pedido después de la aprobación, según la cola y los materiales. Lacas y colores especiales tardan más. Cualquier cambio reinicia el conteo."
  }
 },
 {
  "id": "x-pedido-chat",
  "cat": "pedidos",
  "alvo": "#po-nav-orders",
  "kw": "mensagem legno duvida pedido chat message pedido mensaje",
  "pt": "Como falo com a Legno sobre um pedido?",
  "en": "How do I talk to Legno about an order?",
  "es": "¿Cómo hablo con Legno sobre un pedido?",
  "resp": {
   "pt": "Dentro do pedido há um chat: mensagens e fotos ficam registradas com o pedido. Você recebe aviso no sino quando respondem.",
   "en": "Inside the order there is a chat: messages and photos are logged with the order. The bell notifies you when they reply.",
   "es": "Dentro del pedido hay un chat: mensajes y fotos quedan registrados con el pedido. La campana te avisa cuando responden."
  }
 },
 {
  "id": "x-pedido-reposicao",
  "cat": "pedidos",
  "alvo": "#po-nav-orders",
  "kw": "peca quebrada reposicao porta errada replacement part repuesto",
  "pt": "Como peço uma peça de reposição?",
  "en": "How do I request a replacement part?",
  "es": "¿Cómo pido un repuesto?",
  "resp": {
   "pt": "Abra o pedido original › Reposição, marque a peça na lista (porta, lateral…) e descreva o motivo com foto. Sai com as mesmas cores e medidas.",
   "en": "Open the original order › Replacement, tick the piece in the list (door, side…) and describe the reason with a photo. It ships with the same colors and sizes.",
   "es": "Abre el pedido original › Repuesto, marca la pieza en la lista (puerta, lateral…) y describe el motivo con foto. Sale con los mismos colores y medidas."
  }
 },
 {
  "id": "x-conta-idioma",
  "cat": "conta",
  "alvo": "#po-lang-toggle",
  "kw": "idioma portugues ingles espanhol language idioma",
  "pt": "Como troco o idioma do portal?",
  "en": "How do I change the portal language?",
  "es": "¿Cómo cambio el idioma del portal?",
  "resp": {
   "pt": "Seletor PT / EN / ES no canto superior. Muda a interface e o Tutorial; os PDFs saem no idioma escolhido.",
   "en": "PT / EN / ES selector in the top corner. It changes the interface and the Tutorial; PDFs come out in the chosen language.",
   "es": "Selector PT / EN / ES en la esquina superior. Cambia la interfaz y el Tutorial; los PDFs salen en el idioma elegido."
  }
 },
 {
  "id": "x-conta-senha",
  "cat": "conta",
  "alvo": "#po-nav-account",
  "kw": "senha trocar esqueci password forgot contrasena",
  "pt": "Como troco ou recupero minha senha?",
  "en": "How do I change or recover my password?",
  "es": "¿Cómo cambio o recupero mi contraseña?",
  "resp": {
   "pt": "Logado: Conta › Senha. Esqueceu: na tela de login, Esqueci a senha; o link chega no e-mail cadastrado.",
   "en": "Signed in: Account › Password. Forgot it: on the login screen, Forgot password; the link goes to your registered e-mail.",
   "es": "Conectado: Cuenta › Contraseña. La olvidaste: en el login, Olvidé mi contraseña; el enlace llega al e-mail registrado."
  }
 },
 {
  "id": "x-conta-logo",
  "cat": "conta",
  "alvo": "#po-nav-account",
  "kw": "logo empresa proposta meus dados company logo proposal logo",
  "pt": "Como coloco meu logo na Proposta?",
  "en": "How do I put my logo on the Proposal?",
  "es": "¿Cómo pongo mi logo en la Propuesta?",
  "resp": {
   "pt": "Conta › Minha empresa: logo, nome, telefone e e-mail. Entram no cabeçalho da Proposta e do Plano Técnico.",
   "en": "Account › My company: logo, name, phone and e-mail. They go in the header of the Proposal and the Technical Plan.",
   "es": "Cuenta › Mi empresa: logo, nombre, teléfono y e-mail. Entran en el encabezado de la Propuesta y el Plano Técnico."
  }
 },
 {
  "id": "x-conta-equipe",
  "cat": "conta",
  "alvo": "#po-nav-account",
  "kw": "equipe usuarios adicionar colega team users equipo",
  "pt": "Como adiciono alguém da minha equipe?",
  "en": "How do I add someone from my team?",
  "es": "¿Cómo agrego a alguien de mi equipo?",
  "resp": {
   "pt": "Em My company › People, clique em + Pessoa na sua loja: preencha nome, e-mail, senha e o tipo (salesperson, contractor, designer…). A senha aparece uma vez no fim; passe pra pessoa.",
   "en": "In My company › People, click + Person on your store: fill in name, email, password and the type (salesperson, contractor, designer…). The password shows once at the end; pass it on to the person.",
   "es": "En My company › People, haz clic en + Persona en tu tienda: completa nombre, correo, contraseña y el tipo (salesperson, contractor, designer…). La contraseña aparece una vez al final; pásala a la persona."
  }
 },
 {
  "id": "x-conta-sino",
  "cat": "conta",
  "alvo": "#po-notif-btn",
  "kw": "sino notificacao aviso bell notifications campana",
  "pt": "O que aparece no sino?",
  "en": "What shows under the bell?",
  "es": "¿Qué aparece en la campana?",
  "resp": {
   "pt": "Mudanças de status dos seus pedidos, respostas no chat e avisos da Legno (tabela nova, módulo novo).",
   "en": "Status changes on your orders, chat replies and Legno notices (new price table, new cabinet).",
   "es": "Cambios de estado de tus pedidos, respuestas del chat y avisos de Legno (tabla nueva, módulo nuevo)."
  }
 },
 {
  "id": "x-conta-admin",
  "cat": "conta",
  "alvo": null,
  "kw": "botao nao aparece admin equipe legno permissao button missing permission no aparece",
  "pt": "Por que alguns botões não aparecem pra mim?",
  "en": "Why don't some buttons show for me?",
  "es": "¿Por qué algunos botones no aparecen para mí?",
  "resp": {
   "pt": "Exportar peças, Ensinar a IA e o catálogo de edição são só da equipe Legno. O resto depende do que o administrador da sua empresa liberou.",
   "en": "Export pieces, Teach the AI and catalog editing are Legno-team only. The rest depends on what your company admin enabled.",
   "es": "Exportar piezas, Enseñar a la IA y la edición de catálogo son solo del equipo Legno. El resto depende de lo que habilitó el administrador de tu empresa."
  }
 },
 {
  "id": "x-ia-o-que-faz",
  "cat": "ia",
  "alvo": "#po-proj-ai-btn",
  "kw": "ia menu o que faz servicos ai services servicios ia",
  "pt": "O que a IA faz no portal?",
  "en": "What does the AI do in the portal?",
  "es": "¿Qué hace la IA en el portal?",
  "resp": {
   "pt": "Lê fotos e PDFs e monta o projeto; confere parede por parede contra o desenho; gera renders realistas; sugere módulos pelo texto (Promob match). Tudo no menu IA.",
   "en": "Reads photos and PDFs and builds the project; checks wall by wall against the drawing; creates realistic renders; suggests cabinets from text (Promob match). All under the AI menu.",
   "es": "Lee fotos y PDFs y arma el proyecto; revisa pared por pared contra el dibujo; genera renders realistas; sugiere módulos por texto (Promob match). Todo en el menú IA."
  }
 },
 {
  "id": "x-ia-texto",
  "cat": "ia",
  "alvo": "#po-proj-ai-btn",
  "kw": "descrever texto montar ambiente escrever text to project describir",
  "pt": "Posso descrever o ambiente em texto e a IA monta?",
  "en": "Can I describe the room in text and have the AI build it?",
  "es": "¿Puedo describir el ambiente en texto y la IA lo arma?",
  "resp": {
   "pt": "Sim: IA › Montar por texto. Escreva como se fosse pro marceneiro ('cozinha em L, 3 m × 2,4 m, pia na parede 1…'). Depois ajuste no 3D.",
   "en": "Yes: AI › Build from text. Write as if for the cabinetmaker ('L kitchen, 3 m × 2.4 m, sink on wall 1…'). Then adjust in 3D.",
   "es": "Sí: IA › Armar por texto. Escribe como para el carpintero ('cocina en L, 3 m × 2,4 m, fregadero en pared 1…'). Luego ajusta en 3D."
  }
 },
 {
  "id": "x-ia-conferencia",
  "cat": "ia",
  "alvo": "#po-proj-pdf-btn",
  "kw": "conferencia visual parede por parede visual check conferencia",
  "pt": "O que é a conferência visual?",
  "en": "What is the visual check?",
  "es": "¿Qué es la revisión visual?",
  "resp": {
   "pt": "Depois de montar, a IA compara cada parede do 3D com a elevação do PDF e corrige só o que tem certeza (altura do chão, estender painel, porta a mais/menos). Nunca troca módulos de lugar.",
   "en": "After building, the AI compares each 3D wall with the PDF elevation and fixes only what it is sure about (floor height, extend a panel, door more/less). It never swaps cabinets around.",
   "es": "Después de armar, la IA compara cada pared del 3D con la elevación del PDF y corrige solo lo seguro (altura del piso, extender panel, puerta de más/menos). Nunca cambia módulos de lugar."
  }
 },
 {
  "id": "x-ia-privacidade",
  "cat": "ia",
  "alvo": null,
  "kw": "privacidade dados cliente ia guarda foto privacy privacidad",
  "pt": "A IA guarda as fotos e PDFs do cliente?",
  "en": "Does the AI keep the client's photos and PDFs?",
  "es": "¿La IA guarda las fotos y PDFs del cliente?",
  "resp": {
   "pt": "Ficam só como Referência dentro do seu projeto. O modelo de IA processa e não treina com o seu conteúdo.",
   "en": "They stay only as References inside your project. The AI model processes them and does not train on your content.",
   "es": "Quedan solo como Referencia dentro de tu proyecto. El modelo de IA procesa y no entrena con tu contenido."
  }
 },
 {
  "id": "x-ia-robo",
  "cat": "ia",
  "alvo": null,
  "kw": "robo animacao carregando dancando robot loading robot",
  "pt": "Por que tem um robô dançando enquanto carrega?",
  "en": "Why is there a dancing robot while loading?",
  "es": "¿Por qué hay un robot bailando mientras carga?",
  "resp": {
   "pt": "É o carregador da IA: ele dança, corta chapa, martela, varre e lança foguete enquanto a leitura roda. As etapas e o tempo aparecem embaixo dele.",
   "en": "It is the AI loader: it dances, cuts boards, hammers, sweeps and launches a rocket while the read runs. Stages and time show under it.",
   "es": "Es el cargador de la IA: baila, corta tablero, martilla, barre y lanza un cohete mientras corre la lectura. Las etapas y el tiempo aparecen debajo."
  }
 },
 {
  "id": "x-ia-fora-cozinha",
  "cat": "ia",
  "alvo": "#po-proj-pdf-btn",
  "kw": "closet quarto escritorio ia monta componentes closet bedroom office",
  "pt": "A IA monta closet, quarto e escritório também?",
  "en": "Does the AI build closets, bedrooms and offices too?",
  "es": "¿La IA arma closet, dormitorio y oficina también?",
  "resp": {
   "pt": "Sim. Fora de cozinha ela usa caixas de Componentes e Painéis com as regras da marcenaria: closet com rodapé 3\", suspenso sem rodapé, aéreo acima de 700 mm, cabeceira no chão, escrivaninha com gaveta ≥ 100 mm e tampo.",
   "en": "Yes. Outside kitchens it uses Components boxes and Panels with the shop rules: closet with 3\" toe, wall-hung without toe, upper above 700 mm, headboard on the floor, desk with drawer ≥ 100 mm and a top.",
   "es": "Sí. Fuera de cocina usa cajas de Componentes y Paneles con las reglas del taller: closet con zócalo 3\", suspendido sin zócalo, aéreo sobre 700 mm, cabecera en el piso, escritorio con cajón ≥ 100 mm y tapa."
  }
 },
 {
  "id": "x-erro-tela-branca",
  "cat": "erros",
  "alvo": null,
  "kw": "tela branca nao carrega travou blank screen stuck pantalla blanca",
  "pt": "O portal ficou em branco ou travado. O que faço?",
  "en": "The portal is blank or frozen. What do I do?",
  "es": "El portal quedó en blanco o trabado. ¿Qué hago?",
  "resp": {
   "pt": "Recarregue com Ctrl+Shift+R (limpa a versão antiga). Se persistir, saia e entre de novo. Projetos salvos não se perdem.",
   "en": "Reload with Ctrl+Shift+R (clears the old version). If it persists, sign out and in again. Saved projects are not lost.",
   "es": "Recarga con Ctrl+Shift+R (limpia la versión vieja). Si persiste, sal y entra de nuevo. Los proyectos guardados no se pierden."
  }
 },
 {
  "id": "x-erro-3d-lento",
  "cat": "erros",
  "alvo": null,
  "kw": "3d lento travando lag devagar slow lento",
  "pt": "O 3D está lento. Como melhoro?",
  "en": "The 3D is slow. How do I improve it?",
  "es": "El 3D está lento. ¿Cómo lo mejoro?",
  "resp": {
   "pt": "Desligue Camadas › Sombras e Reflexos, feche outras abas, e no Chrome confirme que a aceleração de hardware está ligada. Ambientes com mais de 60 módulos pesam mais.",
   "en": "Turn off Layers › Shadows and Reflections, close other tabs, and in Chrome make sure hardware acceleration is on. Rooms with over 60 cabinets are heavier.",
   "es": "Apaga Capas › Sombras y Reflejos, cierra otras pestañas y en Chrome confirma que la aceleración de hardware está activa. Ambientes con más de 60 módulos pesan más."
  }
 },
 {
  "id": "x-erro-nao-salvou",
  "cat": "erros",
  "alvo": "#po-proj-toolbar-save-btn",
  "kw": "nao salvou erro ao salvar perdeu save failed no guardo",
  "pt": "Deu erro ao salvar. Perdi o projeto?",
  "en": "Saving failed. Did I lose the project?",
  "es": "Dio error al guardar. ¿Perdí el proyecto?",
  "resp": {
   "pt": "Não feche a aba: as alterações continuam na tela. Confira a internet e clique em Salvar de novo. Se aparecer o aviso de que o projeto foi salvo em outro lugar (outra aba, outro login ou outro aparelho), escolha Cancelar, recarregue a página e abra o projeto pra ver qual versão é a certa antes de salvar por cima.",
   "en": "Do not close the tab: your changes are still on screen. Check the internet and click Save again. If you get a warning that the project was saved somewhere else (another tab, login or device), choose Cancel, reload the page and open the project to see which version is right before saving over it.",
   "es": "No cierres la pestaña: los cambios siguen en la pantalla. Revisa internet y haz clic en Guardar otra vez. Si aparece el aviso de que el proyecto se guardó en otro lugar (otra pestaña, otra sesión u otro dispositivo), elige Cancelar, recarga la página y abre el proyecto para ver qué versión es la correcta antes de guardar encima."
  }
 },
 {
  "id": "x-erro-ia-falhou",
  "cat": "erros",
  "alvo": "#po-proj-pdf-btn",
  "kw": "ia falhou erro leitura tente de novo ai failed error ia fallo",
  "pt": "A leitura da IA falhou. O que faço?",
  "en": "The AI read failed. What do I do?",
  "es": "La lectura de la IA falló. ¿Qué hago?",
  "resp": {
   "pt": "Tente de novo (às vezes é só a fila). Se repetir: reduza o PDF (só as páginas do ambiente), ou exporte de novo do Promob em melhor qualidade. PDFs sem texto (escaneados) demoram mais.",
   "en": "Try again (sometimes it's just the queue). If it repeats: shrink the PDF (only that room's pages), or re-export from Promob at better quality. PDFs without text (scanned) take longer.",
   "es": "Intenta de nuevo (a veces es solo la cola). Si se repite: reduce el PDF (solo las páginas del ambiente), o vuelve a exportar de Promob con mejor calidad. Los PDFs sin texto (escaneados) tardan más."
  }
 },
 {
  "id": "x-erro-modulo-vermelho",
  "cat": "erros",
  "alvo": "#po-proj-canvas-3d-edit-wrap",
  "kw": "modulo vermelho piscando invalido medida fora cabinet red invalid modulo rojo",
  "pt": "Um módulo ficou vermelho/riscado. O que significa?",
  "en": "A cabinet turned red/striped. What does it mean?",
  "es": "Un módulo quedó rojo/rayado. ¿Qué significa?",
  "resp": {
   "pt": "Está fora do limite (largura, altura) ou sem material válido. Selecione: o painel da direita mostra o campo com problema. Ele não entra no pedido até corrigir.",
   "en": "It is outside its limits (width, height) or has no valid material. Select it: the right panel shows the problem field. It won't go in the order until fixed.",
   "es": "Está fuera del límite (ancho, alto) o sin material válido. Selecciónalo: el panel derecho muestra el campo con problema. No entra en el pedido hasta corregir."
  }
 },
 {
  "id": "x-erro-pdf-vazio",
  "cat": "erros",
  "alvo": "#po-proj-plan-btn",
  "kw": "pdf saiu em branco vazio export pdf blank pdf vacio",
  "pt": "O PDF exportado saiu em branco.",
  "en": "The exported PDF is blank.",
  "es": "El PDF exportado salió en blanco.",
  "resp": {
   "pt": "Aguarde o 3D terminar de carregar antes de exportar e desative bloqueador de pop-up. Em Safari, permita downloads do portal.",
   "en": "Wait for the 3D to finish loading before exporting and disable the pop-up blocker. In Safari, allow downloads from the portal.",
   "es": "Espera a que el 3D termine de cargar antes de exportar y desactiva el bloqueador de pop-ups. En Safari, permite descargas del portal."
  }
 },
 {
  "id": "x-erro-feedback",
  "cat": "erros",
  "alvo": null,
  "kw": "reportar bug erro sugestao feedback report bug reportar",
  "pt": "Como reporto um erro ou sugestão?",
  "en": "How do I report a bug or a suggestion?",
  "es": "¿Cómo reporto un error o sugerencia?",
  "resp": {
   "pt": "Pelo chat de qualquer pedido ou pelo e-mail de suporte da Legno, com print e o nome do projeto. Se for na leitura da IA, anexe o PDF.",
   "en": "Through any order's chat or Legno's support e-mail, with a screenshot and the project name. If it's an AI read, attach the PDF.",
   "es": "Por el chat de cualquier pedido o el e-mail de soporte de Legno, con captura y el nombre del proyecto. Si es la lectura de la IA, adjunta el PDF."
  }
 },
 {
  "id": "x-projeto-novo",
  "cat": "projeto",
  "alvo": "#po-proj-reset-btn",
  "kw": "novo projeto comecar do zero limpar new project empezar nuevo",
  "pt": "Como começo um projeto novo do zero?",
  "en": "How do I start a new project from scratch?",
  "es": "¿Cómo empiezo un proyecto nuevo desde cero?",
  "resp": {
   "pt": "Clique em Novo projeto. Se o projeto aberto tiver mudança sem salvar, salve antes, porque ele é trocado por um ambiente vazio.",
   "en": "Click New project. If the open project has unsaved changes, save first, because it is replaced by an empty room.",
   "es": "Haz clic en Nuevo proyecto. Si el proyecto abierto tiene cambios sin guardar, guarda antes, porque se reemplaza por un ambiente vacío."
  }
 },
 {
  "id": "x-projeto-dados-cliente",
  "cat": "projeto",
  "alvo": "#po-proj-client-btn",
  "kw": "dados do cliente nome endereco telefone client info datos del cliente",
  "pt": "Onde coloco o nome e os dados do cliente?",
  "en": "Where do I enter the client's name and details?",
  "es": "¿Dónde pongo el nombre y los datos del cliente?",
  "resp": {
   "pt": "No botão Dados do cliente da barra do projeto. Esses dados saem na Proposta e no Plano técnico.",
   "en": "Use the Client info button on the project toolbar. That data shows up on the Proposal and the Technical plan.",
   "es": "En el botón Datos del cliente de la barra del proyecto. Esos datos salen en la Propuesta y en el Plano técnico."
  }
 },
 {
  "id": "x-projeto-salvos",
  "cat": "projeto",
  "alvo": "#po-proj-fav-list",
  "kw": "abrir projeto salvo meus projetos carregar open saved project abrir guardado",
  "pt": "Como abro um projeto que salvei antes?",
  "en": "How do I open a project I saved earlier?",
  "es": "¿Cómo abro un proyecto que guardé antes?",
  "resp": {
   "pt": "Na Central de Pedidos, clique na seta ▾ no fim da linha do projeto e em Abrir no editor (Load into Project). Se o projeto aberto tiver alteração sem salvar, salve antes.",
   "en": "In the Order Center, click the ▾ at the end of the project row and then Open in editor (Load into Project). If the open project has unsaved changes, save it first.",
   "es": "En la Central de Pedidos, haz clic en la flecha ▾ al final de la fila del proyecto y en Abrir en el editor (Load into Project). Si el proyecto abierto tiene cambios sin guardar, guárdalo antes."
  }
 },
 {
  "id": "x-projeto-fixar-barra",
  "cat": "projeto",
  "alvo": "#po-proj-pin-toolbar-btn",
  "kw": "fixar barra topo toolbar some pin toolbar fijar barra",
  "pt": "A barra de ferramentas some. Como deixo ela fixa?",
  "en": "The toolbar keeps hiding. How do I keep it fixed?",
  "es": "La barra de herramientas desaparece. ¿Cómo la dejo fija?",
  "resp": {
   "pt": "Clique em Fixar barra no topo (ícone de alfinete). A barra fica sempre aberta em cima do 3D.",
   "en": "Click Pin toolbar to top (pin icon). The toolbar stays open above the 3D view.",
   "es": "Haz clic en Fijar barra arriba (ícono de alfiler). La barra queda siempre abierta sobre el 3D."
  }
 },
 {
  "id": "x-projeto-auditor",
  "cat": "projeto",
  "alvo": "#po-proj-audit-btn",
  "kw": "auditor conferir erros projeto checar revisar audit check errores revisar",
  "pt": "Como confiro se o projeto tem algum problema antes de enviar?",
  "en": "How do I check the project for problems before sending it?",
  "es": "¿Cómo reviso si el proyecto tiene algún problema antes de enviarlo?",
  "resp": {
   "pt": "Use o Auditor, no grupo Help da barra. Ele lista erros, avisos e dicas (peça pequena demais, módulo acima do teto, sobreposição, folga pequena entre vizinhos, entre outros). Ver leva até o módulo, e Corrigir resolve sozinho quando dá.",
   "en": "Use the Auditor in the Help group of the toolbar. It lists errors, warnings and tips (part too small, cabinet above the ceiling, overlap, tiny gap between neighbors, and more). View takes you to the cabinet, and Fix solves it automatically when possible.",
   "es": "Usa el Auditor, en el grupo Help de la barra. Lista errores, avisos y consejos (pieza demasiado pequeña, módulo sobre el techo, superposición, holgura pequeña entre vecinos, entre otros). Ver te lleva al módulo y Corregir lo resuelve solo cuando se puede."
  }
 },
 {
  "id": "x-projeto-tutorial",
  "cat": "projeto",
  "alvo": "#po-proj-helper-btn",
  "kw": "tutorial ajuda como fazer help passo a passo ayuda tutorial",
  "pt": "Como uso o Tutorial?",
  "en": "How do I use the Tutorial?",
  "es": "¿Cómo uso el Tutorial?",
  "resp": {
   "pt": "Clique em Tutorial (grupo Help), digite a dúvida ou escolha uma categoria. Algumas respostas mostram na tela, passo a passo. Se não achar, use Perguntar à IA.",
   "en": "Click Tutorial (Help group), type your question or pick a category. Some answers show you on screen, step by step. If nothing matches, use Ask the AI.",
   "es": "Haz clic en Tutorial (grupo Help), escribe la duda o elige una categoría. Algunas respuestas te muestran en pantalla, paso a paso. Si no encuentras, usa Preguntar a la IA."
  }
 },
 {
  "id": "x-projeto-colisao-onoff",
  "cat": "projeto",
  "alvo": "#po-proj-collision-btn",
  "kw": "colisao desligar sobrepor encostar collision toggle colision",
  "pt": "Pra que serve o botão Colisão?",
  "en": "What is the Collision button for?",
  "es": "¿Para qué sirve el botón Colisión?",
  "resp": {
   "pt": "Ligado, o módulo para encostado no vizinho quando você arrasta e não deixa sobrepor. Desligado, você move livre (útil pra ajustes finos), mas confira no Auditor depois.",
   "en": "When on, a dragged cabinet stops against its neighbor and cannot overlap. When off, you move freely (handy for fine tweaks), but check with the Auditor afterwards.",
   "es": "Activado, el módulo se detiene junto al vecino al arrastrarlo y no se superpone. Desactivado, lo mueves libre (útil para ajustes finos), pero revisa con el Auditor después."
  }
 },
 {
  "id": "x-paredes-formato-rapido",
  "cat": "paredes",
  "alvo": "#po-proj-wall-shape-u-btn",
  "kw": "parede reta L U formato rapido wall shape forma pared",
  "pt": "Como monto rápido uma cozinha reta, em L ou em U?",
  "en": "How do I quickly set up a straight, L or U kitchen?",
  "es": "¿Cómo armo rápido una cocina recta, en L o en U?",
  "resp": {
   "pt": "Use os botões de formato de parede (uma parede, duas em L ou três em U). Depois ajuste as medidas no editor de Paredes.",
   "en": "Use the wall shape buttons (one wall, two in an L or three in a U). Then adjust the sizes in the Walls editor.",
   "es": "Usa los botones de forma de pared (una pared, dos en L o tres en U). Después ajusta las medidas en el editor de Paredes."
  }
 },
 {
  "id": "x-paredes-ia-paredes",
  "cat": "paredes",
  "alvo": "#po-proj-ai-walls-btn",
  "kw": "ia paredes planta foto pdf montar paredes ai walls paredes ia",
  "pt": "Dá pra montar só as paredes a partir de uma planta?",
  "en": "Can I build just the walls from a floor plan?",
  "es": "¿Se pueden armar solo las paredes a partir de un plano?",
  "resp": {
   "pt": "Sim, com IA · Paredes. Anexe a foto ou o PDF da planta e informe o pé-direito. A IA monta as paredes com portas e janelas e mostra pra você conferir antes de aplicar. Toda medida do desenho é considerada interna (de parede a parede).",
   "en": "Yes, with AI · Walls. Attach the photo or PDF of the plan and enter the ceiling height. The AI builds the walls with doors and windows and shows them for review before you apply. Every drawing measurement is treated as interior (wall to wall).",
   "es": "Sí, con IA · Paredes. Adjunta la foto o el PDF del plano e indica la altura del techo. La IA arma las paredes con puertas y ventanas y te las muestra para revisar antes de aplicar. Toda medida del dibujo se toma como interior (de pared a pared)."
  }
 },
 {
  "id": "x-paredes-estruturas",
  "cat": "paredes",
  "alvo": "#po-proj-structures-btn",
  "kw": "tomada interruptor cano ventilacao estrutura parede outlet switch pipe enchufe",
  "pt": "Como marco tomada, interruptor ou cano na parede?",
  "en": "How do I mark an outlet, switch or pipe on the wall?",
  "es": "¿Cómo marco un enchufe, interruptor o caño en la pared?",
  "resp": {
   "pt": "Botão Estruturas: escolha o item (tomada, interruptor, cano, ventilação, exaustão…). Ele entra no meio da parede ativa e você arrasta até o lugar. Não entra no orçamento e some quando a camada Decoração está desligada.",
   "en": "Structures button: pick the item (outlet, switch, pipe, vent, exhaust…). It drops in the middle of the active wall and you drag it into place. It is not priced and hides when the Decoration layer is off.",
   "es": "Botón Estructuras: elige el ítem (enchufe, interruptor, caño, ventilación, extracción…). Entra en el medio de la pared activa y lo arrastras a su lugar. No entra en el presupuesto y desaparece con la capa Decoración apagada."
  }
 },
 {
  "id": "x-paredes-rebaixar",
  "cat": "paredes",
  "alvo": "#po-proj-wall-cutaway-btn",
  "kw": "rebaixar paredes ver atras cortar parede lower walls bajar paredes",
  "pt": "O que faz o Rebaixar paredes?",
  "en": "What does Lower walls do?",
  "es": "¿Qué hace Bajar paredes?",
  "resp": {
   "pt": "Rebaixa as paredes que ficam na frente da câmera, pra você ver e clicar no que está atrás delas. Não muda nada no projeto, só na vista.",
   "en": "It lowers the walls between the camera and the room so you can see and click what is behind them. It changes only the view, not the project.",
   "es": "Baja las paredes que quedan delante de la cámara para que veas y hagas clic en lo que está detrás. Solo cambia la vista, no el proyecto."
  }
 },
 {
  "id": "x-paredes-altura-parede-modulo",
  "cat": "paredes",
  "alvo": "#po-proj-wall-editor-btn",
  "kw": "altura parede modulo teto limite parede baixa ceiling height cabinet",
  "pt": "Por que o módulo não sobe mais numa parede?",
  "en": "Why won't the cabinet go any higher on a wall?",
  "es": "¿Por qué el módulo no sube más en una pared?",
  "resp": {
   "pt": "A altura da parede não limita mais o módulo: um módulo mais alto fica no chão e passa por cima, e o Auditor avisa. Se quiser mudar a parede, a altura aceita fração em polegadas (ex.: 94 1/2).",
   "en": "The wall height no longer limits the cabinet: a taller cabinet stays on the floor and goes past the top, and the Auditor warns you. To change the wall, its height accepts inch fractions (e.g. 94 1/2).",
   "es": "La altura de la pared ya no limita el módulo: un módulo más alto queda en el piso y la sobrepasa, y el Auditor avisa. Para cambiar la pared, la altura acepta fracciones de pulgada (ej.: 94 1/2)."
  }
 },
 {
  "id": "x-paredes-abertura-porta",
  "cat": "paredes",
  "alvo": "#po-proj-structures-btn",
  "kw": "abertura porta passagem vao parede door opening abertura puerta",
  "pt": "Como coloco uma porta ou passagem na parede?",
  "en": "How do I add a door or passage on a wall?",
  "es": "¿Cómo pongo una puerta o paso en la pared?",
  "resp": {
   "pt": "Pelo editor de Paredes ou por Estruturas › Abertura · porta. Se a parede ainda não aceitar abertura, abra o editor de Paredes uma vez e tente de novo.",
   "en": "Through the Walls editor or Structures › Opening · door. If the wall does not accept openings yet, open the Walls editor once and try again.",
   "es": "Desde el editor de Paredes o en Estructuras › Abertura · puerta. Si la pared aún no acepta aberturas, abre el editor de Paredes una vez e intenta de nuevo."
  }
 },
 {
  "id": "x-paredes-piso-sentido",
  "cat": "paredes",
  "alvo": "#po-proj-floor-btn",
  "kw": "piso sentido direcao reguas laminado floor direction piso sentido",
  "pt": "Como mudo o sentido das réguas do piso?",
  "en": "How do I change the direction of the floor planks?",
  "es": "¿Cómo cambio el sentido de las tablas del piso?",
  "resp": {
   "pt": "No botão Piso, escolha o piso e alterne o sentido: ao longo da parede ou da parede pra frente. O piso aparece no tamanho real das réguas.",
   "en": "In the Floor button, choose the floor and switch the direction: along the wall or from the wall outwards. Planks show at real size.",
   "es": "En el botón Piso, elige el piso y alterna el sentido: a lo largo de la pared o de la pared hacia adelante. Se ve con el tamaño real de las tablas."
  }
 },
 {
  "id": "x-modulos-novo-construtor",
  "cat": "modulos",
  "alvo": "#po-proj-new-module-btn",
  "kw": "novo modulo criar modulo do zero base medidas new cabinet crear modulo",
  "pt": "Como crio um módulo do zero?",
  "en": "How do I create a cabinet from scratch?",
  "es": "¿Cómo creo un módulo desde cero?",
  "resp": {
   "pt": "Botão Novo módulo: escolha a base (com ou sem fundo), defina largura, altura e profundidade e clique OK pra ir ao Construtor montar o interior. Medida fora do mínimo/máximo é ajustada sozinha.",
   "en": "New cabinet button: pick the base (with or without back), set width, height and depth and click OK to go to the Builder for the interior. Sizes outside min/max are adjusted automatically.",
   "es": "Botón Nuevo módulo: elige la base (con o sin fondo), define ancho, alto y profundidad y haz clic en OK para ir al Constructor a armar el interior. Medidas fuera del mínimo/máximo se ajustan solas."
  }
 },
 {
  "id": "x-modulos-tamponamento",
  "cat": "modulos",
  "alvo": "#po-proj-slot-tamp-btn",
  "kw": "tamponamento painel lateral acabamento end panel tampo cobrir lateral panel lateral",
  "pt": "Como coloco painel de acabamento na lateral ou em cima do módulo?",
  "en": "How do I add a finished end panel on the side or top of a cabinet?",
  "es": "¿Cómo pongo un panel de terminación al costado o arriba del módulo?",
  "resp": {
   "pt": "Selecione o módulo (ou grupo) e clique em Tamponamento. Na vista frontal, clique do lado, em cima ou embaixo pra inserir o painel; clique num painel pra tirar. A lateral tem a altura do móvel e profundidade + 25 mm.",
   "en": "Select the cabinet (or group) and click End panels. In the front view, click a side, the top or the bottom to add a panel; click a panel to remove it. The side panel is the cabinet height and depth + 25 mm.",
   "es": "Selecciona el módulo (o grupo) y haz clic en Tamponamiento. En la vista frontal, haz clic al costado, arriba o abajo para insertar el panel; haz clic en un panel para quitarlo. El lateral tiene la altura del mueble y profundidad + 25 mm."
  }
 },
 {
  "id": "x-modulos-tamp-desnivel",
  "cat": "modulos",
  "alvo": "#po-proj-slot-tamp-btn",
  "kw": "desnivel chao painel lateral 1 polegada sobra floor uneven desnivel piso",
  "pt": "O que é a pergunta de desnível do chão no Tamponamento?",
  "en": "What is the uneven-floor question in End panels?",
  "es": "¿Qué es la pregunta de desnivel del piso en Tamponamiento?",
  "resp": {
   "pt": "Quando o painel lateral encosta no chão, ao clicar em Pronto o sistema pergunta se quer 1\" a mais. Com Sim, o painel cresce 1\" pra baixo (o topo continua alinhado) pra ser recortado na obra se o chão for torto.",
   "en": "When the side panel reaches the floor, clicking Done asks whether you want 1\" extra. With Yes, the panel grows 1\" downward (top stays aligned) so it can be scribed on site if the floor is uneven.",
   "es": "Cuando el panel lateral toca el piso, al hacer clic en Listo el sistema pregunta si quieres 1\" más. Con Sí, el panel crece 1\" hacia abajo (la parte de arriba sigue alineada) para recortarlo en obra si el piso está desnivelado."
  }
 },
 {
  "id": "x-modulos-ocultar",
  "cat": "modulos",
  "alvo": "#po-proj-tb-ocultar-btn",
  "kw": "ocultar esconder modulo temporario hide show mostrar ocultar",
  "pt": "Como escondo um módulo temporariamente?",
  "en": "How do I hide a cabinet temporarily?",
  "es": "¿Cómo oculto un módulo temporalmente?",
  "resp": {
   "pt": "Selecione e clique em Ocultar. Ele some só da tela e continua no projeto e no preço. Mostrar tudo traz de volta tudo que estava oculto.",
   "en": "Select it and click Hide. It disappears from the screen only and stays in the project and price. Show all brings back everything hidden.",
   "es": "Selecciónalo y haz clic en Ocultar. Desaparece solo de la pantalla y sigue en el proyecto y en el precio. Mostrar todo trae de vuelta todo lo oculto."
  }
 },
 {
  "id": "x-modulos-rodape-juntar",
  "cat": "modulos",
  "alvo": "#po-proj-baseboard-join-btn",
  "kw": "juntar rodape emenda rodape uma peca baseboard join zocalo unir",
  "pt": "O que é o Juntar rodapé?",
  "en": "What is Join baseboards?",
  "es": "¿Qué es Unir zócalo?",
  "resp": {
   "pt": "Ligado, quando dois módulos ficam encostados (folga zero) o rodapé dos dois vira uma peça só, até o comprimento máximo da chapa. Desligado, cada módulo tem o seu rodapé.",
   "en": "When on, two cabinets touching with zero gap share one baseboard piece, up to the maximum length of the board. When off, each cabinet keeps its own baseboard.",
   "es": "Activado, cuando dos módulos se tocan (holgura cero) el zócalo de ambos se vuelve una sola pieza, hasta el largo máximo de la placa. Desactivado, cada módulo tiene su zócalo."
  }
 },
 {
  "id": "x-modulos-medida-32",
  "cat": "modulos",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "medida fracao 1/32 polegada precisao fraction size medida fraccion",
  "pt": "Com que precisão posso ajustar as medidas?",
  "en": "How precisely can I set the sizes?",
  "es": "¿Con qué precisión puedo ajustar las medidas?",
  "resp": {
   "pt": "Cada módulo é feito sob demanda e aceita qualquer medida a cada 1/32\" na largura, altura e profundidade, dentro do mínimo e máximo do módulo.",
   "en": "Every cabinet is made to order and accepts any size in 1/32\" steps for width, height and depth, within the cabinet's min and max.",
   "es": "Cada módulo se fabrica a pedido y acepta cualquier medida cada 1/32\" en ancho, alto y profundidad, dentro del mínimo y máximo del módulo."
  }
 },
 {
  "id": "x-modulos-sapata-ou-lateral",
  "cat": "modulos",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "sapata niveladora pe lateral ate o chao base leveling legs patas niveladoras",
  "pt": "O módulo de base vem com pé ou com lateral até o chão?",
  "en": "Do base cabinets come with legs or sides down to the floor?",
  "es": "¿El módulo bajo viene con patas o con laterales hasta el piso?",
  "resp": {
   "pt": "Você escolhe: sapatas niveladoras com rodapé, ou lateral até o chão. Depende do modelo do módulo.",
   "en": "Your choice: leveling legs with a toe kick, or sides down to the floor. It depends on the cabinet model.",
   "es": "Tú eliges: patas niveladoras con zócalo, o laterales hasta el piso. Depende del modelo del módulo."
  }
 },
 {
  "id": "x-modulos-distancia-vizinho",
  "cat": "modulos",
  "alvo": "#po-proj-dims-btn",
  "kw": "distancia entre modulos folga vao vizinho gap distance distancia",
  "pt": "Como vejo a distância entre um módulo e o vizinho?",
  "en": "How do I see the distance between a cabinet and its neighbor?",
  "es": "¿Cómo veo la distancia entre un módulo y el vecino?",
  "resp": {
   "pt": "Ligue o botão de Cotas: ele mostra a distância entre os módulos vizinhos e até a parede (ou no chão, entre ilhas).",
   "en": "Turn on the Dimensions button: it shows the distance between neighboring cabinets and to the wall (or on the floor, between islands).",
   "es": "Activa el botón de Cotas: muestra la distancia entre módulos vecinos y hasta la pared (o en el piso, entre islas)."
  }
 },
 {
  "id": "x-construtor-abrir-modulo",
  "cat": "construtor",
  "alvo": "#po-proj-slot-customize-btn",
  "kw": "abrir construtor interno montar interior customize builder abrir constructor",
  "pt": "Como abro um módulo que já está no projeto no Construtor?",
  "en": "How do I open a cabinet already in the project in the Builder?",
  "es": "¿Cómo abro en el Constructor un módulo que ya está en el proyecto?",
  "resp": {
   "pt": "Selecione o módulo e clique no botão de personalizar (abrir no criador de armário). Monte os internos e salve; o módulo é atualizado no lugar.",
   "en": "Select the cabinet and click the customize button (open in the cabinet builder). Set up the interior and save; the cabinet updates in place.",
   "es": "Selecciona el módulo y haz clic en el botón de personalizar (abrir en el creador de armario). Arma los interiores y guarda; el módulo se actualiza en su lugar."
  }
 },
 {
  "id": "x-construtor-travessa-pe",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "travessa deitada em pe stretcher frente gaveta stretcher travesaño",
  "pt": "Travessa da frente deitada ou em pé: qual a diferença?",
  "en": "Front stretcher flat or upright: what's the difference?",
  "es": "Travesaño frontal acostado o de pie: ¿cuál es la diferencia?",
  "resp": {
   "pt": "É a peça de cima na frente do módulo de base. Deitada é o padrão. Em pé fica mais escondida atrás das portas, mas não pode ser usada quando o vão de cima é gaveta: o botão fica desabilitado nesse caso.",
   "en": "It is the top front piece of a base cabinet. Flat is the default. Upright hides better behind the doors, but it can't be used when the top opening is a drawer: the button is disabled then.",
   "es": "Es la pieza superior al frente del módulo bajo. Acostado es lo estándar. De pie queda más escondido detrás de las puertas, pero no se puede usar si el hueco de arriba es cajón: el botón queda deshabilitado."
  }
 },
 {
  "id": "x-construtor-porta-alta",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "porta alta inteira full height door porta do chao ao topo puerta alta",
  "pt": "Dá pra fazer uma porta alta inteira?",
  "en": "Can I make a full-height door?",
  "es": "¿Se puede hacer una puerta alta entera?",
  "resp": {
   "pt": "Sim. No Construtor, deixe uma porta cobrindo todos os vãos de cima a baixo (selecione os vãos e aplique a porta). Ela vira uma peça só, a full height door.",
   "en": "Yes. In the Builder, make one door cover all openings top to bottom (select the openings and apply the door). It becomes a single piece, the full height door.",
   "es": "Sí. En el Constructor, haz que una puerta cubra todos los huecos de arriba a abajo (selecciona los huecos y aplica la puerta). Queda como una sola pieza, la full height door."
  }
 },
 {
  "id": "x-construtor-vidro-aluminio",
  "cat": "construtor",
  "alvo": "#po-proj-door-model-btn",
  "kw": "porta aluminio vidro perfil alumínio glass door aluminio vidrio",
  "pt": "Tem porta de alumínio com vidro?",
  "en": "Is there an aluminum and glass door?",
  "es": "¿Hay puerta de aluminio con vidrio?",
  "resp": {
   "pt": "Sim. Perfil de 60 mm de largura, com 3 tipos de vidro e 2 cores de perfil. Escolha no modelo de porta.",
   "en": "Yes. 60 mm wide profile, with 3 glass types and 2 profile colors. Pick it in the door model.",
   "es": "Sí. Perfil de 60 mm de ancho, con 3 tipos de vidrio y 2 colores de perfil. Elígela en el modelo de puerta."
  }
 },
 {
  "id": "x-construtor-prateleira-vidro",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "prateleira de vidro glass shelf estante vidrio",
  "pt": "Tem prateleira de vidro?",
  "en": "Are glass shelves available?",
  "es": "¿Hay estantes de vidrio?",
  "resp": {
   "pt": "Prateleira de vidro ainda está entrando no catálogo. Se não aparecer na lista de prateleiras do Construtor, fale com a Legno pelo chat do pedido.",
   "en": "Glass shelves are still being added to the catalog. If you don't see them in the Builder's shelf list, contact Legno through the order chat.",
   "es": "Los estantes de vidrio aún se están agregando al catálogo. Si no aparecen en la lista de estantes del Constructor, contacta a Legno por el chat del pedido."
  }
 },
 {
  "id": "x-construtor-sem-fundo",
  "cat": "construtor",
  "alvo": "#po-proj-new-module-btn",
  "kw": "modulo sem fundo com fundo back nicho componente sin fondo",
  "pt": "Posso fazer módulo sem fundo?",
  "en": "Can I make a cabinet without a back?",
  "es": "¿Puedo hacer un módulo sin fondo?",
  "resp": {
   "pt": "Sim, nos módulos de Componentes: em Novo módulo há bases com fundo e sem fundo. O fundo padrão, quando tem, é estrutural de ¾\".",
   "en": "Yes, with Components cabinets: New cabinet offers bases with and without a back. When there is a back, it is a structural ¾\" panel.",
   "es": "Sí, en los módulos de Componentes: en Nuevo módulo hay bases con fondo y sin fondo. Cuando lleva fondo, es estructural de ¾\"."
  }
 },
 {
  "id": "x-construtor-frentes-folga",
  "cat": "construtor",
  "alvo": "#po-proj-slot-edit-btn",
  "kw": "folga entre frentes portas gavetas 4 mm gap fronts holgura frentes",
  "pt": "Qual a folga entre as frentes de porta e gaveta?",
  "en": "What is the gap between door and drawer fronts?",
  "es": "¿Cuál es la holgura entre frentes de puerta y cajón?",
  "resp": {
   "pt": "As frentes empilhadas ficam com 4 mm de folga entre si. Se duas frentes ficarem mais juntas que isso, o sistema encolhe as duas por igual até dar 4 mm.",
   "en": "Stacked fronts keep a 4 mm gap. If two fronts end up closer than that, the system shrinks both equally until there is 4 mm.",
   "es": "Los frentes apilados quedan con 4 mm de holgura. Si dos frentes quedan más juntos, el sistema achica ambos por igual hasta tener 4 mm."
  }
 },
 {
  "id": "x-importar-promob-arquivo",
  "cat": "importar",
  "alvo": "#po-proj-importpromob-open-btn",
  "kw": "promob arquivo .promob importar paredes posicao import promob file",
  "pt": "Como importo um arquivo .promob?",
  "en": "How do I import a .promob file?",
  "es": "¿Cómo importo un archivo .promob?",
  "resp": {
   "pt": "Em Importar › Importar do Promob, anexe o arquivo .promob. Paredes e posição dos módulos vêm do Promob; você escolhe qual módulo Legno corresponde a cada tipo, e a escolha fica lembrada pra próxima vez.",
   "en": "In Import › Import from Promob, attach the .promob file. Walls and cabinet positions come from Promob; you choose which Legno cabinet matches each type, and the choice is remembered next time.",
   "es": "En Importar › Importar de Promob, adjunta el archivo .promob. Paredes y posición de los módulos vienen de Promob; eliges qué módulo Legno corresponde a cada tipo, y la elección se recuerda para la próxima vez."
  }
 },
 {
  "id": "x-importar-2020",
  "cat": "importar",
  "alvo": "#po-proj-import2020-open-btn",
  "kw": "2020 design item list importar lista w3024 import 2020",
  "pt": "Como importo uma lista do 2020 Design?",
  "en": "How do I import a 2020 Design list?",
  "es": "¿Cómo importo una lista de 2020 Design?",
  "resp": {
   "pt": "Em Importar › Importar do 2020, anexe o PDF do relatório (Item List) ou cole o texto. Clique em Processar lista, confira e Criar módulos no projeto.",
   "en": "In Import › Import from 2020, attach the report PDF (Item List) or paste the text. Click Process list, review it and Create cabinets in the project.",
   "es": "En Importar › Importar de 2020, adjunta el PDF del informe (Item List) o pega el texto. Haz clic en Procesar lista, revisa y Crear módulos en el proyecto."
  }
 },
 {
  "id": "x-importar-ia-editar",
  "cat": "importar",
  "alvo": "#po-proj-ai-edit-btn",
  "kw": "ia editar projeto texto mudar pedir ai edit editar con ia",
  "pt": "Posso pedir em texto pra IA mudar o projeto aberto?",
  "en": "Can I ask the AI in text to change the open project?",
  "es": "¿Puedo pedir en texto a la IA que cambie el proyecto abierto?",
  "resp": {
   "pt": "Sim, com IA · Editar projeto. Escreva, por exemplo, \"reduzir a altura dos aéreos pra 600 mm\". A IA executa, mostra o que fez e um clique em Desfazer volta tudo.",
   "en": "Yes, with AI · Edit project. Write, for example, \"lower the wall cabinets to 600 mm\". The AI applies it, shows what it did, and one click on Undo reverts everything.",
   "es": "Sí, con IA · Editar proyecto. Escribe, por ejemplo, \"bajar la altura de los aéreos a 600 mm\". La IA lo aplica, muestra lo que hizo y un clic en Deshacer revierte todo."
  }
 },
 {
  "id": "x-importar-pdf-ambiente-separado",
  "cat": "importar",
  "alvo": "#po-proj-pdf-btn",
  "kw": "pdf varios ambientes escolher ambiente criar um por um rooms pdf",
  "pt": "Depois de ler o PDF, posso criar só um dos ambientes?",
  "en": "After reading the PDF, can I create just one of the rooms?",
  "es": "Después de leer el PDF, ¿puedo crear solo uno de los ambientes?",
  "resp": {
   "pt": "Sim. Cada ambiente encontrado aparece num cartão próprio; crie o que quiser. O botão ↔ do cartão recria o ambiente espelhado, se tiver saído invertido.",
   "en": "Yes. Each room found gets its own card; create the ones you want. The card's ↔ button recreates the room mirrored, in case it came out flipped.",
   "es": "Sí. Cada ambiente encontrado aparece en su propia tarjeta; crea el que quieras. El botón ↔ de la tarjeta recrea el ambiente espejado, si salió invertido."
  }
 },
 {
  "id": "x-importar-pdf-texto",
  "cat": "importar",
  "alvo": "#po-proj-pdf-btn",
  "kw": "pdf escaneado imagem texto cotas leitura melhor scanned pdf",
  "pt": "Qual PDF a IA lê melhor?",
  "en": "Which PDFs does the AI read best?",
  "es": "¿Qué PDF lee mejor la IA?",
  "resp": {
   "pt": "PDF gerado direto do programa de projeto (não escaneado), com planta e elevações cotadas. A IA copia as cotas do texto do PDF; num PDF escaneado ela só tem a imagem e erra mais.",
   "en": "A PDF exported straight from the design software (not scanned), with a dimensioned plan and elevations. The AI copies dimensions from the PDF text; with a scanned PDF it only has the image and makes more mistakes.",
   "es": "Un PDF exportado directo del programa de diseño (no escaneado), con planta y elevaciones acotadas. La IA copia las cotas del texto del PDF; con un PDF escaneado solo tiene la imagen y se equivoca más."
  }
 },
 {
  "id": "x-importar-conferencia-aviso",
  "cat": "importar",
  "alvo": "#po-proj-pdf-btn",
  "kw": "conferencia aviso revisao leitura ia warning check aviso conferencia",
  "pt": "O que significam os avisos de Conferência depois da leitura?",
  "en": "What do the Check warnings after the read mean?",
  "es": "¿Qué significan los avisos de Verificación después de la lectura?",
  "resp": {
   "pt": "São problemas que a conferência automática achou e não conseguiu corrigir sozinha: peça passando do teto, em cima de porta ou janela, sobreposição, medida que não bate com a cota. Confira esses pontos antes de seguir.",
   "en": "They are problems the automatic check found and couldn't fix on its own: a part above the ceiling, over a door or window, an overlap, a size that doesn't match a dimension. Review those points before moving on.",
   "es": "Son problemas que la verificación automática encontró y no pudo corregir sola: pieza que pasa del techo, sobre puerta o ventana, superposición, medida que no coincide con la cota. Revisa esos puntos antes de seguir."
  }
 },
 {
  "id": "x-led-posicao",
  "cat": "led",
  "alvo": "#po-proj-slot-led-btn",
  "kw": "led posicao prateleira lateral base superior onde fica led position",
  "pt": "Em que posições posso colocar o LED?",
  "en": "Where can the LED go?",
  "es": "¿En qué posiciones puedo poner el LED?",
  "resp": {
   "pt": "Você escolhe a posição: nas prateleiras, na base superior (embaixo do teto do módulo) ou nas laterais.",
   "en": "You choose the position: on the shelves, under the top of the cabinet, or on the sides.",
   "es": "Eliges la posición: en los estantes, en la base superior (debajo del techo del módulo) o en los laterales."
  }
 },
 {
  "id": "x-led-3d",
  "cat": "led",
  "alvo": "#po-proj-render-btn",
  "kw": "led aparece no render 3d luz acesa render led",
  "pt": "O LED aparece aceso no 3D e no render?",
  "en": "Does the LED show lit in 3D and in the render?",
  "es": "¿El LED aparece encendido en el 3D y en el render?",
  "resp": {
   "pt": "Sim, o LED é desenhado no 3D. Pra ver o efeito de luz de verdade, gere o render (Foto realista ou Render com IA).",
   "en": "Yes, the LED is drawn in 3D. To see the real lighting effect, generate a render (Photorealistic or AI render).",
   "es": "Sí, el LED se dibuja en el 3D. Para ver el efecto de luz real, genera el render (Foto realista o Render con IA)."
  }
 },
 {
  "id": "x-led-fonte",
  "cat": "led",
  "alvo": "#po-proj-slot-led-btn",
  "kw": "fonte driver transformador led alimentacao power supply fuente",
  "pt": "A fonte do LED vem junto?",
  "en": "Is the LED power supply included?",
  "es": "¿La fuente del LED viene incluida?",
  "resp": {
   "pt": "Confira no orçamento do módulo ($): o que entra no kit de LED aparece listado ali. Se tiver dúvida sobre a instalação elétrica, fale com a Legno pelo chat do pedido.",
   "en": "Check the cabinet's budget ($): what is included in the LED kit is listed there. For questions about the electrical installation, contact Legno through the order chat.",
   "es": "Revisa el presupuesto del módulo ($): lo que incluye el kit de LED aparece listado ahí. Si tienes dudas sobre la instalación eléctrica, habla con Legno por el chat del pedido."
  }
 },
 {
  "id": "x-pecas-ferragens-3d",
  "cat": "pecas",
  "alvo": "#po-proj-hardware3d-btn",
  "kw": "ferragens 3d minifix cavilha dobradica corredica pinos hardware herrajes",
  "pt": "Como vejo as ferragens no 3D?",
  "en": "How do I see the hardware in 3D?",
  "es": "¿Cómo veo los herrajes en el 3D?",
  "resp": {
   "pt": "Ligue Mostrar ferragens no 3D: aparecem minifix, cavilhas, dobradiças, corrediças e pinos de prateleira nas posições reais.",
   "en": "Turn on Show hardware in 3D: minifix, dowels, hinges, slides and shelf pins appear in their real positions.",
   "es": "Activa Mostrar herrajes en 3D: aparecen minifix, tarugos, bisagras, correderas y soportes de estante en sus posiciones reales."
  }
 },
 {
  "id": "x-pecas-material-caixa",
  "cat": "pecas",
  "alvo": "#po-proj-slot-color-btn",
  "kw": "material caixa egger plywood mdp melamina caja material",
  "pt": "De que material é a caixa?",
  "en": "What is the cabinet box made of?",
  "es": "¿De qué material es la caja?",
  "resp": {
   "pt": "Melamina EGGER (feita nos EUA), em 17 cores, ou plywood ¾\". As chapas têm 18 mm (¾\").",
   "en": "EGGER melamine (made in the USA), in 17 colors, or ¾\" plywood. Boards are 18 mm (¾\").",
   "es": "Melamina EGGER (hecha en EE. UU.), en 17 colores, o plywood ¾\". Las placas tienen 18 mm (¾\")."
  }
 },
 {
  "id": "x-pecas-ferragem-marca",
  "cat": "pecas",
  "alvo": "#po-proj-slot-pieces-btn",
  "kw": "dobradica corredica hafele soft close marca hinges slides bisagra",
  "pt": "Quais dobradiças e corrediças são usadas?",
  "en": "Which hinges and slides are used?",
  "es": "¿Qué bisagras y correderas se usan?",
  "resp": {
   "pt": "De série: dobradiças e corrediças undermount Häfele com soft close (fechamento suave).",
   "en": "Standard: Häfele soft-close hinges and undermount slides.",
   "es": "De serie: bisagras y correderas undermount Häfele con cierre suave (soft close)."
  }
 },
 {
  "id": "x-pecas-fita-1mm",
  "cat": "pecas",
  "alvo": "#po-proj-slot-pieces-btn",
  "kw": "fita de borda 1mm espessura edge banding canto",
  "pt": "Qual a espessura da fita de borda?",
  "en": "How thick is the edge banding?",
  "es": "¿Qué espesor tiene el canto?",
  "resp": {
   "pt": "1 mm, em todas as bordas, até nas que não aparecem: dá acabamento e sela a chapa contra umidade.",
   "en": "1 mm, on every edge, even the hidden ones: it finishes the part and seals the board against moisture.",
   "es": "1 mm, en todos los bordes, incluso los que no se ven: da terminación y sella la placa contra la humedad."
  }
 },
 {
  "id": "x-pecas-peca-grande",
  "cat": "pecas",
  "alvo": "#po-proj-audit-btn",
  "kw": "peca maior que a chapa 1220 2440 tamanho maximo oversize part pieza grande",
  "pt": "Qual o tamanho máximo de uma peça?",
  "en": "What is the maximum size of a part?",
  "es": "¿Cuál es el tamaño máximo de una pieza?",
  "resp": {
   "pt": "Depende do material: EGGER vai até 2750 × 1830 mm; plywood até 2400 × 1220 mm. Módulo acima de 2400 só aceita EGGER (o plywood some da lista de cores), e com plywood escolhido nenhuma medida passa de 2400. O Auditor avisa quando alguma peça passa do limite.",
   "en": "It depends on the material: EGGER goes up to 2750 × 1830 mm; plywood up to 2400 × 1220 mm. Cabinets over 2400 only take EGGER (plywood disappears from the color list), and with plywood selected no size can go over 2400. The Auditor warns when a part is over the limit.",
   "es": "Depende del material: EGGER llega a 2750 × 1830 mm; plywood a 2400 × 1220 mm. Un módulo de más de 2400 solo acepta EGGER (el plywood desaparece de la lista de colores), y con plywood elegido ninguna medida pasa de 2400. El Auditor avisa cuando una pieza supera el límite."
  }
 },
 {
  "id": "x-cores-analise-cores",
  "cat": "cores",
  "alvo": "#po-proj-costplan-btn",
  "kw": "comparar preco cores caixa porta matriz mais barato analise custo color price",
  "pt": "Como comparo o preço do projeto em cores diferentes?",
  "en": "How do I compare the project price in different colors?",
  "es": "¿Cómo comparo el precio del proyecto en colores distintos?",
  "resp": {
   "pt": "Abra Análise de custo: a matriz mostra o total do projeto pra cada combinação de cor da caixa × cor da porta, do mais barato ao mais caro. A célula amarela é a combinação atual.",
   "en": "Open Cost analysis: the matrix shows the project total for each box color × door color combination, from cheapest to most expensive. The yellow cell is the current one.",
   "es": "Abre Análisis de costo: la matriz muestra el total del proyecto para cada combinación de color de caja × color de puerta, del más barato al más caro. La celda amarilla es la actual."
  }
 },
 {
  "id": "x-cores-quantas",
  "cat": "cores",
  "alvo": "#po-proj-colors-btn",
  "kw": "quantas cores caixa egger 17 opcoes how many colors cuantos colores",
  "pt": "Quantas cores de caixa existem?",
  "en": "How many box colors are there?",
  "es": "¿Cuántos colores de caja hay?",
  "resp": {
   "pt": "17 cores EGGER, mais a opção de plywood. As portas têm as cores de cada modelo.",
   "en": "17 EGGER colors, plus a plywood option. Doors come in the colors of each model.",
   "es": "17 colores EGGER, más la opción de plywood. Las puertas tienen los colores de cada modelo."
  }
 },
 {
  "id": "x-cores-interno-cor",
  "cat": "cores",
  "alvo": "#po-proj-slot-color-btn",
  "kw": "cor interna prateleira dentro caixa interior color color interior",
  "pt": "As prateleiras e partes internas seguem qual cor?",
  "en": "Which color do shelves and interior parts follow?",
  "es": "¿Qué color siguen los estantes y partes interiores?",
  "resp": {
   "pt": "A cor da caixa. Frentes (portas e gavetas) têm a cor própria do modelo de porta.",
   "en": "The box color. Fronts (doors and drawers) use the door model's own color.",
   "es": "El color de la caja. Los frentes (puertas y cajones) tienen el color propio del modelo de puerta."
  }
 },
 {
  "id": "x-vista-regua",
  "cat": "vista",
  "alvo": "#po-proj-ruler-btn",
  "kw": "regua medir distancia dois pontos ruler measure regla medir",
  "pt": "Como meço a distância entre dois pontos no 3D?",
  "en": "How do I measure the distance between two points in 3D?",
  "es": "¿Cómo mido la distancia entre dos puntos en el 3D?",
  "resp": {
   "pt": "Clique em Régua e depois em 2 pontos: aparece a distância. Limpar cotas apaga as medições.",
   "en": "Click Ruler, then click 2 points: the distance appears. Clear measurements removes them.",
   "es": "Haz clic en Regla y luego en 2 puntos: aparece la distancia. Limpiar cotas borra las mediciones."
  }
 },
 {
  "id": "x-vista-perspectiva-paralelo",
  "cat": "vista",
  "alvo": "#po-proj-camproj-orto-btn",
  "kw": "perspectiva paralelo ortogonal sem perspectiva projection paralela",
  "pt": "Qual a diferença entre Perspectiva e Paralelo?",
  "en": "What is the difference between Perspective and Parallel?",
  "es": "¿Cuál es la diferencia entre Perspectiva y Paralelo?",
  "resp": {
   "pt": "Perspectiva é como o olho vê (o que está longe fica menor). Paralelo tira a perspectiva: as medidas ficam proporcionais, bom pra conferir alinhamentos e tirar prints técnicos.",
   "en": "Perspective is how the eye sees (far things look smaller). Parallel removes perspective: sizes stay proportional, good for checking alignment and taking technical screenshots.",
   "es": "Perspectiva es como ve el ojo (lo lejano se ve más chico). Paralelo quita la perspectiva: las medidas quedan proporcionales, bueno para revisar alineaciones y sacar capturas técnicas."
  }
 },
 {
  "id": "x-vista-ajustar-tela",
  "cat": "vista",
  "alvo": "#po-proj-fit-btn",
  "kw": "ajustar tela enquadrar ver tudo perdi o ambiente fit zoom encuadrar",
  "pt": "Perdi o ambiente na tela. Como enquadro tudo de novo?",
  "en": "I lost the room on screen. How do I frame everything again?",
  "es": "Perdí el ambiente en la pantalla. ¿Cómo encuadro todo de nuevo?",
  "resp": {
   "pt": "Clique em Ajustar (enquadrar o ambiente inteiro à tela).",
   "en": "Click Fit (fits the whole room on screen).",
   "es": "Haz clic en Ajustar (encuadra el ambiente entero en la pantalla)."
  }
 },
 {
  "id": "x-vista-abrir-portas",
  "cat": "vista",
  "alvo": "#po-proj-tb-doors-btn",
  "kw": "abrir portas gavetas ver aberto open doors drawers abrir puertas",
  "pt": "Como vejo as portas e gavetas abertas?",
  "en": "How do I see doors and drawers open?",
  "es": "¿Cómo veo las puertas y cajones abiertos?",
  "resp": {
   "pt": "Use os botões de abrir portas e abrir gavetas na barra. Clique de novo pra fechar.",
   "en": "Use the open doors and open drawers buttons on the toolbar. Click again to close.",
   "es": "Usa los botones de abrir puertas y abrir cajones de la barra. Haz clic de nuevo para cerrar."
  }
 },
 {
  "id": "x-vista-apresentacao",
  "cat": "vista",
  "alvo": "#po-proj-present-btn",
  "kw": "modo apresentacao cliente sombra bonito presentation mode presentacion",
  "pt": "O que é o modo apresentação?",
  "en": "What is presentation mode?",
  "es": "¿Qué es el modo presentación?",
  "resp": {
   "pt": "Na Visualização 3D, menu Render, o modo apresentação liga sombra suave e luz ambiente e esconde os contornos de desenho. Fica mais bonito pra mostrar ao cliente sem gerar render.",
   "en": "In the 3D View, Render menu, presentation mode turns on soft shadows and ambient light and hides drawing outlines. It looks nicer to show the client without rendering.",
   "es": "En la Visualización 3D, menú Render, el modo presentación activa sombra suave y luz ambiente y oculta los contornos de dibujo. Se ve mejor para mostrar al cliente sin generar render."
  }
 },
 {
  "id": "x-vista-ar",
  "cat": "vista",
  "alvo": "#po-proj-test-ar-btn",
  "kw": "realidade aumentada ar celular android ver no ambiente augmented reality",
  "pt": "Dá pra ver o projeto em realidade aumentada?",
  "en": "Can I view the project in augmented reality?",
  "es": "¿Se puede ver el proyecto en realidad aumentada?",
  "resp": {
   "pt": "Sim, no Android: Testar em AR coloca os móveis no ambiente real pela câmera do celular.",
   "en": "Yes, on Android: Try in AR places the cabinets in the real room through the phone camera.",
   "es": "Sí, en Android: Probar en AR coloca los muebles en el ambiente real con la cámara del celular."
  }
 },
 {
  "id": "x-render-print",
  "cat": "render",
  "alvo": "#po-proj-print-view-btn",
  "kw": "print captura tela vista atual sem render screenshot captura",
  "pt": "Como tiro um print rápido da vista, sem renderizar?",
  "en": "How do I take a quick screenshot of the view, without rendering?",
  "es": "¿Cómo saco una captura rápida de la vista, sin renderizar?",
  "resp": {
   "pt": "Clique em Print: a vista atual é guardada na galeria do projeto na hora.",
   "en": "Click Print: the current view is saved to the project gallery right away.",
   "es": "Haz clic en Print: la vista actual se guarda en la galería del proyecto al instante."
  }
 },
 {
  "id": "x-render-sketchup",
  "cat": "render",
  "alvo": "#po-proj-export-sketchup-btn",
  "kw": "sketchup exportar dae zip 3d export sketchup",
  "pt": "Como exporto o projeto pro SketchUp?",
  "en": "How do I export the project to SketchUp?",
  "es": "¿Cómo exporto el proyecto a SketchUp?",
  "resp": {
   "pt": "Exportar SketchUp gera um .zip com o modelo (.dae) e as texturas. Use Cor sólida se preferir sem textura de madeira. No SketchUp, importe o .dae.",
   "en": "Export SketchUp creates a .zip with the model (.dae) and textures. Use Solid color if you prefer no wood texture. In SketchUp, import the .dae.",
   "es": "Exportar SketchUp genera un .zip con el modelo (.dae) y las texturas. Usa Color sólido si prefieres sin textura de madera. En SketchUp, importa el .dae."
  }
 },
 {
  "id": "x-render-plano-folha-modulo",
  "cat": "render",
  "alvo": "#po-proj-techplan-btn",
  "kw": "plano tecnico conteudo planta vista parede com sem portas lista modulos tech plan",
  "pt": "O que vem no Plano técnico?",
  "en": "What is in the Technical plan?",
  "es": "¿Qué trae el Plano técnico?",
  "resp": {
   "pt": "PDF automático com planta baixa, vista paralela cotada de cada parede (com e sem portas e painéis), vista geral, ilhas e lista de módulos numerados igual à etiqueta do pedido. Abra o projeto no 3D antes de gerar.",
   "en": "An automatic PDF with the floor plan, a dimensioned parallel view of each wall (with and without doors and panels), an overall view, islands, and a numbered cabinet list matching the order labels. Open the project in 3D before generating.",
   "es": "PDF automático con planta, vista paralela acotada de cada pared (con y sin puertas y paneles), vista general, islas y lista de módulos numerados igual a la etiqueta del pedido. Abre el proyecto en 3D antes de generar."
  }
 },
 {
  "id": "x-render-vista-cotas",
  "cat": "render",
  "alvo": "#po-proj-dims-btn",
  "kw": "vista com cotas gerar imagem cotada salvar dimensioned view",
  "pt": "Como gero uma imagem com cotas pra mandar ao cliente?",
  "en": "How do I make a dimensioned image to send to the client?",
  "es": "¿Cómo genero una imagen acotada para enviar al cliente?",
  "resp": {
   "pt": "Em Vista com Cotas, clique em Gerar Cotas e depois em Salvar imagem. Refazer Cotas recalcula se você mudou algo.",
   "en": "In Dimensioned View, click Generate dimensions and then Save image. Redo dimensions recalculates if you changed something.",
   "es": "En Vista con Cotas, haz clic en Generar cotas y luego en Guardar imagen. Rehacer cotas recalcula si cambiaste algo."
  }
 },
 {
  "id": "x-render-area-foto",
  "cat": "render",
  "alvo": "#po-proj-render-linhas-btn",
  "kw": "linhas area da foto enquadramento render guias render lines guides",
  "pt": "Pra que serve o botão Linhas no render?",
  "en": "What is the Guides button in the render for?",
  "es": "¿Para qué sirve el botón Líneas en el render?",
  "resp": {
   "pt": "Mostra a marcação da área que vai sair na foto, pra você enquadrar a câmera antes de clicar em Gerar.",
   "en": "It shows the outline of the area that will be in the picture, so you can frame the camera before clicking Render.",
   "es": "Muestra la marca del área que saldrá en la foto, para que encuadres la cámara antes de hacer clic en Generar."
  }
 },
 {
  "id": "x-preco-fabrica",
  "cat": "preco",
  "alvo": "#po-proj-money-tb-btn",
  "kw": "orcamento fabrica custo fabrica $ quote factory cost costo fabrica",
  "pt": "O que é o $ Orçamento / Fábrica?",
  "en": "What is $ Quote / Factory?",
  "es": "¿Qué es $ Presupuesto / Fábrica?",
  "resp": {
   "pt": "Abre o orçamento do projeto inteiro, com o preço de cada módulo e o total.",
   "en": "It opens the budget for the whole project, with each cabinet's price and the total.",
   "es": "Abre el presupuesto del proyecto entero, con el precio de cada módulo y el total."
  }
 },
 {
  "id": "x-preco-selecionado",
  "cat": "preco",
  "alvo": "#po-proj-slot-money-btn",
  "kw": "preco de um modulo so grupo selecionado orcamento selecionado price selected",
  "pt": "Como vejo o preço só de um módulo ou de um grupo?",
  "en": "How do I see the price of just one cabinet or a group?",
  "es": "¿Cómo veo el precio de solo un módulo o un grupo?",
  "resp": {
   "pt": "Selecione o módulo (ou o grupo) e clique em $ (Orçamento do selecionado).",
   "en": "Select the cabinet (or group) and click $ (Budget of selection).",
   "es": "Selecciona el módulo (o el grupo) y haz clic en $ (Presupuesto de lo seleccionado)."
  }
 },
 {
  "id": "x-preco-economizar",
  "cat": "preco",
  "alvo": "#po-proj-costplan-btn",
  "kw": "economizar baixar preco enxugar budget meta reduzir custo save money",
  "pt": "O cliente achou caro. Onde vejo o que dá pra enxugar?",
  "en": "The client thinks it's too expensive. Where can I see what to cut?",
  "es": "Al cliente le pareció caro. ¿Dónde veo qué se puede recortar?",
  "resp": {
   "pt": "Na Análise de custo: mostra quanto vai pra caixa, frentes e internos, os módulos mais cheios por dentro (onde reduzir gaveta ou prateleira economiza mais sem mudar o visual) e o preço por pé de parede de cada módulo.",
   "en": "In Cost analysis: it shows how much goes to boxes, fronts and interiors, the most loaded cabinets inside (where cutting drawers or shelves saves the most without changing the look) and each cabinet's price per foot of wall.",
   "es": "En Análisis de costo: muestra cuánto va a cajas, frentes e interiores, los módulos más cargados por dentro (donde reducir cajones o estantes ahorra más sin cambiar el aspecto) y el precio por pie de pared de cada módulo."
  }
 },
 {
  "id": "x-preco-upsell",
  "cat": "preco",
  "alvo": "#po-proj-costplan-btn",
  "kw": "upsell vender mais oferecer gaveta led modulo vazio sell more",
  "pt": "Como acho oportunidades de oferecer mais ao cliente?",
  "en": "How do I find chances to offer the client more?",
  "es": "¿Cómo encuentro oportunidades de ofrecer más al cliente?",
  "resp": {
   "pt": "Na Análise de custo, a lista Subir de nível mostra módulos grandes e quase vazios por dentro: é onde cabe oferecer gaveta, sapateira, LED ou divisória.",
   "en": "In Cost analysis, the Level up list shows big cabinets that are nearly empty inside: that's where to offer drawers, shoe racks, LED or dividers.",
   "es": "En Análisis de costo, la lista Subir de nivel muestra módulos grandes y casi vacíos por dentro: ahí cabe ofrecer cajones, zapatera, LED o divisores."
  }
 },
 {
  "id": "x-preco-grupo-orcamento",
  "cat": "preco",
  "alvo": "#po-proj-group-btn",
  "kw": "orcamento do grupo preco grupo budget group presupuesto grupo",
  "pt": "Dá pra ver o orçamento de um grupo de módulos?",
  "en": "Can I see the budget for a group of cabinets?",
  "es": "¿Se puede ver el presupuesto de un grupo de módulos?",
  "resp": {
   "pt": "Sim. No menu do grupo, clique em Ver orçamento. Útil pra separar o preço da ilha, da parede da pia etc.",
   "en": "Yes. In the group menu, click View budget. Useful to split the price of the island, the sink wall, etc.",
   "es": "Sí. En el menú del grupo, haz clic en Ver presupuesto. Útil para separar el precio de la isla, la pared de la pileta, etc."
  }
 },
 {
  "id": "x-pedidos-quem-pede",
  "cat": "pedidos",
  "alvo": "#po-nav-orders",
  "kw": "quem pode fazer pedido dealer cliente final become a dealer quien pide",
  "pt": "Quem pode fazer pedido?",
  "en": "Who can place orders?",
  "es": "¿Quién puede hacer pedidos?",
  "resp": {
   "pt": "Só dealers fazem pedido. Clientes finais podem montar e orçar, e são convidados a se tornar dealer pra pedir.",
   "en": "Only dealers place orders. End clients can design and quote, and are invited to become a dealer to order.",
   "es": "Solo los dealers hacen pedidos. Los clientes finales pueden diseñar y cotizar, y se les invita a hacerse dealer para pedir."
  }
 },
 {
  "id": "x-pedidos-enviar-projeto",
  "cat": "pedidos",
  "alvo": "#po-proj-send-to-order-btn",
  "kw": "enviar pro pedido projeto virar pedido send to order enviar al pedido",
  "pt": "O que acontece quando clico em Enviar pro pedido?",
  "en": "What happens when I click Send to order?",
  "es": "¿Qué pasa cuando hago clic en Enviar al pedido?",
  "resp": {
   "pt": "Os módulos vão pro pedido com medidas, cores e interiores, e o projeto fica congelado. Rode o Auditor antes e confira o orçamento. Enquanto o pedido não foi pago, dá pra voltar pro projeto pra editar.",
   "en": "The cabinets go to the order with sizes, colors and interiors, and the project is frozen. Run the Auditor first and check the quote. While the order is unpaid, you can send it back to the project to edit.",
   "es": "Los módulos van al pedido con medidas, colores e interiores, y el proyecto queda congelado. Usa el Auditor antes y revisa el presupuesto. Mientras el pedido no esté pagado, puedes volverlo al proyecto para editarlo."
  }
 },
 {
  "id": "x-pedidos-manual-montagem",
  "cat": "pedidos",
  "alvo": "#po-nav-orders",
  "kw": "manual montagem 3d celular instrucoes assembly manual manual armado",
  "pt": "Tem manual de montagem?",
  "en": "Is there an assembly manual?",
  "es": "¿Hay manual de armado?",
  "resp": {
   "pt": "Sim, um manual de montagem em 3D que abre no celular, módulo por módulo.",
   "en": "Yes, a 3D assembly manual that opens on the phone, cabinet by cabinet.",
   "es": "Sí, un manual de armado en 3D que se abre en el celular, módulo por módulo."
  }
 },
 {
  "id": "x-pedidos-etiqueta",
  "cat": "pedidos",
  "alvo": "#po-nav-orders",
  "kw": "etiqueta numero modulo caixa identificar label numero",
  "pt": "Como identifico cada módulo na entrega?",
  "en": "How do I identify each cabinet on delivery?",
  "es": "¿Cómo identifico cada módulo en la entrega?",
  "resp": {
   "pt": "Cada volume vem etiquetado. A numeração dos módulos é a mesma do Plano técnico, então dá pra achar no desenho onde cada um vai.",
   "en": "Every package is labeled. Cabinet numbers match the Technical plan, so you can find on the drawing where each one goes.",
   "es": "Cada bulto viene etiquetado. La numeración de los módulos es la misma del Plano técnico, así que puedes encontrar en el dibujo dónde va cada uno."
  }
 },
 {
  "id": "x-pedidos-white-label",
  "cat": "pedidos",
  "alvo": "#po-nav-orders",
  "kw": "marca legno etiqueta white label sem marca cliente final sin marca",
  "pt": "Os móveis vêm com a marca Legno?",
  "en": "Do the cabinets carry the Legno brand?",
  "es": "¿Los muebles vienen con la marca Legno?",
  "resp": {
   "pt": "Não. É white label: as etiquetas de produção não levam a marca Legno, pra você entregar com a sua.",
   "en": "No. It's white label: production labels don't carry the Legno brand, so you can deliver under yours.",
   "es": "No. Es white label: las etiquetas de producción no llevan la marca Legno, para que entregues con la tuya."
  }
 },
 {
  "id": "x-pedidos-onde-entrega",
  "cat": "pedidos",
  "alvo": "#po-nav-orders",
  "kw": "entrega estados eua territorio onde atende shipping usa entrega",
  "pt": "Para onde a Legno entrega?",
  "en": "Where does Legno deliver?",
  "es": "¿A dónde entrega Legno?",
  "resp": {
   "pt": "A Legno atende todo o território dos EUA.",
   "en": "Legno serves the entire US.",
   "es": "Legno atiende todo el territorio de EE. UU."
  }
 },
 {
  "id": "x-conta-contato",
  "cat": "conta",
  "alvo": "#po-nav-account",
  "kw": "contato telefone whatsapp email vendas sales contact contacto",
  "pt": "Como falo com a equipe de vendas da Legno?",
  "en": "How do I reach Legno's sales team?",
  "es": "¿Cómo contacto al equipo de ventas de Legno?",
  "resp": {
   "pt": "E-mail sales@legnocabinets.com ou telefone/WhatsApp +1 (352) 988-8801. Sobre um pedido específico, use o chat do pedido.",
   "en": "E-mail sales@legnocabinets.com or phone/WhatsApp +1 (352) 988-8801. For a specific order, use the order chat.",
   "es": "E-mail sales@legnocabinets.com o teléfono/WhatsApp +1 (352) 988-8801. Sobre un pedido específico, usa el chat del pedido."
  }
 },
 {
  "id": "x-conta-virar-dealer",
  "cat": "conta",
  "alvo": "#po-nav-account",
  "kw": "virar dealer revendedor cadastro become a dealer ser distribuidor",
  "pt": "Como viro dealer da Legno?",
  "en": "How do I become a Legno dealer?",
  "es": "¿Cómo me hago dealer de Legno?",
  "resp": {
   "pt": "Entre em contato com vendas (sales@legnocabinets.com ou +1 (352) 988-8801). Depois de aprovado, sua conta passa a poder enviar pedidos.",
   "en": "Contact sales (sales@legnocabinets.com or +1 (352) 988-8801). Once approved, your account can send orders.",
   "es": "Contacta a ventas (sales@legnocabinets.com o +1 (352) 988-8801). Una vez aprobado, tu cuenta puede enviar pedidos."
  }
 },
 {
  "id": "x-conta-unidade-padrao",
  "cat": "conta",
  "alvo": "#po-proj-unit-toggle",
  "kw": "polegadas milimetros unidade padrao inches mm unidad",
  "pt": "O portal trabalha em polegadas ou milímetros?",
  "en": "Does the portal work in inches or millimeters?",
  "es": "¿El portal trabaja en pulgadas o milímetros?",
  "resp": {
   "pt": "Nos dois. Troque no seletor de unidade; os valores são convertidos e o Plano técnico sai na unidade escolhida.",
   "en": "Both. Switch with the unit toggle; values are converted and the Technical plan comes out in the chosen unit.",
   "es": "En ambas. Cambia con el selector de unidad; los valores se convierten y el Plano técnico sale en la unidad elegida."
  }
 },
 {
  "id": "x-ia-ensinar-aula",
  "cat": "ia",
  "alvo": "#po-proj-teach-btn",
  "kw": "aula ensinar ia quando faca regra ia aprender lesson teach",
  "pt": "Como funciona uma aula em Ensinar a IA?",
  "en": "How does a lesson in Teach the AI work?",
  "es": "¿Cómo funciona una lección en Enseñar a la IA?",
  "resp": {
   "pt": "Cada aula é \"QUANDO acontecer X → FAÇA Y\" (por exemplo, quando for banco baixo, usar gaveteiros com painel por cima). As aulas entram nas próximas leituras de foto e PDF. Itens que ficaram de fora na última leitura viram aula com um clique.",
   "en": "Each lesson is \"WHEN X happens → DO Y\" (for example, for a low bench, use drawer units with a panel on top). Lessons apply to future photo and PDF reads. Items left out in the last read become a lesson with one click.",
   "es": "Cada lección es \"CUANDO pase X → HAZ Y\" (por ejemplo, si es un banco bajo, usar cajoneras con panel encima). Las lecciones se aplican a las próximas lecturas de foto y PDF. Lo que quedó fuera en la última lectura se vuelve lección con un clic."
  }
 },
 {
  "id": "x-ia-desfazer-ia",
  "cat": "ia",
  "alvo": "#po-proj-undo-btn",
  "kw": "desfazer ia voltar o que a ia fez undo ai deshacer ia",
  "pt": "A IA mudou algo que eu não queria. Como volto?",
  "en": "The AI changed something I didn't want. How do I go back?",
  "es": "La IA cambió algo que no quería. ¿Cómo vuelvo?",
  "resp": {
   "pt": "Em IA · Editar projeto, use Desfazer estas alterações. Nas outras telas, Ctrl+Z desfaz.",
   "en": "In AI · Edit project, use Undo these changes. Elsewhere, Ctrl+Z undoes.",
   "es": "En IA · Editar proyecto, usa Deshacer estos cambios. En las demás pantallas, Ctrl+Z deshace."
  }
 },
 {
  "id": "x-ia-gerar-texto",
  "cat": "ia",
  "alvo": "#po-proj-ai-open-btn",
  "kw": "gerar com ia descrever cozinha criar projeto ai generate generar con ia",
  "pt": "O que faz o Gerar com IA?",
  "en": "What does Generate with AI do?",
  "es": "¿Qué hace Generar con IA?",
  "resp": {
   "pt": "Você descreve o ambiente e a IA monta um projeto inicial com módulos do catálogo. Depois ajuste no 3D como qualquer projeto.",
   "en": "You describe the room and the AI builds a starting project with catalog cabinets. Then adjust it in 3D like any project.",
   "es": "Describes el ambiente y la IA arma un proyecto inicial con módulos del catálogo. Después lo ajustas en el 3D como cualquier proyecto."
  }
 },
 {
  "id": "x-ia-perguntar-ia-tutorial",
  "cat": "ia",
  "alvo": "#po-proj-helper-btn",
  "kw": "perguntar a ia duvida nao achei tutorial ask ai preguntar ia",
  "pt": "Não achei minha dúvida no Tutorial. E agora?",
  "en": "My question isn't in the Tutorial. Now what?",
  "es": "No encontré mi duda en el Tutorial. ¿Y ahora?",
  "resp": {
   "pt": "Clique em ✨ Perguntar à IA dentro do Tutorial e escreva a dúvida com suas palavras.",
   "en": "Click ✨ Ask the AI inside the Tutorial and write the question in your own words.",
   "es": "Haz clic en ✨ Preguntar a la IA dentro del Tutorial y escribe la duda con tus palabras."
  }
 },
 {
  "id": "x-erros-auditor-erro",
  "cat": "erros",
  "alvo": "#po-proj-audit-btn",
  "kw": "auditor erro vermelho aviso amarelo dica significado severity",
  "pt": "O que significam erro, aviso e dica no Auditor?",
  "en": "What do error, warning and tip mean in the Auditor?",
  "es": "¿Qué significan error, aviso y consejo en el Auditor?",
  "resp": {
   "pt": "Erro é algo que não pode ir pra produção como está (peça maior que a chapa, acima do teto). Aviso merece conferência (folga pequena, sobreposição). Dica é sugestão de acabamento (topos quase iguais, profundidade diferente na fileira).",
   "en": "An error can't go to production as is (part bigger than the board, above the ceiling). A warning deserves a look (tiny gap, overlap). A tip is a finishing suggestion (tops almost aligned, different depth in a row).",
   "es": "Error es algo que no puede ir a producción así (pieza mayor que la placa, sobre el techo). Aviso merece revisión (holgura pequeña, superposición). Consejo es una sugerencia de terminación (topes casi iguales, profundidad distinta en la fila)."
  }
 },
 {
  "id": "x-erros-nao-acha-botao",
  "cat": "erros",
  "alvo": "#po-proj-helper-btn",
  "kw": "nao acho botao sumiu onde fica botao missing button no encuentro boton",
  "pt": "Não acho um botão que o Tutorial mostrou. Por quê?",
  "en": "I can't find a button the Tutorial showed. Why?",
  "es": "No encuentro un botón que mostró el Tutorial. ¿Por qué?",
  "resp": {
   "pt": "Ele pode estar dentro de outro menu, depender de selecionar um módulo antes, ou não estar liberado no seu acesso. Fixe a barra no topo e tente de novo.",
   "en": "It may be inside another menu, require selecting a cabinet first, or not be enabled for your access. Pin the toolbar to the top and try again.",
   "es": "Puede estar dentro de otro menú, depender de seleccionar un módulo antes o no estar habilitado para tu acceso. Fija la barra arriba e intenta de nuevo."
  }
 },
 {
  "id": "x-erros-ia-demorou",
  "cat": "erros",
  "alvo": "#po-proj-pdf-btn",
  "kw": "ia demorou muito travou carregando lento timeout tarda ia",
  "pt": "A IA está demorando muito. Travou?",
  "en": "The AI is taking a long time. Is it stuck?",
  "es": "La IA está tardando mucho. ¿Se trabó?",
  "resp": {
   "pt": "A tela de carregamento mostra a etapa e o tempo restante estimado. PDF com vários ambientes leva mais. Se passar muito do estimado e der erro, tente de novo com menos páginas.",
   "en": "The loading screen shows the step and the estimated time left. A PDF with several rooms takes longer. If it goes well past the estimate and fails, try again with fewer pages.",
   "es": "La pantalla de carga muestra la etapa y el tiempo restante estimado. Un PDF con varios ambientes tarda más. Si pasa mucho del estimado y da error, intenta de nuevo con menos páginas."
  }
 },
 {
  "id": "x-erros-modulo-nao-move",
  "cat": "erros",
  "alvo": "#po-proj-collision-btn",
  "kw": "modulo nao move travado nao arrasta preso cabinet stuck no se mueve",
  "pt": "O módulo não sai do lugar quando arrasto. Por quê?",
  "en": "The cabinet won't move when I drag it. Why?",
  "es": "El módulo no se mueve cuando lo arrastro. ¿Por qué?",
  "resp": {
   "pt": "Com Colisão ligada ele para encostado no vizinho. Também pode estar no limite da parede ou do teto. Desligue Colisão pra mover livre ou ajuste pela posição no painel.",
   "en": "With Collision on, it stops against the neighbor. It may also be at the wall or ceiling limit. Turn Collision off to move freely, or set the position in the panel.",
   "es": "Con Colisión activada se detiene junto al vecino. También puede estar en el límite de la pared o del techo. Desactiva Colisión para moverlo libre o ajusta la posición en el panel."
  }
 },
 {
  "id": "x-modulos-favoritar",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-tools",
  "kw": "favorito favoritar salvar modulo guardar estrela star favorite save cabinet guardar favorito",
  "pt": "Como salvo um módulo nos favoritos?",
  "en": "How do I save a cabinet to favorites?",
  "es": "¿Cómo guardo un módulo en favoritos?",
  "resp": {
   "pt": "Selecione o módulo e clique na ★ da barrinha embaixo dele. Dê um nome, escolha a pasta (ou crie uma) e Salvar. Ele vai com tudo: interior do Construtor, cores, puxador, LED e ajustes.",
   "en": "Select the cabinet and click the ★ on the small bar under it. Give it a name, pick a folder (or create one) and Save. Everything goes with it: Builder interior, colors, handle, LED and adjustments.",
   "es": "Selecciona el módulo y haz clic en la ★ de la barrita debajo de él. Dale un nombre, elige la carpeta (o crea una) y Guardar. Va con todo: interior del Constructor, colores, tirador, LED y ajustes."
  }
 },
 {
  "id": "x-modulos-favoritar-grupo",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-tools",
  "kw": "favoritar grupo salvar conjunto favorito group favorite guardar grupo",
  "pt": "Dá pra favoritar um grupo inteiro?",
  "en": "Can I favorite a whole group?",
  "es": "¿Puedo guardar un grupo entero en favoritos?",
  "resp": {
   "pt": "Sim. Selecione o grupo (ou vários módulos com Ctrl+clique), clique com o botão direito e escolha ★ Favoritar. Ao inserir, ele volta como grupo, com as mesmas posições entre os módulos.",
   "en": "Yes. Select the group (or several cabinets with Ctrl+click), right-click and choose ★ Favorite. When inserted it comes back as a group, with the same positions between cabinets.",
   "es": "Sí. Selecciona el grupo (o varios módulos con Ctrl+clic), haz clic derecho y elige ★ Favorito. Al insertarlo vuelve como grupo, con las mismas posiciones entre los módulos."
  }
 },
 {
  "id": "x-modulos-favoritos-onde",
  "cat": "modulos",
  "alvo": "#po-proj-library-search-btn",
  "kw": "onde ficam favoritos usar favorito inserir favorito where favorites insert donde favoritos",
  "pt": "Onde encontro meus favoritos pra usar em outro projeto?",
  "en": "Where do I find my favorites to use in another project?",
  "es": "¿Dónde encuentro mis favoritos para usarlos en otro proyecto?",
  "resp": {
   "pt": "Clique em + Módulo e abra a primeira aba, ★ Favoritos. Escolha a pasta na linha de baixo e clique no card: ele entra na parede ativa, logo depois do último módulo dela.",
   "en": "Click + Cabinet and open the first tab, ★ Favorites. Pick the folder on the row below and click the card: it goes onto the active wall, right after its last cabinet.",
   "es": "Haz clic en + Módulo y abre la primera pestaña, ★ Favoritos. Elige la carpeta en la fila de abajo y haz clic en la tarjeta: entra en la pared activa, justo después de su último módulo."
  }
 },
 {
  "id": "x-modulos-favoritos-pastas",
  "cat": "modulos",
  "alvo": "#po-proj-library-search-btn",
  "kw": "pasta favoritos criar pasta mover renomear excluir folder favorites carpeta",
  "pt": "Como organizo os favoritos em pastas?",
  "en": "How do I organize favorites into folders?",
  "es": "¿Cómo organizo los favoritos en carpetas?",
  "resp": {
   "pt": "Em + Módulo › ★ Favoritos clique em Gerenciar pastas…. Lá você cria, renomeia e apaga pastas, arrasta o card até a pasta (ou usa Mover para…), renomeia ou exclui favoritos. Apagar uma pasta não apaga os favoritos: eles vão pra Sem pasta.",
   "en": "In + Cabinet › ★ Favorites click Manage folders…. There you create, rename and delete folders, drag a card onto a folder (or use Move to…), and rename or delete favorites. Deleting a folder doesn't delete its favorites: they go to No folder.",
   "es": "En + Módulo › ★ Favoritos haz clic en Gestionar carpetas…. Ahí creas, renombras y borras carpetas, arrastras la tarjeta a la carpeta (o usas Mover a…), y renombras o eliminas favoritos. Borrar una carpeta no borra los favoritos: van a Sin carpeta."
  }
 },
 {
  "id": "x-modulos-favoritos-icone",
  "cat": "modulos",
  "alvo": "#po-proj-library-search-btn",
  "kw": "icone favorito imagem errada refazer foto favorito icon redo imagen",
  "pt": "O ícone do favorito ficou errado. Como refaço?",
  "en": "The favorite's icon looks wrong. How do I redo it?",
  "es": "El ícono del favorito quedó mal. ¿Cómo lo rehago?",
  "resp": {
   "pt": "Em Gerenciar pastas…, clique no ↻ do card. O ícone é refeito só com os módulos do favorito, sem parede.",
   "en": "In Manage folders…, click ↻ on the card. The icon is redone with only the favorite's cabinets, no walls.",
   "es": "En Gestionar carpetas…, haz clic en ↻ de la tarjeta. El ícono se rehace solo con los módulos del favorito, sin paredes."
  }
 },
 {
  "id": "x-modulos-favoritos-conta",
  "cat": "modulos",
  "alvo": null,
  "kw": "favoritos outra conta compartilhar vendedor equipe share favorites account compartir",
  "pt": "Meus favoritos aparecem pra outras pessoas?",
  "en": "Do other people see my favorites?",
  "es": "¿Otras personas ven mis favoritos?",
  "resp": {
   "pt": "Não. Cada conta tem os seus favoritos e pastas, inclusive vendedores da mesma equipe.",
   "en": "No. Each account has its own favorites and folders, including sellers on the same team.",
   "es": "No. Cada cuenta tiene sus propios favoritos y carpetas, incluidos los vendedores del mismo equipo."
  }
 },
 {
  "id": "x-modulos-grupo-mover",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-tools",
  "kw": "mover grupo trocar parede grupo desmonta desconfigura move group wall mover grupo pared",
  "pt": "Como mudo um grupo de parede sem desmontar?",
  "en": "How do I move a group to another wall without breaking it?",
  "es": "¿Cómo cambio un grupo de pared sin desarmarlo?",
  "resp": {
   "pt": "Arraste qualquer módulo do grupo até a outra parede: o grupo inteiro vai junto, girado pra nova parede e com as mesmas distâncias. Se passar do fim da parede, o bloco todo recua junto.",
   "en": "Drag any cabinet in the group to the other wall: the whole group goes with it, turned to the new wall and with the same spacing. If it goes past the end of the wall, the whole block steps back together.",
   "es": "Arrastra cualquier módulo del grupo a la otra pared: todo el grupo va junto, girado hacia la nueva pared y con las mismas distancias. Si pasa del final de la pared, todo el bloque retrocede junto."
  }
 },
 {
  "id": "x-modulos-grupo-girar",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-tools",
  "kw": "girar grupo rotacionar grupo shift rotate group girar grupo",
  "pt": "Como giro um grupo inteiro?",
  "en": "How do I rotate a whole group?",
  "es": "¿Cómo giro un grupo entero?",
  "resp": {
   "pt": "Segure Shift e arraste em cima do grupo selecionado: todos giram em volta do centro do grupo. Módulos de parede viram ilha ao girar.",
   "en": "Hold Shift and drag over the selected group: everything turns around the group's center. Wall cabinets become islands when rotated.",
   "es": "Mantén Shift y arrastra sobre el grupo seleccionado: todos giran alrededor del centro del grupo. Los módulos de pared pasan a ser isla al girar."
  }
 },
 {
  "id": "x-cores-puxador-todos",
  "cat": "cores",
  "alvo": "#po-proj-config-panel",
  "kw": "puxador todos modulos aplicar todos handle all cabinets tirador todos",
  "pt": "Como coloco o mesmo puxador em todos os módulos?",
  "en": "How do I put the same handle on every cabinet?",
  "es": "¿Cómo pongo el mismo tirador en todos los módulos?",
  "resp": {
   "pt": "Clique num espaço vazio pra não ter nada selecionado. No painel da direita aparece a fileira Puxador: escolha o modelo e ele vai pra todos os módulos do projeto.",
   "en": "Click an empty spot so nothing is selected. The right panel shows the Handle row: pick the model and it goes to every cabinet in the project.",
   "es": "Haz clic en un espacio vacío para no tener nada seleccionado. En el panel derecho aparece la fila Tirador: elige el modelo y va a todos los módulos del proyecto."
  }
 },
 {
  "id": "x-cores-puxador-uma-porta",
  "cat": "cores",
  "alvo": "#po-proj-config-panel",
  "kw": "puxador so uma porta diferente porta especifica handle one door tirador una puerta",
  "pt": "Dá pra trocar o puxador de uma porta só?",
  "en": "Can I change the handle on just one door?",
  "es": "¿Puedo cambiar el tirador de una sola puerta?",
  "resp": {
   "pt": "Sim. Dê duplo clique na porta ou frente de gaveta e use Puxador ▾ na barrinha da peça. Escolha outro modelo ou nenhum; o resto do módulo continua como estava.",
   "en": "Yes. Double-click the door or drawer front and use Handle ▾ on the part's small bar. Pick another model or none; the rest of the cabinet stays as it was.",
   "es": "Sí. Haz doble clic en la puerta o frente de cajón y usa Tirador ▾ en la barrita de la pieza. Elige otro modelo o ninguno; el resto del módulo queda igual."
  }
 },
 {
  "id": "x-cores-puxador-posicao",
  "cat": "cores",
  "alvo": "#po-proj-config-panel",
  "kw": "posicao puxador altura em cima embaixo meio centro sentido deitado em pe handle position tirador posicion",
  "pt": "Como escolho a posição e o sentido do puxador?",
  "en": "How do I choose the handle position and direction?",
  "es": "¿Cómo elijo la posición y el sentido del tirador?",
  "resp": {
   "pt": "No painel do puxador há desenhos pra porta (em cima, no meio, embaixo ou centralizado na largura) e pra gaveta (centro ou topo), e o sentido (em pé ou deitado). Automático escolhe pela altura do módulo: aéreo embaixo, torre no meio, base em cima. O furo fica a 30 mm da borda.",
   "en": "The handle panel has drawings for doors (top, middle, bottom or centered across the width) and drawers (center or top), plus direction (vertical or horizontal). Auto picks by cabinet height: wall cabinets at the bottom, tall in the middle, base at the top. The hole sits 30 mm from the edge.",
   "es": "En el panel del tirador hay dibujos para la puerta (arriba, en el medio, abajo o centrado en el ancho) y para el cajón (centro o arriba), y el sentido (vertical u horizontal). Automático elige por la altura del módulo: alto abajo, torre en el medio, base arriba. El agujero queda a 30 mm del borde."
  }
 },
 {
  "id": "x-cores-puxador-2-knobs",
  "cat": "cores",
  "alvo": "#po-proj-config-panel",
  "kw": "dois knobs gaveta 2 puxadores gaveta larga two knobs drawer dos pomos cajon",
  "pt": "Como coloco 2 knobs numa gaveta?",
  "en": "How do I put 2 knobs on a drawer?",
  "es": "¿Cómo pongo 2 pomos en un cajón?",
  "resp": {
   "pt": "Com um knob escolhido, use a opção Knobs por gaveta = 2 no painel do puxador. Eles ficam a 1/4 e 3/4 da largura e entram 2 no preço.",
   "en": "With a knob selected, set Knobs per drawer = 2 in the handle panel. They sit at 1/4 and 3/4 of the width and 2 go into the price.",
   "es": "Con un pomo elegido, usa la opción Pomos por cajón = 2 en el panel del tirador. Quedan a 1/4 y 3/4 del ancho y entran 2 en el precio."
  }
 },
 {
  "id": "x-cores-puxador-edge",
  "cat": "cores",
  "alvo": "#po-proj-config-panel",
  "kw": "puxador de borda edge perfil porta menor 1mm edge pull tirador de canto",
  "pt": "O que é o puxador Edge (de borda)?",
  "en": "What is the Edge handle?",
  "es": "¿Qué es el tirador Edge (de canto)?",
  "resp": {
   "pt": "É preso por trás, na borda da porta, aparecendo só a aba. A porta diminui 1 mm do lado onde ele entra. Na porta em pé fica do lado oposto à dobradiça; na gaveta, em cima.",
   "en": "It's fixed from behind on the door edge, showing only the lip. The door gets 1 mm smaller on the side where it goes. On vertical doors it's on the side opposite the hinge; on drawers, at the top.",
   "es": "Se fija por detrás, en el canto de la puerta, y solo se ve la pestaña. La puerta se reduce 1 mm del lado donde entra. En la puerta vertical queda del lado opuesto a la bisagra; en el cajón, arriba."
  }
 },
 {
  "id": "x-cores-puxador-foto",
  "cat": "cores",
  "alvo": "#po-proj-config-panel",
  "kw": "foto puxador ampliar ver maior zoom handle photo enlarge foto tirador",
  "pt": "Como vejo a foto do puxador maior?",
  "en": "How do I see the handle photo bigger?",
  "es": "¿Cómo veo la foto del tirador más grande?",
  "resp": {
   "pt": "Dê duplo clique no card do puxador: a foto abre ampliada.",
   "en": "Double-click the handle card: the photo opens enlarged.",
   "es": "Haz doble clic en la tarjeta del tirador: la foto se abre ampliada."
  }
 },
 {
  "id": "x-cores-puxador-vidro",
  "cat": "cores",
  "alvo": "#po-proj-config-panel",
  "kw": "porta vidro sem puxador glass door handle puerta vidrio tirador",
  "pt": "Por que a porta de vidro ficou sem puxador?",
  "en": "Why doesn't the glass door have a handle?",
  "es": "¿Por qué la puerta de vidrio quedó sin tirador?",
  "resp": {
   "pt": "Porta só de vidro, sem chapa (como a Glass Aluminium), não leva puxador. A Shaker Glass leva, com o furo no meio do montante.",
   "en": "An all-glass door without a panel (like Glass Aluminium) gets no handle. Shaker Glass does, with the hole in the middle of the stile.",
   "es": "La puerta solo de vidrio, sin placa (como la Glass Aluminium), no lleva tirador. La Shaker Glass sí, con el agujero en el medio del larguero."
  }
 },
 {
  "id": "x-modulo-canto45-corte",
  "cat": "modulos",
  "alvo": "#po-proj-config-panel",
  "kw": "canto 45 corte porta maior seta laranja chanfro corner 45 cut esquina 45 corte",
  "pt": "Como aumento a porta do Canto 45°?",
  "en": "How do I make the 45° corner door bigger?",
  "es": "¿Cómo agrando la puerta de la Esquina 45°?",
  "resp": {
   "pt": "Selecione o módulo e arraste a seta laranja da porta: o corte do canto aumenta ou diminui, as duas laterais encurtam e o tamanho do móvel não muda. Também dá pra digitar a medida da porta no painel (↺ volta ao padrão). As setas de sempre mudam o tamanho do móvel.",
   "en": "Select the cabinet and drag the orange arrow on the door: the corner cut grows or shrinks, both sides get shorter and the cabinet size stays the same. You can also type the door size in the panel (↺ resets). The usual arrows change the cabinet size.",
   "es": "Selecciona el módulo y arrastra la flecha naranja de la puerta: el corte de la esquina aumenta o disminuye, los dos laterales se acortan y el tamaño del mueble no cambia. También puedes escribir la medida de la puerta en el panel (↺ vuelve al estándar). Las flechas de siempre cambian el tamaño del mueble."
  }
 },
 {
  "id": "x-modulo-canto-prateleiras",
  "cat": "modulos",
  "alvo": "#po-proj-config-panel",
  "kw": "quantidade prateleiras canto mais prateleiras shelves corner quantity estantes esquina",
  "pt": "Como mudo a quantidade de prateleiras de um canto?",
  "en": "How do I change the shelf count in a corner cabinet?",
  "es": "¿Cómo cambio la cantidad de estantes de una esquina?",
  "resp": {
   "pt": "No painel do módulo use − n + em Prateleiras (de 1 a 8). Os cantos 45° e 90° podem ir até a altura máxima das Pantry.",
   "en": "In the cabinet panel use − n + under Shelves (1 to 8). 45° and 90° corners can go up to the Pantry's maximum height.",
   "es": "En el panel del módulo usa − n + en Estantes (de 1 a 8). Las esquinas de 45° y 90° pueden llegar a la altura máxima de las Pantry."
  }
 },
 {
  "id": "x-modulo-blind-right",
  "cat": "modulos",
  "alvo": "#po-proj-library-search-btn",
  "kw": "blind corner direito right lado cego direita canto cego esquina ciega derecha",
  "pt": "Tem Blind Corner com o lado cego à direita?",
  "en": "Is there a Blind Corner with the blind side on the right?",
  "es": "¿Hay Blind Corner con el lado ciego a la derecha?",
  "resp": {
   "pt": "Sim: Base Blind Corner · Right. A porta fica à esquerda e o vão cego à direita. Num blind já colocado, o botão ⇆ da barrinha também inverte o lado.",
   "en": "Yes: Base Blind Corner · Right. The door is on the left and the blind space on the right. On a blind already placed, the ⇆ button on the small bar also flips the side.",
   "es": "Sí: Base Blind Corner · Right. La puerta queda a la izquierda y el hueco ciego a la derecha. En un blind ya colocado, el botón ⇆ de la barrita también invierte el lado."
  }
 },
 {
  "id": "x-pecas-plywood-2400",
  "cat": "pecas",
  "alvo": "#po-proj-config-panel",
  "kw": "plywood 2400 sumiu cor plywood maior chapa plywood limite plywood size limit",
  "pt": "Por que a cor plywood sumiu do módulo?",
  "en": "Why did the plywood color disappear from the cabinet?",
  "es": "¿Por qué desapareció el color plywood del módulo?",
  "resp": {
   "pt": "Peça e módulo de plywood nunca passam de 2400 mm (a chapa é 1220 × 2440). Se o módulo é maior, o plywood sai da lista; diminua a medida pra ele voltar.",
   "en": "Plywood parts and cabinets never go over 2400 mm (the sheet is 1220 × 2440). If the cabinet is bigger, plywood leaves the list; reduce the size to bring it back.",
   "es": "Pieza y módulo de plywood nunca pasan de 2400 mm (la placa es 1220 × 2440). Si el módulo es mayor, el plywood sale de la lista; reduce la medida para que vuelva."
  }
 },
 {
  "id": "x-paredes-altura-sem-limite",
  "cat": "paredes",
  "alvo": "#po-proj-config-panel",
  "kw": "modulo mais alto que parede passa teto altura limite height above ceiling altura techo",
  "pt": "Posso colocar um módulo mais alto que a parede?",
  "en": "Can a cabinet be taller than the wall?",
  "es": "¿Puedo poner un módulo más alto que la pared?",
  "resp": {
   "pt": "Pode. A altura não é mais limitada pela parede: o módulo fica no chão e passa por cima. O Auditor avisa pra você conferir.",
   "en": "Yes. Height is no longer limited by the wall: the cabinet stays on the floor and goes past the top. The Auditor warns so you can check.",
   "es": "Sí. La altura ya no está limitada por la pared: el módulo queda en el piso y sobrepasa. El Auditor avisa para que lo revises."
  }
 },
 {
  "id": "x-modulos-painel-parede",
  "cat": "modulos",
  "alvo": null,
  "kw": "modulo frente painel parede invade painel recua wall panel in front panel pared",
  "pt": "Coloquei um módulo na frente de um painel de parede. Ele invade o painel?",
  "en": "I put a cabinet in front of a wall panel. Does it go into the panel?",
  "es": "Puse un módulo delante de un panel de pared. ¿Invade el panel?",
  "resp": {
   "pt": "Não. Ele recua sozinho pela espessura do painel e continua ligado à parede. Saindo da frente do painel, volta a encostar na parede.",
   "en": "No. It steps forward by the panel thickness on its own and stays attached to the wall. Once it's off the panel, it goes back against the wall.",
   "es": "No. Se adelanta solo por el espesor del panel y sigue unido a la pared. Al salir de delante del panel, vuelve a apoyarse en la pared."
  }
 },
 {
  "id": "x-modulos-mac-livre",
  "cat": "modulos",
  "alvo": null,
  "kw": "mac arrastar livre option alt botao direito chao parede mac free drag arrastre libre",
  "pt": "No Mac, como solto o módulo livre no chão ou em outra parede?",
  "en": "On a Mac, how do I drop a cabinet freely on the floor or another wall?",
  "es": "En Mac, ¿cómo suelto el módulo libre en el piso o en otra pared?",
  "resp": {
   "pt": "Segure Option (Alt) enquanto arrasta: o módulo vai pra parede ou chão que está embaixo do ponteiro.",
   "en": "Hold Option (Alt) while dragging: the cabinet goes to the wall or floor under the pointer.",
   "es": "Mantén Option (Alt) mientras arrastras: el módulo va a la pared o al piso que está debajo del puntero."
  }
 },
 {
  "id": "x-construtor-divisoria-arrastar",
  "cat": "construtor",
  "alvo": null,
  "kw": "mover divisoria arrastar pegador construtor divider drag mover division",
  "pt": "Como movo uma divisória no Construtor?",
  "en": "How do I move a divider in the Builder?",
  "es": "¿Cómo muevo una división en el Constructor?",
  "resp": {
   "pt": "Arraste pelo pegador da divisória. Um clique só seleciona, sem mover.",
   "en": "Drag it by the divider's handle. A single click only selects, without moving.",
   "es": "Arrástrala por el agarrador de la división. Un clic solo selecciona, sin mover."
  }
 },
 {
  "id": "x-vista-giro-mouse",
  "cat": "vista",
  "alvo": null,
  "kw": "girar camera ponto mouse orbitar 3d rotate camera around mouse girar camara",
  "pt": "Em volta de que ponto a câmera do 3D gira?",
  "en": "What point does the 3D camera orbit around?",
  "es": "¿Alrededor de qué punto gira la cámara 3D?",
  "resp": {
   "pt": "Em volta do ponto da cena que está embaixo do mouse quando você começa a girar. Aponte pro móvel que quer olhar e gire.",
   "en": "Around the point in the scene under the mouse when you start rotating. Point at the cabinet you want to look at and rotate.",
   "es": "Alrededor del punto de la escena que está debajo del mouse cuando empiezas a girar. Apunta al mueble que quieres ver y gira."
  }
 },
 {
  "id": "x-pedidos-enviar-pasta",
  "cat": "pedidos",
  "alvo": "#po-proj-fav-list",
  "kw": "enviar pasta producao todos ambientes de uma vez send folder production enviar carpeta produccion",
  "pt": "Como envio todos os ambientes de um cliente de uma vez?",
  "en": "How do I send all of a client's rooms at once?",
  "es": "¿Cómo envío todos los ambientes de un cliente a la vez?",
  "resp": {
   "pt": "Hoje cada ambiente é enviado pelo botão ENVIAR PRA FÁBRICA na linha do projeto, na Central de Pedidos. Cada um vira um pedido separado, com PO, ambiente, endereço e o aceite dos Termos.",
   "en": "Today each room is sent with the SEND TO FACTORY button on the project row in the Order Center. Each one becomes a separate order, with PO, room, address and the Terms acceptance.",
   "es": "Hoy cada ambiente se envía con el botón ENVIAR A FÁBRICA en la fila del proyecto, en la Central de Pedidos. Cada uno se vuelve un pedido separado, con PO, ambiente, dirección y la aceptación de los Términos."
  }
 },
 {
  "id": "x-projeto-renomear-pasta",
  "cat": "projeto",
  "alvo": "#po-proj-fav-list",
  "kw": "renomear pasta cliente apagar pasta trocar nome pasta rename folder carpeta",
  "pt": "Como renomeio ou apago a pasta de um cliente?",
  "en": "How do I rename or delete a client folder?",
  "es": "¿Cómo renombro o borro la carpeta de un cliente?",
  "resp": {
   "pt": "Na Central de Pedidos, use o menu ⋯ na linha da pasta: renomear (todos os projetos dela mudam juntos), arquivar ou excluir. Só dá pra excluir se nenhum projeto da pasta virou pedido.",
   "en": "In the Order Center, use the ⋯ menu on the folder row: rename (all its projects change together), archive or delete. You can only delete it if no project in the folder became an order.",
   "es": "En la Central de Pedidos, usa el menú ⋯ de la fila de la carpeta: renombrar (todos sus proyectos cambian juntos), archivar o borrar. Solo se puede borrar si ningún proyecto de la carpeta se volvió pedido."
  }
 },
 {
  "id": "x-pedidos-por-pasta",
  "cat": "pedidos",
  "alvo": null,
  "kw": "central pedidos pasta agrupado cliente liberar todos orders by folder pedidos carpeta",
  "pt": "Por que os pedidos aparecem agrupados por pasta?",
  "en": "Why are orders grouped by folder?",
  "es": "¿Por qué los pedidos aparecen agrupados por carpeta?",
  "resp": {
   "pt": "A Central de Pedidos junta os pedidos pela pasta do projeto de origem (o cliente). Cada pasta mostra o total, as etapas e um check verde quando foi liberada pra produção.",
   "en": "The Order Center groups orders by the source project's folder (the client). Each folder shows the total, the stages and a green check once released to production.",
   "es": "La Central de Pedidos agrupa los pedidos por la carpeta del proyecto de origen (el cliente). Cada carpeta muestra el total, las etapas y un check verde cuando fue liberada a producción."
  }
 },
 {
  "id": "x-conta-vendedor-ativar",
  "cat": "conta",
  "alvo": null,
  "kw": "vendedor desativar ativar equipe bloquear vendedor seller deactivate equipo vendedor",
  "pt": "Como desativo um vendedor da minha equipe?",
  "en": "How do I deactivate a seller on my team?",
  "es": "¿Cómo desactivo a un vendedor de mi equipo?",
  "resp": {
   "pt": "Em My company › People, clique no cadeado da pessoa pra bloquear (ou liberar de novo). Quem está bloqueado não entra no portal; os projetos dele continuam aí.",
   "en": "In My company › People, click the person's lock to block (or allow again). A blocked person cannot sign in; their projects stay there.",
   "es": "En My company › People, haz clic en el candado de la persona para bloquear (o liberar de nuevo). Quien está bloqueado no entra al portal; sus proyectos siguen ahí."
  }
 },
 {
  "id": "x-conta-projetos-equipe",
  "cat": "conta",
  "alvo": "#po-proj-owner-filter",
  "kw": "projetos equipe vendedor ver projetos do vendedor team projects proyectos equipo",
  "pt": "Como vejo os projetos dos meus vendedores?",
  "en": "How do I see my sellers' projects?",
  "es": "¿Cómo veo los proyectos de mis vendedores?",
  "resp": {
   "pt": "Na Central de Pedidos aparecem os seus projetos e os da sua equipe; use a caixa do vendedor no alto pra filtrar. Você pode abrir e editar; excluir só o dono.",
   "en": "The Order Center shows your projects and your team's; use the salesperson box at the top to filter. You can open and edit them; only the owner can delete.",
   "es": "En la Central de Pedidos aparecen tus proyectos y los de tu equipo; usa la caja del vendedor arriba para filtrar. Puedes abrirlos y editarlos; solo el dueño puede borrarlos."
  }
 },
 {
  "id": "x-erros-carregando-modulos",
  "cat": "erros",
  "alvo": "#po-proj-library-search-btn",
  "kw": "carregando modulos nenhum modulo encontrado lista vazia loading cabinets cargando modulos",
  "pt": "A lista de módulos mostra Carregando módulos…. Está travado?",
  "en": "The cabinet list says Loading cabinets…. Is it stuck?",
  "es": "La lista de módulos dice Cargando módulos…. ¿Se trabó?",
  "resp": {
   "pt": "Não, o catálogo ainda está chegando. Em poucos segundos a lista aparece sozinha, sem precisar fechar a janela.",
   "en": "No, the catalog is still arriving. In a few seconds the list shows up on its own, no need to close the window.",
   "es": "No, el catálogo todavía está llegando. En unos segundos la lista aparece sola, sin cerrar la ventana."
  }
 },
 {
  "id": "x-modulos-qual-diferenca",
  "cat": "modulos",
  "alvo": "#po-proj-library-search-btn",
  "kw": "diferenca entre modulos bottom topcover stretcher gola nome comparar what's the difference compare diferencia comparar",
  "pt": "Qual a diferença entre Bottom · Bottom, Topcover, Stretcher e Gola?",
  "en": "What is the difference between Bottom · Bottom, Topcover, Stretcher and Gola?",
  "es": "¿Cuál es la diferencia entre Bottom · Bottom, Topcover, Stretcher y Gola?",
  "resp": {
   "pt": "Abra + Módulo e clique em What's the difference?. Uma aba explica cada parte do nome (o que vai em cima, embaixo e atrás) com desenho; a outra compara dois gabinetes lado a lado e mostra em laranja o que muda.",
   "en": "Open + Cabinet and click What's the difference?. One tab explains each part of the name (what goes on top, at the bottom and at the back) with drawings; the other compares two cabinets side by side and shows in orange what changes.",
   "es": "Abre + Módulo y haz clic en What's the difference?. Una pestaña explica cada parte del nombre (lo que va arriba, abajo y atrás) con dibujos; la otra compara dos gabinetes lado a lado y muestra en naranja lo que cambia."
  }
 },
 {
  "id": "x-modulos-gola-gavetas",
  "cat": "modulos",
  "alvo": "#po-proj-library-search-btn",
  "kw": "gola gaveteiro 2 gavetas 3 gavetas gola base drawers cajonera",
  "pt": "Tem gaveteiro com gola?",
  "en": "Is there a drawer base with gola?",
  "es": "¿Hay cajonera con gola?",
  "resp": {
   "pt": "Sim: em Custom Kitchens › Gola Base › Drawers estão o Gola Base 2 Drawers e o 3 Drawers, já com as frentes e a gola do meio no lugar. Evite montar gaveta com gola fora desse padrão.",
   "en": "Yes: in Custom Kitchens › Gola Base › Drawers you have Gola Base 2 Drawers and 3 Drawers, with the fronts and the middle gola already in place. Avoid building gola drawers outside that standard.",
   "es": "Sí: en Custom Kitchens › Gola Base › Drawers están Gola Base 2 Drawers y 3 Drawers, con los frentes y la gola del medio ya en su lugar. Evita armar cajones con gola fuera de ese estándar."
  }
 },
 {
  "id": "x-modulos-sink-custom",
  "cat": "modulos",
  "alvo": "#po-proj-library-search-btn",
  "kw": "pia sink custom kitchens gola sem gola base sink fregadero",
  "pt": "Tem base de pia no Custom Kitchens?",
  "en": "Is there a sink base in Custom Kitchens?",
  "es": "¿Hay base de fregadero en Custom Kitchens?",
  "resp": {
   "pt": "Sim: Base Gola Sink (Gola Base › Sink) e Base Sink sem gola (Classic Base › Sink), com pia e torneira desenhadas. A pia aparece a partir de 24\" de largura.",
   "en": "Yes: Base Gola Sink (Gola Base › Sink) and Base Sink without gola (Classic Base › Sink), with sink and faucet drawn. The sink shows from 24\" wide.",
   "es": "Sí: Base Gola Sink (Gola Base › Sink) y Base Sink sin gola (Classic Base › Sink), con fregadero y grifo dibujados. El fregadero aparece a partir de 24\" de ancho."
  }
 },
 {
  "id": "x-construtor-gola-porta",
  "cat": "construtor",
  "alvo": null,
  "kw": "gola porta altura vao construtor 40 mm frente gaveta puerta",
  "pt": "Coloquei porta num módulo com gola e ficou na altura errada.",
  "en": "I put a door on a gola cabinet and it came out the wrong height.",
  "es": "Puse una puerta en un módulo con gola y quedó a la altura equivocada.",
  "resp": {
   "pt": "No Construtor, o vão de um módulo com gola mostra só o espaço embaixo dela, e a porta ou frente já entra parando 40 mm abaixo do topo, sem ajuste à mão. Projetos antigos se acertam ao abrir de novo.",
   "en": "In the Builder, the space of a gola cabinet shows only the area below the gola, and the door or front already stops 40 mm below the top, no manual adjustment needed. Older projects fix themselves when reopened.",
   "es": "En el Constructor, el espacio de un módulo con gola muestra solo el área debajo de ella, y la puerta o frente ya entra terminando 40 mm por debajo del tope, sin ajuste manual. Los proyectos antiguos se corrigen al abrirlos de nuevo."
  }
 },
 {
  "id": "x-construtor-tirar-porta",
  "cat": "construtor",
  "alvo": null,
  "kw": "tirar porta remover frente construtor excluir porta x azul neste modulo quitar puerta",
  "pt": "Como tiro só a porta de um módulo no Construtor?",
  "en": "How do I remove just the door of a cabinet in the Builder?",
  "es": "¿Cómo quito solo la puerta de un módulo en el Constructor?",
  "resp": {
   "pt": "Clique no ✕ azul na borda da porta: ela sai e o interior fica. A coluna Neste módulo, à esquerda, lista portas, gavetas e divisórias, cada uma com a lixeira.",
   "en": "Click the blue ✕ on the edge of the door: it goes away and the interior stays. The In this cabinet column on the left lists doors, drawers and dividers, each with a trash can.",
   "es": "Haz clic en la ✕ azul en el borde de la puerta: sale y el interior queda. La columna En este módulo, a la izquierda, lista puertas, cajones y divisiones, cada una con papelera."
  }
 },
 {
  "id": "x-construtor-trash-largura",
  "cat": "construtor",
  "alvo": null,
  "kw": "trash pull out spice lixeira largura vao nao entra tamanho",
  "pt": "Por que o Trash ou Spice Pull-out não entra no vão?",
  "en": "Why won't the Trash or Spice Pull-out fit the space?",
  "es": "¿Por qué el Trash o Spice Pull-out no entra en el espacio?",
  "resp": {
   "pt": "Eles só cabem no vão de um gabinete do tamanho certo: Trash em 15\" ou 18\", Spice em 9\" ou 12\". Com eles dentro, a largura do gabinete fica travada nessas medidas.",
   "en": "They only fit the space of a cabinet of the right size: Trash in 15\" or 18\", Spice in 9\" or 12\". With one inside, the cabinet width is locked to those sizes.",
   "es": "Solo caben en el espacio de un gabinete del tamaño correcto: Trash en 15\" o 18\", Spice en 9\" o 12\". Con ellos adentro, el ancho del gabinete queda trabado en esas medidas."
  }
 },
 {
  "id": "x-modulo-decor-medidas",
  "cat": "modulos",
  "alvo": null,
  "kw": "decoracao geladeira forno tv medida mudar tamanho decorativo esticar decor",
  "pt": "Dá pra mudar o tamanho da geladeira, forno ou TV?",
  "en": "Can I change the size of the fridge, oven or TV?",
  "es": "¿Puedo cambiar el tamaño del refrigerador, horno o TV?",
  "resp": {
   "pt": "Sim. Os itens decorativos (eletrodomésticos, TV, pia, tomada, cano…) aceitam largura, altura e profundidade livres: puxe as setas ou digite no painel.",
   "en": "Yes. Decorative items (appliances, TV, sink, outlet, pipe…) accept any width, height and depth: drag the arrows or type in the panel.",
   "es": "Sí. Los objetos decorativos (electrodomésticos, TV, fregadero, enchufe, caño…) aceptan ancho, alto y profundidad libres: arrastra las flechas o escribe en el panel."
  }
 },
 {
  "id": "x-modulo-marca-verde",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-tools",
  "kw": "marca verde vermelha encaixe conectar colisao lateral junta",
  "pt": "Por que a marca entre dois módulos fica vermelha e não verde?",
  "en": "Why does the mark between two cabinets stay red and not green?",
  "es": "¿Por qué la marca entre dos módulos queda roja y no verde?",
  "resp": {
   "pt": "Só fica verde quando duas laterais iguais em tamanho se encostam. Laterais diferentes continuam vermelhas, mesmo encostadas. Com a colisão ligada, o módulo trava ao encostar: isso já indica que está junto.",
   "en": "It only turns green when two sides of the same size touch. Different sides stay red, even when touching. With collision on, the cabinet stops when it touches: that already shows it is together.",
   "es": "Solo queda verde cuando dos laterales del mismo tamaño se tocan. Laterales distintos siguen rojos, aunque estén pegados. Con la colisión activada, el módulo se traba al tocar: eso ya indica que está junto."
  }
 },
 {
  "id": "x-projeto-salvo-outro-lugar",
  "cat": "projeto",
  "alvo": "#po-proj-toolbar-save-btn",
  "kw": "salvo em outro lugar aviso conflito outra aba outro login sobrescrever",
  "pt": "Apareceu: este projeto foi salvo em outro lugar. O que faço?",
  "en": "It says this project was saved somewhere else. What do I do?",
  "es": "Aparece: este proyecto se guardó en otro lugar. ¿Qué hago?",
  "resp": {
   "pt": "Alguém (ou você em outra aba, outro login ou outro aparelho) salvou o projeto depois que você abriu. OK grava a sua versão por cima; Cancelar não salva. Na dúvida, Cancelar, recarregue a página e abra o projeto pra ver a outra versão.",
   "en": "Someone (or you in another tab, login or device) saved the project after you opened it. OK saves your version over it; Cancel does not save. If unsure, Cancel, reload the page and open the project to see the other version.",
   "es": "Alguien (o tú en otra pestaña, sesión o dispositivo) guardó el proyecto después de que lo abriste. Aceptar guarda tu versión encima; Cancelar no guarda. Ante la duda, Cancelar, recarga la página y abre el proyecto para ver la otra versión."
  }
 },
 {
  "id": "x-pedidos-central",
  "cat": "pedidos",
  "alvo": null,
  "kw": "central de pedidos onde ficam projetos meus projetos order center lista",
  "pt": "Onde ficam meus projetos e pedidos agora?",
  "en": "Where are my projects and orders now?",
  "es": "¿Dónde están ahora mis proyectos y pedidos?",
  "resp": {
   "pt": "Tudo na Central de Pedidos, que agora é a primeira tela ao entrar no portal. As abas separam Projetos em construção, Pedidos de fábrica, Entregues e Perdidos; os filtros do topo vão de Fábrica › Dealer › Vendedor › Cliente › PO. A seta ▾ no fim da linha abre o cartão com a galeria, o projeto, o pedido de fábrica e a entrega.",
   "en": "Everything is in the Order Center, which is now the first screen when you log in. The tabs split Projects in design, Factory orders, Delivered and Lost; the top filters go Factory › Dealer › Salesperson › Client › PO. The ▾ arrow at the end of the row opens the card with the gallery, the project, the factory order and the delivery.",
   "es": "Todo está en la Central de Pedidos, que ahora es la primera pantalla al entrar al portal. Las pestañas separan Proyectos en construcción, Pedidos de fábrica, Entregados y Perdidos; los filtros de arriba van Fábrica › Dealer › Vendedor › Cliente › PO. La flecha ▾ al final de la fila abre la tarjeta con la galería, el proyecto, el pedido de fábrica y la entrega."
  }
 },
 {
  "id": "x-pedidos-termos",
  "cat": "pedidos",
  "alvo": null,
  "kw": "termos condicoes aceite enviar fabrica terms nome",
  "pt": "Por que preciso aceitar os Termos ao enviar?",
  "en": "Why do I have to accept the Terms when sending?",
  "es": "¿Por qué tengo que aceptar los Términos al enviar?",
  "resp": {
   "pt": "O pedido é uma compra: os Termos e Condições dizem o que está incluído (só os gabinetes), o prazo, as cores e as responsabilidades. Você lê, digita seu nome e aceita; o aceite fica registrado no pedido e pode ser consultado depois.",
   "en": "The order is a purchase: the Terms and Conditions say what is included (cabinets only), the lead time, the colors and the responsibilities. You read them, type your name and accept; the acceptance is recorded on the order and can be checked later.",
   "es": "El pedido es una compra: los Términos y Condiciones dicen lo que incluye (solo los gabinetes), el plazo, los colores y las responsabilidades. Los lees, escribes tu nombre y aceptas; la aceptación queda registrada en el pedido y se puede consultar después."
  }
 },
 {
  "id": "x-pedidos-pagar",
  "cat": "pedidos",
  "alvo": null,
  "kw": "pagar pagamento zelle wire desconto 50 50 entrada invoice pay quickbooks link",
  "pt": "Como pago um pedido e quais descontos existem?",
  "en": "How do I pay for an order and what discounts are there?",
  "es": "¿Cómo pago un pedido y qué descuentos hay?",
  "resp": {
   "pt": "Abra o pedido pela seta ▾ e, no quadro Pedido de fábrica, clique em Ações › Pagar. Pagamento total antes da produção tem 3% de desconto; por Zelle ou wire soma mais 3%. Também dá pra pagar 50% de entrada e 50% antes de carregar, ou pelo link de pagamento. Em Ações › Comprovante você envia o comprovante. A coluna Pagamento mostra Aguardando pagamento, Entrada paga (50%) ou Pago.",
   "en": "Open the order with the ▾ arrow and, in the Factory order box, click Actions › Pay. Paying in full before production gives 3% off; Zelle or wire adds another 3%. You can also pay a 50% deposit and 50% before loading, or use the payment link. In Actions › Receipt you send the payment receipt. The Payment column shows Awaiting payment, Deposit paid (50%) or Paid.",
   "es": "Abre el pedido con la flecha ▾ y, en el recuadro Pedido de fábrica, haz clic en Acciones › Pagar. Pagar el total antes de la producción da 3% de descuento; por Zelle o wire suma otro 3%. También puedes pagar 50% de anticipo y 50% antes de cargar, o usar el link de pago. En Acciones › Comprobante envías el comprobante. La columna Pago muestra Esperando pago, Anticipo pagado (50%) o Pagado."
  }
 },
 {
  "id": "x-pedidos-voltar-projeto",
  "cat": "pedidos",
  "alvo": null,
  "kw": "voltar pedido projeto editar pedido enviado alterar excluir pedido",
  "pt": "Enviei o pedido e preciso mudar algo. E agora?",
  "en": "I sent the order and need to change something. What now?",
  "es": "Envié el pedido y necesito cambiar algo. ¿Y ahora?",
  "resp": {
   "pt": "Enquanto o pedido não foi pago, abra a seta ▾ na linha dele e use Voltar ao projeto: o pedido é cancelado e o projeto volta a ser editável. Pedido ainda aguardando aprovação também pode ser excluído. Depois do pagamento, fale com a Legno.",
   "en": "While the order is unpaid, open the ▾ on its row and use Back to project: the order is canceled and the project becomes editable again. An order still waiting approval can also be deleted. After payment, contact Legno.",
   "es": "Mientras el pedido no esté pagado, abre la flecha ▾ en su fila y usa Volver al proyecto: el pedido se cancela y el proyecto vuelve a ser editable. Un pedido que aún espera aprobación también se puede borrar. Después del pago, habla con Legno."
  }
 },
 {
  "id": "x-pedidos-recibo-coleta",
  "cat": "pedidos",
  "alvo": null,
  "kw": "recibo coleta pickup receipt pdf assinatura retirada",
  "pt": "Como pego o recibo de coleta?",
  "en": "How do I get the pickup receipt?",
  "es": "¿Cómo obtengo el recibo de retiro?",
  "resp": {
   "pt": "Quando todas as peças do pedido foram embaladas, aparece Pickup receipt (PDF) na seta ▾ do pedido. Ele lista cada peça com data e hora e tem o quadro de assinatura de quem retira. Não leva a marca Legno.",
   "en": "Once every part of the order is packed, Pickup receipt (PDF) shows up under the order's ▾. It lists each part with date and time and has a signature box for whoever picks up. It carries no Legno branding.",
   "es": "Cuando todas las piezas del pedido están embaladas, aparece Pickup receipt (PDF) en la flecha ▾ del pedido. Lista cada pieza con fecha y hora y tiene el cuadro de firma de quien retira. No lleva la marca Legno."
  }
 },
 {
  "id": "x-projeto-perdido",
  "cat": "projeto",
  "alvo": null,
  "kw": "projeto perdido lost motivo cliente desistiu arquivado inatividade",
  "pt": "O cliente desistiu. O que faço com o projeto?",
  "en": "The client gave up. What do I do with the project?",
  "es": "El cliente desistió. ¿Qué hago con el proyecto?",
  "resp": {
   "pt": "Abra a seta ▾ do projeto e use Projeto perdido, escolhendo o motivo. Ele sai da lista e fica na aba Lost. Projetos parados há 30 dias vão sozinhos pra Arquivados por inatividade e voltam quando você salva.",
   "en": "Open the project's ▾ and use Lost project, picking the reason. It leaves the list and goes to the Lost tab. Projects idle for 30 days go to Archived for inactivity on their own and come back when you save.",
   "es": "Abre la flecha ▾ del proyecto y usa Proyecto perdido, eligiendo el motivo. Sale de la lista y queda en la pestaña Lost. Los proyectos sin cambios por 30 días van solos a Archivados por inactividad y vuelven cuando guardas."
  }
 },
 {
  "id": "x-pedidos-plano-pasta",
  "cat": "render",
  "alvo": null,
  "kw": "plano tecnico pasta todos projetos um pdf indice documentos",
  "pt": "Dá pra gerar o plano técnico de todos os ambientes do cliente?",
  "en": "Can I generate the technical plan for all of a client's rooms?",
  "es": "¿Puedo generar el plano técnico de todos los ambientes del cliente?",
  "resp": {
   "pt": "Sim: no menu ⋯ da pasta, Plano técnico (todos os projetos). Sai um PDF só, com índice na primeira página. Ele fica guardado nos Documentos da pasta, junto com a proposta e os anexos que você subir.",
   "en": "Yes: in the folder's ⋯ menu, Technical plan (all projects). You get a single PDF with an index on the first page. It is kept in the folder's Documents, together with the proposal and any attachments you upload.",
   "es": "Sí: en el menú ⋯ de la carpeta, Plano técnico (todos los proyectos). Sale un solo PDF con índice en la primera página. Queda guardado en los Documentos de la carpeta, junto con la propuesta y los adjuntos que subas."
  }
 },
 {
  "id": "x-render-capa",
  "cat": "render",
  "alvo": null,
  "kw": "capa imagem proposta plano tecnico estrela print acervo imagens",
  "pt": "Como escolho a imagem da capa da proposta?",
  "en": "How do I choose the proposal cover image?",
  "es": "¿Cómo elijo la imagen de portada de la propuesta?",
  "resp": {
   "pt": "Em Render › Imagens, marque com ★ as imagens que você quer. A proposta e o plano técnico usam essas primeiro; sem ★, usam os seus prints.",
   "en": "In Render › Images, star ★ the images you want. The proposal and the technical plan use those first; without ★, they use your prints.",
   "es": "En Render › Imágenes, marca con ★ las imágenes que quieras. La propuesta y el plano técnico usan esas primero; sin ★, usan tus capturas."
  }
 },
 {
  "id": "x-preco-order-quote",
  "cat": "preco",
  "alvo": null,
  "kw": "order quote client quote senha quanto pago fabrica preco venda",
  "pt": "Qual a diferença entre $ Client quote e $ Order quote?",
  "en": "What is the difference between $ Client quote and $ Order quote?",
  "es": "¿Cuál es la diferencia entre $ Client quote y $ Order quote?",
  "resp": {
   "pt": "Client quote é o preço de venda pro seu cliente. Order quote é o que você paga à fábrica. O Order quote só abre com uma senha que você cria no primeiro clique (pra não mostrar seu custo sem querer); se esquecer, use Esqueci a senha com a senha do portal.",
   "en": "Client quote is the selling price for your client. Order quote is what you pay the factory. The Order quote only opens with a password you create on the first click (so your cost isn't shown by accident); if you forget it, use Forgot password with your portal password.",
   "es": "Client quote es el precio de venta para tu cliente. Order quote es lo que pagas a la fábrica. El Order quote solo abre con una contraseña que creas en el primer clic (para no mostrar tu costo sin querer); si la olvidas, usa Olvidé la contraseña con la contraseña del portal."
  }
 },
 {
  "id": "x-conta-margem-vendedor",
  "cat": "conta",
  "alvo": null,
  "kw": "margem vendedor salesperson margin people preco do vendedor",
  "pt": "Posso dar uma margem diferente pra cada vendedor?",
  "en": "Can I give each salesperson a different margin?",
  "es": "¿Puedo dar un margen distinto a cada vendedor?",
  "resp": {
   "pt": "Sim. Em My company › People, no quadro do vendedor, digite a margem dele (+__%). Em branco, ele usa a margem geral da loja. O vendedor vê só o preço final, nunca o desconto nem a margem.",
   "en": "Yes. In My company › People, on the salesperson's box, type their margin (+__%). Left blank, they use the store's general margin. Salespeople only see the final price, never the discount or margin.",
   "es": "Sí. En My company › People, en el recuadro del vendedor, escribe su margen (+__%). En blanco, usa el margen general de la tienda. El vendedor ve solo el precio final, nunca el descuento ni el margen."
  }
 },
 {
  "id": "x-conta-tipo-pessoa",
  "cat": "conta",
  "alvo": null,
  "kw": "tipo pessoa contractor designer millworker homeowner cadastro ficha people",
  "pt": "Como marco se a pessoa é contractor, designer ou vendedor?",
  "en": "How do I mark someone as contractor, designer or salesperson?",
  "es": "¿Cómo marco si la persona es contractor, designer o vendedor?",
  "resp": {
   "pt": "Em My company › People, use a etiqueta colorida no quadro da pessoa (salesperson, contractor, millworker, designer, dealer, homeowner). Clique na pessoa pra preencher o cadastro dela (empresa, contato, endereço, observações).",
   "en": "In My company › People, use the colored tag on the person's box (salesperson, contractor, millworker, designer, dealer, homeowner). Click the person to fill in their record (company, contact, address, notes).",
   "es": "En My company › People, usa la etiqueta de color en el recuadro de la persona (salesperson, contractor, millworker, designer, dealer, homeowner). Haz clic en la persona para completar su registro (empresa, contacto, dirección, notas)."
  }
 },
 {
  "id": "x-pecas-painel-lateral-parede",
  "cat": "pecas",
  "alvo": null,
  "kw": "painel lateral parede acabamento gola buraco lateral encostado",
  "pt": "Preciso de painel lateral quando o móvel encosta na parede?",
  "en": "Do I need a side panel when the cabinet touches the wall?",
  "es": "¿Necesito panel lateral cuando el mueble toca la pared?",
  "resp": {
   "pt": "Recomendamos sempre. Pode ser um painel curto, só pra acabamento na frente. No gola é ainda mais importante: sem painel, o vão da gola deixa ver a parede pela lateral. Combine esses detalhes com quem vai montar antes de enviar.",
   "en": "We always recommend it. It can be a short panel, just for the front finish. With gola it matters even more: without a panel, the gola channel lets you see the wall from the side. Agree on these details with the installer before sending.",
   "es": "Lo recomendamos siempre. Puede ser un panel corto, solo para el acabado al frente. Con gola es aún más importante: sin panel, el canal de la gola deja ver la pared por el lateral. Acuerda estos detalles con quien va a instalar antes de enviar."
  }
 },
 {
  "id": "x-modulos-closet-canto90",
  "cat": "modulos",
  "alvo": "#po-proj-library-search-btn",
  "kw": "closet canto 90 corner left right cabideiro duplo suporte",
  "pt": "Tem canto de closet?",
  "en": "Is there a closet corner?",
  "es": "¿Hay esquina de closet?",
  "resp": {
   "pt": "Sim: Custom Closet Corner 90° · Left e · Right, em Closets › Custom Closets. São 2 caixas, com cabideiro duplo e suporte em L no canto; a altura do cabide é ajustável no painel.",
   "en": "Yes: Custom Closet Corner 90° · Left and · Right, in Closets › Custom Closets. They are 2 boxes, with a double hanging rod and an L bracket in the corner; the rod height is adjustable in the panel.",
   "es": "Sí: Custom Closet Corner 90° · Left y · Right, en Closets › Custom Closets. Son 2 cajas, con barra doble y soporte en L en la esquina; la altura de la barra se ajusta en el panel."
  }
 },
 {
  "id": "x-central-cartao-botoes",
  "cat": "pedidos",
  "alvo": null,
  "kw": "o que tem nos botões documentos e ações do cartão what is in the documents and actions buttons on the card qué hay en los botones documentos y acciones de la tarjeta",
  "pt": "O que tem nos botões Documentos e Ações do cartão?",
  "en": "What is in the Documents and Actions buttons on the card?",
  "es": "¿Qué hay en los botones Documentos y Acciones de la tarjeta?",
  "resp": {
   "pt": "No quadro Projeto: Abrir no editor fica à mostra; Documentos ▾ junta propostas ao cliente (todas as versões), termo da imagem de IA, imagens, referências e arquivos; Ações ▾ junta Proposta ao cliente, Ver em 3D, Renomear, Duplicar, Pasta, Compartilhar, Perdido e Excluir. No quadro Pedido de fábrica: Documentos ▾ mostra só o que é do pedido (invoice, comprovante, termos do pedido, anexos) e Ações ▾ junta pagar, comprovante, invoice, abrir o pedido, voltar pra design e excluir.",
   "en": "In the Project box: Open in editor stays visible; Documents ▾ gathers client proposals (all versions), the AI image acknowledgment, images, references and files; Actions ▾ gathers Client proposal, View in 3D, Rename, Duplicate, Folder, Share, Lost and Delete. In the Factory order box: Documents ▾ shows only what belongs to the order (invoice, receipt, order terms, attachments) and Actions ▾ gathers pay, receipt, invoice, open order, back to design and delete.",
   "es": "En el recuadro Proyecto: Abrir en el editor queda a la vista; Documentos ▾ reúne las propuestas al cliente (todas las versiones), el término de la imagen IA, imágenes, referencias y archivos; Acciones ▾ reúne Propuesta al cliente, Ver en 3D, Renombrar, Duplicar, Carpeta, Compartir, Perdido y Eliminar. En el recuadro Pedido de fábrica: Documentos ▾ muestra solo lo del pedido (factura, comprobante, términos del pedido, adjuntos) y Acciones ▾ reúne pagar, comprobante, factura, abrir el pedido, volver a diseño y eliminar."
  }
 },
 {
  "id": "x-proposta-cliente-enviar",
  "cat": "pedidos",
  "alvo": null,
  "kw": "como mando a proposta pro cliente aprovar how do i send the proposal for the client to approve cómo envío la propuesta para que el cliente la apruebe",
  "pt": "Como mando a proposta pro cliente aprovar?",
  "en": "How do I send the proposal for the client to approve?",
  "es": "¿Cómo envío la propuesta para que el cliente la apruebe?",
  "resp": {
   "pt": "Na Central, abra o projeto (seta ▾) › Ações › Proposta ao cliente (ou, na pasta, ⋯ › Proposta). Confira os valores, o vendedor e os dados do cliente, escolha a validade e o idioma e clique em Enviar pro cliente. O portal gera o PDF e um link de aprovação pra mandar por WhatsApp ou e-mail. Não precisa gerar o PDF antes: Gerar proposta (PDF) serve só pra conferir.",
   "en": "In the Order Center, open the project (▾ arrow) › Actions › Client proposal (or, on the folder, ⋯ › Proposal). Check the prices, the salesperson and the client details, choose the validity and the language and click Send to client. The portal creates the PDF and an approval link to send by WhatsApp or email. No need to generate the PDF first: Generate proposal (PDF) is only for checking.",
   "es": "En la Central, abre el proyecto (flecha ▾) › Acciones › Propuesta al cliente (o, en la carpeta, ⋯ › Propuesta). Revisa los valores, el vendedor y los datos del cliente, elige la validez y el idioma y haz clic en Enviar al cliente. El portal genera el PDF y un enlace de aprobación para mandar por WhatsApp o correo. No hace falta generar el PDF antes: Generar propuesta (PDF) es solo para revisar."
  }
 },
 {
  "id": "x-proposta-valor-manual",
  "cat": "preco",
  "alvo": null,
  "kw": "posso mudar o valor que vai pro cliente na proposta can i change the price that goes to the client in the proposal puedo cambiar el valor que va al cliente en la propuesta",
  "pt": "Posso mudar o valor que vai pro cliente na proposta?",
  "en": "Can I change the price that goes to the client in the proposal?",
  "es": "¿Puedo cambiar el valor que va al cliente en la propuesta?",
  "resp": {
   "pt": "Sim. Na janela da proposta cada projeto mostra o valor sugerido e uma caixa de valor manual. O valor manual vale pra proposta e pro pedido e é repartido nos módulos; deixando em branco, vale o sugerido.",
   "en": "Yes. In the proposal window each project shows the suggested price and a manual price box. The manual price applies to the proposal and the order and is spread across the cabinets; left blank, the suggested price applies.",
   "es": "Sí. En la ventana de la propuesta cada proyecto muestra el valor sugerido y una casilla de valor manual. El valor manual vale para la propuesta y el pedido y se reparte en los módulos; si queda en blanco, vale el sugerido."
  }
 },
 {
  "id": "x-proposta-aprovacao-cliente",
  "cat": "pedidos",
  "alvo": null,
  "kw": "o que o cliente vê no link de aprovação what does the client see on the approval link qué ve el cliente en el enlace de aprobación",
  "pt": "O que o cliente vê no link de aprovação?",
  "en": "What does the client see on the approval link?",
  "es": "¿Qué ve el cliente en el enlace de aprobación?",
  "resp": {
   "pt": "A proposta completa com os valores, os termos (com o nome da loja e do vendedor) e os dados dele pra conferir (nome, e-mail, telefone, endereço). Ele aprova com o nome + concordo, ou pede alteração ou recusa com uma mensagem. Depois da validade o link não deixa mais aprovar. A resposta aparece no cartão do projeto.",
   "en": "The full proposal with prices, the terms (with the store and salesperson names) and his details to check (name, email, phone, address). He approves with his name + agree, or asks for changes or declines with a message. After the validity date the link no longer allows approval. The answer shows on the project card.",
   "es": "La propuesta completa con los valores, los términos (con el nombre de la tienda y del vendedor) y sus datos para revisar (nombre, correo, teléfono, dirección). Aprueba con su nombre + acepto, o pide cambios o rechaza con un mensaje. Después de la validez el enlace ya no permite aprobar. La respuesta aparece en la tarjeta del proyecto."
  }
 },
 {
  "id": "x-proposta-aprovada-producao",
  "cat": "pedidos",
  "alvo": null,
  "kw": "o cliente aprovou a proposta. já vai pra produção the client approved the proposal. does it go to production el cliente aprobó la propuesta. ya va a producción",
  "pt": "O cliente aprovou a proposta. Já vai pra produção?",
  "en": "The client approved the proposal. Does it go to production?",
  "es": "El cliente aprobó la propuesta. ¿Ya va a producción?",
  "resp": {
   "pt": "Não. A aprovação é do seu cliente com você: o projeto continua em Projetos em construção com o status Proposta aprovada. Só vira pedido de fábrica quando você clica em Enviar pra fábrica.",
   "en": "No. The approval is between your client and you: the project stays in Projects in design with the status Proposal approved. It only becomes a factory order when you click Send to factory.",
   "es": "No. La aprobación es de tu cliente contigo: el proyecto sigue en Proyectos en construcción con el estado Propuesta aprobada. Solo se convierte en pedido de fábrica cuando haces clic en Enviar a fábrica."
  }
 },
 {
  "id": "x-proposta-versoes",
  "cat": "pedidos",
  "alvo": null,
  "kw": "mandei uma proposta nova. o que acontece com a anterior i sent a new proposal. what happens to the old one envié una propuesta nueva. qué pasa con la anterior",
  "pt": "Mandei uma proposta nova. O que acontece com a anterior?",
  "en": "I sent a new proposal. What happens to the old one?",
  "es": "Envié una propuesta nueva. ¿Qué pasa con la anterior?",
  "resp": {
   "pt": "Cada envio vira uma versão (v1, v2, v3…). Em Documentos ▾ do projeto aparecem todas, com data, valor e o status de cada uma (link enviado, vista, aceita, recusada, alteração pedida, vencida). Proposta não aceita pode ser apagada na lixeira; a aceita fica guardada como registro da assinatura do cliente.",
   "en": "Each send becomes a version (v1, v2, v3…). The project's Documents ▾ lists all of them, with date, amount and the status of each (link sent, viewed, accepted, declined, changes requested, expired). A proposal not accepted can be deleted with the trash icon; the accepted one is kept as the client's signature record.",
   "es": "Cada envío se convierte en una versión (v1, v2, v3…). En Documentos ▾ del proyecto aparecen todas, con fecha, valor y el estado de cada una (enlace enviado, vista, aceptada, rechazada, cambios pedidos, vencida). Una propuesta no aceptada se puede borrar con la papelera; la aceptada queda guardada como registro de la firma del cliente."
  }
 },
 {
  "id": "x-proposta-validade-termos",
  "cat": "conta",
  "alvo": null,
  "kw": "onde configuro a validade e os termos da proposta where do i set the proposal validity and terms dónde configuro la validez y los términos de la propuesta",
  "pt": "Onde configuro a validade e os termos da proposta?",
  "en": "Where do I set the proposal validity and terms?",
  "es": "¿Dónde configuro la validez y los términos de la propuesta?",
  "resp": {
   "pt": "Em My company › Proposta: validade padrão em dias (7 se não mudar) e qual termo vai no link: o padrão do portal, um texto da sua loja ou só a aprovação do projeto (quando o contrato é feito por fora). A validade também pode ser ajustada em cada envio, e sai igual no PDF e no link.",
   "en": "In My company › Proposal: default validity in days (7 if unchanged) and which terms go on the link: the portal standard, your store's own text or project approval only (when the contract is done separately). The validity can also be adjusted on each send, and it is the same on the PDF and on the link.",
   "es": "En My company › Propuesta: validez por defecto en días (7 si no se cambia) y qué término va en el enlace: el estándar del portal, un texto de tu tienda o solo la aprobación del proyecto (cuando el contrato se hace aparte). La validez también se ajusta en cada envío, y sale igual en el PDF y en el enlace."
  }
 },
 {
  "id": "x-proposta-vendedor-cliente",
  "cat": "pedidos",
  "alvo": null,
  "kw": "como escolho o vendedor e um cliente novo na proposta how do i pick the salesperson and a new client in the proposal cómo elijo el vendedor y un cliente nuevo en la propuesta",
  "pt": "Como escolho o vendedor e um cliente novo na proposta?",
  "en": "How do I pick the salesperson and a new client in the proposal?",
  "es": "¿Cómo elijo el vendedor y un cliente nuevo en la propuesta?",
  "resp": {
   "pt": "Na janela da proposta, o campo Vendedor lista a equipe da loja (o vendedor logado vê só ele mesmo). O botão + Novo cliente limpa nome, e-mail, telefone e endereço pra digitar outro cliente.",
   "en": "In the proposal window, the Salesperson field lists the store team (a logged-in salesperson only sees themselves). The + New client button clears name, email, phone and address to type another client.",
   "es": "En la ventana de la propuesta, el campo Vendedor lista el equipo de la tienda (el vendedor conectado solo se ve a sí mismo). El botón + Nuevo cliente limpia nombre, correo, teléfono y dirección para escribir otro cliente."
  }
 },
 {
  "id": "x-proposta-especificacao",
  "cat": "pedidos",
  "alvo": null,
  "kw": "o que vai na especificação técnica da proposta what goes in the proposal's technical specification qué va en la especificación técnica de la propuesta",
  "pt": "O que vai na especificação técnica da proposta?",
  "en": "What goes in the proposal's technical specification?",
  "es": "¿Qué va en la especificación técnica de la propuesta?",
  "resp": {
   "pt": "Uma folha por projeto: cores em destaque (caixa, portas, painéis, vidro e alumínio), chapa EGGER TFL 3/4\" CARB2, fita PVC 1 mm, caixa 3/4\" com fundo estrutural, fixação minifix, corrediças Häfele Matrix UM A35 (extração total, soft close, 35 kg/75 lb por par), dobradiças, gavetas, puxadores com foto e acessórios (trash, spice…). Também entram os desenhos técnicos com portas e sem portas, com as cotas internas. Tudo sai no idioma escolhido.",
   "en": "One sheet per project: highlighted colors (box, doors, panels, glass and aluminum), EGGER TFL 3/4\" CARB2 panels, 1 mm PVC edge, 3/4\" box with structural back, minifix assembly, Häfele Matrix UM A35 slides (full extension, soft close, 35 kg/75 lb per pair), hinges, drawers, handles with photo and accessories (trash, spice…). The technical drawings with and without doors, with internal dimensions, are included too. Everything comes out in the chosen language.",
   "es": "Una hoja por proyecto: colores destacados (caja, puertas, paneles, vidrio y aluminio), tablero EGGER TFL 3/4\" CARB2, canto PVC 1 mm, caja 3/4\" con fondo estructural, fijación minifix, correderas Häfele Matrix UM A35 (extracción total, cierre suave, 35 kg/75 lb por par), bisagras, cajones, tiradores con foto y accesorios (trash, spice…). También entran los dibujos técnicos con y sin puertas, con cotas internas. Todo sale en el idioma elegido."
  }
 },
 {
  "id": "x-imagens-gerenciar",
  "cat": "render",
  "alvo": null,
  "kw": "como vejo e apago as imagens do projeto pela central how do i see and delete the project images from the order center cómo veo y borro las imágenes del proyecto desde la central",
  "pt": "Como vejo e apago as imagens do projeto pela Central?",
  "en": "How do I see and delete the project images from the Order Center?",
  "es": "¿Cómo veo y borro las imágenes del proyecto desde la Central?",
  "resp": {
   "pt": "Clique na foto do cartão (ou use as setas) pra ver todas em tela cheia. Em Documentos ▾ › Imagens aparecem as miniaturas: clique pra abrir, ou passe o mouse e use a lixeira vermelha pra apagar (pede confirmação). As imagens de IA têm o selo IA.",
   "en": "Click the card photo (or use the arrows) to see them all in full screen. In Documents ▾ › Images you get the thumbnails: click to open, or hover and use the red trash icon to delete (it asks to confirm). AI images carry the AI tag.",
   "es": "Haz clic en la foto de la tarjeta (o usa las flechas) para verlas todas en pantalla completa. En Documentos ▾ › Imágenes aparecen las miniaturas: haz clic para abrir, o pasa el mouse y usa la papelera roja para borrar (pide confirmación). Las imágenes de IA llevan la etiqueta IA."
  }
 },
 {
  "id": "x-central-filtro-cliente",
  "cat": "pedidos",
  "alvo": null,
  "kw": "como vejo tudo de um cliente só how do i see everything for a single client cómo veo todo de un solo cliente",
  "pt": "Como vejo tudo de um cliente só?",
  "en": "How do I see everything for a single client?",
  "es": "¿Cómo veo todo de un solo cliente?",
  "resp": {
   "pt": "No topo da Central, escolha o cliente no filtro Cliente (fica depois de Vendedor). A lista mostra só os projetos e pedidos dele, e o filtro PO passa a listar só as POs desse cliente.",
   "en": "At the top of the Order Center, pick the client in the Client filter (after Salesperson). The list shows only their projects and orders, and the PO filter then lists only that client's POs.",
   "es": "Arriba en la Central, elige el cliente en el filtro Cliente (después de Vendedor). La lista muestra solo sus proyectos y pedidos, y el filtro PO pasa a listar solo las POs de ese cliente."
  }
 },
 {
  "id": "x-modulo-ima",
  "cat": "modulos",
  "alvo": "#po-proj-ima-btn",
  "kw": "ima imã encaixar encostar alinhar solto chão painel magnet snap align loose floor imán encajar alinear suelto piso",
  "pt": "Como faço um módulo ou painel solto no chão encostar e alinhar no outro?",
  "en": "How do I make a loose cabinet or panel on the floor snap and line up with another?",
  "es": "¿Cómo hago que un módulo o panel suelto en el piso se encaje y alinee con otro?",
  "resp": {
   "pt": "Com o Ímã ligado (botão Ímã na barra, ao lado do Colisão), é só arrastar perto do vizinho: a menos de uns 6 cm ele encosta lado com lado e alinha a frente, o fundo e as pontas. Funciona com outros módulos e com as paredes.",
   "en": "With the Magnet on (Magnet button on the toolbar, next to Collision), just drag it near the neighbor: within about 6 cm it touches side to side and lines up front, back and ends. It works with other cabinets and with walls.",
   "es": "Con el Imán activado (botón Imán en la barra, al lado de Colisión), solo arrástralo cerca del vecino: a menos de unos 6 cm toca lado con lado y alinea frente, fondo y puntas. Funciona con otros módulos y con las paredes."
  }
 },
 {
  "id": "x-modulo-eixo-preciso",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-tools",
  "kw": "eixo x y z mover preciso precisão devagar shift componente peça axis precise slow move part eje mover preciso lento pieza",
  "pt": "Como movo um módulo ou componente só num sentido, com precisão?",
  "en": "How do I move a cabinet or a single part in one direction only, precisely?",
  "es": "¿Cómo muevo un módulo o una pieza en un solo sentido, con precisión?",
  "resp": {
   "pt": "Segure X (largura), Y (altura) ou Z (profundidade) e arraste: ele só anda nessa linha. Pra um componente, dê 2 cliques nele antes. Segure Shift junto pra andar devagar e sem ímã; a colisão continua valendo pros módulos.",
   "en": "Hold X (width), Y (height) or Z (depth) and drag: it only moves along that line. For a single part, double-click it first. Hold Shift as well to move slowly and without the magnet; collision still applies to cabinets.",
   "es": "Mantén X (ancho), Y (alto) o Z (profundidad) y arrastra: solo se mueve en esa línea. Para una pieza, haz doble clic en ella antes. Mantén también Shift para mover despacio y sin imán; la colisión sigue valiendo para los módulos."
  }
 },
 {
  "id": "x-modulo-ima-desligar",
  "cat": "modulos",
  "alvo": "#po-proj-ima-btn",
  "kw": "desligar ima imã puxando sozinho turn off magnet pulling desactivar imán",
  "pt": "O módulo fica puxando pro vizinho sozinho. Como desligo o ímã?",
  "en": "The cabinet keeps pulling to the neighbor. How do I turn the magnet off?",
  "es": "El módulo se va solo hacia el vecino. ¿Cómo desactivo el imán?",
  "resp": {
   "pt": "Clique no botão Ímã da barra (ao lado do Colisão). Desligado, nenhum ímã puxa: nem no chão, nem na parede, nem nas setas de esticar. O portal lembra a sua escolha. Encostar no piso continua sempre ligado.",
   "en": "Click the Magnet button on the toolbar (next to Collision). When off, no magnet pulls: not on the floor, on the wall or on the stretch arrows. The portal remembers your choice. Snapping to the floor always stays on.",
   "es": "Haz clic en el botón Imán de la barra (al lado de Colisión). Desactivado, ningún imán atrae: ni en el piso, ni en la pared, ni en las flechas de estirar. El portal recuerda tu elección. Apoyar en el piso siempre queda activo."
  }
 },
 {
  "id": "x-grupo-copiar-colar",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-tools",
  "kw": "copiar colar grupo ctrl c ctrl v conjunto copy paste group set copiar pegar grupo",
  "pt": "Como copio e colo um grupo inteiro?",
  "en": "How do I copy and paste a whole group?",
  "es": "¿Cómo copio y pego un grupo entero?",
  "resp": {
   "pt": "Selecione o grupo (ou vários módulos com Ctrl+clique), aperte Ctrl+C, leve o mouse até onde quer e aperte Ctrl+V. O conjunto inteiro é colado ali, cada peça na mesma posição em relação às outras. Grupo salvo vira um grupo novo \"(cópia)\". Colando numa parede, as peças daquela parede vão pra parede nova; as outras ficam soltas no chão, no lugar certo.",
   "en": "Select the group (or several cabinets with Ctrl+click), press Ctrl+C, move the mouse where you want it and press Ctrl+V. The whole set is pasted there, each piece in the same position relative to the others. A saved group becomes a new \"(copy)\" group. Pasting on a wall sends that wall's pieces to the new wall; the rest stay loose on the floor in the right place.",
   "es": "Selecciona el grupo (o varios módulos con Ctrl+clic), presiona Ctrl+C, lleva el mouse adonde quieras y presiona Ctrl+V. El conjunto entero se pega ahí, cada pieza en la misma posición respecto a las otras. Un grupo guardado se vuelve un grupo nuevo \"(copia)\". Al pegar en una pared, las piezas de esa pared van a la pared nueva; las demás quedan sueltas en el piso, en su lugar."
  }
 },
 {
  "id": "x-grupo-esticar",
  "cat": "modulos",
  "alvo": "#po-proj-canvas-tools",
  "kw": "esticar grupo setas conjunto composição favorito redimensionar stretch group arrows resize set favorite estirar grupo flechas",
  "pt": "Como estico um grupo inteiro (ou um favorito) pelas setas?",
  "en": "How do I stretch a whole group (or a favorite) with the arrows?",
  "es": "¿Cómo estiro un grupo entero (o un favorito) con las flechas?",
  "resp": {
   "pt": "Clique no grupo pra selecionar o conjunto: aparecem setas de largura, altura e profundidade. Arraste uma seta: aquele lado anda e o oposto fica parado. As peças que esticam crescem juntas, as de medida fixa ficam iguais, e a seta para quando alguma peça chega no seu mínimo ou máximo. Funciona como uma composição de fábrica editável.",
   "en": "Click the group to select the set: width, height and depth arrows appear. Drag an arrow: that side moves and the opposite stays put. Stretchable pieces grow together, fixed-size pieces stay the same, and the arrow stops when any piece reaches its minimum or maximum. It works like an editable factory composition.",
   "es": "Haz clic en el grupo para seleccionar el conjunto: aparecen flechas de ancho, alto y profundidad. Arrastra una flecha: ese lado se mueve y el opuesto queda quieto. Las piezas que se estiran crecen juntas, las de medida fija quedan iguales, y la flecha se detiene cuando alguna pieza llega a su mínimo o máximo. Funciona como una composición de fábrica editable."
  }
 },
 {
  "id": "x-grupo-medidas",
  "cat": "modulos",
  "alvo": "#po-proj-config-panel",
  "kw": "medida grupo digitar largura altura profundidade conjunto group size type width height depth medida grupo escribir",
  "pt": "Como digito a medida de um grupo?",
  "en": "How do I type a group's size?",
  "es": "¿Cómo escribo la medida de un grupo?",
  "resp": {
   "pt": "Com o grupo selecionado, o painel da direita mostra Largura, Altura e Profundidade do conjunto, com a faixa possível embaixo de cada uma. Digite a medida (aceita fração em polegada e conta, ex.: +10) e Enter. A esquerda, a base e o fundo ficam parados. Campo cinza = nenhuma peça estica naquele sentido.",
   "en": "With the group selected, the right panel shows the set's Width, Height and Depth, with the possible range under each. Type the size (inch fractions and math like +10 work) and press Enter. The left side, bottom and back stay put. A gray field means no piece stretches in that direction.",
   "es": "Con el grupo seleccionado, el panel derecho muestra Ancho, Alto y Profundidad del conjunto, con el rango posible debajo de cada uno. Escribe la medida (acepta fracciones de pulgada y cuentas, ej.: +10) y Enter. La izquierda, la base y el fondo quedan quietos. Campo gris = ninguna pieza se estira en ese sentido."
  }
 },
 {
  "id": "x-grupo-peca-fixa",
  "cat": "modulos",
  "alvo": "#po-proj-config-panel",
  "kw": "grupo não estica peça fixa painel 19 não cresce setas não aparecem group won't stretch fixed piece no arrows grupo no estira pieza fija",
  "pt": "Por que uma parte do grupo não estica, ou o grupo não mostra setas?",
  "en": "Why does part of the group not stretch, or the group shows no arrows?",
  "es": "¿Por qué una parte del grupo no se estira, o el grupo no muestra flechas?",
  "resp": {
   "pt": "Peça com medida fixa naquele sentido (painel de 19 mm na largura, medida travada, Trash/Spice) não muda; o espaço vazio entre peças também fica igual. Se nenhuma peça estica num sentido, não há seta nele. Grupos com peças em paredes diferentes (canto) ou giradas fora de 90° não ganham setas.",
   "en": "A piece with a fixed size in that direction (a 19 mm panel across the width, a locked size, Trash/Spice) doesn't change; empty space between pieces also stays the same. If no piece stretches in a direction, there's no arrow for it. Groups with pieces on different walls (corner) or turned off 90° get no arrows.",
   "es": "Una pieza con medida fija en ese sentido (panel de 19 mm a lo ancho, medida trabada, Trash/Spice) no cambia; el espacio vacío entre piezas también queda igual. Si ninguna pieza se estira en un sentido, no hay flecha. Los grupos con piezas en paredes distintas (esquina) o giradas fuera de 90° no tienen flechas."
  }
 },
 {
  "id": "x-decor-onde",
  "cat": "modulos",
  "alvo": "#po-proj-library-search-btn",
  "kw": "decoração geladeira sofá planta tapete luminária cama mesa eletrodoméstico decoration fridge sofa plant rug lamp decoración refrigerador sofá planta",
  "pt": "Onde acho geladeira, sofá, plantas e outros itens pra decorar?",
  "en": "Where do I find a fridge, sofa, plants and other items to decorate?",
  "es": "¿Dónde encuentro refrigerador, sofá, plantas y otros objetos para decorar?",
  "resp": {
   "pt": "Em + Módulo, na família Decoration: abas Appliances, Bathroom, Laundry, Living Room, Dining, Bedroom, Office, Rugs, Lighting, Accessories e Plants. Arraste pro ambiente e estique pelas setas como qualquer módulo.",
   "en": "In + Cabinet, in the Decoration family: tabs Appliances, Bathroom, Laundry, Living Room, Dining, Bedroom, Office, Rugs, Lighting, Accessories and Plants. Drag it into the room and stretch it with the arrows like any cabinet.",
   "es": "En + Módulo, en la familia Decoration: pestañas Appliances, Bathroom, Laundry, Living Room, Dining, Bedroom, Office, Rugs, Lighting, Accessories y Plants. Arrástralo al ambiente y estíralo con las flechas como cualquier módulo."
  }
 },
 {
  "id": "x-decor-cor",
  "cat": "cores",
  "alvo": "#po-proj-config-panel",
  "kw": "cor geladeira inox preto branco tecido sofá bege cinza decoração appliance color stainless black white fabric color electrodoméstico inox negro tela",
  "pt": "Como troco a cor de um eletrodoméstico ou do tecido do sofá?",
  "en": "How do I change an appliance's color or the sofa fabric?",
  "es": "¿Cómo cambio el color de un electrodoméstico o la tela del sofá?",
  "resp": {
   "pt": "Selecione o item e escolha a cor no painel da direita, como num módulo: eletrodomésticos em Inox, Preto Fosco ou Branco; sofás, poltronas, almofadas e tapetes em tecido bege ou cinza.",
   "en": "Select the item and pick the color in the right panel, like a cabinet: appliances in Stainless, Matte Black or White; sofas, armchairs, cushions and rugs in beige or gray fabric.",
   "es": "Selecciona el objeto y elige el color en el panel derecho, como en un módulo: electrodomésticos en Inox, Negro mate o Blanco; sofás, sillones, cojines y alfombras en tela beige o gris."
  }
 },
 {
  "id": "x-decor-pedido",
  "cat": "pedidos",
  "alvo": null,
  "kw": "decoração entra no pedido orçamento proposta plano técnico decoration order quote decoración pedido presupuesto",
  "pt": "A decoração entra no pedido ou no orçamento?",
  "en": "Does decoration go into the order or the quote?",
  "es": "¿La decoración entra en el pedido o el presupuesto?",
  "resp": {
   "pt": "Não. Itens de decoração aparecem só no 3D e nas fotos/renders. Não entram no pedido, no orçamento, na proposta nem no plano técnico.",
   "en": "No. Decoration items only show in 3D and in photos/renders. They don't go into the order, quote, proposal or technical plan.",
   "es": "No. Los objetos de decoración solo aparecen en el 3D y en las fotos/renders. No entran en el pedido, el presupuesto, la propuesta ni el plano técnico."
  }
 },
 {
  "id": "x-render-ia-mudanca",
  "cat": "render",
  "alvo": "#po-proj-render-ia-btn",
  "kw": "render ia mudança refazer pedir alteração ai render change redo render ia cambio rehacer",
  "pt": "Como peço uma mudança no render com IA?",
  "en": "How do I ask for a change in the AI render?",
  "es": "¿Cómo pido un cambio en el render con IA?",
  "resp": {
   "pt": "Depois que a imagem da IA aparece, escreva na caixa o que quer mudar (ex.: \"piso de madeira clara\", \"tira a planta\") e clique em Refazer com a mudança. A IA mexe só naquilo e mantém os móveis. Gerar de novo refaz do zero.",
   "en": "Once the AI image shows up, type what you want to change in the box (e.g. \"light wood floor\", \"remove the plant\") and click Redo with the change. The AI changes only that and keeps the cabinets. Generate again starts over.",
   "es": "Cuando aparece la imagen de la IA, escribe en la caja lo que quieres cambiar (ej.: \"piso de madera clara\", \"quita la planta\") y haz clic en Rehacer con el cambio. La IA cambia solo eso y mantiene los muebles. Generar de nuevo empieza desde cero."
  }
 },
 {
  "id": "x-bancada-backsplash-setas",
  "cat": "construtor",
  "alvo": "#po-proj-countertop-btn",
  "kw": "backsplash espelho bancada esticar altura setas countertop backsplash stretch height encimera salpicadero estirar",
  "pt": "Como estico o backsplash ou mudo a altura dele?",
  "en": "How do I stretch the backsplash or change its height?",
  "es": "¿Cómo estiro el backsplash o cambio su altura?",
  "resp": {
   "pt": "O backsplash acompanha sempre a largura da pedra. Clique na pedra no 3D: além das setas da bancada aparecem setas no backsplash — as das pontas esticam a pedra e a de cima muda a altura (vale pro projeto todo).",
   "en": "The backsplash always follows the stone width. Click the stone in 3D: besides the countertop arrows, arrows show on the backsplash — the end ones stretch the stone and the top one changes the height (for the whole project).",
   "es": "El backsplash sigue siempre el ancho de la piedra. Haz clic en la piedra en el 3D: además de las flechas de la encimera aparecen flechas en el backsplash — las de las puntas estiran la piedra y la de arriba cambia la altura (vale para todo el proyecto)."
  }
 },
 {
  "id": "x-construtor-plywood-porta",
  "cat": "construtor",
  "alvo": null,
  "kw": "plywood porta cresceu folga caixa trocar cor egger door grew gap plywood puerta creció holgura",
  "pt": "Se eu trocar a caixa pra plywood, a porta muda?",
  "en": "If I switch the box to plywood, does the door change?",
  "es": "¿Si cambio la caja a plywood, cambia la puerta?",
  "resp": {
   "pt": "Não. A chapa de plywood (18 mm) é mais fina que a EGGER (19,5 mm), mas a porta e as frentes de gaveta mantêm as mesmas folgas entre si e com as bordas.",
   "en": "No. Plywood (18 mm) is thinner than EGGER (19.5 mm), but the door and drawer fronts keep the same gaps between them and to the edges.",
   "es": "No. El plywood (18 mm) es más delgado que el EGGER (19,5 mm), pero la puerta y los frentes de cajón mantienen las mismas holguras entre sí y con los bordes."
  }
 },
 {
  "id": "x-pedidos-proposta-pasta",
  "cat": "pedidos",
  "alvo": null,
  "kw": "proposta pasta toda de uma vez todos os projetos cliente inteiro varios ambientes folder proposal all projects at once whole client propuesta carpeta todos los proyectos",
  "pt": "Como gero a proposta da pasta de um cliente toda de uma vez?",
  "en": "How do I make one proposal for a client's whole folder at once?",
  "es": "¿Cómo genero la propuesta de toda la carpeta de un cliente de una vez?",
  "resp": {
   "pt": "Na Central de Pedidos, na linha da pasta do cliente, clique no ⋯ (à direita) › Proposta do cliente. Abre uma janela só com todos os projetos em construção da pasta: confira o valor sugerido de cada um (ou digite um valor manual), os dados do cliente, o vendedor, o idioma e a validade. Depois clique em Gerar proposta (PDF) pra baixar um PDF único com todos os ambientes, ou em Enviar pro cliente pra criar o link de aprovação (copiar, WhatsApp ou e-mail). Projeto já enviado pra fábrica fica de fora.",
   "en": "In the Order Center, on the client's folder row, click ⋯ (on the right) › Client proposal. One window opens with every in-design project of the folder: check each suggested price (or type a manual one), the client details, salesperson, language and validity. Then click Generate proposal (PDF) to download one PDF with all rooms, or Send to client to create the approval link (copy, WhatsApp or email). Projects already sent to the factory are left out.",
   "es": "En la Central de Pedidos, en la fila de la carpeta del cliente, haz clic en ⋯ (a la derecha) › Propuesta del cliente. Se abre una sola ventana con todos los proyectos en diseño de la carpeta: revisa el precio sugerido de cada uno (o escribe uno manual), los datos del cliente, el vendedor, el idioma y la validez. Luego haz clic en Generar propuesta (PDF) para descargar un solo PDF con todos los ambientes, o en Enviar al cliente para crear el enlace de aprobación (copiar, WhatsApp o correo). Los proyectos ya enviados a la fábrica quedan fuera."
  }
 }
];
