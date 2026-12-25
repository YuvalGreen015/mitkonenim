/* ZEXA - שרת מתכוננים (Cloudflare Worker) גרסה 7.4. אל תעלו את הקובץ הזה ל-GitHub: יש בו מפתחות סודיים. */
let GROQ_KEY="PASTE-YOUR-NEW-GROQ-KEY-HERE";/* או: בלי לערוך קוד, ב-Cloudflare: Settings > Variables and Secrets > Add > שם GROQ_KEY והערך הוא המפתח */
const ALLOW="https://yuvalgreen015.github.io";
const VAPID_PUB="BIXWzX_B656QqCOvtgFJVp4E8oZKQBkxyCLqQR5tzV9dioUfur5Ebh0GIlhr2ZfTTF7VAHEblBmnJDqDLTTKb34";
const VAPID_JWK={"kty": "EC", "crv": "P-256", "x": "hdbNf8HrnpCoI6-2AUlWngTyhkpAGTHIIupBHm3NX10", "y": "ioUfur5Ebh0GIlhr2ZfTTF7VAHEblBmnJDqDLTTKb34", "d": "lgKVY0W14tpxtne_-9iniJ2_JCiLVXCQBcs0OlhWss0"};
const DEFAULT_MODELS=["llama-3.3-70b-versatile","openai/gpt-oss-20b","llama-3.1-8b-instant"];
const WORK_MS=26000;

