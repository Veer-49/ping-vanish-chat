import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { ensurePushSubscription, listenForServiceWorkerMessages } from '@/utils/notifications';

const PushSubscriptionManager = () => {
  const { user } = useAuth();

  useEffect(() => listenForServiceWorkerMessages(), []);

  useEffect(() => {
    if (!user || typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    ensurePushSubscription(user.id).catch((error) => {
      console.warn('Unable to refresh push subscription', error);
    });
  }, [user]);

  return null;
};

export default PushSubscriptionManager;
