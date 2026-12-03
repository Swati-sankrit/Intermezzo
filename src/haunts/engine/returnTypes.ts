/**
 * Contracts for the Return_Moment. Types only: no DOM, audio, timer or camera access.
 */

import type { HauntMode } from './ghost/mode';
import type { CctvHandle, CctvSpec } from './ghost/cctv';
import type { Rung } from './ghost/ladder';
import type { Regions } from './regions';
import type { AudioOut, VisualLayer, VisualOut } from './types';

export type { HauntMode } from './ghost/mode';

export type GhostStep = 0 | 1 | 2 | 3 | 4;

/** A reversible word replacement in a display copy of a paragraph. */
export interface EvidencePatch {
  /** Index of the first replaced word, counted among words. */
  readonly start: number;
  /** The words that were replaced. */
  readonly original: readonly string[];
  /** The message words, same length as `original`. */
  readonly replacement: readonly string[];
}

export interface ReturnPlan {
  /** 0 (Gentle) or 1..3000. */
  readonly durationMs: number;
  /** awayMs >= 5000 in Classic, Nightmare or Too Scary. */
  readonly qualifying: boolean;
  /** At most 800. */
  readonly ambientFadeMs: number;
  readonly ghostStep: GhostStep;
  /** At most durationMs. */
  readonly ghostLingerMs: number;
  /** Null or 300..800. */
  readonly falseCalmMs: number | null;
  readonly jumpscare: { startMs: number; durationMs: number; render: 'full' | 'fade' } | null;
  /** What this return does on the awareness ladder (the-watcher). Empty for a return that is not a Distraction. */
  readonly rung: Rung;
  /** Behind You (the reader's own camera image), or null. Planned only when the rung asks for it. */
  readonly behindYou: { startMs: number; durationMs: number; caption: string } | null;
  /** durationMs in [100, 1000), flickers 1..3. */
  readonly glitch: { startMs: number; durationMs: number; flickers: number } | null;
  /** Too Scary Jumpscare with reduced motion off only; at most 300 ms. The gate renders it (task 25.6). */
  readonly shake: { durationMs: number } | null;
  /** Reduced-motion replacement, at least 500 ms. */
  readonly fade: { startMs: number; durationMs: number } | null;
  /** durationMs at most 1500. */
  readonly evidence: { message: string; patch: EvidencePatch; startMs: number; durationMs: number } | null;
  readonly spoiler: {
    sentence: string; legibility: number; blurPx: number; holdMs: number; stayMs: number;
  } | null;
}

/** `ink`, `edge` and `line` are the awareness ladder's effects (the-watcher). */
export type OverlayKind = 'ghost' | 'jumpscare' | 'card-hand' | 'glitch' | 'ink' | 'edge' | 'line' | 'cctv';

export interface GlitchSpec {
  readonly durationMs: number;
  readonly flickers: number;
}

export interface ReturnVisualOut extends VisualOut {
  /** Full-viewport layer above the page. May cover the Reading_Column. The gate removes it when the Return_Moment ends. */
  createOverlay(kind: OverlayKind): VisualLayer;
  /**
   * Behind You: the reader's own camera image as a CCTV picture, drawn only while visible and never stored or
   * sent (see `ghost/cctv.ts`). Ends with the Return_Moment at the latest. Returns a handle that ends it with a fade.
   */
  createCctv(spec: CctvSpec): CctvHandle;
  /** Tear bands and colour shift over the page. Text content is never changed. */
  runGlitch(spec: GlitchSpec): { grantedFlickers: number };
  /**
   * A short decaying translate of the reader page (transform only, at most 300 ms and 6 px). The gate plans
   * it with `planShake`: nothing under reduced motion, once per port, and it ends with the Return_Moment.
   */
  shake(spec: { durationMs: number }): void;
}

export interface ReturnPort {
  /** Fast attack only when opened with `jumpSound`. */
  readonly audio: AudioOut;
  /** Plays the recorded Jump_Sound once (jump channel only). See `GatePort.playJump`. */
  playJump(opts: { attackMs?: number; maxMs: number }): boolean;
  readonly visual: ReturnVisualOut;
  close(): void;
}

