import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { mount, flushPromises, RouterLinkStub, enableAutoUnmount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import ContribuyenteDetalleView from '../src/modules/contribuyentes/views/ContribuyenteDetalleView.vue'
import GestionesTab from '../src/modules/contribuyentes/components/GestionesTab.vue'
import DatosContactoTab from '../src/modules/contribuyentes/components/DatosContactoTab.vue'
import * as contribuyentes from '../src/modules/contribuyentes/services/contribuyenteService'
import * as contactosApi from '../src/modules/contribuyentes/services/contactoService'
import type { Contacto } from '../src/modules/contribuyentes/services/contactoService'
import * as gestiones from '../src/modules/contribuyentes/services/gestionService'
import { deuda } from './carteraFixtures'
import { recordarRutaCartera } from '../src/modules/cartera/rutaCartera'
import type { DeudaApi } from '../src/modules/cartera/types/cartera'

enableAutoUnmount(afterEach)
const route = reactive({ params: { contribuyenteId: '405' }, query: {} as Record<string, string> })
const navegar = vi.fn()
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ push: navegar }) }))
vi.mock('../src/modules/contribuyentes/services/contribuyenteService', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../src/modules/contribuyentes/services/contribuyenteService')
  >()),
  obtenerDeudasPorContribuyenteId: vi.fn(),
}))
vi.mock('../src/modules/contribuyentes/services/gestionService')
vi.mock('../src/modules/contribuyentes/services/contactoService')
const deudas: DeudaApi[] = ['82461', '81613', '81619'].map((cm, indice) => ({
  ...deuda((indice + 1) * 10, '90000668'),
  contribuyenteId: 405,
  contribuyente: { cm, nombre: 'Lucia Valentina Luna Nunez', documento: '90000668' },
  padron: { cm, numeroPadron: String(100000 + indice) },
  importe: (indice + 1) * 100,
}))
function montar() {
  return mount(ContribuyenteDetalleView, {
    global: {
      plugins: [createPinia()],
      stubs: {
        RouterLink: RouterLinkStub,
        DatosContactoTab: { props: ['cm'], template: '<div>Contactos</div>' },
      },
    },
  })
}
/** Texto de la cuenta elegida: en el selector o, si hay una sola, escrita al lado. */
function cuentaElegida(w: ReturnType<typeof montar>) {
  const selector = w.find<HTMLSelectElement>('#gestion-deuda')
  return selector.exists()
    ? (selector.element.selectedOptions[0]?.text ?? '')
    : w.get('.cuenta-unica').text()
}
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(contactosApi.obtenerContactos).mockResolvedValue([])
  navegar.mockImplementation(async ({ query }) => { route.query = query })
  localStorage.clear()
  localStorage.setItem(
    'user',
    JSON.stringify({ id: 1, username: 'operador', roles: ['NOTIFICADOR'] }),
  )
  route.params.contribuyenteId = '405'
  route.query = { deuda: '20' }
  vi.mocked(contribuyentes.obtenerDeudasPorContribuyenteId).mockResolvedValue(
    deudas.map((d) => ({ ...d })),
  )
  vi.mocked(gestiones.obtenerGestiones).mockResolvedValue([])
  vi.mocked(gestiones.obtenerAccionesDisponibles).mockResolvedValue([
    { id: 1, nombre: 'Llamada', activo: true },
  ])
})
describe('carga del contribuyente al cambiar de ficha', () => {
  it.each(['respuesta', 'error'] as const)(
    'descarta %s de la ficha anterior aunque llegue después de abrir otra',
    async (caso) => {
      let responder!: (deudas: DeudaApi[]) => void
      let rechazar!: (error: Error) => void
      const pendiente = new Promise<DeudaApi[]>((resolve, reject) => {
        responder = resolve
        rechazar = reject
      })
      const nuevaDeuda: DeudaApi = {
        ...deuda(40, '00000999'),
        contribuyenteId: 406,
        contribuyente: { cm: '40', nombre: 'Segundo contribuyente', documento: '00000999' },
      }
      const consultar = vi.mocked(contribuyentes.obtenerDeudasPorContribuyenteId)
      consultar.mockReturnValueOnce(pendiente).mockResolvedValueOnce([nuevaDeuda])

      const w = montar()
      await flushPromises()
      route.params.contribuyenteId = '406'
      await flushPromises()

      expect(w.get('.resumen').text()).toContain('Segundo contribuyente')
      if (caso === 'respuesta') responder(deudas)
      else rechazar(new Error('Falló la consulta anterior'))
      await flushPromises()

      expect(w.get('.resumen').text()).toContain('Segundo contribuyente')
      expect(w.get('.resumen').text()).toContain('00000999')
      expect(w.text()).not.toContain('No se pudieron cargar los datos')
      expect(consultar).toHaveBeenNthCalledWith(2, 406, expect.any(AbortSignal))
      expect(consultar.mock.calls[0]?.[1]?.aborted).toBe(true)
    },
  )
})

