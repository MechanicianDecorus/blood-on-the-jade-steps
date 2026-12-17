/**
 * @module core
 * Headless, deterministic simulation core. Zero DOM / Three.js / React / Web
 * Audio dependencies — enforced by tsconfig.core.json (no DOM lib) and
 * tests/architecture/boundaries.test.ts. See docs/01-architecture-and-stack.md.
 */
export * from './schema';
export * from './constants';
export * from './assert';
export * from './wuxing';
export * from './calendar/time';
export * from './content/registry';
export { cyrb128, fnv1a32, hashHex } from './rng/hash';
export { Rng, deriveState, isValidRngState, stateFromSeed } from './rng/prng';
export { createStreams, withStream, type RngStreams } from './rng/streams';

/** Bumped when the public core API changes shape (not content). */
export const CORE_API_VERSION = '0.1.0';
