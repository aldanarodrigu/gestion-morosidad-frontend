<script setup lang="ts">
import { computed, ref } from 'vue'
import { importe, numero, porcentaje } from '@/shared/utils/formato'

interface DeudaTipo {
  tipo: string
  cantidad: number
  importe: number
  /** Color propio del tipo; sin color, se agrupa en «Otros» dentro del anillo. */
  color?: string
}
const props = defineProps<{ tipos: DeudaTipo[]; total: number; colores: string[] }>()

const COLOR_OTROS = 'var(--color-grafico-neutro)'
const OTROS = 'otros'
const RADIO = 40
const SEPARACION = 0.5 // % de la circunferencia

const participacion = (n: number) => (props.total ? (Number(n) / props.total) * 100 : 0)
const claveDe = (t: DeudaTipo) => (t.color ? `tipo:${t.tipo}` : OTROS)

function punto(porcentajeVuelta: number) {
  const angulo = (porcentajeVuelta / 100) * 2 * Math.PI - Math.PI / 2
  return `${50 + RADIO * Math.cos(angulo)} ${50 + RADIO * Math.sin(angulo)}`
}
function arco(desde: number, hasta: number) {
  const tramo = (a: number, b: number) =>
    `A ${RADIO} ${RADIO} 0 ${b - a > 50 ? 1 : 0} 1 ${punto(b)}`
  // Un arco de vuelta completa empieza y termina en el mismo punto y no se dibuja: va en dos mitades
  if (hasta - desde > 99.9) return `M ${punto(0)} ${tramo(0, 50)} ${tramo(50, 100)}`
  return `M ${punto(desde)} ${tramo(desde, hasta)}`
}

const porciones = computed(() => {
  const conImporte = props.tipos.filter((t) => Number(t.importe) > 0)
  // Orden fijo por color, para que los colores vecinos sean siempre distinguibles
  const partes = conImporte
    .filter((t) => t.color)
    .sort((a, b) => props.colores.indexOf(a.color!) - props.colores.indexOf(b.color!))
    .map((t) => ({
      clave: claveDe(t),
      nombre: t.tipo,
      valor: participacion(t.importe),
      color: t.color!,
    }))
  const otros = conImporte.filter((t) => !t.color)
  if (otros.length)
    partes.push({
      clave: OTROS,
      nombre: otros.length === 1 ? otros[0]!.tipo : `Otros (${otros.length})`,
      valor: participacion(otros.reduce((suma, t) => suma + Number(t.importe), 0)),
      color: COLOR_OTROS,
    })
  let inicio = 0
  return partes.map((p) => {
    const margen = partes.length > 1 ? Math.min(SEPARACION, p.valor / 2) / 2 : 0
    const trazo = arco(inicio + margen, inicio + p.valor - margen)
    inicio += p.valor
    return { ...p, trazo }
  })
})

const claveActiva = ref<string | null>(null)
const activa = computed(() => porciones.value.find((p) => p.clave === claveActiva.value))
</script>

<template>
  <div v-if="porciones.length" class="deuda-tipos">
    <div class="contenido" :class="{ 'lista-larga': tipos.length > 8 }">
      <div class="anillo" aria-hidden="true" @pointerleave="claveActiva = null">
        <svg viewBox="0 0 100 100">
          <path
            v-for="p in porciones"
            :key="p.clave"
            class="porcion"
            :class="{ atenuada: activa && activa.clave !== p.clave }"
            :d="p.trazo"
            :stroke="p.color"
            @pointerenter="claveActiva = p.clave"
            @pointerdown="claveActiva = p.clave"
          />
        </svg>
        <div class="centro">
          <strong>{{ activa ? porcentaje(activa.valor) : numero(tipos.length) }}</strong>
          <span>{{ activa ? activa.nombre : tipos.length === 1 ? 'PadTipo' : 'PadTipos' }}</span>
        </div>
      </div>
      <ul class="tipos">
        <li
          v-for="t in tipos"
          :key="t.tipo"
          class="fila-tipo"
          @pointerenter="claveActiva = claveDe(t)"
          @pointerleave="claveActiva = null"
        >
          <i :style="{ background: t.color ?? COLOR_OTROS }" aria-hidden="true" />
          <div class="datos-tipo">
            <div class="linea">
              <span class="nombre">{{ t.tipo }}</span
              ><strong>{{ importe(t.importe) }}</strong>
            </div>
            <div class="linea detalle">
              <span>{{ numero(t.cantidad) }} padrones</span
              ><span>{{ porcentaje(participacion(t.importe)) }} del total</span>
            </div>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
/* El acomodo depende del ancho de la tarjeta, no del de la ventana */
.deuda-tipos {
  container-type: inline-size;
  display: grid;
  flex: 1;
}
.contenido {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: center;
  gap: var(--espacio-16);
}
.anillo {
  position: relative;
  width: min(100%, 200px);
  margin-inline: auto;
}
svg {
  display: block;
  width: 100%;
}
.porcion {
  fill: none;
  stroke-width: 14;
  pointer-events: stroke;
  transition: opacity 0.15s;
}
.atenuada {
  opacity: 0.35;
}
.centro {
  position: absolute;
  inset: 22%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  pointer-events: none;
}
.centro strong {
  font-size: var(--texto-titulo);
}
.centro span {
  max-width: 100%;
  overflow-wrap: anywhere;
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
.tipos {
  display: grid;
  gap: var(--espacio-12);
  margin: 0;
  padding: 0;
  list-style: none;
}
.fila-tipo {
  display: flex;
  gap: var(--espacio-8);
  min-width: 0;
}
.fila-tipo i {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  margin-top: var(--espacio-4);
  border-radius: 50%;
}
.datos-tipo {
  flex: 1;
  min-width: 0;
}
.linea {
  display: flex;
  justify-content: space-between;
  gap: var(--espacio-12);
  font-size: var(--texto-sm);
}
.nombre {
  min-width: 0;
  overflow-wrap: anywhere;
}
.linea strong {
  flex-shrink: 0;
}
.detalle {
  margin-top: 2px;
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
@container (min-width: 520px) {
  .contenido {
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    align-items: center;
    gap: var(--espacio-32);
  }
  .anillo {
    width: min(100%, 300px);
  }
  .tipos {
    gap: var(--espacio-16);
  }
}
@container (min-width: 680px) {
  .contenido.lista-larga {
    grid-template-columns: minmax(0, 1fr) minmax(0, 2.4fr);
  }
  .lista-larga .tipos {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: var(--espacio-24);
  }
}
@media (prefers-reduced-motion: reduce) {
  .porcion {
    transition: none;
  }
}
</style>
