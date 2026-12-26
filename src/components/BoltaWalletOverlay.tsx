import React, { useEffect, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';
import {
  VOICE_PERSONALITIES,
  voiceReactionManager,
  type SubtitleState,
} from '../lib/voiceReactionManager.ts';

export function BoltaWalletOverlay() {
  const [sub, setSub] = useState<SubtitleState | null>(null);

  useEffect(() => {
    voiceReactionManager.init();
    return voiceReactionManager.subscribe(setSub);
  }, []);

  if (!sub) return null;

  const meta =
    VOICE_PERSONALITIES.find((p) => p.id === sub.personality) ?? VOICE_PERSONALITIES[0];

  return (
    <div
      className="fixed bottom-24 lg:bottom-6 right-4 left-4 sm:left-auto sm:w-[400px] z-[96] rounded-2xl bg-slate-950/95 text-white border border-indigo-500/40 shadow-2xl backdrop-blur-md p-3.5 no-print"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-indigo-600/30 border border-indigo-400/40 flex items-center justify-center text-xl shrink-0">
          {meta.emoji}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-indigo-300">
              {sub.isSpeaking && (
                <Volume2 className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
              )}
              Bolta Wallet · {meta.label}
            </span>
            <button
              type="button"
              onClick={() => voiceReactionManager.stop()}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/10 hover:bg-red-500/80 text-[10px] font-bold text-white transition-colors"
              aria-label="Stop speaking"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              Stop
            </button>
          </div>
          <p className="text-xs sm:text-[13px] font-medium leading-relaxed text-white">
            &ldquo;{sub.text}&rdquo;
          </p>
          {!sub.hasLocalHindiVoice && sub.personality !== 'silent' && (
            <p className="text-[10px] text-amber-300/90">
              Voice audio blocked or Hindi voice missing — tap &ldquo;Enable &amp; Test Voice&rdquo; in Settings.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
