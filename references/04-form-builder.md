# 04 · Form Builder Engine

El pipeline de construcción de formularios transforma una descripción en lenguaje natural (o un archivo
estructurado) en un XLSForm válido listo para desplegar en KoboToolbox. Es el módulo más complejo del
sistema y debe implementarse en el orden descrito aquí.

---

## Orden de implementación del módulo formBuilder/

1. `questionTypeMapper.ts` — el más simple, base para todo lo demás
2. `logicBuilder.ts` — sin este, los formularios no tienen inteligencia
3. `xlsformValidator.ts` — necesario antes de subir cualquier formulario
4. `xlsformSerializer.ts` — convierte el JSON interno a archivo .xlsx
5. `nlFormBuilder.ts` — el motor principal
6. `excelParser.ts` — para archivos Excel existentes
7. `wordParser.ts` — para documentos Word

---

## Modelo interno del XLSForm (XLSFormJSON)

Todo el pipeline trabaja con esta estructura interna antes de serializar:

```typescript
interface XLSFormJSON {
  survey: SurveyRow[]
  choices: ChoiceRow[]
  settings: SettingsRow
}

interface SurveyRow {
  type: string            // "text" | "integer" | "select_one X" | "begin_group" | etc.
  name: string            // nombre del campo (snake_case, sin caracteres especiales)
  label: string           // etiqueta visible al recolector
  hint?: string           // nota adicional
  required?: "yes" | "no" | string  // puede ser expresión
  relevant?: string       // expresión de skip logic (XPath)
  constraint?: string     // expresión de validación
  constraint_message?: string
  calculation?: string    // para preguntas de tipo "calculate"
  appearance?: string     // "multiline" | "numbers" | "rating" | etc.
  default?: string
  readonly?: "yes" | "no"
  media_image?: string
}

interface ChoiceRow {
  list_name: string
  name: string            // valor interno (XML value)
  label: string           // etiqueta visible
}

interface SettingsRow {
  form_title: string
  form_id: string         // snake_case del título
  default_language: string
  version: string         // timestamp: "YYYYMMDDHHMMSS"
  style?: string          // "theme-grid" para Enketo grid
}
```

---

## questionTypeMapper.ts

Mapea frases en lenguaje natural al tipo XLSForm correcto.

**Tabla de mapeo principal:**

| Frase de usuario | Tipo XLSForm | Notas |
|-----------------|--------------|-------|
| "nombre", "texto", "descripción", "comentario" | `text` | |
| "número", "cantidad", "edad", "año" | `integer` | |
| "decimal", "peso", "talla", "porcentaje" | `decimal` | |
| "sí/no", "verdadero/falso", "¿tiene...?" | `select_one yes_no` | Crear lista `yes_no` con opciones Sí/No |
| "fecha", "cuándo", "día" | `date` | |
| "hora", "tiempo" | `time` | |
| "fecha y hora" | `datetime` | |
| "foto", "imagen", "captura" | `image` | |
| "audio", "grabación", "voz" | `audio` | |
| "video" | `video` | |
| "firma" | `signature` | Solo en Enketo |
| "GPS", "ubicación", "coordenadas", "punto" | `geopoint` | |
| "área", "polígono" | `geoshape` | |
| "ruta", "trayecto" | `geotrace` | |
| "selección única", "elige uno", "opción" | `select_one {list_name}` | |
| "selección múltiple", "varios", "elige todos" | `select_multiple {list_name}` | |
| "código de barras", "QR" | `barcode` | |
| "cálculo", "automático", "suma" | `calculate` | Requiere expression |
| "nota", "instrucción", "aviso" | `note` | |

**Regla para generar `name`:** Tomar la etiqueta, convertir a minúsculas, reemplazar espacios y
acentos por guiones bajos, eliminar caracteres especiales. Ej: "Nombre del responsable" → `nombre_del_responsable`.

**Regla para listas de opciones:** Si el usuario menciona opciones específicas ("Norte, Sur, Este, Oeste"),
crear la lista en `choices`. Si no las especifica, marcar la pregunta con `TODO_OPTIONS` para que el
agente pregunte al usuario por las opciones antes de finalizar.

