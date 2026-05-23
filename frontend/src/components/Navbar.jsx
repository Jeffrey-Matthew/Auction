import React from 'react';
import { useAuth } from '../context/AuthContext';
import styles from '../styles/App.module.css';
import { formatCents } from '../utils/format';
import { Gavel, Wallet, User, LogOut, PlusCircle, Settings } from 'lucide-react';

export default function Navbar({ onLogoClick, onAddListingClick, onAuthClick, onAdminClick, isAdminViewActive }) {
  const { user, logout } = useAuth();

  return (
    <nav className={`${styles.navbar} glass-panel`}>
      <div className={styles.logo} onClick={onLogoClick}>
        <Gavel size={28} style={{ transform: 'rotate(-45deg)', color: 'hsl(var(--accent))' }} />
        <span>RPU <span style={{ fontWeight: 300, fontSize: '1.1rem', color: 'hsl(var(--text-muted))' }}>AUCTION</span></span>
      </div>

      <div className={styles.navLinks}>
        {user ? (
          <>
            <div className={styles.balanceTag}>
              <Wallet size={15} />
              <span>{formatCents(user.balance)}</span>
            </div>

            <div className={styles.userTag}>
              <User size={15} style={{ color: 'hsl(var(--primary-hover))' }} />
              <span>{user.username}</span>
            </div>

            {user.is_admin && (
              <button
                className="btn-secondary"
                onClick={onAdminClick}
                style={{
                  padding: '0.45rem 1.1rem',
                  fontSize: '0.88rem',
                  borderColor: isAdminViewActive ? 'hsl(var(--primary))' : 'hsla(var(--border-light))',
                  color: isAdminViewActive ? 'hsl(var(--primary))' : 'inherit',
                }}
              >
                <Settings size={15} /> Admin Board
              </button>
            )}

            {user.is_admin && (
              <button
                className="btn-accent"
                onClick={onAddListingClick}
                style={{ padding: '0.45rem 1.1rem', fontSize: '0.88rem' }}
              >
                <PlusCircle size={15} /> Sell Player
              </button>
            )}

            <button
              className="btn-secondary"
              onClick={logout}
              style={{ padding: '0.45rem 1.1rem', fontSize: '0.88rem' }}
            >
              <LogOut size={15} />
            </button>
          </>
        ) : (
          <button className="btn-primary" onClick={onAuthClick}>
            Join Draft Room
          </button>
        )}
      </div>
    </nav>
  );
}
