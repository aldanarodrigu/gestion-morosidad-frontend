<script setup lang="ts">
/** Mis grupos: abre solo el último usado y permite crear, editar y ver el avance con un clic. */
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PaginaLayout from '@/shared/layouts/PaginaLayout.vue'
import DialogoConfirmacion from '@/shared/components/DialogoConfirmacion.vue'
import EstadoConsulta from '@/shared/components/EstadoConsulta.vue'
import SkeletonBloque from '@/shared/components/esqueleto/SkeletonBloque.vue'
import { mensajeDeError, useAlSalir, useConsulta } from '@/shared/composables/useConsulta'
import {
  eliminarGrupo,
  guardarCapturaGrupo,
  listarGrupos,
  obtenerAvance,
  registrarUso,
} from '../services/seguimientoService'
import type { Avance, Grupo } from '../services/seguimientoService'
import { useBorradoresStore } from '../stores/borradores.store'
import AvanceGrupo from '../components/AvanceGrupo.vue'
import GrupoFormulario from '../components/GrupoFormulario.vue'

const route = useRoute()
const router = useRouter()
const borradores = useBorradoresStore()
const salida = useAlSalir()
// Solo se avisa si el borrador ya existía al entrar
const recuperado = ref(borradores.grupo !== null && borradores.grupoModificado)
if (borradores.grupo && !borradores.grupoModificado) borradores.grupo = null

const {
  datos: grupos,
  cargando: cargandoGrupos,
  error: errorGrupos,
  ejecutar: consultarGrupos,
} = useConsulta<Grupo[]>()
const {
  datos: avance,
  cargando: cargandoAvance,
  error: errorAvance,
  ejecutar: consultarAvance,
  detener: detenerAvance,
} = useConsulta<Avance>()

const elegido = ref<number | null>(null)
/** Grupo cuyo avance se muestra. */
const visto = ref<number | null>(null)
const noExiste = ref(false)
const mensaje = ref('')
const errorAccion = ref('')
const capturando = ref(false)
const eliminando = ref(false)
const confirmarEliminar = ref(false)
const errorEliminar = ref('')
const resultado = ref<HTMLElement | null>(null)
const botonNuevo = ref<HTMLButtonElement | null>(null)

const hayGrupos = computed(() => !!grupos.value?.length)

/** Al abrir solo el último grupo no se cambia la URL: cancelaría una navegación en curso. */
async function ver(id: number, enUrl = true) {
  elegido.value = id
  visto.value = id
  noExiste.value = false
  mensaje.value = ''
  errorAccion.value = ''
  if (enUrl) void router.replace({ query: { grupo: String(id) } })
  const datos = await consultarAvance(
    (signal) => obtenerAvance(id, signal),
    (e) => mensajeDeError(e, 'No se pudo cargar el seguimiento. Intentá nuevamente.'),
    { limpiar: true },
  )
  // Recordar el último usado es accesorio: si falla, el avance se muestra igual
  if (datos) registrarUso(id).catch(() => undefined)
}

function grupoDeLaUrl() {
  const valor = Array.isArray(route.query.grupo) ? route.query.grupo[0] : route.query.grupo
  return valor ? Number(valor) : null
}

async function cargar() {
  const lista = await consultarGrupos(
    (signal) => listarGrupos(signal),
    (e) => mensajeDeError(e, 'No se pudieron cargar tus grupos. Intentá nuevamente.'),
  )
  if (!lista) return
  const pedido = grupoDeLaUrl()
  const inicial = pedido === null ? lista[0] : lista.find((g) => g.id === pedido)
  if (inicial) return ver(inicial.id, false)
  detenerAvance()
  avance.value = undefined
  visto.value = null
  // Sin elegir: así cualquier grupo de la lista, también el primero, se puede abrir
  elegido.value = null
  noExiste.value = pedido !== null
}
onMounted(cargar)

function nuevo() {
  recuperado.value = false
  borradores.nuevoGrupo()
}
function editar() {
  if (!avance.value) return
  recuperado.value = false
  borradores.editarGrupo(
    avance.value.grupo,
    avance.value.cuentas.map(({ cm, origen, actual, inicial }) => ({
      cm,
      origen,
      nombre: (actual ?? inicial)?.nombre,
    })),
  )
}

