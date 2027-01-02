// @ts-nocheck
// Filtro de quem é cliente e limpeza do texto: GÊMEO de database/gmail_conversas_central.gs (mudou um, mude o outro).

const NOSSOS = /@legno(home)?(cabinets)?\.com|matheusrhaubert@gmail\.com|legnohomecabinets|ronaldocamargo@msn\.com/i;
const FORA = /(cabinetnow|dixieply|hafele|haefele|leitz|regions|amazon|uscustomized|stiles|stilesmachinery|egger|2easyinsurance|bizemerge|fuelloc|intuit|quickbooks|paypal|kinghost|google|microsoft|nkba|houzz|angi|thumbtack|linkedin|facebookmail|instagram)\./i;

function emailDe(v) { var m = /[\w.+'-]+@[\w.-]+\.\w+/.exec(String(v || '')); return m ? m[0].toLowerCase() : ''; }
function nomeDe(v) { var t = String(v || '').replace(/<[^>]*>/g, '').replace(/"/g, '').trim(); return /@/.test(t) ? '' : t; }
function foneDe(t) {   // o último telefone dos EUA no texto (assinatura), menos o nosso
  var l = (String(t).match(/(?:\+?1[ .-]?)?\(?\b[2-9]\d{2}\)?[ .-]?\d{3}[ .-]\d{4}\b/g) || []).filter(function (x) { return !/352\D*988\D*8801/.test(x); });
  return l.length ? l[l.length - 1].trim() : '';
}

// Parece cliente? Fala de móvel (sem contar o nosso próprio nome) E pede alguma coisa.
function pareceCliente(h, texto) {
  var de = String(h.from || ''), e = emailDe(de), dominio = e.split('@')[1] || '';
  if (!e || NOSSOS.test(de)) return false;
  if (h['list-unsubscribe'] || h['list-id'] || /bulk|list|junk/i.test(h.precedence || '') || (h['auto-submitted'] && !/^no$/i.test(h['auto-submitted']))) return false;
  if (/^(no-?reply|do-?not-?reply|donotreply|newsletter|news|marketing|notifications?|alerts?|billing|mailer-daemon|postmaster|auto-confirm|order-update|shipment-tracking)/i.test(e) || /no-?reply/i.test(e)) return false;
  if (FORA.test(dominio + '.') || /logistic|freight|cargo|shipp|insurance|funding|lending|capital/i.test(dominio)) return false;
  var a = String(h.subject || ''), t = (a + '\n' + texto).replace(/https?:\/\/\S+/g, ' ').replace(/\S+@\S+/g, ' ').replace(/legno( home)? ?cabinets?( corp)?( - european style cabinets)?/gi, ' ');
  if (/visa sponsor|\bh-?2b\b|\bresum[eé]\b|curr[ií]culo|curriculum|job application|seasonaljobs|(apply|applying|interested in).{0,40}\b(position|job|vacancy)\b|vaga de/i.test(t)) return false;   // emprego
  if (/working capital|merchant cash|business loan|line of credit|empr[eé]stimo/i.test(t) || /\bfunding\b/i.test(a)) return false;                       // dinheiro
  if (/\bseo\b|backlink|guest post|google ranking|web ?design (service|agency)|lead generation|outsourc|freight forward|customs broker|\b3pl\b/i.test(t)) return false;   // vendedor de serviço
  if (/we (are|'re)( an?| the)? (leading|professional|top|china|chinese)[^.]{0,40}(manufacturer|supplier|factory|exporter)/i.test(t)) return false;           // fábrica oferecendo
  if (/order (acknowledg|confirmation)|payment confirmation|statement|receipt|security incident|your .{0,30}bill/i.test(a)) return false;                    // conta e recibo
  var movel = /cabinet|kitchen|vanit(y|ies)|closet|millwork|casework|wardrobe|built-?ins?\b|cozinha|arm[aá]rio|gabinete|m[oó]ve(l|is)|cocina|mueble/i;
  var pede = /quot|pric|estimat|proposal|\bbids?\b|wholesale|dealer|distribut|supplier|supply|partner|catalog|sample|looking for|interested|\bneed|would like|budget|render|design|or[çc]amento|pre[çc]o|proposta|parceria|cat[aá]logo|preciso|gostaria|cotiza|precio/i;
  return movel.test(t) && pede.test(t);
}

function limpaConversa(puro, html) {
  var t = puro || html.replace(/<(style|head|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<br[^>]*>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  t = t.replace(/\r/g, '').replace(/\u00a0/g, ' ');
  var corte = t.search(/\n\s*(On [\s\S]{5,220}? wrote:|Em [\s\S]{5,220}? escreveu:|-{2,} ?(Original|Forwarded|Mensagem)|From: .+\n\s*(Sent|Date|To): |_{10,}|> )/i);
  if (corte > 0) t = t.slice(0, corte);
  return t.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 8000);
}

export { NOSSOS, emailDe, nomeDe, foneDe, pareceCliente, limpaConversa };
