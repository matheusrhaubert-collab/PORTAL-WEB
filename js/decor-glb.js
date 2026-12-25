/* ==========================================================================
 * DECORAÇÃO COM MODELO 3D PRONTO (.glb) — 2026-11-28
 * Matt: "preciso uma coleção de decorações: vaso, TVs, geladeiras, fogões,
 * coifas, micros, vaso sanitário, chuveiro, box..." + "segue nas decorações,
 * vamos testar".
 *
 * Peça de catálogo com components.shape_type = 'decor_glb' e
 * components.model_path = caminho do arquivo (ex.: 'assets/decoracao/cozinha/
 * kitchenfridge.glb'). O modelo é ESTICADO pra caber exatamente em W × H × D
 * da peça (base em y = 0, centrado em X/Z, frente pra +Z — mesmo padrão dos
 * DECOR_BUILDERS de viewer3d.js/photoreal.js).
 *
 * - Editor (viewer3d.js, THREE r128 global): carrega com THREE.GLTFLoader
 *   (baixado do CDN no 1º uso). Enquanto não chega, mostra uma caixa cinza
 *   translúcida; quando chega, troca pelo modelo (o laço de desenho do viewer
 *   redesenha sozinho).
 * - Foto realista (photoreal.js, outro THREE): não carrega nada — CONVERTE o
 *   modelo que o editor já carregou (copia geometria e cor). Sem o modelo no
 *   cache: caixa cinza.
 * Decoração não entra em preço/pedido (pricing.js ignora decor_* sem item
 * comprado).
 * ========================================================================== */
