import { officeScene } from './office.js';

const $ = (selector) => document.querySelector(selector);
let board;
let github = ''; // dòng tình trạng GitHub, hiện trong TV tiến độ

// Mọi nội dung từ Notion và AI đều đưa vào bằng textContent, không dùng innerHTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}

// Cùng khóa sessionStorage với web báo cáo, nên đăng nhập một lần dùng được cả hai.
const AUTH_KEY = 'finsight_auth';
const REMEMBER_KEY = 'finsight_remember';
let auth = null;
function readAuth() {
  try {
    return JSON.parse(sessionStorage.getItem(AUTH_KEY) ?? localStorage.getItem(REMEMBER_KEY));
  } catch {
    return auth;
  }
}
// remember: lưu thêm vào localStorage. Chỉ dùng với mã đăng nhập, không bao giờ với mật khẩu.
function saveAuth(value, remember = false) {
  auth = value;
  try {
    if (value) sessionStorage.setItem(AUTH_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(AUTH_KEY);
    if (value && remember) localStorage.setItem(REMEMBER_KEY, JSON.stringify(value));
    else localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // trình duyệt chặn storage: chỉ giữ trong bộ nhớ
  }
}
function basic({ username, password }) {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  return `Basic ${btoa(String.fromCharCode(...bytes))}`;
}

async function api(path, body) {
  const current = readAuth();
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(current && { Authorization: basic(current) }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: `Lỗi ${res.status}` }));
  if (res.status === 401) {
    saveAuth(null); // mã hết hạn hoặc mật khẩu đã đổi
    showLogin();
  }
  if (!res.ok) throw new Error(data.error);
  return data;
}

function showLogin() {
  $('#app').hidden = true;
  $('#login').hidden = false;
}

const report = (err) => { $('#error').textContent = err.message; };
const button = (label, onclick, props = {}) =>
  el('button', { type: 'button', textContent: label, onclick: () => Promise.resolve(onclick()).catch((e) => openDialog('Lỗi', el('p', { textContent: e.message }))), ...props });

function openDialog(title, ...content) {
  $('#dialog-title').textContent = title;
  $('#dialog-body').replaceChildren(...content);
  if (!$('#dialog').open) $('#dialog').showModal();
}

function copyable(text) {
  const area = el('textarea', { value: text, rows: 14 });
  const copy = button('Copy', async () => {
    try {
      await navigator.clipboard.writeText(area.value);
      copy.textContent = 'Đã copy';
    } catch {
      area.select();
      copy.textContent = 'Nhấn Ctrl+C để copy';
    }
  });
  return el('div', {}, area, el('div', { className: 'row' }, copy,
    el('a', { href: 'https://claude.ai/new', target: '_blank', rel: 'noopener', textContent: 'Mở Claude' })));
}

async function showPacket(body) {
  const { text } = await api('/api/office/packet', body);
  const account = board.staff?.[body.roleId]?.account;
  const hint = account ? `Copy rồi dán vào chat Claude của tài khoản: ${account}` : 'Copy rồi dán vào chat Claude của vai này.';
  openDialog('Phiếu giao việc', el('p', { textContent: hint }), copyable(text));
}

async function intern(job, extra = {}) {
  scene.busy(true);
  openDialog('Thực tập sinh', el('p', { textContent: 'Đang làm...' }));
  try {
    return await api('/api/office/intern', { job, ...extra });
  } finally {
    scene.busy(false);
  }
}

// Kết quả dạng chữ của thực tập sinh, gửi được qua Telegram khi bạn bấm.
function showText(out) {
  const send = board.telegram && button('Gửi Telegram', async () => {
    send.disabled = true;
    try {
      await api('/api/office/notify', { text: out.text });
      send.textContent = 'Đã gửi';
    } catch (err) {
      send.disabled = false;
      throw err;
    }
  });
  openDialog(`Thực tập sinh (${out.model})`, el('pre', { textContent: out.text }), send);
}

function showDrafts(drafts, model) {
  const cards = drafts.map((draft) => {
    const title = el('input', { value: draft.title });
    const category = el('select', {}, ...board.categories.map((c) => el('option', { value: c, textContent: c })));
    category.value = draft.category;
    const content = el('textarea', { value: draft.content, rows: 4 });
    const create = button('Duyệt và tạo task', async () => {
      create.disabled = true;
      try {
        await api('/api/office/task/create', { title: title.value, category: category.value, content: content.value });
        create.textContent = 'Đã tạo';
        await refresh();
      } catch (err) {
        create.disabled = false;
        throw err;
      }
    });
    return el('fieldset', {}, title, category, content, create);
  });
  openDialog(`Task nháp (${model})`, ...(cards.length ? cards : [el('p', { textContent: 'Không soạn được task nào, hãy mô tả rõ hơn.' })]));
}

