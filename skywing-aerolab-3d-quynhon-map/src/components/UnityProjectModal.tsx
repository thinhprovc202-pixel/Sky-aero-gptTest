import React, { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileText,
  FolderOpen,
  X,
} from 'lucide-react';
import {
  downloadUnityProjectZip,
  UNITY_PROJECT_FILES,
  type UnityProjectFile,
} from '../unity/unityProjectBundle';

interface UnityProjectModalProps {
  open: boolean;
  onClose: () => void;
}

const FOLDER_ORDER = [
  'Root',
  'Docs',
  'Scripts/Core',
  'Scripts/Data',
  'Scripts/Controls',
  'Scripts/Physics',
  'Scripts/Aerodynamics',
  'Scripts/Camera',
  'Scripts/Environment',
  'Scripts/UI',
  'Scripts/Editor',
];

export const UnityProjectModal: React.FC<UnityProjectModalProps> = ({ open, onClose }) => {
  const [selectedPath, setSelectedPath] = useState<string>(UNITY_PROJECT_FILES[0].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const groupedFiles = useMemo(() => {
    const map = new Map<string, UnityProjectFile[]>();
    for (const f of UNITY_PROJECT_FILES) {
      const arr = map.get(f.folder) ?? [];
      arr.push(f);
      map.set(f.folder, arr);
    }
    return FOLDER_ORDER.filter((folder) => map.has(folder)).map((folder) => ({
      folder,
      files: map.get(folder)!,
    }));
  }, []);

  const activeFile = useMemo(
    () => UNITY_PROJECT_FILES.find((f) => f.path === selectedPath) ?? UNITY_PROJECT_FILES[0],
    [selectedPath]
  );

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      window.setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Fallback ignored if clipboard permission unavailable
    }
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0b1322] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-400/35 bg-sky-500/15">
              <Code2 className="h-5 w-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                Dự án Unity 6 (URP • C#) — Mô phỏng Trực thăng 3D Quy Nhơn
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                Gồm {UNITY_PROJECT_FILES.length} tệp C# &amp; tài liệu chuẩn hóa (+Y Up, +Z Forward, Pivot càng đáp y=0, 1-Click Editor Builder)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={downloadUnityProjectZip}
              className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span>Tải Project Unity 6 (.ZIP)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng trình xem mã nguồn Unity"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Left Explorer + Right Code Viewer */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* File Tree */}
          <aside className="max-h-56 overflow-y-auto border-b border-white/10 bg-[#080f1d] p-2.5 lg:col-span-4 lg:max-h-none lg:border-b-0 lg:border-r">
            <div className="space-y-3">
              {groupedFiles.map((grp) => (
                <div key={grp.folder}>
                  <div className="mb-1 flex items-center gap-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <FolderOpen className="h-3 w-3 text-amber-400" />
                    <span>{grp.folder}</span>
                  </div>
                  <div className="space-y-0.5">
                    {grp.files.map((file) => {
                      const active = file.path === activeFile.path;
                      const shortName = file.path.split('/').pop() ?? file.path;
                      return (
                        <button
                          key={file.path}
                          type="button"
                          onClick={() => setSelectedPath(file.path)}
                          className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                            active
                              ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40 font-medium'
                              : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                          }`}
                        >
                          {file.language === 'csharp' ? (
                            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : (
                            <FileText className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                          )}
                          <span className="truncate font-mono-tabular text-[11px]">{shortName}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </aside>

          {/* File Content */}
          <div className="flex min-h-0 flex-col bg-[#060b16] lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0b1322] px-4 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular text-xs font-semibold text-amber-300 truncate">
                    {activeFile.path}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                    {activeFile.language === 'csharp' ? 'C# / Unity 6' : 'Markdown'}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                  {activeFile.description}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="flex min-h-[32px] items-center gap-1.5 rounded-md border border-white/15 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer shrink-0"
              >
                {copiedPath === activeFile.path ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Đã sao chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-sky-300" />
                    <span>Sao chép mã</span>
                  </>
                )}
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-4">
              <pre className="font-mono-tabular text-[11.5px] leading-relaxed text-slate-200 whitespace-pre">
                <code>{activeFile.content}</code>
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
