import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useCreateConversation } from '@/hooks/useConversations';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';

interface UserSearchProps {
  onConversationCreated: (id: string) => void;
  onClose: () => void;
}

const UserSearch = ({ onConversationCreated, onClose }: UserSearchProps) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const { user } = useAuth();
  const createConversation = useCreateConversation();

  const handleSearch = async (q: string) => {
    setQuery(q);
    if (q.length < 2) { setResults([]); return; }

    setSearching(true);
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .neq('user_id', user?.id || '')
      .ilike('display_name', `%${q}%`)
      .limit(10);
    setResults(data || []);
    setSearching(false);
  };

  const startChat = async (otherUserId: string) => {
    try {
      const conv = await createConversation.mutateAsync({ otherUserId });
      onConversationCreated(conv.id);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="absolute inset-0 bg-background z-10 flex flex-col"
    >
      <div className="flex items-center gap-2 p-4 border-b">
        <Search className="w-5 h-5 text-muted-foreground shrink-0" />
        <Input
          autoFocus
          value={query}
          onChange={e => handleSearch(e.target.value)}
          placeholder="Search users by name..."
          className="border-0 shadow-none focus-visible:ring-0 h-10"
        />
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="w-5 h-5" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {searching && (
          <div className="flex items-center justify-center py-8">
            <div className="w-6 h-6 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
          </div>
        )}
        <AnimatePresence>
          {results.map((profile, i) => (
            <motion.button
              key={profile.id}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              onClick={() => startChat(profile.user_id)}
              className="w-full flex items-center gap-3 p-4 hover:bg-muted/50 transition-colors"
            >
              <Avatar>
                <AvatarFallback className="bg-primary/20 text-primary font-semibold">
                  {profile.display_name?.slice(0, 2).toUpperCase() || '??'}
                </AvatarFallback>
              </Avatar>
              <div className="text-left">
                <p className="font-medium text-foreground">{profile.display_name}</p>
                <p className="text-xs text-muted-foreground">{profile.bio || 'Hey there! I\'m using Ping Me'}</p>
              </div>
            </motion.button>
          ))}
        </AnimatePresence>
        {query.length >= 2 && !searching && results.length === 0 && (
          <p className="text-center text-muted-foreground py-8">No users found</p>
        )}
      </div>
    </motion.div>
  );
};

export default UserSearch;
