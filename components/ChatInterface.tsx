
import React, { useEffect, useRef, useState } from 'react';
import { Send, Bot, User, AlertCircle, Briefcase, Database, Layers, LogOut, FileText, FileSpreadsheet, FileType, X, ShieldCheck } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { ChatMessage, ParsedFile } from '../types';
import { UserRole } from '../App';

interface ChatInterfaceProps {
  messages: ChatMessage[];
  input: string;
  setInput: (value: string) => void;
  onSend: () => void;
  isLoading: boolean;
  hasFiles: boolean;
  userRole: UserRole;
  fileCount: number;
  onLogout: () => void;
  currentUserEmail: string;
  files: ParsedFile[]; // List of files to display in the view panel
}

const ChatInterface: React.FC<ChatInterfaceProps> = ({ 
  messages, 
  input, 
  setInput, 
  onSend, 
  isLoading,
  hasFiles,
  userRole,
  fileCount,
  onLogout,
  currentUserEmail,
  files
}) => {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [isFileListOpen, setIsFileListOpen] = useState(false);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  const getIcon = (type: string, className = "w-4 h-4") => {
    if (type.includes('pdf')) return <FileText className={`${className} text-red-500`} />;
    if (type.includes('sheet') || type.includes('csv') || type.includes('excel')) return <FileSpreadsheet className={`${className} text-green-600`} />;
    if (type.includes('word') || type.includes('document')) return <FileType className={`${className} text-blue-600`} />;
    return <FileText className={`${className} text-gray-500`} />;
  };

  // Metfold Logo Component (Text only)
  const MetfoldLogo = () => (
    <div className="flex items-center gap-3">
        <div className="flex flex-col justify-center">
            <h1 className="text-lg font-bold text-slate-800 leading-none tracking-tight">METFOLD</h1>
            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">SHEET METAL</span>
        </div>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50 relative overflow-hidden">
      {/* Header */}
      <div className="h-20 bg-white border-b border-slate-200 flex items-center justify-between px-6 shadow-sm z-10 shrink-0">
        <div className="flex items-center gap-4 sm:gap-6">
           {/* Logo */}
           <MetfoldLogo />
           
           {/* Role Badge */}
           <div className={`hidden sm:flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-medium ${
             userRole === 'manager' 
               ? 'bg-indigo-50 text-indigo-700 border-indigo-100' 
               : 'bg-emerald-50 text-emerald-700 border-emerald-100'
           }`}>
             {userRole === 'manager' ? <Briefcase className="w-3 h-3" /> : <User className="w-3 h-3" />}
             <span className="uppercase tracking-wider">{userRole}</span>
           </div>

           {/* Status Indicators - Always Visible */}
           <div className="flex items-center">
              {!hasFiles ? (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-xs font-medium border border-amber-200">
                  No Data
                </span>
              ) : (
                <button 
                  onClick={() => setIsFileListOpen(true)}
                  className="flex items-center gap-1 px-3 py-1 rounded-full bg-green-50 text-green-700 text-xs font-medium border border-green-200 hover:bg-green-100 transition-colors"
                  title="View Database"
                >
                  <Database className="w-3 h-3" />
                  <span className="hidden sm:inline">{fileCount} Document{fileCount !== 1 ? 's' : ''} Active</span>
                  <span className="sm:hidden">{fileCount}</span>
                </button>
              )}
           </div>
        </div>
        
        {/* User Profile & Logout */}
        <div className="flex items-center gap-2 sm:gap-4">
          <div className="text-right hidden md:block">
            <p className="text-xs text-slate-400">Logged in as</p>
            <p className="text-sm font-medium text-slate-700 truncate max-w-[150px]">{currentUserEmail}</p>
          </div>
          <button 
            onClick={onLogout}
            className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
            title="Sign Out"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 scrollbar-thin relative z-0">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-slate-400 max-w-2xl mx-auto">
            <div className="bg-white p-6 rounded-2xl shadow-sm mb-6 border border-slate-100 text-center w-full">
              <div className="w-16 h-16 mx-auto mb-4 bg-indigo-50 rounded-full flex items-center justify-center">
                  <Bot className="w-8 h-8 text-indigo-600" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 mb-2">Metfold AI Assistant</h3>
              {userRole === 'manager' ? (
                <p className="text-sm">Use the sidebar to upload documents. Once uploaded, you can ask questions about them here.</p>
              ) : (
                <p className="text-sm">
                  {hasFiles 
                    ? "I'm connected to the company knowledge base. Ask me anything about the documents below." 
                    : "There are currently no documents loaded. Please ask a Manager to upload the relevant files."}
                </p>
              )}

              {/* Enhanced File Preview for Empty State */}
              {hasFiles && (
                <div className="mt-8 text-left animate-in slide-in-from-bottom-4 fade-in duration-500">
                  <div className="flex items-center gap-2 mb-3 justify-center">
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Trusted Knowledge Base Sources</h4>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[240px] overflow-y-auto pr-1 scrollbar-thin">
                    {files.map(file => (
                      <div key={file.id} className="group flex items-center gap-3 p-3 bg-slate-50 border border-slate-100 rounded-lg hover:border-indigo-200 hover:bg-white hover:shadow-sm transition-all">
                        <div className="p-2 bg-white rounded-md border border-slate-200 group-hover:border-indigo-100">
                           {getIcon(file.type, "w-5 h-5")}
                        </div>
                        <div className="min-w-0">
                           <p className="text-sm font-semibold text-slate-700 truncate">{file.name}</p>
                           <p className="text-[10px] text-slate-500 truncate flex items-center gap-1">
                              <User className="w-3 h-3" />
                              {file.owner === 'employee' ? 'Public' : file.owner}
                           </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div 
            key={msg.id} 
            className={`flex gap-4 max-w-3xl mx-auto ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role === 'model' && (
              <div className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center flex-shrink-0 shadow-sm mt-1">
                <Bot className="w-5 h-5 text-indigo-600" />
              </div>
            )}
            
            <div 
              className={`rounded-2xl px-6 py-4 shadow-sm text-sm leading-relaxed ${
                msg.role === 'user' 
                  ? 'bg-indigo-600 text-white rounded-br-none' 
                  : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none'
              }`}
            >
              {msg.role === 'model' ? (
                <div className="prose prose-sm prose-indigo max-w-none prose-p:my-1 prose-headings:my-2 prose-ul:my-1 prose-table:my-2 prose-td:px-2 prose-td:py-1 prose-th:px-2 prose-th:py-1">
                  <ReactMarkdown>{msg.text}</ReactMarkdown>
                </div>
              ) : (
                <p className="whitespace-pre-wrap">{msg.text}</p>
              )}
              {msg.isError && (
                 <div className="flex items-center gap-2 mt-2 text-red-200 font-medium">
                   <AlertCircle className="w-4 h-4" />
                   <span>Error generating response</span>
                 </div>
              )}
            </div>

            {msg.role === 'user' && (
              <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center flex-shrink-0 mt-1">
                <User className="w-5 h-5 text-slate-500" />
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white border-t border-slate-200 shrink-0 z-10">
        <div className="max-w-3xl mx-auto relative">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              !hasFiles 
                ? (userRole === 'manager' ? "Upload files to start..." : "Waiting for data...") 
                : "Ask about Metfold documents..."
            }
            className="w-full pl-4 pr-12 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white resize-none shadow-sm transition-all"
            rows={1}
            disabled={!hasFiles || isLoading}
            style={{ minHeight: '50px', maxHeight: '150px' }}
          />
          <button
            onClick={onSend}
            disabled={!input.trim() || !hasFiles || isLoading}
            className={`absolute right-2 top-2 p-2 rounded-lg transition-all ${
              input.trim() && hasFiles && !isLoading
                ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <div className="text-center mt-2">
           <p className="text-[10px] text-slate-400">Metfold AI Assistant can make mistakes. Check source documents.</p>
        </div>
      </div>

      {/* File List Drawer (Backend View) */}
      {isFileListOpen && (
        <div className="absolute inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <div 
            className="absolute inset-0 bg-black/20 backdrop-blur-sm transition-opacity" 
            onClick={() => setIsFileListOpen(false)}
          />
          
          {/* Drawer Panel */}
          <div className="relative w-80 bg-white shadow-2xl h-full flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-300">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                 <h3 className="font-semibold text-slate-800">Knowledge Base</h3>
                 <p className="text-xs text-slate-500">Live Backend Data</p>
              </div>
              <button 
                onClick={() => setIsFileListOpen(false)}
                className="p-1 rounded-full hover:bg-slate-200 text-slate-500 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
               {files.map(file => (
                 <div key={file.id} className="p-3 bg-white border border-slate-100 rounded-lg shadow-sm hover:border-indigo-100 transition-colors">
                    <div className="flex items-start gap-3">
                       <div className="mt-1">{getIcon(file.type)}</div>
                       <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-800 truncate" title={file.name}>{file.name}</p>
                          <p className="text-xs text-slate-400 mt-1">
                            {(file.size / 1024).toFixed(1)} KB • {file.type.split('/')[1] || 'File'}
                          </p>
                          <div className="mt-2 flex items-center gap-1.5 pt-2 border-t border-slate-50">
                             <User className="w-3 h-3 text-slate-400" />
                             <span className="text-[10px] text-slate-500 truncate w-full" title={file.owner}>
                               {file.owner === 'employee' ? 'Public' : file.owner}
                             </span>
                          </div>
                       </div>
                    </div>
                 </div>
               ))}

               {files.length === 0 && (
                 <div className="text-center py-10">
                    <Database className="w-10 h-10 text-slate-200 mx-auto mb-2" />
                    <p className="text-sm text-slate-400">Database is empty.</p>
                 </div>
               )}
            </div>
            
            {files.length > 0 && (
              <div className="p-4 border-t border-slate-100 bg-slate-50">
                 <div className="flex items-center gap-2 text-xs text-slate-500">
                    <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                    <span>System Online & Synced</span>
                 </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatInterface;
