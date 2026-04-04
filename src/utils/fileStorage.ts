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

export const getFileFromStorage = (fileId: string, isReceiver: boolean = false) => {
  console.log('getFileFromStorage called:', { fileId, isReceiver });
  
  try {
    const fileData = localStorage.getItem(fileId);
    if (!fileData) {
      console.log('File not found:', fileId);
      return null;
    }
    
    const parsed = JSON.parse(fileData);
    const now = Date.now();
    const expirationTime = 24 * 60 * 60 * 1000; // 24 hours
    
    console.log('File data:', { 
      name: parsed.name, 
      timestamp: parsed.timestamp,
      age: now - parsed.timestamp,
      expired: (now - parsed.timestamp) > expirationTime
    });
    
    // For both sender and receiver, check if file is expired
    if (parsed.timestamp && (now - parsed.timestamp) > expirationTime) {
      console.log('File expired:', fileId);
      localStorage.removeItem(fileId);
      return null;
    }
    
    // Calculate time remaining
    const timeRemaining = expirationTime - (now - parsed.timestamp);
    const hoursRemaining = Math.max(0, Math.floor(timeRemaining / (1000 * 60 * 60)));
    const minutesRemaining = Math.max(0, Math.floor((timeRemaining % (1000 * 60 * 60)) / (1000 * 60)));
    
    console.log('Time remaining:', { hoursRemaining, minutesRemaining });
    
    // Both sender and receiver get the same file data
    const result = {
      ...parsed,
      timeRemaining: {
        hours: hoursRemaining,
        minutes: minutesRemaining,
        total: timeRemaining
      }
    };
    
    console.log('Returning file data:', result.name);
    return result;
    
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
