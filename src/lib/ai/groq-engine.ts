export {
  runAdvancedAiChat,
  type EngineChatOutput,
  type StreamCallbacks,
} from "@/lib/ai/gemini-engine";
export {
  discoverGeminiModelsWithSdk as fetchAvailableGeminiModels,
  discoverGroqModels as fetchAvailableGroqModels,
} from "@/lib/ai/provider-manager";
export type { DiscoveredAiModel as GroqModelOption } from "@/lib/ai/types";
