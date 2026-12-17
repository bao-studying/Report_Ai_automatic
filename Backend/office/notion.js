// Đọc/ghi bảng Tasks qua Notion API.
const { CATEGORIES, STATUSES } = require('./rules');

const API = 'https://api.notion.com/v1';
const VERSION = '2025-09-03';

const plain = (rich = []) => rich.map((r) => r.plain_text ?? r.text?.content ?? '').join('');
// Notion giới hạn 2000 ký tự mỗi đoạn.
const rich = (text) => (String(text).match(/[\s\S]{1,2000}/g) ?? []).map((content) => ({ text: { content } }));

function toTask(page) {
  const p = page.properties;
  const deps = p['Phụ thuộc'];
  return {
    id: page.id,
    url: page.url,
    title: plain(p['Tên']?.title) || '(không tên)',
    category: p['Hạng mục']?.select?.name ?? '',
    status: p['Trạng thái']?.select?.name ?? 'To do',
    deps:
      deps?.type === 'relation'
        ? deps.relation.map((r) => r.id)
        : plain(deps?.rich_text).split(',').map((s) => s.trim()).filter(Boolean),
    result: plain(p['Kết quả']?.rich_text),
    feedback: plain(p['Phản hồi']?.rich_text),
    readMore: plain(p['Đọc thêm']?.rich_text),
    branch: plain(p['Nhánh']?.rich_text),
  };
}

function notionClient(token, fetchImpl = fetch) {
  return async function call(path, method = 'GET', body) {
    const res = await fetchImpl(API + path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Notion-Version': VERSION,
        'Content-Type': 'application/json',
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Notion ${res.status}: ${data.message ?? 'lỗi không rõ'}`);
    return data;
  };
}

function notionStore({ token, dataSourceId, fetchImpl }) {
  const call = notionClient(token, fetchImpl);

  async function blockText(id, depth = 0) {
    const lines = [];
    let cursor;
    do {
      const q = cursor ? `&start_cursor=${cursor}` : '';
      const page = await call(`/blocks/${id}/children?page_size=100${q}`);
      for (const b of page.results) {
        const text = plain(b[b.type]?.rich_text);
        if (text) lines.push('  '.repeat(depth) + (/list_item|to_do/.test(b.type) ? '- ' : '') + text);
        if (b.has_children && depth < 2 && b.type !== 'child_page') lines.push(await blockText(b.id, depth + 1));
      }
      cursor = page.has_more ? page.next_cursor : null;
    } while (cursor);
    return lines.filter(Boolean).join('\n');
  }

  async function listTasks() {
    const tasks = [];
    let start_cursor;
    do {
      const page = await call(`/data_sources/${dataSourceId}/query`, 'POST', { page_size: 100, start_cursor });
      tasks.push(...page.results.map(toTask));
      start_cursor = page.has_more ? page.next_cursor : undefined;
    } while (start_cursor);
    return tasks;
  }

  return {
    demo: false,
    listTasks,
    async getTask(id) {
      // Chỉ đọc task thuộc bảng Tasks, không đọc trang tùy ý trong workspace.
      const task = (await listTasks()).find((t) => t.id === id);
      if (!task) return null;
      return { ...task, content: await blockText(id) };
    },
    async updateTask(id, { status, feedback }) {
      const properties = {};
      if (status) properties['Trạng thái'] = { select: { name: status } };
      if (feedback !== undefined) properties['Phản hồi'] = { rich_text: rich(feedback) };
      await call(`/pages/${id}`, 'PATCH', { properties });
    },
    async createTask({ title, category, content }) {
      await call('/pages', 'POST', {
        parent: { type: 'data_source_id', data_source_id: dataSourceId },
        properties: {
          'Tên': { title: rich(title) },
          'Hạng mục': { select: { name: category } },
          'Trạng thái': { select: { name: 'To do' } },
        },
        children: String(content ?? '')
          .split('\n')
          .filter((l) => l.trim())
          .slice(0, 90)
          .map((l) => ({ object: 'block', type: 'paragraph', paragraph: { rich_text: rich(l) } })),
      });
    },
  };
}

/** Tạo bảng Tasks dưới một trang, trả về data source id. */
async function createTasksDatabase(token, pageId, fetchImpl) {
  const call = notionClient(token, fetchImpl);
  const options = (names) => ({ select: { options: names.map((name) => ({ name })) } });
  const text = { rich_text: {} };
  const db = await call('/databases', 'POST', {
    parent: { type: 'page_id', page_id: pageId },
    title: [{ text: { content: 'Tasks' } }],
    initial_data_source: {
      properties: {
        'Tên': { title: {} },
        'Hạng mục': options(CATEGORIES),
        'Trạng thái': options(STATUSES),
        'Kết quả': text,
        'Phản hồi': text,
        'Đọc thêm': text,
        'Nhánh': text,
      },
    },
  });
  const id = db.data_sources[0].id;
  await call(`/data_sources/${id}`, 'PATCH', {
    properties: { 'Phụ thuộc': { relation: { data_source_id: id, type: 'single_property', single_property: {} } } },
  });
  return id;
}

const NEEDED = { 'Tên': 'title', 'Hạng mục': 'select', 'Trạng thái': 'select' };

/**
 * `id` là link bảng Tasks hoặc trang dự án. Ưu tiên dùng bảng có sẵn, chỉ tạo mới khi trang chưa có
 * bảng nào tên "Tasks". Trả về data source id.
 */
async function connectTasks(token, id, fetchImpl) {
  const call = notionClient(token, fetchImpl);
  const use = async (database) => {
    const source = database.data_sources[0].id;
    const { properties } = await call(`/data_sources/${source}`);
    const missing = Object.keys(NEEDED).filter((name) => properties[name]?.type !== NEEDED[name]);
    if (missing.length) {
      throw Object.assign(new Error(`Bảng này thiếu cột đúng kiểu: ${missing.join(', ')}`), { status: 400 });
    }
    return source;
  };

  const database = await call(`/databases/${id}`).catch(() => null);
  if (database) return use(database);
  let cursor;
  do {
    const q = cursor ? `&start_cursor=${cursor}` : '';
    const page = await call(`/blocks/${id}/children?page_size=100${q}`);
    const found = page.results.find((b) => b.type === 'child_database' && b.child_database.title.trim() === 'Tasks');
    if (found) return use(await call(`/databases/${found.id}`));
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor);
  return createTasksDatabase(token, id, fetchImpl);
}

module.exports = { toTask, notionClient, notionStore, createTasksDatabase, connectTasks };
