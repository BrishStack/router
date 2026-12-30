<script setup lang="ts">
defineProps<{ params: { id: string } }>();
</script>

<template>
  <h1>A cup of {{ params.id }}</h1>
</template>
