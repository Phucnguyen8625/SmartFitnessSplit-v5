const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto"),
  { spawn } = require("node:child_process");
if (Number(process.versions.node.split(".")[0]) < 24) {
  console.error("Cần Node.js 24 trở lên.");
  process.exit(1);
}
const dir = path.join(__dirname, "..", "backend");
const env = path.join(dir, ".env");
if (!fs.existsSync(env)) {
  const random = () => crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(
    env,
    "JWT_SECRET=" +
      random() +
      "\nADMIN_KEY=" +
      random() +
      "\n" +
      fs.readFileSync(path.join(dir, ".env.example"), "utf8"),
    { mode: 0o600 },
  );
  console.log(
    "Đã tạo backend/.env. Xem ADMIN_KEY trong tệp này để mở trang quản trị.",
  );
}
const api = spawn(process.execPath, ["server.js"], {
  cwd: dir,
  stdio: "inherit",
});
const mobile = path.join(__dirname, "..", "mobile");
const expo = spawn(
  process.execPath,
  [path.join(mobile, "node_modules", "expo", "bin", "cli"), "start", "--lan"],
  { cwd: mobile, stdio: "inherit" },
);
function stop(code) {
  if (!api.killed) api.kill();
  if (!expo.killed) expo.kill();
  process.exitCode = code || 0;
}
api.once("exit", stop);
expo.once("exit", stop);
process.on("SIGINT", () => stop(0));