(function () {
  'use strict';
  const CDN_LOADER = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js';
  const cache = {};        // url -> { cena (r128), caixa: {min,max,size} } | null (falhou)
  const pendentes = {};    // url -> Promise
  const esperando = {};    // url -> [grupos r128 esperando o modelo]
  let loaderPromise = null;

  // ---- PADRÃO NOVO (24/12, Matt: "atualiza todas as decorações, com opções de
  // cor pra cada uma") ---- modelos da Legno em assets/decoracao/legno/, cada
  // cor é um ARQUIVO próprio (tecido, couro, inox… com os materiais de verdade),
  // então não passam pelo tingimento abaixo. No model_path, {inox|preto} vira a
  // opção que combina com a cor escolhida no módulo; cor desconhecida (projeto
  // antigo) = a primeira opção.
  const FIEL = /assets\/decoracao\/legno\//;
  const OPCAO_DA_COR = [
    ['menta', /menta|mint/i], ['creme', /creme|cream/i], ['rosa', /rosa\b|pink/i], ['azulceu', /azul c[eé]u|azul claro|sky blue|light blue/i], ['vermelho', /vermelh|\bred\b/i], // linha retrô (25/12)
    ['inox', /inox|stainless/i], ['caramelo', /caramelo|caramel/i], ['couropreto', /couro preto|black leather/i],
    ['offwhite', /off.?white/i], ['grafite', /grafite|graphite/i], ['bege', /bege|beige|palha|straw|pedra clara|light stone/i], ['cinza', /cinza|gr[ae]y/i],
    ['nogueira', /nogueira|walnut|decor madeira/i], ['carvalho', /carvalho|oak/i], ['dourado', /dourad|gold|brass/i],
    ['preto', /pret[oa]|black/i], ['branco', /branc[oa]|white/i], ['offwhite', /branc[oa]|white/i]
  ];
  function resolveCor(path, part) {
    return String(path || '').replace(/\{([^}]*)\}/, (_, lista) => {
      const ops = lista.split('|');
      const nome = String((part && part.color && part.color.name) || '');
      const bate = OPCAO_DA_COR.find(([k, re]) => ops.includes(k) && re.test(nome));
      return bate ? bate[0] : ops[0];
    });
  }

  function urlDe(path, part) {
    const p = resolveCor(path, part).trim();
    if (!p) return '';
    if (/^https?:/i.test(p)) return p;
    // portal.html fica na raiz; o ERP em /erp/ — sobe uma pasta
    const naErp = /\/erp\//.test(location.pathname || '');
    return (naErp ? '../' : '') + p.replace(/^\/+/, '');
  }

  function garanteLoader() {
    if (typeof THREE === 'undefined') return Promise.reject(new Error('THREE não carregado'));
    if (THREE.GLTFLoader) return Promise.resolve();
    if (loaderPromise) return loaderPromise;
    loaderPromise = new Promise((ok, falha) => {
      const s = document.createElement('script');
      s.src = CDN_LOADER;
      s.onload = () => (THREE.GLTFLoader ? ok() : falha(new Error('GLTFLoader não apareceu')));
      s.onerror = () => falha(new Error('não baixou o GLTFLoader'));
      document.head.appendChild(s);
    });
    return loaderPromise;
  }

  function carrega(path, part) {
    const url = urlDe(path, part);
    if (!url) return Promise.resolve(null);
    if (url in cache) return Promise.resolve(cache[url]);
    if (pendentes[url]) return pendentes[url];
    pendentes[url] = garanteLoader().then(() => new Promise((ok) => {
      new THREE.GLTFLoader().load(url, (gltf) => {
        const cena = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        if (FIEL.test(url)) cena.traverse((o) => { if (o.isMesh) preparaFiel(o); });
        cena.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(cena);
        const size = new THREE.Vector3(); b.getSize(size);
        cache[url] = { cena, caixa: { min: b.min.clone(), size } };
        ok(cache[url]);
      }, undefined, (e) => { console.warn('[decor-glb] não abriu', url, e); cache[url] = null; ok(null); });
    })).catch((e) => { console.warn('[decor-glb]', e); cache[url] = null; return null; });
    pendentes[url].then((m) => {
      delete pendentes[url];
      (esperando[url] || []).forEach((fn) => { try { fn(m); } catch (e) { /* ok */ } });
      delete esperando[url];
    });
    return pendentes[url];
  }

  // Reflexo de estúdio pro metal/couro no editor: a cena normal não tem ambiente
  // e metal sem nada pra refletir fica preto. Só nos modelos novos.
  let reflexo = null;
  function reflexoEstudio() {
    if (reflexo) return reflexo;
    const face = (tipo) => {
      const n = 128, cv = document.createElement('canvas'); cv.width = cv.height = n;
      const cx = cv.getContext('2d'), gr = cx.createLinearGradient(0, 0, 0, n);
      if (tipo === 'topo') { cx.fillStyle = '#f4f4f2'; cx.fillRect(0, 0, n, n); }
      else if (tipo === 'chao') { cx.fillStyle = '#8d8780'; cx.fillRect(0, 0, n, n); }
      else {
        gr.addColorStop(0, '#f1f1ef'); gr.addColorStop(0.45, '#cfcfcd'); gr.addColorStop(0.56, '#a5a19c'); gr.addColorStop(1, '#8a847d');
        cx.fillStyle = gr; cx.fillRect(0, 0, n, n);
        if (tipo === 'janela') { cx.fillStyle = '#ffffff'; cx.fillRect(n * 0.2, n * 0.12, n * 0.26, n * 0.42); cx.fillRect(n * 0.54, n * 0.12, n * 0.26, n * 0.42); }
      }
      return cv;
    };
    reflexo = new THREE.CubeTexture(['janela', 'lado', 'topo', 'chao', 'janela', 'lado'].map(face));
    reflexo.encoding = THREE.sRGBEncoding;
    reflexo.generateMipmaps = true;
    reflexo.minFilter = THREE.LinearMipmapLinearFilter;
    reflexo.needsUpdate = true;
    return reflexo;
  }
  // Os arquivos novos vêm compactados (números inteiros, intercalados): volta pra
  // Float32 simples, que é o que o editor, a caixa de medida e a foto realista leem.
  const DIVISOR = { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 };
  function descompacta(geo) {
    ['position', 'normal', 'uv'].forEach((k) => {
      const a = geo.attributes[k];
      if (!a || (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute)) return;
      const n = a.itemSize, arr = a.isInterleavedBufferAttribute ? a.data.array : a.array;
      const passo = a.isInterleavedBufferAttribute ? a.data.stride : n, ini = a.isInterleavedBufferAttribute ? a.offset : 0;
      const div = a.normalized ? (DIVISOR[arr.constructor.name] || 1) : 1;
      const out = new Float32Array(a.count * n);
      for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) out[i * n + j] = Math.max(-1e9, arr[i * passo + ini + j] / div);
      geo.setAttribute(k, new THREE.BufferAttribute(out, n));
    });
    geo.boundingBox = null; geo.boundingSphere = null;
  }
  function preparaFiel(o) {
    descompacta(o.geometry);
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
      if (!m || m.userData.legnoFiel) return;
      m.userData.legnoFiel = true;
      if (m.metalness > 0.05 || m.roughness < 0.6) { m.envMap = reflexoEstudio(); m.envMapIntensity = m.metalness > 0.5 ? 0.95 : 0.35; }
      // A Versão estúdio põe o reflexo de TODO material em 0.18 — metal de verdade
      // (inox, dourado) só tem reflexo, então ficava PRETO (25/12). Aqui o 0.18 vira 0.95 (e o 0.2 do modo apresentação também).
      if (m.metalness > 0.5) {
        let reflexo = 0.95;
        Object.defineProperty(m, 'envMapIntensity', { configurable: true, enumerable: true, get: () => reflexo, set: (v) => { reflexo = (v === 0.18 || v === 0.2) ? 0.95 : v; } });
      }
      if (m.transparent) m.depthWrite = false;
      [m.map, m.normalMap].forEach((t) => { if (t) t.anisotropy = 4; });
      m.needsUpdate = true;
    });
  }

  // matriz que leva a caixa do modelo pra caixa W×H×D (base y=0, centro X/Z)
  function encaixa(alvo, modelo, w, h, d) {
    const c = modelo.caixa, s = c.size;
    const sx = s.x > 1e-6 ? w / s.x : 1, sy = s.y > 1e-6 ? h / s.y : 1, sz = s.z > 1e-6 ? d / s.z : 1;
    alvo.scale.set(sx, sy, sz);
    alvo.position.set(-w / 2 - c.min.x * sx, -c.min.y * sy, -d / 2 - c.min.z * sz);
  }

  function caixaCinza(T, w, h, d) {
    const m = new T.Mesh(new T.BoxGeometry(Math.max(w, 0.01), Math.max(h, 0.01), Math.max(d, 0.01)),
      new T.MeshStandardMaterial({ color: 0xb8b8b8, transparent: true, opacity: 0.35, roughness: 0.8 }));
    m.position.y = h / 2;
    m.userData.decorGlbProvisorio = true;
    return m;
  }

  // ---- TECIDO (28/11, Matt: "coloca um tecido bege e cinza pros sofás... não
  // deixa essas cores muito vivas porque não funciona"). Quando a cor escolhida
  // no módulo é de TECIDO (nome começando com "Tecido"/"Fabric"), todo o modelo
  // vira esse tom, guardando só a claridade de cada parte (almofada mais clara
  // ou mais escura que o corpo); partes escuras (pés) continuam escuras, sem
  // cor. Outras cores (Decor Branco…): o modelo fica com as cores dele.
  function tomTecido(part) {
    if (part && FIEL.test(String(part.model_path || ''))) return null; // modelo novo: a cor já vem no arquivo
    const c = part && part.color;
    // ELETRODOMÉSTICO (28/11, Matt: "essa geladeira nova tá muito branca, pode
    // ser mais cinza"): "Inox"/"Stainless" tinge com acabamento metálico;
    // "Preto Fosco" fosco. Mesma conta do tecido, só muda o brilho.
    const nome = String(c && c.name || '');
    if (!c || !c.swatch_hex || !/^(tecido|fabric|inox|stainless|preto fosco|matte black)/i.test(nome)) return null;
    const h = String(c.swatch_hex).replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(h)) return null;
    const metal = /^(inox|stainless)/i.test(nome);
    return { hex: '#' + h.toLowerCase(), r: parseInt(h.slice(0, 2), 16) / 255, g: parseInt(h.slice(2, 4), 16) / 255, b: parseInt(h.slice(4, 6), 16) / 255,
      rough: metal ? 0.35 : (/^preto/i.test(nome) || /^matte/i.test(nome) ? 0.6 : 0.85), metal: metal ? 0.55 : 0 };
  }
  // r,g,b 0..1 -> r,g,b 0..1 no tom do tecido
  function tinge(r, g, b, tom) {
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 0.16) { const v = 0.12 + lum * 0.6; return [v, v * 0.97, v * 0.94]; }  // pé/sombra: grafite neutro
    const f = Math.min(1.12, 0.78 + 0.45 * (lum - 0.45));
    return [Math.min(1, tom.r * f), Math.min(1, tom.g * f), Math.min(1, tom.b * f)];
  }
  const texTingida = new Map();  // tex -> { hex -> canvas }
  function texturaTingida(tex, tom) {
    if (!tex || !tex.image) return null;
    let porTom = texTingida.get(tex);
    if (!porTom) { porTom = {}; texTingida.set(tex, porTom); }
    if (porTom[tom.hex]) return porTom[tom.hex];
    const img = tex.image, W = img.width || img.naturalWidth, H = img.height || img.naturalHeight;
    if (!W || !H) return null;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
    const px = cx.getImageData(0, 0, W, H), d = px.data;
    for (let i = 0; i < d.length; i += 4) {
      const t = tinge(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, tom);
      d[i] = t[0] * 255; d[i + 1] = t[1] * 255; d[i + 2] = t[2] * 255;
    }
    cx.putImageData(px, 0, 0);
    porTom[tom.hex] = cv;
    return cv;
  }
  // material r128 tingido (cópia — o material do cache é compartilhado)
  function materialTingido(mt, tom) {
    const m2 = mt.clone();
    if (m2.color) {
      // com textura, a cor do material multiplica a textura: deixa neutra
      if (m2.map) m2.color.setRGB(1, 1, 1);
      else {
        // a cor do material (glTF) é LINEAR; o tom do tecido e a conta são em sRGB
        const c = m2.color.clone(); if (c.convertLinearToSRGB) c.convertLinearToSRGB();
        const t = tinge(c.r, c.g, c.b, tom);
        m2.color.setRGB(t[0], t[1], t[2]);
        if (m2.color.convertSRGBToLinear) m2.color.convertSRGBToLinear();
      }
    }
    if (mt.map) {
      const cv = texturaTingida(mt.map, tom);
      if (cv) {
        const nt = new THREE.CanvasTexture(cv);
        nt.flipY = mt.map.flipY; nt.wrapS = mt.map.wrapS; nt.wrapT = mt.map.wrapT;
        nt.encoding = mt.map.encoding; nt.needsUpdate = true;
        m2.map = nt;
      }
    }
    if ('roughness' in m2) m2.roughness = tom.rough;   // tecido fosco / inox com brilho
    if ('metalness' in m2) m2.metalness = tom.metal;
    return m2;
  }

  // ---- JANELA EMBUTIDA (25/12, Matt: "ela é como se fosse um quadro... deveria
  // fazer um buraco e deixar sem sombra nenhuma" + "pode acertar pra todas as
  // janelas") ---- encostada na parede, a janela_* entra num vão: só a moldura
  // fica ~1,5 cm pra fora, vidro/persiana recuados. Quem sabe se está na parede é
  // o visor (viewer3d_composition → embute) ou a foto realista (embutir = true);
  // solta no chão continua como era. Nenhuma janela faz sombra (semSombra).
  // vao = sobra da moldura em volta do vão, em mm do modelo original (l = lados).
  const JANELA = /legno\/janela_/;
  function janelaCfg(path) {
    const p = String(path || '');
    if (!JANELA.test(p)) return null;
    if (/_moderna_/.test(p)) return { W: /panoramica/.test(p) ? 2743 : /rolo/.test(p) ? 1524 : 1829, H: /panoramica/.test(p) ? 1829 : 1524, l: 3, b: 3, t: 3, recuo: /rolo/.test(p) ? 0.07 : 0.058, dentro: 0 };
    return { W: /_dupla_/.test(p) ? 1880 : /romana/.test(p) ? 1270 : 965, H: /romana/.test(p) ? 1168 : 1626, l: 114, b: 117, t: 110, recuo: 0.028, dentro: 0.055 };
  }
  // vão na parede (mm) de uma janela w × h com o canto esquerdo em x e a base em y
  function vaoDaJanela(path, x, y, w, h) {
    const c = janelaCfg(path); if (!c) return null;
    const kx = w / c.W, ky = h / c.H;
    return { type: 'decor', x_mm: x + c.l * kx, width_mm: w - 2 * c.l * kx, sill_mm: y + c.b * ky, height_mm: h - (c.b + c.t) * ky };
  }
  function cenaEmbutida(m, c) {
    if (m.cenaEmb) return m.cenaEmb;
    const g = new THREE.Group(), s = m.caixa.size, k = m.caixa.min;
    const x0 = k.x + c.l / 1000, x1 = k.x + s.x - c.l / 1000, y0 = k.y + c.b / 1000, y1 = k.y + s.y - c.t / 1000, v = new THREE.Vector3();
    m.cena.updateMatrixWorld(true);
    m.cena.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        let z = v.z - k.z;
        if (c.dentro && v.x > x0 && v.x < x1 && v.y > y0 && v.y < y1) z -= c.dentro;
        else if (c.dentro && z > 0.044) z = 0.044 + (z - 0.044) * 0.5; // peitoril menos saliente
        p.setZ(i, k.z + z - c.recuo);
      }
      geo.boundingBox = null; geo.boundingSphere = null;
      g.add(new THREE.Mesh(geo, o.material));
    });
    g.updateMatrixWorld(true);
    m.cenaEmb = g;
    return g;
  }
  // decisão do visor 3D por janela (parede livre na frente do vão?), pra foto sair igual
  const decisao = new Map();
  const chaveVao = (v) => [v.x_mm, v.sill_mm, v.width_mm, v.height_mm].map((n) => Math.round(n / 5)).join('|');
  const janelas = new WeakMap(); // grupo -> { emb, m, poe }
  function embute(g, on) {
    const st = janelas.get(g);
    if (!st || st.emb === !!on) return;
    st.emb = !!on;
    if (st.m) st.poe(st.m);
  }
  // cor que entra sozinha = a 1ª opção do {branco|preto} do modelo (a ordem do
  // cadastro de cores punha Preto na frente: a janela americana entrava preta)
  function corPadrao(path, cores) {
    const ops = (/\{([^}]*)\}/.exec(String(path || '')) || [])[1];
    if (!ops) return null;
    const re = (OPCAO_DA_COR.find(([k]) => k === ops.split('|')[0]) || [])[1];
    return (re && (cores || []).find((c) => c && re.test(String(c.name || '')))) || null;
  }

  // ---- EDITOR (THREE r128 global) ----
  function build(w, h, d, part) {
    const g = new THREE.Group();
    const path = part && part.model_path;
    const url = urlDe(path, part);
    const jan = janelaCfg(path);
    if (jan) { g.userData.janela = { path, w, h, d }; g.userData.semSombra = true; janelas.set(g, { emb: false, m: null, poe: (m) => poe(m) }); }
    const poe = (m) => {
      const st = jan && janelas.get(g);
      if (st) st.m = m;
      g.children.slice().forEach((c) => { if (c.userData.decorGlbProvisorio || (st && c.userData.decorGlbModelo)) g.remove(c); });
      if (!m) { g.add(caixaCinza(THREE, w, h, d)); return; }
      const inst = (st && st.emb ? cenaEmbutida(m, jan) : m.cena).clone(true);
      const base = new THREE.Group(); base.userData.decorGlbModelo = true;
      base.add(inst);
      encaixa(base, m, w, h, d);
      const tom = tomTecido(part);
      inst.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = !jan; o.receiveShadow = !jan; if (jan) o.userData.semSombra = true;
        if (tom) o.material = Array.isArray(o.material) ? o.material.map((mt) => materialTingido(mt, tom)) : materialTingido(o.material, tom);
      });
      g.add(base);
    };
    if (url && cache[url] !== undefined) { poe(cache[url]); return g; }
    g.add(caixaCinza(THREE, w, h, d));
    if (url) { (esperando[url] = esperando[url] || []).push(poe); carrega(path, part); }
    return g;
  }

  // ---- FOTO REALISTA (outro THREE, passado como T) ----
  // textura do modelo (KayKit usa uma imagem de cores): mesma imagem, outro THREE
  const texPh = new Map();
  function texturaPh(T, tex, dados) {
    if (!tex || !tex.image) return null;
    if (texPh.has(tex)) return texPh.get(tex);
    const t = new T.Texture(tex.image);
    t.flipY = tex.flipY;
    t.wrapS = tex.wrapS === THREE.RepeatWrapping ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    t.wrapT = tex.wrapT === THREE.RepeatWrapping ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    if ('colorSpace' in t && !dados) t.colorSpace = T.SRGBColorSpace || 'srgb';
    t.needsUpdate = true;
    texPh.set(tex, t);
    return t;
  }

  function buildPh(T, w, h, d, part) {
    const g = new T.Group();
    const m = cache[urlDe(part && part.model_path, part)];
    if (!m) { g.add(caixaCinza(T, w, h, d)); return g; }
    const base = new T.Group();
    const tom = tomTecido(part);
    const jan = window.LegnoDecorGLB.embutir ? janelaCfg(part && part.model_path) : null; // foto: janela na parede
    const cena = jan ? cenaEmbutida(m, jan) : m.cena;
    cena.updateMatrixWorld(true);
    cena.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      const src = o.geometry;
      const geo = new T.BufferGeometry();
      ['position', 'normal', 'uv', 'color'].forEach((k) => {
        const a = src.attributes[k];
        if (a) geo.setAttribute(k, new T.BufferAttribute(new Float32Array(a.array), a.itemSize, a.normalized));
      });
      if (src.index) geo.setIndex(new T.BufferAttribute(new Uint32Array(src.index.array), 1));
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const conv = mats.map((mt) => {
        mt = mt || {};
        const op = mt.opacity != null ? mt.opacity : 1;
        // cor do glTF já é linear: passa como linear (getHex faria o THREE novo converter de novo)
        let cor = 0xcccccc, mapa = texturaPh(T, mt.map);
        if (mt.color) { cor = new T.Color(); if (T.LinearSRGBColorSpace) cor.setRGB(mt.color.r, mt.color.g, mt.color.b, T.LinearSRGBColorSpace); else cor.setRGB(mt.color.r, mt.color.g, mt.color.b); }
        if (tom) {
          if (mt.map) {
            cor = 0xffffff;
            const cv = texturaTingida(mt.map, tom);
            if (cv) { mapa = new T.Texture(cv); mapa.flipY = mt.map.flipY; if ('colorSpace' in mapa) mapa.colorSpace = T.SRGBColorSpace || 'srgb'; mapa.needsUpdate = true; }
          } else if (mt.color) {
            const c = mt.color.clone(); if (c.convertLinearToSRGB) c.convertLinearToSRGB();
            const t = tinge(c.r, c.g, c.b, tom);
            const tc = new T.Color(); if (T.SRGBColorSpace) tc.setRGB(t[0], t[1], t[2], T.SRGBColorSpace); else tc.setRGB(t[0], t[1], t[2]);
            cor = tc;
          }
        }
        const fiel = !!(mt.userData && mt.userData.legnoFiel);
        const novo = new T.MeshStandardMaterial({
          color: cor,
          map: mapa,
          roughness: tom ? tom.rough : (mt.roughness != null ? Math.max(fiel ? 0.05 : 0.3, mt.roughness) : 0.6),
          metalness: tom ? tom.metal : (mt.metalness != null ? mt.metalness : 0),
          vertexColors: !!(src.attributes.color),
          transparent: op < 1, opacity: op
        });
        if (fiel) {
          novo.side = T.DoubleSide; // folha, cortina: uma face só
          if (mt.normalMap) { novo.normalMap = texturaPh(T, mt.normalMap, true); if (mt.normalScale) novo.normalScale.set(mt.normalScale.x, mt.normalScale.y); }
          if (mt.emissive && (mt.emissive.r + mt.emissive.g + mt.emissive.b) > 0.01) {
            if (T.LinearSRGBColorSpace) novo.emissive.setRGB(mt.emissive.r, mt.emissive.g, mt.emissive.b, T.LinearSRGBColorSpace); else novo.emissive.setRGB(mt.emissive.r, mt.emissive.g, mt.emissive.b);
            if (mt.emissiveMap) novo.emissiveMap = texturaPh(T, mt.emissiveMap);
          }
        }
        return novo;
      });
      if (src.groups && src.groups.length) src.groups.forEach((gr) => geo.addGroup(gr.start, gr.count, gr.materialIndex));
      const mesh = new T.Mesh(geo, conv.length === 1 ? conv[0] : conv);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.fromArray(o.matrixWorld.elements); // mesmo referencial da caixa medida em carrega()
      base.add(mesh);
    });
    encaixa(base, m, w, h, d);
    g.add(base);
    return g;
  }

  // PIA DE BANCADA (decor_pia): o tampo e o aro continuam sendo os do portal (é
  // deles que sai o recorte da pedra, portal-30); só a cuba e a torneira — que
  // eram caixas — viram os modelos novos. g.children = [tampo, cuba, aro, torneira].
  const PIA = 'assets/decoracao/legno/pia_inox_33.glb', TORNEIRA = 'assets/decoracao/legno/torneira_gourmet{inox|preto}.glb';
  function vestePia(T, g, W, H, D, part) {
    const cuba = g.children[1], torneira = g.children[3];
    if (!cuba || !torneira) return g;
    const faz = (T === window.THREE) ? (w, h, d, p) => build(w, h, d, p) : (w, h, d, p) => buildPh(T, w, h, d, p);
    const bw = W * 0.78 + 0.03, bd = D * 0.62 + 0.03, bh = Math.max(0.1, Math.min(0.23, H * 0.9));
    const c = faz(bw, bh, bd, { model_path: PIA, color: part && part.color }); c.position.set(0, -bh - 0.002, 0);
    const t = faz(0.08, 0.38, 0.235, { model_path: TORNEIRA, color: part && part.color }); t.position.set(0, 0, -D * 0.32 + 0.08);
    g.remove(cuba); g.remove(torneira); g.add(c); g.add(t);
    return g;
  }
  // Item decorativo ANTIGO (decor_fogao, decor_lava_loucas…) com model_path: o
  // tipo continua o mesmo (a bancada decide por ele), só o desenho é o novo.
  const COM_DESENHO_PROPRIO = /^(decor_pia|decor_farm_pia|decor_farm_avental)$/;
  function temModelo(part) {
    return !!(part && FIEL.test(String(part.model_path || '')) && !COM_DESENHO_PROPRIO.test(String(part.shape_type || '')));
  }

  // Carrega antes (ex.: foto realista de projeto que ainda não mostrou o modelo)
  function preCarrega(paths) {
    return Promise.all((paths || []).filter(Boolean).map((p) => carrega(p)));
  }

  window.LegnoDecorGLB = { build, buildPh, carrega, preCarrega, urlDe, cache, temModelo, vestePia, embute, vaoDaJanela, chaveVao, decisao, corPadrao, embutir: false };
})();
