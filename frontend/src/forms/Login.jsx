import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { login, isLoggedIn, getPendingTactileRequest } from '../services/authService';
import { Alert } from '../components/ui';
import AuthCard from './AuthCard';

const Login = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { document.title = 'Log in | Describe-it'; }, []);

  // Already logged in: go straight to the requests page
  useEffect(() => {
    isLoggedIn().then((yes) => {
      if (yes) navigate('/dashboard', { replace: true, state: { pendingRequest: Boolean(getPendingTactileRequest()) } });
    });
  }, [navigate]);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) { setError('Enter your email and password.'); return; }
    setLoading(true);
    setError('');
    try {
      await login(email, password);
      navigate('/dashboard', { state: { pendingRequest: Boolean(getPendingTactileRequest()) } });
    } catch (err) {
      setError(err.message || 'You could not be logged in. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard
      title="Log in"
      intro="Log in to send tactile requests and follow them."
      footer={<>New to Describe-it? <Link to="/signup" className="font-bold">Create an account</Link></>}
    >
      {error && <Alert type="error" className="mb-5">{error}</Alert>}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <div>
          <label htmlFor="login-email" className="field-label">Email</label>
          <input id="login-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="login-password" className="field-label">Password</label>
          <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" />
        </div>
        <button type="submit" aria-disabled={loading} className="btn-primary w-full">
          {loading ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </AuthCard>
  );
};

export default Login;
