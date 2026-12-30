<script setup lang="ts">
import { Route, Router } from '@brishstack/router/vue';
import Home from './Home.vue';
import Layout from './Layout.vue';
import TeaPage from './TeaPage.vue';
</script>

<template>
  <Router>
    <Route path="/" :view="Layout">
      <Route path="/" :view="Home" title="Home" />
      <Route path="/teas/:id" :view="TeaPage" title="A tea" />
    </Route>
  </Router>
</template>
