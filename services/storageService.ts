import { ParsedFile } from '../types';

const DB_NAME = 'MetfoldKB';
const STORE_NAME = 'files';
const DB_VERSION = 1;

export const initDB = (): Promise<void> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = (event) => {
      console.error("[Storage] IndexedDB error:", event);
      reject("Error opening database");
    };

    request.onsuccess = (event) => {
      resolve();
    };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
  });
};

export const saveFileToStorage = (file: ParsedFile): Promise<void> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onsuccess = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const putRequest = store.put(file);

      putRequest.onsuccess = () => resolve();
      putRequest.onerror = (e) => {
        console.error("[Storage] Save error:", e);
        reject("Error saving file");
      };
    };
    request.onerror = () => reject("Error opening DB for save");
  });
};

export const loadFilesFromStorage = (currentOwner: string): Promise<ParsedFile[]> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onsuccess = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const getAllRequest = store.getAll();

      getAllRequest.onsuccess = () => {
        const rawFiles = getAllRequest.result as any[];

        // Sanitize data: Ensure every file has an owner field (fallback for older data)
        const allFiles = rawFiles.map(f => ({
          ...f,
          owner: f.owner || 'Unknown Manager'
        })) as ParsedFile[];

        // Return ALL files regardless of who is logged in.
        // This satisfies the requirement: "whatever file Manager 1 uploads must be displayed to Manager 2".
        // It treats the IndexedDB as a shared company database for this device.
        resolve(allFiles);
      };
      getAllRequest.onerror = (e) => {
        console.error("[Storage] Load error:", e);
        reject("Error loading files");
      };
    };
    request.onerror = () => {
      // Fallback if DB doesn't exist yet (first run)
      resolve([]);
    };
  });
};

export const deleteFileFromStorage = (id: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onsuccess = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const deleteRequest = store.delete(id);

      deleteRequest.onsuccess = () => resolve();
      deleteRequest.onerror = (e) => {
        console.error("[Storage] Delete error:", e);
        reject("Error deleting file");
      };
    };
  });
};