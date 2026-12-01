<script setup lang="ts">
import {
  fecha,
  importe,
  numero,
  origen as nombreOrigen,
  claseSegmento,
} from '@/shared/utils/formato'
import { ref } from 'vue'
import { ChevronDownIcon } from '@heroicons/vue/20/solid'
import FacturasPadronPanel from './FacturasPadronPanel.vue'
import HistorialPadronPanel from './HistorialPadronPanel.vue'
import type { DeudaApi } from '@/modules/cartera/types/cartera'

defineProps<{
  deudas: DeudaApi[]
  deudaSeleccionadaId?: number
}>()

type VistaDetalle = 'saldo' | 'resumen' | 'facturas' | 'historial'
const detalleAbiertoId = ref<number>()
const vistaDetalle = ref<VistaDetalle>('saldo')
function alternarDetalle(id: number) {
  if (detalleAbiertoId.value === id) detalleAbiertoId.value = undefined
  else {
    detalleAbiertoId.value = id
    vistaDetalle.value = 'saldo'
  }
}

const emit = defineEmits<{ seleccionar: [deudaId: number] }>()

const getSegmentoClass = (segmento: string | undefined) => claseSegmento(segmento)

const formatoImporte = importe
const formatoDesglose = (valor: number | null | undefined) =>
  valor == null ? 'Sin informar' : importe(valor)
const formatoFecha = fecha
</script>

