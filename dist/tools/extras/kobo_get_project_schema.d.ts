import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGetProjectSchemaTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        view: z.ZodDefault<z.ZodEnum<{
            technical: "technical";
            dictionary: "dictionary";
        }>>;
        artifactFormat: z.ZodOptional<z.ZodEnum<{
            csv: "csv";
            json: "json";
            markdown: "markdown";
        }>>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        view: z.ZodDefault<z.ZodEnum<{
            technical: "technical";
            dictionary: "dictionary";
        }>>;
        artifactFormat: z.ZodOptional<z.ZodEnum<{
            csv: "csv";
            json: "json";
            markdown: "markdown";
        }>>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
