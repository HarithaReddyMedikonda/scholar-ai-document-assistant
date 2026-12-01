import { useRef, useState } from "react";
import Icon from "./Icon";

interface Props {
  uploading: boolean;
  progress: number;
  error: string | null;
  onFile: (file: File) => void;
}

export default function UploadDropzone({ uploading, progress, error, onFile }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function acceptFile(file?: File) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf") || (file.type && file.type !== "application/pdf")) {
      onFile(file);
      return;
    }
    onFile(file);
  }

  return (
    <section aria-label="Upload a research paper">
      <button
        className={`upload-dropzone${dragging ? " is-dragging" : ""}${uploading ? " is-uploading" : ""}`}
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          acceptFile(event.dataTransfer.files[0]);
        }}
      >
        <span className="upload-icon"><Icon name={uploading ? "file" : "upload"} size={20} /></span>
        <span className="upload-copy">
          <strong>{uploading ? "Adding your paper…" : "Add a research paper"}</strong>
          <span>{uploading ? "Preparing it for your questions" : "Drop a PDF here or browse"}</span>
        </span>
        {uploading ? (
          <span className="upload-percent">{progress}%</span>
        ) : (
          <span className="upload-plus"><Icon name="plus" size={16} /></span>
        )}
        {uploading && <span className="upload-progress" style={{ width: `${progress}%` }} />}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        hidden
        onChange={(event) => {
          acceptFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {error && <p className="inline-error" role="alert"><Icon name="alert" size={15} />{error}</p>}
    </section>
  );
}
