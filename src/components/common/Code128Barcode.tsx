import React, { useMemo } from 'react';

/**
 * ISO/IEC 15417 Code 128B pattern table (indices 0..106).
 * Symbols 0..105 each total 11 modules; Stop (106) totals 13 modules.
 */
const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

interface Code128BarcodeProps {
  value: string;
  height?: number;
  className?: string;
  showText?: boolean;
}

export const Code128Barcode: React.FC<Code128BarcodeProps> = ({
  value,
  height = 36,
  className = '',
  showText = true,
}) => {
  const sanitized = useMemo(() => {
    const clean = (value || '000000')
      .trim()
      .replace(/^#/, '')
      .replace(/[^\x20-\x7E]/g, '')
      .slice(0, 32);
    return clean || '000000';
  }, [value]);

  const { bars, totalWidth } = useMemo(() => {
    const START_B = 104;
    const STOP = 106;
    const codes: number[] = [START_B];
    let checksum = START_B;

    for (let i = 0; i < sanitized.length; i++) {
      const code = sanitized.charCodeAt(i) - 32;
      const clamped = code >= 0 && code <= 94 ? code : 0;
      codes.push(clamped);
      checksum += clamped * (i + 1);
    }

    codes.push(checksum % 103);
    codes.push(STOP);

    // Bars span 0..totalWidth edge-to-edge (white page margin acts as outer quiet zone)
    let cursor = 0;
    const rects: Array<{ x: number; w: number }> = [];

    for (const symbolIdx of codes) {
      const pattern = CODE128_PATTERNS[symbolIdx];
      for (let i = 0; i < pattern.length; i++) {
        const width = Number(pattern[i]);
        if (i % 2 === 0) {
          rects.push({ x: cursor, w: width });
        }
        cursor += width;
      }
    }

    return {
      bars: rects,
      totalWidth: cursor,
    };
  }, [sanitized]);

  const chars = useMemo(() => sanitized.split(''), [sanitized]);

  return (
    <div className={`inline-flex flex-col items-stretch select-none ${className}`}>
      <svg
        viewBox={`0 0 ${totalWidth} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label={`Barcode ${sanitized}`}
        preserveAspectRatio="none"
      >
        <rect x={0} y={0} width={totalWidth} height={height} fill="#ffffff" />
        {bars.map((bar, idx) => (
          <rect
            key={idx}
            x={bar.x}
            y={0}
            width={bar.w}
            height={height}
            fill="#171717"
          />
        ))}
      </svg>
      {showText && (
        <div
          className={`w-full mt-1.5 text-[11px] sm:text-xs font-bold text-neutral-900 leading-none select-text ${
            chars.length >= 8
              ? 'flex items-center justify-between'
              : 'text-center tracking-[0.24em]'
          }`}
          style={{ fontVariantNumeric: 'tabular-nums lining-nums' }}
        >
          {chars.length >= 8
            ? chars.map((ch, idx) => (
                <span key={idx} className="leading-none">
                  {ch}
                </span>
              ))
            : sanitized}
        </div>
      )}
    </div>
  );
};
