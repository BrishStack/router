<script lang="ts">
import type { Snippet } from 'svelte';
import type { HTMLAnchorAttributes } from 'svelte/elements';
import { type AnyLink, follow, getReady, marks } from '../../internal/link-parts.js';
import { getPlace } from './place.js';

const {
  to,
  params,
  search,
  hash,
  replace,
  preload,
  onclick,
  onpointerenter,
  onfocus,
  children,
  ...rest
}: AnyLink & Omit<HTMLAnchorAttributes, keyof AnyLink> & { children?: Snippet } = $props();
const { router } = getPlace();
const link = $derived({ to, params, search, hash, replace, preload } as AnyLink);
</script>

<!-- The user's handlers first; they can stop ours with `preventDefault()`. -->
<a
  {...marks(router, link)}
  {...rest}
  onclick={(event) => {
    onclick?.(event);
    follow(router, link, event, event.currentTarget);
  }}
  onpointerenter={(event) => {
    onpointerenter?.(event);
    getReady(router, link);
  }}
  onfocus={(event) => {
    onfocus?.(event);
    getReady(router, link);
  }}>{@render children?.()}</a
>
