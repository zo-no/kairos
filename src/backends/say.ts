export interface SpeakOptions {
  voice?: string;
}

export interface Backend {
  speak(text: string, options: SpeakOptions): Promise<void>;
  listVoices?(): Promise<string[]>;
}

export const sayBackend: Backend = {
  async speak(text: string, options: SpeakOptions): Promise<void> {
    const voice = options.voice ?? "Tingting";
    const args = ["say", "-v", voice, text];
    const result = Bun.spawnSync(args, {
      stdout: "inherit",
      stderr: "pipe",
    });
    if (result.exitCode !== 0) {
      // Check if say is not found (ENOENT / exitCode 127 or signal error)
      if (result.exitCode === 127 || result.exitCode === null) {
        process.stderr.write(
          "[kairos] error: 'say' command not found. Make sure you are on macOS.\n"
        );
        process.exit(1);
      }
      // Other non-zero exit (e.g. interrupted) → treat as success per spec
    }
  },

  async listVoices(): Promise<string[]> {
    const result = Bun.spawnSync(["say", "-v", "?"], {
      stdout: "pipe",
      stderr: "pipe",
    });
    if (result.exitCode !== 0) {
      process.stderr.write(
        "[kairos] error: 'say' command not found or failed.\n"
      );
      process.exit(1);
    }
    const output = new TextDecoder().decode(result.stdout);
    return output.split("\n").filter((line) => line.trim().length > 0);
  },
};

export default sayBackend;
