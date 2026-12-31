const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../js/lectura.js');
const R = globalThis.RRHH;
const iso = (v, o) => R.leerFecha(v, o, 2026)?.iso ?? null;

test('CSV: detecta separador, comillas y saltos de línea adentro de una celda', () => {
  assert.deepEqual(R.leerCSV('a;b\n"x;1";"dijo ""hola"""\n'), [['a', 'b'], ['x;1', 'dijo "hola"']]);
  assert.deepEqual(R.leerCSV('a,b\r\n"l1\nl2",\r\n'), [['a', 'b'], ['l1\nl2', null]]);
});
test('CSV guardado por Excel en Windows-1252 conserva las tildes', () => {
  assert.equal(R.decodificar(Uint8Array.from([0xc1, 0x72, 0x65, 0x61])), 'Área');
  assert.equal(R.decodificar(new TextEncoder().encode('Área')), 'Área');
});
test('Fechas: todos los formatos llegan al mismo día', () => {
  ['15/03/2022', '15-3-22', '2022-03-15', '2022-03-15 00:00:00', '15 de marzo de 2022', '15-mar-22', '44635', new Date('2022-03-15')]
    .forEach((v) => assert.equal(iso(v), '2022-03-15', String(v)));
});
test('Fechas: rechaza las que no existen', () => {
  ['31/02/2023', '29/02/2023', '00/01/2020', 'sin dato'].forEach((v) => assert.equal(iso(v), null, v));
  assert.equal(iso('29/02/2024'), '2024-02-29');
});
test('Fechas: respeta el orden elegido y avisa si está invertida', () => {
  assert.equal(iso('05/03/2024'), '2024-03-05');
  assert.equal(iso('05/03/2024', 'mdy'), '2024-05-03');
  assert.equal(R.leerFecha('04/25/2024').invertida, true);
});
test('Años de dos cifras', () => {
  assert.equal(iso('01/01/85'), '1985-01-01');
  assert.equal(iso('01/01/19'), '2019-01-01');
});
test('Números con formato argentino, de Estados Unidos y con símbolo', () => {
  [['$ 1.250.000,50', 1250000.5], ['1,250,000.50', 1250000.5], ['1.250', 1250], ['1250,5', 1250.5], ['ARS 900000', 900000], ['a confirmar', null], ['12%', null]]
    .forEach(([v, n]) => assert.equal(R.leerNumero(v), n, v));
});
test('Encabezado: lo encuentra aunque haya un título arriba', () => {
  assert.equal(R.detectarEncabezado([['Nómina octubre'], [null], ['Legajo', 'Nombre', 'Fecha Ingreso'], [1, 'Ana', 'x']]), 2);
});
test('Columnas: reconoce sinónimos y no usa una columna dos veces', () => {
  const m = R.mapearColumnas(['Nro. Legajo', 'Apellido y Nombre', 'SECTOR', 'Fecha de Alta', 'Fecha de Baja', 'Obs.']);
  assert.deepEqual(m, { legajo: 0, nombre: 1, area: 2, ingreso: 3, egreso: 4 });
});
