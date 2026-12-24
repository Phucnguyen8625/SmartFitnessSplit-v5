const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { networkInterfaces } = require("node:os");
const { createServer } = require("node:http");
const { isIPv4, createServer: tcpServer } = require("node:net");

function laptopAddress() {
  const candidates = Object.entries(networkInterfaces())
    .filter(([name]) => !/vEthernet|virtual|wsl|docker|vmware|loopback|vpn|tunnel/i.test(name))
    .flatMap(([name, entries]) =>
      entries.filter((entry) => entry.family === "IPv4" && !entry.internal && lanIP(entry.address))
        .map(({ address }) => ({ address, wifi: /wi-?fi|wireless|wlan/i.test(name) })))
    .sort((a, b) => Number(b.wifi) - Number(a.wifi));
  return candidates[0]?.address || "";
}

function lanIP(ip) {
  return isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
}

function qrSvg(url) {
  const pixels = require("toqr").toQR(url);
  const size = Math.sqrt(pixels.length);
  let path = "";
  pixels.forEach((dark, i) => {
    if (dark) path += `M${i % size} ${Math.floor(i / size)}h1v1h-1z`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mã QR Expo Go" viewBox="-4 -4 ${size+8} ${size+8}" shape-rendering="crispEdges"><path d="${path}"/></svg>`;
}

function serveQr(req, res, port = 8081, address = laptopAddress()) {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname !== "/") return res.writeHead(404).end();
  const host = url.searchParams.get("ip") ?? address;
  const ip = lanIP(host) ? host : "";
  const link = `exp://${ip}:${port}`;
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
  });
  res.end(`<!doctype html><html lang="vi"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Smart Fitness Split · Expo Go</title>
    <style>
      *{box-sizing:border-box}body{margin:0;color:#f3f5f7;background:#101214;
      font:16px/1.5 system-ui,sans-serif;min-height:100vh;display:grid;place-items:center;padding:24px}
      main{max-width:430px;text-align:center}h1{font-size:26px;margin:0}
      svg{background:white;width:min(300px,100%);border-radius:16px;display:block;margin:24px auto 12px}
      p,details{color:#bdc5cb}a,code,summary{color:#dafa73}details{margin:22px auto}
      summary,button{cursor:pointer}input,button{padding:12px;font:inherit;border:0;border-radius:9px}
      input{max-width:100%;width:190px}button{background:#dafa73;font-weight:600}
      form{margin-top:12px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
    </style>
    <main><h1>Smart Fitness Split</h1>
      <p>Kết nối điện thoại và laptop với cùng Wi-Fi.<br>Quét mã bằng Camera iPhone hoặc Expo Go trên Android.</p>
      ${ip ? qrSvg(link) + "<code>" + link + "</code>" : "<p>Nhập địa chỉ IPv4 mạng riêng của laptop để tạo mã QR.</p>"}
      <details ${ip ? "" : "open"}><summary>Đổi địa chỉ Wi-Fi của laptop</summary>
        <p>Trong Cài đặt Windows, mở Mạng và Internet → Wi-Fi → Thuộc tính mạng. Tìm địa chỉ IPv4.</p>
        <form method="get"><input aria-label="IPv4 của laptop" name="ip" value="${ip}" placeholder="192.168.1.20" required maxlength="15"><button>Tạo mã QR</button></form>
      </details>
      <a href="http://localhost:3000/admin">Mở trang quản trị</a>
    </main></html>`);
}

// Keep the QR link and the Metro process on the same port, including during
// the transition from an older container still occupying 8081.
function available(port) {
  return new Promise((resolve, reject) => {
    const server = tcpServer();
    server.once("error", (error) => {
      if (["EADDRINUSE", "EACCES"].includes(error.code)) resolve(false);
      else reject(error);
    });
    server.listen(port, "0.0.0.0", () => server.close(() => resolve(true)));
  });
}

function ensureDependencies() {
  if (["expo/bin/cli", "toqr/package.json"].every((name) =>
    fs.existsSync(path.join(__dirname, "node_modules", name)))) return;
  if (!process.env.npm_execpath) throw Error("Chạy npm.cmd run setup:mobile trước.");
  console.log("Đang cài thư viện cho Expo trên máy tính…");
  const install = spawnSync(process.execPath, [
    process.env.npm_execpath, "--prefix", __dirname, "ci", "--no-audit", "--no-fund",
  ], { cwd: __dirname, stdio: "inherit", windowsHide: true });
  if (install.status !== 0) throw Error("Không cài được thư viện. Thử lại bằng npm.cmd run setup:mobile.");
}

async function main() {
  ensureDependencies();
  const port = await available(8081) ? 8081 : 8083;
  if (port !== 8081) {
    if (!(await available(port))) throw Error("Cổng 8081 và 8083 đều bận. Hãy đóng Expo cũ.");
    console.log("Cổng 8081 đang bận. Expo dùng cổng 8083.");
  }
  const address = process.env.FITNESS_LAN_IP || process.env.REACT_NATIVE_PACKAGER_HOSTNAME || laptopAddress();
  // Expo Go on a physical iPhone needs the CLI to resolve the signed-in account.
  const env = { ...process.env, EXPO_NO_TELEMETRY: "1" };
  if (env.EXPO_OFFLINE === "1") {
    console.warn("EXPO_OFFLINE đang bật. Hãy tắt chế độ offline để Expo Go trên iPhone xác minh tài khoản.");
  }
  if (lanIP(address)) env.REACT_NATIVE_PACKAGER_HOSTNAME = address;

  const expo = spawn(process.execPath, [
    "node_modules/expo/bin/cli", "start", "--go", "--lan", "--port", String(port),
    "--max-workers", "2",
  ], { cwd: __dirname, stdio: "inherit", env });
  const page = createServer((req, res) => serveQr(req, res, port, address));
  let qrPort = 8082;
  page.on("error", (error) => {
    if (qrPort === 8082 && ["EADDRINUSE", "EACCES"].includes(error.code)) {
      qrPort = 8084;
      page.listen(qrPort, "127.0.0.1");
    } else {
      console.warn("Không mở được trang QR (" + error.code + "). Quét mã trong terminal.");
    }
  });
  page.once("listening", () => {
    const url = "http://localhost:" + qrPort + "/";
    console.log("Mã QR Expo Go trên laptop: " + url);
    if (process.env.FITNESS_OPEN_QR === "1" && process.platform === "win32") {
      spawn("explorer.exe", [url], { windowsHide: true, stdio: "ignore" })
        .on("error", () => console.warn("Hãy tự mở trang QR trên trình duyệt.")).unref();
    }
  });
  page.listen(qrPort, "127.0.0.1");
  console.log("Giữ terminal mở. Ctrl+C chỉ dừng Expo và trang QR.");
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => { if (!expo.killed) expo.kill(signal); });
  }
  expo.once("error", (error) => console.error(error.message));
  expo.once("close", (code, signal) => {
    page.close();
    process.exitCode = signal === "SIGINT" ? 0 : (code ?? 1);
  });
  return { expo, page, port };
}

if (require.main === module) main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

module.exports = { main, serveQr, lanIP, qrSvg };

