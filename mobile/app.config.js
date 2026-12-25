const fs = require("node:fs");
const path = require("node:path");

module.exports = ({ config }) => {
  const services = process.env.GOOGLE_SERVICES_JSON || path.join(__dirname, "google-services.json");
  if (fs.existsSync(services)) config.android.googleServicesFile = services;
  return config;
};
