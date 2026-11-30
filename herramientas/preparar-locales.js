// Convierte lo que entrega OpenStreetMap (datos/osm-crudo.json) en la lista original de locales
// (datos/locales.js, Providencia y Ñuñoa). Se corre a mano:
//   node herramientas/preparar-locales.js
// Las reglas para clasificar viven en clasificar.js, el mismo archivo que usa la app al bajar
// los locales de cualquier comuna desde el teléfono.

const fs = require('fs');
const path = require('path');
const {convertir} = require('../clasificar.js');
const raiz = path.join(__dirname, '..');
const crudo = JSON.parse(fs.readFileSync(path.join(raiz, 'datos', 'osm-crudo.json'), 'utf8'));

const locales = convertir(crudo.elements);

const salida = '// Generado por herramientas/preparar-locales.js. No editar a mano.\n' +
  '// Datos © colaboradores de OpenStreetMap (licencia ODbL).\n' +
  'window.LOCALES_BASE = ' + JSON.stringify(locales) + ';\n';
fs.writeFileSync(path.join(raiz, 'datos', 'locales.js'), salida);

const cuenta = {};
locales.forEach(l => cuenta[l.fam] = (cuenta[l.fam] || 0) + 1);
console.log(locales.length + ' locales escritos en datos/locales.js');
console.log(cuenta);
