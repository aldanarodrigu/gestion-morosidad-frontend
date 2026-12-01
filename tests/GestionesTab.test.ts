import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { useAuthStore } from '../src/modules/autenticacion/stores/auth.store'
import { useBorradoresGestionStore } from '../src/modules/contribuyentes/stores/borradoresGestion.store'
import GestionesTab from '../src/modules/contribuyentes/components/GestionesTab.vue'
import * as api from '../src/modules/contribuyentes/services/gestionService'
import type { DeudaApi } from '../src/modules/cartera/types/cartera'
import type { GestionResponse } from '../src/modules/contribuyentes/services/gestionService'
vi.mock('../src/modules/contribuyentes/services/gestionService')
const deudas = [10, 20].map(
  (id) =>
    ({
      id,
      padron: { cm: String(id), numeroPadron: String(id) },
      tributos: [{ id: 1, codigo: '201', descripcion: 'Contribución' }],
    }) as DeudaApi,
)
const gestion = (deudaId: number, nota = 'Nota inicial'): GestionResponse => ({
  id: deudaId,
  deudaId,
  accionId: 2,
  accionNombre: 'Llamada',
  resultado: 'EXITOSA',
  observacion: nota,
  fecha: '2026-10-12T17:00:00',
  usuarioId: 1,
  usuarioNombre: 'operador',
  cm: String(deudaId),
  numeroPadron: String(deudaId),
  tributos: [],
})
function montar() {
  return mount(GestionesTab, {
    props: { deudas, deudaInicialId: 10 },
    global: { plugins: [createPinia()] },
  })
}
beforeEach(() => {
  vi.resetAllMocks()
  localStorage.setItem(
    'user',
    JSON.stringify({ id: 1, username: 'operador', roles: ['NOTIFICADOR'] }),
  )
  vi.mocked(api.obtenerGestiones).mockImplementation(async (id) => [gestion(id)])
  vi.mocked(api.obtenerAccionesDisponibles).mockResolvedValue([
    { id: 2, nombre: 'Llamada', activo: true },
  ])
})
describe('historial y registro de gestiones', () => {
  it('consulta la deuda de cartera y la muestra elegida en el selector', async () => {
    const w = montar()
    await flushPromises()
    expect(api.obtenerGestiones).toHaveBeenCalledWith(10, expect.any(AbortSignal))
    expect(w.text()).toContain('Nota inicial')
    expect((w.get('#gestion-deuda').element as HTMLSelectElement).value).toBe('10')
    expect(w.get('.contexto-deuda').text()).toContain('Padrón 10')
    await w.setProps({ deudaInicialId: 20 })
    await flushPromises()
    expect(api.obtenerGestiones).toHaveBeenLastCalledWith(20, expect.any(AbortSignal))
    expect(w.findAll('.gestion')).toHaveLength(1)
    w.unmount()
  })
  it('filtra el historial por fecha y cambia el orden', async () => {
    const conFecha = (id: number, fecha: string, nota: string) => ({
      ...gestion(10, nota),
      id,
      fecha,
    })
    vi.mocked(api.obtenerGestiones).mockResolvedValue([
      conFecha(1, '2026-09-01T10:00:00', 'Setiembre'),
      conFecha(2, '2026-10-15T23:30:00', 'Octubre'),
      conFecha(3, '2026-11-20T09:00:00', 'Noviembre'),
    ])
    const w = montar()
    await flushPromises()
    const notas = () => w.findAll('.observacion').map((p) => p.text())
    expect(notas()).toEqual(['Noviembre', 'Octubre', 'Setiembre'])

    const [desde, hasta] = w.findAll('.filtro-fecha input')
    await desde!.setValue('2026-10-15')
    await hasta!.setValue('2026-10-15')
    expect(notas()).toEqual(['Octubre'])

    await hasta!.setValue('2026-10-14')
    expect(w.text()).toContain('No hay gestiones entre esas fechas.')

    // En móvil los filtros se abren con un botón, que avisa si hay fechas aplicadas
    const abrir = w.get('.abrir-filtros')
    expect(abrir.text()).toContain('fechas aplicadas')
    expect(abrir.attributes('aria-expanded')).toBe('false')
    await abrir.trigger('click')
    expect(abrir.attributes('aria-expanded')).toBe('true')
    expect(w.get('#filtros-historial').classes()).toContain('abierto')

    await w.get('.filtro-fecha .enlace').trigger('click')
    await w.get('.filtro-fecha select').setValue('true')
    expect(notas()).toEqual(['Setiembre', 'Octubre', 'Noviembre'])
    w.unmount()
  })
  it('abre el historial de la deuda elegida en cartera aunque no sea la primera', async () => {
    const w = mount(GestionesTab, {
      props: { deudas, deudaInicialId: 20 },
      global: { plugins: [createPinia()] },
    })
    await flushPromises()
    expect(api.obtenerGestiones).toHaveBeenCalledWith(20, expect.any(AbortSignal))
    expect(api.obtenerGestiones).not.toHaveBeenCalledWith(10, expect.anything())
    w.unmount()
  })
  it('no elige arbitrariamente una deuda si falta el contexto de cartera', async () => {
    const w = mount(GestionesTab, { props: { deudas } })
    await flushPromises()
    expect(api.obtenerGestiones).not.toHaveBeenCalled()
    expect(w.text()).toContain('Elegí arriba la deuda o el padrón')
    expect(w.find('.registrar').exists()).toBe(false)
    w.unmount()
  })
  it('usa la única deuda disponible cuando se abre el detalle sin contexto', async () => {
    const w = mount(GestionesTab, { props: { deudas: [deudas[0]!] } })
    await flushPromises()
    expect(api.obtenerGestiones).toHaveBeenCalledWith(10, expect.any(AbortSignal))
    w.unmount()
  })
  it('descarta una respuesta anterior que llega después de cambiar de deuda', async () => {
    let resolver!: (value: GestionResponse[]) => void
    vi.mocked(api.obtenerGestiones).mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolver = r
        }),
    )
    const w = montar()
    await flushPromises()
    await w.setProps({ deudaInicialId: 20 })
    await flushPromises()
    resolver([gestion(10, 'Nota deuda anterior')])
    await flushPromises()
    expect(w.text()).not.toContain('Nota deuda anterior')
    expect(w.findAll('.gestion')).toHaveLength(1)
    w.unmount()
  })
  it('guarda una sola vez, muestra el nuevo registro y notifica el contador', async () => {
    let resolver!: (value: GestionResponse) => void
    vi.mocked(api.guardarGestion).mockReturnValue(
      new Promise((r) => {
        resolver = r
      }),
    )
    const w = montar()
    await flushPromises()
    await w.get('.registrar').trigger('click')
    await w.get('#gestion-accion').setValue('2')
    await w.get('#gestion-resultado').setValue('EXITOSA')
    await w.get('#gestion-observacion').setValue('Nueva nota')
    await w.get('form').trigger('submit')
    await w.get('form').trigger('submit')
    expect(api.guardarGestion).toHaveBeenCalledTimes(1)
    expect(api.guardarGestion).toHaveBeenCalledWith({
      deudaId: 10,
      accionId: 2,
      resultado: 'EXITOSA',
      observacion: 'Nueva nota',
    })
    expect(w.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    resolver({ ...gestion(10, 'Nueva nota'), id: 99 })
    await flushPromises()
    expect(w.text()).toContain('Gestión registrada correctamente.')
    expect(w.findAll('.gestion')).toHaveLength(2)
    expect(w.emitted('registrada')).toEqual([[10]])
    expect(w.find('form').exists()).toBe(false)
    w.unmount()
  })
  it('mantiene las notas y permite reintentar ante un fallo de guardado', async () => {
    vi.mocked(api.guardarGestion).mockRejectedValue(new Error('Sin conexión'))
    const w = montar()
    await flushPromises()
    await w.get('.registrar').trigger('click')
    await w.get('#gestion-accion').setValue('2')
    await w.get('#gestion-resultado').setValue('PENDIENTE')
    await w.get('#gestion-observacion').setValue('Conservar nota')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.get('textarea').element.value).toBe('Conservar nota')
    expect(w.text()).toContain('No se pudo guardar')
    expect(w.emitted('registrada')).toBeUndefined()
    w.unmount()
  })
  it('cancelar no envía ni agrega gestiones', async () => {
    const w = montar()
    await flushPromises()
    await w.get('.registrar').trigger('click')
    await w.get('form button[type="button"]').trigger('click')
    expect(api.guardarGestion).not.toHaveBeenCalled()
    expect(w.find('form').exists()).toBe(false)
    w.unmount()
  })
  it('sin acciones informa el motivo y no habilita el formulario', async () => {
    vi.mocked(api.obtenerAccionesDisponibles).mockResolvedValue([])
    const w = montar()
    await flushPromises()
    expect(w.text()).toContain('No hay acciones disponibles')
    expect(w.find('.registrar').exists()).toBe(false)
    w.unmount()
  })
  it('un fallo al cargar muestra reintento y no un historial vacío engañoso', async () => {
    vi.mocked(api.obtenerGestiones).mockRejectedValueOnce(new Error('Sin conexión'))
    const w = montar()
    await flushPromises()
    expect(w.text()).toContain('No se pudieron cargar las gestiones')
    await w.get('.alerta button').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Nota inicial')
    w.unmount()
  })
  it.each(['ADMINISTRADOR', 'ANALISTA'])('el rol %s no puede registrar gestiones', async (rol) => {
    localStorage.setItem('user', JSON.stringify({ id: 1, username: 'usuario', roles: [rol] }))
    const w = montar()
    await flushPromises()
    expect(w.find('.registrar').exists()).toBe(false)
    expect(w.find('form').exists()).toBe(false)
    expect(api.guardarGestion).not.toHaveBeenCalled()
    w.unmount()
  })
  it('Administrador con Notificador conserva el registro de gestiones', async () => {
    localStorage.setItem(
      'user',
      JSON.stringify({ id: 1, username: 'mixto', roles: ['ADMINISTRADOR', 'NOTIFICADOR'] }),
    )
    const w = montar()
    await flushPromises()
    expect(w.find('.registrar').exists()).toBe(true)
    await w.get('.registrar').trigger('click')
    expect(w.find('form').exists()).toBe(true)
    w.unmount()
  })
})

