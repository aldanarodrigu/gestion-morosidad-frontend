<script setup lang="ts">
/** Alta y edición de un grupo. Trabaja sobre el borrador, que se conserva si algo falla. */
import { computed, onMounted, ref } from 'vue'
import { isAxiosError } from 'axios'
import DialogoConfirmacion from '@/shared/components/DialogoConfirmacion.vue'
import { vEnfocar } from '@/shared/directives/enfocar'
import { mensajeDeError, useAlSalir, useConsulta } from '@/shared/composables/useConsulta'
import { fechaHora } from '@/shared/utils/formato'
import {
  claveCuenta,
  listarCapturas,
  obtenerCaptura,
} from '@/modules/comparacion/services/capturaService'
import type { CapturaResumen } from '@/modules/comparacion/services/capturaService'
import { actualizarGrupo, crearGrupo, obtenerAvance } from '../services/seguimientoService'
import type { Grupo } from '../services/seguimientoService'
import { useBorradoresStore } from '../stores/borradores.store'
import { MAXIMO_CUENTAS } from '../utils/almacenBorradores'
import type { BorradorGrupo } from '../utils/almacenBorradores'
import AgregarPorFecha from './AgregarPorFecha.vue'
import SelectorCuentas from './SelectorCuentas.vue'

const props = defineProps<{ borrador: BorradorGrupo; recuperado?: boolean }>()
const emit = defineEmits<{ guardado: [grupo: Grupo]; cerrar: [] }>()

const borradores = useBorradoresStore()
const salida = useAlSalir()
const esNuevo = computed(() => props.borrador.grupoId === null)

const validando = ref(false)
const guardando = ref(false)
const error = ref('')
const errores = ref<{ nombre?: string; cuentas?: string }>({})
/** El grupo cambió en otro lado: se puede cargar esa versión en lugar del borrador. */
const conflicto = ref(false)
const confirmando = ref<'descartar' | 'recargar' | null>(null)
const recargando = ref(false)
const errorRecarga = ref('')

const {
  datos: capturas,
  error: errorCapturas,
  ejecutar: consultarCapturas,
} = useConsulta<CapturaResumen[]>()
const {
  cargando: cargandoBase,
  error: errorBase,
  ejecutar: consultarBase,
  detener: detenerBase,
} = useConsulta<Awaited<ReturnType<typeof obtenerCaptura>>>()
const baseElegida = ref<number | null>(props.borrador.capturaBaseId)
/** Cuentas que trajo la captura elegida: se reemplazan si se elige otra. */
let deLaBase = new Set<string>()

function cargarCapturas() {
  return consultarCapturas(
    (signal) => listarCapturas(signal),
    (e) => mensajeDeError(e, 'No se pudieron cargar las capturas.'),
  )
}
onMounted(() => {
  if (esNuevo.value) void cargarCapturas()
})

async function elegirBase() {
  const id = baseElegida.value
  if (id === null) {
    detenerBase()
    props.borrador.capturaBaseId = null
    return
  }
  const captura = await consultarBase(
    (signal) => obtenerCaptura(id, signal),
    (e) => mensajeDeError(e, 'No se pudo cargar la captura elegida.'),
  )
  if (!captura) return
  const propias = props.borrador.cuentas.filter((c) => !deLaBase.has(claveCuenta(c)))
  const yaElegidas = new Set(propias.map(claveCuenta))
  const agregadas = captura.cuentas.filter((c) => !yaElegidas.has(claveCuenta(c)))
  if (propias.length + agregadas.length > MAXIMO_CUENTAS) {
    errorBase.value = `Con esa captura se superan las ${MAXIMO_CUENTAS} cuentas. Quitá algunas y volvé a elegirla.`
    baseElegida.value = props.borrador.capturaBaseId
    return
  }
  deLaBase = new Set(agregadas.map(claveCuenta))
  props.borrador.cuentas = [
    ...propias,
    ...agregadas.map(({ cm, origen, nombre }) => ({ cm, origen, nombre })),
  ]
  props.borrador.capturaBaseId = id
}

