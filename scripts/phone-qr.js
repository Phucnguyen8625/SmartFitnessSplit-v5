const fs = require("node:fs");
const { qrSvg } = require("../mobile/start");
const [url, file] = process.argv.slice(2);
fs.writeFileSync(file, qrSvg(url).replace("<path", '<rect x="-4" y="-4" width="100%" height="100%" fill="white"/><path'));