<template>
  <section class="deudas">
    <p v-if="deudas.length === 0" class="vacio">No hay padrones para mostrar.</p>

    <div
      v-else
      class="tabla-contenedor-datos"
      role="group"
      aria-label="Padrones del contribuyente"
      tabindex="0"
    >
      <table
        class="tabla-datos tabla-apilable"
        role="table"
        aria-label="Padrones del contribuyente"
      >
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader" class="col-left">Padrón</th>
            <th scope="col" role="columnheader" class="col-left">Origen</th>
            <th scope="col" role="columnheader" class="col-left">PadTipo</th>
            <th scope="col" role="columnheader" class="col-left">Tributos</th>
            <th scope="col" role="columnheader" class="col-left">Desde</th>
            <th scope="col" role="columnheader" class="col-right">Días vencido</th>
            <th scope="col" role="columnheader" class="col-left">Segmento</th>
            <th scope="col" role="columnheader" class="col-right">Importe</th>
            <th scope="col" role="columnheader">Detalle</th>
          </tr>
        </thead>

        <tbody role="rowgroup">
          <template v-for="deuda in deudas" :key="deuda.id">
            <tr role="row" :class="{ seleccionada: deuda.id === deudaSeleccionadaId }">
              <td role="cell" class="col-left celda-padron">
                <button
                  type="button"
                  class="enlace enlace-padron"
                  :aria-label="`Ver gestiones del padrón ${deuda.padron.numeroPadron || 'sin número'}, CM ${deuda.padron.cm}, ${nombreOrigen(deuda.padron.origen)}`"
                  :aria-current="deuda.id === deudaSeleccionadaId ? 'true' : undefined"
                  @click="emit('seleccionar', deuda.id)"
                >
                  {{ deuda.padron.numeroPadron || '—' }}
                </button>
                <span class="dato-secundario">CM: {{ deuda.padron.cm }}</span>
                <span v-if="deuda.padron.matricula" class="dato-secundario"
                  >Matrícula: {{ deuda.padron.matricula }}</span
                >
              </td>

              <td role="cell" data-etiqueta="Origen" class="col-left">
                {{ nombreOrigen(deuda.padron.origen) }}
              </td>
              <td role="cell" data-etiqueta="PadTipo" class="col-left">
                {{ deuda.padron.tipoPadron || '—' }}
              </td>

              <td role="cell" data-etiqueta="Tributos" class="col-left">
                <span class="tributos">{{
                  deuda.tributos.map((t) => t.descripcion || t.codigo).join(', ') || '—'
                }}</span>
              </td>

              <td role="cell" data-etiqueta="Desde" class="col-left num">
                {{ formatoFecha(deuda.deudaDesde) }}
              </td>

              <td role="cell" data-etiqueta="Días vencido" class="col-right num">
                {{ numero(deuda.diasAtraso) }}
              </td>

              <td role="cell" data-etiqueta="Segmento" class="col-left">
                <span class="segmento" :class="getSegmentoClass(deuda.segmentoMora?.nombre)">
                  {{ deuda.segmentoMora?.nombre ?? 'Sin segmento' }}
                </span>
              </td>

              <td role="cell" data-etiqueta="Importe" class="col-right num importe">
                {{ formatoImporte(deuda.importe) }}
              </td>
              <td role="cell" class="col-detalle">
                <button
                  type="button"
                  class="enlace boton-detalle"
                  :aria-label="`${detalleAbiertoId === deuda.id ? 'Ocultar' : 'Ver'} detalle del padrón ${deuda.padron.numeroPadron}, CM ${deuda.padron.cm}`"
                  :aria-expanded="detalleAbiertoId === deuda.id"
                  :aria-controls="`detalle-${deuda.id}`"
                  @click="alternarDetalle(deuda.id)"
                >
                  {{ detalleAbiertoId === deuda.id ? 'Ocultar detalle' : 'Ver detalle'
                  }}<ChevronDownIcon
                    aria-hidden="true"
                    :class="{ girado: detalleAbiertoId === deuda.id }"
                  />
                </button>
              </td>
            </tr>
            <tr
              v-if="detalleAbiertoId === deuda.id"
              :id="`detalle-${deuda.id}`"
              role="row"
              class="fila-detalle"
            >
              <td colspan="9" role="cell">
                <section class="panel-detalle" :aria-label="`Detalle del CM ${deuda.padron.cm}`">
                  <header class="cabecera-detalle">
                    <div>
                      <h2>Detalle del padrón {{ deuda.padron.numeroPadron || '—' }}</h2>
                      <p>
                        {{ nombreOrigen(deuda.padron.origen) }} · CM {{ deuda.padron.cm
                        }}<template v-if="deuda.padron.matricula">
                          · {{ deuda.padron.matricula }}</template
                        >
                      </p>
                    </div>
                    <RouterLink
                      class="enlace enlace-evolucion"
                      :to="{
                        name: 'seguimiento-cuentas',
                        query: {
                          cm: deuda.padron.cm,
                          origen: deuda.padron.origen ?? 'INTENDENCIA',
                        },
                      }"
                      :aria-label="`Ver evolución del CM ${deuda.padron.cm}, ${nombreOrigen(deuda.padron.origen)}`"
                      >Ver evolución</RouterLink
                    >
                  </header>
                  <div class="opciones-detalle" role="group" aria-label="Información del padrón">
                    <button
                      type="button"
                      class="opcion-saldo"
                      :aria-pressed="vistaDetalle === 'saldo'"
                      @click="vistaDetalle = 'saldo'"
                    >
                      Desglose del saldo
                    </button>
                    <button
                      type="button"
                      class="opcion-resumen"
                      :aria-pressed="vistaDetalle === 'resumen'"
                      @click="vistaDetalle = 'resumen'"
                    >
                      Facturas y años de deuda
                    </button>
                    <button
                      type="button"
                      class="enlace-facturas"
                      :aria-pressed="vistaDetalle === 'facturas'"
                      @click="vistaDetalle = 'facturas'"
                    >
                      Facturas individuales
                    </button>
                    <button
                      type="button"
                      class="enlace-historial"
                      :aria-pressed="vistaDetalle === 'historial'"
                      @click="vistaDetalle = 'historial'"
                    >
                      Personas vinculadas
                    </button>
                  </div>
                  <div v-if="vistaDetalle === 'saldo'" class="contenido-detalle desglose-saldo">
                    <h3>Desglose del saldo</h3>
                    <dl>
                      <div>
                        <dt>Deuda de facturas</dt>
                        <dd>{{ formatoDesglose(deuda.deudaFacturas) }}</dd>
                      </div>
                      <div>
                        <dt>Saldo a favor</dt>
                        <dd>{{ formatoDesglose(deuda.saldoAFavor) }}</dd>
                      </div>
                      <div>
                        <dt>Crédito descontado</dt>
                        <dd>{{ formatoDesglose(deuda.creditoDescontado) }}</dd>
                      </div>
                      <div>
                        <dt>Deuda neta</dt>
                        <dd>{{ formatoDesglose(deuda.importe) }}</dd>
                      </div>
                    </dl>
                  </div>
                  <div
                    v-else-if="vistaDetalle === 'resumen'"
                    class="contenido-detalle facturas-anios"
                  >
                    <h3>Facturas y años de deuda</h3>
                    <dl>
                      <div>
                        <dt>Facturas vencidas consideradas</dt>
                        <dd>{{ deuda.cantidadFacturasVencidas ?? 'Sin informar' }}</dd>
                      </div>
                      <div>
                        <dt>Facturas con importe positivo</dt>
                        <dd>{{ deuda.cantidadFacturasConDeuda ?? 'Sin informar' }}</dd>
                      </div>
                      <div>
                        <dt>Año de facturación desde</dt>
                        <dd>{{ deuda.anioDesde ?? 'Sin informar' }}</dd>
                      </div>
                      <div>
                        <dt>Año de facturación hasta</dt>
                        <dd>{{ deuda.anioHasta ?? 'Sin informar' }}</dd>
                      </div>
                      <div>
                        <dt>Cantidad de años con deuda</dt>
                        <dd>{{ deuda.cantidadAniosDeuda ?? 'Sin informar' }}</dd>
                      </div>
                      <div>
                        <dt>Años con deuda</dt>
                        <dd>{{ deuda.aniosDeuda || 'Sin informar' }}</dd>
                      </div>
                    </dl>
                    <p class="aclaracion-facturas">
                      Los contadores corresponden a facturas pendientes y vencidas. El importe
                      positivo se considera antes de aplicar el saldo a favor.
                    </p>
                  </div>
                  <div v-else-if="vistaDetalle === 'facturas'" class="contenido-externo">
                    <FacturasPadronPanel
                      :key="deuda.id"
                      :deuda-id="deuda.id"
                      :numero-padron="deuda.padron.numeroPadron"
                      :cm="deuda.padron.cm"
                      :origen="deuda.padron.origen"
                    />
                  </div>
                  <div v-else class="contenido-externo">
                    <HistorialPadronPanel
                      :key="deuda.id"
                      :deuda-id="deuda.id"
                      :cm="deuda.padron.cm"
                      :origen="deuda.padron.origen"
                    />
                  </div>
                </section>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.num,
