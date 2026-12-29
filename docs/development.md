# 开发指南

本文介绍如何安装依赖、开发、构建和运行 AG-UI Chat。项目使用 React +
TypeScript 构建界面，CopilotKit UI 和 AG-UI `HttpAgent` 连接 LangGraph 服务；
Electron 将同一界面打包为 Windows 和 Linux 桌面应用。

## 环境要求

- Node.js 20.19+（或 22.12+）和 npm
- 一个可访问的 `ag_ui_langgraph` / AG-UI Agent HTTP 端点
- 可选：GNU Make。Windows 可通过 Git Bash、MSYS2 或 WSL 使用 Make；PowerShell
  用户也可以直接运行本文中的 npm 命令
- Linux 本机打包需要对应桌面环境的系统库；跨平台并行构建可使用仓库的
  GitHub Actions 工作流

## 快速启动

Linux、macOS，或已安装 GNU Make 的终端：

```sh
make install
make dev
```

Windows PowerShell 或没有 Make 的环境：

```powershell
npm ci
npm run dev
```

Vite 启动后打开终端打印的地址，默认是 `http://localhost:5173`。在页面的
**连接设置**中输入 LangGraph Agent 的完整 HTTP/SSE URL，并按需填写 Bearer
Token 或 JSON 格式的自定义请求头。

端点地址会保存到当前浏览器的 localStorage；认证凭据只保存在页面运行期间的
内存中。客户端不包含模型服务或 LangGraph 后端。

## 桌面应用开发与打包

### 桌面开发模式

```sh
make desktop-dev
# 或
npm run desktop:dev
```

该命令同时启动 Vite 和 Electron；修改 `src/` 文件后，界面会热更新。桌面窗口
加载 `http://127.0.0.1:5173`。结束开发时关闭 Electron 窗口或按 `Ctrl+C` 停止
命令。

Electron 生产包通过本机回环 HTTP 服务提供前端资源，默认来源为
`http://127.0.0.1:4173`。AG-UI 后端的 CORS 配置需允许这个来源；开发模式需允许
`http://127.0.0.1:5173`。后端需允许 `Authorization` 等客户端实际发送的请求头。

### 当前操作系统打包

```sh
make desktop
# 或
npm run desktop:dist
```

该命令先执行 TypeScript 检查和 Vite 生产构建，再由 electron-builder 按当前主机
平台生成安装文件。结果放在 `release/`：

- **Windows**：`AG-UI Chat-<version>-Setup.exe`，NSIS 单击安装，默认安装到当前
  用户目录，并创建桌面和开始菜单快捷方式。
- **Linux**：`AG-UI Chat-<version>.AppImage` 和 `AG-UI Chat-<version>.deb`。
  AppImage 可直接运行；`.deb` 可通过图形软件安装器或系统包管理器安装。

也可以显式选择目标：

```sh
make desktop-windows
make desktop-linux
```

显式跨平台打包受本机工具链限制（例如 Windows 安装器的 Wine/NSIS 环境）。推荐用
仓库的 GitHub Actions 工作流在 Windows 和 Linux Runner 上并行构建，避免本地交叉
编译依赖：

1. 在 GitHub 仓库打开 **Actions → Desktop packages → Run workflow**；推送到
   `main` 分支也会自动构建。
2. 等待 Windows 和 Linux 两个矩阵任务完成。
3. 从工作流运行页面下载 `ag-ui-chat-windows` 和 `ag-ui-chat-linux` 两个产物。

工作流文件：`.github/workflows/desktop-build.yml`。

### 桌面安全边界

- Electron 窗口启用 `contextIsolation`、`sandbox`，并禁用 Node 集成。
- 桌面包只开放绑定在 `127.0.0.1:4173` 的静态资源服务，不监听局域网地址。
- 应用不会绕过浏览器 CORS 或关闭 Web 安全策略。后端应仅允许所需的桌面/开发
  来源；生产后端不要为了方便而无条件开放任意来源。

## Make 命令

