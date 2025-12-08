import { GoogleGenAI, Chat } from "@google/genai";
import { ParsedFile, TextChunk } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const GENERATION_MODEL = 'gemini-2.5-flash';
const EMBEDDING_MODEL = 'text-embedding-004';

// Optimization Configuration
const CHUNK_SIZE = 2000; // Increased chunk size for better context
const MAX_BATCH_SIZE = 5; // Batch size for embedding requests (Reduced for individual requests)
const MAX_CONTEXT_CHUNKS = 10; // Number of chunks to retrieve (10 * 2000 = ~20k chars context)

// --- Helper: Cosine Similarity ---
const cosineSimilarity = (vecA: number[], vecB: number[]): number => {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
};

// --- Helper: Robust Text Chunking ---
const chunkText = (text: string, source: string): TextChunk[] => {
  const chunks: TextChunk[] = [];
  
  // Normalize line breaks
  const cleanText = text.replace(/\r\n/g, "\n");
  
  let startIndex = 0;
  const textLength = cleanText.length;

  while (startIndex < textLength) {
    let endIndex = startIndex + CHUNK_SIZE;
    
    // If we are near the end, just take the rest
    if (endIndex >= textLength) {
      endIndex = textLength;
    } else {
      // Look for a natural break point to avoid cutting words in half
      // Priority: Double Newline > Newline > Period > Space
      const searchWindow = cleanText.substring(Math.max(startIndex, endIndex - 500), endIndex);
      
      const lastDoubleNewline = searchWindow.lastIndexOf("\n\n");
      const lastNewline = searchWindow.lastIndexOf("\n");
      const lastPeriod = searchWindow.lastIndexOf(". ");
      const lastSpace = searchWindow.lastIndexOf(" ");

      if (lastDoubleNewline !== -1) {
        endIndex = (endIndex - 500) + lastDoubleNewline + 2;
      } else if (lastNewline !== -1) {
        endIndex = (endIndex - 500) + lastNewline + 1;
      } else if (lastPeriod !== -1) {
        endIndex = (endIndex - 500) + lastPeriod + 1;
      } else if (lastSpace !== -1) {
        endIndex = (endIndex - 500) + lastSpace + 1;
      }
      // If no delimiter found, we default to the hard cut at CHUNK_SIZE
    }

    const chunkContent = cleanText.substring(startIndex, endIndex).trim();
    
    // Only add non-empty chunks
    if (chunkContent.length > 0) {
      chunks.push({
        id: Math.random().toString(36).substring(7),
        text: chunkContent,
        source
      });
    }

    startIndex = endIndex;
  }

  return chunks;
};

// --- Helper: Batch Embedding with Retry and Progress ---
const batchEmbedChunks = async (chunks: TextChunk[], onProgress?: (progress: number) => void): Promise<TextChunk[]> => {
  const embeddedChunks: TextChunk[] = [];
  const totalChunks = chunks.length;
  
  // Split into batches
  for (let i = 0; i < totalChunks; i += MAX_BATCH_SIZE) {
    const batch = chunks.slice(i, i + MAX_BATCH_SIZE);
    
    try {
      // Log batch stats for debugging
      const batchCharCount = batch.reduce((acc, c) => acc + c.text.length, 0);
      console.log(`[RAG] Embedding batch ${i / MAX_BATCH_SIZE + 1}: ${batch.length} chunks, ~${batchCharCount} chars`);

      // Retry logic for rate limits
      let attempts = 0;
      let batchEmbeddings: (number[] | undefined)[] | null = null;
      
      while (attempts < 3) {
        try {
          // Parallel requests since batchEmbedContents is not available in @google/genai
          const promises = batch.map(c => 
            ai.models.embedContent({
               model: EMBEDDING_MODEL,
               contents: c.text
            }).then(res => res.embeddings?.[0]?.values)
          );

          batchEmbeddings = await Promise.all(promises);
          break;
        } catch (e: any) {
          console.warn(`[RAG] Batch failed (attempt ${attempts + 1}):`, e.message);
          attempts++;
          // Exponential backoff: 1s, 2s, 4s
          await new Promise(r => setTimeout(r, 1000 * Math.pow(2, attempts)));
        }
      }

      if (batchEmbeddings) {
        // Map embeddings back to chunks
        batch.forEach((chunk, idx) => {
          const values = batchEmbeddings![idx];
          if (values) {
            embeddedChunks.push({
              ...chunk,
              embedding: values
            });
          } else {
             console.warn(`[RAG] Missing embedding for chunk in batch ${i}`);
             embeddedChunks.push(chunk); // Keep chunk without embedding (fallback)
          }
        });
      } else {
        console.error(`[RAG] Failed to embed batch starting at index ${i}`);
        // Push original chunks so we don't lose the text data, even if unsearchable
        embeddedChunks.push(...batch);
      }

      // Update progress
      if (onProgress) {
        const processedCount = Math.min(i + MAX_BATCH_SIZE, totalChunks);
        const progress = Math.round((processedCount / totalChunks) * 100);
        onProgress(progress);
      }

    } catch (error) {
      console.error("[RAG] Critical batch error:", error);
      embeddedChunks.push(...batch);
    }
  }
  
  return embeddedChunks;
};


