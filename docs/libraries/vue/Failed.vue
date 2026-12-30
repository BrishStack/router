<script setup lang="ts">
defineProps<{ retry: () => void }>();
</script>

<template>
  <h1>That did not work</h1>
  <button type="button" @click="retry">Try again</button>
</template>
