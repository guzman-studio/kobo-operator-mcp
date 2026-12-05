import { parseRelativeDateRange } from "../utils/dateRanges.js";
import { searchWithFuse } from "../utils/fuzzySearch.js";
export class IntentRouter {
    resolve(input) {
        const text = input.userText.toLowerCase();
        const dateRange = parseRelativeDateRange(text);
        const projectMatch = input.availableProjects.length
            ? searchWithFuse(input.availableProjects, input.userText, ["name", "settings.description"], 0.4)[0]
            : undefined;
        if (text.includes("eliminar") && text.includes("todos")) {
            return {
                toolName: "kobo_bulk_delete",
                params: {
                    ...(projectMatch ? { projectUid: projectMatch.item.uid } : {}),
                    ...(dateRange ? { dateRange } : {}),
                },
                confidence: projectMatch ? 0.82 : 0.68,
            };
        }
        if (text.includes("actualiza") || text.includes("editar todos") || text.includes("editar masivo")) {
            return {
                toolName: "kobo_bulk_edit",
                params: {
                    ...(projectMatch ? { projectUid: projectMatch.item.uid } : {}),
                    ...(dateRange ? { dateRange } : {}),
                },
                confidence: projectMatch ? 0.8 : 0.65,
            };
        }
        if (text.includes("buscar") || text.includes("registro")) {
            return {
                toolName: "kobo_search_submissions",
                params: {
                    query: input.userText,
                    ...(projectMatch ? { projectUid: projectMatch.item.uid } : {}),
                    ...(dateRange ? { dateRange } : {}),
                },
                confidence: projectMatch ? 0.85 : 0.72,
            };
        }
        return {
            toolName: "kobo_list_projects",
            params: {
                status: "active",
            },
            confidence: 0.4,
        };
    }
}
//# sourceMappingURL=intentRouter.js.map