/**
 * Edición mínima de la instancia XML de un envío de Kobo/OpenRosa. Conserva todo lo que no se toca
 * (grupos, repeticiones, metadatos) y solo reemplaza el contenido de elementos hoja concretos.
 */

interface XmlNode {
  name: string;
  path: string[];
  openStart: number;
  openEnd: number; // índice posterior a '>' de la etiqueta de apertura
  closeStart: number; // índice de '</' (o -1 si es autocerrada)
  end: number;
  selfClosing: boolean;
  hasChildren: boolean;
}

export function unescapeXmlText(value: string): string {
  return value
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&quot;/gu, '"')
    .replace(/&apos;/gu, "'")
    .replace(/&amp;/gu, "&");
}

export function escapeXmlText(value: string): string {
  return value.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");
}

function parseNodes(xml: string): XmlNode[] {
  const nodes: XmlNode[] = [];
  const stack: XmlNode[] = [];
  const tag = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<(\/?)([A-Za-z_][\w.:-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/gu;
  for (let match = tag.exec(xml); match; match = tag.exec(xml)) {
    if (match[2] === undefined) {
      continue; // comentario, CDATA o instrucción
    }
    const [whole, closing, name, , selfClose] = match as unknown as [string, string, string, string, string];
    const start = match.index;
    if (closing) {
      const node = stack.pop();
      if (node) {
        node.closeStart = start;
        node.end = start + whole.length;
      }
      continue;
    }
    const parent = stack[stack.length - 1];
    if (parent) {
      parent.hasChildren = true;
    }
    const node: XmlNode = {
      name,
      path: [...(parent?.path ?? []), name],
      openStart: start,
      openEnd: start + whole.length,
      closeStart: -1,
      end: start + whole.length,
      selfClosing: Boolean(selfClose),
      hasChildren: false,
    };
    nodes.push(node);
    if (!selfClose) {
      stack.push(node);
    }
  }
  return nodes;
}

export interface XmlEditResult {
  xml: string;
  /** Claves cuyo elemento no existe (o es ambiguo / estructurado) en la instancia. */
  missing: string[];
  previousInstanceId?: string;
  /** XML de cada repetición eliminada (para verificar y respaldar). */
  removedRows: string[];
  /** Filas nuevas añadidas y filas omitidas por ya existir (`uniqueBy`). */
  addedRows: number;
  skippedRows: number;
}

/**
 * `values`: ruta relativa a la raíz (p. ej. "grupo/campo" o "campo") → nuevo texto.
 * `newInstanceId` actualiza meta/instanceID y añade meta/deprecatedID, como hace Enketo al editar.
 */
export interface XmlRemoveRows {
  /** Ruta de la repetición relativa a la raíz, p. ej. "grupo/repeticion". */
  path: string;
  /** Posiciones 1-based de las repeticiones a eliminar, en orden de aparición en el XML. */
  indices: number[];
}

export interface XmlAddRows {
  /** Ruta de la repetición relativa a la raíz, p. ej. "grupo/repeticion". */
  path: string;
  /** Filas nuevas: campo (relativo a la fila; admite `sub/campo`) → valor. */
  rows: Array<Record<string, string>>;
  /** Campos que identifican una fila: si ya existe una igual, no se añade (hace la operación repetible sin duplicar). */
  uniqueBy?: string[];
}

function buildRowXml(name: string, row: Record<string, string>, template?: string[]): string {
  const tree: Record<string, unknown> = {};
  const keys = Object.keys(row).sort((a, b) => {
    const ia = template?.indexOf(a.split("/")[0]!) ?? -1;
    const ib = template?.indexOf(b.split("/")[0]!) ?? -1;
    return (ia < 0 ? 9999 : ia) - (ib < 0 ? 9999 : ib);
  });
  for (const key of keys) {
    const parts = key.split("/").filter(Boolean);
    let cursor = tree;
    parts.forEach((part, depth) => {
      if (depth === parts.length - 1) {
        cursor[part] = row[key]!;
      } else {
        cursor[part] = (cursor[part] as Record<string, unknown> | undefined) ?? {};
        cursor = cursor[part] as Record<string, unknown>;
      }
    });
  }
  const render = (node: Record<string, unknown>): string =>
    Object.entries(node)
      .map(([tag, value]) => (typeof value === "string" ? `<${tag}>${escapeXmlText(value)}</${tag}>` : `<${tag}>${render(value as Record<string, unknown>)}</${tag}>`))
      .join("");
  return `<${name}>${render(tree)}</${name}>`;
}

export interface XmlEditOptions {
  /**
   * Si un campo (fuera de repeticiones) no existe en la instancia, lo crea —con los grupos que falten—
   * al final del ancestro existente más cercano. Por defecto no se crea nada y el campo se reporta en `missing`.
   */
  createMissing?: boolean;
}

interface CreationTree {
  [tag: string]: CreationTree | string;
}

function renderCreationTree(tree: CreationTree): string {
  return Object.entries(tree)
    .map(([tag, value]) =>
      typeof value === "string"
        ? `<${tag}>${escapeXmlText(value)}</${tag}>`
        : `<${tag}>${renderCreationTree(value)}</${tag}>`,
    )
    .join("");
}

export function applyXmlEdits(
  xml: string,
  values: Record<string, string>,
  newInstanceId?: string,
  removeRows?: XmlRemoveRows,
  addRows?: XmlAddRows,
  options: XmlEditOptions = {},
): XmlEditResult {
  const nodes = parseNodes(xml);
  const edits: Array<{ start: number; end: number; text: string }> = [];
  const missing: string[] = [];
  // Campos nuevos agrupados por ancestro existente, para no duplicar un grupo que se crea con varios campos.
  const creations = new Map<XmlNode, CreationTree>();

  // Repeticiones a eliminar: se borra el elemento completo (apertura, hijos y cierre).
  const removed: Array<{ start: number; end: number }> = [];
  const removedRows: string[] = [];
  if (removeRows && removeRows.indices.length > 0) {
    const wantedPath = removeRows.path.split("/").filter(Boolean).join("/");
    const rows = nodes.filter((node) => node.path.slice(1).join("/") === wantedPath);
    for (const index of new Set(removeRows.indices)) {
      const row = rows[index - 1];
      if (!row) {
        missing.push(`${wantedPath}[${index}]`);
        continue;
      }
      removed.push({ start: row.openStart, end: row.end });
      removedRows.push(xml.slice(row.openStart, row.end));
      edits.push({ start: row.openStart, end: row.end, text: "" });
    }
  }
  const insideRemoved = (node: XmlNode) =>
    removed.some((range) => node.openStart >= range.start && node.end <= range.end);

  // Filas nuevas: se insertan tras la última fila existente (o al final del grupo contenedor).
  let addedRows = 0;
  let skippedRows = 0;
  if (addRows && addRows.rows.length > 0) {
    const segments = addRows.path.split("/").filter(Boolean);
    const wantedPath = segments.join("/");
    const rowName = segments[segments.length - 1]!;
    const existing = nodes.filter((node) => node.path.slice(1).join("/") === wantedPath && !insideRemoved(node));
    const childText = (row: XmlNode, field: string): string | undefined => {
      const child = nodes.find(
        (node) =>
          node.path.slice(1).join("/") === `${wantedPath}/${field}` &&
          node.openStart >= row.openStart &&
          node.end <= row.end &&
          node.closeStart >= 0,
      );
      return child ? unescapeXmlText(xml.slice(child.openEnd, child.closeStart).trim()) : undefined;
    };
    const template = existing.length > 0
      ? nodes
          .filter((node) => node.path.length === existing[0]!.path.length + 1 && node.openStart >= existing[0]!.openStart && node.end <= existing[0]!.end)
          .map((node) => node.name)
      : undefined;
    const pending: string[] = [];
    const seen: Array<Record<string, string>> = [];
    for (const row of addRows.rows) {
      const keyFields = addRows.uniqueBy ?? [];
      const identical = (other: (field: string) => string | undefined) =>
        keyFields.length > 0 && keyFields.every((field) => (other(field) ?? "") === (row[field] ?? ""));
      const duplicated =
        keyFields.length > 0 &&
        (existing.some((node) => identical((field) => childText(node, field))) ||
          seen.some((other) => keyFields.every((field) => (other[field] ?? "") === (row[field] ?? ""))));
      if (duplicated) {
        skippedRows += 1;
        continue;
      }
      seen.push(row);
      pending.push(buildRowXml(rowName, row, template));
    }
    if (pending.length > 0) {
      if (existing.length > 0) {
        const last = existing[existing.length - 1]!;
        edits.push({ start: last.end, end: last.end, text: pending.join("") });
        addedRows = pending.length;
      } else {
        const parentPath = segments.slice(0, -1).join("/");
        const parents = nodes.filter((node) =>
          parentPath === "" ? node.path.length === 1 : node.path.slice(1).join("/") === parentPath,
        );
        const parent = parents.length === 1 ? parents[0]! : undefined;
        if (parent && !parent.selfClosing && parent.closeStart >= 0) {
          edits.push({ start: parent.closeStart, end: parent.closeStart, text: pending.join("") });
          addedRows = pending.length;
        } else {
          missing.push(wantedPath);
        }
      }
    }
  }

  for (const [key, value] of Object.entries(values)) {
    const segments = key
      .split("/")
      .filter(Boolean)
      .map((segment): { name: string; index: number; key?: { field: string; value: string } } => {
        // Por clave: rep[@campo=valor] elige la repetición cuyo hijo `campo` vale `valor`.
        const keyed = /^(.*)\[@([^=\]]+)=([^\]]*)\]$/u.exec(segment);
        if (keyed) {
          return { name: keyed[1]!, index: 0, key: { field: keyed[2]!, value: keyed[3]! } };
        }
        const indexed = /^(.*)\[(\d+)\]$/u.exec(segment);
        return indexed ? { name: indexed[1]!, index: Number(indexed[2]) } : { name: segment, index: 0 };
      });
    const wanted = segments.map((segment) => segment.name);
    const isIndexed = segments.some((segment) => segment.index > 0 || segment.key);

    // Cada segmento con posición (rep[5]) o clave (rep[@campo=valor]) acota la búsqueda a esa repetición.
    const anchors: XmlNode[] = [];
    let anchorsOk = true;
    segments.forEach((segment, depth) => {
      if (segment.index === 0 && !segment.key) {
        return;
      }
      const prefix = wanted.slice(0, depth + 1).join("/");
      // Las repeticiones anidadas se buscan solo dentro de las filas ya elegidas (rep[5]/sub[1] es la 1.ª sub de la fila 5).
      const candidates = nodes.filter(
        (node) =>
          node.path.slice(1).join("/") === prefix &&
          anchors.every((anchor) => node.openStart >= anchor.openStart && node.end <= anchor.end),
      );
      if (segment.key) {
        const { field, value: wantedValue } = segment.key;
        const matching = candidates.filter((candidate) =>
          nodes.some(
            (child) =>
              child.path.slice(1).join("/") === `${prefix}/${field}` &&
              child.openStart >= candidate.openStart &&
              child.end <= candidate.end &&
              child.closeStart >= 0 &&
              unescapeXmlText(xml.slice(child.openEnd, child.closeStart).trim()) === wantedValue,
          ),
        );
        if (matching.length === 1) {
          anchors.push(matching[0]!);
        } else {
          anchorsOk = false; // sin coincidencia o ambigua: no se edita nada
        }
        return;
      }
      const anchor = candidates[segment.index - 1];
      if (anchor) {
        anchors.push(anchor);
      } else if (options.createMissing && segment.index === 1 && depth > 0 && anchors.length > 0) {
        // Primera repetición anidada que aún no existe en la fila: se creará (createMissing) en vez de fallar.
        return;
      } else {
        anchorsOk = false;
      }
    });
    if (!anchorsOk) {
      missing.push(key);
      continue;
    }
    const withinAnchors = (node: XmlNode) =>
      anchors.every((anchor) => node.openStart >= anchor.openStart && node.end <= anchor.end);

    const hits = nodes.filter(
      (node) =>
        node.path.slice(1).join("/") === wanted.join("/") && !insideRemoved(node) && withinAnchors(node),
    );
    const node = hits.length === 1 ? hits[0]! : undefined;

    // Campo con posición que aún no existe en la repetición (p. ej. una foto en blanco): se crea al final.
    if (!node && isIndexed && hits.length === 0 && wanted.length > 1) {
      const parentPath = wanted.slice(0, -1).join("/");
      const parents = nodes.filter(
        (candidate) =>
          candidate.path.slice(1).join("/") === parentPath && !insideRemoved(candidate) && withinAnchors(candidate),
      );
      const parent = parents.length === 1 ? parents[0]! : undefined;
      if (parent && !parent.selfClosing && parent.closeStart >= 0) {
        const leaf = wanted[wanted.length - 1]!;
        edits.push({ start: parent.closeStart, end: parent.closeStart, text: `<${leaf}>${escapeXmlText(value)}</${leaf}>` });
        continue;
      }
    }
    // Campo (o grupo) inexistente: opt-in, se crea bajo el ancestro existente más cercano. Con posición
    // (rep[6]/grupo/campo) el ancestro se busca solo dentro de esa fila, así que también crea grupos y
    // repeticiones anidadas que nunca se contestaron en una fila ya enviada.
    if (!node && options.createMissing && hits.length === 0 && wanted.length > 0) {
      let ancestor: XmlNode | undefined;
      let depth = wanted.length - 1;
      for (; depth >= 0; depth -= 1) {
        const prefix = wanted.slice(0, depth).join("/");
        const found = nodes.filter(
          (candidate) =>
            !insideRemoved(candidate) &&
            withinAnchors(candidate) &&
            (prefix === "" ? candidate.path.length === 1 : candidate.path.slice(1).join("/") === prefix),
        );
        if (found.length === 1) {
          ancestor = found[0]!;
          break;
        }
        if (found.length > 1) {
          break; // ancestro ambiguo (repetición): no se adivina dónde crear
        }
      }
      if (ancestor && (ancestor.selfClosing || ancestor.closeStart >= 0)) {
        const tree = creations.get(ancestor) ?? {};
        creations.set(ancestor, tree);
        let cursor = tree;
        const rest = wanted.slice(depth);
        let conflict = false;
        rest.forEach((tag, position) => {
          if (conflict) {
            return;
          }
          if (position === rest.length - 1) {
            if (typeof cursor[tag] === "object") {
              conflict = true;
            } else {
              cursor[tag] = value;
            }
          } else {
            const next = cursor[tag];
            if (typeof next === "string") {
              conflict = true;
            } else {
              cursor[tag] = next ?? {};
              cursor = cursor[tag] as CreationTree;
            }
          }
        });
        if (conflict) {
          missing.push(key);
        }
        continue;
      }
    }
    if (!node || node.hasChildren) {
      missing.push(key);
      continue;
    }
    const escaped = escapeXmlText(value);
    if (node.selfClosing) {
      const open = xml.slice(node.openStart, node.openEnd).replace(/\s*\/>$/u, ">");
      edits.push({ start: node.openStart, end: node.end, text: `${open}${escaped}</${node.name}>` });
    } else {
      edits.push({ start: node.openEnd, end: node.closeStart, text: escaped });
    }
  }

  for (const [ancestor, tree] of creations) {
    const text = renderCreationTree(tree);
    if (ancestor.selfClosing) {
      const open = xml.slice(ancestor.openStart, ancestor.openEnd).replace(/\s*\/>$/u, ">");
      edits.push({ start: ancestor.openStart, end: ancestor.end, text: `${open}${text}</${ancestor.name}>` });
    } else {
      edits.push({ start: ancestor.closeStart, end: ancestor.closeStart, text });
    }
  }

  let previousInstanceId: string | undefined;
  if (newInstanceId) {
    const instance = nodes.find((node) => node.path.slice(1).join("/") === "meta/instanceID");
    if (instance && !instance.selfClosing) {
      previousInstanceId = xml.slice(instance.openEnd, instance.closeStart).trim();
      edits.push({ start: instance.openEnd, end: instance.closeStart, text: escapeXmlText(newInstanceId) });
      const deprecated = nodes.find((node) => node.path.slice(1).join("/") === "meta/deprecatedID");
      if (deprecated) {
        // El envío ya se editó antes: deprecatedID debe apuntar a la versión inmediata anterior (la actual).
        if (deprecated.selfClosing) {
          edits.push({
            start: deprecated.openStart,
            end: deprecated.end,
            text: `<deprecatedID>${escapeXmlText(previousInstanceId)}</deprecatedID>`,
          });
        } else {
          edits.push({ start: deprecated.openEnd, end: deprecated.closeStart, text: escapeXmlText(previousInstanceId) });
        }
      } else {
        edits.push({
          start: instance.end,
          end: instance.end,
          text: `<deprecatedID>${escapeXmlText(previousInstanceId)}</deprecatedID>`,
        });
      }
    } else {
      missing.push("meta/instanceID");
    }
  }

  let output = xml;
  for (const edit of edits.sort((a, b) => b.start - a.start || b.end - a.end)) {
    output = output.slice(0, edit.start) + edit.text + output.slice(edit.end);
  }
  return { xml: output, missing, previousInstanceId, removedRows, addedRows, skippedRows };
}

