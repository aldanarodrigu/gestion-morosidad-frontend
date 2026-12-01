<script setup lang="ts">
import { vEnfocar } from '@/shared/directives/enfocar'
import { computed, ref } from 'vue'
import { fecha } from '@/shared/utils/formato'
import type { FormatoExportacion } from '../services/carteraService'
import type { CarteraFilters } from './MorosidadFilters.vue'

const props = defineProps<{ exportando: boolean; filtros: CarteraFilters }>()
const emit = defineEmits<{ cancelar: []; confirmar: [formato: FormatoExportacion] }>()
const formato = ref<FormatoExportacion>('xlsx')

const segmentos: Record<string, string> = {
  temprana: 'Mora Temprana',
  inicial: 'Mora Inicial',
  tardia: 'Mora Tardía',
}
const origenes: Record<string, string> = { intendencia: 'Intendencia', sucive: 'SUCIVE' }
const contactos: Record<string, string> = { con: 'Con contacto', sin: 'Sin contacto' }

// Resumen de lo que se va a exportar: exactamente los filtros activos del listado.
const filtrosActivos = computed(() => {
  const f = props.filtros
  return [
    f.search.trim() && { etiqueta: 'Búsqueda', valor: `«${f.search.trim()}»` },
    f.segmento && { etiqueta: 'Segmento', valor: segmentos[f.segmento] ?? f.segmento },
    f.tipoPadron && { etiqueta: 'PadTipo', valor: f.tipoPadron },
    f.origen && { etiqueta: 'Origen', valor: origenes[f.origen] ?? f.origen },
    f.contacto && { etiqueta: 'Contacto', valor: contactos[f.contacto] ?? f.contacto },
    f.desde && { etiqueta: 'Deuda desde', valor: fecha(f.desde) },
    f.hasta && { etiqueta: 'Deuda hasta', valor: fecha(f.hasta) },
  ].filter((x): x is { etiqueta: string; valor: string } => !!x)
})
</script>

<template>
  <form
    v-enfocar
    class="exportacion-panel formulario"
    aria-labelledby="titulo-exportacion"
    @submit.prevent="emit('confirmar', formato)"
  >
    <h2 id="titulo-exportacion">Exportar cartera</h2>
    <p>Se exporta lo que ves en el listado, con todas sus páginas.</p>
    <ul v-if="filtrosActivos.length" class="filtros-activos" aria-label="Filtros aplicados">
      <li v-for="f in filtrosActivos" :key="f.etiqueta">
        <strong>{{ f.etiqueta }}:</strong> {{ f.valor }}
      </li>
    </ul>
    <p v-else>Sin filtros: se exporta toda la cartera.</p>
    <fieldset :disabled="exportando" class="campos">
      <label class="campo-form">
        Formato
        <select v-model="formato" aria-label="Formato de exportación">
          <option value="xlsx">Excel (.xlsx)</option>
          <option value="csv">CSV (.csv)</option>
        </select>
      </label>
    </fieldset>
    <p v-if="formato === 'csv'">
      CSV incluye una sola tabla con el detalle de todos los padrones filtrados, sin hoja de resumen
      por contribuyente.
    </p>
    <p v-else-if="filtros.agruparPor">
      El archivo incluirá el resumen por contribuyente y el detalle de sus deudas.
    </p>
    <div class="botones">
      <button type="button" class="boton" :disabled="exportando" @click="emit('cancelar')">
        Cancelar
      </button>
      <button type="submit" class="boton boton-primario" :disabled="exportando">
        {{ exportando ? 'Exportando...' : formato === 'csv' ? 'Descargar CSV' : 'Descargar Excel' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.filtros-activos {
  display: flex;
  flex-wrap: wrap;
  gap: var(--espacio-4) var(--espacio-16);
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
