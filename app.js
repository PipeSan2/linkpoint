// LinkPoint (antes "Ventas NFC"): lista real de locales por comuna, ficha y registro de visitas.
// Idea central: cada visita se guarda UNA vez como una fila (igual que irá a la hoja de Google);
// todo lo demás (estado del local, pendientes de hoy, resumen) se calcula a partir de esas filas.
(function () {
'use strict';

const FAM = {comida:'Comida para sentarse', cafe:'Café y dulces', rapida:'Comida rápida', salud:'Salud', belleza:'Belleza',
  autos:'Autos y bicis', servicios:'Servicios y clases', mascotas:'Mascotas', tiendas:'Tiendas', novisitar:'No visitar'};
const EST = {vendido:['Vendido','c-ok'], volver:['Volver','c-warn'], no:['Dijo que no','c-bad'], perfil:['Perfil en trámite','c-brand']};
const MOTIVOS = ['Muy caro','No usa Google','Ya tiene algo parecido','No decide aquí','Sin tiempo','No le interesa','Otro'];
const DIAS_CONTROL = 21; // a las 3 semanas de vender se vuelve a contar las reseñas
const SITS = {'pocas': 'Pocas reseñas', 'pocas-sin-rival': 'Pocas reseñas, sin competidor anotado', 'notabaja': 'Nota baja', 'sinperfil': 'No aparece en Google', 'bien': 'Ya bien posicionado', 'nfc': 'Ya tiene NFC', 'sin-datos': 'Sin datos todavía'};
const ENC1 = ['No respondió', 'Pasan por fuera', 'Recomendación', 'Redes sociales', 'Google Maps', 'Otro'];
const ENC2 = ['No respondió', 'Nunca', 'A veces, de palabra', 'Sí, con algún sistema'];
// Sondeo de LinkPoint (grupo de 8): lo que se registra en cada visita además del resultado.
const RASGOS = ['Tiene mesas', 'Atiende en mesón o caja', 'Sala de espera o recepción', 'Clientes de paso', 'Clientes frecuentes', 'Usa redes sociales', 'Atiende el dueño'];
const HORAS = ['Mañana (9 a 12)', 'Mediodía (12 a 15)', 'Tarde (15 a 18)', 'Noche (después de las 18)'];
const GENTE = ['Vacío', 'Poca gente', 'Media', 'Lleno']; // en ese orden: 1 = más tranquilo
const ESCALA = {trato: ['Mal', 'Frío', 'Normal', 'Amable', 'Muy amable'], recibimiento: ['Lo rechazó', 'Poco interés', 'Neutro', 'Interesado', 'Muy interesado']};
// El producto: dos formatos y dos versiones (definidos por el grupo el 2026-11-30)
const FORMATOS = ['Tarjeta con soporte', 'Tarjeta sola (pequeña)'];
const VERSIONES = ['Predeterminada (solo reseñas Google)', 'Personalizada'];
// sin hora (ej. registros externos con solo la fecha) no se cuenta en ningún bloque
const bloqueHora = f => { const t = String(f).slice(11, 13), h = +t; return !t || isNaN(h) ? '' : h < 12 ? HORAS[0] : h < 15 ? HORAS[1] : h < 18 ? HORAS[2] : HORAS[3]; };
// Quién usa este teléfono: va en cada visita para saber quién registró qué. Se guarda aparte de las visitas.
/* ---------- tiempo de trabajo (Plan) ----------
   Meta: 30 h por persona a la semana, unas 6 h diarias de lunes a viernes. Los traslados no cuentan.
   La distribución por actividad es la que propuso el líder del grupo (2026-12-01). */
const ACTIVIDADES = [['venta', 'Venta en terreno', 14], ['produccion', 'Producción y armado', 4], ['personalizacion', 'Personalización y programación de chips', 3],
  ['instalacion', 'Instalación, entrega y explicación', 3], ['redes', 'Marketing y redes sociales', 3], ['postventa', 'Postventa y seguimiento', 1], ['reunion', 'Reunión, finanzas y registro de horas', 2]];
const ACT = Object.fromEntries(ACTIVIDADES.map(a => [a[0], a]));
const META_SEMANA = 30, META_DIA = 6, DIAS = 5;
// Minutos estimados de cada resultado de visita, cuando no hay cronómetro real (sin traslados)
const TIEMPO_VISITA = {no: 8, volver: 15, perfil: 15, vendido: 25, control: 5};
// Supuestos del pronóstico: los de terreno salen del sondeo del 30/11; el resto son estimaciones a calibrar.
const SUPUESTOS_BASE = {minNo: 8, minInteres: 15, minSeguimiento: 10, minCierre: 25, interes: 39, conversion: 35, personalizada: 54, unidadesVenta: 1.3,
  minArmado: 12, minProgramar: 3, minDiseno: 30, minInstalar: 20, demoraImpresion: 3, topeImpresion: 40, precio: 15000, integrantes: 8, semanas: 6};
let SUP = (() => { try { return Object.assign({}, SUPUESTOS_BASE, JSON.parse(localStorage.getItem('linkpoint-supuestos') || '{}')); } catch (e) { return Object.assign({}, SUPUESTOS_BASE); } })();
const minutosVisita = v => +v.minutos > 0 ? +v.minutos : (TIEMPO_VISITA[v.resultado] || 10);
// Pronóstico por persona y semana: las 14 h de venta alcanzan para V visitas, donde cada visita pesa su
// propio tiempo más, en promedio, el seguimiento de los interesados y el cierre de los que compran.
function pronostico(s, conv) {
  const i = s.interes / 100, c = conv / 100, venta = ACT.venta[2] * 60;
  const porVisita = (1 - i) * s.minNo + i * s.minInteres + i * s.minSeguimiento + i * c * s.minCierre;
  const visitas = venta / porVisita, interesados = visitas * i, ventas = interesados * c, unidades = ventas * s.unidadesVenta, personalizadas = ventas * s.personalizada / 100;
  return {visitas, interesados, ventas, unidades, personalizadas, ingresos: ventas * s.precio,
    minProduccion: unidades * s.minArmado, minPersonalizacion: personalizadas * s.minDiseno + unidades * s.minProgramar, minInstalacion: ventas * s.minInstalar};
}
const CLAVE_YO = 'linkpoint-yo';
let YO = (() => { try { return Object.assign({nombre: '', equipo: '', comuna: ''}, JSON.parse(localStorage.getItem(CLAVE_YO) || '{}')); } catch (e) { return {nombre: '', equipo: '', comuna: ''}; } })();

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const hoy = () => iso(new Date());
const masDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const fechaCorta = s => { const p = String(s).slice(0, 10).split('-'); return p[2] + '/' + p[1]; };
const diasEntre = (a, b) => Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / 864e5);
const chip = p => `<span class="chip ${p[1]}">${p[0]}</span>`;
// Inicial del local sobre un color propio de su familia: ayuda a distinguir rubros de un vistazo
const TONO = {comida: 18, cafe: 38, rapida: 2, salud: 200, belleza: 320, autos: 225, servicios: 265, mascotas: 150, tiendas: 180, novisitar: 210};
const avatar = l => `<span class="av" style="--h:${TONO[l.fam] ?? 190}" aria-hidden="true">${esc((l.n.match(/[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]/) || ['·'])[0].toUpperCase())}</span>`;
function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 3000); }
function metros(a, b) { // distancia aproximada, suficiente para ordenar locales de un barrio
  const x = (b.lon - a.lon) * Math.cos((a.lat + b.lat) / 2 * Math.PI / 180), y = b.lat - a.lat;
  return Math.sqrt(x * x + y * y) * 111320;
}

/* ---------- guardado ----------
   Primero en el teléfono, después en la hoja. Cada registro se guarda de inmediato en el navegador
   y queda en una cola de "por enviar"; la cola se vacía sola hacia la hoja de Google cuando hay señal.
   Así nada se pierde si en la calle no hay internet.
   La dirección del puente y la clave se guardan solo en este navegador, nunca en el código. */
const CLAVE = 'ventas-nfc-v1', CLAVE_CFG = 'ventas-nfc-cfg';
const Store = {
  datos: {visitas: [], locales: [], pend: [], guiones: [], rutas: [], horas: []},
  cfg: null, ocupado: false, error: false,
  cargar() {
    try {
      const t = localStorage.getItem(CLAVE); if (t) this.datos = Object.assign({visitas: [], locales: [], pend: [], guiones: [], rutas: [], horas: []}, JSON.parse(t));
      const c = localStorage.getItem(CLAVE_CFG); if (c) this.cfg = JSON.parse(c);
    } catch (e) { this.falla = true; }
  },
  guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(this.datos)); } catch (e) { this.falla = true; toast('No se pudo guardar en este navegador.'); } },
  guardarCfg() { try { this.cfg ? localStorage.setItem(CLAVE_CFG, JSON.stringify(this.cfg)) : localStorage.removeItem(CLAVE_CFG); } catch (e) {} },
  agregarVisita(v) { this.datos.visitas.push(v); if (this.cfg) this.datos.pend.push({accion: 'visita', dato: v}); this.guardar(); indexar(); this.sincronizar(); },
  agregarLocal(l) { this.datos.locales.push(l); if (this.cfg) this.datos.pend.push({accion: 'local', dato: l}); this.guardar(); indexar(); this.sincronizar(); },
  agregarHora(h) { this.datos.horas.push(h); if (this.cfg) this.datos.pend.push({accion: 'hora', dato: h}); this.guardar(); this.sincronizar(); },
  guardarRuta(r) { // una ruta se crea y después cambia de estado (cerrada): se reemplaza por id
    const i = this.datos.rutas.findIndex(x => x.id === r.id);
    if (i >= 0) this.datos.rutas[i] = r; else this.datos.rutas.push(r);
    if (this.cfg) this.datos.pend.push({accion: 'ruta', dato: r}); this.guardar(); indexar(); this.sincronizar();
  },
  borrarTodo() { this.datos = {visitas: [], locales: [], pend: [], guiones: this.datos.guiones, rutas: [], horas: []}; this.guardar(); indexar(); },

  async llamar(cuerpo, cfg) {
    cfg = cfg || this.cfg;
    // Sin cabeceras especiales a propósito: así el navegador lo trata como envío simple y Google lo acepta.
    const r = await fetch(cfg.url, {method: 'POST', body: JSON.stringify(Object.assign({clave: cfg.clave}, cuerpo))});
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'error');
    return j;
  },
  async sincronizar() { // envía la cola en orden; si falla, queda para el próximo intento
    if (!this.cfg || this.ocupado) return;
    this.ocupado = true;
    try {
      while (this.datos.pend.length) {
        try { await this.llamar(this.datos.pend[0]); }
        catch (e) { if (e.message !== 'accion') throw e; } // un puente antiguo no conoce esta acción (ej. rutas): se salta para no trabar las visitas
        this.datos.pend.shift(); this.guardar(); aviso();
      }
      this.error = false;
    } catch (e) { this.error = true; }
    this.ocupado = false; aviso();
  },
  async bajar() { // trae lo que hay en la hoja y conserva lo local que aún no se envía
    const j = await this.llamar({accion: 'todo'});
    const une = (remotos, locales, accion) => {
      const enCola = new Set(this.datos.pend.filter(p => p.accion === accion).map(p => String(p.dato.id)));
      const ids = new Set(remotos.map(x => String(x.id)));
      return remotos.concat(locales.filter(x => enCola.has(String(x.id)) && !ids.has(String(x.id))));
    };
    this.datos.visitas = une(j.visitas, this.datos.visitas, 'visita').sort((a, b) => (a.fecha + a.id).localeCompare(b.fecha + b.id));
    this.datos.locales = une(j.locales.map(l => Object.assign(l, {lat: l.lat === '' ? null : +l.lat, lon: l.lon === '' ? null : +l.lon, manual: true, zona: l.comuna || undefined})), this.datos.locales, 'local');
    if (j.rutas) { // las rutas se editan: lo que aún está en la cola manda sobre lo que dice la hoja
      const r = {}; j.rutas.forEach(x => r[x.id] = x);
      this.datos.pend.filter(p => p.accion === 'ruta').forEach(p => r[p.dato.id] = p.dato);
      this.datos.rutas = Object.values(r);
    }
    if (j.horas) this.datos.horas = une(j.horas, this.datos.horas, 'hora'); // registro de horas de todo el grupo
    if (j.guiones) { this.datos.guiones = j.guiones; cargarGuiones(); } // lo editado en la pestaña "Guiones" manda
    if (j.google) GINFO = j.google; // si la hoja tiene clave de Google y cuántas consultas quedan este mes
    this.guardar(); indexar();
  },
  async enviarGuiones() { // deja los textos base en la pestaña "Guiones" si está vacía; un puente antiguo lo ignora
    try { await this.llamar({accion: 'guiones', lista: window.GUIONES_BASE || []}); } catch (e) {}
  },
  async conectar(url, clave) {
    await this.llamar({accion: 'ping'}, {url, clave}); // si la dirección o la clave están mal, falla aquí
    this.cfg = {url, clave}; this.guardarCfg();
    await this.enviarGuiones();
    // lo registrado en modo prueba también sube a la hoja
    this.datos.pend = this.datos.locales.map(l => ({accion: 'local', dato: l})).concat(this.datos.visitas.map(v => ({accion: 'visita', dato: v})), (this.datos.rutas || []).map(r => ({accion: 'ruta', dato: r})), (this.datos.horas || []).map(h => ({accion: 'hora', dato: h})));
    this.guardar();
    await this.sincronizar(); if (!this.error) await this.bajar();
  },
  desconectar() { this.cfg = null; this.datos.pend = []; this.error = false; this.guardarCfg(); this.guardar(); }
};

/* ---------- zonas: de qué comuna son los locales que se ven ----------
   La app ya no está amarrada a Providencia y Ñuñoa. Cada persona elige su comuna (o "cerca de mí") y la
   app baja sus locales desde OpenStreetMap, que es gratis y sí permite guardarlos. Quedan en este teléfono
   (IndexedDB, una memoria del navegador con más espacio que la de las visitas) para usarlos sin señal.
   La lista original (datos/locales.js) se sigue cargando siempre: así ningún local ya visitado pierde su ficha. */
const ZONA_ORIGINAL = 'Providencia y Ñuñoa (lista original)', CLAVE_ZONA = 'linkpoint-zona';
const COMUNAS = ['Alhué', 'Buin', 'Calera de Tango', 'Cerrillos', 'Cerro Navia', 'Colina', 'Conchalí', 'Curacaví', 'El Bosque', 'El Monte',
  'Estación Central', 'Huechuraba', 'Independencia', 'Isla de Maipo', 'La Cisterna', 'La Florida', 'La Granja', 'La Pintana', 'La Reina',
  'Lampa', 'Las Condes', 'Lo Barnechea', 'Lo Espejo', 'Lo Prado', 'Macul', 'Maipú', 'María Pinto', 'Melipilla', 'Ñuñoa', 'Padre Hurtado',
  'Paine', 'Pedro Aguirre Cerda', 'Peñaflor', 'Peñalolén', 'Pirque', 'Providencia', 'Pudahuel', 'Puente Alto', 'Quilicura', 'Quinta Normal',
  'Recoleta', 'Renca', 'San Bernardo', 'San Joaquín', 'San José de Maipo', 'San Miguel', 'San Pedro', 'San Ramón', 'Santiago', 'Talagante',
  'Tiltil', 'Vitacura'];
// Servidores públicos de OpenStreetMap: si uno está ocupado o no contesta en 90 segundos, se prueba el siguiente.
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
let ZONAS = {};      // nombre -> {nombre, fecha, locales}
let ZONA = (() => { try { return localStorage.getItem(CLAVE_ZONA) || ZONA_ORIGINAL; } catch (e) { return ZONA_ORIGINAL; } })();
const sinTildes = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const IDB = {
  abrir() { return this.p || (this.p = new Promise((ok, mal) => {
    const r = indexedDB.open('linkpoint', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('zonas', {keyPath: 'nombre'});
    r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
  })); },
  async hacer(modo, fn) { const db = await this.abrir(); return new Promise((ok, mal) => {
    const t = db.transaction('zonas', modo), r = fn(t.objectStore('zonas'));
    t.oncomplete = () => ok(r && r.result); t.onerror = () => mal(t.error);
  }); },
  todas() { return this.hacer('readonly', s => s.getAll()); },
  guardar(z) { return this.hacer('readwrite', s => s.put(z)); },
  borrar(n) { return this.hacer('readwrite', s => s.delete(n)); }
};
function elegirZona(nombre) { ZONA = nombre; try { localStorage.setItem(CLAVE_ZONA, nombre); } catch (e) {} S.fam = 'todas'; S.q = ''; S.limite = 40; indexar(); }
const localesZona = () => ZONA !== ZONA_ORIGINAL && ZONAS[ZONA] ? ZONAS[ZONA].locales : (window.LOCALES_BASE || []);
async function bajarZona(nombre, donde, antes) {
  const q = CLASIF.consulta(donde, antes);
  for (const url of OVERPASS) {
    const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 90000);
    try {
      const r = await fetch(url, {method: 'POST', body: 'data=' + encodeURIComponent(q), headers: {'Content-Type': 'application/x-www-form-urlencoded'}, signal: corte.signal});
      if (!r.ok) continue;
      const j = await r.json();
      if (j.remark && /error|timed out/i.test(j.remark) && !(j.elements || []).length) continue; // el servidor se rindió a medias
      return CLASIF.convertir(j.elements || [], nombre);
    } catch (e) { /* se prueba el siguiente servidor */ } finally { clearTimeout(reloj); }
  }
  throw new Error('red');
}
async function guardarZona(nombre, locales) {
  const z = {nombre, fecha: hoy(), locales};
  ZONAS[nombre] = z;
  try { await IDB.guardar(z); } catch (e) { toast('No se pudo guardar en el teléfono: se usará solo mientras la app esté abierta.'); }
  elegirZona(nombre);
}
/* ---------- Overture Maps: los negocios que faltan en OpenStreetMap ----------
   OpenStreetMap trae pocos negocios chicos en Chile. Overture Maps (datos abiertos de Meta, Microsoft y
   otros; licencias CDLA-Permissive-2.0, Apache-2.0 y CC0, que sí permiten guardarlos) trae muchos más,
   sobre todo los que tienen página en Facebook o Instagram. Están precargados por comuna en
   datos/overture/<comuna>.json (se regeneran con herramientas/overture/). Al bajar una comuna se juntan
   las dos fuentes y se quita lo repetido. Overture no trae nota ni reseñas: eso se sigue anotando a mano. */