describe('CM de la deuda seleccionada en el detalle', () => {
  it('la cabecera y Gestiones usan la deuda de cartera aunque no sea la primera, conservando el total del contribuyente', async () => {
    const w = montar()
    await flushPromises()
    expect(cuentaElegida(w)).toContain('CM 81613')
    expect(w.get('.contexto-deuda').text()).toContain('CM 81613')
    expect(w.get('.resumen').text()).not.toContain('82461')
    expect(gestiones.obtenerGestiones).toHaveBeenCalledWith(20, expect.any(AbortSignal))
    expect(gestiones.obtenerGestiones).not.toHaveBeenCalledWith(10, expect.anything())
    expect(w.get('.deuda-monto').text()).toContain('600,00')
    expect(w.get('.resumen').text()).toContain('Lucia Valentina Luna Nunez')
    w.unmount()
  })
  it('cambia ambos CM y el historial al abrir otra deuda del mismo contribuyente', async () => {
    const w = montar()
    await flushPromises()
    route.query = { deuda: '30' }
    await flushPromises()
    expect(cuentaElegida(w)).toContain('CM 81619')
    expect(w.get('.contexto-deuda').text()).toContain('CM 81619')
    expect(gestiones.obtenerGestiones).toHaveBeenLastCalledWith(30, expect.any(AbortSignal))
    expect(contribuyentes.obtenerDeudasPorContribuyenteId).toHaveBeenCalledTimes(1)
    w.unmount()
  })
  it('admite enlaces anteriores con deudaId para cabecera e historial', async () => {
    route.query = { deudaId: '20' }
    const w = montar()
    await flushPromises()
    expect(cuentaElegida(w)).toContain('CM 81613')
    expect(w.get('.contexto-deuda').text()).toContain('CM 81613')
    expect(gestiones.obtenerGestiones).toHaveBeenCalledWith(20, expect.any(AbortSignal))
    w.unmount()
  })
  it('si llegan los dos parámetros usa deuda de forma consistente', async () => {
    route.query = { deuda: '20', deudaId: '10' }
    const w = montar()
    await flushPromises()
    expect(cuentaElegida(w)).toContain('CM 81613')
    expect(w.get('.contexto-deuda').text()).toContain('CM 81613')
    expect(gestiones.obtenerGestiones).not.toHaveBeenCalledWith(10, expect.anything())
    w.unmount()
  })
  it.each([{}, { deuda: '999' }, { deuda: 'incorrecta' }])(
    'sin una deuda válida no muestra un CM arbitrario ni consulta su historial: %j',
    async (query) => {
      route.query = query as Record<string, string>
      const w = montar()
      await flushPromises()
      expect(w.find('.datos-cuenta').exists()).toBe(false)
    expect(w.get('.resumen').text()).not.toContain('CM')
      expect(w.text()).toContain('Elegí arriba la deuda o el padrón')
      expect(gestiones.obtenerGestiones).not.toHaveBeenCalled()
      await w.findAll('.pestanas button')[2]!.trigger('click')
      expect(w.findComponent(DatosContactoTab).props('cm')).toBe('82461')
      w.unmount()
    },
  )
  it('si solo hay una deuda la cabecera y el historial la toman automáticamente', async () => {
    route.query = {}
    vi.mocked(contribuyentes.obtenerDeudasPorContribuyenteId).mockResolvedValue([deudas[1]!])
    const w = montar()
    await flushPromises()
    expect(cuentaElegida(w)).toContain('CM 81613')
    expect(w.get('.contexto-deuda').text()).toContain('CM 81613')
    expect(gestiones.obtenerGestiones).toHaveBeenCalledWith(20, expect.any(AbortSignal))
    w.unmount()
  })
  it('guarda la gestión en la deuda indicada por el CM de la cabecera', async () => {
    vi.mocked(gestiones.guardarGestion).mockResolvedValue({
      id: 1,
      deudaId: 20,
      accionId: 1,
      accionNombre: 'Llamada',
      resultado: 'RESPONDIO',
      observacion: null,
      fecha: '2026-10-14T12:00:00',
      usuarioId: 1,
      usuarioNombre: 'operador',
      cm: '81613',
      numeroPadron: '100001',
      tributos: [],
    })
    const w = montar()
    await flushPromises()
    const tab = w.getComponent(GestionesTab)
    await tab.get('.registrar').trigger('click')
    await tab.get('#gestion-accion').setValue('1')
    await tab.get('#gestion-resultado').setValue('RESPONDIO')
    await tab.get('form').trigger('submit')
    await flushPromises()
    expect(gestiones.guardarGestion).toHaveBeenCalledWith(expect.objectContaining({ deudaId: 20 }))
    expect(cuentaElegida(w)).toContain('CM 81613')
    expect(w.get('.contexto-deuda').text()).toContain('CM 81613')
    w.unmount()
  })
})

