const issuer = 'https://floral-river-0fbd.cloudflareaccess.com';
const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const decode = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const parse = value => JSON.parse(new TextDecoder().decode(decode(value)));
let keyCache;

async function loadKey(kid, fetchKeys) {
  const now = Date.now();
  if (!keyCache || keyCache.expires <= now ||
      (!keyCache.keys.some(key => key.kid === kid) && now - keyCache.fetched > 30_000)) {
    const response = await fetchKeys(issuer + '/cdn-cgi/access/certs', {
      redirect: 'error', signal: AbortSignal.timeout(4000)
    });
    if (!response.ok) return null;
    const { keys } = await response.json();
    if (!Array.isArray(keys)) return null;
    keyCache = { keys, fetched: now, expires: now + 300_000 };
  }
  return keyCache.keys.find(key => key.kid === kid && key.kty === 'RSA' &&
    (key.alg === undefined || key.alg === 'RS256'));
}

export async function authorize(request, env, ctx, fetchKeys = fetch) {
  const { ACCESS_AUD: audience, OWNER_EMAIL: owner } = env;
  if (!audience || !owner) return 'access-config';
  if (ctx?.access) {
    if (ctx.access.aud !== audience) return 'audience';
    try {
      const identity = await ctx.access.getIdentity();
      if (identity?.email) return identity.email === owner ? 'native' : 'identity';
    } catch {
      // The signed application assertion is still independently verifiable.
    }
  }

  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return 'missing-token';
  if (token.length > 16_000 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return 'malformed-token';
  const [header, payload, signature] = token.split('.');
  let claims, kid;
  try {
    const jose = parse(header);
    if (jose.alg !== 'RS256' || typeof jose.kid !== 'string' || !jose.kid) return 'algorithm';
    kid = jose.kid;
    claims = parse(payload);
    if (!claims || typeof claims !== 'object') return 'malformed-token';
  } catch {
    return 'malformed-token';
  }
  if (claims.iss !== issuer) return 'issuer';
  if (!Array.isArray(claims.aud) || !claims.aud.includes(audience)) return 'audience';
  if (claims.email !== owner) return 'identity';
  const now = Date.now() / 1000;
  if (!Number.isFinite(claims.exp) || claims.exp <= now ||
      (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now))) return 'token-time';

  let key;
  try {
    key = await loadKey(kid, fetchKeys);
  } catch {
    return 'signing-keys-unavailable';
  }
  if (!key) return 'signing-key-missing';
  try {
    const publicKey = await crypto.subtle.importKey('jwk', key, algorithm, false, ['verify']);
    const message = new TextEncoder().encode(header + '.' + payload);
    const verified = await crypto.subtle.verify(algorithm, publicKey, decode(signature), message);
    return verified ? 'jwt' : 'signature';
  } catch {
    return 'signature';
  }
}
