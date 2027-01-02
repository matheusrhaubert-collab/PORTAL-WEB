// Edge Function: email-sales — e-mail do sales@legnocabinets.com dentro da Central de Negócios (02/01/2027).
// A caixa é da KingHost. Envia por SMTP (porta 465; o Supabase bloqueia a 25 e a 587) e lê por IMAP (993).
//
// TELA (POST com o login): { acao:"estado" }
//                          { acao:"enviar", lead_id, chave, assunto, texto, doc_ids?, para? }  sai pro e-mail da ficha (para = outro e-mail da mesma ficha)
//                          { acao:"anexos", evento_id }  administrador: traz os arquivos de um e-mail que ficou sem eles
//                          { acao:"teste" }  administrador: qual servidor da KingHost responde
//                          { acao:"buscar", desde:"2026-09-01" }  administrador: histórico antigo de quem já tem ficha; repetir enquanto vier falta:true
//                          { acao:"buscar", dias? }  traz pro histórico o que chegou e o que saiu pelo webmail
// Quem pode mandar é decidido pelo RLS: admin todos, vendedor só os clientes dele.
// O histórico usa a MESMA referência do script do Gmail (gmail:<Message-ID>), então nada entra duas vezes.
// Nada é apagado nem marcado como lido na caixa do Sales.
//
//   Com conta:"matheus" lê a caixa matheushaubert@ (secret EMAIL_MATHEUS_SENHA): só o histórico, nunca envia por ela.
//
// Secrets: EMAIL_SALES_SENHA (senha da caixa), EMAIL_MATHEUS_SENHA (só pro histórico). Opcionais: EMAIL_SALES_CONTA, EMAIL_SMTP, EMAIL_IMAP, EMAIL_COPIA ("nao" desliga).
// Publicar: publicar-funcao-email.bat

import { Buffer } from "node:buffer";
import nodemailer from "npm:nodemailer@6.9.16";
import MailComposer from "npm:nodemailer@6.9.16/lib/mail-composer/index.js";
import PostalMime from "npm:postal-mime@2.3.2";
import { ANON, SERVICE, SUPABASE_URL, corsHeaders, dbGet, dbInsert, dbPatch, dbRpc, json } from "../_shared/qbo.ts";
import { Imap } from "./imap.ts";
import { NOSSOS, emailDe, foneDe, limpaConversa, nomeDe, pareceCliente } from "./filtro.ts";

const env = (k: string, p = "") => (Deno.env.get(k) || p).trim();
const CONTA = () => env("EMAIL_SALES_CONTA", "sales@legnocabinets.com");
// cópia oculta que o webmail do Sales já manda pro Gmail do Matt desde 31/12
const COPIA = () => { const c = env("EMAIL_COPIA", "matheusrhaubert@gmail.com"); return /@/.test(c) ? c : ""; };
const servidor = (v: string, porta: number) => { const [h, p] = v.split(":"); return { host: h, port: Number(p) || porta }; };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ANEXOS = 15 * 1048576, MAX_BAIXA = 20 * 1048576;
// segunda caixa, só leitura do histórico (02/01/2027, Matt: "a gente responde muita coisa pelo Matheus")
type Caixa = { conta: string; senha: string };
const SALES = (): Caixa => ({ conta: CONTA(), senha: env("EMAIL_SALES_SENHA") });
const MATHEUS = (): Caixa => ({ conta: env("EMAIL_MATHEUS_CONTA", "matheushaubert@legnocabinets.com"), senha: env("EMAIL_MATHEUS_SENHA") });
const conectado = () => !!env("EMAIL_SALES_SENHA");
const ref = (id: string) => "gmail:" + id.slice(0, 80);
const tls = () => env("EMAIL_TESTE") === "1" ? { rejectUnauthorized: false } : undefined;

