// Puente entre la app LinkPoint (antes "Ventas NFC") y esta hoja de Google.
// Se pega en Extensiones > Apps Script de la hoja y se publica como "Aplicación web".
//
// Cómo funciona: la app envía cada visita una sola vez y aquí se agrega como una fila en "Visitas".
// Las pestañas Seguimiento, Rendición, Motivos y Casos se recalculan solas a partir de "Visitas".
// La clave que pide cada envío vive en las "propiedades del script" (un almacén privado de Google),
// nunca en este código, para que el archivo pueda estar en el repositorio sin exponer nada.
// Lo mismo la clave de Google Maps: se pega desde el menú "LinkPoint > Clave de Google". Es opcional:
// sin clave, la app funciona igual y la nota y las reseñas se anotan a mano.

// Se lee por posición: nunca reordenar ni renombrar. Una columna nueva va AL FINAL (y con el mismo nombre en app.js).
const COLS = ['id','fecha','local','familia','tipo','direccion','resultado','motivo','volverFecha','volverHora','quien','notaGoogle','resenas','perfil','nfc','cantidad','precio','formato','nota','localId','encuesta1','encuesta2','encuesta3','nfcNota',
  // LinkPoint (2026-11-30): quién registró y el sondeo
  'vendedor','equipo','comuna','trato','recibimiento','gente','antiguedad','horaTranquila','rasgos','version',
  'precioDispuesto', // 2026-11-30: cuánto pagaría el local por el producto ($)
  'minutos'];        // 2026-12-01: minutos en el local (cronómetro de la app; sin traslados)
const COLS_LOCAL = ['id','n','fam','tipo','tipoN','dir','lat','lon',
  'creador','equipo','comuna','fecha']; // 2026-11-30: quién agregó el local a mano
const COLS_RUTA = ['id','fecha','equipo','creador','zona','nombre','locales','estado'];
// Registro de horas (pestaña Plan de la app): todo lo que no es visita a un local. Meta: 30 h por persona a la semana.
const COLS_HORA = ['id','fecha','vendedor','equipo','actividad','minutos','nota'];
const ACTIVIDADES = [['venta','Venta en terreno',14],['produccion','Producción y armado',4],['personalizacion','Personalización y programación',3],
  ['instalacion','Instalación y entrega',3],['redes','Marketing y redes sociales',3],['postventa','Postventa y seguimiento',1],['reunion','Reunión, finanzas y registro',2]];
const TIEMPO_VISITA = {no: 8, volver: 15, perfil: 15, vendido: 25, control: 5}; // si la visita no trae minutos
const COLS_GUION = ['clave','para qué sirve','texto'];
const DIAS_CONTROL = 21;
// Google regala 1.000 consultas al mes de cada tipo. Este puente se detiene antes, para que nunca se cobre.
const LIMITE_MES = 900;
// Competidor: se busca un par "un escalón arriba", no el gigante de la cuadra. Comparar un café de barrio
// con una cadena no convence a nadie. Estos valores son un punto de partida; ajústalos con el uso real.
const CADENAS = /starbucks|juan valdez|dunkin|tim hortons|krispy|mcdonald|burger king|kfc|subway|domin[oó]|papa john|pizza hut|telepizza|little caesar|wendy|doggis|tarragona|castaño|cruz verde|salcobrand|ahumada|oxxo|ok market|spacio 1|pronto|unimarc|lider|jumbo|santa isabel|tottus/i;
const ESCALON_MIN = 1.3; // el competidor tiene al menos 30 % más reseñas que el local (y 10 más como mínimo)
const ESCALON_MAX = 5;   // y no más de 5 veces las del local (o 150, si el local tiene muy pocas)

