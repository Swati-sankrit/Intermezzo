/**
 * The slot the UI fills with the reader's camera preview (display only). Pure: no DOM, clock or camera
 * access here; the haunt files never import the attention module, they read this slot instead.
 */
import type { PreviewSource } from './cctv';

let source: PreviewSource | null = null;

export function setPreviewSource(next: PreviewSource | null): void {
  source = next;
}
export function getPreviewSource(): PreviewSource | null {
  return source;
}
/** Behind You is allowed only with the reader's opt-in AND a camera that is on. The caller adds "not Gentle". */
export function behindYouEligible(optIn: boolean, preview: PreviewSource | null): boolean {
  return optIn === true && preview !== null && preview.isOn();
}
