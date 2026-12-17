// API văn phòng agent, gắn tại /api/office. server.js đã bắt đăng nhập và quyền admin.
const express = require("express");

const OfficeNote = require("../models/OfficeNote");
const config = require("../utils/config");
const { fetchNewsWithFallback } = require("../search-service");
const { sendTelegramText, isTelegramConfigured } = require("../utils/telegram");
const { githubStatus } = require("./github");
const { readyTasks } = require("./pending");
const { interns, JOBS } = require("./interns");
const { mockStore } = require("./mock");
const { notionStore, connectTasks } = require("./notion");
const { cleanProfile, parseStaff } = require("./staff");
const { coordinatorPacket, rolePacket, COORDINATOR_MODES } = require("./packet");
const { CATEGORIES, ROLES, STATUSES, nextTask, progress, unmetDeps } = require("./rules");

const NOTE_MAX = 2000;
const textStore = (id) => ({
  read: async () => (await OfficeNote.findById(id).lean())?.text ?? "",
  write: (text) => OfficeNote.findByIdAndUpdate(id, { text }, { upsert: true }),
});

const fail = (status, message) => Object.assign(new Error(message), { status });

function officeRouter(deps = {}) {
  const router = express.Router();
  const mock = mockStore();
  const search = deps.search ?? fetchNewsWithFallback;
  const notify = deps.notify ?? sendTelegramText;
  const notes = deps.notes ?? textStore("whiteboard");
  const staffStore = deps.staffStore ?? textStore("staff");
  const readStaff = async () => parseStaff(await staffStore.read());

  // Đọc process.env ở mỗi lần gọi vì admin có thể đổi key trên web lúc đang chạy.
  const repo = () => process.env.GITHUB_REPO || "bao-studying/GAME_Detective";
  const staff = () =>
    deps.interns ??
    interns({
      apiKey: process.env.GEMINI_API_KEY,
      models: process.env.GEMINI_MODELS ? process.env.GEMINI_MODELS.split(",").map((s) => s.trim()) : undefined,
    });

  let cache = { key: "", at: 0, tasks: null };
  let github = { key: "", status: null };

  function store() {
    if (deps.store) return deps.store;
    const { NOTION_TOKEN: token, NOTION_DATA_SOURCE_ID: dataSourceId } = process.env;
    return token && dataSourceId ? notionStore({ token, dataSourceId }) : mock;
  }

  async function tasks() {
    const key = `${process.env.NOTION_TOKEN}|${process.env.NOTION_DATA_SOURCE_ID}`;
    if (!cache.tasks || cache.key !== key || Date.now() - cache.at > 20000) {
      cache = { key, at: Date.now(), tasks: await store().listTasks() };
    }
    return cache.tasks;
  }

  const task = async (id) => {
    const found = await store().getTask(String(id));
    if (!found) throw fail(404, "Không thấy task");
    return found;
  };

  const handle = (fn) => async (req, res) => {
    try {
      res.set("Cache-Control", "no-store").json(await fn(req.body ?? {}, req.query));
    } catch (err) {
      if (!err.status) console.error("❌ office:", err.message);
      res.status(err.status ?? 502).json({ error: err.message });
    }
  };

  router.get("/board", handle(async () => {
    // Notion lỗi vẫn phải mở được văn phòng, để còn nối lại ngay trong TV tiến độ.
    let notionError = null;
    const list = await tasks().catch((err) => {
      console.error("❌ office tasks:", err.message);
      notionError = err.message;
      return [];
    });
    // Lỗi đọc ghi chú không được làm hỏng cả văn phòng; null nghĩa là chưa đọc được.
    const note = await notes.read().catch((err) => (console.error("❌ office note:", err.message), null));
    return {
      note,
      staff: await readStaff().catch((err) => (console.error("❌ office staff:", err.message), null)),
      demo: store().demo,
      interns: staff().ready,
      telegram: isTelegramConfigured(),
      notion: {
        connected: !store().demo,
        hasToken: Boolean(process.env.NOTION_TOKEN),
        canSaveToken: (deps.canEncrypt ?? config.canEncrypt)(),
        error: notionError,
      },
      statuses: STATUSES,
      categories: CATEGORIES,
      tasks: list.map((t) => ({ ...t, content: undefined, waiting: unmetDeps(t, list).map((d) => d.title) })),
      roles: ROLES.map((r) => ({ ...r, taskId: nextTask(r.id, list)?.id ?? null })),
      progress: progress(list),
    };
  }));

  router.get("/github", handle(async () => {
    const key = `${repo()}|${process.env.GITHUB_TOKEN}`;
    if (github.key !== key) {
      github = { key, status: githubStatus({ repo: repo(), token: process.env.GITHUB_TOKEN }) };
    }
    const { commits = [], ...status } = (await (deps.github ?? github.status)()) ?? {};
    const moved = [];
    try {
      // Dữ liệu mẫu thì không đụng tới, commit thật không liên quan gì đến nó.
      if (!store().demo) {
        for (const item of readyTasks(await tasks(), commits)) {
          await store().updateTask(item.id, { status: "Chờ tích hợp" });
          moved.push(item.title);
        }
      }
    } catch (err) {
      console.error("❌ office pending:", err.message);
      status.syncError = err.message;
    }
    if (moved.length) cache.tasks = null;
    return { ...status, moved };
  }));

  router.get("/task", handle((_body, query) => task(query.id)));

  router.get("/project", handle(async () => (await store().project?.()) ?? { title: null }));

  router.get("/project/page", handle(async (_body, query) => {
    const page = await store().projectPage?.(String(query.id));
    if (!page) throw fail(404, "Không thấy trang trong dự án");
    return page;
  }));

  router.post("/packet", handle(async ({ roleId, taskId, mode, note }) => {
    if (roleId === "dp") {
      if (!Object.hasOwn(COORDINATOR_MODES, mode)) throw fail(400, "Chế độ không hợp lệ");
      const { brief } = (await readStaff()).dp;
      return { text: coordinatorPacket(mode, { repo: repo(), brief }) };
    }
    const role = ROLES.find((r) => r.id === roleId);
    if (!role) throw fail(400, "Vai không hợp lệ");
    const item = await task(taskId);
    if (item.category !== role.category) throw fail(400, `Task này thuộc hạng mục ${item.category}`);
    const { brief } = (await readStaff())[roleId];
    return { text: rolePacket(roleId, item, await tasks(), { repo: repo(), note, brief }) };
  }));

  router.post("/intern", handle(async ({ job, taskId, input }) => {
    if (!Object.hasOwn(JOBS, job)) throw fail(400, "Việc không hợp lệ");
    const { needs, search: searches } = JOBS[job];
    const context = { input: String(input ?? "").trim() };
    if (needs === "task") context.task = await task(taskId);
    if (needs === "tasks") context.tasks = await tasks();
    if (needs === "input" && !context.input) throw fail(400, "Chưa nhập nội dung");
    if (searches) {
      const found = await search(context.input.slice(0, 300));
      context.input = `Câu hỏi: ${context.input}\n\n${found
        .slice(0, 8)
        .map((r) => `- ${r.title}\n  ${r.source}\n  ${r.snippet}`)
        .join("\n")}`;
    }
    return staff().run(job, context);
  }));

  router.post("/notes", handle(async ({ text }) => {
    if (typeof text !== "string" || text.length > NOTE_MAX) throw fail(400, `Ghi chú tối đa ${NOTE_MAX} ký tự`);
    await notes.write(text);
    return { ok: true };
  }));

  router.post("/staff", handle(async ({ roleId, profile }) => {
    if (!ROLES.some((r) => r.id === roleId)) throw fail(400, "Vai không hợp lệ");
    const all = await readStaff();
    all[roleId] = cleanProfile(profile);
    await staffStore.write(JSON.stringify(all));
    return { ok: true };
  }));

  router.post("/notify", handle(async ({ text }) => {
    if (!String(text ?? "").trim()) throw fail(400, "Chưa có nội dung");
    await notify(String(text));
    return { ok: true };
  }));

  router.post("/task/update", handle(async ({ id, status, feedback }) => {
    if (status !== undefined && !STATUSES.includes(status)) throw fail(400, "Trạng thái không hợp lệ");
    if (status === "Cần sửa" && !String(feedback ?? "").trim()) throw fail(400, "Cần sửa thì phải ghi Phản hồi");
    await task(id);
    await store().updateTask(String(id), { status, feedback: feedback === undefined ? undefined : String(feedback) });
    cache.tasks = null;
    return { ok: true };
  }));

  router.post("/task/create", handle(async ({ title, category, content }) => {
    if (!String(title ?? "").trim() || !CATEGORIES.includes(category)) throw fail(400, "Cần tên và hạng mục hợp lệ");
    await store().createTask({ title: String(title), category, content: String(content ?? "") });
    cache.tasks = null;
    return { ok: true };
  }));

  // Nối bảng Tasks của dự án, rồi lưu như các cấu hình khác của trang admin.
  router.post("/setup-notion", handle(async ({ page, token: typed, replace }) => {
    const fresh = String(typed ?? "").trim();
    const token = fresh || process.env.NOTION_TOKEN;
    if (!token) throw fail(400, "Chưa có Notion token");
    if (fresh && !(deps.canEncrypt ?? config.canEncrypt)()) throw fail(503, "Thêm biến CONFIG_SECRET trên Render để lưu token.");
    if (process.env.NOTION_DATA_SOURCE_ID && !replace) throw fail(409, "Đã có bảng Tasks, hãy xác nhận đổi bảng");
    const pageId = String(page ?? "").split("?")[0].replace(/-/g, "").match(/[0-9a-f]{32}$/i)?.[0];
    if (!pageId) throw fail(400, "Dán link hoặc ID trang Notion");
    const id = await (deps.connect ?? connectTasks)(token, pageId);
    const save = deps.saveConfig ?? config.saveConfig;
    if (fresh) await save("NOTION_TOKEN", fresh);
    await save("NOTION_DATA_SOURCE_ID", id);
    cache.tasks = null;
    return { id };
  }));

  return router;
}

module.exports = officeRouter;
