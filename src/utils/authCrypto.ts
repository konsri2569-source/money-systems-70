/**
 * Client-side Web Crypto helpers for salted SHA-256 password hashing & verification.
 * Supports verifying both salted `sha256$<saltHex>$<hashHex>` entries and legacy
 * plaintext rows already stored in existing Google Sheets `FIN_Users` tabs.
 */

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256Hex(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return toHex(new Uint8Array(digest));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isPasswordHashed(stored: string): boolean {
  return typeof stored === 'string' && stored.startsWith('sha256$');
}

export async function hashPassword(plain: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const saltHex = toHex(saltBytes);
  const hashHex = await sha256Hex(`${saltHex}:${plain}`);
  return `sha256$${saltHex}$${hashHex}`;
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  if (stored.startsWith('sha256$')) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const [, saltHex, expectedHex] = parts;
    if (!saltHex || !expectedHex) return false;
    const actualHex = await sha256Hex(`${saltHex}:${plain}`);
    return constantTimeEqual(actualHex, expectedHex);
  }
  return constantTimeEqual(String(plain), String(stored));
}
