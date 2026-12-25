import { useEffect, useMemo, useRef, useState } from "react";
import { HttpAgent, type BaseEvent } from "@ag-ui/client";
import { CopilotChat, CopilotKit } from "@copilotkit/react-core/v2";
import "@copilotkit/react-core/v2/styles.css";

const SETTINGS_KEY = "ag-ui-chat-endpoint";
const DEFAULT_ENDPOINT = "http://localhost:8000/agent";

type ConnectionSettings = {
  endpoint: string;
  bearerToken: string;
  headersJson: string;
};

type ActiveConnection = {
  endpoint: string;
  headers: Record<string, string>;
};

type DisplayEvent = {
  id: number;
  type: string;
  title: string;
  summary: string;
  payload?: unknown;
  groupKey?: string;
};

const emptySettings: ConnectionSettings = {
  endpoint: DEFAULT_ENDPOINT,
  bearerToken: "",
  headersJson: "{}",
};

const eventTitles: Record<string, string> = {
  RUN_STARTED: "运行开始",
  RUN_FINISHED: "运行完成",
  RUN_ERROR: "运行错误",
  STEP_STARTED: "步骤开始",
  STEP_FINISHED: "步骤完成",
  TEXT_MESSAGE_START: "助手消息开始",
  TEXT_MESSAGE_CONTENT: "助手文本流式更新",
  TEXT_MESSAGE_END: "助手消息完成",
  TOOL_CALL_START: "工具调用开始",
  TOOL_CALL_ARGS: "工具参数",
  TOOL_CALL_END: "工具调用完成",
  TOOL_CALL_RESULT: "工具返回结果",
  STATE_SNAPSHOT: "共享状态快照",
  STATE_DELTA: "共享状态变更",
  MESSAGES_SNAPSHOT: "消息历史快照",
  REASONING_START: "推理阶段开始",
  REASONING_MESSAGE_START: "推理消息开始",
  REASONING_MESSAGE_CONTENT: "推理内容（正文隐藏）",
  REASONING_MESSAGE_END: "推理消息结束",
  REASONING_END: "推理阶段结束",
  REASONING_ENCRYPTED_VALUE: "加密推理数据",
  SUBAGENT_STARTED: "子代理开始",
  SUBAGENT_FINISHED: "子代理完成",
  SUBAGENT_ERROR: "子代理错误",
  ACTIVITY_SNAPSHOT: "活动快照",
  ACTIVITY_DELTA: "活动更新",
  CUSTOM: "自定义事件",
  RAW: "原始事件",
};

function describeEvent(event: BaseEvent): Omit<DisplayEvent, "id"> {
  if (event.type.startsWith("REASONING_")) {
    return {
      type: event.type,
      title: eventTitles[event.type] ?? "推理事件（正文隐藏）",
      summary: "已收到 reasoning 事件；为避免暴露内部推理内容，正文不展示。",
    };
  }

  switch (event.type) {
    case "TEXT_MESSAGE_CONTENT":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: "文本已在上方聊天窗口实时流式显示。",
      };
    case "STATE_SNAPSHOT":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: "已收到完整共享状态。",
        payload: event.snapshot,
      };
    case "STATE_DELTA":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: "已收到共享状态增量补丁。",
        payload: event.delta,
      };
    case "MESSAGES_SNAPSHOT":
      const messages = Array.isArray(event.messages) ? event.messages : [];
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: `已同步 ${messages.length} 条消息。`,
        payload: messages.map((message: unknown) => {
          const data =
            message !== null && typeof message === "object"
              ? (message as Record<string, unknown>)
              : {};
          return {
            id: data.id,
            role: data.role,
            name: data.name,
            subagentRunId: data.subagentRunId,
          };
        }),
      };
    default:
      return {
        type: event.type,
        title: eventTitles[event.type] ?? event.type,
        summary: "收到 AG-UI 事件。",
        payload: event,
      };
  }
}

