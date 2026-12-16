import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

if (fs.existsSync(".env") && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(".env");
}

function decryptArchive(filePath: string, backupKey: string) {
  const buf = fs.readFileSync(filePath);
  if (buf.subarray(0, 8).toString("ascii") !== "MCRMBAK2") throw new Error("Invalid backup archive header");
  const iv = buf.subarray(8, 20);
  const tag = buf.subarray(20, 36);
  const enc = buf.subarray(36);
  const key = crypto.createHash("sha256").update(backupKey).digest();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const compressed = Buffer.concat([decipher.update(enc), decipher.final()]);
  return JSON.parse(zlib.gunzipSync(compressed).toString("utf8")) as {
    createdAt: string;
    tables: Record<string, Record<string, unknown>[]>;
    storageFiles: { rel: string; data: string }[];
  };
}

async function main() {
  const filePath = process.argv[2];
  if (!filePath || !fs.existsSync(filePath)) {
    console.error("Usage: tsx scripts/restore.ts <path-to-backup.mcrmbak> [--target-db=migration_crm_restore] [--verify-only]");
    process.exit(1);
  }
  const backupKey = process.env.BACKUP_KEY;
  if (!backupKey) throw new Error("BACKUP_KEY is not configured in .env");

  const data = decryptArchive(filePath, backupKey);
  const totalRows = Object.values(data.tables).reduce((s, r) => s + r.length, 0);
  console.log(`Archive decrypted & integrity verified (created ${data.createdAt}, ${Object.keys(data.tables).length} tables, ${totalRows} rows, ${data.storageFiles.length} storage files).`);

  if (process.argv.includes("--verify-only")) return;

  const targetArg = process.argv.find((a) => a.startsWith("--target-db="));
  const targetDb = targetArg ? targetArg.split("=")[1] : "migration_crm_restore";
  const baseUrl = new URL(process.env.DATABASE_URL!);
  const targetUrl = new URL(baseUrl.toString());
  targetUrl.pathname = `/${targetDb}`;

  const adminUrl = new URL(baseUrl.toString());
  adminUrl.pathname = "/postgres";
  const adminPrisma = new PrismaClient({ datasources: { db: { url: adminUrl.toString() } } });
  try {
    await adminPrisma.$executeRawUnsafe(`CREATE DATABASE "${targetDb}"`);
    console.log(`Created isolated database "${targetDb}".`);
  } catch {
    // already exists
  } finally {
    await adminPrisma.$disconnect();
  }

  execFileSync(process.execPath, [path.resolve("node_modules/prisma/build/index.js"), "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: targetUrl.toString() },
    stdio: "pipe",
  });

  const targetPrisma = new PrismaClient({ datasources: { db: { url: targetUrl.toString() } } });
  try {
    await targetPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET session_replication_role = 'replica'`);
      for (const [table, rows] of Object.entries(data.tables)) {
        await tx.$executeRawUnsafe(`TRUNCATE TABLE "${table}" CASCADE`);
        for (const row of rows) {
          await tx.$executeRawUnsafe(
            `INSERT INTO "${table}" SELECT * FROM jsonb_populate_record(NULL::"${table}", $1::jsonb)`,
            JSON.stringify(row),
          );
        }
      }
      await tx.$executeRawUnsafe(`SET session_replication_role = 'origin'`);
    });
    console.log(`Restored ${totalRows} rows into "${targetDb}".`);
  } finally {
    await targetPrisma.$disconnect();
  }

  const restoreStorageDir = targetDb === "migration_crm"
    ? path.resolve(process.env.STORAGE_DIR || "./storage")
    : path.resolve("data", `restore-storage-${targetDb}`);
  for (const f of data.storageFiles) {
    const dest = path.resolve(restoreStorageDir, f.rel);
    if (!dest.startsWith(restoreStorageDir + path.sep)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(f.data, "base64"));
  }
  console.log(`Restored ${data.storageFiles.length} file(s) to ${restoreStorageDir}.`);
}

main().catch((e) => {
  console.error("Restore failed:", e);
  process.exit(1);
});
