import React, { useState, useEffect } from 'react';
import styles from '../styles/App.module.css';
import { formatCents } from '../utils/format';
import { Clock, ArrowRight } from 'lucide-react';

export default function AuctionCard({ auction, onClick }) {
  const [timeLeft, setTimeLeft] = useState('');
  const [isEndingSoon, setIsEndingSoon] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);

  useEffect(() => {
    const endsAt = new Date(auction.ends_at).getTime();

    const updateTimer = () => {
      const now = Date.now();
      const diff = endsAt - now;

      if (diff <= 0) {
        setTimeLeft('Window Closed');
        setHasEnded(true);
        setIsEndingSoon(false);
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      if (diff < 5 * 60 * 1000) {
        setIsEndingSoon(true);
      }

      let timeStr = '';
      if (hours > 0) timeStr += `${hours}h `;
      if (minutes > 0 || hours > 0) timeStr += `${minutes}m `;
      timeStr += `${seconds}s`;

      setTimeLeft(timeStr);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);

    return () => clearInterval(interval);
  }, [auction.ends_at]);

  return (
    <div 
      className={`${styles.card} glass-card ${isEndingSoon ? 'animate-pulse-glow' : ''}`}
      onClick={() => onClick(auction.id)}
      style={{ cursor: 'pointer' }}
    >
      <div className={styles.cardImageContainer}>
        {/* Custom Soccer Player Badge */}
        <div className={styles.playerBadge}>
          <span>{auction.rating} OVR</span>
          <span style={{ opacity: 0.6 }}>|</span>
          <span style={{ color: 'hsl(var(--bg-deep))', fontWeight: 900 }}>{auction.position}</span>
        </div>

        <img 
          src={auction.image_url} 
          alt={auction.title} 
          className={styles.cardImage} 
        />
        <div className={`${styles.timerTag} ${isEndingSoon ? styles.timerEnding : ''}`}>
          <Clock size={14} />
          <span>{timeLeft}</span>
        </div>
      </div>

      <div className={styles.cardContent}>
        <div className={styles.playerClub}>{auction.club}</div>
        <h3 className={styles.cardTitle}>{auction.title}</h3>
        <p className={styles.cardDesc}>{auction.description}</p>
        
        <div className={styles.bidRow}>
          <div className={styles.bidInfo}>
            <span className={styles.bidLabel}>
              {hasEnded ? 'Winning Offer' : 'Current Highest Offer'}
            </span>
            <span className={styles.bidVal}>{formatCents(auction.current_bid)}</span>
          </div>

          <button className="btn-secondary" style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>
            {hasEnded ? 'Transfer Log' : 'Place Bid'} <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
