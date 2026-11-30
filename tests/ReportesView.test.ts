import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '../src/modules/autenticacion/stores/auth.store'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'
import Reportes from '../src/modules/reportes/views/ReportesView.vue'
import ReporteGestionesView from '../src/modules/reportes/views/ReporteGestionesView.vue'
import * as api from '../src/modules/reportes/services/reporteService'
import type { ReporteCartera } from '../src/modules/reportes/services/reporteService'
vi.mock('../src/modules/reportes/services/reporteService')
enableAutoUnmount(afterEach)
const reporte: ReporteCartera = {
 evolucionMensual: [],
 generado:'2026-11-03T20:10:00',totales:{importe:700.30,contribuyentes:4,padrones:35,deudas:35},
 porSegmento:[{id:87,nombre:'Mora Tardía',orden:3,cantidad:35,importe:700.30}],
 porTipo:[{tipo:'CIU',cantidad:35,importe:700.30}],
 resumen:[{origen:'SUCIVE',tipo:'CIU',personas:4,cantidad:35,importe:700.30}],
}
function montar(){return mount(Reportes,{global:{stubs:{RouterLink:true}}})}
beforeEach(()=>{
 vi.resetAllMocks()
 setActivePinia(createPinia())
 useAuthStore().user = {id:1,username:'analista',roles:['ANALISTA']}
 vi.mocked(api.obtenerReporte).mockResolvedValue(reporte)
 vi.mocked(api.obtenerReporteGestiones).mockResolvedValue([])
 vi.mocked(api.obtenerCatalogosReporte).mockResolvedValue({tipos:['CIU','CIR'],segmentos:[{id:87,nombre:'Mora Tardía',orden:3}]})
})
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers()})
describe('reportes de la base real',()=>{
 it('muestra los totales del backend, sin calcularlos desde la página de cartera',async()=>{
  const w=montar();await flushPromises()
  expect(api.obtenerReporte).toHaveBeenCalledWith({origen:'',tipoPadron:'',segmento:''},expect.any(AbortSignal))
  expect(w.get('.indicadores').text()).toContain('700,30')
  expect(w.get('.indicadores').text()).toContain('35')
  expect(w.get('tbody').text()).toContain('SUCIVE')
  expect(w.text()).not.toContain('ficticios')
  expect(w.text()).not.toContain('Vista de ejemplo')
 })
 it('combina filtros con los IDs reales del catálogo y permite limpiarlos',async()=>{
  const w=montar();await flushPromises()
  const selects=w.findAll('select')
  await selects[0]!.setValue('SUCIVE');await selects[1]!.setValue('CIU');await selects[2]!.setValue('87');await flushPromises()
  expect(api.obtenerReporte).toHaveBeenLastCalledWith({origen:'SUCIVE',tipoPadron:'CIU',segmento:87},expect.any(AbortSignal))
  await w.get('.limpiar').trigger('click');await flushPromises()
  expect(api.obtenerReporte).toHaveBeenLastCalledWith({origen:'',tipoPadron:'',segmento:''},expect.any(AbortSignal))
 })
 it('sin resultados muestra cero sin inventar deudas',async()=>{
  vi.mocked(api.obtenerReporte).mockResolvedValue({...reporte,totales:{importe:0,contribuyentes:0,padrones:0,deudas:0},porSegmento:[],porTipo:[],resumen:[]})
  const w=montar();await flushPromises()
  expect(w.get('.sin-datos').text()).toContain('No hay deuda pendiente')
  expect(w.findAll('.fila-barra')).toHaveLength(0)
  expect(w.get('tfoot').text()).toContain('0,00')
 })
 it('ante un error no muestra ceros como datos reales y permite reintentar',async()=>{
  vi.mocked(api.obtenerReporte).mockRejectedValueOnce(new Error('error')).mockResolvedValueOnce(reporte)
  const w=montar();await flushPromises()
  expect(w.get('[role="alert"]').text()).toContain('No se pudo cargar')
  expect(w.find('.indicadores').exists()).toBe(false)
  await w.get('.mensaje-reporte button').trigger('click');await flushPromises()
  expect(w.get('.indicadores').text()).toContain('700,30')
 })
 it('no reemplaza el reporte actual con una respuesta antigua',async()=>{
  let terminar!: (r: ReporteCartera)=>void
  vi.mocked(api.obtenerReporte).mockReturnValueOnce(new Promise(resolve=>{terminar=resolve}))
  const w=montar();await flushPromises()
  await w.findAll('select')[0]!.setValue('SUCIVE');await flushPromises()
  terminar({...reporte,totales:{...reporte.totales,importe:999999}});await flushPromises()
  expect(w.get('.indicadores').text()).toContain('700,30')
  expect(w.get('.indicadores').text()).not.toContain('999.999')
 })
 it('exporta con los filtros elegidos y descarga XLSX',async()=>{
  vi.useFakeTimers()
  vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:reporte');vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{})
  const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{})
  vi.mocked(api.exportarReporte).mockResolvedValue(new Blob(['excel']))
  const w=montar();await flushPromises()
  await w.findAll('select')[0]!.setValue('SUCIVE');await flushPromises()
  await w.get('.acciones-reporte button').trigger('click');await flushPromises()
  expect(api.exportarReporte).toHaveBeenCalledWith({origen:'SUCIVE',tipoPadron:'',segmento:''},expect.any(AbortSignal))
  expect(click.mock.instances[0]?.download).toBe('reporte-cartera.xlsx')
  await vi.advanceTimersByTimeAsync(1000)
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:reporte')
 })
 it('avisa que venció la sesión si falla la carga de los filtros', async () => {
  vi.mocked(api.obtenerCatalogosReporte).mockRejectedValueOnce({ response: { status: 401 } })
  const w = montar()
  await flushPromises()
  expect(w.get('[role="alert"]').text()).toContain('Tu sesión venció')
  expect(w.get('.indicadores').text()).toContain('700,30')
 })
 it('si falla el catálogo sigue mostrando el reporte y permite reintentar filtros',async()=>{
  vi.mocked(api.obtenerCatalogosReporte).mockRejectedValueOnce(new Error('error'))
  const w=montar();await flushPromises()
  expect(w.get('.indicadores').text()).toContain('700,30')
  expect(w.findAll('select')[1]!.attributes('disabled')).toBeDefined()
  await w.get('.ayuda button').trigger('click');await flushPromises()
  expect(w.findAll('select')[1]!.attributes('disabled')).toBeUndefined()
 })
})


