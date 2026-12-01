<script setup lang="ts">
import { vEnfocar } from '@/shared/directives/enfocar'
import { computed, onMounted, ref, watch } from 'vue'
import { mensajeDeError, useConsulta } from '@/shared/composables/useConsulta'
import { useRoute } from 'vue-router'
import {
  listarCapturas,
  obtenerCaptura,
  crearCaptura,
  claveCuenta,
} from '../services/capturaService'
import type {
  CapturaResumen,
  CapturaDetalle,
  CuentaCaptura,
  OrigenCaptura,
} from '../services/capturaService'
import SelectorCuentas from '@/modules/seguimiento/components/SelectorCuentas.vue'
import DialogoConfirmacion from '@/shared/components/DialogoConfirmacion.vue'
import { useBorradoresStore } from '@/modules/seguimiento/stores/borradores.store'
import { textoCambio, textoEstado } from '../utils/cambios'
import ResumenCambiosGrafico from '../components/ResumenCambiosGrafico.vue'
import ComparacionSaldosGrafico from '../components/ComparacionSaldosGrafico.vue'
import FiltrosPlegables from '@/shared/components/FiltrosPlegables.vue'
import PaginaLayout from '@/shared/layouts/PaginaLayout.vue'
import {
  fecha as soloFecha,
  fechaHora,
  importe,
  origen as nombreOrigen,
} from '@/shared/utils/formato'
import AvisoCarga from '@/shared/components/esqueleto/AvisoCarga.vue'
import SkeletonBloque from '@/shared/components/esqueleto/SkeletonBloque.vue'
import SkeletonDetalle from '@/shared/components/esqueleto/SkeletonDetalle.vue'
import SkeletonFilas from '@/shared/components/esqueleto/SkeletonFilas.vue'
import SkeletonTarjeta from '@/shared/components/esqueleto/SkeletonTarjeta.vue'
import { useEsqueleto } from '@/shared/composables/useEsqueleto'
const route = useRoute()
const capturas = ref<CapturaResumen[]>([])
const anterior = ref<number>()
const posterior = ref<number>()
const capturaAnterior = ref<CapturaDetalle>()
const capturaPosterior = ref<CapturaDetalle>()
const origen = ref<OrigenCaptura | ''>('')
const cm = ref('')
const soloCambios = ref(false)
const { cargando, error, ejecutar: consultarLista } = useConsulta<CapturaResumen[]>()
const {
  cargando: cargandoComparacion,
  error: errorComparacion,
  ejecutar: consultarComparacion,
  detener: detenerComparacion,
} = useConsulta<[CapturaDetalle, CapturaDetalle]>()
const esqueletoLista = useEsqueleto(() => cargando.value)
const esqueletoComparacion = useEsqueleto(() => cargandoComparacion.value)
const guardando = ref(false)
const errorCaptura = ref('')
// Lo que se está armando se conserva al cambiar de pantalla o recargar
const borradores = useBorradoresStore()
const validandoCuenta = ref(false)
const confirmandoDescarte = ref(false)
const mensajeCaptura = ref('')
const mensaje = mensajeDeError
watch(
  () => [route.query.cm, route.query.origen],
  () => {
    const c = Array.isArray(route.query.cm) ? route.query.cm[0] : route.query.cm
    const o = Array.isArray(route.query.origen) ? route.query.origen[0] : route.query.origen
    cm.value = c?.trim() ?? ''
    origen.value = o === 'SUCIVE' || o === 'INTENDENCIA' ? o : ''
  },
  { immediate: true },
)
async function cargarLista() {
  const datos = await consultarLista(
    (signal) => listarCapturas(signal),
    (e) => mensaje(e, 'No se pudieron cargar las capturas.'),
  )
  if (!datos) return
  capturas.value = datos
  if (!datos.some((c) => c.id === posterior.value)) posterior.value = datos[0]?.id
  if (!datos.some((c) => c.id === anterior.value)) anterior.value = datos[1]?.id
}
async function cargarComparacion() {
  capturaAnterior.value = undefined
  capturaPosterior.value = undefined
  const idAnterior = anterior.value
  const idPosterior = posterior.value
  // Sin las dos capturas elegidas no hay nada que comparar
  if (!idAnterior || !idPosterior) return detenerComparacion()
  const elegidas = await consultarComparacion(
    (signal) =>
      Promise.all([obtenerCaptura(idAnterior, signal), obtenerCaptura(idPosterior, signal)]),
    (e) => mensaje(e, 'No se pudieron consultar las capturas seleccionadas.'),
  )
  if (!elegidas) return
  capturaAnterior.value = elegidas[0]
  capturaPosterior.value = elegidas[1]
}
watch([anterior, posterior], cargarComparacion)
onMounted(cargarLista)
function nuevaCaptura() {
  if (borradores.captura) return
  errorCaptura.value = ''
  mensajeCaptura.value = ''
  borradores.captura = { nombre: '', cuentas: [] }
}
function cancelarCaptura() {
  const b = borradores.captura
  if (b && (b.nombre.trim() || b.cuentas.length)) confirmandoDescarte.value = true
  else descartarCaptura()
}
function descartarCaptura() {
  confirmandoDescarte.value = false
  borradores.captura = null
}
async function guardar() {
  const borrador = borradores.captura
  if (
    !borrador ||
    guardando.value ||
    validandoCuenta.value ||
    !borrador.cuentas.length ||
    !borrador.nombre.trim()
  )
    return
  guardando.value = true
  errorCaptura.value = ''
  try {
    const captura = await crearCaptura(
      borrador.nombre.trim(),
      borrador.cuentas.map(({ cm, origen }) => ({ cm, origen })),
    )
    // Ya se guardó: si después falla la lista, no queda un borrador que invite a repetirla
    if (borradores.captura === borrador) borradores.captura = null
    const anteriorId = posterior.value
    await cargarLista()
    posterior.value = captura.id
    if (anteriorId) anterior.value = anteriorId
    mensajeCaptura.value = `Captura «${captura.nombre}» guardada con ${captura.cuentas.length} CM. Podés consultarla después de reiniciar la aplicación.`
  } catch (e) {
    errorCaptura.value = mensaje(
      e,
      'No se pudo guardar la captura. Revisá la lista antes de reintentar.',
    )
  } finally {
    guardando.value = false
  }
}
const listas = computed(() => !!capturaAnterior.value && !!capturaPosterior.value)
const valida = computed(
  () => listas.value && capturaAnterior.value!.fecha < capturaPosterior.value!.fecha,
)
const coincide = (c: CuentaCaptura) =>
  (!origen.value || c.origen === origen.value) && (!cm.value.trim() || c.cm === cm.value.trim())
