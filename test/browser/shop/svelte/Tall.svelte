<script lang="ts">
import type { Snippet } from 'svelte';

const { title, children }: { title: string; children?: Snippet } = $props();
</script>

<div>
  <h1>{title}</h1>
  {@render children?.()}
  <div style="height: 3000px"></div>
</div>
