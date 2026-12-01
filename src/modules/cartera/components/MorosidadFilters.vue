<script setup lang="ts">
import { useConsulta } from '@/shared/composables/useConsulta'
import { computed, onMounted, ref } from 'vue'
import { XMarkIcon } from '@heroicons/vue/20/solid'
import { fecha } from '@/shared/utils/formato'
import { obtenerTiposPadron } from '../services/carteraService'
import { rangoFechasInvalido } from '../rangoFechas'

export interface CarteraFilters {
  search: string
  segmento: string
  tipoPadron: string
  origen: string
  contacto: string
  /** Rango de «deuda desde» (aaaa-mm-dd); vacío = sin límite. */
  desde: string
  hasta: string
  agruparPor: boolean
  ordenarPor: 'antiguedad' | 'importe' | 'nombre'
}

const filters = defineModel<CarteraFilters>({ required: true })

/** En móvil, todo salvo la búsqueda se abre con un botón. */
const abiertos = ref(false)

const tiposPadron = ref<string[]>([])
const {
  cargando: cargandoTipos,
  error: errorCargaTipos,
  ejecutar: consultarTipos,
} = useConsulta<string[]>()
const errorTipos = computed(() => !!errorCargaTipos.value)

async function cargarTiposPadron() {
  const tipos = await consultarTipos(
    (signal) => obtenerTiposPadron(signal),
    'No se pudieron cargar los PadTipo.',
  )
  if (tipos) tiposPadron.value = tipos
}

onMounted(cargarTiposPadron)

// Filtros de la fila superior; agrupar y ordenar son opciones de la tabla y no cuentan.
const CAMPOS_FILTRO = [
  'search',
  'segmento',
  'tipoPadron',
  'origen',
  'contacto',
  'desde',
  'hasta',
] as const

const errorFechas = computed(() => rangoFechasInvalido(filters.value))

const filtrosActivos = computed(
  () => CAMPOS_FILTRO.filter((campo) => filters.value[campo].trim() !== '').length,
)

function limpiarFiltros() {
  for (const campo of CAMPOS_FILTRO) filters.value[campo] = ''
}

type CampoFiltro = (typeof CAMPOS_FILTRO)[number]

const NOMBRES: Record<CampoFiltro, string> = {
  search: 'Búsqueda',
  segmento: 'Segmento',
  tipoPadron: 'PadTipo',
  origen: 'Origen',
  contacto: 'Contacto',
  desde: 'Deuda desde',
  hasta: 'Deuda hasta',
}

const VALORES: Partial<Record<CampoFiltro, Record<string, string>>> = {
  segmento: { temprana: 'Mora Temprana', inicial: 'Mora Inicial', tardia: 'Mora Tardía' },
  origen: { intendencia: 'Intendencia', sucive: 'SUCIVE' },
  contacto: { con: 'Con contacto', sin: 'Sin contacto' },
}

// Etiquetas de los filtros aplicados, para verlos de un vistazo y quitarlos de a uno.
const etiquetasActivas = computed(() =>
  CAMPOS_FILTRO.filter((campo) => filters.value[campo].trim() !== '').map((campo) => {
    const valor = filters.value[campo].trim()
    return {
      campo,
      texto: `${NOMBRES[campo]}: ${textoValor(campo, valor)}`,
    }
  }),
)

function textoValor(campo: CampoFiltro, valor: string) {
  if (campo === 'search') return `«${valor}»`
  if (campo === 'desde' || campo === 'hasta') return fecha(valor)
  return VALORES[campo]?.[valor] ?? valor
}

function quitarFiltro(campo: CampoFiltro) {
  filters.value[campo] = ''
}

const opcionesOrden = [
  { value: 'antiguedad', label: 'Antigüedad' },
  { value: 'importe', label: 'Importe' },
  { value: 'nombre', label: 'Nombre' },
] as const
</script>

