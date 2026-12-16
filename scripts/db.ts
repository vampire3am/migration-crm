import fs from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

if (fs.existsSync(".env") && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(".env");
}

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "data", "pg");
const PID_FILE = path.join(ROOT, "data", "pg.pid");

const port = Number(process.env.PG_PORT || 54329);
const user = process.env.PG_USER || "crm_app";
const password = process.env.PG_PASSWORD || "crm_local_pass_2026";
const dbName = "migration_crm";

function getPg() {
  return new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user,
    password,
    port,
    persistent: true,
    onLog: (msg) => {
      if (process.env.DEBUG_PG) console.log("[pg]", msg);
    },
  });
}

async function start() {
  fs.mkdirSync(path.dirname(DATA_DIR), { recursive: true });
  const pg = getPg();
  const initialized = fs.existsSync(path.join(DATA_DIR, "PG_VERSION"));
  if (!initialized) {
    console.log("Initialising embedded PostgreSQL data directory...");
    await pg.initialise();
  }
  console.log(`Starting PostgreSQL on port ${port}...`);
  await pg.start();

  // Ensure database exists
  const client = pg.getPgClient("postgres");
  await client.connect();
  const res = await client.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [dbName]);
  if (res.rowCount === 0) {
    await client.query(`CREATE DATABASE "${dbName}" OWNER "${user}"`);
    console.log(`Created database "${dbName}".`);
  }
  await client.end();

  // Save PID from postmaster.pid if present
  const postmaster = path.join(DATA_DIR, "postmaster.pid");
  if (fs.existsSync(postmaster)) {
    const pid = fs.readFileSync(postmaster, "utf8").split("\n")[0]?.trim();
    if (pid) fs.writeFileSync(PID_FILE, pid);
  }
  console.log("PostgreSQL is running.");

  // Keep alive only if --daemon flag passed; otherwise exit cleanly (postmaster stays detached)
  if (!process.argv.includes("--daemon")) {
    process.exit(0);
  }
}

async function stop() {
  const postmaster = path.join(DATA_DIR, "postmaster.pid");
  if (!fs.existsSync(postmaster)) {
    console.log("PostgreSQL does not appear to be running.");
    return;
  }
  const pg = getPg();
  try {
    await pg.stop();
    console.log("PostgreSQL stopped.");
  } catch (e) {
    console.error("Failed to stop PostgreSQL:", (e as Error).message);
    process.exit(1);
  }
}

const cmd = process.argv[2] || "start";
if (cmd === "start") start().catch((e) => { console.error(e); process.exit(1); });
else if (cmd === "stop") stop().catch((e) => { console.error(e); process.exit(1); });
else {
  console.error("Usage: tsx scripts/db.ts [start|stop]");
  process.exit(1);
}
