import { type FormEvent, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { supabase } from '@/lib/supabaseClient';

export function ResetPasswordPage() {
  const auth = useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!auth.loading && !auth.user) return <Navigate to="/auth" replace />;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setSuccess(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo actualizar la contraseña.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="auth-page">
      <form className="auth-card" onSubmit={(event) => void handleSubmit(event)}>
        <p className="eyebrow">GuitarAPP Cloud</p>
        <h1>Nueva contraseña</h1>
        {success ? (
          <>
            <p className="auth-success" role="status">Contraseña actualizada correctamente.</p>
            <button type="button" onClick={() => window.location.assign('/library')}>Ir a la biblioteca</button>
          </>
        ) : (
          <>
            <label>
              <span>Contraseña nueva</span>
              <input type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button type="submit" className="auth-submit" disabled={busy}>{busy ? 'Actualizando…' : 'Actualizar contraseña'}</button>
          </>
        )}
      </form>
    </section>
  );
}
