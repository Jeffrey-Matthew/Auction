import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import styles from '../styles/App.module.css';
import { X, LogIn, UserPlus, AlertCircle } from 'lucide-react';

export default function AuthModal({ isOpen, onClose }) {
  const { login, register, error, setError } = useAuth();
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (isLoginMode) {
        await login(email || username, password);
      } else {
        await register(username, email, password);
      }
      onClose();
      // Clear forms
      setUsername('');
      setEmail('');
      setPassword('');
    } catch (err) {
      console.error('Auth action failed:', err);
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setIsLoginMode(!isLoginMode);
    setError(null);
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div 
        className={`${styles.modal} glass-card`} 
        onClick={(e) => e.stopPropagation()}
      >
        <button className={styles.modalClose} onClick={onClose}>
          <X size={24} />
        </button>

        <h2 className={styles.modalTitle}>
          {isLoginMode ? 'Welcome Back' : 'Create Account'}
        </h2>
        <p className={styles.modalSubtitle}>
          {isLoginMode 
            ? 'Sign in to access real-time bidding rooms' 
            : 'Join the next generation of collector auctions'}
        </p>

        <form onSubmit={handleSubmit}>
          {error && (
            <div className={styles.errorText}>
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {!isLoginMode && (
            <div className={styles.formGroup}>
              <label className={styles.label}>Username</label>
              <input
                type="text"
                className={styles.input}
                placeholder="e.g. AstroBidder"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
          )}

          <div className={styles.formGroup}>
            <label className={styles.label}>
              {isLoginMode ? 'Email or Username' : 'Email Address'}
            </label>
            <input
              type="text"
              className={styles.input}
              placeholder={isLoginMode ? 'yourname@example.com or username' : 'yourname@example.com'}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>Password</label>
            <input
              type="password"
              className={styles.input}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button 
            type="submit" 
            className="btn-primary" 
            style={{ width: '100%', justifyContent: 'center', marginTop: '1rem' }}
            disabled={loading}
          >
            {loading ? (
              <div className="spinner" style={{ width: '20px', height: '20px' }}></div>
            ) : isLoginMode ? (
              <>
                <LogIn size={18} /> Login Session
              </>
            ) : (
              <>
                <UserPlus size={18} /> Register Profile
              </>
            )}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.88rem', color: 'hsl(var(--text-secondary))' }}>
          {isLoginMode ? "Don't have an account? " : "Already have an account? "}
          <span 
            style={{ color: 'hsl(var(--primary-hover))', cursor: 'pointer', fontWeight: 600 }}
            onClick={toggleMode}
          >
            {isLoginMode ? 'Sign Up' : 'Log In'}
          </span>
        </div>
      </div>
    </div>
  );
}
