/* מתכוננים - Service Worker: התראות (המבחן מוכן / מחר יש מבחן). לא שומר קבצים בזיכרון, כדי שעדכונים תמיד יופיעו. */
self.addEventListener('install',function(){self.skipWaiting()});
self.addEventListener('fetch',function(e){/* נדרש כדי שכרום יציע התקנה; לא משנה את הטעינה */});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
function readKey(key,dflt){return new Promise(function(res){try{var r=indexedDB.open('mitkonenim',2);r.onupgradeneeded=function(){var d=r.result;if(!d.objectStoreNames.contains('photos'))d.createObjectStore('photos');if(!d.objectStoreNames.contains('rem'))d.createObjectStore('rem')};r.onsuccess=function(){try{var q=r.result.transaction('rem','readonly').objectStore('rem').get(key);q.onsuccess=function(){res(q.result||dflt)};q.onerror=function(){res(dflt)}}catch(e){res(dflt)}};r.onerror=function(){res(dflt)}}catch(e){res(dflt)}})}
function readList(){return readKey('list',[])}
function daysTo(d){var a=new Date(d+'T00:00:00'),n=new Date();n.setHours(0,0,0,0);return Math.round((a-n)/864e5)}
function when(n){return n<=0?'היום':n==1?'מחר':n==7?'בעוד שבוע':'בעוד '+n+' ימים'}
async function remind(){
 var list=await readList(),shown=await self.registration.getNotifications();
 for(var i=0;i<list.length;i++){var e=list[i],n=daysTo(e.date);if(n<0||(n>2&&n!=7))continue;
  var tag='exam-'+e.id+'-'+n;if(shown.some(function(x){return x.tag===tag}))continue;
  await self.registration.showNotification('מתכוננים',{body:when(n)+' יש לך '+(e.kind||'מבחן')+' ב'+e.subject+(n==7?'. כדאי להתחיל להתכונן 📚':'. בהצלחה! כדאי להתכונן היום 💪'),tag:tag,lang:'he',dir:'rtl'})}
}
self.addEventListener('periodicsync',function(e){if(e.tag==='exam-remind')e.waitUntil(remind())});
self.addEventListener('message',function(e){if(e.data==='remind')e.waitUntil(remind())});
self.addEventListener('notificationclick',function(e){e.notification.close();
 e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(cs){for(var i=0;i<cs.length;i++){if('focus' in cs[i])return cs[i].focus()}return self.clients.openWindow('./mitkonenim.html')}))});

/* התראה מהשרת (ZEXA): המבחן מוכן */
self.addEventListener('push',function(e){e.waitUntil((async function(){
 var body='יש עדכון על המבחן שלך. לחץ כדי לפתוח.';
 try{var jb=await readKey('job',null);if(jb&&jb.base&&jb.id){var ac=new AbortController(),tm=setTimeout(function(){ac.abort()},3500);var r=await fetch(jb.base+'/job/'+jb.id,{signal:ac.signal});clearTimeout(tm);var v=await r.json();
  if(v.s==='done'&&v.qs&&v.qs.length)body='המבחן שלך מוכן ✅ ('+v.qs.length+' שאלות). לחץ כדי להתחיל.';
  else if(v.s==='error')body='לא הצלחתי ליצור את המבחן ('+String(v.why||'סיבה לא ידועה').slice(0,110)+'). פתח את האפליקציה, היא תיצור אותו.'}}catch(x){}
 await self.registration.showNotification('מתכוננים',{body:body,tag:'test-ready',lang:'he',dir:'rtl'});
})())});