/* ---------- menú dentro de la hoja ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('LinkPoint')
    .addItem('Preparar hoja', 'prepararHoja')
    .addItem('Recalcular pestañas', 'recalcular')
    .addItem('Ver clave', 'verClave')
    .addSeparator()
    .addItem('Clave de Google', 'claveGoogle')
    .addItem('Probar Google', 'probarGoogle')
    .addItem('Consultas de Google usadas', 'verConsultas')
    .addToUi();
}

/* ---------- Google Maps: clave y contador ---------- */
function claveGoogle() { // la clave se pega aquí y queda en las propiedades del script, no en el código
  const ui = SpreadsheetApp.getUi(), p = PropertiesService.getScriptProperties();
  const r = ui.prompt('Clave de Google', (p.getProperty('GOOGLE_KEY') ? 'Ya hay una clave guardada. Pega otra para reemplazarla' : 'Pega la clave de API de Google Cloud') + ', o deja vacío para cancelar.', ui.ButtonSet.OK_CANCEL);
  const k = r.getResponseText().trim();
  if (r.getSelectedButton() !== ui.Button.OK || !k) return;
  p.setProperty('GOOGLE_KEY', k);
  ui.alert('Clave guardada. Ahora usa "Probar Google".');
}

function probarGoogle() { // gasta 2 consultas reales: sirve de control de que la clave funciona
  const r = google_({nombre: 'Café', dir: 'Manuel Montt, Providencia', lat: null, lon: null});
  const ui = SpreadsheetApp.getUi();
  if (!r.ok) return ui.alert('No funcionó: ' + r.error + (r.detalle ? '\n\n' + r.detalle : ''));
  ui.alert('Funciona.\n\nLocal: ' + (r.local ? r.local.nombre + ' · nota ' + r.local.nota + ' · ' + r.local.resenas + ' reseñas' : 'no encontrado') +
    '\nCompetidor: ' + (r.rival ? r.rival.nombre + ' · ' + r.rival.resenas + ' reseñas' : 'ninguno') + '\n\nQuedan ' + r.quedan + ' consultas este mes.');
}

function verConsultas() {
  const c = usadas_();
  SpreadsheetApp.getUi().alert('Consultas a Google este mes (límite propio: ' + LIMITE_MES + ' de cada tipo)\n\nBúsqueda por nombre: ' + (c.texto || 0) + '\nLocales cercanos: ' + (c.cerca || 0));
}

function mes_() { // Google cuenta el mes según la hora de California
  return 'G_' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM');
}
function usadas_() { return JSON.parse(PropertiesService.getScriptProperties().getProperty(mes_()) || '{}'); }
function quedan_() { const c = usadas_(); return Math.max(0, LIMITE_MES - Math.max(c.texto || 0, c.cerca || 0)); }

function cupo_(tipo) { // anota la consulta ANTES de hacerla; si ya se llegó al límite, responde que no
  const candado = LockService.getScriptLock();
  candado.waitLock(10000);
  try {
    const c = usadas_();
    if ((c[tipo] || 0) >= LIMITE_MES) return false;
    c[tipo] = (c[tipo] || 0) + 1;
    PropertiesService.getScriptProperties().setProperty(mes_(), JSON.stringify(c));
    return true;
  } finally { candado.releaseLock(); }
}

function places_(metodo, campos, cuerpo, key) {
  const r = UrlFetchApp.fetch('https://places.googleapis.com/v1/places:' + metodo, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: {'X-Goog-Api-Key': key, 'X-Goog-FieldMask': campos}, payload: JSON.stringify(cuerpo)});
  if (r.getResponseCode() !== 200) throw new Error(r.getResponseCode() + ' ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText()).places || [];
}

function resumen_(p) { // solo lo que la app muestra; nada de esto se escribe en la hoja
  return {id: p.id, nombre: p.displayName ? p.displayName.text : '', nota: p.rating == null ? '' : p.rating, resenas: p.userRatingCount || 0, mapa: p.googleMapsUri || ''};
}

function metros_(a, b) {
  const x = (b.longitude - a.longitude) * Math.cos((a.latitude + b.latitude) / 2 * Math.PI / 180), y = b.latitude - a.latitude;
  return Math.sqrt(x * x + y * y) * 111320;
}

