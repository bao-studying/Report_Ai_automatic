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
  $('#dialog').className = '';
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
    el('p', { textContent: [task.category, task.area, task.status, task.priority && `Ưu tiên ${task.priority}`, task.branch].filter(Boolean).join(' · ') }),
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

// Màu theo hạng mục và trạng thái, dùng chung cho TV tiến độ và hồ sơ.
const COLORS = { 'Dữ liệu': '#e8b94a', Logic: '#6fd08c', 'Giao diện': '#6fb4ff' };
const STATUS_COLORS = { 'To do': '#9aa3bb', Doing: '#e8b94a', 'Chờ tích hợp': '#b79cff', Done: '#6fd08c', Blocked: '#ff8f87', 'Cần sửa': '#ffab6b' };

function chip(text, color) {
  const node = el('span', { className: 'chip', textContent: text });
  if (color) node.style.setProperty('--tone', color);
  return node;
}
const card = (title, ...content) => el('section', { className: 'card' }, title && el('h3', { textContent: title }), ...content.filter(Boolean));
// Ảnh chân dung cắt từ bộ hình nhân vật đang đi lại trên map.
function avatar(id) {
  const node = el('span', { className: 'avatar', ariaHidden: 'true' });
  node.style.backgroundImage = `url(pixel/char_${id}.png)`;
  return node;
}

function roleDetail(role) {
  const profile = board.staff?.[role.id];
  const task = board.tasks.find((t) => t.id === role.taskId);
  let work;
  if (role.id === 'dp') {
    work = card('Điều phối công việc', el('div', { className: 'actions' },
      button('Chia task', () => showPacket({ roleId: 'dp', mode: 'chia' }), { className: 'primary' }),
      button('Tích hợp', () => showPacket({ roleId: 'dp', mode: 'tich-hop' })),
      button('Báo cáo', () => showPacket({ roleId: 'dp', mode: 'bao-cao' }))));
  } else if (task) {
    work = card('Việc hiện tại',
      el('p', { className: 'title' }, chip(task.status, STATUS_COLORS[task.status]), ` ${task.title}`),
      el('div', { className: 'actions' },
        button('Giao cho Claude', () => showPacket({ roleId: role.id, taskId: task.id }), { className: 'primary' }),
        button('Xem chi tiết', () => openTask(task.id))));
  } else {
    work = card('Việc hiện tại', el('p', { className: 'muted', textContent: 'Chưa có việc sẵn sàng.' }));
  }
  const line = (label, value) => [el('dt', { textContent: label }), el('dd', { textContent: value || '—' })];
  const info = profile && card('Hồ sơ',
    el('dl', {}, ...line('Nhân viên', profile.name), ...line('Tài khoản Claude', profile.account),
      ...line('Ghi chú', profile.note), ...line('Dặn dò', profile.brief)),
    el('div', { className: 'actions' }, button('Sửa hồ sơ', () => editProfile(role))));
  return [work, info];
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
    !board.interns && el('p', { className: 'error', textContent: 'Chưa có thực tập sinh (thiếu GEMINI_API_KEY).' }),
    card('Nội dung giao', input),
    card('Chọn việc', el('div', { className: 'actions' }, job('Tóm tắt tiến độ', 'tom-tat'), job('Đọc log lỗi', 'doc-loi'),
      job('Soạn task nháp', 'soan-task'), job('Tra cứu tin', 'tra-cuu'))),
  ];
}

function openFiles(id = 'dp') {
  if (!board) return;
  const role = board.roles.find((r) => r.id === id);
  const people = FILE_TABS.map(([key, label]) => {
    const name = board.staff?.[key]?.name;
    const person = button('', () => openFiles(key), { className: 'person', ariaPressed: String(key === id) });
    person.append(avatar(key), el('span', {}, el('b', { textContent: label }),
      el('small', { textContent: name || (key === 'tt' ? 'Gemini' : 'Chưa đặt tên') })));
    return person;
  });
  const heading = el('div', { className: 'heading' }, avatar(id), el('div', {},
    el('h3', { textContent: role?.name ?? 'THỰC TẬP SINH' }),
    el('small', { className: 'muted', textContent: role?.dirs ?? 'Soạn nháp, bạn duyệt mới ghi' })));
  openDialog('Hồ sơ nhân viên', el('div', { className: 'files' },
    el('nav', { className: 'people', ariaLabel: 'Nhân viên' }, ...people),
    el('div', { className: 'detail' }, heading, ...(role ? roleDetail(role) : internDetail()).filter(Boolean))));
  $('#dialog').className = 'wide';
}

