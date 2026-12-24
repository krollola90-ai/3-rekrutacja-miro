// Рисует колонки и карточки первого уровня прямо на холсте Miro и слушает перетаскивание.
const COLS=[['now','Делаем сейчас','#ffc233'],['learn','Узнаем','#659df2'],['wait','Ждем ответа','#fe9f4d'],['later','Потом','#8f7fee'],['done','Готово','#2dc75c']];
const W=360,GAP=24,TOP=96,PAD=20,MINH=640,CW=W-PAD*2;
async function makeCanvas(miro,store){
 const{S,data,me}=store,esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 const kids=p=>[...data].filter(([,c])=>(c.parent||'')===p).sort((a,b)=>(a[1].order||0)-(b[1].order||0)||(a[0]<b[0]?-1:1));
 let quiet=0,hits=new Set,wait,timer,run=Promise.resolve(),items=new Map;
 const lock=f=>run=run.then(f,f).catch(e=>console.error(e));
 async function lanes(){const L=await S.get('layout');if(!L)return null;const r={};for(const[k]of COLS){try{const s=(await miro.board.get({id:L[k]}))[0];if(!s)return null;r[k]=s}catch{return null}}return r}
 async function place(){if(await lanes())return false;const w=COLS.length*(W+GAP)-GAP,v=await miro.board.viewport.get(),p=await miro.board.findEmptySpace({x:v.x+v.width/2,y:v.y+v.height/2,width:w,height:MINH+300,offset:200}),L={};let x=p.x-w/2+W/2;
  for(const[k,n,c]of COLS){const s=await miro.board.createShape({shape:'rectangle',x,y:p.y,width:W,height:MINH,content:'<p><b>'+n+'</b></p>',style:{fillColor:'#f7f7f7',borderColor:c,borderWidth:3,fontSize:28,color:'#1a1a1a',textAlign:'left',textAlignVertical:'top'}});await s.sendToBack?.();L[k]=s.id;x+=W+GAP}
  await S.set('layout',L);return true}
 function look(id,c){const k=kids(id),open=k.filter(([,q])=>q.col!=='done'),f=[];if(c.who)f.push({value:c.who,fillColor:'#fff6b6',textColor:'#1a1a1a'});
  if(k.length)f.push({value:'внутри '+(k.length-open.length)+' из '+k.length,fillColor:'#c6dcff',textColor:'#1a1a1a'});for(const[,q]of open.slice(0,3))f.push({value:q.title.slice(0,60),fillColor:'#f7f7f7',textColor:'#1a1a1a'});
  return{title:esc(c.title),description:esc((c.note||'').slice(0,300)),fields:f,theme:COLS.find(q=>q[0]===(c.col||'now'))?.[2]||'#ffc233'}}
 // рисует кто-то один: остальные ждут очереди, иначе на холсте появятся дубли
 const tab=Math.random().toString(36).slice(2),nap=t=>new Promise(r=>setTimeout(r,t));
 async function turn(){const l=await S.get('lock');if(l&&l.w!==tab&&Math.abs(Date.now()-l.t)<30000)return false;await S.set('lock',{w:tab,t:Date.now()});await nap(300);return(await S.get('lock'))?.w===tab}
 // задели одну колонку: возвращаем в ряд к остальным. Сдвинули все пять вместе: остаются на новом месте
 async function even(L){const mid=a=>a.sort((p,q)=>p-q)[2],S5=COLS.map(q=>L[q[0]]),left=mid(S5.map((s,i)=>s.x-s.width/2-i*(W+GAP))),top=mid(S5.map(s=>s.y-s.height/2));
  for(const[i,s]of S5.entries()){const x=left+i*(W+GAP)+W/2,y=top+s.height/2;if(s.shape==='rectangle'&&Math.abs(s.x-x)<2&&Math.abs(s.y-y)<2&&Math.abs(s.width-W)<2)continue;Object.assign(s,{shape:'rectangle',width:W,x,y});await s.sync()}}
 async function sync(){if(hits.size){soon();return}const L=await lanes();if(!L)return;if(!await turn()){soon(500+Math.random()*700);return}quiet=Infinity;try{await even(L);
  const have=new Map((await miro.board.get({type:'app_card'})).map(i=>[i.id,i]));items=new Map;
  for(const[k]of COLS){const s=L[k];let y=s.y-s.height/2+TOP;const top=s.y-s.height/2;
   for(const[id,c]of kids('').filter(([,c])=>(c.col||'now')===k)){const l=look(id,c);let iid=await S.get('a-'+id),it=have.get(iid);
    if(!it){it=await miro.board.createAppCard({title:l.title,description:l.description,fields:l.fields,style:{cardTheme:l.theme},x:s.x,y:y+60,width:CW,status:'connected'});
     await S.set('a-'+id,it.id)}
    items.set(it.id,id);const ny=y+it.height/2,sig=JSON.stringify([it.title,it.description,(it.fields||[]).map(f=>f.value),it.style?.cardTheme]),want=JSON.stringify([l.title,l.description,l.fields.map(f=>f.value),l.theme]);
    if(sig!==want||Math.abs(it.x-s.x)>1||Math.abs(it.y-ny)>1){Object.assign(it,{title:l.title,description:l.description,fields:l.fields,x:s.x,y:ny,status:'connected'});it.style.cardTheme=l.theme;await it.sync();
     const real=y+it.height/2;if(Math.abs(real-it.y)>1){it.y=real;await it.sync()}}
    y+=it.height+14}
   const h=Math.max(MINH,y-top+PAD);if(Math.abs(h-s.height)>1){s.height=h;s.y=top+h/2;await s.sync()}}
  for(const it of await miro.board.get({type:'app_card'}))if(it.owned&&it.status==='connected'&&!items.has(it.id)&&!it.parentId)await miro.board.remove(it);
 }finally{quiet=Date.now()+700;if((await S.get('lock'))?.w===tab)await S.remove('lock')}}
 async function drop(id){const i=await S.get('a-'+id);if(!i||data.has(id)&&!data.get(id).parent)return;try{const it=(await miro.board.get({id:i}))[0];if(it)await miro.board.remove(it)}catch{}await S.remove('a-'+id)}
 const soon=(t=400)=>{clearTimeout(timer);timer=setTimeout(()=>lock(sync),t)};
 // человек перетащил карточку мышкой: узнаем колонку и место в ней. Miro после этого снимает выделение, поэтому смотрим только на место
 function moved(ev){if(Date.now()<quiet)return;for(const i of ev.items)hits.add(i.id);clearTimeout(wait);wait=setTimeout(()=>lock(settle),250)}
 async function settle(){const ids=hits;hits=new Set;const L=await lanes();if(!L)return;
  // сейчас рисует кто-то другой: это его движения, а не человека
  const l=await S.get('lock');if(l&&l.w!==tab&&Math.abs(Date.now()-l.t)<30000)return;
  if(Object.values(L).some(s=>ids.has(s.id)))soon();
  for(const[id]of kids('')){const a=await S.get('a-'+id);if(a)items.set(a,id)}
  const hit=[...ids].filter(i=>items.has(i)).map(id=>({id}));if(!hit.length)return;
  for(const[id]of kids('')){const v=await S.get('c-'+id);if(v)data.set(id,v)}
  const all=new Map((await miro.board.get({type:'app_card'})).map(i=>[i.id,i]));let any=false;
  for(const h of hit){const id=items.get(h.id),c=data.get(id),it=all.get(h.id);if(!c||!it||it.parentId)continue;any=true;const k=COLS.map(q=>q[0]).find(q=>Math.abs(it.x-L[q].x)<=(W+GAP)/2&&Math.abs(it.y-L[q].y)<=L[q].height/2+200);if(!k)continue;
   const o=kids('').filter(([i,q])=>i!==id&&(q.col||'now')===k),yOf=i=>{for(const[a,b]of items)if(b===i)return all.get(a)?.y??0;return 0},n=o.findIndex(([i])=>yOf(i)>it.y),at=n<0?o.length:n,v=j=>o[j][1].order||0;
   const same=(c.col||'now')===k&&kids('').filter(([,q])=>(q.col||'now')===k).findIndex(([i])=>i===id)===at;if(same)continue;
   await store.set(id,{...c,col:k,order:!o.length?0:at===0?v(0)-1:at===o.length?v(at-1)+1:(v(at-1)+v(at))/2})}
  if(any)soon()}
 store.watch({change(id,c){if(!c)lock(()=>drop(id)).then(()=>soon());else if(c.by===me)soon()}});
 return{place:()=>new Promise(r=>lock(async()=>{const n=await place();await sync();r(n)})),sync:()=>lock(sync),moved,lanes,
  cardOf:async item=>{if(items.has(item))return items.get(item);for(const[id]of kids(''))if(await S.get('a-'+id)===item)return id}}}
