import {api,version} from './session.js';
import {openModal} from '../core/overlay.js';
import {actions} from '../core/actions.js';
import {byId,button} from '../core/dom.js';
const rpc=(op,args={})=>api('/rest/v1/rpc/elixir_push96','POST',{op,args});
const supported=()=>globalThis.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
export async function stopPush(){
 if(!supported())return;
 const reg=await navigator.serviceWorker.getRegistration('/');
 const sub=await reg?.pushManager.getSubscription();
 if(!sub)return;
 try{await rpc('disable',{endpoint:sub.endpoint});}finally{await sub.unsubscribe();}
}
export async function phone96(){
 openModal(`<h2>إشعارات الهاتف</h2><p>رسائل وتنبيهات التوظيف ودعوات البديل والتوثيق وطلبات التواصل. فعّل تنبيهات المطابقة من تفضيلاتي لتصلك الفرص المناسبة.</p>
 <p>يظهر تنبيه عام دون أسماء أو نص الرسالة. يُحفظ اشتراك هذا المتصفح لإرسال التنبيهات حتى تعطيله أو تسجيل الخروج منه.</p>
 <p>على iPhone أضف الموقع إلى الشاشة الرئيسية وافتحه منها. على Android افتح الموقع في متصفح يدعم الإشعارات.</p>
 <div id="device96" role="status">جارٍ فحص الجهاز…</div>${button('إغلاق','closeModal')}`);
 const root=byId('device96'),v=version;
 if(!supported()){root.textContent='الإشعارات الخارجية غير متاحة في هذا المتصفح.';return;}
 const live=()=>root.isConnected&&v===version;
 const ctl=(label,action)=>`<button type="button" class="mini" data-device="${action}">${label}</button>`;
 const show=(enabled,msg='')=>{root.innerHTML=`<p>${msg|| (enabled?'مفعّلة لهذا الجهاز':'غير مفعّلة')}</p><div class="row">${enabled?ctl('إرسال إشعار تجريبي','test')+ctl('تعطيل على هذا الجهاز','disable'):ctl('تفعيل إشعارات الهاتف','enable')}</div>`;};
 try{
  const reg=await navigator.serviceWorker.register('/push96.js',{scope:'/'});
  let sub=await reg.pushManager.getSubscription();
  if(!live())return;
  const enabled=sub&&(await rpc('status',{endpoint:sub.endpoint})).enabled;
  if(!live())return;
  show(enabled);
  root.onclick=async ev=>{
   const op=ev.target.dataset.device;
   if(!op||!live()||root.busy)return;
   root.busy=true;
   try{
    if(op==='enable'){
     const permission=await Notification.requestPermission();
     if(!live())return;
     if(permission!=='granted')return show(false,'لم يتم منح الإذن. راجع أذونات الإشعارات في إعدادات الموقع.');
     const {key}=await rpc('key');
     if(!key)throw Error();
     const manager=(await navigator.serviceWorker.ready).pushManager;
     if(!live())return;
     if(sub)await sub.unsubscribe();
     sub=await manager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0))});
     if(!live()){await sub.unsubscribe();return;}
     await rpc(op,sub.toJSON());show(true,'تم التفعيل وطلب إرسال تنبيه تجريبي خلال الدقائق المقبلة.');
    }else if(op==='disable'){
     await stopPush();sub=null;show(false);
    }else{
     const r=await rpc('test',{endpoint:sub.endpoint});show(r.enabled,r.enabled?'طُلب الاختبار. انتظر دقيقة قبل إعادة المحاولة.':'أعد التفعيل.');
    }
   }catch{if(live())show(!!sub&&op!=='enable','تعذّر إتمام الطلب. تحقق من الإذن والاتصال ثم أعد المحاولة.');}
   finally{root.busy=false;}
  };
 }catch{if(live())root.textContent='تعذّر الاتصال بخدمة الإشعارات. أعد فتح النافذة.';}
}
actions('click',{phone96});
