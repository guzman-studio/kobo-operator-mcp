import type { KoboRuntimeConfig } from "./config.js";
import { type KoboApis } from "./api/index.js";
import { type KoboCore } from "./core/index.js";
import { type KoboFormBuilder } from "./formBuilder/index.js";
export interface ServerServices {
    config: KoboRuntimeConfig;
    apis: KoboApis;
    core: KoboCore;
    formBuilder: KoboFormBuilder;
}
export declare function createServices(config: KoboRuntimeConfig): ServerServices;
