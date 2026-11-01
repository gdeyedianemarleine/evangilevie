import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import { ConfirmProvider } from './components/ui';
import { App } from './App';
import { supabase } from './lib/supabase';
import { isAuthError, isMissingRelation } from './lib/postgrest';
import { initTheme } from './lib/hooks';
import './index.css';

initTheme();

/** Jeton refusé par l'API : tentative de rafraîchissement, sinon déconnexion (session expirée). */
let refreshing = false;
async function handleAuthFailure(err: unknown) {
  if (!isAuthError(err) || refreshing) return;
  refreshing = true;
  try {
    const { error } = await supabase.auth.refreshSession();
    if (error) await supabase.auth.signOut({ scope: 'local' });
  } finally {
    refreshing = false;
  }
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handleAuthFailure }),
  mutationCache: new MutationCache({ onError: handleAuthFailure }),
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => !isAuthError(err) && !isMissingRelation(err) && count < 2,
    },
    mutations: { retry: false },
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>
              <App />
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
