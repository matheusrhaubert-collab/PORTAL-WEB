// wall-editor.js — EDITOR DE PAREDES (planta baixa) do portal
//
// ==========================================================================
// O QUE É
// ==========================================================================
// Uma janela de planta baixa pra desenhar as paredes do ambiente: adicionar,
// remover, arrastar os cantos e editar comprimento/giro/espessura/pé-direito.
//
// Pedido do Matt (2026-08-13): "quero paredes sólidas, não só com uma linha,
// e quero poder desenhar as paredes num blueprint... sempre com 150mm de
// espessura."
//
// ==========================================================================
// O MODELO (reescrito em 2026-09-22) — CONTORNO, não segmentos soltos
// ==========================================================================
// Matt (22/09): "essa parte de fazer as paredes está confusa, ela liga os
// pontos e mexe no que já está certo, fica fora do controle, e quando eu
// coloco um valor ele desconta a largura da parede dos lados... penso em
// fazer uma linha única e depois criar a parede pra fora, pra sempre manter
// as medidas fiéis às que o desenhista tirou no local."
//
// Antes cada parede era um segmento independente (A→B) e o canto era um
// "ímã": a cada arraste o editor procurava quem estava encostado e levava
// junto. Funcionava até o momento em que digitar 216 15/32 numa parede
// empurrava a vizinha, que mudava de comprimento sem ninguém pedir. E como
// as pontas eram a verdade (arredondadas na malha), a medida tirada na obra
// virava outra depois de dois gestos.
//
// Agora o ambiente é um CONTORNO: uma sequência de cantos internos
// (vértices) e, entre cada dois, uma parede. O canto é UM ponto, por
// construção — não existe "encostar", nem fresta, nem ímã. A linha do
// contorno é a FACE INTERNA (o que o desenhista mede na obra, canto de
// dentro a canto de dentro) e a espessura cresce pra fora; o 3D já usava
// exatamente essa convenção (projectWallSegmentGeometry no portal), então
// nada muda lá.
//
//   cadeia = { fechada, v: [{x,z}...], paredes: [{id, thicknessMm,
//              ceilingMm, oculta, inverterLado}...] }
//   parede i vai de v[i] a v[i+1]; se fechada, a última vai de v[n-1] a v[0]
//   (e aí v.length === paredes.length).
//
// DIGITAR UMA MEDIDA MUDA SÓ AQUELA PAREDE: o resto da cadeia, dali pra
// frente, translada/gira inteiro, rígido, sem nenhum outro número mudar.
// Num contorno fechado alguém tem que absorver a diferença — é a parede de
// fechamento (a última), e o painel avisa. Arrastar canto continua
// existindo, como ajuste grosseiro: mexe só nas duas paredes daquele canto.
// Shift + arrastar um canto DESGRUDA (abre o contorno ali); soltar uma ponta
// em cima de outra ponta EMENDA. São os dois únicos gestos de ligar/desligar.
//
// Entrada igual ao levantamento: comprimento + GIRO em relação à parede
// anterior (a primeira tem ângulo absoluto). 193 9/16 → giro 90° →
// 144 15/32 → giro 45° → ... e no fim "Fechar ambiente" mostra com quantos
// mm o contorno fecha — o jeito de pegar medida errada antes de fabricar.
//
// O QUE SAI continua sendo a lista de segmentos {id, ax, az, bx, bz,
// thicknessMm, ceilingMm, oculta, inverterLado} — o contrato com portal-08/09
// (projeto salvo, 3D, módulos) não mudou. Na entrada, segmentos com pontas
// coincidentes (TOQUE_TOL) viram vértice compartilhado; o que não coincide
// vira outra cadeia (parede solta, ilha).
//
// ==========================================================================
// INDEPENDENTE DE PROPÓSITO
// ==========================================================================
// Este arquivo não conhece projectSlots, Supabase nem o viewer. Recebe uma
// lista de segmentos, devolve outra lista. Quem liga isso no projeto é o
// portal-08 (botão "Paredes"), e é lá que mora a regra de o que fazer com os
// módulos — que, por decisão do Matt, é NADA: "módulos não mexem".
(function (global) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const ESPESSURA_PADRAO = 150;
  const GRID_MM = 1000;        // mesma malha do Promob
  const SNAP_MM = 50;          // passo do arraste
  const SNAP_ANGULO_GRAUS = 5; // ímã dos múltiplos de 45°
  const MIN_COMPRIMENTO = 200;
  // Tolerância pra considerar duas pontas "o mesmo canto" ao IMPORTAR
  // segmentos antigos: bem menor que qualquer gesto — é "já ESTAVA
  // encostada, então é o mesmo ponto fisicamente".
  const TOQUE_TOL = 15;
  // Fechar ambiente: até isto de folga a última parede é ajustada pra fechar
  // (e o painel diz quanto); acima disso o fechamento vira uma parede nova.
  const FECHA_TOL = 60;
  // Ímã de junção: soltar a ponta de um contorno em cima da ponta de outro
  // (dentro deste raio) emenda os dois — o único jeito de "ligar pontos", e
  // só acontece quando é pedido.
  const RAIO_JUNCAO = 260;

  let estado = null;

  // ------------------------------------------------------------------------
  // IDIOMA
  // ------------------------------------------------------------------------
  // Este arquivo é independente de propósito (ver cabeçalho), então ele não
  // pode DEPENDER do I18n existir — se o portal carregar sem ele, o modal tem
  // que continuar abrindo, em português, em vez de morrer. Daí o fallback.
  const PT_FALLBACK = {
    'wall_editor.front': '◧ de frente',
    'wall_editor.front_title': 'Ver a parede selecionada de frente e mudar a altura de cada ponta (duplo clique na parede também abre)',
    'wall_editor.plan': 'Planta',
    'wall_editor.back_plan': '← Planta',
    'wall_editor.height_left': 'Altura esquerda',
    'wall_editor.height_right': 'Altura direita',
    'wall_editor.preview3d': 'Prévia 3D',
    'wall_editor.floor': 'Piso',
    'wall_editor.floor_drag': 'Arraste pra esticar o piso. Duplo clique volta pro automático.',
    'wall_editor.turn': 'Giro',
    'wall_editor.angle': 'Ângulo',
    'wall_editor.gap_open': 'Fecha com {{d}} {{u}} de diferença',
    'wall_editor.gap_closed': 'Ambiente fechado — mudar uma medida mantém os ângulos (a parede oposta acompanha)',
    'wall_editor.gap_far': 'Contorno aberto ({{n}} paredes)',
    'wall_editor.summary': '{{n}} parede(s) · perímetro {{m}} {{u}}',
    'wall_editor.chains': '{{c}} contorno(s)',
    'wall_editor.section_openings': 'Portas e janelas',
    'wall_editor.add_door': '+ porta',
    'wall_editor.add_window': '+ janela',
    'wall_editor.add_passage': '+ passagem',
    'wall_editor.op_door': 'Porta',
    'wall_editor.op_window': 'Janela',
    'wall_editor.op_passage': 'Passagem',
    'wall_editor.op_niche': 'Nicho',
    'wall_editor.op_x': 'Do início',
    'wall_editor.op_width': 'Largura',
    'wall_editor.op_height': 'Altura',
    'wall_editor.op_sill': 'Peitoril',
    'wall_editor.op_none': 'Nenhuma abertura nesta parede.',
    'wall_editor.op_remove': 'Remover abertura'
  };
  function tr(chave, vars) {
    if (typeof I18n !== 'undefined' && I18n && I18n.t) {
      const s = I18n.t(chave, vars);
      if (s !== chave) return s;
    }
    let t = PT_FALLBACK[chave] || chave;
    if (vars) t = t.replace(/\{\{(\w+)\}\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
    return t;
  }
  // O modal é montado UMA vez e reaproveitado (garanteModal cacheia pelo id).
  // Se o cliente trocar de idioma com ele já montado, os data-i18n de dentro
  // ficam na língua antiga — por isso re-aplica a cada abertura, e também no
  // evento de troca de idioma (pro caso do modal estar aberto na hora).
  function traduzModal(m) {
    if (typeof I18n !== 'undefined' && I18n && I18n.applyStaticTranslations) I18n.applyStaticTranslations();
    return m;
  }

  // ------------------------------------------------------------------------
  // UNIDADE DE MEDIDA (2026-09-03, bug relatado pelo usuário: "as paredes
  // estao so em metros, nao estao respeitando a escolha do cliente").
  // Duplicado aqui (não chama formatDimension/parseDimensionInput de
  // portal-01-core-catalogo.js) pelo mesmo motivo do fallback de tr() acima
  // — este arquivo é "independente de propósito" e não pode depender de
  // outro script já ter carregado. Mesmos fatores de conversão.
  //
  // 2026-09-11 (Matt: "as paredes nao estao deixando eu colocar valor por
  // polegada fracionada"): os campos são type="text" e a conversão de/pra
  // polegada aceita e devolve fração ("8 1/2"), não só decimal.
  const MM_PER_INCH_WE = 25.4;

  function unidadeAtual() {
    const sel = document.getElementById('po-unit-select');
    return sel ? sel.value : 'mm';
  }
  function fatorMmWE(unidade) {
    switch (unidade) {
      case 'cm': return 10;
      case 'm': return 1000;
      case 'ft': return 304.8;
      case 'in': return MM_PER_INCH_WE;
      case 'mm':
      default: return 1;
    }
  }
  function unidadeAbrevWE(unidade) {
    return unidade || 'mm';
  }
  function formatMmSemPerderWE(mm) {
    const n = Number(mm) || 0;
    return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
  }
  function gcdWE(a, b) { return b === 0 ? a : gcdWE(b, a % b); }
  // mm -> fração de polegada mais próxima em 1/32" ("8 1/2", "3/4", "6").
  function mmParaFracaoPolegadaWE(mm) {
    const totalPol = Math.max(Number(mm) || 0, 0) / MM_PER_INCH_WE;
    let inteiro = Math.floor(totalPol);
    let numerador = Math.round((totalPol - inteiro) * 32);
    if (numerador === 32) { numerador = 0; inteiro += 1; }
    if (numerador === 0) return String(inteiro);
    const div = gcdWE(numerador, 32);
    const num = numerador / div;
    const den = 32 / div;
    return inteiro > 0 ? (inteiro + ' ' + num + '/' + den) : (num + '/' + den);
  }
  function mmParaNumeroWE(mm, unidade) {
    if (unidade === 'in') return mmParaFracaoPolegadaWE(mm);
    const fator = fatorMmWE(unidade);
    if (fator === 1) return formatMmSemPerderWE(mm);
    const casas = unidade === 'cm' ? 1 : 3;
    return (Number(mm) / fator).toFixed(casas);
  }
  function numeroParaMmWE(valorStr, unidade) {
    const str = String(valorStr == null ? '' : valorStr).trim();
    if (!str) return null;
    if (unidade === 'in') {
      const limpo = str.replace(/["']/g, '').replace(',', '.');
      const fracao = limpo.match(/^(\d+(?:\.\d+)?)?\s*(\d+)\/(\d+)$/);
      if (fracao) {
        const inteiro = fracao[1] ? parseFloat(fracao[1]) : 0;
        const num = parseFloat(fracao[2]);
        const den = parseFloat(fracao[3]);
        if (!den) return null;
        return (inteiro + num / den) * MM_PER_INCH_WE;
      }
      const dec = parseFloat(limpo);
      return isNaN(dec) ? null : dec * MM_PER_INCH_WE;
    }
    const val = parseFloat(str.replace(',', '.'));
    if (isNaN(val)) return null;
    return val * fatorMmWE(unidade);
  }

  function el(tag, attrs, pai) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) e.setAttribute(k, attrs[k]);
    if (pai) pai.appendChild(e);
    return e;
  }
  function novoId() {
    return 'wseg_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }
  function propsPadrao(base) {
    return {
      id: novoId(),
      thicknessMm: (base && base.thicknessMm) || ESPESSURA_PADRAO,
      ceilingMm: null,
      ceilingFimMm: null,
      oculta: false,
      inverterLado: false,
      openings: []
    };
  }

  // ABERTURAS (2026-10-01) — porta/janela/passagem/nicho moram na PAREDE
  // ({id, type, x_mm, width_mm, height_mm, sill_mm}), com x medido da ponta
  // INICIAL (v[i]) ao longo da face interna. Toda vez que uma parede tem o
  // SENTIDO invertido (importar começando pela ponta B, emendar contornos),
  // o x precisa ser espelhado — senão a janela pula pro outro lado da parede.
  function copiaAberturas(lista) {
    return (Array.isArray(lista) ? lista : []).map((o) => Object.assign({}, o));
  }
  function espelhaAberturas(props, comp) {
    props.openings = copiaAberturas(props.openings).map((o) => Object.assign(o, {
      x_mm: Math.max(0, comp - Number(o.x_mm || 0) - Number(o.width_mm || 0))
    }));
    return props;
  }

  // ------------------------------------------------------------------------
  // GEOMETRIA DO CONTORNO
  // ------------------------------------------------------------------------
  // Ângulo em GRAUS no plano da planta, 0 = pra direita (+X), crescendo no
  // sentido anti-horário na tela (z cresce pra baixo, por isso o -).
  function anguloEntre(p, q) {
    return Math.atan2(-(q.z - p.z), q.x - p.x) * 180 / Math.PI;
  }
  function norm180(g) { let a = ((g % 360) + 360) % 360; if (a > 180) a -= 360; return a; }
  function norm360(g) { return ((g % 360) + 360) % 360; }
  function arred(v, casas) { const f = Math.pow(10, casas || 0); return Math.round(v * f) / f; }

  function nParedes(c) { return c.paredes.length; }
  function vIni(c, i) { return c.v[i]; }
  function vFim(c, i) { return c.v[(i + 1) % c.v.length]; }
  function compDe(c, i) { const a = vIni(c, i), b = vFim(c, i); return Math.hypot(b.x - a.x, b.z - a.z); }
  function angAbsDe(c, i) { return norm360(anguloEntre(vIni(c, i), vFim(c, i))); }
  // Giro = quanto esta parede vira em relação à anterior. + = anti-horário na
  // tela. Na primeira parede de um contorno aberto não há anterior: o campo
  // mostra o ângulo absoluto.
  function giroDe(c, i) {
    if (i === 0 && !c.fechada) return angAbsDe(c, 0);
    const prev = (i - 1 + nParedes(c)) % nParedes(c);
    return norm180(angAbsDe(c, i) - angAbsDe(c, prev));
  }
  function rotaciona(p, pivo, graus) {
    const r = graus * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
    const u = p.x - pivo.x, w = p.z - pivo.z;
    // convenção de anguloEntre (z pra baixo): (u,w) = r(cos a, -sin a) tem
    // que virar r(cos(a+δ), -sin(a+δ)) — daí os sinais abaixo.
    return { x: pivo.x + u * cs + w * sn, z: pivo.z + w * cs - u * sn };
  }
  // Índices dos vértices "a jusante" da parede i: os que andam junto quando
  // esta parede muda de comprimento ou giro. Aberto: todos depois de v[i].
  // Fechado: todos depois de v[i], menos v[0] — a parede de fechamento
  // absorve a diferença (alguém tem que absorver).
  function jusante(c, i) {
    const out = [];
    for (let k = i + 1; k < c.v.length; k++) out.push(k); // fechado: v[0] fica de fora sozinho
    return out;
  }
  // AMBIENTE FECHADO: MEDIDA NOVA NÃO MEXE EM ÂNGULO (16/12, Matt: "deixo no
  // esquadro e muda o tamanho da parede, aí alinho o tamanho e sai do
  // esquadro — as paredes mexem fora do controle"). Antes a parede de
  // fechamento absorvia a diferença GIRANDO (o 90° virava 90.57°). Agora toda
  // parede mantém a direção que tem; quem acompanha a medida nova é a parede
  // PARALELA/oposta (no retângulo: mudou a direita, a esquerda vai junto; o
  // fundo e a frente ficam). Matemática: menor mudança de comprimento nas
  // outras paredes (mínimos quadrados, a de fechamento é a mais "barata")
  // que mantém o contorno fechado com as mesmas direções. Se não tiver
  // solução boa (parede ficaria curta demais/negativa), cai na regra antiga.
  function setCompMantendoAngulos(c, i, comp) {
    const n = nParedes(c);
    if (!c.fechada || n < 3) return false;
    const d = [], l = [];
    for (let j = 0; j < n; j++) {
      const a = vIni(c, j), b = vFim(c, j);
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      if (L < 1) return false;
      d.push({ x: (b.x - a.x) / L, z: (b.z - a.z) / L }); l.push(L);
    }
    const delta = comp - l[i];
    if (Math.abs(delta) < 1e-6) return true;
    // A·Δ = b, com A = direções das outras paredes; peso menor = absorve mais
    const peso = (j) => (j === n - 1 && i !== n - 1) ? 1 : 6;
    let m00 = 0, m01 = 0, m11 = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const w = 1 / peso(j);
      m00 += w * d[j].x * d[j].x; m01 += w * d[j].x * d[j].z; m11 += w * d[j].z * d[j].z;
    }
    const det = m00 * m11 - m01 * m01;
    if (Math.abs(det) < 1e-9) return false;
    const bx = -delta * d[i].x, bz = -delta * d[i].z;
    const yx = (m11 * bx - m01 * bz) / det, yz = (-m01 * bx + m00 * bz) / det;
    const novo = l.slice();
    novo[i] = comp;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      novo[j] = l[j] + (1 / peso(j)) * (d[j].x * yx + d[j].z * yz);
      if (!(novo[j] >= MIN_COMPRIMENTO)) return false;
    }
    // remonta a partir do canto de partida da parede editada (ele não anda)
    const v0 = { x: c.v[i].x, z: c.v[i].z };
    let cur = v0;
    for (let s2 = 0; s2 < n; s2++) {
      const j = (i + s2) % n;
      c.v[j] = { x: cur.x, z: cur.z };
      cur = { x: cur.x + d[j].x * novo[j], z: cur.z + d[j].z * novo[j] };
    }
    return true;
  }
  function setComp(c, i, comp) {
    if (setCompMantendoAngulos(c, i, comp)) return;
    const a = vIni(c, i), b = vFim(c, i);
    const atual = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const dx = (b.x - a.x) / atual, dz = (b.z - a.z) / atual;
    const delta = comp - atual;
    if (c.fechada && i === nParedes(c) - 1) {
      // A parede de fechamento não tem jusante: mexe só a ponta de partida
      // dela (o canto anterior), que puxa a penúltima. Honesto e visível.
      const p = c.v[i]; p.x -= dx * delta; p.z -= dz * delta;
      return;
    }
    jusante(c, i).forEach((k) => { c.v[k].x += dx * delta; c.v[k].z += dz * delta; });
  }
  function setGiro(c, i, giro) {
    if (i === 0 && !c.fechada) {
      const delta = giro - angAbsDe(c, 0);
      const pivo = { x: c.v[0].x, z: c.v[0].z };
      for (let k = 1; k < c.v.length; k++) c.v[k] = rotaciona(c.v[k], pivo, delta);
      return;
    }
    const delta = giro - giroDe(c, i);
    const pivo = { x: vIni(c, i).x, z: vIni(c, i).z };
    if (c.fechada && i === nParedes(c) - 1) {
      // Parede de fechamento (v[n-1] → v[0]): v[0] é o início do contorno e
      // fica parado; gira o canto de partida dela em torno de v[0] — o vetor
      // v[n-1]→v[0] gira junto, pelo mesmo δ. A penúltima parede muda (é ela
      // que absorve), e o painel deixa isso claro.
      const p0 = { x: c.v[0].x, z: c.v[0].z };
      c.v[i] = rotaciona(c.v[i], p0, delta);
      return;
    }
    jusante(c, i).forEach((k) => { c.v[k] = rotaciona(c.v[k], pivo, delta); });
  }
  function folga(c) {
    if (c.fechada || c.v.length < 2) return 0;
    const a = c.v[0], b = c.v[c.v.length - 1];
    return Math.hypot(b.x - a.x, b.z - a.z);
  }

  // Lado de dentro: a normal que aponta pro centro do ambiente — a MESMA
  // regra do 3D (projectWallSegmentGeometry no portal). Se a planta usasse
  // outra, o desenho aqui mostraria a parede de um lado e o 3D do outro.
  function centroGeral() {
    let sx = 0, sz = 0, n = 0;
    estado.cadeias.forEach((c) => {
      for (let i = 0; i < nParedes(c); i++) {
        const a = vIni(c, i), b = vFim(c, i);
        sx += a.x + b.x; sz += a.z + b.z; n += 2;
      }
    });
    return n ? { x: sx / n, z: sz / n } : { x: 0, z: 0 };
  }
  function normalFora(c, i, centro) {
    const a = vIni(c, i), b = vFim(c, i);
    const dx = b.x - a.x, dz = b.z - a.z;
    const comp = Math.hypot(dx, dz) || 1;
    let ix = -dz / comp, iz = dx / comp;                 // uma das normais
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    if ((centro.x - mx) * ix + (centro.z - mz) * iz < 0) { ix = -ix; iz = -iz; } // ix,iz = pra dentro
    if (c.paredes[i].inverterLado) { ix = -ix; iz = -iz; }
    return { x: -ix, z: -iz };                            // pra fora
  }

  // ------------------------------------------------------------------------
  // SEGMENTOS <-> CADEIAS
  // ------------------------------------------------------------------------
  function importar(segs) {
    const restantes = segs.map((s, ordem) => ({
      ordem, ax: Number(s.ax), az: Number(s.az), bx: Number(s.bx), bz: Number(s.bz),
      props: { id: s.id || novoId(), thicknessMm: Number(s.thicknessMm) || ESPESSURA_PADRAO,
               ceilingMm: s.ceilingMm || null, ceilingFimMm: Number(s.ceilingFimMm) > 0 ? Number(s.ceilingFimMm) : null,
               oculta: !!s.oculta, inverterLado: !!s.inverterLado,
               openings: copiaAberturas(s.openings) }
    })).filter((s) => isFinite(s.ax) && isFinite(s.az) && isFinite(s.bx) && isFinite(s.bz));
    const toca = (x, z, px, pz) => Math.hypot(px - x, pz - z) <= TOQUE_TOL;
    const cadeias = [];
    while (restantes.length) {
      // Começa por uma ponta LIVRE (que não toca ninguém), pra não nascer no
      // meio de uma cadeia. Se não houver (tudo em laço), começa em qualquer.
      let ini = -1, inverte = false;
      for (let i = 0; i < restantes.length && ini < 0; i++) {
        const s = restantes[i];
        const aLivre = !restantes.some((o, j) => j !== i && (toca(s.ax, s.az, o.ax, o.az) || toca(s.ax, s.az, o.bx, o.bz)));
        const bLivre = !restantes.some((o, j) => j !== i && (toca(s.bx, s.bz, o.ax, o.az) || toca(s.bx, s.bz, o.bx, o.bz)));
        if (aLivre) { ini = i; inverte = false; }
        else if (bLivre) { ini = i; inverte = true; }
      }
      if (ini < 0) ini = 0;
      const s0 = restantes.splice(ini, 1)[0];
      const c = { fechada: false, v: [], paredes: [], _ordem: s0.ordem };
      if (inverte) { c.v.push({ x: s0.bx, z: s0.bz }, { x: s0.ax, z: s0.az }); }
      else { c.v.push({ x: s0.ax, z: s0.az }, { x: s0.bx, z: s0.bz }); }
      if (inverte) espelhaAberturas(s0.props, Math.hypot(s0.bx - s0.ax, s0.bz - s0.az));
      c.paredes.push(s0.props);
      let cresceu = true;
      while (cresceu) {
        cresceu = false;
        const fim = c.v[c.v.length - 1];
        for (let i = 0; i < restantes.length; i++) {
          const s = restantes[i];
          if (toca(fim.x, fim.z, s.ax, s.az)) { c.v.push({ x: s.bx, z: s.bz }); c.paredes.push(s.props); c._ordem = Math.min(c._ordem, s.ordem); restantes.splice(i, 1); cresceu = true; break; }
          if (toca(fim.x, fim.z, s.bx, s.bz)) { c.v.push({ x: s.ax, z: s.az }); c.paredes.push(espelhaAberturas(s.props, Math.hypot(s.bx - s.ax, s.bz - s.az))); c._ordem = Math.min(c._ordem, s.ordem); restantes.splice(i, 1); cresceu = true; break; }
        }
        // fechou o laço?
        const ult = c.v[c.v.length - 1], pri = c.v[0];
        if (c.paredes.length >= 3 && toca(ult.x, ult.z, pri.x, pri.z)) { c.v.pop(); c.fechada = true; cresceu = false; }
      }
      cadeias.push(c);
    }
    // Ordem de quem veio primeiro no projeto (o ambiente antes da divisória
    // solta): é o contorno que abre selecionado.
    cadeias.sort((p, q) => p._ordem - q._ordem);
    cadeias.forEach((c) => { delete c._ordem; });
    return cadeias;
  }
  // Pé-direito do ambiente = parede mais alta (paredes sem altura própria
  // seguem esse valor). Mantém o ambiente coerente com o que foi digitado.
  function tetoDoAmbiente() {
    let max = 0;
    (estado.cadeias || []).forEach((c) => (c.paredes || []).forEach((p) => { [p.ceilingMm, p.ceilingFimMm].forEach((v) => { if (Number(v) > max) max = Number(v); }); }));
    return max > 0 ? max : estado.ceilingMm;
  }
  // PISO ESTICÁVEL (05/12, Matt: "é pra usar o mesmo floor que usa hoje, só
  // poder esticar ele"). O piso continua o retângulo de sempre (caixa das
  // pontas das paredes — a mesma conta do 3D); cada borda pode andar pra fora
  // (ou pra dentro) e o quanto andou fica em pisoExt {x0,x1,z0,z1} em mm
  // (positivo = cresce). Vai gravado na 1ª parede (wall_segments viaja pra
  // todo lado: salvar, duplicar, link 3D, pedido).
  function lePisoExt(segs) {
    const s = (segs || []).find((x) => x && x.pisoExt);
    const e = s ? s.pisoExt : null;
    const n = (v) => (isFinite(Number(v)) ? Number(v) : 0);
    return e ? { x0: n(e.x0), x1: n(e.x1), z0: n(e.z0), z1: n(e.z1) } : { x0: 0, x1: 0, z0: 0, z1: 0 };
  }
  const PISO_MIN_PROF = 1800;   // mesmo mínimo do 3D (ROOM_MIN_FLOOR_DEPTH_M)
  // Retângulo AUTOMÁTICO (sem esticar) — espelha buildRoomEnvironmentMultiWall.
  function pisoBase() {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const centro = centroGeral();
    const vs = [];
    estado.cadeias.forEach((c) => { for (let i = 0; i < nParedes(c); i++) vs.push({ a: vIni(c, i), b: vFim(c, i), c, i }); });
    vs.forEach((w) => [w.a, w.b].forEach((p) => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }));
    if (!isFinite(x0)) return null;
    if (z1 - z0 < PISO_MIN_PROF || x1 - x0 < PISO_MIN_PROF) {
      vs.forEach((w) => {
        const nf = normalFora(w.c, w.i, centro);
        [w.a, w.b].forEach((p) => {
          const qx = p.x - nf.x * PISO_MIN_PROF, qz = p.z - nf.z * PISO_MIN_PROF;
          x0 = Math.min(x0, qx); x1 = Math.max(x1, qx); z0 = Math.min(z0, qz); z1 = Math.max(z1, qz);
        });
      });
    }
    if (z1 - z0 < PISO_MIN_PROF) z1 = z0 + PISO_MIN_PROF;
    if (x1 - x0 < 300) x1 = x0 + 300;
    return { x0, x1, z0, z1 };
  }
  function pisoFinal() {
    const b = pisoBase();
    if (!b) return null;
    const e = estado.pisoExt || { x0: 0, x1: 0, z0: 0, z1: 0 };
    return { x0: b.x0 - e.x0, x1: b.x1 + e.x1, z0: b.z0 - e.z0, z1: b.z1 + e.z1, base: b };
  }
  function iniciaArrastePisoBorda(ev, lado) {
    ev.preventDefault();
    const mover = (e) => {
      const p = paraMm(e);
      const b = pisoBase();
      if (!p || !b) return;
      const ext = estado.pisoExt;
      let v;
      if (lado === 'x0') v = b.x0 - p.x; else if (lado === 'x1') v = p.x - b.x1;
      else if (lado === 'z0') v = b.z0 - p.z; else v = p.z - b.z1;
      if (!e.shiftKey) v = Math.round(v / SNAP_MM) * SNAP_MM;
      // não deixa o piso virar do avesso: no mínimo 30 cm
      const oposto = { x0: 'x1', x1: 'x0', z0: 'z1', z1: 'z0' }[lado];
      const tam = (lado[0] === 'x' ? b.x1 - b.x0 : b.z1 - b.z0) + ext[oposto];
      ext[lado] = Math.max(v, 300 - tam);
      desenha();
    };
    const soltar = () => { removeEventListener('pointermove', mover); removeEventListener('pointerup', soltar); };
    addEventListener('pointermove', mover);
    addEventListener('pointerup', soltar);
  }

  function exportar() {
    const segs = [];
    const extP = estado.pisoExt || {};
    const temExt = ['x0', 'x1', 'z0', 'z1'].some((k) => Math.abs(Number(extP[k]) || 0) >= 1);
    estado.cadeias.forEach((c) => {
      for (let i = 0; i < nParedes(c); i++) {
        const a = vIni(c, i), b = vFim(c, i), p = c.paredes[i];
        segs.push({
          id: p.id, ax: arred(a.x, 2), az: arred(a.z, 2), bx: arred(b.x, 2), bz: arred(b.z, 2),
          thicknessMm: p.thicknessMm, ceilingMm: p.ceilingMm, oculta: !!p.oculta, inverterLado: !!p.inverterLado,
          ceilingFimMm: Number(p.ceilingFimMm) > 0 ? Math.round(Number(p.ceilingFimMm)) : null,
          // Abertura que ficou fora da parede (parede encurtada) é descartada;
          // a que passa da ponta é aparada.
          openings: copiaAberturas(p.openings).filter((o) => Number(o.x_mm) < compDe(c, i) - 50).map((o) =>
            Object.assign(o, { width_mm: Math.min(Number(o.width_mm) || 0, compDe(c, i) - Number(o.x_mm)) }))
        });
      }
    });
    if (temExt && segs[0]) segs[0].pisoExt = { x0: Math.round(Number(extP.x0) || 0), x1: Math.round(Number(extP.x1) || 0), z0: Math.round(Number(extP.z0) || 0), z1: Math.round(Number(extP.z1) || 0) };
    return segs;
  }
  function selecionada() {
    if (!estado) return null;
    const c = estado.cadeias[estado.sel.c];
    if (!c || !c.paredes[estado.sel.i]) return null;
    return { c, i: estado.sel.i, p: c.paredes[estado.sel.i] };
  }

  // ------------------------------------------------------------------------
  // JANELA
  // ------------------------------------------------------------------------
  function garanteModal() {
    let m = document.getElementById('po-wall-editor-modal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'po-wall-editor-modal';
    // TODO TEXTO PASSA PELO I18N. Os rótulos ficam em <span> próprio dentro do
    // <label> porque data-i18n escreve textContent — no <label> inteiro ele
    // apagaria o <input> junto. As dicas usam data-i18n-html pra manter o <b>.
    m.innerHTML = [
      '<div class="po-wall-card">',
      '  <div class="po-wall-header">',
      '    <strong data-i18n="wall_editor.title">Ajustar paredes</strong>',
      '    <div class="po-wall-tools">',
      '      <button type="button" class="po-wall-tool" data-acao="add" data-i18n="wall_editor.add" data-i18n-title="wall_editor.add_title">+ parede</button>',
      '      <button type="button" class="po-wall-tool" data-acao="add-solta" data-i18n="wall_editor.add_free" data-i18n-title="wall_editor.add_free_title">+ solta</button>',
      '      <button type="button" class="po-wall-tool" data-acao="fechar-amb" id="po-wall-fechar" data-i18n="wall_editor.close" data-i18n-title="wall_editor.close_title">&#9633; fechar</button>',
      '      <button type="button" class="po-wall-tool" data-acao="inverter" data-i18n="wall_editor.flip" data-i18n-title="wall_editor.flip_title">&#8651; virar</button>',
      '      <button type="button" class="po-wall-tool" data-acao="ocultar" data-i18n="wall_editor.hide" data-i18n-title="wall_editor.hide_title">&#128065; ocultar</button>',
      '      <button type="button" class="po-wall-tool" data-acao="frente" id="po-wall-frente-btn" data-i18n="wall_editor.front" data-i18n-title="wall_editor.front_title">&#9703; de frente</button>',
      '      <button type="button" class="po-wall-tool po-wall-tool-danger" data-acao="remover" data-i18n="wall_editor.remove" data-i18n-title="wall_editor.remove_title">&#128465; remover</button>',
      '    </div>',
      '  </div>',
      '  <div class="po-wall-body">',
      '    <div class="po-wall-stage" id="po-wall-stage"></div>',
      '    <div class="po-wall-side">',
      '      <div class="po-wall-side-title" id="po-wall-side-title" data-i18n="wall_editor.section_wall">Parede</div>',
      '      <label><span data-i18n="wall_editor.length">Comprimento</span> <span class="po-wall-un" id="po-wall-comp-un">mm</span><input type="text" inputmode="decimal" autocomplete="off" id="po-wall-comp"></label>',
      '      <label><span id="po-wall-ang-rotulo">Giro</span> <span class="po-wall-un">&deg;</span><input type="number" id="po-wall-ang" step="any"></label>',
      '      <label><span data-i18n="wall_editor.thickness">Espessura</span> <span class="po-wall-un" id="po-wall-esp-un">mm</span><input type="text" inputmode="decimal" autocomplete="off" id="po-wall-esp"></label>',
      '      <label><span data-i18n="wall_editor.wall_height">Altura desta parede</span> <span class="po-wall-un" id="po-wall-pd-un">mm</span><input type="text" inputmode="decimal" autocomplete="off" id="po-wall-pd"></label>',
      '      <div class="po-wall-side-title" style="margin-top:6px;" data-i18n="wall_editor.section_openings">Portas e janelas</div>',
      '      <div id="po-wall-aberturas" class="po-wall-aberturas"></div>',
      '      <div class="po-wall-aberturas-add">',
      '        <button type="button" class="po-wall-tool" data-acao="ab-door" data-i18n="wall_editor.add_door">+ porta</button>',
      '        <button type="button" class="po-wall-tool" data-acao="ab-window" data-i18n="wall_editor.add_window">+ janela</button>',
      '        <button type="button" class="po-wall-tool" data-acao="ab-passage" data-i18n="wall_editor.add_passage">+ passagem</button>',
      '      </div>',
      '      <p class="po-wall-hint po-wall-gap" id="po-wall-gap"></p>',
      '      <p class="po-wall-hint" id="po-wall-resumo"></p>',
      '      <div class="po-wall-side-title" style="margin-top:6px;" data-i18n="wall_editor.preview3d">Prévia 3D</div>',
      '      <div class="po-wall-prev3d" id="po-wall-prev3d"></div>',
      '      <div class="po-wall-side-title" style="margin-top:6px;" data-i18n="wall_editor.section_room">Ambiente</div>',
      // Pé-direito do ambiente ESCONDIDO aqui (01/11, Matt: "deixa só uma
      // informação de altura, senão vai confundir") — fica só "Altura desta
      // parede". O campo continua no DOM (o código lê/escreve nele) e o
      // pé-direito do ambiente segue editável no formulário do projeto.
      '      <label style="display:none"><span data-i18n="wall_editor.ceiling">P&eacute;-direito</span> <span class="po-wall-un" id="po-wall-teto-un">mm</span><input type="text" inputmode="decimal" autocomplete="off" id="po-wall-teto"></label>',
      '      <label><span data-i18n="wall_editor.baseboard">Rodap&eacute;</span> <span class="po-wall-un" id="po-wall-rodape-un">mm</span><input type="text" inputmode="decimal" autocomplete="off" id="po-wall-rodape"></label>',
      '    </div>',
      '  </div>',
      '  <div class="po-wall-footer">',
      '    <button type="button" class="secondary po-wall-voltar-planta" data-acao="elev-sair" id="po-wall-voltar-planta" style="display:none"><span data-i18n="wall_editor.back_plan">&larr; Planta</span></button>',
      '    <button type="button" class="secondary" data-acao="cancelar" data-i18n="wall_editor.cancel">Cancelar</button>',
      '    <button type="button" class="po-wall-ok" data-acao="ok" data-i18n="wall_editor.ok">OK</button>',
      '  </div>',
      '</div>'
    ].join('');
    document.body.appendChild(m);
    traduzModal(m);
    m.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-acao]');
      if (!b) { if (ev.target === m) fechar(false); return; }
      const a = b.dataset.acao;
      if (a === 'cancelar') fechar(false);
      else if (a === 'ok') fechar(true);
      else if (a === 'add') adicionar();
      else if (a === 'add-solta') adicionarSolta();
      else if (a === 'fechar-amb') fecharAmbiente();
      else if (a === 'remover') remover();
      else if (a === 'inverter') inverter();
      else if (a === 'ocultar') alternaOculta();
      else if (a === 'frente') { estado.elev = !estado.elev; desenha(); }
      else if (a === 'elev-sair') { estado.elev = false; desenha(); }
      else if (a === 'ab-door') adicionaAbertura('door');
      else if (a === 'ab-window') adicionaAbertura('window');
      else if (a === 'ab-passage') adicionaAbertura('passage');
      else if (a === 'ab-remover') removeAbertura(Number(b.dataset.idx));
    });
    // Campos das aberturas (lista refeita a cada desenha → delegação).
    m.addEventListener('change', (ev) => {
      const campo = ev.target.closest('[data-ab-idx]');
      if (campo) aplicaAbertura(Number(campo.dataset.abIdx), campo.dataset.abCampo, campo.value);
    });
    ['po-wall-comp', 'po-wall-ang', 'po-wall-esp', 'po-wall-pd'].forEach((id) => {
      m.querySelector('#' + id).addEventListener('change', aplicaCampos);
    });
    // CAMPO DA PAREDE APLICA AO CLICAR FORA OU DAR ENTER (16/12, Matt:
    // "quando clico em uma parede não consigo editar o tamanho na direita").
    // O valor só entra no 'change', que vem quando o campo perde o foco — mas
    // o pointerdown do desenho chama preventDefault (pra arrastar a planta),
    // e isso impede o navegador de tirar o foco do campo: o número ficava
    // digitado e nunca aplicava. E clicando em OUTRA parede, o change vinha
    // depois da troca de seleção e ia pra parede errada. Agora qualquer
    // clique na janela fora do campo tira o foco ANTES (fase de captura) — o
    // change aplica na parede certa — e o Enter confirma na hora.
    let valorAoFocar = null;
    m.addEventListener('focusin', (ev) => { if (ev.target && ev.target.tagName === 'INPUT') valorAoFocar = ev.target.value; });
    m.addEventListener('pointerdown', (ev) => {
      const a = document.activeElement;
      if (!a || a.tagName !== 'INPUT' || !m.contains(a) || ev.target === a) return;
      const mudou = a.value !== valorAoFocar;
      a.blur();
      // o navegador pode ou não soltar o change no blur — garante uma vez
      if (mudou) { valorAoFocar = a.value; a.dispatchEvent(new Event('change', { bubbles: true })); }
    }, true);
    ['po-wall-comp', 'po-wall-ang', 'po-wall-esp', 'po-wall-pd', 'po-wall-teto', 'po-wall-rodape'].forEach((id) => {
      const el = m.querySelector('#' + id);
      if (el) el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); const mudou = el.value !== valorAoFocar; el.blur(); if (mudou) { valorAoFocar = el.value; el.dispatchEvent(new Event('change', { bubbles: true })); } } });
    });
    // 01/11 (Matt: "ele aceita eu digitar 50 na altura mas a parede se
    // mantém alta. quando desço o mouse aí sim"): a ALTURA aplica enquanto
    // digita (comprimento/ângulo não — número pela metade faria a parede
    // pular enquanto você escreve).
    m.querySelector('#po-wall-pd').addEventListener('input', aplicaCampos);
    // Pé-direito e rodapé são do AMBIENTE, não da parede.
    ['po-wall-teto', 'po-wall-rodape'].forEach((id) => {
      m.querySelector('#' + id).addEventListener('change', () => {
        if (!estado) return;
        const v = numeroParaMmWE(m.querySelector('#' + id).value, unidadeAtual());
        if (!(v >= 0)) return;
        if (id === 'po-wall-teto') estado.ceilingMm = v; else estado.baseboardMm = v;
        desenha();
      });
    });
    const unitSelectEl = document.getElementById('po-unit-select');
    if (unitSelectEl) unitSelectEl.addEventListener('change', () => { if (estado) desenha(); });
    return m;
  }

  function open(opts) {
    const m = garanteModal();
    const segs = (opts && opts.segments || []).map((s) => Object.assign({}, s));
    let cadeias = importar(segs.length ? segs : padrao());
    if (!cadeias.length) cadeias = importar(padrao());
    estado = {
      cadeias,
      sel: { c: 0, i: 0 },
      onSave: opts && opts.onSave,
      ceilingMm: (opts && opts.ceilingMm) || 2600,
      baseboardMm: (opts && opts.baseboardMm) || 0,
      preview3d: opts && typeof opts.preview3d === 'function' ? opts.preview3d : null,
      pisoExt: lePisoExt(segs),
      vista: { s: 1, ox: 0, oz: 0 }     // zoom/pan da planta (05/12) — 1 = enquadrado
    };
    m.classList.add('open');
    traduzModal(m);
    desenha();
  }
  // Espelha defaultProjectWallSegments() do portal — 4m, L centrado na
  // origem. Existe aqui pro editor abrir sozinho (sem projeto).
  function padrao() {
    const L = 4000, h = L / 2;
    return [
      { id: novoId(), ax: -h, az: -h, bx: h, bz: -h, thicknessMm: ESPESSURA_PADRAO, ceilingMm: null },
      { id: novoId(), ax: h, az: -h, bx: h, bz: h, thicknessMm: ESPESSURA_PADRAO, ceilingMm: null }
    ];
  }
  function fechar(salvar) {
    const m = document.getElementById('po-wall-editor-modal');
    if (m) m.classList.remove('open');
    if (salvar && estado && typeof estado.onSave === 'function') {
      estado.onSave(exportar(), { ceilingMm: tetoDoAmbiente(), baseboardMm: estado.baseboardMm });
    }
    estado = null;
  }

  // ------------------------------------------------------------------------
  // AÇÕES
  // ------------------------------------------------------------------------
  // Parede nova nasce NA PONTA do contorno selecionado, girando pro mesmo
  // lado do giro anterior (ou 90° pra dentro) — é como se desenha um
  // ambiente: uma parede puxa a outra. Contorno fechado não tem ponta: aí
  // nasce solta.
  // Nasce na ponta LIVRE da parede SELECIONADA (Matt, 22/09: "como está
  // laranja, eu acho que deveria conectar a nova parede nessa selecionada, e
  // não em nenhuma outra"): selecionada é a última → cresce no fim; é a
  // primeira → cresce no começo; está no meio (as duas pontas já têm vizinha)
  // → cresce no fim do contorno.
  function adicionar() {
    const s = selecionada();
    if (!s) return adicionarSolta();
    const c = s.c;
    if (c.fechada) return adicionarSolta();
    const n = nParedes(c);
    const comp = Math.max(1000, Math.min(3000, compDe(c, s.i)));
    if (s.i === 0 && n > 1) {
      // cresce no COMEÇO: a parede nova termina em v[0] (parede única, i=0 é
      // também a última — aí cresce no fim, como sempre foi)
      const a01 = anguloEntre(c.v[0], c.v[1]);
      const giro = Math.sign(giroDe(c, 1) || -1) * 90;
      const r = (a01 - giro) * Math.PI / 180;        // a parede 0 vira `giro` em relação à nova
      c.v.unshift({ x: c.v[0].x - Math.cos(r) * comp, z: c.v[0].z + Math.sin(r) * comp });
      c.paredes.unshift(propsPadrao(s.p));
      estado.sel = { c: estado.sel.c, i: 0 };
      desenha();
      return;
    }
    const ult = c.v[n], pen = c.v[n - 1];
    const angUlt = anguloEntre(pen, ult);
    let giro = -90;
    if (n >= 2) giro = Math.sign(giroDe(c, n - 1) || -1) * 90;
    const r = (angUlt + giro) * Math.PI / 180;
    c.v.push({ x: ult.x + Math.cos(r) * comp, z: ult.z - Math.sin(r) * comp });
    c.paredes.push(propsPadrao(s.p));
    estado.sel = { c: estado.sel.c, i: n };
    desenha();
  }
  // PAREDE SOLTA — divisória no meio do ambiente, contorno próprio de 1 parede.
  function adicionarSolta() {
    if (!estado) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    estado.cadeias.forEach((c) => c.v.forEach((p) => {
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
    }));
    if (!isFinite(x0)) { x0 = -1500; x1 = 1500; z0 = -1500; z1 = 1500; }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const comp = Math.max(1000, Math.min(2000, Math.round((x1 - x0) * 0.6)));
    const s = selecionada();
    estado.cadeias.push({ fechada: false, v: [{ x: cx - comp / 2, z: cz }, { x: cx + comp / 2, z: cz }], paredes: [propsPadrao(s && s.p)] });
    estado.sel = { c: estado.cadeias.length - 1, i: 0 };
    desenha();
  }
  // Remover: ponta do contorno some; meio de contorno aberto parte em dois;
  // de contorno fechado só abre o contorno naquele lugar (vira o vão).
  function remover() {
    const s = selecionada();
    if (!s) return;
    const c = s.c, i = s.i, n = nParedes(c);
    const total = estado.cadeias.reduce((a, x) => a + nParedes(x), 0);
    if (total <= 1) return;
    if (c.fechada) {
      // reordena pra parede removida ser a última e abre
      const v = c.v.slice(i + 1).concat(c.v.slice(0, i + 1));
      const p = c.paredes.slice(i + 1).concat(c.paredes.slice(0, i));
      c.v = v; c.paredes = p; c.fechada = false;
      estado.sel = { c: estado.sel.c, i: Math.max(0, p.length - 1) };
    } else if (n === 1) {
      estado.cadeias.splice(estado.sel.c, 1);
      estado.sel = { c: Math.max(0, estado.sel.c - 1), i: 0 };
    } else if (i === 0) {
      c.v.shift(); c.paredes.shift();
      estado.sel = { c: estado.sel.c, i: 0 };
    } else if (i === n - 1) {
      c.v.pop(); c.paredes.pop();
      estado.sel = { c: estado.sel.c, i: n - 2 };
    } else {
      const c2 = { fechada: false, v: c.v.slice(i + 1), paredes: c.paredes.slice(i + 1) };
      c.v = c.v.slice(0, i + 1); c.paredes = c.paredes.slice(0, i);
      estado.cadeias.splice(estado.sel.c + 1, 0, c2);
      estado.sel = { c: estado.sel.c, i: i - 1 };
    }
    desenha();
  }
  // FECHAR AMBIENTE: com folga pequena (FECHA_TOL) a última parede é ajustada
  // pra terminar no primeiro canto — e o painel já mostrava quanto era a
  // diferença. Com folga maior, nasce uma parede de fechamento com o
  // comprimento que falta.
  function fecharAmbiente() {
    const s = selecionada();
    if (!s || s.c.fechada || nParedes(s.c) < 2) return;
    const c = s.c;
    const gap = folga(c);
    if (gap <= FECHA_TOL && nParedes(c) >= 3) {
      c.v.pop();                      // a última parede passa a terminar em v[0]
      c.fechada = true;
    } else {
      c.paredes.push(propsPadrao(s.p)); // parede nova de v[último] a v[0]
      c.fechada = true;
    }
    estado.sel = { c: estado.sel.c, i: nParedes(c) - 1 };
    desenha();
  }
  // OCULTAR é de VISUALIZAÇÃO, não de projeto: a parede continua existindo,
  // com medida, e os móveis presos nela continuam no pedido.
  function alternaOculta() {
    const s = selecionada();
    if (!s) return;
    s.p.oculta = !s.p.oculta;
    desenha();
  }
  // Virar é uma MARCA (inverterLado): o lado de dentro é deduzido da geometria
  // e a marca é o que permite discordar dela (parede solta, ilha, U).
  function inverter() {
    const s = selecionada();
    if (!s) return;
    s.p.inverterLado = !s.p.inverterLado;
    desenha();
  }
  function aplicaCampos() {
    const s = selecionada();
    if (!s) return;
    const q = (id) => document.getElementById(id);
    const unidade = unidadeAtual();
    const comp = numeroParaMmWE(q('po-wall-comp').value, unidade);
    if (comp != null && Math.abs(comp - compDe(s.c, s.i)) > 1e-6) setComp(s.c, s.i, Math.max(MIN_COMPRIMENTO, comp));
    const giro = Number(q('po-wall-ang').value);
    if (isFinite(giro) && q('po-wall-ang').value !== '' && Math.abs(norm180(giro - giroDe(s.c, s.i))) > 1e-6) setGiro(s.c, s.i, giro);
    s.p.thicknessMm = Math.max(20, numeroParaMmWE(q('po-wall-esp').value, unidade) || ESPESSURA_PADRAO);
    // null = "segue o pé-direito do ambiente".
    // 01/11 (Matt: "a parede tá entrando sempre com 50 de altura"): o que
    // você digita é a altura DESTA parede, sempre (antes só virava própria
    // se fosse diferente do ambiente, e o ambiente ficava preso num valor
    // antigo do localStorage). O pé-direito do ambiente passa a ser a parede
    // mais alta (ver exportarAmbiente) — parede nova nasce com ele.
    const pd = numeroParaMmWE(q('po-wall-pd').value, unidade);
    s.p.ceilingMm = pd > 0 ? pd : null;
    desenha();
  }

  // Abertura nova nasce centrada na parede selecionada, com medida padrão.
  function adicionaAbertura(tipo) {
    const s = selecionada();
    if (!s) return;
    const comp = compDe(s.c, s.i);
    const padraoAb = {
      door: { width_mm: 813, height_mm: 2032, sill_mm: 0 },
      window: { width_mm: 1000, height_mm: 1100, sill_mm: 1050 },
      passage: { width_mm: 900, height_mm: 2100, sill_mm: 0 }
    }[tipo];
    const w = Math.min(padraoAb.width_mm, comp - 100);
    if (!Array.isArray(s.p.openings)) s.p.openings = [];
    s.p.openings.push(Object.assign({ id: 'op_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type: tipo },
      padraoAb, { width_mm: w, x_mm: Math.max(0, Math.round((comp - w) / 2)) }));
    desenha();
  }
  function removeAbertura(idx) {
    const s = selecionada();
    if (!s || !Array.isArray(s.p.openings)) return;
    s.p.openings.splice(idx, 1);
    desenha();
  }
  function aplicaAbertura(idx, campo, valor) {
    const s = selecionada();
    if (!s || !Array.isArray(s.p.openings) || !s.p.openings[idx]) return;
    const o = s.p.openings[idx];
    if (campo === 'type') {
      o.type = valor;
      if (valor === 'door' || valor === 'passage') o.sill_mm = 0;
    } else {
      const v = numeroParaMmWE(valor, unidadeAtual());
      if (v != null && v >= 0) o[campo] = v;
    }
    const comp = compDe(s.c, s.i);
    o.width_mm = Math.max(100, Math.min(Number(o.width_mm) || 0, comp));
    o.x_mm = Math.max(0, Math.min(Number(o.x_mm) || 0, comp - o.width_mm));
    desenha();
  }
  function desenhaListaAberturas(s, unidade) {
    const box = document.getElementById('po-wall-aberturas');
    if (!box) return;
    const lista = (s && Array.isArray(s.p.openings)) ? s.p.openings : [];
    if (!lista.length) { box.innerHTML = '<p class="po-wall-hint">' + tr('wall_editor.op_none') + '</p>'; return; }
    const un = unidadeAbrevWE(unidade);
    const campo = (i, k, v) => '<label><span>' + tr('wall_editor.op_' + ({ x_mm: 'x', width_mm: 'width', height_mm: 'height', sill_mm: 'sill' })[k]) +
      ' <span class="po-wall-un">' + un + '</span></span><input type="text" inputmode="decimal" autocomplete="off" data-ab-idx="' + i +
      '" data-ab-campo="' + k + '" value="' + mmParaNumeroWE(Number(v) || 0, unidade) + '"></label>';
    box.innerHTML = lista.map((o, i) =>
      '<div class="po-wall-abertura">' +
      '<div class="po-wall-abertura-top"><select data-ab-idx="' + i + '" data-ab-campo="type">' +
      ['door', 'window', 'passage', 'niche'].map((t) => '<option value="' + t + '"' + (o.type === t ? ' selected' : '') + '>' + tr('wall_editor.op_' + t) + '</option>').join('') +
      '</select><button type="button" class="po-wall-tool po-wall-tool-danger" data-acao="ab-remover" data-idx="' + i + '" title="' + tr('wall_editor.op_remove') + '">&times;</button></div>' +
      '<div class="po-wall-abertura-campos">' + campo(i, 'x_mm', o.x_mm) + campo(i, 'width_mm', o.width_mm) + campo(i, 'sill_mm', o.sill_mm) + campo(i, 'height_mm', o.height_mm) + '</div>' +
      '</div>').join('');
  }

  // ------------------------------------------------------------------------
  // DESENHO
  // ------------------------------------------------------------------------
  // Interseção de duas retas (p + t·d) e (q + u·e). null se paralelas.
  function intersecao(p, d, q, e) {
    const den = d.x * e.z - d.z * e.x;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((q.x - p.x) * e.z - (q.z - p.z) * e.x) / den;
    return { x: p.x + d.x * t, z: p.z + d.z * t };
  }
  // Face externa de cada parede com ESQUADRIA nos cantos do contorno: a face
  // de fora de uma parede encontra a da vizinha na bissetriz, como no 3D
  // (meia-esquadria). Ângulo muito fechado (esquadria maior que 3 espessuras)
  // vira chanfro pra não disparar.
  function poligonoParede(c, i, centro) {
    const a = vIni(c, i), b = vFim(c, i), e = Number(c.paredes[i].thicknessMm) || ESPESSURA_PADRAO;
    const n = normalFora(c, i, centro);
    let fa = { x: a.x + n.x * e, z: a.z + n.z * e };
    let fb = { x: b.x + n.x * e, z: b.z + n.z * e };
    const d = { x: b.x - a.x, z: b.z - a.z };
    const np = nParedes(c);
    const temPrev = c.fechada || i > 0, temNext = c.fechada || i < np - 1;
    // 04/12 (Matt: "não quero que as paredes tenham esse canto quebrado, sempre ângulo reto"):
    // canto de 90° = junta RETA (sem meia-esquadria): a parede pega o quadrado do canto no INÍCIO
    // dela e termina reta no fim — cada parede vira um retângulo. Canto fora de 90° continua em
    // meia-esquadria (senão sobraria um vão em cunha).
    const reto = (dj) => {
      const L = Math.hypot(d.x, d.z) * Math.hypot(dj.x, dj.z);
      return L > 0 && Math.abs((d.x * dj.x + d.z * dj.z) / L) < 0.05;   // 15/12: ~3° (antes 1°: quase-reto saía em 45°)
    };
    let ia = a, fbM = null;
    if (temPrev) {
      const j = (i - 1 + np) % np, ea = Number(c.paredes[j].thicknessMm) || ESPESSURA_PADRAO;
      const nj = normalFora(c, j, centro), aj = vIni(c, j), bj = vFim(c, j);
      const pj = { x: aj.x + nj.x * ea, z: aj.z + nj.z * ea }, dj = { x: bj.x - aj.x, z: bj.z - aj.z };
      const x = intersecao(fa, d, pj, dj);
      if (x && Math.hypot(x.x - a.x, x.z - a.z) <= 3 * Math.max(e, ea)) {
        if (reto(dj)) {
          // Canto reto: a parede começa na linha da anterior que fica MAIS PRA
          // TRÁS (face de fora num L comum; face de dentro num "degrau", onde
          // as espessuras ficam pra lados opostos — 05/12, Matt: "não se
          // conectam perfeitamente, fica um buraco entre uma ponta e outra").
          const comp = Math.hypot(d.x, d.z) || 1;
          const proj = (q) => ((q.x - a.x) * d.x + (q.z - a.z) * d.z) / comp;
          const lIn = intersecao(a, d, aj, dj), lOut = intersecao(a, d, pj, dj);
          const usaFora = !lIn || (lOut && proj(lOut) <= proj(lIn));
          const base = usaFora ? pj : aj;
          const xi = intersecao(a, d, base, dj), xo = intersecao(fa, d, base, dj);
          if (xi) ia = xi;
          if (xo) fa = xo;
        } else fa = x;
      }
    }
    if (temNext) {
      const j = (i + 1) % np, eb = Number(c.paredes[j].thicknessMm) || ESPESSURA_PADRAO;
      const nj = normalFora(c, j, centro), aj = vIni(c, j), bj = vFim(c, j);
      const pj = { x: aj.x + nj.x * eb, z: aj.z + nj.z * eb }, dj = { x: bj.x - aj.x, z: bj.z - aj.z };
      const x = intersecao(fb, d, pj, dj);
      if (x && Math.hypot(x.x - b.x, x.z - b.z) <= 3 * Math.max(e, eb)) { fbM = x; if (!reto(dj)) fb = x; }
    }
    // medida EXTERNA = face de fora, de canto de fora a canto de fora (como se mede por fora)
    const pf = fbM || fb;
    return { pts: [ia, b, fb, fa], n, ext: Math.hypot(pf.x - fa.x, pf.z - fa.z), e };
  }

  // Prévia 3D (05/12): o portal desenha (opts.preview3d); aqui só agenda
  // pra não refazer a cada pixel do arraste.
  let previaTimer = null;
  function agendaPrevia() {
    if (!estado || !estado.preview3d) return;
    clearTimeout(previaTimer);
    previaTimer = setTimeout(() => {
      const el = document.getElementById('po-wall-prev3d');
      if (estado && el) { try { estado.preview3d(exportar(), el); } catch (e) { console.warn('[prévia 3D]', e); } }
    }, 350);
  }

  // VISTA DE FRENTE da parede selecionada (05/12, Matt: "clicar na planta numa
  // parede e visualizar ela de frente, poder trazer um lado pra baixo e outro
  // pra cima, mexer na direita e esquerda na altura e poder digitar"). Vista de
  // DENTRO do ambiente: a ponta que fica à direita de quem olha a parede é a
  // "direita". Altura no começo da parede = ceilingMm, no fim = ceilingFimMm
  // (null = igual ao começo).
  function alturasDaParede(s) {
    const hA = Number(s.p.ceilingMm) > 0 ? Number(s.p.ceilingMm) : estado.ceilingMm;
    const hB = Number(s.p.ceilingFimMm) > 0 ? Number(s.p.ceilingFimMm) : hA;
    const a = vIni(s.c, s.i), b = vFim(s.c, s.i), L = compDe(s.c, s.i) || 1;
    const nf = normalFora(s.c, s.i, centroGeral());      // pra fora; dentro = -nf
    const dir = { x: (b.x - a.x) / L, z: (b.z - a.z) / L };
    const dx = -nf.x, dz = -nf.z;                        // normal pra dentro
    const bNaDireita = (dz * dir.x - dx * dir.z) > 0;   // direita de quem olha = (dentro.z, -dentro.x)
    return { hA, hB, L, bNaDireita, hE: bNaDireita ? hA : hB, hD: bNaDireita ? hB : hA };
  }
  function setAlturasLado(s, hE, hD) {
    const r = alturasDaParede(s);
    const hA = r.bNaDireita ? hE : hD, hB = r.bNaDireita ? hD : hE;
    s.p.ceilingMm = Math.round(hA);
    s.p.ceilingFimMm = Math.abs(hB - hA) >= 1 ? Math.round(hB) : null;
  }
  function desenhaElevacao(stage) {
    const s = selecionada();
    if (!s) return false;
    const unidade = unidadeAtual();
    const r = alturasDaParede(s);
    const L = r.L, Hm = Math.max(r.hE, r.hD, 300);
    const M = Math.max(L, Hm) * 0.12;
    // HTML de verdade (el() cria elemento SVG, que não desenha <div>/<input>)
    const bar = document.createElement('div');
    bar.className = 'po-wall-elev-bar';
    stage.appendChild(bar);
    bar.innerHTML = '<button type="button" class="po-wall-tool" data-acao="elev-sair">&larr; ' + (tr('wall_editor.plan') || 'Planta') + '</button>'
      + '<strong>' + (tr('wall_editor.section_wall') || 'Parede') + ' ' + (s.i + 1) + '</strong>'
      + '<label>' + (tr('wall_editor.height_left') || 'Altura esquerda') + ' <input type="text" inputmode="decimal" id="po-wall-elev-e" value="' + mmParaNumeroWE(r.hE, unidade) + '"> <span class="po-wall-un">' + unidadeAbrevWE(unidade) + '</span></label>'
      + '<label>' + (tr('wall_editor.height_right') || 'Altura direita') + ' <input type="text" inputmode="decimal" id="po-wall-elev-d" value="' + mmParaNumeroWE(r.hD, unidade) + '"> <span class="po-wall-un">' + unidadeAbrevWE(unidade) + '</span></label>';
    const aplica = () => {
      const e = numeroParaMmWE(bar.querySelector('#po-wall-elev-e').value, unidade);
      const d = numeroParaMmWE(bar.querySelector('#po-wall-elev-d').value, unidade);
      if (!(e >= 300) || !(d >= 300)) { desenha(); return; }
      setAlturasLado(s, e, d); desenha();
    };
    bar.querySelectorAll('input').forEach((i) => {
      i.addEventListener('change', aplica);
      i.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); i.blur(); } });
    });
    const svg = el('svg', { class: 'po-wall-svg', viewBox: (-M) + ' ' + (-(Hm + M)) + ' ' + (L + 2 * M) + ' ' + (Hm + 2 * M), preserveAspectRatio: 'xMidYMid meet' }, stage);
    const K = Math.max(L, Hm) + 2 * M, fino = K / 500;
    // chão
    el('line', { x1: -M, y1: 0, x2: L + M, y2: 0, stroke: '#8d8375', 'stroke-width': fino * 2 }, svg);
    // parede (trapézio)
    el('polygon', { points: '0,0 ' + L + ',0 ' + L + ',' + (-r.hD) + ' 0,' + (-r.hE), fill: '#e9e4da', stroke: '#8d8375', 'stroke-width': fino * 1.4 }, svg);
    // portas/janelas (x medido da ponta A; espelha quando A fica à direita)
    (Array.isArray(s.p.openings) ? s.p.openings : []).forEach((o) => {
      const w = Number(o.width_mm) || 0, h = Number(o.height_mm) || 0, y0 = Number(o.sill_mm) || 0;
      let x = Number(o.x_mm) || 0;
      if (!r.bNaDireita) x = L - x - w;
      if (w < 10 || h < 10) return;
      el('rect', { x, y: -(y0 + h), width: w, height: h, fill: o.type === 'window' ? '#d6e8f2' : '#fff', stroke: '#4a7fa8', 'stroke-width': fino }, svg);
    });
    // cotas
    const txt = (x, y, s2, ext) => { const t2 = el('text', Object.assign({ x, y, 'font-size': K / 32, fill: '#6f665a', 'font-family': 'sans-serif', 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, ext || {}), svg); t2.textContent = s2; return t2; };
    // COTA CLICÁVEL (05/12, Matt: "quero clicar aqui e já alterar"): clicar no
    // número abre um campo em cima dele; Enter aplica, Esc cancela.
    const editavel = (t2, valorMm, aplicar) => {
      t2.setAttribute('style', 'cursor:text');
      t2.setAttribute('text-decoration', 'underline');
      t2.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      t2.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const rs = stage.getBoundingClientRect(), rt = t2.getBoundingClientRect();
        const inp = document.createElement('input');
        inp.type = 'text'; inp.inputMode = 'decimal'; inp.className = 'po-wall-cota-edit';
        inp.value = mmParaNumeroWE(valorMm, unidade);
        inp.style.left = (rt.left + rt.width / 2 - rs.left) + 'px';
        inp.style.top = (rt.top + rt.height / 2 - rs.top) + 'px';
        stage.appendChild(inp);
        inp.focus(); inp.select();
        let feito = false;
        const fim = (ok) => {
          if (feito) return; feito = true;
          const v = ok ? numeroParaMmWE(inp.value, unidade) : null;
          inp.remove();
          if (v != null && v > 0) aplicar(v); else desenha();
        };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fim(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fim(false); } });
        inp.addEventListener('blur', () => fim(true));
      });
    };
    editavel(txt(L / 2, M * 0.5, mmParaNumeroWE(L, unidade)), L, (v) => { setComp(s.c, s.i, Math.max(MIN_COMPRIMENTO, v)); desenha(); });
    editavel(txt(-M * 0.5, -r.hE / 2, mmParaNumeroWE(r.hE, unidade), { transform: 'rotate(-90 ' + (-M * 0.5) + ' ' + (-r.hE / 2) + ')' }), r.hE,
      (v) => { const at = alturasDaParede(s); setAlturasLado(s, Math.max(300, v), at.hD); desenha(); });
    editavel(txt(L + M * 0.5, -r.hD / 2, mmParaNumeroWE(r.hD, unidade), { transform: 'rotate(-90 ' + (L + M * 0.5) + ' ' + (-r.hD / 2) + ')' }), r.hD,
      (v) => { const at = alturasDaParede(s); setAlturasLado(s, at.hE, Math.max(300, v)); desenha(); });
    // alças nos dois cantos de cima: arrastar pra cima/baixo muda a altura
    [['e', 0, r.hE], ['d', L, r.hD]].forEach(([lado, x, hh]) => {
      const c = el('circle', { cx: x, cy: -hh, r: K / 70, fill: '#fff', stroke: '#e0921f', 'stroke-width': fino * 2.2, class: 'po-wall-handle', style: 'cursor:ns-resize' }, svg);
      c.addEventListener('pointerdown', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const mover = (e) => {
          const p = paraMm(e);
          if (!p) return;
          let nh = -p.z;
          nh = e.shiftKey ? Math.round(nh) : Math.round(nh / 10) * 10;
          nh = Math.max(300, Math.min(15000, nh));
          const at = alturasDaParede(s);
          // ÍMÃ (05/12, Matt: "quero que ela alinhe quando encontrar a outra"):
          // perto da altura do outro lado (ou do pé-direito do ambiente) gruda
          // nela. Shift = sem ímã.
          if (!e.shiftKey) {
            const tol = Math.max(30, K / 45);
            const alvos = [lado === 'e' ? at.hD : at.hE, estado.ceilingMm].filter((v) => Number(v) > 0);
            const perto = alvos.find((v) => Math.abs(nh - v) <= tol);
            if (perto != null) nh = perto;
          }
          if (lado === 'e') setAlturasLado(s, nh, at.hD); else setAlturasLado(s, at.hE, nh);
          desenha();
        };
        const soltar = () => { removeEventListener('pointermove', mover); removeEventListener('pointerup', soltar); };
        addEventListener('pointermove', mover);
        addEventListener('pointerup', soltar);
      });
    });
    return true;
  }

  function desenha() {
    const stage = document.getElementById('po-wall-stage');
    if (!stage || !estado) return;
    stage.innerHTML = '';
    const btnF = document.getElementById('po-wall-frente-btn');
    if (btnF) btnF.classList.toggle('on', !!estado.elev);
    const btnV = document.getElementById('po-wall-voltar-planta');
    if (btnV) btnV.style.display = estado.elev && selecionada() ? '' : 'none';
    // de frente (05/12): sem OK/Cancelar no rodapé, só "← Planta" no lugar do OK
    const rod = btnV && btnV.closest('.po-wall-footer');
    if (rod) rod.classList.toggle('po-wall-em-frente', !!(estado.elev && selecionada()));
    if (estado.elev && desenhaElevacao(stage)) { agendaPrevia(); return; }
    estado.elev = false;

    // Enquadramento: caixa de todos os cantos + margem de 1,2 m.
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    estado.cadeias.forEach((c) => c.v.forEach((p) => {
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
    }));
    if (!isFinite(x0)) { x0 = -1500; x1 = 1500; z0 = -1500; z1 = 1500; }
    const pisoR = pisoFinal();
    if (pisoR) { x0 = Math.min(x0, pisoR.x0); x1 = Math.max(x1, pisoR.x1); z0 = Math.min(z0, pisoR.z0); z1 = Math.max(z1, pisoR.z1); }
    const M = 1200;
    x0 -= M; z0 -= M; x1 += M; z1 += M;
    // ZOOM NA PLANTA (05/12, Matt: "deixa eu dar zoom no layout da parede"):
    // roda do mouse = zoom no ponto do cursor; arrastar o fundo = mover;
    // duplo clique no fundo = enquadrar tudo de novo. Traços e textos ficam do
    // mesmo tamanho na tela (K dividido pelo zoom).
    const vis = estado.vista || (estado.vista = { s: 1, ox: 0, oz: 0 });
    const bcx = (x0 + x1) / 2 + vis.ox, bcz = (z0 + z1) / 2 + vis.oz;
    const bw = (x1 - x0) / vis.s, bh = (z1 - z0) / vis.s;
    const vx0 = bcx - bw / 2, vz0 = bcz - bh / 2;
    estado._vb = { x0, x1, z0, z1 };
    const svg = el('svg', {
      class: 'po-wall-svg',
      viewBox: vx0 + ' ' + vz0 + ' ' + bw + ' ' + bh,
      preserveAspectRatio: 'xMidYMid meet'
    }, stage);
    const K = Math.max(x1 - x0, z1 - z0) / vis.s;
    estado._K = K;
    const fino = K / 500;
    const unidade = unidadeAtual();

    // Malha de 1 m — a referência de escala.
    const g = el('g', { 'pointer-events': 'none' }, svg);
    const gx0 = Math.min(x0, vx0 - bw), gx1 = Math.max(x1, vx0 + 2 * bw), gz0 = Math.min(z0, vz0 - bh), gz1 = Math.max(z1, vz0 + 2 * bh);
    for (let x = Math.ceil(gx0 / GRID_MM) * GRID_MM; x <= gx1; x += GRID_MM) {
      el('line', { x1: x, y1: gz0, x2: x, y2: gz1, stroke: '#e6e2d9', 'stroke-width': fino }, g);
    }
    for (let z = Math.ceil(gz0 / GRID_MM) * GRID_MM; z <= gz1; z += GRID_MM) {
      el('line', { x1: gx0, y1: z, x2: gx1, y2: z, stroke: '#e6e2d9', 'stroke-width': fino }, g);
    }
    // fundo: arrastar = mover a planta; duplo clique = enquadrar
    svg.addEventListener('pointerdown', (ev) => {
      if (ev.target !== svg || ev.button !== 0) return;
      ev.preventDefault();
      const ini = paraMm(ev);
      if (!ini) return;
      const o0 = { x: vis.ox, z: vis.oz };
      let cur = ini;
      const mover = (e) => {
        const p = paraMm(e);
        if (!p) return;
        // paraMm já usa o viewBox atual: compensa o que a própria vista andou
        cur = { x: p.x - (vis.ox - o0.x), z: p.z - (vis.oz - o0.z) };
        vis.ox = o0.x - (cur.x - ini.x); vis.oz = o0.z - (cur.z - ini.z);
        desenha();
      };
      const soltar = () => { removeEventListener('pointermove', mover); removeEventListener('pointerup', soltar); };
      addEventListener('pointermove', mover);
      addEventListener('pointerup', soltar);
    });
    svg.addEventListener('dblclick', (ev) => { if (ev.target !== svg) return; vis.s = 1; vis.ox = 0; vis.oz = 0; desenha(); });
    // roda do mouse: zoom mantendo parado o ponto sob o cursor (o stage não é
    // recriado, então liga uma vez só)
    if (!stage.__zoomWE) {
      stage.__zoomWE = true;
      stage.addEventListener('wheel', (ev) => {
        if (!estado || !estado._vb) return;
        ev.preventDefault();
        const v = estado.vista, vb = estado._vb;
        const p = paraMm(ev);
        if (!p) return;
        const ns = Math.min(20, Math.max(0.4, v.s * (ev.deltaY < 0 ? 1.15 : 1 / 1.15)));
        const bcx0 = (vb.x0 + vb.x1) / 2, bcz0 = (vb.z0 + vb.z1) / 2;
        const cx = bcx0 + v.ox, cz = bcz0 + v.oz;
        const k = v.s / ns;
        v.ox = p.x + (cx - p.x) * k - bcx0; v.oz = p.z + (cz - p.z) * k - bcz0;
        v.s = ns;
        desenha();
      }, { passive: false });
    }

    // PISO (05/12): o retângulo de sempre, com alça no meio de cada borda pra
    // esticar. Duplo clique na alça = aquela borda volta pro automático.
    if (pisoR) {
      el('rect', { x: pisoR.x0, y: pisoR.z0, width: pisoR.x1 - pisoR.x0, height: pisoR.z1 - pisoR.z0,
        fill: '#d8c3a0', 'fill-opacity': 0.22, stroke: '#a88a5c', 'stroke-width': fino * 1.2,
        'stroke-dasharray': (fino * 6) + ' ' + (fino * 4), 'pointer-events': 'none' }, svg);
      const ext = estado.pisoExt;
      [['x0', pisoR.x0, (pisoR.z0 + pisoR.z1) / 2, 'ew-resize'], ['x1', pisoR.x1, (pisoR.z0 + pisoR.z1) / 2, 'ew-resize'],
       ['z0', (pisoR.x0 + pisoR.x1) / 2, pisoR.z0, 'ns-resize'], ['z1', (pisoR.x0 + pisoR.x1) / 2, pisoR.z1, 'ns-resize']].forEach(([lado, hx, hz, cur]) => {
        const g2 = el('g', { class: 'po-wall-handle', style: 'cursor:' + cur }, svg);
        const horiz = lado[0] === 'z';
        const w = K / 30, h = K / 90;
        el('rect', { x: hx - (horiz ? w : h) / 2, y: hz - (horiz ? h : w) / 2, width: horiz ? w : h, height: horiz ? h : w, rx: h / 2,
          fill: Math.abs(ext[lado]) >= 1 ? '#a88a5c' : '#fff', stroke: '#a88a5c', 'stroke-width': fino * 1.8 }, g2);
        const tt = el('title', {}, g2); tt.textContent = tr('wall_editor.floor_drag') || 'Arraste pra esticar o piso';
        g2.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); iniciaArrastePisoBorda(ev, lado); });
        g2.addEventListener('dblclick', (ev) => { ev.stopPropagation(); ext[lado] = 0; desenha(); });
      });
      const rp = el('text', { x: pisoR.x0, y: pisoR.z1 + K / 38, 'font-size': K / 75, fill: '#9a8a6c', 'font-family': 'Arial, Helvetica, sans-serif', 'pointer-events': 'none' }, svg);
      rp.textContent = (tr('wall_editor.floor') || 'Piso') + ' ' + mmParaNumeroWE(pisoR.x1 - pisoR.x0, unidade) + ' × ' + mmParaNumeroWE(pisoR.z1 - pisoR.z0, unidade);
    }

    const centro = centroGeral();
    estado.cadeias.forEach((c, ci) => {
      const selC = ci === estado.sel.c;
      // Folga de fechamento: linha tracejada entre a última ponta e a primeira.
      // 15/12 (Matt: "muito número, cara de Paint… cara de CAD, mais limpo"): folga só do selecionado
      if (selC && !c.fechada && nParedes(c) >= 2) {
        const a = c.v[0], b = c.v[c.v.length - 1];
        const gap = folga(c);
        if (gap > 0 && gap < K * 0.6) {
          el('line', { x1: a.x, y1: a.z, x2: b.x, y2: b.z, stroke: gap <= FECHA_TOL ? '#3f7d51' : '#b9761a',
            'stroke-width': fino * 1.2, 'stroke-dasharray': (fino * 5) + ' ' + (fino * 5), 'pointer-events': 'none' }, svg);
        }
      }
      for (let i = 0; i < nParedes(c); i++) {
        const p = c.paredes[i];
        const sel = selC && i === estado.sel.i;
        const pol = poligonoParede(c, i, centro);
        const pts = pol.pts.map((q) => q.x.toFixed(1) + ',' + q.z.toFixed(1)).join(' ');
        const poly = el('polygon', Object.assign({
          points: pts,
          fill: sel ? '#f3d29e' : '#dcd8d0',
          'fill-opacity': p.oculta ? 0.12 : 1,
          stroke: sel ? '#c97a12' : '#4a463f',
          'stroke-width': fino * (sel ? 1.8 : 0.9),
          class: 'po-wall-seg'
        }, p.oculta ? { 'stroke-dasharray': (fino * 6) + ' ' + (fino * 4) } : {}), svg);
        // Clicar seleciona; ARRASTAR O CORPO leva o CONTORNO inteiro (o
        // ambiente anda junto). Shift + arrastar destaca esta parede do
        // contorno e leva só ela (vira parede solta).
        poly.addEventListener('pointerdown', (ev) => {
          ev.stopPropagation();
          // duplo clique (contado aqui: o desenho é refeito a cada clique) = de frente
          const agora = Date.now(), ult = estado._ultClique;
          estado._ultClique = { t: agora, c: ci, i };
          if (ult && ult.c === ci && ult.i === i && agora - ult.t < 420) { estado.sel = { c: ci, i }; estado.elev = true; estado._ultClique = null; desenha(); return; }
          estado.sel = { c: ci, i };
          desenha();
          iniciaArrasteCorpo(ev, ci, i);
        });
        // Face interna em traço mais forte: é a linha medida.
        const a = vIni(c, i), b = vFim(c, i);
        el('line', { x1: a.x, y1: a.z, x2: b.x, y2: b.z, stroke: sel ? '#b9761a' : '#2f2c27', 'stroke-width': fino * 1.1, 'pointer-events': 'none' }, svg);
        // Aberturas: vão em branco atravessando a espessura; janela com o
        // traço do vidro no meio; porta com o arco de abertura pra dentro.
        const compI = compDe(c, i) || 1;
        const ux = (b.x - a.x) / compI, uz = (b.z - a.z) / compI;
        const eAb = Number(p.thicknessMm) || ESPESSURA_PADRAO;
        (Array.isArray(p.openings) ? p.openings : []).forEach((o) => {
          const x0 = Math.max(0, Number(o.x_mm) || 0), x1 = Math.min(compI, x0 + (Number(o.width_mm) || 0));
          if (x1 - x0 < 10) return;
          const P = (u, off) => ({ x: a.x + ux * u + pol.n.x * off, z: a.z + uz * u + pol.n.z * off });
          const q4 = [P(x0, -fino), P(x1, -fino), P(x1, eAb + fino), P(x0, eAb + fino)];
          el('polygon', { points: q4.map((q) => q.x.toFixed(1) + ',' + q.z.toFixed(1)).join(' '), fill: '#fff', stroke: '#4a7fa8',
            'stroke-width': fino, 'pointer-events': 'none' }, svg);
          if (o.type === 'window') {
            const m0 = P(x0, eAb / 2), m1 = P(x1, eAb / 2);
            el('line', { x1: m0.x, y1: m0.z, x2: m1.x, y2: m1.z, stroke: '#4a7fa8', 'stroke-width': fino * 1.5, 'pointer-events': 'none' }, svg);
          } else if (o.type === 'door') {
            const w = x1 - x0, h0 = P(x0, 0), fimFolha = P(x0, -w), fimVao = P(x1, 0);
            el('line', { x1: h0.x, y1: h0.z, x2: fimFolha.x, y2: fimFolha.z, stroke: '#4a7fa8', 'stroke-width': fino, 'pointer-events': 'none' }, svg);
            el('path', { d: 'M ' + fimFolha.x + ' ' + fimFolha.z + ' A ' + w + ' ' + w + ' 0 0 ' + (((-pol.n.x) * uz - (-pol.n.z) * ux) > 0 ? 1 : 0) + ' ' + fimVao.x + ' ' + fimVao.z,
              fill: 'none', stroke: '#4a7fa8', 'stroke-width': fino * 0.8, 'stroke-dasharray': (fino * 3) + ' ' + (fino * 2), 'pointer-events': 'none' }, svg);
          }
        });
        // Cota do comprimento, do lado de DENTRO (2026-11-11, Matt: "as
        // paredes quero ver interno o valor, assim nao sei quando fica
        // interno"). O número sempre foi a face interna (canto de dentro a
        // canto de dentro), mas ficava escrito do lado de fora da parede e
        // parecia medida externa. Agora fica colado na linha que ele mede.
        // 04/12 (Matt: "medida sempre no mesmo sentido da parede, paralela"): texto girado com a
        // parede, sempre de pé pra leitura (giro entre −90° e 90°).
        let ang = Math.atan2(b.z - a.z, b.x - a.x) * 180 / Math.PI;
        if (ang > 90) ang -= 180; else if (ang <= -90) ang += 180;
        const gira = (x, y) => 'rotate(' + ang.toFixed(2) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')';
        const tix = (a.x + b.x) / 2 - pol.n.x * (K / (sel ? 30 : 48)), tiy = (a.z + b.z) / 2 - pol.n.z * (K / (sel ? 30 : 48));
        const t = el('text', {
          x: tix, y: tiy, transform: gira(tix, tiy),
          'text-anchor': 'middle',
          'dominant-baseline': 'middle', 'font-size': sel ? K / 30 : K / 58,
          fill: sel ? '#b9761a' : '#3a3730', 'font-family': 'Arial, Helvetica, sans-serif', 'letter-spacing': '0.02em', 'pointer-events': 'none'
        }, svg);
        t.textContent = (sel ? (tr('wall_editor.clear') !== 'wall_editor.clear' ? tr('wall_editor.clear') : ({ en: 'clear', es: 'libre' }[(typeof I18n !== 'undefined' && I18n.getLanguage ? String(I18n.getLanguage()).slice(0, 2) : 'pt')] || 'livre')) + ' ' : '') + mmParaNumeroWE(compDe(c, i), unidade);
        // 15/12 (Matt: "2951 é livre ou tem parede nesse valor? … preciso sempre valor livre"):
        // a selecionada ganha a LINHA DE COTA por dentro, de canto de dentro a canto de
        // dentro, com os traços nas pontas — mostra exatamente o vão livre medido.
        if (sel) {
          const off = K / 70, nx = -pol.n.x, nz = -pol.n.z;
          const c0 = { x: a.x + nx * off, z: a.z + nz * off }, c1 = { x: b.x + nx * off, z: b.z + nz * off };
          el('line', { x1: c0.x, y1: c0.z, x2: c1.x, y2: c1.z, stroke: '#b9761a', 'stroke-width': fino * 1.2, 'pointer-events': 'none' }, svg);
          [[a, c0], [b, c1]].forEach(([v, q]) => el('line', { x1: v.x, y1: v.z, x2: q.x + nx * off * 0.6, y2: q.z + nz * off * 0.6, stroke: '#b9761a', 'stroke-width': fino * 1.2, 'pointer-events': 'none' }, svg));
        }
        // 04/12 (Matt: "coloca a medida dos dois lados da parede sempre"): face de FORA também,
        // do lado de fora da parede, em itálico pra não confundir com a de dentro.
        // medida por FORA só na parede selecionada (limpa a planta)
        if (sel) {
          const tex = (a.x + b.x) / 2 + pol.n.x * (pol.e + K / 40), tey = (a.z + b.z) / 2 + pol.n.z * (pol.e + K / 40);
          const te = el('text', {
            x: tex, y: tey, transform: gira(tex, tey),
            'text-anchor': 'middle',
            'dominant-baseline': 'middle', 'font-size': K / 42, 'font-style': 'italic',
            fill: '#b9761a', 'font-family': 'Arial, Helvetica, sans-serif', 'pointer-events': 'none'
          }, svg);
          te.textContent = mmParaNumeroWE(pol.ext, unidade);
          const tt = el('title', {}, te); tt.textContent = tr('wall_editor.outside') || 'outside';
        }
        const ti = el('title', {}, t); ti.textContent = tr('wall_editor.inside') || 'inside';
      }
      // ÂNGULO EM CADA CANTO CONECTADO (16/12, Matt: "coloca o ângulo de cada
      // parede conectada e deixa ímã em 90 graus, de 45 em 45"). Ângulo de
      // DENTRO do ambiente entre as duas paredes do canto. Verde = múltiplo
      // exato de 45° (esquadro); laranja = fora (ex.: 90.57°), que é o que
      // deixa um móvel torto em relação ao vizinho da outra parede.
      desenhaAngulosCantos(c, svg, K, fino);
      // Alças dos cantos — no contorno selecionado todas; nos outros, as PONTAS
      // LIVRES (15/12, Matt: "ao tentar ligar com a bolinha ela não conecta…
      // com simples cliques a parede deve conectar"): dá pra pegar a ponta de
      // qualquer contorno sem selecionar antes.
      if (!selC) {
        if (!c.fechada && c.v.length >= 2) [0, c.v.length - 1].forEach((k) => {
          const p = c.v[k];
          const circ = el('circle', { cx: p.x, cy: p.z, r: K / 160, fill: '#fff', stroke: '#6f6a60', 'stroke-width': fino * 1.2, class: 'po-wall-handle' }, svg);
          circ.addEventListener('pointerdown', (ev) => { estado.sel = { c: ci, i: k === 0 ? 0 : nParedes(c) - 1 }; iniciaArrasteCanto(ev, ci, k); });
        });
        return;
      }
      c.v.forEach((p, k) => {
        const circ = el('circle', {
          cx: p.x, cy: p.z, r: K / 130, fill: '#fff', stroke: '#c97a12',
          'stroke-width': fino * 1.6, class: 'po-wall-handle'
        }, svg);
        circ.addEventListener('pointerdown', (ev) => iniciaArrasteCanto(ev, ci, k));
      });
      // Número do canto/parede selecionada (giro é "em relação à anterior")
    });

    // ÍMÃ (15/12): durante o arraste, os pontos de encaixe aparecem e o que vai
    // grudar fica verde.
    if (estado._snapAlvos) {
      estado._snapAlvos.forEach((a) => {
        if (a.tipo === 'f') return;
        el('circle', { cx: a.x, cy: a.z, r: K / 160, fill: a.tipo === 'v' ? '#e0921f' : '#8d8375', 'fill-opacity': 0.55, 'pointer-events': 'none' }, svg);
      });
    }
    if (estado._snap) {
      const a = estado._snap;
      if (a.tipo === 'f' && a.l) el('line', { x1: a.l.a.x, y1: a.l.a.z, x2: a.l.b.x, y2: a.l.b.z, stroke: '#2f9e5b', 'stroke-width': fino * 3, 'pointer-events': 'none' }, svg);
      el('circle', { cx: a.x, cy: a.z, r: K / 60, fill: 'none', stroke: '#2f9e5b', 'stroke-width': fino * 3, 'pointer-events': 'none' }, svg);
    }

    // Painel lateral — valores na unidade escolhida pelo cliente.
    const s = selecionada();
    const q0 = (id) => document.getElementById(id);
    // CAMPO SENDO DIGITADO NÃO É REESCRITO (24/11, Matt: "não tá aceitando
    // parede com fração, nem deixa eu colocar espaço pra fração vir depois").
    // A altura aplica a cada tecla (input) e redesenha; o redesenho escrevia o
    // número de volta no campo ("94 " virava "94") e apagava o espaço antes do
    // "1/2". Agora o campo com o cursor fica como a pessoa digitou; ao sair
    // dele (change/blur) o valor é formatado normalmente.
    const q = (id) => {
      const el = q0(id);
      if (el && el === document.activeElement && el.tagName === 'INPUT') {
        return new Proxy(el, { set(alvo, k, v) { if (k === 'value') return true; alvo[k] = v; return true; },
          get(alvo, k) { const v = alvo[k]; return typeof v === 'function' ? v.bind(alvo) : v; } });
      }
      return el;
    };
    if (s) {
      q('po-wall-comp').value = mmParaNumeroWE(compDe(s.c, s.i), unidade);
      q('po-wall-ang').value = arred(giroDe(s.c, s.i), 2);
      q('po-wall-ang-rotulo').textContent = (s.i === 0 && !s.c.fechada) ? tr('wall_editor.angle') : tr('wall_editor.turn');
      q('po-wall-esp').value = mmParaNumeroWE(Number(s.p.thicknessMm) || ESPESSURA_PADRAO, unidade);
      const alturaMm = s.p.ceilingMm || estado.ceilingMm || '';
      q('po-wall-pd').value = alturaMm === '' ? '' : mmParaNumeroWE(alturaMm, unidade);
      const titulo = q('po-wall-side-title');
      if (titulo) titulo.textContent = tr('wall_editor.section_wall') + ' ' + (s.i + 1) + '/' + nParedes(s.c);
      const gapEl = q('po-wall-gap');
      const btnFechar = q('po-wall-fechar');
      if (gapEl) {
        if (s.c.fechada) {
          gapEl.textContent = tr('wall_editor.gap_closed', { n: nParedes(s.c) });
          gapEl.className = 'po-wall-hint po-wall-gap ok';
        } else if (nParedes(s.c) >= 2) {
          const gap = folga(s.c);
          gapEl.textContent = tr('wall_editor.gap_open', { d: mmParaNumeroWE(gap, unidade), u: unidadeAbrevWE(unidade) });
          gapEl.className = 'po-wall-hint po-wall-gap ' + (gap <= FECHA_TOL ? 'ok' : 'warn');
        } else {
          gapEl.textContent = '';
          gapEl.className = 'po-wall-hint po-wall-gap';
        }
      }
      if (btnFechar) btnFechar.disabled = s.c.fechada || nParedes(s.c) < 2;
    }
    desenhaListaAberturas(s, unidade);
    if (q('po-wall-teto')) q('po-wall-teto').value = estado.ceilingMm ? mmParaNumeroWE(estado.ceilingMm, unidade) : '';
    if (q('po-wall-rodape')) q('po-wall-rodape').value = mmParaNumeroWE(estado.baseboardMm || 0, unidade);
    ['po-wall-comp-un', 'po-wall-esp-un', 'po-wall-pd-un', 'po-wall-teto-un', 'po-wall-rodape-un'].forEach((id) => {
      const rotulo = q(id);
      if (rotulo) rotulo.textContent = unidadeAbrevWE(unidade);
    });
    const resumo = q('po-wall-resumo');
    if (resumo) {
      let n = 0, total = 0;
      estado.cadeias.forEach((c) => { for (let i = 0; i < nParedes(c); i++) { n++; total += compDe(c, i); } });
      resumo.textContent = tr('wall_editor.summary', { n, m: mmParaNumeroWE(total, unidade), u: unidadeAbrevWE(unidade) }) +
        (estado.cadeias.length > 1 ? ' · ' + tr('wall_editor.chains', { c: estado.cadeias.length }) : '');
    }
    agendaPrevia();
  }

  // ------------------------------------------------------------------------
  // ARRASTE
  // ------------------------------------------------------------------------
  // O SVG É PROCURADO A CADA MOVIMENTO, de propósito: desenha() reconstrói o
  // SVG inteiro a cada quadro, então o elemento capturado no pointerdown fica
  // órfão já no primeiro movimento (getScreenCTM() de SVG fora do documento
  // devolve null e a ponta congela).
  function paraMm(e) {
    const svg = document.querySelector('#po-wall-stage svg');
    if (!svg || !svg.getScreenCTM) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, z: p.y };
  }

  // ------------------------------------------------------------------------
  // ÍMÃ DE ENCAIXE (15/12/2026, solicitação #00002 — Matt: "não tem um ímã de
  // encaixe nos pontos de uma parede e outra, ao tentar ligar com a bolinha
  // ela não conecta. As junções ficam estranhas, algumas formam um ângulo de
  // 45, outras fica parede sobre a outra. Tudo deve ficar bem acabado, e as
  // conexões bem fáceis, com simples cliques"). A espessura NÃO muda.
  // Alvos (de qualquer contorno, aberto ou fechado):
  //   'v' canto de dentro de outra parede (ponta livre de contorno aberto =
  //       EMENDA de verdade; ponta do próprio contorno = FECHA o ambiente);
  //   'p' canto de FORA de uma parede (esquina externa);
  //   'f' FACE de uma parede (junção em T): a face do lado de onde a parede
  //       que está sendo arrastada vem — nunca atravessa a espessura.
  // Pontos ganham das faces quando estão perto.
  // ------------------------------------------------------------------------
  // Deslocamentos dos "pontos" de um canto em relação ao canto de dentro:
  // [0] = o próprio canto; + canto de fora de cada parede que chega/sai dele;
  // + a esquina de fora combinada (as duas espessuras). Assim QUALQUER ponta
  // da faixa da parede encaixa, não só a linha de dentro.
  function pontosDoCanto(c, k, centro) {
    const out = [{ dx: 0, dz: 0 }];
    const np = nParedes(c), n = c.v.length;
    const ws = [];
    if (k > 0 || c.fechada) ws.push(k > 0 ? k - 1 : np - 1);
    if (k < n - 1 || c.fechada) ws.push(k % Math.max(1, np));
    const vs = ws.filter((w) => w >= 0 && w < np).map((w) => {
      const nf = normalFora(c, w, centro), e = Number(c.paredes[w].thicknessMm) || ESPESSURA_PADRAO;
      return { dx: nf.x * e, dz: nf.z * e };
    });
    vs.forEach((v) => out.push(v));
    if (vs.length === 2) out.push({ dx: vs[0].dx + vs[1].dx, dz: vs[0].dz + vs[1].dz });
    return out;
  }
  function raioIma() { return Math.max(RAIO_JUNCAO, (estado._K || 6000) / 28); }
  // excluir(oc, ov) -> true = canto que não conta; excluirParede(oc, i) idem.
  // lado(wall) -> ponto de referência pra escolher a face (o lado de onde vem).
  function alvosIma(excluirCanto, excluirParede, ref) {
    const centro = centroGeral();
    const out = [];
    estado.cadeias.forEach((o, oc) => {
      const n = o.v.length;
      o.v.forEach((p, ov) => {
        if (excluirCanto(oc, ov)) return;
        out.push({ tipo: 'v', x: p.x, z: p.z, ci: oc, k: ov, ponta: !o.fechada && (ov === 0 || ov === n - 1) });
      });
      for (let i = 0; i < nParedes(o); i++) {
        if (excluirParede(oc, i)) continue;
        const a = vIni(o, i), b = vFim(o, i);
        const e = Number(o.paredes[i].thicknessMm) || ESPESSURA_PADRAO;
        const nf = normalFora(o, i, centro);
        const pol = poligonoParede(o, i, centro);
        [pol.pts[2], pol.pts[3]].forEach((q) => out.push({ tipo: 'p', x: q.x, z: q.z }));
        // 15/12, 2ª rodada (Matt: "preciso ponto em todos os lados da parede"):
        // as DUAS faces (de dentro e de fora) viram alvo, e a reta continua além
        // das pontas — dá pra alinhar uma parede na mesma linha da outra.
        [0, e].forEach((off) => out.push({ tipo: 'f', l: { a: { x: a.x + nf.x * off, z: a.z + nf.z * off }, b: { x: b.x + nf.x * off, z: b.z + nf.z * off } } }));
        void ref;
      }
    });
    return out;
  }
  // Melhor alvo pro ponto (x,z): {x, z, ...alvo} ou null.
  function melhorAlvo(alvos, x, z) {
    const R = raioIma();
    let best = null, bs = Infinity;
    const faces = [];
    alvos.forEach((a) => {
      if (a.tipo === 'f') {
        const dx = a.l.b.x - a.l.a.x, dz = a.l.b.z - a.l.a.z, L2 = dx * dx + dz * dz;
        if (L2 < 1) return;
        const t = ((x - a.l.a.x) * dx + (z - a.l.a.z) * dz) / L2;
        // além das pontas vale até 1 comprimento (reta da face prolongada)
        if (t < -1 || t > 2) return;
        const tt = t;
        const px = a.l.a.x + dx * tt, pz = a.l.a.z + dz * tt;
        const d = Math.hypot(px - x, pz - z);
        if (d < R) faces.push(a);
        // face sozinha perde pra canto/cruzamento perto (penalidade fixa)
        if (d < R && d * 1.6 + R * 0.3 < bs) { bs = d * 1.6 + R * 0.3; best = Object.assign({}, a, { x: px, z: pz }); }
        return;
      }
      const d = Math.hypot(a.x - x, a.z - z);
      const sc = a.tipo === 'v' ? (a.ponta ? d * 0.5 : d) : d * 1.1;   // ponta livre (emendar) ganha
      if (d < R && sc < bs) { bs = sc; best = a; }
    });
    // duas faces perto ao mesmo tempo: o cruzamento delas é o encaixe (canto exato)
    for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) {
      const f = faces[i].l, g = faces[j].l;
      const X = intersecao(f.a, { x: f.b.x - f.a.x, z: f.b.z - f.a.z }, g.a, { x: g.b.x - g.a.x, z: g.b.z - g.a.z });
      if (!X) continue;
      const d = Math.hypot(X.x - x, X.z - z);
      if (d < R && d * 0.5 < bs) { bs = d * 0.5; best = { tipo: 'p', x: X.x, z: X.z }; }
    }
    return best;
  }

  // Corpo: translada o CONTORNO inteiro. Shift: destaca a parede do contorno
  // (vira solta) e leva só ela.
  function iniciaArrasteCorpo(ev, ci, i) {
    ev.preventDefault();
    const ini = paraMm(ev);
    if (!ini) return;
    let c = estado.cadeias[ci];
    if (!c) return;
    if (ev.shiftKey && nParedes(c) > 1) {
      const a = vIni(c, i), b = vFim(c, i), p = c.paredes[i];
      remover();                                   // tira do contorno (mantém seleção coerente)
      const solta = { fechada: false, v: [{ x: a.x, z: a.z }, { x: b.x, z: b.z }], paredes: [p] };
      estado.cadeias.push(solta);
      estado.sel = { c: estado.cadeias.length - 1, i: 0 };
      ci = estado.sel.c; c = solta;
      desenha();
    }
    const base = c.v.map((p) => ({ x: p.x, z: p.z }));
    let andou = false;
    // ÍMÃ do ambiente inteiro (15/12): qualquer canto do contorno arrastado
    // encaixa num canto/face de OUTRO contorno — juntar dois ambientes.
    const cm = base.reduce((acc, q) => ({ x: acc.x + q.x / base.length, z: acc.z + q.z / base.length }), { x: 0, z: 0 });
    let alvos = null;
    const mover = (e) => {
      const p = paraMm(e);
      if (!p) return;
      let dx = p.x - ini.x, dz = p.z - ini.z;
      if (Math.abs(dx) < 2 && Math.abs(dz) < 2 && !andou) return;  // clique puro
      andou = true;
      if (!e.shiftKey) { dx = Math.round(dx / SNAP_MM) * SNAP_MM; dz = Math.round(dz / SNAP_MM) * SNAP_MM; }
      estado._snap = null;
      if (!e.shiftKey && estado.cadeias.length > 1) {
        const meu = estado.cadeias.indexOf(c);
        if (!alvos) alvos = alvosIma((oc) => oc === meu, (oc) => oc === meu, () => ({ x: cm.x + dx, z: cm.z + dz }));
        let melhor = null, md = Infinity;
        if (!c._ptsIma) { const ce = centroGeral(); c._ptsIma = base.map((q, k) => pontosDoCanto(c, k, ce)); }
        base.forEach((q, k) => (c._ptsIma[k] || [{ dx: 0, dz: 0 }]).forEach((o) => {
          const px = q.x + o.dx + dx, pz = q.z + o.dz + dz;
          const a = melhorAlvo(alvos, px, pz);
          if (!a) return;
          const d = Math.hypot(a.x - px, a.z - pz);
          if (d < md) { md = d; melhor = { a, px: q.x + o.dx, pz: q.z + o.dz }; }
        }));
        if (melhor) { dx = melhor.a.x - melhor.px; dz = melhor.a.z - melhor.pz; estado._snap = melhor.a; }
      }
      c.v.forEach((q, k) => { q.x = base[k].x + dx; q.z = base[k].z + dz; });
      desenha();
    };
    const soltar = () => {
      removeEventListener('pointermove', mover);
      removeEventListener('pointerup', soltar);
      delete c._ptsIma;
      if (estado) { estado._snap = null; desenha(); }
    };
    addEventListener('pointermove', mover);
    addEventListener('pointerup', soltar);
  }

  // Canto: move SÓ aquele vértice — mexe nas duas paredes dele e em mais
  // nenhuma. Ímãs: malha de 50 mm, 45° em relação ao canto anterior, e
  // JUNÇÃO — soltar a ponta de um contorno aberto em cima da ponta de outro
  // emenda os dois (o único "ligar pontos" que existe, e só quando é pedido).
  // Shift solta todos os ímãs.
  // DESGRUDAR um canto (Matt, 22/09: "grudei sem querer nesse ponto, não tem
  // como desgrudar"): Shift + arrastar o canto abre o contorno ali. Contorno
  // fechado vira aberto com a abertura nesse canto; contorno aberto parte em
  // dois. A ponta que vai com o mouse é a da parede SELECIONADA; a outra
  // parede fica com a cópia do canto, parada. Devolve {ci, k} de quem arrasta.
  function desgrudar(ci, k) {
    const c = estado.cadeias[ci];
    const n = c.v.length, np = nParedes(c);
    const selI = estado.sel.c === ci ? estado.sel.i : null;
    if (c.fechada) {
      // reordena pra abertura ficar em k: paredes k..n-1, 0..k-1
      const v = c.v.slice(k).concat(c.v.slice(0, k)).map((p) => ({ x: p.x, z: p.z }));
      v.push({ x: c.v[k].x, z: c.v[k].z });                 // cópia do canto no fim
      const paredes = c.paredes.slice(k).concat(c.paredes.slice(0, k));
      c.v = v; c.paredes = paredes; c.fechada = false;
      // parede que CHEGA em k era a k-1 (agora a última) → arrasta a ponta final;
      // parede que SAI de k era a k (agora a primeira) → arrasta v[0]
      const chega = selI != null && selI === (k - 1 + np) % np;
      estado.sel = { c: ci, i: chega ? np - 1 : 0 };
      return { ci, k: chega ? np : 0 };
    }
    if (k === 0 || k === n - 1) return { ci, k };             // já é ponta livre
    const A = { fechada: false, v: c.v.slice(0, k + 1), paredes: c.paredes.slice(0, k) };
    const B = { fechada: false, v: c.v.slice(k).map((p) => ({ x: p.x, z: p.z })), paredes: c.paredes.slice(k) };
    estado.cadeias.splice(ci, 1, A, B);
    const chega = selI == null || selI <= k - 1;              // selecionada estava antes do canto?
    if (chega) { estado.sel = { c: ci, i: Math.max(0, k - 1) }; return { ci, k: A.v.length - 1 }; }
    estado.sel = { c: ci + 1, i: 0 }; return { ci: ci + 1, k: 0 };
  }

  // Ângulo de dentro em cada canto que liga duas paredes (16/12).
  function anguloInternoCanto(c, k) {
    const n = c.v.length;
    const kp = k > 0 ? k - 1 : (c.fechada ? n - 1 : -1);
    const kn = k < n - 1 ? k + 1 : (c.fechada ? 0 : -1);
    if (kp < 0 || kn < 0) return null;
    const v = c.v[k], a = c.v[kp], b = c.v[kn];
    const ux = a.x - v.x, uz = a.z - v.z, wx = b.x - v.x, wz = b.z - v.z;
    const lu = Math.hypot(ux, uz), lw = Math.hypot(wx, wz);
    if (lu < 1 || lw < 1) return null;
    let ang = Math.acos(Math.max(-1, Math.min(1, (ux * wx + uz * wz) / (lu * lw)))) * 180 / Math.PI;
    let bx = ux / lu + wx / lw, bz = uz / lu + wz / lw;              // bissetriz (lado menor)
    if (c.fechada && n >= 3) {
      // orientação do contorno (área com sinal) decide se o canto é côncavo
      let area = 0;
      for (let i = 0; i < n; i++) { const p = c.v[i], q = c.v[(i + 1) % n]; area += p.x * q.z - q.x * p.z; }
      const cruz = (v.x - a.x) * (b.z - v.z) - (v.z - a.z) * (b.x - v.x);
      if (cruz * area < 0) { ang = 360 - ang; bx = -bx; bz = -bz; }  // canto pra dentro do ambiente
    }
    const lb = Math.hypot(bx, bz);
    if (lb < 1e-6) { bx = -uz / lu; bz = ux / lu; } else { bx /= lb; bz /= lb; }
    return { ang, bx, bz };
  }
  function desenhaAngulosCantos(c, svg, K, fino) {
    c.v.forEach((v, k) => {
      const r = anguloInternoCanto(c, k);
      if (!r) return;
      const esquadro = Math.abs(r.ang - Math.round(r.ang / 45) * 45) < 0.05;
      const d = K / 26;
      const tx = v.x + r.bx * d, tz = v.z + r.bz * d;
      const t = el('text', { x: tx, y: tz, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': K / 70,
        'font-weight': esquadro ? 'normal' : 'bold', fill: esquadro ? '#3f7d51' : '#c9530f',
        'font-family': 'Arial, Helvetica, sans-serif', 'pointer-events': 'none' }, svg);
      const casas = esquadro ? 0 : 2;
      t.textContent = (esquadro ? Math.round(r.ang) : arred(r.ang, casas)) + '°';
    });
  }

  // ÍMÃ DE 45° NOS DOIS LADOS DO CANTO ARRASTADO (16/12). Antes só a parede
  // ANTERIOR grudava em múltiplo de 45° (e em ângulo absoluto); a seguinte
  // ficava solta, então arrastar um canto de ambiente fechado deixava o
  // vizinho com 90.57°. Agora cada uma das duas paredes do canto gruda em
  // 45/90/135/180° em relação à parede que vem antes dela (o ângulo que
  // aparece no canto) — ou ao absoluto se não houver parede antes — e, se as
  // duas grudam, o canto vai pro cruzamento das duas retas.
  function imaAnguloCanto(c, k, x, z) {
    const n = c.v.length;
    const idx = (j) => (c.fechada ? ((j % n) + n) % n : j);
    const ok = (j) => c.fechada || (j >= 0 && j < n);
    const kp = idx(k - 1), kpp = idx(k - 2), kn = idx(k + 1), knn = idx(k + 2);
    const tol = SNAP_ANGULO_GRAUS;
    // 1º o esquadro da planta (0/45/90° absolutos — sala no prumo); se não
    // pegar, 45/90° em relação à parede de antes (sala girada de propósito)
    const gruda = (ang, ref) => {
      const tenta = (r) => { const alvo = r + Math.round(norm180(ang - r) / 45) * 45; return Math.abs(norm180(ang - alvo)) <= tol ? alvo : null; };
      const abs = tenta(0);
      return abs != null ? abs : tenta(ref);
    };
    let rP = null, rN = null;
    if (ok(k - 1) && kp !== k) {
      const base = c.v[kp];
      const ref = (ok(k - 2) && kpp !== k && kpp !== kp) ? anguloEntre(c.v[kpp], base) : 0;
      const a = gruda(anguloEntre(base, { x, z }), ref);
      if (a != null) rP = { p: base, a };
    }
    if (ok(k + 1) && kn !== k) {
      const base = c.v[kn];
      const ref = (ok(k + 2) && knn !== k && knn !== kn) ? anguloEntre(c.v[knn], base) : 0;
      const a = gruda(anguloEntre(base, { x, z }), ref);
      if (a != null) rN = { p: base, a };
    }
    const dirDe = (g) => ({ x: Math.cos(g * Math.PI / 180), z: -Math.sin(g * Math.PI / 180) });
    const projeta = (r) => {
      const d = dirDe(r.a);
      const t = Math.max(MIN_COMPRIMENTO, (x - r.p.x) * d.x + (z - r.p.z) * d.z);
      return { x: r.p.x + d.x * t, z: r.p.z + d.z * t };
    };
    if (rP && rN) {
      const d1 = dirDe(rP.a), d2 = dirDe(rN.a);
      const den = d1.x * d2.z - d1.z * d2.x;
      if (Math.abs(den) > 1e-6) {
        const t = ((rN.p.x - rP.p.x) * d2.z - (rN.p.z - rP.p.z) * d2.x) / den;
        const q = { x: rP.p.x + d1.x * t, z: rP.p.z + d1.z * t };
        if (t > 0 && Math.hypot(q.x - x, q.z - z) <= Math.max(300, SNAP_MM * 6)) return q;
      }
    }
    if (rP && rN) {
      // sem cruzamento bom: fica com a que pede o menor deslocamento
      const qa = projeta(rP), qb = projeta(rN);
      return Math.hypot(qa.x - x, qa.z - z) <= Math.hypot(qb.x - x, qb.z - z) ? qa : qb;
    }
    if (rP) return projeta(rP);
    if (rN) return projeta(rN);
    return { x, z };
  }

  function iniciaArrasteCanto(ev, ci, k) {
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.shiftKey) {
      const r = desgrudar(ci, k);
      ci = r.ci; k = r.k;
      desenha();
    }
    const c = estado.cadeias[ci];
    if (!c) return;
    const n = c.v.length;
    const ehPonta = !c.fechada && (k === 0 || k === n - 1);
    let alvoJuncao = null;
    // vizinhos do canto (as paredes que mexem junto não são alvo)
    const kPrev = k > 0 ? k - 1 : (c.fechada ? n - 1 : -1);
    const kNext = k < n - 1 ? k + 1 : (c.fechada ? 0 : -1);
    const wPrev = k > 0 ? k - 1 : (c.fechada ? nParedes(c) - 1 : -1);
    const wNext = (c.fechada || k < n - 1) ? (k % Math.max(1, nParedes(c))) : -1;
    const fixo = kPrev >= 0 ? c.v[kPrev] : (kNext >= 0 ? c.v[kNext] : null);
    estado._snapAlvos = alvosIma(
      // do próprio contorno só vale a OUTRA PONTA (fechar o ambiente)
      (oc, ov) => oc === ci && !(ehPonta && nParedes(c) >= 3 && ov === (k === 0 ? n - 1 : 0)),
      (oc, i) => oc === ci && (i === wPrev || i === wNext),
      () => fixo);
    const pts = pontosDoCanto(c, k, centroGeral());
    // a outra ponta do próprio contorno aberto (pra FECHAR o ambiente) conta como alvo
    if (ehPonta && nParedes(c) >= 3) {
      const ko = k === 0 ? n - 1 : 0;
      if (!estado._snapAlvos.some((a) => a.tipo === 'v' && a.ci === ci && a.k === ko)) estado._snapAlvos.push({ tipo: 'v', x: c.v[ko].x, z: c.v[ko].z, ci, k: ko, ponta: true });
    }
    const mover = (e) => {
      const mm = paraMm(e);
      if (!mm) return;
      let x = mm.x, z = mm.z;
      const livre = e.shiftKey;
      if (!livre) { x = Math.round(x / SNAP_MM) * SNAP_MM; z = Math.round(z / SNAP_MM) * SNAP_MM; }
      // ímã de 45° nas DUAS paredes do canto (16/12, ver imaAnguloCanto)
      if (!livre) { const q = imaAnguloCanto(c, k, x, z); x = q.x; z = q.z; }
      alvoJuncao = null;
      estado._snap = null;
      if (!livre) {
        let melhor = null, md = Infinity;
        (pts || [{ dx: 0, dz: 0 }]).forEach((o, oi) => {
          const a = melhorAlvo(estado._snapAlvos || [], x + o.dx, z + o.dz);
          if (!a) return;
          const d = Math.hypot(a.x - (x + o.dx), a.z - (z + o.dz)) + (oi === 0 ? 0 : 1);   // empate: canto de dentro ganha
          if (d < md) { md = d; melhor = { a, o, oi }; }
        });
        if (melhor) {
          x = melhor.a.x - melhor.o.dx; z = melhor.a.z - melhor.o.dz; estado._snap = melhor.a;
          if (melhor.oi === 0 && melhor.a.tipo === 'v' && ehPonta && melhor.a.ponta) alvoJuncao = { cadeia: melhor.a.ci, k: melhor.a.k, x: melhor.a.x, z: melhor.a.z };
        }
      }
      // não deixa a parede virar ponto
      const vizs = [];
      if (k > 0) vizs.push(c.v[k - 1]); else if (c.fechada) vizs.push(c.v[n - 1]);
      if (k < n - 1) vizs.push(c.v[k + 1]); else if (c.fechada) vizs.push(c.v[0]);
      if (vizs.some((p) => Math.hypot(x - p.x, z - p.z) < MIN_COMPRIMENTO)) return;
      c.v[k].x = x; c.v[k].z = z;
      desenha();
    };
    const soltar = () => {
      removeEventListener('pointermove', mover);
      removeEventListener('pointerup', soltar);
      if (!estado) return;
      estado._snap = null; estado._snapAlvos = null;
      if (alvoJuncao && alvoJuncao.cadeia === ci) fechaNaPonta(ci, k);
      else if (alvoJuncao) juntar(ci, k, alvoJuncao.cadeia, alvoJuncao.k);
      else desenha();
    };
    addEventListener('pointermove', mover);
    addEventListener('pointerup', soltar);
  }
  // FECHAR pela bolinha (15/12): soltar uma ponta em cima da outra ponta do
  // mesmo contorno fecha o ambiente (o canto vira um só).
  function fechaNaPonta(ci, k) {
    const c = estado.cadeias[ci];
    if (!c || c.fechada || nParedes(c) < 3) { desenha(); return; }
    if (k === 0) { c.v.shift(); c.paredes.push(c.paredes.shift()); }
    else c.v.pop();
    c.fechada = true;
    estado.sel = { c: ci, i: Math.min(estado.sel.i, nParedes(c) - 1) };
    desenha();
  }
  // Emenda dois contornos abertos pela ponta: A (ponta k) + B (ponta ok).
  // Resultado: um contorno só, A depois B, orientado pra ponta de A ser o fim.
  function juntar(ca, ka, cb, kb) {
    const A = estado.cadeias[ca], B = estado.cadeias[cb];
    if (!A || !B || A === B) return;
    let va = A.v.map((p) => ({ x: p.x, z: p.z })), pa = A.paredes.slice();
    let vb = B.v.map((p) => ({ x: p.x, z: p.z })), pb = B.paredes.slice();
    // Inverter o contorno inverte o sentido de cada parede: espelha as aberturas.
    if (ka === 0) { pa = pa.map((p, i) => espelhaAberturas(Object.assign({}, p), compDe(A, i))); va.reverse(); pa.reverse(); }
    if (kb !== 0) { pb = pb.map((p, i) => espelhaAberturas(Object.assign({}, p), compDe(B, i))); vb.reverse(); pb.reverse(); }
    vb.shift();                                              // o canto é um só
    const novo = { fechada: false, v: va.concat(vb), paredes: pa.concat(pb) };
    const selI = pa.length - 1;
    estado.cadeias = estado.cadeias.filter((c) => c !== A && c !== B);
    estado.cadeias.push(novo);
    estado.sel = { c: estado.cadeias.length - 1, i: selI };
    desenha();
  }

  // Troca de idioma com o modal ABERTO: re-traduz na hora e redesenha.
  if (typeof I18n !== 'undefined' && I18n && I18n.onLanguageChange) {
    I18n.onLanguageChange(() => {
      const m = document.getElementById('po-wall-editor-modal');
      if (!m || !m.classList.contains('open')) return;
      traduzModal(m);
      if (estado) desenha();
    });
  }

  global.WallEditor = { open, padrao, _importar: importar };
})(typeof window !== 'undefined' ? window : this);
