import { useMemo, useState } from "react";
import { HttpAgent } from "@ag-ui/client";
import { CopilotChat, CopilotKit } from "@copilotkit/react-core/v2";
import "@copilotkit/react-core/v2/styles.css";
import { ChatInputWithUploads } from "./components/ChatInputWithUploads";
import { ConnectionSettingsDialog } from "./components/ConnectionSettingsDialog";
import { EventMonitor } from "./components/EventMonitor";
import { SettingsIcon } from "./components/SettingsIcon";
import { Sidebar } from "./components/Sidebar";
import { useAgentEventLog } from "./hooks/useAgentEventLog";
import {
  FileUploadsProvider,
  useFileUploads,
} from "./hooks/useFileUploads";
import {
  emptySettings,
  makeThreadId,
  readEndpoint,
  type ActiveConnection,
  type ConnectionSettings,
} from "./lib/connection";

export default function App() {
  const [settings, setSettings] = useState<ConnectionSettings>(() => ({
    ...emptySettings,
    endpoint: readEndpoint(),
  }));
  const [connection, setConnection] = useState<ActiveConnection>(() => ({
    endpoint: settings.endpoint,
    headers: {},
  }));
  const [threadId, setThreadId] = useState(makeThreadId);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [eventPanelOpen, setEventPanelOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const agent = useMemo(
    () =>
      new HttpAgent({
        url: connection.endpoint,
        headers: connection.headers,
        threadId,
      }),
    [connection, threadId],
  );
  const eventLog = useAgentEventLog(agent);
  const fileUploads = useFileUploads(connection);

  function applySettings(
    nextSettings: ConnectionSettings,
    nextConnection: ActiveConnection,
  ) {
    fileUploads.resetUploads();
    setSettings(nextSettings);
    setConnection(nextConnection);
    setThreadId(makeThreadId());
    setSettingsOpen(false);
    setError("");
    setNotice("");

    try {
      window.localStorage.setItem("ag-ui-chat-endpoint", nextSettings.endpoint);
    } catch (storageError) {
      console.error("Could not save the AG-UI endpoint.", storageError);
      setNotice("连接已更新，但浏览器无法保存地址；刷新页面后需要重新配置。");
    }
  }

  function startNewChat() {
    fileUploads.resetUploads();
    setThreadId(makeThreadId());
    setError("");
    setNotice("");
  }

  function openSettings() {
    setError("");
    setNotice("");
    setSettingsOpen(true);
  }

  return (
    <div className="app-shell">
      <Sidebar
        endpoint={connection.endpoint}
        onNewChat={startNewChat}
        onOpenSettings={openSettings}
      />

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumb">
            <span>工作区</span>
            <span className="breadcrumb-separator">/</span>
            <strong>AG-UI 助手</strong>
          </div>
          <div className="topbar-actions">
            <span className="protocol-badge"><span /> LangGraph · AG-UI</span>
            <button
              className="icon-button settings-trigger"
              onClick={openSettings}
              aria-label="连接设置"
              title="连接设置"
            >
              <SettingsIcon />
            </button>
          </div>
        </header>

        <div className="chat-heading">
          <div>
            <h1>新的对话</h1>
            <p>与 LangGraph Agent 开始一次新的协作</p>
          </div>
          <div className="chat-heading-actions">
            <button
              className="event-panel-toggle"
              onClick={() => setEventPanelOpen(true)}
              aria-label="打开 AG-UI 事件流"
            >
              事件流 <span className="event-count">{eventLog.length}</span>
            </button>
            <button className="mobile-settings" onClick={openSettings}>
              <SettingsIcon /> 连接设置
            </button>
          </div>
        </div>

        {error && (
          <div className="message-banner error-banner" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="message-banner notice-banner" role="status">
            {notice}
          </div>
        )}

        <div className="chat-workspace">
          <section className="chat-frame" aria-label="聊天">
            <CopilotKit
              key={`${threadId}-${connection.endpoint}`}
              agent="langgraph"
              selfManagedAgents={{ langgraph: agent }}
            >
              <FileUploadsProvider value={fileUploads}>
                <CopilotChat
                  agentId="langgraph"
                  input={ChatInputWithUploads}
                  onError={(event) => {
                    if ("error" in event && event.error instanceof Error) {
                      setError(event.error.message);
                    } else {
                      setError("Agent request failed. Check the endpoint and CORS settings.");
                    }
                  }}
                  labels={{
                    chatInputPlaceholder: "给 LangGraph Agent 发送消息…",
                    chatInputToolbarAddButtonLabel: "上传文件",
                    chatInputToolbarSendButtonLabel: "发送消息",
                    chatInputToolbarStopButtonLabel: "停止",
                    chatDisclaimerText: "上传的文件会保存在当前 Agent 服务并随消息发送。AI 可能会出错，请核实重要信息。",
                  }}
                  welcomeScreen={({ input }) => (
                    <div className="welcome-screen">
                      <div className="welcome-icon" aria-hidden="true">
                        <span>✳</span>
                      </div>
                      <div className="eyebrow">AGENT WORKSPACE</div>
                      <h2>你好，今天想一起<br />解决什么问题？</h2>
                      <p>
                        直接向你的 LangGraph Agent 提问，或描述一个需要协助的任务。
                      </p>
                      {input}
                      <div className="welcome-footnote">
                        <span className="sparkle">✦</span>
                        由你的 Agent 驱动 · 消息通过 AG-UI 实时传输
                      </div>
                    </div>
                  )}
                />
              </FileUploadsProvider>
            </CopilotKit>
          </section>
          {eventPanelOpen && (
            <button
              className="event-drawer-backdrop"
              aria-label="关闭 AG-UI 事件流"
              onClick={() => setEventPanelOpen(false)}
            />
          )}
          <aside
            className={`event-sidebar${eventPanelOpen ? " is-open" : ""}`}
            aria-label="AG-UI 事件流"
          >
            <button
              className="event-panel-close"
              onClick={() => setEventPanelOpen(false)}
            >
              <span>事件流</span>
              <span aria-hidden="true">×</span>
            </button>
            <EventMonitor events={eventLog} />
          </aside>
        </div>
      </main>

      {settingsOpen && (
        <ConnectionSettingsDialog
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onApply={applySettings}
        />
      )}
    </div>
  );
}
