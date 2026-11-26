<script setup lang="ts">
const data = useState<{ title: string; description: string }>('document');
const route = useRoute();
useHead({ title: () => data.value.title });
</script>
<template>
  <main><h1>{{ data.title }}</h1><p>{{ data.description }}</p><p>Path: {{ route.path }}</p><NuxtLink to="/posts/hello-world">Post</NuxtLink></main>
</template>