describe('segmento del resumen con distintos PadTipo', () => {
  it('muestra la mora más avanzada aunque no sea la deuda más antigua ni la seleccionada', async () => {
    const datos: DeudaApi[] = deudas.map((d, indice) => ({
      ...d,
      padron: { ...d.padron, tipoPadron: ['CIU', 'PAT', 'CIR'][indice] },
      diasAtraso: [100, 50, 75][indice]!,
      deudaDesde: ['2026-07-08', '2026-08-27', '2026-08-02'][indice]!,
      segmentoMora: [
        { id: 1, nombre: 'Mora Temprana', descripcion: '', orden: 1 },
        { id: 99, nombre: 'Mora Tardía', descripcion: '', orden: 3 },
        { id: 2, nombre: 'Mora Inicial', descripcion: '', orden: 2 },
      ][indice]!,
    }))
    route.query = { deuda: '10' }
    vi.mocked(contribuyentes.obtenerDeudasPorContribuyenteId).mockResolvedValue(datos)
    const w = montar()
    await flushPromises()
    expect(w.get('.resumen .segmento-badge').text()).toBe('Mora Tardía')
    expect(w.get('.resumen .segmento-badge').classes()).toContain('tardia')
    expect(w.findAll('.resumen .stat dd')[0]!.text()).toBe('100 días')
    expect(w.findAll('.resumen .stat dd')[1]!.text()).toBe('08/07/2026')
    expect(w.get('.deuda-monto').text()).toContain('600,00')
    // El total de la persona no se mezcla con los datos de la cuenta elegida
    expect(w.get('.cuenta-importe').text()).toContain('100,00')
    expect(w.get('.cuenta-segmento').text()).toBe('Mora Temprana')
    expect(w.get('.cuenta-segmento').classes()).not.toContain('tardia')
    expect(cuentaElegida(w)).toContain('CM 82461')
    expect(w.get('.contexto-deuda').text()).toContain('CM 82461')
    expect(gestiones.obtenerGestiones).toHaveBeenCalledWith(10, expect.any(AbortSignal))
    route.query = { deuda: '30' }
    await flushPromises()
    expect(w.get('.resumen .segmento-badge').text()).toBe('Mora Tardía')
    expect(cuentaElegida(w)).toContain('CM 81619')
    w.unmount()
  })
  it.each([true, false])(
    'maneja deudas sin segmento: existe un segmento informado=%s',
    async (tieneSegmento) => {
      const datos = [
        { ...deudas[0]!, diasAtraso: 200, segmentoMora: null },
        {
          ...deudas[1]!,
          diasAtraso: 50,
          segmentoMora: tieneSegmento
            ? { id: 3, nombre: 'Mora Tardía', descripcion: '', orden: 3 }
            : null,
        },
      ]
      vi.mocked(contribuyentes.obtenerDeudasPorContribuyenteId).mockResolvedValue(datos)
      const w = montar()
      await flushPromises()
      expect(w.get('.resumen .segmento-badge').text()).toBe(
        tieneSegmento ? 'Mora Tardía' : 'Sin segmento',
      )
      expect(w.findAll('.resumen .stat dd')[0]!.text()).toBe('200 días')
      w.unmount()
    },
  )
})