function formatEventPayload(payload: unknown): string {
  const serialized = JSON.stringify(payload, null, 2) ?? String(payload);
  return serialized.length > 12000
    ? `${serialized.slice(0, 12000)}\n…（内容过长，已截断）`
    : serialized;
}

function readEndpoint(): string {
  try {
    return window.localStorage.getItem(SETTINGS_KEY) || DEFAULT_ENDPOINT;
  } catch (error) {
    console.error("Could not read the saved AG-UI endpoint.", error);
    return DEFAULT_ENDPOINT;
  }
}

function parseHeaders(settings: ConnectionSettings): Record<string, string> {
  let headers: unknown;
  try {
    headers = JSON.parse(settings.headersJson);
  } catch {
    throw new Error("请求头必须是有效的 JSON 对象。");
  }

  if (
    headers === null ||
    Array.isArray(headers) ||
    typeof headers !== "object"
  ) {
    throw new Error("请求头必须是 JSON 对象，例如 {\"X-API-Key\":\"...\"}。");
  }

  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (!name.trim() || typeof value !== "string") {
      throw new Error("每个请求头都必须有名称，且值必须是字符串。");
    }
    result[name] = value;
  }

  const token = settings.bearerToken.trim();
  if (token) {
    for (const name of Object.keys(result)) {
      if (name.toLowerCase() === "authorization") {
        delete result[name];
      }
    }
    result.Authorization = `Bearer ${token}`;
  }

  return result;
}

function validateEndpoint(value: string): string {
  const endpoint = value.trim();
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new Error("请输入完整的 AG-UI 地址，例如 http://localhost:8000/agent。");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("AG-UI 地址必须使用 HTTP 或 HTTPS。");
  }
  return endpoint;
}

function makeThreadId(): string {
  return crypto.randomUUID();
}

