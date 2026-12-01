<script setup lang="ts">
import { ref, watch } from 'vue'
import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/vue/24/outline'
import EtiquetaMora from '@/shared/components/EtiquetaMora.vue'
import SkeletonFilas from '@/shared/components/esqueleto/SkeletonFilas.vue'
import { formatoImporte, formatoNumero } from '@/shared/utils/formato'
import { nivelMoraPorOrden } from '@/shared/utils/mora'
import { useEsqueleto } from '@/shared/composables/useEsqueleto'
import CarteraTable from './CarteraTable.vue'
import type { CarteraGrupo } from '../types/cartera'

const props = withDefaults(
  defineProps<{ grupos: CarteraGrupo[]; cargando?: boolean; filasEsqueleto?: number }>(),
  { cargando: false, filasEsqueleto: 20 },
)
const esqueleto = useEsqueleto(() => props.cargando)
const abiertos = ref(new Set<string>())
watch(
  () => props.grupos,
  () => (abiertos.value = new Set()),
)
function alternar(clave: string) {
  if (abiertos.value.has(clave)) abiertos.value.delete(clave)
  else abiertos.value.add(clave)
}
</script>

<template>
  <div
    class="tabla-contenedor-datos"
    :aria-busy="cargando || undefined"
    role="group"
    aria-label="Cartera por contribuyente"
    tabindex="0"
  >
    <table
      role="table"
      class="tabla-datos tabla-a-ras tabla-apilable"
      aria-label="Cartera agrupada por documento"
    >
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col">Documento</th>
          <th role="columnheader" scope="col">Contribuyente</th>
          <th role="columnheader" scope="col" class="numero">Deudas</th>
          <th role="columnheader" scope="col">Segmento más avanzado</th>
          <th role="columnheader" scope="col" class="numero">Días máx. vencido</th>
          <th role="columnheader" scope="col" class="numero">Deuda total</th>
          <th role="columnheader" scope="col">Detalle</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        <SkeletonFilas
          v-if="esqueleto"
          :columnas="7"
          :filas="filasEsqueleto"
          relleno-extremos="var(--espacio-24)"
          :derecha="[2, 4, 5]"
          :anchos="['7em', '12em', '2em', '8em', '3em', '7em', '6em']"
        />
        <template v-else>
          <template v-for="(grupo, indice) in grupos" :key="grupo.clave">
            <tr role="row" class="grupo">
              <td data-etiqueta="Documento" role="cell" class="documento">
                {{ grupo.documento || 'Sin documento' }}
              </td>
              <td data-etiqueta="Contribuyente" role="cell" class="nombres">
                <p v-for="nombre in grupo.nombres" :key="nombre">{{ nombre }}</p>
              </td>
              <td data-etiqueta="Deudas" role="cell" class="numero">
                {{ formatoNumero(grupo.deudas.length) }}
              </td>
              <td data-etiqueta="Segmento más avanzado" role="cell">
                <EtiquetaMora :nivel="nivelMoraPorOrden(grupo.segmentoMora?.orden)">
                  {{ grupo.segmentoMora?.nombre || 'Sin segmento' }}
                </EtiquetaMora>
              </td>
              <td data-etiqueta="Días máx. vencido" role="cell" class="numero">
                {{ grupo.diasAtrasoMaximos == null ? '—' : formatoNumero(grupo.diasAtrasoMaximos) }}
              </td>
              <td data-etiqueta="Deuda total" role="cell" class="numero importe">
                {{ formatoImporte(grupo.importeTotal) }}
              </td>
              <td role="cell">
                <button
                  type="button"
                  class="ver-deudas enlace"
                  :aria-expanded="abiertos.has(grupo.clave)"
                  :aria-controls="`grupo-deudas-${indice}`"
                  :aria-label="`${abiertos.has(grupo.clave) ? 'Ocultar' : 'Ver'} deudas de ${grupo.nombres.join(', ')} (${grupo.documento || 'sin documento'})`"
                  @click="alternar(grupo.clave)"
                >
                  <component
                    :is="abiertos.has(grupo.clave) ? ChevronDownIcon : ChevronRightIcon"
                    aria-hidden="true"
                  />
                  {{ abiertos.has(grupo.clave) ? 'Ocultar' : 'Ver deudas' }}
                </button>
              </td>
            </tr>
            <tr
              role="row"
              v-if="abiertos.has(grupo.clave)"
              :id="`grupo-deudas-${indice}`"
              class="detalle-grupo fila-detalle"
            >
              <td role="cell" colspan="7">
                <p class="ayuda">Seleccioná una deuda para consultar o registrar sus gestiones.</p>
                <CarteraTable :cartera="grupo.deudas" />
              </td>
            </tr>
          </template>
        </template>
        <tr role="row" v-if="!grupos.length && !cargando">
          <td role="cell" colspan="7" class="vacio">No hay registros para mostrar.</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.documento {
  white-space: nowrap;
}
.nombres {
  min-width: 200px;
  font-weight: 500;
}
.importe {
  font-weight: 600;
}
.ver-deudas {
  white-space: nowrap;
}
.detalle-grupo .ayuda {
  margin-bottom: var(--espacio-8);
}
</style>
