import { useEffect, useState } from 'react';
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
import { getPushStatus, subscribePush, unsubscribePush } from '@/pwa/push';

const SettingsPage = () => {
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const { theme, toggleTheme } = useTheme();
  const { signOut } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [pushStatus, setPushStatus] = useState<'unsupported' | 'denied' | 'enabled' | 'disabled'>('disabled');
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    getPushStatus().then(setPushStatus);
  }, []);

  const handleSave = async () => {
    try {
      await updateProfile.mutateAsync({ display_name: displayName, bio });
      toast.success('Profile updated!');
    } catch {
      toast.error('Failed to update profile');
    }
  };

  const handlePushToggle = async (checked: boolean) => {
    setPushBusy(true);
    try {
      const ok = checked ? await subscribePush({ requestPermission: true }) : await unsubscribePush();
      const next = await getPushStatus();
      setPushStatus(next);
      if (!ok || next === 'denied') {
        toast.error('Notifications are blocked. Enable them in your browser/app settings.');
      } else {
        toast.success(checked ? 'Push notifications enabled' : 'Push notifications disabled');
      }
    } finally {
      setPushBusy(false);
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
            <CardContent>
              <div className="flex items-center justify-between">
                <span className="text-foreground">Push Notifications</span>
                <Switch
                  checked={pushStatus === 'enabled'}
                  disabled={pushBusy || pushStatus === 'unsupported' || pushStatus === 'denied'}
                  onCheckedChange={handlePushToggle}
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
