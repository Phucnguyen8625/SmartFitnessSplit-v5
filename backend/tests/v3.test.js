const test = require("node:test"),
  assert = require("node:assert/strict");
const { simulate, workbook } = require("../src/fitness/features");
const { defaults } = require("../src/fitness/engine");
test("V3 · Chạy độc lập bốn kịch bản và giữ nguyên cấu hình", async () => {
  const original = structuredClone(defaults);
  for (const kind of ["rain", "shift"]) {
    const r = await simulate(kind, defaults);
    assert.notDeepEqual(r.before, r.after);
  }
  assert.equal((await simulate("progress", defaults)).kg, 9);
  assert.equal((await simulate("remind", defaults)).out.length, 1);
  assert.deepEqual(defaults, original);
});
test("V3 · Đọc lại Excel 6 trang và loại khóa riêng", async () => {
  const wb = new (require("exceljs").Workbook)();
  await wb.xlsx.load(
    await workbook([
      {
        username: "phuc",
        name: "Phúc",
        password: "private_value",
        plan: [],
        metrics: [],
        logs: [
          {
            date: "2026-12-18",
            type: "swim",
            minutes: 10,
            meters: 300,
            rows: [],
          },
        ],
      },
    ]),
  );
  assert.equal(wb.worksheets.length, 6);
  assert.equal(wb.getWorksheet("Bơi").getCell("C2").value, 300);
  for (const sheet of wb.worksheets)
    assert(!JSON.stringify(sheet.getSheetValues()).includes("private_value"));
});
test("V3 · Chuyển V2, giữ liên kết và kiểm tra rollback, mở lại", async (t) => {
  const fs = require("node:fs"),
    path = require("node:path");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "split-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  delete process.env.MYSQL_URL;
  const file = (process.env.DB_FILE = path.join(dir, "sample.db"));
  const old = new (require("node:sqlite").DatabaseSync)(file);
  old.exec(fs.readFileSync(path.join(__dirname, "../sql/schema.sql"), "utf8"));
  const user = {
    id: "a",
    username: "sample",
    email: "test@example.net",
    gear: ["Tạ đơn"],
    linked: true,
    chat: "123",
    logs: [],
    notes: [],
    metrics: [],
    plan: [{ date: "2026-12-18", type: "upper", status: "pending" }],
  };
  old
    .prepare("INSERT INTO accounts VALUES(?,?,?,?)")
    .run(user.id, user.username, user.email, JSON.stringify(user));
  old.close();
  const open = require("../src/database/store");
  const db = await open();
  assert.equal(db.users.get("a").chat, user.chat);
  await assert.rejects(db.update("a", (u) => u.plan.push(u.plan[0])));
  await db.close();
  const again = await open();
  assert.deepEqual(again.users.get("a").plan, user.plan);
  await again.close();
});
