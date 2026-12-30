<script lang="ts">
import type { RouterProps } from './index.js';
import { setTold, type Told } from './place.js';
import Start from './Start.svelte';

const { children, afterMove, ...options }: RouterProps = $props();
const told: Told[] = [];
setTold(told);
</script>

<!-- The routes tell about themselves here, and draw nothing. Then the page can start. -->
{@render children?.()}<Start {told} {options} {afterMove} />
