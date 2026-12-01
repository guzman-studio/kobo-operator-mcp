import type { KoboRuntimeConfig } from "./config.js";
import { createApis, type KoboApis } from "./api/index.js";
import { createCore, type KoboCore } from "./core/index.js";
import { createFormBuilder, type KoboFormBuilder } from "./formBuilder/index.js";

export interface ServerServices {
  config: KoboRuntimeConfig;
  apis: KoboApis;
  core: KoboCore;
  formBuilder: KoboFormBuilder;
}

export function createServices(config: KoboRuntimeConfig): ServerServices {
  const apis = createApis(config);
  const core = createCore(config, apis);

  return {
    config,
    apis,
    core,
    formBuilder: createFormBuilder(),
  };
}
