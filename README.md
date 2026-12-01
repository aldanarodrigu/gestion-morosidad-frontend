# gestion-morosidad-frontend

Frontend del Sistema de Gestión de Morosidad de la Intendencia de San José (Vue 3, TypeScript,
Vite y Pinia). Consume la API del repo `gestion-morosidad-api`.

## Ejecutar

Requiere Node `^22.18.0` o `>=24.12.0`.

```sh
npm install
npm run dev          # desarrollo con recarga en caliente
npm test             # pruebas con Vitest
npm run type-check   # revision de tipos con vue-tsc
npm run build        # tipos y compilacion para produccion
```

El CI (`.github/workflows/ci.yml`) ejecuta las pruebas y el build en cada push a `main` y en
cada pull request. Para editar `.vue` con soporte de TypeScript se recomienda VS Code con la
extension Vue (Official).

## Docker

La imagen compila la app y la sirve con nginx (sin root, puerto 8080), redirigiendo `/api` al backend.
El sistema completo (Postgres + API + frontend) se levanta con el `docker-compose.yml` del repo
`gestion-morosidad-api`; ver su README.

Para `npm run dev` apuntando a la API del compose:

```sh
API_PROXY_TARGET=http://localhost:9080 npm run dev
```


## Sistema visual

Todo sale de `src/assets/styles/main.css`: colores, tamaños, espacios y componentes base. Las
pantallas solo agregan en su `<style scoped>` lo propio de su distribucion. No usar colores ni
medidas sueltas.

- **Colores:** base neutra y un solo color para acciones (`--color-primary`). Los de estado
  (`exito`, `advertencia`, `error`, `info`) tienen significado fijo. Solo Mora Tardia va en rojo.
- **Tamaños:** texto 22 / 16 / 14 / 12, espacios 4 / 8 / 12 / 16 / 24 / 32 y radios 4 / 6. Las
  sombras son solo para elementos flotantes.
- **Pantalla:** `PaginaLayout`. El titulo es solo para lectores de pantalla (a la vista lo indica
  el menu) y las acciones (`#acciones`) van a la derecha de los totales o de los filtros. Para
  volver se usa `EnlaceVolver` en `#volver`.
- **Botones:** `boton`, `boton boton-primario`, `boton boton-peligro` y `enlace`.
- **Formularios y avisos:** `campo-form`, `grilla-formulario`, `error-campo`, `alerta` (error),
  `confirmacion`, `nota` y `vacio`. En celular, los filtros van dentro de `FiltrosPlegables`.
- **Tablas:** `tabla-datos tabla-apilable`. Por debajo de 900px cada fila se apila: hay que poner
  `data-etiqueta` en cada celda y los `role` de tabla, porque el cambio de `display` los quita.

## Navegacion

- **Cartera** (`/cartera`) y ficha del contribuyente.
- **Convenios** (`/convenios`).
- **Cobros y cancelaciones** (`/cancelaciones`).
- **Reportes** (`/reportes`): Deuda, Gestiones y Seguimiento de cuentas (antes Comparar cartera).
- **Administracion** (`/administracion`, solo Administrador): Sincronizacion, Reglas de cobranza
  (periodos de mora y acciones), Tributos y Usuarios.

Cada subseccion tiene su propia direccion. `/comparar-cartera` y `/configuracion` redirigen a las
nuevas. Las subsecciones se definen en `src/router/index.ts` y se muestran con `SeccionLayout.vue`.

## Seguimiento de cuentas

**Reportes > Seguimiento de cuentas** tiene dos vistas:

- **Mis grupos**: grupos privados de hasta 100 cuentas (origen + CM). Al entrar se abre el ultimo
  usado; al elegir otro en la lista se muestra enseguida. Compara cada cuenta desde la primera captura del grupo que la incluye
  con los datos de la ultima sincronizacion, sin guardar otra captura. Las cuentas fuera de periodo
  o que ya no existen se muestran aparte y no suman. `?grupo=ID` abre un grupo propio.
- **Comparar capturas** (`?vista=capturas`): comparacion manual entre dos capturas. Los enlaces con
  `?cm=...&origen=...` abren esta vista.

`SelectorCuentas.vue` busca por CM, nombre, documento, matricula o padron (desde 3 caracteres, con
300 ms de espera) y permite agregar un CM exacto. `AgregarPorFecha.vue` suma cuentas con deuda segun su
inicio, con los mismos filtros que Cartera; la lista queda fija y mantiene el limite de 100. Las
capturas de un grupo llevan su nombre y las ven todos los usuarios. Lo que todavia no se guardo queda en
`sessionStorage`, separado por usuario: solo el nombre escrito y los pares origen-CM. Se borra al
guardar, descartar o cerrar sesion. Requiere los endpoints `/api/cuentas` y
`/api/grupos-seguimiento` del backend, que se actualiza primero.

