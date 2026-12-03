import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

const CIPHER_PREFIX = 'v1';

function deriveKey(secret: string): Buffer {
  return createHash('sha256')
    .update(`dev_cor:ai_provider_config:v1:${secret}`)
    .digest();
}

export function encryptAiSecret(plain: string, secret: string): string {
  const trimmed = plain.trim();
  if (!trimmed) {
    throw new Error('Cannot encrypt empty secret');
  }
  const key = deriveKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(trimmed, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    CIPHER_PREFIX,
    iv.toString('hex'),
    tag.toString('hex'),
    ciphertext.toString('hex'),
  ].join(':');
}

export function decryptAiSecret(
  payload: string | null | undefined,
  secret: string,
): string | null {
  if (!payload || !secret) return null;
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== CIPHER_PREFIX) return null;
  try {
    const iv = Buffer.from(parts[1]!, 'hex');
    const tag = Buffer.from(parts[2]!, 'hex');
    const ciphertext = Buffer.from(parts[3]!, 'hex');
    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
      return null;
    }
    const decipher = createDecipheriv('aes-256-gcm', deriveKey(secret), iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
    return plain.trim() || null;
  } catch {
    return null;
  }
}

export function maskAiSecret(plain: string | null | undefined): string {
  const trimmed = plain?.trim() ?? '';
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '****';
  const head = trimmed.slice(0, 3);
  const tail = trimmed.slice(-4);
  return `${head}****${tail}`;
}
