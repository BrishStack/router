import { fail } from './path.js';
import { keys, type Router } from './router.js';

/** What JSON would change without a word, as a text for the error. `undefined` for what it keeps. */
function changed(value: unknown): string | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return undefined;
  if (typeof value === 'number') {
    if (Object.is(value, -0)) return '-0';
    return Number.isFinite(value) ? undefined : String(value);
  }
  if (typeof value !== 'object') return value === undefined ? 'undefined' : `a ${typeof value}`;
  if (Object.getOwnPropertySymbols(value).length) return 'a field with a symbol for its name';
  const list = Array.isArray(value);
  const made = Object.getPrototypeOf(value);
  const base = list && made ? Object.getPrototypeOf(made) : made;
  // Plain lists and objects, also those of another realm. What a class made would arrive without its class.
  if (base && Object.getPrototypeOf(base)) return `a ${made.constructor?.name || 'class'}`;
  if (typeof (value as { toJSON?: unknown }).toJSON === 'function') return 'an object with a `toJSON` function';
  return list && Object.keys(value).length > value.length ? 'a list with fields' : undefined;
}

function check(value: unknown, path: string, field: string, parents: readonly unknown[]): void {
  const what = parents.includes(value) ? 'an object that is inside itself' : changed(value);
  if (what) {
    const advice = value instanceof Date ? ' Send a text: `date.toISOString()`.' : '';
    fail(`the data of "${path}" cannot be sent: ${field} is ${what}, which JSON does not keep.${advice}`);
  }
  if (typeof value !== 'object' || value === null) return;
  const inside = [...parents, value];
  // Not `forEach`, which skips holes.
  if (Array.isArray(value)) for (const [i, one] of value.entries()) check(one, path, `${field}[${i}]`, inside);
  else
    for (const [name, one] of Object.entries(value))
      check(one, path, field + (/^[\w$]+$/.test(name) ? `.${name}` : `[${JSON.stringify(name)}]`), inside);
}

/**
 * For servers: what the open page has loaded, as text for a `<script type="application/json">`. No text in it can
 * end the script. The browser gives it to `createRouter({ data })`. It throws for data that JSON would change,
 * such as a `Date`. What failed is not in it: the browser loads that again.
 */
export function pageData({ state }: Pick<Router<unknown>, 'state'>): string {
  const loaded = state.matches
    .filter((match) => keys.has(match))
    .map((match) => {
      const { data, path } = match;
      if (data === undefined) return [keys.get(match)];
      check(data, path, 'data', []);
      return [keys.get(match), data];
    });
  return JSON.stringify([state.location.href.split('#')[0], loaded]).replace(
    /[<\u2028\u2029]/g,
    (sign) => `\\u${sign.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}
