<script lang="ts">
import Level from './Level.svelte';
import { getPlace } from './place.js';

const { router, at } = getPlace();
const match = $derived(router.state.matches[at]);
</script>

<!-- A view stays while its route does. Only what it gets changes. -->
{#if match}{#key `${match.path} ${match.status}`}<Level {match} />{/key}{/if}
