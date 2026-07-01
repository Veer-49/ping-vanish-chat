import { useState, useEffect } from 'react';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ArrowLeft, Moon, Sun, Shield, Bell, MessageCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import {
  disablePushSubscription,
  ensurePushSubscription,
  isIOS,
  isNotificationSupported,
  isStandalonePWA,
  requestNotificationPermission,
} from '@/utils/notifications';

const SettingsPage = () => {
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const { theme, toggleTheme } = useTheme();
  const { signOut, user } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (isNotificationSupported()) {
      setNotificationsEnabled(Notification.permission === 'granted');
    }
  }, []);

  const handleNotificationToggle = async (checked: boolean) => {
    if (!isNotificationSupported()) {
      toast.error('Notifications are not supported on this device');
      if (isIOS()) {
        toast.info('iOS 16.4+ is required for web notifications');
      }
      return;
    }

    setIsLoading(true);
    try {
      if (checked) {
        const permission = await requestNotificationPermission();
        if (permission === 'granted') {
          if (isIOS() && !isStandalonePWA()) {
            toast.info('On iPhone, open Ping Me from the Home Screen app icon to receive push notifications.');
          }
          if (user) {
            await ensurePushSubscription(user.id);
          }
          setNotificationsEnabled(true);
          toast.success('Notifications enabled for this device!');
        } else {
          setNotificationsEnabled(false);
          toast.error('Notification permission denied');
        }
      } else {
        await disablePushSubscription();
        setNotificationsEnabled(false);
        toast.info('Notifications disabled');
      }
    } catch (error) {
      console.error('Failed to toggle notifications:', error);
      toast.error('Failed to update notification settings');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      await updateProfile.mutateAsync({ display_name: displayName, bio });
      toast.success('Profile updated!');
    } catch {
      toast.error('Failed to update profile');
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-2xl mx-auto p-4">
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" size="icon" onClick={() => navigate('/')}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          {/* Profile */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <MessageCircle className="w-5 h-5 text-primary" /> Profile
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-4">
                <Avatar className="w-16 h-16">
                  <AvatarFallback className="bg-primary/20 text-primary text-lg font-bold">
                    {(displayName || profile?.display_name)?.slice(0, 2).toUpperCase() || '??'}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1">
                  <Input
                    value={displayName}
                    onChange={e => setDisplayName(e.target.value)}
                    placeholder="Display name"
                  />
                </div>
              </div>
              <Textarea
                value={bio}
                onChange={e => setBio(e.target.value)}
                placeholder="Tell something about yourself..."
                rows={3}
              />
              <Button onClick={handleSave} disabled={updateProfile.isPending}>
                Save Changes
              </Button>
            </CardContent>
          </Card>

          {/* Appearance */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                {theme === 'dark' ? <Moon className="w-5 h-5 text-primary" /> : <Sun className="w-5 h-5 text-primary" />}
                Appearance
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <span className="text-foreground">Dark Mode</span>
                <Switch checked={theme === 'dark'} onCheckedChange={toggleTheme} />
              </div>
            </CardContent>
          </Card>

          {/* Privacy */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Shield className="w-5 h-5 text-primary" /> Privacy & Security
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                🔒 All messages auto-delete after 24 hours. No permanent server storage.
              </p>
            </CardContent>
          </Card>

          {/* Notifications */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Bell className="w-5 h-5 text-primary" /> Notifications
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <span className="text-foreground">Push Notifications</span>
                  {!isNotificationSupported() && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {isIOS() ? 'iOS 16.4+ required for notifications' : 'Not supported on this device'}
                    </p>
                  )}
                </div>
                <Switch
                  checked={notificationsEnabled}
                  onCheckedChange={handleNotificationToggle}
                  disabled={!isNotificationSupported() || isLoading}
                />
              </div>
            </CardContent>
          </Card>

          <Button variant="destructive" className="w-full" onClick={signOut}>
            Sign Out
          </Button>
        </motion.div>
      </div>
    </div>
  );
};

export default SettingsPage;
