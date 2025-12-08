import React, { useCallback, useState } from 'react';
import { Upload, FileText, X, Loader2, FileSpreadsheet, FileType, AlertCircle, LogOut, RefreshCw, User } from 'lucide-react';
import { ParsedFile } from '../types';

interface FileUploaderProps {
  files: ParsedFile[];
  onUpload: (files: File[]) => void;
  onRemove: (id: string) => void;
  isProcessing: boolean;
  onToggleSummarization?: (enabled: boolean) => void;
  isSummarizationEnabled?: boolean;
  currentUserEmail?: string;
  onLogout?: () => void;
  onRefresh?: () => void;
}

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

const FileUploader: React.FC<FileUploaderProps> = ({
  files,
  onUpload,
  onRemove,
  isProcessing,
  onToggleSummarization,
  isSummarizationEnabled = false,
  currentUserEmail,
  onLogout,
  onRefresh
}) => {
  const [uploadError, setUploadError] = useState<string | null>(null);

  const validateAndUpload = (selectedFiles: File[]) => {
    setUploadError(null);
    const validFiles: File[] = [];
    const invalidFiles: string[] = [];

    selectedFiles.forEach(file => {
      if (file.size > MAX_FILE_SIZE) {
        invalidFiles.push(file.name);
      } else {
        validFiles.push(file);
      }
    });

    if (invalidFiles.length > 0) {
      setUploadError(`The following files exceed the 50MB limit: ${invalidFiles.join(', ')}. Please select smaller files.`);
      return;
    }

    if (validFiles.length > 0) {
      onUpload(validFiles);
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (isProcessing) return;

    const droppedFiles = Array.from(e.dataTransfer.files) as File[];
    validateAndUpload(droppedFiles);
  }, [onUpload, isProcessing]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && !isProcessing) {
      validateAndUpload(Array.from(e.target.files));
    }
  };

  const getIcon = (type: string) => {
    if (type.includes('pdf')) return <FileText className="w-5 h-5 text-red-500" />;
    if (type.includes('sheet') || type.includes('csv') || type.includes('excel')) return <FileSpreadsheet className="w-5 h-5 text-green-600" />;
    if (type.includes('word') || type.includes('document')) return <FileType className="w-5 h-5 text-blue-600" />;
    return <FileText className="w-5 h-5 text-gray-500" />;
  };

  return (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-80 flex-shrink-0">
      <div className="p-6 border-b border-slate-100">
        <div className="flex items-center justify-between mb-4">
          <div className="flex flex-col justify-center">
            <h2 className="text-xl font-bold text-slate-800 leading-none tracking-tight">METFOLD</h2>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">SHEET METAL</span>
          </div>
          <div className="flex items-center gap-1">
            {onRefresh && (
              <button onClick={onRefresh} className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-full transition-colors" title="Refresh Database">
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
            {onLogout && (
              <button onClick={onLogout} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors" title="Sign Out">
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        {currentUserEmail && (
          <p className="text-xs text-slate-500 truncate" title={currentUserEmail}>
            Logged in as: <span className="font-medium text-slate-700">{currentUserEmail}</span>
          </p>
        )}
      </div>

      <div className="p-4 flex-1 overflow-y-auto">
        {onToggleSummarization && (
          <div className="mb-4 flex items-center justify-between p-3 bg-indigo-50 rounded-lg border border-indigo-100">
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-indigo-900">Compress & Summarize</span>
              <span className="text-[10px] text-indigo-700">Best for large files ({'>'}10MB)</span>
            </div>
            <button
              onClick={() => onToggleSummarization(!isSummarizationEnabled)}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none ${isSummarizationEnabled ? 'bg-indigo-600' : 'bg-slate-300'}`}
            >
              <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${isSummarizationEnabled ? 'translate-x-5' : 'translate-x-1'}`} />
            </button>
          </div>
        )}

        <div
          className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${isProcessing ? 'bg-slate-50 border-slate-300 cursor-not-allowed' : 'border-indigo-200 hover:border-indigo-400 hover:bg-indigo-50 cursor-pointer'
            }`}
          onDrop={handleDrop}
          onDragOver={(e) => e.preventDefault()}
          onClick={() => !isProcessing && document.getElementById('file-input')?.click()}
        >
          <input
            type="file"
            id="file-input"
            multiple
            className="hidden"
            onChange={handleFileInput}
            accept=".pdf,.csv,.xlsx,.xls,.docx,.txt,.json"
            disabled={isProcessing}
          />
          <div className="flex flex-col items-center gap-2">
            <div className="bg-indigo-100 p-3 rounded-full">
              {isProcessing ? (
                <div title="Processing...">
                  <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
                </div>
              ) : (
                <Upload className="w-6 h-6 text-indigo-600" />
              )}
            </div>
            <p className="text-sm font-medium text-slate-700">
              {isProcessing ? 'Processing files...' : 'Click or drop files'}
            </p>
            <p className="text-xs text-slate-400">
              PDF, Excel, CSV, DOCX, TXT (Max 50MB)
            </p>
          </div>
        </div>

        {uploadError && (
          <div className="mt-3 p-3 bg-red-50 text-red-700 text-xs rounded-md border border-red-200 flex items-start gap-2 relative shadow-sm animate-in fade-in slide-in-from-top-1">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <div className="flex-1 mr-4">
              <p className="font-semibold">Upload Rejected</p>
              <p className="mt-0.5 leading-relaxed">{uploadError}</p>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setUploadError(null);
              }}
              className="absolute right-2 top-2 p-1 text-red-400 hover:text-red-700 hover:bg-red-100 rounded-full transition-colors"
              title="Dismiss"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <div className="mt-6 space-y-3">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex justify-between items-center">
            <span>Shared Team Files</span>
            <span className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-500">{files.length}</span>
          </h3>

          {files.length === 0 && (
            <p className="text-sm text-slate-400 italic">
              No files in the shared database yet.
            </p>
          )}

          {files.map((file) => (
            <div
              key={file.id}
              className={`group relative flex items-start gap-3 p-3 rounded-lg border transition-all ${file.error
                  ? 'bg-red-50 border-red-200'
                  : 'bg-slate-50 border-slate-100 hover:border-indigo-200'
                }`}
            >
              <div className="mt-1">
                {file.error ? <AlertCircle className="w-5 h-5 text-red-500" /> : getIcon(file.type)}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 justify-between">
                  <div className="flex items-center gap-2 min-w-0 overflow-hidden">
                    <p className={`text-sm font-medium truncate ${file.error ? 'text-red-700' : 'text-slate-700'}`}>
                      {file.name}
                    </p>
                    {(file.isIndexing || file.isProcessing) && (
                      <div title="Processing..." className="flex-shrink-0">
                        <Loader2 className="w-3.5 h-3.5 text-indigo-500 animate-spin" />
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 mt-0.5">
                  <User className="w-3 h-3 text-slate-400" />
                  <span className="text-[10px] text-slate-500 truncate max-w-full">
                    {file.owner === currentUserEmail ? 'You' : (file.owner || 'Manager')}
                  </span>
                </div>

                {file.error ? (
                  <p className="text-xs text-red-500 mt-1" title={file.error}>
                    {file.error}
                  </p>
                ) : (
                  <div className="mt-1">
                    {file.isIndexing ? (
                      <div className="w-full mt-2">
                        {/* Detailed Status Header */}
                        <div className="flex justify-between items-end mb-1">
                          <div className="flex flex-col">
                            <span className="text-[10px] text-slate-400 mb-0.5">{(file.size / 1024).toFixed(1)} KB</span>
                            <span className="text-[10px] uppercase font-bold text-indigo-600 tracking-wide flex items-center gap-1.5">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Embedding...
                            </span>
                          </div>
                          <span className="text-xs font-bold text-indigo-700">{file.indexingProgress || 0}%</span>
                        </div>

                        {/* Progress Bar */}
                        <div className="h-1.5 bg-indigo-100 rounded-full overflow-hidden w-full ring-1 ring-indigo-50">
                          <div
                            className="h-full bg-indigo-500 transition-all duration-300 rounded-full ease-out relative overflow-hidden"
                            style={{ width: `${file.indexingProgress || 0}%` }}
                          >
                            {/* Shimmer effect */}
                            <div className="absolute top-0 left-0 bottom-0 right-0 bg-white opacity-20 w-full animate-pulse"></div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        {(file.size / 1024).toFixed(1)} KB
                      </p>
                    )}
                  </div>
                )}
              </div>

              {!file.isIndexing && (
                <button
                  onClick={(e) => { e.stopPropagation(); onRemove(file.id); }}
                  className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-100 rounded text-slate-400 hover:text-red-500 transition-all absolute top-2 right-2"
                  title="Remove file"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="p-4 border-t border-slate-100 bg-slate-50">
        <div className="text-xs text-slate-500">
          <p>Status: <span className={files.length > 0 ? "text-green-600 font-semibold" : "text-amber-600"}>
            {files.length > 0 ? 'Ready to Answer' : 'Waiting for Data'}
          </span></p>
        </div>
      </div>
    </div>
  );
};

export default FileUploader;