describe('navegación entre padrones del contribuyente', () => {
  async function abrirTabla(w: ReturnType<typeof montar>) {
    await w.findAll('.pestanas button').find(b => b.text().startsWith('Padrones'))!.trigger('click')
  }

  it('marca solo el padrón que se está gestionando', async () => {
    const w = montar()
    await flushPromises()
    await abrirTabla(w)
    expect(w.findAll('tr.seleccionada')).toHaveLength(1)
    expect(w.get('tr.seleccionada').text()).toContain('CM: 81613')
    expect(w.get('tr.seleccionada button').attributes('aria-current')).toBe('true')
  })

  it('abre otro padrón y actualiza URL, CM e historial sin recargar las deudas', async () => {
    route.query = { deuda: '20', deudaId: '10', referencia: 'cartera' }
    const w = montar()
    await flushPromises()
    await abrirTabla(w)
    await w.get('button[aria-label*="CM 81619"]').trigger('click')
    await flushPromises()
    expect(navegar).toHaveBeenCalledWith({ query: { deuda: '30', referencia: 'cartera' } })
    expect(cuentaElegida(w)).toContain('CM 81619')
    expect(w.get('.contexto-deuda').text()).toContain('CM 81619')
    expect(gestiones.obtenerGestiones).toHaveBeenLastCalledWith(30, expect.any(AbortSignal))
    expect(contribuyentes.obtenerDeudasPorContribuyenteId).toHaveBeenCalledTimes(1)
    await abrirTabla(w)
    expect(w.findAll('tr.seleccionada')).toHaveLength(1)
    expect(w.get('tr.seleccionada').text()).toContain('CM: 81619')
    // Atrás en el navegador conserva el padrón indicado en la URL.
    route.query = { deuda: '20' }
    await flushPromises()
    expect(w.get('tr.seleccionada').text()).toContain('CM: 81613')
  })

  it('distingue padrones con el mismo CM y número en distintos orígenes', async () => {
    vi.mocked(contribuyentes.obtenerDeudasPorContribuyenteId).mockResolvedValue([
      { ...deudas[0]!, padron: { ...deudas[0]!.padron, origen: 'INTENDENCIA' } },
      { ...deudas[1]!, padron: { ...deudas[0]!.padron, origen: 'SUCIVE' } },
    ])
    const w = montar()
    await flushPromises()
    await abrirTabla(w)
    expect(w.findAll('tr.seleccionada')).toHaveLength(1)
    expect(w.get('tr.seleccionada').text()).toContain('SUCIVE')
    await w.get('button[aria-label*="Intendencia"]').trigger('click')
    await flushPromises()
    expect(route.query.deuda).toBe('10')
    expect(w.get('.contexto-deuda').text()).toContain('CM 82461')
    await abrirTabla(w)
    expect(w.findAll('tr.seleccionada')).toHaveLength(1)
    expect(w.get('tr.seleccionada').text()).toContain('Intendencia')
  })
})


