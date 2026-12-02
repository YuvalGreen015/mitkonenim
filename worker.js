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
   const num=x=>Math.max(0,Math.min(40,parseInt(x)||0));
   const meta={subj:String(b.subj||'').slice(0,30),n:num(b.n),no:num(b.no)};meta.need=meta.n+meta.no;
   const id=crypto.randomUUID();
   await env.KV.put('j:'+id,JSON.stringify({s:'working'}),{expirationTtl:86400});
   ctx.waitUntil(run(id,P,sub,env,meta));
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
/* אותן בדיקות איכות של האפליקציה (ניתוח JSON, ניקוי, כפילויות, בדיקת עקביות) */
function analyze(texts,subj){var window={};
let S={cards:[],words:[],subjects:[],mats:{},scores:[],grades:{}},tab=0,SUBJ='',edit=false,mode='list',idx=0,flip=false,queue=[],stat={ok:0,bad:0},cur=null,done=false;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function jrepair(t){
 t=String(t||'').replace(/```[a-zA-Z]*/g,'');const st=t.search(/[\[{]/);if(st<0)return t;t=t.slice(st);
 let o='',q=false;
 for(let i=0;i<t.length;i++){const c=t[i];
  if(!q){if(c=='"')q=true;o+=c;continue}
  if(c=='\\'){o+=c+(t[i+1]||'');i++;continue}
  if(c=='\n'||c=='\r'){o+='\\n';continue}
  if(c=='"'){let j=i+1;while(j<t.length&&/\s/.test(t[j]))j++;const n=t[j];if(n===undefined||',}]:'.includes(n)){q=false;o+=c}else o+='\\"';continue}
  o+=c}
 return o.replace(/,(\s*[}\]])/g,'$1');
}
function jparse(t){try{return jparse0(t)}catch(e){const r=jrepair(t);if(r&&r!==String(t||'').trim()){try{return jparse0(r)}catch(e2){}}throw e}}
function jparse0(t){
 t=String(t||'').replace(/```[a-zA-Z]*/g,'').trim();
 try{const v=JSON.parse(t);if(v&&typeof v=='object')return v}catch(e){}
 {const st=t.indexOf('[');if(st>=0&&(t.indexOf('{')<0||st<t.indexOf('{'))||/^\s*\[/.test(t)){
  const out=[];let d=0,q=false,es=false,b=-1;
  for(let j=Math.max(0,st);j<t.length;j++){const ch=t[j];
   if(q){if(es)es=false;else if(ch=='\\')es=true;else if(ch=='"')q=false;continue}
   if(ch=='"'){q=true;continue}
   if(ch=='{'){if(d==1)b=j;d++}else if(ch=='}'){d--;if(d==1&&b>=0){try{out.push(JSON.parse(t.slice(b,j+1)))}catch(e){}b=-1}}else if(ch=='['){d++}else if(ch==']'){d--;if(d<=0)break}}
  if(out.length)return out}}
 for(let i=0;i<t.length;i++){const c=t[i];if(c!='['&&c!='{')continue;
  let d=0,q=false,esc=false;
  for(let j=i;j<t.length;j++){const ch=t[j];
   if(q){if(esc)esc=false;else if(ch=='\\')esc=true;else if(ch=='"')q=false;continue}
   if(ch=='"'){q=true;continue}
   if(ch=='['||ch=='{')d++;else if(ch==']'||ch=='}'){d--;if(d==0){try{const v=JSON.parse(t.slice(i,j+1));if(v&&typeof v=='object'&&(Array.isArray(v)?v.length&&typeof v[0]=='object':Object.keys(v).length>1))return v}catch(e){}break}}}
 }
 const x=new Error('parse');x.detail='parse: '+t.replace(/\s+/g,' ').slice(0,160);throw x}
const _gcd=(a,b)=>{a=a<0n?-a:a;b=b<0n?-b:b;while(b){[a,b]=[b,a%b]}return a||1n};
const _fr=(n,d)=>{if(d<0n){n=-n;d=-d}const g=_gcd(n,d);return{n:n/g,d:d/g}};
function _num(t){
 let m;
 if(m=/^(\d+)\s+(\d+)\/(\d+)$/.exec(t)){const w=BigInt(m[1]),a=BigInt(m[2]),b=BigInt(m[3]);if(b==0n)return null;return _fr(w*b+a,b)}
 if(m=/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(t)){const A=_dec(m[1]),B=_dec(m[2]);if(B.n==0n)return null;return _fr(A.n*B.d,A.d*B.n)}
 if(m=/^\d+(?:\.\d+)?$/.exec(t))return _dec(t);
 return null;
}
function _dec(t){const p=t.split('.');if(p.length==1)return _fr(BigInt(p[0]),1n);return _fr(BigInt(p[0]+p[1]),10n**BigInt(p[1].length))}
function _calc(src){
 const s=src.replace(/−/g,'-').replace(/\*/g,'×').replace(/(\d)\s*:\s*(\d)/g,'$1÷$2');
 const tk=[];const re=/\s*(\d+\s+\d+\/\d+|\d+(?:\.\d+)?\/\d+(?:\.\d+)?|\d+(?:\.\d+)?|[+\-×÷()])/y;let m,pos=0;
 while(pos<s.length){re.lastIndex=pos;m=re.exec(s);if(!m){if(/^\s*$/.test(s.slice(pos)))break;return null}tk.push(m[1]);pos=re.lastIndex}
 let i=0;
 const prim=()=>{const t=tk[i];if(t==null)throw 0;if(t=='('){i++;const v=add();if(tk[i]!=')')throw 0;i++;return v}if(t=='-'){i++;const v=prim();return{n:-v.n,d:v.d}}const v=_num(t);if(!v)throw 0;i++;return v};
 const mul=()=>{let v=prim();while(tk[i]=='×'||tk[i]=='÷'){const o=tk[i++],w=prim();if(o=='×')v=_fr(v.n*w.n,v.d*w.d);else{if(w.n==0n)throw 0;v=_fr(v.n*w.d,v.d*w.n)}}return v};
 const add=()=>{let v=mul();while(tk[i]=='+'||tk[i]=='-'){const o=tk[i++],w=mul();v=o=='+'?_fr(v.n*w.d+w.n*v.d,v.d*w.d):_fr(v.n*w.d-w.n*v.d,v.d*w.d)}return v};
 try{const v=add();if(i!=tk.length)return null;return v}catch(e){return null}
}
function _fmt(v,dec){
 if(v.d==1n)return String(v.n);
 if(dec){const x=Number(v.n)/Number(v.d);return String(+x.toFixed(6))}
 return v.n+'/'+v.d;
}
function mathFix(y){
 try{
  const q=String(y.q||'');
  const re=/[\d(][\d\s.,+\-−×÷*:\/()]*[\d)]/g;let m,found=null;
  while((m=re.exec(q))){if(/[+\-−×÷*:()]/.test(m[0])||/\d\/\d/.test(m[0])){if(/[+\-−×÷*:]/.test(m[0])){found=m;break}}}
  if(!found)return y;
  const rest=(q.slice(0,found.index)+' '+q.slice(found.index+found[0].length)).replace(/[\s.:?,!"']+/g,' ').trim();
  if(!/^((חשב|חשבו|פתור|פתרו|מצא|מצאו|מה|מהו|מהי|הוא|היא|התוצאה|הערך|של|התרגיל|תרגיל|כמה|זה|שווה|את|הבא|הבאה|בצע|בצעו|הפעולה|הביטוי|ביטוי|סכום|הסכום|ההפרש|המכפלה|המנה|תוצר|התוצר|מנה|מכפלה|הפרש|חילוק|כפל|חיבור|חיסור|איזה|איזו|מהבאים|מהבא|מבין|האפשרויות|התשובות|הבאים|נכון|נכונה|הנכון|הנכונה|שלפניך|ל|כאשר|בין|בעזרת|מחשבים|על|ידי|בערך|אחרי|כמו|הוא|הם|שווים|שווה|ל)\s*)*$/.test(rest))return y;
  const v=_calc(found[0].trim());if(!v)return y;
  const dec=/\d\.\d/.test(found[0]);
  const rd=t=>{t=String(t).replace(/[,،]/g,'.').trim();const pm=/^(\d+(?:\.\d+)?)\s*%$/.exec(t);if(pm){const w=_num(pm[1]);return w?_fr(w.n,w.d*100n):null}return _num(t)};
  const same=t=>{const w=rd(t);return w&&w.n==v.n&&w.d==v.d};
  if(y.type=='open'){if(!same(y.model)){y.model=_fmt(v,dec);y.why=''}return y}
  if(y.type=='mc'&&Array.isArray(y.options)){
   const hit=y.options.map((o,i)=>same(o)?i:-1).filter(i=>i>=0);
   if(hit.length>1)return null;
   if(hit.length==0){
    if(y.options.some(o=>rd(o)==null))return y;
    /* התשובה הנכונה לא מופיעה באפשרויות: מחליפים את האפשרות שסומנה בתשובה המחושבת, באותו סגנון כתיבה */
    const mixed=y.options.some(o=>/^\d+\s+\d+\/\d+$/.test(String(o).trim()));
    let txt;if(v.d==1n)txt=String(v.n);else if(dec)txt=_fmt(v,true);else if(mixed&&v.n>v.d&&v.n>0n){const w=v.n/v.d,r=v.n%v.d;txt=r==0n?String(w):w+' '+r+'/'+v.d}else txt=v.n+'/'+v.d;
    const ai=Number.isInteger(y.answer)&&y.answer>=0&&y.answer<y.options.length?y.answer:0;
    y.options[ai]=txt;y.answer=ai;y.why='התשובה: '+txt;delete y.exp;return y}
   if(y.answer!==hit[0]){y.answer=hit[0];y.why='התשובה: '+y.options[hit[0]]}
   return y}
  return y;
 }catch(e){return y}
}
function fixHe(t){return typeof t=='string'?t.replace(/(איזה|איזו|אילו|אלו)(\s+)מהבנים/g,'$1$2מהבאים').replace(/(?<![א-ת])(ה|ב|ל|מ|ו|וה|כ|ש)?ברו(?![א-ת])/g,(m0,p1)=>/תנ|עברית|אנגלית|היסטוריה/.test(SUBJ||'')?m0:(p1||'')+'בורג'):t}
function deTex(x){
 if(typeof x!='string'||!/\\[a-zA-Z]+|\$[^$\n]*[\\^_{}][^$\n]*\$/.test(x))return x;
 let t=x;
 for(let k=0;k<4;k++){t=t.replace(/(\d)\s*\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g,'$1 $2/$3').replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g,'$1/$2')}
 t=t.replace(/\\sqrt\s*\{([^{}]*)\}/g,'√($1)').replace(/\\text\s*\{([^{}]*)\}/g,'$1').replace(/\^\{?2\}?/g,'²').replace(/\^\{?3\}?/g,'³')
  .replace(/\\times/g,'×').replace(/\\cdot/g,'·').replace(/\\div/g,'÷').replace(/\\pm/g,'±').replace(/\\leq?(?![a-z])/g,'≤').replace(/\\geq?(?![a-z])/g,'≥').replace(/\\neq/g,'≠').replace(/\\pi/g,'π').replace(/\\%/g,'%')
  .replace(/\\[()\[\]]/g,'').replace(/\\left|\\right|\\[(),;:!\[\]]/g,m=>/[()]/.test(m[1]||'')?m[1]:'').replace(/\$+/g,'').replace(/\\/g,'');
 return t.replace(/\s{2,}/g,' ').trim();
}
const qKey=t=>String(t||'').toLowerCase().replace(/[֑-ׇ]/g,'').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
const qToks=t=>new Set(qKey(t).split(' ').filter(w=>w.length>=2||/\d/.test(w)));
const jac=(x,y)=>{let i=0;x.forEach(w=>{if(y.has(w))i++});const u=x.size+y.size-i;return u?i/u:0};
const ansText=q=>q.type=='open'?String(q.model||''):(Array.isArray(q.options)?String(q.options[q.answer]||''):'');
function isDup(q,list){
 if(SUBJ=='מתמטיקה'){const k=String(q.q).replace(/\s+/g,'');return list.some(o=>String(o.q).replace(/\s+/g,'')===k)}
 const w=qToks(q.q),k=qKey(q.q),ak=qKey(ansText(q));
 return list.some(o=>{if(qKey(o.q)===k)return true;const j=jac(w,qToks(o.q));if(j>=.85)return true;if(ak.length>=4&&ak===qKey(ansText(o))&&j>=.4)return true;return false});
}
function cleanQs(a,existing){
 const out=[];
 for(const q of a){
  if(q.type!='open'&&Array.isArray(q.options)){
   const ks=q.options.map(qKey);
   if(ks.some(x=>!x)||new Set(ks).size<ks.length)continue;
  }
  if(isDup(q,(existing||[]).concat(out)))continue;
  out.push(q);
 }
 return out;
}
function normQs(r){
 let arr=Array.isArray(r)?r:null;
 if(!arr&&r&&typeof r=='object'){const ks=['questions','test','exam','items','quiz','data','שאלות'];for(const k of ks)if(Array.isArray(r[k])){arr=r[k];break}
  if(!arr){for(const k in r)if(Array.isArray(r[k])&&r[k].length&&typeof r[k][0]=='object'){arr=r[k];break}}
  if(!arr&&(r.q||r.question))arr=[r]}
 return (arr||[]).map(x=>{
  if(!x||typeof x!='object')return null;
  const y=Object.assign({},x);
  y.q=y.q||y.question||y.question_text||y.text||y['שאלה']||'';
  let o=y.options||y.choices||y.answers||y.answer_options||y['תשובות'];
  if(o&&!Array.isArray(o)&&typeof o=='object')o=Object.keys(o).sort().map(k=>o[k]);
  if(Array.isArray(o))y.options=o.map(v=>typeof v=='object'&&v?String(v.text||v.t||v.option||''):String(v)).map(v=>v.replace(/^\s*[א-ד]['\u05f3]?\s*[.)\-:]\s*/,'').replace(/^\s*[A-Da-d]\s*[.)\-:]\s+/,''));
  if(y.model==null)y.model=y.expected||y.expected_answer||y.correct_answer_text||(y.options?null:y.answer);
  if(y.type==null||!/^(mc|open)$/.test(y.type))y.type=(Array.isArray(y.options)&&y.options.length>1)?'mc':'open';
  if(y.type=='mc'&&Array.isArray(y.options)){
   let a=y.answer!=null?y.answer:(y.correct!=null?y.correct:(y.correct_answer!=null?y.correct_answer:y.correct_option));
   let i=-1;
   if(typeof a=='number')i=a;
   else if(typeof a=='string'){const t=a.trim();if(/^\d+$/.test(t))i=+t;else{const L='אבגד'.indexOf(t[0]);const E='abcd'.indexOf(t[0].toLowerCase());if(t.length<=2&&L>=0)i=L;else if(t.length<=2&&E>=0)i=E;else i=y.options.findIndex(v=>String(v).trim()==t)}}
   if(i>=y.options.length&&i-1<y.options.length&&i>=1&&!x.__z)i=i; 
   if(i<0||i>=y.options.length)return null;
   y.answer=i}
  y.why=y.why||y.explanation||y.reason||'';
  if(Array.isArray(y.exp)&&Array.isArray(y.options)&&y.exp.length==y.options.length&&y.exp.every(v=>typeof v=='string'&&v.trim().length>1))y.exp=y.exp.map(v=>fixHe(deTex(v.trim())));else delete y.exp;
  /* בדיקת עקביות: ההסבר של התשובה "הנכונה" לא יכול להגיד שהיא שגויה, וההסבר של תשובה אחרת לא יכול להגיד שהיא נכונה */
  if(y.type=='mc'&&Array.isArray(y.exp)){const neg=v=>/^\s*(✗|שגוי|לא נכון|טעות)/.test(v),pos=v=>/^\s*(✓|נכון)/.test(v)&&!neg(v);
   if(neg(y.exp[y.answer])||y.exp.some((v,i)=>i!==y.answer&&pos(v)))return null}
  y.q=fixHe(deTex(y.q));y.why=fixHe(deTex(y.why));if(y.model!=null)y.model=fixHe(deTex(String(y.model)));if(Array.isArray(y.options))y.options=y.options.map(v=>fixHe(deTex(v)));
  return mathFix(y)}).filter(Boolean);
}
const DANGLE=/(?:ב|ל|מ|של|על)?קטע\s*(?:מספר\s*)?\d|בסעיף\s*\d|בשורה\s*\d|בפסקה\s*\d|(?:ב|ל|מ|על\s+|לפי\s+)ה?(?:תמונה|שרטוט|תרשים|איור|צילום)(?![א-ת])|(?:ב|מ|על\s+|לפי\s+)ה?(?:גרף|טבלה|מפה)\s+(?:שלפניך|הבאה?|שלהלן|שלמעלה|הנתונה?)|(?:בקטע|בטקסט|בקטע הקריאה)\s+(?:שלפניך|הבא|שלהלן|שלמעלה|הנתון)|לפי\s+הקטע\s+(?:שלפניך|הבא)|(?:the\s+)?(?:passage|text|picture|image|chart|table|paragraph)\s+(?:above|below)|in\s+(?:paragraph|passage|text|section)\s*\d/i;
const okQ=x=>x&&x.q&&(x.type=='open'?x.model:Array.isArray(x.options)&&x.options.length>1)&&(window._stG||!DANGLE.test(String(x.q)));
SUBJ=subj||'';var a=[];
for(var k=0;k<texts.length;k++){var r;try{r=jparse(texts[k])}catch(e){continue}a=a.concat(cleanQs(normQs(r).filter(okQ),a))}
return a}
function pick(good,m){
 if(!m.need)return good;
 const mc=good.filter(x=>x.type!='open'),op=good.filter(x=>x.type=='open');
 const out=mc.slice(0,m.n).concat(op.slice(0,m.no));const used=new Set(out);
 good.forEach(x=>{if(out.length<m.need&&!used.has(x)){out.push(x);used.add(x)}});
 return out}
async function run(id,prompts,sub,env,meta){
 const T=Date.now()+28000,info={why:''};
 const askAll=async(ps,dl)=>(await Promise.all(ps.map((p,i)=>sleep(i*600).then(()=>ask(p,dl,info))))).filter(Boolean);
 let texts=[],qs=[];
 try{
  texts=await askAll(prompts,T-8000);
  let good=analyze(texts,meta.subj);
  if(good.length<meta.need&&Date.now()<T-9000){texts=texts.concat(await askAll(prompts,T-1000));good=analyze(texts,meta.subj)}
  qs=pick(good,meta);
 }catch(e){info.why='crash '+String(e&&e.message||e).slice(0,80)}
 const okN=Math.ceil((meta.need||1)*0.8);
 const done=qs.length>=okN;
 await env.KV.put('j:'+id,JSON.stringify(done?{s:'done',qs}:{s:'error',texts,why:info.why||('רק '+qs.length+' שאלות תקינות מתוך '+meta.need)}),{expirationTtl:86400});
 if(sub){try{await push(sub)}catch(e){}}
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
