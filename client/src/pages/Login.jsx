import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { api, getApiError } from '../api.js';
import Logo from '../components/Logo.jsx';

export default function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState('owner@apnabuzz.cafe');
  const [password, setPassword] = useState('ApnaBuzz@123');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.post('/auth/login', { email, password });
      localStorage.setItem('ab_token', res.data.token);
      nav('/admin');
    } catch (err) {
      setError(getApiError(err, 'Login failed. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-glow g1" />
      <div className="login-glow g2" />
      <motion.div className="login-card" initial={{ opacity: 0, y: 30, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>
        <Link to="/" className="back-link"><ArrowLeft size={15} /> Customer page</Link>
        <div className="login-logo"><Logo size="lg" /></div>
        <span className="eyebrow">CAFE ADMIN PANEL</span>
        <h1>Welcome back</h1>
        <p className="muted">Orders, menu, tables, offers aur reservations — sab ek jagah.</p>
        {error && <div className="alert">{error}</div>}
        <form onSubmit={submit} className="login-form">
          <div className="field">
            <label>Email</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
          </div>
          <div className="field">
            <label>Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </div>
          <button className="btn primary full" disabled={busy}>
            {busy ? 'Signing in...' : 'Sign in'} <ArrowRight size={17} />
          </button>
        </form>
        <div className="login-hint"><Lock size={13} /> Demo login pre-filled hai. Pehli baar chalane par data auto-seed hota hai.</div>
      </motion.div>
    </div>
  );
}
