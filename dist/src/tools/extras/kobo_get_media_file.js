import { z } from "zod";
import { inferMimeType, toInlineArtifact } from "../../utils/fileInputs.js";
import { safeToolCall, toolDescription } from "../helpers.js";
export function createKoboGetMediaFileTool(services) {
    const inputSchema = z.object({
        referenceUrl: z.string().min(1),
        responseMode: z.enum(["url", "inlineBase64"]).default("url"),
        fileName: z.string().optional(),
    });
    return {
        name: "kobo_get_media_file",
        description: toolDescription("Recupera un medio Kobo por URL y lo devuelve como URL reutilizable o archivo inline/base64.", "Fetch a Kobo media file by URL and return it as a reusable URL or inline/base64 artifact."),
        inputSchema,
        handler: async (input) => safeToolCall(services, async () => {
            const fileName = input.fileName ?? input.referenceUrl.split("/").pop() ?? "media-file";
            if (input.responseMode === "url") {
                const resolvedUrl = services.apis.client.resolveUrl(input.referenceUrl);
                return {
                    success: true,
                    data: { url: resolvedUrl },
                    artifacts: [
                        {
                            kind: "url",
                            name: fileName,
                            mimeType: inferMimeType(fileName),
                            url: resolvedUrl,
                        },
                    ],
                    message: `Referencia de medio disponible: ${resolvedUrl}`,
                };
            }
            const buffer = await services.apis.media.getMediaFile(input.referenceUrl);
            return {
                success: true,
                artifacts: [toInlineArtifact(fileName, inferMimeType(fileName), buffer)],
                message: `Medio '${fileName}' recuperado inline correctamente.`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_get_media_file.js.map