---

## logicBuilder.ts

Infiere y construye expresiones XPath para skip logic, constraints y cálculos a partir de
descripciones en lenguaje natural.

### Skip logic (campo `relevant`)

**Patrones a detectar y traducir:**

| Patrón en texto | Expresión XPath |
|-----------------|-----------------|
| "si [pregunta] es [valor]" | `${campo} = 'valor'` |
| "si [pregunta] no es [valor]" | `${campo} != 'valor'` |
| "si [pregunta] es mayor que N" | `${campo} > N` |
| "solo si respondió sí a [pregunta]" | `${campo} = 'yes'` |
| "si seleccionó [opción] en [pregunta]" | `selected(${campo}, 'opcion')` |
| "si la edad es mayor de 18" | `${edad} >= 18` |
| "mostrar solo si hay hijos" | `${tiene_hijos} = 'yes'` |

**Regla:** Si la lógica involucra más de 2 condiciones, usar `and`/`or`:
`${campo1} = 'valor' and ${campo2} > 5`

### Constraints (campo `constraint`)

| Patrón | Expresión |
|--------|-----------|
| "entre N y M" | `. >= N and . <= M` |
| "máximo N caracteres" | `string-length(.) <= N` |
| "solo números positivos" | `. > 0` |
| "teléfono de 10 dígitos" | `regex(., '^\d{10}$')` |
| "email válido" | `regex(., '^[^@]+@[^@]+\.[^@]+$')` |

### Cálculos (campo `calculation`)

| Patrón | Expresión |
|--------|-----------|
| "suma de [campo1] y [campo2]" | `${campo1} + ${campo2}` |
| "edad en años desde [fecha]" | `floor((today() - date(${fecha_nacimiento})) div 365.25)` |
| "conteo de repeticiones" | `count(${grupo_repetible})` |
| "concatenar [campo1] y [campo2]" | `concat(${campo1}, ' ', ${campo2})` |

### Grupos repetibles

Si el usuario dice "para cada [entidad] registrar [campos]", crear un grupo repetible:
```
begin_repeat  nombre_grupo  label="Por cada [entidad]"
  ...campos del grupo...
end_repeat
```

Con `repeat_count` si el usuario especificó un número fijo.

---

## xlsformValidator.ts

Valida el `XLSFormJSON` interno antes de serializar. Detectar y reportar:

**Errores críticos (bloquean la subida):**
- Pregunta con `type: "select_one X"` donde `X` no tiene correspondencia en `choices`
- Campo `name` duplicado en la hoja `survey`
- Expresión `relevant` o `constraint` que referencia un campo que no existe (`${campo_inexistente}`)
- `begin_group` sin su correspondiente `end_group`
- `begin_repeat` sin su correspondiente `end_repeat`
- `name` con caracteres inválidos (espacios, tildes, caracteres especiales)

**Advertencias (permiten la subida pero se informan):**
- Pregunta sin `required` definido en formularios que parecen de recolección crítica
- Grupo sin etiqueta
- Lista de opciones referenciada pero con menos de 2 opciones
- Pregunta `calculate` sin `readonly: "yes"`

**Formato del reporte:**
```typescript
interface ValidationReport {
  valid: boolean
  errors: Array<{ row: number; field: string; message: string }>
  warnings: Array<{ row: number; field: string; message: string }>
}
```

---

## xlsformSerializer.ts

Convierte `XLSFormJSON` → Buffer de archivo `.xlsx` usando la librería `xlsx`.

**Reglas de serialización:**
- Hoja `survey`: columnas en orden `type, name, label, hint, required, relevant, constraint, constraint_message, calculation, appearance, default, readonly`
- Hoja `choices`: columnas `list_name, name, label`
- Hoja `settings`: columnas `form_title, form_id, default_language, version, style`
- Todas las celdas son tipo string (XLSForm lo requiere)
- Primera fila: headers exactos (no traducir — Kobo espera en inglés)
- Encoding UTF-8

