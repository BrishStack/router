<script setup lang="ts">
import { Link, Outlet } from '@brishstack/router/vue';
</script>

<template>
  <nav>
    <Link to="/">Home</Link>
    <Link to="/teas/:id" :params="{ id: 'assam' }">Assam</Link>
  </nav>
  <Outlet />
</template>
