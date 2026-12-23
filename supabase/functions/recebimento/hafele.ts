// Leitura do "Order Confirmation" da Häfele America (sem IA). Só vale se qtd × preço
// fechar em cada linha e a soma bater com o MERCHANDISE TOTAL.
// O mesmo artigo saindo de vários depósitos vira UMA linha; o que só chega mais de
// 30 dias depois do pedido fica em linha separada, com o mês previsto no nome.

export type LinhaH = { item: string; desc: string; qty: number; kind: "outro"; code: string; unit: string; prev?: string };
const num = (s: string) => Number(s.replace(/,/g, ""));
const DATA = "([A-Z][a-z]{2} \\d{1,2}, \\d{4})";

export function leHafele(texto: string): { no: string; ref: string; total: number; linhas: LinhaH[] } {
  const l = String(texto || "").split(/\r?\n/).map((x) => x.replace(/\s+/g, " ").trim());
  if (!/Order Confirmation/.test(texto) || !/Hafele America/i.test(texto)) throw new Error("Não é confirmação da Häfele.");
  const cab = l.map((x) => x.match(new RegExp("^US\\d+ (\\d{8,10}) " + DATA + "$"))).find((x) => x);
  const tot = l.map((x) => x.match(/^MERCHANDISE TOTAL ([\d,]+\.\d{2})$/)).find((x) => x);
  if (!cab || !tot) throw new Error("PDF da Häfele sem número ou total.");
  const pedido = Date.parse(cab[2] + " 12:00 UTC");
  const ref = (l.map((x) => x.match(/^Your order number: ?(.+)$/)).find((x) => x) || [])[1] || "";
  const itens: { item: string; desc: string[]; qty: number; unit: string; datas: number[] }[] = [];
  let soma = 0, noDesc = false, aberto: { qty: number; unit: string; item: string; resto: string } | null = null;
  const fecha = (a: { qty: number; unit: string; item: string }, preco: number, valor: number) => {
    if (Math.abs(a.qty * preco - valor) > Math.max(0.02, a.qty * 0.00006 + 0.01)) throw new Error(`Valor não confere no artigo ${a.item}.`);
    soma += valor; itens.push({ item: a.item, desc: [], qty: a.qty, unit: a.unit, datas: [] }); noDesc = true;
  };
  for (const x of l) {
    const m = x.match(/^\d+ ([\d,]+) ([A-Za-z]+) (\d{3}\.\d{2}\.\d{3})\b(.*)$/);
    if (m) {
      if (aberto) throw new Error("Linha da Häfele que não entendi: " + aberto.item);
      const a = { qty: num(m[1]), unit: m[2], item: m[3], resto: m[4] };
      const v = m[4].replace(/free of charge/i, "0.00").match(/([\d,]+\.\d{2,4}) ([\d,]+\.\d{2})$/);
      if (v) fecha(a, num(v[1]), num(v[2])); else aberto = a;
      continue;
    }
    if (aberto) {      // preço caiu na linha de baixo
      if (/^\(?[\d,.]+\)$/.test(x)) continue;      // "(Pack Qty = 19,200)" quebrado em 2 linhas
      const v = x.replace(/free of charge/i, "0.00").match(/([\d,]+\.\d{2,4}) ([\d,]+\.\d{2})$/); if (!v) throw new Error("Linha da Häfele que não entendi: " + aberto.item);
      const a = aberto; aberto = null; fecha(a, num(v[1]), num(v[2])); continue;
    }
    const at = itens[itens.length - 1]; if (!at) continue;
    if (/^(Carrier:|Ship from|HTS:|Est\.|Carry forward|MERCHANDISE|Hafele America|\d{13}$)/.test(x)) noDesc = false;
    const d = x.match(new RegExp("^Est\\. Delivery Date: " + DATA)) || x.match(new RegExp("^(?:Est\\. Delivery Date: )?[\\d,]+ [A-Za-z]+ on " + DATA));
    if (d) at.datas.push(Date.parse(d[1] + " 12:00 UTC"));
    if (noDesc && x && !/^[\d,.]+\)$/.test(x)) at.desc.push(x);
  }
  const total = num(tot[1]);
  if (aberto || !itens.length) throw new Error("Nenhum item no PDF da Häfele.");
  if (Math.abs(soma - total) > 0.05) throw new Error(`Häfele: os itens somam ${soma.toFixed(2)} e o total é ${total.toFixed(2)}.`);
  const g = new Map<string, LinhaH>();
  for (const i of itens) {
    if (!(i.qty > 0)) continue;
    const cedo = i.datas.length ? Math.min(...i.datas) : pedido, tarde = cedo - pedido > 30 * 864e5;
    const prev = tarde ? new Date(cedo).toISOString().slice(0, 7).split("-").reverse().join("/") : "";
    const k = i.item + "|" + prev, y = g.get(k);
    if (y) { y.qty += i.qty; continue; }
    const u = i.unit.toLowerCase();
    g.set(k, { item: i.item, desc: i.desc.join(" ").replace(/- (?=[a-z])/g, "-"), qty: i.qty, kind: "outro", code: i.item, unit: /^pair/.test(u) ? "par" : /^(piece|each|pc)/.test(u) ? "un" : u, ...(prev ? { prev } : {}) });
  }
  return { no: cab[1], ref, total, linhas: Array.from(g.values()) };
}
