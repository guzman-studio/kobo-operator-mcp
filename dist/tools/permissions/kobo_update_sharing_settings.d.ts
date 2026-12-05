import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboUpdateSharingSettingsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        allowAnonymousSubmission: z.ZodOptional<z.ZodBoolean>;
        publicForm: z.ZodOptional<z.ZodBoolean>;
        publicSubmissions: z.ZodOptional<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        allowAnonymousSubmission: z.ZodOptional<z.ZodBoolean>;
        publicForm: z.ZodOptional<z.ZodBoolean>;
        publicSubmissions: z.ZodOptional<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
