<script setup lang="ts">
/**
 * Filtros de una pantalla. En móvil se abren con un botón, para ver antes los resultados; en
 * pantallas más grandes están siempre a la vista. `activos`: cuántos hay aplicados.
 */
import { ref, useId } from 'vue'

withDefaults(defineProps<{ activos?: number }>(), { activos: 0 })
const abiertos = ref(false)
const id = useId()
</script>

<template>
  <div class="filtros-plegables">
    <button
      type="button"
      class="boton abrir-filtros"
      :aria-expanded="abiertos"
      :aria-controls="id"
      @click="abiertos = !abiertos"
    >
      Filtros<template v-if="activos"> ({{ activos }})</template>
    </button>
    <div :id="id" class="contenido" :class="{ abierto: abiertos }"><slot /></div>
  </div>
</template>

<style scoped>
.filtros-plegables,
.contenido {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-12);
}
.abrir-filtros {
  display: none;
}
@media (max-width: 599px) {
  .abrir-filtros {
    display: inline-flex;
  }
  .contenido:not(.abierto) {
    display: none;
  }
}
</style>
