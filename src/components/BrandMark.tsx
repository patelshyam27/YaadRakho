import React from 'react';

function getServiceInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'S';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * New YaadRakho geometric brand mark:
 * A faceted folded-ribbon "Y" that subtly reads as both a reminder check
 * and a forward-moving alert plane, set on a crisp deep-cobalt squircle.
 */
export function YaadRakhoLogo({ className = 'w-8 h-8' }: { className?: string }) {
  const gradId = React.useId();
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${gradId}-bg`} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E3A8A" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
        <linearGradient id={`${gradId}-wing`} x1="20" y1="10" x2="31" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#BFDBFE" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="11" fill={`url(#${gradId}-bg)`} />
      {/* Subtle geometric rim highlight */}
      <rect
        x="2.75"
        y="2.75"
        width="34.5"
        height="34.5"
        rx="10.25"
        stroke="white"
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />
      {/* Left ribbon arm of the "Y" */}
      <path
        d="M11 11.5L17.4 22.8L20.1 18L16.3 11.5H11Z"
        fill="white"
        fillOpacity="0.88"
      />
      {/* Right alert-wing arm of the "Y" / directional pulse */}
      <path
        d="M29.4 10.8L17.4 22.8V30H22.2V23.9L30.8 14.3C31.5 13.5 31.4 12.2 30.7 11.4L29.4 10.8Z"
        fill={`url(#${gradId}-wing)`}
      />
      {/* Sharp accent notch — reminder ring dot */}
      <circle cx="29.4" cy="11.6" r="2.2" fill="#38BDF8" />
    </svg>
  );
}

/**
 * Monochrome flat variant for crisp single-color contexts (e.g. subtle watermarks or print).
 */
export function YaadRakhoWordmark({
  iconClassName = 'w-8 h-8',
  textClassName = 'text-lg font-extrabold tracking-tight',
}: {
  iconClassName?: string;
  textClassName?: string;
}) {
  return (
    <span className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <YaadRakhoLogo className={iconClassName} />
      <span className={textClassName}>
        Yaad<span className="text-blue-600 dark:text-blue-400">Rakho</span>
      </span>
    </span>
  );
}

const SERVICE_COLOR_MAP: Record<string, string> = {
  netflix: 'bg-[#E50914] text-white',
  spotify: 'bg-[#1DB954] text-slate-950',
  'youtube premium': 'bg-[#FF0000] text-white',
  youtube: 'bg-[#FF0000] text-white',
  'chatgpt plus': 'bg-[#10A37F] text-white',
  chatgpt: 'bg-[#10A37F] text-white',
  'amazon prime': 'bg-[#00A8E1] text-white',
  'google one': 'bg-[#4285F4] text-white',
  'canva pro': 'bg-[#00C4CC] text-slate-950',
  canva: 'bg-[#00C4CC] text-slate-950',
  'microsoft 365': 'bg-[#D83B01] text-white',
  'jiohotstar': 'bg-[#0C2D6B] text-white',
  hotstar: 'bg-[#0C2D6B] text-white',
  'disney+ hotstar': 'bg-[#0C2D6B] text-white',
  'adobe creative cloud': 'bg-[#FF0000] text-white',
  'apple icloud+': 'bg-[#1D1D1F] text-white',
  'notion plus': 'bg-[#111827] text-white',
  'github copilot': 'bg-[#24292F] text-white',
  figma: 'bg-[#7C3AED] text-white',
  vercel: 'bg-[#09090B] text-white',
  'aws': 'bg-[#232F3E] text-amber-400',
};

const FALLBACK_COLORS = [
  'bg-blue-600 text-white',
  'bg-indigo-600 text-white',
  'bg-teal-600 text-white',
  'bg-slate-800 text-white',
  'bg-violet-600 text-white',
  'bg-cyan-700 text-white',
];

export function ServiceIcon({
  name,
  size = 'md',
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const key = name.trim().toLowerCase();
  let colorClass = SERVICE_COLOR_MAP[key];
  if (!colorClass) {
    let hash = 0;
    for (let i = 0; i < key.length; i += 1) {
      hash = (hash * 31 + key.charCodeAt(i)) % FALLBACK_COLORS.length;
    }
    colorClass = FALLBACK_COLORS[Math.abs(hash)];
  }

  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 text-[11px] rounded-lg'
      : size === 'lg'
        ? 'w-11 h-11 text-sm rounded-xl'
        : 'w-9 h-9 text-xs rounded-xl';

  return (
    <div
      className={`${sizeClass} ${colorClass} font-bold flex items-center justify-center shrink-0 select-none tracking-tight ring-1 ring-inset ring-black/10 dark:ring-white/10`}
      aria-hidden="true"
    >
      {getServiceInitials(name)}
    </div>
  );
}
