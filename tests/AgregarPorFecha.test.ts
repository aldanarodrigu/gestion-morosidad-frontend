import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import AgregarPorFecha from '../src/modules/seguimiento/components/AgregarPorFecha.vue'
import { obtenerCartera, obtenerTiposPadron } from '../src/modules/cartera/services/carteraService'
import type { CarteraItem } from '../src/modules/cartera/types/cartera'
import type { CuentaSeleccionada } from '../src/modules/seguimiento/utils/almacenBorradores'

vi.mock('../src/modules/cartera/services/carteraService')
enableAutoUnmount(afterEach)

const item = (cm: string, origen: CarteraItem['origen'] = 'Intendencia') =>
  ({ cm, origen, contribuyente: 'ANA', numeroPadron: '7', deuda: 10, deudaDesde: '2024-01-15' }) as CarteraItem
const pagina = (contenido: CarteraItem[], total = contenido.length, numero = 0) =>
  ({ contenido, pagina: numero, tamanio: 100, totalElementos: total, totalPaginas: Math.ceil(total / 100) })
const elegida = (cm: string): CuentaSeleccionada => ({ cm, origen: 'INTENDENCIA' })
const varias = (n: number) => Array.from({ length: n }, (_, i) => elegida(`X${i}`))

async function montar(inicial: CuentaSeleccionada[] = []) {
  const seleccion = ref(inicial)
  const enviar = vi.fn((e: Event) => e.preventDefault())
  const w = mount(
    defineComponent({
      setup: () => () =>
        h('form', { onSubmit: enviar }, [
          h(AgregarPorFecha, {
            modelValue: seleccion.value,
            'onUpdate:modelValue': (v: CuentaSeleccionada[]) => (seleccion.value = v),
          }),
        ]),
    }),
    { attachTo: document.body },
  )
  await w.get('button').trigger('click')
  await flushPromises()
  const fechas = w.findAll('input[type="date"]')
  async function buscar() {
    await fechas[0]!.setValue('2024-01-01')
    await w.get('.buscar-fecha').trigger('click')
    await flushPromises()
  }
  return { w, fechas, buscar, seleccion, enviar }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(obtenerTiposPadron).mockResolvedValue(['CIU'])
  vi.mocked(obtenerCartera).mockResolvedValue(pagina([item('1'), item('1', 'SUCIVE'), item('2')]))
})

it('abre con el foco en la fecha y exige un rango válido', async () => {
  const { w, fechas } = await montar()
  expect(document.activeElement).toBe(fechas[0]!.element)
  await w.get('.buscar-fecha').trigger('click')
  expect(w.get('[role="alert"]').text()).toContain('al menos una fecha')
  await fechas[0]!.setValue('2024-03-01')
  await fechas[1]!.setValue('2024-01-01')
  await w.get('.buscar-fecha').trigger('click')
  expect(w.get('[role="alert"]').text()).toContain('igual o posterior')
  expect(obtenerCartera).not.toHaveBeenCalled()
})

it('busca con Enter y todos los filtros, sin enviar el formulario del grupo', async () => {
  const { w, fechas, enviar } = await montar()
  await fechas[0]!.setValue('2024-01-01')
  await fechas[1]!.setValue('2024-03-31')
  const [origen, segmento, tipo] = w.findAll('select')
  await origen!.setValue('sucive')
  await segmento!.setValue('tardia')
  await tipo!.setValue('CIU')
  await fechas[1]!.trigger('keydown', { key: 'Enter' })
  await flushPromises()
  expect(obtenerCartera).toHaveBeenCalledExactlyOnceWith(0, 100, {
    desde: '2024-01-01', hasta: '2024-03-31', origen: 'sucive', segmento: 'tardia', tipoPadron: 'CIU',
  }, expect.any(AbortSignal))
  const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
  w.get('input[type="checkbox"]').element.dispatchEvent(enter)
  expect(enter.defaultPrevented).toBe(true)
  expect(w.findAll('form')).toHaveLength(1)
  expect(enviar).not.toHaveBeenCalled()
})

it('agrega las que faltan, distingue el origen y lleva el foco al aviso', async () => {
  const { w, buscar, seleccion } = await montar([elegida('1')])
  await buscar()
  expect(w.get('.agregar-todas').text()).toBe('Agregar las 2 que faltan')
  await w.get('.agregar-todas').trigger('click')
  await flushPromises()
  expect(seleccion.value.map((c) => `${c.origen}|${c.cm}`)).toEqual([
    'INTENDENCIA|1', 'SUCIVE|1', 'INTENDENCIA|2',
  ])
  expect(w.get('.resumen').text()).toContain('Ya están todas en el grupo')
  expect(document.activeElement).toBe(w.get('.agregadas').element)
})

it('si no entran todas no agrega una parte: permite elegir hasta completar 100', async () => {
  const { w, buscar, seleccion } = await montar(varias(98))
  await buscar()
  expect(w.find('.agregar-todas').exists()).toBe(false)
  expect(w.get('.resumen').text()).toContain('quedan 2 lugares')
  const casillas = w.findAll('input[type="checkbox"]')
  await casillas[0]!.setValue(true)
  await casillas[1]!.setValue(true)
  expect(seleccion.value).toHaveLength(100)
  expect(casillas[2]!.attributes('disabled')).toBeDefined()
  await casillas[0]!.setValue(false)
  expect(seleccion.value).toHaveLength(99)
  expect(casillas[2]!.attributes('disabled')).toBeUndefined()
})

it('con más de 100 resultados informa el total, pagina y conserva lo elegido', async () => {
  vi.mocked(obtenerCartera)
    .mockResolvedValueOnce(pagina([item('1')], 2500))
    .mockResolvedValueOnce(pagina([item('2')], 2500, 1))
  const { w, buscar, seleccion } = await montar()
  await buscar()
  expect(w.get('.resumen').text()).toContain('2.500 cuentas encontradas')
  expect(w.find('.agregar-todas').exists()).toBe(false)
  await w.get('input[type="checkbox"]').setValue(true)
  await w.findAll('button').find((b) => b.text() === 'Siguiente')!.trigger('click')
  await flushPromises()
  expect(vi.mocked(obtenerCartera).mock.calls[1]![0]).toBe(1)
  await w.get('input[type="checkbox"]').setValue(true)
  expect(seleccion.value.map((c) => c.cm)).toEqual(['1', '2'])
})

it('al cambiar un filtro descarta los resultados y la respuesta que llegue tarde', async () => {
  const { w, fechas, buscar } = await montar()
  await buscar()
  let terminar!: (r: ReturnType<typeof pagina>) => void
  vi.mocked(obtenerCartera).mockReturnValueOnce(new Promise((r) => (terminar = r)))
  await w.get('.buscar-fecha').trigger('click')
  await fechas[0]!.setValue('2025-01-01')
  terminar(pagina([item('VIEJA')]))
  await flushPromises()
  expect(w.find('.cuentas').exists()).toBe(false)
})

it('informa si no hay cuentas y permite reintentar ante un error', async () => {
  vi.mocked(obtenerCartera).mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(pagina([]))
  const { w, buscar } = await montar()
  await buscar()
  await w.get('[role="alert"] button').trigger('click')
  await flushPromises()
  expect(w.get('.resumen').text()).toContain('No hay cuentas con deuda en ese rango')
})
