import { z } from "zod";

import type { ServerServices } from "../../services.js";
import type { ProjectFieldSchema } from "../../types.js";
import { fieldXpath } from "../../utils/filterResolver.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/gu, "").toLowerCase();
}

function matchesSearch(field: ProjectFieldSchema, search: string): boolean {
  const needle = normalize(search);
  return normalize(`${field.name} ${field.label} ${fieldXpath(field)}`).includes(needle);
}

function compactField(field: ProjectFieldSchema) {
  return {
    name: field.name,
    xpath: fieldXpath(field),
    label: field.label,
    type: field.type,
    ...(field.isRequired ? { required: true } : {}),
    ...(field.choiceList ? { choiceList: field.choiceList } : {}),
    ...(field.repeatPath?.length ? { repeat: field.repeatPath.join("/") } : {}),
  };
}

export function createKoboListFieldsTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    /** Texto a buscar en nombre, etiqueta o ruta del campo (sin distinguir mayúsculas ni tildes). */
    search: z.string().optional(),
    /** Solo campos de este grupo (nombre del grupo, en cualquier nivel de la ruta). */
    group: z.string().optional(),
    /** Solo campos de este tipo (select_one, integer, text, calculate…). */
    type: z.string().optional(),
    limit: z.number().int().positive().max(1000).default(200),
    offset: z.number().int().min(0).default(0),
    /** true = devuelve cada campo completo (ayuda, restricciones, opciones). Por defecto, versión compacta. */
    detail: z.boolean().default(false),
  });

  return {
    name: "kobo_list_fields",
    description: toolDescription(
      "Lista los campos/preguntas del formulario con nombre técnico, ruta completa, tipo y obligatoriedad. Admite search, group y type para filtrar, y limit/offset para paginar; con detail=true trae cada campo completo.",
      "List form fields/questions with technical name, full path, type and required flag. Supports search, group and type filters and limit/offset pagination; detail=true returns each field in full.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        const all = await services.apis.forms.listFields(projectUid);

        const filtered = all.filter(
          (field) =>
            (!input.search || matchesSearch(field, input.search)) &&
            (!input.group || (field.groupPath ?? []).includes(input.group)) &&
            (!input.type || field.type === input.type || field.type.startsWith(`${input.type} `)),
        );
        const page = filtered.slice(input.offset, input.offset + input.limit);
        const nextOffset = input.offset + page.length;
        const hasMore = nextOffset < filtered.length;

        const header =
          filtered.length === 0
            ? "No hay campos que cumplan el filtro."
            : `Campos ${input.offset + 1}–${nextOffset} de ${filtered.length}${
                filtered.length !== all.length ? ` (formulario completo: ${all.length})` : ""
              }:`;

        return {
          success: true,
          // La lista va solo en data (antes se repetía también en el mensaje y la respuesta se partía en dos).
          data: {
            total: filtered.length,
            offset: input.offset,
            returned: page.length,
            ...(hasMore ? { nextOffset } : {}),
            fields: input.detail ? page : page.map(compactField),
          },
          message: header,
          ...(hasMore
            ? { nextStep: `Hay más campos: repite con offset=${nextOffset}, o usa search/group/type para acotar.` }
            : {}),
        };
      }),
  };
}
