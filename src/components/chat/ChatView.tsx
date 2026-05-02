import { useState, useRef, useEffect } from 'react';
import { useMessages, useSendMessage, useMarkAsRead } from '@/hooks/useMessages';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import MessageBubble from './MessageBubble';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Send, ArrowLeft, Phone, Video, MoreVertical, Paperclip, Image, Mic, X, Smile } from 'lucide-react';
import { motion } from 'framer-motion';
import { format, isToday, isYesterday } from 'date-fns';
import { storeFileInStorage } from '@/utils/fileStorage';

interface ChatViewProps {
  conversationId: string;
  otherProfile?: any;
  conversationType?: string;
  conversationName?: string;
  onBack?: () => void;
}

const ChatView = ({ conversationId, otherProfile: initialProfile, conversationType, conversationName, onBack }: ChatViewProps) => {
  const [newMessage, setNewMessage] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const { user } = useAuth();
  const { data: messages, isLoading } = useMessages(conversationId);
  const sendMessage = useSendMessage();
  const markAsRead = useMarkAsRead();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingIntervalRef = useRef<NodeJS.Timeout | null>(null);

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

  // Cleanup recording on unmount
  useEffect(() => {
    return () => {
      if (isRecording) {
        stopRecording();
      }
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
      }
    };
  }, [isRecording]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() && !selectedFile && !audioBlob) return;
    
    let content = newMessage;
    let messageType: 'text' | 'image' | 'video' | 'audio' | 'document' | 'voice' = 'text';

    if (selectedFile) {
      // Store file locally for sender and get file ID
      const fileId = await storeFileInStorage(selectedFile);

      // Get the file data to embed in message for receiver
      const reader = new FileReader();
      const fileBase64 = await new Promise<string>((resolve) => {
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(selectedFile);
      });

      // Send file data embedded in message for receiver
      if (selectedFile.type.startsWith('image/')) {
        messageType = 'image';
        content = JSON.stringify({
          fileId,
          fileData: fileBase64,
          name: selectedFile.name,
          size: selectedFile.size,
          type: selectedFile.type
        });
      } else if (selectedFile.type.startsWith('video/')) {
        messageType = 'video';
        content = JSON.stringify({
          fileId,
          fileData: fileBase64,
          name: selectedFile.name,
          size: selectedFile.size,
          type: selectedFile.type
        });
      } else if (selectedFile.type.startsWith('audio/')) {
        messageType = 'audio';
        content = JSON.stringify({
          fileId,
          fileData: fileBase64,
          name: selectedFile.name,
          size: selectedFile.size,
          type: selectedFile.type
        });
      } else {
        messageType = 'document';
        content = JSON.stringify({
          fileId,
          fileData: fileBase64,
          name: selectedFile.name,
          size: selectedFile.size,
          type: selectedFile.type
        });
      }
    } else if (audioBlob) {
      // Handle recorded audio for sender
      const audioFile = new File([audioBlob], `voice_${Date.now()}.webm`, { type: 'audio/webm' });
      const fileId = await storeFileInStorage(audioFile);
      
      // Get the audio data to embed in message for receiver
      const reader = new FileReader();
      const audioBase64 = await new Promise<string>((resolve) => {
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(audioBlob);
      });

      messageType = 'voice';
      content = JSON.stringify({
        fileId,
        fileData: audioBase64,
        name: audioFile.name,
        size: audioFile.size,
        type: audioFile.type
      });
      setAudioBlob(null);
    }

    setNewMessage('');
    setSelectedFile(null);
    setFilePreview(null);
    await sendMessage.mutateAsync({ conversationId, content, messageType });
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        setAudioBlob(blob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);

      // Start recording timer
      recordingIntervalRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (error) {
      console.error('Error accessing microphone:', error);
      alert('Could not access microphone. Please check your permissions.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
    }
  };

  const cancelRecording = () => {
    stopRecording();
    setAudioBlob(null);
    setRecordingTime(0);
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      
      // Create preview for images
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => setFilePreview(reader.result as string);
        reader.readAsDataURL(file);
      } else {
        setFilePreview(null);
      }
    }
  };

  const removeSelectedFile = () => {
    setSelectedFile(null);
    setFilePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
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
      <div className="flex-1 overflow-y-auto py-4 scrollbar-hide chat-wallpaper">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
          </div>
        ) : messages?.length === 0 ? (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <div className="text-center bg-card/80 backdrop-blur-sm rounded-2xl px-6 py-4 shadow-sm">
              <p className="text-base font-medium">Start the conversation</p>
              <p className="text-xs mt-1">Messages disappear after 24 hours 🔒</p>
            </div>
          </div>
        ) : (
          (() => {
            const items: JSX.Element[] = [];
            let lastDate = '';
            (messages as any[]).forEach((msg, idx) => {
              const created = new Date(msg.created_at);
              const dateKey = format(created, 'yyyy-MM-dd');
              if (dateKey !== lastDate) {
                lastDate = dateKey;
                const label = isToday(created)
                  ? 'Today'
                  : isYesterday(created)
                  ? 'Yesterday'
                  : format(created, 'MMMM d, yyyy');
                items.push(
                  <div key={`d-${dateKey}`} className="flex justify-center my-3">
                    <span className="text-[11px] font-medium px-3 py-1 rounded-md bg-card/90 text-muted-foreground shadow-sm">
                      {label}
                    </span>
                  </div>
                );
              }
              const prev = (messages as any[])[idx - 1];
              const next = (messages as any[])[idx + 1];
              const sameAsPrev = prev && prev.sender_id === msg.sender_id &&
                format(new Date(prev.created_at), 'yyyy-MM-dd') === dateKey;
              const sameAsNext = next && next.sender_id === msg.sender_id &&
                format(new Date(next.created_at), 'yyyy-MM-dd') === dateKey;
              items.push(
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  isGrouped={sameAsPrev}
                  isLastInGroup={!sameAsNext}
                />
              );
            });
            return items;
          })()
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <motion.form
        onSubmit={handleSend}
        className="flex flex-col p-4 border-t bg-card"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
      >
        {/* File Preview */}
        {selectedFile && (
          <div className="mb-3 p-3 bg-muted rounded-lg flex items-center gap-3">
            {filePreview ? (
              <img src={filePreview} alt="Preview" className="w-12 h-12 object-cover rounded" />
            ) : (
              <div className="w-12 h-12 bg-primary/10 rounded flex items-center justify-center">
                {selectedFile.type.startsWith('video/') ? <Video className="w-6 h-6 text-primary" /> :
                 selectedFile.type.startsWith('audio/') ? <Mic className="w-6 h-6 text-primary" /> :
                 <Paperclip className="w-6 h-6 text-primary" />}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{selectedFile.name}</p>
              <p className="text-xs text-muted-foreground">
                {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
              </p>
            </div>
            <Button type="button" variant="ghost" size="icon" onClick={removeSelectedFile}>
              <X className="w-4 h-4" />
            </Button>
          </div>
        )}

        {/* Audio Recording Preview */}
        {audioBlob && (
          <div className="mb-3 p-3 bg-muted rounded-lg flex items-center gap-3">
            <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
              <Mic className="w-6 h-6 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">Voice Message</p>
              <p className="text-xs text-muted-foreground">
                {Math.floor(recordingTime / 60)}:{(recordingTime % 60).toString().padStart(2, '0')}
              </p>
            </div>
            <Button type="button" variant="ghost" size="icon" onClick={() => setAudioBlob(null)}>
              <X className="w-4 h-4" />
            </Button>
          </div>
        )}

        {/* Recording Interface */}
        {isRecording && (
          <div className="mb-3 p-3 bg-red-50 dark:bg-red-900/20 rounded-lg flex items-center gap-3">
            <div className="w-12 h-12 bg-red-500 rounded-full flex items-center justify-center animate-pulse">
              <Mic className="w-6 h-6 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-red-600 dark:text-red-400">Recording...</p>
              <p className="text-xs text-red-500 dark:text-red-500">
                {Math.floor(recordingTime / 60)}:{(recordingTime % 60).toString().padStart(2, '0')}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={cancelRecording}>
              Cancel
            </Button>
            <Button type="button" variant="default" size="sm" onClick={stopRecording}>
              Stop
            </Button>
          </div>
        )}

        {/* Input Controls */}
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt"
            onChange={handleFileSelect}
            className="hidden"
          />
          
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => fileInputRef.current?.click()}
            className="text-muted-foreground"
          >
            <Paperclip className="w-5 h-5" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => {
              const input = document.createElement('input');
              input.type = 'file';
              input.accept = 'image/*';
              input.onchange = (e) => handleFileSelect(e as any);
              input.click();
            }}
            className="text-muted-foreground"
          >
            <Image className="w-5 h-5" />
          </Button>

          {/* Audio Recording Button */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={isRecording ? stopRecording : startRecording}
            className={`${isRecording ? 'text-red-500 animate-pulse' : 'text-muted-foreground'}`}
          >
            <Mic className="w-5 h-5" />
          </Button>

          <Input
            value={newMessage}
            onChange={e => setNewMessage(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 h-12 rounded-full bg-muted border-0"
          />
          
          <Button
            type="submit"
            size="icon"
            disabled={(!newMessage.trim() && !selectedFile && !audioBlob) || sendMessage.isPending}
            className="h-12 w-12 rounded-full shrink-0"
          >
            <Send className="w-5 h-5" />
          </Button>
        </div>
      </motion.form>
    </div>
  );
};

export default ChatView;
