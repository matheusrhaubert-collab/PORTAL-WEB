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

  function urlDe(path) {
    const p = String(path || '').trim();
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

  function carrega(path) {
    const url = urlDe(path);
    if (!url) return Promise.resolve(null);
    if (url in cache) return Promise.resolve(cache[url]);
    if (pendentes[url]) return pendentes[url];
    pendentes[url] = garanteLoader().then(() => new Promise((ok) => {
      new THREE.GLTFLoader().load(url, (gltf) => {
        const cena = gltf.scene || (gltf.scenes && gltf.scenes[0]);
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

  // ---- EDITOR (THREE r128 global) ----
  function build(w, h, d, part) {
    const g = new THREE.Group();
    const path = part && part.model_path;
    const url = urlDe(path);
    const poe = (m) => {
      g.children.slice().forEach((c) => { if (c.userData.decorGlbProvisorio) g.remove(c); });
      if (!m) { g.add(caixaCinza(THREE, w, h, d)); return; }
      const inst = m.cena.clone(true);
      const base = new THREE.Group();
      base.add(inst);
      encaixa(base, m, w, h, d);
      const tom = tomTecido(part);
      inst.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        if (tom) o.material = Array.isArray(o.material) ? o.material.map((mt) => materialTingido(mt, tom)) : materialTingido(o.material, tom);
      });
      g.add(base);
    };
    if (url && cache[url] !== undefined) { poe(cache[url]); return g; }
    g.add(caixaCinza(THREE, w, h, d));
    if (url) { (esperando[url] = esperando[url] || []).push(poe); carrega(path); }
    return g;
  }

  // ---- FOTO REALISTA (outro THREE, passado como T) ----
  // textura do modelo (KayKit usa uma imagem de cores): mesma imagem, outro THREE
  const texPh = new Map();
  function texturaPh(T, tex) {
    if (!tex || !tex.image) return null;
    if (texPh.has(tex)) return texPh.get(tex);
    const t = new T.Texture(tex.image);
    t.flipY = tex.flipY;
    t.wrapS = tex.wrapS === THREE.RepeatWrapping ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    t.wrapT = tex.wrapT === THREE.RepeatWrapping ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    if ('colorSpace' in t) t.colorSpace = T.SRGBColorSpace || 'srgb';
    t.needsUpdate = true;
    texPh.set(tex, t);
    return t;
  }

  function buildPh(T, w, h, d, part) {
    const g = new T.Group();
    const m = cache[urlDe(part && part.model_path)];
    if (!m) { g.add(caixaCinza(T, w, h, d)); return g; }
    const base = new T.Group();
    const tom = tomTecido(part);
    m.cena.updateMatrixWorld(true);
    m.cena.traverse((o) => {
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
        return new T.MeshStandardMaterial({
          color: cor,
          map: mapa,
          roughness: tom ? tom.rough : (mt.roughness != null ? Math.max(0.3, mt.roughness) : 0.6),
          metalness: tom ? tom.metal : (mt.metalness != null ? mt.metalness : 0),
          vertexColors: !!(src.attributes.color),
          transparent: op < 1, opacity: op
        });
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

  // Carrega antes (ex.: foto realista de projeto que ainda não mostrou o modelo)
  function preCarrega(paths) {
    return Promise.all((paths || []).filter(Boolean).map((p) => carrega(p)));
  }

  window.LegnoDecorGLB = { build, buildPh, carrega, preCarrega, urlDe, cache };
})();
