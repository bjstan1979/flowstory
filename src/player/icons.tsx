import React from 'react';
import type { MetaphorIconName } from '../schema/explainer';

interface IconProps {
  name: MetaphorIconName;
  accent?: string;
  tint?: string;
  size?: number;
}

export const MetaphorIcon: React.FC<IconProps> = ({
  name,
  accent = '#E85D04',
  tint = '#FFE8D6',
  size = 28,
}) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 32 32',
    fill: 'none',
    xmlns: 'http://www.w3.org/2000/svg',
    'aria-hidden': true,
  } as const;

  switch (name) {
    case 'security-gate':
      return (
        <svg {...common}>
          <rect x="6" y="7" width="20" height="20" rx="5" fill={tint} stroke={accent} strokeWidth="2.2" />
          <path d="M11 27V14a5 5 0 0 1 10 0v13" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="16" cy="17" r="2.2" fill={accent} />
          <path d="M4 11h3M25 11h3" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'sorting-desk':
      return (
        <svg {...common}>
          <rect x="4" y="13" width="24" height="12" rx="3.5" fill={tint} stroke={accent} strokeWidth="2.2" />
          <path d="M9 13V8h6v5M17 13V6h6v7" stroke={accent} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M9 19h5M18 19h5" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'warehouse':
      return (
        <svg {...common}>
          <path d="M4 13L16 5l12 8v13H4V13Z" fill={tint} stroke={accent} strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="9" y="16" width="6" height="5" rx="1" fill="#fff" stroke={accent} strokeWidth="1.8" />
          <rect x="17" y="16" width="6" height="5" rx="1" fill="#fff" stroke={accent} strokeWidth="1.8" />
          <rect x="13" y="21" width="6" height="5" rx="1" fill={accent} />
        </svg>
      );
    case 'brain':
      return (
        <svg {...common}>
          <path
            d="M16 7a5 5 0 0 0-9.2 2.5A4.5 4.5 0 0 0 6 18a4.5 4.5 0 0 0 4.5 6.5H16V7Z"
            fill={tint}
            stroke={accent}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M16 7a5 5 0 0 1 9.2 2.5A4.5 4.5 0 0 1 26 18a4.5 4.5 0 0 1-4.5 6.5H16V7Z"
            fill={tint}
            stroke={accent}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path d="M11 14c1.2 0 2 .8 2 2M21 14c-1.2 0-2 .8-2 2" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'mailroom':
      return (
        <svg {...common}>
          <rect x="4" y="8" width="24" height="16" rx="4" fill={tint} stroke={accent} strokeWidth="2.2" />
          <path d="M5.5 10l10.5 8 10.5-8" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'filter':
      return (
        <svg {...common}>
          <path d="M5 7h22l-8.5 10v7.5l-5 2.5V17L5 7Z" fill={tint} stroke={accent} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="16" cy="11" r="1.8" fill={accent} />
        </svg>
      );
    case 'assembly-line':
      return (
        <svg {...common}>
          <rect x="4" y="18" width="24" height="6" rx="3" fill={tint} stroke={accent} strokeWidth="2.2" />
          <circle cx="9" cy="21" r="1.4" fill={accent} />
          <circle cx="16" cy="21" r="1.4" fill={accent} />
          <circle cx="23" cy="21" r="1.4" fill={accent} />
          <rect x="8" y="8" width="6" height="6" rx="1.5" fill="#fff" stroke={accent} strokeWidth="2" />
          <rect x="18" y="8" width="6" height="6" rx="1.5" fill={accent} />
        </svg>
      );
    case 'clock':
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="11" fill={tint} stroke={accent} strokeWidth="2.2" />
          <path d="M16 10v6.5l4.2 2.5" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'bell':
      return (
        <svg {...common}>
          <path
            d="M16 5a7 7 0 0 0-7 7v5.5L6.5 21h19L23 17.5V12a7 7 0 0 0-7-7Z"
            fill={tint}
            stroke={accent}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M13.5 24a2.5 2.5 0 0 0 5 0" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'megaphone':
      return (
        <svg {...common}>
          <path d="M6 14h5l12-6v16l-12-6H6a2 2 0 0 1-2-2v0a2 2 0 0 1 2-2Z" fill={tint} stroke={accent} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M10 18l2 7h3l-1.5-7" stroke={accent} strokeWidth="2" strokeLinejoin="round" />
          <path d="M26 12c1.2 1.2 1.2 6.8 0 8" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'book':
      return (
        <svg {...common}>
          <path d="M6 7h8a3 3 0 0 1 3 3v16a2.5 2.5 0 0 0-2.5-2.5H6V7Z" fill={tint} stroke={accent} strokeWidth="2.1" strokeLinejoin="round" />
          <path d="M26 7h-8a3 3 0 0 0-3 3v16a2.5 2.5 0 0 1 2.5-2.5H26V7Z" fill="#fff" stroke={accent} strokeWidth="2.1" strokeLinejoin="round" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...common}>
          <path d="M16 4l10 4v7.5c0 6.2-4.2 10.6-10 12.5-5.8-1.9-10-6.3-10-12.5V8l10-4Z" fill={tint} stroke={accent} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M12 16l2.8 2.8L20.5 13" stroke={accent} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'key':
      return (
        <svg {...common}>
          <circle cx="11" cy="16" r="5.5" fill={tint} stroke={accent} strokeWidth="2.2" />
          <circle cx="11" cy="16" r="1.8" fill={accent} />
          <path d="M16.5 16H27v4M23 16v3" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'truck':
      return (
        <svg {...common}>
          <rect x="4" y="10" width="15" height="12" rx="2.5" fill={tint} stroke={accent} strokeWidth="2.2" />
          <path d="M19 14h5l3 3.5V22h-8v-8Z" fill="#fff" stroke={accent} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="9.5" cy="23.5" r="2.5" fill={accent} />
          <circle cx="23.5" cy="23.5" r="2.5" fill={accent} />
        </svg>
      );
    case 'switchboard':
      return (
        <svg {...common}>
          <rect x="5" y="6" width="22" height="20" rx="4" fill={tint} stroke={accent} strokeWidth="2.2" />
          <path d="M10 12h12M10 20h12" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="19" cy="12" r="2.5" fill="#fff" stroke={accent} strokeWidth="2" />
          <circle cx="13" cy="20" r="2.5" fill={accent} />
        </svg>
      );
    case 'compass':
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="11" fill={tint} stroke={accent} strokeWidth="2.2" />
          <path d="M20.5 11.5l-3 6.5-6 3 3-6.5 6-3Z" fill={accent} />
          <circle cx="16" cy="16" r="1.5" fill="#fff" />
        </svg>
      );
  }
};
