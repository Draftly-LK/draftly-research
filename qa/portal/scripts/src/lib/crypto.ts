// Backup encryption: AES-256-GCM with a 32-byte team key, gzip before
// encryption, and the file header bound as additional authenticated data.
// Any change to header or ciphertext makes decryption fail.
//
// File layout:  MAGIC | header JSON + "\n" | ciphertext | 16-byte GCM tag
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { assertOutsideGit, OperatorError } from './guard.ts';
import { sha256 } from './serialize.ts';

export const MAGIC = 'DRAFTLY-PORTAL-BACKUP\n';
export const FILE_VERSION = 1;
const TAG_BYTES = 16;

interface Header {
  v: number;
  alg: 'AES-256-GCM';
  compression: 'gzip';
  iv: string;
  keyId: string;
}

export const keyId = (key: Buffer): string => sha256(key).slice(0, 16);

export function generateKeyFile(path: string): string {
  assertOutsideGit(path, 'a backup key');
  if (existsSync(path)) throw new OperatorError(`Refusing to overwrite existing key file ${path}`, 'EXISTS');
  const key = randomBytes(32);
  writeFileSync(path, `${key.toString('base64')}\n`, { mode: 0o600, flag: 'wx' });
  chmodSync(path, 0o600);
  return keyId(key);
}

export function loadKey(path: string): Buffer {
  assertOutsideGit(path, 'a backup key');
  const mode = statSync(path).mode & 0o777;
  if (mode & 0o077) {
    throw new OperatorError(`Refusing key file ${path}: permissions ${mode.toString(8)} allow other users to read it (use chmod 600).`, 'KEY_PERMISSIONS');
  }
  const key = Buffer.from(readFileSync(path, 'utf8').trim(), 'base64');
  if (key.length !== 32) throw new OperatorError(`Key file ${path} does not contain a 32-byte key`, 'KEY_INVALID');
  return key;
}

export function seal(plaintext: string, key: Buffer): Buffer {
  const iv = randomBytes(12);
  const header: Header = { v: FILE_VERSION, alg: 'AES-256-GCM', compression: 'gzip', iv: iv.toString('base64'), keyId: keyId(key) };
  const aad = Buffer.from(MAGIC + JSON.stringify(header) + '\n', 'utf8');
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(aad);
  const body = Buffer.concat([cipher.update(gzipSync(Buffer.from(plaintext, 'utf8'))), cipher.final()]);
  return Buffer.concat([aad, body, cipher.getAuthTag()]);
}

export function open(file: Buffer, key: Buffer): string {
  const magic = Buffer.from(MAGIC, 'utf8');
  if (file.length < magic.length || !file.subarray(0, magic.length).equals(magic)) {
    throw new OperatorError('Not a Draftly portal backup (bad magic header).', 'BAD_FORMAT');
  }
  const nl = file.indexOf(0x0a, magic.length);
  if (nl < 0) throw new OperatorError('Backup header is truncated.', 'TRUNCATED');
  let header: Header;
  try {
    header = JSON.parse(file.subarray(magic.length, nl).toString('utf8')) as Header;
  } catch {
    throw new OperatorError('Backup header is corrupted.', 'CORRUPTED');
  }
  if (header.v !== FILE_VERSION || header.alg !== 'AES-256-GCM' || header.compression !== 'gzip') {
    throw new OperatorError(`Unsupported backup file version ${String(header.v)} (${String(header.alg)}).`, 'INCOMPATIBLE_VERSION');
  }
  if (header.keyId !== keyId(key)) throw new OperatorError('This backup was encrypted with a different key.', 'WRONG_KEY');
  if (file.length < nl + 1 + TAG_BYTES) throw new OperatorError('Backup is truncated.', 'TRUNCATED');
  const aad = file.subarray(0, nl + 1);
  const body = file.subarray(nl + 1, file.length - TAG_BYTES);
  const tag = file.subarray(file.length - TAG_BYTES);
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(header.iv, 'base64'));
    decipher.setAAD(aad);
    decipher.setAuthTag(tag);
    const zipped = Buffer.concat([decipher.update(body), decipher.final()]);
    return gunzipSync(zipped).toString('utf8');
  } catch {
    throw new OperatorError('Backup failed authentication: the file is corrupted, truncated or was modified.', 'CORRUPTED');
  }
}
