import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signup } from '../services/authService';
import { Alert } from '../components/ui';
import AuthCard from './AuthCard';

const MIN_PASSWORD = 8;
const TOO_SHORT = `Use at least ${MIN_PASSWORD} characters.`;

const Signup = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => { document.title = 'Create an account | Describe-it'; }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  // Each rule: [field, is it wrong?, message]. Messages for the fields that are wrong, in form order.
  const validate = () => {
    const rules = [
      ['name', !form.name.trim(), 'Enter your name.'],
      ['email', !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()), 'Enter a valid email address, like name@example.com.'],
      ['password', form.password.length < MIN_PASSWORD, TOO_SHORT],
      ['confirm', form.confirm !== form.password, 'The two passwords are different.'],
    ];
    return Object.fromEntries(rules.filter(([, wrong]) => wrong).map(([key, , message]) => [key, message]));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`signup-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    setLoading(true);
    setError('');
    try {
      await signup(form.email, form.password, form.name);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Your account could not be created. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const field = (key, label, type, autoComplete, hint) => (
    <div>
      <label htmlFor={`signup-${key}`} className="field-label">{label}</label>
      {hint && <p id={`signup-${key}-hint`} className="text-caption text-muted -mt-1 mb-2">{hint}</p>}
      <input
        id={`signup-${key}`}
        type={type}
        autoComplete={autoComplete}
        value={form[key]}
        onChange={set(key)}
        aria-invalid={errors[key] ? 'true' : undefined}
        aria-describedby={[hint && `signup-${key}-hint`, errors[key] && `signup-${key}-error`].filter(Boolean).join(' ') || undefined}
        className={`field ${errors[key] ? 'border-[var(--error)]' : ''}`}
      />
      {errors[key] && <p id={`signup-${key}-error`} className="mt-2 text-small text-error font-bold">{errors[key]}</p>}
    </div>
  );

  return (
    <AuthCard
      title="Create an account"
      intro="With an account you can request tactile versions of images and follow your requests."
      footer={<>Already have an account? <Link to="/login" className="font-bold">Log in</Link></>}
    >
      {error && <Alert type="error" className="mb-5">{error}</Alert>}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {field('name', 'Full name', 'text', 'name')}
        {field('email', 'Email', 'email', 'email')}
        {field('password', 'Password', 'password', 'new-password', `At least ${MIN_PASSWORD} characters.`)}
        {field('confirm', 'Confirm password', 'password', 'new-password')}
        <button type="submit" aria-disabled={loading} className="btn-primary w-full">
          {loading ? 'Creating your account…' : 'Create account'}
        </button>
      </form>
    </AuthCard>
  );
};

export default Signup;