describe('registrar: lugar, foco y acción elegida', () => {
  const conFecha = (id: number, fecha: string) => ({ ...gestion(10), id, fecha })
  async function abrir() {
    const w = mount(GestionesTab, {
      props: { deudas, deudaInicialId: 10 },
      global: { plugins: [createPinia()] },
      attachTo: document.body,
    })
    await flushPromises()
    await w.get('.registrar').trigger('click')
    await flushPromises()
    return w
  }
  async function completar(w: Awaited<ReturnType<typeof abrir>>) {
    await w.get('#gestion-accion').setValue('2')
    await w.get('#gestion-resultado').setValue('RESPONDIO')
    await w.get('form').trigger('submit')
    await flushPromises()
  }

  it('el botón principal y el formulario van antes del historial', async () => {
    const w = montar()
    await flushPromises()
    const antes = (selector: string) =>
      w.get(selector).element.compareDocumentPosition(w.get('.historial').element) &
      Node.DOCUMENT_POSITION_FOLLOWING
    expect(w.get('.registrar').classes()).toContain('boton-primario')
    expect(antes('.registrar')).toBeTruthy()
    await w.get('.registrar').trigger('click')
    expect(antes('form')).toBeTruthy()
    w.unmount()
  })
  it('no preselecciona la acción, aunque haya una sola, y la exige al guardar', async () => {
    const w = await abrir()
    const accion = w.get<HTMLSelectElement>('#gestion-accion')
    expect(accion.element.selectedOptions[0]?.text).toBe('Seleccioná una acción')
    await w.get('#gestion-resultado').setValue('RESPONDIO')
    await w.get('form').trigger('submit')
    expect(w.get('#gestion-error').text()).toBe('Seleccioná una acción.')
    expect(api.guardarGestion).not.toHaveBeenCalled()
    w.unmount()
  })
  it('al guardar enfoca la confirmación y deja la nueva gestión primera, sin filtros', async () => {
    vi.mocked(api.obtenerGestiones).mockResolvedValue([
      conFecha(1, '2026-09-01T10:00:00'),
      conFecha(2, '2026-10-01T10:00:00'),
    ])
    vi.mocked(api.guardarGestion).mockResolvedValue({
      ...conFecha(99, '2026-11-30T10:00:00'),
      observacion: 'Recién registrada',
    })
    const w = await abrir()
    await w.findAll('.filtro-fecha input')[1]!.setValue('2026-09-30')
    await w.get('.filtro-fecha select').setValue('true')
    await completar(w)
    expect(document.activeElement).toBe(w.get('.confirmacion').element)
    expect(w.findAll('.observacion').map((o) => o.text())[0]).toBe('Recién registrada')
    expect(w.findAll('.gestion')).toHaveLength(3)
    w.unmount()
  })
  it('al cancelar vuelve al botón y, si falla el guardado, enfoca el error', async () => {
    vi.mocked(api.guardarGestion).mockRejectedValue(new Error('Sin conexión'))
    const w = await abrir()
    await completar(w)
    expect(document.activeElement).toBe(w.get('form .error').element)
    await w.get('form button[type="button"]').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(w.get('.registrar').element)
    w.unmount()
  })
  it('no quita el foco si el usuario ya pasó a otra parte de la aplicación', async () => {
    let terminar!: (g: GestionResponse) => void
    vi.mocked(api.guardarGestion).mockReturnValue(new Promise((r) => (terminar = r)))
    const otro = document.body.appendChild(document.createElement('button'))
    const w = await abrir()
    await completar(w)
    otro.focus()
    terminar({ ...gestion(10), id: 99 })
    await flushPromises()
    expect(w.find('.confirmacion').exists()).toBe(true)
    expect(document.activeElement).toBe(otro)
    otro.remove()
    w.unmount()
  })
})

