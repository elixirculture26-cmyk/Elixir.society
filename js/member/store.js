import { notify } from '../core/overlay.js';

const guestKey = 'elixir_network_v1';
const listKeys = ['posts', 'jobs', 'orgs', 'research', 'courses', 'ads'];
const defaults = {
  profile: { name: 'زائر', role: 'معاينة', city: 'سوريا', bio: '', skills: '', privacy: 'members' },
  posts: [], jobs: [], orgs: [], research: [], courses: [], ads: [],
  connections: [], applications: [], savedJobs: [], joinedGroups: [],
};

/** حالة صفحة العضو المشتركة بين الأقسام. */
export const store = { member: null, tab: 'feed', key: guestKey, data: structuredClone(defaults) };

/** يحمّل البيانات المحلية لهذا المتصفح، للزائر أو لحساب محدد. */
export function loadLocal(accountKey = '') {
  store.key = accountKey || guestKey;
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(store.key));
  } catch { /* تخزين غير متاح أو تالف */ }
  const data = { ...structuredClone(defaults), ...(saved && typeof saved === 'object' ? saved : {}) };
  for (const key of [...listKeys, 'connections', 'applications', 'savedJobs', 'joinedGroups']) if (!Array.isArray(data[key])) data[key] = [];
  // بقايا بيانات العرض من الإصدارات الأولى تحمل المعرّفات 1 و2 و3.
  const isSample = id => [1, 2, 3].includes(id);
  data.connections = data.connections.filter(id => !isSample(id));
  for (const key of listKeys) data[key] = data[key].filter(item => !isSample(item?.id));
  data.profile = { ...defaults.profile, ...(accountKey ? data.profile : {}) };
  store.data = data;
}

export function saveLocal() {
  // الملف المهني محفوظ في الحساب، فلا نترك نسخة منه على الجهاز.
  const data = store.member ? { ...store.data, profile: defaults.profile } : store.data;
  try {
    localStorage.setItem(store.key, JSON.stringify(data));
  } catch {
    notify('تعذر الحفظ المحلي؛ صدّر بياناتك.');
  }
}

export function resetLocal() {
  const { profile } = store.data;
  store.data = structuredClone(defaults);
  if (store.member) store.data.profile = profile;
  saveLocal();
}
