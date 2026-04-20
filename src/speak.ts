import { getBackend, getVoice, loadConfig } from "./config.ts";
import type { KairosConfig } from "./config.ts";
import sayBackend from "./backends/say.ts";
import openaiBackend from "./backends/openai.ts";
import type { Backend } from "./backends/say.ts";

export interface SpeakArgs {
  text: string;
  voice?: string;
  backend?: string;
  dryRun?: boolean;
}

function resolveBackend(backendName: string): Backend {
  switch (backendName) {
    case "say":
      return sayBackend;
    case "openai":
      return openaiBackend;
    default:
      process.stderr.write(
        `[kairos] error: unknown backend '${backendName}'. Available: say, openai\n`
      );
      process.exit(1);
  }
}

export async function speak(
  args: SpeakArgs,
  config?: KairosConfig
): Promise<void> {
  const trimmed = args.text.trim();
  if (trimmed.length === 0) {
    // Silent exit for empty text
    return;
  }

  const cfg = config ?? loadConfig();
  const backendName = getBackend(cfg, args.backend);
  const voice = getVoice(cfg, args.voice);

  if (args.dryRun) {
    process.stdout.write(`[kairos] dry-run: voice=${voice} backend=${backendName} text="${trimmed}"\n`);
    return;
  }

  const backend = resolveBackend(backendName);
  await backend.speak(trimmed, { voice });
}

export async function listVoices(backendName: string): Promise<void> {
  const backend = resolveBackend(backendName);
  if (!backend.listVoices) {
    process.stderr.write(
      `[kairos] error: backend '${backendName}' does not support listing voices.\n`
    );
    process.exit(1);
  }
  const voices = await backend.listVoices();
  for (const v of voices) {
    process.stdout.write(v + "\n");
  }
}
