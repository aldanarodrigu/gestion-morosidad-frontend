<script setup lang="ts">
/**
 * Estructura común de pantalla:
 *  - `titulo`: nombre de la pantalla, solo para lectores de pantalla (a la vista la indica el
 *    menú). Sin `titulo`, la pantalla pone su propio h1 (por ejemplo, la ficha);
 *  - #volver y #barra: enlace para volver, filtros u otros controles;
 *  - #totales: línea de totales (opcional);
 *  - #acciones: botones principales, a la derecha de los totales o, si no hay, de la barra.
 *    Para que no cambien de lugar, la pantalla con totales los declara siempre;
 *  - contenido: ancho completo con márgenes de --pagina-margen.
 *
 * `aRas`: el contenido va de borde a borde, sin márgenes (tablas como la de Cartera).
 */
withDefaults(defineProps<{ titulo?: string; aRas?: boolean }>(), {
  titulo: undefined,
  aRas: false,
})
</script>

<template>
  <div class="pagina">
    <h1 v-if="titulo" class="sr-only">{{ titulo }}</h1>
    <div
      v-if="$slots.volver || $slots.barra || ($slots.acciones && !$slots.totales)"
      class="pagina-barra"
    >
      <div v-if="$slots.volver || $slots.barra" class="pagina-controles">
        <slot name="volver" />
        <slot name="barra" />
      </div>
      <div v-if="$slots.acciones && !$slots.totales" class="pagina-acciones">
        <slot name="acciones" />
      </div>
    </div>
    <div v-if="$slots.totales" class="pagina-totales">
      <div class="pagina-datos"><slot name="totales" /></div>
      <div v-if="$slots.acciones" class="pagina-acciones"><slot name="acciones" /></div>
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
  display: flex;
  align-items: end;
  gap: var(--espacio-12);
  padding: var(--espacio-16) var(--pagina-margen);
  border-bottom: 1px solid var(--color-border);
}

.pagina-controles {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr);
  gap: inherit;
  min-width: 0;
}

.pagina-acciones {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  gap: var(--espacio-8);
  margin-left: auto;
}

.pagina-totales {
  display: flex;
  align-items: center;
  gap: var(--espacio-16);
  padding: var(--espacio-8) var(--pagina-margen);
  border-bottom: 1px solid var(--color-border);
}

.pagina-datos {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--espacio-4) var(--espacio-16);
  min-width: 0;
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}

@media (max-width: 599px) {
  .pagina-barra {
    flex-direction: column;
    align-items: stretch;
  }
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
