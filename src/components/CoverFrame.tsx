import { ImageOff } from "lucide-react";

interface CoverFrameProps {
  src?: string;
  alt?: string;
  onPreview?: (src: string, alt: string) => void;
}

export function CoverFrame({ src, alt = "封面", onPreview }: CoverFrameProps) {
  if (src && src.trim().length > 0) {
    return (
      <button
        type="button"
        onClick={() => onPreview?.(src, alt)}
        title="点击查看大图"
        className="p-0 border-0 bg-transparent shrink-0 cursor-zoom-in rounded-md overflow-hidden"
      >
        <img
          src={src}
          alt={alt}
          className="w-10 h-14 object-cover rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 hover:opacity-90 transition"
        />
      </button>
    );
  }

  return (
    <div
      title="未导入封面"
      className="w-10 h-14 rounded-md border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-100/70 dark:bg-zinc-800/40 flex flex-col items-center justify-center shrink-0 text-zinc-400 dark:text-zinc-500 select-none"
    >
      <ImageOff className="w-3.5 h-3.5 opacity-70" />
    </div>
  );
}
