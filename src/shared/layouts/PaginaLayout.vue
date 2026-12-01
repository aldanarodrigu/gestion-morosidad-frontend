<script setup lang="ts">
/**
 * Estructura común de pantalla:
 *  - encabezado: #volver (opcional), título y, a la derecha, #acciones principales;
 *  - #barra: filtros u otros controles, debajo del título;
 *  - #totales: línea de totales (opcional);
 *  - contenido: ancho completo con márgenes de --pagina-margen.
 *
 * Sin `titulo`, la pantalla arma su propio encabezado en #barra (por ejemplo, la ficha).
 * `aRas`: el contenido va de borde a borde, sin márgenes (tablas como la de Cartera).
 */
withDefaults(defineProps<{ titulo?: string; aRas?: boolean }>(), {
  titulo: undefined,
  aRas: false,
})
</script>

<template>
  <div class="pagina">
    <div v-if="titulo || $slots.barra" class="pagina-barra">
      <slot name="volver" />
      <header v-if="titulo" class="pagina-encabezado">
        <h1>{{ titulo }}</h1>
        <div v-if="$slots.acciones" class="pagina-acciones"><slot name="acciones" /></div>
      </header>
      <slot name="barra" />
    </div>
    <div v-if="$slots.totales" class="pagina-totales">
      <slot name="totales" />
    </div>
    <div class="pagina-contenido" :class="{ 'a-ras': aRas }">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.pagina {
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
  min-width: 0;
  background: var(--color-surface);
}

.pagina-barra {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-12);
  padding: var(--espacio-16) var(--pagina-margen);
  border-bottom: 1px solid var(--color-border);
}

.pagina-encabezado {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--espacio-8) var(--espacio-16);
  min-height: var(--control-alto);
}

.pagina-acciones {
  display: flex;
  flex-wrap: wrap;
  gap: var(--espacio-8);
}

.pagina-totales {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--espacio-4) var(--espacio-16);
  padding: var(--espacio-8) var(--pagina-margen);
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}

.pagina-contenido {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-24);
  padding: var(--espacio-16) var(--pagina-margen) var(--espacio-32);
}

.pagina-contenido.a-ras {
  gap: 0;
  padding: 0;
}
</style>