// Ô nối dự án Notion: bảng Tasks ở đó là nguồn việc cho cả văn phòng.
function notionPanel() {
  const { connected, hasToken, canSaveToken, error } = board.notion;
  const message = el('p', { className: 'error', role: 'alert' });
  const token = el('input', { type: 'password', autocomplete: 'off', disabled: !canSaveToken, placeholder: hasToken ? 'Để trống nếu giữ token hiện tại' : 'ntn_...', required: !hasToken });
  const page = el('input', { placeholder: 'https://www.notion.so/...', required: true });
  const submit = el('button', { className: 'primary', textContent: connected ? 'Đổi dự án' : 'Nối dự án' });
  const form = el('form', {
    onsubmit: async (event) => {
      event.preventDefault();
      if (connected && !confirm('Đổi sang bảng Tasks khác? Văn phòng sẽ lấy việc từ bảng mới.')) return;
      submit.disabled = true;
      submit.textContent = 'Đang nối...';
      message.textContent = '';
      try {
        await api('/api/office/setup-notion', { page: page.value, token: token.value, replace: true });
        await refresh();
        openProgress();
      } catch (err) {
        message.textContent = err.message;
        submit.disabled = false;
        submit.textContent = connected ? 'Đổi dự án' : 'Nối dự án';
      }
    },
  },
  el('label', {}, 'Link trang dự án hoặc bảng Tasks', page),
  el('label', {}, 'Notion token', token),
  el('p', { className: 'muted' },
    'Tạo token tại ',
    el('a', { href: 'https://www.notion.so/my-integrations', target: '_blank', rel: 'noopener', textContent: 'Notion integrations' }),
    ', rồi mở trang dự án → ··· → Connections để thêm integration.'),
  !canSaveToken && el('p', { className: 'muted', textContent: 'Muốn lưu token tại đây, thêm biến CONFIG_SECRET trên Render.' }),
  message, submit);
  const state = error ? chip('Lỗi kết nối', STATUS_COLORS.Blocked)
    : connected ? chip('Đã nối', STATUS_COLORS.Done) : chip('Chưa nối · đang dùng dữ liệu mẫu', STATUS_COLORS.Doing);
  return card(null,
    el('div', { className: 'between' }, el('h3', { textContent: 'Dự án Notion' }), state),
    error && el('p', { className: 'error', textContent: error }),
    connected ? el('details', { open: Boolean(error) }, el('summary', { textContent: 'Đổi dự án' }), form) : form);
}

function meter(label, done, total, percent, color) {
  const bar = el('progress', { max: 100, value: percent, ariaLabel: label });
  const node = el('div', { className: 'card meter' }, el('small', { textContent: label }),
    el('strong', { textContent: `${percent}%` }), bar, el('small', { className: 'muted', textContent: `${done}/${total} task xong` }));
  node.style.setProperty('--tone', color);
  return node;
}

// Tổng quan: trang dự án trên Notion, đọc trang con ngay tại đây.
async function openOverview() {
  openDialog('Tổng quan dự án', el('p', { textContent: 'Đang đọc từ Notion...' }));
  const data = await api('/api/office/project');
  if (!data.title) {
    openDialog('Tổng quan dự án', el('p', { textContent: 'Chưa nối dự án Notion. Nối trong TV tiến độ.' }));
    return;
  }
  const external = (url, label) => el('a', { href: url, target: '_blank', rel: 'noopener', textContent: label });
  const readPage = async (item) => {
    const page = await api(`/api/office/project/page?id=${encodeURIComponent(item.id)}`);
    openDialog(page.title,
      el('div', { className: 'actions' }, button('← Tổng quan', openOverview), external(item.url, 'Mở trên Notion')),
      el('p', { className: 'doc', textContent: page.content || 'Trang chưa có nội dung.' }));
    $('#dialog').className = 'wide';
  };
  openDialog('Tổng quan dự án',
    card(data.title, data.intro && el('p', { className: 'doc', textContent: data.intro }), external(data.url, 'Mở trang dự án trên Notion')),
    card('Tài liệu', el('div', { className: 'actions' }, ...data.items.map((item) =>
      item.type === 'page' ? button(`📄 ${item.title}`, () => readPage(item)) : external(item.url, `🗃️ ${item.title} ↗`)))));
  $('#dialog').className = 'wide';
}

let taskTab = ''; // tab đang xem, giữ lại khi đóng mở TV

// Mỗi trạng thái một tab kèm số việc; bấm tab nào hiện danh sách của tab đó.
function taskTabs() {
  const of = (status) => board.tasks.filter((t) => t.status === status);
  taskTab ||= ['Doing', 'Chờ tích hợp', 'Cần sửa', 'Blocked', 'To do'].find((s) => of(s).length) ?? 'To do';
  const tabs = el('div', { className: 'tabs', role: 'tablist', ariaLabel: 'Trạng thái task' });
  const list = el('section', { className: 'group', role: 'tabpanel' });
  const show = (status) => {
    taskTab = status;
    for (const tab of tabs.children) tab.ariaSelected = String(tab.dataset.status === status);
    const items = of(status);
    list.replaceChildren(...(items.length ? items.map((t) => {
      const row = button('', () => openTask(t.id), { className: 'task' });
      row.append(el('span', { textContent: t.title }), t.category ? chip(t.category, COLORS[t.category]) : '',
        ...(t.waiting.length ? [el('small', { className: 'muted', textContent: `Chờ: ${t.waiting.join(', ')}` })] : []));
      return row;
    }) : [el('p', { className: 'muted', textContent: `Không có việc nào ở mục ${status}.` })]));
  };
  for (const status of board.statuses) {
    const tab = button(status, () => show(status), { role: 'tab' });
    tab.dataset.status = status;
    tab.style.setProperty('--tone', STATUS_COLORS[status]);
    tab.append(el('b', { textContent: of(status).length }));
    tabs.append(tab);
  }
  show(taskTab);
  return el('div', {}, tabs, list);
}

