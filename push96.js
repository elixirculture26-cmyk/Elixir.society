self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',ev=>ev.waitUntil(self.clients.claim()));
self.addEventListener('push',ev=>ev.waitUntil(self.registration.showNotification('Elixir',{
 body:'لديك تحديث جديد. افتح مركز الإشعارات للاطلاع عليه.',icon:'/icons/elixir-192.png',tag:'elixir-updates',lang:'ar',dir:'rtl'
})));
self.addEventListener('notificationclick',ev=>{
 ev.notification.close();
 ev.waitUntil(self.clients.openWindow('/#notifications'));
});
