const fs=require('fs'),vm=require('vm');
const U=require('path').join(__dirname,'..','..')+'/'; // node scripts/tests/teste-duplados-lote.js (painel 1 1/2" duplado, migration 385)
// banco falso
const T={duplados:[],batch_pieces:[],cut_plans:[],cut_plan_sheets:[],cut_plan_pieces:[], machine_jobs:[]}; let seq=0, dseq=0;
function Q(t){ this.t=t; this.f=[]; this.op='select'; this.v=null; this.ret=false; }
Q.prototype.select=function(){ if(this.op!=='select') this.ret=true; return this; };
Q.prototype.eq=function(k,v){ this.f.push(r=>r[k]===v); return this; };
Q.prototype.range=function(a,b){ this.rg=[a,b]; return this; };
Q.prototype.in=function(k,v){ this.f.push(r=>v.includes(r[k])); return this; };
Q.prototype.neq=function(k,v){ this.f.push(r=>r[k]!==v); return this; };
Q.prototype.not=function(k,o,v){ this.f.push(r=>!String(r[k]).startsWith(v.replace('%',''))); return this; };
Q.prototype.limit=function(){ return this; };
Q.prototype.single=function(){ this.one=true; return this; };
Q.prototype.gt=function(k,v){ this.f.push(r=>r[k]>v); return this; };
Q.prototype.order=function(){ return this; };
Q.prototype.insert=function(v){ this.op='insert'; this.v=v; return this; };
Q.prototype.update=function(v){ this.op='update'; this.v=v; return this; };
Q.prototype.delete=function(){ this.op='delete'; return this; };
Q.prototype.maybeSingle=function(){ this.one=true; return this; };
Q.prototype.run=function(){ const t=T[this.t]; let rows;
  if(this.op==='insert'){ const arr=[].concat(this.v).map(x=>{const r=Object.assign({id:'id'+(++seq)},x); if(this.t==='duplados'&&!r.code) r.code='D'+String(++dseq).padStart(4,'0'); if(this.t==='cut_plans'&&!r.status) r.status='salvo'; t.push(r); return r;}); rows=arr; }
  else if(this.op==='update'){ rows=t.filter(r=>this.f.every(f=>f(r))); rows.forEach(r=>Object.assign(r,this.v)); }
  else if(this.op==='delete'){ rows=t.filter(r=>this.f.every(f=>f(r))); T[this.t]=t.filter(r=>!rows.includes(r)); }
  else rows=t.filter(r=>this.f.every(f=>f(r)));
  if(this.rg) rows=rows.slice(this.rg[0],this.rg[1]+1);
  return {data:this.one?(rows[0]||null):rows, error:null}; };
