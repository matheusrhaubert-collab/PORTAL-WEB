// Web Push sem biblioteca: VAPID (RFC 8292, ES256) + aes128gcm (RFC 8188/8291), só WebCrypto.
const enc = new TextEncoder();
export const b64u = (b: Uint8Array): string => { let s = ""; b.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
export const unb64u = (s: string): Uint8Array => { const t = atob(s.replace(/-/g, "+").replace(/_/g, "/")); const o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return o; };
const junta = (...ps: Uint8Array[]): Uint8Array => { const o = new Uint8Array(ps.reduce((a, p) => a + p.length, 0)); let i = 0; for (const p of ps) { o.set(p, i); i += p.length; } return o; };

export async function novaChaveVapid(): Promise<{ publica: string; privada: JsonWebKey }> {
  const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  return { publica: b64u(new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey))), privada: await crypto.subtle.exportKey("jwk", par.privateKey) };
}

async function hkdf(sal: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal as BufferSource, info: info as BufferSource }, k, n * 8));
}

export async function cifra(texto: string, p256dh: string, auth: string): Promise<Uint8Array> {
  const pubCel = unb64u(p256dh);
  const chaveCel = await crypto.subtle.importKey("raw", pubCel as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const meu = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const meuPub = new Uint8Array(await crypto.subtle.exportKey("raw", meu.publicKey));
  const segredo = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: chaveCel }, meu.privateKey, 256));
  const ikm = await hkdf(unb64u(auth), segredo, junta(enc.encode("WebPush: info\0"), pubCel, meuPub), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(sal, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const k = await crypto.subtle.importKey("raw", cek as BufferSource, "AES-GCM", false, ["encrypt"]);
  const corpo = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as BufferSource }, k, junta(enc.encode(texto), new Uint8Array([2])) as BufferSource));
  return junta(sal, new Uint8Array([0, 0, 16, 0, meuPub.length]), meuPub, corpo);
}

export async function vapidHeader(endpoint: string, publica: string, privada: JsonWebKey, contato: string): Promise<string> {
  const j = (o: unknown) => b64u(enc.encode(JSON.stringify(o)));
  const base = j({ typ: "JWT", alg: "ES256" }) + "." + j({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contato });
  const k = await crypto.subtle.importKey("jwk", { kty: privada.kty, crv: privada.crv, x: privada.x, y: privada.y, d: privada.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const ass = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, enc.encode(base)));
  return `vapid t=${base}.${b64u(ass)}, k=${publica}`;
}

// devolve o status do serviço de push (201 = entregue; 404/410 = celular desligou)
export async function manda(sub: { endpoint: string; p256dh: string; auth: string }, dados: unknown, vapid: { publica: string; privada: JsonWebKey }): Promise<number> {
  const corpo = await cifra(JSON.stringify(dados), sub.p256dh, sub.auth);
  const r = await fetch(sub.endpoint, {
    method: "POST",
    headers: { Authorization: await vapidHeader(sub.endpoint, vapid.publica, vapid.privada, "mailto:sales@legnocabinets.com"), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" },
    body: corpo as BodyInit,
  });
  await r.text().catch(() => "");
  return r.status;
}
