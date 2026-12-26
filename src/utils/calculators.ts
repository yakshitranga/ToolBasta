export interface EmiResult {
  monthlyEmi: number;
  totalPayment: number;
  totalInterest: number;
}

export function calculateEmi(principal: number, annualRatePercent: number, months: number): EmiResult {
  if (principal <= 0 || months <= 0) {
    return { monthlyEmi: 0, totalPayment: 0, totalInterest: 0 };
  }
  const r = annualRatePercent / 12 / 100;
  if (r === 0) {
    const emi = principal / months;
    return { monthlyEmi: emi, totalPayment: principal, totalInterest: 0 };
  }
  const factor = Math.pow(1 + r, months);
  const emi = (principal * r * factor) / (factor - 1);
  const totalPayment = emi * months;
  return {
    monthlyEmi: emi,
    totalPayment,
    totalInterest: totalPayment - principal,
  };
}

export interface GstResult {
  baseAmount: number;
  gstAmount: number;
  totalAmount: number;
  halfGst: number;
}

export function calculateGst(amount: number, ratePercent: number, mode: 'add' | 'remove'): GstResult {
  if (amount <= 0) return { baseAmount: 0, gstAmount: 0, totalAmount: 0, halfGst: 0 };
  const rate = Math.max(0, ratePercent) / 100;
  if (mode === 'add') {
    const gstAmount = amount * rate;
    return { baseAmount: amount, gstAmount, totalAmount: amount + gstAmount, halfGst: gstAmount / 2 };
  }
  const baseAmount = amount / (1 + rate);
  const gstAmount = amount - baseAmount;
  return { baseAmount, gstAmount, totalAmount: amount, halfGst: gstAmount / 2 };
}

export interface AgeResult {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  nextBirthdayDays: number;
}

export function calculateAge(birthDate: Date, refDate: Date): AgeResult {
  if (isNaN(birthDate.getTime()) || isNaN(refDate.getTime()) || birthDate > refDate) {
    throw new Error('Birth date must be before the reference date.');
  }
  let years = refDate.getFullYear() - birthDate.getFullYear();
  let months = refDate.getMonth() - birthDate.getMonth();
  let days = refDate.getDate() - birthDate.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(refDate.getFullYear(), refDate.getMonth(), 0).getDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const startUtc = Date.UTC(birthDate.getFullYear(), birthDate.getMonth(), birthDate.getDate());
  const endUtc = Date.UTC(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const totalDays = Math.floor((endUtc - startUtc) / msPerDay);

  let nextBday = Date.UTC(refDate.getFullYear(), birthDate.getMonth(), birthDate.getDate());
  if (nextBday < endUtc) {
    nextBday = Date.UTC(refDate.getFullYear() + 1, birthDate.getMonth(), birthDate.getDate());
  }
  const nextBirthdayDays = Math.floor((nextBday - endUtc) / msPerDay);

  return { years, months, days, totalDays, nextBirthdayDays };
}

export interface WordStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  readingMinutes: number;
}

export function countTextStats(text: string): WordStats {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const characters = text.length;
  const charactersNoSpaces = text.replace(/\s/g, '').length;
  const sentences = trimmed ? trimmed.split(/[.!?]+/).filter((s) => s.trim().length > 0).length : 0;
  const paragraphs = trimmed ? trimmed.split(/\n\s*\n+/).filter((p) => p.trim().length > 0).length : 0;
  const readingMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
  return { words, characters, charactersNoSpaces, sentences, paragraphs, readingMinutes };
}

export function convertCase(text: string, mode: 'upper' | 'lower' | 'title' | 'sentence' | 'camel' | 'snake' | 'kebab' | 'invert'): string {
  switch (mode) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return text.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
    case 'sentence':
      return text
        .toLowerCase()
        .replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase());
    case 'camel': {
      const words = text.trim().split(/[^a-zA-Z0-9]+/).filter(Boolean);
      return words
        .map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
        .join('');
    }
    case 'snake':
      return text.trim().split(/[^a-zA-Z0-9]+/).filter(Boolean).map((w) => w.toLowerCase()).join('_');
    case 'kebab':
      return text.trim().split(/[^a-zA-Z0-9]+/).filter(Boolean).map((w) => w.toLowerCase()).join('-');
    case 'invert':
      return Array.from(text)
        .map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()))
        .join('');
  }
}