export interface ReturnEffect {
  readonly id: string;
  readonly name: string;
  readonly modes?: readonly HauntMode[];
  readonly jumpSound?: boolean;
  /** Pure. When this effect runs inside the Return_Moment, or null when the plan gives it nothing to do. */
  span(plan: ReturnPlan): { startMs: number; endMs: number } | null;
  /** `mode` is the Haunt_Mode of this Return_Moment; an effect that does not need it ignores it. */
  begin(plan: ReturnPlan, port: ReturnPort, mode?: HauntMode): void;
  end(): void;
}

export interface ReadingContext {
  /** Changes when the reader moves to another chapter. */
  chapterKey(): string;
  activeParagraph(): string | null;
  /** Null when the book has no chapter structure, has one chapter, or the reader is in the final chapter. */
  spoilerSource(): {
    finalChapterSentences: readonly string[];
    otherChapterSentences: readonly string[];
  } | null;
  /** Text before and including the active paragraph, and the offset where it ends. */
  readSoFar(): { text: string; position: number };
  /**
   * Optional. Calls `cb` as soon as the chapter changes, so the engine resets the look-away count
   * at once. Without it the engine reads `chapterKey()` only when a look-away starts.
   * Returns an unsubscribe function.
   */
  subscribeChapter?(cb: () => void): () => void;
}

export interface EvidenceHost {
  /** Show `shown` to sighted readers; screen readers keep `original`. Display only. */
  show(shown: string, original: string): void;
  clear(): void;
}

export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export type CardPlacement =
  /** Free space of at least 160 px: beside the column, never over it. */
  | { kind: 'beside'; rect: Rect }
  /** Free space under 160 px: only during the Return_Moment, may cover the text. */
  | { kind: 'overlay' };

export interface SpoilerCardView {
  readonly sentence: string;
  readonly legibility: number;
  readonly blurPx: number;
  readonly holding: boolean;
  readonly placement: CardPlacement;
}

export interface SpoilerHost {
  show(card: SpoilerCardView): void;
  /** False when the Return_Moment ends (the Ghost leaves). */
  setHolding(holding: boolean): void;
  hide(): void;
}

/** Inputs of the awareness ladder (the-watcher). Every field is optional. */
export interface AwarenessDeps {
  /** `?demo=1`: the focus reward needs 15 s instead of 60 s. Default: false. */
  demo?: boolean;
  /** Camera on and the reader opted in to Behind You. Default: never. */
  behindYouEligible?(): boolean;
  /** The reader's name, or null. Only the Behind You lines use it. */
  name?(): string | null;
  /** Shows the focus-reward line in the margin (not a Return_Moment). Default: shows nothing. */
  showRewardLine?(line: string): void;
}
/**
 * Optional engine inputs added by ghost-dread task 5.8. Each has a safe no-op default, so a caller
 * that passes none behaves as before the Return_Moment existed.
 */
export interface EngineWiringDeps {
  /** Default: one chapter, no paragraph, no spoiler source. */
  reading?: ReadingContext;
  /** Default: shows nothing. */
  evidence?: EvidenceHost;
  /** Default: shows nothing. */
  spoiler?: SpoilerHost;
  /** The awareness ladder inputs. Default: no demo, never Behind You, no name, no reward line. */
  awareness?: AwarenessDeps;
  /** Current reduced-motion preference. Default: false. */
  reducedMotion?(): boolean;
  /** Return effects from the registry. Default: none. */
  effects?: readonly ReturnEffect[];
  /** The side regions, or a getter read at each haunt start. Default: undefined, so haunts get no `regions`. */
  regions?: Regions | (() => Regions | undefined);
  /**
   * Random source for the per-start `roll` and the Return_Moment rolls. Kept apart from `random` so
   * the lead and companion draw sequence is unchanged. Default: a fixed-seed generator.
   */
  extraRandom?(): number;
}
