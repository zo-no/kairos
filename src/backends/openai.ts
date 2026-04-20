import type { Backend, SpeakOptions } from "./say.ts";

export const openaiBackend: Backend = {
  async speak(_text: string, _options: SpeakOptions): Promise<void> {
    process.stderr.write(
      "[kairos] openai backend not yet implemented. Use --backend say instead.\n"
    );
    process.exit(1);
  },

  async listVoices(): Promise<string[]> {
    process.stderr.write(
      "[kairos] openai backend voices not available. Use --backend say instead.\n"
    );
    process.exit(1);
  },
};

export default openaiBackend;
