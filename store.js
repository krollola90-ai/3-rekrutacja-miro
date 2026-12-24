// Хранилище карточек внутри доски Miro. Каждая карточка лежит отдельной записью,
// чтобы правки троих не затирали друг друга. Список карточек у каждого человека свой.
async function makeStore(miro){
 const S=miro.board.storage.collection('cards'),me=(await miro.board.getUserInfo()).id;
 const data=new Map,seenP=new Set,seenC=new Set,mine=new Set,subs=[];let ready=false,t,chain=Promise.resolve();
 const tell=(id,c)=>{for(const s of subs)s.change?.(id,c);clearTimeout(t);t=setTimeout(()=>{if(ready)for(const s of subs)s.all?.(data)},15)};
 const put=(id,v)=>{const was=data.get(id);if(JSON.stringify(was)===JSON.stringify(v))return;v?data.set(id,v):data.delete(id);tell(id,v||null)};
 const step=f=>chain=chain.then(f,f);
 // дописывает в список недостающее и ничего оттуда не выкидывает
 const join=(key,want)=>step(async()=>{const a=await S.get(key)||[],b=[...new Set([...a,...want])];if(b.length!==a.length)await S.set(key,b)});
 async function card(id){if(seenC.has(id))return;seenC.add(id);const v=await S.get('c-'+id);if(v&&!data.has(id))put(id,v);await S.onValue('c-'+id,v=>put(id,v))}
 async function person(u){if(seenP.has(u))return;seenP.add(u);await Promise.all((await S.get('i-'+u)||[]).map(card));
  await S.onValue('i-'+u,l=>{l=l||[];l.forEach(card);if(u===me&&[...mine].some(i=>!l.includes(i)))join('i-'+me,mine)})}
 await join('people',[me]);await Promise.all((await S.get('people')||[]).map(person));
 await S.onValue('people',l=>{l=l||[];l.forEach(person);if(!l.includes(me))join('people',[me])});
 ready=true;
 return{me,S,data,watch(s){subs.push(s);s.all?.(data)},
  async set(id,x){const v={...x,by:me};await S.set('c-'+id,v);put(id,v);if(!seenC.has(id)){mine.add(id);await join('i-'+me,[id]);await card(id)}},
  async del(id){await S.remove('c-'+id);put(id,undefined)}}}
