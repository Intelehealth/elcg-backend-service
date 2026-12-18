/**
 * Jest setup — generates throwaway RSA keys so jwt.middleware can verify in tests,
 * and forces NODE_ENV=test so sequelize picks its SQLite in-memory branch.
 * The same keypair would be issued by auth-gateway in production; in tests we
 * sign tokens locally using the private key + verify with the public key.
 */
process.env.NODE_ENV = 'test';
/* The throwaway keys below, whatever a local .env points the service at (e.g. auth-gateway's real public key). */
process.env.JWT_PUBLIC_KEY_PATH = 'keys/jwt-public.pem';

import fs from 'fs';
import os from 'os';
import path from 'path';
import { generateKeyPairSync } from 'crypto';

// Uploaded images and published bundles go to a throwaway dir per test file,
// never into the repo's dist/.
process.env.PUBLIC_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'configuration-public-'));

const keysDir = path.resolve(process.cwd(), 'keys');
if (!fs.existsSync(keysDir)) fs.mkdirSync(keysDir, { recursive: true });

const privPath = path.resolve(keysDir, 'jwt-private.pem');
const pubPath = path.resolve(keysDir, 'jwt-public.pem');
if (!fs.existsSync(privPath) || !fs.existsSync(pubPath)) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  fs.writeFileSync(privPath, privateKey);
  fs.writeFileSync(pubPath, publicKey);
}
