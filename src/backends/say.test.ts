import { describe, test, expect } from "bun:test";

describe("backends/say.ts", () => {
  test("speak calls Bun.spawnSync with argv array (not shell string)", async () => {
    const calls: { cmd: string[]; opts: unknown }[] = [];
    const origSpawnSync = Bun.spawnSync;

    // @ts-ignore - mock
    Bun.spawnSync = (cmd: string[], opts: unknown) => {
      calls.push({ cmd, opts });
      return { exitCode: 0, stdout: new Uint8Array(), stderr: new Uint8Array() };
    };

    try {
      const { sayBackend } = await import("./say.ts");
      await sayBackend.speak("Hello", { voice: "Alex" });
    } finally {
      Bun.spawnSync = origSpawnSync;
    }

    expect(calls.length).toBeGreaterThanOrEqual(1);
    const call = calls[0];
    // Must use argv array, not a shell string
    expect(Array.isArray(call.cmd)).toBe(true);
    expect(call.cmd[0]).toBe("say");
    expect(call.cmd[1]).toBe("-v");
    expect(call.cmd[2]).toBe("Alex");
    expect(call.cmd[3]).toBe("Hello");
    // No shell: true
    expect((call.opts as Record<string, unknown>)?.shell).toBeFalsy();
  });

  test("text containing single quotes is passed safely via argv array (no shell injection)", async () => {
    const calls: string[][] = [];
    const origSpawnSync = Bun.spawnSync;

    // @ts-ignore - mock
    Bun.spawnSync = (cmd: string[], _opts: unknown) => {
      calls.push(cmd);
      return { exitCode: 0, stdout: new Uint8Array(), stderr: new Uint8Array() };
    };

    try {
      const { sayBackend } = await import("./say.ts");
      // Text with single quotes — would break shell if interpolated, safe via argv
      await sayBackend.speak("it's done; echo injected", { voice: "Tingting" });
    } finally {
      Bun.spawnSync = origSpawnSync;
    }

    expect(calls.length).toBeGreaterThanOrEqual(1);
    // The full text must appear verbatim as a single argv element
    expect(calls[0][3]).toBe("it's done; echo injected");
    // If argv[3] is a single string (not shell-split), injection is impossible
    expect(calls[0].length).toBe(4);
  });
});
