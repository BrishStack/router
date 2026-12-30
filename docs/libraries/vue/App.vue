<script setup lang="ts">
import { Route, Router } from '@brishstack/router/vue';
import { getTea, type Tea } from './tea';
import Failed from './Failed.vue';
import Home from './Home.vue';
import Layout from './Layout.vue';
import TeaPage from './TeaPage.vue';
</script>

<template>
  <Router :error="Failed" :not-found="{ view: 'There is no such page' }">
    <Route path="/" :view="Layout">
      <Route path="/" :view="Home" title="Home" />
      <Route
        path="/teas/:id"
        :load="({ params, signal }) => getTea(params.id, signal)"
        :title="(tea: Tea) => tea.name"
        :view="TeaPage"
      />
    </Route>
  </Router>
</template>
