import type { KoboProject } from "../types.js";
import { searchWithFuse } from "../utils/fuzzySearch.js";
import type { KoboApiClient } from "./client.js";

export interface ListProjectsParams {
  status?: "active" | "archived" | "all";
  search?: string;
  limit?: number;
}

export class ProjectsApi {
  public constructor(private readonly client: KoboApiClient) {}

  public async listProjects(params: ListProjectsParams = {}): Promise<KoboProject[]> {
    const projects = await this.client.getAllPages<KoboProject>("/api/v2/assets/?asset_type=survey");
    const filtered = projects.filter((project) => {
      if (params.status === "archived") {
        return project.status === "archived";
      }

      if (params.status === "active") {
        return project.status !== "archived";
      }

      return true;
    });

    const searched = params.search
      ? searchWithFuse(filtered, params.search, ["name", "settings.description", "uid"]).map(
          (item) => item.item,
        )
      : filtered;

    return searched
      .sort((left, right) =>
        String(right.date_modified ?? right.date_created ?? "").localeCompare(
          String(left.date_modified ?? left.date_created ?? ""),
        ),
      )
      .slice(0, params.limit ?? 50);
  }

  public async getProject(uid: string): Promise<KoboProject> {
    return this.client.get<KoboProject>(`/api/v2/assets/${uid}/`);
  }

  public async createProject(data: {
    name: string;
    description?: string;
    sector?: string;
    country?: string;
    tags?: string[];
  }): Promise<KoboProject> {
    return this.client.post<KoboProject>("/api/v2/assets/", {
      asset_type: "survey",
      name: data.name,
      settings: {
        description: data.description,
        sector: data.sector,
        country: data.country,
      },
      tag_string: data.tags?.join(","),
    });
  }

  public async patchProject(
    uid: string,
    data: Record<string, unknown>,
  ): Promise<KoboProject> {
    return this.client.patch<KoboProject>(`/api/v2/assets/${uid}/`, data);
  }

  public async updateProject(
    uid: string,
    data: {
      name?: string;
      description?: string;
      sector?: string;
      country?: string;
      tags?: string[];
    },
  ): Promise<KoboProject> {
    const current = await this.getProject(uid);
    return this.patchProject(uid, {
      ...(data.name ? { name: data.name } : {}),
      ...(data.tags ? { tag_string: data.tags.join(",") } : {}),
      settings: {
        ...(current.settings ?? {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.sector !== undefined ? { sector: data.sector } : {}),
        ...(data.country !== undefined ? { country: data.country } : {}),
      },
    });
  }

  public async cloneProject(uid: string, newName: string): Promise<KoboProject> {
    return this.client.post<KoboProject>(`/api/v2/assets/`, {
      name: newName,
      clone_from: uid,
      asset_type: "survey",
    });
  }

  public async transferOwnership(uid: string, newOwnerUsername: string): Promise<void> {
    await this.client.post(`/api/v2/assets/${uid}/transfer/`, {
      username: newOwnerUsername,
    });
  }
}
