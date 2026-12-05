import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboCreateProjectTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        name: z.ZodString;
        description: z.ZodOptional<z.ZodString>;
        sector: z.ZodOptional<z.ZodString>;
        country: z.ZodOptional<z.ZodString>;
        tags: z.ZodOptional<z.ZodArray<z.ZodString>>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        name: z.ZodString;
        description: z.ZodOptional<z.ZodString>;
        sector: z.ZodOptional<z.ZodString>;
        country: z.ZodOptional<z.ZodString>;
        tags: z.ZodOptional<z.ZodArray<z.ZodString>>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
