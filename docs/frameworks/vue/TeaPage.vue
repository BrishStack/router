<script setup lang="ts">
import type { Tea } from '../tea';

defineProps<{ data: Tea }>();
</script>

<template>
  <h1>{{ data.name }}</h1>
  <p>From {{ data.origin }}</p>
</template>
