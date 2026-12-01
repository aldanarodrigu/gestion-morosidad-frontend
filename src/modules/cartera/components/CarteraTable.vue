<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import EtiquetaMora from '@/shared/components/EtiquetaMora.vue'
import SkeletonFilas from '@/shared/components/esqueleto/SkeletonFilas.vue'
import { formatoImporte, formatoNumero } from '@/shared/utils/formato'
import { nivelMoraPorNombre } from '@/shared/utils/mora'
import { useEsqueleto } from '@/shared/composables/useEsqueleto'
import type { CarteraItem } from '../types/cartera'

const props = withDefaults(
  defineProps<{
    cartera: CarteraItem[]
    cargando?: boolean
    filasEsqueleto?: number
  }>(),
  { cargando: false, filasEsqueleto: 20 },
)

// Al paginar o filtrar, las filas anteriores quedan hasta que la carga supera la demora.
const esqueleto = useEsqueleto(() => props.cargando)

const router = useRouter()

function irAContribuyente(event: MouseEvent, contribuyenteId: number, deudaId: number) {
  if ((event.target as HTMLElement).closest('a, button')) return

  router.push({ path: `/contribuyentes/${contribuyenteId}`, query: { deuda: String(deudaId) } })
}

// Filas con todas sus acciones sugeridas desplegadas en la celda.
const accionesAbiertas = ref(new Set<number>())
watch(
  () => props.cartera,
  () => (accionesAbiertas.value = new Set()),
)

function alternarAcciones(id: number) {
  const abiertas = new Set(accionesAbiertas.value)
  if (abiertas.has(id)) abiertas.delete(id)
  else abiertas.add(id)
  accionesAbiertas.value = abiertas
}
</script>

