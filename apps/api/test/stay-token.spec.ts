import { describe, it, expect } from 'vitest';
import { signStayToken, verifyStayToken } from '../src/public-portal/stay-token.util';

describe('Stay-Specific Guest QR Portal Token Security (Section 14)', () => {
  it('signs and verifies a valid stay-specific token', () => {
    const token = signStayToken({
      reservationId: 'res-123',
      propertyId: 'prop-abc',
      exp: Date.now() + 60_000,
    });
    const verified = verifyStayToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.reservationId).toBe('res-123');
    expect(verified?.propertyId).toBe('prop-abc');
  });

  it('rejects tampered tokens', () => {
    const token = signStayToken({
      reservationId: 'res-123',
      propertyId: 'prop-abc',
      exp: Date.now() + 60_000,
    });
    const tampered = `${token.slice(0, -4)}XXXX`;
    expect(verifyStayToken(tampered)).toBeNull();
  });

  it('rejects expired stay tokens', () => {
    const expiredToken = signStayToken({
      reservationId: 'res-old',
      propertyId: 'prop-abc',
      exp: Date.now() - 1000,
    });
    expect(verifyStayToken(expiredToken)).toBeNull();
  });
});
