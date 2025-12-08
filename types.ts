
export interface TextChunk {
  id: string;
  text: string;
  source: string;
  embedding?: number[];
}

export interface ParsedFile {
  id: string;
  owner: string; // Email of the user who uploaded this file
  name: string;
  type: string;
  content: string;
  size: number;
  isProcessing: boolean;
  isIndexing?: boolean; // New state for RAG processing
  indexingProgress?: number; // 0-100 percentage
  chunks?: TextChunk[]; // Store chunks and embeddings
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
  isError?: boolean;
}

export type FileType = 'application/pdf' | 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' | 'text/csv' | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' | 'application/json' | 'text/plain';
