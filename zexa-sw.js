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