export function generatePassword(
  length: number,
  options: { upper: boolean; lower: boolean; numbers: boolean; symbols: boolean }
): string {
  let pool = '';
  if (options.upper) pool += 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  if (options.lower) pool += 'abcdefghijkmnopqrstuvwxyz';
  if (options.numbers) pool += '23456789';
  if (options.symbols) pool += '!@#$%&*?+-=';
  if (!pool) pool = 'abcdefghijkmnopqrstuvwxyz23456789';

  const len = Math.max(4, Math.min(64, Math.floor(length)));
  const randomBytes = new Uint32Array(len);
  crypto.getRandomValues(randomBytes);
  let out = '';
  for (let i = 0; i < len; i++) {
    out += pool[randomBytes[i] % pool.length];
  }
  return out;
}

export function calculateCgpa(rows: Array<{ credits: number; gradePoint: number }>): { cgpa: number; totalCredits: number; percentApprox: number } {
  let totalPoints = 0;
  let totalCredits = 0;
  for (const row of rows) {
    if (row.credits > 0 && row.gradePoint >= 0) {
      totalCredits += row.credits;
      totalPoints += row.credits * row.gradePoint;
    }
  }
  const cgpa = totalCredits > 0 ? totalPoints / totalCredits : 0;
  return { cgpa, totalCredits, percentApprox: cgpa * 9.5 };
}

export const UNIT_GROUPS = {
  length: {
    label: 'Length',
    units: {
      m: { label: 'Meters (m)', toBase: 1 },
      km: { label: 'Kilometers (km)', toBase: 1000 },
      cm: { label: 'Centimeters (cm)', toBase: 0.01 },
      mm: { label: 'Millimeters (mm)', toBase: 0.001 },
      mi: { label: 'Miles (mi)', toBase: 1609.344 },
      yd: { label: 'Yards (yd)', toBase: 0.9144 },
      ft: { label: 'Feet (ft)', toBase: 0.3048 },
      in: { label: 'Inches (in)', toBase: 0.0254 },
    },
  },
  weight: {
    label: 'Weight',
    units: {
      kg: { label: 'Kilograms (kg)', toBase: 1 },
      g: { label: 'Grams (g)', toBase: 0.001 },
      mg: { label: 'Milligrams (mg)', toBase: 0.000001 },
      lb: { label: 'Pounds (lb)', toBase: 0.45359237 },
      oz: { label: 'Ounces (oz)', toBase: 0.028349523 },
      t: { label: 'Metric Tons (t)', toBase: 1000 },
    },
  },
  volume: {
    label: 'Volume',
    units: {
      l: { label: 'Liters (L)', toBase: 1 },
      ml: { label: 'Milliliters (mL)', toBase: 0.001 },
      gal: { label: 'US Gallons', toBase: 3.78541178 },
      cup: { label: 'US Cups', toBase: 0.236588236 },
      tbsp: { label: 'Tablespoons', toBase: 0.014786765 },
    },
  },
  data: {
    label: 'File Size',
    units: {
      b: { label: 'Bytes (B)', toBase: 1 },
      kb: { label: 'Kilobytes (KB)', toBase: 1024 },
      mb: { label: 'Megabytes (MB)', toBase: 1024 * 1024 },
      gb: { label: 'Gigabytes (GB)', toBase: 1024 * 1024 * 1024 },
    },
  },
  temperature: {
    label: 'Temperature',
    units: {
      c: { label: 'Celsius (°C)', toBase: 1 },
      f: { label: 'Fahrenheit (°F)', toBase: 1 },
      k: { label: 'Kelvin (K)', toBase: 1 },
    },
  },
} as const;

export function convertUnit(group: keyof typeof UNIT_GROUPS, value: number, from: string, to: string): number {
  if (group === 'temperature') {
    let celsius = value;
    if (from === 'f') celsius = (value - 32) * (5 / 9);
    else if (from === 'k') celsius = value - 273.15;
    if (to === 'f') return celsius * (9 / 5) + 32;
    if (to === 'k') return celsius + 273.15;
    return celsius;
  }
  const units = UNIT_GROUPS[group].units as Record<string, { label: string; toBase: number }>;
  const fromFactor = units[from]?.toBase ?? 1;
  const toFactor = units[to]?.toBase ?? 1;
  return (value * fromFactor) / toFactor;
}