const comunes = computed(() => {
  if (!valida.value) return []
  const b = new Map(capturaPosterior.value!.cuentas.map((c) => [claveCuenta(c), c]))
  return capturaAnterior.value!.cuentas.filter(coincide).flatMap((a) => {
    const posterior = b.get(claveCuenta(a))
    return posterior
      ? [
          {
            antes: a,
            despues: posterior,
            diferencia: Number(posterior.importe) - Number(a.importe),
          },
        ]
      : []
  })
})
const excluidas = computed(() =>
  !valida.value
    ? 0
    : new Set(
        [...capturaAnterior.value!.cuentas, ...capturaPosterior.value!.cuentas]
          .filter(coincide)
          .map(claveCuenta),
      ).size - comunes.value.length,
)
const visibles = computed(() =>
  comunes.value.filter(
    (c) =>
      !soloCambios.value ||
      c.diferencia !== 0 ||
      c.antes.estado !== c.despues.estado ||
      c.antes.segmento !== c.despues.segmento,
  ),
)
const saldosGrafico = computed(() =>
  visibles.value.map((c) => ({
    cm: c.antes.cm,
    origen: c.antes.origen,
    antes: Number(c.antes.importe),
    despues: Number(c.despues.importe),
  })),
)
const totalAntes = computed(() => comunes.value.reduce((s, c) => s + Number(c.antes.importe), 0))
const totalDespues = computed(() =>
  comunes.value.reduce((s, c) => s + Number(c.despues.importe), 0),
)
const diferencia = computed(() => totalDespues.value - totalAntes.value)
const nuevas = computed(
  () =>
    comunes.value.filter((c) => Number(c.antes.importe) === 0 && Number(c.despues.importe) > 0)
      .length,
)
const sinDeuda = computed(
  () =>
    comunes.value.filter((c) => Number(c.antes.importe) > 0 && Number(c.despues.importe) === 0)
      .length,
)
const dinero = importe
const fecha = fechaHora
const variacion = (n: number) => `${n > 0 ? '+' : ''}${dinero(n)}`
function limpiar() {
  origen.value = ''
  cm.value = ''
  soloCambios.value = false
}
</script>

