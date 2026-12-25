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

function summarizeMessage(message: unknown): string | undefined {
  const record = asRecord(message);
  if (!record) {
    return undefined;
  }

  const kind = stringField(record, "type") ?? stringField(record, "role");
  const name = stringField(record, "name");
  const status = stringField(record, "status");
  const content = stringField(record, "content");
  const contentPreview =
    content && content.length > 120 ? `${content.slice(0, 120)}…` : content;
  const parts = [
    kind === "tool" ? "工具结果" : kind,
    name,
    status,
    contentPreview,
  ].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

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
    case "STEP_STARTED":
    case "STEP_FINISHED": {
      const stepName = stringField(asRecord(event), "stepName");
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
      const eventData = asRecord(event);
      const messages = Array.isArray(eventData?.messages)
        ? eventData.messages
        : [];
      const tools = Array.isArray(eventData?.tools) ? eventData.tools : [];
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
          ...(eventData && Array.isArray(eventData.tools)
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
          event.type === "TEXT_MESSAGE_CONTENT" ||
          event.type === "TOOL_CALL_ARGS" ||
          event.type === "TOOL_CALL_END" ||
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
