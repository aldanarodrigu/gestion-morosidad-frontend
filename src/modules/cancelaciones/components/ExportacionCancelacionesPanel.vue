<script setup lang="ts">
import { useConsulta } from '@/shared/composables/useConsulta'
import { vEnfocar } from '@/shared/directives/enfocar'
import { computed, onMounted, reactive, ref } from 'vue'
import { obtenerMotivosCancelaciones } from '../services/cancelacionService'
import type {
  FiltrosExportacionCancelaciones,
  FormatoCancelaciones,
} from '../services/cancelacionService'

const props = defineProps<{ exportando: boolean }>()
const emit = defineEmits<{
  cancelar: []
  confirmar: [filtros: FiltrosExportacionCancelaciones, formato: FormatoCancelaciones]
}>()
const formato = ref<FormatoCancelaciones>('xlsx')
const sinFiltros: FiltrosExportacionCancelaciones = { origen: '', motivo: '', desde: '', hasta: '' }
const filtros = reactive({ ...sinFiltros })
const motivos = ref<string[]>([])
const {
  cargando: cargandoMotivos,
  error: errorCargaMotivos,
  ejecutar: consultarMotivos,
} = useConsulta<string[]>()
const errorMotivos = computed(() => !!errorCargaMotivos.value)
const errorFechas = ref('')

async function cargarMotivos() {
  const resultado = await consultarMotivos(
    (signal) => obtenerMotivosCancelaciones(signal),
    'No se pudieron cargar los motivos.',
  )
  if (resultado) motivos.value = resultado
}

onMounted(cargarMotivos)

function limpiar() {
  Object.assign(filtros, sinFiltros)
  errorFechas.value = ''
}

function confirmar() {
  if (props.exportando) return
  errorFechas.value = ''
  if (filtros.desde && filtros.hasta && filtros.desde > filtros.hasta) {
    errorFechas.value = 'La fecha hasta debe ser igual o posterior a la fecha desde.'
    return
  }
  emit('confirmar', { ...filtros }, formato.value)
}
</script>

<template>
  <form
    v-enfocar
    class="exportacion-panel formulario"
    aria-labelledby="titulo-exportacion"
    @submit.prevent="confirmar"
  >
    <h2 id="titulo-exportacion">Exportar cancelaciones</h2>
    <p>Elegí uno o varios filtros opcionales. Sin filtros se exportan todas las cancelaciones.</p>
    <p>Estos filtros son independientes de los del listado. Se incluyen todas las páginas.</p>

    <fieldset :disabled="exportando" class="campos">
      <label class="campo-form">
        Formato
        <select v-model="formato" aria-label="Formato de exportación">
          <option value="xlsx">Excel (.xlsx)</option>
          <option value="csv">CSV (.csv)</option>
        </select>
      </label>
      <label class="campo-form">
        Origen
        <select v-model="filtros.origen" aria-label="Origen a exportar">
          <option value="">Todos los orígenes</option>
          <option value="INTENDENCIA">Intendencia</option>
          <option value="SUCIVE">SUCIVE</option>
        </select>
      </label>
      <label class="campo-form">
        Motivo
        <select
          v-model="filtros.motivo"
          aria-label="Motivo a exportar"
          :disabled="cargandoMotivos || errorMotivos"
        >
          <option value="">
            {{ cargandoMotivos ? 'Cargando motivos...' : 'Todos los motivos' }}
          </option>
          <option v-for="motivo in motivos" :key="motivo" :value="motivo">{{ motivo }}</option>
        </select>
      </label>
      <label class="campo-form">
        Desde
        <input v-model="filtros.desde" aria-label="Fecha desde a exportar" type="date" />
      </label>
      <label class="campo-form">
        Hasta
        <input v-model="filtros.hasta" aria-label="Fecha hasta a exportar" type="date" />
      </label>
    </fieldset>

    <p v-if="errorMotivos" class="error" role="alert">
      {{ errorCargaMotivos }}
      <button type="button" class="boton" :disabled="exportando" @click="cargarMotivos">
        Reintentar
      </button>
    </p>
    <p v-if="errorFechas" class="error" role="alert">{{ errorFechas }}</p>
    <div class="botones">
      <button type="button" class="boton" :disabled="exportando" @click="limpiar">
        Limpiar filtros
      </button>
      <button type="button" class="boton" :disabled="exportando" @click="emit('cancelar')">
        Cancelar
      </button>
      <button type="submit" class="boton boton-primario" :disabled="exportando">
        {{ exportando ? 'Exportando...' : formato === 'csv' ? 'Descargar CSV' : 'Descargar Excel' }}
      </button>
    </div>
  </form>
</template>
