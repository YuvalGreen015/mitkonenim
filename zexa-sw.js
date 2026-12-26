/* מתכוננים - Service Worker: התראות (המבחן מוכן / מחר יש מבחן). לא שומר קבצים בזיכרון, כדי שעדכונים תמיד יופיעו. */
self.addEventListener('install',function(){self.skipWaiting()});/* v4.85.5 */
self.addEventListener('fetch',function(e){/* נדרש כדי שכרום יציע התקנה; לא משנה את הטעינה */});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
function readKey(key,dflt){return new Promise(function(res){try{var r=indexedDB.open('mitkonenim',2);r.onupgradeneeded=function(){var d=r.result;if(!d.objectStoreNames.contains('photos'))d.createObjectStore('photos');if(!d.objectStoreNames.contains('rem'))d.createObjectStore('rem')};r.onsuccess=function(){try{var q=r.result.transaction('rem','readonly').objectStore('rem').get(key);q.onsuccess=function(){res(q.result||dflt)};q.onerror=function(){res(dflt)}}catch(e){res(dflt)}};r.onerror=function(){res(dflt)}}catch(e){res(dflt)}})}
function readList(){return readKey('list',[])}
function daysTo(d){var a=new Date(d+'T00:00:00'),n=new Date();n.setHours(0,0,0,0);return Math.round((a-n)/864e5)}
var REM=[7,6,5,1,0];
function msg(e,n){var k=e.kind||'מבחן',sb=e.subject;return n<=0?'היום יש לך '+k+' ב'+sb+'. בהצלחה! 💪':n==1?'מחר יש לך '+k+' ב'+sb+'. כדאי לחזור על החומר 📚':'עוד '+(n==7?'שבוע':n+' ימים')+' ל'+k+' ⏳ ב'+sb+'! זה הזמן לפתוח את החומר ולהתחיל להתכונן'}
function writeKey(key,val){return new Promise(function(res){try{var r=indexedDB.open('mitkonenim',2);r.onsuccess=function(){try{var t=r.result.transaction('rem','readwrite');t.objectStore('rem').put(val,key);t.oncomplete=function(){res()};t.onerror=function(){res()}}catch(e){res()}};r.onerror=function(){res()}}catch(e){res()}})}
async function remind(){
 var list=await readList(),shown=await self.registration.getNotifications(),sent=await readKey('sent',{}),dirty=false;
 for(var i=0;i<list.length;i++){var e=list[i],n=daysTo(e.date);if(REM.indexOf(n)<0)continue;
  var tag='exam-'+e.id+'-'+n;if(sent[tag]||shown.some(function(x){return x.tag===tag}))continue;
  await self.registration.showNotification('מתכוננים',{body:msg(e,n),tag:tag,lang:'he',dir:'rtl'});sent[tag]=1;dirty=true}
 if(dirty){var k=Object.keys(sent);if(k.length>60)k.slice(0,k.length-60).forEach(function(x){delete sent[x]});await writeKey('sent',sent)}
}
self.addEventListener('periodicsync',function(e){if(e.tag==='exam-remind')e.waitUntil(remind())});
self.addEventListener('message',function(e){if(e.data==='remind')e.waitUntil(remind())});
self.addEventListener('notificationclick',function(e){e.notification.close();
 e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(cs){for(var i=0;i<cs.length;i++){if('focus' in cs[i])return cs[i].focus()}return self.clients.openWindow('./mitkonenim.html')}))});

