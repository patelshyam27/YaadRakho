import { numberToHindiWords, paiseToHindiRupees } from './hindiNumbers.ts';

export type VoicePersonalityId =
  | 'mom'
  | 'dad'
  | 'friend'
  | 'desi'
  | 'crying'
  | 'royal'
  | 'police'
  | 'professional'
  | 'silent';

export interface VoicePersonalityMeta {
  id: VoicePersonalityId;
  emoji: string;
  label: string;
  shortDesc: string;
  rateOffset: number;
  pitchOffset: number;
}

export const VOICE_PERSONALITIES: VoicePersonalityMeta[] = [
  { id: 'friend', emoji: '😂', label: 'Best Friend', shortDesc: 'Playful buddy roasts', rateOffset: 0.05, pitchOffset: 0.1 },
  { id: 'mom', emoji: '👩', label: 'Indian Mom', shortDesc: 'Ghar ka khana vibes', rateOffset: 0.0, pitchOffset: 0.18 },
  { id: 'dad', emoji: '👨', label: 'Indian Dad', shortDesc: 'Money wisdom & humor', rateOffset: -0.06, pitchOffset: -0.14 },
  { id: 'desi', emoji: '😎', label: 'Desi Comedy', shortDesc: 'Full Bollywood swag', rateOffset: 0.08, pitchOffset: 0.06 },
  { id: 'crying', emoji: '🥲', label: 'Crying Wallet', shortDesc: 'Dramatic sad wallet', rateOffset: -0.1, pitchOffset: 0.22 },
  { id: 'royal', emoji: '👑', label: 'Royal Maharaja', shortDesc: 'Shahi khazana style', rateOffset: -0.08, pitchOffset: -0.1 },
  { id: 'police', emoji: '👮', label: 'Budget Police', shortDesc: 'Strict alert siren tone', rateOffset: 0.04, pitchOffset: -0.12 },
  { id: 'professional', emoji: '💼', label: 'Professional', shortDesc: 'Clean formal Hindi', rateOffset: 0.0, pitchOffset: 0.0 },
  { id: 'silent', emoji: '🔇', label: 'Silent Mode', shortDesc: 'Subtitles only, no audio', rateOffset: 0, pitchOffset: 0 },
];

export interface BoltaWalletPrefs {
  enabled: boolean;
  personality: VoicePersonalityId;
  voiceURI: string;
  volume: number; // 0.1 to 1
  rate: number; // 0.7 to 1.4
  pitch: number; // 0.7 to 1.4
  privacyMode: boolean; // hide spoken rupee numbers
}

const DEFAULT_PREFS: BoltaWalletPrefs = {
  enabled: true,
  personality: 'friend',
  voiceURI: '',
  volume: 0.85,
  rate: 1.0,
  pitch: 1.05,
  privacyMode: false,
};

const STORAGE_KEY = 'yaadrakho_bolta_wallet_v1';

export interface SubtitleState {
  text: string;
  personality: VoicePersonalityId;
  hasLocalHindiVoice: boolean;
  isSpeaking: boolean;
}

type StateListener = (state: SubtitleState | null) => void;

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function isSensitiveCategory(category: string, title: string): boolean {
  const s = `${category} ${title}`.toLowerCase();
  return /health|medic|doctor|hospital|pharmacy|medicine|emergency|ambulance|education|school|college|tuition|exam|fees|charity|donation/.test(s);
}

function expenseBucket(category: string, title: string, amountPaise: number): string {
  const s = `${category} ${title}`.toLowerCase();
  if (amountPaise >= 200_000) return 'large';
  if (/movie|cinema|film|pvr|inox|netflix|theatre|show/.test(s)) return 'movie';
  if (/tea|chai|coffee|cafe|starbucks|canteen/.test(s)) return 'tea';
  if (/petrol|diesel|fuel|gas|bike|car|auto|uber|ola|metro|bus|transport/.test(s)) return 'petrol';
  if (/shop|amazon|flipkart|myntra|clothes|shoes|mall|order/.test(s)) return 'shopping';
  if (/food|pizza|burger|dinner|lunch|breakfast|zomato|swiggy|restaurant|snack|biryani/.test(s)) return 'food';
  return 'general';
}

