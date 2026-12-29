export const DEFAULT_BUSINESS = "resume";
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export type FileUploadResponse = {
  business: string;
  file_name: string;
  stored_file_name: string;
  file_path: string;
  size_bytes: number;
  content_type: string | null;
};

export type UploadFileOptions = {
  filesEndpoint: string;
  headers: Record<string, string>;
  business?: string;
  signal?: AbortSignal;
};

export class FileUploadError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "FileUploadError";
    this.status = status;
  }
}

/**
 * Derive the file upload endpoint from the configured AG-UI agent endpoint.
 * Both live on the same service: `http://host:port/agent` -> `http://host:port/files`.
 */
export function deriveFilesEndpoint(agentEndpoint: string): string {
  try {
    const url = new URL(agentEndpoint);
    const path = url.pathname.replace(/\/+$/, "");
    url.pathname = path.endsWith("/agent")
      ? `${path.slice(0, -"/agent".length)}/files`
      : "/files";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return agentEndpoint.replace(/\/agent\/?$/, "/files");
  }
}

export function validateUploadFile(file: File): string | null {
  if (file.size === 0) {
    return "不能上传空文件。";
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return "文件大小不能超过 20 MiB。";
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function readErrorDetail(response: Response): Promise<string | null> {
  try {
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== "object" || !("detail" in payload)) {
      return null;
    }
    const detail = (payload as { detail?: unknown }).detail;
    if (typeof detail === "string" && detail.trim()) {
      return detail.trim();
    }
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) => {
          if (!item || typeof item !== "object" || !("msg" in item)) return "";
          const message = (item as { msg?: unknown }).msg;
          return typeof message === "string" ? message : "";
        })
        .filter(Boolean);
      return messages.length > 0 ? messages.join("；") : null;
    }
  } catch {
    // Ignore non-JSON error bodies.
  }
  return null;
}

function describeUploadError(status: number, detail: string | null): string {
  switch (status) {
    case 400:
      return detail || "文件为空或文件名非法。";
    case 401:
      return "文件上传鉴权失败，请检查连接设置中的 Bearer Token。";
    case 404:
      return "未知的业务 id：文件上传服务无法接收该业务的文件。";
    case 413:
      return "文件大小超过 20 MiB 上限。";
    case 422:
      return "上传请求格式无效：缺少 file 字段。";
    case 500:
      return detail || "服务端保存文件失败。";
    case 503:
      return detail || "文件上传目录未配置或不可写。";
    default:
      return detail || `文件上传失败（HTTP ${status}）。`;
  }
}

function buildUploadHeaders(headers: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    // Let the browser set the multipart Content-Type (with its boundary).
    if (lower === "content-type" || lower === "content-length" || lower === "accept") {
      continue;
    }
    result[name] = value;
  }
  result.Accept = "application/json";
  return result;
}

export async function uploadFile(
  file: File,
  options: UploadFileOptions,
): Promise<FileUploadResponse> {
  const validationError = validateUploadFile(file);
  if (validationError) {
    throw new FileUploadError(validationError);
  }

  const business = options.business ?? DEFAULT_BUSINESS;
  const formData = new FormData();
  formData.append("file", file, file.name || "upload.bin");
  formData.append("business", business);

  let response: Response;
  try {
    response = await fetch(options.filesEndpoint, {
      method: "POST",
      headers: buildUploadHeaders(options.headers),
      body: formData,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new FileUploadError("无法连接文件上传服务，请检查服务地址和网络后重试。");
  }

  if (!response.ok) {
    const detail = await readErrorDetail(response);
    throw new FileUploadError(describeUploadError(response.status, detail), response.status);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new FileUploadError("文件上传服务返回了无法解析的响应。", response.status);
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    typeof (payload as { file_path?: unknown }).file_path !== "string" ||
    !(payload as { file_path: string }).file_path
  ) {
    throw new FileUploadError("文件上传服务未返回有效的 file_path。", response.status);
  }

  const data = payload as Partial<FileUploadResponse>;
  return {
    business: typeof data.business === "string" ? data.business : business,
    file_name: typeof data.file_name === "string" ? data.file_name : file.name,
    stored_file_name:
      typeof data.stored_file_name === "string" ? data.stored_file_name : "",
    file_path: data.file_path as string,
    size_bytes:
      typeof data.size_bytes === "number" ? data.size_bytes : file.size,
    content_type:
      typeof data.content_type === "string" ? data.content_type : null,
  };
}

/**
 * Build the text message sent to `/agent`. Uploaded files live on the server, so
 * the returned absolute paths are embedded directly in the message text.
 */
export function composeMessageWithFiles(
  userText: string,
  filePaths: string[],
): string {
  const text = userText.trim();
  const paths = filePaths.map((path) => path.trim()).filter(Boolean);
  if (paths.length === 0) return text;

  if (!text) {
    return paths.length === 1
      ? `用后台异步任务解析 ${paths[0]}`
      : `用后台异步任务解析以下文件：\n${paths.join("\n")}`;
  }

  const pathLines = paths.map((path) => `文件路径：${path}`).join("\n");
  return `${text}\n\n${pathLines}`;
}
