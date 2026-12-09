import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string; // salt:hash atau "google-oauth"
  picture?: string;
  verified?: boolean;
  createdAt: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");

function readUsers(): StoredUser[] {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];
    const raw = fs.readFileSync(USERS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredUser[]) : [];
  } catch {
    return [];
  }
}

function writeUsers(users: StoredUser[]) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf8");
  } catch {
    /* abaikan jika filesystem read-only (mis. Vercel serverless) */
  }
}

export function hashPassword(password: string, salt?: string) {
  const s = salt || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, s, 64).toString("hex");
  return `${s}:${derived}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(derived, "hex"));
}

export function findUserByEmailOrName(identifier: string): StoredUser | undefined {
  const q = identifier.trim().toLowerCase();
  if (!q) return undefined;
  return readUsers().find((u) => u.email.toLowerCase() === q || u.name.toLowerCase() === q);
}

export function createUser(
  name: string,
  email: string,
  passwordHashOrRaw: string,
  opts?: { isHashed?: boolean; verified?: boolean },
): { ok: true; user: StoredUser } | { ok: false; error: string } {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const users = readUsers();

  const existing = users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (existing) {
    if (!existing.verified && opts?.verified) {
      existing.verified = true;
      existing.name = cleanName;
      existing.passwordHash = opts.isHashed ? passwordHashOrRaw : hashPassword(passwordHashOrRaw);
      writeUsers(users);
      return { ok: true, user: existing };
    }
    return { ok: false, error: "Email sudah terdaftar. Silakan masuk." };
  }

  const user: StoredUser = {
    id: crypto.randomUUID(),
    name: cleanName,
    email: cleanEmail,
    passwordHash: opts?.isHashed ? passwordHashOrRaw : hashPassword(passwordHashOrRaw),
    verified: opts?.verified ?? false,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  writeUsers(users);
  return { ok: true, user };
}

export function upsertGoogleUser(name: string, email: string, picture?: string): StoredUser {
  const cleanEmail = email.trim().toLowerCase();
  const users = readUsers();
  const existing = users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (existing) {
    existing.name = name || existing.name;
    existing.picture = picture || existing.picture;
    existing.verified = true;
    writeUsers(users);
    return existing;
  }
  const user: StoredUser = {
    id: crypto.randomUUID(),
    name: name || cleanEmail.split("@")[0],
    email: cleanEmail,
    passwordHash: "google-oauth",
    picture: picture || "",
    verified: true,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  writeUsers(users);
  return user;
}
