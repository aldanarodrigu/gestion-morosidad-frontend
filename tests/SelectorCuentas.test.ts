import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import SelectorCuentas from '../src/modules/seguimiento/components/SelectorCuentas.vue'
import { buscarCuentas } from '../src/modules/seguimiento/services/seguimientoService'
import type { CuentaEncontrada } from '../src/modules/seguimiento/services/seguimientoService'
import { validarCuenta } from '../src/modules/comparacion/services/capturaService'
import type { CuentaSeleccionada } from '../src/modules/seguimiento/utils/almacenBorradores'

vi.mock('../src/modules/seguimiento/services/seguimientoService')
vi.mock('../src/modules/comparacion/services/capturaService', async (original) => ({
  ...(await original<typeof import('../src/modules/comparacion/services/capturaService')>()),
  validarCuenta: vi.fn(),
}))
enableAutoUnmount(afterEach)

const cuenta = (cm: string, origen: 'INTENDENCIA' | 'SUCIVE' = 'INTENDENCIA'): CuentaEncontrada => ({
  cm, origen, numeroPadron: '7', tipoPadron: 'CIU', matricula: null, nombre: 'ANA', documento: null,
})

function montar(inicial: CuentaSeleccionada[] = []) {
  const seleccion = ref(inicial)
  const enviar = vi.fn()
  const w = mount(
    defineComponent({
      setup: () => () =>
        h('form', { onSubmit: enviar }, [
          h(SelectorCuentas, {
            modelValue: seleccion.value,
            'onUpdate:modelValue': (v: CuentaSeleccionada[]) => (seleccion.value = v),
          }),
        ]),
    }),
    { attachTo: document.body },
  )
  const campo = w.get('input[role="combobox"]')
  const tecla = (key: string) => campo.trigger('keydown', { key })
  async function buscar(texto: string) {
    await campo.setValue(texto)
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()
  }
  return { w, campo, tecla, buscar, seleccion, enviar }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.resetAllMocks()
  vi.mocked(buscarCuentas).mockResolvedValue([cuenta('100'), cuenta('100', 'SUCIVE'), cuenta('1001')])
})
afterEach(() => vi.useRealTimers())

describe('búsqueda', () => {
  it('espera 3 caracteres y 300 ms, y consulta una sola vez con el origen elegido', async () => {
    const { w, campo } = montar()
    await campo.setValue('10')
    await vi.advanceTimersByTimeAsync(1000)
    expect(buscarCuentas).not.toHaveBeenCalled()
    await w.get('select').setValue('SUCIVE')
    await campo.setValue('100')
    await vi.advanceTimersByTimeAsync(299)
    await campo.setValue('1001')
    await vi.advanceTimersByTimeAsync(299)
    expect(buscarCuentas).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(buscarCuentas).toHaveBeenCalledExactlyOnceWith('1001', 'SUCIVE', expect.any(AbortSignal))
  })
  it('cancela la búsqueda anterior y descarta su respuesta tardía', async () => {
    let terminar!: (r: CuentaEncontrada[]) => void
    vi.mocked(buscarCuentas).mockReturnValueOnce(new Promise((r) => (terminar = r)))
    const { w, buscar } = montar()
    await buscar('vieja')
    await buscar('nueva')
    expect(vi.mocked(buscarCuentas).mock.calls[0]![2]!.aborted).toBe(true)
    terminar([cuenta('VIEJA')])
    await flushPromises()
    expect(w.findAll('[role="option"]')).toHaveLength(3)
    expect(w.text()).not.toContain('VIEJA')
  })
  it('informa cuando no hay resultados y permite reintentar un error', async () => {
    vi.mocked(buscarCuentas).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('x'))
    const { w, buscar } = montar()
    await buscar('nadie')
    expect(w.get('.sr-only[role="status"]').text()).toContain('No encontramos cuentas')
    await buscar('falla')
    expect(w.get('[role="alert"]').text()).toContain('No se pudieron buscar')
    await w.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(w.findAll('[role="option"]')).toHaveLength(3)
  })
})

describe('teclado y selección', () => {
  it('con flechas y Enter elige varias sin cerrar la lista ni enviar el formulario', async () => {
    const { w, campo, tecla, buscar, seleccion, enviar } = montar()
    await buscar('100')
    await tecla('ArrowDown')
    const opciones = w.findAll('[role="option"]')
    expect(campo.attributes('aria-activedescendant')).toBe(opciones[0]!.attributes('id'))
    await tecla('Enter')
    await tecla('ArrowDown')
    await tecla('Enter')
    expect(seleccion.value.map((c) => `${c.origen}|${c.cm}`)).toEqual(['INTENDENCIA|100', 'SUCIVE|100'])
    expect(campo.attributes('aria-expanded')).toBe('true')
    expect(opciones.map((o) => o.attributes('aria-selected'))).toEqual(['true', 'true', 'false'])
    await tecla('Enter')
    expect(seleccion.value).toHaveLength(1)
    await tecla('ArrowDown')
    await tecla('ArrowDown')
    expect(campo.attributes('aria-activedescendant')).toBe(opciones[0]!.attributes('id'))
    expect(enviar).not.toHaveBeenCalled()
  })
  it('Escape cierra la lista y la flecha la vuelve a abrir', async () => {
    const { campo, tecla, buscar } = montar()
    await buscar('100')
    await tecla('Escape')
    expect(campo.attributes('aria-expanded')).toBe('false')
    await tecla('ArrowDown')
    expect(campo.attributes('aria-expanded')).toBe('true')
  })
  it('quitar una etiqueta deja el foco en la siguiente y, al final, en el buscador', async () => {
    const { w, campo, seleccion } = montar([cuenta('1'), cuenta('2')])
    await w.findAll('.quitar')[0]!.trigger('click')
    await flushPromises()
    expect(seleccion.value.map((c) => c.cm)).toEqual(['2'])
    expect(document.activeElement).toBe(w.get('.quitar').element)
    await w.get('.quitar').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(campo.element)
  })
  it('no supera las 100 cuentas, pero permite quitar una elegida', async () => {
    const muchas = [cuenta('100'), ...Array.from({ length: 99 }, (_, i) => cuenta(`X${i}`))]
    const { w, buscar, seleccion } = montar(muchas)
    await buscar('100')
    await w.findAll('[role="option"]')[2]!.trigger('click')
    expect(seleccion.value).toHaveLength(100)
    expect(w.get('.cantidad').text()).toContain('máximo')
    await w.findAll('[role="option"]')[0]!.trigger('click')
    expect(seleccion.value).toHaveLength(99)
  })
})

describe('CM exacto', () => {
  it('acepta con Enter un CM corto si se eligió el origen', async () => {
    const { w, campo, tecla, seleccion } = montar()
    await campo.setValue('12')
    await tecla('Enter')
    expect(w.get('#error-cuenta').text()).toContain('Elegí el origen')
    await w.get('select').setValue('SUCIVE')
    await tecla('Enter')
    await flushPromises()
    expect(seleccion.value).toEqual([{ cm: '12', origen: 'SUCIVE' }])
    expect((campo.element as HTMLInputElement).value).toBe('')
  })
  it('Enter con un nombre no intenta validarlo como CM', async () => {
    const { w, tecla, buscar } = montar()
    await w.get('select').setValue('SUCIVE')
    await buscar('rodriguez')
    await tecla('Enter')
    expect(validarCuenta).not.toHaveBeenCalled()
  })
})
