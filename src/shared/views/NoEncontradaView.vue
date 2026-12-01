<script setup lang="ts">
/** Página para direcciones que no existen: avisa y ofrece volver al inicio de cada rol. */
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/modules/autenticacion/stores/auth.store'
import PaginaLayout from '@/shared/layouts/PaginaLayout.vue'

const auth = useAuthStore()
const route = useRoute()
</script>

<template>
  <PaginaLayout>
    <div class="no-encontrada">
      <h1>Página no encontrada</h1>
      <p class="texto">
        La dirección <code>{{ route.fullPath }}</code> no existe o ya no está disponible. Revisá que
        esté bien escrita o volvé al inicio.
      </p>
      <RouterLink :to="auth.inicio" class="boton boton-primario">Ir al inicio</RouterLink>
    </div>
  </PaginaLayout>
</template>

<style scoped>
.no-encontrada {
  display: grid;
  justify-items: start;
  gap: var(--espacio-16);
}
code {
  font-family: inherit;
  font-weight: 600;
  overflow-wrap: anywhere;
}
</style>
