import { useState } from "react";
import {
  resolveConnectionSettings,
  type ActiveConnection,
  type ConnectionSettings,
} from "../lib/connection";

type ConnectionSettingsDialogProps = {
  settings: ConnectionSettings;
  onClose: () => void;
  onApply: (
    settings: ConnectionSettings,
    connection: ActiveConnection,
  ) => void;
};

export function ConnectionSettingsDialog({
  settings,
  onClose,
  onApply,
}: ConnectionSettingsDialogProps) {
  const [draft, setDraft] = useState(settings);
  const [error, setError] = useState("");

  function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    try {
      const next = resolveConnectionSettings(draft);
      onApply(next.settings, next.connection);
    } catch (settingsError) {
      setError(
        settingsError instanceof Error
          ? settingsError.message
          : "无法应用连接设置。",
      );
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <div className="dialog-heading">
          <div>
            <div className="eyebrow">AGENT CONNECTION</div>
            <h2 id="settings-title">连接设置</h2>
          </div>
          <button
            className="icon-button close-button"
            onClick={onClose}
            aria-label="关闭"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <p className="dialog-description">
          连接实现 AG-UI 协议的 LangGraph 服务。文件上传复用同一服务地址的
          <code> /files </code>端点。凭据只在当前浏览器会话中使用。
        </p>
        <form className="settings-form" onSubmit={saveSettings}>
          <label>
            <span>Agent HTTP 地址</span>
            <input
              autoFocus
              value={draft.endpoint}
              onChange={(event) =>
                setDraft({ ...draft, endpoint: event.target.value })
              }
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
              onChange={(event) =>
                setDraft({ ...draft, bearerToken: event.target.value })
              }
              placeholder="留空则不添加 Authorization"
              type="password"
              autoComplete="off"
            />
          </label>
          <label>
            <span>自定义请求头 <em>JSON</em></span>
            <textarea
              value={draft.headersJson}
              onChange={(event) =>
                setDraft({ ...draft, headersJson: event.target.value })
              }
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
            <button
              type="button"
              className="cancel-button"
              onClick={onClose}
            >
              取消
            </button>
            <button type="submit" className="save-button">
              应用并新建对话 <span aria-hidden="true">→</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
