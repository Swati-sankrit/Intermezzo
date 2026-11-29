/**
 * Loader for the recorded Jump_Sound (ghost-dread task 20.2, Req 16.1, 16.13, 16.15).
 *
 * `preload()` fetches the bytes of the one allowlisted file from the app's own origin when a
 * book opens; no AudioContext is needed for that. `setDecoder()` is called by the gate once a
 * real context exists (at the first click, or at once if already unlocked); the decode runs
 * then, at most once. Every failure leaves `buffer()` at null and never throws. Only the gate
 * holds the decoder; haunts never see it.
 *
 * A failed fetch may be tried again by a later `preload()` (the next book open), never in a
 * loop. A failed decode is final.
 */
import { HAUNT_SOUNDS, assetUrl } from '../ghost/assets';

export type DecodeFn = (bytes: ArrayBuffer) => Promise<AudioBuffer>;
export type FetchFn = (url: string) => Promise<Pick<Response, 'ok' | 'arrayBuffer'>>;

export interface JumpSoundLoader {
  /** Start the fetch if it has not started or succeeded. Safe to call many times. */
  preload(): void;
  /** Offer a decoder from a real context. Decodes now if the bytes are in, else when they arrive. */
  setDecoder(decode: DecodeFn): void;
  /** The decoded sound, or null while loading or after any failure. */
  buffer(): AudioBuffer | null;
}

export interface JumpSoundLoaderDeps {
  /** Defaults to the global `fetch`. */
  readonly fetchFn?: FetchFn;
}

export function createJumpSoundLoader(deps: JumpSoundLoaderDeps = {}): JumpSoundLoader {
  let fetching = false;
  let bytes: ArrayBuffer | null = null;
  let decoder: DecodeFn | null = null;
  let decodeStarted = false;
  let decoded: AudioBuffer | null = null;

  function tryDecode(): void {
    if (decodeStarted || bytes === null || decoder === null) return;
    decodeStarted = true;
    const input = bytes;
    bytes = null;
    let pending: Promise<AudioBuffer>;
    try {
      pending = decoder(input);
    } catch {
      return;
    }
    pending.then(
      (b) => {
        decoded = b;
      },
      () => undefined,
    );
  }

  return {
    preload() {
      if (fetching || bytes !== null || decodeStarted) return;
      const url = assetUrl('sound', HAUNT_SOUNDS[0]);
      const run = deps.fetchFn ?? (typeof fetch === 'function' ? (u: string) => fetch(u) : null);
      if (url === null || run === null) return;
      fetching = true;
      let request: ReturnType<FetchFn>;
      try {
        request = run(url);
      } catch {
        fetching = false;
        return;
      }
      request
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then(
          (buf) => {
            fetching = false;
            if (buf === null) return;
            bytes = buf;
            tryDecode();
          },
          () => {
            fetching = false;
          },
        );
    },
    setDecoder(decode) {
      decoder = decode; // the newest context wins
      tryDecode();
    },
    buffer: () => decoded,
  };
}

/** Shared by every gate, so a second book open does not fetch or decode again. */
export const sharedJumpSoundLoader: JumpSoundLoader = createJumpSoundLoader();