// De los vecinos del mismo tipo: el competidor "un escalón arriba", la mediana del barrio y si el local va primero.
function elegirPar_(p, cerca) {
  const mio = p.userRatingCount || 0;
  const pares = cerca.filter(function (x) {
    return x.id !== p.id && x.userRatingCount && !CADENAS.test(x.displayName ? x.displayName.text : '');
  });
  const bajo = mio + Math.max(10, mio * (ESCALON_MIN - 1)), alto = Math.max(mio * ESCALON_MAX, 150);
  const escalon = pares.filter(function (x) { return x.userRatingCount >= bajo && x.userRatingCount <= alto; })
    .sort(function (a, b) { return a.userRatingCount - b.userRatingCount; });
  const n = pares.map(function (x) { return x.userRatingCount; }).sort(function (a, b) { return a - b; });
  const mediana = n.length ? (n.length % 2 ? n[(n.length - 1) / 2] : Math.round((n[n.length / 2 - 1] + n[n.length / 2]) / 2)) : null;
  return {
    rival: escalon.length ? resumen_(escalon[0]) : null,
    barrio: n.length >= 3 ? {mediana: mediana, n: n.length} : null, // con menos de 3 locales no es un "típico"
    lider: n.length > 0 && n[n.length - 1] <= mio
  };
}

// Busca el local por nombre y, si lo encuentra, un competidor del mismo tipo a pocas cuadras.
function google_(d) {
  const key = PropertiesService.getScriptProperties().getProperty('GOOGLE_KEY');
  if (!key) return {ok: false, error: 'sin-clave'};
  const aqui = d.lat != null && d.lat !== '' && d.lon != null && d.lon !== '' ? {latitude: Number(d.lat), longitude: Number(d.lon)} : null;
  try {
    if (!cupo_('texto')) return {ok: false, error: 'limite', quedan: 0};
    const q = {textQuery: [d.nombre, d.dir, 'Santiago, Chile'].filter(String).join(', '), pageSize: 1, languageCode: 'es', regionCode: 'CL'};
    if (aqui) q.locationBias = {circle: {center: aqui, radius: 300}};
    const p = places_('searchText', 'places.id,places.displayName,places.rating,places.userRatingCount,places.primaryType,places.location,places.googleMapsUri', q, key)[0];
    // Google siempre intenta devolver algo: si lo que encontró está lejos, no es este local.
    if (!p || (aqui && p.location && metros_(aqui, p.location) > 250)) return {ok: true, local: null, rival: null, barrio: null, quedan: quedan_()};

    let par = {rival: null, barrio: null, lider: false};
    if (p.primaryType && p.location && cupo_('cerca')) {
      // Por cercanía y no por popularidad: así aparecen los vecinos de tamaño parecido. Google cobra por
      // consulta, no por resultado, así que pedir 20 cuesta lo mismo que pedir 1.
      const cerca = places_('searchNearby', 'places.id,places.displayName,places.rating,places.userRatingCount,places.googleMapsUri',
        {includedPrimaryTypes: [p.primaryType], maxResultCount: 20, rankPreference: 'DISTANCE', languageCode: 'es', regionCode: 'CL',
         locationRestriction: {circle: {center: p.location, radius: 400}}}, key);
      par = elegirPar_(p, cerca);
    }
    return {ok: true, local: resumen_(p), rival: par.rival, barrio: par.barrio, lider: par.lider, quedan: quedan_()};
  } catch (err) { return {ok: false, error: 'google', detalle: String(err.message || err)}; }
}

