import type { DisambiguationRequest, DisambiguationResult } from "../types.js";
export declare class DisambiguationEngine {
    resolve<TRecord extends Record<string, unknown>>(request: DisambiguationRequest<TRecord>): DisambiguationResult<TRecord>;
}
