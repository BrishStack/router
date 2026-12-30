<script lang="ts">
import type { ErrorProps } from '../../../../../src/libraries/svelte/index.js';

const { error, retry }: ErrorProps = $props();
</script>

<div>
  <h1>That did not work</h1>
  <p id="why">{String(error)}</p>
  <button type="button" onclick={retry}>Try again</button>
</div>