// Locales de Google alrededor de un punto (botón "Buscar en Google cerca" de la app). Rellena lo que falta en
// OpenStreetMap. Una consulta = hasta 20 locales, los más cercanos. Cuenta en la misma bolsa 'cerca' (900 al
// mes, bajo las 1.000 gratis): al llegar al límite deja de consultar y no se cobra nada.
// Nada de esto se escribe en la hoja (condiciones de Google): vive solo en la pantalla de la app.
const TIPOS_GOOGLE = {
  comida: ['restaurant', 'bar', 'pub'],
  cafe: ['cafe', 'coffee_shop', 'bakery', 'ice_cream_shop'],
  rapida: ['fast_food_restaurant', 'meal_takeaway', 'pizza_restaurant', 'hamburger_restaurant', 'sandwich_shop'],
  salud: ['dentist', 'doctor', 'physiotherapist'],
  belleza: ['beauty_salon', 'hair_salon', 'hair_care', 'barber_shop', 'nail_salon', 'spa'],
  autos: ['car_repair', 'car_wash', 'bicycle_store', 'auto_parts_store'],
  servicios: ['laundry', 'gym', 'locksmith', 'travel_agency'],
  mascotas: ['veterinary_care', 'pet_store'],
  tiendas: ['clothing_store', 'convenience_store', 'grocery_store', 'hardware_store', 'florist', 'book_store', 'shoe_store',
    'jewelry_store', 'furniture_store', 'electronics_store', 'liquor_store', 'gift_shop', 'store']
};
function familiaGoogle_(tipo) {
  for (const f in TIPOS_GOOGLE) if (TIPOS_GOOGLE[f].indexOf(tipo) >= 0) return f;
  return 'tiendas';
}
function cercaGoogle_(d) {
  const key = PropertiesService.getScriptProperties().getProperty('GOOGLE_KEY');
  if (!key) return {ok: false, error: 'sin-clave'};
  const lat = Number(d.lat), lon = Number(d.lon);
  if (!d.lat || !d.lon || isNaN(lat) || isNaN(lon)) return {ok: false, error: 'ubicacion'};
  const tipos = d.familia && TIPOS_GOOGLE[d.familia] ? TIPOS_GOOGLE[d.familia]
    : Object.keys(TIPOS_GOOGLE).reduce(function (a, f) { return a.concat(TIPOS_GOOGLE[f]); }, []);
  if (!cupo_('cerca')) return {ok: false, error: 'limite', quedan: 0};
  try {
    const ps = places_('searchNearby',
      'places.id,places.displayName,places.shortFormattedAddress,places.location,places.primaryType,places.primaryTypeDisplayName,places.rating,places.userRatingCount,places.googleMapsUri,places.businessStatus',
      {includedTypes: tipos, maxResultCount: 20, rankPreference: 'DISTANCE', languageCode: 'es', regionCode: 'CL',
       locationRestriction: {circle: {center: {latitude: lat, longitude: lon}, radius: Math.min(Math.max(Number(d.radio) || 500, 100), 1500)}}}, key);
    const lugares = ps.filter(function (p) {
      return p.businessStatus !== 'CLOSED_PERMANENTLY' && !CADENAS.test(p.displayName ? p.displayName.text : '');
    }).map(function (p) {
      return {id: p.id, nombre: p.displayName ? p.displayName.text : '', dir: p.shortFormattedAddress || '',
        lat: p.location ? p.location.latitude : null, lon: p.location ? p.location.longitude : null,
        tipoN: p.primaryTypeDisplayName ? p.primaryTypeDisplayName.text : '', fam: familiaGoogle_(p.primaryType),
        nota: p.rating == null ? '' : p.rating, resenas: p.userRatingCount || 0, mapa: p.googleMapsUri || ''};
    });
    return {ok: true, lugares: lugares, quedan: quedan_()};
  } catch (err) { return {ok: false, error: 'google', detalle: String(err.message || err).slice(0, 300)}; }
}

function prepararHoja() {
  encabezados_(hoja_('Visitas', COLS), COLS); // si la versión nueva trae columnas extra, las agrega al final
  hoja_('Locales agregados', COLS_LOCAL);
  hoja_('Guiones', COLS_GUION);
  hoja_('Rutas', COLS_RUTA);
  hoja_('Horas', COLS_HORA);
  ['Sondeo', 'Resumen horas', 'Seguimiento', 'Rendición', 'Motivos', 'Casos', 'Encuesta'].forEach(function (n) { hoja_(n); });
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('CLAVE')) p.setProperty('CLAVE', Utilities.getUuid().replace(/-/g, '').slice(0, 16));
  recalcular();
  try { verClave(); } catch (e) { /* desde el editor de Apps Script no hay ventana: la clave se ve con el menú */ }
}

function verClave() {
  const c = PropertiesService.getScriptProperties().getProperty('CLAVE');
  SpreadsheetApp.getUi().alert(c ? 'Clave para conectar la app:\n\n' + c + '\n\nNo la compartas ni la pegues en el código.' : 'Primero usa "Preparar hoja".');
}

