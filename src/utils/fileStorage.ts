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
  try {
    const fileData = localStorage.getItem(fileId);
    if (!fileData) return null;
    
    const parsed = JSON.parse(fileData);
    const now = Date.now();
    const expirationTime = 24 * 60 * 60 * 1000; // 24 hours
    
    // If this is a receiver accessing the file, create a copy regardless of original expiration
    if (isReceiver) {
      // Check if receiver copy already exists
      if (parsed.receiverCopyCreated) {
        // Find the receiver copy
        const receiverFileId = `receiver_${fileId}`;
        const receiverFileData = localStorage.getItem(receiverFileId);
        if (receiverFileData) {
          const receiverParsed = JSON.parse(receiverFileData);
          
          // Check if receiver copy is expired
          if (receiverParsed.timestamp && (now - receiverParsed.timestamp) > expirationTime) {
            localStorage.removeItem(receiverFileId);
            console.log('Receiver copy expired:', receiverFileId);
            return null;
          }
          
          // Calculate time remaining for receiver copy
          const timeRemaining = expirationTime - (now - receiverParsed.timestamp);
          const hoursRemaining = Math.floor(timeRemaining / (1000 * 60 * 60));
          const minutesRemaining = Math.floor((timeRemaining % (1000 * 60 * 60)) / (1000 * 60));
          
          return {
            ...receiverParsed,
            timeRemaining: {
              hours: hoursRemaining,
              minutes: minutesRemaining,
              total: timeRemaining
            }
          };
        }
      }
      
      // Create receiver copy with fresh data from original (even if original is expired)
      const receiverFileId = `receiver_${fileId}`;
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
      
      // Mark that receiver copy has been created
      parsed.receiverCopyCreated = true;
      localStorage.setItem(fileId, JSON.stringify(parsed));
      
      console.log('Created receiver copy:', receiverFileId);
      
      // Calculate time remaining for new receiver copy
      const timeRemaining = expirationTime;
      const hoursRemaining = 24;
      const minutesRemaining = 0;
      
      return {
        ...receiverFileData,
        timeRemaining: {
          hours: hoursRemaining,
          minutes: minutesRemaining,
          total: timeRemaining
        }
      };
    }
    
    // For sender, check if file is expired
    if (parsed.timestamp && (now - parsed.timestamp) > expirationTime) {
      localStorage.removeItem(fileId);
      console.log('File expired on access:', fileId);
      return null;
    }
    
    // Calculate time remaining
    const timeRemaining = expirationTime - (now - parsed.timestamp);
    const hoursRemaining = Math.floor(timeRemaining / (1000 * 60 * 60));
    const minutesRemaining = Math.floor((timeRemaining % (1000 * 60 * 60)) / (1000 * 60));
    
    return {
      ...parsed,
      timeRemaining: {
        hours: hoursRemaining,
        minutes: minutesRemaining,
        total: timeRemaining
      }
    };
  } catch {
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
