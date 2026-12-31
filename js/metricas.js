/* Dotación y rotación de los últimos 12 meses hasta la fecha de corte.
   - Dotación en una fecha: ingresó ese día o antes, y no tiene baja o la baja es posterior.
   - Rotación: bajas del período / dotación promedio del período. */
(function (g) {
  'use strict';
  const R = (g.RRHH = g.RRHH || {});
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const sumarDia = (iso, d) => new Date(Date.parse(iso) + d * 864e5).toISOString().slice(0, 10);

  R.mesesHasta = (corte) => {
    const y = +corte.slice(0, 4), m = +corte.slice(5, 7) - 1;
    return Array.from({ length: 12 }, (_, i) => {
      const desde = new Date(Date.UTC(y, m - 11 + i, 1)).toISOString().slice(0, 10);
      const fin = new Date(Date.UTC(y, m - 10 + i, 0)).toISOString().slice(0, 10);
      const mes = +desde.slice(5, 7) - 1;
      return { desde, hasta: fin > corte ? corte : fin, parcial: fin > corte, nombre: `${MES[mes]} ${desde.slice(2, 4)}` };
    });
  };

  R.metricas = (filas, corte) => {
    const motivos = { 'sin fecha de ingreso válida': 0, 'con baja anterior al ingreso': 0, 'de baja sin fecha válida': 0, 'con legajo repetido': 0 };
    const cuentan = filas.filter((f) => {
      const motivo = !f.ingreso ? 'sin fecha de ingreso válida'
        : f.egreso && f.egreso < f.ingreso ? 'con baja anterior al ingreso'
        : !f.egreso && (f.estado === 'baja' || f.egresoMal) ? 'de baja sin fecha válida'
        : f.noContar ? 'con legajo repetido' : null;
      if (motivo) motivos[motivo]++;
      return !motivo;
    });

    const dotacion = (l, d) => l.filter((f) => f.ingreso <= d && (!f.egreso || f.egreso > d)).length;
    const entre = (l, campo, a, b) => l.filter((f) => f[campo] && f[campo] >= a && f[campo] <= b).length;
    const meses = R.mesesHasta(corte);
    const inicio = meses[0].desde;
    const hayBajas = cuentan.some((f) => f.egreso && f.egreso <= corte);

    const resumir = (l) => {
      const puntos = [dotacion(l, sumarDia(inicio, -1)), ...meses.map((m) => dotacion(l, m.hasta))];
      const promedio = puntos.reduce((a, b) => a + b, 0) / puntos.length;
      const bajas = entre(l, 'egreso', inicio, corte);
      return {
        dotacion: dotacion(l, corte), altas: entre(l, 'ingreso', inicio, corte), bajas, promedio,
        rotacion: hayBajas && promedio > 0 ? (bajas / promedio) * 100 : null,
      };
    };

    const mensual = meses.map((m) => {
      const antes = dotacion(cuentan, sumarDia(m.desde, -1)), despues = dotacion(cuentan, m.hasta);
      const bajas = entre(cuentan, 'egreso', m.desde, m.hasta), promedio = (antes + despues) / 2;
      return { ...m, dotacion: despues, altas: entre(cuentan, 'ingreso', m.desde, m.hasta), bajas, rotacion: hayBajas && promedio > 0 ? (bajas / promedio) * 100 : null };
    });

    const activos = cuentan.filter((f) => f.ingreso <= corte && (!f.egreso || f.egreso > corte));
    const antiguedad = activos.length ? activos.reduce((t, f) => t + (Date.parse(corte) - Date.parse(f.ingreso)) / 864e5 / 365.25, 0) / activos.length : null;
    const areas = [...new Set(cuentan.map((f) => f.area || 'Sin área'))]
      .map((area) => ({ area, ...resumir(cuentan.filter((f) => (f.area || 'Sin área') === area)) }))
      .filter((a) => a.dotacion || a.altas || a.bajas)
      .sort((a, b) => b.dotacion - a.dotacion || a.area.localeCompare(b.area));

    return {
      desde: inicio, corte, hayBajas, total: resumir(cuentan), antiguedad, mensual, areas,
      excluidas: Object.entries(motivos).filter(([, n]) => n).map(([motivo, n]) => ({ motivo, n })),
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
