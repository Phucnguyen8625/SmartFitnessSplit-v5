const { test } = require("node:test");
const assert = require("node:assert/strict");
const { blockExpiry, unblock } = require("../src/blocks");

test("Hẹn giờ tự mở khóa khi không có yêu cầu, không ảnh hưởng tài khoản khóa thủ công", async t => {
  const controller = new AbortController();
  t.after(() => controller.abort());
  const timed = { id: "a", blocked: true, version: 2, blockReason: "Spam",
    blockedUntil: new Date(Date.now() + 35).toISOString() };
  const manual = { id: "b", blocked: true, version: 5 };
  const users = new Map([[timed.id, timed], [manual.id, manual]]);
  const db = { users, signal: controller.signal, update: (id, change) => change(users.get(id), true) };
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error("Không tự mở khóa")), 2000);
    blockExpiry(db, () => { clearTimeout(timeout); resolve(); });
  });
  assert.deepEqual(timed, { id: "a", blocked: false, version: 3 });
  assert.deepEqual(manual, { id: "b", blocked: true, version: 5 });
});

test("Hạn cũ không mở nhầm tài khoản đã được khóa lại", async t => {
  const controller = new AbortController();
  t.after(() => controller.abort());
  const user = { id: "a", blocked: true, version: 1, blockedUntil: new Date(0).toISOString() };
  const db = {
    users: new Map([[user.id, user]]), signal: controller.signal,
    update(id, change) {
      unblock(user);
      Object.assign(user, { blocked: true, blockReason: "Mới", version: 3 });
      change(user, true);
    },
  };
  const expiry = blockExpiry(db, () => assert.fail("Mở khóa sai"));
  await expiry.flush();
  assert.equal(user.blocked, true);
  assert.equal(user.blockReason, "Mới");
});
