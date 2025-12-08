import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';

// Helper to set worker for PDF.js - attempting to use CDN to avoid build setup complexity in this environment
// In a real prod environment, you'd bundle the worker.
const setPdfWorker = () => {
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
  }
};

export const parseFile = async (file: File): Promise<string> => {
  const fileType = file.type;
  console.group(`[FileProcessing] Starting parse: ${file.name}`);
  console.log(`Type: ${fileType}, Size: ${file.size} bytes`);

  try {
    let result = '';
    if (fileType === 'application/pdf') {
      setPdfWorker();
      result = await parsePDF(file);
    } 
    else if (
      fileType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || 
      fileType === 'application/vnd.ms-excel' ||
      fileType === 'text/csv'
    ) {
      result = await parseExcelOrCSV(file);
    } 
    else if (fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      result = await parseDocx(file);
    } 
    else if (fileType === 'application/json' || fileType === 'text/plain') {
      result = await parseText(file);
    } 
    else {
      console.warn(`[FileProcessing] Unknown mime type: ${fileType}, falling back to text parser.`);
      result = await parseText(file);
    }

    console.log(`[FileProcessing] Successfully parsed ${result.length} characters.`);
    console.groupEnd();
    return result;
  } catch (error: any) {
    console.error(`[FileProcessing] Error parsing ${file.name}:`, error);
    console.groupEnd();
    throw new Error(`Failed to parse ${file.name}: ${error.message || 'Unknown error'}`);
  }
};

const parseText = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result as string || '');
    reader.onerror = (e) => {
      console.error("[FileProcessing] Text FileReader error:", e);
      reject(new Error('File read failed'));
    };
    reader.readAsText(file);
  });
};

const parseDocx = async (file: File): Promise<string> => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    if (result.messages.length > 0) {
      console.warn("[FileProcessing] Mammoth warnings:", result.messages);
    }
    return result.value;
  } catch (e) {
    console.error("[FileProcessing] DOCX parse error:", e);
    throw new Error('DOCX extraction failed. File might be corrupted.');
  }
};

const parseExcelOrCSV = async (file: File): Promise<string> => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });
    
    let fullText = '';
    
    workbook.SheetNames.forEach(sheetName => {
      const worksheet = workbook.Sheets[sheetName];
      // Convert to CSV for a structured text representation
      const csv = XLSX.utils.sheet_to_csv(worksheet);
      if (csv.trim().length > 0) {
        fullText += `\n--- Sheet: ${sheetName} ---\n${csv}`;
      }
    });

    if (!fullText.trim()) throw new Error('Spreadsheet appears empty');
    return fullText;
  } catch (e: any) {
    console.error("[FileProcessing] Excel/CSV parse error:", e);
    throw new Error(`Spreadsheet parsing failed: ${e.message}`);
  }
};

const parsePDF = async (file: File): Promise<string> => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    
    let fullText = '';
    console.log(`[FileProcessing] PDF has ${pdf.numPages} pages.`);
    
    for (let i = 1; i <= pdf.numPages; i++) {
      try {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map((item: any) => item.str).join(' ');
        fullText += `\n--- Page ${i} ---\n${pageText}`;
      } catch (pageError) {
        console.error(`[FileProcessing] Failed to read page ${i} of PDF`, pageError);
        fullText += `\n--- Page ${i} (Error reading page) ---\n`;
      }
    }
    
    if (!fullText.trim()) throw new Error('PDF contained no readable text (it might be scanned images).');
    return fullText;
  } catch (e: any) {
    console.error("[FileProcessing] PDF global parse error:", e);
    throw new Error(`PDF parsing failed: ${e.message}`);
  }
};