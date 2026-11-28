<script setup lang="ts">
import { vEnfocar } from '@/shared/directives/enfocar'
import { computed, onMounted, ref, reactive } from 'vue'
import { useAuthStore } from '@/modules/autenticacion/stores/auth.store'
import { mensajeDeError, useConsulta } from '@/shared/composables/useConsulta'
import AvisoCarga from '@/shared/components/esqueleto/AvisoCarga.vue'
import SkeletonBloque from '@/shared/components/esqueleto/SkeletonBloque.vue'
import { useEsqueleto } from '@/shared/composables/useEsqueleto'
import {
  cambiarEstadoAccion,
  obtenerAcciones,
  obtenerSegmentosAccion,
  crearAccion,
  editarAccion,
} from '../services/accionService'
import type { SegmentoMora } from '../services/periodoMoraService'
import type { Accion } from '../services/accionService'

const auth = useAuthStore()
const puedeAdministrar = computed(() => auth.tieneRol('ADMINISTRADOR'))
const guardando = ref(new Set<number>())
const erroresEstado = ref<Record<number, string>>({})
const acciones = ref<Accion[]>([])
const { cargando, error, ejecutar, vigente } = useConsulta<Accion[]>()
// La lista se pide al montar: arranca en carga para no mostrar «No hay acciones» un instante
cargando.value = true
const errores = reactive<{ nombre?: string; segmento?: string }>({})
const esqueleto = useEsqueleto(() => cargando.value)
const formulario = ref<{ id: number | null; nombre: string; segmentoId: number | null } | null>(
  null,
)
const segmentos = ref<SegmentoMora[]>([])
const {
  cargando: cargandoSegmentos,
  error: errorSegmentos,
  ejecutar: consultarSegmentos,
  detener: detenerSegmentos,
} = useConsulta<SegmentoMora[]>()
const guardandoFormulario = ref(false)
const errorFormulario = ref('')
const mensaje = ref('')
async function cargar() {
  const datos = await ejecutar(
    (signal) => obtenerAcciones(signal),
    (e) => mensajeDeError(e, 'No se pudieron cargar las acciones.'),
  )
  if (datos) acciones.value = datos
}
async function cambiarEstado(accion: Accion) {
  if (
    !puedeAdministrar.value ||
    guardando.value.has(accion.id) ||
    formulario.value?.id === accion.id
  ) {
    return
  }
  // Si mientras tanto se recarga la lista o se sale de la pantalla, se descarta el resultado.
  const contexto = vigente()
  guardando.value.add(accion.id)
  delete erroresEstado.value[accion.id]
  try {
    const actualizada = await cambiarEstadoAccion(accion.id, !accion.activo)
    if (contexto.aborted) return
    const indice = acciones.value.findIndex((a) => a.id === accion.id)
    if (indice >= 0) acciones.value[indice] = actualizada
  } catch (e) {
    if (!contexto.aborted)
      erroresEstado.value[accion.id] = mensajeDeError(
        e,
        'No se pudo cambiar el estado. Intentá nuevamente.',
      )
  } finally {
    guardando.value.delete(accion.id)
  }
}
async function cargarSegmentos() {
  const datos = await consultarSegmentos(
    (signal) => obtenerSegmentosAccion(signal),
    'No se pudieron cargar los segmentos de mora.',
  )
  if (datos) segmentos.value = datos
}
function abrirFormulario(accion?: Accion) {
  if (!puedeAdministrar.value || formulario.value || (accion && guardando.value.has(accion.id))) {
    return
  }
  const asignados = accion?.segmentos ?? []
  formulario.value = {
    id: accion?.id ?? null,
    nombre: accion?.nombre ?? '',
    segmentoId: asignados.length === 1 ? asignados[0]!.id : null,
  }
  errorFormulario.value = ''
  mensaje.value = ''
  errores.nombre = errores.segmento = undefined
  cargarSegmentos()
}
function cerrarFormulario() {
  if (guardandoFormulario.value) return
  detenerSegmentos()
  formulario.value = null
  errorFormulario.value = ''
}
async function guardarFormulario() {
  const actual = formulario.value
  if (
    !puedeAdministrar.value ||
    !actual ||
    guardandoFormulario.value ||
    cargandoSegmentos.value ||
    errorSegmentos.value
  )
    return

  const { id, segmentoId } = actual
  const nombre = actual.nombre.trim()
  const segmento = segmentos.value.find((s) => s.id === segmentoId)
  errorFormulario.value = ''
  errores.nombre =
    !nombre || nombre.length > 100 ? 'Ingresá un nombre de hasta 100 caracteres.' : undefined
  errores.segmento = segmento ? undefined : 'Elegí un segmento de mora.'
  if (errores.nombre || !segmento) return

  const contexto = vigente()
  guardandoFormulario.value = true
  try {
    const guardada =
      id === null
        ? await crearAccion(nombre, segmento.id)
        : await editarAccion(id, nombre, segmento.id)
    if (contexto.aborted) return
    if (id === null) {
      acciones.value.push(guardada)
    } else {
      const indice = acciones.value.findIndex((a) => a.id === id)
      if (indice >= 0) acciones.value[indice] = guardada
    }
    formulario.value = null
    mensaje.value =
      id === null ? 'Acción creada correctamente.' : 'Acción actualizada correctamente.'
  } catch (e) {
    if (!contexto.aborted) {
      errorFormulario.value = mensajeDeError(
        e,
        id === null ? 'No se pudo crear la acción.' : 'No se pudo editar la acción.',
      )
    }
  } finally {
    guardandoFormulario.value = false
  }
}

