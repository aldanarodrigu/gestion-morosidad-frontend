<script setup lang="ts">
/** Seguimiento de cuentas: mis grupos o la comparación manual entre dos capturas. */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ComparacionCarteraView from '@/modules/comparacion/views/ComparacionCarteraView.vue'
import GruposSeguimiento from './GruposSeguimiento.vue'

const route = useRoute()
// «Ver evolución» y los enlaces anteriores llegan con ?cm=…&origen=…: abren la comparación
const enCapturas = computed(
  () => route.query.vista === 'capturas' || !!route.query.cm || !!route.query.origen,
)
const vistas = computed(() => [
  { etiqueta: 'Mis grupos', query: {}, actual: !enCapturas.value },
  { etiqueta: 'Comparar capturas', query: { vista: 'capturas' }, actual: enCapturas.value },
])
</script>

<template>
  <h1 class="sr-only">Seguimiento de cuentas</h1>
  <nav class="vistas" aria-label="Formas de seguimiento">
    <!-- custom: RouterLink no distingue el enlace actual por los parámetros -->
    <RouterLink
      v-for="v in vistas"
      :key="v.etiqueta"
      v-slot="{ href, navigate }"
      custom
      :to="{ name: 'seguimiento-cuentas', query: v.query }"
    >
      <a
        :href="href"
        :class="{ actual: v.actual }"
        :aria-current="v.actual ? 'page' : undefined"
        @click="v.actual ? $event.preventDefault() : navigate($event)"
        >{{ v.etiqueta }}</a
      >
    </RouterLink>
  </nav>
  <ComparacionCarteraView v-if="enCapturas" />
  <GruposSeguimiento v-else />
</template>

<style scoped>
.vistas {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  padding: var(--spacing-md) var(--pagina-margen);
  background: var(--color-surface);
}
a {
  display: inline-flex;
  align-items: center;
  min-height: var(--boton-alto);
  padding: 0 var(--spacing-md);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-secondary);
  font-size: var(--texto-base);
  font-weight: 500;
}
a:hover {
  border-color: var(--color-primary);
}
a.actual {
  border-color: var(--color-primary);
  background: var(--color-primary-light);
  color: var(--color-primary);
  font-weight: 600;
}
a:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
@media (max-width: 599px) {
  a {
    min-height: 44px;
  }
}
</style>
