import { useAuth } from '@/contexts/AuthContext';
import { format, differenceInSeconds } from 'date-fns';
import { Check, CheckCheck, Eye, Clock, Download, Play, Pause, Mic } from 'lucide-react';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { getFileFromStorage, markFileAsDownloaded } from '@/utils/fileStorage';

interface MessageBubbleProps {
  message: any;
}

const MessageBubble = ({ message }: MessageBubbleProps) => {
  const { user } = useAuth();
  const [isPlaying, setIsPlaying] = useState(false);
  const isMine = message.sender_id === user?.id;

  const expiresAt = message.expires_at ? new Date(message.expires_at) : null;
  const now = new Date();
  const secondsLeft = expiresAt ? differenceInSeconds(expiresAt, now) : 0;
  const hoursLeft = Math.max(0, Math.floor(secondsLeft / 3600));
  const minutesLeft = Math.max(0, Math.floor((secondsLeft % 3600) / 60));

  const renderMessageContent = () => {
    const isReceiver = !isMine; // Receiver is the person who didn't send the message
    
    switch (message.message_type) {
      case 'image':
        // Retrieve image from localStorage using file ID
        if (message.content.startsWith('file_')) {
          const fileData = getFileFromStorage(message.content, isReceiver);
          if (fileData) {
            return (
              <div className="mt-2">
                <div className="flex items-center justify-between mb-1">
                  <p className="text-xs text-muted-foreground">{fileData.name}</p>
                  {!fileData.downloaded && (
                    <span className="text-xs text-orange-600 dark:text-orange-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {fileData.timeRemaining.hours}h {fileData.timeRemaining.minutes}m
                    </span>
                  )}
                </div>
                <img 
                  src={fileData.data} 
                  alt={fileData.name || "Image"} 
                  className="max-w-full rounded-lg cursor-pointer hover:opacity-90 transition-opacity"
                  onClick={() => window.open(fileData.data, '_blank')}
                />
                {!fileData.downloaded && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2 w-full"
                    onClick={() => {
                      const a = document.createElement('a');
                      a.href = fileData.data;
                      a.download = fileData.name;
                      a.click();
                      markFileAsDownloaded(fileData.isReceiverCopy ? fileData.originalFileId : message.content);
                    }}
                  >
                    <Download className="w-3 h-3 mr-1" />
                    Save to Device
                  </Button>
                )}
              </div>
            );
          }
          return <p className="text-muted-foreground">Image expired</p>;
        } else {
          // Fallback for old messages
          return (
            <div className="mt-2">
              <img 
                src={message.content} 
                alt="Image" 
                className="max-w-full rounded-lg cursor-pointer hover:opacity-90 transition-opacity"
                onClick={() => window.open(message.content, '_blank')}
              />
            </div>
          );
        }
      
      case 'video':
        // Retrieve video from localStorage using file ID
        if (message.content.startsWith('file_')) {
          const fileData = getFileFromStorage(message.content);
          if (fileData) {
            return (
              <div className="mt-2">
                <video 
                  src={fileData.data} 
                  controls 
                  className="max-w-full rounded-lg"
                  style={{ maxHeight: '200px' }}
                />
              </div>
            );
          }
          return <p className="text-muted-foreground">Video no longer available</p>;
        } else {
          // Fallback for old messages
          return (
            <div className="mt-2">
              <video 
                src={message.content} 
                controls 
                className="max-w-full rounded-lg"
                style={{ maxHeight: '200px' }}
              />
            </div>
          );
        }
      
      case 'audio':
        // Retrieve audio from localStorage using file ID
        if (message.content.startsWith('file_')) {
          const fileData = getFileFromStorage(message.content);
          if (fileData) {
            return (
              <div className="mt-2">
                <audio 
                  src={fileData.data} 
                  controls 
                  className="w-full"
                />
              </div>
            );
          }
          return <p className="text-muted-foreground">Audio no longer available</p>;
        } else {
          // Fallback for old messages
          return (
            <div className="mt-2">
              <audio 
                src={message.content} 
                controls 
                className="w-full"
              />
            </div>
          );
        }
      
      case 'voice':
        // Handle voice messages (recorded audio)
        if (message.content.startsWith('file_')) {
          console.log('Looking for voice file:', message.content, 'isReceiver:', isReceiver);
          const fileData = getFileFromStorage(message.content, isReceiver);
          console.log('Found file data:', fileData);
          if (fileData) {
            // For receiver copies, we need to find the actual receiver file ID
            // Since we create a new ID each time, we'll mark the original file ID as downloaded
            // and the system will handle it correctly
            const fileIdToMark = fileData.isReceiverCopy ? message.content : message.content;
            
            return (
              <div className="mt-2 p-3 bg-primary/5 rounded-lg flex items-center gap-3">
                <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                  <Mic className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-medium text-foreground">Voice Message</p>
                    {!fileData.downloaded && (
                      <span className="text-xs text-orange-600 dark:text-orange-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {fileData.timeRemaining.hours}h {fileData.timeRemaining.minutes}m
                      </span>
                    )}
                  </div>
                  <audio 
                    src={fileData.data} 
                    controls 
                    className="w-full mt-1"
                  />
                  {!fileData.downloaded && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-2 w-full"
                      onClick={() => {
                        const a = document.createElement('a');
                        a.href = fileData.data;
                        a.download = fileData.name;
                        a.click();
                        markFileAsDownloaded(fileIdToMark);
                      }}
                    >
                      <Download className="w-3 h-3 mr-1" />
                      Save to Device
                    </Button>
                  )}
                </div>
              </div>
            );
          }
          return <p className="text-muted-foreground">Voice message expired</p>;
        } else {
          // Fallback for old voice messages
          return (
            <div className="mt-2 p-3 bg-primary/5 rounded-lg flex items-center gap-3">
              <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                <Mic className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">Voice Message</p>
                <audio 
                  src={message.content} 
                  controls 
                  className="w-full mt-1"
                />
              </div>
            </div>
          );
        }
      
      case 'document':
        try {
          const doc = JSON.parse(message.content);
          if (doc.fileId) {
            // New format - retrieve from localStorage
            const fileData = getFileFromStorage(doc.fileId);
            if (fileData) {
              return (
                <div className="mt-2 p-3 bg-muted/50 rounded-lg flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary/10 rounded flex items-center justify-center">
                    <Download className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{fileData.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {(fileData.size / 1024 / 1024).toFixed(2)} MB
                    </p>
                    {!fileData.downloaded && (
                      <p className="text-xs text-orange-600 dark:text-orange-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {fileData.timeRemaining.hours}h {fileData.timeRemaining.minutes}m remaining
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const a = document.createElement('a');
                      a.href = fileData.data;
                      a.download = fileData.name;
                      a.click();
                      markFileAsDownloaded(doc.fileId);
                    }}
                  >
                    <Download className="w-3 h-3 mr-1" />
                    {fileData.downloaded ? 'Saved' : 'Save'}
                  </Button>
                </div>
              );
            }
            return <p className="text-muted-foreground">Document expired</p>;
          } else {
            // Old format - fallback
            return (
              <div className="mt-2 p-3 bg-muted/50 rounded-lg flex items-center gap-3">
                <div className="w-10 h-10 bg-primary/10 rounded flex items-center justify-center">
                  <Download className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{doc.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(doc.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const a = document.createElement('a');
                    a.href = doc.data;
                    a.download = doc.name;
                    a.click();
                  }}
                >
                  Download
                </Button>
              </div>
            );
          }
        } catch {
          return <p className="text-muted-foreground">Document unavailable</p>;
        }
      
      default:
        return <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.content}</p>;
    }
  };

  const statusIcon = () => {
    switch (message.status) {
      case 'seen':
        return <Eye className="w-3.5 h-3.5 text-accent" />;
      case 'delivered':
        return <CheckCheck className="w-3.5 h-3.5 text-muted-foreground" />;
      default:
        return <Check className="w-3.5 h-3.5 text-muted-foreground" />;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.2 }}
      className={`flex ${isMine ? 'justify-end' : 'justify-start'} mb-2`}
    >
      <div
        className={`max-w-[75%] rounded-2xl px-4 py-2.5 ${
          isMine
            ? 'bg-primary text-primary-foreground rounded-br-md'
            : 'bg-muted text-foreground rounded-bl-md'
        }`}
      >
        {renderMessageContent()}
        <div className={`flex items-center gap-1.5 mt-1 ${isMine ? 'justify-end' : 'justify-start'}`}>
          {expiresAt && secondsLeft > 0 && !message.is_saved && (
            <span className={`text-[10px] flex items-center gap-0.5 ${isMine ? 'text-primary-foreground/60' : 'text-muted-foreground'}`}>
              <Clock className="w-2.5 h-2.5" />
              {hoursLeft}h {minutesLeft}m
            </span>
          )}
          <span className={`text-[10px] ${isMine ? 'text-primary-foreground/60' : 'text-muted-foreground'}`}>
            {format(new Date(message.created_at), 'HH:mm')}
          </span>
          {isMine && statusIcon()}
        </div>
      </div>
    </motion.div>
  );
};

export default MessageBubble;
