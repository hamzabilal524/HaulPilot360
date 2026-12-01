import React from 'react';
import { useTrucking } from '../../context/TruckingContext';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export const NotificationToast: React.FC = () => {
  const { toasts, dismissToast } = useTrucking();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((t) => {
        const isSuccess = t.type === 'SUCCESS';
        const isWarning = t.type === 'WARNING';
        const isError = t.type === 'ERROR';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border shadow-xl backdrop-blur-md transition-all animate-in slide-in-from-right-4 duration-200 ${
              isSuccess
                ? 'bg-slate-900/95 border-emerald-500/30 text-slate-100'
                : isWarning
                ? 'bg-slate-900/95 border-amber-500/30 text-slate-100'
                : isError
                ? 'bg-slate-900/95 border-rose-500/30 text-slate-100'
                : 'bg-slate-900/95 border-slate-700 text-slate-100'
            }`}
          >
            <div className="shrink-0 mt-0.5">
              {isSuccess && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
              {isWarning && <AlertTriangle className="w-5 h-5 text-amber-400" />}
              {isError && <AlertCircle className="w-5 h-5 text-rose-400" />}
              {!isSuccess && !isWarning && !isError && <Info className="w-5 h-5 text-blue-400" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold tracking-tight text-white">{t.title}</div>
              <div className="text-xs text-slate-300 mt-0.5 leading-relaxed">{t.message}</div>
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="shrink-0 p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
