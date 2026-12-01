<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { mensajeDeError, useConsulta } from '@/shared/composables/useConsulta'
import AvisoCarga from '@/shared/components/esqueleto/AvisoCarga.vue'
import FechaSincronizacion from '@/shared/components/FechaSincronizacion.vue'
import SkeletonBloque from '@/shared/components/esqueleto/SkeletonBloque.vue'
import { useEsqueleto } from '@/shared/composables/useEsqueleto'
import { useAuthStore } from '@/modules/autenticacion/stores/auth.store'
import {
  claseSegmento,
  fechaHora,
  importe as formatoImporte,
  origen as nombreOrigen,
} from '@/shared/utils/formato'
import type { DeudaApi } from '@/modules/cartera/types/cartera'
import {
  obtenerAccionesDisponibles,
  obtenerGestiones,
  guardarGestion,
} from '../services/gestionService'
import type { GestionResponse } from '../services/gestionService'
import { etiquetaResultado, resultadosGestion, validarGestion } from '../utils/gestion'
import { tieneContenido, useBorradoresGestionStore } from '../stores/borradoresGestion.store'

const auth = useAuthStore()
const borradores = useBorradoresGestionStore()
const puedeRegistrar = computed(() => auth.tieneRol('NOTIFICADOR'))
const props = defineProps<{ deudas: DeudaApi[]; deudaInicialId?: number }>()
const emit = defineEmits<{
  registrada: [deudaId: number]
  cantidad: [total: number | null]
  /** Se eligió otra deuda en el selector; la ficha la abre igual que desde Padrones. */
  seleccionar: [deudaId: number]
}>()
const deudaId = ref<number | null>(null)
const gestiones = ref<GestionResponse[]>([])
const acciones = ref<DeudaApi['accionesSugeridas']>([])
/** Gestión sin guardar de la deuda elegida; si existe, el formulario está abierto. */
const borrador = computed(() => (deudaId.value ? borradores.borradores[deudaId.value] : undefined))
const recuperado = ref(false)
const {
  cargando,
  error: errorCarga,
  ejecutar,
  detener,
} = useConsulta<[GestionResponse[], DeudaApi['accionesSugeridas']]>()
const esqueleto = useEsqueleto(() => cargando.value)
const guardando = computed(() => borrador.value?.guardando ?? false)
const formulario = computed(() => !!borrador.value)
const errorFormulario = computed(() => borrador.value?.error ?? '')
const ACCION_NO_DISPONIBLE = 'La acción elegida ya no está disponible. Elegí otra.'
// La validación compartida devuelve un mensaje; acá se ubica junto al campo que lo causó.
const CAMPO_DEL_ERROR: Record<string, 'accion' | 'resultado' | 'observacion'> = {
  'Seleccioná una acción.': 'accion',
  [ACCION_NO_DISPONIBLE]: 'accion',
  'Seleccioná un resultado.': 'resultado',
  'La observación no puede superar los 255 caracteres.': 'observacion',
}
const campoConError = computed(() => CAMPO_DEL_ERROR[errorFormulario.value])
const mensaje = ref('')
const raiz = ref<HTMLElement | null>(null)
const confirmacion = ref<HTMLElement | null>(null)
const avisoError = ref<HTMLElement | null>(null)
const botonRegistrar = ref<HTMLButtonElement | null>(null)
const campoAccion = ref<HTMLSelectElement | null>(null)
/**
 * Lleva el foco (y la vista) a lo que se acaba de mostrar, salvo que el usuario ya esté en otra
 * parte de la aplicación.
 */
