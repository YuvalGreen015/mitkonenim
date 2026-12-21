/* ZEXA - שרת מתכוננים (Cloudflare Worker) גרסה 5. אל תעלו את הקובץ הזה ל-GitHub: יש בו מפתחות סודיים. */
const GROQ_KEY="PASTE-YOUR-NEW-GROQ-KEY-HERE";
const ALLOW="https://yuvalgreen015.github.io";
const VAPID_PUB="BIXWzX_B656QqCOvtgFJVp4E8oZKQBkxyCLqQR5tzV9dioUfur5Ebh0GIlhr2ZfTTF7VAHEblBmnJDqDLTTKb34";
const VAPID_JWK={"kty": "EC", "crv": "P-256", "x": "hdbNf8HrnpCoI6-2AUlWngTyhkpAGTHIIupBHm3NX10", "y": "ioUfur5Ebh0GIlhr2ZfTTF7VAHEblBmnJDqDLTTKb34", "d": "lgKVY0W14tpxtne_-9iniJ2_JCiLVXCQBcs0OlhWss0"};
const DEFAULT_MODELS=["llama-3.3-70b-versatile","openai/gpt-oss-20b","llama-3.1-8b-instant"];
const WORK_MS=26000;

export default{
 async fetch(req,env,ctx){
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
   const id=crypto.randomUUID();
   await env.KV.put("job:"+id,JSON.stringify({s:"work",t:Date.now()}),{expirationTtl:7200});
   ctx.waitUntil(work(env,id,ps,b.sub));
   return J({id});
  }
  return J({ok:true,name:"zexa",v:5});
 }
};

async function work(env,id,prompts,sub){
 let res;
 try{res=await generate(prompts)}catch(e){res={s:"error",why:String(e&&e.message||e).slice(0,300)}}
 try{await env.KV.put("job:"+id,JSON.stringify(res),{expirationTtl:7200})}catch(e){console.log("KV put failed",String(e))}
 console.log(JSON.stringify({job:id,state:res.s,cnt:res.cnt||0,why:res.why||""}));
 if(sub&&typeof sub.endpoint==="string"&&/^https:\/\//.test(sub.endpoint)){
  const p=await sendPush(sub.endpoint);
  console.log(JSON.stringify({job:id,push:p}));
  res.push=p;
  try{await env.KV.put("job:"+id,JSON.stringify(res),{expirationTtl:7200})}catch(e){}
 }else{
  console.log(JSON.stringify({job:id,push:"no subscription sent by the app"}));
 }
}

async function generate(prompts){
 if(!GROQ_KEY||/PASTE/.test(GROQ_KEY))throw new Error("לא הוכנס מפתח AI בשרת (שורה 2 בקוד השרת)");
 const end=Date.now()+WORK_MS,models=await getModels();
 const rs=await Promise.all(prompts.map(p=>ask(p,models,end)));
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
   const sc=id=>/llama-3\.3-70b/i.test(id)?-1:/70b|120b|405b|maverick|scout|kimi|qwen3-32b|gpt-oss/i.test(id)?0:/versatile|instant|llama|qwen/i.test(id)?1:2;
   ids.sort((a,b)=>sc(a)-sc(b));if(ids.length)return(_models=ids.slice(0,4));
  }
 }catch(e){}
 return DEFAULT_MODELS;
}

async function ask(prompt,models,end){
 const lim=9000,pr=prompt.length>lim+3000?prompt.slice(0,lim)+"\n(החומר נחתך)":prompt;
 let why="";
 for(const model of models){
  for(let t=0;t<4;t++){
   const left=end-Date.now();if(left<4000)return{why:why||"נגמר הזמן ליצירת המבחן"};
   let r;
   try{
    const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),Math.min(left,22000));
    r=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",signal:ac.signal,headers:{"content-type":"application/json",authorization:"Bearer "+GROQ_KEY},
     body:JSON.stringify(Object.assign({model,temperature:0.6,max_tokens:4000,messages:[{role:"system",content:"החזר JSON תקין בלבד, בלי הסברים ובלי גדרות קוד."},{role:"user",content:pr}]},/gpt-oss/.test(model)?{reasoning_effort:"low"}:{}))});
    clearTimeout(tm);
   }catch(e){why=model+" לא ענה בזמן";break}
   if(r.status===401||r.status===403)return{why:"מפתח ה-AI בשרת לא תקין (Invalid API Key). יש להחליף את המפתח בשורה 2 בקוד השרת"};
   if(r.status===429){
    why="מכסת ה-AI מלאה כרגע ("+model+")";
    const ra=Math.min(parseFloat(r.headers.get("retry-after"))||2,8);
    if(Date.now()+ra*1000+4000>end)break;
    await new Promise(z=>setTimeout(z,ra*1000));continue;
   }
   if(!r.ok){let s="";try{s=(await r.text()).replace(/\s+/g," ").slice(0,140)}catch(e){}why=model+" "+r.status+" "+s;break}
   let j;try{j=await r.json()}catch(e){why=model+" תשובה לא קריאה";break}
   const text=(j.choices&&j.choices[0]&&j.choices[0].message&&j.choices[0].message.content)||"";
   if(countQs(text))return{text};
   why=model+" החזיר תשובה בלי שאלות תקינות";break;
  }
 }
 return{why:why||"ה-AI לא ענה"};
}

function countQs(text){
 let v=null,s=String(text||"").replace(/```(?:json)?/gi,"").trim();
 try{v=JSON.parse(s)}catch(e){const a=s.indexOf("["),z=s.lastIndexOf("]");if(a>=0&&z>a){try{v=JSON.parse(s.slice(a,z+1))}catch(e2){}}}
 if(v&&!Array.isArray(v)){v=v.questions||v.qs||v.items||Object.values(v).find(Array.isArray)}
 if(!Array.isArray(v))return 0;
 return v.filter(x=>x&&x.q&&(x.type==="open"?x.model:Array.isArray(x.options)&&x.options.length>1)).length;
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
