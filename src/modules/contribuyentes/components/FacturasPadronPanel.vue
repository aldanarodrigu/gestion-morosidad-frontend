<script setup lang="ts">
import { useConsulta } from '@/shared/composables/useConsulta'
import PaginacionTabla from '@/shared/components/PaginacionTabla.vue'
import { fecha, origen as nombreOrigen } from '@/shared/utils/formato'
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { obtenerFacturas, obtenerFacturasCanceladas } from '../services/facturaService'
import type { FacturaPadron, MontoUnidad } from '../services/facturaService'
import AvisoCarga from '@/shared/components/esqueleto/AvisoCarga.vue'
import SkeletonBloque from '@/shared/components/esqueleto/SkeletonBloque.vue'
import SkeletonFilas from '@/shared/components/esqueleto/SkeletonFilas.vue'
import { useEsqueleto } from '@/shared/composables/useEsqueleto'
const props = defineProps<
  { numeroPadron: string; cm: string; origen?: string } & (
    { deudaId: number; cancelacionId?: never } | { deudaId?: never; cancelacionId: number }
  )
>()
const filtros = reactive({ estado: '', vencida: '', incluirConvenios: true })
const facturas = shallowRef<FacturaPadron[]>([])
const pagina = ref(0)
const porPagina = 50
const totalPaginas = computed(() => Math.ceil(facturas.value.length / porPagina))
const visibles = computed(() =>
  facturas.value.slice(pagina.value * porPagina, (pagina.value + 1) * porPagina),
)
const { cargando, error, ejecutar } = useConsulta<{ data: FacturaPadron[] }>()
const esqueleto = useEsqueleto(() => cargando.value)
async function cargar() {
  facturas.value = []
  pagina.value = 0
  const respuesta = await ejecutar(
    (signal) =>
      props.cancelacionId === undefined
        ? obtenerFacturas(props.deudaId!, { ...filtros }, signal)
        : obtenerFacturasCanceladas(props.cancelacionId, signal),
    'No se pudieron consultar las facturas. Intentá nuevamente.',
  )
  if (respuesta) facturas.value = respuesta.data
}
watch(
  () => [
    props.deudaId,
    props.cancelacionId,
    filtros.estado,
    filtros.vencida,
    filtros.incluirConvenios,
  ],
  cargar,
  { immediate: true },
)
function monto(m: MontoUnidad) {
  if (m.monto === null) return 'Importe no disponible'
  const [entero, decimales] = m.monto.split('.')
  const valor = `${entero!.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${decimales ? ',' + decimales : ''}`
  return `${valor} ${m.moneda || (m.unidad_codigo != null ? '· Unidad ' + m.unidad_codigo : '· Moneda sin identificar')}`
}
</script>

