const { test } = require('node:test');
const assert = require('node:assert/strict');
['lectura', 'reglas', 'metricas'].forEach((f) => require(`../js/${f}.js`));
const R = globalThis.RRHH;
const p = (ingreso, egreso = null, x = {}) => ({ ingreso, egreso, area: 'Ventas', estado: null, ...x });

test('Dotación, altas, bajas y rotación contra una cuenta hecha a mano', () => {
  // 10 personas todo el período; una se va el 30/06 y entra otra el 01/07 del mismo año.
  const filas = [...Array(9).fill(p('2020-01-01')), p('2020-01-01', '2025-06-30'), p('2025-07-01')];
  const m = R.metricas(filas, '2025-12-31');
  assert.equal(m.desde, '2025-01-01');
  assert.deepEqual([m.total.dotacion, m.total.altas, m.total.bajas], [10, 1, 1]);
  // 13 cortes: 12 con 10 personas y junio con 9
  assert.ok(Math.abs(m.total.promedio - 129 / 13) < 1e-9);
  assert.ok(Math.abs(m.total.rotacion - 100 / (129 / 13)) < 1e-9);
  assert.deepEqual(m.mensual.map((x) => x.dotacion), [10, 10, 10, 10, 10, 9, 10, 10, 10, 10, 10, 10]);
});
test('Si el archivo no trae bajas no inventa una rotación de 0%', () => {
  const m = R.metricas([p('2020-01-01'), p('2021-01-01')], '2025-12-31');
  assert.equal(m.hayBajas, false);
  assert.equal(m.total.rotacion, null);
});
test('Deja afuera lo que no se puede contar y dice por qué', () => {
  const m = R.metricas([p('2020-01-01'), p(null), p('2020-01-01', '2019-01-01'), p('2020-01-01', null, { estado: 'baja' }), p('2020-01-01', null, { noContar: true })], '2025-12-31');
  assert.equal(m.total.dotacion, 1);
  assert.deepEqual(m.excluidas.map((x) => x.n), [1, 1, 1, 1]);
});
test('Corte a mitad de mes: el último mes queda parcial', () => {
  const meses = R.mesesHasta('2026-02-10');
  assert.equal(meses.length, 12);
  assert.deepEqual([meses[0].desde, meses[11].hasta, meses[11].parcial], ['2025-03-01', '2026-02-10', true]);
});
test('Las bajas mensuales y por área suman el total', () => {
  const filas = [p('2020-01-01', '2025-03-31'), p('2020-01-01', '2025-04-01', { area: 'Sistemas' }), p('2020-01-01', null, { area: null })];
  const m = R.metricas(filas, '2025-12-31');
  assert.equal(m.mensual.reduce((t, x) => t + x.bajas, 0), 2);
  assert.equal(m.areas.reduce((t, x) => t + x.bajas, 0), 2);
  assert.ok(m.areas.some((a) => a.area === 'Sin área'));
});
