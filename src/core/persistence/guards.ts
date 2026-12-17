/**
 * @module core/persistence/guards
 * A tiny structural-guard toolkit for hand-written save validation (docs/01 §5:
 * "hand-written structural guards that return string[] problems; no runtime
 * schema dependency"). Every guard records a problem with its JSON path and
 * returns whether the value had the expected shape, so callers can descend
 * only into well-formed parts. Guards never throw.
 */
export type Problems = string[];

export type Guard = (p: Problems, path: string, v: unknown) => boolean;

export function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function fail(p: Problems, path: string, expected: string, v: unknown): false {
  const got = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
  p.push(`${path}: expected ${expected}, got ${got}`);
  return false;
}

export const str: Guard = (p, path, v) => typeof v === 'string' || fail(p, path, 'a string', v);
export const bool: Guard = (p, path, v) => typeof v === 'boolean' || fail(p, path, 'a boolean', v);
export const num: Guard = (p, path, v) => (typeof v === 'number' && Number.isFinite(v)) || fail(p, path, 'a finite number', v);
export const obj: Guard = (p, path, v) => isRecord(v) || fail(p, path, 'an object', v);

export function int(min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER): Guard {
  return (p, path, v) => {
    if (typeof v !== 'number' || !Number.isInteger(v)) return fail(p, path, 'an integer', v);
    if (v < min || v > max) {
      p.push(`${path}: ${v} is outside ${min}..${max}`);
      return false;
    }
    return true;
  };
}

export function oneOf(values: readonly string[]): Guard {
  return (p, path, v) => {
    if (typeof v === 'string' && values.includes(v)) return true;
    p.push(`${path}: expected one of ${values.join('|')}, got ${JSON.stringify(v)}`);
    return false;
  };
}

/** A string in a namespace, e.g. `prefixed('item')` accepts `item.foo`. */
export function prefixed(ns: string): Guard {
  return (p, path, v) => (typeof v === 'string' && v.startsWith(`${ns}.`)) || fail(p, path, `an ${ns}.* id`, v);
}

export function nullable(g: Guard): Guard {
  return (p, path, v) => v === null || g(p, path, v);
}

export function optional(g: Guard): Guard {
  return (p, path, v) => v === undefined || g(p, path, v);
}

export function arr(each: Guard, length?: number): Guard {
  return (p, path, v) => {
    if (!Array.isArray(v)) return fail(p, path, 'an array', v);
    if (length !== undefined && v.length !== length) {
      p.push(`${path}: expected ${length} entries, got ${v.length}`);
      return false;
    }
    let ok = true;
    v.forEach((x, i) => {
      ok = each(p, `${path}[${i}]`, x) && ok;
    });
    return ok;
  };
}

/** A record with exactly `keys` (when given), each value passing `each`. */
export function record(each: Guard, keys?: readonly string[]): Guard {
  return (p, path, v) => {
    if (!isRecord(v)) return fail(p, path, 'an object', v);
    let ok = true;
    if (keys) {
      for (const k of keys) if (!(k in v)) (ok = false), p.push(`${path}.${k}: missing`);
      for (const k of Object.keys(v)) if (!keys.includes(k)) (ok = false), p.push(`${path}.${k}: unexpected key`);
    }
    for (const [k, x] of Object.entries(v)) ok = each(p, `${path}.${k}`, x) && ok;
    return ok;
  };
}

/** An object whose listed fields pass their guards (extra fields are reported). */
export function shape(fields: Readonly<Record<string, Guard>>, allowExtra = false): Guard {
  return (p, path, v) => {
    if (!isRecord(v)) return fail(p, path, 'an object', v);
    let ok = true;
    for (const [k, g] of Object.entries(fields)) ok = g(p, `${path}.${k}`, v[k]) && ok;
    if (!allowExtra) for (const k of Object.keys(v)) if (!(k in fields)) (ok = false), p.push(`${path}.${k}: unexpected key`);
    return ok;
  };
}

/** A discriminated union on `kind`: only the `kind` field is checked plus the variant's guard. */
export function tagged(tag: string, variants: Readonly<Record<string, Guard>>): Guard {
  return (p, path, v) => {
    if (!isRecord(v)) return fail(p, path, 'an object', v);
    const g = typeof v[tag] === 'string' ? variants[v[tag] as string] : undefined;
    if (!g) {
      p.push(`${path}.${tag}: unknown variant ${JSON.stringify(v[tag])}`);
      return false;
    }
    return g(p, path, v);
  };
}

/** Any JSON value (used for content-defined payloads such as effects inside flaws). */
export const json: Guard = (p, path, v) => {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v) || fail(p, path, 'a finite number', v);
  if (Array.isArray(v)) return v.every((x, i) => json(p, `${path}[${i}]`, x));
  if (isRecord(v)) return Object.entries(v).every(([k, x]) => json(p, `${path}.${k}`, x));
  return fail(p, path, 'a JSON value', v);
};
