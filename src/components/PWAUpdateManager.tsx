import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, WifiOff, X } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';

export const PWAUpdateManager: React.FC = () => {
  const [updateReady, setUpdateReady] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    let checkInterval: number | undefined;
    let onVisibilityChange: (() => void) | undefined;

    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setUpdateReady(true);
        },
        onRegisteredSW(_swUrl, registration) {
          if (!registration) return;
          const checkNow = () => {
            if (navigator.onLine) {
              registration.update().catch(() => {});
            }
          };
          // Poll for new versions every 30 minutes and whenever returning to foreground
          checkInterval = window.setInterval(checkNow, 30 * 60 * 1000);
          onVisibilityChange = () => {
            if (document.visibilityState === 'visible') checkNow();
          };
          document.addEventListener('visibilitychange', onVisibilityChange);
        },
        onRegisterError() {
          // Non-fatal in restricted preview environments
        },
      });
      updateSWRef.current = updateSW;
    } catch {
      // Ignore if service worker API unavailable
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (checkInterval) window.clearInterval(checkInterval);
      if (onVisibilityChange) {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, []);

  return (
    <>
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-[65] flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/95 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-xl">
          <WifiOff className="h-3.5 w-3.5" />
          <span>Offline Mode — Using cached data</span>
        </div>
      )}

      {updateReady && (
        <div className="fixed bottom-4 right-4 z-[65] flex max-w-sm items-center gap-3 rounded-2xl border border-emerald-400/60 bg-[#121824] px-4 py-3 text-xs shadow-2xl">
          <div className="min-w-0 flex-1">
            <div className="font-bold text-emerald-300">Update Ready</div>
            <div className="text-[11px] text-slate-300">
              A newer version of Pitchline Director is ready to load.
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (updateSWRef.current) {
                updateSWRef.current(true).catch(() => window.location.reload());
              } else {
                window.location.reload();
              }
            }}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500"
          >
            <RefreshCw className="h-3 w-3" />
            Reload
          </button>
          <button
            type="button"
            onClick={() => setUpdateReady(false)}
            className="text-slate-400 hover:text-white"
            aria-label="Dismiss update notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
};
