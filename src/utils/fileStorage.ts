// File storage utilities for permanent device storage

export const cleanupExpiredFiles = () => {
  // No automatic cleanup - files are stored permanently
  // Only remove files that are corrupted or invalid
  Object.keys(localStorage).forEach(key => {
    if (key.startsWith('file_')) {
      try {
        JSON.parse(localStorage.getItem(key) || '{}');
      } catch {
        // Remove invalid entries only
        localStorage.removeItem(key);
      }
    }
  });
};

export const getFileFromStorage = (fileId: string) => {
  try {
    const fileData = localStorage.getItem(fileId);
    if (!fileData) return null;
    
    const parsed = JSON.parse(fileData);
    return parsed; // No expiration check - files are permanent
  } catch {
    return null;
  }
};

export const storeFileInStorage = (file: File): string => {
  const fileId = `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  const reader = new FileReader();
  reader.onload = () => {
    const fileData = {
      name: file.name,
      size: file.size,
      type: file.type,
      data: reader.result,
      timestamp: Date.now(), // Keep timestamp for reference, but not for expiration
      permanent: true // Mark as permanent storage
    };
    
    localStorage.setItem(fileId, JSON.stringify(fileData));
  };
  reader.readAsDataURL(file);
  
  return fileId;
};

export const deleteFileFromStorage = (fileId: string) => {
  localStorage.removeItem(fileId);
};

export const getAllStoredFiles = () => {
  const files = [];
  Object.keys(localStorage).forEach(key => {
    if (key.startsWith('file_')) {
      try {
        const fileData = JSON.parse(localStorage.getItem(key) || '{}');
        files.push({
          id: key,
          ...fileData
        });
      } catch {
        // Skip invalid entries
      }
    }
  });
  return files;
};

// Clean up only invalid entries on app load
cleanupExpiredFiles();
