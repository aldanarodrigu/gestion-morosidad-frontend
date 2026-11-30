<script setup lang="ts">
import { computed } from 'vue'
import FechaSincronizacion from '@/shared/components/FechaSincronizacion.vue'
import { fecha, importe, origen as nombreOrigen } from '@/shared/utils/formato'
import { claveCuenta } from '@/modules/comparacion/services/capturaService'
import { textoCambio, textoEstado } from '@/modules/comparacion/utils/cambios'
import type { CuentaAvance, Situacion } from '../services/seguimientoService'

const props = defineProps<{ cuentas: CuentaAvance[] }>()

const MOTIVOS: Record<Exclude<Situacion, 'COMPARABLE'>, string> = {
  FUERA_PERIODO: 'Fuera del período de gestión al inicio o ahora.',
  NO_DISPONIBLE: 'No disponible: la cuenta ya no existe. Podés quitarla al editar el grupo.',
  SIN_INICIO: 'Sin punto de partida: guardá una captura para empezar a compararla.',
}

// Los importes tienen dos decimales: se suman en centavos para no arrastrar errores
const centavos = (valor: number | string) => Math.round(Number(valor) * 100)

const comparables = computed(() =>
  props.cuentas.flatMap((c) => {
    if (c.situacion !== 'COMPARABLE' || !c.inicial || !c.actual) return []
    const inicial = centavos(c.inicial.importe)
    const actual = centavos(c.actual.importe)
    return [
      {
        clave: claveCuenta(c),
        cm: c.cm,
        origen: c.origen,
        desde: c.desde,
        antes: c.inicial,
        ahora: c.actual,
        inicial,
        actual,
        diferencia: actual - inicial,
      },
    ]
  }),
)
const excluidas = computed(() =>
  props.cuentas.flatMap((c) =>
    c.situacion === 'COMPARABLE'
      ? []
      : [
          {
            clave: claveCuenta(c),
            cm: c.cm,
            origen: c.origen,
            nombre: (c.actual ?? c.inicial)?.nombre,
            motivo: MOTIVOS[c.situacion],
          },
        ],
  ),
)
const totalInicial = computed(() => comparables.value.reduce((s, c) => s + c.inicial, 0))
const totalActual = computed(() => comparables.value.reduce((s, c) => s + c.actual, 0))
const diferencia = computed(() => totalActual.value - totalInicial.value)

/** Ninguna cuenta se sincronizó después de su punto de partida (si se conocen las fechas). */
const sinDatosNuevos = computed(() => {
  const conFecha = comparables.value.filter((c) => c.ahora.fechaSincronizacion)
  return (
    conFecha.length > 0 &&
    conFecha.every(
      ({ antes, ahora }) =>
        !!antes.fechaSincronizacion && ahora.fechaSincronizacion! <= antes.fechaSincronizacion,
    )
  )
})
const fechas = computed(() =>
  props.cuentas.flatMap((c) => (c.actual ? [c.actual.fechaSincronizacion] : [])),
)

const dinero = (valor: number) => importe(valor / 100)
const variacion = (valor: number) => `${valor > 0 ? '+' : ''}${dinero(valor)}`
const clase = (valor: number) => ({ baja: valor < 0, sube: valor > 0 })
</script>

