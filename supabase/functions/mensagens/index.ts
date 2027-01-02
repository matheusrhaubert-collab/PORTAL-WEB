// Edge Function: mensagens — WhatsApp (e SMS que chega) na Central de Negócios (01/01/2027, migration 461).
//
// 1) AVISO DA TELNYX (POST com telnyx-signature-ed25519): mensagem que chegou, que saiu pelo
//    celular (message.echo), entregue/lida/falhou, corrigida ou apagada.
// 2) TELA (POST com o login): { acao:"estado" }
//                             { acao:"modelos" }   modelos de mensagem aprovados pelo WhatsApp
//                             { acao:"enviar", lead_id, chave, texto?, doc_id?, modelo? }
//    Numero no celular E na Central (02/01/2027, coexistencia): o que sai pelo aplicativo chega como
//    message.echo; o "estado" pergunta a Telnyx se o numero ja esta ativo (antes disso ela nao envia).
//    Regra do WhatsApp: depois de 24 h, ou pra começar a conversa, sai por MODELO aprovado.
//    O nome de quem mandou vem do login (site_vendedores), não da tela.
//    Quem pode mandar é decidido pelo RLS: admin todos, vendedor só os clientes dele.
//
// Secrets: TELNYX_API_KEY, TELNYX_PUBLIC_KEY, CENTRAL_FONE (número da Legno, ex. +1352…).
// Sem eles a função responde "não conectado" e não manda nada.
// Publicar: publicar-funcao-mensagens.bat

import { ANON, SERVICE, SUPABASE_URL, corsHeaders, dbInsert, dbRpc, json } from "../_shared/qbo.ts";