## Gestiones

El detalle del contribuyente incluye un historial **por deuda**, el padrón/CM como dato fijo y
un formulario de registro. Las acciones disponibles y las gestiones se consultan al backend;
la fecha y el autor se asignan en el servidor. El formulario conserva los datos si falla el guardado,
bloquea envíos simultáneos y actualiza el historial y el contador al guardar.

```sh
npm test
npm run build
npm run dev
```

`npm test` verifica selección de deuda, cambio de historial, respuestas tardías, registro,
cancelación, fallos de red y validaciones. Solo Notificador registra gestiones; Analista consulta
el historial. Administrador también accede a cartera e historial, sin registrar gestiones.

## Datos de contacto

En Cartera, abrir un contribuyente y entrar a **Contacto**. La pantalla consulta
los contactos guardados en la base mediante el CM vinculado a ese contribuyente.
Los contactos se comparten entre sus deudas y padrones.

Administrador, Notificador y Analista pueden consultar, agregar y editar correo, telefono y domicilio, indicando su origen.
Cada contacto exige valor y origen (hasta 255 caracteres), e indica si pertenece al
contribuyente o a un tercero. El origen admite texto libre, por ejemplo una llamada,
una declaracion jurada o atencion presencial. Los contactos importados muestran su fuente.

Se utilizan `GET /api/contribuyentes/{cm}/contactos` y
`PUT /api/contribuyentes/{cm}/contactos`: sin ID se crea, con ID se modifica.
La sincronizacion conserva los contactos existentes. No se muestra un estado de validacion
ni una localidad de contacto porque no existen esos campos en el modelo actual.

`npm test` incluye pruebas de consulta, alta, edicion, cancelacion, origen obligatorio,
correo invalido, reintento, envios duplicados y cambio de contribuyente.

## Configuracion de usuarios

En **Administracion > Usuarios**, un administrador puede crear cuentas, asignar uno o
varios roles y activar/desactivar usuarios. Se muestran nombre, roles y estado.
Los roles disponibles son Administrador, Notificador y Analista, y sus permisos se suman.
Por ejemplo, Notificador + Administrador permite administrar acciones y usuarios.
No se editan permisos individuales en esta etapa.

La cuenta debe tener al menos un rol; la contrasena inicial tiene de 8 a 72 caracteres.
La edicion de roles y estado conserva la contrasena y el nombre de usuario.
La sesion y el navbar muestran todos los roles. Al navegar se consulta `/api/auth/me`
para actualizar los permisos; el backend verifica los roles actuales en cada solicitud.

Reiniciar el backend para aplicar la migracion de roles antes de usar esta pantalla.
`npm test` incluye pruebas de alta con varios roles, permisos, cambios de estado,
validacion, cancelacion y reintentos.

## Tipos de Tributo

Administracion > Tributos consulta los codigos y descripciones reales de la base.
Administrador puede agregar tributos, completar o editar su descripcion y eliminarlos
con confirmacion. Los demas roles tienen acceso de consulta. El codigo de un tributo
existente no se modifica. Si esta asociado a deudas, el sistema impide eliminarlo y explica
el motivo. Una sincronizacion posterior puede reincorporar un codigo eliminado si la API
vuelve a enviarlo. Reiniciar el backend para disponer de los nuevos endpoints de administracion.

## Periodos de Mora por PadTipo

La pestaña muestra la base como referencia (0-90, 91-365, desde 366) y permite seleccionar
un tipo de padron (PadTipo, por ejemplo CIU o CIR) para consultar o personalizar sus limites.
Sin configuracion propia, el tipo hereda los rangos base. Solo Administrador puede editar.
Los inicios se calculan a partir del limite anterior mas uno y el ultimo segmento no tiene
limite superior.

Al guardar se envian los tres rangos juntos con el `tipoPadron`. Los demas tipos conservan
sus configuraciones. **Usar rangos base** retira la personalizacion y conserva el historial.
Las deudas no canceladas de ese tipo se reclasifican al guardar o restaurar. El tributo no
influye: una deuda usa los rangos del tipo de su padron.

## Navegacion y permisos

Administrador accede a todas las secciones y consultas, incluyendo Cartera, Convenios,
Reportes y el detalle del contribuyente. La cartera es accesible para los tres roles.
El registro de gestiones requiere Notificador; Administrador y Analista consultan el historial
sin formulario de registro. Los tres roles pueden agregar y editar contactos, indicando
el origen de la información.

