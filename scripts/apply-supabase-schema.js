"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const repoRoot = path.resolve(__dirname, "..");
const migrationPath = path.join(repoRoot, "supabase", "migrations", "202605310001_cloud_sync_schema.sql");
const dbUrl = process.env.SUPABASE_DB_URL || process.env.SILHOUETTE_SUPABASE_DB_URL || "";

if (!fs.existsSync(migrationPath)) {
  console.error(`[SUPABASE] Migration file not found: ${migrationPath}`);
  process.exit(1);
}

if (process.argv.includes("--print")) {
  process.stdout.write(fs.readFileSync(migrationPath, "utf8"));
  process.exit(0);
}

if (!dbUrl) {
  console.error("[SUPABASE] Set SUPABASE_DB_URL or SILHOUETTE_SUPABASE_DB_URL to apply the schema.");
  console.error("[SUPABASE] Use --print to inspect the SQL without applying it.");
  process.exit(1);
}

const result = spawnSync("psql", [dbUrl, "-v", "ON_ERROR_STOP=1", "-f", migrationPath], {
  stdio: "inherit",
  windowsHide: true
});

if (result.error) {
  console.error(`[SUPABASE] Failed to run psql: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status || 0);
