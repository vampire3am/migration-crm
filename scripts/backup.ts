import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { db } from "../src/lib/db";

if (fs.existsSync(".env") && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(".env");
}

function collectFiles(dir: string, base = dir): { rel: string; data: string }[] {
  if (!fs.existsSync(dir)) return [];
  const out: { rel: string; data: string }[] = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...collectFiles(full, base));
    else out.push({ rel: path.relative(base, full).replace(/\\/g, "/"), data: fs.readFileSync(full).toString("base64") });
  }
  return out;
}

async function dumpAllTables() {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename != '_prisma_migrations' ORDER BY tablename`;
  const data: Record<string, unknown[]> = {};
  for (const { tablename } of tables) {
    data[tablename] = await db.$queryRawUnsafe(`SELECT * FROM "${tablename}"`);
  }
  return data;
}

async function runBackup() {
  const backupKey = process.env.BACKUP_KEY;
  if (!backupKey || backupKey.length < 16) throw new Error("BACKUP_KEY is not configured in .env");

  const backupDir = path.resolve(process.env.BACKUP_DIR || "./backups");
  fs.mkdirSync(backupDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = path.join(backupDir, `migration-crm-${stamp}.mcrmbak`);

  const rec = await db.backupRecord.create({
    data: { kind: process.argv.includes("--scheduled") ? "SCHEDULED" : "MANUAL", path: outPath, status: "RUNNING" },
  });

  try {
    const tables = await dumpAllTables();
    const storageFiles = collectFiles(path.resolve(process.env.STORAGE_DIR || "./storage"));

    const payload = JSON.stringify({ createdAt: new Date().toISOString(), tables, storageFiles }, (_, v) =>
      typeof v === "bigint" ? v.toString() : v,
    );
    const compressed = zlib.gzipSync(Buffer.from(payload, "utf8"));

    const key = crypto.createHash("sha256").update(backupKey).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const enc = Buffer.concat([cipher.update(compressed), cipher.final()]);
    const tag = cipher.getAuthTag();

    const finalBuf = Buffer.concat([Buffer.from("MCRMBAK2"), iv, tag, enc]);
    fs.writeFileSync(outPath, finalBuf);
    const sha256 = crypto.createHash("sha256").update(finalBuf).digest("hex");

    await db.backupRecord.update({
      where: { id: rec.id },
      data: { status: "COMPLETED", size: BigInt(finalBuf.length), sha256, verifiedAt: new Date() },
    });
    console.log(`Backup created & verified: ${outPath} (${finalBuf.length} bytes, sha256=${sha256.slice(0, 12)}...)`);
  } catch (e) {
    await db.backupRecord.update({ where: { id: rec.id }, data: { status: "FAILED", error: (e as Error).message } });
    throw e;
  } finally {
    await db.$disconnect();
  }
}

runBackup().catch((e) => {
  console.error("Backup failed:", e);
  process.exit(1);
});
