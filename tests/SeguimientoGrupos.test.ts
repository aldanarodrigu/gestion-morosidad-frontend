import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import Grupos from '../src/modules/seguimiento/views/GruposSeguimiento.vue'
import SeguimientoView from '../src/modules/seguimiento/views/SeguimientoView.vue'
import AvanceGrupo from '../src/modules/seguimiento/components/AvanceGrupo.vue'
import * as api from '../src/modules/seguimiento/services/seguimientoService'
import type { Avance, CuentaAvance } from '../src/modules/seguimiento/services/seguimientoService'
import * as capturas from '../src/modules/comparacion/services/capturaService'
import type { EstadoCuenta } from '../src/modules/comparacion/services/capturaService'
import { useAuthStore } from '../src/modules/autenticacion/stores/auth.store'
import { useBorradoresStore } from '../src/modules/seguimiento/stores/borradores.store'

const route = reactive({ query: {} as Record<string, string> })
const replace = vi.fn()
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ replace }) }))
vi.mock('../src/modules/seguimiento/services/seguimientoService')
vi.mock('../src/modules/comparacion/services/capturaService', async (original) => ({
  ...(await original<typeof import('../src/modules/comparacion/services/capturaService')>()),
  listarCapturas: vi.fn(),
  obtenerCaptura: vi.fn(),
}))
enableAutoUnmount(afterEach)

const estado = (cm: string, importe: number, extra: Partial<EstadoCuenta> = {}): EstadoCuenta => ({
  cm, origen: 'INTENDENCIA', importe, numeroPadron: '7', tipoPadron: 'CIU', nombre: 'ANA', documento: null,
  estado: 'PENDIENTE', segmento: null, fechaSincronizacion: '2026-11-01T03:00:00',
  fechaUltimoCobro: null, importeUltimoCobro: null, ...extra,
})
const fila = (cm: string, antes: number, ahora: number, extra: Partial<CuentaAvance> = {}): CuentaAvance => ({
  cm, origen: 'INTENDENCIA', situacion: 'COMPARABLE', desde: '2026-11-01T10:00:00',
  inicial: estado(cm, antes), actual: estado(cm, ahora, { fechaSincronizacion: '2026-11-30T03:00:00' }), ...extra,
})
const grupo = (id: number, nombre: string, version = 0) =>
  ({ id, nombre, version, ultimoUso: '2026-11-30T10:00:00', cantidadCuentas: 1 })
const avance = (id: number, nombre: string, version = 0): Avance =>
  ({ grupo: grupo(id, nombre, version), cuentas: [fila('100', 1000, 800)] })
const boton = (w: ReturnType<typeof mount>, texto: string) =>
  w.findAll('button').find((b) => b.text().includes(texto))!
async function montar() {
  const w = mount(Grupos, { attachTo: document.body })
  await flushPromises()
  return w
}

beforeEach(() => {
  vi.resetAllMocks()
  sessionStorage.clear()
  localStorage.clear()
  route.query = {}
  setActivePinia(createPinia())
  useAuthStore().user = { id: 1, username: 'ana', roles: ['ANALISTA'] }
  vi.mocked(api.listarGrupos).mockResolvedValue([grupo(2, 'Reciente'), grupo(1, 'Anterior')])
  vi.mocked(api.obtenerAvance).mockImplementation(async (id) => avance(id, id === 2 ? 'Reciente' : 'Anterior'))
  vi.mocked(api.registrarUso).mockResolvedValue()
  vi.mocked(capturas.listarCapturas).mockResolvedValue([])
})

