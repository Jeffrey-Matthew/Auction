import React, { useEffect, useState } from 'react';

const VARIANTS = {
  outbid: {
    bg: 'hsla(342, 100%, 60%, 0.15)',
    border: 'hsla(342, 100%, 60%, 0.35)',
    color: 'hsl(342, 100%, 72%)',
    icon: '⚡',
  },
  success: {
    bg: 'hsla(142, 70%, 50%, 0.12)',
    border: 'hsla(142, 70%, 50%, 0.3)',
    color: 'hsl(142, 70%, 60%)',
    icon: '✅',
  },
  info: {
    bg: 'hsla(190, 100%, 50%, 0.1)',
    border: 'hsla(190, 100%, 50%, 0.25)',
    color: 'hsl(190, 100%, 65%)',
    icon: 'ℹ️',
  },
  bid: {
    bg: 'hsla(142, 76%, 40%, 0.15)',
    border: 'hsla(142, 76%, 40%, 0.35)',
    color: '#fff',
    icon: '⚽',
  },
};

export default function Toast({ message, variant = 'info', onDismiss, duration = 5000 }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Animate in
    const showTimer = setTimeout(() => setVisible(true), 10);
    // Auto-dismiss
    const hideTimer = setTimeout(() => {
      setVisible(false);
      setTimeout(onDismiss, 400); // wait for slide-out animation
    }, duration);

    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
    };
  }, [duration, onDismiss]);

  const style = VARIANTS[variant] || VARIANTS.info;

  return (
    <div
      onClick={() => { setVisible(false); setTimeout(onDismiss, 400); }}
      style={{
        position: 'fixed',
        top: visible ? '80px' : '-120px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 2000,
        transition: 'top 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '1rem 1.5rem',
        borderRadius: '50px',
        background: style.bg,
        border: `1px solid ${style.border}`,
        backdropFilter: 'blur(16px)',
        boxShadow: `0 8px 32px rgba(0,0,0,0.4), 0 0 20px ${style.border}`,
        maxWidth: '520px',
        width: 'calc(100vw - 3rem)',
      }}
    >
      <span style={{ fontSize: '1.2rem', flexShrink: 0 }}>{style.icon}</span>
      <span
        style={{
          fontFamily: 'var(--font-heading)',
          fontWeight: 600,
          fontSize: '0.95rem',
          color: style.color,
          lineHeight: 1.4,
        }}
      >
        {message}
      </span>
      <span
        style={{
          marginLeft: 'auto',
          fontSize: '0.75rem',
          color: 'hsl(var(--text-muted))',
          flexShrink: 0,
        }}
      >
        tap to close
      </span>
    </div>
  );
}
