import { useState, useRef, useEffect } from 'react';
import { useMessages, useSendMessage, useMarkAsRead } from '@/hooks/useMessages';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import MessageBubble from './MessageBubble';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Send, ArrowLeft, Phone, Video, MoreVertical } from 'lucide-react';
import { motion } from 'framer-motion';

interface ChatViewProps {
  conversationId: string;
  otherProfile?: any;
  conversationType?: string;
  conversationName?: string;
  onBack?: () => void;
}

const ChatView = ({ conversationId, otherProfile: initialProfile, conversationType, conversationName, onBack }: ChatViewProps) => {
  const [newMessage, setNewMessage] = useState('');
  const { user } = useAuth();
  const { data: messages, isLoading } = useMessages(conversationId);
  const sendMessage = useSendMessage();
  const markAsRead = useMarkAsRead();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Fetch the other user's profile if not provided
  const { data: fetchedProfile } = useQuery({
    queryKey: ['chat-other-profile', conversationId],
    queryFn: async () => {
      if (initialProfile) return initialProfile;
      // Get participants
      const { data: participants } = await supabase
        .from('conversation_participants')
        .select('user_id')
        .eq('conversation_id', conversationId);
      
      const otherUserId = participants?.find(p => p.user_id !== user?.id)?.user_id;
      if (!otherUserId) return null;

      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', otherUserId)
        .single();
      return data;
    },
    enabled: !!conversationId && !!user && !initialProfile,
  });

  const otherProfile = initialProfile || fetchedProfile;

  const name = conversationType === 'direct'
    ? otherProfile?.display_name || 'Loading...'
    : conversationName || 'Group';
  const initials = name.slice(0, 2).toUpperCase();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (conversationId) {
      markAsRead.mutate(conversationId);
    }
  }, [conversationId, messages?.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    
    const content = newMessage;
    setNewMessage('');
    await sendMessage.mutateAsync({ conversationId, content });
  };

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 border-b bg-card">
        {onBack && (
          <Button variant="ghost" size="icon" onClick={onBack} className="md:hidden">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        )}
        <Avatar className="w-10 h-10">
          <AvatarImage src={otherProfile?.avatar_url} />
          <AvatarFallback className="bg-primary/20 text-primary text-sm font-semibold">
            {initials}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-foreground truncate">{name}</h3>
          <p className="text-xs text-muted-foreground">
            {otherProfile?.is_online ? '🟢 Online' : 'Offline'}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="text-muted-foreground">
            <Phone className="w-5 h-5" />
          </Button>
          <Button variant="ghost" size="icon" className="text-muted-foreground">
            <Video className="w-5 h-5" />
          </Button>
          <Button variant="ghost" size="icon" className="text-muted-foreground">
            <MoreVertical className="w-5 h-5" />
          </Button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 scrollbar-hide">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
          </div>
        ) : messages?.length === 0 ? (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <div className="text-center">
              <p className="text-lg font-medium">Start the conversation</p>
              <p className="text-sm mt-1">Messages disappear after 24 hours 🔒</p>
            </div>
          </div>
        ) : (
          messages?.map((msg: any) => (
            <MessageBubble key={msg.id} message={msg} />
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <motion.form
        onSubmit={handleSend}
        className="flex items-center gap-2 p-4 border-t bg-card"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
      >
        <Input
          value={newMessage}
          onChange={e => setNewMessage(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 h-12 rounded-full bg-muted border-0"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!newMessage.trim() || sendMessage.isPending}
          className="h-12 w-12 rounded-full shrink-0"
        >
          <Send className="w-5 h-5" />
        </Button>
      </motion.form>
    </div>
  );
};

export default ChatView;
