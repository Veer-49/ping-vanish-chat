// File storage utilities with 24-hour expiration

export const cleanupExpiredFiles = () => {
  const now = Date.now();
  const expirationTime = 24 * 60 * 60 * 1000; // 24 hours
  
  Object.keys(localStorage).forEach(key => {
    if (key.startsWith('file_') || key.startsWith('receiver_')) {
      try {
        const fileData = JSON.parse(localStorage.getItem(key) || '{}');
        if (fileData.timestamp && (now - fileData.timestamp) > expirationTime) {
          localStorage.removeItem(key);
          console.log('File expired and removed:', key);
        }
      } catch {
        // Remove invalid entries
        localStorage.removeItem(key);
      }
    }
  });
};

export const getFileFromStorage = (fileId: string, isReceiver: boolean = false, originalFileData?: any) => {
  console.log('getFileFromStorage called:', { fileId, isReceiver });
  
  try {
    const fileData = localStorage.getItem(fileId);
    if (!fileData) {
      console.log('Original file not found:', fileId);
      return null;
    }
    
    const parsed = JSON.parse(fileData);
    const now = Date.now();
    const expirationTime = 24 * 60 * 60 * 1000; // 24 hours
    
    console.log('Original file data:', { 
      name: parsed.name, 
      timestamp: parsed.timestamp, 
      isReceiverCopyCreated: parsed.receiverCopyCreated 
    });
    
    // If this is a receiver accessing the file, always create a fresh copy
    if (isReceiver) {
      console.log('Creating receiver copy...');
      
      // Always create a new receiver copy with current timestamp
      const receiverFileId = `receiver_${fileId}_${Date.now()}`;
      const receiverFileData = {
        name: parsed.name,
        size: parsed.size,
        type: parsed.type,
        data: parsed.data, // Copy the actual file data
        timestamp: Date.now(), // New 24-hour timer for receiver
        downloaded: false, // Reset download status for receiver
        isReceiverCopy: true,
        originalFileId: fileId
      };
      
      localStorage.setItem(receiverFileId, JSON.stringify(receiverFileData));
      console.log('Created receiver copy:', receiverFileId);
      
      // Calculate time remaining for new receiver copy (full 24 hours)
      const timeRemaining = expirationTime;
      const hoursRemaining = 24;
      const minutesRemaining = 0;
      
      const result = {
        ...receiverFileData,
        timeRemaining: {
          hours: hoursRemaining,
          minutes: minutesRemaining,
          total: timeRemaining
        }
      };
      
      console.log('Returning receiver file data:', result);
      return result;
    }
    
    // For sender, check if file is expired
    if (parsed.timestamp && (now - parsed.timestamp) > expirationTime) {
      console.log('Sender file expired:', fileId);
      localStorage.removeItem(fileId);
      return null;
    }
    
    // Calculate time remaining for sender
    const timeRemaining = expirationTime - (now - parsed.timestamp);
    const hoursRemaining = Math.floor(timeRemaining / (1000 * 60 * 60));
    const minutesRemaining = Math.floor((timeRemaining % (1000 * 60 * 60)) / (1000 * 60));
    
    console.log('Returning sender file data');
    return {
      ...parsed,
      timeRemaining: {
        hours: hoursRemaining,
        minutes: minutesRemaining,
        total: timeRemaining
      }
    };
  } catch (error) {
    console.error('Error in getFileFromStorage:', error);
    return null;
  }
};

export const storeFileInStorage = (file: File): Promise<string> => {
  return new Promise((resolve) => {
    const fileId = `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const reader = new FileReader();
    reader.onload = () => {
      const fileData = {
        name: file.name,
        size: file.size,
        type: file.type,
        data: reader.result,
        timestamp: Date.now(), // Used for 24-hour expiration
        downloaded: false // Track if user has downloaded the file
      };
      
      localStorage.setItem(fileId, JSON.stringify(fileData));
      resolve(fileId);
    };
    reader.readAsDataURL(file);
  });
};

export const markFileAsDownloaded = (fileId: string) => {
  try {
    const fileData = localStorage.getItem(fileId);
    if (fileData) {
      const parsed = JSON.parse(fileData);
      parsed.downloaded = true;
      parsed.downloadTimestamp = Date.now();
      localStorage.setItem(fileId, JSON.stringify(parsed));
    }
  } catch (error) {
    console.error('Error marking file as downloaded:', error);
  }
};

export const deleteFileFromStorage = (fileId: string) => {
  localStorage.removeItem(fileId);
};

export const getAllStoredFiles = () => {
  const files = [];
  const now = Date.now();
  const expirationTime = 24 * 60 * 60 * 1000; // 24 hours
  
  Object.keys(localStorage).forEach(key => {
    if (key.startsWith('file_')) {
      try {
        const fileData = JSON.parse(localStorage.getItem(key) || '{}');
        
        // Check if file is expired
        if (fileData.timestamp && (now - fileData.timestamp) > expirationTime) {
          localStorage.removeItem(key);
          return;
        }
        
        files.push({
          id: key,
          ...fileData,
          timeRemaining: expirationTime - (now - fileData.timestamp)
        });
      } catch {
        // Skip invalid entries
        localStorage.removeItem(key);
      }
    }
  });
  return files;
};

// Clean up expired files every minute
setInterval(cleanupExpiredFiles, 60 * 1000);

// Clean up expired files on app load
cleanupExpiredFiles();