<template>
  <div class="avance">
    <FechaSincronizacion v-if="fechas.length" :fechas="fechas" etiqueta="Datos sincronizados" />
    <p v-if="sinDatosNuevos" class="nota" role="status">
      Todavía no hay datos nuevos: estas cuentas no se volvieron a sincronizar desde su punto de
      partida.
    </p>

    <template v-if="comparables.length">
      <dl class="totales">
        <div>
          <dt>Saldo inicial</dt>
          <dd>{{ dinero(totalInicial) }}</dd>
        </div>
        <div>
          <dt>Saldo actual</dt>
          <dd>{{ dinero(totalActual) }}</dd>
        </div>
        <div>
          <dt>Variación</dt>
          <dd :class="clase(diferencia)">{{ variacion(diferencia) }}</dd>
        </div>
      </dl>
      <p class="ayuda-texto">
        {{ comparables.length }} de {{ cuentas.length }} cuentas comparables, desde la primera
        captura de cada una. Que baje el saldo no confirma un pago.
      </p>

      <!-- En celular cada fila se ve como tarjeta; los roles conservan la tabla para lectores -->
      <div class="panel contenedor" role="region" aria-label="Avance por cuenta" tabindex="0">
        <table class="tabla-datos tabla-a-ras" role="table" aria-label="Avance por cuenta">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Cuenta</th>
              <th scope="col" role="columnheader">Desde</th>
              <th scope="col" role="columnheader" class="numero">Inicial</th>
              <th scope="col" role="columnheader" class="numero">Actual</th>
              <th scope="col" role="columnheader" class="numero">Variación</th>
              <th scope="col" role="columnheader">Cambio observado</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            <tr v-for="c in comparables" :key="c.clave" role="row">
              <td role="cell" class="cuenta">
                <strong>CM {{ c.cm }} · {{ nombreOrigen(c.origen) }}</strong>
                <small
                  >{{ c.ahora.nombre || 'Sin nombre' }} · Padrón
                  {{ c.ahora.numeroPadron || '—' }}</small
                >
              </td>
              <td role="cell" data-etiqueta="Desde">{{ fecha(c.desde) }}</td>
              <td role="cell" class="numero" data-etiqueta="Inicial">{{ dinero(c.inicial) }}</td>
              <td role="cell" class="numero" data-etiqueta="Actual">{{ dinero(c.actual) }}</td>
              <td
                role="cell"
                class="numero variacion"
                :class="clase(c.diferencia)"
                data-etiqueta="Variación"
              >
                {{ variacion(c.diferencia) }}
              </td>
              <td role="cell" data-etiqueta="Cambio">
                <div>
                  {{ textoCambio(c.inicial, c.actual) }}
                  <small v-if="c.antes.estado !== c.ahora.estado"
                    >{{ textoEstado(c.antes.estado) }} → {{ textoEstado(c.ahora.estado) }}</small
                  >
                  <small v-if="c.antes.segmento !== c.ahora.segmento"
                    >{{ c.antes.segmento || 'Sin segmento' }} →
                    {{ c.ahora.segmento || 'Sin segmento' }}</small
                  >
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <p v-else class="nota">Ninguna cuenta del grupo se puede comparar por ahora.</p>

    <section v-if="excluidas.length" class="panel panel-cuerpo" aria-labelledby="titulo-excluidas">
      <h3 id="titulo-excluidas" class="panel-titulo">
        Sin incluir en los totales ({{ excluidas.length }})
      </h3>
      <ul class="excluidas">
        <li v-for="c in excluidas" :key="c.clave">
          <strong>CM {{ c.cm }} · {{ nombreOrigen(c.origen) }}</strong>
          <template v-if="c.nombre"> · {{ c.nombre }}</template>
          <span>{{ c.motivo }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.avance {
  display: grid;
  gap: var(--spacing-md);
  min-width: 0;
  font-size: var(--texto-base);
}
.totales {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--spacing-md);
  margin: 0;
}
.totales > div {
  padding: 20px var(--pagina-margen);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
}
dt {
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
dd {
  margin: 8px 0 0;
  color: var(--color-primary);
  font-size: clamp(20px, 2.2vw, 28px);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.baja {
  color: var(--color-temprana) !important;
}
.sube {
  color: var(--color-tardia) !important;
}
.variacion {
  font-weight: 600;
}
.contenedor {
  overflow-x: auto;
}
.contenedor:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
tbody tr:last-child td {
  border-bottom: 0;
}
.cuenta {
  min-width: 200px;
  overflow-wrap: anywhere;
}
.nota {
  padding: 14px var(--pagina-margen);
  border-left: 3px solid var(--color-accent);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
}
.excluidas {
  display: grid;
  gap: 12px;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}
.excluidas span {
  display: block;
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
@media (max-width: 599px) {
  .totales {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--spacing-sm);
  }
  .totales > div {
    padding: 12px var(--spacing-md);
  }
  table,
  tbody,
  tr {
    display: block;
  }
  thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .contenedor tr {
    padding: 12px var(--spacing-md);
    border-bottom: 1px solid var(--color-border);
  }
  .contenedor tr:last-child {
    border-bottom: 0;
  }
  .contenedor .tabla-datos > tbody > tr > td {
    display: flex;
    justify-content: space-between;
    gap: var(--spacing-md);
    padding: 4px 0;
    border: 0;
    text-align: right;
    white-space: normal;
  }
  .contenedor .tabla-datos > tbody > tr > td.cuenta {
    display: block;
    min-width: 0;
    text-align: left;
  }
  td[data-etiqueta]::before {
    content: attr(data-etiqueta);
    flex-shrink: 0;
    color: var(--color-text-secondary);
    font-weight: 400;
  }
}
</style>
