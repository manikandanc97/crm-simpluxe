import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  assertSafeDatabaseCommand,
  formatDatabaseSafetySummary,
} from "../lib/shared/database-safety.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");
const ENV_LOCAL_PATH = path.join(WEB_ROOT, ".env.local");

function loadEnvFileIfPresent(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!key || Object.prototype.hasOwnProperty.call(process.env, key)) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function fail(message) {
  console.error(`[db-command] BLOCKED: ${message}`);
  process.exit(1);
}

loadEnvFileIfPresent(ENV_LOCAL_PATH);

const args = process.argv.slice(2);
if (args.length === 0) {
  fail(
    "No database command supplied. Use npm run db:status, db:migrate:deploy, db:migrate:dev, db:reset, db:push, db:seed:demo or db:seed:demo-data."
  );
}

let guardCommand;
let guardArgs = [];
let spawnArgs;
let spawnCwd = WEB_ROOT;

if (args[0] === "seed") {
  const script = args[1];
  if (!["prisma/seed-demo.mjs", "prisma/seed-demo-data.mjs"].includes(script)) {
    fail("Use a configured demo seed script.");
  }
  guardCommand = "seed";
  guardArgs = args.slice(2);
  spawnArgs = [path.resolve(WEB_ROOT, script), ...guardArgs];
} else {
  guardCommand = args.slice(0, 2).join(" ").toLowerCase();
  guardArgs = args.slice(2);
  const prismaCli = path.join(WEB_ROOT, "node_modules", "prisma", "build", "index.js");
  if (!fs.existsSync(prismaCli)) {
    fail("Prisma CLI is not installed. Run npm install first.");
  }
  spawnArgs = [prismaCli, ...args];
}

let safety;
try {
  safety = assertSafeDatabaseCommand({
    command: guardCommand,
    env: process.env,
    args: guardArgs,
  });
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

if (process.env.NODE_ENV === "development") {
  console.info(
    `[db-command] ${guardCommand} -> ${formatDatabaseSafetySummary(safety)}`
  );
}

const result = spawnSync(process.execPath, spawnArgs, {
  cwd: spawnCwd,
  env: process.env,
  stdio: "inherit",
});

if (result.error) {
  console.error(`[db-command] Failed to start command: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