dd {
  font-variant-numeric: tabular-nums;
}
.tabla-datos .col-right {
  text-align: right;
}
.tabla-datos > tbody > tr > .num {
  white-space: nowrap;
}
.importe {
  font-weight: 600;
  white-space: nowrap;
}
.tributos {
  overflow-wrap: anywhere;
}
tr.seleccionada {
  background: var(--color-surface-secondary);
}
tr.seleccionada > td:first-child {
  box-shadow: inset 2px 0 0 var(--color-primary);
}
.dato-secundario {
  display: block;
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
.segmento {
  color: var(--color-text-fuerte);
  font-weight: 600;
}
/* Solo la mora más grave lleva color, siempre junto con su nombre */
.segmento.tardia {
  color: var(--color-error);
}

.enlace-padron,
.boton-detalle,
.enlace-evolucion {
  min-height: 28px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-primary);
  font-weight: 500;
}
.enlace-padron {
  font-weight: 600;
}
.enlace-padron:hover,
.boton-detalle:hover,
.enlace-evolucion:hover {
  text-decoration: underline;
}
.boton-detalle {
  display: inline-flex;
  align-items: center;
  gap: var(--espacio-4);
  white-space: nowrap;
}
.boton-detalle svg {
  width: 16px;
  height: 16px;
}
.boton-detalle .girado {
  transform: rotate(180deg);
}

/* Detalle: se abre debajo de la fila, separado solo por líneas */
.tabla-datos > tbody > .fila-detalle > td {
  padding: var(--espacio-16);
  background: var(--color-surface-secondary);
}
.cabecera-detalle {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--espacio-4) var(--espacio-16);
}
.cabecera-detalle h2 {
  font-size: var(--texto-base);
  font-weight: 600;
}
.cabecera-detalle p,
.aclaracion-facturas,
dt {
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
.opciones-detalle {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--espacio-16);
  margin-top: var(--espacio-8);
  border-bottom: 1px solid var(--color-border);
}
.opciones-detalle button {
  margin-bottom: -1px;
  padding: var(--espacio-8) 0;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--color-text-secondary);
}
.opciones-detalle button[aria-pressed='true'] {
  border-bottom-color: var(--color-primary);
  color: var(--color-primary);
  font-weight: 600;
}
.contenido-detalle,
.contenido-externo {
  padding-top: var(--espacio-16);
}
dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
  gap: var(--espacio-12) var(--espacio-16);
  margin: var(--espacio-8) 0 0;
}
dd {
  margin: 2px 0 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.aclaracion-facturas {
  margin-top: var(--espacio-12);
}
@media (max-width: 599px) {
  .enlace-padron,
  .boton-detalle,
  .enlace-evolucion,
  .opciones-detalle button {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
  .tabla-datos > tbody > .fila-detalle > td {
    padding: var(--espacio-12) 0;
  }
}
@media (max-width: 899px) {
  tr.seleccionada {
    padding-inline: var(--espacio-12) var(--espacio-8);
    box-shadow: inset 2px 0 0 var(--color-primary);
  }
  tr.seleccionada > td:first-child {
    box-shadow: none;
  }
}
@media (pointer: coarse) {
  .enlace-padron,
  .boton-detalle,
  .enlace-evolucion,
  .opciones-detalle button {
    min-height: 44px;
  }
}
</style>
