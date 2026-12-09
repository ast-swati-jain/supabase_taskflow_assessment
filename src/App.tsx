import { AuthForm } from './components/AuthForm';
import { Dashboard } from './components/Dashboard';
import { AuthProvider, useAuth } from './context/AuthContext';

function AppContent() {
  const { user, loading, isConfigured } = useAuth();

  if (!isConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="max-w-lg w-full rounded-2xl bg-white border border-amber-200 p-8 shadow-sm space-y-3">
          <h1 className="text-xl font-semibold text-slate-900">Supabase configuration required</h1>
          <p className="text-sm text-slate-600">
            Copy <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">.env.example</code>{' '}
            to <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">.env</code> and set your{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">VITE_SUPABASE_URL</code>{' '}
            and{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
              VITE_SUPABASE_ANON_KEY
            </code>{' '}
            values, then restart the dev server.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-sm text-slate-500">Loading session...</div>
      </div>
    );
  }

  return user ? <Dashboard /> : <AuthForm />;
}

export function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;

