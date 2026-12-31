/* Genera una nómina 100% ficticia y le mete errores a propósito.
   Uso: node scripts/generar_ejemplo.js */
const fs = require('fs'), path = require('path');
let semilla = 7;
const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
const entero = (a, b) => a + Math.floor(azar() * (b - a + 1));
const uno = (l) => l[entero(0, l.length - 1)];
const NOMBRES = ['Laura', 'Martín', 'Sofía', 'Diego', 'Carla', 'Nicolás', 'Valeria', 'Pablo', 'Julia', 'Tomás', 'Micaela', 'Andrés', 'Paula', 'Federico', 'Lucía', 'Gonzalo'];
const APELLIDOS = ['Gómez', 'Fernández', 'Rossi', 'Pereyra', 'Acosta', 'Medina', 'Suárez', 'Benítez', 'Molina', 'Castro', 'Ortiz', 'Silva', 'Núñez', 'Cabrera', 'Ríos'];
const AREAS = [['Ventas', 34, 0.34], ['Operaciones', 42, 0.24], ['Administración', 18, 0.12], ['Sistemas', 16, 0.22], ['Recursos Humanos', 10, 0.1]];
const PUESTOS = [['Analista', 1900000], ['Coordinador', 2900000], ['Asistente', 1300000]];
const dia = (iso) => iso.split('-').reverse().join('/');
const fecha = (a, b) => new Date(Date.parse(a) + azar() * (Date.parse(b) - Date.parse(a))).toISOString().slice(0, 10);
const cuil = () => {
  for (;;) {
    // Número inventado al azar, con el dígito verificador bien calculado.
    const b = uno(['20', '27']) + '99' + String(entero(0, 999999)).padStart(6, '0');
    const r = (11 - ([5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((t, p, i) => t + p * +b[i], 0) % 11)) % 11;
    if (r < 10) return `${b.slice(0, 2)}-${b.slice(2)}-${r}`;
  }
};
const COL = ['Legajo', 'Apellido y nombre', 'CUIL', 'Área', 'Puesto', 'Fecha de nacimiento', 'Fecha de ingreso', 'Fecha de baja', 'Estado', 'Sueldo bruto'];
const usados = new Set(), filas = [];
let legajo = 1001;
AREAS.forEach(([area, n, salida]) => {
  for (let i = 0; i < n; i++) {
    let nombre;
    do nombre = `${uno(APELLIDOS)}, ${uno(NOMBRES)}`; while (usados.has(nombre));
    usados.add(nombre);
    const ingreso = fecha('2017-02-01', '2026-10-30');
    const [puesto, base] = uno(PUESTOS);
    const desde = ingreso > '2025-08-01' ? ingreso : '2025-08-01';
    const egreso = azar() < salida ? fecha(new Date(Date.parse(desde) + 20 * 864e5).toISOString().slice(0, 10), '2026-11-28') : '';
    filas.push([legajo++, nombre, cuil(), area, puesto, dia(fecha('1968-01-01', '2000-12-31')), dia(ingreso), egreso && dia(egreso), egreso ? 'Baja' : 'Activo', Math.round(base * (0.85 + azar() * 0.4) / 1000) * 1000]);
  }
});
filas.sort(() => azar() - 0.5);
const f = (i) => filas[i];
const activos = filas.filter((x) => !x[7]), bajas = filas.filter((x) => x[7]);
// Áreas escritas de varias formas
filas.filter((x) => x[3] === 'Ventas').slice(0, 5).forEach((x, i) => { x[3] = ['VENTAS', 'ventas', 'Ventas ', 'VENTAS', 'Vetnas'][i]; });
filas.filter((x) => x[3] === 'Administración').slice(0, 5).forEach((x, i) => { x[3] = ['Administracion', 'ADMINISTRACIÓN', 'Adm.', 'Administracion', ' Administración'][i]; });
filas.filter((x) => x[3] === 'Recursos Humanos').slice(0, 3).forEach((x) => { x[3] = 'RRHH'; });
activos[3][3] = '';
// Fechas
const [d1, m1, y1] = activos[5][6].split('/'); activos[5][6] = `${y1}-${m1}-${d1}`;
const [d2, m2, y2] = activos[8][6].split('/'); activos[8][6] = `${y2}-${m2}-${d2}`;
activos[10][6] = '31/02/2023'; activos[12][6] = '04/25/2024'; activos[14][6] = '15 de marzo de 2022'; activos[16][6] = ''; activos[18][6] = '10/03/2062';
activos[20][5] = '14/08/2016';
// Bajas
bajas[1][7] = ''; bajas[4][7] = ''; bajas[2][8] = 'Activo'; bajas[6][7] = '02/01/2016';
// Sueldos y CUIL
activos[22][9] *= 10; activos[24][9] = 0; activos[26][9] = '$ ' + activos[26][9].toLocaleString('es-AR'); activos[28][9] = 'a confirmar';
activos[30][2] = activos[30][2].slice(0, -1) + ((+activos[30][2].slice(-1) + 3) % 10); activos[32][2] = '20-9912345-1';
activos[34][1] = activos[34][1].replace(', ', ',  ');
// Legajos: repetido, vacío, persona con dos legajos y reingreso
activos[36][0] = activos[37][0]; activos[38][0] = '';
const doble = [...activos[40]]; doble[0] = legajo++; filas.splice(30, 0, doble);
const vuelve = [...bajas[8]]; const [vd, vm, vy] = vuelve[7].split('/');
bajas[8][6] = '05/04/2021'; bajas[8][7] = '10/02/2024'; vuelve[6] = '03/06/2024'; vuelve[7] = `${vd}/${vm}/${vy}`; filas.splice(70, 0, vuelve);
// Copias exactas y una fila vacía en el medio
filas.splice(50, 0, [...f(12)], [...f(21)]);
filas.splice(90, 0, COL.map(() => ''));

const comillas = (v) => (/[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const csv = [COL, ...filas].map((x) => x.map(comillas).join(';')).join('\n') + '\n';
const dir = path.join(__dirname, '..', 'ejemplo');
fs.writeFileSync(path.join(dir, 'nomina-ficticia.csv'), '\ufeff' + csv);
fs.writeFileSync(path.join(dir, 'ejemplo.js'), '/* Generado por scripts/generar_ejemplo.js. Datos ficticios. */\nglobalThis.RRHH_EJEMPLO = ' + JSON.stringify({ nombre: 'nomina-ficticia.csv', corte: '2026-11-30', csv }) + ';\n');
console.log(filas.length + ' filas');
