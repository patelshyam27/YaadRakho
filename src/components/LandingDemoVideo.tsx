import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BellRing,
  CalendarDays,
  Check,
  Download,
  FileSpreadsheet,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Square,
  Subtitles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { type SoundEffectName, soundManager } from '../lib/soundManager.ts';
import { YaadRakhoWordmark } from './BrandMark.tsx';

interface CommercialScene {
  id: string;
  title: string;
  beatLabel: string;
  startSec: number;
  endSec: number;
  kicker: string;
  headline: string;
  subline: string;
  narration: string;
  accentGradient: string;
  spotlightColor: string;
  entrySfx: SoundEffectName;
  midSfx?: SoundEffectName;
}

const TOTAL_DURATION_SEC = 54;

const COMMERCIAL_SCENES: CommercialScene[] = [
  {
    id: 'hook',
    title: '01 · The Problem',
    beatLabel: 'Scene 01',
    startSec: 0,
    endSec: 7.5,
    kicker: 'Mid-Month Reality Check',
    headline: 'Wait... Where Did ₹15,000 Go?',
    subline: 'Random UPI pings and silent auto-debits drain your wallet before you even notice.',
    narration: 'Fifteenth of the month, balance zero? Never again, with YaadRakho.',
    accentGradient: 'from-rose-500 via-amber-400 to-orange-400',
    spotlightColor: 'rgba(244, 63, 94, 0.22)',
    entrySfx: 'warningBeep',
    midSfx: 'cashRegister',
  },
  {
    id: 'receipt',
    title: '02 · Instant ATM',
    beatLabel: 'Scene 02',
    startSec: 7.5,
    endSec: 16,
    kicker: 'Two-Tap Expense Logging',
    headline: 'Tap Once. Print Your Live Receipt.',
    subline: 'Quick presets log Cash or UPI in seconds—with an animated ATM printer & flying rupee note.',
    narration: 'Tap twice. Print an instant receipt, and watch every rupee lock in.',
    accentGradient: 'from-emerald-400 via-teal-400 to-cyan-400',
    spotlightColor: 'rgba(16, 185, 129, 0.22)',
    entrySfx: 'atmBeep',
    midSfx: 'paperAirplane',
  },
  {
    id: 'safe',
    title: '03 · Safe-to-Spend',
    beatLabel: 'Scene 03',
    startSec: 16,
    endSec: 24.5,
    kicker: 'Before You Pay At Checkout',
    headline: 'Bills Reserved First. True Safe Limit.',
    subline: 'YaadRakho deducts upcoming subscriptions first and gives an instant Buy or Hold verdict.',
    narration: 'Reserve upcoming bills first. Check if you can afford it, before paying.',
    accentGradient: 'from-sky-400 via-blue-500 to-indigo-400',
    spotlightColor: 'rgba(56, 189, 248, 0.24)',
    entrySfx: 'coinsJingle',
    midSfx: 'successChime',
  },
  {
    id: 'calendar',
    title: '04 · Google Calendar',
    beatLabel: 'Scene 04',
    startSec: 24.5,
    endSec: 33,
    kicker: 'Automatic Calendar Sync',
    headline: 'Zero Surprise Auto-Debits. Ever.',
    subline: 'Every Netflix, Spotify, and Prime renewal saves straight to Google Calendar with 7d & 1d alerts.',
    narration: 'Every subscription saves straight to Google Calendar. Zero surprise auto-debits.',
    accentGradient: 'from-amber-400 via-orange-400 to-yellow-300',
    spotlightColor: 'rgba(245, 158, 11, 0.22)',
    entrySfx: 'subscriptionBell',
    midSfx: 'bellRing',
  },
  {
    id: 'telegram',
    title: '05 · Telegram Bot',
    beatLabel: 'Scene 05',
    startSec: 33,
    endSec: 41.5,
    kicker: 'Two-Way Chat Automation',
    headline: 'Track Straight From Telegram.',
    subline: 'Text "250 pizza", run /canibuy, check renewals, or export CSV without opening the website.',
    narration: "Don't even open the app. Log expenses, and export reports inside Telegram.",
    accentGradient: 'from-cyan-400 via-sky-400 to-blue-500',
    spotlightColor: 'rgba(34, 158, 217, 0.26)',
    entrySfx: 'softPop',
    midSfx: 'coinDrop',
  },
  {
    id: 'playground',
    title: '06 · Live Visuals',
    beatLabel: 'Scene 06',
    startSec: 41.5,
    endSec: 48.5,
    kicker: 'Built To Be Fun Daily',
    headline: 'Spin Cash. Pop Bubbles. Win Streaks.',
    subline: 'Physics category bubbles, digital cash counter, and golden scratch-card milestones.',
    narration: 'Count income, explore interactive spending bubbles, and unlock golden rewards.',
    accentGradient: 'from-fuchsia-400 via-pink-400 to-amber-300',
    spotlightColor: 'rgba(217, 70, 239, 0.22)',
    entrySfx: 'cashCount',
    midSfx: 'achievement',
  },
  {
    id: 'finale',
    title: '07 · Start Free',
    beatLabel: 'Finale',
    startSec: 48.5,
    endSec: 54,
    kicker: 'Live Now · Google Search Indexed',
    headline: 'Own Every Rupee Before It Goes.',
    subline: '100% Free INR Workspace · Google Calendar Sync · Telegram @yaadrakho_web_bot',
    narration: 'YaadRakho. Know before you spend. Start free today.',
    accentGradient: 'from-blue-400 via-cyan-300 to-emerald-400',
    spotlightColor: 'rgba(37, 99, 235, 0.28)',
    entrySfx: 'celebration',
  },
];

