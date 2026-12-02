import * as crypto from 'crypto';

export interface StayTokenPayload {
  reservationId: string;
  propertyId: string;
  exp: number; // Unix ms
}

function getSecret(): string {
  return process.env.SESSION_SECRET || 'mud-and-leaf-dev-stay-secret';
}

/**
 * Generates an HMAC-SHA256 signed, stay-specific guest portal token.
 * Avoids exposing private guest data through permanent room QR codes.
 */
export function signStayToken(payload: StayTokenPayload): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifyStayToken(token: string): StayTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getSecret())
    .update(data)
    .digest('base64url');

  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as StayTokenPayload;
    if (!parsed.reservationId || !parsed.propertyId || !parsed.exp) return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
