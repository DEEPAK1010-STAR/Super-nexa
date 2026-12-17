import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, MousePointerClick, Sparkles, XCircle } from 'lucide-react';
import { NEXA_SIRI_HUD_EVENT, SiriHudPayload } from '../utils/uiCommander';

export const SiriCommandHUD: React.FC = () => {
  const [hud, setHud] = useState<SiriHudPayload | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onHud = (ev: Event) => {
      const detail = (ev as CustomEvent<SiriHudPayload>).detail;
      if (!detail) return;
      setHud(detail);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        setHud(null);
      }, 2600);
    };
    window.addEventListener(NEXA_SIRI_HUD_EVENT, onHud);
    return () => {
      window.removeEventListener(NEXA_SIRI_HUD_EVENT, onHud);
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <AnimatePresence>
      {hud && (
        <motion.div
          key={hud.id}
          initial={{ opacity: 0, y: -18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -14, scale: 0.94 }}
          transition={{ duration: 0.22 }}
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[260] pointer-events-none max-w-[92vw]"
        >
          <div
            className={`flex items-center gap-2.5 px-4 py-2 rounded-full backdrop-blur-2xl shadow-2xl border ${
              hud.ok
                ? 'bg-[#0b1324]/92 border-cyan-400/45 text-cyan-50 shadow-cyan-500/20'
                : 'bg-[#1f0d12]/92 border-rose-500/45 text-rose-100 shadow-rose-500/20'
            }`}
          >
            <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-blue-500 via-cyan-400 to-indigo-500 flex items-center justify-center shrink-0">
              {hud.ok ? (
                <Sparkles className="w-3.5 h-3.5 text-white" />
              ) : (
                <XCircle className="w-3.5 h-3.5 text-white" />
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs font-bold truncate">
              <MousePointerClick className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span className="truncate">{hud.title}</span>
              {hud.detail && <span className="text-[11px] font-normal text-cyan-200/80 truncate">— {hud.detail}</span>}
            </div>
            {hud.ok && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SiriCommandHUD;
