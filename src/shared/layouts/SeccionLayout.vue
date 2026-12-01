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
    <RouterLink
      v-for="s in subsecciones"
      :key="s.nombre"
      :to="{ name: s.nombre }"
      class="enlace-nav"
    >
      {{ s.etiqueta }}
    </RouterLink>
  </nav>
  <RouterView />
</template>

<style scoped>
.subsecciones {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--espacio-24);
  padding: 0 var(--pagina-margen);
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
}
.enlace-nav {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-alto);
  margin-bottom: -1px;
  border-bottom: 2px solid transparent;
  color: var(--color-text-secondary);
  font-weight: 500;
}
.enlace-nav:hover,
.enlace-nav.router-link-active {
  color: var(--color-primary);
}
.enlace-nav.router-link-active {
  border-bottom-color: var(--color-primary);
  font-weight: 600;
}
</style>