async function openTask(id) {
  const task = await api(`/api/office/task?id=${encodeURIComponent(id)}`);
  const role = board.roles.find((r) => r.category === task.category);
  const status = el('select', {}, ...board.statuses.map((s) => el('option', { value: s, textContent: s })));
  status.value = task.status;
  const feedback = el('textarea', { value: task.feedback, rows: 3, placeholder: 'Phản hồi (bắt buộc khi Cần sửa)' });
  const note = el('textarea', { rows: 5, hidden: true });
  const ask = async (job) => {
    const out = await intern(job, { taskId: id });
    await openTask(id);
    const box = $('#dialog-body textarea[data-note]');
    box.hidden = false;
    box.value = out.text;
  };
  note.dataset.note = '1';

  openDialog(task.title,
    el('p', { textContent: `${task.category} · ${task.status}${task.branch ? ` · ${task.branch}` : ''}` }),
    task.url && el('a', { href: task.url, target: '_blank', rel: 'noopener', textContent: 'Mở trong Notion' }),
    el('pre', { textContent: task.content || '(chưa có mô tả)' }),
    task.result && el('p', { textContent: `Kết quả: ${task.result}` }),
    el('div', { className: 'row' },
      role && button('Tạo phiếu giao việc', () => showPacket({ roleId: role.id, taskId: id, note: note.value })),
      board.interns && button('Thực tập sinh ghi chú', () => ask('ghi-chu')),
      board.interns && button('Thực tập sinh kiểm tra', () => ask('kiem-tra'))),
    note,
    el('h3', { textContent: 'Cập nhật (ghi vào Notion)' }),
    status, feedback,
    button('Lưu', async () => {
      if (!confirm(`Ghi trạng thái "${status.value}" vào task này?`)) return;
      await api('/api/office/task/update', { id, status: status.value, feedback: feedback.value });
      $('#dialog').close();
      await refresh();
    }));
}

function openNotes() {
  const unread = board.note === null;
  const area = el('textarea', { value: board.note ?? '', rows: 10, maxLength: 2000, disabled: unread, placeholder: 'Ghi việc cần nhớ, mỗi ý một dòng' });
  const save = button('Lưu', async () => {
    await api('/api/office/notes', { text: area.value });
    $('#dialog').close();
    await refresh();
  }, { disabled: unread });
  openDialog('Bảng trắng', unread && el('p', { textContent: 'Chưa đọc được ghi chú, thử lại sau.' }), area, save);
}

function editProfile(role) {
  const profile = board.staff[role.id];
  const field = (label, key, props) => {
    const input = el(props.rows ? 'textarea' : 'input', { ...props, value: profile[key] });
    return { key, input, node: el('label', {}, label, input) };
  };
  const fields = [
    field('Tên nhân viên', 'name', { maxLength: 40, placeholder: 'Ví dụ: An' }),
    field('Tài khoản Claude đang dùng', 'account', { maxLength: 120, placeholder: 'Email hoặc tên gợi nhớ, KHÔNG nhập mật khẩu' }),
    field('Ghi chú riêng (chỉ bạn xem)', 'note', { rows: 3, maxLength: 1000 }),
    field('Dặn dò (chèn vào phiếu giao việc)', 'brief', { rows: 3, maxLength: 1000 }),
  ];
  openDialog(`Hồ sơ ${role.name}`, ...fields.map((f) => f.node), el('div', { className: 'row' },
    button('Lưu', async () => {
      await api('/api/office/staff', { roleId: role.id, profile: Object.fromEntries(fields.map((f) => [f.key, f.input.value])) });
      await refresh();
      openFiles(role.id);
    }),
    button('← Quay lại', () => openFiles(role.id))));
}

const FILE_TABS = [['dp', 'Điều phối'], ['be', 'Logic'], ['fe', 'Giao diện'], ['db', 'Dữ liệu'], ['tt', 'Thực tập sinh']];
let internDraft = ''; // giữ nội dung đang gõ khi đóng mở hồ sơ

