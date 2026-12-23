// Leitura do "Order Acknowledgment" da Dixie Plywood (sem IA) e classificação das linhas.
// O PDF imprime cada número 2 vezes (negrito): "1010 EACHEACH81.00/81.00/810810.0098622"
// = qtd 10 · $81.00 · $810.00 · item 98622. Só vale se tudo fechar com o total.

export type Linha = { item: string; desc: string; qty: number; kind: "chapa" | "fita" | "outro"; code: string; lw?: number; lh?: number; w?: number; t?: number; feet?: number };

const fracao = (s: string): number => s.trim().split(/\s+/).reduce((t, p) => { const [a, b] = p.split("/").map(Number); return t + (b ? a / b : a); }, 0);
const dinheiro = (v: number) => v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export function classifica(item: string, descricao: string, qty: number): Linha {
  const desc = String(descricao || "").replace(/\s+/g, " ").trim().toUpperCase();
  const dec = desc.match(/\b([HUWF]\d{3,4})\b/);
  const base = dec ? dec[1] : "ITEM " + item;
  let m = desc.match(/^((?:\d+ )?\d+(?:\/\d+)?) ?(?:")? (\d{2,3}) ?X ?(\d{2,3})\b/);
  if (m) {
    const a = Number(m[2]) * 25.4, b = Number(m[3]) * 25.4;
    // outra espessura não é a mesma cor de 3/4: código próprio
    return { item, desc, qty, kind: "chapa", code: m[1] === "3/4" ? base : `${base} ${m[1]}`, lw: Math.round(Math.max(a, b)), lh: Math.round(Math.min(a, b)) };
  }
  m = desc.match(/^((?:\d+ )?\d+\/\d+) ?(?:X )?([\d.]+) ?MM ?(?:X )?(\d{2,4})\b/);
  if (m) {
    const w = fracao(m[1]) * 25.4;
    return { item, desc, qty, kind: "fita", code: base, w: w < 30 ? 24 : w < 45 ? 43 : Math.round(w), t: Number(m[2]), feet: Number(m[3]) };
  }
  return { item, desc, qty, kind: "outro", code: base };
}

export function lePedido(texto: string): { no: string; total: number; linhas: Linha[] } {
  const l = String(texto || "").split(/\r?\n/).map((x) => x.trim());
  if (!/ORDER ACKNOWLEDGMENT/i.test(texto)) throw new Error("Não é confirmação de pedido.");
  const no = l.map((x) => x.match(/^0{2,}(\d{5,8})$/)).find((x) => x);
  const sub = texto.match(/\$([\d,]+\.\d{2})\$\1/);
  if (!no || !sub) throw new Error("PDF sem número ou total.");
  const linhas: Linha[] = []; let soma = 0;
  for (let i = 0; i < l.length; i++) {
    const m = l[i].match(/^(\d+) ([A-Z]+)\2([\d,]+\.\d{2})\/\3\/(.+)$/);
    if (!m) { if (/EACHEACH/.test(l[i])) throw new Error("Linha que não entendi: " + l[i]); continue; }
    const met = m[1].length / 2, qty = Number(m[1].slice(0, met));
    if (m[1].slice(0, met) !== m[1].slice(met)) throw new Error("Quantidade estranha: " + l[i]);
    const v = dinheiro(qty * Number(m[3].replace(/,/g, ""))), ini = v.slice(0, -3) + v;
    if (!m[4].startsWith(ini)) throw new Error("Valor não confere: " + l[i]);
    soma += Number(v.replace(/,/g, ""));
    const desc = l[i + 1] || "";
    if (qty > 0 && !/FREIGHT|FUEL|SURCHARGE|DELIVERY CHARGE/i.test(desc)) linhas.push(classifica(m[4].slice(ini.length), desc, qty));
  }
  const total = Number(sub[1].replace(/,/g, ""));
  if (!linhas.length) throw new Error("Nenhum item no PDF.");
  if (Math.abs(soma - total) > 1.5) throw new Error(`Os itens somam ${soma.toFixed(2)} e o total é ${total.toFixed(2)}.`);
  return { no: no[1], total, linhas };
}

export function lePagamento(texto: string): number | null {
  const t = String(texto || "").replace(/\s+/g, " ");
  if (!/Payment on Account/i.test(t) || !/LEGNO/i.test(t)) return null;
  const m = t.match(/Reference Number: ?\S+ \$ ?([\d,]+\.\d{2})/i);
  return m ? Number(m[1].replace(/,/g, "")) : null;
}
