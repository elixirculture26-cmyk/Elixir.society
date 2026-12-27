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
import { refreshMatches, resetMatches } from './match84.js';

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
onPulse(counts => {
  load94();
  refreshMatches();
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
