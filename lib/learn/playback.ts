// Use controlled fragment loading in mobile WebKit when available. Keep
// desktop Safari's native controls (including AirPlay) on the first attempt.
export function preferNativeHls(native: boolean, hasMediaSource: boolean, desktopSafari: boolean, fallback: boolean) {
  return native && (fallback || !hasMediaSource || desktopSafari);
}

// Only watch while waiting for a frame. Repeated "waiting" events must not
// postpone recovery, and slow downloads that are advancing should finish.
export function playbackWatchdog(
  signal: AbortSignal,
  fallback: boolean,
  progress: () => number,
  stalled: () => void,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const start = (waitingForMedia = false) => {
    if (signal.aborted || timer !== undefined) return;
    const before = progress();
    timer = setTimeout(() => {
      timer = undefined;
      if (progress() > before) start();
      else stalled();
    }, fallback ? 15_000 : waitingForMedia ? 2_000 : 6_000);
  };
  signal.addEventListener("abort", stop, { once: true });
  return { start, stop };
}
