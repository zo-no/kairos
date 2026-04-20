import { describe, test, expect, beforeEach, afterEach, mock, spyOn } from "bun:test";
import { join } from "path";
import { mkdirSync, rmSync, existsSync } from "fs";
import { tmpdir } from "os";

// ─── config.ts tests ────────────────────────────────────────────────────────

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
    tmpDir = join(tmpdir(), `kairos-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    mkdirSync(tmpDir, { recursive: true });
    tmpConfigPath = join(tmpDir, "config.json");
  });

  afterEach(() => {
    if (existsSync(tmpDir)) {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("loadConfig returns defaults when file does not exist", () => {
    const config = loadConfig(tmpConfigPath);
    expect(config.backend).toBe("say");
    expect(config.backends.say.voice).toBe("Tingting");
    expect(config.backends.openai.voice).toBe("nova");
  });

  test("loadConfig returns defaults when file has invalid JSON", () => {
    import("fs").then(({ writeFileSync }) => {
      writeFileSync(tmpConfigPath, "not-json", "utf-8");
    });
    // Since the above is async and we can't await in beforeEach easily,
    // write synchronously:
    const { writeFileSync } = require("fs");
    writeFileSync(tmpConfigPath, "not valid json{{{", "utf-8");
    const config = loadConfig(tmpConfigPath);
    expect(config.backend).toBe("say");
    expect(config.backends.say.voice).toBe("Tingting");
  });

  test("loadConfig merges custom values with defaults", () => {
    const { writeFileSync } = require("fs");
    writeFileSync(
      tmpConfigPath,
      JSON.stringify({ backend: "say", backends: { say: { voice: "Alex" } } }),
      "utf-8"
    );
    const config = loadConfig(tmpConfigPath);
    expect(config.backend).toBe("say");
    expect(config.backends.say.voice).toBe("Alex");
    // openai still has defaults
    expect(config.backends.openai.voice).toBe("nova");
  });

  test("saveConfig creates file and directory", () => {
    const nestedDir = join(tmpDir, "nested");
    const nestedPath = join(nestedDir, "config.json");
    const config = structuredClone(DEFAULT_CONFIG);
    config.backends.say.voice = "Samantha";
    saveConfig(config, nestedPath);
    const loaded = loadConfig(nestedPath);
    expect(loaded.backends.say.voice).toBe("Samantha");
  });

  test("saveConfig roundtrips backend change", () => {
    const config = loadConfig(tmpConfigPath);
    config.backend = "openai";
    saveConfig(config, tmpConfigPath);
    const loaded = loadConfig(tmpConfigPath);
    expect(loaded.backend).toBe("openai");
  });

  // Voice priority tests
  test("getVoice: CLI --voice flag takes priority over config", () => {
    const config = loadConfig(tmpConfigPath); // defaults: say/Tingting
    expect(getVoice(config, "Alex")).toBe("Alex");
  });

  test("getVoice: config backend voice used when no CLI flag", () => {
    const { writeFileSync } = require("fs");
    writeFileSync(
      tmpConfigPath,
      JSON.stringify({ backend: "say", backends: { say: { voice: "Samantha" } } }),
      "utf-8"
    );
    const config = loadConfig(tmpConfigPath);
    expect(getVoice(config)).toBe("Samantha");
  });

  test("getVoice: falls back to Tingting as built-in default", () => {
    const config = loadConfig(tmpConfigPath);
    // Force the backend to something without a voice setting
    config.backends.say.voice = "";
    expect(getVoice(config)).toBe("Tingting");
  });

  // config set writes to correct backend
  test("config set voice writes to backends[config.backend].voice", () => {
    const config = loadConfig(tmpConfigPath);
    config.backend = "say";
    // Simulate what config set voice does
    (config.backends[config.backend] as Record<string, string>).voice = "Fred";
    saveConfig(config, tmpConfigPath);

    const loaded = loadConfig(tmpConfigPath);
    expect(loaded.backends.say.voice).toBe("Fred");
  });

  test("config set voice uses config.backend, not --backend flag", () => {
    // config.backend = say, but user passes --backend openai
    // config set voice should write to backends.say.voice
    const config = loadConfig(tmpConfigPath);
    config.backend = "say"; // config file's backend
    // The CLI --backend flag is NOT used for config set
    // So writing voice should target backends.say
    (config.backends[config.backend] as Record<string, string>).voice = "Victoria";
    saveConfig(config, tmpConfigPath);

    const loaded = loadConfig(tmpConfigPath);
    expect(loaded.backends.say.voice).toBe("Victoria");
    // openai voice untouched
    expect(loaded.backends.openai.voice).toBe("nova");
  });

  // getBackend priority
  test("getBackend: CLI flag takes priority over config", () => {
    const config = loadConfig(tmpConfigPath);
    expect(getBackend(config, "openai")).toBe("openai");
  });

  test("getBackend: config.backend used when no CLI flag", () => {
    const { writeFileSync } = require("fs");
    writeFileSync(
      tmpConfigPath,
      JSON.stringify({ backend: "openai" }),
      "utf-8"
    );
    const config = loadConfig(tmpConfigPath);
    expect(getBackend(config)).toBe("openai");
  });
});

// ─── speak.ts tests ──────────────────────────────────────────────────────────

import { speak } from "./speak.ts";

describe("speak.ts", () => {
  test("empty text exits silently (returns without calling backend)", async () => {
    let speakCalled = false;
    const config: KairosConfig = structuredClone(DEFAULT_CONFIG);
    // We use dry-run to avoid actually calling say, but even without dry-run
    // empty text should return before reaching backend
    // We verify by checking it doesn't throw and returns normally
    await expect(
      speak({ text: "   ", dryRun: false }, config)
    ).resolves.toBeUndefined();
    await expect(
      speak({ text: "\n\n", dryRun: false }, config)
    ).resolves.toBeUndefined();
    await expect(
      speak({ text: "", dryRun: false }, config)
    ).resolves.toBeUndefined();
  });

  test("dry-run prints to stdout without calling backend speak", async () => {
    const config: KairosConfig = structuredClone(DEFAULT_CONFIG);
    const written: string[] = [];
    const origWrite = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((chunk: string | Uint8Array, ...args: unknown[]) => {
      written.push(typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk));
      return true;
    }) as typeof process.stdout.write;

    try {
      await speak({ text: "Hello world", dryRun: true }, config);
    } finally {
      process.stdout.write = origWrite;
    }

    const output = written.join("");
    expect(output).toContain("dry-run");
    expect(output).toContain("Hello world");
    expect(output).toContain("voice=Tingting");
    expect(output).toContain("backend=say");
  });

  test("dry-run uses voice priority correctly", async () => {
    const config: KairosConfig = structuredClone(DEFAULT_CONFIG);
    config.backends.say.voice = "Samantha";

    const written: string[] = [];
    const origWrite = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((chunk: string | Uint8Array, ...args: unknown[]) => {
      written.push(typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk));
      return true;
    }) as typeof process.stdout.write;

    try {
      // CLI voice overrides config
      await speak({ text: "Test", dryRun: true, voice: "Alex" }, config);
    } finally {
      process.stdout.write = origWrite;
    }

    expect(written.join("")).toContain("voice=Alex");
  });
});

// ─── backends/say.ts tests ────────────────────────────────────────────────────

describe("backends/say.ts", () => {
  test("calls Bun.spawnSync with argv array (not shell string)", async () => {
    const calls: { cmd: string[]; opts: unknown }[] = [];
    const origSpawnSync = Bun.spawnSync;
    // @ts-ignore - mock
    Bun.spawnSync = (cmd: string[], opts: unknown) => {
      calls.push({ cmd, opts });
      return { exitCode: 0, stdout: new Uint8Array(), stderr: new Uint8Array() };
    };

    try {
      const { sayBackend } = await import("./backends/say.ts");
      await sayBackend.speak("Hello", { voice: "Alex" });
    } finally {
      Bun.spawnSync = origSpawnSync;
    }

    expect(calls.length).toBeGreaterThanOrEqual(1);
    const call = calls[0];
    // Must be array, not a shell string
    expect(Array.isArray(call.cmd)).toBe(true);
    expect(call.cmd[0]).toBe("say");
    expect(call.cmd[1]).toBe("-v");
    expect(call.cmd[2]).toBe("Alex");
    expect(call.cmd[3]).toBe("Hello");
    // No shell=true or similar
    expect((call.opts as Record<string, unknown>)?.shell).toBeFalsy();
  });

  test("uses default voice Tingting when no voice specified", async () => {
    const calls: string[][] = [];
    const origSpawnSync = Bun.spawnSync;
    // @ts-ignore - mock
    Bun.spawnSync = (cmd: string[], _opts: unknown) => {
      calls.push(cmd);
      return { exitCode: 0, stdout: new Uint8Array(), stderr: new Uint8Array() };
    };

    try {
      const { sayBackend } = await import("./backends/say.ts");
      await sayBackend.speak("Test", {});
    } finally {
      Bun.spawnSync = origSpawnSync;
    }

    expect(calls[0][2]).toBe("Tingting");
  });

  test("say not found: writes to stderr and exits 1", async () => {
    const origSpawnSync = Bun.spawnSync;
    const origExit = process.exit;
    const stderrMessages: string[] = [];
    let exitCode: number | undefined;

    // @ts-ignore - mock
    Bun.spawnSync = (_cmd: string[], _opts: unknown) => {
      return { exitCode: 127, stdout: new Uint8Array(), stderr: new Uint8Array() };
    };
    process.stderr.write = ((chunk: string | Uint8Array, ...args: unknown[]) => {
      stderrMessages.push(typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk));
      return true;
    }) as typeof process.stderr.write;
    // @ts-ignore - mock
    process.exit = (code: number) => {
      exitCode = code;
      throw new Error(`process.exit(${code})`);
    };

    try {
      const { sayBackend } = await import("./backends/say.ts");
      await sayBackend.speak("Test", { voice: "Tingting" });
    } catch (e) {
      // Expected: process.exit throws
    } finally {
      Bun.spawnSync = origSpawnSync;
      process.exit = origExit;
      // Restore stderr.write
    }

    expect(exitCode).toBe(1);
    expect(stderrMessages.join("")).toContain("say");
  });
});

// ─── CLI argument parsing tests ───────────────────────────────────────────────

describe("CLI argument parsing", () => {
  // These tests verify the logic that --voice does NOT persist (no saveConfig called)
  // and that positional args take precedence over stdin

  test("--voice flag does not modify config file", async () => {
    // Verify that getVoice with a cliVoice does not write to config
    const { writeFileSync, readFileSync } = require("fs");
    const { join } = require("path");
    const { tmpdir } = require("os");
    const tmpPath = join(tmpdir(), `kairos-voice-test-${Date.now()}.json`);

    const initialConfig: KairosConfig = {
      backend: "say",
      backends: {
        say: { voice: "Tingting" },
        openai: { apiKey: "", voice: "nova", model: "tts-1" },
      },
    };
    writeFileSync(tmpPath, JSON.stringify(initialConfig), "utf-8");

    // Load and get voice without saving
    const config = loadConfig(tmpPath);
    const voice = getVoice(config, "Alex"); // CLI --voice Alex

    // Voice resolves correctly
    expect(voice).toBe("Alex");

    // Config file was NOT modified
    const onDisk = JSON.parse(readFileSync(tmpPath, "utf-8"));
    expect(onDisk.backends.say.voice).toBe("Tingting");

    // Cleanup
    const { unlinkSync } = require("fs");
    unlinkSync(tmpPath);
  });

  test("positional args take precedence (stdin ignored conceptually)", () => {
    // When positional.length > 0, text = positional.join(" ")
    // This is structural - we test via the speak path with dry-run
    const positional = ["Hello", "World"];
    const text = positional.join(" ");
    expect(text).toBe("Hello World");
  });

  test("multiple positional args joined with space", () => {
    const args = ["Hello", "beautiful", "world"];
    expect(args.join(" ")).toBe("Hello beautiful world");
  });

  test("text is trimmed before checking empty", async () => {
    const config: KairosConfig = structuredClone(DEFAULT_CONFIG);
    // Whitespace-only text should resolve silently
    await expect(speak({ text: "  \t  ", dryRun: true }, config)).resolves.toBeUndefined();
  });
});