describe('mis grupos', () => {
  it('abre solo el último usado sin tocar la URL y al elegir otro lo muestra', async () => {
    const w = await montar()
    expect(api.obtenerAvance).toHaveBeenCalledExactlyOnceWith(2, expect.any(AbortSignal))
    expect(w.get('h2').text()).toBe('Reciente')
    expect(replace).not.toHaveBeenCalled()
    w.get('select').element.selectedIndex = 1
    await w.get('select').trigger('change')
    await flushPromises()
    expect(api.obtenerAvance).toHaveBeenCalledTimes(2)
    expect(w.text()).not.toContain('Ver seguimiento')
    expect(w.get('h2').text()).toBe('Anterior')
    expect(replace).toHaveBeenCalledWith({ query: { grupo: '1' } })
    expect(api.registrarUso).toHaveBeenLastCalledWith(1)
  })
  it('respeta el grupo de la URL y avisa si no existe, sin mostrar otro en su lugar', async () => {
    route.query = { grupo: '1' }
    const w = await montar()
    expect(w.get('h2').text()).toBe('Anterior')
    w.unmount()
    route.query = { grupo: '99' }
    vi.mocked(api.obtenerAvance).mockClear()
    const otra = await montar()
    expect(otra.get('[role="alert"]').text()).toContain('no existe o no es tuyo')
    expect(api.obtenerAvance).not.toHaveBeenCalled()
    const lista = otra.get('select')
    expect(lista.element.selectedOptions[0]?.text).toBe('Elegí un grupo')
    lista.element.selectedIndex = 1
    await lista.trigger('change')
    await flushPromises()
    expect(otra.get('h2').text()).toBe('Reciente')
    expect(otra.text()).not.toContain('no existe o no es tuyo')
  })
  it('sin grupos explica cómo empezar y, ante un error, permite reintentar', async () => {
    vi.mocked(api.listarGrupos).mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce([])
    const w = await montar()
    expect(w.get('[role="alert"]').text()).toContain('No se pudieron cargar tus grupos')
    await boton(w, 'Reintentar').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Todavía no tenés grupos')
  })
  it('si falla el avance permite reintentar y si falla el último uso lo muestra igual', async () => {
    vi.mocked(api.obtenerAvance).mockRejectedValueOnce(new Error('x'))
    vi.mocked(api.registrarUso).mockRejectedValue(new Error('x'))
    const w = await montar()
    expect(w.get('[role="alert"]').text()).toContain('No se pudo cargar el seguimiento')
    await boton(w, 'Reintentar').trigger('click')
    await flushPromises()
    expect(w.get('.totales').text()).toContain('800,00')
  })
  it('guarda una captura, informa las omitidas y elimina solo con confirmación', async () => {
    vi.mocked(api.guardarCapturaGrupo).mockResolvedValue({ id: 5, nombre: 'Seguimiento 30/11/2026', fecha: '', cantidadCuentas: 3, omitidas: 1 })
    const w = await montar()
    await boton(w, 'Guardar captura').trigger('click')
    await flushPromises()
    expect(w.get('.confirmacion').text()).toContain('Se omitió 1 cuenta')
    await boton(w, 'Eliminar').trigger('click')
    await flushPromises()
    expect(api.eliminarGrupo).not.toHaveBeenCalled()
    await w.get('.confirmar-eliminar').trigger('click')
    await flushPromises()
    expect(api.eliminarGrupo).toHaveBeenCalledExactlyOnceWith(2)
    expect(w.get('h2').text()).toBe('Anterior')
    expect(w.get('.confirmacion').text()).toContain('Sus capturas se conservan')
  })
})

describe('crear y editar', () => {
  it('usa una captura como punto de partida y, al guardar, muestra el avance', async () => {
    vi.mocked(capturas.listarCapturas).mockResolvedValue([{ id: 7, nombre: 'Octubre', fecha: '2026-10-01T10:00:00', usuario: 'u', cantidadCuentas: 2 }])
    vi.mocked(capturas.obtenerCaptura).mockResolvedValue({ id: 7, nombre: 'Octubre', fecha: '2026-10-01T10:00:00', usuario: 'u', cuentas: [estado('100', 1), estado('200', 1)] })
    vi.mocked(api.crearGrupo).mockResolvedValue(grupo(9, 'Nuevo'))
    vi.mocked(api.obtenerAvance).mockImplementation(async (id) => avance(id, 'Nuevo'))
    const w = await montar()
    await boton(w, 'Nuevo grupo').trigger('click')
    await flushPromises()
    await w.get('form').trigger('submit')
    expect(w.text()).toContain('Ingresá un nombre para el grupo.')
    expect(w.text()).toContain('Agregá al menos una cuenta.')
    await w.get('#grupo-nombre').setValue(' Nuevo ')
    const base = w.get<HTMLSelectElement>('#grupo-base')
    base.element.selectedIndex = 1
    await base.trigger('change')
    await flushPromises()
    expect(w.findAll('.seleccion li')).toHaveLength(2)
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(api.crearGrupo).toHaveBeenCalledExactlyOnceWith('Nuevo', [
      { cm: '100', origen: 'INTENDENCIA' }, { cm: '200', origen: 'INTENDENCIA' },
    ], 7)
    expect(w.get('.confirmacion').text()).toContain('Grupo «Nuevo» guardado.')
    expect(w.get('.totales').exists()).toBe(true)
    expect(document.activeElement).toBe(w.get('.resultado').element)
    expect(useBorradoresStore().grupo).toBeNull()
    expect(sessionStorage).toHaveLength(0)
  })
  it('un error conserva el borrador; solo un cambio de versión ofrece cargar la guardada', async () => {
    const conflicto = { isAxiosError: true, response: { status: 409, data: { mensaje: 'Ya tenés un grupo con ese nombre.' } } }
    vi.mocked(api.actualizarGrupo).mockRejectedValue(conflicto)
    const w = await montar()
    await boton(w, 'Editar').trigger('click')
    await w.get('#grupo-nombre').setValue('Anterior')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('Ya tenés un grupo con ese nombre.')
    expect(w.text()).not.toContain('Cargar la versión guardada')
    expect(useBorradoresStore().grupo?.nombre).toBe('Anterior')

    vi.mocked(api.obtenerAvance).mockResolvedValue(avance(2, 'Cambiado afuera', 4))
    await w.get('form').trigger('submit')
    await flushPromises()
    await boton(w, 'Cargar la versión guardada').trigger('click')
    expect(useBorradoresStore().grupo?.nombre).toBe('Anterior')
    await w.get('.confirmar-descarte').trigger('click')
    await flushPromises()
    expect(useBorradoresStore().grupo).toMatchObject({ nombre: 'Cambiado afuera', version: 4 })
  })
  it('cancelar sin cambios cierra; con cambios pide confirmación', async () => {
    const w = await montar()
    await boton(w, 'Editar').trigger('click')
    await boton(w, 'Cancelar').trigger('click')
    expect(useBorradoresStore().grupo).toBeNull()
    await boton(w, 'Editar').trigger('click')
    await w.get('#grupo-nombre').setValue('Otro')
    await boton(w, 'Cancelar').trigger('click')
    expect(useBorradoresStore().grupo).not.toBeNull()
    await w.get('.confirmar-descarte').trigger('click')
    expect(useBorradoresStore().grupo).toBeNull()
  })
})

