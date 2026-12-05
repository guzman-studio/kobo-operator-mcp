import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboExportDataTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        format: z.ZodEnum<["xls", "csv", "geojson", "spss_labels", "stata_labels"]>;
        includeMedia: z.ZodDefault<z.ZodBoolean>;
        fields: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
        validationStatus: z.ZodDefault<z.ZodEnum<["approved", "not_approved", "all"]>>;
        lang: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        format: "csv" | "geojson" | "spss_labels" | "stata_labels" | "xls";
        includeMedia: boolean;
        validationStatus: "approved" | "not_approved" | "all";
        fields?: string[] | undefined;
        projectUid?: string | undefined;
        lang?: string | undefined;
    }, {
        format: "csv" | "geojson" | "spss_labels" | "stata_labels" | "xls";
        fields?: string[] | undefined;
        projectUid?: string | undefined;
        includeMedia?: boolean | undefined;
        validationStatus?: "approved" | "not_approved" | "all" | undefined;
        lang?: string | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        format: z.ZodEnum<["xls", "csv", "geojson", "spss_labels", "stata_labels"]>;
        includeMedia: z.ZodDefault<z.ZodBoolean>;
        fields: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
        validationStatus: z.ZodDefault<z.ZodEnum<["approved", "not_approved", "all"]>>;
        lang: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        format: "csv" | "geojson" | "spss_labels" | "stata_labels" | "xls";
        includeMedia: boolean;
        validationStatus: "approved" | "not_approved" | "all";
        fields?: string[] | undefined;
        projectUid?: string | undefined;
        lang?: string | undefined;
    }, {
        format: "csv" | "geojson" | "spss_labels" | "stata_labels" | "xls";
        fields?: string[] | undefined;
        projectUid?: string | undefined;
        includeMedia?: boolean | undefined;
        validationStatus?: "approved" | "not_approved" | "all" | undefined;
        lang?: string | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
