import { useConversations } from '@/hooks/useConversations';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { formatDistanceToNow } from 'date-fns';
import { motion } from 'framer-motion';
import { Image as ImageIcon, Film, Mic, FileText, Music } from 'lucide-react';

interface ChatListProps {
  selectedId?: string;
  onSelect: (id: string) => void;
}

const renderPreview = (msg: any) => {
  if (!msg) return <span>No messages yet</span>;
  const type = msg.message_type;
  if (!type || type === 'text') return <span className="truncate">{msg.content}</span>;
  let caption = '';
  try {
    const parsed = JSON.parse(msg.content || '{}');
    caption = parsed.caption || '';
  } catch {}
  const map: Record<string, { icon: any; label: string }> = {
    image: { icon: ImageIcon, label: 'Photo' },
    video: { icon: Film, label: 'Video' },
    voice: { icon: Mic, label: 'Voice message' },
    audio: { icon: Music, label: 'Audio' },
    document: { icon: FileText, label: 'Document' },
    file: { icon: FileText, label: 'File' },
  };
  const entry = map[type] || { icon: FileText, label: 'Attachment' };
  const Icon = entry.icon;
  return (
    <span className="flex items-center gap-1 truncate">
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span className="truncate">{caption || entry.label}</span>
    </span>
  );
};

const ChatList = ({ selectedId, onSelect }: ChatListProps) => {
  const { data: conversations, isLoading } = useConversations();

  if (isLoading) {
    return (
      <div className="space-y-3 p-4">
        {[1, 2, 3].map(i => (
          <div key={i} className="flex items-center gap-3 animate-pulse">
            <div className="w-12 h-12 rounded-full bg-muted" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-muted rounded w-2/3" />
              <div className="h-3 bg-muted rounded w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!conversations?.length) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-muted-foreground px-6 text-center">
        <p className="text-lg font-medium">No conversations yet</p>
        <p className="text-sm mt-1">Search for users to start chatting</p>
      </div>
    );
  }

  return (
    <div className="overflow-y-auto scrollbar-hide">
      {conversations.map((conv, i) => {
        const name = conv.type === 'direct'
          ? conv.otherProfile?.display_name || 'Unknown'
          : conv.name || 'Group';
        const initials = name.slice(0, 2).toUpperCase();
        const lastMsg = conv.lastMessage;
        const isSelected = selectedId === conv.id;

        return (
          <motion.button
            key={conv.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            onClick={() => onSelect(conv.id)}
            className={`w-full flex items-center gap-3 p-4 transition-all hover:bg-muted/50 ${
              isSelected ? 'bg-primary/10 border-r-2 border-primary' : ''
            }`}
          >
            <Avatar className="w-12 h-12">
              <AvatarImage src={conv.otherProfile?.avatar_url || conv.avatar_url || undefined} />
              <AvatarFallback className="bg-primary/20 text-primary font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0 text-left">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground truncate">{name}</span>
                {lastMsg && (
                  <span className="text-xs text-muted-foreground whitespace-nowrap ml-2">
                    {formatDistanceToNow(new Date(lastMsg.created_at), { addSuffix: false })}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between mt-0.5">
                <div className="text-sm text-muted-foreground truncate flex-1 min-w-0">
                  {renderPreview(lastMsg)}
                </div>
                {conv.unreadCount > 0 && (
                  <Badge className="ml-2 h-5 min-w-[20px] px-1.5 text-xs bg-primary text-primary-foreground">
                    {conv.unreadCount}
                  </Badge>
                )}
              </div>
            </div>
          </motion.button>
        );
      })}
    </div>
  );
};

export default ChatList;
