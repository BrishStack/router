<script lang="ts">
import type { ViewProps } from '@brishstack/router/svelte';
import type { Tea } from '../tea.js';

const { data }: ViewProps<'/teas/:id', Tea> = $props();
</script>

<h1>{data.name}</h1>
<p>From {data.origin}</p>
