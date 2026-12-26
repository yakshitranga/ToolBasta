import React, { useState } from 'react';
import { Download, Moon, Sun } from 'lucide-react';
import { FontScale, ThemeMode } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface HeaderProps {
  theme: ThemeMode;
  fontScale: FontScale;
  onToggleTheme: () => void;
  onCycleFontScale: () => void;
  onGoHome: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  theme,
  fontScale,
  onToggleTheme,
  onCycleFontScale,
  onGoHome,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const fontLabel = fontScale === 1 ? 'A+' : fontScale === 2 ? 'A++' : 'A';

  return (
    <>
      <header className="sticky top-0 z-30 border-b-2 border-[var(--tb-border)] bg-[var(--tb-paper)]/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onGoHome}
            className="font-sketch text-3xl font-bold text-[var(--tb-ink)] whitespace-nowrap shrink-0 bg-transparent border-0 p-1 cursor-pointer focus-visible:outline-3 focus-visible:outline-[var(--tb-accent)] rounded-lg inline-flex items-center gap-2 group"
          >
            <img
              src="/icon.svg"
              alt=""
              width={32}
              height={32}
              className="w-8 h-8 rounded-lg transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-105"
            />
            <span>ToolBasta</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                className="sketch-btn whitespace-nowrap shrink-0 px-3"
                aria-label="Install ToolBasta app"
              >
                <Download className="w-5 h-5" aria-hidden="true" />
                <span className="hidden sm:inline">Install</span>
              </button>
            )}

            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIOSGuide(true)}
                className="sketch-btn whitespace-nowrap shrink-0 px-3"
                aria-label="How to install on iPhone or iPad"
              >
                <Download className="w-5 h-5" aria-hidden="true" />
                <span className="hidden sm:inline">Install</span>
              </button>
            )}

            <button
              type="button"
              onClick={onCycleFontScale}
              className="sketch-btn whitespace-nowrap shrink-0 px-3"
              aria-label={`Change text size. Current level ${fontScale} of 3`}
              title="Bigger text"
            >
              {fontLabel}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="sketch-btn whitespace-nowrap shrink-0 px-3"
              aria-label={theme === 'light' ? 'Switch to dark chalkboard mode' : 'Switch to light paper mode'}
              title={theme === 'light' ? 'Chalkboard mode' : 'Paper mode'}
            >
              {theme === 'light' ? (
                <Moon className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Sun className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install ToolBasta on iPhone or iPad"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="sketch-card max-w-sm w-full p-6 space-y-4">
            <h2 className="text-3xl font-bold m-0">Install ToolBasta</h2>
            <p className="m-0">
              1. Tap the <strong>Share</strong> button in Safari.
              <br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button type="button" onClick={() => setShowIOSGuide(false)} className="sketch-btn sketch-btn-primary w-full">
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
