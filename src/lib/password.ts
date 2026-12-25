import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const options = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
const prefix = `scrypt$${options.N}$${options.r}$${options.p}$`;

function deriveKey(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, options, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return prefix + salt.toString("hex") + "$" + key.toString("hex");
}

export async function verifyPassword(password: string, storedHash: string) {
  // Never let a stored value control the memory or CPU cost of verification.
  if (typeof storedHash !== "string" || !storedHash.startsWith(prefix)) return false;

  const parts = /^([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(storedHash.slice(prefix.length));
  if (!parts) return false;

  const actual = await deriveKey(password, Buffer.from(parts[1], "hex"));
  return timingSafeEqual(actual, Buffer.from(parts[2], "hex"));
}
