import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [queuedCount, setQueuedCount] = useState<number>(() => {
    try {
      return JSON.parse(localStorage.getItem('hp_offline_queue') || '[]').length;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    const onQueueUpdate = (e: Event) => {
      const count = (e as CustomEvent<number>).detail;
      if (typeof count === 'number') setQueuedCount(count);
    };
    window.addEventListener('hp-offline-queue-updated', onQueueUpdate);
    return () => window.removeEventListener('hp-offline-queue-updated', onQueueUpdate);
  }, []);

  if (isOnline && queuedCount === 0) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2.5 rounded-xl bg-amber-600/95 border border-amber-500 text-white px-3.5 py-2 text-xs font-semibold shadow-2xl backdrop-blur animate-bounce">
      <WifiOff className="w-4 h-4 text-white shrink-0" />
      <div>
        <span className="font-bold">
          {isOnline ? `Syncing ${queuedCount} Queued Record(s)...` : 'Offline Telematics Active'}
        </span>
        <span className="block text-[10px] text-amber-100 font-normal">
          {queuedCount > 0
            ? `${queuedCount} HOS/DVIR record(s) queued for automatic sync.`
            : 'HOS logs & DVIR queued for automatic sync when reconnected.'}
        </span>
      </div>
    </div>
  );
};
