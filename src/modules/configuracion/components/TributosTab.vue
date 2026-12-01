<script setup lang="ts">
import DialogoConfirmacion from '@/shared/components/DialogoConfirmacion.vue'
import PaginacionTabla from '@/shared/components/PaginacionTabla.vue'
import { origen as nombreOrigen } from '@/shared/utils/formato'
import { vEnfocar } from '@/shared/directives/enfocar'
import { computed, onMounted, onScopeDispose, reactive, ref, watch } from 'vue'
import { mensajeDeError, useConsulta } from '@/shared/composables/useConsulta'
import AvisoCarga from '@/shared/components/esqueleto/AvisoCarga.vue'
import SkeletonBloque from '@/shared/components/esqueleto/SkeletonBloque.vue'
import SkeletonFilas from '@/shared/components/esqueleto/SkeletonFilas.vue'
import { useEsqueleto } from '@/shared/composables/useEsqueleto'
import { useAuthStore } from '@/modules/autenticacion/stores/auth.store'
import {
  actualizarTributo,
  crearTributo,
  eliminarTributo,
  obtenerTributosPaginados,
} from '../services/tributoService'
import type { Tributo } from '../services/tributoService'

const auth = useAuthStore()
const puedeEditar = computed(() => auth.tieneRol('ADMINISTRADOR'))
const formulario = ref<Tributo | null>(null)
const guardando = ref(false)
const errorFormulario = ref('')
const mensaje = ref('')
const pendienteEliminar = ref<Tributo | null>(null)
const errorEliminar = ref('')
const errores = reactive<{ codigo?: string; descripcion?: string }>({})
const tributos = ref<Tributo[]>([])
const {
  cargando,
  error: errorCarga,
  ejecutar,
  vigente,
  cancelar: cancelarConsulta,
} = useConsulta<Awaited<ReturnType<typeof obtenerTributosPaginados>>>()
// La lista se pide al montar: arranca en carga para no mostrar «No hay tributos» un instante
cargando.value = true
const esqueleto = useEsqueleto(() => cargando.value)
// Hasta la primera respuesta no hay total que mostrar
const primeraCarga = ref(true)
watch(cargando, (activo) => {
  if (!activo) primeraCarga.value = false
})
const busqueda = ref('')
const origen = ref('')
const pagina = ref(0)
const totalElementos = ref(0)
const totalPaginas = ref(0)
let timer: ReturnType<typeof setTimeout> | undefined
function cambiarPagina(nueva: number) {
  if (guardando.value || cargando.value || nueva < 0 || nueva >= totalPaginas.value) return
  pagina.value = nueva
  cargar()
}
function limpiarFiltros() {
  busqueda.value = ''
  origen.value = ''
}
function programarCarga(demora: number) {
  clearTimeout(timer)
  cancelarConsulta()
  pagina.value = 0
  timer = setTimeout(cargar, demora)
}
watch(busqueda, () => programarCarga(300))
watch(origen, () => programarCarga(0))
async function cargar(): Promise<void> {
  const datos = await ejecutar(
    (signal) =>
      obtenerTributosPaginados(
        pagina.value,
        { busqueda: busqueda.value, origen: origen.value },
        signal,
      ),
    (e) => mensajeDeError(e, 'No se pudieron cargar los tributos.'),
  )
  if (!datos) return
  totalElementos.value = datos.totalElementos
  totalPaginas.value = datos.totalPaginas
  // Si la página pedida ya no existe (por ejemplo, tras eliminar su única fila), ir a la última
  if (pagina.value > 0 && pagina.value >= datos.totalPaginas) {
    pagina.value = Math.max(0, datos.totalPaginas - 1)
    return cargar()
  }
  tributos.value = datos.contenido
}
function agregar() {
  editar({ id: 0, codigo: '', descripcion: '' })
}
function pedirEliminar(tributo: Tributo) {
  pendienteEliminar.value = tributo
  errorEliminar.value = ''
  formulario.value = null
  mensaje.value = ''
}
function cancelarEliminacion() {
  if (guardando.value) return
  pendienteEliminar.value = null
}
async function confirmarEliminar() {
  if (!pendienteEliminar.value || guardando.value || !puedeEditar.value) return
  const tributo = pendienteEliminar.value
  clearTimeout(timer)
  // Si mientras tanto se recarga la lista o se sale de la pantalla, se descarta el resultado.
  const contexto = vigente()
  guardando.value = true
  try {
    await eliminarTributo(tributo.id)
    if (contexto.aborted) return
    pendienteEliminar.value = null
    mensaje.value = 'Tributo eliminado correctamente.'
    await cargar()
  } catch (e) {
    if (!contexto.aborted)
      errorEliminar.value = mensajeDeError(e, 'No se pudo eliminar el tributo.')
  } finally {
    guardando.value = false
  }
}
function editar(tributo: Tributo) {
  pendienteEliminar.value = null
  errores.codigo = errores.descripcion = undefined
  formulario.value = { ...tributo }
  errorFormulario.value = ''
  mensaje.value = ''
}
function cancelar() {
  formulario.value = null
  errorFormulario.value = ''
}
async function guardar() {
  if (!puedeEditar.value || !formulario.value || guardando.value) return
  const descripcion = formulario.value.descripcion?.trim() ?? ''
  const codigo = formulario.value.codigo.trim()
  errorFormulario.value = ''
  errores.codigo =
    !codigo || codigo.length > 20 ? 'Completá el código (hasta 20 caracteres).' : undefined
  errores.descripcion =
    !descripcion || descripcion.length > 200
      ? 'Completá la descripción (hasta 200 caracteres).'
      : undefined
  if (errores.codigo || errores.descripcion) return
  clearTimeout(timer)
  // Si mientras tanto se recarga la lista o se sale de la pantalla, se descarta el resultado.
  const contexto = vigente()
  guardando.value = true
  try {
    if (formulario.value.id) await actualizarTributo(formulario.value.id, descripcion)
    else await crearTributo(codigo, descripcion)
    if (contexto.aborted) return
    cancelar()
    mensaje.value = 'Tributo guardado correctamente.'
    await cargar()
  } catch (e) {
    if (!contexto.aborted)
      errorFormulario.value = mensajeDeError(e, 'No se pudo guardar la descripción.')
  } finally {
    guardando.value = false
  }
}
onMounted(cargar)
onScopeDispose(() => clearTimeout(timer))
</script>

