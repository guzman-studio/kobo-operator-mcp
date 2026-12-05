import type { KoboDeploymentSummary, KoboLiveLinks, KoboProject, ProjectFieldSchema, ProjectSchema } from "../types.js";
import type { KoboApiClient } from "./client.js";
import { ProjectsApi } from "./projects.api.js";
export declare class FormsApi {
    private readonly client;
    private readonly projectsApi;
    constructor(client: KoboApiClient, projectsApi?: ProjectsApi);
    getXlsForm(projectUid: string): Promise<Buffer>;
    uploadXlsForm(projectUid: string, fileName: string, buffer: Buffer, mimeType?: string): Promise<KoboProject>;
    deployForm(projectUid: string): Promise<Record<string, unknown>>;
    redeployForm(projectUid: string): Promise<Record<string, unknown>>;
    getDeployment(projectUid: string): Promise<Record<string, unknown>>;
    getDeploymentSummary(projectUid: string): Promise<KoboDeploymentSummary>;
    getLiveLinks(projectUid: string): Promise<KoboLiveLinks>;
    getFormDefinition(projectUid: string): Promise<{
        project: KoboProject;
        schema: ProjectSchema;
        content: Record<string, unknown>;
    }>;
    listFields(projectUid: string): Promise<ProjectFieldSchema[]>;
    getProjectSchema(projectUid: string): Promise<ProjectSchema>;
    private buildImportFormData;
    private waitForImport;
}
