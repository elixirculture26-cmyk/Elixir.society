import {installEditor} from './aiEditor.js';
import { setupModal } from '../core/overlay.js';
import { configureHost } from '../core/host.js';
import { byId } from '../core/dom.js';
import { actions } from '../core/actions.js';
import { content } from '../shared/content.js';
import { loadDirectory, resetDirectory } from '../shared/directory.js';
import { setupRecovery } from '../shared/recovery.js';
import { cases } from '../shared/service.js';
import { supportDesk } from '../shared/support.js';
import { resetAudit } from './audit.js';
import { setupManual } from './manual.js';
import { moderation } from './moderation.js';
import { loadQueue, resetQueue, showSources } from './queue.js';
import { api, expire, onEnter, onLeave, setupSession, signedIn } from './session.js';
import { resetSources, setupSources } from './sources.js';

configureHost({ admin: true, api, signedIn, onExpired: expire });

onEnter(() => {
  cases.start();
  moderation.start();
  supportDesk.start();
  loadDirectory();
  showSources();
  loadQueue();
});

onLeave(() => {
  supportDesk.reset();
  resetSources();
  moderation.reset();
  cases.reset();
  content.reset();
  resetAudit();
  resetQueue();
  resetDirectory();
  byId('adminDirectory').replaceChildren();
  byId('adminSearch').value = '';
});

actions('toggle', { loadDirectory: ({ node }) => node.open && loadDirectory() });

installEditor();
setupModal();
setupSession();
setupSources();
setupManual();
setupRecovery();