async function enfocar(destino: () => HTMLElement | null) {
  await nextTick()
  const actual = document.activeElement
  if (!actual || actual === document.body || raiz.value?.contains(actual)) destino()?.focus()
}
const desde = ref('')
const hasta = ref('')
const masAntiguasPrimero = ref(false)
/** Solo en móvil: ahí los filtros se abren con un botón, para que el historial quede más arriba. */
const filtrosAbiertos = ref(false)
// se compara solo el dia (YYYY-MM-DD), las fechas vienen en hora local
const gestionesVisibles = computed(() => {
  const filtradas = gestiones.value.filter((g) => {
    const dia = g.fecha.slice(0, 10)
    return (!desde.value || dia >= desde.value) && (!hasta.value || dia <= hasta.value)
  })
  return [...filtradas].sort((a, b) =>
    masAntiguasPrimero.value ? a.fecha.localeCompare(b.fecha) : b.fecha.localeCompare(a.fecha),
  )
})
const hayFiltroFecha = computed(() => Boolean(desde.value || hasta.value))
function limpiarFiltroFecha() {
  desde.value = ''
  hasta.value = ''
}
const deudaSeleccionada = computed(() => props.deudas.find((d) => d.id === deudaId.value))
const mensajeError = mensajeDeError
async function cargar() {
  recuperado.value = !!borrador.value && tieneContenido(borrador.value)
  gestiones.value = []
  acciones.value = []
  mensaje.value = ''
  limpiarFiltroFecha()
  emit('cantidad', null)
  // Sin deuda elegida no hay historial que pedir
  const id = deudaId.value
  if (!id) return detener()
  const respuesta = await ejecutar(
    (signal) => Promise.all([obtenerGestiones(id, signal), obtenerAccionesDisponibles(id, signal)]),
    (e) => mensajeError(e, 'No se pudieron cargar las gestiones. Intentá nuevamente.'),
  )
  if (!respuesta) return
  const [historial, disponibles] = respuesta
  gestiones.value = historial
  emit('cantidad', historial.length)
  acciones.value = disponibles
  const pendiente = borrador.value
  if (pendiente?.accionId && !disponibles.some((a) => a.id === pendiente.accionId)) {
    pendiente.accionId = null
    pendiente.error = ACCION_NO_DISPONIBLE
  }
  mostrarRegistrada()
}
/** Muestra la gestión recién guardada, aunque se haya cambiado de pestaña mientras se enviaba. */
function mostrarRegistrada() {
  const creada = deudaId.value ? borradores.tomarRegistrada(deudaId.value) : undefined
  if (!creada) return false
  if (!gestiones.value.some((g) => g.id === creada.id)) {
    gestiones.value = [creada, ...gestiones.value]
    emit('cantidad', gestiones.value.length)
  }
  // Sin filtros y con las más recientes primero, la gestión nueva queda siempre a la vista
  limpiarFiltroFecha()
  masAntiguasPrimero.value = false
  mensaje.value = 'Gestión registrada correctamente.'
  return true
}
watch(
  () => [props.deudas.map((d) => d.id).join(','), props.deudaInicialId],
  () => {
    const inicial = props.deudas.find((d) => d.id === props.deudaInicialId)
    deudaId.value = inicial?.id ?? (props.deudas.length === 1 ? props.deudas[0]!.id : null)
  },
  { immediate: true },
)
watch(
  deudaId,
  (_actual, anterior) => {
    borradores.descartarSiEstaVacio(anterior)
    void cargar()
  },
  { immediate: true },
)
watch(
  () => (deudaId.value ? borradores.registradas[deudaId.value] : undefined),
  (creada) => {
    // Si el historial se está cargando o falló, se muestra cuando termine de cargar
    if (!creada || cargando.value || errorCarga.value) return
    if (mostrarRegistrada()) void enfocar(() => confirmacion.value)
  },
)
onBeforeUnmount(() => borradores.descartarSiEstaVacio(deudaId.value))
function abrirFormulario() {
  if (!puedeRegistrar.value || !deudaId.value) return
  mensaje.value = ''
  recuperado.value = false
  borradores.abrir(deudaId.value)
  void enfocar(() => campoAccion.value)
}
function cancelar() {
  if (deudaId.value) borradores.descartar(deudaId.value)
  void enfocar(() => botonRegistrar.value)
}
async function guardar() {
  const id = deudaId.value
  const actual = borrador.value
  if (!id || !actual || actual.guardando || !puedeRegistrar.value) return
  const { accionId, resultado, observacion } = actual
  actual.error = validarGestion(id, accionId, resultado, observacion)
  if (actual.error || !accionId || !resultado) return
  actual.guardando = true
  try {
    const creada = await guardarGestion({
      deudaId: id,
      accionId,
      resultado,
      observacion: observacion.trim() || null,
    })
    borradores.confirmar(id, actual, creada)
    emit('registrada', id)
  } catch (e) {
    actual.error = mensajeError(
      e,
      'No se pudo guardar la gestión. Revisá el historial antes de reintentar si se perdió la conexión.',
    )
    if (deudaId.value === id) void enfocar(() => avisoError.value)
  } finally {
    actual.guardando = false
  }
}
const fecha = fechaHora
function elegirDeuda(evento: Event) {
  const id = Number((evento.target as HTMLSelectElement).value)
  if (props.deudas.some((d) => d.id === id) && id !== deudaId.value) emit('seleccionar', id)
}
function descripcionDeuda(deuda: DeudaApi) {
  const origen = nombreOrigen(deuda.padron.origen)
  return `CM ${deuda.padron.cm} · ${origen} · Padrón ${deuda.padron.numeroPadron || '—'} · ${formatoImporte(deuda.importe)}`
}
function tributos(deuda: DeudaApi) {
  return (
    deuda.tributos.map((t) => t.descripcion || t.codigo).join(', ') || 'Sin tributos informados'
  )
}
</script>