it('agrupa los importes y padrones por origen usando todo el desglose filtrado', async()=>{
 vi.mocked(api.obtenerReporte).mockResolvedValue({...reporte,resumen:[
  {origen:'INTENDENCIA',tipo:'CIU',personas:2,cantidad:10,importe:200},
  {origen:'INTENDENCIA',tipo:'CIR',personas:3,cantidad:15,importe:400},
  {origen:'SUCIVE',tipo:'PAT',personas:1,cantidad:10,importe:100.30},
 ]})
 const w=montar();await flushPromises()
 const filas=w.findAll('.grafico-origen .fila-barra')
 expect(filas).toHaveLength(2)
 expect(filas[0]!.text()).toContain('Intendencia')
 expect(filas[0]!.text()).toContain('25 padrones')
 expect(filas[0]!.text()).toContain('600,00')
 expect(filas[1]!.text()).toContain('SUCIVE')
 expect(filas[1]!.text()).toContain('10 padrones')
 expect(filas[1]!.text()).toContain('100,30')
})
it('con un solo origen muestra únicamente ese origen y su participación real',async()=>{
 const w=montar();await flushPromises()
 const filas=w.findAll('.grafico-origen .fila-barra')
 expect(filas).toHaveLength(1)
 expect(filas[0]!.text()).toContain('SUCIVE')
 expect(filas[0]!.text()).toContain('100 %')
})

it('distingue el saldo actual, un cierre de saldo cero y un origen sin cierre', async () => {
 const intendencia = {
  mes: '2026-11-01', origen: 'INTENDENCIA', enCurso: true, corte: null,
  anioMinimo: null, saldoPendiente: 125.5, cantidadPagos: 1, importePagos: 30.12,
 } as const
 vi.mocked(api.obtenerReporte).mockResolvedValue({
  ...reporte,
  evolucionMensual: [
   intendencia,
   { ...intendencia, mes: '2026-10-01', enCurso: false, corte: '2026-10-31T22:10:00',
     anioMinimo: 2013, saldoPendiente: 0, cantidadPagos: 0, importePagos: null },
   { ...intendencia, mes: '2026-10-01', origen: 'SUCIVE', enCurso: false,
     saldoPendiente: null, cantidadPagos: 1, importePagos: null },
  ],
 })
 const w = montar(); await flushPromises()
 const filas = w.findAll('section[aria-labelledby="evolucion-titulo"] tbody tr')
 expect(filas).toHaveLength(3)
 expect(filas[0]!.text()).toContain('En curso')
 expect(filas[0]!.text()).toContain('30,12')
 expect(filas[1]!.text()).toContain('31/10/2026 22:10')
 expect(filas[1]!.text()).toContain('Deudas desde 2013')
 expect(filas[1]!.text()).toContain('$ 0,00')
 expect(filas[2]!.text()).toContain('Sin cierre')
 expect(filas[2]!.text()).toContain('Importe sin informar')
 expect(filas[2]!.text()).not.toContain('$ 0,00')
})

