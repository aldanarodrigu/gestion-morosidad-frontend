<script setup lang="ts">
import PaginaLayout from '@/shared/layouts/PaginaLayout.vue'
import AccionesTab from '../components/AccionesTab.vue'
import UsuariosTab from '../components/UsuariosTab.vue'
import TributosTab from '../components/TributosTab.vue'
import PeriodosMoraTab from '../components/PeriodosMoraTab.vue'
import SincronizacionTab from '../components/SincronizacionTab.vue'

/** La subsección la define la ruta (ver src/router/index.ts). */
const TITULOS = {
  sincronizacion: 'Sincronización',
  reglas: 'Reglas de cobranza',
  tributos: 'Tributos',
  usuarios: 'Usuarios',
} as const

defineProps<{ seccion: 'sincronizacion' | 'reglas' | 'tributos' | 'usuarios' }>()
</script>

<template>
  <PaginaLayout :titulo="TITULOS[seccion]">
    <!-- Los períodos definen el segmento de cada deuda y las acciones dependen de ese segmento -->
    <template v-if="seccion === 'reglas'">
      <section class="regla" aria-labelledby="reglas-periodos">
        <h2 id="reglas-periodos" class="titulo">Períodos de mora</h2>
        <PeriodosMoraTab />
      </section>
      <section class="regla" aria-labelledby="reglas-acciones">
        <h2 id="reglas-acciones" class="titulo">Acciones de cobranza</h2>
        <AccionesTab />
      </section>
    </template>
    <div v-else>
      <SincronizacionTab v-if="seccion === 'sincronizacion'" />
      <TributosTab v-else-if="seccion === 'tributos'" />
      <UsuariosTab v-else />
    </div>
  </PaginaLayout>
</template>

<style scoped>
.titulo {
  margin-bottom: var(--espacio-12);
}
.regla + .regla {
  padding-top: var(--espacio-24);
  border-top: 1px solid var(--color-border);
}
</style>