const MALE_VOICE_HINT =
  /\b(prabhat|rishi|guy|ryan|andrew|brian|christopher|eric|steffan|daniel|alex|aaron|oliver|thomas|george|arthur|liam|conor|sam|mark|david|male|man)\b/i;
const FEMALE_VOICE_HINT =
  /\b(zira|heera|neerja|aria|jenny|sara|emma|libby|sonia|samantha|victoria|karen|moira|tessa|fiona|veena|lekha|susan|hazel|female|woman)\b|google us english$/i;
const NATURAL_HINT = /(natural|neural|online|wavenet|studio|enhanced|premium)/i;

function scoreMaleHumanVoice(voice: SpeechSynthesisVoice): number {
  if (!voice.lang.toLowerCase().startsWith('en')) return -500;
  let score = 0;
  const name = voice.name;
  if (NATURAL_HINT.test(name)) score += 100;
  if (MALE_VOICE_HINT.test(name)) score += 90;
  if (FEMALE_VOICE_HINT.test(name)) score -= 220;
  if (/en-IN/i.test(voice.lang)) score += 28;
  else if (/en-GB/i.test(voice.lang)) score += 20;
  else if (/en-US/i.test(voice.lang)) score += 14;
  if (/google uk english male/i.test(name)) score += 85;
  if (/prabhat|rishi|andrew|guy|ryan|brian|daniel/i.test(name)) score += 35;
  return score;
}

