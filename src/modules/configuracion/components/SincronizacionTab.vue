<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from 'vue'
import { isAxiosError } from 'axios'
import SincronizacionProgreso from './SincronizacionProgreso.vue'
import { mensajeDeError, useAlSalir } from '@/shared/composables/useConsulta'
import AvisoCarga from '@/shared/components/esqueleto/AvisoCarga.vue'
import SkeletonBloque from '@/shared/components/esqueleto/SkeletonBloque.vue'
import SkeletonDetalle from '@/shared/components/esqueleto/SkeletonDetalle.vue'
import { useEsqueleto } from '@/shared/composables/useEsqueleto'
import { useAuthStore } from '@/modules/autenticacion/stores/auth.store'
import {
  obtenerPeriodo,
  guardarPeriodo,
  obtenerEjecucion,
  iniciarSincronizacion,
  cancelarSincronizacion,
  type EjecucionSincronizacion,
} from '../services/sincronizacionService'
const auth = useAuthStore()
const admin = computed(() => auth.tieneRol('ADMINISTRADOR'))
const anio = ref<number | string | null>(2013),
  guardado = ref<number | null>(),
  cargando = ref(true),
  guardando = ref(false),
  iniciando = ref(false)
const origen = ref('INTENDENCIA'),
  error = ref(''),
  mensaje = ref(''),
  ejecucion = ref<EjecucionSincronizacion | null>(null)
const cancelando = ref(false)
const ocupada = computed(
  () => ['EN_CURSO', 'CANCELANDO'].includes(ejecucion.value?.estado || '') || iniciando.value,
)
const puedeCancelar = computed(
  () =>
    ejecucion.value?.estado === 'EN_CURSO' &&
    !!ejecucion.value.id &&
    !['GUARDANDO', 'FINALIZADA'].includes(ejecucion.value.progreso?.etapa || '') &&
    !cancelando.value,
)
const minAnio = 1900
const maxAnio = new Date().getFullYear()
const anioSeleccionado = computed(() =>
  anio.value === '' || anio.value == null ? null : Number(anio.value),
)
const anioValido = computed(() => {
  const valor = anioSeleccionado.value
  return valor === null || (Number.isInteger(valor) && valor >= minAnio && valor <= maxAnio)
})
let timer: ReturnType<typeof setTimeout> | undefined
let revision = 0
const esqueleto = useEsqueleto(() => cargando.value)
const salida = useAlSalir()
const detalleError = (e: unknown) =>
  mensajeDeError(e, 'No se pudo completar la solicitud. Intentá nuevamente.')