function roleDetail(role) {
  const profile = board.staff?.[role.id];
  const task = board.tasks.find((t) => t.id === role.taskId);
  const info = profile && el('div', {},
    el('p', { className: 'who', textContent: profile.account ? `👤 ${profile.name || 'Nhân viên'} · ${profile.account}` : '👤 Chưa gắn tài khoản' }),
    profile.note && el('p', { textContent: `Ghi chú: ${profile.note}` }),
    profile.brief && el('p', { textContent: `Dặn dò: ${profile.brief}` }),
    button('Sửa hồ sơ', () => editProfile(role)));
  let work;
  if (role.id === 'dp') {
    work = el('div', { className: 'row' },
      button('Chia task', () => showPacket({ roleId: 'dp', mode: 'chia' })),
      button('Tích hợp', () => showPacket({ roleId: 'dp', mode: 'tich-hop' })),
      button('Báo cáo', () => showPacket({ roleId: 'dp', mode: 'bao-cao' })));
  } else if (task) {
    work = el('div', {},
      el('p', { textContent: `Việc hiện tại: ${task.title} (${task.status})` }),
      el('div', { className: 'row' },
        button('Giao cho Claude', () => showPacket({ roleId: role.id, taskId: task.id })),
        button('Xem', () => openTask(task.id))));
  } else {
    work = el('p', { textContent: 'Chưa có việc sẵn sàng.' });
  }
  return [el('h3', { textContent: role.name }), work, info];
}

function internDetail() {
  const input = el('textarea', {
    rows: 4, value: internDraft, placeholder: 'Dán log lỗi, câu hỏi cần tra cứu, hoặc mô tả việc cần chia task',
    oninput: () => { internDraft = input.value; },
  });
  const job = (label, id) => button(label, async () => {
    const out = await intern(id, { input: internDraft });
    if (out.drafts) showDrafts(out.drafts, out.model);
    else showText(out);
  }, { disabled: !board.interns });
  return [
    el('h3', { textContent: 'THỰC TẬP SINH' }),
    !board.interns && el('p', { textContent: 'Chưa có thực tập sinh (thiếu GEMINI_API_KEY).' }),
    el('div', { className: 'row' }, job('Tóm tắt tiến độ', 'tom-tat'), job('Đọc log lỗi', 'doc-loi'),
      job('Soạn task nháp', 'soan-task'), job('Tra cứu tin', 'tra-cuu')),
    input,
  ];
}

function openFiles(id = 'dp') {
  if (!board) return;
  const role = board.roles.find((r) => r.id === id);
  openDialog('Hồ sơ nhân viên',
    el('div', { className: 'row files' }, ...FILE_TABS.map(([key, label]) =>
      button(label, () => openFiles(key), { ariaPressed: String(key === id) }))),
    ...(role ? roleDetail(role) : internDetail()).filter(Boolean));
}

function openProgress() {
  if (!board) return;
  const setup = board.canSetup && el('form', {
    id: 'setup', className: 'row',
    onsubmit: async (event) => {
      event.preventDefault();
      try {
        await api('/api/office/setup-notion', { page: event.target.elements.page.value });
        await refresh();
        openProgress();
      } catch (err) {
        openDialog('Lỗi', el('p', { textContent: err.message }));
      }
    },
  }, el('input', { name: 'page', placeholder: 'Dán link trang Notion của dự án', required: true }), el('button', { textContent: 'Tạo bảng Tasks' }));
  openDialog('Tiến độ dự án',
    ...[setup,
      ...board.progress.map((p) => el('label', { className: 'progress' },
        el('span', { textContent: `${p.category}: ${p.done}/${p.total} (${p.percent}%)` }),
        el('progress', { max: 100, value: p.percent }))),
      github && el('p', { textContent: github }),
      el('h3', { textContent: 'Danh sách task' }),
      el('div', { className: 'board' }, ...board.statuses.map((status) => {
        const items = board.tasks.filter((t) => t.status === status);
        return el('div', { className: 'column' }, el('h3', { textContent: `${status} (${items.length})` }),
          ...items.map((t) => button(t.title, () => openTask(t.id), {
            className: 'task',
            title: t.waiting.length ? `Chờ: ${t.waiting.join(', ')}` : t.category,
          })));
      })),
    ].filter(Boolean));
}

function actorFor(role) {
  if (role.id === 'dp') {
    const waiting = board.tasks.filter((t) => t.status === 'Chờ tích hợp').length;
    return { state: waiting ? 'work' : 'idle', label: waiting ? `${waiting} chờ gộp` : '' };
  }
  const mine = board.tasks.filter((t) => t.category === role.category);
  const doing = mine.find((t) => t.status === 'Doing');
  if (doing) return { state: 'work', label: doing.title };
  const stuck = mine.find((t) => t.status === 'Blocked' || t.status === 'Cần sửa');
  return stuck ? { state: 'help', label: stuck.title } : { state: 'idle', label: '' };
}

