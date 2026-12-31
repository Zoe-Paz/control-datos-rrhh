/* Pantalla. Todo texto que viene del archivo entra con textContent, nunca como HTML. */
(function () {
  'use strict';
  const R = globalThis.RRHH;
  const $ = (id) => document.getElementById(id);
  const FILAS_VISIBLES = 100;
  let libro = null; // { nombre, hojas: [{ nombre, filas }] }
  let mapa = {}, uniones = {}, ultimo = null;

  const h = (etiqueta, props, ...hijos) => {
    const e = document.createElement(etiqueta);
    Object.entries(props || {}).forEach(([k, v]) => (k in e ? (e[k] = v) : e.setAttribute(k, v)));
    e.append(...hijos.flat().filter((x) => x !== null && x !== undefined));
    return e;
  };
  const s = (etiqueta, attrs, ...hijos) => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', etiqueta);
    Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v));
    e.append(...hijos);
    return e;
  };
  const num = (n, dec = 0) => n.toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const pct = (n) => (n === null ? 's/d' : num(n, 1) + '%');
  const plural = (n, uno, varios) => `${num(n)} ${n === 1 ? uno : varios}`;
  const hoy = () => { const d = new Date(); return R.iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  const mostrar = (v) => (typeof v === 'number' ? v.toLocaleString('es-AR') : String(v));

  const tabla = (titulos, filas, numericas = [], total = false) => h('div', { className: 'tabla', tabIndex: 0 },
    h('table', {},
      h('thead', {}, h('tr', {}, titulos.map((t, j) => h('th', { className: numericas.includes(j) ? 'num' : '' }, t)))),
      h('tbody', {}, filas.map((f, i) => h('tr', { className: total && i === filas.length - 1 ? 'total' : '' },
        f.map((c, j) => h('td', { className: numericas.includes(j) ? 'num' : '' }, String(c))))))));

  // ---------- Carga ----------
  async function abrir(archivo) {
    $('aviso').textContent = '';
    try {
      const nombre = archivo.name.toLowerCase();
      let hojas;
      if (nombre.endsWith('.xls')) throw new Error('El formato .xls es muy viejo. Abrilo en Excel y guardalo como .xlsx.');
      if (nombre.endsWith('.xlsx')) {
        let leidas;
        try { leidas = await readXlsxFile(archivo, { trim: false }); }
        catch (e) { console.error(e); throw new Error('No pude abrir el Excel. Fijate que no tenga contraseña y que esté guardado como .xlsx.'); }
        hojas = leidas.map((x) => ({ nombre: x.sheet, filas: x.data }));
      } else if (/\.(csv|txt)$/.test(nombre)) {
        hojas = [{ nombre: 'CSV', filas: R.leerCSV(R.decodificar(await archivo.arrayBuffer())) }];
      } else throw new Error('Tiene que ser un archivo .xlsx o .csv.');
      cargar({ nombre: archivo.name, hojas }, hoy());
    } catch (e) { $('aviso').textContent = e.message; }
  }

  function cargar(nuevo, corte) {
    const conDatos = nuevo.hojas.filter((x) => x.filas.filter((f) => !f.every(R.vacio)).length > 1);
    if (!conDatos.length) throw new Error('El archivo no tiene filas con datos.');
    libro = { ...nuevo, hojas: conDatos };
    $('hoja').replaceChildren(...conDatos.map((x, i) => h('option', { value: String(i) }, x.nombre)));
    $('campoHoja').hidden = conDatos.length < 2;
    $('corte').value = corte;
    $('orden').value = 'dmy';
    elegirHoja();
    $('resultado').hidden = false;
    $('resultado').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function elegirHoja() {
    const hoja = libro.hojas[+$('hoja').value];
    const i = R.detectarEncabezado(hoja.filas);
    const datos = hoja.filas.slice(i + 1);
    const ancho = hoja.filas.slice(i).reduce((m, f) => Math.max(m, f.length), 0);
    // Una columna sin título se conserva, salvo que esté toda vacía.
    const cuales = Array.from({ length: ancho }, (_, j) => j).filter((j) => !R.vacio(hoja.filas[i][j]) || datos.some((f) => !R.vacio(f[j])));
    libro.tabla = {
      encabezado: cuales.map((j) => (R.vacio(hoja.filas[i][j]) ? `Columna ${j + 1}` : R.limpiarTexto(hoja.filas[i][j]))),
      filas: datos.map((f) => cuales.map((j) => f[j] ?? null)),
      primeraFila: i + 2,
    };
    mapa = R.mapearColumnas(libro.tabla.encabezado);
    uniones = {};
    pintarMapa();
    $('columnas').open = !('ingreso' in mapa) || !('legajo' in mapa);
    calcular();
  }

  function pintarMapa() {
    $('mapa').replaceChildren(...R.CAMPOS.map((c) => {
      const sel = h('select', {}, h('option', { value: '' }, 'No está'),
        libro.tabla.encabezado.map((t, i) => h('option', { value: String(i), selected: mapa[c.id] === i }, t)));
      sel.addEventListener('change', () => {
        if (sel.value === '') delete mapa[c.id];
        else {
          Object.keys(mapa).forEach((k) => { if (mapa[k] === +sel.value) delete mapa[k]; });
          mapa[c.id] = +sel.value;
        }
        uniones = {};
        pintarMapa(); calcular();
      });
      return h('label', {}, c.nombre, sel);
    }));
  }

  // ---------- Resultado ----------
  function calcular() {
    const corte = $('corte').value;
    if (!corte) return;
    const r = R.revisar(libro.tabla, mapa, { corte, orden: $('orden').value, uniones });
    const m = R.metricas(r.filas, corte);
    ultimo = { r, m };
    $('archivoActual').replaceChildren(h('b', {}, libro.nombre), `, ${plural(r.leidas, 'fila leída', 'filas leídas')}`);
    $('resumenColumnas').textContent = `(${Object.keys(mapa).length} de ${R.CAMPOS.length})`;

    const revisar = r.hallazgos.filter((x) => x.tipo === 'revisar'), corregido = r.hallazgos.filter((x) => x.tipo === 'corregido');
    const conProblema = r.filas.filter((f) => f.revisar.size).length;
    const dato = (n, t) => h('div', {}, h('b', {}, n), h('span', {}, t));
    $('numeros').replaceChildren(
      dato(num(r.filas.length), 'filas quedaron'),
      dato(num(conProblema), conProblema === 1 ? 'fila para revisar' : 'filas para revisar'),
      dato(num(corregido.length), corregido.length === 1 ? 'corrección hecha' : 'correcciones hechas'));
    pintarSugerencias(r.sugerencias);
    pintarGrupos('revisar', revisar, 'No encontré nada para revisar.');
    pintarGrupos('corregido', corregido, 'No hizo falta corregir nada.');
    pintarReporte(m);
  }

  function pintarSugerencias(lista) {
    if (!lista.length) { $('sugerencias').replaceChildren(); return; }
    $('sugerencias').replaceChildren(h('div', { className: 'sugerir' },
      h('h3', {}, '¿Son la misma área?'),
      h('p', { className: 'nota' }, 'Se parecen, pero no las uno sin preguntarte. Marcá las que sí.'),
      lista.map((x) => {
        const caja = h('input', { type: 'checkbox', checked: uniones[x.de] === x.a });
        caja.dataset.area = x.de;
        caja.addEventListener('change', () => {
          if (caja.checked) uniones[x.de] = x.a; else delete uniones[x.de];
          calcular();
          [...document.querySelectorAll('.sugerir input')].find((c) => c.dataset.area === x.de)?.focus();
        });
        return h('label', {}, caja, ` ${x.de} es ${x.a} (${plural(x.filas, 'fila', 'filas')})`);
      })));
  }

  function pintarGrupos(id, lista, vacio) {
    const abiertos = new Set([...$(id).querySelectorAll('details[open]')].map((d) => d.dataset.regla));
    const grupos = Object.keys(R.REGLAS).map((k) => [k, lista.filter((x) => x.regla === k)]).filter(([, l]) => l.length);
    if (!grupos.length) { $(id).replaceChildren(h('p', { className: 'nota' }, vacio)); return; }
    $(id).replaceChildren(...grupos.map(([regla, l]) => {
      const [, titulo, explicacion] = R.REGLAS[regla];
      const cols = [['Fila', (x) => x.fila], ['Columna', (x) => x.columna], ['Decía', (x) => mostrar(x.antes)], ['Quedó', (x) => mostrar(x.despues)], ['Detalle', (x) => x.detalle]]
        .filter(([, fn]) => l.some((x) => fn(x) !== ''));
      const d = h('details', { open: abiertos.has(regla) },
        h('summary', {}, titulo + ' ', h('span', {}, `(${num(l.length)})`)),
        h('p', {}, explicacion),
        tabla(cols.map((c) => c[0]), l.slice(0, FILAS_VISIBLES).map((x) => cols.map((c) => c[1](x)))),
        l.length > FILAS_VISIBLES ? h('p', { className: 'nota' }, `Se ven las primeras ${FILAS_VISIBLES}. Están todas en el Excel que descargás.`) : null);
      d.dataset.regla = regla;
      return d;
    }));
  }

  function pintarReporte(m) {
    const caja = $('contenidoReporte');
    if (!('ingreso' in mapa)) { caja.replaceChildren(h('p', {}, 'Para armar el reporte falta la fecha de ingreso. Si está en el archivo, elegila en "Columnas detectadas".')); return; }
    const dato = (n, t) => h('div', {}, h('b', {}, n), h('span', {}, t));
    const excluidas = m.excluidas.reduce((t, x) => t + x.n, 0);
    const fila = (a) => [a.area, num(a.dotacion), num(a.altas), num(a.bajas), pct(a.rotacion)];
    const partes = [
      h('p', { className: 'nota' }, `Del ${R.mostrarFecha(m.desde)} al ${R.mostrarFecha(m.corte)}.`),
      h('div', { className: 'numeros' },
        dato(num(m.total.dotacion), 'personas al corte'), dato(num(m.total.altas), 'altas'),
        dato(m.hayBajas ? num(m.total.bajas) : 's/d', 'bajas'), dato(pct(m.total.rotacion), 'rotación del período'),
        dato(m.antiguedad === null ? 's/d' : num(m.antiguedad, 1), 'años de antigüedad promedio')),
    ];
    if (!m.hayBajas) partes.push(h('p', {}, h('b', {}, 'No hay ninguna baja con fecha en el archivo. '), 'Seguramente trae solo al personal activo. Así no se puede calcular la rotación, y la dotación de los meses anteriores queda más baja que la real.'));
    if (excluidas) partes.push(h('p', { className: 'nota' }, `Quedaron afuera del cálculo ${plural(excluidas, 'fila', 'filas')}: ${m.excluidas.map((x) => `${x.n} ${x.motivo}`).join(', ')}.`));
    partes.push(h('div', { className: 'graficos' },
      grafico('Dotación al cierre de cada mes', m.mensual, 'dotacion', (v) => num(v), 'linea'),
      m.hayBajas ? grafico('Rotación mensual (%)', m.mensual, 'rotacion', pct, 'barras') : null));
    if ('area' in mapa) partes.push(h('h3', {}, 'Por área'), tabla(['Área', 'Personas', 'Altas', 'Bajas', 'Rotación'], [...m.areas, { area: 'Total', ...m.total }].map(fila), [1, 2, 3, 4], true));
    partes.push(h('details', {}, h('summary', {}, 'Ver mes por mes'),
      tabla(['Mes', 'Personas', 'Altas', 'Bajas', 'Rotación'], m.mensual.map((x) => [x.nombre + (x.parcial ? ' (parcial)' : ''), num(x.dotacion), num(x.altas), num(x.bajas), pct(x.rotacion)]), [1, 2, 3, 4])));
    partes.push(h('p', { className: 'nota' }, 'Rotación = bajas del período / dotación promedio. El día de la baja la persona ya no cuenta como activa. En áreas chicas una sola baja mueve mucho el porcentaje.'));
    caja.replaceChildren(...partes);
  }

  function grafico(titulo, datos, campo, formato, tipo) {
    const W = 460, H = 220, izq = 34, arriba = 18, abajo = 26, alto = H - arriba - abajo, paso = (W - izq) / datos.length;
    const valores = datos.map((d) => d[campo] || 0);
    const bruto = (Math.max(...valores) || 1) / 4, pot = 10 ** Math.floor(Math.log10(bruto));
    let salto = [1, 2, 2.5, 5, 10].map((k) => k * pot).find((x) => x >= bruto - 1e-9);
    if (tipo === 'linea') salto = Math.max(1, Math.ceil(salto));
    const tope = Math.ceil(Math.max(...valores, salto) / salto - 1e-9) * salto;
    const x = (i) => izq + paso * (i + 0.5), y = (v) => arriba + alto * (1 - v / tope);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': titulo });
    for (let v = 0; v <= tope + 1e-9; v += salto) {
      const t = s('text', { x: izq - 6, y: y(v) + 4, 'text-anchor': 'end' });
      t.textContent = num(v, salto % 1 ? (salto * 10 % 1 ? 2 : 1) : 0);
      svg.append(s('line', { class: 'grilla', x1: izq, x2: W, y1: y(v), y2: y(v) }), t);
    }
    if (tipo === 'linea') {
      svg.append(s('path', { class: 'linea', d: valores.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('') }));
      svg.append(s('circle', { class: 'punto', cx: x(datos.length - 1), cy: y(valores.at(-1)), r: 5 }));
    } else {
      valores.forEach((v, i) => {
        const a = Math.min(24, paso - 6), al = y(0) - y(v), r = Math.min(4, al), x0 = x(i) - a / 2;
        if (v > 0) svg.append(s('path', { class: 'barraG', d: `M${x0},${y(0)}V${y(v) + r}Q${x0},${y(v)} ${x0 + r},${y(v)}H${x0 + a - r}Q${x0 + a},${y(v)} ${x0 + a},${y(v) + r}V${y(0)}Z` }));
      });
    }
    // Etiqueta directa solo en el dato que más importa: el último o el máximo.
    const clave = tipo === 'linea' ? datos.length - 1 : valores.indexOf(Math.max(...valores));
    const etiqueta = s('text', { class: 'valor', x: x(clave), y: y(valores[clave]) - 9, 'text-anchor': 'middle' });
    etiqueta.textContent = formato(datos[clave][campo]);
    svg.append(etiqueta);
    const fig = h('figure', {}, h('figcaption', {}, titulo), svg);
    const globo = h('div', { className: 'globo', hidden: true });
    datos.forEach((d, i) => {
      if (i % 2 === (datos.length - 1) % 2) {
        const t = s('text', { x: x(i), y: H - 6, 'text-anchor': 'middle' });
        t.textContent = d.nombre; svg.append(t);
      }
      const z = s('rect', { class: 'zona', x: izq + paso * i, y: arriba, width: paso, height: alto, tabindex: 0, role: 'img', 'aria-label': `${d.nombre}: ${formato(d[campo])}` });
      const ver = () => {
        globo.replaceChildren(h('b', {}, formato(d[campo])), ` ${d.nombre}${d.parcial ? ' (parcial)' : ''}`);
        globo.hidden = false;
        const caja = svg.getBoundingClientRect(), f = fig.getBoundingClientRect(), k = caja.width / W;
        globo.style.left = Math.min(Math.max(x(i) * k, 55), caja.width - 55) + 'px';
        globo.style.top = caja.top - f.top + y(valores[i]) * k - 8 + 'px';
      };
      z.addEventListener('pointerenter', ver); z.addEventListener('focus', ver);
      z.addEventListener('pointerleave', () => { globo.hidden = true; }); z.addEventListener('blur', () => { globo.hidden = true; });
      svg.append(z);
    });
    fig.append(globo);
    return fig;
  }

  // ---------- Eventos ----------
  $('archivo').addEventListener('change', (e) => { if (e.target.files[0]) abrir(e.target.files[0]); e.target.value = ''; });
  ['dragover', 'drop'].forEach((t) => window.addEventListener(t, (e) => e.preventDefault()));
  $('zona').addEventListener('dragover', () => $('zona').classList.add('encima'));
  $('zona').addEventListener('dragleave', () => $('zona').classList.remove('encima'));
  $('zona').addEventListener('drop', (e) => { $('zona').classList.remove('encima'); if (e.dataTransfer.files[0]) abrir(e.dataTransfer.files[0]); });
  $('verEjemplo').addEventListener('click', () => {
    const e = globalThis.RRHH_EJEMPLO;
    $('aviso').textContent = '';
    cargar({ nombre: e.nombre, hojas: [{ nombre: 'CSV', filas: R.leerCSV(e.csv) }] }, e.corte);
  });
  $('hoja').addEventListener('change', elegirHoja);
  $('corte').addEventListener('change', calcular);
  $('orden').addEventListener('change', calcular);
  $('imprimir').addEventListener('click', () => window.print());
  $('descargar').addEventListener('click', async () => {
    $('aviso').textContent = '';
    try {
      const nombre = libro.nombre.replace(/\.[^.]+$/, '') + '-limpio.xlsx';
      await writeXlsxFile(R.hojas(libro.tabla.encabezado, ultimo.r, ultimo.m)).toFile(nombre);
    } catch (e) { console.error(e); $('aviso').textContent = 'No pude armar el Excel. Probá de nuevo.'; $('aviso').scrollIntoView(); }
  });
})();