describe('borrador en memoria', () => {
  // El aviso al salir es del navegador: se apaga cerrando la sesión de cada prueba
  let piniaUsada: ReturnType<typeof createPinia> | undefined
  afterEach(() => {
    if (piniaUsada) useAuthStore(piniaUsada).logout()
  })
  function con(pinia: ReturnType<typeof createPinia>, deudaInicialId = 10) {
    piniaUsada = pinia
    return mount(GestionesTab, { props: { deudas, deudaInicialId }, global: { plugins: [pinia] } })
  }
  const texto = (w: ReturnType<typeof con>) =>
    w.get<HTMLTextAreaElement>('#gestion-observacion').element.value
  const seIntentaSalir = () => {
    const evento = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(evento)
    return evento.defaultPrevented
  }
  async function escribir(w: ReturnType<typeof con>, nota: string) {
    await w.get('.registrar').trigger('click')
    await w.get('#gestion-accion').setValue('2')
    await w.get('#gestion-resultado').setValue('RESPONDIO')
    await w.get('#gestion-observacion').setValue(nota)
  }

  it('guarda uno por deuda, sin mezclarlos ni escribirlos en el navegador', async () => {
    const w = con(createPinia())
    await flushPromises()
    await escribir(w, 'Nota de la 10')
    await w.setProps({ deudaInicialId: 20 })
    await flushPromises()
    expect(w.find('form').exists()).toBe(false)
    await escribir(w, 'Nota de la 20')
    await w.setProps({ deudaInicialId: 10 })
    await flushPromises()
    expect(texto(w)).toBe('Nota de la 10')
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('Nota de la')
    w.unmount()
  })
  it('avisa antes de recargar solo si hay algo escrito y se borra al cancelar', async () => {
    const w = con(createPinia())
    await flushPromises()
    await w.get('.registrar').trigger('click')
    expect(seIntentaSalir()).toBe(false)
    await w.get('#gestion-observacion').setValue('Algo')
    expect(seIntentaSalir()).toBe(true)
    await w.get('form button[type="button"]').trigger('click')
    expect(seIntentaSalir()).toBe(false)
    expect(w.find('form').exists()).toBe(false)
    w.unmount()
  })
  it('un formulario vacío no queda como borrador', async () => {
    const pinia = createPinia()
    const w = con(pinia)
    await flushPromises()
    await w.get('.registrar').trigger('click')
    w.unmount()
    const otra = con(pinia)
    await flushPromises()
    expect(otra.find('form').exists()).toBe(false)
    otra.unmount()
  })
  it('al volver mientras se guarda no se puede enviar de nuevo y se ve la confirmación', async () => {
    let terminar!: (g: GestionResponse) => void
    vi.mocked(api.guardarGestion).mockReturnValue(new Promise((r) => (terminar = r)))
    const pinia = createPinia()
    const w = con(pinia)
    await flushPromises()
    await escribir(w, 'En camino')
    await w.get('form').trigger('submit')
    w.unmount()
    const otra = con(pinia)
    await flushPromises()
    expect(otra.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    await otra.get('form').trigger('submit')
    expect(api.guardarGestion).toHaveBeenCalledTimes(1)
    terminar({ ...gestion(10, 'En camino'), id: 99 })
    await flushPromises()
    expect(otra.get('.confirmacion').text()).toContain('registrada correctamente')
    expect(otra.findAll('.gestion')).toHaveLength(2)
    expect(otra.find('form').exists()).toBe(false)
    otra.unmount()
  })
  it('si terminó de guardar en otra pestaña, confirma al volver sin repetir la gestión', async () => {
    vi.mocked(api.guardarGestion).mockResolvedValue({ ...gestion(10), id: 99 })
    const pinia = createPinia()
    const w = con(pinia)
    await flushPromises()
    await escribir(w, 'Listo')
    void w.get('form').trigger('submit')
    w.unmount()
    await flushPromises()
    vi.mocked(api.obtenerGestiones).mockResolvedValue([{ ...gestion(10), id: 99 }])
    const otra = con(pinia)
    await flushPromises()
    expect(otra.get('.confirmacion').exists()).toBe(true)
    expect(otra.findAll('.gestion')).toHaveLength(1)
    otra.unmount()
  })
  it('si falla fuera de la pestaña, al volver están el texto y el error', async () => {
    let fallar!: (e: Error) => void
    vi.mocked(api.guardarGestion).mockReturnValue(new Promise((_, no) => (fallar = no)))
    const pinia = createPinia()
    const w = con(pinia)
    await flushPromises()
    await escribir(w, 'No perder')
    await w.get('form').trigger('submit')
    w.unmount()
    fallar(new Error('Sin conexión'))
    await flushPromises()
    const otra = con(pinia)
    await flushPromises()
    expect(texto(otra)).toBe('No perder')
    expect(otra.get('form .error').text()).toContain('No se pudo guardar')
    expect(otra.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
    otra.unmount()
  })
  it('al cerrar sesión se borra y una respuesta tardía no llega al usuario siguiente', async () => {
    let terminar!: (g: GestionResponse) => void
    vi.mocked(api.guardarGestion).mockReturnValue(new Promise((r) => (terminar = r)))
    const pinia = createPinia()
    const w = con(pinia)
    await flushPromises()
    await escribir(w, 'Del primer usuario')
    await w.get('form').trigger('submit')
    const auth = useAuthStore(pinia)
    const borradores = useBorradoresGestionStore(pinia)
    auth.logout()
    expect(borradores.borradores).toEqual({})
    expect(seIntentaSalir()).toBe(false)
    auth.user = { id: 2, username: 'otro', roles: ['NOTIFICADOR'] }
    terminar({ ...gestion(10), id: 99 })
    await flushPromises()
    expect(borradores.registradas).toEqual({})
    w.unmount()
  })
  it('si la acción ya no está disponible pide otra y conserva el texto', async () => {
    const pinia = createPinia()
    const w = con(pinia)
    await flushPromises()
    await escribir(w, 'Conservar')
    w.unmount()
    vi.mocked(api.obtenerAccionesDisponibles).mockResolvedValue([{ id: 5, nombre: 'Otra', activo: true }])
    const otra = con(pinia)
    await flushPromises()
    expect(otra.get('#gestion-error').text()).toContain('ya no está disponible')
    expect(texto(otra)).toBe('Conservar')
    otra.unmount()
  })
})

describe('selector de deuda o padrón', () => {
  it('sin deuda elegida ofrece elegirla ahí mismo y avisa a la ficha', async () => {
    const w = mount(GestionesTab, { props: { deudas }, global: { plugins: [createPinia()] } })
    await flushPromises()
    const select = w.get('#gestion-deuda')
    expect((select.element as HTMLSelectElement).value).toBe('')
    expect(
      select
        .findAll('option')
        .slice(1)
        .map((o) => o.attributes('value')),
    ).toEqual(deudas.map((d) => String(d.id)))
    expect(w.text()).not.toContain('Volvé a la cartera')

    await select.setValue(String(deudas[1]!.id))
    expect(w.emitted('seleccionar')).toEqual([[deudas[1]!.id]])
    w.unmount()
  })

  it('elegir la misma deuda no vuelve a emitir', async () => {
    const w = mount(GestionesTab, {
      props: { deudas, deudaInicialId: 10 },
      global: { plugins: [createPinia()] },
    })
    await flushPromises()
    await w.get('#gestion-deuda').setValue('10')
    expect(w.emitted('seleccionar')).toBeUndefined()
    w.unmount()
  })

  it('con una sola deuda no muestra selector', async () => {
    const w = mount(GestionesTab, {
      props: { deudas: [deudas[0]!] },
      global: { plugins: [createPinia()] },
    })
    await flushPromises()
    expect(w.find('#gestion-deuda').exists()).toBe(false)
    expect(w.get('.contexto-deuda').text()).toContain('CM')
    w.unmount()
  })
})
