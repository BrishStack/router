// For `tsc`, which cannot read Svelte files. `svelte-check` can, and then this is not used.
declare module '*.svelte' {
  import type { Component } from 'svelte';
  const file: Component<Record<string, unknown>>;
  export default file;
}
