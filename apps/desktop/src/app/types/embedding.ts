export type EmbeddingProvider = 'openai' | 'nvidia' | 'siliconflow' | 'ollama' | 'custom' | 'local' | 'fallback';

export interface EmbeddingProviderOption {
  id: EmbeddingProvider;
  label: string;
  description: string;
  default_model: string;
  default_base_url?: string | null;
  api_key_required: boolean;
  protocol: string;
  capabilities: {
    chat: boolean;
    stream: boolean;
    thinking: boolean;
    embedding: boolean;
    rerank: boolean;
    local: boolean;
  };
}

export interface EmbeddingProfile {
  id: string;
  display_name: string;
  provider: EmbeddingProvider;
  model: string;
  base_url?: string | null;
  dimensions?: number | null;
  timeout_seconds?: number | null;
  has_api_key: boolean;
  api_key_masked?: string | null;
  updated_at?: string | null;
}

export interface EmbeddingSettings {
  active_profile_id?: string | null;
  active_backend: string;
  profiles: EmbeddingProfile[];
  providers: EmbeddingProviderOption[];
  requires_reindex: boolean;
}

export interface EmbeddingProfileUpsert {
  id?: string | null;
  display_name: string;
  provider: EmbeddingProvider;
  model: string;
  base_url?: string | null;
  api_key?: string | null;
  dimensions?: number | null;
  timeout_seconds?: number | null;
}

export interface EmbeddingRoutingUpdate {
  active_profile_id?: string | null;
}

export interface EmbeddingTestResult {
  success: boolean;
  provider: EmbeddingProvider;
  model: string;
  dimensions?: number | null;
  latency_ms: number;
  message: string;
}