const slugComuna = c => sinTildes(c).replace(/[^a-z0-9]+/g, '-');
const TIPO_OVT = {restaurant: 'Restaurante', fast_food_restaurant: 'Comida rápida', coffee_shop: 'Cafetería', cafe: 'Café', bakery: 'Panadería', pizza_restaurant: 'Pizzería',
  sushi_restaurant: 'Sushi', bar: 'Bar', pub: 'Pub', peruvian_restaurant: 'Restaurante peruano', sandwich_shop: 'Sandwichería', ice_cream_shop: 'Heladería', chinese_restaurant: 'Restaurante chino',
  seafood_restaurant: 'Pescados y mariscos', burger_restaurant: 'Hamburguesería', chicken_restaurant: 'Pollería', italian_restaurant: 'Restaurante italiano', japanese_restaurant: 'Restaurante japonés',
  food_truck_stand: 'Carro de comida', cupcake_shop: 'Pastelería', dessert_shop: 'Postres', candy_store: 'Dulcería', chocolatier: 'Chocolatería', delicatessen: 'Delicatessen', chilean_restaurant: 'Comida chilena',
  mexican_restaurant: 'Comida mexicana', vegetarian_restaurant: 'Restaurante vegetariano', steakhouse: 'Parrilla', barbecue_restaurant: 'Parrilla', food_delivery_service: 'Comida a domicilio',
  beauty_salon: 'Salón de belleza', barber: 'Barbería', spa: 'Spa', hair_salon: 'Peluquería', tattoo_and_piercing: 'Tatuajes y piercing', nail_salon: 'Salón de uñas', laser_hair_removal: 'Depilación láser',
  personal_or_beauty_service: 'Estética', beauty_supply_store: 'Insumos de belleza', hair_supply_store: 'Insumos de peluquería', cosmetics_and_fragrance_store: 'Cosméticos y perfumes',
  veterinarian: 'Veterinaria', animal_or_pet_service: 'Servicios para mascotas', pet_groomer: 'Peluquería canina', pet_store: 'Tienda de mascotas',
  dental_clinic: 'Clínica dental', general_dentistry: 'Dentista', cosmetic_dentistry: 'Estética dental', orthodontics: 'Ortodoncia', doctors_office: 'Consulta médica', physical_therapy: 'Kinesiología',
  laboratory_testing: 'Laboratorio', counseling: 'Psicología', psychology: 'Psicología', naturopathic_medicine: 'Medicina natural', vision_or_eye_care_clinic: 'Oftalmología', chiropractic: 'Quiropráctica',
  plastic_and_reconstructive_surgery: 'Cirugía estética', eyewear_store: 'Óptica',
  auto_parts_store: 'Repuestos', auto_dealer: 'Venta de autos', used_auto_dealer: 'Autos usados', motorcycle_dealer: 'Motos', bike_store: 'Bicicletas', bike_repair_maintenance: 'Taller de bicicletas',
  automotive_repair: 'Taller mecánico', car_wash: 'Lavado de autos', tire_shop: 'Neumáticos',
  grocery_store: 'Almacén', pharmacy: 'Farmacia', building_supply_store: 'Materiales de construcción', clothing_store: 'Ropa', hardware_store: 'Ferretería', furniture_store: 'Muebles',
  liquor_store: 'Botillería', convenience_store: 'Minimarket', bookstore: 'Librería', shoe_store: 'Zapatería', flowers_and_gifts_store: 'Florería y regalos', electronics_store: 'Electrónica',
  butcher_shop: 'Carnicería', nursery_and_gardening_store: 'Vivero', womens_clothing_store: 'Ropa de mujer', home_goods_store: 'Artículos para el hogar', mobile_phone_store: 'Celulares',
  sporting_goods_store: 'Deportes', jewelry_store: 'Joyería', arts_crafts_and_hobby_store: 'Manualidades', fabric_store: 'Telas', produce_store: 'Verdulería', toy_store: 'Juguetería',
  health_food_store: 'Alimentos saludables', fashion_accessories_store: 'Accesorios', mens_clothing_store: 'Ropa de hombre', computer_store: 'Computación', childrens_clothing_store: 'Ropa de niños',
  fashion_and_apparel_store: 'Moda', musical_instrument_store: 'Instrumentos musicales', food_and_beverage_store: 'Alimentos', video_game_store: 'Videojuegos', sportswear_store: 'Ropa deportiva',
  office_supply_store: 'Librería y oficina', costume_store: 'Disfraces', fashion_boutique: 'Boutique', lingerie_store: 'Lencería', lighting_store: 'Iluminación', fishmonger: 'Pescadería', shopping: 'Tienda',
  printing_service: 'Imprenta', professional_service: 'Servicio profesional', party_and_event_planning: 'Eventos', advertising_agency: 'Publicidad', courier_and_delivery_service: 'Envíos',
  attorney_or_law_firm: 'Abogados', laundromat: 'Lavandería', coworking_space: 'Cowork', notary_public: 'Notaría', it_service_and_computer_repair: 'Servicio técnico', home_service: 'Servicios del hogar',
  rental_service: 'Arriendo', shipping_center: 'Envíos', key_and_locksmith: 'Cerrajería', music_production: 'Estudio de música', event_technology_service: 'Eventos',
  gym: 'Gimnasio', sport_or_fitness_facility: 'Centro deportivo', martial_arts_club: 'Artes marciales', dance_studio: 'Academia de baile', yoga_studio: 'Yoga', pilates_studio: 'Pilates',
  language_school: 'Instituto de idiomas', driving_school: 'Escuela de conductores', art_school: 'Escuela de arte', music_school: 'Escuela de música', specialty_school: 'Academia'};
