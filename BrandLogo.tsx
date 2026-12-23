import { useId } from 'react';

type BrandLogoSize = 'sm' | 'md' | 'lg';

type BrandLogoProps = {
  size?: BrandLogoSize;
  subtitle?: string;
  className?: string;
};

const sizeConfig: Record<
  BrandLogoSize,
  {
    icon: string;
    gap: string;
    mainText: string;
    subText: string;
    stackSub: boolean;
  }
> = {
  sm: {
    icon: 'w-8 h-8',
    gap: 'gap-2',
    mainText: 'text-xs leading-none tracking-tight',
    subText: 'text-[8px] leading-none tracking-[0.1em] mt-0.5',
    stackSub: true,
  },
  md: {
    icon: 'w-9 h-9',
    gap: 'gap-2.5',
    mainText: 'text-sm leading-none tracking-tight',
    subText: 'text-[9px] leading-none tracking-[0.11em] mt-1',
    stackSub: true,
  },
  lg: {
    icon: 'w-12 h-12 sm:w-14 sm:h-14',
    gap: 'gap-3.5',
    mainText: 'text-lg sm:text-xl leading-none tracking-tight',
    subText: 'text-[10px] sm:text-[11px] leading-none tracking-[0.14em] mt-1.5',
    stackSub: true,
  },
};

export function RudraLogoMark({ className = 'w-9 h-9' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const bgId = `rudra-bg-${uid}`;
  const borderId = `rudra-border-${uid}`;
  const leftId = `rudra-left-${uid}`;
  const rightId = `rudra-right-${uid}`;
  const glowId = `rudra-glow-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`${className} shrink-0 drop-shadow-[0_0_12px_rgba(99,102,241,0.35)]`}
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0b1224" />
          <stop offset="55%" stopColor="#111633" />
          <stop offset="100%" stopColor="#1b1038" />
        </linearGradient>
        <linearGradient id={borderId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="55%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
        <linearGradient id={leftId} x1="6" y1="18" x2="19" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#2563eb" />
        </linearGradient>
        <linearGradient id={rightId} x1="45" y1="18" x2="58" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c084fc" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="45%" r="50%">
          <stop offset="0%" stopColor="#6366f1" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="15"
        fill={`url(#${bgId})`}
        stroke={`url(#${borderId})`}
        strokeWidth="2.5"
      />
      <circle cx="32" cy="32" r="24" fill={`url(#${glowId})`} />

      {/* Code brackets (< >) */}
      <path
        d="M16.5 22.5L9.5 32L16.5 41.5"
        stroke={`url(#${leftId})`}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M47.5 22.5L54.5 32L47.5 41.5"
        stroke={`url(#${rightId})`}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Geometric white R monogram */}
      <path
        d="M23.5 44V20H34C38.6 20 41.5 22.6 41.5 26.8C41.5 30.1 39.6 32.5 36.4 33.4L42 44H35.5L30.8 34.4H29V44H23.5ZM29 29.7H33.2C35.1 29.7 36.2 28.6 36.2 27.1C36.2 25.5 35.1 24.5 33.2 24.5H29V29.7Z"
        fill="#FFFFFF"
      />

      {/* AI 4-point neural spark */}
      <path
        d="M46.5 10.5L47.9 14.3L51.7 15.7L47.9 17.1L46.5 20.9L45.1 17.1L41.3 15.7L45.1 14.3L46.5 10.5Z"
        fill="#FFFFFF"
      />
      <circle cx="17.5" cy="14.5" r="2" fill="#60a5fa" />
    </svg>
  );
}

export default function BrandLogo({
  size = 'md',
  subtitle = 'CREATE • GROW • EARN',
  className = '',
}: BrandLogoProps) {
  const cfg = sizeConfig[size];

  return (
    <span className={`inline-flex items-center ${cfg.gap} select-none ${className}`}>
      <RudraLogoMark className={cfg.icon} />
      <span className="flex flex-col text-left whitespace-nowrap">
        <span className={`font-extrabold ${cfg.mainText}`}>
          <span className="text-white">RUDRA </span>
          <span className="bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
            AI
          </span>
        </span>
        {cfg.stackSub && (
          <span className={`font-bold text-slate-300 ${cfg.subText}`}>
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