function openProgress() {
  if (!board) return;
  const done = board.tasks.filter((t) => t.status === 'Done').length;
  const total = board.tasks.length; // gồm cả task Điều phối
  // Chưa nối hoặc lỗi Notion thì ô nối dự án phải ở trên cùng; bình thường thì xuống cuối.
  const notion = notionPanel();
  const needsSetup = !board.notion.connected || board.notion.error;
  openDialog('Tiến độ dự án',
    needsSetup ? notion : '',
    el('h3', { textContent: `Danh sách task (${board.tasks.length})` }),
    taskTabs(),
    el('div', { className: 'meters' },
      meter('Toàn dự án', done, total, total ? Math.round((done * 100) / total) : 0, '#eceff7'),
      ...board.progress.map((p) => meter(p.category, p.done, p.total, p.percent, COLORS[p.category]))),
    ...(github ? [el('p', { className: 'muted', textContent: github })] : []),
    board.notion.connected ? button('📘 Tổng quan dự án', openOverview) : '',
    needsSetup ? '' : notion);
  $('#dialog').className = 'wide';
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
  if (stuck) return { state: 'help', label: stuck.title };
  const pending = mine.find((t) => t.status === 'Chờ tích hợp');
  return pending ? { state: 'merge', label: pending.title } : { state: 'idle', label: '' };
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
    data.moved?.length && `Vừa chuyển sang chờ tích hợp: ${data.moved.join(', ')}`,
    data.syncError && `Không cập nhật được Notion: ${data.syncError}`,
  ].filter(Boolean).join(' · ');
  if (data?.moved?.length) await refresh();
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
  onPc: openComputer,
  // Gợi ý việc đang đứng cạnh, hiện thành nút bấm cho màn hình cảm ứng.
  onNear: (hint) => {
    $('#act').hidden = !hint;
    $('#act').textContent = hint ? `⏎ ${hint[0].toUpperCase()}${hint.slice(1)}` : '';
  },
});
$('#act').onclick = () => scene.act();

// Máy tính của Boss: mọi khung quản lý nằm ở đây, mở khi Boss đứng cạnh máy trong phòng Boss.
function openComputer() {
  if (!board) return;
  document.activeElement?.blur();
  drawDesktop();
  $('#computer').hidden = false;
  scene.computer(true);
  $('#close-computer').focus();
}
function closeComputer() {
  closeReport();
  $('#computer').hidden = true;
  scene.computer(false);
  $('#office').focus({ preventScroll: true });
}
$('#close-computer').onclick = closeComputer;
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('#computer').hidden && !$('#dialog').open) {
    if ($('#report').hidden) closeComputer();
    else closeReport();
  }
});
$('#computer').addEventListener('click', (event) => {
  if (event.target === $('#computer')) closeComputer();
});

let inMeeting = scene.inMeeting;
function drawDesktop() {
  const icon = (emoji, label, onclick) => {
    const node = button('', onclick);
    node.append(el('span', { textContent: emoji, ariaHidden: 'true' }), el('small', { textContent: label }));
    return node;
  };
  $('#desktop').replaceChildren(
    icon('📊', 'Báo cáo FinSight', openReport),
    icon('📈', 'Tiến độ dự án', () => openProgress()),
    icon('📘', 'Tổng quan dự án', () => openOverview()),
    icon('🗂️', 'Hồ sơ nhân viên', () => openFiles()),
    icon('📝', 'Bảng ghi chú', () => openNotes()),
    icon(inMeeting ? '✅' : '🪑', inMeeting ? 'Kết thúc họp' : 'Gọi họp', () => {
      inMeeting = !inMeeting;
      scene.meeting(inMeeting);
      closeComputer();
    }),
    icon('🚪', 'Đăng xuất', signOut));
}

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

function openReport() {
  if (!$('#report iframe')) {
    $('#report').append(el('iframe', { src: '/report/', title: 'Web báo cáo FinSight' }));
  }
  $('#report').hidden = false;
}
$('#close-report').onclick = closeReport;

function signOut() {
  saveAuth(null);
  closeReport();
  $('#report iframe')?.remove();
  $('#computer').hidden = true;
  scene.computer(false);
  showLogin();
}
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
