import type { KoboProject } from "../types.js";
import type { KoboApiClient } from "./client.js";
export interface ListProjectsParams {
    status?: "active" | "archived" | "all";
    search?: string;
    limit?: number;
}
export declare class ProjectsApi {
    private readonly client;
    constructor(client: KoboApiClient);
    listProjects(params?: ListProjectsParams): Promise<KoboProject[]>;
    getProject(uid: string): Promise<KoboProject>;
    createProject(data: {
        name: string;
        description?: string;
        sector?: string;
        country?: string;
        tags?: string[];
    }): Promise<KoboProject>;
    patchProject(uid: string, data: Record<string, unknown>): Promise<KoboProject>;
    updateProject(uid: string, data: {
        name?: string;
        description?: string;
        sector?: string;
        country?: string;
        tags?: string[];
    }): Promise<KoboProject>;
    cloneProject(uid: string, newName: string): Promise<KoboProject>;
    transferOwnership(uid: string, newOwnerUsername: string): Promise<void>;
}
