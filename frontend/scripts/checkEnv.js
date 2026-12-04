const fs = require("fs");
const path = require("path");

const envFiles = [
  ".env.production.local",
  ".env.production",
  ".env.local",
  ".env",
];

const readEnvFileValue = (key) => {
  const rootDir = path.resolve(__dirname, "..");
  for (const filename of envFiles) {
    const filePath = path.join(rootDir, filename);
    if (!fs.existsSync(filePath)) continue;
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIndex = trimmed.indexOf("=");
      if (eqIndex === -1) continue;
      const k = trimmed.slice(0, eqIndex).trim();
      if (k === key) {
        return trimmed
          .slice(eqIndex + 1)
          .trim()
          .replace(/^["']|["']$/g, "");
      }
    }
  }
  return "";
};

const apiUrl = (
  process.env.REACT_APP_API_URL ||
  readEnvFileValue("REACT_APP_API_URL") ||
  ""
).trim();

if (!apiUrl) {
  console.error(
    "ERROR: REACT_APP_API_URL is required for production builds.\n" +
      "Set REACT_APP_API_URL in your Vercel Project Settings -> Environment Variables " +
      "(e.g. https://your-backend-service.onrender.com) before running npm run build."
  );
  process.exit(1);
}

const isLocalhostUrl = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(
  apiUrl
);

if (process.env.VERCEL === "1" && isLocalhostUrl) {
  console.error(
    `ERROR: REACT_APP_API_URL (${apiUrl}) points to localhost in a Vercel deployment. ` +
      "Set REACT_APP_API_URL to your deployed Render backend URL."
  );
  process.exit(1);
}

if (isLocalhostUrl) {
  console.warn(
    `WARNING: Building production bundle with localhost REACT_APP_API_URL (${apiUrl}).`
  );
}