describe('identificación de la cuenta elegida', () => {
  it('muestra origen y CM de la deuda seleccionada y los actualiza juntos', async () => {
    const datos = deudas.map(d => ({ ...d, padron: { ...d.padron } }))
    datos[1]!.padron.origen = 'SUCIVE'
    datos[1]!.padron.numeroPadron = '000987'
    vi.mocked(contribuyentes.obtenerDeudasPorContribuyenteId).mockResolvedValue(datos)
    const w = montar()
    await flushPromises()
    expect(cuentaElegida(w)).toContain('CM 81613 · SUCIVE · Padrón 000987')
    expect(w.get('.cuenta-importe').text()).toContain('200,00')
    route.query = { deuda: '30' }
    await flushPromises()
    expect(cuentaElegida(w)).toContain('CM 81619 · Intendencia')
    expect(w.get('.cuenta-importe').text()).toContain('300,00')
    expect(w.get('.deuda-monto').text()).toContain('600,00')
  })
  it('sin selección válida entre varios padrones no muestra una cuenta arbitraria', async () => {
    route.query = {}
    const w = montar()
    await flushPromises()
    expect(w.find('.datos-cuenta').exists()).toBe(false)
    expect(w.get('.resumen').text()).not.toContain('CM')
  })
})


it('muestra la fecha de sincronización del padrón seleccionado y la cambia al navegar', async () => {
  const datos = deudas.map((d, i) => ({ ...d, fechaSincronizacion: i === 1 ? '2026-10-27T17:05:35' : '2026-10-30T18:30:00' }))
  vi.mocked(contribuyentes.obtenerDeudasPorContribuyenteId).mockResolvedValue(datos)
  const w = montar()
  await flushPromises()
  expect(w.get('.actualizacion-padron').text()).toBe('Cuenta sincronizada: 27/10/2026 17:05')
  route.query = { deuda: '30' }
  await flushPromises()
  expect(w.get('.actualizacion-padron').text()).toBe('Cuenta sincronizada: 30/10/2026 18:30')
})

describe('volver a la cartera', () => {
  it('«← Cartera» restaura la búsqueda, los filtros y la página de la cartera', async () => {
    vi.mocked(contribuyentes.obtenerDeudasPorContribuyenteId).mockResolvedValue(deudas)
    recordarRutaCartera('/cartera?q=luna&segmento=tardia&pagina=4')
    const w = montar()
    await flushPromises()
    const volver = w.findAllComponents(RouterLinkStub).find((l) => l.text() === 'Cartera')!
    expect(volver.props('to')).toBe('/cartera?q=luna&segmento=tardia&pagina=4')
  })
})

describe('elegir deuda desde Gestiones', () => {
  it('elegir en el selector abre ese padrón igual que desde Padrones', async () => {
    route.query = {}
    vi.mocked(contribuyentes.obtenerDeudasPorContribuyenteId).mockResolvedValue(deudas)
    const w = montar()
    await flushPromises()
    w.findComponent(GestionesTab).vm.$emit('seleccionar', 20)
    await flushPromises()
    expect(navegar).toHaveBeenLastCalledWith({ query: { deuda: '20' } })
  })
})

describe('carga y ausencia de datos', () => {
  it('no dice que faltan deudas mientras carga: solo con una respuesta vacía', async () => {
    let responder!: (d: DeudaApi[]) => void
    vi.mocked(contribuyentes.obtenerDeudasPorContribuyenteId).mockReturnValueOnce(
      new Promise((r) => (responder = r)),
    )
    const w = montar()
    await flushPromises()
    expect(w.text()).not.toContain('No encontramos deudas')
    responder([])
    await flushPromises()
    expect(w.text()).toContain('No encontramos deudas vigentes para este contribuyente.')
    expect(contactosApi.obtenerContactos).not.toHaveBeenCalled()
  })
  it('ante un error lo anuncia, no dice que faltan deudas y permite reintentar', async () => {
    vi.mocked(contribuyentes.obtenerDeudasPorContribuyenteId).mockRejectedValueOnce(new Error('x'))
    const w = montar()
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain('No se pudieron cargar los datos')
    expect(w.text()).not.toContain('No encontramos deudas')
    await w.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(w.get('.nombre').text()).toBe('Lucia Valentina Luna Nunez')
  })
})

