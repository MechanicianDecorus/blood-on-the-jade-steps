/**
 * @module core/rng/streams
 * Named, independent PRNG streams. Each domain (weather, combat, rivals…) owns
 * its own state, so adding a roll in combat never shifts tomorrow's weather.
 */
import { RNG_STREAMS, type RngState, type RngStream } from '../schema/primitives.ts';
import { deriveState, Rng } from './prng.ts';

export type RngStreams = Readonly<Record<RngStream, RngState>>;

/** Initial stream states for a run seed. Pure: same seed → same streams. */
export function createStreams(seed: string): RngStreams {
  const out = {} as Record<RngStream, RngState>;
  for (const name of RNG_STREAMS) out[name] = deriveState(seed, `stream:${name}`);
  return out;
}

/**
 * Run `fn` with the named stream and return its result plus the updated
 * streams object (input untouched). The canonical way reducers roll dice:
 *
 *   const { result, streams } = withStream(run.rng, 'combat', (rng) => rng.int(1, 20));
 */
export function withStream<R>(
  streams: RngStreams,
  name: RngStream,
  fn: (rng: Rng) => R,
): { result: R; streams: RngStreams } {
  const rng = Rng.fromState(streams[name]);
  const result = fn(rng);
  return { result, streams: { ...streams, [name]: rng.state() } };
}
