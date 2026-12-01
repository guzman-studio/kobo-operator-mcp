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

export function createApis(config: KoboRuntimeConfig): KoboApis {
  const client = new KoboApiClient(config);
  const projects = new ProjectsApi(client);
  const submissions = new SubmissionsApi(client, projects);

  return {
    client,
    projects,
    forms: new FormsApi(client, projects),
    submissions,
    permissions: new PermissionsApi(client, config.KOBO_API_URL),
    exports: new ExportsApi(client),
    logs: new LogsApi(client),
    media: new MediaApi(client, submissions),
  };
}
