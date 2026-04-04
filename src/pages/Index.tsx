import { useAuth } from '@/contexts/AuthContext';
import Auth from './Auth';
import Chat from './Chat';
import ErrorBoundary from '@/components/ErrorBoundary';

const Index = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-10 h-10 border-3 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return user ? (
    <ErrorBoundary>
      <Chat />
    </ErrorBoundary>
  ) : (
    <Auth />
  );
};

export default Index;
