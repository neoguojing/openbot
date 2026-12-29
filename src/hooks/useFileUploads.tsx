import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { ActiveConnection } from "../lib/connection";
import {
  DEFAULT_BUSINESS,
  deriveFilesEndpoint,
  uploadFile,
  validateUploadFile,
} from "../lib/files";

export type FileUploadItem = {
  id: string;
  fileName: string;
  sizeBytes: number;
  status: "uploading" | "ready" | "error";
  filePath?: string;
  storedFileName?: string;
  error?: string;
};

export type FileUploadsContextValue = {
  uploads: FileUploadItem[];
  addFiles: (files: File[]) => void;
  removeUpload: (id: string) => void;
  consumeReadyUploads: () => void;
  resetUploads: () => void;
};

const FileUploadsContext = createContext<FileUploadsContextValue | null>(null);

export function useFileUploads(
  connection: ActiveConnection,
): FileUploadsContextValue {
  const [uploads, setUploads] = useState<FileUploadItem[]>([]);
  const uploadsRef = useRef(uploads);
  uploadsRef.current = uploads;
  const controllersRef = useRef(new Map<string, AbortController>());

  const filesEndpoint = useMemo(
    () => deriveFilesEndpoint(connection.endpoint),
    [connection.endpoint],
  );

  useEffect(
    () => () => {
      for (const controller of controllersRef.current.values()) {
        controller.abort();
      }
      controllersRef.current.clear();
    },
    [],
  );

  const addFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;

      for (const file of files) {
        const id = crypto.randomUUID();
        const fileName = file.name || "未命名文件";
        const validationError = validateUploadFile(file);

        if (validationError) {
          setUploads((previous) => [
            ...previous,
            {
              id,
              fileName,
              sizeBytes: file.size,
              status: "error",
              error: validationError,
            },
          ]);
          continue;
        }

        const controller = new AbortController();
        controllersRef.current.set(id, controller);
        setUploads((previous) => [
          ...previous,
          {
            id,
            fileName,
            sizeBytes: file.size,
            status: "uploading",
          },
        ]);

        uploadFile(file, {
          filesEndpoint,
          headers: connection.headers,
          business: DEFAULT_BUSINESS,
          signal: controller.signal,
        })
          .then((result) => {
            controllersRef.current.delete(id);
            setUploads((previous) =>
              previous.map((item) =>
                item.id === id
                  ? {
                      ...item,
                      status: "ready",
                      fileName: result.file_name || fileName,
                      sizeBytes: result.size_bytes,
                      filePath: result.file_path,
                      storedFileName: result.stored_file_name,
                    }
                  : item,
              ),
            );
          })
          .catch((error: unknown) => {
            controllersRef.current.delete(id);
            if (controller.signal.aborted) return;
            const message =
              error instanceof Error ? error.message : "文件上传失败。";
            setUploads((previous) =>
              previous.map((item) =>
                item.id === id
                  ? { ...item, status: "error", error: message }
                  : item,
              ),
            );
          });
      }
    },
    [connection.headers, filesEndpoint],
  );

  const removeUpload = useCallback((id: string) => {
    const controller = controllersRef.current.get(id);
    if (controller) {
      controller.abort();
      controllersRef.current.delete(id);
    }
    setUploads((previous) => previous.filter((item) => item.id !== id));
  }, []);

  const consumeReadyUploads = useCallback(() => {
    if (!uploadsRef.current.some((item) => item.status === "ready")) return;
    setUploads((previous) => previous.filter((item) => item.status !== "ready"));
  }, []);

  const resetUploads = useCallback(() => {
    for (const controller of controllersRef.current.values()) {
      controller.abort();
    }
    controllersRef.current.clear();
    setUploads([]);
  }, []);

  return useMemo(
    () => ({
      uploads,
      addFiles,
      removeUpload,
      consumeReadyUploads,
      resetUploads,
    }),
    [uploads, addFiles, removeUpload, consumeReadyUploads, resetUploads],
  );
}

export function FileUploadsProvider({
  value,
  children,
}: {
  value: FileUploadsContextValue;
  children: ReactNode;
}) {
  return (
    <FileUploadsContext.Provider value={value}>
      {children}
    </FileUploadsContext.Provider>
  );
}

export function useFileUploadsContext(): FileUploadsContextValue {
  const value = useContext(FileUploadsContext);
  if (!value) {
    throw new Error(
      "useFileUploadsContext must be used inside FileUploadsProvider.",
    );
  }
  return value;
}
