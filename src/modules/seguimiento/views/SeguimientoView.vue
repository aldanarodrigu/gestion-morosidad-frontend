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
  gap: 0 var(--espacio-24);
  padding: 0 var(--pagina-margen);
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
}
a {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-alto);
  margin-bottom: -1px;
  border-bottom: 2px solid transparent;
  color: var(--color-text-secondary);
  font-weight: 500;
}
a:hover,
a.actual {
  color: var(--color-primary);
}
a.actual {
  border-bottom-color: var(--color-primary);
  font-weight: 600;
}
</style>