onMounted(cargar)
</script>

<template>
  <section class="acciones" aria-label="Catálogo de acciones">
    <header class="cabecera">
      <p class="descripcion">Catálogo de acciones de cobranza para registrar gestiones.</p>
      <button
        v-if="puedeAdministrar && !formulario && !cargando && !error"
        class="primario agregar"
        type="button"
        @click="abrirFormulario()"
      >
        + Crear acción
      </button>
    </header>
    <p v-if="mensaje" role="status" class="confirmacion">{{ mensaje }}</p>
    <form
      v-enfocar
      v-if="formulario && puedeAdministrar"
      class="formulario"
      @submit.prevent="guardarFormulario"
    >
      <h3>{{ formulario.id === null ? 'Crear acción' : 'Editar acción' }}</h3>
      <fieldset :disabled="guardandoFormulario">
        <div class="campos">
          <div>
            <label for="accion-nombre" class="requerido">Nombre</label
            ><input
              id="accion-nombre"
              v-model="formulario.nombre"
              required
              maxlength="100"
              :aria-invalid="!!errores.nombre"
              :aria-describedby="errores.nombre ? 'accion-nombre-error' : undefined"
            />
            <p v-if="errores.nombre" id="accion-nombre-error" role="alert" class="error-campo">
              {{ errores.nombre }}
            </p>
          </div>
          <div>
            <label for="accion-segmento" class="requerido">Segmento de mora</label>
            <select
              id="accion-segmento"
              v-model="formulario.segmentoId"
              required
              :disabled="cargandoSegmentos || !!errorSegmentos"
              :aria-invalid="!!errores.segmento"
              :aria-describedby="errores.segmento ? 'accion-segmento-error' : undefined"
            >
              <option :value="null" disabled>Elegí un segmento</option>
              <option v-for="segmento in segmentos" :key="segmento.id" :value="segmento.id">
                {{ segmento.nombre }}
              </option>
            </select>
            <p v-if="errores.segmento" id="accion-segmento-error" role="alert" class="error-campo">
              {{ errores.segmento }}
            </p>
          </div>
        </div>
        <p class="aviso-obligatorios">Los campos con * son obligatorios.</p>
      </fieldset>
      <p v-if="cargandoSegmentos" role="status" class="ayuda">Cargando segmentos...</p>
      <div v-else-if="errorSegmentos" role="alert" class="error">
        <p>{{ errorSegmentos }}</p>
        <button type="button" class="secundario" @click="cargarSegmentos">Reintentar</button>
      </div>
      <p v-else-if="!segmentos.length" class="ayuda">No hay segmentos de mora disponibles.</p>
      <p v-if="errorFormulario" role="alert" class="error">{{ errorFormulario }}</p>
      <div class="botones">
        <button
          type="button"
          class="secundario"
          :disabled="guardandoFormulario"
          @click="cerrarFormulario"
        >
          Cancelar</button
        ><button
          type="submit"
          class="primario"
          :disabled="
            guardandoFormulario || cargandoSegmentos || !!errorSegmentos || !segmentos.length
          "
        >
          {{
            guardandoFormulario
              ? 'Guardando...'
              : formulario.id === null
                ? 'Crear acción'
                : 'Guardar cambios'
          }}
        </button>
      </div>
    </form>
    <AvisoCarga :activo="cargando" texto="Cargando acciones" />
    <ul v-if="esqueleto" class="lista" aria-hidden="true">
      <li v-for="n in 4" :key="n" class="accion">
        <div class="informacion">
          <div class="titulo">
            <SkeletonBloque class="nombre" :ancho="['12em', '9em', '14em', '10em'][n - 1]" />
          </div>
          <p class="mora"><SkeletonBloque ancho="11em" /></p>
        </div>
        <SkeletonBloque forma="rect" ancho="34px" alto="18px" class="interruptor-esqueleto" />
      </li>
    </ul>
    <template v-else-if="cargando" />
    <div v-else-if="error" role="alert" class="error">
      <p>{{ error }}</p>
      <button type="button" class="secundario" @click="cargar">Reintentar</button>
    </div>
    <p v-else-if="!acciones.length" class="ayuda">No hay acciones registradas.</p>
    <ul v-else class="lista">
      <li v-for="accion in acciones" :key="accion.id" class="accion">
        <div class="informacion">
          <div class="titulo">
            <span class="nombre">{{ accion.nombre }}</span>
            <span class="estado" :class="{ inactiva: !accion.activo }">
              {{ accion.activo ? 'Activa' : 'Inactiva' }}
            </span>
          </div>
          <p v-if="accion.segmentos?.length" class="mora">
            {{ accion.segmentos.map((s) => s.nombre).join(' · ') }}
          </p>
          <p v-if="erroresEstado[accion.id]" role="alert" class="error-estado">
            {{ erroresEstado[accion.id] }}
          </p>
          <span v-if="guardando.has(accion.id)" role="status" class="ayuda">Guardando...</span>
        </div>
        <div class="acciones-fila">
          <button
            v-if="puedeAdministrar"
            type="button"
            class="editar"
            :disabled="!!formulario || guardando.has(accion.id)"
            :aria-label="`Editar ${accion.nombre}`"
            @click="abrirFormulario(accion)"
          >
            Editar
          </button>

          <button
            type="button"
            role="switch"
            class="interruptor"
            :class="{ encendido: accion.activo }"
            :aria-checked="accion.activo"
            :aria-label="`Estado de ${accion.nombre}`"
            :disabled="
              !puedeAdministrar || guardando.has(accion.id) || formulario?.id === accion.id
            "
            :title="
              puedeAdministrar
                ? accion.activo
                  ? 'Desactivar acción'
                  : 'Activar acción'
                : 'Solo administradores pueden cambiar el estado'
            "
            @click="cambiarEstado(accion)"
          >
            <span class="perilla" />
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.formulario {
  padding: var(--spacing-lg);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-background);
}
h3 {
  margin-bottom: 20px;
  font-size: 14px;
  font-weight: 500;
}
fieldset {
  padding: 0;
  margin: 0;
  border: 0;
  min-width: 0;
}
.campos {
  display: grid;
  /* Tantas columnas como entren (mín. 220px); una sola en móvil */
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
}
label {
  display: block;
  margin-bottom: 6px;
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
input,
select {
  width: 100%;
}
.botones {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}
.confirmacion {
  margin: 0;
  color: var(--color-temprana);
}
.mora {
  margin: 4px 0 0;
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
@media (max-width: 599px) {
  .campos {
    grid-template-columns: 1fr;
  }
}
.acciones {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
  font-size: var(--texto-base);
}
.descripcion,
.ayuda {
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
  margin: 0;
}
.lista {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.accion {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-md);
  padding: 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}
.informacion {
  min-width: 0;
}
.titulo {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.error-estado {
  margin: 8px 0 0;
  color: var(--color-tardia);
  font-size: var(--texto-sm);
}
.nombre {
  color: var(--color-text);
  font-weight: 500;
  overflow-wrap: anywhere;
  min-width: 0;
}
.estado {
  color: var(--color-primary);
  font-size: var(--texto-sm);
  flex-shrink: 0;
}
.estado.inactiva {
  color: var(--color-text-secondary);
}
.error p {
  margin: 0 0 12px;
}
.acciones-fila {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
  flex-shrink: 0;
}
.editar {
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-primary);
  font-size: var(--texto-sm);
}
.editar:disabled {
  color: var(--color-text-secondary);
  cursor: not-allowed;
}

.interruptor-esqueleto {
  flex-shrink: 0;
  --radius-sm: 20px;
}
.interruptor {
  position: relative;
  width: 34px;
  height: 18px;
  flex-shrink: 0;
  padding: 0;
  border: 0;
  border-radius: 20px;
  background: var(--color-text-light);
  transition: background-color 0.15s;
}
.interruptor.encendido {
  background: var(--color-primary);
}
.perilla {
  display: block;
  width: 14px;
  height: 14px;
  position: absolute;
  top: 2px;
  left: 2px;
  border-radius: 50%;
  background: white;
  transition: transform 0.15s;
}
.encendido .perilla {
  transform: translateX(16px);
}
.interruptor:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
@media (prefers-reduced-motion: reduce) {
  .interruptor,
  .perilla {
    transition: none;
  }
}
button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
</style>
