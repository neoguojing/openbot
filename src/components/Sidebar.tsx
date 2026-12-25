type SidebarProps = {
  endpoint: string;
  onNewChat: () => void;
  onOpenSettings: () => void;
};

export function Sidebar({
  endpoint,
  onNewChat,
  onOpenSettings,
}: SidebarProps) {
  return (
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

      <button className="new-chat-button" onClick={onNewChat}>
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
        <div className="endpoint-preview" title={endpoint}>
          {endpoint}
        </div>
        <button className="text-button" onClick={onOpenSettings}>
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
  );
}
