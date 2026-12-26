import React, { useEffect, useState } from 'react';
import { Mic, Square, Volume2 } from 'lucide-react';
import {
  VOICE_PERSONALITIES,
  voiceReactionManager,
  type BoltaWalletPrefs,
} from '../lib/voiceReactionManager.ts';

export function BoltaWalletSettings({ userName }: { userName?: string }) {
  const [prefs, setPrefs] = useState<BoltaWalletPrefs>(() => voiceReactionManager.getPrefs());
  const [localVoices, setLocalVoices] = useState<SpeechSynthesisVoice[]>([]);

  const reloadVoices = () => {
    setLocalVoices(voiceReactionManager.getAllSelectableVoices());
  };

  useEffect(() => {
    voiceReactionManager.init();
    reloadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const onVoices = () => reloadVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
      };
    }
    return undefined;
  }, []);

  const update = (patch: Partial<BoltaWalletPrefs>) => {
    setPrefs(voiceReactionManager.updatePrefs(patch));
  };

  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Bolta Wallet — Free Hindi Voice Reactions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            &ldquo;पैसा बोलता है, अब वॉलेट भी बोलेगा!&rdquo; — 100% free native browser Web Speech API (local voices only, zero AI or paid APIs).
          </p>
        </div>

        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {prefs.enabled ? 'Enabled' : 'Disabled'}
          </span>
          <input
            type="checkbox"
            checked={prefs.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="w-4 h-4 accent-indigo-600 rounded"
          />
        </label>
      </div>

      {/* Device Voice Availability Notice */}
      <div
        className={`rounded-xl border px-3.5 py-2.5 text-xs ${
          !supported
            ? 'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
            : localVoices.length > 0
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
              : 'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
        }`}
      >
        {!supported
          ? 'This browser does not support Web Speech API. Hindi subtitles and coin sounds will still play automatically.'
          : localVoices.length > 0
            ? `${localVoices.length} free browser voice${localVoices.length === 1 ? '' : 's'} ready for Bolta Wallet (Hindi voices prioritized automatically).`
            : 'No Hindi voice listed yet — tap "Enable & Test Voice" to wake up your browser speech engine. If silent, install Hindi speech data in your device settings.'}
      </div>

      {/* 9 Voice Personalities */}
      <div className="space-y-2">
        <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
          Select Voice Personality
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {VOICE_PERSONALITIES.map((p) => {
            const active = prefs.personality === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => update({ personality: p.id })}
                className={`interactive-press text-left rounded-xl border p-2.5 transition-colors ${
                  active
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 text-indigo-900 dark:text-indigo-100'
                    : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <span>{p.emoji}</span>
                  <span className="truncate">{p.label}</span>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {p.shortDesc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Voice Selector & Sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {localVoices.length > 0 && (
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Speech Voice
            </label>
            <select
              value={prefs.voiceURI}
              onChange={(e) => update({ voiceURI: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="">Auto (Best Hindi Voice)</option>
              {localVoices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang} · {v.localService ? 'Offline' : 'Browser'})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Volume</span>
            <span className="font-mono text-slate-500">{Math.round(prefs.volume * 100)}%</span>
          </div>
          <input
            type="range"
            min="0.1"
            max="1"
            step="0.05"
            value={prefs.volume}
            onChange={(e) => update({ volume: Number(e.target.value) })}
            className="w-full accent-indigo-600"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Speech Speed</span>
            <span className="font-mono text-slate-500">{prefs.rate.toFixed(2)}x</span>
          </div>
          <input
            type="range"
            min="0.7"
            max="1.4"
            step="0.05"
            value={prefs.rate}
            onChange={(e) => update({ rate: Number(e.target.value) })}
            className="w-full accent-indigo-600"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Voice Pitch</span>
            <span className="font-mono text-slate-500">{prefs.pitch.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min="0.7"
            max="1.4"
            step="0.05"
            value={prefs.pitch}
            onChange={(e) => update({ pitch: Number(e.target.value) })}
            className="w-full accent-indigo-600"
          />
        </div>

        <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 cursor-pointer">
          <div>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Voice Privacy Mode</p>
            <p className="text-[10px] text-slate-500">Hide exact rupee amounts aloud</p>
          </div>
          <input
            type="checkbox"
            checked={prefs.privacyMode}
            onChange={(e) => update({ privacyMode: e.target.checked })}
            className="w-4 h-4 accent-indigo-600 rounded"
          />
        </label>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            reloadVoices();
            voiceReactionManager.testVoice(userName);
          }}
          className="interactive-press inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs"
        >
          <Mic className="w-3.5 h-3.5" />
          Enable &amp; Test Voice
        </button>
        <button
          type="button"
          onClick={() => voiceReactionManager.stop()}
          className="interactive-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Square className="w-3.5 h-3.5 fill-current" />
          Stop Speaking
        </button>
        <button
          type="button"
          onClick={() =>
            voiceReactionManager.reactExpense({
              userName,
              title: 'Movie',
              category: 'Entertainment',
              amountPaise: 50000,
              remainingBudgetPaise: 450000,
              budgetConfigured: true,
              percentUsed: 55,
            })
          }
          className="interactive-press inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-300"
        >
          Preview ₹500 Movie
        </button>
      </div>
    </div>
  );
}
