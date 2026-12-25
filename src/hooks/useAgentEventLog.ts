import { useEffect, useRef, useState } from "react";
import { HttpAgent, type BaseEvent } from "@ag-ui/client";

export type DisplayEvent = {
  id: number;
  type: string;
  title: string;
  summary: string;
  payload?: unknown;
  groupKey?: string;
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
  TOOL_CALL_END: "工具调用参数完成",
  TOOL_CALL_RESULT: "工具返回结果",
  STATE_SNAPSHOT: "共享状态快照",
  STATE_DELTA: "共享状态变更",
  MESSAGES_SNAPSHOT: "消息历史快照",
  REASONING_START: "推理阶段开始",
  REASONING_MESSAGE_CONTENT: "推理内容（正文隐藏）",
  REASONING_END: "推理阶段结束",
};

const supportedEventTypes = new Set([
  "RUN_STARTED",
  "RUN_FINISHED",
  "RUN_ERROR",
  "STEP_STARTED",
  "STEP_FINISHED",
  "TEXT_MESSAGE_START",
  "TEXT_MESSAGE_CONTENT",
  "TEXT_MESSAGE_END",
  "TOOL_CALL_START",
  "TOOL_CALL_ARGS",
  "TOOL_CALL_END",
  "TOOL_CALL_RESULT",
  "REASONING_START",
  "REASONING_MESSAGE_CONTENT",
  "REASONING_END",
  "STATE_SNAPSHOT",
  "STATE_DELTA",
  "MESSAGES_SNAPSHOT",
]);

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function stringField(
  record: Record<string, unknown> | undefined,
  field: string,
): string | undefined {
  const value = record?.[field];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function previewContent(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value.length > 120 ? `${value.slice(0, 120)}…` : value;
  }
  if (Array.isArray(value)) {
    return `${value.length} 个内容片段`;
  }
  return undefined;
}

function summarizeMessage(message: unknown): string | undefined {
  const record = asRecord(message);
  if (!record) {
    return undefined;
  }

  const kind = stringField(record, "type") ?? stringField(record, "role");
  const name = stringField(record, "name");
  const status = stringField(record, "status");
  const contentPreview = previewContent(record.content);
  const parts = [
    kind === "tool" ? "工具结果" : kind,
    name,
    status,
    contentPreview,
  ].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

function describeEvent(event: BaseEvent): Omit<DisplayEvent, "id"> {
  const data = asRecord(event);
  switch (event.type) {
    case "RUN_STARTED":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: [
          "Agent 开始处理请求",
          stringField(data, "runId") && `Run ${stringField(data, "runId")}`,
          stringField(data, "threadId") && `Thread ${stringField(data, "threadId")}`,
        ]
          .filter((part): part is string => Boolean(part))
          .join(" · "),
        payload: event,
      };
    case "RUN_FINISHED":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: [
          "Agent 运行结束",
          stringField(data, "runId") && `Run ${stringField(data, "runId")}`,
        ]
          .filter((part): part is string => Boolean(part))
          .join(" · "),
        payload: event,
      };
    case "RUN_ERROR":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: stringField(data, "message") ?? "Agent 运行失败。",
        payload: event,
      };
    case "TEXT_MESSAGE_CONTENT":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: "文本已在上方聊天窗口实时流式显示。",
        groupKey: stringField(data, "messageId"),
      };
    case "TEXT_MESSAGE_START":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: [
          "开始生成助手回复",
          stringField(data, "messageId") && `消息 ${stringField(data, "messageId")}`,
        ]
          .filter((part): part is string => Boolean(part))
          .join(" · "),
        payload: event,
      };
    case "TEXT_MESSAGE_END":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: "助手回复已完成。",
        payload: event,
      };
    case "TOOL_CALL_START":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: [
          stringField(data, "toolCallName") &&
            `调用工具 ${stringField(data, "toolCallName")}`,
          stringField(data, "toolCallId") &&
            `调用 ID ${stringField(data, "toolCallId")}`,
        ]
          .filter((part): part is string => Boolean(part))
          .join(" · ") || "开始工具调用。",
        payload: event,
      };
    case "TOOL_CALL_RESULT":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: [
          "已收到工具结果",
          stringField(data, "toolCallId") &&
            `调用 ID ${stringField(data, "toolCallId")}`,
          previewContent(data?.content),
        ]
          .filter((part): part is string => Boolean(part))
          .join(" · "),
        payload: event,
      };
    case "REASONING_START":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: "推理阶段开始（正文隐藏）。",
      };
    case "REASONING_MESSAGE_CONTENT":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: "收到推理内容片段（正文隐藏）。",
        groupKey: stringField(data, "messageId"),
      };
    case "REASONING_END":
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: "推理阶段结束（正文隐藏）。",
      };
    case "STEP_STARTED":
    case "STEP_FINISHED": {
      const stepName = stringField(data, "stepName");
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: stepName
          ? `${event.type === "STEP_STARTED" ? "开始" : "完成"}步骤：${stepName}`
          : "收到步骤进度事件。",
        payload: event,
      };
    }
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
    case "MESSAGES_SNAPSHOT": {
      const messages = Array.isArray(data?.messages)
        ? data.messages
        : [];
      const tools = Array.isArray(data?.tools) ? data.tools : [];
      const messageSummaries = messages
        .map(summarizeMessage)
        .filter((summary): summary is string => Boolean(summary))
        .slice(-2);
      return {
        type: event.type,
        title: eventTitles[event.type],
        summary: [
          `已同步 ${messages.length} 条消息`,
          ...messageSummaries,
          ...(data && Array.isArray(data.tools)
            ? [`可用工具 ${tools.length} 个`]
            : []),
        ].join(" · "),
        payload: event,
      };
    }
    default:
      return {
        type: event.type,
        title: eventTitles[event.type] ?? event.type,
        summary: "收到 AG-UI 事件。",
        payload: event,
      };
  }
}

