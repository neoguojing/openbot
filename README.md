# AG-UI Chat

A cross-platform desktop and browser chat client built with React, CopilotKit,
Electron, and the AG-UI JavaScript client. It connects directly to a LangGraph
endpoint that speaks the AG-UI protocol (including servers built with
`ag_ui_langgraph`); a separate CopilotKit runtime is not required.

## Requirements

- Node.js 20.19+ (or 22.12+) and npm
- A running AG-UI-compatible agent endpoint
- A current Chrome, Edge, Firefox, or Safari browser

## Run on Windows or Linux

From this directory:

```sh
make install
make dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`). In
**Connection settings**, enter the full HTTP/SSE URL exposed by your
`ag_ui_langgraph` server, plus an optional Bearer token or JSON request headers.
The endpoint address is saved in this browser; credentials are kept in memory
for the current page session.

To create and preview a production bundle:

```sh
make build
make preview
```

To run the desktop application during development:

```sh
make desktop-dev
```

To build a desktop installer for the current operating system, run `make
desktop`. Windows produces a one-click NSIS `.exe` installer; Linux produces an
`.AppImage` and a `.deb` package. `make desktop-windows` and `make desktop-linux`
select explicit targets. Packages are written to `release/`. For simultaneous
Windows and Linux builds, use the parallel GitHub Actions workflow from the
Actions tab or run it with `gh workflow run desktop-build.yml`.

The agent server must permit browser requests from the client origin through
CORS. If the client is served over HTTPS, the agent endpoint must also use
HTTPS. The initial endpoint is `http://localhost:8000/agent`; change it to the
route configured by your LangGraph server.

## What is included

- CopilotKit's chat UI, wired to an AG-UI `HttpAgent`
- Configurable endpoint, Bearer authentication, and custom string headers
- File uploads to the same service as the agent (`POST /files`), with the
  returned server file path embedded in the chat message
- A fresh AG-UI thread ID for each new chat
- Responsive layout for desktop and mobile browsers
- Electron desktop packaging for Windows and Linux

This repository contains the client only. It does not include a model, API key,
or LangGraph agent server.

For all Make targets, Windows PowerShell equivalents, project structure, and
development guidance, see [docs/development.md](docs/development.md).
