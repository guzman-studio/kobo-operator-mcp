import type { KoboProject, ConversationContext } from "../types.js";
export interface IntentResolution {
    toolName: string;
    params: Record<string, unknown>;
    confidence: number;
}
export declare class IntentRouter {
    resolve(input: {
        userText: string;
        availableProjects: KoboProject[];
        conversationContext: ConversationContext;
    }): IntentResolution;
}
