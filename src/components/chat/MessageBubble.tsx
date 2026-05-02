import { useAuth } from '@/contexts/AuthContext';
import { format, differenceInSeconds } from 'date-fns';
import { Check, CheckCheck, Eye, Clock, Download, Play, Pause, Mic } from 'lucide-react';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { getFileFromStorage, markFileAsDownloaded } from '@/utils/fileStorage';

interface MessageBubbleProps {
  message: any;
  isGrouped?: boolean;
  isLastInGroup?: boolean;
}

const MessageBubble = ({ message, isGrouped = false, isLastInGroup = true }: MessageBubbleProps) => {
  const { user } = useAuth();
  const [isPlaying, setIsPlaying] = useState(false);
  const isMine = message.sender_id === user?.id;

  try {
    const expiresAt = message.expires_at ? new Date(message.expires_at) : null;
    const now = new Date();
    const secondsLeft = expiresAt ? differenceInSeconds(expiresAt, now) : 0;
    const hoursLeft = Math.max(0, Math.floor(secondsLeft / 3600));
    const minutesLeft = Math.max(0, Math.floor((secondsLeft % 3600) / 60));

  const renderMessageContent = () => {
    const isReceiver = !isMine; // Receiver is the person who didn't send the message
    
    try {
      console.log('=== MESSAGE DEBUG ===');
      console.log('Message ID:', message.id);
      console.log('Message Type:', message.message_type);
      console.log('Message Content:', message.content);
      console.log('Sender ID:', message.sender_id);
      console.log('Current User ID:', user?.id);
      console.log('Is Mine:', isMine);
      console.log('Is Receiver:', isReceiver);
      console.log('===================');
      
      switch (message.message_type) {
        case 'voice':
          // Handle voice messages (recorded audio) - same for both sender and receiver
          console.log('🎤 VOICE MESSAGE DEBUG');
          console.log('Looking for voice file:', message.content, 'isReceiver:', isReceiver);
          
          let fileData = null;
          
          // Try to get from localStorage first (for sender)
          if (message.content && message.content.startsWith('file_')) {
            fileData = getFileFromStorage(message.content, isReceiver);
          } 
          // Try to parse as embedded file data (for receiver)
          else if (message.content) {
            try {
              const parsed = JSON.parse(message.content);
              if (parsed.fileData && isReceiver) {
                console.log('📦 Found embedded file data for receiver');
                
                // Store the embedded file data in receiver's localStorage
                const receiverFileId = `received_${parsed.fileId}_${Date.now()}`;
                const receiverFileData = {
                  name: parsed.name,
                  size: parsed.size,
                  type: parsed.type,
                  data: parsed.fileData,
                  timestamp: Date.now(), // Fresh 24-hour timer for receiver
                  downloaded: false,
                  isReceiverCopy: true,
                  originalFileId: parsed.fileId
                };
                
                localStorage.setItem(receiverFileId, JSON.stringify(receiverFileData));
                console.log('✅ Stored embedded file data for receiver:', receiverFileId);
                
                // Calculate time remaining
                const expirationTime = 24 * 60 * 60 * 1000;
                const hoursRemaining = 24;
                const minutesRemaining = 0;
                
                fileData = {
                  ...receiverFileData,
                  timeRemaining: {
                    hours: hoursRemaining,
                    minutes: minutesRemaining,
                    total: expirationTime
                  }
                };
              }
            } catch (e) {
              console.log('❌ Failed to parse embedded file data:', e);
            }
          }
          
          console.log('getFileFromStorage returned:', fileData ? 'SUCCESS' : 'NULL');
          
          if (fileData && fileData.data) {
            console.log('✅ File data available - rendering audio player');
            return (
              <div className="mt-2 p-3 bg-primary/5 rounded-lg flex items-center gap-3">
                <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                  <Mic className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-medium text-foreground">Voice Message</p>
                    {!fileData.downloaded && fileData.timeRemaining && (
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
                        markFileAsDownloaded(fileData.isReceiverCopy ? fileData.originalFileId : message.content);
                      }}
                    >
                      <Download className="w-3 h-3 mr-1" />
                      Save to Device
                    </Button>
                  )}
                </div>
              </div>
            );
          } else {
            console.log('❌ File data is NULL or missing data - showing expired message');
          }
          return <p className="text-muted-foreground">Voice message expired</p>;
        
        default:
          return <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.content}</p>;
      }
    } catch (error) {
      console.error('💥 Error in renderMessageContent:', error);
      return <p className="text-sm text-muted-foreground">Error loading message</p>;
    }
  };

  const statusIcon = () => {
    try {
      switch (message.status) {
        case 'seen':
          return <Eye className="w-3.5 h-3.5 text-accent" />;
        case 'delivered':
          return <CheckCheck className="w-3.5 h-3.5 text-muted-foreground" />;
        default:
          return <Check className="w-3.5 h-3.5 text-muted-foreground" />;
      }
    } catch (error) {
      console.error('💥 Error in statusIcon:', error);
      return <Check className="w-3.5 h-3.5 text-muted-foreground" />;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.2 }}
      className={`flex ${isMine ? 'justify-end' : 'justify-start'} ${isGrouped ? 'mt-0.5' : 'mt-2'} px-2`}
    >
      <div
        className={`relative max-w-[65%] md:max-w-[55%] px-3 py-1.5 shadow-sm ${
          isMine
            ? 'bg-primary text-primary-foreground rounded-2xl ' +
              (isLastInGroup ? 'rounded-br-sm bubble-tail-right' : '')
            : 'bg-card text-foreground rounded-2xl ' +
              (isLastInGroup ? 'rounded-bl-sm bubble-tail-left' : '')
        }`}
      >
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">{renderMessageContent()}</div>
          <div className={`flex items-center gap-1 shrink-0 mb-0.5 ${isMine ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
            <span className="text-[10px] leading-none">
              {format(new Date(message.created_at), 'HH:mm')}
            </span>
            {isMine && statusIcon()}
          </div>
        </div>
        {expiresAt && secondsLeft > 0 && !message.is_saved && (
          <div className={`flex items-center gap-1 mt-0.5 ${isMine ? 'justify-end text-primary-foreground/60' : 'justify-start text-muted-foreground'}`}>
            <Clock className="w-2.5 h-2.5" />
            <span className="text-[10px]">{hoursLeft}h {minutesLeft}m</span>
          </div>
        )}
      </div>
    </motion.div>
  );
} catch (error) {
  console.error('💥 Error in MessageBubble component:', error);
  return (
    <div className="flex justify-start mb-2">
      <div className="max-w-[75%] rounded-2xl px-4 py-2.5 bg-muted text-foreground rounded-bl-md">
        <p className="text-sm text-muted-foreground">Error loading message</p>
      </div>
    </div>
  );
}
};

export default MessageBubble;