async function cargar() {
  if (!admin.value) {
    cargando.value = false
    return
  }
  error.value = ''
  cargando.value = true
  try {
    const [p, e] = await Promise.all([obtenerPeriodo(salida), obtenerEjecucion(salida)])
    if (salida.aborted) return
    anio.value = p.anioMinimo
    guardado.value = p.anioMinimo
    ejecucion.value = e
    programar()
  } catch (e) {
    if (!salida.aborted) error.value = detalleError(e)
  } finally {
    cargando.value = false
  }
}
function programar() {
  clearTimeout(timer)
  if (
    ['EN_CURSO', 'CANCELANDO'].includes(ejecucion.value?.estado || '') &&
    !salida.aborted &&
    !cancelando.value
  )
    timer = setTimeout(actualizar, 2000)
}
async function actualizar() {
  const version = revision
  try {
    const estado = await obtenerEjecucion(salida)
    if (salida.aborted || version !== revision) return
    if (
      !cancelando.value &&
      !(
        ejecucion.value?.estado === 'CANCELANDO' &&
        estado?.estado === 'EN_CURSO' &&
        ejecucion.value.id === estado.id
      )
    )
      ejecucion.value = estado
    error.value = ''
  } catch {
    if (!salida.aborted && version === revision)
      error.value =
        'No se pudo actualizar el progreso. La sincronización puede seguir en segundo plano; se reintentará la consulta.'
  } finally {
    if (version === revision) programar()
  }
}
async function guardar() {
  if (!anioValido.value) return
  error.value = ''
  mensaje.value = ''
  guardando.value = true
  try {
    const p = await guardarPeriodo(anioSeleccionado.value)
    if (salida.aborted) return
    guardado.value = p.anioMinimo
    mensaje.value = 'Período guardado. Se aplicará en la próxima sincronización de cada origen.'
  } catch (e) {
    if (!salida.aborted) error.value = detalleError(e)
  } finally {
    guardando.value = false
  }
}
async function iniciar() {
  error.value = ''
  mensaje.value = ''
  iniciando.value = true
  try {
    const e = await iniciarSincronizacion(origen.value)
    if (salida.aborted) return
    ejecucion.value = e
    programar()
  } catch (e) {
    if (!salida.aborted) error.value = detalleError(e)
  } finally {
    iniciando.value = false
  }
}
async function cancelar() {
  const id = ejecucion.value?.id
  if (!id || !puedeCancelar.value) return
  error.value = ''
  cancelando.value = true
  revision++
  // Evita que una consulta de progreso anterior reemplace la respuesta de cancelación.
  clearTimeout(timer)
  try {
    const estado = await cancelarSincronizacion(id, salida)
    if (!salida.aborted) ejecucion.value = estado
  } catch (e) {
    if (salida.aborted) return
    error.value = detalleError(e)
    if (isAxiosError(e) && e.response?.status === 409) {
      try {
        const estado = await obtenerEjecucion(salida)
        if (!salida.aborted) ejecucion.value = estado
      } catch {
        // Se conserva el mensaje del conflicto y se reintenta con el seguimiento habitual.
      }
    }
  } finally {
    cancelando.value = false
    programar()
  }
}
onMounted(cargar)
onScopeDispose(() => clearTimeout(timer))
</script>
<template>
  <section class="sincronizacion">
    <p v-if="!admin">Esta configuración está disponible para Administrador.</p>
    <template v-else>
      <p>
        Importar deudas pendientes con vencimiento desde el 1 de enero del año seleccionado,
        incluido, hasta la fecha actual. Dejá el año vacío para incluir todos los años.
      </p>
      <AvisoCarga :activo="cargando" texto="Cargando configuración" />
      <template v-if="esqueleto">
        <div class="bloque" aria-hidden="true">
          <h2>Período de gestión</h2>
          <SkeletonDetalle
            class="campo-esqueleto"
            :etiquetas="['Año mínimo (opcional)']"
            tipo="campo"
          />
          <SkeletonBloque ancho="80%" />
        </div>
        <div class="bloque" aria-hidden="true">
          <h2>Sincronización manual</h2>
          <SkeletonBloque ancho="60%" />
          <SkeletonDetalle class="campo-esqueleto" :etiquetas="['Origen']" tipo="campo" />
        </div>
      </template>
      <template v-else-if="cargando" />
      <template v-else-if="guardado !== undefined">
        <form class="bloque" @submit.prevent="guardar">
          <h2>Período de gestión</h2>
          <div class="controles">
            <label class="campo-form"
              >Año mínimo (opcional)<input
                v-model.number="anio"
                type="number"
                :min="minAnio"
                :max="maxAnio"
                step="1"
                placeholder="Sin límite"
                :aria-invalid="!anioValido || undefined"
                :aria-describedby="!anioValido ? 'anio-minimo-error' : undefined"
                :disabled="ocupada || guardando" /></label
            ><button
              type="submit"
              class="boton"
              :disabled="ocupada || guardando || !anioValido || anioSeleccionado === guardado"
            >
              {{ guardando ? 'Guardando…' : 'Guardar período' }}
            </button>
          </div>
          <div v-if="!anioValido" id="anio-minimo-error" role="alert" class="error-campo">
            Ingresá un año entero entre {{ minAnio }} y {{ maxAnio }}, o dejá el campo vacío.
          </div>
          <p>
            Se utiliza en las sincronizaciones manuales y automáticas de ambos orígenes. Los
            registros fuera del período conservan sus gestiones y quedan excluidos de cartera,
            reportes y exportaciones.
          </p>
        </form>
        <div class="bloque">
          <h2>Sincronización manual</h2>
          <p>
            Período guardado:
            {{ guardado == null ? 'sin año mínimo' : 'desde el 01/01/' + guardado }}. Ejecutá cada
            origen para actualizar toda la cartera.
          </p>
          <div class="controles">
            <label class="campo-form"
              >Origen<select v-model="origen" :disabled="ocupada || guardando">
                <option value="INTENDENCIA">Intendencia</option>
                <option value="SUCIVE">SUCIVE</option>
              </select></label
            ><button
              type="button"
              class="boton boton-primario"
              @click="iniciar"
              :disabled="ocupada || guardando || anioSeleccionado !== guardado"
            >
              {{
                ejecucion?.estado === 'CANCELANDO'
                  ? 'Cancelando…'
                  : ocupada
                    ? 'Sincronización en curso…'
                    : 'Sincronizar ahora'
              }}
            </button>
          </div>
          <p v-if="anioSeleccionado !== guardado">Guardá el período antes de iniciar.</p>
          <div
            v-if="ejecucion"
            class="resultado"
            :class="{ fallo: ejecucion.estado === 'ERROR' }"
            :role="ejecucion.estado === 'ERROR' ? 'alert' : 'status'"
          >
            <strong
              >{{ ejecucion.origen === 'SUCIVE' ? 'SUCIVE' : 'Intendencia' }} ·
              {{
                ejecucion.anioMinimo == null ? 'Sin año mínimo' : 'Desde ' + ejecucion.anioMinimo
              }}
              ·
              {{
                ejecucion.estado === 'EN_CURSO'
                  ? 'En curso'
                  : ejecucion.estado === 'CANCELANDO'
                    ? 'Cancelando…'
                    : ejecucion.estado === 'CANCELADA'
                      ? 'Cancelada'
                      : ejecucion.estado === 'COMPLETADA'
                        ? 'Completada'
                        : 'Error'
              }}</strong
            >
            <p>{{ ejecucion.mensaje }}</p>
            <button
              v-if="ocupada && !iniciando"
              type="button"
              class="boton boton-peligro cancelar"
              :disabled="!puedeCancelar"
              @click="cancelar"
            >
              {{
                cancelando || ejecucion.estado === 'CANCELANDO'
                  ? 'Cancelando…'
                  : 'Cancelar sincronización'
              }}
            </button>
            <p
              v-if="
                ejecucion.estado === 'EN_CURSO' &&
                ['GUARDANDO', 'FINALIZADA'].includes(ejecucion.progreso?.etapa || '')
              "
            >
              El guardado ya comenzó; la cancelación está deshabilitada durante esta etapa.
            </p>
            <SincronizacionProgreso
              v-if="ejecucion.progreso"
              :progreso="ejecucion.progreso"
              :estado="ejecucion.estado"
            />
            <dl v-if="ejecucion.resultado">
              <div>
                <dt>Pendientes recibidas</dt>
                <dd>{{ ejecucion.resultado.pendientesRecibidas }}</dd>
              </div>
              <div>
                <dt>Deudas creadas</dt>
                <dd>{{ ejecucion.resultado.deudasCreadas }}</dd>
              </div>
              <div>
                <dt>Deudas actualizadas</dt>
                <dd>{{ ejecucion.resultado.deudasActualizadas }}</dd>
              </div>
              <div>
                <dt>Registros omitidos</dt>
                <dd>{{ ejecucion.resultado.registrosOmitidos }}</dd>
              </div>
            </dl>
          </div>
          <p>
            La descarga continúa en segundo plano aunque salgas de esta pestaña. Si falla, no se
            aplica una importación parcial.
          </p>
        </div>
      </template>
      <p v-if="mensaje" role="status" class="confirmacion">{{ mensaje }}</p>
      <div v-if="error" role="alert" class="alerta">
        {{ error }}
        <button v-if="guardado === undefined" type="button" class="boton" @click="cargar">
          Reintentar
        </button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.sincronizacion,
.bloque {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-12);
}
.sincronizacion > p,
.bloque > p {
  max-width: 80ch;
  color: var(--color-text-secondary);
}
.bloque {
  justify-items: start;
  padding-top: var(--espacio-16);
  border-top: 1px solid var(--color-border);
}
.campo-esqueleto {
  width: 240px;
}
.controles {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: var(--espacio-12) var(--espacio-16);
}
.controles .campo-form {
  width: 160px;
}
.resultado {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: start;
  gap: var(--espacio-12);
  width: 100%;
  padding: var(--espacio-12) var(--espacio-16);
  border-left: 3px solid var(--color-info);
  background: var(--color-info-fondo);
}
.resultado.fallo {
  border-left-color: var(--color-error);
  background: var(--color-error-fondo);
}
.resultado > .progreso-sincronizacion {
  justify-self: stretch;
}
dl {
  display: flex;
  flex-wrap: wrap;
  gap: var(--espacio-12) var(--espacio-24);
}
dt {
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
dd {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
