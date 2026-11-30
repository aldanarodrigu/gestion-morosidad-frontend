<script setup lang="ts">
/**
 * Agrega al grupo cuentas con deuda iniciada en un rango de fechas, con los mismos criterios que
 * el filtro «Deuda desde / hasta» de Cartera. La lista queda fija: no se actualiza sola después.
 */
import { computed, nextTick, reactive, ref, useId, watch } from 'vue'
import { mensajeDeError, useConsulta } from '@/shared/composables/useConsulta'
import { fecha, importe, numero, origen as nombreOrigen } from '@/shared/utils/formato'
import { obtenerCartera, obtenerTiposPadron } from '@/modules/cartera/services/carteraService'
import { rangoFechasInvalido } from '@/modules/cartera/rangoFechas'
import type { CarteraItem, PaginaResponse } from '@/modules/cartera/types/cartera'
import { claveCuenta } from '@/modules/comparacion/services/capturaService'
import { MAXIMO_CUENTAS } from '../utils/almacenBorradores'
import type { CuentaSeleccionada } from '../utils/almacenBorradores'

const seleccion = defineModel<CuentaSeleccionada[]>({ required: true })

const id = useId()
const abierto = ref(false)
const primerCampo = ref<HTMLInputElement | null>(null)
const avisoAgregadas = ref<HTMLElement | null>(null)
const filtros = reactive({ desde: '', hasta: '', origen: '', segmento: '', tipoPadron: '' })
const errorFechas = ref('')
const mensaje = ref('')

const { datos, cargando, error, ejecutar, detener } = useConsulta<PaginaResponse<CarteraItem>>()
const { datos: tipos, error: errorTipos, ejecutar: consultarTipos } = useConsulta<string[]>()
let ultimaPagina = 0

function cargarTipos() {
  return consultarTipos(
    (signal) => obtenerTiposPadron(signal),
    'No se pudieron cargar los PadTipo.',
  )
}
async function alternar() {
  abierto.value = !abierto.value
  if (!abierto.value) return
  if (!tipos.value) void cargarTipos()
  await nextTick()
  primerCampo.value?.focus()
}

// Si cambia un filtro, los resultados anteriores ya no corresponden
watch(filtros, () => {
  detener()
  datos.value = undefined
  errorFechas.value = ''
  mensaje.value = ''
})

function buscar(pagina = 0) {
  mensaje.value = ''
  errorFechas.value =
    !filtros.desde && !filtros.hasta
      ? 'Elegí al menos una fecha.'
      : rangoFechasInvalido(filtros)
        ? 'La fecha hasta debe ser igual o posterior a la fecha desde.'
        : ''
  if (errorFechas.value) return
  ultimaPagina = pagina
  // Con el máximo por página, todo lo que entra en un grupo llega en una sola consulta
  return ejecutar(
    (signal) => obtenerCartera(pagina, MAXIMO_CUENTAS, { ...filtros }, signal),
    (e) => mensajeDeError(e, 'No se pudieron buscar las cuentas.'),
    { limpiar: true },
  )
}

const cuentas = computed(() =>
  (datos.value?.contenido ?? []).map((item) => {
    const cuenta: CuentaSeleccionada = {
      cm: item.cm,
      origen: item.origen === 'SUCIVE' ? 'SUCIVE' : 'INTENDENCIA',
      nombre: item.contribuyente,
    }
    return { item, cuenta, clave: claveCuenta(cuenta) }
  }),
)
const elegidas = computed(() => new Set(seleccion.value.map(claveCuenta)))
const libres = computed(() => MAXIMO_CUENTAS - seleccion.value.length)
const total = computed(() => datos.value?.totalElementos ?? 0)
const unaPagina = computed(() => (datos.value?.totalPaginas ?? 0) <= 1)
const porAgregar = computed(() => cuentas.value.filter((c) => !elegidas.value.has(c.clave)))
/** Solo se agregan todas si están todas a la vista y entran: nunca una parte sin avisar. */
const entranTodas = computed(() => unaPagina.value && porAgregar.value.length <= libres.value)

function cambiar(cuenta: CuentaSeleccionada) {
  mensaje.value = ''
  const clave = claveCuenta(cuenta)
  if (elegidas.value.has(clave))
    seleccion.value = seleccion.value.filter((c) => claveCuenta(c) !== clave)
  else if (libres.value > 0) seleccion.value = [...seleccion.value, cuenta]
}

