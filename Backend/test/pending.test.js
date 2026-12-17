const assert = require("node:assert/strict");
const test = require("node:test");

const { matchesTask, readyTasks } = require("../office/pending");
const { githubStatus } = require("../office/github");

test("khớp commit với task theo tên hoặc số việc", () => {
  const title = "01. Cài thử Dialogic";
  for (const message of ["feat: cài thử Dialogic", "feat: cai thu dialogic (xong)", "fix: task 01 sửa lỗi", "feat: việc #1 hoàn tất"]) {
    assert.ok(matchesTask(title, message), message);
  }
  for (const message of ["feat: cài Godot", "fix: task 011", "feat: thêm 1 màn", "Merge branch 'main' vào hm/logic"]) {
    assert.ok(!matchesTask(title, message), message);
  }
  assert.ok(matchesTask("03. Thử add-on thay thế (chỉ làm nếu việc 02 không đạt)", "feat: thử add-on thay thế"));
  assert.ok(!matchesTask("Sửa", "feat: sửa camera"), "tên quá ngắn thì không đoán theo tên");
});

const task = (over) => ({ id: "t", title: "01. Cài thử Dialogic", category: "Logic", status: "Doing", edited: "2026-12-17T01:00:00.000Z", ...over });
const commit = (over) => ({ branch: "hm/logic", message: "feat: cài thử Dialogic", date: "2026-12-17T02:00:00Z", ...over });

test("chỉ chuyển task đang To do/Doing, đúng nhánh của vai, bỏ qua commit cũ của task bị trả về", () => {
  assert.equal(readyTasks([task()], [commit()]).length, 1);
  assert.equal(readyTasks([task({ status: "To do" })], [commit()]).length, 1);
  for (const status of ["Done", "Blocked", "Cần sửa", "Chờ tích hợp"]) {
    assert.equal(readyTasks([task({ status })], [commit()]).length, 0, status);
  }
  assert.equal(readyTasks([task()], [commit({ branch: "hm/giao-dien" })]).length, 0);
  // Task bị trả về rồi mở lại: commit cũ không được đẩy nó sang chờ tích hợp lần nữa.
  const later = "2026-12-17T03:00:00.000Z";
  assert.equal(readyTasks([task({ edited: later, feedback: "làm lại" })], [commit()]).length, 0);
  // Chưa bị trả về thì việc điền Kết quả sau khi commit không được cản.
  assert.equal(readyTasks([task({ edited: later })], [commit()]).length, 1);
});

test("GitHub trả kèm commit chưa gộp của từng nhánh", async () => {
  const fetchImpl = async (url) => ({
    ok: true, status: 200,
    json: async () => url.includes("hm/logic")
      ? { ahead_by: 1, commits: [{ commit: { message: "feat: x\n\nchi tiết", committer: { date: "2026-12-17T02:00:00Z" } } }] }
      : url.includes("/compare/") ? { ahead_by: 0, commits: [] } : { workflow_runs: [] },
  });
  const { commits } = await githubStatus({ repo: "a/b", fetchImpl })();
  assert.deepEqual(commits, [{ branch: "hm/logic", message: "feat: x\n\nchi tiết", date: "2026-12-17T02:00:00Z" }]);
});