async function alGuardar(grupo: Grupo) {
  const resto = (grupos.value ?? []).filter((g) => g.id !== grupo.id)
  grupos.value = [grupo, ...resto]
  const carga = ver(grupo.id)
  mensaje.value = `Grupo «${grupo.nombre}» guardado.`
  await nextTick()
  resultado.value?.focus()
  await carga
}
async function alCerrar() {
  await nextTick()
  if (avance.value) resultado.value?.focus()
  else botonNuevo.value?.focus()
}

async function guardarCaptura() {
  const id = visto.value
  if (id === null || capturando.value) return
  capturando.value = true
  mensaje.value = ''
  errorAccion.value = ''
  try {
    const captura = await guardarCapturaGrupo(id)
    if (salida.aborted || visto.value !== id) return
    const omitidas =
      captura.omitidas === 1
        ? ' Se omitió 1 cuenta que ya no existe.'
        : captura.omitidas
          ? ` Se omitieron ${captura.omitidas} cuentas que ya no existen.`
          : ''
    mensaje.value = `Captura «${captura.nombre}» guardada con ${captura.cantidadCuentas} CM.${omitidas} La encontrás en Comparar capturas.`
    // Una cuenta sin punto de partida puede haberlo obtenido con esta captura
    if (avance.value?.cuentas.some((c) => c.situacion === 'SIN_INICIO'))
      await consultarAvance(
        (signal) => obtenerAvance(id, signal),
        (e) => mensajeDeError(e, 'No se pudo actualizar el seguimiento.'),
      )
  } catch (e) {
    if (!salida.aborted && visto.value === id)
      errorAccion.value = mensajeDeError(
        e,
        'No se pudo guardar la captura. Revisá la lista antes de reintentar.',
      )
  } finally {
    capturando.value = false
  }
}

async function eliminar() {
  const id = visto.value
  if (id === null || eliminando.value) return
  eliminando.value = true
  errorEliminar.value = ''
  try {
    await eliminarGrupo(id)
    if (salida.aborted) return
    confirmarEliminar.value = false
    grupos.value = (grupos.value ?? []).filter((g) => g.id !== id)
    const siguiente = grupos.value[0]
    if (siguiente) {
      void ver(siguiente.id)
    } else {
      detenerAvance()
      avance.value = undefined
      visto.value = elegido.value = null
      void router.replace({ query: {} })
    }
    mensaje.value = 'Grupo eliminado. Sus capturas se conservan.'
    await nextTick()
    botonNuevo.value?.focus()
  } catch (e) {
    if (!salida.aborted) errorEliminar.value = mensajeDeError(e, 'No se pudo eliminar el grupo.')
  } finally {
    eliminando.value = false
  }
}
</script>

