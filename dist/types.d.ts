import type { z } from "zod";
export interface KoboToolArtifact {
    kind: "url" | "file_inline";
    name: string;
    mimeType: string;
    url?: string;
    base64?: string;
}
export interface CandidateItem {
    id: string;
    label: string;
    score: number;
    preview: Record<string, string>;
}
export interface ConfirmationRequest {
    action: string;
    destructive: boolean;
    affectedCount?: number;
    token: string;
}
export interface KoboToolResult {
    success: boolean;
    data?: unknown;
    message: string;
    warnings?: string[];
    requiresConfirmation?: ConfirmationRequest;
    candidates?: CandidateItem[];
    nextStep?: string;
    artifacts?: KoboToolArtifact[];
}
export type ToolFileInput = {
    filePath: string;
    inlineBase64?: never;
    fileName?: never;
    mimeType?: never;
} | {
    filePath?: never;
    inlineBase64: string;
    fileName: string;
    mimeType: string;
};
export interface KoboApiError {
    status: number;
    code: "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "RATE_LIMITED" | "SERVER_ERROR" | "BAD_REQUEST" | "NETWORK_ERROR";
    message: string;
    userMessage: string;
    retryAfter?: number;
    details?: unknown;
}
export interface KoboPermissionInfo {
    url?: string;
    user?: string;
    permission?: string;
    label?: string;
    [key: string]: unknown;
}
export interface KoboLiveLinks {
    formUrl?: string;
    singleSubmissionUrl?: string;
    singleOnceUrl?: string;
    offlineUrl?: string;
    previewUrl?: string;
    publicFormUrl?: string;
    publicSubmissionsUrl?: string;
    raw?: Record<string, string>;
}
export interface KoboProject {
    uid: string;
    name: string;
    asset_type: "survey";
    status: string;
    owner?: string;
    owner__username?: string;
    has_deployment: boolean;
    deployment__active?: boolean;
    deployment__submission_count: number;
    deployment__uuid?: string;
    deployment__links?: {
        url?: string;
        single_url?: string;
        single_once_url?: string;
        offline_url?: string;
        preview_url?: string;
        [key: string]: unknown;
    };
    deployment__data_download_links?: Record<string, string>;
    version_id?: string;
    date_created: string;
    date_modified: string;
    settings: {
        description?: string;
        sector?: string;
        country?: string;
        [key: string]: unknown;
    };
    permissions?: KoboPermissionInfo[];
    content?: Record<string, unknown>;
    [key: string]: unknown;
}
export interface KoboSubmission {
    _id: number;
    _uuid?: string;
    _submission_time?: string;
    _submitted_by?: string;
    _validation_status?: {
        uid?: string;
        label?: string;
        [key: string]: unknown;
    };
    [fieldName: string]: unknown;
}
export type KoboValidationStatus = "approved" | "rejected" | "pending" | "not_approved";
export interface KoboPermissionAssignment {
    id: string | number;
    user?: string;
    username?: string;
    permission?: string;
    label?: string;
    partial_permissions?: Array<Record<string, unknown>>;
    [key: string]: unknown;
}
export interface KoboEffectivePermissions {
    currentUser: {
        codes: string[];
        labels: string[];
    };
    anonymousAccess: {
        allowAnonymousSubmission: boolean;
        publicForm: boolean;
        publicSubmissions: boolean;
    };
    assignments: KoboPermissionAssignment[];
}
export interface KoboExportSetting {
    uid?: string;
    id?: string | number;
    name?: string | null;
    export_type?: string;
    status?: "processing" | "complete" | "error" | string;
    download_url?: string;
    url?: string;
    date_created?: string;
    date_modified?: string;
    data_url_csv?: string;
    data_url_xlsx?: string;
    result?: string | null;
    export_settings?: {
        type?: string;
        [key: string]: unknown;
    };
    data?: {
        type?: string;
        [key: string]: unknown;
    };
    [key: string]: unknown;
}
export interface KoboLogEntry {
    id?: string | number;
    action: string;
    date_created?: string;
    actor?: string;
    metadata?: Record<string, unknown>;
    [key: string]: unknown;
}
export interface SubmissionDateRange {
    gte?: string;
    lte?: string;
}
export interface SubmissionQueryInput {
    query?: string;
    filters?: Record<string, unknown>;
    dateRange?: SubmissionDateRange;
    validationStatus?: KoboValidationStatus | "all";
    fields?: string[];
    limit?: number;
    offset?: number;
}
export interface SurveyRow {
    type: string;
    name: string;
    label: string;
    hint?: string;
    required?: string;
    relevant?: string;
    constraint?: string;
    constraint_message?: string;
    calculation?: string;
    appearance?: string;
    default?: string;
    readonly?: string;
    media_image?: string;
}
export interface ChoiceRow {
    list_name: string;
    name: string;
    label: string;
}
export interface SettingsRow {
    form_title: string;
    form_id: string;
    default_language: string;
    version: string;
    style?: string;
}
export interface XLSFormJSON {
    survey: SurveyRow[];
    choices: ChoiceRow[];
    settings: SettingsRow;
}
export interface ValidationMessage {
    row: number;
    field: string;
    message: string;
}
export interface ValidationReport {
    valid: boolean;
    errors: ValidationMessage[];
    warnings: ValidationMessage[];
}
export interface ParsedQuestion {
    label: string;
    possibleType?: string;
    options?: string[];
    notes?: string;
}
export interface ParsedFormStructure {
    title: string;
    questions: ParsedQuestion[];
    rawSheets?: Record<string, unknown[][]>;
}
export type EditSessionState = "INIT" | "SECTION" | "REVIEW" | "CONFIRMED" | "PATCHED";
export interface EditSession {
    id: string;
    projectUid: string;
    submissionId: string;
    state: EditSessionState;
    sections: Array<{
        key: string;
        label: string;
        fields: string[];
    }>;
    currentSectionIndex: number;
    originalSubmission: KoboSubmission;
    pendingChanges: Record<string, unknown>;
    updatedAt: number;
}
export interface ConfirmationContext {
    token: string;
    toolName: string;
    params: Record<string, unknown>;
    summary: string;
    destructive: boolean;
    affectedCount?: number;
    expiresAt: number;
}
export interface ConversationContext {
    activeProjectUid?: string;
    pendingConfirmation?: ConfirmationContext;
    activeEditSession?: EditSession;
    lastSearchResults?: CandidateItem[];
    recentProjectUids: string[];
    lastTouchedAt: number;
}
export interface DisambiguationRequest<TRecord extends Record<string, unknown>> {
    query: string;
    candidates: TRecord[];
    fuseKeys: string[];
    threshold?: number;
    autoResolveThreshold?: number;
    previewKeys?: string[];
    destructive?: boolean;
}
export interface DisambiguationResult<TRecord extends Record<string, unknown>> {
    resolved: boolean;
    uniqueMatch?: TRecord;
    candidates?: CandidateItem[];
    message: string;
}
export interface ProjectFieldSchema {
    name: string;
    label: string;
    labelByLanguage?: Record<string, string>;
    type: string;
    groupPath?: string[];
    repeatPath?: string[];
    required?: string;
    isRequired?: boolean;
    relevant?: string;
    constraint?: string;
    hint?: string;
    hintByLanguage?: Record<string, string>;
    appearance?: string;
    defaultValue?: string;
    readonly?: string;
    xpath?: string;
    choiceList?: string;
    options?: Array<{
        name: string;
        label: string;
    }>;
}
export interface ProjectSchema {
    projectUid: string;
    projectName: string;
    settings: SettingsRow | Record<string, unknown>;
    fields: ProjectFieldSchema[];
    groups: Array<{
        name: string;
        label: string;
        path: string[];
    }>;
    repeats: Array<{
        name: string;
        label: string;
        path: string[];
    }>;
    choices: Record<string, Array<{
        name: string;
        label: string;
    }>>;
    metadata: {
        totalQuestions: number;
        languages: string[];
        totalGroups?: number;
        totalRepeats?: number;
        version?: string;
        deploymentActive?: boolean;
    };
}
export interface DataDictionaryEntry {
    name: string;
    label: string;
    type: string;
    required: boolean;
    groupPath: string;
    repeatPath: string;
    choiceList?: string;
    options: Array<{
        name: string;
        label: string;
    }>;
    languages: string[];
    hint?: string;
    constraint?: string;
    relevant?: string;
}
export interface KoboDeploymentSummary {
    active: boolean;
    deploymentId?: string;
    submissionCount?: number;
    lastSubmissionTime?: string;
    links: KoboLiveLinks;
    raw: Record<string, unknown>;
}
export interface BulkRowIssue {
    row: number;
    field: string;
    severity: "error" | "warning";
    message: string;
}
export interface BulkColumnMapping {
    sourceColumn: string;
    targetField?: string;
    targetLabel?: string;
    status: "mapped" | "unmapped";
    confidence: "high" | "medium" | "none";
    reason: string;
}
export interface BulkFileAnalysis {
    fileName: string;
    sourceFormat: "xlsx" | "csv" | "json";
    totalRows: number;
    totalColumns: number;
    columns: string[];
    mappedColumns: string[];
    unknownColumns: string[];
    columnMappings: BulkColumnMapping[];
    missingRequiredFields: string[];
    records: Array<Record<string, unknown>>;
    sample: Array<Record<string, unknown>>;
    errors: BulkRowIssue[];
    warnings: BulkRowIssue[];
    fileHash: string;
}
export interface SubmissionUpsertResult {
    mode: "created" | "updated" | "ambiguous";
    matchedBy: string[];
    matchedCount: number;
    submission?: KoboSubmission | Record<string, unknown>;
    matchedSubmissionId?: string;
    candidates?: KoboSubmission[];
}
export interface AuditSnapshotEntry {
    submissionId: string;
    action: "update" | "delete" | "merge" | "create" | "refresh";
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    details?: Record<string, unknown>;
}
export interface AuditSnapshotBatch {
    batchId: string;
    toolName: string;
    projectUid: string;
    summary: string;
    createdAt: string;
    confirmationToken?: string;
    metadata?: Record<string, unknown>;
    entries: AuditSnapshotEntry[];
}
export interface ReviewIssue {
    code: string;
    severity: "error" | "warning";
    message: string;
    field?: string;
    ruleKind?: string;
}
export interface ReviewQueueItem {
    submissionId: string;
    issueCount: number;
    highestSeverity: "error" | "warning";
    issues: ReviewIssue[];
    preview: Record<string, string>;
}
export interface DuplicateSubmissionGroup {
    matchKey: string;
    matchBy: string[];
    submissions: KoboSubmission[];
}
export interface ConnectedProjectManifest {
    childProjectUid: string;
    parentProjectUid: string;
    externalName: string;
    sharedFields: string[];
    linkedAt: string;
    linkedBy: string;
    lastRefreshAt?: string;
}
export interface ToolRuntimeContext {
    sessionId: string;
    rawContext?: unknown;
}
export interface KoboToolModule<TSchema extends z.ZodType = z.ZodType<any, any>> {
    name: string;
    description: string;
    inputSchema: TSchema;
    handler: (input: z.infer<TSchema>, context: ToolRuntimeContext) => Promise<KoboToolResult>;
}