/* תזכורות מבחנים מהשרת: השרת שולח push בלי תוכן ושומר את ההודעות; כאן שואלים אותו מה ממתין ומציגים */
async function pendingExams(){
 try{
  var z=await readKey('zexa',null);if(!z||!z.base)return 0;
  var sub=await self.registration.pushManager.getSubscription();if(!sub)return 0;
  var d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sub.endpoint));
  var h=Array.prototype.map.call(new Uint8Array(d),function(x){return ('0'+x.toString(16)).slice(-2)}).join('');
  var ac=new AbortController(),tm=setTimeout(function(){ac.abort()},6000);
  var r=await fetch(z.base+'/pending?h='+h,{signal:ac.signal,cache:'no-store'});clearTimeout(tm);
  var v=await r.json(),m=(v&&v.msgs)||[];
  for(var i=0;i<m.length;i++){
   try{await self.registration.showNotification('מתכוננים',{body:m[i].body,tag:m[i].tag,lang:'he',dir:'rtl',renotify:true})}
   catch(x){try{await self.registration.showNotification('מתכוננים',{body:m[i].body})}catch(y){}}
  }
  return m.length;
 }catch(x){return 0}
}
/* התראה מהשרת (ZEXA): המבחן מוכן. גרסה 4.85.0: אם השרת שלח את הטקסט בתוך ההתראה משתמשים בו; אחרת שואלים את השרת כמה פעמים (גם בקליטה חלשה) לפני שמוותרים */
function sleep(ms){return new Promise(function(r){setTimeout(r,ms)})}
async function jobBody(jb){
 var end=Date.now()+10000;
 for(var t=0;t<5&&Date.now()<end;t++){
  try{var ac=new AbortController(),tm=setTimeout(function(){ac.abort()},3500+t*2500);
   var r=await fetch(jb.base+'/job/'+jb.id+'?lite=1',{signal:ac.signal,cache:'no-store'});clearTimeout(tm);var v=await r.json();
   var c=(v.qs&&v.qs.length)||v.cnt||0;if(v.s==='done'&&c)return 'המבחן שלך מוכן ✅ ('+c+' שאלות). לחץ כדי להתחיל.';
   if(v.s==='error')return 'לא הצלחתי ליצור את המבחן ('+String(v.why||'סיבה לא ידועה').slice(0,110)+'). פתח את האפליקציה, היא תיצור אותו.';
  }catch(x){}
  await sleep(1200+t*600);
 }
 return '';
}
/* מציג התראה תמיד: קודם עם כל האפשרויות, ואם זה נכשל, בגרסה מינימלית (כרום דורש שתוצג התראה על כל push) */
async function showNote(body){
 try{await self.registration.showNotification('מתכוננים',{body:body,tag:'test-ready',lang:'he',dir:'rtl',renotify:true});return true}catch(x){}
 try{await self.registration.showNotification('מתכוננים',{body:body});return true}catch(y){}
 return false;
}
var FALLBACK='יש עדכון על המבחן שלך. לחץ כדי לפתוח ולראות אם הוא מוכן.';
self.addEventListener('push',function(e){e.waitUntil((async function(){
 var body='',shown=false;
 try{
  var main=(async function(){
   var b='';
   try{if(await pendingExams())return 'EXAMS'}catch(x){}
   try{if(e.data){var d=null;try{d=e.data.json()}catch(x){var tx=e.data.text();if(tx)d={body:tx}}
    if(d){if(d.body)b=String(d.body);else if(d.s==='done'&&d.n)b='המבחן שלך מוכן ✅ ('+d.n+' שאלות). לחץ כדי להתחיל.';else if(d.s==='error')b='לא הצלחתי ליצור את המבחן ('+String(d.why||'סיבה לא ידועה').slice(0,110)+'). פתח את האפליקציה, היא תיצור אותו.'}}}catch(x){}
   if(!b){try{var jb=await readKey('job',null);if(jb&&jb.base&&jb.id)b=await jobBody(jb)}catch(x){}}
   return b;
  })();
  body=await Promise.race([main,new Promise(function(r){setTimeout(function(){r('')},12000)})]);
 }catch(x){}
 if(body==='EXAMS')return;
 shown=await showNote(body||FALLBACK);
 if(!shown){try{await self.registration.showNotification('מתכוננים')}catch(z){}}
})())});

/* ===== שרת מקומי בתוך האפליקציה (v4.88): יוצר את המבחן גם כשהאפליקציה סגורה, בלי Cloudflare. הדף מדבר איתו כמו עם השרת האמיתי ===== */
function lzEngine(GROQ_KEY){
var DEFAULT_MODELS=["llama-3.3-70b-versatile","openai/gpt-oss-20b","llama-3.1-8b-instant"],LZ_MS=200000;
async function generate(prompts,onP){
 if(!GROQ_KEY||/PASTE/.test(GROQ_KEY))throw new Error("אין מפתח AI");
 const end=Date.now()+LZ_MS,models=await getModels();
 let got=0;
 const rs=new Array(prompts.length);let nx=0;/* רק 3 בקשות במקביל: המכסה החינמית של Groq היא קטנה (טוקנים לדקה) ובקשות רבות במקביל נדחות */
 const lane=async()=>{while(nx<prompts.length){const i=nx++;const r=await ask(prompts[i],models,end);rs[i]=r;if(r.text&&onP){got+=countQs(r.text);await onP(got)}}};
 await Promise.all([lane(),lane(),lane()]);
 const texts=[],errs=[];let cnt=0;
 for(const r of rs){if(r.text){const c=countQs(r.text);if(c){texts.push(r.text);cnt+=c}else errs.push("ה-AI החזיר תשובה בלי שאלות תקינות")}else errs.push(r.why||"שגיאה לא ידועה")}
 if(!cnt)return{s:"error",why:errs[0]||"ה-AI לא החזיר שאלות"};
 return{s:"done",cnt,texts,t:Date.now()};
}

let _models=null;
async function getModels(){
 if(_models)return _models;
 try{
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),4000);
  const r=await fetch("https://api.groq.com/openai/v1/models",{headers:{authorization:"Bearer "+GROQ_KEY},signal:ac.signal});clearTimeout(tm);
  if(r.ok){const j=await r.json();
   const ids=(j.data||[]).filter(m=>m.active!==false).map(m=>m.id).filter(id=>!/whisper|guard|tts|playai|orpheus|embed|distil|compound|safeguard|vision|prompt/i.test(id));
   const sc=id=>/qwen/i.test(id)?3:/llama-3\.3-70b/i.test(id)?-1:/70b|120b|405b|maverick|scout|kimi|gpt-oss/i.test(id)?0:/versatile|instant|llama/i.test(id)?1:2;
   ids.sort((a,b)=>sc(a)-sc(b));if(ids.length)return(_models=ids.slice(0,4));
  }
 }catch(e){}
 return DEFAULT_MODELS;
}