<template>
  <div
    class="tabla-contenedor-datos"
    :aria-busy="cargando || undefined"
    role="group"
    aria-label="Deudas de la cartera"
    tabindex="0"
  >
    <table
      role="table"
      class="tabla-datos tabla-a-ras tabla-apilable"
      aria-label="Cartera de morosidad"
    >
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col">CM</th>
          <th role="columnheader" scope="col">Padrón</th>
          <th role="columnheader" scope="col">Contribuyente</th>
          <th role="columnheader" scope="col" class="ocultar-bajo-tablet">Origen</th>
          <th role="columnheader" scope="col" class="ocultar-bajo-tablet">PadTipo</th>
          <th role="columnheader" scope="col" class="ocultar-bajo-notebook">Tributo</th>
          <th role="columnheader" scope="col">Segmento</th>
          <th role="columnheader" scope="col" class="numero">Días vencido</th>
          <th role="columnheader" scope="col" class="numero">Deuda</th>
          <th role="columnheader" scope="col" class="numero ocultar-bajo-notebook">Gestiones</th>
          <th role="columnheader" scope="col" class="col-acciones">Acción sugerida</th>
        </tr>
      </thead>

      <tbody role="rowgroup">
        <SkeletonFilas
          v-if="esqueleto"
          :columnas="11"
          :filas="filasEsqueleto"
          relleno-extremos="var(--espacio-24)"
          :clases="[
            undefined,
            undefined,
            undefined,
            'ocultar-bajo-tablet',
            'ocultar-bajo-tablet',
            'ocultar-bajo-notebook',
            undefined,
            undefined,
            undefined,
            'ocultar-bajo-notebook',
          ]"
          :con-detalle="[1, 2]"
          :derecha="[7, 8, 9]"
          :anchos="['4em', '5em', '12em', '6em', '3em', '8em', '7em', '3em', '6em', '2em', '10em']"
        />
        <template v-else>
          <tr
            role="row"
            v-for="item in cartera"
            :key="item.id"
            class="clickable-row"
            @click="irAContribuyente($event, item.contribuyenteId, item.id)"
          >
            <td data-etiqueta="CM" role="cell" class="cm">
              <RouterLink
                :to="{
                  path: `/contribuyentes/${item.contribuyenteId}`,
                  query: { deuda: String(item.id) },
                }"
                class="cm-link enlace"
              >
                {{ item.cm }}
              </RouterLink>
            </td>

            <td data-etiqueta="Padrón" role="cell">
              {{ item.numeroPadron || '—'
              }}<small v-if="item.matricula">Matrícula: {{ item.matricula }}</small>
            </td>

            <td data-etiqueta="Contribuyente" role="cell" class="contribuyente">
              {{ item.contribuyente }}
              <small>Documento: {{ item.documento || 'Sin documento' }}</small>
            </td>
            <td data-etiqueta="Origen" role="cell" class="ocultar-bajo-tablet">
              {{ item.origen }}
            </td>
            <td data-etiqueta="PadTipo" role="cell" class="ocultar-bajo-tablet">
              {{ item.tipoPadron || '—' }}
            </td>
            <td data-etiqueta="Tributo" role="cell" class="ocultar-bajo-notebook">
              {{ item.tributo }}
            </td>

            <td data-etiqueta="Segmento" role="cell">
              <EtiquetaMora :nivel="nivelMoraPorNombre(item.segmento)">
                {{ item.segmento || 'Sin segmento' }}
              </EtiquetaMora>
            </td>

            <td data-etiqueta="Días vencido" role="cell" class="numero">
              {{ formatoNumero(item.diasVencido) }}
            </td>
            <td data-etiqueta="Deuda" role="cell" class="numero deuda">
              {{ formatoImporte(item.deuda) }}
            </td>
            <td
              data-etiqueta="Gestiones"
              role="cell"
              class="numero ocultar-bajo-notebook visible-apilada"
            >
              {{ item.gestiones ?? '—' }}
            </td>

            <td data-etiqueta="Acción sugerida" role="cell" class="col-acciones acciones">
              <template v-if="item.accionesSugeridas.length">
                <span class="accion-principal" :class="{ completa: accionesAbiertas.has(item.id) }">
                  {{ item.accionesSugeridas[0] }}
                </span>

                <ul
                  v-if="accionesAbiertas.has(item.id)"
                  :id="`acciones-${item.id}`"
                  class="acciones-resto"
                  :aria-label="`Otras acciones sugeridas para CM ${item.cm}`"
                >
                  <li v-for="accion in item.accionesSugeridas.slice(1)" :key="accion">
                    {{ accion }}
                  </li>
                </ul>

                <button
                  v-if="item.accionesSugeridas.length > 1"
                  class="acciones-mas enlace"
                  type="button"
                  :aria-expanded="accionesAbiertas.has(item.id)"
                  :aria-controls="`acciones-${item.id}`"
                  @click.stop="alternarAcciones(item.id)"
                >
                  {{
                    accionesAbiertas.has(item.id)
                      ? 'Ver menos'
                      : `+${item.accionesSugeridas.length - 1} más`
                  }}
                </button>
              </template>

              <span v-else>—</span>
            </td>
          </tr>

          <tr role="row" v-if="cartera.length === 0 && !cargando">
            <td role="cell" colspan="11" class="vacio">No hay registros para mostrar.</td>
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.cm,
.deuda {
  font-weight: 600;
  white-space: nowrap;
}
.contribuyente {
  min-width: 160px;
  font-weight: 500;
}
.acciones {
  min-width: 170px;
}
.clickable-row {
  cursor: pointer;
}
.clickable-row:is(:hover, :focus-within) {
  background-color: var(--color-surface-secondary);
}
.cm-link {
  font-weight: inherit;
}
.accion-principal {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}
.accion-principal.completa {
  display: block;
}
.acciones-resto {
  margin: var(--espacio-4) 0 0;
  padding: 0;
  list-style: none;
}
.acciones-resto li {
  padding-block: var(--espacio-4);
  border-top: 1px solid var(--color-border);
}
</style>
