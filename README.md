# kairos

A standalone voice announcement CLI tool for use in automated workflows.

## Installation

```bash
# Build and install globally
bun run install:global

# Or build to dist/
bun run build
```

## Usage

```bash
# Basic announcement
kairos "Hello, world"

# Specify voice (per-invocation, not persisted)
kairos --voice Alex "Hello"

# Specify backend (per-invocation, not persisted)
kairos --backend say "Hello"

# Dry-run: print without speaking
kairos --dry-run "Hello"

# Read from stdin
echo "Hello" | kairos

# List available voices
kairos voices

# Show help
kairos --help

# Show version
kairos --version
```

## Configuration

```bash
# Set default voice for current backend
kairos config set voice Tingting

# Set default backend
kairos config set backend say

# Get current voice
kairos config get voice

# Show full config
kairos config show
```

Config file location: `~/.config/kairos/config.json`

Default config:
```json
{
  "backend": "say",
  "backends": {
    "say": { "voice": "Tingting" },
    "openai": { "apiKey": "", "voice": "nova", "model": "tts-1" }
  }
}
```

## Parameter Priority

```
voice   = --voice CLI flag > backends[config.backend].voice > built-in default "Tingting"
backend = --backend CLI flag > config.backend > built-in default "say"
```

## Backends

### say (macOS)
Uses the built-in macOS `say` command. Requires macOS.

### openai
Not yet implemented. Reserved for future use.

## Exit Codes

- `0` — Success (including silent skip for empty text, interrupted playback, no-args + TTY)
- `1` — Error (say not found, openai backend called, unknown backend, etc.)
