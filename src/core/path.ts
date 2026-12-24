import type { AnyRoute, RouteOptions } from './types.js';

export type Options = RouteOptions<string, object, unknown, readonly AnyRoute[]>;

export type Params = Readonly<Record<string, string>>;
export const fail = (message: string): never => {
  throw new Error(`@brishstack/router: ${message}`);
};

type Part = { kind: 'text' | 'param' | 'rest'; text: string; optional: boolean };
/** One way to reach a route. `/:lang?/about` is reached in two: with and without the param. */
export interface Pattern {
  parts: Part[];
  /** The route with its parents, outermost first. */
  chain: Link[];
}
/** `id` tells two routes with the same whole path apart. */
type Link = { route: AnyRoute; path: string; id: number };
const RANK = { text: 0, param: 2, rest: 3 };
/** Between fixed text and a param: `/files` is a better match than `/files/*path`. */
const END = 1;

export const optionsOf = (route: AnyRoute) => route.options as Options;

export function parsePath(path: string): Part[] {
  if (!path.startsWith('/')) fail(`the path "${path}" must start with a "/".`);
  if (path === '/') return [];
  const names = new Set<string>();
  const texts = path.slice(1).split('/');
  return texts.map((text, i) => {
    if (!text) fail(`the path "${path}" has an empty part.`);
    const kind = text[0] === ':' ? 'param' : text[0] === '*' ? 'rest' : 'text';
    if (kind === 'text') return { kind, text, optional: false };
    const optional = kind === 'param' && text.endsWith('?');
    const name = text.slice(1, optional ? -1 : undefined);
    if (!name) fail(`a part of the path "${path}" needs a name after the "${text[0]}".`);
    if (names.has(name)) fail(`the path "${path}" has "${name}" twice.`);
    names.add(name);
    if (kind === 'rest' && i < texts.length - 1) fail(`"${text}" must be the last part of "${path}".`);
    return { kind, text: name, optional };
  });
}

/** With and without each part that may be left out. */
const ways = (parts: Part[]): Part[][] =>
  parts.reduce<Part[][]>((all, part) => [...all.map((way) => [...way, part]), ...(part.optional ? all : [])], [[]]);

const rank = (pattern: Pattern, i: number) => {
  const part = pattern.parts[i];
  return part ? RANK[part.kind] : END;
};
function compare(a: Pattern, b: Pattern): number {
  for (let i = 0; i < Math.max(a.parts.length, b.parts.length); i++) {
    const order = rank(a, i) - rank(b, i);
    if (order) return order;
  }
  return 0;
}
/** Equal for two patterns that match the same addresses. */
const shape = ({ parts }: Pattern) =>
  parts.map(({ kind, text }) => (kind === 'text' ? `/${text}` : `/${kind}:`)).join('');

export interface Compiled {
  /** Best match first. */
  patterns: Pattern[];
  /** Each whole path that can be opened. */
  paths: Map<string, Part[]>;
}

export function compile(routes: readonly AnyRoute[]): Compiled {
  const byShape = new Map<string, Pattern>();
  const paths = new Map<string, Part[]>();
  let id = 0;
  const visit = (route: AnyRoute, before: string, parents: Pattern['chain']) => {
    parsePath(route.path);
    const whole = route.path === '/' ? before : before + route.path;
    const path = whole || '/';
    const chain = [...parents, { route, path, id: id++ }];
    const children = optionsOf(route).children ?? [];
    if (route.path !== '/' || !children.length) {
      const parts = parsePath(path);
      paths.set(path, parts);
      for (const way of ways(parts)) {
        const pattern = { parts: way, chain };
        const key = shape(pattern);
        const other = byShape.get(key);
        // An inner `/` takes the place of its parent. Any other two are a mistake.
        if (other && !other.chain.every((entry, i) => entry.route === chain[i]?.route))
          fail(`"${other.chain.at(-1)?.path}" and "${path}" cannot be told apart.`);
        byShape.set(key, pattern);
      }
    }
    for (const child of children) visit(child, whole, chain);
  };
  for (const route of routes) visit(route, '', []);
  return { patterns: [...byShape.values()].sort(compare), paths };
}

function decode(text: string): string | undefined {
  try {
    return decodeURIComponent(text);
  } catch {
    return undefined;
  }
}

/** The best pattern for a path from an address. */
// shortcut: looks at the patterns one by one, enough for some thousands; then make it a tree.
export function match(patterns: Pattern[], pathname: string): { chain: Pattern['chain']; params: Params } | undefined {
  const texts: string[] = [];
  // One `/` at the end makes no difference.
  const inside = pathname.slice(1).replace(/\/$/, '');
  for (const raw of inside ? inside.split('/') : []) {
    const text = decode(raw);
    if (!text) return undefined;
    texts.push(text);
  }
  if (!inside && pathname.length > 1) return undefined;
  for (const { parts, chain } of patterns) {
    const rest = parts.at(-1)?.kind === 'rest' ? parts.length - 1 : -1;
    if (rest < 0 ? texts.length !== parts.length : texts.length < rest) continue;
    if (!parts.every((part, i) => part.kind !== 'text' || part.text === texts[i])) continue;
    const params: Record<string, string> = Object.create(null);
    parts.forEach((part, i) => {
      if (part.kind === 'param') params[part.text] = texts[i]!;
      else if (part.kind === 'rest') params[part.text] = texts.slice(i).join('/');
    });
    return { chain, params };
  }
  return undefined;
}

/** A param as a part of an address. A browser would read `..` as "one up", also when it is encoded. */
function encode(value: string, name: string): string {
  if (!value || value === '.' || value === '..') fail(`"${value}" cannot be used for the param "${name}".`);
  return encodeURIComponent(value);
}

export function fill(parts: Part[], params: Readonly<Record<string, unknown>> = {}): string {
  const texts = parts.flatMap(({ kind, text, optional }) => {
    if (kind === 'text') return encodeURIComponent(text);
    const value = params[text];
    if (value === undefined || value === null) return optional ? [] : fail(`the param "${text}" is missing.`);
    if (kind === 'param') return encode(String(value), text);
    return value === ''
      ? []
      : String(value)
          .split('/')
          .map((one) => encode(one, text));
  });
  return `/${texts.join('/')}`;
}