async function agregarTodas() {
  const nuevas = porAgregar.value.map((c) => c.cuenta)
  if (!nuevas.length || !entranTodas.value) return
  seleccion.value = [...seleccion.value, ...nuevas]
  mensaje.value =
    nuevas.length === 1 ? 'Se agregó 1 cuenta.' : `Se agregaron ${nuevas.length} cuentas.`
  // El botón desaparece: el foco pasa al aviso
  await nextTick()
  avisoAgregadas.value?.focus()
}

/** Enter en un campo busca o no hace nada, pero nunca guarda el grupo. */
function alPresionarEnter(evento: KeyboardEvent) {
  const campo = evento.target
  if (!(campo instanceof HTMLInputElement)) return
  evento.preventDefault()
  if (campo.type === 'date') void buscar()
}
</script>

<template>
  <div class="por-fecha">
    <button
      type="button"
      class="boton"
      :aria-expanded="abierto"
      :aria-controls="`${id}-panel`"
      @click="alternar"
    >
      {{ abierto ? 'Ocultar agregar por fecha' : 'Agregar por fecha' }}
    </button>

    <div
      v-show="abierto"
      :id="`${id}-panel`"
      class="contenido"
      role="group"
      aria-label="Agregar cuentas por fecha"
      @keydown.enter="alPresionarEnter"
    >
      <p :id="`${id}-ayuda`" class="ayuda-texto">
        Busca por el inicio de la deuda impaga más antigua de cada cuenta, como en Cartera. Solo
        incluye cuentas con deuda. Las que entren después en ese rango no se agregan solas.
      </p>
      <div class="grilla-formulario">
        <label class="campo-form"
          >Deuda desde
          <input
            ref="primerCampo"
            v-model="filtros.desde"
            type="date"
            :max="filtros.hasta || undefined"
            :aria-invalid="!!errorFechas || undefined"
            :aria-describedby="errorFechas ? `${id}-error` : `${id}-ayuda`"
          />
        </label>
        <label class="campo-form"
          >Deuda hasta
          <input
            v-model="filtros.hasta"
            type="date"
            :min="filtros.desde || undefined"
            :aria-invalid="!!errorFechas || undefined"
            :aria-describedby="errorFechas ? `${id}-error` : `${id}-ayuda`"
          />
        </label>
        <label class="campo-form"
          >Origen
          <select v-model="filtros.origen">
            <option value="">Todos</option>
            <option value="intendencia">Intendencia</option>
            <option value="sucive">SUCIVE</option>
          </select>
        </label>
        <label class="campo-form"
          >Segmento
          <select v-model="filtros.segmento">
            <option value="">Todos</option>
            <option value="temprana">Mora Temprana</option>
            <option value="inicial">Mora Inicial</option>
            <option value="tardia">Mora Tardía</option>
          </select>
        </label>
        <label class="campo-form"
          >PadTipo
          <select v-model="filtros.tipoPadron" :disabled="!tipos">
            <option value="">Todos</option>
            <option v-for="tipo in tipos" :key="tipo" :value="tipo">{{ tipo }}</option>
          </select>
        </label>
        <button
          type="button"
          class="boton boton-control buscar-fecha"
          :disabled="cargando"
          @click="buscar()"
        >
          {{ cargando ? 'Buscando...' : 'Buscar' }}
        </button>
      </div>
      <p v-if="errorFechas" :id="`${id}-error`" class="error-campo" role="alert">
        {{ errorFechas }}
      </p>
      <p v-if="errorTipos" class="error-campo" role="alert">
        {{ errorTipos }}
        <button type="button" class="boton" @click="cargarTipos">Reintentar</button>
      </p>

      <div v-if="error" class="error-campo" role="alert">
        {{ error }}
        <button type="button" class="boton" @click="buscar(ultimaPagina)">Reintentar</button>
      </div>
      <p class="resumen" role="status">
        <template v-if="cargando">Buscando cuentas…</template>
        <template v-else-if="datos && !total"
          >No hay cuentas con deuda en ese rango y con esos filtros.</template
        >
        <template v-else-if="datos">
          {{ numero(total) }} {{ total === 1 ? 'cuenta encontrada' : 'cuentas encontradas' }}.
          <template v-if="unaPagina && !porAgregar.length">Ya están todas en el grupo.</template>
          <template v-else-if="!entranTodas">
            No se pueden agregar todas juntas:
            {{
              libres === 0
                ? 'el grupo está completo.'
                : libres === 1
                  ? 'queda 1 lugar.'
                  : `quedan ${libres} lugares.`
            }}
            Achicá el rango, sumá filtros o elegí algunas.
          </template>
        </template>
      </p>
      <p v-if="mensaje" ref="avisoAgregadas" class="agregadas" role="status" tabindex="-1">
        {{ mensaje }}
      </p>

      <template v-if="cuentas.length">
        <button
          v-if="entranTodas && porAgregar.length"
          type="button"
          class="boton agregar-todas"
          @click="agregarTodas"
        >
          {{
            porAgregar.length === 1
              ? 'Agregar 1 cuenta'
              : porAgregar.length === total
                ? `Agregar las ${total}`
                : `Agregar las ${porAgregar.length} que faltan`
          }}
        </button>
        <ul class="cuentas" aria-label="Cuentas encontradas por fecha">
          <li v-for="{ item, cuenta, clave } in cuentas" :key="clave">
            <label>
              <input
                type="checkbox"
                :checked="elegidas.has(clave)"
                :disabled="!libres && !elegidas.has(clave)"
                @change="cambiar(cuenta)"
              />
              <span class="datos">
                <strong>{{ item.contribuyente || 'Sin nombre informado' }}</strong>
                <span
                  >CM {{ cuenta.cm }} · {{ nombreOrigen(cuenta.origen) }} · Padrón
                  {{ item.numeroPadron || '—' }} · Desde {{ fecha(item.deudaDesde) }}</span
                >
              </span>
              <span class="importe">{{ importe(item.deuda) }}</span>
            </label>
          </li>
        </ul>
        <!-- Sin PaginacionTabla: su formulario quedaría dentro del formulario del grupo -->
        <div v-if="datos && !unaPagina" class="paginas">
          <button
            type="button"
            class="boton"
            :disabled="datos.pagina === 0"
            @click="buscar(datos.pagina - 1)"
          >
            Anterior
          </button>
          <span>Página {{ numero(datos.pagina + 1) }} de {{ numero(datos.totalPaginas) }}</span>
          <button
            type="button"
            class="boton"
            :disabled="datos.pagina + 1 >= datos.totalPaginas"
            @click="buscar(datos.pagina + 1)"
          >
            Siguiente
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.por-fecha {
  display: grid;
  justify-items: start;
  gap: var(--spacing-sm);
  min-width: 0;
  margin-bottom: var(--spacing-md);
}
.contenido {
  display: grid;
  justify-items: start;
  gap: var(--spacing-sm);
  width: 100%;
  min-width: 0;
  padding: var(--spacing-md);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-secondary);
}
.contenido > .grilla-formulario,
.cuentas {
  width: 100%;
}
.grilla-formulario {
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 160px), 1fr));
}
.resumen,
.paginas,
.agregadas {
  color: var(--color-text-fuerte);
  font-size: var(--texto-sm);
}
.agregadas {
  color: var(--color-temprana);
  font-weight: 600;
}
.agregadas:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.resumen:empty {
  display: none;
}
.cuentas {
  max-height: 320px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  list-style: none;
}
.cuentas li + li {
  border-top: 1px solid var(--color-border);
}
.cuentas label {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  padding: 8px 12px;
  cursor: pointer;
}
.cuentas input {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
}
.cuentas input:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.datos {
  display: grid;
  flex: 1;
  min-width: 0;
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
  overflow-wrap: anywhere;
}
.datos strong {
  color: var(--color-text);
  font-size: var(--texto-base);
}
.importe {
  flex-shrink: 0;
  font-size: var(--texto-base);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.paginas {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-sm) var(--spacing-md);
}
@media (max-width: 599px) {
  .boton {
    min-height: 44px;
  }
  .contenido {
    padding: 12px;
  }
  .cuentas label {
    flex-wrap: wrap;
  }
  .importe {
    width: 100%;
    padding-left: 30px;
  }
}
</style>
