<script setup lang="ts">
/**
 * Sección con subsecciones (Reportes, Administración): barra de enlaces arriba y, debajo, la
 * pantalla elegida. Cada subsección es una ruta, así se puede recargar, compartir y volver atrás.
 */
defineProps<{
  etiqueta: string
  subsecciones: readonly { nombre: string; etiqueta: string }[]
}>()
</script>

<template>
  <nav class="subsecciones" :aria-label="etiqueta">
    <RouterLink v-for="s in subsecciones" :key="s.nombre" :to="{ name: s.nombre }" class="enlace">
      {{ s.etiqueta }}
    </RouterLink>
  </nav>
  <RouterView />
</template>

<style scoped>
.subsecciones {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  gap: 0 var(--spacing-lg);
  padding: 0 var(--pagina-margen);
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}
.enlace {
  margin-bottom: -1px;
  padding: 12px 0;
  border-bottom: 2px solid transparent;
  color: var(--color-text-secondary);
  font-size: var(--texto-base);
  font-weight: 500;
  white-space: nowrap;
  transition:
    color 0.15s ease,
    border-color 0.15s ease;
}
.enlace:hover {
  color: var(--color-primary);
}
.enlace.router-link-active {
  border-bottom-color: var(--color-primary);
  color: var(--color-primary);
  font-weight: 600;
}
.enlace:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -3px;
}
@media (max-width: 599px) {
  .subsecciones {
    column-gap: var(--spacing-md);
  }
}
@media (prefers-reduced-motion: reduce) {
  .enlace {
    transition: none;
  }
}
</style>