<template>
  <div class="morosidad-filters" :class="{ abiertos }">
    <section class="filters" role="search" aria-label="Filtros de cartera">
      <label class="campo-form search-box">
        <span class="etiqueta">Buscar</span>
        <input
          v-model="filters.search"
          type="search"
          placeholder="CM, documento, contribuyente o matrícula"
          autocomplete="off"
        />
      </label>

      <button
        type="button"
        class="boton abrir-filtros"
        :aria-expanded="abiertos"
        @click="abiertos = !abiertos"
      >
        Filtros y orden<template v-if="filtrosActivos"> ({{ filtrosActivos }})</template>
      </button>

      <label class="campo-form plegable">
        <span class="etiqueta">Segmento</span>
        <select v-model="filters.segmento">
          <option value="">Todos</option>
          <option value="temprana">Mora Temprana</option>
          <option value="inicial">Mora Inicial</option>
          <option value="tardia">Mora Tardía</option>
        </select>
      </label>

      <div class="campo-form plegable">
        <label class="etiqueta" for="filtro-padtipo">PadTipo</label>
        <select
          id="filtro-padtipo"
          v-model="filters.tipoPadron"
          :disabled="cargandoTipos || errorTipos"
        >
          <option value="">{{ cargandoTipos ? 'Cargando...' : 'Todos' }}</option>
          <option
            v-if="filters.tipoPadron && !tiposPadron.includes(filters.tipoPadron)"
            :value="filters.tipoPadron"
          >
            {{ filters.tipoPadron }}
          </option>
          <option v-for="tipo in tiposPadron" :key="tipo" :value="tipo">{{ tipo }}</option>
        </select>
      </div>

      <label class="campo-form plegable">
        <span class="etiqueta">Origen</span>
        <select v-model="filters.origen">
          <option value="">Todos</option>
          <option value="intendencia">Intendencia</option>
          <option value="sucive">SUCIVE</option>
        </select>
      </label>

      <label class="campo-form plegable">
        <span class="etiqueta">Contacto</span>
        <select v-model="filters.contacto">
          <option value="">Todos</option>
          <option value="con">Con contacto</option>
          <option value="sin">Sin contacto</option>
        </select>
      </label>

      <label class="campo-form plegable">
        <span class="etiqueta">Deuda desde</span>
        <input
          v-model="filters.desde"
          type="date"
          :max="filters.hasta || undefined"
          :aria-invalid="errorFechas || undefined"
          aria-describedby="ayuda-fechas"
        />
      </label>

      <label class="campo-form plegable">
        <span class="etiqueta">Deuda hasta</span>
        <input
          v-model="filters.hasta"
          type="date"
          :min="filters.desde || undefined"
          :aria-invalid="errorFechas || undefined"
          aria-describedby="ayuda-fechas"
        />
      </label>

      <button
        type="button"
        class="boton limpiar plegable"
        :disabled="filtrosActivos === 0"
        :aria-label="
          filtrosActivos
            ? `Limpiar filtros, ${filtrosActivos} activos`
            : 'Limpiar filtros, ninguno activo'
        "
        @click="limpiarFiltros"
      >
        Limpiar filtros<template v-if="filtrosActivos"> ({{ filtrosActivos }})</template>
      </button>
    </section>

    <p v-if="errorFechas" id="ayuda-fechas" class="error-campo" role="alert">
      La fecha hasta debe ser igual o posterior a la fecha desde.
    </p>
    <p v-else id="ayuda-fechas" class="ayuda plegable">
      Las fechas filtran por el inicio de la deuda impaga más antigua de cada padrón.
    </p>

    <ul v-if="etiquetasActivas.length" class="filtros-activos" aria-label="Filtros aplicados">
      <li v-for="etiqueta in etiquetasActivas" :key="etiqueta.campo">
        <span>{{ etiqueta.texto }}</span>
        <button
          type="button"
          class="quitar"
          :aria-label="`Quitar filtro ${etiqueta.texto}`"
          @click="quitarFiltro(etiqueta.campo)"
        >
          <XMarkIcon aria-hidden="true" />
        </button>
      </li>
    </ul>

    <p v-if="errorTipos" class="error" role="alert">
      {{ errorCargaTipos }}
      <button type="button" class="enlace" @click="cargarTiposPadron">Reintentar</button>
    </p>

    <section class="table-options plegable" aria-label="Opciones de la tabla">
      <div class="group-option" role="group" aria-labelledby="agrupar-label">
        <span id="agrupar-label" class="option-label">Agrupar por</span>

        <label class="checkbox-option">
          <input v-model="filters.agruparPor" type="checkbox" />
          <span>Contribuyente</span>
        </label>
      </div>

      <div class="right-options">
        <div class="sort-option" role="group" aria-labelledby="orden-label">
          <span id="orden-label" class="option-label">Ordenar por</span>

          <div class="segmentado">
            <button
              v-for="opcion in opcionesOrden"
              :key="opcion.value"
              type="button"
              class="sort-button"
              :class="{ active: filters.ordenarPor === opcion.value }"
              :aria-pressed="filters.ordenarPor === opcion.value"
              @click="filters.ordenarPor = opcion.value"
            >
              {{ opcion.label }}
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.morosidad-filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-12);
}
.filters {
  display: grid;
  grid-template-columns: 2.5fr repeat(6, minmax(0, 1fr)) auto;
  align-items: end;
  gap: var(--espacio-12) var(--espacio-8);
}
.abrir-filtros {
  display: none;
}
.table-options,
.group-option,
.right-options,
.sort-option,
.checkbox-option,
.filtros-activos {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--espacio-8);
}
.table-options {
  justify-content: space-between;
}
.option-label {
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
  font-weight: 500;
}
.checkbox-option {
  min-height: 28px;
  color: var(--color-text);
  font-size: var(--texto-base);
  font-weight: 400;
}

/* Orden: botones unidos; el elegido se marca también con el grosor */
.segmentado {
  display: inline-flex;
}
.sort-button {
  min-height: var(--control-alto);
  padding: 0 var(--espacio-12);
  border: 1px solid var(--color-borde-control);
  background: var(--color-surface);
  color: var(--color-text-fuerte);
}
.sort-button + .sort-button {
  border-left: 0;
}
.sort-button:first-child {
  border-radius: var(--radius-sm) 0 0 var(--radius-sm);
}
.sort-button:last-child {
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
}
.sort-button.active {
  background: var(--color-primary-light);
  color: var(--color-primary);
  font-weight: 600;
}
.sort-button:focus-visible {
  position: relative;
}

/* Filtros aplicados */
.filtros-activos {
  margin: 0;
  padding: 0;
  list-style: none;
}
.filtros-activos li {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding-left: var(--espacio-8);
  border-radius: var(--radius-sm);
  background: var(--color-background);
  font-size: var(--texto-sm);
}
.filtros-activos span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.quitar {
  display: grid;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-primary);
}
.quitar svg {
  width: 16px;
  height: 16px;
}

@media (max-width: 1439px) {
  .filters {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .search-box {
    grid-column: 1 / -1;
  }
  .limpiar {
    justify-self: start;
  }
}
@media (pointer: coarse), (max-width: 599px) {
  .quitar {
    width: 44px;
    height: 44px;
  }
}
@media (max-width: 599px) {
  .filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .abrir-filtros {
    display: inline-flex;
    grid-column: 1 / -1;
  }
  .morosidad-filters:not(.abiertos) .plegable {
    display: none;
  }
}
</style>
