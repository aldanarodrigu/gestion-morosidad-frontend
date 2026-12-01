<script setup lang="ts">
/**
 * Encabezado de la ficha: solo datos de la persona y totales de todas sus cuentas. Los de la
 * cuenta elegida van en Gestiones, para no mezclarlos.
 */
import { computed } from 'vue'
import { fecha, importe, numero, claseSegmento } from '@/shared/utils/formato'
import SkeletonBloque from '@/shared/components/esqueleto/SkeletonBloque.vue'
import type { ContribuyenteResumenResponse } from '../services/contribuyenteService'
import type { Contacto, TipoContacto } from '../services/contactoService'
import { enlaceContacto } from '../utils/contacto'

// Con contribuyente null se dibuja el esqueleto; contactos undefined: todavía no se conocen.
const props = defineProps<{
  contribuyente: ContribuyenteResumenResponse | null
  contactos?: Contacto[]
  errorContactos?: string
}>()
const emit = defineEmits<{ verContactos: []; reintentarContactos: [] }>()

// Uno de cada tipo y solo del contribuyente. No hay un contacto «principal» en los datos.
const deTipo = (tipo: TipoContacto) =>
  props.contactos?.find((c) => c.tipoContacto === tipo && c.esDeContribuyente)
const aLaVista = computed(() =>
  [deTipo('TELEFONO'), deTipo('EMAIL')].flatMap((c) =>
    c ? [{ ...c, enlace: enlaceContacto(c) }] : [],
  ),
)
const cuentas = computed(() => {
  const c = props.contribuyente
  if (!c) return ''
  const padrones = `${numero(c.cantidadPadrones)} ${c.cantidadPadrones === 1 ? 'cuenta' : 'cuentas'}`
  return c.cantidadDeudas === c.cantidadPadrones
    ? padrones
    : `${numero(c.cantidadDeudas)} deudas en ${padrones}`
})
</script>

<template>
  <section v-if="!contribuyente" class="resumen" aria-hidden="true">
    <div class="identidad">
      <p class="nombre"><SkeletonBloque ancho="14em" /></p>
      <p class="documento"><SkeletonBloque ancho="12em" /></p>
      <p class="contactos"><SkeletonBloque ancho="18em" /></p>
    </div>
    <div class="deuda">
      <span class="rotulo">Deuda total</span>
      <span class="deuda-monto"><SkeletonBloque ancho="7em" /></span>
      <span class="alcance"><SkeletonBloque ancho="14em" /></span>
    </div>
  </section>

  <section v-else class="resumen" aria-label="Datos del contribuyente">
    <div class="identidad">
      <h1 class="nombre">{{ contribuyente.nombre }}</h1>
      <p class="documento">
        <span class="rotulo">Documento</span> {{ contribuyente.documento || 'Sin documento' }}
      </p>
      <div class="contactos">
        <SkeletonBloque v-if="!contactos && !errorContactos" ancho="18em" />
        <template v-else-if="errorContactos">
          <span role="status">{{ errorContactos }}</span>
          <button type="button" class="enlace" @click="emit('reintentarContactos')">
            Reintentar
          </button>
        </template>
        <template v-else>
          <span v-if="!aLaVista.length">Sin teléfono ni correo del contribuyente</span>
          <template v-for="c in aLaVista" :key="c.id">
            <a
              v-if="c.enlace"
              :href="c.enlace"
              class="enlace"
              :class="{ llamar: c.tipoContacto === 'TELEFONO' }"
              ><span v-if="c.tipoContacto === 'TELEFONO'" class="accion-llamar">Llamar: </span
              >{{ c.valor }}</a
            >
            <span v-else>{{ c.valor }}</span>
          </template>
          <button
            v-if="contactos && contactos.length > aLaVista.length"
            type="button"
            class="enlace"
            @click="emit('verContactos')"
          >
            Ver todos los contactos ({{ contactos.length }})
          </button>
        </template>
      </div>
    </div>

    <div class="deuda">
      <span class="rotulo">Deuda total</span>
      <span class="deuda-monto">{{ importe(contribuyente.deudaTotal) }}</span>
      <span class="alcance"
        >{{ cuentas }} · Segmento más avanzado:
        <strong class="segmento-badge" :class="claseSegmento(contribuyente.segmento)">{{
          contribuyente.segmento || 'Sin segmento'
        }}</strong></span
      >
      <dl class="stats">
        <div class="stat">
          <dt>Días máx. vencido</dt>
          <dd>
            {{
              contribuyente.diasMaxVencido !== null
                ? `${numero(contribuyente.diasMaxVencido)} días`
                : '—'
            }}
          </dd>
        </div>
        <div class="stat">
          <dt>Deuda más antigua</dt>
          <dd>{{ fecha(contribuyente.deudaMasAntigua) }}</dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<style scoped>
.resumen {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--espacio-8) var(--espacio-32);
  font-size: var(--texto-base);
  font-variant-numeric: tabular-nums;
}
.identidad {
  display: grid;
  gap: var(--espacio-4);
  min-width: 0;
}
.nombre {
  color: var(--color-text);
  font-size: var(--texto-titulo);
  font-weight: 600;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.rotulo,
.alcance,
.stat dt {
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
.contactos {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--espacio-4) var(--espacio-16);
  min-height: 24px;
  overflow-wrap: anywhere;
}
.accion-llamar {
  display: none;
}
.deuda {
  display: grid;
  flex-shrink: 0;
  justify-items: end;
  gap: 2px;
  max-width: 55%;
  text-align: right;
}
.deuda-monto {
  color: var(--color-text);
  font-size: var(--texto-titulo);
  font-weight: 600;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
/* Solo la mora más grave lleva color, siempre junto con su nombre */
.segmento-badge {
  color: var(--color-text-fuerte);
  font-weight: 600;
}
.segmento-badge.tardia {
  color: var(--color-error);
}
.stats {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 2px var(--espacio-16);
  margin: 0;
}
.stat {
  display: flex;
  align-items: baseline;
  gap: var(--espacio-8);
}
.stat dd {
  margin: 0;
  font-size: var(--texto-sm);
  font-weight: 500;
}

@media (max-width: 799px) {
  .resumen {
    flex-direction: column;
  }
  .identidad,
  .deuda {
    width: 100%;
    max-width: none;
  }
  .deuda {
    grid-template-columns: auto minmax(0, 1fr);
    align-items: baseline;
    justify-items: start;
    text-align: left;
  }
  .deuda-monto {
    justify-self: end;
  }
  .alcance,
  .stats {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }
}
@media (max-width: 599px) {
  .nombre,
  .deuda-monto {
    font-size: var(--texto-titulo);
  }
  .contactos {
    gap: 0 var(--espacio-16);
  }
  .llamar {
    flex: 1 1 100%;
    justify-content: center;
    gap: var(--espacio-4);
    border: 1px solid var(--color-primary);
    border-radius: var(--radius-sm);
    font-weight: 500;
  }
  .accion-llamar {
    display: inline;
  }
}
</style>
