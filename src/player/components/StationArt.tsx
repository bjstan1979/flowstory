import React, { memo, useId } from 'react';
import {
  AudioLines,
  Bell,
  BrainCircuit,
  Clock3,
  CodeXml,
  Compass,
  Funnel,
  KeyRound,
  Mail,
  PackageOpen,
  Play,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
import type { StationSpec } from '../../schema/explainer';
import { PALETTE } from '../theme';

const symbols = {
  warehouse: CodeXml,
  brain: BrainCircuit,
  'security-gate': ScanLine,
  'sorting-desk': PackageOpen,
  mailroom: Mail,
  filter: Funnel,
  'assembly-line': PackageOpen,
  clock: Clock3,
  bell: Bell,
  megaphone: AudioLines,
  book: Play,
  shield: ShieldCheck,
  key: KeyRound,
  truck: Truck,
  switchboard: SlidersHorizontal,
  compass: Compass,
};

// All machines share a ground plane and the same light from the upper left.
export const StationArt = memo(function StationArt({
  station,
}: {
  station: Pick<StationSpec, 'icon' | 'color'>;
}) {
  const { accent, tint, badgeText: dark } = PALETTE[station.color];
  const id = useId();
  const glaze = 'url(#' + id + ')';
  const Glyph = symbols[station.icon];
  const ink = '#223450';
  const glyph = (x: number, y: number, size: number, color = 'white') => (
    <Glyph x={x - size / 2} y={y - size / 2} size={size} color={color} strokeWidth={2.2} />
  );
  const crate = (x: number, y: number, size: number) => (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M-16 0 0-8 16 0V18L0 26-16 18Z" fill="#ed9141" />
      <path d="M0 8 16 0V18L0 26Z" fill="#b95b29" />
      <path d="M-16 0 0-8 16 0 0 8Z" fill="#ffcf7a" />
      <path d="M-10-3 6 5V13L10 11V3L-6-5Z" fill="#fff2cb" />
    </g>
  );

  function machine() {
    switch (station.icon) {
      case 'mailroom':
        return (
          <>
            <path d="M33 68 100 17 167 68V125H33Z" fill={dark} />
            <g className="fs-mail">
              <rect
                x="51"
                y="26"
                width="98"
                height="83"
                rx="8"
                fill="white"
                stroke={tint}
                strokeWidth="4"
              />
              <path d="M66 43h30M66 55h65M66 67h52" stroke={accent} strokeWidth="6" />
            </g>
            <path d="M33 65 100 99 167 65V121Q167 131 157 131H43Q33 131 33 121Z" fill={glaze} />
            <path d="M33 126 100 89 167 126" stroke={tint} strokeWidth="3" fill="none" />
            <circle cx="100" cy="94" r="13" fill="#fcad39" stroke="white" strokeWidth="3" />
          </>
        );
      case 'warehouse':
        return (
          <>
            <path d="M42 67 86 36 156 57V116L111 138 42 113Z" fill={glaze} />
            <path d="M111 81 156 57V116L111 138Z" fill={dark} />
            <path d="M39 69 76 43 111 81V138L39 113Z" fill={tint} />
            <path d="M31 66 75 35 124 19 164 59 112 85 75 46 31 75Z" fill={accent} />
            <path d="M75 35 124 19 164 59 112 80Z" fill={glaze} />
            <path d="M31 66 75 35 112 80 164 59" fill="none" stroke="white" strokeWidth="3" />
            <path d="M51 116V79L98 94V133Z" fill={ink} />
            <g transform="matrix(1 .32 0 1 51 79)">{glyph(23, 19, 28, '#93f5e3')}</g>
            {[0, 1, 2].map((n) => (
              <path key={n} d={`M${118 + n * 12} ${91 - n * 6}v19`} stroke="#91d9ff" strokeWidth="7" />
            ))}
            {crate(126, 123, 0.92)}
            {crate(148, 117, 0.68)}
          </>
        );
      case 'security-gate':
        return (
          <>
            <path d="M53 111 123 86 162 104 82 139Z" fill={ink} />
            <path d="M54 111 130 82M78 136 162 99" stroke="#77e8d4" strokeWidth="3" />
            {crate(114, 95, 0.92)}
            <path d="M45 111V31L69 21 151 48V124L131 135 115 128V66L79 54V109L61 118Z" fill={dark} />
            <path d="M45 111V31L131 58V135L115 129V72L61 54V118Z" fill={glaze} />
            <path d="M45 31 69 21 151 48 131 58Z" fill={tint} />
            <path d="M61 54 115 72V130L61 112Z" fill="#5fffd5" opacity=".34" />
            <path className="fs-scanner" d="M61 77 115 95" stroke="#8affed" strokeWidth="4" />
            <circle cx="89" cy="54" r="15" fill="white" />
            <path d="m82 53 5 6 10-11" stroke={accent} strokeWidth="4" fill="none" />
          </>
        );
      case 'sorting-desk':
        return (
          <>
            <path d="M30 58H170V120H30Z" fill={dark} />
            {['#f79939', '#29a097', '#4285d4'].map((c, i) => (
              <g key={c} transform={`translate(${41 + 41 * i} ${i === 1 ? 22 : 38})`}>
                <rect width="37" height="73" rx="6" fill={c} />
                <path d="M8 15H28M8 25H24" stroke="white" strokeWidth="4" />
              </g>
            ))}
            <path
              d="M22 75H71L81 93H119L129 75H178L168 126Q166 132 155 132H45Q34 132 32 126Z"
              fill={glaze}
            />
            <path d="M80 112H120" stroke="white" strokeWidth="6" />
          </>
        );
      case 'assembly-line':
        return (
          <>
            <path d="M112 82V27L130 30V90M136 89V41L150 44V92" fill={ink} />
            <path d="M112 36 130 39M136 49 150 52" stroke={accent} strokeWidth="6" />
            <path d="M41 107V46L69 64V44L101 63V44L156 72V113L112 133Z" fill={glaze} />
            <path d="M112 133V90L156 72V113Z" fill={dark} />
            <path d="M49 72 99 90" stroke={ink} strokeWidth="12" strokeDasharray="12 5" />
            <path d="M122 103 148 91V117L122 129Z" fill={ink} />
            <path d="M47 110 113 136" stroke={ink} strokeWidth="19" strokeLinecap="round" />
            <path
              d="M47 111 112 137"
              stroke="#d7e6f9"
              strokeWidth="8"
              strokeDasharray="1 14"
              strokeLinecap="round"
            />
            <g className="fs-boxes">
              {crate(61, 84, 0.73)}
              {crate(92, 96, 0.73)}
            </g>
          </>
        );
      case 'megaphone':
        return (
          <>
            <ellipse cx="100" cy="128" rx="31" ry="10" fill={ink} />
            <path
              d="M100 99V127M55 65V69A45 45 0 0 0 145 69V65"
              stroke={ink}
              strokeWidth="10"
              fill="none"
            />
            <rect x="67" y="14" width="66" height="86" rx="33" fill={dark} />
            <rect x="67" y="14" width="59" height="80" rx="30" fill={glaze} />
            {glyph(97, 55, 41)}
            <path
              className="fs-sound"
              d="M35 45v21M23 51v9M165 45v21M177 51v9"
              stroke={accent}
              strokeWidth="5"
            />
          </>
        );
      case 'brain':
        return (
          <>
            <path d="M100 44V21" stroke={ink} strokeWidth="6" />
            <circle cx="100" cy="19" r="9" fill={accent} />
            <rect x="68" y="84" width="64" height="52" rx="21" fill={glaze} />
            {glyph(100, 118, 26)}
            <rect x="34" y="55" width="132" height="37" rx="16" fill={dark} />
            <rect x="45" y="32" width="110" height="76" rx="32" fill={glaze} />
            <rect
              x="53"
              y="44"
              width="94"
              height="53"
              rx="24"
              fill={ink}
              stroke={tint}
              strokeWidth="4"
            />
            <path className="fs-eyes" d="M78 66v10M121 66v10" stroke="#82fff3" strokeWidth="10" />
            <path d="M93 80q7 6 14 0" stroke="white" fill="none" strokeWidth="3" />
          </>
        );
      case 'book':
      case 'switchboard':
        return (
          <>
            <path d="M100 91V125M73 127H127" stroke={ink} strokeWidth="12" />
            <rect x="33" y="25" width="139" height="87" rx="12" fill={dark} />
            <rect x="28" y="22" width="138" height="86" rx="12" fill={ink} />
            <rect x="34" y="28" width="126" height="74" rx="8" fill={glaze} />
            {glyph(97, 61, 43)}
            <path d="M48 91H145" stroke="white" strokeWidth="3" />
            <circle className="fs-playhead" cx="67" cy="91" r="5" fill="white" />
          </>
        );
      default:
        return (
          <>
            <path d="M67 124H133" stroke={ink} strokeWidth="15" />
            <circle cx="105" cy="76" r="56" fill={dark} />
            <circle cx="98" cy="72" r="56" fill={glaze} />
            <circle cx="98" cy="72" r="46" fill="white" />
            {glyph(98, 72, 70, dark)}
          </>
        );
    }
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 200 180" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id={id} x2=".65" y2="1">
          <stop stopColor={tint} />
          <stop offset=".48" stopColor={accent} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
      </defs>
      <path
        d="M12 113 100 86 188 113V126Q188 132 178 136L110 165Q100 169 90 165L22 136Q12 132 12 126Z"
        fill={glaze}
      />
      <path
        d="M19 107 90 79Q100 75 110 79L181 107Q194 113 181 119L110 149Q100 153 90 149L19 119Q6 113 19 107Z"
        fill={tint}
        stroke="white"
        strokeWidth="4"
      />
      <ellipse cx="100" cy="118" rx="52" ry="16" fill={dark} opacity=".18" />
      {machine()}
      <path d="m41 137 16 7m6 3 3 1" stroke="white" strokeWidth="3" />
    </svg>
  );
});