async function guardar() {
  if (guardando.value || validando.value || cargandoBase.value) return
  const { grupoId, version, capturaBaseId } = props.borrador
  const nombre = props.borrador.nombre.trim()
  const cuentas = props.borrador.cuentas.map(({ cm, origen }) => ({ cm, origen }))
  error.value = ''
  conflicto.value = false
  errores.value = {
    nombre: nombre ? undefined : 'Ingresá un nombre para el grupo.',
    cuentas: cuentas.length ? undefined : 'Agregá al menos una cuenta.',
  }
  if (errores.value.nombre || errores.value.cuentas) return
  guardando.value = true
  try {
    const grupo =
      grupoId === null
        ? await crearGrupo(nombre, cuentas, capturaBaseId)
        : await actualizarGrupo(grupoId, nombre, cuentas, version)
    // Ya se guardó: el borrador se limpia aunque se haya salido de la pantalla
    if (borradores.grupo === props.borrador) borradores.grupo = null
    if (!salida.aborted) emit('guardado', grupo)
  } catch (e) {
    if (salida.aborted) return
    error.value = mensajeDeError(
      e,
      'No se pudo guardar el grupo. Tu borrador se conserva: revisá tus grupos antes de reintentar.',
    )
    if (grupoId !== null && isAxiosError(e) && e.response?.status === 409)
      await revisarConflicto(grupoId, version)
  } finally {
    guardando.value = false
  }
}

/** Un 409 puede ser por el nombre repetido: solo es conflicto si cambió la versión guardada. */
async function revisarConflicto(grupoId: number, version: number) {
  try {
    const { grupo } = await obtenerAvance(grupoId, salida)
    conflicto.value = grupo.version !== version
  } catch {
    // Queda el mensaje del guardado
  }
}

async function confirmar() {
  if (confirmando.value === 'descartar') return descartar()
  const id = props.borrador.grupoId
  if (id === null || recargando.value) return
  recargando.value = true
  errorRecarga.value = ''
  try {
    const avance = await obtenerAvance(id, salida)
    if (salida.aborted) return
    borradores.editarGrupo(
      avance.grupo,
      avance.cuentas.map(({ cm, origen, actual, inicial }) => ({
        cm,
        origen,
        nombre: (actual ?? inicial)?.nombre,
      })),
    )
    error.value = ''
    conflicto.value = false
    confirmando.value = null
  } catch (e) {
    if (!salida.aborted)
      errorRecarga.value = mensajeDeError(e, 'No se pudo cargar la versión guardada.')
  } finally {
    recargando.value = false
  }
}

function cancelar() {
  if (borradores.grupoModificado) confirmando.value = 'descartar'
  else descartar()
}
function descartar() {
  confirmando.value = null
  borradores.grupo = null
  emit('cerrar')
}
</script>

