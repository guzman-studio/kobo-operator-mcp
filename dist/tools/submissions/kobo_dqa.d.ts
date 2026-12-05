import { z } from "zod";
import type { ServerServices } from "../../services.js";
import type { KoboToolResult, ToolRuntimeContext } from "../../types.js";
declare const inputSchema: z.ZodObject<{
    query: z.ZodOptional<z.ZodString>;
    filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    dateRange: z.ZodOptional<z.ZodObject<{
        gte: z.ZodOptional<z.ZodString>;
        lte: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    validationStatus: z.ZodOptional<z.ZodPreprocess<z.ZodEnum<{
        approved: "approved";
        rejected: "rejected";
        pending: "pending";
        not_approved: "not_approved";
        all: "all";
    }>, unknown>>;
    projectUid: z.ZodOptional<z.ZodString>;
    mode: z.ZodDefault<z.ZodEnum<{
        report: "report";
        fix: "fix";
        profile: "profile";
        scan: "scan";
        remediate: "remediate";
        auto_classify: "auto_classify";
        explain_record: "explain_record";
        approve_clean: "approve_clean";
        reject_flagged: "reject_flagged";
    }>>;
    submissionId: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
    skipConfirmation: z.ZodDefault<z.ZodBoolean>;
    autoFix: z.ZodDefault<z.ZodBoolean>;
    confirmationToken: z.ZodOptional<z.ZodString>;
    pageSize: z.ZodDefault<z.ZodNumber>;
}, z.core.$strip>;
type DqaInput = z.infer<typeof inputSchema>;
export declare function createKoboDqaTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        query: z.ZodOptional<z.ZodString>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        dateRange: z.ZodOptional<z.ZodObject<{
            gte: z.ZodOptional<z.ZodString>;
            lte: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
        validationStatus: z.ZodOptional<z.ZodPreprocess<z.ZodEnum<{
            approved: "approved";
            rejected: "rejected";
            pending: "pending";
            not_approved: "not_approved";
            all: "all";
        }>, unknown>>;
        projectUid: z.ZodOptional<z.ZodString>;
        mode: z.ZodDefault<z.ZodEnum<{
            report: "report";
            fix: "fix";
            profile: "profile";
            scan: "scan";
            remediate: "remediate";
            auto_classify: "auto_classify";
            explain_record: "explain_record";
            approve_clean: "approve_clean";
            reject_flagged: "reject_flagged";
        }>>;
        submissionId: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        autoFix: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
        pageSize: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>;
    handler: (input: DqaInput, context: ToolRuntimeContext) => Promise<KoboToolResult>;
};
export {};
