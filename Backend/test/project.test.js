const assert = require("node:assert/strict");
const test = require("node:test");

const { notionStore } = require("../office/notion");

const text = (s) => ({ rich_text: [{ plain_text: s }] });
const routes = {
  "/data_sources/ds": { parent: { type: "database_id", database_id: "db" } },
  "/databases/db": { parent: { type: "page_id", page_id: "proj" } },
  "/pages/proj": { url: "https://www.notion.so/proj", properties: { title: { type: "title", title: [{ plain_text: "Dự án thử" }] } } },
  "/blocks/proj/children": {
    results: [
      { id: "i", type: "paragraph", paragraph: text("Giới thiệu") },
      { id: "aa-bb", type: "child_page", has_children: true, child_page: { title: "1. Brief" } },
      { id: "cc-dd", type: "child_database", child_database: { title: "5. Danh sách lỗi" } },
    ],
  },
  "/blocks/aa-bb/children": {
    results: [
      { id: "h", type: "heading_2", heading_2: text("Mục tiêu") },
      { id: "t", type: "table", has_children: true, table: {} },
    ],
  },
  "/blocks/t/children": {
    results: [{ id: "r", type: "table_row", table_row: { cells: [[{ plain_text: "Vai" }], [{ plain_text: "Logic" }]] } }],
  },
};
const fetchImpl = async (url) => {
  const data = routes[url.replace("https://api.notion.com/v1", "").split("?")[0]];
  return { ok: Boolean(data), status: data ? 200 : 404, json: async () => data ?? { message: "không thấy" } };
};
const store = () => notionStore({ token: "t", dataSourceId: "ds", fetchImpl });

test("tổng quan: tìm trang dự án từ bảng Tasks, liệt kê trang và bảng con", async () => {
  assert.deepEqual(await store().project(), {
    title: "Dự án thử",
    url: "https://www.notion.so/proj",
    intro: "Giới thiệu",
    items: [
      { id: "aa-bb", type: "page", title: "1. Brief", url: "https://www.notion.so/aabb" },
      { id: "cc-dd", type: "database", title: "5. Danh sách lỗi", url: "https://www.notion.so/ccdd" },
    ],
  });
});

test("đọc trang con gồm cả bảng, không đọc trang ngoài dự án", async () => {
  assert.deepEqual(await store().projectPage("aa-bb"), { title: "1. Brief", content: "Mục tiêu\n  Vai | Logic" });
  assert.equal(await store().projectPage("trang-khac"), null);
  assert.equal(await store().projectPage("cc-dd"), null);
});

test("trang đã xuất bản lên web thì dùng link bản web", async (t) => {
  routes["/pages/proj"].public_url = "https://bao.notion.site/proj";
  t.after(() => delete routes["/pages/proj"].public_url);
  assert.equal((await store().project()).url, "https://bao.notion.site/proj");
});
