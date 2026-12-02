# LinkPoint (antes "ventas-nfc")

## Cambio de rumbo (2026-11-30)
El proyecto pasó a llamarse **LinkPoint** y lo usa un **grupo de 8 personas** (en parejas, grupos o solos),
de comunas variadas, para un sondeo en terreno además de vender. Plan acordado con el primo, por etapas:
Las 5 etapas quedaron hechas el 2026-11-30:
1. **Comunas libres** (ver "Zonas"): ya no está amarrada a Providencia y Ñuñoa.
2. **Equipo y sondeo.** "Quién soy" (nombre, pareja o equipo, comuna opcional) vive en `linkpoint-yo` y
   se pide al abrir. Cada visita suma al final de `COLS`: `vendedor` (quien registra; distinta de `quien`,
   que es "por quién preguntar"), `equipo`, `comuna`, `trato` y `recibimiento` (1-5, obligatorios salvo en
   controles), `gente` (Vacío/Poca/Media/Lleno al llegar), `antiguedad` (años), `horaTranquila` (según el
   local), `rasgos` (mesas, mesón, recepción, de paso, frecuentes, redes, atiende el dueño), `version` y
   `precioDispuesto` ($ que el local pagaría; opcional; se resume con promedio y mediana en Resumen y Sondeo).
   Años, hora tranquila y rasgos se arrastran a la siguiente visita del mismo local.
   "Horas con menos circulación" sale de cruzar la hora de cada visita con `gente`, más lo que diga el local.
3. **Rutas** (pestaña nueva): se arma sola con los N locales más cercanos libres de la zona (sin visitar,
   sin cadenas, que no estén en otra ruta abierta), ordenados por vecino más cercano. Se guardan en la
   pestaña "Rutas" de la hoja (`COLS_RUTA`, acción `ruta` del puente, que reemplaza por id), así el grupo ve
   las rutas de todos. "Ver recorrido en Google Maps" usa los próximos 10 (Google acepta 9 paradas).
   **Locales agregados a mano** (botón en Locales, Rutas y en cada ruta): para lo que no está en la lista
   ni en Google Maps. Guardan `creador`, `equipo`, `comuna` y `fecha` (al final de `COLS_LOCAL`) y abren
   la ficha para hacer el sondeo ahí mismo. Con "Usar mi ubicación" quedan con coordenadas y entran a rutas.
   **Google cerca** (2026-11-30, botón en Locales y Rutas): OpenStreetMap trae pocos locales chicos en Chile,
   así que la app pide al puente (acción `cerca`) los hasta 20 locales de Google más cercanos al teléfono,
   por rubro (`TIPOS_GOOGLE` en `Codigo.gs`) y radio. Gasta 1 consulta de la bolsa `cerca` (`LIMITE_MES`).
   Lo de Google vive solo en memoria (`GCERCA`); se empareja con la lista por nombre parecido a menos de
   80 m (`emparejar()`). Para sondear uno que falta se agrega a mano con id `gpl-<place_id>` (lo único de
   Google que se guarda) y el nombre que escribe la persona mirando el letrero. Filtro "pocas reseñas"
   (menos de 50 / 20 / sin reseñas) en Google cerca y en Locales (con reseñas anotadas o traídas en vivo).
   Requiere clave de Google en la hoja (menú LinkPoint > Clave de Google), de Felipe, con dos topes para
   que el costo sea cero: `LIMITE_MES` en el puente y cuotas diarias en la consola de Google Cloud.
   **Plan** (pestaña nueva, 2026-12-01): meta de 30 h por persona a la semana (~6 h diarias, lunes a viernes;
   traslados no cuentan), repartidas según la tabla del líder del grupo (`ACTIVIDADES`: venta 14, producción
   4, personalización y chips 3, instalación 3, marketing y redes 3, postventa 1, reunión 2). Cada visita
   guarda `minutos` (columna al final de `COLS`): el cronómetro corre desde que se abre la ficha hasta que se
   guarda; si pasa de 90 min o falla, se usa `TIEMPO_VISITA`. Lo demás se registra a mano (acción `hora`,
   pestaña "Horas", `COLS_HORA`) y el puente resume todo en "Resumen horas". El pronóstico (`pronostico()`,
   supuestos en `SUPUESTOS_BASE`, editables por teléfono en `linkpoint-supuestos`) usa el sondeo del 30/11
   (39% interesados, 54% personalizada) y supuestos a calibrar (35% de cierre, tiempos de armado, diseño,
   instalación, tope y demora de impresión). Planes por etapas (`PLANES`, escala de elegibilidad): A
   Peñalolén y Colina; B La Reina y Providencia; C Las Condes calle y Ñuñoa; D polos lejanos a 800 m de metro
   (la estación se busca por nombre en OSM, `bajarMetro`). Un plan se agota con 15+ visitas y menos de 40%
   receptivos, o con menos de 20 locales libres. Rutas: "Un día de venta" (14 h / 5 días ÷ min por visita),
   filtro de rubros foco (60%+ receptivos con 3+ visitas) y tiempo estimado de la ruta.
   **Overture Maps** (2026-12-01): OpenStreetMap trae pocos negocios chicos; Overture (datos abiertos,
   ~92% de páginas de negocios de Meta; licencias CDLA-Permissive-2.0 / Apache-2.0 / CC0, que sí permiten
   guardar) trae bastantes más. Precargado por comuna en `datos/overture/<slug>.json` (52 comunas de la RM,
   47.923 negocios, 6,5 MB; ver `datos/overture/LEEME.md`). `bajarComuna` y `bajarMetro` juntan OSM +
   Overture con `juntar()` (descarta de Overture lo que tiene nombre parecido a menos de 60 m de un local
   OSM). Ids `ovt-<id de Overture>`. Prueba en Peñalolén: 417 locales visitables con solo OSM, 1.184 con
   ambos. Se regenera con `herramientas/overture/` (DuckDB). Google sigue sin clave (cuesta ~$24.000).