export default{
 async fetch(req,env,ctx){
  if(env&&typeof env.GROQ_KEY==="string"&&env.GROQ_KEY.length>10)GROQ_KEY=env.GROQ_KEY.trim();
  const url=new URL(req.url),origin=req.headers.get("Origin")||"";
  const cors={"Access-Control-Allow-Origin":ALLOW,"Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"content-type","Access-Control-Max-Age":"86400","Vary":"Origin","Cache-Control":"no-store"};
  const J=(o,st)=>new Response(JSON.stringify(o),{status:st||200,headers:Object.assign({},cors,{"content-type":"application/json; charset=utf-8"})});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(origin&&origin!==ALLOW)return J({error:"origin"},403);
  const m=url.pathname.match(/^\/job\/([0-9a-fA-F-]{8,64})$/);
  if(req.method==="GET"&&m){
   if(!env.KV)return J({s:"error",why:"חסר חיבור אחסון KV לשרת"},500);
   const raw=await env.KV.get("job:"+m[1]);
   if(!raw)return J({s:"none"},404);
   const v=JSON.parse(raw);
   if(url.searchParams.get("lite")){delete v.texts}
   return J(v);
  }
  if(req.method==="POST"&&url.pathname==="/start"){
   if(origin!==ALLOW)return J({error:"origin"},403);
   if(!env.KV)return J({error:"חסר חיבור אחסון KV לשרת"},500);
   let b;try{const t=await req.text();if(t.length>400000)return J({error:"big"},413);b=JSON.parse(t)}catch(e){return J({error:"bad json"},400)}
   const ps=Array.isArray(b.prompts)?b.prompts.filter(x=>typeof x==="string"&&x.length>20&&x.length<40000).slice(0,6):[];
   if(!ps.length)return J({error:"no prompts"},400);
   if(typeof b.key==="string"&&/^gsk_[A-Za-z0-9]{20,}$/.test(b.key.trim()))GROQ_KEY=b.key.trim();/* מפתח מהאפליקציה של בעל האתר: נשמר רק בזיכרון, לא נשמר בשום מקום */
   const id=crypto.randomUUID();
   const total=Math.max(0,Math.min(100,(+b.n||0)+(+b.no||0)));
   await env.KV.put("job:"+id,JSON.stringify({s:"work",t:Date.now(),total,got:0}),{expirationTtl:7200});
   ctx.waitUntil(work(env,id,ps,b.sub,total));
   return J({id});
  }
  if(req.method==="GET"&&url.pathname==="/diag"){
   /* בדיקה לעין: פותחים את הכתובת הזאת בדפדפן. לא מציג שום מפתח */
   const o={v:7.4,kv:!!env.KV,key:(!GROQ_KEY||/PASTE/.test(GROQ_KEY))?"MISSING (line 2 not filled)":"set, "+GROQ_KEY.length+" chars, starts "+GROQ_KEY.slice(0,4)};
   if(o.key.startsWith("set")){
    try{const r=await fetch("https://api.groq.com/openai/v1/models",{headers:{authorization:"Bearer "+GROQ_KEY}});o.groqModels=r.status;
     if(r.ok){const j=await r.json();o.models=(j.data||[]).map(m=>m.id).slice(0,40)}else o.groqBody=(await r.text()).replace(/\s+/g," ").slice(0,160)}catch(e){o.groqModels="fetch failed: "+String(e&&e.message||e).slice(0,100)}
    for(const m of (await getModels()).slice(0,3)){
     try{const r=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+GROQ_KEY},body:JSON.stringify(Object.assign({model:m,max_tokens:200,messages:[{role:"user",content:"החזר JSON בלבד: [{\"ok\":true}]"}]},/gpt-oss/.test(m)?{reasoning_effort:"low"}:{}))});
      const t=await r.text();(o.chat=o.chat||{})[m]=r.status+" "+t.replace(/\s+/g," ").slice(0,110)}catch(e){(o.chat=o.chat||{})[m]="fetch failed"}}
   }
   return J(o);
  }
  if(req.method==="POST"&&url.pathname==="/ai"){
   if(origin!==ALLOW)return J({error:"origin"},403);
   if(!GROQ_KEY||/PASTE/.test(GROQ_KEY))return J({error:"no key"},500);
   let b;try{const t=await req.text();if(t.length>120000)return J({error:"big"},413);b=JSON.parse(t)}catch(e){return J({error:"bad json"},400)}
   if(typeof b.prompt!=="string"||b.prompt.length<2)return J({error:"no prompt"},400);
   if(b.files&&b.files.length)return J({error:"files not supported"},400);
   const r=await ask(b.prompt,await getModels(),Date.now()+WORK_MS,true);
   if(r.text)return J({text:r.text});
   return J({error:r.why||"no answer"},/מכסת/.test(r.why||"")?429:502);
  }
  if(req.method==="POST"&&url.pathname==="/exams"){
   if(origin!==ALLOW)return J({error:"origin"},403);
   if(!env.KV)return J({error:"חסר חיבור אחסון KV לשרת"},500);
   let b;try{const t=await req.text();if(t.length>60000)return J({error:"big"},413);b=JSON.parse(t)}catch(e){return J({error:"bad json"},400)}
   const ep=b&&b.sub&&b.sub.endpoint;
   if(typeof ep!=="string"||!/^https:\/\//.test(ep))return J({error:"no subscription"},400);
   const exams=(Array.isArray(b.exams)?b.exams:[]).filter(e=>e&&typeof e.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&typeof e.subject==="string").slice(0,60).map(e=>({id:String(e.id||e.date+e.subject).slice(0,40),subject:e.subject.slice(0,60),date:e.date,kind:String(e.kind||"מבחן").slice(0,30)}));
   const h=await sha(ep),key="ex:"+h;
   let old=null;try{const r=await env.KV.get(key);if(r)old=JSON.parse(r)}catch(e){}
   const tz=/^[A-Za-z_]+\/[A-Za-z_\/+-]+$/.test(b.tz||"")?b.tz:"Asia/Jerusalem";
   await env.KV.put(key,JSON.stringify({endpoint:ep,exams,tz,sent:(old&&old.sent)||{},t:Date.now()}),{expirationTtl:60*86400});
   let tp=null;
   if(b.test){
    await env.KV.put("pend:"+h,JSON.stringify([{tag:"test-"+Date.now(),body:"בדיקה: ההתראות מהשרת עובדות ✅"}]),{expirationTtl:3600});
    tp=await sendPush(ep);console.log(JSON.stringify({test:h.slice(0,8),push:tp}));
    if(!(tp.st>=200&&tp.st<300))await env.KV.delete("pend:"+h);
   }else ctx.waitUntil(runReminders(env,0,key));
   return J({ok:true,n:exams.length,h,push:tp});
  }
  if(req.method==="GET"&&url.pathname==="/pending"){
   const h=url.searchParams.get("h")||"";
   if(!/^[0-9a-f]{64}$/.test(h)||!env.KV)return J({msgs:[]});
   const raw=await env.KV.get("pend:"+h);
   if(!raw)return J({msgs:[]});
   await env.KV.delete("pend:"+h);
   let msgs=[];try{msgs=JSON.parse(raw)}catch(e){}
   return J({msgs});
  }
  return J({ok:true,name:"zexa",v:7.4});
 },
 async scheduled(event,env,ctx){if(env&&typeof env.GROQ_KEY==="string"&&env.GROQ_KEY.length>10)GROQ_KEY=env.GROQ_KEY.trim();ctx.waitUntil(runReminders(env))}
};