async function comLogin(caminho: string, jwt: string, corpo?: unknown): Promise<any> {
  const r = await fetch(`${SUPABASE_URL}${caminho}`, { method: corpo ? "POST" : "GET", headers: { apikey: ANON, Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined });
  return r.ok ? await r.json() : null;
}
async function apaga(caminho: string) {
  await fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, { method: "DELETE", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } });
}
// Caminhos da KingHost, na ordem (o mesmo servidor com dois nomes)
const CAMINHOS = (): string[] => env("EMAIL_IMAP") ? env("EMAIL_IMAP").split(",").map((x) => x.trim()) : ["imap.kinghost.net:993", "imap.uni5.net:993"];
let bom = ""; // o que funcionou por último (enquanto a função está acordada)
async function conecta(caminho: string, q: Caixa = SALES()): Promise<Imap> {
  const s = servidor(caminho, 993);
  return await Imap.entra(s.host, s.port, q.conta, q.senha);
}
async function caixa<T>(faz: (c: Imap) => Promise<T>, q: Caixa = SALES()): Promise<T> {
  let c: Imap | undefined, erro: any;
  for (const k of [...new Set([bom, ...CAMINHOS()].filter(Boolean))]) {
    try { c = await conecta(k, q); bom = k; break; }
    catch (e: any) { erro = e; console.error("[email-sales] caminho", k, e?.code || "", e?.message, e?.responseText || ""); if (senhaErrada(e)) break; }
  }
  if (!c) throw erro;
  try { return await faz(c); } finally { await c.logout().catch(() => {}); }
}
/** só administrador: diz qual servidor responde, sem mandar e-mail nenhum */
async function teste() {
  const limpa = (e: any) => String([e?.code, e?.responseText || e?.response || e?.message].filter(Boolean).join(" ")).slice(0, 200);
  const saida: any = {};
  await Promise.all(["imap.kinghost.net:993", "imap.uni5.net:993", "smtpi.kinghost.net:465", "smtp.kinghost.net:465", "smtpi.uni5.net:465"].map(async (k) => {
    const s = servidor(k, 993); let t: any;
    try {
      const fim = new Promise((_, n) => { t = setTimeout(() => n(new Error("sem resposta em 10 s")), 10_000); });
      const c: any = await Promise.race([Deno.connectTls({ hostname: s.host, port: s.port }), fim]);
      const b = new Uint8Array(300), n: any = await Promise.race([c.read(b), fim]); c.close();
      saida["porta " + k] = n ? new TextDecoder().decode(b.subarray(0, n)).trim().slice(0, 120) : "fechou sem falar";
    } catch (e) { saida["porta " + k] = "ERRO " + limpa(e); } finally { clearTimeout(t); }
  }));
  for (const k of CAMINHOS()) { try { const c = await conecta(k); const e = await pastaEnviados(c); await c.abre("INBOX"); const u = await c.desde(new Date(Date.now() - 3 * 86400000));
    saida["entrar " + k] = `ok, ${u.length} e-mails em 3 dias, enviados: ${e || "não achei"}`; saida.pastas = (await c.pastas()).map((p) => p.path + (p.enviados ? " *" : "")).join(", ").slice(0, 900); await c.logout().catch(() => {}); break; } catch (e) { saida["entrar " + k] = "ERRO " + limpa(e); } }
  for (const k of ["smtpi.kinghost.net:465", "smtp.kinghost.net:465"]) {
    const t = nodemailer.createTransport({ ...servidor(k, 465), secure: true, tls: tls(), auth: { user: CONTA(), pass: env("EMAIL_SALES_SENHA") }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 });
    try { await t.verify(); saida["enviar " + k] = "ok"; } catch (e) { saida["enviar " + k] = "ERRO " + limpa(e); } finally { t.close(); }
  }
  return saida;
}
async function pastaEnviados(c: Imap): Promise<string> {
  // pode haver mais de uma "Enviados"; a que está dentro do spam ou da lixeira só vale se for a única
  const l = (await c.pastas()).filter((p) => p.enviados || /(^|[./])(sent|sent items|sent messages|enviad[ao]s|itens enviados)$/i.test(p.path));
  const nota = (p: any) => (/junk|spam|lixo|trash|lixeira/i.test(p.path) ? 100 : 0) + (p.enviados ? 0 : 10) + p.path.split(/[./]/).length;
  return l.sort((a, b) => nota(a) - nota(b))[0]?.path || "";
}
const senhaErrada = (e: any) => e?.code === "EAUTH" || e?.authenticationFailed || /auth|credential|login/i.test(String(e?.response || e?.responseText || ""));