class VoiceReactionManager {
  private prefs: BoltaWalletPrefs = { ...DEFAULT_PREFS };
  private voices: SpeechSynthesisVoice[] = [];
  private listeners = new Set<StateListener>();
  private currentSubtitle: SubtitleState | null = null;
  private hideTimer: number | null = null;
  private speakTimer: number | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private lastSpokenAt = 0;
  private initialized = false;

  constructor() {
    this.prefs = this.loadPrefs();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.refreshVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        this.refreshVoices();
      });
    }
  }

  public init(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.refreshVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const unlock = () => {
        this.refreshVoices();
        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
        } catch {
          // ignore
        }
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      };
      window.addEventListener('pointerdown', unlock, { passive: true, once: true });
      window.addEventListener('keydown', unlock, { passive: true, once: true });
    }
  }

  public loadPrefs(): BoltaWalletPrefs {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_PREFS };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const parsed = JSON.parse(raw) as Partial<BoltaWalletPrefs>;
      return {
        ...DEFAULT_PREFS,
        ...parsed,
        volume: typeof parsed.volume === 'number' ? Math.max(0.1, Math.min(1, parsed.volume)) : DEFAULT_PREFS.volume,
        rate: typeof parsed.rate === 'number' ? Math.max(0.7, Math.min(1.4, parsed.rate)) : DEFAULT_PREFS.rate,
        pitch: typeof parsed.pitch === 'number' ? Math.max(0.7, Math.min(1.4, parsed.pitch)) : DEFAULT_PREFS.pitch,
      };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  public getPrefs(): BoltaWalletPrefs {
    return { ...this.prefs };
  }

  public updatePrefs(patch: Partial<BoltaWalletPrefs>): BoltaWalletPrefs {
    this.prefs = { ...this.prefs, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
    } catch {
      // ignore storage errors
    }
    return this.getPrefs();
  }

  public refreshVoices(): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    try {
      this.voices = window.speechSynthesis.getVoices() || [];
    } catch {
      this.voices = [];
    }
    return this.voices;
  }

  /** All free built-in Hindi voices (offline localService prioritized first, then browser Hindi voices like Google हिन्दी). */
  public getLocalHindiVoices(): SpeechSynthesisVoice[] {
    const all = this.voices.length > 0 ? this.voices : this.refreshVoices();
    const hindi = all.filter((v) => v.lang.toLowerCase().startsWith('hi'));
    return hindi.sort((a, b) => {
      if (a.localService !== b.localService) return a.localService ? -1 : 1;
      const aExact = a.lang.toLowerCase() === 'hi-in' ? 0 : 1;
      const bExact = b.lang.toLowerCase() === 'hi-in' ? 0 : 1;
      return aExact - bExact;
    });
  }

  public getAllSelectableVoices(): SpeechSynthesisVoice[] {
    const all = this.voices.length > 0 ? this.voices : this.refreshVoices();
    const hindi = this.getLocalHindiVoices();
    if (hindi.length > 0) return hindi;
    const indianEnglish = all.filter((v) => v.lang.toLowerCase() === 'en-in');
    return indianEnglish.length > 0 ? indianEnglish : all.slice(0, 12);
  }

  public hasLocalHindiVoice(): boolean {
    return this.getLocalHindiVoices().length > 0;
  }

  public getActiveVoice(): SpeechSynthesisVoice | null {
    const all = this.voices.length > 0 ? this.voices : this.refreshVoices();
    if (this.prefs.voiceURI) {
      const chosen = all.find((v) => v.voiceURI === this.prefs.voiceURI);
      if (chosen) return chosen;
    }
    const hindi = this.getLocalHindiVoices();
    if (hindi.length > 0) return hindi[0];
    const enIn = all.find((v) => v.lang.toLowerCase() === 'en-in');
    if (enIn) return enIn;
    return null;
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.currentSubtitle);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(next: SubtitleState | null): void {
    this.currentSubtitle = next;
    this.listeners.forEach((fn) => fn(next));
  }

  public stop(): void {
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    if (this.speakTimer !== null) {
      window.clearTimeout(this.speakTimer);
      this.speakTimer = null;
    }
    this.activeUtterance = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    this.emit(null);
  }

  public speakText(text: string, options?: { force?: boolean; personalityOverride?: VoicePersonalityId }): void {
    if (!text.trim()) return;
    const now = Date.now();
    if (!options?.force && now - this.lastSpokenAt < 350) return;
    this.lastSpokenAt = now;

    if (!options?.force && !this.prefs.enabled) return;

    const pId = options?.personalityOverride ?? this.prefs.personality;
    const meta = VOICE_PERSONALITIES.find((p) => p.id === pId) ?? VOICE_PERSONALITIES[0];
    const hasSpeechApi = typeof window !== 'undefined' && 'speechSynthesis' in window;
    const selectedVoice = hasSpeechApi ? this.getActiveVoice() : null;
    const hasHindi = hasSpeechApi ? this.hasLocalHindiVoice() : false;
    const canSpeak = pId !== 'silent' && hasSpeechApi;

    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    if (this.speakTimer !== null) {
      window.clearTimeout(this.speakTimer);
      this.speakTimer = null;
    }

    // Always display Hindi subtitle card
    this.emit({
      text,
      personality: pId,
      hasLocalHindiVoice: hasHindi || Boolean(selectedVoice),
      isSpeaking: canSpeak,
    });

    if (!canSpeak) {
      this.hideTimer = window.setTimeout(() => this.emit(null), 5600);
      return;
    }

    const doSpeak = () => {
      try {
        const synth = window.speechSynthesis;
        if (synth.paused) synth.resume();

        const utterance = new SpeechSynthesisUtterance(text);
        if (selectedVoice) {
          utterance.voice = selectedVoice;
          utterance.lang = selectedVoice.lang || 'hi-IN';
        } else {
          utterance.lang = 'hi-IN';
        }
        utterance.volume = Math.max(0.1, Math.min(1, this.prefs.volume));
        utterance.rate = Math.max(0.65, Math.min(1.5, this.prefs.rate + meta.rateOffset));
        utterance.pitch = Math.max(0.65, Math.min(1.5, this.prefs.pitch + meta.pitchOffset));

        // Pin on singleton so Chromium does not garbage-collect mid-speech
        this.activeUtterance = utterance;

        utterance.onstart = () => {
          this.emit({
            text,
            personality: pId,
            hasLocalHindiVoice: true,
            isSpeaking: true,
          });
        };

        utterance.onend = () => {
          if (this.activeUtterance === utterance) this.activeUtterance = null;
          if (this.hideTimer !== null) window.clearTimeout(this.hideTimer);
          this.hideTimer = window.setTimeout(() => this.emit(null), 1500);
        };

        utterance.onerror = () => {
          if (this.activeUtterance === utterance) this.activeUtterance = null;
          if (this.hideTimer !== null) window.clearTimeout(this.hideTimer);
          this.emit({
            text,
            personality: pId,
            hasLocalHindiVoice: false,
            isSpeaking: false,
          });
          this.hideTimer = window.setTimeout(() => this.emit(null), 3200);
        };

        synth.speak(utterance);

        // Safety fallback timeout in case browser never fires onend
        this.hideTimer = window.setTimeout(() => {
          this.activeUtterance = null;
          this.emit(null);
        }, 14000);
      } catch {
        this.hideTimer = window.setTimeout(() => this.emit(null), 5200);
      }
    };

    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        synth.cancel();
        // Chrome needs a brief gap after cancel() before speak() or it silently drops audio
        this.speakTimer = window.setTimeout(doSpeak, 70);
      } else {
        doSpeak();
      }
    } catch {
      doSpeak();
    }
  }

  private safeAmount(paise: number, globalPrivacy?: boolean): string {
    if (this.prefs.privacyMode || globalPrivacy) return 'कुछ रुपये';
    return paiseToHindiRupees(paise);
  }

  private firstName(fullName?: string): string {
    const raw = (fullName || '').trim().split(/\s+/)[0] || 'दोस्त';
    return raw.replace(/[^\p{L}\p{N}]/gu, '') || 'दोस्त';
  }

  public reactExpense(params: {
    userName?: string;
    title: string;
    category: string;
    amountPaise: number;
    remainingBudgetPaise: number;
    budgetConfigured: boolean;
    percentUsed: number;
    globalPrivacy?: boolean;
  }): void {
    const name = this.firstName(params.userName);
    const amt = this.safeAmount(params.amountPaise, params.globalPrivacy);
    const rem = this.safeAmount(Math.max(0, params.remainingBudgetPaise), params.globalPrivacy);
    const p = this.prefs.personality;

    // Respectful non-joke voice for medical / health / emergency / education
    if (isSensitiveCategory(params.category, params.title)) {
      const msg = params.budgetConfigured
        ? `${name}, ${params.title} के लिए ${amt} दर्ज हो गए हैं। अब बजट में ${rem} बचे हैं। अपना ख्याल रखिए!`
        : `${name}, ${params.title} के लिए ${amt} सफलतापूर्वक दर्ज कर लिए गए हैं।`;
      window.setTimeout(() => this.speakText(msg), 300);
      return;
    }

    if (p === 'professional') {
      const msg = params.budgetConfigured
        ? `आपका ${amt} का खर्च ${params.title} में सफलतापूर्वक दर्ज किया गया है। शेष बजट ${rem} है।`
        : `आपका ${amt} का खर्च ${params.title} में सफलतापूर्वक दर्ज किया गया है।`;
      window.setTimeout(() => this.speakText(msg), 300);
      return;
    }

    if (p === 'mom') {
      window.setTimeout(() => this.speakText(pick([
        `घर का खाना अच्छा नहीं लगता क्या ${name}? ${params.title} में ${amt} उड़ा दिए!`,
        `बेटा ${name}, थोड़ा हाथ रोक के खर्च करो! अब ${rem} बचे हैं।`,
        `हर बार बाहर खर्च? ${amt} ऐसे ही पानी की तरह बहा दिए!`,
      ])), 300);
      return;
    }
    if (p === 'dad') {
      window.setTimeout(() => this.speakText(pick([
        `पैसे पेड़ पर नहीं उगते ${name}, ${amt} गए! थोड़ा हिसाब से खर्च करो।`,
        `बचत भी कुछ होती है बेटा! ${params.title} में ${amt} चले गए।`,
        `हमारी उम्र में हम इतने में पूरा हफ्ता चला लेते थे!`,
      ])), 300);
      return;
    }
    if (p === 'royal') {
      window.setTimeout(() => this.speakText(pick([
        `महाराज ${name}, आपके खजाने से ${params.title} के लिए ${amt} कम हो गए हैं!`,
        `हुज़ूर, राजकोष में अब केवल ${rem} शेष बचे हैं।`,
        `शाही खर्च दर्ज हो गया! प्रजा यानी वॉलेट थोड़ा चिंतित है।`,
      ])), 300);
      return;
    }
    if (p === 'police') {
      window.setTimeout(() => this.speakText(pick([
        `सावधान ${name}! आपके बजट में ${amt} की कटौती दर्ज हुई है!`,
        `अलर्ट! ${params.title} के नाम पर ${amt} का चालान कट गया।`,
        `खर्च की रफ्तार चेक कीजिए, अब ${rem} ही बचे हैं!`,
      ])), 300);
      return;
    }
    if (p === 'crying') {
      window.setTimeout(() => this.speakText(pick([
        `मेरा भी परिवार है मालिक ${name}, ${amt} और गए! थोड़ा रहम करो।`,
        `वॉलेट रो रहा है भाई... ${params.title} में ${amt} चले गए।`,
        `अब सिर्फ ${rem} बचे हैं, मुझे चक्कर आ रहा है मालिक!`,
      ])), 300);
      return;
    }

    const bucket = expenseBucket(params.category, params.title, params.amountPaise);
    const pools: Record<string, string[]> = {
      movie: [
        `अरे ${name} भाई! ${params.title} देखने में ${amt} उड़ा दिए? अब बजट की पिक्चर बाकी है!`,
        `हीरो तो फिल्म में था, लेकिन ${amt} आपके उड़ गए!`,
        `मूवी कैसी भी हो, खर्चा तो सुपरहिट हो गया!`,
        `तीन घंटे की फिल्म और ${amt} का सदमा!`,
      ],
      food: [
        `वाह भाई वाह! पेट भर गया और वॉलेट खाली हो गया!`,
        `खाना आपने खाया ${name}, दर्द मुझे हो रहा है! ${amt} गए।`,
        `फिर से बाहर का खाना? घर में गैस कनेक्शन नहीं है क्या?`,
        `स्वाद के चक्कर में ${amt} गए, बजट थोड़ा बर्बाद!`,
        `अरे ${name}, अकेले अकेले ${params.title} खा रहा है?`,
      ],
      shopping: [
        `देखने गए थे या पूरा बाजार खरीदने ${name}? ${amt} गए!`,
        `एक और शॉपिंग? अलमारी में जगह है ना?`,
        `डिस्काउंट देखकर खुश मत हो, ${amt} फिर भी गए हैं!`,
        `अरे महाराज! ये जरूरत थी या सिर्फ मन कर रहा था?`,
        `ऑर्डर कन्फर्म और बजट कमजोर! अब ${rem} बचे हैं।`,
      ],
      petrol: [
        `पेट्रोल टंकी में गया और ${amt} जिंदगी से!`,
        `गाड़ी की टंकी फुल, वॉलेट की टंकी खाली!`,
        `गाड़ी तो चलेगी ${name}, लेकिन बजट कैसे चलेगा?`,
        `पेट्रोल भरवाया है या कंपनी में निवेश किया है?`,
      ],
      tea: [
        `चाय छोटी है, लेकिन खर्चों की लिस्ट लंबी है!`,
        `कॉफी पीकर नींद खुलेगी और बजट देखकर आंखें!`,
        `इतनी महंगी चाय कॉफी? इसमें सोना मिलाया था क्या?`,
      ],
      large: [
        `अरे ${name} भाई! आज लॉटरी लगी है क्या? ${amt}!`,
        `इतना पैसा! एक बार फिर से चेक कर लो जनाब!`,
        `मुझे पानी दो, ${amt} का खर्चा देखकर चक्कर आ गया!`,
        `रुको जरा, वॉलेट को संभलने तो दो!`,
      ],
      general: [
        `अरे ${name} भाई! ${params.title} में ${amt} खर्च कर दिए! अब ${rem} बचे हैं। थोड़ा बजट का ध्यान रखना!`,
        `वाह ${name}! ${params.title} के लिए ${amt}! वॉलेट भी बेचारा परेशान है!`,
        `जनाब, ${params.title} में ${amt} चले गए। अब बजट में ${rem} बचे हैं।`,
      ],
    };

    const list = pools[bucket] ?? pools.general;
    const line = p === 'desi'
      ? `मौज कर दी ${name} भाई! ${pick(list)}`
      : pick(list);

    window.setTimeout(() => this.speakText(line), 300);
  }

  public reactBudgetWarning(percent: number, globalPrivacy?: boolean): void {
    const pctWord = this.prefs.privacyMode || globalPrivacy ? `${Math.round(percent)}` : numberToHindiWords(Math.round(percent));
    const lines: Array<[number, string]> = [
      [150, 'भाई, बजट बनाया था या सिर्फ सजावट के लिए रखा था?'],
      [110, 'बजट की सीमा पार कर चुके हैं महाराज!'],
      [100, 'बधाई हो! आपने पूरा बजट खत्म कर दिया!'],
      [95, 'वॉलेट अपनी आखिरी सांसें गिन रहा है!'],
      [90, 'हम खतरे के बहुत करीब हैं!'],
      [80, 'ब्रेक लगाओ भाई, ब्रेक!'],
      [70, 'जनाब, खर्चे की स्पीड थोड़ी कम करो!'],
      [50, 'आधा बजट गया, अब थोड़ा संभल के!'],
      [25, 'सब बढ़िया चल रहा है बॉस!'],
      [10, 'अभी तो पार्टी शुरू हुई है!'],
    ];
    const match = lines.find(([threshold]) => percent >= threshold);
    const line = match ? match[1] : `सावधान! आपका ${pctWord} प्रतिशत बजट इस्तेमाल हो चुका है।`;
    window.setTimeout(() => this.speakText(line), 1100);
  }

  public reactSubscriptionAdd(params: {
    userName?: string;
    name: string;
    amountPaise: number;
    billingCycle: 'monthly' | 'yearly';
    globalPrivacy?: boolean;
  }): void {
    const uName = this.firstName(params.userName);
    const amt = this.safeAmount(params.amountPaise, params.globalPrivacy);
    const cycle = params.billingCycle === 'yearly' ? 'साल' : 'महीने';
    const lower = params.name.toLowerCase();

    let line = `अरे ${uName}! ${params.name} का सब्सक्रिप्शन जोड़ दिया! अब हर ${cycle} ${amt} जाएंगे।`;
    if (this.prefs.personality === 'professional') {
      line = `${params.name} का सब्सक्रिप्शन सफलतापूर्वक जुड़ गया है। राशि ${amt} प्रति ${cycle}।`;
    } else if (/spotify|music|gaana|jiosaavn/.test(lower)) {
      line = pick([
        `गाने आप सुनोगे ${uName} और रोना वॉलेट रोएगा! हर ${cycle} ${amt}।`,
        `म्यूजिक प्रीमियम हो गया, अब बजट का भी ख्याल रखना!`,
      ]);
    } else if (/netflix|prime|hotstar|sony/.test(lower)) {
      line = pick([
        `${params.name} भी ले लिया? अब पढ़ाई और काम कौन करेगा?`,
        `सीरीज खत्म हो जाएगी, लेकिन ${amt} का सब्सक्रिप्शन चलता रहेगा!`,
        `मनोरंजन अनलिमिटेड, बजट लिमिटेड!`,
      ]);
    } else if (/gym|fitness|cult/.test(lower)) {
      line = pick([
        `जिम की फीस तो भर दी ${uName}, अब जिम भी चले जाना!`,
        `बॉडी बननी चाहिए भाई, सिर्फ ${amt} का बिल नहीं!`,
        `वजन कम करना है, सिर्फ बैंक बैलेंस नहीं!`,
      ]);
    } else {
      line = pick([
        line,
        `एक और सब्सक्रिप्शन? भाई कलेक्शन बना रहे हो क्या?`,
        `बधाई हो! एक और मासिक जिम्मेदारी आ गई!`,
        `सब्सक्रिप्शन आपका, टेंशन वॉलेट की!`,
        `हर ${cycle} पैसे काटने वाला एक और दोस्त मिल गया!`,
      ]);
    }

    window.setTimeout(() => this.speakText(line), 300);
  }

  public reactSubscriptionPause(name: string): void {
    const line = this.prefs.personality === 'professional'
      ? `${name} सब्सक्रिप्शन को रोक दिया गया है।`
      : pick([
          `वाह भाई! ${name} रुक गया, वॉलेट को थोड़ी छुट्टी मिली!`,
          `${name} ट्रैकर में सो गया, लेकिन असली सर्विस भी चेक कर लेना!`,
        ]);
    this.speakText(line);
  }

  public reactSubscriptionCancel(name: string, yearlySavedPaise: number, globalPrivacy?: boolean): void {
    const saved = this.safeAmount(yearlySavedPaise, globalPrivacy);
    const line = this.prefs.personality === 'professional'
      ? `${name} रद्द कर दिया गया है। अनुमानित वार्षिक बचत ${saved} है।`
      : pick([
          `आज तो समझदारी वाला काम कर दिया! ${name} गया, साल भर में ${saved} बचे!`,
          `एक खर्चा कम, एक टेंशन कम! वॉलेट की तरफ से दिल से धन्यवाद!`,
        ]);
    this.speakText(line);
  }

  public reactRenewalReminder(userName: string | undefined, name: string, daysRemaining: number, amountPaise: number, globalPrivacy?: boolean): void {
    const uName = this.firstName(userName);
    const amt = this.safeAmount(amountPaise, globalPrivacy);
    const dayStr = daysRemaining <= 0 ? 'आज' : `${numberToHindiWords(daysRemaining)} दिन बाद`;
    this.speakText(
      `सावधान ${uName}! ${name} का सब्सक्रिप्शन ${dayStr} रिन्यू होने वाला है। ${amt} की तैयारी रखना!`,
    );
  }

  public testVoice(userName?: string): void {
    const uName = this.firstName(userName);
    this.speakText(
      `नमस्ते ${uName}! मैं हूँ बोलता वॉलेट। पैसा बोलता है, अब आपका वॉलेट भी बोलेगा!`,
      { force: true },
    );
  }

  public speakCustomLine(text: string): void {
    if (!text.trim()) return;
    this.speakText(text);
  }

  public reactAtmReceipt(amountPaise: number, globalPrivacy?: boolean): void {
    const amt = this.safeAmount(amountPaise, globalPrivacy);
    this.speakText(`लीजिए जनाब, आपके ${amt} उड़ाने की रसीद तैयार है!`);
  }

  public reactAirplaneExpense(amountPaise: number, globalPrivacy?: boolean): void {
    const amt = this.safeAmount(amountPaise, globalPrivacy);
    const line = pick([
      `और ये गए आपके ${amt} हवाई यात्रा पर!`,
      `पैसे उड़ाना कोई आपसे सीखे!`,
      `आपके पैसे विदेश यात्रा पर निकल चुके हैं!`,
      `फ्लाइट नंबर ${amt}, वॉलेट से रवाना!`,
    ]);
    this.speakText(line);
  }

  public reactCashCounter(mode: 'income' | 'expense'): void {
    const line =
      mode === 'income'
        ? 'पैसे गिन लिए हैं मालिक, अब इन्हें संभाल कर भी रखना!'
        : 'गिनती पूरी हुई! इतना खर्चा कब किया आपने?';
    this.speakText(line);
  }

  public reactBubbleCategory(category: string): void {
    const c = category.toLowerCase();
    if (c.includes('food') || c.includes('dining') || c.includes('grocer')) {
      this.speakText('खाने का गुब्बारा कुछ ज्यादा ही बड़ा नहीं हो गया है?');
    } else if (c.includes('shop')) {
      this.speakText('शॉपिंग का गुब्बारा उड़ने वाला है, थोड़ा कंट्रोल!');
    } else if (c.includes('entertain') || c.includes('movie')) {
      this.speakText('मस्ती का गुब्बारा बड़ा हो रहा है, बजट का भी ध्यान रखें!');
    } else if (c.includes('transport') || c.includes('travel') || c.includes('fuel')) {
      this.speakText('घूमने का गुब्बारा तेजी से बढ़ रहा है!');
    } else if (c.includes('sub')) {
      this.speakText('सब्सक्रिप्शन का गुब्बारा हर महीने हवा भरता रहता है!');
    } else {
      this.speakText(`${category} का गुब्बारा कुछ ज्यादा ही बड़ा नहीं हो गया है?`);
    }
  }

  public reactScratchCard(userName?: string, positive = true): void {
    const uName = this.firstName(userName);
    if (positive) {
      this.speakText(`मुबारक हो ${uName} भाई! इस महीने आपने बजट में पैसे बचा लिए! आज तो वॉलेट भी आपसे खुश है!`);
    } else {
      this.speakText(`कोई बात नहीं ${uName} भाई! अगला महीना आपका होगा!`);
    }
  }
}

export const voiceReactionManager = new VoiceReactionManager();
