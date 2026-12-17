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
