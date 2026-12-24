const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { DatabaseSync, backup } = require("node:sqlite");
const mysql = require("mysql2/promise");
async function migrate(options, source = "fitness.db") {
  if (fs.existsSync(source)) {
    const checkDb = new DatabaseSync(source, { readOnly: true });
    try {
      for (const table of [
        "community_posts", "community_likes", "community_comments",
        "community_follows", "community_reports", "community_comment_replies",
        "community_messages", "community_notifications",
      ]) {
        if (
          checkDb.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table) &&
          checkDb.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get()
        )
          throw Error(
            "SQLite đang có dữ liệu cộng đồng. Công cụ cũ chỉ chuyển dữ liệu lịch tập. Cần chuyển cả bảng cộng đồng, tin nhắn, thông báo và thư mục ảnh/video.",
          );
      }
    } finally {
      checkDb.close();
    }
  }
  const con = await mysql.createConnection(options);
  let db;
  try {
    const query = async (sql, args = []) => (await con.execute(sql, args))[0];
    if (
      (
        await query(
          "SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() LIMIT 1",
        )
      ).length
    )
      throw Error(
        "Đích đã có bảng hoặc view. Chọn schema trống, không ghi đè.",
      );
    for (const file of ["schema.sql", "views.sql"]) {
      if (file === "views.sql") {
        const rows = await query(
          "SELECT (SELECT COUNT(*) FROM accounts)+(SELECT COUNT(*) FROM settings) AS n",
        );
        if (+rows[0].n)
          throw Error("Đích đã có dữ liệu. Chọn schema trống, không ghi đè.");
      }
      for (const stmt of fs
        .readFileSync(path.join(__dirname, "../sql", file), "utf8")
        .split(";"))
        if (stmt.trim()) await query(stmt);
    }
    let users = [],
      configs = [];
    if (fs.existsSync(source)) {
      db = new DatabaseSync(source, { readOnly: true });
      const snapshot = source + ".backup-" + Date.now();
      await backup(db, snapshot);
      db.close();
      db = new DatabaseSync(snapshot, { readOnly: true });
      users = db
        .prepare("SELECT id,username,email,profile FROM accounts")
        .all();
      configs = db.prepare("SELECT id,config FROM settings").all();
    }
    await con.beginTransaction();
    for (const u of users)
      await query(
        "INSERT INTO accounts(id,username,email,profile) VALUES(?,?,?,?)",
        [u.id, u.username, u.email, u.profile],
      );
    for (const x of configs)
      await query("INSERT INTO settings(id,config) VALUES(?,?)", [
        x.id,
        x.config,
      ]);
    const check = await query("SELECT id,profile FROM accounts");
    assert.equal(check.length, users.length);
    for (const row of check)
      assert.deepEqual(
        row.profile,
        JSON.parse(users.find((u) => u.id === row.id).profile),
      );
    const saved = await query("SELECT id,config FROM settings");
    assert.equal(saved.length, configs.length);
    for (const row of saved)
      assert.deepEqual(
        row.config,
        JSON.parse(configs.find((u) => u.id === row.id).config),
      );
    await con.commit();
    return users.length;
  } catch (e) {
    await con.rollback().catch(() => {});
    throw e;
  } finally {
    db?.close();
    await con.end();
  }
}
async function wizard() {
  process.chdir(path.resolve(__dirname, ".."));
  if (fs.existsSync(".env")) process.loadEnvFile();
  if (process.env.MYSQL_URL || fs.existsSync(".mysql.json"))
    throw Error("Đã cấu hình MySQL. Không tự thay đổi kết nối hiện có.");
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw Error(
      "Hãy mở Terminal tương tác trong VS Code hoặc chạy scripts/CHUYEN-MYSQL.bat.",
    );
  let muted = false;
  const output = new (require("node:stream").Writable)({
    write(chunk, encoding, done) {
      if (muted) return done();
      process.stdout.write(chunk, done);
    },
  });
  const rl = require("node:readline/promises").createInterface({
    input: process.stdin,
    output,
    terminal: true,
    historySize: 0,
  });
  try {
    const ask = async (q, d) =>
      (await rl.question(q + " [" + d + "] ")).trim() || d;
    const options = {
      // Only for the MySQL server on this computer. Never enable on remote hosts.
      host: "127.0.0.1",
      allowPublicKeyRetrieval: true,
      port: Number(await ask("Cổng MySQL", "3306")),
      database: await ask(
        "Tên schema trống đã tạo trong Workbench",
        "smart_fitness",
      ),
      user: await ask("Tài khoản MySQL", "fitness"),
    };
    if (!/^[a-zA-Z0-9_]+$/.test(options.database))
      throw Error("Tên schema không hợp lệ");
    if (
      !Number.isInteger(options.port) ||
      options.port < 1 ||
      options.port > 65535
    )
      throw Error("Cổng MySQL không hợp lệ.");
    muted = true;
    process.stdout.write("Mật khẩu MySQL (đã ẩn, dán rồi Enter): ");
    try {
      options.password = await rl.question("");
    } finally {
      muted = false;
      process.stdout.write("\n");
    }
    if (!options.password)
      throw Error("Cần nhập mật khẩu của tài khoản MySQL.");
    rl.close();
    const count = await migrate(options, process.env.DB_FILE || "fitness.db");
    fs.writeFileSync(".mysql.json", JSON.stringify(options, null, 2), {
      flag: "wx",
      mode: 0o600,
    });
    console.log(
      "Đã chuyển và đối chiếu " +
        count +
        " tài khoản. Lần chạy tiếp theo sẽ dùng MySQL.",
    );
  } finally {
    rl.close();
  }
}
if (require.main === module)
  wizard().catch((e) => {
    console.error(
      e.code ||
        (e.name === "AssertionError"
          ? "Đối chiếu dữ liệu thất bại"
          : e.message),
    );
    process.exitCode = 1;
  });
module.exports = migrate;
