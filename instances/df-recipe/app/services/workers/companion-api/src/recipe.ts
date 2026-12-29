/**
 * Amounts and arithmetic. A model only picks out the text of each amount; everything that must be
 * exact is done and checked here.
 */
const GLYPHS: Record<string, string> = {'½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8'};
const WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, half: 0.5, 'half a': 0.5, 'a dozen': 12, dozen: 12,
};
const NUMBER = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)`;
const RANGE = new RegExp(String.raw`^(${NUMBER})(?:\s*(?:-|–|—|to|or)\s*(${NUMBER}))?$`);
const LEADING = new RegExp(String.raw`^[\s*•-]*(${NUMBER}(?:\s*(?:-|–|—|to|or)\s*${NUMBER})?)`);

const plain = (text: string) =>
  text.replace(/(\d)?\s*([½⅓⅔¼¾⅛⅜⅝⅞])/g, (_, whole, glyph) => `${whole ? `${whole} ` : ''}${GLYPHS[glyph]}`)
    .replace(/⁄/g, '/').trim().toLowerCase();

function value(text: string): number {
  return text.split(/\s+/).reduce((sum, part) => {
    const [top, bottom] = part.split('/').map(Number);
    return sum + (bottom === undefined ? top : top / bottom);
  }, 0);
}

/** "1 1/2" gives [1.5], "2-3" gives [2, 3]; null if it is not an amount. */
export function parseAmount(text: string): number[] | null {
  const cleaned = plain(text);
  if (cleaned in WORDS) return [WORDS[cleaned]];
  const match = cleaned.match(RANGE);
  if (!match) return null;
  const numbers = [match[1], match[2]].filter(Boolean).map((part) => value(part!));
  return numbers.every((number) => Number.isFinite(number) && number > 0) ? numbers : null;
}

/** The amount a line begins with, if it begins with one. */
export function leadingAmount(line: string): number[] | null {
  const match = plain(line).match(LEADING);
  if (!match || plain(line).slice(match[0].length).startsWith('%')) return null;
  return parseAmount(match[1]);
}

/**
 * The recipe's lines as plain text. A table row that keeps the amount in its own column becomes one
 * line, amount first, so that no amount is left behind.
 */
export function recipeLines(recipe: string): string[] {
  const separator = /^\|[\s:|-]+\|$/;
  const rows = recipe.split('\n').map((row) => row.trim());
  return rows.map((row, index) => {
    if (separator.test(row) || separator.test(rows[index + 1] ?? '')) return '';
    let line = row;
    if (row.startsWith('|') && row.endsWith('|')) {
      const cells = row.slice(1, -1).split('|').map((cell) => cell.trim()).filter(Boolean);
      const [name, amount] = cells;
      line = cells.length === 2 && (leadingAmount(amount) || /^to taste$/i.test(amount))
        ? `${amount} ${name}`
        : cells.join(leadingAmount(cells[0] ?? '') ? ' ' : ' — ');
    }
    return line.replace(/\*\*/g, '').replace(/^(#+|[-*•])\s+/, '').replace(/\\$/, '').replace(/\s+/g, ' ').trim();
  }).filter(Boolean);
}

export const hasNumber = (line: string) => /[\d½⅓⅔¼¾⅛⅜⅝⅞]/.test(line);

/** Kitchen fractions where they are exact, otherwise two decimals. Nothing is rounded up. */
export function formatNumber(number: number): string {
  const whole = Math.floor(number + 1e-9);
  const rest = number - whole;
  if (rest < 1e-6) return String(whole);
  for (const parts of [2, 3, 4, 8]) {
    const top = Math.round(rest * parts);
    if (Math.abs(rest - top / parts) < 1e-6) return `${whole ? `${whole} ` : ''}${top}/${parts}`;
  }
  return String(Number(number.toFixed(2)));
}

export const scale = (amount: number[], guests: number, servings: number) =>
  amount.map((number) => formatNumber((number * guests) / servings)).join(' to ');