export interface NewInstanceInput {
  /** Nombre del elemento raíz (en Kobo coincide con el uid del formulario). */
  rootName: string;
  formId: string;
  version: string;
  formhubUuid: string;
  /** `uuid:…` del nuevo envío. */
  instanceId: string;
  /** Ruta completa del campo (con grupos, p. ej. "g_ident/idficha") → texto. Mantiene el orden dado. */
  values: Record<string, string>;
}

/**
 * Instancia XML mínima de un envío nuevo (formhub/uuid, los campos dados en sus grupos y meta/instanceID).
 * No valida obligatorios ni lógica del formulario: quien la use decide qué registrar.
 */
export function buildNewInstanceXml(input: NewInstanceInput): string {
  const tree: CreationTree = {};
  for (const [key, value] of Object.entries(input.values)) {
    const parts = key.split("/").filter(Boolean);
    if (parts.length === 0 || parts.some((part) => !/^[A-Za-z_][\w.-]*$/u.test(part))) {
      throw new Error(`Ruta de campo no válida: "${key}"`);
    }
    let cursor = tree;
    parts.forEach((part, depth) => {
      if (depth === parts.length - 1) {
        if (typeof cursor[part] === "object") {
          throw new Error(`"${key}" es un grupo, no un campo.`);
        }
        cursor[part] = value;
      } else {
        const next = cursor[part];
        if (typeof next === "string") {
          throw new Error(`"${parts.slice(0, depth + 1).join("/")}" es un campo, no un grupo.`);
        }
        cursor[part] = next ?? {};
        cursor = cursor[part] as CreationTree;
      }
    });
  }
  const root = input.rootName;
  return (
    `<?xml version='1.0' encoding='UTF-8' ?><${root} id="${escapeXmlText(input.formId)}" version="${escapeXmlText(input.version)}">` +
    `<formhub><uuid>${escapeXmlText(input.formhubUuid)}</uuid></formhub>` +
    renderCreationTree(tree) +
    `<meta><instanceID>${escapeXmlText(input.instanceId)}</instanceID></meta></${root}>`
  );
}

/** `uuid:…` de `meta/instanceID` de una instancia XML (o undefined si no existe). */
export function extractInstanceId(xml: string): string | undefined {
  const match = /<instanceID>([^<]*)<\/instanceID>/u.exec(xml);
  return match?.[1]?.trim() || undefined;
}

/**
 * Prepara un XML respaldado para volver a enviarlo: le pone un `instanceID` nuevo y, si se pasa
 * `deprecatedId` (el instanceID vigente en Kobo), lo registra como `deprecatedID` para que Kobo lo trate
 * como una edición del mismo envío. Sin `deprecatedId` se elimina cualquier `deprecatedID` previo.
 */
export function rebaseInstance(xml: string, newInstanceId: string, deprecatedId?: string): string {
  let out = xml.replace(/(<instanceID>)[^<]*(<\/instanceID>)/u, `$1${escapeXmlText(newInstanceId)}$2`);
  out = out.replace(/<deprecatedID>[^<]*<\/deprecatedID>/u, "");
  if (deprecatedId) {
    out = out.replace(/(<\/instanceID>)/u, `$1<deprecatedID>${escapeXmlText(deprecatedId)}</deprecatedID>`);
  }
  return out;
}
