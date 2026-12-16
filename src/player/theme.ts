import type { AccentColor } from '../schema/explainer';

export interface PaletteToken {
  accent: string;
  tint: string;
  border: string;
  badgeBg: string;
  badgeText: string;
  laneBg: string;
}

export const PALETTE: Record<AccentColor, PaletteToken> = {
  orange: {
    accent: '#E85D04',
    tint: '#FFE8D6',
    border: '#F4A261',
    badgeBg: '#FFF1E6',
    badgeText: '#B84300',
    laneBg: 'rgba(232, 93, 4, 0.05)',
  },
  teal: {
    accent: '#1B8A7E',
    tint: '#D8F3EE',
    border: '#6CC5B8',
    badgeBg: '#E6F8F5',
    badgeText: '#11645B',
    laneBg: 'rgba(27, 138, 126, 0.05)',
  },
  blue: {
    accent: '#2B6CB0',
    tint: '#DCEBFF',
    border: '#7AB0F5',
    badgeBg: '#EBF3FF',
    badgeText: '#1E4E8C',
    laneBg: 'rgba(43, 108, 176, 0.05)',
  },
  purple: {
    accent: '#6D3DC4',
    tint: '#ECE2FF',
    border: '#A984EE',
    badgeBg: '#F3EDFF',
    badgeText: '#51289A',
    laneBg: 'rgba(109, 61, 196, 0.05)',
  },
  amber: {
    accent: '#C47B07',
    tint: '#FEF0C7',
    border: '#E9B949',
    badgeBg: '#FFF7DF',
    badgeText: '#8E5600',
    laneBg: 'rgba(196, 123, 7, 0.05)',
  },
  rose: {
    accent: '#C83E63',
    tint: '#FFE0E9',
    border: '#EF8AA5',
    badgeBg: '#FFF0F4',
    badgeText: '#9B2647',
    laneBg: 'rgba(200, 62, 99, 0.05)',
  },
};
