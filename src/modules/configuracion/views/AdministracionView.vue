<script setup lang="ts">
import PaginaLayout from '@/shared/layouts/PaginaLayout.vue'
import AccionesTab from '../components/AccionesTab.vue'
import UsuariosTab from '../components/UsuariosTab.vue'
import TributosTab from '../components/TributosTab.vue'
import PeriodosMoraTab from '../components/PeriodosMoraTab.vue'
import SincronizacionTab from '../components/SincronizacionTab.vue'

/** La subsección la define la ruta (ver src/router/index.ts). */
defineProps<{ seccion: 'sincronizacion' | 'reglas' | 'tributos' | 'usuarios' }>()
</script>

<template>
  <PaginaLayout>
    <!-- Los períodos definen el segmento de cada deuda y las acciones dependen de ese segmento -->
    <template v-if="seccion === 'reglas'">
      <section class="panel panel-cuerpo" aria-labelledby="reglas-periodos">
        <h2 id="reglas-periodos" class="panel-titulo titulo">Períodos de mora</h2>
        <PeriodosMoraTab />
      </section>
      <section class="panel panel-cuerpo" aria-labelledby="reglas-acciones">
        <h2 id="reglas-acciones" class="panel-titulo titulo">Acciones de cobranza</h2>
        <AccionesTab />
      </section>
    </template>
    <div v-else class="panel panel-cuerpo">
      <SincronizacionTab v-if="seccion === 'sincronizacion'" />
      <TributosTab v-else-if="seccion === 'tributos'" />
      <UsuariosTab v-else />
    </div>
  </PaginaLayout>
</template>

<style scoped>
.titulo {
  margin-bottom: var(--spacing-md);
}
</style>