<template>
  <section class="tributos" aria-label="Tipos de tributo">
    <header class="cabecera">
      <p class="ayuda">Catálogo de tributos del sistema.</p>
      <button
        v-if="puedeEditar && !formulario"
        type="button"
        class="boton boton-primario agregar"
        :disabled="guardando"
        @click="agregar"
      >
        Crear tributo
      </button>
    </header>
    <div class="filtros-catalogo" role="search" aria-label="Buscar tributos">
      <label
        >Buscar por código o descripción<input
          v-model="busqueda"
          type="search"
          placeholder="Ej.: 2800 o contribución"
          :disabled="guardando"
      /></label>
      <label
        >Origen<select v-model="origen" :disabled="guardando">
          <option value="">Todos los orígenes</option>
          <option value="INTENDENCIA">Intendencia</option>
          <option value="SUCIVE">SUCIVE</option>
        </select></label
      >
      <button
        type="button"
        class="boton"
        :disabled="guardando || (!busqueda && !origen)"
        @click="limpiarFiltros"
      >
        Limpiar filtros
      </button>
    </div>
    <AvisoCarga :activo="cargando" texto="Cargando tributos" />
    <div v-if="errorCarga && !cargando" role="alert" class="alerta">
      <p>{{ errorCarga }}</p>
      <button type="button" class="boton" @click="cargar">Reintentar</button>
    </div>
    <template v-else>
      <p v-if="mensaje" role="status" class="confirmacion">{{ mensaje }}</p>
      <form v-enfocar v-if="formulario && puedeEditar" class="formulario" @submit.prevent="guardar">
        <h2>{{ formulario.id ? `Editar tributo ${formulario.codigo}` : 'Crear tributo' }}</h2>
        <div v-if="!formulario.id">
          <label for="tributo-codigo" class="requerido">Código</label
          ><input
            id="tributo-codigo"
            v-model="formulario.codigo"
            required
            maxlength="20"
            :disabled="guardando"
            :aria-invalid="!!errores.codigo"
            :aria-describedby="errores.codigo ? 'tributo-codigo-error' : undefined"
          />
          <p v-if="errores.codigo" id="tributo-codigo-error" role="alert" class="error-campo">
            {{ errores.codigo }}
          </p>
        </div>
        <div>
          <label for="tributo-descripcion" class="requerido">Descripción</label>
          <input
            id="tributo-descripcion"
            v-model="formulario.descripcion"
            required
            maxlength="200"
            :disabled="guardando"
            :aria-invalid="!!errores.descripcion"
            :aria-describedby="errores.descripcion ? 'tributo-descripcion-error' : undefined"
          />
          <p
            v-if="errores.descripcion"
            id="tributo-descripcion-error"
            role="alert"
            class="error-campo"
          >
            {{ errores.descripcion }}
          </p>
        </div>
        <p class="aviso-obligatorios">Los campos con * son obligatorios.</p>
        <p v-if="errorFormulario" role="alert" class="alerta">{{ errorFormulario }}</p>
        <div class="botones">
          <button class="boton" type="button" :disabled="guardando" @click="cancelar">
            Cancelar</button
          ><button class="boton boton-primario" type="submit" :disabled="guardando">
            {{ guardando ? 'Guardando...' : 'Guardar tributo' }}
          </button>
        </div>
      </form>
      <p class="ayuda resultados-catalogo" aria-live="polite">
        <SkeletonBloque v-if="primeraCarga" ancho="9em" /><template v-else
          >{{ totalElementos }}
          {{ totalElementos === 1 ? 'tributo encontrado' : 'tributos encontrados' }}</template
        >
      </p>
      <div
        v-if="tributos.length || esqueleto"
        class="tabla-contenedor-datos"
        :aria-busy="cargando || undefined"
        role="group"
        aria-label="Tributos"
        tabindex="0"
      >
        <table role="table" class="tabla-datos tabla-apilable">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader" scope="col">Origen</th>
              <th role="columnheader" scope="col">Código</th>
              <th role="columnheader" scope="col">Descripción</th>
              <th role="columnheader" v-if="puedeEditar" scope="col">
                <span class="sr-only">Opciones</span>
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            <SkeletonFilas
              v-if="esqueleto"
              :columnas="puedeEditar ? 4 : 3"
              :filas="20"
              :anchos="['6em', '4em', '16em', '8em']"
            />
            <template v-else>
              <tr role="row" v-for="tributo in tributos" :key="tributo.id">
                <td data-etiqueta="Origen" role="cell" class="origen-tributo">
                  {{ nombreOrigen(tributo.origen) }}
                </td>
                <td data-etiqueta="Código" role="cell" class="codigo">{{ tributo.codigo }}</td>
                <td
                  data-etiqueta="Descripción"
                  role="cell"
                  :class="{ 'sin-descripcion': !tributo.descripcion }"
                >
                  <span
                    class="descripcion-tributo"
                    :title="tributo.descripcion || 'Sin descripción'"
                    >{{ tributo.descripcion || 'Sin descripción' }}</span
                  >
                </td>
                <td role="cell" v-if="puedeEditar" class="acciones-tributo">
                  <button
                    type="button"
                    class="enlace editar"
                    :disabled="guardando"
                    :aria-label="`Editar tributo ${tributo.codigo}`"
                    @click="editar(tributo)"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    class="enlace enlace-peligro eliminar"
                    :disabled="guardando"
                    :aria-label="`Eliminar tributo ${tributo.codigo}`"
                    @click="pedirEliminar(tributo)"
                  >
                    Eliminar
                  </button>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <p v-else-if="!cargando" class="ayuda">
        {{
          busqueda || origen
            ? 'No hay tributos que coincidan con estos filtros.'
            : 'No hay tributos registrados.'
        }}
      </p>
      <PaginacionTabla
        v-if="totalElementos"
        class="paginacion-catalogo"
        :pagina="pagina"
        :total-paginas="totalPaginas"
        :total-elementos="totalElementos"
        :tamanio="20"
        :tamanios="[20]"
        elementos="tributos"
        :deshabilitado="guardando || cargando"
        @cambiar-pagina="cambiarPagina"
      />
      <DialogoConfirmacion
        :abierto="!!pendienteEliminar"
        :titulo="`Eliminar tributo ${pendienteEliminar?.codigo ?? ''}`"
        texto-confirmar="Eliminar tributo"
        texto-procesando="Eliminando..."
        :procesando="guardando"
        :error="errorEliminar"
        clase-confirmar="confirmar-eliminar"
        peligro
        @confirmar="confirmarEliminar"
        @cancelar="cancelarEliminacion"
      >
        <p v-if="pendienteEliminar?.descripcion" class="ayuda">
          {{ pendienteEliminar.descripcion }}
        </p>
        <p>¿Querés eliminar este tributo del catálogo?</p>
      </DialogoConfirmacion>
    </template>
  </section>
</template>

<style scoped>
.tributos {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-16);
}
.cabecera {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--espacio-8) var(--espacio-16);
}
.filtros-catalogo {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto;
  align-items: end;
  gap: var(--espacio-12) var(--espacio-16);
}
.filtros-catalogo :is(input, select) {
  width: 100%;
  margin-top: var(--espacio-4);
}
.codigo {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.descripcion-tributo {
  overflow-wrap: anywhere;
}
.sin-descripcion {
  color: var(--color-text-secondary);
}
.enlace + .enlace {
  margin-left: var(--espacio-16);
}
.paginacion-catalogo {
  padding-inline: 0;
}
@media (max-width: 599px) {
  .filtros-catalogo {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
