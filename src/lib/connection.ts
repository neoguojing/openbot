export const DEFAULT_ENDPOINT = "http://localhost:8000/agent";

export type ConnectionSettings = {
  endpoint: string;
  bearerToken: string;
  headersJson: string;
};

export type ActiveConnection = {
  endpoint: string;
  headers: Record<string, string>;
};

const SETTINGS_KEY = "ag-ui-chat-endpoint";

export const emptySettings: ConnectionSettings = {
  endpoint: DEFAULT_ENDPOINT,
  bearerToken: "",
  headersJson: "{}",
};

export function readEndpoint(): string {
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

export function resolveConnectionSettings(
  settings: ConnectionSettings,
): { settings: ConnectionSettings; connection: ActiveConnection } {
  const endpoint = validateEndpoint(settings.endpoint);
  const normalizedSettings = { ...settings, endpoint };
  return {
    settings: normalizedSettings,
    connection: { endpoint, headers: parseHeaders(normalizedSettings) },
  };
}

export function makeThreadId(): string {
  return crypto.randomUUID();
}
