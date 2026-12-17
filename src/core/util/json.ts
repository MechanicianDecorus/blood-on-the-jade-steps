/**
 * @module core/util/json
 * Helpers for JSON-shaped values in the pure core: deep clone, canonical
 * (key-sorted) serialisation, structural equality and the state hash used by
 * golden replays and the CLI. Spec: docs/01 §3.3 (determinism) + §7.2 (replays).
 *
 * Run state is plain JSON by contract (docs/01 §5). `structuredClone` is not part
 * of the DOM-free core project's lib, and a JSON-aware clone is both enough and
 * fast. `undefined` properties are dropped, exactly as `JSON.stringify` does, so
 * a clone always hashes like its original.
 */
import { hashHex } from '../rng/hash.ts';

/** Deep copy of a JSON-shaped value. Drops `undefined` properties. */
export function cloneJson<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    const out: unknown[] = new Array<unknown>(value.length);
    for (let i = 0; i < value.length; i++) out[i] = cloneJson(value[i] as unknown);
    return out as T;
  }
  const src = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(src)) {
    const v = src[key];
    if (v !== undefined) out[key] = cloneJson(v);
  }
  return out as T;
}

/**
 * Serialise with object keys sorted, so equal values always produce equal text
 * whatever their key insertion order. Non-finite numbers become `null`, as in JSON.
 */
export function canonicalJson(value: unknown): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'number':
      return Number.isFinite(value) ? JSON.stringify(value) : 'null';
    case 'string':
      return JSON.stringify(value);
    case 'boolean':
      return value ? 'true' : 'false';
    case 'object': {
      if (Array.isArray(value)) {
        return `[${value.map((v: unknown) => (v === undefined ? 'null' : canonicalJson(v))).join(',')}]`;
      }
      const obj = value as Record<string, unknown>;
      const keys = Object.keys(obj)
        .filter((k) => obj[k] !== undefined)
        .sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
    }
    default:
      return 'null';
  }
}

/** Structural equality of two JSON-shaped values. */
export function jsonEqual(a: unknown, b: unknown): boolean {
  return canonicalJson(a) === canonicalJson(b);
}

/** 8-hex-char fingerprint of a run (or any JSON value): `hashHex(canonicalJson(value))`. */
export function stateHash(value: unknown): string {
  return hashHex(canonicalJson(value));
}
