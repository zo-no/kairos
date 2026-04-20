import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { join } from "path";
import { mkdirSync, rmSync, existsSync, writeFileSync } from "fs";
import { tmpdir } from "os";

import {
  loadConfig,
  saveConfig,
  getVoice,
  getBackend,
  DEFAULT_CONFIG,
  type KairosConfig,
} from "./config.ts";

describe("config.ts", () => {
  let tmpDir: string;
  let tmpConfigPath: string;

  beforeEach(() => {
    tmpDir = join(
      tmpdir(),
      `kairos-cfg-test-${Date.now()}-${Math.random().toString(36).slice(2)}`
    );
    mkdirSync(tmpDir, { recursive: true });
    tmpConfigPath = join(tmpDir, "config.json");
  });

  afterEach(() => {
    if (existsSync(tmpDir)) {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("loadConfig returns default values when file does not exist", () => {
    const config = loadConfig(tmpConfigPath);
    expect(config.backend).toBe("say");
    expect(config.backends.say.voice).toBe("Tingting");
    expect(config.backends.openai.voice).toBe("nova");
    expect(config.backends.openai.model).toBe("tts-1");
  });

  test("loadConfig returns defaults when file has invalid JSON", () => {
    writeFileSync(tmpConfigPath, "not valid json{{{", "utf-8");
    const config = loadConfig(tmpConfigPath);
    expect(config.backend).toBe("say");
    expect(config.backends.say.voice).toBe("Tingting");
  });

  test("configSet voice writes to backends[currentBackend].voice", () => {
    const config = loadConfig(tmpConfigPath);
    // Simulate: kairos config set voice Fred (config.backend = 'say')
    config.backend = "say";
    (config.backends[config.backend] as Record<string, string>).voice = "Fred";
    saveConfig(config, tmpConfigPath);

    const loaded = loadConfig(tmpConfigPath);
    expect(loaded.backends.say.voice).toBe("Fred");
    // openai voice should be untouched
    expect(loaded.backends.openai.voice).toBe("nova");
  });

  test("configSet backend writes to top-level backend field", () => {
    const config = loadConfig(tmpConfigPath);
    config.backend = "openai";
    saveConfig(config, tmpConfigPath);

    const loaded = loadConfig(tmpConfigPath);
    expect(loaded.backend).toBe("openai");
  });

  test("configGet voice returns current backend's voice", () => {
    writeFileSync(
      tmpConfigPath,
      JSON.stringify({
        backend: "say",
        backends: { say: { voice: "Samantha" } },
      }),
      "utf-8"
    );
    const config = loadConfig(tmpConfigPath);
    expect(getVoice(config)).toBe("Samantha");
  });

  test("configSet voice on openai backend writes to backends.openai.voice", () => {
    // kairos config set backend openai → then config set voice nova2
    const config = loadConfig(tmpConfigPath);
    config.backend = "openai";
    (config.backends[config.backend] as Record<string, string>).voice = "nova2";
    saveConfig(config, tmpConfigPath);

    const loaded = loadConfig(tmpConfigPath);
    expect(loaded.backend).toBe("openai");
    expect(loaded.backends.openai.voice).toBe("nova2");
    // say voice untouched
    expect(loaded.backends.say.voice).toBe("Tingting");
  });
});
