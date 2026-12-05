import { searchWithFuse } from "../utils/fuzzySearch.js";
export class ProjectsApi {
    client;
    constructor(client) {
        this.client = client;
    }
    async listProjects(params = {}) {
        const projects = await this.client.getAllPages("/api/v2/assets/?asset_type=survey");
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
            ? searchWithFuse(filtered, params.search, ["name", "settings.description", "uid"]).map((item) => item.item)
            : filtered;
        return searched
            .sort((left, right) => String(right.date_modified ?? right.date_created ?? "").localeCompare(String(left.date_modified ?? left.date_created ?? "")))
            .slice(0, params.limit ?? 50);
    }
    async getProject(uid) {
        return this.client.get(`/api/v2/assets/${uid}/`);
    }
    async createProject(data) {
        return this.client.post("/api/v2/assets/", {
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
    async patchProject(uid, data) {
        return this.client.patch(`/api/v2/assets/${uid}/`, data);
    }
    async updateProject(uid, data) {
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
    async cloneProject(uid, newName) {
        return this.client.post(`/api/v2/assets/`, {
            name: newName,
            clone_from: uid,
            asset_type: "survey",
        });
    }
    async transferOwnership(uid, newOwnerUsername) {
        await this.client.post(`/api/v2/assets/${uid}/transfer/`, {
            username: newOwnerUsername,
        });
    }
}
//# sourceMappingURL=projects.api.js.map