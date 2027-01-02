// Leitor IMAP pequeno, direto na conexão do Deno (02/01/2027).
// Por que não uma biblioteca: a imapflow fecha a conexão antes do login dentro do Supabase,
// embora a KingHost responda. Aqui só tem o que a função email-sales usa.
// A caixa é aberta com EXAMINE e lida com BODY.PEEK: nada é apagado nem marcado como lido.

type Item = { t: string; lit: Uint8Array[] }; // linha da resposta; cada literal vira \0 no texto
const L1 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const B = new TextEncoder(), MES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const aspas = (s: string) => '"' + s.replace(/[\r\n]/g, "").replace(/(["\\])/g, "\\$1") + '"';

export class Imap {
  private buf = new Uint8Array(0); private n = 0;
  private constructor(private c: any, private espera: number) {}

  static async entra(host: string, port: number, conta: string, senha: string, espera = 25_000): Promise<Imap> {
    let t: any, tarde = false;
    const p = (Deno as any).connectTls({ hostname: host, port });
    p.then((c: any) => { if (tarde) c.close(); }, () => {});
    const c = await Promise.race([p, new Promise((_, n) => { t = setTimeout(() => { tarde = true; n(new Error("sem conexão")); }, 12_000); })]).finally(() => clearTimeout(t));
    const i = new Imap(c, espera);
    try {
      const oi = await i.item();
      if (!/^\* (OK|PREAUTH)/i.test(oi.t)) throw new Error("recusou: " + oi.t.slice(0, 120));
      await i.manda("AUTHENTICATE PLAIN", [B.encode(btoa(L1(B.encode(`\0${conta}\0${senha}`))))]).catch((e) => { throw /^(NO|BAD)/.test(e.message) ? Object.assign(e, { authenticationFailed: true }) : e; });
      return i;
    } catch (e) { i.close(); throw e; }
  }
  close() { try { this.c.close(); } catch { /* já fechada */ } }
  async logout() { try { await this.manda("LOGOUT"); } finally { this.close(); } }

  private async comPrazo<T>(p: Promise<T>): Promise<T> {
    let t: any;
    try { return await Promise.race([p, new Promise<never>((_, n) => { t = setTimeout(() => { this.close(); n(new Error("sem resposta")); }, this.espera); })]); } finally { clearTimeout(t); }
  }
  private async escreve(b: Uint8Array) { for (let i = 0; i < b.length;) i += await this.comPrazo<number>(this.c.write(b.subarray(i, i + 65536))); }
  private async le(b: Uint8Array): Promise<number> {
    const n = await this.comPrazo<number | null>(this.c.read(b));
    if (!n) throw new Error("conexão fechada"); return n;
  }
  private async linha(): Promise<string> {
    for (let de = 0;;) {
      const i = this.buf.indexOf(10, de);
      if (i >= 0) { const s = L1(this.buf.subarray(0, i)).replace(/\r$/, ""); this.buf = this.buf.subarray(i + 1); return s; }
      de = this.buf.length;
      const p = new Uint8Array(32768), n = await this.le(p), j = new Uint8Array(de + n);
      j.set(this.buf); j.set(p.subarray(0, n), de); this.buf = j;
    }
  }
  private async item(): Promise<Item> {
    const lit: Uint8Array[] = []; let t = "";
    for (;;) {
      const s = await this.linha(), m = s.match(/\{(\d+)\}$/);
      if (!m) return { t: t + s, lit };
      const b = new Uint8Array(Number(m[1])), tem = Math.min(b.length, this.buf.length);
      b.set(this.buf.subarray(0, tem)); this.buf = this.buf.subarray(tem);
      for (let i = tem; i < b.length;) i += await this.le(b.subarray(i));
      lit.push(b); t += s.slice(0, m.index) + "\0";
    }
  }
  /** manda um comando; cada pedaço de `segue` vai quando o servidor pede (+) */
  private async manda(cmd: string, segue: Uint8Array[] = []): Promise<Item[]> {
    const tag = "A" + ++this.n, r: Item[] = [], fila = [...segue];
    await this.escreve(B.encode(`${tag} ${cmd}\r\n`));
    for (;;) {
      const x = await this.item();
      if (x.t.startsWith("+")) { await this.escreve(fila.shift() || new Uint8Array(0)); await this.escreve(B.encode("\r\n")); continue; }
      if (x.t.startsWith(tag + " ")) { const s = x.t.slice(tag.length + 1); if (/^OK/i.test(s)) return r; throw new Error(s.slice(0, 200)); }
      r.push(x);
    }
  }

  async pastas(): Promise<{ path: string; enviados: boolean }[]> {
    return (await this.manda('LIST "" "*"')).flatMap((x) => {
      const m = x.t.match(/^\* LIST \(([^)]*)\) (?:"(?:\\.|[^"])*"|NIL) (.+)$/i); if (!m) return [];
      const path = m[2] === "\0" ? L1(x.lit[0]) : m[2].startsWith('"') ? m[2].slice(1, -1).replace(/\\(.)/g, "$1") : m[2];
      return /\\Noselect/i.test(m[1]) ? [] : [{ path, enviados: /\\Sent\b/i.test(m[1]) }];
    });
  }
  async abre(pasta: string) { await this.manda("EXAMINE " + aspas(pasta)); }
  async desde(d: Date): Promise<number[]> {
    const r = await this.manda(`UID SEARCH SINCE ${d.getUTCDate()}-${MES[d.getUTCMonth()]}-${d.getUTCFullYear()}`);
    return r.flatMap((x) => (x.t.match(/^\* SEARCH(.*)$/i)?.[1].match(/\d+/g) || []).map(Number));
  }
  async acha(messageId: string): Promise<number[]> {
    const r = await this.manda(`UID SEARCH HEADER Message-ID ${aspas(messageId)}`);
    return r.flatMap((x) => (x.t.match(/^\* SEARCH(.*)$/i)?.[1].match(/\d+/g) || []).map(Number));
  }
  async cabecalhos(uids: number[]): Promise<{ uid: number; size: number; quando: string; cru: Uint8Array }[]> {
    const s = [];
    for (let i = 0; i < uids.length; i += 200) {
      for (const x of await this.manda(`UID FETCH ${uids.slice(i, i + 200).join(",")} (UID INTERNALDATE RFC822.SIZE BODY.PEEK[HEADER.FIELDS (FROM TO CC REPLY-TO SUBJECT DATE MESSAGE-ID)])`)) {
        const uid = Number(x.t.match(/\bUID (\d+)/i)?.[1]); if (!uid || !x.lit.length) continue;
        s.push({ uid, size: Number(x.t.match(/RFC822\.SIZE (\d+)/i)?.[1]) || 0, quando: x.t.match(/INTERNALDATE "([^"]+)"/i)?.[1].trim().replace(/^(\d+)-(\w+)-/, "$1 $2 ") || "", cru: x.lit[0] });
      }
    }
    return s;
  }
  async mensagem(uid: number, max = 0): Promise<Uint8Array | null> {
    return (await this.manda(`UID FETCH ${uid} (BODY.PEEK[]${max ? `<0.${max}>` : ""})`)).find((x) => /FETCH/i.test(x.t) && x.lit.length)?.lit[0] || null;
  }
  async guarda(pasta: string, cru: Uint8Array) { await this.manda(`APPEND ${aspas(pasta)} (\\Seen) {${cru.length}}`, [cru]); }
}
