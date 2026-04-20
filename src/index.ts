#!/usr/bin/env bun
import { loadConfig, saveConfig, getBackend, CONFIG_PATH } from "./config.ts";
import { speak, listVoices } from "./speak.ts";

const VERSION = "1.0.0";

const HELP = `kairos - Voice announcement CLI tool

Usage:
  kairos "text"                     Announce text using text-to-speech
  kairos --voice <voice> "text"     Use specific voice (per-invocation)
  kairos --backend <backend> "text" Use specific backend (per-invocation)
  kairos --dry-run "text"           Print without speaking
  echo "text" | kairos              Read text from stdin
  kairos config set voice <value>   Set voice for current backend
  kairos config set backend <value> Set default backend
  kairos config get voice           Get voice for current backend
  kairos config show                Show full config JSON
  kairos voices                     List available voices (say backend)
  kairos --help                     Show this help
  kairos --version                  Show version

Backends:
  say     macOS built-in text-to-speech (default)
  openai  OpenAI TTS (not yet implemented)

Config file: ~/.config/kairos/config.json
`;

async function readStdin(): Promise<string> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of Bun.stdin.stream()) {
    chunks.push(chunk);
  }
  const totalLength = chunks.reduce((sum, c) => sum + c.length, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(combined);
}

async function handleConfigCommand(args: string[]): Promise<void> {
  const config = loadConfig();
  const subcommand = args[0];

  if (subcommand === "show") {
    process.stdout.write(JSON.stringify(config, null, 2) + "\n");
    return;
  }

  if (subcommand === "get") {
    const key = args[1];
    if (!key) {
      process.stderr.write("[kairos] error: config get requires a key\n");
      process.exit(1);
    }
    if (key === "voice") {
      const backendConf = config.backends[config.backend];
      const voice =
        backendConf && typeof backendConf.voice === "string"
          ? backendConf.voice
          : "Tingting";
      process.stdout.write(voice + "\n");
      return;
    }
    if (key === "backend") {
      process.stdout.write(config.backend + "\n");
      return;
    }
    process.stderr.write(`[kairos] error: unknown config key '${key}'\n`);
    process.exit(1);
  }

  if (subcommand === "set") {
    const key = args[1];
    const value = args[2];
    if (!key || value === undefined) {
      process.stderr.write("[kairos] error: config set requires a key and value\n");
      process.exit(1);
    }
    if (key === "backend") {
      config.backend = value;
      saveConfig(config);
      return;
    }
    if (key === "voice") {
      // Write to backends[config.backend].voice (uses config file backend, not --backend flag)
      if (!config.backends[config.backend]) {
        (config.backends as Record<string, Record<string, string>>)[config.backend] = {};
      }
      (config.backends[config.backend] as Record<string, string>).voice = value;
      saveConfig(config);
      return;
    }
    process.stderr.write(`[kairos] error: unknown config key '${key}'\n`);
    process.exit(1);
  }

  process.stderr.write(
    `[kairos] error: unknown config subcommand '${subcommand ?? ""}'\n`
  );
  process.exit(1);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);

  // Handle --help / -h
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(HELP);
    process.exit(0);
  }

  // Handle --version / -v
  if (argv.includes("--version") || argv.includes("-V")) {
    process.stdout.write(`kairos ${VERSION}\n`);
    process.exit(0);
  }

  // Parse flags
  let cliVoice: string | undefined;
  let cliBackend: string | undefined;
  let dryRun = false;
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--voice" || arg === "-v") {
      cliVoice = argv[++i];
      if (!cliVoice) {
        process.stderr.write("[kairos] error: --voice requires a value\n");
        process.exit(1);
      }
    } else if (arg === "--backend" || arg === "-b") {
      cliBackend = argv[++i];
      if (!cliBackend) {
        process.stderr.write("[kairos] error: --backend requires a value\n");
        process.exit(1);
      }
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "config") {
      // config subcommand: consume remaining args
      await handleConfigCommand(argv.slice(i + 1));
      process.exit(0);
    } else if (arg === "voices") {
      const config = loadConfig();
      const backendName = getBackend(config, cliBackend);
      await listVoices(backendName);
      process.exit(0);
    } else if (arg && !arg.startsWith("--")) {
      positional.push(arg);
    } else if (arg && arg.startsWith("--")) {
      process.stderr.write(`[kairos] error: unknown flag '${arg}'\n`);
      process.exit(1);
    }
  }

  let text: string;

  if (positional.length > 0) {
    // Use positional args as text (join multiple)
    text = positional.join(" ");
  } else if (!process.stdin.isTTY) {
    // Read from stdin
    text = await readStdin();
  } else {
    // No args, stdin is TTY → show help and exit 0
    process.stdout.write(HELP);
    process.exit(0);
  }

  const config = loadConfig();
  await speak({ text, voice: cliVoice, backend: cliBackend, dryRun }, config);
}

main().catch((err: unknown) => {
  process.stderr.write(
    `[kairos] unexpected error: ${err instanceof Error ? err.message : String(err)}\n`
  );
  process.exit(1);
});
