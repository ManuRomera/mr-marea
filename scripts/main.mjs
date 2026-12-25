const ID="mr-marea";
const locale=()=>game.i18n.lang?.startsWith('es')?'es':'en';
const msg=(es,en)=>locale()==='es'?es:en;
const slug=()=>game.settings.get(ID,'edition');
const src=p=>`modules/${ID}/${p}`;
const get=x=>x?.flags?.[ID];
const tagged=(key,lang,other={})=>({[ID]:{key,lang,...other}});
const docs=c=>c?.contents??[...c??[]];
const exists=(c,key)=>docs(c).find(x=>get(x)?.key===key);
const W=['str','dex','con','int','wis','cha'];
const priv=()=>({default:0});
const esc=s=>String(s??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]));
const round=n=>Math.round(n*100)/100;
const html=s=>String(s??'').replace(/\r/g,'').trim().split(/\n\s*\n/).filter(Boolean).map(block=>{
 const safe=esc(block).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>');
 if(/^#{1,4} /.test(block))return '<h3>'+safe.replace(/^#{1,4} /,'').replace(/\n/g,'<br>')+'</h3>';
 const ls=safe.split('\n');
 if(ls.every(x=>/^[-*] /.test(x)))return '<ul>'+ls.map(x=>'<li>'+x.slice(2)+'</li>').join('')+'</ul>';
 return '<p>'+ls.join('<br>')+'</p>';
}).join('');
const asLang=(v,l)=>typeof v==='string'?v:String(v?.[l]??'');
const tx=(p,l)=>asLang(p,l);
const refl=k=>({flag:[ID,'key',k]});
const page=(name,body)=>({name,type:'text',text:{content:'<div class="mr-pack-book">'+body+'</div>',format:1},ownership:{default:-1}});
const ref=(doc,label)=>`@UUID[${doc.uuid}]{${esc(label).replace(/\[/g,'&#91;').replace(/\]/g,'&#93;').replace(/\{/g,'&#123;').replace(/\}/g,'&#125;').replace(/\r?\n/g,' ')}}`;
const figureFit=p=>({src:src(p),fit:'contain',anchorX:.5,anchorY:.5});
const dataCache={};
const load=l=>dataCache[l]??=fetch(foundry.utils.getRoute(src('data/'+l+'.json'))).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).catch(e=>{delete dataCache[l];throw e;});
const pct=(x,y)=>Math.round(x*y);
const aw=(a,overrides)=>({name:'',activation:{type:'action',value:1},...a,...overrides});
const itemId=n=>'MRActivity'+String(n).padStart(6,'0');
function diceParts(expr,type){
 const d=/^(\d+)d(\d+)([+-]\d+)?$/.exec(expr??'');
 return d?{number:Number(d[1]),denomination:Number(d[2]),bonus:d[3]??'',types:[type??'bludgeoning'],custom:{enabled:false,formula:''}}:null;
}
function typeFor(a){return a.mode==='ranged'?'simpleR':'simpleM';}
function abilityCheck(c,l){
 const cmd=c.skill?'skill='+c.skill:'ability='+(c.ability??'str');
 const label=tx(c.label,l)||(l==='es'?'Prueba CD ':'Check DC ')+c.dc;
 return `[[/check ${cmd} dc=${c.dc}]]{${esc(label)}}`;
}
function itemDoc(i,l,idx){
 let type=i.type??(i.attack?'weapon':i.spell?'spell':'feat');
 const activation={type:i.activation??i.spell?.activation??'action',value:1};
 const title=tx(i.name,l), body=html(tx(i.text??i.description,l))+(i.check?'<p>'+abilityCheck(i.check,l)+'</p>':'');
 const system={description:{value:body},activities:{}};
 if(type==='spell')Object.assign(system,{level:i.spell?.level??0,school:i.spell?.school??'evo',method:'spell',prepared:i.spell?.prepared!==false?1:0,activation});
 if(type==='weapon'){
  const dmg=i.attack?diceParts(i.attack.dice,i.attack.damageType):null;
  Object.assign(system,{equipped:true,proficient:1,type:{value:i.attack?typeFor(i.attack):'simpleM',baseItem:''},properties:[],
    ...(dmg?{damage:{base:dmg}}:{}),range:{reach:i.attack?.mode==='ranged'?5:(i.attack?.range??5),value:i.attack?.mode==='ranged'?(i.attack.range??30):null,long:i.attack?.long??null,units:'ft'}});
 }
 if(i.attack){
  const a=i.attack,id=itemId(idx*3+1), dmg=diceParts(a.dice,a.damageType);
  system.activities[id]=aw({_id:id,type:'attack',name:title,activation,attack:{ability:a.ability??(a.mode==='ranged'?'dex':'str'),bonus:String(a.bonus??''),flat:Boolean(a.flat),type:{value:a.mode??'melee',classification:type==='spell'?'spell':'weapon'}},
    damage:{includeBase:type==='weapon',parts:type==='weapon'||!dmg?[]:[dmg]}});
 }
 if(i.save){
  const a=i.save,id=itemId(idx*3+2), dmg=diceParts(a.dice,a.damageType);
  system.activities[id]=aw({_id:id,type:'save',name:title,activation,save:{ability:[a.ability],dc:{calculation:'',formula:String(a.dc)}},
    damage:{onSave:a.onSave??'none',parts:dmg?[dmg]:[]}});
 }
 if(type==='spell'&&!i.attack&&!i.save){
  const id=itemId(idx*3+3);system.activities[id]=aw({_id:id,type:'utility',name:title,activation});
 }
 return {name:title,type,img:i.attack?'icons/svg/sword.svg':'icons/svg/book.svg',system};
}
const keyForSpell=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/['’]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
let spellIndex;
async function nativeSpell(i,l,n){
 const fallback=itemDoc(i,l,n);
 if((i.type??(i.spell?'spell':'feat'))!=='spell'||i.native===false||i.attack||i.save)return fallback;
 const collection=game.packs?.get('dnd5e.spells24');
 if(!collection?.getIndex||!collection?.getDocument)return fallback;
 const key=keyForSpell(i.srd??tx(i.name,'en'));
 try{
  spellIndex??=collection.getIndex({fields:['system.identifier']}).catch(e=>{spellIndex=undefined;throw e;});
  const index=await spellIndex, own=index.find(e=>e.system?.identifier===key||keyForSpell(e.name)===key);
  if(!own)return fallback;
  const item=await collection.getDocument(own._id);
  if(!item||item.type!=='spell')return fallback;
  const doc=item.toObject();
  const text=tx(i.text??i.description,l);
  if(text) doc.system.description={...doc.system.description,value:html(text)};
  doc.system.prepared=i.spell?.prepared!==false?1:0;
  doc.name=tx(i.name,l)||doc.name;
  for(const k of ['_id','folder','flags','_stats','pack','ownership','sort'])delete doc[k];
  return doc;
 }catch(error){console.warn(ID,'Native SRD spell fallback',key,error);return fallback;}
}
const hitDice={barbarian:'d12',fighter:'d10',paladin:'d10',ranger:'d10',wizard:'d6',sorcerer:'d6'};
const progressions={ranger:'half',paladin:'half',artificer:'artificer',warlock:'pact'};
function characterBrief(a,l){
 const notes=a.playerBrief?.[l];if(!notes)return '';
 const rows=[['origin','De dónde vienes','Where you come from'],['goal','Tu objetivo','Your goal'],
  ['bond','Un vínculo','A connection'],['first','Cómo empezar','Where to start']];
 return rows.map(([key,es,en])=>notes[key]?'<p><strong>'+esc(labels(l,es,en))+':</strong> '+esc(notes[key])+'</p>':'').join('');
}
async function actorData(a,l,folder,pack){
 const pc=a.type==='pc',name=tx(a.name,l);
 const features=Array.isArray(a.features)?a.features.map(x=>html(tx(x,l))).join(''):html(tx(a.features,l));
 const items=await Promise.all([...(a.attack?[{name:a.attack.name,attack:a.attack,type:'weapon'}]:[]),...(a.items??[])].map((x,i)=>nativeSpell(x,l,i)));
 if(a.class){const cls=a.class;items.unshift({name:tx(cls.name,l),type:'class',system:{identifier:cls.id,levels:cls.level??pack.level??1,
  hd:{denomination:cls.hitDie??hitDice[cls.id]??'d8',spent:0},spellcasting:{progression:cls.progression??(a.spellcasting?(progressions[cls.id]??'full'):'none'),ability:a.spellcasting??''}}});}
 const ability=Object.fromEntries(W.map((k,i)=>[k,{value:a.abilities[i],proficient:Number(a.saves?.includes(k)??false)}]));
 const skills=Object.fromEntries((a.skills??[]).map(k=>[k,{value:(a.expertise??[]).includes(k)?2:1}]));
 return {name,type:pc?'character':'npc',folder,img:src(a.portrait),flags:{...tagged(a.id,l,{figure:a.figure,portrait:a.portrait,tactical:a.tactical,figureRatio:a.figureRatio}),'mr-direccion':{stature:a.stature??1}},ownership:priv(),
  prototypeToken:{name,texture:figureFit(a.tactical??a.portrait),displayName:30,actorLink:pc,disposition:pc?1:a.hostile?-1:0,sight:{enabled:pc}},
  system:{abilities:ability,skills,
   attributes:{ac:{calc:'flat',flat:a.ac},hp:{value:a.hp,max:a.hp},movement:{walk:a.speed??30,units:'ft'},...(a.spellcasting?{spellcasting:a.spellcasting}:{})},
   details:{biography:{value:html(tx(a.role,l))+html(tx(a.status,l))+(pc?characterBrief(a,l):'')+features+npcProfile(a,l,false)},...(!pc?{cr:a.cr??0}:{})}},items};
}
function token(a,key,p,l,tactical,s,idx){
 const size=tactical?s.grid:100;
 const width=tactical?(p.size??1):Math.max(.25,(p.height??.24)*s.height/size*s.figuresRatio[key]);
 const height=tactical?(p.size??1):Math.max(.25,(p.height??.24)*s.height/size);
 const at=p.at, x=pct(at[0],s.width)-width*size/2, y=pct(at[1],s.height)-(tactical?height*size/2:height*size);
 const def=a.def, name=tx(def.name,l)+(idx?` ${idx}`:'');
 return {name,actorId:a.doc.id,actorLink:def.type==='pc',x:Math.round(Math.max(0,Math.min(s.width-width*size,x))),y:Math.round(Math.max(0,Math.min(s.height-height*size,y))),
  width:round(width),height:round(height),displayName:tactical?30:0,displayBars:0,sort:tactical?0:pct(at[1],10000),
  elevation:tactical?0:round(at[1]*100),...(!tactical?{flags:{[ID]:{staged:true},'mr-direccion':{placed:true}}}:{}),texture:figureFit(tactical?(def.tactical??def.portrait):def.figure),
  hidden:p.hidden??false,disposition:def.type==='pc'?1:(p.hostile??def.hostile??false)?-1:0,sight:{enabled:false}};
}
function expand(p,g){
 if(p.formation?.length)return p.formation;
 const count=p.count??1;
 if(count===1)return [p.at];
 return Array.from({length:count},(_,i)=>[-1,1].map((_,k)=>{
   const offset=k===0?i%3:Math.floor(i/3);
   return p.at[k]+offset*(p.spacing??1)*g.grid/(k===0?g.width:g.height);
 }));
}
function projection(s,l,folder,actors,tactical){
 const name=tx(s.title,l), m=s.map, scene=tactical?m:s;
 const {width,height}=scene, grid=tactical?m.grid:100;
 const result={name:tactical?name+(l==='es'?' · plano táctico':' · tactical map'):name,folder,flags:tagged(s.id+(tactical?'-tactical':''),l,{frontal:!tactical,sceneKey:s.id,...(!tactical?{dropStage:{eye:s.stage?.eye??s.stage?.vp?.[1]??.48,k:s.stage?.k??.85,fine:s.stage?.fine??1,mode:s.stage?.mode??'horizon'}}:{})}),
  background:{src:src(tactical?m.image:s.art)},thumb:src(tactical?m.thumb:s.thumb),width,height,padding:0,grid:{type:tactical?1:0,size:grid,distance:5,units:'ft',alpha:.13},navigation:false,tokenVision:false};
 if((game.release?.generation??13)>=14)result.levels=[{_id:'defaultLevel0000',name,background:{src:result.background.src}}]; // v14: el fondo vive en el primer nivel (capa MR)
 if(tactical){
  const line=c=>[pct(c[0],width),pct(c[1],height),pct(c[2],width),pct(c[3],height)];
  result.walls=[...(m.walls??[]).map(c=>({c:line(c),move:20,sight:0,light:0,sound:0})),
    ...(m.doors??[]).map(d=>({c:line(d.c),move:20,sight:0,light:0,sound:0,door:d.type??1,ds:0}))];
  result.lights=(m.lights??[]).map(light=>({x:pct(light.at[0],width),y:pct(light.at[1],height),config:{dim:light.dim??14,bright:light.bright??5,color:light.color??'#ffc088',alpha:light.alpha??.19}}));
  result.tokens=(m.tokens??[]).flatMap(p=>{const points=expand(p,m);return points.map((at,i)=>token(actors[p.actor],p.actor,{...p,at},l,true,m,points.length>1?i+1:undefined));});
 }else{
  result.tiles=(s.foreground??[]).map(p=>({texture:{src:src(p.image),fit:'fill',anchorX:.5,anchorY:.5},x:pct(p.rect[0],width),y:pct(p.rect[1],height),
   width:pct(p.rect[2],width),height:pct(p.rect[3],height),elevation:round(p.base*100),sort:0,alpha:1,locked:true,flags:{}}));
  result.tokens=(s.figures??[]).map(p=>token(actors[p.actor],p.actor,p,l,false,s));
 }
 return result;
}
export function depth(y,h,px,y0,height){
 if(!Number.isFinite(y+h+px+y0+height)||height<=0||px<=0)return null;
 return round(Math.max(0,Math.min(1,(y+h*px-y0)/height))*100);
}
function depthFor(token,change={}){
 const scene=token.parent;if(!get(scene)?.frontal)return null;
 const {size,sceneY=0,sceneHeight}=scene.dimensions??{};
 return depth(change.y??token.y,change.height??token.height,size??scene.grid?.size??100,sceneY,sceneHeight??scene.height);
}
const cap=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const ordinary=(n,otherwise)=>Number.isFinite(n)&&n>0?n:otherwise;
function dropGeometry(t,d,figureRatio,stage={}){
 const scene=t.parent,dim=scene.dimensions??{};
 const row=ordinary(dim.sceneHeight,scene.height),col=ordinary(dim.sceneWidth,scene.width);
 const px=ordinary(dim.size,ordinary(scene.grid?.size,100)), ox=dim.sceneX??0,oy=dim.sceneY??0;
 if(!row||!col)return {};
 const proto=t.actor?.prototypeToken??{},w0=ordinary(d.width,ordinary(proto.width,1)),h0=ordinary(d.height,ordinary(proto.height,1));
 const cx=(d.x??t.x??ox)+w0*px/2, fy=(d.y??t.y??oy)+h0*px;
 const floor=cap((fy-oy)/row,0,1);
 const fraction=stage.mode==='none'?.22:cap((floor-(stage.eye??.48))*ordinary(stage.k,.85)*ordinary(stage.fine,1),.09,.40);
 const ratio=cap(ordinary(figureRatio,.48),.15,3);
 const h=Math.min(fraction*row,col/ratio,row),w=h*ratio;
 const width=Math.max(.25,round(w/px)),height=Math.max(.25,round(h/px));
 const x=Math.round(cap(cx-width*px/2,ox,Math.max(ox,ox+col-width*px)));
 const y=Math.round(cap(fy-height*px,oy,Math.max(oy,oy+row-height*px)));
 return {x,y,width,height};
}
function preSized(t,d){
 const proto=t.actor?.prototypeToken??{},tex=d.texture??{};
 return Boolean(get(d)?.staged||d.flags?.['mr-direccion']?.placed)||
  ['width','height'].some(k=>Number.isFinite(d[k])&&Math.abs(d[k]-ordinary(proto[k],1))>.0001)||
  ['scaleX','scaleY','anchorX','anchorY'].some(k=>Number.isFinite(tex[k])&&Math.abs(tex[k]-(proto.texture?.[k]??(k.startsWith('scale')?1:.5)))>.0001);
}
Hooks.on('preCreateToken',(t,d)=>{
 const kind=get(t.parent);if(!kind||typeof kind.frontal!=='boolean')return;
 const actor=get(t.actor);
 const input=d??t._source??t;
 if(!kind.frontal){
  if(actor?.tactical)t.updateSource({displayName:30,texture:{...figureFit(actor.tactical),scaleX:1,scaleY:1}});
  return;
 }
 const patch={displayName:0};
 if(actor?.figure){
  const special=preSized(t,input);
  const texture=input.texture??t._source?.texture??t.texture??{};
  // On import and MR Dirección's scripted placements don't resize or erase texture anchors and mirror.
  // Normal drops start at actor-prototype size and need a body-sized box, centred on the same foot position.
  if(!special)Object.assign(patch,dropGeometry(t,input,actor.figureRatio,{...kind.dropStage,fine:(kind.dropStage?.fine??1)*(t.actor?.flags?.['mr-direccion']?.stature??1)}));
  patch.texture=special?{...figureFit(actor.figure),...texture,src:src(actor.figure),fit:'contain'}:figureFit(actor.figure);
  patch.flags={...(input.flags??t._source?.flags??{}),'mr-direccion':{...(input.flags?.['mr-direccion']??t._source?.flags?.['mr-direccion']??{}),placed:true}};
  if(special)for(const k of ['x','y','width','height'])if(Number.isFinite(input[k]))patch[k]=input[k]; // another hook may have run first
 }
 const elevation=depthFor(t,{...input,...patch});
 if(elevation!==null)patch.elevation=elevation;
 t.updateSource(patch);
});
// La profundidad va en una segunda actualización, tras el movimiento: en v13/v14 cambiar la elevación dentro de preUpdateToken
// descuadra el movimiento ya calculado y Foundry lo cancela sin avisar (la ficha no se movía).
Hooks.on('updateToken',(t,ch,opts,userId)=>{
 if(opts?.mrfDepth||userId!==game.user.id||(!opts?.mrdDepth&&!['y','height'].some(k=>Object.hasOwn(ch,k))))return;
 // Si MR- Dirección reescala la figura por profundidad, su reajuste es otro movimiento: dos a la vez se cancelan. Se espera al suyo.
 const dir=game.modules.get('mr-direccion');
 if(!opts?.mrdDepth&&dir?.active&&dir.api?.sceneConfig?.(t.parent)&&game.settings.get('mr-direccion','figures')?.depthScale)return;
 const elevation=depthFor(t,{y:t._source.y,height:t._source.height});
 if(elevation!==null&&elevation!==t._source.elevation)t.update({elevation},{mrfDepth:true,animation:{chain:true,duration:0}}).catch(e=>console.warn(`${ID} | profundidad`,e));
});
Hooks.on('refreshToken',t=>{if(t.tooltip&&get(t.document?.parent)?.frontal)t.tooltip.visible=false;});
const integrated=new WeakMap();
async function register(){
 const l=slug(), m=game.modules.get('mr-direccion'), api=m?.active&&m.api;
 if(!api?.registerPack||!['es','en'].includes(l))return;
 const pack=await load(l), original=pack.direction, what=l+':'+game.user.isGM;
 if(integrated.get(api)===what)return;
 const spec=game.user.isGM?original:{...original,scenes:[],settings:{markers:{milestones:[],clocks:(original.settings.markers?.clocks??[]).filter(x=>x.public)}}};
 const report=api.validatePack?.(spec);
 if(report?.ok===false)throw Error(report.errors.join('; '));
 api.registerPack(spec);integrated.set(api,what);
}
async function folder(t,label,l){
 return exists(game.folders,'folder-'+t)??await Folder.create({name:label,type:t,sorting:'m',color:'#742d31',flags:tagged('folder-'+t,l)});
}
async function journal(key,name,pages,f,l){
 return exists(game.journal,key)??await JournalEntry.create({name,folder:f,flags:tagged(key,l),ownership:priv(),pages});
}
const labels=(l,es,en)=>l==='es'?es:en;
const tableField=(label,value)=>value?'<dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd>':'';
function tableGuide(fields){
 const all=fields.map(x=>tableField(...x)).join('');
 return all?'<dl class="mr-pack-glance">'+all+'</dl>':'';
}
function sceneGlance(s,l){
 return tableGuide([[labels(l,'Tiempo orientativo','Estimated time'),tx(s.duration??s.timing,l)],
  [labels(l,'Qué tiene que pasar','What must happen'),tx(s.objective??s.goal,l)],
  [labels(l,'Si se atascan','If the table stalls'),tx(s.failForward??s.fallback,l)]]);
}
const groupLinks=(g,l)=>'<p class="mr-pack-links">'+[ref(g.scene,labels(l,'Abrir escena','Open scene')),ref(g.journal,labels(l,'Abrir diario','Open journal')),
 ...(g.map?[ref(g.map,labels(l,'Abrir plano táctico','Open tactical map'))]:[])].join(' · ')+'</p>';
function quickStart(p,g,l){
 const r=p.runSheet??{};
 return '<h3>'+labels(l,'Entra en partida','Start here')+'</h3>'+groupLinks(g,l)+tableGuide([
  [labels(l,'Apertura','Opening'),tx(r.open,l)],[labels(l,'Primera decisión','First decision'),tx(r.firstDecision,l)],
  [labels(l,'Presión','Pressure'),tx(r.pressure,l)]]);
}
function gmMap(s,l){
 const path=tx(s.map?.gmImage,l);if(!path)return '';
 const name=labels(l,'Plano de dirección con claves','Keyed GM map');
 return '<h3>'+name+'</h3><figure><img src="'+esc(src(path))+'" alt="'+esc(name+': '+tx(s.title,l))+'"></figure>';
}
const profileFields={
 appearance:['Aspecto','Appearance'],voice:['Voz','Voice'],motive:['Motivación','Motive'],
 play:['Cómo interpretarlo','How to play them'],wants:['Qué quiere ahora','What they want now'],secret:['Secreto','Secret']
};
function npcProfile(a,l,gm,doc){
 if(a.type!=='npc'||!a.profile)return '';
 const name=tx(a.name,l);
 const fields=Object.entries(profileFields).filter(([k])=>gm||k==='appearance'||k==='voice').map(([k,p])=>[labels(l,...p),tx(a.profile[k],l)]);
 return '<section class="mr-pack-npc"><h3>'+(gm&&doc?ref(doc,name):esc(labels(l,'En mesa','At the table')))+
  '</h3><div class="mr-pack-npc-content"><img src="'+esc(src(a.portrait))+'" alt="'+
  esc(labels(l,'Retrato de ','Portrait of ')+name)+'">'+tableGuide(fields)+'</div></section>';
}
function sceneProfiles(s,l,actors){
 const keys=new Set([...(s.figures??[]),...(s.map?.tokens??[])].map(a=>a.actor));
 return [...keys].map(k=>npcProfile(actors[k].def,l,true,actors[k].doc)).join('');
}
function sceneDetails(s,l){
 const cards=(s.details??[]).map(d=>'<figure class="mr-pack-detail"><img src="'+esc(src(d.image))+'" alt="'+esc(tx(d.title,l))+
  '"><figcaption><strong>'+esc(tx(d.title,l))+'</strong>'+html(tx(d.caption,l))+'</figcaption></figure>').join('');
 return cards?'<h3>'+labels(l,'Detalles de la escena','Story details')+'</h3><div class="mr-pack-details">'+cards+'</div>':'';
}
const physicalTypes=['loot','equipment','consumable','weapon','tool','container'];
function treasureData(q,l,f){
 const type=q.type??(physicalTypes.includes(q.kind)?q.kind:q.uses?'equipment':'loot');
 const mechanics=tx(q.mechanics,l),rules=tx(q.rules,l);
 const kind=physicalTypes.includes(q.kind)?'':'<p class="mr-pack-kind">'+esc(tx(q.kind,l))+'</p>';
 const system={quantity:q.quantity??1,description:{value:kind+html(tx(q.description,l))+
  (mechanics?'<h3>'+labels(l,'Mecánica','Mechanics')+'</h3>'+html(mechanics):'')+
  (rules?'<h3>'+labels(l,'Reglas en mesa','Table rules')+'</h3>'+html(rules):'')}};
 if(q.uses){
  const u=typeof q.uses==='number'?{max:q.uses}:q.uses;
  system.uses={max:String(u.max),spent:u.spent??0,recovery:u.recovery??[]};
 }
 return {name:tx(q.name,l),type,img:src(q.image),folder:f,flags:tagged('treasure-'+q.id,l),ownership:priv(),system};
}
function optLink(d){return '<li>'+ref(d,d.name)+'</li>';}
const list=x=>'<ul>'+x.map(optLink).join('')+'</ul>';
function sceneTreasures(s,l,stock){
 const linked=(s.treasures??[]).map(k=>stock[k]).filter(Boolean);
 return linked.length?'<h3>'+labels(l,'Objetos y tesoros','Items and treasure')+'</h3>'+list(linked):'';
}
async function installWork(l){
 if(!game.user.isGM)throw Error(msg('Solo el DJ puede importar.','GM only.'));
 if(game.system.id!=='dnd5e')throw Error('dnd5e required.');
 if(!['es','en'].includes(l))throw Error('Expected ES/EN.');
 if(game.settings.get('dnd5e','rulesVersion')==='legacy')throw Error(msg('Selecciona las reglas modernas de 2024.','Select the modern 2024 rules.'));
 if([game.actors,game.folders,game.scenes,game.journal,game.items].flatMap(docs).some(d=>get(d)&&get(d).lang!==l))throw Error(msg('Otra edición ya está instalada. Usa un mundo separado.','The other language is installed. Use a separate world.'));
 const p=await load(l),title=tx(p.title,l),f={};
 for(const t of ['Actor','JournalEntry','Scene'])f[t]=(await folder(t,'MR · '+title,l)).id;
 const actors={}, scenes=[],readings=[],aids=[],privateAids=[],groups=[],stock=Object.create(null);
 if(p.treasures?.length){
  f.Item=(await folder('Item','MR · '+title,l)).id;
  for(const q of p.treasures)stock[q.id]=exists(game.items,'treasure-'+q.id)??await Item.create(treasureData(q,l,f.Item));
 }
 for(const a of p.actors){
  const doc=exists(game.actors,a.id)??await Actor.create(await actorData(a,l,f.Actor,p));
  actors[a.id]={def:a,doc};
 }
 for(const s of p.scenes){
  const name=tx(s.title,l),checks=(s.checks??[]).map(c=>'<li>'+abilityCheck(c,l)+'</li>').join('');
  const j=await journal('read-'+s.id,name,[page(l==='es'?'Lectura en voz alta':'Read aloud','<blockquote>'+html(tx(s.read,l))+'</blockquote>'),
   page(l==='es'?'Solo dirección':'GM only',sceneGlance(s,l)+html(tx(s.notes,l))+(checks?'<h3>'+(l==='es'?'Tiradas, si proceden':'Rolls, if needed')+'</h3><ul>'+checks+'</ul>':'')+gmMap(s,l)+sceneDetails(s,l)+sceneProfiles(s,l,actors)+sceneTreasures(s,l,stock))],f.JournalEntry,l);
  readings.push(j);
  const group={authored:s,journal:j};
  for(const tactical of s.map?[false,true]:[false]){
   const key=s.id+(tactical?'-tactical':''), prev=exists(game.scenes,key);
   const doc=prev??await Scene.create({...projection(s,l,f.Scene,actors,tactical),journal:j.id});
   scenes.push(doc);group[tactical?'map':'scene']=doc;
  }
  groups.push(group);
 }
 for(const a of p.aids??[]){
  const name=tx(a.title,l), image=tx(a.image,l);
  if(a.private===true){
   privateAids.push(await journal('aid-'+a.id,name,[page(labels(l,'Solo dirección','GM only'),html(tx(a.text,l)))],f.JournalEntry,l));
   continue;
  }
  const transcript=page(labels(l,'Transcripción','Transcript'),html(tx(a.text,l)));
  const pages=image?[{name,type:'image',src:src(image),ownership:{default:-1}},transcript]:[transcript];
  aids.push(await journal('aid-'+a.id,name,pages,f.JournalEntry,l));
 }
 const guideName=l==='es'?'Guía de dirección':'Director’s guide';
 const meta=p.level?'<p><strong>'+(l==='es'?'Nivel ':'Level ')+p.level+'</strong> · '+esc(tx(p.duration,l))+'</p>':'';
 const over=meta+quickStart(p,groups[0],l)+html(tx(p.overview??p.pitch,l));
 const subtitle=l==='es'?'Escenas y guiones':'Scenes and scripts';
 const runOfShow=groups.map(g=>'<section class="mr-pack-scene"><h3>'+esc(tx(g.authored.title,l))+'</h3>'+groupLinks(g,l)+sceneGlance(g.authored,l)+'</section>').join('');
 const cast=Object.values(actors), dossier=cast.map(a=>npcProfile(a.def,l,true,a.doc)).join('');
 const pages=[page(title,over),page(subtitle,runOfShow),page(labels(l,'Ayudas','Handouts'),list(aids)),
  page(labels(l,'Reparto y personajes pregenerados','Cast and pregenerated characters'),list(cast.map(a=>a.doc)))];
 if(privateAids.length)pages.push(page(labels(l,'Referencias privadas de dirección','Private GM references'),list(privateAids)));
 if(dossier)pages.push(page(labels(l,'Dossier de PNJ (privado)','NPC dossier (private)'),dossier));
 const treasureDocs=Object.values(stock);
 if(treasureDocs.length)pages.push(page(labels(l,'Objetos y tesoros','Items and treasure'),list(treasureDocs)));
 const guide=await journal('guide',guideName,pages,f.JournalEntry,l);
 await game.settings.set(ID,'edition',l);
 try{await register();}catch(e){console.warn(ID,e);ui.notifications.warn(msg('Importado. MR Dirección no pudo cargar el paquete.','Imported. MR Direction could not load its pack.'));}
 guide.sheet?.render({force:true,position:{top:120,height:Math.max(420,window.innerHeight-220)}}); // bajo la barra de Dirección
 ui.notifications.info(msg('Aventura importada.','Adventure imported.'));
 return {scenes:scenes.length,actors:Object.keys(actors).length,journals:readings.length+aids.length+privateAids.length+1,...(treasureDocs.length?{items:treasureDocs.length}:{})};
}
let installing=null;
function install(l){
 if(installing)return installing.lang===l?installing.promise:Promise.reject(Error(msg('Importación en curso.','Import already running.')));
 installing={lang:l,promise:installWork(l).finally(()=>{installing=null;})};return installing.promise;
}
class ImportMenu extends foundry.applications.api.ApplicationV2 {
 static DEFAULT_OPTIONS={tag:'section',id:ID+'-install',window:{title:"MR · La marea de los nombres"}};
 async _renderHTML(){
  const el=document.createElement('section'),text=document.createElement('p');el.className='mr-pack-install';
  text.textContent=msg('Importa en un mundo nuevo con dnd5e moderno. No sobrescribe otros documentos.','Import into a new modern-rules dnd5e world. Existing documents are not overwritten.');el.append(text);
  for(const [lang,name] of [['es','Instalar castellano'],['en','Install English']]){
   const b=document.createElement('button');b.type='button';b.textContent=name;el.append(b);
   b.onclick=async()=>{for(const t of el.querySelectorAll('button'))t.disabled=true;try{await install(lang);await this.close()}catch(e){ui.notifications.error(String(e.message??e));for(const t of el.querySelectorAll('button'))t.disabled=false;}};
  }return el;
 }
 _replaceHTML(result,box){box.replaceChildren(result);}
}
Hooks.once('init',()=>{
 game.settings.register(ID,'edition',{scope:'world',config:false,type:String,default:'',onChange:()=>register().catch(e=>console.warn(ID,e))});
 game.settings.registerMenu(ID,'install',{name:msg('MR · Importar aventura','MR · Import adventure'),label:msg('Elegir idioma','Choose language'),hint:msg('Crea escenas, reparto, diarios y objetos si los hay.','Creates scenes, cast, journals and any treasures.'),icon:'fas fa-book-open',type:ImportMenu,restricted:true});
 game.modules.get(ID).api={install};
});
Hooks.once('ready',()=>register().catch(e=>console.warn(ID,e)));
Hooks.on('mrDireccion.ready',()=>register().catch(e=>console.warn(ID,e)));
