
import React, { useState } from 'react';
import { Smartphone, Monitor, Download, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export const InstallPage: React.FC = () => {
  const { isInstallable, isIOS, install } = usePWAInstall();

  const [message, setMessage] = useState('');

  const ua = navigator.userAgent.toLowerCase();
  const isAndroid = /android/.test(ua);
  const isWindows = /windows/.test(ua);

  const device = isIOS
    ? 'iPhone / iPad'
    : isAndroid
      ? 'Android'
      : isWindows
        ? 'Windows'
        : 'Your device';

  // Detect whether this page is running inside the installed PWA.
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const [selectedDevice, setSelectedDevice] = useState(device);

  const handleInstall = async () => {
    if (isStandalone) {
      window.location.assign('/');
      return;
    }

    if (selectedDevice === 'iPhone / iPad') {
      setMessage(
        'On iPhone or iPad: open this page in Safari, tap Share, choose Add to Home Screen, then tap Add.'
      );
      return;
    }

    const isCurrentDevice =
      (selectedDevice === 'Android' && isAndroid) ||
      (selectedDevice === 'Windows' && isWindows);

    if (isCurrentDevice && isInstallable) {
      try {
        const result = await install();

        if (result === 'accepted') {
          setMessage(
            'Installation accepted. Find HaulPilot 360 on your device home screen or in your apps.'
          );
        } else if (result === 'dismissed') {
          setMessage('Installation was cancelled. You can try again.');
        } else {
          setMessage(
            'Automatic installation is unavailable. Follow the instructions below.'
          );
        }
      } catch {
        setMessage(
          'Installation could not start. Open your browser menu and choose Install app.'
        );
      }

      return;
    }

    if (selectedDevice === 'Android') {
      setMessage(
        'On Android: open this page in Chrome, tap the three-dot menu, then choose Install app or Add to Home screen.'
      );
      return;
    }

    if (selectedDevice === 'Windows') {
      setMessage(
        'On Windows: open this page in Chrome or Edge. Click the Install icon in the address bar, or open the three-dot menu and choose Install HaulPilot 360.'
      );
      return;
    }

    setMessage('Select your device to see the installation instructions.');
  };

  const cards = [
    {
      name: 'iPhone / iPad',
      icon: Smartphone,
      instruction: 'Safari > Share > Add to Home Screen > Add',
    },
    {
      name: 'Android',
      icon: Smartphone,
      instruction: 'Chrome > Menu > Install app or Add to Home screen',
    },
    {
      name: 'Windows',
      icon: Monitor,
      instruction: 'Chrome or Edge > Install icon > Install',
    },
  ];

  const canInstallOnSelectedDevice =
    isInstallable &&
    ((selectedDevice === 'Android' && isAndroid) ||
      (selectedDevice === 'Windows' && isWindows));

  return (
    <main className="min-h-screen bg-[#0B1420] text-white px-5 py-12 flex items-center justify-center">
      <section className="w-full max-w-3xl mx-auto">
        <header className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-500/15 border border-blue-400/30 mb-5">
            <Download className="w-8 h-8 text-blue-400" />
          </div>

          <p className="text-blue-400 text-xs font-bold tracking-widest uppercase mb-3">
            Official App Installation
          </p>

          <h1 className="text-4xl sm:text-5xl font-black">
            HaulPilot 360
          </h1>

          <p className="text-slate-400 mt-4">
            Your American Trucking OS. Install once and access your workspace from your device.
          </p>
        </header>

        <section className="rounded-3xl border border-slate-700 bg-[#101C2C] p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center justify-between mb-6">
            <div>
              <p className="text-xs text-slate-400 uppercase">
                Detected device
              </p>
              <h2 className="text-xl font-bold mt-1">{device}</h2>
            </div>

            {isStandalone && (
              <span className="text-emerald-400 text-xs font-bold flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                Running as app
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              void handleInstall();
            }}
            className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 py-4 px-5 font-black text-sm flex items-center justify-center gap-2"
          >
            {isStandalone ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <Download className="w-5 h-5" />
            )}

            {isStandalone
              ? 'Open HaulPilot 360'
              : canInstallOnSelectedDevice
                ? 'Install HaulPilot 360'
                : 'Show Installation Instructions'}
          </button>

          {message && (
            <p
              role="status"
              aria-live="polite"
              className="mt-4 rounded-xl bg-blue-500/10 border border-blue-400/30 p-4 text-sm text-blue-200"
            >
              {message}
            </p>
          )}

          <div className="grid sm:grid-cols-3 gap-4 mt-8">
            {cards.map((item) => {
              const DeviceIcon = item.icon;
              const selected = selectedDevice === item.name;

              return (
                <button
                  key={item.name}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setSelectedDevice(item.name);
                    setMessage('');
                  }}
                  className={`text-left rounded-2xl border p-4 transition-all ${
                    selected
                      ? 'bg-blue-600/20 border-blue-400 ring-2 ring-blue-400'
                      : 'bg-slate-900/70 border-slate-700 hover:border-blue-400'
                  }`}
                >
                  <DeviceIcon className="w-6 h-6 text-blue-400 mb-3" />

                  <h3 className="font-bold mb-2">{item.name}</h3>

                  <p className="text-xs text-slate-400 leading-5">
                    {item.instruction}
                  </p>

                  {selected && (
                    <p className="text-xs text-blue-300 font-bold mt-3">
                      Selected
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-500 mt-6 text-center">
            iPhone installation requires Safari. Android and Windows installation depends on browser support.
          </p>
        </section>
      </section>
    </main>
  );
};