| 命令 | 作用 |
| --- | --- |
| `make` / `make help` | 显示所有目标 |
| `make install` | 使用 `npm ci` 按锁文件安装依赖 |
| `make dev` | 启动 Vite 开发服务器 |
| `make build` | 执行 TypeScript 检查并生成生产构建 |
| `make check` | 以生产构建作为验证检查 |
| `make preview` | 本地预览 `dist/` 中的生产构建 |
| `make desktop-dev` | 用 Vite 热更新启动 Electron 桌面应用 |
| `make desktop` | 为当前操作系统构建桌面安装包 |
| `make desktop-windows` | 构建 Windows NSIS 安装程序 |
| `make desktop-linux` | 构建 Linux AppImage 和 `.deb` 包 |
| `make clean` | 删除生成的 `dist/` 和 `release/` 目录 |

`make preview` 需要先运行 `make build`。对应的 npm 命令包括 `npm ci`、
`npm run dev`、`npm run build`、`npm run preview`、`npm run desktop:dev` 和
`npm run desktop:dist`。清理构建产物可用：

```sh
make clean
# 或跨平台直接运行：
node -e "require('node:fs').rmSync('dist', { recursive: true, force: true })"
```

## 开发与构建

1. 运行 `make install`（或 `npm ci`）安装锁文件中固定的依赖。
2. 运行 `make dev`（或 `npm run dev`）启动热更新开发服务器。
3. 修改 `src/` 下的 React、TypeScript 或 CSS 文件；浏览器会自动刷新。
4. 运行 `make check` 验证 TypeScript 和生产打包。
5. 运行 `make preview` 启动生产构建预览。

构建产物输出到 `dist/`，该目录不应手动编辑，也不需要提交。

### 主要文件

- `src/App.tsx`：CopilotKit 聊天界面、AG-UI Agent 注册、端点与凭据设置。
- `src/components/ChatInputWithUploads.tsx`：带文件上传能力的聊天输入框组件。
- `src/hooks/useFileUploads.tsx`：上传队列、状态管理和上传上下文。
- `src/lib/files.ts`：`/files` 端点推导、上传请求、错误映射和消息拼接。
- `src/styles.css`：应用界面和响应式样式。
- `src/main.tsx`：React 应用入口。
- `index.html`：Vite 页面入口和 HTML 元数据。
- `vite.config.ts`：Vite 配置。
- `package.json`、`package-lock.json`：npm scripts、依赖及锁定版本。
- `desktop/main.cjs`：Electron 主进程、窗口安全配置和本地静态资源服务。
- `.github/workflows/desktop-build.yml`：并行构建 Windows/Linux 安装包。
- `Makefile`：常用 npm 与桌面打包工作流的便捷入口。

## 连接 LangGraph Agent

在客户端输入后端实际暴露的 Agent URL，例如 `http://localhost:8000/agent`；
默认值仅作示例。客户端通过 AG-UI `HttpAgent` 发送事件流，并为每个新对话生成
独立线程 ID。

后端还需要满足以下要求：

- 实现浏览器可访问的 AG-UI HTTP/SSE Agent 端点。
- 允许客户端来源通过 CORS 访问；自定义 `Authorization` 等请求头也应在
  CORS 配置中允许。
- 如果客户端通过 HTTPS 提供，Agent 端点也必须使用 HTTPS，避免浏览器混合内容
  限制。

连接失败时先确认端点地址、后端运行状态、认证信息和 CORS 配置。此客户端连接
的是 Agent 协议端点，而不是模型供应商的 API 地址。

## 文件上传

对话框输入框左侧的回形针按钮和文件拖拽都会把文件上传到与 Agent 端点同一服务
地址的 `POST /files`（例如 Agent 端点为 `http://localhost:8000/agent` 时，上传
端点为 `http://localhost:8000/files`），并复用连接设置中的 Bearer Token 和自定义
请求头。`business` 表单字段默认是 `resume`。

上传成功后，客户端使用响应中的 `file_path` 作为消息文本中的文件路径发送给
`/agent`：有输入文字时在末尾追加 `文件路径：<path>`，仅上传文件时默认发送
“用后台异步任务解析 <path>”。每个文件必须非空且不超过 20 MiB。后端需要允许
客户端来源通过 CORS 访问 `/files`，并允许 `POST` 与 `Authorization` 请求头。

## 依赖维护

修改依赖时更新 `package.json` 和 `package-lock.json`，并验证：

```sh
npm install
npm run build
```

干净环境和 CI 推荐使用 `npm ci`。提交变更前运行 `make check`，确保类型检查和
生产打包通过。