/* ---------- lo que llama la app ---------- */
function doGet() { // solo para comprobar en el navegador que la publicación quedó activa
  return ContentService.createTextOutput('LinkPoint: conexión activa.');
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ok: false, error: 'formato'}); }
  const clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
  if (!clave || d.clave !== clave) return json_({ok: false, error: 'clave'});

  if (d.accion === 'ping') return json_({ok: true});
  if (d.accion === 'google') return json_(google_(d));
  if (d.accion === 'cerca') return json_(cercaGoogle_(d));
  if (d.accion === 'todo') return json_({ok: true, google: {activo: !!PropertiesService.getScriptProperties().getProperty('GOOGLE_KEY'), quedan: quedan_()}, visitas: leer_('Visitas', COLS), locales: leer_('Locales agregados', COLS_LOCAL),
    rutas: leer_('Rutas', COLS_RUTA), horas: leer_('Horas', COLS_HORA),
    guiones: leer_('Guiones', COLS_GUION).map(function (g) { return {clave: g.clave, texto: g.texto}; })});
  if (d.accion === 'guiones') { // agrega solo los textos que la pestaña aún no tiene; lo ya editado aquí no se toca
    const g = hoja_('Guiones', COLS_GUION);
    const hay = {}; leer_('Guiones', COLS_GUION).forEach(function (x) { hay[x.clave] = 1; });
    const nuevos = (d.lista || []).filter(function (f) { return !hay[f[0]]; });
    if (nuevos.length) g.getRange(g.getLastRow() + 1, 1, nuevos.length, 3).setValues(nuevos.map(function (f) { return [texto_(f[0]), texto_(f[1]), texto_(f[2])]; }));
    return json_({ok: true});
  }

  const candado = LockService.getScriptLock(); // evita que dos envíos simultáneos se pisen
  candado.waitLock(20000);
  try {
    if (d.accion === 'visita') { agregar_('Visitas', COLS, d.dato); recalcular(); }
    else if (d.accion === 'local') agregar_('Locales agregados', COLS_LOCAL, d.dato);
    else if (d.accion === 'ruta') reemplazar_('Rutas', COLS_RUTA, d.dato);
    else if (d.accion === 'hora') { agregar_('Horas', COLS_HORA, d.dato); recalcular(); }
    else return json_({ok: false, error: 'accion'});
  } finally { candado.releaseLock(); }
  return json_({ok: true});
}

/* ---------- ayudas ---------- */
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function hoja_(nombre, encabezados) {
  const ss = SpreadsheetApp.getActive();
  let h = ss.getSheetByName(nombre);
  if (!h) h = ss.insertSheet(nombre);
  if (encabezados && h.getLastRow() === 0) {
    if (h.getMaxColumns() < encabezados.length) h.insertColumnsAfter(h.getMaxColumns(), encabezados.length - h.getMaxColumns());
    // Todo como texto: así Google no convierte fechas ni números por su cuenta y vuelve tal cual a la app.
    h.getRange(1, 1, h.getMaxRows(), encabezados.length).setNumberFormat('@');
    h.appendRow(encabezados);
    h.setFrozenRows(1);
    h.getRange(1, 1, 1, encabezados.length).setFontWeight('bold');
  }
  return h;
}

function encabezados_(h, cols) { // deja la primera fila igual a la lista de columnas actual
  const actual = h.getRange(1, 1, 1, Math.max(h.getLastColumn(), 1)).getDisplayValues()[0].join('|');
  if (actual === cols.join('|')) return;
  if (h.getMaxColumns() < cols.length) h.insertColumnsAfter(h.getMaxColumns(), cols.length - h.getMaxColumns());
  h.getRange(1, 1, h.getMaxRows(), cols.length).setNumberFormat('@');
  h.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
}