describe('permisos de exportación', () => {
 it.each(['ADMINISTRADOR','NOTIFICADOR'])('permite consultar pero oculta exportar para %s', async rol => {
  useAuthStore().user!.roles=[rol]
  const w=montar(); await flushPromises()
  expect(w.find('.indicadores').exists()).toBe(true)
  expect(w.find('.acciones-reporte button').exists()).toBe(false)
  expect(api.exportarReporte).not.toHaveBeenCalled()
 })
 it('muestra exportar con varios roles que incluyen Analista', async () => {
  useAuthStore().user!.roles=['ADMINISTRADOR','NOTIFICADOR','ANALISTA']
  const w=montar(); await flushPromises()
  expect(w.find('.acciones-reporte button').exists()).toBe(true)
 })
})

it('resume las respuestas y conserva la acción seleccionada al cambiar el período', async () => {
  vi.mocked(api.obtenerReporteGestiones).mockResolvedValueOnce([
    { accionId: 1, accionNombre: 'Llamada', respuesta: 'RESPONDIO', cantidad: 2 },
    { accionId: 1, accionNombre: 'Llamada', respuesta: 'NO_RESPONDIO', cantidad: 1 },
    { accionId: 2, accionNombre: 'Correo', respuesta: 'RESPONDIO', cantidad: 1 },
  ]).mockResolvedValueOnce([])

  const w = mount(ReporteGestionesView)
  await flushPromises()
  const panel = w.get('[aria-labelledby="reporte-gestiones-titulo"]')
  expect(panel.get('.total strong').text()).toBe('4')
  expect(panel.get('.total span').text()).toBe('gestiones registradas')
  expect(panel.get('.respuestas').text()).toContain('75 %')
  expect(panel.get('tbody').text()).toContain('No respondió (1)')

  const acciones = panel.findAll('select')[1]!
  const opciones = Array.from(acciones.element.options)
  acciones.element.selectedIndex = opciones.findIndex((o) => o.text === 'Llamada')
  await acciones.trigger('change')
  expect(panel.get('.total strong').text()).toBe('3')
  expect(panel.get('tbody').text()).not.toContain('Correo')

  await panel.findAll('input')[0]!.setValue('2026-11-20')
  await flushPromises()
  expect(api.obtenerReporteGestiones).toHaveBeenLastCalledWith(
    { desde: '2026-11-20', hasta: '', origen: '' }, expect.any(AbortSignal),
  )
  expect(acciones.element.selectedOptions[0]?.text).toBe('Llamada')
  expect(panel.text()).toContain('No hay gestiones registradas')

  await panel.findAll('input')[1]!.setValue('2026-11-19')
  await flushPromises()
  expect(panel.get('[role="alert"]').text()).toContain('La fecha hasta')
  expect(api.obtenerReporteGestiones).toHaveBeenCalledTimes(2)
})

describe('gráfico circular de deuda por PadTipo', () => {
 const tipos = ['CIU','CIR','PAT','COM','TGA','OBR','FER']
 const conTipos = (nombres: string[]): ReporteCartera => ({
  ...reporte,
  totales: { ...reporte.totales, importe: nombres.length * 100 },
  porTipo: nombres.map((tipo) => ({ tipo, cantidad: 2, importe: 100 })),
 })
 it('agrupa en el anillo los tipos sin color y los mantiene todos en la lista', async () => {
  vi.mocked(api.obtenerReporte).mockResolvedValue(conTipos(tipos))
  const w = montar(); await flushPromises()
  expect(w.findAll('.grafico-tipos .porcion')).toHaveLength(6)
  expect(w.findAll('.grafico-tipos .fila-tipo')).toHaveLength(7)
  await w.findAll('.grafico-tipos .porcion')[5]!.trigger('pointerenter')
  expect(w.get('.grafico-tipos .centro').text()).toContain('Otros (2)')
  expect(w.get('.grafico-tipos .centro').text()).toContain('28,6 %')
 })
 it('conserva el color de cada tipo al filtrar', async () => {
  vi.mocked(api.obtenerReporte).mockResolvedValueOnce(conTipos(tipos)).mockResolvedValueOnce(conTipos(['PAT']))
  const w = montar(); await flushPromises()
  const color = w.findAll('.grafico-tipos .porcion')[2]!.attributes('stroke')
  await w.findAll('select')[0]!.setValue('SUCIVE'); await flushPromises()
  expect(w.findAll('.grafico-tipos .porcion')).toHaveLength(1)
  expect(w.get('.grafico-tipos .porcion').attributes('stroke')).toBe(color)
 })
 it('con un solo tipo dibuja el anillo completo y sin datos no lo dibuja', async () => {
  vi.mocked(api.obtenerReporte).mockResolvedValueOnce(reporte).mockResolvedValueOnce(conTipos([]))
  const w = montar(); await flushPromises()
  expect(w.get('.grafico-tipos .porcion').attributes('d')!.match(/A /g)).toHaveLength(2)
  await w.findAll('select')[0]!.setValue('SUCIVE'); await flushPromises()
  expect(w.find('.grafico-tipos .porcion').exists()).toBe(false)
  expect(w.get('.grafico-tipos').text()).toContain('No hay deuda pendiente')
 })
})