const env = (k: string) => (Deno.env.get(k) || "").trim();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function assinaturaOk(corpo: string, ass: string, ts: string, chave: string, agora = Date.now()): Promise<boolean> {
  if (!chave || !ass || !/^\d+$/.test(ts) || Math.abs(agora / 1000 - Number(ts)) > 300) return false;
  try {
    const k = await crypto.subtle.importKey("raw", b64(chave), { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, k, b64(ass), new TextEncoder().encode(`${ts}|${corpo}`));
  } catch { return false; }
}

const numero = (v: any): string => {
  const x = Array.isArray(v) ? v[0] : v;
  return String((x && typeof x === "object" ? x.phone_number : x) || "");
};
/** telefone com + e código do país; 10 dígitos sem + = EUA */
export function e164(v: string): string {
  const t = String(v || "").trim(), d = t.replace(/\D/g, "");
  if (!d) return "";
  return "+" + (t[0] !== "+" && d.length === 10 ? "1" + d : d);
}

const MIDIA = ["image", "video", "audio", "document", "sticker"];
const NOME_MIDIA: Record<string, string> = { image: "Foto", video: "Vídeo", audio: "Áudio", document: "Arquivo", sticker: "Figurinha", location: "Localização", contacts: "Contato", reaction: "Reação" };

/** aviso da Telnyx → o que fazer no banco */
export function le(ev: any): any {
  const d = ev?.data || {}, p = d.payload || {}, b = p.body && typeof p.body === "object" ? p.body : {}, tipo = String(d.event_type || "");
  const wa = String(p.type || "").toUpperCase() === "WHATSAPP" || !!b.foreign_id || p.origin === "whatsapp_business_app";
  const eco = tipo === "message.echo";
  if (tipo === "message.received" || eco) {
    if (b.type === "edit") return { faz: "muda", id: b.edit?.original_message_id, texto: b.edit?.message?.text?.body ?? b.edit?.message?.[b.edit?.message?.type]?.caption ?? "" };
    if (b.type === "revoke") return { faz: "apaga", id: b.revoke?.original_message_id };
    const bloco = b[b.type] || {}, arquivos: any[] = [];
    if (MIDIA.includes(b.type)) arquivos.push({ url: bloco.url || bloco.link, id: bloco.id, mime: bloco.mime_type, nome: bloco.filename });
    (Array.isArray(p.media) ? p.media : []).forEach((m: any) => arquivos.push({ url: m.url, mime: m.content_type }));
    let texto = b.text?.body || bloco.caption || (typeof p.text === "string" ? p.text : "") ||
      b.button?.text || b.interactive?.button_reply?.title || b.interactive?.list_reply?.title || "";
    if (!texto && b.type === "location") texto = `Localização: https://maps.google.com/?q=${bloco.latitude},${bloco.longitude}`;
    if (!texto && b.type === "reaction") texto = `Reagiu: ${bloco.emoji || "(tirou a reação)"}`;
    if (!texto && b.type && b.type !== "text") texto = `[${NOME_MIDIA[b.type] || b.type}]`;
    if (!texto && arquivos.length) texto = "[Arquivo]";
    const outro = eco ? p.to : p.from, ts = Number(b.timestamp);
    const nome = b.profile?.name || b.contacts?.[0]?.profile?.name || p.contacts?.[0]?.profile?.name || p.from?.name || p.from?.profile_name || "";
    return {
      faz: "entra", arquivos,
      msg: {
        id: p.id || b.id, wamid: b.foreign_id || "", canal: wa ? "whatsapp" : "sms", direcao: eco ? "saiu" : "entrou",
        fone: e164(numero(outro)), wa_id: eco ? "" : b.from_user_id || "", nome: eco ? "" : nome, texto, tipo_msg: b.type || "",
        quando: ts > 0 ? new Date(ts * 1000).toISOString() : p.received_at || d.occurred_at || "",
      },
    };
  }
  if (p.direction === "outbound" && p.id) {
    const st = String((Array.isArray(p.to) ? p.to[0]?.status : p.status) || tipo.replace(/^message\./, "")).toLowerCase();
    const para = /read/.test(st) ? "lida" : /fail|undeliver|expired|rejected/.test(st) ? "falhou" : /^delivered$/.test(st) ? "entregue" : /^sent$/.test(st) ? "enviada" : "";
    if (para) return { faz: "entrega", id: p.id, para, erro: para === "falhou" ? (p.errors || []).map((e: any) => e.detail || e.title).filter(Boolean).join("; ") || "não entregue" : null };
  }
  return { faz: "nada" };
}

async function guardaArquivo(a: any, r: any) {
  const cab = a.url ? undefined : { Authorization: `Bearer ${env("TELNYX_API_KEY")}` };
  const url = a.url || (a.id ? `https://api.telnyx.com/v2/whatsapp/media/${encodeURIComponent(env("CENTRAL_FONE"))}/${encodeURIComponent(a.id)}` : "");
  if (!/^https:\/\//.test(url)) return;
  const x = await fetch(url, { headers: cab, signal: AbortSignal.timeout(60_000) });
  if (!x.ok) throw new Error(`arquivo: ${x.status}`);
  const dados = await x.arrayBuffer();
  if (dados.byteLength > 50 * 1048576) throw new Error("arquivo passa de 50 MB");
  const mime = String(a.mime || x.headers.get("content-type") || "application/octet-stream").split(";")[0].trim();
  const ext = (String(a.nome || "").match(/\.([a-z0-9]{1,8})$/i)?.[1] || ({ "image/jpeg": "jpg", "audio/ogg": "ogg", "audio/mpeg": "mp3", "video/mp4": "mp4", "application/pdf": "pdf", "image/png": "png", "image/webp": "webp" } as any)[mime] || "bin").toLowerCase();
  const id = crypto.randomUUID(), path = `${r.lead_id}/${id}.${ext}`;
  const up = await fetch(`${SUPABASE_URL}/storage/v1/object/lead-documents/${path}`, { method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": mime }, body: dados });
  if (!up.ok) throw new Error(`guardar arquivo: ${up.status}`);
  await dbInsert("site_lead_docs", { lead_id: r.lead_id, evento_id: r.evento_id, nome: a.nome || `WhatsApp ${new Date().toISOString().slice(0, 10)} ${id.slice(0, 4)}.${ext}`, storage_path: path, mime, size_bytes: dados.byteLength, origem: r.saiu ? "nosso" : "cliente" });
}

async function aviso(corpo: string): Promise<Response> {
  const m = le(JSON.parse(corpo));
  if (m.faz === "entra") {
    const r = await dbRpc("site_lead_mensagem_entra", { p: m.msg });
    if (r?.evento_id && !r.repetida && m.arquivos.length) {
      // responde já pra Telnyx; o arquivo baixa depois
      const t = Promise.all(m.arquivos.map((a: any) => guardaArquivo(a, { ...r, saiu: m.msg.direcao === "saiu" }).catch((e) => console.error("[mensagens] arquivo", (e as Error).message))));
      const E = (globalThis as any).EdgeRuntime; if (E?.waitUntil) E.waitUntil(t); else await t;
    }
  } else if ((m.faz === "muda" || m.faz === "apaga") && m.id) await dbRpc("site_lead_mensagem_muda", { p_id: m.id, p_texto: m.texto || null, p_apagada: m.faz === "apaga" });
  else if (m.faz === "entrega") await dbRpc("site_lead_mensagem_entrega", { p_id: m.id, p_entrega: m.para, p_erro: m.erro });
  return json(200, { ok: true });
}

async function comLogin(caminho: string, jwt: string): Promise<any> {
  const r = await fetch(`${SUPABASE_URL}${caminho}`, { headers: { apikey: ANON, Authorization: `Bearer ${jwt}` } });
  return r.ok ? await r.json() : null;
}
/** perfil "Central LEGNO" (não é segredo). O número não é da Telnyx: sem isto o envio volta "Invalid source number" (10004) */
const PERFIL = env("TELNYX_PERFIL") || "4001a2d7-0842-4a09-89ee-4915b3d2b769";
const conectado = () => !!(env("TELNYX_API_KEY") && env("TELNYX_PUBLIC_KEY") && env("CENTRAL_FONE"));

async function telnyx(caminho: string, init: RequestInit = {}): Promise<{ ok: boolean; o: any; erro: string }> {
  const r = await fetch(`https://api.telnyx.com/v2${caminho}`, { ...init, headers: { Authorization: `Bearer ${env("TELNYX_API_KEY")}`, "Content-Type": "application/json" }, signal: init.signal || AbortSignal.timeout(25_000) });
  const o = await r.json().catch(() => ({}));
  return { ok: r.ok, o, erro: (o?.errors || []).map((e: any) => e.detail || e.title).filter(Boolean).join("; ") || `erro ${r.status}` };
}
/** situação do número que também está no aplicativo. Só trava com resposta clara da Telnyx: dúvida = segue. */
const PARADO: Record<string, string> = {
  history_declined: "O WhatsApp ainda está terminando de conectar. Por enquanto, responda pelo celular.",
  pending_onboarding: "O WhatsApp ainda está terminando de conectar. Por enquanto, responda pelo celular.",
  sync_pending: "O WhatsApp ainda está terminando de conectar. Por enquanto, responda pelo celular.",
  syncing: "O WhatsApp ainda está terminando de conectar. Por enquanto, responda pelo celular.",
  sync_deadline_expired: "A conexão do WhatsApp não terminou a tempo e precisa ser refeita. Por enquanto, responda pelo celular.",
  offboarded: "O número foi desconectado da Central pelo celular. Responda pelo celular até conectar de novo.",
  disconnected: "O número foi desconectado da Central. Responda pelo celular até conectar de novo.",
};
let situacaoGuardada = { ate: 0, aviso: "" };
async function situacao(): Promise<string> {
  if (Date.now() < situacaoGuardada.ate) return situacaoGuardada.aviso;
  let aviso = "";
  try { const r = await telnyx(`/whatsapp/phone_numbers/${encodeURIComponent(env("CENTRAL_FONE"))}`, { signal: AbortSignal.timeout(6_000) }); if (r.ok) aviso = PARADO[String((r.o?.data || r.o)?.coexistence_state || "")] || ""; } catch { /* segue */ }
  situacaoGuardada = { ate: Date.now() + 60_000, aviso };
  return aviso;
}
/** só modelos de texto com {{1}}, {{2}}…: os com foto ou botão variável ficam de fora */
export function modelosDe(lista: any[]): any[] {
  return (lista || []).filter((t) => String(t.status).toUpperCase() === "APPROVED" && t.category !== "AUTHENTICATION").map((t) => {
    const c = t.components || [], tipo = (x: any) => String(x.type).toUpperCase(), corpo = String(c.find((x: any) => tipo(x) === "BODY")?.text || "");
    const fora = c.some((x: any) => tipo(x) !== "BODY" && (/\{\{/.test(JSON.stringify(x)) || (tipo(x) === "HEADER" && String(x.format || "TEXT").toUpperCase() !== "TEXT")));
    const vars = [...new Set((corpo.match(/\{\{\s*\d+\s*\}\}/g) || []).map((v) => Number(v.replace(/\D/g, ""))))].sort((a, b) => a - b);
    return { nome: t.name, idioma: t.language, texto: corpo, n: vars.length, ok: !!corpo && !fora && vars.every((v, i) => v === i + 1) && !/\{\{\s*[a-z_]/i.test(corpo) };
  }).filter((t) => t.ok);
}
const modelos = async () => { const r = await telnyx("/whatsapp/message_templates?filter[status]=APPROVED&page[size]=100"); if (!r.ok) throw new Error(r.erro); return modelosDe(r.o.data); };

async function tela(b: any, jwt: string): Promise<Response> {
  const eu = jwt && jwt !== ANON ? await comLogin("/auth/v1/user", jwt) : null;
  if (!eu?.id) return json(401, { error: "Entre no portal primeiro." });
  if (b.acao === "estado") return json(200, { conectado: conectado(), aviso: conectado() ? await situacao() : "" });
  if (b.acao === "modelos") {
    if (!(await comLogin("/rest/v1/site_leads?select=id&limit=1", jwt))?.length) return json(403, { error: "Sem acesso à Central." });
    return json(200, { modelos: conectado() ? await modelos() : [] });
  }
  if (b.acao !== "enviar") return json(400, { error: "Ação desconhecida." });
  let texto = String(b.texto || "").trim();
  if (!UUID.test(b.lead_id || "") || !UUID.test(b.chave || "") || (!texto && !b.modelo && !b.doc_id)) return json(400, { error: "Escreva a mensagem." });
  if (new TextEncoder().encode(texto).length > (b.doc_id ? 1024 : 4096)) return json(400, { error: "Mensagem longa demais para o WhatsApp. Divida em duas." });
  if (!conectado()) return json(409, { error: "O WhatsApp ainda não está conectado." });
  const parado = await situacao(); if (parado) return json(409, { error: parado });
  const l = (await comLogin(`/rest/v1/site_leads?id=eq.${b.lead_id}&principal_id=is.null&select=id,telefone,wa_id`, jwt))?.[0];
  if (!l) return json(403, { error: "Este cliente não está na sua lista." });
  const para = e164(l.telefone) || l.wa_id;
  if (!para) return json(400, { error: "Este contato não tem telefone." });

  let msg: any;
  if (b.modelo) {
    const m = (await modelos()).find((x) => x.nome === b.modelo.nome && x.idioma === b.modelo.idioma);
    if (!m) return json(400, { error: "Este modelo não está mais aprovado." });
    const v = Array.from({ length: m.n }, (_, i) => String(b.modelo.valores?.[i] || "").replace(/\s+/g, " ").trim().slice(0, 300));
    if (v.some((x) => !x)) return json(400, { error: "Preencha todos os campos do modelo." });
    texto = m.texto.replace(/\{\{\s*(\d+)\s*\}\}/g, (_: string, n: string) => v[Number(n) - 1]);
    msg = { type: "template", template: { name: m.nome, language: { policy: "deterministic", code: m.idioma }, ...(v.length ? { components: [{ type: "body", parameters: v.map((t) => ({ type: "text", text: t })) }] } : {}) } };
  } else {
    // regra do WhatsApp: texto livre só até 24 h depois da última mensagem DELE
    const desde = new Date(Date.now() - 24 * 3600_000).toISOString();
    const janela = await comLogin(`/rest/v1/site_lead_eventos?lead_id=eq.${l.id}&tipo=eq.whatsapp&direcao=eq.entrou&ref_externa=not.is.null&quando=gt.${desde}&select=id&limit=1`, jwt);
    if (!janela?.length) return json(409, { error: "Passou de 24 horas da última mensagem dele. Use um modelo aprovado." });
    msg = { type: "text", text: { body: texto, preview_url: true } };
    if (b.doc_id) {
      const d = UUID.test(b.doc_id) ? (await comLogin(`/rest/v1/site_lead_docs?id=eq.${b.doc_id}&select=nome,mime,storage_path`, jwt))?.[0] : null;
      if (!d) return json(403, { error: "Arquivo não encontrado neste cliente." });
      const a = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/lead-documents/${d.storage_path}`, { method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 3600 }) });
      const link = a.ok ? (await a.json()).signedURL : ""; if (!link) return json(502, { error: "Não consegui abrir o arquivo." });
      const tipo = /^image\/(jpeg|png)$/.test(d.mime || "") ? "image" : d.mime === "video/mp4" ? "video" : "document";
      msg = { type: tipo, [tipo]: { link: `${SUPABASE_URL}/storage/v1${link}`, ...(texto ? { caption: texto } : {}), ...(tipo === "document" ? { filename: d.nome } : {}) } };
      texto = `📎 ${d.nome}${texto ? "\n" + texto : ""}`;
    }
  }
  const eh = await fetch(`${SUPABASE_URL}/rest/v1/rpc/site_vendedor_meu`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" }, body: "{}" });
  const quem = (eh.ok ? await eh.json() : null) || eu.email;
  if (await dbRpc("site_lead_mensagem_reserva", { p_lead: l.id, p_chave: b.chave, p_texto: texto, p_quem: quem, p_autor: eu.id }) !== true)
    return json(200, { ok: true, repetida: true });
  let r;
  try { r = await telnyx("/messages/whatsapp", { method: "POST", body: JSON.stringify({ from: env("CENTRAL_FONE"), to: para, messaging_profile_id: PERFIL, whatsapp_message: msg }) }); }
  catch (_e) { // pode ter saído: não manda de novo sozinho
    const erro = "Sem resposta do WhatsApp. A mensagem pode ter saído: pergunte ao cliente antes de mandar de novo.";
    await dbRpc("site_lead_mensagem_confirma", { p_chave: b.chave, p_id: null, p_erro: erro }); return json(502, { error: erro });
  }
  const id = r.o?.data?.id, erro = r.ok && id ? null : r.erro;
  await dbRpc("site_lead_mensagem_confirma", { p_chave: b.chave, p_id: id || null, p_erro: erro });
  return erro ? json(502, { error: "Não enviou: " + erro }) : json(200, { ok: true });
}

export async function atende(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "POST" });
  try {
    const corpo = await req.text(), ass = req.headers.get("telnyx-signature-ed25519");
    if (ass) {
      if (!await assinaturaOk(corpo, ass, req.headers.get("telnyx-timestamp") || "", env("TELNYX_PUBLIC_KEY"))) return json(401, { error: "assinatura inválida" });
      return await aviso(corpo);
    }
    let b: any = {}; try { b = JSON.parse(corpo || "{}"); } catch { /* vazio */ }
    return await tela(b, (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
  } catch (e) { console.error("[mensagens]", (e as Error).message); return json(500, { error: "Falhou. Tente de novo." }); }
}
if (import.meta.main) Deno.serve(atende);