4. **Estadísticas**: Resumen muestra, con filtro grupo/equipo/yo, "% receptivo" (recibimiento 4 o 5) y
   promedios por familia, tipo, comuna, años, rasgos, integrante, equipo y hora, y qué se vendió. El puente
   escribe lo mismo en la pestaña "Sondeo".
5. **Qué ofrecerle**: reglas en `oferta()` de `app.js`. Formato: con soporte si tiene mesas o recepción o
   el rubro lo pide (`FORMATO_FAM`); si no, tarjeta sola. Versión: personalizada si suma puntos (5+ años,
   rubro de marca, interés 4-5, redes) y no hay traba de precio; si no, predeterminada. Textos de valor en
   `guiones.js` (`valor:*`, `oferta:*`), editables en la pestaña Guiones (el puente agrega solo las claves
   que faltan). También aparece en el mini diagnóstico.
Producto (definido por el grupo): formatos "Tarjeta con soporte" (la tarjeta se saca del soporte) y
"Tarjeta sola (pequeña)"; versiones "Predeterminada (solo reseñas Google)" y "Personalizada". Precios: no
definidos todavía (se anotan en cada venta).
**Decidido el 2026-11-30 (Felipe, con autorización de Bastián para seguir por su cuenta):** LinkPoint usa
una **hoja propia de Felipe, sin clave de Google** (costo cero, sin tarjeta de nadie). Todo el grupo conecta
su app a esa misma hoja (misma dirección y clave del puente); los resultados se comparten como lector.
Sin clave, la ficha no ofrece "Traer datos de Google": se anota a mano con "Abrir en Google Maps". Si el
grupo quiere el botón, alguien crea su propia clave y `LIMITE_MES` la protege. La hoja de Bastián ya no
se usa. El menú del puente ahora se llama "LinkPoint" (antes "Ventas NFC"). Desde el 2026-11-30 LinkPoint
vive en el repositorio de Felipe, `PipeSan2/linkpoint` (https://pipesan2.github.io/linkpoint/), separado
del de Bastián (`bastipanda/ruta-notas`), que quedó como él lo tenía. Nunca subir nada al de Bastián:
en la copia local su repositorio es el remoto `primo` y el de Felipe es `origin`.
"Horas de menos circulación" no viene de Google (su API no entrega horas punta): se anota a mano y/o se
deduce de las visitas. "Años del local" tampoco viene de ninguna fuente: se pregunta en la visita.
Lo de abajo describe la versión de un solo usuario y sigue vigente mientras no se cambie.

## Qué es
Webapp para el teléfono que usa **una sola persona** (el primo de Bastián, estudiante de Ing. Comercial UAI)
para vender puerta a puerta tarjetas NFC de reseñas de Google a negocios locales, durante el verano 2026-2027.
Dos objetivos: llevar registro (seguimiento y rendición al grupo) y ayudarlo a vender mejor.

El producto (tarjetas NFC) lo eligió el grupo por votación y no se cambia.

## Estado (2026-11-14)
Versión 1.0 en construcción, por etapas: **A** lista real + registro (en curso), **B** nota y reseñas en
vivo desde Google Maps, **C** guiones por familia, encuesta y mini diagnóstico.
Hecho de la etapa A: app funcionando en modo prueba (guarda en el navegador) con 2.510 locales reales.
Sector: parte en Manuel Montt y avanza hacia Pedro de Valdivia y más allá, y hacia el sur. La lista cubre
desde Manuel Montt hasta pasado Los Leones, y desde Andrés Bello hasta Irarrázaval (Providencia y Ñuñoa).
La hoja de Google será de Bastián al inicio y después se traspasa al primo.
La hoja real está conectada (cuenta de Bastián) y el puente actualizado con la etapa C.
App publicada el 2026-11-14 (ver "Cómo publicar"). Etapa B construida; falta configurar la consola de
Google, probarla con locales reales y probar todo en la calle.

## Archivos
- `index.html`, `estilos.css`, `app.js`: la app. Sin instalaciones ni librerías.
- `datos/locales.js`: lista original de locales (Providencia y Ñuñoa). Se genera, no se edita a mano.
  Se carga siempre, aunque se use otra zona, para que ningún local ya visitado pierda su ficha.
- `clasificar.js`: reglas que convierten lo de OpenStreetMap en locales con familia. Lo usan la app (al
  bajar una comuna) y `herramientas/preparar-locales.js`: una regla cambiada aquí cambia en los dos.
- `datos/osm-crudo.json` y `datos/consulta-osm.txt`: lo que entregó OpenStreetMap y la consulta usada.
- `herramientas/preparar-locales.js`: convierte lo de OpenStreetMap en la lista base y asigna familias.
- `COLABORAR.md`: instrucciones para que Claude Code reciba al primo: preparar su computador,
  explicarle el proyecto y quedar a disposición.
- `preview/`: maqueta inicial con datos inventados (publicada como artefacto). Queda de referencia.

- `apps-script/Codigo.gs`: el puente. Se pega dentro de la hoja de Google (Extensiones > Apps Script).
- `guiones.js`: textos base (gancho por familia, situación, cierre, objeciones, encuesta, diagnóstico).
  Al conectar la hoja se copian a su pestaña "Guiones"; lo editado ahí reemplaza a este archivo.

## Cómo se arma un guion
Gancho de la familia + situación del local + cierre. La situación sale de lo anotado en la ficha:
ya tiene NFC, no aparece en Google, sin datos, nota bajo 4,2, pocas reseñas (con o sin competidor;
ver "Integración con Google Maps") o ya bien posicionado. El mini diagnóstico usa esos mismos datos.

## Cómo está armada la app
Cada visita se guarda una sola vez como una fila (fecha, local, resultado, motivo, cuándo volver, reseñas,
venta). El estado de cada local, la pantalla Hoy y el Resumen se calculan desde esas filas.

Guardado (objeto `Store` en `app.js`): primero en el navegador y en una cola de "por enviar"; la cola se
vacía sola hacia la hoja cuando hay señal. Al abrir, la app sube lo pendiente y baja lo que haya en la hoja.

Puente (`Codigo.gs`): recibe cada visita, la agrega a la pestaña "Visitas" (sin duplicar si se reintenta)
y recalcula las pestañas Seguimiento, Rendición, Motivos y Casos. Se calculan con código y no con
fórmulas, porque las fórmulas cambian de escritura según el idioma de la hoja.

Secretos: la clave del puente vive en las propiedades del script (Google) y en el navegador del teléfono.
La dirección del puente tampoco va en el código: se pega en Resumen > Hoja de Google.

## Zonas (etapa 1 de LinkPoint, 2026-11-30)
- En Locales > Zona > Cambiar, cada persona escribe su comuna (o "cerca de mí", 1,5 km) y la app baja sus
  locales desde OpenStreetMap (Overpass, gratis, sin clave). Se busca la comuna como límite
  administrativo de nivel 8 dentro de Chile, con el nombre exacto de OSM ("Ñuñoa", "Estación Central");
  la app corrige tildes y mayúsculas con la lista `COMUNAS` de la Región Metropolitana.
- Las listas quedan en el teléfono en IndexedDB (base `linkpoint`, almacén `zonas`), no en
  `ventas-nfc-v1`: una comuna grande pesa más de 1 MB y llenaría el espacio donde viven las visitas.
  La zona en uso se recuerda en `linkpoint-zona`. Borrar estas dos cosas no borra visitas.
- Los identificadores son los mismos de siempre (`osm-n…`, `osm-w…`). Si una visita apunta a un local que
  el teléfono no tiene (otra comuna, otro teléfono), `indexar()` arma su ficha con lo que guardó la visita.
- Servidores en `OVERPASS` (`app.js`): se prueban en orden, con 90 s de espera cada uno. Una comuna
  grande tarda de 30 s a 2 min. Desde PowerShell `overpass-api.de` respondió 406; en el navegador anda.
- El puente no cambió: la búsqueda de Google sigue agregando "Santiago, Chile", pero usa las coordenadas
  del local, así que funciona en cualquier comuna de Santiago. Fuera de Santiago habría que revisarlo.

## Cómo conectar la hoja (una vez por cuenta)
1. Crear una hoja de Google nueva. Extensiones > Apps Script, pegar `apps-script/Codigo.gs`, guardar.
2. Recargar la hoja. Menú "Ventas NFC" > "Preparar hoja" (pide autorización la primera vez; repetir).
3. En Apps Script: Implementar > Nueva implementación > Aplicación web, ejecutar como "Yo", acceso
   "Cualquier usuario". Copiar la dirección que termina en `/exec`.
4. En la app: Resumen > Hoja de Google, pegar dirección y clave, Conectar.
Si se cambia `Codigo.gs`, hay que publicar una versión nueva en Implementar > Gestionar implementaciones.

## Principio de diseño
La app no vende; venden ciertos hábitos. Cada pantalla existe para forzar uno:
1. Llegar con el dato del local (nota y reseñas propias y de un competidor).
2. Demo en la mano del dueño y dejar la tarjeta funcionando al vender.
3. Volver: registrar cuándo y por quién preguntar.
4. Anotar el motivo de cada "no".
5. Evidencia antes/después: reseñas al vender y a las 2 o 3 semanas.
6. Enseñar al local a pedir reseñas (frase lista).

## Pantallas de la versión 1
| Pantalla | Qué hace |
|---|---|
| Hoy | A quién volver hoy y a qué hora |
| Ficha del local | Rubro, nota y reseñas propias y de un competidor, si tiene perfil |
| Resultado | Vendido / volver (cuándo, por quién preguntar) / no (motivo + encuesta de máx. 3 preguntas) |
| Guion | Discurso, objeciones y frase para que el local pida reseñas |
| Seguimiento | Reseñas antes y después; verificación de perfiles nuevos |
| Resumen | Números para el grupo y exportar a Excel |

## Quién edita y cómo trabajar (léelo antes de cambiar algo)
Desde el 2026-11-29 el primo edita con total libertad: decide él qué cambiar, sin pedirle permiso a
Bastián (decisión de Bastián). Usa Windows. Con quien sea que estés trabajando:
- Háblale en español de Chile, en simple, y explica cada concepto nuevo la primera vez que aparece.
- Propón antes de cambiar: qué cambiarías, por qué y qué podría romperse. Espera su OK.
- Cambios chicos, de a uno. Antes de empezar, `git pull` para traer lo que haya subido el otro.
- La lista de abajo no es una prohibición: cualquier cosa se puede cambiar si hace falta, pero con un
  plan que no deje huérfanos los datos que ya existen (por ejemplo, migrarlos).
- Prueba en local antes de publicar (ver "Cómo probar"). Antes de cada `git push`, resume en simple
  qué cambió y espera su OK: el push publica la app en el teléfono de inmediato.
- Si un cambio toca algo de la lista de abajo, dilo explícitamente antes de hacerlo.

## Lo que no se puede romper
Hay datos reales del primo en su teléfono y en la hoja. Estas piezas los sostienen:
1. **Las columnas de la hoja.** `COLS` en `apps-script/Codigo.gs` se lee por posición. Nunca reordenar ni
   renombrar columnas; una columna nueva va **al final** de `COLS` y con el mismo nombre en `guardarVisita`
   y `descargarCSV` de `app.js`.
2. **Las claves del navegador** `ventas-nfc-v1` y `ventas-nfc-cfg` en `app.js`. Si cambian, el teléfono
   "olvida" sus datos y la conexión con la hoja.
3. **Los identificadores de los locales** (`osm-n…`, `osm-w…`, `man-…`). Cada visita apunta a uno. Al
   regenerar `datos/locales.js`, un local que desapareció de OpenStreetMap deja sus visitas sin ficha.
4. **Las claves de familia** (`comida`, `cafe`, `rapida`…) y **las claves de los guiones**
   (`gancho:comida`, `sit:pocas`, `cierre`…). Los textos se pueden cambiar; las claves no, porque el
   código y la pestaña "Guiones" de la hoja las buscan por ese nombre.
5. **Nada de lo que trae Google se guarda** (ni en el teléfono ni en la hoja): lo prohíben sus condiciones.
6. **Ninguna clave en el código.** El repositorio es público.
7. **El puente no se actualiza con un push.** Un cambio en `Codigo.gs` solo vale cuando alguien lo pega
   en Apps Script y publica una versión nueva (la hoja es de Bastián y está compartida con el primo
   como editor; pasos en `COLABORAR.md`). Cambia primero el puente y después la app.
   "Desconectar" en la app borra la cola de lo no enviado: antes de cambiar de dirección del puente,
   confirmar que no queda nada por enviar.
8. **`LIMITE_MES` protege la tarjeta de Bastián.** Subirlo puede generar cobros: se conversa con él.

## Decisiones tomadas (con su porqué)
- **Un solo usuario, sin login.** La usa solo el primo; el grupo recibe los Excel.
- **Directo a webapp**, sin pasar por Google Forms: hay tiempo antes del verano.
- **Sheets como base de datos:** da los Excel y el respaldo sin trabajo extra.
- **Ficha con núcleo fijo + campos según el caso:** si cada local se registra distinto, los Excel no se comparan.
- **Guion personalizado por reglas** (rubro × situación × brecha con el competidor), con las cifras insertadas.
  No se usa IA para redactar: cuesta por uso y un guion distinto cada vez es más difícil de decir bien.
- **Categorías en dos niveles** (aprobado 2026-11-14). *Tipo exacto* (lo entrega Google u OpenStreetMap):
  solo para elegir competidor, dentista contra dentista; si no hay otro del mismo tipo cerca, no se compara.
  *Familia de guion*: comida para sentarse, café y dulces, comida rápida, salud, belleza, autos y bicis,
  servicios de barrio y clases, mascotas, tiendas (prioridad baja). Grupo "no visitar": bancos, colegios,
  hospitales, cadenas, bencineras.
- **OpenStreetMap como lista base** guardada en la hoja (gratis y se puede guardar). Google se usa solo
  para nota y reseñas en vivo. Abrir la app no gasta consultas.
- **Lo que trae la API de Google no se guarda** (sus condiciones solo permiten el identificador del local
  y, por 30 días, las coordenadas). Las reseñas del "antes" y "después" las escribe el primo a mano.
- **Situaciones:** sin perfil, pocas reseñas, nota baja, ya bien posicionado (baja prioridad).
- **Tras un "no": encuesta corta** ("es un proyecto de la universidad") y, a cambio, un **mini diagnóstico
  gratis** del local en Google. No se ofrecen reseñas de 5 estrellas: serían falsas y contradicen el producto.
- **Carril "sin perfil":** ayudar al dueño a iniciar su perfil (con la cuenta del dueño, sin tocar sus
  contraseñas), agendar la vuelta cuando esté verificado y vender ahí. Es secundario frente a locales con
  perfil y pocas reseñas.
- **No recomendar a los locales** dar descuentos por reseñas ni pedirlas solo a clientes contentos:
  Google lo prohíbe.

## Integración con Google Maps (etapa B, construida el 2026-11-14)
- Botón "Traer datos de Google" en la ficha. La app llama al puente (acción `google`) y el puente hace
  dos consultas a Places API: búsqueda por nombre (el local) y los 20 locales del mismo tipo más
  cercanos (400 m). Funciona contra Google real desde el 2026-11-29.
- **Competidor = un par, no el gigante** (decidido 2026-11-29: comparar un café de especialidad con
  Starbucks no convence a nadie). Se descartan cadenas (`CADENAS` en `Codigo.gs`) y se elige el vecino
  "un escalón arriba": el que tiene menos reseñas entre los que superan al local por al menos 30 % y
  como máximo 5 veces. Además se muestra la mediana del barrio. Si el local supera a todos, no hay
  competidor y el guion es el de "ya bien posicionado". "Pocas reseñas" también es relativo: menos de
  50, o menos que la mediana del barrio, o con un vecino parecido arriba. Umbrales sin validar en la calle.
- La clave de Google se pega desde el menú de la hoja "Ventas NFC > Clave de Google" y queda en las
  propiedades del script (`GOOGLE_KEY`). No va en el repo ni en el teléfono.
- Límite en dos capas: `LIMITE_MES` (900 por tipo de consulta) contado en el puente, y un tope diario
  en la consola de Google. Al llegar al límite el puente deja de consultar; no se cobra.
- Lo que trae Google vive solo en la memoria de la app mientras está abierta: sirve para el guion, la
  comparación y el diagnóstico, y no se guarda en el teléfono ni en la hoja (condiciones de Google).
  Lo que se guarda es lo que el primo escribe a mano en "Lo que ves hoy en Google Maps".
- Si Google no encuentra el local a menos de 250 m, la app avisa "posible sin perfil"; él lo confirma.

## Reglas del proyecto
- Costo cero. Cualquier servicio que pueda cobrar se avisa antes.
- Secretos (claves de API) nunca en el código ni en el repo: van en las propiedades del Apps Script o en `.env`.
- Commits chicos, en español, explicando el porqué.

## Cómo probar
1. En una terminal, dentro de la carpeta del proyecto: `python -m http.server 8123`
   (en el computador del primo Python no está instalado; Claude Code puede servirla con su vista previa).
2. Abrir `http://localhost:8123` en el navegador. Para verla como teléfono: F12 y el ícono de celular.
3. Control: aparece la pantalla "Hoy"; en "Locales" se ven locales reales de Manuel Montt y Providencia.
Los datos de prueba se borran desde Resumen > "Borrar datos de prueba".
Ojo: probar en local **sin conectar la hoja real**. Si se conecta, lo que se registre al probar queda en
la hoja de verdad, mezclado con las visitas reales.

Para cambiar de sector: editar las coordenadas en `datos/consulta-osm.txt`, volver a descargar y correr
`node herramientas/preparar-locales.js`.

## Cómo publicar
- Repositorio público en GitHub: `PipeSan2/linkpoint` (cuenta de Felipe; la carpeta local es
  `C:\Users\felip\ruta-notas`). Es público porque GitHub Pages gratis lo exige.
- La app se sirve con GitHub Pages desde la rama `main`: https://pipesan2.github.io/linkpoint/
- Publicar un cambio = commit + `git push origin main` (con el OK de Felipe). GitHub tarda uno o dos minutos en
  actualizar la página. En el teléfono puede hacer falta recargar para ver la versión nueva.
- Al cambiar `app.js`, `estilos.css`, `guiones.js` o `datos/locales.js`, subir el número `?v=` de ese
  archivo en `index.html`. Sin eso el teléfono puede seguir mostrando la copia antigua que tiene guardada.
- Instalable en iPhone: Safari > compartir > "Agregar a inicio". La app instalada tiene memoria propia,
  separada de Safari: la hoja se conecta dentro de la app ya instalada. Ícono: `herramientas/crear-icono.py`.
- Nunca subir claves, la dirección del puente ni planillas con datos reales (`.gitignore` ya excluye
  `.env`, `*.csv` y `*.xlsx`).
