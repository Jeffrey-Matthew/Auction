import React, { useState } from 'react';
import { API_BASE } from '../context/AuthContext';
import styles from '../styles/App.module.css';
import { X, PlusCircle, AlertCircle } from 'lucide-react';

export default function NewAuctionModal({ isOpen, onClose, onAuctionCreated }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startingBidDollars, setStartingBidDollars] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [durationHours, setDurationHours] = useState('2');
  const [position, setPosition] = useState('ST');
  const [club, setClub] = useState('');
  const [rating, setRating] = useState('85');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const startingBidCents = Math.round(parseFloat(startingBidDollars) * 100);
    if (isNaN(startingBidCents) || startingBidCents <= 0) {
      setError('Starting bid must be a valid positive dollar amount.');
      setLoading(false);
      return;
    }

    const hours = parseFloat(durationHours);
    if (isNaN(hours) || hours <= 0) {
      setError('Duration must be a positive number of hours.');
      setLoading(false);
      return;
    }

    const playerRating = parseInt(rating, 10);
    if (isNaN(playerRating) || playerRating < 1 || playerRating > 99) {
      setError('Player rating must be between 1 and 99 OVR.');
      setLoading(false);
      return;
    }

    const endsAt = new Date(Date.now() + hours * 60 * 60 * 1000);

    try {
      const res = await fetch(`${API_BASE}/api/auctions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title, // Player Name
          description,
          starting_bid: startingBidCents,
          image_url: imageUrl,
          ends_at: endsAt.toISOString(),
          position,
          club: club || 'Free Agent',
          rating: playerRating,
        }),
        credentials: 'include',
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create player listing');
      }

      onAuctionCreated(data);
      onClose();
      // Reset form fields
      setTitle('');
      setDescription('');
      setStartingBidDollars('');
      setImageUrl('');
      setDurationHours('2');
      setPosition('ST');
      setClub('');
      setRating('85');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div 
        className={`${styles.modal} glass-card`} 
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '580px', background: 'hsl(var(--bg-glass))', color: 'hsl(var(--text-primary))' }}
      >
        <button className={styles.modalClose} onClick={onClose}>
          <X size={24} />
        </button>

        <h2 className={styles.modalTitle}>List Player for Transfer</h2>
        <p className={styles.modalSubtitle}>Place a new card on the active transfer bidding market</p>

        <form onSubmit={handleSubmit}>
          {error && (
            <div className={styles.errorText}>
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          <div className={styles.formGroup}>
            <label className={styles.label}>Player Name</label>
            <input
              type="text"
              className={styles.input}
              placeholder="e.g. Lionel Messi"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>Scouting Bio / Description</label>
            <textarea
              className={styles.textarea}
              placeholder="Detail the player's physical properties, pace, shooting, or tactical playstyles..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          {/* Soccer Stats Row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div className={styles.formGroup} style={{ marginBottom: 0 }}>
              <label className={styles.label}>Position</label>
              <select
                className={styles.input}
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                required
                style={{ background: 'hsla(var(--bg-glass), 0.95)' }}
              >
                <option value="ST">ST (Striker)</option>
                <option value="LW">LW (Left Wing)</option>
                <option value="RW">RW (Right Wing)</option>
                <option value="CAM">CAM (Attacking Mid)</option>
                <option value="CM">CM (Central Mid)</option>
                <option value="CDM">CDM (Defending Mid)</option>
                <option value="CB">CB (Center Back)</option>
                <option value="LB">LB (Left Back)</option>
                <option value="RB">RB (Right Back)</option>
                <option value="GK">GK (Goalkeeper)</option>
              </select>
            </div>

            <div className={styles.formGroup} style={{ marginBottom: 0 }}>
              <label className={styles.label}>Club / Team</label>
              <input
                type="text"
                className={styles.input}
                placeholder="e.g. Real Madrid"
                value={club}
                onChange={(e) => setClub(e.target.value)}
              />
            </div>

            <div className={styles.formGroup} style={{ marginBottom: 0 }}>
              <label className={styles.label}>OVR Rating (1-99)</label>
              <input
                type="number"
                min="1"
                max="99"
                className={styles.input}
                placeholder="85"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className={styles.formGroup}>
              <label className={styles.label}>Starting Valuation (USD)</label>
              <input
                type="number"
                step="10000"
                min="0.01"
                className={styles.input}
                placeholder="75,000,000"
                value={startingBidDollars}
                onChange={(e) => setStartingBidDollars(e.target.value)}
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label}>Bidding Window (Hours)</label>
              <input
                type="number"
                step="0.5"
                min="0.1"
                className={styles.input}
                placeholder="2"
                value={durationHours}
                onChange={(e) => setDurationHours(e.target.value)}
                required
              />
            </div>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>Player Image URL (Optional)</label>
            <input
              type="url"
              className={styles.input}
              placeholder="https://images.unsplash.com/... or blank for action default"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
            />
          </div>

          <button 
            type="submit" 
            className="btn-accent" 
            style={{ width: '100%', justifyContent: 'center', marginTop: '1rem' }}
            disabled={loading}
          >
            {loading ? (
              <div className="spinner" style={{ width: '20px', height: '20px' }}></div>
            ) : (
              <>
                <PlusCircle size={18} /> Place on Transfer List
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
