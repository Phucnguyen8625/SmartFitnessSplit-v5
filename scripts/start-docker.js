const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { parseEnv } = require("node:util");

const root = path.resolve(__dirname, "..");
process.chdir(root);
const envFile = path.join(root, ".env.docker");
const action = process.argv[2] || "start";

function init() {
  if (fs.existsSync(envFile)) return;
  const secret = () => crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(
    envFile,
    [
      "# Local Docker configuration. Keep this file private and backed up.",
      "MYSQL_PASSWORD=" + secret(),
      "MYSQL_ROOT_PASSWORD=" + secret(),
      "JWT_SECRET=" + secret(),
      "ADMIN_KEY=" + secret(),
      "# WEATHER_KEY=",
      "# BOT_TOKEN=",
      "# WEATHER_DEMO=rain",
      "",
    ].join("\n"),
    { mode: 0o600, flag: "wx" },
  );
  console.log("Created .env.docker with unique local credentials.");
}

function compose(args) {
  const result = spawnSync("docker", ["compose", "--env-file", envFile, ...args], {
    cwd: root,
    stdio: "inherit",
    windowsHide: true,
    env: { ...process.env, ...parseEnv(fs.readFileSync(envFile, "utf8")) },
  });
  if (result.error) {
    console.error("Không chạy được Docker CLI. Hãy mở Docker Desktop và kiểm tra lại.");
    process.exit(127);
  }
  if (result.status !== 0) process.exit(result.status || 1);
}

if (!["start", "init", "up", "down", "logs", "ps"].includes(action)) {
  console.error("Unknown Docker action: " + action);
  process.exit(1);
}

init();
if (action === "init") {
  console.log("Docker credentials are ready in .env.docker.");
} else if (action === "down") {
  compose(["down"]); // Do not remove persistent volumes.
} else if (action === "logs") {
  compose(["logs", "--tail", "100", "-f"]);
} else if (action === "ps") {
  compose(["ps"]);
} else {
  compose(["up", "-d", "--build", "--wait", "--wait-timeout", "300", "db", "api"]);
  console.log("API: http://localhost:3000/health | Admin: http://localhost:3000/admin");
}