const REM=[7,6,5,1,0];
async function sha(s){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return [...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,"0")).join("")}
function localNow(tz,now){
 let p;try{p=new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(now)}catch(e){p=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(now)}
 const g=t=>+p.find(x=>x.type===t).value;
 return{y:g("year"),m:g("month"),d:g("day"),h:g("hour")%24};
}
function daysBetween(ln,date){const[a,b,c]=date.split("-").map(Number);return Math.round((Date.UTC(a,b-1,c)-Date.UTC(ln.y,ln.m-1,ln.d))/864e5)}
function exMsg(e,n){const k=e.kind||"מבחן",sb=e.subject;return n<=0?"היום יש לך "+k+" ב"+sb+". בהצלחה! 💪":n==1?"מחר יש לך "+k+" ב"+sb+". כדאי לחזור על החומר 📚":(n==7?"עוד שבוע":"עוד "+n+" ימים")+" ל"+k+" ⏳ ב"+sb+"! זה הזמן לפתוח את החומר ולהתחיל להתכונן"}
/* רץ כל שעה (Cron Trigger). שולח תזכורת פעם אחת לכל מבחן ויום. */
async function runReminders(env,nowMs,only){
 const now=new Date(nowMs||Date.now());let cursor,sentCount=0;
 do{
  const l=only?{keys:[{name:only}],list_complete:true}:await env.KV.list({prefix:"ex:",cursor});cursor=l.list_complete?null:l.cursor;
  for(const k of l.keys){
   try{
    const raw=await env.KV.get(k.name);if(!raw)continue;const rec=JSON.parse(raw),ln=localNow(rec.tz||"Asia/Jerusalem",now);
    rec.sent=rec.sent||{};const msgs=[];
    for(const e of rec.exams||[]){
     const n=daysBetween(ln,e.date);
     if(REM.indexOf(n)<0)continue;
     if(ln.h<8)continue;
     const tag=e.id+"-"+n;if(rec.sent[tag])continue;
     msgs.push({tag:"exam-"+tag,body:exMsg(e,n)});rec.sent[tag]=1;
    }
    for(const t of Object.keys(rec.sent)){const d=t.split("-");const nn=+d[d.length-1];if(!(nn>=0&&nn<=7))delete rec.sent[t]}
    if(!msgs.length)continue;
    const h=k.name.slice(3);
    await env.KV.put("pend:"+h,JSON.stringify(msgs),{expirationTtl:3*86400});
    const p=await sendPush(rec.endpoint);
    console.log(JSON.stringify({exams:h.slice(0,8),n:msgs.length,push:p}));
    if(p.gone){await env.KV.delete(k.name);await env.KV.delete("pend:"+h);continue}
    if(p.st>=200&&p.st<300){await env.KV.put(k.name,JSON.stringify(rec),{expirationTtl:60*86400});sentCount++}
    else await env.KV.delete("pend:"+h);
   }catch(e){console.log("reminder error",String(e&&e.message||e))}
  }
 }while(cursor);
 return sentCount;
}

