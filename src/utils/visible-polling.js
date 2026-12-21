export function startVisiblePolling({ documentRef, windowRef, intervalMs, task }) {
  let inFlight = false;
  let pendingVisibleRefresh = false;
  let stopped = false;

  const refresh = async () => {
    if (stopped || documentRef.hidden) return false;
    if (inFlight) {
      pendingVisibleRefresh = true;
      return false;
    }

    pendingVisibleRefresh = false;
    inFlight = true;
    try {
      await task();
      return true;
    } finally {
      inFlight = false;
      if (pendingVisibleRefresh && !documentRef.hidden && !stopped) {
        pendingVisibleRefresh = false;
        void refresh();
      }
    }
  };
  const onVisibilityChange = () => {
    if (documentRef.hidden) return;
    void refresh();
  };
  const interval = windowRef.setInterval(() => {
    if (!documentRef.hidden) void refresh();
  }, intervalMs);

  documentRef.addEventListener("visibilitychange", onVisibilityChange);
  return () => {
    stopped = true;
    pendingVisibleRefresh = false;
    windowRef.clearInterval(interval);
    documentRef.removeEventListener("visibilitychange", onVisibilityChange);
  };
}
