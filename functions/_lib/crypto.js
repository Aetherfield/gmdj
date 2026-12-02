const PBKDF2_ITERS = 100000; // Cloudflare Workers WebCrypto 上限为 100,000

const te = new TextEncoder();

export function toHex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function fromHex(hex) {
  const clean = String(hex || "").trim();
  if (!/^[0-9a-fA-F]+$/.test(clean) || clean.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function constantTimeEqual(aBytes, bBytes) {
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) diff |= aBytes[i] ^ bBytes[i];
  return diff === 0;
}

export async function sha256Hex(str) {
  const buf = await crypto.subtle.digest("SHA-256", te.encode(String(str)));
  return toHex(buf);
}

export async function sameSecret(a, b) {
  if (!a || !b) return false;
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", te.encode(String(a))),
    crypto.subtle.digest("SHA-256", te.encode(String(b))),
  ]);
  return constantTimeEqual(new Uint8Array(ha), new Uint8Array(hb));
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", te.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERS },
    key,
    256
  );
  return `pbkdf2_sha256$${PBKDF2_ITERS}$${toHex(salt)}$${toHex(bits)}`;
}

export async function verifyPassword(password, stored) {
  if (!stored || !password) return false;
  const parts = String(stored).split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
  const iters = Math.min(PBKDF2_ITERS, Math.max(1000, parseInt(parts[1], 10) || PBKDF2_ITERS));
  const salt = fromHex(parts[2]);
  const expected = fromHex(parts[3]);
  if (!salt.length || !expected.length) return false;
  const key = await crypto.subtle.importKey("raw", te.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: iters },
    key,
    expected.length * 8
  );
  return constantTimeEqual(new Uint8Array(bits), expected);
}

export function randomHex(bytes = 16) {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

export function randomDigits(len = 6) {
  const arr = crypto.getRandomValues(new Uint8Array(len));
  return [...arr].map((n) => String(n % 10)).join("");
}

export function randomOrderCode() {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const arr = crypto.getRandomValues(new Uint8Array(6));
  return "GM-" + [...arr].map((n) => alphabet[n % alphabet.length]).join("");
}

async function getHmacKey(secret) {
  return crypto.subtle.importKey("raw", te.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signSessionToken(sessionId, secret) {
  const key = await getHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, te.encode(sessionId));
  return `${sessionId}.${toHex(sig)}`;
}

export async function verifySessionToken(token, secret) {
  if (!token || !secret) return null;
  const idx = token.lastIndexOf(".");
  if (idx <= 0) return null;
  const sid = token.slice(0, idx);
  const sigHex = token.slice(idx + 1);
  if (!/^[0-9a-f]{32,64}$/.test(sid)) return null;
  const sigBytes = fromHex(sigHex);
  if (sigBytes.length !== 32) return null;
  const key = await getHmacKey(secret);
  const ok = await crypto.subtle.verify("HMAC", key, sigBytes, te.encode(sid));
  return ok ? sid : null;
}
