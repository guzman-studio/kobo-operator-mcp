/**
 * Edición mínima de la instancia XML de un envío de Kobo/OpenRosa. Conserva todo lo que no se toca
 * (grupos, repeticiones, metadatos) y solo reemplaza el contenido de elementos hoja concretos.
 */
export declare function unescapeXmlText(value: string): string;
export declare function escapeXmlText(value: string): string;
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
export interface XmlEditOptions {
    /**
     * Si un campo (fuera de repeticiones) no existe en la instancia, lo crea —con los grupos que falten—
     * al final del ancestro existente más cercano. Por defecto no se crea nada y el campo se reporta en `missing`.
     */
    createMissing?: boolean;
}
export declare function applyXmlEdits(xml: string, values: Record<string, string>, newInstanceId?: string, removeRows?: XmlRemoveRows, addRows?: XmlAddRows, options?: XmlEditOptions): XmlEditResult;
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
export declare function buildNewInstanceXml(input: NewInstanceInput): string;
/** `uuid:…` de `meta/instanceID` de una instancia XML (o undefined si no existe). */
export declare function extractInstanceId(xml: string): string | undefined;
/**
 * Prepara un XML respaldado para volver a enviarlo: le pone un `instanceID` nuevo y, si se pasa
 * `deprecatedId` (el instanceID vigente en Kobo), lo registra como `deprecatedID` para que Kobo lo trate
 * como una edición del mismo envío. Sin `deprecatedId` se elimina cualquier `deprecatedID` previo.
 */
export declare function rebaseInstance(xml: string, newInstanceId: string, deprecatedId?: string): string;
