import type { KoboRuntimeConfig } from "../config.js";
import { KoboApiClient } from "./client.js";
import { ExportsApi } from "./exports.api.js";
import { FormsApi } from "./forms.api.js";
import { LogsApi } from "./logs.api.js";
import { MediaApi } from "./media.api.js";
import { PermissionsApi } from "./permissions.api.js";
import { ProjectsApi } from "./projects.api.js";
import { SubmissionsApi } from "./submissions.api.js";
export interface KoboApis {
    client: KoboApiClient;
    projects: ProjectsApi;
    forms: FormsApi;
    submissions: SubmissionsApi;
    permissions: PermissionsApi;
    exports: ExportsApi;
    logs: LogsApi;
    media: MediaApi;
}
export declare function createApis(config: KoboRuntimeConfig): KoboApis;
