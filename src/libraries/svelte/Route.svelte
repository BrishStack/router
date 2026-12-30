<script lang="ts">
import type { Snippet } from 'svelte';
import { getTold, setTold, type Told } from './place.js';

const { children, ...props }: { children?: Snippet; path: string } = $props();
const inside: Told[] = [];
// svelte-ignore state_referenced_locally
getTold().push({ props, inside });
setTold(inside);
</script>

{@render children?.()}
