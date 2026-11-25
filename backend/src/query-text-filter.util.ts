/**
 * Shared LIKE handling for validated list-filter text inputs.
 *
 * Wildcards in caller input are escaped so a search term is always treated as
 * literal text. Callers pair the generated pattern with `ESCAPE '!'`.
 */
const LIKE_ESCAPE_CHARACTER = '!';

export const LIKE_ESCAPE_CLAUSE = `ESCAPE '${LIKE_ESCAPE_CHARACTER}'`;

export function buildEscapedLikePattern(value: string): string {
  const literal = value
    .trim()
    .toLowerCase()
    .replace(/[!%_]/g, (character) => `${LIKE_ESCAPE_CHARACTER}${character}`);

  return `%${literal}%`;
}
