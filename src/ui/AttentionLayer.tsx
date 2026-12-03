import { useEffect, useState, type ReactNode } from 'react';
import { visibleDialogs } from '../haunts/engine';
import { setPreviewSource } from '../haunts/engine/ghost/behindYouSource';
import type { ReadingContext } from '../haunts/engine/returnTypes';
import { ConsentDialog } from './ConsentDialog';
import { NoticeBanner } from './NoticeBanner';
import { HauntLayer } from './HauntLayer';
import { useAttention } from './useAttention';
import { useHauntSettings } from './useHauntSettings';
import { useStatsRecorder, type StatsInput } from './useStatsRecorder';

interface AttentionLayerProps {
  /** Suggested reading time for the active paragraph; sets the idle limit. */
  suggestedSecs: number;
  /** Passed to the haunt layer. */
  reading: ReadingContext;
  /** The reader's name, for the Behind You line only. */
  readerName?: string | null;
  /** Library mode only: records reading stats from the attention signal. */
  stats?: StatsInput;
  children: () => ReactNode;
}

/**
 * Owns the single useAttention() call, so the controller runs only while the
 * reading view (not the library) is mounted. Never blocks reading.
 */
export function AttentionLayer({ suggestedSecs, reading, readerName = null, stats, children }: AttentionLayerProps) {
  const { status, chooseCamera, setIdleLimit, subscribeSignal, getPreview } = useAttention();

  const { settings } = useHauntSettings();
  useStatsRecorder(stats, subscribeSignal);
  // The haunts read the camera preview only through this slot (display only, for the opt-in Behind You scare).
  useEffect(() => {
    setPreviewSource(getPreview());
    return () => setPreviewSource(null);
  }, [getPreview]);

  useEffect(() => {
    setIdleLimit(3 * suggestedSecs * 1000);
  }, [setIdleLimit, suggestedSecs]);

  const isError = status.cameraOffError != null;
  const text = status.cameraOffError ?? status.notice?.text ?? null;

  // Dismissal is local. It forgets itself once the text clears, so a later
  // notice or error shows again; the same text still showing stays hidden.
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (text === null && dismissed !== null) setDismissed(null);

  return (
    <>
      {visibleDialogs(settings.noticeSeen, status.choice).consent && <ConsentDialog onChoose={chooseCamera} />}
      <NoticeBanner
        text={text === dismissed ? null : text}
        isError={isError}
        onDismiss={() => setDismissed(text)}
      />
      {children()}
      <HauntLayer subscribeSignal={subscribeSignal} cameraChoice={status.choice} reading={reading} readerName={readerName} />
    </>
  );
}
