<script lang="ts">
import type { ViewProps } from '@brishstack/router/svelte';

const { params }: ViewProps<'/teas/:id'> = $props();
</script>

<h1>A cup of {params.id}</h1>
