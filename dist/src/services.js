import { createApis } from "./api/index.js";
import { createCore } from "./core/index.js";
import { createFormBuilder } from "./formBuilder/index.js";
export function createServices(config) {
    const apis = createApis(config);
    const core = createCore(config, apis);
    return {
        config,
        apis,
        core,
        formBuilder: createFormBuilder(),
    };
}
//# sourceMappingURL=services.js.map