<template>
  <section class="facturas-panel" :aria-label="`Facturas del padrón ${numeroPadron}`">
    <header>
      <component :is="cancelacionId === undefined ? 'h3' : 'h2'" class="titulo">
        {{ cancelacionId === undefined ? 'Facturas' : 'Facturas canceladas' }} del padrón
        {{ numeroPadron }}
      </component>
      <p>{{ nombreOrigen(origen) }} · CM {{ cm }} · Datos consultados en el momento</p>
    </header>
    <div v-if="cancelacionId === undefined" class="filtros-facturas">
      <label class="campo-form"
        >Estado<select v-model="filtros.estado">
          <option value="">Todos los estados</option>
          <option value="PENDIENTE">Pendientes</option>
          <option value="CANCELADA">Canceladas (pagadas)</option>
        </select></label
      >
      <label class="campo-form"
        >Vencimiento<select v-model="filtros.vencida">
          <option value="">Todos los vencimientos</option>
          <option value="true">Pendientes vencidas</option>
          <option value="false">No vencidas (incluye pagadas)</option>
        </select></label
      >
      <label class="check-convenios"
        ><input v-model="filtros.incluirConvenios" type="checkbox" />Incluir convenios
        vinculados</label
      >
    </div>
    <AvisoCarga :activo="cargando" texto="Consultando facturas" />
    <template v-if="esqueleto">
      <p class="cantidad" aria-hidden="true"><SkeletonBloque ancho="16em" /></p>
      <div class="tabla-facturas" aria-hidden="true">
        <table class="tabla-datos">
          <thead>
            <tr>
              <th scope="col">Factura</th>
              <th scope="col">Tributo</th>
              <th scope="col">Año / cuota</th>
              <th scope="col">Importe / moneda</th>
              <th scope="col">Estado</th>
              <th scope="col">Vencimiento</th>
            </tr>
          </thead>
          <tbody>
            <SkeletonFilas
              :columnas="6"
              :filas="6"
              :con-detalle="[1, 2, 5]"
              :anchos="['5em', '10em', '4em', '7em', '6em', '6em']"
            />
          </tbody>
        </table>
      </div>
    </template>
    <template v-else-if="cargando" />
    <div v-else-if="error" role="alert" class="alerta">
      <p>{{ error }}</p>
      <button type="button" class="boton" @click="cargar">Reintentar</button>
    </div>
    <template v-else>
      <p class="cantidad">
        {{ facturas.length }} {{ facturas.length === 1 ? 'factura' : 'facturas' }} · Todas las filas
        de la consulta
      </p>
      <p v-if="!facturas.length" class="vacio">No hay facturas para estos filtros.</p>
      <div v-else class="tabla-facturas" role="region" aria-label="Lista de facturas" tabindex="0">
        <table
          role="table"
          :aria-label="`Facturas del padrón ${numeroPadron}`"
          class="tabla-datos tabla-apilable"
        >
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Factura</th>
              <th scope="col" role="columnheader">Tributo</th>
              <th scope="col" role="columnheader">Año / cuota</th>
              <th scope="col" role="columnheader">Importe / moneda</th>
              <th scope="col" role="columnheader">Estado</th>
              <th scope="col" role="columnheader">Vencimiento</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            <tr role="row" v-for="(f, indice) in visibles" :key="`${f.factura_id}-${indice}`">
              <td role="cell" data-etiqueta="Factura">
                <div>
                  {{ f.factura_id
                  }}<small v-if="f.convenio_cm != null">Convenio CM {{ f.convenio_cm }}</small>
                </div>
              </td>
              <td role="cell" data-etiqueta="Tributo">
                <div>
                  {{ f.tributo || 'Sin tributo informado'
                  }}<small v-if="f.periodo_desde || f.periodo_hasta"
                    >Período: {{ fecha(f.periodo_desde) }} – {{ fecha(f.periodo_hasta) }}</small
                  >
                </div>
              </td>
              <td role="cell" data-etiqueta="Año / cuota">
                <div>
                  {{ f.anio ?? '—'
                  }}<small>Cuota {{ f.cuota ?? '—' }} / {{ f.total_cuotas ?? '—' }}</small>
                </div>
              </td>
              <td role="cell" data-etiqueta="Importe" class="monto">
                <div>
                  <template v-if="f.montos_por_unidad?.length"
                    ><span v-for="(m, i) in f.montos_por_unidad" :key="i" class="unidad">{{
                      monto(m)
                    }}</span></template
                  ><template v-else>{{ monto(f) }}</template>
                </div>
              </td>
              <td role="cell" data-etiqueta="Estado">
                <div>
                  {{
                    f.estado === 'CANCELADA'
                      ? 'Cancelada'
                      : f.estado === 'PENDIENTE'
                        ? 'Pendiente'
                        : f.estado || 'Sin informar'
                  }}
                </div>
              </td>
              <td role="cell" data-etiqueta="Vencimiento">
                <div>
                  {{ fecha(f.fecha_vencimiento)
                  }}<small>{{
                    f.vencida === true
                      ? 'Vencida'
                      : f.vencida === false
                        ? 'No vencida / pagada'
                        : 'Vencimiento sin determinar'
                  }}</small>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <PaginacionTabla
        v-if="totalPaginas > 1"
        class="paginas"
        :pagina="pagina"
        :total-paginas="totalPaginas"
        :total-elementos="facturas.length"
        :tamanio="porPagina"
        :tamanios="[porPagina]"
        elementos="facturas"
        @cambiar-pagina="pagina = $event"
      />
    </template>
    <p v-if="cancelacionId !== undefined" class="ayuda">
      Facturas del CM que la fuente informa como canceladas al momento de la consulta. No hay una
      asociación con el número de cobro seleccionado.
    </p>
    <p v-else class="ayuda">
      El detalle puede incluir facturas pagadas, aún no vencidas y de convenios. Sus importes no
      reemplazan el saldo de cartera. Las monedas y unidades se muestran por separado.
    </p>
  </section>
</template>

<style scoped>
.facturas-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-12);
}
.titulo {
  font-size: var(--texto-base);
}
header p,
.cantidad {
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
.filtros-facturas {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: var(--espacio-12) var(--espacio-16);
}
.check-convenios {
  display: flex;
  align-items: center;
  gap: var(--espacio-8);
  min-height: var(--control-alto);
}
.tabla-facturas {
  overflow-x: auto;
}
.monto {
  font-variant-numeric: tabular-nums;
}
.unidad {
  display: block;
}
.paginas {
  padding-inline: 0;
}
</style>