/** nome de quem está logado, pra assinatura e pro histórico */
const nomeDeQuem = async (jwt: string, eu: any): Promise<string> => /^matheus(r|haubert|@)/i.test(eu.email || "") ? "Matheus Haubert" : (await comLogin("/rest/v1/rpc/site_vendedor_meu", jwt, {})) || eu.user_metadata?.full_name || eu.user_metadata?.name || "";

// ---------- ENVIAR ----------
const htmlDe = (t: string) => '<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">' +
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
    .replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}">${u}</a>`).replace(/\r?\n/g, "<br>") + "</div>";
const semRe = (a: string) => a.replace(/^\s*((re|res|enc|fw|fwd)\s*:\s*)+/i, "").trim().toLowerCase();

async function enviar(b: any, jwt: string, eu: any): Promise<Response> {
  const assunto = String(b.assunto || "").replace(/[\r\n]+/g, " ").trim().slice(0, 300), texto = String(b.texto || "").trim();
  const ids: string[] = Array.isArray(b.doc_ids) ? [...new Set<string>(b.doc_ids)].slice(0, 10) : [];
  if (!UUID.test(b.lead_id || "") || !UUID.test(b.chave || "") || ids.some((i) => !UUID.test(i))) return json(400, { error: "Pedido inválido." });
  if (!assunto || !texto) return json(400, { error: "Escreva o assunto e a mensagem." });
  if (texto.length > 50_000) return json(400, { error: "Mensagem longa demais." });
  const l = (await comLogin(`/rest/v1/site_leads?id=eq.${b.lead_id}&principal_id=is.null&select=id,email`, jwt))?.[0];
  if (!l) return json(403, { error: "Este cliente não está na sua lista." });
  // ficha com mais de uma pessoa (juntadas): só vale endereço que está nela
  const pedido = emailDe(b.para), outros = pedido && pedido !== emailDe(l.email) ? (await comLogin(`/rest/v1/site_leads?principal_id=eq.${l.id}&select=email`, jwt)) || [] : [];
  if (pedido && pedido !== emailDe(l.email) && !outros.some((x: any) => emailDe(x.email) === pedido)) return json(400, { error: "Este e-mail não está na ficha." });
  const para = pedido || emailDe(l.email);
  if (!para) return json(400, { error: "Este contato não tem e-mail." });

  const anexos: any[] = []; let soma = 0;
  for (const id of ids) {
    const d = (await comLogin(`/rest/v1/site_lead_docs?id=eq.${id}&select=nome,mime,storage_path`, jwt))?.[0];
    if (!d) return json(403, { error: "Arquivo não encontrado neste cliente." });
    const a = await fetch(`${SUPABASE_URL}/storage/v1/object/lead-documents/${d.storage_path}`, { headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } });
    if (!a.ok) return json(502, { error: `Não consegui abrir o arquivo "${d.nome}".` });
    const dados = new Uint8Array(await a.arrayBuffer()); soma += dados.byteLength;
    if (soma > MAX_ANEXOS) return json(400, { error: "Os anexos passam de 15 MB. Mande menos arquivos." });
    anexos.push({ filename: d.nome, content: Buffer.from(dados), contentType: d.mime || undefined });
  }
  const quem = (await nomeDeQuem(jwt, eu)) || eu.email;
  const de = `LEGNO Cabinets <${CONTA()}>`, mid = `<${crypto.randomUUID()}@${CONTA().split("@")[1]}>`;
  // responde na mesma conversa: último e-mail com este assunto
  const antes = (await dbGet(`site_lead_eventos?lead_id=eq.${l.id}&tipo=eq.email&ref_externa=like.gmail:*&select=ref_externa,meta&order=quando.desc&limit=20`)).find((e) => semRe(String(e.meta?.assunto || "")) === semRe(assunto));
  const pai = antes ? String(antes.ref_externa).slice(6) : "", inReplyTo = /^<[^<>\s]+>$/.test(pai) ? pai : undefined;

  const meta = { assunto, de, para, anexos: anexos.map((a) => a.filename), original: texto.slice(0, 8000) };
  // reserva: a mesma chave nunca manda duas vezes
  const r = await dbInsert("site_lead_eventos", { id: b.chave, lead_id: l.id, tipo: "email", resumo: texto.slice(0, 8000), quem, autor: eu.id, ref_externa: "env:" + b.chave, entrega: "enviando", meta }, "id");
  if (!r.length) return json(200, { ok: true, repetida: true });

  const cru: any = await new Promise((ok, ruim) => new MailComposer({ from: de, to: para, subject: assunto, text: texto, html: htmlDe(texto), messageId: mid, inReplyTo, references: inReplyTo, attachments: anexos }).compile().build((e: any, m: any) => e ? ruim(e) : ok(m)));
  try {
    const t = nodemailer.createTransport({ ...servidor(env("EMAIL_SMTP", "smtpi.kinghost.net"), 465), secure: true, tls: tls(), auth: { user: CONTA(), pass: env("EMAIL_SALES_SENHA") }, connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 90_000 });
    const s = await t.sendMail({ envelope: { from: CONTA(), to: [para, COPIA()].filter(Boolean) }, raw: cru });
    if (!(s.accepted || []).map(String).some((x: string) => x.toLowerCase() === para)) throw Object.assign(new Error("recusado"), { recusado: true });
  } catch (e: any) {
    console.error("[email-sales] envio", e?.code, e?.message);
    // caiu no meio da entrega: pode ter saído, então não diz que pode repetir
    const talvez = !e?.recusado && !e?.responseCode && e?.command === "DATA";
    const erro = senhaErrada(e) ? "A KingHost recusou a senha do Sales. Confira a senha salva."
      : talvez ? "Sem resposta da KingHost. O e-mail pode ter saído: confira antes de mandar de novo."
      : e?.recusado || e?.responseCode ? "A KingHost recusou este e-mail: " + String(e.response || "endereço recusado").slice(0, 200) : "Não consegui falar com a KingHost. Tente de novo.";
    await dbPatch(`site_lead_eventos?id=eq.${b.chave}`, { entrega: "falhou", entrega_erro: erro });
    return json(502, { error: erro });
  }
  // a linha definitiva ENTRA (é a entrada que marca o cliente como Atendido, 458) e a reserva sai
  try {
    await dbInsert("site_lead_eventos", { lead_id: l.id, tipo: "email", direcao: "saiu", resumo: texto.slice(0, 8000), quem, autor: eu.id, ref_externa: ref(mid), entrega: "enviada", meta }, "ref_externa");
    await apaga(`site_lead_eventos?id=eq.${b.chave}`);
  } catch (e) { console.error("[email-sales] histórico", (e as Error).message); }
  // cópia em Enviados do webmail; se falhar, o e-mail já foi
  const guarda = caixa(async (c) => { const p = await pastaEnviados(c); if (p) await c.guarda(p, new Uint8Array(cru)); }).catch((e) => console.error("[email-sales] enviados", e.message));
  const E = (globalThis as any).EdgeRuntime; if (E?.waitUntil) E.waitUntil(guarda); else await guarda;
  return json(200, { ok: true });
}

