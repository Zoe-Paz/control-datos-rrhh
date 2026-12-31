/* Reglas de calidad. Dos tipos de hallazgo:
   - "corregido": hay una sola lectura posible, se arregla y queda anotado.
   - "revisar": hace falta que decida una persona, el dato no se toca. */
(function (g) {
  'use strict';
  const R = (g.RRHH = g.RRHH || {});

  R.REGLAS = {
    fila_vacia: ['corregido', 'Filas vacías', 'Se quitaron porque no tenían ningún dato.'],
    fila_duplicada: ['corregido', 'Filas repetidas', 'Todas las columnas son iguales a las de otra fila. Quedó la primera.'],
    espacios: ['corregido', 'Espacios de más', 'Sobraban espacios al principio, al final o en el medio. A simple vista no se ven, pero rompen filtros y BUSCARV.'],
    area_variantes: ['corregido', 'Áreas escritas de varias formas', 'Solo cambiaban mayúsculas, tildes o puntuación. Quedó la forma más usada.'],
    area_unida: ['corregido', 'Áreas que uniste vos', 'Son las sugerencias que marcaste.'],
    fecha_formato: ['corregido', 'Fechas en otro formato', 'Estaban escritas distinto que el resto de la columna. Excel las toma como texto y no las cuenta.'],
    sueldo_texto: ['corregido', 'Sueldos guardados como texto', 'Pasaron a número para que se puedan sumar.'],

    fecha_invertida: ['revisar', 'Día y mes al revés', 'Solo cierran si el día y el mes están invertidos, y así se leyeron. Ojo: puede haber otras fechas dadas vuelta que no se notan (05/03 y 03/05 existen las dos).'],
    fecha_ilegible: ['revisar', 'Fechas que no existen', 'No es una fecha válida del calendario o no se entiende. Quedó como estaba.'],
    legajo_vacio: ['revisar', 'Sin legajo', 'Sin legajo no hay forma segura de cruzar a esta persona con otra planilla.'],
    legajo_repetido: ['revisar', 'Legajo repetido con datos distintos', 'El mismo legajo está en más de una fila y las filas no coinciden. En el reporte se cuenta solo la primera.'],
    reingreso: ['revisar', 'Posible reingreso', 'El mismo legajo tiene períodos que no se pisan. Si es un reingreso está bien, y el reporte cuenta los dos períodos.'],
    misma_persona: ['revisar', 'Misma persona con otro legajo', 'Coincide el CUIL o DNI, o el nombre junto con la fecha de nacimiento. Puede ser un reingreso o una carga doble. El reporte cuenta las dos filas hasta que lo corrijas.'],
    cuil_invalido: ['revisar', 'CUIL o DNI inválido', 'La cantidad de números no da, o el dígito verificador no coincide. Casi siempre es un error de tipeo.'],
    area_vacia: ['revisar', 'Sin área', 'En el reporte aparece como "Sin área".'],
    ingreso_vacio: ['revisar', 'Sin fecha de ingreso', 'No entra en el reporte: no se sabe desde cuándo contarla.'],
    ingreso_futuro: ['revisar', 'Ingreso posterior a la fecha de corte', 'Puede ser un ingreso ya acordado o un año mal escrito.'],
    egreso_antes: ['revisar', 'Baja anterior al ingreso', 'Una de las dos fechas está mal. No entra en el reporte.'],
    baja_sin_fecha: ['revisar', 'Baja sin fecha', 'Figura de baja pero falta cuándo. No entra en el reporte, así que la rotación real es más alta.'],
    activo_con_baja: ['revisar', 'Activo con fecha de baja', 'El estado dice activo y la fecha de baja ya pasó. El reporte le cree a la fecha.'],
    edad_ingreso: ['revisar', 'Edad de ingreso rara', 'Según las fechas entró con menos de 16 años o con más de 75.'],
    sueldo_ilegible: ['revisar', 'Sueldo que no se entiende', 'No se pudo leer como número. Quedó como estaba.'],
    sueldo_raro: ['revisar', 'Sueldo fuera de escala', 'Es cero, negativo, o está 5 veces por arriba o por debajo de la mediana de su puesto. Suele faltar o sobrar un cero.'],
  };

  R.cuilValido = (v) => {
    const s = String(v).replace(/[\s.\-]/g, '');
    if (/^\d{7,8}$/.test(s)) return true; // DNI: no tiene dígito verificador
    if (!/^\d{11}$/.test(s)) return false;
    const suma = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((t, p, i) => t + p * +s[i], 0);
    return (11 - (suma % 11)) % 11 === +s[10];
  };

  R.leerEstado = (v) => {
    if (R.vacio(v)) return null;
    const k = R.clave(v);
    if (/^(no|inactiv|baja|de baja|desvincul|egres|cesad|renunci|despedid)/.test(k)) return 'baja';
    if (/^(si|activ|alta|vigente|licencia|active)/.test(k)) return 'activo';
    return null;
  };

  const distancia = (a, b) => {
    let previa = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const actual = [i];
      for (let j = 1; j <= b.length; j++) {
        actual[j] = Math.min(previa[j] + 1, actual[j - 1] + 1, previa[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      previa = actual;
    }
    return previa[b.length];
  };

  const SIGLAS = { rrhh: 'recursos humanos', 'rr hh': 'recursos humanos', hr: 'recursos humanos' };
  // Nombres parecidos pero no iguales: se sugieren, nunca se unen solos.
  R.sugerirAreas = (conteo) => {
    const areas = Object.entries(conteo).map(([nombre, n]) => ({ nombre, n, k: R.clave(nombre) }));
    const salida = [];
    areas.forEach((a) => {
      const candidatas = areas.filter((b) => {
        if (a === b) return false;
        if (SIGLAS[a.k] === b.k) return true;
        if (b.n < a.n || (b.n === a.n && b.k > a.k)) return false;
        const abreviada = a.k.length >= 3 && !b.k.includes(' ') && b.k.startsWith(a.k);
        return abreviada || (Math.min(a.k.length, b.k.length) >= 5 && distancia(a.k, b.k) <= 2);
      });
      if (candidatas.length) {
        const b = candidatas.sort((x, y) => y.n - x.n)[0];
        salida.push({ de: a.nombre, a: b.nombre, filas: a.n });
      }
    });
    return salida;
  };

  const mediana = (l) => {
    const o = [...l].sort((a, b) => a - b), m = o.length >> 1;
    return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
  };
  const masFrecuente = (lista) => {
    const n = new Map();
    lista.forEach((v) => n.set(v, (n.get(v) || 0) + 1));
    return [...n.entries()].sort((a, b) => b[1] - a[1])[0][0];
  };
  const agrupar = (lista, fn) => {
    const m = new Map();
    lista.forEach((x) => { const k = fn(x); if (k) { if (!m.has(k)) m.set(k, []); m.get(k).push(x); } });
    return m;
  };
  R.sePisan = (a, b) => a.ingreso < (b.egreso || '9999') && b.ingreso < (a.egreso || '9999');

  /* tabla: { encabezado, filas, primeraFila }  (primeraFila = número de fila en el Excel)
     mapa: { legajo: 0, area: 3, ... }
     opciones: { corte: 'AAAA-MM-DD', orden: 'dmy' | 'mdy', uniones: { 'RRHH': 'Recursos Humanos' } } */
  R.revisar = (tabla, mapa, opciones) => {
    const { corte, orden = 'dmy', uniones = {} } = opciones;
    const anio = +corte.slice(0, 4);
    const hallazgos = [];
    const anotar = (regla, f, campo, antes, despues, detalle) => {
      const tipo = R.REGLAS[regla][0];
      hallazgos.push({
        regla, tipo, fila: f.n,
        columna: campo in mapa ? tabla.encabezado[mapa[campo]] : campo || '',
        antes: antes ?? '', despues: despues ?? '', detalle: detalle || '',
      });
      if (tipo === 'revisar') f.revisar.add(regla);
    };
    const val = (f, campo) => (campo in mapa ? f.celdas[mapa[campo]] : null);

    // 1. Filas vacías y espacios
    let filas = [];
    tabla.filas.forEach((original, i) => {
      const f = { n: tabla.primeraFila + i, celdas: tabla.encabezado.map((_, j) => original[j] ?? null), revisar: new Set() };
      if (f.celdas.every(R.vacio)) { f.vacia = true; filas.push(f); return; }
      f.celdas = f.celdas.map((v, j) => {
        if (typeof v !== 'string') return v;
        const limpio = R.limpiarTexto(v);
        if (limpio !== v) f.espacios = [...(f.espacios || []), [j, v, limpio]];
        return limpio === '' ? null : limpio;
      });
      filas.push(f);
    });
    // Las vacías del final son restos de formato de Excel, no un problema de datos.
    while (filas.length && filas[filas.length - 1].vacia) filas.pop();
    filas.filter((f) => f.vacia).forEach((f) => anotar('fila_vacia', f));
    filas = filas.filter((f) => !f.vacia);

    // 2. Fechas y sueldos a su tipo real
    R.CAMPOS.filter((c) => c.fecha && c.id in mapa).forEach((c) => {
      const leidas = filas.map((f) => (R.vacio(val(f, c.id)) ? undefined : R.leerFecha(val(f, c.id), orden, anio)));
      const formatos = leidas.filter(Boolean).map((l) => l.formato);
      const usual = formatos.length ? masFrecuente(formatos) : null;
      filas.forEach((f, i) => {
        const l = leidas[i], antes = val(f, c.id);
        f[c.id] = l ? l.iso : null;
        if (l === undefined) return;
        if (l === null) { f.pendientes = [...(f.pendientes || []), ['fecha_ilegible', c.id, antes]]; f[c.id + 'Mal'] = true; return; }
        f.celdas[mapa[c.id]] = { fecha: l.iso };
        if (l.invertida) f.pendientes = [...(f.pendientes || []), ['fecha_invertida', c.id, antes, R.mostrarFecha(l.iso)]];
        else if (l.formato !== usual) f.pendientes = [...(f.pendientes || []), ['fecha_formato', c.id, antes, R.mostrarFecha(l.iso), usual === 'fecha' ? 'Era texto, no una fecha de Excel' : `Formato: ${l.formato}`]];
      });
    });
    if ('sueldo' in mapa) {
      const textos = filas.filter((f) => typeof val(f, 'sueldo') === 'string').length;
      const conSimbolo = (v) => !/^-?\d+([.,]\d+)?$/.test(v);
      filas.forEach((f) => {
        const antes = val(f, 'sueldo');
        f.sueldo = null;
        if (R.vacio(antes)) return;
        const n = R.leerNumero(antes);
        if (n === null) { f.pendientes = [...(f.pendientes || []), ['sueldo_ilegible', 'sueldo', antes]]; return; }
        f.sueldo = n;
        f.celdas[mapa.sueldo] = n;
        // En un CSV todo es texto: ahí solo se informa si además traía símbolos.
        if (typeof antes === 'string' && (textos < filas.length / 2 || conSimbolo(antes))) {
          f.pendientes = [...(f.pendientes || []), ['sueldo_texto', 'sueldo', antes, n]];
        }
      });
    }

    // 3. Áreas: primero variantes de escritura, después lo que la persona decidió unir
    if ('area' in mapa) {
      const grupos = agrupar(filas.filter((f) => !R.vacio(val(f, 'area'))), (f) => R.clave(val(f, 'area')));
      grupos.forEach((grupo) => {
        const formas = grupo.map((f) => String(val(f, 'area')));
        const gritada = (s) => s === s.toUpperCase() && s.length > 4;
        const buenas = formas.filter((s) => !gritada(s) && s !== s.toLowerCase());
        const oficial = masFrecuente(buenas.length ? buenas : formas);
        grupo.forEach((f) => {
          const antes = String(val(f, 'area'));
          if (antes !== oficial) f.pendientes = [...(f.pendientes || []), ['area_variantes', 'area', antes, oficial]];
          f.area = oficial;
        });
      });
    }
    const conteo = {};
    filas.forEach((f) => { if (f.area) conteo[f.area] = (conteo[f.area] || 0) + 1; });
    const sugerencias = R.sugerirAreas(conteo);
    filas.forEach((f) => {
      if (!f.area) return;
      // Sigue la cadena (Adm > Administracion > Administración) sin quedar en círculo.
      const antes = f.area, vistas = new Set();
      while (Object.hasOwn(uniones, f.area) && !vistas.has(f.area)) { vistas.add(f.area); f.area = uniones[f.area]; }
      if (antes !== f.area) f.pendientes = [...(f.pendientes || []), ['area_unida', 'area', antes, f.area]];
      f.celdas[mapa.area] = f.area;
    });

    // 4. Repetidas exactas, ya con los datos normalizados
    const vistas = new Map();
    filas = filas.filter((f) => {
      const k = JSON.stringify(f.celdas);
      if (vistas.has(k)) { anotar('fila_duplicada', f, '', '', '', `Igual a la fila ${vistas.get(k)}`); return false; }
      vistas.set(k, f.n);
      return true;
    });
    filas.forEach((f) => {
      (f.espacios || []).forEach(([j, a, d]) => hallazgos.push({ regla: 'espacios', tipo: 'corregido', fila: f.n, columna: tabla.encabezado[j], antes: a, despues: d, detalle: '' }));
      (f.pendientes || []).forEach(([r, c, a, d, det]) => anotar(r, f, c, a instanceof Date ? R.mostrarFecha(a.toISOString().slice(0, 10)) : a, d, det));
    });

    // 5. Coherencia dentro de cada fila
    filas.forEach((f) => {
      f.estado = R.leerEstado(val(f, 'estado'));
      if ('legajo' in mapa && R.vacio(val(f, 'legajo'))) anotar('legajo_vacio', f, 'legajo');
      if ('area' in mapa && !f.area) anotar('area_vacia', f, 'area');
      if (!R.vacio(val(f, 'cuil')) && !R.cuilValido(val(f, 'cuil'))) { anotar('cuil_invalido', f, 'cuil', val(f, 'cuil')); f.cuilMal = true; }
      if ('ingreso' in mapa && !f.ingreso && !f.ingresoMal) anotar('ingreso_vacio', f, 'ingreso');
      if (f.ingreso && f.ingreso > corte) anotar('ingreso_futuro', f, 'ingreso', R.mostrarFecha(f.ingreso));
      if (f.ingreso && f.egreso && f.egreso < f.ingreso) {
        anotar('egreso_antes', f, 'egreso', R.mostrarFecha(f.egreso), '', `Ingreso: ${R.mostrarFecha(f.ingreso)}`);
      }
      if (f.estado === 'baja' && !f.egreso && !f.egresoMal) anotar('baja_sin_fecha', f, 'egreso');
      if (f.estado === 'activo' && f.egreso && f.egreso <= corte) anotar('activo_con_baja', f, 'estado', val(f, 'estado'), '', `Baja: ${R.mostrarFecha(f.egreso)}`);
      if (f.nacimiento && f.ingreso) {
        const edad = +f.ingreso.slice(0, 4) - +f.nacimiento.slice(0, 4) - (f.ingreso.slice(5) < f.nacimiento.slice(5) ? 1 : 0);
        if (edad < 16 || edad > 75) anotar('edad_ingreso', f, 'nacimiento', R.mostrarFecha(f.nacimiento), '', edad < 0 ? 'Nació después de ingresar' : `Edad al ingresar: ${edad}`);
      }
    });

    // 6. Entre filas: legajos y personas repetidas
    const legajo = (f) => (R.vacio(val(f, 'legajo')) ? null : String(val(f, 'legajo')).toUpperCase().replace(/^0+(?=.)/, ''));
    agrupar(filas, legajo).forEach((grupo) => {
      if (grupo.length < 2) return;
      const conFecha = grupo.every((f) => f.ingreso);
      const pisan = !conFecha || grupo.some((a, i) => grupo.slice(i + 1).some((b) => R.sePisan(a, b)));
      grupo.forEach((f, i) => {
        const otras = grupo.filter((o) => o !== f).map((o) => o.n).join(', ');
        anotar(pisan ? 'legajo_repetido' : 'reingreso', f, 'legajo', val(f, 'legajo'), '', `También en la fila ${otras}`);
        if (pisan && i > 0) f.noContar = true;
      });
    });
    const yaVistas = new Set();
    const persona = (clave) => agrupar(filas, clave).forEach((grupo) => {
      if (new Set(grupo.map((f) => legajo(f) || 'fila' + f.n)).size < 2) return;
      grupo.forEach((f) => {
        if (yaVistas.has(f)) return;
        yaVistas.add(f);
        anotar('misma_persona', f, 'nombre' in mapa ? 'nombre' : 'cuil', val(f, 'nombre') ?? val(f, 'cuil'), '', `Coincide con la fila ${grupo.filter((o) => o !== f).map((o) => o.n).join(', ')}`);
      });
    });
    persona((f) => (R.vacio(val(f, 'cuil')) || f.cuilMal ? null : String(val(f, 'cuil')).replace(/\D/g, '')));
    persona((f) => (R.vacio(val(f, 'nombre')) || !f.nacimiento ? null : R.clave(val(f, 'nombre')) + f.nacimiento));

    // 7. Sueldos contra la mediana del puesto (con 5 casos o más)
    const porPuesto = agrupar(filas.filter((f) => f.sueldo > 0), (f) => (R.vacio(val(f, 'puesto')) ? null : R.clave(val(f, 'puesto'))));
    filas.forEach((f) => {
      if (f.sueldo === null || f.sueldo === undefined) return;
      const pares = R.vacio(val(f, 'puesto')) ? null : porPuesto.get(R.clave(val(f, 'puesto')));
      const med = pares && pares.length >= 5 ? mediana(pares.map((p) => p.sueldo)) : null;
      if (f.sueldo <= 0 || (med && (f.sueldo >= med * 5 || f.sueldo <= med / 5))) {
        anotar('sueldo_raro', f, 'sueldo', f.sueldo, '', med ? `Mediana del puesto: ${med}` : '');
      }
    });

    return { filas, hallazgos, sugerencias, leidas: tabla.filas.length };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
