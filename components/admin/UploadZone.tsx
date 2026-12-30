"use client";

import { useCallback, useRef, useState } from "react";
import { Upload } from "lucide-react";

interface UploadZoneProps {
  eventSlug: string;
  onUploaded: () => void;
}

interface FileStatus {
  file: File;
  status: "pending" | "uploading" | "processing" | "done" | "error";
  uploadPercent?: number;
  error?: string;
}

function uploadFile(
  url: string,
  formData: FormData,
  onProgress: (percent: number) => void,
  onProcessing: () => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });
    xhr.upload.addEventListener("load", onProcessing);
    xhr.addEventListener("error", () => reject(new Error("Échec du transfert réseau.")));
    xhr.addEventListener("abort", () => reject(new Error("Transfert annulé.")));
    xhr.addEventListener("load", () => {
      let response: { error?: unknown } = {};
      try {
        const parsed: unknown = JSON.parse(xhr.responseText);
        if (typeof parsed === "object" && parsed !== null) {
          response = parsed as { error?: unknown };
        }
      } catch {
        response = {};
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(
          new Error(
            typeof response.error === "string" ? response.error : "Échec de l'import."
          )
        );
        return;
      }
      resolve();
    });
    xhr.send(formData);
  });
}

/**
 * Import en masse, un fichier à la fois : si la connexion coupe en plein
 * import, seul le fichier en cours échoue (les autres continuent), et on
 * peut relancer uniquement ceux en erreur.
 */
export function UploadZone({ eventSlug, onUploaded }: UploadZoneProps) {
  const [queue, setQueue] = useState<FileStatus[]>([]);
  const [running, setRunning] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((files: FileList | null) => {
    if (!files) return;
    const items: FileStatus[] = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .map((file) => ({ file, status: "pending" }));
    setQueue((prev) => [...prev, ...items]);
  }, []);

  async function uploadOne(index: number, item: FileStatus) {
    setQueue((prev) =>
      prev.map((q, i) =>
        i === index ? { ...q, status: "uploading", uploadPercent: 0, error: undefined } : q
      )
    );

    const formData = new FormData();
    formData.append("file", item.file);

    try {
      await uploadFile(
        `/api/admin/events/${eventSlug}/photos`,
        formData,
        (uploadPercent) =>
          setQueue((prev) =>
            prev.map((q, i) => (i === index ? { ...q, uploadPercent } : q))
          ),
        () =>
          setQueue((prev) =>
            prev.map((q, i) => (i === index ? { ...q, status: "processing" } : q))
          )
      );
      setQueue((prev) => prev.map((q, i) => (i === index ? { ...q, status: "done" } : q)));
    } catch (e) {
      setQueue((prev) =>
        prev.map((q, i) =>
          i === index
            ? { ...q, status: "error", error: e instanceof Error ? e.message : "Erreur" }
            : q
        )
      );
    }
  }

  async function startUpload(items = queue) {
    setRunning(true);
    for (let i = 0; i < items.length; i++) {
      if (items[i].status === "pending" || items[i].status === "error") {
        await uploadOne(i, items[i]);
      }
    }
    setRunning(false);
    onUploaded();
  }

  const pendingCount = queue.filter((q) => q.status === "pending" || q.status === "error").length;
  const doneCount = queue.filter((q) => q.status === "done").length;
  const uploadingItem = queue.find((q) => q.status === "uploading");
  const processingCount = queue.filter((q) => q.status === "processing").length;
  const progressPercent =
    queue.length === 0
      ? 0
      : Math.round(
          ((doneCount + (uploadingItem ? (uploadingItem.uploadPercent ?? 0) / 100 : 0)) /
            queue.length) *
            100
        );

  return (
    <div className="surface-card space-y-4 p-4 sm:p-6">
      <div
        role="button"
        tabIndex={0}
        aria-label="Sélectionner ou déposer des photos"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          addFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className="flex min-h-48 cursor-pointer flex-col items-center justify-center gap-4 rounded-card border-2 border-dashed border-brand/35 bg-mist px-4 py-6 text-center text-[16px] leading-6 text-muted transition-colors hover:border-accent hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-card border border-border bg-surface text-accent">
          <Upload size={19} strokeWidth={1.7} aria-hidden="true" />
        </span>
        <span>
          <span className="block font-medium text-ink">Glissez vos photos ici</span>
          <span className="mt-2 block text-[14px] leading-5">
            ou cliquez pour parcourir vos fichiers
          </span>
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => addFiles(e.target.files)}
        />
      </div>

      {queue.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="text-[14px] leading-5 text-muted" role="status">
              {doneCount}/{queue.length} photos importées
            </span>
            <button
              type="button"
              onClick={() => startUpload()}
              disabled={running || pendingCount === 0}
              className="button-primary"
            >
              {running ? "Import en cours…" : `Importer (${pendingCount})`}
            </button>
          </div>
          {uploadingItem && (
            <p className="text-[14px] leading-5 text-muted" role="status" aria-live="polite">
              Envoi réseau de {uploadingItem.file.name} : {uploadingItem.uploadPercent ?? 0} %
            </p>
          )}
          {processingCount > 0 && (
            <p className="text-[14px] leading-5 text-muted" role="status" aria-live="polite">
              Analyse des visages en cours pour {processingCount} photo
              {processingCount > 1 ? "s" : ""}…
            </p>
          )}
          <div
            className="h-1 w-full overflow-hidden rounded-sm bg-page-alt"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
          >
            <div className="h-full bg-accent transition-all" style={{ width: `${progressPercent}%` }} />
          </div>
          {queue.some((q) => q.status === "error") && (
            <div className="space-y-2 text-[14px] leading-5 text-error">
              <p>
                Certains fichiers ont échoué. Relancez l&apos;import pour réessayer uniquement
                ceux-là.
              </p>
              <ul className="list-inside list-disc">
                {queue.map(
                  (item, index) =>
                    item.status === "error" && (
                      <li key={`${item.file.name}-${index}`}>
                        <span className="font-medium">{item.file.name} :</span> {item.error}
                      </li>
                    )
                )}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
