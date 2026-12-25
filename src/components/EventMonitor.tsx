import type { DisplayEvent } from "../hooks/useAgentEventLog";

type EventMonitorProps = {
  events: DisplayEvent[];
};

function formatEventPayload(payload: unknown): string {
  const serialized = JSON.stringify(payload, null, 2) ?? String(payload);
  return serialized.length > 12000
    ? `${serialized.slice(0, 12000)}\n…（内容过长，已截断）`
    : serialized;
}

export function EventMonitor({ events }: EventMonitorProps) {
  return (
    <details className="event-monitor" open>
      <summary>
        <span>AG-UI 事件流</span>
        <span className="event-count">{events.length}</span>
      </summary>
      <ol className="event-list" aria-live="polite">
        {events.length === 0 ? (
          <li className="event-empty">发送消息后，运行、工具、状态和消息事件会显示在这里。</li>
        ) : (
          events.map((entry) => (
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
  );
}
