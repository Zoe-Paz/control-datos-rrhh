/* Arma las hojas del Excel de salida. */
(function (g) {
  'use strict';
  const R = (g.RRHH = g.RRHH || {});
  const titulo = (t) => ({ value: String(t ?? ''), fontWeight: 'bold', backgroundColor: '#e3ebe2' });
  const fecha = (iso) => ({ value: new Date(iso + 'T00:00:00Z'), type: Date, format: 'dd/mm/yyyy' });
  const celda = (v) => {
    if (R.vacio(v)) return null;
    if (v.fecha) return fecha(v.fecha);
    if (v instanceof Date) return { value: v, type: Date, format: 'dd/mm/yyyy' };
    if (typeof v === 'number' || typeof v === 'boolean') return { value: v };
    return { value: String(v), type: String };
  };
  const pct = (n) => (n === null ? null : { value: n / 100, format: '0.0%' });
  const anchos = (datos) => datos[0].map((_, j) => ({
    width: Math.min(60, Math.max(10, ...datos.slice(0, 200).map((f) => {
      const v = f[j] && f[j].value;
      return v instanceof Date ? 12 : String(v ?? '').length + 2;
    }))),
  }));

  R.hojas = (encabezado, resultado, m) => {
    const limpio = [
      [...encabezado.map(titulo), titulo('Para revisar')],
      ...resultado.filas.map((f) => [...f.celdas.map(celda), celda([...f.revisar].map((r) => R.REGLAS[r][1]).join('; '))]),
    ];
    const orden = [...resultado.hallazgos].sort((a, b) => (a.tipo === b.tipo ? a.fila - b.fila : a.tipo === 'revisar' ? -1 : 1));
    const problemas = [
      ['Fila del original', 'Qué pasó', 'Problema', 'Columna', 'Decía', 'Quedó', 'Detalle'].map(titulo),
      ...orden.map((h) => [h.fila, h.tipo === 'revisar' ? 'Para revisar' : 'Corregido', R.REGLAS[h.regla][1], h.columna, h.antes, h.despues, h.detalle].map(celda)),
    ];
    const meses = [
      ['Mes', 'Dotación al cierre', 'Altas', 'Bajas', 'Rotación mensual'].map(titulo),
      ...m.mensual.map((x) => [celda(x.nombre + (x.parcial ? ' (parcial)' : '')), celda(x.dotacion), celda(x.altas), celda(x.bajas), pct(x.rotacion)]),
    ];
    const areas = [
      ['Área', 'Dotación al corte', 'Altas 12 meses', 'Bajas 12 meses', 'Dotación promedio', 'Rotación 12 meses'].map(titulo),
      ...[...m.areas, { area: 'Total', ...m.total }].map((x) => [celda(x.area), celda(x.dotacion), celda(x.altas), celda(x.bajas), { value: x.promedio, format: '0.0' }, pct(x.rotacion)]),
    ];
    return [['Limpio', limpio], ['Problemas', problemas], ['Por mes', meses], ['Por área', areas]]
      .map(([sheet, data]) => ({ sheet, data, columns: anchos(data), stickyRowsCount: 1 }));
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
