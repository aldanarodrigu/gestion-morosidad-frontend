<script setup lang="ts">
import { vEnfocar } from '@/shared/directives/enfocar'
import { computed, onMounted, ref, watch } from 'vue'
import { mensajeDeError, useConsulta } from '@/shared/composables/useConsulta'
import AvisoCarga from '@/shared/components/esqueleto/AvisoCarga.vue'
import SkeletonFilas from '@/shared/components/esqueleto/SkeletonFilas.vue'
import { useEsqueleto } from '@/shared/composables/useEsqueleto'
import { useAuthStore } from '@/modules/autenticacion/stores/auth.store'
import {
  obtenerPeriodos,
  guardarPeriodos,
  restaurarPeriodosBase,
  obtenerTiposPadron,
} from '../services/periodoMoraService'
import type { SegmentoMora, RangoMora, RangoMoraRequest } from '../services/periodoMoraService'
const auth = useAuthStore()
const tipoPadron = ref<string | null>(null)
const tiposPadron = ref<string[]>([])
const puedeEditar = computed(() => auth.tieneRol('ADMINISTRADOR') && !!tipoPadron.value)
const usaBase = computed(
  () => tipoPadron.value !== null && rangos.value.every((r) => r.tipoPadron == null),
)
const segmentos = ref<SegmentoMora[]>([])
const rangos = ref<RangoMora[]>([])
const filas = computed(() =>
  segmentos.value.map((s) => ({ ...s, rango: rangos.value.find((r) => r.segmentoId === s.id) })),
)
const formulario = ref<{ segmentoId: number; nombre: string; hasta: number | null | '' }[] | null>(
  null,
)
const guardando = ref(false)
const {
  cargando,
  error: errorCarga,
  ejecutar,
  vigente,
} = useConsulta<[Awaited<ReturnType<typeof obtenerPeriodos>>, string[]]>()
// Los períodos se piden al montar: arranca en carga para no mostrar la tabla vacía un instante
cargando.value = true
const esqueleto = useEsqueleto(() => cargando.value)
const errorFormulario = ref(''),
  mensaje = ref('')
