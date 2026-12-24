import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "prisma/config";
import { assertSafeDatabaseCommand } from "./lib/shared/database-safety.mjs";

function loadEnvLocalIfPresent(): void {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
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

loadEnvLocalIfPresent();

const argv = process.argv.slice(2);
const KNOWN_TOP_LEVEL = new Set([
  "generate",
  "format",
  "validate",
  "migrate",
  "db",
  "studio",
  "version",
  "init",
  "debug",
  "platform",
  "telemetry",
]);

const topIndex = argv.findIndex((arg) => KNOWN_TOP_LEVEL.has(arg));
const topLevel = topIndex >= 0 ? argv[topIndex] : "";
let cliCommand = topLevel;

if (topLevel === "migrate" || topLevel === "db") {
  const subcommand = argv.slice(topIndex + 1).find((arg) => !arg.startsWith("-"));
  cliCommand = subcommand ? `${topLevel} ${subcommand}` : topLevel;
}

if (
  cliCommand === "generate" ||
  cliCommand === "format" ||
  cliCommand === "validate" ||
  cliCommand === "version"
) {
  // These commands do not connect to or modify the database.
} else if (cliCommand) {
  assertSafeDatabaseCommand({
    command: cliCommand,
    env: process.env,
    args: argv,
  });
} else {
  // Fail closed on unrecognized Prisma CLI invocations.
  assertSafeDatabaseCommand({ command: "", env: process.env, args: argv });
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
});
