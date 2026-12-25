const fs = require("node:fs");
const { qrSvg } = require("../../mobile/start");
const [url, file] = process.argv.slice(2);

function previewPage(link) {
  if (!/^exps:\/\/[a-z0-9-]+\.trycloudflare\.com\/expo$/.test(link)) {
    throw Error("Cần liên kết Expo Go của phiên 4G hiện tại.");
  }
  return `<!doctype html>
<html lang="vi"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Smart Fitness Split · QR 4G</title>
<style>
  body { margin:0 auto; padding:24px; max-width:520px; background:#101214;
    color:#f3f5f7; font:17px/1.5 system-ui,sans-serif; text-align:center }
  h1 { font-size:26px; margin:0 } strong { color:#dafa73 }
  svg { display:block; width:min(315px,100%); margin:20px auto; background:white }
  code { color:#82ddfa; overflow-wrap:anywhere }
</style>
<main>
  <h1>Smart Fitness Split · 4G</h1>
  <p><strong>Android</strong> · Expo Go → Scan QR Code<br>
  <strong>iPhone</strong> · Camera → Mở bằng Expo Go</p>
  ${qrSvg(link)}
  <code>${link}</code>
  <p>Dùng Expo Go hỗ trợ SDK 58. Nếu được hỏi, hãy xác nhận mở dự án từ máy của bạn.</p>
  <p>Giữ cửa sổ CHAY-4G mở. Khi khởi động lại, hãy dùng mã QR mới.</p>
</main></html>`;
}

fs.writeFileSync(file, previewPage(url));
