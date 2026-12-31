import { byId, button, esc } from '../core/dom.js';
import { avatar, preparePicture } from '../core/avatar.js';
import { closeModal, notify, openModal } from '../core/overlay.js';
import { actions } from '../core/actions.js';
import { loadDirectory, resetDirectory } from '../shared/directory.js';
import { store, saveLocal } from './store.js';
import { api, version } from './session.js';
import { reason } from './messages.js';
import { professionalName, cleanName } from './rank84.js';
import { nameProblem } from './names.js';
import { render } from './shell.js';

// [العنوان، أقصى طول]
const details = {
  gender:['الجنس',5],
  bio: ['نبذة مهنية', 480], skills: ['المهارات والتقنيات', 260], sector: ['مجال العمل', 70], experience: ['سنوات الخبرة', 2],
  degree: ['المؤهل والاختصاص', 100], university: ['الجامعة', 90], year: ['سنة التخرج', 4], languages: ['اللغات', 90],
  work: ['جهة العمل الحالية', 100], availability: ['الدوام المناسب', 90], interest: ['الفرص التي تبحث عنها', 160], training: ['الدورات والشهادات', 220],
};
const histories = {
  jobs: { label: 'خبرة', title: 'خبرة إضافية', fields: { role: ['المسمى الوظيفي', 80], company: ['جهة العمل', 100], from: ['سنة البدء', 4], to: ['سنة الانتهاء (اتركها فارغة للعمل الحالي)', 4], description: ['المهام والإنجازات', 240] } },
  studies: { label: 'مؤهل', title: 'مؤهل إضافي', fields: { degree: ['المؤهل والاختصاص', 100], school: ['الجامعة أو الجهة المانحة', 90], year: ['سنة التخرج (اختياري)', 4] } },
};
const defaultName = 'عضو Elixir';

export let picture = '';
let pictureRevision = 0;

export function resetPicture() {
  pictureRevision++;
  picture = '';
  byId('memberPhoto').textContent = '';
}

export function welcome() {
  const name = String(store.member.user_metadata?.display_name || '').trim();
  byId('memberPhoto').innerHTML = avatar(picture, name);
  byId('identity').textContent = 'أهلاً بك، ' + (professionalName(store.member.user_metadata,name) || 'زميلنا');
}

export async function loadPicture() {
  const current = ++pictureRevision;
  try {
    const result = await api('/rest/v1/rpc/elixir_photo756', 'POST', { op: 'get', payload: null });
    if (current !== pictureRevision) return;
    picture = typeof result === 'string' ? result : '';
    welcome();
  } catch {
    if (current === pictureRevision) byId('memberPhoto').title = 'تعذّر تحميل الصورة';
  }
}

const cleanRows = (key, rows) =>
  (Array.isArray(rows) ? rows : [])
    .map(row => Object.fromEntries(Object.entries(histories[key].fields).map(([field, [, max]]) => [field, typeof row?.[field] === 'string' ? row[field].trim().slice(0, max) : ''])))
    .filter(row => Object.values(row).some(Boolean));

/** ينقل الملف المهني من بيانات الحساب إلى حالة الصفحة. */
export function readProfile(user) {
  const meta = user.user_metadata || {};
  const saved = meta.elixir_profile75 || {};
  const { profile } = store.data;
  Object.assign(profile, {
    name: String(meta.display_name || defaultName),
    role: String(meta.elixir_profession ?? (profile.role === 'معاينة' ? 'عضو' : profile.role)),
    city: String(meta.elixir_city ?? (profile.city === 'سوريا' ? '' : profile.city)),
    privacy: meta.elixir_visibility === 'private' ? 'private' : 'members',
  });
  for (const [key, [, max]] of Object.entries(details)) if (typeof saved[key] === 'string') profile[key] = saved[key].slice(0, max);
  for (const key of Object.keys(histories)) profile[key] = cleanRows(key, saved[key]);
}

function field(id, label, value, max, { required = false } = {}) {
  const text = esc(value || '');
  if (max > 120) return `<label>${label}<textarea rows="3" id="${id}" maxlength="${max}">${text}</textarea></label>`;
  const range = max === 4 ? `type="number" min="1900" max="${new Date().getFullYear()}"` : max === 2 ? 'type="number" min="0" max="90"' : 'type="text"';
  return `<label>${label}<input ${range} id="${id}" maxlength="${max}" value="${text}" ${required ? 'required' : ''}></label>`;
}

