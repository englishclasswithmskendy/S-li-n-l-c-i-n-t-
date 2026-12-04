/**
 * Bảo mật, chuẩn hóa tên tiếng Việt, kiểm tra Password & băm SHA-256 có muối.
 */

export function normalizeText(str: string): string {
  return String(str ?? '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeKey(str: string): string {
  return normalizeText(str).replace(/[^a-z0-9]+/g, '_');
}

export interface ParsedStudentName {
  nickname: string;
  normalizedFull: string;
  normalizedNoNick: string;
  normalizedNick: string;
}

export function parseStudentName(fullName: string): ParsedStudentName {
  const raw = String(fullName ?? '').trim();
  const match = raw.match(/\(([^)]+)\)/);
  const nickname = match ? match[1].trim() : '';
  const noNick = raw.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    nickname,
    normalizedFull: normalizeText(raw),
    normalizedNoNick: normalizeText(noNick),
    normalizedNick: nickname ? normalizeText(nickname) : '',
  };
}

export function getNameInitial(fullName: string): string {
  const clean = String(fullName ?? '').replace(/\([^)]*\)/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  const last = parts[parts.length - 1] || 'B';
  return last.charAt(0).toUpperCase();
}

export function isWeakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true; // 111111, 000000
  const asc = '01234567890123456789';
  const desc = '98765432109876543210';
  if (asc.includes(pin) || desc.includes(pin)) return true; // 123456, 654321
  if (/^(\d{2})\1+$/.test(pin) || /^(\d{3})\1+$/.test(pin)) return true; // 121212, 123123
  if (/^(\d)\1(\d)\2(\d)\3$/.test(pin)) return true; // 112233
  const common = ['1234', '0000', '1111', '2024', '2025', '2026', '2027', '1122', '2580'];
  return common.includes(pin);
}

export function validatePin(pin: string): { ok: boolean; message?: string } {
  const str = String(pin ?? '').trim();
  if (!/^\d{4,8}$/.test(str)) {
    return { ok: false, message: 'Password phải là chữ số từ 4 đến 8 ký tự.' };
  }
  if (isWeakPin(str)) {
    return {
      ok: false,
      message: 'Password quá dễ đoán (như 123456, 111111...). Vui lòng chọn số khác an toàn hơn.',
    };
  }
  return { ok: true };
}

export function generateStrongPin(rng: () => number = Math.random): string {
  for (let attempt = 0; attempt < 200; attempt++) {
    let digits = '';
    for (let i = 0; i < 6; i++) {
      digits += String(Math.floor(rng() * 10));
    }
    if (!isWeakPin(digits)) {
      return digits;
    }
  }
  return '482915';
}

export function generateRandomHex(bytesLength = 16): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const arr = new Uint8Array(bytesLength);
    globalThis.crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let out = '';
  for (let i = 0; i < bytesLength; i++) {
    out += Math.floor(Math.random() * 256)
      .toString(16)
      .padStart(2, '0');
  }
  return out;
}

// Pure synchronous SHA-256 (works identically in browser & Node tests)
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export function hashPassword(plain: string, salt: string, iterations = 120): string {
  let digest = `${salt}|${plain}`;
  for (let i = 0; i < iterations; i++) {
    digest = sha256Hex(`${digest}|${i}`);
  }
  return digest;
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function verifyPassword(plain: string, salt: string, expectedHash: string): boolean {
  if (!salt || !expectedHash) return false;
  return constantTimeEqual(hashPassword(plain, salt), expectedHash);
}

export function escapeHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
