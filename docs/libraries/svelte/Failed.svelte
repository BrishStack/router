<script lang="ts">
import type { ErrorProps } from '@brishstack/router/svelte';

const { retry }: ErrorProps = $props();
</script>

<h1>That did not work</h1>
<button type="button" onclick={retry}>Try again</button>