<template>
  <section
    ref="raiz"
    class="gestiones"
    aria-label="Gestiones de la deuda"
    :aria-busy="cargando || undefined"
  >
    <AvisoCarga :activo="cargando" texto="Cargando gestiones" />
    <!-- La cuenta elegida y sus datos. Con varias, se cambia acá mismo. -->
    <div v-if="deudas.length" class="contexto-deuda">
      <div class="cuenta">
        <template v-if="deudas.length > 1">
          <label for="gestion-deuda">Cuenta</label>
          <select
            id="gestion-deuda"
            :value="deudaId ?? ''"
            :disabled="guardando"
            @change="elegirDeuda"
          >
            <option value="" disabled>Elegí la deuda o el padrón a gestionar</option>
            <option v-for="deuda in deudas" :key="deuda.id" :value="deuda.id">
              {{ descripcionDeuda(deuda) }}
            </option>
          </select>
        </template>
        <p v-else-if="deudaSeleccionada" class="cuenta-unica">
          <span class="ayuda">Cuenta</span> {{ descripcionDeuda(deudaSeleccionada) }}
        </p>
      </div>
      <button
        v-if="
          puedeRegistrar &&
          deudaSeleccionada &&
          !formulario &&
          !errorCarga &&
          (cargando || acciones.length)
        "
        ref="botonRegistrar"
        class="boton boton-primario registrar"
        type="button"
        :disabled="cargando"
        @click="abrirFormulario"
      >
        Registrar gestión
      </button>
      <div v-if="deudaSeleccionada" class="datos-cuenta">
        <strong v-if="deudas.length > 1" class="cuenta-importe">{{
          formatoImporte(deudaSeleccionada.importe)
        }}</strong>
        <strong
          class="cuenta-segmento"
          :class="claseSegmento(deudaSeleccionada.segmentoMora?.nombre)"
          >{{ deudaSeleccionada.segmentoMora?.nombre || 'Sin segmento' }}</strong
        >
        <span>{{ tributos(deudaSeleccionada) }}</span>
        <FechaSincronizacion
          class="actualizacion-padron"
          :fechas="[deudaSeleccionada.fechaSincronizacion]"
          etiqueta="Cuenta sincronizada"
        />
      </div>
    </div>
    <p v-if="!deudas.length" class="vacio">No hay deudas disponibles.</p>
    <p v-else-if="!deudaSeleccionada" class="vacio">
      Elegí arriba la deuda o el padrón para ver su historial y registrar gestiones.
    </p>
    <template v-else-if="cargando">
      <div v-if="esqueleto" class="historial-esqueleto" aria-hidden="true">
        <SkeletonBloque v-for="n in 4" :key="n" forma="rect" alto="36px" />
      </div>
    </template>
    <div v-else-if="errorCarga" role="alert" class="alerta">
      <p>{{ errorCarga }}</p>
      <button type="button" class="boton" @click="cargar">Reintentar</button>
    </div>
    <template v-else>
      <p v-if="mensaje" ref="confirmacion" role="status" class="confirmacion" tabindex="-1">
        {{ mensaje }}
      </p>
      <p v-if="puedeRegistrar && !acciones.length" class="ayuda">
        No hay acciones disponibles para el segmento de esta deuda.
      </p>
      <form v-if="borrador && puedeRegistrar" class="formulario" @submit.prevent="guardar">
        <h2>Registrar gestión</h2>
        <p v-if="recuperado" class="ayuda" role="status">
          Recuperamos lo que estabas escribiendo. Todavía no está guardado.
        </p>
        <div class="campos">
          <div>
            <label for="gestion-accion" class="requerido">Acción realizada</label>
            <select
              id="gestion-accion"
              ref="campoAccion"
              v-model="borrador.accionId"
              required
              :disabled="guardando"
              :aria-invalid="campoConError === 'accion'"
              :aria-describedby="campoConError === 'accion' ? 'gestion-error' : undefined"
            >
              <option disabled :value="null">Seleccioná una acción</option>
              <option v-for="accion in acciones" :key="accion.id" :value="accion.id">
                {{ accion.nombre }}
              </option>
            </select>
            <p
              v-if="campoConError === 'accion'"
              id="gestion-error"
              role="alert"
              class="error-campo"
            >
              {{ errorFormulario }}
            </p>
          </div>
          <div>
            <label for="gestion-resultado" class="requerido">Respuesta del contribuyente</label>
            <select
              id="gestion-resultado"
              v-model="borrador.resultado"
              required
              :disabled="guardando"
              :aria-invalid="campoConError === 'resultado'"
              :aria-describedby="campoConError === 'resultado' ? 'gestion-error' : undefined"
            >
              <option disabled value="">Seleccioná un resultado</option>
              <option v-for="opcion in resultadosGestion" :key="opcion.value" :value="opcion.value">
                {{ opcion.label }}
              </option>
            </select>
            <p
              v-if="campoConError === 'resultado'"
              id="gestion-error"
              role="alert"
              class="error-campo"
            >
              {{ errorFormulario }}
            </p>
          </div>
        </div>
        <label for="gestion-observacion">Observaciones</label>
        <textarea
          id="gestion-observacion"
          v-model="borrador.observacion"
          rows="4"
          maxlength="255"
          :disabled="guardando"
          placeholder="Notas sobre la gestión realizada..."
          :aria-invalid="campoConError === 'observacion'"
          :aria-describedby="campoConError === 'observacion' ? 'gestion-error' : undefined"
        />
        <p class="contador">{{ borrador.observacion.length }}/255</p>
        <p
          v-if="campoConError === 'observacion'"
          id="gestion-error"
          role="alert"
          class="error-campo"
        >
          {{ errorFormulario }}
        </p>
        <p
          v-else-if="errorFormulario && !campoConError"
          ref="avisoError"
          role="alert"
          class="error"
          tabindex="-1"
        >
          {{ errorFormulario }}
        </p>
        <p class="aviso-obligatorios">Los campos con * son obligatorios.</p>
        <div class="botones">
          <button type="button" class="boton" :disabled="guardando" @click="cancelar">
            Cancelar
          </button>
          <button type="submit" class="boton boton-primario" :disabled="guardando">
            {{ guardando ? 'Guardando...' : 'Guardar gestión' }}
          </button>
        </div>
      </form>
      <header class="cabecera-historial">
        <h2>Historial</h2>
        <button
          v-if="gestiones.length > 1"
          type="button"
          class="boton abrir-filtros"
          :aria-expanded="filtrosAbiertos"
          aria-controls="filtros-historial"
          @click="filtrosAbiertos = !filtrosAbiertos"
        >
          {{ hayFiltroFecha ? 'Filtrar y ordenar (fechas aplicadas)' : 'Filtrar y ordenar' }}
        </button>
        <div
          v-if="gestiones.length > 1"
          id="filtros-historial"
          class="filtro-fecha"
          :class="{ abierto: filtrosAbiertos }"
        >
          <label>Desde<input v-model="desde" type="date" :max="hasta || undefined" /></label>
          <label>Hasta<input v-model="hasta" type="date" :min="desde || undefined" /></label>
          <label class="orden"
            >Orden<select v-model="masAntiguasPrimero">
              <option :value="false">Más recientes primero</option>
              <option :value="true">Más antiguas primero</option>
            </select></label
          >
          <button v-if="hayFiltroFecha" type="button" class="enlace" @click="limpiarFiltroFecha">
            Quitar fechas
          </button>
        </div>
      </header>
      <div
        v-if="gestionesVisibles.length"
        class="tabla-contenedor-datos"
        role="group"
        aria-label="Historial de gestiones"
        tabindex="0"
      >
        <table
          class="tabla-datos tabla-apilable historial"
          role="table"
          aria-label="Historial de gestiones de esta deuda"
        >
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Fecha</th>
              <th scope="col" role="columnheader">Acción</th>
              <th scope="col" role="columnheader">Respuesta</th>
              <th scope="col" role="columnheader">Observación</th>
              <th scope="col" role="columnheader">Usuario</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            <tr v-for="gestion in gestionesVisibles" :key="gestion.id" class="gestion" role="row">
              <td role="cell" class="fecha">
                <time :datetime="gestion.fecha">{{ fecha(gestion.fecha) }}</time>
              </td>
              <td role="cell">
                <span class="accion">{{ gestion.accionNombre }}</span>
                <small v-if="gestion.tributos.length">{{
                  gestion.tributos.map((t) => t.descripcion || t.codigo).join(', ')
                }}</small>
              </td>
              <td role="cell" data-etiqueta="Respuesta">
                {{ etiquetaResultado(gestion.resultado) }}
              </td>
              <td role="cell" class="observacion">
                {{ gestion.observacion || 'Sin observaciones.' }}
              </td>
              <td role="cell" class="autor" data-etiqueta="Usuario">
                {{ gestion.usuarioNombre || 'Autor no registrado' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else-if="gestiones.length" class="vacio">No hay gestiones entre esas fechas.</p>
      <p v-else class="vacio">Todavía no se registraron gestiones para esta deuda.</p>
    </template>
  </section>
</template>

<style scoped>
.gestiones {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-16);
  font-size: var(--texto-base);
}
h2 {
  font-size: var(--texto-seccion);
  font-weight: 600;
}
label {
  display: block;
  margin-bottom: var(--espacio-8);
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
  font-weight: 500;
}

/* Cuenta elegida */
.contexto-deuda {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--espacio-8) var(--espacio-16);
  padding-bottom: var(--espacio-16);
  border-bottom: 1px solid var(--color-border);
}
.cuenta {
  display: flex;
  align-items: center;
  gap: var(--espacio-12);
  min-width: 0;
}
.cuenta label {
  margin: 0;
}
.cuenta select {
  flex: 0 1 480px;
  min-width: 0;
}
.cuenta-unica {
  overflow-wrap: anywhere;
}
.datos-cuenta {
  display: flex;
  grid-column: 1 / -1;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px var(--espacio-16);
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
  font-variant-numeric: tabular-nums;
}
.cuenta-importe {
  color: var(--color-text);
  font-size: var(--texto-base);
}
.cuenta-segmento {
  color: var(--color-text-fuerte);
}
/* Solo la mora más grave lleva color, siempre junto con su nombre */
.cuenta-segmento.tardia {
  color: var(--color-error);
}
.formulario > .ayuda {
  margin-bottom: var(--espacio-12);
}
.formulario select,
textarea {
  width: 100%;
}
.contador {
  margin: var(--espacio-4) 0;
  text-align: right;
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}

