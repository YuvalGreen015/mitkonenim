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
function countQs(t){
 t=String(t||'').replace(/```[a-zA-Z]*/g,'').trim();var c=0;
 try{var v=JSON.parse(t);var arr=Array.isArray(v)?v:(v&&typeof v=='object'?(v.questions||v.test||v.items||v.quiz||v.data||Object.keys(v).map(function(k){return v[k]}).filter(Array.isArray)[0]):null);
  if(Array.isArray(arr)){return arr.filter(function(x){return x&&typeof x=='object'&&(x.q||x.question)}).length}}catch(e){}
 var st=t.indexOf('[');if(st<0)return 0;var d=0,q=false,es=false,b=-1;
 for(var k=st;k<t.length;k++){var ch=t[k];
  if(q){if(es)es=false;else if(ch=='\\')es=true;else if(ch=='"')q=false;continue}
  if(ch=='"'){q=true;continue}
  if(ch=='{'){if(d==1)b=k;d++}else if(ch=='}'){d--;if(d==1&&b>=0){try{var o=JSON.parse(t.slice(b,k+1));if(o&&(o.q||o.question))c++}catch(e){}b=-1}}else if(ch=='['){d++}else if(ch==']'){d--;if(d<=0)break}}
 return c}
self.addEventListener('push',function(e){e.waitUntil((async function(){
 var body='המבחן שלך מוכן ✅ לחץ כדי להתחיל.';
 try{var jb=await readKey('job',null);if(jb&&jb.base&&jb.id){var r=await fetch(jb.base+'/job/'+jb.id);var v=await r.json();
  var c=0;(v.texts||[]).forEach(function(t){c+=countQs(t)});
  if(v.s==='error'||!c)body='לא הצלחתי ליצור את המבחן. חזור לאפליקציה ונסה שוב.';
  else if(jb.need&&c<Math.ceil(jb.need*0.8))body='רוב השאלות מוכנות ⏳ לחץ כדי להשלים את המבחן (כמה שניות).'}}catch(x){}
 await self.registration.showNotification('מתכוננים',{body:body,tag:'test-ready',lang:'he',dir:'rtl'});
})())});
