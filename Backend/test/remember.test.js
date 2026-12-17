const test = require("node:test");
const assert = require("node:assert/strict");
const { issueToken, isToken, verifyToken, TTL_MS } = require("../utils/remember");

test("mã ghi nhớ: đúng người, còn hạn, đổi mật khẩu thì hỏng", () => {
  const account = { email: "a@b.vn", passwordHash: "muoi:bam" };
  const token = issueToken(account, 1000);
  assert.ok(isToken(token));
  assert.ok(!isToken("matkhau123"));
  assert.ok(verifyToken(account, token, 2000));
  assert.ok(!verifyToken(account, token, 1000 + TTL_MS));
  assert.ok(!verifyToken({ ...account, passwordHash: "moi" }, token, 2000));
  assert.ok(!verifyToken({ ...account, email: "c@b.vn" }, token, 2000));
});
