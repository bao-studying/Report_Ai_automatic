// Đọc/ghi bảng Tasks qua Notion API.
const { CATEGORIES, STATUSES } = require('./rules');

const API = 'https://api.notion.com/v1';
const VERSION = '2025-09-03';

const plain = (rich = []) => rich.map((r) => r.plain_text ?? r.text?.content ?? '').join('');
// Notion giới hạn 2000 ký tự mỗi đoạn.
const rich = (text) => (String(text).match(/[\s\S]{1,2000}/g) ?? []).map((content) => ({ text: { content } }));

// Phụ thuộc ghi bằng chữ: ngăn bằng chấm phẩy (tên task có thể chứa dấu phẩy), không có thì bằng phẩy.
const names = (text) => text.split(text.includes(';') ? ';' : ',').map((s) => s.trim()).filter(Boolean);

// Đọc được cả bảng do web tạo (Tên, Hạng mục) và bảng kế hoạch của dự án (Tên việc, Vai, Nhánh Git).
function toTask(page) {
  const p = page.properties;
  const deps = p['Phụ thuộc'];
  return {
    id: page.id,
    url: page.url,
    edited: page.last_edited_time,
    title: plain((p['Tên'] ?? p['Tên việc'])?.title) || '(không tên)',
    // Có cột Vai thì vai lấy từ đó, còn Hạng mục là phân loại riêng của dự án.
    category: (p['Vai'] ?? p['Hạng mục'])?.select?.name ?? '',
    area: p['Vai'] ? (p['Hạng mục']?.select?.name ?? '') : '',
    priority: p['Ưu tiên']?.select?.name ?? '',
    status: p['Trạng thái']?.select?.name ?? 'To do',
    deps: deps?.type === 'relation' ? deps.relation.map((r) => r.id) : names(plain(deps?.rich_text)),
    criteria: plain(p['Tiêu chí hoàn thành']?.rich_text),
    result: plain(p['Kết quả']?.rich_text),
    feedback: plain(p['Phản hồi']?.rich_text),
    readMore: plain(p['Đọc thêm']?.rich_text),
    branch: plain((p['Nhánh'] ?? p['Nhánh Git'])?.rich_text),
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
        // Hàng của bảng không có rich_text mà chia theo ô.
        const text = b.type === 'table_row' ? b.table_row.cells.map(plain).join(' | ') : plain(b[b.type]?.rich_text);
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
    // "02..." đứng trước "10...", để vai nhận đúng việc theo thứ tự kế hoạch.
    return tasks.sort((a, b) => a.title.localeCompare(b.title, 'vi', { numeric: true }));
  }

  const link = (id) => `https://www.notion.so/${id.replace(/-/g, '')}`;

  // Trang dự án là trang chứa bảng Tasks đang nối, nên không cần cấu hình thêm.
  async function project() {
    const source = await call(`/data_sources/${dataSourceId}`);
    const database = await call(`/databases/${source.parent.database_id}`);
    const pageId = database.parent?.page_id;
    if (!pageId) return null;
    const page = await call(`/pages/${pageId}`);
    const blocks = [];
    let cursor;
    do {
      const q = cursor ? `&start_cursor=${cursor}` : '';
      const found = await call(`/blocks/${pageId}/children?page_size=100${q}`);
      blocks.push(...found.results);
      cursor = found.has_more ? found.next_cursor : null;
    } while (cursor);
    const items = blocks
      .filter((b) => b.type === 'child_page' || b.type === 'child_database')
      .map((b) => ({ id: b.id, type: b.type === 'child_page' ? 'page' : 'database', title: b[b.type].title, url: link(b.id) }));
    return {
      title: plain(Object.values(page.properties).find((p) => p.type === 'title')?.title),
      url: page.public_url || page.url,
      intro: blocks.map((b) => plain(b[b.type]?.rich_text)).filter(Boolean).join('\n'),
      items,
    };
  }

  return {
    demo: false,
    listTasks,
    project,
    async projectPage(id) {
      // Chỉ đọc trang con trực tiếp của dự án, không đọc trang tùy ý trong workspace.
      const item = (await project())?.items.find((i) => i.id === id && i.type === 'page');
      return item ? { title: item.title, content: await blockText(id) } : null;
    },
    async getTask(id) {
      // Chỉ đọc task thuộc bảng Tasks, không đọc trang tùy ý trong workspace.
      const task = (await listTasks()).find((t) => t.id === id);
      if (!task) return null;
      const content = [task.criteria && `Tiêu chí hoàn thành: ${task.criteria}`, await blockText(id)].filter(Boolean).join('\n');
      return { ...task, content };
    },
    async updateTask(id, { status, feedback }) {
      const properties = {};
      if (status) properties['Trạng thái'] = { select: { name: status } };
      if (feedback !== undefined) properties['Phản hồi'] = { rich_text: rich(feedback) };
      await call(`/pages/${id}`, 'PATCH', { properties });
    },
    async createTask({ title, category, content }) {
      const { properties: columns } = await call(`/data_sources/${dataSourceId}`);
      await call('/pages', 'POST', {
        parent: { type: 'data_source_id', data_source_id: dataSourceId },
        properties: {
          [columns['Tên việc'] ? 'Tên việc' : 'Tên']: { title: rich(title) },
          [columns['Vai'] ? 'Vai' : 'Hạng mục']: { select: { name: category } },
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

// Mỗi mục cần ít nhất một trong các cột, đúng kiểu.
const NEEDED = [[['Tên', 'Tên việc'], 'title'], [['Hạng mục', 'Vai'], 'select'], [['Trạng thái'], 'select']];
const TASKS_TITLE = /^(\d+\.\s*)?tasks$/i;

/**
 * `id` là link bảng task hoặc trang dự án. Ưu tiên bảng có sẵn (bảng có cột Vai trước),
 * chỉ tạo mới khi trang chưa có bảng task nào. Trả về data source id.
 */
async function connectTasks(token, id, fetchImpl) {
  const call = notionClient(token, fetchImpl);
  const inspect = async (database) => {
    const source = database.data_sources[0].id;
    const { properties } = await call(`/data_sources/${source}`);
    const missing = NEEDED.filter(([columns, type]) => !columns.some((c) => properties[c]?.type === type))
      .map(([columns]) => columns[0]);
    return { source, missing, planned: Boolean(properties['Vai']) };
  };
  const pick = (tables) => {
    const good = tables.filter((t) => !t.missing.length);
    const chosen = good.find((t) => t.planned) ?? good[0];
    if (chosen) return chosen.source;
    throw Object.assign(new Error(`Bảng này thiếu cột đúng kiểu: ${tables[0].missing.join(', ')}`), { status: 400 });
  };

  const database = await call(`/databases/${id}`).catch(() => null);
  if (database) return pick([await inspect(database)]);
  const found = [];
  let cursor;
  do {
    const q = cursor ? `&start_cursor=${cursor}` : '';
    const page = await call(`/blocks/${id}/children?page_size=100${q}`);
    found.push(...page.results.filter((b) => b.type === 'child_database' && TASKS_TITLE.test(b.child_database.title.trim())));
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor);
  if (!found.length) return createTasksDatabase(token, id, fetchImpl);
  const tables = [];
  for (const b of found) tables.push(await inspect(await call(`/databases/${b.id}`)));
  return pick(tables);
}

module.exports = { toTask, notionClient, notionStore, createTasksDatabase, connectTasks };
