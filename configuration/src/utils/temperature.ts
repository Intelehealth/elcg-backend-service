/**
 * The deployment's temperature unit (`locale.temperatureUnit`). Configuration keeps every
 * temperature in °F (the unit existing records use) and converts it when it is published
 * or shown to an admin; switching the unit never changes a stored value.
 */
export const TEMPERATURE_UNITS = ['degF', 'degC'] as const;
export type TemperatureUnit = (typeof TEMPERATURE_UNITS)[number];

/** The unit temperatures are stored in, and the default deployment unit. */
export const STORED_TEMPERATURE_UNIT: TemperatureUnit = 'degF';

const SYMBOL: Record<TemperatureUnit, string> = { degF: '°F', degC: '°C' };

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** A stored °F value in `unit`, to one decimal (the precision the apps enter). */
export function fromStored(fahrenheit: number, unit: TemperatureUnit): number {
  return unit === 'degC' ? round(((fahrenheit - 32) * 5) / 9, 1) : round(fahrenheit, 1);
}

/**
 * A value entered in `unit`, as stored (°F). Two decimals keep a °C value exact on the way
 * back: 35.1 °C is stored as 95.18 °F and shown as 35.1 °C again.
 */
export function toStored(value: number, unit: TemperatureUnit): number {
  return unit === 'degC' ? round((value * 9) / 5 + 32, 2) : value;
}

/**
 * Rewrites temperatures written in text, such as "Fever (Temp ≥99.5 °F)", in `unit`; a bare
 * symbol, as in "Decimal (°F)", is swapped too. Text in `unit` already is left as it is.
 */
export function convertTemperatureText(text: string, unit: TemperatureUnit): string {
  return text
    .replace(/(\d+(?:\.\d+)?)\s?°([CF])/g, (match, number: string, symbol: string) => {
      const from: TemperatureUnit = symbol === 'C' ? 'degC' : 'degF';
      if (from === unit) return match;
      const stored = toStored(Number(number), from);
      return `${fromStored(stored, unit)} ${SYMBOL[unit]}`;
    })
    .replace(/°[CF](?!\w)/g, SYMBOL[unit]);
}
