import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import { canonicalizeEmail } from './db.ts';

const FIREBASE_PROJECT_ID = 'gen-lang-client-0790620047';
const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  '10minutemail.com',
  '10minutemail.net',
  '20minutemail.com',
  'burnermail.io',
  'dispostable.com',
  'dropmail.me',
  'emailondeck.com',
  'fakeinbox.com',
  'fakemail.net',
  'getairmail.com',
  'getnada.com',
  'guerrillamail.biz',
  'guerrillamail.com',
  'guerrillamail.de',
  'guerrillamail.info',
  'guerrillamail.net',
  'guerrillamail.org',
  'harakirimail.com',
  'inboxbear.com',
  'mailcatch.com',
  'maildrop.cc',
  'mailinator.com',
  'mailinator.net',
  'mailnesia.com',
  'mintemail.com',
  'mohmal.com',
  'mytemp.email',
  'sharklasers.com',
  'spam4.me',
  'spamgourmet.com',
  'temp-mail.io',
  'temp-mail.org',
  'tempail.com',
  'tempmail.com',
  'tempmail.net',
  'tempmailo.com',
  'tempr.email',
  'throwawaymail.com',
  'trashmail.com',
  'trashmail.net',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'invalid.com',
]);

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

function decodeBase64Url(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certsExpiresAt > now && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const response = await fetch(GOOGLE_SECURETOKEN_CERTS_URL);
  if (!response.ok) {
    throw new Error('Unable to fetch Google token verification certificates.');
  }
  const json = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = json;
  certsExpiresAt = now + Math.max(300, maxAgeSec) * 1000;
  return cachedCerts;
}

export async function validateRealEmailDomain(rawEmail: string): Promise<{
  ok: boolean;
  email: string;
  error?: string;
}> {
  const email = canonicalizeEmail(rawEmail);
  const parts = email.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, email, error: 'Please enter a valid email address.' };
  }

  const localPart = parts[0];
  const domain = parts[1];

  if (localPart.length < 2 || domain.length < 4 || !domain.includes('.')) {
    return { ok: false, email, error: 'Please enter a valid real email address.' };
  }

  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return {
      ok: false,
      email,
      error: 'Temporary or disposable email domains are not allowed. Use a real email or Gmail ID.',
    };
  }

  try {
    const mxRecords = await dns.resolveMx(domain);
    if (!mxRecords || mxRecords.length === 0) {
      return {
        ok: false,
        email,
        error: `The email domain "${domain}" cannot receive email. Please use a real email address.`,
      };
    }
  } catch {
    return {
      ok: false,
      email,
      error: `The email domain "${domain}" could not be verified. Please use a real Gmail or institutional email.`,
    };
  }

  return { ok: true, email };
}

export async function verifyFirebaseEmailIdToken(
  idToken: string,
  expectedEmail: string
): Promise<{ ok: boolean; verifiedEmail?: string; error?: string }> {
  if (!idToken || typeof idToken !== 'string') {
    return { ok: false, error: 'Please verify your original email address before registering.' };
  }

  const segments = idToken.trim().split('.');
  if (segments.length !== 3) {
    return { ok: false, error: 'Invalid email verification token.' };
  }

  const [headerB64, payloadB64, sigB64] = segments;
  let header: { alg?: string; kid?: string };
  let payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  try {
    header = JSON.parse(decodeBase64Url(headerB64).toString('utf8'));
    payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8'));
  } catch {
    return { ok: false, error: 'Malformed email verification token.' };
  }

  if (header.alg !== 'RS256' || !header.kid) {
    return { ok: false, error: 'Unsupported email verification signature.' };
  }

  let certs = await getFirebasePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getFirebasePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    return { ok: false, error: 'Email verification key not recognized. Please verify again.' };
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = decodeBase64Url(sigB64);

  let signatureValid = false;
  try {
    signatureValid = verifier.verify(certPem, signature);
  } catch {
    signatureValid = false;
  }
  if (!signatureValid) {
    return { ok: false, error: 'Email verification signature check failed.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    return { ok: false, error: 'Verification token belongs to a different application.' };
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    return { ok: false, error: 'Invalid verification token issuer.' };
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    return { ok: false, error: 'Missing account subject in verification token.' };
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    return { ok: false, error: 'Email verification expired. Please verify your email again.' };
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    return { ok: false, error: 'Invalid verification timestamp.' };
  }

  const tokenEmail = typeof payload.email === 'string' ? canonicalizeEmail(payload.email) : '';
  if (!tokenEmail || payload.email_verified !== true) {
    return {
      ok: false,
      error: 'Your email address is not verified yet. Please verify your original Gmail/email ID first.',
    };
  }

  if (tokenEmail !== canonicalizeEmail(expectedEmail)) {
    return {
      ok: false,
      error: 'The entered email does not match the verified email address.',
    };
  }

  return { ok: true, verifiedEmail: tokenEmail };
}
