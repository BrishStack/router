// Reads what stands after the three signs of a code block, as `@brishstack/press` does.

/** The words that are for the page only. */
const SHOWN = /^(?:live(?:=frame)?|height=\d+|tab=.+|(?:mark|add)=[\d,-]+)$/s;

/**
 * Reads `ts src/a.ts mark=2 remove=3 check=no`. `file` is the name that the block shows, `from` the file it is a part of
 * as seen from the guide, and `removed` the lines that are not in the code any more. `unknown` are words that press
 * does not know.
 */
export function readInfo(info) {
  const [language = '', ...words] = info.match(/(?:[^\s"]|"[^"]*"|")+/g) ?? [];
  const result = { language, file: undefined, from: undefined, check: true, removed: new Set(), unknown: [] };
  for (const word of words.map((each) => each.replaceAll('"', ''))) {
    if (SHOWN.test(word)) continue;
    const [, key, value] = /^([\w-]+)=(.+)$/s.exec(word) ?? [];
    if (word === 'check=no') result.check = false;
    else if (key === 'from') result.from = value;
    else if (key === 'remove' && /^[\d,-]+$/.test(value))
      for (const part of value.split(',')) {
        const [first, last = first] = part.split('-').map(Number);
        for (let line = first; line <= last; line++) result.removed.add(line);
      }
    else if (!key && word && !/[{}=]/.test(word) && !result.file) result.file = word;
    else result.unknown.push(word);
  }
  return result;
}
