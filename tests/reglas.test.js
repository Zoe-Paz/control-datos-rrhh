const { test } = require('node:test');
const assert = require('node:assert/strict');
['lectura', 'reglas', 'metricas'].forEach((f) => require(`../js/${f}.js`));
const R = globalThis.RRHH;
const COL = ['Legajo', 'Nombre', 'CUIL', 'Área', 'Puesto', 'Nacimiento', 'Fecha de ingreso', 'Fecha de baja', 'Estado', 'Sueldo'];
const persona = (x = {}) => {
  const base = { Legajo: '1', Nombre: 'Ana Ruiz', CUIL: null, 'Área': 'Ventas', Puesto: 'Analista', Nacimiento: '01/01/1990', 'Fecha de ingreso': '01/03/2020', 'Fecha de baja': null, Estado: 'Activo', Sueldo: 100, ...x };
  return COL.map((c) => base[c]);
};
const revisar = (filas, op = {}) => R.revisar({ encabezado: COL, filas, primeraFila: 2 }, R.mapearColumnas(COL), { corte: '2026-06-30', ...op });
const reglas = (r) => r.hallazgos.map((x) => x.regla).sort();

test('Una planilla sana no genera ningún hallazgo', () => {
  assert.deepEqual(reglas(revisar([persona(), persona({ Legajo: '2', Nombre: 'Luis Paz' })])), []);
});
test('Quita copias exactas aunque cambien los espacios o el formato de fecha', () => {
  const r = revisar([persona(), persona({ Nombre: ' Ana  Ruiz', 'Fecha de ingreso': '2020-03-01' })]);
  assert.equal(r.filas.length, 1);
  assert.deepEqual(reglas(r), ['fila_duplicada']);
  assert.equal(r.hallazgos[0].fila, 3);
});
test('Filas vacías: informa las del medio e ignora las del final', () => {
  const vacia = COL.map(() => null);
  assert.deepEqual(reglas(revisar([persona(), vacia, persona({ Legajo: '2', Nombre: 'B' }), vacia, vacia])), ['fila_vacia']);
});
test('Áreas: une variantes de escritura y solo sugiere las parecidas', () => {
  const areas = ['Administración', 'Administración', 'ADMINISTRACION', 'administracion ', 'Adm.', 'Recursos Humanos', 'RRHH'];
  const filas = areas.map((a, i) => persona({ Legajo: String(i), Nombre: 'P' + i, 'Área': a }));
  const r = revisar(filas);
  assert.deepEqual(r.filas.map((f) => f.area), ['Administración', 'Administración', 'Administración', 'Administración', 'Adm.', 'Recursos Humanos', 'RRHH']);
  assert.deepEqual(r.sugerencias.map((s) => [s.de, s.a]), [['Adm.', 'Administración'], ['RRHH', 'Recursos Humanos']]);
  assert.equal(revisar(filas, { uniones: { RRHH: 'Recursos Humanos' } }).filas[6].area, 'Recursos Humanos');
});
test('Áreas distintas de verdad no se sugieren', () => {
  assert.deepEqual(R.sugerirAreas({ Ventas: 10, Compras: 5, Sistemas: 4, Legales: 2, 'Ventas Interior': 3 }), []);
});
test('Coherencia entre fechas y estado', () => {
  const caso = (x) => reglas(revisar([persona(x)]));
  assert.deepEqual(caso({ 'Fecha de baja': '01/01/2019', Estado: 'Baja' }), ['egreso_antes']);
  assert.deepEqual(caso({ Estado: 'Baja' }), ['baja_sin_fecha']);
  assert.deepEqual(caso({ 'Fecha de baja': '01/01/2025' }), ['activo_con_baja']);
  assert.deepEqual(caso({ 'Fecha de baja': '01/12/2026' }), []); // fin de contrato futuro
  assert.deepEqual(caso({ 'Fecha de ingreso': '01/03/2062' , Nacimiento: null }), ['ingreso_futuro']);
  assert.deepEqual(caso({ 'Fecha de ingreso': '31/02/2020' }), ['fecha_ilegible']);
  assert.deepEqual(caso({ Nacimiento: '01/01/2015' }), ['edad_ingreso']);
});
test('Un estado "Inactivo" o "No activo" es baja', () => {
  ['Inactivo', 'No activo', 'BAJA', 'Desvinculado'].forEach((e) => assert.equal(R.leerEstado(e), 'baja', e));
  ['Activa', 'Sí', 'Licencia'].forEach((e) => assert.equal(R.leerEstado(e), 'activo', e));
});
test('CUIL: valida el dígito verificador y acepta DNI', () => {
  assert.equal(R.cuilValido('20-12345678-6'), true);
  assert.equal(R.cuilValido('20-12345678-5'), false);
  assert.equal(R.cuilValido('12.345.678'), true);
  assert.equal(R.cuilValido('123'), false);
});
test('Legajo repetido: distingue error de reingreso', () => {
  assert.deepEqual(reglas(revisar([persona(), persona({ Nombre: 'Otra' })])), ['legajo_repetido', 'legajo_repetido']);
  const r = revisar([persona({ 'Fecha de baja': '01/01/2022', Estado: 'Baja' }), persona({ 'Fecha de ingreso': '01/06/2023' })]);
  assert.deepEqual(reglas(r), ['reingreso', 'reingreso']);
  assert.equal(R.metricas(r.filas, '2026-06-30').total.dotacion, 1);
});
test('Misma persona con dos legajos', () => {
  assert.deepEqual(reglas(revisar([persona(), persona({ Legajo: '9' })])), ['misma_persona', 'misma_persona']);
});
test('Sueldo con un cero de más', () => {
  const filas = [100, 110, 95, 105, 1000].map((s, i) => persona({ Legajo: String(i), Nombre: 'P' + i, Sueldo: s }));
  const r = revisar(filas);
  assert.deepEqual(r.hallazgos.map((x) => [x.regla, x.fila]), [['sueldo_raro', 6]]);
});
