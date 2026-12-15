import { type FormEvent, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthPage() {
  const auth = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (auth.user) {
    const destination = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
    return <Navigate to={destination || '/library'} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      if (mode === 'login') {
        await auth.signIn(email, password);
      } else if (mode === 'register') {
        const result = await auth.signUp(email, password);
        setMessage(result.needsEmailConfirmation
          ? 'Cuenta creada. Revisa tu correo para confirmar el registro.'
          : 'Cuenta creada correctamente.');
      } else {
        await auth.resetPassword(email);
        setMessage('Si el correo existe, recibirás un enlace para restablecer la contraseña.');
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo completar la operación.');
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setMessage(null);
  };

  return (
    <section className="auth-page">
      <form className="auth-card" onSubmit={(event) => void handleSubmit(event)}>
        <p className="eyebrow">GuitarAPP Cloud</p>
        <h1>{mode === 'login' ? 'Iniciar sesión' : mode === 'register' ? 'Crear cuenta' : 'Restablecer contraseña'}</h1>

        {mode !== 'reset' && (
          <div className="auth-tabs" aria-label="Modo de autenticación">
            <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => switchMode('login')}>Iniciar sesión</button>
            <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => switchMode('register')}>Registrarse</button>
          </div>
        )}

        <label>
          <span>Correo electrónico</span>
          <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>

        {mode !== 'reset' && (
          <label>
            <span>Contraseña</span>
            <input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
        )}

        {error && <p className="auth-error" role="alert">{error}</p>}
        {message && <p className="auth-success" role="status">{message}</p>}

        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? 'Procesando…' : mode === 'login' ? 'Entrar' : mode === 'register' ? 'Crear cuenta' : 'Enviar enlace'}
        </button>

        {mode === 'login' && (
          <button type="button" className="auth-link-button" onClick={() => switchMode('reset')}>¿Olvidaste la contraseña?</button>
        )}
        {mode === 'reset' && (
          <button type="button" className="auth-link-button" onClick={() => switchMode('login')}>Volver al inicio de sesión</button>
        )}
      </form>
    </section>
  );
}