let rowSerial = 0;
function historyRow(key, row = {}) {
  const { label, title, fields } = histories[key];
  const prefix = 'row' + ++rowSerial + '_';
  return `<fieldset data-prefix="${prefix}"><legend>${title}</legend><div class="pair">${Object.entries(fields).map(([name, [caption, max]]) => field(prefix + name, caption, row[name], max)).join('')}</div>${button('إزالة ال' + label, 'removeHistory', { arg: key })}</fieldset>`;
}

export function openProfile() {
  const { member, data: { profile } } = store;
  if (!member) return;
  const detail = key => field('p-' + key, details[key][0], profile[key], details[key][1]);
  const history = key => `<div id="history-${key}">${cleanRows(key, profile[key]).map(row => historyRow(key, row)).join('')}</div>${button('＋ إضافة ' + histories[key].label, 'addHistory', { arg: key })}`;
  const group = (title, body, after = '') => `<fieldset><legend>${title}</legend><div class="pair">${body}</div>${after}</fieldset>`;
  openModal(`<form id="profileForm"><h2>تعديل الملف المهني</h2><p>يمكنك ترك الحقول الاختيارية فارغة. لا تُدخل بيانات مرضى أو أرقام وثائق.</p>
    <fieldset><legend>الصورة الشخصية</legend><div class="person"><div id="photoPreview" class="avatar large">${avatar(picture, profile.name)}</div><div class="row">${button('اختيار صورة', 'pickPhoto')}${button('إزالة الصورة', 'clearPhoto', { cls: 'quiet mini' })}<input id="photoFile" type="file" accept="image/jpeg,image/png,image/webp" hidden></div></div>
    <small id="photoHint" role="status">اختر صورة حتى 10 ميغابايت. تُقص من الوسط وتظهر للأعضاء حسب خصوصية ملفك.</small></fieldset>
    ${group('الهوية المهنية', `<label><input id="profileDoctor" type="checkbox" ${member.isStudent111||member.user_metadata?.elixir_paths111?.includes?.('student')?'disabled':professionalName(member.user_metadata,profile.name).startsWith('د. ') ? 'checked':''}> صيدلي/ة · أظهر «د.» في الرئيسية</label>` + field('pName', 'الاسم المهني *', member.user_metadata?.display_name, 80, { required: true }) + field('pRole', 'المسمى المهني', profile.role, 80) + field('pCity', 'المحافظة', profile.city, 60) +
      `<label>ظهور أول ثلاثة حقول في الدليل<select id="pPrivacy"><option value="members">للأعضاء</option><option value="private" ${profile.privacy === 'private' ? 'selected' : ''}>خاص</option></select></label>`)}
    <label>بريد تسجيل الدخول · خاص بحسابك<input dir="ltr" type="text" readonly value="${esc(member.email || '')}"></label><small>هذا البريد لا يظهر في دليل الأعضاء أو على منشوراتك.</small>
    <p class="muted">التفاصيل التالية تُحفظ في حسابك ولا تُعرض في دليل الأعضاء. اسم صاحب المنشور يظهر على منشوراته.</p><label>الجنس · اختياري<select id="p-gender"><option value="">غير محدد</option>${['ذكر','أنثى'].map(g=>`<option ${profile.gender===g?'selected':''}>${g}</option>`).join('')}</select></label>${detail('bio')}
    ${group('الخبرة والعمل', ['sector', 'experience', 'work', 'availability'].map(detail).join(''), history('jobs'))}${detail('interest')}
    ${group('الدراسة والمؤهلات', ['degree', 'university', 'year', 'languages'].map(detail).join(''), history('studies'))}${detail('skills')}${detail('training')}
    <div class="form-actions sticky"><span role="alert" class="error" id="profileError"></span><button type="submit">حفظ الملف</button>${button('إلغاء', 'closeModal', { cls: 'alt' })}</div></form>`);
  setupPhoto(byId('profileForm'));
  byId('profileForm').onsubmit = saveProfile;
}

/** الصورة المختارة ولم تُحفظ بعد: undefined دون تغيير، null إزالة. */
let photoEdit;

