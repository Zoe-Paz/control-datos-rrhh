# Control de datos de RRHH

Subís la planilla de personal (Excel o CSV) y en un rato tenés:

1. **Qué está mal**, fila por fila y explicado en criollo.
2. **El archivo limpio**, con todo lo que se corrigió anotado.
3. **La dotación y la rotación** de los últimos 12 meses, en total y por área.

Es una página web: no se instala nada y no hace falta saber programar.
El archivo **no sale de tu computadora** (abajo está cómo comprobarlo).

![Reporte de dotación y rotación con datos ficticios](docs/reporte.png)

> Los datos del ejemplo son ficticios, los genera `scripts/generar_ejemplo.js`.

## Por qué

Antes de hacer cualquier tablero de RRHH hay que pelearse con la planilla: "RRHH" y "Recursos Humanos"
como dos áreas distintas, bajas sin fecha, un sueldo con un cero de más, un ingreso el 31 de febrero.
Si nadie lo mira, la rotación da mal y no te enterás.

## Cómo usarlo

1. Bajá el repo: *Code → Download ZIP*, y descomprimilo.
2. Abrí `index.html` con doble clic (probado en Chrome).
3. Arrastrá tu planilla, o probá con la nómina ficticia.
4. Mirá lo que quedó "para revisar" y descargá el Excel limpio.

Reconoce solo las columnas más comunes (legajo, nombre, CUIL, área, puesto, fechas, estado, sueldo).
Si alguna la toma mal, se cambia en "Columnas detectadas". Para el reporte alcanza con la fecha de
ingreso, y para la rotación hace falta también la de baja.

## Qué revisa

La regla general: **si hay una sola lectura posible, se corrige; si hay que decidir, se avisa y no se toca.**

| Lo corrige solo | Lo marca para que lo revises |
|---|---|
| Filas vacías y copias exactas | Legajo vacío o repetido con datos distintos |
| Espacios de más | Misma persona con dos legajos, posibles reingresos |
| Áreas que cambian solo en mayúsculas o tildes | CUIL con dígito verificador incorrecto |
| Fechas en distintos formatos | Fechas que no existen, o con día y mes al revés |
| Sueldos guardados como texto | Baja anterior al ingreso, baja sin fecha, activo con fecha de baja |
| | Edad de ingreso rara, sueldo fuera de escala para el puesto |

Las áreas parecidas ("Adm." y "Administración") las sugiere, y las une solo si vos marcás que sí.

## Cómo calcula

- **Dotación** en una fecha: ingresó ese día o antes, y no tiene baja o la baja es posterior.
- **Rotación** del período: bajas / dotación promedio × 100. El promedio usa el arranque y los 12 cierres de mes.
- **Lo que no se puede contar queda afuera** (por ejemplo, una baja sin fecha) y el reporte dice cuántas filas son y por qué.
- **Si el archivo no trae bajas**, no muestra 0% de rotación: avisa que no se puede calcular.

## Privacidad

Una nómina tiene sueldos y documentos, no es para subir a cualquier página. Acá:

- Todo corre en tu navegador, no hay servidor.
- La página tiene prohibido conectarse a internet (`connect-src 'none'`, en la línea 7 de `index.html`): si algún código intentara mandar datos, el navegador lo bloquea.
- Si querés comprobarlo, desconectá el wifi y usala igual.
- El `.gitignore` no deja subir planillas al repo por error.

## Lo que no hace

- No lee `.xls` (el formato viejo) ni archivos con contraseña.
- El CUIL válido quiere decir que el número está bien formado, no que sea de esa persona.
- Una fecha como 05/03 puede ser marzo o mayo: por defecto lee día/mes, y se puede cambiar.
- El Excel que descargás trae los datos, no los colores ni las fórmulas del original.

## Estructura

```
index.html      la página
js/lectura.js   CSV, encabezado, columnas, fechas y números
js/reglas.js    las reglas de calidad
js/metricas.js  dotación y rotación
js/exportar.js  el Excel de salida
js/app.js       la pantalla
tests/          25 pruebas
ejemplo/        nómina ficticia con errores a propósito
vendor/         read-excel-file y write-excel-file (licencia MIT)
```

Para correr las pruebas (Node 22 o más nuevo, sin instalar dependencias): `npm test`

---

### English summary
A browser page that checks and cleans messy HR spreadsheets (Excel/CSV), explains every issue,
and builds a 12-month headcount and turnover report. Nothing to install, and the file never
leaves your computer. The interface is in Spanish.

---

Hecho por **Zoé Paz** · [LinkedIn](https://www.linkedin.com/in/zoe-paz) · [zoepaz.dev](https://zoepaz.dev)
También: [People Analytics pipeline](https://github.com/Zoe-Paz/people-analytics-pipeline) · [agente de búsqueda laboral](https://github.com/Zoe-Paz/job-search-agent)
