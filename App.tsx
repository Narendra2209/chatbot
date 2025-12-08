import React, { useState, useEffect, useRef } from 'react';
import FileUploader from './components/FileUploader';
import ChatInterface from './components/ChatInterface';
import { ParsedFile, ChatMessage } from './types';
import { parseFile } from './services/fileProcessing';
import { createRagSession, sendMessageToGemini, generateEmbeddingsForFile } from './services/geminiService';
import { initDB, loadFilesFromStorage, saveFileToStorage, deleteFileFromStorage } from './services/storageService';
import { Chat } from '@google/genai';
import { X, ArrowLeft, CheckCircle, Loader2, Briefcase, User, PlayCircle } from 'lucide-react';

export type UserRole = 'manager' | 'employee';

const App: React.FC = () => {
  const [files, setFiles] = useState<ParsedFile[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  // Auth & Role state
  const [userRole, setUserRole] = useState<UserRole>('manager'); // Current active role
  const [loginRole, setLoginRole] = useState<UserRole>('manager'); // Selection in login modal
  
  const [showLoginModal, setShowLoginModal] = useState(true);
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  // Password Reset State
  const [isResetMode, setIsResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetStatus, setResetStatus] = useState<'idle' | 'sending' | 'success'>('idle');
  
  // Ref to hold the current chat session instance
  const chatSessionRef = useRef<Chat | null>(null);

  // Initialize chat session once
  useEffect(() => {
    if (!chatSessionRef.current) {
      chatSessionRef.current = createRagSession();
    }
  }, []);

  // Initialize DB and load files when currentUser changes
  useEffect(() => {
    const initializeStorage = async () => {
      if (!currentUser) {
        setFiles([]); // Clear files if logged out
        return;
      }

      try {
        await initDB();
        // Load ALL files regardless of user (Shared Knowledge Base)
        const storedFiles = await loadFilesFromStorage(currentUser);
        
        // Reset transient states
        const sanitizedFiles = storedFiles.map(f => ({
          ...f,
          isIndexing: false,
          isProcessing: false,
          indexingProgress: f.chunks && f.chunks.length > 0 ? 100 : 0
        }));

        setFiles(sanitizedFiles);

        // Resume indexing if needed
        const filesNeedingIndex = sanitizedFiles.filter(f => 
          !f.error && 
          f.content && 
          (!f.chunks || f.chunks.length === 0)
        );

        if (filesNeedingIndex.length > 0) {
          filesNeedingIndex.forEach(file => triggerIndexing(file));
        }
      } catch (e) {
        console.error("[App] Failed to load stored files:", e);
      }
    };

    initializeStorage();
  }, [currentUser]);

  const triggerIndexing = async (file: ParsedFile) => {
    setFiles(prev => prev.map(f => f.id === file.id ? { ...f, isIndexing: true, indexingProgress: 0 } : f));
    
    try {
      const onProgress = (progress: number) => {
        setFiles(prev => prev.map(f => f.id === file.id ? { ...f, indexingProgress: progress } : f));
      };

      const indexedFile = await generateEmbeddingsForFile(file, onProgress);
      setFiles(prev => prev.map(f => f.id === file.id ? indexedFile : f));
      await saveFileToStorage(indexedFile);
    } catch (e: any) {
      const errorFile = { ...file, isIndexing: false, error: e.message || "Indexing failed" };
      setFiles(prev => prev.map(f => f.id === file.id ? errorFile : f));
      await saveFileToStorage(errorFile);
    }
  };

  const handleFileUpload = async (uploadedFiles: File[]) => {
    if (!currentUser || userRole !== 'manager') return;

    setIsProcessing(true);
    const newFiles: ParsedFile[] = [];

    for (const file of uploadedFiles) {
      try {
        const content = await parseFile(file);
        newFiles.push({
          id: Math.random().toString(36).substr(2, 9),
          owner: currentUser,
          name: file.name,
          type: file.type,
          size: file.size,
          content: content,
          isProcessing: false,
          isIndexing: true,
          indexingProgress: 0
        });
      } catch (error: any) {
        newFiles.push({
          id: Math.random().toString(36).substr(2, 9),
          owner: currentUser,
          name: file.name,
          type: file.type,
          size: file.size,
          content: '',
          isProcessing: false,
          isIndexing: false,
          error: error.message || 'Parsing failed'
        });
      }
    }

    setFiles(prev => [...prev, ...newFiles]);
    setIsProcessing(false);

    for (const f of newFiles) {
       await saveFileToStorage(f);
    }

    const filesToEmbed = newFiles.filter(f => !f.error);
    for (const file of filesToEmbed) {
       await triggerIndexing(file);
    }
  };

  const handleRemoveFile = async (id: string) => {
    try {
      await deleteFileFromStorage(id);
      setFiles(prev => prev.filter(f => f.id !== id));
    } catch (e) {
      console.error("[App] Failed to delete file", e);
    }
  };

  const handleSendMessage = async () => {
    if (!input.trim() || !chatSessionRef.current) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: input,
      timestamp: new Date()
    };

    setChatMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const responseText = await sendMessageToGemini(chatSessionRef.current, userMsg.text, files);
      
      const botMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: responseText,
        timestamp: new Date()
      };
      setChatMessages(prev => [...prev, botMsg]);
    } catch (error: any) {
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: `Error: ${error.message || "An unexpected error occurred."}`,
        timestamp: new Date(),
        isError: true
      };
      setChatMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const authenticate = (e: React.FormEvent) => {
    e.preventDefault();
    
    // Employee Login Flow (No Password)
    if (loginRole === 'employee') {
      setCurrentUser('employee');
      setUserRole('employee');
      setShowLoginModal(false);
      setAuthError('');
      return;
    }

    // Manager Login Flow (Strict Credentials)
    if (loginRole === 'manager') {
      if (email === 'narendra@remote-teams.in' && password === 'Teams@2025') {
        setCurrentUser(email);
        setUserRole('manager');
        setShowLoginModal(false);
        setAuthError('');
      } else {
        setAuthError('Invalid credentials. Please contact administration.');
      }
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setFiles([]);
    setChatMessages([]);
    setShowLoginModal(true);
    setEmail('');
    setPassword('');
    setLoginRole('manager'); // Reset to default
  };

  const handleResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail) return;
    setResetStatus('sending');
    setTimeout(() => {
        setResetStatus('success');
    }, 2000);
  };

  return (
    <div className="flex h-screen bg-white relative">
      {/* Sidebar is ONLY for Managers */}
      {userRole === 'manager' && currentUser && (
        <FileUploader 
          files={files} 
          onUpload={handleFileUpload} 
          onRemove={handleRemoveFile}
          isProcessing={isProcessing}
          currentUserEmail={currentUser}
          onLogout={handleLogout}
        />
      )}

      {/* Main Chat Area */}
      <ChatInterface 
        messages={chatMessages}
        input={input}
        setInput={setInput}
        onSend={handleSendMessage}
        isLoading={isLoading}
        hasFiles={files.length > 0}
        userRole={userRole}
        fileCount={files.length}
        onLogout={handleLogout}
        currentUserEmail={userRole === 'employee' ? 'Employee (Guest)' : (currentUser || '')}
        files={files} // Pass files to ChatInterface so employees can see what's in the DB
      />

      {/* Login Modal */}
      {showLoginModal && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-white rounded-lg shadow-2xl w-full max-w-md p-6 animate-in fade-in zoom-in duration-200 relative">
             
            {/* Branding */}
             <div className="flex flex-col items-center mb-6 pt-2">
                 <h2 className="text-2xl font-bold text-slate-800 leading-none">METFOLD</h2>
                 <span className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-1">SHEET METAL</span>
             </div>

             <div className="text-center mb-6">
                <h3 className="text-lg font-medium text-slate-800">
                    {isResetMode ? 'Reset Password' : (loginRole === 'manager' ? 'Manager Login' : 'Employee Access')}
                </h3>
             </div>
            
            {/* Password Reset View */}
            {isResetMode ? (
                 resetStatus === 'success' ? (
                    <div className="text-center py-4">
                        <div className="mx-auto w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mb-4">
                            <CheckCircle className="w-6 h-6 text-green-600" />
                        </div>
                        <h3 className="text-lg font-semibold text-slate-800 mb-2">Check your email</h3>
                        <p className="text-sm text-slate-500 mb-6">
                            Sent instructions to <span className="font-medium text-slate-700">{resetEmail}</span>
                        </p>
                        <button
                            onClick={() => { setIsResetMode(false); setResetStatus('idle'); }}
                            className="w-full bg-slate-100 text-slate-700 py-2 rounded-md hover:bg-slate-200 font-medium transition-colors"
                        >
                            Back to Login
                        </button>
                    </div>
                ) : (
                    <form onSubmit={handleResetPassword} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
                            <input
                            type="email"
                            value={resetEmail}
                            onChange={(e) => setResetEmail(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            required
                            autoFocus
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={resetStatus === 'sending'}
                            className="w-full bg-indigo-600 text-white py-2 rounded-md hover:bg-indigo-700 font-medium transition-colors flex items-center justify-center gap-2"
                        >
                            {resetStatus === 'sending' && <Loader2 className="w-4 h-4 animate-spin" />}
                            {resetStatus === 'sending' ? 'Sending Link...' : 'Send Reset Link'}
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsResetMode(false)}
                            className="w-full flex items-center justify-center gap-2 text-sm text-slate-500 hover:text-slate-700 mt-2"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Back to Login
                        </button>
                    </form>
                )
            ) : (
                // Main Login/Entry Form
                <form onSubmit={authenticate} className="space-y-4">
                  {/* Role Selector */}
                  <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg mb-6">
                    <button
                      type="button"
                      onClick={() => { setLoginRole('manager'); setAuthError(''); }}
                      className={`flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-all ${
                        loginRole === 'manager'
                          ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      <Briefcase className="w-4 h-4" />
                      Manager
                    </button>
                    <button
                      type="button"
                      onClick={() => { setLoginRole('employee'); setAuthError(''); }}
                      className={`flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-all ${
                        loginRole === 'employee'
                          ? 'bg-white text-emerald-700 shadow-sm ring-1 ring-slate-200'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      <User className="w-4 h-4" />
                      Employee
                    </button>
                  </div>

                  {loginRole === 'manager' ? (
                    <>
                      <div>
                          <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
                          <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          placeholder="narendra@remote-teams.in"
                          autoFocus
                          required
                          />
                      </div>
                      <div>
                          <div className="flex justify-between items-center mb-1">
                              <label className="block text-sm font-medium text-slate-700">Password</label>
                          </div>
                          <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          placeholder="••••••••"
                          required
                          />
                          <div className="flex justify-end mt-1">
                              <button 
                                  type="button"
                                  onClick={() => { setIsResetMode(true); setResetEmail(email); }}
                                  className="text-xs text-indigo-600 hover:text-indigo-800"
                              >
                                  Forgot Password?
                              </button>
                          </div>
                      </div>
                    </>
                  ) : (
                    // Employee View - Just a message and a big button
                    <div className="text-center py-4 px-4 bg-emerald-50 rounded-lg border border-emerald-100 mb-2">
                       <p className="text-emerald-800 text-sm font-medium mb-1">
                         Public Access Mode
                       </p>
                       <p className="text-emerald-600 text-xs leading-relaxed">
                         You can access all company documents uploaded by managers on this device without a password.
                       </p>
                    </div>
                  )}
                  
                  {authError && (
                      <div className="p-3 bg-red-50 text-red-600 text-sm rounded-md border border-red-100">
                      {authError}
                      </div>
                  )}

                  <button
                      type="submit"
                      className={`w-full py-2 rounded-md font-medium transition-colors flex items-center justify-center gap-2 ${
                        loginRole === 'manager' 
                          ? 'bg-indigo-600 text-white hover:bg-indigo-700' 
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                  >
                      {loginRole === 'manager' ? (
                        'Secure Login'
                      ) : (
                        <>
                          Start Chatting
                          <PlayCircle className="w-4 h-4" />
                        </>
                      )}
                  </button>
                </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default App;