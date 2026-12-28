import { Recovery } from './components/AuthOptions';
import { useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { Ticker } from './components/Ticker';
import { Features } from './components/Features';
import { Organize } from './components/Organize';
import { ProductPreview } from './components/ProductPreview';
import { CTA as CallToAction } from './components/CTA';
import { Footer } from './components/Footer';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { DashboardPage } from './pages/DashboardPage';
import { authApi, AuthError, type AuthUser } from './lib/authApi';

function currentPath() {
  const path = globalThis.location.pathname;
  let end = path.length;
  while (end > 1 && path[end - 1] === '/') end--;
  return path.slice(0, end) || '/';
}

export function App() {
  const [path, setPath] = useState(currentPath);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionError, setSessionError] = useState(false);

  useEffect(() => {
    const onPopState = () => setPath(currentPath());
    globalThis.addEventListener('popstate', onPopState);
    return () => globalThis.removeEventListener('popstate', onPopState);
  }, []);

  function navigate(destination: string, replace = false) {
    if (replace || destination === '/dashboard') {
      globalThis.history.replaceState({}, '', destination);
    } else {
      globalThis.history.pushState({}, '', destination);
    }
    setPath(destination);
    globalThis.scrollTo({ top: 0, behavior: 'instant' });
  }

  useEffect(() => {
    if (path === '/reset') return;
    let controller: AbortController;
    async function checkSession() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const result = await authApi.me(signal);
        if (signal.aborted) return;
        setSessionError(false);
        setUser(result.user);
        if (path !== '/dashboard') navigate('/dashboard');
      } catch (error) {
        if (signal.aborted) return;
        const signedOut = error instanceof AuthError && error.status === 401;
        if (signedOut) setUser(null);
        setSessionError(!signedOut);
        if (signedOut && path === '/dashboard') navigate('/login', true);
      }
    }

    checkSession();
    globalThis.addEventListener('focus', checkSession);
    return () => {
      controller.abort();
      globalThis.removeEventListener('focus', checkSession);
    };
  }, [path]);

  function onLogout() {
    setUser(null);
    navigate('/login', true);
  }

  const openAuth = (mode: 'login' | 'signup') => navigate('/' + mode);

  if (path === '/dashboard') {
    if (user) return <DashboardPage key={user.id} user={user} onLogout={onLogout} />;
    return (
      <main className="grid min-h-screen place-items-center text-center">
        {sessionError ? (
          <div role="alert">
            <p>Couldn’t check your session.</p>
            <button className="mt-3 text-[#9B8FFF] underline" onClick={() => location.reload()}>
              Try again
            </button>
          </div>
        ) : <output>Checking your session…</output>}
      </main>
    );
  }
  if (path === '/forgot' || path === '/reset') return <Recovery reset={path === '/reset'} />;
  if (path === '/login') return <LoginPage onNavigate={navigate} />;
  if (path === '/signup') return <SignupPage onNavigate={navigate} />;

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-[#f5f4f0] flex flex-col font-sans selection:bg-[#7c6fff] selection:text-white relative">
      <Navbar onOpenAuth={openAuth} />
      <main className="flex-1 flex flex-col pt-[72px]">
        <Hero onOpenAuth={openAuth} />
        <Ticker />
        <Features />
        <Organize />
        <ProductPreview />
        <CallToAction onOpenAuth={openAuth} />
      </main>
      <Footer onOpenAuth={openAuth} />
    </div>
  );
}

export default App;