<template>
  <PaginaLayout titulo="Seguimiento de cuentas">
    <template v-if="!borradores.captura" #acciones>
      <button class="nueva boton" type="button" :disabled="guardando" @click="nuevaCaptura">
        Crear captura
      </button>
    </template>
    <template #barra>
      <section v-if="esqueletoLista" class="controles" aria-hidden="true">
        <SkeletonDetalle
          class="esqueleto-fechas"
          :etiquetas="['Captura anterior', 'Captura posterior']"
          tipo="campo"
          :columnas="2"
        />
        <SkeletonDetalle
          class="esqueleto-filtros"
          :etiquetas="['Origen', 'CM (opcional)']"
          tipo="campo"
          :columnas="2"
        />
      </section>
      <section
        v-else-if="!cargando && !error && capturas.length"
        class="controles"
        aria-label="Opciones de comparación"
      >
        <div class="fechas">
          <label
            >Captura anterior<select v-model="anterior">
              <option :value="undefined">Elegir captura</option>
              <option v-for="c in capturas" :key="c.id" :value="c.id">
                {{ fecha(c.fecha) }} · {{ c.nombre }} · {{ c.cantidadCuentas }} CM · {{ c.usuario }}
              </option>
            </select></label
          ><label
            >Captura posterior<select v-model="posterior">
              <option :value="undefined">Elegir captura</option>
              <option v-for="c in capturas" :key="c.id" :value="c.id">
                {{ fecha(c.fecha) }} · {{ c.nombre }} · {{ c.cantidadCuentas }} CM · {{ c.usuario }}
              </option>
            </select></label
          >
        </div>
        <div class="filtros">
          <label
            >Origen<select v-model="origen">
              <option value="">Todos los orígenes</option>
              <option value="INTENDENCIA">Intendencia</option>
              <option value="SUCIVE">SUCIVE</option>
            </select></label
          ><label
            >CM (opcional)<input
              v-model="cm"
              type="search"
              placeholder="Filtrar CM guardados" /></label
          ><button type="button" class="boton" @click="limpiar">Limpiar filtros</button>
        </div>
        <p class="ayuda">
          Sin filtro de CM se comparan todas las cuentas incluidas en ambas capturas.
        </p>
      </section>
      <div class="acciones-captura">
        <p class="aviso">
          La captura copia el estado actual de la base local de los CM que elegís seguir. No ejecuta
          una sincronización: su fecha de creación puede ser distinta de la fecha de actualización
          de los datos.
        </p>
      </div>
    </template>
    <form
      v-enfocar
      v-if="borradores.captura"
      class="formulario crear-captura"
      aria-label="Crear captura"
      @submit.prevent="guardar"
    >
      <h2>Crear captura de CM seleccionados</h2>
      <fieldset :disabled="guardando" class="formulario-captura">
        <label
          ><span class="requerido">Nombre de la captura</span
          ><input
            v-model="borradores.captura.nombre"
            maxlength="100"
            required
            placeholder="Ej.: Seguimiento de noviembre"
        /></label>
        <SelectorCuentas
          v-model="borradores.captura.cuentas"
          v-model:validando="validandoCuenta"
          :origen-inicial="origen || 'INTENDENCIA'"
          :texto-inicial="cm"
        />
        <div class="botones">
          <button type="button" class="boton" @click="cancelarCaptura">Cancelar</button
          ><button
            type="submit"
            class="boton boton-primario"
            :disabled="
              validandoCuenta ||
              !borradores.captura.cuentas.length ||
              !borradores.captura.nombre.trim()
            "
          >
            {{ guardando ? 'Guardando...' : 'Guardar captura' }}
          </button>
        </div>
      </fieldset>
      <p v-if="errorCaptura" role="alert" class="error">{{ errorCaptura }}</p>
    </form>
    <DialogoConfirmacion
      :abierto="confirmandoDescarte"
      titulo="Descartar captura"
      texto-confirmar="Descartar"
      texto-cancelar="Seguir editando"
      clase-confirmar="confirmar-descarte"
      peligro
      @confirmar="descartarCaptura"
      @cancelar="confirmandoDescarte = false"
    >
      <p>Se van a perder el nombre y las cuentas que elegiste.</p>
    </DialogoConfirmacion>
    <p v-if="mensajeCaptura" role="status" class="confirmacion">{{ mensajeCaptura }}</p>
    <AvisoCarga
      :activo="cargando || cargandoComparacion"
      :texto="cargando ? 'Cargando capturas' : 'Consultando capturas'"
    />
    <template v-if="cargando" />
    <div v-else-if="error" role="alert" class="alerta">
      <p>{{ error }}</p>
      <button type="button" class="boton" @click="cargarLista">Reintentar</button>
    </div>
    <p v-else-if="!capturas.length" class="alcance-capturas">
      Todavía no hay capturas guardadas. Creá la primera seleccionando los CM que querés seguir.
    </p>
    <template v-else>
      <p v-if="capturas.length < 2" class="nota">
        Creá otra captura más adelante para comparar cómo cambió la deuda.
      </p>
      <div v-if="esqueletoComparacion" aria-hidden="true">
        <section class="alcance-capturas">
          <SkeletonBloque ancho="70%" /><SkeletonBloque ancho="60%" /><SkeletonBloque
            ancho="14em"
          />
        </section>
        <div class="indicadores">
          <SkeletonTarjeta
            v-for="t in [
              'Saldo en captura anterior',
              'Saldo en captura posterior',
              'Variación de saldo',
            ]"
            :key="t"
            class="esqueleto-indicador"
            :titulo="t"
            :nota="false"
          />
        </div>
        <section class="detalle">
          <header>
            <div>
              <h2>Detalle de cambios por CM</h2>
              <p>Comparación de saldos entre las capturas seleccionadas</p>
            </div>
          </header>
          <div class="tabla-contenedor-datos">
            <table role="table" class="tabla-datos tabla-apilable">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">Cuenta / padrón</th>
                  <th role="columnheader" scope="col">Contribuyente</th>
                  <th role="columnheader" scope="col" class="numero">Anterior</th>
                  <th role="columnheader" scope="col" class="numero">Posterior</th>
                  <th role="columnheader" scope="col" class="numero">Variación</th>
                  <th role="columnheader" scope="col">Cambio observado</th>
                  <th role="columnheader" scope="col">Último movimiento informado</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                <SkeletonFilas
                  :columnas="7"
                  :filas="6"
                  :con-detalle="[0, 1]"
                  :derecha="[2, 3, 4]"
                  :anchos="['5em', '11em', '6em', '6em', '6em', '8em', '8em']"
                />
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <template v-else-if="cargandoComparacion" />
      <div v-else-if="errorComparacion" role="alert" class="alerta">
        <p>{{ errorComparacion }}</p>
        <button type="button" class="boton" @click="cargarComparacion">Reintentar</button>
      </div>
      <p v-else-if="listas && !valida" class="error" role="alert">
        La captura posterior debe ser más reciente que la anterior.
      </p>
      <template v-else-if="valida">
        <section class="alcance-capturas">
          <p>
            <strong>CM incluidos en la captura anterior:</strong>
            {{ capturaAnterior!.cuentas.map((c) => `${c.origen} · ${c.cm}`).join(' / ') }}
          </p>
          <p>
            <strong>CM incluidos en la captura posterior:</strong>
            {{ capturaPosterior!.cuentas.map((c) => `${c.origen} · ${c.cm}`).join(' / ') }}
          </p>
          <p>Se comparan {{ comunes.length }} cuentas incluidas en ambas capturas.</p>
          <p v-if="excluidas" class="cuentas-excluidas">
            {{ excluidas }} cuentas no se comparan porque no fueron incluidas en ambas capturas.
            Esto no indica que hayan pagado.
          </p>
        </section>
        <div v-if="comunes.length" class="indicadores">
          <div>
            <p class="indicador-nombre">Saldo en captura anterior</p>
            <strong class="indicador-valor">{{ dinero(totalAntes) }}</strong>
          </div>
          <div>
            <p class="indicador-nombre">Saldo en captura posterior</p>
            <strong class="indicador-valor">{{ dinero(totalDespues) }}</strong>
          </div>
          <div>
            <p class="indicador-nombre">Variación de saldo</p>
            <strong
              class="indicador-valor"
              :class="{ baja: diferencia < 0, sube: diferencia > 0 }"
              >{{ variacion(diferencia) }}</strong
            >
          </div>
        </div>
        <div v-if="comunes.length" class="indicadores movimientos">
          <div>
            <span>CM con deuda pendiente nueva</span><strong>{{ nuevas }}</strong>
          </div>
          <div>
            <span>CM que quedaron sin deuda pendiente</span><strong>{{ sinDeuda }}</strong>
          </div>
          <div>
            <span>Alcance</span><strong>Saldo por CM</strong
            ><small>No es una comparación de facturas individuales</small>
          </div>
        </div>
        <ResumenCambiosGrafico v-if="comunes.length" :cuentas="saldosGrafico" />
        <ComparacionSaldosGrafico
          v-if="comunes.length"
          :cuentas="saldosGrafico"
          :anterior="`${capturaAnterior!.nombre} (${fecha(capturaAnterior!.fecha)})`"
          :posterior="`${capturaPosterior!.nombre} (${fecha(capturaPosterior!.fecha)})`"
        />
        <section class="detalle" aria-labelledby="titulo-detalle-cambios">
          <header>
            <div>
              <h2 id="titulo-detalle-cambios">Detalle de cambios por CM</h2>
              <p>Comparación de saldos entre las capturas seleccionadas</p>
            </div>
            <label class="checkbox"
              ><input v-model="soloCambios" type="checkbox" />Solo mostrar cambios</label
            >
          </header>
          <div
            class="tabla-contenedor-datos"
            role="group"
            aria-label="Cambios por cuenta"
            tabindex="0"
          >
            <table role="table" class="tabla-datos tabla-apilable">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">Cuenta / padrón</th>
                  <th role="columnheader" scope="col">Contribuyente</th>
                  <th role="columnheader" scope="col" class="numero">Anterior</th>
                  <th role="columnheader" scope="col" class="numero">Posterior</th>
                  <th role="columnheader" scope="col" class="numero">Variación</th>
                  <th role="columnheader" scope="col">Cambio observado</th>
                  <th role="columnheader" scope="col">Último movimiento informado</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                <tr role="row" v-for="c in visibles" :key="claveCuenta(c.antes)">
                  <td data-etiqueta="Cuenta / padrón" role="cell" class="cuenta-detalle">
                    <strong>CM {{ c.despues.cm }}</strong
                    ><small
                      >{{ nombreOrigen(c.despues.origen) }} · Padrón
                      {{ c.despues.numeroPadron || '—' }}</small
                    >
                  </td>
                  <td data-etiqueta="Contribuyente" role="cell" class="persona-detalle">
                    {{ c.despues.nombre || 'Sin nombre'
                    }}<small>{{
                      c.despues.documento ? `Documento: ${c.despues.documento}` : 'Sin documento'
                    }}</small>
                  </td>
                  <td
                    data-etiqueta="Anterior"
                    role="cell"
                    class="numero saldo-detalle"
                    :title="`Sincronizado: ${c.antes.fechaSincronizacion ? fecha(c.antes.fechaSincronizacion) : 'sin fecha'}`"
                  >
                    {{ dinero(Number(c.antes.importe)) }}
                  </td>
                  <td
                    data-etiqueta="Posterior"
                    role="cell"
                    class="numero saldo-detalle"
                    :title="`Sincronizado: ${c.despues.fechaSincronizacion ? fecha(c.despues.fechaSincronizacion) : 'sin fecha'}`"
                  >
                    {{ dinero(Number(c.despues.importe)) }}
                  </td>
                  <td
                    data-etiqueta="Variación"
                    role="cell"
                    class="numero variacion-detalle"
                    :class="{
                      baja: c.diferencia < 0,
                      sube: c.diferencia > 0,
                      'sin-cambios': c.diferencia === 0,
                    }"
                  >
                    {{ variacion(c.diferencia) }}
                  </td>
                  <td data-etiqueta="Cambio observado" role="cell" class="cambio-detalle">
                    <span
                      :class="{
                        baja: c.diferencia < 0,
                        sube: c.diferencia > 0 && Number(c.antes.importe) > 0,
                        nueva: Number(c.antes.importe) === 0 && Number(c.despues.importe) > 0,
                        'sin-cambios': c.diferencia === 0,
                      }"
                      >{{ textoCambio(Number(c.antes.importe), Number(c.despues.importe)) }}</span
                    >
                    <small v-if="c.antes.estado !== c.despues.estado"
                      >{{ textoEstado(c.antes.estado) }} →
                      {{ textoEstado(c.despues.estado) }}</small
                    >
                    <small v-if="c.antes.segmento !== c.despues.segmento"
                      >{{ c.antes.segmento || 'Sin segmento' }} →
                      {{ c.despues.segmento || 'Sin segmento' }}</small
                    >
                  </td>
                  <td data-etiqueta="Último movimiento" role="cell" class="cobro-detalle">
                    <template v-if="c.despues.fechaUltimoCobro"
                      ><span>{{
                        c.despues.importeUltimoCobro != null
                          ? dinero(Number(c.despues.importeUltimoCobro))
                          : 'Importe sin informar'
                      }}</span
                      ><small>{{ soloFecha(c.despues.fechaUltimoCobro) }}</small
                      ><small
                        >Motivo: {{ c.despues.motivoUltimoCobro || 'Sin informar' }}</small
                      ></template
                    ><span v-else class="sin-cobro">Sin información</span>
                  </td>
                </tr>
                <tr role="row" v-if="!visibles.length">
                  <td role="cell" colspan="7" class="vacio">
                    {{
                      comunes.length
                        ? 'No hay cambios para la selección.'
                        : 'No hay CM incluidos en ambas capturas para estos filtros.'
                    }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>
    </template>
  </PaginaLayout>
</template>

<style scoped>
label {
  display: flex;
  flex-direction: column;
  gap: var(--espacio-4);
}
.controles,
.crear-captura,
.formulario-captura {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-12);
}
.crear-captura {
  max-width: 960px;
}
.fechas,
.filtros {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr)) auto;
  align-items: end;
  gap: var(--espacio-12) var(--espacio-16);
}
.controles :is(select, input) {
  width: 100%;
}
.aviso,
.alcance-capturas {
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
  overflow-wrap: anywhere;
}
.movimientos strong,
.movimientos small {
  display: block;
}
.movimientos small,
.detalle header p,
.sin-cambios,
.sin-cobro {
  color: var(--color-text-secondary);
}
.movimientos small {
  font-size: var(--texto-sm);
}
.esqueleto-indicador {
  --esqueleto-valor-tamano: var(--texto-titulo);
}
.detalle header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--espacio-8) var(--espacio-16);
  margin-bottom: var(--espacio-12);
}
.checkbox {
  flex-direction: row;
  align-items: center;
  gap: var(--espacio-8);
}
.cuenta-detalle,
.persona-detalle {
  overflow-wrap: anywhere;
}
.cambio-detalle,
.cobro-detalle {
  min-width: 140px;
}
.cobro-detalle > span {
  display: block;
}
@media (max-width: 599px) {
  .fechas,
  .filtros {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