<template>
  <PaginaLayout>
    <template v-if="!borradores.grupo" #barra>
      <div class="barra">
        <label v-if="hayGrupos" class="campo-form elegir"
          >Grupo
          <select v-model="elegido" @change="elegido !== null && ver(elegido)">
            <option v-if="elegido === null" :value="null" disabled>Elegí un grupo</option>
            <option v-for="g in grupos" :key="g.id" :value="g.id">
              {{ g.nombre }} ({{ g.cantidadCuentas }})
            </option>
          </select>
        </label>
        <button
          ref="botonNuevo"
          type="button"
          class="boton boton-control nuevo-grupo"
          :class="{ 'boton-primario': grupos && !hayGrupos }"
          :disabled="!grupos"
          @click="nuevo"
        >
          + Nuevo grupo
        </button>
      </div>
    </template>

    <GrupoFormulario
      v-if="borradores.grupo"
      :borrador="borradores.grupo"
      :recuperado="recuperado"
      @guardado="alGuardar"
      @cerrar="alCerrar"
    />
    <template v-else>
      <p v-if="mensaje" class="confirmacion" role="status">{{ mensaje }}</p>
      <EstadoConsulta
        :cargando="cargandoGrupos"
        :error="errorGrupos"
        texto-carga="Cargando tus grupos"
        @reintentar="cargar"
      >
        <template #esqueleto><SkeletonBloque forma="rect" alto="120px" /></template>
        <p v-if="noExiste" class="aviso" role="alert">
          Ese grupo no existe o no es tuyo.
          {{ hayGrupos ? 'Elegí otro de la lista.' : 'Podés crear uno nuevo.' }}
        </p>
        <section v-else-if="grupos && !hayGrupos" class="panel panel-cuerpo vacio">
          <h2 class="panel-titulo">Todavía no tenés grupos</h2>
          <p class="panel-subtitulo">
            Elegí las cuentas una sola vez, guardalas con un nombre y después mirá su avance con un
            clic. También podés empezar desde una captura existente.
          </p>
        </section>

        <section
          v-if="visto !== null"
          ref="resultado"
          class="resultado"
          tabindex="-1"
          aria-label="Seguimiento del grupo"
          :aria-busy="cargandoAvance"
        >
          <EstadoConsulta
            :cargando="cargandoAvance"
            :error="errorAvance"
            texto-carga="Cargando el seguimiento"
            @reintentar="ver(visto)"
          >
            <template #esqueleto>
              <SkeletonBloque forma="rect" alto="100px" />
              <SkeletonBloque forma="rect" alto="240px" />
            </template>
            <template v-if="avance">
              <header class="cabecera">
                <h2>{{ avance.grupo.nombre }}</h2>
                <div class="acciones">
                  <button type="button" class="boton" @click="editar">Editar</button>
                  <button
                    type="button"
                    class="boton"
                    :disabled="capturando"
                    aria-describedby="ayuda-captura"
                    @click="guardarCaptura"
                  >
                    {{ capturando ? 'Guardando...' : 'Guardar captura' }}
                  </button>
                  <button
                    type="button"
                    class="boton eliminar"
                    @click="((errorEliminar = ''), (confirmarEliminar = true))"
                  >
                    Eliminar
                  </button>
                </div>
              </header>
              <p id="ayuda-captura" class="ayuda-texto">
                «Guardar captura» guarda una foto de hoy, visible para todos los usuarios con el
                nombre del grupo. No cambia el punto de partida.
              </p>
              <p v-if="errorAccion" class="error" role="alert">{{ errorAccion }}</p>
              <AvanceGrupo :cuentas="avance.cuentas" />
            </template>
          </EstadoConsulta>
        </section>
      </EstadoConsulta>
    </template>

    <DialogoConfirmacion
      :abierto="confirmarEliminar"
      :titulo="`Eliminar «${avance?.grupo.nombre ?? ''}»`"
      texto-confirmar="Eliminar grupo"
      texto-procesando="Eliminando..."
      :procesando="eliminando"
      :error="errorEliminar"
      clase-confirmar="confirmar-eliminar"
      @confirmar="eliminar"
      @cancelar="confirmarEliminar = false"
    >
      <p>Se borra la lista de cuentas. Las capturas se conservan. No se puede deshacer.</p>
    </DialogoConfirmacion>
  </PaginaLayout>
</template>

<style scoped>
.barra,
.cabecera,
.acciones {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: var(--spacing-md);
}
.barra,
.cabecera {
  justify-content: space-between;
}
.elegir {
  flex: 0 1 360px;
}
.nuevo-grupo {
  margin-left: auto;
}
.acciones {
  gap: var(--spacing-sm);
}
.resultado {
  display: grid;
  gap: var(--spacing-md);
  min-width: 0;
}
.resultado:focus {
  outline: none;
}
.resultado:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 6px;
  border-radius: var(--radius-sm);
}
.cabecera h2 {
  font-size: var(--titulo-pantalla);
  overflow-wrap: anywhere;
}
.eliminar {
  color: var(--color-tardia);
}
.confirmacion,
.aviso,
.error {
  font-size: var(--texto-base);
}
.confirmacion {
  color: var(--color-temprana);
  font-weight: 500;
}
@media (max-width: 599px) {
  .barra > * {
    flex: 1 1 100%;
  }
  .barra .boton,
  .acciones .boton {
    min-height: 44px;
  }
  .acciones {
    width: 100%;
  }
  .acciones .boton {
    flex: 1 1 auto;
  }
}
</style>