function texto_(v) { // un texto que parte con = + - @ se guardaría como fórmula; el apóstrofo lo deja como texto
  const s = v == null ? '' : String(v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function agregar_(nombre, cols, dato) {
  const h = hoja_(nombre, cols), id = String(dato.id), n = h.getLastRow();
  encabezados_(h, cols); // si el puente trae columnas nuevas, aparecen al final antes de escribir la fila
  if (n > 1) { // si la app reintenta un envío, no se duplica la fila
    const ids = h.getRange(2, 1, n - 1, 1).getDisplayValues();
    for (let i = 0; i < ids.length; i++) if (ids[i][0] === id) return;
  }
  h.appendRow(cols.map(function (c) { return texto_(dato[c]); }));
}

function reemplazar_(nombre, cols, dato) { // como agregar_, pero si el id ya existe reemplaza esa fila (ej. una ruta que se cierra)
  const h = hoja_(nombre, cols), id = String(dato.id), n = h.getLastRow(), fila = cols.map(function (c) { return texto_(dato[c]); });
  if (n > 1) {
    const ids = h.getRange(2, 1, n - 1, 1).getDisplayValues();
    for (let i = 0; i < ids.length; i++) if (ids[i][0] === id) { h.getRange(i + 2, 1, 1, cols.length).setValues([fila]); return; }
  }
  h.appendRow(fila);
}

function leer_(nombre, cols) {
  const h = SpreadsheetApp.getActive().getSheetByName(nombre);
  if (!h || h.getLastRow() < 2) return [];
  // una hoja antigua puede tener menos columnas que la lista actual: lo que falta vuelve vacío
  const ancho = Math.min(cols.length, h.getMaxColumns());
  return h.getRange(2, 1, h.getLastRow() - 1, ancho).getDisplayValues().map(function (f) {
    const o = {}; cols.forEach(function (c, i) { o[c] = i < ancho ? f[i] : ''; }); return o;
  });
}

function escribir_(nombre, filas) {
  const h = hoja_(nombre);
  h.clearContents();
  h.getRange(1, 1, filas.length, filas[0].length).setValues(filas);
  h.getRange(1, 1, 1, filas[0].length).setFontWeight('bold');
  h.setFrozenRows(1);
}

function lunes_(fecha) { // lunes de la semana de una fecha 'AAAA-MM-DD'
  const p = fecha.slice(0, 10).split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}
function sumarDias_(fecha, n) {
  const p = fecha.slice(0, 10).split('-'), d = new Date(+p[0], +p[1] - 1, +p[2] + n);
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

/* ---------- pestañas calculadas ---------- */
function recalcular() {
  const V = leer_('Visitas', COLS).sort(function (a, b) { return (a.fecha + a.id).localeCompare(b.fecha + b.id); });
  const porLocal = {};
  V.forEach(function (v) {
    const x = porLocal[v.localId] || (porLocal[v.localId] = {});
    if (v.resultado === 'control') x.control = v;
    else { x.ult = v; if (v.resultado === 'vendido') { x.venta = v; x.control = null; } }
  });

  // Seguimiento: a quién volver y qué controles de reseñas faltan
  const seg = [];
  Object.keys(porLocal).forEach(function (id) {
    const x = porLocal[id], u = x.ult; if (!u) return;
    if ((u.resultado === 'volver' || u.resultado === 'perfil') && u.volverFecha)
      seg.push([u.volverFecha, u.volverHora, u.resultado === 'perfil' ? 'Perfil en trámite' : 'Volver', u.local, u.direccion, u.familia, u.quien, u.nota]);
    if (u.resultado === 'vendido' && !x.control)
      seg.push([sumarDias_(x.venta.fecha, DIAS_CONTROL), '', 'Contar reseñas', u.local, u.direccion, u.familia, '', 'Tenía ' + x.venta.resenas + ' al vender']);
  });
  seg.sort(function (a, b) { return (a[0] + a[1]).localeCompare(b[0] + b[1]); });
  escribir_('Seguimiento', [['Día', 'Hora', 'Qué hacer', 'Local', 'Dirección', 'Familia', 'Preguntar por', 'Nota']].concat(seg));

  // Rendición: resumen por semana para el grupo
  const sem = {}, tot = {v: 0, l: {}, ve: 0, u: 0, i: 0};
  V.forEach(function (v) {
    if (v.resultado === 'control') return;
    const k = lunes_(v.fecha), s = sem[k] || (sem[k] = {v: 0, l: {}, ve: 0, u: 0, i: 0});
    [s, tot].forEach(function (a) {
      a.v++; a.l[v.localId] = 1;
      if (v.resultado === 'vendido') { a.ve++; a.u += Number(v.cantidad) || 0; a.i += Number(v.precio) || 0; }
    });
  });
  const ren = Object.keys(sem).sort().map(function (k) { const s = sem[k]; return [k, s.v, Object.keys(s.l).length, s.ve, s.u, s.i]; });
  ren.push(['Total', tot.v, Object.keys(tot.l).length, tot.ve, tot.u, tot.i]);
  escribir_('Rendición', [['Semana (lunes)', 'Visitas', 'Locales distintos', 'Ventas', 'Unidades', 'Ingresos ($)']].concat(ren));

  // Motivos del no, por familia
  const mot = {};
  V.forEach(function (v) { if (v.resultado === 'no' && v.motivo) { const k = v.motivo + '|' + v.familia; mot[k] = (mot[k] || 0) + 1; } });
  const mm = Object.keys(mot).map(function (k) { const p = k.split('|'); return [p[0], p[1], mot[k]]; }).sort(function (a, b) { return b[2] - a[2]; });
  escribir_('Motivos', [['Motivo', 'Familia', 'Veces']].concat(mm));

  // Encuesta: qué respondieron los que dijeron que no
  const p1 = {}, p2 = {}, abiertas = [];
  V.forEach(function (v) {
    if (v.encuesta1) p1[v.encuesta1] = (p1[v.encuesta1] || 0) + 1;
    if (v.encuesta2) p2[v.encuesta2] = (p2[v.encuesta2] || 0) + 1;
    if (v.encuesta3) abiertas.push(['3. ¿Qué tendría que pasar para que le sirviera?', v.encuesta3, v.local + ' (' + v.familia + ')']);
  });
  const contar = function (titulo, o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).map(function (k) { return [titulo, k, o[k]]; }); };
  escribir_('Encuesta', [['Pregunta', 'Respuesta', 'Veces o local']]
    .concat(contar('1. ¿Cómo llegan hoy sus clientes nuevos?', p1), contar('2. ¿Ha pedido reseñas alguna vez?', p2), abiertas));

  // Sondeo (LinkPoint): recibimiento y trato por familia, tipo, comuna, antigüedad, rasgos, integrante,
  // equipo y hora. "% receptivo" = recibió el producto con 4 o 5. Es lo mismo que muestra la app en Resumen.
  const S = V.filter(function (v) { return v.resultado !== 'control'; });
  const anios = function (v) { const a = Number(v.antiguedad); return v.antiguedad === '' || isNaN(a) ? 'Sin dato' : a < 2 ? 'Menos de 2 años' : a < 5 ? '2 a 4 años' : a < 10 ? '5 a 9 años' : '10 años o más'; };
  // sin hora (ej. registros externos con solo la fecha) no se cuenta en ningún bloque
  const bloque = function (v) { const t = String(v.fecha).slice(11, 13), h = Number(t); return !t || isNaN(h) ? '' : h < 12 ? 'Mañana (9 a 12)' : h < 15 ? 'Mediodía (12 a 15)' : h < 18 ? 'Tarde (15 a 18)' : 'Noche (después de las 18)'; };
  const GENTE = ['Vacío', 'Poca gente', 'Media', 'Lleno'];
  const filasSondeo = [['Agrupado por', 'Grupo', 'Visitas', '% receptivo', 'Recibimiento (1-5)', 'Trato (1-5)', 'Ventas', 'Gente (1 vacío - 4 lleno)', 'Pagaría (promedio $)', 'Pagaría (mediana $)', 'Respuestas de precio']];
  const mediana = function (a) { const s = a.slice().sort(function (x, y) { return x - y; }), m = Math.floor(s.length / 2); return !s.length ? '' : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const grupos = [['Familia', function (v) { return [v.familia]; }], ['Tipo exacto', function (v) { return [v.tipo]; }],
    ['Comuna', function (v) { return [v.comuna || 'Sin comuna']; }], ['Años del local', function (v) { return [anios(v)]; }],
    ['Cómo es el local', function (v) { return String(v.rasgos || '').split(', ').filter(String); }],
    ['Integrante', function (v) { return [v.vendedor || 'Sin nombre']; }], ['Equipo', function (v) { return [v.equipo || 'Sin equipo']; }],
    ['Hora de la visita', function (v) { return [bloque(v)]; }]];
  const r1 = function (x) { return x === '' ? '' : Math.round(x * 10) / 10; };
  grupos.forEach(function (gr) {
    const g = {};
    S.forEach(function (v) {
      gr[1](v).forEach(function (k) {
        if (!k) return;
        const x = g[k] || (g[k] = {n: 0, rec: [], tra: [], gen: [], ven: 0, pre: []});
        x.n++;
        if (Number(v.precioDispuesto) > 0) x.pre.push(Number(v.precioDispuesto));
        if (Number(v.recibimiento)) x.rec.push(Number(v.recibimiento));
        if (Number(v.trato)) x.tra.push(Number(v.trato));
        if (GENTE.indexOf(v.gente) >= 0) x.gen.push(GENTE.indexOf(v.gente) + 1);
        if (v.resultado === 'vendido') x.ven++;
      });
    });
    const prom = function (a) { return a.length ? a.reduce(function (s, y) { return s + y; }, 0) / a.length : ''; };
    Object.keys(g).sort(function (a, b) { return g[b].n - g[a].n; }).forEach(function (k) {
      const x = g[k];
      filasSondeo.push([gr[0], k, x.n, x.rec.length ? Math.round(x.rec.filter(function (r) { return r >= 4; }).length / x.rec.length * 100) + '%' : '',
        r1(prom(x.rec)), r1(prom(x.tra)), x.ven, r1(prom(x.gen)),
        x.pre.length ? Math.round(prom(x.pre)) : '', x.pre.length ? Math.round(mediana(x.pre)) : '', x.pre.length]);
    });
  });
  const vend = {};
  S.forEach(function (v) { if (v.resultado === 'vendido') { const k = (v.formato || '–') + ' · ' + (v.version || '–'); vend[k] = (vend[k] || 0) + (Number(v.cantidad) || 1); } });
  Object.keys(vend).forEach(function (k) { filasSondeo.push(['Vendido (formato · versión)', k, '', '', '', '', vend[k], '', '', '', '']); });
  escribir_('Sondeo', filasSondeo);

  // Resumen horas: por semana e integrante, cada actividad contra la meta de 30 h. Venta en terreno sale de
  // los minutos de cada visita (o el estimado si no los trae); lo demás, del registro de la pestaña Horas.
  // Los registros externos (ext-) no traen tiempo y no se cuentan.
  const hs = {};
  const sumar = function (sem, quien, act, min) {
    if (!quien) return;
    const k = sem + '|' + quien, x = hs[k] || (hs[k] = {});
    x[act] = (x[act] || 0) + min;
  };
  V.forEach(function (v) {
    if (String(v.id).indexOf('ext-') === 0 || !v.fecha) return;
    sumar(lunes_(v.fecha), v.vendedor, 'venta', Number(v.minutos) || TIEMPO_VISITA[v.resultado] || 10);
  });
  leer_('Horas', COLS_HORA).forEach(function (h) { if (h.fecha) sumar(lunes_(h.fecha), h.vendedor, h.actividad, Number(h.minutos) || 0); });
  const filasHoras = Object.keys(hs).sort().reverse().map(function (k) {
    const p = k.split('|'), x = hs[k];
    const tot = ACTIVIDADES.reduce(function (a, ac) { return a + (x[ac[0]] || 0); }, 0);
    return [p[0], p[1]].concat(ACTIVIDADES.map(function (ac) { return Math.round((x[ac[0]] || 0) / 6) / 10; }), [Math.round(tot / 6) / 10, 30, Math.round(tot / 60 / 30 * 100) + '%']);
  });
  escribir_('Resumen horas', [['Semana (lunes)', 'Integrante'].concat(ACTIVIDADES.map(function (ac) { return ac[1] + ' (meta ' + ac[2] + ' h)'; }), ['Total horas', 'Meta', '% de la meta'])].concat(filasHoras));

  // Casos: reseñas antes y después de cada venta
  const casos = [];
  Object.keys(porLocal).forEach(function (id) {
    const x = porLocal[id]; if (!x.venta) return;
    const a = Number(x.venta.resenas), d = x.control ? Number(x.control.resenas) : '';
    casos.push([x.venta.local, x.venta.familia, x.venta.fecha.slice(0, 10), a, x.control ? x.control.fecha.slice(0, 10) : 'pendiente', d, d === '' ? '' : d - a]);
  });
  escribir_('Casos', [['Local', 'Familia', 'Fecha de venta', 'Reseñas antes', 'Fecha de control', 'Reseñas después', 'Diferencia']].concat(casos));
}
