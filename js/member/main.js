import {resetDraft94} from './resume.js';
import {load94,reset94} from './community94.js';
import { configureHost } from '../core/host.js';
import { base } from '../core/config.js';
import { byId } from '../core/dom.js';
import { closeModal, setupModal } from '../core/overlay.js';
import { content } from '../shared/content.js';
import { resetDirectory } from '../shared/directory.js';
import { setupRecovery } from '../shared/recovery.js';
import { supportDesk } from '../shared/support.js';
import { startAuth } from './auth.js';
import { chat, setupChat } from './chat.js';
import { jobView, noticeJobs, resetJobs, syncJobs } from './jobs.js';
import { message } from './messages.js';
import { setupNotices, showNotices } from './notices.js';
import { feedAcceptsExternal, resetPosts } from './posts.js';
import { loadPicture, picture, readProfile, resetPicture, welcome } from './profile.js';
import { onPulse, pulse, setupPulse, startPulse } from './pulse.js';
import { api, onEnter, onLeave } from './session.js';
import { go, openSharedItem, render, setupShell } from './shell.js';
import { loadLocal, store } from './store.js';
import './resume.js';
import { refreshTeam } from './team116.js';
import { refreshMatches, refreshRelief, resetMatches } from './match84.js';

configureHost({
  admin: false,
  api,
  signedIn: () => !!store.member,
  section: () => store.tab,
  savedJobs: () => store.tab === 'jobs' && jobView === 'saved',
  feedAccepts: feedAcceptsExternal,
  onUnread: chat.drawUnread,
  ownPicture: () => picture,
  refreshCounts: pulse,
});

function resetFeatures() {
  resetDraft94();
  reset94();
  resetMatches();
  chat.reset();
  content.reset();
  resetJobs();
  resetPosts();
  resetDirectory();
  resetPicture();
}

onEnter((user, notice) => {
  resetFeatures();
  loadLocal('elixir_v2:' + base + ':' + user.id);
  readProfile(user);
  homePaths(user);
  byId('login').hidden = byId('intro').hidden = true;
  byId('search').value = '';
  welcome();
  message(notice);
  loadPicture();
  supportDesk.start();
  startPulse();
  if (!openSharedItem()) go('feed');
  syncJobs();
  showNotices();
});

onLeave(notice => {
  resetFeatures();
  homePaths(null);
  loadLocal();
  byId('login').hidden = byId('intro').hidden = false;
  byId('identity').textContent = '';
  byId('mail').value = byId('pass').value = byId('displayName').value = byId('search').value = '';
  byId('archiveNotice').hidden = true;
  closeModal({ force: true });
  message(notice);
  go('feed');
});

setupModal();
setupShell();
setupChat();
setupPulse();
// النبضة تحمل بصمة لكل قائمة. تُجلب القائمة عند تغير بصمتها، والفرص كل عشر دقائق.
const offersEvery = 600000;
const withoutStamps = 300000; // قبل تنفيذ Elixir-Repair-113.sql
let known = {};
onLeave(() => { known = {}; });
function refreshChanged({ relief, links, team }) {
  if (team !== undefined && team !== known.team) refreshTeam();
  const stamped = relief !== undefined && links !== undefined;
  if (Date.now() - (known.at || 0) >= (stamped ? offersEvery : withoutStamps) - 1000) {
    known = { relief, links, team, at: Date.now() };
    load94();
    refreshMatches();
    return;
  }
  if (links !== known.links) load94();
  if (relief !== known.relief) refreshRelief();
  Object.assign(known, { relief, links, team });
}
onPulse(counts => {
  refreshChanged(counts);
  supportDesk.showCount(Number(counts.support) || 0);
  chat.showCount(Number(counts.chat) || 0);
  noticeJobs(Number(counts.jobs) || 0);
});
setupNotices();
loadLocal();
render();
if(location.hash.startsWith('#job='))openSharedItem();
setupRecovery();
startAuth();

import {actions} from '../core/actions.js';
import {http} from '../core/http.js';
import {withCaptcha} from '../core/captcha.js';
import {version,leave,publicCall} from './session.js';
import {showRights} from '../shared/rights10.js';
actions('click',{rights10:()=>{
 if(!store.member)return;
 const v=version,user=store.member,key=store.key;
 showRights({api,valid:()=>v===version,erase:async(id,password,box,live)=>{
  const body=await withCaptcha(box,{email:user.email,password});
  if(!live())return;
  const fresh=await publicCall('/auth/v1/token?grant_type=password','POST',body);
  if(!fresh?.access_token||fresh.user?.id!==user.id)throw Error('identity');
  const bearer=fresh.access_token;
  try{
   if(!live())return;
   const result=await http('/functions/v1/elixir-erase10',{method:'POST',bearer,body:{id,confirm:'حذف نهائي'}});
   if(!result?.erased)throw Error('erase');
   try{localStorage.removeItem(key)}catch{}
   if(v===version)leave('حُذف حسابك. امسح بيانات الموقع من الأجهزة الأخرى.');
  }finally{await http('/auth/v1/logout?scope=local',{method:'POST',bearer,timeout:5000}).catch(()=>{})}
 }});
}});
import {homePaths} from './paths12.js';
