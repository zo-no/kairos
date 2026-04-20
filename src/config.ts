import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";

export interface BackendSayConfig {
  voice: string;
}

export interface BackendOpenAIConfig {
  apiKey: string;
  voice: string;
  model: string;
}

export interface KairosConfig {
  backend: string;
  backends: {
    say: BackendSayConfig;
    openai: BackendOpenAIConfig;
    [key: string]: Record<string, string>;
  };
}

export const DEFAULT_CONFIG: KairosConfig = {
  backend: "say",
  backends: {
    say: { voice: "Tingting" },
    openai: { apiKey: "", voice: "nova", model: "tts-1" },
  },
};

export const CONFIG_PATH = join(
  homedir(),
  ".config",
  "kairos",
  "config.json"
);

export function loadConfig(configPath: string = CONFIG_PATH): KairosConfig {
  try {
    const content = readFileSync(configPath, "utf-8");
    const parsed = JSON.parse(content) as Partial<KairosConfig>;
    return mergeConfig(DEFAULT_CONFIG, parsed);
  } catch {
    // File not found or parse error → use defaults
    return structuredClone(DEFAULT_CONFIG);
  }
}

function mergeConfig(
  defaults: KairosConfig,
  override: Partial<KairosConfig>
): KairosConfig {
  const result = structuredClone(defaults);
  if (override.backend !== undefined) {
    result.backend = override.backend;
  }
  if (override.backends !== undefined) {
    for (const [key, val] of Object.entries(override.backends)) {
      if (typeof val === "object" && val !== null) {
        result.backends[key] = { ...result.backends[key], ...val };
      }
    }
  }
  return result;
}

export function saveConfig(
  config: KairosConfig,
  configPath: string = CONFIG_PATH
): void {
  const dir = join(configPath, "..");
  mkdirSync(dir, { recursive: true });
  writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n", "utf-8");
}

export function getVoice(
  config: KairosConfig,
  cliVoice?: string
): string {
  if (cliVoice) return cliVoice;
  const backendConf = config.backends[config.backend];
  if (backendConf && typeof backendConf.voice === "string" && backendConf.voice) {
    return backendConf.voice;
  }
  return "Tingting";
}

export function getBackend(config: KairosConfig, cliBackend?: string): string {
  if (cliBackend) return cliBackend;
  return config.backend || "say";
}
