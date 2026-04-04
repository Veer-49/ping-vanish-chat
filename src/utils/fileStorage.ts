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

// File transfer utilities for sharing files between users
export const transferFileToReceiver = async (fileId: string, messageContent: string): Promise<string> => {
  console.log('� Transferring file to receiver:', fileId);
  
  try {
    // In a real app, this would transfer the file data through the messaging system
    // For now, we'll store the file data directly in the message content
    // This is a temporary solution - in production, you'd use a proper file transfer service
    
    const senderFileData = localStorage.getItem(fileId);
    if (!senderFileData) {
      console.log('❌ Sender file not found for transfer');
      return null;
    }
    
    const parsed = JSON.parse(senderFileData);
    
    // Create a receiver copy with the actual file data embedded
    const receiverFileId = `received_${fileId}_${Date.now()}`;
    const receiverFileData = {
      ...parsed,
      timestamp: Date.now(), // Fresh 24-hour timer for receiver
      downloaded: false,
      isReceiverCopy: true,
      originalFileId: fileId
    };
    
    localStorage.setItem(receiverFileId, JSON.stringify(receiverFileData));
    console.log('✅ File transferred to receiver:', receiverFileId);
    
    return receiverFileId;
  } catch (error) {
    console.error('💥 Error transferring file:', error);
    return null;
  }
};

export const getFileFromStorage = (fileId: string, isReceiver: boolean = false) => {
  console.log('🔍 getFileFromStorage called:', { fileId, isReceiver });
  
  try {
    let fileData = localStorage.getItem(fileId);
    
    // If receiver and file not found, try to find a transferred copy
    if (isReceiver && !fileData) {
      console.log('� Looking for transferred file copy...');
      const allKeys = Object.keys(localStorage);
      const transferredKeys = allKeys.filter(key => key.includes(`received_${fileId}`));
      
      if (transferredKeys.length > 0) {
        fileData = localStorage.getItem(transferredKeys[0]);
        console.log('✅ Found transferred file copy:', transferredKeys[0]);
      }
    }
    
    if (!fileData) {
      console.log('❌ File not found in localStorage:', fileId);
      
      // If this is a receiver and file doesn't exist, we need to transfer it
      if (isReceiver) {
        console.log('🔄 Receiver needs file transfer - initiating transfer...');
        
        // For now, we'll show a message that the file is being transferred
        // In a real implementation, you'd trigger the file transfer here
        return {
          name: 'Voice Message',
          size: 0,
          type: 'audio/webm',
          data: null,
          timestamp: Date.now(),
          downloaded: false,
          needsTransfer: true,
          originalFileId: fileId,
          timeRemaining: {
            hours: 24,
            minutes: 0,
            total: 24 * 60 * 60 * 1000
          }
        };
      }
      
      // Debug: Show all localStorage keys
      const allKeys = Object.keys(localStorage);
      const fileKeys = allKeys.filter(key => key.startsWith('file_') || key.startsWith('received_'));
      console.log('📋 All file keys in localStorage:', fileKeys);
      
      return null;
    }
    
    console.log('✅ Found file data in localStorage');
    
    const parsed = JSON.parse(fileData);
    const now = Date.now();
    const expirationTime = 24 * 60 * 60 * 1000; // 24 hours
    
    console.log('📊 File data analysis:', { 
      name: parsed.name, 
      timestamp: parsed.timestamp,
      age: now - parsed.timestamp,
      ageInHours: (now - parsed.timestamp) / (1000 * 60 * 60),
      expired: (now - parsed.timestamp) > expirationTime,
      expirationTime: expirationTime / (1000 * 60 * 60) + ' hours'
    });
    
    // For both sender and receiver, check if file is expired
    if (parsed.timestamp && (now - parsed.timestamp) > expirationTime) {
      console.log('⏰ File expired - removing from localStorage:', fileId);
      localStorage.removeItem(fileId);
      return null;
    }
    
    // Calculate time remaining
    const timeRemaining = expirationTime - (now - parsed.timestamp);
    const hoursRemaining = Math.max(0, Math.floor(timeRemaining / (1000 * 60 * 60)));
    const minutesRemaining = Math.max(0, Math.floor((timeRemaining % (1000 * 60 * 60)) / (1000 * 60)));
    
    console.log('⏱️ Time remaining:', { hoursRemaining, minutesRemaining });
    
    // Both sender and receiver get the same file data
    const result = {
      ...parsed,
      timeRemaining: {
        hours: hoursRemaining,
        minutes: minutesRemaining,
        total: timeRemaining
      }
    };
    
    console.log('🎵 Returning audio file data:', { 
      name: result.name, 
      hasData: !!result.data,
      dataLength: result.data ? result.data.length : 0,
      dataType: result.data ? typeof result.data : 'undefined'
    });
    
    return result;
    
  } catch (error) {
    console.error('💥 Error in getFileFromStorage:', error);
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
