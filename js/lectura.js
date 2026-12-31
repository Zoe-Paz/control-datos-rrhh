/* Lectura: texto CSV a filas, detección de encabezado y de columnas, fechas y números.
   Todo son funciones puras: entran datos, salen datos. */
(function (g) {
  'use strict';
  const R = (g.RRHH = g.RRHH || {});

  const sinAcentos = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  R.limpiarTexto = (s) => String(s).replace(/[\s\u00a0\u200b\ufeff]+/g, ' ').trim();
  R.clave = (s) => sinAcentos(R.limpiarTexto(s)).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  R.vacio = (v) => v === null || v === undefined || (typeof v === 'string' && R.limpiarTexto(v) === '');

  // Excel en español suele guardar los CSV en Windows-1252, no en UTF-8.
  R.decodificar = (bytes) => {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) { return new TextDecoder('windows-1252').decode(bytes); }
  };

  R.leerCSV = (texto) => {
    texto = texto.replace(/^\ufeff/, '');
    // El separador es el que más aparece fuera de comillas en las primeras líneas.
    const muestra = texto.split(/\r?\n/).slice(0, 10).join('\n').replace(/"[^"]*"/g, '');
    const sep = [';', ',', '\t', '|']
      .map((c) => [c, muestra.split(c).length])
      .sort((a, b) => b[1] - a[1])[0][0];
    const filas = [];
    let fila = [], celda = '', enComillas = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (enComillas) {
        if (c === '"' && texto[i + 1] === '"') { celda += '"'; i++; }
        else if (c === '"') enComillas = false;
        else celda += c;
      } else if (c === '"' && celda === '') enComillas = true;
      else if (c === sep) { fila.push(celda); celda = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && texto[i + 1] === '\n') i++;
        fila.push(celda); filas.push(fila); fila = []; celda = '';
      } else celda += c;
    }
    if (celda !== '' || fila.length) { fila.push(celda); filas.push(fila); }
    return filas.map((f) => f.map((v) => (v === '' ? null : v)));
  };

  R.CAMPOS = [
    { id: 'legajo', nombre: 'Legajo', alias: ['legajo', 'nro legajo', 'numero de legajo', 'n legajo', 'id', 'id empleado', 'employee id', 'codigo empleado', 'nro empleado'] },
    { id: 'nombre', nombre: 'Nombre', alias: ['nombre', 'apellido y nombre', 'nombre y apellido', 'nombre completo', 'empleado', 'colaborador', 'name', 'full name'] },
    { id: 'cuil', nombre: 'CUIL o DNI', alias: ['cuil', 'cuit', 'cuil cuit', 'nro cuil', 'dni', 'documento', 'nro documento', 'nro de documento'] },
    { id: 'area', nombre: 'Área', alias: ['area', 'sector', 'departamento', 'gerencia', 'department', 'depto', 'centro de costo'] },
    { id: 'puesto', nombre: 'Puesto', alias: ['puesto', 'cargo', 'posicion', 'rol', 'categoria', 'job title', 'position'] },
    { id: 'nacimiento', nombre: 'Fecha de nacimiento', alias: ['fecha de nacimiento', 'fecha nacimiento', 'nacimiento', 'fec nacimiento', 'f nacimiento', 'fecha nac', 'birth date'], fecha: true },
    { id: 'ingreso', nombre: 'Fecha de ingreso', alias: ['fecha de ingreso', 'fecha ingreso', 'ingreso', 'fec ingreso', 'f ingreso', 'fecha de alta', 'fecha alta', 'alta', 'hire date', 'start date'], fecha: true },
    { id: 'egreso', nombre: 'Fecha de baja', alias: ['fecha de baja', 'fecha baja', 'fecha de egreso', 'fecha egreso', 'egreso', 'fec egreso', 'f egreso', 'f baja', 'exit date', 'termination date', 'baja'], fecha: true },
    { id: 'estado', nombre: 'Estado', alias: ['estado', 'situacion', 'status', 'condicion', 'activo'] },
    { id: 'sueldo', nombre: 'Sueldo', alias: ['sueldo', 'sueldo bruto', 'salario', 'salario bruto', 'remuneracion', 'bruto', 'basico', 'sueldo basico', 'salary'] },
  ];

  // Muchas planillas traen un título arriba: se busca la fila que más se parece a un encabezado.
  R.detectarEncabezado = (filas) => {
    const alias = new Set(R.CAMPOS.flatMap((c) => c.alias));
    let mejor = 0, puntaje = -1;
    filas.slice(0, 15).forEach((f, i) => {
      const textos = f.filter((v) => typeof v === 'string' && !R.vacio(v));
      const p = textos.filter((v) => alias.has(R.clave(v))).length * 100 + textos.length;
      if (p > puntaje) { puntaje = p; mejor = i; }
    });
    return mejor;
  };

  R.mapearColumnas = (encabezado) => {
    const claves = encabezado.map((h) => (R.vacio(h) ? '' : R.clave(h)));
    const mapa = {}, usadas = new Set();
    const asignar = (campo, i) => { if (i >= 0) { mapa[campo.id] = i; usadas.add(i); } };
    R.CAMPOS.forEach((c) => {
      for (const a of c.alias) {
        const i = claves.findIndex((k, j) => k === a && !usadas.has(j));
        if (i >= 0) { asignar(c, i); break; }
      }
    });
    R.CAMPOS.filter((c) => !(c.id in mapa)).forEach((c) => {
      const largos = c.alias.filter((a) => a.length >= 5);
      asignar(c, claves.findIndex((k, j) => !usadas.has(j) && largos.some((a) => (' ' + k + ' ').includes(' ' + a + ' '))));
    });
    return mapa;
  };

  const p2 = (n) => String(n).padStart(2, '0');
  R.iso = (y, m, d) => {
    const f = new Date(Date.UTC(y, m - 1, d));
    if (y < 1900 || y > 2200 || f.getUTCFullYear() !== y || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null;
    return `${y}-${p2(m)}-${p2(d)}`;
  };
  R.mostrarFecha = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
  const MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, jan: 1, apr: 4, aug: 8, dec: 12 };

  /* Devuelve { iso, formato, invertida } o null si no se puede leer.
     orden: 'dmy' (Argentina) o 'mdy' (Estados Unidos). */
  R.leerFecha = (v, orden = 'dmy', anioCorte = new Date().getFullYear()) => {
    if (v instanceof Date) {
      if (isNaN(v)) return null;
      const iso = R.iso(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
      return iso && { iso, formato: 'fecha' };
    }
    const s = R.limpiarTexto(v);
    if (/^\d{5}([.,]\d+)?$/.test(s)) { // número de serie de Excel
      const n = Math.floor(Number(s.replace(',', '.')));
      const f = new Date(Date.UTC(1899, 11, 30) + n * 864e5);
      return { iso: f.toISOString().slice(0, 10), formato: 'número de Excel' };
    }
    const siglo = (t) => {
      const y = Number(t);
      if (t.length !== 2) return y;
      return 2000 + y > anioCorte + 1 ? 1900 + y : 2000 + y;
    };
    const hora = '(?:[ T]\\d{1,2}:\\d{2}.*)?$';
    let m = s.match(new RegExp('^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})' + hora));
    if (m) { const iso = R.iso(+m[1], +m[2], +m[3]); return iso && { iso, formato: 'año-mes-día' }; }
    m = s.match(new RegExp('^(\\d{1,2})[-/.](\\d{1,2})[-/.](\\d{4}|\\d{2})' + hora));
    if (m) {
      const y = siglo(m[3]), a = +m[1], b = +m[2];
      const formato = m[3].length === 2 ? 'año de dos cifras' : 'día/mes/año';
      const normal = orden === 'dmy' ? R.iso(y, b, a) : R.iso(y, a, b);
      if (normal) return { iso: normal, formato };
      const alReves = orden === 'dmy' ? R.iso(y, a, b) : R.iso(y, b, a);
      return alReves && { iso: alReves, formato, invertida: true };
    }
    m = sinAcentos(s).toLowerCase().match(/^(\d{1,2})[ -]+(?:de )?([a-z]{3})[a-z]*\.?[ -]+(?:de )?(\d{4}|\d{2})$/);
    if (m && MESES[m[2]]) { const iso = R.iso(siglo(m[3]), MESES[m[2]], +m[1]); return iso && { iso, formato: 'mes en letras' }; }
    return null;
  };

  // "$ 1.250.000,50", "1,250,000.50" y 1250000.5 son el mismo número.
  R.leerNumero = (v) => {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = R.limpiarTexto(v).replace(/^(ars|usd|u\$s|\$)\s*/i, '').replace(/\s/g, '');
    if (!/^-?\d[\d.,]*$/.test(s)) return null;
    const coma = s.lastIndexOf(','), punto = s.lastIndexOf('.');
    if (coma >= 0 && punto >= 0) {
      s = coma > punto ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (coma >= 0 || punto >= 0) {
      const c = coma >= 0 ? ',' : '.', partes = s.split(c);
      const miles = partes.length > 2 || partes[1].length === 3;
      s = miles ? partes.join('') : partes.join('.');
    }
    const n = Number(s);
    return isFinite(n) ? n : null;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
