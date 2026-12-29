import {
  useCallback,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent as ReactDragEvent,
} from "react";
import {
  CopilotChatInput,
  type CopilotChatInputProps,
} from "@copilotkit/react-core/v2";
import {
  useFileUploadsContext,
  type FileUploadItem,
} from "../hooks/useFileUploads";
import { composeMessageWithFiles, formatFileSize } from "../lib/files";

function PaperclipIcon() {
  return (
    <svg
      className="upload-attach-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
  );
}

function hasDraggedFiles(event: ReactDragEvent<HTMLDivElement>): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

function describeUpload(item: FileUploadItem): string {
  if (item.status === "uploading") return "上传中…";
  if (item.status === "error") return item.error || "上传失败";
  const size = formatFileSize(item.sizeBytes);
  return size ? `${size} · 已上传` : "已上传";
}

export function ChatInputWithUploads(props: CopilotChatInputProps) {
  const { uploads, addFiles, removeUpload, consumeReadyUploads } =
    useFileUploadsContext();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const openFilePicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const AttachButton = useCallback(
    function AttachButton() {
      return (
        <CopilotChatInput.ToolbarButton
          type="button"
          data-testid="chat-upload-button"
          icon={<PaperclipIcon />}
          labelKey="chatInputToolbarAddButtonLabel"
          onClick={openFilePicker}
        />
      );
    },
    [openFilePicker],
  );

  const hasUploading = uploads.some((item) => item.status === "uploading");
  const readyCount = uploads.filter(
    (item) => item.status === "ready" && item.filePath,
  ).length;
  const value = props.value ?? "";
  const canSend =
    Boolean(props.onSubmitMessage) &&
    !hasUploading &&
    (value.trim().length > 0 || readyCount > 0);

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = "";
    if (files.length > 0) {
      addFiles(files);
    }
  }

  function handleDragOver(event: ReactDragEvent<HTMLDivElement>) {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDragActive(true);
  }

  function handleDragLeave(event: ReactDragEvent<HTMLDivElement>) {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && event.currentTarget.contains(nextTarget)) return;
    setDragActive(false);
  }

  function handleDrop(event: ReactDragEvent<HTMLDivElement>) {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    setDragActive(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) {
      addFiles(files);
    }
  }

  function handleSubmitUserMessage(userText: string) {
    if (!props.onSubmitMessage || hasUploading) return;
    const filePaths = uploads.flatMap((item) =>
      item.status === "ready" && item.filePath ? [item.filePath] : [],
    );
    const message = composeMessageWithFiles(userText, filePaths);
    if (!message) return;
    props.onSubmitMessage(message);
    consumeReadyUploads();
  }

  function handleSendClick() {
    if (props.isRunning) {
      props.onStop?.();
      return;
    }
    if (!canSend) return;
    handleSubmitUserMessage(value);
  }

  return (
    <div
      className={`chat-upload-composer${dragActive ? " is-dragging" : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        className="upload-file-input"
        type="file"
        multiple
        hidden
        onChange={handleFileInputChange}
      />

      {uploads.length > 0 && (
        <div className="upload-queue" role="group" aria-label="待发送文件">
          {uploads.map((item) => (
            <div
              key={item.id}
              className={`upload-chip is-${item.status}`}
              title={item.filePath ?? item.error ?? item.fileName}
            >
              <span className="upload-chip-status" aria-hidden="true">
                {item.status === "uploading" ? (
                  <span className="upload-spinner" />
                ) : item.status === "ready" ? (
                  "✓"
                ) : (
                  "!"
                )}
              </span>
              <span className="upload-chip-text">
                <span className="upload-chip-name">{item.fileName}</span>
                <span className="upload-chip-meta">{describeUpload(item)}</span>
              </span>
              <button
                type="button"
                className="upload-chip-remove"
                onClick={() => removeUpload(item.id)}
                aria-label={`移除 ${item.fileName}`}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {hasUploading && (
        <div className="upload-hint" role="status">
          文件上传中，上传完成后即可发送。
        </div>
      )}

      {dragActive && (
        <div className="upload-drop-hint" aria-hidden="true">
          松开鼠标上传文件
        </div>
      )}

      <CopilotChatInput
        {...props}
        onSubmitMessage={handleSubmitUserMessage}
        addMenuButton={AttachButton}
        sendButton={{
          onClick: handleSendClick,
          disabled: props.isRunning ? !props.onStop : !canSend,
        }}
      />
    </div>
  );
}
