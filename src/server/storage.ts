import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const MAX_BYTES = () => Number(process.env.MAX_UPLOAD_MB || 20) * 1024 * 1024;
const ROOT = () => path.resolve(process.env.STORAGE_DIR || "./storage");
export const useDbStorage = () => process.env.VERCEL === "1" || process.env.STORAGE_MODE === "db";

const ALLOWED_MIMES: Record<string, (buf: Buffer) => boolean> = {
  "application/pdf": (b) => b.subarray(0, 5).toString("ascii") === "%PDF-",
  "image/png": (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  "image/jpeg": (b) => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  "image/webp": (b) => b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": (b) => b.subarray(0, 2).toString("ascii") === "PK",
  "text/plain": () => true,
  "text/csv": () => true,
};

export function sanitizeFilename(name: string) {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "file";
}

export async function savePrivateFile(agencyId: string, file: File) {
  if (file.size <= 0) throw new Error("Empty file.");
  if (file.size > MAX_BYTES()) throw new Error(`File exceeds ${process.env.MAX_UPLOAD_MB || 20} MB limit.`);
  const buf = Buffer.from(await file.arrayBuffer());
  const validator = ALLOWED_MIMES[file.type];
  if (!validator || !validator(buf)) {
    throw new Error(`Unsupported or invalid file signature (${file.type || "unknown"}). Allowed: PDF, PNG, JPEG, WEBP, DOCX, TXT, CSV.`);
  }
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  const safeAgency = agencyId.replace(/[^a-zA-Z0-9_-]/g, "");
  const key = `${safeAgency}/${crypto.randomUUID()}`;

  if (!useDbStorage()) {
    const fullPath = path.join(ROOT(), key);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, buf);
  }

  return {
    storageKey: key,
    originalName: sanitizeFilename(file.name),
    mimeType: file.type,
    size: buf.length,
    sha256,
    content: useDbStorage() ? buf : undefined,
  };
}

export async function readPrivateFile(storageKey: string, dbContent?: Buffer | Uint8Array | null) {
  if (dbContent) return Buffer.from(dbContent);
  const root = ROOT();
  const full = path.resolve(root, storageKey);
  if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage path");
  return fs.readFile(full);
}