function render() {
  $('#banner').textContent = [board.demo && 'DỮ LIỆU MẪU (chưa nối Notion)', !board.interns && 'Chưa có thực tập sinh (thiếu GEMINI_API_KEY)']
    .filter(Boolean).join(' · ');
  scene.note(board.note ?? '');
  scene.progress(board.progress);
  scene.names(Object.fromEntries(Object.entries(board.staff ?? {}).map(([id, p]) => [id, p.name])));
  scene.update(Object.fromEntries(board.roles.map((r) => [r.id, actorFor(r)])));
}

async function refreshGithub() {
  const data = await api('/api/office/github');
  github = !data ? '' : data.error ? `GitHub: ${data.error}` : [
    ...data.branches.map((b) => `${b.branch}: ${b.ahead === null ? 'chưa có' : `${b.ahead} commit chờ gộp`}`),
    data.build && `Build main: ${data.build.state}`,
  ].filter(Boolean).join(' · ');
}

async function refresh() {
  board = await api('/api/office/board');
  $('#login').hidden = true;
  $('#app').hidden = false;
  $('#error').textContent = '';
  render();
}

const scene = officeScene($('#office'), {
  onPick: (id) => openFiles(id),
  // Boss nhấn Enter cạnh một người: mở luôn phiếu giao việc, chưa có việc thì mở hồ sơ.
  onAct: (id) => {
    const taskId = board?.roles.find((r) => r.id === id)?.taskId;
    if (id !== 'dp' && !taskId) return openFiles(id);
    showPacket(id === 'dp' ? { roleId: 'dp', mode: 'chia' } : { roleId: id, taskId })
      .catch((e) => openDialog('Lỗi', el('p', { textContent: e.message })));
  },
  onBoard: () => board && openNotes(),
  onTv: openProgress,
  onFiles: () => openFiles(),
});
$('#open-notes').onclick = openNotes;

let inMeeting = scene.inMeeting;
function showMeeting() {
  $('#meeting').textContent = inMeeting ? '✅ Kết thúc họp' : '🪑 Họp';
  $('#meeting').setAttribute('aria-pressed', String(inMeeting));
}
showMeeting();
$('#meeting').onclick = () => {
  inMeeting = !inMeeting;
  scene.meeting(inMeeting);
  showMeeting();
  if (inMeeting) $('#office').scrollIntoView({ block: 'end', behavior: 'smooth' });
};

// Kiểm tra tài khoản rồi mở văn phòng. Tài khoản thường được đưa sang web báo cáo.
async function enter() {
  const me = await api('/api/me');
  if (!me.isAdmin) return location.replace('/report/');
  await refresh();
  refreshGithub().catch(report);
}

function closeReport() {
  $('#report').hidden = true;
}

$('#open-report').onclick = () => {
  if (!$('#report iframe')) {
    $('#report').append(el('iframe', { src: '/report/', title: 'Web báo cáo FinSight' }));
  }
  $('#report').hidden = false;
};
$('#close-report').onclick = closeReport;

function signOut() {
  saveAuth(null);
  closeReport();
  $('#report iframe')?.remove();
  showLogin();
}
$('#logout').onclick = signOut;
// Đăng xuất bên web báo cáo (trong khung) hoặc ở tab khác thì văn phòng cũng đăng xuất.
window.addEventListener('storage', (event) => {
  if ([AUTH_KEY, REMEMBER_KEY].includes(event.key) && !event.newValue && !readAuth()) signOut();
});

$('#toggle-password').onclick = (event) => {
  const show = $('#password').type === 'password';
  $('#password').type = show ? 'text' : 'password';
  event.target.textContent = show ? 'Ẩn' : 'Hiện';
  event.target.setAttribute('aria-pressed', String(show));
};

$('#login').onsubmit = async (event) => {
  event.preventDefault();
  const submit = $('#login-submit');
  submit.disabled = true;
  submit.textContent = 'Đang vào...';
  $('#login-error').textContent = '';
  const username = $('#email').value.trim();
  saveAuth({ username, password: $('#password').value });
  try {
    if ($('#remember').checked) {
      const { token } = await api('/api/remember', {});
      saveAuth({ username, password: token }, true);
    }
    await enter();
    $('#password').value = '';
  } catch (err) {
    saveAuth(null);
    $('#login-error').textContent = err.message;
  } finally {
    submit.disabled = false;
    submit.textContent = 'Vào văn phòng';
  }
};

if (readAuth()) enter().catch(report);
else showLogin();
// Chỉ hỏi Notion khi đang có người xem.
setInterval(() => {
  if (!document.hidden && !$('#app').hidden) refresh().then(refreshGithub).catch(report);
}, 30000);
