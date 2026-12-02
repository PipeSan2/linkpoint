# Escribe un archivo por comuna en datos/overture/<comuna>.json con los negocios de la tabla "neg"
# (la arma 2-negocios.sql). Formato de cada local: [id, nombre, lat, lon, tipo, familia, dirección].
param([string]$DuckDB = ".\duckdb.exe", [string]$Base = ".\overture.duckdb", [string]$Release = "2026-11-18.0")
$out = Join-Path $PSScriptRoot "..\..\datos\overture"; New-Item -ItemType Directory -Force $out | Out-Null
$comunas = @('Alhué','Buin','Calera de Tango','Cerrillos','Cerro Navia','Colina','Conchalí','Curacaví','El Bosque','El Monte','Estación Central','Huechuraba','Independencia','Isla de Maipo','La Cisterna','La Florida','La Granja','La Pintana','La Reina','Lampa','Las Condes','Lo Barnechea','Lo Espejo','Lo Prado','Macul','Maipú','María Pinto','Melipilla','Ñuñoa','Padre Hurtado','Paine','Pedro Aguirre Cerda','Peñaflor','Peñalolén','Pirque','Providencia','Pudahuel','Puente Alto','Quilicura','Quinta Normal','Recoleta','Renca','San Bernardo','San Joaquín','San José de Maipo','San Miguel','San Pedro','San Ramón','Santiago','Talagante','Tiltil','Vitacura')
foreach ($n in $comunas) {
  $slug = ($n.Normalize([Text.NormalizationForm]::FormD) -replace '\p{Mn}', '').ToLower() -replace '[^a-z0-9]+', '-'
  $q = "SELECT to_json(list([id, nombre, lat::VARCHAR, lon::VARCHAR, tipo, fam, dir] ORDER BY nombre)) FROM neg WHERE comuna = '" + ($n -replace "'", "''") + "';"
  $json = (& $DuckDB $Base -noheader -list -c $q) -join ''
  $txt = '{"fuente":"Overture Maps Foundation, release ' + $Release + ' (CDLA-Permissive-2.0 / Apache-2.0 / CC0)","comuna":"' + $n + '","locales":' + $json + '}'
  [IO.File]::WriteAllText((Join-Path $out "$slug.json"), $txt, (New-Object Text.UTF8Encoding $false))
}
"Listo: $($comunas.Count) comunas en $out"