describe('borrador', () => {
  it('sobrevive a salir y a recargar, sin guardar datos de las personas', async () => {
    const w = await montar()
    await boton(w, 'Nuevo grupo').trigger('click')
    await w.get('#grupo-nombre').setValue('A medias')
    useBorradoresStore().grupo!.cuentas = [{ cm: '100', origen: 'SUCIVE', nombre: 'PERSONA PRIVADA' }]
    w.unmount()
    expect((await montar()).text()).toContain('Recuperamos lo que estabas armando')

    expect(JSON.stringify({ ...sessionStorage })).not.toContain('PERSONA PRIVADA')
    setActivePinia(createPinia())
    useAuthStore().user = { id: 1, username: 'ana', roles: ['ANALISTA'] }
    expect(useBorradoresStore().grupo).toMatchObject({
      nombre: 'A medias', cuentas: [{ cm: '100', origen: 'SUCIVE' }],
    })
  })
  it('no se mezcla entre usuarios y se borra al cerrar sesión', () => {
    const auth = useAuthStore()
    const borradores = useBorradoresStore()
    borradores.nuevoGrupo()
    borradores.grupo!.nombre = 'De Ana'
    auth.user = { id: 2, username: 'juan', roles: ['ANALISTA'] }
    expect(borradores.grupo).toBeNull()
    auth.user = { id: 1, username: 'ana', roles: ['ANALISTA'] }
    expect(borradores.grupo?.nombre).toBe('De Ana')
    auth.logout()
    expect(borradores.grupo).toBeNull()
    expect(sessionStorage).toHaveLength(0)
  })
  it.each(['{roto', '{"grupo":{"nombre":5}}', 'null'])('ignora datos dañados: %s', (dato) => {
    sessionStorage.setItem('seguimiento:borradores:1', dato)
    expect(useBorradoresStore().grupo).toBeNull()
  })
})

describe('avance', () => {
  it('suma solo las comparables, con centavos exactos, y separa las demás', () => {
    const w = mount(AvanceGrupo, { props: { cuentas: [
      fila('1', 0.1, 0.3), fila('2', 0.2, 0),
      fila('3', 30000, 0, { situacion: 'FUERA_PERIODO' }),
      fila('4', 500, 0, { situacion: 'NO_DISPONIBLE', actual: null }),
    ] } })
    expect(w.findAll('.totales dd').map((d) => d.text())).toEqual(['$ 0,30', '$ 0,30', '$ 0,00'])
    expect(w.text()).toContain('2 de 4 cuentas comparables')
    expect(w.findAll('tbody tr')).toHaveLength(2)
    expect(w.get('.excluidas').text()).toContain('Fuera del período')
    expect(w.get('.excluidas').text()).toContain('ya no existe')
  })
  it('avisa si no hubo otra sincronización y si no hay nada comparable', () => {
    const misma = fila('1', 10, 10, { actual: estado('1', 10) })
    expect(mount(AvanceGrupo, { props: { cuentas: [misma] } }).text()).toContain('Todavía no hay datos nuevos')
    expect(mount(AvanceGrupo, { props: { cuentas: [misma, fila('2', 5, 4)] } }).text()).not.toContain('Todavía no hay datos nuevos')
    expect(mount(AvanceGrupo, { props: { cuentas: [] } }).text()).toContain('Ninguna cuenta del grupo')
  })
})

describe('vistas de seguimiento', () => {
  it.each([
    [{}, false], [{ grupo: '1' }, false], [{ vista: 'capturas' }, true],
    [{ cm: '100', origen: 'SUCIVE' }, true],
  ])('con %j abre la vista correcta', (query, enCapturas) => {
    route.query = query as Record<string, string>
    const w = mount(SeguimientoView, { global: { stubs: {
      ComparacionCarteraView: true, GruposSeguimiento: true, RouterLink: RouterLinkStub,
    } } })
    expect(w.findComponent({ name: 'ComparacionCarteraView' }).exists()).toBe(enCapturas)
    expect(w.findComponent({ name: 'GruposSeguimiento' }).exists()).toBe(!enCapturas)
  })
})
