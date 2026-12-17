const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const officeRouter = require("../office/router");

async function serve(t, deps) {
  const app = express();
  app.use(express.json());
  app.use("/api/office", officeRouter({ notes: { read: async () => "" }, staffStore: { read: async () => "" }, ...deps }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api/office`;
  return async (path, body) => {
    const res = await fetch(base + path, body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  };
}

test("bảng mẫu, phiếu giao việc, cập nhật", async (t) => {
  delete process.env.NOTION_TOKEN;
  const call = await serve(t);
  assert.equal((await call("/board")).data.demo, true);
  assert.match((await call("/packet", { roleId: "be", taskId: "3" })).data.text, /hm\/logic/);
  assert.equal((await call("/task/update", { id: "6", status: "Cần sửa" })).status, 400);
  assert.equal((await call("/task/update", { id: "6", status: "Done" })).status, 200);
});

test("thực tập sinh tra cứu dùng kết quả tìm kiếm", async (t) => {
  let seen;
  const call = await serve(t, {
    search: async () => [{ title: "T", source: "https://vi.du", snippet: "S" }],
    interns: { ready: true, run: async (job, ctx) => ((seen = ctx.input), { model: "m", text: "ok" }) },
  });
  assert.equal((await call("/intern", { job: "tra-cuu", input: "godot" })).data.text, "ok");
  assert.match(seen, /godot[\s\S]*https:\/\/vi\.du/);
});

test("tạo bảng Tasks cần token và link hợp lệ", async (t) => {
  delete process.env.NOTION_TOKEN;
  const call = await serve(t);
  assert.equal((await call("/setup-notion", { page: "x" })).status, 400);
  process.env.NOTION_TOKEN = "gia";
  t.after(() => delete process.env.NOTION_TOKEN);
  assert.equal((await call("/setup-notion", { page: "không phải link" })).status, 400);
});

test("bảng trắng: lưu, đọc lại và chặn quá dài", async (t) => {
  delete process.env.NOTION_TOKEN;
  let saved = "";
  const call = await serve(t, { notes: { read: async () => saved, write: async (v) => (saved = v) } });
  assert.equal((await call("/notes", { text: "Nhớ nối Notion" })).status, 200);
  assert.equal((await call("/board")).data.note, "Nhớ nối Notion");
  assert.equal((await call("/notes", { text: "x".repeat(2001) })).status, 400);
});

test("hồ sơ nhân viên: lưu, lọc trường lạ, dặn dò vào phiếu", async (t) => {
  delete process.env.NOTION_TOKEN;
  let saved = "";
  const call = await serve(t, { staffStore: { read: async () => saved, write: async (v) => (saved = v) } });
  const profile = { name: "An", account: "an@x.vn", note: "riêng tư", brief: "Viết gọn", password: "bỏ" };
  assert.equal((await call("/staff", { roleId: "be", profile })).status, 200);
  assert.equal((await call("/staff", { roleId: "xx", profile })).status, 400);
  assert.equal((await call("/board")).data.staff.be.account, "an@x.vn");
  assert.doesNotMatch(saved, /password/);
  const { text } = (await call("/packet", { roleId: "be", taskId: "3" })).data;
  assert.match(text, /Viết gọn/);
  assert.doesNotMatch(text, /riêng tư|an@x\.vn/);
});

const { connectTasks } = require("../office/notion");

const PROPS = { "Tên": { type: "title" }, "Hạng mục": { type: "select" }, "Trạng thái": { type: "select" } };
function fakeNotion(routes) {
  const calls = [];
  const fetchImpl = async (url, { method }) => {
    const key = `${method} ${url.replace("https://api.notion.com/v1", "").split("?")[0]}`;
    calls.push(key);
    const data = routes[key];
    return { ok: Boolean(data), status: data ? 200 : 404, json: async () => data ?? { message: "không thấy" } };
  };
  return { calls, fetchImpl };
}

test("nối Notion: nhận link bảng, hoặc dùng lại bảng Tasks có sẵn trong trang", async () => {
  const routes = {
    "GET /databases/db1": { data_sources: [{ id: "ds1" }] },
    "GET /data_sources/ds1": { properties: PROPS },
    "GET /blocks/page1/children": { results: [{ id: "db1", type: "child_database", child_database: { title: "Tasks" } }] },
  };
  for (const id of ["db1", "page1"]) {
    const { calls, fetchImpl } = fakeNotion(routes);
    assert.equal(await connectTasks("t", id, fetchImpl), "ds1");
    assert.ok(!calls.some((c) => c.startsWith("POST")), "không được tạo bảng mới");
  }
});

test("nối Notion: trang chưa có bảng thì tạo, bảng thiếu cột thì báo lỗi", async () => {
  const empty = fakeNotion({
    "GET /blocks/page1/children": { results: [] },
    "POST /databases": { data_sources: [{ id: "moi" }] },
    "PATCH /data_sources/moi": {},
  });
  assert.equal(await connectTasks("t", "page1", empty.fetchImpl), "moi");
  const wrong = fakeNotion({
    "GET /databases/db1": { data_sources: [{ id: "ds1" }] },
    "GET /data_sources/ds1": { properties: { "Tên": { type: "title" } } },
  });
  await assert.rejects(connectTasks("t", "db1", wrong.fetchImpl), /Hạng mục, Trạng thái/);
});

test("nối Notion từ văn phòng: chỉ lưu khi nối được, đổi bảng phải xác nhận", async (t) => {
  delete process.env.NOTION_TOKEN;
  delete process.env.NOTION_DATA_SOURCE_ID;
  t.after(() => { delete process.env.NOTION_TOKEN; delete process.env.NOTION_DATA_SOURCE_ID; });
  const saved = [];
  let fail = true;
  const call = await serve(t, {
    canEncrypt: () => true,
    saveConfig: async (k, v) => saved.push([k, v]),
    connect: async () => { if (fail) throw new Error("Notion 401"); return "ds9"; },
  });
  const page = "https://www.notion.so/Du-an-0123456789abcdef0123456789abcdef";
  assert.equal((await call("/setup-notion", { page, token: "ntn_x" })).status, 502);
  assert.deepEqual(saved, []);
  fail = false;
  assert.equal((await call("/setup-notion", { page, token: "ntn_x" })).status, 200);
  assert.deepEqual(saved, [["NOTION_TOKEN", "ntn_x"], ["NOTION_DATA_SOURCE_ID", "ds9"]]);
  process.env.NOTION_TOKEN = "cu";
  process.env.NOTION_DATA_SOURCE_ID = "ds1";
  assert.equal((await call("/setup-notion", { page })).status, 409);
  assert.equal((await call("/setup-notion", { page, replace: true })).status, 200);
});

test("Notion lỗi thì văn phòng vẫn mở được và báo lỗi", async (t) => {
  const call = await serve(t, { store: { demo: false, listTasks: async () => { throw new Error("Notion 404"); } } });
  const { status, data } = await call("/board");
  assert.equal(status, 200);
  assert.deepEqual(data.tasks, []);
  assert.match(data.notion.error, /Notion 404/);
});

const { notionStore, toTask } = require("../office/notion");

const txt = (value) => ({ rich_text: [{ plain_text: value }] });
const row = (name, vai, deps = "") => ({
  id: name,
  url: "",
  properties: {
    "Tên việc": { title: [{ plain_text: name }] },
    "Vai": { select: { name: vai } },
    "Hạng mục": { select: { name: "Gameplay" } },
    "Trạng thái": { select: { name: "To do" } },
    "Phụ thuộc": txt(deps),
    "Tiêu chí hoàn thành": txt("Chạy trên web"),
    "Ưu tiên": { select: { name: "Cao" } },
    "Nhánh Git": txt("hm/logic"),
  },
});
const PLAN = { "Tên việc": { type: "title" }, "Vai": { type: "select" }, "Hạng mục": { type: "select" }, "Trạng thái": { type: "select" } };

test("bảng kế hoạch: đọc Tên việc, Vai, tiêu chí và phụ thuộc ngăn bằng chấm phẩy", () => {
  const task = toTask(row("07. NPC", "Logic", "02. Kiểm tra, trên web; 06. Tương tác"));
  assert.equal(task.title, "07. NPC");
  assert.equal(task.category, "Logic");
  assert.equal(task.area, "Gameplay");
  assert.equal(task.criteria, "Chạy trên web");
  assert.equal(task.priority, "Cao");
  assert.equal(task.branch, "hm/logic");
  assert.deepEqual(task.deps, ["02. Kiểm tra, trên web", "06. Tương tác"]);
});

test("bảng kế hoạch: xếp theo số, mô tả có tiêu chí, tạo task đúng cột", async () => {
  let created;
  const fetchImpl = async (url, { method, body }) => {
    const path = url.replace("https://api.notion.com/v1", "").split("?")[0];
    let data = {};
    if (path === "/data_sources/ds/query") data = { results: [row("10. Sổ", "Giao diện"), row("02. Thử", "Logic")] };
    else if (path === "/data_sources/ds") data = { properties: PLAN };
    else if (path.startsWith("/blocks/")) data = { results: [] };
    else if (path === "/pages" && method === "POST") created = JSON.parse(body).properties;
    return { ok: true, status: 200, json: async () => data };
  };
  const store = notionStore({ token: "t", dataSourceId: "ds", fetchImpl });
  assert.deepEqual((await store.listTasks()).map((t) => t.title), ["02. Thử", "10. Sổ"]);
  assert.match((await store.getTask("02. Thử")).content, /Tiêu chí hoàn thành: Chạy trên web/);
  await store.createTask({ title: "Mới", category: "Dữ liệu", content: "" });
  assert.deepEqual(Object.keys(created).sort(), ["Trạng thái", "Tên việc", "Vai"]);
});

test("nối Notion: trang có hai bảng thì chọn bảng kế hoạch có cột Vai", async () => {
  const table = (id, title) => ({ id, type: "child_database", child_database: { title } });
  const { fetchImpl } = fakeNotion({
    "GET /blocks/page1/children": { results: [table("cu", "Tasks"), table("kh", "6. Tasks"), table("loi", "5. Danh sách lỗi")] },
    "GET /databases/cu": { data_sources: [{ id: "ds-cu" }] },
    "GET /databases/kh": { data_sources: [{ id: "ds-kh" }] },
    "GET /data_sources/ds-cu": { properties: PROPS },
    "GET /data_sources/ds-kh": { properties: PLAN },
  });
  assert.equal(await connectTasks("t", "page1", fetchImpl), "ds-kh");
});
