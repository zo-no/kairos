# Kairos — 语音播报 CLI

> kairos（καιρός）：希腊语，"值得被听到的时刻"。  
> 与线性时间（chronos）相对，kairos 是有意义的瞬间。

**状态**: approved  
**版本**: v1

---

## 背景

自动化流程（CI、任务调度、AI 工具）完成工作时，人往往不在屏幕前。视觉通知容易被忽略，而声音能穿透注意力边界。

现有方案（macOS `say` 命令）缺乏：
- 统一的配置管理（voice、backend）
- 可扩展的 backend 体系
- 跨工具的标准调用接口

Kairos 是一个独立的 CLI 工具，职责单一：**在合适的时机，用声音告诉你发生了什么**。它不属于任何产品，任何自动化工具都可以调用它。

---

## 目标

- 提供简洁的 CLI 接口播报任意文本
- 支持配置文件管理默认 voice 和 backend
- v1 实现 macOS `say` backend，预留 openai backend 接口
- 全局安装后可在任意脚本、hook 中直接调用

---

## 不在范围内

- GUI 界面
- 消息队列 / 去重 / 限流 / 并发排队
- 非 macOS 平台支持（v1）
- OpenAI / ElevenLabs backend 实现（v1 预留接口，不实现）
- 与任何具体产品（Pluse 等）的耦合
- `--rate` 语速参数（v1 不做）

---

## 方案设计

### 技术选型

- **运行时**: Bun
- **语言**: TypeScript
- **打包**: `bun build --compile`，生成单一可执行文件
- **安装方式**: 编译后手动安装到 PATH

```bash
# 构建并安装
bun build --compile --outfile ~/.bun/bin/kairos src/index.ts

# 或开发期 symlink
bun link && bun link kairos
```

### CLI 接口

```bash
# 基础用法
kairos "Pluse 项目，会话完成了"

# 从 stdin 读取（有位置参数时忽略 stdin，两者互斥）
echo "部署成功" | kairos

# 无参数且 stdin 是 TTY 时，输出 help 并 exit 0（不挂起等待）
kairos

# 指定 voice（per-invocation 临时覆盖，不写入配置文件）
kairos --voice Tingting "任务完成"

# 指定 backend（per-invocation 临时覆盖，不写入配置文件）
kairos --backend say "任务完成"

# 调试模式，只打印不播报
kairos --dry-run "任务完成"

# 配置管理
kairos config set voice Tingting   # 写入 backends[当前backend].voice
kairos config set backend say      # 写入顶层 backend 字段
kairos config get voice            # 输出当前 backend 的 voice 值
kairos config show                 # 输出完整配置 JSON

# 列出可用 voice
kairos voices

# 帮助 / 版本
kairos --help
kairos --version
```

**重要规则：**
- `--voice` / `--backend` 是 per-invocation 覆盖，**不修改配置文件**
- `kairos config set voice X` 写入配置文件里 `backend` 字段所指向的 backend 的 voice，与调用时是否有 `--backend` flag 无关
- stdin 与位置参数互斥：有位置参数则用参数，参数为空时才读 stdin
- 无参数且 stdin 是 TTY（`process.stdin.isTTY === true`）时，输出 help 并 exit 0，不挂起

### 参数优先级（完整解析路径）

```
voice = --voice CLI 参数
      > backends[config.backend].voice（配置文件）
      > 内置默认值 "Tingting"

backend = --backend CLI 参数
        > config.backend（配置文件）
        > 内置默认值 "say"
```

`--voice` / `--backend` 仅影响当次调用，不持久化。

### 配置文件

路径：`~/.config/kairos/config.json`

```json
{
  "backend": "say",
  "backends": {
    "say": {
      "voice": "Tingting"
    },
    "openai": {
      "apiKey": "",
      "voice": "nova",
      "model": "tts-1"
    }
  }
}
```

**设计说明：**
- voice 只存在于 `backends[backend].voice`，顶层不冗余存放
- `config set voice X` 写入 `backends[config.backend].voice`（以配置文件里的 `backend` 字段为准）
- `apiKey` 明文存储在本地文件，注意文件权限（建议 `chmod 600`）
- 配置文件不存在时使用内置默认值，首次 `config set` 时自动创建

### Backend 接口

```typescript
interface Backend {
  speak(text: string, options: SpeakOptions): Promise<void>
  listVoices?(): Promise<string[]>  // 可选，v1 只有 say 实现
}

interface SpeakOptions {
  voice?: string
}
```

backend-specific 参数（如 openai 的 model）通过配置文件读取，不通过 SpeakOptions 传入。

### say Backend（v1 实现）