<template>
  <form
    v-enfocar
    class="panel panel-cuerpo formulario"
    aria-labelledby="titulo-grupo"
    novalidate
    @submit.prevent="guardar"
  >
    <header>
      <h2 id="titulo-grupo" class="panel-titulo">
        {{ esNuevo ? 'Nuevo grupo' : 'Editar grupo' }}
      </h2>
      <p v-if="recuperado" class="panel-subtitulo" role="status">
        Recuperamos lo que estabas armando. Todavía no está guardado.
      </p>
    </header>

    <fieldset :disabled="guardando">
      <div class="campo-form">
        <label for="grupo-nombre" class="requerido">Nombre del grupo</label>
        <input
          id="grupo-nombre"
          v-model="borrador.nombre"
          required
          maxlength="100"
          autocomplete="off"
          placeholder="Ej.: Clientes grandes"
          :aria-invalid="!!errores.nombre || undefined"
          :aria-describedby="errores.nombre ? 'grupo-nombre-error' : undefined"
        />
        <p v-if="errores.nombre" id="grupo-nombre-error" class="error-campo" role="alert">
          {{ errores.nombre }}
        </p>
      </div>

      <div v-if="esNuevo" class="campo-form">
        <label for="grupo-base">Crear desde una captura (opcional)</label>
        <select
          id="grupo-base"
          v-model="baseElegida"
          :disabled="!capturas || cargandoBase"
          aria-describedby="grupo-base-ayuda"
          @change="elegirBase"
        >
          <option :value="null">No usar una captura</option>
          <option v-for="c in capturas" :key="c.id" :value="c.id">
            {{ fechaHora(c.fecha) }} · {{ c.nombre }} · {{ c.cantidadCuentas }} CM
          </option>
        </select>
        <p id="grupo-base-ayuda" class="ayuda-texto">
          Agrega sus cuentas y mide el avance desde esa fecha. Si no elegís ninguna, se mide desde
          hoy.
        </p>
        <p v-if="cargandoBase" class="ayuda-texto" role="status">Cargando las cuentas…</p>
        <div v-if="errorCapturas" class="error-campo" role="alert">
          {{ errorCapturas }}
          <button type="button" class="boton" @click="cargarCapturas">Reintentar</button>
        </div>
        <div v-if="errorBase" class="error-campo" role="alert">
          {{ errorBase }}
          <button
            v-if="baseElegida !== borrador.capturaBaseId"
            type="button"
            class="boton"
            @click="elegirBase"
          >
            Reintentar
          </button>
        </div>
      </div>

      <div role="group" aria-labelledby="grupo-cuentas">
        <p id="grupo-cuentas" class="subtitulo requerido">Cuentas del grupo</p>
        <AgregarPorFecha v-model="borrador.cuentas" />
        <SelectorCuentas v-model="borrador.cuentas" v-model:validando="validando" />
        <p v-if="errores.cuentas" class="error-campo" role="alert">{{ errores.cuentas }}</p>
      </div>
    </fieldset>

    <p class="ayuda-texto">
      El grupo y su lista son privados. Si hay cuentas sin punto de partida, al guardar se crea una
      captura. Las capturas las ven todos los usuarios, con el nombre del grupo.
    </p>
    <p class="aviso-obligatorios">Los campos con * son obligatorios.</p>
    <div v-if="error" class="error" role="alert">
      <p>{{ error }}</p>
      <button v-if="conflicto" type="button" class="boton" @click="confirmando = 'recargar'">
        Cargar la versión guardada
      </button>
    </div>
    <div class="acciones">
      <button type="button" class="boton" :disabled="guardando" @click="cancelar">Cancelar</button>
      <button
        type="submit"
        class="boton boton-primario"
        :disabled="guardando || validando || cargandoBase"
      >
        {{ guardando ? 'Guardando...' : 'Guardar y ver seguimiento' }}
      </button>
    </div>
  </form>

  <DialogoConfirmacion
    :abierto="confirmando !== null"
    :titulo="confirmando === 'recargar' ? 'Cargar la versión guardada' : 'Descartar cambios'"
    :texto-confirmar="confirmando === 'recargar' ? 'Cargar versión guardada' : 'Descartar'"
    texto-procesando="Cargando..."
    texto-cancelar="Seguir editando"
    :procesando="recargando"
    :error="errorRecarga"
    clase-confirmar="confirmar-descarte"
    @confirmar="confirmar"
    @cancelar="confirmando = null"
  >
    <p>Se va a perder lo que cambiaste y todavía no guardaste.</p>
  </DialogoConfirmacion>
</template>

<style scoped>
.formulario,
fieldset {
  display: grid;
  gap: var(--spacing-md);
  min-width: 0;
}
fieldset {
  margin: 0;
  padding: 0;
  border: 0;
}
.subtitulo {
  margin-bottom: var(--spacing-sm);
  font-size: var(--texto-base);
  font-weight: 600;
}
.error {
  display: grid;
  justify-items: start;
  gap: var(--spacing-sm);
  font-size: var(--texto-base);
}
.acciones {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--spacing-sm);
}
@media (max-width: 599px) {
  .acciones .boton {
    flex: 1 1 100%;
    min-height: 44px;
  }
  .acciones .boton-primario {
    order: -1;
  }
}
</style>