async function localesOverture(comuna) { // [] si no hay archivo para esa comuna o no hay señal
  try {
    const r = await fetch('datos/overture/' + slugComuna(comuna) + '.json?v=2026-11-18');
    if (!r.ok) return [];
    const j = await r.json();
    return (j.locales || []).map(([id, n, lat, lon, tipo, fam, dir]) => ({id: 'ovt-' + id, n, lat: +lat, lon: +lon, dir: dir || '', tipo, tipoN: TIPO_OVT[tipo] || FAM[fam] || 'Negocio', fam, zona: comuna, fuente: 'overture'}));
  } catch (e) { return []; }
}
function juntar(osm, ovt) { // agrega de Overture solo lo que OpenStreetMap no tiene (nombre parecido a menos de 60 m)
  const celda = (lat, lon) => Math.round(lat * 1000) + ':' + Math.round(lon * 1000), grilla = {};
  osm.forEach(l => { if (l.lat == null) return; const k = celda(l.lat, l.lon); (grilla[k] = grilla[k] || []).push(l); });
  const nuevos = ovt.filter(o => {
    const no = normal(o.n), la = Math.round(o.lat * 1000), lo = Math.round(o.lon * 1000);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const l of grilla[(la + a) + ':' + (lo + b)] || []) {
      const nl = normal(l.n); if (nl && no && (nl.includes(no) || no.includes(nl)) && metros(l, o) < 60) return false;
    }
    return true;
  });
  return osm.concat(nuevos).sort((a, b) => a.n.localeCompare(b.n, 'es'));
}
function bajarComuna() {
  const escrito = (S.b.comuna || '').trim(); if (!escrito) return toast('Escribe la comuna.');
  // Se busca con el nombre exacto que usa OpenStreetMap ("Ñuñoa", no "nunoa")
  const nombre = (COMUNAS.find(c => sinTildes(c) === sinTildes(escrito)) || escrito).replace(/["\\]/g, '');
  S.cargandoZona = true; render();
  const osm = bajarZona(nombre, '(area.a)', `area["ISO3166-1"="CL"]["admin_level"="2"]->.cl;rel["boundary"="administrative"]["admin_level"="8"]["name"="${nombre}"](area.cl);map_to_area->.a;`).catch(() => null);
  Promise.all([osm, localesOverture(nombre)])
    .then(async ([l, ovt]) => {
      if (!l && !ovt.length) return toast('No se pudo bajar la lista. Revisa la señal e inténtalo de nuevo en un rato.');
      const todos = juntar(l || [], ovt);
      if (!todos.length) return toast(`No encontré locales en "${nombre}". Revisa que esté bien escrita la comuna.`);
      await guardarZona(nombre, todos); S.zonas = false; S.b = {}; S.tab = 'locales';
      toast(todos.length + ' locales de ' + nombre + ' guardados' + (ovt.length ? ' (' + (todos.length - (l || []).length) + ' de Overture)' : '') + (l ? '.' : '. OpenStreetMap no respondió: inténtalo de nuevo más tarde para sumarlo.'));
    })
    .finally(() => { S.cargandoZona = false; render(); });
}
function bajarCerca() {
  if (!navigator.geolocation) return toast('Este navegador no entrega ubicación. Elige una comuna.');
  S.cargandoZona = true; render(); toast('Buscando tu ubicación…');
  navigator.geolocation.getCurrentPosition(p => {
    const lat = +p.coords.latitude.toFixed(5), lon = +p.coords.longitude.toFixed(5), nombre = 'Cerca de mí (' + fechaCorta(hoy()) + ')';
    S.pos = {lat, lon};
    bajarZona(nombre, `(around:1500,${lat},${lon})`)
      .then(async l => {
        if (!l.length) return toast('No encontré locales a 1,5 km de aquí.');
        await guardarZona(nombre, l); S.zonas = false; S.tab = 'locales'; toast(l.length + ' locales cercanos guardados en el teléfono.');
      })
      .catch(() => toast('No se pudo bajar la lista. Revisa la señal e inténtalo de nuevo en un rato.'))
      .finally(() => { S.cargandoZona = false; render(); });
  }, () => { S.cargandoZona = false; render(); toast('No se pudo obtener la ubicación. Revisa el permiso o elige una comuna.'); }, {enableHighAccuracy: true, timeout: 10000});
}

/* ---------- Google Maps en vivo ----------
   Lo que trae Google vive solo en esta variable mientras la app está abierta: no se guarda en el
   teléfono ni en la hoja (sus condiciones no lo permiten). Lo que queda guardado es lo que se escribe a mano. */
const GOOGLE = {};   // por id de local: 'cargando' o {local, rival}
let GINFO = null;    // {activo, quedan}
const vacio = v => v === '' || v == null;
function mezcla(l) { // los datos para el guion y la comparación: primero lo escrito a mano, si no, lo de Google
  const b = S.b, g = GOOGLE[l.id], gl = g && g.local, c = rivalDe(l);
  return {nfc: b.nfc, perfil: b.perfil,
    nota: vacio(b.nota) && gl ? gl.nota : b.nota, resenas: vacio(b.resenas) && gl ? gl.resenas : b.resenas,
    rival: g && g.rival ? {n: g.rival.nombre, resenas: g.rival.resenas} : c ? {n: c.n, resenas: IDX[c.id].resenas} : null,
    barrio: g && g.barrio || null, lider: !!(g && g.lider), rivalArriba: !!(g && g.rival)};
}
const barra = (nombre, n, max, clase) => `<div class="bar"><div><div>${esc(nombre)}</div><div class="track"><div class="fill ${clase || ''}" style="width:${n / max * 100}%"></div></div></div><b>${n}</b></div>`;
function compHTML(l, m, sinDatos) { // el local, su vecino un escalón arriba y lo típico de estas cuadras
  const c = m.rival, mio = +m.resenas, med = m.barrio ? m.barrio.mediana : 0, max = Math.max(mio, c ? c.resenas : 0, med, 1);
  return barra(l.n, mio, max) + (c ? barra(c.n, c.resenas, max, 'rival') : '') +
    (m.barrio ? barra(`Lo típico en estas cuadras (${m.barrio.n} locales)`, med, max, 'barrio') : '') +
    (m.lider ? '<p class="sub">Tiene más reseñas que todos los locales parecidos de estas cuadras.</p>' : !c && !m.barrio ? `<p class="sub">${sinDatos}</p>` : '');
}
function googleHTML(l) {
  if (!Store.cfg) return '';
  // Hoja sin clave de Google (costo cero): no se ofrece el botón, se anota a mano mirando Google Maps
  if (GINFO && GINFO.activo === false) return '<p class="sub">Esta hoja trabaja sin clave de Google: toca "Abrir en Google Maps" y anota arriba la nota y las reseñas.</p>';
  const g = GOOGLE[l.id], est = r => `<span class="rating">★ ${esc(vacio(r.nota) ? '–' : r.nota)} (${esc(r.resenas)})</span>`;
  let h = `<div class="card"><div class="row between"><div class="label">En vivo</div><span class="gm">Google Maps</span></div>`;
  if (g === 'cargando') h += '<p class="sub">Consultando a Google…</p>';
  else if (g) {
    h += g.local ? `<div class="row between"><strong>${esc(g.local.nombre)}</strong>${est(g.local)}</div>${g.local.mapa ? `<a href="${esc(g.local.mapa)}" target="_blank" rel="noopener">Verlo en Google Maps</a>` : ''}`
      : '<p>Google no encontró este local cerca de aquí. Puede que no tenga perfil o que figure con otro nombre: revísalo con "Abrir en Google Maps" y, si no aparece, márcalo arriba.</p>';
    if (g.rival) h += `<div class="row between"><span class="sub">Vecino parecido, un escalón más arriba: ${esc(g.rival.nombre)}</span>${est(g.rival)}</div>`;
    else if (g.local && g.lider) h += '<p class="sub">Tiene más reseñas que todos los locales del mismo tipo de estas cuadras (sin contar cadenas).</p>';
    else if (g.local) h += '<p class="sub">No hay un vecino de tamaño parecido con más reseñas a pocas cuadras.</p>';
    if (g.barrio) h += `<p class="sub">Lo típico en estas cuadras: ${g.barrio.mediana} reseñas (mediana de ${g.barrio.n} locales del mismo tipo, sin cadenas).</p>`;
    if (g.local) h += '<p class="sub">Estos datos no se guardan. Si vendes, copia la nota y las reseñas en los campos de arriba: son el "antes".</p>';
  }
  if (g !== 'cargando') h += `<button class="btn block ${g ? '' : 'primary'}" data-google="1">${g ? 'Consultar de nuevo' : 'Traer datos de Google'}</button>`;
  if (GINFO && GINFO.quedan != null) h += `<p class="sub">Quedan ${GINFO.quedan} consultas este mes.</p>`;
  return h + '</div>';
}
function pedirGoogle() {
  const id = S.localId, l = LOC[id];
  GOOGLE[id] = 'cargando'; render();
  Store.llamar({accion: 'google', nombre: l.n, dir: l.dir || '', lat: l.lat, lon: l.lon})
    .then(j => { GOOGLE[id] = {local: j.local, rival: j.rival, barrio: j.barrio, lider: j.lider}; GINFO = {activo: true, quedan: j.quedan}; })
    .catch(e => { delete GOOGLE[id];
      toast({limite: 'Se acabaron las consultas de este mes. Usa "Abrir en Google Maps".', 'sin-clave': 'Esta hoja no tiene clave de Google. Usa "Abrir en Google Maps" y anota a mano.',
        accion: 'El puente de la hoja está antiguo: hay que actualizarlo.', google: 'Google rechazó la consulta. Usa "Abrir en Google Maps".'}[e.message] || 'Sin conexión. Usa "Abrir en Google Maps".'); })
    .finally(() => { if (S.localId === id) render(); });
}

/* ---------- Google cerca: rellenar lo que falta en OpenStreetMap ----------
   Trae hasta 20 locales de Google alrededor de donde estás (1 consulta de las 900 gratis del mes).
   Lo que trae Google vive solo en GCERCA mientras la app está abierta (sus condiciones no permiten guardarlo).
   Para hacer el sondeo de uno que no está en la lista, se agrega a mano: el nombre lo escribes tú, como lo ves
   en el letrero, y lo único de Google que se guarda es su identificador (permitido). */
// el botón solo aparece si la hoja está conectada y tiene clave de Google (si no, no haría nada)
const googleOk = () => !!Store.cfg && !(GINFO && GINFO.activo === false);
let GCERCA = null;   // {lugares, pos, cuando}
let GMATCH = {};     // id de local de la lista -> lugar de Google (para mostrar reseñas en vivo y filtrar)
const POCAS = {todas: ['Todas', Infinity], p50: ['Menos de 50 reseñas', 50], p20: ['Menos de 20', 20], p0: ['Sin reseñas', 1]};
const normal = t => sinTildes(String(t || '')).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function emparejar() { // un lugar de Google = un local de la lista si el nombre se parece y está a menos de 80 m
  GMATCH = {};
  if (!GCERCA) return;
  const cand = Object.values(LOC).filter(l => l.lat != null && metros(GCERCA.pos, l) < 2500);
  GCERCA.lugares.forEach(g => {
    g.localId = null;
    const ng = normal(g.nombre);
    const l = LOC['gpl-' + g.id] || cand.find(l => { const nl = normal(l.n); return nl && ng && (nl.includes(ng) || ng.includes(nl)) && metros(l, g) < 80; });
    if (l) { g.localId = l.id; GMATCH[l.id] = g; }
  });
}
function buscarGoogle() {
  if (!Store.cfg) return toast('Primero conecta la hoja de Google en Resumen.');
  if (!navigator.geolocation) return toast('Este navegador no entrega ubicación.');
  S.gBuscando = true; render(); toast('Buscando tu ubicación…');
  navigator.geolocation.getCurrentPosition(p => {
    const pos = {lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6)}; S.pos = pos;
    Store.llamar({accion: 'cerca', lat: pos.lat, lon: pos.lon, radio: S.gRadio, familia: S.gFam === 'todas' ? '' : S.gFam})
      .then(j => { GCERCA = {lugares: j.lugares || [], pos, cuando: new Date()}; GINFO = {activo: true, quedan: j.quedan}; emparejar(); toast((j.lugares || []).length + ' locales de Google cerca de ti.'); })
      .catch(e => toast({limite: 'Se acabaron las consultas gratis de este mes. Sigue con la lista y agregando a mano.', 'sin-clave': 'La hoja todavía no tiene clave de Google.',
        accion: 'El puente de la hoja está antiguo: hay que actualizarlo.', ubicacion: 'No llegó tu ubicación.', google: 'Google rechazó la consulta.'}[e.message] || 'Sin conexión. Inténtalo de nuevo.'))
      .finally(() => { S.gBuscando = false; render(); });
  }, () => { S.gBuscando = false; render(); toast('No se pudo obtener la ubicación. Revisa el permiso.'); }, {enableHighAccuracy: true, timeout: 10000});
}
function vGoogle() {
  const sinClave = GINFO && GINFO.activo === false;
  const fams = [['todas', 'Todos los rubros']].concat(Object.entries(FAM).filter(([k]) => k !== 'novisitar'));
  let h = `<button class="back" data-cerrar-google="1">‹ Volver</button><h1>Google cerca</h1>
  <p class="sub">Muestra los locales que Google conoce alrededor tuyo, para encontrar los que faltan en la lista. Cada búsqueda trae hasta 20 y gasta 1 consulta de las gratis del mes${GINFO && GINFO.quedan != null ? ` (quedan <b>${GINFO.quedan}</b>)` : ''}. Al llegar al límite se detiene sola: no se cobra nada.</p>`;
  if (!Store.cfg) return h + '<p class="sub">Primero conecta la hoja de Google en Resumen.</p>';
  if (sinClave) return h + '<div class="card"><p>Tu hoja todavía no tiene clave de Google. Mientras tanto, sigue con la lista y agrega a mano los que falten.</p></div>';
  h += `<div class="card"><div class="row"><label class="f">Rubro<select id="g-fam">${fams.map(([k, t]) => `<option value="${k}" ${k === S.gFam ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f">Alrededor<select id="g-radio">${[[300, '300 m'], [500, '500 m'], [1000, '1 km']].map(([v, t]) => `<option value="${v}" ${v === S.gRadio ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <button class="btn primary block" data-buscar-google="1" ${S.gBuscando ? 'disabled' : ''}>${S.gBuscando ? 'Buscando…' : 'Buscar donde estoy'}</button>
    <p class="sub">Tip: elige un rubro para que los 20 resultados sean de ese tipo.</p></div>`;
  if (!GCERCA) return h;
  const lim = POCAS[S.gPocas][1];
  let L = GCERCA.lugares.map(g => Object.assign(g, {_d: metros(GCERCA.pos, g)})).filter(g => g.resenas < lim);
  L.sort(S.gOrden === 'resenas' ? (a, b) => a.resenas - b.resenas || a._d - b._d : (a, b) => a._d - b._d);
  h += `<div class="opts">${Object.entries(POCAS).map(([k, [t]]) => `<button class="opt" aria-pressed="${S.gPocas === k}" data-gpocas="${k}">${t}</button>`).join('')}</div>
    <div class="opts"><button class="opt" aria-pressed="${S.gOrden !== 'resenas'}" data-gorden="cerca">Más cerca primero</button><button class="opt" aria-pressed="${S.gOrden === 'resenas'}" data-gorden="resenas">Menos reseñas primero</button></div>
    <p class="sub">${L.length} de ${GCERCA.lugares.length} locales. <span class="gm">Google Maps</span></p>`;
  h += L.map(g => { const l = g.localId && LOC[g.localId], i = l && IDX[l.id];
    return `<div class="item"><div class="row between"><strong>${esc(g.nombre)}</strong><span class="dist">${g._d < 1000 ? Math.round(g._d / 10) * 10 + ' m' : (g._d / 1000).toFixed(1) + ' km'}</span></div>
      <div class="sub">${esc(g.tipoN)}${g.dir ? ' · ' + esc(g.dir) : ''}</div>
      <div class="row"><span class="rating">★ ${esc(g.nota === '' ? '–' : g.nota)} (${g.resenas})</span>${g.resenas < 50 ? chip([g.resenas ? 'Pocas reseñas' : 'Sin reseñas', 'c-brand']) : ''}${i && i.ult ? chip(EST[i.ult.resultado]) : l ? chip(['En la lista', 'c-idle']) : chip(['No está en la lista', 'c-warn'])}</div>
      <div class="row">${l ? `<button class="btn small primary" data-abrir="${l.id}">Abrir ficha y sondeo</button>` : `<button class="btn small primary" data-desde-google="${esc(g.id)}">Agregar y hacer sondeo</button>`}${g.mapa ? `<a class="btn small ghost" href="${esc(g.mapa)}" target="_blank" rel="noopener">Ver en Maps</a>` : ''}</div></div>`; }).join('');
  return h + '<p class="sub">Estos datos de Google no se guardan: se ven solo mientras la app está abierta.</p>';
}

function aviso() { // franja de arriba: dice dónde están guardados los datos
  const e = $('#aviso'), n = Store.datos.pend.length;
  if (!Store.cfg) { e.className = 'demo'; e.textContent = 'Modo prueba: lo que registres se guarda solo en este navegador. Conecta la hoja de Google en Resumen.'; }
  else if (n) { e.className = 'demo'; e.textContent = n + (n === 1 ? ' registro por enviar' : ' registros por enviar') + ' a la hoja. ' + (Store.error ? 'No hubo conexión; se reintenta solo.' : 'Enviando…'); }
  else { e.className = 'demo ok'; e.textContent = 'Conectada: todo está guardado en la hoja de Google.'; }
}

/* ---------- guiones ----------
   El guion de un local = gancho de su familia + lo que dicen sus números (situación) + cierre.
   Los textos base vienen de guiones.js; lo editado en la pestaña "Guiones" de la hoja los reemplaza. */
let G = {};
function cargarGuiones() {
  G = {};
  (window.GUIONES_BASE || []).forEach(g => G[g[0]] = g[2]);
  (Store.datos.guiones || []).forEach(g => { if (g.clave && g.texto) G[g.clave] = g.texto; });
}
function txt(clave, vals) { // texto con los {datos} del local reemplazados y destacados
  return esc(G[clave] || '').replace(/\{(\w+)\}/g, (m, k) => vals && vals[k] != null && vals[k] !== '' ? '<b>' + esc(vals[k]) + '</b>' : m);
}
function situacion(b, tieneRival) {
  if (b.nfc) return 'nfc';
  if (b.perfil === 'no') return 'sinperfil';
  if (b.resenas === '' || b.resenas == null) return 'sin-datos';
  if (b.nota !== '' && b.nota != null && +b.nota < 4.2) return 'notabaja';
  if (b.lider) return 'bien'; // ya supera a sus vecinos parecidos: el discurso es mantenerse arriba
  // "Pocas" es relativo al barrio: 360 reseñas son pocas si el vecino parecido tiene 700.
  if (+b.resenas < 50 || b.rivalArriba || (b.barrio && +b.resenas < b.barrio.mediana)) return tieneRival ? 'pocas' : 'pocas-sin-rival';
  return 'bien';
}
function guionHTML(fam, sit, vals) {
  vals = Object.assign({momento: G['momento:' + fam] || 'al despedir al cliente'}, vals);
  const cierre = sit === 'sinperfil' ? 'cierre:sinperfil' : sit === 'nfc' ? 'cierre:nfc' : sit === 'bien' ? '' : 'cierre';
  return ['gancho:' + fam, 'sit:' + sit, cierre].map(c => c && G[c] ? `<p>${txt(c, vals)}</p>` : '').join('');
}

/* ---------- índice: estado de cada local calculado desde las visitas ---------- */
let LOC = {}, TODOS = [], IDX = {};
function indexar() {
  // TODOS = lo que se ve en la lista (la zona elegida + los agregados a mano).
  // LOC = todos los locales conocidos, de cualquier zona, para que cada visita encuentre su ficha.
  TODOS = localesZona().concat(Store.datos.locales);
  LOC = {};
  (window.LOCALES_BASE || []).forEach(l => LOC[l.id] = l);
  Object.values(ZONAS).forEach(z => z.locales.forEach(l => LOC[l.id] = l));
  TODOS.forEach(l => LOC[l.id] = l);
  // Una visita de un local que este teléfono no tiene (otra comuna, otro teléfono): se arma su ficha con lo
  // que la visita misma guardó, para que no quede huérfana.
  for (const v of Store.datos.visitas) if (!LOC[v.localId]) LOC[v.localId] = {id: v.localId, n: v.local, fam: Object.keys(FAM).find(k => FAM[k] === v.familia) || 'tiendas',
    tipo: String(v.tipo || '').toLowerCase(), tipoN: v.tipo || '', dir: v.direccion || '', lat: null, lon: null};
  IDX = {};
  for (const v of Store.datos.visitas) {
    const x = IDX[v.localId] || (IDX[v.localId] = {vis: []});
    x.vis.push(v);
    if (v.resultado === 'control') x.control = v;
    else { x.ult = v; if (v.resultado === 'vendido') { x.venta = v; x.control = null; } }
    if (v.resenas !== '' && v.resenas != null) { x.resenas = +v.resenas; x.nota = v.notaGoogle; }
    if (v.perfil) x.perfil = v.perfil;
    x.nfc = v.nfc === 'sí'; if (v.nfcNota) x.nfcNota = v.nfcNota;
    // lo que es del local (no de la visita) se arrastra a la próxima visita
    if (v.antiguedad) x.antiguedad = v.antiguedad; if (v.horaTranquila) x.horaTranquila = v.horaTranquila; if (v.rasgos) x.rasgos = v.rasgos;
    if (v.motivo) x.motivos = (x.motivos || []).concat(v.motivo);
  }
  // en qué ruta abierta está cada local (para no mandar a dos equipos al mismo)
  RUTA_DE = {};
  (Store.datos.rutas || []).filter(r => r.estado !== 'cerrada').forEach(r => idsRuta(r).forEach(id => RUTA_DE[id] = r));
}
let RUTA_DE = {};
const idsRuta = r => String(r.locales || '').split(' ').filter(Boolean);

const S = {tab: 'hoy', localId: null, paso: null, agregando: false, diag: false, b: {}, fam: 'todas', q: '', pos: null, limite: 40, borrar: false, gf: 'comida', gs: 'pocas',
  editYo: false, rutaId: null, ver: 'grupo', rN: 0, rFam: 'todas', rFoco: true,
  google: false, gBuscando: false, gFam: 'todas', gRadio: 500, gPocas: 'todas', gOrden: 'cerca', lPocas: 'todas'};

/* ---------- campos de formulario: todo lo que se escribe queda en S.b ---------- */
const inp = (f, label, type, extra) => `<label class="f">${label}<input data-f="${f}" id="f-${f}" type="${type}" value="${esc(S.b[f] ?? '')}" ${extra || ''}></label>`;
const sel = (f, label, ops) => `<label class="f">${label}<select data-f="${f}" id="f-${f}">${ops.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${S.b[f] === v ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select></label>`;
const chk = (f, label) => `<label class="chk"><input data-f="${f}" id="f-${f}" type="checkbox" ${S.b[f] ? 'checked' : ''}> ${label}</label>`;

/* ---------- quién soy (nombre, equipo, comuna) ---------- */
function equiposConocidos() {
  const e = new Set(); Store.datos.visitas.forEach(v => v.equipo && e.add(v.equipo)); (Store.datos.rutas || []).forEach(r => r.equipo && e.add(r.equipo));
  return [...e].sort();
}
function yoHTML(titulo) {
  return `<div class="card"><h2>${titulo}</h2><p class="sub">Va en cada visita que registres, para que el grupo sepa quién visitó qué y se armen las estadísticas por persona y por equipo.</p>
    ${inp('yoNombre', 'Tu nombre', 'text', 'placeholder="ej. Felipe" autocomplete="off"')}
    ${inp('yoEquipo', 'Tu pareja o equipo (el mismo nombre para los dos)', 'text', 'list="equipos" placeholder="ej. Felipe y Cata" autocomplete="off"')}<datalist id="equipos">${equiposConocidos().map(e => `<option value="${esc(e)}">`).join('')}</datalist>
    ${inp('yoComuna', 'Comuna donde sales (opcional)', 'text', 'list="comunas-yo" placeholder="ej. Maipú" autocomplete="off"')}<datalist id="comunas-yo">${COMUNAS.map(c => `<option value="${c}">`).join('')}</datalist>
    <button class="btn primary block" data-guardar-yo="1">Guardar</button></div>`;
}
function editarYo() { S.editYo = true; S.b = {yoNombre: YO.nombre, yoEquipo: YO.equipo, yoComuna: YO.comuna}; }

/* ---------- pantalla: Hoy ---------- */
function vHoy() {
  const h = hoy(), pend = [], prox = [], ctrl = [];
  for (const id in IDX) {
    const x = IDX[id], l = LOC[id]; if (!l || !x.ult) continue;
    if ((x.ult.resultado === 'volver' || x.ult.resultado === 'perfil') && x.ult.volverFecha) (x.ult.volverFecha <= h ? pend : prox).push([l, x.ult]);
    if (x.ult.resultado === 'vendido' && !x.control && diasEntre(x.venta.fecha.slice(0, 10), h) >= DIAS_CONTROL) ctrl.push([l, x.venta]);
  }
  const porFecha = (a, b) => (a[1].volverFecha + a[1].volverHora).localeCompare(b[1].volverFecha + b[1].volverHora);
  pend.sort(porFecha); prox.sort(porFecha);
  const deHoy = Store.datos.visitas.filter(v => v.fecha.slice(0, 10) === h);
  const fila = ([l, v]) => `<button class="item" data-abrir="${l.id}"><div class="row between"><strong>${esc(l.n)}</strong>${chip(v.volverFecha < h ? ['Atrasado','c-bad'] : EST[v.resultado])}</div>
    <div class="sub">${fechaCorta(v.volverFecha)}${v.volverHora ? ' a las ' + esc(v.volverHora) : ''}${v.quien ? ' · preguntar por ' + esc(v.quien) : ''}${l.dir ? ' · ' + esc(l.dir) : ''}</div>${v.nota ? `<div class="sub">${esc(v.nota)}</div>` : ''}</button>`;
  if (!YO.nombre || S.editYo) { if (!S.editYo) editarYo(); return `<h1>LinkPoint</h1>${yoHTML(YO.nombre ? 'Tus datos' : '¿Quién eres?')}`; }
  const misRutas = (Store.datos.rutas || []).filter(r => r.estado !== 'cerrada' && r.equipo === YO.equipo);
  return `<div><p class="fecha">${new Date().toLocaleDateString('es-CL', {weekday: 'long', day: 'numeric', month: 'long'})}</p><h1>Hoy</h1></div>
  <div class="row between nowrap"><span class="sub">${esc(YO.nombre)}${YO.equipo ? ' · ' + esc(YO.equipo) : ''}</span><button class="btn small ghost" data-yo="1">Cambiar</button></div>
  <p class="sub">Lo que no puede quedar sin hacer antes de tocar puertas nuevas.</p>
  ${(() => { const s = total(minutosDe(YO.nombre, lunesDe(hoy()))), d = total(minutosDe(YO.nombre, hoy(), hoy()));
    return `<button class="item" data-tab="plan"><div class="row between"><strong>Tus horas</strong><span class="sub">${h1(d)} de ${META_DIA} h hoy</span></div>
      <div class="track"><div class="fill" style="width:${Math.min(100, s / (META_SEMANA * 60) * 100)}%"></div></div><div class="sub">${h1(s)} de ${META_SEMANA} h esta semana · toca para ver tu plan</div></button>`; })()}
  ${misRutas.length ? misRutas.map(r => rutaItem(r)).join('') : ''}
  <div class="stats"><div class="stat"><b>${deHoy.length}</b><span>visitas registradas hoy</span></div><div class="stat"><b>${deHoy.filter(v => v.resultado === 'vendido').length}</b><span>ventas hoy</span></div></div>
  <div class="label">Volver hoy</div>${pend.map(fila).join('') || '<p class="sub">Nadie agendado para hoy.</p>'}
  <div class="label">Contar reseñas (3 semanas después de vender)</div>${ctrl.map(([l, v]) => `<button class="item" data-abrir="${l.id}"><div class="row between"><strong>${esc(l.n)}</strong>${chip(['Control pendiente','c-ok'])}</div><div class="sub">Tenía ${esc(v.resenas)} reseñas al vender, el ${fechaCorta(v.fecha)}.</div></button>`).join('') || '<p class="sub">Sin controles pendientes.</p>'}
  ${prox.length ? `<div class="label">Próximos días</div>${prox.map(fila).join('')}` : ''}
  <button class="btn primary block" data-tab="locales">Ver locales</button>`;
}

/* ---------- pantalla: Locales ---------- */
function listaFiltrada() {
  const q = S.q.trim().toLowerCase();
  const lim = POCAS[S.lPocas][1];
  let l = TODOS.filter(x => (S.fam === 'todas' ? x.fam !== 'novisitar' : x.fam === S.fam) && (!q || (x.n + ' ' + x.dir).toLowerCase().includes(q)) && (lim === Infinity || (resenasDe(x.id) != null && resenasDe(x.id) < lim)));
  if (S.pos) { l.forEach(x => x._d = metros(S.pos, x)); l.sort((a, b) => a._d - b._d); }
  return l;
}
// reseñas conocidas de un local: lo anotado a mano manda; si no, lo que trajo Google en vivo
const resenasDe = id => IDX[id] && IDX[id].resenas != null ? IDX[id].resenas : GMATCH[id] ? GMATCH[id].resenas : null;
function listaHTML() {
  const l = listaFiltrada();
  return `<p class="sub">${l.length} locales${S.pos ? ', del más cercano al más lejano' : ', por orden alfabético'}.</p>` +
    l.slice(0, S.limite).map(x => { const i = IDX[x.id] || {};
      const r = RUTA_DE[x.id];
      const gm = GMATCH[x.id];
      const extra = (i.ult ? chip(EST[i.ult.resultado]) : '') + (i.resenas != null ? `<span class="rating">★ ${esc(i.nota || '–')} (${i.resenas})</span>` : gm ? `<span class="rating">★ ${esc(gm.nota === '' ? '–' : gm.nota)} (${gm.resenas}) en Google</span>` : '') + (i.nfc ? chip(['Ya tiene NFC','c-idle']) : '') +
        (r ? chip([r.equipo === YO.equipo ? 'En tu ruta' : 'Ruta de ' + r.equipo, r.equipo === YO.equipo ? 'c-brand' : 'c-idle']) : '');
      return `<button class="item con-av" data-abrir="${x.id}">${avatar(x)}<span class="cuerpo"><span class="row between"><strong>${esc(x.n)}</strong>${S.pos ? `<span class="dist">${x._d < 1000 ? Math.round(x._d / 10) * 10 + ' m' : (x._d / 1000).toFixed(1) + ' km'}</span>` : ''}</span>
      <span class="sub">${esc(x.tipoN)}${x.dir ? ' · ' + esc(x.dir) : ''}</span>${extra ? `<span class="row">${extra}</span>` : ''}</span></button>`; }).join('') +
    (l.length > S.limite ? `<button class="btn block" data-mas="1">Ver más</button>` : '');
}
function vLocales() {
  return `<h1>Locales</h1>
  <div class="card zona"><div class="row between nowrap"><span><span class="label">Zona</span><br><strong>${esc(ZONA)}</strong></span><button class="btn small" data-zonas="1">Cambiar</button></div></div>
  <div class="row"><button class="btn small ${S.pos ? '' : 'primary'}" data-ubicar="1">${S.pos ? 'Actualizar mi ubicación' : 'Usar mi ubicación'}</button>${googleOk() ? '<button class="btn small" data-google-cerca="1">Buscar en Google cerca</button>' : ''}<button class="btn small ghost" data-agregar="1">Agregar uno que falta</button></div>
  <input id="buscar" type="search" placeholder="Buscar por nombre o calle" value="${esc(S.q)}" aria-label="Buscar por nombre o calle">
  <div class="opts"><button class="opt" aria-pressed="${S.fam === 'todas'}" data-fam="todas">Todas</button>${Object.entries(FAM).map(([k, t]) => `<button class="opt" aria-pressed="${S.fam === k}" data-fam="${k}">${t}</button>`).join('')}</div>
  <div class="opts">${Object.entries(POCAS).map(([k, [t]]) => `<button class="opt" aria-pressed="${S.lPocas === k}" data-lpocas="${k}">${t}</button>`).join('')}</div>
  ${S.lPocas !== 'todas' ? '<p class="sub">Solo se filtran los locales con reseñas conocidas: las que anotaste o las que trajo "Buscar en Google cerca".</p>' : ''}
  <div id="lista" class="stack">${listaHTML()}</div>
  <p class="sub">Lista de locales: © colaboradores de OpenStreetMap y Overture Maps Foundation (CDLA-Permissive-2.0). Puede faltar alguno; agrégalo con el botón de arriba.</p>`;
}

/* ---------- pantalla: elegir zona ---------- */
function vZonas() {
  const z = [[ZONA_ORIGINAL, (window.LOCALES_BASE || []).length, '']].concat(Object.values(ZONAS).sort((a, b) => b.fecha.localeCompare(a.fecha)).map(x => [x.nombre, x.locales.length, x.fecha]));
  const dis = S.cargandoZona ? 'disabled' : '';
  return `<button class="back" data-tab="locales">‹ Volver a la lista</button><h1>Zona de trabajo</h1>
  <p class="sub">Elige la comuna donde vas a salir. La app baja sus locales de OpenStreetMap (gratis) y los guarda en este teléfono: en la calle no necesitas señal para verlos.</p>
  <div class="card">${inp('comuna', 'Comuna', 'text', 'list="comunas" placeholder="ej. Maipú" autocomplete="off"')}<datalist id="comunas">${COMUNAS.map(c => `<option value="${c}">`).join('')}</datalist>
    <button class="btn primary block" data-bajar-comuna="1" ${dis}>${S.cargandoZona ? 'Bajando locales…' : 'Bajar locales de esta comuna'}</button>
    <button class="btn block" data-bajar-cerca="1" ${dis}>Solo lo que está cerca de mí (1,5 km)</button>
    <p class="sub">${S.cargandoZona ? 'Esto puede tardar uno o dos minutos. No cierres la app.' : 'Una comuna grande puede tardar uno o dos minutos. Mejor hacerlo con wifi, antes de salir.'}</p></div>
  <div class="label">Guardadas en este teléfono</div>
  ${z.map(([n, c, f]) => `<div class="row nowrap"><button class="item grow" data-zona="${esc(n)}"><div class="row between"><strong>${esc(n)}</strong>${n === ZONA ? chip(['En uso', 'c-ok']) : ''}</div><div class="sub">${c} locales${f ? ' · bajados el ' + fechaCorta(f) : ''}</div></button>${f ? `<button class="btn small ghost" data-borrar-zona="${esc(n)}" aria-label="Quitar ${esc(n)}">Quitar</button>` : ''}</div>`).join('')}
  <p class="sub">Quitar una zona solo borra su lista de este teléfono. Las visitas no se pierden.</p>`;
}

/* ---------- pantalla: agregar local ---------- */
// Un local que no está en la lista ni en Google Maps se agrega a mano. Queda registrado quién lo agregó
// (integrante, equipo, comuna y fecha) y se sube a la pestaña "Locales agregados" para todo el grupo.
function vAgregar() {
  return `<button class="back" data-cancelar-agregar="1">‹ Volver</button><h1>Agregar local</h1>
  <p class="sub">Para un local que no aparece en la lista, en tu ruta ni en Google Maps. Después de guardarlo se abre su ficha para hacer el sondeo.</p>
  ${YO.nombre ? `<div class="row between nowrap"><span class="sub">Lo agregas tú: <b>${esc(YO.nombre)}</b>${YO.equipo ? ' · ' + esc(YO.equipo) : ''}</span><button class="btn small ghost" data-yo="1">Cambiar</button></div>`
    : '<p class="sub"><b>Primero escribe tu nombre y equipo</b> en Hoy: quedan registrados como quien agregó el local.</p>'}
  ${S.b.gId ? `<div class="card"><div class="row between"><div class="label">En Google aparece como</div><span class="gm">Google Maps</span></div><p><b>${esc(S.b.gNombre)}</b>${S.b.gTipo ? ' · ' + esc(S.b.gTipo) : ''}${S.b.gDir ? '<br>' + esc(S.b.gDir) : ''}</p>
    <p class="sub">Escribe abajo el nombre y la dirección como los ves en el letrero: Google no permite guardar sus datos. Solo se guarda el enlace al local en Google.</p></div>` : ''}
  <div class="card">${inp('aNombre', 'Nombre del local', 'text', S.b.gId ? 'placeholder="como dice el letrero"' : '')}${sel('aFam', 'Familia', Object.entries(FAM).filter(([k]) => k !== 'novisitar'))}
  ${inp('aTipo', 'Qué es exactamente (ej. barbería, dentista)', 'text')}${inp('aDir', 'Dirección', 'text', 'placeholder="ej. Manuel Montt 188"')}
  ${inp('aComuna', 'Comuna', 'text', 'list="comunas-a" placeholder="ej. Maipú" autocomplete="off"')}<datalist id="comunas-a">${COMUNAS.map(c => `<option value="${c}">`).join('')}</datalist>
  <div class="row"><button class="btn small" data-ubicar="1">${S.pos ? 'Actualizar mi ubicación' : 'Usar mi ubicación'}</button></div>
  <p class="sub">${S.pos ? 'Se guardará con tu ubicación actual: párate frente al local.' : 'Toca "Usar mi ubicación" frente al local para que quede en el mapa y entre a las rutas.'}</p>
  <button class="btn primary block" data-guardar-local="1">Guardar y hacer el sondeo</button></div>`;
}

/* ---------- sondeo de la visita (etapa 2) ---------- */
const escalaHTML = (f, titulo) => `<div class="label">${titulo}</div><div class="opts escala">${ESCALA[f].map((t, i) => `<button class="opt" aria-pressed="${String(S.b[f]) === String(i + 1)}" data-escala="${f}:${i + 1}"><b>${i + 1}</b> ${t}</button>`).join('')}</div>`;
function sondeoHTML() {
  const r = new Set(String(S.b.rasgos || '').split(', ').filter(Boolean));
  return `<div class="card"><div class="label">Sondeo de esta visita</div>
    ${escalaHTML('trato', '¿Cómo te recibieron? (trato)')}
    ${escalaHTML('recibimiento', '¿Cómo recibió el producto?')}
    <div class="row">${sel('gente', '¿Cuánta gente había?', [['', '–']].concat(GENTE))}${inp('antiguedad', 'Años del local', 'number', 'min="0" max="150" inputmode="numeric" placeholder="ej. 8"')}</div>
    ${sel('horaTranquila', '¿A qué hora hay menos gente? (según el local)', [['', 'No lo pregunté']].concat(HORAS))}
    ${inp('precioDispuesto', '¿Cuánto estaría dispuesto a pagar por el producto? ($)', 'number', 'min="0" inputmode="numeric" placeholder="ej. 15000 (vacío si no quiso decir)"')}
    <div class="label">Cómo es el local</div><div class="opts">${RASGOS.map(t => `<button class="opt" aria-pressed="${r.has(t)}" data-rasgo="${esc(t)}">${t}</button>`).join('')}</div></div>`;
}

/* ---------- mejor hora para venir (con lo que se ha visto en las visitas) ---------- */
function horasDe(vis) { // promedio de gente por bloque horario: 1 = vacío, 4 = lleno
  const h = {};
  vis.forEach(v => { const g = GENTE.indexOf(v.gente) + 1, b = bloqueHora(v.fecha); if (g && b) { const x = h[b] || (h[b] = [0, 0]); x[0] += g; x[1]++; } });
  return Object.entries(h).map(([b, [s, n]]) => [b, s / n, n]).sort((a, b) => a[1] - b[1]);
}
function horaHTML(l) {
  const i = IDX[l.id] || {vis: []}, propias = horasDe(i.vis);
  const mismoTipo = horasDe(Store.datos.visitas.filter(v => LOC[v.localId] && LOC[v.localId].tipo === l.tipo)).filter(x => x[2] >= 2);
  const partes = [];
  if (i.horaTranquila) partes.push(`Según el local: <b>${esc(i.horaTranquila)}</b>.`);
  if (propias.length) partes.push(`Lo que viste aquí: ${propias.map(([b, p]) => `${esc(b)}, ${GENTE[Math.round(p) - 1].toLowerCase()}`).join('; ')}.`);
  if (mismoTipo.length) partes.push(`En locales de tipo "${esc(l.tipoN)}", lo más tranquilo suele ser <b>${esc(mismoTipo[0][0])}</b> (${mismoTipo[0][2]} visitas).`);
  return partes.length ? `<div class="card"><div class="label">Mejor hora para venir</div><p>${partes.join(' ')}</p></div>` : '';
}

/* ---------- qué ofrecerle (etapa 5): formato, versión, cantidad y cómo le aporta valor ----------
   Por reglas, no por IA (decisión del proyecto): mismas reglas para todos, fáciles de revisar y de decir. */
const FORMATO_FAM = {comida: 0, cafe: 1, rapida: 1, salud: 0, belleza: 0, autos: 1, servicios: 0, mascotas: 0, tiendas: 1};
function oferta(l, b, sit) {
  const r = new Set(String(b.rasgos || '').split(', ').filter(Boolean)), fam = l.fam;
  let f = FORMATO_FAM[fam] ?? 1, porque;
  if (r.has('Tiene mesas')) { f = 0; porque = 'Tiene mesas: con soporte la tarjeta se para sola en la mesa o en la caja, y se saca para acercarla al cliente.'; }
  else if (r.has('Sala de espera o recepción')) { f = 0; porque = 'Tiene recepción: el soporte queda a la vista mientras el cliente paga o agenda.'; }
  else if (f === 0) porque = 'En este rubro el cliente paga o espera en un mesón donde el soporte queda a la vista.';
  else porque = 'Mesón chico o atención rápida: la tarjeta sola, más pequeña, cabe junto a la caja sin estorbar.';
  const cantidad = r.has('Tiene mesas') ? '1 con soporte en la caja; si tiene muchas mesas, ofrecer además 1 tarjeta sola cada 3 o 4 mesas.'
    : fam === 'belleza' ? '1 con soporte en recepción y 1 tarjeta sola por puesto de trabajo.'
    : '1 unidad para partir; una segunda si atienden en dos puntos.';
  // versión: personalizada cuando el local cuida su marca y mostró interés; predeterminada si el precio es la traba
  let p = 0;
  if (+b.antiguedad >= 5) p++;
  if (['comida', 'cafe', 'belleza', 'salud'].includes(fam)) p++;
  if (+b.recibimiento >= 4) p++;
  if (r.has('Usa redes sociales')) p++;
  if (['rapida', 'tiendas', 'autos'].includes(fam)) p--;
  if (sit === 'sinperfil' || (IDX[l.id] && (IDX[l.id].motivos || []).includes('Muy caro')) || +b.recibimiento && +b.recibimiento <= 2) p -= 2;
  const v = p >= 2 ? 1 : 0;
  return {formato: FORMATOS[f], porque, cantidad, version: VERSIONES[v], porqueVersion: G[v ? 'oferta:personalizada' : 'oferta:predeterminada'] || ''};
}
function valorHTML(l, sit, vals) {
  const s = sit === 'pocas-sin-rival' ? 'pocas' : sit;
  return [txt('valor:' + l.fam, vals), G['valor:' + s] ? txt('valor:' + s, vals) : ''].filter(Boolean).map(t => `<p>${t}</p>`).join('');
}
function ofertaHTML(l, sit, vals) {
  if (l.fam === 'novisitar') return '';
  const o = oferta(l, S.b, sit);
  return `<div class="card"><div class="label">Qué ofrecerle</div>
    <div class="row">${chip([o.formato, 'c-brand'])}${chip([o.version, 'c-ok'])}</div>
    <p class="sub">${esc(o.porque)}</p><p class="sub"><b>Cantidad:</b> ${esc(o.cantidad)}</p><p class="sub">${esc(o.porqueVersion)}</p>
    <div class="label">Cómo le aporta valor</div><div class="quote">${valorHTML(l, sit, vals)}</div>
    <p class="sub">Se ajusta solo con lo que marques en el sondeo (mesas, recepción, años, interés).</p></div>`;
}

/* ---------- pantalla: ficha del local ---------- */
function rivalDe(l) { // solo contra el mismo tipo exacto, y solo con datos que ya anotaste
  return TODOS.filter(x => x.id !== l.id && x.tipo === l.tipo && IDX[x.id] && IDX[x.id].resenas != null).sort((a, b) => IDX[b.id].resenas - IDX[a.id].resenas)[0] || null;
}
function vFicha(l) {
  const i = IDX[l.id] || {vis: []}, b = S.b, m = mezcla(l), c = m.rival;
  // la comuna ayuda a Google a no confundir locales con el mismo nombre; la lista original cruza Providencia y Ñuñoa
  const lugar = l.zona ? (/^Cerca/.test(l.zona) ? '' : l.zona) : 'Santiago';
  const mapa = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([l.n, l.dir, lugar].filter(Boolean).join(' ')) +
    (/^gpl-/.test(l.id) ? '&query_place_id=' + encodeURIComponent(l.id.slice(4)) : ''); // los que vienen de Google abren su ficha exacta
  let h = `<button class="back" data-volver="1">‹ Volver${S.rutaId ? ' a la ruta' : S.tab === 'hoy' ? ' a Hoy' : ' a la lista'}</button><h1>${esc(l.n)}</h1><p class="sub">${esc(l.tipoN)} · ${FAM[l.fam]}${l.dir ? ' · ' + esc(l.dir) : ''}</p>
  <div class="row">${i.ult ? chip(EST[i.ult.resultado]) : chip(['Sin visitar','c-idle'])}<a href="${mapa}" target="_blank" rel="noopener">Abrir en Google Maps</a></div>
  ${l.manual && l.creador ? `<p class="sub">Agregado a mano por <b>${esc(l.creador)}</b>${l.equipo ? ' (' + esc(l.equipo) + ')' : ''}${l.fecha ? ' el ' + fechaCorta(l.fecha) : ''}.</p>` : ''}
  <div class="card"><div class="label">Lo que ves hoy en Google Maps</div>
    <div class="row">${inp('nota', 'Nota (estrellas)', 'number', 'step="0.1" min="1" max="5" inputmode="decimal" placeholder="4.3"')}${inp('resenas', 'Cantidad de reseñas', 'number', 'min="0" inputmode="numeric" placeholder="23"')}</div>
    ${sel('perfil', '¿Aparece en Google Maps?', [['', 'No revisé'], ['sí', 'Sí'], ['no', 'No aparece']])}${chk('nfc', 'Ya tiene una tarjeta NFC de reseñas')}
    ${b.nfc ? inp('nfcNota', '¿De quién es la tarjeta y la usan?', 'text', 'placeholder="ej. se la vendió otro grupo, está en un cajón"') : ''}</div>`;
  h += googleHTML(l);
  const sit = situacion(m, !!c), vals = {local: l.n, resenas: m.resenas, nota: m.nota, rival: c ? c.n : '', resenasRival: c ? c.resenas : ''};
  if (S.paso !== 'control') h += sondeoHTML();
  h += horaHTML(l) + ofertaHTML(l, sit, vals);
  h += `<div class="card"><div class="row between"><div class="label">Qué decir aquí</div>${chip([SITS[sit], sit === 'bien' ? 'c-idle' : 'c-brand'])}</div><div class="quote">${guionHTML(l.fam, sit, vals) || '<p>Este local está en "No visitar".</p>'}</div>
    ${!vacio(m.resenas) && b.perfil !== 'no' ? '<button class="btn block" data-diag="1">Mostrarle el mini diagnóstico</button>' : ''}</div>`;
  if (!vacio(m.resenas)) {
    h += `<div class="card"><div class="label">Comparación (mismo tipo de local)</div>
      ${compHTML(l, m, `Aún no hay datos de otro local del tipo "${esc(l.tipoN)}". Trae los datos de Google o anota las reseñas de un competidor cercano.`)}</div>`;
  }
  if (S.paso === 'vendido') h += `<div class="card"><h2>Venta</h2><div class="row">${inp('cantidad', 'Unidades', 'number', 'min="1" inputmode="numeric"')}${inp('precio', 'Precio total ($)', 'number', 'min="0" inputmode="numeric"')}</div>
    ${sel('formato', 'Formato', FORMATOS.concat('Mezcla (con soporte y sola)'))}${sel('version', 'Versión', VERSIONES)}${inp('notaTxt', 'Nota', 'text', 'placeholder="ej. la dejé en la caja"')}
    <div class="label">Déjale esta frase al local</div><div class="quote"><p>${txt('frase:staff')}</p></div>
    <p class="sub">Las reseñas anotadas arriba quedan como el "antes". En ${DIAS_CONTROL} días la app te pedirá contarlas de nuevo.</p><button class="btn primary block" data-guardar="vendido">Guardar venta</button></div>`;
  else if (S.paso === 'volver') h += `<div class="card"><h2>Volver</h2><div class="row">${inp('volverFecha', 'Día', 'date')}${inp('volverHora', 'Hora', 'time')}</div>
    ${inp('quien', 'Preguntar por', 'text', 'placeholder="ej. Carla, la dueña"')}${inp('notaTxt', 'Nota', 'text', 'placeholder="ej. le interesó la demo"')}<button class="btn primary block" data-guardar="volver">Agendar</button></div>`;
  else if (S.paso === 'no') h += `<div class="card"><h2>Dijo que no</h2><div class="label">Motivo principal</div><div class="opts">${MOTIVOS.map(m => `<button class="opt" aria-pressed="${b.motivo === m}" data-motivo="${m}">${m}</button>`).join('')}</div>
    ${inp('notaTxt', 'Nota (en sus palabras)', 'text')}
    <div class="label">Antes de irte: encuesta de tres preguntas</div><div class="quote"><p>${txt('encuesta:intro')}</p></div>
    ${sel('enc1', '1. ¿Cómo llegan hoy sus clientes nuevos?', ENC1)}${sel('enc2', '2. ¿Ha pedido reseñas alguna vez?', ENC2)}${inp('enc3', '3. ¿Qué tendría que pasar para que le sirviera?', 'text', 'placeholder="en sus palabras"')}
    ${!vacio(m.resenas) && b.perfil !== 'no' ? '<button class="btn block" data-diag="1">Mostrarle el mini diagnóstico</button>' : '<p class="sub">Para mostrarle el mini diagnóstico, anota arriba su nota y sus reseñas.</p>'}
    <button class="btn primary block" data-guardar="no">Guardar</button></div>`;
  else if (S.paso === 'perfil') h += `<div class="card"><h2>Crear su perfil en Google</h2><p class="sub">Siempre con la cuenta del dueño. Tú no tocas sus contraseñas.</p>
    ${chk('pIniciado', 'Perfil iniciado con el dueño')}${chk('pVerif', 'Verificación de Google solicitada')}
    <div class="row">${inp('volverFecha', 'Volver el', 'date')}${inp('quien', 'Preguntar por', 'text')}</div><button class="btn primary block" data-guardar="perfil">Guardar seguimiento</button></div>`;
  else if (S.paso === 'control') h += `<div class="card"><h2>Control de reseñas</h2><p class="sub">Tenía ${esc(i.venta ? i.venta.resenas : '?')} al vender. Anota arriba cuántas tiene hoy y guarda.</p><button class="btn primary block" data-guardar="control">Guardar control</button></div>`;
  else h += `<div class="label">¿Cómo te fue?</div>
    <div class="three"><button class="btn b-ok" data-paso="vendido">Vendido</button><button class="btn b-warn" data-paso="volver">Volver</button><button class="btn b-bad" data-paso="no">No</button></div>
    ${b.perfil === 'no' ? '<button class="btn block" data-paso="perfil">No aparece en Google: ayudarle a crear su perfil</button>' : ''}
    ${i.venta ? '<button class="btn block" data-paso="control">Registrar control de reseñas</button>' : ''}`;
  if (S.paso) h += `<button class="btn block" data-paso="">Cancelar</button>`;
  if (i.vis.length) h += `<div class="card"><div class="label">Historial</div>${i.vis.slice().reverse().map(v => `<div><strong>${fechaCorta(v.fecha)}</strong> · ${v.resultado === 'control' ? 'Control' : EST[v.resultado][0]}${v.motivo ? ' (' + esc(v.motivo) + ')' : ''}${v.resenas !== '' ? ' · ' + esc(v.resenas) + ' reseñas' : ''}${v.nota ? ' · ' + esc(v.nota) : ''}</div>`).join('')}</div>`;
  return h;
}

/* ---------- pantalla: mini diagnóstico (para mostrarle el teléfono al dueño) ---------- */
function vDiag(l) {
  const b = mezcla(l), c = b.rival, sit = situacion(b, !!c), mio = +b.resenas;
  const pares = TODOS.filter(x => x.id !== l.id && x.tipo === l.tipo && IDX[x.id] && IDX[x.id].resenas != null).map(x => IDX[x.id].resenas);
  const puesto = pares.filter(n => n > mio).length + 1;
  const consejo = {pocas: 'diag:pocas', 'pocas-sin-rival': 'diag:pocas', notabaja: 'diag:notabaja', sinperfil: 'diag:sinperfil', bien: 'diag:bien'}[sit] || 'diag:pocas';
  return `<button class="back" data-diag="">‹ Volver a la ficha</button>
  <div class="label">Así se ve hoy en Google Maps</div><h1>${esc(l.n)}</h1>
  <div class="stats"><div class="stat"><b>${b.nota !== '' && b.nota != null ? '★ ' + esc(b.nota) : '–'}</b><span>nota</span></div><div class="stat"><b>${mio}</b><span>reseñas</span></div></div>
  <div class="card"><h2>Frente a otros locales del mismo tipo</h2>
    ${compHTML(l, b, `Todavía no he revisado otro local de tipo "${esc(l.tipoN)}" en el sector para comparar.`)}
    ${c && !b.barrio && pares.length ? `<p class="sub">Lugar ${puesto} de ${pares.length + 1} entre los locales de tipo "${esc(l.tipoN)}" que he revisado en el sector.</p>` : ''}</div>
  <div class="card"><h2>Qué puede hacer</h2><p>${txt(consejo)}</p><p>${txt('diag:general')}</p></div>
  ${l.fam !== 'novisitar' ? (o => `<div class="card"><h2>Lo que le recomendamos</h2>${valorHTML(l, sit, {local: l.n, resenas: b.resenas, nota: b.nota})}
    <div class="row">${chip([o.formato, 'c-brand'])}${chip([o.version, 'c-ok'])}</div><p class="sub">${esc(o.porque)}</p></div>`)(oferta(l, S.b, sit)) : ''}
  <p class="sub">Datos vistos en Google Maps el ${fechaCorta(hoy())}.</p>`;
}

/* ---------- pantalla: Rutas (etapa 3) ----------
   Una ruta = una lista ordenada de locales para una pareja o equipo, dentro de una zona. Se arma sola:
   los N locales más cercanos que nadie ha visitado ni tiene en otra ruta, ordenados para ir caminando
   (siempre al más cercano que falta). Se guarda en la pestaña "Rutas" de la hoja: así todo el grupo ve
   quién tiene qué y nadie toca la misma puerta dos veces. */
// Cadenas: no deciden en el local, así que no entran a las rutas (misma lista que CADENAS en Codigo.gs)
const CADENAS = /starbucks|juan valdez|dunkin|tim hortons|krispy|mcdonald|burger king|kfc|subway|domin[oó]|papa john|pizza hut|telepizza|little caesar|wendy|doggis|tarragona|castaño|cruz verde|salcobrand|ahumada|oxxo|ok market|spacio 1|pronto|unimarc|lider|jumbo|santa isabel|tottus/i;
// minutos por visita: lo medido con el cronómetro (5+ visitas) o, si no, el estimado del pronóstico
const minVisita = () => minPorVisitaReal() || ((1 - SUP.interes / 100) * SUP.minNo + SUP.interes / 100 * SUP.minInteres);
const localesDia = () => Math.max(5, Math.round(ACT.venta[2] / DIAS * 60 / minVisita())); // venta de un día: 14 h / 5 días
function progreso(r) { const ids = idsRuta(r); return [ids.filter(id => IDX[id] && IDX[id].ult).length, ids.length]; }
function rutaItem(r) {
  const [h, n] = progreso(r);
  return `<button class="item" data-ruta="${esc(r.id)}"><div class="row between"><strong>${esc(r.nombre || r.zona)}</strong>${chip([h + ' de ' + n, h >= n ? 'c-ok' : 'c-brand'])}</div>
    <div class="sub">${esc(r.equipo)} · ${esc(r.zona)} · ${fechaCorta(r.fecha)}</div><div class="track"><div class="fill" style="width:${n ? h / n * 100 : 0}%"></div></div></button>`;
}
function armarRuta() {
  if (!YO.equipo) { toast('Primero escribe tu pareja o equipo en Hoy.'); return ir('hoy'); }
  const foco = S.rFoco && S.rFam === 'todas' ? rubrosFoco() : null, N = S.rN || localesDia();
  const cand = TODOS.filter(x => x.fam !== 'novisitar' && !CADENAS.test(x.n) && (S.rFam === 'todas' ? (!foco || foco.includes(x.fam)) : x.fam === S.rFam) && x.lat != null && !(IDX[x.id] && IDX[x.id].ult) && !RUTA_DE[x.id]);
  if (!cand.length) return toast('No quedan locales libres en esta zona con ese filtro.');
  let aqui = S.pos;
  if (!aqui) { const n = cand.length; aqui = {lat: cand.reduce((a, x) => a + x.lat, 0) / n, lon: cand.reduce((a, x) => a + x.lon, 0) / n}; }
  const elegidos = [], libres = cand.slice();
  // primero el más cercano al punto de partida; después, siempre el más cercano al último (como se camina)
  while (elegidos.length < N && libres.length) {
    let k = 0, d = Infinity; libres.forEach((x, i) => { const m = metros(aqui, x); if (m < d) { d = m; k = i; } });
    aqui = libres.splice(k, 1)[0]; elegidos.push(aqui);
  }
  const r = {id: 'ruta-' + Date.now(), fecha: hoy(), equipo: YO.equipo, creador: YO.nombre, zona: ZONA,
    nombre: (elegidos[0].dir ? elegidos[0].dir.replace(/\s*\d+$/, '') : elegidos[0].n) + ' (' + elegidos.length + ' locales)',
    locales: elegidos.map(x => x.id).join(' '), estado: 'abierta'};
  Store.guardarRuta(r); S.rutaId = r.id; render(); window.scrollTo(0, 0);
  toast('Ruta armada' + (S.pos ? ' desde tu ubicación.' : '. Toca "Usar mi ubicación" en Locales para partir desde donde estás.'));
}
function vRutas() {
  const abiertas = (Store.datos.rutas || []).filter(r => r.estado !== 'cerrada');
  const mias = abiertas.filter(r => r.equipo === YO.equipo), otras = abiertas.filter(r => r.equipo !== YO.equipo);
  const fams = [['todas', 'Todos los rubros']].concat(Object.entries(FAM).filter(([k]) => k !== 'novisitar'));
  return `<h1>Rutas</h1><p class="sub">Cada pareja o integrante tiene su lista de locales para el día, en orden para ir caminando. Nadie recibe un local que ya está en la ruta de otro.</p>
  <div class="label">Tus rutas${YO.equipo ? ' · ' + esc(YO.equipo) : ''}</div>${mias.map(rutaItem).join('') || '<p class="sub">Todavía no tienes una ruta abierta.</p>'}
  <div class="card"><h2>Armar una ruta nueva</h2><p class="sub">Zona: <b>${esc(ZONA)}</b> (se cambia en Locales). ${S.pos ? 'Parte desde tu ubicación.' : 'Parte desde el centro de la zona; para partir desde donde estás, toca "Usar mi ubicación".'}</p>
    <div class="row"><label class="f">Cuántos locales<select id="r-n">${[0, 10, 15, 20, 30, 40].map(n => `<option value="${n}" ${n === S.rN ? 'selected' : ''}>${n || 'Un día de venta (' + localesDia() + ')'}</option>`).join('')}</select></label>
    <label class="f">Rubro<select id="r-fam">${fams.map(([k, t]) => `<option value="${k}" ${k === S.rFam ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    ${rubrosFoco() ? `<label class="chk"><input type="checkbox" id="r-foco" ${S.rFoco ? 'checked' : ''}> Solo rubros con más interés: ${rubrosFoco().map(f => FAM[f]).join(', ')}</label>` : ''}
    <p class="sub">Un día de venta son ${hm(ACT.venta[2] / DIAS * 60)} en locales (sin traslados), unos ${Math.round(minVisita())} min por local.</p>
    <div class="row"><button class="btn small" data-ubicar="1">${S.pos ? 'Actualizar mi ubicación' : 'Usar mi ubicación'}</button></div>
    <button class="btn primary block" data-armar="1">Armar ruta</button></div>
  <div class="row">${googleOk() ? '<button class="btn" data-google-cerca="1">Buscar en Google cerca</button>' : ''}<button class="btn" data-agregar="1">Agregar un local que no está</button></div>
  <div class="label">Rutas del grupo</div>${otras.map(rutaItem).join('') || '<p class="sub">Nadie más tiene rutas abiertas.</p>'}
  ${Store.cfg ? '' : '<p class="sub">Para ver las rutas del resto del grupo, conecta la hoja de Google en Resumen.</p>'}`;
}
function vRuta(r) {
  const ids = idsRuta(r), [h, n] = progreso(r);
  const pend = ids.map(id => LOC[id]).filter(l => l && l.lat != null && !(IDX[l.id] && IDX[l.id].ult)).slice(0, 10);
  // Google Maps acepta un destino y hasta 9 paradas: los próximos 10 que faltan, caminando
  const mapa = pend.length ? 'https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=' + pend[pend.length - 1].lat + ',' + pend[pend.length - 1].lon +
    (pend.length > 1 ? '&waypoints=' + encodeURIComponent(pend.slice(0, -1).map(l => l.lat + ',' + l.lon).join('|')) : '') : '';
  return `<button class="back" data-tab="rutas">‹ Volver a rutas</button><h1>${esc(r.nombre || r.zona)}</h1>
  <p class="sub">${esc(r.equipo)} · ${esc(r.zona)} · armada por ${esc(r.creador || '–')} el ${fechaCorta(r.fecha)} · ${h} de ${n} visitados</p>
  <p class="sub">Tiempo en locales: <b>${hm(n * minVisita())}</b> en total; faltan unos <b>${hm((n - h) * minVisita())}</b> (sin traslados). Equivale a ${Math.round(n * minVisita() / (ACT.venta[2] / DIAS * 60) * 100)}% de un día de venta.</p>
  ${mapa ? `<a class="btn primary block" href="${mapa}" target="_blank" rel="noopener">Ver recorrido en Google Maps (próximos ${pend.length})</a>` : '<p class="sub">Ruta completa.</p>'}
  <div class="stack">${ids.map((id, k) => { const l = LOC[id]; if (!l) return ''; const i = IDX[id] || {};
    return `<button class="item con-av" data-abrir="${l.id}"><span class="av" aria-hidden="true" style="--h:${TONO[l.fam] ?? 190}">${k + 1}</span><span class="cuerpo"><span class="row between"><strong>${esc(l.n)}</strong>${i.ult ? chip(EST[i.ult.resultado]) : ''}</span>
      <span class="sub">${esc(l.tipoN)}${l.dir ? ' · ' + esc(l.dir) : ''}</span></span></button>`; }).join('')}</div>
  <button class="btn block" data-agregar="1">¿Un local que no está? Agrégalo y haz el sondeo</button>
  ${r.equipo === YO.equipo ? `<button class="btn block danger" data-cerrar-ruta="${esc(r.id)}">Cerrar ruta (libera los locales que faltan)</button>` : ''}`;
}

/* ---------- pantalla: Plan (horas, pronóstico y planes A–D) ----------
   Cada visita suma su tiempo en el local a "Venta en terreno" (cronómetro). El resto de las actividades
   se registra a mano en minutos. Los traslados no cuentan. La meta es 30 h por persona a la semana. */
const lunesDe = d => { const x = new Date(d + 'T00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return iso(x); };
const hm = min => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min'; };
const h1 = min => (min / 60).toFixed(1).replace('.', ',') + ' h';
function minutosDe(persona, desde, hasta) { // {venta, produccion, ...} en minutos, para una persona (o todos si persona es null)
  const t = Object.fromEntries(ACTIVIDADES.map(a => [a[0], 0]));
  const dentro = f => { const d = String(f).slice(0, 10); return d >= desde && (!hasta || d <= hasta); };
  Store.datos.visitas.forEach(v => { if (!String(v.id).startsWith('ext-') && (!persona || v.vendedor === persona) && dentro(v.fecha)) t.venta += minutosVisita(v); });
  (Store.datos.horas || []).forEach(h => { if ((!persona || h.vendedor === persona) && dentro(h.fecha) && t[h.actividad] != null) t[h.actividad] += +h.minutos || 0; });
  return t;
}
const total = t => Object.values(t).reduce((a, b) => a + b, 0);
// Planes por etapas (escala de elegibilidad): se parte por lo que mejor respondió en terreno y se avanza
// cuando el plan se agota. Las comunas del grupo + Providencia son el núcleo; después, polos cerca de metro.
const PLANES = [
  {k: 'A', nombre: 'Núcleo validado', por: 'Las comunas con mejor recibimiento en terreno (80% o más receptivos).', semanas: 'Semanas 1 y 2',
    puntos: [['comuna', 'Peñalolén'], ['comuna', 'Colina']]},
  {k: 'B', nombre: 'Núcleo ampliado', por: 'La Reina y Providencia, cerca del metro (Línea 1).', semanas: 'Semanas 2 y 3',
    puntos: [['comuna', 'La Reina'], ['metro', 'Manuel Montt', 'Providencia'], ['metro', 'Pedro de Valdivia', 'Providencia'], ['metro', 'Los Leones', 'Providencia']]},
  {k: 'C', nombre: 'Ajustado', por: 'Las Condes solo en comercio de calle (no paseos ni sucursales, donde nadie decide) y Ñuñoa.', semanas: 'Semana 4',
    puntos: [['metro', 'Manquehue', 'Las Condes'], ['metro', 'Los Dominicos', 'Las Condes'], ['metro', 'Ñuñoa', 'Ñuñoa'], ['metro', 'Plaza Egaña', 'Ñuñoa']]},
  {k: 'D', nombre: 'Expansión cerca de metro', por: 'Polos comerciales lejanos para completar las horas, a pasos de una estación.', semanas: 'Semanas 5 y 6',
    puntos: [['metro', 'Santa Lucía', 'Santiago'], ['metro', 'Patronato', 'Recoleta'], ['metro', 'San Miguel', 'San Miguel'], ['metro', 'Bellavista de La Florida', 'La Florida'], ['metro', 'Plaza de Maipú', 'Maipú'], ['metro', 'Plaza de Puente Alto', 'Puente Alto']]}
];
const comunasPlan = p => [...new Set(p.puntos.map(x => x[0] === 'comuna' ? x[1] : x[2]))];
const zonaDePunto = x => x[0] === 'comuna' ? x[1] : 'Metro ' + x[1] + ' (' + x[2] + ')';
function estadoPlan(p) { // visitas y % receptivo en las comunas del plan; "agotado" con 15+ visitas y menos de 40%
  const cs = comunasPlan(p), V = Store.datos.visitas.filter(v => v.resultado !== 'control' && cs.includes(v.comuna));
  const r = V.filter(v => +v.recibimiento), si = r.filter(v => +v.recibimiento >= 4).length;
  const libres = p.puntos.reduce((a, x) => { const z = ZONAS[zonaDePunto(x)]; return z ? a + z.locales.filter(l => l.fam !== 'novisitar' && !CADENAS.test(l.n) && !(IDX[l.id] && IDX[l.id].ult) && !RUTA_DE[l.id]).length : a; }, 0);
  const bajadas = p.puntos.filter(x => ZONAS[zonaDePunto(x)]).length;
  return {n: V.length, pct: r.length ? Math.round(si / r.length * 100) : null, libres, bajadas, agotado: (r.length >= 15 && si / r.length < 0.4) || (bajadas === p.puntos.length && libres < 20)};
}
// rubros donde conviene enfocarse: 60% o más receptivos con al menos 3 visitas (si no hay datos, todos)
function rubrosFoco() {
  const g = {}; Store.datos.visitas.forEach(v => { const k = Object.keys(FAM).find(f => FAM[f] === v.familia); if (!k || !+v.recibimiento) return; const x = g[k] || (g[k] = [0, 0]); x[0]++; if (+v.recibimiento >= 4) x[1]++; });
  const f = Object.keys(g).filter(k => g[k][0] >= 3 && g[k][1] / g[k][0] >= 0.6);
  return f.length ? f : null;
}
function minPorVisitaReal() { // promedio medido con el cronómetro (si hay 5+ visitas cronometradas)
  const m = Store.datos.visitas.filter(v => +v.minutos > 0 && v.resultado !== 'control').map(v => +v.minutos);
  return m.length >= 5 ? m.reduce((a, b) => a + b, 0) / m.length : null;
}
function bajarMetro(est, comuna) {
  const nombre = 'Metro ' + est + ' (' + comuna + ')';
  S.cargandoZona = true; render(); toast('Bajando locales a 800 m de ' + est + '…');
  // la estación se busca por nombre en OpenStreetMap, dentro del Gran Santiago
  const caja = '(-33.75,-70.95,-33.25,-70.45)', e = est.replace(/["\\]/g, '');
  bajarZona(nombre, '(around.e:800)', `(nwr["railway"="station"]["name"="${e}"]${caja};nwr["public_transport"="station"]["name"="${e}"]${caja};)->.e;`)
    .then(async l => {
      if (!l.length) return toast('No encontré locales cerca de ' + est + '.');
      l.forEach(x => x.zona = comuna); // para el sondeo y las estadísticas cuenta la comuna, no la estación
      // Overture: los negocios de la comuna a 800 m de la estación (su ubicación = mediana de lo que trajo OSM)
      const med = a => a.sort((x, y) => x - y)[a.length >> 1];
      const centro = {lat: med(l.map(x => x.lat)), lon: med(l.map(x => x.lon))};
      const ovt = (await localesOverture(comuna)).filter(o => metros(centro, o) <= 800);
      const todos = juntar(l, ovt);
      await guardarZona(nombre, todos); S.tab = 'locales'; S.plan = false;
      toast(todos.length + ' locales cerca de ' + est + ' guardados' + (ovt.length ? ' (' + (todos.length - l.length) + ' de Overture).' : '.'));
    })
    .catch(() => toast('No se pudo bajar la lista. Revisa la señal e inténtalo de nuevo.'))
    .finally(() => { S.cargandoZona = false; render(); });
}
function vPlan() {
  if (!('hAct' in S.b)) S.b = {hAct: 'produccion', hMin: '', hFecha: hoy(), hNota: ''};
  const hoyS = hoy(), lun = lunesDe(hoyS);
  const sem = minutosDe(YO.nombre, lun), dia = minutosDe(YO.nombre, hoyS, hoyS), tS = total(sem), tD = total(dia);
  const pct = (a, b) => Math.min(100, Math.round(a / b * 100));
  let h = `<h1>Plan</h1><p class="sub">Meta: <b>${META_SEMANA} h por persona a la semana</b>, unas ${META_DIA} h diarias de lunes a viernes. Los traslados no cuentan.</p>`;
  if (!YO.nombre) return h + '<p class="sub">Primero escribe tu nombre en Hoy.</p>';
  h += `<div class="card"><div class="row between"><h2>Tu semana</h2><span class="sub">desde el lunes ${fechaCorta(lun)}</span></div>
    <div class="stats"><div class="stat"><b>${h1(tS)}</b><span>de ${META_SEMANA} h esta semana</span></div><div class="stat"><b>${h1(tD)}</b><span>de ${META_DIA} h hoy</span></div></div>
    <div class="track"><div class="fill" style="width:${pct(tS, META_SEMANA * 60)}%"></div></div>
    ${ACTIVIDADES.map(([k, n, meta]) => `<div class="bar"><div><div>${n}</div><div class="track"><div class="fill" style="width:${pct(sem[k], meta * 60)}%"></div></div></div><b>${h1(sem[k]).replace(' h', '')}/${meta}</b></div>`).join('')}
    <p class="sub">Venta en terreno se suma sola: cada visita cuenta el tiempo desde que abres la ficha hasta que guardas.</p></div>`;
  h += `<div class="card"><h2>Registrar tiempo</h2>
    ${sel('hAct', 'Actividad', ACTIVIDADES.map(a => [a[0], a[1]]))}
    <div class="opts">${[15, 30, 45, 60, 90, 120].map(m => `<button class="opt" aria-pressed="${String(S.b.hMin) === String(m)}" data-hmin="${m}">${hm(m)}</button>`).join('')}</div>
    <div class="row">${inp('hMin', 'Minutos', 'number', 'min="1" max="600" inputmode="numeric"')}${inp('hFecha', 'Día', 'date')}</div>
    ${inp('hNota', 'Qué hiciste (opcional)', 'text', 'placeholder="ej. 12 tarjetas armadas, diseño logo de Umara"')}
    <button class="btn primary block" data-guardar-hora="1">Guardar tiempo</button></div>`;
  // equipo: horas de la semana por integrante
  const gente = [...new Set(Store.datos.visitas.filter(v => !String(v.id).startsWith('ext-')).map(v => v.vendedor).concat((Store.datos.horas || []).map(x => x.vendedor)).filter(Boolean))];
  if (gente.length) h += `<div class="card"><h2>El grupo esta semana</h2><table><thead><tr><th>Integrante</th><th class="n">Horas</th><th class="n">% de 30 h</th></tr></thead><tbody>${gente.map(p => { const t = total(minutosDe(p, lun)); return [p, t]; }).sort((a, b) => b[1] - a[1])
    .map(([p, t]) => `<tr><td>${esc(p)}</td><td class="n">${h1(t)}</td><td class="n">${pct(t, META_SEMANA * 60)}%</td></tr>`).join('')}</tbody></table></div>`;
  // pronóstico
  const real = minPorVisitaReal(), sc = [['Pesimista', 20], ['Base', SUP.conversion], ['Optimista', 50]].map(([n, c]) => [n, c, pronostico(SUP, c)]);
  const b = pronostico(SUP, SUP.conversion), g = SUP.integrantes * SUP.semanas, cap = SUP.topeImpresion * DIAS, uSem = b.unidades * SUP.integrantes;
  const ok = (necesita, tiene) => chip(necesita <= tiene ? ['Cabe', 'c-ok'] : ['No alcanza', 'c-bad']);
  h += `<div class="card"><h2>Pronóstico</h2><p class="sub">Con ${ACT.venta[2]} h de venta por persona a la semana. ${real ? `Tiempo medido por visita: <b>${Math.round(real)} min</b>.` : 'Los minutos por visita son estimados hasta tener 5 visitas cronometradas.'}</p>
    <table><thead><tr><th></th>${sc.map(x => `<th class="n">${x[0]}<br><small>${x[1]}% cierra</small></th>`).join('')}</tr></thead><tbody>
    <tr><td>Visitas por persona/semana</td>${sc.map(x => `<td class="n">${Math.round(x[2].visitas)}</td>`).join('')}</tr>
    <tr><td>Interesados</td>${sc.map(x => `<td class="n">${Math.round(x[2].interesados)}</td>`).join('')}</tr>
    <tr><td>Ventas por persona/semana</td>${sc.map(x => `<td class="n">${x[2].ventas.toFixed(1).replace('.', ',')}</td>`).join('')}</tr>
    <tr><td>Ventas del grupo (${SUP.semanas} semanas)</td>${sc.map(x => `<td class="n">${Math.round(x[2].ventas * g)}</td>`).join('')}</tr>
    <tr><td>Ingresos del grupo</td>${sc.map(x => `<td class="n">$${Math.round(x[2].ingresos * g / 1000).toLocaleString('es-CL')} mil</td>`).join('')}</tr></tbody></table>
    <div class="label">¿Alcanzan las horas? (escenario base, por persona)</div>
    <div class="row between"><span>Producción y armado: ${hm(b.minProduccion)} de ${ACT.produccion[2]} h</span>${ok(b.minProduccion, ACT.produccion[2] * 60)}</div>
    <div class="row between"><span>Personalización y chips: ${hm(b.minPersonalizacion)} de ${ACT.personalizacion[2]} h</span>${ok(b.minPersonalizacion, ACT.personalizacion[2] * 60)}</div>
    <div class="row between"><span>Instalación y entrega: ${hm(b.minInstalacion)} de ${ACT.instalacion[2]} h</span>${ok(b.minInstalacion, ACT.instalacion[2] * 60)}</div>
    <div class="row between"><span>Impresión del grupo: ${Math.round(uSem)} tarjetas/semana de ${cap} (tope ${SUP.topeImpresion}/día)</span>${ok(uSem, cap)}</div>
    <p class="sub">Entrega estimada: ${SUP.demoraImpresion} días hábiles de impresión después de la venta. El grupo necesita unas <b>${Math.round(b.visitas * g).toLocaleString('es-CL')} visitas</b> en ${SUP.semanas} semanas: por eso los planes C y D.</p>
    <details><summary>Ajustar supuestos</summary><div class="stack">
      ${[['interes', '% interesados (sondeo: 39%)'], ['conversion', '% de interesados que compra'], ['personalizada', '% de ventas personalizadas (sondeo: 54%)'], ['precio', 'Precio promedio ($)'],
         ['minNo', 'Min. visita sin interés'], ['minInteres', 'Min. visita con interés'], ['minSeguimiento', 'Min. seguimiento'], ['minCierre', 'Min. cierre de venta'],
         ['unidadesVenta', 'Tarjetas por venta'], ['minArmado', 'Min. armado por tarjeta'], ['minProgramar', 'Min. programar chip'], ['minDiseno', 'Min. diseño personalizado'], ['minInstalar', 'Min. instalación'],
         ['demoraImpresion', 'Días hábiles de impresión'], ['topeImpresion', 'Tope de la máquina (tarjetas/día)'], ['integrantes', 'Integrantes'], ['semanas', 'Semanas']]
        .map(([k, t]) => `<label class="f">${t}<input type="number" step="any" data-sup="${k}" value="${SUP[k]}"></label>`).join('')}
      <button class="btn small" data-sup-reset="1">Volver a los valores base</button></div></details></div>`;
  // planes A–D
  const est = PLANES.map(estadoPlan), activo = PLANES.findIndex((p, i) => !est[i].agotado);
  h += `<h2>Planes por etapas</h2><p class="sub">Se parte por el plan A y se pasa al siguiente cuando se agota: 15 o más visitas con menos de 40% receptivos, o menos de 20 locales libres en sus zonas. ${rubrosFoco() ? 'Rubros foco según el sondeo: <b>' + rubrosFoco().map(f => FAM[f]).join(', ') + '</b>.' : ''}</p>`;
  h += PLANES.map((p, i) => { const e = est[i];
    return `<div class="card"><div class="row between"><h2>Plan ${p.k}: ${p.nombre}</h2>${i === activo ? chip(['En curso', 'c-brand']) : e.agotado ? chip(['Agotado', 'c-idle']) : chip([p.semanas, 'c-idle'])}</div>
      <p class="sub">${p.por}</p>
      <p class="sub">${e.n} visitas${e.pct != null ? ' · ' + e.pct + '% receptivos' : ''}${e.bajadas ? ' · ' + e.libres + ' locales libres en ' + e.bajadas + ' zona(s) bajada(s)' : ''}</p>
      <div class="opts">${p.puntos.map(x => { const z = zonaDePunto(x), tiene = !!ZONAS[z];
        return `<button class="opt" aria-pressed="${ZONA === z}" ${x[0] === 'comuna' ? `data-plan-comuna="${esc(x[1])}"` : `data-plan-metro="${esc(x[1])}" data-plan-comuna-metro="${esc(x[2])}"`} ${S.cargandoZona ? 'disabled' : ''}>${x[0] === 'metro' ? 'Ⓜ ' : ''}${esc(x[1])}${tiene ? ' ✓' : ''}</button>`; }).join('')}</div></div>`; }).join('');
  return h + '<p class="sub">Toca una comuna o estación para bajar sus locales (✓ = ya está en el teléfono) y después arma la ruta en Rutas.</p>';
}

/* ---------- pantalla: Guion (para ensayar antes de salir) ---------- */
function vGuion() {
  const ops = (obj, sel) => Object.entries(obj).map(([v, t]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${t}</option>`).join('');
  const fams = Object.fromEntries(Object.entries(FAM).filter(([k]) => k !== 'novisitar'));
  const ej = {local: 'su local', resenas: 23, nota: '3.8', rival: 'El local más visible de la cuadra', resenasRival: 310};
  const obj = Object.keys(G).filter(k => k.startsWith('objecion:')).sort().map(k => { const p = G[k].split('→'); return `<details><summary>"${esc(p[0].trim())}"</summary><p>${esc((p[1] || '').trim())}</p></details>`; }).join('');
  return `<h1>Guion</h1><p class="sub">Para ensayar antes de salir. En la ficha de cada local aparece ya armado con sus números.</p>
  <div class="row"><label class="f">Familia<select id="g-f">${ops(fams, S.gf)}</select></label><label class="f">Situación<select id="g-s">${ops(SITS, S.gs)}</select></label></div>
  <div class="card"><div class="label">Qué decir</div><div class="quote">${guionHTML(S.gf, S.gs, ej)}</div></div>
  <div class="card"><h2>Si te dicen…</h2>${obj}</div>
  <div class="card"><h2>La frase que le dejas al local</h2><div class="quote"><p>${txt('frase:staff')}</p></div></div>
  <div class="card"><h2>Lo que no se ofrece</h2><p class="sub">Nada de descuentos o regalos a cambio de reseñas, ni pedirlas solo a clientes contentos. Google lo prohíbe y puede borrarlas.</p></div>
  <p class="sub">${Store.cfg ? 'Estos textos se editan en la pestaña "Guiones" de la hoja de Google.' : 'Al conectar la hoja de Google, estos textos se podrán editar en su pestaña "Guiones".'}</p>`;
}

/* ---------- estadísticas del sondeo (etapa 4) ----------
   "Receptivo" = recibió el producto con 4 o 5. Sirve para ver en qué tipo de local, comuna o antigüedad
   conviene enfocarse. Con menos de 3 visitas un grupo no se destaca: sería ruido. */
const prom = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
function agrupar(V, clave) {
  const g = {};
  V.forEach(v => { [].concat(clave(v)).forEach(k => { if (!k) return; const x = g[k] || (g[k] = {n: 0, rec: [], tra: [], ven: 0}); x.n++; if (+v.recibimiento) x.rec.push(+v.recibimiento); if (+v.trato) x.tra.push(+v.trato); if (v.resultado === 'vendido') x.ven++; }); });
  return Object.entries(g).map(([k, x]) => ({k, n: x.n, pct: x.rec.length ? Math.round(x.rec.filter(r => r >= 4).length / x.rec.length * 100) : null, rec: prom(x.rec), tra: prom(x.tra), ven: x.ven}))
    .sort((a, b) => b.n - a.n);
}
const anios = v => { const a = +v.antiguedad; return v.antiguedad === '' || v.antiguedad == null || isNaN(a) ? 'Sin dato' : a < 2 ? 'Menos de 2 años' : a < 5 ? '2 a 4 años' : a < 10 ? '5 a 9 años' : '10 años o más'; };
const num1 = x => x == null ? '–' : x.toFixed(1).replace('.', ',');
function tablaSondeo(titulo, filas, max) {
  filas = filas.slice(0, max || 12);
  return `<div class="card"><h2>${titulo}</h2>${filas.length ? `<table><thead><tr><th></th><th class="n">Visitas</th><th class="n">% receptivo</th><th class="n">Recib.</th><th class="n">Trato</th><th class="n">Ventas</th></tr></thead><tbody>${filas.map(f =>
    `<tr><td>${esc(f.k)}</td><td class="n">${f.n}</td><td class="n">${f.pct == null ? '–' : f.pct + '%'}</td><td class="n">${num1(f.rec)}</td><td class="n">${num1(f.tra)}</td><td class="n">${f.ven}</td></tr>`).join('')}</tbody></table>` : '<p class="sub">Sin datos todavía.</p>'}</div>`;
}
// Cuánto pagarían: promedio y mediana (la mediana no se deja llevar por una respuesta muy alta o muy baja)
const pesos = n => '$' + Math.round(n).toLocaleString('es-CL');
function mediana(a) { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function precioHTML(V) {
  const conPrecio = V.filter(v => +v.precioDispuesto > 0);
  if (!conPrecio.length) return '<div class="card"><h2>Cuánto pagarían</h2><p class="sub">Se llena con "¿Cuánto estaría dispuesto a pagar?" del sondeo.</p></div>';
  const fila = (k, a) => `<tr><td>${esc(k)}</td><td class="n">${a.length}</td><td class="n">${pesos(prom(a))}</td><td class="n">${pesos(mediana(a))}</td><td class="n">${pesos(Math.min(...a))} a ${pesos(Math.max(...a))}</td></tr>`;
  const g = {}; conPrecio.forEach(v => (g[v.familia] = g[v.familia] || []).push(+v.precioDispuesto));
  const todos = conPrecio.map(v => +v.precioDispuesto);
  return `<div class="card"><h2>Cuánto pagarían</h2><table><thead><tr><th></th><th class="n">Resp.</th><th class="n">Promedio</th><th class="n">Mediana</th><th class="n">Rango</th></tr></thead><tbody>
    ${fila('Todos', todos)}${Object.entries(g).sort((a, b) => b[1].length - a[1].length).map(([k, a]) => fila(k, a)).join('')}</tbody></table>
    <p class="sub">La mediana es el valor del medio: sirve más que el promedio si alguien dijo un precio muy alto o muy bajo.</p></div>`;
}
function vSondeo(V) {
  V = V.filter(v => v.resultado !== 'control');
  const porTipo = agrupar(V, v => v.tipo), foco = porTipo.filter(f => f.n >= 3 && f.pct != null).sort((a, b) => b.pct - a.pct || b.n - a.n).slice(0, 3);
  const horas = horasDe(V), resp = {};
  V.forEach(v => { if (v.horaTranquila) resp[v.horaTranquila] = (resp[v.horaTranquila] || 0) + 1; });
  const vendidas = {}; V.filter(v => v.resultado === 'vendido').forEach(v => { const k = (v.formato || '–') + ' · ' + (v.version || '–'); vendidas[k] = (vendidas[k] || 0) + (+v.cantidad || 1); });
  return `<div class="card"><h2>Dónde enfocarse</h2>${foco.length ? `<p>Los tipos de local que mejor reciben el producto:</p>${foco.map(f => `<div class="row between"><span>${esc(f.k)}</span>${chip([f.pct + '% receptivo · ' + f.n + ' visitas', 'c-ok'])}</div>`).join('')}`
    : '<p class="sub">Aparece cuando haya al menos 3 visitas con sondeo de un mismo tipo de local.</p>'}<p class="sub">"Receptivo": recibió el producto con 4 o 5. Recib. y Trato son promedios de 1 a 5.</p></div>
  ${tablaSondeo('Por familia', agrupar(V, v => v.familia))}
  ${tablaSondeo('Por tipo exacto', porTipo)}
  ${tablaSondeo('Por comuna', agrupar(V, v => v.comuna || 'Sin comuna'))}
  ${tablaSondeo('Por años del local', agrupar(V, anios))}
  ${tablaSondeo('Por cómo es el local', agrupar(V, v => String(v.rasgos || '').split(', ').filter(Boolean)))}
  ${tablaSondeo('Por integrante', agrupar(V, v => v.vendedor || 'Sin nombre'))}
  ${tablaSondeo('Por equipo', agrupar(V, v => v.equipo || 'Sin equipo'))}
  <div class="card"><h2>Horas con menos gente</h2>${horas.length ? `<table><thead><tr><th>Bloque</th><th class="n">Visitas</th><th>Gente (promedio)</th></tr></thead><tbody>${horas.map(([b, p, n]) => `<tr><td>${esc(b)}</td><td class="n">${n}</td><td>${GENTE[Math.round(p) - 1]}</td></tr>`).join('')}</tbody></table>`
    : '<p class="sub">Se llena con "¿Cuánta gente había?" de cada visita.</p>'}
    ${Object.keys(resp).length ? `<p class="sub">Lo que dijeron los locales: ${Object.entries(resp).sort((a, b) => b[1] - a[1]).map(([k, n]) => esc(k) + ' (' + n + ')').join(', ')}.</p>` : ''}</div>
  ${precioHTML(V)}
  <div class="card"><h2>Qué se vendió</h2>${Object.keys(vendidas).length ? Object.entries(vendidas).map(([k, n]) => `<div class="row between"><span>${esc(k)}</span><b>${n}</b></div>`).join('') : '<p class="sub">Aparece con la primera venta.</p>'}</div>`;
}

/* ---------- pantalla: Resumen ---------- */
function vResumen() {
  const todas = Store.datos.visitas;
  const V = S.ver === 'yo' ? todas.filter(v => v.vendedor === YO.nombre) : S.ver === 'equipo' ? todas.filter(v => YO.equipo && v.equipo === YO.equipo) : todas, ventas = V.filter(v => v.resultado === 'vendido'), locs = new Set(V.map(v => v.localId)).size;
  const ingresos = ventas.reduce((a, v) => a + (+v.precio || 0), 0), mot = {}, fam = {};
  V.forEach(v => { if (v.resultado === 'no' && v.motivo) mot[v.motivo] = (mot[v.motivo] || 0) + 1; });
  const vistos = new Set(V.map(v => v.localId)); // "Por familia" y "Casos" respetan el filtro de arriba
  for (const id in IDX) { const x = IDX[id], l = LOC[id]; if (!l || !vistos.has(id)) continue; const f = fam[l.fam] || (fam[l.fam] = [0, 0]); f[0]++; if (x.venta) f[1]++; }
  const mm = Object.entries(mot).sort((a, b) => b[1] - a[1]), max = mm.length ? mm[0][1] : 1;
  const casos = Object.keys(IDX).filter(id => IDX[id].venta && LOC[id] && vistos.has(id)).map(id => [LOC[id].n, IDX[id].venta.resenas, IDX[id].control ? IDX[id].control.resenas : 'pendiente']);
  const verOpt = (k, t) => `<button class="opt" aria-pressed="${S.ver === k}" data-ver="${k}">${t}</button>`;
  return `<h1>Resumen</h1>
  <div class="opts">${verOpt('grupo', 'Todo el grupo')}${verOpt('equipo', 'Mi equipo')}${verOpt('yo', 'Solo yo')}</div>
  <div class="stats"><div class="stat"><b>${locs}</b><span>locales visitados</span></div><div class="stat"><b>${ventas.length}</b><span>ventas</span></div>
  <div class="stat"><b>${locs ? Math.round(ventas.length / locs * 100) : 0}%</b><span>de los locales visitados compró</span></div><div class="stat"><b>$${ingresos.toLocaleString('es-CL')}</b><span>ingresos</span></div></div>
  ${vSondeo(V)}
  <div class="card"><h2>Por qué dicen que no</h2>${mm.map(([k, n]) => `<div class="bar"><div><div>${esc(k)}</div><div class="track"><div class="fill" style="width:${n / max * 100}%"></div></div></div><b>${n}</b></div>`).join('') || '<p class="sub">Todavía no hay rechazos registrados.</p>'}</div>
  <div class="card"><h2>Reseñas antes y después</h2>${casos.length ? `<table><thead><tr><th>Local</th><th class="n">Antes</th><th class="n">Después</th></tr></thead><tbody>${casos.map(c => `<tr><td>${esc(c[0])}</td><td class="n">${esc(c[1])}</td><td class="n">${esc(c[2])}</td></tr>`).join('')}</tbody></table>` : '<p class="sub">Aparecen aquí al registrar la primera venta.</p>'}</div>
  <div class="card"><h2>Respaldo</h2><p class="sub">Descarga todas las visitas en un archivo que Excel abre directo.</p>
    <button class="btn block" data-csv="1">Descargar visitas (CSV)</button></div>
  <div class="card"><h2>Hoja de Google</h2>${Store.cfg
    ? `<p class="sub">Conectada. Cada visita se envía sola a la hoja; los Excel se descargan desde ahí.</p><div class="row"><button class="btn small" data-sync="1">Sincronizar ahora</button><button class="btn small danger" data-desconectar="1">Desconectar</button></div>`
    : `<p class="sub">Pega la dirección que te dio Google al publicar el puente y la clave del menú "LinkPoint > Ver clave" (en hojas antiguas, "Ventas NFC > Ver clave").</p>${inp('cfgUrl', 'Dirección del puente', 'url', 'placeholder="https://script.google.com/macros/s/…/exec"')}${inp('cfgClave', 'Clave', 'password', 'autocomplete="off"')}<button class="btn primary block" data-conectar="1">Conectar</button>`}
    ${Store.cfg ? '' : S.borrar ?`<p class="sub">Esto borra todas las visitas y los locales agregados de este navegador. No se puede deshacer.</p><div class="row"><button class="btn danger" data-borrar="si">Sí, borrar todo</button><button class="btn" data-borrar="no">Cancelar</button></div>` : `<button class="btn block danger" data-borrar="pedir">Borrar datos de prueba</button>`}</div>`;
}

/* ---------- dibujar ---------- */
const TABS = [['hoy', 'Hoy', '<path d="M4 7h16M4 12h16M4 17h10"/>'], ['locales', 'Locales', '<path d="M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10z"/><circle cx="12" cy="11" r="2"/>'],
  ['rutas', 'Rutas', '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6"/>'], ['plan', 'Plan', '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>'],['guion', 'Guion', '<path d="M5 5h14v10H9l-4 4z"/>'], ['resumen', 'Resumen', '<path d="M5 19V10M12 19V5M19 19v-7"/>']];
function render() {
  const l = S.localId && LOC[S.localId];
  const ruta = S.rutaId && (Store.datos.rutas || []).find(r => r.id === S.rutaId);
  $('#view').innerHTML = l ? (S.diag ? vDiag(l) : vFicha(l)) : S.agregando ? vAgregar() : S.google ? vGoogle() : S.zonas ? vZonas() : ruta ? vRuta(ruta) : ({hoy: vHoy, locales: vLocales, rutas: vRutas, plan: vPlan, guion: vGuion, resumen: vResumen}[S.tab])();
  $('#tabs').innerHTML = TABS.map(t => `<button data-tab="${t[0]}" ${S.tab === t[0] && !l && !S.agregando && !S.zonas && !S.google && !ruta ?'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${t[2]}</svg>${t[1]}</button>`).join('');
}
function ir(tab) { S.tab = tab; S.localId = null; S.paso = null; S.agregando = false; S.zonas = false; S.diag = false; S.rutaId = null; S.editYo = false; S.google = false; S.borrar = false; render(); window.scrollTo(0, 0); }
function abrir(id) {
  const i = IDX[id] || {};
  S.localId = id; S.paso = null; S.agregando = false; S.diag = false;
  S.t0 = Date.now(); // cronómetro: el tiempo en el local (de abrir la ficha a guardar) se registra solo
  S.b = {nota: i.nota ?? '', resenas: i.resenas ?? '', perfil: i.perfil || '', nfc: !!i.nfc, nfcNota: i.nfcNota || '', enc1: ENC1[0], enc2: ENC2[0], enc3: '', cantidad: 1, precio: '', formato: '', version: '', volverFecha: masDias(1), volverHora: '16:00', quien: '', notaTxt: '', motivo: '',
    trato: '', recibimiento: '', gente: '', precioDispuesto: '', antiguedad: i.antiguedad || '', horaTranquila: i.horaTranquila || '', rasgos: i.rasgos || ''};
  render(); window.scrollTo(0, 0);
}

function guardarVisita(resultado) {
  const l = LOC[S.localId], b = S.b, ahora = new Date();
  if (resultado === 'vendido' && b.resenas === '') return toast('Anota cuántas reseñas tiene hoy: es el "antes".');
  if (resultado === 'control' && b.resenas === '') return toast('Anota arriba cuántas reseñas tiene hoy.');
  if (resultado === 'no' && !b.motivo) return toast('Marca el motivo principal.');
  if ((resultado === 'volver' || resultado === 'perfil') && !b.volverFecha) return toast('Falta el día para volver.');
  if (!YO.nombre) { toast('Primero escribe tu nombre: va en cada visita.'); return ir('hoy'); }
  const sondeo = resultado !== 'control';
  if (sondeo && (!b.trato || !b.recibimiento)) return toast('Marca arriba el trato y cómo recibió el producto (sondeo).');
  const agenda = resultado === 'volver' || resultado === 'perfil';
  Store.agregarVisita({
    id: String(ahora.getTime()), fecha: iso(ahora) + ' ' + pad(ahora.getHours()) + ':' + pad(ahora.getMinutes()),
    localId: l.id, local: l.n, familia: FAM[l.fam], tipo: l.tipoN, direccion: l.dir || '', resultado,
    motivo: resultado === 'no' ? b.motivo : '',
    volverFecha: agenda ? b.volverFecha : '', volverHora: resultado === 'volver' ? b.volverHora : '', quien: agenda ? b.quien : '',
    notaGoogle: b.nota, resenas: b.resenas, perfil: b.perfil, nfc: b.nfc ? 'sí' : 'no',
    cantidad: resultado === 'vendido' ? b.cantidad : '', precio: resultado === 'vendido' ? b.precio : '', formato: resultado === 'vendido' ? b.formato : '',
    nota: resultado === 'perfil' ? [b.pIniciado ? 'perfil iniciado' : '', b.pVerif ? 'verificación solicitada' : ''].filter(Boolean).join(', ') : b.notaTxt,
    encuesta1: resultado === 'no' && b.enc1 !== ENC1[0] ? b.enc1 : '', encuesta2: resultado === 'no' && b.enc2 !== ENC2[0] ? b.enc2 : '', encuesta3: resultado === 'no' ? b.enc3 : '',
    nfcNota: b.nfc ? b.nfcNota : '',
    // columnas nuevas de LinkPoint: van AL FINAL, en el mismo orden que COLS del puente
    vendedor: YO.nombre, equipo: YO.equipo, comuna: comunaDe(l),
    trato: sondeo ? b.trato : '', recibimiento: sondeo ? b.recibimiento : '', gente: sondeo ? b.gente : '',
    antiguedad: b.antiguedad, horaTranquila: b.horaTranquila, rasgos: b.rasgos,
    version: resultado === 'vendido' ? b.version : '',
    precioDispuesto: sondeo ? String(b.precioDispuesto || '').replace(/\D/g, '') : '', // 2026-11-30: lo que el local pagaría
    // 2026-12-01: minutos en el local; si el cronómetro no sirve (ficha abierta mucho rato), se usa el estimado
    minutos: (m => m >= 1 && m <= 90 ? m : TIEMPO_VISITA[resultado] || 10)(Math.round((Date.now() - (S.t0 || 0)) / 60000))
  });
  toast({vendido: 'Venta guardada. Control agendado para ' + DIAS_CONTROL + ' días más.', volver: 'Agendado. Aparecerá en Hoy ese día.', no: 'Guardado. El motivo se suma al resumen.', perfil: 'Seguimiento guardado.', control: 'Control guardado.'}[resultado]);
  if (S.rutaId) return volver(); // si venía de una ruta, sigue con el próximo local de la ruta
  ir(resultado === 'control' ? 'resumen' : 'locales');
}
function volver() { S.localId = null; S.paso = null; S.diag = false; render(); window.scrollTo(0, 0); }

// la comuna de la visita: la de la zona bajada; si no se sabe (lista original o "cerca de mí"), la que dijo la persona
const comunaDe = l => (l.zona && !/^Cerca/.test(l.zona) ? l.zona : '') || YO.comuna || '';

function descargarCSV() {
  const cols = ['fecha', 'local', 'familia', 'tipo', 'direccion', 'resultado', 'motivo', 'volverFecha', 'volverHora', 'quien', 'notaGoogle', 'resenas', 'perfil', 'nfc', 'cantidad', 'precio', 'formato', 'nota', 'localId', 'encuesta1', 'encuesta2', 'encuesta3', 'nfcNota',
    'vendedor', 'equipo', 'comuna', 'trato', 'recibimiento', 'gente', 'antiguedad', 'horaTranquila', 'rasgos', 'version', 'precioDispuesto', 'minutos'];
  const celda = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  // ";" como separador y una marca inicial (BOM) para que Excel en español lo abra bien con tildes
  const txt = '﻿' + [cols.join(';')].concat(Store.datos.visitas.map(v => cols.map(c => celda(v[c])).join(';'))).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], {type: 'text/csv;charset=utf-8'}));
  a.download = 'visitas-' + hoy() + '.csv'; document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- eventos ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab) return ir(d.tab);
  if (d.abrir) return abrir(d.abrir);
  if (d.paso !== undefined) {
    S.paso = d.paso || null;
    if (S.paso === 'vendido') { // parte con lo que recomienda "Qué ofrecerle"; se puede cambiar
      const l = LOC[S.localId], o = oferta(l, S.b, situacion(mezcla(l), !!mezcla(l).rival));
      if (!S.b.formato) S.b.formato = o.formato; if (!S.b.version) S.b.version = o.version;
    }
    return render();
  }
  if (d.volver) return volver();
  if (d.escala) { const [f, n] = d.escala.split(':'); S.b[f] = S.b[f] === n ? '' : n; return render(); }
  if (d.rasgo) { const r = new Set(String(S.b.rasgos || '').split(', ').filter(Boolean)); r.has(d.rasgo) ? r.delete(d.rasgo) : r.add(d.rasgo); S.b.rasgos = RASGOS.filter(t => r.has(t)).join(', '); return render(); }
  if (d.yo) { editarYo(); S.tab = 'hoy'; S.localId = null; S.agregando = false; S.rutaId = null; return render(); }
  if (d.guardarYo) {
    const n = (S.b.yoNombre || '').trim(); if (!n) return toast('Falta tu nombre.');
    YO = {nombre: n, equipo: (S.b.yoEquipo || '').trim() || n, comuna: (S.b.yoComuna || '').trim()};
    try { localStorage.setItem(CLAVE_YO, JSON.stringify(YO)); } catch (e) {}
    S.editYo = false; S.b = {}; render(); return toast('Listo, ' + n + '.');
  }
  if (d.ruta) { S.rutaId = d.ruta; S.localId = null; render(); return window.scrollTo(0, 0); }
  if (d.armar) return armarRuta();
  if (d.cerrarRuta) {
    const r = Store.datos.rutas.find(x => x.id === d.cerrarRuta); if (!r) return;
    Store.guardarRuta(Object.assign({}, r, {estado: 'cerrada'})); toast('Ruta cerrada. Los locales que faltaban quedan libres.'); return ir('rutas');
  }
  if (d.ver) { S.ver = d.ver; return render(); }
  if (d.hmin) { S.b.hMin = d.hmin; return render(); }
  if (d.guardarHora) {
    if (!YO.nombre) { toast('Primero escribe tu nombre.'); return ir('hoy'); }
    const m = Math.round(+S.b.hMin); if (!(m > 0 && m <= 600)) return toast('Escribe cuántos minutos (entre 1 y 600).');
    Store.agregarHora({id: 'h-' + Date.now(), fecha: S.b.hFecha || hoy(), vendedor: YO.nombre, equipo: YO.equipo, actividad: S.b.hAct, minutos: String(m), nota: (S.b.hNota || '').trim()});
    S.b = {hAct: S.b.hAct, hMin: '', hFecha: S.b.hFecha, hNota: ''}; render(); return toast(hm(m) + ' de ' + ACT[S.b.hAct][1].toLowerCase() + ' guardados.');
  }
  if (d.supReset) { SUP = Object.assign({}, SUPUESTOS_BASE); try { localStorage.removeItem('linkpoint-supuestos'); } catch (e) {} return render(); }
  if (d.planMetro) {
    const z = 'Metro ' + d.planMetro + ' (' + d.planComunaMetro + ')';
    if (ZONAS[z]) { elegirZona(z); toast('Zona: ' + z); return ir('locales'); }
    return bajarMetro(d.planMetro, d.planComunaMetro);
  }
  if (d.planComuna) {
    if (ZONAS[d.planComuna]) { elegirZona(d.planComuna); toast('Zona: ' + d.planComuna); return ir('locales'); }
    S.b = {comuna: d.planComuna}; return bajarComuna();
  }
  if (d.diag !== undefined) { S.diag = !!d.diag; render(); return window.scrollTo(0, 0); }
  if (d.motivo) { S.b.motivo = d.motivo; return render(); }
  if (d.google) return pedirGoogle();
  if (d.guardar) return guardarVisita(d.guardar);
  if (d.fam) { S.fam = d.fam; S.limite = 40; return render(); }
  if (d.zonas) { S.zonas = true; S.b = {comuna: ''}; render(); return window.scrollTo(0, 0); }
  if (d.bajarComuna) return bajarComuna();
  if (d.bajarCerca) return bajarCerca();
  if (d.zona) { elegirZona(d.zona); S.zonas = false; render(); window.scrollTo(0, 0); return toast('Zona: ' + d.zona); }
  if (d.borrarZona) {
    const n = d.borrarZona; delete ZONAS[n]; IDB.borrar(n).catch(() => {});
    if (ZONA === n) elegirZona(ZONA_ORIGINAL); else indexar();
    render(); return toast('Lista quitada de este teléfono.');
  }
  if (d.mas) { S.limite += 40; $('#lista').innerHTML = listaHTML(); return; }
  if (d.agregar) {
    const comuna = ZONA !== ZONA_ORIGINAL && !/^Cerca/.test(ZONA) ? ZONA : YO.comuna;
    S.agregando = true; S.localId = null; S.b = {aNombre: S.tab === 'locales' ? S.q : '', aFam: 'tiendas', aTipo: '', aDir: '', aComuna: comuna || ''}; render(); return window.scrollTo(0, 0);
  }
  if (d.cancelarAgregar) { S.agregando = false; render(); return window.scrollTo(0, 0); }
  if (d.guardarLocal) {
    const n = (S.b.aNombre || '').trim(); if (!n) return toast('Falta el nombre del local.');
    if (!YO.nombre) { toast('Primero escribe tu nombre y equipo.'); return ir('hoy'); }
    const tipo = (S.b.aTipo || '').trim() || FAM[S.b.aFam], comuna = (S.b.aComuna || '').trim();
    // si viene de "Google cerca", el id lleva el identificador de Google (lo único que se puede guardar)
    if (S.b.gId && LOC['gpl-' + S.b.gId]) { toast('Ese local ya está agregado.'); return abrir('gpl-' + S.b.gId); }
    const l = {id: S.b.gId ? 'gpl-' + S.b.gId : 'man-' + Date.now(), n, fam: S.b.aFam, tipo: tipo.toLowerCase(), tipoN: tipo, dir: (S.b.aDir || '').trim(), lat: S.pos ? S.pos.lat : null, lon: S.pos ? S.pos.lon : null, manual: true,
      creador: YO.nombre, equipo: YO.equipo, comuna, fecha: hoy(), zona: comuna}; // zona = comuna: la usan el sondeo y "Abrir en Google Maps"
    Store.agregarLocal(l); emparejar(); toast('Local agregado. Haz el sondeo aquí.'); return abrir(l.id);
  }
  if (d.googleCerca) { S.google = true; S.localId = null; render(); return window.scrollTo(0, 0); }
  if (d.cerrarGoogle) { S.google = false; render(); return window.scrollTo(0, 0); }
  if (d.buscarGoogle) return buscarGoogle();
  if (d.gpocas) { S.gPocas = d.gpocas; return render(); }
  if (d.gorden) { S.gOrden = d.gorden; return render(); }
  if (d.lpocas) { S.lPocas = d.lpocas; S.limite = 40; return render(); }
  if (d.desdeGoogle) {
    const g = GCERCA && GCERCA.lugares.find(x => x.id === d.desdeGoogle); if (!g) return;
    const comuna = ZONA !== ZONA_ORIGINAL && !/^Cerca/.test(ZONA) ? ZONA : YO.comuna;
    S.agregando = true; S.b = {aNombre: '', aFam: g.fam, aTipo: '', aDir: '', aComuna: comuna || '', gId: g.id, gNombre: g.nombre, gDir: g.dir, gTipo: g.tipoN};
    render(); return window.scrollTo(0, 0);
  }
  if (d.ubicar) {
    if (!navigator.geolocation) return toast('Este navegador no entrega ubicación. Busca por nombre o calle.');
    toast('Buscando tu ubicación…');
    navigator.geolocation.getCurrentPosition(p => { S.pos = {lat: p.coords.latitude, lon: p.coords.longitude}; S.limite = 40; render(); toast('Lista ordenada por cercanía.'); },
      () => toast('No se pudo obtener la ubicación. Revisa el permiso o busca por nombre o calle.'), {enableHighAccuracy: true, timeout: 10000});
    return;
  }
  if (d.csv) { if (!Store.datos.visitas.length) return toast('Todavía no hay visitas que descargar.'); return descargarCSV(); }
  if (d.conectar) {
    const url = (S.b.cfgUrl || '').trim(), clave = (S.b.cfgClave || '').trim();
    if (!/^https?:\/\//.test(url) || !clave) return toast('Faltan la dirección del puente y la clave.');
    toast('Probando la conexión…');
    Store.conectar(url, clave).then(() => { S.b = {}; render(); toast(Store.error ? 'Conectada, pero quedaron registros por enviar.' : 'Conectada a la hoja de Google.'); })
      .catch(err => toast(err.message === 'clave' ? 'La clave no coincide con la de la hoja.' : 'No se pudo conectar. Revisa la dirección y que el puente esté publicado para "Cualquier usuario".'));
    return;
  }
  if (d.sync) { toast('Sincronizando…'); Store.sincronizar().then(() => Store.error ? null : Store.bajar()).then(() => { render(); toast(Store.error ? 'Sin conexión. Se reintenta solo.' : 'Al día con la hoja.'); }).catch(() => toast('No se pudo leer la hoja.')); return; }
  if (d.desconectar) { Store.desconectar(); aviso(); render(); return toast('Desconectada. Los datos siguen en este navegador y en la hoja.'); }
  if (d.borrar) { if (d.borrar === 'si') { Store.borrarTodo(); toast('Datos borrados.'); } S.borrar = d.borrar === 'pedir'; return render(); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'buscar') { S.q = t.value; S.limite = 40; $('#lista').innerHTML = listaHTML(); return; }
  if (t.dataset.f) S.b[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value;
});
document.addEventListener('change', e => { // al salir de estos campos se redibuja para actualizar la comparación y los botones
  if (S.localId && ['resenas', 'perfil', 'nota', 'nfc', 'antiguedad'].includes(e.target.dataset.f)) render();
  if (e.target.id === 'r-n') { S.rN = +e.target.value; }
  if (e.target.id === 'r-fam') { S.rFam = e.target.value; render(); }
  if (e.target.id === 'r-foco') { S.rFoco = e.target.checked; }
  if (e.target.dataset.sup) { // supuestos del pronóstico: se guardan solo en este teléfono
    const v = parseFloat(e.target.value); if (!isNaN(v) && v >= 0) { SUP[e.target.dataset.sup] = v; try { localStorage.setItem('linkpoint-supuestos', JSON.stringify(SUP)); } catch (er) {} render(); }
  }
  if (e.target.id === 'g-fam') { S.gFam = e.target.value; }
  if (e.target.id === 'g-radio') { S.gRadio = +e.target.value; }
  if (e.target.id === 'g-f') { S.gf = e.target.value; render(); }
  if (e.target.id === 'g-s') { S.gs = e.target.value; render(); }
});

Store.cargar(); cargarGuiones(); indexar(); render(); aviso();
// Las listas de comunas guardadas en el teléfono se leen aparte porque tardan un poco más.
if (window.indexedDB) IDB.todas().then(zs => { (zs || []).forEach(z => ZONAS[z.nombre] = z); indexar(); if (!S.localId && !S.agregando) render(); }).catch(() => {});
// Al abrir: primero sube lo pendiente y después trae lo que haya en la hoja (por si se usó otro teléfono).
if (Store.cfg) Store.sincronizar().then(() => Store.error ? null : Store.bajar()).then(() => {
  if (!S.localId && !S.agregando && !S.editYo) render();
  // si hay textos base nuevos (ej. "Qué ofrecerle"), se suman a la pestaña Guiones sin tocar lo editado
  const hay = new Set((Store.datos.guiones || []).map(g => g.clave));
  if ((window.GUIONES_BASE || []).some(g => !hay.has(g[0]))) Store.enviarGuiones();
}).catch(() => {});
window.addEventListener('online', () => Store.sincronizar());
document.addEventListener('visibilitychange', () => { if (!document.hidden) Store.sincronizar(); });
})();
