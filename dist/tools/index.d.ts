import type { KoboToolModule } from "../types.js";
import type { ServerServices } from "../services.js";
export declare function createMealToolRegistry(services: ServerServices): KoboToolModule[];
export declare function createDeleteToolRegistry(services: ServerServices): KoboToolModule[];
export declare function createLegacyToolRegistry(services: ServerServices): KoboToolModule[];
export declare function createToolRegistry(services: ServerServices): KoboToolModule[];
