<script lang="ts">
import type { Match } from '../../core/index.js';

const { match, reset }: { match: Match; reset: () => void } = $props();
// svelte-ignore state_referenced_locally
const first = match;
// New data, or another page of this route: it may work now.
$effect(() => {
  if (match !== first) reset();
});
</script>
