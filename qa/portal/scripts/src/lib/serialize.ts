// Type-preserving, canonical encoding of Firestore documents for backup.
// Integers are read as BigInt (Firestore `useBigInt`) so int and double stay
// distinct. Encoding is canonical (sorted keys) so it can be hashed.
import { createHash } from 'node:crypto';
import { DocumentReference, GeoPoint, Timestamp, type Firestore } from 'firebase-admin/firestore';

export type Encoded =
  | null
  | boolean
  | string
  | { $int: string }
  | { $double: number | 'NaN' | 'Infinity' | '-Infinity' }
  | { $ts: [number, number] }
  | { $bytes: string }
  | { $geo: [number, number] }
  | { $ref: string }
  | { $map: Record<string, Encoded> }
  | Encoded[];

export class EncodingError extends Error {}

export function encode(value: unknown): Encoded {
  if (value === null) return null;
  if (typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'bigint') return { $int: value.toString() };
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return { $double: 'NaN' };
    if (!Number.isFinite(value)) return { $double: value > 0 ? 'Infinity' : '-Infinity' };
    return { $double: value };
  }
  if (Array.isArray(value)) return value.map(encode);
  if (value instanceof Timestamp) return { $ts: [value.seconds, value.nanoseconds] };
  if (value instanceof GeoPoint) return { $geo: [value.latitude, value.longitude] };
  if (value instanceof DocumentReference) return { $ref: value.path };
  if (value instanceof Uint8Array) return { $bytes: Buffer.from(value).toString('base64') };
  if (typeof value === 'object') {
    const out: Record<string, Encoded> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = encode(v);
    return { $map: out };
  }
  throw new EncodingError(`unsupported Firestore value of type ${typeof value}`);
}

export function decode(e: Encoded, db: Firestore): unknown {
  if (e === null || typeof e === 'boolean' || typeof e === 'string') return e;
  if (Array.isArray(e)) return e.map((x) => decode(x, db));
  if ('$int' in e) return BigInt(e.$int);
  if ('$double' in e) {
    const d = e.$double;
    // An integral double cannot be written back as a double by the Admin SDK.
    // Restore verification compares types and fails loudly instead of changing them silently.
    return d === 'NaN' ? NaN : d === 'Infinity' ? Infinity : d === '-Infinity' ? -Infinity : d;
  }
  if ('$ts' in e) return new Timestamp(e.$ts[0], e.$ts[1]);
  if ('$geo' in e) return new GeoPoint(e.$geo[0], e.$geo[1]);
  if ('$ref' in e) return db.doc(e.$ref);
  if ('$bytes' in e) return Buffer.from(e.$bytes, 'base64');
  if ('$map' in e) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(e.$map)) out[k] = decode(v, db);
    return out;
  }
  throw new EncodingError('unknown encoded value');
}

/** JSON with recursively sorted object keys. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const sorted: Record<string, unknown> = {};
      for (const key of Object.keys(v as object).sort()) sorted[key] = (v as Record<string, unknown>)[key];
      return sorted;
    }
    return v;
  });
}

export const sha256 = (data: string | Uint8Array): string => createHash('sha256').update(data).digest('hex');

export interface DocEntry {
  path: string;
  data: Encoded;
  sha256: string;
}

export function docHash(path: string, data: Encoded): string {
  return sha256(canonicalJson({ path, data }));
}

/** Collection group of a document path, e.g. `datasets/x/questions/y` -> `datasets/questions`. */
export function collectionGroupOf(path: string): string {
  return path.split('/').filter((_, i) => i % 2 === 0).join('/');
}
