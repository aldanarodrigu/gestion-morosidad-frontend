<script setup lang="ts">
/**
 * Pestañas de pantalla (patrón tablist accesible): flechas, Inicio y Fin para moverse.
 * Cada pestaña controla el panel con id `${idBase}-panel-${id}`; la pantalla dibuja los paneles.
 */
import { nextTick, ref } from 'vue'

const props = defineProps<{
  pestanas: readonly { id: string; etiqueta: string }[]
  idBase: string
  etiqueta: string
}>()
const activa = defineModel<string>({ required: true })

const lista = ref<HTMLElement | null>(null)

async function navegar(evento: KeyboardEvent, indice: number) {
  const total = props.pestanas.length
  const destinos: Record<string, number> = {
    ArrowRight: (indice + 1) % total,
    ArrowLeft: (indice + total - 1) % total,
    Home: 0,
    End: total - 1,
  }
  const destino = destinos[evento.key]
  if (destino === undefined) return
  evento.preventDefault()
  activa.value = props.pestanas[destino]!.id
  await nextTick()
  lista.value?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[destino]?.focus()
}
</script>

<template>
  <div ref="lista" class="pestanas" role="tablist" :aria-label="etiqueta">
    <button
      v-for="(pestana, indice) in pestanas"
      :id="`${idBase}-tab-${pestana.id}`"
      :key="pestana.id"
      type="button"
      role="tab"
      :aria-selected="activa === pestana.id"
      :aria-controls="`${idBase}-panel-${pestana.id}`"
      :tabindex="activa === pestana.id ? 0 : -1"
      :class="{ activa: activa === pestana.id }"
      @click="activa = pestana.id"
      @keydown="navegar($event, indice)"
    >
      {{ pestana.etiqueta }}
    </button>
  </div>
</template>

<style scoped>
/* Se apoyan sobre el borde inferior del encabezado de la página */
.pestanas {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--espacio-24);
  margin-bottom: calc(-1 * var(--espacio-16) - 1px);
}
button {
  min-height: var(--control-alto);
  padding: 0;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--color-text-secondary);
  font-weight: 500;
}
button:hover,
button.activa {
  color: var(--color-primary);
}
button.activa {
  border-bottom-color: var(--color-primary);
  font-weight: 600;
}
</style>
