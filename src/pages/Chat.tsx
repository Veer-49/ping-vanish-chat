import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useConversations } from '@/hooks/useConversations';
import ChatList from '@/components/chat/ChatList';
import ChatView from '@/components/chat/ChatView';
import UserSearch from '@/components/chat/UserSearch';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useProfile } from '@/hooks/useProfile';
import { useTheme } from '@/contexts/ThemeContext';
import { MessageCircle, Search, Settings, Moon, Sun, LogOut, Plus, Download } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useInstallPrompt } from '@/pwa/useInstallPrompt';
import { requestNotificationPermission } from '@/pwa/registerSW';
import { subscribePush, attachPushSoundBridge } from '@/pwa/push';
import { useEffect } from 'react';
import { useMessageNotifications } from '@/hooks/useMessageNotifications';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';

const Chat = () => {
  const { signOut } = useAuth();
  const { data: profile, error: profileError } = useProfile();
  const { data: conversations, error: conversationsError } = useConversations();
  const { theme, toggleTheme } = useTheme();
  const [selectedConvId, setSelectedConvId] = useState<string | undefined>();
  const [showSearch, setShowSearch] = useState(false);
  const navigate = useNavigate();
  const { canInstall, installed, promptInstall, showIOSHint, dismissIOSHint, isIOS } = useInstallPrompt();

  // Foreground in-app notifications for new messages
  useMessageNotifications(selectedConvId);

  useEffect(() => {
    attachPushSoundBridge();
    (async () => {
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission === 'granted') {
        await subscribePush();
        return;
      }
      if (installed) {
        const perm = await requestNotificationPermission();
        if (perm === 'granted') await subscribePush();
      }
    })();
  }, [installed]);

  // Log errors for debugging
  if (profileError) {
    console.error('Profile error:', profileError);
  }
  if (conversationsError) {
    console.error('Conversations error:', conversationsError);
  }

  const selectedConv = conversations?.find(c => c.id === selectedConvId);
  const showChatView = !!selectedConvId;

  return (
    <div className="h-[100dvh] flex bg-background overflow-hidden">
      {/* Sidebar */}
      <motion.div
        initial={{ x: -20, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        className={`w-full md:w-[380px] md:min-w-[380px] border-r flex flex-col bg-card ${
          showChatView ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Sidebar Header */}
        <div className="p-4 border-b">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center overflow-hidden">
                <img src="/favicon.png" alt="Ping Me" className="w-7 h-7 object-contain" />
              </div>
              <h1 className="text-xl font-bold text-foreground">Ping Me</h1>
            </div>
            <div className="flex items-center gap-1">
              {canInstall && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={promptInstall}
                  className="text-muted-foreground"
                  title="Install app"
                  aria-label="Install app"
                >
                  <Download className="w-5 h-5" />
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={toggleTheme} className="text-muted-foreground">
                {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </Button>
              <Button variant="ghost" size="icon" onClick={() => navigate('/settings')} className="text-muted-foreground">
                <Settings className="w-5 h-5" />
              </Button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              className="flex-1 justify-start text-muted-foreground h-10 rounded-full"
              onClick={() => setShowSearch(true)}
            >
              <Search className="w-4 h-4 mr-2" />
              Search users...
            </Button>
            <Button size="icon" className="rounded-full h-10 w-10 shrink-0" onClick={() => setShowSearch(true)}>
              <Plus className="w-5 h-5" />
            </Button>
          </div>
        </div>

        {/* Chat List or Search */}
        <div className="flex-1 relative overflow-hidden">
          <AnimatePresence>
            {showSearch && (
              <UserSearch
                onConversationCreated={(id) => {
                  setSelectedConvId(id);
                  setShowSearch(false);
                }}
                onClose={() => setShowSearch(false)}
              />
            )}
          </AnimatePresence>
          <ChatList selectedId={selectedConvId} onSelect={setSelectedConvId} />
        </div>

        {/* Profile Footer */}
        <div className="p-3 border-t flex items-center gap-3">
          <Avatar className="w-9 h-9">
            <AvatarFallback className="bg-primary/20 text-primary text-xs font-semibold">
              {profile?.display_name?.slice(0, 2).toUpperCase() || '??'}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground truncate">{profile?.display_name}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={signOut} className="text-muted-foreground">
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </motion.div>

      {/* Chat View */}
      <div className={`flex-1 min-w-0 h-full ${showChatView ? 'flex' : 'hidden md:flex'}`}>
        {selectedConvId ? (
          <div className="flex-1 min-w-0 h-full">
            <ChatView
              conversationId={selectedConvId}
              otherProfile={selectedConv?.otherProfile}
              conversationType={selectedConv?.type}
              conversationName={selectedConv?.name || undefined}
              onBack={() => setSelectedConvId(undefined)}
            />
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center bg-muted/30">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center"
            >
              <div className="w-24 h-24 rounded-3xl bg-primary/10 flex items-center justify-center mx-auto mb-6 overflow-hidden">
                <img src="/favicon.png" alt="Ping Me" className="w-20 h-20 object-contain" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">Ping Me</h2>
              <p className="text-muted-foreground">Select a conversation or start a new chat</p>
              <p className="text-sm text-muted-foreground mt-1">Messages disappear after 24 hours 🔒</p>
            </motion.div>
          </div>
        )}
      </div>

      <Dialog open={showIOSHint} onOpenChange={(o) => !o && dismissIOSHint()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Install Ping Me</DialogTitle>
            <DialogDescription>
              {isIOS ? (
                <>
                  On iPhone/iPad: tap the <strong>Share</strong> button in Safari, then choose{' '}
                  <strong>Add to Home Screen</strong>.
                </>
              ) : (
                <>
                  Open your browser menu and choose <strong>Install app</strong> or{' '}
                  <strong>Add to Home Screen</strong>. On Mac/Windows, look for the install icon
                  in the address bar.
                </>
              )}
              <br />
              <br />
              Once installed, the app updates automatically whenever you publish new changes.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={dismissIOSHint}>Got it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Chat;
