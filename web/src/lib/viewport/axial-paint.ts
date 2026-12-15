import { envelopeExtrema } from '../engine/diagrams';
import { i18n } from '../i18n';
import { extraDecimals } from '../utils/unit-format';
import { toDisplay, unitLabel, type UnitSystem } from '../utils/units';
import { DIAGRAM_EXTREMA_UNAVAILABLE } from '../engine/member-diagram';

export function axialPaintRange({ maxValue, minValue }: { maxValue: number; minValue: number }) {
  const tension = maxValue > 1e-10 ? maxValue : 0;
  const compression = minValue < -1e-10 ? minValue : 0;
  return { tension, compression, mixed: tension > 0 && compression < 0, peak: Math.max(tension, -compression) };
}

export function envelopeAxialRanges(data?: Parameters<typeof envelopeExtrema>[0]) {
  return new Map([...envelopeExtrema(data)].map(([id, extrema]) => [id, axialPaintRange(extrema)]));
}

export function signedAxialRange(read: () => { maxValue: number; minValue: number; extrema?: 'bounded' }) {
  try {
    const diagram = read();
    if (diagram.extrema === 'bounded' || !Number.isFinite(diagram.minValue) || !Number.isFinite(diagram.maxValue) ||
        diagram.minValue > diagram.maxValue) return null;
    return axialPaintRange(diagram);
  } catch (error) {
    if (!(error instanceof Error) || error.message !== DIAGRAM_EXTREMA_UNAVAILABLE) throw error;
    return null;
  }
}

export function axialPaintLabel(range: ReturnType<typeof axialPaintRange>, units: UnitSystem): string {
  return [range.compression, range.tension].filter(v => v !== 0).map(v => {
    const displayed = toDisplay(v, 'force', units);
    const digits = 1 + extraDecimals('force', units);
    const precision = Number(displayed.toFixed(digits)) === 0
      ? { maximumSignificantDigits: 2 }
      : { minimumFractionDigits: digits, maximumFractionDigits: digits };
    const number = new Intl.NumberFormat(i18n.locale, { ...precision, useGrouping: false }).format(displayed);
    return (v > 0 ? '+' : '') + number + ' ' + unitLabel('force', units);
  }).join(' / ');
}
