# kairos

> καιρός — 希腊语，"值得被听到的时刻"

一个独立的命令行语音播报工具。在自动化流程（CI、任务调度、AI 工具）完成时，用声音告诉你发生了什么。

## 安装

```bash
# 编译并安装到全局 PATH
bun run install-global

# 或仅编译到 dist/
bun run build
```

## 使用

```bash
# 基础播报
kairos "Pluse 项目，任务完成了"

# 从 stdin 读取
echo "部署成功" | kairos

# 指定 voice（仅本次生效，不修改配置）
kairos --voice Meijia "任务完成"

# 指定 backend（仅本次生效，不修改配置）
kairos --backend say "任务完成"

# 调试模式，只打印不播报
kairos --dry-run "任务完成"

# 列出所有可用 voice
kairos voices

# 帮助 / 版本
kairos --help
kairos --version
```

## 配置

```bash
# 设置默认 voice（写入当前 backend 的配置）
kairos config set voice Tingting

# 设置默认 backend
kairos config set backend say

# 查看当前 voice
kairos config get voice

# 查看完整配置
kairos config show
```

配置文件路径：`~/.config/kairos/config.json`

```json
{
  "backend": "say",
  "backends": {
    "say": { "voice": "Tingting" },
    "openai": { "apiKey": "", "voice": "nova", "model": "tts-1" }
  }
}
```

## 参数优先级

```
voice   = --voice 参数 > backends[config.backend].voice > 内置默认 "Tingting"
backend = --backend 参数 > config.backend > 内置默认 "say"
```

`--voice` / `--backend` 仅影响当次调用，不写入配置文件。

## Backends

| backend | 状态 | 说明 |
|---------|------|------|
| `say`   | ✅ v1 | macOS 原生 TTS，零依赖 |
| `openai` | 🚧 预留 | OpenAI TTS API，待实现 |

## 常用中文 Voice

```bash
kairos voices | grep zh   # 列出所有中文 voice
```

常用推荐：
- `Tingting` — 普通话（中国大陆）
- `Meijia` — 普通话（台湾）
- `Sinji` — 粤语（香港）

## 与 Pluse 集成

在 `~/.pluse/hooks.json` 中配置 shell action：

```json
{
  "hooks": [
    {
      "id": "speak-on-session-complete",
      "event": "run_completed",
      "enabled": true,
      "filter": { "kind": "session", "triggeredBy": ["human"] },
      "actions": [
        {
          "type": "shell",
          "command": "kairos {{project.name.shell}}，{{quest.name.shell}}完成了"
        }
      ]
    }
  ]
}
```

## 与 Claude Code 集成

在 `~/.claude/settings.json` 中配置 Stop hook：

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "kairos '任务完成'"
          }
        ]
      }
    ]
  }
}
```

## 退出码

| 码 | 含义 |
|----|------|
| `0` | 成功（含空文本静默跳过、播报中断） |
| `1` | 错误（say 不存在、backend 未实现等） |

## 行为说明

- 文本 trim 后为空 → 静默退出 exit 0，不报错（hook 友好）
- 无参数且 stdin 是 TTY → 输出 help，exit 0，不挂起
- 并发调用时多个 say 进程同时播报（v1 已知限制）
- `apiKey` 等敏感配置明文存储，建议 `chmod 600 ~/.config/kairos/config.json`