/* Historial */
.cabecera-historial,
.filtro-fecha {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--espacio-8) var(--espacio-12);
}
.cabecera-historial {
  justify-content: space-between;
}
.abrir-filtros {
  display: none;
}
.filtro-fecha label {
  display: flex;
  align-items: center;
  gap: var(--espacio-8);
  margin: 0;
}
.filtro-fecha :is(input, select) {
  min-width: 0;
}
.historial-esqueleto {
  display: grid;
  gap: var(--espacio-8);
}
.historial > tbody > tr > td {
  vertical-align: top;
}
.fecha {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.accion {
  font-weight: 500;
}
.observacion {
  width: 40%;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.autor {
  min-width: 160px;
  overflow-wrap: anywhere;
}
@media (max-width: 899px) {
  .historial > tbody > tr > .observacion {
    grid-column: 1 / -1;
    width: auto;
  }
}
@media (max-width: 599px) {
  .contexto-deuda {
    grid-template-columns: minmax(0, 1fr);
  }
  .cuenta select {
    flex: 1;
  }
  .datos-cuenta {
    grid-row: 2;
  }
  .registrar {
    width: 100%;
    min-height: 44px;
  }
  .abrir-filtros {
    display: inline-flex;
    min-height: 44px;
  }
  .filtro-fecha:not(.abierto) {
    display: none;
  }
  .filtro-fecha.abierto {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
  }
  .filtro-fecha label {
    display: grid;
    gap: var(--espacio-4);
  }
  .filtro-fecha :is(input, select) {
    width: 100%;
    min-height: 44px;
    padding-inline: var(--espacio-8);
  }
  .filtro-fecha .orden {
    grid-column: 1 / -1;
  }
  .filtro-fecha .enlace {
    min-height: 44px;
    text-align: left;
  }
}
</style>
