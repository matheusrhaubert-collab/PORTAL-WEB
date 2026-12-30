/* Legno ERP — Produção → Máquina · dia a dia (#/maquina-dia?dia=AAAA-MM-DD)
 *
 * Matt (01/12): "quantos retalhos e quantas chapas inteiras e quantas peças
 * (não retalhos) foram cortados?" + "já faz um dashboard diário com histórico".
 * SÓ LEITURA. Dados do monitor da seccionadora (migration 368/369):
 *   - evento 'plano'    = arquivo que entrou na pasta CUTTING da máquina:
 *                         ...\Lote_L0031_v2...\Natural Carini_19.5.xml → lote, versão, material
 *   - evento 'contador' = "CompleteBoardId: a -> b". b é o NÚMERO da chapa concluída
 *                         DENTRO do arquivo aberto (começa no 1) = painel b do
 *                         material, a mesma numeração do ERP (LOTES.sheetMachineNo).
 *                         Conferido em 01/12 com as etiquetas impressas entre uma
 *                         chapa e outra: começando no 1 bate em 20 de 25 chapas;
 *                         começando no 0, só 6.
 *                         Subida de até 6 COM a serra trabalhando (CurrentMachiningId
 *                         mexeu) ou etiqueta impressa desde a anterior = chapa cortada;
 *                         subida sem serra e sem etiqueta, pulo pra trás ou grande =
 *                         operador navegando na lista (não conta).
 *                         O operador pode trocar a ordem: a chapa é achada pelo
 *                         NÚMERO, nunca pela sequência.
 *   - evento 'etiqueta' = trabalho de impressão (paginas = etiquetas: peças + OCn).
 * Chapa inteira × retalho = `source` da chapa no plano (o plano usa o cadastro de
 * chapas do ERP), nunca medida cravada aqui.
 * Etiquetas impressas desde a chapa anterior = etiquetas DESTA chapa (coluna
 * "Etiquetas", comparada com peças + retalhos gerados do plano).
 * Chapas antes do 1º arquivo conhecido (monitor instalado com o arquivo já aberto)
 * ficam com o próximo arquivo que aparecer, se não houve pulo no meio ("deduzido").
 * 07/12: evento 'plano_atual' (monitor .5) = arquivo ABERTO no PanelSaw; vale mais que 'plano'.
 * Evento 'corte_manual' = corte digitado na máquina (painel próprio, fora dos totais).
 */
const MAQD = {};
MAQD.MAQ = 'seccionadora';
MAQD.DIAS = 30;
MAQD.COR = { inteira: '#257de0', retalho: '#f47230', nao: '#9ca3af', etq: '#00b894', pecas: '#1b8a5a' };

MAQD.diaDe = function (d) { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
MAQD.norm = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9.]/g, ''); };
MAQD.numTxt = function (n) { const r = Math.round(n * 100) / 100; return Math.abs(r - Math.round(r)) < 1e-9 ? String(Math.round(r)) : String(r); };

