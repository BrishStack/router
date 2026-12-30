<script lang="ts">
import { onMount } from 'svelte';
import type { ViewProps } from '../../../../../src/libraries/svelte/index.js';
import { now } from './now.js';
import Tall from './Tall.svelte';

const { data, params, search }: ViewProps<'/teas/:id', { name: string }, { page: number }> = $props();
let cups = $state(0);
onMount(() => void now.control.opened++);
</script>

<Tall title={data.name}>
  <p id="tea">{params.id}, page {search.page}</p>
  <button type="button" onclick={() => cups++}>{cups} cups</button>
</Tall>