function unwrapContentEnvelope(text: string): string | undefined {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
    return undefined;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return undefined;
  }

  const content = (parsed as Record<string, unknown>).content;
  return typeof content === "string" ? content : undefined;
}

export function useAgentEventLog(agent: HttpAgent): DisplayEvent[] {
  const [eventLog, setEventLog] = useState<DisplayEvent[]>([]);
  const eventSequence = useRef(0);

  useEffect(() => {
    setEventLog([]);

    function appendEvent(event: Omit<DisplayEvent, "id">) {
      const id = ++eventSequence.current;
      setEventLog((current) => {
        if (event.groupKey) {
          const existingIndex = current.findIndex(
            (entry) =>
              entry.type === event.type && entry.groupKey === event.groupKey,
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
          !supportedEventTypes.has(event.type) ||
          event.type === "TOOL_CALL_ARGS" ||
          event.type === "TOOL_CALL_END"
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
      onToolCallEndEvent: ({ event, toolCallName, toolCallArgs }) => {
        const rawEvent = asRecord(event.rawEvent);
        const metadata = asRecord(rawEvent?.metadata);
        const agentName = stringField(metadata, "lc_agent_name");
        const nodeName = stringField(metadata, "langgraph_node");
        const context = [
          agentName && `Agent ${agentName}`,
          nodeName && `节点 ${nodeName}`,
        ].filter((part): part is string => Boolean(part));

        appendEvent({
          type: event.type,
          title: eventTitles[event.type],
          summary: [
            toolCallName ? `工具 ${toolCallName}` : "工具调用参数已收齐",
            `调用 ID ${event.toolCallId}`,
            ...context,
          ].join(" · "),
          payload: {
            toolCallName,
            toolCallId: event.toolCallId,
            toolCallArgs,
            rawEvent: event.rawEvent,
          },
        });
      },
      onTextMessageEndEvent: ({ event, messages, textMessageBuffer }) => {
        const content = unwrapContentEnvelope(textMessageBuffer);
        if (content === undefined) {
          return;
        }

        return {
          messages: messages.map((message) =>
            message.id === event.messageId && message.role === "assistant"
              ? { ...message, content }
              : { ...message },
          ),
        };
      },
    });

    return () => subscription.unsubscribe();
  }, [agent]);

  return eventLog;
}
