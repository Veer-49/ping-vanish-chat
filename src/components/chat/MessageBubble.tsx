import { useAuth } from '@/contexts/AuthContext';
import { format, differenceInSeconds } from 'date-fns';
import { Check, CheckCheck, Eye, Clock, Download, Mic, FileText, Film } from 'lucide-react';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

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
    try {
      const type = message.message_type;

      // Text
      if (type === 'text' || !type) {
        return <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.content}</p>;
      }

      // Parse media metadata stored as JSON
      let media: { url?: string; name?: string; size?: number; type?: string; caption?: string } = {};
      try {
        media = JSON.parse(message.content || '{}');
      } catch {
        // Legacy/invalid content — show as text
        return <p className="text-sm text-muted-foreground italic">[Unsupported message]</p>;
      }

      if (!media.url) {
        return <p className="text-sm text-muted-foreground italic">Attachment unavailable</p>;
      }

      const sizeLabel = media.size ? `${(media.size / 1024 / 1024).toFixed(2)} MB` : '';

      if (type === 'image') {
        return (
          <div className="-mx-1 -mt-1">
            <a href={media.url} target="_blank" rel="noopener noreferrer">
              <img
                src={media.url}
                alt={media.name || 'image'}
                className="rounded-lg max-w-[260px] max-h-[320px] object-cover"
              />
            </a>
            {media.caption && (
              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words mt-2 px-1">{media.caption}</p>
            )}
          </div>
        );
      }

      if (type === 'video') {
        return (
          <div className="-mx-1 -mt-1">
            <video src={media.url} controls className="rounded-lg max-w-[280px] max-h-[320px]" />
            {media.caption && (
              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words mt-2 px-1">{media.caption}</p>
            )}
          </div>
        );
      }

      if (type === 'audio' || type === 'voice') {
        return (
          <div className="flex items-center gap-3 min-w-[220px]">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${isMine ? 'bg-primary-foreground/20' : 'bg-primary/10'}`}>
              <Mic className={`w-5 h-5 ${isMine ? 'text-primary-foreground' : 'text-primary'}`} />
            </div>
            <audio src={media.url} controls className="w-full max-w-[220px]" />
          </div>
        );
      }

      // Document / other
      return (
        <a
          href={media.url}
          target="_blank"
          rel="noopener noreferrer"
          download={media.name}
          className={`flex items-center gap-3 min-w-[220px] p-2 rounded-lg ${isMine ? 'bg-primary-foreground/10 hover:bg-primary-foreground/15' : 'bg-muted hover:bg-muted/80'} transition-colors`}
        >
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${isMine ? 'bg-primary-foreground/20' : 'bg-primary/10'}`}>
            <FileText className={`w-5 h-5 ${isMine ? 'text-primary-foreground' : 'text-primary'}`} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{media.name || 'Document'}</p>
            <p className={`text-xs ${isMine ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>{sizeLabel}</p>
          </div>
          <Download className={`w-4 h-4 shrink-0 ${isMine ? 'text-primary-foreground/80' : 'text-muted-foreground'}`} />
        </a>
      );
    } catch (error) {
      console.error('Error in renderMessageContent:', error);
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
