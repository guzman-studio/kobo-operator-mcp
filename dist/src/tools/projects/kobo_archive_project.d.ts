import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboArchiveProjectTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodString;
        action: z.ZodEnum<["archive", "unarchive"]>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        action: "archive" | "unarchive";
        projectUid: string;
        confirmationToken?: string | undefined;
    }, {
        action: "archive" | "unarchive";
        projectUid: string;
        confirmationToken?: string | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodString;
        action: z.ZodEnum<["archive", "unarchive"]>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        action: "archive" | "unarchive";
        projectUid: string;
        confirmationToken?: string | undefined;
    }, {
        action: "archive" | "unarchive";
        projectUid: string;
        confirmationToken?: string | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
