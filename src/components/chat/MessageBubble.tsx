import { useAuth } from '@/contexts/AuthContext';
import { format, differenceInSeconds } from 'date-fns';
import { Check, CheckCheck, Eye, Clock } from 'lucide-react';
import { motion } from 'framer-motion';

interface MessageBubbleProps {
  message: any;
}

const MessageBubble = ({ message }: MessageBubbleProps) => {
  const { user } = useAuth();
  const isMine = message.sender_id === user?.id;

  const expiresAt = message.expires_at ? new Date(message.expires_at) : null;
  const now = new Date();
  const secondsLeft = expiresAt ? differenceInSeconds(expiresAt, now) : 0;
  const hoursLeft = Math.max(0, Math.floor(secondsLeft / 3600));
  const minutesLeft = Math.max(0, Math.floor((secondsLeft % 3600) / 60));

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
        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.content}</p>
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
