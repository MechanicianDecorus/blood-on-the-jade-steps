/**
 * @module core/assert
 * Invariant helpers. Core fails loudly on impossible states instead of
 * silently producing corrupt saves.
 */

export class InvariantError extends Error {
  override name = 'InvariantError';
}

export function invariant(condition: unknown, message: string): asserts condition {
  if (!condition) throw new InvariantError(message);
}

/** Exhaustiveness check for discriminated unions: `default: return assertNever(x)`. */
export function assertNever(value: never, context = 'unexpected variant'): never {
  throw new InvariantError(`${context}: ${JSON.stringify(value)}`);
}