// --- Main Service Functions ---

export const generateEmbeddingsForFile = async (file: ParsedFile, onProgress?: (progress: number) => void): Promise<ParsedFile> => {
  console.group(`[RAG] Indexing File: ${file.name}`);
  const startTime = Date.now();
  
  // 1. Chunk Text
  const chunks = chunkText(file.content, file.name);
  console.log(`Split ${file.size} bytes into ${chunks.length} chunks.`);
  
  // Initial progress
  if (onProgress) onProgress(0);

  // 2. Batch Embed
  const embeddedChunks = await batchEmbedChunks(chunks, onProgress);
  const successCount = embeddedChunks.filter(c => c.embedding).length;
  
  const duration = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`Indexing complete in ${duration}s. Success: ${successCount}/${chunks.length}`);
  console.groupEnd();

  return {
    ...file,
    chunks: embeddedChunks,
    isIndexing: false,
    indexingProgress: 100,
    error: successCount === 0 ? "Failed to generate AI embeddings." : undefined
  };
};

const retrieveContext = async (query: string, files: ParsedFile[]): Promise<string> => {
  // 1. Collect all valid chunks
  const validChunks = files.flatMap(f => f.chunks || []).filter(c => c.embedding);

  if (validChunks.length === 0) {
    console.warn("[RAG] No valid chunks with embeddings found.");
    return "";
  }

  try {
    // 2. Embed query
    console.log(`[RAG] Generating embedding for query: "${query.substring(0, 50)}..."`);
    const queryResponse = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: query
    });
    
    const queryEmbedding = queryResponse.embeddings?.[0]?.values;
    if (!queryEmbedding) {
       console.error("[RAG] Failed to generate query embedding.");
       return "";
    }

    // 3. Score chunks
    const scoredChunks = validChunks.map(chunk => ({
      chunk,
      score: cosineSimilarity(queryEmbedding, chunk.embedding!)
    }));

    // 4. Sort and select top K
    // Filter for positive correlation to remove noise
    const topChunks = scoredChunks
        .filter(c => c.score > 0.1) 
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_CONTEXT_CHUNKS);
    
    console.log(`[RAG] Found ${topChunks.length} relevant chunks. Top score: ${topChunks[0]?.score?.toFixed(4) || 'N/A'}`);
    
    if (topChunks.length === 0) return "";

    // 5. Format context
    return "Relevant Context:\n" + topChunks.map((item, index) => 
      `[Source: ${item.chunk.source}]\n${item.chunk.text}`
    ).join("\n\n---\n\n");

  } catch (e) {
    console.error("[RAG] Context retrieval error:", e);
    return "";
  }
};

export const createRagSession = (): Chat => {
  const systemInstruction = `You are DocuMind, the Metfold Sheet Metal AI assistant.
  
INSTRUCTIONS:
1. You answer questions using ONLY the provided "Relevant Context".
2. The context contains excerpts from uploaded files (Excel, PDF, Docs).
3. If the answer is in the context, provide it clearly.
4. If the context is empty or doesn't contain the answer, say "I couldn't find this information in the uploaded documents."
5. Be concise and professional.
6. Format lists and tables nicely using Markdown.`;

  return ai.chats.create({
    model: GENERATION_MODEL,
    config: {
      systemInstruction,
      temperature: 0.1, // Lower temperature for more factual answers
    },
  });
};

export const sendMessageToGemini = async (chat: Chat, message: string, files: ParsedFile[]): Promise<string> => {
  try {
    // 1. Retrieve relevant context
    const context = await retrieveContext(message, files);

    // 2. Construct Prompt (Stateless)
    // We do NOT rely on chat history for the context to avoid token bloat.
    // We send a fresh "Context + Question" block each time.
    const prompt = `
${context}

User Question: ${message}
`;
    
    // Debug logging for prompt size
    console.log(`[Gemini] Sending message. Prompt length: ~${prompt.length} chars. Context length: ~${context.length} chars.`);

    const result = await chat.sendMessage({ message: prompt });
    return result.text || "No response generated.";
  } catch (error: any) {
    console.error("[Gemini] API Error during sendMessage:", error);
    // Provide a more descriptive error if possible
    if (error.message && error.message.includes('400')) {
       console.error("[Gemini] Potential Token Limit or Bad Request.");
    }
    throw error;
  }
};