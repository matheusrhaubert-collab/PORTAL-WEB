// ============================================================================
// portal-87 — BUSCA NA JANELA "+ MÓDULO" (2026-12-28)
// Matt: "quero um lugar pra digitar o que estou buscando, tipo agora quero uma
// sink... buscar nas 3 línguas, independente da língua selecionada."
//
// Campo no topo da janela. Procura no catálogo INTEIRO (não só na aba aberta),
// por nome, referência (B24, SB36…) e categoria. "sink", "pia" e "fregadero"
// dão o mesmo resultado, em qualquer idioma da tela, com ou sem acento.
//
// COMO FUNCIONA: o nome do módulo está em inglês (alguns em português). Cada
// linha do DIC diz: se o nome tem uma das palavras da ESQUERDA, o módulo também
// atende pelas palavras da DIREITA (pt + es + apelidos em inglês).
// ITEM NOVO NO CATÁLOGO: se o nome trouxer palavra que não está no DIC, some
// uma linha aqui — sem isso ele só é achado pelo nome como foi cadastrado.
//   - expressão ganha da palavra solta ("coffee table" não vira café);
//   - "!" no começo = só móvel, não vale pra decoração (wall = aéreo).
//
// Embrulha renderProjectSearchModalGrid por cima do portal-39 (favoritos) e do
// portal-83 (composições): tem que carregar DEPOIS deles.
// Bancada: node scripts/tests/teste-busca-biblioteca.js
// ============================================================================
(function () {
  const DIC = `
sink, pia > sink pia cuba lavatorio lavabo fregadero lavamanos lavaplatos tarja basin
curved end, curved > curved rounded round curva curvo arredondado redondo redondeado tampa lateral cover panel ponta ilha
farm sink, farmhouse sink, farm pia > farm farmhouse apron sink pia cuba fazenda avental fregadero granja lavaplatos
sink base, base sink, base de pia > sink pia cuba base balcao gabinete fregadero lavaplatos mueble bajo
faucet, torneira > faucet tap torneira misturador grifo llave mezcladora
toilet > toilet privada vaso sanitario bacia inodoro retrete wc
toilet paper, toilet paper holder > toilet paper papel higienico papeleira porta rollo portarrollos
shower > shower box chuveiro ducha banho regadera
bathtub > bathtub tub banheira banera tina
towel > towel toalha toalla
towel bar > towel toalha toalheiro toalla toallero barra
paper towel, paper towel holder > paper towel papel toalha porta rolo toalla cocina portarrollos
hamper, laundry hamper > hamper laundry cesto roupa suja ropa sucia canasto
bathrobe > bathrobe robe roupao bata albornoz
mirror > mirror espelho espejo
bathroom > bathroom banheiro lavabo bano
refrigerator, fridge, geladeira > refrigerator fridge geladeira refrigerador freezer nevera heladera frigorifico
mini fridge > mini fridge refrigerator frigobar geladeira minibar nevera heladera
range, stove, fogao > range stove fogao stovetop estufa cocina
range hood, hood, coifa > range hood coifa exaustor depurador campana extractor
cooktop, gas cooktop, stove cabinet and cooktop > cooktop stove fogao mesa placa parrilla estufa hornilla
wall oven, oven, forno > oven forno horno
microwave, micro ondas, microondas > microwave microondas micro ondas
dishwasher, lava loucas > dishwasher lavaloucas lava loucas lavavajillas lavaplatos
washer, maquina de lavar > washer washing machine maquina lavar lavadora lava roupas
dryer > dryer secadora secar
lava e seca > washer dryer lavadora secadora
wine cooler > wine cooler adega vinho climatizada vinoteca cava vino
beverage cooler > beverage cooler cervejeira frigobar bebidas nevera enfriador
beverage > beverage bebidas
wine rack > wine rack adega garrafeira vinho botellero vino
wine > wine vinho vino
wine glass > wine glass taca vinho copa vino
champagne flute > champagne flute taca copa
coffee machine, espresso machine > coffee espresso machine maquina cafeteira cafe cafetera
toaster > toaster torradeira tostadora tostador
blender > blender liquidificador licuadora
stand mixer > mixer batedeira planetaria batidora
kettle > kettle chaleira tetera hervidor
air fryer > air fryer airfryer fritadeira freidora aire
trash can, trash, lixeira > trash garbage bin waste can lixeira lixo basurero basura bote cesto
spice, spice rack, tempero > spice rack tempero temperos especias especiero condimento
spice jar > spice jar tempero pote especias frasco
dutch oven > dutch oven pot panela ferro olla
frying pan > frying pan skillet frigideira panela sarten
cookware > cookware pot pan panela panelas olla ollas
knife > knife faca facas cuchillo
cutting board > cutting board tabua corte tabla cortar
cheese > cheese queijo queso
canister, jar, airtight container > canister jar container pote vidro frasco recipiente tarro
jar candle > jar candle vela pote
utensil > utensil utensilio utensilios talheres
dish rack > dish rack escorredor louca escurridor platos
cake stand > cake stand boleira bolo pastelera pastel tarta
fruit bowl > fruit bowl fruteira fruta frutas frutero
lemon > lemon limao limon
bowl > bowl tigela cumbuca tazon cuenco
bread > bread pao pan
breakfast > breakfast cafe manha desayuno
tray > tray bandeja charola
letter tray > letter tray bandeja papel documentos
mug, cup, tea cup > mug cup caneca xicara copo taza
plate, platter, dinnerware > plate dish prato pratos louca plato platos vajilla
drinking glass > drinking glass copo copos vaso vasos
glass, vidro > glass vidro vidrio cristal
cookbook > cookbook livro receita recetas
canned good, snack bin, boxed good > food mantimentos comida lata latas alimentos despensa
oil > oil azeite oleo aceite
vinegar > vinegar vinagre
pantry > pantry despensa paneleiro mantimentos alacena
kitchen > kitchen cozinha cocina
sofa > sofa couch sofa sillon loveseat
sofa corner, sofa design corner > sofa couch corner sectional canto esquina
armchair, recliner > armchair recliner poltrona sillon butaca reclinavel reclinable
chaise > chaise lounge espreguicadeira divan
daybed > daybed divan cama
ottoman, pouf > ottoman pouf pufe puff puf banqueta escabel
bean bag > bean bag pufe puff
coffee table > coffee center table mesa centro mesita
side table > side end table mesa lateral canto apoio mesita auxiliar
console > console aparador consola
table > table mesa
dining table > dining table mesa jantar comedor
dining chair, chair > chair cadeira silla
office chair, executive leather chair, ergonomic mesh chair > office chair cadeira escritorio silla oficina
gaming chair > gaming chair cadeira gamer silla
bar stool, stool > stool bar banqueta banco taburete
bench > bench banco banca banqueta
bed bench > bed bench banco recamier cama banca pie
dining > dining jantar comedor
dining set > dining table set mesa jantar comedor
christmas dining set > christmas dining table set mesa jantar comedor natal navidad
dinner, place setting, table setting, island setting > table setting mesa posta puesta platos pratos
bed, cama box > bed cama
bunk bed > bunk bed beliche cama litera
pet bed > pet bed cama caminha cachorro perro gato mascota
crib > crib berco cuna
nightstand > nightstand night bedside criado mudo mesa cabeceira mesita noche buro velador
dresser > dresser comoda chest gaveteiro
makeup vanity > makeup vanity penteadeira maquiagem tocador maquillaje
bedroom > bedroom quarto dormitorio recamara habitacion
pillow, travesseiro > pillow cushion almofada travesseiro cojin almohada
cushion > cushion almofada cojin
blanket > blanket throw manta cobertor cobija
tv, gallery tv > tv television televisao televisor televisor tele
tv stand > tv stand television rack movel televisao mueble
tv wall panel, tv slat wall panel > tv panel painel televisao ripado televisor
soundbar, speaker, subwoofer, home theater > soundbar speaker sound som caixa altofalante barra sonido bocina parlante altavoz
headphone > headphone fone ouvido auriculares audifonos
fireplace > fireplace lareira chimenea
bookcase > bookcase bookshelf shelf estante livreiro librero estanteria biblioteca
bookend > bookend aparador livros sujetalibros
bookshelf speaker > bookshelf speaker caixa som altavoz bocina
book, spell book > book livro livros libro libros
piano > piano
guitar > guitar violao guitarra
desk > desk escrivaninha mesa escritorio escritorio
desk lamp, bankers lamp > desk lamp luminaria abajur mesa lampara escritorio
desk mat, leather desk mat > desk mat tapete mesa alfombrilla
office > office escritorio oficina
monitor > monitor tela pantalla
laptop > laptop notebook computador portatil computadora
computer, desktop tower > computer pc computador computadora ordenador
keyboard > keyboard teclado
printer > printer impressora impresora
tablet > tablet
phone > phone celular telefone telefono movil
charger, charging station > charger carregador cargador
power strip > power strip regua filtro linha extensao regleta multicontacto
router > router roteador modem
projector > projector projetor tela proyector pantalla
file cabinet > file cabinet arquivo gaveteiro archivero archivador
whiteboard > whiteboard quadro lousa branco pizarra
cork board > cork board quadro cortica corcho
map > map mapa
certificate > certificate certificado diploma
calendar > calendar calendario
trophy > trophy trofeu trofeo
safe > safe cofre caja fuerte
organizer > organizer organizador
floor lamp > floor lamp luminaria abajur piso chao coluna lampara pie
table lamp, lamp > lamp light abajur luminaria luz lampara
wall lamp > wall lamp sconce arandela luminaria lampara pared aplique
ceiling lamp > ceiling lamp light lustre plafon luminaria teto lampara techo
ceiling fan > ceiling fan ventilador teto techo
pendant, globe pendant > pendant pendente lustre luminaria lampara colgante
chandelier > chandelier lustre candelabro lampara arana
lighting > lighting light iluminacao luminaria luz iluminacion lampara
rug, runner > rug carpet tapete passadeira alfombra
doormat, bath mat > mat rug tapete capacho tapetinho alfombra felpudo
curtain > curtain drapes cortina
roman shade, roller shade > shade blind persiana cortina rolo romana estor
blind, shutter > blind shutter persiana veneziana
window, janela > window janela ventana
door, porta > door porta puerta
picture frame > picture photo frame porta retrato quadro moldura marco foto portarretrato
picture ledge > picture ledge prateleira quadros repisa cuadros
art, wall art, canvas, large canvas, canva, gallery wall, triptych > art wall picture painting quadro quadros arte cuadro cuadros
jersey, t shirt > jersey shirt camisa camiseta quadro cuadro
macrame > macrame
wall sculpture, sculpture > sculpture escultura estatua
neon sign > neon sign letreiro placa letrero luz
wall clock, table clock, clock > clock relogio reloj
watch box > watch box relogio caixa reloj caja
basket, storage basket, blanket basket, bread basket > basket cesto cesta canasta canasto
vase > vase vaso jarro florero jarron flor
hourglass > hourglass ampulheta reloj arena
globe > globe globo
umbrella > umbrella guarda chuva paraguas
magazine > magazine revista revisteiro revistero
suitcase, trunk > suitcase trunk mala bau maleta baul
bicycle > bicycle bike bicicleta bici
decorative > decorative decor decorativo decoracao enfeite adorno decoracion
decoration, decor > decoration decor decoracao decoracion enfeite adorno
accessory, accessorie > accessories acessorios accesorios
appliance > appliances eletrodomestico eletrodomesticos eletros electrodomestico electrodomesticos
laundry > laundry lavanderia lavanderia
living room > living room sala estar
electronic > electronics eletronicos electronica
candle, votive, candlestick, candelabra, hurricane candle > candle vela velas castical candelabro candelero
lantern > lantern lanterna linterna farol
diffuser, reed diffuser > diffuser difusor aromatizador
box, storage box, decorative box, crate > box caixa caixote caja
jewelry > jewelry joia joias porta joyas joyero
gift > gift presente presentes regalo
fabric bin, fabric box > fabric bin box cesto caixa organizador tecido caja tela
plant, monstera, fern, bamboo, bonsai, palm, eucalyptus, succulent, boxwood, herb, vertical garden, olive tree, banana tree > plant planta plantas folhagem vaso verde matera maceta
cactus > cactus cacto plant planta
rose, tulip, orchid, hydrangea, lavender, flower, bird of paradise, pampa > flower plant flor flores planta arranjo
tree > tree arvore arbol
potted plant, small plant, snake plant > plant pot planta vaso maceta matera
christma > christmas natal navidad xmas
christma tree, pine tree > christmas tree arvore pinheiro natal arbol pino navidad
stocking > stocking meia bota
snowman > snowman boneco neve muneco nieve
wreath > wreath guirlanda corona
cat > cat gato pet mascota
dog, small dog > dog cachorro cao perro pet mascota
dog house > dog house casinha cachorro casa perro
bunny > bunny rabbit coelho conejo
bird cage > bird cage gaiola passaro jaula pajaro
aquarium > aquarium fish tank aquario peixe acuario pez
pet > pet animal cachorro gato perro mascota
kid > kids children crianca infantil nino ninos
teddy bear > teddy bear urso pelucia oso peluche
toy > toy brinquedo juguete
teepee > teepee tent cabana tenda barraca tienda
game, console with game, game console, gaming, arcade, handheld console, controller > game videogame jogo jogos gamer juego consola
pool table > pool billiard table sinuca bilhar mesa billar
foosball > foosball pebolim toto futbolin futbolito mesa
dartboard > dartboard darts dardo dardos alvo diana
brick, figure > toy lego blocos bloco boneco colecao brinquedo figura juguete coleccion
dish > dish dishes louca prato plato vajilla
collectible > collectibles colecao colecionaveis coleccion
car > car carro coche auto
shirt, blouse, sweater, hanging clothe, folded t shirt > shirt clothes roupa roupas camisa blusa ropa
dress > dress vestido roupa ropa
suit > suit terno traje roupa ropa
coat > coat casaco abrigo roupa ropa
pant, jean > pants jeans calca pantalon roupa ropa
clothe, clothing > clothes roupa roupas ropa
clothing rack > clothing rack arara roupa perchero ropa
shoe, sneaker, dress shoe, high heel, ankle boot, tall boot, sandal, slipper > shoe shoes sapato sapatos calcado tenis bota sandalia chinelo salto zapato zapatos calzado
shoe cabinet > shoe cabinet sapateira sapato zapatera zapato
bag, handbag > bag purse bolsa bolso cartera
hat > hat chapeu bone sombrero gorra
belt > belt cinto cinturon
sock > sock meia meias calcetin
base, sink base cabinet > base balcao inferior bajo gabinete
! wall, upper > wall upper aereo superior suspenso alacena alto parede pared
wall > wall parede pared
wall shelf > wall shelf prateleira estante repisa pared
shelf, shelve, prateleira > shelf shelves prateleira prateleiras estante repisa entrepano
slanted > slanted inclinada inclinado
! tall, tower, torre > tall tower torre alto columna coluna paneleiro
drawer, gaveta > drawer gaveta gavetas gaveteiro cajon cajones gaveton
cabinet > cabinet armario gabinete movel modulo mueble
display cabinet > display cabinet cristaleira vitrine vitrina
corner, canto > corner canto esquina rincon
blind corner > blind corner canto cego esquina ciega
lazy susan > lazy susan canto giratorio esquina giratoria
filler > filler acabamento fechamento enchimento relleno
panel, painel, cover > panel painel tamponamento lateral costado
filler 4 1/2 > filler toekick toe kick rodape zocalo acabamento fechamento enchimento relleno
toe, toe kick, toekick > toekick toe kick rodape zocalo
niche, nicho > niche nicho hueco
open > open aberto aberta abierto
custom > custom sob medida personalizado
lift up, lift > lift basculante elevable abatible
vanity > vanity gabinete banheiro banho mueble bano tocador
floating > floating suspenso flutuante flotante
knee > knee joelho
linen > linen toalha roupa cama blancos
closet > closet armario roupeiro vestidor
wardrobe, guarda roupa > wardrobe closet guarda roupa roupeiro armario ropero placard
hanging, double hanging, long hanging, cabide > hanging rod hanger cabide cabideiro colgador colgar perchero
island > island ilha isla
divider, divisoria, divider panel > divider divisoria division separador
stretcher > stretcher travessa travesano
back > back fundo fondo
bottom > bottom base inferior fundo
leg, plastic feet, feet > leg feet pe pes pata patas
gola > gola handleless cava puxador perfil gola
trash pull out > trash garbage pull out lixeira lixo basurero basura extraible
pull out > pullout pull out extraivel deslizante extraible
wood > wood madeira madera
leather > leather couro cuero piel
marble > marble marmore marmol
stone > stone pedra piedra
round > round redondo redonda
square > square quadrado quadrada cuadrado cuadrada
modern > modern moderno moderna
large > large grande
small > small pequeno pequena
stacked > stacked empilhado apilado
turntable > turntable vitrola toca discos vinil tocadiscos
radio > radio
nutcracker > nutcracker quebra nozes natal cascanueces navidad
racing wheel > racing wheel volante jogo gamer
headset > headset oculos gafas jogo
helmet > helmet capacete casco
ship, spaceship > ship nave
crystal ball > crystal ball bola cristal
potion > potion pocao pocion
cauldron > cauldron caldeirao caldero
staff > staff cajado baston
solar system > solar system sistema planetas
right, dir > right direita derecha
left, esq > left esquerda izquierda
`;

  const TXT = {
    pt: { ph: 'Buscar: pia, sink, fregadero, SB36…', n: '{{n}} resultados em todas as abas', n1: '1 resultado em todas as abas', zero: 'Nada encontrado para “{{q}}”. Tente outra palavra, em português, inglês ou espanhol.', perto: 'Nada com “{{q}}”. Mostrando os nomes mais parecidos:', mais: 'Mostrar mais {{n}}', limpar: 'Limpar busca', outros: 'Outros' },
    en: { ph: 'Search: sink, faucet, sofa, SB36…', n: '{{n}} results across all tabs', n1: '1 result across all tabs', zero: 'Nothing found for “{{q}}”. Try another word in English, Portuguese or Spanish.', perto: 'Nothing for “{{q}}”. Showing the closest names:', mais: 'Show {{n}} more', limpar: 'Clear search', outros: 'Other' },
    es: { ph: 'Buscar: fregadero, grifo, sofá, SB36…', n: '{{n}} resultados en todas las pestañas', n1: '1 resultado en todas las pestañas', zero: 'No se encontró nada para “{{q}}”. Pruebe otra palabra en español, inglés o portugués.', perto: 'Nada con “{{q}}”. Mostrando los nombres más parecidos:', mais: 'Mostrar {{n}} más', limpar: 'Limpiar búsqueda', outros: 'Otros' }
  };
  const T = (k, o) => {
    let l = 'en';
    try { l = String(I18n.getLanguage() || 'en').slice(0, 2); } catch (e) { /* en */ }
    let s = (TXT[l] || TXT.en)[k];
    Object.keys(o || {}).forEach((x) => { s = s.split('{{' + x + '}}').join(o[x]); });
    return s;
  };

  // ---------------- palavras ----------------
  const SOLTAS = new Set(['de', 'da', 'do', 'das', 'dos', 'del', 'la', 'el', 'los', 'las', 'com', 'con', 'with', 'para', 'pra', 'for', 'the', 'of', 'and', 'e', 'y', 'a', 'o', 'um', 'uma', 'un', 'una', 'em', 'en', 'in']);
  // plural → singular, igual dos dois lados (não precisa ser português certo, só constante)
  function raiz(w) {
    if (w.length > 4 && /oes$/.test(w)) return w.slice(0, -3) + 'ao';
    if (w.length > 4 && /eis$/.test(w)) return w.slice(0, -3) + 'el';
    if (w.length > 4 && /(ss|x|sh|ch)es$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /[^s]s$/.test(w)) return w.slice(0, -1);
    return w;
  }
  const limpa = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const palavras = (s) => limpa(s).split(/[^a-z0-9]+/).filter(Boolean).map(raiz);

  const REGRAS = new Map(); // "coffee table" -> [{ palavras, soMovel }]
  let MAIOR = 1;
  DIC.split('\n').forEach((ln) => {
    if (!ln.includes('>')) return;
    const soMovel = ln.trim().startsWith('!');
    const [esq, dir] = ln.replace('!', '').split('>');
    const exp = palavras(dir);
    esq.split(',').forEach((t) => {
      const p = palavras(t);
      if (!p.length) return;
      MAIOR = Math.max(MAIOR, p.length);
      const k = p.join(' ');
      if (!REGRAS.has(k)) REGRAS.set(k, []);
      REGRAS.get(k).push({ exp, soMovel });
    });
  });

  function expande(texto, decor) {
    const p = palavras(texto), out = new Set(p);
    for (let i = 0; i < p.length;) {
      let anda = 1;
      for (let n = Math.min(MAIOR, p.length - i); n > 0; n--) {
        const rs = (REGRAS.get(p.slice(i, i + n).join(' ')) || []).filter((r) => !(r.soMovel && decor));
        if (!rs.length) continue;
        rs.forEach((r) => r.exp.forEach((w) => out.add(w)));
        anda = n; break;
      }
      i += anda;
    }
    return out;
  }

  // ---------------- índice ----------------
  const lista = () => (typeof projectLibraryModules === 'function' ? projectLibraryModules() : []);
  let indice = new Map(), assinatura = '';
  let catalogo = null;
  function fichas() {
    const mods = lista();
    const sig = [mods.length, familiesCacheList.length, categoriesCacheList.length, subcategoriesCacheList.length, Object.keys(moduleSkuPresetsByModuleId || {}).length].join('|');
    if (sig !== assinatura || catalogo !== allModules) { indice = new Map(); assinatura = sig; catalogo = allModules; }
    const nomeDe = (arr, id) => ((arr || []).find((x) => x.id === id) || {}).name || '';
    return mods.map((m) => {
      let f = indice.get(m.id);
      if (!f) {
        const decor = !!m.is_decoration;
        const cat = nomeDe(categoriesCacheList, m.category_id);
        const nome = expande(m.name, decor);
        ((moduleSkuPresetsByModuleId || {})[m.id] || []).forEach((s) => palavras(s.reference).forEach((w) => nome.add(w)));
        const aba = new Set();
        [cat, nomeDe(subcategoriesCacheList, m.subcategory_id), nomeDe(familiesCacheList, m.family_id)]
          .forEach((s) => expande(s, decor).forEach((w) => aba.add(w)));
        // aba de dois assuntos ("Windows & Doors"): só conta se nada bater pelo nome
        f = { m, nome: [...nome], nomeSet: nome, aba: [...aba], mista: /&/.test(cat) };
        indice.set(m.id, f);
      }
      return f;
    });
  }

  // 3 = palavra inteira do nome · 2 = começo de palavra do nome · 1 = só pela aba · 0 = não bate
  function nota(f, q) {
    const curta = q.length > 5 && q.endsWith('e') ? q.slice(0, -1) : q; // refrigeradore(s)
    if (f.nomeSet.has(q) || f.nomeSet.has(curta)) return 3;
    if (f.nome.some((w) => w.startsWith(curta))) return 2;
    if (f.aba.some((w) => w === q || (q.length > 2 && w.startsWith(curta)))) return 1;
    return 0;
  }
  // uma letra errada, faltando, sobrando ou trocada de lugar
  function parecida(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    const ra = a.slice(i), rb = b.slice(i);
    return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1)
      || (ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
  }

  function procura(texto) {
    let qs = palavras(texto);
    const uteis = qs.filter((w) => !SOLTAS.has(w));
    if (uteis.length) qs = uteis;
    if (!qs.length) return { itens: [], perto: false };
    const fs = fichas();
    let r = fs.map((f) => ({ f, n: Math.min(...qs.map((q) => nota(f, q))) })).filter((x) => x.n > 0);
    let perto = false;
    if (!r.length) {
      r = fs.filter((f) => qs.every((q) => nota(f, q) || (q.length > 3 && f.nome.some((w) => w.length > 3 && parecida(q, w))))).map((f) => ({ f, n: 2 }));
      perto = r.length > 0;
    }
    if (r.some((x) => x.n > 1)) r = r.filter((x) => x.n > 1 || !x.f.mista);
    // "pia" não precisa trazer "piano" quando já achou pia de verdade
    if (r.some((x) => x.n === 3) && qs.every((q) => q.length > 1 && q.length <= 3)) r = r.filter((x) => x.n !== 2);
    return { itens: r.map((x) => ({ m: x.f.m, n: x.n })), perto };
  }
  window.LegnoBusca = { procura: (t) => procura(t).itens.map((x) => x.m) };

  // ---------------- tela ----------------
  const modal = document.getElementById('po-proj-search-modal');
  const cartao = modal && modal.querySelector('.po-proj-search-modal-card');
  const filtros = modal && modal.querySelector('.po-proj-search-modal-filters');
  if (!cartao || !filtros || typeof renderProjectSearchModalGrid !== 'function' || typeof projectSearchModalCard !== 'function') return;

  const LOTE = 160;
  let q = '', limite = LOTE;
  const caixa = document.createElement('div');
  caixa.id = 'lb-busca';
  caixa.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></svg>'
    + '<input type="text" id="lb-q" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"/>'
    + '<button type="button" id="lb-x" hidden>&times;</button>';
  cartao.insertBefore(caixa, filtros);
  const inp = caixa.querySelector('#lb-q'), x = caixa.querySelector('#lb-x');
  function textos() {
    inp.placeholder = T('ph'); inp.setAttribute('aria-label', T('ph'));
    x.title = T('limpar'); x.setAttribute('aria-label', T('limpar'));
  }
  textos();
  document.addEventListener('po:lang-changed', textos);

  function poe(v) {
    q = v; limite = LOTE;
    x.hidden = !v;
    filtros.classList.toggle('lb-on', !!v.trim());
  }
  function limpaBusca() { inp.value = ''; poe(''); }

  const gradeDasAbas = renderProjectSearchModalGrid;
  // eslint-disable-next-line no-global-assign
  renderProjectSearchModalGrid = function () {
    if (!q.trim()) return gradeDasAbas.apply(this, arguments);
    const grid = document.getElementById('po-proj-search-modal-grid');
    if (!grid) return undefined;
    grid.innerHTML = '';
    const linha = (cls, txt) => { const d = document.createElement('div'); d.className = cls; d.textContent = txt; grid.appendChild(d); return d; };
    if (!modulesCatalogLoaded) { linha('po-proj-library-empty', modulesEmptyText()); return undefined; }
    const { itens, perto } = procura(q);
    if (!itens.length) { linha('po-proj-library-empty', T('zero', { q: q.trim() })); return undefined; }
    linha('lb-total', perto ? T('perto', { q: q.trim() }) : T(itens.length === 1 ? 'n1' : 'n', { n: itens.length }));

    // um bloco por família: quem bate melhor primeiro; no empate, a aba aberta
    const blocos = new Map();
    itens.forEach((i) => {
      const id = i.m.family_id || '';
      if (!blocos.has(id)) blocos.set(id, { id, melhor: 0, itens: [] });
      const b = blocos.get(id); b.itens.push(i); b.melhor = Math.max(b.melhor, i.n);
    });
    const pos = (id) => { const k = familiesCacheList.findIndex((f) => f.id === id); return k < 0 ? 999 : k; };
    const ordem = [...blocos.values()].sort((a, b) => (b.melhor - a.melhor)
      || ((b.id === projSearchModalFamilyId) - (a.id === projSearchModalFamilyId)) || (pos(a.id) - pos(b.id)));
    const unit = (document.getElementById('po-unit-select') || {}).value || 'mm';
    let cabe = limite;
    ordem.forEach((b) => {
      if (cabe <= 0) return;
      linha('lb-fam', ((familiesCacheList.find((f) => f.id === b.id) || {}).name || T('outros')) + ' (' + b.itens.length + ')');
      b.itens.sort((a, c) => c.n - a.n).slice(0, cabe).forEach((i) => {
        const card = projectSearchModalCard(i.m, unit);
        const img = card.querySelector('img'); if (img) img.loading = 'lazy';
        grid.appendChild(card);
      });
      cabe -= b.itens.length;
    });
    if (itens.length > limite) {
      const m = document.createElement('button');
      m.type = 'button'; m.className = 'lb-mais'; m.textContent = T('mais', { n: itens.length - limite });
      m.addEventListener('click', () => { const y = grid.scrollTop; limite = itens.length; renderProjectSearchModalGrid(); grid.scrollTop = y; });
      grid.appendChild(m);
    }
    return undefined;
  };

  let espera = 0;
  inp.addEventListener('input', () => {
    poe(inp.value);
    clearTimeout(espera);
    espera = setTimeout(() => {
      renderProjectSearchModalGrid();
      const g = document.getElementById('po-proj-search-modal-grid'); if (g) g.scrollTop = 0;
    }, 120);
  });
  // tecla digitada aqui não pode virar atalho do projeto (Delete, setas, Ctrl+Z…)
  inp.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      if (!q) return; // sem busca: Esc fecha a janela, como sempre
      ev.preventDefault(); limpaBusca(); renderProjectSearchModalGrid();
    }
    ev.stopPropagation();
  });
  x.addEventListener('click', () => { limpaBusca(); renderProjectSearchModalGrid(); inp.focus(); });
  // clicar numa aba sai da busca (captura: antes do clique da própria aba)
  filtros.addEventListener('click', (ev) => { if (q && ev.target.closest('.po-tab-pill')) { clearTimeout(espera); limpaBusca(); } }, true);
  // fechou = busca zerada; abriu = cursor já no campo (menos em tela de toque, pra não subir o teclado)
  let aberto = false;
  new MutationObserver(() => {
    const on = modal.classList.contains('open');
    if (on === aberto) return;
    aberto = on;
    if (!on) { clearTimeout(espera); limpaBusca(); inp.blur(); return; }
    if (window.matchMedia && matchMedia('(pointer: fine)').matches) inp.focus();
  }).observe(modal, { attributes: true, attributeFilter: ['class'] });

  const st = document.createElement('style');
  st.textContent = `
  #lb-busca { position: absolute; top: 18px; left: 50%; transform: translateX(-50%); width: min(460px, 42%); }
  #lb-busca svg { position: absolute; left: 12px; top: 50%; width: 18px; height: 18px; margin-top: -9px; fill: none; stroke: var(--muted); stroke-width: 2; stroke-linecap: round; pointer-events: none; }
  #lb-busca #lb-q { width: 100%; box-sizing: border-box; height: 38px; margin: 0; padding: 0 38px; font-size: 15px; border: 1px solid var(--border); border-radius: 8px; background: #fff; color: var(--text); }
  #lb-busca #lb-q:focus { outline: 2px solid #2f7d4f; outline-offset: -1px; border-color: #2f7d4f; }
  #lb-busca #lb-x { position: absolute; right: 4px; top: 4px; width: 30px; height: 30px; padding: 0; margin: 0; border: 0; background: none; color: var(--muted); font-size: 22px; line-height: 30px; cursor: pointer; }
  #lb-busca #lb-x[hidden] { display: none; }
  .po-proj-search-modal-filters.lb-on .po-tab-pill { opacity: .55; }
  .po-proj-search-modal-grid .lb-total, .po-proj-search-modal-grid .lb-fam, .po-proj-search-modal-grid .lb-mais { grid-column: 1 / -1; }
  .lb-total { font-size: 13px; color: var(--muted); }
  .lb-fam { font-size: 14px; font-weight: 700; color: var(--text); margin-top: 6px; }
  .lb-mais { justify-self: center; width: auto; padding: 8px 18px; border: 1px solid var(--border); border-radius: 8px; background: #fff; color: var(--text); font-weight: 600; cursor: pointer; }
  @media (max-width: 900px) { #lb-busca { position: relative; top: 0; left: 0; transform: none; width: 100%; margin-top: 18px; } #lb-busca #lb-q { font-size: 16px; } }
  `;
  document.head.appendChild(st);
})();
