import React, { useState, useEffect, useRef } from 'react';
import { Volume2, VolumeX, FastForward, X, Sliders, ShieldCheck } from 'lucide-react';
import { useTrucking } from '../../context/TruckingContext';
import heroSemiImg from '../../assets/images/hero_american_semi_1794424047743.jpg';

export const TruckOpeningExperience: React.FC = () => {
  const { cmsConfig, showTruckIntro, setShowTruckIntro, authUser, updateCMSConfig } = useTrucking();
  const [muted, setMuted] = useState(true);
  const [speedMph, setSpeedMph] = useState(0);
  const [videoError, setVideoError] = useState(false);
  const [customUrlModal, setCustomUrlModal] = useState(false);
  const [urlInput, setUrlInput] = useState(cmsConfig.truckOpeningVideoUrl || '');
  const videoRef = useRef<HTMLVideoElement>(null);

  // Speedometer acceleration effect
  useEffect(() => {
    if (!showTruckIntro) return;
    setSpeedMph(0);
    const interval = setInterval(() => {
      setSpeedMph((prev) => {
        if (prev >= 65) {
          clearInterval(interval);
          return 65;
        }
        return prev + 3;
      });
    }, 100);
    return () => clearInterval(interval);
  }, [showTruckIntro]);

  if (!showTruckIntro) return null;

  const handleSkip = () => {
    setShowTruckIntro(false);
  };

  const handleSaveVideoUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await updateCMSConfig({ truckOpeningVideoUrl: urlInput });
    if (ok) {
      setVideoError(false);
      setCustomUrlModal(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1420] text-white flex flex-col justify-between overflow-hidden select-none animate-fadeIn">
      {/* Background: Video with Fallback to High-Definition Animated Cinematic Scene */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        {cmsConfig.truckOpeningVideoUrl && !videoError ? (
          <video
            ref={videoRef}
            src={cmsConfig.truckOpeningVideoUrl}
            autoPlay
            loop
            muted={muted}
            playsInline
            onError={() => setVideoError(true)}
            className="w-full h-full object-cover brightness-75 contrast-110"
          />
        ) : (
          <div className="relative w-full h-full">
            {/* Real American Truck Photo with Highway Motion Blur */}
            <img
              src={heroSemiImg}
              alt="American Heavy Semi Truck on Open Highway"
              className="w-full h-full object-cover scale-105"
            />
            {/* Cinematic Gradient Overlays */}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1420] via-black/40 to-[#0B1420]/80" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0B1420]/90 via-transparent to-[#0B1420]/90" />

            {/* Dynamic Road Marking Perspective Grid Animation */}
            <div className="absolute bottom-0 left-0 right-0 h-64 overflow-hidden pointer-events-none opacity-40">
              <div className="relative w-full h-full flex justify-center">
                {/* Yellow dashed highway lines */}
                <div className="w-2.5 h-full bg-gradient-to-b from-transparent via-[#F28C28] to-amber-300 transform perspective-500 rotateX-60 animate-bounce" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Top Bar: Controls */}
      <header className="relative z-10 flex items-center justify-between p-6 bg-gradient-to-b from-black/80 to-transparent">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#F28C28] flex items-center justify-center font-black text-xl text-black shadow-lg shadow-orange-500/30">
            HP
          </div>
          <div>
            <h1 className="font-black tracking-wider text-lg leading-none text-white">
              {cmsConfig.brandName}
            </h1>
            <p className="text-xs uppercase tracking-widest text-[#FFAA4C] font-semibold mt-1">
              {cmsConfig.tagline}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {authUser?.role === 'SUPER_ADMIN' && (
            <button
              onClick={() => setCustomUrlModal(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700/80 hover:bg-slate-800 text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              title="Configure video URL in CMS"
            >
              <Sliders className="w-3.5 h-3.5 text-[#F28C28]" />
              Video Source
            </button>
          )}

          <button
            onClick={() => setMuted(!muted)}
            className="p-2 rounded-lg bg-slate-900/80 border border-slate-700/80 hover:bg-slate-800 text-slate-300 transition-colors"
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#F28C28]" />}
          </button>

          <button
            onClick={handleSkip}
            className="px-4 py-1.5 rounded-lg bg-[#F28C28] hover:bg-[#FFAA4C] text-black font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-lg shadow-orange-500/20 transition-all hover:scale-105"
          >
            Enter Platform
            <FastForward className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Center Cinematic Title Reveal */}
      <div className="relative z-10 flex flex-col items-center justify-center text-center px-4 max-w-4xl mx-auto my-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-500/30 text-orange-400 text-xs font-mono font-semibold uppercase tracking-widest mb-6 backdrop-blur-md">
          <ShieldCheck className="w-3.5 h-3.5 text-[#F28C28]" />
          Commercial Transportation Engine Active
        </div>

        <h2 className="text-5xl md:text-7xl font-black tracking-tight text-white drop-shadow-2xl uppercase">
          {cmsConfig.brandName}
        </h2>

        <div className="h-1.5 w-32 bg-gradient-to-r from-transparent via-[#F28C28] to-transparent my-6" />

        <p className="text-xl md:text-2xl font-light tracking-widest uppercase text-slate-200 drop-shadow-md">
          {cmsConfig.tagline}
        </p>

        {/* Live In-Cabin Speedometer HUD */}
        <div className="mt-8 flex items-center gap-6 p-4 rounded-2xl bg-black/60 border border-slate-700/60 backdrop-blur-md">
          <div className="text-center px-4 border-r border-slate-700">
            <span className="block text-3xl font-mono font-black text-[#FFAA4C]">
              {speedMph}
            </span>
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">
              MPH Cruise
            </span>
          </div>

          <div className="text-center px-4 border-r border-slate-700">
            <span className="block text-3xl font-mono font-black text-emerald-400">
              13' 6"
            </span>
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">
              Clearance Safe
            </span>
          </div>

          <div className="text-center px-4">
            <span className="block text-3xl font-mono font-black text-cyan-400">
              78,420
            </span>
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">
              LBS Legal Axle
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Bar: Quick Features */}
      <footer className="relative z-10 p-6 bg-gradient-to-t from-black/90 to-transparent flex flex-col md:flex-row items-center justify-between text-xs text-slate-400 gap-4">
        <div className="flex items-center gap-6">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            FMCSA 70h/8d HOS Telematics Online
          </span>
          <span className="hidden sm:inline">|</span>
          <span className="hidden sm:inline">Commercial Bridge Clearance Routing</span>
          <span className="hidden sm:inline">|</span>
          <span className="hidden sm:inline">Multi-Carrier Private Cloud</span>
        </div>

        <button
          onClick={handleSkip}
          className="text-slate-300 hover:text-white underline underline-offset-4 font-medium transition-colors"
        >
          Skip Intro & Go to Dashboard &rarr;
        </button>
      </footer>

      {/* Modal: Custom Video URL Setting */}
      {customUrlModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#101C2C] border border-slate-700 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-700">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#F28C28]" />
                Highway Truck Video Configuration
              </h3>
              <button
                onClick={() => setCustomUrlModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVideoUrl} className="mt-4 space-y-4">
              <p className="text-xs text-slate-300">
                You can link any public MP4 or WebM video file of an authentic American heavy semi-truck. If omitted or unreachable, our ultra-high-definition cinematic highway sequence is automatically displayed.
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Direct Truck Video Stream URL (.mp4 / .webm)
                </label>
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/american-truck-highway.mp4"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-[#F28C28]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCustomUrlModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs font-semibold text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#F28C28] hover:bg-[#FFAA4C] rounded-lg text-xs font-bold text-black"
                >
                  Save & Apply
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