// "...\CUTTING\Lote_L0031_v2 - natural\Natural Carini_19.5.xml"
MAQD.lerArquivo = function (path) {
  const p = String(path || '').replace(/\//g, '\\');
  const m = /Lote_([A-Za-z0-9-]+)_v(\d+)/i.exec(p);
  const nome = p.split('\\').pop().replace(/\.xml$/i, '');
  // refilo dos duplados (30/12): "Duplados_Lote_L0052 - White Tossini" não tem _vN;
  // a versão (negativa) vem do envio com esse nome de pasta (casaComPlano)
  const dup = !m && /\\(Duplados?_[^\\]*?Lote_([A-Za-z0-9-]+)[^\\]*)\\/i.exec(p);
  if (dup) return { code: dup[2].toUpperCase(), version: null, pastaDup: dup[1], material: nome, path: p };
  return m ? { code: m[1].toUpperCase(), version: Number(m[2]), material: nome, path: p } : { code: null, version: null, material: nome, path: p };
};

MAQD._todas = async function (monta) {
  const out = [];
  for (let de = 0; de < 60000; de += 1000) {
    const r = await monta().range(de, de + 999);
    if (r.error) throw r.error;
    out.push.apply(out, r.data || []);
    if ((r.data || []).length < 1000) break;
  }
  return out;
};

MAQD.load = async function (params) {
  const hoje = MAQD.diaDe(Date.now());
  const dia = (params && /^\d{4}-\d\d-\d\d$/.test(params.dia || '')) ? params.dia : hoje;
  const ini = new Date(); ini.setHours(0, 0, 0, 0); ini.setDate(ini.getDate() - (MAQD.DIAS - 1));
  const iniDia = new Date(dia + 'T00:00:00');
  const desde = new Date(Math.min(ini.getTime(), iniDia.getTime()));
  const erp = LOTES.erp();
  const evs = await MAQD._todas(function () {
    return erp.from('machine_events').select('id, event_at, tipo, detalhe').eq('machine', MAQD.MAQ)
      .in('tipo', ['etiqueta', 'contador', 'plano', 'plano_atual', 'corte_manual', 'alarme']).gte('event_at', desde.toISOString())
      .order('event_at', { ascending: true }).order('id', { ascending: true });
  });
  // arquivo que já estava na máquina quando a janela começa
  const ant = await erp.from('machine_events').select('id, event_at, tipo, detalhe').eq('machine', MAQD.MAQ).eq('tipo', 'plano')
    .lt('event_at', desde.toISOString()).order('event_at', { ascending: false }).limit(1);
  const antAb = await erp.from('machine_events').select('id, event_at, tipo, detalhe').eq('machine', MAQD.MAQ).eq('tipo', 'plano_atual')
    .lt('event_at', desde.toISOString()).order('event_at', { ascending: false }).limit(1);
  const st = await erp.from('machine_status').select('*').eq('machine', MAQD.MAQ).maybeSingle();
  const d = MAQD.calcula((ant.data || []).concat(antAb.data || []).sort(function (x, y) { return x.event_at < y.event_at ? -1 : 1; }).concat(evs));
  await MAQD.casaComPlano(d.chapas);
  MAQD.confirmaRetalhos(d.chapas);
  MAQD.resumos(d);
  let inicio = null; try { inicio = await LOTES.inicioMaquina(MAQD.MAQ); } catch (e) { console.warn('[maquina-dia] início', e); }
  return { inicio: inicio, dia: dia, hoje: hoje, d: d, status: st.data || null, desde: MAQD.diaDe(desde) };
};

// eventos → chapas cortadas, etiquetas, alarmes (na ordem do relógio da máquina)
// 02/12 (Matt: "cortamos umas 30 chapas, esses números estão errados"): a CHAPA
// passou a ser contada pela SERRA, não pelo CompleteBoardId. CurrentMachiningId
// = tira em corte dentro da chapa (0 -> 1 -> 2 ... -> 0); cada volta pro 0 = uma
// chapa (ou retalho) que passou inteira pela serra. Em 02/12 o operador andou na
// lista o dia todo (3 -> 0 -> 4 -> 5 -> 13 -> ... -> 35) e o CompleteBoardId dava
// 58 "chapas"; a serra deu 41 voltas. O CompleteBoardId só serve pra dizer QUAL
// chapa foi: o 1º a -> b (subida de até 6) logo depois da volta (até 2 min).
MAQD.calcula = function (evs) {
  let arq = null, arqEm = null, semArq = [], ciclo = null, espera = null, etqDesde = 0;
  const chapas = [], etq = [], alarmes = [], navegacao = [], manuais = [];
  let viuAberto = false;
  evs.forEach(function (e) {
    // 07/12 (Matt: "o 35 certeza que não cortamos hoje"): 'plano_atual' = arquivo
    // ABERTO no PanelSaw (LastImportFileName do SawConfig, monitor .5+). Vale mais
    // que 'plano' (arquivo que só ENTROU na pasta CUTTING): depois do 1º
    // 'plano_atual', o 'plano' não troca mais o arquivo.
    if (e.tipo === 'corte_manual') { manuais.push({ t: e.event_at, det: e.detalhe || '' }); return; }
    if (e.tipo === 'plano' && viuAberto) return;
    if (e.tipo === 'plano' || e.tipo === 'plano_atual') {
      arq = MAQD.lerArquivo(e.detalhe); arqEm = e.event_at;
      if (e.tipo === 'plano_atual') { arq.aberto = true; viuAberto = true; }
      semArq.forEach(function (c) { c.arq = arq; c.arqEm = arqEm; c.deduzido = true; });
      semArq = [];
      return;
    }
    if (e.tipo === 'etiqueta') { const p = /paginas=(\d+)/.exec(e.detalhe || ''); const n = p ? Math.max(1, Number(p[1])) : 1; etq.push({ t: e.event_at, n: n }); etqDesde += n; return; }
    if (e.tipo === 'alarme') {
      const m = /^(\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d)\s+(.*)$/.exec(e.detalhe || '');
      const t = m ? new Date(m[1].replace(' ', 'T')) : null;
      alarmes.push({ t: t && !isNaN(t.getTime()) ? t.toISOString() : e.event_at, txt: m ? m[2] : (e.detalhe || '') });
      return;
    }
    const mq = /CurrentMachiningId:\s*(\d+)\s*->\s*(\d+)/.exec(e.detalhe || '');
    const m = /CompleteBoardId:\s*(\d+)\s*->\s*(\d+)/.exec(e.detalhe || '');
    if (mq) {
      const b = Number(mq[2]);
      if (b > 0) {
        if (!ciclo) ciclo = { ini: e.event_at, tiras: b, etq: 0 };
        else ciclo.tiras = Math.max(ciclo.tiras, b);
      } else if (ciclo) {
        // etiquetas desde o fim da passada anterior (a PanelSaw imprime também
        // enquanto a chapa entra, antes da 1ª tira)
        const c = { t: e.event_at, ini: ciclo.ini, tiras: ciclo.tiras, painel: null, arq: arq, arqEm: arqEm, etq: etqDesde };
        etqDesde = 0;
        chapas.push(c);
        if (!arq) semArq.push(c);
        espera = c; ciclo = null;
      }
    }
    if (m) {
      const a = Number(m[1]), b = Number(m[2]);
      // 'a' = chapa selecionada na hora da passada; a cortada é a+1 (ou a pilha a partir dela).
      // O 'b' pode pular (ex.: 8 -> 20 quando 9..19 já estavam feitas; 22 -> 0 no fim do arquivo).
      if (espera && new Date(e.event_at) - new Date(espera.t) <= 120000) { espera.a = a; if (b > a && b - a <= 6) espera.painel = b; }
      else navegacao.push({ t: e.event_at, a: a, b: b });
      espera = null;
    }
  });
  // arquivo antigo (> 12 h antes da chapa): a máquina não avisou o arquivo novo
  // (monitor só vê arquivo que ENTRA na pasta CUTTING) -> não casa com plano nenhum
  chapas.forEach(function (c) { c.arqVelho = !!(c.arq && !c.arq.aberto && c.arqEm && new Date(c.t) - new Date(c.arqEm) > 12 * 3600000); });
  const vistoAl = {};
  const alUnicos = alarmes.filter(function (a) { const k = a.t + '|' + a.txt; if (vistoAl[k]) return false; vistoAl[k] = true; return true; });
  return { chapas: chapas, etq: etq, alarmes: alUnicos, navegacao: navegacao, manuais: manuais };
};

// número da chapa + arquivo → chapa do plano do ERP (tipo, peças, retalhos gerados)
// peças cortadas por lote (03/12, coluna "Cortadas" da lista de lotes): todas as
// passadas dos últimos MAQD.DIAS_LOTE dias casadas com o plano, somadas por batch_id.
MAQD.DIAS_LOTE = 45;
MAQD.pecasPorLote = async function () {
  const c = MAQD._porLote;
  if (c && Date.now() - c.t < 60000) return c.v;
  const desde = new Date(); desde.setHours(0, 0, 0, 0); desde.setDate(desde.getDate() - MAQD.DIAS_LOTE);
  const erp = LOTES.erp();
  const evs = await MAQD._todas(function () {
    return erp.from('machine_events').select('id, event_at, tipo, detalhe').eq('machine', MAQD.MAQ)
      .in('tipo', ['etiqueta', 'contador', 'plano', 'plano_atual', 'corte_manual', 'alarme']).gte('event_at', desde.toISOString())
      .order('event_at', { ascending: true }).order('id', { ascending: true });
  });
  const d = MAQD.calcula(evs);
  await MAQD.casaComPlano(d.chapas);
  MAQD.confirmaRetalhos(d.chapas);
  // 04/12 (Matt: "o monitor não pegou todos os cortes no começo"): conta CHAPA
  // única (plano + material + nº), não passada — cortar a mesma chapa 2 vezes
  // não soma 2. E plano marcado como CORTADO conta todas as chapas dele.
  const vistas = {}; // planId|material|n -> { batch, pecas }
  const porSheet = {}; // cut_plan_sheets.id -> { t, certo, manual } (08/12: chapa cortada na tela do plano)
  const marca = function (pl, matKey, n, s, t, certo) {
    if (!s) return;
    vistas[pl.planId + '|' + matKey + '|' + n] = { batch: pl.batch.id, pecas: (s._pieces || []).length };
    if (s.id) {
      const ant = porSheet[s.id];
      if (t) { if (!ant || ant.manual || (ant.t && t > ant.t)) porSheet[s.id] = { t: t, certo: !!certo }; }
      else if (!ant) porSheet[s.id] = { manual: true };
    }
  };
  d.chapas.forEach(function (ch) {
    if (!ch.sheet || !ch.planId) return;
    const pl = MAQD._planos[ch.planId]; if (!pl) return;
    const matKey = Object.keys(pl.porMat).find(function (k) { return Object.values(pl.porMat[k].n).indexOf(ch.sheet) >= 0; });
    if (!matKey) return;
    for (let i = 0; i < (ch.k || 1); i++) marca(pl, matKey, ch.nChapa + i, pl.porMat[matKey].n[ch.nChapa + i], ch.t, ch.porEtq);
  });
  try {
    const ps = (await erp.from('cut_plans').select('id, version, created_at, status, batch_id').eq('status', 'cortado').gte('created_at', desde.toISOString())).data || [];
    const ids = Array.from(new Set(ps.map(function (p) { return p.batch_id; })));
    const bs = ids.length ? ((await erp.from('batches').select('id, code, name').in('id', ids)).data || []) : [];
    const bPor = {}; bs.forEach(function (b) { bPor[b.id] = b; });
    for (const p of ps) {
      if (!bPor[p.batch_id]) continue;
      const pl = await MAQD._carregaPlano(p, bPor[p.batch_id]);
      Object.keys(pl.porMat).forEach(function (k) { Object.keys(pl.porMat[k].n).forEach(function (n) { marca(pl, k, Number(n), pl.porMat[k].n[n]); }); });
    }
  } catch (e) { console.warn('[maquina-dia] planos cortados', e); }
  const v = {};
  Object.keys(vistas).forEach(function (k) { const x = vistas[k]; v[x.batch] = (v[x.batch] || 0) + x.pecas; });
  MAQD._porLote = { t: Date.now(), v: v };
  MAQD._porSheet = porSheet;
  return v;
};
// chapas do plano cortadas pela máquina (08/12, Matt: "mostra aqui o que já foi cortado, vindo da máquina")
MAQD.chapasCortadas = async function () { await MAQD.pecasPorLote(); return MAQD._porSheet || {}; };

/* RETALHO CONFIRMADO PELA MÁQUINA (03/12, migration 384): passada casada com a chapa
   pelas ETIQUETAS (porEtq = certeza) -> as sobras dessa chapa entram no estoque
   (aguardando -> disponível) e o retalho usado nela sai (reservado -> consumido).
   Roda sempre que o ERP lê as passadas (lista de lotes, Máquina · dia a dia). */
MAQD._retOk = {};
MAQD.confirmaRetalhos = function (chapas) {
  const ids = [];
  // PRECISÃO (Matt: "isso deve ser muito preciso"): só confirma quando as etiquetas da passada
  // batem com a chapa (porEtq) E (o arquivo foi o informado pela máquina OU a chapa tem 3+
  // etiquetas — com 1–2 etiquetas qualquer retalho "bate"). Sem certeza: fica pro
  // "Marcar como cortado" manual.
  (chapas || []).forEach(function (c) {
    if (!c.sheet) return;
    // 16/12 (Matt, L0041 RET-000754: "o retalho foi utilizado, gerou retalho, mas o estoque
    // não atualizou"): retalho de 1 peça + 1 sobra = 2 etiquetas, e a PanelSaw imprimiu as
    // etiquetas DEPOIS da passada (etq 0 na passada) -> porEtq nunca vinha. Sem etiqueta,
    // também confirma quando a PRÓPRIA MÁQUINA disse qual chapa terminou: arquivo ABERTO
    // no PanelSaw (não deduzido) + CompleteBoardId a -> b com b = a chapa casada, 1 chapa.
    const pelaMaquina = !c.porEtq && c.arq && c.arq.aberto && !c.arqDeduzido && !c.arqVelho &&
      (c.k || 1) === 1 && c.painel != null && c.painel === c.nChapa;
    if (!c.porEtq && !pelaMaquina) return;
    const esp = (c.sheet._pieces || []).length + (c.sheet.offcuts_json || []).length;
    if (c.arqDeduzido && esp < 3) return;
    (c.sheetIds || []).forEach(function (id) { if (!MAQD._retOk[id] && !c.sheet.cut_at) ids.push(id); });
  });
  MAQD.contaFechada(chapas).forEach(function (id) { if (!MAQD._retOk[id] && ids.indexOf(id) < 0) ids.push(id); });
  if (!ids.length) return;
  ids.forEach(function (id) { MAQD._retOk[id] = true; });
  try { LOTES.erp().rpc('offcuts_sheets_cut', { p_sheets: ids }).then(function (r) { if (r.error) console.warn('[maquina-dia] retalhos', r.error.message); }, function () {}); } catch (e) { /* sem a 384 */ }
};

MAQD._planos = {};
// plano salvo -> { batch, planId, criado, status, porMat: { material: { nº da chapa: sheet } } }
MAQD._carregaPlano = async function (p, batch) {
  if (MAQD._planos[p.id]) return MAQD._planos[p.id];
  const plan = await LOTES.plan(p.id);
  const mn = LOTES.sheetMachineNo(plan);
  const porMat = {};
  plan._sheets.forEach(function (s) {
    // mesmo nome do arquivo que o ERP gera: MAQUINA_EXPORT (cor sem caracteres proibidos + '_' + espessura)
    const chave = MAQD.norm(String(s.color_name || '').trim().replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ') + '_' + MAQD.numTxt(Number(s.espessura_mm) || 0));
    (porMat[chave] = porMat[chave] || { nome: String(s.color_name || '').trim() + '_' + MAQD.numTxt(Number(s.espessura_mm) || 0), n: {} }).n[mn[s.id].n] = s;
  });
  return (MAQD._planos[p.id] = { batch: batch, planId: p.id, version: p.version, criado: p.created_at, status: p.status, porMat: porMat });
};

// Qual chapa (e quantas, em pilha) passou na serra, conferindo as ETIQUETAS da
// passada com o plano (02/12): etiquetas = (peças + retalhos gerados) × chapas da
// pilha. Em 02/12 o Cashemere do L0035 (23 chapas) saiu em 17 passadas: 3-4, 1-2,
// 7-8, 9-10, 5-6 e 21-22 em pilha de 2 (12, 14, 18, 26, 18, 22 etiquetas).
// Candidatas: a+1 (próxima depois da selecionada), b, a. Pilha = até 5
// (MaxStackCount da máquina). Sem bater etiqueta: b, 1 chapa (jeito antigo).
// PILHA = CHAPAS COM O MESMO DESENHO (30/12, L0057 "13 de 15", tudo cortado): o
// operador selecionou a 7 e cortou 7+8; a busca começava em a+1 e casou "8+9"
// (8 etiquetas batem com 4 × 2), deixando a 7 sem baixa. Idem 3+4 lida como "4+5".
// A serra só empilha chapas iguais: a pilha só vale se as k seguidas tiverem as
// mesmas peças e o mesmo nº de sobras.
MAQD._desenho = function (s) {
  const pcs = (s._pieces || []).map(function (p) {
    const a = Math.round(Number(p.w_mm) || 0), b = Math.round(Number(p.h_mm) || 0);
    return Math.max(a, b) + 'x' + Math.min(a, b);
  }).sort().join(',');
  return Math.round(s.width_mm) + 'x' + Math.round(s.height_mm) + '|' + pcs + '|' + (s.offcuts_json || []).length;
};
MAQD._pilhaIgual = function (porN, n, k) {
  const d = MAQD._desenho(porN[n]);
  for (let i = 1; i < k; i++) { if (!porN[n + i] || MAQD._desenho(porN[n + i]) !== d) return false; }
  return true;
};
MAQD._casaChapa = function (c, porN) {
  const cand = [];
  [c.a != null ? c.a + 1 : null, c.painel, c.a].forEach(function (n) { if (n != null && n > 0 && cand.indexOf(n) < 0) cand.push(n); });
  for (const n of cand) {
    const s = porN[n]; if (!s) continue;
    const esp = (s._pieces || []).length + (s.offcuts_json || []).length;
    if (esp > 0 && c.etq > 0 && c.etq % esp === 0 && c.etq / esp <= 5 && MAQD._pilhaIgual(porN, n, c.etq / esp)) return { n: n, k: c.etq / esp, s: s, porEtq: true };
  }
  if (c.painel != null && porN[c.painel]) return { n: c.painel, k: 1, s: porN[c.painel], porEtq: false };
  return null;
};

// chapa ainda livre pra esta passada: não foi casada por uma passada anterior (nesta
// leitura) nem confirmada como cortada ANTES desta passada começar (cut_at é gravado
// depois do corte, então a própria passada não se bloqueia ao recarregar a tela).
MAQD._livre = function (s, c) {
  if (!s) return false;
  if (MAQD._usadas && s.id && MAQD._usadas[s.id]) return false;
  return !(s.cut_at && c.ini && new Date(s.cut_at) < new Date(c.ini));
};
MAQD._igual = function (x, y) {
  return Math.round(x.width_mm) === Math.round(y.width_mm) && Math.round(x.height_mm) === Math.round(y.height_mm) &&
    (x._pieces || []).length + (x.offcuts_json || []).length === (y._pieces || []).length + (y.offcuts_json || []).length;
};
// PILHA DE CHAPAS COM 1–2 ETIQUETAS (16/12, Matt: "chapas empilhadas não dão baixa — a máquina
// corta duas ao mesmo tempo e emite 2 etiquetas quando os tamanhos são iguais"). Antes, com
// 1–2 etiquetas por chapa a pilha era descartada (reimpressão podia virar pilha falsa) e
// nada dava baixa (L0048 White Classic 10+11, 12+13, 4+5, 6+7; L0046 Diamond 1+2).
// Agora aceita a pilha só se as k chapas forem SEGUIDAS, do MESMO TAMANHO e mesmo nº de
// etiquetas, todas livres, e a pilha encostar na chapa que a máquina selecionou
// (começa em a+1, senão em a).
MAQD._casaPilhaPequena = function (c, porN) {
  if (c.a == null || !(c.etq > 1)) return null;
  for (const ini of [c.a + 1, c.a]) {
    const s = porN[ini];
    if (!s || !MAQD._livre(s, c)) continue;
    const esp = (s._pieces || []).length + (s.offcuts_json || []).length;
    if (!esp || esp > 2 || c.etq % esp !== 0) continue;
    const k = c.etq / esp; if (k < 2 || k > 5) continue;
    let ok = true;
    for (let i = 1; i < k; i++) { const o = porN[ini + i]; if (!o || !MAQD._livre(o, c) || !MAQD._igual(o, s)) { ok = false; break; } }
    if (ok) return { n: ini, k: k, s: s, porEtq: true };
  }
  return null;
};

/* DUAS PILHAS NUMA PASSADA SÓ (30/12, L0052 Honey 1+2 e 3+4: 76 etiquetas = 4 × 19): a
   máquina juntou as passadas. Vale o bloco de chapas SEGUIDAS e livres que encosta na
   selecionada, só de pilhas (2+ iguais), cuja soma de etiquetas é exata, e só se for o único. */
MAQD._casaPilhasSeguidas = function (c, porN) {
  if (c.a == null || !(c.etq > 5)) return null;
  const alvo = porN[c.a + 1] ? c.a + 1 : c.a, esp = function (s) { return (s._pieces || []).length + (s.offcuts_json || []).length; }, achou = [];
  for (let ini = Math.max(1, alvo - 9); ini <= alvo; ini++) {
    let soma = 0;
    for (let n = ini; n < ini + 10; n++) {
      const s = porN[n]; if (!s || !MAQD._livre(s, c) || esp(s) < 3) break;
      soma += esp(s); if (soma > c.etq) break;
      if (soma !== c.etq || n < alvo) continue;
      let pilhas = true;
      for (let i = ini; i <= n;) { const d = MAQD._desenho(porN[i]); let k = 1; while (i + k <= n && MAQD._desenho(porN[i + k]) === d) k++; if (k < 2) { pilhas = false; break; } i += k; }
      if (pilhas) achou.push({ n: ini, k: n - ini + 1, s: porN[ini], porEtq: true, bloco: true });
    }
  }
  return achou.length === 1 ? achou[0] : null;
};
/* CONTA FECHADA (30/12, L0052 Stone Grey 218/218 e White Tossini 107/107): retalho cortado fora
   da ordem faz a passada casar com a chapa errada. Se a SOMA das etiquetas de todas as passadas
   do material é igual à soma do plano, tudo foi cortado. Sobrou ou faltou 1 = não fecha sozinho.
   Devolve os ids das chapas ainda sem baixa. */
MAQD.contaFechada = function (chapas) {
  const g = {}, out = [];
  (chapas || []).forEach(function (c) { if (!c.arq || !c.arq.aberto || !c.arq.code || c.arq.version == null || c.arqVelho) return; const k = c.arq.code + '|' + c.arq.version + '|' + MAQD.norm(c.arq.material); (g[k] = g[k] || []).push(c); });
  const planos = Object.keys(MAQD._planos).map(function (k) { return MAQD._planos[k]; });
  Object.keys(g).forEach(function (k) {
    const x = k.split('|'), pl = planos.find(function (p) { return p.batch.code === x[0] && String(p.version) === x[1]; }), mat = pl && pl.porMat[x[2]];
    if (!mat) return;
    const ss = Object.keys(mat.n).map(function (n) { return mat.n[n]; }), com = g[k].filter(function (c) { return c.etq > 0; });
    const quer = ss.reduce(function (t, s) { return t + (s._pieces || []).length + (s.offcuts_json || []).length; }, 0), veio = com.reduce(function (t, c) { return t + c.etq; }, 0);
    if (!quer || veio !== quer || com.length > ss.length) return;
    ss.forEach(function (s) { if (s.id && !s.cut_at) out.push(s.id); });
  });
  return out;
};

MAQD._casaSemBoard = function (c, porN) {
  const ns = Object.keys(porN).map(Number).sort(function (x, y) { return x - y; });
  for (const n of ns) {
    const s = porN[n]; if (!MAQD._livre(s, c)) continue;
    const esp = (s._pieces || []).length + (s.offcuts_json || []).length;
    if (esp < 3 || c.etq % esp !== 0) continue;
    const k = c.etq / esp; if (k > 5) continue;
    let ok = true;
    for (let i = 1; i < k; i++) { const o = porN[n + i]; if (!MAQD._livre(o, c) || (o._pieces || []).length + (o.offcuts_json || []).length !== esp) { ok = false; break; } }
    if (ok) return { n: n, k: k, s: s, porEtq: true };
  }
  return null;
};

MAQD._aplica = function (c, pl, mat, r) {
  c.batch = pl.batch; c.planId = pl.planId;
  c.sheet = r.s; c.nChapa = r.n; c.k = r.k; c.porEtq = r.porEtq;
  // chapas da passada (pilha = k chapas seguidas) — usadas pra confirmar os retalhos (384)
  c.sheetIds = []; for (let i = 0; i < (r.k || 1); i++) { const sh = mat.n[r.n + i]; if (sh && sh.id) { c.sheetIds.push(sh.id); if (MAQD._usadas) MAQD._usadas[sh.id] = true; } }
  // 03/12: casou com outro plano/material que não o informado -> mostra o achado (senão a linha dizia "L0031 v4 Cashemere")
  const outro = c.arq && (c.arq.code !== pl.batch.code || c.arq.version !== pl.version || MAQD.norm(c.arq.material) !== MAQD.norm(mat.nome));
  if (!c.arq || c.arqVelho || outro) { c.arqDeduzido = true; c.arqTxt = mat.nome; c.arqLote = pl.batch.code + ' v' + pl.version; }
  c.tipo = r.s.source === 'retalho' || r.s.offcut_id ? 'retalho' : 'inteira';
  c.pecas = (r.s._pieces || []).length * r.k;
  c.oc = (r.s.offcuts_json || []).length * r.k;
  if (r.bloco) { c.pecas = 0; c.oc = 0; for (let i = 0; i < r.k; i++) { c.pecas += (mat.n[r.n + i]._pieces || []).length; c.oc += (mat.n[r.n + i].offcuts_json || []).length; } }
  c.medida = Math.round(r.s.width_mm) + ' × ' + Math.round(r.s.height_mm);
};

MAQD.casaComPlano = async function (chapas) {
  const erp = LOTES.erp();
  if (!chapas.length) return;
  chapas.forEach(function (c) { c.sheet = null; c.k = 1; });
  MAQD._usadas = {};
  // 1) arquivo informado pela máquina
  const pastas = {};
  chapas.forEach(function (c) { if (c.arq && c.arq.pastaDup && c.arq.version == null) (pastas[c.arq.pastaDup] = pastas[c.arq.pastaDup] || []).push(c.arq); });
  for (const k of Object.keys(pastas)) {
    try {
      const j = ((await erp.from('machine_jobs').select('plan_id').eq('machine', MAQD.MAQ).eq('folder_name', k).neq('status', 'cancelado').order('created_at', { ascending: false }).limit(1)).data || [])[0];
      const pd = j && j.plan_id ? (await erp.from('cut_plans').select('version').eq('id', j.plan_id).maybeSingle()).data : null;
      pastas[k].forEach(function (a) { if (pd) a.version = pd.version; else a.code = null; });
    } catch (e) { pastas[k].forEach(function (a) { a.code = null; }); console.warn('[maquina-dia] duplado', k, e); }
  }
  const chaves = {};
  chapas.forEach(function (c) { if (c.arq && c.arq.code && !c.arqVelho) chaves[c.arq.code + '|' + c.arq.version] = c.arq; });
  const porChave = {};
  for (const k of Object.keys(chaves)) {
    try {
      const a = chaves[k];
      const b = (await erp.from('batches').select('id, code, name').eq('code', a.code).maybeSingle()).data;
      if (!b) continue;
      const p = (await erp.from('cut_plans').select('id, version, created_at, status').eq('batch_id', b.id).eq('version', a.version).maybeSingle()).data;
      if (!p) continue;
      porChave[k] = await MAQD._carregaPlano(p, b);
    } catch (e) { console.warn('[maquina-dia] plano', k, e); }
  }
  chapas.forEach(function (c) {
    const pl = c.arq && c.arq.code && !c.arqVelho ? porChave[c.arq.code + '|' + c.arq.version] : null;
    if (!pl) return;
    const mat = pl.porMat[MAQD.norm(c.arq.material)];
    let r = mat && MAQD._casaChapa(c, mat.n);
    // 16/12 (L0046 v3 Diamond, 12:56): a máquina NÃO mandou CompleteBoardId na passada
    // (sem a/b) -> não havia candidata e a linha ficou "não achei no plano". Arquivo ABERTO:
    // procura a 1ª sequência de chapas AINDA NÃO CORTADAS cujas etiquetas batem (pilha
    // até 5). Só com 3+ etiquetas por chapa (com 1–2 qualquer chapa "bate").
    if (!r && mat && c.arq.aberto && c.a == null && c.painel == null && c.etq > 0) r = MAQD._casaSemBoard(c, mat.n);
    // chapa de 1–2 etiquetas: a contagem sozinha não prova pilha (reimpressão vira pilha
    // falsa) -> só vale pilha de chapas seguidas, livres e do mesmo tamanho (16/12)
    if (r && r.k > 1 && ((r.s._pieces || []).length + (r.s.offcuts_json || []).length) <= 2) {
      r = (c.arq.aberto && MAQD._casaPilhaPequena(c, mat.n)) || { n: r.n, k: 1, s: r.s, porEtq: false };
    }
    if ((!r || !r.porEtq) && mat && c.arq.aberto) { const rp = MAQD._casaPilhaPequena(c, mat.n) || MAQD._casaPilhasSeguidas(c, mat.n); if (rp) r = rp; }
    // 03/12: só confia no arquivo informado se as ETIQUETAS baterem. A máquina
    // avisa o arquivo que ENTROU na pasta CUTTING, não o que está aberto (em
    // 03/12 entraram White Classic + Stone Grey do L0031 juntos e o operador
    // cortou o Stone Grey; de manhã cortou o Natural Carini com o Honey informado).
    if (r && r.porEtq) { MAQD._aplica(c, pl, mat, r); return; }
    // arquivo ABERTO na máquina (plano_atual): é ele, mesmo sem a etiqueta bater
    // (reimpressão, retalho de 1 peça). Chapa = a+1, senão o número que a máquina deu.
    if (!c.arq.aberto || !mat) return;
    let ra = r || (c.a != null && mat.n[c.a + 1] ? { n: c.a + 1, k: 1, s: mat.n[c.a + 1], porEtq: false } : null);
    if (ra) MAQD._aplica(c, pl, mat, ra);
  });
  // 2) a máquina não informou o arquivo (02/12: arquivo não passou pela pasta
  //    CUTTING): procura nos planos salvos ATÉ a hora da passada (últimos 4 dias;
  //    empate = o não marcado como cortado, depois o mais novo) a chapa cujas etiquetas batem. Só troca
  //    de arquivo com 3+ etiquetas por chapa (1–2 etiquetas batem com qualquer
  //    retalho); com 1–2 só continua no arquivo da passada anterior.
  const sem = chapas.filter(function (c) { return !c.sheet; });
  if (!sem.length) return;
  const t1 = sem.reduce(function (m, c) { return c.t > m ? c.t : m; }, sem[0].t);
  const t0 = new Date(new Date(sem[0].t).getTime() - 4 * 86400000).toISOString();
  const cands = [];
  try {
    const ps = (await erp.from('cut_plans').select('id, version, created_at, status, batch_id').gte('created_at', t0).lte('created_at', t1)).data || [];
    const ids = Array.from(new Set(ps.map(function (p) { return p.batch_id; })));
    const bs = ids.length ? ((await erp.from('batches').select('id, code, name').in('id', ids)).data || []) : [];
    const bPor = {}; bs.forEach(function (b) { bPor[b.id] = b; });
    for (const p of ps) {
      if (!bPor[p.batch_id]) continue;
      const pl = await MAQD._carregaPlano(p, bPor[p.batch_id]);
      Object.keys(pl.porMat).forEach(function (k) { cands.push({ pl: pl, mat: pl.porMat[k] }); });
    }
  } catch (e) { console.warn('[maquina-dia] adivinhar arquivo', e); return; }
  let ant = null, antN = null, antK = 1, antT = null;
  const informado = function (c, cd) {
    if (!c.arq || !c.arq.code || c.arqVelho) return 0;
    if (cd.pl.batch.code !== c.arq.code || cd.pl.version !== c.arq.version) return 0;
    return MAQD.norm(cd.mat.nome) === MAQD.norm(c.arq.material) ? 2 : 1;
  };
  sem.forEach(function (c) {
    // passada anterior foi outra chapa (já casada pelo arquivo informado): perde a sequência
    if (antT && chapas.some(function (o) { return o.sheet && o.t > antT && o.t < c.t && sem.indexOf(o) < 0; })) { ant = null; antN = null; }
    const opts = [];
    cands.forEach(function (cd) {
      // plano salvo depois da passada não serve (2 h de folga: relógio da máquina)
      if (new Date(cd.pl.criado) - new Date(c.t) > 2 * 3600000) return;
      const r = MAQD._casaChapa(c, cd.mat.n);
      if (r && r.porEtq) opts.push({ cd: cd, r: r });
    });
    let pick = ant && opts.find(function (o) { return o.cd === ant; });
    // sequência: o operador selecionou a última chapa da passada anterior (a = antN)
    // e o arquivo dela tem a próxima -> continua nele (pilha igual à anterior)
    if (!pick && ant && c.a != null && c.a === antN && ant.mat.n[c.a + 1]) {
      let k = 1; while (k < antK && ant.mat.n[c.a + 1 + k]) k += 1;
      pick = { cd: ant, r: { n: c.a + 1, k: k, s: ant.mat.n[c.a + 1], porEtq: false } };
    }
    // etiqueta não bateu, mas segue no mesmo arquivo da passada anterior: chapa a+1 (ou b), 1 chapa
    if (!pick && ant && !opts.some(function (o) { return ((o.r.s._pieces || []).length + (o.r.s.offcuts_json || []).length) >= 3; })) {
      const r0 = MAQD._casaChapa(c, ant.mat.n) || (c.a != null && ant.mat.n[c.a + 1] ? { n: c.a + 1, k: 1, s: ant.mat.n[c.a + 1], porEtq: false } : null);
      if (r0) pick = { cd: ant, r: r0 };
    }
    if (!pick) {
      const fortes = opts.filter(function (o) { return o.r.s && ((o.r.s._pieces || []).length + (o.r.s.offcuts_json || []).length) >= 3; });
      // mais de um arquivo bate: o plano mais novo
      // mais de um bate: plano ainda não marcado como cortado, depois o mais novo
      fortes.sort(function (x, y) {
        // arquivo informado pela máquina (mesmo material, depois mesmo plano) vem antes
        const ix = informado(c, x.cd), iy = informado(c, y.cd);
        if (ix !== iy) return iy - ix;
        const cx = x.cd.pl.status === 'cortado' ? 1 : 0, cy = y.cd.pl.status === 'cortado' ? 1 : 0;
        if (cx !== cy) return cx - cy;
        return x.cd.pl.criado < y.cd.pl.criado ? 1 : -1;
      });
      pick = fortes[0] || null;
    }
    if (!pick) return;
    ant = pick.cd; antN = pick.r.n + pick.r.k - 1; antK = pick.r.k; antT = c.t;
    MAQD._aplica(c, pick.cd.pl, pick.cd.mat, pick.r);
  });
};

MAQD.resumos = function (d) {
  const dias = {};
  const dia = function (k) { return dias[k] = dias[k] || { dia: k, inteira: 0, retalho: 0, nao: 0, repetidas: 0, pecas: 0, retrab: 0, chRetrab: 0, oc: 0, etq: 0, alarmes: 0, primeira: null, ultima: null, porHora: {}, etqHora: {}, chapas: [] }; };
  const vistos = {};
  d.chapas.forEach(function (c) {
    const r = dia(MAQD.diaDe(c.t)); const h = new Date(c.t).getHours();
    const tipo = c.sheet ? c.tipo : 'nao';
    c.repetida = false; // contada pela serra: passou de novo = cortou de novo
    r.chapas.push(c);
    const k = c.sheet ? (c.k || 1) : 1;
    r[tipo] += k;
    // 29/12 (Matt: "não contabilizam como produção, é retrabalho"): peça refeita à parte
    if (LOTES.ehRefazer(c.batch)) { r.retrab += c.pecas || 0; r.chRetrab += k; } else r.pecas += c.pecas || 0;
    r.oc += c.oc || 0;
    (r.porHora[h] = r.porHora[h] || { inteira: 0, retalho: 0, nao: 0 })[tipo] += k;
    if (!r.primeira || c.t < r.primeira) r.primeira = c.t;
    if (!r.ultima || c.t > r.ultima) r.ultima = c.t;
  });
  d.etq.forEach(function (e) { const r = dia(MAQD.diaDe(e.t)); r.etq += e.n; const h = new Date(e.t).getHours(); r.etqHora[h] = (r.etqHora[h] || 0) + e.n; });
  d.alarmes.forEach(function (a) { dia(MAQD.diaDe(a.t)).alarmes++; });
  d.dias = dias;
};

/* ---------------------------------------------------------------- tela */
MAQD.render = function (params, x) {
  const d = x.d;
  const r = d.dias[x.dia] || { inteira: 0, retalho: 0, nao: 0, repetidas: 0, pecas: 0, retrab: 0, chRetrab: 0, oc: 0, etq: 0, alarmes: 0, porHora: {}, etqHora: {}, chapas: [] };
  const hora = function (iso) { return iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—'; };
  const ehHoje = x.dia === x.hoje;
  const dt = new Date(x.dia + 'T12:00:00');
  const passo = function (n) { const y = new Date(dt); y.setDate(y.getDate() + n); return MAQD.diaDe(y); };
  const nav = '<div class="mqd-nav">' +
    '<a class="erp-btn-secondary erp-btn-sm" href="#/maquina-dia?dia=' + passo(-1) + '" title="Dia anterior">◀</a>' +
    '<input type="date" id="mqd-dia" value="' + x.dia + '" max="' + x.hoje + '">' +
    (ehHoje ? '<span class="erp-muted erp-small">atualiza a cada 30 s</span>'
      : '<a class="erp-btn-secondary erp-btn-sm" href="#/maquina-dia?dia=' + passo(1) + '" title="Próximo dia">▶</a> <a class="erp-btn-secondary erp-btn-sm" href="#/maquina-dia">Hoje</a>') +
    '</div>';
  let online = '';
  if (x.status) {
    const seg = Math.max(0, Math.round((Date.now() - new Date(x.status.received_at).getTime()) / 1000));
    online = seg < 90 ? UI.pill('Máquina online', 'erp-pill-ok')
      : UI.pill('Máquina sem sinal há ' + (seg < 3600 ? Math.round(seg / 60) + ' min' : Math.round(seg / 3600) + ' h'), 'erp-pill-neutral');
  }
  const total = r.inteira + r.retalho + r.nao;
  const ident = r.inteira + r.retalho, prod = ident - r.chRetrab, espEtq = r.pecas + r.retrab + r.oc;
  const kpis = '<div class="erp-grid erp-grid-4 mqd-kpis">' +
    UI.kpi('Chapas cortadas', String(total), total ? r.chapas.length + ' passadas da serra (pilha de 2+ chapas = 1 passada)' : 'nenhuma chapa') +
    UI.kpi('Inteiras / retalhos', '<span class="mqd-dot" style="background:' + MAQD.COR.inteira + '"></span>' + r.inteira + ' / <span class="mqd-dot" style="background:' + MAQD.COR.retalho + '"></span>' + r.retalho, r.nao ? r.nao + ' sem plano identificado (arquivo da máquina não informado)' : 'pelo plano de corte do ERP') +
    UI.kpi('Peças cortadas', ident ? String(r.pecas) : '—', r.retrab ? '+ ' + r.retrab + ' de retrabalho, fora desta conta' : r.nao ? 'só das chapas identificadas no plano' : 'sem contar retalhos gerados') +
    UI.kpi('Retalhos gerados', String(r.oc), 'sobras que viraram estoque (OC)') +
    UI.kpi('Etiquetas impressas', String(r.etq), 'peças + retalhos gerados' + (espEtq ? ' · esperado ' + espEtq : '')) +
    UI.kpi('Primeira / última chapa', hora(r.primeira) + ' – ' + hora(r.ultima), r.primeira ? MAQD._horasAtivas(r) + ' com corte' : '—') +
    UI.kpi('Alarmes', String(r.alarmes), r.alarmes ? 'lista no fim da página' : 'nenhum') +
    UI.kpi('Peças por chapa', prod ? MAQD.numTxt(Math.round(r.pecas / prod * 10) / 10) : '—', 'média das chapas identificadas') +
    '</div>';
  const lista = r.chapas.slice().reverse().map(function (c) {
    const lote = c.batch ? '<a href="#/lotes/' + UI.esc(c.batch.id) + '">' + UI.esc(c.batch.code) + '</a> v' + (c.arqLote ? c.arqLote.split(' v')[1] : c.arq.version)
      : (c.arq && c.arq.code && !c.arqVelho ? UI.esc(c.arq.code) + ' v' + c.arq.version : '?');
    const tipo = c.sheet
      ? '<span class="mqd-dot" style="background:' + MAQD.COR[c.tipo] + '"></span>' + (c.tipo === 'retalho' ? 'Retalho' : 'Chapa inteira')
      : '<span class="erp-muted">não achei no plano</span>';
    return '<tr><td>' + hora(c.t) + '</td><td>' + lote + '</td><td>' + (c.arqDeduzido ? UI.esc(c.arqTxt) + ' <span class="erp-muted erp-small" title="A máquina não informou o arquivo: achado pelas etiquetas impressas nesta passada">(pelas etiquetas)</span>' : c.arqVelho ? '<span class="erp-muted" title="A máquina não avisou arquivo novo; o último foi de ' + UI.esc(new Date(c.arqEm).toLocaleString('pt-BR')) + '">não informado</span>' : UI.esc(c.arq ? c.arq.material : '—')) + (c.deduzido ? ' <span class="erp-muted erp-small" title="O monitor foi ligado com este arquivo já aberto: deduzido pelo próximo arquivo">(deduzido)</span>' : '') + '</td>' +
      '<td class="mqd-r">' + (c.nChapa != null ? (c.k > 1 ? c.nChapa + ' (pilha de ' + c.k + ')' : c.nChapa) : (c.painel == null ? '—' : c.painel)) + '</td><td class="mqd-r">' + c.tiras + '</td><td>' + tipo + (c.repetida ? ' <span class="erp-pill erp-pill-warn" title="Mesma chapa do mesmo arquivo de novo (operador voltou na lista). Não soma nos totais.">de novo</span>' : '') + '</td>' +
      '<td class="mqd-r">' + (c.medida || '—') + '</td><td class="mqd-r">' + (c.sheet ? c.pecas + (LOTES.ehRefazer(c.batch) ? ' <span class="erp-muted">retrabalho</span>' : '') : '—') + '</td><td class="mqd-r">' + (c.sheet ? c.oc : '—') + '</td>' +
      '<td class="mqd-r">' + MAQD._etqCel(c) + '</td></tr>';
  }).join('');
  const tabela = r.chapas.length
    ? '<div class="mqd-scroll"><table class="erp-table mqd-t"><thead><tr><th>Hora</th><th>Lote</th><th>Material (arquivo)</th><th class="mqd-r">Chapa nº</th><th class="mqd-r" title="Tiras cortadas nesta passada da serra">Tiras</th><th>Tipo</th><th class="mqd-r">Medida (mm)</th><th class="mqd-r">Peças</th><th class="mqd-r">Retalhos gerados</th><th class="mqd-r" title="Etiquetas impressas desde a chapa anterior / esperado (peças + retalhos gerados)">Etiquetas</th></tr></thead><tbody>' + lista + '</tbody></table></div>'
    : '<div class="erp-empty" style="padding:20px">Nenhuma chapa cortada neste dia.</div>';
  const alarmes = d.alarmes.filter(function (a) { return MAQD.diaDe(a.t) === x.dia; });
  const tabAl = alarmes.length ? '<table class="erp-table mqd-t"><tbody>' + alarmes.map(function (a) {
    return '<tr><td style="width:70px">' + hora(a.t) + '</td><td>' + UI.esc(a.txt) + '</td></tr>';
  }).join('') + '</tbody></table>' : '';
  const manuais = MAQD._manuaisDoDia(d.manuais || [], x.dia);
  const tabMan = manuais.length ? '<div class="mqd-scroll"><table class="erp-table mqd-t"><thead><tr><th>Hora</th><th class="mqd-r">Peça (mm)</th><th class="mqd-r">Espessura</th><th class="mqd-r">Qtd</th><th>Cortes (mm)</th><th class="mqd-r" title="Vezes seguidas que o operador salvou o mesmo corte">Vezes</th></tr></thead><tbody>' + manuais.map(function (m) {
    return '<tr><td>' + hora(m.t) + '</td><td class="mqd-r">' + UI.esc(m.chapa) + '</td><td class="mqd-r">' + UI.esc(m.esp) + '</td><td class="mqd-r">' + UI.esc(m.qtd) + '</td><td>' + UI.esc(m.cortes) + '</td><td class="mqd-r">' + m.vezes + '</td></tr>';
  }).join('') + '</tbody></table></div>' : '';
  return MAQD._css() +
    UI.head('Máquina · dia a dia',
      'Seccionadora — o que foi cortado em cada dia, lido do monitor da máquina. Chapa inteira × retalho e peças vêm do plano de corte do ERP, pelo número da chapa no arquivo da máquina. ' + online, nav) +
    kpis +
    UI.panel('Chapas por hora', MAQD._grafHoras(r)) +
    UI.panel('Histórico (últimos ' + MAQD.DIAS + ' dias)', MAQD._historico(x)) +
    UI.panel('Chapas cortadas no dia (' + r.chapas.length + ')', tabela) +
    (tabMan ? UI.panel('Cortes manuais no dia (' + manuais.length + ')', '<p class="erp-muted erp-small" style="margin:0 0 8px">Cortes digitados direto na máquina (tela de corte manual do PanelSaw), fora do plano de corte. Não entram em chapas, peças nem etiquetas acima.</p>' + tabMan) : '') +
    (tabAl ? UI.panel('Alarmes do dia (' + alarmes.length + ')', tabAl) : '') +
    '<p class="erp-muted erp-small">O monitor da máquina foi instalado em 01/12/2026 — antes disso não há histórico (e no próprio dia 01/12 as primeiras chapas da manhã ficaram de fora). ' +
    '"Não achei no plano" = o arquivo da máquina não bateu com um plano salvo no ERP (lote, versão ou material).</p>';
};

// cortes manuais (evento 'corte_manual' do monitor: Temp\\EditBoard.xml / SimpleCut):
// "EditBoard.xml | chapa 765 x 2750 | esp 20 | qtd 1 | material  | cortes 60,60,150"
// O mesmo corte salvo várias vezes seguidas (até 10 min) vira uma linha só.
MAQD._manuaisDoDia = function (lista, dia) {
  const out = [];
  lista.filter(function (m) { return MAQD.diaDe(m.t) === dia; }).forEach(function (m) {
    const g = function (re) { const x = re.exec(m.det); return x ? x[1].trim() : ''; };
    const it = { t: m.t, chapa: g(/chapa\s+([^|]+)/), esp: g(/esp\s+([^|]+)/), qtd: g(/qtd\s+([^|]+)/), cortes: g(/cortes\s+([^|]*)/), vezes: 1 };
    const u = out[out.length - 1];
    if (u && u.chapa === it.chapa && u.esp === it.esp && u.qtd === it.qtd && u.cortes === it.cortes && new Date(it.t) - new Date(u.tf || u.t) <= 600000) { u.vezes++; u.tf = it.t; return; }
    out.push(it);
  });
  return out.reverse();
};

MAQD._etqCel = function (c) {
  if (c.etq == null) return '<span class="erp-muted">—</span>';
  if (!c.sheet) return String(c.etq);
  const esp = c.pecas + c.oc;
  if (c.etq === esp) return c.etq + ' <span class="mqd-ok" title="bate com o plano">✓</span>';
  return '<span class="mqd-dif" title="esperado ' + esp + ' (peças + retalhos gerados)">' + c.etq + ' / ' + esp + '</span>';
};

MAQD._horasAtivas = function (r) { const n = Object.keys(r.porHora).length; return n + (n === 1 ? ' hora' : ' horas'); };

MAQD._hh = function (h) { return String(h).padStart(2, '0') + 'h'; };

// barras empilhadas por hora (inteira / retalho / sem plano) + etiquetas por hora em gráfico próprio (sem segundo eixo)
MAQD._grafHoras = function (r) {
  const horas = Object.keys(r.porHora).concat(Object.keys(r.etqHora)).map(Number);
  if (!horas.length) return '<div class="erp-empty" style="padding:20px">Sem atividade neste dia.</div>';
  const h0 = Math.max(0, Math.min.apply(null, horas) - 1), h1 = Math.min(23, Math.max.apply(null, horas) + 1);
  const n = h1 - h0 + 1, W = 900, L = 34, H = 170, colW = (W - L) / n, bw = Math.min(34, colW - 6);
  const somas = Object.keys(r.porHora).map(function (h) { const p = r.porHora[h]; return p.inteira + p.retalho + p.nao; });
  const max = Math.max(1, Math.max.apply(null, somas.concat([0])));
  const maxE = Math.max(1, Math.max.apply(null, Object.keys(r.etqHora).map(function (h) { return r.etqHora[h]; }).concat([0])));
  const passo = Math.max(1, Math.ceil(max / 4));
  let g = '';
  for (let v = 0; v <= max; v += passo) {
    const y = H - (v / max) * (H - 12);
    g += '<line x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" class="mqd-grid"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" class="mqd-ax" text-anchor="end">' + v + '</text>';
  }
  for (let i = 0; i < n; i++) {
    const h = h0 + i, x = L + i * colW + (colW - bw) / 2, p = r.porHora[h] || { inteira: 0, retalho: 0, nao: 0 };
    let y = H;
    ['inteira', 'retalho', 'nao'].forEach(function (k) {
      if (!p[k]) return;
      const hh = (p[k] / max) * (H - 12);
      g += '<rect x="' + x + '" y="' + (y - hh + 1) + '" width="' + bw + '" height="' + Math.max(1, hh - 2) + '" rx="3" fill="' + MAQD.COR[k] + '"/>';
      y -= hh;
    });
    g += '<rect x="' + (L + i * colW) + '" y="0" width="' + colW + '" height="' + H + '" fill="transparent" class="mqd-hit"><title>' + MAQD._hh(h) +
      ' — chapas inteiras ' + p.inteira + ', retalhos ' + p.retalho + (p.nao ? ', sem plano ' + p.nao : '') + ', etiquetas ' + (r.etqHora[h] || 0) + '</title></rect>';
    g += '<text x="' + (L + i * colW + colW / 2) + '" y="' + (H + 16) + '" class="mqd-ax" text-anchor="middle">' + MAQD._hh(h) + '</text>';
  }
  const H2 = 70;
  let e = '';
  for (let i = 0; i < n; i++) {
    const h = h0 + i, v = r.etqHora[h] || 0;
    if (!v) continue;
    const x = L + i * colW + (colW - bw) / 2, hh = (v / maxE) * (H2 - 14);
    e += '<rect x="' + x + '" y="' + (H2 - hh) + '" width="' + bw + '" height="' + hh + '" rx="3" fill="' + MAQD.COR.etq + '"><title>' + MAQD._hh(h) + ' — ' + v + ' etiquetas</title></rect>' +
      (hh > 14 ? '<text x="' + (x + bw / 2) + '" y="' + (H2 - hh - 3) + '" class="mqd-ax" text-anchor="middle">' + v + '</text>' : '');
  }
  const leg = '<div class="mqd-leg"><span><i style="background:' + MAQD.COR.inteira + '"></i>Chapa inteira</span><span><i style="background:' + MAQD.COR.retalho + '"></i>Retalho</span>' +
    (r.nao ? '<span><i style="background:' + MAQD.COR.nao + '"></i>Sem plano identificado</span>' : '') + '</div>';
  return leg + '<svg viewBox="0 0 ' + W + ' ' + (H + 22) + '" class="mqd-svg" role="img" aria-label="Chapas cortadas por hora">' + g + '</svg>' +
    '<div class="mqd-sub">Etiquetas impressas por hora</div><svg viewBox="0 0 ' + W + ' ' + (H2 + 4) + '" class="mqd-svg" role="img" aria-label="Etiquetas por hora">' + e + '</svg>';
};

// 03/12 (Matt: "deixa esse em colunas e acrescenta um de linhas com número de peças"):
// 2º gráfico, mesmas colunas de dia, linha verde = peças cortadas no dia
MAQD._grafPecas = function (x, rs, W, L, H, colW) {
  const maxP = Math.max(1, Math.max.apply(null, rs.map(function (r) { return r.pecas; })));
  const cor = MAQD.COR.pecas, T = 22;
  let g = '<text x="' + L + '" y="12" class="mqd-ax" style="font-weight:700;letter-spacing:.06em">PEÇAS CORTADAS POR DIA</text>' +
    '<line x1="' + L + '" x2="' + W + '" y1="' + (H + T) + '" y2="' + (H + T) + '" class="mqd-grid"/>' +
    '<line x1="' + L + '" x2="' + W + '" y1="' + (T + 10) + '" y2="' + (T + 10) + '" class="mqd-grid"/><text x="' + (L - 6) + '" y="' + (T + 14) + '" class="mqd-ax" text-anchor="end">' + maxP + '</text>';
  const pts = [];
  rs.forEach(function (r, i) {
    const x0 = L + i * colW, cx = x0 + colW / 2;
    if (r.dia === x.dia) g += '<rect x="' + x0 + '" y="' + T + '" width="' + colW + '" height="' + (H + 18) + '" fill="rgba(37,125,224,.10)"/>';
    if (r.pecas > 0 || r.inteira + r.retalho + r.nao > 0 || LOTES.contaNaMedia(new Date(r.dia + 'T12:00:00'), 0, x.inicio)) pts.push([cx, H + T - (r.pecas / maxP) * (H - 10), r.pecas, r.dia]);   // dia útil parado = 0
    const dd = new Date(r.dia + 'T12:00:00');
    if (i % 3 === 0 || i === rs.length - 1) g += '<text x="' + cx + '" y="' + (H + T + 14) + '" class="mqd-ax" text-anchor="middle">' + String(dd.getDate()).padStart(2, '0') + '/' + String(dd.getMonth() + 1).padStart(2, '0') + '</text>';
  });
  // MÉDIA DOS ÚLTIMOS 30 DIAS (15/12, Matt: "linha azul fraquinha com o número médio de peças"):
  // 30/12 (Matt): segunda a sexta sempre conta, mesmo zero; fim de semana e feriado não (LOTES.mediaDias).
  if (rs.length) {
    const lst = rs.map(function (r) { return { d: new Date(r.dia + 'T12:00:00'), n: r.pecas }; });
    const hj = new Date(x.hoje + 'T12:00:00'), seg = new Date(hj); seg.setDate(seg.getDate() - (seg.getDay() + 6) % 7);
    const m30 = LOTES.mediaDias(lst, x.inicio), mM = LOTES.mediaDias(lst.filter(function (q) { return q.d.getMonth() === hj.getMonth() && q.d.getFullYear() === hj.getFullYear(); }), x.inicio),
      mS = LOTES.mediaDias(lst.filter(function (q) { return q.d >= seg; }), x.inicio);
    if (m30.dias) {
      const med = Math.round(m30.med), ym = H + T - (med / maxP) * (H - 10), um = function (m) { return m.dias ? Math.round(m.med) : '—'; };
      g += '<line x1="' + L + '" x2="' + W + '" y1="' + ym + '" y2="' + ym + '" stroke="rgba(37,125,224,.45)" stroke-width="1.5" stroke-dasharray="6 5"><title>Média dos últimos 30 dias: ' + med + ' peças por dia de trabalho (' + m30.dias + ' dias, ' + m30.zeros + ' zerados). Fim de semana e feriado parados não contam; hoje entra depois das 17h.</title></line>' +
        '<text x="' + W + '" y="12" text-anchor="end" class="mqd-ax" style="fill:rgba(37,125,224,.95);font-weight:600">média por dia de trabalho: semana ' + um(mS) + ' · mês ' + um(mM) + ' · 30 dias ' + med + '</text>';
    }
  }
  if (pts.length > 1) g += '<polyline points="' + pts.map(function (p) { return p[0] + ',' + p[1]; }).join(' ') + '" fill="none" stroke="' + cor + '" stroke-width="2.5" stroke-linejoin="round"/>';
  pts.forEach(function (p) {
    g += '<a href="#/maquina-dia?dia=' + p[3] + '"><circle cx="' + p[0] + '" cy="' + p[1] + '" r="4" fill="#fff" stroke="' + cor + '" stroke-width="2.5"><title>' + p[2] + ' peças</title></circle></a>' +
      '<text x="' + p[0] + '" y="' + (p[1] - 8) + '" class="mqd-ax" text-anchor="middle" style="fill:' + cor + ';font-weight:700">' + p[2] + '</text>';
  });
  return '<svg viewBox="0 0 ' + W + ' ' + (H + T + 20) + '" class="mqd-svg" style="margin-top:14px" role="img" aria-label="Peças por dia">' + g + '</svg>';
};

MAQD._historico = function (x) {
  const dias = [];
  const fim = new Date(x.hoje + 'T12:00:00');
  for (let i = MAQD.DIAS - 1; i >= 0; i--) { const y = new Date(fim); y.setDate(y.getDate() - i); dias.push(MAQD.diaDe(y)); }
  const vazio = function (k) { return { dia: k, inteira: 0, retalho: 0, nao: 0, pecas: 0, retrab: 0, oc: 0, etq: 0, alarmes: 0 }; };
  const rs = dias.map(function (k) { return x.d.dias[k] || vazio(k); });
  const max = Math.max(1, Math.max.apply(null, rs.map(function (r) { return r.inteira + r.retalho + r.nao; })));
  const W = 900, L = 34, H = 120, colW = (W - L) / rs.length, bw = Math.max(6, colW - 6);
  let g = '<line x1="' + L + '" x2="' + W + '" y1="' + H + '" y2="' + H + '" class="mqd-grid"/>' +
    '<line x1="' + L + '" x2="' + W + '" y1="10" y2="10" class="mqd-grid"/><text x="' + (L - 6) + '" y="14" class="mqd-ax" text-anchor="end">' + max + '</text>';
  rs.forEach(function (r, i) {
    const x0 = L + i * colW, xb = x0 + (colW - bw) / 2;
    let y = H;
    ['inteira', 'retalho', 'nao'].forEach(function (k) {
      if (!r[k]) return;
      const hh = (r[k] / max) * (H - 10);
      g += '<rect x="' + xb + '" y="' + (y - hh + 1) + '" width="' + bw + '" height="' + Math.max(1, hh - 2) + '" rx="2" fill="' + MAQD.COR[k] + '"/>';
      y -= hh;
    });
    const dd = new Date(r.dia + 'T12:00:00');
    g += '<a href="#/maquina-dia?dia=' + r.dia + '"><rect x="' + x0 + '" y="0" width="' + colW + '" height="' + (H + 18) + '" class="mqd-hit" fill="' + (r.dia === x.dia ? 'rgba(37,125,224,.10)' : 'transparent') + '"><title>' +
      dd.toLocaleDateString('pt-BR') + ' — chapas inteiras ' + r.inteira + ', retalhos ' + r.retalho + ', peças ' + r.pecas + ', etiquetas ' + r.etq + '</title></rect></a>';
    if (i % 3 === 0 || i === rs.length - 1) g += '<text x="' + (x0 + colW / 2) + '" y="' + (H + 14) + '" class="mqd-ax" text-anchor="middle">' + String(dd.getDate()).padStart(2, '0') + '/' + String(dd.getMonth() + 1).padStart(2, '0') + '</text>';
  });
  const comDado = rs.filter(function (r) { return r.inteira + r.retalho + r.nao + r.etq > 0 || LOTES.contaNaMedia(new Date(r.dia + 'T12:00:00'), 0, x.inicio); }).reverse();
  const linhas = comDado.map(function (r) {
    return '<tr class="mqd-dia' + (r.dia === x.dia ? ' on' : '') + '" data-dia="' + r.dia + '"><td>' +
      new Date(r.dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) + '</td>' +
      '<td class="mqd-r">' + r.inteira + '</td><td class="mqd-r">' + r.retalho + '</td><td class="mqd-r">' + r.pecas + '</td><td class="mqd-r">' + r.retrab + '</td><td class="mqd-r">' + r.oc + '</td><td class="mqd-r">' + r.etq + '</td><td class="mqd-r">' + r.alarmes + '</td></tr>';
  }).join('');
  const ks = ['inteira', 'retalho', 'pecas', 'retrab', 'oc', 'etq', 'alarmes'];
  const tot = comDado.reduce(function (a, r) { ks.forEach(function (k) { a[k] += r[k]; }); return a; }, { inteira: 0, retalho: 0, pecas: 0, retrab: 0, oc: 0, etq: 0, alarmes: 0 });
  return '<svg viewBox="0 0 ' + W + ' ' + (H + 20) + '" class="mqd-svg" role="img" aria-label="Chapas por dia">' + g + '</svg>' +
    MAQD._grafPecas(x, rs, W, L, H, colW) +
    (comDado.length
      ? '<table class="erp-table mqd-t"><thead><tr><th>Dia</th><th class="mqd-r">Chapas inteiras</th><th class="mqd-r">Retalhos usados</th><th class="mqd-r">Peças</th><th class="mqd-r">Retrabalho</th><th class="mqd-r">Retalhos gerados</th><th class="mqd-r">Etiquetas</th><th class="mqd-r">Alarmes</th></tr></thead><tbody>' + linhas + '</tbody>' +
        '<tfoot><tr><td><b>Total</b></td>' + ks.map(function (k) { return '<td class="mqd-r"><b>' + tot[k] + '</b></td>'; }).join('') + '</tr></tfoot></table>'
      : '');
};

MAQD._css = function () {
  return '<style>' +
    '.mqd-nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.mqd-nav input{padding:5px 8px}' +
    '.mqd-kpis{margin-bottom:14px}.mqd-dot{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:middle}' +
    '.mqd-svg{width:100%;height:auto;display:block}.mqd-grid{stroke:#e5e7eb;stroke-width:1}.mqd-ax{font-size:11px;fill:#6b7280}' +
    '.mqd-hit:hover{fill:rgba(0,0,0,.04)}' +
    '.mqd-leg{display:flex;gap:16px;font-size:13px;color:#374151;margin-bottom:6px}.mqd-leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}' +
    '.mqd-sub{font-size:12px;color:#6b7280;margin:10px 0 2px}' +
    '.mqd-r{text-align:right}.mqd-t td,.mqd-t th{white-space:nowrap}.mqd-scroll{max-height:420px;overflow:auto}' +
    '.mqd-ok{color:#0a7a2f;font-weight:700}.mqd-dif{color:#b45309;font-weight:600}' +
    '.mqd-dia{cursor:pointer}.mqd-dia:hover td{background:#f8fafc}.mqd-dia.on td{background:#eff6ff;font-weight:600}' +
    '</style>';
};

MAQD.after = function (params, x) {
  const inp = document.getElementById('mqd-dia');
  if (inp) inp.addEventListener('change', function () { if (this.value) location.hash = '#/maquina-dia?dia=' + this.value; });
  document.querySelectorAll('.mqd-dia[data-dia]').forEach(function (tr) {
    tr.addEventListener('click', function () { location.hash = '#/maquina-dia?dia=' + tr.getAttribute('data-dia'); });
  });
  if (MAQD._timer) { clearTimeout(MAQD._timer); MAQD._timer = null; }
  if (x.dia === x.hoje) {
    MAQD._timer = setTimeout(function () {
      if (!/^#\/maquina-dia/.test(location.hash)) return;
      // lendo lá embaixo: não pula pro topo, tenta de novo daqui a 30 s
      if (window.scrollY > 120) { MAQD.after(params, x); return; }
      if (typeof APP !== 'undefined' && typeof APP.render === 'function') APP.render();
    }, 30000);
  }
};

/* ============================================================
   VIGIA DO CORTE (23/12, Matt: "achei que já estava fazendo sozinho, pode fazer
   isso" / "não acesso o sistema nas máquinas"). Roda por trás em QUALQUER tela do
   ERP e no app do celular, de 2 em 2 min: lê as passadas da serra dos últimos 3
   dias, confirma chapa e retalhos (confirmaRetalhos, mesma regra de sempre) e, no
   plano enviado direto, conta as chapas e fecha o plano quando TODAS estão
   confirmadas (o gatilho da 384 libera o resto dos retalhos). Falta 1 chapa sem
   certeza = não fecha: "Marcar como cortado" continua valendo.
   Não usa o CutNum do Work.db: lote inteiro cortado aparece lá com tudo 0.
   ============================================================ */
(function () {
  // duas leituras ao mesmo tempo dividiam MAQD._usadas e uma tirava chapa da outra
  const casa = MAQD.casaComPlano; let fila = Promise.resolve();
  MAQD.casaComPlano = function (chapas) {
    const p = fila.then(function () { return casa.call(MAQD, chapas); });
    fila = p.catch(function () { /* a próxima segue */ });
    return p;
  };
})();
MAQD.fechaPlanos = async function () {
  const erp = LOTES.erp();
  const r = await erp.from('machine_jobs').select('id, plan_id, cut_status, sheets_cut, cut_started_at').eq('machine', MAQD.MAQ).eq('status', 'na_maquina').neq('cut_status', 'cortado').limit(60);
  if (r.error) throw r.error;
  const jobs = (r.data || []).filter(function (j) { return j.plan_id; });
  for (const j of jobs) {
    const s = await erp.from('cut_plan_sheets').select('id, cut_at').eq('plan_id', j.plan_id).limit(1000);
    if (s.error) throw s.error;
    const tot = (s.data || []).length, n = (s.data || []).filter(function (x) { return x.cut_at; }).length;
    if (!tot || !n || (n < tot && n === Number(j.sheets_cut))) continue;
    const agora = new Date().toISOString(), fim = n === tot;
    if (fim) {
      const u = await erp.from('cut_plans').update({ status: 'cortado' }).eq('id', j.plan_id).eq('status', 'salvo');
      if (u.error) throw u.error;
    }
    const up = await erp.from('machine_jobs').update(Object.assign({ sheets_cut: n, sheets_total: tot, cut_status: fim ? 'cortado' : 'cortando', cut_started_at: j.cut_started_at || agora }, fim ? { cut_done_at: agora } : {}))
      .eq('id', j.id).neq('cut_status', 'cortado').select('id');   // duas telas abertas: só uma grava o fim
    if (up.error) throw up.error;
    if (fim && (up.data || []).length) await erp.from('machine_job_events').insert({ job_id: j.id, tipo: 'cortado', detalhe: tot + ' chapa(s), conferidas pelas etiquetas' });
  }
};
MAQD.vigia = async function () {
  if (MAQD._vigiando || typeof DATA === 'undefined' || !DATA.user || !DATA.isEquipe) return;
  MAQD._vigiando = true;
  try {
    const erp = LOTES.erp();
    const u = await erp.from('machine_events').select('id').eq('machine', MAQD.MAQ).in('tipo', ['contador', 'etiqueta']).order('id', { ascending: false }).limit(1);
    const ult = u.data && u.data[0] ? u.data[0].id : null;
    if (ult && ult !== MAQD._vigiaUlt) {
      const desde = new Date(); desde.setHours(0, 0, 0, 0); desde.setDate(desde.getDate() - 3);
      const tipos = ['etiqueta', 'contador', 'plano', 'plano_atual', 'corte_manual', 'alarme'];
      const evs = await MAQD._todas(function () {
        return erp.from('machine_events').select('id, event_at, tipo, detalhe').eq('machine', MAQD.MAQ).in('tipo', tipos).gte('event_at', desde.toISOString())
          .order('event_at', { ascending: true }).order('id', { ascending: true });
      });
      let antes = [];
      for (const t of ['plano', 'plano_atual']) {
        const a = await erp.from('machine_events').select('id, event_at, tipo, detalhe').eq('machine', MAQD.MAQ).eq('tipo', t).lt('event_at', desde.toISOString()).order('event_at', { ascending: false }).limit(1);
        antes = antes.concat(a.data || []);
      }
      antes.sort(function (x, y) { return x.event_at < y.event_at ? -1 : 1; });
      const d = MAQD.calcula(antes.concat(evs));
      await MAQD.casaComPlano(d.chapas);
      MAQD.confirmaRetalhos(d.chapas);
      MAQD._vigiaUlt = ult;
      await new Promise(function (r) { setTimeout(r, 2500); });   // a confirmação acima não devolve promessa
    }
    await MAQD.fechaPlanos();
  } catch (e) { console.warn('[maquina-dia] vigia', e); }
  finally { MAQD._vigiando = false; }
};
setTimeout(MAQD.vigia, 20000);
setInterval(MAQD.vigia, 120000);
