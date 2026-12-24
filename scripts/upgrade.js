// Copy only local settings and the SQLite snapshot to the new installation.
// No source files are modified and an existing destination is never replaced.
const fs = require("node:fs"),
  path = require("node:path"),
  { DatabaseSync, backup } = require("node:sqlite");
async function upgrade(folder) {
  if (!folder) throw Error("Chưa nhập thư mục cũ.");
  const old = path.join(path.resolve(folder), "backend");
  const dest = path.join(__dirname, "..", "backend");
  if (
    !fs.existsSync(path.join(old, "server.js")) ||
    !fs.existsSync(path.join(old, ".env"))
  )
    throw Error("Chọn thư mục cũ chứa backend, mobile và CHAY-APP.bat.");
  const env = require("node:util").parseEnv(
    fs.readFileSync(path.join(old, ".env"), "utf8"),
  );
  if (env.DB_FILE)
    throw Error(
      "Dữ liệu đang dùng đường dẫn DB_FILE tùy chỉnh. Hãy kiểm tra đường dẫn này trước khi chép thủ công.",
    );
  const mysql = !!env.MYSQL_URL || fs.existsSync(path.join(old, ".mysql.json"));
  const files = [".env", ".mysql.json", "fitness.db"];
  if (files.some((f) => fs.existsSync(path.join(dest, f))))
    throw Error(
      "Thư mục mới đã có dữ liệu hoặc cấu hình. Hãy dùng bản giải nén mới.",
    );
  if (
    !env.MYSQL_URL &&
    !fs.existsSync(path.join(old, ".mysql.json")) &&
    !fs.existsSync(path.join(old, "fitness.db"))
  )
    throw Error("Không tìm thấy dữ liệu cũ.");
  let count;
  const tmp = fs.mkdtempSync(path.join(dest, "upgrade-"));
  try {
    for (const f of files) {
      const src = path.join(old, f);
      if (!fs.existsSync(src)) continue;
      const to = path.join(tmp, f);
      if (f === "fitness.db") {
        const db = new DatabaseSync(src, { readOnly: true });
        try {
          await backup(db, to);
        } finally {
          db.close();
        }
        const check = new DatabaseSync(to, { readOnly: true });
        try {
          if (
            check.prepare("PRAGMA integrity_check").get().integrity_check !==
            "ok"
          )
            throw Error("Bản sao SQLite không hợp lệ.");
          count = check.prepare("SELECT COUNT(*) AS n FROM accounts").get().n;
        } finally {
          check.close();
        }
      } else if (f === ".env") {
        const lines = fs
          .readFileSync(src, "utf8")
          .split(/\r?\n/)
          .filter(
            (line) =>
              !/^\s*(?:export\s+)?(JWT_SECRET|ADMIN_KEY)\s*=/.test(line),
          );
        for (const key of ["JWT_SECRET", "ADMIN_KEY"])
          lines.push(
            key + "=" + require("node:crypto").randomBytes(32).toString("hex"),
          );
        fs.writeFileSync(to, lines.join("\n") + "\n", { mode: 0o600 });
      } else fs.copyFileSync(src, to);
    }
    for (const f of files)
      if (fs.existsSync(path.join(tmp, f)))
        fs.copyFileSync(
          path.join(tmp, f),
          path.join(dest, f),
          fs.constants.COPYFILE_EXCL,
        );
    console.log(
      "Đã sao chép cấu hình, tạo JWT_SECRET và ADMIN_KEY mới trong backend/.env." +
        (mysql
          ? " Sẽ sử dụng MySQL."
          : count === undefined
            ? ""
            : " SQLite có " + count + " tài khoản.") +
        " Bây giờ mở CHAY-LOCAL.bat trong thư mục mới.",
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
async function main() {
  const rl = require("node:readline/promises").createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const folder =
      process.argv[2] ||
      (await rl.question(
        "Dán đường dẫn thư mục SmartFitnessSplit cũ rồi nhấn Enter: ",
      ));
    await upgrade(folder.trim().replace(/^"|"$/g, ""));
  } finally {
    rl.close();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = upgrade;
