import React, { useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { soundEngine } from '../utils/audio';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Never show when already running as an installed standalone app
  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          soundEngine.click();
          install();
        }}
        className={`flex items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-600/90 px-3.5 py-2 text-xs font-bold text-white shadow-lg transition hover:bg-emerald-500 ${
          compact ? 'w-full' : ''
        } ${className}`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            soundEngine.click();
            setShowIOSGuide(true);
          }}
          className={`flex items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-[#121824] px-3.5 py-2 text-xs font-bold text-emerald-300 transition hover:border-emerald-400 hover:bg-emerald-500/15 ${
            compact ? 'w-full' : ''
          } ${className}`}
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4">
            <div className="relative w-full max-w-sm rounded-2xl border border-white/15 bg-[#121824] p-6 text-left shadow-2xl">
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Close install instructions"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
                <Share2 className="h-5 w-5 text-emerald-400" />
                Install Pitchline on iPhone / iPad
              </div>
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
                <li>
                  1. Tap the <strong className="text-white">Share</strong> button in the Safari toolbar.
                </li>
                <li>
                  2. Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  3. Tap <strong className="text-white">Add</strong> to launch Pitchline full-screen with automatic updates.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
