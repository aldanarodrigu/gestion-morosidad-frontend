<script setup lang="ts">
/** Único patrón para volver: «← Sección», arriba del título. */
import { ArrowLeftIcon } from '@heroicons/vue/20/solid'

defineProps<{ a: string }>()
</script>

<template>
  <RouterLink :to="a" class="enlace volver"
    ><ArrowLeftIcon aria-hidden="true" /><slot
  /></RouterLink>
</template>

<style scoped>
.volver {
  justify-self: start;
}
</style>
