import { z } from "zod";
import { normalizeValidationLabel } from "../../utils/validationLabels.js";
export const submissionValidationStatusSchema = z.preprocess(normalizeValidationLabel, z.enum(["approved", "rejected", "pending", "not_approved", "all"]));
export const submissionDateRangeSchema = z.object({
    gte: z.string().optional(),
    lte: z.string().optional(),
});
export const submissionQueryShape = {
    query: z.string().optional(),
    filters: z.record(z.string(), z.unknown()).optional(),
    dateRange: submissionDateRangeSchema.optional(),
    validationStatus: submissionValidationStatusSchema.optional(),
};
export const submissionQuerySchema = z.object(submissionQueryShape);
//# sourceMappingURL=submissionQuerySchemas.js.map