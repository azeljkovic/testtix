import { createHash, randomBytes } from 'node:crypto';

/** 32 random bytes, base64url-encoded without padding: the format of every issued token. */
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** A new random token for a cookie or an email link. Store only its `hashToken()`. */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

/** SHA-256 of a token, hex-encoded: what the database stores in place of the token. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
