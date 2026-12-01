<script setup lang="ts">
/** Segmento de mora: texto destacado. Solo la mora más grave lleva color. */
import type { NivelMora } from '@/shared/utils/mora'

defineProps<{ nivel: NivelMora }>()
</script>

<template>
  <span class="etiqueta-mora" :class="nivel || 'sin-segmento'"><slot /></span>
</template>

<style scoped>
.etiqueta-mora {
  color: var(--color-text-fuerte);
  font-weight: 600;
  white-space: nowrap;
}
.tardia {
  color: var(--color-error);
}
.sin-segmento {
  color: var(--color-text-secondary);
  font-weight: 400;
}
</style>