async function work(env,id,prompts,sub,total){
 let res;
 const onP=null;/* בלי כתיבות התקדמות: ל-KV מותרת כתיבה אחת בשנייה לאותו מפתח, וכתיבות מקבילות יכלו לאבד את התוצאה הסופית */
 try{res=await generate(prompts,onP)}catch(e){res={s:"error",why:String(e&&e.message||e).slice(0,300)}}
 for(let t=0;t<4;t++){try{await env.KV.put("job:"+id,JSON.stringify(res),{expirationTtl:7200});break}catch(e){console.log("KV put failed",String(e));await new Promise(z=>setTimeout(z,1100))}}
 console.log(JSON.stringify({job:id,state:res.s,cnt:res.cnt||0,why:res.why||""}));
 if(sub&&typeof sub.endpoint==="string"&&/^https:\/\//.test(sub.endpoint)){
  /* ההודעה נשמרת גם לפי המכשיר (לא רק לפי המבחן), כך שההתראה מגיעה בכל פעם גם אם האפליקציה לא זוכרת כלום */
  try{
   const h=await sha(sub.endpoint),body=res.s==="done"&&res.cnt?"המבחן שלך מוכן ✅ ("+res.cnt+" שאלות). לחץ כדי להתחיל.":"לא הצלחתי ליצור את המבחן ("+String(res.why||"סיבה לא ידועה").slice(0,110)+"). פתח את האפליקציה, היא תיצור אותו.";
   let cur=[];try{const r0=await env.KV.get("pend:"+h);if(r0)cur=JSON.parse(r0)}catch(e){}
   cur.push({tag:"test-"+id,body});await env.KV.put("pend:"+h,JSON.stringify(cur.slice(-5)),{expirationTtl:86400});
  }catch(e){console.log("pend failed",String(e))}
  const p=await sendPush(sub.endpoint);
  console.log(JSON.stringify({job:id,push:p}));
  res.push=p;
  try{await env.KV.put("job:"+id,JSON.stringify(res),{expirationTtl:7200})}catch(e){}
 }else{
  console.log(JSON.stringify({job:id,push:"no subscription sent by the app"}));
 }
}

async function generate(prompts,onP){
 if(!GROQ_KEY||/PASTE/.test(GROQ_KEY))throw new Error("לא הוכנס מפתח AI בשרת (שורה 2 בקוד השרת)");
 const end=Date.now()+WORK_MS,models=await getModels();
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
   if(r.status===401||r.status===403)return{why:"מפתח ה-AI בשרת לא תקין (Invalid API Key). יש להחליף את המפתח בשורה 2 בקוד השרת"};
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

let _vk=null;
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const enc=s=>b64u(new TextEncoder().encode(s));
/* שולח Web Push בלי מטען (VAPID). מחזיר {st,host,...} כדי שאפשר יהיה לראות בדיוק מה שירות ההתראות ענה. לא מגדירים Content-Length ידנית. */
async function sendPush(endpoint){
 const host=new URL(endpoint).host,out={host,t:Date.now()};
 try{
  if(!_vk)_vk=await crypto.subtle.importKey("jwk",VAPID_JWK,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
  const h=enc(JSON.stringify({typ:"JWT",alg:"ES256"})),p=enc(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+12*3600,sub:ALLOW}));
  const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},_vk,new TextEncoder().encode(h+"."+p));
  const headers={Authorization:"vapid t="+h+"."+p+"."+b64u(sig)+", k="+VAPID_PUB,TTL:"86400",Urgency:"high"};
  for(let t=0;t<3;t++){
   let r;
   try{r=await fetch(endpoint,{method:"POST",headers})}
   catch(e){out.st=0;out.err=String(e&&e.message||e).slice(0,120);await new Promise(z=>setTimeout(z,1000*(t+1)));continue}
   out.st=r.status;delete out.err;
   if(r.status>=200&&r.status<300)return out;
   try{out.body=(await r.text()).replace(/\s+/g," ").slice(0,160)}catch(e){}
   if(r.status===404||r.status===410){out.gone=true;return out}
   if(r.status===429||r.status>=500){const ra=Math.min(parseFloat(r.headers.get("retry-after"))||1.5,5);await new Promise(z=>setTimeout(z,ra*1000));continue}
   return out;
  }
 }catch(e){out.st=out.st||0;out.err=String(e&&e.message||e).slice(0,120)}
 return out;
}

