const UNITS = ['', 'Α', 'Β', 'Γ', 'Δ', 'Ε', 'Ϛ', 'Ζ', 'Η', 'Θ'];
const TENS = ['', 'Ι', 'Κ', 'Λ', 'Μ', 'Ν', 'Ξ', 'Ο', 'Π', 'Ϟ'];
const HUNDREDS = ['', 'Ρ', 'Σ', 'Τ', 'Υ', 'Φ', 'Χ', 'Ψ', 'Ω', 'Ϡ'];

/** Whole numbers from 1 to 9999 in Greek letters, the way the dials are numbered. */
export function greekNumeral(value: number): string {
  if (!Number.isInteger(value) || value < 1 || value > 9999) throw new RangeError('Greek numerals here run from 1 to 9999');
  const digit = (p: number): number => Math.floor(value / p) % 10;
  const thousands = digit(1000);
  return `${thousands ? `͵${UNITS[thousands]}` : ''}${HUNDREDS[digit(100)]}${TENS[digit(10)]}${UNITS[digit(1)]}`;
}

/** Month names in the genitive, as a modern Greek date is spoken. */
export const GREEK_MONTHS = [
  'ΙΑΝΟΥΑΡΙΟΥ', 'ΦΕΒΡΟΥΑΡΙΟΥ', 'ΜΑΡΤΙΟΥ', 'ΑΠΡΙΛΙΟΥ', 'ΜΑΪΟΥ', 'ΙΟΥΝΙΟΥ',
  'ΙΟΥΛΙΟΥ', 'ΑΥΓΟΥΣΤΟΥ', 'ΣΕΠΤΕΜΒΡΙΟΥ', 'ΟΚΤΩΒΡΙΟΥ', 'ΝΟΕΜΒΡΙΟΥ', 'ΔΕΚΕΜΒΡΙΟΥ',
] as const;
