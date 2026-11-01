"use client";

import { useEffect, useRef, useState } from "react";
import { ACCEPTED_TYPES, uploadImageFile } from "@/components/ImageUploadInput";

// Editor visual isi artikel: penulis melihat hasil format langsung (bukan kode HTML seperti <h3>).
// ponytail: memakai contentEditable + document.execCommand bawaan browser (deprecated tapi didukung semua browser).
// Ganti ke library editor (TipTap/Lexical) hanya jika butuh fitur lanjutan seperti tabel atau undo kustom.

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  maxImageSizeMB?: number;
}

function isEmptyHtml(html: string) {
  return !/<img/i.test(html) && html.replace(/<[^>]*>|&nbsp;/g, "").trim() === "";
}

// onMouseDown + preventDefault: klik tombol toolbar tidak menghilangkan blok teks yang sedang dipilih.
function ToolButton({
  title,
  className,
  onClick,
  children,
}: {
  title: string;
  className: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`px-3 py-1.5 rounded font-bold text-xs cursor-pointer transition-colors ${className}`}
    >
      {children}
    </button>
  );
}

export default function RichTextEditor({
  value,
  onChange,
  placeholder = "Ketik isi artikel di sini...",
  maxImageSizeMB = 10,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const savedRange = useRef<Range | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Isi dari luar (mis. saat artikel lama dimuat untuk diedit) disalin ke editor.
  // Saat penulis sedang mengetik, nilai sudah sama sehingga kursor tidak lompat.
  useEffect(() => {
    const el = editorRef.current;
    if (el && el.innerHTML !== value) el.innerHTML = value;
  }, [value]);

  useEffect(() => {
    // Enter menghasilkan <p>, bukan <div>.
    document.execCommand("defaultParagraphSeparator", false, "p");
  }, []);

  const emit = () => {
    if (editorRef.current) onChange(editorRef.current.innerHTML);
  };

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRange.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    if (savedRange.current) {
      sel.addRange(savedRange.current);
    } else {
      // Belum pernah klik di editor: taruh kursor di akhir isi.
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.addRange(range);
    }
  };

  const exec = (command: string, arg?: string) => {
    restoreSelection();
    document.execCommand(command, false, arg);
    saveSelection();
    emit();
  };

  const openImagePicker = () => {
    if (uploading) return;
    saveSelection();
    fileInputRef.current?.click();
  };

  const onPickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // supaya file yang sama bisa dipilih lagi
    if (!file) return;

    setErrorMsg("");
    setUploading(true);
    try {
      const url = await uploadImageFile(file, maxImageSizeMB);
      restoreSelection();
      document.execCommand("insertHTML", false, `<p><img src="${encodeURI(url)}" alt="" /></p><p><br></p>`);
      saveSelection();
      emit();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengupload gambar");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-t-xl bg-white/10 border border-white/10 border-b-0">
        <ToolButton title="Jadikan baris ini sub-judul" className="bg-brand-purple/40 hover:bg-brand-purple/60" onClick={() => exec("formatBlock", "<h2>")}>
          Sub-Judul
        </ToolButton>
        <ToolButton title="Jadikan baris ini paragraf biasa" className="bg-brand-primary/40 hover:bg-brand-primary/60" onClick={() => exec("formatBlock", "<p>")}>
          Paragraf
        </ToolButton>
        <ToolButton title="Tebal" className="bg-white/20 hover:bg-white/30 font-black" onClick={() => exec("bold")}>
          B
        </ToolButton>
        <ToolButton title="Miring" className="bg-white/20 hover:bg-white/30 italic" onClick={() => exec("italic")}>
          I
        </ToolButton>
        <ToolButton title="Jadikan kutipan" className="bg-amber-500/40 hover:bg-amber-500/60" onClick={() => exec("formatBlock", "<blockquote>")}>
          Kutipan
        </ToolButton>
        <ToolButton title="Daftar poin" className="bg-emerald-500/40 hover:bg-emerald-500/60" onClick={() => exec("insertUnorderedList")}>
          List Poin
        </ToolButton>
        <ToolButton title={`Sisipkan gambar di posisi kursor (maks ${maxImageSizeMB} MB)`} className="bg-sky-500/40 hover:bg-sky-500/60" onClick={openImagePicker}>
          {uploading ? "Mengupload..." : "+ Gambar"}
        </ToolButton>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(",")}
          onChange={onPickImage}
          className="hidden"
        />
      </div>

      <div className="relative">
        {isEmptyHtml(value) && (
          <div className="absolute top-4 left-4 right-4 text-sm text-gray-500 pointer-events-none">{placeholder}</div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emit}
          onBlur={emit}
          onKeyUp={saveSelection}
          onMouseUp={saveSelection}
          className="min-h-[360px] max-h-[70vh] overflow-y-auto w-full p-4 rounded-b-xl border border-white/10 bg-white/5 text-sm leading-relaxed focus:outline-none focus:border-brand-purple
            [&_h2]:text-xl [&_h2]:font-extrabold [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:border-l-4 [&_h2]:border-brand-purple [&_h2]:pl-3
            [&_h3]:text-lg [&_h3]:font-bold [&_h3]:mt-4 [&_h3]:mb-2
            [&_p]:mb-3
            [&_blockquote]:border-l-4 [&_blockquote]:border-sky-500 [&_blockquote]:pl-4 [&_blockquote]:py-2 [&_blockquote]:my-3 [&_blockquote]:italic [&_blockquote]:bg-white/5
            [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3 [&_li]:mb-1
            [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-xl [&_img]:my-2"
        />
      </div>

      {errorMsg && (
        <div className="mt-2 p-2.5 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400 text-xs font-semibold">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
