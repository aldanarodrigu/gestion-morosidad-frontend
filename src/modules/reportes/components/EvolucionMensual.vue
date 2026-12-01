<script setup lang="ts">
import { fechaHora, importe, numero, origen } from '@/shared/utils/formato'
import type { EvolucionMensualCartera } from '../services/reporteService'

defineProps<{ filas: EvolucionMensualCartera[] }>()

const formatoMes = new Intl.DateTimeFormat('es-UY', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
</script>

<template>
  <section class="evolucion" aria-labelledby="evolucion-titulo">
    <header>
      <h2 id="evolucion-titulo">Evolución mensual y recaudación</h2>
      <p>Saldos al cierre y pagos registrados por mes y origen.</p>
    </header>

    <div class="tabla-contenedor-datos" role="group" aria-label="Evolución mensual" tabindex="0">
      <table role="table" class="tabla-datos tabla-apilable" aria-labelledby="evolucion-titulo">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">Mes</th>
            <th role="columnheader" scope="col">Origen</th>
            <th role="columnheader" scope="col">Estado del cierre</th>
            <th role="columnheader" scope="col" class="numero">Saldo pendiente</th>
            <th role="columnheader" scope="col" class="numero">Pagos registrados</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          <tr role="row" v-for="fila in filas" :key="fila.mes + fila.origen">
            <td data-etiqueta="Mes" role="cell" class="mes">
              {{ formatoMes.format(new Date(fila.mes)) }}
            </td>
            <td data-etiqueta="Origen" role="cell">{{ origen(fila.origen) }}</td>
            <td data-etiqueta="Estado del cierre" role="cell">
              <template v-if="fila.enCurso">
                <span>En curso</span>
                <small>Saldo actual</small>
              </template>
              <template v-else-if="fila.corte">
                <span>Cerrado</span>
                <small>{{ fechaHora(fila.corte) }}</small>
                <small v-if="fila.anioMinimo">Deudas desde {{ fila.anioMinimo }}</small>
              </template>
              <span v-else class="atenuado">Sin cierre</span>
            </td>
            <td data-etiqueta="Saldo pendiente" role="cell" class="numero">
              {{ importe(fila.saldoPendiente) }}
            </td>
            <td data-etiqueta="Pagos registrados" role="cell" class="numero">
              <template v-if="fila.cantidadPagos">
                <span>{{
                  fila.importePagos === null ? 'Importe sin informar' : importe(fila.importePagos)
                }}</span>
                <small
                  >{{ numero(fila.cantidadPagos) }}
                  {{ fila.cantidadPagos === 1 ? 'pago' : 'pagos' }}</small
                >
              </template>
              <span v-else class="atenuado">Sin registros</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="ayuda">
      Los filtros de PadTipo y mora se aplican al saldo. Los pagos se muestran por origen, según los
      cobros informados por cada proveedor. El mes en curso incluye los pagos del día 1 hasta hoy.
    </p>
  </section>
</template>

<style scoped>
.evolucion {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-12);
}
header p,
.atenuado {
  color: var(--color-text-secondary);
}
header p {
  font-size: var(--texto-sm);
}
.mes {
  font-weight: 600;
}
.mes::first-letter {
  text-transform: uppercase;
}
</style>