Q.prototype.then=function(a,b){ return Promise.resolve(this.run()).then(a,b); };
const erp={from:t=>new Q(t)};
const g={console, setTimeout, alert(){}, confirm:()=>true};
g.window=g; vm.createContext(g);
vm.runInContext(fs.readFileSync(U+'js/pricing.js','utf8'),g);
vm.runInContext('var DATA={user:{id:"u"}, _once:(k,f)=>f(), sb:()=>null}; var UI={}; var NESTING={}; var LOTES_UI={mm:v=>String(v), esp:v=>String(v)};',g);
vm.runInContext(fs.readFileSync(U+'erp/js/data-lotes.js','utf8'),g);
vm.runInContext(fs.readFileSync(U+'erp/js/duplados.js','utf8'),g);
const L=vm.runInContext('LOTES',g); L.erp=()=>erp; L.params=async()=>[{is_default:true,kerf_mm:4,trim_left_mm:15}];
const D=vm.runInContext('DUPLADOS',g);
let fal=0; const ok=(n,c,d)=>{console.log((c?' OK  ':' FAIL')+' '+n+(d!==undefined?' ['+JSON.stringify(d)+']':'')); if(!c) fal++;};
(async()=>{
  // estoque: um bloco que serve (1030x530) e outro pequeno
  T.duplados.push({id:'s1',code:'D0090',color_id:'c1',comprimento_mm:1030,largura_mm:530,status:'estoque'},{id:'s2',code:'D0091',color_id:'c1',comprimento_mm:1010,largura_mm:600,status:'estoque'});
  const fin={id:'f1',batch_id:'b1',duplado_role:'final',color_id:'c1',color_name:'White',comprimento_mm:1000,largura_mm:500,espessura_mm:39,quantity:3,reference:'Painel 1 1/2 · Horizontal 4L',module_number:'003',has_grain:false};
  T.batch_pieces.push(fin);
  const batch={id:'b1',code:'L0040',_pieces:[fin],_plans:[]};
  let r=await D.preparar(batch);
  ok('1 do estoque + 2 novos', r.estoque===1 && r.novos===2, r);
  ok('estoque usou o que serve (D0090), não o de 1010', T.duplados.find(x=>x.id==='s1').status==='producao' && T.duplados.find(x=>x.id==='s2').status==='estoque');
  const blanks=T.batch_pieces.filter(p=>p.duplado_role==='blank');
  ok('2 linhas de flatbords, qtd 2, +20, 19,5, sem fita', blanks.length===2 && blanks.every(b=>b.quantity===2&&b.comprimento_mm===1020&&b.largura_mm===520&&b.espessura_mm===19.5&&b.edge_banding===0&&b.order_id===null), blanks[0]);
  ok('etiqueta com o número do duplado', blanks.every(b=>/^DUPLADO D\d{4}$/.test(b.reference) && b.duplado_code));
  r=await D.preparar(batch);
  ok('rodar de novo não duplica', r.novos===0 && r.estoque===0 && r.ja===3, r);
  batch._pieces=batch._pieces.concat(blanks);
  const rf=await D.gerarRefilos(batch);
  ok('3 refilos num plano só (mesma cor)', rf.n===3 && rf.planos===1 && T.cut_plans.length===1 && !rf.erros.length, rf);
  ok('os 3 blocos apontam pro mesmo plano, chapas 1 a 3', T.duplados.filter(d=>d.plan_id===T.cut_plans[0].id).length===3 && (await D.doLote('b1')).map(d=>d._chapa).sort().join()==='1,2,3' && T.cut_plans[0].total_pieces===3);
  const pls=T.cut_plans; ok('kind duplado, versão negativa', pls.every(p=>p.kind==='duplado'&&!p.duplado_id&&p.version<0), pls.map(p=>[p.code,p.version]));
  ok('refilo 10 mm nos 4 lados no params', pls.every(p=>p.params_snapshot.trim_left_mm===10&&p.params_snapshot.trim_bottom_mm===10&&p.params_snapshot.kerf_mm===4));
  const pc=T.cut_plan_pieces; ok('1 peça por bloco, a final, 4L, em 10/10', pc.length===3&&pc.every(p=>p.batch_piece_id==='f1'&&p.edge_banding===4&&p.x_mm===10&&p.y_mm===10&&p.w_mm===1000&&p.h_mm===500));
  const sh=T.cut_plan_sheets; ok('chapa = bloco (estoque 1030x530, novos 1020x520)', sh.some(s=>s.width_mm===1030&&s.height_mm===530) && sh.filter(s=>s.width_mm===1020&&s.height_mm===520).length===2 && sh.every(s=>s.source==='duplado'));
  const rf2=await D.gerarRefilos(batch); ok('gerar de novo não repete', rf2.n===0);
  // tirar um bloco só (refugo): os outros ficam
  const alvo=T.duplados.find(d=>d.code==='D0001'), pid=alvo.plan_id;
  ok('tira 1 bloco, ficam 2 no plano', await D.tiraDoRefilo(alvo) && !alvo.plan_id && T.cut_plan_sheets.filter(s=>s.plan_id===pid).length===2 && T.cut_plan_pieces.length===2);
  let r5=await D.gerarRefilos(batch); ok('ainda não enviado: volta pro MESMO plano', r5.n===1 && T.cut_plans.length===1 && T.cut_plans[0].total_pieces===3 && new Set(T.cut_plan_sheets.map(s=>s.index_no)).size===3);
  await D.tiraDoRefilo(alvo); T.machine_jobs.push({id:'j1',plan_id:pid,status:'na_maquina'});
  r5=await D.gerarRefilos(batch); ok('já na máquina: plano novo, versão que não repete', r5.n===1 && T.cut_plans.length===2 && new Set(T.cut_plans.map(p=>p.version)).size===2);
  { const o={id:'f9',batch_id:'b1',duplado_role:'final',color_id:'c2',color_name:'Grey',comprimento_mm:700,largura_mm:300,espessura_mm:39,quantity:1}, b9={id:'b9',code:'L9',_plans:[],_pieces:[o,Object.assign({},o,{id:'f8',color_id:'c3',color_name:'Oak'})]};
    await D.preparar(b9); const x=await D.gerarRefilos(b9); ok('2 cores = 2 planos', x.n===2 && x.planos===2, x); ['duplados','batch_pieces','cut_plans'].forEach(t=>T[t]=T[t].filter(r=>r.batch_id!=='b9')); }
  // reload: peça final some -> órfãos
  T.duplados.forEach(d=>{ if(d.final_piece_id==='f1'){ d.final_piece_id=null; d.plan_id=null; } });
  const r3=await D.preparar({id:'b1',code:'L0040',_pieces:[]});
  ok('órfão do estoque volta, novos apagados com as flatbords', r3.devolvidos===1 && r3.apagados===2 && T.batch_pieces.filter(p=>p.duplado_role==='blank').length===0, r3);
  // PROMOB: só vem o par de flatbords (+20) — vira a final (21/12)
  Object.keys(T).forEach(k=>T[k]=[]);
  const pr=(id,mod,q)=>({id,batch_id:'b2',source:'cutting_list',order_id:'o1',module_name:mod,reference:'DOBLE PANEL 39MM 39 X 2281 X 400 WHT',description:'Enc. para duplagem · PROMOB '+id+' · lote 550',color_id:'c1',color_name:'White Tossini',comprimento_mm:2301,largura_mm:420,espessura_mm:19.5,quantity:q||1,edge_banding:0});
  T.batch_pieces.push(pr('1','#75'),pr('2','#75'),pr('3','#80'),pr('4','#80'),pr('5','#90'),pr('6','#99',2),pr('7','#100'),pr('8','#100'),{id:'n1',batch_id:'b2',source:'cutting_list',reference:'Lateral',color_id:'c1',espessura_mm:19.5,comprimento_mm:700,largura_mm:500,quantity:1});
  T.duplados.push({id:'e1',code:'D0900',color_id:'c1',comprimento_mm:2400,largura_mm:450,status:'estoque'});
  T.cut_plans.push({id:'p1',batch_id:'b2',version:1,status:'salvo'}); T.cut_plan_pieces.push({id:'z',plan_id:'p1',batch_piece_id:'7'},{id:'z2',plan_id:'p1',batch_piece_id:'8'});
  const lote=()=>({id:'b2',code:'L0052',_pieces:T.batch_pieces.map(x=>x),_plans:T.cut_plans.filter(p=>p.kind!=='duplado')});
  ok('PROMOB entra no grupo normal da cor', L.groupPieces(lote()._pieces,[]).length===1);
  const [a1,a2]=await Promise.all([lote()].flatMap(b=>[D.preparar(b),D.preparar(b)]));
  ok('2 chamadas juntas = 1 preparo', a1===a2);
  ok('3 finais: 1 do estoque, 2 a cortar; ímpar avisa', a1.promob===3&&a1.estoque===1&&a1.novos===2&&a1.avisos.length===1, a1);
  const fs2=T.batch_pieces.filter(p=>p.duplado_role==='final');
  ok('final 2281x400x39, 4L, do pedido, qtd 1', fs2.length===3&&fs2.every(p=>p.comprimento_mm===2281&&p.largura_mm===400&&p.espessura_mm===39&&p.edge_banding===4&&p.quantity===1&&p.order_id==='o1'), fs2[0].description);
  const cor=L.groupPieces(T.batch_pieces,[]).find(x=>!x.duplado39);
  ok('lista da cor: 2 pares novos + ímpar + 2 já planejadas + lateral = 8', cor.qty===8, cor.qty);
  ok('já planejadas intactas', ['7','8'].every(i=>!T.batch_pieces.find(p=>p.id===i).duplado_role));
  const s1=await D.gerarRefilos(lote(),true); ok('antes de cortar: refilo só do estoque', s1.n===1, s1);
  T.batch_pieces.filter(p=>p.duplado_role==='blank').forEach((p,i)=>T.cut_plan_pieces.push({id:'w'+i,plan_id:'p1',batch_piece_id:p.id}));
  const s2=await D.gerarRefilos(lote(),true); ok('plano salvo: refilo dos outros 2', s2.n===2&&!s2.erros.length, s2);
  ok('1 etiqueta final por duplado, em 10/10', T.cut_plan_pieces.filter(p=>p.x_mm===10&&p.y_mm===10&&p.w_mm===2281&&p.h_mm===400).length===3);
  const again=await D.preparar(lote()); ok('abrir de novo não muda nada', again.promob===0&&again.novos===0&&again.estoque===0&&again.ja===3, again);
  // com veio: não gira
  ok('cabe() com veio não gira', !D.cabe({comprimento_mm:600,largura_mm:1100},1000,500,true) && D.cabe({comprimento_mm:600,largura_mm:1100},1000,500,false).rot===true);
  // groupPieces separa a final
  const gs=L.groupPieces([fin, Object.assign({},blanks[0]), {color_id:'c1',espessura_mm:19.5,comprimento_mm:100,largura_mm:100,quantity:1}],[]);
  ok('grupo da final separado; flatbords junto da cor', gs.length===2 && gs.find(x=>x.duplado39).qty===3 && gs.find(x=>!x.duplado39).qty===3, gs.map(x=>[x.key,x.qty]));
  console.log(fal?fal+' FALHA(S)':'Tudo OK');
})().catch(e=>{console.error(e); process.exit(1);});