function getRankedMaleVoices(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const sorted = [...english].sort((a, b) => scoreMaleHumanVoice(b) - scoreMaleHumanVoice(a));
  const nonFemale = sorted.filter((v) => !FEMALE_VOICE_HINT.test(v.name));
  return nonFemale.length > 0 ? nonFemale : sorted;
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.min(TOTAL_DURATION_SEC, Math.floor(sec)));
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
  const [playbackRate, setPlaybackRate] = useState<0.85 | 1 | 1.15>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Voiceover & human studio controls
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('auto');
  const [voiceStudioOpen, setVoiceStudioOpen] = useState(false);
  const [customAudioUrl, setCustomAudioUrl] = useState<string | null>(null);
  const [customAudioLabel, setCustomAudioLabel] = useState<string>('');
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [micError, setMicError] = useState<string>('');

  const customAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const lastEnteredSceneRef = useRef<string | null>(null);
  const lastMidSfxSceneRef = useRef<string | null>(null);

  const sceneIndex = useMemo(() => {
    const idx = COMMERCIAL_SCENES.findIndex(
      (s) => currentSec >= s.startSec && currentSec < s.endSec,
    );
    return idx >= 0 ? idx : COMMERCIAL_SCENES.length - 1;
  }, [currentSec]);

  const activeScene = COMMERCIAL_SCENES[sceneIndex];
  const sceneDuration = activeScene.endSec - activeScene.startSec;
  const sceneElapsed = Math.max(0, currentSec - activeScene.startSec);
  const sceneProgress = Math.min(1, sceneElapsed / sceneDuration);

  // Load ranked male human browser voices + check optional bundled human track
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const refreshVoices = () => {
      const list = getRankedMaleVoices(window.speechSynthesis.getVoices());
      setAvailableVoices(list);
    };
    refreshVoices();
    window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', refreshVoices);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/yaadrakho-voiceover.mp3', { method: 'HEAD' })
      .then((res) => {
        if (!active || !res.ok) return;
        const ct = res.headers.get('content-type') || '';
        if (ct.startsWith('audio/')) {
          setCustomAudioUrl('/yaadrakho-voiceover.mp3');
          setCustomAudioLabel('Studio Human Voiceover');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakScene = useCallback(
    (scene: CommercialScene, rate: number) => {
      if (
        muted ||
        customAudioUrl ||
        isRecordingVoice ||
        typeof window === 'undefined' ||
        !('speechSynthesis' in window)
      ) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const voices = availableVoices.length
          ? availableVoices
          : getRankedMaleVoices(window.speechSynthesis.getVoices());
        const chosen =
          (selectedVoiceUri !== 'auto'
            ? voices.find((v) => v.voiceURI === selectedVoiceUri)
            : null) ||
          voices[0] ||
          null;

        // Break into natural sentence clauses so human breath pauses feel authentic
        const clauses = scene.narration
          .split(/(?<=[.!?])\s+/)
          .map((c) => c.trim())
          .filter(Boolean);

        clauses.forEach((clause) => {
          const utter = new SpeechSynthesisUtterance(clause);
          if (chosen) {
            utter.voice = chosen;
            utter.lang = chosen.lang;
          } else {
            utter.lang = 'en-IN';
          }
          // Calm, unhurried male baritone pacing (0.84 base cadence instead of fast AI rush)
          utter.rate = Math.max(0.68, Math.min(1.25, rate * 0.84));
          utter.pitch = 0.86;
          window.speechSynthesis.speak(utter);
        });
      } catch {
        // Lower-third captions always remain visible if TTS is restricted
      }
    },
    [muted, customAudioUrl, isRecordingVoice, availableVoices, selectedVoiceUri],
  );

  // Sync optional custom recorded / uploaded human audio track
  useEffect(() => {
    const audio = customAudioRef.current;
    if (!audio || !customAudioUrl) return;
    audio.muted = muted;
    audio.playbackRate = playbackRate;
    if (isPlaying) {
      if (Math.abs(audio.currentTime - currentSec) > 0.45) {
        audio.currentTime = currentSec;
      }
      void audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [isPlaying, muted, playbackRate, customAudioUrl, currentSec]);

  // Smooth ~30fps requestAnimationFrame timeline loop
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let prevTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - prevTs) / 1000);
      prevTs = now;
      let hitEnd = false;
      setCurrentSec((prev) => {
        const next = prev + dt * playbackRate;
        if (next >= TOTAL_DURATION_SEC) {
          hitEnd = true;
          return TOTAL_DURATION_SEC;
        }
        return next;
      });
      if (hitEnd) {
        setIsPlaying(false);
        stopSpeech();
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, playbackRate, stopSpeech]);

  // Trigger voiceover & commercial SFX cleanly on cuts and mid-beats
  useEffect(() => {
    if (!isPlaying) return;
    if (lastEnteredSceneRef.current !== activeScene.id) {
      lastEnteredSceneRef.current = activeScene.id;
      if (!muted && !isRecordingVoice) {
        soundManager.play(activeScene.entrySfx, { force: true, volumeOverride: 0.19 });
      }
      speakScene(activeScene, playbackRate);
    }
    if (
      activeScene.midSfx &&
      sceneProgress >= 0.5 &&
      lastMidSfxSceneRef.current !== activeScene.id
    ) {
      lastMidSfxSceneRef.current = activeScene.id;
      if (!muted && !isRecordingVoice) {
        soundManager.play(activeScene.midSfx, { force: true, volumeOverride: 0.17 });
      }
    }
  }, [isPlaying, activeScene, sceneProgress, muted, isRecordingVoice, playbackRate, speakScene]);

  useEffect(() => {
    if (!isPlaying || muted || customAudioUrl || isRecordingVoice) {
      stopSpeech();
      if (!isPlaying) {
        lastEnteredSceneRef.current = null;
        lastMidSfxSceneRef.current = null;
      }
    }
  }, [isPlaying, muted, customAudioUrl, isRecordingVoice, stopSpeech]);

  useEffect(() => {
    return () => {
      stopSpeech();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, [stopSpeech]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const handleTogglePlay = () => {
    soundManager.unlockOnUserGesture();
    if (currentSec >= TOTAL_DURATION_SEC) {
      setCurrentSec(0);
      lastEnteredSceneRef.current = null;
      lastMidSfxSceneRef.current = null;
      if (customAudioRef.current) customAudioRef.current.currentTime = 0;
      setHasStarted(true);
      setIsPlaying(true);
      return;
    }
    setHasStarted(true);
    setIsPlaying((prev) => !prev);
  };

  const jumpToScene = (idx: number) => {
    soundManager.unlockOnUserGesture();
    const target = COMMERCIAL_SCENES[Math.max(0, Math.min(COMMERCIAL_SCENES.length - 1, idx))];
    lastEnteredSceneRef.current = null;
    lastMidSfxSceneRef.current = null;
    setCurrentSec(target.startSec);
    if (customAudioRef.current) customAudioRef.current.currentTime = target.startSec;
    setHasStarted(true);
    setIsPlaying(true);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    lastEnteredSceneRef.current = null;
    lastMidSfxSceneRef.current = null;
    setCurrentSec(val);
    if (customAudioRef.current) customAudioRef.current.currentTime = val;
    if (isPlaying) {
      const targetScene =
        COMMERCIAL_SCENES.find((s) => val >= s.startSec && val < s.endSec) ??
        COMMERCIAL_SCENES[0];
      lastEnteredSceneRef.current = targetScene.id;
      speakScene(targetScene, playbackRate);
    }
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      if (next) {
        stopSpeech();
      } else if (isPlaying) {
        lastEnteredSceneRef.current = activeScene.id;
        speakScene(activeScene, playbackRate);
      }
      return next;
    });
  };

  const cycleSpeed = () => {
    const next: 0.85 | 1 | 1.15 =
      playbackRate === 1 ? 0.85 : playbackRate === 0.85 ? 1.15 : 1;
    setPlaybackRate(next);
    if (isPlaying && !muted) {
      speakScene(activeScene, next);
    }
  };

  const startVoiceRecording = async () => {
    setMicError('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      stopSpeech();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setCustomAudioUrl((prev) => {
          if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
          return url;
        });
        setCustomAudioLabel('My Recorded Voiceover');
        setIsRecordingVoice(false);
        setIsPlaying(false);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingVoice(true);
      setCurrentSec(0);
      lastEnteredSceneRef.current = null;
      lastMidSfxSceneRef.current = null;
      setHasStarted(true);
      setIsPlaying(true);
    } catch {
      setMicError('Microphone permission denied. Allow mic access or upload an MP3/WAV file.');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleUploadVoiceFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setCustomAudioUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return url;
    });
    setCustomAudioLabel(file.name);
    setMicError('');
    setCurrentSec(0);
    setHasStarted(true);
    setIsPlaying(true);
  };

  const clearCustomAudio = () => {
    if (customAudioRef.current) customAudioRef.current.pause();
    setCustomAudioUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
    setCustomAudioLabel('');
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
      // Ignore if fullscreen is blocked by sandbox
    }
  };

  const progressPct = Math.min(100, (currentSec / TOTAL_DURATION_SEC) * 100);

  return (
    <div className="space-y-4">
      <div
        ref={containerRef}
        className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#050811] text-white shadow-2xl select-none"
      >
        {/* Minimal Broadcast Frame Header */}
        <div className="px-4 sm:px-6 py-3 border-b border-white/10 bg-[#04060D] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-xs text-slate-300 min-w-0">
            <span className="font-semibold text-white whitespace-nowrap">YaadRakho Commercial</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-sky-300 truncate">{activeScene.kicker}</span>
          </div>
          <div className="flex items-center gap-2.5 text-xs font-mono tabular-nums text-slate-300 shrink-0">
            <span>{activeScene.beatLabel}</span>
            <span aria-hidden="true" className="text-slate-600">/</span>
            <span>{formatClock(currentSec)} / {formatClock(TOTAL_DURATION_SEC)}</span>
          </div>
        </div>

        {/* 16:9 Broadcast Motion Stage */}
        <div className="relative min-h-[430px] sm:min-h-[490px] lg:aspect-video w-full overflow-hidden flex flex-col justify-between p-5 sm:p-8 lg:p-10">
          {/* Dynamic Camera Spotlight Backdrop */}
          <div
            className="pointer-events-none absolute inset-0 transition-all duration-700"
            style={{
              background: `radial-gradient(circle at 72% 38%, ${activeScene.spotlightColor}, transparent 54%), radial-gradient(circle at 18% 82%, rgba(37, 99, 235, 0.16), transparent 48%), linear-gradient(180deg, #060913 0%, #090F1E 100%)`,
            }}
          />
          {/* Subtle Architectural Grid */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
              backgroundSize: '42px 42px',
            }}
          />

          {/* Main Broadcast Choreography */}
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center flex-1">
            {/* Left: Kinetic Ad Copy */}
            <div className="lg:col-span-5 space-y-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeScene.id}
                  initial={{ opacity: 0, x: -24, scale: 0.98 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 18, scale: 0.98 }}
                  transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    style={{ originX: 0 }}
                    className={`h-1.5 w-20 rounded-full bg-gradient-to-r ${activeScene.accentGradient}`}
                  />
                  <h3 className="text-2xl sm:text-3xl lg:text-[2.35rem] font-extrabold tracking-tight leading-[1.08] text-white text-balance">
                    {activeScene.headline}
                  </h3>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-md">
                    {activeScene.subline}
                  </p>

                  {/* Segmented Beat Timeline */}
                  <div className="pt-2 flex items-center gap-1.5 max-w-xs">
                    {COMMERCIAL_SCENES.map((s, idx) => {
                      const fill =
                        idx < sceneIndex ? 1 : idx > sceneIndex ? 0 : sceneProgress;
                      return (
                        <div
                          key={s.id}
                          className="h-1 flex-1 rounded-full bg-white/15 overflow-hidden"
                        >
                          <div
                            className={`h-full bg-gradient-to-r ${activeScene.accentGradient}`}
                            style={{ width: `${Math.round(fill * 100)}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Right: Cinema-Grade Motion Graphic Scene */}
            <div className="lg:col-span-7 flex items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeScene.id}
                  initial={{ opacity: 0, scale: 0.94, y: 18 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 1.03, y: -14 }}
                  transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full max-w-lg"
                >
                  <CommercialMotionStage
                    sceneId={activeScene.id}
                    progress={sceneProgress}
                    onGetStarted={onGetStarted}
                  />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Lower-Third Commercial Subtitle Bar */}
          {showCaptions && (
            <div className="relative z-10 mt-5 mx-auto max-w-2xl w-full rounded-xl bg-black/75 backdrop-blur-md border border-white/12 px-4 py-2.5 text-center">
              <p className="text-xs sm:text-sm font-medium text-slate-100 leading-relaxed">
                {activeScene.narration}
              </p>
            </div>
          )}

          {/* Crisp Broadcast Opening Slate Overlay */}
          {!hasStarted && (
            <div className="absolute inset-0 z-20 bg-[#050811]/82 backdrop-blur-[3px] flex flex-col items-center justify-center p-6 text-center gap-5">
              <div className="space-y-2 max-w-lg">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">
                  54-Second Product Commercial
                </p>
                <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white text-balance">
                  Watch How YaadRakho Stops Overspending Before It Happens
                </h3>
                <p className="text-xs sm:text-sm text-slate-300">
                  Natural calm male voiceover, live subtitles, sound cues &amp; animated product motion graphics.
                </p>
              </div>
              <button
                type="button"
                onClick={handleTogglePlay}
                className="group inline-flex items-center gap-3 px-7 py-3.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold shadow-2xl transition-transform duration-200 hover:scale-105"
                aria-label="Play 54-second YaadRakho commercial film"
              >
                <Play className="w-5 h-5 fill-current" />
                Play Ad Film (00:54)
              </button>
            </div>
          )}
        </div>

        {/* Precision Player Scrubber & Controls */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#04060D] border-t border-white/10 space-y-2.5">
          <div className="relative flex items-center h-3">
            <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden pointer-events-none">
              <div
                className={`h-full bg-gradient-to-r ${activeScene.accentGradient}`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={TOTAL_DURATION_SEC}
              step={0.1}
              value={currentSec}
              onChange={handleSeek}
              aria-label="Seek commercial timeline"
              className="absolute inset-0 w-full opacity-0 cursor-pointer"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pause' : currentSec >= TOTAL_DURATION_SEC ? 'Replay Ad' : 'Play'}
              </button>

              <button
                type="button"
                onClick={() => jumpToScene(sceneIndex - 1)}
                disabled={sceneIndex === 0}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-40 transition-colors"
                aria-label="Previous scene"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => jumpToScene(sceneIndex + 1)}
                disabled={sceneIndex === COMMERCIAL_SCENES.length - 1}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-40 transition-colors"
                aria-label="Next scene"
              >
                <SkipForward className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => jumpToScene(0)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Restart ad"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleMute}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap"
                aria-label={muted ? 'Unmute audio and voiceover' : 'Mute audio and voiceover'}
              >
                {muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                )}
                <span className="hidden sm:inline">{muted ? 'Muted' : 'Audio On'}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setVoiceStudioOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  voiceStudioOpen || customAudioUrl
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/15 text-slate-300 hover:bg-white/10'
                }`}
                title="Switch male voice or record/upload your own real voiceover"
              >
                <Mic className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {customAudioUrl ? 'Custom Voice' : 'Male Voice'}
                </span>
              </button>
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

          {customAudioUrl && (
            <audio ref={customAudioRef} src={customAudioUrl} preload="auto" />
          )}

          {/* Optional Human Voice Selector + Mic/MP3 Studio Bar */}
          {voiceStudioOpen && (
            <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="male-voice-select" className="text-slate-400 whitespace-nowrap">
                  Narrator:
                </label>
                <select
                  id="male-voice-select"
                  value={selectedVoiceUri}
                  disabled={Boolean(customAudioUrl)}
                  onChange={(e) => {
                    setSelectedVoiceUri(e.target.value);
                    lastEnteredSceneRef.current = null;
                  }}
                  className="max-w-[230px] rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400 disabled:opacity-50"
                >
                  <option value="auto">Auto Best Male Voice (Slow &amp; Natural)</option>
                  {availableVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isRecordingVoice ? (
                  <button
                    type="button"
                    onClick={() => void startVoiceRecording()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors whitespace-nowrap"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    Record My Voice
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopVoiceRecording}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition-colors whitespace-nowrap"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Stop Recording ({formatClock(currentSec)})
                  </button>
                )}

                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 hover:bg-white/10 text-slate-200 cursor-pointer transition-colors whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload MP3/WAV</span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={handleUploadVoiceFile}
                    className="hidden"
                  />
                </label>

                {customAudioUrl && (
                  <>
                    {customAudioUrl.startsWith('blob:') && (
                      <a
                        href={customAudioUrl}
                        download="yaadrakho-voiceover.webm"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-500/40 text-sky-200 hover:bg-sky-500/15 transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Save Audio
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={clearCustomAudio}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15 transition-colors whitespace-nowrap"
                      title={`Remove ${customAudioLabel}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear
                    </button>
                  </>
                )}
              </div>

              {micError && (
                <p className="w-full text-[11px] text-rose-300">{micError}</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 7-Beat Interactive Scene Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {COMMERCIAL_SCENES.map((scene, idx) => {
          const isCurrent = idx === sceneIndex;
          return (
            <button
              key={scene.id}
              type="button"
              onClick={() => jumpToScene(idx)}
              className={`text-left px-3 py-2.5 rounded-xl border text-xs transition-colors ${
                isCurrent
                  ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-sky-300 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <p className="truncate">{scene.title}</p>
              <p className="mt-0.5 text-[10px] font-mono tabular-nums opacity-75">
                {formatClock(scene.startSec)}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CommercialMotionStage({
  sceneId,
  progress,
  onGetStarted,
}: {
  sceneId: string;
  progress: number;
  onGetStarted: () => void;
}) {
  // SCENE 1: Dramatic Wallet Drain Countdown + Shock Alerts -> Brand Shield
  if (sceneId === 'hook') {
    const drain = Math.max(0, Math.round(15000 * Math.max(0, 1 - progress * 1.35)));
    const pings = [
      { label: 'Netflix Auto-Debit', amt: '−₹649', showAt: 0.12 },
      { label: 'Food Delivery', amt: '−₹420', showAt: 0.28 },
      { label: 'Forgotten SaaS Renewal', amt: '−₹1,950', showAt: 0.45 },
    ];
    return (
      <div className="rounded-2xl border border-white/15 bg-slate-950/90 p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-400">Account Balance</p>
            <p className="text-3xl font-extrabold font-mono tabular-nums text-rose-400">
              ₹{drain.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-mono text-amber-300">DAY 15 OF 30</p>
            <p className="text-xs text-slate-400">No tracking setup</p>
          </div>
        </div>

        <div className="space-y-2">
          {pings.map((p) => {
            const visible = progress >= p.showAt;
            return (
              <motion.div
                key={p.label}
                animate={{
                  opacity: visible ? 1 : 0.2,
                  x: visible ? 0 : 18,
                }}
                transition={{ duration: 0.22 }}
                className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 flex items-center justify-between text-xs"
              >
                <span className="font-medium text-slate-200">{p.label}</span>
                <span className="font-mono font-bold tabular-nums text-rose-300">{p.amt}</span>
              </motion.div>
            );
          })}
        </div>

        <motion.div
          animate={{ opacity: progress > 0.65 ? 1 : 0.35, scale: progress > 0.65 ? 1 : 0.97 }}
          transition={{ duration: 0.25 }}
          className="rounded-xl bg-blue-600/25 border border-sky-400/40 px-4 py-3 flex items-center justify-between"
        >
          <span className="text-xs font-semibold text-sky-100">
            Switch to proactive alerts with YaadRakho
          </span>
          <ArrowRight className="w-4 h-4 text-sky-300" />
        </motion.div>
      </div>
    );
  }

  // SCENE 2: Quick Tap -> Sliding ATM Thermal Receipt + Flying SVG Paper Airplane
  if (sceneId === 'receipt') {
    const tappedIdx = Math.min(2, Math.floor(progress * 3));
    const presets = [
      { label: 'Chai ₹20', item: 'Cutting Chai', cat: 'Food', amt: '₹20' },
      { label: 'Lunch ₹120', item: 'Campus Thali', cat: 'Food', amt: '₹120' },
      { label: 'Metro ₹60', item: 'Metro Card', cat: 'Travel', amt: '₹60' },
    ];
    const current = presets[tappedIdx];
    const paperDrop = Math.min(1, Math.max(0, (progress - 0.12) / 0.55));
    const planeLaunch = Math.min(1, Math.max(0, (progress - 0.4) / 0.55));

    return (
      <div className="relative rounded-2xl border border-white/15 bg-slate-950/90 p-5 space-y-4 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Quick Tap Expense</span>
          <span className="font-mono text-emerald-300">UPI · Auto-Receipt</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {presets.map((p, i) => (
            <div
              key={p.label}
              className={`rounded-lg py-2 px-2 text-center text-xs font-semibold border transition-all ${
                tappedIdx === i
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 scale-[1.03]'
                  : 'bg-white/[0.04] border-white/10 text-slate-400'
              }`}
            >
              {p.label}
            </div>
          ))}
        </div>

        {/* Mini ATM Printer Extrusion */}
        <div className="relative rounded-xl bg-slate-900 border border-white/10 p-3.5 overflow-hidden">
          <div className="h-2.5 w-full rounded-full bg-slate-950 border border-white/15 mb-2 flex items-center justify-center">
            <div className="h-0.5 w-3/4 bg-emerald-400/60" />
          </div>
          <motion.div
            animate={{ y: -24 + paperDrop * 24, opacity: 0.35 + paperDrop * 0.65 }}
            transition={{ duration: 0.15 }}
            className="mx-auto max-w-[260px] rounded-md bg-slate-100 text-slate-900 p-3 font-mono text-[11px] space-y-1 shadow-xl"
          >
            <div className="flex justify-between font-bold border-b border-dashed border-slate-400 pb-1">
              <span>YAADRAKHO ATM</span>
              <span>{current.amt}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Item</span>
              <span className="font-semibold">{current.item}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Method</span>
              <span>UPI · Instant Log</span>
            </div>
          </motion.div>

          {/* Flying Currency Paper Airplane */}
          <motion.div
            animate={{
              x: -30 + planeLaunch * 240,
              y: 18 - Math.sin(planeLaunch * Math.PI) * 58,
              rotate: -18 + planeLaunch * 10,
              opacity: planeLaunch > 0.05 && planeLaunch < 0.96 ? 1 : 0,
            }}
            transition={{ duration: 0.08 }}
            className="pointer-events-none absolute left-6 bottom-4 flex items-center gap-1.5"
          >
            <svg width="36" height="24" viewBox="0 0 36 24" fill="none" aria-hidden="true">
              <path
                d="M2 12L34 2L22 22L16 14L2 12Z"
                fill="#10B981"
                stroke="#A7F3D0"
                strokeWidth="1.5"
              />
              <path d="M34 2L16 14" stroke="#ECFDF5" strokeWidth="1.2" />
            </svg>
            <span className="text-[10px] font-mono font-bold text-emerald-300">
              {current.amt} Saved
            </span>
          </motion.div>
        </div>
      </div>
    );
  }

  // SCENE 3: Safe-to-Spend Gauge Sweep + Stamp Slam Verdict
  if (sceneId === 'safe') {
    const sweep = Math.min(1, progress * 1.4);
    const safeVal = Math.round(5000 * sweep);
    const stampIn = progress >= 0.48;

    return (
      <div className="rounded-2xl border border-white/15 bg-slate-950/90 p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between text-xs font-mono text-sky-300">
          <span>SAFE-TO-SPEND ENGINE</span>
          <span>Live Balance Math</span>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <p className="text-[10px] text-slate-400">Budget</p>
            <p className="mt-1 font-mono font-bold text-sm text-white">₹15,000</p>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <p className="text-[10px] text-slate-400">Bills Held</p>
            <p className="mt-1 font-mono font-bold text-sm text-amber-300">₹3,800</p>
          </div>
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 p-3">
            <p className="text-[10px] text-emerald-200">Safe Now</p>
            <p className="mt-1 font-mono font-extrabold text-sm text-emerald-300">
              ₹{safeVal.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 to-blue-500"
            style={{ width: `${Math.round(67 * sweep)}%` }}
          />
        </div>

        {/* Purchase Checkout Check */}
        <div className="rounded-xl bg-slate-900 border border-white/10 p-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-400">Checkout Test</p>
            <p className="text-sm font-bold text-white">Running Shoes · ₹2,499</p>
          </div>
          <motion.div
            animate={{
              scale: stampIn ? 1 : 1.25,
              opacity: stampIn ? 1 : 0.25,
            }}
            transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            className="px-3 py-1.5 rounded-lg border-2 border-emerald-400 bg-emerald-500/20 text-emerald-200 text-xs font-extrabold tracking-wide whitespace-nowrap"
          >
            SAFE TO BUY ✓
          </motion.div>
        </div>
      </div>
    );
  }

  // SCENE 4: Animated Monthly Calendar Grid + Google Calendar Sync Stamp
  if (sceneId === 'calendar') {
    const activeDay = Math.min(2, Math.floor(progress * 3));
    const events = [
      { day: '29 Dec', name: 'Spotify Individual', amt: '₹119/mo', badge: 'Synced to Google Cal' },
      { day: '01 Jan', name: 'Netflix Standard', amt: '₹649/mo', badge: '7d + 1d Alert Armed' },
      { day: '09 Jan', name: 'ChatGPT Plus', amt: '₹1,950/mo', badge: 'Auto-Reminder Ready' },
    ];
    return (
      <div className="rounded-2xl border border-white/15 bg-slate-950/90 p-5 space-y-3.5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <span className="flex items-center gap-2 text-xs font-bold text-amber-300">
            <CalendarDays className="w-4 h-4" />
            Google Calendar Renewal Sync
          </span>
          <span className="text-[11px] font-mono text-emerald-300">2-Way Active</span>
        </div>

        <div className="space-y-2.5">
          {events.map((ev, idx) => {
            const focused = activeDay === idx;
            return (
              <motion.div
                key={ev.name}
                animate={{ scale: focused ? 1.02 : 1, x: focused ? 4 : 0 }}
                transition={{ duration: 0.25 }}
                className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                  focused
                    ? 'bg-amber-500/15 border-amber-400/50'
                    : 'bg-white/[0.04] border-white/10'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-center shrink-0">
                    <p className="text-[10px] font-mono font-bold text-amber-300">{ev.day}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{ev.name}</p>
                    <p className="text-[11px] text-sky-300 truncate">{ev.badge}</p>
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-white shrink-0">{ev.amt}</span>
              </motion.div>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-1 text-[11px] text-slate-300">
          <span className="flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5 text-amber-300" />
            Phone &amp; Telegram notify automatically before debit
          </span>
        </div>
      </div>
    );
  }

  // SCENE 5: Fast Telegram Bot Chat Flow + CSV Drop
  if (sceneId === 'telegram') {
    const phase = progress < 0.45 ? 0 : progress < 0.78 ? 1 : 2;
    return (
      <div className="rounded-2xl border border-white/15 bg-slate-950/90 overflow-hidden shadow-2xl">
        <div className="px-4 py-3 bg-slate-900 border-b border-white/10 flex items-center justify-between">
          <span className="text-xs font-bold text-white flex items-center gap-2">
            <Send className="w-3.5 h-3.5 text-[#229ED9]" />
            @yaadrakho_web_bot
          </span>
          <span className="text-[10px] font-mono text-sky-300">35+ Commands</span>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="flex justify-end">
            <span className="rounded-xl rounded-tr-sm bg-blue-600 px-3.5 py-2 font-mono text-white">
              {phase === 0 ? '250 pizza' : phase === 1 ? '/canibuy 1500 earbuds' : '/export month'}
            </span>
          </div>

          <motion.div
            key={phase}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="rounded-xl rounded-tl-sm bg-slate-900 border border-white/10 p-3.5 font-mono text-[11px] text-slate-200 space-y-2"
          >
            {phase === 0 && (
              <>
                <p className="text-emerald-300 font-bold">Saved: Pizza · ₹250</p>
                <p className="text-slate-400">Food &amp; Dining · UPI · Budget updated</p>
              </>
            )}
            {phase === 1 && (
              <>
                <p className="text-sky-300 font-bold">Safe to Buy (Buffer: ₹3,500)</p>
                <p className="text-slate-400">Upcoming subscriptions already reserved</p>
              </>
            )}
            {phase === 2 && (
              <div className="flex items-center justify-between rounded-lg bg-emerald-500/15 border border-emerald-400/35 px-3 py-2">
                <span className="flex items-center gap-2 text-emerald-200 font-semibold">
                  <FileSpreadsheet className="w-4 h-4" />
                  YaadRakho_Report.csv
                </span>
                <span className="text-[10px] text-emerald-300">Ready</span>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    );
  }

  // SCENE 6: 3D Bubbles + Spinning Cash Counter + Diagonal Scratch Card Reveal
  if (sceneId === 'playground') {
    const counted = Math.round(25000 * Math.min(1, progress * 1.45));
    const scratchReveal = Math.min(100, Math.round(progress * 145));

    return (
      <div className="rounded-2xl border border-white/15 bg-slate-950/90 p-5 space-y-3.5 shadow-2xl">
        {/* Orbiting Category Physics Bubbles */}
        <div className="relative h-36 rounded-xl bg-slate-900 border border-white/10 overflow-hidden flex items-center justify-around px-3">
          {[
            { label: 'Food ₹5k', size: 'w-20 h-20', bg: 'from-orange-400 to-amber-500', y: Math.sin(progress * Math.PI * 3) * 8 },
            { label: 'Shop ₹3.5k', size: 'w-16 h-16', bg: 'from-fuchsia-500 to-pink-500', y: -Math.sin(progress * Math.PI * 3) * 8 },
            { label: 'OTT ₹1.9k', size: 'w-14 h-14', bg: 'from-sky-400 to-blue-600', y: Math.cos(progress * Math.PI * 3) * 7 },
          ].map((b) => (
            <div
              key={b.label}
              style={{ transform: `translateY(${b.y}px)` }}
              className={`${b.size} rounded-full bg-gradient-to-br ${b.bg} border border-white/40 flex items-center justify-center text-[10px] font-bold text-white text-center p-1 shadow-xl`}
            >
              {b.label}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 p-3">
            <p className="text-[10px] font-mono text-emerald-300">DIGITAL CASH COUNTER</p>
            <p className="mt-1 font-extrabold font-mono tabular-nums text-base text-white">
              ₹{counted.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="relative rounded-xl bg-amber-500/20 border border-amber-400/45 p-3 overflow-hidden">
            <p className="text-[10px] font-mono text-amber-300 flex items-center gap-1">
              <Award className="w-3 h-3" />
              SCRATCH REWARD
            </p>
            <p className="mt-1 font-extrabold text-sm text-white">Budget Hero Unlocked</p>
            <div
              className="pointer-events-none absolute inset-y-0 right-0 bg-gradient-to-l from-slate-700 via-slate-600 to-slate-500/90 transition-all"
              style={{ width: `${Math.max(0, 100 - scratchReveal)}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // SCENE 7: Hero Commercial End Card
  return (
    <div className="rounded-2xl border border-blue-400/35 bg-gradient-to-br from-slate-900 via-[#0C1938] to-slate-950 p-6 space-y-5 shadow-2xl text-center">
      <div className="flex justify-center">
        <YaadRakhoWordmark
          iconClassName="w-10 h-10"
          textClassName="text-2xl font-extrabold tracking-tight text-white"
        />
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-semibold text-sky-200">
          Expense Tracker · Subscription Radar · Telegram &amp; Google Calendar
        </p>
        <p className="text-xs text-slate-400">
          Search &ldquo;YaadRakho Expense&rdquo; on Google or start your free account now.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2.5 text-left text-xs">
        {[
          'Safe-to-Spend Engine',
          'Google Calendar Sync',
          'Telegram Bot @yaadrakho_web_bot',
          'Installable Mobile PWA',
        ].map((item) => (
          <div
            key={item}
            className="rounded-lg bg-white/[0.05] border border-white/10 px-3 py-2 flex items-center gap-2 text-slate-200"
          >
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">{item}</span>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onGetStarted}
        className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-lg"
      >
        <ShieldCheck className="w-4 h-4" />
        Create Your Free YaadRakho Account
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}
