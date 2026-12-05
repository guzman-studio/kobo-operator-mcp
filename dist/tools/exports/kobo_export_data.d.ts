import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboExportDataTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        format: z.ZodEnum<{
            csv: "csv";
            xls: "xls";
            geojson: "geojson";
            spss_labels: "spss_labels";
            stata_labels: "stata_labels";
        }>;
        includeMedia: z.ZodDefault<z.ZodBoolean>;
        includeAllVersions: z.ZodDefault<z.ZodBoolean>;
        useLabels: z.ZodDefault<z.ZodBoolean>;
        hierarchyInLabels: z.ZodOptional<z.ZodBoolean>;
        multipleSelect: z.ZodDefault<z.ZodEnum<{
            both: "both";
            summary: "summary";
            details: "details";
            labels: "labels";
            names: "names";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        query: z.ZodOptional<z.ZodString>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        dateRange: z.ZodOptional<z.ZodObject<{
            gte: z.ZodOptional<z.ZodString>;
            lte: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
        fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        validationStatus: z.ZodDefault<z.ZodPreprocess<z.ZodEnum<{
            approved: "approved";
            rejected: "rejected";
            pending: "pending";
            not_approved: "not_approved";
            all: "all";
        }>, unknown>>;
        lang: z.ZodOptional<z.ZodString>;
        groupSep: z.ZodDefault<z.ZodString>;
        localPath: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        format: z.ZodEnum<{
            csv: "csv";
            xls: "xls";
            geojson: "geojson";
            spss_labels: "spss_labels";
            stata_labels: "stata_labels";
        }>;
        includeMedia: z.ZodDefault<z.ZodBoolean>;
        includeAllVersions: z.ZodDefault<z.ZodBoolean>;
        useLabels: z.ZodDefault<z.ZodBoolean>;
        hierarchyInLabels: z.ZodOptional<z.ZodBoolean>;
        multipleSelect: z.ZodDefault<z.ZodEnum<{
            both: "both";
            summary: "summary";
            details: "details";
            labels: "labels";
            names: "names";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        query: z.ZodOptional<z.ZodString>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        dateRange: z.ZodOptional<z.ZodObject<{
            gte: z.ZodOptional<z.ZodString>;
            lte: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
        fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        validationStatus: z.ZodDefault<z.ZodPreprocess<z.ZodEnum<{
            approved: "approved";
            rejected: "rejected";
            pending: "pending";
            not_approved: "not_approved";
            all: "all";
        }>, unknown>>;
        lang: z.ZodOptional<z.ZodString>;
        groupSep: z.ZodDefault<z.ZodString>;
        localPath: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