async function ask(prompt,models,end,raw){
 const lim=raw?30000:9000,pr=prompt.length>lim+3000?prompt.slice(0,lim)+"\n(החומר נחתך)":prompt;
 let why="";
 for(const model of models){
  for(let t=0;t<4;t++){
   const left=end-Date.now();if(left<4000)return{why:why||"נגמר הזמן ליצירת המבחן"};
   let r;
   try{
    const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),Math.min(left,22000));
    r=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",signal:ac.signal,headers:{"content-type":"application/json",authorization:"Bearer "+GROQ_KEY},
     body:JSON.stringify(Object.assign({model,temperature:0.6,max_tokens:5000,messages:[{role:"system",content:"החזר JSON תקין בלבד, בלי הסברים ובלי גדרות קוד."},{role:"user",content:pr}]},/gpt-oss/.test(model)?{reasoning_effort:"low"}:{}))});
    clearTimeout(tm);
   }catch(e){why=model+" לא ענה בזמן";break}
   if(r.status===401||r.status===403)return{why:"מפתח ה-AI לא תקין (Invalid API Key). צריך מפתח חדש מ-groq.com"};
   if(r.status===429){
    why="מכסת ה-AI מלאה כרגע ("+model+")";
    if(models.indexOf(model)<models.length-1)break;/* יש מודל אחר עם מכסה משלו: עוברים אליו מיד */
    const ra=Math.min(parseFloat(r.headers.get("retry-after"))||2,8);
    if(Date.now()+ra*1000+4000>end)break;
    await new Promise(z=>setTimeout(z,ra*1000));continue;
   }
   if(!r.ok){let s="";try{s=(await r.text()).replace(/\s+/g," ").slice(0,140)}catch(e){}why=model+" "+r.status+" "+s;break}
   let j;try{j=await r.json()}catch(e){why=model+" תשובה לא קריאה";break}
   const text=(j.choices&&j.choices[0]&&j.choices[0].message&&j.choices[0].message.content)||"";
   if(raw?text.trim():countQs(text))return{text};
   if(!raw&&/&(quot|#34|#x22);/i.test(text)){const dc=text.replace(/&quot;|&#34;|&#x22;/gi,'"').replace(/&amp;/g,"&");if(countQs(dc))return{text:dc};const fd=repairJson(dc);if(fd&&countQs(fd))return{text:fd}}/* gpt-oss לפעמים כותב &quot; במקום גרשיים */
   if(!raw){const fx=repairJson(text);if(fx&&countQs(fx))return{text:fx}}/* תשובה שנחתכה באמצע: שומרים את השאלות השלמות */
   why=model+" החזיר תשובה בלי שאלות תקינות";break;
  }
 }
 return{why:why||"ה-AI לא ענה"};
}