// ---------- BUSCAR ----------
const naoSao = new Set<string>(); // já olhados e que não são de cliente (só enquanto a função está acordada)
let ultima = 0, rodando: Promise<any> | null = null;
const ends = (l: any[]): string[] => (l || []).map((x) => String(x.address || "").toLowerCase()).filter(Boolean);

/** a data do e-mail; se faltar, for inválida ou do futuro, vale a da caixa */
const dataDe = (...l: string[]): string => { for (const x of l) { const d = new Date(x || ""); if (!isNaN(+d) && +d <= Date.now()) return d.toISOString(); } return new Date().toISOString(); };

async function guardaAnexos(lead: string, evento: string, l: any[]) {
  for (const a of l.slice(0, 10)) {
    try {
      const dados = typeof a.content === "string" ? new TextEncoder().encode(a.content) : new Uint8Array(a.content);
      const ext = (String(a.filename).match(/\.([a-z0-9]{1,8})$/i)?.[1] || "bin").toLowerCase(), path = `${lead}/${crypto.randomUUID()}.${ext}`;
      const up = await fetch(`${SUPABASE_URL}/storage/v1/object/lead-documents/${path}`, { method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": a.mimeType || "application/octet-stream" }, body: dados });
      if (!up.ok) throw new Error("guardar: " + up.status);
      await dbInsert("site_lead_docs", { lead_id: lead, evento_id: evento, nome: String(a.filename).slice(0, 200), storage_path: path, mime: a.mimeType || null, size_bytes: dados.byteLength, origem: "cliente" });
    } catch (e) { console.error("[email-sales] anexo", (e as Error).message); }
  }
}

/** desde = busca do histórico antigo: só de quem JÁ tem ficha, em todas as pastas de conversa; não cria ficha */
async function buscar(dias: number, desde?: Date, q: Caixa = SALES()) {
  const senha = (await dbGet("site_lead_config?id=eq.1&select=token_email"))[0]?.token_email;
  if (!senha) throw new Error("falta a migration 457");
  const clientes = new Set<string>(((await dbRpc("site_lead_email_lista", { p_token: senha })) || []).map((x: any) => String(x?.site_lead_email_lista ?? x).toLowerCase()));
  let novos = 0, fichas = 0, falta = false; const fim = Date.now() + 100_000;
  await caixa(async (c) => {
    const pastas = desde
      ? (await c.pastas()).map((p) => p.path).filter((p) => /enviad|sent/i.test(p) || !/trash|lixeira|junk|spam|draft|rascunho|retorno/i.test(p))
      : ["INBOX", await pastaEnviados(c)].filter(Boolean);
    for (const pasta of pastas) {
      await c.abre(pasta);
      {
        const uids = await c.desde(desde || new Date(Date.now() - dias * 86400000));
        if (!uids.length) continue;
        if (Date.now() > fim) { falta = true; break; }
        const cand: any[] = [];
        for (const m of await c.cabecalhos(uids.sort((a, b) => a - b).slice(desde ? 0 : -600))) {
          const h: any = await new PostalMime().parse(m.cru), v: any = { ...h, from: h.from ? [h.from] : [] }, de = ends(v.from)[0] || "", id = String(v.messageId || "").trim();
          if (!id || (!desde && naoSao.has(id)) || /New LEGNO Partner Lead/i.test(v.subject || "")) continue;
          const nosso = NOSSOS.test(de), cli = nosso ? [...ends(v.to), ...ends(v.cc)].find((x) => clientes.has(x) && !NOSSOS.test(x)) : clientes.has(de) ? de : "";
          if (!cli && desde) continue;
          if (!cli && (nosso || pasta !== "INBOX")) { naoSao.add(id); continue; }
          cand.push({ uid: m.uid, id, cli, nosso, size: m.size, quando: dataDe(v.date, m.quando), v });
        }
        // o que já está no histórico não baixa de novo
        for (let i = 0; i < cand.length; i += 40) {
          const q = cand.slice(i, i + 40).map((x) => '"' + ref(x.id).replace(/["\\]/g, "\\$&") + '"').join(",");
          (await dbGet(`site_lead_eventos?ref_externa=in.(${encodeURIComponent(q)})&select=ref_externa`)).forEach((e) => cand.forEach((x) => { if (ref(x.id) === e.ref_externa) x.tem = true; }));
        }
        let n = 0;
        for (const x of cand.filter((y) => !y.tem)) {
          if (++n > (desde ? 12 : 40) || Date.now() > fim) { falta = true; break; }
          const cabe = x.size <= (desde ? 4 * 1048576 : MAX_BAIXA), inteiro = x.cli && cabe; // no histórico, arquivo grande fica de fora: a função estoura a memória
          const m = await c.mensagem(x.uid, inteiro ? 0 : 300_000);
          if (!m) continue;
          let p = await new PostalMime().parse(m); const h: any = {};
          (p.headers || []).forEach((k: any) => { h[k.key] = k.value; });
          const texto = limpaConversa(p.text || "", p.html || ""), deTxt = x.v.from?.[0] ? `${x.v.from[0].name ? x.v.from[0].name + " " : ""}<${x.v.from[0].address}>` : "";
          let arq = (p.attachments || []).filter((a: any) => a.filename && !a.related && !/^image\d+\./i.test(a.filename));
          if (!x.cli) {
            h.from = deTxt; h.subject = x.v.subject || "";
            if (!pareceCliente(h, texto)) { naoSao.add(x.id); continue; }
            const rt = ends(x.v.replyTo)[0], e = rt && !NOSSOS.test(rt) ? rt : emailDe(deTxt);
            const f = await dbRpc("site_lead_email_novo", { p_token: senha, p_lead: { id: x.id, email: e, nome: nomeDe(deTxt), assunto: x.v.subject || "", texto: texto.slice(0, 1500), telefone: foneDe(texto), quando: x.quando } });
            if (!f) { naoSao.add(x.id); continue; }
            fichas++; clientes.add(e); x.cli = e;
            // ficha nova: só agora sabe que é cliente, então baixa inteiro pra guardar a planta que veio junto
            if (cabe && x.size > 300_000) { const t = await c.mensagem(x.uid); if (t) { p = await new PostalMime().parse(t); arq = (p.attachments || []).filter((a: any) => a.filename && !a.related && !/^image\d+\./i.test(a.filename)); } }
          }
          const k = await dbRpc("site_lead_email_entra", { p_token: senha, p_emails: [{ id: x.id, cliente: x.cli, quando: x.quando, direcao: x.nosso ? "saiu" : "entrou", quem: nomeDe(deTxt) || emailDe(deTxt),
            assunto: x.v.subject || "", de: deTxt, para: [...ends(x.v.to), ...ends(x.v.cc)].join(", "), texto, anexos: arq.map((a: any) => a.filename) }] });
          if (!k) continue;
          novos++;
          if (cabe && !x.nosso && arq.length) {
            const ev = (await dbGet(`site_lead_eventos?ref_externa=eq.${encodeURIComponent(ref(x.id))}&select=id,lead_id`))[0];
            if (ev) await guardaAnexos(ev.lead_id, ev.id, arq);
          }
        }
      }
    }
  }, q);
  return { ok: true, novos, fichas, falta };
}

/** traz de novo os arquivos de um e-mail que já está no histórico e ficou sem eles */
async function anexosDe(id: string): Promise<Response> {
  const e = (await dbGet(`site_lead_eventos?id=eq.${id}&tipo=eq.email&direcao=eq.entrou&select=id,lead_id,ref_externa`))[0], mid = String(e?.ref_externa || "").slice(6);
  if (!/^gmail:</.test(e?.ref_externa || "")) return json(404, { error: "E-mail não encontrado." });
  if ((await dbGet(`site_lead_docs?evento_id=eq.${id}&select=id&limit=1`)).length) return json(200, { ok: true, guardados: 0, ja: true });
  return await caixa(async (c) => {
    const pastas = (await c.pastas()).map((p) => p.path).filter((p) => !/trash|lixeira|junk|spam|draft|rascunho|sent|enviad/i.test(p));
    for (const p of pastas) {
      await c.abre(p); const u = (await c.acha(mid))[0]; if (!u) continue;
      if (((await c.cabecalhos([u]))[0]?.size || 0) > MAX_BAIXA) return json(400, { error: "Arquivo grande demais." });
      const m = await c.mensagem(u); if (!m) continue;
      const arq = ((await new PostalMime().parse(m)).attachments || []).filter((a: any) => a.filename && !a.related && !/^image\d+\./i.test(a.filename));
      await guardaAnexos(e.lead_id, e.id, arq);
      return json(200, { ok: true, guardados: arq.length });
    }
    return json(404, { error: "Este e-mail não está mais na caixa." });
  });
}

export async function atende(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "POST" });
  try {
    const b = await req.json().catch(() => ({})), jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const eu = jwt && jwt !== ANON ? await comLogin("/auth/v1/user", jwt) : null;
    if (!eu?.id) return json(401, { error: "Entre no portal primeiro." });
    if (b.acao === "estado") return json(200, { conectado: conectado(), conta: CONTA(), nome: await nomeDeQuem(jwt, eu) });
    if (!conectado()) return json(409, { error: "O e-mail do Sales ainda não está conectado." });
    if (b.acao === "teste") return (await comLogin("/rest/v1/rpc/is_admin", jwt, {})) === true ? json(200, await teste()) : json(403, { error: "Só administrador." });
    if (b.acao === "enviar") return await enviar(b, jwt, eu);
    if (b.acao === "anexos") {
      if ((await comLogin("/rest/v1/rpc/is_admin", jwt, {})) !== true) return json(403, { error: "Só administrador." });
      return UUID.test(b.evento_id || "") ? await anexosDe(b.evento_id) : json(400, { error: "Pedido inválido." });
    }
    if (b.acao !== "buscar") return json(400, { error: "Ação desconhecida." });
    if (!(await comLogin("/rest/v1/site_leads?select=id&limit=1", jwt))?.length) return json(403, { error: "Sem acesso à Central." });
    if (!b.desde && !rodando && Date.now() - ultima < 40_000) return json(200, { ok: true, novos: 0, fichas: 0 });
    if (b.desde) {
      const d = new Date(b.desde + "T00:00:00Z");
      if ((await comLogin("/rest/v1/rpc/is_admin", jwt, {})) !== true) return json(403, { error: "Só administrador." });
      if (isNaN(+d) || Date.now() - +d > 400 * 86400000) return json(400, { error: "Data inválida." });
      const q = b.conta === "matheus" ? MATHEUS() : SALES();
      if (!q.senha) return json(409, { error: "Falta salvar a senha desta caixa (EMAIL_MATHEUS_SENHA)." });
      if (rodando) await rodando.catch(() => {});
      try { return json(200, await buscar(0, d, q)); }
      catch (e: any) { console.error("[email-sales] histórico", q.conta, e?.message); return json(502, { error: senhaErrada(e) ? "A KingHost recusou a senha de " + q.conta + "." : "Não consegui ler a caixa de " + q.conta + " agora." }); }
    }
    rodando ||= buscar(Math.min(30, Math.max(1, Number(b.dias) || 3))).then((r) => { ultima = r.falta ? 0 : Date.now(); return r; }).finally(() => { rodando = null; });
    try { return json(200, await rodando); }
    catch (e: any) { console.error("[email-sales] buscar", e?.message); return json(502, { error: senhaErrada(e) ? "A KingHost recusou a senha do Sales. Confira a senha salva." : "Não consegui ler a caixa do Sales agora." }); }
  } catch (e) { console.error("[email-sales]", (e as Error).message); return json(500, { error: "Falhou. Tente de novo." }); }
}
if (import.meta.main) Deno.serve(atende);