---

## nlFormBuilder.ts

El motor principal. Recibe una descripción en lenguaje natural y produce un `XLSFormJSON` completo.

### Pipeline de construcción

```
descripción en NL
  ↓
1. Extraer metadatos del formulario
   (título, propósito, idioma, si es repetible, número estimado de preguntas)
  ↓
2. Extraer preguntas individuales
   (una por oración/ítem en la descripción)
  ↓
3. Para cada pregunta: llamar questionTypeMapper.inferType(texto)
  ↓
4. Detectar relaciones lógicas entre preguntas (skip logic implícita)
   → llamar logicBuilder.inferRelevant(texto, contexto)
  ↓
5. Detectar validaciones mencionadas
   → llamar logicBuilder.inferConstraint(texto)
  ↓
6. Agrupar preguntas relacionadas en grupos temáticos
  ↓
7. Generar nombres únicos para cada campo
  ↓
8. Construir el XLSFormJSON completo
  ↓
9. Llamar xlsformValidator.validate() → reportar errores si los hay
  ↓
10. Retornar XLSFormJSON + resumen de lo construido
```

### Detección de preguntas

Separar la descripción en preguntas individuales por:
- Puntos y comas en listas ("nombre, edad, dirección")
- Verbos de captura ("registrar X", "preguntar Y", "capturar Z")
- Numeración explícita ("1. ... 2. ...")
- Estructuras condicionales ("si X entonces Y")

### Inferencia de tipo por contexto

Además de las palabras clave del `questionTypeMapper`, usar contexto semántico:
- Si una pregunta sigue a "¿cuántos hijos tiene?" → el tipo es `integer`
- Si menciona una lista de opciones entre paréntesis → `select_one` con esas opciones
- Si el campo termina en "_otro" o "_otra razón" → agregar pregunta de texto adicional con `relevant`

### Resolución de listas incompletas

Si el tipo inferido es `select_one` o `select_multiple` pero no hay opciones en el texto:
- Si el campo es común (estado civil, sexo, sí/no, región) → usar lista predefinida
- Si no es reconocible → agregar al informe de construcción como "preguntas pendientes de opciones"
  y retornar `nextStep: "Necesito que me des las opciones para los siguientes campos: [lista]"`

### Listas predefinidas disponibles

```
yes_no        → Sí / No
gender        → Hombre / Mujer / Otro / Prefiero no decir
civil_status  → Soltero/a / Casado/a / Unión libre / Divorciado/a / Viudo/a
education     → Ninguna / Primaria / Secundaria / Universitaria / Posgrado
```

---

## excelParser.ts

Parsea un archivo `.xlsx` existente (puede ser un formulario no-XLSForm o un XLSForm importado)
y extrae la estructura de preguntas.

**Estrategia de detección:**
1. Verificar si tiene hojas `survey`, `choices`, `settings` → es un XLSForm → leer directamente
2. Si no → heurística: la primera hoja, la primera columna suelen ser preguntas/etiquetas
3. Detectar si hay columnas que parecen opciones de respuesta (encabezados con opciones)
4. Retornar `ParsedFormStructure` que `nlFormBuilder.buildFromStructure()` puede consumir

```typescript
interface ParsedFormStructure {
  title: string
  questions: Array<{
    label: string
    possibleType?: string
    options?: string[]
    notes?: string
  }>
  rawSheets: Record<string, unknown[][]>
}
```

---

## wordParser.ts

Parsea un `.docx` usando `mammoth` (extrae texto) y detecta estructura de formulario.

**Heurísticas de detección:**
- Párrafos en negrita → suelen ser preguntas o encabezados de sección
- Listas con viñetas debajo de una pregunta → opciones de respuesta
- Párrafos con "___" o "........" → campo de texto libre
- Tablas → posibles preguntas en columna izquierda, opciones en columna derecha
- Cajas de verificación (☐) → opciones de selección múltiple

**Output:** Misma `ParsedFormStructure` que `excelParser`.
