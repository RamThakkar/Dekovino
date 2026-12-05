/**
 * An unsigned JWT with the given claims, for tests. The frontend only reads claims (the
 * backend verifies signatures), so this is all a test needs. Expires in an hour by default.
 */
export function fakeJwt(claims: Record<string, unknown> = {}): string {
  const encode = (value: object): string =>
    btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const payload = { sub: 'user-1', exp: Math.floor(Date.now() / 1000) + 3600, ...claims };
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.signature`;
}