/* אם ה-AI נחתך באמצע, מחזיר מערך של כל האובייקטים השלמים שהספיק לכתוב */
function repairJson(text){
 const s=String(text||"").replace(/```(?:json)?/gi,""),a=s.indexOf("[");if(a<0)return "";
 const out=[];let d=0,q=false,esc=false,st=-1;
 for(let i=a+1;i<s.length;i++){const c=s[i];
  if(q){if(esc)esc=false;else if(c==="\\")esc=true;else if(c==='"')q=false;continue}
  if(c==='"'){q=true;continue}
  if(c==="{"){if(d===0)st=i;d++}
  else if(c==="}"){d--;if(d===0&&st>=0){out.push(s.slice(st,i+1));st=-1}}
 }
 return out.length?"["+out.join(",")+"]":"";
}
function countQs(text){
 let v=null,s=String(text||"").replace(/```(?:json)?/gi,"").trim();
 try{v=JSON.parse(s)}catch(e){const a=s.indexOf("["),z=s.lastIndexOf("]");if(a>=0&&z>a){try{v=JSON.parse(s.slice(a,z+1))}catch(e2){}}}
 if(v&&!Array.isArray(v)){v=v.questions||v.qs||v.items||Object.values(v).find(Array.isArray)}
 if(!Array.isArray(v))return 0;
 return v.filter(x=>{
  if(!x||!(x.q||x.question))return false;
  if(x.type==="open")return !!(x.model||x.expected||x.answer);
  const o=x.options||x.choices;if(!Array.isArray(o)||o.length<2)return false;
  let a=x.answer!=null?x.answer:(x.correct!=null?x.correct:x.correct_answer);
  if(typeof a==="number")return a>=0&&a<o.length;
  if(typeof a==="string"){const t=a.trim();if(/^\d+$/.test(t))return +t<o.length;if(t.length<=2&&("אבגד".indexOf(t[0])>=0||"abcd".indexOf(t[0].toLowerCase())>=0))return true;return o.some(z=>String(z&&z.text||z).trim()===t)}
  return false}).length;
}

return {generate:generate};
}
var LJ={};
function lzJson(o,st){return new Response(JSON.stringify(o),{status:st||200,headers:{'content-type':'application/json','cache-control':'no-store'}})}
async function lzRun(id,b){
 var res;
 try{
  var key=String(b.key||'').trim();
  if(!/^gsk_[A-Za-z0-9]{20,}$/.test(key))throw new Error('אין מפתח AI תקין');
  var ps=Array.isArray(b.prompts)?b.prompts.filter(function(x){return typeof x==='string'&&x.length>20&&x.length<40000}).slice(0,6):[];
  if(!ps.length)throw new Error('אין שאלות לשלוח');
  var need=+b.need||0,rounds=[ps].concat(Array.isArray(b.more)?b.more.slice(0,2):[]),texts=[],cnt=0,why='',t0=Date.now();
  for(var ri=0;ri<rounds.length;ri++){
   var pr=(rounds[ri]||[]).filter(function(x){return typeof x==='string'&&x.length>20&&x.length<40000}).slice(0,6);if(!pr.length)continue;
   var rr=await lzEngine(key).generate(pr);
   if(rr.s==='done'){texts=texts.concat(rr.texts);cnt+=rr.cnt}else why=rr.why||why;
   if(why&&/Invalid API|מפתח/.test(why))break;
   if(cnt>=need*1.15||Date.now()-t0>120000)break;
   LJ[id]={s:'work',got:cnt,total:need};
  }
  res=cnt?{s:'done',cnt:cnt,texts:texts,t:Date.now()}:{s:'error',why:why||'ה-AI לא החזיר שאלות'};
 }catch(x){res={s:'error',why:String(x&&x.message||x).slice(0,200)}}
 LJ[id]=res;await writeKey('ljob:'+id,res);
 try{
  var cs=await self.clients.matchAll({type:'window',includeUncontrolled:true}),vis=cs.some(function(c){return c.visibilityState==='visible'});
  if(!vis)await showNote(res.s==='done'?'המבחן שלך מוכן ✅ ('+res.cnt+' שאלות). לחץ כדי להתחיל.':'לא הצלחתי ליצור את המבחן ('+String(res.why||'').slice(0,110)+'). פתח את האפליקציה ונסה שוב.');
 }catch(x){}
}
self.addEventListener('fetch',function(e){
 var u;try{u=new URL(e.request.url)}catch(x){return}
 if(u.origin!==self.location.origin||u.pathname.indexOf('/__zx/')!==0)return;
 var done,wp=new Promise(function(r){done=r});e.waitUntil(wp);
 e.respondWith((async function(){
  try{
   var p=u.pathname.slice(u.pathname.indexOf('/__zx/')+6);
   if(p==='start'&&e.request.method==='POST'){
    var b=await e.request.json(),id=(self.crypto&&crypto.randomUUID)?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2);
    LJ[id]={s:'work'};await writeKey('ljob:'+id,LJ[id]);
    lzRun(id,b).then(done,done);return lzJson({id:id});
   }
   done();
   if(p.indexOf('job/')===0){var jid=p.slice(4).split('?')[0],v=LJ[jid]||await readKey('ljob:'+jid,null);return v?lzJson(v):lzJson({error:'nf'},404)}
   if(p==='exams'||p==='pending')return lzJson({ok:true,msgs:[]});
   return lzJson({error:'nf'},404);
  }catch(x){done();return lzJson({error:String(x&&x.message||x)},500)}
 })());
});
