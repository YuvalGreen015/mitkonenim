/* ZEXA server (Cloudflare Worker): יוצר מבחנים עם AI גם כשהאפליקציה סגורה, ושולח התראה לטלפון. */
const GROQ_KEY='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';
const VAPID_PUBLIC='BLoRSjf4VrdH2XOES90j6BcZ5Cz06Bz__poc7P0zBHCgihn-3oOGk-RHh2B-C8yoHxhJDeYlfwPJvRWv8RRATEg';
const VAPID_JWK={"kty": "EC", "crv": "P-256", "x": "uhFKN_hWt0fZc4RL3SPoFxnkLPToHP_-mhzs_TMEcKA", "y": "ihn-3oOGk-RHh2B-C8yoHxhJDeYlfwPJvRWv8RRATEg", "d": "BIdS5OZyis0l287VU-iJ-o61cwjmQb57dNbIfnncc1o"};
const ALLOW='https://yuvalgreen015.github.io';
const MODELS=['llama-3.3-70b-versatile','openai/gpt-oss-20b','llama-3.1-8b-instant'];
const SYS='החזר JSON תקין בלבד, בלי הסברים ובלי גדרות קוד.';
const PUSH_HOSTS=/(^|\.)(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const enc=s=>b64u(new TextEncoder().encode(s));
const cors=()=>({'access-control-allow-origin':ALLOW,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type','access-control-max-age':'86400','vary':'origin'});
const json=(o,s)=>new Response(JSON.stringify(o),{status:s||200,headers:Object.assign({'content-type':'application/json'},cors())});
export default{
 async fetch(req,env,ctx){
  const u=new URL(req.url);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors()});
  if(req.method==='GET'&&u.pathname==='/')return new Response('ZEXA server OK',{headers:{'content-type':'text/plain'}});
  if((req.headers.get('origin')||'')!==ALLOW)return json({error:'forbidden'},403);
  if(req.method==='POST'&&u.pathname==='/start'){
   let b;try{b=await req.json()}catch(e){return json({error:'bad json'},400)}
   const P=Array.isArray(b.prompts)?b.prompts.filter(p=>typeof p==='string'&&p.length>20&&p.length<30000).slice(0,8):[];
   if(!P.length)return json({error:'no prompts'},400);
   let sub=null;
   try{if(b.sub&&typeof b.sub.endpoint==='string'){const h=new URL(b.sub.endpoint);if(h.protocol==='https:'&&PUSH_HOSTS.test(h.hostname))sub={endpoint:b.sub.endpoint}}}catch(e){}
   const id=crypto.randomUUID();
   await env.KV.put('j:'+id,JSON.stringify({s:'working'}),{expirationTtl:86400});
   ctx.waitUntil(run(id,P,sub,env));
   return json({id});
  }
  const m=u.pathname.match(/^\/job\/([0-9a-f-]{36})$/);
  if(req.method==='GET'&&m){
   const v=await env.KV.get('j:'+m[1]);
   return v?new Response(v,{headers:Object.assign({'content-type':'application/json'},cors())}):json({error:'not found'},404);
  }
  return json({error:'not found'},404);
 }
};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function run(id,prompts,sub,env){
 const deadline=Date.now()+25000,info={why:''};
 let texts=[];
 try{texts=(await Promise.all(prompts.map((p,i)=>sleep(i*600).then(()=>ask(p,deadline,info))))).filter(Boolean)}catch(e){info.why='crash '+String(e&&e.message||e).slice(0,80)}
 await env.KV.put('j:'+id,JSON.stringify({s:texts.length?'done':'error',texts,why:texts.length?'':info.why}),{expirationTtl:86400});
 if(sub&&texts.length){try{await push(sub)}catch(e){}}
}
async function ask(prompt,deadline,info){info=info||{};
 const text=prompt.length>12000?prompt.slice(0,9000)+'\n(החומר נחתך)':prompt;
 for(const model of MODELS){
  for(let tr=0;tr<2;tr++){
  if(Date.now()>deadline-2000)break;
  try{
   const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',signal:AbortSignal.timeout(Math.max(3000,deadline-Date.now())),headers:{'content-type':'application/json',authorization:'Bearer '+GROQ_KEY},
    body:JSON.stringify(Object.assign({model,temperature:.6,max_tokens:4000,messages:[{role:'system',content:SYS},{role:'user',content:text}]},/gpt-oss/.test(model)?{reasoning_effort:'low'}:{}))});
   if(!r.ok){let bt='';try{bt=(await r.text()).slice(0,90)}catch(e2){}info.why=model+' '+r.status+' '+bt;
    if(r.status==429&&tr==0){const ra=Math.min(4000,Math.max(800,(parseFloat(r.headers.get('retry-after'))||1.5)*1000));if(Date.now()+ra<deadline-3000){await sleep(ra);continue}}
    break}
   const j=await r.json();const t=(j.choices&&j.choices[0]&&j.choices[0].message&&j.choices[0].message.content)||'';
   if(t.trim().length>20)return t;
   break;
  }catch(e){info.why=model+' '+String(e&&e.message||e).slice(0,60);break}
  }
 }
 return '';
}
async function vapidJwt(aud){
 const key=await crypto.subtle.importKey('jwk',VAPID_JWK,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const head=enc(JSON.stringify({typ:'JWT',alg:'ES256'})),body=enc(JSON.stringify({aud,exp:Math.floor(Date.now()/1000)+12*3600,sub:'mailto:yuvalgreen015@users.noreply.github.com'}));
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(head+'.'+body));
 return head+'.'+body+'.'+b64u(sig);
}
async function push(sub){
 const aud=new URL(sub.endpoint).origin;
 await fetch(sub.endpoint,{method:'POST',headers:{TTL:'86400',Urgency:'high',Authorization:'vapid t='+await vapidJwt(aud)+', k='+VAPID_PUBLIC}});
}
