/* מתכוננים - Service Worker: התראות (המבחן מוכן / מחר יש מבחן). לא שומר קבצים בזיכרון, כדי שעדכונים תמיד יופיעו. */
self.addEventListener('install',function(){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
function readKey(key,dflt){return new Promise(function(res){try{var r=indexedDB.open('mitkonenim',2);r.onupgradeneeded=function(){var d=r.result;if(!d.objectStoreNames.contains('photos'))d.createObjectStore('photos');if(!d.objectStoreNames.contains('rem'))d.createObjectStore('rem')};r.onsuccess=function(){try{var q=r.result.transaction('rem','readonly').objectStore('rem').get(key);q.onsuccess=function(){res(q.result||dflt)};q.onerror=function(){res(dflt)}}catch(e){res(dflt)}};r.onerror=function(){res(dflt)}}catch(e){res(dflt)}})}
function readList(){return readKey('list',[])}
function daysTo(d){var a=new Date(d+'T00:00:00'),n=new Date();n.setHours(0,0,0,0);return Math.round((a-n)/864e5)}
function when(n){return n<=0?'היום':n==1?'מחר':'בעוד '+n+' ימים'}
async function remind(){
 var list=await readList(),shown=await self.registration.getNotifications();
 for(var i=0;i<list.length;i++){var e=list[i],n=daysTo(e.date);if(n<0||n>2)continue;
  var tag='exam-'+e.id+'-'+n;if(shown.some(function(x){return x.tag===tag}))continue;
  await self.registration.showNotification('מתכוננים',{body:when(n)+' יש לך '+(e.kind||'מבחן')+' ב'+e.subject+'. בהצלחה! כדאי להתכונן היום 💪',tag:tag,lang:'he',dir:'rtl'})}
}
self.addEventListener('periodicsync',function(e){if(e.tag==='exam-remind')e.waitUntil(remind())});
self.addEventListener('message',function(e){if(e.data==='remind')e.waitUntil(remind())});
self.addEventListener('notificationclick',function(e){e.notification.close();
 e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(cs){for(var i=0;i<cs.length;i++){if('focus' in cs[i])return cs[i].focus()}return self.clients.openWindow('./mitkonenim.html')}))});

/* התראה מהשרת (ZEXA): המבחן מוכן */
function countQsRaw(t){
 t=String(t||'').replace(/```[a-zA-Z]*/g,'').trim();var c=0;
 try{var v=JSON.parse(t);var arr=Array.isArray(v)?v:(v&&typeof v=='object'?(v.questions||v.test||v.items||v.quiz||v.data||Object.keys(v).map(function(k){return v[k]}).filter(Array.isArray)[0]):null);
  if(Array.isArray(arr)){return arr.filter(function(x){return x&&typeof x=='object'&&(x.q||x.question)}).length}}catch(e){}
 var st=t.indexOf('[');if(st<0)return 0;var d=0,q=false,es=false,b=-1;
 for(var k=st;k<t.length;k++){var ch=t[k];
  if(q){if(es)es=false;else if(ch=='\\')es=true;else if(ch=='"')q=false;continue}
  if(ch=='"'){q=true;continue}
  if(ch=='{'){if(d==1)b=k;d++}else if(ch=='}'){d--;if(d==1&&b>=0){try{var o=JSON.parse(t.slice(b,k+1));if(o&&(o.q||o.question))c++}catch(e){}b=-1}}else if(ch=='['){d++}else if(ch==']'){d--;if(d<=0)break}}
 return c}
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
return a.length}
self.addEventListener('push',function(e){e.waitUntil((async function(){
 var body='יש עדכון על המבחן שלך. לחץ כדי לפתוח.';
 try{var jb=await readKey('job',null);if(jb&&jb.base&&jb.id){var r=await fetch(jb.base+'/job/'+jb.id);var v=await r.json();
  var c=0;try{c=analyze(v.texts||[],jb.subj)}catch(x2){(v.texts||[]).forEach(function(t){c+=countQsRaw(t)})}
  if(v.s==='error'||!c)body='לא הצלחתי ליצור את המבחן. חזור לאפליקציה ונסה שוב.';
  else if(jb.need&&c<Math.ceil(jb.need*0.8))body='רוב השאלות מוכנות ⏳ לחץ כדי להשלים את המבחן (כמה שניות).';else body='המבחן שלך מוכן ✅ לחץ כדי להתחיל.'}}catch(x){}
 await self.registration.showNotification('מתכוננים',{body:body,tag:'test-ready',lang:'he',dir:'rtl'});
})())});
