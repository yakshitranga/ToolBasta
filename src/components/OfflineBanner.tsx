import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-40 sketch-card px-4 py-2 flex items-center gap-2 text-sm font-bold"
    >
      <WifiOff className="w-4 h-4 shrink-0 text-[var(--tb-danger)]" aria-hidden="true" />
      <span>Offline mode — cached tools still work</span>
    </div>
  );
};