export default function App() {
  const initialEndpoint = readEndpoint();
  const [settings, setSettings] = useState<ConnectionSettings>({
    ...emptySettings,
    endpoint: initialEndpoint,
  });
  const [draft, setDraft] = useState(settings);
  const [connection, setConnection] = useState<ActiveConnection>(() => ({
    endpoint: initialEndpoint,
    headers: {},
  }));
  const [threadId, setThreadId] = useState(makeThreadId);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [eventLog, setEventLog] = useState<DisplayEvent[]>([]);
  const eventSequence = useRef(0);

  const agent = useMemo(
    () =>
      new HttpAgent({
        url: connection.endpoint,
        headers: connection.headers,
        threadId,
      }),
    [connection, threadId],
  );

  useEffect(() => {
    setEventLog([]);

    function appendEvent(event: Omit<DisplayEvent, "id">) {
      const id = ++eventSequence.current;
      setEventLog((current) => {
        if (event.groupKey) {
          const existingIndex = current.findIndex(
            (entry) => entry.type === event.type && entry.groupKey === event.groupKey,
          );
          if (existingIndex >= 0) {
            return current.map((entry, index) =>
              index === existingIndex ? { ...entry, ...event, id } : entry,
            );
          }
        }
        return [...current.slice(-99), { ...event, id }];
      });
    }

    const subscription = agent.subscribe({
      onEvent: ({ event }) => {
        if (
          event.type === "TEXT_MESSAGE_CONTENT" ||
          event.type === "TOOL_CALL_ARGS" ||
          event.type === "REASONING_MESSAGE_CONTENT" ||
          event.type === "REASONING_MESSAGE_CHUNK"
        ) {
          return;
        }
        appendEvent(describeEvent(event));
      },
      onToolCallArgsEvent: ({ event, toolCallName, partialToolCallArgs }) => {
        appendEvent({
          type: event.type,
          title: eventTitles[event.type],
          summary: `正在接收 ${toolCallName} 的参数。`,
          payload: partialToolCallArgs,
          groupKey: event.toolCallId,
        });
      },
    });

    return () => subscription.unsubscribe();
  }, [agent]);

  function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    try {
      const endpoint = validateEndpoint(draft.endpoint);
      const headers = parseHeaders(draft);
      const nextSettings = { ...draft, endpoint };
      setSettings(nextSettings);
      setConnection({ endpoint, headers });
      setThreadId(makeThreadId());
      setSettingsOpen(false);

      try {
        window.localStorage.setItem(SETTINGS_KEY, endpoint);
      } catch (storageError) {
        console.error("Could not save the AG-UI endpoint.", storageError);
        setNotice("连接已更新，但浏览器无法保存地址；刷新页面后需要重新配置。");
      }
    } catch (settingsError) {
      setError(
        settingsError instanceof Error
          ? settingsError.message
          : "无法应用连接设置。",
      );
    }
  }

  function startNewChat() {
    setThreadId(makeThreadId());
    setError("");
    setNotice("");
  }

  function openSettings() {
    setDraft(settings);
    setError("");
    setNotice("");
    setSettingsOpen(true);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="AG-UI Chat home">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="brand-name">orbit<span>.</span></span>
        </a>

        <button className="new-chat-button" onClick={startNewChat}>
          <span aria-hidden="true">＋</span>
          新建对话
          <kbd>⌘ K</kbd>
        </button>

        <div className="sidebar-section">
          <div className="section-heading">工作区</div>
          <div className="workspace-item active">
            <span className="workspace-icon" aria-hidden="true">✳</span>
            <span>AG-UI 助手</span>
            <span className="active-dot" />
          </div>
        </div>

        <div className="sidebar-spacer" />

        <div className="connection-card">
          <div className="connection-card-top">
            <span className="status-light" />
            <span>AG-UI 端点</span>
            <span className="connection-protocol">SSE</span>
          </div>
          <div className="endpoint-preview" title={connection.endpoint}>
            {connection.endpoint}
          </div>
          <button className="text-button" onClick={openSettings}>
            配置连接 <span aria-hidden="true">↗</span>
          </button>
        </div>

        <div className="sidebar-footer">
          <div className="avatar">A</div>
          <div className="profile-copy">
            <span>本地工作区</span>
            <small>私有连接</small>
          </div>
          <span className="footer-menu" aria-hidden="true">···</span>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumb">
            <span>工作区</span>
            <span className="breadcrumb-separator">/</span>
            <strong>AG-UI 助手</strong>
          </div>
          <div className="topbar-actions">
            <span className="protocol-badge"><span /> LangGraph · AG-UI</span>
            <button className="icon-button settings-trigger" onClick={openSettings} aria-label="连接设置" title="连接设置">
              <SettingsIcon />
            </button>
          </div>
        </header>

        <div className="chat-heading">
          <div>
            <h1>新的对话</h1>
            <p>与 LangGraph Agent 开始一次新的协作</p>
          </div>
          <button className="mobile-settings" onClick={openSettings}>
            <SettingsIcon /> 连接设置
          </button>
        </div>

        {error && <div className="message-banner error-banner" role="alert">{error}</div>}
        {notice && <div className="message-banner notice-banner" role="status">{notice}</div>}

        <section className="chat-frame" aria-label="聊天">
          <details className="event-monitor" open>
            <summary>
              <span>AG-UI 事件流</span>
              <span className="event-count">{eventLog.length}</span>
            </summary>
            <ol className="event-list" aria-live="polite">
              {eventLog.length === 0 ? (
                <li className="event-empty">发送消息后，运行、工具、状态和消息事件会显示在这里。</li>
              ) : (
                eventLog.map((entry) => (
                  <li className="event-item" key={entry.id}>
                    <div className="event-item-heading">
                      <strong>{entry.title}</strong>
                      <code>{entry.type}</code>
                    </div>
                    <p>{entry.summary}</p>
                    {entry.payload !== undefined && (
                      <details className="event-payload">
                        <summary>查看事件数据</summary>
                        <pre>{formatEventPayload(entry.payload)}</pre>
                      </details>
                    )}
                  </li>
                ))
              )}
            </ol>
          </details>
          <CopilotKit
            key={`${threadId}-${connection.endpoint}`}
            agent="langgraph"
            selfManagedAgents={{ langgraph: agent }}
          >
            <CopilotChat
              agentId="langgraph"
              onError={(event) => {
                if ("error" in event && event.error instanceof Error) {
                  setError(event.error.message);
                } else {
                  setError("Agent request failed. Check the endpoint and CORS settings.");
                }
              }}
              labels={{
                chatInputPlaceholder: "给 LangGraph Agent 发送消息…",
              }}
              welcomeScreen={({ input }) => (
                <div className="welcome-screen">
                  <div className="welcome-icon" aria-hidden="true">
                    <span>✳</span>
                  </div>
                  <div className="eyebrow">AGENT WORKSPACE</div>
                  <h2>你好，今天想一起<br />解决什么问题？</h2>
                  <p>直接向你的 LangGraph Agent 提问，或描述一个需要协助的任务。</p>
                  {input}
                  <div className="welcome-footnote">
                    <span className="sparkle">✦</span>
                    由你的 Agent 驱动 · 消息通过 AG-UI 实时传输
                  </div>
                </div>
              )}
            />
          </CopilotKit>
        </section>
      </main>

      {settingsOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSettingsOpen(false);
          }}
        >
          <section className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
            <div className="dialog-heading">
              <div>
                <div className="eyebrow">AGENT CONNECTION</div>
                <h2 id="settings-title">连接设置</h2>
              </div>
              <button className="icon-button close-button" onClick={() => setSettingsOpen(false)} aria-label="关闭">
                <span aria-hidden="true">×</span>
              </button>
            </div>
            <p className="dialog-description">
              连接实现 AG-UI 协议的 LangGraph 服务。凭据只在当前浏览器会话中使用。
            </p>
            <form className="settings-form" onSubmit={saveSettings}>
              <label>
                <span>Agent HTTP 地址</span>
                <input
                  autoFocus
                  value={draft.endpoint}
                  onChange={(event) => setDraft({ ...draft, endpoint: event.target.value })}
                  placeholder="http://localhost:8000/agent"
                  type="url"
                  required
                />
                <small>填写 AG-UI Agent 的 HTTP/SSE 端点，不是模型 API 地址。</small>
              </label>
              <label>
                <span>Bearer Token <em>可选</em></span>
                <input
                  value={draft.bearerToken}
                  onChange={(event) => setDraft({ ...draft, bearerToken: event.target.value })}
                  placeholder="留空则不添加 Authorization"
                  type="password"
                  autoComplete="off"
                />
              </label>
              <label>
                <span>自定义请求头 <em>JSON</em></span>
                <textarea
                  value={draft.headersJson}
                  onChange={(event) => setDraft({ ...draft, headersJson: event.target.value })}
                  spellCheck={false}
                  rows={3}
                />
              </label>
              <div className="dialog-note">
                <span aria-hidden="true">ⓘ</span>
                后端需允许来自此页面的跨域请求（CORS）。HTTPS 页面不能连接不安全的 HTTP 服务。
              </div>
              {error && <div className="form-error" role="alert">{error}</div>}
              <div className="dialog-actions">
                <button type="button" className="cancel-button" onClick={() => setSettingsOpen(false)}>取消</button>
                <button type="submit" className="save-button">
                  应用并新建对话 <span aria-hidden="true">→</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 7.25a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5Z" />
      <path d="m16.1 11.18 1.12.87-1.12 1.94-1.35-.47a6.73 6.73 0 0 1-1.34.78l-.23 1.4h-2.24l-.23-1.4a6.73 6.73 0 0 1-1.34-.78l-1.35.47-1.12-1.94 1.12-.87a6.45 6.45 0 0 1 0-1.56l-1.12-.87 1.12-1.94 1.35.47a6.73 6.73 0 0 1 1.34-.78l.23-1.4h2.24l.23 1.4a6.73 6.73 0 0 1 1.34.78l1.35-.47 1.12 1.94-1.12.87a6.45 6.45 0 0 1 0 1.56Z" />
    </svg>
  );
}
