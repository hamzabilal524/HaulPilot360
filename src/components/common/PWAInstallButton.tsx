import React, { useState } from 'react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Smartphone, Download, X, Share2, PlusSquare, Check, ExternalLink, Info } from 'lucide-react';

interface PWAInstallButtonProps {
  className?: string;
  variant?: 'primary' | 'outline' | 'compact' | 'driver-island';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  variant = 'primary',
}) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showBrowserGuide, setShowBrowserGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'compact') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-mono font-bold border border-emerald-500/30">
          <Check className="w-3 h-3" /> INSTALLED
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-bold border border-emerald-500/30">
        <Check className="w-3.5 h-3.5" /> App Installed
      </span>
    );
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setShowBrowserGuide(true);
      }
    } else if (isIOS) {
      setShowIOSGuide(true);
    } else {
      setShowBrowserGuide(true);
    }
  };

  const renderButtonContent = () => {
    if (variant === 'compact') {
      return (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-amber-700 dark:text-[#FFAA4C] border border-amber-500/40 transition-all ${className}`}
          title="Install HaulPilot 360 App"
        >
          <Download className="w-3.5 h-3.5 text-[#F28C28]" />
          <span>Install App</span>
        </button>
      );
    }

    if (variant === 'driver-island') {
      return (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-extrabold rounded-lg bg-[#F28C28] text-slate-950 hover:bg-[#FFAA4C] transition-all shadow-md shadow-orange-500/20 ${className}`}
        >
          <Smartphone className="w-3.5 h-3.5 text-black" />
          <span>Install App</span>
        </button>
      );
    }

    if (variant === 'outline') {
      return (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white transition-all ${className}`}
        >
          <Download className="w-4 h-4 text-[#F28C28]" />
          <span>Install App</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={handleInstallClick}
        className={`flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#F28C28] to-amber-500 hover:from-amber-500 hover:to-[#F28C28] text-black text-xs font-black uppercase tracking-wider shadow-lg shadow-orange-500/20 hover:scale-[1.02] active:scale-[0.98] transition-all ${className}`}
      >
        <Smartphone className="w-4 h-4 text-black" />
        <span>Install App</span>
      </button>
    );
  };

  return (
    <>
      {renderButtonContent()}

      {/* iOS / iPadOS Safari Installation Guide */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-white dark:bg-[#101C2C] border border-slate-200 dark:border-slate-700 rounded-2xl max-w-sm w-full p-6 shadow-2xl text-slate-800 dark:text-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#F28C28]" />
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Install on iPhone / iPad</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="w-7 h-7 rounded-lg bg-blue-600/20 flex items-center justify-center text-blue-500 shrink-0 font-bold">1</div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Tap Safari Share button</p>
                  <p className="text-[11px] mt-0.5 flex items-center gap-1">
                    Open Safari toolbar and tap <Share2 className="w-3.5 h-3.5 inline text-blue-500" />
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="w-7 h-7 rounded-lg bg-[#F28C28]/20 flex items-center justify-center text-amber-600 dark:text-[#FFAA4C] shrink-0 font-bold">2</div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Tap &ldquo;Add to Home Screen&rdquo;</p>
                  <p className="text-[11px] mt-0.5 flex items-center gap-1">
                    Scroll the share sheet and choose <PlusSquare className="w-3.5 h-3.5 inline text-[#F28C28]" />
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-500 shrink-0 font-bold">3</div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Launch HaulPilot 360</p>
                  <p className="text-[11px] mt-0.5">Opens full-screen from your home screen with offline shell support.</p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-black text-xs uppercase tracking-wider transition-colors"
            >
              Got It
            </button>
          </div>
        </div>
      )}

      {/* Honest Browser / Preview Guidance when beforeinstallprompt has not fired */}
      {showBrowserGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-white dark:bg-[#101C2C] border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl text-slate-800 dark:text-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Info className="w-5 h-5 text-[#F28C28]" />
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Install HaulPilot 360 App</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBrowserGuide(false)}
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs text-slate-600 dark:text-slate-300">
              {isInIframe ? (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300">
                  <strong>Embedded Preview Notice:</strong> Browsers do not trigger native PWA installation prompts inside an embedded iframe preview. Open HaulPilot 360 directly in its standalone browser URL using Chrome, Edge, or Android Chrome to see the native Install prompt.
                </div>
              ) : (
                <p>
                  Your browser has not surfaced a native install prompt yet (this can happen if the app is already installed, in private browsing mode, or in Firefox/Safari desktop).
                </p>
              )}

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px]">
                <div><strong>Desktop Chrome / Edge:</strong> Click the <strong>Install app</strong> icon in the address bar or browser menu (&vellip; &rarr; Cast, save, and share &rarr; Install page as app).</div>
                <div><strong>Android Chrome:</strong> Open menu (&vellip;) and tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</div>
                <div><strong>iPhone / iPad Safari:</strong> Tap <strong>Share</strong> &rarr; <strong>Add to Home Screen</strong>.</div>
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              {isInIframe && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open in Tab
                </a>
              )}
              <button
                type="button"
                onClick={() => setShowBrowserGuide(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-black text-xs uppercase tracking-wider transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