const errorApi = mensajeDeError
async function cargar() {
  formulario.value = null
  errorFormulario.value = ''
  mensaje.value = ''
  const resultado = await ejecutar(
    (signal) =>
      Promise.all([
        obtenerPeriodos(signal, tipoPadron.value ?? undefined),
        obtenerTiposPadron(signal),
      ]),
    (e) => errorApi(e, 'No se pudieron cargar los períodos de mora.'),
  )
  if (!resultado) return
  const [datos, catalogo] = resultado
  segmentos.value = [...datos.segmentos].sort((a, b) => a.orden - b.orden)
  rangos.value = datos.rangos
  tiposPadron.value = catalogo
}
onMounted(cargar)
watch(tipoPadron, cargar)
async function restaurar() {
  if (!puedeEditar.value || tipoPadron.value === null || guardando.value) return
  // Si mientras tanto se recarga o se sale de la pantalla, se descarta el resultado.
  const contexto = vigente()
  guardando.value = true
  errorFormulario.value = ''
  try {
    await restaurarPeriodosBase(tipoPadron.value)
    if (contexto.aborted) return
    await cargar()
    mensaje.value = 'Se restauraron los rangos base para este PadTipo.'
  } catch (e) {
    if (!contexto.aborted)
      errorFormulario.value = errorApi(e, 'No se pudieron restaurar los rangos base.')
  } finally {
    guardando.value = false
  }
}
function editar() {
  formulario.value = filas.value.map((f) => ({
    segmentoId: f.id,
    nombre: f.nombre,
    hasta: f.rango?.diasHasta ?? null,
  }))
  errorFormulario.value = ''
  mensaje.value = ''
}
function cancelar() {
  formulario.value = null
  errorFormulario.value = ''
}
function desde(i: number) {
  if (!i) return 0
  const anterior = formulario.value?.[i - 1]?.hasta
  return typeof anterior === 'number' ? anterior + 1 : '—'
}
async function guardar() {
  if (!puedeEditar.value || !formulario.value || guardando.value) return
  errorFormulario.value = ''
  const nuevos: RangoMoraRequest[] = []
  let inicio = 0
  for (let i = 0; i < formulario.value.length; i++) {
    const fila = formulario.value[i]!
    const ultima = i === formulario.value.length - 1
    if (
      !ultima &&
      (typeof fila.hasta !== 'number' ||
        !Number.isInteger(fila.hasta) ||
        fila.hasta < inicio ||
        fila.hasta >= 2147483647)
    ) {
      errorFormulario.value =
        'Los límites deben ser días enteros y mantener el orden de los segmentos.'
      return
    }
    const hasta = ultima ? null : (fila.hasta as number)
    nuevos.push({ segmentoId: fila.segmentoId, diasDesde: inicio, diasHasta: hasta })
    if (hasta !== null) inicio = hasta + 1
  }
  // Si mientras tanto se recarga o se sale de la pantalla, se descarta el resultado.
  const contexto = vigente()
  guardando.value = true
  try {
    const guardados = await guardarPeriodos(nuevos, tipoPadron.value ?? undefined)
    if (contexto.aborted) return
    rangos.value = guardados
    cancelar()
    mensaje.value = 'Períodos guardados y segmentos de las deudas actualizados.'
  } catch (e) {
    if (!contexto.aborted)
      errorFormulario.value = errorApi(e, 'No se pudieron guardar los períodos.')
  } finally {
    guardando.value = false
  }
}
</script>
<template>
  <div class="periodos">
    <div class="campo-form selector-padtipo">
      <label for="mora-padtipo">PadTipo</label>
      <select id="mora-padtipo" v-model="tipoPadron" :disabled="guardando">
        <option :value="null">Rangos base</option>
        <option v-for="tipo in tiposPadron" :key="tipo" :value="tipo">
          {{ tipo }}
        </option>
      </select>
    </div>
    <header class="cabecera">
      <p class="ayuda">
        Rangos de días de atraso que determinan el segmento de mora de cada deuda.
      </p>
      <button
        v-if="
          puedeEditar &&
          !formulario &&
          !cargando &&
          !errorCarga &&
          filas.length &&
          filas.every((f) => f.rango)
        "
        type="button"
        class="boton boton-primario editar"
        @click="editar"
      >
        Editar períodos
      </button>
    </header>
    <AvisoCarga :activo="cargando" texto="Cargando períodos" />
    <div v-if="esqueleto" class="tabla-contenedor-datos" aria-hidden="true">
      <table role="table" class="tabla-datos tabla-apilable">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">Segmento</th>
            <th role="columnheader" scope="col">Desde</th>
            <th role="columnheader" scope="col">Hasta</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          <SkeletonFilas
            :columnas="3"
            :filas="3"
            :con-detalle="[0]"
            :anchos="['9em', '5em', '5em']"
          />
        </tbody>
      </table>
    </div>
    <template v-else-if="cargando" />
    <div v-else-if="errorCarga" role="alert" class="alerta">
      <p>{{ errorCarga }}</p>
      <button type="button" class="boton" @click="cargar">Reintentar</button>
    </div>
    <template v-else>
      <p v-if="tipoPadron === null" class="ayuda">
        Estos rangos se aplican a los PadTipo sin configuración propia. Seleccioná un PadTipo para
        personalizar los períodos de todos sus padrones.
      </p>
      <p v-else class="ayuda">
        {{
          usaBase
            ? 'Este PadTipo usa los rangos base. Podés definir sus propios límites.'
            : 'Este PadTipo tiene límites propios.'
        }}
      </p>
      <button
        v-if="puedeEditar && !usaBase && !formulario"
        type="button"
        class="boton restaurar"
        :disabled="guardando"
        @click="restaurar"
      >
        Usar rangos base
      </button>
      <p v-if="errorFormulario && !formulario" role="alert" class="alerta">{{ errorFormulario }}</p>
      <p v-if="mensaje" role="status" class="confirmacion">{{ mensaje }}</p>
      <div
        v-if="filas.length"
        class="tabla-contenedor-datos"
        role="group"
        aria-label="Períodos de mora"
        tabindex="0"
      >
        <table role="table" class="tabla-datos tabla-apilable">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader" scope="col">Segmento</th>
              <th role="columnheader" scope="col">Desde</th>
              <th role="columnheader" scope="col">Hasta</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            <tr role="row" v-for="fila in filas" :key="fila.id">
              <td role="cell">
                <strong>{{ fila.nombre }}</strong>
                <p v-if="fila.descripcion" class="ayuda detalle">{{ fila.descripcion }}</p>
              </td>
              <td data-etiqueta="Desde" role="cell">
                {{ fila.rango ? `${fila.rango.diasDesde} días` : '—' }}
              </td>
              <td data-etiqueta="Hasta" role="cell">
                {{
                  !fila.rango
                    ? 'Sin rango vigente'
                    : fila.rango.diasHasta === null
                      ? 'Sin límite'
                      : `${fila.rango.diasHasta} días`
                }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="ayuda">No hay segmentos de mora registrados.</p>
      <form v-enfocar v-if="formulario && puedeEditar" class="formulario" @submit.prevent="guardar">
        <h3>Editar períodos de mora</h3>
        <p class="ayuda explicacion">
          Los límites son inclusivos. El siguiente período comienza al día siguiente del anterior;
          el último no tiene límite superior.
        </p>
        <fieldset :disabled="guardando">
          <div v-for="(fila, i) in formulario" :key="fila.segmentoId" class="rango">
            <span class="nombre">{{ fila.nombre }}</span>
            <div>
              <span class="etiqueta">Desde</span><span class="desde">{{ desde(i) }} días</span>
            </div>
            <div>
              <label v-if="i < formulario.length - 1" :for="`mora-hasta-${fila.segmentoId}`"
                >Hasta (días)</label
              ><span v-else class="etiqueta">Hasta</span
              ><input
                v-if="i < formulario.length - 1"
                :id="`mora-hasta-${fila.segmentoId}`"
                v-model.number="fila.hasta"
                type="number"
                min="0"
                max="2147483646"
                step="1"
                required
              /><span v-else class="desde">Sin límite</span>
            </div>
          </div>
        </fieldset>
        <p class="ayuda explicacion">
          Al guardar se actualizarán los segmentos de las deudas no canceladas del PadTipo
          seleccionado, cualquiera sea su combinación de tributos. Los rangos anteriores quedan en
          el historial.
        </p>
        <p v-if="errorFormulario" role="alert" class="alerta">{{ errorFormulario }}</p>
        <div class="botones">
          <button class="boton" type="button" :disabled="guardando" @click="cancelar">
            Cancelar</button
          ><button class="boton boton-primario" type="submit" :disabled="guardando">
            {{ guardando ? 'Guardando...' : 'Guardar períodos' }}
          </button>
        </div>
      </form>
    </template>
  </div>
</template>

<style scoped>
.periodos {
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
.selector-padtipo {
  max-width: 400px;
}
td {
  font-variant-numeric: tabular-nums;
}
.nombre {
  font-weight: 600;
}
.rango {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr;
  align-items: center;
  gap: var(--espacio-8) var(--espacio-16);
}
.rango + .rango {
  margin-top: var(--espacio-12);
}
.etiqueta {
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
.desde {
  display: block;
}
.restaurar {
  justify-self: start;
}
@media (max-width: 599px) {
  .rango {
    grid-template-columns: 1fr 1fr;
  }
  .rango .nombre {
    grid-column: 1 / -1;
  }
}
</style>
