import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BellRing,
  CalendarDays,
  Check,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundManager } from '../lib/soundManager.ts';

interface VideoChapter {
  id: string;
  title: string;
  kicker: string;
  startSec: number;
  endSec: number;
  headline: string;
  subline: string;
  narration: string;
  accentClass: string;
}

const TOTAL_DURATION_SEC = 165; // 2 min 45 sec (inside 2:00 - 3:30 limit)

const VIDEO_CHAPTERS: VideoChapter[] = [
  {
    id: 'intro',
    title: '01 · Why YaadRakho',
    kicker: 'Chapter 01 · The Problem & Unified Hub',
    startSec: 0,
    endSec: 20,
    headline: 'Stop Guessing Where Every Rupee Went.',
    subline: 'Daily spending, monthly budgets, and recurring auto-debits unified in one INR workspace.',
    narration:
      'Welcome to YaadRakho. Most people track daily chai, UPI, and groceries in one place, while forgetting yearly OTT and software renewals until money gets auto-debited. YaadRakho combines both your daily Expense Tracker and Subscription Tracker into one clear, real-time system.',
    accentClass: 'from-blue-500 to-cyan-400',
  },
  {
    id: 'expenses',
    title: '02 · Expense & ATM Receipt',
    kicker: 'Chapter 02 · Daily Ledger & Receipt Printer',
    startSec: 20,
    endSec: 44,
    headline: 'Log Any Expense in Two Taps. Print an Instant Receipt.',
    subline: 'Quick presets, Cash or UPI payment tags, and an animated ATM receipt with Hindi voice feedback.',
    narration:
      'Adding an expense takes two seconds using quick tap presets like Chai, Auto, Lunch, or Groceries, across UPI, Cash, or Cards. Whenever you save an expense, a miniature ATM machine prints a shareable digital receipt and folds a currency note into a flying paper airplane.',
    accentClass: 'from-emerald-500 to-teal-400',
  },
  {
    id: 'safe-to-spend',
    title: '03 · Safe-to-Spend Engine',
    kicker: 'Chapter 03 · Budget & Reserved Bills Math',
    startSec: 44,
    endSec: 66,
    headline: 'Know Your True Safe-to-Spend Balance Before You Buy.',
    subline: 'Monthly Budget minus Spent minus Upcoming Subscriptions gives your exact Safe Daily Limit.',
    narration:
      'Instead of showing a misleading wallet balance, YaadRakho subtracts both your recorded expenses and your upcoming unpaid subscriptions for the month. You see your exact Safe to Spend amount and Safe Daily Limit, plus shortfall warnings before money runs out.',
    accentClass: 'from-sky-500 to-blue-400',
  },
  {
    id: 'affordability',
    title: '04 · Can I Afford It? & Assistant',
    kicker: 'Chapter 04 · Purchase Checker & Smart Q&A',
    startSec: 66,
    endSec: 86,
    headline: 'Test Any Purchase Before Paying at Checkout.',
    subline: 'Deterministic Safe, Caution, or Over Budget verdicts plus instant ledger Q&A.',
    narration:
      'Thinking of buying headphones or dining out? Open the Can I Afford It checker, enter the price, and get an instant Safe, Caution, or Over Budget verdict based on reserved bills. You can also ask the built-in Smart Assistant plain-English questions about your spending anytime.',
    accentClass: 'from-indigo-500 to-violet-400',
  },
  {
    id: 'subscriptions',
    title: '05 · Renewals & Google Calendar',
    kicker: 'Chapter 05 · Subscription & Calendar Sync',
    startSec: 86,
    endSec: 108,
    headline: 'Zero Surprise Auto-Debits Across Every OTT & Cloud Plan.',
    subline: 'Multi-offset alerts, Pause burn simulator, Renewal Calendar, and one-click Google Calendar sync.',
    narration:
      'Every monthly and yearly subscription lives in a dedicated ledger with quick presets like Netflix, Spotify, and Amazon Prime. Stack custom reminder offsets like 7 days, 1 day, and renewal day, sync renewal dates directly to Google Calendar, or test how much you save yearly by pausing plans.',
    accentClass: 'from-amber-500 to-orange-400',
  },
  {
    id: 'telegram',
    title: '06 · Two-Way Telegram Bot',
    kicker: 'Chapter 06 · @yaadrakho_web_bot in Chat',
    startSec: 108,
    endSec: 130,
    headline: 'Log Expenses & Manage Bills Straight From Telegram.',
    subline: 'Type "250 pizza", run /canibuy, check /dates, or export CSV without opening the website.',
    narration:
      'Connect your account once to YaadRakho Bot on Telegram with a single-use link. Send quick messages like 250 pizza to log spending, check affordability with slash canibuy, inspect upcoming renewals, receive automated budget alerts, and download CSV reports right inside chat.',
    accentClass: 'from-cyan-500 to-sky-400',
  },
  {
    id: 'interactive',
    title: '07 · Visuals, Bubbles & Rewards',
    kicker: 'Chapter 07 · Engaging Financial Clarity',
    startSec: 130,
    endSec: 148,
    headline: 'Numbers You Actually Enjoy Checking Every Day.',
    subline: 'Floating physics category bubbles, digital cash counter, golden scratch cards, and streaks.',
    narration:
      'Beyond standard charts, explore your spending with interactive floating category bubbles you can drag and tap, run the digital cash counter when adding income, and unlock milestone badges on golden scratch cards as your tracking streak grows.',
    accentClass: 'from-fuchsia-500 to-pink-400',
  },
  {
    id: 'security',
    title: '08 · Privacy, Export & Get Started',
    kicker: 'Chapter 08 · Built for Real Everyday Use',
    startSec: 148,
    endSec: 165,
    headline: 'Private Account Isolation. Zero Paid AI Lock-In.',
    subline: 'Firebase Auth, PostgreSQL persistence, formula-safe CSV export, and installable offline PWA.',
    narration:
      'Every workspace is privately isolated with Firebase Authentication and backed by PostgreSQL, with formula-safe CSV exports and installable mobile PWA support. Sign in free above to set your budget and connect Telegram in under two minutes.',
    accentClass: 'from-emerald-500 to-blue-500',
  },
];

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function LandingDemoVideo({ onGetStarted }: { onGetStarted: () => void }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [muted, setMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.25 | 1.5>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const lastSpokenChapterRef = useRef<string | null>(null);

  const chapterIndex = useMemo(() => {
    const idx = VIDEO_CHAPTERS.findIndex(
      (c) => currentSec >= c.startSec && currentSec < c.endSec,
    );
    return idx >= 0 ? idx : VIDEO_CHAPTERS.length - 1;
  }, [currentSec]);

  const activeChapter = VIDEO_CHAPTERS[chapterIndex];
  const chapterElapsed = Math.max(0, currentSec - activeChapter.startSec);
  const chapterDuration = activeChapter.endSec - activeChapter.startSec;
  const chapterProgress = Math.min(1, chapterElapsed / chapterDuration);

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakChapter = useCallback(
    (chap: VideoChapter, rate: number) => {
      if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(chap.narration);
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => /en-IN/i.test(v.lang)) ||
          voices.find((v) => /en-(GB|US)/i.test(v.lang)) ||
          voices.find((v) => v.lang.startsWith('en'));
        if (preferred) utter.voice = preferred;
        utter.lang = preferred?.lang || 'en-IN';
        utter.rate = rate;
        utter.pitch = 1.0;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS restrictions gracefully; captions stay visible
      }
    },
    [muted],
  );

  // Advance playback timer at 4Hz for crisp widget animations
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setCurrentSec((prev) => {
        const next = prev + 0.25 * playbackRate;
        if (next >= TOTAL_DURATION_SEC) {
          setIsPlaying(false);
          stopSpeech();
          return TOTAL_DURATION_SEC;
        }
        return next;
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [isPlaying, playbackRate, stopSpeech]);

  // Trigger chapter voiceover & subtle chime when entering a new chapter during playback
  useEffect(() => {
    if (!isPlaying) return;
    if (lastSpokenChapterRef.current !== activeChapter.id) {
      lastSpokenChapterRef.current = activeChapter.id;
      if (!muted) {
        soundManager.play('softPop', { force: true });
      }
      speakChapter(activeChapter, playbackRate);
    }
  }, [isPlaying, activeChapter, muted, playbackRate, speakChapter]);

  // Stop voiceover on unmount or when muted/paused
  useEffect(() => {
    if (!isPlaying || muted) {
      stopSpeech();
      if (!isPlaying) lastSpokenChapterRef.current = null;
    }
  }, [isPlaying, muted, stopSpeech]);

  useEffect(() => {
    return () => stopSpeech();
  }, [stopSpeech]);

  // Sync fullscreen change state
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const handleTogglePlay = () => {
    soundManager.unlockOnUserGesture();
    if (currentSec >= TOTAL_DURATION_SEC) {
      setCurrentSec(0);
      lastSpokenChapterRef.current = null;
      setHasStarted(true);
      setIsPlaying(true);
      return;
    }
    setHasStarted(true);
    setIsPlaying((prev) => !prev);
  };

  const jumpToChapter = (idx: number) => {
    soundManager.unlockOnUserGesture();
    const target = VIDEO_CHAPTERS[Math.max(0, Math.min(VIDEO_CHAPTERS.length - 1, idx))];
    lastSpokenChapterRef.current = null;
    setCurrentSec(target.startSec);
    setHasStarted(true);
    setIsPlaying(true);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    lastSpokenChapterRef.current = null;
    setCurrentSec(val);
    if (isPlaying) {
      const targetChap =
        VIDEO_CHAPTERS.find((c) => val >= c.startSec && val < c.endSec) ?? VIDEO_CHAPTERS[0];
      lastSpokenChapterRef.current = targetChap.id;
      speakChapter(targetChap, playbackRate);
    }
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      if (next) {
        stopSpeech();
      } else if (isPlaying) {
        lastSpokenChapterRef.current = activeChapter.id;
        speakChapter(activeChapter, playbackRate);
      }
      return next;
    });
  };

  const cycleSpeed = () => {
    const next: 1 | 1.25 | 1.5 = playbackRate === 1 ? 1.25 : playbackRate === 1.25 ? 1.5 : 1;
    setPlaybackRate(next);
    if (isPlaying && !muted) {
      speakChapter(activeChapter, next);
    }
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if fullscreen is disallowed by iframe sandbox
    }
  };

  const progressPct = Math.min(100, (currentSec / TOTAL_DURATION_SEC) * 100);

  return (
    <div className="space-y-4">
      <div
        ref={containerRef}
        className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#070B14] text-white shadow-2xl select-none"
      >
        {/* Top Studio Bar */}
        <div className="px-4 sm:px-6 py-3 border-b border-white/10 bg-slate-950/90 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-mono uppercase tracking-wider text-sky-300 truncate">
              {activeChapter.kicker}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-400 shrink-0">
            <span>{formatClock(currentSec)} / {formatClock(TOTAL_DURATION_SEC)}</span>
          </div>
        </div>

        {/* 16:9 Kinetic Motion + Animated Widget Stage */}
        <div className="relative min-h-[400px] sm:min-h-[460px] lg:aspect-video w-full bg-[radial-gradient(circle_at_top_right,rgba(37,99,235,0.18),transparent_48%),radial-gradient(circle_at_bottom_left,rgba(14,165,233,0.12),transparent_45%)] p-5 sm:p-8 lg:p-10 flex flex-col justify-between overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center flex-1">
            {/* Left: Kinetic Typography */}
            <div className="lg:col-span-6 space-y-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeChapter.id}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -14 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  <div className={`h-1 w-16 rounded-full bg-gradient-to-r ${activeChapter.accentClass}`} />
                  <h3 className="text-2xl sm:text-3xl lg:text-[2.1rem] font-extrabold tracking-tight leading-[1.12] text-white text-balance">
                    {activeChapter.headline}
                  </h3>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg">
                    {activeChapter.subline}
                  </p>

                  {/* Animated Chapter Progress Line */}
                  <div className="pt-2 max-w-xs space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>Scene {chapterIndex + 1} of {VIDEO_CHAPTERS.length}</span>
                      <span>{Math.round(chapterProgress * 100)}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${activeChapter.accentClass} transition-all duration-200`}
                        style={{ width: `${Math.round(chapterProgress * 100)}%` }}
                      />
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Right: Pure Animated UI Widgets (No Static Images) */}
            <div className="lg:col-span-6 flex items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeChapter.id}
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, y: -10 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full max-w-md"
                >
                  <ChapterAnimatedWidget
                    chapterId={activeChapter.id}
                    chapterElapsed={chapterElapsed}
                    onGetStarted={onGetStarted}
                  />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Synced Voiceover Subtitles */}
          {showCaptions && (
            <div className="mt-5 mx-auto max-w-3xl w-full rounded-xl bg-black/65 backdrop-blur-md border border-white/10 px-4 py-2.5 text-center">
              <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                {activeChapter.narration}
              </p>
            </div>
          )}

          {/* Initial Play Overlay */}
          {!hasStarted && (
            <div className="absolute inset-0 z-10 bg-slate-950/65 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center gap-4">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="group w-20 h-20 rounded-full bg-blue-600 hover:bg-blue-500 text-white shadow-2xl flex items-center justify-center transition-transform duration-200 hover:scale-105"
                aria-label="Play 2 minute 45 second guided product video"
              >
                <Play className="w-8 h-8 translate-x-0.5 fill-current" />
              </button>
              <div className="space-y-1 max-w-md">
                <p className="text-base sm:text-lg font-bold text-white">
                  Watch Guided Walkthrough (02:45)
                </p>
                <p className="text-xs sm:text-sm text-slate-300">
                  Includes voiceover narration, live subtitles, and animated product widgets covering every YaadRakho feature.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Video Scrubber & Player Controls */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-950 border-t border-white/10 space-y-2.5">
          {/* Interactive Scrubber with Chapter Ticks */}
          <div className="relative flex items-center">
            <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden pointer-events-none">
              <div
                className="h-full bg-blue-500 transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={TOTAL_DURATION_SEC}
              step={0.5}
              value={currentSec}
              onChange={handleSeek}
              aria-label="Seek video timeline"
              className="absolute inset-0 w-full opacity-0 cursor-pointer"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pause' : currentSec >= TOTAL_DURATION_SEC ? 'Replay' : 'Play'}
              </button>

              <button
                type="button"
                onClick={() => jumpToChapter(chapterIndex - 1)}
                disabled={chapterIndex === 0}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-40 transition-colors"
                aria-label="Previous chapter"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => jumpToChapter(chapterIndex + 1)}
                disabled={chapterIndex === VIDEO_CHAPTERS.length - 1}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-40 transition-colors"
                aria-label="Next chapter"
              >
                <SkipForward className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => jumpToChapter(0)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Restart video"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleMute}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap"
                aria-label={muted ? 'Unmute voiceover' : 'Mute voiceover'}
              >
                {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-sky-400" />}
                <span className="hidden sm:inline">{muted ? 'Muted' : 'Voiceover'}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={cycleSpeed}
                className="px-2.5 py-1.5 rounded-lg border border-white/15 text-xs font-mono text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap"
                title="Playback speed"
              >
                {playbackRate}x
              </button>
              <button
                type="button"
                onClick={() => setShowCaptions((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  showCaptions
                    ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                    : 'border-white/15 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Subtitles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">CC</span>
              </button>
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Chapter Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {VIDEO_CHAPTERS.map((chap, idx) => {
          const isCurrent = idx === chapterIndex;
          return (
            <button
              key={chap.id}
              type="button"
              onClick={() => jumpToChapter(idx)}
              className={`text-left px-3 py-2.5 rounded-xl border text-xs transition-colors ${
                isCurrent
                  ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-sky-300 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <p className="truncate">{chap.title}</p>
              <p className="mt-0.5 text-[10px] font-mono opacity-75">
                {formatClock(chap.startSec)}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ChapterAnimatedWidget({
  chapterId,
  chapterElapsed,
  onGetStarted,
}: {
  chapterId: string;
  chapterElapsed: number;
  onGetStarted: () => void;
}) {
  const step = Math.floor(chapterElapsed / 3.5);

  if (chapterId === 'intro') {
    return (
      <div className="rounded-2xl border border-white/15 bg-slate-900/95 p-5 space-y-4 shadow-xl">
        <div className="flex items-center justify-between text-xs text-slate-400 border-b border-white/10 pb-3">
          <span>Unified Financial Snapshot</span>
          <span className="font-mono text-sky-300">INR Workspace</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <motion.div
            animate={{ y: step % 2 === 0 ? 0 : -3 }}
            transition={{ duration: 0.4 }}
            className="rounded-xl bg-white/[0.05] border border-white/10 p-3.5"
          >
            <p className="text-[11px] text-slate-400">Daily Expenses</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-300">₹7,500</p>
            <p className="mt-1 text-[11px] text-slate-400">18 UPI &amp; Cash entries</p>
          </motion.div>
          <motion.div
            animate={{ y: step % 2 === 1 ? 0 : -3 }}
            transition={{ duration: 0.4 }}
            className="rounded-xl bg-white/[0.05] border border-white/10 p-3.5"
          >
            <p className="text-[11px] text-slate-400">Active Subscriptions</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-300">₹6,415</p>
            <p className="mt-1 text-[11px] text-slate-400">5 upcoming renewals</p>
          </motion.div>
        </div>
        <div className="rounded-xl bg-blue-600/20 border border-blue-400/30 p-3.5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-white">Telegram + Google Calendar</p>
            <p className="text-[11px] text-sky-200">Synced automatically every 15s</p>
          </div>
          <Send className="w-5 h-5 text-sky-300" />
        </div>
      </div>
    );
  }

  if (chapterId === 'expenses') {
    const receipts = [
      { name: 'Chai & Snacks', cat: 'Food & Dining', pay: 'UPI', amt: '₹40' },
      { name: 'Movie Ticket', cat: 'Entertainment', pay: 'UPI', amt: '₹500' },
      { name: 'Metro Pass', cat: 'Transport', pay: 'Card', amt: '₹300' },
    ];
    const active = receipts[step % receipts.length];
    return (
      <div className="rounded-2xl border border-white/15 bg-slate-900/95 p-5 space-y-4 shadow-xl">
        <div className="flex flex-wrap gap-2">
          {['Chai ₹20', 'Auto ₹50', 'Lunch ₹120', 'Groceries ₹200'].map((preset, i) => (
            <span
              key={preset}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                step % 4 === i
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : 'bg-white/[0.04] border-white/10 text-slate-300'
              }`}
            >
              {preset}
            </span>
          ))}
        </div>
        {/* Animated Mini ATM Receipt */}
        <div className="rounded-xl bg-slate-950 border border-white/10 p-3.5">
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <span className="text-[11px] font-mono text-emerald-300">ATM RECEIPT DISPENSED</span>
            <span className="text-[10px] font-mono text-slate-400">PNG · SHARE</span>
          </div>
          <motion.div
            key={active.name}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="mt-3 rounded-lg bg-slate-100 text-slate-900 p-3.5 font-mono text-xs space-y-1.5 shadow-inner"
          >
            <div className="flex justify-between font-bold border-b border-dashed border-slate-300 pb-1">
              <span>YAADRAKHO RECEIPT</span>
              <span>{active.amt}</span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-500">Item</span>
              <span className="font-semibold">{active.name}</span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-500">Category</span>
              <span>{active.cat}</span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-500">Payment</span>
              <span>{active.pay} · Recorded</span>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  if (chapterId === 'safe-to-spend') {
    const pct = step % 2 === 0 ? 64 : 78;
    return (
      <div className="rounded-2xl border border-white/15 bg-slate-900/95 p-5 space-y-4 shadow-xl">
        <div className="flex items-center justify-between text-xs font-mono text-sky-300">
          <span>SAFE-TO-SPEND CALCULATOR</span>
          <span>Live Ledger</span>
        </div>
        <div className="space-y-2.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">Monthly Budget</span>
            <span className="font-mono font-semibold text-white">₹15,000</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">− Recorded Expenses</span>
            <span className="font-mono font-semibold text-amber-300">₹6,200</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">− Reserved Upcoming Bills</span>
            <span className="font-mono font-semibold text-sky-300">₹3,800</span>
          </div>
          <div className="pt-2.5 border-t border-white/10 flex justify-between items-center">
            <span className="font-semibold text-emerald-300">Safe to Spend Now</span>
            <span className="text-lg font-bold font-mono text-emerald-300">₹5,000</span>
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px] text-slate-300">
            <span>Budget Utilization</span>
            <span className="font-mono">{pct}% used · ₹357/day limit</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
            <motion.div
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.6 }}
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 to-amber-400"
            />
          </div>
        </div>
      </div>
    );
  }

  if (chapterId === 'affordability') {
    const isSafe = step % 2 === 0;
    return (
      <div className="rounded-2xl border border-white/15 bg-slate-900/95 p-5 space-y-4 shadow-xl">
        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Can I Afford It?</span>
            <span className="text-[11px] font-mono text-slate-400">Rule-Based</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-slate-950 px-3 py-2 text-xs">
            <span className="text-slate-300">{isSafe ? 'Wireless Earbuds' : 'Gaming Monitor'}</span>
            <span className="font-mono font-bold text-white">{isSafe ? '₹2,499' : '₹14,500'}</span>
          </div>
          <div
            className={`rounded-lg px-3 py-2.5 border text-xs flex items-center justify-between ${
              isSafe
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
            }`}
          >
            <span className="font-semibold">
              {isSafe ? 'Safe to Buy · ₹2,501 buffer left' : 'Over Budget · ₹9,500 shortfall'}
            </span>
          </div>
        </div>
        <div className="rounded-xl bg-indigo-500/15 border border-indigo-400/30 p-3.5 text-xs space-y-1">
          <p className="text-[11px] font-mono text-indigo-300">SMART ASSISTANT Q&amp;A</p>
          <p className="text-slate-200">
            “Food &amp; Dining is your top category this month at ₹4,200 (28% of budget).”
          </p>
        </div>
      </div>
    );
  }

  if (chapterId === 'subscriptions') {
    const plans = [
      { name: 'Spotify Individual', amt: '₹119/mo', due: '3 days · Google Cal Synced' },
      { name: 'Netflix Standard', amt: '₹649/mo', due: '6 days · 7d + 1d alerts' },
      { name: 'Amazon Prime', amt: '₹1,499/yr', due: '42 days · Yearly plan' },
    ];
    return (
      <div className="rounded-2xl border border-white/15 bg-slate-900/95 p-5 space-y-3 shadow-xl">
        <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-white/10">
          <span className="flex items-center gap-1.5 text-amber-300 font-semibold">
            <CalendarDays className="w-4 h-4" />
            Upcoming Renewals &amp; Calendar
          </span>
          <span className="font-mono">Auto-Sync</span>
        </div>
        {plans.map((p, idx) => (
          <motion.div
            key={p.name}
            animate={{ x: step % 3 === idx ? 4 : 0 }}
            transition={{ duration: 0.25 }}
            className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
              step % 3 === idx
                ? 'bg-amber-500/15 border-amber-400/40'
                : 'bg-white/[0.04] border-white/10'
            }`}
          >
            <div>
              <p className="text-xs font-bold text-white">{p.name}</p>
              <p className="text-[11px] text-slate-400">{p.due}</p>
            </div>
            <span className="font-mono text-xs font-bold text-amber-300">{p.amt}</span>
          </motion.div>
        ))}
        <div className="pt-1 flex items-center justify-between text-[11px] text-emerald-300">
          <span className="flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5" />
            Multi-offset reminders active (30d, 7d, 1d, 0d)
          </span>
        </div>
      </div>
    );
  }

  if (chapterId === 'telegram') {
    const showReply = step % 2 === 1;
    return (
      <div className="rounded-2xl border border-white/15 bg-slate-900/95 overflow-hidden shadow-xl">
        <div className="px-4 py-3 bg-slate-950 border-b border-white/10 flex items-center justify-between">
          <span className="text-xs font-bold text-white flex items-center gap-2">
            <Send className="w-3.5 h-3.5 text-[#229ED9]" />
            @yaadrakho_web_bot
          </span>
          <span className="text-[10px] font-mono text-sky-300">35+ Commands</span>
        </div>
        <div className="p-4 space-y-3 text-xs">
          <div className="flex justify-end">
            <span className="rounded-xl rounded-tr-sm bg-blue-600 px-3 py-1.5 font-mono text-white">
              {showReply ? '/canibuy 1500 shoes' : '250 pizza'}
            </span>
          </div>
          <motion.div
            key={showReply ? 'canibuy' : 'quick'}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl rounded-tl-sm bg-slate-800 border border-white/10 p-3 font-mono text-[11px] text-slate-200 space-y-1.5"
          >
            {showReply ? (
              <>
                <p className="text-emerald-300 font-bold">Safe to Buy (Buffer: ₹3,500)</p>
                <p>Remaining Budget: ₹5,000 · Reserved: ₹0</p>
              </>
            ) : (
              <>
                <p className="text-sky-300 font-bold">Quick Text Detected: Pizza · ₹250</p>
                <p>Category: Food &amp; Dining · Payment: UPI</p>
              </>
            )}
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <span className="text-center py-1 rounded bg-slate-700/80 text-sky-200">Confirm Save</span>
              <span className="text-center py-1 rounded bg-slate-700/80 text-slate-300">Change Category</span>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  if (chapterId === 'interactive') {
    return (
      <div className="rounded-2xl border border-white/15 bg-slate-900/95 p-5 space-y-4 shadow-xl">
        {/* Animated Floating Category Bubbles Preview */}
        <div className="relative h-36 rounded-xl bg-slate-950 border border-white/10 overflow-hidden flex items-center justify-around px-3">
          {[
            { label: 'Food ₹5k', size: 'w-20 h-20', bg: 'from-orange-400/80 to-amber-500/80', dy: step % 2 === 0 ? -6 : 6 },
            { label: 'Shop ₹3.5k', size: 'w-16 h-16', bg: 'from-violet-500/80 to-fuchsia-500/80', dy: step % 2 === 0 ? 6 : -6 },
            { label: 'Travel ₹2k', size: 'w-14 h-14', bg: 'from-sky-400/80 to-blue-600/80', dy: step % 2 === 0 ? -4 : 5 },
          ].map((b) => (
            <motion.div
              key={b.label}
              animate={{ y: b.dy }}
              transition={{ duration: 1.2, ease: 'easeInOut' }}
              className={`${b.size} rounded-full bg-gradient-to-br ${b.bg} border border-white/30 flex items-center justify-center text-[10px] font-bold text-white text-center p-1 shadow-lg`}
            >
              {b.label}
            </motion.div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/30 p-3">
            <p className="text-[10px] font-mono text-emerald-300">CASH COUNTER</p>
            <p className="mt-1 font-bold font-mono text-white">₹25,000 Counted</p>
          </div>
          <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 p-3">
            <p className="text-[10px] font-mono text-amber-300">SCRATCH REWARD</p>
            <p className="mt-1 font-bold text-white">Budget Hero +100 XP</p>
          </div>
        </div>
      </div>
    );
  }

  // security / finale
  return (
    <div className="rounded-2xl border border-white/15 bg-slate-900/95 p-5 space-y-4 shadow-xl">
      <div className="grid grid-cols-2 gap-3 text-xs">
        {[
          ['Firebase Auth', 'Private per-user isolation'],
          ['PostgreSQL + Drizzle', 'Persistent across devices'],
          ['Formula-Safe CSV', 'One-click web & chat export'],
          ['Installable PWA', 'Works smoothly on mobile'],
        ].map(([title, sub]) => (
          <div key={title} className="rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-1">
            <p className="font-semibold text-white flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              {title}
            </p>
            <p className="text-[11px] text-slate-400">{sub}</p>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onGetStarted}
        className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
      >
        <ShieldCheck className="w-4 h-4" />
        Create Your Free YaadRakho Account
      </button>
    </div>
  );
}
