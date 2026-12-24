import { useState } from 'react';
import { ClipboardCopy, FileCode2, X } from 'lucide-react';
import type { ProjectFile } from '../utils/multiFileProject';

type ProjectFilesBarProps = {
  files: ProjectFile[];
  onCopyFile?: (file: ProjectFile) => void;
};

export default function ProjectFilesBar({ files, onCopyFile }: ProjectFilesBarProps) {
  const [openPath, setOpenPath] = useState<string | null>(null);

  if (files.length <= 1) return null;

  const activeFile = files.find((f) => f.path === openPath) || null;

  async function handleCopySingle(file: ProjectFile) {
    try {
      await navigator.clipboard.writeText(file.content);
      onCopyFile?.(file);
    } catch {
      /* ignore clipboard error */
    }
  }

  return (
    <div className="mt-3 rounded-xl border border-slate-800 bg-[#0b111d] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <FileCode2 className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
          <span>प्रोजेक्ट फाइलें ({files.length}) · Preview में CSS/JS ऑटो-जुड़े हैं</span>
        </div>
        {activeFile && (
          <button
            type="button"
            onClick={() => setOpenPath(null)}
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>बंद करें</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {files.map((file) => {
          const isOpen = openPath === file.path;
          return (
            <button
              key={file.path}
              type="button"
              onClick={() => setOpenPath(isOpen ? null : file.path)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-mono whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                isOpen
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-[#151e30] border-slate-700 text-slate-200 hover:border-slate-500'
              }`}
            >
              {file.path}
            </button>
          );
        })}
      </div>

      {activeFile && (
        <div className="rounded-xl border border-slate-800 bg-[#060911] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono text-blue-300 truncate">{activeFile.path}</span>
            <button
              type="button"
              onClick={() => void handleCopySingle(activeFile)}
              className="inline-flex items-center gap-1.5 min-h-[30px] px-2.5 py-1 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-200 text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              <ClipboardCopy className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Copy {activeFile.path}</span>
            </button>
          </div>
          <pre className="whitespace-pre-wrap break-words text-xs text-slate-200 font-mono max-h-56 overflow-y-auto">
            {activeFile.content}
          </pre>
        </div>
      )}
    </div>
  );
}
