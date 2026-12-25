# 开发指南

本文介绍如何安装依赖、开发、构建和运行 AG-UI Chat。项目是 React + TypeScript
浏览器客户端，通过 CopilotKit UI 和 AG-UI `HttpAgent` 连接实现 AG-UI 协议的
LangGraph 服务。

## 环境要求

- Node.js 20.19+（或 22.12+）和 npm
- 一个可访问的 `ag_ui_langgraph` / AG-UI Agent HTTP 端点
- 可选：GNU Make。Windows 可通过 Git Bash、MSYS2 或 WSL 使用 Make；PowerShell
  用户也可以直接运行本文中的 npm 命令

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

## Make 命令

| 命令 | 作用 |
| --- | --- |
| `make` / `make help` | 显示所有目标 |
| `make install` | 使用 `npm ci` 按锁文件安装依赖 |
| `make dev` | 启动 Vite 开发服务器 |
| `make build` | 执行 TypeScript 检查并生成生产构建 |
| `make check` | 以生产构建作为验证检查 |
| `make preview` | 本地预览 `dist/` 中的生产构建 |
| `make clean` | 删除生成的 `dist/` 目录 |

`make preview` 需要先运行 `make build`。对应的 npm 命令分别是 `npm ci`、
`npm run dev`、`npm run build` 和 `npm run preview`。清理构建产物可用：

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
- `src/styles.css`：应用界面和响应式样式。
- `src/main.tsx`：React 应用入口。
- `index.html`：Vite 页面入口和 HTML 元数据。
- `vite.config.ts`：Vite 配置。
- `package.json`、`package-lock.json`：npm scripts、依赖及锁定版本。
- `Makefile`：常用 npm 工作流的便捷入口。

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

## 依赖维护

修改依赖时更新 `package.json` 和 `package-lock.json`，并验证：

```sh
npm install
npm run build
```

干净环境和 CI 推荐使用 `npm ci`。提交变更前运行 `make check`，确保类型检查和
生产打包通过。
