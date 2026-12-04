const fs=require('fs'),vm=require('vm');
const U=require('path').join(__dirname,'..','..')+'/'; // node scripts/tests/teste-duplados-lote.js (painel 1 1/2" duplado, migration 385)
// banco falso
const T={duplados:[],batch_pieces:[],cut_plans:[],cut_plan_sheets:[],cut_plan_pieces:[]}; let seq=0, dseq=0;
function Q(t){ this.t=t; this.f=[]; this.op='select'; this.v=null; this.ret=false; }
Q.prototype.select=function(){ if(this.op!=='select') this.ret=true; return this; };
Q.prototype.eq=function(k,v){ this.f.push(r=>r[k]===v); return this; };
Q.prototype.order=function(){ return this; };
Q.prototype.insert=function(v){ this.op='insert'; this.v=v; return this; };
Q.prototype.update=function(v){ this.op='update'; this.v=v; return this; };
Q.prototype.delete=function(){ this.op='delete'; return this; };
Q.prototype.maybeSingle=function(){ this.one=true; return this; };
Q.prototype.run=function(){ const t=T[this.t]; let rows;
  if(this.op==='insert'){ const arr=[].concat(this.v).map(x=>{const r=Object.assign({id:'id'+(++seq)},x); if(this.t==='duplados'&&!r.code) r.code='D'+String(++dseq).padStart(4,'0'); t.push(r); return r;}); rows=arr; }
  else if(this.op==='update'){ rows=t.filter(r=>this.f.every(f=>f(r))); rows.forEach(r=>Object.assign(r,this.v)); }
  else if(this.op==='delete'){ rows=t.filter(r=>this.f.every(f=>f(r))); T[this.t]=t.filter(r=>!rows.includes(r)); }
  else rows=t.filter(r=>this.f.every(f=>f(r)));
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
  ok('3 planos do refilo', rf.n===3 && !rf.erros.length, rf);
  const pls=T.cut_plans; ok('código = nº do duplado, kind duplado, versão negativa', pls.every(p=>p.kind==='duplado'&&/^D\d{4}$/.test(p.code)&&p.version<0), pls.map(p=>[p.code,p.version]));
  ok('refilo 10 mm nos 4 lados no params', pls.every(p=>p.params_snapshot.trim_left_mm===10&&p.params_snapshot.trim_bottom_mm===10&&p.params_snapshot.kerf_mm===4));
  const pc=T.cut_plan_pieces; ok('1 peça por plano, a final, 4L, em 10/10', pc.length===3&&pc.every(p=>p.batch_piece_id==='f1'&&p.edge_banding===4&&p.x_mm===10&&p.y_mm===10&&p.w_mm===1000&&p.h_mm===500));
  const sh=T.cut_plan_sheets; ok('chapa = bloco (estoque 1030x530, novos 1020x520)', sh.some(s=>s.width_mm===1030&&s.height_mm===530) && sh.filter(s=>s.width_mm===1020&&s.height_mm===520).length===2 && sh.every(s=>s.source==='duplado'));
  const rf2=await D.gerarRefilos(batch); ok('gerar de novo não repete', rf2.n===0);
  // reload: peça final some -> órfãos
  T.duplados.forEach(d=>{ if(d.final_piece_id==='f1'){ d.final_piece_id=null; d.plan_id=null; } });
  const r3=await D.preparar({id:'b1',code:'L0040',_pieces:[]});
  ok('órfão do estoque volta, novos apagados com as flatbords', r3.devolvidos===1 && r3.apagados===2 && T.batch_pieces.filter(p=>p.duplado_role==='blank').length===0, r3);
  // com veio: não gira
  ok('cabe() com veio não gira', !D.cabe({comprimento_mm:600,largura_mm:1100},1000,500,true) && D.cabe({comprimento_mm:600,largura_mm:1100},1000,500,false).rot===true);
  // groupPieces separa a final
  const gs=L.groupPieces([fin, Object.assign({},blanks[0]), {color_id:'c1',espessura_mm:19.5,comprimento_mm:100,largura_mm:100,quantity:1}],[]);
  ok('grupo da final separado; flatbords junto da cor', gs.length===2 && gs.find(x=>x.duplado39).qty===3 && gs.find(x=>!x.duplado39).qty===3, gs.map(x=>[x.key,x.qty]));
  console.log(fal?fal+' FALHA(S)':'Tudo OK');
})().catch(e=>{console.error(e); process.exit(1);});
