// Serve the project's own production JS exports using Expo Updates protocol v1.
const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const { expo } = require("../../mobile/app.json");
const root = path.join(__dirname, "../../mobile/.expo/phone-4g");
const sdkVersion = expo.runtimeVersion.replace(/^exposdk:/, "");
const platforms = ["android", "ios"];
const mime = { wav: "audio/wav", png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
const hash = bytes => createHash("sha256").update(bytes).digest("base64url");

// A self-hosted export has no EAS signing identity. Follow Expo CLI's
// anonymous scope format and keep storage stable across tunnel changes.
function localScopeKey() {
  const file = path.join(root, "../phone-4g-id");
  if (!fs.existsSync(file)) fs.writeFileSync(file, randomUUID(), { flag: "wx" });
  const id = fs.readFileSync(file, "utf8").trim();
  if (!/^[0-9a-f-]{36}$/.test(id)) throw Error("ID Expo Go cục bộ không hợp lệ.");
  return `@anonymous/${expo.slug}-${id}`;
}

function manifestFor(origin, platform, files, scopeKey) {
  function asset(filename, ext) {
    const relative = filename.replaceAll("\\", "/");
    const bytes = fs.readFileSync(path.join(root, "export", relative));
    const digest = hash(bytes);
    if (!ext && (!relative.endsWith(".js") || !bytes.includes(origin))) {
      throw Error(`Bản ${platform} phải là JavaScript dùng API ${origin}. Hãy xuất lại với --no-bytecode.`);
    }
    return {
      key: ext ? path.basename(relative) : digest,
      hash: digest,
      contentType: ext ? mime[ext] || "application/octet-stream" : "application/javascript",
      ...(ext && { fileExtension: "." + ext }),
      url: origin + "/" + relative,
    };
  }
  const { name, slug, version, orientation, userInterfaceStyle, runtimeVersion } = expo;
  return {
    id: randomUUID(), createdAt: new Date().toISOString(), runtimeVersion,
    launchAsset: asset(files.bundle),
    assets: files.assets.map(item => asset(item.path, item.ext)),
    metadata: {},
    extra: {
      scopeKey,
      expoClient: { name, slug, version, sdkVersion, orientation, userInterfaceStyle,
        [platform]: expo[platform] },
    },
  };
}

async function check(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw Error(`${url} HTTP ${response.status}`);
  return response;
}

async function verify(origin, platform, expected) {
  // No Expo session. Check the actual platform response and every referenced file.
  const response = await check(origin + "/expo", {
    "expo-platform": platform, "expo-runtime-version": expo.runtimeVersion,
    "expo-protocol-version": "1", "expo-client-environment": "EXPO_DEVICE",
    "expo-updates-environment": "EXPO_DEVICE", "exponent-version": sdkVersion,
    accept: "multipart/mixed,application/expo+json,application/json",
  });
  const actual = await response.json();
  if (!actual.extra?.scopeKey?.startsWith(`@anonymous/${expo.slug}-`)) {
    throw Error("Bản tự lưu trữ cần scopeKey ẩn danh để Expo Go Android nạp module.");
  }
  if (response.headers.get("expo-protocol-version") !== "1" ||
      JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw Error(`Máy chủ trả sai bản ${platform}.`);
  }
  for (const asset of [expected.launchAsset, ...expected.assets]) {
    const file = await check(asset.url);
    if (hash(Buffer.from(await file.arrayBuffer())) !== asset.hash) {
      throw Error("Tệp tải xuống không khớp: " + asset.url);
    }
  }
  console.log(`Expo Go ${platform} SDK ${sdkVersion}: OK`);
}

async function main(origin) {
  if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(origin)) throw Error("URL 4G không hợp lệ.");
  const { fileMetadata } = JSON.parse(fs.readFileSync(path.join(root, "export/metadata.json"), "utf8"));
  const scopeKey = localScopeKey();
  const manifests = platforms.map(platform => manifestFor(origin, platform, fileMetadata[platform], scopeKey));
  for (const [i, platform] of platforms.entries()) {
    fs.writeFileSync(path.join(root, `${platform}-${sdkVersion}.json`), JSON.stringify(manifests[i]));
  }
  for (const [i, platform] of platforms.entries()) {
    for (let attempt = 1; ; attempt++) {
      try {
        await verify(origin, platform, manifests[i]);
        break;
      } catch (error) {
        if (attempt === 3) throw error;
        await delay(2000);
      }
    }
  }
}

if (require.main === module) main(process.argv[2]).catch(error => {
  console.error(error.message, error.cause?.message || "");
  process.exitCode = 1;
});