**必须使用 argv 数组调用，禁止 shell 字符串拼接**（防 injection）：

```typescript
Bun.spawnSync(['say', '-v', voice, text])
```

- **同步阻塞**执行，等待播报完成后进程退出（调用方会等待 kairos 完成）
- 默认 voice：`Tingting`（中文普通话）
- `say` 命令不存在时输出错误到 stderr，exit 1

**关于阻塞行为**：kairos 设计为同步 CLI，调用方（终端、Claude Code Stop hook 等）会等待其完成再继续。Pluse 通过 `detached: true + unref()` 后台调用，不受此影响。

### `kairos voices` 行为

v1 透传 `say -v '?'` 的全部输出并格式化，不做语言过滤。

- 当前 backend 为 `say`：列出系统所有可用 voice
- 当前 backend 为 `openai`（v1 占位）：stderr 提示"openai voice list not available in v1"，exit 1

未来扩展：Backend 接口预留了 `listVoices?()` 可选方法，openai backend 实现时补充。

### openai Backend（v1 预留，不实现）

接口占位，调用 `speak` 或 `listVoices` 时输出：
```
[kairos] openai backend not yet implemented. Use --backend say instead.
```
exit 1。

### 项目结构

```
kairos/
├── src/
│   ├── index.ts          # CLI 入口，参数解析
│   ├── config.ts         # 配置文件读写
│   ├── speak.ts          # 核心调度逻辑
│   └── backends/
│       ├── say.ts        # macOS say 实现
│       └── openai.ts     # 预留占位
├── package.json
├── tsconfig.json
└── README.md
```

### 空文本定义

trim 后为空字符串（包括纯空格、纯换行）视为空文本，静默退出 exit 0。

### 错误处理

| 场景 | 行为 | 备注 |
|------|------|------|
| 文本为空（trim 后） | 静默退出 exit 0 | hook 场景友好，无需检查退出码 |
| 无参数且 stdin 是 TTY | 输出 help，exit 0 | 防止进程挂起 |
| say 命令不存在 | stderr 输出错误，exit 1 | 仅 macOS 支持 |
| 配置文件格式错误 | 忽略，使用默认值 | 不因配置损坏中断播报 |
| 播报中断（Ctrl+C） | 不重试，exit 0 | v1 简化行为，便于 hook 无需检查退出码 |
| openai backend 调用 | stderr 提示未实现，exit 1 | |
| `kairos voices` + openai backend | stderr 提示不可用，exit 1 | |

### 退出码

| 码 | 含义 |
|----|------|
| 0 | 成功（含空文本静默跳过、播报中断） |
| 1 | 错误（backend 不可用、参数错误等） |

---

## 与 Pluse 的集成方式

Kairos 不知道 Pluse 的存在。Pluse 通过 `shell` action（另见 Pluse spec `0004-shell-hook-action.md`）调用：

```json
{
  "type": "shell",
  "command": "kairos {{project.name.shell}}，{{quest.name.shell}}完成了"
}
```

Claude Code Stop hook（`~/.claude/settings.json`）：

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

注意：Claude Code Stop hook 会同步等待 kairos 完成后才继续，这是预期行为。

---

## 验收标准

- [ ] `kairos "文本"` 能在 macOS 上播报中文
- [ ] `kairos --voice Shelley "文本"` 能切换 voice（不修改配置文件）
- [ ] `kairos config set voice Tingting` 能持久化到 `backends[currentBackend].voice`
- [ ] `kairos config get voice` 输出当前 backend 的 voice 值
- [ ] `kairos config show` 输出完整配置 JSON
- [ ] `kairos voices` 列出所有可用 voice（透传 `say -v '?'`）
- [ ] `echo "文本" | kairos` 能从 stdin 读取
- [ ] `kairos`（无参数，TTY）输出 help 并退出，不挂起
- [ ] `kairos --dry-run "文本"` 只打印不播报
- [ ] 空文本（含纯空格）静默退出，exit 0
- [ ] 全局安装后 `kairos` 可直接调用
- [ ] `--help` 输出清晰的使用说明
- [ ] 内部调用 say 使用 argv 数组，不拼接 shell 字符串
- [ ] `kairos config set backend openai` 后 `config set voice nova` 写入 `backends.openai.voice`

---

## 备注

- v1 只支持 macOS
- 常用中文 voice：Tingting（普通话）、Meijia（台湾）、Sinji（粤语）
- 未来扩展 backend 时，config.json 格式向后兼容
- 并发调用时多个 say 进程会同时播报（语音重叠），v1 已知限制
- `apiKey` 等敏感配置明文存储，建议 `chmod 600 ~/.config/kairos/config.json`