Los permisos de multiples roles se suman. Administrador + Notificador mantiene ambos accesos;
Administrador + Analista puede consultar cartera y editar contactos, pero no registrar gestiones.
Las consultas de catalogos de configuracion siguen disponibles para los tres roles; solo
Administrador modifica configuracion. El backend aplica las mismas restricciones.

## Crear acciones

En Administracion > Reglas de cobranza, **Crear accion** abre un formulario con nombre y segmento
(Mora Temprana, Inicial o Tardia, consultados al backend). Solo Administrador puede crear.
La accion queda activa y asignada a la mora elegida; sus moras se muestran debajo del nombre
en el catalogo. No se usa descripcion de accion en esta etapa.

El formulario conserva los datos si falla el guardado, impide envios duplicados y permite
cancelar o reintentar si no se cargan los segmentos. Reiniciar el backend para disponer
del alta con `segmentoId`. No requiere otra migracion.


## Agrupar cartera por contribuyente

El checkbox **Agrupar por: Contribuyente** está desactivado por defecto. Al activarlo consulta `GET /api/deudas/agrupadas`.
La identidad se determina por documento, conservando ceros iniciales. Nombres iguales
con documentos diferentes se muestran separados. Sin documento, se conserva la identidad
por ID de contribuyente.

Cada fila muestra documento, nombres, cantidad de deudas, segmento más avanzado,
máximo de días vencidos e importe total. **Ver deudas** despliega sus CM, padrones y
acciones; desde cada deuda se abre su propio historial de gestiones.

Los filtros de nombre/documento/CM, segmento, tributo y contacto se envían al backend antes de
agrupar. Los totales corresponden a las deudas filtradas. La paginación cuenta contribuyentes
y nunca divide sus deudas entre páginas. El orden por importe usa el total del grupo.
Al desmarcar el checkbox se recupera el listado individual. La URL conserva el modo
(`agrupar=true` para el agrupado; sin parámetro para el individual), filtros y página.
La exportación incluye todas las páginas que cumplen los filtros elegidos en su panel.

El panel de exportación permite elegir **Excel (.xlsx)** (predeterminado) o **CSV (.csv)**
con los mismos filtros opcionales de segmento, PadTipo y origen. Se exportan todas las
páginas desde `GET /api/deudas/exportar?formato=XLSX|CSV`, sin limitarse a la página visible.
CSV contiene una sola tabla con todos los padrones filtrados; el resumen por contribuyente
en una segunda hoja se ofrece en XLSX. CSV usa UTF-8 con BOM y separador `;`; XLSX conserva
tipos de celdas y ceros iniciales al abrir el archivo en Excel.

Las pruebas de cartera verifican las consultas, el cambio de modo, el reinicio de página,
la restauración desde URL, respuestas tardías y enlaces al historial de cada deuda.


## Filtro Con contacto / Sin contacto

El selector envía `conContacto=true` o `conContacto=false` al backend, tanto con agrupación
como sin ella. Al elegir la opción general se omite el parámetro. El cambio vuelve a la
primera página y se conserva en la URL como `contacto=con` o `contacto=sin`.

La cartera muestra los resultados y totales que devuelve el servidor: no filtra solo las
filas de la página visible. Cuenta cualquier correo, teléfono o domicilio con valor guardado
para el contribuyente, incluyendo contactos de terceros y cualquiera sea el origen.
Los contactos vacíos no cuentan. El campo `conContacto` de cada deuda refleja su
 disponibilidad real en la base, sin usar un valor fijo del frontend.


## CM en el detalle y en Gestiones

La cabecera y el historial utilizan la misma deuda seleccionada en cartera (`?deuda=ID`).
También se aceptan enlaces anteriores con `deudaId`; si llegan ambos, prevalece `deuda`.
El CM de la cabecera corresponde al padrón de esa deuda. El importe total y los contadores
siguen resumiendo todas las deudas del contribuyente.

Si hay varias deudas y no se identifica una selección válida, no se muestra el CM de una
deuda arbitraria ni se consulta su historial. Con una sola deuda, se selecciona automáticamente.
Los contactos siguen siendo consultables por pertenecer al contribuyente.

`ContribuyenteDetalleView.test.ts` verifica coincidencia entre cabecera e historial,
cambio de deuda, enlaces anteriores, ausencia de selección y el ID usado al guardar una gestión.

La exportación de Cartera (XLSX/CSV) y Reportes requiere el rol **Analista**. Los demás roles conservan la consulta. Un usuario con varios roles puede exportar si uno de ellos es Analista; esta base de permisos queda pendiente de validación con el cliente.
