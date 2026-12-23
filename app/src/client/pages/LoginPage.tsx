import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.ts';
import { setSession, useSession } from '../session.ts';

export function LoginPage() {
  const session = useSession();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const nextParam = params.get('next') ?? '/';
  // 이 앱 안의 경로로만 이동한다.
  const next = /^\/(?![/\\])/.test(nextParam) ? nextParam : '/';

  if (session) return <Navigate to={next} replace />;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const result = await api.login(String(form.get('email')), String(form.get('password')));
      setSession(result);
      navigate(next, { replace: true });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <section className="panel login">
      <h1>로그인</h1>
      {params.has('next') && <p className="message">예약하려면 먼저 로그인해 주세요.</p>}
      <form onSubmit={submit} noValidate>
        <label>
          이메일
          <input name="email" type="email" autoComplete="username" />
        </label>
        <label>
          비밀번호
          <input name="password" type="password" autoComplete="current-password" />
        </label>
        {error && <p className="message error" role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy}>로그인</button>
      </form>
      <p className="hint">체험 계정: demo@example.com / demo1234</p>
    </section>
  );
}