describe('contactos en el encabezado', () => {
  const contacto = (id: number, extra: Partial<Contacto> = {}): Contacto => ({
    id, tipoContacto: 'TELEFONO', valor: '099 000 00' + id, esDeContribuyente: true, origen: 'MANUAL', ...extra,
  })
  it('muestra uno de cada tipo del contribuyente, nunca de un tercero, y un acceso a todos', async () => {
    vi.mocked(contactosApi.obtenerContactos).mockResolvedValue([
      contacto(1, { esDeContribuyente: false }), contacto(2), contacto(3),
      contacto(4, { tipoContacto: 'EMAIL', valor: 'ana@example.test' }),
    ])
    const w = montar()
    await flushPromises()
    expect(w.findAll('.resumen a').map((a) => a.attributes('href'))).toEqual([
      'tel:099000002', 'mailto:ana@example.test',
    ])
    expect(w.get('.resumen').text()).not.toContain('099 000 001')
    await w.findAll('.resumen button').find((b) => b.text().includes('Ver todos'))!.trigger('click')
    expect(w.get('[role="tab"][aria-selected="true"]').text()).toBe('Contacto')
  })
  it('si solo hay contactos de terceros lo aclara', async () => {
    vi.mocked(contactosApi.obtenerContactos).mockResolvedValue([contacto(1, { esDeContribuyente: false })])
    const w = montar()
    await flushPromises()
    expect(w.get('.contactos').text()).toContain('Sin teléfono ni correo del contribuyente')
    expect(w.get('.contactos').text()).toContain('Ver todos los contactos (1)')
  })
  it('si fallan, la ficha se muestra igual y se pueden reintentar', async () => {
    vi.mocked(contactosApi.obtenerContactos).mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce([contacto(2)])
    const w = montar()
    await flushPromises()
    expect(w.get('.deuda-monto').text()).toContain('600,00')
    expect(w.get('.contactos').text()).toContain('No se pudieron cargar los contactos')
    await w.get('.contactos button').trigger('click')
    await flushPromises()
    expect(w.get('.contactos').text()).toContain('099 000 002')
  })
  it('los pide una vez por persona y no muestra los de la ficha anterior', async () => {
    vi.mocked(contactosApi.obtenerContactos).mockResolvedValueOnce([contacto(2)])
    const w = montar()
    await flushPromises()
    route.query = { deuda: '30' }
    await flushPromises()
    expect(contactosApi.obtenerContactos).toHaveBeenCalledTimes(1)
    vi.mocked(contactosApi.obtenerContactos).mockReturnValueOnce(new Promise(() => undefined))
    route.params.contribuyenteId = '406'
    await flushPromises()
    expect(w.text()).not.toContain('099 000 002')
  })
})

describe('gestión sin guardar', () => {
  it('sigue al ir a Contacto y volver, y también al salir de la ficha y volver a entrar', async () => {
    const pinia = createPinia()
    const abrir = () =>
      mount(ContribuyenteDetalleView, {
        global: { plugins: [pinia], stubs: { RouterLink: RouterLinkStub, DatosContactoTab: true } },
      })
    const w = abrir()
    await flushPromises()
    await w.get('.registrar').trigger('click')
    await w.get('#gestion-observacion').setValue('TEXTO IMPORTANTE')
    await w.findAll('[role="tab"]')[2]!.trigger('click')
    expect(w.find('#gestion-observacion').exists()).toBe(false)
    await w.findAll('[role="tab"]')[0]!.trigger('click')
    await flushPromises()
    expect(w.get<HTMLTextAreaElement>('#gestion-observacion').element.value).toBe('TEXTO IMPORTANTE')
    expect(w.text()).toContain('Recuperamos lo que estabas escribiendo')
    w.unmount()
    const otra = abrir()
    await flushPromises()
    expect(otra.get<HTMLTextAreaElement>('#gestion-observacion').element.value).toBe('TEXTO IMPORTANTE')
  })
})