function setupPhoto(form) {
  photoEdit = undefined;
  const picker = byId('photoFile');
  const submit = form.querySelector('[type=submit]');
  let serial = 0;
  const choose = value => {
    photoEdit = value;
    byId('photoPreview').innerHTML = avatar(value, store.data.profile.name);
    byId('photoHint').textContent = value ? 'معاينة الصورة الجديدة. اضغط حفظ الملف لاعتمادها.' : 'ستُزال الصورة عند حفظ الملف.';
  };
  picker.onchange = async () => {
    const file = picker.files[0];
    if (!file) return;
    const current = ++serial;
    const live = () => current === serial && form.isConnected;
    submit.disabled = true;
    byId('photoHint').textContent = 'جارٍ تجهيز الصورة…';
    try {
      const prepared = await preparePicture(file);
      if (live()) choose(prepared);
    } catch {
      if (live()) byId('photoHint').textContent = 'تعذّرت قراءة الصورة. اختر JPG أو PNG أو WebP حتى 10 ميغابايت.';
    } finally {
      if (live()) {
        submit.disabled = false;
        picker.value = '';
      }
    }
  };
  form.addEventListener('clearphoto', () => {
    serial++;
    submit.disabled = false;
    picker.value = '';
    choose(null);
  });
}

/** يقرأ صفوف الخبرة أو الدراسة. يعيد null ويعرض السبب إذا كانت السنوات معكوسة. */
function readHistory(key) {
  const rows = [];
  for (const block of byId('history-' + key).children) {
    const { prefix } = block.dataset;
    const row = Object.fromEntries(Object.keys(histories[key].fields).map(name => [name, byId(prefix + name).value.trim()]));
    if (row.from && row.to && Number(row.to) < Number(row.from)) {
      byId('profileError').textContent = 'سنة نهاية الخبرة تسبق سنة البدء. راجع التاريخين.';
      byId(prefix + 'to').focus();
      return null;
    }
    rows.push(row);
  }
  return cleanRows(key, rows);
}

async function saveProfile(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const error = byId('profileError');
  const extra = Object.fromEntries(Object.keys(details).map(key => [key, byId('p-' + key).value.trim()]));
  for (const key of Object.keys(histories)) {
    extra[key] = readHistory(key);
    if (!extra[key]) return;
  }
  const [rawName, role, city] = ['pName', 'pRole', 'pCity'].map(id => byId(id).value.trim());
  const privacy = byId('pPrivacy').value;
  const doctor = !byId('profileDoctor').disabled && byId('profileDoctor').checked;
  const name = doctor ? cleanName(rawName) : rawName;
  const invalidName = nameProblem(name);
  if (invalidName) return void (error.textContent = invalidName);

  const started = version;
  const edit = photoEdit;
  const controls = form.querySelectorAll('button, input[type=file]');
  controls.forEach(control => { control.disabled = true; });
  let detailsSaved = false;
  try {
    const user = await api('/auth/v1/user', 'PUT', { data: { display_name: name, elixir_doctor: doctor, elixir_profession: role, elixir_city: city, elixir_visibility: privacy, elixir_profile75: extra } });
    if (started !== version) return;
    user.isStudent111=store.member.isStudent111;
    store.member = user;
    Object.assign(store.data.profile, extra, { name, role, city, privacy });
    detailsSaved = true;
    resetDirectory();
    welcome();
    saveLocal();
    if (edit !== undefined) {
      pictureRevision++;
      const result = await api('/rest/v1/rpc/elixir_photo756', 'POST', { op: edit ? 'put' : 'remove', payload: edit });
      if (started !== version) return;
      if ((result || null) !== edit) throw new Error('photo');
      picture = result || '';
      welcome();
    }
    if (form.isConnected) closeModal();
    render();
    if (store.tab === 'people') loadDirectory();
    notify('تم حفظ الملف المهني في حسابك.');
  } catch (failure) {
    if (!form.isConnected) return;
    error.textContent = detailsSaved ? 'تم حفظ بيانات الملف، وتعذّر تأكيد تغيير الصورة. أعد الحفظ.' : reason(failure);
    controls.forEach(control => { control.disabled = false; });
  }
}

actions('click', {
  openProfile,
  pickPhoto: () => byId('photoFile').click(),
  clearPhoto: () => byId('profileForm').dispatchEvent(new Event('clearphoto')),
  addHistory: ({ arg }) => {
    if (!Object.hasOwn(histories, arg)) return;
    const list = byId('history-' + arg);
    list.insertAdjacentHTML('beforeend', historyRow(arg));
    list.lastElementChild.querySelector('input').focus();
  },
  removeHistory: ({ node, arg }) => {
    const block = node.closest('fieldset');
    if ([...block.querySelectorAll('input,textarea')].some(input => input.value.trim()) && !confirm('إزالة هذه البيانات عند حفظ الملف؟')) return;
    block.remove();
    document.querySelector(`[data-click="addHistory"][data-arg="${CSS.escape(arg)}"]`)?.focus();
  },
});
